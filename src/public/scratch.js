// Dokanly scratch cards: canvas scratch-to-reveal on the order, bill and account pages.
// The prize is decided by the server at reveal time — this file only sends the reveal tap and shows the result.
(function () {
  'use strict';
  function post(url, data) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Network problem. Please try again.' }; }); });
  }
  function copyText(text, btn) {
    function done() { if (btn) { var old = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = old; }, 1800); } }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done).catch(function () {}); return; }
    var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove();
  }
  function fmtDate(ts) { try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function showPrize(block, card, balance) {
    var wrap = block.querySelector('.scratchwrap');
    var msg = block.querySelector('[data-scratch-msg]');
    var btn = block.querySelector('[data-scratch-now]');
    if (btn) btn.hidden = true;
    if (msg) msg.textContent = '';
    if (!wrap) return;
    wrap.textContent = '';
    var box = document.createElement('div'); box.className = 'scratchprize';
    var big = document.createElement('b'); var small = document.createElement('span');
    if (card && card.prize_type === 'coins') {
      big.textContent = '🎉 ' + (card.prize_coins || 0) + ' ' + (card.coin_name || 'Bcoin');
      small.textContent = 'Added to your ' + (card.coin_name || 'Bcoin') + ' account' + (balance !== undefined && balance !== null ? ' — balance now ' + balance : '') + '. Use it on your next order!';
    } else if (card && card.prize_type === 'coupon') {
      big.textContent = '🎉 ' + (card.prize_label || 'You won a coupon!');
      small.textContent = 'Use this code at checkout:';
      box.appendChild(big); box.appendChild(small);
      var code = document.createElement('p'); code.className = 'scratchcode sel'; code.textContent = card.code || '';
      var copy = document.createElement('button'); copy.type = 'button'; copy.className = 'btn sec sm'; copy.textContent = 'Copy code';
      copy.addEventListener('click', function () { copyText(card.code || '', copy); });
      box.appendChild(code); box.appendChild(copy);
      if (card.expires_at) { var ex = document.createElement('span'); ex.textContent = 'Valid till ' + fmtDate(card.expires_at); box.appendChild(ex); }
      wrap.appendChild(box); return;
    } else if (card && card.status === 'expired') {
      big.textContent = 'This scratch card has expired';
      small.textContent = 'A new card comes with your next order.';
    } else {
      big.textContent = 'Better luck next time!';
      small.textContent = 'A new card comes with your next order.';
    }
    box.appendChild(big); box.appendChild(small); wrap.appendChild(box);
  }
  function initBlock(block) {
    var copyBtns = block.querySelectorAll('[data-scratch-copy]');
    copyBtns.forEach(function (b) { b.addEventListener('click', function () { copyText(b.getAttribute('data-scratch-copy') || '', b); }); });
    if (block.getAttribute('data-status') !== 'issued') return;
    var shop = block.getAttribute('data-shop') || '';
    var cardId = Number(block.getAttribute('data-card')) || 0;
    var phone = block.getAttribute('data-phone') || '';
    var msg = block.querySelector('[data-scratch-msg]');
    var btn = block.querySelector('[data-scratch-now]');
    var canvas = block.querySelector('[data-scratch-canvas]');
    var wrap = block.querySelector('.scratchwrap');
    var busy = false, revealed = false;
    function reveal() {
      if (busy || revealed) return; busy = true;
      if (btn) btn.disabled = true;
      if (msg) msg.textContent = 'Revealing your prize…';
      post('/api/s/' + encodeURIComponent(shop) + '/scratch-reveal', { id: cardId, phone: phone }).then(function (r) {
        busy = false;
        if (r && r.ok) { revealed = true; showPrize(block, r.card, r.balance); return; }
        if (r && r.card) { revealed = true; showPrize(block, r.card, r.balance); if (msg && r.error && r.card.status === 'expired') msg.textContent = r.error; return; }
        if (msg) msg.textContent = (r && r.error) || 'Something went wrong. Please try again.';
        if (btn) btn.disabled = false;
      }).catch(function () { busy = false; if (msg) msg.textContent = 'Network problem. Please try again.'; if (btn) btn.disabled = false; });
    }
    if (btn) btn.addEventListener('click', reveal);
    if (!canvas || !canvas.getContext) { if (canvas) canvas.hidden = true; return; }
    var ctx = canvas.getContext('2d'); if (!ctx) { canvas.hidden = true; return; }
    // essential layout from JS too, so the card also works on the bill page (which loads bill.css, not shop.css)
    if (wrap) { wrap.style.position = 'relative'; wrap.style.maxWidth = '340px'; wrap.style.margin = '10px auto'; wrap.style.borderRadius = '14px'; wrap.style.overflow = 'hidden'; }
    canvas.style.position = 'absolute'; canvas.style.left = '0'; canvas.style.top = '0'; canvas.style.width = '100%'; canvas.style.height = '100%'; canvas.style.touchAction = 'none';
    var W = canvas.width, H = canvas.height;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f59e0b'); g.addColorStop(0.5, '#d4d4d8'); g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (var i = 0; i < 40; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    ctx.fillStyle = '#7c2d12'; ctx.textAlign = 'center';
    ctx.font = '800 26px system-ui, sans-serif'; ctx.fillText('🎁 SCRATCH HERE', W / 2, H / 2 - 4);
    ctx.font = '600 14px system-ui, sans-serif'; ctx.fillText('Drag your finger to reveal', W / 2, H / 2 + 24);
    ctx.globalCompositeOperation = 'destination-out';
    var drawing = false, lastCheck = 0;
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
    }
    function erase(p) { ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, Math.PI * 2); ctx.fill(); }
    function cleared() {
      try {
        var d = ctx.getImageData(0, 0, W, H).data; var total = 0, gone = 0;
        for (var i = 3; i < d.length; i += 64) { total++; if (d[i] === 0) gone++; }
        return total ? gone / total : 0;
      } catch (e) { return 0; }
    }
    canvas.addEventListener('pointerdown', function (e) { drawing = true; try { canvas.setPointerCapture(e.pointerId); } catch (err) {} erase(pos(e)); e.preventDefault(); });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return; erase(pos(e)); e.preventDefault();
      var t = Date.now();
      if (t - lastCheck > 150) { lastCheck = t; if (cleared() >= 0.45) { drawing = false; reveal(); } }
    });
    canvas.addEventListener('pointerup', function () { drawing = false; if (!revealed && cleared() >= 0.45) reveal(); });
    canvas.addEventListener('pointercancel', function () { drawing = false; });
  }
  function init() { document.querySelectorAll('[data-scratch]').forEach(initBlock); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
