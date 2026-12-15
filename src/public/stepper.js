// Zepio build: ADD quantity stepper (Grocery/Food cards) + Reorder. Uses the SAME cart storage as shop.js:
//   cart:<slug>  = { "productId:variantId": qty }    (variantId 0 = no variant)
//   cart:all     = { slug: cart }                    (one-cart shops, header data-onecart="1")
//   cartp:<slug> = { "productId:variantId": price }  (line prices, for cart totals)
// shop.js refreshes its own UI on its writes; this file mirrors those writes, refreshes the visible
// cart count / floating cart bar itself, and opens the drawer by clicking #cartBtn (shop.js handles it).
(function () {
  'use strict';
  var head = document.querySelector('header.top[data-shop]');
  if (!head) return;
  var slug = head.dataset.shop;
  var onecart = head.dataset.onecart === '1';
  var closed = document.body.classList.contains('shopclosed');

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function key(pid, vid) { return pid + ':' + (vid || 0); }
  function norm(cart) {
    var out = {};
    if (cart && typeof cart === 'object') Object.keys(cart).forEach(function (k) {
      var p = String(k).split(':'); var pid = Number(p[0]) || 0, vid = Number(p[1]) || 0;
      var q = Math.floor(Number(cart[k]) || 0);
      if (pid > 0 && q > 0) out[key(pid, vid)] = (out[key(pid, vid)] || 0) + q;
    });
    return out;
  }
  function readCart(sx) {
    var c = null;
    if (onecart) { var all = lsGet('cart:all', {}); if (all && all[sx]) c = all[sx]; }
    if (!c) c = lsGet('cart:' + sx, {});
    return norm(c);
  }
  function writeCart(sx, cart) {
    cart = norm(cart);
    lsSet('cart:' + sx, cart);
    if (onecart) { var all = lsGet('cart:all', {}); all[sx] = cart; lsSet('cart:all', all); }
    return cart;
  }
  function readPrices(sx) {
    var p = null;
    if (onecart) { var all = lsGet('cartp:all', {}); if (all && all[sx]) p = all[sx]; }
    if (!p) p = lsGet('cartp:' + sx, {});
    var out = {};
    if (p && typeof p === 'object') Object.keys(p).forEach(function (k) {
      var parts = String(k).split(':'); var pid = Number(parts[0]) || 0;
      if (pid > 0) out[key(pid, Number(parts[1]) || 0)] = Number(p[k]) || 0;
    });
    return out;
  }
  function setPrice(sx, k, price) {
    var p = readPrices(sx); p[k] = Number(price) || 0;
    lsSet('cartp:' + sx, p);
    if (onecart) { var all = lsGet('cartp:all', {}); all[sx] = p; lsSet('cartp:all', all); }
  }
  function rs(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.className = 'show';
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = ''; }, 2400);
  }
  function shopsInCart() {
    var set = {}; set[slug] = 1;
    if (onecart) Object.keys(lsGet('cart:all', {}) || {}).forEach(function (s) { set[s] = 1; });
    return Object.keys(set);
  }
  function totals() {
    var n = 0, total = 0;
    shopsInCart().forEach(function (sx) {
      var cart = readCart(sx), prices = readPrices(sx);
      Object.keys(cart).forEach(function (k) { n += cart[k]; total += cart[k] * (prices[k] || 0); });
    });
    return { n: n, total: total };
  }
  function refreshBar() {
    var t = totals();
    var badge = document.getElementById('cartCount');
    if (badge) {
      if (badge.textContent !== String(t.n) && t.n) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
      badge.textContent = t.n; badge.hidden = !t.n;
    }
    var onCartPage = !!(document.getElementById('cart') || document.getElementById('checkout') || document.getElementById('cartAll'));
    var label = t.n + ' item' + (t.n > 1 ? 's' : '') + (t.total > 0 ? ' · ' + rs(t.total) : '');
    var fc = document.getElementById('fcart');
    if (fc) {
      var show = t.n > 0 && !onCartPage && !document.querySelector('.pd');
      fc.hidden = !show; document.body.classList.toggle('hasfc', show);
      if (show) { var ft = document.getElementById('fcTxt'); if (ft) ft.textContent = label; }
    }
    var st = document.getElementById('stickyCart');
    if (st) { st.hidden = !(t.n > 0 && !onCartPage); var stx = document.getElementById('stickyTxt'); if (stx) stx.textContent = label; }
  }
  var saveTimer = null;
  function saveCartSoon() { // mirror shop.js: keep the server-side saved cart fresh for known customers
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        var phone = String((lsGet('addr', {}) || {}).phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
        if (!/^[6-9]\d{9}$/.test(phone)) return;
        var cart = readCart(slug);
        var items = Object.keys(cart).map(function (k) {
          var p = k.split(':'); var it = { id: Number(p[0]), qty: cart[k] };
          if (Number(p[1])) it.variant_id = Number(p[1]);
          return it;
        });
        if (!items.length) return;
        fetch('/api/s/' + encodeURIComponent(slug) + '/save-cart', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: phone, items: items }) }).catch(function () {});
      } catch (e) {}
    }, 1500);
  }
  function renderStepper(el) {
    var pid = Number(el.dataset.zstep) || 0, vid = Number(el.dataset.vid) || 0;
    var max = Number(el.dataset.max) || 99;
    var qty = readCart(slug)[key(pid, vid)] || 0;
    if (el.dataset.q === String(qty)) return;
    el.dataset.q = String(qty);
    if (qty > 0) el.innerHTML = '<div class="zst"><button type="button" data-zdec aria-label="One less">−</button><span aria-live="polite">' + qty + '</span><button type="button" data-zinc aria-label="One more"' + (qty >= max ? ' disabled' : '') + '>+</button></div>';
    else el.innerHTML = '<button type="button" class="zadd" data-zinc aria-label="Add to cart"' + (closed ? ' disabled' : '') + '>ADD</button>';
  }
  function renderAll() { document.querySelectorAll('.zstep[data-zstep]').forEach(renderStepper); }
  function reorder(btn) {
    var orderId = Number(btn.dataset.reorder) || 0;
    var sx = btn.dataset.shop || slug;
    if (!orderId) return;
    btn.disabled = true; var label = btn.textContent; btn.textContent = 'Adding…';
    fetch('/api/s/' + encodeURIComponent(sx) + '/reorder?order=' + orderId, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.ok === false) throw new Error(j.error || 'Could not reorder. Please try again.'); return j; }); })
      .then(function (j) {
        var items = Array.isArray(j.items) ? j.items : [];
        if (!items.length) throw new Error('Order items not found');
        var cart = readCart(sx); var added = 0;
        items.forEach(function (it) {
          var pid = Number(it.product_id) || 0; if (!pid) return;
          var vid = Number(it.variant_id) || 0;
          var qty = Math.max(1, Math.floor(Number(it.qty) || 1));
          var k = key(pid, vid);
          cart[k] = (cart[k] || 0) + qty; added++;
          if (it.price != null) setPrice(sx, k, it.price);
        });
        if (!added) throw new Error('Order items not found');
        writeCart(sx, cart);
        renderAll(); refreshBar(); saveCartSoon();
        toast('Added to cart ✓');
        if (sx === slug || onecart) { var cb = document.getElementById('cartBtn'); if (cb) cb.click(); }
        else location.href = '/s/' + encodeURIComponent(sx) + '/cart';
      })
      .catch(function (e) { toast(e.message || 'Could not reorder. Please try again.'); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  }
  document.addEventListener('click', function (ev) {
    var step = ev.target.closest('.zstep[data-zstep]');
    if (step && ev.target.closest('button')) {
      if (closed) { toast('Shop is closed now'); return; }
      var pid = Number(step.dataset.zstep) || 0, vid = Number(step.dataset.vid) || 0;
      var max = Number(step.dataset.max) || 99;
      var cart = readCart(slug); var k = key(pid, vid); var cur = cart[k] || 0;
      var next = ev.target.closest('[data-zdec]') ? cur - 1 : Math.min(max, cur + 1);
      if (next > cur && cur >= max) { toast('Only ' + max + ' in stock'); return; }
      if (next > 0) cart[k] = next; else delete cart[k];
      setPrice(slug, k, step.dataset.price);
      writeCart(slug, cart);
      renderStepper(step); refreshBar(); saveCartSoon();
      if (!cur && next) toast('Added to cart ✓');
      return;
    }
    var rb = ev.target.closest('[data-reorder]');
    if (rb) {
      if (closed) { toast('Shop is closed now'); return; }
      reorder(rb);
      return;
    }
    // shop.js may have changed the cart (drawer qty, product page): re-sync steppers after its handler runs
    setTimeout(function () { renderAll(); refreshBar(); }, 60);
  });
  window.addEventListener('pageshow', function () { renderAll(); refreshBar(); });
  renderAll(); refreshBar();
})();
