import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { boot, bootPlatform, signup, item } from './helpers.mjs';
const KEY = fs.readFileSync(process.env.BACKUP_KEY_FILE || 'state/backup-key.txt', 'utf8').trim();
const stockOf = async (c, id) => (await c.req('/api/app/items/' + id)).json.item.stock;
const bal = async (c, pid) => (await c.req('/api/app/parties/' + pid)).json.balance;

test('recycle bin: deleting a bill returns stock and due, restore takes them out again; never a hard delete', async () => {
  const b = await bootPlatform(); const c = b.owner;
  const a = await item(c, { stock: 10 }), z = await item(c, { name: 'Charger 18W', sell_price: 399, mrp: 699, stock: 4 });
  const r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: a, qty: 3 }, { product_id: z, qty: 2 }], pay_mode: 'due', paid: 100, customer_name: 'Rakib' } });
  assert.equal(r.status, 200); const id = r.json.id; assert.equal(r.json.total, 3 * 149 + 2 * 399);
  assert.equal(await stockOf(c, a), 7); assert.equal(await stockOf(c, z), 2);
  const pid = b.env.DB.raw.prepare('SELECT party_id FROM bills WHERE id=?').get(id).party_id; assert.equal(await bal(c, pid), r.json.total - 100);
  const rep0 = (await c.req('/api/app/reports?range=all')).json.report.counter.sales; assert.equal(rep0, r.json.total);
  // delete → stock back, due reversed, hidden from list/report, visible in bin, row still in DB
  assert.equal((await c.req('/api/app/bills/' + id, { method: 'DELETE' })).status, 200);
  assert.equal(await stockOf(c, a), 10); assert.equal(await stockOf(c, z), 4); assert.equal(await bal(c, pid), 0);
  assert.equal((await c.req('/api/app/bills')).json.bills.length, 0);
  assert.equal((await c.req('/api/app/reports?range=all')).json.report.counter.sales, 0);
  assert.equal((await c.req('/api/app/dashboard')).json.recent.length, 0);
  const bin = (await c.req('/api/app/bin')).json; assert.equal(bin.bills.length, 1); assert.equal(bin.bills[0].id, id);
  assert.ok(b.env.DB.raw.prepare('SELECT deleted_at FROM bills WHERE id=?').get(id).deleted_at > 0);
  assert.equal(b.env.DB.raw.prepare('SELECT COUNT(*) n FROM bill_items WHERE bill_id=?').get(id).n, 2);
  assert.equal((await c.req('/api/app/bills/' + id, { method: 'DELETE' })).status, 400); // twice: no double stock
  assert.equal(await stockOf(c, a), 10);
  // restore → stock out again, due back, list/report back
  assert.equal((await c.req('/api/app/bills/' + id + '/restore', { method: 'POST' })).status, 200);
  assert.equal(await stockOf(c, a), 7); assert.equal(await stockOf(c, z), 2); assert.equal(await bal(c, pid), r.json.total - 100);
  assert.equal((await c.req('/api/app/reports?range=all')).json.report.counter.sales, r.json.total);
  assert.equal((await c.req('/api/app/bills/' + id + '/restore', { method: 'POST' })).status, 404);
  // restore refused when the shelf no longer has the stock; nothing changes
  await c.req('/api/app/bills/' + id, { method: 'DELETE' });
  await c.req('/api/app/items/' + z, { method: 'PUT', body: { name: 'Charger 18W', category: 'cables', sell_price: 399, mrp: 699, buy_price: 0, stock: 1, low_stock: 3 } });
  const rr = await c.req('/api/app/bills/' + id + '/restore', { method: 'POST' }); assert.equal(rr.status, 400); assert.match(rr.json.error, /Not enough stock/);
  assert.equal(await stockOf(c, a), 10); assert.equal(await stockOf(c, z), 1); assert.equal((await c.req('/api/app/bin')).json.bills.length, 1);
  // a cancelled bill: delete/restore does not touch stock
  const r2 = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: a, qty: 2 }] } }); await c.req('/api/app/bills/' + r2.json.id + '/void', { method: 'POST' });
  assert.equal(await stockOf(c, a), 10);
  await c.req('/api/app/bills/' + r2.json.id, { method: 'DELETE' }); assert.equal(await stockOf(c, a), 10);
  await c.req('/api/app/bills/' + r2.json.id + '/restore', { method: 'POST' }); assert.equal(await stockOf(c, a), 10);
  // ledger history kept (reversals, not deletes)
  assert.ok(b.env.DB.raw.prepare(`SELECT COUNT(*) n FROM ledger WHERE ref=?`).get('bill:' + id).n >= 3);
  // no DELETE route erases a bill row anywhere in the source
  const src = fs.readFileSync(new URL('../site/_worker.js', import.meta.url), 'utf8');
  assert.equal((src.match(/DELETE FROM (bills|orders|products|ledger|stock_moves)\b/g) || []).length, 2, 'only the never-finished pending bill cleanup + owner deleting a manual khata entry (audit-logged; bill/order-linked ledger rows refuse) (order/bill line items may be replaced on edit)');
});

test('recycle bin: item delete/restore keeps barcode and stock; other shops cannot restore it', async () => {
  const b = await bootPlatform(); const c = b.owner; const id = await item(c, { barcode: '8901234567890', stock: 5 });
  assert.equal((await c.req('/api/app/items/' + id, { method: 'DELETE' })).status, 200);
  assert.equal((await c.req('/api/app/items')).json.items.length, 0);
  const bin = (await c.req('/api/app/bin')).json; assert.equal(bin.items.length, 1); assert.equal(bin.items[0].barcode, '8901234567890');
  const other = await signup(b); assert.equal((await other.req('/api/app/items/' + id + '/restore', { method: 'POST' })).status, 404);
  assert.equal((await other.req('/api/app/bin')).json.items.length, 0);
  assert.equal((await c.req('/api/app/items/' + id + '/restore', { method: 'POST' })).status, 200);
  const it = (await c.req('/api/app/items/' + id)).json.item; assert.equal(it.barcode, '8901234567890'); assert.equal(it.stock, 5);
  // barcode taken meanwhile → restored with a new in-store code
  await c.req('/api/app/items/' + id, { method: 'DELETE' }); await item(c, { name: 'New', barcode: '8901234567890' });
  const rr = await c.req('/api/app/items/' + id + '/restore', { method: 'POST' }); assert.equal(rr.status, 200); assert.equal(rr.json.barcode_changed, true);
});

test('activity log: bill create/cancel/delete/restore, price + stock edits, stock-in, settings; filter by type; per shop', async () => {
  const b = await bootPlatform(); const c = b.owner; const id = await item(c, { stock: 10 });
  await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Type-C Cable 1m', category: 'cables', buy_price: 60, sell_price: 159, mrp: 299, stock: 12, low_stock: 3 } });
  await c.req('/api/app/stock-in', { method: 'POST', body: { product_id: id, qty: 5, buy_price: 55, supplier_name: 'Kolkata Traders' } });
  const r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 1 }] } });
  await c.req('/api/app/bills/' + r.json.id, { method: 'DELETE' }); await c.req('/api/app/bills/' + r.json.id + '/restore', { method: 'POST' });
  await c.req('/api/app/bills/' + r.json.id + '/void', { method: 'POST' });
  await c.req('/api/app/settings', { method: 'PUT', body: { upi_id: 'shop@ybl', cod_on: '0' } });
  await c.req('/api/app/settings', { method: 'PUT', body: { upi_id: 'shop@ybl' } }); // no change → no entry
  const all = (await c.req('/api/app/activity')).json.rows; const acts = all.map((x) => x.type + ':' + x.action);
  for (const want of ['item:create', 'item:edit-stock', 'stock:in', 'bill:create', 'bill:delete', 'bill:restore', 'bill:cancel', 'settings:change']) assert.ok(acts.includes(want), want + ' missing in ' + acts);
  assert.equal(acts.filter((x) => x === 'settings:change').length, 1);
  const edit = all.find((x) => x.action === 'edit-stock'); assert.match(edit.summary, /Sell price ₹149 → ₹159/); assert.match(edit.summary, /Stock 10 → 12/);
  assert.ok(all.every((x) => x.user_name && x.at > 0));
  assert.match(all.find((x) => x.type === 'settings').summary, /UPI ID, Cash on Delivery/);
  const bills = (await c.req('/api/app/activity?type=bill')).json.rows; assert.equal(bills.length, 4); assert.ok(bills.every((x) => x.type === 'bill'));
  const other = await signup(b); assert.equal((await other.req('/api/app/activity')).json.rows.length, 0);
  assert.equal((await b.client().req('/api/app/activity')).status, 401);
});

test('shop backup: only the logged-in shop, no password hash or sessions', async () => {
  const b = await bootPlatform(); const c = b.owner; const mine = await item(c, { name: 'Mine Cable' });
  const other = await signup(b); await item(other, { name: 'Other Shop Secret Item' });
  await other.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: (await other.req('/api/app/items')).json.items[0].id, qty: 1 }] } });
  const r = await c.req('/api/app/backup'); assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /attachment; filename="dokanly-bpay-store-\d{4}-\d{2}-\d{2}\.json"/);
  const j = r.json; assert.equal(j.kind, 'shop-backup'); assert.equal(j.tables.products.length, 1); assert.equal(j.tables.products[0].id, mine);
  assert.ok(!r.text.includes('Other Shop Secret Item')); assert.equal(j.tables.bills.length, 0);
  for (const tb of Object.values(j.tables)) for (const row of tb) if ('shop_id' in row) assert.equal(row.shop_id, j.shop.id);
  assert.ok(!/pw_hash|"salt"|id_hash/.test(r.text)); assert.ok(!('sessions' in j.tables));
  assert.equal((await b.client().req('/api/app/backup')).status, 401);
  const ob = (await other.req('/api/app/backup')).json; assert.ok(!JSON.stringify(ob).includes('Mine Cable'));
});

test('platform backup endpoint: 401 without the right key, full JSON with it (no secrets); assetlinks.json', async () => {
  const b = await bootPlatform(); const c = b.owner; await item(c); const anon = b.client();
  assert.equal((await anon.req('/api/backup-export')).status, 401);
  assert.equal((await anon.req('/api/backup-export', { headers: { authorization: 'Bearer wrong-key-wrong-key-wrong' } })).status, 401);
  assert.equal((await anon.req('/api/backup-export', { headers: { authorization: KEY } })).status, 401);
  assert.equal((await anon.req('/api/backup-export?key=' + encodeURIComponent(KEY))).status, 401);
  const r = await anon.req('/api/backup-export', { headers: { authorization: 'Bearer ' + KEY } }); assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /filename="bagbulshops-backup-\d{4}-\d{2}-\d{2}\.json"/);
  const j = r.json; for (const t of ['shops', 'users', 'products', 'bills', 'audit']) assert.ok(Array.isArray(j.tables[t]), t);
  assert.ok(!('sessions' in j.tables) && !('rate' in j.tables)); assert.ok(!/pw_hash|"salt"|"iter"|id_hash/.test(r.text)); assert.ok(!r.text.includes(KEY));
  assert.equal(j.tables.users.length, 1);
  // the key opens nothing else
  assert.equal((await anon.req('/api/app/items', { headers: { authorization: 'Bearer ' + KEY } })).status, 401);
  assert.equal((await anon.req('/api/owner/stats', { headers: { authorization: 'Bearer ' + KEY } })).status, 404);
  const al = await anon.req('/.well-known/assetlinks.json'); assert.equal(al.status, 200); assert.match(al.headers.get('content-type'), /application\/json/); assert.deepEqual(al.json, JSON.parse(fs.readFileSync(new URL('../config/assetlinks.json', import.meta.url), 'utf8'))); // default = the build's config/assetlinks.json
  assert.equal((await c.req('/api/owner/assetlinks', { method: 'POST', body: { json: '{"x":1}' } })).status, 400);
  const val = '[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"com.bagbulshops.app","sha256_cert_fingerprints":["AA:BB"]}}]';
  assert.equal((await c.req('/api/owner/assetlinks', { method: 'POST', body: { json: val } })).status, 200);
  assert.equal((await anon.req('/.well-known/assetlinks.json')).json[0].target.package_name, 'com.bagbulshops.app');
});

test('migration v2 is additive and survives a half-finished earlier run', async () => {
  const b = await boot(); const c = b.client(); assert.equal((await c.req('/login')).status, 200);
  const cols = b.env.DB.raw.prepare(`PRAGMA table_info(bills)`).all().map((x) => x.name); assert.ok(cols.includes('deleted_at'));
  // simulate: schema back at v1 with columns already added → ensure must not fail
  b.env.DB.raw.prepare(`UPDATE settings SET v='1' WHERE k='schema_v'`).run(); b.I.reset();
  assert.equal((await c.req('/login')).status, 200);
  assert.equal(b.env.DB.raw.prepare(`SELECT v FROM settings WHERE k='schema_v'`).get().v, '16'); // every step finished (v2..v12: owner email + Google login)
  assert.equal(b.env.DB.raw.prepare(`SELECT COUNT(*) n FROM ads`).get().n, 2); // seed ads are not duplicated by a re-run
});
