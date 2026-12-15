// Dokanly photo studio: opened from the item photo upload (lazy-loaded). Free and in the browser: no paid API, no vendor.
// Nothing is uploaded here; the caller uploads the JPEG this returns when the shopkeeper taps "Use photo".
// v2.0: square crop (drag to position), optional shop-name watermark (localStorage 'dk_wm'), bundle collage photos.
// Caller contract (unchanged): window.dkPhoto(file) -> Promise<JPEG data URL | null>. Also: dkPhoto.bundle(list, title, opts?) -> Promise<JPEG data URL>.
(function () {
  'use strict';
  var FULL = 900, PREVIEW = 320, BUDGET = 600000;
  var BGS = [
    { k: 'white', n: 'White', c: ['#ffffff'] }, { k: 'sky', n: 'Light blue', c: ['#dbeafe'] }, { k: 'blue', n: 'Blue', c: ['#1a56db'] },
    { k: 'black', n: 'Black', c: ['#000000'] }, { k: 'grey', n: 'Grey', c: ['#e5e7eb'] }, { k: 'cream', n: 'Cream', c: ['#fef3c7'] },
    { k: 'g-blue', n: 'Blue to purple', c: ['#1a56db', '#7c3aed'] }, { k: 'g-peach', n: 'Peach to pink', c: ['#fed7aa', '#f9a8d4'] },
    { k: 'g-mint', n: 'Mint', c: ['#d1fae5', '#99f6e4'] }, { k: 'g-dark', n: 'Dark', c: ['#334155', '#0f172a'] }
  ];
  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function loadImage(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file); var i = new Image();
      i.onload = function () { ok({ img: i, url: url }); };
      i.onerror = function () { URL.revokeObjectURL(url); no(new Error('Could not read this photo')); };
      i.src = url;
    });
  }
  // load a File/Blob or a URL/data-URL string (bundle inputs); resolves {img, url|null}
  function loadAny(src) {
    if (src && typeof src === 'object' && typeof src.naturalWidth === 'number') return Promise.resolve({ img: src, url: null });
    if (src && typeof src === 'object') return loadImage(src);
    return new Promise(function (ok, no) {
      var i = new Image();
      try { if (/^https?:\/\//i.test(String(src)) && new URL(String(src)).origin !== location.origin) i.crossOrigin = 'anonymous'; } catch (e) {}
      i.onload = function () { ok({ img: i, url: null }); };
      i.onerror = function () { no(new Error('Could not read a photo')); };
      i.src = String(src);
    });
  }
  // a canvas of the photo scaled so its longest side is `max` px
  function scaled(img, max) {
    var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  function scaledCanvas(src, max) {
    var s = Math.min(1, max / Math.max(src.width, src.height));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
  }
  // draw img into (x,y,w,h) covering the box (centre crop), like CSS object-fit:cover
  function drawCover(g, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  // auto enhance: stretch levels between the 0.5th and 99.5th percentile of brightness, then a light sharpen
  function autoEnhance(d, w, h) {
    var hist = new Uint32Array(256), n = w * h, i, p;
    for (i = 0, p = 0; i < n; i++, p += 4) hist[(d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8]++;
    var lo = 0, hi = 255, acc = 0, lowCut = n * 0.005, highCut = n * 0.995;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= lowCut) { lo = i; break; } }
    acc = 0; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= highCut) { hi = i; break; } }
    var scale = hi - lo > 20 ? Math.min(1.7, 235 / (hi - lo)) : 1, off = -lo * scale;
    var lut = new Uint8Array(256); for (i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round(i * scale + off)));
    for (p = 0; p < d.length; p += 4) { d[p] = lut[d[p]]; d[p + 1] = lut[d[p + 1]]; d[p + 2] = lut[d[p + 2]]; }
    // sharpen: out = src + 0.5 * (src - 3x3 blur), borders untouched
    var src = new Uint8ClampedArray(d), x, y, k, q;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      q = (y * w + x) * 4;
      for (k = 0; k < 3; k++) {
        var b = (src[q - 4 - w * 4 + k] + src[q - w * 4 + k] + src[q + 4 - w * 4 + k] + src[q - 4 + k] + src[q + k] + src[q + 4 + k] + src[q - 4 + w * 4 + k] + src[q + w * 4 + k] + src[q + 4 + w * 4 + k]) / 9;
        var v = src[q + k] + 0.5 * (src[q + k] - b); d[q + k] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  // background removal, free and in the browser: the colour around the border is the background; pixels of that
  // colour that touch the border (flood fill) become transparent. Works on plain or near-plain backgrounds.
  function cutout(d, w, h) {
    var samples = [], x, y, p;
    for (x = 0; x < w; x += 3) { samples.push(x * 4, ((h - 1) * w + x) * 4); }
    for (y = 0; y < h; y += 3) { samples.push((y * w) * 4, (y * w + w - 1) * 4); }
    var med = [0, 0, 0];
    for (var c = 0; c < 3; c++) { var vals = samples.map(function (s) { return d[s + c]; }).sort(function (a, b) { return a - b; }); med[c] = vals[vals.length >> 1]; }
    var T = 46, T2 = T * T, mask = new Uint8Array(w * h), queue = new Int32Array(w * h), qh = 0, qt = 0;
    function near(p) { var dr = d[p] - med[0], dg = d[p + 1] - med[1], db = d[p + 2] - med[2]; return dr * dr + dg * dg + db * db <= T2; }
    function push(i) { if (!mask[i] && near(i * 4)) { mask[i] = 1; queue[qt++] = i; } }
    for (x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (qh < qt) {
      var i = queue[qh++], xx = i % w, yy = (i - xx) / w;
      if (xx > 0) push(i - 1); if (xx < w - 1) push(i + 1); if (yy > 0) push(i - w); if (yy < h - 1) push(i + w);
    }
    var removed = 0;
    for (i = 0, p = 0; i < w * h; i++, p += 4) { if (mask[i]) { d[p + 3] = 0; removed++; } }
    return removed / (w * h);
  }
  function fillBg(g, key, w, h) {
    var bg = BGS.filter(function (b) { return b.k === key; })[0] || BGS[0];
    if (bg.c.length === 1) { g.fillStyle = bg.c[0]; }
    else { var gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, bg.c[0]); gr.addColorStop(1, bg.c[1]); g.fillStyle = gr; }
    g.fillRect(0, 0, w, h);
  }
  // diagonal shop-name watermark at the bottom-right corner
  function drawWatermark(g, w, h, text) {
    text = String(text || '').trim(); if (!text) return;
    var fs = Math.max(15, Math.round(w * 0.038));
    g.save(); g.translate(w - 12, h - 10); g.rotate(-0.32);
    g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.font = '700 ' + fs + 'px system-ui,sans-serif';
    while (g.measureText(text).width > w * 0.62 && fs > 11) { fs -= 2; g.font = '700 ' + fs + 'px system-ui,sans-serif'; }
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 6; g.shadowOffsetY = 1;
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText(text, 0, 0);
    g.restore();
  }
  // st: { bg: 'orig' | key, enhance: bool, cut: bool }; returns { canvas, removed }
  function render(base, st) {
    var w = base.width, h = base.height;
    var work = document.createElement('canvas'); work.width = w; work.height = h;
    var g = work.getContext('2d', { willReadFrequently: true }); g.drawImage(base, 0, 0);
    var id = g.getImageData(0, 0, w, h), removed = null;
    if (st.enhance) autoEnhance(id.data, w, h);
    if (st.cut) removed = cutout(id.data, w, h);
    g.putImageData(id, 0, 0);
    var out = document.createElement('canvas'); out.width = w; out.height = h; var og = out.getContext('2d');
    if (st.cut || st.bg !== 'orig') fillBg(og, st.cut && st.bg === 'orig' ? 'white' : st.bg, w, h);
    else { og.fillStyle = '#ffffff'; og.fillRect(0, 0, w, h); }
    og.drawImage(work, 0, 0);
    return { canvas: out, removed: removed };
  }
  function encode(canvas) {
    var q = 0.8, d = canvas.toDataURL('image/jpeg', q);
    while (d.length > BUDGET && q > 0.4) { q -= 0.1; d = canvas.toDataURL('image/jpeg', q); }
    return d;
  }
  // ---- bundle collage: up to 4 product images on a 1200x1200 canvas with a title band at the bottom
  function bundleCanvas(imgs, title, shop, wmText) {
    var W = 1200, H = 1200, BAND = 168, PAD = 30, GAP = 18;
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    g.fillStyle = '#f8fafc'; g.fillRect(0, 0, W, H);
    var gx = PAD, gy = PAD, gw = W - PAD * 2, gh = H - BAND - PAD * 2;
    var n = imgs.length, cells = [];
    if (n === 1) cells = [[gx, gy, gw, gh]];
    else if (n === 2) { var w2 = (gw - GAP) / 2; cells = [[gx, gy, w2, gh], [gx + w2 + GAP, gy, w2, gh]]; }
    else if (n === 3) { var w3 = (gw - GAP) / 2, h3 = (gh - GAP) / 2; cells = [[gx, gy, w3, h3], [gx + w3 + GAP, gy, w3, h3], [gx, gy + h3 + GAP, gw, h3]]; }
    else { var w4 = (gw - GAP) / 2, h4 = (gh - GAP) / 2; cells = [[gx, gy, w4, h4], [gx + w4 + GAP, gy, w4, h4], [gx, gy + h4 + GAP, w4, h4], [gx + w4 + GAP, gy + h4 + GAP, w4, h4]]; }
    cells.forEach(function (cell, i) {
      var x = cell[0], y = cell[1], w = cell[2], h = cell[3];
      g.save(); g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, 22); else g.rect(x, y, w, h);
      g.clip(); g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h); drawCover(g, imgs[i], x, y, w, h); g.restore();
      g.strokeStyle = '#e2e8f0'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    });
    // title band
    g.fillStyle = '#111827'; g.fillRect(0, H - BAND, W, BAND);
    var main = String(title || '').trim() || String(shop || '').trim() || 'Bundle offer';
    var sub = String(shop || '').trim(); if (sub === main) sub = '';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
    var fs = 58; g.font = '800 ' + fs + 'px system-ui,sans-serif';
    while (g.measureText(main).width > W - 80 && fs > 26) { fs -= 4; g.font = '800 ' + fs + 'px system-ui,sans-serif'; }
    g.fillText(main, W / 2, H - BAND + (sub ? 62 : BAND / 2));
    if (sub) { g.font = '600 32px system-ui,sans-serif'; g.fillStyle = '#cbd5e1'; g.fillText(sub, W / 2, H - BAND + 122); }
    if (wmText) drawWatermark(g, W, H - BAND + 8, wmText);
    return c;
  }
  // dkPhoto.bundle(filesOrUrls, title, opts?) -> Promise<JPEG data URL>. opts: { shop, watermark }.
  // Uses the first 4 images that load; rejects only when none load.
  function bundle(list, title, opts) {
    opts = opts || {}; if (title && typeof title === 'object') { opts = title; title = opts.title || ''; }
    var items = [];
    if (list) { for (var i = 0; i < list.length && items.length < 8; i++) if (list[i]) items.push(list[i]); }
    if (!items.length) return Promise.reject(new Error('Pick at least one photo for the bundle'));
    return Promise.all(items.map(function (s) { return loadAny(s).then(function (L) { return L; }, function () { return null; }); })).then(function (loaded) {
      var imgs = [], urls = [];
      loaded.forEach(function (L) { if (L && imgs.length < 4) { imgs.push(L.img); if (L.url) urls.push(L.url); } });
      if (!imgs.length) throw new Error('Could not read those photos');
      var data = encode(bundleCanvas(imgs, title, opts.shop || '', opts.watermark || ''));
      urls.forEach(function (u) { URL.revokeObjectURL(u); });
      return data;
    });
  }
  function swatches(st) {
    return BGS.map(function (b) {
      return '<button type="button" data-bg="' + b.k + '" aria-label="' + b.n + '" title="' + b.n + '" aria-pressed="' + (st.bg === b.k ? 'true' : 'false') + '"></button>';
    }).join('');
  }
  function escA(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  // styles for the v2 studio panels (crop / bundle / watermark); injected once so app.css stays untouched
  function injectStyle() {
    if (document.getElementById('dkps-style')) return;
    var s = document.createElement('style'); s.id = 'dkps-style';
    s.textContent = '.dkps-crop{position:relative;background:#0f172a;border-radius:12px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}'
      + '.dkps-crop img{display:block;width:100%;height:auto;max-height:46vh;object-fit:contain;pointer-events:none}'
      + '.dkps-ov{position:absolute;border:2px solid #fff;border-radius:4px;box-shadow:0 0 0 9999px rgba(0,0,0,.48);cursor:move;touch-action:none}'
      + '.dkps-ov:after{content:"";position:absolute;inset:33% 0;border-top:1px dashed rgba(255,255,255,.7);border-bottom:1px dashed rgba(255,255,255,.7)}'
      + '.dkps-fld{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:#475569;margin:6px 0}'
      + '.dkps-fld input[type=text],.dkps-fld input:not([type]){border:1px solid #cbd5e1;border-radius:10px;padding:10px 11px;font:inherit;font-size:16px;background:#fff;color:#111827}'
      + '.dkps-fld input[type=range]{width:100%}.dkps-fld input[type=file]{font-size:14px}'
      + '.dkps-bthumbs{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.dkps-bth{position:relative;width:72px;height:72px}'
      + '.dkps-bth img{width:72px;height:72px;object-fit:cover;border-radius:10px;display:block}'
      + '.dkps-bth button{position:absolute;top:-6px;right:-6px;width:24px;height:24px;border:0;border-radius:50%;background:#dc2626;color:#fff;font-size:14px;line-height:1;cursor:pointer;padding:0}'
      + '.dkps-bpv{max-width:100%;border-radius:12px;display:block;margin:8px auto}.dkps-panel{margin:6px 0}';
    document.head.appendChild(s);
  }

  // Opens the studio for one photo. Resolves with a JPEG data URL, or null when cancelled. Rejects if the photo cannot be read.
  window.dkPhoto = function (file) {
    return loadImage(file).then(function (L) {
      injectStyle();
      var origBase = scaled(L.img, FULL), origSmall = scaled(L.img, PREVIEW);
      var base = origBase, small = origSmall;
      var st = { bg: 'orig', enhance: true, cut: false, wm: lsGet('dk_wm') === '1' }, busy = false, seq = 0;
      var wmText = lsGet('dk_wm_text');
      var wrap = document.createElement('div'); wrap.className = 'modal dkps'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Photo');
      wrap.innerHTML = '<div class="dkps-card"><h2>Photo</h2><div class="dkps-pv"><canvas id="dkps-c"></canvas></div>' +
        '<div class="dkps-panel" id="dkps-cropwrap" hidden><div class="dkps-crop" id="dkps-cropbox"><img id="dkps-cropimg" alt=""><div class="dkps-ov" id="dkps-ov"></div></div>' +
        '<label class="dkps-fld">Crop size<input type="range" id="dkps-cropsize" min="30" max="100" value="85"></label>' +
        '<div class="dkps-row"><button type="button" class="dkps-chip" data-t="cropok">Apply crop</button><button type="button" class="dkps-chip" data-t="cropx">Cancel crop</button><button type="button" class="dkps-chip" data-t="cropreset">Reset photo</button></div></div>' +
        '<div class="dkps-panel" id="dkps-bwrap" hidden><p class="dkps-note">Bundle photo: up to 4 product photos in one picture. Good for combo offers.</p>' +
        '<div class="dkps-bthumbs" id="dkps-bthumbs"></div>' +
        '<label class="dkps-fld">Add photos (up to 4 in total)<input type="file" id="dkps-bfiles" accept="image/*" multiple></label>' +
        '<label class="dkps-fld">Bundle title<input type="text" id="dkps-btitle" maxlength="60" placeholder="e.g. Combo offer — save big"></label>' +
        '<label class="dkps-fld">Shop name (optional)<input type="text" id="dkps-bshop" maxlength="60" placeholder="Your shop name" value="' + escA(wmText) + '"></label>' +
        '<div class="dkps-row"><button type="button" class="dkps-chip" data-t="bgen">Make bundle photo</button><button type="button" class="dkps-chip" data-t="bx">Back</button></div>' +
        '<img class="dkps-bpv" id="dkps-bpv" alt="Bundle preview" hidden>' +
        '<div class="dkps-row" id="dkps-buse" hidden><button type="button" class="dkps-chip" data-t="bok" aria-pressed="true">Use bundle photo</button></div></div>' +
        '<p class="dkps-note">Plain background works best. Background removal runs on this phone, free.</p>' +
        '<div class="dkps-row"><button type="button" class="dkps-chip" data-t="orig">Original</button><button type="button" class="dkps-chip" data-t="enh" aria-pressed="true">Enhance</button><button type="button" class="dkps-chip" data-t="cut" aria-pressed="false">Remove background</button></div>' +
        '<div class="dkps-row"><button type="button" class="dkps-chip" data-t="crop">Crop square</button><button type="button" class="dkps-chip" data-t="wm" aria-pressed="' + (st.wm ? 'true' : 'false') + '">Watermark</button><button type="button" class="dkps-chip" data-t="bundle">Bundle photo</button></div>' +
        '<label class="dkps-fld" id="dkps-wmrow"' + (st.wm ? '' : ' hidden') + '>Watermark text (shop name)<input type="text" id="dkps-wmt" maxlength="40" placeholder="e.g. BAGBUL SHOPS" value="' + escA(wmText) + '"></label>' +
        '<div class="dkps-sw">' + swatches(st) + '</div><p class="dkps-msg" id="dkps-m"></p>' +
        '<div class="dkps-btns"><button type="button" data-t="x">Cancel</button><button type="button" class="p" data-t="ok">Use photo</button></div></div>';
      BGS.forEach(function (b) { var el = wrap.querySelector('[data-bg="' + b.k + '"]'); if (el) el.style.background = b.c.length === 1 ? b.c[0] : 'linear-gradient(135deg,' + b.c[0] + ',' + b.c[1] + ')'; });
      document.body.appendChild(wrap);
      var cv = wrap.querySelector('#dkps-c'), msg = wrap.querySelector('#dkps-m'), okBtn = wrap.querySelector('[data-t="ok"]');
      var pvBox = wrap.querySelector('.dkps-pv'), cropWrap = wrap.querySelector('#dkps-cropwrap'), cropBox = wrap.querySelector('#dkps-cropbox'), cropImg = wrap.querySelector('#dkps-cropimg'), ov = wrap.querySelector('#dkps-ov'), cropSize = wrap.querySelector('#dkps-cropsize');
      var bWrap = wrap.querySelector('#dkps-bwrap'), bThumbs = wrap.querySelector('#dkps-bthumbs'), bFiles = wrap.querySelector('#dkps-bfiles'), bTitle = wrap.querySelector('#dkps-btitle'), bShop = wrap.querySelector('#dkps-bshop'), bPv = wrap.querySelector('#dkps-bpv'), bUse = wrap.querySelector('#dkps-buse');
      var mode = 'single', bundleData = null;
      var bundleItems = [{ file: file, url: L.url, own: false }];
      function paint() {
        var my = ++seq; var r = render(small, st);
        if (st.wm && wmText.trim()) drawWatermark(r.canvas.getContext('2d'), r.canvas.width, r.canvas.height, wmText);
        cv.width = r.canvas.width; cv.height = r.canvas.height;
        cv.getContext('2d').drawImage(r.canvas, 0, 0);
        msg.textContent = st.cut && r.removed !== null ? (r.removed < 0.02 ? 'No plain background found here. Try Original, or a photo with a plain wall or sheet.' : r.removed > 0.9 ? 'Almost everything was removed. Try Original.' : '') : '';
        wrap.querySelectorAll('[data-t="enh"],[data-t="cut"],[data-t="wm"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === 'enh' ? st.enhance : b.dataset.t === 'cut' ? st.cut : st.wm)); });
        wrap.querySelectorAll('[data-bg]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.bg === st.bg)); });
        return my;
      }
      function close(v) { document.removeEventListener('keydown', onKey); wrap.remove(); URL.revokeObjectURL(L.url); bundleItems.forEach(function (it) { if (it.own) URL.revokeObjectURL(it.url); }); resolve(v); }
      var resolve; var p = new Promise(function (ok) { resolve = ok; });
      function onKey(e) { if (e.key === 'Escape' && !busy) close(null); }
      document.addEventListener('keydown', onKey);
      function setMode(m) {
        mode = m;
        cropWrap.hidden = m !== 'crop'; bWrap.hidden = m !== 'bundle'; pvBox.hidden = m !== 'single';
        okBtn.hidden = m === 'bundle';
        if (m === 'crop') openCrop();
        if (m === 'bundle') paintThumbs();
        if (m === 'single') paint();
      }
      // ---- square crop: draggable square over the photo; drag to position, slider for size (touch friendly)
      var ovState = { x: 0, y: 0, s: 0 };
      function dispRect() {
        var bw = cropImg.clientWidth, bh = cropImg.clientHeight;
        var sc = Math.min(bw / base.width, bh / base.height);
        var dw = base.width * sc, dh = base.height * sc;
        return { sc: sc, dw: dw, dh: dh, ox: (bw - dw) / 2, oy: (bh - dh) / 2 };
      }
      function placeOv() {
        var d = dispRect();
        ovState.s = Math.max(24, Math.min(ovState.s, Math.min(d.dw, d.dh)));
        ovState.x = Math.max(d.ox, Math.min(ovState.x, d.ox + d.dw - ovState.s));
        ovState.y = Math.max(d.oy, Math.min(ovState.y, d.oy + d.dh - ovState.s));
        ov.style.left = ovState.x + 'px'; ov.style.top = ovState.y + 'px'; ov.style.width = ovState.s + 'px'; ov.style.height = ovState.s + 'px';
      }
      function openCrop() {
        cropImg.src = base.toDataURL('image/jpeg', 0.85);
        requestAnimationFrame(function () {
          var d = dispRect(); ovState.s = Math.min(d.dw, d.dh) * (Number(cropSize.value) / 100);
          ovState.x = d.ox + (d.dw - ovState.s) / 2; ovState.y = d.oy + (d.dh - ovState.s) / 2; placeOv();
        });
      }
      var drag = null;
      cropBox.addEventListener('pointerdown', function (e) {
        var r = cropBox.getBoundingClientRect(); var px = e.clientX - r.left, py = e.clientY - r.top;
        if (px < ovState.x || px > ovState.x + ovState.s || py < ovState.y || py > ovState.y + ovState.s) { ovState.x = px - ovState.s / 2; ovState.y = py - ovState.s / 2; placeOv(); }
        drag = { dx: px - ovState.x, dy: py - ovState.y, id: e.pointerId };
        try { cropBox.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      cropBox.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        var r = cropBox.getBoundingClientRect();
        ovState.x = e.clientX - r.left - drag.dx; ovState.y = e.clientY - r.top - drag.dy; placeOv();
      });
      ['pointerup', 'pointercancel'].forEach(function (ev) { cropBox.addEventListener(ev, function () { drag = null; }); });
      cropSize.addEventListener('input', function () {
        var d = dispRect(); var cx = ovState.x + ovState.s / 2, cy = ovState.y + ovState.s / 2;
        ovState.s = Math.min(d.dw, d.dh) * (Number(cropSize.value) / 100); ovState.x = cx - ovState.s / 2; ovState.y = cy - ovState.s / 2; placeOv();
      });
      function applyCrop() {
        var d = dispRect(); // the crop <img> shows the base canvas itself, so base px = display px / sc
        var side = Math.max(8, Math.round(ovState.s / d.sc));
        var sx = Math.max(0, Math.min(base.width - side, Math.round((ovState.x - d.ox) / d.sc)));
        var sy = Math.max(0, Math.min(base.height - side, Math.round((ovState.y - d.oy) / d.sc)));
        var nb = document.createElement('canvas'); nb.width = side; nb.height = side;
        nb.getContext('2d').drawImage(base, sx, sy, side, side, 0, 0, side, side);
        base = nb; small = scaledCanvas(nb, PREVIEW);
        setMode('single'); msg.textContent = 'Cropped square. Now remove the background or tap Use photo.';
      }
      // ---- bundle mode
      function paintThumbs() {
        bThumbs.innerHTML = bundleItems.map(function (it, i) { return '<span class="dkps-bth"><img src="' + it.url + '" alt=""><button type="button" data-brm="' + i + '" aria-label="Remove photo">×</button></span>'; }).join('') || '<span class="dkps-note">No photos yet — add up to 4.</span>';
      }
      bFiles.addEventListener('change', function () {
        var files = bFiles.files || [];
        for (var i = 0; i < files.length; i++) {
          if (bundleItems.length >= 4) { msg.textContent = 'A bundle photo takes up to 4 photos.'; break; }
          bundleItems.push({ file: files[i], url: URL.createObjectURL(files[i]), own: true });
        }
        bFiles.value = ''; bundleData = null; bPv.hidden = true; bUse.hidden = true; paintThumbs();
      });
      bThumbs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-brm]'); if (!b) return;
        var it = bundleItems.splice(Number(b.dataset.brm), 1)[0]; if (it && it.own) URL.revokeObjectURL(it.url);
        bundleData = null; bPv.hidden = true; bUse.hidden = true; paintThumbs();
      });
      wrap.querySelector('#dkps-wmt').addEventListener('input', function (e) { wmText = e.target.value; lsSet('dk_wm_text', wmText); if (st.wm) paint(); });
      wrap.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t || busy) return;
        if (t.dataset.bg) { st.bg = t.dataset.bg; st.cut = true; paint(); return; }
        if (t.dataset.t === 'orig') { st = { bg: 'orig', enhance: false, cut: false, wm: st.wm }; paint(); return; }
        if (t.dataset.t === 'enh') { st.enhance = !st.enhance; paint(); return; }
        if (t.dataset.t === 'cut') { st.cut = !st.cut; if (!st.cut) st.bg = 'orig'; paint(); return; }
        if (t.dataset.t === 'wm') { st.wm = !st.wm; lsSet('dk_wm', st.wm ? '1' : '0'); wrap.querySelector('#dkps-wmrow').hidden = !st.wm; paint(); return; }
        if (t.dataset.t === 'crop') { setMode('crop'); return; }
        if (t.dataset.t === 'cropx') { setMode('single'); return; }
        if (t.dataset.t === 'cropok') { applyCrop(); return; }
        if (t.dataset.t === 'cropreset') { base = origBase; small = origSmall; setMode('single'); msg.textContent = 'Photo reset to the original.'; return; }
        if (t.dataset.t === 'bundle') { setMode('bundle'); return; }
        if (t.dataset.t === 'bx') { setMode('single'); return; }
        if (t.dataset.t === 'bgen') {
          if (!bundleItems.length) { msg.textContent = 'Add at least one photo first.'; return; }
          busy = true; t.disabled = true; t.textContent = 'Making…';
          bundle(bundleItems.map(function (it) { return it.file; }), bTitle.value.trim(), { shop: bShop.value.trim(), watermark: st.wm ? (bShop.value.trim() || wmText.trim()) : '' }).then(function (data) {
            bundleData = data; bPv.src = data; bPv.hidden = false; bUse.hidden = false; msg.textContent = '';
          }).catch(function (x) { msg.textContent = x.message || 'Could not make the bundle photo.'; }).then(function () { busy = false; t.disabled = false; t.textContent = 'Make bundle photo'; });
          return;
        }
        if (t.dataset.t === 'bok') { if (bundleData) close(bundleData); return; }
        if (t.dataset.t === 'x') { close(null); return; }
        if (t.dataset.t === 'ok') {
          busy = true; okBtn.disabled = true; okBtn.textContent = 'Preparing…';
          setTimeout(function () {
            try { var r = render(base, st); if (st.wm && wmText.trim()) drawWatermark(r.canvas.getContext('2d'), r.canvas.width, r.canvas.height, wmText); var data = encode(r.canvas); busy = false; close(data); }
            catch (x) { busy = false; okBtn.disabled = false; okBtn.textContent = 'Use photo'; msg.textContent = 'Could not prepare this photo. Try Original.'; }
          }, 30);
        }
      });
      paint();
      return p;
    });
  };
  window.dkPhoto.bundle = bundle;
  window.dkPhoto.open = window.dkPhoto;
})();
