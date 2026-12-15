import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item } from './helpers.mjs';
const DAY = 86400e3; const IST = 5.5 * 3600e3;

test('history date filters: today / 7 days / month / all / custom (inclusive, swapped, bad input) + type list', async () => {
  const { I } = await boot(); const t = Date.parse('2026-10-31T06:00:00Z'); // 11:30 IST
  const ds = Date.parse('2026-10-31T00:00:00Z') - IST;
  assert.deepEqual(I.historyRange({ range: 'today' }, t), { ok: true, range: 'today', from: ds, to: ds + DAY });
  assert.equal(I.historyRange({ range: 'week' }, t).from, ds - 6 * DAY);
  assert.equal(I.historyRange({ range: 'month' }, t).from, Date.parse('2026-10-01T00:00:00Z') - IST);
  assert.equal(I.historyRange({}, t).range, 'month');
  assert.equal(I.historyRange({ range: 'all' }, t).from, 0);
  const c = I.historyRange({ range: 'custom', from: '2026-10-20', to: '2026-10-10' }, t);
  assert.equal(c.from, Date.parse('2026-10-10T00:00:00Z') - IST); assert.equal(c.to, Date.parse('2026-10-21T00:00:00Z') - IST);
  const one = I.historyRange({ range: 'custom', from: '2026-10-05' }, t); assert.equal(one.to - one.from, DAY);
  assert.equal(I.historyRange({ range: 'custom', from: '2026-13-45' }, t).ok, false);
  assert.equal(I.historyRange({ range: 'custom', from: 'x', to: "1' OR 1=1" }, t).ok, false);
  assert.equal(I.historyRange({ range: 'custom', from: '2024-01-01', to: '2026-10-01' }, t).ok, false);
  assert.equal(I.historyRange({ range: 'year; drop' }, t).ok, false);
  assert.deepEqual(I.historyTypes('sale,bogus,payment,sale'), ['sale', 'payment']);
  assert.deepEqual(I.historyTypes(''), ['sale', 'purchase', 'payment', 'order']);
  assert.deepEqual(I.historyTypes('<script>'), ['sale', 'purchase', 'payment', 'order']);
});

test('history API: sales + purchases + payments in one timeline, type/search/date filters, shop isolation', async () => {
  const b = await bootPlatform(); const A = await signup(b); const B = await signup(b);
  const ia = await item(A, { stock: 10 });
  assert.equal((await A.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 1 }], pay_mode: 'due', customer_name: 'Ramesh', phone: '9800011111' } })).status, 200);
  assert.equal((await A.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: ia, qty: 2 }], pay_mode: 'cash', customer_name: 'Sohel' } })).status, 200);
  assert.equal((await A.req('/api/app/stock-in', { method: 'POST', body: { product_id: ia, qty: 5, buy_price: 50, supplier_name: 'Kolkata Wholesale' } })).status, 200);
  const ram = (await A.req('/api/app/parties?type=customer')).json.parties.find((p) => p.name === 'Ramesh');
  assert.equal((await A.req('/api/app/parties/' + ram.id + '/pay', { method: 'POST', body: { amount: 100 } })).status, 200);
  const h = (await A.req('/api/app/history?range=today')).json;
  assert.deepEqual(h.rows.map((r) => r.type).sort(), ['payment', 'purchase', 'sale', 'sale']);
  assert.ok(h.rows.every((r, i) => !i || h.rows[i - 1].at >= r.at), 'newest first');
  assert.equal(h.totals.sale.n, 2); assert.equal(h.totals.sale.amount, 149 * 3); assert.equal(h.totals.purchase.amount, 250); assert.equal(h.totals.payment.amount, 100);
  const sale = h.rows.find((r) => r.type === 'sale' && r.title === 'Ramesh'); assert.match(sale.href, /^#billview\/\d+$/);
  assert.match(h.rows.find((r) => r.type === 'payment').href, /^#party\/\d+$/); assert.match(h.rows.find((r) => r.type === 'purchase').href, /^#item\/\d+$/);
  const only = (await A.req('/api/app/history?range=today&types=sale')).json; assert.deepEqual([...new Set(only.rows.map((r) => r.type))], ['sale']);
  const two = (await A.req('/api/app/history?range=today&types=purchase,payment')).json; assert.deepEqual(two.rows.map((r) => r.type).sort(), ['payment', 'purchase']);
  const q = (await A.req('/api/app/history?range=all&q=ramesh')).json; assert.deepEqual(q.rows.map((r) => r.type).sort(), ['payment', 'sale']);
  const qp = (await A.req('/api/app/history?range=all&q=98000111')).json; assert.ok(qp.rows.some((r) => r.title === 'Ramesh'));
  const qn = (await A.req('/api/app/history?range=all&types=sale&q=' + encodeURIComponent('#' + sale.ref.slice(1)))).json; assert.deepEqual(qn.rows.map((r) => r.id), [sale.id]);
  const qw = (await A.req('/api/app/history?range=all&q=kolkata')).json; assert.deepEqual(qw.rows.map((r) => r.type), ['purchase']);
  const qx = (await A.req('/api/app/history?range=all&q=' + encodeURIComponent("%' OR 1=1 --"))).json; assert.equal(qx.rows.length, 0);
  const y = new Date(Date.now() + IST - DAY).toISOString().slice(0, 10);
  assert.equal((await A.req('/api/app/history?range=custom&from=' + y + '&to=' + y)).json.rows.length, 0);
  assert.equal((await A.req('/api/app/history?range=nope')).status, 400);
  assert.equal((await A.req('/api/app/history?range=custom&from=bad')).status, 400);
  // deleted bill leaves History (it is in the Recycle bin)
  assert.equal((await A.req('/api/app/bills/' + sale.id, { method: 'DELETE' })).status, 200);
  assert.ok(!(await A.req('/api/app/history?range=all&types=sale')).json.rows.some((r) => r.id === sale.id));
  // isolation + auth
  assert.equal((await B.req('/api/app/history?range=all')).json.rows.length, 0);
  assert.equal((await b.client().req('/api/app/history')).status, 401);
});

test('store themes: server-validated id, preset applied, static CSS per theme, preview does not save', async () => {
  const b = await bootPlatform(); const o = b.owner; const anon = b.client();
  await o.req('/api/app/settings', { method: 'PUT', body: { store_on: '1' } }); await item(o);
  assert.deepEqual(b.I.STORE_THEME_IDS, ['maroon-gold', 'modern-minimal', 'colorful-bazaar', 'dark-premium', 'multi-purpose', 'fashion', 'grocery', 'food']);
  assert.equal(b.I.storeThemeId('bazaar'), 'colorful-bazaar'); assert.equal(b.I.storeThemeId('classic'), 'multi-purpose'); assert.equal(b.I.storeThemeId('../etc'), null); assert.equal(b.I.storeThemeId('constructor'), null);
  assert.equal(b.I.cleanDesign({ theme: 'x" onload="' }).theme, 'multi-purpose'); assert.equal(b.I.cleanDesign({}).theme, 'multi-purpose');
  for (const bad of ['hacker', '', null, 'Bazaar', 'bazaar.css', { a: 1 }]) assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: bad } })).status, 400);
  const g = (await o.req('/api/app/design')).json; assert.equal(g.design.theme, 'multi-purpose'); assert.equal(g.themes.length, 8);
  let home = await anon.req('/s/bpay-store'); assert.match(home.text, /<body class="th-multi-purpose/); assert.match(home.text, /href="\/st\/multi-purpose\.css\?v=/);
  const ap = await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'maroon-gold' } }); assert.equal(ap.status, 200);
  assert.equal(ap.json.design.theme, 'maroon-gold'); assert.equal(ap.json.design.font, 'serif'); assert.equal(ap.json.design.header, 'color');
  home = await anon.req('/s/bpay-store'); assert.match(home.text, /<body class="th-maroon-gold/); assert.match(home.text, /\/st\/maroon-gold\.css/);
  const css = await anon.req('/st/maroon-gold.css'); assert.equal(css.status, 200); assert.match(css.headers.get('content-type'), /text\/css/); assert.match(css.text, /\.th-maroon-gold/);
  for (const id of b.I.STORE_THEME_IDS) assert.equal((await anon.req('/st/' + id + '.css')).status, 200);
  assert.equal((await anon.req('/st/evil.css')).status, 404);
  // other design edits keep the theme; a bogus theme in the full design save falls back to classic
  const d = (await o.req('/api/app/design')).json.design;
  assert.equal((await o.req('/api/app/design', { method: 'PUT', body: { design: { ...d, color: '#123456' } } })).json.design.theme, 'maroon-gold');
  assert.equal((await o.req('/api/app/design', { method: 'PUT', body: { design: { ...d, theme: '<x>' } } })).json.design.theme, 'multi-purpose');
  // keep_colors: theme changes, colours stay
  const kc = await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'dark-premium', keep_colors: true } }); assert.equal(kc.json.design.theme, 'dark-premium'); assert.equal(kc.json.design.header, d.header);
  // preview: shows the theme without saving; bad preview ids ignored
  const pv = await anon.req('/s/bpay-store?theme_preview=modern-minimal'); assert.match(pv.text, /<body class="th-modern-minimal/); assert.match(pv.text, /theme\.css\?v=\w+&theme_preview=modern-minimal/);
  assert.match((await anon.req('/s/bpay-store?theme_preview=evil')).text, /<body class="th-dark-premium/);
  assert.equal((await o.req('/api/app/design')).json.design.theme, 'dark-premium');
  const a = (await o.req('/api/app/activity')).json.rows; assert.ok(a.some((r) => /Store theme changed to Maroon Gold/.test(r.summary)));
});

test('app theme: 7 themes (Maroon Gold default), saved per user, unknown id refused', async () => {
  const b = await bootPlatform(); const o = b.owner; const B = await signup(b);
  assert.equal((await o.req('/api/app/me')).json.app_theme, 'maroon');
  assert.deepEqual((await o.req('/api/app/me')).json.app_themes.map((t) => t[0]), ['maroon', 'blue', 'emerald', 'purple', 'orange', 'red', 'dark']);
  for (const bad of ['pink', '', 'dark;', null]) assert.equal((await o.req('/api/app/app-theme', { method: 'PUT', body: { theme: bad } })).status, 400);
  assert.equal((await o.req('/api/app/app-theme', { method: 'PUT', body: { theme: 'dark' } })).status, 200);
  assert.equal((await o.req('/api/app/me')).json.app_theme, 'dark');
  assert.equal((await B.req('/api/app/me')).json.app_theme, 'maroon');
  assert.equal((await b.client().req('/api/app/app-theme', { method: 'PUT', body: { theme: 'red' } })).status, 401);
});

test('dashboard carries today-at-a-glance numbers and a low-stock preview', async () => {
  const b = await bootPlatform(); const o = b.owner;
  const i1 = await item(o, { stock: 2, low_stock: 3, name: 'Low one' }); await item(o, { stock: 50, name: 'Plenty' });
  await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'upi' } });
  const d = (await o.req('/api/app/dashboard')).json;
  assert.equal(d.today.counter.bills, 1); assert.equal(d.today.counter.upi, 149); assert.deepEqual(d.lowList.map((x) => x.name), ['Low one']);
});
