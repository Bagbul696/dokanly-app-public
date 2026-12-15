import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';

// v1.13 — Company / brand on items (RACE, FIRE, Tyvon): additive column, saved clean, searchable, kept through edits and Excel import
const co = (b, id) => b.env.DB.raw.prepare(`SELECT company c FROM products WHERE id=?`).get(id).c;

test('v6 migration is additive: nullable company column', async () => {
  const b = await bootPlatform();
  const col = b.env.DB.raw.prepare(`PRAGMA table_info(products)`).all().find((x) => x.name === 'company');
  assert.ok(col); assert.equal(col.notnull, 0); assert.equal(col.dflt_value, null);
});

test('company: saved clean, found by search, kept when an edit does not mention it', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'co-shop' });
  const id = await item(c, { name: 'Data Cable V8', company: '  RACE   ' });
  assert.equal(co(b, id), 'RACE');
  const f = async (q) => (await c.req('/api/app/items?q=' + encodeURIComponent(q))).json.items.map((x) => x.id);
  assert.deepEqual(await f('race'), [id]);
  const g = (await c.req('/api/app/items/' + id)).json.item; assert.equal(g.company, 'RACE');
  const u = await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Data Cable V8 1m', sell_price: 120, category: g.category } });
  assert.equal(u.status, 200); assert.equal(co(b, id), 'RACE', 'edit without company keeps it');
  const u2 = await c.req('/api/app/items/' + id, { method: 'PUT', body: { name: 'Data Cable V8 1m', sell_price: 120, category: g.category, company: 'FIRE' } });
  assert.equal(u2.status, 200); assert.equal(co(b, id), 'FIRE');
});

test('Excel import: Company column is read; old files without it still work', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'co-shop-2' });
  const r = await c.req('/api/app/items/import', { method: 'POST', body: { rows: [{ Name: 'Tyvon 85W Cable', 'Sell Price': 120, Company: 'Tyvon' }, { Name: 'Plain Item', 'Sell Price': 10 }] } });
  assert.equal(r.json.created, 2);
  const list = (await c.req('/api/app/items')).json.items; assert.equal(list.find((x) => x.name === 'Tyvon 85W Cable').company, 'Tyvon'); assert.ok(!list.find((x) => x.name === 'Plain Item').company);
});
