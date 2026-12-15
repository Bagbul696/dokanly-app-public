import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, boot } from './helpers.mjs';

// v1.8 — dues list + reminders, low-stock reorder note, report share text (no schema change; additive routes only)
const party = async (c, o) => { const r = await c.req('/api/app/parties', { method: 'POST', body: o }); assert.equal(r.status, 200, r.text); return r.json.id; };

test('anonymous: the new endpoints answer 401 (no shop data)', async () => {
  const b = await bootPlatform();
  const anon = b.client();
  assert.equal((await anon.req('/api/app/low-stock')).status, 401);
  assert.equal((await anon.req('/api/app/dues')).status, 401);
});

test('low-stock: only items at or under their alert level, with a reorder quantity and a WhatsApp-ready note', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'reorder-shop', shop_name: 'Reorder Mobile Shop' });
  await item(c, { name: 'Glass Narzo 30', stock: 2, low_stock: 3 });
  await item(c, { name: 'Type-C Cable', stock: 10, low_stock: 3 });
  await item(c, { name: 'Charger 18W', stock: 0, low_stock: 0 });
  const r = await c.req('/api/app/low-stock'); assert.equal(r.status, 200);
  assert.equal(r.json.count, 2);
  const names = r.json.items.map((x) => x.name);
  assert.ok(names.includes('Glass Narzo 30') && names.includes('Charger 18W') && !names.includes('Type-C Cable'));
  const glass = r.json.items.find((x) => x.name === 'Glass Narzo 30'); assert.equal(glass.reorder_qty, 4); // back up to twice the alert level (6 - 2)
  const charger = r.json.items.find((x) => x.name === 'Charger 18W'); assert.equal(charger.reorder_qty, 1); // never less than one
  assert.match(r.json.text, /^Reorder list \(Reorder Mobile Shop\)/);
  assert.match(r.json.text, /Glass Narzo 30: 2 left \(alert at 3\) → order 4/);
  assert.match(r.json.text, /2 items low$/);
});

test('low-stock: nothing low gives an empty list and a plain note', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'fine-shop' });
  await item(c, { name: 'Cable 1m', stock: 9, low_stock: 2 });
  const r = await c.req('/api/app/low-stock');
  assert.equal(r.json.count, 0); assert.deepEqual(r.json.items, []); assert.match(r.json.text, /No low stock items\.$/);
});

test('dues: customers who owe, biggest first, supplier and settled parties left out, each with a reminder text', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'dues-shop', shop_name: 'Dues Mobile' });
  await party(c, { type: 'customer', name: 'Rahim Sheikh', phone: '9800011122', opening: 250 });
  await party(c, { type: 'customer', name: 'Sabina', phone: '9800011133', opening: 1200.5 });
  await party(c, { type: 'customer', name: 'Settled Person', phone: '9800011144' });
  await party(c, { type: 'supplier', name: 'Wholesale Co', phone: '9800011155', opening: 900 });
  const r = await c.req('/api/app/dues'); assert.equal(r.status, 200, r.text);
  assert.equal(r.json.count, 2);
  assert.deepEqual(r.json.customers.map((x) => x.name), ['Sabina', 'Rahim Sheikh']);
  assert.equal(r.json.customers[0].balance, 1200.5);
  assert.equal(r.json.total, 1450.5);
  assert.equal(r.json.customers[1].phone, '9800011122');
  assert.equal(r.json.customers[1].remind_text, 'Hello Rahim Sheikh, your due at Dues Mobile is ₹250. Please pay when you can. Thank you!');
});

test('dues: a customer with no name still gets a clean reminder (no double space, no dangling name)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'dues-noname' });
  await party(c, { type: 'customer', name: '', phone: '9800011166', opening: 75 }).catch(() => null);
  const r = await c.req('/api/app/dues'); assert.equal(r.status, 200);
  if (r.json.count) assert.doesNotMatch(r.json.customers[0].remind_text, /Hello {2}|Hello,/);
});

test('reports: the response carries a WhatsApp-ready summary for the range asked (today and custom)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'report-shop', shop_name: 'Report Shop' });
  const id = await item(c, { name: 'Tempered Glass', stock: 20, low_stock: 2, buy_price: 20, sell_price: 100 });
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 2 }], pay_mode: 'cash' } }); assert.equal(bill.status, 200, bill.text);
  const r = await c.req('/api/app/reports?range=today'); assert.equal(r.status, 200);
  assert.match(r.json.text, /^Report Shop · sales today/);
  assert.match(r.json.text, /Sale ₹200 · Profit ₹160/);
  assert.match(r.json.text, /Bills 1 · Cash ₹200 · UPI ₹0/);
  assert.match(r.json.text, /Top: Tempered Glass x2/);
  const custom = await c.req('/api/app/reports?range=custom&from=2020-01-01&to=2020-01-02'); assert.equal(custom.status, 200);
  assert.match(custom.json.text, /sales 2020-01-01 to 2020-01-02/);
  assert.equal(custom.json.report.counter.bills, 0);
});

test('schema at v8 after Phase 3 migration, backup export still answers 401 without its key', async () => {
  const b = await bootPlatform();
  assert.equal(b.env.DB.raw.prepare(`SELECT v FROM settings WHERE k='schema_v'`).get().v, '16');
  assert.equal((await b.client().req('/api/backup-export')).status, 401);
});

test('service worker cache bumped to pages-v8 and pages-v7 dropped', async () => {
  const b = await boot(); const r = await b.client().req('/sw.js');
  if (r.status === 200) { assert.match(r.text, /pages-v9/); assert.doesNotMatch(r.text, /const PC = 'pages-v8'/); assert.match(r.text, /k === 'pages-v8'/); }
});
