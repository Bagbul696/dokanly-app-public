import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item } from './helpers.mjs';
const addr = { name: 'Sohel Rana', phone: '9876501111', address: 'House 12, Station Road, near Masjid', city: 'Berhampore', pin: '742101', state: 'West Bengal' };
const IST = 5.5 * 3600e3;
const istHM = (plusMs) => { const d = new Date(Date.now() + IST + plusMs); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };

test('zepio themes: registered (8 themes), free for every shop, theme texts cleaned + capped', async () => {
  const b = await bootPlatform();
  assert.deepEqual(b.I.STORE_THEME_IDS, ['maroon-gold', 'modern-minimal', 'colorful-bazaar', 'dark-premium', 'multi-purpose', 'fashion', 'grocery', 'food']);
  for (const id of ['fashion', 'grocery', 'food']) { assert.equal(b.I.storeThemeId(id), id); assert.ok(b.I.FREE_THEMES.includes(id), id + ' is free'); }
  const d = b.I.cleanDesign({ theme: 'food', hero_headline: 'x'.repeat(80), hero_btn: '<b>Go</b>', delivery_text: '  25 min  ', kitchen_note: 'y'.repeat(200), sale_text: 'z'.repeat(90) });
  assert.equal(d.hero_headline.length, 60); assert.ok(!d.hero_btn.includes('<')); assert.equal(d.delivery_text, '25 min');
  assert.equal(d.kitchen_note.length, 140); assert.equal(d.sale_text.length, 60);
  assert.equal(b.I.cleanDesign({}).hero_headline, ''); assert.equal(b.I.cleanDesign({ hero_headline: 42 }).hero_headline, '42');
});

test('zepio themes: each renders its hero + bottom nav, maroon-gold has the bottom nav too, out-of-stock stays hidden', async () => {
  const b = await bootPlatform(); const o = b.owner; const anon = b.client();
  await o.req('/api/app/settings', { method: 'PUT', body: { store_on: '1' } });
  await item(o, { name: 'Winter Jacket', sell_price: 457, mrp: 675, stock: 5 });
  await item(o, { name: 'Sold Out Kurti', sell_price: 309, mrp: 412, stock: 0 });
  const pizza = await item(o, { name: 'Veg Pizza', sell_price: 249, mrp: 249, stock: 5 });
  const biryani = await item(o, { name: 'Chicken Biryani', sell_price: 199, mrp: 260, stock: 5 });
  // veg flag lives on products.veg (1 = veg, 0 = non-veg, NULL = no mark)
  await b.env.DB.prepare(`UPDATE products SET veg=1 WHERE id=?`).bind(pizza).run();
  await b.env.DB.prepare(`UPDATE products SET veg=0 WHERE id=?`).bind(biryani).run();
  // category photo hook: photo wins over the emoji when the owner set one
  const shop = await b.env.DB.prepare(`SELECT id FROM shops WHERE slug='bpay-store'`).first();
  await b.env.DB.prepare(`UPDATE categories SET photo=4242 WHERE shop_id=? AND slug='cables'`).bind(shop.id).run();
  // owner theme texts saved through the design API
  const d0 = (await o.req('/api/app/design')).json.design;
  const sv = await o.req('/api/app/design', { method: 'PUT', body: { design: { ...d0, theme: 'fashion', hero_headline: 'The Winter Edit', hero_sub: 'Jackets up to 40% off', hero_btn: 'SHOP MEN', delivery_text: '⚡ 30 minutes', sale_text: 'BIG SALE', kitchen_name: 'Bagbul Kitchen', kitchen_note: 'Fresh & hot' } } });
  assert.equal(sv.status, 200); assert.equal(sv.json.design.hero_headline, 'The Winter Edit'); assert.equal(sv.json.design.kitchen_name, 'Bagbul Kitchen');
  // fashion: quick-add cards (no stepper), no stepper.js
  let home = await anon.req('/s/bpay-store');
  assert.equal(home.status, 200);
  assert.match(home.text, /<body class="th-fashion/); assert.match(home.text, /\/st\/fashion\.css/);
  assert.match(home.text, /The Winter Edit/); assert.match(home.text, /SHOP MEN/); assert.match(home.text, /class="thtabs"/);
  assert.match(home.text, /class="thnav"/); assert.match(home.text, />Categories</); assert.match(home.text, />Cart</); assert.match(home.text, />Account</);
  assert.match(home.text, /Winter Jacket/); assert.match(home.text, /32% OFF/);
  assert.match(home.text, /class="catph" src="\/img\/4242"/);
  assert.match(home.text, /data-qa="\d+"/); assert.doesNotMatch(home.text, /data-zstep/); assert.doesNotMatch(home.text, /stepper\.js/);
  assert.doesNotMatch(home.text, /Sold Out Kurti/, 'out-of-stock product hidden');
  // grocery (theme switch through the design API keeps the saved texts): stepper cards + stepper.js
  assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'grocery' } })).status, 200);
  home = await anon.req('/s/bpay-store');
  assert.match(home.text, /<body class="th-grocery/); assert.match(home.text, /BIG SALE/); assert.match(home.text, /30 minutes/);
  assert.match(home.text, />Reorder</); assert.match(home.text, /₹218 OFF/);
  assert.match(home.text, /data-zstep="\d+" data-vid="0"/); assert.match(home.text, /stepper\.js\?v=/);
  assert.doesNotMatch(home.text, /Sold Out Kurti/);
  // honest ratings/badges on the category page: no rating pill without reviews, % OFF badge only where mrp > price
  const cat = await anon.req('/s/bpay-store/c/cables');
  assert.doesNotMatch(cat.text, /rtpill/, 'no rating shown without real reviews');
  assert.equal((cat.text.match(/offbadge/g) || []).length, 2, 'badge only on the 2 discounted products');
  // food: stepper + veg marks from products.veg (NULL veg = no mark)
  assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'food' } })).status, 200);
  home = await anon.req('/s/bpay-store');
  assert.match(home.text, /<body class="th-food/); assert.match(home.text, /Bagbul Kitchen/); assert.match(home.text, /Open Now/);
  assert.match(home.text, /What's on your mind\?/); assert.match(home.text, /Recommended for you/);
  assert.match(home.text, /data-zstep="\d+"/);
  assert.doesNotMatch(home.text, /Sold Out Kurti/);
  const fcat = await anon.req('/s/bpay-store/c/cables');
  assert.equal((fcat.text.match(/vegmark/g) || []).length, 2, 'veg + non-veg marks only');
  assert.match(fcat.text, /vegmark veg/); assert.match(fcat.text, /vegmark nveg/);
  // veg-only filter (veg=1)
  const vegOnly = await anon.req('/s/bpay-store/c/cables?veg=1');
  assert.match(vegOnly.text, /Veg Pizza/); assert.doesNotMatch(vegOnly.text, /Chicken Biryani/); assert.doesNotMatch(vegOnly.text, /Winter Jacket/);
  const nonvegOnly = await anon.req('/s/bpay-store/c/cables?veg=0');
  assert.match(nonvegOnly.text, /Chicken Biryani/); assert.doesNotMatch(nonvegOnly.text, /Veg Pizza/);
  // closed by owner status: banner + shopclosed body class + disabled stepper + checkout message
  await o.req('/api/app/settings', { method: 'PUT', body: { shop_status: 'closed', shop_status_note: 'Opens at 9 AM' } });
  home = await anon.req('/s/bpay-store');
  assert.match(home.text, /Shop is closed now/); assert.match(home.text, /<body class="th-food shopclosed/); assert.match(home.text, /Closed now/);
  assert.match(home.text, /disabled>ADD<\/button>/, 'stepper disabled while closed');
  const co = await anon.req('/s/bpay-store/checkout'); assert.match(co.text, /Shop is closed now/);
  // closed by daily timings: open window starts 2 hours from now (IST)
  const opensAt = istHM(2 * 3600e3);
  await o.req('/api/app/settings', { method: 'PUT', body: { shop_status: 'open', shop_open_time: opensAt, shop_close_time: istHM(3 * 3600e3) } });
  home = await anon.req('/s/bpay-store');
  assert.match(home.text, new RegExp('Shop is closed now · Opens at ' + opensAt.replace(':', '\\:')));
  await o.req('/api/app/settings', { method: 'PUT', body: { shop_open_time: '', shop_close_time: '' } });
  home = await anon.req('/s/bpay-store'); assert.match(home.text, /Open Now/); assert.doesNotMatch(home.text, /shopclosed/);
  // maroon-gold still renders, WITH the bottom menu (Home/Categories/Cart/Wishlist/Account) like every theme
  assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'maroon-gold' } })).status, 200);
  home = await anon.req('/s/bpay-store');
  assert.match(home.text, /<body class="th-maroon-gold/); assert.match(home.text, /Winter Jacket/);
  assert.match(home.text, /class="thnav"/); assert.match(home.text, />Categories</); assert.match(home.text, />Cart</); assert.match(home.text, />Wishlist</); assert.match(home.text, />Account</); assert.match(home.text, /data-navcount="cart"/);
  assert.match(home.text, /class="on" aria-current="page"/, 'Home is the active bottom-nav item');
  assert.doesNotMatch(home.text, /The Winter Edit/);
  const cartPg = await anon.req('/s/bpay-store/cart'); assert.match(cartPg.text, /class="thnav"/);
  const wishPg = await anon.req('/s/bpay-store/wishlist'); assert.match(wishPg.text, /class="thnav"/);
  // static theme CSS + stepper client are served
  for (const id of ['fashion', 'grocery', 'food']) { const css = await anon.req('/st/' + id + '.css'); assert.equal(css.status, 200, id); assert.match(css.text, new RegExp('\\.th-' + id)); }
  const st = await anon.req('/stepper.js');
  assert.equal(st.status, 200); assert.match(st.text, /cart:/); assert.match(st.text, /\/reorder\?order=/); assert.match(st.text, /data-zstep/);
});

test('zepio themes: a free (non-premium) shop can apply all three; product page shows the coin earn note', async () => {
  const b = await bootPlatform(); const o = b.owner; const anon = b.client();
  const free = await signup(b);
  for (const id of ['fashion', 'grocery', 'food']) assert.equal((await free.req('/api/app/design/theme', { method: 'PUT', body: { theme: id } })).status, 200, id);
  assert.equal((await free.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'dark-premium' } })).status, 403, 'premium themes stay locked');
  await o.req('/api/app/settings', { method: 'PUT', body: { store_on: '1' } });
  const pid = await item(o, { name: 'Winter Jacket', sell_price: 457, mrp: 675, stock: 5 });
  const pp = await anon.req('/s/bpay-store/p/' + pid);
  assert.equal(pp.status, 200); assert.match(pp.text, /Buy and earn 20 Bcoin \(₹10 cashback\)/);
  await o.req('/api/app/settings', { method: 'PUT', body: { coins_on: '0' } });
  assert.doesNotMatch((await anon.req('/s/bpay-store/p/' + pid)).text, /Buy and earn/);
});

test('zepio grocery: account page shows a Reorder button per past order (stepper.js wired)', async () => {
  const b = await bootPlatform(); const o = b.owner;
  await o.req('/api/app/settings', { method: 'PUT', body: { store_on: '1', cod_on: '1' } });
  assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'grocery' } })).status, 200);
  const pid = await item(o, { name: 'Basmati Rice 5kg', sell_price: 649, mrp: 849, stock: 10 });
  const pub = b.client();
  assert.equal((await pub.req('/api/customer/register', { method: 'POST', body: { name: 'Cust One', phone: addr.phone, email: 'cust@example.com', password: 'Secret#123' } })).status, 200);
  assert.equal((await pub.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: pid, qty: 2 }] } })).status, 200);
  const oid = (await o.req('/api/app/orders')).json.orders[0].id;
  const acct = await pub.req('/s/bpay-store/account');
  assert.equal(acct.status, 200);
  assert.match(acct.text, new RegExp('data-reorder="' + oid + '"')); assert.match(acct.text, />Reorder</);
  assert.match(acct.text, /stepper\.js\?v=/);
  // other themes keep the existing Order again button
  assert.equal((await o.req('/api/app/design/theme', { method: 'PUT', body: { theme: 'maroon-gold' } })).status, 200);
  const acct2 = await pub.req('/s/bpay-store/account');
  assert.match(acct2.text, /data-repeat=/); assert.doesNotMatch(acct2.text, /data-reorder=/);
});
