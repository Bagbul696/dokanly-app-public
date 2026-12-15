import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

const DAY = 86400e3;
const idOf = (b, slug) => b.env.DB.raw.prepare(`SELECT id FROM shops WHERE slug=?`).get(slug).id;
const untilOf = (b, slug) => b.env.DB.raw.prepare(`SELECT premium_until u FROM shops WHERE slug=?`).get(slug).u;
async function openPremium(b, o = {}) {
  const r = await b.owner.req('/api/owner/premium/settings', { method: 'POST', body: { prem_on: '1', prem_month: 49, prem_year: 499, prem_upi: 'bagbul@ybl', prem_upi_name: 'Bagbul', ...o } });
  assert.equal(r.status, 200, r.text);
}

test('premium: request → owner approves → premium_until = now+30d, ads hidden in app and store; yearly extends', async () => {
  const b = await bootPlatform(); await openPremium(b);
  const c = await signup(b, { slug: 'rahul-mobile' }); await item(c);
  const pg = await c.req('/api/app/premium'); assert.equal(pg.status, 200); assert.equal(pg.json.open, true);
  assert.equal(pg.json.price.month, 49); assert.equal(pg.json.price.year, 499); assert.equal(pg.json.plan.premium, false);
  assert.match(pg.json.pay.month.link, /^upi:\/\/pay\?pa=bagbul%40ybl&pn=Bagbul&am=49\.00&cu=INR/); assert.match(pg.json.pay.year.link, /am=499\.00/); assert.match(pg.json.pay.month.qr, /^<svg/);
  // free shop sees the house ad (app home + store footer)
  const ad1 = await c.req('/api/app/ads?place=home'); assert.ok(ad1.json.ad && ad1.json.ad.title, 'free shop gets a home ad');
  assert.match((await c.req('/s/rahul-mobile')).text, /class="dkad"/);
  const rq = await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '123456789012' } }); assert.equal(rq.status, 200, rq.text);
  assert.equal((await c.req('/api/app/premium')).json.requests[0].status, 'pending');
  const ol = await b.owner.req('/api/owner/premium'); assert.equal(ol.json.pending, 1); assert.equal(ol.json.requests[0].slug, 'rahul-mobile'); assert.equal(ol.json.requests[0].utr, '123456789012');
  const t0 = Date.now(); const ap = await b.owner.req('/api/owner/premium-requests/' + rq.json.id + '/approve', { method: 'POST', body: {} }); assert.equal(ap.status, 200, ap.text);
  const u = untilOf(b, 'rahul-mobile'); assert.ok(Math.abs(u - (t0 + 30 * DAY)) < 5000, 'premium_until ≈ now + 30 days');
  assert.equal((await b.owner.req('/api/owner/premium-requests/' + rq.json.id + '/approve', { method: 'POST', body: {} })).status, 400); // not twice
  const me = await c.req('/api/app/me'); assert.equal(me.json.plan.premium, true); assert.equal(me.json.plan.days_left, 30);
  assert.equal((await c.req('/api/app/ads?place=home')).json.ad, null); assert.equal((await c.req('/api/app/ads?place=bottom')).json.ad, null);
  assert.doesNotMatch((await c.req('/s/rahul-mobile')).text, /class="dkad"/);
  // a yearly request on top of an active plan extends it from the current end date
  const r2 = await c.req('/api/app/premium', { method: 'POST', body: { plan: 'year', utr: '223456789012' } }); assert.equal(r2.status, 200, r2.text);
  await b.owner.req('/api/owner/premium-requests/' + r2.json.id + '/approve', { method: 'POST', body: {} });
  assert.ok(Math.abs(untilOf(b, 'rahul-mobile') - (u + 365 * DAY)) < 5000);
  // reject path: shop sees the note
  const r3 = await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '323456789012' } });
  await b.owner.req('/api/owner/premium-requests/' + r3.json.id + '/reject', { method: 'POST', body: { note: 'UTR not found in my UPI app' } });
  const after = (await c.req('/api/app/premium')).json.requests[0]; assert.equal(after.status, 'rejected'); assert.equal(after.note, 'UTR not found in my UPI app');
});

test('premium: expiry is checked on every request; renew banner flag 3 days before; manual grant/extend/remove by owner', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'maa-tara' }); const id = idOf(b, 'maa-tara');
  const g = await b.owner.req('/api/owner/shops/' + id + '/premium', { method: 'POST', body: { days: 30 } }); assert.equal(g.status, 200);
  assert.equal((await c.req('/api/app/me')).json.plan.premium, true);
  b.env.DB.raw.prepare(`UPDATE shops SET premium_until=? WHERE id=?`).run(Date.now() + 2 * DAY, id);
  let p = (await c.req('/api/app/me')).json.plan; assert.equal(p.premium, true); assert.equal(p.renew_soon, true);
  b.env.DB.raw.prepare(`UPDATE shops SET premium_until=? WHERE id=?`).run(Date.now() + 10 * DAY, id);
  assert.equal((await c.req('/api/app/me')).json.plan.renew_soon, false);
  b.env.DB.raw.prepare(`UPDATE shops SET premium_until=? WHERE id=?`).run(Date.now() - 1000, id);
  p = (await c.req('/api/app/me')).json.plan; assert.equal(p.premium, false); assert.equal(p.expired_recently, true);
  assert.ok((await c.req('/api/app/ads?place=home')).json.ad, 'ads come back after expiry');
  // grant on an expired plan starts from now, not from the old date
  const t0 = Date.now(); await b.owner.req('/api/owner/shops/' + id + '/premium', { method: 'POST', body: { days: 7 } }); assert.ok(Math.abs(untilOf(b, 'maa-tara') - (t0 + 7 * DAY)) < 5000);
  assert.equal((await b.owner.req('/api/owner/shops/' + id + '/premium', { method: 'POST', body: { days: 0 } })).status, 400);
  await b.owner.req('/api/owner/shops/' + id + '/premium', { method: 'POST', body: { remove: true } }); assert.equal(untilOf(b, 'maa-tara'), null);
  // the platform owner's own shop counts as Premium (no ads) and cannot file a request
  assert.equal((await b.owner.req('/api/app/me')).json.plan.premium, true); assert.equal((await b.owner.req('/api/app/ads?place=home')).json.ad, null);
});

test('premium: UTR must be exactly 12 digits, one pending request at a time, a UTR cannot be reused; closed when owner UPI missing', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'hasan-kirana' });
  assert.equal((await c.req('/api/app/premium')).json.open, false); // no owner UPI yet
  assert.equal((await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '123456789012' } })).status, 400);
  await openPremium(b);
  for (const utr of ['12345678901', '1234567890123', '12345678901a', 'abcdefghijkl', '', null, 123]) {
    const r = await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr } }); assert.equal(r.status, 400, String(utr)); }
  assert.equal((await c.req('/api/app/premium', { method: 'POST', body: { plan: 'week', utr: '123456789012' } })).status, 400);
  assert.equal((await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '1234 5678 9012' } })).status, 200); // spaces tolerated
  assert.equal((await c.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '999999999999' } })).status, 400); // already pending
  const d = await signup(b, { slug: 'dipa-store' });
  assert.equal((await d.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '123456789012' } })).status, 400); // same UTR by another shop
  assert.equal((await b.owner.req('/api/app/premium', { method: 'POST', body: { plan: 'month', utr: '555555555555' } })).status, 400); // owner's own shop
  assert.equal((await b.owner.req('/api/owner/premium/settings', { method: 'POST', body: { prem_month: 49, prem_year: 499, prem_upi: 'not a upi' } })).status, 400);
});

test('premium: a shop can never approve itself or set its own premium', async () => {
  const b = await bootPlatform(); await openPremium(b); const c = await signup(b, { slug: 'self-try' });
  const rq = await c.req('/api/app/premium', { method: 'POST', body: { plan: 'year', utr: '123456789012' } }); assert.equal(rq.status, 200);
  for (const [p, body] of [['/api/owner/premium-requests/' + rq.json.id + '/approve', {}], ['/api/owner/shops/' + idOf(b, 'self-try') + '/premium', { days: 365 }], ['/api/owner/premium/settings', { prem_month: 1, prem_year: 1, prem_upi: 'x@ybl' }], ['/api/owner/ads', { title: 'x', places: ['home'] }]]) {
    assert.equal((await c.req(p, { method: 'POST', body })).status, 404, p); }
  assert.equal((await c.req('/api/owner/premium')).status, 404);
  await c.req('/api/app/settings', { method: 'PUT', body: { premium_until: Date.now() + 1e12 } });
  assert.equal(untilOf(b, 'self-try'), null); assert.equal((await c.req('/api/app/me')).json.plan.premium, false);
  assert.equal((await c.req('/api/app/settings', { method: 'PUT', body: { hide_credit: '1' } })).status, 400); // Premium only
  assert.equal((await b.client().req('/api/app/premium')).status, 401);
});

test('themes: free shop limited to Modern Minimal + Multi-Purpose, a premium theme already applied keeps working (grandfathered); Premium unlocks all 5', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'free-shop' }); await item(c);
  assert.equal((await c.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'dark-premium' } })).status, 403);
  assert.equal((await c.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'modern-minimal' } })).status, 200);
  const g = (await c.req('/api/app/design')).json; const D = { ...g.design, theme: 'colorful-bazaar' };
  assert.equal((await c.req('/api/app/design', { method: 'PUT', body: { design: D } })).status, 403); // full save cannot sneak a locked theme in
  // grandfather: shop had Bazaar applied before v1.6
  const sid = idOf(b, 'free-shop'); const cur = JSON.parse(b.env.DB.raw.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='store_design'`).get(sid).v);
  b.env.DB.raw.prepare(`UPDATE shop_settings SET v=? WHERE shop_id=? AND k='store_design'`).run(JSON.stringify({ ...cur, theme: 'colorful-bazaar' }), sid);
  assert.match((await c.req('/s/free-shop')).text, /\/st\/colorful-bazaar\.css/);
  const g2 = (await c.req('/api/app/design')).json; assert.equal(g2.design.theme, 'colorful-bazaar');
  assert.equal((await c.req('/api/app/design', { method: 'PUT', body: { design: { ...g2.design, color: '#059669' } } })).status, 200); // other edits still save
  assert.equal((await c.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'colorful-bazaar' } })).status, 200); // re-applying its own theme is fine
  assert.match((await c.req('/s/free-shop')).text, /\/st\/colorful-bazaar\.css/);
  assert.equal((await c.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'maroon-gold' } })).status, 403);
  await b.owner.req('/api/owner/shops/' + sid + '/premium', { method: 'POST', body: { days: 30 } });
  for (const th of ['dark-premium', 'maroon-gold', 'multi-purpose', 'colorful-bazaar']) assert.equal((await c.req('/api/app/design/theme', { method: 'PUT', body: { theme: th } })).status, 200, th);
  // Premium can hide the credit on store + bill
  await setShop(c, { hide_credit: '1' }); assert.doesNotMatch((await c.req('/s/free-shop')).text, /Made with/);
});

test('ads: never on bill print page, checkout, cart or track; only browse pages of free shops; clicks + impressions counted', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'ad-shop' }); const ia = await item(c);
  await setShop(c, { upi_id: '9876543210@ybl', cod_on: '1' });
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'cash' } }); assert.equal(bill.status, 200);
  const bp = (await b.client().req('/b/' + bill.json.token)).text; assert.doesNotMatch(bp, /dkad|\/ad\/\d/); assert.match(bp, /Made with Dokanly/);
  for (const p of ['/s/ad-shop/checkout', '/s/ad-shop/cart', '/s/ad-shop/track']) assert.doesNotMatch((await b.client().req(p)).text, /dkad|\/ad\/\d/, p);
  const home = (await b.client().req('/s/ad-shop')).text; const m = /href="\/ad\/(\d+)"/.exec(home); assert.ok(m, 'store home shows the footer ad');
  assert.match((await b.client().req('/s/ad-shop/p/' + ia)).text, /class="dkad"/);
  const before = b.env.DB.raw.prepare(`SELECT impressions, clicks FROM ads WHERE id=?`).get(Number(m[1]));
  const go = await b.client().req('/ad/' + m[1]); assert.equal(go.status, 302); assert.equal(go.headers.get('location'), '/');
  const after = b.env.DB.raw.prepare(`SELECT impressions, clicks FROM ads WHERE id=?`).get(Number(m[1])); assert.equal(after.clicks, before.clicks + 1); assert.ok(after.impressions >= 2);
  // owner ads manager: list with counters, create, switch off, bad link refused
  const L = await b.owner.req('/api/owner/ads'); assert.equal(L.status, 200); assert.equal(L.json.ads.length, 2); assert.equal(L.json.adsense.enabled, false);
  assert.equal((await b.owner.req('/api/owner/ads', { method: 'POST', body: { title: 'x', link: 'javascript:alert(1)', places: ['home'] } })).status, 400);
  for (const a of L.json.ads) await b.owner.req('/api/owner/ads/' + a.id, { method: 'PUT', body: { active: false } });
  assert.doesNotMatch((await b.client().req('/s/ad-shop')).text, /class="dkad"/); assert.equal((await c.req('/api/app/ads?place=home')).json.ad, null);
  const n = await b.owner.req('/api/owner/ads', { method: 'POST', body: { title: 'B Pay recharge', body: 'Mobile recharge at BAGBUL SHOPS', link: 'https://example.com', places: ['home', 'store'] } }); assert.equal(n.status, 200);
  const ha = (await c.req('/api/app/ads?place=home')).json.ad; assert.equal(ha.title, 'B Pay recharge'); assert.equal(ha.ext, true);
  assert.equal((await b.client().req('/ad/' + n.json.id)).headers.get('location'), 'https://example.com');
  assert.equal((await b.owner.req('/api/owner/adsense', { method: 'POST', body: { client: '<script>' } })).status, 400);
  assert.doesNotMatch(home, /googlesyndication|adsbygoogle/);
});

test('per-shop UPI: bill link carries the shop UPI + exact amount (due or UPI bill), QR on bill page, toggle off hides it', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'upi-shop', shop_name: 'Maa Tara Store' }); const ia = await item(c, { sell_price: 150, stock: 50 });
  // no UPI set → nothing
  let r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'due', customer_name: 'Ramesh' } }); assert.equal(r.json.upi_link, '');
  await setShop(c, { upi_id: '9876543210@ybl', upi_name: 'Maa Tara' });
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 2 }], pay_mode: 'due', paid: 100, customer_name: 'Ramesh' } }); assert.equal(r.status, 200, r.text);
  assert.equal(r.json.due, 200); assert.equal(r.json.upi_amount, 200);
  const u = new URL(r.json.upi_link.replace('upi://pay', 'https://x/pay')); assert.equal(u.searchParams.get('pa'), '9876543210@ybl'); assert.equal(u.searchParams.get('am'), '200.00'); assert.equal(u.searchParams.get('pn'), 'Maa Tara'); assert.equal(u.searchParams.get('cu'), 'INR');
  const page = (await b.client().req('/b/' + r.json.token)).text; assert.match(page, /class="bupi"/); assert.match(page, /Scan &amp; pay ₹200/); assert.match(page, /href="upi:\/\/pay\?pa=9876543210%40ybl&amp;pn=Maa%20Tara&amp;am=200\.00/);
  const v = await c.req('/api/app/bills/' + r.json.id); assert.equal(v.json.upi_link, r.json.upi_link);
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'upi' } }); assert.match(r.json.upi_link, /am=150\.00/);
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'cash' } }); assert.equal(r.json.upi_link, ''); // paid in cash: nothing to pay
  assert.doesNotMatch((await b.client().req('/b/' + r.json.token)).text, /class="bupi"/);
  await setShop(c, { bill_upi_qr: '0' });
  r = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'due', customer_name: 'Ramesh' } }); assert.equal(r.json.upi_link, ''); assert.doesNotMatch((await b.client().req('/b/' + r.json.token)).text, /class="bupi"/);
  assert.equal(b.I.billUpiAmount({ status: 'void', due: 50, total: 50 }), 0);
});
