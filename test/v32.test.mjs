import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup } from './helpers.mjs';

// v12: owner login with two options — Email + Password, and Login with Google (mobile login keeps working)

const CLIENT_ID = 'test-web-client.apps.googleusercontent.com';
function tokeninfo(o = {}) {
  return {
    aud: CLIENT_ID, iss: 'https://accounts.google.com', sub: 'google-sub-1',
    email: 'owner@example.com', email_verified: 'true', name: 'Test Owner',
    exp: String(Math.floor(Date.now() / 1000) + 3600), ...o,
  };
}
async function setGoogleClient(b) {
  await b.env.DB.prepare(`INSERT INTO settings (k, v) VALUES ('google_client_id', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(CLIENT_ID).run();
}

test('v12 email login: set email in account, then log in with email + password', async () => {
  const b = await bootPlatform();
  const c = await signup(b, { slug: 'v32-email', mobile: '9000001001' });
  // wrong current password cannot set email
  let r = await c.req('/api/account/email', { method: 'POST', body: { email: 'Owner@Example.com', current_password: 'wrong-pass' } });
  assert.equal(r.status, 401);
  // bad email format
  r = await c.req('/api/account/email', { method: 'POST', body: { email: 'not-an-email', current_password: 'Secret#123' } });
  assert.equal(r.status, 400);
  // correct set (normalized to lowercase)
  r = await c.req('/api/account/email', { method: 'POST', body: { email: 'Owner@Example.com', current_password: 'Secret#123' } });
  assert.equal(r.status, 200); assert.equal(r.json.email, 'owner@example.com');
  // /api/app/me carries email + google_linked additively
  const me = await c.req('/api/app/me');
  assert.equal(me.json.user.email, 'owner@example.com'); assert.equal(me.json.user.google_linked, false);
  // duplicate email on another account is refused
  const c2 = await signup(b, { slug: 'v32-email2', mobile: '9000001002' });
  r = await c2.req('/api/account/email', { method: 'POST', body: { email: 'owner@example.com', current_password: 'Secret#123' } });
  assert.equal(r.status, 400);
  // log out, wrong password gives the generic message, right password logs in
  await c.req('/api/logout', { method: 'POST', body: {} });
  r = await c.req('/api/login/email', { method: 'POST', body: { email: 'owner@example.com', password: 'nope-nope' } });
  assert.equal(r.status, 401); assert.equal(r.json.error, 'Wrong email or password');
  r = await c.req('/api/login/email', { method: 'POST', body: { email: 'ghost@example.com', password: 'Secret#123' } });
  assert.equal(r.status, 401); assert.equal(r.json.error, 'Wrong email or password');
  r = await c.req('/api/login/email', { method: 'POST', body: { email: 'OWNER@example.com', password: 'Secret#123' } });
  assert.equal(r.status, 200);
  const me2 = await c.req('/api/app/me'); assert.equal(me2.json.shop.slug, 'v32-email');
  // mobile login still works
  await c.req('/api/logout', { method: 'POST', body: {} });
  r = await c.req('/api/login', { method: 'POST', body: { mobile: '9000001001', password: 'Secret#123' } });
  assert.equal(r.status, 200);
});

test('v12 google login: link in account, then log in with Google; unlinked Google is refused clearly', async () => {
  const b = await bootPlatform();
  await setGoogleClient(b);
  b.I.mock = (u) => {
    if (String(u).includes('tokeninfo')) return new Response(JSON.stringify(tokeninfo()), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('no mock', { status: 599 });
  };
  // auth config exposes the web client id for the app
  const cfg = await b.client().req('/api/auth/config');
  assert.equal(cfg.json.google_client_id, CLIENT_ID);
  // unlinked Google account: clear refusal, no session
  const anon = b.client();
  let r = await anon.req('/api/login/google', { method: 'POST', body: { id_token: 'x'.repeat(40) } });
  assert.equal(r.status, 401); assert.match(r.json.error, /not linked to a Dokanly shop/);
  // sign up + link Google while logged in (email auto-filled from Google)
  const c = await signup(b, { slug: 'v32-google', mobile: '9000001003' });
  r = await c.req('/api/account/google-link', { method: 'POST', body: { id_token: 'x'.repeat(40) } });
  assert.equal(r.status, 200); assert.equal(r.json.google_linked, true); assert.equal(r.json.email, 'owner@example.com');
  const me = await c.req('/api/app/me');
  assert.equal(me.json.user.google_linked, true); assert.equal(me.json.user.email, 'owner@example.com');
  // a second account cannot link the same Google account
  const c2 = await signup(b, { slug: 'v32-google2', mobile: '9000001004' });
  r = await c2.req('/api/account/google-link', { method: 'POST', body: { id_token: 'x'.repeat(40) } });
  assert.equal(r.status, 400);
  // Google login now works and opens the linked shop
  await c.req('/api/logout', { method: 'POST', body: {} });
  r = await c.req('/api/login/google', { method: 'POST', body: { id_token: 'x'.repeat(40) } });
  assert.equal(r.status, 200);
  const me2 = await c.req('/api/app/me'); assert.equal(me2.json.shop.slug, 'v32-google');
});

test('v12 signup with email: new shop can log in with email right away; duplicate email refused', async () => {
  const b = await bootPlatform();
  const c = b.client();
  let r = await c.req('/api/signup', { method: 'POST', body: { shop_name: 'New Shop', owner_name: 'New Owner', mobile: '9000001006', slug: 'v32-signup', email: 'New@Example.com', password: 'Secret#123', confirm: 'Secret#123' } });
  assert.equal(r.status, 200, r.text);
  const me = await c.req('/api/app/me');
  assert.equal(me.json.shop.slug, 'v32-signup'); assert.equal(me.json.user.email, 'new@example.com');
  // empty start: no products, no bills
  const items = await c.req('/api/app/items'); assert.equal(items.json.items.length, 0);
  await c.req('/api/logout', { method: 'POST', body: {} });
  r = await c.req('/api/login/email', { method: 'POST', body: { email: 'new@example.com', password: 'Secret#123' } });
  assert.equal(r.status, 200);
  // duplicate email signup refused
  r = await b.client().req('/api/signup', { method: 'POST', body: { shop_name: 'Copy Shop', owner_name: 'Copy', mobile: '9000001007', slug: 'v32-signup2', email: 'new@example.com', password: 'Secret#123', confirm: 'Secret#123' } });
  assert.equal(r.status, 409);
  // bad email refused
  r = await b.client().req('/api/signup', { method: 'POST', body: { shop_name: 'Bad Shop', owner_name: 'Bad', mobile: '9000001008', slug: 'v32-signup3', email: 'nope', password: 'Secret#123', confirm: 'Secret#123' } });
  assert.equal(r.status, 400);
});

test('v12 google login: email match auto-links; bad aud / expired / unverified tokens refused', async () => {
  const b = await bootPlatform();
  await setGoogleClient(b);
  const c = await signup(b, { slug: 'v32-autolink', mobile: '9000001005' });
  await c.req('/api/account/email', { method: 'POST', body: { email: 'match@example.com', current_password: 'Secret#123' } });
  await c.req('/api/logout', { method: 'POST', body: {} });
  // verified Google email matches the account email -> login + google_sub saved
  b.I.mock = (u) => String(u).includes('tokeninfo')
    ? new Response(JSON.stringify(tokeninfo({ sub: 'google-sub-9', email: 'match@example.com' })), { status: 200, headers: { 'content-type': 'application/json' } })
    : new Response('no mock', { status: 599 });
  let r = await c.req('/api/login/google', { method: 'POST', body: { id_token: 'y'.repeat(40) } });
  assert.equal(r.status, 200);
  const me = await c.req('/api/app/me'); assert.equal(me.json.user.google_linked, true);
  await c.req('/api/logout', { method: 'POST', body: {} });
  // wrong audience
  b.I.mock = (u) => String(u).includes('tokeninfo')
    ? new Response(JSON.stringify(tokeninfo({ aud: 'other-client', sub: 'google-sub-9', email: 'match@example.com' })), { status: 200, headers: { 'content-type': 'application/json' } })
    : new Response('no mock', { status: 599 });
  r = await c.req('/api/login/google', { method: 'POST', body: { id_token: 'y'.repeat(40) } });
  assert.equal(r.status, 401);
  // expired token
  b.I.mock = (u) => String(u).includes('tokeninfo')
    ? new Response(JSON.stringify(tokeninfo({ sub: 'google-sub-9', email: 'match@example.com', exp: String(Math.floor(Date.now() / 1000) - 60) })), { status: 200, headers: { 'content-type': 'application/json' } })
    : new Response('no mock', { status: 599 });
  r = await c.req('/api/login/google', { method: 'POST', body: { id_token: 'y'.repeat(40) } });
  assert.equal(r.status, 401);
  // unverified email
  b.I.mock = (u) => String(u).includes('tokeninfo')
    ? new Response(JSON.stringify(tokeninfo({ sub: 'google-sub-9', email: 'match@example.com', email_verified: 'false' })), { status: 200, headers: { 'content-type': 'application/json' } })
    : new Response('no mock', { status: 599 });
  r = await c.req('/api/login/google', { method: 'POST', body: { id_token: 'y'.repeat(40) } });
  assert.equal(r.status, 401); assert.match(r.json.error, /not verified/);
  // account endpoints need a session
  r = await b.client().req('/api/account/email', { method: 'POST', body: { email: 'a@b.com', current_password: 'Secret#123' } });
  assert.equal(r.status, 401);
});

test('v34 web google login: start redirects to Google, callback auto-links by email and opens the shop', async () => {
  const b = await bootPlatform();
  await setGoogleClient(b);
  await b.env.DB.prepare(`INSERT INTO settings (k, v) VALUES ('google_client_secret', 'test-secret') ON CONFLICT(k) DO UPDATE SET v=excluded.v`).run();
  b.I.mock = (u) => {
    const s = String(u);
    if (s.includes('oauth2.googleapis.com/tokeninfo')) return new Response(JSON.stringify(tokeninfo()), { status: 200, headers: { 'content-type': 'application/json' } });
    if (s.includes('oauth2.googleapis.com/token')) return new Response(JSON.stringify({ id_token: 'x'.repeat(40) }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('no mock', { status: 599 });
  };
  // shop whose account email matches the Google email (auto-link case)
  const c = await signup(b, { slug: 'v34-webgoogle', mobile: '9000001010' });
  await c.req('/api/account/email', { method: 'POST', body: { email: 'owner@example.com', current_password: 'Secret#123' } });
  await c.req('/api/logout', { method: 'POST', body: {} });
  // login page shows the Google button
  const anon = b.client();
  const lp = await anon.req('/login', { raw: true });
  assert.equal(lp.status, 200); assert.match(await lp.text(), /Continue with Google/);
  // start -> redirect to Google with state cookie
  const st = await anon.req('/api/login/google-start', { raw: true });
  assert.equal(st.status, 302);
  const loc = st.headers.get('location'); assert.match(loc, /accounts\.google\.com/); assert.match(loc, /google-callback/);
  const state = /state=([a-f0-9]{32})/.exec(loc)[1];
  const setCookie = st.headers.get('set-cookie') || ''; assert.match(setCookie, /dk_gstate=/);
  anon.cookie = 'dk_gstate=' + state;
  // bad state is refused
  let r = await anon.req('/api/login/google-callback?code=abc&state=' + 'f'.repeat(32), { raw: true });
  assert.equal(r.status, 302); assert.match(r.headers.get('location'), /err=google/);
  // good callback -> session + redirect to /app (restore state cookie cleared by the failed attempt)
  anon.cookie = 'dk_gstate=' + state;
  r = await anon.req('/api/login/google-callback?code=abc&state=' + state, { raw: true });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/app');
  const sc = r.headers.get('set-cookie') || ''; assert.ok(sc.length > 10);
  anon.cookie = sc.split(';')[0];
  const me = await anon.req('/api/app/me');
  assert.equal(me.json.shop.slug, 'v34-webgoogle'); assert.equal(me.json.user.google_linked, true);
});
