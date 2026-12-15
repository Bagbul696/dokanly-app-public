import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';
const addr = { name: 'Sohel Rana', phone: '9800012345', address: 'House 12, Station Road, near Masjid', city: 'Berhampore', pin: '742101', state: 'West Bengal' };

test('online order (COD): stock moves only on confirm, ship needs courier, deliver marks paid, cancel restores', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 40, ship_free_above: 499, cod_fee: 20, cod_on: '1', whatsapp: '9000000001' });
  const i1 = await item(o, { stock: 4 }); const cust = b.client();
  assert.equal((await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 5 }] } })).status, 409);
  assert.equal((await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pin: '12345', pay: 'cod', items: [{ id: i1, qty: 1 }] } })).status, 400);
  assert.equal((await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, state: 'Atlantis', pay: 'cod', items: [{ id: i1, qty: 1 }] } })).status, 400);
  const r = await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 2 }] } });
  assert.equal(r.status, 200); assert.equal(r.json.no, 'BP1001'); assert.equal(r.json.total, 149 * 2 + 40 + 20);
  const pg = await cust.req(r.json.url); assert.equal(pg.status, 200); assert.match(pg.text, /BP1001/); assert.match(pg.text, /wa\.me\/919000000001\?text=New%20order%20BP1001/);
  const st = async () => (await o.req('/api/app/items/' + i1)).json.item.stock;
  assert.equal(await st(), 4);
  const id = (await o.req('/api/app/orders?status=new')).json.orders[0].id;
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'ship', courier: 'DTDC' } })).status, 400);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'confirm' } })).status, 200); assert.equal(await st(), 2);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'confirm' } })).status, 400); assert.equal(await st(), 2);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'ship' } })).status, 400);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'ship', courier: 'India Post', tracking_no: 'EE123456789IN' } })).status, 200);
  const tr = await cust.req('/s/bpay-store/track?no=BP1001&phone=9800012345'); assert.match(tr.text, /India Post/); assert.match(tr.text, /EE123456789IN/);
  assert.match((await cust.req('/s/bpay-store/track?no=BP1001&phone=9800099999')).text, /No order found/);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'deliver' } })).status, 200);
  const ord = (await o.req('/api/app/orders')).json.orders[0]; assert.equal(ord.status, 'delivered'); assert.equal(ord.pay_status, 'paid');
  const rep = (await o.req('/api/app/reports?range=today')).json.report; assert.equal(rep.online.sales, 298); assert.equal(rep.online.profit, 298 - 120);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'cancel', note: 'returned' } })).status, 200); assert.equal(await st(), 4);
  assert.equal((await o.req('/api/app/reports?range=today')).json.report.online.sales, 0);
});
test('online order (UPI): 12-digit UTR → pending verification → approve confirms and reduces stock; UTR reuse blocked; reject lets customer retry', async () => {
  const b = await bootPlatform(); const o = b.owner; const cust = b.client(); const i1 = await item(o, { stock: 3 });
  assert.equal((await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'upi', items: [{ id: i1, qty: 1 }] } })).status, 400); // no UPI ID yet
  await setShop(o, { upi_id: '9000000001@ybl', upi_name: 'Demo Shopkeeper', cod_on: '0' });
  assert.equal((await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 1 }] } })).status, 400); // COD off
  const r = await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'upi', items: [{ id: i1, qty: 1 }] } }); assert.equal(r.status, 200);
  const pg = await cust.req(r.json.url); assert.match(pg.text, /upi:\/\/pay\?pa=9000000001%40ybl&amp;pn=Demo%20Shopkeeper&amp;am=149\.00/); assert.match(pg.text, /<svg/);
  const token = r.json.token;
  for (const bad of ['12345', '1234567890123', 'abcdefghijkl']) assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token, utr: bad } })).status, 400);
  assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token, utr: '4123 4567 8901' } })).status, 200);
  assert.match((await cust.req(r.json.url)).text, /Payment pending verification/);
  assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token, utr: '412345678902' } })).status, 409); // already submitted
  const r2 = await cust.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'upi', items: [{ id: i1, qty: 1 }] } });
  assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token: r2.json.token, utr: '412345678901' } })).status, 409); // same UTR
  const [o2, o1] = (await o.req('/api/app/orders')).json.orders;
  assert.equal(o1.pay_status, 'pending'); assert.equal(o1.utr, '412345678901');
  assert.equal((await o.req('/api/app/orders/' + o2.id, { method: 'POST', body: { action: 'confirm' } })).status, 400); // UPI not approved yet
  assert.equal((await o.req('/api/app/orders/' + o1.id, { method: 'POST', body: { action: 'approve' } })).status, 200);
  assert.equal((await o.req('/api/app/items/' + i1)).json.item.stock, 2);
  const a = (await o.req('/api/app/orders')).json.orders.find((x) => x.id === o1.id); assert.equal(a.status, 'confirmed'); assert.equal(a.pay_status, 'paid');
  assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token: r2.json.token, utr: '412345678909' } })).status, 200);
  assert.equal((await o.req('/api/app/orders/' + o2.id, { method: 'POST', body: { action: 'reject' } })).status, 200);
  assert.match((await cust.req('/o/' + r2.json.token)).text, /could not find your payment/);
  assert.equal((await cust.req('/api/order/utr', { method: 'POST', body: { token: r2.json.token, utr: '412345678910' } })).status, 200);
});
test('public store never shows buy price; CSP + security headers on pages', async () => {
  const b = await bootPlatform(); const o = b.owner; const i1 = await item(o, { buy_price: 61.37, sell_price: 149 }); const c = b.client();
  const cart = await c.req('/api/s/bpay-store/cart?ids=' + i1); assert.equal(cart.json.items[0].price, 149); assert.ok(!('buy_price' in cart.json.items[0])); assert.ok(!cart.text.includes('61.37'));
  for (const p of ['/s/bpay-store', '/s/bpay-store/p/' + i1, '/s/bpay-store/c/cables', '/s/bpay-store/search?q=cable']) { const r = await c.req(p); assert.equal(r.status, 200, p); assert.ok(!r.text.includes('61.37'), p); assert.match(r.headers.get('content-security-policy'), /script-src 'self'/); }
  for (const p of ['/', '/login', '/signup', '/s/bpay-store/cart', '/s/bpay-store/checkout', '/s/bpay-store/track']) assert.equal((await c.req(p)).status, 200, p);
  assert.equal((await c.req('/s/nope-shop')).status, 404); assert.equal((await c.req('/admin')).status, 404);
  const pg = await c.req('/s/bpay-store'); assert.equal(pg.headers.get('x-frame-options'), 'DENY'); assert.match(pg.headers.get('permissions-policy'), /camera=\(self\)/);
});
test('platform owner panel: counts, block / unblock a shop', async () => {
  const b = await bootPlatform(); const A = await signup(b, { slug: 'kirana-one', shop_name: 'Kirana One', mobile: '9811111111' }); await item(A);
  const st = await b.owner.req('/api/owner/stats'); assert.equal(st.status, 200); assert.equal(st.json.total, 2); assert.equal(st.json.today, 2); assert.equal(st.json.perDay.length, 30);
  const row = st.json.shops.find((s) => s.slug === 'kirana-one'); assert.equal(row.items, 1); assert.equal(row.mobile, '9811111111'); assert.ok(!('pw_hash' in row));
  assert.equal((await b.owner.req('/api/owner/shops/' + row.id + '/block', { method: 'POST', body: { blocked: true } })).status, 200);
  assert.equal((await A.req('/api/app/items')).status, 401); // logged out
  const again = b.client(); assert.equal((await again.req('/api/login', { method: 'POST', body: { mobile: '9811111111', password: 'Secret#123' } })).status, 403);
  assert.equal((await again.req('/s/kirana-one')).status, 404);
  assert.equal((await b.owner.req('/api/owner/shops/' + row.id + '/block', { method: 'POST', body: { blocked: false } })).status, 200);
  assert.equal((await again.req('/api/login', { method: 'POST', body: { mobile: '9811111111', password: 'Secret#123' } })).status, 200);
  assert.equal((await b.owner.req('/api/owner/signup', { method: 'POST', body: { open: false } })).status, 200);
  assert.equal((await b.client().req('/api/signup', { method: 'POST', body: { shop_name: 'x' } })).status, 403);
  assert.equal((await A.req('/api/owner/stats')).status, 404);
});
test('Excel import: preview errors, upsert by barcode / name, auto barcode, labels page', async () => {
  const b = await bootPlatform(); const o = b.owner;
  const rows = [{ Name: 'Boat Earbuds', Category: 'Earphones', 'Buy Price': 650, 'Sell Price': 999, MRP: 1999, Stock: 5, Barcode: '4006381333931' }, { Name: 'Mi Charger 20W', Category: 'Chargers', 'Sell Price': 399, Stock: 3 }, { Name: '', Category: 'Rockets', 'Sell Price': 'x' }];
  const dry = await o.req('/api/app/items/import', { method: 'POST', body: { rows, dry: true } }); assert.equal(dry.json.rows.filter((r) => r.ok).length, 2); assert.equal(dry.json.rows[2].ok, false);
  assert.equal((await o.req('/api/app/items')).json.items.length, 0);
  const real = await o.req('/api/app/items/import', { method: 'POST', body: { rows } }); assert.equal(real.json.created, 2); assert.equal(real.json.errors, 1);
  const again = await o.req('/api/app/items/import', { method: 'POST', body: { rows: [{ Name: 'Boat Earbuds TWS', Category: 'Earphones', 'Sell Price': 949, MRP: 1999, Stock: 8, Barcode: '4006381333931' }, { Name: 'mi charger 20w', Category: 'Chargers', 'Sell Price': 379 }] } });
  assert.equal(again.json.updated, 2); assert.equal(again.json.created, 0);
  const items = (await o.req('/api/app/items')).json.items; assert.equal(items.length, 2);
  const boat = items.find((x) => x.barcode === '4006381333931'); assert.equal(boat.sell_price, 949); assert.equal(boat.stock, 8); assert.equal(boat.name, 'Boat Earbuds TWS');
  const mi = items.find((x) => /mi charger/i.test(x.name)); assert.equal(mi.sell_price, 379); assert.equal(mi.stock, 3); assert.ok(mi.barcode.startsWith('20'));
  assert.equal((await o.req('/api/app/items/code?c=' + mi.barcode)).json.item.id, mi.id);
  const lb = await o.req(`/app/labels?items=${mi.id}:3,${boat.id}:1&size=a4`); assert.equal(lb.status, 200); assert.equal((lb.text.match(/class="lbl"/g) || []).length, 4);
  assert.equal((await o.req('/api/app/items', { method: 'POST', body: { name: 'Dup', sell_price: 10, barcode: mi.barcode } })).status, 400);
});
