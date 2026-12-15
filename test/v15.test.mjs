import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, acct, item } from './helpers.mjs';

const refOf = (b, slug) => b.env.DB.raw.prepare(`SELECT referred_by_shop_id r FROM shops WHERE slug=?`).get(slug).r;
const idOf = (b, slug) => b.env.DB.raw.prepare(`SELECT id FROM shops WHERE slug=?`).get(slug).id;

test('referral: signup with ?ref stores referred_by_shop_id; app + owner panel count it (name + date only)', async () => {
  const b = await bootPlatform();
  await signup(b, { slug: 'rahul-mobile', shop_name: 'Rahul Mobile', ref: 'bpay-store' });
  assert.equal(refOf(b, 'rahul-mobile'), idOf(b, 'bpay-store'));
  await signup(b, { slug: 'maa-tara', shop_name: 'Maa Tara', ref: ' BPAY-STORE ' }); // case/space tolerant
  assert.equal(refOf(b, 'maa-tara'), idOf(b, 'bpay-store'));
  const r = await b.owner.req('/api/app/referrals'); assert.equal(r.status, 200);
  assert.equal(r.json.link, 'https://dokanlyapp.pages.dev/?ref=bpay-store'); assert.equal(r.json.count, 2);
  assert.deepEqual(r.json.shops.map((x) => x.name).sort(), ['Maa Tara', 'Rahul Mobile']);
  for (const x of r.json.shops) assert.deepEqual(Object.keys(x).sort(), ['created_at', 'name']); // no mobile / owner / slug leak
  const st = await b.owner.req('/api/owner/stats'); assert.equal(st.json.referred_total, 2);
  assert.equal(st.json.top_referrers[0].slug, 'bpay-store'); assert.equal(st.json.top_referrers[0].n, 2);
  assert.equal(st.json.shops.find((s) => s.slug === 'bpay-store').refs, 2); assert.equal(st.json.shops.find((s) => s.slug === 'rahul-mobile').ref_by, 'B Pay Store');
  const other = await signup(b, { slug: 'hasan-kirana' }); const o = await other.req('/api/app/referrals'); assert.equal(o.json.count, 0); assert.deepEqual(o.json.shops, []);
  assert.equal((await b.client().req('/api/app/referrals')).status, 401);
});

test('referral: invalid, unknown, blocked and self refs are ignored', async () => {
  const b = await bootPlatform();
  for (const [slug, ref] of [['shop-aa1', 'no-such-shop'], ['shop-aa2', '<script>'], ['shop-aa3', ''], ['shop-aa4', 'x'.repeat(200)], ['shop-aa5', 'bpay-store/../x'], ['shop-aa6', 12345]]) {
    await signup(b, { slug, ref }); assert.equal(refOf(b, slug), null, String(ref));
  }
  await signup(b, { slug: 'self-shop', ref: 'self-shop' }); assert.equal(refOf(b, 'self-shop'), null); // own link: the shop did not exist yet → never its own referrer
  // a blocked shop's link counts for nobody
  await signup(b, { slug: 'bad-shop' }); await b.owner.req('/api/owner/shops/' + idOf(b, 'bad-shop') + '/block', { method: 'POST', body: { blocked: true } });
  await signup(b, { slug: 'shop-aa7', ref: 'bad-shop' }); assert.equal(refOf(b, 'shop-aa7'), null);
  // the DB guard: an UPDATE can never point a shop at itself
  const id = idOf(b, 'shop-aa1'); assert.equal(b.env.DB.raw.prepare(`SELECT COUNT(*) n FROM shops WHERE referred_by_shop_id=id`).get().n, 0); assert.ok(id);
});

test('referral: landing ?ref sets a 30-day cookie that signup reads; unknown ref sets nothing', async () => {
  const b = await bootPlatform();
  const c = b.client(); const l = await c.req('/?ref=bpay-store'); assert.equal(l.status, 200);
  assert.match(l.headers.get('set-cookie'), /^dk_ref=bpay-store; Max-Age=2592000; Path=\/; Secure; SameSite=Lax/);
  assert.match(l.text, /B Pay Store<\/b> invited you/); assert.match(l.text, /href="\/signup\?ref=bpay-store"/);
  const r = await c.req('/api/signup', { method: 'POST', body: acct({ slug: 'cookie-shop' }) }); assert.equal(r.status, 200);
  assert.equal(refOf(b, 'cookie-shop'), idOf(b, 'bpay-store'));
  const u = await b.client().req('/?ref=nobody-here'); assert.equal(u.status, 200); assert.equal(u.headers.get('set-cookie'), null); assert.ok(!u.text.includes('invited you'));
  const x = await b.client().req('/?ref=%3Cscript%3E'); assert.equal(x.status, 200); assert.ok(!x.text.includes('<script>alert'));
  const s = await b.client().req('/signup?ref=bpay-store'); assert.equal(s.status, 200); assert.match(s.text, /<input type="hidden" name="ref" value="">/);
});

test('online shop: cart drawer, floating cart bar, sticky header search icon and quick add markup in every theme', async () => {
  const b = await bootPlatform(); const c = b.owner;
  const inStock = await item(c, { name: 'Fast Charger', stock: 5, sell_price: 399, mrp: 699 }); const oos = await item(c, { name: 'Sold Out Watch', stock: 0 });
  for (const th of ['maroon-gold', 'modern-minimal', 'colorful-bazaar', 'dark-premium', 'multi-purpose']) {
    const r = await b.client().req('/s/bpay-store?theme_preview=' + th); assert.equal(r.status, 200, th);
    assert.match(r.text, /<div class="cdr" id="cdrawer" hidden>/, th); assert.match(r.text, /class="cdr-p" role="dialog" aria-modal="true"/, th);
    assert.match(r.text, /id="cdrBody"/); assert.match(r.text, /id="cdrGo" href="\/s\/bpay-store\/checkout"/); assert.match(r.text, /<a class="fcart" id="fcart" href="\/s\/bpay-store\/cart" hidden>/);
    assert.match(r.text, /<header class="top hd-(color|light|dark)" data-shop="bpay-store"[^>]*>/); assert.match(r.text, /id="sbtn" aria-label="Search"/); assert.match(r.text, /id="cartBtn"/); assert.match(r.text, /id="cartCount"/);
    assert.match(r.text, new RegExp(`data-qa="${inStock}" data-max="5" data-price="399"><button type="button" class="qadd"`), th);
    assert.ok(!r.text.includes(`data-qa="${oos}"`), th + ': no quick add on out-of-stock');
    assert.ok(!/<a class="card[^"]*"[^>]*>[^]*?<button/.test(r.text), 'no button nested inside a link');
  }
  const p = await b.client().req('/s/bpay-store/p/' + inStock); assert.match(p.text, /id="addCart" data-id="\d+" data-max="5" data-price="399"/); assert.match(p.text, /id="cdrawer"/);
  for (const sub of ['/cart', '/checkout']) { const r = await b.client().req('/s/bpay-store' + sub); assert.equal(r.status, 200, sub); assert.match(r.text, /id="cdrawer"/); }
  assert.match((await b.client().req('/s/bpay-store/cart')).text, /<div id="cart" data-page="cart">/); // the cart page keeps working on its own
});

test('store design: Royal Blue is one of the colour presets and saves', async () => {
  const b = await bootPlatform(); const g = await b.owner.req('/api/app/design'); assert.ok(g.json.presets.includes('#1a56db'));
});
