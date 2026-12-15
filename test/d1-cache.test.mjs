// D1-limit guard 2026-12-12: logged-out public store pages are edge-cached
// (short TTL) so crawler/visitor traffic cannot burn the D1 free-tier daily
// row-read limit and take the shop down. Logged-in, cart, checkout, account
// and search pages must NEVER be cached (personalization leak), and the
// storefront fixed bottom menu must be present (2026-12-10 gate).
import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, item } from './helpers.mjs';

// minimal Cache API stand-in (Node has no caches global; Workers does)
function fakeCaches() {
  const store = new Map();
  return {
    store,
    default: {
      async match(req) { const r = store.get(req.url); return r ? r.clone() : undefined; },
      async put(req, res) { store.set(req.url, res); },
    },
  };
}

test('cache: public storefront cached for logged-out, bottom menu present', async () => {
  const b = await bootPlatform(); await item(b.owner);
  globalThis.caches = fakeCaches();
  try {
    const anon = b.client();
    const r1 = await anon.req('/s/bpay-store');
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('x-dk-cache'), 'MISS');
    assert.match(r1.headers.get('cache-control') || '', /public, max-age=180/);
    for (const label of ['Home', 'Categories', 'Cart', 'Wishlist', 'Account']) assert.ok(r1.text.includes(label), 'bottom menu label ' + label);
    assert.ok(r1.text.includes('thnav'), 'fixed bottom nav element present');
    const r2 = await anon.req('/s/bpay-store');
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get('x-dk-cache'), 'HIT', 'second logged-out view served from edge cache, no D1 reads');
    assert.equal(r2.text, r1.text);
  } finally { delete globalThis.caches; }
});

test('cache: logged-in and personal pages are never cached', async () => {
  const b = await bootPlatform(); await item(b.owner);
  globalThis.caches = fakeCaches();
  try {
    const anon = b.client();
    await anon.req('/s/bpay-store'); // warm the cache
    // owner session cookie present -> live page, not the cached copy
    const own = await b.owner.req('/s/bpay-store');
    assert.equal(own.status, 200);
    assert.notEqual(own.headers.get('x-dk-cache'), 'HIT');
    // customer cookie present (even invalid) -> never served cached page
    const cust = await anon.req('/s/bpay-store', { headers: { cookie: 'dk_cust=' + 'a'.repeat(64) } });
    assert.notEqual(cust.headers.get('x-dk-cache'), 'HIT');
    // personal / dynamic store paths are not cacheable at all
    for (const p of ['/s/bpay-store/cart', '/s/bpay-store/checkout', '/s/bpay-store/account', '/s/bpay-store/search?q=cable', '/s/bpay-store/wishlist', '/s/bpay-store/track', '/login', '/app']) {
      const r = await anon.req(p);
      assert.notEqual(r.headers.get('x-dk-cache'), 'HIT', p + ' not from cache');
      assert.ok(![...globalThis.caches.store.keys()].some((k) => k.includes(p.split('?')[0]) && !k.endsWith('/s/bpay-store')), p + ' not stored in cache');
    }
    // theme preview / tracking params bypass the cache
    const pv = await anon.req('/s/bpay-store?theme_preview=fashion');
    assert.notEqual(pv.headers.get('x-dk-cache'), 'HIT');
    const ref = await anon.req('/?ref=bpay-store');
    assert.notEqual(ref.headers.get('x-dk-cache'), 'HIT');
  } finally { delete globalThis.caches; }
});

test('cache: publicCacheKey rules (unit)', async () => {
  const b = await bootPlatform(); const I = b.I;
  const key = (p, cookie) => I.publicCacheKey(new Request('https://x.test' + p, { headers: cookie ? { cookie } : {} }), new URL('https://x.test' + p));
  assert.ok(key('/s/bagbul-shops'));
  assert.ok(key('/s/bagbul-shops/'));
  assert.ok(key('/s/bagbul-shops/c/saree'));
  assert.ok(key('/s/bagbul-shops/p/12-silk-kurta'));
  assert.ok(key('/s/bagbul-shops/page/about'));
  assert.ok(key('/s/bagbul-shops?lang=hi'));
  assert.ok(key('/'));
  assert.equal(key('/s/bagbul-shops/cart'), null);
  assert.equal(key('/s/bagbul-shops/checkout'), null);
  assert.equal(key('/s/bagbul-shops/account'), null);
  assert.equal(key('/s/bagbul-shops/search'), null);
  assert.equal(key('/s/bagbul-shops', 'dk_cust=' + 'b'.repeat(64)), null);
  assert.equal(key('/s/bagbul-shops', '__Host-bps=' + 'c'.repeat(64)), null);
  assert.equal(key('/s/bagbul-shops?utm_source=fb'), null);
  assert.equal(I.PUB_CACHE_TTL, 180);
});
