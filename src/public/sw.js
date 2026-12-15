// Service worker: versioned files cache-first; pages stale-while-revalidate (fast on slow phones), never API/order/bill pages.
// Slow-net safe: assets are cached one by one — one failed download never fails the install; missing assets retry on activate and on demand; the app shell is precached so the app opens offline.
const V = '__BUILD__'; const CORE = __CORE__; const EXTRA = __EXTRA__; const SC = 'static-' + V; const PC = 'pages-v18';
const putOk = async (cache, url) => { try { const r = await fetch(url, { credentials: 'same-origin' }); if (r.ok && !r.redirected && r.type === 'basic') { await cache.put(url, r); return true; } } catch (_) {} return false; };
const fillMissing = async (urls) => { const c = await caches.open(SC); const missing = []; for (const u of urls) { if (!(await c.match(u))) missing.push(u); } await Promise.allSettled(missing.map(async (u) => { if (!(await putOk(c, u))) await putOk(c, u); })); };
const precacheShell = async () => { const pc = await caches.open(PC); await putOk(pc, '/app'); await putOk(pc, '/'); };
self.addEventListener('install', (e) => { e.waitUntil((async () => { const c = await caches.open(SC); for (const u of CORE) { if (!(await c.match(u))) { if (!(await putOk(c, u))) await putOk(c, u); } } await precacheShell(); await self.skipWaiting(); })()); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { await fillMissing(CORE); const sc = await caches.open(SC); let coreOk = true; for (const u of CORE) { if (!(await sc.match(u))) coreOk = false; } const ks = await caches.keys(); await Promise.all(ks.filter((k) => (coreOk && k.startsWith('static-') && k !== SC) || k === 'pages-v1' || k === 'pages-v2' || k === 'pages-v3' || k === 'pages-v4' || k === 'pages-v5' || k === 'pages-v6' || k === 'pages-v7' || k === 'pages-v8' || k === 'pages-v9' || k === 'pages-v10' || k === 'pages-v11' || k === 'pages-v12' || k === 'pages-v13' || k === 'pages-v14' || k === 'pages-v15' || k === 'pages-v16' || k === 'pages-v17').map((k) => caches.delete(k))); await self.clients.claim(); await fillMissing(EXTRA); await precacheShell(); })()); });
self.addEventListener('message', (e) => { if (e.data === 'logout') caches.delete(PC); if (e.data === 'precache') e.waitUntil((async () => { await fillMissing(CORE.concat(EXTRA)); await precacheShell(); })()); });
// web push: show the notification; a tap focuses the app (or opens the linked page)
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { try { d = { body: e.data ? e.data.text() : '' }; } catch (_) {} }
  const url = (d && typeof d.url === 'string' && d.url.startsWith('/') && !d.url.startsWith('//')) ? d.url : '/';
  e.waitUntil(self.registration.showNotification((d && d.title) || 'Dokanly', { body: (d && d.body) || '', icon: (d && d.icon) || '/icon-192.png', badge: '/icon-192.png', data: { url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) { try { if (new URL(c.url).origin === location.origin) { if ('navigate' in c) await c.navigate(url); return c.focus(); } } catch (_) {} }
    return self.clients.openWindow(url);
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  const p = u.pathname;
  if (p.startsWith('/api/') || p.startsWith('/o/') || p.startsWith('/b/') || p.startsWith('/img/') || p === '/owner' || p === '/setup' || p === '/sw.js' || p.startsWith('/app/') || u.searchParams.has('no')) return;
  if (u.searchParams.has('v') || /\.(?:js|css|png|svg|ico)$/.test(p) || p === '/offline.html') {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r.ok) { const c = r.clone(); caches.open(SC).then((x) => x.put(req, c)); } return r; }
      catch (err) { const any = await caches.match(p, { ignoreSearch: true }); try { e.waitUntil(fillMissing(CORE.concat(EXTRA))); } catch (_) {} if (any) return any; throw err; }
    })());
    return;
  }
  if (req.mode === 'navigate' && (p === '/' || p === '/app' || p === '/login' || p === '/signup' || p.startsWith('/s/'))) {
    e.respondWith(caches.open(PC).then(async (cache) => {
      const hit = await cache.match(req, { ignoreVary: true, ignoreSearch: p === '/app' || p === '/' });
      const net = fetch(req).then((r) => { if (r.ok && !r.redirected && r.type === 'basic') cache.put(req, r.clone()); else if (r.redirected || r.status === 404) cache.delete(req); return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(async () => (p === '/app' && await caches.match('/app')) || (await caches.match('/offline.html')) || new Response('Offline', { status: 503 }));
    }));
  }
});
