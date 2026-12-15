// Zepio build: scratch cards — customers win Bcoin or a single-use coupon after a paid/COD order or a paid counter bill.
// Settings: scratch_on, scratch_min_amount, scratch_prizes (JSON), scratch_expiry_days, scratch_monthly_cap, scratch_home_on.
// Table: scratch_cards (schema v14). The prize is decided only at reveal time, so nothing in the page or API leaks it early.
// Coin prizes credit through coinMoveByPhone; coupon prizes live on the scratch row itself (code SCR-XXXXXX, single-use).
const SCRATCH_DEFAULT_PRIZES = [
  { label: '10 Bcoin', type: 'coins', value: 10, weight: 35 },
  { label: '20 Bcoin', type: 'coins', value: 20, weight: 20 },
  { label: '50 Bcoin', type: 'coins', value: 50, weight: 5 },
  { label: '5% off coupon', type: 'percent', value: 5, weight: 15 },
  { label: '10% off coupon', type: 'percent', value: 10, weight: 5 },
  { label: 'Better luck next time', type: 'none', value: 0, weight: 20 },
];
function scratchPrizes(s) {
  const raw = typeof s === 'string' ? s : (s && s.scratch_prizes);
  let list = [];
  try { const x = JSON.parse(raw || '[]'); if (Array.isArray(x)) list = x; } catch (_) { list = []; }
  const out = [];
  for (const p of list.slice(0, 20)) {
    if (!p || typeof p !== 'object') continue;
    let type = ['coins', 'percent', 'flat', 'none'].includes(p.type) ? p.type : (Number(p.coins) > 0 ? 'coins' : 'none'); // spin-style {coins} entries still work
    let value = type === 'coins' ? Math.floor(Number(p.value ?? p.coins) || 0) : r2(Number(p.value) || 0);
    if (type === 'coins') { value = Math.min(10000, Math.max(0, value)); if (!value) type = 'none'; }
    else if (type === 'percent') { value = Math.min(90, Math.max(0, value)); if (!value) continue; }
    else if (type === 'flat') { value = Math.min(100000, Math.max(0, value)); if (!value) continue; }
    else value = 0;
    const weight = Math.min(1000000, Number(p.weight) || 0); if (!(weight > 0)) continue;
    const label = str(p.label, 60) || (type === 'coins' ? `${value} Bcoin` : type === 'percent' ? `${value}% off` : type === 'flat' ? `${rs(value)} off` : 'Better luck next time');
    out.push({ label, type, value, weight });
  }
  return out.length ? out : SCRATCH_DEFAULT_PRIZES.map((p) => ({ ...p }));
}
function scratchDayBound(v, endOfDay) {
  const d = String(v || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = Date.parse(d + 'T00:00:00Z') - IST; if (!Number.isFinite(t)) return null;
  return endOfDay ? t + 86400e3 - 1 : t;
}
function scratchCfg(s) {
  s = s || {};
  const days = Math.round(Number(s.scratch_expiry_days) || 0);
  return {
    on: String(s.scratch_on) === '1',
    mode: String(s.scratch_mode) === 'daily' ? 'daily' : 'order', // order = one card per paid order/bill; daily = one card per phone per day
    min_amount: Math.max(0, r2(Number(s.scratch_min_amount) || 0)),
    expiry_days: days >= 1 ? Math.min(365, days) : 30,
    monthly_cap: Math.max(0, Math.round(Number(s.scratch_monthly_cap) || 0)), // 0 = no limit
    home_on: String(s.scratch_home_on) === '1',
    start_at: scratchDayBound(s.scratch_start, false), // campaign window; null = no bound
    end_at: scratchDayBound(s.scratch_end, true),
    prizes: scratchPrizes(s),
  };
}
function scratchInWindow(cfg, t) { return (!cfg.start_at || t >= cfg.start_at) && (!cfg.end_at || t <= cfg.end_at); }
const scratchSid = (shop) => (shop && typeof shop === 'object' ? Number(shop.id) : Number(shop)) || 0;
// lazy expiry: an unscratched card past its date, or a revealed coupon past its date, becomes 'expired'. Credited coin prizes stay.
async function scratchTouch(DB, card) {
  if (!card) return card;
  const expirable = card.status === 'issued' || (card.status === 'scratched' && card.prize_type === 'coupon');
  if (expirable && card.expires_at && card.expires_at < now()) {
    await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status IN ('issued', 'scratched')`).bind(card.id).run();
    card.status = 'expired';
  }
  return card;
}
// the only shape clients ever see: an unscratched card exposes no prize fields at all
function scratchPublic(card, s) {
  if (!card) return null;
  const out = { id: card.id, status: card.status, order_id: card.order_id || null, bill_id: card.bill_id || null, issued_at: card.issued_at, expires_at: card.expires_at, coin_name: (s && s.coin_name) || 'Bcoin' };
  if (card.status === 'scratched' || card.status === 'used') {
    out.prize_type = card.prize_type; out.prize_label = card.prize_label || ''; out.prize_coins = card.prize_coins || 0;
    if (card.prize_type === 'coupon') { out.code = card.code; out.discount_kind = card.discount_kind; out.discount_value = card.discount_value; }
  }
  if (card.status === 'expired' && card.prize_label) out.prize_label = card.prize_label;
  return out;
}
async function scratchEnsure(DB, shop, s, ref) {
  const sid = scratchSid(shop); if (!sid || !ref.phone) return null;
  const existing = ref.order_id
    ? await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND order_id=?`).bind(sid, ref.order_id).first()
    : await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND bill_id=?`).bind(sid, ref.bill_id).first();
  if (existing) return scratchTouch(DB, existing); // already issued: the customer keeps their card even if the feature was switched off later
  const cfg = scratchCfg(s);
  if (!cfg.on || !ref.eligible || !scratchInWindow(cfg, now())) return null; // campaign window gates new issuance only; issued cards stay revealable until their own expiry
  if (cfg.monthly_cap > 0) {
    const cnt = await DB.prepare(`SELECT COUNT(*) c FROM scratch_cards WHERE shop_id=? AND phone=? AND issued_at>=?`).bind(sid, ref.phone, monthStart(now())).first();
    if (cnt && cnt.c >= cfg.monthly_cap) return null;
  }
  const t = now();
  await DB.prepare(`INSERT INTO scratch_cards (shop_id, order_id, bill_id, customer_id, phone, status, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, 'issued', ?, ?) ON CONFLICT DO NOTHING`)
    .bind(sid, ref.order_id || null, ref.bill_id || null, ref.customer_id || null, ref.phone, t, t + cfg.expiry_days * 86400e3).run();
  const card = ref.order_id
    ? await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND order_id=?`).bind(sid, ref.order_id).first()
    : await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND bill_id=?`).bind(sid, ref.bill_id).first();
  return card ? scratchTouch(DB, card) : null;
}
// daily mode: one card per customer phone per day, keyed by phone (never by session, so re-login cannot farm more).
// The daily card is a daily-engagement reward: order amount/payment do not gate it, and cancelling an order does not withdraw it.
async function scratchEnsureDaily(DB, shop, s, phone, customerId) {
  const sid = scratchSid(shop); const ph = cleanPhone(phone || ''); if (!sid || !ph) return null;
  const today = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND phone=? AND issued_at>=? ORDER BY id DESC LIMIT 1`).bind(sid, ph, dayStart(now())).first();
  if (today) return scratchTouch(DB, today); // second same-day request returns the same card
  const cfg = scratchCfg(s);
  if (!cfg.on || !scratchInWindow(cfg, now())) return null;
  if (cfg.monthly_cap > 0) {
    const cnt = await DB.prepare(`SELECT COUNT(*) c FROM scratch_cards WHERE shop_id=? AND phone=? AND issued_at>=?`).bind(sid, ph, monthStart(now())).first();
    if (cnt && cnt.c >= cfg.monthly_cap) return null;
  }
  const t = now();
  await DB.prepare(`INSERT INTO scratch_cards (shop_id, customer_id, phone, status, issued_at, expires_at) VALUES (?, ?, ?, 'issued', ?, ?)`).bind(sid, customerId || null, ph, t, t + cfg.expiry_days * 86400e3).run();
  const card = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND phone=? AND issued_at>=? ORDER BY id DESC LIMIT 1`).bind(sid, ph, dayStart(now())).first();
  return card ? scratchTouch(DB, card) : null;
}
async function scratchEnsureForOrder(DB, shop, s, order) {
  if (!order) return null;
  const cfg = scratchCfg(s);
  if (cfg.mode === 'daily') return scratchEnsureDaily(DB, shop, s, order.phone, order.customer_id || null);
  const eligible = order.status !== 'cancelled' && r2(order.total) >= cfg.min_amount && (order.pay_status === 'paid' || order.pay_method === 'cod');
  return scratchEnsure(DB, shop, s, { order_id: order.id, customer_id: order.customer_id || null, phone: cleanPhone(order.phone || ''), eligible });
}
async function scratchEnsureForBill(DB, shop, s, bill) {
  if (!bill) return null;
  const cfg = scratchCfg(s);
  if (cfg.mode === 'daily') return scratchEnsureDaily(DB, shop, s, bill.phone || bill.coins_phone, bill.customer_id || null);
  const eligible = bill.status === 'ok' && !bill.deleted_at && r2(bill.total) > 0 && r2(bill.total) >= cfg.min_amount && r2(bill.due || 0) <= 0.005;
  return scratchEnsure(DB, shop, s, { bill_id: bill.id, customer_id: bill.customer_id || null, phone: cleanPhone(bill.phone || bill.coins_phone || ''), eligible });
}
function scratchCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const u = crypto.getRandomValues(new Uint8Array(6));
  return 'SCR-' + [...u].map((x) => A[x % A.length]).join('');
}
async function scratchCoinCredited(DB, sid, cardId) {
  return !!(await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND ref=? AND kind='scratch'`).bind(sid, 'scratch:' + cardId).first());
}
async function scratchReveal(DB, shop, s, id, phone) {
  const sid = scratchSid(shop); const ph = cleanPhone(phone || '');
  const card = await DB.prepare(`SELECT * FROM scratch_cards WHERE id=? AND shop_id=?`).bind(Number(id), sid).first();
  if (!card) return { ok: false, error: 'Scratch card not found', status: 404 };
  if (!ph || ph !== cleanPhone(card.phone || '')) return { ok: false, error: 'This scratch card belongs to another mobile number', status: 403 };
  await scratchTouch(DB, card);
  if (card.status === 'expired') return { ok: false, error: 'This scratch card has expired', card: scratchPublic(card, s) };
  if (card.status === 'used') return { ok: false, error: 'This scratch coupon was already used', card: scratchPublic(card, s) };
  if (card.status === 'scratched') {
    // heal a half-finished reveal: prize recorded but the coin credit never landed
    if (card.prize_type === 'coins' && card.prize_coins > 0 && !(await scratchCoinCredited(DB, sid, card.id))) {
      await coinMoveByPhone(DB, sid, ph, '', card.prize_coins, 'scratch', 'scratch:' + card.id, 'Scratch card: ' + (card.prize_label || ''));
      return { ok: true, card: scratchPublic(card, s), balance: await bcoinBalance(DB, sid, null, ph) };
    }
    return { ok: false, error: 'Already scratched', card: scratchPublic(card, s) };
  }
  // atomic claim: only one reveal can move the card out of 'issued'
  const t = now();
  const claim = await DB.prepare(`UPDATE scratch_cards SET status='scratched', scratched_at=? WHERE id=? AND shop_id=? AND status='issued' AND phone=?`).bind(t, card.id, sid, card.phone).run();
  if (!claim.meta.changes) {
    const again = await DB.prepare(`SELECT * FROM scratch_cards WHERE id=? AND shop_id=?`).bind(card.id, sid).first();
    return { ok: false, error: 'Already scratched', card: scratchPublic(await scratchTouch(DB, again), s) };
  }
  const prize = spinPick(scratchCfg(s).prizes) || { label: 'Better luck next time', type: 'none', value: 0 };
  if (prize.type === 'coins' && prize.value > 0) {
    await DB.prepare(`UPDATE scratch_cards SET prize_type='coins', prize_coins=?, prize_label=? WHERE id=?`).bind(prize.value, prize.label, card.id).run();
    await coinMoveByPhone(DB, sid, ph, '', prize.value, 'scratch', 'scratch:' + card.id, 'Scratch card: ' + prize.label);
    Object.assign(card, { status: 'scratched', prize_type: 'coins', prize_coins: prize.value, prize_label: prize.label });
    return { ok: true, card: scratchPublic(card, s), balance: await bcoinBalance(DB, sid, null, ph) };
  }
  if (prize.type === 'percent' || prize.type === 'flat') {
    let code = '';
    for (let i = 0; i < 6 && !code; i++) {
      const cand = scratchCode();
      try { const u = await DB.prepare(`UPDATE scratch_cards SET prize_type='coupon', prize_label=?, discount_kind=?, discount_value=?, code=? WHERE id=? AND (code IS NULL OR code='')`).bind(prize.label, prize.type, prize.value, cand, card.id).run(); if (u.meta.changes) code = cand; }
      catch (_) { /* code clash: try another */ }
    }
    if (!code) return { ok: false, error: 'Could not make your coupon code. Please try again.' };
    Object.assign(card, { status: 'scratched', prize_type: 'coupon', prize_label: prize.label, discount_kind: prize.type, discount_value: prize.value, code });
    return { ok: true, card: scratchPublic(card, s) };
  }
  await DB.prepare(`UPDATE scratch_cards SET prize_type='none', prize_coins=0, prize_label='Better luck next time' WHERE id=?`).bind(card.id).run();
  Object.assign(card, { status: 'scratched', prize_type: 'none', prize_coins: 0, prize_label: 'Better luck next time' });
  return { ok: true, card: scratchPublic(card, s) };
}
// coupon check for applyCoupon: null = not a scratch code (fall through to normal coupons)
async function scratchCouponCheck(DB, shop, s, code, subtotal) {
  const sid = scratchSid(shop); const c = cleanCouponCode(code);
  if (!sid || !c || !c.startsWith('SCR-')) return null;
  const card = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND code=?`).bind(sid, c).first();
  if (!card) return null;
  await scratchTouch(DB, card);
  if (card.status === 'used') return { ok: false, error: 'This scratch coupon was already used' };
  if (card.status === 'expired') return { ok: false, error: 'This scratch coupon has expired' };
  if (card.status !== 'scratched' || card.prize_type !== 'coupon') return { ok: false, error: 'This scratch coupon is not ready yet' };
  const total = r2(subtotal);
  const discount = card.discount_kind === 'flat' ? Math.min(total, r2(card.discount_value)) : Math.min(total, r2(total * r2(card.discount_value) / 100));
  if (!(discount > 0)) return { ok: false, error: 'This scratch coupon gives no discount on this order' };
  return { ok: true, discount, label: card.prize_label || 'Scratch coupon', scratch: true, code: c, scratch_id: card.id, coupon: { code: c, kind: card.discount_kind, scratch: true, id: card.id } };
}
async function scratchMarkUsed(DB, shopId, code, orderId) {
  const u = await DB.prepare(`UPDATE scratch_cards SET status='used', used_order_id=? WHERE shop_id=? AND code=? AND status='scratched' AND (expires_at IS NULL OR expires_at>=?)`).bind(Number(orderId), scratchSid(shopId), cleanCouponCode(code), now()).run();
  return u.meta.changes > 0;
}
// claim a scratch coupon BEFORE the order row exists, so two parallel orders cannot both spend it (audit 2026-12-11)
async function scratchClaim(DB, shopId, code) {
  const sid = scratchSid(shopId); const c = cleanCouponCode(code);
  const u = await DB.prepare(`UPDATE scratch_cards SET status='used', used_order_id=-1 WHERE shop_id=? AND code=? AND status='scratched' AND (expires_at IS NULL OR expires_at>=?)`).bind(sid, c, now()).run();
  if (!u.meta.changes) return 0;
  const card = await DB.prepare(`SELECT id FROM scratch_cards WHERE shop_id=? AND code=?`).bind(sid, c).first();
  return card ? card.id : 0;
}
async function scratchClaimBind(DB, cardId, orderId) { await DB.prepare(`UPDATE scratch_cards SET used_order_id=? WHERE id=? AND used_order_id=-1`).bind(Number(orderId), Number(cardId)).run(); }
async function scratchClaimRelease(DB, cardId) { await DB.prepare(`UPDATE scratch_cards SET status='scratched', used_order_id=NULL WHERE id=? AND status='used' AND used_order_id=-1`).bind(Number(cardId)).run(); }
// a scratch coupon already spent on a later order: the discount value comes back as a Bcoin debt (negative balance blocks future redeem)
async function scratchClawUsedCoupon(DB, sid, s, card, note) {
  if (!card || card.status !== 'used' || !card.used_order_id || card.used_order_id < 0) return;
  const reversed = await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND ref=? AND kind='scratch-reverse'`).bind(sid, 'scratch:' + card.id).first();
  if (!reversed && card.phone) {
    const usedOrder = await DB.prepare(`SELECT discount, coupon_code FROM orders WHERE id=? AND shop_id=?`).bind(card.used_order_id, sid).first();
    const discount = usedOrder && usedOrder.coupon_code === card.code ? r2(usedOrder.discount) : 0;
    const cfg = coinCfg(s || await shopSettings(DB, { id: sid, name: '', slug: '' }));
    const coins = discount > 0 && cfg.value > 0 ? Math.ceil(discount / cfg.value) : 0;
    if (coins > 0) await coinMoveByPhone(DB, sid, card.phone, '', -coins, 'scratch-reverse', 'scratch:' + card.id, note);
  }
  await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status='used'`).bind(card.id).run();
}
// order cancelled: the card that order earned is withdrawn (coins reversed, unused coupon expired);
// a scratch coupon spent ON the cancelled order goes back to the customer, like coins/wallet/gift refunds.
async function scratchClawback(DB, shop, s, order) {
  const sid = scratchSid(shop); if (!sid || !order) return;
  const card = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND order_id=?`).bind(sid, order.id).first();
  if (card) {
    if (card.status === 'issued') await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status='issued'`).bind(card.id).run();
    else if (card.status === 'scratched') {
      if (card.prize_type === 'coins' && card.prize_coins > 0) {
        const reversed = await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND ref=? AND kind='scratch-reverse'`).bind(sid, 'scratch:' + card.id).first();
        if (!reversed && card.phone) await coinMoveByPhone(DB, sid, card.phone, order.name || '', -card.prize_coins, 'scratch-reverse', 'scratch:' + card.id, 'Order ' + (order.no || '') + ' cancelled — scratch Bcoin reversed');
      }
      await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status='scratched'`).bind(card.id).run();
    }
    else if (card.status === 'used') await scratchClawUsedCoupon(DB, sid, s, card, 'Order ' + (order.no || '') + ' cancelled — scratch coupon discount reversed');
  }
  const spent = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND used_order_id=? AND status='used'`).bind(sid, order.id).first();
  if (spent) {
    if (spent.expires_at && spent.expires_at < now()) await DB.prepare(`UPDATE scratch_cards SET status='expired', used_order_id=NULL WHERE id=?`).bind(spent.id).run();
    else await DB.prepare(`UPDATE scratch_cards SET status='scratched', used_order_id=NULL WHERE id=?`).bind(spent.id).run();
  }
}
// bill voided/deleted: the card that bill earned is withdrawn the same way (coins reversed, unused coupon expired).
async function scratchClawbackBill(DB, shop, s, bill) {
  const sid = scratchSid(shop); if (!sid || !bill) return;
  const card = await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND bill_id=?`).bind(sid, bill.id).first();
  if (!card) return;
  if (card.status === 'issued') await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status='issued'`).bind(card.id).run();
  else if (card.status === 'scratched') {
    if (card.prize_type === 'coins' && card.prize_coins > 0) {
      const reversed = await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND ref=? AND kind='scratch-reverse'`).bind(sid, 'scratch:' + card.id).first();
      if (!reversed && card.phone) await coinMoveByPhone(DB, sid, card.phone, bill.name || '', -card.prize_coins, 'scratch-reverse', 'scratch:' + card.id, 'Bill #' + (bill.no || '') + ' cancelled — scratch Bcoin reversed');
    }
    await DB.prepare(`UPDATE scratch_cards SET status='expired' WHERE id=? AND status='scratched'`).bind(card.id).run();
  }
  else if (card.status === 'used') await scratchClawUsedCoupon(DB, sid, s, card, 'Bill #' + (bill.no || '') + ' cancelled — scratch coupon discount reversed');
}
function scratchBlockHtml(c, card) {
  if (!card) return '';
  const s = (c && c.s) || {}; const coinName = esc(s.coin_name || 'Bcoin');
  const slug = card.shop_slug || (c && c.shop && c.shop.slug) || s.slug || '';
  const attrs = `data-scratch data-card="${card.id}" data-shop="${esc(slug)}" data-phone="${esc(card.phone || '')}" data-status="${esc(card.status)}"`;
  const expiry = card.expires_at ? `<p class="tiny muted">Valid till ${fmtDate(card.expires_at)}</p>` : '';
  if (card.status === 'issued') {
    return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">🎁 You won a scratch card!</h2>
<p class="tiny muted">Scratch the card with your finger to reveal your prize.</p>
<div class="scratchwrap"><div class="scratchprize" data-scratch-prize><b>?</b><span>Your prize is hidden</span></div><canvas class="scratchcanvas" data-scratch-canvas width="320" height="160" aria-label="Scratch card — drag to reveal your prize"></canvas></div>
<p class="tiny" data-scratch-msg role="status"></p>
<button type="button" class="btn sec" data-scratch-now>Scratch now</button>${expiry}</section>`;
  }
  if (card.status === 'scratched' && card.prize_type === 'coins') {
    return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">🎉 You won ${card.prize_coins} ${coinName}!</h2><p>Your scratch prize was added to your ${coinName} account. Use it as a discount on your next order.</p></section>`;
  }
  if (card.status === 'scratched' && card.prize_type === 'coupon') {
    return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">🎉 You won: ${esc(card.prize_label || 'a coupon')}!</h2>
<p>Use this code at checkout on your next order:</p><p class="scratchcode sel">${esc(card.code || '')}</p>
<button type="button" class="btn sec sm" data-scratch-copy="${esc(card.code || '')}">Copy code</button>${expiry}</section>`;
  }
  if (card.status === 'scratched') {
    return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">Scratch card</h2><p>Better luck next time! A new card comes with your next order.</p></section>`;
  }
  if (card.status === 'used') {
    return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">Scratch card</h2><p class="muted">Scratch coupon <b class="sel">${esc(card.code || '')}</b> was used. Thank you!</p></section>`;
  }
  return `<section class="box scratchbox noprint" ${attrs}><h2 class="h2">Scratch card</h2><p class="muted">This scratch card has expired.</p></section>`;
}
