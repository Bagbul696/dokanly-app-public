import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup } from './helpers.mjs';

// v1.18.0 — Vyapar-style New Bill + Add Product modal, Add Item 2-tab form, Contacts auto-save, single-shot scanner, Labels clarity
test('parties API deduplicates customer and supplier auto-saves by phone', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v18-parties' });
  const c1 = await c.req('/api/app/parties', { method: 'POST', body: { type: 'customer', name: 'Raju Das', phone: '9876543210' } });
  assert.equal(c1.status, 200); assert.ok(c1.json.id > 0);
  const c2 = await c.req('/api/app/parties', { method: 'POST', body: { type: 'customer', name: 'Raju Das', phone: '9876543210' } });
  assert.equal(c2.status, 200); assert.equal(c2.json.id, c1.json.id, 'same phone returns existing customer');
  const clist = (await c.req('/api/app/parties?type=customer')).json.parties;
  assert.equal(clist.length, 1); assert.equal(clist[0].phone, '9876543210');

  const s1 = await c.req('/api/app/parties', { method: 'POST', body: { type: 'supplier', name: 'Metro Telecom', phone: '9830011223' } });
  assert.equal(s1.status, 200); assert.ok(s1.json.id > 0);
  const s2 = await c.req('/api/app/parties', { method: 'POST', body: { type: 'supplier', name: 'Metro Telecom', phone: '9830011223' } });
  assert.equal(s2.status, 200); assert.equal(s2.json.id, s1.json.id, 'same phone returns existing supplier');
  const slist = (await c.req('/api/app/parties?type=supplier')).json.parties;
  assert.equal(slist.length, 1); assert.equal(slist[0].name, 'Metro Telecom');
});

test('printing barcode labels never changes product stock in DB', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v18-labels' });
  const it = (await c.req('/api/app/items', { method: 'POST', body: { name: 'Tempered Glass 11D', sell_price: 99, stock: 7 } })).json;
  assert.ok(it.id > 0);
  const lr = await c.req(`/app/labels?size=roll&items=${it.id}:15`);
  assert.equal(lr.status, 200); assert.match(lr.text, /15 labels/);
  const la = await c.req(`/app/labels?size=a4&items=${it.id}:20`);
  assert.equal(la.status, 200); assert.match(la.text, /20 labels/);
  const after = (await c.req('/api/app/items/' + it.id)).json.item;
  assert.equal(after.stock, 7, 'product stock must remain unchanged after printing labels');
  assert.ok(after.barcode, 'auto-assigned barcode when printing');
});

test('v1.18 app.js: single-shot scanner, Vyapar New Bill modal, Add Item 2-tab form, Contacts picker, Labels clarity', async () => {
  const b = await boot(); const r = await b.client().req('/app.js');
  assert.equal(r.status, 200);
  const js = r.text;
  // 1. Strictly single-shot scanner (no 1.8s continuous repeat)
  assert.match(js, /const hit = \(code\) => \{\s*if \(done\) return;/);
  assert.doesNotMatch(js, /t - lastAt < 1800/);
  assert.match(js, /act\.scanpos = \(\) => openScanner\([\s\S]*?, false\);/);
  // 2. Duplicate barcode check
  assert.match(js, /const checkDupBc =/);
  assert.match(js, /id="bcwarn"/);
  // 3. Vyapar-style New Bill without product tile grid on main bill screen + Add Products overlay
  assert.doesNotMatch(js, /id="tiles"/);
  assert.match(js, /Add Products to Bill/);
  assert.match(js, /OK → Add to Bill/);
  assert.match(js, /data-act="addprod"/);
  assert.match(js, /navigator\.contacts/);
  // 4. Add Item 2-tab form inside one form with hidden toggle
  assert.match(js, /id="itab-pricing"/);
  assert.match(js, /id="itab-details"[^>]*hidden/);
  assert.match(js, /Stock &amp; Details/);
  // 5. Purchase supplier contact picker & auto-save
  assert.match(js, /id="pur-contacts"/);
  assert.match(js, /id="pur-saved"/);
  assert.match(js, /ensureSavedParty/);
  // 6. Labels stock & Stickers clarity
  assert.match(js, /Stock: \$\{x\.stock\}/);
  assert.match(js, /<span>Stickers<\/span>/);
});

test('v1.18 sw.js and app.css: pages-v18 cache and new Vyapar modal/tab styles shipped', async () => {
  const b = await boot();
  const sw = await b.client().req('/sw.js');
  assert.equal(sw.status, 200);
  assert.match(sw.text, /const PC = 'pages-v18'/);
  assert.match(sw.text, /k === 'pages-v17'/);
  const css = await b.client().req('/app.css');
  assert.equal(css.status, 200);
  assert.match(css.text, /\.picksheet\{/);
  assert.match(css.text, /\.bcwarn\{/);
  assert.match(css.text, /\.lblqty\{/);
});
