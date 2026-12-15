import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';

// v2.0.2 (Bagbul 2026-12-07: "Online A Order Asle Kothai Option Asbe Order Home Upore Bosaw") —
// online orders prominent at the top of Home, live count + sound, NEW marks in the orders list.

const addr = { name: 'Sohel Rana', phone: '9800012345', address: 'House 12, Station Road, near Masjid', city: 'Berhampore', pin: '742101', state: 'West Bengal' };

test('home orders card: shipped at top with live poll, NEW pill and order sound wiring', async () => {
  const b = await bootPlatform();
  const js = (await b.client().req('/app.js')).text;
  assert.match(js, /ordCardHtml/);
  assert.match(js, /id="ordCard"/);
  assert.match(js, /Online orders/);
  assert.match(js, /orders to handle — tap to open|order.*to handle — tap to open/);
  assert.match(js, /Today/);
  // v2.0.4 saved design: orders card lives in the Online Store section of the compact Home
  const sc = js.indexOf('Online Store</h2>${orders}');
  assert.ok(sc > 0, 'orders card renders in the Online Store section');
  // 30s live poll while Home is open, guarded by route generation + visibility
  assert.match(js, /ordPoll = setInterval/);
  assert.match(js, /30000/);
  assert.match(js, /visibilityState !== 'visible'/);
  assert.match(js, /checkAlerts\(fresh\)/); // order sound + toast on new order
  assert.match(js, /beep\('order'\)/);
  // orders list NEW mark until accepted
  assert.match(js, /pill newp">NEW/);
  assert.match(js, /isnew/);
  const css = (await b.client().req('/app.css')).text;
  assert.match(css, /\.ordcard\{/);
  assert.match(css, /\.oc-badge\{/);
  assert.match(css, /\.pill\.newp\{/);
});

test('dashboard: pending_new counts placed orders, confirm moves it out of NEW but keeps pending', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v29-ord' });
  const id = await item(c, { name: 'Order Widget', stock: 5 });
  let d = (await c.req('/api/app/dashboard')).json;
  assert.equal(d.pending, 0); assert.equal(d.pending_new, 0);
  const cust = b.client();
  const r = await cust.req('/api/s/v29-ord/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id, qty: 1 }] } });
  assert.equal(r.status, 200, r.text);
  d = (await c.req('/api/app/dashboard')).json;
  assert.equal(d.pending, 1, 'one order to handle');
  assert.equal(d.pending_new, 1, 'one NEW order');
  assert.equal(d.today_orders, 1, 'today orders count for the card');
  assert.ok(d.today_orders_amount > 0, 'today orders amount for the card');
  const list = (await c.req('/api/app/orders?status=new')).json;
  assert.equal(list.orders.length, 1);
  assert.equal(list.orders[0].status, 'placed');
  const oid = list.orders[0].id;
  const conf = await c.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'confirm' } });
  assert.equal(conf.status, 200, conf.text);
  d = (await c.req('/api/app/dashboard')).json;
  assert.equal(d.pending_new, 0, 'accepted order is no longer NEW');
  assert.equal(d.pending, 1, 'confirmed order still counts as to-handle');
  const ship = await c.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'ship', courier: 'India Post', tracking_no: 'EE123456789IN' } });
  assert.equal(ship.status, 200, ship.text);
  d = (await c.req('/api/app/dashboard')).json;
  assert.equal(d.pending, 0, 'shipped order leaves the to-handle count');
});
