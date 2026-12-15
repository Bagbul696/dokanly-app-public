
// ---------------------------------------------------------------- data (every query is scoped by shop id `sid`)
const PUB_COLS = `id, shop_id, name, slug, category, description, photos, sell_price, mrp, stock, low_stock, supported_models, expiry_date, unit, size_chart, video_url, care_guide, warranty_months, wholesale_price, wholesale_min, is_rental, rental_price, is_secondhand, preorder_on, preorder_price, tags, weight_kg, subscribe_on, authentic_code, created_at, veg`;
// Storefront visibility (Bagbul 2026-12-07: out-of-stock goods must not show on the website):
// a product is sellable when its total stock > 0 (products.stock is kept as the sum of variant
// stocks; the EXISTS covers any desync), or it is a pre-order product (orderable by design).
const SELLABLE_SQL = `(products.stock>0 OR products.preorder_on=1 OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id=products.id AND v.active=1 AND v.stock>0))`;
// v2.0.4 stock rule: effective stock is the active-variant sum for variant products, else products.stock.
// Low stock = effective stock <= alert level; out of stock = effective stock <= 0 (a subset of low stock).
function effStockSql(alias = 'products') { return `(CASE WHEN EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id=${alias}.id AND v.active=1) THEN COALESCE((SELECT SUM(v.stock) FROM product_variants v WHERE v.product_id=${alias}.id AND v.active=1), 0) ELSE ${alias}.stock END)`; }
const EFF_STOCK_SQL = effStockSql('products');
function stockAlertSql(alias = 'products') { return `COALESCE(${alias}.low_stock, 3)`; }
function sellableStock(p, variants) { if (p && p.preorder_on) return true; if (variants && variants.length) return variants.some((v) => v.stock > 0); return !!p && p.stock > 0; }
async function stockCounts(DB, sid) {
  const eff = EFF_STOCK_SQL; const alert = stockAlertSql('products');
  const r = await DB.prepare(`SELECT COUNT(*) items, COALESCE(SUM(CASE WHEN ${eff}<=${alert} THEN 1 ELSE 0 END), 0) low_total, COALESCE(SUM(CASE WHEN ${eff}<=0 THEN 1 ELSE 0 END), 0) out_of_stock_total FROM products WHERE shop_id=? AND deleted=0`).bind(sid).first();
  const low_total = Number(r.low_total) || 0; const out_of_stock_total = Number(r.out_of_stock_total) || 0;
  return { items: Number(r.items) || 0, low: low_total, low_total, out_of_stock: out_of_stock_total, out_of_stock_total, zero_stock: out_of_stock_total };
}
function photosOf(row) { try { const a = JSON.parse(row.photos || '[]'); return Array.isArray(a) ? a.filter((x) => Number.isInteger(x)) : []; } catch (_) { return []; } }
function pubProduct(r) { // the ONLY shape the public store gets — never buy price
  return { id: r.id, name: r.name, slug: r.slug, category: r.category, price: r.sell_price, mrp: r.mrp || null, stock: r.stock, low: r.stock > 0 && r.stock <= Math.max(1, r.low_stock || 0), photos: photosOf(r), models: r.supported_models || '',
    description: r.description || '', expiry_date: r.expiry_date || null, unit: r.unit || 'piece', size_chart: r.size_chart || '', video_url: r.video_url || '', care_guide: r.care_guide || '', warranty_months: r.warranty_months || 0,
    wholesale_price: r.wholesale_price || null, wholesale_min: r.wholesale_min || 0, is_rental: !!r.is_rental, rental_price: r.rental_price || null, is_secondhand: !!r.is_secondhand,
    preorder_on: !!r.preorder_on, preorder_price: r.preorder_price || null, tags: r.tags || '', weight_kg: r.weight_kg || 0, subscribe_on: !!r.subscribe_on, created_at: r.created_at || 0, veg: r.veg === null || r.veg === undefined ? null : Number(r.veg) };
}
async function getVariants(DB, sid, productId) { return (await DB.prepare(`SELECT * FROM product_variants WHERE product_id=? AND shop_id=? AND active=1 ORDER BY sort, id`).bind(Number(productId), sid).all()).results; }
function pubVariant(v) { return { id: v.id, name: v.name, price: v.price, mrp: v.mrp || null, stock: v.stock, photo: v.photo || null }; }
async function shopCats(DB, sid) { return (await DB.prepare(`SELECT slug, name, icon, photo, offer_pct, active, sort FROM categories WHERE shop_id=? ORDER BY sort, id`).bind(sid).all()).results; }
async function getProduct(DB, sid, id) { return DB.prepare(`SELECT * FROM products WHERE id=? AND shop_id=? AND deleted=0`).bind(Number(id), sid).first(); }
async function findByCode(DB, sid, code) {
  const c = cleanBarcode(code); if (!c) return null;
  const p = await DB.prepare(`SELECT * FROM products WHERE shop_id=? AND deleted=0 AND (barcode=? OR (sku<>'' AND sku=?)) ORDER BY id LIMIT 1`).bind(sid, c, c).first();
  if (p) return p;
  const v = await DB.prepare(`SELECT v.*, p.name pname FROM product_variants v JOIN products p ON p.id=v.product_id WHERE v.shop_id=? AND v.barcode=? AND p.deleted=0 LIMIT 1`).bind(sid, c).first(); // variant barcodes scan too (Step 10)
  if (v) { const pr = await getProduct(DB, sid, v.product_id); if (pr) { pr._variant = v; return pr; } }
  return null;
}
function mergeLines(items) { const m = new Map(); for (const it of items) { const k = it.product_id + ':' + (it.variant_id || 0); const cur = m.get(k) || { product_id: it.product_id, variant_id: it.variant_id || null, qty: 0 }; cur.qty += it.qty; m.set(k, cur); } return [...m.values()]; }
// change stock for several products at once (variant-aware, Step 10). sign -1 = sell (never below 0, all-or-nothing), +1 = return.
// A variant line moves the variant's stock AND the product total; the product total is always the sum the store shows.
async function moveStock(DB, sid, items, sign, kind, ref, note = null) {
  const lines = mergeLines(items).filter((l) => l.product_id); const t = now(); // calculator-bill amount lines carry no product: they never touch stock
  if (!lines.length) return { ok: true };
  const upd = (l) => l.variant_id
    ? DB.prepare(`UPDATE product_variants SET stock=stock${sign < 0 ? '-' : '+'}? WHERE id=? AND shop_id=?${sign < 0 ? ' AND stock>=?' : ''}`).bind(...(sign < 0 ? [l.qty, l.variant_id, sid, l.qty] : [l.qty, l.variant_id, sid]))
    : DB.prepare(`UPDATE products SET stock=stock${sign < 0 ? '-' : '+'}?, updated_at=? WHERE id=? AND shop_id=? AND deleted=0${sign < 0 ? ' AND stock>=?' : ''}`).bind(...(sign < 0 ? [l.qty, t, l.product_id, sid, l.qty] : [l.qty, t, l.product_id, sid]));
  if (sign < 0) {
    const res = await DB.batch(lines.map(upd));
    const failed = lines.filter((_, i) => !res[i].meta.changes);
    if (failed.length) {
      const done = lines.filter((_, i) => res[i].meta.changes);
      if (done.length) await DB.batch(done.map((l) => l.variant_id
        ? DB.prepare(`UPDATE product_variants SET stock=stock+? WHERE id=? AND shop_id=?`).bind(l.qty, l.variant_id, sid)
        : DB.prepare(`UPDATE products SET stock=stock+? WHERE id=? AND shop_id=?`).bind(l.qty, l.product_id, sid)));
      const p = await DB.prepare(`SELECT name, stock FROM products WHERE id=? AND shop_id=?`).bind(failed[0].product_id, sid).first();
      const vn = failed[0].variant_id ? (await DB.prepare(`SELECT name, stock FROM product_variants WHERE id=?`).bind(failed[0].variant_id).first()) : null;
      return { ok: false, error: vn ? `Not enough stock for "${p ? p.name : ''} (${vn.name})" (only ${vn.stock} left)` : p ? `Not enough stock for "${p.name}" (only ${p.stock} left)` : 'A product in this list was deleted' };
    }
  } else {
    await DB.batch(lines.map(upd));
  }
  // keep each touched product's total in step with its variants (products without variants were already updated above)
  const varPids = [...new Set(lines.filter((l) => l.variant_id).map((l) => l.product_id))];
  if (varPids.length) await DB.batch(varPids.map((pid) => DB.prepare(`UPDATE products SET stock=(SELECT COALESCE(SUM(stock), 0) FROM product_variants WHERE product_id=? AND active=1), updated_at=? WHERE id=? AND shop_id=?`).bind(pid, t, pid, sid)));
  await DB.batch(lines.map((l) => DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, variant_id, delta, kind, ref, note, stock_after, at) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT stock FROM products WHERE id=?), ?)`)
    .bind(sid, l.product_id, l.variant_id, sign * l.qty, kind, ref, note, l.product_id, t)));
  return { ok: true };
}
// ---- parties (customers / suppliers) and their money ledger: + = they owe us (customer) / we owe them (supplier)
async function findOrMakeParty(DB, sid, type, name, phone) {
  const ph = cleanPhone(phone); const nm = str(name, 80);
  let p = ph ? await DB.prepare(`SELECT * FROM parties WHERE shop_id=? AND type=? AND phone=?`).bind(sid, type, ph).first()
    : nm ? await DB.prepare(`SELECT * FROM parties WHERE shop_id=? AND type=? AND (phone='' OR phone IS NULL) AND LOWER(name)=LOWER(?)`).bind(sid, type, nm).first() : null;
  if (p) { if (nm && !p.name) await DB.prepare(`UPDATE parties SET name=? WHERE id=?`).bind(nm, p.id).run(); return p; }
  if (!ph && !nm) return null;
  const id = (await DB.prepare(`INSERT INTO parties (shop_id, type, name, phone, created_at) VALUES (?, ?, ?, ?, ?)`).bind(sid, type, nm, ph, now()).run()).meta.last_row_id;
  return { id, shop_id: sid, type, name: nm, phone: ph };
}
async function partyById(DB, sid, id) { return DB.prepare(`SELECT * FROM parties WHERE id=? AND shop_id=?`).bind(Number(id), sid).first(); }
async function partiesList(DB, sid, type) {
  return (await DB.prepare(`SELECT p.id, p.type, p.name, p.phone, COALESCE(p.coins, 0) coins, p.blocked, p.group_name, p.baki_limit, p.credit_score, p.total_spent, p.last_order_at, p.advance_balance, p.referral_code, p.guarantor_name, p.birthday, ROUND(COALESCE(SUM(l.amount), 0), 2) balance, MAX(l.at) last_at FROM parties p LEFT JOIN ledger l ON l.party_id=p.id AND l.shop_id=p.shop_id
    WHERE p.shop_id=? ${type ? 'AND p.type=?' : ''} GROUP BY p.id ORDER BY balance DESC, p.name LIMIT 500`).bind(...(type ? [sid, type] : [sid])).all()).results;
}
// ---- Bcoin (Step 56/61): ONE coin balance per customer across all of the owner's businesses.
// bcoin_accounts/bcoin_ledger are the truth; coin_ledger stays as a per-party mirror so party history keeps working.
async function bcoinAccount(DB, sid, partyId, phone) {
  const ownerId = await ownerOfShop(DB, sid); if (!ownerId) return null;
  let ph = cleanPhone(phone || '');
  if (!ph && partyId) { const p = await DB.prepare(`SELECT phone FROM parties WHERE id=?`).bind(partyId).first(); ph = cleanPhone(p && p.phone || ''); }
  const key = ph || ('p' + partyId);
  let acc = await DB.prepare(`SELECT * FROM bcoin_accounts WHERE owner_id=? AND phone=?`).bind(ownerId, key).first();
  if (!acc) { const id = (await DB.prepare(`INSERT INTO bcoin_accounts (owner_id, phone, balance, created_at) VALUES (?, ?, 0, ?)`).bind(ownerId, key, now()).run()).meta.last_row_id; acc = { id, owner_id: ownerId, phone: key, balance: 0 }; }
  return acc;
}
async function bcoinBalance(DB, sid, partyId, phone) { const acc = await bcoinAccount(DB, sid, partyId, phone); return acc ? Math.floor(acc.balance) : 0; }
async function coinBalance(DB, sid, partyId) { return bcoinBalance(DB, sid, partyId); }
async function coinMove(DB, sid, partyId, delta, kind, ref, note) {
  if (!partyId || !delta) return;
  const acc = await bcoinAccount(DB, sid, partyId); if (!acc) return;
  const t = now();
  await DB.batch([
    DB.prepare(`INSERT INTO bcoin_ledger (account_id, shop_id, delta, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(acc.id, sid, delta, kind, ref || null, note || null, t),
    DB.prepare(`UPDATE bcoin_accounts SET balance=balance+? WHERE id=?`).bind(delta, acc.id),
    DB.prepare(`INSERT INTO coin_ledger (shop_id, party_id, delta, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, partyId, delta, kind, ref || null, note || null, t),
    DB.prepare(`UPDATE parties SET coins=(SELECT balance FROM bcoin_accounts WHERE id=?) WHERE id=? AND shop_id=?`).bind(acc.id, partyId, sid),
  ]);
}
// coin move by phone (store orders / customer account): resolves/creates the party in this shop, then moves Bcoin
async function coinMoveByPhone(DB, sid, phone, name, delta, kind, ref, note) {
  const party = await findOrMakeParty(DB, sid, 'customer', name || '', phone); if (!party) return null;
  await coinMove(DB, sid, party.id, delta, kind, ref, note); return party;
}
// wallet (customer money balance per shop) + gift cards
async function walletBalance(DB, sid, phone) { const r = await DB.prepare(`SELECT balance FROM wallets WHERE shop_id=? AND phone=?`).bind(sid, cleanPhone(phone)).first(); return r ? r2(r.balance) : 0; }
async function walletMove(DB, sid, phone, name, delta, kind, ref, note) {
  const ph = cleanPhone(phone); if (!ph || !delta) return { ok: false, error: 'Wallet needs a mobile number' };
  let w = await DB.prepare(`SELECT * FROM wallets WHERE shop_id=? AND phone=?`).bind(sid, ph).first();
  if (!w) { const id = (await DB.prepare(`INSERT INTO wallets (shop_id, phone, name, balance, created_at) VALUES (?, ?, ?, 0, ?)`).bind(sid, ph, str(name, 80), now()).run()).meta.last_row_id; w = { id, balance: 0 }; }
  if (delta < 0 && r2(w.balance) + delta < -0.001) return { ok: false, error: `Wallet balance is only ${rs(w.balance)}` };
  await DB.batch([DB.prepare(`UPDATE wallets SET balance=ROUND(balance+?, 2) WHERE id=?`).bind(delta, w.id),
    DB.prepare(`INSERT INTO wallet_tx (wallet_id, shop_id, delta, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(w.id, sid, delta, kind, ref || null, note || null, now())]);
  return { ok: true, balance: r2(w.balance + delta) };
}
async function giftCardUse(DB, sid, code, amount, ref) {
  const c = String(code || '').trim().toUpperCase(); if (!c) return { ok: false, error: 'Write the gift card code' };
  const g = await DB.prepare(`SELECT * FROM gift_cards WHERE shop_id=? AND code=?`).bind(sid, c).first();
  if (!g) return { ok: false, error: 'Gift card not found' };
  if (g.expires_at && g.expires_at < now()) return { ok: false, error: 'This gift card has expired' };
  const use = Math.min(r2(g.balance), r2(amount)); if (!(use > 0)) return { ok: false, error: 'This gift card has no balance left' };
  await DB.batch([DB.prepare(`UPDATE gift_cards SET balance=ROUND(balance-?, 2) WHERE id=?`).bind(use, g.id),
    DB.prepare(`INSERT INTO gift_card_tx (card_id, shop_id, delta, ref, at) VALUES (?, ?, ?, ?, ?)`).bind(g.id, sid, -use, ref || null, now())]);
  return { ok: true, used: use, balance: r2(g.balance - use) };
}
async function giftCardRefund(DB, sid, code, amount, ref) {
  const c = String(code || '').trim().toUpperCase(); if (!c || !(amount > 0)) return;
  const g = await DB.prepare(`SELECT id FROM gift_cards WHERE shop_id=? AND code=?`).bind(sid, c).first(); if (!g) return;
  await DB.batch([DB.prepare(`UPDATE gift_cards SET balance=ROUND(balance+?, 2) WHERE id=?`).bind(amount, g.id),
    DB.prepare(`INSERT INTO gift_card_tx (card_id, shop_id, delta, ref, at) VALUES (?, ?, ?, ?, ?)`).bind(g.id, sid, amount, ref || null, now())]);
}
async function partyPay(DB, sid, b) {
  const p = await partyById(DB, sid, b.party_id); if (!p) return { ok: false, error: 'Party not found' };
  const amt = money(b.amount); if (!(amt > 0)) return { ok: false, error: 'Write the amount' };
  const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, p.id).first()).b;
  if (amt > bal + 0.001) return { ok: false, error: `Only ${rs(bal)} is due` };
  await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, ?, ?, ?)`).bind(sid, p.id, -amt, p.type === 'supplier' ? 'paid' : 'payment', str(b.note, 100) || (p.type === 'supplier' ? 'Paid to supplier' : 'Payment received'), now()).run();
  let earned = 0; // a customer paying dues also earns coins on the money received
  if (p.type === 'customer') { const st2 = await shopSettings(DB, { id: sid, name: '', slug: '' }); const cfg = coinCfg(st2); earned = coinsEarn(cfg, amt) * coinEarnMult(st2); if (earned) await coinMove(DB, sid, p.id, earned, 'earn', 'payment', 'Due payment ' + rs(amt)); }
  return { ok: true, balance: r2(bal - amt), coins_earned: earned };
}
async function stockIn(DB, sid, b) {
  const p = await getProduct(DB, sid, b.product_id); if (!p) return { ok: false, error: 'Item not found' };
  const q = intQty(b.qty); if (!q) return { ok: false, error: 'Quantity must be a whole number (1 or more)' };
  let bp = null; if (b.buy_price !== '' && b.buy_price != null) { bp = money(b.buy_price); if (!Number.isFinite(bp)) return { ok: false, error: 'Buy price is not right' }; }
  let party = null; if (b.supplier_name || b.supplier_phone) party = await findOrMakeParty(DB, sid, 'supplier', b.supplier_name, b.supplier_phone);
  const unpaid = b.unpaid ? money(b.unpaid) : 0; if (!Number.isFinite(unpaid)) return { ok: false, error: 'Unpaid amount is not right' };
  if (unpaid > 0 && !party) return { ok: false, error: 'Write the supplier name to keep the unpaid amount' };
  const t = now();
  const variantId = Number(b.variant_id) || null;
  if (variantId) {
    const v = await DB.prepare(`SELECT * FROM product_variants WHERE id=? AND shop_id=? AND product_id=?`).bind(variantId, sid, p.id).first(); if (!v) return { ok: false, error: 'Variant not found' };
    const st = [DB.prepare(`UPDATE product_variants SET stock=stock+?, buy_price=COALESCE(?, buy_price) WHERE id=?`).bind(q, bp, variantId),
      DB.prepare(`UPDATE products SET stock=(SELECT COALESCE(SUM(stock), 0) FROM product_variants WHERE product_id=? AND active=1), updated_at=? WHERE id=? AND shop_id=?`).bind(p.id, t, p.id, sid),
      DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, variant_id, delta, kind, ref, buy_price, party_id, note, stock_after, at) VALUES (?, ?, ?, ?, 'in', NULL, ?, ?, ?, (SELECT stock FROM product_variants WHERE id=?), ?)`).bind(sid, p.id, variantId, q, bp, party ? party.id : null, str(b.note, 120) || null, variantId, t)];
    if (unpaid > 0) st.push(DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'purchase', ?, ?, ?)`).bind(sid, party.id, unpaid, 'item:' + p.id, `Purchase: ${p.name} (${v.name}) × ${q}`, t));
    await DB.batch(st);
    // back-in-stock alerts fire from the sweep; restock also clears the notified flag so the next restock notifies again
    return { ok: true, stock: v.stock + q };
  }
  const st = [DB.prepare(`UPDATE products SET stock=stock+?, buy_price=COALESCE(?, buy_price), updated_at=? WHERE id=? AND shop_id=?`).bind(q, bp, t, p.id, sid),
    DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, delta, kind, ref, buy_price, party_id, note, stock_after, at) VALUES (?, ?, ?, 'in', NULL, ?, ?, ?, (SELECT stock FROM products WHERE id=?), ?)`).bind(sid, p.id, q, bp, party ? party.id : null, str(b.note, 120) || null, p.id, t)];
  if (unpaid > 0) st.push(DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'purchase', ?, ?, ?)`).bind(sid, party.id, unpaid, 'item:' + p.id, `Purchase: ${p.name} × ${q}`, t));
  await DB.batch(st);
  return { ok: true, stock: p.stock + q };
}
// validate a product form (create/update)
async function productInput(DB, sid, b, partialStock = false) {
  const e = []; const p = {};
  p.name = str(b.name, 120); if (p.name.length < 2) e.push('Write the item name');
  const cats = await shopCats(DB, sid); p.category = cats.some((c) => c.slug === b.category) ? b.category : (cats.find((c) => c.slug === 'others') || cats[cats.length - 1] || { slug: 'others' }).slug;
  p.description = str(b.description, 2000);
  p.sell_price = money(b.sell_price); if (!(p.sell_price > 0)) e.push('Sell price must be more than 0');
  p.buy_price = b.buy_price === '' || b.buy_price == null ? 0 : money(b.buy_price); if (!Number.isFinite(p.buy_price)) e.push('Buy price is not right');
  p.mrp = b.mrp === '' || b.mrp == null ? null : money(b.mrp); if (p.mrp != null && !Number.isFinite(p.mrp)) e.push('MRP is not right');
  if (p.mrp && p.sell_price > p.mrp) e.push('Sell price cannot be more than MRP');
  if (!partialStock) { const s = b.stock === '' || b.stock == null ? 0 : Number(b.stock); if (!Number.isInteger(s) || s < 0 || s > 999999) e.push('Stock must be a whole number'); p.stock = s; }
  const lw = b.low_stock === '' || b.low_stock == null ? 3 : Number(b.low_stock); if (!Number.isInteger(lw) || lw < 0 || lw > 9999) e.push('Low stock level must be a whole number'); p.low_stock = lw;
  p.barcode = b.barcode ? cleanBarcode(b.barcode) : ''; if (b.barcode && !p.barcode) e.push('Barcode has bad characters');
  p.sku = str(b.sku, 40);
  p.supported_models = cleanModels(b.supported_models);
  p.company = str(b.company, 40).replace(/\s+/g, ' ');
  p.active = b.active === false || b.active === 0 || b.active === '0' ? 0 : 1;
  const ph = Array.isArray(b.photos) ? b.photos.map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 6) : [];
  if (ph.length) { const own = (await DB.prepare(`SELECT id FROM images WHERE shop_id=? AND id IN (${ph.map(() => '?').join(',')})`).bind(sid, ...ph).all()).results.map((r) => r.id); p.photos = JSON.stringify(ph.filter((x) => own.includes(x))); }
  else p.photos = '[]';
  // v2.0.0 fields (all optional; old forms keep working)
  const optMoney = (v, label) => { if (v === '' || v == null) return null; const m = money(v); if (!Number.isFinite(m)) e.push(label + ' is not right'); return m; };
  p.expiry_date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiry_date || '')) ? String(b.expiry_date) : null;
  p.unit = UNITS[String(b.unit || '').toLowerCase()] ? String(b.unit).toLowerCase() : 'piece';
  p.unit_qty = b.unit_qty === '' || b.unit_qty == null ? 1 : Math.min(100000, Math.max(0, Number(b.unit_qty) || 1));
  p.size_chart = str(b.size_chart, 1000); p.care_guide = str(b.care_guide, 1000);
  p.video_url = /^https:\/\//.test(String(b.video_url || '')) ? String(b.video_url).slice(0, 300) : '';
  p.warranty_months = Math.min(120, Math.max(0, Math.round(Number(b.warranty_months) || 0)));
  p.wholesale_price = optMoney(b.wholesale_price, 'Wholesale price'); p.wholesale_min = Math.min(999999, Math.max(0, Math.round(Number(b.wholesale_min) || 0)));
  p.is_rental = b.is_rental ? 1 : 0; p.rental_price = optMoney(b.rental_price, 'Rental price');
  p.is_secondhand = b.is_secondhand ? 1 : 0;
  p.veg = b.veg === undefined || b.veg === '' || b.veg === null ? null : (Number(b.veg) === 1 ? 1 : 0); // Zepio Food theme: 1=veg, 0=non-veg, null=not set (no mark)
  p.preorder_on = b.preorder_on ? 1 : 0; p.preorder_price = optMoney(b.preorder_price, 'Pre-order price');
  p.tags = str(b.tags, 200); p.stock_location = str(b.stock_location, 60);
  p.serial_track = b.serial_track ? 1 : 0; p.subscribe_on = b.subscribe_on ? 1 : 0;
  p.weight_kg = Math.min(10000, Math.max(0, Number(b.weight_kg) || 0));
  p.cost_price = optMoney(b.cost_price, 'Cost price');
  p.hsn = str(b.hsn, 12).replace(/[^0-9A-Za-z]/g, '');
  p.frozen = b.frozen === undefined ? undefined : (b.frozen === true || b.frozen === 1 || b.frozen === '1' ? 1 : 0);
  p.variants = null;
  if (Array.isArray(b.variants)) {
    p.variants = b.variants.slice(0, 30).map((v, i) => ({ id: Number(v && v.id) || null, name: str(v && v.name, 60), price: money(v && v.price), mrp: v && v.mrp !== '' && v.mrp != null ? money(v.mrp) : null, buy_price: v && v.buy_price !== '' && v.buy_price != null ? money(v.buy_price) : null, stock: Math.min(999999, Math.max(0, Math.round(Number(v && v.stock) || 0))), barcode: v && v.barcode ? cleanBarcode(v.barcode) : '', photo: Number(v && v.photo) || null, sort: i })).filter((v) => v.name && v.price > 0);
    if (b.variants.length && !p.variants.length) e.push('Each variant needs a name and a price');
    const names = new Set(); for (const v of p.variants) { const k = v.name.toLowerCase(); if (names.has(k)) e.push('Two variants have the same name'); names.add(k); }
  }
  return { errors: e, p };
}
// save a product's variants (replace-set; removed variants are deactivated, never deleted, so old bills keep their history)
async function saveVariants(DB, sid, productId, variants) {
  const existing = (await DB.prepare(`SELECT * FROM product_variants WHERE product_id=? AND shop_id=?`).bind(productId, sid).all()).results;
  const keep = new Set();
  for (const v of variants) {
    let bc = v.barcode || '';
    if (bc) { const taken = await DB.prepare(`SELECT id FROM product_variants WHERE shop_id=? AND barcode=? AND product_id<>?`).bind(sid, bc, productId).first(); if (taken) bc = ''; }
    if (v.id && existing.some((x) => x.id === v.id)) {
      keep.add(v.id);
      await DB.prepare(`UPDATE product_variants SET name=?, price=?, mrp=?, buy_price=?, stock=?, barcode=?, photo=?, sort=?, active=1 WHERE id=? AND shop_id=?`).bind(v.name, v.price, v.mrp, v.buy_price, v.stock, bc || null, v.photo, v.sort, v.id, sid).run();
    } else {
      const id = (await DB.prepare(`INSERT INTO product_variants (shop_id, product_id, name, price, mrp, buy_price, stock, barcode, photo, sort, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`).bind(sid, productId, v.name, v.price, v.mrp, v.buy_price, v.stock, bc || null, v.photo, v.sort).run()).meta.last_row_id;
      keep.add(id);
      if (!bc) { for (let salt = 0; salt < 20; salt++) { const c = internalBarcode(productId * 1000 + id, salt); const taken = await DB.prepare(`SELECT id FROM product_variants WHERE shop_id=? AND barcode=?`).bind(sid, c).first(); if (!taken) { await DB.prepare(`UPDATE product_variants SET barcode=? WHERE id=?`).bind(c, id).run(); break; } } }
    }
  }
  for (const x of existing) if (!keep.has(x.id)) await DB.prepare(`UPDATE product_variants SET active=0 WHERE id=?`).bind(x.id).run();
  if (variants.length) await DB.prepare(`UPDATE products SET stock=(SELECT COALESCE(SUM(stock), 0) FROM product_variants WHERE product_id=? AND active=1) WHERE id=? AND shop_id=?`).bind(productId, productId, sid).run();
}
async function recordPrice(DB, sid, productId, price, mrp) {
  const last = await DB.prepare(`SELECT sell_price AS price, mrp FROM price_history WHERE product_id=? ORDER BY id DESC LIMIT 1`).bind(productId).first();
  if (last && Number(last.price) === Number(price) && (last.mrp || null) === (mrp || null)) return;
  await DB.prepare(`INSERT INTO price_history (shop_id, product_id, sell_price, mrp, at) VALUES (?, ?, ?, ?, ?)`).bind(sid, productId, price, mrp || null, now()).run();
}
async function priceHistoryOf(DB, productId, limit = 200) { return (await DB.prepare(`SELECT sell_price AS price, mrp, at FROM price_history WHERE product_id=? ORDER BY id DESC LIMIT ?`).bind(Number(productId), limit).all()).results.reverse(); }
async function barcodeTaken(DB, sid, code, exceptId = 0) { return !!(await DB.prepare(`SELECT id FROM products WHERE shop_id=? AND barcode=? AND id<>?`).bind(sid, code, exceptId).first()); }
async function assignBarcode(DB, sid, id) {
  for (let salt = 0; salt < 20; salt++) { const c = internalBarcode(id, salt); if (!(await barcodeTaken(DB, sid, c, id))) { await DB.prepare(`UPDATE products SET barcode=? WHERE id=? AND shop_id=?`).bind(c, id, sid).run(); return c; } }
  throw new Error('could not make a barcode');
}
async function createProduct(DB, sid, b) {
  const { errors, p } = await productInput(DB, sid, b); if (errors.length) return { ok: false, error: errors[0] };
  if (p.barcode && await barcodeTaken(DB, sid, p.barcode)) return { ok: false, error: 'This barcode is already used by another item' };
  const t = now();
  const r = await DB.prepare(`INSERT INTO products (shop_id, name, slug, category, description, photos, buy_price, sell_price, mrp, stock, low_stock, barcode, sku, active, created_at, updated_at, supported_models, company,
    expiry_date, unit, unit_qty, size_chart, video_url, care_guide, warranty_months, wholesale_price, wholesale_min, is_rental, rental_price, is_secondhand, preorder_on, preorder_price, tags, stock_location, serial_track, weight_kg, subscribe_on, cost_price, authentic_code, frozen, hsn, veg)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(sid, p.name, slugify(p.name), p.category, p.description, p.photos, p.buy_price, p.sell_price, p.mrp, p.stock, p.low_stock, p.barcode || null, p.sku, p.active, t, t, p.supported_models, p.company,
      p.expiry_date, p.unit, p.unit_qty, p.size_chart, p.video_url, p.care_guide, p.warranty_months, p.wholesale_price, p.wholesale_min, p.is_rental, p.rental_price, p.is_secondhand, p.preorder_on, p.preorder_price, p.tags, p.stock_location, p.serial_track, p.weight_kg, p.subscribe_on, p.cost_price, randHex(5).toUpperCase(), p.frozen ? 1 : 0, p.hsn || null, p.veg).run();
  const id = r.meta.last_row_id;
  const barcode = p.barcode || await assignBarcode(DB, sid, id);
  if (p.stock > 0) await DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, delta, kind, buy_price, note, stock_after, at) VALUES (?, ?, ?, 'open', ?, 'Opening stock', ?, ?)`).bind(sid, id, p.stock, p.buy_price, p.stock, t).run();
  try { // New Product Alert All (Step 59): category subscribers in sibling businesses hear about it too
    const oid = await ownerOfShop(DB, sid);
    const sibs = oid ? await ownerShops(DB, oid) : [];
    for (const sh of sibs) { const subs = (await DB.prepare(`SELECT * FROM category_alerts WHERE shop_id=? AND category=? AND active=1`).bind(sh.id, p.category).all()).results; for (const a of subs) await notify(DB, sh.id, 'customer', 'New product', `${p.name} is now available at ${sh.name}.`, 'product', 'product:' + id, a.customer_id, a.phone); }
  } catch (_) {}
  if (p.variants && p.variants.length) await saveVariants(DB, sid, id, p.variants);
  await recordPrice(DB, sid, id, p.sell_price, p.mrp);
  return { ok: true, id, barcode };
}
async function updateProduct(DB, sid, id, b) {
  const old = await getProduct(DB, sid, id); if (!old) return { ok: false, error: 'Item not found', status: 404 };
  const { errors, p } = await productInput(DB, sid, b, true); if (errors.length) return { ok: false, error: errors[0] };
  if (p.barcode && await barcodeTaken(DB, sid, p.barcode, old.id)) return { ok: false, error: 'This barcode is already used by another item' };
  await DB.prepare(`UPDATE products SET name=?, slug=?, category=?, description=?, photos=?, buy_price=?, sell_price=?, mrp=?, low_stock=?, barcode=?, sku=?, active=?, updated_at=?, supported_models=?, company=?,
    expiry_date=?, unit=?, unit_qty=?, size_chart=?, video_url=?, care_guide=?, warranty_months=?, wholesale_price=?, wholesale_min=?, is_rental=?, rental_price=?, is_secondhand=?, preorder_on=?, preorder_price=?, tags=?, stock_location=?, serial_track=?, weight_kg=?, subscribe_on=?, cost_price=?, frozen=COALESCE(?, frozen), hsn=?, veg=?
    WHERE id=? AND shop_id=?`)
    .bind(p.name, slugify(p.name), p.category, p.description, p.photos, p.buy_price, p.sell_price, p.mrp, p.low_stock, p.barcode || null, p.sku, p.active, now(), p.supported_models, b.company === undefined ? (old.company || '') : p.company,
      p.expiry_date, p.unit, p.unit_qty, p.size_chart, p.video_url, p.care_guide, p.warranty_months, p.wholesale_price, p.wholesale_min, p.is_rental, p.rental_price, p.is_secondhand, p.preorder_on, p.preorder_price, p.tags, p.stock_location, p.serial_track, p.weight_kg, p.subscribe_on, p.cost_price, p.frozen === undefined ? null : p.frozen, b.hsn === undefined ? (old.hsn || null) : (p.hsn || null), b.veg === undefined ? (old.veg ?? null) : p.veg, old.id, sid).run();
  if (!p.barcode) await assignBarcode(DB, sid, old.id);
  if (p.variants) await saveVariants(DB, sid, old.id, p.variants);
  if (Number(old.sell_price) !== Number(p.sell_price) || (old.mrp || null) !== (p.mrp || null)) {
    await recordPrice(DB, sid, old.id, p.sell_price, p.mrp);
    if (Number(p.sell_price) < Number(old.sell_price)) { // price drop: tell customers who asked (Dam Komle Alert)
      const st = await shopSettings(DB, { id: sid, name: '', slug: '' });
      const pct = Number(old.sell_price) > 0 ? (old.sell_price - p.sell_price) / old.sell_price * 100 : 0;
      if (String(st.price_drop_on) !== '0' && pct >= Math.max(0, Number(st.price_drop_min_pct) || 0)) {
        const subs = (await DB.prepare(`SELECT * FROM price_alerts WHERE product_id=? AND active=1`).bind(old.id).all()).results;
        for (const s of subs) { await notify(DB, sid, 'customer', 'Price dropped!', `${p.name} is now ${rs(p.sell_price)} (was ${rs(old.sell_price)}).`, 'price-drop', 'product:' + old.id, s.customer_id, s.phone); await DB.prepare(`UPDATE price_alerts SET last_price=? WHERE id=?`).bind(p.sell_price, s.id).run(); }
      }
    }
  }
  if (!(p.variants && p.variants.length) && b.stock !== undefined && b.stock !== '' && b.stock !== null && Number(b.stock) !== old.stock) { // counted the shelf: recorded as an adjustment (variant products count per variant)
    const s = Number(b.stock); if (!Number.isInteger(s) || s < 0 || s > 999999) return { ok: false, error: 'Stock must be a whole number' };
    const cur = await getProduct(DB, sid, old.id); const delta = s - cur.stock;
    if (delta) await DB.batch([DB.prepare(`UPDATE products SET stock=? WHERE id=? AND shop_id=?`).bind(s, old.id, sid),
      DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, delta, kind, note, stock_after, at) VALUES (?, ?, ?, 'adjust', 'Stock corrected', ?, ?)`).bind(sid, old.id, delta, s, now())]);
  }
  return { ok: true, id: old.id };
}
// delete = move to the Recycle bin (nothing is erased; old bills keep their lines; barcode is kept aside for restore)
async function deleteProduct(DB, sid, id) {
  const p = await getProduct(DB, sid, id); if (!p) return { ok: false, error: 'Item not found', status: 404 };
  const t = now();
  await DB.prepare(`UPDATE products SET deleted=1, active=0, deleted_at=?, deleted_barcode=barcode, barcode=NULL, updated_at=? WHERE id=? AND shop_id=?`).bind(t, t, p.id, sid).run(); return { ok: true, item: p };
}
async function restoreProduct(DB, sid, id) {
  const p = await DB.prepare(`SELECT * FROM products WHERE id=? AND shop_id=? AND deleted=1`).bind(Number(id), sid).first(); if (!p) return { ok: false, error: 'Item is not in the Recycle bin', status: 404 };
  const keep = p.deleted_barcode && !(await barcodeTaken(DB, sid, p.deleted_barcode, p.id));
  await DB.prepare(`UPDATE products SET deleted=0, active=1, deleted_at=NULL, barcode=?, deleted_barcode=NULL, updated_at=? WHERE id=? AND shop_id=?`).bind(keep ? p.deleted_barcode : null, now(), p.id, sid).run();
  const barcode = keep ? p.deleted_barcode : await assignBarcode(DB, sid, p.id);
  return { ok: true, item: { ...p, barcode }, barcode_changed: !!p.deleted_barcode && !keep };
}
// Excel/CSV import: rows already cleaned by importRow(); upsert by barcode, else by name
async function importProducts(DB, sid, rows, dry) {
  const out = []; let created = 0, updated = 0;
  const catList = await shopCats(DB, sid); const cats = new Set(catList.map((c) => c.slug));
  for (let i = 0; i < rows.length; i++) {
    const r = importRow(rows[i], catList); if (r.product && !cats.has(r.product.category)) r.product.category = cats.has('others') ? 'others' : [...cats][0];
    if (!r.ok) { out.push({ row: i + 1, ok: false, errors: r.errors }); continue; }
    const p = r.product;
    const ex = p.barcode ? await DB.prepare(`SELECT * FROM products WHERE shop_id=? AND deleted=0 AND barcode=?`).bind(sid, p.barcode).first()
      : await DB.prepare(`SELECT * FROM products WHERE shop_id=? AND deleted=0 AND LOWER(name)=LOWER(?) ORDER BY id LIMIT 1`).bind(sid, p.name).first();
    if (dry) { out.push({ row: i + 1, ok: true, action: ex ? 'update' : 'new', name: p.name }); continue; }
    let res;
    if (ex) {
      res = await updateProduct(DB, sid, ex.id, { ...p, supported_models: p.supported_models || ex.supported_models || '', company: p.company || ex.company || '', barcode: p.barcode || ex.barcode, sku: ex.sku, photos: photosOf(ex), active: ex.active, description: p.description || ex.description, stock: p.stock == null ? undefined : p.stock, mrp: p.mrp ?? ex.mrp });
      if (res.ok) updated++;
    } else { res = await createProduct(DB, sid, { ...p, stock: p.stock ?? 0 }); if (res.ok) created++; }
    out.push({ row: i + 1, ok: !!res.ok, action: ex ? 'update' : 'new', id: res.id || (ex && ex.id), photo_url: p.photo_url || '', errors: res.ok ? [] : [res.error] });
  }
  return { ok: true, rows: out, created, updated, errors: out.filter((r) => !r.ok).length };
}

// ---- v2.0.4: Money, Users, Quotations, Accounting (all derived from existing Dokanly records; no parallel books)
async function cashBankBalance(DB, sid) {
  const rep = await report(DB, sid, 0, now() + 1);
  const online = await DB.prepare(`SELECT COALESCE(SUM(CASE WHEN pay_status='paid' AND pay_method!='cod' THEN total ELSE 0 END), 0) upi, COALESCE(SUM(CASE WHEN pay_status='paid' AND pay_method='cod' THEN total ELSE 0 END), 0) cod FROM orders WHERE shop_id=? AND status!='cancelled'`).bind(sid).first();
  const led = await DB.prepare(`SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE 0 END), 0) pin, COALESCE(SUM(CASE WHEN kind='paid' THEN -amount ELSE 0 END), 0) pout FROM ledger WHERE shop_id=?`).bind(sid).first();
  const exp = (await DB.prepare(`SELECT COALESCE(SUM(amount), 0) s FROM expenses WHERE shop_id=?`).bind(sid).first()).s;
  const sal = (await DB.prepare(`SELECT COALESCE(SUM(amount), 0) s FROM salary_payments WHERE shop_id=?`).bind(sid).first()).s;
  const pur = (await DB.prepare(`SELECT COALESCE(SUM(delta * COALESCE(buy_price, 0)), 0) s FROM stock_moves WHERE shop_id=? AND kind='in' AND party_id IS NULL`).bind(sid).first()).s;
  const openRow = await DB.prepare(`SELECT opening_cash FROM day_closes WHERE shop_id=? ORDER BY id DESC LIMIT 1`).bind(sid).first();
  const base = openRow ? r2(openRow.opening_cash) : 0;
  const cash = r2(base + rep.counter.cash + online.cod + led.pin - led.pout - exp - sal - pur);
  const upi = r2(rep.counter.upi + online.upi);
  return { cash, upi, total: r2(cash + upi), derived: true, note: 'Derived from Dokanly bills, payments, expenses and salary entries. Opening cash comes from your latest Day Close.' };
}
async function moneySummary(DB, sid, from, to) {
  const t0 = from || dayStart(); const t1 = to || (t0 + 86400e3);
  const repM = await report(DB, sid, t0, t1); const bills = { cash: repM.counter.cash, upi: repM.counter.upi, scash: 0, supi: 0, n: repM.counter.bills };
  const led = await DB.prepare(`SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN -amount ELSE 0 END), 0) pin, COALESCE(SUM(CASE WHEN kind='paid' THEN -amount ELSE 0 END), 0) pout FROM ledger WHERE shop_id=? AND at>=? AND at<?`).bind(sid, t0, t1).first();
  const exp = (await DB.prepare(`SELECT COALESCE(SUM(amount), 0) s FROM expenses WHERE shop_id=? AND at>=? AND at<?`).bind(sid, t0, t1).first()).s;
  const online = await DB.prepare(`SELECT COALESCE(SUM(total), 0) s, COUNT(*) n FROM orders WHERE shop_id=? AND status!='cancelled' AND pay_status='paid' AND created_at>=? AND created_at<?`).bind(sid, t0, t1).first();
  const dues = await dueTotals(DB, sid);
  const recent = (await DB.prepare(`SELECT l.amount, l.kind, l.note, l.at, p.name pname, p.type ptype FROM ledger l JOIN parties p ON p.id=l.party_id WHERE l.shop_id=? AND l.kind IN ('payment', 'paid') ORDER BY l.at DESC, l.id DESC LIMIT 12`).bind(sid).all()).results;
  const exps = (await DB.prepare(`SELECT amount, category, note, at FROM expenses WHERE shop_id=? ORDER BY at DESC LIMIT 8`).bind(sid).all()).results;
  const pin = r2(bills.cash + bills.upi + bills.scash + bills.supi + led.pin + online.s);
  const pout = r2(led.pout + exp);
  return { payment_in: pin, payment_out: r2(led.pout), expense: r2(exp), net: r2(pin - pout), collected: r2(led.pin), bill_count: bills.n, online_paid: r2(online.s), online_count: online.n, dues, recent, expenses: exps, cash_bank: await cashBankBalance(DB, sid) };
}
async function usersList(DB, sid) {
  const normalRows = await partiesList(DB, sid, 'customer');
  const normal = normalRows.map((p) => ({ party_id: p.id, name: p.name, phone: p.phone, baki: Math.max(0, r2(p.balance)), coins: Math.floor(p.coins || 0), total_spent: r2(p.total_spent || 0), last_at: p.last_at || p.last_order_at || null }));
  const webRows = (await DB.prepare(`SELECT c.id customer_id, c.name, c.email, c.phone FROM customers c WHERE c.id IN (
      SELECT customer_id FROM shop_customers WHERE shop_id=? UNION SELECT customer_id FROM orders WHERE shop_id=? AND customer_id IS NOT NULL
      UNION SELECT customer_id FROM parties WHERE shop_id=? AND customer_id IS NOT NULL
      UNION SELECT customer_id FROM chats WHERE shop_id=? AND customer_id IS NOT NULL
      UNION SELECT customer_id FROM wishlists WHERE shop_id=? AND customer_id IS NOT NULL) ORDER BY c.id DESC LIMIT 500`).bind(sid, sid, sid, sid, sid).all()).results;
  const orderCounts = (await DB.prepare(`SELECT customer_id, phone, COUNT(*) n, COALESCE(SUM(total), 0) amt FROM orders WHERE shop_id=? AND status!='cancelled' GROUP BY customer_id, phone`).bind(sid).all()).results;
  const byCust = new Map(); const byPhone = new Map();
  for (const o of orderCounts) { if (o.customer_id) byCust.set(o.customer_id, o); const ph = cleanPhone(o.phone || ''); if (ph) byPhone.set(ph, o); }
  const ownerId = await ownerOfShop(DB, sid);
  const coinRows = ownerId ? (await DB.prepare(`SELECT phone, balance FROM bcoin_accounts WHERE owner_id=?`).bind(ownerId).all()).results : [];
  const coinByPhone = new Map(coinRows.map((x) => [String(x.phone), Math.floor(x.balance)]));
  const website = webRows.map((c) => { const oc = byCust.get(c.customer_id) || byPhone.get(cleanPhone(c.phone || '')) || { n: 0, amt: 0 }; return { customer_id: c.customer_id, name: c.name, email: c.email, phone: c.phone, orders: oc.n, order_amount: r2(oc.amt), coins: coinByPhone.get(cleanPhone(c.phone || '')) || 0 }; });
  const users = mergeUsersCalc(normal, website);
  return { users, stats: { total: users.length, website: users.filter((u) => u.website).length, normal: users.filter((u) => u.normal).length } };
}
async function addWebsiteUser(DB, sid, b) {
  const name = str(b.name, 80); const phone = cleanPhone(b.phone || ''); const email = cleanEmail(b.email || '');
  if (!name && !phone && !email) return { ok: false, error: 'Write the name, mobile number or email' };
  let cust = email ? await DB.prepare(`SELECT * FROM customers WHERE LOWER(email)=LOWER(?)`).bind(email).first() : null;
  if (!cust && phone) cust = await DB.prepare(`SELECT * FROM customers WHERE phone=?`).bind(phone).first();
  if (!cust) { const id = (await DB.prepare(`INSERT INTO customers (email, name, phone, created_at) VALUES (?, ?, ?, ?)`).bind(email || null, name || 'Customer', phone || null, now()).run()).meta.last_row_id; cust = { id, name: name || 'Customer', phone, email }; }
  else if (name && !cust.name) await DB.prepare(`UPDATE customers SET name=? WHERE id=?`).bind(name, cust.id).run();
  await DB.prepare(`INSERT INTO shop_customers (shop_id, customer_id, source, created_at) VALUES (?, ?, 'manual', ?) ON CONFLICT (shop_id, customer_id) DO NOTHING`).bind(sid, cust.id, now()).run();
  let partyId = null;
  if (phone) { const party = await DB.prepare(`SELECT id FROM parties WHERE shop_id=? AND type='customer' AND phone=?`).bind(sid, phone).first(); if (party) { partyId = party.id; await DB.prepare(`UPDATE parties SET customer_id=COALESCE(customer_id, ?) WHERE id=?`).bind(cust.id, party.id).run(); } }
  return { ok: true, customer_id: cust.id, party_id: partyId };
}
async function quotationCreate(DB, sid, b) {
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) return { ok: false, error: 'Add at least one item' };
  const lines = []; let subtotal = 0;
  for (const it of items.slice(0, 60)) {
    const p = it.product_id ? await getProduct(DB, sid, it.product_id) : null;
    const qty = intQty(it.qty); if (!qty) return { ok: false, error: 'Quantity must be a whole number (1 or more)' };
    const name = str(it.name, 120) || (p && p.name) || ''; if (!name) return { ok: false, error: 'Write the item name' };
    const price = it.price === '' || it.price == null ? (p ? money(p.sell_price) : NaN) : money(it.price);
    if (!Number.isFinite(price) || price < 0) return { ok: false, error: `Price is not right for ${name}` };
    lines.push({ product_id: p ? p.id : null, variant_id: Number(it.variant_id) || null, name, qty, price }); subtotal = r2(subtotal + qty * price);
  }
  const discount = Math.min(subtotal, Math.max(0, money(b.discount) || 0));
  let party = null;
  if (b.party_id) party = await partyById(DB, sid, b.party_id);
  if (!party && (b.customer_name || b.phone)) party = await findOrMakeParty(DB, sid, 'customer', b.customer_name, b.phone);
  const t = now(); const validTill = b.valid_till ? Number(b.valid_till) : t + 7 * 86400e3;
  const mx = await DB.prepare(`SELECT COALESCE(MAX(no), 0) m FROM quotations WHERE shop_id=?`).bind(sid).first();
  const no = (mx.m || 0) + 1;
  const id = (await DB.prepare(`INSERT INTO quotations (shop_id, no, party_id, customer_name, phone, subtotal, discount, total, status, valid_till, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`).bind(sid, no, party ? party.id : null, str(b.customer_name, 80) || (party && party.name) || '', cleanPhone(b.phone || '') || (party && party.phone) || '', subtotal, discount, r2(subtotal - discount), validTill, str(b.note, 300), t).run()).meta.last_row_id;
  await DB.batch(lines.map((l) => DB.prepare(`INSERT INTO quotation_items (shop_id, quotation_id, product_id, variant_id, name, qty, price) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, id, l.product_id, l.variant_id, l.name, l.qty, l.price)));
  return { ok: true, id, no, total: r2(subtotal - discount) };
}
async function quotationConvert(DB, sid, id, b) {
  const q = await DB.prepare(`SELECT * FROM quotations WHERE id=? AND shop_id=?`).bind(Number(id), sid).first(); if (!q) return { ok: false, error: 'Quotation not found', status: 404 };
  if (q.converted_bill_id) return { ok: true, bill_id: q.converted_bill_id, already: true };
  const lines = (await DB.prepare(`SELECT * FROM quotation_items WHERE quotation_id=? AND shop_id=? ORDER BY id`).bind(q.id, sid).all()).results;
  if (!lines.length) return { ok: false, error: 'This quotation has no items' };
  const noItem = lines.find((l) => !l.product_id);
  if (noItem) return { ok: false, error: `"${noItem.name}" is not in your Items. Add it as an item first, then convert.` };
  const r = await createBill(DB, sid, { items: lines.map((l) => ({ product_id: l.product_id, variant_id: l.variant_id, qty: l.qty, price: l.price })), discount: q.discount, pay_mode: ['cash', 'upi', 'due', 'split'].includes(b.pay_mode) ? b.pay_mode : 'cash', cash_amount: b.cash_amount, upi_amount: b.upi_amount, due_amount: b.due_amount, party_id: q.party_id || undefined, customer_name: q.customer_name, customer_phone: q.phone, note: 'Quotation Q-' + q.no, client_ref: randHex(16) });
  if (!r.ok) return r;
  await DB.prepare(`UPDATE quotations SET status='converted', converted_bill_id=? WHERE id=? AND shop_id=?`).bind(r.id, q.id, sid).run();
  return { ok: true, bill_id: r.id, bill_no: r.no };
}
async function bestSellers(DB, sid) {
  const since = now() - 30 * 86400e3;
  const withPhoto = (rows) => rows.map((r) => { let photo = null; try { const ph = JSON.parse(r.photos || '[]'); photo = Array.isArray(ph) && ph.length ? Number(ph[0]) : null; } catch (_) {} return { id: r.id, name: r.name, photo, sell_price: r.sell_price, mrp: r.mrp, low_stock: r.low_stock, stock: r.stock, sold: r.sold }; });
  const rows = (await DB.prepare(`SELECT p.id, p.name, p.photos, p.sell_price, p.mrp, COALESCE(p.low_stock, 3) low_stock, ${effStockSql('p')} stock, SUM(x.qty) sold
    FROM (SELECT product_id, qty FROM bill_items bi JOIN bills bb ON bb.id=bi.bill_id WHERE bb.shop_id=? AND bb.status='ok' AND bb.created_at>=?
          UNION ALL SELECT product_id, qty FROM order_items oi JOIN orders oo ON oo.id=oi.order_id WHERE oo.shop_id=? AND oo.status!='cancelled' AND oo.created_at>=?) x
    JOIN products p ON p.id=x.product_id WHERE p.shop_id=? AND p.active=1 GROUP BY p.id ORDER BY sold DESC, p.name LIMIT 12`).bind(sid, since, sid, since, sid).all()).results;
  if (rows.length) return withPhoto(rows);
  return withPhoto((await DB.prepare(`SELECT id, name, photos, sell_price, mrp, COALESCE(low_stock, 3) low_stock, ${effStockSql('products')} stock, 0 sold FROM products WHERE shop_id=? AND active=1 AND ${effStockSql('products')}>0 ORDER BY name LIMIT 12`).bind(sid).all()).results);
}
async function accountingEntries(DB, sid) {
  const out = []; const push = (at, debit, credit, amount, note, kind) => { const amt = r2(amount); if (amt > 0) out.push({ at: at || 0, debit, credit, amount: amt, note: note || '', kind: kind || '' }); };
  const bills = (await DB.prepare(`SELECT id, no, total, pay_mode, paid, due, split_json, tax_json, created_at FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL ORDER BY created_at`).bind(sid).all()).results;
  const cogs = new Map((await DB.prepare(`SELECT bi.bill_id, COALESCE(SUM(bi.qty * COALESCE(bi.buy_price, 0)), 0) c FROM bill_items bi JOIN bills b ON b.id=bi.bill_id WHERE b.shop_id=? GROUP BY bi.bill_id`).bind(sid).all()).results.map((x) => [x.bill_id, r2(x.c)]));
  for (const b of bills) {
    let tax = 0; try { tax = r2((JSON.parse(b.tax_json || '{}') || {}).tax || 0); } catch (_) {}
    const due = r2(b.due || 0); const paid = r2(b.paid != null ? b.paid : b.total - due);
    let cash = b.pay_mode === 'cash' ? paid : 0; let upi = b.pay_mode === 'upi' ? paid : 0;
    if (b.split_json) { try { const sp = JSON.parse(b.split_json); cash = r2(sp.cash || 0); upi = r2(sp.upi || 0); } catch (_) {} }
    const sales = r2(b.total - tax);
    push(b.created_at, 'Cash', 'Sales', cash, 'Bill #' + b.no, 'sale'); push(b.created_at, 'Bank / UPI', 'Sales', upi, 'Bill #' + b.no, 'sale'); push(b.created_at, 'Receivables (Baki)', 'Sales', due, 'Bill #' + b.no, 'sale');
    if (tax > 0) { // move the GST part out of Sales into GST Output
      push(b.created_at, 'Sales', 'GST Output', tax, 'GST Bill #' + b.no, 'gst');
    }
    push(b.created_at, 'Cost of Goods Sold', 'Stock', cogs.get(b.id) || 0, 'Cost Bill #' + b.no, 'cogs');
  }
  const orders = (await DB.prepare(`SELECT id, no, total, status, pay_method, pay_status, created_at FROM orders WHERE shop_id=? AND status IN ('confirmed', 'shipped', 'delivered') ORDER BY created_at`).bind(sid).all()).results;
  const ocogs = new Map((await DB.prepare(`SELECT oi.order_id, COALESCE(SUM(oi.qty * COALESCE(oi.buy_price, 0)), 0) c FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.shop_id=? GROUP BY oi.order_id`).bind(sid).all()).results.map((x) => [x.order_id, r2(x.c)]));
  for (const o of orders) {
    if (o.pay_status === 'paid') push(o.created_at, o.pay_method === 'cod' ? 'Cash' : 'Bank / UPI', 'Sales', o.total, 'Order ' + o.no, 'online');
    else if (o.status === 'delivered') push(o.created_at, 'Receivables (Baki)', 'Sales', o.total, 'Order ' + o.no, 'online');
    push(o.created_at, 'Cost of Goods Sold', 'Stock', ocogs.get(o.id) || 0, 'Cost Order ' + o.no, 'cogs');
  }
  const purchases = (await DB.prepare(`SELECT delta, buy_price, party_id, at FROM stock_moves WHERE shop_id=? AND kind='in' AND delta>0 ORDER BY at`).bind(sid).all()).results;
  for (const p of purchases) push(p.at, 'Stock', p.party_id ? 'Payables (Supplier Due)' : 'Cash', r2(p.delta * (p.buy_price || 0)), 'Purchase', 'purchase');
  const ledger = (await DB.prepare(`SELECT l.amount, l.kind, l.note, l.at, p.type ptype FROM ledger l JOIN parties p ON p.id=l.party_id WHERE l.shop_id=? ORDER BY l.at, l.id`).bind(sid).all()).results;
  for (const l of ledger) {
    if (l.kind === 'payment') push(l.at, 'Cash', 'Receivables (Baki)', -l.amount, l.note, 'payment_in');
    else if (l.kind === 'paid') push(l.at, 'Payables (Supplier Due)', 'Cash', -l.amount, l.note, 'payment_out');
    else if (l.kind === 'opening') { if (l.ptype === 'supplier') push(l.at, 'Opening Balance', 'Payables (Supplier Due)', l.amount, l.note, 'opening'); else push(l.at, 'Receivables (Baki)', 'Opening Balance', l.amount, l.note, 'opening'); }
    else if (l.kind === 'settlement') push(l.at, 'Discount Allowed', 'Receivables (Baki)', -l.amount, l.note, 'settlement');
  }
  const exps = (await DB.prepare(`SELECT amount, category, note, at FROM expenses WHERE shop_id=? ORDER BY at`).bind(sid).all()).results;
  for (const e of exps) push(e.at, 'Expense: ' + (e.category || 'Other'), 'Cash', e.amount, e.note, 'expense');
  const sals = (await DB.prepare(`SELECT amount, paid_at AS at FROM salary_payments WHERE shop_id=? ORDER BY paid_at`).bind(sid).all()).results;
  for (const s of sals) push(s.at, 'Salary Expense', 'Cash', s.amount, 'Staff salary', 'salary');
  const rets = (await DB.prepare(`SELECT amount, refund_mode, created_at AS at FROM returns WHERE shop_id=? ORDER BY created_at`).bind(sid).all()).results;
  for (const r of rets) push(r.at, 'Sales Returns', r.refund_mode === 'cash' ? 'Cash' : 'Receivables (Baki)', r.amount, 'Return refund', 'return');
  const journals = (await DB.prepare(`SELECT debit_account, credit_account, amount, note, at FROM journal_entries WHERE shop_id=? ORDER BY at, id`).bind(sid).all()).results;
  for (const j of journals) push(j.at, j.debit_account, j.credit_account, j.amount, j.note, 'journal');
  out.sort((a, b) => a.at - b.at);
  return out;
}
async function ageingData(DB, sid) {
  const rows = (await DB.prepare(`SELECT l.party_id, l.amount, l.at, l.id, p.name, p.type, p.phone FROM ledger l JOIN parties p ON p.id=l.party_id WHERE l.shop_id=? ORDER BY l.party_id, l.at, l.id`).bind(sid).all()).results;
  const t = now(); const byParty = new Map();
  for (const r of rows) { if (!byParty.has(r.party_id)) byParty.set(r.party_id, { party_id: r.party_id, name: r.name, type: r.type, phone: r.phone, entries: [] }); byParty.get(r.party_id).entries.push(r); }
  const parties = [...byParty.values()].map((p) => { const a = ageingBuckets(p.entries, t); return { party_id: p.party_id, name: p.name, type: p.type, phone: p.phone, balance: a.balance, buckets: a.buckets, oldest_days: a.oldest_at ? Math.max(0, Math.floor((t - a.oldest_at) / 86400e3)) : 0 }; }).filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance);
  const sum = (type) => { const out = { total: 0, '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 }; for (const p of parties.filter((x) => x.type === type)) { out.total = r2(out.total + p.balance); for (const k of ['0-30', '31-60', '61-90', '90+']) out[k] = r2(out[k] + p.buckets[k]); } return out; };
  return { receivables: sum('customer'), payables: sum('supplier'), parties };
}
async function gstData(DB, sid, from, to) {
  const settings = await shopSettings(DB, { id: sid, name: '', slug: '' });
  const rate = Math.max(0, Number(settings.gst_rate) || 0); const inclusive = String(settings.gst_inclusive) !== '0';
  const bills = (await DB.prepare(`SELECT b.id, b.no, b.invoice_no, b.total, b.tax_json, b.gstin, b.party_id, b.customer_name, b.created_at, p.gstin party_gstin FROM bills b LEFT JOIN parties p ON p.id=b.party_id WHERE b.shop_id=? AND b.status='ok' AND b.created_at>=? AND b.created_at<? ORDER BY b.created_at`).bind(sid, from, to).all()).results;
  let taxable = 0, tax = 0, cgst = 0, sgst = 0, b2b = { n: 0, taxable: 0, tax: 0 }, b2c = { n: 0, taxable: 0, tax: 0 };
  for (const b of bills) {
    let tx = {}; try { tx = JSON.parse(b.tax_json || '{}') || {}; } catch (_) {}
    const tb = r2(tx.taxable || 0), t = r2(tx.tax || 0);
    taxable = r2(taxable + tb); tax = r2(tax + t); cgst = r2(cgst + (tx.cgst || t / 2)); sgst = r2(sgst + (tx.sgst || t / 2));
    const bucket = b.party_gstin ? b2b : b2c; bucket.n++; bucket.taxable = r2(bucket.taxable + tb); bucket.tax = r2(bucket.tax + t); // B2B only when the CUSTOMER has a GSTIN (bills.gstin is the shop's own)
  }
  const pur = (await DB.prepare(`SELECT COALESCE(SUM(delta * COALESCE(buy_price, 0)), 0) s FROM stock_moves WHERE shop_id=? AND kind='in' AND delta>0 AND at>=? AND at<?`).bind(sid, from, to).first()).s;
  const itc = rate > 0 ? r2(inclusive ? pur * rate / (100 + rate) : pur * rate / 100) : 0;
  const lines = (await DB.prepare(`SELECT bi.qty, bi.qty * bi.price amount, COALESCE(p.hsn, '') hsn FROM bill_items bi JOIN bills b ON b.id=bi.bill_id LEFT JOIN products p ON p.id=bi.product_id WHERE b.shop_id=? AND b.status='ok' AND b.created_at>=? AND b.created_at<?`).bind(sid, from, to).all()).results;
  const hsn = hsnSummaryCalc(lines.map((l) => ({ hsn: l.hsn, qty: l.qty, amount: l.amount, rate, inclusive })));
  const latest = [...bills].reverse().find((b) => { try { return r2((JSON.parse(b.tax_json || '{}') || {}).tax || 0) > 0; } catch (_) { return false; } }) || bills[bills.length - 1] || null;
  let einvoice = { status: 'GST is off', payload: null };
  if (String(settings.gst_on) === '1' && !settings.gstin) einvoice = { status: 'Add your GSTIN in Settings → GST Setup', payload: null };
  else if (String(settings.gst_on) === '1' && latest) {
    const items = (await DB.prepare(`SELECT bi.name, bi.qty, bi.price, COALESCE(p.hsn, '') hsn FROM bill_items bi LEFT JOIN products p ON p.id=bi.product_id WHERE bi.bill_id=?`).bind(latest.id).all()).results;
    let tx = {}; try { tx = JSON.parse(latest.tax_json || '{}') || {}; } catch (_) {}
    einvoice = { status: 'GST-ready — preview only. Portal submission needs your GST portal / GSP login.', payload: { Version: '1.1', SellerDtls: { Gstin: settings.gstin, LglNm: settings.shop_name || '' }, BuyerDtls: { Gstin: latest.party_gstin || 'URP', LglNm: latest.customer_name || 'Customer' }, DocDtls: { Typ: 'INV', No: latest.invoice_no || ('BILL-' + latest.no), Dt: dayOf(latest.created_at) }, ValDtls: { AssVal: r2(tx.taxable || 0), CgstVal: r2(tx.cgst || 0), SgstVal: r2(tx.sgst || 0), TotInvVal: r2(latest.total) }, ItemList: items.map((i, ix) => ({ SlNo: String(ix + 1), PrdDesc: i.name, HsnCd: i.hsn || '', Qty: i.qty, UnitPrice: r2(i.price), TotAmt: r2(i.qty * i.price) })) } };
  }
  return { gst_on: String(settings.gst_on) === '1', gstin: settings.gstin || '', rate, inclusive, gstr1: { invoices: bills.length, taxable, tax, cgst, sgst, b2b, b2c }, gstr3b: { output_tax: tax, taxable, itc_estimate: itc, net_payable: Math.max(0, r2(tax - itc)), purchases: r2(pur) }, hsn, einvoice, eway: { status: String(settings.gst_on) === '1' ? 'Needs transporter / vehicle details at dispatch — preview only, nothing is sent to the portal.' : 'GST is off', payload: einvoice.payload ? { DocNo: einvoice.payload.DocDtls.No, TotInvVal: einvoice.payload.ValDtls.TotInvVal, TransMode: '1', TransId: '', VehNo: '' } : null } };
}
async function accountingData(DB, sid, from, to) {
  const entries = await accountingEntries(DB, sid);
  const range = entries.filter((e) => e.at >= from && e.at < to);
  const upto = entries.filter((e) => e.at < to);
  const tb = trialBalanceFromEntries(upto);
  const rep = await report(DB, sid, from, to);
  const cb = await cashBankBalance(DB, sid); const dues = await dueTotals(DB, sid); const sv = await stockValue(DB, sid);
  const settings = await shopSettings(DB, { id: sid, name: '', slug: '' }); const cfg = coinCfg(settings);
  const ownerId = await ownerOfShop(DB, sid);
  const coinsOut = ownerId ? (await DB.prepare(`SELECT COALESCE(SUM(balance), 0) s FROM bcoin_accounts WHERE owner_id=?`).bind(ownerId).first()).s : 0;
  const walletBal = (await DB.prepare(`SELECT COALESCE(SUM(balance), 0) s FROM wallets WHERE shop_id=?`).bind(sid).first()).s;
  const giftBal = (await DB.prepare(`SELECT COALESCE(SUM(balance), 0) s FROM gift_cards WHERE shop_id=?`).bind(sid).first()).s;
  const gst = await gstData(DB, sid, from, to);
  const assets = { cash_bank: cb.total, receivables: dues.collect, stock: sv.buy_value };
  const liabilities = { payables: dues.pay, gst_payable: gst.gstr3b.net_payable, bcoin: r2(coinsOut * cfg.value), wallet: r2(walletBal), gift_cards: r2(giftBal) };
  const totalAssets = r2(assets.cash_bank + assets.receivables + assets.stock);
  const totalLiab = r2(liabilities.payables + liabilities.gst_payable + liabilities.bcoin + liabilities.wallet + liabilities.gift_cards);
  const pl = { sales: rep.sales, online_sales: rep.online_sales, cogs: r2(rep.sales - rep.profit), gross_profit: rep.profit, expenses: rep.expenses, net_profit: rep.net_profit };
  const cf = { money_in: 0, money_out: 0, cash_in: 0, upi_in: 0, online_in: 0 };
  for (const e of range) {
    if (e.debit === 'Cash') { cf.cash_in = r2(cf.cash_in + e.amount); cf.money_in = r2(cf.money_in + e.amount); }
    if (e.debit === 'Bank / UPI') { cf.upi_in = r2(cf.upi_in + e.amount); cf.money_in = r2(cf.money_in + e.amount); if (e.kind === 'online') cf.online_in = r2(cf.online_in + e.amount); }
    if (e.credit === 'Cash') cf.money_out = r2(cf.money_out + e.amount);
  }
  cf.net = r2(cf.money_in - cf.money_out);
  const days = new Map();
  for (const e of range) { const d = dayOf(e.at); if (!days.has(d)) days.set(d, { date: d, cash_in: 0, upi_in: 0, online_in: 0, due_in: 0, out: 0, entries: [] }); const g = days.get(d); if (e.debit === 'Cash') g.cash_in = r2(g.cash_in + e.amount); if (e.debit === 'Bank / UPI') { g.upi_in = r2(g.upi_in + e.amount); if (e.kind === 'online') g.online_in = r2(g.online_in + e.amount); } if (e.debit === 'Receivables (Baki)') g.due_in = r2(g.due_in + e.amount); if (e.credit === 'Cash') g.out = r2(g.out + e.amount); g.entries.push(e); }
  const daybook = [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  const accounts = tb.rows.map((r) => r.account);
  return { pl, tb, bs: { assets, liabilities, total_assets: totalAssets, total_liabilities: totalLiab, equity: r2(totalAssets - totalLiab) }, cashflow: cf, daybook, accounts, ageing: await ageingData(DB, sid), gst, cash_bank: cb, note: 'Cash/Bank is derived from Dokanly entries (opening cash from your latest Day Close). Stock is at buy price. Equity is the balancing figure: owner capital + retained profit.' };
}

// ---- online orders
async function orderItems(DB, sid, orderId) { return (await DB.prepare(`SELECT * FROM order_items WHERE order_id=? AND shop_id=? ORDER BY id`).bind(orderId, sid).all()).results; }
const STATUS_LABEL = { placed: 'Placed', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
const PAY_LABEL = { awaiting: 'Waiting for UPI payment', pending: 'Payment pending verification', paid: 'Paid', rejected: 'Payment not found', cod: 'Cash on Delivery' };
// ---- reward-reversal helpers (audit 2026-12-11): every reward needs an undo path.
// Coin ledger nets make each clawback idempotent: a second cancel/return/void finds nothing left to reverse.
async function coinLedgerSum(DB, sid, ref, kinds) {
  const ph = kinds.map(() => '?').join(',');
  const r = await DB.prepare(`SELECT COALESCE(SUM(delta), 0) s FROM coin_ledger WHERE shop_id=? AND ref=? AND kind IN (${ph})`).bind(sid, ref, ...kinds).first();
  return r ? r.s : 0;
}
async function clawOrderEarned(DB, sid, o) { // earned-on-delivery coins come back when the order is cancelled
  if (!o.phone) return;
  const net = (await coinLedgerSum(DB, sid, 'order:' + o.id, ['earn'])) + (await coinLedgerSum(DB, sid, 'order:' + o.id, ['clawback']));
  if (net > 0) await coinMoveByPhone(DB, sid, o.phone, o.name, -net, 'clawback', 'order:' + o.id, 'Order ' + o.no + ' cancelled — earned coins reversed');
}
async function reverseReferralForOrder(DB, sid, o) { // referral coins tied to this order go back; the referral can earn again on a kept order
  const ref = 'order:' + o.id;
  const entries = (await DB.prepare(`SELECT party_id, delta FROM coin_ledger WHERE shop_id=? AND ref=? AND kind='refer'`).bind(sid, ref).all()).results;
  if (!entries.length) return;
  const done = await DB.prepare(`SELECT id FROM coin_ledger WHERE shop_id=? AND ref=? AND kind='refer-clawback'`).bind(sid, ref).first();
  if (done) return;
  for (const e of entries) await coinMove(DB, sid, e.party_id, -e.delta, 'refer-clawback', ref, 'Referral reversed (order ' + o.no + ')');
  if (o.phone) await DB.prepare(`UPDATE customer_referrals SET status='pending', reward_coins=0 WHERE shop_id=? AND referee_phone=? AND status='rewarded'`).bind(sid, cleanPhone(o.phone)).run();
}
async function fullyReturnedOrderIds(DB, sid, orderIds) {
  if (!orderIds.length) return new Set();
  const rows = (await DB.prepare(`SELECT r.order_id, COALESCE(SUM(r.amount), 0) amt, o.total FROM returns r JOIN orders o ON o.id=r.order_id WHERE r.shop_id=? AND r.order_id IN (${orderIds.map(() => '?').join(',')}) GROUP BY r.order_id`).bind(sid, ...orderIds).all()).results;
  return new Set(rows.filter((r) => r.amt >= r.total - 0.01).map((r) => r.order_id));
}
async function clawGroupCoins(DB, sid, o) { // group-order coins: if fewer than 3 kept orders remain, every member's group coins come back
  if (!o.group_token) return;
  const members = (await DB.prepare(`SELECT id FROM orders WHERE shop_id=? AND group_token=?`).bind(sid, o.group_token).all()).results.map((r) => r.id);
  const cancelled = new Set((await DB.prepare(`SELECT id FROM orders WHERE shop_id=? AND group_token=? AND status='cancelled'`).bind(sid, o.group_token).all()).results.map((r) => r.id));
  const returnedFull = await fullyReturnedOrderIds(DB, sid, members);
  const kept = members.filter((id) => !cancelled.has(id) && !returnedFull.has(id));
  const targets = kept.length >= 3 ? [o.id] : members;
  for (const gid of targets) {
    const ref = 'order:' + gid;
    const entries = (await DB.prepare(`SELECT party_id, delta FROM coin_ledger WHERE shop_id=? AND ref=? AND kind='group'`).bind(sid, ref).all()).results;
    if (!entries.length) continue;
    const done = await DB.prepare(`SELECT id FROM coin_ledger WHERE shop_id=? AND ref=? AND kind='group-clawback'`).bind(sid, ref).first();
    if (done) continue;
    for (const e of entries) await coinMove(DB, sid, e.party_id, -e.delta, 'group-clawback', ref, 'Group order coins reversed');
  }
}
// what has already been returned against a bill/order: quantities per line, total amount, return ids
async function returnedInfo(DB, sid, src) {
  const rows = (await DB.prepare(`SELECT id, items_json, amount FROM returns WHERE shop_id=? AND ${src.bill_id ? 'bill_id=?' : 'order_id=?'}`).bind(sid, src.bill_id || src.order_id).all()).results;
  const qtyByKey = {}; let total = 0; const ids = [];
  for (const r of rows) { ids.push(r.id); total = r2(total + r.amount); for (const l of safeJson(r.items_json, [])) { const k = (l.product_id || 0) + '|' + (l.variant_id || 0); qtyByKey[k] = (qtyByKey[k] || 0) + (l.qty || 0); } }
  return { qtyByKey, total, ids };
}
async function orderAction(DB, sid, id, b) {
  const o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=?`).bind(Number(id), sid).first(); if (!o) return { ok: false, error: 'Order not found', status: 404 };
  const a = String(b.action || ''); const t = now();
  const rawItems = await orderItems(DB, sid, o.id);
  const items = rawItems.filter((i) => i.product_id).map((i) => ({ product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty }));
  const confirm = async () => {
    if (!o.stock_applied) { const r = await moveStock(DB, sid, items, -1, 'order', o.no); if (!r.ok) return r; }
    await DB.prepare(`UPDATE orders SET status='confirmed', stock_applied=1, confirmed_at=COALESCE(confirmed_at, ?), updated_at=? WHERE id=?`).bind(t, t, o.id).run();
    await notify(DB, sid, 'customer', 'Order confirmed', `Order ${o.no} is confirmed. We are packing it now.`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true };
  };
  const deliverNow = async () => {
    // atomic claim: only one call may move the order to delivered, so earn/referral credits below can never run twice
    const claim = await DB.prepare(`UPDATE orders SET status='delivered', pay_status=CASE WHEN pay_method='cod' THEN 'paid' ELSE pay_status END, delivered_at=?, updated_at=? WHERE id=? AND status IN ('shipped', 'confirmed')`).bind(t, t, o.id).run();
    if (!claim.meta.changes) return { ok: true }; // a parallel call already delivered it (and credited the rewards)
    if (o.pay_method === 'due' && o.total > 0 && o.phone) { // Harvest Pay Later (Step 49): delivery creates the baki entry
      const party = await findOrMakeParty(DB, sid, 'customer', o.name, o.phone);
      if (party) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'bill', ?, ?, ?)`).bind(sid, party.id, o.total, 'order:' + o.id, 'Order ' + o.no + ' (pay later)', t).run();
    }
    const lines = rawItems.filter((i) => i.product_id).map((i) => ({ product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty }));
    await issueWarranties(DB, sid, 'order', o.id, lines, o.phone, t);
    // Bcoin earn on delivery (once), referral reward, customer totals
    const settings = await shopSettings(DB, { id: sid, name: '', slug: '' }); const cfg = coinCfg(settings);
    const already = await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND ref=? AND kind='earn'`).bind(sid, 'order:' + o.id).first();
    if (!already && o.phone) { const earned = coinsEarn(cfg, o.total) * coinEarnMult(settings); if (earned) await coinMoveByPhone(DB, sid, o.phone, o.name, earned, 'earn', 'order:' + o.id, 'Order ' + o.no); }
    if (o.phone) { const party = await findOrMakeParty(DB, sid, 'customer', o.name, o.phone); if (party) await DB.prepare(`UPDATE parties SET last_order_at=?, total_spent=COALESCE(total_spent, 0)+? WHERE id=?`).bind(t, o.total, party.id).run(); }
    const ref = o.phone ? await DB.prepare(`SELECT * FROM customer_referrals WHERE shop_id=? AND referee_phone=? AND status='pending'`).bind(sid, cleanPhone(o.phone)).first() : null;
    if (ref && o.total >= (Number(settings.refer_min_order) || 0)) {
      const reward = Math.max(0, Math.round(Number(settings.refer_coins) || 0));
      const friendReward = settings.refer_friend_coins === '' || settings.refer_friend_coins == null ? reward : Math.max(0, Math.round(Number(settings.refer_friend_coins) || 0));
      // claim the referral first: only the call that flips pending→rewarded may credit the coins
      const claimRef = await DB.prepare(`UPDATE customer_referrals SET status='rewarded', reward_coins=? WHERE id=? AND status='pending'`).bind(reward, ref.id).run();
      if (claimRef.meta.changes) {
        if (reward) await coinMoveByPhone(DB, sid, ref.referrer_phone, '', reward, 'refer', 'order:' + o.id, 'Referral reward');
        if (friendReward) await coinMoveByPhone(DB, sid, ref.referee_phone, o.name, friendReward, 'refer', 'order:' + o.id, 'Welcome reward');
        if (reward) await notify(DB, sid, 'customer', 'Referral reward!', `Your friend placed an order — you got ${reward} Bcoin.`, 'refer', 'order:' + o.id, null, ref.referrer_phone);
      }
    }
    await notify(DB, sid, 'customer', 'Order delivered', `Order ${o.no} was delivered. Thank you for shopping with us!`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true };
  };
  if (o.status === 'cancelled') return { ok: false, error: 'This order is cancelled' };
  if (a === 'approve') { // UPI payment seen in the shop's UPI app → paid + confirmed
    if (o.pay_method !== 'upi') return { ok: false, error: 'Not a UPI order' };
    if (o.status !== 'placed') return { ok: false, error: 'Order is already ' + STATUS_LABEL[o.status] };
    const r = await confirm(); if (!r.ok) return r;
    await DB.prepare(`UPDATE orders SET pay_status='paid' WHERE id=?`).bind(o.id).run(); return { ok: true };
  }
  if (a === 'reject') { // UTR not found: customer can enter the right one again
    if (o.pay_method !== 'upi' || o.status !== 'placed') return { ok: false, error: 'Cannot reject now' };
    await DB.prepare(`UPDATE orders SET pay_status='rejected', utr=NULL, updated_at=? WHERE id=?`).bind(t, o.id).run(); return { ok: true };
  }
  if (a === 'confirm') {
    if (o.status !== 'placed') return { ok: false, error: 'Order is already ' + STATUS_LABEL[o.status] };
    if (o.pay_method === 'upi' && o.pay_status !== 'paid') return { ok: false, error: 'Approve the UPI payment first' };
    return confirm();
  }
  if (a === 'ship') {
    if (o.status !== 'confirmed') return { ok: false, error: 'Confirm the order first' };
    const courier = str(b.courier, 60), tn = str(b.tracking_no, 60); if (!courier) return { ok: false, error: 'Write the courier name' };
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    await DB.prepare(`UPDATE orders SET status='shipped', courier=?, tracking_no=?, shipped_at=?, updated_at=?, delivery_otp=?, boy_id=COALESCE(?, boy_id) WHERE id=?`).bind(courier, tn, t, t, otp, Number(b.boy_id) || null, o.id).run();
    await notify(DB, sid, 'customer', 'Order shipped', `Order ${o.no} is on the way (${courier}${tn ? ' ' + tn : ''}). Delivery OTP: ${otp}`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true, delivery_otp: otp };
  }
  if (a === 'assign-boy') { await DB.prepare(`UPDATE orders SET boy_id=?, updated_at=? WHERE id=?`).bind(Number(b.boy_id) || null, t, o.id).run(); return { ok: true }; }
  if (a === 'pickup-ready') { // self pickup token (Step 28)
    if (o.status !== 'confirmed' && o.status !== 'placed') return { ok: false, error: 'Order is ' + STATUS_LABEL[o.status] };
    const token = 'PK-' + Math.floor(1000 + Math.random() * 9000);
    await DB.prepare(`UPDATE orders SET pickup_token=?, updated_at=? WHERE id=?`).bind(token, t, o.id).run();
    await notify(DB, sid, 'customer', 'Ready for pickup', `Order ${o.no} is ready. Show token ${token} at the shop.`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true, pickup_token: token };
  }
  if (a === 'deliver') {
    if (o.status !== 'shipped' && o.status !== 'confirmed') return { ok: false, error: 'Order is ' + STATUS_LABEL[o.status] };
    return deliverNow();
  }
  if (a === 'deliver-otp') { // delivery boy confirms with the customer's OTP (Step 38, free in-app OTP)
    if (o.status !== 'shipped' && o.status !== 'confirmed') return { ok: false, error: 'Order is ' + STATUS_LABEL[o.status] };
    if (!o.delivery_otp || String(b.otp || '') !== String(o.delivery_otp)) return { ok: false, error: 'Wrong delivery OTP' };
    if (b.photo_id) await DB.prepare(`UPDATE orders SET delivery_photo=? WHERE id=?`).bind(Number(b.photo_id), o.id).run();
    return deliverNow();
  }
  if (a === 'edit') { // Order Edit (Step 29): change quantities before shipping; totals recompute, stock re-applies
    if (o.status === 'shipped' || o.status === 'delivered') return { ok: false, error: 'Cannot edit after shipping' };
    if (!Array.isArray(b.items) || !b.items.length) return { ok: false, error: 'Add at least one item' };
    const newLines = [];
    for (const it of b.items) { const p = await getProduct(DB, sid, it.product_id); if (!p) return { ok: false, error: 'An item was not found' }; const q = intQty(it.qty); if (!q) return { ok: false, error: 'Quantity is not right' }; const v = it.variant_id ? (await getVariants(DB, sid, p.id)).find((x) => x.id === Number(it.variant_id)) : null; newLines.push({ product_id: p.id, variant_id: v ? v.id : null, variant_name: v ? v.name : null, name: v ? `${p.name} (${v.name})` : p.name, qty: q, price: v ? v.price : p.sell_price, mrp: v ? (v.mrp ?? p.mrp) : p.mrp }); }
    if (o.stock_applied) await moveStock(DB, sid, items, +1, 'order-edit', o.no);
    const itemsTotal = r2(newLines.reduce((x, l) => x + l.qty * l.price, 0));
    const settings = await shopSettings(DB, { id: sid, name: '', slug: '' });
    const ch = orderCharges(itemsTotal, settings, o.pay_method, o.discount || 0); if (b.ship_fee !== undefined) ch.ship = r2(Math.max(0, money(b.ship_fee))); if (b.cod_fee !== undefined) ch.cod = r2(Math.max(0, money(b.cod_fee))); ch.total = r2(itemsTotal - (o.discount || 0) + ch.ship + ch.cod);
    await DB.prepare(`DELETE FROM order_items WHERE order_id=? AND shop_id=?`).bind(o.id, sid).run();
    await DB.batch(newLines.map((l) => DB.prepare(`INSERT INTO order_items (shop_id, order_id, product_id, name, qty, price, mrp, variant_id, variant_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, o.id, l.product_id, l.name, l.qty, l.price, l.mrp ?? null, l.variant_id, l.variant_name)));
    await DB.prepare(`UPDATE orders SET items_total=?, ship_fee=?, cod_fee=?, total=?, stock_applied=0, packing_photo=COALESCE(?, packing_photo), address_verified=COALESCE(?, address_verified), updated_at=? WHERE id=?`).bind(itemsTotal, ch.ship, ch.cod, r2(ch.total - (o.coin_value || 0) - (o.wallet_used || 0) - (o.gift_card_used || 0)), Number(b.packing_photo) || null, b.address_verified === undefined ? null : (b.address_verified ? 1 : 0), t, o.id).run();
    if (o.status === 'confirmed') { const r = await moveStock(DB, sid, newLines, -1, 'order', o.no); if (!r.ok) return r; await DB.prepare(`UPDATE orders SET stock_applied=1 WHERE id=?`).bind(o.id).run(); }
    return { ok: true };
  }
  if (a === 'negotiate-accept') { // Price Negotiation (Step 50)
    if (!o.negotiated_price) return { ok: false, error: 'No price offer on this order' };
    await DB.prepare(`UPDATE orders SET total=?, negotiation_status='accepted', updated_at=? WHERE id=?`).bind(o.negotiated_price, t, o.id).run();
    await notify(DB, sid, 'customer', 'Price accepted', `Your price ${rs(o.negotiated_price)} for order ${o.no} is accepted. Please pay now.`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true };
  }
  if (a === 'negotiate-reject') { await DB.prepare(`UPDATE orders SET negotiation_status='rejected', negotiated_price=NULL, updated_at=? WHERE id=?`).bind(t, o.id).run(); return { ok: true }; }
  if (a === 'cancel') {
    // atomic claim: only one cancel may run the refunds below (double-tap / parallel calls refund once)
    const claim = await DB.prepare(`UPDATE orders SET status='cancelled', stock_applied=0, note=?, cancel_reason=?, cancelled_at=?, updated_at=? WHERE id=? AND status<>'cancelled'`).bind(str(b.note, 200) || o.note, str(b.reason, 200) || null, t, t, o.id).run();
    if (!claim.meta.changes) return { ok: false, error: 'This order is cancelled' };
    if (o.stock_applied) await moveStock(DB, sid, items, +1, 'cancel', o.no);
    // Cancel Refund Auto (Step 38): coins, wallet and gift card go back automatically
    if (o.coin_used > 0 && o.phone) await coinMoveByPhone(DB, sid, o.phone, o.name, o.coin_used, 'refund', 'order:' + o.id, 'Order ' + o.no + ' cancelled');
    if (o.wallet_used > 0 && o.phone) await walletMove(DB, sid, o.phone, o.name, o.wallet_used, 'refund', 'order:' + o.id, 'Order ' + o.no + ' cancelled');
    if (o.gift_card_code && o.gift_card_used > 0) await giftCardRefund(DB, sid, o.gift_card_code, o.gift_card_used, 'order:' + o.id);
    // reward undo (audit 2026-12-11): nothing earned from this order survives its cancellation
    if (o.coupon_code && !String(o.coupon_code).startsWith('SCR-')) await DB.prepare(`UPDATE coupons SET used_count=MAX(0, used_count-1) WHERE shop_id=? AND code=?`).bind(sid, o.coupon_code).run(); // coupon restored
    await clawOrderEarned(DB, sid, o); // delivery-earned coins back
    await reverseReferralForOrder(DB, sid, o); // referral coins back, referral can earn again
    await clawGroupCoins(DB, sid, o); // group coins back when the group breaks
    if (o.status === 'delivered') { // undo the delivery side effects too
      if (o.phone) { const party = await findOrMakeParty(DB, sid, 'customer', o.name, o.phone); if (party) await DB.prepare(`UPDATE parties SET total_spent=MAX(0, COALESCE(total_spent, 0)-?) WHERE id=?`).bind(o.total, party.id).run(); }
      if (o.pay_method === 'due' && o.total > 0) { // pay-later baki entry from delivery is reversed
        const dueEntry = await DB.prepare(`SELECT id FROM ledger WHERE shop_id=? AND ref=? AND kind='bill'`).bind(sid, 'order:' + o.id).first();
        const reversed = await DB.prepare(`SELECT id FROM ledger WHERE shop_id=? AND ref=? AND kind='bill-void'`).bind(sid, 'order:' + o.id).first();
        if (dueEntry && !reversed && o.phone) { const party = await findOrMakeParty(DB, sid, 'customer', o.name, o.phone); if (party) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'bill-void', ?, ?, ?)`).bind(sid, party.id, -o.total, 'order:' + o.id, 'Order ' + o.no + ' cancelled', t).run(); }
      }
    }
    await scratchClawback(DB, sid, null, o); // scratch: withdraw this order's card (reverse coins / expire coupon), restore a scratch coupon spent on this order
    if (o.pay_status === 'paid') await notify(DB, sid, 'owner', 'Refund needed', `Order ${o.no} was paid (${rs(o.total)}) and is now cancelled. Refund the customer.`, 'order', 'order:' + o.id);
    await notify(DB, sid, 'customer', 'Order cancelled', `Order ${o.no} was cancelled. Any coins/wallet money used is back in your account.`, 'order', 'order:' + o.id, o.customer_id, o.phone);
    return { ok: true };
  }
  return { ok: false, error: 'Unknown action' };
}

// ---- counter bills (sale)
async function createBill(DB, sid, b) {
  // slow-net retry safety: the phone sends one client_ref per bill; a retry (or offline sync) with the same ref returns the same bill instead of a duplicate
  const cref = typeof b.client_ref === 'string' && /^[a-f0-9]{16,64}$/i.test(b.client_ref) ? b.client_ref.toLowerCase() : null;
  const billExisting = (ex) => ({ ok: true, id: ex.id, no: ex.no, token: ex.token, subtotal: ex.subtotal, discount: ex.discount, total: ex.total, paid: ex.paid, due: ex.due, coins_used: ex.coins_used || 0, coins_earned: ex.coins_earned || 0, coin_value: ex.coin_value || 0, held: ex.status === 'hold', existing: true });
  const dropPending = async (id) => { await DB.prepare(`DELETE FROM bills WHERE id=? AND status='pending'`).bind(id).run(); }; // the one hard delete: a never-finished pending shell only
  if (cref) {
    const ex = await DB.prepare(`SELECT * FROM bills WHERE shop_id=? AND token=?`).bind(sid, cref).first();
    if (ex && ex.status !== 'pending') return billExisting(ex);
    if (ex) { await DB.prepare(`DELETE FROM bill_items WHERE bill_id=?`).bind(ex.id).run(); await dropPending(ex.id); } // a crashed attempt left only a pending shell — clear it and save properly
  }
  // calculator billing: amount lines instead of products — each line is a plain amount (or a small expression like 3×50); no stock moves
  const calcIn = Array.isArray(b.calc_lines) && b.calc_lines.length ? b.calc_lines : null;
  if (!calcIn && (!Array.isArray(b.items) || !b.items.length)) return { ok: false, error: 'Add at least one item' };
  if (calcIn && calcIn.length > 100) return { ok: false, error: 'Too many amounts' };
  if (!calcIn && b.items.length > 200) return { ok: false, error: 'Too many items' };
  const settings = await shopSettings(DB, { id: sid, name: '', slug: '' });
  const lines = [];
  if (calcIn) {
    for (const cl of calcIn) {
      const amt = cl && cl.expr !== undefined && cl.expr !== '' ? calcEval(cl.expr) : money(cl && cl.amount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 10000000) return { ok: false, error: 'An amount is not right' };
      const label = str(cl && cl.label, 40) || (cl && cl.expr ? calcLabel(cl.expr) : '');
      lines.push({ product_id: null, variant_id: null, variant_name: null, name: label || `Amount ${rs(amt)}`, qty: 1, price: r2(amt), mrp: null, buy_price: 0, warranty_months: 0, serial_track: false });
    }
  }
  for (const it of calcIn ? [] : b.items) {
    const p = await getProduct(DB, sid, it && it.product_id); if (!p) return { ok: false, error: 'An item in the bill was not found' };
    const qty = intQty(it.qty); if (!qty) return { ok: false, error: `Quantity for "${p.name}" is not right` };
    let variant = null;
    if (p.frozen) return { ok: false, error: `"${p.name}" is frozen (not for sale). Unfreeze it first.` };
    const vars = await getVariants(DB, sid, p.id);
    if (it.variant_id) { variant = vars.find((v) => v.id === Number(it.variant_id)) || null; if (!variant) return { ok: false, error: `Variant for "${p.name}" was not found` }; }
    else if (vars.length) return { ok: false, error: `Choose a variant for "${p.name}" (${vars.map((v) => v.name).join(' / ')})` };
    const basePrice = variant ? variant.price : p.sell_price;
    const price = it.price === undefined || it.price === '' || it.price === null ? basePrice : money(it.price); if (!Number.isFinite(price)) return { ok: false, error: `Price for "${p.name}" is not right` };
    lines.push({ product_id: p.id, variant_id: variant ? variant.id : null, variant_name: variant ? variant.name : null, name: variant ? `${p.name} (${variant.name})` : p.name, qty, price, mrp: variant ? (variant.mrp ?? p.mrp) : p.mrp, buy_price: variant && variant.buy_price != null ? variant.buy_price : (p.buy_price || 0), warranty_months: p.warranty_months || 0, serial_track: !!p.serial_track });
  }
  const hold = !!b.hold;
  const split = b.split && typeof b.split === 'object' ? { cash: Math.max(0, money(b.split.cash) || 0), upi: Math.max(0, money(b.split.upi) || 0), due: Math.max(0, money(b.split.due) || 0) } : null;
  const mode = split ? (split.due > 0 ? 'due' : split.upi > split.cash ? 'upi' : 'cash') : (['cash', 'upi', 'due'].includes(b.pay_mode) ? b.pay_mode : 'cash');
  const name = str(b.customer_name, 80), phoneRaw = str(b.phone, 20), phone = phoneRaw ? cleanPhone(phoneRaw) : '';
  if (phoneRaw && !phone) return { ok: false, error: 'Phone number should be 10 digits' };
  const party = (name || phone) ? await findOrMakeParty(DB, sid, 'customer', name, phone) : null;
  if (party && party.blocked) return { ok: false, error: 'This customer is blocked. Unblock from Customers to bill them.' };
  // coins: redeem first (needs an identified customer), then totals, then earn on the money actually paid
  const cfg = coinCfg(settings);
  const wantCoins = Math.floor(Number(b.coins) || 0);
  let redeem = { coins: 0, value: 0 };
  if (wantCoins > 0 && !hold) {
    if (!party) return { ok: false, error: 'Write customer name or phone to use coins' };
    const sub0 = r2(lines.reduce((a, l) => a + l.qty * l.price, 0)); const d0 = r2(money(b.discount || 0) || 0);
    redeem = coinRedeem(cfg, await coinBalance(DB, sid, party.id), wantCoins, r2(sub0 - d0));
    if (!redeem.ok) return { ok: false, error: redeem.error };
  }
  // wallet + gift card pay part of the bill like coin value does
  let walletUse = 0; const wantWallet = hold ? 0 : Math.max(0, money(b.wallet_amount) || 0);
  if (wantWallet > 0) { if (!phone) return { ok: false, error: 'Write the customer mobile number to use the wallet' }; walletUse = Math.min(wantWallet, await walletBalance(DB, sid, phone)); if (!(walletUse > 0)) return { ok: false, error: 'Wallet balance is ₹0' }; }
  let giftUse = 0; const giftCode = hold ? '' : String(b.gift_card || '').trim().toUpperCase();
  if (giftCode) { const g = await DB.prepare(`SELECT balance, expires_at FROM gift_cards WHERE shop_id=? AND code=?`).bind(sid, giftCode).first(); if (!g) return { ok: false, error: 'Gift card not found' }; if (g.expires_at && g.expires_at < now()) return { ok: false, error: 'This gift card has expired' }; giftUse = r2(g.balance); if (!(giftUse > 0)) return { ok: false, error: 'This gift card has no balance left' }; }
  const paidIn = split ? r2(split.cash + split.upi) : b.paid;
  const base0 = r2(lines.reduce((a, l) => a + l.qty * l.price, 0) - (r2(money(b.discount || 0) || 0)));
  walletUse = Math.max(0, Math.min(walletUse, r2(base0 - redeem.value)));
  giftUse = Math.max(0, Math.min(giftUse, r2(base0 - redeem.value - walletUse)));
  const exch = b.exchange && typeof b.exchange === 'object' ? { name: str(b.exchange.name, 80), value: r2(Math.max(0, money(b.exchange.value) || 0)) } : null;
  const tot = billTotals(lines, r2((money(b.discount || 0) || 0) + (exch ? exch.value : 0)), mode, paidIn, r2(redeem.value + walletUse + giftUse)); if (tot.error) return { ok: false, error: tot.error };
  if (mode === 'due' && tot.due > 0 && !name && !phone) return { ok: false, error: 'For Due (udhaar), write customer name or phone' };
  // GST (Phase 2): inclusive keeps the total, exclusive adds the tax on top
  let tax = null, invoiceNo = null;
  if (String(settings.gst_on) === '1') {
    tax = gstCalc(r2(tot.subtotal - tot.discount), settings.gst_rate, String(settings.gst_inclusive) !== '0');
    if (String(settings.gst_inclusive) === '0') { tot.total = r2(tot.total + tax.tax); if (mode === 'due') { if (tot.paid > tot.total) return { ok: false, error: 'Paid amount cannot be more than the bill' }; tot.due = r2(tot.total - tot.paid); } else tot.paid = tot.total; }
    invoiceNo = String(settings.invoice_prefix || 'INV') + '-' + ((await DB.prepare(`SELECT COUNT(*) c FROM bills WHERE shop_id=? AND invoice_no IS NOT NULL`).bind(sid).first()).c + 1);
  }
  // baki limit (Step 14): refuse new dues beyond the customer's limit
  if (!hold && party && tot.due > 0) {
    const limit = Math.max(0, Number(party.baki_limit) || Number(settings.baki_limit) || 0);
    if (limit > 0) { const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, party.id).first()).b; if (r2(bal + tot.due) > limit) return { ok: false, error: `Baki limit reached: customer already owes ${rs(bal)}, limit is ${rs(limit)}` }; }
  }
  const earned = party && !hold ? coinsEarn(cfg, tot.paid) * coinEarnMult(settings) : 0;
  const customer = phone ? await customerByPhone(DB, phone, name) : null;
  const token = cref || randHex(16); const t = now(); let billId, no;
  for (let tries = 0; tries < 3 && !billId; tries++) {
    try {
      const ins = await DB.prepare(`INSERT INTO bills (shop_id, no, token, party_id, customer_name, phone, subtotal, discount, total, pay_mode, paid, due, status, created_at, coins_used, coins_earned, coin_value,
        gstin, tax_json, invoice_no, customer_id, hold_note, wallet_used, gift_card_code, split_json, channel, coins_phone, signature, photo_id, preorder, urgent, group_id, service_id)
        VALUES (?, (SELECT COALESCE(MAX(no), 0) + 1 FROM bills WHERE shop_id=?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(sid, sid, token, party ? party.id : null, name, phone, tot.subtotal, tot.discount, tot.total, mode, tot.paid, tot.due, t, redeem.coins, earned, redeem.value,
          String(settings.gst_on) === '1' ? str(settings.gstin, 20) : null, tax ? JSON.stringify(tax) : null, invoiceNo, customer ? customer.id : null, hold ? str(b.hold_note, 120) : null,
          walletUse || null, giftCode || null, split ? JSON.stringify(split) : null, str(b.channel, 20) || (calcIn ? 'calc' : 'counter'), phone || null,
          typeof b.signature === 'string' && b.signature.length < 200000 ? b.signature : null, Number(b.photo_id) || null, b.preorder ? 1 : 0, b.urgent ? 1 : 0, Number(b.group_id) || null, Number(b.service_id) || null).run();
      billId = ins.meta.last_row_id;
    } catch (e) { if (cref) { const ex2 = await DB.prepare(`SELECT * FROM bills WHERE shop_id=? AND token=?`).bind(sid, cref).first(); if (ex2 && ex2.status !== 'pending') return billExisting(ex2); } if (tries === 2) throw e; }
  }
  no = (await DB.prepare(`SELECT no FROM bills WHERE id=?`).bind(billId).first()).no;
  const stmts = lines.map((l) => DB.prepare(`INSERT INTO bill_items (shop_id, bill_id, product_id, name, qty, price, mrp, buy_price, variant_id, variant_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, billId, l.product_id, l.name, l.qty, l.price, l.mrp ?? null, l.buy_price, l.variant_id, l.variant_name));
  if (hold) { // held bill: items saved, nothing moves until the owner finalizes it
    stmts.push(DB.prepare(`UPDATE bills SET status='hold', note=?, staff_id=? WHERE id=?`).bind(str(b.note, 200) || null, Number(b.staff_id) || null, billId));
    await DB.batch(stmts);
    return { ok: true, id: billId, no, token, ...tot, calc: !!calcIn, held: true };
  }
  const st = await moveStock(DB, sid, lines, -1, 'bill', 'Bill #' + no);
  if (!st.ok) { await dropPending(billId); return st; }
  stmts.push(DB.prepare(`UPDATE bills SET status='ok', note=?, staff_id=? WHERE id=?`).bind(exch && exch.value ? `Exchange: ${exch.name || 'old product'} −${rs(exch.value)}` : (str(b.note, 200) || null), Number(b.staff_id) || null, billId));
  if (tot.due > 0) stmts.push(DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'bill', ?, ?, ?)`).bind(sid, party.id, tot.due, 'bill:' + billId, 'Bill #' + no, t));
  await DB.batch(stmts);
  if (party) { await coinMove(DB, sid, party.id, -redeem.coins, 'redeem', 'bill:' + billId, 'Bill #' + no); await coinMove(DB, sid, party.id, earned, 'earn', 'bill:' + billId, 'Bill #' + no); }
  if (walletUse > 0) await walletMove(DB, sid, phone, name, -walletUse, 'bill', 'bill:' + billId, 'Bill #' + no);
  if (giftCode && giftUse > 0) await giftCardUse(DB, sid, giftCode, giftUse, 'bill:' + billId);
  await issueWarranties(DB, sid, 'bill', billId, lines, phone, t);
  const serialsIn = b.serials && typeof b.serials === 'object' ? b.serials : {};
  for (const l of lines) if (l.serial_track && serialsIn[l.product_id]) await DB.prepare(`INSERT INTO serials (shop_id, product_id, variant_id, serial, status, bill_id, customer_phone, warranty_until, created_at) VALUES (?, ?, ?, ?, 'sold', ?, ?, ?, ?)`).bind(sid, l.product_id, l.variant_id, str(serialsIn[l.product_id], 60), billId, phone || null, l.warranty_months ? t + l.warranty_months * 30 * 86400e3 : null, t).run();
  let emi = null;
  const emiMonths = Math.round(Number(b.emi_months) || 0);
  if (emiMonths >= 1 && tot.due > 0 && party) { // EMI/kisti tracker (Step 10)
    const emiId = (await DB.prepare(`INSERT INTO emi_plans (shop_id, party_id, bill_id, total, months, paid, next_due_at, status, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, 'active', ?)`).bind(sid, party.id, billId, tot.due, emiMonths, t + 30 * 86400e3, t).run()).meta.last_row_id;
    emi = { id: emiId, monthly: emiMonthly(tot.due, emiMonths, 0), months: emiMonths };
    await DB.prepare(`UPDATE bills SET emi_json=? WHERE id=?`).bind(JSON.stringify(emi), billId).run();
  }
  if (party) await DB.prepare(`UPDATE parties SET last_order_at=?, total_spent=COALESCE(total_spent, 0)+?, customer_id=COALESCE(customer_id, ?) WHERE id=?`).bind(t, tot.paid, customer ? customer.id : null, party.id).run();
  if (tot.due > 0 && party) await notify(DB, sid, 'owner', 'New baki', `${name || phone} owes ${rs(tot.due)} on Bill #${no}.`, 'baki', 'bill:' + billId);
  return { ok: true, id: billId, no, token, ...tot, calc: !!calcIn, coins_used: redeem.coins, coins_earned: earned, coin_balance: party ? await coinBalance(DB, sid, party.id) : 0, wallet_used: walletUse, gift_used: giftUse, tax, invoice_no: invoiceNo, emi };
}
// finalize a held bill: stock moves, dues and coins happen now (Hold Bill, Step 17)
async function finalizeBill(DB, sid, id) {
  const bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(Number(id), sid).first(); if (!bl) return { ok: false, error: 'Bill not found', status: 404 };
  if (bl.status !== 'hold') return { ok: false, error: 'This bill is not on hold' };
  const lines = await billLines(DB, sid, bl.id);
  const st = await moveStock(DB, sid, lines, -1, 'bill', 'Bill #' + bl.no); if (!st.ok) return st;
  const t = now();
  await DB.prepare(`UPDATE bills SET status='ok' WHERE id=?`).bind(bl.id).run();
  if (bl.due > 0 && bl.party_id) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'bill', ?, ?, ?)`).bind(sid, bl.party_id, bl.due, 'bill:' + bl.id, 'Bill #' + bl.no, t).run();
  return { ok: true, id: bl.id, no: bl.no };
}
// digital warranty cards (Step 11): one per warranty item on a bill/order
async function issueWarranties(DB, sid, kind, refId, lines, phone, t) {
  for (const l of lines) {
    if (!l.warranty_months) continue;
    const p = await DB.prepare(`SELECT warranty_months FROM products WHERE id=?`).bind(l.product_id).first();
    const months = l.warranty_months || (p && p.warranty_months) || 0; if (!months) continue;
    const ends = (t || now()) + months * 30 * 86400e3;
    await DB.prepare(`INSERT INTO warranties (shop_id, product_id, variant_id, customer_phone, bill_id, order_id, months, starts_at, ends_at, expires_at, card_no, product_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(sid, l.product_id, l.variant_id || null, phone || null, kind === 'bill' ? refId : null, kind === 'order' ? refId : null, months, t || now(), ends, ends, 'W' + randHex(4).toUpperCase(), l.name || '', t || now()).run();
  }
}
const billLines = async (DB, sid, billId) => (await DB.prepare(`SELECT product_id, variant_id, qty FROM bill_items WHERE bill_id=? AND shop_id=?`).bind(billId, sid).all()).results.filter((i) => i.product_id);
// the customer's due from this bill, as the ledger holds it now (bill row minus any reversals)
const billDueNow = async (DB, sid, billId) => r2((await DB.prepare(`SELECT COALESCE(SUM(amount), 0) a FROM ledger WHERE shop_id=? AND ref=? AND kind IN ('bill', 'bill-void', 'bill-delete', 'bill-restore')`).bind(sid, 'bill:' + billId).first()).a);
async function reverseBillDue(DB, sid, bl, kind, note) { // history is never erased: a reversing entry keeps the party balance right
  const due = await billDueNow(DB, sid, bl.id);
  if (due && bl.party_id) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, bl.party_id, -due, kind, 'bill:' + bl.id, note, now()).run();
}
// bill money nets after any returns: what a void/delete must still reverse (returns already refunded their share)
async function billMoneyNets(DB, sid, bl) {
  const ri = await returnedInfo(DB, sid, { bill_id: bl.id });
  const retRefs = ri.ids.map((x) => 'return:' + x);
  let clawedByReturns = 0, walletRefundedByReturns = 0;
  if (retRefs.length) {
    const ph = retRefs.map(() => '?').join(',');
    const c = await DB.prepare(`SELECT COALESCE(SUM(delta), 0) s FROM coin_ledger WHERE shop_id=? AND kind='clawback' AND ref IN (${ph})`).bind(sid, ...retRefs).first();
    clawedByReturns = c ? -c.s : 0;
    const w = await DB.prepare(`SELECT COALESCE(SUM(delta), 0) s FROM wallet_tx WHERE shop_id=? AND ref IN (${ph})`).bind(sid, ...retRefs).first();
    walletRefundedByReturns = w ? w.s : 0;
  }
  const giftSpent = bl.gift_card_code ? ((await DB.prepare(`SELECT COALESCE(SUM(-delta), 0) u FROM gift_card_tx WHERE shop_id=? AND ref=? AND delta<0`).bind(sid, 'bill:' + bl.id).first()) || {}).u || 0 : 0;
  const giftRefunded = bl.gift_card_code ? ((await DB.prepare(`SELECT COALESCE(SUM(delta), 0) u FROM gift_card_tx WHERE shop_id=? AND ref=? AND delta>0`).bind(sid, 'bill:' + bl.id).first()) || {}).u || 0 : 0;
  const giftOutstanding = Math.max(0, r2(giftSpent - giftRefunded)); // what a void must still refund
  // what a restore must charge again: the outstanding amount, or (after a void refunded it) that refund's amount
  let giftRestore = giftOutstanding;
  if (bl.gift_card_code && giftOutstanding <= 0 && giftRefunded > 0) { const last = await DB.prepare(`SELECT delta FROM gift_card_tx WHERE shop_id=? AND ref=? AND delta>0 ORDER BY id DESC LIMIT 1`).bind(sid, 'bill:' + bl.id).first(); giftRestore = last ? r2(last.delta) : 0; }
  return { ri, earnedNet: Math.max(0, (bl.coins_earned || 0) - clawedByReturns), walletNet: Math.max(0, r2((bl.wallet_used || 0) - walletRefundedByReturns)), giftNet: giftOutstanding, giftRestore };
}
// bill lines minus quantities already returned (their stock already came back through the return)
async function billLinesNet(DB, sid, bl) {
  const ri = await returnedInfo(DB, sid, { bill_id: bl.id });
  return (await billLines(DB, sid, bl.id)).map((l) => ({ ...l, qty: l.qty - (ri.qtyByKey[(l.product_id || 0) + '|' + (l.variant_id || 0)] || 0) })).filter((l) => l.qty > 0);
}
// coins on a cancelled/deleted bill go back: redeemed coins are refunded, earned coins are taken back (net of return clawbacks); wallet + gift card too
async function reverseBillCoins(DB, sid, bl, kind) {
  const nets = await billMoneyNets(DB, sid, bl);
  if (bl.party_id) {
    await coinMove(DB, sid, bl.party_id, bl.coins_used || 0, 'refund', 'bill:' + bl.id, 'Bill #' + bl.no + ' ' + kind);
    await coinMove(DB, sid, bl.party_id, -nets.earnedNet, 'clawback', 'bill:' + bl.id, 'Bill #' + bl.no + ' ' + kind);
  }
  if (nets.walletNet > 0 && bl.phone) await walletMove(DB, sid, bl.phone, bl.customer_name, nets.walletNet, 'refund', 'bill:' + bl.id, 'Bill #' + bl.no + ' ' + kind);
  if (bl.gift_card_code && nets.giftNet > 0) await giftCardRefund(DB, sid, bl.gift_card_code, nets.giftNet, 'bill:' + bl.id);
}
async function voidBill(DB, sid, id) {
  const bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(Number(id), sid).first(); if (!bl) return { ok: false, error: 'Bill not found', status: 404 };
  if (bl.deleted_at) return { ok: false, error: 'This bill is in the Recycle bin' };
  if (bl.status === 'hold') { await DB.prepare(`UPDATE bills SET status='void' WHERE id=?`).bind(bl.id).run(); return { ok: true, bill: bl }; } // a held bill never moved stock
  if (bl.status !== 'ok') return { ok: false, error: 'Bill is already cancelled' };
  await DB.prepare(`UPDATE bills SET status='void' WHERE id=?`).bind(bl.id).run();
  await moveStock(DB, sid, await billLinesNet(DB, sid, bl), +1, 'bill-cancel', 'Bill #' + bl.no);
  await reverseBillDue(DB, sid, bl, 'bill-void', 'Bill #' + bl.no + ' cancelled');
  await reverseBillCoins(DB, sid, bl, 'cancelled');
  await scratchClawbackBill(DB, sid, null, bl); // scratch: withdraw the card this bill earned
  return { ok: true, bill: bl };
}
// delete = move to the Recycle bin. A live (not cancelled) bill gives its stock back and its due is reversed; restore does the opposite.
async function deleteBill(DB, sid, id, who) {
  const bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=? AND status<>'pending'`).bind(Number(id), sid).first(); if (!bl) return { ok: false, error: 'Bill not found', status: 404 };
  if (bl.deleted_at) return { ok: false, error: 'Bill is already in the Recycle bin' };
  const u = await DB.prepare(`UPDATE bills SET deleted_at=?, deleted_by=? WHERE id=? AND shop_id=? AND deleted_at IS NULL`).bind(now(), str(who, 80) || null, bl.id, sid).run();
  if (!u.meta.changes) return { ok: false, error: 'Bill is already in the Recycle bin' };
  if (bl.status === 'ok') {
    await moveStock(DB, sid, await billLinesNet(DB, sid, bl), +1, 'bill-delete', 'Bill #' + bl.no);
    await reverseBillDue(DB, sid, bl, 'bill-delete', 'Bill #' + bl.no + ' deleted');
    await reverseBillCoins(DB, sid, bl, 'deleted');
    await scratchClawbackBill(DB, sid, null, bl); // scratch: withdraw the card this bill earned
  }
  return { ok: true, bill: bl };
}
async function restoreBill(DB, sid, id) {
  const bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=? AND deleted_at IS NOT NULL`).bind(Number(id), sid).first(); if (!bl) return { ok: false, error: 'Bill is not in the Recycle bin', status: 404 };
  if (bl.status === 'ok' && bl.party_id && (bl.coins_used || 0) > 0 && await coinBalance(DB, sid, bl.party_id) < bl.coins_used)
    return { ok: false, error: 'Customer no longer has enough coins to restore this bill' };
  if (bl.status === 'ok') { // the sale happens again: stock goes out again (refused if the shelf no longer has it) and the due comes back
    const st = await moveStock(DB, sid, await billLinesNet(DB, sid, bl), -1, 'bill-restore', 'Bill #' + bl.no);
    if (!st.ok) return { ok: false, error: st.error + '. Add stock or restore the item first.' };
  }
  const u = await DB.prepare(`UPDATE bills SET deleted_at=NULL, deleted_by=NULL WHERE id=? AND shop_id=? AND deleted_at IS NOT NULL`).bind(bl.id, sid).run();
  if (!u.meta.changes) { if (bl.status === 'ok') await moveStock(DB, sid, await billLinesNet(DB, sid, bl), +1, 'bill-delete', 'Bill #' + bl.no); return { ok: false, error: 'Bill was already restored' }; }
  if (bl.status === 'ok' && bl.due > 0 && bl.party_id) {
    const back = r2(bl.due - await billDueNow(DB, sid, bl.id));
    if (back > 0) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, 'bill-restore', ?, ?, ?)`).bind(sid, bl.party_id, back, 'bill:' + bl.id, 'Bill #' + bl.no + ' restored', now()).run();
  }
  if (bl.status === 'ok') { // the bill's money happens again too (nets: returns keep their share)
    const nets = await billMoneyNets(DB, sid, bl);
    if (bl.party_id) {
      await coinMove(DB, sid, bl.party_id, -(bl.coins_used || 0), 'redeem', 'bill:' + bl.id, 'Bill #' + bl.no + ' restored');
      await coinMove(DB, sid, bl.party_id, nets.earnedNet, 'earn', 'bill:' + bl.id, 'Bill #' + bl.no + ' restored');
    }
    if (nets.walletNet > 0 && bl.phone) await walletMove(DB, sid, bl.phone, bl.customer_name, -nets.walletNet, 'bill', 'bill:' + bl.id, 'Bill #' + bl.no + ' restored');
    if (bl.gift_card_code && nets.giftRestore > 0) await giftCardUse(DB, sid, bl.gift_card_code, nets.giftRestore, 'bill:' + bl.id);
  }
  return { ok: true, bill: bl };
}
async function recycleBin(DB, sid) {
  const items = (await DB.prepare(`SELECT id, name, category, sell_price, stock, deleted_at, deleted_barcode barcode FROM products WHERE shop_id=? AND deleted=1 ORDER BY COALESCE(deleted_at, updated_at) DESC LIMIT 500`).bind(sid).all()).results;
  const bills = (await DB.prepare(`SELECT id, no, customer_name, phone, total, pay_mode, status, created_at, deleted_at, deleted_by FROM bills WHERE shop_id=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 500`).bind(sid).all()).results;
  return { items, bills };
}
// ---- activity log (who / when / what), per shop
const AUDIT_TYPES = ['bill', 'item', 'stock', 'settings', 'order', 'party', 'account', 'backup', 'coupon', 'staff', 'expense', 'return', 'payment', 'business', 'app', 'supplier', 'transfer', 'warranty'];
async function audit(DB, ses, type, action, ref, summary, data) {
  try {
    await DB.prepare(`INSERT INTO audit (shop_id, user_id, user_name, type, action, ref, summary, data, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(ses.shop.id, ses.user.id, str(ses.user.name, 80) || ses.user.mobile || '', type, action, ref == null ? null : String(ref), str(summary, 300), data ? JSON.stringify(data).slice(0, 4000) : null, now()).run();
  } catch (e) { console.log('audit failed', String(e && e.message || e)); } // the log must never break the action it records
}
async function auditList(DB, sid, type, limit = 200) {
  const ty = AUDIT_TYPES.includes(type) ? type : '';
  return (await DB.prepare(`SELECT id, user_name, type, action, ref, summary, at FROM audit WHERE shop_id=? ${ty ? 'AND type=?' : ''} ORDER BY id DESC LIMIT ?`).bind(...(ty ? [sid, ty, limit] : [sid, limit])).all()).results;
}
// ---- reports: online (confirmed and later, not cancelled) + counter (bills ok) together
async function report(DB, sid, from, to) {
  const on = await DB.prepare(`SELECT COUNT(*) n, COALESCE(SUM(items_total), 0) sales FROM orders WHERE shop_id=? AND stock_applied=1 AND status<>'cancelled' AND confirmed_at>=? AND confirmed_at<?`).bind(sid, from, to).first();
  const onCost = await DB.prepare(`SELECT COALESCE(SUM(i.qty*i.buy_price), 0) c FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.shop_id=? AND o.stock_applied=1 AND o.status<>'cancelled' AND o.confirmed_at>=? AND o.confirmed_at<?`).bind(sid, from, to).first();
  const bl = await DB.prepare(`SELECT COUNT(*) n, COALESCE(SUM(total), 0) sales, COALESCE(SUM(CASE WHEN pay_mode='cash' THEN paid ELSE 0 END), 0) cash, COALESCE(SUM(CASE WHEN pay_mode='upi' THEN paid ELSE 0 END), 0) upi, COALESCE(SUM(due), 0) due FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND created_at>=? AND created_at<?`).bind(sid, from, to).first();
  const blCost = await DB.prepare(`SELECT COALESCE(SUM(i.qty*i.buy_price), 0) c FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.status='ok' AND b.deleted_at IS NULL AND b.created_at>=? AND b.created_at<?`).bind(sid, from, to).first();
  const top = (await DB.prepare(`SELECT name, SUM(qty) qty, ROUND(SUM(qty*price), 2) amount FROM (
      SELECT i.name, i.qty, i.price FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.shop_id=? AND o.stock_applied=1 AND o.status<>'cancelled' AND o.confirmed_at>=? AND o.confirmed_at<?
      UNION ALL SELECT i.name, i.qty, i.price FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.status='ok' AND b.deleted_at IS NULL AND b.created_at>=? AND b.created_at<?) GROUP BY name ORDER BY qty DESC, amount DESC LIMIT 10`).bind(sid, from, to, sid, from, to).all()).results;
  const sales = r2(on.sales + bl.sales);
  // split bills (cash + UPI together) count their parts in the right bucket; expenses give the true profit (Phase 1)
  const splitRows = (await DB.prepare(`SELECT split_json, paid FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND split_json IS NOT NULL AND created_at>=? AND created_at<?`).bind(sid, from, to).all()).results;
  let cash = r2(bl.cash), upi = r2(bl.upi);
  for (const r of splitRows) { // a split bill's paid was counted under its dominant mode; move each part to its own bucket
    try { const s = JSON.parse(r.split_json); const sc = Number(s.cash) || 0, su = Number(s.upi) || 0, sd = Number(s.due) || 0;
      if (!sd) { if (su > sc) upi = r2(upi - r.paid); else cash = r2(cash - r.paid); }
      cash = r2(cash + sc); upi = r2(upi + su); } catch (_) {}
  }
  const exp = await DB.prepare(`SELECT COALESCE(SUM(amount), 0) e, COUNT(*) n FROM expenses WHERE shop_id=? AND at>=? AND at<?`).bind(sid, from, to).first();
  const gross = r2(sales - onCost.c - blCost.c);
  return { online: { orders: on.n, sales: r2(on.sales), profit: r2(on.sales - onCost.c) }, counter: { bills: bl.n, sales: r2(bl.sales), cash, upi, due: r2(bl.due), profit: r2(bl.sales - blCost.c) },
    sales, profit: gross, expenses: r2(exp.e), net_profit: r2(gross - exp.e), top };
}
async function stockValue(DB, sid) {
  const eff = EFF_STOCK_SQL;
  return DB.prepare(`SELECT COUNT(*) items, COALESCE(SUM(${eff}), 0) pieces, ROUND(COALESCE(SUM(${eff}*buy_price), 0), 2) buy_value, ROUND(COALESCE(SUM(${eff}*sell_price), 0), 2) sell_value FROM products WHERE shop_id=? AND deleted=0`).bind(sid).first();
}
async function lowStock(DB, sid) {
  const eff = EFF_STOCK_SQL; const alert = stockAlertSql('products');
  const rows = (await DB.prepare(`SELECT id, name, stock, ${eff} effective_stock, low_stock, barcode, (SELECT COUNT(*) FROM product_variants v WHERE v.product_id=products.id AND v.active=1) vcount FROM products WHERE shop_id=? AND deleted=0 AND ${eff}<=${alert} ORDER BY effective_stock ASC, name LIMIT 200`).bind(sid).all()).results;
  return rows.map((r) => ({ ...r, raw_stock: r.stock, stock: r.effective_stock }));
}
async function dueTotals(DB, sid) {
  const r = (await DB.prepare(`SELECT p.type, SUM(CASE WHEN bal>0 THEN bal ELSE 0 END) amt FROM (SELECT party_id, SUM(amount) bal FROM ledger WHERE shop_id=? GROUP BY party_id) x JOIN parties p ON p.id=x.party_id GROUP BY p.type`).bind(sid).all()).results;
  const o = { collect: 0, pay: 0 }; for (const x of r) { if (x.type === 'customer') o.collect = r2(x.amt); else o.pay = r2(x.amt); } return o;
}

// History: sales bills + purchases (stock in) + payments + online orders in one timeline (newest first), each row links to its screen.
async function historyList(DB, sid, { from, to, types, q, limit = 300 }) {
  const w = String(q || '').trim().toLowerCase().slice(0, 60); const like = '%' + w + '%'; const num = /^#?\d{1,9}$/.test(w) ? w.replace('#', '') : null;
  const rows = []; const tot = {}; const all = async (sql, ...a) => (await DB.prepare(sql).bind(...a).all()).results;
  if (types.includes('sale')) {
    const qs = w ? ` AND (LOWER(COALESCE(customer_name,'')) LIKE ? OR COALESCE(phone,'') LIKE ?${num ? ' OR no=?' : ''})` : '';
    const a = w ? [like, like, ...(num ? [Number(num)] : [])] : [];
    for (const b of await all(`SELECT id, no, customer_name, phone, total, pay_mode, paid, due, status, created_at FROM bills WHERE shop_id=? AND status<>'pending' AND deleted_at IS NULL AND created_at>=? AND created_at<?${qs} ORDER BY created_at DESC LIMIT ?`, sid, from, to, ...a, limit))
      rows.push({ type: 'sale', id: b.id, ref: '#' + b.no, title: b.customer_name || 'Walk-in customer', sub: b.phone || '', amount: r2(b.total), mode: b.pay_mode, status: b.status, at: b.created_at, href: '#billview/' + b.id });
  }
  if (types.includes('order')) {
    const qs = w ? ` AND (LOWER(COALESCE(name,'')) LIKE ? OR COALESCE(phone,'') LIKE ? OR LOWER(no) LIKE ?)` : ''; const a = w ? [like, like, like] : [];
    for (const o of await all(`SELECT id, no, name, phone, total, pay_method, pay_status, status, created_at FROM orders WHERE shop_id=? AND created_at>=? AND created_at<?${qs} ORDER BY created_at DESC LIMIT ?`, sid, from, to, ...a, limit))
      rows.push({ type: 'order', id: o.id, ref: o.no, title: o.name || 'Online customer', sub: o.phone || '', amount: r2(o.total), mode: o.pay_method, status: o.status, at: o.created_at, href: '#orders/all' });
  }
  if (types.includes('payment')) {
    const qs = w ? ` AND (LOWER(COALESCE(p.name,'')) LIKE ? OR COALESCE(p.phone,'') LIKE ?)` : ''; const a = w ? [like, like] : [];
    for (const l of await all(`SELECT l.id, l.amount, l.kind, l.note, l.at, p.id pid, p.name, p.phone, p.type FROM ledger l JOIN parties p ON p.id=l.party_id AND p.shop_id=l.shop_id WHERE l.shop_id=? AND l.kind IN ('payment','paid') AND l.at>=? AND l.at<?${qs} ORDER BY l.at DESC LIMIT ?`, sid, from, to, ...a, limit))
      rows.push({ type: 'payment', id: l.id, ref: '', title: l.name || l.phone || 'Party', sub: l.note || '', amount: r2(-l.amount), mode: l.kind === 'paid' ? 'out' : 'in', status: 'ok', at: l.at, href: '#party/' + l.pid });
  }
  if (types.includes('purchase')) {
    const qs = w ? ` AND (LOWER(p.name) LIKE ? OR LOWER(COALESCE(pa.name,'')) LIKE ? OR COALESCE(pa.phone,'') LIKE ?)` : ''; const a = w ? [like, like, like] : [];
    for (const m of await all(`SELECT m.id, m.delta, m.buy_price, m.at, m.product_id, p.name item, pa.name supplier FROM stock_moves m JOIN products p ON p.id=m.product_id AND p.shop_id=m.shop_id LEFT JOIN parties pa ON pa.id=m.party_id WHERE m.shop_id=? AND m.kind='in' AND m.at>=? AND m.at<?${qs} ORDER BY m.at DESC LIMIT ?`, sid, from, to, ...a, limit))
      rows.push({ type: 'purchase', id: m.id, ref: m.delta + ' pcs', title: m.item, sub: m.supplier || '', amount: r2(m.delta * (m.buy_price || 0)), mode: '', status: 'ok', at: m.at, href: '#item/' + m.product_id });
  }
  rows.sort((x, y) => y.at - x.at || y.id - x.id);
  for (const t of HISTORY_TYPES) { const R = rows.filter((x) => x.type === t && x.status !== 'void' && x.status !== 'cancelled' && !(t === 'payment' && x.mode === 'out')); tot[t] = { n: R.length, amount: r2(R.reduce((s, x) => s + x.amount, 0)) }; }
  const po = rows.filter((x) => x.type === 'payment' && x.mode === 'out'); tot.paid_out = { n: po.length, amount: r2(po.reduce((s, x) => s + x.amount, 0)) };
  return { rows: rows.slice(0, limit), more: rows.length > limit, totals: tot };
}

// ---- v1.21 dead-stock report: in-stock items with no sale for N days (never-sold items count from the day they were added)
async function deadStock(DB, sid, days) {
  const eff = effStockSql('p');
  const rows = (await DB.prepare(`SELECT p.id, p.name, p.category, ${eff} stock, p.buy_price, p.sell_price, p.created_at,
    (SELECT MAX(x.at) FROM (
      SELECT b.created_at at FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.product_id=p.id AND b.shop_id=p.shop_id AND b.status='ok' AND b.deleted_at IS NULL
      UNION ALL SELECT o.confirmed_at at FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.shop_id=p.shop_id AND o.stock_applied=1 AND o.status<>'cancelled') x) last_sold
    FROM products p WHERE p.shop_id=? AND p.deleted=0 AND ${eff}>0`).bind(sid).all()).results;
  const t = now(); const items = [];
  for (const p of rows) {
    const ref = p.last_sold || p.created_at || t; const idle = Math.floor((t - ref) / 86400e3);
    if (idle >= days) items.push({ id: p.id, name: p.name, category: p.category, stock: p.stock, buy_price: p.buy_price || 0, sell_price: p.sell_price, stuck: r2(p.stock * (p.buy_price || 0)), last_sold_at: p.last_sold || null, days_idle: idle });
  }
  items.sort((a, b) => b.stuck - a.stuck || b.days_idle - a.days_idle);
  return { days, count: items.length, total_stuck: r2(items.reduce((a, x) => a + x.stuck, 0)), items: items.slice(0, 500) };
}
// ---- v1.21 coupons (online store offer codes)
async function couponByCode(DB, sid, code) { return DB.prepare(`SELECT * FROM coupons WHERE shop_id=? AND code=?`).bind(sid, code).first(); }
async function applyCoupon(DB, sid, codeRaw, itemsTotal, ctx = {}) {
  const code = cleanCouponCode(codeRaw); if (!code) return { ok: false, error: 'This coupon code is not valid' };
  const sc = await scratchCouponCheck(DB, sid, null, code, itemsTotal); // scratch-card coupon (SCR-…): single-use, checked before normal coupons
  if (sc) return sc.ok ? { ok: true, coupon: sc.coupon, discount: sc.discount, free_ship: false } : sc;
  const cpn = await couponByCode(DB, sid, code); const r = couponDiscount(cpn, itemsTotal, now());
  if (!r.ok) return r;
  if (cpn.scope === 'category' && cpn.category && ctx.categories && !ctx.categories.includes(cpn.category)) return { ok: false, error: 'This coupon is for another category' };
  if (cpn.scope === 'product' && cpn.scope_id && ctx.product_ids && !ctx.product_ids.includes(Number(cpn.scope_id))) return { ok: false, error: 'This coupon is for another product' };
  if (cpn.first_order_only && ctx.phone) { const prev = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND phone=? AND status<>'cancelled'`).bind(sid, cleanPhone(ctx.phone)).first(); if (prev && prev.c > 0) return { ok: false, error: 'This coupon is only for the first order' }; }
  let discount = r.discount;
  if (cpn.max_discount > 0) discount = Math.min(discount, r2(cpn.max_discount));
  return { ok: true, coupon: cpn, discount, free_ship: cpn.kind === 'ship' };
}
async function saveCoupon(DB, sid, b, id) {
  const code = cleanCouponCode(b.code); if (!code) return { ok: false, error: 'Coupon code: 3-20 letters/numbers (example: EID10)' };
  const kind = b.kind === 'flat' ? 'flat' : b.kind === 'ship' ? 'ship' : 'percent';
  const value = kind === 'ship' ? 0 : money(b.value); if (kind !== 'ship' && !(value > 0)) return { ok: false, error: 'Write the discount value' };
  if (kind === 'percent' && value > 100) return { ok: false, error: 'Percent discount cannot be more than 100' };
  const minOrder = b.min_order === '' || b.min_order == null ? 0 : money(b.min_order); if (!Number.isFinite(minOrder)) return { ok: false, error: 'Minimum order is not right' };
  let expires = null;
  if (b.expires) { const d = String(b.expires); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, error: 'Expiry date is not right' }; expires = Date.parse(d + 'T00:00:00Z') - IST + 86400e3 - 1; }
  let starts = null;
  if (b.starts) { const d = String(b.starts); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, error: 'Start date is not right' }; starts = Date.parse(d + 'T00:00:00Z') - IST; }
  const active = b.active === false || b.active === 0 || b.active === '0' ? 0 : 1;
  const scope = ['all', 'category', 'product'].includes(b.scope) ? b.scope : 'all';
  const clash = await DB.prepare(`SELECT id FROM coupons WHERE shop_id=? AND code=? AND id<>?`).bind(sid, code, id || 0).first();
  if (clash) return { ok: false, error: 'This coupon code already exists' };
  const extra = [scope, scope === 'product' ? (Number(b.scope_id) || null) : null, b.first_order_only ? 1 : 0, b.auto_apply ? 1 : 0, Math.max(0, money(b.max_discount) || 0), starts, scope === 'category' ? str(b.category, 40) : null];
  if (id) { const u = await DB.prepare(`UPDATE coupons SET code=?, kind=?, value=?, min_order=?, expires_at=?, active=?, scope=?, scope_id=?, first_order_only=?, auto_apply=?, max_discount=?, starts_at=?, category=? WHERE id=? AND shop_id=?`).bind(code, kind, value, minOrder, expires, active, ...extra, id, sid).run();
    return u.meta.changes ? { ok: true, id } : { ok: false, error: 'Coupon not found', status: 404 }; }
  const r = await DB.prepare(`INSERT INTO coupons (shop_id, code, kind, value, min_order, expires_at, active, used_count, created_at, scope, scope_id, first_order_only, auto_apply, max_discount, starts_at, category) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, code, kind, value, minOrder, expires, active, now(), ...extra).run();
  return { ok: true, id: r.meta.last_row_id };
}
// ---- v1.21 staff attendance + salary
const monthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || '')) ? String(m) : dayOf(now()).slice(0, 7);
async function staffMonth(DB, sid, month) {
  const staff = (await DB.prepare(`SELECT * FROM staff WHERE shop_id=? ORDER BY active DESC, name`).bind(sid).all()).results;
  const att = (await DB.prepare(`SELECT staff_id, day, present, in_at, out_at, photo_id, lat, lng FROM attendance WHERE shop_id=? AND day LIKE ?`).bind(sid, month + '-%').all()).results;
  const pays = (await DB.prepare(`SELECT * FROM salary_payments WHERE shop_id=? AND month=? ORDER BY paid_at DESC`).bind(sid, month).all()).results;
  const today = dayOf(now());
  return staff.map((s) => {
    const days = {}; let presentDays = 0; for (const a of att) if (a.staff_id === s.id) { days[a.day] = !!a.present; if (a.present) presentDays++; }
    const mine = pays.filter((p) => p.staff_id === s.id); const paid = r2(mine.reduce((a, p) => a + p.amount, 0));
    const ta = att.find((a) => a.staff_id === s.id && a.day === today) || {};
    return { id: s.id, name: s.name, phone: s.phone || '', monthly_salary: s.monthly_salary || 0, active: !!s.active, today_present: days[today] === undefined ? null : days[today],
      present_days: presentDays, days, paid, due: r2(Math.max(0, (s.monthly_salary || 0) - paid)), payments: mine.map((p) => ({ id: p.id, amount: p.amount, note: p.note || '', paid_at: p.paid_at })),
      target: s.target || 0, commission_pct: s.commission_pct || 0, incentive: s.incentive || 0, leave_days: s.leave_days || 0, overtime_hours: s.overtime_hours || 0, salary_date: s.salary_date || 0, id_card_no: s.id_card_no || '', fingerprint_on: s.fingerprint_on || 0, photo_id: s.photo_id || null, login_photo: s.login_photo || null, pin_set: !!s.pin_hash, doc_json: s.doc_json || '', today_in: ta.in_at || null, today_out: ta.out_at || null, today_photo: ta.photo_id || null };
  });
}

// ---------------------------------------------------------------- v2.0.0 feature data layer
// ---- returns & exchanges (Step 11/53): restock, refund money/coins/wallet, keep the paper trail
async function createReturn(DB, sid, b) {
  const settings = await shopSettings(DB, { id: sid, name: '', slug: '' });
  if (String(settings.return_on) === '0') return { ok: false, error: 'Returns are switched OFF in Settings' };
  let bill = null, order = null, srcLines = [], phone = '', name = '';
  if (b.bill_id) { bill = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=? AND status='ok'`).bind(Number(b.bill_id), sid).first(); if (!bill) return { ok: false, error: 'Bill not found' }; srcLines = (await DB.prepare(`SELECT * FROM bill_items WHERE bill_id=?`).bind(bill.id).all()).results; phone = bill.phone || ''; name = bill.customer_name || ''; }
  else if (b.order_id) { order = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=?`).bind(Number(b.order_id), sid).first(); if (!order) return { ok: false, error: 'Order not found' }; if (order.status !== 'delivered') return { ok: false, error: 'Only delivered orders can be returned' }; srcLines = await orderItems(DB, sid, order.id); phone = order.phone || ''; name = order.name || ''; }
  else return { ok: false, error: 'Pick a bill or an order' };
  const deliveredAt = order ? order.delivered_at : bill.created_at;
  const win = returnWindowOk(deliveredAt, settings, now()); if (!win.ok && !b.force) return { ok: false, error: win.note };
  const want = Array.isArray(b.items) ? b.items : [];
  if (!want.length) return { ok: false, error: 'Pick the items being returned' };
  const prior = await returnedInfo(DB, sid, bill ? { bill_id: bill.id } : { order_id: order.id }); // earlier returns count against this one
  const lines = []; let amount = 0;
  for (const w of want) {
    const src = srcLines.find((x) => x.id === Number(w.item_id) || (x.product_id === Number(w.product_id) && (x.variant_id || 0) === Number(w.variant_id || 0)));
    if (!src) return { ok: false, error: 'An item is not on this bill/order' };
    const q = intQty(w.qty); if (!q || q > src.qty) return { ok: false, error: `Return quantity for "${src.name}" is not right` };
    const key = (src.product_id || 0) + '|' + (src.variant_id || 0);
    const already = (prior.qtyByKey[key] || 0) + lines.filter((l) => (l.product_id || 0) + '|' + (l.variant_id || 0) === key).reduce((a, l) => a + l.qty, 0);
    if (already + q > src.qty) return { ok: false, error: `"${src.name}" was already returned. Only ${Math.max(0, src.qty - already)} left to return.` };
    lines.push({ product_id: src.product_id, variant_id: src.variant_id || null, variant_name: src.variant_name || null, name: src.name, qty: q, price: src.price });
    amount = r2(amount + q * src.price);
  }
  const mode = ['cash', 'wallet', 'coins', 'exchange'].includes(b.refund_mode) ? b.refund_mode : 'cash';
  const t = now();
  const retId = (await DB.prepare(`INSERT INTO returns (shop_id, bill_id, order_id, party_id, customer_name, phone, items_json, amount, refund_mode, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'done', ?)`)
    .bind(sid, bill ? bill.id : null, order ? order.id : null, bill ? bill.party_id : null, name, phone, JSON.stringify(lines), amount, mode, str(b.reason, 200), t).run()).meta.last_row_id;
  await moveStock(DB, sid, lines.filter((l) => l.product_id), +1, 'return', 'return:' + retId, str(b.reason, 120) || null);
  // money back: wallet/coins refunded in-app; cash is recorded (owner hands it over); exchange = new bill covers it
  if (mode === 'wallet' && phone) await walletMove(DB, sid, phone, name, amount, 'return', 'return:' + retId, 'Return refund');
  if (mode === 'coins' && phone) { const cfg = coinCfg(settings); const coins = cfg.value > 0 ? Math.floor(amount / cfg.value) : 0; if (coins) await coinMoveByPhone(DB, sid, phone, name, coins, 'refund', 'return:' + retId, 'Return refund in Bcoin'); }
  // claw back a fair share of the coins this sale earned (bills AND orders; cumulative so repeats cannot over-claw)
  const srcTotal = bill ? bill.total : order.total;
  const earned = bill ? (bill.coins_earned || 0) : await coinLedgerSum(DB, sid, 'order:' + order.id, ['earn']);
  const cumAmount = r2(prior.total + amount);
  if (earned > 0 && srcTotal > 0 && phone) {
    const target = Math.floor(earned * Math.min(cumAmount, srcTotal) / srcTotal);
    const alreadyClawed = bill
      ? -(await (async () => { const refs = prior.ids.map((x) => 'return:' + x); if (!refs.length) return 0; const r = await DB.prepare(`SELECT COALESCE(SUM(delta), 0) s FROM coin_ledger WHERE shop_id=? AND kind='clawback' AND ref IN (${refs.map(() => '?').join(',')})`).bind(sid, ...refs).first(); return r ? r.s : 0; })())
      : -(await coinLedgerSum(DB, sid, 'order:' + order.id, ['clawback']));
    const back = target - alreadyClawed;
    if (back > 0) await coinMoveByPhone(DB, sid, phone, name, -back, 'clawback', bill ? 'return:' + retId : 'order:' + order.id, 'Return: earned coins adjusted');
  }
  // reward undo on return (audit 2026-12-11): a scratch card is withdrawn once the kept amount falls below its minimum;
  // a fully returned order also reverses its referral and group rewards
  const kept = r2(srcTotal - cumAmount);
  if (kept < scratchCfg(settings).min_amount) { if (order) await scratchClawback(DB, sid, settings, order); else await scratchClawbackBill(DB, sid, settings, bill); }
  if (order && kept <= 0.01) { await reverseReferralForOrder(DB, sid, order); await clawGroupCoins(DB, sid, order); }
  if (bill) await DB.prepare(`UPDATE bills SET return_status='returned' WHERE id=?`).bind(bill.id).run();
  if (order) await DB.prepare(`UPDATE orders SET return_status='returned', return_reason=? WHERE id=?`).bind(str(b.reason, 200), order.id).run();
  await notify(DB, sid, 'owner', 'Return done', `${name || phone || 'Customer'} returned items worth ${rs(amount)} (${mode}).`, 'return', 'return:' + retId);
  return { ok: true, id: retId, amount, refund_mode: mode };
}
// ---- expenses, day-close, cash count (Phase 1 + Steps 22/28/43)
const EXPENSE_CATS = ['Rent', 'Electricity', 'Transport', 'Packing', 'Tea & Food', 'Repair', 'Salary Advance', 'Marketing', 'Other'];
async function saveExpense(DB, sid, b, id) {
  const amount = money(b.amount); if (!(amount > 0)) return { ok: false, error: 'Write the amount' };
  const cat = EXPENSE_CATS.includes(b.category) ? b.category : 'Other';
  const at = /^\d{4}-\d{2}-\d{2}$/.test(String(b.day || '')) ? Date.parse(b.day + 'T12:00:00Z') - IST : now();
  if (id) { const u = await DB.prepare(`UPDATE expenses SET category=?, amount=?, note=?, photo_id=?, at=? WHERE id=? AND shop_id=?`).bind(cat, amount, str(b.note, 200), Number(b.photo_id) || null, at, id, sid).run(); return u.meta.changes ? { ok: true, id } : { ok: false, error: 'Expense not found', status: 404 }; }
  const r = await DB.prepare(`INSERT INTO expenses (shop_id, category, amount, note, photo_id, at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, cat, amount, str(b.note, 200), Number(b.photo_id) || null, at, now()).run();
  return { ok: true, id: r.meta.last_row_id };
}
async function dayClose(DB, sid, day) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? String(day) : dayOf(now());
  const from = Date.parse(d + 'T00:00:00Z') - IST, to = from + 86400e3;
  const R = await report(DB, sid, from, to);
  const pays = await DB.prepare(`SELECT COALESCE(SUM(-amount), 0) received FROM ledger WHERE shop_id=? AND kind='payment' AND at>=? AND at<?`).bind(sid, from, to).first();
  const supPays = await DB.prepare(`SELECT COALESCE(SUM(-amount), 0) paid FROM ledger WHERE shop_id=? AND kind='paid' AND at>=? AND at<?`).bind(sid, from, to).first();
  const opening = (await DB.prepare(`SELECT opening_cash FROM day_closes WHERE shop_id=? AND day<? ORDER BY day DESC LIMIT 1`).bind(sid, d).first()) || {};
  return { day: d, opening_cash: r2(opening.opening_cash || 0), sales: R.sales, cash: R.counter.cash, upi: R.counter.upi, due_given: R.counter.due, dues_received: r2(pays.received), supplier_paid: r2(supPays.paid), expenses: R.expenses, net_profit: R.net_profit, bills: R.counter.bills, orders: R.online.orders, expected_cash: r2((opening.opening_cash || 0) + R.counter.cash + pays.received - supPays.paid - R.expenses) };
}
async function saveDayClose(DB, sid, b) {
  const D = await dayClose(DB, sid, b.day);
  const counted = money(b.counted_cash); if (!Number.isFinite(counted)) return { ok: false, error: 'Write the counted cash' };
  await DB.prepare(`INSERT INTO day_closes (shop_id, day, opening_cash, cash_sales, upi_sales, dues_received, expenses, counted_cash, diff, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(shop_id, day) DO UPDATE SET counted_cash=excluded.counted_cash, diff=excluded.diff, note=excluded.note, at=excluded.at`)
    .bind(sid, D.day, D.opening_cash, D.cash, D.upi, D.dues_received, D.expenses, counted, r2(counted - D.expected_cash), str(b.note, 200), now()).run();
  return { ok: true, ...D, counted_cash: counted, diff: r2(counted - D.expected_cash) };
}
// ---- stock tools: audit, damage, adjustment with reason, mismatch check (Steps 14/15/41/64)
async function stockAudit(DB, sid, counts) {
  const items = Array.isArray(counts) ? counts.slice(0, 1000) : []; const diffs = [];
  for (const c of items) {
    const p = await getProduct(DB, sid, c.product_id); if (!p) continue;
    const counted = Math.max(0, Math.round(Number(c.counted) || 0));
    if (counted !== p.stock) diffs.push({ product_id: p.id, name: p.name, system: p.stock, counted, diff: counted - p.stock });
  }
  const id = (await DB.prepare(`INSERT INTO stock_audits (shop_id, items_json, diff_json, note, at) VALUES (?, ?, ?, ?, ?)`).bind(sid, JSON.stringify(items), JSON.stringify(diffs), diffs.length ? `${diffs.length} items differ` : 'All matched', now()).run()).meta.last_row_id;
  return { ok: true, id, diffs, matched: items.length - diffs.length };
}
async function stockAuditApply(DB, sid, auditId) {
  const a = await DB.prepare(`SELECT * FROM stock_audits WHERE id=? AND shop_id=?`).bind(Number(auditId), sid).first(); if (!a) return { ok: false, error: 'Audit not found', status: 404 };
  const diffs = JSON.parse(a.diff_json || '[]'); const t = now();
  for (const d of diffs) await DB.batch([DB.prepare(`UPDATE products SET stock=?, updated_at=? WHERE id=? AND shop_id=?`).bind(d.counted, t, d.product_id, sid),
    DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, delta, kind, note, stock_after, at) VALUES (?, ?, ?, 'audit', 'Stock audit correction', ?, ?)`).bind(sid, d.product_id, d.diff, d.counted, t)]);
  return { ok: true, corrected: diffs.length };
}
async function damageEntry(DB, sid, b) {
  const p = await getProduct(DB, sid, b.product_id); if (!p) return { ok: false, error: 'Item not found' };
  const q = intQty(b.qty); if (!q) return { ok: false, error: 'Quantity must be 1 or more' };
  const variantId = Number(b.variant_id) || null;
  const mv = await moveStock(DB, sid, [{ product_id: p.id, variant_id: variantId, qty: q }], -1, 'damage', null, str(b.reason, 120) || 'Damaged');
  if (!mv.ok) return mv;
  const id = (await DB.prepare(`INSERT INTO damage_entries (shop_id, product_id, variant_id, qty, reason, photo_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, p.id, variantId, q, str(b.reason, 200), Number(b.photo_id) || null, now()).run()).meta.last_row_id;
  return { ok: true, id };
}
async function stockAdjust(DB, sid, b) {
  const p = await getProduct(DB, sid, b.product_id); if (!p) return { ok: false, error: 'Item not found' };
  const target = Math.round(Number(b.stock)); if (!Number.isInteger(target) || target < 0 || target > 999999) return { ok: false, error: 'Stock must be a whole number' };
  const reason = str(b.reason, 120); if (!reason) return { ok: false, error: 'Write the reason for this stock change' };
  const variantId = Number(b.variant_id) || null; const t = now();
  if (variantId) {
    const v = await DB.prepare(`SELECT * FROM product_variants WHERE id=? AND shop_id=?`).bind(variantId, sid).first(); if (!v) return { ok: false, error: 'Variant not found' };
    await DB.batch([DB.prepare(`UPDATE product_variants SET stock=? WHERE id=?`).bind(target, variantId),
      DB.prepare(`UPDATE products SET stock=(SELECT COALESCE(SUM(stock), 0) FROM product_variants WHERE product_id=? AND active=1), updated_at=? WHERE id=?`).bind(p.id, t, p.id),
      DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, variant_id, delta, kind, note, stock_after, at) VALUES (?, ?, ?, ?, 'adjust', ?, ?, ?)`).bind(sid, p.id, variantId, target - v.stock, reason, target, t)]);
    return { ok: true, stock: target };
  }
  const delta = target - p.stock;
  await DB.batch([DB.prepare(`UPDATE products SET stock=?, updated_at=? WHERE id=? AND shop_id=?`).bind(target, t, p.id, sid),
    DB.prepare(`INSERT INTO stock_moves (shop_id, product_id, delta, kind, note, stock_after, at) VALUES (?, ?, ?, 'adjust', ?, ?, ?)`).bind(sid, p.id, delta, reason, target, t)]);
  return { ok: true, stock: target };
}
async function stockMismatch(DB, sid) { // Stock Mismatch Alert (Step 64): product total vs variant sum, negative moves
  const rows = (await DB.prepare(`SELECT p.id, p.name, p.stock, (SELECT COALESCE(SUM(stock), 0) FROM product_variants v WHERE v.product_id=p.id AND v.active=1) vsum, (SELECT COUNT(*) FROM product_variants v WHERE v.product_id=p.id AND v.active=1) vcount FROM products p WHERE p.shop_id=? AND p.deleted=0`).bind(sid).all()).results;
  const bad = rows.filter((r) => r.vcount > 0 && r.stock !== r.vsum).map((r) => ({ id: r.id, name: r.name, stock: r.stock, variant_sum: r.vsum }));
  return { ok: true, mismatches: bad, count: bad.length };
}
// ---- stock transfer between the owner's businesses (Steps 13/46/57)
async function stockTransfer(DB, ses, b) {
  const fromId = ses.shop.id; const toId = Number(b.to_shop_id);
  const mine = await ownerShops(DB, ses.user.id); if (!mine.some((s) => s.id === toId) || toId === fromId) return { ok: false, error: 'Pick another of your businesses' };
  const p = await getProduct(DB, fromId, b.product_id); if (!p) return { ok: false, error: 'Item not found' };
  const q = intQty(b.qty); if (!q) return { ok: false, error: 'Quantity must be 1 or more' };
  const mv = await moveStock(DB, fromId, [{ product_id: p.id, variant_id: Number(b.variant_id) || null, qty: q }], -1, 'transfer-out', null, 'Transfer to business #' + toId);
  if (!mv.ok) return mv;
  let target = await DB.prepare(`SELECT * FROM products WHERE shop_id=? AND deleted=0 AND LOWER(name)=LOWER(?) ORDER BY id LIMIT 1`).bind(toId, p.name).first();
  if (!target) { const c = await createProduct(DB, toId, { name: p.name, category: p.category, sell_price: p.sell_price, buy_price: p.buy_price, mrp: p.mrp, stock: 0, description: p.description, photos: [] }); if (!c.ok) return c; target = await getProduct(DB, toId, c.id); }
  await moveStock(DB, toId, [{ product_id: target.id, qty: q }], +1, 'transfer-in', null, 'Transfer from business #' + fromId);
  const note = `Transfer: ${p.name} × ${q} from ${ses.shop.name} to ${(mine.find((s) => s.id === toId) || {}).name || ''} on ${dayOf(now())}`;
  const id = (await DB.prepare(`INSERT INTO stock_transfers (owner_id, from_shop_id, to_shop_id, product_id, to_product_id, variant_id, qty, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(ses.user.id, fromId, toId, p.id, target.id, Number(b.variant_id) || null, q, note, now()).run()).meta.last_row_id;
  return { ok: true, id, note };
}
// ---- supplier tools (Steps 12/28/30/31/37/44/64): orders are DRAFTS until the owner OKs the WhatsApp send
function supplierOrderText(shopName, supplierName, items, note) {
  const lines = [`Hello ${supplierName || ''}, this is ${shopName}.`, 'Please send these items:'];
  items.forEach((x, i) => lines.push(`${i + 1}. ${x.name} × ${x.qty}`));
  if (note) lines.push(note);
  lines.push('Thank you!');
  return lines.join('\n');
}
async function supplierOrderSave(DB, sid, shopName, b) {
  const supplier = await findOrMakeParty(DB, sid, 'supplier', b.supplier_name, b.supplier_phone);
  if (!supplier) return { ok: false, error: 'Write the supplier name' };
  const items = (Array.isArray(b.items) ? b.items : []).map((x) => ({ name: str(x && x.name, 100), qty: Math.max(1, Math.round(Number(x && x.qty) || 1)) })).filter((x) => x.name).slice(0, 50);
  if (!items.length) return { ok: false, error: 'Add at least one item' };
  const text = supplierOrderText(shopName, supplier.name, items, str(b.note, 200));
  const id = (await DB.prepare(`INSERT INTO supplier_orders (shop_id, supplier_id, items_json, text, status, created_at) VALUES (?, ?, ?, ?, 'draft', ?)`).bind(sid, supplier.id, JSON.stringify(items), text, now()).run()).meta.last_row_id;
  return { ok: true, id, text, wa_link: supplier.phone ? `https://wa.me/91${supplier.phone}?text=${encodeURIComponent(text)}` : '', needs_ok: true };
}
// ---- report extras (Steps 6/19/21/22/25/39/44/47/63)
async function dailySales(DB, sid, days) {
  const out = []; const today = dayStart(now());
  for (let i = days - 1; i >= 0; i--) { const from = today - i * 86400e3; const R = await report(DB, sid, from, from + 86400e3); out.push({ day: dayOf(from), sales: R.sales, profit: R.profit, bills: R.counter.bills, orders: R.online.orders }); }
  return out;
}
async function productProfit(DB, sid, from, to) {
  const rows = (await DB.prepare(`SELECT name, SUM(qty) qty, ROUND(SUM(qty*price), 2) sales, ROUND(SUM(qty*buy_price), 2) cost, SUM(CASE WHEN buy_price>0 THEN qty ELSE 0 END) costed_qty FROM (
    SELECT i.name, i.qty, i.price, i.buy_price FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.status='ok' AND b.deleted_at IS NULL AND b.created_at>=? AND b.created_at<?
    UNION ALL SELECT i.name, i.qty, i.price, i.buy_price FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.shop_id=? AND o.stock_applied=1 AND o.status<>'cancelled' AND o.confirmed_at>=? AND o.confirmed_at<?)
    GROUP BY name ORDER BY (sales-cost) DESC LIMIT 200`).bind(sid, from, to, sid, from, to).all()).results;
  return rows.map((r) => { const costSet = r.qty > 0 && r.costed_qty >= r.qty; return { ...r, cost_set: costSet, profit: costSet ? r2(r.sales - r.cost) : null, margin_pct: costSet && r.sales > 0 ? r2((r.sales - r.cost) / r.sales * 100) : null }; });
}
async function peakHours(DB, sid, from, to) {
  const rows = (await DB.prepare(`SELECT created_at FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND created_at>=? AND created_at<?`).bind(sid, from, to).all()).results;
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, bills: 0 }));
  for (const r of rows) { const h = new Date(r.created_at + IST).getUTCHours(); hours[h].bills++; }
  const peak = hours.reduce((a, b) => (b.bills > a.bills ? b : a), hours[0]);
  return { hours, peak_hour: peak.hour, peak_bills: peak.bills };
}
async function categoryStock(DB, sid) {
  const eff = effStockSql('p');
  return (await DB.prepare(`SELECT c.slug, c.name, COUNT(p.id) items, COALESCE(SUM(${eff}), 0) pieces, ROUND(COALESCE(SUM(${eff}*p.buy_price), 0), 2) value FROM categories c LEFT JOIN products p ON p.shop_id=c.shop_id AND p.category=c.slug AND p.deleted=0 WHERE c.shop_id=? GROUP BY c.id ORDER BY c.sort, c.id`).bind(sid).all()).results;
}
async function expiryLists(DB, sid) {
  const today = dayOf(now()); const in30 = dayOf(now() + 30 * 86400e3);
  const soon = (await DB.prepare(`SELECT id, name, stock, expiry_date, sell_price FROM products WHERE shop_id=? AND deleted=0 AND expiry_date IS NOT NULL AND expiry_date>=? AND expiry_date<=? ORDER BY expiry_date LIMIT 200`).bind(sid, today, in30).all()).results;
  const expired = (await DB.prepare(`SELECT id, name, stock, expiry_date, sell_price FROM products WHERE shop_id=? AND deleted=0 AND expiry_date IS NOT NULL AND expiry_date<? ORDER BY expiry_date LIMIT 200`).bind(sid, today).all()).results;
  return { expiring_soon: soon, expired };
}
async function bakiLists(DB, sid) {
  const customers = await partiesList(DB, sid, 'customer');
  const t = now();
  const enriched = [];
  for (const c of customers.filter((x) => x.balance > 0)) {
    const first = await DB.prepare(`SELECT MIN(at) a FROM ledger WHERE shop_id=? AND party_id=? AND amount>0`).bind(sid, c.id).first();
    const oldestDays = first && first.a ? Math.floor((t - first.a) / 86400e3) : 0;
    enriched.push({ ...c, oldest_due_days: oldestDays });
  }
  enriched.sort((a, b) => b.oldest_due_days - a.oldest_due_days || b.balance - a.balance);
  return { collection: enriched, total: r2(enriched.reduce((a, x) => a + x.balance, 0)), count: enriched.length };
}
async function customerHistory(DB, sid, partyId) {
  const p = await partyById(DB, sid, partyId); if (!p) return null;
  const bills = (await DB.prepare(`SELECT id, no, total, paid, due, pay_mode, status, created_at FROM bills WHERE shop_id=? AND party_id=? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 100`).bind(sid, partyId).all()).results;
  const orders = p.phone ? (await DB.prepare(`SELECT id, no, total, status, pay_status, created_at FROM orders WHERE shop_id=? AND phone=? ORDER BY created_at DESC LIMIT 100`).bind(sid, p.phone).all()).results : [];
  const ledger = (await DB.prepare(`SELECT id, amount, kind, note, at FROM ledger WHERE shop_id=? AND party_id=? ORDER BY at DESC LIMIT 200`).bind(sid, partyId).all()).results;
  const favs = (await DB.prepare(`SELECT i.name, SUM(i.qty) qty FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.party_id=? AND b.status='ok' GROUP BY i.name ORDER BY qty DESC LIMIT 5`).bind(sid, partyId).all()).results;
  return { party: p, bills, orders, ledger, favourites: favs, balance: r2(ledger.reduce((a, l) => a + l.amount, 0)) };
}
async function topCustomers(DB, sid, from, to) {
  return (await DB.prepare(`SELECT customer_name name, phone, COUNT(*) bills, ROUND(SUM(total), 2) spent FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND created_at>=? AND created_at<? AND (phone<>'' OR customer_name<>'') GROUP BY phone, customer_name ORDER BY spent DESC LIMIT 20`).bind(sid, from, to).all()).results;
}
async function partyCredit(DB, sid, partyId) {
  const p = await partyById(DB, sid, partyId); if (!p) return null;
  const bills = (await DB.prepare(`SELECT COUNT(*) c, COALESCE(SUM(total), 0) spent FROM bills WHERE shop_id=? AND party_id=? AND status='ok' AND deleted_at IS NULL`).bind(sid, partyId).first());
  const pays = (await DB.prepare(`SELECT COUNT(*) c FROM ledger WHERE shop_id=? AND party_id=? AND kind='payment'`).bind(sid, partyId).first());
  const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b, MIN(at) oldest FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, partyId).first());
  const oldestDays = bal.b > 0 && bal.oldest ? Math.floor((now() - bal.oldest) / 86400e3) : 0;
  const cs = creditScore({ bills: bills.c, paid_count: pays.c, late_count: oldestDays > 30 ? 2 : oldestDays > 7 ? 1 : 0, due: bal.b, oldest_due_days: oldestDays, total_spent: bills.spent });
  await DB.prepare(`UPDATE parties SET credit_score=?, total_spent=? WHERE id=?`).bind(cs.score, r2(bills.spent), partyId).run();
  let cross = [];
  if (p.phone) { const oid = await ownerOfShop(DB, sid); if (oid) { const sibs = await ownerShops(DB, oid); for (const sh of sibs) { if (sh.id === sid) continue; const cp = await DB.prepare(`SELECT id FROM parties WHERE shop_id=? AND phone=? AND type='customer'`).bind(sh.id, p.phone).first(); if (cp) { const cb = await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sh.id, cp.id).first(); cross.push({ shop: sh.name, balance: cb.b }); } } } }
  return { ...cs, balance: bal.b, total_spent: r2(bills.spent), bills: bills.c, payments: pays.c, level: loyaltyLevel(bills.spent), cross_business: cross };
}
// ---- combos, sales events, subscriptions, rentals, services (Steps 10/14/28/32)
async function comboPriceFor(DB, sid, cartLines) {
  const st = await shopSettings(DB, { id: sid, name: '', slug: '' });
  if (String(st.combo_on) === '0') return null;
  const combos = (await DB.prepare(`SELECT * FROM combos WHERE shop_id=? AND active=1`).bind(sid).all()).results;
  const byId = new Map(cartLines.map((l) => [l.product_id, l.qty]));
  let best = null;
  for (const c of combos) {
    let need = []; try { need = JSON.parse(c.items_json || '[]'); } catch (_) {}
    if (!need.length) continue;
    const sets = Math.min(...need.map((n) => Math.floor((byId.get(n.product_id) || 0) / Math.max(1, n.qty || 1))));
    if (sets >= 1) { const normal = need.reduce((a, n) => { const l = cartLines.find((x) => x.product_id === n.product_id); return a + (l ? l.price * (n.qty || 1) : 0); }, 0); const save = r2((normal - c.price) * sets); if (save > 0 && (!best || save > best.save)) best = { combo_id: c.id, name: c.name, sets, save, price: c.price }; }
  }
  return best;
}
// delivery slots v2: owner definitions (JSON list of {label,start,end,cap,cutoff} or plain labels) + capacity-aware options
function parseSlots(s) {
  const raw = safeJson(s && s.delivery_slots, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => typeof x === 'string' ? { label: x.slice(0, 60), start: '', end: '', cap: 0, cutoff: '' }
    : { label: String(x.label || '').slice(0, 60), start: String(x.start || ''), end: String(x.end || ''), cap: Math.max(0, Math.round(Number(x.cap) || 0)), cutoff: String(x.cutoff || '') }).filter((x) => x.label);
}
async function slotOptions(DB, sid, s) {
  const defs = parseSlots(s); if (!defs.length) return [];
  const ahead = Math.min(7, Math.max(0, Number(s.slot_days_ahead) || 2));
  const days = safeJson(s.delivery_days, [0, 1, 2, 3, 4, 5, 6]);
  const out = []; const t = now();
  const istNow = new Date(t + IST); const minsNow = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const parseT = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  for (let d = 0; d <= ahead; d++) {
    const date = dayOf(t + d * 86400e3);
    const dow = new Date(t + d * 86400e3 + IST).getUTCDay();
    if (Array.isArray(days) && days.length && !days.includes(dow)) continue;
    for (const def of defs) {
      if (d === 0) { const cut = parseT(def.cutoff) ?? parseT(def.end); if (cut !== null && minsNow >= cut) continue; }
      let left = null;
      if (def.cap > 0) { const r = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND slot_date=? AND slot_label=? AND status<>'cancelled'`).bind(sid, date, def.label).first(); left = Math.max(0, def.cap - (r ? r.c : 0)); if (left <= 0) continue; }
      out.push({ date, label: def.label, left, dayLabel: d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : date });
    }
  }
  return out;
}
async function activeSalesEvents(DB, sid) {
  const t = now();
  return (await DB.prepare(`SELECT * FROM sales_events WHERE shop_id=? AND active=1 AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?) ORDER BY id DESC`).bind(sid, t, t).all()).results;
}
function salesEventDiscount(events, lines) {
  let best = null;
  for (const ev of events) {
    const scoped = ev.scope === 'category' ? lines.filter((l) => l.category === ev.scope_ref) : ev.scope === 'product' ? lines.filter((l) => String(l.product_id) === String(ev.scope_ref)) : lines;
    const base = r2(scoped.reduce((a, l) => a + l.qty * l.price, 0)); if (!(base > 0)) continue;
    const disc = ev.kind === 'flat' ? Math.min(base, r2(ev.value)) : Math.round(base * Math.min(100, ev.value) / 100); // whole-rupee sale discounts: clean prices, no paise
    if (disc > 0 && (!best || disc > best.discount)) best = { event_id: ev.id, name: ev.name, discount: disc };
  }
  return best;
}
async function subscriptionSweep(DB, sid) { // due subscriptions become fresh orders the owner can confirm (Step 32)
  const t = now();
  const due = (await DB.prepare(`SELECT * FROM subscriptions WHERE shop_id=? AND active=1 AND next_at<=? LIMIT 50`).bind(sid, t).all()).results;
  let made = 0;
  for (const s of due) {
    await notify(DB, sid, 'owner', 'Subscription order due', `${s.name || s.phone}: ${s.items_json} is due. Create the order from Subscriptions.`, 'subscription', 'subscription:' + s.id);
    await DB.prepare(`UPDATE subscriptions SET next_at=? WHERE id=?`).bind(t + s.every_days * 86400e3, s.id).run(); made++;
  }
  return made;
}
// ---- delivery boys + queue tokens (Steps 28/62)
async function boyLogin(DB, sid, b) {
  const phone = cleanPhone(b.phone); if (!phone) return { ok: false, error: 'Write the mobile number' };
  if (!(await rateOk(DB, 'boy:' + sid + ':' + phone, 10, 15 * 60e3))) return { ok: false, error: 'Too many tries. Please try again after 15 minutes.', status: 429 };
  let boy = await DB.prepare(`SELECT * FROM delivery_boys WHERE shop_id=? AND phone=? AND active=1`).bind(sid, phone).first();
  if (!boy) { const oid = await ownerOfShop(DB, sid); if (oid) { const sibs = await ownerShops(DB, oid); for (const sh of sibs) { boy = await DB.prepare(`SELECT * FROM delivery_boys WHERE shop_id=? AND phone=? AND active=1`).bind(sh.id, phone).first(); if (boy) break; } } }
  if (!boy) return { ok: false, error: 'This number is not a delivery boy for this shop' };
  if (boy.pin_hash) { const okPin = safeEq(await hashPw(String(b.pin || ''), boy.salt || '', PBKDF2_ITER), boy.pin_hash); if (!okPin) return { ok: false, error: 'Wrong PIN' }; }
  const tok = randHex(24);
  await DB.prepare(`UPDATE delivery_boys SET token=? WHERE id=?`).bind(await sha256hex(tok), boy.id).run();
  return { ok: true, token: tok, boy: { id: boy.id, name: boy.name, phone: boy.phone } };
}
async function boyOf(DB, sid, token) {
  if (!token || !/^[0-9a-f]{48}$/.test(String(token))) return null;
  return DB.prepare(`SELECT * FROM delivery_boys WHERE shop_id=? AND token=? AND active=1`).bind(sid, await sha256hex(String(token))).first();
}
