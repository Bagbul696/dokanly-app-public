// Platform owner panel: how many shopkeepers use the app; block / unblock; sign-ups on/off; v1.6: Premium requests + plans, house ads manager; v2.0: App Store prices/availability + app purchases, platform settings (Google / mail).
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s); const app = $('#app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IST = 5.5 * 3600e3; const fd = (t) => t ? new Date(t + IST).toISOString().slice(0, 10).split('-').reverse().join('/') : '—';
  async function api(p, o) { o = o || {}; const r = await fetch('/api/owner/' + p, { method: o.method || 'GET', credentials: 'same-origin', headers: o.body ? { 'content-type': 'application/json' } : {}, body: o.body ? JSON.stringify(o.body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Error'); return j; }
  let q = '';
  const TABS = [['', 'Shops'], ['premium', 'Premium'], ['ads', 'Ads'], ['apps', 'Apps'], ['platform', 'Platform']];
  let pendingN = 0, appsPendingN = 0;
  const top = (cur, badge) => `<header class="bar"><a class="bk" href="/app" aria-label="Back">←</a><h1>Dokanly · Owner panel</h1></header><nav class="otabs">${TABS.map(([h, t]) => `<a href="#${h}" class="${cur === h ? 'on' : ''}">${t}${h === 'premium' && badge ? ` <span class="badge">${badge}</span>` : ''}${h === 'apps' && appsPendingN ? ` <span class="badge">${appsPendingN}</span>` : ''}</a>`).join('')}</nav>`;
  function route() { const h = location.hash.slice(1); (h === 'premium' ? drawPremium() : h === 'ads' ? drawAds() : h === 'apps' ? drawApps() : h === 'platform' ? drawPlatform() : draw()).catch((e) => { app.innerHTML = top(h) + '<div class="empty">' + esc(e.message) + '</div>'; }); }
  const rsx = (n) => '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
  async function drawPremium() {
    const d = await api('premium'); pendingN = d.pending; const S = d.settings;
    const st = { pending: ['w', 'Waiting'], approved: ['g', 'Approved'], rejected: ['r', 'Rejected'] };
    app.innerHTML = `${top('premium', d.pending)}<div class="pg">
<form id="psf" class="box stack"><b>Premium plan</b><label class="chk"><input type="checkbox" name="prem_on" ${S.prem_on === '1' ? 'checked' : ''}> Premium is on (shops can pay and send UTR)</label>
<div class="g2"><label>Monthly price ₹<input name="prem_month" inputmode="decimal" value="${esc(S.prem_month)}"></label><label>Yearly price ₹<input name="prem_year" inputmode="decimal" value="${esc(S.prem_year)}"></label></div>
<div class="g2"><label>Your UPI ID (Premium money comes here)<input name="prem_upi" value="${esc(S.prem_upi)}" placeholder="e.g. 9000000001@ybl"></label><label>Name on UPI<input name="prem_upi_name" value="${esc(S.prem_upi_name)}" maxlength="60"></label></div>
${S.prem_upi ? '' : '<p class="note">Add your UPI ID so shops can pay for Premium.</p>'}<p id="perr" class="err" hidden></p><button class="btn">Save</button></form>
<h2 class="h">Premium requests ${d.pending ? `<span class="pill w">${d.pending} waiting</span>` : ''}</h2><p class="tiny muted">Check each UTR in your UPI app first. Approve = +30 days (monthly) or +365 days (yearly), added on top if the shop is already Premium.</p>
${d.requests.length ? `<div class="list">${d.requests.map((r) => `<div class="row preq"><div class="t"><b>${esc(r.shop_name)}</b> <span class="pill ${st[r.status][0]}">${st[r.status][1]}</span><small>${r.plan === 'year' ? 'Yearly' : 'Monthly'} · ${rsx(r.amount)} · UTR <span class="sel">${esc(r.utr)}</span> · ${fd(r.created_at)}${r.note ? ' · ' + esc(r.note) : ''}</small></div>${r.status === 'pending' ? `<button class="btn sm green" data-ap="${r.id}">Approve</button><button class="btn sm danger" data-rj="${r.id}">Reject</button>` : ''}</div>`).join('')}</div>` : '<p class="tiny muted">No requests yet.</p>'}
<h2 class="h">Premium shops (${d.premium_shops.length})</h2>${d.premium_shops.length ? `<div class="list">${d.premium_shops.map((s) => `<div class="row"><div class="t"><b>${esc(s.name)}</b><small>till ${fd(s.premium_until)}</small></div><button class="btn sm sec" data-gr="${s.id}" data-n="${esc(s.name)}">Extend</button></div>`).join('')}</div>` : '<p class="tiny muted">None yet. You can also give Premium from the Shops tab.</p>'}</div>`;
    $('#psf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const er = $('#perr'); er.hidden = true;
      try { await api('premium/settings', { method: 'POST', body: { prem_on: f.prem_on.checked ? '1' : '0', prem_month: f.prem_month.value, prem_year: f.prem_year.value, prem_upi: f.prem_upi.value, prem_upi_name: f.prem_upi_name.value } }); drawPremium(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    document.querySelectorAll('[data-ap]').forEach((b) => { b.onclick = async () => { if (!confirm('Did you get this payment in your UPI app? Approve Premium?')) return; try { await api('premium-requests/' + b.dataset.ap + '/approve', { method: 'POST', body: {} }); drawPremium(); } catch (x) { alert(x.message); } }; });
    document.querySelectorAll('[data-rj]').forEach((b) => { b.onclick = async () => { const note = prompt('Reason (shop will see it)', 'Payment not found for this UTR'); if (note === null) return; try { await api('premium-requests/' + b.dataset.rj + '/reject', { method: 'POST', body: { note } }); drawPremium(); } catch (x) { alert(x.message); } }; });
    bindGrant();
  }
  function bindGrant() {
    document.querySelectorAll('[data-gr]').forEach((b) => { b.onclick = async () => { const v = prompt('Give Premium to ' + b.dataset.n + ' for how many days? (30 = 1 month, 365 = 1 year, 0 = remove Premium)', '30'); if (v === null) return; const n = Math.floor(Number(v));
      try { await api('shops/' + b.dataset.gr + '/premium', { method: 'POST', body: n === 0 ? { remove: true } : { days: n } }); route(); } catch (x) { alert(x.message); } }; });
  }
  async function resizeImg(file) {
    const url = URL.createObjectURL(file); const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('Could not read the image')); img.src = url; });
    const sc = Math.min(1, 1000 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); return c.toDataURL('image/jpeg', 0.82);
  }
  async function drawAds() {
    const d = await api('ads'); const P = d.places; const pl = Object.fromEntries(P);
    const form = (a) => `<form class="box stack adf" data-id="${a ? a.id : ''}"><b>${a ? 'Edit ad' : 'New ad'}</b>
<label>Title<input name="title" maxlength="60" value="${esc(a ? a.title : '')}" placeholder="e.g. B Pay — mobile recharge"></label><label>Short text<input name="body" maxlength="140" value="${esc(a ? a.body : '')}"></label>
<label>Link (https://… or /page)<input name="link" maxlength="300" value="${esc(a ? a.link : '')}" placeholder="https://example.com"></label>
<div class="photos"><input type="hidden" name="image_id" value="${a && a.image_id ? a.image_id : ''}">${a && a.image_id ? `<div class="p"><img src="/img/${Number(a.image_id)}" alt=""><button type="button" data-rmimg="1">×</button></div>` : ''}<label class="add"><input type="file" accept="image/*" hidden data-img="1"><span>Image (optional)</span></label></div>
<div class="chips">${P.map(([k, t]) => `<label class="chk"><input type="checkbox" name="pl_${k}" ${a ? (',' + a.places + ',').includes(',' + k + ',') ? 'checked' : '' : k === 'home' ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>
<label class="chk"><input type="checkbox" name="active" ${!a || a.active ? 'checked' : ''}> On</label><p class="err" hidden></p><div class="btns"><button class="btn">Save</button>${a ? `<button type="button" class="btn danger" data-del="${a.id}">Delete</button>` : ''}</div></form>`;
    app.innerHTML = `${top('ads', pendingN)}<div class="pg"><p class="tiny muted">Ads show only to <b>free</b> shops: a small card on app Home (shop can hide it for 24 h), a slim banner on the More page, and a small banner above the online store footer. Never on bills, checkout or as popups.</p>
<div class="scrollx"><table class="t"><tr><th>Ad</th><th>Where</th><th class="n">Views</th><th class="n">Clicks</th><th>On</th><th></th></tr>${d.ads.map((a) => `<tr><td>${a.image_id ? `<img class="adth" src="/img/${Number(a.image_id)}" alt=""> ` : ''}<b>${esc(a.title)}</b><br><small class="muted">${esc(a.body || '')}</small><br><small class="muted">${esc(a.link || '')}</small></td><td><small>${a.places.split(',').map((x) => esc(pl[x] || x)).join('<br>')}</small></td><td class="n">${a.impressions}</td><td class="n">${a.clicks}</td><td><button class="btn sm ${a.active ? 'green' : 'sec'}" data-tg="${a.id}" data-v="${a.active ? 0 : 1}">${a.active ? 'On' : 'Off'}</button></td><td><button class="btn sm ghost" data-ed="${a.id}">Edit</button></td></tr>`).join('')}</table></div>
<div id="adform">${form(null)}</div>
<div class="box stack"><b>Google AdSense (later)</b><p class="tiny muted m0">Off. Nothing from Google is loaded now. AdSense needs your own domain and Google's approval first; then the publisher ID below can be switched on in a later update.</p><form id="asf" class="inrow"><input name="client" placeholder="ca-pub-…" value="${esc(d.adsense.client)}"><button class="btn sec">Save</button></form></div></div>`;
    const bindForm = (f) => {
      f.addEventListener('change', async (e) => { if (!e.target.matches('[data-img]')) return; const file = e.target.files[0]; if (!file) return; try { const r = await api('ads/image', { method: 'POST', body: { data: await resizeImg(file) } }); f.image_id.value = r.id; const ph = f.querySelector('.photos'); const old = ph.querySelector('.p'); if (old) old.remove(); ph.insertAdjacentHTML('afterbegin', `<div class="p"><img src="/img/${Number(r.id)}" alt=""><button type="button" data-rmimg="1">×</button></div>`); } catch (x) { alert(x.message); } });
      f.addEventListener('click', async (e) => { if (e.target.closest('[data-rmimg]')) { f.image_id.value = ''; e.target.closest('.p').remove(); } const dl = e.target.closest('[data-del]'); if (dl) { if (!confirm('Delete this ad?')) return; await api('ads/' + dl.dataset.del, { method: 'DELETE' }); drawAds(); } });
      f.addEventListener('submit', async (e) => { e.preventDefault(); const er = f.querySelector('.err'); er.hidden = true;
        const b = { title: f.title.value, body: f.body.value, link: f.link.value, image_id: f.image_id.value || null, places: P.map(([k]) => k).filter((k) => f['pl_' + k].checked), active: f.active.checked };
        try { if (f.dataset.id) await api('ads/' + f.dataset.id, { method: 'PUT', body: b }); else await api('ads', { method: 'POST', body: b }); drawAds(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    };
    bindForm(document.querySelector('.adf'));
    document.querySelectorAll('[data-tg]').forEach((b) => { b.onclick = async () => { await api('ads/' + b.dataset.tg, { method: 'PUT', body: { active: b.dataset.v === '1' } }); drawAds(); }; });
    document.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => { const a = d.ads.find((x) => String(x.id) === b.dataset.ed); $('#adform').innerHTML = form(a); bindForm(document.querySelector('.adf')); $('#adform').scrollIntoView({ behavior: 'smooth' }); }; });
    $('#asf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('adsense', { method: 'POST', body: { client: e.target.client.value } }); alert('Saved (still off)'); } catch (x) { alert(x.message); } });
  }
  async function drawApps() {
    const d = await api('apps');
    const apps = d.apps || []; const purchases = d.purchases || [];
    appsPendingN = purchases.filter((p) => p.status === 'pending').length;
    const nameOf = (id) => { const a = apps.find((x) => x.id === id); return a ? a.name : id; };
    const st = { pending: ['w', 'Waiting'], approved: ['g', 'Approved'], rejected: ['r', 'Rejected'] };
    const badgeOf = (price) => Number(price) > 0 ? '<span class="pill prem">Premium</span>' : '<span class="pill g">Free</span>';
    app.innerHTML = `${top('apps', pendingN)}<div class="pg">
<form id="upf" class="box stack"><b>1. App payment UPI</b><p class="tiny muted m0">Shops pay for premium apps to this UPI ID. The Buy QR in the App Store uses it. It is the same UPI as the Premium tab — changing it here changes it there too.${d.pay_ready ? '' : ' <b>Not set yet:</b> shops see “Payments are being set up” until you save a UPI ID.'}</p>
<label>Receiving UPI ID<input name="pay_upi" value="${esc(d.pay_upi || '')}" placeholder="e.g. 9876543210@ybl" autocomplete="off"></label>
<label>UPI name (shown in UPI apps)<input name="pay_upi_name" value="${esc(d.pay_upi_name || '')}" placeholder="e.g. Dokanly" maxlength="60"></label>
<p id="uperr" class="err" hidden></p><button class="btn">Save payment UPI</button></form>
<form id="apf" class="box stack"><b>2. App prices</b><p class="tiny muted m0">Price ₹0 = free for every shop. Untick “Available” to hide an app from the App Store. Your own shops always get every app free.</p>
<div class="scrollx"><table class="t"><tr><th>App</th><th>Type</th><th class="n">Price ₹</th><th>Available</th></tr>${apps.map((a) => `<tr><td><b>${esc(a.name)}</b><br><small class="muted">${esc(a.desc || '')}</small></td><td data-badge="${esc(a.id)}">${badgeOf(a.price)}</td><td class="n"><input name="price_${esc(a.id)}" inputmode="numeric" style="width:96px;text-align:right" value="${esc(a.price)}" aria-label="Price for ${esc(a.name)}"></td><td><label class="chk"><input type="checkbox" name="avail_${esc(a.id)}" ${a.available ? 'checked' : ''}> Available</label></td></tr>`).join('')}</table></div>
<p id="aperr" class="err" hidden></p><button class="btn">Save apps</button></form>
<h2 class="h">3. App purchase approvals ${appsPendingN ? `<span class="pill w">${appsPendingN} waiting</span>` : ''}</h2><p class="tiny muted">Check each UTR in your UPI app first. Approve = the app switches on for that shop.</p>
${purchases.length ? `<div class="list">${purchases.map((p) => `<div class="row preq"><div class="t"><b>${esc(p.shop_name || '')}</b> <span class="pill ${(st[p.status] || st.pending)[0]}">${(st[p.status] || st.pending)[1]}</span><small>${esc(nameOf(p.app_id))} · ${rsx(p.amount)} · UTR <span class="sel">${esc(p.utr || '')}</span> · ${fd(p.created_at)}</small></div>${p.status === 'pending' ? `<button class="btn sm green" data-aap="${p.id}">Approve</button><button class="btn sm danger" data-arj="${p.id}">Reject</button>` : ''}</div>`).join('')}</div>` : '<p class="tiny muted">No app purchases yet.</p>'}</div>`;
    $('#upf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const er = $('#uperr'); er.hidden = true;
      try { await api('apps', { method: 'PUT', body: { pay_upi: f.pay_upi.value.trim(), pay_upi_name: f.pay_upi_name.value.trim() } }); drawApps(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    $('#apf').addEventListener('input', (e) => { const m = /^price_(.+)$/.exec(e.target.name || ''); if (!m) return; const cell = document.querySelector('[data-badge="' + m[1] + '"]'); if (cell) cell.innerHTML = badgeOf(e.target.value); });
    $('#apf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const er = $('#aperr'); er.hidden = true;
      const prices = {}; const off = [];
      for (const a of apps) { const v = Math.max(0, Math.round(Number(f['price_' + a.id].value) || 0)); prices[a.id] = v; if (!f['avail_' + a.id].checked) off.push(a.id); }
      try { await api('apps', { method: 'PUT', body: { prices, off } }); drawApps(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    document.querySelectorAll('[data-aap]').forEach((b) => { b.onclick = async () => { if (!confirm('Did you get this payment in your UPI app? Approve this app purchase?')) return; try { await api('apps/purchases/' + b.dataset.aap + '/approve', { method: 'POST', body: {} }); drawApps(); } catch (x) { alert(x.message); } }; });
    document.querySelectorAll('[data-arj]').forEach((b) => { b.onclick = async () => { if (!confirm('Reject this app purchase? The shop will not get the app.')) return; try { await api('apps/purchases/' + b.dataset.arj + '/reject', { method: 'POST', body: {} }); drawApps(); } catch (x) { alert(x.message); } }; });
  }
  async function drawPlatform() {
    const d = await api('platform-settings');
    const gSet = !!(d.google_secret_set ?? d.google_client_secret_set);
    const mSet = !!(d.mail_key_set ?? d.mail_api_key_set);
    const savedPh = 'Saved — leave blank to keep';
    app.innerHTML = `${top('platform', pendingN)}<div class="pg">
<form id="plf" class="box stack"><b>Platform settings</b><p class="tiny muted m0">Google login + Drive backup need the Google Client ID/Secret. Email password reset needs Mail settings.</p>
<label>Google Client ID<input name="google_client_id" value="${esc(d.google_client_id || '')}" placeholder="e.g. 1234567890-abc.apps.googleusercontent.com" autocomplete="off"></label>
<label>Google Client Secret ${gSet ? '<span class="pill g">Saved</span>' : ''}<input name="google_client_secret" type="password" value="" placeholder="${gSet ? savedPh : 'Paste the secret'}" autocomplete="new-password"></label>
<div class="g2"><label>Mail From<input name="mail_from" value="${esc(d.mail_from || '')}" placeholder="e.g. Dokanly &lt;hello@yourdomain.in&gt;" autocomplete="off"></label><label>Mail API Key ${mSet ? '<span class="pill g">Saved</span>' : ''}<input name="mail_api_key" type="password" value="" placeholder="${mSet ? savedPh : 'Paste the mail API key'}" autocomplete="new-password"></label></div>
<p class="tiny muted m0">Secrets are never shown again. Leave a secret blank to keep the saved one; type a new one only to replace it.</p>
<p id="plerr" class="err" hidden></p><button class="btn">Save platform settings</button></form></div>`;
    $('#plf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const er = $('#plerr'); er.hidden = true;
      const body = { google_client_id: f.google_client_id.value.trim(), mail_from: f.mail_from.value.trim() };
      if (f.google_client_secret.value.trim()) body.google_client_secret = f.google_client_secret.value.trim();
      if (f.mail_api_key.value.trim()) body.mail_api_key = f.mail_api_key.value.trim();
      try { await api('platform-settings', { method: 'PUT', body }); alert('Saved'); drawPlatform(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  }
  async function draw() {
    const d = await api('stats' + (q ? '?q=' + encodeURIComponent(q) : '')); const max = Math.max(1, ...d.perDay.map((x) => x.n));
    const k = (l, v, c) => `<div class="kc ${c || ''}"><small>${l}</small><b>${v}</b></div>`;
    app.innerHTML = `${top('', pendingN)}<div class="pg">
<div class="cards">${k('Total shops', d.total, 'g')}${k('New today', d.today)}${k('New this week', d.week)}${k('New this month', d.month)}${k('Active today', d.active_today, 'g')}${k('Bills made (all shops)', d.bills_total)}${k('Joined via invite', d.referred_total || 0, 'g')}${k('Blocked', d.blocked, 'r')}${k('Sign-ups', d.signup_open ? 'Open' : 'Closed', d.signup_open ? 'g' : 'r')}</div>
<h2 class="h">Sign-ups, last 30 days</h2><div class="chart" title="sign-ups per day">${d.perDay.map((x) => `<i data-h="${Math.round((x.n / max) * 100)}" title="${x.day}: ${x.n}"></i>`).join('')}</div>
<p class="tiny muted">${esc(d.perDay[0].day)} → ${esc(d.perDay[29].day)}</p>
<div class="btns"><button class="btn ${d.signup_open ? 'danger' : 'green'}" id="tog">${d.signup_open ? 'Close new sign-ups' : 'Open sign-ups'}</button></div>
<h2 class="h">Top referrers</h2>${(d.top_referrers || []).length ? `<div class="scrollx"><table class="t"><tr><th>#</th><th>Shop</th><th class="n">Shops joined</th><th>Last join</th></tr>${d.top_referrers.map((r, i) => `<tr><td>${i + 1}</td><td><a href="/s/${esc(r.slug)}" target="_blank" rel="noopener">${esc(r.name)}</a></td><td class="n"><b>${r.n}</b></td><td>${fd(r.last_at)}</td></tr>`).join('')}</table></div>` : '<p class="tiny muted">No shop has joined through an invite link yet.</p>'}
<h2 class="h">Shops (${d.shops.length})</h2><input id="q" type="search" placeholder="Search name, mobile, link" value="${esc(q)}">
<div class="scrollx mt8"><table class="t"><tr><th>Shop</th><th>Owner</th><th>Mobile</th><th>Joined</th><th>Last active</th><th class="n">Bills</th><th class="n">Items</th><th class="n">Orders</th><th class="n">Referrals</th><th>Plan</th><th></th></tr>
${d.shops.map((s) => `<tr><td><a href="/s/${esc(s.slug)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.is_platform ? ' <span class="pill b">you</span>' : ''}${s.blocked ? ' <span class="pill r">blocked</span>' : ''}<br><small class="muted">${esc(s.business_type || '')}${s.ref_by ? (s.business_type ? ' · ' : '') + 'via ' + esc(s.ref_by) : ''}</small></td><td>${esc(s.owner_name)}</td><td>${esc(s.mobile)}</td><td>${fd(s.created_at)}</td><td>${fd(s.last_active_at)}</td><td class="n">${s.bills}</td><td class="n">${s.items}</td><td class="n">${s.orders}</td><td class="n">${s.refs || 0}</td><td>${s.is_platform ? '' : `${s.premium_until > Date.now() ? `<span class="pill prem">★ till ${fd(s.premium_until)}</span> ` : '<small class="muted">Free</small> '}<button class="btn sm sec" data-gr="${s.id}" data-n="${esc(s.name)}">Premium</button>`}</td>
<td>${s.is_platform ? '' : `<button class="btn sm ${s.blocked ? 'sec' : 'danger'}" data-b="${s.id}" data-v="${s.blocked ? 0 : 1}">${s.blocked ? 'Unblock' : 'Block'}</button>`}</td></tr>`).join('')}</table></div></div>`;
    document.querySelectorAll('.chart i').forEach((i) => { i.style.height = i.dataset.h + '%'; });
    $('#q').addEventListener('change', (e) => { q = e.target.value.trim(); draw(); });
    $('#tog').onclick = async () => { await api('signup', { method: 'POST', body: { open: !d.signup_open } }); draw(); };
    bindGrant();
    document.querySelectorAll('[data-b]').forEach((b) => { b.onclick = async () => { if (b.dataset.v === '1' && !confirm('Block this shop? They cannot log in and their store closes.')) return; await api('shops/' + b.dataset.b + '/block', { method: 'POST', body: { blocked: b.dataset.v === '1' } }); draw(); }; });
  }
  window.addEventListener('hashchange', route); route();
  api('premium').then((d) => { if (d.pending && d.pending !== pendingN) { pendingN = d.pending; const n = document.querySelector('.otabs a[href="#premium"]'); if (n && !n.querySelector('.badge')) n.insertAdjacentHTML('beforeend', ` <span class="badge">${d.pending}</span>`); } }).catch(() => {});
  api('apps').then((d) => { const n0 = (d.purchases || []).filter((p) => p.status === 'pending').length; if (n0 && n0 !== appsPendingN) { appsPendingN = n0; const n = document.querySelector('.otabs a[href="#apps"]'); if (n && !n.querySelector('.badge')) n.insertAdjacentHTML('beforeend', ` <span class="badge">${n0}</span>`); } }).catch(() => {});
})();
