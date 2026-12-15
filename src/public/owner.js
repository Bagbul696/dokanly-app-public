// Login, sign-up and first-time setup forms.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  async function post(url, body) { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); let j = {}; try { j = await r.json(); } catch (_) {} if (!r.ok || !j.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j; }
  const err = (m) => { const e = $('#err'); e.textContent = m; e.hidden = !m; };
  const slugOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  function wire(form, url, extra) {
    if (!form) return;
    const sn = form.elements.shop_name, sl = form.elements.slug; let touched = false;
    if (sn && sl) { sl.addEventListener('input', () => { touched = true; sl.value = slugOf(sl.value).replace(/-$/, '') + (sl.value.endsWith('-') ? '-' : ''); }); sn.addEventListener('input', () => { if (!touched) sl.value = slugOf(sn.value); }); }
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err(''); const btn = form.querySelector('button'); const t = btn.textContent; btn.disabled = true; btn.textContent = 'Please wait…';
      try { await post(url, { ...Object.fromEntries(new FormData(form).entries()), ...(extra ? extra() : {}) }); location.href = '/app'; }
      catch (x) { err(x.message); btn.disabled = false; btn.textContent = t; }
    });
  }
  // invite link: ?ref=<shop link> (from the landing page or the URL), kept 30 days on this phone; the server also reads its own dk_ref cookie
  const sf = $('#signupForm');
  if (sf && sf.elements.ref) {
    const ok = (v) => /^[a-z0-9][a-z0-9-]{2,29}$/.test(v || '');
    let ref = String(new URLSearchParams(location.search).get('ref') || '').toLowerCase();
    try { if (ok(ref)) localStorage.setItem('dk_ref', JSON.stringify({ s: ref, t: Date.now() })); else { const k = JSON.parse(localStorage.getItem('dk_ref') || 'null'); ref = k && ok(k.s) && Date.now() - k.t < 30 * 864e5 ? k.s : ''; } } catch (_) { if (!ok(ref)) ref = ''; }
    if (ok(ref)) { sf.elements.ref.value = ref; const n = $('#refNote'); if (n) { n.textContent = 'Invited by: ' + ref; n.hidden = false; } }
  }
  wire($('#loginForm'), '/api/login');
  const gerr = new URLSearchParams(location.search).get('err');
  if (gerr) err(gerr === 'notlinked' ? 'This Google account is not linked to a Dokanly shop. Log in with your password once and link Google in Settings.' : gerr === 'rate' ? 'Too many tries. Wait 15 minutes and try again.' : gerr === 'blocked' ? 'This account is blocked. Please contact support.' : 'Google login failed. Try again.');
  wire($('#signupForm'), '/api/signup');
  wire($('#setupForm'), '/api/setup', () => ({ code: new URLSearchParams(location.search).get('code') || location.hash.slice(1) }));
})();
