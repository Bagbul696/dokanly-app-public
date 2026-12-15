import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item, setShop } from './helpers.mjs';

// v1.21 Phase 3 — coins & loyalty, coupons, staff attendance + salary, dead-stock report (Bangla toggle dropped by Bagbul)

test('phase3 pure rules: coins earn/redeem, coupon discount, bill/order math with coins+coupon', async () => {
  const { I } = await boot();
  const cfg = I.coinCfg({});
  assert.deepEqual(cfg, { on: true, earnPer100: 5, value: 0.5, minRedeem: 20, maxPct: 50, coin_name: 'Bcoin' });
  assert.equal(I.coinsEarn(cfg, 250), 10); assert.equal(I.coinsEarn(cfg, 99), 0); assert.equal(I.coinsEarn(cfg, 1000), 50);
  assert.equal(I.coinsEarn(I.coinCfg({ coins_on: '0' }), 1000), 0);
  // redeem: ok, min, balance, 50% cap, off
  assert.deepEqual(I.coinRedeem(cfg, 100, 20, 200), { ok: true, coins: 20, value: 10, maxCoins: 100 });
  assert.match(I.coinRedeem(cfg, 100, 10, 200).error, /Minimum 20/);
  assert.match(I.coinRedeem(cfg, 15, 20, 200).error, /only 15 coins/);
  assert.match(I.coinRedeem(cfg, 500, 300, 200).error, /at most 50%/); // 300 coins = ₹150 > ₹100 cap
  assert.match(I.coinRedeem(I.coinCfg({ coins_on: '0' }), 100, 20, 200).error, /switched off/);
  assert.equal(I.coinRedeem(cfg, 100, 0, 200).value, 0);
  // coupons
  const pct = { code: 'EID10', kind: 'percent', value: 10, min_order: 500, expires_at: null, active: 1 };
  assert.equal(I.couponDiscount(pct, 600, Date.now()).discount, 60);
  assert.match(I.couponDiscount(pct, 400, Date.now()).error, /minimum order of ₹500/);
  assert.equal(I.couponDiscount({ ...pct, kind: 'flat', value: 999 }, 600, Date.now()).discount, 600, 'flat capped at items total');
  assert.match(I.couponDiscount({ ...pct, expires_at: 1000 }, 600, Date.now()).error, /expired/);
  assert.match(I.couponDiscount({ ...pct, active: 0 }, 600, Date.now()).error, /not active/);
  assert.match(I.couponDiscount(null, 600, Date.now()).error, /not valid/);
  assert.equal(I.cleanCouponCode(' eid-10 '), 'EID-10'); assert.equal(I.cleanCouponCode('x'), ''); assert.equal(I.cleanCouponCode('bad code!'), '');
  // bill math with coins
  const t = I.billTotals([{ qty: 2, price: 100 }], 0, 'cash', 0, 10);
  assert.deepEqual(t, { subtotal: 200, discount: 0, total: 190, paid: 190, due: 0, coin_value: 10 });
  assert.ok(I.billTotals([{ qty: 1, price: 50 }], 0, 'cash', 0, 60).error, 'coin value cannot exceed bill');
  assert.deepEqual(I.billTotals([{ qty: 1, price: 50 }], 0, 'cash'), { subtotal: 50, discount: 0, total: 50, paid: 50, due: 0 }, 'old 4-arg shape unchanged');
  // order charges with coupon: free-shipping limit sees the discounted total
  const s = { ship_flat: '50', ship_free_above: '499', cod_fee: '30' };
  assert.deepEqual(I.orderCharges(600, s, 'upi', 60), { ship: 0, cod: 0, total: 540, discount: 60 });
  assert.deepEqual(I.orderCharges(520, s, 'upi', 60), { ship: 50, cod: 0, total: 510, discount: 60 }, 'net 460 < 499 so shipping applies');
  assert.deepEqual(I.orderCharges(300, s, 'upi'), { ship: 50, cod: 0, total: 350 }, 'old 3-arg shape unchanged');
  assert.equal(I.deadDaysOk('60'), 60); assert.equal(I.deadDaysOk('45'), 30);
});

test('phase3 schema step is additive only (no DROP/RENAME/DELETE)', async () => {
  const { I } = await boot();
  const last = I.MIGRATIONS[I.MIGRATIONS.length - 1];
  for (const sql of last) assert.match(sql, /^(CREATE TABLE IF NOT EXISTS|CREATE (UNIQUE )?INDEX IF NOT EXISTS|ALTER TABLE \w+ ADD COLUMN)/, sql);
});

test('coins: bill earns, balance endpoint, redeem rules, void refunds + claws back', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-coins' });
  const id = await item(c, { name: 'Charger 25W', sell_price: 250, buy_price: 120, stock: 50 });
  const cust = { customer_name: 'Raju Das', phone: '9876543210' };
  // bill ₹250 cash → earn 10 coins
  let r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', ...cust } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.coins_earned, 10); assert.equal(r.json.coin_balance, 10);
  let bal = await c.req('/api/app/coins/balance?phone=9876543210');
  assert.equal(bal.json.balance, 10); assert.ok(bal.json.party_id > 0);
  // redeem below minimum 20 → refused
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', coins: 10, ...cust } });
  assert.equal(r.status, 400); assert.match(r.json.error, /Minimum 20/);
  // earn more: ₹500 bill → +25 = 35
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 2 }], pay_mode: 'cash', ...cust } });
  assert.equal(r.json.coins_earned, 25); assert.equal(r.json.coin_balance, 35);
  // redeem 20 coins (₹10) on a ₹250 bill → total 240, earn on 240 = 10 → balance 35-20+10 = 25
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', coins: 20, ...cust } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.total, 240); assert.equal(r.json.coin_value, 10); assert.equal(r.json.coins_used, 20); assert.equal(r.json.coin_balance, 25);
  const redeemBill = r.json.id;
  // redeem more than balance → refused; redeem without customer → refused
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', coins: 100, ...cust } });
  assert.match(r.json.error, /only 25 coins/);
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', coins: 20 } });
  assert.match(r.json.error, /Write customer name or phone/);
  // 50% cap: balance 25 coins = ₹12.50, but a ₹20 bill allows at most ₹10 by coins
  const cheap = await item(c, { name: 'Cable', sell_price: 20, buy_price: 5, stock: 50 });
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: cheap, qty: 1 }], pay_mode: 'cash', coins: 25, ...cust } });
  assert.match(r.json.error, /at most 50%/);
  // party card shows coins + history
  const pid = bal.json.party_id;
  const pd = await c.req('/api/app/parties/' + pid);
  assert.ok(pd.json.coins >= 0); assert.ok(pd.json.coin_ledger.length >= 3);
  const plist = await c.req('/api/app/parties?type=customer');
  assert.equal(typeof plist.json.parties[0].coins, 'number');
  // void the redeem bill → 20 refunded, 10 earned clawed back
  const before = (await c.req('/api/app/coins/balance?phone=9876543210')).json.balance;
  const v = await c.req(`/api/app/bills/${redeemBill}/void`, { method: 'POST', body: {} });
  assert.equal(v.status, 200, v.text);
  const after = (await c.req('/api/app/coins/balance?phone=9876543210')).json.balance;
  assert.equal(after, before + 20 - 10, 'refund 20, claw back 10');
});

test('coins: due payment earns coins; settings change earn rate; bad coin settings refused', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-coins2' });
  const id = await item(c, { name: 'Earbuds', sell_price: 500, buy_price: 200, stock: 20, mrp: 999 });
  const cust = { customer_name: 'Mina', phone: '9812345678' };
  // due bill ₹500, paid 200 now → earn 10; due 300
  let r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'due', paid: 200, ...cust } });
  assert.equal(r.json.coins_earned, 10); assert.equal(r.json.due, 300);
  const pid = (await c.req('/api/app/coins/balance?phone=9812345678')).json.party_id;
  // pay remaining 300 → earn 15 more
  r = await c.req(`/api/app/parties/${pid}/pay`, { method: 'POST', body: { amount: 300 } });
  assert.equal(r.json.coins_earned, 15);
  assert.equal((await c.req('/api/app/coins/balance?phone=9812345678')).json.balance, 25);
  // settings: earn 10 per ₹100 → next ₹500 bill earns 50
  await setShop(c, { coins_earn_per100: '10' });
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', ...cust } });
  assert.equal(r.json.coins_earned, 50);
  // coins off → no earn, redeem refused
  await setShop(c, { coins_on: '0' });
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', ...cust } });
  assert.equal(r.json.coins_earned, 0);
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', coins: 20, ...cust } });
  assert.match(r.json.error, /switched off/);
  // invalid settings
  let s = await c.req('/api/app/settings', { method: 'PUT', body: { coin_value: '-1' } });
  assert.equal(s.status, 400);
  s = await c.req('/api/app/settings', { method: 'PUT', body: { coins_max_pct: '150' } });
  assert.equal(s.status, 400);
});

test('coupons: create, checkout preview, order discount + used count, expired/inactive/min-order refused', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-coupons' });
  await setShop(c, { upi_id: 'shop@okhdfc', ship_flat: '50', ship_free_above: '499', cod_fee: '0' });
  const id = await item(c, { name: 'Cover', sell_price: 300, buy_price: 100, stock: 20, mrp: 599 });
  const pub = b.client();
  const order = (body) => pub.req('/api/s/v21-coupons/order', { method: 'POST', body: { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id, qty: 2 }], ...body } });
  // create EID10: 10% off, min ₹500
  let r = await c.req('/api/app/coupons', { method: 'POST', body: { code: 'eid10', kind: 'percent', value: 10, min_order: 500 } });
  assert.equal(r.status, 200, r.text);
  r = await c.req('/api/app/coupons', { method: 'POST', body: { code: 'EID10', kind: 'flat', value: 50 } });
  assert.match(r.json.error, /already exists/);
  r = await c.req('/api/app/coupons', { method: 'POST', body: { code: 'BAD!', kind: 'percent', value: 10 } });
  assert.match(r.json.error, /Coupon code/);
  // preview: 2×300=600 → discount 60
  r = await pub.req('/api/s/v21-coupons/coupon', { method: 'POST', body: { code: 'EID10', items: [{ id, qty: 2 }] } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.discount, 60);
  // preview below min order
  r = await pub.req('/api/s/v21-coupons/coupon', { method: 'POST', body: { code: 'EID10', items: [{ id, qty: 1 }] } });
  assert.match(r.json.error, /minimum order of ₹500/);
  // unknown code
  r = await pub.req('/api/s/v21-coupons/coupon', { method: 'POST', body: { code: 'NOPE99', items: [{ id, qty: 2 }] } });
  assert.match(r.json.error, /not valid/);
  // order with coupon: 600 − 60 = 540 ≥ 499 → free shipping, total 540
  r = await order({ coupon: 'EID10' });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.total, 540);
  const opage = await pub.req(r.json.url);
  assert.match(opage.text, /Coupon EID10/); assert.match(opage.text, /−₹60/);
  // used count = 1 in admin list
  const list = (await c.req('/api/app/coupons')).json.coupons;
  assert.equal(list.find((x) => x.code === 'EID10').used_count, 1);
  // v2.0.8: coupon list returns scope fields so the native editor can preserve them on edit/toggle
  await c.req('/api/app/coupons', { method: 'POST', body: { code: 'CAT5', kind: 'percent', value: 5, scope: 'category', category: 'Cover', first_order_only: 1, auto_apply: 1, max_discount: 40, starts: '2026-01-01' } });
  const catCoupon = (await c.req('/api/app/coupons')).json.coupons.find((x) => x.code === 'CAT5');
  assert.equal(catCoupon.scope, 'category'); assert.equal(catCoupon.category, 'Cover');
  assert.equal(catCoupon.first_order_only, true); assert.equal(catCoupon.auto_apply, true); assert.equal(catCoupon.max_discount, 40);
  assert.ok(catCoupon.starts_at > 0);
  // order below min order with coupon → refused with clear message
  r = await order({ coupon: 'EID10', items: [{ id, qty: 1 }] });
  assert.match(r.json.error, /minimum order/);
  // expired coupon
  await c.req('/api/app/coupons', { method: 'POST', body: { code: 'OLD50', kind: 'flat', value: 50, expires: '2020-01-01' } });
  r = await order({ coupon: 'OLD50' });
  assert.match(r.json.error, /expired/);
  // turn EID10 off → refused
  const eid = list.find((x) => x.code === 'EID10');
  await c.req('/api/app/coupons/' + eid.id, { method: 'PUT', body: { code: 'EID10', kind: 'percent', value: 10, min_order: 500, active: 0 } });
  r = await order({ coupon: 'EID10' });
  assert.match(r.json.error, /not active/);
  // checkout page has the coupon box
  const co = await pub.req('/s/v21-coupons/checkout');
  assert.match(co.text, /cpncode/); assert.match(co.text, /Coupon code/);
});

test('staff: add, attendance today + future refused, salary due/paid tracking', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-staff' });
  let r = await c.req('/api/app/staff', { method: 'POST', body: { name: 'Suman', phone: '9876500001', monthly_salary: 8000 } });
  assert.equal(r.status, 200, r.text); const sid = r.json.id;
  r = await c.req('/api/app/staff', { method: 'POST', body: { name: 'X', monthly_salary: 100 } });
  assert.equal(r.status, 400);
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  r = await c.req('/api/app/attendance', { method: 'POST', body: { staff_id: sid, day: today, present: true } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.present, true);
  r = await c.req('/api/app/attendance', { method: 'POST', body: { staff_id: sid, day: '2999-01-01', present: true } });
  assert.match(r.json.error, /future/);
  // mark absent then present again (upsert)
  await c.req('/api/app/attendance', { method: 'POST', body: { staff_id: sid, day: today, present: false } });
  await c.req('/api/app/attendance', { method: 'POST', body: { staff_id: sid, day: today, present: true } });
  let st = (await c.req('/api/app/staff?month=' + month)).json.staff[0];
  assert.equal(st.present_days, 1); assert.equal(st.today_present, true); assert.equal(st.due, 8000); assert.equal(st.paid, 0);
  // partial salary payment
  r = await c.req('/api/app/salary', { method: 'POST', body: { staff_id: sid, month, amount: 5000, note: 'advance' } });
  assert.equal(r.json.paid, 5000); assert.equal(r.json.due, 3000);
  r = await c.req('/api/app/salary', { method: 'POST', body: { staff_id: sid, month, amount: 3000 } });
  assert.equal(r.json.due, 0);
  st = (await c.req('/api/app/staff?month=' + month)).json.staff[0];
  assert.equal(st.payments.length, 2); assert.equal(st.due, 0);
  // other month is clean
  st = (await c.req('/api/app/staff?month=2020-01')).json.staff[0];
  assert.equal(st.paid, 0); assert.equal(st.present_days, 0);
  // edit salary + deactivate keeps history
  await c.req('/api/app/staff/' + sid, { method: 'PUT', body: { name: 'Suman', phone: '9876500001', monthly_salary: 9000, active: 0 } });
  st = (await c.req('/api/app/staff?month=' + month)).json.staff[0];
  assert.equal(st.active, false); assert.equal(st.monthly_salary, 9000); assert.equal(st.paid, 8000);
});

test('dead stock: 30/60/90 day windows, money stuck, sold items excluded', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-dead' });
  const fresh = await item(c, { name: 'Fresh Cable', sell_price: 100, buy_price: 40, stock: 5 });
  const old = await item(c, { name: 'Old Cover', sell_price: 200, buy_price: 80, stock: 10 });
  const soldOld = await item(c, { name: 'Sold Long Ago', sell_price: 150, buy_price: 60, stock: 3 });
  const raw = b.env.DB.raw; const DAY = 86400e3; const t = Date.now();
  raw.prepare('UPDATE products SET created_at=? WHERE id=?').run(t - 40 * DAY, old); // added 40 days ago, never sold
  raw.prepare('UPDATE products SET created_at=? WHERE id=?').run(t - 100 * DAY, soldOld);
  // sell soldOld 70 days ago: make a bill now, then backdate it
  const r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: soldOld, qty: 1 }], pay_mode: 'cash' } });
  assert.equal(r.status, 200, r.text);
  raw.prepare('UPDATE bills SET created_at=? WHERE id=?').run(t - 70 * DAY, r.json.id);
  let d = (await c.req('/api/app/deadstock?days=30')).json;
  assert.equal(d.count, 2, JSON.stringify(d.items.map((x) => x.name)));
  const o = d.items.find((x) => x.id === old); assert.equal(o.stuck, 800); assert.equal(o.last_sold_at, null); assert.ok(o.days_idle >= 40);
  const so = d.items.find((x) => x.id === soldOld); assert.ok(so.last_sold_at > 0); assert.ok(so.days_idle >= 70);
  assert.ok(!d.items.find((x) => x.id === fresh), 'fresh item is not dead');
  assert.equal(d.total_stuck, 800 + 2 * 60);
  d = (await c.req('/api/app/deadstock?days=60')).json;
  assert.equal(d.count, 1); assert.equal(d.items[0].id, soldOld);
  d = (await c.req('/api/app/deadstock?days=90')).json;
  assert.equal(d.count, 0);
  d = (await c.req('/api/app/deadstock?days=45')).json;
  assert.equal(d.days, 30, 'invalid window falls back to 30');
});

test('v1.21 app.js ships coins/coupons/staff/dead-stock screens; version reported', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v21-ui' });
  const js = (await b.client().req('/app.js')).text;
  for (const s of ['Customer coins', 'Use max', 'coins/balance', 'vCoupons', 'New coupon', 'vStaff', 'Present today', 'Mark paid', 'vDeadStock', 'Dead stock', 'Coins &amp; loyalty', 'Staff & salary', 'Coupons']) assert.ok(js.includes(s), 'app.js missing: ' + s);
  const me = (await c.req('/api/app/me')).json;
  assert.equal(me.version, '2.3.0');
  assert.equal(me.settings.coins_earn_per100, '5'); assert.equal(me.settings.coin_value, '0.5');
  const shop = (await b.client().req('/shop.js')).text;
  assert.ok(shop.includes('cpnapply')); assert.ok(shop.includes('/coupon'));
  // backup includes the new tables
  const bk = await c.req('/api/app/backup');
  for (const tb of ['coin_ledger', 'coupons', 'staff', 'attendance', 'salary_payments']) assert.ok(tb in bk.json.tables, 'backup missing ' + tb);
});
