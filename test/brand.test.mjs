import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';

test('v1.4 Dokanly brand: landing, login, signup, manifest, icons; shop names untouched', async () => {
  const b = await bootPlatform(); const anon = b.client();
  const land = await anon.req('/'); assert.equal(land.status, 200);
  assert.match(land.text, /<title>[^<]*Dokanly<\/title>/); assert.match(land.text, /Dokan<span>ly<\/span>/); assert.match(land.text, /Billing, stock &amp; online shop — free/);
  assert.match(land.text, /src="\/icon\.svg"/); assert.match(land.text, /href="\/apple-touch-icon\.png"/); assert.doesNotMatch(land.text, /Bagbul Shops/i);
  for (const p of ['/login', '/signup']) { const r = await anon.req(p); assert.equal(r.status, 200, p); assert.match(r.text, /Dokanly/); assert.doesNotMatch(r.text, /Bagbul Shops/i, p); }
  for (const p of ['/manifest.webmanifest', '/app.webmanifest']) {
    const m = (await anon.req(p)).json; assert.equal(m.name, 'Dokanly'); assert.equal(m.short_name, 'Dokanly'); assert.equal(m.theme_color, '#1a56db'); assert.equal(m.start_url, '/app');
    assert.ok(m.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512')); assert.ok(m.icons.some((i) => i.src === '/icon-192.png'));
  }
  const types = { '/icon.svg': 'image/svg+xml', '/logo.svg': 'image/svg+xml', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/icon-maskable-512.png': 'image/png', '/icon-maskable-192.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/favicon.ico': 'image/x-icon' };
  for (const [p, t] of Object.entries(types)) { const r = await anon.req(p); assert.equal(r.status, 200, p); assert.equal(r.headers.get('content-type'), t, p); }
  assert.match((await anon.req('/icon.svg')).text, /#ff7a00/); assert.match((await anon.req('/icon.svg')).text, /#1a56db/); assert.match((await anon.req('/logo.svg')).text, /#ff7a00/);
  const sw = (await anon.req('/sw.js')).text; assert.match(sw, /pages-v4/); assert.match(sw, /'pages-v3'/);
  // a shop's own name is shop data, not the platform brand
  const A = await signup(b, { shop_name: 'BAGBUL SHOPS', slug: 'bagbul-test' }); await item(A, { stock: 5 });
  const st = await anon.req('/s/bagbul-test'); assert.equal(st.status, 200); assert.match(st.text, /BAGBUL SHOPS/); assert.match(st.text, /Made with <a href="\/">Dokanly<\/a>/);
  assert.equal((await A.req('/api/app/me')).json.shop.name, 'BAGBUL SHOPS');
  const app = await A.req('/app'); assert.equal(app.status, 200); assert.match(app.text, /<title>BAGBUL SHOPS · Dokanly<\/title>/);
});
