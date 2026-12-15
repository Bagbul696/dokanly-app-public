import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item } from './helpers.mjs';

test('store design: sanitised (no script/html/javascript: links), section order kept + completed, bad values fall back', async () => {
  const { I } = await boot();
  const d = I.cleanDesign({ color: 'red;}body{display:none', header: 'evil', font: 'comic', buttons: 'x', announce_on: '1', announce: '<script>alert(1)</script>Diwali sale',
    sections: [{ id: 'reviews', on: true }, { id: 'banner', on: true }, { id: 'bogus', on: true }, { id: 'reviews', on: false }, { id: 'cats', on: false }],
    banners: [{ img: 5, link: 'javascript:alert(1)' }, { img: 'x' }, { img: 7, link: '/s/shop/c/cables' }, { img: 8, link: '//evil.com' }, { img: 9, link: 'https://ok.example.com/a?b=1' }, { img: 10 }, { img: 11 }],
    offer: { title: '<img src=x onerror=alert(1)>50% off', link: 'data:text/html,hi' },
    reviews: [{ name: 'Rakib', text: 'Good <b>shop</b>', stars: 9 }, { name: '', text: 'x' }], social: { facebook: 'javascript:alert(1)', instagram: 'instagram.com/bpaystore', youtube: 'https://evil.com/youtube.com' } });
  assert.equal(d.color, '#1a56db'); assert.equal(d.header, 'color'); assert.equal(d.font, 'system'); assert.equal(d.buttons, 'rounded');
  assert.ok(!/[<>]/.test(d.announce)); assert.ok(!/[<>]/.test(d.offer.title)); assert.equal(d.offer.link, '');
  assert.deepEqual(d.sections.slice(0, 3).map((x) => x.id + ':' + x.on), ['reviews:true', 'banner:true', 'cats:false']);
  assert.equal(d.sections.length, I.SECTION_IDS.length); assert.deepEqual([...d.sections.map((x) => x.id)].sort(), [...I.SECTION_IDS].sort());
  assert.equal(d.banners.length, 5); assert.equal(d.banners[0].link, ''); assert.equal(d.banners[1].link, '/s/shop/c/cables'); assert.equal(d.banners[2].link, ''); assert.equal(d.banners[3].link, 'https://ok.example.com/a?b=1');
  assert.equal(d.reviews.length, 1); assert.equal(d.reviews[0].stars, 5); assert.ok(!/[<>]/.test(d.reviews[0].text));
  assert.equal(d.social.facebook, ''); assert.equal(d.social.instagram, 'https://instagram.com/bpaystore'); assert.equal(d.social.youtube, '');
  assert.match(I.themeCss(I.cleanDesign({ color: '#0F766E', header: 'dark', buttons: 'square' })), /--pri:#0f766e;.*--btnr:4px;--hbg:#111827/);
  const h = I.pageHtml('Hello <script>alert(1)</script>\n**Fast** delivery\n\n- one\n- <img src=x onerror=y>');
  assert.ok(!/<script|<img/i.test(h)); assert.match(h, /<b>Fast<\/b>/); assert.match(h, /<ul><li>one<\/li><li>&lt;img/);
});

test('store design API: per shop, rendered in that order, theme.css + pages, reset; CSP stays strict', async () => {
  const b = await bootPlatform(); const c = b.owner; const a = await item(c, { name: 'Featured Cable' }); const other = await signup(b); const ob = await item(other, { name: 'Not Mine' });
  const anon = b.client(); assert.equal((await anon.req('/api/app/design')).status, 401);
  const g = (await c.req('/api/app/design')).json; assert.equal(g.design.color, '#1a56db'); assert.equal(g.sections.length, 16);
  const design = { ...g.design, color: '#dc2626', header: 'light', announce_on: true, announce: 'Free delivery above ₹499', featured: [a, ob],
    sections: [{ id: 'why', on: true }, { id: 'featured', on: true }, { id: 'offer', on: true }, { id: 'reviews', on: true }, { id: 'new', on: true }], offer: { title: 'Diwali offer', text: 'Up to 50% off', link: '/s/bpay-store/c/cables' },
    reviews: [{ name: 'Rakib', text: 'Fast delivery <b>!</b>', stars: 4 }], banners: [{ img: 999999 }] };
  const r = await c.req('/api/app/design', { method: 'PUT', body: { design, pages: { about: 'We sell **original** accessories.<script>x</script>', returns: '- 7 day replace\n- No cash refund' } } });
  assert.equal(r.status, 200); assert.deepEqual(r.json.design.featured, [a]); assert.equal(r.json.design.banners.length, 0);
  const home = await anon.req('/s/bpay-store'); assert.equal(home.status, 200);
  const t = home.text; const pos = (s) => t.indexOf(s);
  // section order (headings, so hero copy naming a product cannot confuse the check)
  const hp = (s) => t.indexOf('>' + s + '<');
  assert.ok(hp('Why buy from us') > 0 && hp('Why buy from us') < hp('Featured') && hp('Featured') < pos('Diwali offer') && pos('Diwali offer') < hp('What customers say') && hp('What customers say') < pos('New arrivals'));
  assert.ok(t.includes('Free delivery above ₹499')); assert.ok(!t.includes('Not Mine')); assert.ok(t.includes('Fast delivery')); assert.ok(!t.includes('<b>!</b>'));
  assert.ok(!/<style|style="/.test(t)); assert.match(home.headers.get('content-security-policy'), /style-src 'self';/); assert.match(home.headers.get('content-security-policy'), /script-src 'self';/);
  const css = /href="(\/s\/bpay-store\/theme\.css\?v=[a-z0-9]+)"/.exec(t); assert.ok(css); const th = await anon.req(css[1]); assert.equal(th.status, 200); assert.match(th.text, /--pri:#dc2626/); assert.match(th.text, /--hbg:#ffffff/);
  const ab = await anon.req('/s/bpay-store/page/about'); assert.equal(ab.status, 200); assert.ok(ab.text.includes('<b>original</b>')); assert.ok(!ab.text.includes('<script>x'));
  assert.ok(home.text.includes('/s/bpay-store/page/returns')); assert.equal((await anon.req('/s/bpay-store/page/privacy')).status, 404);
  // other shop's store untouched
  const os = (await other.req('/api/app/me')).json.shop.slug; const oh = await anon.req('/s/' + os); assert.ok(!oh.text.includes('Diwali offer')); assert.ok(oh.text.includes('New arrivals'));
  assert.equal((await c.req('/api/app/design/reset', { method: 'POST' })).status, 200);
  assert.ok(!(await anon.req('/s/bpay-store')).text.includes('Diwali offer'));
  assert.ok((await c.req('/api/app/activity?type=settings')).json.rows.some((x) => x.action === 'store-design'));
});
