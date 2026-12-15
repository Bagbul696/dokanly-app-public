// Dokanly web push subscribe client (free VAPID push; no inline scripts — CSP).
// Buttons: <button data-push-enable data-shop-slug=".." data-audience="customer|owner" data-order-token=".."> with a nearby [data-push-status].
// Programmatic: window.dkPush.enable({ shopSlug, audience, orderToken, statusEl }) / dkPush.disable(...)
(function () {
  'use strict';
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function b64uToBytes(s) {
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s); var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64u(buf) {
    var b = new Uint8Array(buf); var s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function say(el, msg) { if (el) el.textContent = msg; }
  function reg() {
    if (!('serviceWorker' in navigator)) return Promise.reject(new Error('unsupported'));
    return navigator.serviceWorker.getRegistration('/').then(function (r) { return r || navigator.serviceWorker.register('/sw.js'); })
      .then(function () { return navigator.serviceWorker.ready; });
  }
  function postJson(url, method, data) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.ok === false) throw new Error(j.error || 'Something went wrong'); return j; }); });
  }
  function saveSub(sub, opt) {
    var j = sub.toJSON(); var keys = j.keys || {};
    var payload = { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh || '', auth: keys.auth || '' } };
    if (opt.audience === 'owner') return postJson('/api/app/push', 'POST', payload);
    payload.shop_slug = opt.shopSlug || '';
    if (opt.orderToken) payload.order_token = opt.orderToken;
    return postJson('/api/customer/push', 'POST', payload);
  }
  function currentSub() { return reg().then(function (r) { return r.pushManager.getSubscription(); }); }
  function enable(opt) {
    opt = opt || {}; var el = opt.statusEl || null;
    if (!supported) { say(el, 'Notifications need a newer browser. On iPhone, first add this shop to your Home Screen, then tap again.'); return Promise.resolve({ ok: false, reason: 'unsupported' }); }
    say(el, 'Asking your phone for permission…');
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { say(el, 'Permission was not given. You can allow notifications in your browser settings and tap again.'); return { ok: false, reason: 'denied' }; }
      return reg().then(function (r) {
        return fetch('/api/customer/push-key', { credentials: 'same-origin' }).then(function (x) { return x.json(); }).then(function (j) {
          if (!j || !j.public_key) throw new Error('Notifications are not ready yet. Please try again later.');
          var key = b64uToBytes(j.public_key);
          return r.pushManager.getSubscription().then(function (old) {
            var same = false;
            try { same = !!(old && old.options && old.options.applicationServerKey && bytesToB64u(old.options.applicationServerKey) === j.public_key); } catch (_) {}
            var ready = old && !same ? old.unsubscribe() : Promise.resolve(true);
            return ready.then(function () {
              return (old && same) ? old : r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
            });
          });
        }).then(function (sub) { return saveSub(sub, opt).then(function () { say(el, 'Done ✓ Notifications are ON on this phone.'); return { ok: true }; }); });
      });
    }).catch(function (e) { say(el, (e && e.message) || 'Could not turn on notifications. Please try again.'); return { ok: false, reason: 'error' }; });
  }
  function disable(opt) {
    opt = opt || {}; var el = opt.statusEl || null;
    if (!supported) return Promise.resolve({ ok: false });
    return currentSub().then(function (sub) {
      if (!sub) { say(el, 'Notifications are already off on this phone.'); return { ok: true }; }
      var endpoint = sub.endpoint;
      var del = opt.audience === 'owner'
        ? postJson('/api/app/push', 'DELETE', { endpoint: endpoint })
        : postJson('/api/customer/push', 'DELETE', { endpoint: endpoint, shop_slug: opt.shopSlug || '', order_token: opt.orderToken || '' });
      return del.catch(function () {}).then(function () { return sub.unsubscribe(); }).then(function () { say(el, 'Notifications are OFF on this phone.'); return { ok: true }; });
    }).catch(function () { say(el, 'Could not turn off notifications. Please try again.'); return { ok: false }; });
  }
  function state() {
    if (!supported) return Promise.resolve({ supported: false, subscribed: false, permission: 'unsupported' });
    return currentSub().then(function (sub) { return { supported: true, subscribed: !!sub, permission: Notification.permission }; })
      .catch(function () { return { supported: true, subscribed: false, permission: Notification.permission }; });
  }
  function bind(btn) {
    var box = btn.closest('section, form, div') || document;
    var el = box.querySelector('[data-push-status]');
    var opt = { shopSlug: btn.getAttribute('data-shop-slug') || '', audience: btn.getAttribute('data-audience') || 'customer', orderToken: btn.getAttribute('data-order-token') || '', statusEl: el };
    var onText = btn.getAttribute('data-push-on') || 'Turn off notifications on this phone';
    var offText = btn.textContent;
    function paint(subscribed) { btn.textContent = subscribed ? onText : offText; btn.setAttribute('data-push-state', subscribed ? 'on' : 'off'); }
    state().then(function (s) {
      if (!s.supported) { say(el, 'Notifications need a newer browser. On iPhone, add this shop to your Home Screen first.'); btn.disabled = true; return; }
      paint(s.subscribed);
      if (s.subscribed) say(el, 'Notifications are ON on this phone ✓');
      else if (s.permission === 'denied') say(el, 'Notifications are blocked in browser settings. Allow them there, then tap the button.');
    });
    btn.addEventListener('click', function () {
      btn.disabled = true;
      var done = function () { btn.disabled = false; state().then(function (s) { paint(s.subscribed); }); };
      if (btn.getAttribute('data-push-state') === 'on') disable(opt).then(done, done);
      else enable(opt).then(done, done);
    });
  }
  window.dkPush = { enable: enable, disable: disable, state: state, supported: supported };
  function init() { var btns = document.querySelectorAll('[data-push-enable]'); for (var i = 0; i < btns.length; i++) bind(btns[i]); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
