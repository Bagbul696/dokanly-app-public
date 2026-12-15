import fs from 'node:fs'; import path from 'node:path';
import { makeD1 } from './d1shim.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CODE_FILE = 'state/setup-code.txt';
const TEST_CODE_FILE = path.join(root, 'test/test-state/setup-code.txt');
export const SETUP_CODE = process.env.TEST_SETUP_CODE || fs.readFileSync(fs.existsSync(CODE_FILE) ? CODE_FILE : TEST_CODE_FILE, 'utf8').trim(); // the build bakes in its hash
let n = 0;
export const ORIGIN = 'https://dokanlyapp.pages.dev';
export async function boot() {
  const mod = await import(path.join(root, 'site/_worker.js') + '?i=' + (n++));
  const worker = mod.default; const I = mod._internals; I.reset();
  const env = { DB: makeD1() }; let ip = 1;
  I.io.fetch = async (u) => (I.mock ? I.mock(String(u)) : new Response('no mock', { status: 599 }));
  function client() {
    let cookie = ''; const myIp = '10.0.0.' + (ip++);
    async function req(p, { method = 'GET', body, headers = {}, raw = false } = {}) {
      const h = { 'cf-connecting-ip': myIp, ...headers };
      if (body !== undefined) h['content-type'] = h['content-type'] || 'application/json';
      if (method !== 'GET' && !('origin' in headers)) h.origin = ORIGIN;
      if (cookie) h.cookie = cookie;
      const r = await worker.fetch(new Request(ORIGIN + p, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), redirect: 'manual' }), env, { waitUntil() {} });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = /Max-Age=0/.test(sc) ? '' : sc.split(';')[0];
      if (raw) return r;
      const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (_) {}
      return { status: r.status, headers: r.headers, text, json: j };
    }
    return { req, get cookie() { return cookie; }, set cookie(c) { cookie = c; } };
  }
  return { worker, I, env, client };
}
let mob = 9000000000;
export function acct(o = {}) { mob++; return { shop_name: 'Shop ' + mob, owner_name: 'Owner', mobile: String(mob), slug: 'shop-' + mob, password: 'Secret#123', confirm: 'Secret#123', ...o }; }
export async function bootPlatform() {
  const b = await boot(); const a = b.client();
  const r = await a.req('/api/setup', { method: 'POST', body: { ...acct({ shop_name: 'B Pay Store', slug: 'bpay-store', mobile: '9734000001' }), code: SETUP_CODE } });
  if (r.status !== 200) throw new Error('setup failed ' + r.text); return { ...b, owner: a };
}
export async function signup(b, o = {}) { const c = b.client(); const r = await c.req('/api/signup', { method: 'POST', body: acct(o) }); if (r.status !== 200) throw new Error('signup failed ' + r.text); return c; }
export async function item(c, o = {}) { const r = await c.req('/api/app/items', { method: 'POST', body: { name: 'Type-C Cable 1m', category: 'cables', buy_price: 60, sell_price: 149, mrp: 299, stock: 10, low_stock: 3, ...o } }); if (r.status !== 200) throw new Error('item failed ' + r.text); return r.json.id; }
export async function setShop(c, o) { const r = await c.req('/api/app/settings', { method: 'PUT', body: o }); if (r.status !== 200) throw new Error('settings failed ' + r.text); }
