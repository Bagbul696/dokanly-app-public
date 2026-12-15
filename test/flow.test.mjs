import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item, setShop, acct, SETUP_CODE } from './helpers.mjs';

test('setup: needs the code, works once, then /setup is 404', async () => {
  const b = await boot(); const c = b.client();
  assert.equal((await c.req('/setup')).status, 200);
  assert.equal((await c.req('/api/setup', { method: 'POST', body: { ...acct(), code: 'wrong' } })).status, 403);
  assert.equal((await c.req('/api/setup', { method: 'POST', body: { ...acct({ slug: 'main-shop' }), code: SETUP_CODE } })).status, 200);
  assert.equal((await c.req('/setup')).status, 404);
  assert.equal((await b.client().req('/api/setup', { method: 'POST', body: { ...acct(), code: SETUP_CODE } })).status, 404);
  assert.equal((await c.req('/owner')).status, 200);
});
test('auth: app API 401 without login, wrong password 401, rate limit 429, password is hashed', async () => {
  const b = await bootPlatform(); const anon = b.client();
  assert.equal((await anon.req('/api/app/items')).status, 401); assert.equal((await anon.req('/api/app/dashboard')).status, 401);
  assert.equal((await anon.req('/api/owner/stats')).status, 404); assert.equal((await anon.req('/owner')).status, 404);
  const r = await anon.req('/app', { raw: true }); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/login');
  const x = b.client();
  for (let i = 0; i < 8; i++) assert.equal((await x.req('/api/login', { method: 'POST', body: { mobile: '9734000001', password: 'nope' + i } })).status, 401);
  assert.equal((await x.req('/api/login', { method: 'POST', body: { mobile: '9734000001', password: 'Secret#123' } })).status, 429);
  const y = b.client(); assert.equal((await y.req('/api/login', { method: 'POST', body: { mobile: '9999999999', password: 'Secret#123' } })).status, 401);
  const row = b.env.DB.raw.prepare('SELECT pw_hash, salt FROM users WHERE mobile=?').get('9734000001');
  assert.match(row.pw_hash, /^[0-9a-f]{64}$/); assert.ok(!JSON.stringify(row).includes('Secret#123'));
  assert.equal((await anon.req('/api/login', { method: 'POST', body: { mobile: '9734000001', password: 'Secret#123' }, headers: { origin: 'https://evil.example' } })).status, 403);
});
test('sign-up: creates a shop; unique mobile and store link; phone format', async () => {
  const b = await bootPlatform(); const c = b.client();
  assert.equal((await c.req('/api/signup', { method: 'POST', body: acct({ mobile: '12345' }) })).status, 400);
  assert.equal((await c.req('/api/signup', { method: 'POST', body: acct({ slug: 'Bad Slug!' }) })).status, 400);
  assert.equal((await c.req('/api/signup', { method: 'POST', body: acct({ mobile: '9734000001' }) })).status, 409);
  assert.equal((await c.req('/api/signup', { method: 'POST', body: acct({ slug: 'bpay-store' }) })).status, 409);
  const ok = await c.req('/api/signup', { method: 'POST', body: acct({ slug: 'rahul-mobile', shop_name: 'Rahul Mobile' }) }); assert.equal(ok.status, 200);
  const me = await c.req('/api/app/me'); assert.equal(me.json.shop.slug, 'rahul-mobile'); assert.equal(me.json.user.is_platform, false); assert.ok(me.json.cats.length >= 8);
  assert.equal((await c.req('/s/rahul-mobile')).status, 200);
  assert.equal((await c.req('/owner')).status, 404); assert.equal((await c.req('/api/owner/stats')).status, 404);
});
test('isolation: one shop can never see or change another shop\'s data', async () => {
  const b = await bootPlatform(); const A = await signup(b, { slug: 'shop-a' }); const B = await signup(b, { slug: 'shop-b' });
  const ia = await item(A, { name: 'A Charger', barcode: '4006381333931' });
  const bill = await A.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'due', customer_name: 'Ramesh' } }); assert.equal(bill.status, 200);
  assert.equal((await B.req('/api/app/items')).json.items.length, 0);
  assert.equal((await B.req('/api/app/items/' + ia)).status, 404);
  assert.equal((await B.req('/api/app/items/' + ia, { method: 'PUT', body: { name: 'hacked', sell_price: 1 } })).status, 404);
  assert.equal((await B.req('/api/app/items/' + ia, { method: 'DELETE' })).status, 404);
  assert.equal((await B.req('/api/app/items/code?c=4006381333931')).status, 404);
  assert.equal((await B.req('/api/app/bills/' + bill.json.id)).status, 404);
  assert.equal((await B.req('/api/app/bills/' + bill.json.id + '/void', { method: 'POST', body: {} })).status, 404);
  assert.equal((await B.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }] } })).status, 400);
  assert.equal((await B.req('/api/app/bills')).json.bills.length, 0);
  const pa = (await A.req('/api/app/parties')).json.parties[0]; assert.equal(pa.name, 'Ramesh');
  assert.equal((await B.req('/api/app/parties')).json.parties.length, 0); assert.equal((await B.req('/api/app/parties/' + pa.id)).status, 404);
  assert.equal((await B.req('/api/app/stock-in', { method: 'POST', body: { product_id: ia, qty: 5 } })).status, 400);
  assert.equal((await B.req('/api/app/dashboard')).json.month.sales, 0);
  // same barcode is fine in another shop
  assert.equal((await B.req('/api/app/items', { method: 'POST', body: { name: 'B thing', sell_price: 10, barcode: '4006381333931' } })).status, 200);
  // the public store of B does not show A's product
  assert.equal((await b.client().req('/s/shop-b/p/' + ia)).status, 404);
  assert.equal((await b.client().req('/api/s/shop-b/cart?ids=' + ia)).json.items.length, 0);
  assert.equal((await A.req('/api/app/items/' + ia)).json.item.stock, 9);
});
test('stock math: counter bill reduces, cancel restores, never below zero, all-or-nothing', async () => {
  const b = await bootPlatform(); const o = b.owner;
  const i1 = await item(o, { stock: 5 }); const i2 = await item(o, { name: 'Earbuds', sell_price: 999, buy_price: 600, mrp: 1999, stock: 1, category: 'earphones' });
  const st = async (id) => (await o.req('/api/app/items/' + id)).json.item.stock;
  const bl = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash' } }); assert.equal(bl.status, 200); assert.equal(await st(i1), 3);
  const fail = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }, { product_id: i2, qty: 2 }] } });
  assert.equal(fail.status, 400); assert.match(fail.json.error, /Not enough stock for "Earbuds"/); assert.equal(await st(i1), 3); assert.equal(await st(i2), 1);
  const dup = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2 }, { product_id: i1, qty: 2 }] } }); assert.equal(dup.status, 400); assert.equal(await st(i1), 3);
  assert.equal((await o.req('/api/app/bills/' + bl.json.id + '/void', { method: 'POST', body: {} })).status, 200); assert.equal(await st(i1), 5);
  assert.equal((await o.req('/api/app/bills/' + bl.json.id + '/void', { method: 'POST', body: {} })).status, 400); assert.equal(await st(i1), 5);
  assert.equal((await o.req('/api/app/stock-in', { method: 'POST', body: { product_id: i1, qty: 10, buy_price: 55 } })).status, 200);
  const it = (await o.req('/api/app/items/' + i1)).json; assert.equal(it.item.stock, 15); assert.equal(it.item.buy_price, 55); assert.equal(it.moves[0].kind, 'in'); assert.equal(it.moves[0].stock_after, 15);
  assert.equal((await o.req('/api/app/stock-in', { method: 'POST', body: { product_id: i1, qty: 1.5 } })).status, 400);
  // shelf count correction
  assert.equal((await o.req('/api/app/items/' + i1, { method: 'PUT', body: { name: 'Type-C Cable 1m', category: 'cables', sell_price: 149, buy_price: 55, mrp: 299, stock: 12 } })).status, 200); assert.equal(await st(i1), 12);
  const low = (await o.req('/api/app/items?low=1')).json.items.map((x) => x.id); assert.deepEqual(low, [i2]);
});
test('counter bill: line price edit, discount, due → party ledger, receive payment, public bill link', async () => {
  const b = await bootPlatform(); const o = b.owner; const i1 = await item(o, { stock: 10 });
  const r = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2, price: 130 }], discount: 10, pay_mode: 'due', paid: 50, customer_name: 'Kartik', phone: '9876543210' } });
  assert.equal(r.status, 200); assert.equal(r.json.total, 250); assert.equal(r.json.due, 200); assert.equal(r.json.no, 1); assert.match(r.json.url, /\/b\/[0-9a-f]{32}$/);
  const bill = await b.client().req(new URL(r.json.url).pathname); assert.equal(bill.status, 200); assert.match(bill.text, /Kartik/); assert.match(bill.text, /₹250/); assert.match(bill.text, /Made with Dokanly/);
  assert.equal((await b.client().req('/b/' + '0'.repeat(32))).status, 404);
  const p = (await o.req('/api/app/parties?type=customer')).json.parties[0]; assert.equal(p.balance, 200);
  assert.equal((await o.req(`/api/app/parties/${p.id}/pay`, { method: 'POST', body: { amount: 500 } })).status, 400);
  assert.equal((await o.req(`/api/app/parties/${p.id}/pay`, { method: 'POST', body: { amount: 120 } })).json.balance, 80);
  assert.equal((await o.req('/api/app/dashboard')).json.dues.collect, 80);
  assert.equal((await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'due' } })).status, 400); // due needs a name
  const r2 = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' } }); assert.equal(r2.json.no, 2); assert.equal(r2.json.total, 149);
  // supplier purchase on credit
  assert.equal((await o.req('/api/app/stock-in', { method: 'POST', body: { product_id: i1, qty: 20, buy_price: 50, supplier_name: 'Kolkata Wholesale', unpaid: 1000 } })).status, 200);
  assert.equal((await o.req('/api/app/dashboard')).json.dues.pay, 1000);
});
