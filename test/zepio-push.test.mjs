// Zepio push notifications: VAPID keys, RFC 8291 encryption round-trip (decrypted test-side), subscribe/upsert,
// broadcast caps, 410 pruning, and the notify() hook (order-status push; in-app rows survive push failures).
import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, item, setShop } from './helpers.mjs';
const te = new TextEncoder(); const td = new TextDecoder();
const addr = { name: 'Push Buyer', phone: '9876501111', address: 'House 12, Station Road, near Masjid', city: 'Berhampore', pin: '742101', state: 'West Bengal' };
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => new Uint8Array(Buffer.from(String(s), 'base64url'));
const cat = (...ps) => { const n = ps.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let off = 0; for (const p of ps) { o.set(p, off); off += p.length; } return o; };
async function hkdf(ikm, salt, info, bits) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bits));
}
const xyOf = (raw) => ({ x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) });
// a browser-side push subscription: ECDH receiver keypair + 16-byte auth secret
async function receiver(endpoint) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { endpoint, pub, priv: kp.privateKey, auth, body: { endpoint, keys: { p256dh: b64u(pub), auth: b64u(auth) } } };
}
// RFC 8291 receiver-side decrypt of an aes128gcm push body (proves the sender's crypto round-trips)
async function decryptPush(body, rcv) {
  const salt = body.subarray(0, 16); const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0); const idlen = body[20];
  assert.equal(rs, 4096); assert.equal(idlen, 65);
  const asPub = body.subarray(21, 21 + idlen); const ct = body.subarray(21 + idlen);
  const asKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...xyOf(asPub) }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, rcv.priv, 256));
  const ikm = await hkdf(secret, rcv.auth, cat(te.encode('WebPush: info\0'), rcv.pub, asPub), 256);
  const cek = await hkdf(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 128);
  const nonce = await hkdf(ikm, salt, te.encode('Content-Encoding: nonce\0'), 96);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ct));
  let end = plain.length; while (end > 0 && plain[end - 1] === 0) end--; // padding zeros
  assert.equal(plain[end - 1], 2, 'last-record delimiter 0x02');
  return JSON.parse(td.decode(plain.subarray(0, end - 1)));
}
async function verifyVapid(authz, pubB64, expectAud) {
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(authz || ''); assert.ok(m, 'Authorization: vapid t=…, k=…');
  assert.equal(m[2], pubB64);
  const [h, p, s] = m[1].split('.');
  const head = JSON.parse(td.decode(unb64u(h))); const pay = JSON.parse(td.decode(unb64u(p)));
  assert.equal(head.alg, 'ES256'); assert.equal(pay.aud, expectAud); assert.ok(pay.exp > Date.now() / 1000); assert.match(pay.sub, /^mailto:/);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...xyOf(unb64u(pubB64)) }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(s), te.encode(h + '.' + p)), 'JWT signature verifies with the public key');
}
function capture(b, responder) {
  const calls = [];
  b.I.io.fetch = async (u, init) => { calls.push({ url: String(u), init: init || {} }); return responder ? responder(String(u), init || {}) : new Response('', { status: 201 }); };
  return calls;
}
const subRows = async (b) => (await b.env.DB.prepare(`SELECT * FROM push_subscriptions ORDER BY id`).all()).results;
async function custClient(b) {
  const c = b.client();
  const r = await c.req('/api/customer/register', { method: 'POST', body: { name: 'Push Buyer', phone: addr.phone, email: 'push@example.com', password: 'Secret#123' } });
  assert.equal(r.status, 200, r.text); return c;
}

test('push: base64url helpers round-trip (incl. URL-safe alphabet)', async () => {
  const b = await bootPlatform(); const I = b.I;
  for (const bytes of [new Uint8Array([0]), new Uint8Array([251, 255, 190]), crypto.getRandomValues(new Uint8Array(65)), te.encode('hello dokanly')]) {
    const enc = I.pushB64uEncode(bytes); assert.match(enc, /^[A-Za-z0-9_-]*$/); assert.deepEqual([...I.pushB64uDecode(enc)], [...bytes]);
  }
  assert.equal(I.pushB64uEncode(new Uint8Array([251, 255])), '-_8');
  assert.equal(I.pushB64uDecode('not!!base64').length, 0);
});

test('push: VAPID public key endpoint is public, stable, and never leaks the private key', async () => {
  const b = await bootPlatform();
  const r1 = await b.client().req('/api/customer/push-key'); assert.equal(r1.status, 200, r1.text);
  const pub = r1.json.public_key; const raw = unb64u(pub); assert.equal(raw.length, 65); assert.equal(raw[0], 4);
  const r2 = await b.client().req('/api/customer/push-key'); assert.equal(r2.json.public_key, pub, 'same key on every call');
  const priv = (await b.env.DB.prepare(`SELECT v FROM settings WHERE k='vapid_private_key'`).first()).v;
  assert.ok(priv && unb64u(priv).length === 32);
  assert.ok(!r1.text.includes(priv) && !r2.text.includes(priv), 'private key never in a response');
  const r3 = await b.owner.req('/api/app/push-key'); assert.equal(r3.json.public_key, pub);
});

test('push: subscribe validates the shop, dedupes by endpoint, rejects bad keys and guests without an order', async () => {
  const b = await bootPlatform(); const c = await custClient(b);
  const rcv = await receiver('https://push.example.test/send/1');
  assert.equal((await b.client().req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store' } })).status, 401);
  assert.equal((await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'no-such-shop' } })).status, 404);
  assert.equal((await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store', shop_id: 99999 } })).status, 400);
  assert.equal((await c.req('/api/customer/push', { method: 'POST', body: { endpoint: rcv.endpoint, keys: { p256dh: b64u(new Uint8Array(10)), auth: rcv.body.keys.auth }, shop_slug: 'bpay-store' } })).status, 400);
  assert.equal((await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store' } })).status, 200);
  assert.equal((await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store' } })).status, 200);
  const rows = await subRows(b); assert.equal(rows.length, 1, 'same endpoint upserts, never duplicates');
  assert.equal(rows[0].audience, 'customer'); assert.ok(rows[0].customer_id); assert.ok(rows[0].shop_id);
  // unsubscribe removes only the caller's own row
  assert.equal((await c.req('/api/customer/push', { method: 'DELETE', body: { endpoint: rcv.endpoint, shop_slug: 'bpay-store' } })).status, 200);
  assert.equal((await subRows(b)).length, 0);
});

test('push: broadcast encrypts per RFC 8291 (decryptable, VAPID-signed) and writes the in-app notification', async () => {
  const b = await bootPlatform(); const c = await custClient(b);
  const rcv = await receiver('https://push.example.test/send/42');
  await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store' } });
  const calls = capture(b);
  const r = await b.owner.req('/api/app/push/broadcast', { method: 'POST', body: { title: 'Festival offer', body: 'Flat 20% off today', url: '/s/bpay-store' } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.sent, 1); assert.equal(r.json.subscribers, 1);
  assert.equal(calls.length, 1); assert.equal(calls[0].url, rcv.endpoint); assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['content-encoding'], 'aes128gcm'); assert.equal(calls[0].init.headers.ttl, '86400');
  const pub = (await b.client().req('/api/customer/push-key')).json.public_key;
  await verifyVapid(calls[0].init.headers.authorization, pub, 'https://push.example.test');
  const payload = await decryptPush(new Uint8Array(calls[0].init.body), rcv);
  assert.equal(payload.title, 'Festival offer'); assert.equal(payload.body, 'Flat 20% off today'); assert.equal(payload.url, '/s/bpay-store'); assert.equal(payload.icon, '/icon-192.png');
  const notifs = (await c.req('/api/customer/notifications')).json.notifications;
  assert.ok(notifs.some((n) => n.kind === 'broadcast' && n.title === 'Festival offer'), 'broadcast also lands in the account notifications');
  const st = await b.owner.req('/api/app/push'); assert.equal(st.json.subscribers, 1); assert.equal(st.json.broadcasts_left, 2);
  const row = (await subRows(b))[0]; assert.ok(row.last_ok_at > 0); assert.equal(row.fail_count, 0);
});

test('push: a 410 from the push service prunes the subscription; other failures count up to pruning', async () => {
  const b = await bootPlatform(); const c = await custClient(b);
  const dead = await receiver('https://push.example.test/dead'); const flaky = await receiver('https://push.example.test/flaky');
  await c.req('/api/customer/push', { method: 'POST', body: { ...dead.body, shop_slug: 'bpay-store' } });
  await c.req('/api/customer/push', { method: 'POST', body: { ...flaky.body, shop_slug: 'bpay-store' } });
  capture(b, (u) => new Response('', { status: u.endsWith('/dead') ? 410 : 500 }));
  const r = await b.owner.req('/api/app/push/broadcast', { method: 'POST', body: { title: 'Hi', body: 'there' } });
  assert.equal(r.json.sent, 0); assert.equal(r.json.subscribers, 2);
  let rows = await subRows(b); assert.equal(rows.length, 1, '410 endpoint deleted'); assert.equal(rows[0].endpoint, flaky.endpoint); assert.equal(rows[0].fail_count, 1);
  for (let i = 0; i < 4; i++) await b.owner.req('/api/app/push/broadcast', { method: 'POST', body: { title: 'Hi' + i, body: 'x' } }).catch(() => {});
  rows = await subRows(b);
  // broadcasts 2..3 succeed in sending attempts (fail_count grows), 4th+ blocked by the daily cap — force the rest directly
  await b.env.DB.prepare(`DELETE FROM notifications WHERE kind='broadcast'`).run();
  for (let i = 0; i < 4 && (await subRows(b)).length; i++) await b.owner.req('/api/app/push/broadcast', { method: 'POST', body: { title: 'More', body: 'x' } });
  assert.equal((await subRows(b)).length, 0, 'deleted after 5 straight failures');
});

test('push: broadcast validation and the 3-per-day cap', async () => {
  const b = await bootPlatform();
  const send = (body) => b.owner.req('/api/app/push/broadcast', { method: 'POST', body });
  assert.equal((await send({ title: '', body: 'x' })).status, 400);
  assert.equal((await send({ title: 'x'.repeat(81), body: 'x' })).status, 400);
  assert.equal((await send({ title: 'Ok', body: 'x'.repeat(201) })).status, 400);
  assert.equal((await send({ title: 'Ok', url: 'https://evil.example/phish' })).status, 400);
  assert.equal((await send({ title: 'Ok', url: '//evil.example/phish' })).status, 400);
  assert.equal((await send({ title: 'One', url: 'https://dokanlyapp.pages.dev/s/bpay-store' })).status, 200, 'same-origin absolute URL becomes its path');
  assert.equal((await send({ title: 'Two' })).status, 200);
  assert.equal((await send({ title: 'Three' })).status, 200);
  const fourth = await send({ title: 'Four' }); assert.equal(fourth.status, 429); assert.match(fourth.text, /3 broadcasts a day/);
});

test('push: order-status changes push to the customer (deep link to the order); in-app row survives a push outage', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { cod_on: '1', ship_flat: 0 });
  const i1 = await item(o, { stock: 5 }); const c = await custClient(b);
  const rcv = await receiver('https://push.example.test/order-updates');
  await c.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, shop_slug: 'bpay-store' } });
  capture(b, () => { throw new Error('push service down'); });
  const placed = await c.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 1 }] } });
  assert.equal(placed.status, 200, placed.text);
  const id = (await o.req('/api/app/orders?status=new')).json.orders[0].id;
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'confirm' } })).status, 200, 'confirm works even while push is down');
  let notifs = (await c.req('/api/customer/notifications')).json.notifications;
  assert.ok(notifs.some((n) => n.title === 'Order confirmed'), 'in-app notification inserted despite push failure');
  const calls = capture(b);
  assert.equal((await o.req('/api/app/orders/' + id, { method: 'POST', body: { action: 'ship', courier: 'India Post', tracking_no: 'EE1' } })).status, 200);
  const mine = calls.filter((x) => x.url === rcv.endpoint); assert.equal(mine.length, 1, 'one push for the shipped event');
  const payload = await decryptPush(new Uint8Array(mine[0].init.body), rcv);
  assert.equal(payload.title, 'Order shipped'); assert.equal(payload.url, '/o/' + placed.json.token, 'push deep-links to the order page');
});

test('push: guest subscribe from the order page (order token) reaches broadcasts; wrong token rejected', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { cod_on: '1', ship_flat: 0 });
  const i1 = await item(o, { stock: 5 }); const guest = b.client();
  const placed = await guest.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 1 }] } });
  assert.equal(placed.status, 200, placed.text);
  const page = await guest.req(placed.json.url); assert.match(page.text, /data-push-enable/); assert.match(page.text, /push\.js/);
  const rcv = await receiver('https://push.example.test/guest-phone');
  assert.equal((await guest.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, order_token: 'f'.repeat(32) } })).status, 404);
  assert.equal((await guest.req('/api/customer/push', { method: 'POST', body: { ...rcv.body, order_token: placed.json.token } })).status, 200);
  const rows = await subRows(b); assert.equal(rows.length, 1); assert.ok(rows[0].customer_id, 'guest sub linked to the order phone customer'); assert.ok(rows[0].shop_id);
  const calls = capture(b);
  assert.equal((await o.req('/api/app/orders/' + (await o.req('/api/app/orders?status=new')).json.orders[0].id, { method: 'POST', body: { action: 'confirm' } })).status, 200);
  const mine = calls.filter((x) => x.url === rcv.endpoint); assert.equal(mine.length, 1);
  assert.equal((await decryptPush(new Uint8Array(mine[0].init.body), rcv)).title, 'Order confirmed');
});

test('push: owner device gets new-order alerts; account page and service worker carry the push wiring', async () => {
  const b = await bootPlatform(); const o = b.owner; await setShop(o, { cod_on: '1', ship_flat: 0 });
  const i1 = await item(o, { stock: 5 });
  const rcv = await receiver('https://push.example.test/owner-phone');
  assert.equal((await o.req('/api/app/push', { method: 'POST', body: rcv.body })).status, 200);
  const rows = await subRows(b); assert.equal(rows[0].audience, 'owner'); assert.ok(rows[0].user_id);
  const calls = capture(b);
  const guest = b.client();
  assert.equal((await guest.req('/api/s/bpay-store/order', { method: 'POST', body: { ...addr, pay: 'cod', items: [{ id: i1, qty: 1 }] } })).status, 200);
  const mine = calls.filter((x) => x.url === rcv.endpoint); assert.equal(mine.length, 1, 'owner pushed on the new order');
  const payload = await decryptPush(new Uint8Array(mine[0].init.body), rcv);
  assert.equal(payload.url, '/app#orders'); assert.ok(payload.title.length > 0);
  assert.equal((await o.req('/api/app/push', { method: 'DELETE', body: { endpoint: rcv.endpoint } })).status, 200);
  assert.equal((await subRows(b)).length, 0);
  const sw = await b.client().req('/sw.js'); assert.match(sw.text, /addEventListener\('push'/); assert.match(sw.text, /notificationclick/);
  const pj = await b.client().req('/push.js'); assert.match(pj.text, /dkPush/); assert.match(pj.text, /pushManager\.subscribe/);
  const c = await custClient(b); const acct = await c.req('/s/bpay-store/account');
  assert.match(acct.text, /data-push-enable/); assert.match(acct.text, /Get order updates on this phone/); assert.match(acct.text, /push\.js/);
});
