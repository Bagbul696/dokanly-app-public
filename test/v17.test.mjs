import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';

// v1.7 — "Supported models" on items: one tempered glass fits many phones; search by model (case, spaces, dashes ignored)
const models = (b, id) => b.env.DB.raw.prepare(`SELECT supported_models m FROM products WHERE id=?`).get(id).m;
const find = async (c, q) => (await c.req('/api/app/items?q=' + encodeURIComponent(q))).json.items.map((x) => x.id);

test('v5 migration is additive: nullable supported_models column, schema_v 5', async () => {
  const b = await bootPlatform();
  const col = b.env.DB.raw.prepare(`PRAGMA table_info(products)`).all().find((x) => x.name === 'supported_models');
  assert.ok(col, 'column exists'); assert.equal(col.notnull, 0); assert.equal(col.dflt_value, null);
  assert.equal(b.env.DB.raw.prepare(`SELECT v FROM settings WHERE k='schema_v'`).get().v, '16'); // v5 column still there; schema now at v12 (owner email + Google login)
});

test('supported models: saved clean (comma/newline split, trimmed, case-insensitive dedupe, one line)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop' });
  const id = await item(c, { name: 'Glass 6.5 inch Waterdrop', category: 'tempered-glass', supported_models: 'narzo 30 ,Redmi 9\n  realme   c11, Narzo 30' });
  assert.equal(models(b, id), 'narzo 30, Redmi 9, realme c11');
  const g = await c.req('/api/app/items/' + id); assert.equal(g.json.item.supported_models, 'narzo 30, Redmi 9, realme c11');
});

test('model search ignores case, spaces and dashes; finds the glass; no false match across two models', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop-2' });
  const glass = await item(c, { name: 'Glass 6.5 inch Waterdrop', category: 'tempered-glass', supported_models: 'Narzo 30, Redmi 9, Realme C11' });
  const cable = await item(c, { name: 'Type-C Cable 1m', supported_models: '' });
  for (const q of ['narzo 30', 'NARZO 30', 'narzo-30', 'narzo30', '  narzo   30  ', 'redmi', 'realme c11', 'realme-c11', 'C11']) assert.deepEqual(await find(c, q), [glass], q);
  assert.deepEqual(await find(c, 'narzo 31'), [], 'no such model');
  assert.deepEqual(await find(c, '9realme'), [], 'does not join across two models');
  assert.deepEqual(await find(c, 'cable'), [cable], 'name search still works');
  assert.deepEqual(await find(c, 'type c'), [cable], 'name search ignores spaces/dashes too');
  assert.deepEqual(await find(c, 'Glass 6.5'), [glass]);
});

test('edit: models change and clear; search follows the edit', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop-3' });
  const id = await item(c, { name: 'Glass 9D Full', category: 'tempered-glass', supported_models: 'Vivo Y20' });
  assert.deepEqual(await find(c, 'vivo y20'), [id]);
  const up = await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Glass 9D Full', category: 'tempered-glass', buy_price: 10, sell_price: 49, mrp: 99, low_stock: 3, barcode: '', sku: '', description: '', active: true, photos: [], supported_models: 'Vivo Y21, Vivo Y33s' } });
  assert.equal(up.status, 200, up.text);
  assert.deepEqual(await find(c, 'vivo y20'), []); assert.deepEqual(await find(c, 'y33s'), [id]);
  const cl = await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Glass 9D Full', category: 'tempered-glass', buy_price: 10, sell_price: 49, mrp: 99, low_stock: 3, barcode: '', sku: '', description: '', active: true, photos: [], supported_models: '' } });
  assert.equal(cl.status, 200, cl.text); assert.equal(models(b, id), ''); assert.deepEqual(await find(c, 'vivo'), []);
});

test('validation unchanged: a bad price is still refused, models are optional', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop-4' });
  const bad = await c.req('/api/app/items', { method: 'POST', body: { name: 'Glass X', category: 'tempered-glass', sell_price: 0, supported_models: 'Narzo 30' } });
  assert.equal(bad.status, 400); assert.match(bad.text, /Sell price/);
  const ok = await c.req('/api/app/items', { method: 'POST', body: { name: 'Glass Y', category: 'tempered-glass', sell_price: 99, stock: 2 } });
  assert.equal(ok.status, 200, ok.text); assert.equal(models(b, ok.json.id), '');
});

test('bulk: Excel/CSV "Supported Models" column imports; a re-import without the column keeps the models', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop-5' });
  const r = await c.req('/api/app/items/import', { method: 'POST', body: { rows: [{ Name: 'Glass 6.7 Dragon', Category: 'Tempered Glass', 'Sell Price': 99, Stock: 5, 'Supported Models': 'Vivo Y20; Vivo Y12\nVivo Y15' }] } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.errors, 0);
  const id = (await find(c, 'vivo y12'))[0]; assert.ok(id);
  assert.equal(models(b, id), 'Vivo Y20, Vivo Y12, Vivo Y15');
  const again = await c.req('/api/app/items/import', { method: 'POST', body: { rows: [{ Name: 'Glass 6.7 Dragon', 'Sell Price': 109 }] } });
  assert.equal(again.json.updated, 1); assert.equal(models(b, id), 'Vivo Y20, Vivo Y12, Vivo Y15');
});

test('online shop search: "narzo 30" finds the glass listed for Narzo 30 and shows the models line', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'glass-shop-6' });
  await item(c, { name: 'Glass 6.5 inch Waterdrop', category: 'tempered-glass', sell_price: 99, stock: 4, supported_models: 'Narzo 30, Redmi 9, Realme C11' });
  await item(c, { name: 'Glass 6.8 Matte', category: 'tempered-glass', sell_price: 129, stock: 4, supported_models: 'Redmi Note 10' });
  const s = await c.req('/s/glass-shop-6/search?q=' + encodeURIComponent('narzo 30'));
  assert.equal(s.status, 200); assert.match(s.text, /Glass 6\.5 inch Waterdrop/); assert.doesNotMatch(s.text, /Glass 6\.8 Matte/);
  assert.match(s.text, /class="mdl">Fits: Narzo 30, Redmi 9, Realme C11</);
  assert.match((await c.req('/s/glass-shop-6/search?q=narzo-30')).text, /Waterdrop/);
  assert.match((await c.req('/s/glass-shop-6/search?q=redmi%20note%2010')).text, /Glass 6\.8 Matte/);
  assert.match((await c.req('/s/glass-shop-6/search?q=narzo%2031')).text, /Nothing found/);
});

