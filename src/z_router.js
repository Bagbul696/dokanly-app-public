
// ---------------------------------------------------------------- router
const io = { fetch: (u, i) => fetch(u, i) }; // swapped in tests
function serveAsset(name, req) {
  const a = ASSETS_MAP[name]; if (!a) return notFound();
  const h = { 'content-type': a.type, etag: a.etag, 'cache-control': name === 'sw.js' ? 'no-cache' : (new URL(req.url).searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600') };
  if (name === 'sw.js') h['service-worker-allowed'] = '/';
  if (req.headers.get('if-none-match') === a.etag) return new Response(null, { status: 304, headers: headers(h) });
  return new Response(a.b64 ? b64ToBytes(a.b64) : a.body, { headers: headers(h) });
}
function manifest(name, start, short) {
  return new Response(JSON.stringify({ name, short_name: short || name.slice(0, 12), start_url: start, scope: '/', display: 'standalone', orientation: 'any', background_color: '#ffffff', theme_color: '#1a56db', description: APP_TAGLINE,
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' }, { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }] }),
    { headers: headers({ 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' }) });
}
const redirect = (to, h = {}) => new Response(null, { status: 302, headers: headers({ location: to, 'cache-control': 'no-store', ...h }) });
// D1-limit guard (2026-12-12): logged-out public store pages are edge-cached for a
// short TTL so visitor/crawler traffic does not re-run every D1 query per view
// (the free-tier daily row-read limit took the whole shop down twice). Only pages
// with NO personalization qualify: any owner/customer session cookie, any query
// param other than lang, or a cart/checkout/account/search path = never cached.
const PUB_CACHE_TTL = 180; // seconds; price/stock may take this long to show publicly
function publicCacheKey(req, url) {
  if (req.method !== 'GET') return null;
  const cookie = req.headers.get('cookie') || '';
  if (/(?:^|;\s*)(__Host-bps|dk_cust)=/.test(cookie)) return null; // logged-in: always live
  for (const k of url.searchParams.keys()) if (k !== 'lang') return null;
  const p = url.pathname;
  const ok = p === '/' || p === '/privacy-policy' || p === '/privacy'
    || /^\/s\/[a-z0-9-]{3,30}(\/|\/c\/[a-z0-9-]{1,40}|\/p\/\d{1,9}(?:-[a-z0-9-]*)?|\/page\/[a-z]{3,12})?$/.test(p);
  if (!ok) return null;
  const lang = url.searchParams.get('lang');
  return new Request(url.origin + p + (lang === 'hi' || lang === 'en' ? '?lang=' + lang : ''), { method: 'GET' });
}
const edgeCache = () => (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
async function storeCtx(DB, slug, req, url) {
  const shop = await DB.prepare(`SELECT * FROM shops WHERE slug=?`).bind(slug).first(); if (!shop) return null;
  const s = await shopSettings(DB, shop); const d = parseDesign(s.store_design);
  const ownerId = await ownerOfShop(DB, shop.id);
  const siblings = ownerId ? await ownerShops(DB, ownerId) : [shop];
  const os = await ownerSettings(DB, ownerId);
  const langQ = url && url.searchParams.get('lang');
  const lang = (langQ === 'hi' || langQ === 'en') ? langQ : (s.store_lang === 'hi' ? 'hi' : 'en');
  return { shop, s, d, plan: await planOf(DB, shop), dv: hash32(JSON.stringify(d)), pages: PAGES.filter((p) => s['page_' + p[0]]), base: '/s/' + shop.slug, cats: await shopCats(DB, shop.id),
    owner_id: ownerId, siblings: siblings.map((x) => ({ id: x.id, slug: x.slug, name: x.name })), onecart_on: String(os.onecart_on) !== '0', lang, customer: req ? await customerOf(req, DB) : null, google_client_id: (await getSetting(DB, 'google_client_id')) || '', apps: await shopApps(DB, shop.id), sales: await activeSalesEvents(DB, shop.id) };
}
async function handle(req, env, ctx) {
  const url = new URL(req.url); const path = url.pathname; const m = req.method; const DB = env.DB;
  if (!['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].includes(m)) return new Response('Method not allowed', { status: 405, headers: headers() });
  const STATIC = { '/shop.css': 'shop.css', '/app.css': 'app.css', '/bill.css': 'bill.css', '/shop.js': 'shop.js', '/app.js': 'app.js', '/bill.js': 'bill.js',
    '/scan-lib.js': 'scan-lib.js', '/xlsx.js': 'xlsx.js', '/photo.js': 'photo.js', '/scratch.js': 'scratch.js', '/push.js': 'push.js', '/stepper.js': 'stepper.js', '/sw.js': 'sw.js', '/offline.html': 'offline.html', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png', '/icon-maskable-512.png': 'icon-maskable-512.png', '/favicon.ico': 'favicon.ico',
    '/icon-maskable-192.png': 'icon-maskable-192.png', '/apple-touch-icon.png': 'apple-touch-icon.png', '/icon.svg': 'icon.svg', '/logo.svg': 'logo.svg', '/qr.js': 'qr.js' };
  for (const id of STORE_THEME_IDS) STATIC['/st/' + id + '.css'] = 'st-' + id + '.css';
  if (STATIC[path] && (m === 'GET' || m === 'HEAD')) return serveAsset(STATIC[path], req);
  if (path === '/manifest.webmanifest' || path === '/app.webmanifest') return manifest(APP_NAME, '/app', 'Dokanly');
  if (path === '/robots.txt') return new Response(`User-agent: *\nDisallow: /app\nDisallow: /owner\nDisallow: /setup\nDisallow: /api/\nDisallow: /o/\nDisallow: /b/\nDisallow: /ad/\n`, { headers: headers({ 'content-type': 'text/plain; charset=utf-8' }) });
  await ensure(env);
  // owner scripts are platform-only: a normal shopkeeper (or a logged-out visitor) gets the same 404 as /owner
  if ((path === '/owner.js' || path === '/ownerpanel.js') && (m === 'GET' || m === 'HEAD')) { const ses = await sessionOf(req, DB); if (!ses || !ses.user.is_platform) return notFound(); return serveAsset(path.slice(1), req); }
  if (path === '/.well-known/assetlinks.json' && (m === 'GET' || m === 'HEAD')) return assetLinks(env);
  if (path === '/api/backup-export' && (m === 'GET' || m === 'HEAD')) return apiBackupExport(req, env);
  const im = /^\/img\/(\d{1,10})$/.exec(path); if (im && (m === 'GET' || m === 'HEAD')) return serveImage(DB, Number(im[1]), req);
  if (m === 'GET' || m === 'HEAD') {
    if (path === '/') { const rf = await refShop(DB, refSlug(url.searchParams.get('ref'))); return html(landingPage((await getPlatform(DB)).signup_open === '1', rf), 200, rf ? { 'set-cookie': refCookie(rf.slug) } : {}); }
    if (path === '/login') { if (await sessionOf(req, DB)) return redirect('/app'); return html(loginPage(!!(await getSetting(DB, 'google_client_id')))); }
    if (path === '/signup') return html(signupPage((await getPlatform(DB)).signup_open === '1'));
    if (path === '/privacy-policy' || path === '/privacy') return html(privacyPolicyPage());
    if (path === '/setup') return (await platformExists(DB)) ? notFound() : html(setupPage(), 200, { 'cache-control': 'no-store' });
    if (path === '/app' || path === '/app/') { const ses = await sessionOf(req, DB); if (!ses) return redirect('/login'); if (ses.shop.blocked && !ses.user.is_platform) return redirect('/login', { 'set-cookie': clearCookie }); return html(appShell(ses), 200, { 'cache-control': 'no-store' }); }
    if (path === '/app/labels') { const ses = await sessionOf(req, DB); if (!ses) return redirect('/login'); return labelsPage(env, ses.shop.id, url); }
    if (path === '/owner') { const ses = await sessionOf(req, DB); if (!ses || !ses.user.is_platform) return notFound(); return html(ownerShell(), 200, { 'cache-control': 'no-store' }); }
    const om = /^\/o\/([0-9a-f]{32})$/.exec(path); if (om) return orderPage(env, url.origin, om[1]);
    const bm = /^\/b\/([0-9a-f]{32})$/.exec(path); if (bm) return billPage(env, bm[1], url.searchParams.get('gift') === '1', url.origin);
    const invm = /^\/i\/([0-9a-f]{32})$/.exec(path); if (invm) return invoicePage(env, invm[1]);
    const adm = /^\/ad\/(\d{1,9})$/.exec(path); if (adm) return adClick(DB, Number(adm[1]));
  }
  const sm = /^\/s\/([a-z0-9-]{3,30})(\/.*)?$/.exec(path);
  if (sm && (m === 'GET' || m === 'HEAD')) {
    const c = await storeCtx(DB, sm[1], req, url); if (!c) return notFound();
    const pv = storeThemeId(url.searchParams.get('theme_preview')); // "Preview" in Store design: show a theme without saving it
    if (pv) { const T = STORE_THEMES.find((x) => x.id === pv); c.d = cleanDesign({ ...c.d, theme: pv, color: T.color, header: T.header, font: T.font, buttons: T.buttons }); c.dv = hash32(JSON.stringify(c.d)); c.preview = pv; }
    if (sm[2] === '/manifest.webmanifest') return manifest(c.s.shop_name, c.base, c.s.shop_name.slice(0, 12));
    if (sm[2] === '/theme.css') return themeResponse(c, req);
    if (sm[2] === '/sitemap.xml') return sitemapPage(env, c, url.origin);
    if (sm[2] === '/feed.json') return feedPage(env, c, url.origin);
    if (sm[2] === '/rzp-callback') return rzpCallbackPage(req, env, c, url);
    if (sm[2] === '/pay-return') return payReturnPage(req, env, c, url);
    if (c.shop.blocked || c.s.store_on !== '1') return closedStore(c.s);
    const sub = sm[2] || '';
    if (ctx && ctx.waitUntil) ctx.waitUntil(lazySweeps(env, DB, c.shop.id, ctx)); else lazySweeps(env, DB, c.shop.id, ctx);
    if (m === 'GET' && (sub === '' || sub === '/' || /^\/(c|p|page)\/[^/]+$/.test(sub) || sub === '/search')) c.ad = await pickAd(DB, 'store', c.plan); // small house ad above the footer, free shops only
    if (sub === '' || sub === '/') return storeHome(env, c);
    const cm = /^\/c\/([a-z0-9-]{1,40})$/.exec(sub); if (cm) return catPage(env, c, cm[1], url);
    const pm = /^\/p\/(\d{1,9})(?:-[a-z0-9-]*)?$/.exec(sub); if (pm) return productPage(env, c, Number(pm[1]), url, req);
    if (sub === '/search') return searchPage(env, c, url);
    if (sub === '/cart') return cartPage(c);
    if (sub === '/cart-all') return cartAllPage(env, c);
    if (sub === '/checkout') return checkoutPage(env, c, url);
    if (sub === '/track') return trackPage(req, env, c, url);
    if (sub === '/account') return accountPage(env, c, url);
    if (sub === '/wishlist') return wishlistPage(env, c);
    if (sub === '/compare') return comparePage(env, c, url);
    if (sub === '/menu') return menuPage(env, c);
    if (sub === '/self-checkout') return selfCheckoutPage(env, c);
    if (sub === '/boy') return boyPage(env, c);
    const gm = /^\/group\/([0-9a-f]{32}|[A-Z0-9]{16})$/.exec(sub); if (gm) return groupPage(env, c, gm[1]);
    const vm = /^\/verify\/([A-Z0-9]{6,16})$/.exec(sub); if (vm) return verifyPage(env, c, vm[1]);
    const pgm = /^\/page\/([a-z]{3,12})$/.exec(sub); if (pgm) return storePage(env, c, pgm[1]);
    return notFound();
  }
  // public API (v2 handlers first; null falls through to the v1 cart/order/coupon handlers)
  const am = /^\/api\/s\/([a-z0-9-]{3,30})\/([a-z0-9-]+)$/.exec(path);
  if (am) {
    const c = await storeCtx(DB, am[1], req, url); if (!c || c.shop.blocked || c.s.store_on !== '1') return bad('Shop not found', 404);
    const v2 = await apiPublicV2(req, env, c.shop, c.s, c.d, am[2], m, url);
    if (v2) return v2;
    if (am[2] === 'cart' && m === 'GET') return apiCart(env, c.shop, url);
    if (am[2] === 'order' && m === 'POST') return apiPlaceOrder(req, env, c);
    if (am[2] === 'coupon' && m === 'POST') return apiCouponCheck(req, env, c);
    return bad('Not found', 404);
  }
  if (path === '/api/logout' && m === 'POST') { const tok = cookieOf(req, COOKIE); if (tok && /^[0-9a-f]{64}$/.test(tok)) await DB.prepare(`DELETE FROM sessions WHERE id_hash=?`).bind(await sha256hex(tok)).run(); return json({ ok: true }, 200, { 'set-cookie': clearCookie }); }
  if (path.startsWith('/api/customer/')) return apiCustomer(req, env, path, m, url);
  if (path === '/api/rzp/webhook' && m === 'POST') return apiRzpWebhook(req, env);
  const pwm = /^\/api\/pay\/(phonepe\/webhook|paytm\/callback|alert)\/([a-z0-9-]{3,30})$/.exec(path);
  if (pwm && m === 'POST') return pwm[1] === 'alert' ? apiPayAlert(req, env, pwm[2]) : pwm[1] === 'phonepe/webhook' ? apiPhonePeWebhook(req, env, pwm[2]) : apiPaytmCallback(req, env, pwm[2]);
  if (path === '/api/drive/callback' && m === 'GET') return apiDriveCallback(req, env, url);
  if (path === '/api/order/utr' && m === 'POST') return apiUtr(req, env);
  if (path === '/api/setup' && m === 'POST') return apiSetup(req, env);
  if (path === '/api/signup' && m === 'POST') return apiSignup(req, env);
  if (path === '/api/login' && m === 'POST') return apiLogin(req, env);
  if (path === '/api/login/email' && m === 'POST') return apiLoginEmail(req, env);
  if (path === '/api/login/google' && m === 'POST') return apiLoginGoogle(req, env);
  if (path === '/api/login/google-start' && m === 'GET') return apiLoginGoogleStart(req, env);
  if (path === '/api/login/google-callback' && m === 'GET') return apiLoginGoogleCallback(req, env);
  if (path === '/api/auth/config' && m === 'GET') return apiAuthConfig(req, env);
  if (path.startsWith('/api/account/')) {
    const ses = await sessionOf(req, DB); if (!ses) return bad('Please log in', 401);
    if (m !== 'GET' && !sameOrigin(req)) return bad('Bad origin', 403);
    if (path === '/api/account/email' && m === 'POST') return apiAccountEmail(req, env, ses);
    if (path === '/api/account/google-link' && m === 'POST') return apiAccountGoogleLink(req, env, ses);
    return bad('Not found', 404);
  }
  if (path.startsWith('/api/app/')) {
    const ses = await sessionOf(req, DB); if (!ses) return bad('Please log in', 401);
    if (m !== 'GET' && !sameOrigin(req)) return bad('Bad origin', 403);
    if (ctx && ctx.waitUntil) ctx.waitUntil(lazySweeps(env, DB, ses.shop.id, ctx)); else lazySweeps(env, DB, ses.shop.id, ctx);
    const v2 = await apiAppV2(req, env, ses, path, m, url);
    if (v2) return v2;
    if (path.startsWith('/api/app/pay/')) { const pr = await apiAppPay(req, env, ses, path, m, url); if (pr) return pr; }
    return apiApp(req, env, ses, path.slice(9), url);
  }
  if (path.startsWith('/api/owner/')) {
    const ses = await sessionOf(req, DB); if (!ses || !ses.user.is_platform) return bad('Not found', 404);
    if (m !== 'GET' && !sameOrigin(req)) return bad('Bad origin', 403);
    const v2 = await apiOwnerV2(req, env, ses, path, m, url);
    if (v2) return v2;
    return apiOwner(req, env, ses, path.slice(11), url);
  }
  if (path.startsWith('/api/')) return bad('Not found', 404);
  return notFound();
}
const _internals = { publicCacheKey, PUB_CACHE_TTL, shopOpenNow, scratchCfg, scratchPrizes, pushB64uEncode, pushB64uDecode, historyRange, historyTypes, storeThemeId, appThemeId, STORE_THEME_IDS, cleanDesign, pageHtml, themeCss, safeLink, SECTION_IDS, io, reset() { ensured = null; }, reorderQty, reorderNote, dueReminder, reportNote, validUTR, cleanUTR, cleanPhone, validPin, validUpiId, orderCharges, billTotals, calcEval, calcLabel, upiLink, internalBarcode, validEan13, ean13Check, barcodeSvg, importRow, catSlug, qrSvg, billUpi, billUpiAmount, planOf, FREE_THEMES, coinCfg, coinsEarn, coinRedeem, cleanCouponCode, couponDiscount, deadDaysOk, MIGRATIONS, APP_VERSION,
  gstCalc, amountInWords, deliveryFor, parseZones, emiMonthly, emiSchedule, creditScore, fakeDiscount, buyNowOrWait, pricePrediction, marginCalc, spinPick, loyaltyLevel, shopHealthScore, roundPrice, unitConvert, sizeSuggest, returnWindowOk, reorderSmart, cashFlowForecast, ageingBuckets, trialBalanceFromEntries, hsnSummaryCalc, mergeUsersCalc, deadStockSalePrice, aiDescriptionTemplate, aiTagsTemplate, aiReplyTemplate, storeStr, STORE_APPS, STORE_APP_IDS, APP_OPEN, upiLink, qrSvg, validUpiId, THEME_ALIAS, SETTING_TYPES, DEFAULTS, cleanEmail, parsePayAlert, payPaise, ptChecksum, ptVerify, payMethodOf, payReady, famFeeEstimate, payReceiverOf };
export { _internals };
export default {
  async fetch(req, env, ctx) {
    try {
      const ck = publicCacheKey(req, new URL(req.url)); const cache = ck && edgeCache();
      if (cache) {
        try { const hit = await cache.match(ck); if (hit) { const h = new Headers(hit.headers); h.set('x-dk-cache', 'HIT'); return new Response(hit.body, { status: hit.status, headers: h }); } } catch (_) {}
      }
      const res = await handle(req, env, ctx);
      if (cache && res.status === 200 && !res.headers.get('set-cookie') && /text\/html/.test(res.headers.get('content-type') || '')) {
        const h = new Headers(res.headers);
        h.set('cache-control', `public, max-age=${PUB_CACHE_TTL}, s-maxage=${PUB_CACHE_TTL}`);
        h.set('x-dk-cache', 'MISS');
        const out = new Response(res.body, { status: res.status, headers: h });
        const put = cache.put(ck, out.clone()).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(put);
        return out;
      }
      return res;
    }
    catch (e) { console.log('error', e && e.stack || e); return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500); }
  },
};
