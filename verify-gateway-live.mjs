// Post-deploy live verify for Dokanly payment gateway v2.0.6.
// Creates a THROWAWAY shop, enables Free QR, places an order, starts payment,
// simulates the bank alert, and checks the order auto-marks Paid.
// Also checks BAGBUL SHOPS storefront is intact (read-only).
// Run: node verify-gateway-live.mjs   (needs network; uses setup code from test/test-state)
import fs from 'node:fs';
const BASE = 'https://dokanlyapp.pages.dev';
const code = fs.readFileSync(new URL('./test/test-state/setup-code.txt', import.meta.url), 'utf8').trim();
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 200) }; } };
const fail = (m) => { console.error('FAIL:', m); process.exit(1); };
const ok = (m) => console.log('PASS:', m);

// 1. server version + auth config live
const cfg = await j(await fetch(BASE + '/api/auth/config'));
if (!cfg || cfg.ok !== true) fail('auth/config not live: ' + JSON.stringify(cfg));
ok('/api/auth/config live');

// 2. throwaway shop signup (setup-gated)
const mob = '9' + String(Date.now()).slice(-9);
let r = await fetch(BASE + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shop_name: 'ZZ Gateway Test', owner_name: 'Owner', mobile: mob, slug: 'zz-gateway-' + mob.slice(-6), password: 'TestPass123', confirm: 'TestPass123' }) });
let d = await j(r);
if (!d.ok) fail('signup: ' + JSON.stringify(d));
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const H = { 'content-type': 'application/json', cookie };
ok('throwaway shop created ' + mob);

const me = await j(await fetch(BASE + '/api/app/me', { headers: H }));
if (me.version !== '2.0.6') fail('version is ' + me.version + ' (expected 2.0.6 — deploy not live yet)');
ok('server v2.0.6 live');
const slug = me.shop.slug;

// 3. enable Free QR
d = await j(await fetch(BASE + '/api/app/settings', { method: 'PUT', headers: H, body: JSON.stringify({ upi_id: 'zztest@ybl', upi_name: 'ZZ Gateway Test', pay_method: 'freeqr' }) }));
if (!d.ok) fail('settings: ' + JSON.stringify(d));
d = await j(await fetch(BASE + '/api/app/items', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Gateway Test Item', category: 'test', buy_price: 50, sell_price: 100, mrp: 100, stock: 5 }) }));
if (!d.ok) fail('product: ' + JSON.stringify(d));
const pid = d.id;
ok('Free QR on, product added');

// 4. customer order + pay-start
const addr = { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal', method: 'upi', items: [{ id: pid, qty: 1 }] };
d = await j(await fetch(BASE + `/api/s/${slug}/order`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(addr) }));
if (!d.ok) fail('order: ' + JSON.stringify(d));
const token = d.token;
d = await j(await fetch(BASE + `/api/s/${slug}/pay-start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) }));
if (!d.ok || d.provider !== 'freeqr') fail('pay-start: ' + JSON.stringify(d));
if (!(d.amount_pay > 100 && d.amount_pay < 101)) fail('amount not paise-tagged: ' + d.amount_pay);
if (!String(d.upi_link).startsWith('upi://pay?')) fail('no UPI link');
ok('pay-start: unique amount ₹' + d.amount_pay + ', UPI link ready');
const attempt = d.attempt_id, amt = d.amount_pay.toFixed(2);

// 5. order page shows pay box (UPI Apps button + QR)
const page = await (await fetch(BASE + '/o/' + token)).text();
if (!page.includes('Pay with UPI Apps')) fail('order page missing UPI Apps button');
ok('order page shows Pay with UPI Apps + QR');

// 6. simulate bank alert → auto Paid
d = await j(await fetch(BASE + '/api/app/pay/paste-alert', { method: 'POST', headers: H, body: JSON.stringify({ text: `Rs.${amt} credited to your A/c XX1234 by UPI. UTR 412345678901 -SBI`, sender: 'VM-SBIINB' }) }));
if (!d.matched) fail('alert not matched: ' + JSON.stringify(d));
d = await j(await fetch(BASE + `/api/s/${slug}/pay-status?attempt=${attempt}`));
if (!d.paid) fail('pay-status not paid: ' + JSON.stringify(d));
const orders = await j(await fetch(BASE + '/api/app/orders', { headers: H }));
const o = (orders.orders || []).find((x) => x.token === token);
if (!o || o.pay_status !== 'paid' || o.status !== 'confirmed') fail('order not auto-confirmed: ' + JSON.stringify(o));
ok('alert matched → Payment Successful → order auto-confirmed');

// 7. duplicate alert rejected
d = await j(await fetch(BASE + '/api/app/pay/paste-alert', { method: 'POST', headers: H, body: JSON.stringify({ text: `Rs.${amt} credited to your A/c XX1234 by UPI. UTR 412345678901 -SBI`, sender: 'VM-SBIINB' }) }));
if (d.status !== 'duplicate') fail('duplicate not rejected: ' + JSON.stringify(d));
ok('duplicate alert rejected');

// 8. BAGBUL SHOPS intact (read-only)
const store = await (await fetch(BASE + '/s/bagbul-shops')).text();
if (!store.includes('BAGBUL')) fail('BAGBUL SHOPS storefront not loading');
ok('BAGBUL SHOPS storefront loads');
console.log('\nALL LIVE CHECKS PASSED');
