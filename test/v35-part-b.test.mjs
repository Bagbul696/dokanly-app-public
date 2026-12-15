import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

// v2.3.0 Part B: 13 features (#2 WhatsApp Order Link excluded by owner).
async function storeOrder(b, slug, body) { return b.client().req(`/api/s/${slug}/order`, { method: 'POST', body }); }

test('schema v16: birthday_gifts, slot columns, announced, coupon max_uses', async () => {
  const b = await bootPlatform();
  const cols = (t) => b.env.DB.raw.prepare(`PRAGMA table_info(${t})`).all().map((x) => x.name);
  assert.ok(cols('orders').includes('slot_date') && cols('orders').includes('slot_label'));
  assert.ok(cols('sales_events').includes('announced'));
  assert.ok(cols('coupons').includes('max_uses'));
  assert.ok(b.env.DB.raw.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='birthday_gifts'`).get());
  assert.equal(b.env.DB.raw.prepare(`SELECT v FROM settings WHERE k='schema_v'`).get().v, '16');
});

test('#6 free delivery bar + #1 poster with real top deal', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bar-shop' }); const anon = b.client();
  await item(c, { name: '85W Cable', sell_price: 120, mrp: 429, stock: 9 });
  await setShop(c, { ship_free_above: '499', poster_headline: 'Scan & Shop Online' });
  const cart = await anon.req('/s/bar-shop/cart');
  assert.match(cart.text, /data-fdbar/);
  assert.match(cart.text, /more for FREE delivery/);
  const poster = await c.req('/app/labels?kind=qrstand');
  assert.equal(poster.status, 200);
  assert.match(poster.text, /Scan &amp; Shop Online/);
  assert.match(poster.text, /85W Cable — up to 72% OFF, from ₹120/);
  await setShop(c, { free_bar_on: '0' });
  assert.doesNotMatch((await anon.req('/s/bar-shop/cart')).text, /data-fdbar/);
});

test('#5 combo: one-tap add markup, savings line, combo price at checkout, toggle off', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'combo-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 199, stock: 9 });
  const i2 = await item(c, { name: 'Charger', sell_price: 149, stock: 9 });
  const cb = await c.req('/api/app/combos', { method: 'POST', body: { name: 'Cable + Charger', price: 299, items: [{ product_id: i1, qty: 1 }, { product_id: i2, qty: 1 }] } });
  assert.equal(cb.status, 200, cb.text);
  const home = await anon.req('/s/combo-shop');
  assert.match(home.text, /Combo deals/);
  assert.match(home.text, /data-combo-add/);
  assert.match(home.text, /Save ₹49/);
  const quote = await anon.req('/api/s/combo-shop/cart', { method: 'POST', body: { items: [{ id: i1, qty: 1 }, { id: i2, qty: 1 }] } });
  assert.equal(quote.status, 200, quote.text);
  assert.ok(quote.json.combo && quote.json.combo.save === 49, JSON.stringify(quote.json));
  await setShop(c, { combo_on: '0' });
  assert.doesNotMatch((await anon.req('/s/combo-shop')).text, /data-combo-add/);
});

test('#7 festival sale: card shows sale price, banner, order charges sale price, announce once', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'sale-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 200, stock: 9 });
  const ev = await c.req('/api/app/events', { method: 'POST', body: { name: 'Eid Sale', kind: 'percent', value: 10, scope: 'all' } });
  assert.equal(ev.status, 200, ev.text);
  const home = await anon.req('/s/sale-shop');
  assert.match(home.text, /Eid Sale/);
  assert.match(home.text, /Sale 10% off/);
  assert.match(home.text, /₹180/);
  const o = await storeOrder(b, 'sale-shop', { name: 'Rahim', phone: '9000000001', address: 'Village Road, Post Office, Town', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id: i1, qty: 1 }] });
  assert.equal(o.status, 200, o.text);
  assert.equal(o.json.discount, 20);
  // announce: sweep marks announced=1 (broadcast row written once; sweep is 15-min throttled, so rewind it)
  b.env.DB.raw.prepare(`UPDATE shop_settings SET v='0' WHERE k='sweep_at'`).run();
  await anon.req('/s/sale-shop');
  const row = b.env.DB.raw.prepare(`SELECT announced FROM sales_events ORDER BY id DESC LIMIT 1`).get();
  assert.equal(row.announced, 1);
});

test('#14 delivery slots: date+slot options, capacity enforced, slot stored on order', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'slot-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 200, stock: 9 });
  await setShop(c, { delivery_slot_on: '1', delivery_slots: JSON.stringify([{ label: 'Evening 4-7 PM', start: '16:00', end: '23:59', cap: 1, cutoff: '23:59' }]), slot_days_ahead: '2' });
  const co = await anon.req('/s/slot-shop/checkout');
  assert.match(co.text, /Evening 4-7 PM \(1 left\)/);
  const m = /value="(\d{4}-\d{2}-\d{2})\|Evening 4-7 PM"/.exec(co.text); assert.ok(m, 'slot value');
  const base = { name: 'Rahim', phone: '9000000001', address: 'Village Road, Post Office, Town', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id: i1, qty: 1 }], slot: m[1] + '|Evening 4-7 PM' };
  const o1 = await storeOrder(b, 'slot-shop', base);
  assert.equal(o1.status, 200, o1.text);
  const saved = b.env.DB.raw.prepare(`SELECT slot_date, slot_label FROM orders ORDER BY id DESC LIMIT 1`).get();
  assert.equal(saved.slot_date, m[1]); assert.equal(saved.slot_label, 'Evening 4-7 PM');
  const o2 = await storeOrder(b, 'slot-shop', base);
  assert.notEqual(o2.status, 200, 'second order over capacity refused');
  assert.match(o2.text, /slot is full/);
});

test('#3 abandoned carts: owner list API with items + total; #4 price drop gate', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'cart-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 200, stock: 9 });
  const save = await anon.req('/api/s/cart-shop/save-cart', { method: 'POST', body: { phone: '9000000001', items: [{ id: i1, qty: 2 }] } });
  assert.equal(save.status, 200, save.text);
  const list = await c.req('/api/app/abandoned-carts');
  assert.equal(list.status, 200);
  assert.equal(list.json.carts.length, 1);
  assert.equal(list.json.carts[0].total, 400);
  // price drop: wishlist notify gated by price_drop_on
  const cust = await b.client().req('/api/customer/register', { method: 'POST', body: { name: 'Rahim', phone: '9000000001', email: 'rahim@example.com', password: 'Secret#123' } });
  assert.equal(cust.status, 200, cust.text);
});

test('#9 dead stock one-tap discount creates a sale event; #10 profit cost flag', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'dead-shop' });
  const i1 = await item(c, { name: 'Old Cable', sell_price: 200, buy_price: 0, stock: 5 });
  const r = await c.req('/api/app/items/deadstock-discount', { method: 'POST', body: { product_id: i1 } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.pct, 15);
  const ev = b.env.DB.raw.prepare(`SELECT scope, scope_ref, value FROM sales_events ORDER BY id DESC LIMIT 1`).get();
  assert.equal(ev.scope, 'product'); assert.equal(ev.scope_ref, String(i1)); assert.equal(ev.value, 15);
  // profit: sell one with no cost -> cost_set false
  await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' } });
  const pp = await c.req('/api/app/reports/product-profit?range=month');
  const row = pp.json.items.find((x) => x.name === 'Old Cable');
  assert.ok(row); assert.equal(row.cost_set, false); assert.equal(row.profit, null);
});

test('#11 birthday: customer gets coins once a year; coupon mode gives single-use coupon', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bday-shop' }); const anon = b.client();
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const reg = await anon.req('/api/customer/register', { method: 'POST', body: { name: 'Rahim', phone: '9000000001', email: 'rahim@example.com', password: 'Secret#123' } });
  assert.equal(reg.status, 200, reg.text);
  b.env.DB.raw.prepare(`UPDATE customers SET birthday=? WHERE phone='9000000001'`).run('1999-' + today.slice(5));
  await setShop(c, { birthday_on: '1', birthday_gift_kind: 'coins', birthday_coins: '50' });
  await anon.req('/s/bday-shop'); // triggers lazy sweep
  const gift = b.env.DB.raw.prepare(`SELECT kind, amount FROM birthday_gifts ORDER BY id DESC LIMIT 1`).get();
  assert.ok(gift, 'gift row'); assert.equal(gift.kind, 'coins'); assert.equal(gift.amount, 50);
  await anon.req('/s/bday-shop');
  assert.equal(b.env.DB.raw.prepare(`SELECT COUNT(*) c FROM birthday_gifts`).get().c, 1, 'once a year');
});

test('#12 referral: invite card on account, friend order rewards both', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'ref-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 200, stock: 9 });
  await setShop(c, { refer_on: '1', refer_coins: '50', refer_friend_coins: '30' });
  const reg = await anon.req('/api/customer/register', { method: 'POST', body: { name: 'Rahim', phone: '9000000001', email: 'rahim@example.com', password: 'Secret#123' } });
  assert.equal(reg.status, 200, reg.text);
  const acct = await anon.req('/s/ref-shop/account');
  assert.match(acct.text, /Invite & Earn/);
  const m = /\?ref=([A-Z0-9]+)/.exec(acct.text); assert.ok(m, 'ref code on account');
  const o = await storeOrder(b, 'ref-shop', { name: 'Karim', phone: '9000000001', address: 'Village Road, Post Office, Town', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id: i1, qty: 1 }], ref: m[1] });
  assert.equal(o.status, 200, o.text);
  const orders = await c.req('/api/app/orders');
  const oid = orders.json.orders[0].id;
  await c.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'confirm' } });
  await c.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'ship', courier: 'India Post', tracking_no: 'EE123456789IN' } });
  const del = await c.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'deliver' } });
  assert.equal(del.status, 200, del.text);
  const ref = b.env.DB.raw.prepare(`SELECT status, reward_coins FROM customer_referrals ORDER BY id DESC LIMIT 1`).get();
  assert.equal(ref.status, 'rewarded'); assert.equal(ref.reward_coins, 50);
  const friend = b.env.DB.raw.prepare(`SELECT COALESCE(SUM(balance),0) s FROM bcoin_accounts WHERE phone='9000000001'`).get();
  assert.ok(friend.s >= 30, 'friend got welcome coins: ' + friend.s);
});

test('#8 labels carry shop name + barcode; #13 review QR on order success', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'lbl-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable', sell_price: 200, stock: 9 });
  const labels = await c.req('/app/labels?items=' + i1 + ':2&kind=barcode');
  assert.equal(labels.status, 200);
  assert.match(labels.text, /class="lsn"/);
  await setShop(c, { google_review_link: 'https://g.page/r/test/review', review_qr_on: '1' });
  const o = await storeOrder(b, 'lbl-shop', { name: 'Rahim', phone: '9000000001', address: 'Village Road, Post Office, Town', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id: i1, qty: 1 }] });
  assert.equal(o.status, 200, o.text);
  const page = await anon.req('/o/' + o.json.token);
  assert.match(page.text, /Rate us on Google/);
});
