import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';

// v2.0.2 (Bagbul 2026-12-07: "Out Off Stok Mal Website A Dakhabena") —
// out-of-stock products must not appear anywhere on the online store.

const addr = { name: 'Sohel Rana', phone: '9800012345', address: 'House 12, Station Road, near Masjid', city: 'Berhampore', pin: '742101', state: 'West Bengal' };

test('storefront: zero-stock product hidden from home, category, search, sitemap, feed and price list', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v28-hide' });
  const inId = await item(c, { name: 'InStock Widget', stock: 5 });
  const outId = await item(c, { name: 'ZeroStock Widget', stock: 0 });
  const anon = b.client();
  const home = await anon.req('/s/v28-hide'); assert.equal(home.status, 200);
  assert.ok(home.text.includes('InStock Widget'), 'in-stock product shows on home');
  assert.ok(!home.text.includes('ZeroStock Widget'), 'zero-stock product hidden on home');
  const cat = await anon.req('/s/v28-hide/c/cables'); assert.equal(cat.status, 200);
  assert.ok(cat.text.includes('InStock Widget'));
  assert.ok(!cat.text.includes('ZeroStock Widget'), 'zero-stock hidden on category page');
  const search = await anon.req('/s/v28-hide/search?q=Widget'); assert.equal(search.status, 200);
  assert.ok(search.text.includes('InStock Widget'));
  assert.ok(!search.text.includes('ZeroStock Widget'), 'zero-stock hidden in search');
  const sm = await anon.req('/s/v28-hide/sitemap.xml'); assert.equal(sm.status, 200);
  assert.ok(sm.text.includes('/p/' + inId), 'in-stock product in sitemap');
  assert.ok(!sm.text.includes('/p/' + outId), 'zero-stock product not in sitemap');
  const feed = await anon.req('/s/v28-hide/feed.json'); assert.equal(feed.status, 200);
  assert.ok(feed.json.items.some((x) => x.id === String(inId)));
  assert.ok(!feed.json.items.some((x) => x.id === String(outId)), 'zero-stock not in product feed');
  const menu = await anon.req('/s/v28-hide/menu'); assert.equal(menu.status, 200);
  assert.ok(menu.text.includes('InStock Widget'));
  assert.ok(!menu.text.includes('ZeroStock Widget'), 'zero-stock hidden on price list');
  // admin still sees and manages it
  const admin = await c.req('/api/app/items/' + outId); assert.equal(admin.status, 200);
  assert.equal(admin.json.item.stock, 0);
});

test('storefront: variant product shows while any variant has stock, hides when all variants are zero', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v28-var' });
  const id = await item(c, { name: 'Data Cable V28', stock: 0, variants: [{ name: 'Type-C', price: 149, stock: 0 }, { name: 'V8', price: 99, stock: 3 }] });
  const anon = b.client();
  let home = await anon.req('/s/v28-var');
  assert.ok(home.text.includes('Data Cable V28'), 'partial variant stock keeps product visible');
  const got = (await c.req('/api/app/items/' + id)).json.item;
  const v8 = got.variants.find((v) => v.name === 'V8');
  // sell out the V8 variant through a bill
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, variant_id: v8.id, qty: 3 }], pay_mode: 'cash' } });
  assert.equal(bill.status, 200, bill.text);
  home = await anon.req('/s/v28-var');
  assert.ok(!home.text.includes('Data Cable V28'), 'all variants zero hides the product');
  const sm = await anon.req('/s/v28-var/sitemap.xml');
  assert.ok(!sm.text.includes('/p/' + id), 'all-zero variant product leaves the sitemap');
});

test('direct product link: out-of-stock page stays up with Out of stock state, no buy buttons, stock alert present', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v28-page' });
  const outId = await item(c, { name: 'Gone Widget', stock: 0 });
  const inId = await item(c, { name: 'Here Widget', stock: 2 });
  const anon = b.client();
  const pg = await anon.req('/s/v28-page/p/' + outId); assert.equal(pg.status, 200, 'old shared link still opens');
  assert.match(pg.text, /Out of stock/);
  assert.ok(!pg.text.includes('id="addCart"'), 'no Add to cart on out-of-stock page');
  assert.ok(!pg.text.includes('id="buyNow"'), 'no Buy now on out-of-stock page');
  assert.ok(pg.text.includes('data-alert="stock"'), 'back-in-stock alert still offered');
  assert.ok(pg.text.includes('Here Widget'), 'similar products still show in-stock items');
  const similar = pg.text.slice(pg.text.indexOf('You may also like'));
  assert.ok(!similar.includes('/p/' + outId), 'out-of-stock item not repeated in similar list');
  const inPg = await anon.req('/s/v28-page/p/' + inId); assert.equal(inPg.status, 200);
  assert.ok(inPg.text.includes('id="addCart"'), 'in-stock page keeps buy buttons');
  // checkout refuses the out-of-stock item
  const ord = await anon.req('/api/s/v28-page/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: outId, qty: 1 }] } });
  assert.equal(ord.status, 409, ord.text);
  assert.match(ord.json.error, /out of stock/i);
});

test('restock: product reappears on the storefront when stock comes back', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v28-restock' });
  const id = await item(c, { name: 'Back Widget', stock: 0 });
  const anon = b.client();
  assert.ok(!(await anon.req('/s/v28-restock')).text.includes('Back Widget'));
  const up = await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Back Widget', category: 'cables', sell_price: 149, buy_price: 60, stock: 4 } });
  assert.equal(up.status, 200, up.text);
  const home = await anon.req('/s/v28-restock');
  assert.ok(home.text.includes('Back Widget'), 'restocked product is visible again');
  const sm = await anon.req('/s/v28-restock/sitemap.xml');
  assert.ok(sm.text.includes('/p/' + id), 'restocked product returns to sitemap');
});

test('pre-order product stays visible at zero stock (orderable by design)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v28-pre' });
  const id = await item(c, { name: 'Preorder Widget', stock: 0, preorder_on: 1, preorder_price: 120 });
  const anon = b.client();
  const home = await anon.req('/s/v28-pre');
  assert.ok(home.text.includes('Preorder Widget'), 'pre-order product remains listed');
  const pg = await anon.req('/s/v28-pre/p/' + id);
  assert.match(pg.text, /Pre-order now/);
});
