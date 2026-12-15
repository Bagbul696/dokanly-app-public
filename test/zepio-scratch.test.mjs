import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item, setShop } from './helpers.mjs';

// Zepio build — Scratch Card: issue after paid/COD orders and paid bills, server-decided prize,
// Bcoin or single-use coupon, expiry, monthly cap, cancel clawback, owner stats.

const COINS10 = JSON.stringify([{ label: '10 Bcoin', type: 'coins', value: 10, weight: 1 }]);
const PCT10 = JSON.stringify([{ label: '10% off', type: 'percent', value: 10, weight: 1 }]);
const PHONE = '9876543211';

async function scratchShop(b, slug, extra = {}) {
  const c = await signup(b, { slug });
  await setShop(c, { upi_id: 'shop@okhdfc', ship_flat: '50', ship_free_above: '499', cod_fee: '0', scratch_on: '1', scratch_min_amount: '200', scratch_prizes: COINS10, scratch_expiry_days: '30', scratch_monthly_cap: '0', ...extra });
  const id = await item(c, { name: 'Cover', sell_price: 300, buy_price: 100, stock: 50, mrp: 599 });
  const pub = b.client();
  const order = (body = {}) => pub.req(`/api/s/${slug}/order`, { method: 'POST', body: { name: 'Test Buyer', phone: PHONE, address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id, qty: 1 }], ...body } });
  const balance = async (phone = PHONE) => { const r = await b.env.DB.prepare(`SELECT balance FROM bcoin_accounts WHERE phone=?`).bind(phone).first(); return r ? r.balance : 0; };
  const cards = async () => (await b.env.DB.prepare(`SELECT * FROM scratch_cards ORDER BY id`).all()).results;
  return { c, pub, id, order, balance, cards };
}

test('scratch pure rules: config parsing, prize defaults and caps', async () => {
  const { I } = await boot();
  const cfg = I.scratchCfg({});
  assert.equal(cfg.on, false); assert.equal(cfg.min_amount, 0); assert.equal(cfg.expiry_days, 30); assert.equal(cfg.monthly_cap, 0);
  assert.equal(cfg.prizes.length, 6, 'sensible default prizes when empty');
  assert.ok(cfg.prizes.some((p) => p.type === 'coins') && cfg.prizes.some((p) => p.type === 'percent') && cfg.prizes.some((p) => p.type === 'none'));
  const on = I.scratchCfg({ scratch_on: '1', scratch_min_amount: '250', scratch_expiry_days: '7', scratch_monthly_cap: '3', scratch_prizes: '[{"label":"Big","type":"percent","value":500,"weight":2},{"label":"Coins","type":"coins","value":99999,"weight":1},{"label":"Zero weight","type":"flat","value":50,"weight":0},{"label":"Bad","type":"nope","value":5,"weight":1}]' });
  assert.equal(on.on, true); assert.equal(on.min_amount, 250); assert.equal(on.expiry_days, 7); assert.equal(on.monthly_cap, 3);
  assert.equal(on.prizes.length, 3, 'zero-weight entry dropped, unknown type becomes none');
  assert.equal(on.prizes[0].value, 90, 'percent capped at 90');
  assert.equal(on.prizes[1].value, 10000, 'coins capped at 10000');
  assert.equal(on.prizes[2].type, 'none');
  assert.equal(I.scratchPrizes({ scratch_prizes: 'not json' }).length, 6, 'invalid JSON falls back to defaults');
  const spinStyle = I.scratchPrizes({ scratch_prizes: '[{"label":"5 Bcoin","coins":5,"weight":10},{"label":"Try again","coins":0,"weight":5}]' });
  assert.equal(spinStyle[0].type, 'coins'); assert.equal(spinStyle[0].value, 5); assert.equal(spinStyle[1].type, 'none');
  assert.equal(I.scratchCfg({ scratch_expiry_days: '0' }).expiry_days, 30, 'expiry 0 falls back to 30 days');
  assert.equal(I.scratchCfg({ scratch_expiry_days: '9999' }).expiry_days, 365, 'expiry capped at 365 days');
  // campaign mode + window parsing
  assert.equal(I.scratchCfg({}).mode, 'order'); assert.equal(I.scratchCfg({ scratch_mode: 'daily' }).mode, 'daily');
  assert.equal(I.scratchCfg({ scratch_mode: 'weekly' }).mode, 'order', 'unknown mode falls back to per-order');
  const win = I.scratchCfg({ scratch_start: '2026-12-01', scratch_end: '2026-12-31' });
  assert.ok(win.start_at < win.end_at);
  assert.equal(I.scratchCfg({ scratch_start: 'bad' }).start_at, null, 'invalid start date = no bound');
  assert.equal(I.scratchCfg({}).start_at, null); assert.equal(I.scratchCfg({}).end_at, null);
});

const istDay = (shiftDays = 0) => new Date(Date.now() + 5.5 * 3600e3 + shiftDays * 86400e3).toISOString().slice(0, 10);

test('scratch: campaign window gates issuance, issued cards still reveal after the window', async () => {
  const b = await bootPlatform(); const { c, pub, order, cards, balance } = await scratchShop(b, 'scratch-window');
  // window starts tomorrow → no issuance
  await setShop(c, { scratch_start: istDay(1), scratch_end: istDay(10) });
  let r = await order(); assert.equal(r.status, 200, r.text);
  let page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 0, 'before campaign start: no card');
  // window ended yesterday → no issuance
  await setShop(c, { scratch_start: istDay(-10), scratch_end: istDay(-1) });
  r = await order(); assert.equal(r.status, 200, r.text);
  page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 0, 'after campaign end: no card');
  // window covers today → issuance works
  await setShop(c, { scratch_start: istDay(-1), scratch_end: istDay(5) });
  r = await order(); assert.equal(r.status, 200, r.text);
  page = await pub.req(r.json.url);
  assert.match(page.text, /data-scratch/); assert.equal((await cards()).length, 1);
  // campaign ends, but the already-issued card still reveals until its own expiry
  await setShop(c, { scratch_end: istDay(-1) });
  const rev = await pub.req('/api/s/scratch-window/scratch-reveal', { method: 'POST', body: { token: r.json.token } });
  assert.equal(rev.status, 200, rev.text); assert.equal(await balance(), 10, 'issued card reveals after campaign end');
  // ...while a fresh order in the closed window gets nothing
  const r2 = await order(); assert.equal(r2.status, 200, r2.text);
  const page2 = await pub.req(r2.json.url);
  assert.doesNotMatch(page2.text, /data-scratch/); assert.equal((await cards()).length, 1);
});

test('scratch: daily mode gives one card per phone per day, keyed by phone not session', async () => {
  const b = await bootPlatform(); const { c, pub, order, cards, balance, id } = await scratchShop(b, 'scratch-daily', { scratch_mode: 'daily' });
  // daily mode ignores the per-order minimum: even a small COD order context yields today's card
  await setShop(c, { scratch_min_amount: '99999' });
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  const page1 = await pub.req(r1.json.url);
  assert.match(page1.text, /data-scratch/);
  let rows = await cards(); assert.equal(rows.length, 1);
  assert.equal(rows[0].order_id, null, 'daily card is not tied to an order');
  const firstId = rows[0].id;
  // second order (fresh "session" — new client, same phone) returns the SAME card
  const pub2 = b.client();
  const r2ok = await pub2.req('/api/s/scratch-daily/order', { method: 'POST', body: { name: 'Test Buyer', phone: PHONE, address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id, qty: 1 }] } });
  assert.equal(r2ok.status, 200, r2ok.text);
  const st = await pub2.req(`/api/s/scratch-daily/scratch?token=${r2ok.json.token}`);
  assert.equal(st.status, 200, st.text); assert.equal(st.json.card.id, firstId, 'same phone, same day: same card (no re-login farming)');
  assert.equal((await cards()).length, 1);
  // reveal works once; a same-day second reveal is refused
  const rev = await pub.req('/api/s/scratch-daily/scratch-reveal', { method: 'POST', body: { id: firstId, phone: PHONE } });
  assert.equal(rev.status, 200, rev.text); assert.equal(await balance(), 10);
  const rev2 = await pub.req('/api/s/scratch-daily/scratch-reveal', { method: 'POST', body: { token: r2ok.json.token } });
  assert.equal(rev2.status, 400); assert.match(rev2.json.error, /Already scratched/);
  // next day: move the card's issued_at to yesterday → a fresh daily card is issued
  await b.env.DB.prepare(`UPDATE scratch_cards SET issued_at=? WHERE id=?`).bind(Date.now() - 86400e3, firstId).run();
  const st2 = await pub.req(`/api/s/scratch-daily/scratch?token=${r1.json.token}`);
  assert.equal(st2.status, 200, st2.text);
  assert.notEqual(st2.json.card.id, firstId, 'next day: new card');
  assert.equal(st2.json.card.status, 'issued');
  rows = await cards(); assert.equal(rows.length, 2);
  // cancelling an order does not withdraw a daily card
  const cx = await c.req('/api/app/orders/' + r1.json.id, { method: 'POST', body: { action: 'cancel' } });
  assert.equal(cx.status, 200, cx.text);
  const today = (await cards()).find((x) => x.id === st2.json.card.id);
  assert.equal(today.status, 'issued', 'daily card survives an order cancel');
  // campaign window also gates daily issuance
  await setShop(c, { scratch_end: istDay(-1) });
  const r3 = await order({ phone: '9876543215' }); assert.equal(r3.status, 200, r3.text);
  const page3 = await pub.req(r3.json.url);
  assert.doesNotMatch(page3.text, /data-scratch/); assert.equal((await cards()).length, 2, 'closed campaign: no daily card');
});

test('scratch: COD order at/above minimum gets a card on the order page; reveal credits Bcoin once', async () => {
  const b = await bootPlatform(); const { pub, order, balance, cards } = await scratchShop(b, 'scratch-basic');
  const r = await order(); assert.equal(r.status, 200, r.text);
  const page = await pub.req(r.json.url);
  assert.match(page.text, /data-scratch/, 'order page shows the scratch card');
  assert.match(page.text, /You won a scratch card/);
  assert.match(page.text, /scratch\.js/, 'order page loads scratch.js');
  assert.doesNotMatch(page.text, /10 Bcoin/, 'prize is not leaked before reveal');
  let rows = await cards(); assert.equal(rows.length, 1); assert.equal(rows[0].status, 'issued'); assert.equal(rows[0].prize_coins, 0, 'no prize stored at issue time');
  // state API is idempotent — still one card, no prize fields exposed
  const st = await pub.req(`/api/s/scratch-basic/scratch?token=${r.json.token}`);
  assert.equal(st.status, 200, st.text); assert.equal(st.json.card.status, 'issued');
  assert.equal(st.json.card.prize_coins, undefined); assert.equal(st.json.card.code, undefined);
  rows = await cards(); assert.equal(rows.length, 1, 'second ensure does not duplicate');
  // reveal: coins credited exactly once
  const rev = await pub.req('/api/s/scratch-basic/scratch-reveal', { method: 'POST', body: { token: r.json.token } });
  assert.equal(rev.status, 200, rev.text); assert.equal(rev.json.card.prize_type, 'coins'); assert.equal(rev.json.card.prize_coins, 10);
  assert.equal(rev.json.balance, 10); assert.equal(await balance(), 10);
  const rev2 = await pub.req('/api/s/scratch-basic/scratch-reveal', { method: 'POST', body: { token: r.json.token } });
  assert.equal(rev2.status, 400); assert.match(rev2.json.error, /Already scratched/);
  assert.equal(rev2.json.card.prize_coins, 10, 'already-scratched reply still shows the prize');
  assert.equal(await balance(), 10, 'double reveal does not credit twice');
  // wrong phone cannot reveal someone else's card
  const r2 = await order({ phone: '9876543212' }); assert.equal(r2.status, 200, r2.text);
  await pub.req(r2.json.url);
  const card2 = (await cards()).find((x) => x.phone === '9876543212');
  const bad = await pub.req('/api/s/scratch-basic/scratch-reveal', { method: 'POST', body: { id: card2.id, phone: PHONE } });
  assert.equal(bad.status, 403); assert.match(bad.json.error, /another mobile/);
  // order page now shows the won prize
  const page2 = await pub.req(r.json.url);
  assert.match(page2.text, /You won 10 Bcoin/);
});

test('scratch: no card below minimum, when off, for unpaid UPI, or for a cancelled order', async () => {
  const b = await bootPlatform(); const { c, pub, order, cards } = await scratchShop(b, 'scratch-gates');
  // below minimum: 300 item with min 200 passes; raise min to 500 → no card
  await setShop(c, { scratch_min_amount: '500' });
  let r = await order(); assert.equal(r.status, 200, r.text);
  let page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 0);
  await setShop(c, { scratch_min_amount: '200', scratch_on: '0' });
  r = await order(); assert.equal(r.status, 200, r.text);
  page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 0, 'feature off issues nothing');
  await setShop(c, { scratch_on: '1' });
  // unpaid UPI order: no card until paid
  r = await order({ pay: 'upi' }); assert.equal(r.status, 200, r.text);
  page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 0);
  // owner approves the UPI payment → card appears
  const ap = await c.req('/api/app/orders/' + r.json.id, { method: 'POST', body: { action: 'approve' } });
  assert.equal(ap.status, 200, ap.text);
  page = await pub.req(r.json.url);
  assert.match(page.text, /data-scratch/); assert.equal((await cards()).length, 1);
  // cancelled before any page view: no card
  r = await order(); assert.equal(r.status, 200, r.text);
  const cx = await c.req('/api/app/orders/' + r.json.id, { method: 'POST', body: { action: 'cancel' } });
  assert.equal(cx.status, 200, cx.text);
  page = await pub.req(r.json.url);
  assert.doesNotMatch(page.text, /data-scratch/); assert.equal((await cards()).length, 1, 'cancelled order issues nothing');
});

test('scratch: coupon prize is single-use and competes as the order discount', async () => {
  const b = await bootPlatform(); const { pub, order, cards, id } = await scratchShop(b, 'scratch-coupon', { scratch_prizes: PCT10 });
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url);
  const rev = await pub.req('/api/s/scratch-coupon/scratch-reveal', { method: 'POST', body: { token: r1.json.token } });
  assert.equal(rev.status, 200, rev.text);
  assert.equal(rev.json.card.prize_type, 'coupon'); assert.match(rev.json.card.code, /^SCR-[A-Z0-9]{6}$/);
  const code = rev.json.card.code;
  // checkout preview sees the scratch coupon: 10% of 600 = 60 (preview does not spend it)
  const prev = await pub.req('/api/s/scratch-coupon/coupon', { method: 'POST', body: { code, items: [{ id, qty: 2 }] } });
  assert.equal(prev.status, 200, prev.text); assert.equal(prev.json.discount, 60);
  const r2 = await order({ coupon: code, items: [{ id, qty: 2 }] });
  assert.equal(r2.status, 200, r2.text);
  assert.equal(r2.json.discount, 60, '10% scratch coupon applied'); assert.equal(r2.json.total, 540);
  const row = (await cards()).find((x) => x.code === code);
  assert.equal(row.status, 'used'); assert.equal(row.used_order_id, r2.json.id);
  // second use refused everywhere
  const r3 = await order({ coupon: code, items: [{ id, qty: 2 }] });
  assert.equal(r3.status, 400); assert.match(r3.json.error, /already used/);
  const prev2 = await pub.req('/api/s/scratch-coupon/coupon', { method: 'POST', body: { code, items: [{ id, qty: 2 }] } });
  assert.equal(prev2.status, 400); assert.match(prev2.json.error, /already used/);
  // a normal coupon with a similar name still falls through to the coupons table
  const r4 = await order({ coupon: 'NOPE99' });
  assert.equal(r4.status, 400); assert.match(r4.json.error, /not valid/);
});

test('scratch: expiry blocks reveal and coupon use', async () => {
  const b = await bootPlatform(); const { pub, order, cards, balance } = await scratchShop(b, 'scratch-expiry', { scratch_prizes: PCT10 });
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url);
  const card = (await cards())[0];
  await b.env.DB.prepare(`UPDATE scratch_cards SET expires_at=? WHERE id=?`).bind(Date.now() - 1000, card.id).run();
  const rev = await pub.req('/api/s/scratch-expiry/scratch-reveal', { method: 'POST', body: { token: r1.json.token } });
  assert.equal(rev.status, 400); assert.match(rev.json.error, /expired/);
  assert.equal((await cards())[0].status, 'expired'); assert.equal(await balance(), 0);
  const page = await pub.req(r1.json.url);
  assert.match(page.text, /has expired/);
  // coupon revealed in time, then expired before use
  const r2 = await order(); assert.equal(r2.status, 200, r2.text);
  await pub.req(r2.json.url);
  const rev2 = await pub.req('/api/s/scratch-expiry/scratch-reveal', { method: 'POST', body: { token: r2.json.token } });
  assert.equal(rev2.status, 200, rev2.text); const code = rev2.json.card.code;
  await b.env.DB.prepare(`UPDATE scratch_cards SET expires_at=? WHERE code=?`).bind(Date.now() - 1000, code).run();
  const r3 = await order({ coupon: code });
  assert.equal(r3.status, 400); assert.match(r3.json.error, /expired/);
});

test('scratch: monthly cap limits cards per phone', async () => {
  const b = await bootPlatform(); const { pub, order, cards } = await scratchShop(b, 'scratch-cap', { scratch_monthly_cap: '1' });
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url); assert.equal((await cards()).length, 1);
  const r2 = await order(); assert.equal(r2.status, 200, r2.text);
  const page2 = await pub.req(r2.json.url);
  assert.doesNotMatch(page2.text, /data-scratch/); assert.equal((await cards()).length, 1, 'cap reached: no second card this month');
  const r3 = await order({ phone: '9876543213' }); assert.equal(r3.status, 200, r3.text);
  await pub.req(r3.json.url); assert.equal((await cards()).length, 2, 'another phone still gets a card');
});

test('scratch: cancelling the earning order reverses coins and expires its coupon', async () => {
  const b = await bootPlatform(); const { c, pub, order, cards, balance } = await scratchShop(b, 'scratch-clawback');
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url);
  const rev = await pub.req('/api/s/scratch-clawback/scratch-reveal', { method: 'POST', body: { token: r1.json.token } });
  assert.equal(rev.status, 200, rev.text); assert.equal(await balance(), 10);
  const cx = await c.req('/api/app/orders/' + r1.json.id, { method: 'POST', body: { action: 'cancel' } });
  assert.equal(cx.status, 200, cx.text);
  assert.equal(await balance(), 0, 'scratch coins reversed on cancel');
  assert.equal((await cards())[0].status, 'expired');
  const revRow = await b.env.DB.prepare(`SELECT * FROM bcoin_ledger WHERE kind='scratch-reverse'`).first();
  assert.ok(revRow && revRow.delta === -10, 'reversal is in the coin ledger');
  // unscratched card of a cancelled order expires too
  const r2 = await order(); assert.equal(r2.status, 200, r2.text);
  await pub.req(r2.json.url);
  await c.req('/api/app/orders/' + r2.json.id, { method: 'POST', body: { action: 'cancel' } });
  assert.equal((await cards())[1].status, 'expired');
  const rev2 = await pub.req('/api/s/scratch-clawback/scratch-reveal', { method: 'POST', body: { token: r2.json.token } });
  assert.equal(rev2.status, 400); assert.match(rev2.json.error, /expired/);
});

test('scratch: cancelling an order that spent a scratch coupon restores the coupon', async () => {
  const b = await bootPlatform(); const { c, pub, order, cards } = await scratchShop(b, 'scratch-restore', { scratch_prizes: PCT10 });
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url);
  const rev = await pub.req('/api/s/scratch-restore/scratch-reveal', { method: 'POST', body: { token: r1.json.token } });
  const code = rev.json.card.code;
  const r2 = await order({ coupon: code }); assert.equal(r2.status, 200, r2.text);
  assert.equal((await cards())[0].status, 'used');
  const cx = await c.req('/api/app/orders/' + r2.json.id, { method: 'POST', body: { action: 'cancel' } });
  assert.equal(cx.status, 200, cx.text);
  const row = (await cards())[0];
  assert.equal(row.status, 'scratched', 'coupon restored after the spending order was cancelled'); assert.equal(row.used_order_id, null);
  const r3 = await order({ coupon: code }); assert.equal(r3.status, 200, r3.text);
  assert.equal((await cards())[0].status, 'used', 'restored coupon can be spent again, once');
  // but cancelling the EARNING order expires an unused coupon
  const r4 = await order(); assert.equal(r4.status, 200, r4.text);
  await pub.req(r4.json.url);
  const rev4 = await pub.req('/api/s/scratch-restore/scratch-reveal', { method: 'POST', body: { token: r4.json.token } });
  const code4 = rev4.json.card.code;
  await c.req('/api/app/orders/' + r4.json.id, { method: 'POST', body: { action: 'cancel' } });
  const r5 = await order({ coupon: code4 });
  assert.equal(r5.status, 400); assert.match(r5.json.error, /expired/);
});

test('scratch: paid counter bill gets a card on the bill page; due bill does not', async () => {
  const b = await bootPlatform(); const { c, pub, id, cards, balance } = await scratchShop(b, 'scratch-bill');
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', customer_name: 'Test Buyer', phone: PHONE } });
  assert.equal(bill.status, 200, bill.text);
  const page = await pub.req('/b/' + bill.json.token);
  assert.match(page.text, /data-scratch/); assert.match(page.text, /scratch\.js/);
  const st = await pub.req(`/api/s/scratch-bill/scratch?bill=${bill.json.token}`);
  assert.equal(st.status, 200, st.text); assert.equal(st.json.card.status, 'issued');
  const rev = await pub.req('/api/s/scratch-bill/scratch-reveal', { method: 'POST', body: { bill: bill.json.token } });
  assert.equal(rev.status, 200, rev.text);
  assert.equal(await balance(), (bill.json.coins_earned || 0) + 10, 'bill earn coins + 10 scratch coins');
  // due (unpaid) bill: no card
  const due = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'due', customer_name: 'Test Buyer', phone: PHONE } });
  assert.equal(due.status, 200, due.text);
  const duePage = await pub.req('/b/' + due.json.token);
  assert.doesNotMatch(duePage.text, /data-scratch/);
  assert.equal((await cards()).length, 1);
  // gift receipt hides the card
  const gift = await pub.req('/b/' + bill.json.token + '?gift=1');
  assert.doesNotMatch(gift.text, /data-scratch/);
});

test('scratch: owner stats endpoint, admin UI fields and backup table', async () => {
  const b = await bootPlatform(); const { c, pub, order } = await scratchShop(b, 'scratch-admin');
  const r1 = await order(); assert.equal(r1.status, 200, r1.text);
  await pub.req(r1.json.url);
  await pub.req('/api/s/scratch-admin/scratch-reveal', { method: 'POST', body: { token: r1.json.token } });
  const r2 = await order({ phone: '9876543214' }); assert.equal(r2.status, 200, r2.text);
  await pub.req(r2.json.url);
  const stats = await c.req('/api/app/scratch');
  assert.equal(stats.status, 200, stats.text);
  assert.equal(stats.json.stats.issued, 2); assert.equal(stats.json.stats.scratched, 1);
  assert.equal(stats.json.stats.won, 1); assert.equal(stats.json.stats.coins_given, 10);
  assert.equal(stats.json.recent.length, 2); assert.equal(stats.json.recent[1].prize_label, '10 Bcoin');
  // settings round-trip through the normal settings save
  const me = (await c.req('/api/app/me')).json;
  assert.equal(me.settings.scratch_on, '1'); assert.equal(me.settings.scratch_min_amount, '200');
  // admin SPA ships the scratch settings + stats UI; storefront ships the canvas client
  const appJs = (await b.client().req('/app.js')).text;
  for (const s of ['Scratch Card — win Bcoin', 'scratch_prizes', 'Scratch prizes (JSON list', 'scratchPrizeErr', 'Scratch cards', 'Cards given', "api('scratch')", 'scratch_mode', 'One per customer per day', 'Campaign start date', 'Campaign end date', 'Coupons redeemed']) assert.ok(appJs.includes(s), 'app.js missing: ' + s);
  const scratchJs = (await b.client().req('/scratch.js')).text;
  assert.match(scratchJs, /scratch-reveal/); assert.match(scratchJs, /destination-out/); assert.match(scratchJs, /Scratch now|data-scratch-now/);
  const shopCss = (await b.client().req('/shop.css')).text;
  assert.match(shopCss, /\.scratchcanvas/);
  // backup includes scratch_cards
  const bk = await c.req('/api/app/backup');
  assert.ok('scratch_cards' in bk.json.tables, 'backup missing scratch_cards');
  assert.equal(bk.json.tables.scratch_cards.length, 2);
});
