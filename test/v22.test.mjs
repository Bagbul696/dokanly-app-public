import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup } from './helpers.mjs';

// v1.16 — category photo: additive nullable column; rename keeps the photo; photo must belong to the shop; photo:0 removes it
test('v7 migration: nullable photo column on categories', async () => {
  const b = await bootPlatform();
  const col = b.env.DB.raw.prepare(`PRAGMA table_info(categories)`).all().find((x) => x.name === 'photo');
  assert.ok(col); assert.equal(col.notnull, 0);
});

test('category photo: set, kept on rename, removed with 0, foreign image refused', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'cat-photo' }); const other = await signup(b, { slug: 'cat-photo-2' });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  const mk = async (cl) => (await cl.req('/api/app/images', { method: 'POST', body: { data: png } })).json.id;
  const mine = await mk(c), theirs = await mk(other);
  const me = (await c.req('/api/app/me')).json; const slug = me.cats[0].slug, name = me.cats[0].name;
  let r = await c.req('/api/app/cats/' + slug, { method: 'PUT', body: { name, photo: mine } }); assert.equal(r.status, 200);
  assert.equal(r.json.cats.find((x) => x.slug === slug).photo, mine);
  r = await c.req('/api/app/cats/' + slug, { method: 'PUT', body: { name: name + ' X' } }); assert.equal(r.status, 200);
  assert.equal(r.json.cats.find((x) => x.slug === slug).photo, mine, 'rename without photo keeps it');
  r = await c.req('/api/app/cats/' + slug, { method: 'PUT', body: { name, photo: theirs } }); assert.notEqual(r.status, 200);
  r = await c.req('/api/app/cats/' + slug, { method: 'PUT', body: { name, photo: 0 } }); assert.equal(r.status, 200);
  assert.equal(r.json.cats.find((x) => x.slug === slug).photo, null);
});
