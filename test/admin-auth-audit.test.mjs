// Security audit 2026-12-11 (AI BUG #3 class + reward-reversal class):
// server-side authorization on every admin/owner surface, cross-shop IDOR,
// private-image gating, and Bcoin/coupon/scratch/referral/group undo paths.
// Every test here must FAIL on the pre-fix code for the holes it names.
import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

const addr = (phone) => ({ name: 'Audit Customer', phone, address: 'House 1, Station Road', city: 'Berhampore', pin: '742101', state: 'West Bengal' });
const raw = (b, sql, ...args) => b.env.DB.raw.prepare(sql).get(...args);
const coinBal = (b, phone) => { const r = raw(b, `SELECT balance FROM bcoin_accounts WHERE phone=?`, phone); return r ? r.balance : 0; };
const walletBal = (b, sid, phone) => { const r = raw(b, `SELECT balance FROM wallets WHERE shop_id=? AND phone=?`, sid, phone); return r ? r.balance : 0; };
const shopId = (b, slug) => raw(b, `SELECT id FROM shops WHERE slug=?`, slug).id;
async function placeOrder(b, slug, phone, items, extra = {}) {
  const c = b.client();
  const r = await c.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr(phone), pay: 'cod', items, ...extra } });
  assert.equal(r.status, 200, 'order placed: ' + r.text);
  return { c, ...r.json };
}
async function deliver(o, id) {
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'confirm' } })).status, 200);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'ship', courier: 'DTDC' } })).status, 200);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'deliver' } })).status, 200);
}
const orderIdOf = (b, no) => raw(b, `SELECT id FROM orders WHERE no=?`, no).id;

test('audit: unauthenticated requests get 404/401 and no admin data', async () => {
  const b = await bootPlatform(); const anon = b.client();
  for (const p of ['/owner', '/owner.js', '/ownerpanel.js', '/api/owner/stats', '/api/owner/apps', '/api/owner/platform-settings', '/api/owner/premium', '/api/owner/ads', '/setup']) assert.equal((await anon.req(p)).status, 404, p);
  for (const [p, body] of [['/api/owner/shops/1/block', {}], ['/api/owner/signup', { on: true }], ['/api/owner/apps/purchases/1/approve', {}], ['/api/owner/premium-requests/1/approve', {}], ['/api/owner/shops/1/premium', { days: 30 }]]) assert.equal((await anon.req(p, { method: 'POST', body })).status, 404, p);
  assert.equal((await anon.req('/api/owner/apps', { method: 'PUT', body: { apps: [] } })).status, 404);
  assert.equal((await anon.req('/api/owner/platform-settings', { method: 'PUT', body: { google_client_secret: 'x' } })).status, 404);
  for (const p of ['/api/app/me', '/api/app/dashboard', '/api/app/items', '/api/app/backup', '/api/app/payments', '/api/app/business/list', '/api/account/email', '/api/customer/me', '/api/customer/orders', '/api/customer/coins', '/api/backup-export']) assert.equal((await anon.req(p)).status, 401, p);
  assert.equal((await anon.req('/api/app/items', { method: 'POST', body: { name: 'X', sell_price: 10 } })).status, 401);
  assert.equal((await anon.req('/api/app/settings', { method: 'PUT', body: { shop_name: 'Hacked' } })).status, 401);
  assert.equal((await anon.req('/api/app/items/1', { method: 'DELETE' })).status, 401);
  assert.equal((await anon.req('/api/app/backup/restore', { method: 'POST', body: { backup: {} } })).status, 401);
  assert.equal((await anon.req('/api/app/staff/1/pin', { method: 'POST', body: { pin: '1234' } })).status, 401);
  assert.equal((await anon.req('/api/setup', { method: 'POST', body: {} })).status, 404);
  assert.equal((await anon.req('/app')).status, 302);
  assert.equal((await anon.req('/s/bpay-store')).status, 200); // storefront stays public
});

test('audit: a normal shopkeeper cannot use the App Owner Panel (server-side, not just hidden UI)', async () => {
  const b = await bootPlatform(); const atk = await signup(b, 'attacker-shop');
  const sidA = shopId(b, 'bpay-store');
  for (const p of ['/owner', '/owner.js', '/api/owner/stats', '/api/owner/apps', '/api/owner/platform-settings', '/api/owner/premium', '/api/owner/ads']) assert.equal((await atk.req(p)).status, 404, p);
  assert.equal((await atk.req(`/api/owner/shops/${sidA}/block`, { method: 'POST', body: { blocked: true } })).status, 404);
  assert.equal((await atk.req(`/api/owner/shops/${sidA}/premium`, { method: 'POST', body: { days: 365 } })).status, 404);
  assert.equal((await atk.req('/api/owner/apps/purchases/1/approve', { method: 'POST', body: {} })).status, 404);
  assert.equal((await atk.req('/api/owner/premium-requests/1/approve', { method: 'POST', body: {} })).status, 404);
  assert.equal((await atk.req('/api/owner/apps', { method: 'PUT', body: { apps: [{ key: 'premium', price: 0 }] } })).status, 404);
  assert.equal((await atk.req('/api/owner/platform-settings', { method: 'PUT', body: { google_client_secret: 'pwned' } })).status, 404);
  assert.equal((await atk.req('/api/owner/signup', { method: 'POST', body: { on: false } })).status, 404);
  // nothing changed on the platform side
  assert.equal(raw(b, `SELECT blocked FROM shops WHERE id=?`, sidA).blocked, 0);
  assert.ok(!(raw(b, `SELECT premium_until FROM shops WHERE id=?`, sidA).premium_until > Date.now()));
  assert.equal((await b.client().req('/s/bpay-store')).status, 200);
  // positive control: the real platform owner still can
  assert.equal((await b.owner.req('/api/owner/stats')).status, 200);
  assert.equal((await b.owner.req('/owner')).status, 200);
});

test('audit: cross-shop IDOR battery — shop B cannot read or write shop A data by ID', async () => {
  const b = await bootPlatform(); const o = b.owner; const atk = await signup(b, 'attacker-shop');
  const sidA = shopId(b, 'bpay-store');
  const i1 = await item(o, { name: 'Victim Item', sell_price: 500, mrp: 500, stock: 10 });
  const bill = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash', customer_name: 'Victim Cust', phone: '9800011111' } });
  assert.equal(bill.status, 200, bill.text);
  const partyId = raw(b, `SELECT party_id FROM bills WHERE id=?`, bill.json.id).party_id;
  const staff = await o.req('/api/app/staff', { method: 'POST', body: { name: 'Victim Staff', phone: '9800022222', role: 'cashier' } });
  assert.equal(staff.status, 200, staff.text);
  const staffId = staff.json.id;
  const staffBefore = raw(b, `SELECT pin_hash, doc_json FROM staff WHERE id=?`, staffId);
  const cpn = await o.req('/api/app/coupons', { method: 'POST', body: { code: 'VICTIM10', kind: 'percent', value: 10 } });
  const ord = await placeOrder(b, 'bpay-store', '9800033333', [{ id: i1, qty: 1 }]);
  const oid = orderIdOf(b, ord.no);
  const chat = await b.client().req('/api/s/bpay-store/chat', { method: 'POST', body: { phone: '9800033333', name: 'Cust', text: 'hello shop' } });
  assert.equal(chat.status, 200, chat.text);
  const chatId = raw(b, `SELECT id FROM chats WHERE shop_id=? ORDER BY id DESC LIMIT 1`, sidA).id;

  const tries = [
    ['GET', `/api/app/items/${i1}`, undefined], ['PUT', `/api/app/items/${i1}`, { name: 'Hacked', sell_price: 1 }], ['DELETE', `/api/app/items/${i1}`, undefined],
    ['GET', `/api/app/bills/${bill.json.id}`, undefined], ['POST', `/api/app/bills/${bill.json.id}/void`, {}], ['POST', `/api/app/bills/${bill.json.id}/delete`, {}],
    ['GET', `/api/app/customers/${partyId}`, undefined], ['POST', `/api/app/customers/${partyId}/pay`, { amount: 100 }],
    ['PUT', `/api/app/staff/${staffId}`, { name: 'Hacked' }], ['DELETE', `/api/app/staff/${staffId}`, undefined],
    ['POST', `/api/app/staff/${staffId}/pin`, { pin: '9999' }], ['PUT', `/api/app/staff/${staffId}/extra`, { doc_json: { salary: 1 } }],
    ['PUT', `/api/app/coupons/${cpn.json.id}`, { code: 'HACKED', kind: 'percent', value: 100 }], ['DELETE', `/api/app/coupons/${cpn.json.id}`, undefined],
    ['POST', `/api/app/orders/${oid}`, { action: 'cancel' }], ['POST', `/api/app/orders/${oid}`, { action: 'confirm' }],
    ['POST', '/api/app/payments/1/approve', {}], ['POST', '/api/app/payments/1/reject', {}],
    ['POST', '/api/app/business/switch', { shop_id: sidA }], ['POST', '/api/app/business/copy-product', { product_id: i1, to_shop_id: sidA }],
    ['POST', `/api/app/chats/${chatId}/reply`, { text: 'fake owner reply' }],
  ];
  for (const [m, p, body] of tries) { const r = await atk.req(p, { method: m, body }); assert.ok(r.status === 404 || r.status === 400, `${m} ${p} -> ${r.status}`); }
  const chatRead = await atk.req(`/api/app/chats/${chatId}`);
  assert.equal(chatRead.json.messages.length, 0, 'attacker must not read victim chat messages');
  // victim state untouched
  assert.equal(raw(b, `SELECT name FROM products WHERE id=?`, i1).name, 'Victim Item');
  assert.equal(raw(b, `SELECT status FROM bills WHERE id=?`, bill.json.id).status, 'ok');
  assert.equal(raw(b, `SELECT status FROM orders WHERE id=?`, oid).status, 'placed');
  const staffAfter = raw(b, `SELECT pin_hash, doc_json FROM staff WHERE id=?`, staffId);
  assert.equal(staffAfter.pin_hash, staffBefore.pin_hash, 'staff PIN hash must not change cross-shop');
  assert.equal(staffAfter.doc_json, staffBefore.doc_json, 'staff doc_json must not change cross-shop');
  assert.equal(raw(b, `SELECT COUNT(*) n FROM chat_messages WHERE chat_id=? AND sender='owner'`, chatId).n, 0, 'no injected owner message');
  assert.equal(raw(b, `SELECT COUNT(*) n FROM chat_messages WHERE chat_id=?`, chatId).n, 1, 'victim chat unchanged');
});

test('audit: customer session cannot reach shop-owner or platform APIs', async () => {
  const b = await bootPlatform(); const cust = b.client();
  const reg = await cust.req('/api/customer/register', { method: 'POST', body: { name: 'Cust', email: 'cust@example.com', password: 'secret123', phone: '9800044444' } });
  assert.equal(reg.status, 200, reg.text);
  assert.equal((await cust.req('/api/customer/me')).status, 200);
  assert.equal((await cust.req('/api/app/me')).status, 401);
  assert.equal((await cust.req('/api/app/dashboard')).status, 401);
  assert.equal((await cust.req('/api/app/items', { method: 'POST', body: { name: 'X', sell_price: 1 } })).status, 401);
  assert.equal((await cust.req('/api/owner/stats')).status, 404);
  assert.equal((await cust.req('/owner')).status, 404);
});

test('audit: private images need the owner session; public images stay public', async () => {
  const b = await bootPlatform(); const o = b.owner; const atk = await signup(b, 'attacker-shop');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const up1 = await o.req('/api/app/images', { method: 'POST', body: { data: png } }); assert.equal(up1.status, 200, up1.text);
  const privId = up1.json.id;
  assert.equal((await b.client().req('/img/' + privId)).status, 404, 'unattached (private) image must not be public');
  assert.equal((await atk.req('/img/' + privId)).status, 404, 'other shop must not read private image');
  assert.equal((await o.req('/img/' + privId)).status, 200, 'owner can read own private image');
  const up2 = await o.req('/api/app/images', { method: 'POST', body: { data: png } });
  const i1 = await item(o, { photos: [up2.json.id] });
  assert.equal((await b.client().req('/img/' + up2.json.id)).status, 200, 'product photo stays public');
  const up3 = await o.req('/api/app/images', { method: 'POST', body: { data: png } });
  await setShop(o, { logo: String(up3.json.id) });
  assert.equal((await b.client().req('/img/' + up3.json.id)).status, 200, 'shop logo stays public');
  const up4 = await o.req('/api/app/images', { method: 'POST', body: { data: png } });
  await setShop(o, { bill_stamp_img: String(up4.json.id) });
  assert.equal((await b.client().req('/img/' + up4.json.id)).status, 200, 'bill stamp image stays public (prints on public bills)');
});

test('audit: order Bcoin is earned only on delivery and fully reversed on cancel-after-delivery', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0 });
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 5 });
  const ord = await placeOrder(b, 'bpay-store', '9800055555', [{ id: i1, qty: 1 }]);
  const oid = orderIdOf(b, ord.no);
  assert.equal(coinBal(b, '9800055555'), 0, 'no coins before delivery');
  await deliver(o, oid);
  assert.equal(coinBal(b, '9800055555'), 50, 'earned 5 per 100 on delivery');
  assert.equal((await o.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'cancel' } })).status, 200);
  assert.equal(coinBal(b, '9800055555'), 0, 'earned coins reversed on cancel');
  assert.equal((await o.req('/api/app/items/' + i1)).json.item.stock, 5, 'stock restored');
  assert.equal((await o.req('/api/app/orders/' + oid, { method: 'POST', body: { action: 'cancel' } })).status, 400, 'second cancel refused');
  assert.equal(coinBal(b, '9800055555'), 0, 'no double reversal');
});

test('audit: cancel refunds used coins once and restores a single-use coupon', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0 });
  const sid = shopId(b, 'bpay-store');
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 9 });
  // give the customer 100 coins via a paid counter bill (earn 5/100 on 2000)
  const bill = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash', customer_name: 'Coin Cust', phone: '9800066666' } });
  assert.equal(bill.status, 200, bill.text); assert.equal(coinBal(b, '9800066666'), 100);
  b.env.DB.raw.prepare(`INSERT INTO coupons (shop_id, code, kind, value, min_order, active, used_count, max_uses, created_at) VALUES (?, 'ONCE10', 'percent', 10, 0, 1, 0, 1, ?)`).run(sid, Date.now());
  const o1 = await placeOrder(b, 'bpay-store', '9800066666', [{ id: i1, qty: 1 }], { coupon: 'ONCE10', coins: 40 });
  assert.equal(coinBal(b, '9800066666'), 60, '40 coins spent');
  assert.equal((await o.req('/api/app/orders/' + orderIdOf(b, o1.no), { method: 'POST', body: { action: 'cancel' } })).status, 200);
  assert.equal(coinBal(b, '9800066666'), 100, 'spent coins refunded on cancel');
  const o2 = await placeOrder(b, 'bpay-store', '9800066666', [{ id: i1, qty: 1 }], { coupon: 'ONCE10' }); // coupon restored
  await deliver(o, orderIdOf(b, o2.no));
  const o3 = await b.client().req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr('9800066666'), pay: 'cod', items: [{ id: i1, qty: 1 }], coupon: 'ONCE10' } });
  assert.equal(o3.status, 400, 'single-use coupon stays used after a completed order');
});

test('audit: order return claws earned coins and cannot double-refund', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0 });
  const sid = shopId(b, 'bpay-store');
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 5 });
  const ord = await placeOrder(b, 'bpay-store', '9800077777', [{ id: i1, qty: 1 }]);
  const oid = orderIdOf(b, ord.no); await deliver(o, oid);
  assert.equal(coinBal(b, '9800077777'), 50);
  const itemRow = raw(b, `SELECT id FROM order_items WHERE order_id=?`, oid);
  const ret = await o.req('/api/app/returns', { method: 'POST', body: { order_id: oid, items: [{ item_id: itemRow.id, qty: 1 }], refund_mode: 'wallet' } });
  assert.equal(ret.status, 200, ret.text);
  assert.equal(walletBal(b, sid, '9800077777'), 1000, 'wallet refunded the returned amount');
  assert.equal(coinBal(b, '9800077777'), 0, 'earned coins clawed back on return');
  const ret2 = await o.req('/api/app/returns', { method: 'POST', body: { order_id: oid, items: [{ item_id: itemRow.id, qty: 1 }], refund_mode: 'wallet' } });
  assert.equal(ret2.status, 400, 'same item cannot be returned twice');
  assert.equal(walletBal(b, sid, '9800077777'), 1000, 'no double refund');
  assert.equal((await o.req('/api/app/items/' + i1)).json.item.stock, 5, 'stock restored once');
});

test('audit: bill void after a partial return keeps stock and coins correct', async () => {
  const b = await bootPlatform(); const o = b.owner;
  const i1 = await item(o, { sell_price: 500, mrp: 500, stock: 10 });
  const bill = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash', customer_name: 'Ret Cust', phone: '9800088888' } });
  assert.equal(bill.status, 200, bill.text); assert.equal(coinBal(b, '9800088888'), 50);
  const line = raw(b, `SELECT id FROM bill_items WHERE bill_id=?`, bill.json.id);
  const ret = await o.req('/api/app/returns', { method: 'POST', body: { bill_id: bill.json.id, items: [{ item_id: line.id, qty: 1 }], refund_mode: 'cash' } });
  assert.equal(ret.status, 200, ret.text); assert.equal(coinBal(b, '9800088888'), 25, 'half the earned coins clawed on partial return');
  assert.equal((await o.req(`/api/app/bills/${bill.json.id}/void`, { method: 'POST', body: {} })).status, 200);
  assert.equal((await o.req('/api/app/items/' + i1)).json.item.stock, 10, 'returned unit not double-added on void');
  assert.equal(coinBal(b, '9800088888'), 0, 'remaining earned coins clawed on void (no double claw)');
});

test('audit: referral reward is once per referee and reversed on full return', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0, refer_coins: 50, refer_friend_coins: 50 });
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 9 });
  const bill = await o.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash', customer_name: 'Referrer', phone: '9800099999' } });
  assert.equal(bill.status, 200, bill.text);
  const refs = await o.req('/api/app/customers/referrals');
  const code = refs.json.codes.find((c) => c.phone === '9800099999').referral_code;
  assert.ok(code, 'referral code issued');
  const refBal0 = coinBal(b, '9800099999');
  const o1 = await placeOrder(b, 'bpay-store', '9800010101', [{ id: i1, qty: 1 }], { ref: code });
  await deliver(o, orderIdOf(b, o1.no));
  assert.equal(coinBal(b, '9800099999'), refBal0 + 50, 'referrer rewarded on first delivered order');
  const o2 = await placeOrder(b, 'bpay-store', '9800010101', [{ id: i1, qty: 1 }], { ref: code });
  await deliver(o, orderIdOf(b, o2.no));
  assert.equal(coinBal(b, '9800099999'), refBal0 + 50, 'no second referral reward for the same referee');
  const oid1 = orderIdOf(b, o1.no); const line = raw(b, `SELECT id FROM order_items WHERE order_id=?`, oid1);
  const ret = await o.req('/api/app/returns', { method: 'POST', body: { order_id: oid1, items: [{ item_id: line.id, qty: 1 }], refund_mode: 'cash' } });
  assert.equal(ret.status, 200, ret.text);
  assert.equal(coinBal(b, '9800099999'), refBal0, 'referral reward reversed when the qualifying order is fully returned');
});

test('audit: group coins are clawed back when the group breaks', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0, group_discount_pct: 10 });
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 9 });
  const g1 = await placeOrder(b, 'bpay-store', '9800020202', [{ id: i1, qty: 1 }], { group_create: true });
  assert.ok(g1.group_code);
  await placeOrder(b, 'bpay-store', '9800030303', [{ id: i1, qty: 1 }], { group_code: g1.group_code });
  const g3 = await placeOrder(b, 'bpay-store', '9800040404', [{ id: i1, qty: 1 }], { group_code: g1.group_code });
  assert.equal(coinBal(b, '9800020202'), 200, 'earlier member got 10% of 1000 as coins (200 x 0.5)');
  assert.equal((await o.req('/api/app/orders/' + orderIdOf(b, g3.no), { method: 'POST', body: { action: 'cancel' } })).status, 200);
  assert.equal(coinBal(b, '9800020202'), 0, 'group coins clawed when the group drops below 3');
  assert.equal(coinBal(b, '9800030303'), 0, 'group coins clawed for every earlier member');
});

test('audit: scratch coins reverse on cancel; a spent scratch coupon is clawed as coin debt', async () => {
  const b = await bootPlatform(); const o = b.owner;
  await setShop(o, { ship_flat: 0, cod_fee: 0, scratch_on: '1', scratch_min_amount: 0, scratch_prizes: JSON.stringify([{ label: '50 Bcoin', type: 'coins', value: 50, weight: 100 }]) });
  const i1 = await item(o, { sell_price: 1000, mrp: 1000, stock: 9 });
  const o1 = await placeOrder(b, 'bpay-store', '9800050505', [{ id: i1, qty: 1 }]);
  const card1 = await o1.c.req('/api/s/bpay-store/scratch?token=' + o1.token); assert.ok(card1.json.card, card1.text);
  const rev1 = await o1.c.req('/api/s/bpay-store/scratch-reveal', { method: 'POST', body: { token: o1.token } });
  assert.equal(rev1.status, 200, rev1.text); assert.equal(coinBal(b, '9800050505'), 50);
  assert.equal((await o.req('/api/app/orders/' + orderIdOf(b, o1.no), { method: 'POST', body: { action: 'cancel' } })).status, 200);
  assert.equal(coinBal(b, '9800050505'), 0, 'scratch coins reversed on cancel');
  // coupon prize spent on a second order, then the earning order cancels
  await setShop(o, { scratch_prizes: JSON.stringify([{ label: '10% off coupon', type: 'percent', value: 10, weight: 100 }]) });
  const o2 = await placeOrder(b, 'bpay-store', '9800060606', [{ id: i1, qty: 1 }]);
  await o2.c.req('/api/s/bpay-store/scratch?token=' + o2.token);
  const rev2 = await o2.c.req('/api/s/bpay-store/scratch-reveal', { method: 'POST', body: { token: o2.token } });
  const code = rev2.json.card.code; assert.ok(code, rev2.text);
  const o3 = await placeOrder(b, 'bpay-store', '9800060606', [{ id: i1, qty: 1 }], { coupon: code });
  assert.equal(o3.discount, 100, 'scratch coupon gave 100 off');
  assert.equal((await o.req('/api/app/orders/' + orderIdOf(b, o2.no), { method: 'POST', body: { action: 'cancel' } })).status, 200);
  assert.equal(coinBal(b, '9800060606'), -200, 'spent scratch coupon discount clawed back as coin debt (100 / 0.5)');
});

test('audit: a registered phone cannot be claimed by another customer account', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { ship_flat: 0, cod_fee: 0 });
  const i1 = await item(o, { sell_price: 500, mrp: 500, stock: 5 });
  await placeOrder(b, 'bpay-store', '9800070707', [{ id: i1, qty: 1 }]); // guest order creates a guest customer row
  const victim = b.client();
  const reg = await victim.req('/api/customer/register', { method: 'POST', body: { name: 'Victim', email: 'victim@example.com', password: 'secret123', phone: '9800070707' } });
  assert.equal(reg.status, 200, 'guest phone can be claimed by its first registration: ' + reg.text);
  const mine = await victim.req('/api/customer/orders');
  assert.equal(mine.json.orders.length, 1, 'guest order adopted');
  assert.ok(mine.json.orders[0].token, 'own order token visible');
  const atk = b.client();
  const reg2 = await atk.req('/api/customer/register', { method: 'POST', body: { name: 'Attacker', email: 'atk@example.com', password: 'secret123', phone: '9800070707' } });
  assert.equal(reg2.status, 400, 'second account cannot register with a registered phone');
  const reg3 = await atk.req('/api/customer/register', { method: 'POST', body: { name: 'Attacker', email: 'atk@example.com', password: 'secret123', phone: '9800080808' } });
  assert.equal(reg3.status, 200, reg3.text);
  assert.equal((await atk.req('/api/customer/me', { method: 'PUT', body: { phone: '9800070707' } })).status, 400, 'cannot change phone to a registered one');
  const atkOrders = await atk.req('/api/customer/orders');
  assert.equal(atkOrders.json.orders.length, 0, 'attacker sees no victim orders');
});

test('audit: delivery boy login is rate limited', async () => {
  const b = await bootPlatform(); const o = b.owner;
  const boy = await o.req('/api/app/boys', { method: 'POST', body: { name: 'Boy One', phone: '9800090909', pin: '1234' } });
  assert.equal(boy.status, 200, boy.text);
  const c = b.client(); let limited = false;
  for (let i = 0; i < 15; i++) { const r = await c.req('/api/s/bpay-store/boy-login', { method: 'POST', body: { phone: '9800090909', pin: '0000' } }); if (r.status === 429) { limited = true; break; } }
  assert.ok(limited, 'repeated wrong PINs must hit a rate limit');
});
