// Zepio build: web push (VAPID + RFC 8291 aes128gcm, hand-rolled WebCrypto, no deps).
// VAPID keys: platform settings vapid_public_key / vapid_private_key (private key excluded from backups by the SECRET_SETTING key-name filter).
// Subscriptions: push_subscriptions (v14 columns: user_id, audience, ua, last_ok_at, fail_count; unique endpoint).
// All sends go through io.fetch so tests can intercept; every entry point swallows its own errors.
const pushTe = new TextEncoder();
function pushB64uEncode(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function pushB64uDecode(str) {
  try {
    const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (_) { return new Uint8Array(0); }
}
const pushConcat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let off = 0; for (const p of parts) { o.set(p, off); off += p.length; } return o; };
const pushXy = (raw) => ({ x: pushB64uEncode(raw.subarray(1, 33)), y: pushB64uEncode(raw.subarray(33, 65)) });

// ---- VAPID keys: generated once, stored in platform settings; never logged or returned (private half)
async function pushVapidKeys(DB) {
  try {
    let pub = await getSetting(DB, 'vapid_public_key'); let priv = await getSetting(DB, 'vapid_private_key');
    if (pub && priv && pushB64uDecode(pub).length === 65 && pushB64uDecode(priv).length === 32) return { publicKey: pub, privateKey: priv };
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const npub = pushB64uEncode(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
    const npriv = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
    if (!pub && !priv) { // one atomic statement: a racing first call can never mix halves of two keypairs
      await DB.prepare(`INSERT INTO settings (k, v) VALUES ('vapid_public_key', ?), ('vapid_private_key', ?) ON CONFLICT(k) DO NOTHING`).bind(npub, npriv).run();
    } else { // half a keypair on file (manual edit): replace both halves together
      await setSetting(DB, 'vapid_public_key', npub); await setSetting(DB, 'vapid_private_key', npriv);
    }
    pub = await getSetting(DB, 'vapid_public_key'); priv = await getSetting(DB, 'vapid_private_key');
    if (pub && priv && pushB64uDecode(pub).length === 65) return { publicKey: pub, privateKey: priv };
    return null;
  } catch (_) { return null; }
}
// ---- VAPID JWT (ES256), cached per push-service origin until near expiry
const pushJwtCache = new Map();
async function pushJwt(keys, audience) {
  const hit = pushJwtCache.get(audience);
  if (hit && hit.exp - Math.floor(now() / 1000) > 3600) return hit.jwt;
  const raw = pushB64uDecode(keys.publicKey); const xy = pushXy(raw);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: xy.x, y: xy.y, d: keys.privateKey }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const exp = Math.floor(now() / 1000) + 12 * 3600;
  const head = pushB64uEncode(pushTe.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const pay = pushB64uEncode(pushTe.encode(JSON.stringify({ aud: audience, exp, sub: 'mailto:admin@dokanly.app' })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, pushTe.encode(head + '.' + pay)));
  const jwt = head + '.' + pay + '.' + pushB64uEncode(sig);
  pushJwtCache.set(audience, { jwt, exp });
  return jwt;
}
// ---- RFC 8291 encryption (aes128gcm content coding, RFC 8188 single record)
async function pushHkdf(ikm, salt, info, bits) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bits));
}
async function pushEncrypt(sub, payload) {
  try {
    const uaPub = pushB64uDecode(sub && sub.p256dh); const auth = pushB64uDecode(sub && sub.auth);
    if (uaPub.length !== 65 || uaPub[0] !== 4 || auth.length < 16) return null;
    const xy = pushXy(uaPub);
    const uaKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: xy.x, y: xy.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
    const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
    const ikm = await pushHkdf(secret, auth, pushConcat(pushTe.encode('WebPush: info\0'), uaPub, asPub), 256);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const cek = await pushHkdf(ikm, salt, pushTe.encode('Content-Encoding: aes128gcm\0'), 128);
    const nonce = await pushHkdf(ikm, salt, pushTe.encode('Content-Encoding: nonce\0'), 96);
    let plain = pushTe.encode(String(payload || ''));
    if (plain.length > 4079) plain = plain.subarray(0, 4079); // one 4096-byte record: payload + delimiter + GCM tag
    const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, pushConcat(plain, new Uint8Array([2]))));
    const body = pushConcat(salt, new Uint8Array([0, 0, 16, 0, 65]), asPub, ct); // salt | rs=4096 | idlen=65 | keyid | ciphertext
    return { body, headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' } };
  } catch (_) { return null; }
}
// ---- one send; prunes dead endpoints (404/410) and after 5 straight failures
async function pushSendOne(DB, keys, sub, payload) {
  try {
    const enc = await pushEncrypt(sub, payload); if (!enc) return { ok: false, error: 'encrypt' };
    const jwt = await pushJwt(keys, new URL(sub.endpoint).origin);
    const r = await io.fetch(sub.endpoint, { method: 'POST', headers: { authorization: `vapid t=${jwt}, k=${keys.publicKey}`, ttl: '86400', urgency: 'normal', ...enc.headers }, body: enc.body });
    const st = r ? r.status : 0;
    try { if (r && r.body) await r.body.cancel(); } catch (_) {}
    if (st >= 200 && st < 300) { await DB.prepare(`UPDATE push_subscriptions SET last_ok_at=?, fail_count=0 WHERE id=?`).bind(now(), sub.id).run(); return { ok: true, status: st }; }
    if (st === 404 || st === 410) { await DB.prepare(`DELETE FROM push_subscriptions WHERE id=?`).bind(sub.id).run(); return { ok: false, status: st, gone: true }; }
    const fails = (Number(sub.fail_count) || 0) + 1;
    if (fails >= 5) await DB.prepare(`DELETE FROM push_subscriptions WHERE id=?`).bind(sub.id).run();
    else await DB.prepare(`UPDATE push_subscriptions SET fail_count=? WHERE id=?`).bind(fails, sub.id).run();
    return { ok: false, status: st };
  } catch (_) {
    try { const fails = (Number(sub.fail_count) || 0) + 1; if (fails >= 5) await DB.prepare(`DELETE FROM push_subscriptions WHERE id=?`).bind(sub.id).run(); else await DB.prepare(`UPDATE push_subscriptions SET fail_count=? WHERE id=?`).bind(fails, sub.id).run(); } catch (_) {}
    return { ok: false, error: 'network' };
  }
}
// ---- fan-out used by notify(): bounded so a slow push service never stalls a request
async function pushNotify(DB, opts) {
  try {
    const o = opts || {}; const cap = Math.min(200, Math.max(1, Number(o.cap) || 50));
    let subs = [];
    if (o.audience === 'owner') {
      if (!o.shopId) return { sent: 0 };
      subs = (await DB.prepare(`SELECT * FROM push_subscriptions WHERE audience='owner' AND shop_id=? ORDER BY id LIMIT ?`).bind(o.shopId, cap).all()).results;
    } else {
      if (!o.customerId && !o.phone) return { sent: 0 };
      const shopSql = o.shopId ? ' AND shop_id=?' : '';
      const args = o.shopId ? [o.shopId] : [];
      subs = (await DB.prepare(`SELECT * FROM push_subscriptions WHERE audience='customer'${shopSql} AND (customer_id=? OR customer_id IN (SELECT id FROM customers WHERE phone=? AND ?<>'')) ORDER BY id LIMIT ?`).bind(...args, o.customerId || -1, o.phone || '', o.phone || '', cap).all()).results;
    }
    if (!subs.length) return { sent: 0 };
    const keys = await pushVapidKeys(DB); if (!keys) return { sent: 0 };
    const payload = JSON.stringify({ title: String(o.title || 'Dokanly').slice(0, 80), body: String(o.body || '').slice(0, 300), url: o.url || '/', icon: '/icon-192.png' });
    const work = Promise.allSettled(subs.map((s) => pushSendOne(DB, keys, s, payload)));
    const done = await Promise.race([work, new Promise((res) => setTimeout(() => res(null), 2500))]);
    return { sent: done ? done.filter((x) => x.status === 'fulfilled' && x.value && x.value.ok).length : 0, subscribers: subs.length };
  } catch (_) { return { sent: 0 }; }
}
// ---- subscribe / refresh one device (dedupe by endpoint)
async function pushUpsertSub(DB, row) {
  try {
    const endpoint = String((row && row.endpoint) || '').slice(0, 1000);
    const p256dh = String((row && row.p256dh) || ''); const auth = String((row && row.auth) || '');
    const pub = pushB64uDecode(p256dh);
    if (!/^https:\/\//.test(endpoint) || pub.length !== 65 || pub[0] !== 4 || pushB64uDecode(auth).length < 16) return false;
    await DB.prepare(`INSERT INTO push_subscriptions (shop_id, customer_id, user_id, audience, endpoint, p256dh, auth, ua, fail_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT(endpoint) DO UPDATE SET shop_id=excluded.shop_id, customer_id=excluded.customer_id, user_id=excluded.user_id, audience=excluded.audience, p256dh=excluded.p256dh, auth=excluded.auth, ua=excluded.ua, fail_count=0`)
      .bind(row.shopId || null, row.customerId || null, row.userId || null, row.audience === 'owner' ? 'owner' : 'customer', endpoint, p256dh.slice(0, 200), auth.slice(0, 100), String(row.ua || '').slice(0, 200) || null, now()).run();
    return true;
  } catch (_) { return false; }
}
// ---- broadcast helpers (owner → shop customers); one ref per broadcast so the daily cap counts broadcasts, not rows
function pushCleanUrl(u, origin) {
  const s = String(u || '').trim().slice(0, 300);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\')) return s;
  try { const x = new URL(s); if (origin && x.origin === origin) return x.pathname + x.search + x.hash; } catch (_) {}
  return null;
}
async function pushBroadcastCount(DB, shopId) {
  try { const r = await DB.prepare(`SELECT COUNT(DISTINCT ref) n FROM notifications WHERE shop_id=? AND kind='broadcast' AND created_at>=?`).bind(shopId, dayStart(now())).first(); return r ? Number(r.n) || 0 : 0; } catch (_) { return 0; }
}
async function pushBroadcast(DB, shopId, title, bodyText, url) {
  const subs = (await DB.prepare(`SELECT * FROM push_subscriptions WHERE audience='customer' AND shop_id=? ORDER BY id LIMIT 200`).bind(shopId).all()).results;
  const t = now(); const ref = 'broadcast:' + t + ':' + randHex(3);
  // marker row (no customer attached, so it shows in nobody's list) — keeps the 3/day count honest even with zero subscribers
  try { await DB.prepare(`INSERT INTO notifications (shop_id, audience, customer_id, phone, title, body, kind, ref, created_at) VALUES (?, 'customer', NULL, NULL, ?, ?, 'broadcast', ?, ?)`).bind(shopId, String(title).slice(0, 120), String(bodyText || '').slice(0, 300), ref, t).run(); } catch (_) {}
  const seen = new Set();
  for (const s of subs) {
    if (!s.customer_id || seen.has(s.customer_id)) continue; seen.add(s.customer_id);
    try { await DB.prepare(`INSERT INTO notifications (shop_id, audience, customer_id, phone, title, body, kind, ref, created_at) VALUES (?, 'customer', ?, NULL, ?, ?, 'broadcast', ?, ?)`).bind(shopId, s.customer_id, String(title).slice(0, 120), String(bodyText || '').slice(0, 300), ref, t).run(); } catch (_) {}
  }
  let sent = 0; const keys = await pushVapidKeys(DB);
  if (keys && subs.length) {
    const payload = JSON.stringify({ title: String(title).slice(0, 80), body: String(bodyText || '').slice(0, 300), url: url || '/', icon: '/icon-192.png' });
    for (let i = 0; i < subs.length; i += 25) {
      const batch = await Promise.allSettled(subs.slice(i, i + 25).map((s) => pushSendOne(DB, keys, s, payload)));
      sent += batch.filter((x) => x.status === 'fulfilled' && x.value && x.value.ok).length;
    }
  }
  return { sent, subscribers: subs.length };
}
