import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item } from './helpers.mjs';

// v2.0.0 slow-net hotfix: SW resilience, business-create retry safety, offline bill queueing

test('sw: no atomic addAll; per-asset caching, shell precache, pages-v18 kept', async () => {
  const b = await boot();
  const sw = (await b.client().req('/sw.js')).text;
  assert.doesNotMatch(sw, /addAll/);
  assert.match(sw, /const PC = 'pages-v18'/);
  assert.match(sw, /allSettled/);
  assert.match(sw, /precacheShell/);
  assert.match(sw, /putOk\(pc, '\/app'\)/);
  assert.match(sw, /__CORE__|CORE = \[/);
  assert.match(sw, /\/offline\.html/);
  assert.match(sw, /app\.js\?v=/);
  assert.match(sw, /ignoreSearch: true/); // any-version asset fallback when the network fails
  assert.match(sw, /'precache'/); // app can ask the SW to finish caching after login
});

test('app.js: write timeouts, uncertain saves, busy forms, offline bill queue', async () => {
  const b = await boot();
  const js = (await b.client().req('/app.js')).text;
  assert.match(js, /read \? 20000 : 60000/); // writes get a generous deadline instead of hanging forever
  assert.match(js, /uncertain: true/);
  assert.match(js, /form\.dataset\.busy/); // double-tap guard
  assert.match(js, /Saving… please wait/);
  assert.match(js, /client_ref/); // bill idempotency ref
  assert.match(js, /bill saved on this phone\. It will send automatically/); // offline queue on save failure
  assert.match(js, /Creating… please wait \(slow net can take a minute\)/);
  assert.match(js, /Slow connection — the business was not created yet\. Tap Try again\./);
  assert.match(js, /sget\('bizlist'\)/); // businesses screen opens from the saved copy on slow net
  assert.match(js, /postMessage\('precache'\)/);
});

test('business create: same-name retry returns the same shop, different name creates a new one', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v27-biz' });
  const first = await c.req('/api/app/business/create', { method: 'POST', body: { name: 'Garments Shop' } });
  assert.equal(first.status, 200, first.text); assert.ok(first.json.id);
  const retry = await c.req('/api/app/business/create', { method: 'POST', body: { name: '  garments   shop ' } });
  assert.equal(retry.status, 200, retry.text);
  assert.equal(retry.json.id, first.json.id);
  assert.equal(retry.json.existing, true);
  let list = await c.req('/api/app/business/list');
  assert.equal(list.json.businesses.length, 2, 'retry must not duplicate the shop');
  const other = await c.req('/api/app/business/create', { method: 'POST', body: { name: 'Mobile Shop' } });
  assert.equal(other.status, 200, other.text); assert.notEqual(other.json.id, first.json.id);
  list = await c.req('/api/app/business/list');
  assert.equal(list.json.businesses.length, 3);
  assert.ok(list.json.businesses.some((x) => x.id === other.json.id), 'new business appears in the list/switcher source');
  const me = await c.req('/api/app/me');
  assert.equal(me.json.businesses.length, 3, 'switcher data includes the new business');
});

test('bill client_ref: retry returns the same bill, stock moves once', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v27-bill' });
  const id = await item(c, { name: 'Cable', sell_price: 100, buy_price: 40, stock: 10 });
  const ref = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
  const body = { items: [{ product_id: id, qty: 2 }], pay_mode: 'cash', client_ref: ref };
  const first = await c.req('/api/app/bills', { method: 'POST', body });
  assert.equal(first.status, 200, first.text); assert.equal(first.json.total, 200);
  const retry = await c.req('/api/app/bills', { method: 'POST', body });
  assert.equal(retry.status, 200, retry.text);
  assert.equal(retry.json.id, first.json.id);
  assert.equal(retry.json.no, first.json.no);
  assert.equal(retry.json.existing, true);
  const after = await c.req('/api/app/items/' + id);
  assert.equal(after.json.item.stock, 8, 'stock deducted once, not twice');
  const bills = await c.req('/api/app/bills');
  assert.equal(bills.json.bills.length, 1, 'only one bill exists after the retry');
  const second = await c.req('/api/app/bills', { method: 'POST', body: { ...body, client_ref: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7' } });
  assert.equal(second.status, 200, second.text); assert.notEqual(second.json.id, first.json.id);
  const after2 = await c.req('/api/app/items/' + id);
  assert.equal(after2.json.item.stock, 6, 'a different ref is a genuinely new bill');
});

// ---- App Store fixes (owner owns all, Buy QR, Open buttons, Admin 3-in-1)

test('app store: platform owner owns every app free, install/toggle without buying', async () => {
  const b = await bootPlatform(); const own = b.owner;
  const r = await own.req('/api/app/apps');
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.is_owner, true);
  assert.equal(r.json.apps.length, 20);
  for (const a of r.json.apps) { assert.equal(a.owned, true, a.id + ' owned'); assert.ok(a.open, a.id + ' has an Open target'); }
  const pg = r.json.apps.find((a) => a.id === 'payment-gateway');
  assert.equal(pg.owner_free, true); assert.equal(pg.price, 499);
  const inst = await own.req('/api/app/apps/payment-gateway/install', { method: 'POST', body: {} });
  assert.equal(inst.status, 200, inst.text);
  const off = await own.req('/api/app/apps/payment-gateway/toggle', { method: 'POST', body: { enabled: false } });
  assert.equal(off.status, 200, off.text);
  assert.equal(off.json.apps.find((a) => a.id === 'payment-gateway').enabled, false);
  const on = await own.req('/api/app/apps/payment-gateway/toggle', { method: 'POST', body: { enabled: true } });
  assert.equal(on.json.apps.find((a) => a.id === 'payment-gateway').enabled, true);
  const buy = await own.req('/api/app/apps/payment-gateway/buy', { method: 'POST', body: { utr: '123456789012' } });
  assert.equal(buy.status, 400); assert.match(buy.json.error, /already own/);
  // the owner's second business owns everything too
  const nb = await own.req('/api/app/business/create', { method: 'POST', body: { name: 'Owner Second' } });
  await own.req('/api/app/business/switch', { method: 'POST', body: { shop_id: nb.json.id } });
  const r2 = await own.req('/api/app/apps');
  assert.equal(r2.json.is_owner, true);
  assert.ok(r2.json.apps.every((a) => a.owned), 'second business owns all apps');
});

test('app store: Open mapping covers every catalogue app with a real screen or sheet', async () => {
  const { I } = await boot();
  const routes = new Set(['home', 'items', 'bill', 'bills', 'history', 'purchase', 'parties', 'orders', 'reports', 'store', 'store/design', 'coupons', 'staff', 'deadstock', 'businesses', 'payments', 'apps', 'expenses', 'returns', 'warranties', 'stocktools', 'suppliers', 'delivery', 'offers', 'customers', 'emi', 'market', 'aitools', 'backup', 'notifications', 'tools', 'records', 'webhooks', 'coins', 'bakicollect', 'help', 'settings', 'labels', 'import', 'bin', 'activity', 'premium', 'invite']);
  for (const id of I.STORE_APP_IDS) {
    const t = I.APP_OPEN[id]; assert.ok(t, id + ' has an Open target');
    const dest = t.startsWith('sheet:') ? t.slice(6) : t;
    assert.ok(routes.has(dest), id + ' -> ' + t + ' is a real screen');
  }
  assert.equal(I.APP_OPEN['delivery-app'], 'delivery');
  assert.equal(I.APP_OPEN['payment-gateway'], 'payments');
  assert.equal(I.APP_OPEN['coupon-app'], 'coupons');
  assert.equal(I.APP_OPEN['bcoin-loyalty'], 'coins');
  assert.equal(I.APP_OPEN['pdf-invoice'], 'settings');
  assert.equal(I.APP_OPEN['seo-app'], 'store');
  assert.equal(I.APP_OPEN['whatsapp-chat'], 'store');
  assert.equal(I.APP_OPEN['email-marketing'], 'webhooks');
});

test('app store: buy QR payload, setup-pending state, approve unlocks', async () => {
  const b = await bootPlatform(); const own = b.owner;
  const c = await signup(b, { slug: 'v27-buyer' });
  let r = await c.req('/api/app/apps');
  assert.equal(r.json.pay_ready, false, 'no UPI set yet');
  const pg0 = r.json.apps.find((a) => a.id === 'payment-gateway');
  assert.equal(pg0.owned, false); assert.equal(pg0.pay, undefined);
  const blocked = await c.req('/api/app/apps/payment-gateway/buy', { method: 'POST', body: { utr: '123456789012' } });
  assert.equal(blocked.status, 400); assert.match(blocked.json.error, /being set up/);
  const inst = await c.req('/api/app/apps/payment-gateway/install', { method: 'POST', body: {} });
  assert.equal(inst.status, 402, 'non-owner cannot install before buying');
  // owner sets the receiving UPI from Admin -> Apps (same stored value as Premium)
  const set = await own.req('/api/owner/apps', { method: 'PUT', body: { pay_upi: 'testpay@okbank', pay_upi_name: 'Dokanly Test' } });
  assert.equal(set.status, 200, set.text);
  const prem = await own.req('/api/owner/premium');
  assert.equal(prem.json.settings.prem_upi, 'testpay@okbank', 'Premium tab sees the same UPI');
  r = await c.req('/api/app/apps');
  assert.equal(r.json.pay_ready, true);
  const pg = r.json.apps.find((a) => a.id === 'payment-gateway');
  assert.ok(pg.pay && pg.pay.link.startsWith('upi://pay?'), 'pay link present');
  assert.match(pg.pay.link, /pa=testpay%40okbank/);
  assert.match(pg.pay.link, /am=499\.00/);
  assert.match(pg.pay.link, /tn=Dokanly%20app%20Payment%20Gateway/);
  assert.match(pg.pay.qr, /<svg/); assert.match(pg.pay.qr, /UPI QR code/);
  const buy = await c.req('/api/app/apps/payment-gateway/buy', { method: 'POST', body: { utr: '123456789012' } });
  assert.equal(buy.status, 200, buy.text); assert.equal(buy.json.status, 'pending');
  r = await c.req('/api/app/apps');
  assert.ok(r.json.purchases.some((p) => p.app_id === 'payment-gateway' && p.status === 'pending'), 'card can show Waiting for approval');
  const appr = await own.req('/api/owner/apps/purchases/' + buy.json.id + '/approve', { method: 'POST', body: {} });
  assert.equal(appr.status, 200, appr.text);
  r = await c.req('/api/app/apps');
  const after = r.json.apps.find((a) => a.id === 'payment-gateway');
  assert.equal(after.owned, true); assert.equal(after.installed, true); assert.equal(after.enabled, true);
});

test('admin apps: price + availability save reflects in App Store, then restores', async () => {
  const b = await bootPlatform(); const own = b.owner;
  const c = await signup(b, { slug: 'v27-prices' });
  await own.req('/api/owner/apps', { method: 'PUT', body: { pay_upi: 'testpay@okbank', pay_upi_name: 'Dokanly Test' } });
  const put = await own.req('/api/owner/apps', { method: 'PUT', body: { prices: { 'seo-app': 111 }, off: ['popup-offer'] } });
  assert.equal(put.status, 200, put.text);
  let r = await c.req('/api/app/apps');
  assert.equal(r.json.apps.find((a) => a.id === 'seo-app').price, 111);
  assert.equal(r.json.apps.find((a) => a.id === 'seo-app').pay.link.includes('am=111.00'), true, 'QR amount follows the new price');
  assert.equal(r.json.apps.find((a) => a.id === 'popup-offer').available, false);
  const buyOff = await c.req('/api/app/apps/popup-offer/buy', { method: 'POST', body: { utr: '999888777666' } });
  assert.equal(buyOff.status, 400); assert.match(buyOff.json.error, /not available/);
  const ownApps = await own.req('/api/owner/apps');
  assert.equal(ownApps.json.pay_upi, 'testpay@okbank'); assert.equal(ownApps.json.pay_ready, true);
  // restore test values
  await own.req('/api/owner/apps', { method: 'PUT', body: { prices: {}, off: [], pay_upi: '', pay_upi_name: '' } });
  r = await c.req('/api/app/apps');
  assert.equal(r.json.apps.find((a) => a.id === 'seo-app').price, 299);
  assert.equal(r.json.apps.find((a) => a.id === 'popup-offer').available, true);
  assert.equal(r.json.pay_ready, false, 'test UPI cleared back to empty');
});

test('app store UI: Open buttons, QR modal, waiting state, admin links shipped', async () => {
  const b = await bootPlatform();
  const js = (await b.client().req('/app.js')).text;
  assert.match(js, /Manage app prices \(Owner Panel\)/);
  assert.match(js, /Waiting for approval/);
  assert.match(js, /Payments are being set up — try again soon\./);
  assert.match(js, /Scan to pay/);
  assert.match(js, /data-copyupi/);
  assert.match(js, /data-aopen/);
  assert.match(js, /Free for you/);
  assert.match(js, /App purchase approvals/);
  assert.match(js, /App payment UPI/);
  assert.match(js, /\/owner#apps/);
  assert.match(js, /bizcorner/); // corner business-switch button in the header
  assert.match(js, /data-act="bizswitch"/);
  assert.match(js, /Switch business/);
  assert.match(js, /Now open:/);
  const css = (await b.client().req('/app.css')).text;
  assert.match(css, /\.bar \.bizcorner/);
  assert.match(css, /@media\(min-width:480px\)\{\.bar \.biznm\{display:inline\}\}/);
  assert.equal((await b.client().req('/ownerpanel.js', { raw: true })).status, 404); // v2.0.4: owner scripts are platform-only
  const op = (await b.owner.req('/ownerpanel.js')).text;
  assert.match(op, /1\. App payment UPI/);
  assert.match(op, /2\. App prices/);
  assert.match(op, /3\. App purchase approvals/);
  assert.match(op, /pay_upi/);
});
