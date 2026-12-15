import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

// v2.2.0 Part A: bill stamp, Google review QR, storefront polish (real-deal hero, category counts, no language pill).
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
async function bill(c, body) { const r = await c.req('/api/app/bills', { method: 'POST', body }); assert.equal(r.status, 200, r.text); return r.json; }

test('bill stamp: round/rect print on thermal + A4, off hides, bad style refused', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'stamp-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 120, mrp: 429, stock: 9 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' });
  // no stamp image yet -> nothing prints
  assert.doesNotMatch((await anon.req('/b/' + bl.token)).text, /bstamp/);
  const img = (await c.req('/api/app/images', { method: 'POST', body: { data: PNG } })).json.id;
  const imgR = (await c.req('/api/app/images', { method: 'POST', body: { data: PNG } })).json.id;
  await setShop(c, { bill_stamp: 'round', bill_stamp_img: String(img), bill_stamp_img_rect: String(imgR) });
  assert.match((await anon.req('/b/' + bl.token)).text, new RegExp('bstamp round" src="/img/' + img));
  assert.match((await anon.req('/i/' + bl.token)).text, /bstamp round/);
  await setShop(c, { bill_stamp: 'rect' });
  assert.match((await anon.req('/b/' + bl.token)).text, new RegExp('bstamp rect" src="/img/' + imgR));
  await setShop(c, { bill_stamp: 'off' });
  assert.doesNotMatch((await anon.req('/b/' + bl.token)).text, /bstamp/);
  assert.equal((await c.req('/api/app/settings', { method: 'PUT', body: { bill_stamp: 'triangle' } })).status, 400);
});

test('google review QR: only with owner https link + toggle on', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'review-shop' }); const anon = b.client();
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 120, mrp: 429, stock: 9 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' });
  assert.doesNotMatch((await anon.req('/b/' + bl.token)).text, /Rate us on Google/);
  await setShop(c, { google_review_link: 'https://g.page/r/test/review', review_qr_on: '1' });
  const page = await anon.req('/b/' + bl.token);
  assert.match(page.text, /Rate us on Google/);
  assert.match(page.text, /breview/);
  await setShop(c, { review_qr_on: '0' });
  assert.doesNotMatch((await anon.req('/b/' + bl.token)).text, /Rate us on Google/);
  assert.equal((await c.req('/api/app/settings', { method: 'PUT', body: { google_review_link: 'http://x.example' } })).status, 400);
});

test('storefront polish: real top-deal hero, category item counts, no language pill, no track box', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'polish-shop' }); const anon = b.client();
  await item(c, { name: '85W Cable', sell_price: 120, mrp: 429, stock: 9 });
  const home = await anon.req('/s/polish-shop');
  assert.equal(home.status, 200);
  assert.match(home.text, /Up to 72% OFF/);
  assert.match(home.text, /85W Cable from ₹120/);
  assert.match(home.text, /<small>\d+ items<\/small>/);
  assert.doesNotMatch(home.text, /langt/);
  assert.doesNotMatch(home.text, /Track your order/);
  // Fashion theme: real top deal by default; owner hero text wins when set
  const g = (await c.req('/api/app/design')).json;
  let r = await c.req('/api/app/design', { method: 'PUT', body: { design: { ...g.design, theme: 'fashion' } } });
  assert.equal(r.status, 200, r.text);
  const fh = await anon.req('/s/polish-shop');
  assert.match(fh.text, /<h1>Up to 72% OFF<\/h1>/);
  r = await c.req('/api/app/design', { method: 'PUT', body: { design: { ...g.design, theme: 'fashion', hero_headline: 'Winter Sale Live', hero_sub: 'Warm styles inside' } } });
  assert.equal(r.status, 200, r.text);
  const fh2 = await anon.req('/s/polish-shop');
  assert.match(fh2.text, /Winter Sale Live/);
  assert.doesNotMatch(fh2.text, /<h1>Up to 72% OFF<\/h1>/);
});

test('A4 invoice carries the UPI pay QR when money is due', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'a4upi-shop' }); const anon = b.client();
  await setShop(c, { upi_id: '9876543210@ybl' });
  const i1 = await item(c, { name: 'Cable', sell_price: 300, mrp: 0, stock: 5 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'due', customer_name: 'Rahim', paid: 100 });
  const inv = await anon.req('/i/' + bl.token);
  assert.match(inv.text, /Scan &amp; pay ₹200/);
  const paid = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' });
  assert.doesNotMatch((await anon.req('/i/' + paid.token)).text, /Scan &amp; pay/);
});
