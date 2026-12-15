
// ---------------------------------------------------------------- API
const IMG_MAX = 500 * 1024;
function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function bytesToB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function sniffMime(u8) { if (u8[0] === 0xff && u8[1] === 0xd8) return 'image/jpeg'; if (u8[0] === 0x89 && u8[1] === 0x50) return 'image/png'; if (u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return 'image/webp'; return ''; }
async function saveImage(DB, sid, u8) {
  const mime = sniffMime(u8); if (!mime) return { ok: false, error: 'Only JPG, PNG or WEBP photos' };
  if (u8.length > IMG_MAX) return { ok: false, error: 'Photo is too big (max 500 KB after compress)' };
  const n = await DB.prepare(`SELECT COUNT(*) n FROM images WHERE shop_id=?`).bind(sid).first(); if (n.n > 5000) return { ok: false, error: 'Photo limit reached' };
  const id = (await DB.prepare(`INSERT INTO images (shop_id, mime, data, size, created_at) VALUES (?, ?, ?, ?, ?)`).bind(sid, mime, bytesToB64(u8), u8.length, now()).run()).meta.last_row_id;
  return { ok: true, id };
}
// images: product/logo/banner/review photos are public; everything else (staff, expense, attendance, order photos)
// needs the owning shop's session — sequential ids must not expose private photos (audit 2026-12-11)
async function imageIsPublic(DB, img) {
  const sid = img.shop_id, id = img.id;
  const prods = (await DB.prepare(`SELECT photos, size_chart FROM products WHERE shop_id=? AND deleted=0 AND (photos LIKE ? OR size_chart LIKE ?)`).bind(sid, '%' + id + '%', '%img:' + id + '%').all()).results;
  for (const p of prods) { if (photosOf(p).includes(id)) return true; if (new RegExp('^img:' + id + '$').test(String(p.size_chart || '').trim())) return true; }
  if (await DB.prepare(`SELECT id FROM categories WHERE shop_id=? AND photo=?`).bind(sid, id).first()) return true;
  if (await DB.prepare(`SELECT id FROM reviews WHERE shop_id=? AND photo_id=?`).bind(sid, id).first()) return true;
  if (await DB.prepare(`SELECT id FROM ads WHERE image_id=?`).bind(id).first()) return true;
  const keys = (await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k IN ('logo', 'upi_qr_img', 'bill_stamp_img', 'bill_stamp_img_rect')`).bind(sid).all()).results;
  if (keys.some((r) => Number(r.v) === id)) return true;
  const dsg = await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='store_design'`).bind(sid).first();
  if (dsg) { const d = safeJson(dsg.v, {}); if (Number(d.favicon) === id) return true; if (Array.isArray(d.banners) && d.banners.some((bn) => Number(bn && bn.img) === id)) return true; }
  return false;
}
async function serveImage(DB, id, req) {
  // D1-limit guard: public photos are edge-cached (1 day) so repeat views never
  // re-read the image row. Only images proven public below are ever put in the
  // cache, so private photos (staff/expense/...) can never be served from it.
  const cache = edgeCache();
  const ck = cache ? new Request(new URL(req.url).origin + '/img/' + id, { method: 'GET' }) : null;
  if (ck) {
    try { const hit = await cache.match(ck); if (hit) { const etag = '"i' + id + '"'; if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: headers({ etag, 'x-dk-cache': 'HIT' }) }); const h = new Headers(hit.headers); h.set('x-dk-cache', 'HIT'); return new Response(hit.body, { status: hit.status, headers: h }); } } catch (_) {}
  }
  const r = await DB.prepare(`SELECT id, shop_id, mime, data FROM images WHERE id=?`).bind(id).first(); if (!r) return new Response('Not found', { status: 404, headers: headers() });
  const pub = await imageIsPublic(DB, r);
  if (!pub) { const ses = await sessionOf(req, DB); if (!ses || !(ses.user.is_platform || ses.shop.id === r.shop_id)) return new Response('Not found', { status: 404, headers: headers() }); }
  const etag = '"i' + id + '"'; if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: headers({ etag }) });
  const out = new Response(b64ToBytes(r.data), { headers: headers({ 'content-type': r.mime, 'cache-control': pub ? 'public, max-age=31536000, immutable' : 'private, no-store', etag }) });
  if (pub && ck) { const h = new Headers(out.headers); h.set('cache-control', 'public, max-age=86400'); cache.put(ck, new Response(out.clone().body, { status: 200, headers: h })).catch(() => {}); }
  return out;
}
// ---- public store API
async function apiCart(env, shop, url) {
  const ids = String(url.searchParams.get('ids') || '').split(',').map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 50);
  if (!ids.length) return json({ ok: true, items: [] });
  const { results } = await env.DB.prepare(`SELECT ${PUB_COLS} FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND id IN (${ids.map(() => '?').join(',')})`).bind(shop.id, ...ids).all();
  const items = [];
  for (const r of results) { const p = pubProduct(r); p.variants = (await getVariants(env.DB, shop.id, r.id)).map(pubVariant); items.push(p); }
  return json({ ok: true, items });
}
function validateOrderForm(b) {
  const e = (m) => ({ error: m });
  const o = { name: str(b.name, 80), phone: cleanPhone(b.phone), address: str(b.address, 300), city: str(b.city, 60), pin: str(b.pin, 6), state: str(b.state, 60), pay: b.pay === 'cod' ? 'cod' : b.pay === 'upi' ? 'upi' : '' };
  if (o.name.length < 2) return e('Write your full name');
  if (!o.phone) return e('Mobile number should be 10 digits');
  if (o.address.length < 10) return e('Write the full address (house, street, area)');
  if (o.city.length < 2) return e('Write your city / town');
  if (!validPin(o.pin)) return e('PIN code should be 6 digits');
  if (!STATES.includes(o.state)) return e('Choose your state');
  if (!o.pay) return e('Choose a payment option');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) return e('Your cart is empty');
  const items = []; for (const it of b.items) { const id = Number(it && it.id), qty = intQty(it && it.qty); if (!Number.isInteger(id) || !qty) return e('Cart has a wrong item'); items.push({ id, qty }); }
  o.items = mergeLines(items.map((i) => ({ product_id: i.id, qty: i.qty })));
  return o;
}
async function apiPlaceOrder(req, env, c) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  if (!(await rateOk(DB, 'order:' + await ipKey(req), 20, 60 * 60e3))) return bad('Too many orders from here. Please try after some time.', 429);
  const b = await body(req); if (!b) return bad('Bad request');
  const customer = await customerOf(req, DB);
  const r = await placeOrderV2(env, c.shop, c.s, b, { customer });
  if (!r.ok) return bad(r.error, r.status || 400);
  return json({ ok: true, no: r.no, token: r.token, total: r.total, url: '/o/' + r.token, discount: r.discount, ship: r.ship, eta_days: r.eta_days, cod_advance: r.cod_advance });
}
// checkout coupon preview: validates the code against the real cart prices (the order itself re-validates)
async function apiCouponCheck(req, env, c) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  if (!(await rateOk(DB, 'coupon:' + await ipKey(req), 30, 60 * 60e3))) return bad('Too many tries. Please try after some time.', 429);
  const b = await body(req); if (!b) return bad('Bad request');
  const cart = await validateCartLines(DB, c.shop.id, b.items); if (!cart.ok) return bad(cart.error, cart.status || 400);
  const r = await applyCoupon(DB, c.shop.id, b.code, cart.items_total, { phone: b.phone, categories: cart.lines.map((l) => l.category), product_ids: cart.lines.map((l) => l.product_id) }); if (!r.ok) return bad(r.error);
  return json({ ok: true, code: r.coupon.code, discount: r.discount, items_total: cart.items_total, free_ship: !!r.free_ship, ship_fee: r.free_ship ? 0 : null });
}
async function apiUtr(req, env) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  const b = await body(req); if (!b || !/^[0-9a-f]{32}$/.test(String(b.token || ''))) return bad('Bad request');
  if (!(await rateOk(DB, 'utr:' + b.token, 10, 15 * 60e3))) return bad('Too many tries. Please wait 15 minutes.', 429);
  const utr = cleanUTR(b.utr); if (!validUTR(utr)) return bad('UTR must be exactly 12 digits (numbers only)');
  const o = await DB.prepare(`SELECT * FROM orders WHERE token=?`).bind(b.token).first();
  if (!o) return bad('Order not found', 404);
  if (o.pay_method !== 'upi' || o.status !== 'placed' || !['awaiting', 'rejected'].includes(o.pay_status)) return bad('This order does not need a UTR now', 409);
  const shop = await DB.prepare(`SELECT id, slug, name FROM shops WHERE id=?`).bind(o.shop_id).first();
  const settings = await shopSettings(DB, shop);
  const r = await submitUtr(DB, shop, settings, { kind: 'order', ref_id: o.id, utr, amount: o.total, phone: o.phone, payer_name: o.name, ip: await ipKey(req) });
  if (!r.ok) return bad(r.error, r.status || 409);
  return json({ ok: true });
}
// ---- the shop's business app API (/api/app/*), always scoped to the signed-in user's shop
async function apiApp(req, env, ses, rest, url) {
  const DB = env.DB; const sid = ses.shop.id; const m = req.method; const seg = rest.split('/'); const t = now();
  const need = async () => { const b = await body(req); return b || null; };
  const out = (r) => r.ok ? json(r) : bad(r.error, r.status || 400);
  if (m !== 'GET' && ses.shop.blocked && !ses.user.is_platform) return bad('This account is blocked', 403);
  await touchShop(DB, sid, ses.shop.last_active_at);
  if (rest === 'referrals' && m === 'GET') { // Invite shopkeepers: this shop's invite link + shops that joined through it (name + date only)
    const list = (await DB.prepare(`SELECT name, created_at FROM shops WHERE referred_by_shop_id=? ORDER BY id DESC LIMIT 500`).bind(sid).all()).results.map((x) => ({ name: x.name, created_at: x.created_at }));
    return json({ ok: true, link: url.origin + '/?ref=' + ses.shop.slug, count: (await DB.prepare(`SELECT COUNT(*) n FROM shops WHERE referred_by_shop_id=?`).bind(sid).first()).n, shops: list });
  }
  { const pr = await apiPremiumApp(req, env, ses, rest, url); if (pr) return pr; } // v1.6 Premium + ads (returns null for other paths)
  if (rest === 'me' && m === 'GET') {
    const shRow = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first(); const s = await shopSettings(DB, shRow);
    const ath = (await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k=?`).bind(sid, 'app_theme_u' + ses.user.id).first()) || {};
    const safeSettings = { ...s }; // secrets never leave the server: the form only learns whether one is set
    for (const k of SECRET_SHOP_KEYS) { safeSettings[k + '_set'] = !!(s[k] && String(s[k]).length); safeSettings[k] = ''; }
    const businesses = (await ownerShops(DB, ses.user.id)).map((x) => ({ id: x.id, slug: x.slug, name: x.name, active: x.id === sid }));
    const unread = (await DB.prepare(`SELECT COUNT(*) c FROM notifications WHERE shop_id=? AND audience='owner' AND read_at IS NULL`).bind(sid).first()).c;
    const pendingUtr = (await DB.prepare(`SELECT COUNT(*) c FROM utr_payments WHERE shop_id=? AND status='pending'`).bind(sid).first()).c;
    return json({ ok: true, version: APP_VERSION, app_theme: appThemeId(ath.v) || 'maroon', app_themes: APP_THEMES, user: ses.user, shop: { id: sid, slug: ses.shop.slug, name: ses.shop.name, blocked: ses.shop.blocked }, settings: safeSettings, cats: await shopCats(DB, sid), store_url: url.origin + '/s/' + ses.shop.slug, plan: await planOf(DB, shRow), free_themes: FREE_THEMES, businesses, owner_settings: await ownerSettings(DB, ses.user.id), unread_notifications: unread, pending_utr: pendingUtr });
  }
  if (rest === 'history' && m === 'GET') {
    const rg = historyRange({ range: url.searchParams.get('range'), from: url.searchParams.get('from'), to: url.searchParams.get('to') }, t); if (!rg.ok) return bad(rg.error);
    return json({ ok: true, from: rg.from, to: rg.to, range: rg.range, ...(await historyList(DB, sid, { from: rg.from, to: rg.to, types: historyTypes(url.searchParams.get('types')), q: str(url.searchParams.get('q'), 60) })) });
  }
  if (rest === 'app-theme' && m === 'PUT') {
    const b = await need(); const th = appThemeId(b && b.theme); if (!th) return bad('Unknown theme');
    await setShopSetting(DB, sid, 'app_theme_u' + ses.user.id, th); return json({ ok: true, theme: th });
  }
  if (rest === 'dashboard' && m === 'GET') {
    const today = await report(DB, sid, dayStart(t), t + 1); const month = await report(DB, sid, monthStart(t), t + 1);
    const sc = await stockCounts(DB, sid); const low = sc.low_total;
    const items = sc.items;
    const pending = (await DB.prepare(`SELECT COUNT(*) n FROM orders WHERE shop_id=? AND status IN ('placed','confirmed')`).bind(sid).first()).n;
    const pendingNew = (await DB.prepare(`SELECT COUNT(*) n FROM orders WHERE shop_id=? AND status='placed'`).bind(sid).first()).n;
    const todayOrders = await DB.prepare(`SELECT COUNT(*) n, COALESCE(SUM(total),0) amt FROM orders WHERE shop_id=? AND status<>'cancelled' AND created_at>=?`).bind(sid, dayStart(t)).first();
    const recent = (await DB.prepare(`SELECT id, no, customer_name, total, pay_mode, status, created_at FROM bills WHERE shop_id=? AND status<>'pending' AND deleted_at IS NULL ORDER BY id DESC LIMIT 5`).bind(sid).all()).results;
    const lowList = (await lowStock(DB, sid)).slice(0, 3);
    const held = (await DB.prepare(`SELECT COUNT(*) n FROM bills WHERE shop_id=? AND status='hold' AND deleted_at IS NULL`).bind(sid).first()).n;
    const pendingUtr = (await DB.prepare(`SELECT COUNT(*) n FROM utr_payments WHERE shop_id=? AND status='pending'`).bind(sid).first()).n;
    const unread = (await DB.prepare(`SELECT COUNT(*) n FROM notifications WHERE shop_id=? AND audience='owner' AND read_at IS NULL`).bind(sid).first()).n;
    const targetRow = await DB.prepare(`SELECT target_amount FROM targets WHERE shop_id=? AND month=?`).bind(sid, dayOf(t).slice(0, 7)).first();
    const dmg = (await DB.prepare(`SELECT COUNT(*) n FROM damage_entries WHERE shop_id=? AND at>=?`).bind(sid, dayStart(t)).first()).n;
    const expSoon = (await DB.prepare(`SELECT COUNT(*) n FROM products WHERE shop_id=? AND deleted=0 AND expiry_date IS NOT NULL AND expiry_date<>'' AND expiry_date<=?`).bind(sid, dayOf(t + 7 * 86400e3)).first()).n;
    const zeroStock = sc.out_of_stock_total;
    const sv = await stockValue(DB, sid);
    const collectN = (await DB.prepare(`SELECT COUNT(*) n FROM (SELECT p.id FROM parties p JOIN ledger l ON l.party_id=p.id AND l.shop_id=p.shop_id WHERE p.shop_id=? AND p.type='customer' GROUP BY p.id HAVING SUM(l.amount) > 0)`).bind(sid).first()).n;
    const payN = (await DB.prepare(`SELECT COUNT(*) n FROM (SELECT p.id FROM parties p JOIN ledger l ON l.party_id=p.id AND l.shop_id=p.shop_id WHERE p.shop_id=? AND p.type='supplier' GROUP BY p.id HAVING SUM(l.amount) > 0)`).bind(sid).first()).n;
    const ownerId = await ownerOfShop(DB, sid);
    const coinsOut = ownerId ? (await DB.prepare(`SELECT COALESCE(SUM(balance), 0) s FROM bcoin_accounts WHERE owner_id=?`).bind(ownerId).first()).s : 0;
    const couponsActive = (await DB.prepare(`SELECT COUNT(*) n FROM coupons WHERE shop_id=? AND active=1`).bind(sid).first()).n;
    return json({ ok: true, today, month, dues: await dueTotals(DB, sid), low, low_total: sc.low_total, out_of_stock: sc.out_of_stock_total, out_of_stock_total: sc.out_of_stock_total, stock_summary: sc, stock_value: sv, collect_count: collectN, pay_count: payN, cash_bank: await cashBankBalance(DB, sid), coins_outstanding: Math.floor(coinsOut), coupons_active: couponsActive, items, pending, pending_new: pendingNew, today_orders: todayOrders.n, today_orders_amount: r2(todayOrders.amt), recent, lowList, held_bills: held, pending_utr: pendingUtr, unread_notifications: unread, monthly_target: targetRow ? targetRow.target_amount : 0, damage_today: dmg, expiry_soon: expSoon, zero_stock: zeroStock });
  }
  if (rest === 'low-stock' && m === 'GET') { // v1.8: low-stock items with a reorder quantity + a WhatsApp-ready reorder note
    const rows = await lowStock(DB, sid); const sc = await stockCounts(DB, sid);
    const items = rows.map((x) => ({ id: x.id, name: x.name, stock: x.stock, effective_stock: x.effective_stock, raw_stock: x.raw_stock, low_stock: x.low_stock, reorder_qty: reorderQty(x) }));
    return json({ ok: true, count: sc.low_total, low_total: sc.low_total, out_of_stock: sc.out_of_stock_total, out_of_stock_total: sc.out_of_stock_total, stock_summary: sc, items, text: reorderNote(ses.shop.name, items) });
  }
  if (rest === 'dues' && m === 'GET') { // v1.8: customers who owe the shop (udhaar), biggest first, each with a reminder text
    const rows = (await DB.prepare(`SELECT p.id, p.name, p.phone, ROUND(COALESCE(SUM(l.amount), 0), 2) balance, MAX(l.at) last_at FROM parties p LEFT JOIN ledger l ON l.party_id=p.id AND l.shop_id=p.shop_id WHERE p.shop_id=? AND p.type='customer' GROUP BY p.id HAVING balance > 0 ORDER BY balance DESC, p.name LIMIT 300`).bind(sid).all()).results;
    const customers = rows.map((x) => ({ id: x.id, name: x.name || '', phone: x.phone || '', balance: x.balance, last_at: x.last_at, remind_text: dueReminder(ses.shop.name, x.name, x.balance) }));
    return json({ ok: true, count: customers.length, total: r2(customers.reduce((a, x) => a + x.balance, 0)), customers });
  }
  // v1.21 Phase 3: coins balance, coupons, staff, dead stock
  if (rest === 'coins/balance' && m === 'GET') {
    const cfg = coinCfg(await shopSettings(DB, { id: sid, name: '', slug: '' }));
    const pid = Number(url.searchParams.get('party_id')); const ph = cleanPhone(url.searchParams.get('phone'));
    const p = pid ? await partyById(DB, sid, pid) : ph ? await DB.prepare(`SELECT * FROM parties WHERE shop_id=? AND type='customer' AND phone=?`).bind(sid, ph).first() : null;
    const balance = p ? await coinBalance(DB, sid, p.id) : ph ? await bcoinBalance(DB, sid, null, ph) : 0; // Bcoin: one balance across all the owner's businesses
    return json({ ok: true, party_id: p ? p.id : null, balance, cfg, coin_name: cfg.coin_name || 'Bcoin' });
  }
  if (rest === 'coupons' && m === 'GET') {
    const rows = (await DB.prepare(`SELECT * FROM coupons WHERE shop_id=? ORDER BY active DESC, id DESC LIMIT 200`).bind(sid).all()).results;
    return json({ ok: true, coupons: rows.map((c) => ({ id: c.id, code: c.code, kind: c.kind, value: c.value, min_order: c.min_order, expires_at: c.expires_at, active: !!c.active, used_count: c.used_count, created_at: c.created_at, scope: c.scope || 'all', scope_id: c.scope_id || null, first_order_only: !!c.first_order_only, auto_apply: !!c.auto_apply, max_discount: c.max_discount || 0, starts_at: c.starts_at || null, category: c.category || null })) });
  }
  if (rest === 'coupons' && m === 'POST') { const b = await need(); if (!b) return bad('Bad request'); const r = await saveCoupon(DB, sid, b, 0);
    if (r.ok) await audit(DB, ses, 'coupon', 'create', r.id, `Coupon ${cleanCouponCode(b.code)} created (${b.kind === 'flat' ? rs(money(b.value)) + ' off' : money(b.value) + '% off'})`); return out(r); }
  if (seg[0] === 'coupons' && /^\d+$/.test(seg[1] || '')) {
    const cid = Number(seg[1]);
    if (m === 'PUT') { const b = await need(); if (!b) return bad('Bad request'); const r = await saveCoupon(DB, sid, b, cid);
      if (r.ok) await audit(DB, ses, 'coupon', 'edit', cid, `Coupon ${cleanCouponCode(b.code)} updated`); return out(r); }
    if (m === 'DELETE') { const c0 = await DB.prepare(`SELECT code FROM coupons WHERE id=? AND shop_id=?`).bind(cid, sid).first(); if (!c0) return bad('Coupon not found', 404);
      await DB.prepare(`DELETE FROM coupons WHERE id=? AND shop_id=?`).bind(cid, sid).run(); await audit(DB, ses, 'coupon', 'delete', cid, `Coupon ${c0.code} deleted`); return json({ ok: true }); }
  }
  if (rest === 'staff' && m === 'GET') { const month = monthOk(url.searchParams.get('month')); return json({ ok: true, month, today: dayOf(t), staff: await staffMonth(DB, sid, month) }); }
  if (rest === 'staff' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const name = str(b.name, 80); if (name.length < 2) return bad('Write the staff name');
    const phone = b.phone ? cleanPhone(b.phone) : ''; if (b.phone && !phone) return bad('Phone should be 10 digits');
    const sal = b.monthly_salary === '' || b.monthly_salary == null ? 0 : money(b.monthly_salary); if (!Number.isFinite(sal)) return bad('Salary is not right');
    const id = (await DB.prepare(`INSERT INTO staff (shop_id, name, phone, monthly_salary, active, created_at) VALUES (?, ?, ?, ?, 1, ?)`).bind(sid, name, phone, sal, t).run()).meta.last_row_id;
    await audit(DB, ses, 'staff', 'create', id, `Staff "${name}" added (salary ${rs(sal)}/month)`); return json({ ok: true, id });
  }
  if (seg[0] === 'staff' && /^\d+$/.test(seg[1] || '')) {
    const stid = Number(seg[1]); const st0 = await DB.prepare(`SELECT * FROM staff WHERE id=? AND shop_id=?`).bind(stid, sid).first(); if (!st0) return bad('Staff not found', 404);
    if (m === 'PUT') { const b = await need(); if (!b) return bad('Bad request'); const name = str(b.name, 80); if (name.length < 2) return bad('Write the staff name');
      const phone = b.phone ? cleanPhone(b.phone) : ''; if (b.phone && !phone) return bad('Phone should be 10 digits');
      const sal = b.monthly_salary === '' || b.monthly_salary == null ? 0 : money(b.monthly_salary); if (!Number.isFinite(sal)) return bad('Salary is not right');
      const active = b.active === false || b.active === 0 || b.active === '0' ? 0 : 1;
      await DB.prepare(`UPDATE staff SET name=?, phone=?, monthly_salary=?, active=? WHERE id=? AND shop_id=?`).bind(name, phone, sal, active, stid, sid).run();
      await audit(DB, ses, 'staff', 'edit', stid, `Staff "${name}" updated (salary ${rs(sal)}/month${active ? '' : ', inactive'})`); return json({ ok: true }); }
    if (m === 'DELETE') { await DB.prepare(`UPDATE staff SET active=0 WHERE id=? AND shop_id=?`).bind(stid, sid).run();
      await audit(DB, ses, 'staff', 'deactivate', stid, `Staff "${st0.name}" made inactive (history kept)`); return json({ ok: true }); }
  }
  if (rest === 'attendance' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const stid = Number(b.staff_id);
    const st0 = await DB.prepare(`SELECT id, name FROM staff WHERE id=? AND shop_id=?`).bind(stid, sid).first(); if (!st0) return bad('Staff not found', 404);
    const day = str(b.day, 10) || dayOf(t); if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day + 'T00:00:00Z'))) return bad('Date is not right');
    if (day > dayOf(t)) return bad('Cannot mark attendance for a future day');
    const present = b.present === true || b.present === 1 || b.present === '1' ? 1 : 0;
    await DB.prepare(`INSERT INTO attendance (shop_id, staff_id, day, present) VALUES (?, ?, ?, ?) ON CONFLICT(shop_id, staff_id, day) DO UPDATE SET present=excluded.present`).bind(sid, stid, day, present).run();
    return json({ ok: true, staff_id: stid, day, present: !!present });
  }
  if (rest === 'salary' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const stid = Number(b.staff_id);
    const st0 = await DB.prepare(`SELECT id, name FROM staff WHERE id=? AND shop_id=?`).bind(stid, sid).first(); if (!st0) return bad('Staff not found', 404);
    const month = monthOk(b.month); const amt = money(b.amount); if (!(amt > 0)) return bad('Write the amount paid');
    const id = (await DB.prepare(`INSERT INTO salary_payments (shop_id, staff_id, month, amount, note, paid_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(sid, stid, month, amt, str(b.note, 120), t).run()).meta.last_row_id;
    await audit(DB, ses, 'staff', 'salary', stid, `Salary paid to ${st0.name}: ${rs(amt)} for ${month}`);
    const row = (await staffMonth(DB, sid, month)).find((x) => x.id === stid);
    return json({ ok: true, id, paid: row.paid, due: row.due });
  }
  if (rest === 'deadstock' && m === 'GET') return json({ ok: true, ...(await deadStock(DB, sid, deadDaysOk(url.searchParams.get('days')))) });
  // items
  if (rest === 'items' && m === 'GET') {
    const q = str(url.searchParams.get('q'), 60).toLowerCase(); const cat = str(url.searchParams.get('cat'), 40); const low = url.searchParams.get('low') === '1';
    let where = 'shop_id=? AND deleted=0'; const args = [sid];
    const qk = searchKey(q); // "narzo 30" = "Narzo-30" = "narzo30"; also finds items by their supported models
    if (q) { where += ` AND (LOWER(name) LIKE ? OR LOWER(COALESCE(company,'')) LIKE ? OR barcode=? OR sku=?${qk ? ` OR ${keyExpr('name')} LIKE ? OR ${keyExpr('supported_models')} LIKE ?` : ''})`; args.push('%' + q + '%', '%' + q + '%', q, q); if (qk) args.push('%' + qk + '%', '%' + qk + '%'); }
    if (cat) { where += ' AND category=?'; args.push(cat); }
    if (low) where += ` AND ${EFF_STOCK_SQL}<=${stockAlertSql('products')}`;
    const { results } = await DB.prepare(`SELECT id, name, category, photos, buy_price, sell_price, mrp, stock, ${EFF_STOCK_SQL} effective_stock, low_stock, barcode, sku, active, description, supported_models, company, expiry_date, unit, warranty_months, wholesale_price, wholesale_min, is_rental, rental_price, is_secondhand, preorder_on, preorder_price, tags, stock_location, serial_track, frozen, subscribe_on, weight_kg, hsn, (SELECT COUNT(*) FROM product_variants v WHERE v.product_id=products.id AND v.active=1) vcount FROM products WHERE ${where} ORDER BY CASE WHEN ${EFF_STOCK_SQL}>0 OR preorder_on=1 THEN 0 ELSE 1 END, name LIMIT 2000`).bind(...args).all();
    return json({ ok: true, items: results.map((r) => ({ ...r, photos: photosOf(r) })) });
  }
  if (rest === 'items/code' && m === 'GET') { const p = await findByCode(DB, sid, url.searchParams.get('c')); if (!p) return bad('No item with this barcode', 404); const variants = await getVariants(DB, sid, p.id); return json({ ok: true, item: { ...p, photos: photosOf(p), variants, scanned_variant: p._variant ? { id: p._variant.id, name: p._variant.name } : null } }); }
  if (rest === 'items' && m === 'POST') { const b = await need(); if (!b) return bad('Bad request'); const r = await createProduct(DB, sid, b); if (r.ok) { const p = await getProduct(DB, sid, r.id); await audit(DB, ses, 'item', 'create', r.id, `Item "${p.name}" added: sell ${rs(p.sell_price)}, buy ${rs(p.buy_price)}, stock ${p.stock}`); } return out(r); }
  if (rest === 'items/import' && m === 'POST') {
    const b = await body(req, 2000000); if (!b || !Array.isArray(b.rows)) return bad('Bad request'); if (b.rows.length > 1000) return bad('Max 1000 rows at a time');
    const r = await importProducts(DB, sid, b.rows, !!b.dry);
    if (!b.dry && (r.created || r.updated)) await audit(DB, ses, 'item', 'import', null, `Excel import: ${r.created} new, ${r.updated} updated, ${r.errors} with errors`);
    return json(r);
  }
  if (seg[0] === 'items' && /^\d+$/.test(seg[1] || '')) {
    const id = Number(seg[1]);
    if (seg.length === 2 && m === 'GET') {
      const p = await getProduct(DB, sid, id); if (!p) return bad('Item not found', 404);
      const moves = (await DB.prepare(`SELECT delta, kind, ref, buy_price, note, stock_after, at, variant_id FROM stock_moves WHERE shop_id=? AND product_id=? ORDER BY id DESC LIMIT 50`).bind(sid, id).all()).results;
      const hist = await priceHistoryOf(DB, id, 60);
      return json({ ok: true, item: { ...p, photos: photosOf(p), variants: await getVariants(DB, sid, id) }, moves, price_history: hist, fake_discount: fakeDiscount(p.mrp, p.sell_price, hist), buy_advice: buyNowOrWait(p.sell_price, hist), prediction: pricePrediction(hist) });
    }
    if (seg.length === 2 && m === 'PUT') {
      const b = await need(); if (!b) return bad('Bad request'); const old = await getProduct(DB, sid, id);
      const r = await updateProduct(DB, sid, id, b); if (r.ok && old) await auditItemEdit(DB, ses, old, await getProduct(DB, sid, id)); return out(r);
    }
    if (seg.length === 2 && m === 'DELETE') { const r = await deleteProduct(DB, sid, id); if (r.ok) await audit(DB, ses, 'item', 'delete', id, `Item "${r.item.name}" moved to Recycle bin (stock ${r.item.stock})`); return out(r); }
    if (seg[2] === 'restore' && m === 'POST') { const r = await restoreProduct(DB, sid, id); if (r.ok) await audit(DB, ses, 'item', 'restore', id, `Item "${r.item.name}" restored from Recycle bin` + (r.barcode_changed ? ' (new barcode ' + r.item.barcode + ')' : '')); return out(r); }
    if (seg[2] === 'photo-url' && m === 'POST') { // import: fetch a photo from a web link and attach it
      const b = await need(); const p = await getProduct(DB, sid, id); if (!p || !b) return bad('Item not found', 404);
      if (!(await rateOk(DB, 'photourl:' + sid, 300, 60 * 60e3))) return bad('Too many photo downloads. Try later.', 429);
      let u; try { u = new URL(String(b.url || '')); } catch (_) { return bad('Bad photo link'); } if (!/^https?:$/.test(u.protocol)) return bad('Bad photo link');
      try {
        const r = await io.fetch(u.toString(), { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { accept: 'image/*' } });
        if (!r.ok) return bad('Photo link did not open (' + r.status + ')');
        const u8 = new Uint8Array(await r.arrayBuffer()); const sv = await saveImage(DB, sid, u8); if (!sv.ok) return bad(sv.error);
        const ph = photosOf(p); ph.unshift(sv.id); await DB.prepare(`UPDATE products SET photos=? WHERE id=? AND shop_id=?`).bind(JSON.stringify(ph.slice(0, 6)), id, sid).run();
        return json({ ok: true, id: sv.id });
      } catch (_) { return bad('Could not download the photo'); }
    }
  }
  if (rest === 'images' && m === 'POST') {
    const b = await body(req, 800000); if (!b || typeof b.data !== 'string') return bad('Bad request');
    const mt = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.data); if (!mt) return bad('Only JPG, PNG or WEBP photos');
    return out(await saveImage(DB, sid, b64ToBytes(mt[2])));
  }
  if (rest === 'stock-in' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const p = await getProduct(DB, sid, b.product_id); const r = await stockIn(DB, sid, b);
    if (r.ok) await audit(DB, ses, 'stock', 'in', p.id, `Stock in: "${p.name}" +${intQty(b.qty)} (now ${r.stock})` + (b.buy_price !== '' && b.buy_price != null ? `, buy ${rs(money(b.buy_price))}` : '') + (b.supplier_name ? `, from ${str(b.supplier_name, 60)}` : '') + (b.unpaid ? `, unpaid ${rs(money(b.unpaid))}` : ''));
    return out(r);
  }
  if (rest === 'purchases' && m === 'GET') {
    return json({ ok: true, rows: (await DB.prepare(`SELECT m.delta, m.buy_price, m.note, m.at, p.name, pa.name supplier FROM stock_moves m JOIN products p ON p.id=m.product_id LEFT JOIN parties pa ON pa.id=m.party_id WHERE m.shop_id=? AND m.kind IN ('in','open') ORDER BY m.id DESC LIMIT 100`).bind(sid).all()).results });
  }
  // companies (brand names on items): list, rename (merges), delete (clears the name on items; items stay)
  if (rest === 'companies' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const from = str(b.from, 40); if (!from) return bad('Company not found');
    if (b.delete) { await DB.prepare(`UPDATE products SET company=NULL, updated_at=? WHERE shop_id=? AND company=?`).bind(Date.now(), sid, from).run(); return json({ ok: true }); }
    const to = str(b.to, 40); if (to.length < 1) return bad('Write the company name');
    await DB.prepare(`UPDATE products SET company=?, updated_at=? WHERE shop_id=? AND company=?`).bind(to, Date.now(), sid, from).run(); return json({ ok: true });
  }
  // categories
  if (rest === 'cats' && m === 'POST') {
    const b = await need(); const name = b ? str(b.name, 40) : ''; if (name.length < 2) return bad('Write the category name');
    const slug = slugify(name).slice(0, 30); const cnt = (await DB.prepare(`SELECT COUNT(*) n FROM categories WHERE shop_id=?`).bind(sid).first()).n; if (cnt >= 60) return bad('Too many categories');
    try { await DB.prepare(`INSERT INTO categories (shop_id, slug, name, icon, sort) VALUES (?, ?, ?, ?, ?)`).bind(sid, slug, name, str(b.icon, 8) || '🛍️', 1000 + cnt).run(); } catch (_) { return bad('This category already exists'); }
    return json({ ok: true, cats: await shopCats(DB, sid) });
  }
  if (seg[0] === 'cats' && seg[1]) {
    const slug = seg[1];
    if (m === 'PUT') { const b = await need(); const name = b ? str(b.name, 40) : ''; if (name.length < 2) return bad('Write the category name'); let ph = null, setPh = 0; if (b.photo !== undefined) { setPh = 1; const pid = Number(b.photo); if (pid > 0) { const own = await DB.prepare(`SELECT id FROM images WHERE shop_id=? AND id=?`).bind(sid, pid).first(); if (!own) return bad('Photo not found'); ph = pid; } }
      await DB.prepare(`UPDATE categories SET name=?, icon=COALESCE(?, icon), photo=CASE WHEN ?=1 THEN ? ELSE photo END, offer_pct=?, active=?, sort=COALESCE(?, sort) WHERE shop_id=? AND slug=?`).bind(name, str(b.icon, 8) || null, setPh, ph, Math.min(90, Math.max(0, Number(b.offer_pct) || 0)), b.active === false || b.active === 0 || b.active === '0' ? 0 : 1, b.sort !== undefined ? Math.round(Number(b.sort) || 0) : null, sid, slug).run(); return json({ ok: true, cats: await shopCats(DB, sid) }); }
    if (m === 'DELETE') { const n = (await DB.prepare(`SELECT COUNT(*) n FROM products WHERE shop_id=? AND deleted=0 AND category=?`).bind(sid, slug).first()).n; if (n) return bad(`${n} items use this category. Move them first.`); await DB.prepare(`DELETE FROM categories WHERE shop_id=? AND slug=?`).bind(sid, slug).run(); return json({ ok: true, cats: await shopCats(DB, sid) }); }
  }
  // online orders
  if (rest === 'orders' && m === 'GET') {
    const st = str(url.searchParams.get('status'), 20);
    const where = st === 'new' ? `AND status='placed'` : STATUS_LABEL[st] ? `AND status='${st}'` : '';
    const { results } = await DB.prepare(`SELECT * FROM orders WHERE shop_id=? ${where} ORDER BY id DESC LIMIT 200`).bind(sid).all();
    for (const o of results) { o.items = await orderItems(DB, sid, o.id); const pt = o.phone ? await DB.prepare(`SELECT loyalty_level, total_spent FROM parties WHERE shop_id=? AND phone=? AND type='customer'`).bind(sid, o.phone).first() : null; o.vip = !!(pt && (pt.loyalty_level === 'VIP' || (pt.total_spent || 0) >= 10000)); }
    return json({ ok: true, orders: results });
  }
  if (seg[0] === 'orders' && /^\d+$/.test(seg[1] || '') && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const r = await orderAction(DB, sid, seg[1], b);
    if (r.ok) { const o = await DB.prepare(`SELECT no, total FROM orders WHERE id=? AND shop_id=?`).bind(Number(seg[1]), sid).first(); await audit(DB, ses, 'order', str(b.action, 20), seg[1], `Online order ${o.no} (${rs(o.total)}): ${str(b.action, 20)}` + (b.courier ? ` via ${str(b.courier, 60)}` : '')); }
    return out(r);
  }
  // bills
  if (rest === 'bills' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const r = await createBill(DB, sid, b);
    if (r.ok && !r.existing) await audit(DB, ses, 'bill', 'create', r.id, `${r.calc ? 'Calculator bill' : 'Bill'} #${r.no} made: ${rs(r.total)} (${str(b.pay_mode, 10) || 'cash'}${r.due > 0 ? ', due ' + rs(r.due) : ''}${r.coins_used ? `, ${r.coins_used} coins used` : ''}${r.coins_earned ? `, ${r.coins_earned} coins earned` : ''})` + (b.customer_name ? ` for ${str(b.customer_name, 60)}` : ''), { items: Array.isArray(b.items) ? b.items.length : (Array.isArray(b.calc_lines) ? b.calc_lines.length : 0), discount: r.discount });
    if (!r.ok) return bad(r.error, r.status || 400);
    const bu = billUpi(await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug }), { ...r, pay_mode: str(b.pay_mode, 10) || 'cash', status: 'ok' });
    return json({ ...r, url: url.origin + '/b/' + r.token, upi_link: bu ? bu.link : '', upi_amount: bu ? bu.amount : 0 });
  }
  if (rest === 'bills' && m === 'GET') {
    const day = str(url.searchParams.get('day'), 10); let where = `shop_id=? AND status<>'pending' AND deleted_at IS NULL`; const args = [sid];
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) { const f = Date.parse(day + 'T00:00:00Z') - IST; where += ' AND created_at>=? AND created_at<?'; args.push(f, f + 86400e3); }
    return json({ ok: true, bills: (await DB.prepare(`SELECT id, no, token, customer_name, phone, total, pay_mode, paid, due, status, created_at, coins_used, coins_earned, coin_value, invoice_no, channel, return_status, hold_note FROM bills WHERE ${where} ORDER BY id DESC LIMIT 300`).bind(...args).all()).results });
  }
  if (seg[0] === 'bills' && /^\d+$/.test(seg[1] || '')) {
    if (seg[2] === 'void' && m === 'POST') { const r = await voidBill(DB, sid, seg[1]); if (r.ok) await audit(DB, ses, 'bill', 'cancel', r.bill.id, `Bill #${r.bill.no} cancelled (${rs(r.bill.total)}), stock returned`); return out(r); }
    if (seg.length === 2 && m === 'DELETE') { const r = await deleteBill(DB, sid, seg[1], ses.user.name || ses.user.mobile); if (r.ok) await audit(DB, ses, 'bill', 'delete', r.bill.id, `Bill #${r.bill.no} (${rs(r.bill.total)}) moved to Recycle bin` + (r.bill.status === 'ok' ? ', stock returned' : '')); return out(r); }
    if (seg[2] === 'restore' && m === 'POST') { const r = await restoreBill(DB, sid, seg[1]); if (r.ok) await audit(DB, ses, 'bill', 'restore', r.bill.id, `Bill #${r.bill.no} (${rs(r.bill.total)}) restored from Recycle bin` + (r.bill.status === 'ok' ? ', stock taken out again' : '')); return out(r); }
    if (seg.length === 2 && m === 'GET') { const b = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(Number(seg[1]), sid).first(); if (!b) return bad('Bill not found', 404);
      const bu = b.deleted_at ? null : billUpi(await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug }), b);
      return json({ ok: true, bill: b, items: (await DB.prepare(`SELECT id, product_id, variant_id, variant_name, name, qty, price FROM bill_items WHERE bill_id=? AND shop_id=?`).bind(b.id, sid).all()).results, url: url.origin + '/b/' + b.token, upi_link: bu ? bu.link : '', upi_amount: bu ? bu.amount : 0 }); }
  }
  // parties + udhaar
  if (rest === 'parties' && m === 'GET') { const ty = url.searchParams.get('type'); return json({ ok: true, parties: await partiesList(DB, sid, ty === 'supplier' || ty === 'customer' ? ty : '') }); }
  if (rest === 'parties' && m === 'POST') {
    const b = await need(); if (!b) return bad('Bad request'); const type = b.type === 'supplier' ? 'supplier' : 'customer';
    const name = str(b.name, 80), phone = b.phone ? cleanPhone(b.phone) : ''; if (name.length < 2) return bad('Write the name'); if (b.phone && !phone) return bad('Phone should be 10 digits');
    const p = await findOrMakeParty(DB, sid, type, name, phone);
    const open = b.opening ? money(b.opening) : 0; if (!Number.isFinite(open)) return bad('Opening amount is not right');
    if (open > 0) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, 'opening', 'Opening balance', ?)`).bind(sid, p.id, open, t).run();
    if (b.share) { const oid = await ownerOfShop(DB, sid); if (oid) { const sibs = await ownerShops(DB, oid); for (const sh of sibs) if (sh.id !== sid) await findOrMakeParty(DB, sh.id, type, name, phone); } } // Shared Supplier (Step 59)
    return json({ ok: true, id: p.id });
  }
  if (seg[0] === 'parties' && /^\d+$/.test(seg[1] || '')) {
    const p = await partyById(DB, sid, seg[1]); if (!p) return bad('Party not found', 404);
    // Khata (Khatabook-style) manual entries. Balance = SUM(ledger.amount); + = customer owes us / we owe supplier.
    // 'gave'/'got' are from the shop's side: customer gave +amt (owes more), got -amt; supplier gave -amt (we paid
    // them, owe less), got +amt (goods/money taken from them, owe more). opening +amt, payment/paid -amt (both types).
    const KHATA_MANUAL = ['gave', 'got', 'opening', 'payment', 'paid'];
    const khataSign = (kind) => kind === 'opening' ? 1 : (kind === 'payment' || kind === 'paid') ? -1
      : (kind === 'gave') === (p.type !== 'supplier') ? 1 : -1;
    const khataBalance = async () => (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, p.id).first()).b;
    const khataAmount = (v) => { const a = typeof v === 'boolean' ? NaN : money(v); return Number.isFinite(a) && a > 0 ? a : NaN; };
    const khataNote = (v) => v === undefined || v === null ? { note: null }
      : typeof v !== 'string' ? { error: 'Note is not right' }
      : v.trim().length > 200 ? { error: 'Note is too long (max 200 letters)' } : { note: v.trim() };
    const khataAt = (v) => { if (v === undefined || v === null) return { at: null }; const a = typeof v === 'boolean' ? NaN : Number(v);
      return Number.isFinite(a) && a >= Date.UTC(2020, 0, 1) && a <= t + 86400e3 ? { at: Math.floor(a) } : { error: 'Date is not right' }; };
    if (seg.length === 2 && m === 'GET') { const led = (await DB.prepare(`SELECT id, amount, kind, ref, note, at FROM ledger WHERE shop_id=? AND party_id=? ORDER BY at DESC, id DESC LIMIT 200`).bind(sid, p.id).all()).results;
      const balance = await khataBalance();
      // running = balance just after that row, accumulated chronologically (at, then id); rows older than the
      // 200-row window fold into the starting base so running/balance stay right for long khatas too
      let run = r2(balance - led.reduce((a, x) => a + x.amount, 0));
      for (const x of [...led].reverse()) { run = r2(run + x.amount); x.running = run; }
      const cled = p.type === 'customer' ? (await DB.prepare(`SELECT delta, kind, ref, note, at FROM coin_ledger WHERE shop_id=? AND party_id=? ORDER BY id DESC LIMIT 50`).bind(sid, p.id).all()).results : [];
      return json({ ok: true, party: p, ledger: led, balance, coins: p.type === 'customer' ? await coinBalance(DB, sid, p.id) : 0, coin_ledger: cled }); }
    if (seg[2] === 'pay' && m === 'POST') { const b = await need(); if (!b) return bad('Bad request'); const r = await partyPay(DB, sid, { ...b, party_id: p.id }); if (r.ok) await audit(DB, ses, 'party', 'payment', p.id, `${p.type === 'supplier' ? 'Paid to' : 'Payment from'} ${p.name || p.phone}: ${rs(money(b.amount))} (balance now ${rs(r.balance)})`); return out(r); }
    if (seg.length === 3 && seg[2] === 'entry' && m === 'POST') {
      const b = await need(); if (!b) return bad('Bad request');
      if (b.kind !== 'gave' && b.kind !== 'got') return bad('Choose gave or got');
      const amt = khataAmount(b.amount); if (!Number.isFinite(amt)) return bad('Write the amount');
      const nt = khataNote(b.note); if (nt.error) return bad(nt.error);
      const at = khataAt(b.at); if (at.error) return bad(at.error);
      const id = (await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(sid, p.id, khataSign(b.kind) * amt, b.kind, nt.note || (b.kind === 'gave' ? 'You gave' : 'You got'), at.at === null ? t : at.at).run()).meta.last_row_id;
      const balance = await khataBalance();
      await audit(DB, ses, 'party', 'khata-add', p.id, `Khata ${b.kind} ${rs(amt)} ${b.kind === 'gave' ? 'to' : 'from'} ${p.name || p.phone} (balance now ${rs(balance)})`);
      return json({ ok: true, id, balance });
    }
    if (seg.length === 4 && seg[2] === 'entry' && (m === 'PUT' || m === 'DELETE')) {
      if (!/^\d+$/.test(seg[3] || '')) return bad('Entry not found', 404);
      // strict shop+party scope: an entry id from another shop/party is simply not found (no IDOR, no leak)
      const e = await DB.prepare(`SELECT * FROM ledger WHERE id=? AND shop_id=? AND party_id=?`).bind(Number(seg[3]), sid, p.id).first();
      if (!e) return bad('Entry not found', 404);
      if (!KHATA_MANUAL.includes(e.kind)) return bad('This entry is linked to a bill/order and cannot be changed here', 409);
      if (m === 'DELETE') {
        await DB.prepare(`DELETE FROM ledger WHERE id=? AND shop_id=? AND party_id=?`).bind(e.id, sid, p.id).run();
        const balance = await khataBalance();
        await audit(DB, ses, 'party', 'khata-delete', p.id, `Khata entry deleted (${e.kind} ${rs(Math.abs(e.amount))}) for ${p.name || p.phone} (balance now ${rs(balance)})`);
        return json({ ok: true, id: e.id, balance });
      }
      const b = await need(); if (!b) return bad('Bad request');
      const kind = b.kind === undefined ? e.kind : b.kind;
      if (!KHATA_MANUAL.includes(kind)) return bad('Choose gave or got');
      const amt = b.amount === undefined ? Math.abs(e.amount) : khataAmount(b.amount);
      if (!Number.isFinite(amt) || !(amt > 0)) return bad('Write the amount');
      const nt = khataNote(b.note); if (nt.error) return bad(nt.error);
      const at = khataAt(b.at); if (at.error) return bad(at.error);
      await DB.prepare(`UPDATE ledger SET amount=?, kind=?, note=?, at=? WHERE id=? AND shop_id=? AND party_id=?`)
        .bind(khataSign(kind) * amt, kind, nt.note === null ? e.note : nt.note, at.at === null ? e.at : at.at, e.id, sid, p.id).run();
      const balance = await khataBalance();
      await audit(DB, ses, 'party', 'khata-edit', p.id, `Khata entry changed (${e.kind} ${rs(Math.abs(e.amount))} -> ${kind} ${rs(amt)}) for ${p.name || p.phone} (balance now ${rs(balance)})`);
      return json({ ok: true, id: e.id, balance });
    }
  }
  // reports
  if (rest === 'reports' && m === 'GET') {
    const rg = url.searchParams.get('range'); let from = dayStart(t), to = t + 1;
    if (rg === 'month') from = monthStart(t); else if (rg === 'all') from = 0; else if (rg === 'yesterday') { from = dayStart(t) - 86400e3; to = dayStart(t); }
    else if (rg === 'custom') { const f = str(url.searchParams.get('from'), 10), e = str(url.searchParams.get('to'), 10); if (/^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(e)) { from = Date.parse(f + 'T00:00:00Z') - IST; to = Date.parse(e + 'T00:00:00Z') - IST + 86400e3; } }
    const R = await report(DB, sid, from, to), dues = await dueTotals(DB, sid);
    const lbl = rg === 'custom' ? str(url.searchParams.get('from'), 10) + ' to ' + str(url.searchParams.get('to'), 10) : (['month', 'all', 'yesterday'].includes(rg) ? rg : 'today');
    const sc = await stockCounts(DB, sid);
    return json({ ok: true, report: R, stock: await stockValue(DB, sid), dues, low: await lowStock(DB, sid), low_total: sc.low_total, out_of_stock: sc.out_of_stock_total, out_of_stock_total: sc.out_of_stock_total, stock_summary: sc, text: reportNote(ses.shop.name, lbl, R, dues) });
  }
  // settings
  if (rest === 'settings' && m === 'PUT') {
    const b = await need(); if (!b) return bad('Bad request');
    if (b.shop_name !== undefined) { const n = str(b.shop_name, 60); if (n.length < 2) return bad('Write the shop name'); await DB.prepare(`UPDATE shops SET name=? WHERE id=?`).bind(n, sid).run(); }
    if (b.upi_id && !validUpiId(b.upi_id)) return bad('UPI ID looks wrong (example: 9876543210@ybl)');
    if (b.whatsapp && !cleanPhone(b.whatsapp)) return bad('WhatsApp number should be 10 digits');
    if (b.hide_credit === true || b.hide_credit === '1' || b.hide_credit === 1) { const pl = await planOf(DB, await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first()); if (!pl.premium) return bad('Hiding "Made with Dokanly" is a Premium feature'); }
    for (const k of ['cod_fee', 'ship_flat', 'ship_free_above']) if (b[k] !== undefined && b[k] !== '' && !Number.isFinite(money(b[k]))) return bad('Charges must be numbers');
    if (b.coin_value !== undefined && b.coin_value !== '' && !(Number.isFinite(money(b.coin_value)) && money(b.coin_value) > 0 && money(b.coin_value) <= 100)) return bad('Coin value must be between ₹0.01 and ₹100');
    for (const [k, hi, label] of [['coins_earn_per100', 1000, 'Coins per ₹100'], ['coins_min_redeem', 100000, 'Minimum coins to redeem'], ['coins_max_pct', 100, 'Max % of bill by coins']])
      if (b[k] !== undefined && b[k] !== '' && !(Number.isInteger(Number(b[k])) && Number(b[k]) >= 0 && Number(b[k]) <= hi)) return bad(label + ' must be a whole number up to ' + hi);
    if (b.logo !== undefined && b.logo !== '' && !(await DB.prepare(`SELECT 1 x FROM images WHERE id=? AND shop_id=?`).bind(Number(b.logo), sid).first())) return bad('Logo not found');
    const before = await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug }); const changed = [];
    if (b.shop_name !== undefined && str(b.shop_name, 60) !== ses.shop.name) changed.push(['shop_name', ses.shop.name, str(b.shop_name, 60)]);
    if (b.app_pin !== undefined) { // app PIN lock (Phase 2): stored hashed, never echoed
      if (b.app_pin === '') { await setShopSetting(DB, sid, 'app_pin_hash', ''); changed.push(['app_pin_hash', 'set', '']); }
      else if (/^\d{4,8}$/.test(String(b.app_pin))) { const salt = randHex(8); await setShopSetting(DB, sid, 'app_pin_hash', salt + ':' + (await hashPw(String(b.app_pin), salt))); changed.push(['app_pin_hash', '', 'set']); }
      else return bad('App PIN must be 4-8 digits');
    }
    if (b.upi_id !== undefined && b.upi_id && !validUpiId(b.upi_id)) return bad('UPI ID looks wrong (example: 9876543210@ybl)');
    if (b.custom_pay_link && !/^https:\/\//.test(String(b.custom_pay_link))) return bad('Custom pay link must start with https://');
    if (b.gstin && !/^[0-9A-Z]{15}$/.test(String(b.gstin).toUpperCase())) return bad('GSTIN should be 15 characters');
    if (b.bill_a4_design !== undefined && !BILL_A4_DESIGNS.some(([k]) => k === b.bill_a4_design)) return bad('Unknown A4 bill design');
    if (b.bill_thermal_design !== undefined && !BILL_TH_DESIGNS.some(([k]) => k === b.bill_thermal_design)) return bad('Unknown thermal bill design');
    if (b.bill_stamp !== undefined && !['off', 'round', 'rect'].includes(b.bill_stamp)) return bad('Unknown bill stamp style');
    if (b.google_review_link && !/^https:\/\//.test(String(b.google_review_link))) return bad('Google review link must start with https://');
    for (const k of SETTING_KEYS) if (b[k] !== undefined) {
      const ty = SETTING_TYPES[k] || 'text'; let v = b[k];
      if (ty === 'secret') { if (v === '' || v === null) continue; v = str(v, 200); } // blank = keep the saved secret
      else if (k === 'whatsapp') v = v ? cleanPhone(v) : '';
      else if (ty === 'bool') v = v === true || v === '1' || v === 1 ? '1' : '0';
      else if (ty === 'money') v = v === '' ? '0' : String(money(v));
      else if (ty === 'int') v = v === '' ? '0' : String(Math.round(Number(v) || 0));
      else if (ty === 'long') v = str(v, 4000);
      else v = str(v, k === 'address' ? 200 : 100);
      if (String(before[k] ?? '') !== String(v)) changed.push([k, SECRET_SHOP_KEYS.has(k) ? (before[k] ? 'set' : '') : before[k], SECRET_SHOP_KEYS.has(k) ? 'set' : v]);
      await setShopSetting(DB, sid, k, v);
    }
    if (changed.length) await audit(DB, ses, 'settings', 'change', null, 'Changed: ' + changed.map((c) => SETTING_LABEL[c[0]] || c[0]).join(', '), { changes: changed.map(([k, a, z]) => ({ k, from: k === 'logo' ? !!a : a, to: k === 'logo' ? !!z : z })) });
    return json({ ok: true });
  }
  if (rest === 'upi-qr' && m === 'GET') { const s = await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug }); if (!validUpiId(s.upi_id)) return bad('Set UPI ID first'); return json({ ok: true, svg: qrSvg(upiLink({ pa: s.upi_id, pn: s.upi_name || s.shop_name })) }); }
  if (rest === 'password' && m === 'POST') { const r = await apiPassword(req, env, ses); if (r.status === 200) await audit(DB, ses, 'account', 'password', null, 'Password changed'); return r; }
  // online store design (theme, sections, pages)
  if (rest === 'design' && m === 'GET') {
    const s = await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug });
    return json({ ok: true, design: parseDesign(s.store_design), defaults: cleanDesign({}), sections: SECTIONS, presets: COLOR_PRESETS, themes: STORE_THEMES, fonts: Object.keys(FONTS), icons: WHY_ICONS, page_list: PAGES, pages: Object.fromEntries(PAGES.map(([id]) => [id, s['page_' + id] || ''])) });
  }
  if (rest === 'design' && m === 'PUT') {
    const b = await body(req, 200000); if (!b || typeof b.design !== 'object') return bad('Bad request');
    const dz = cleanDesign(b.design);
    { const cur0 = parseDesign((await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug })).store_design); // a theme already applied keeps working (grandfathered); a new locked one needs Premium
      if (dz.theme !== cur0.theme && themeLocked(dz.theme, await planOf(DB, await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first()))) return bad('This theme is for Dokanly Premium. Free shops can use Modern Minimal, Multi-Purpose, Fashion, Grocery and Food Delivery.', 403, { premium: true }); }
    const imgs = [...new Set([...dz.banners.map((x) => x.img), dz.favicon].filter(Boolean))];
    if (imgs.length) { const ok = new Set((await DB.prepare(`SELECT id FROM images WHERE shop_id=? AND id IN (${imgs.map(() => '?').join(',')})`).bind(sid, ...imgs).all()).results.map((r) => r.id));
      dz.banners = dz.banners.filter((x) => ok.has(x.img)); if (dz.favicon && !ok.has(dz.favicon)) dz.favicon = ''; }
    if (dz.featured.length) { const ok = new Set((await DB.prepare(`SELECT id FROM products WHERE shop_id=? AND deleted=0 AND id IN (${dz.featured.map(() => '?').join(',')})`).bind(sid, ...dz.featured).all()).results.map((r) => r.id)); dz.featured = dz.featured.filter((x) => ok.has(x)); }
    await setShopSetting(DB, sid, 'store_design', JSON.stringify(dz));
    const changedPages = [];
    if (b.pages && typeof b.pages === 'object') for (const [id, label] of PAGES) if (typeof b.pages[id] === 'string') {
      const v = String(b.pages[id]).replace(/\r/g, '').slice(0, 8000).trim(); const old = (await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k=?`).bind(sid, 'page_' + id).first()) || {};
      if ((old.v || '') !== v) { changedPages.push(label); await setShopSetting(DB, sid, 'page_' + id, v); }
    }
    await audit(DB, ses, 'settings', 'store-design', null, 'Store design saved' + (changedPages.length ? ' (pages: ' + changedPages.join(', ') + ')' : ''));
    return json({ ok: true, design: dz });
  }
  if (rest === 'design/theme' && m === 'PUT') {
    const b = await need(); const id = storeThemeId(b && b.theme); if (!id) return bad('Unknown theme');
    const s = await shopSettings(DB, { id: sid, name: ses.shop.name, slug: ses.shop.slug }); const cur = parseDesign(s.store_design); const T = STORE_THEMES.find((x) => x.id === id);
    if (id !== cur.theme && themeLocked(id, await planOf(DB, await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first()))) return bad('This theme is for Dokanly Premium. Free shops can use Modern Minimal, Multi-Purpose, Fashion, Grocery and Food Delivery.', 403, { premium: true });
    const dz = cleanDesign({ ...cur, theme: id, ...(b.keep_colors ? {} : { color: T.color, header: T.header, font: T.font, buttons: T.buttons }) });
    await setShopSetting(DB, sid, 'store_design', JSON.stringify(dz)); await audit(DB, ses, 'settings', 'store-design', null, `Store theme changed to ${T.name}`);
    return json({ ok: true, design: dz });
  }
  if (rest === 'design/reset' && m === 'POST') { await setShopSetting(DB, sid, 'store_design', JSON.stringify(cleanDesign({}))); await audit(DB, ses, 'settings', 'store-design', null, 'Store design reset to default'); return json({ ok: true, design: cleanDesign({}) }); }
  // recycle bin, activity log, shop backup
  if (rest === 'bin' && m === 'GET') return json({ ok: true, ...(await recycleBin(DB, sid)) });
  if (rest === 'activity' && m === 'GET') return json({ ok: true, types: AUDIT_TYPES, rows: await auditList(DB, sid, str(url.searchParams.get('type'), 20)) });
  if (rest === 'backup' && m === 'GET') {
    const data = await shopBackup(DB, sid); await audit(DB, ses, 'backup', 'download', null, 'Backup downloaded');
    return new Response(JSON.stringify(data), { headers: headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="dokanly-${ses.shop.slug}-${dayOf(t)}.json"` }) });
  }
  if (rest === 'backup/restore' && m === 'POST') {
    const b = await body(req, 5000000); if (!b || !b.backup) return bad('Choose the backup file');
    if (b.confirm !== true) return bad('Restore replaces this shop\'s data with the backup. Confirm to continue.');
    const r = await restoreShopBackup(DB, sid, b.backup);
    if (r.ok) await audit(DB, ses, 'backup', 'restore', null, 'Backup restored');
    return r.ok ? json({ ok: true, restored: r.counts }) : bad(r.error);
  }
  return bad('Not found', 404);
}
// ---- platform owner (only the account made by /setup)
async function apiOwner(req, env, ses, rest, url) {
  const DB = env.DB; const m = req.method; const t = now();
  { const pr = await apiPremiumOwner(req, env, ses, rest, url); if (pr) return pr; } // v1.6 Premium requests, manual grant, ads manager
  if (rest === 'stats' && m === 'GET') {
    const c = async (sql, ...a) => (await DB.prepare(sql).bind(...a).first()).n;
    const ds = dayStart(t);
    const q = str(url.searchParams.get('q'), 60).toLowerCase();
    const shops = (await DB.prepare(`SELECT sh.id, sh.slug, sh.name, sh.owner_name, sh.business_type, sh.blocked, sh.created_at, sh.last_active_at, sh.premium_until, u.mobile, u.is_platform,
      (SELECT COUNT(*) FROM bills b WHERE b.shop_id=sh.id AND b.status='ok' AND b.deleted_at IS NULL) bills, (SELECT COUNT(*) FROM products p WHERE p.shop_id=sh.id AND p.deleted=0) items,
      (SELECT COUNT(*) FROM orders o WHERE o.shop_id=sh.id) orders, (SELECT COUNT(*) FROM shops r WHERE r.referred_by_shop_id=sh.id) refs,
      (SELECT rb.name FROM shops rb WHERE rb.id=sh.referred_by_shop_id) ref_by FROM shops sh JOIN users u ON u.shop_id=sh.id
      ${q ? `WHERE LOWER(sh.name) LIKE ? OR LOWER(sh.owner_name) LIKE ? OR u.mobile LIKE ? OR sh.slug LIKE ?` : ''} ORDER BY sh.id DESC LIMIT 500`).bind(...(q ? Array(4).fill('%' + q + '%') : [])).all()).results;
    const top_referrers = (await DB.prepare(`SELECT sh.id, sh.slug, sh.name, COUNT(r.id) n, MAX(r.created_at) last_at FROM shops sh JOIN shops r ON r.referred_by_shop_id=sh.id GROUP BY sh.id ORDER BY n DESC, last_at DESC LIMIT 10`).all()).results;
    const referred_total = await c(`SELECT COUNT(*) n FROM shops WHERE referred_by_shop_id IS NOT NULL`);
    const days = (await DB.prepare(`SELECT created_at FROM shops WHERE created_at>=?`).bind(ds - 29 * 86400e3).all()).results;
    const perDay = []; for (let i = 29; i >= 0; i--) { const d0 = ds - i * 86400e3; perDay.push({ day: dayOf(d0), n: days.filter((x) => x.created_at >= d0 && x.created_at < d0 + 86400e3).length }); }
    return json({ ok: true, total: await c(`SELECT COUNT(*) n FROM shops`), users: await c(`SELECT COUNT(*) n FROM users`), today: await c(`SELECT COUNT(*) n FROM shops WHERE created_at>=?`, ds),
      week: await c(`SELECT COUNT(*) n FROM shops WHERE created_at>=?`, ds - 6 * 86400e3), month: await c(`SELECT COUNT(*) n FROM shops WHERE created_at>=?`, monthStart(t)),
      active_today: await c(`SELECT COUNT(*) n FROM shops WHERE last_active_at>=?`, ds), blocked: await c(`SELECT COUNT(*) n FROM shops WHERE blocked=1`),
      bills_total: await c(`SELECT COUNT(*) n FROM bills WHERE status='ok' AND deleted_at IS NULL`), signup_open: (await getPlatform(DB)).signup_open === '1', perDay, shops, top_referrers, referred_total });
  }
  const bm = /^shops\/(\d+)\/block$/.exec(rest);
  if (bm && m === 'POST') { const b = await body(req); if (!b) return bad('Bad request'); const sh = await DB.prepare(`SELECT id FROM shops WHERE id=?`).bind(Number(bm[1])).first(); if (!sh) return bad('Shop not found', 404);
    if (sh.id === ses.shop.id) return bad('You cannot block your own shop');
    await DB.prepare(`UPDATE shops SET blocked=? WHERE id=?`).bind(b.blocked ? 1 : 0, sh.id).run(); if (b.blocked) await DB.prepare(`DELETE FROM sessions WHERE shop_id=?`).bind(sh.id).run(); return json({ ok: true }); }
  if (rest === 'assetlinks' && m === 'GET') return json({ ok: true, json: (await getPlatform(DB)).assetlinks_json || '' });
  if (rest === 'assetlinks' && m === 'POST') { const b = await body(req); const v = b ? String(b.json ?? '').trim() : null; if (v === null) return bad('Bad request');
    if (v) { let j; try { j = JSON.parse(v); } catch (_) { return bad('Not valid JSON'); } if (!Array.isArray(j)) return bad('assetlinks.json must be a JSON array'); }
    await setPlatform(DB, 'assetlinks_json', v); return json({ ok: true }); }
  if (rest === 'signup' && m === 'POST') { const b = await body(req); if (!b) return bad('Bad request'); await setPlatform(DB, 'signup_open', b.open ? '1' : '0'); return json({ ok: true }); }
  return bad('Not found', 404);
}

// ---- activity helpers
const SETTING_LABEL = { bill_a4_design: 'A4 bill design', bill_thermal_design: 'Thermal bill design', bill_upi_qr: 'UPI QR on bill', hide_credit: 'Hide Made with Dokanly', shop_name: 'Shop name', whatsapp: 'WhatsApp number', upi_id: 'UPI ID', upi_name: 'UPI name', address: 'Address', bill_phone: 'Bill phone', logo: 'Logo', cod_on: 'Cash on Delivery', cod_fee: 'COD charge',
  ship_flat: 'Shipping charge', ship_free_above: 'Free shipping above', bill_note: 'Bill note', store_on: 'Online store on/off', store_design: 'Store design',
  coins_on: 'Coins on/off', coins_earn_per100: 'Coins earned per ₹100', coin_value: 'Coin value (₹)', coins_min_redeem: 'Minimum coins to redeem', coins_max_pct: 'Max % of bill by coins' };
async function auditItemEdit(DB, ses, a, z) {
  if (!a || !z) return; const ch = [];
  const f = [['name', 'Name'], ['sell_price', 'Sell price', 1], ['buy_price', 'Buy price', 1], ['mrp', 'MRP', 1], ['stock', 'Stock'], ['low_stock', 'Low-stock level'], ['category', 'Category'], ['barcode', 'Barcode'], ['active', 'Show in store']];
  for (const [k, label, isMoney] of f) if (String(a[k] ?? '') !== String(z[k] ?? '')) ch.push({ k, label, from: a[k], to: z[k], isMoney });
  if (!ch.length) return;
  const type = ch.some((c) => c.k === 'stock') && ch.length === 1 ? 'stock' : 'item';
  await audit(DB, ses, type, ch.some((c) => c.k === 'stock') ? 'edit-stock' : ch.some((c) => c.isMoney) ? 'edit-price' : 'edit', z.id,
    `"${z.name}": ` + ch.map((c) => `${c.label} ${c.isMoney ? rs(c.from) : esc0(c.from)} → ${c.isMoney ? rs(c.to) : esc0(c.to)}`).join('; '), { changes: ch.map(({ k, from, to }) => ({ k, from, to })) });
}
const esc0 = (v) => (v === null || v === undefined || v === '' ? '—' : String(v));
// ---- backups. Never in any backup: password hashes/salts, sessions, rate counters.
const SECRET_COLS = new Set(['pw_hash', 'salt', 'iter', 'id_hash', 'pin_hash', 'refresh_token', 'code_hash']);
const SKIP_TABLES = new Set(['sessions', 'rate', '_cf_KV', 'd1_migrations', 'sqlite_sequence', 'drive_tokens', 'customer_sessions', 'customer_otps', 'push_subscriptions']);
const SECRET_SETTING = /(^schema_v$)|key|hash|code|secret|token/i;
const clean = (rows) => rows.map((r) => { const o = {}; for (const k in r) if (!SECRET_COLS.has(k)) o[k] = r[k]; return o; });
const SHOP_TABLES = ['shop_settings', 'categories', 'products', 'product_variants', 'batches', 'price_history', 'stock_moves', 'orders', 'order_items', 'bills', 'bill_items', 'parties', 'ledger', 'audit', 'images', 'coin_ledger', 'coupons', 'staff', 'attendance', 'salary_payments',
  'expenses', 'day_closes', 'cash_counts', 'returns', 'warranties', 'warranty_claims', 'delivery_boys', 'queue_tokens', 'wishlists', 'price_alerts', 'stock_alerts', 'category_alerts', 'reviews', 'product_qna', 'product_requests', 'polls', 'poll_votes', 'complaints', 'notices', 'chats', 'chat_messages',
  'wallets', 'wallet_tx', 'gift_cards', 'gift_card_tx', 'combos', 'sales_events', 'subscriptions', 'service_bookings', 'rentals', 'market_posts', 'group_orders', 'group_members', 'supplier_orders', 'supplier_visits', 'supplier_returns', 'utr_payments', 'rzp_payments', 'store_apps', 'app_purchases',
  'notifications', 'backup_log', 'spin_log', 'scratch_cards', 'customer_referrals', 'loyalty_stamps', 'serials', 'damage_entries', 'stock_audits', 'targets', 'bank_deposits', 'insurance_records', 'trade_licenses', 'price_tests', 'festival_stock_plans', 'shopping_lists', 'saved_carts', 'email_campaigns', 'social_posts', 'webhooks', 'sms_queue', 'emi_plans', 'emi_payments'];
async function shopBackup(DB, sid) {
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first();
  const tables = { shops: [shop], users: clean((await DB.prepare(`SELECT id, shop_id, mobile, name, is_platform, created_at, last_login_at FROM users WHERE shop_id=?`).bind(sid).all()).results) };
  for (const tb of SHOP_TABLES) {
    let rows = clean((await DB.prepare(`SELECT * FROM ${tb} WHERE shop_id=? ORDER BY rowid`).bind(sid).all()).results);
    if (tb === 'shop_settings') rows = rows.filter((r) => !SECRET_SHOP_KEYS.has(String(r.k)) && !SECRET_SETTING.test(String(r.k))); // secrets (Razorpay secret, PIN hash) never travel in a backup
    if (tb === 'delivery_boys') rows = rows.map((r) => ({ ...r, token: null })); // boy login tokens are session secrets
    tables[tb] = rows;
  }
  // Bcoin accounts belong to the owner: include this owner's accounts + ledger so one business restore keeps balances
  const ownerId = await ownerOfShop(DB, sid);
  tables.bcoin_accounts = ownerId ? (await DB.prepare(`SELECT * FROM bcoin_accounts WHERE owner_id=?`).bind(ownerId).all()).results : [];
  tables.bcoin_ledger = ownerId ? (await DB.prepare(`SELECT l.* FROM bcoin_ledger l JOIN bcoin_accounts a ON a.id=l.account_id WHERE a.owner_id=? ORDER BY l.id`).bind(ownerId).all()).results : [];
  return { app: 'Dokanly', kind: 'shop-backup', version: 3, shop: { id: shop.id, slug: shop.slug, name: shop.name }, exported_at: new Date(now()).toISOString(), counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), tables };
}
// restore a shop backup into the SAME shop (slug must match): replaces that shop's rows table by table, keeping ids
async function restoreShopBackup(DB, sid, backup) {
  if (!backup || backup.kind !== 'shop-backup' || !backup.tables) return { ok: false, error: 'This is not a Dokanly shop backup file' };
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first();
  if (!shop || !backup.shop || backup.shop.slug !== shop.slug) return { ok: false, error: 'Backup belongs to another shop (' + (backup.shop ? backup.shop.slug : '?') + '). Restore it into that shop.' };
  const counts = {};
  const order = [...SHOP_TABLES].reverse();
  for (const tb of order) await DB.prepare(`DELETE FROM ${tb} WHERE shop_id=?`).bind(sid).run();
  for (const tb of SHOP_TABLES) {
    const rows = Array.isArray(backup.tables[tb]) ? backup.tables[tb] : [];
    counts[tb] = 0;
    for (const row of rows.slice(0, 20000)) {
      const cols = Object.keys(row).filter((k) => /^[a-z_0-9]+$/i.test(k) && !SECRET_COLS.has(k));
      if (!cols.includes('shop_id')) continue;
      try { await DB.prepare(`INSERT OR REPLACE INTO ${tb} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(...cols.map((k) => row[k])).run(); counts[tb]++; } catch (_) {}
    }
  }
  // Bcoin (owner-level): restore this shop's coin ledger rows, remap accounts by phone, recompute balances
  try {
    const oid = await ownerOfShop(DB, sid);
    const bRows = Array.isArray(backup.tables.bcoin_ledger) ? backup.tables.bcoin_ledger : [];
    const aRows = Array.isArray(backup.tables.bcoin_accounts) ? backup.tables.bcoin_accounts : [];
    if (oid && (bRows.length || aRows.length)) {
      await DB.prepare(`DELETE FROM bcoin_ledger WHERE shop_id=?`).bind(sid).run();
      const phoneOf = {}; for (const a of aRows) phoneOf[a.id] = a.phone;
      let bc = 0;
      for (const row of bRows.slice(0, 20000)) {
        const phone = phoneOf[row.account_id]; if (!phone) continue;
        let acc = await DB.prepare(`SELECT * FROM bcoin_accounts WHERE owner_id=? AND phone=?`).bind(oid, phone).first();
        if (!acc) { const aid = (await DB.prepare(`INSERT INTO bcoin_accounts (owner_id, phone, balance, created_at) VALUES (?, ?, 0, ?)`).bind(oid, phone, now()).run()).meta.last_row_id; acc = { id: aid }; }
        try { await DB.prepare(`INSERT INTO bcoin_ledger (account_id, shop_id, party_id, delta, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(acc.id, sid, row.party_id || null, row.delta, row.kind, row.ref, row.note, row.at).run(); bc++; } catch (_) {}
      }
      const accs = (await DB.prepare(`SELECT id FROM bcoin_accounts WHERE owner_id=?`).bind(oid).all()).results;
      for (const a of accs) { const sum = await DB.prepare(`SELECT COALESCE(SUM(delta), 0) s FROM bcoin_ledger WHERE account_id=?`).bind(a.id).first(); await DB.prepare(`UPDATE bcoin_accounts SET balance=? WHERE id=?`).bind(sum.s, a.id).run(); }
      counts.bcoin_ledger = bc;
    }
  } catch (_) {}
  return { ok: true, counts };
}
async function platformBackup(DB) {
  const names = (await DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name`).all()).results.map((r) => r.name).filter((n) => !SKIP_TABLES.has(n) && /^[a-z_0-9]+$/i.test(n));
  const tables = {};
  for (const tb of names) {
    let rows = clean((await DB.prepare(`SELECT * FROM ${tb} ORDER BY rowid`).all()).results);
    if (tb === 'settings') rows = rows.filter((r) => !SECRET_SETTING.test(String(r.k)));
    tables[tb] = rows;
  }
  return { app: 'Bagbul Shops', kind: 'full-backup', version: 2, exported_at: new Date(now()).toISOString(), counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), tables };
}
// GET /api/backup-export with "Authorization: Bearer <key>" — the key only downloads this backup. Only its SHA-256 is in the build (tools/build.mjs).
const BACKUP_KEY_SHA256 = '';
async function apiBackupExport(req, env) {
  const DB = env.DB; const auth = req.headers.get('authorization') || ''; const mt = /^Bearer\s+(\S{20,200})$/.exec(auth);
  const no = () => json({ ok: false, error: 'Not allowed' }, 401, { 'www-authenticate': 'Bearer' });
  const want = BACKUP_KEY_SHA256 || (env.BACKUP_KEY_SHA256 ? String(env.BACKUP_KEY_SHA256) : '');
  if (!mt || !/^[0-9a-f]{64}$/.test(want)) return no();
  if (!(await rateOk(DB, 'bkx:' + await ipKey(req), 30, 60 * 60e3))) return json({ ok: false, error: 'Too many tries' }, 429);
  const got = await sha256hex(mt[1]); let diff = 0; for (let i = 0; i < 64; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  if (diff) return no();
  const data = await platformBackup(DB);
  return new Response(JSON.stringify(data), { headers: headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="bagbulshops-backup-${dayOf(now())}.json"` }) });
}
// Android app links (TWA): owner panel setting, else env, else the build's config/assetlinks.json (default []).
const ASSETLINKS_DEFAULT = '[]';
async function assetLinks(env) {
  let v = (await getPlatform(env.DB)).assetlinks_json || (env.ASSETLINKS_JSON ? String(env.ASSETLINKS_JSON) : '') || ASSETLINKS_DEFAULT;
  try { v = JSON.stringify(JSON.parse(v)); } catch (_) { v = '[]'; }
  return new Response(v, { headers: headers({ 'content-type': 'application/json', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }) });
}
