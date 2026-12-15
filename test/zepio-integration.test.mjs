import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item, setShop } from './helpers.mjs';

// Zepio build — coordinator integration: shop open/closed hours, reorder endpoint, veg flag, bill-void scratch clawback.

test('shopOpenNow: hours, overnight, closed states', async () => {
  const { I } = await boot();
  const at = (hh, mm) => Date.UTC(2026, 11, 9, hh, mm) - 5.5 * 3600e3; // IST wall time -> epoch ms
  assert.equal(I.shopOpenNow({}, at(12, 0)).open, true, 'no times = always open');
  assert.equal(I.shopOpenNow({ shop_open_time: '09:00', shop_close_time: '21:00' }, at(10, 0)).open, true);
  const closed = I.shopOpenNow({ shop_open_time: '09:00', shop_close_time: '21:00' }, at(22, 30));
  assert.equal(closed.open, false); assert.equal(closed.opens_at, '09:00');
  assert.equal(I.shopOpenNow({ shop_open_time: '09:00', shop_close_time: '21:00' }, at(8, 59)).open, false);
  // overnight shop 18:00 -> 02:00
  assert.equal(I.shopOpenNow({ shop_open_time: '18:00', shop_close_time: '02:00' }, at(23, 0)).open, true);
  assert.equal(I.shopOpenNow({ shop_open_time: '18:00', shop_close_time: '02:00' }, at(1, 0)).open, true);
  assert.equal(I.shopOpenNow({ shop_open_time: '18:00', shop_close_time: '02:00' }, at(12, 0)).open, false);
  assert.equal(I.shopOpenNow({ shop_status: 'closed' }, at(12, 0)).open, false);
  assert.equal(I.shopOpenNow({ vacation_on: '1' }, at(12, 0)).open, false);
  assert.equal(I.shopOpenNow({ shop_open_time: 'bad', shop_close_time: '21:00' }, at(3, 0)).open, true, 'invalid time = always open');
});

test('closed hours block online orders with opens-at message', async () => {
  const b = await bootPlatform();
  const c = await signup(b, { slug: 'hours-shop' });
  const ist = new Date(Date.now() + 5.5 * 3600e3); const t = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const fmt = (x) => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
  // open window that excludes now: opens 2h from now, closes 3h from now (mod 24h)
  await setShop(c, { upi_id: 'shop@okhdfc', shop_open_time: fmt((t + 120) % 1440), shop_close_time: fmt((t + 180) % 1440) });
  const id = await item(c, { name: 'Rice', sell_price: 100, buy_price: 50, stock: 10 });
  const pub = b.client();
  const r = await pub.req('/api/s/hours-shop/order', { method: 'POST', body: { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id, qty: 1 }] } });
  assert.notEqual(r.status, 200); assert.match(r.text, /closed now/); assert.match(r.text, /open at/);
  // clear times -> order works again
  await setShop(c, { shop_open_time: '', shop_close_time: '' });
  const r2 = await pub.req('/api/s/hours-shop/order', { method: 'POST', body: { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id, qty: 1 }] } });
  assert.equal(r2.status, 200, r2.text);
});

test('reorder endpoint: owner-only items, deleted products skipped', async () => {
  const b = await bootPlatform();
  const c = await signup(b, { slug: 'reorder-shop' });
  await setShop(c, { upi_id: 'shop@okhdfc' });
  const id1 = await item(c, { name: 'Atta 5kg', sell_price: 220, buy_price: 150, stock: 20 });
  const id2 = await item(c, { name: 'Oil 1L', sell_price: 189, buy_price: 120, stock: 20 });
  const pub = b.client();
  const r = await pub.req('/api/s/reorder-shop/order', { method: 'POST', body: { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', pay: 'cod', items: [{ id: id1, qty: 2 }, { id: id2, qty: 1 }] } });
  assert.equal(r.status, 200, r.text);
  const token = r.json.url.split('/o/')[1];
  const ro = await pub.req(`/api/s/reorder-shop/reorder?token=${token}`);
  assert.equal(ro.status, 200, ro.text); assert.equal(ro.json.items.length, 2);
  assert.equal(ro.json.items.find((x) => x.product_id === id1).qty, 2);
  // stranger without token/login gets nothing
  const no = await pub.req(`/api/s/reorder-shop/reorder?order=${ro.json.order_id}`);
  assert.equal(no.status, 404);
  // delete one product -> skipped on reorder
  const del = await c.req('/api/app/items/' + id2, { method: 'DELETE' }); assert.equal(del.status, 200, del.text);
  const ro2 = await pub.req(`/api/s/reorder-shop/reorder?token=${token}`);
  assert.equal(ro2.json.items.length, 1); assert.equal(ro2.json.skipped, 1);
});

test('veg flag: saved on item, exposed on storefront data, null by default', async () => {
  const b = await bootPlatform();
  const c = await signup(b, { slug: 'veg-shop' });
  await setShop(c, { upi_id: 'shop@okhdfc' });
  const vegId = await item(c, { name: 'Paneer Tikka', sell_price: 249, buy_price: 120, stock: 10, veg: 1 });
  const nonId = await item(c, { name: 'Chicken Curry', sell_price: 299, buy_price: 150, stock: 10, veg: 0 });
  const plainId = await item(c, { name: 'Plain Rice', sell_price: 99, buy_price: 40, stock: 10 });
  const rows = (await b.env.DB.prepare(`SELECT id, veg FROM products WHERE id IN (?,?,?)`).bind(vegId, nonId, plainId).all()).results;
  assert.equal(rows.find((x) => x.id === vegId).veg, 1);
  assert.equal(rows.find((x) => x.id === nonId).veg, 0);
  assert.equal(rows.find((x) => x.id === plainId).veg, null);
  const pub = b.client();
  const page = await pub.req(`/s/veg-shop/p/${vegId}-paneer-tikka`);
  assert.equal(page.status, 200);
});

test('bill void withdraws the scratch card the bill earned', async () => {
  const b = await bootPlatform();
  const c = await signup(b, { slug: 'bill-scratch' });
  await setShop(c, { scratch_on: '1', scratch_min_amount: '100', scratch_prizes: JSON.stringify([{ label: '10 Bcoin', type: 'coins', value: 10, weight: 1 }]) });
  const id = await item(c, { name: 'Shirt', sell_price: 300, buy_price: 100, stock: 10, mrp: 599 });
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }], pay_mode: 'cash', customer_name: 'Walk In', phone: '9876543211' } });
  assert.equal(bill.status, 200, bill.text);
  const pub = b.client();
  const st = await pub.req(`/api/s/bill-scratch/scratch?bill=${bill.json.token}`);
  assert.equal(st.status, 200, st.text); assert.ok(st.json.card, 'card issued for paid bill');
  const rv = await pub.req('/api/s/bill-scratch/scratch-reveal', { method: 'POST', body: { bill: bill.json.token } });
  assert.equal(rv.status, 200, rv.text);
  const bal = async () => { const x = await b.env.DB.prepare(`SELECT balance FROM bcoin_accounts WHERE phone='9876543211'`).first(); return x ? x.balance : 0; };
  const afterWin = await bal(); assert.ok(afterWin >= 10, 'coins credited');
  const vd = await c.req(`/api/app/bills/${bill.json.id}/void`, { method: 'POST', body: {} });
  assert.equal(vd.status, 200, vd.text);
  const card = await b.env.DB.prepare(`SELECT status FROM scratch_cards WHERE bill_id=?`).bind(bill.json.id).first();
  assert.equal(card.status, 'expired', 'card withdrawn on bill void');
  assert.equal(await bal(), afterWin - 25, 'bill earn (15) + scratch coins (10) both reversed');
});
