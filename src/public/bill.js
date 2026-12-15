// Bill / label print buttons (58mm thermal, A4, labels).
(function () {
  'use strict';
  function go(kind) { document.body.classList.remove('thermal', 'a4', 'th80', 'th58'); if (kind === 'thermal') { document.body.classList.add('thermal', document.body.classList.contains('thw58') ? 'th58' : 'th80'); } else if (kind === 'a4') document.body.classList.add('a4'); setTimeout(() => window.print(), 50); }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-print]'); if (b) go(b.dataset.print); });
  const h = location.hash; if (h === '#print58') go('thermal'); else if (h === '#printa4') go('a4');
  // due-payment UTR form on bill pages (bill pages load bill.js only)
  // gateway pay box: poll for auto-confirmation; gateway start button (PhonePe/Paytm)
  const pb = document.querySelector('[data-paybox]');
  if (pb) {
    const shop = pb.dataset.shop; let attempt = pb.dataset.attempt || '';
    const wait = pb.querySelector('[data-paywait]');
    const poll = async () => {
      if (!attempt) return;
      try {
        const r = await fetch('/api/s/' + encodeURIComponent(shop) + '/pay-status?attempt=' + encodeURIComponent(attempt), { credentials: 'same-origin' });
        const j = await r.json().catch(() => ({}));
        if (j.paid) { pb.innerHTML = '<h2 class="h2">✅ Payment Successful</h2><p>Thank you! Your payment is confirmed.</p>'; setTimeout(() => location.reload(), 1500); return; }
        if (j.status === 'expired' || j.status === 'failed' || j.status === 'cancelled') { if (wait) wait.textContent = 'This payment link expired. Reload the page to try again.'; return; }
      } catch (x) {}
      setTimeout(poll, 3000);
    };
    if (attempt) poll();
    const gs = pb.querySelector('[data-gwstart]');
    if (gs) gs.addEventListener('click', async () => {
      gs.disabled = true; if (wait) wait.hidden = false;
      try {
        const r = await fetch('/api/s/' + encodeURIComponent(shop) + '/pay-start', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bill_token: pb.dataset.billtoken || '' }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.ok === false) throw new Error(j.error || 'Payment could not start');
        attempt = j.attempt_id; if (j.redirect_url) location.href = j.redirect_url; else poll();
      } catch (x) { gs.disabled = false; if (wait) wait.textContent = x.message || 'No internet. Please try again.'; }
    });
  }
  const f = document.querySelector('#billUtrForm');
  if (f) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = f.querySelector('#err'); const show = (m) => { if (err) { err.textContent = m; err.hidden = !m; } };
    const utr = String(f.elements.utr.value || '').replace(/[\s-]/g, '');
    if (!/^\d{12}$/.test(utr)) { show('UTR must be exactly 12 digits (numbers only)'); return; }
    const btn = f.querySelector('button'); if (btn) btn.disabled = true; show('');
    try {
      const r = await fetch('/api/s/' + encodeURIComponent(f.dataset.shop) + '/bill-utr', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: f.dataset.token, utr }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.ok === false) throw new Error(j.error || 'Something went wrong');
      f.innerHTML = '<p>Payment sent ✓ The shop will confirm and clear your due.</p>';
    } catch (x) { show(x.message || 'No internet. Please try again.'); if (btn) btn.disabled = false; }
  });
})();
