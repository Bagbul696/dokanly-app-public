import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup } from './helpers.mjs';
test('company rename merges and delete clears the name but keeps items', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'co-edit' });
  const mk = async (name, company) => (await c.req('/api/app/items', { method: 'POST', body: { name, sell_price: 10, stock: 1, company } })).json;
  await mk('A1', 'RACE'); await mk('A2', 'RAC'); await mk('A3', 'FIRE');
  let r = await c.req('/api/app/companies', { method: 'POST', body: { from: 'RAC', to: 'RACE' } }); assert.equal(r.status, 200);
  let items = (await c.req('/api/app/items')).json.items; assert.equal(items.filter((x) => x.company === 'RACE').length, 2);
  r = await c.req('/api/app/companies', { method: 'POST', body: { from: 'FIRE', delete: true } }); assert.equal(r.status, 200);
  items = (await c.req('/api/app/items')).json.items; assert.equal(items.length, 3); assert.equal(items.filter((x) => x.company === 'FIRE').length, 0);
});
