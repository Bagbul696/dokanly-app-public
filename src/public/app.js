// Dokanly — the shopkeeper's business app (Home, Bill, Items, Purchase, Parties, Orders, Reports, Settings). No inline scripts (CSP).
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const rs = (n) => '₹' + r2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const IST = 5.5 * 3600e3; const d8 = (t) => new Date(t + IST).toISOString().slice(0, 10);
  const fdt = (t) => { const d = new Date(t + IST); const h = d.getUTCHours(); return d8(t).split('-').reverse().join('/') + ' ' + ((h % 12) || 12) + ':' + String(d.getUTCMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
  const app = $('#app'); let ME = null; let ITEMS = null;
  // skeleton rows while a screen's data is on its way (replaces a bare "Loading…" line)
  const SK = '<div class="dksk" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
  // last-known data kept on this phone, so a screen opens with what it showed last time and then refreshes
  const cget = (k) => { try { return JSON.parse(localStorage.getItem('dkc:' + k)); } catch (_) { return null; } };
  const cset = (k, v) => { try { localStorage.setItem('dkc:' + k, JSON.stringify(v)); } catch (_) {} };
  // saved copies carry the shop they belong to: a copy saved for another shop is never shown
  const sget = (k) => { const v = cget(k); return v && ME && v.shop === ME.shop.id ? v.data : undefined; };
  const sset = (k, data) => { if (ME && ME.shop) cset(k, { shop: ME.shop.id, data }); };
  function clearSaved() { try { Object.keys(localStorage).filter((k) => k.startsWith('dkc:')).forEach((k) => localStorage.removeItem(k)); } catch (_) {} }
  const THK = 'bps_app_theme'; const setTheme = (t) => { document.documentElement.dataset.theme = t || 'maroon'; try { localStorage.setItem(THK, t || 'maroon'); } catch (_) {} };
  try { document.documentElement.dataset.theme = localStorage.getItem(THK) || 'maroon'; } catch (_) { document.documentElement.dataset.theme = 'maroon'; }
  const LYK = 'bps_layout'; const setLayout = (v) => { document.documentElement.dataset.layout = v === 'e' ? 'e' : 'b'; try { localStorage.setItem(LYK, v === 'e' ? 'e' : 'b'); } catch (_) {} };
  try { setLayout(localStorage.getItem(LYK) || 'b'); } catch (_) { document.documentElement.dataset.layout = 'b'; }
  function toast(msg, bad) { if (!msg) return; const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' e' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, bad ? 3800 : 2200); }
  let GEN = 0; const STALE = new Error(''); STALE.stale = true;
  // reads get a 20s deadline and writes a generous 60s one, so a stalled connection ends in a clear note instead of an endless wait.
  // A write whose answer never arrives is "uncertain" (it may have saved): bills carry a client_ref and business-create dedupes on the server, so retrying is safe.
  const SLOW_MSG = 'Slow or no connection right now.';
  async function api(path, opt) {
    const g = GEN; opt = opt || {}; const init = { method: opt.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opt.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opt.body); }
    const read = init.method === 'GET'; const ac = new AbortController(); init.signal = ac.signal;
    const to = setTimeout(() => ac.abort(), opt.timeout || (read ? 20000 : 60000));
    const slow = () => Object.assign(new Error(SLOW_MSG), { offline: true });
    const unsure = () => Object.assign(new Error('Connection problem — it may have saved. Please check, then try again if needed.'), { offline: true, uncertain: true });
    let r; try { r = await fetch('/api/app/' + path, init); } catch (_) { clearTimeout(to); if (g !== GEN) throw STALE; throw read ? slow() : unsure(); }
    if (r.status === 401) { if (to) clearTimeout(to); clearSaved(); location.href = '/login'; throw new Error('Please log in'); }
    let j = {}; let parsed = true; try { j = await r.json(); } catch (_) { parsed = false; } clearTimeout(to);
    if (!parsed) { if (g !== GEN) throw STALE; throw read ? slow() : unsure(); }
    if (!r.ok || j.ok === false) throw new Error(j.error || 'Something went wrong'); if (g !== GEN) throw STALE; return j;
  }
  // ---------------------------------------------------------------- last-known copies (stale-while-revalidate)
  // A screen opens with the copy this phone saved on its last visit, no wait; the fresh copy then replaces it quietly.
  // No copy yet: the skeleton stays until the first answer. A stalled or failed refresh keeps the copy on screen and says so.
  function hint(text, warn) { const pg = app.querySelector('.pg'); if (!pg) return; let h = pg.querySelector('.swrh'); if (!text) { if (h) h.remove(); return; } if (!h) { h = document.createElement('div'); h.className = 'swrh'; h.setAttribute('role', 'status'); pg.prepend(h); } h.classList.toggle('warn', !!warn); h.textContent = text; }
  // paint(data) draws the screen; resolves with the fresh data, or with the saved copy when the refresh could not finish
  async function swr(key, path, paint, alive) {
    const g = GEN; const saved = sget(key); const live = () => g === GEN && (!alive || alive());
    if (saved !== undefined) { try { paint(saved); } catch (_) {} }
    const t = saved !== undefined ? setTimeout(() => { if (live()) hint('Updating…'); }, 700) : null;
    let fresh;
    try { fresh = await api(path); }
    catch (x) {
      if (t) clearTimeout(t);
      if (!live() || (x && x.stale)) throw STALE;
      if (saved === undefined) throw x;
      hint(x.offline ? 'Slow or no connection. Showing what was saved on this phone.' : x.message + ' Showing what was saved on this phone.', true);
      return saved;
    }
    if (t) clearTimeout(t);
    if (!live()) throw STALE;
    sset(key, fresh);
    if (saved === undefined || JSON.stringify(fresh) !== JSON.stringify(saved)) { const y = window.scrollY; paint(fresh); if (saved !== undefined) window.scrollTo(0, y); }
    else hint(null);
    return fresh;
  }
  const catName = (slug) => { const c = (ME.cats || []).find((x) => x.slug === slug); return c ? c.name : 'Others'; };
  const catOpts = (sel) => ME.cats.map((c) => `<option value="${esc(c.slug)}"${c.slug === sel ? ' selected' : ''}>${esc(c.icon || '')} ${esc(c.name)}</option>`).join('');
  // search that ignores case, spaces and dashes, and finds an item by any of its supported models ("narzo 30" = "Narzo-30")
  const modelKey = (s) => String(s || '').toLowerCase().replace(/[\s\-_%]+/g, '');
  const matchItem = (x, w) => { const raw = String(w || '').trim().toLowerCase(); if (!raw) return true; const k = modelKey(raw).replace(/,/g, '');
    return x.name.toLowerCase().includes(raw) || String(x.company || '').toLowerCase().includes(raw) || x.barcode === w || x.sku === w || (!!k && (modelKey(x.name).includes(k) || String(x.supported_models || '').split(',').some((m) => modelKey(m).includes(k)))); };
  async function items(force) { if (!ITEMS || force) ITEMS = (await api('items')).items; return ITEMS; }
  // one stroke icon set (24px), used everywhere instead of emoji
  const IP = { search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>', box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>', receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', restore: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.6"/><path d="M4 4v4.6h4.6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.3-1-1.5-1-2.5S13.3 15 14.5 15H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3"/><path d="M7 14h10v7H7z"/>', wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>', rupee: '<path d="M7 4h10M7 8.5h10M7 4h3.5a4.5 4.5 0 0 1 0 9H7l7 7"/>', check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 10"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8S10.5 3.5 8 4.2 7.5 8 12 8zm0 0s1.5-4.5 4-3.8.5 3.8-4 3.8z"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', contact: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="2.4"/><path d="M8.5 16.8c.8-1.6 2-2.3 3.5-2.3s2.7.7 3.5 2.3"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M9 8h6M9 11h6M9 8h2.5a2.5 2.5 0 0 1 0 5H9l4 4"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>' };
  const ic = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || IP.box}</svg>`;
  // confirm dialog (styled; replaces window.confirm). Resolves true / false.
  function ask(msg, okText, danger) {
    return new Promise((done) => {
      const m = document.createElement('div'); m.className = 'modal ask'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      m.innerHTML = `<div class="sheet"><p class="m012">${esc(msg)}</p><div class="btns end"><button class="btn ghost" data-k="0">Back</button><button class="btn ${danger ? 'danger' : ''}" data-k="1">${esc(okText || 'OK')}</button></div></div>`;
      const fin = (v) => { m.remove(); document.removeEventListener('keydown', kd); done(v); };
      const kd = (e) => { if (e.key === 'Escape') fin(false); };
      m.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) fin(b.dataset.k === '1'); else if (e.target === m) fin(false); });
      document.addEventListener('keydown', kd); document.body.appendChild(m); setTimeout(() => { const f = m.querySelector('[data-k="1"]'); if (f) f.focus(); }, 30);
    });
  }
  // ---------------------------------------------------------------- layout
  const NAV = [['home', 'home', 'Home'], ['history', 'receipt', 'Bills'], ['bill', 'plus', 'Sale'], ['tools', 'gear', 'Tools'], ['khata', 'users', 'Khata'], ['more', 'menu', 'More']];
  const SIDE_GROUPS = [
    ['Daily', [['home', 'home', 'Home'], ['bill', 'receipt', 'New Bill'], ['history', 'clock', 'Bills / History'], ['quotation', 'sheet', 'Quotation'], ['returns', 'restore', 'Returns & exchange']]],
    ['Money', [['money', 'rupee', 'Money'], ['khata', 'users', 'Khata (Baki)'], ['users', 'users', 'Users'], ['expenses', 'rupee', 'Expenses & day close'], ['payments', 'rupee', 'Payments (UPI)']]],
    ['Stock', [['items', 'box', 'Items'], ['purchase', 'truck', 'Purchase / Stock in'], ['stocktools', 'box', 'Stock tools'], ['labels', 'tag', 'Labels & posters']]],
    ['Online store', [['orders', 'cart', 'Online orders'], ['store', 'globe', 'Store settings'], ['store/design', 'palette', 'Store design'], ['coupons', 'tag', 'Coupons & offers'], ['offers', 'gift', 'Offers & combos'], ['delivery', 'truck', 'Delivery & queue'], ['customers', 'users', 'Website users']]],
    ['Reports', [['reports', 'chart', 'Reports'], ['accounting', 'book', 'Accounting'], ['gst', 'sheet', 'GST Reports'], ['deadstock', 'box', 'Dead stock'], ['records', 'book', 'Targets & records']]],
    ['Business', [['tools', 'gear', 'Tools'], ['businesses', 'globe', 'My businesses'], ['apps', 'star', 'App Store'], ['market', 'globe', 'Market & services'], ['coins', 'coin', 'Bcoin & wallet'], ['emi', 'cal', 'EMI / kisti']]],
    ['More', [['staff', 'cal', 'Staff & salary'], ['warranties', 'shield', 'Warranties'], ['aitools', 'star', 'AI & smart tools'], ['webhooks', 'globe', 'Broadcast & webhooks'], ['premium', 'star', 'Dokanly Premium'], ['invite', 'gift', 'Invite shopkeepers'], ['notifications', 'bell', 'Notifications'], ['help', 'book', 'Help'], ['settings', 'gear', 'Settings']]],
  ];
  let badges = { orders: 0, low: 0, utr: 0, notif: 0 };
  function frame(route, title, inner, opts) {
    opts = opts || {}; const top = route.split('/')[0];
    const bizList = ME.businesses || [];
    const bizSel = bizList.length > 1 ? `<div class="bizsw"><label class="tiny muted">Business</label><select id="bizsel" aria-label="Switch business">${bizList.map((b) => `<option value="${b.id}"${b.active ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>` : '';
    const side = `<aside class="side"><div class="sb">${ME.settings.logo ? `<img src="/img/${Number(ME.settings.logo)}" alt="">` : '<img src="/icon-192.png" alt="">'}<span>${esc(ME.shop.name)}</span></div>${bizSel}<a class="newbill" href="#bill">${ic('plus')} New Bill <span class="kbd">F9</span></a>
${SIDE_GROUPS.map(([g, links]) => `<div class="sgh">${g}</div>${links.map(([r, i, t]) => `<a href="#${r}" class="${top === r.split('/')[0] || (r === 'settings' && (top === 'bin' || top === 'activity')) ? 'on' : ''}"><span class="i">${ic(i)}</span>${t}${r === 'orders' && badges.orders ? `<span class="badge">${badges.orders}</span>` : r === 'items' && badges.low ? `<span class="badge">${badges.low}</span>` : r === 'payments' && badges.utr ? `<span class="badge">${badges.utr}</span>` : r === 'notifications' && badges.notif ? `<span class="badge">${badges.notif}</span>` : ''}</a>`).join('')}`).join('')}${ME.user.is_platform ? `<div class="sgh">Admin</div><a href="/owner#apps"><span class="i">${ic('star')}</span>App prices</a><a href="/owner#apps"><span class="i">${ic('check')}</span>App purchase approvals</a><a href="/owner#apps"><span class="i">${ic('rupee')}</span>App payment UPI</a><a href="/owner"><span class="i">${ic('shield')}</span>Platform panel</a>` : ''}<div class="dkb"><img src="/icon.svg" alt="" width="18" height="18">Dokanly</div></aside>`;
    const navOn = (r) => r === top || (r === 'history' && (top === 'bills' || top === 'billview')) || (r === 'khata' && (top === 'party' || top === 'parties' || top === 'dues' || top === 'bakicollect' || top === 'suppliers')) || (r === 'bill' && top === 'calcbill');
    const nav = `<nav class="nav">${NAV.map(([r, i, t]) => `<a href="#${r}" class="${r === 'bill' ? 'sale' : ''} ${navOn(r) ? 'on' : ''}"><span class="i">${ic(i)}</span><span class="nl">${t}</span>${r === 'history' && badges.orders ? `<span class="nbadge">${badges.orders}</span>` : ''}</a>`).join('')}</nav>`;
    const bell = `<a class="ib ico1 bellb" href="#notifications" aria-label="Notifications">${ic('bell')}${badges.notif ? `<span class="dot">${badges.notif > 99 ? '99+' : badges.notif}</span>` : ''}</a>`;
    const bizCorner = `<button class="ib bizcorner" data-act="bizswitch" aria-label="Switch business" title="Switch business: ${esc(ME.shop.name)}">${ic('globe')}<span class="bizini">${esc((ME.shop.name || 'B').trim().charAt(0).toUpperCase())}</span><span class="biznm">${esc(ME.shop.name)}</span></button>`;
    app.innerHTML = `<div class="shell" data-route="${esc(top)}">${side}<div class="main"><header class="bar">${opts.back ? `<button class="bk" data-act="back" aria-label="Back">←</button>` : ''}<h1>${opts.mark || ''}${esc(title)}</h1>${opts.right || ''}${bizCorner}${opts.nobell ? '' : bell}</header><div class="pg">${inner}</div></div></div>${nav}`;
    const bs = $('#bizsel'); if (bs) bs.addEventListener('change', async () => { try { await api('business/switch', { method: 'POST', body: { shop_id: Number(bs.value) } }); clearSaved(); ME = await api('me'); cset('me', ME); toast('Business changed ✓'); location.hash = '#home'; route(); } catch (x) { toast(x.message, true); } });
    window.scrollTo(0, 0);
  }
  const emptyBox = (big, text, btn) => `<div class="empty"><div class="big">${big}</div>${text}${btn ? `<div class="mt10">${btn}</div>` : ''}</div>`;
  // ---------------------------------------------------------------- home
  async function vHome() {
    const right = () => `<a class="ib ico1" href="${esc(ME.store_url)}" target="_blank" rel="noopener" aria-label="View store" title="View store">${ic('globe')}</a>`;
    const mark = ME.settings.logo ? `<img class="hmk" src="/img/${Number(ME.settings.logo)}" alt="" width="26" height="26">` : `<span class="hmk"><svg class="dkg" viewBox="112 104 288 306" aria-hidden="true"><g fill="currentColor"><path d="M134 112 H378 a14 14 0 0 1 14 14 V164 H120 V126 a14 14 0 0 1 14 -14 Z"/><circle cx="154" cy="164" r="34"/><circle cx="222" cy="164" r="34"/><circle cx="290" cy="164" r="34"/><circle cx="358" cy="164" r="34"/><path fill-rule="evenodd" d="M171 226 H254 a88 88 0 0 1 0 176 H171 Z M219 272 H252 a42 42 0 0 1 0 84 H219 Z"/></g></svg></span>`;
    if (sget('dashboard') === undefined) frame('home', ME.shop.name, '<div class="hm"><div class="hero2 sk"></div><div class="sk sk2"></div></div>', { right: right(badges.orders + badges.low), mark });
    return swr('dashboard', 'dashboard', (d) => paintHome(d, right, mark));
  }
  // Online orders card: always at the very top of Home (Bagbul 2026-12-07). One tap opens the orders list.
  function ordCardHtml(d) {
    const pend = d.pending || 0, nw = d.pending_new || 0;
    const tOrders = d.today_orders != null ? d.today_orders : (d.today && d.today.online ? d.today.online.orders : 0);
    const tSales = d.today_orders_amount != null ? d.today_orders_amount : (d.today && d.today.online ? d.today.online.sales : 0);
    return `<a class="ordcard${pend ? ' has' : ''}" href="#orders" id="ordCard" aria-label="Online orders: ${pend} to handle">
<span class="oc-ic">${ic('cart')}${nw ? `<span class="oc-badge">${nw}</span>` : ''}</span>
<span class="oc-main"><span class="oc-title">Online orders${nw ? ` <span class="pill newp">${nw} NEW</span>` : ''}</span>
<span class="oc-big">${pend}</span><span class="oc-sub">${pend ? `order${pend > 1 ? 's' : ''} to handle — tap to open` : 'No orders waiting — tap to see orders'}</span></span>
<span class="oc-today"><small>Today</small><b>${tOrders} order${tOrders === 1 ? '' : 's'}</b><b>${rs(tSales)}</b></span>
<span class="go">›</span></a>`;
  }
  function paintHome(d, right, mark) {
    badges = { orders: d.pending, low: d.low, utr: d.pending_utr || 0, notif: d.unread_notifications || 0 }; checkAlerts(d);
    const sid = ME.shop.id; const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem('bps_' + k + '_' + sid); localStorage.setItem('bps_' + k + '_' + sid, v); } catch (_) { return null; } };
    const steps = [[!d.items, '#item/new', 'Add first item'], [!(ME.settings.upi_id || '').trim(), '#store', 'Set UPI ID'], [!LS('shared'), '', 'Share store link']];
    const todo = steps.filter((s) => s[0]);
    const setup = todo.length && !LS('ckhide') ? `<div class="strip ck"><span class="si2">${ic('check')}</span><div class="t"><b>Set up shop <small>${3 - todo.length}/3 done</small></b><div class="ckl">${todo.map(([, href, t]) => href ? `<a href="${href}">${t}</a>` : `<button type="button" data-act="sharestore">${t}</button>`).join('<i>•</i>')}</div></div><button type="button" class="x" data-act="ckhide" aria-label="Hide">${ic('x')}</button></div>` : '';
    const orders = ordCardHtml(d);
    const utrStrip = d.pending_utr ? `<a class="strip al" href="#payments"><span class="si2">${ic('rupee')}</span><b>${d.pending_utr} UPI payment${d.pending_utr > 1 ? 's' : ''} to check</b><span class="go">→</span></a>` : '';
    const heldStrip = d.held_bills ? `<a class="strip" href="#bills"><span class="si2">${ic('receipt')}</span><b>${d.held_bills} held bill${d.held_bills > 1 ? 's' : ''} waiting</b><span class="go">→</span></a>` : '';
    const expStrip = d.expiry_soon ? `<a class="strip" href="#stocktools"><span class="si2">${ic('clock')}</span><b>${d.expiry_soon} item${d.expiry_soon > 1 ? 's' : ''} expiring soon</b><span class="go">→</span></a>` : '';
    const offN = offq().length;
    const offStrip = offN ? `<div class="strip"><span class="si2">${ic('receipt')}</span><b>${offN} offline bill${offN > 1 ? 's' : ''} waiting for internet</b><button type="button" class="btn sm sec" data-act="offsync">Send now</button></div>` : '';
    const PL = ME.plan || {};
    const prem = PL.renew_soon ? `<a class="strip pw" href="#premium"><span class="si2">${ic('star')}</span><b>Premium ends in ${PL.days_left} day${PL.days_left === 1 ? '' : 's'} (${fd(PL.until)}). Renew now</b><span class="go">→</span></a>`
      : PL.expired_recently ? `<a class="strip pw" href="#premium"><span class="si2">${ic('star')}</span><b>Your Premium has ended. Renew to remove ads</b><span class="go">→</span></a>` : '';
    const gstChip = String(ME.settings.gst_on) === '1' ? '<span class="gstchip">GST Ready</span>' : '';
    const cb = d.cash_bank || { cash: 0, upi: 0, total: 0 };
    const kpi = `<section class="dksec"><h2 class="dkh">Ajker Hishab ${gstChip}</h2><div class="dkkpi">
<a class="dkk main" href="#reports"><small>Today Sales</small><b>${rs(d.today.sales)}</b><span>Profit ${rs(d.today.profit)}</span></a>
<a class="dkk" href="#khata"><small>To Collect</small><b>${rs(d.dues.collect)}</b><span>${d.collect_count || 0} customer${(d.collect_count || 0) === 1 ? '' : 's'}</span></a>
<a class="dkk" href="#khata/supplier"><small>To Pay</small><b>${rs(d.dues.pay)}</b><span>${d.pay_count || 0} supplier${(d.pay_count || 0) === 1 ? '' : 's'}</span></a>
<a class="dkk" href="#money"><small>Cash / Bank</small><b>${rs(cb.total)}</b><span>Cash ${rs(cb.cash)} · UPI ${rs(cb.upi)}</span></a></div></section>`;
    const sv = d.stock_value || {};
    const stockStrip = `<a class="dkstrip" href="#items/low"><span class="dks-ic">${ic('box')}</span><span class="dks-t"><b>Stock Value ${rs(sv.buy_value || 0)}</b><small>Low stock: ${d.low_total || 0} items, ${d.out_of_stock_total || 0} out of stock</small></span><span class="dkbtn">Items ›</span></a>`;
    const trio = `<div class="dktrio">
<a href="#coins"><span class="i gold">${ic('coin')}</span><span><b>Bcoin</b><small>${(d.coins_outstanding || 0).toLocaleString('en-IN')} coins out</small></span></a>
<a href="#aitools"><span class="i">${ic('star')}</span><span><b>AI Tools</b><small>Smart help</small></span></a>
<a href="#coupons"><span class="i">${ic('tag')}</span><span><b>Coupons</b><small>${d.coupons_active || 0} active</small></span></a></div>`;
    const qc = [['bill', 'receipt', 'New Bill', 'Item · Calc · Scan', 'pri'], ['purchase', 'truck', 'Purchase', 'Stock in'], ['users', 'users', 'Users', 'Website users'], ['khata', 'book', 'Khata', 'Customer · Supplier'], ['quotation', 'sheet', 'Quotation', 'Estimate'], ['money', 'rupee', 'Money', 'In · Out · Expense'], ['returns', 'restore', 'Return', 'Exchange'], ['item/new', 'plus', 'Add Item', 'New product']];
    const quickCreate = `<section class="dksec"><h2 class="dkh">Quick Create</h2><div class="dkqc">${qc.map(([r, i, t, sub, c]) => `<a href="#${r}" class="${c || ''}"><span class="i">${ic(i)}</span><span class="l"><b>${t}</b><small>${sub}</small></span></a>`).join('')}</div></section>`;
    const gstTiles = [['gst/einvoice', 'E-Invoice'], ['gst/eway', 'E-Way'], ['gst/gstr1', 'GSTR-1'], ['gst/gstr3b', 'GSTR-3B'], ['accounting/daybook', 'Day Book'], ['accounting/pl', 'P&L'], ['reports', 'Stock Report'], ['accounting/ca', 'CA Export']];
    const gstSec = `<section class="dksec"><h2 class="dkh">GST &amp; Reports</h2><div class="dkgst">${gstTiles.map(([r, t]) => `<a href="#${r}">${t}</a>`).join('')}</div></section>`;
    const storeCard = `<section class="dksec"><h2 class="dkh">Online Store</h2>${orders}<div class="dkstore"><span><small>Items live</small><b>${d.items || 0}</b></span><span><small>Today orders</small><b>${d.today_orders || 0}</b></span><span><small>Today amount</small><b>${rs(d.today_orders_amount || 0)}</b></span><a class="dkbtn" href="#store">Manage ›</a></div></section>`;
    const tgt = d.monthly_target > 0 ? `<a class="dkstrip slim" href="#records"><span class="dks-t"><b>Monthly target ${Math.min(100, Math.round(d.month.sales / d.monthly_target * 100))}%</b><small>${rs(d.month.sales)} of ${rs(d.monthly_target)}</small></span><span class="tbar2"><i style="width:${Math.min(100, Math.round(d.month.sales / d.monthly_target * 100))}%"></i></span></a>` : '';
    const dailyRow = `<div class="dkdaily"><button type="button" class="btn sm sec" data-act="dailyshare">${ic('wa')} Daily summary</button><button type="button" class="btn sm sec" data-act="voicereport">Voice report</button><button type="button" class="btn sm sec" data-act="dailyphoto">Report photo</button></div>`;
    frame('home', ME.shop.name, `<div class="hm dkhome">${prem}${setup}${offStrip}${utrStrip}${heldStrip}${expStrip}${kpi}${stockStrip}${trio}${quickCreate}${gstSec}${storeCard}${tgt}${dailyRow}</div>`, { right: right(), mark });
    // one small house ad card for free shops; ✕ hides it for 24 hours. No popups, never on bill or checkout screens.
    const g0 = GEN; const dis = Number(LS('addis') || 0);
    if (!PL.premium && Date.now() - dis > 86400e3) api('ads?place=home').then((x) => { if (g0 !== GEN || !x.ad) return; const h = $('.hl'); if (h) h.insertAdjacentHTML('beforeend', adCard(x.ad, 'addis')); }).catch(() => {});
    act.addis = () => { LS('addis', String(Date.now())); const a = $('.adc'); if (a) a.remove(); toast('Ad hidden for 24 hours'); };
    act.ckhide = () => { LS('ckhide', '1'); const s = $('.strip.ck'); if (s) s.remove(); };
    act.offsync = async () => { await syncOffline(); route(); };
    act.dailyshare = async () => { try { const r = await api('reports?range=today'); window.open('https://wa.me/?text=' + encodeURIComponent(r.text || ''), '_blank', 'noopener'); } catch (x) { toast(x.message, true); } };
    act.voicereport = () => { const C2 = d.today.counter || {}; speak(`Today sale ${Math.round(d.today.sales)} rupees. Profit ${Math.round(d.today.profit)} rupees. Cash ${Math.round(C2.cash || 0)}, UPI ${Math.round(C2.upi || 0)}, due ${Math.round(C2.due || 0)}. Total to collect ${Math.round(d.dues.collect)} rupees. ${d.pending} orders to handle.`); };
    act.dailyphoto = () => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d');
      g.fillStyle = '#7f1d2d'; g.fillRect(0, 0, 900, 110); g.fillStyle = '#fff'; g.font = 'bold 40px system-ui'; g.fillText(ME.shop.name, 40, 55); g.font = '24px system-ui'; g.fillText('Daily report · ' + d8(Date.now()).split('-').reverse().join('/'), 40, 92);
      g.fillStyle = '#111'; g.font = '30px system-ui';
      const rows = [['Today sale', rs(d.today.sales)], ['Profit', rs(d.today.profit)], ['Expenses', rs(d.today.expenses || 0)], ['Net profit', rs(d.today.net_profit || 0)], ['Cash', rs((d.today.counter || {}).cash || 0)], ['UPI', rs((d.today.counter || {}).upi || 0)], ['Due given', rs((d.today.counter || {}).due || 0)], ['To collect', rs(d.dues.collect)], ['Month sale', rs(d.month.sales)]];
      rows.forEach(([k, v], i) => { g.fillText(k, 40, 175 + i * 46); g.textAlign = 'right'; g.fillText(v, 860, 175 + i * 46); g.textAlign = 'left'; });
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'daily-report-' + d8(Date.now()) + '.png'; a.click(); toast('Report photo saved ✓');
    };
    act.sharestore = async () => {
      const txt = 'Shop online at ' + ME.shop.name + ': ' + ME.store_url;
      try { if (navigator.share) await navigator.share({ title: ME.shop.name, text: 'Shop online at ' + ME.shop.name, url: ME.store_url }); else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener'); LS('shared', '1'); route(); } catch (_) { /* share cancelled */ }
    };
    // live orders watch: while Home is open, refresh the orders card every 30s;
    // checkAlerts fires the order sound + toast when a new order lands.
    const gHome = GEN;
    const ordPoll = setInterval(async () => {
      if (gHome !== GEN) { clearInterval(ordPoll); return; }
      if (document.visibilityState !== 'visible') return;
      try {
        const fresh = await api('dashboard');
        if (gHome !== GEN) { clearInterval(ordPoll); return; }
        sset('dashboard', fresh);
        badges = { orders: fresh.pending, low: fresh.low, utr: fresh.pending_utr || 0, notif: fresh.unread_notifications || 0 };
        checkAlerts(fresh);
        const oc = $('#ordCard'); if (oc) oc.outerHTML = ordCardHtml(fresh);
        document.querySelectorAll('a[href="#orders"] .badge').forEach((b) => { b.textContent = fresh.pending; });
      } catch (_) { /* slow net: keep showing the last card, try again next tick */ }
    }, 30000);
  }
  // ---------------------------------------------------------------- history: bills + purchases + payments + online orders
  const HS = { range: 'today', from: '', to: '', types: [], q: '' };
  async function vHistory() {
    const TY = [['sale', 'Sale', 'receipt'], ['purchase', 'Purchase', 'truck'], ['payment', 'Payment', 'rupee'], ['order', 'Online', 'cart']];
    const RG = [['today', 'Today'], ['week', '7 days'], ['month', 'Month'], ['all', 'All'], ['custom', 'Pick date']];
    const today = d8(Date.now());
    frame('history', 'History', `<div class="hsb"><div class="sbar"><input id="hq" type="search" placeholder="Search customer, phone or bill no." autocomplete="off" value="${esc(HS.q)}"></div>
<div class="chips" id="hrg">${RG.map(([k, t]) => `<button type="button" data-rg="${k}" class="${HS.range === k ? 'on' : ''}">${t}</button>`).join('')}</div>
<div class="drow" id="hcd" ${HS.range === 'custom' ? '' : 'hidden'}><label>From<input type="date" id="hf" value="${esc(HS.from || today)}" max="${today}"></label><label>To<input type="date" id="ht" value="${esc(HS.to || today)}" max="${today}"></label></div>
<div class="chips ty" id="hty"><button type="button" data-ty="" class="${HS.types.length ? '' : 'on'}">All</button>${TY.map(([k, t]) => `<button type="button" data-ty="${k}" class="${HS.types.includes(k) ? 'on' : ''}">${t}</button>`).join('')}</div></div>
<div id="hsum"></div><div id="hlist"><div class="sk sk2"></div></div>`);
    const my = GEN; let tm = null;
    const tm12 = (t) => fdt(t).split(' ').slice(1).join(' ');
    const dayLbl = (t) => { const k = d8(t); if (k === today) return 'Today'; if (k === d8(Date.now() - 864e5)) return 'Yesterday'; const [y, m, dd] = k.split('-'); return Number(dd) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1] + ' ' + y; };
    const ST = { placed: 'New', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
    const chip = (x) => {
      if (x.type === 'sale') return x.status === 'void' ? '<span class="pill r">Cancelled</span>' : x.mode === 'due' ? '<span class="pill w">Due</span>' : x.mode === 'upi' ? '<span class="pill b">UPI</span>' : '<span class="pill g">Cash</span>';
      if (x.type === 'order') return `<span class="pill ${x.status === 'cancelled' ? 'r' : x.status === 'delivered' ? 'g' : x.status === 'placed' ? 'w' : 'b'}">${ST[x.status] || esc(x.status)}</span>`;
      if (x.type === 'payment') return x.mode === 'out' ? '<span class="pill r">Paid</span>' : '<span class="pill g">Received</span>';
      return '<span class="pill">Stock in</span>';
    };
    const label = { sale: 'Sale', purchase: 'Purchase', payment: 'Payment', order: 'Order' };
    let curKey = '';
    const load = async () => {
      const p = new URLSearchParams({ range: HS.range, types: HS.types.join(','), q: HS.q }); if (HS.range === 'custom') { p.set('from', HS.from || today); p.set('to', HS.to || today); }
      const key = 'hist:' + p.toString(); curKey = key; if (sget(key) === undefined) { $('#hlist').innerHTML = '<div class="sk sk2"></div>'; $('#hsum').innerHTML = ''; }
      const show = (r) => { const T = r.totals;
      const sums = [['sale', 'Sales'], ['purchase', 'Purchase'], ['payment', 'Payment in'], ['order', 'Online']].filter(([k]) => !HS.types.length || HS.types.includes(k));
      $('#hsum').innerHTML = `<div class="hsum">${sums.map(([k, t]) => `<div class="hs-${k}"><small>${t} (${T[k].n})</small><b>${rs(T[k].amount)}</b></div>`).join('')}</div>`;
      if (!r.rows.length) { $('#hlist').innerHTML = `<div class="empty sm"><span class="muted">${HS.q ? 'Nothing matches your search.' : 'Nothing here for this time.'}</span>${HS.range !== 'all' && !HS.q ? '<button class="btn sm sec" data-rg2="all">Show all time</button>' : ''}</div>`; return; }
      let last = ''; const out = [];
      for (const x of r.rows) {
        const dl = dayLbl(x.at); if (dl !== last) { if (last) out.push('</div>'); out.push(`<h3 class="dh">${dl}</h3><div class="list hl2">`); last = dl; }
        const sign = x.type === 'purchase' || (x.type === 'payment' && x.mode === 'out') ? 'out' : 'in';
        out.push(`<a class="row hr-${x.type}" href="${x.href}"><span class="ti ti-${x.type}">${ic(TY.find((t) => t[0] === x.type)[2])}</span><div class="t"><b>${esc(x.title)}</b><small>${label[x.type]}${x.ref ? ' ' + esc(x.ref) : ''} · ${tm12(x.at)}${x.sub ? ' · ' + esc(x.sub) : ''}</small></div><div class="v"><b class="${x.status === 'void' || x.status === 'cancelled' ? 'strike' : sign === 'out' ? 'amt-out' : ''}">${rs(x.amount)}</b>${chip(x)}</div></a>`);
      }
      out.push('</div>'); if (r.more) out.push('<p class="tiny muted center">Showing the latest 300. Pick a shorter date or search to see older ones.</p>');
      $('#hlist').innerHTML = out.join('');
      app.querySelectorAll('[data-rg2]').forEach((b) => b.addEventListener('click', () => { HS.range = 'all'; vHistory(); }));
      };
      try { await swr(key, 'history?' + p.toString(), show, () => curKey === key); }
      catch (x) { if (x && x.stale) return; $('#hlist').innerHTML = `<div class="empty">${esc(x.message)}<br><button class="btn sm" data-act="retry">Try again</button></div>`; }
    };
    $('#hrg').addEventListener('click', (e) => { const b = e.target.closest('[data-rg]'); if (!b) return; HS.range = b.dataset.rg; $('#hrg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('#hcd').hidden = HS.range !== 'custom'; if (HS.range === 'custom') { HS.from = $('#hf').value; HS.to = $('#ht').value; } load(); });
    $('#hty').addEventListener('click', (e) => { const b = e.target.closest('[data-ty]'); if (!b) return; const k = b.dataset.ty; if (!k) HS.types = []; else { HS.types = HS.types.includes(k) ? HS.types.filter((x) => x !== k) : [...HS.types, k]; if (HS.types.length === TY.length) HS.types = []; }
      $('#hty').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.ty ? HS.types.includes(x.dataset.ty) : !HS.types.length)); load(); });
    const dch = () => { HS.from = $('#hf').value; HS.to = $('#ht').value; load(); }; $('#hf').addEventListener('change', dch); $('#ht').addEventListener('change', dch);
    $('#hq').addEventListener('input', (e) => { clearTimeout(tm); tm = setTimeout(() => { HS.q = e.target.value.trim(); load(); }, 300); });
    await load();
  }
  // ---------------------------------------------------------------- items
  async function vItems(filter) {
    const low = filter === 'low'; let q = ''; let cat = ''; let co = ''; const saved = cget('items'); let list = saved && ME && saved.shop === ME.shop.id ? saved.data : null;
    const right = '';
    const draw = () => {
      if (!list) return;
      const eff = (x) => (x.effective_stock != null ? x.effective_stock : x.stock);
      let L = list; if (low) L = L.filter((x) => eff(x) <= (x.low_stock ?? 3)); if (cat) L = L.filter((x) => x.category === cat); if (co) L = L.filter((x) => x.company === co);
      if (q) L = L.filter((x) => matchItem(x, q));
      $('#ilist').innerHTML = L.length ? `<div class="list">${L.map((x) => `<a class="row" href="#item/${x.id}">${x.photos[0] ? `<img src="/img/${x.photos[0]}" alt="" loading="lazy">` : '<span class="ni">📦</span>'}<div class="t"><b>${esc(x.name)}</b><small>${x.company ? `<b class="co">${esc(x.company)}</b> · ` : ''}${esc(catName(x.category))}${x.active ? '' : ' · hidden from store'}</small>${x.supported_models ? `<small class="mdl">Fits: ${esc(x.supported_models)}</small>` : ''}</div><div class="v"><b>${rs(x.sell_price)}</b><br><span class="pill ${eff(x) <= 0 ? 'r' : eff(x) <= (x.low_stock ?? 3) ? 'w' : 'g'}">${eff(x) <= 0 ? 'Out of stock' : eff(x) + ' in stock'}</span></div></a>`).join('')}</div>`
        : list.length ? emptyBox(ic('search'), 'No items match.') : emptyBox(ic('box'), 'No items yet. Add your first item.', `<a class="btn" href="#item/new">${ic('plus')} Add item</a> <a class="btn sec" href="#import">${ic('sheet')} Import from Excel</a>`);
    };
    const fillCo = () => { const s = $('#icomp'); if (!s || !list) return; const cs = [...new Set(list.map((x) => x.company).filter(Boolean))].sort((m, n) => m.localeCompare(n)); const key = cs.join('|'); if (s.dataset.k === key) return; s.dataset.k = key; s.innerHTML = '<option value="">All companies</option>' + cs.map((x) => `<option value="${esc(x)}"${x === co ? ' selected' : ''}>${esc(x)}</option>`).join(''); s.hidden = !cs.length; };
    const paint = () => { if (!list) return; fillCo(); const a = $('#tall'), b = $('#tlow'); const eff = (x) => (x.effective_stock != null ? x.effective_stock : x.stock); if (a) a.textContent = `All (${list.length})`; if (b) b.textContent = `Low stock (${list.filter((x) => eff(x) <= (x.low_stock ?? 3)).length})`; draw(); };
    frame('items', low ? 'Low stock' : 'Items', `<div class="sbar"><input id="iq" type="search" placeholder="Search or scan" autocomplete="off"><button class="btn sec" data-act="scanitems" aria-label="Scan"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button><a class="btn" href="#item/new">＋ Add</a></div>
<div class="tabs mt8"><a id="tall" href="#items" class="${low ? '' : 'on'}">${list ? `All (${list.length})` : 'All'}</a><a id="tlow" href="#items/low" class="${low ? 'on' : ''}">${list ? `Low stock (${list.filter((x) => (x.effective_stock != null ? x.effective_stock : x.stock) <= (x.low_stock ?? 3)).length})` : 'Low stock'}</a><a href="#cats" class="catlnk">Category</a><select class="selsm" id="icat"><option value="">All categories</option>${catOpts('')}</select><select class="selsm" id="icomp" hidden></select><a href="#labels">${ic('tag')} Labels</a></div><div id="ilist">${list ? '' : SK}</div>`, { right, back: low });
    if (low) app.querySelector('.tabs').insertAdjacentHTML('afterend', '<div class="btns mt10 lowbtn"><button class="btn acc full" data-act="reorder">WhatsApp reorder note</button></div>');
    paint();
    $('#iq').addEventListener('input', (e) => { q = e.target.value.trim(); draw(); });
    $('#icat').addEventListener('change', (e) => { cat = e.target.value; draw(); }); $('#icomp').addEventListener('change', (e) => { co = e.target.value; draw(); });
    $('#iq').addEventListener('keydown', async (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); try { const r = await api('items/code?c=' + encodeURIComponent(v)); location.hash = '#item/' + r.item.id; } catch (_) {} } });
    if (list) hint('Updating…');
    try { const fresh = await items(true); if (!$('#ilist')) return; sset('items', fresh); hint(null); if (JSON.stringify(fresh) !== JSON.stringify(list)) { list = fresh; paint(); } }
    catch (x) { if (x && x.stale) return; if (!list && $('#ilist')) $('#ilist').innerHTML = `<div class="empty">${esc(x.message)}<br><button class="btn sm" data-act="retry">Try again</button></div>`; else hint(x.offline ? 'Slow or no connection. Showing what was saved on this phone.' : x.message, true); }
    act.scanitems = () => openScanner(async (code) => { try { const r = await api('items/code?c=' + encodeURIComponent(code)); location.hash = '#item/' + r.item.id; } catch (_) { if (await ask('No item with barcode ' + code + '. Add a new item with this barcode?', 'Add item')) { sessionStorage.setItem('newbc', code); location.hash = '#item/new'; } } });
  }
  async function compress(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not read this photo')); i.src = url; });
      const max = 900; const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      let q = 0.78, d = c.toDataURL('image/jpeg', q); while (d.length > 600000 && q > 0.35) { q -= 0.12; d = c.toDataURL('image/jpeg', q); }
      return d;
    } finally { URL.revokeObjectURL(url); }
  }
  async function uploadPhoto(file) { const data = await compress(file); return (await api('images', { method: 'POST', body: { data } })).id; }
  // photo studio (backgrounds, enhance, background removal) loads on first use; if it cannot load, the photo goes up as before
  async function studioPhoto(file) {
    const src = app.dataset.photo;
    if (!window.dkPhoto && src) await new Promise((ok) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
    return window.dkPhoto ? window.dkPhoto(file) : compress(file);
  }
  async function vItem(id) {
    const isNew = id === 'new'; frame('items', isNew ? 'Add item' : 'Edit item', SK, { back: true });
    let it = { name: '', category: (ME.cats[0] || {}).slug, buy_price: '', sell_price: '', mrp: '', stock: '', low_stock: 3, barcode: sessionStorage.getItem('newbc') || '', sku: '', description: '', active: 1, photos: [] }; let moves = [];
    sessionStorage.removeItem('newbc');
    if (!isNew) { const r = await api('items/' + id); it = r.item; moves = r.moves; }
    let photos = it.photos.slice();
    const KIND = { in: 'Stock in', open: 'Opening stock', bill: 'Sold (bill)', order: 'Sold (online)', cancel: 'Order cancelled', 'bill-cancel': 'Bill cancelled', adjust: 'Corrected' };
    frame('items', isNew ? 'Add item' : 'Edit item', `<form id="itf" class="stack vitem" autocomplete="off" novalidate>
<div class="box stack">
  <div class="vch"><b>Item Details</b></div>
  <label>Item name<input name="name" required maxlength="120" value="${esc(it.name)}" placeholder="e.g. Boat Type-C Cable 1m"></label>
  <div class="g2">
    <label>Category<select name="category">${catOpts(it.category)}</select></label>
    <label>Company / brand<select id="cosel" aria-label="Company"></select></label>
  </div>
  <div class="vch mtn6"><a class="tiny" href="#companies">Company Edit / Delete</a></div>
  <input name="company" id="coin" maxlength="40" value="${esc(it.company || '')}" placeholder="Type new company name" hidden>
  <label>Item code / Barcode<div class="inrow"><input name="barcode" value="${esc(it.barcode || '')}" placeholder="Scan or type. Empty = auto"><button type="button" class="btn sec sm" data-act="scanbc">${ic('scan')} Scan 1x</button></div></label>
  <div id="bcwarn" class="bcwarn" hidden></div>
</div>
<div class="box stack">
  <div class="seg seg2" id="itabs" role="tablist">
    <button type="button" class="on" data-itab="pricing" role="tab" aria-selected="true">Pricing</button>
    <button type="button" data-itab="details" role="tab" aria-selected="false">Stock &amp; Details</button>
  </div>
  <div id="itab-pricing" class="stack">
    <div class="g3">
      <label>Sell price ₹<input name="sell_price" inputmode="decimal" required value="${esc(it.sell_price)}" placeholder="0"></label>
      <label>Buy price ₹<input name="buy_price" inputmode="decimal" value="${esc(it.buy_price)}" placeholder="0"></label>
      <label>MRP ₹<input name="mrp" inputmode="decimal" value="${esc(it.mrp == null ? '' : it.mrp)}" placeholder="0"></label>
    </div>
    <div id="profit" class="profit"></div>
    <label>${isNew ? 'Opening stock' : 'Current stock'}<input name="stock" inputmode="numeric" value="${esc(it.stock)}" placeholder="0"></label>
    ${isNew ? '' : '<p class="tiny muted mtn6">Changing “Current stock” saves a stock correction. To add new stock, use Stock in.</p>'}
  </div>
  <div id="itab-details" class="stack" hidden>
    <div class="g2">
      <label>Low stock alert at<input name="low_stock" inputmode="numeric" value="${esc(it.low_stock)}"></label>
      <label>SKU / Code (optional)<input name="sku" maxlength="40" value="${esc(it.sku || '')}"></label>
      <label>HSN code (for GST)<input name="hsn" maxlength="12" value="${esc(it.hsn || '')}" placeholder="e.g. 6109"></label>
    </div>
    <label>Supported models (optional)<textarea name="supported_models" rows="2" maxlength="600" placeholder="e.g. Narzo 30, Redmi 9, Realme C11">${esc(it.supported_models || '')}</textarea></label><p class="tiny muted mtn6">Separate with commas. This item will appear in phone-model searches.</p>
    <label>Details for online store (optional)<textarea name="description" rows="3" maxlength="2000">${esc(it.description || '')}</textarea></label>
    <div><div class="photos" id="ph"></div><input type="file" id="phf" accept="image/*" multiple hidden></div>
    <div class="fnd"><div class="btns"><a class="btn sec sm" id="fimg" href="#" target="_blank" rel="noopener">${ic('search')} Find photo online</a><a class="btn sec sm" id="fprice" href="#" target="_blank" rel="noopener">${ic('search')} Price online</a></div><p class="tiny muted m0">Find a photo online, download it, then add it from your gallery above.</p>${isNew ? '' : '<div class="g2 fnl"><input id="plink" inputmode="url" placeholder="Paste photo link (optional)"><button type="button" class="btn sec sm" id="pgo">Use link</button></div>'}</div>
    <label class="chk"><input type="checkbox" name="active" ${it.active ? 'checked' : ''}> Show in online store</label>
    <div class="vch mtn6"><b>Variants (size / colour / type)</b></div>
    <p class="tiny muted m0">One product, many variants — each with its own stock, price and barcode. Example: Data cable → Type-C, V8.</p>
    <div id="vrows"></div>
    <div class="btns"><button type="button" class="btn sec sm" id="vadd">＋ Add variant</button><button type="button" class="btn sec sm" id="vsize">Add sizes S/M/L/XL</button></div>
    <div class="vch mtn6"><b>More details</b></div>
    <div class="g2"><label>Unit<select name="unit">${['piece', 'kg', 'g', 'litre', 'ml', 'metre', 'packet', 'box', 'dozen'].map((u) => `<option value="${u}"${it.unit === u ? ' selected' : ''}>${u}</option>`).join('')}</select></label><label>Weight (kg, for delivery charge)<input name="weight_kg" inputmode="decimal" value="${esc(it.weight_kg || '')}"></label></div>
    <div class="g2"><label>Expiry date<input name="expiry_date" type="date" value="${esc(it.expiry_date || '')}"></label><label>Warranty (months)<input name="warranty_months" inputmode="numeric" value="${esc(it.warranty_months || '')}"></label></div>
    <div class="g2"><label>Wholesale price ₹<input name="wholesale_price" inputmode="decimal" value="${esc(it.wholesale_price || '')}"></label><label>Wholesale from qty<input name="wholesale_min" inputmode="numeric" value="${esc(it.wholesale_min || '')}"></label></div>
    <label>Size chart (or photo id like img:12)<textarea name="size_chart" rows="2" maxlength="600">${esc(it.size_chart || '')}</textarea></label>
    <label>Care guide<textarea name="care_guide" rows="2" maxlength="600">${esc(it.care_guide || '')}</textarea></label>
    <label>Product video link (https)<input name="video_url" inputmode="url" value="${esc(it.video_url || '')}" placeholder="https://youtube.com/..."></label>
    <div class="g2"><label>Tags (comma separated)<input name="tags" maxlength="200" value="${esc(it.tags || '')}" placeholder="limited, clearance"></label><label>Stock location<input name="stock_location" maxlength="60" value="${esc(it.stock_location || '')}" placeholder="Shelf A2"></label></div>
    <div class="g2"><label>Cost price ₹ (true cost)<input name="cost_price" inputmode="decimal" value="${esc(it.cost_price || '')}"></label><label>Pre-order price ₹<input name="preorder_price" inputmode="decimal" value="${esc(it.preorder_price || '')}"></label></div>
    <div class="g2"><label>Rental price ₹/day<input name="rental_price" inputmode="decimal" value="${esc(it.rental_price || '')}"></label><label class="chk"><input type="checkbox" name="is_rental" ${it.is_rental ? 'checked' : ''}> For rent</label></div>
    <div class="chkrow"><label class="chk"><input type="checkbox" name="is_secondhand" ${it.is_secondhand ? 'checked' : ''}> Second-hand</label><label class="chk"><input type="checkbox" name="preorder_on" ${it.preorder_on ? 'checked' : ''}> Pre-order</label><label class="chk"><input type="checkbox" name="serial_track" ${it.serial_track ? 'checked' : ''}> Track serial / IMEI</label><label class="chk"><input type="checkbox" name="subscribe_on" ${it.subscribe_on ? 'checked' : ''}> Subscription</label><label class="chk"><input type="checkbox" name="frozen" ${it.frozen ? 'checked' : ''}> Frozen (not for sale)</label></div>
    <div class="g2"><label>Veg / Non-veg (food shops)<select name="veg"><option value=""${it.veg === null || it.veg === undefined ? ' selected' : ''}>Not set</option><option value="1"${Number(it.veg) === 1 ? ' selected' : ''}>Veg</option><option value="0"${it.veg !== null && it.veg !== undefined && Number(it.veg) === 0 ? ' selected' : ''}>Non-veg</option></select></label></div>
    <div class="vch mtn6"><b>AI help (free)</b></div>
    <div class="btns"><button type="button" class="btn sec sm" id="aidesc">✨ Write description</button><button type="button" class="btn sec sm" id="aitags">✨ Suggest tags</button><button type="button" class="btn sec sm" id="bundleph">🖼 Bundle photo</button></div>
  </div>
</div>
<p id="err" class="err" hidden></p><button class="btn full">${isNew ? 'Save item' : 'Save changes'}</button></form>
${isNew ? '' : `<div class="btns mt10"><a class="btn sec" href="#purchase/${it.id}">${ic('truck')} Stock in</a><a class="btn sec" href="#labels/${it.id}">${ic('tag')} Print label</a><button class="btn sec" data-act="copyitem">${ic('copy')} Copy item</button><button class="btn danger" data-act="delitem">Delete</button></div>
<div id="itemx"></div>
<h2 class="h">Stock history</h2>${moves.length ? `<div class="list">${moves.map((m) => `<div class="row"><div class="t"><b>${KIND[m.kind] || m.kind} ${m.ref ? '· ' + esc(m.ref) : ''}</b><small>${fdt(m.at)}${m.buy_price ? ' · buy ' + rs(m.buy_price) : ''}${m.note ? ' · ' + esc(m.note) : ''}</small></div><div class="v"><b class="${m.delta > 0 ? 'ok' : 'bad'}">${m.delta > 0 ? '+' : ''}${m.delta}</b><br><small class="muted">left ${m.stock_after}</small></div></div>`).join('')}</div>` : '<p class="muted">No stock changes yet.</p>'}`}`, { back: true });
    const f = $('#itf');
    const setTab = (tab) => {
      $('#itab-pricing').hidden = tab !== 'pricing';
      $('#itab-details').hidden = tab !== 'details';
      [...document.querySelectorAll('#itabs button')].forEach((b) => { const on = b.dataset.itab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    };
    $('#itabs').addEventListener('click', (e) => { const b = e.target.closest('[data-itab]'); if (b) setTab(b.dataset.itab); });
    const drawPh = () => { $('#ph').innerHTML = photos.map((p, i) => `<div class="p"><img src="/img/${p}" alt=""><button type="button" data-rm="${i}" aria-label="Remove photo">×</button></div>`).join('') + (photos.length < 6 ? '<label class="add" for="phf"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Add photo</span></label>' : ''); };
    drawPh();
    // variants editor (Step 10)
    let variants = (it.variants || []).map((v) => ({ ...v }));
    const drawVars = () => {
      $('#vrows').innerHTML = variants.map((v, i) => `<div class="vrow" data-vi="${i}"><input data-vf="name" value="${esc(v.name || '')}" placeholder="Variant name (Type-C)" maxlength="60"><input data-vf="price" inputmode="decimal" value="${esc(v.price ?? '')}" placeholder="Price ₹"><input data-vf="mrp" inputmode="decimal" value="${esc(v.mrp ?? '')}" placeholder="MRP"><input data-vf="buy_price" inputmode="decimal" value="${esc(v.buy_price ?? '')}" placeholder="Buy ₹"><input data-vf="stock" inputmode="numeric" value="${esc(v.stock ?? 0)}" placeholder="Stock"><input data-vf="barcode" value="${esc(v.barcode || '')}" placeholder="Barcode (auto)"><button type="button" class="btn sm ghost" data-vdel="${i}" aria-label="Remove variant">×</button></div>`).join('') || '<p class="tiny muted m0">No variants. Add one if this product comes in sizes or types.</p>';
    };
    drawVars();
    $('#vrows').addEventListener('input', (e) => { const inp = e.target.closest('[data-vf]'); if (!inp) return; const i = Number(inp.closest('[data-vi]').dataset.vi); variants[i][inp.dataset.vf] = inp.value; });
    $('#vrows').addEventListener('click', (e) => { const d = e.target.closest('[data-vdel]'); if (d) { variants.splice(Number(d.dataset.vdel), 1); drawVars(); } });
    $('#vadd').addEventListener('click', () => { variants.push({ name: '', price: f.sell_price.value || '', mrp: f.mrp.value || '', buy_price: f.buy_price.value || '', stock: 0, barcode: '' }); drawVars(); });
    $('#vsize').addEventListener('click', () => { for (const sn of ['S', 'M', 'L', 'XL']) if (!variants.some((v) => v.name === sn)) variants.push({ name: sn, price: f.sell_price.value || '', mrp: f.mrp.value || '', buy_price: f.buy_price.value || '', stock: 0, barcode: '' }); drawVars(); });
    const aiCall = async (path, body, apply) => { try { toast('Working…'); const r = await api(path, { method: 'POST', body }); apply(r); toast(r.ai ? 'Done with AI ✓' : 'Done ✓'); } catch (x) { toast(x.message, true); } };
    $('#aidesc').addEventListener('click', () => aiCall('ai/description', { name: f.name.value, category: catName(f.category.value), price: f.sell_price.value, models: f.supported_models.value }, (r) => { f.description.value = r.text || ''; setTab('details'); }));
    $('#aitags').addEventListener('click', () => aiCall('ai/tags', { name: f.name.value, category: catName(f.category.value) }, (r) => { f.tags.value = r.text || ''; }));
    $('#bundleph').addEventListener('click', async () => {
      try {
        if (!window.dkPhoto) await studioPhoto(new File([''], 'x.jpg')).catch(() => {});
        if (!window.dkPhoto || !window.dkPhoto.bundle) { toast('Photo studio is loading. Try again in a moment.', true); return; }
        const urls = photos.slice(0, 4).map((id) => '/img/' + id);
        if (!urls.length) { toast('Add at least one photo first', true); return; }
        const data = await window.dkPhoto.bundle(urls, f.name.value || ME.shop.name, { shop: ME.shop.name });
        const id = (await api('images', { method: 'POST', body: { data } })).id;
        if (photos.length < 6) { photos.unshift(id); drawPh(); toast('Bundle photo added ✓'); } else toast('Bundle photo ready but 6 photos already added', true);
      } catch (x) { toast(x.message, true); }
    });
    act.copyitem = async () => {
      try { const r = await api('items/' + it.id); const src = r.item; const body = { ...src, name: src.name + ' copy', stock: 0, barcode: '', photos: src.photos || [], variants: (src.variants || []).map((v) => ({ name: v.name, price: v.price, mrp: v.mrp, buy_price: v.buy_price, stock: 0 })) }; delete body.id; const nr = await api('items', { method: 'POST', body }); ITEMS = null; toast('Item copied ✓'); location.hash = '#item/' + nr.id; } catch (x) { toast(x.message, true); }
    };
    if (!isNew) {
      const ph = it.price_history || [];
      const fd2 = it.fake_discount, ba = it.buy_advice, pr = it.prediction;
      $('#itemx').innerHTML = `${fd2 && fd2.fake ? `<p class="note r">⚠ ${esc(fd2.note || 'MRP looks inflated for this discount.')}</p>` : ''}${ba ? `<p class="note">${esc(ba.advice || '')}</p>` : ''}${pr ? `<p class="tiny muted">Price outlook: ${esc(pr.outlook || '')}</p>` : ''}
${it.authentic_code ? `<p class="tiny muted">Authenticity code: <b class="sel">${esc(it.authentic_code)}</b> · verify link: ${esc(location.origin)}/s/${esc(ME.shop.slug)}/verify/${esc(it.authentic_code)}</p>` : ''}
${ph.length ? `<h2 class="h">Price history (only you see this)</h2><div class="list">${ph.slice(0, 10).map((x) => `<div class="row"><div class="t"><b>${rs(x.price)}</b>${x.mrp ? ` <small>MRP ${rs(x.mrp)}</small>` : ''}</div><small class="muted">${fdt(x.at)}</small></div>`).join('')}</div>` : ''}
<h2 class="h">Batches</h2><div id="batchlist"><div class="dksk" aria-hidden="true"><i></i><i></i></div></div>
<form id="batchf" class="box stack"><b>Add batch</b><div class="g2"><label>Batch no.<input name="batch_no" maxlength="40" required></label><label>Qty<input name="qty" inputmode="numeric" required></label></div><div class="g2"><label>Expiry<input name="expiry_date" type="date"></label><label>Buy price ₹<input name="buy_price" inputmode="decimal"></label></div><button class="btn sec">Add batch</button></form>
<h2 class="h">Serial numbers</h2><div id="seriallist"><div class="dksk" aria-hidden="true"><i></i><i></i></div></div>
<form id="serialf" class="box stack"><b>Add serial / IMEI</b><div class="inrow"><input name="serial" maxlength="60" required placeholder="Serial number"><button class="btn sec">Add</button></div></form>`;
      const drawBatches = async () => { try { const r = await api('stock/batches'); r.batches = r.batches.filter((b) => b.product_id === it.id); $('#batchlist').innerHTML = r.batches.length ? `<div class="list">${r.batches.map((b) => `<div class="row"><div class="t"><b>${esc(b.batch_no)}</b><small>${b.qty} pcs${b.expiry_date ? ' · expiry ' + esc(b.expiry_date) : ''}${b.buy_price ? ' · buy ' + rs(b.buy_price) : ''}</small></div></div>`).join('')}</div>` : '<p class="muted">No batches yet.</p>'; } catch (_) {} };
      const drawSerials = async () => { try { const r = await api('stock/serials'); r.serials = r.serials.filter((x) => x.product_id === it.id); $('#seriallist').innerHTML = r.serials.length ? `<div class="list">${r.serials.map((x) => `<div class="row"><div class="t"><b>${esc(x.serial)}</b><small>${esc(x.status)}${x.customer_phone ? ' · ' + esc(x.customer_phone) : ''}${x.warranty_until ? ' · warranty till ' + fd(x.warranty_until) : ''}</small></div></div>`).join('')}</div>` : '<p class="muted">No serials yet.</p>'; } catch (_) {} };
      drawBatches(); drawSerials();
      $('#batchf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('stock/batches', { method: 'POST', body: { ...formBody(e.target), product_id: it.id } }); toast('Batch added ✓'); e.target.reset(); drawBatches(); } catch (x) { toast(x.message, true); } });
      $('#serialf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('stock/serials', { method: 'POST', body: { serials: formBody(e.target).serial, product_id: it.id } }); toast('Serial added ✓'); e.target.reset(); drawSerials(); } catch (x) { toast(x.message, true); } });
    }
    const checkDupBc = (raw) => {
      const w = $('#bcwarn'); if (!w) return;
      const code = String(raw == null ? f.barcode.value : raw).trim();
      if (!code) { w.hidden = true; w.textContent = ''; return; }
      const list = ITEMS || (cget('items') || {}).data || [];
      const dup = list.find((x) => x.barcode && String(x.barcode).trim() === code && (!it.id || x.id !== it.id));
      if (dup) { w.textContent = `⚠ Barcode “${code}” is already used by “${dup.name}”`; w.hidden = false; }
      else { w.hidden = true; w.textContent = ''; }
    };
    const fillCoSel = () => { const sel = $('#cosel'), inp = $('#coin'); if (!sel) return; const cur = inp.value.trim(); const known = (ITEMS || (cget('items') || {}).data || []).map((x) => x.company).filter(Boolean); const cs = [...new Set(known.concat(cur ? [cur] : []))].sort((m, n) => m.localeCompare(n));
      sel.innerHTML = '<option value="">- No company -</option>' + cs.map((x) => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('') + '<option value="__new">+ New company...</option>'; };
    fillCoSel(); checkDupBc();
    if (!ITEMS) items().then(() => { fillCoSel(); checkDupBc(); }).catch(() => {});
    $('#cosel').addEventListener('change', (e) => { const inp = $('#coin'); if (e.target.value === '__new') { inp.hidden = false; inp.value = ''; inp.focus(); } else { inp.hidden = true; inp.value = e.target.value; } });
    f.barcode.addEventListener('input', () => checkDupBc());
    const fq = () => encodeURIComponent([f.company.value, f.name.value].map((x) => String(x || '').trim()).filter(Boolean).join(' ') || 'mobile accessories');
    $('#fimg').addEventListener('click', () => { $('#fimg').href = 'https://www.google.com/search?tbm=isch&q=' + fq(); });
    $('#fprice').addEventListener('click', () => { $('#fprice').href = 'https://www.google.com/search?tbm=shop&q=' + fq(); });
    if ($('#pgo')) $('#pgo').addEventListener('click', async () => { const u = $('#plink').value.trim(); if (!/^https?:\/\//i.test(u)) { toast('The link must start with https://', true); return; } const b = $('#pgo'); b.disabled = true; b.textContent = 'Downloading…';
      try { const r = await api('items/' + id + '/photo-url', { method: 'POST', body: { url: u } }); if (r.id && photos.length < 6) photos.unshift(r.id); drawPh(); $('#plink').value = ''; ITEMS = null; toast('Photo added ✓'); } catch (x) { toast(x.message, true); } b.disabled = false; b.textContent = 'Use link'; });
    $('#ph').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { photos.splice(Number(b.dataset.rm), 1); drawPh(); } });
    $('#phf').addEventListener('change', async (e) => { for (const file of [...e.target.files].slice(0, 6 - photos.length)) { try { const data = await studioPhoto(file); if (!data) continue; toast('Uploading photo…'); photos.push((await api('images', { method: 'POST', body: { data } })).id); drawPh(); } catch (x) { toast(x.message, true); } } e.target.value = ''; });
    const prof = () => { const b = Number(f.buy_price.value) || 0, s = Number(f.sell_price.value) || 0, m = Number(f.mrp.value) || 0; const p = r2(s - b); const el = $('#profit');
      el.className = 'profit' + (p < 0 ? ' neg' : ''); el.textContent = s ? `Profit ${rs(p)} per piece${s && b ? ` (${Math.round((p / s) * 100)}%)` : ''}${m && m > s ? ` · ${Math.round((1 - s / m) * 100)}% off MRP` : ''}${m && s > m ? ' · Sell price is more than MRP!' : ''}` : 'Write prices to see profit'; };
    f.addEventListener('input', prof); prof();
    act.scanbc = () => openScanner(async (code) => {
      f.barcode.value = code;
      if (!ITEMS) { try { await items(); } catch (_) {} }
      checkDupBc(code);
      const dup = (ITEMS || []).find((x) => x.barcode && String(x.barcode).trim() === code && (!it.id || x.id !== it.id));
      toast(dup ? `Duplicate barcode: ${dup.name}` : ('Barcode: ' + code), !!dup);
    }, false);
    act.delitem = async () => { if (!(await ask('Delete “' + it.name + '”? It goes to the Recycle bin (Settings). Old bills stay safe and you can restore it.', 'Delete', true))) return; try { await api('items/' + it.id, { method: 'DELETE' }); ITEMS = null; toast('Moved to Recycle bin'); location.hash = '#items'; } catch (x) { toast(x.message, true); } };
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const er = $('#err'); er.hidden = true;
      if (!f.name.value.trim() || f.name.value.trim().length < 2) { er.textContent = 'Write the item name'; er.hidden = false; f.name.focus(); return; }
      if (!(Number(f.sell_price.value) > 0)) { setTab('pricing'); er.textContent = 'Write a valid Sell price'; er.hidden = false; f.sell_price.focus(); return; }
      const b = Object.fromEntries(new FormData(f).entries()); b.active = f.active.checked; b.photos = photos;
      for (const cn of ['is_rental', 'is_secondhand', 'preorder_on', 'serial_track', 'subscribe_on', 'frozen']) b[cn] = f[cn] && f[cn].checked ? 1 : 0;
      b.variants = variants.filter((v) => String(v.name || '').trim()).map((v) => ({ id: v.id || undefined, name: String(v.name).trim(), price: v.price, mrp: v.mrp, buy_price: v.buy_price, stock: v.stock, barcode: v.barcode || undefined }));
      if (!isNew && b.stock === String(it.stock)) delete b.stock;
      const btn = f.querySelector('button.btn.full'); btn.disabled = true;
      try { const r = isNew ? await api('items', { method: 'POST', body: b }) : await api('items/' + it.id, { method: 'PUT', body: b }); ITEMS = null; toast('Saved ✓'); location.hash = isNew ? '#items' : '#item/' + r.id; if (!isNew) route(); }
      catch (x) { er.textContent = x.message; er.hidden = false; btn.disabled = false; }
    });
  }
  // ---------------------------------------------------------------- contact & saved-party helpers (v1.18)
  function cleanContactPhone(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.length > 10) d = d.slice(-10);
    return d;
  }
  async function ensureSavedParty(type, name, phone) {
    const nm = String(name || '').trim().slice(0, 80);
    const ph = cleanContactPhone(phone);
    const validPh = /^[6-9]\d{9}$/.test(ph) ? ph : '';
    const saveName = nm.length >= 2 ? nm : validPh;
    if (!saveName || saveName.length < 2) return { saved: false, existed: false };
    try {
      const r = await api('parties?type=' + type);
      const list = r.parties || [];
      const dup = list.find((p) => (validPh && p.phone === validPh) || (!validPh && nm && p.name && p.name.toLowerCase() === nm.toLowerCase()));
      if (dup) return { saved: false, existed: true, party: dup };
      const res = await api('parties', { method: 'POST', body: { type, name: saveName, phone: validPh } });
      return { saved: true, existed: false, id: res.id };
    } catch (_) { return { saved: false, existed: false }; }
  }
  async function openPartyPicker(type, onPick) {
    const label = type === 'supplier' ? 'Supplier' : 'Customer';
    const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="sheet stack"><div class="vch"><h2 class="m0">Saved ${label}s</h2><button type="button" class="ibx" data-x="1" aria-label="Close">×</button></div>
<input id="ppq" type="search" placeholder="Search ${label.toLowerCase()} name or mobile…" autocomplete="off">
<div id="pplist" class="scroll320"><div class="dksk" aria-hidden="true"><i></i><i></i><i></i></div></div></div>`;
    const close = () => { m.remove(); document.removeEventListener('keydown', kd); };
    const kd = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-x]')) close(); });
    document.addEventListener('keydown', kd); document.body.appendChild(m);
    let list = [];
    const draw = (q) => {
      const w = String(q || '').trim().toLowerCase();
      const L = w ? list.filter((p) => (p.name || '').toLowerCase().includes(w) || (p.phone || '').includes(w)) : list;
      $('#pplist', m).innerHTML = L.length ? `<div class="list">${L.map((p, i) => `<button type="button" class="row pprow" data-pi="${i}"><span class="ni">${ic('users')}</span><div class="t"><b>${esc(p.name || p.phone)}</b><small>${esc(p.phone || 'No mobile')}</small></div>${p.balance > 0 ? `<div class="v"><b class="${type === 'customer' ? 'bad' : 'warn'}">${rs(p.balance)}</b><br><small class="muted">due</small></div>` : ''}</button>`).join('')}</div>` : `<div class="empty sm"><span class="muted">No saved ${label.toLowerCase()}s found.</span></div>`;
      $('#pplist', m).onclick = (e) => { const r = e.target.closest('[data-pi]'); if (!r) return; const p = L[Number(r.dataset.pi)]; if (p) { close(); onPick({ name: p.name || '', phone: p.phone || '' }); } };
    };
    $('#ppq', m).addEventListener('input', (e) => draw(e.target.value));
    try { list = (await api('parties?type=' + type)).parties || []; draw(''); setTimeout(() => { const q = $('#ppq', m); if (q) q.focus(); }, 30); }
    catch (x) { $('#pplist', m).innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  }
  async function pickPhoneContact(type, onPick) {
    const label = type === 'supplier' ? 'Supplier' : 'Customer';
    if (!('contacts' in navigator && 'select' in navigator.contacts)) {
      toast('Phone Contacts works on Android Chrome — opening Saved List');
      openPartyPicker(type, onPick);
      return;
    }
    try {
      const picked = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      if (!picked || !picked.length) return;
      const c = picked[0];
      const name = (Array.isArray(c.name) ? c.name[0] : c.name || '').trim();
      const phone = cleanContactPhone(Array.isArray(c.tel) ? c.tel[0] : c.tel || '');
      onPick({ name, phone });
      const res = await ensureSavedParty(type, name, phone);
      if (res.saved) toast(`${label} saved ✓`);
      else if (res.existed) toast(`${label} loaded ✓`);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast('Could not read Contacts — opening Saved List');
      openPartyPicker(type, onPick);
    }
  }
  // ---------------------------------------------------------------- barcode scanner (camera): strictly single-shot (1 scan = 1 item)
  let scanStop = null;
  async function openScanner(onCode, continuous) {
    const ov = document.createElement('div'); ov.className = 'scan';
    ov.innerHTML = `<video playsinline muted></video><div id="scanbox" hidden></div><div class="frame"></div><div class="sc"><span id="scmsg">Point camera at barcode (1 scan = 1 item)</span><button class="btn sm" id="scx">Close</button></div>`;
    document.body.appendChild(ov);
    let stream = null, timer = null, h5 = null, done = false;
    const close = () => { done = true; clearInterval(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); if (h5) h5.stop().catch(() => {}); ov.remove(); scanStop = null; };
    scanStop = close; $('#scx', ov).onclick = close;
    const hit = (code) => {
      if (done) return;
      const clean = String(code || '').trim();
      if (!clean) return;
      done = true;
      if (navigator.vibrate) navigator.vibrate(60);
      close();
      onCode(clean);
    };
    const formats = ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code', 'itf', 'codabar'];
    try {
      let native = false;
      if ('BarcodeDetector' in window) { try { const ok = await window.BarcodeDetector.getSupportedFormats(); native = formats.some((f) => ok.includes(f)); } catch (_) {} }
      if (native) {
        const det = new window.BarcodeDetector({ formats: formats.filter((f) => true) });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
        const v = $('video', ov); v.srcObject = stream; await v.play();
        timer = setInterval(async () => { if (done || v.readyState < 2) return; try { const r = await det.detect(v); if (r && r[0]) hit(r[0].rawValue); } catch (_) {} }, 220);
      } else {
        $('video', ov).hidden = true; const box = $('#scanbox', ov); box.hidden = false; $('#scmsg', ov).textContent = 'Starting camera…';
        if (!window.__Html5QrcodeLibrary__) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/scan-lib.js'; s.onload = ok; s.onerror = () => no(new Error('Scanner did not load')); document.head.appendChild(s); });
        const L = window.__Html5QrcodeLibrary__; h5 = new L.Html5Qrcode('scanbox', { verbose: false });
        await h5.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 120 } }, (txt) => hit(txt), () => {});
        $('#scmsg', ov).textContent = 'Point camera at barcode (1 scan = 1 item)';
      }
    } catch (e) { $('#scmsg', ov).textContent = (e && e.name === 'NotAllowedError') ? 'Camera permission is off. Allow camera for this site in phone settings.' : 'Camera could not start. You can type the barcode instead.'; }
  }
  // ---------------------------------------------------------------- POS / New bill (v1.18 Vyapar-style)
  const DRAFT = 'billdraft';
  async function vBill(mode) {
    if (mode === 'calc') return vCalcBill();
    frame('bill', 'New Bill', SK, { back: true });
    const list = await items(true);
    let D; try { D = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (_) {} D = D || { lines: [], discount: '', name: '', phone: '', mode: 'cash', paid: '', coins: '' }; if (D.coins === undefined) D.coins = '';
    D.split = D.split || { cash: '', upi: '', due: '' }; D.wallet = D.wallet || ''; D.gift = D.gift || ''; D.emi = D.emi || ''; D.exname = D.exname || ''; D.exvalue = D.exvalue || ''; D.staff_id = D.staff_id || ''; D.training = !!D.training;
    let staffList = []; api('staff').then((r) => { staffList = r.staff || []; const sel = $('#bstaff'); if (sel) sel.innerHTML = '<option value="">Sold by: Owner</option>' + staffList.filter((x) => x.active).map((x) => `<option value="${x.id}"${String(D.staff_id) === String(x.id) ? ' selected' : ''}>Sold by: ${esc(x.name)}</option>`).join(''); }).catch(() => {});
    const varCache = {};
    const getVars = async (pid) => { if (!varCache[pid]) { const r = await api('items/' + pid); varCache[pid] = r.item.variants || []; } return varCache[pid]; };
    const CC = (() => { const s = ME.settings || {}; const i = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
      return { on: s.coins_on !== '0', earnPer100: i(s.coins_earn_per100, 5), value: Number(s.coin_value) > 0 ? Number(s.coin_value) : 0.5, minRedeem: i(s.coins_min_redeem, 20), maxPct: i(s.coins_max_pct, 50) }; })();
    let coinBal = null; // {party_id, balance} for the typed customer, null = not checked yet
    const save = () => localStorage.setItem(DRAFT, JSON.stringify(D));
    frame('bill', 'New Bill', `<div class="vbill stack">
<div class="calctog" role="tablist" aria-label="Bill type"><a class="btn" href="#bill" aria-current="page">Item Bill</a><a class="btn sec" href="#calcbill">Calc Bill</a></div>
<div class="box stack">
  <div class="vch"><b>Customer / Party</b><div class="vcbtns"><button type="button" class="btn sec sm" id="bc-pick">${ic('contact')} Contacts</button><button type="button" class="btn ghost sm" id="bc-saved">${ic('users')} Saved List</button></div></div>
  <div class="g2">
    <label>Customer name<input id="cnm" maxlength="80" value="${esc(D.name)}" placeholder="optional (needed for Due)"></label>
    <label>Mobile number<input id="cph" inputmode="numeric" maxlength="14" value="${esc(D.phone)}" placeholder="10-digit mobile"></label>
  </div>
</div>
<div class="box stack">
  <div class="vch"><b>Bill Items</b><span class="pill b" id="lcnt">0 items</span></div>
  <div class="sbar"><input id="bsearch" type="search" placeholder="Search item…" autocomplete="off" enterkeyhint="go"><button type="button" class="btn sec" data-act="scanpos">${ic('scan')} Scan</button></div>
  <div id="bsgrid" aria-label="Best sellers"></div>
  <div id="lines"></div>
  <div class="vbacts">
    <button type="button" class="btn full" data-act="addprod">${ic('plus')} Add Product</button>
  </div>
  <div class="qchips" id="qchips"></div>
</div>
<div class="box stack">
  <label>Discount ₹<input id="disc" inputmode="decimal" value="${esc(D.discount)}" placeholder="0"></label>
  ${CC.on ? `<div class="coinbox" id="coinbox"><div class="vch"><b>${ic('coin')} Customer coins</b><span class="pill b" id="coinbal">Write customer phone</span></div>
  <div class="inrow"><input id="coins" inputmode="numeric" value="${esc(D.coins)}" placeholder="Use coins (min ${CC.minRedeem})"><button type="button" class="btn sec sm" id="coinmax">Use max</button></div>
  <p class="tiny muted m0" id="coinnote">1 coin = ${rs(CC.value)} · coins can pay up to ${CC.maxPct}% of the bill · customer earns ${CC.earnPer100} coins per ₹100 paid</p></div>` : ''}
  <div class="seg" id="mode"><button type="button" data-m="cash">Cash</button><button type="button" data-m="upi">UPI</button><button type="button" data-m="due">Due (udhaar)</button><button type="button" data-m="split">Split</button></div>
  <label id="paidw" hidden>Paid now ₹ (rest goes to udhaar)<input id="paid" inputmode="decimal" value="${esc(D.paid)}" placeholder="0"></label>
  <div id="splitw" class="g3" hidden><label>Cash ₹<input id="spcash" inputmode="decimal" value="${esc(D.split.cash)}"></label><label>UPI ₹<input id="spupi" inputmode="decimal" value="${esc(D.split.upi)}"></label><label>Due ₹<input id="spdue" inputmode="decimal" value="${esc(D.split.due)}"></label></div>
  <div class="g2"><label>Wallet use ₹<input id="walletin" inputmode="decimal" value="${esc(D.wallet)}" placeholder="0"></label><label>Gift card code<input id="giftin" value="${esc(D.gift)}" placeholder="GIFT-XXXX" style="text-transform:uppercase"></label></div>
  <div class="g2"><label>EMI months (if due)<input id="emiin" inputmode="numeric" value="${esc(D.emi)}" placeholder="0 = no EMI"></label><label>Sold by<select id="bstaff"><option value="">Sold by: Owner</option></select></label></div>
  <details class="moreopts"><summary>More: exchange, signature</summary><div class="stack mt8">
  <div class="g2"><label>Exchange old product<input id="exname" value="${esc(D.exname)}" placeholder="Old phone / item"></label><label>Exchange value ₹<input id="exvalue" inputmode="decimal" value="${esc(D.exvalue)}" placeholder="0"></label></div>
  <label>Customer signature (optional)</label><canvas id="sigpad" width="640" height="200" class="sigpad"></canvas><button type="button" class="btn sec sm" id="sigclear">Clear signature</button>
  </div></details>
  <label class="chk"><input type="checkbox" id="training" ${D.training ? 'checked' : ''}> Training mode (practice bill — stock does not change)</label>
  <div id="breakdown"></div>
  <div class="tot"><span>Total</span><span id="total">₹0</span></div>
  <p id="err" class="err" hidden></p>
  <button class="btn full" id="savebill">Save &amp; Print (F9)</button>
  <div class="btns mt8"><button type="button" class="btn sec" id="holdbill">⏸ Hold bill</button><button type="button" class="btn sec" id="voicebill">🎤 Voice bill</button></div>
  <p class="kbd center m0">PC: F2 add products · F9 save bill</p>
</div></div>`, { back: true, right: '<button class="ib" data-act="clearbill">Clear</button>' });
    const coinCalc = (base) => { // mirrors the server rule (server re-checks on save)
      const bal = coinBal ? coinBal.balance : 0; const want = Math.floor(Number(D.coins) || 0);
      const maxValue = r2(base * CC.maxPct / 100); const maxCoins = Math.min(bal, CC.value > 0 ? Math.floor(maxValue / CC.value) : 0);
      if (!CC.on || !want) return { coins: 0, value: 0, maxCoins, err: '' };
      if (want > bal) return { coins: 0, value: 0, maxCoins, err: `Customer has only ${bal} coins` };
      if (want < CC.minRedeem) return { coins: 0, value: 0, maxCoins, err: `Minimum ${CC.minRedeem} coins to redeem` };
      const value = r2(want * CC.value);
      if (value > maxValue) return { coins: 0, value: 0, maxCoins, err: `Max ${maxCoins} coins (${rs(maxValue)}) on this bill` };
      return { coins: want, value: Math.min(value, base), maxCoins, err: '' };
    };
    const total = () => { const sub = r2(D.lines.reduce((a, l) => a + l.qty * (Number(l.price) || 0), 0)); const disc = r2((Number(D.discount) || 0) + (Number(D.exvalue) || 0));
      const cc = coinCalc(r2(sub - disc)); const wal = Math.max(0, Math.min(Number(D.wallet) || 0, r2(sub - disc - cc.value))); return { sub, disc, coin: cc, wallet: wal, total: r2(sub - disc - cc.value - wal) }; };
    const checkCoins = async () => {
      const el = $('#coinbal'); if (!el) return;
      const ph = String(D.phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
      if (!/^[6-9]\d{9}$/.test(ph)) { coinBal = null; el.textContent = 'Write customer phone'; lines(); return; }
      try { const r = await api('coins/balance?phone=' + ph); coinBal = r; el.textContent = r.party_id ? `${r.balance} coins (${rs(r.balance * CC.value)})` : 'New customer · 0 coins'; }
      catch (_) { coinBal = null; el.textContent = 'Coins not loaded'; }
      lines();
    };
    const lines = () => {
      const qtySum = D.lines.reduce((a, l) => a + l.qty, 0);
      $('#lcnt').textContent = D.lines.length ? `${D.lines.length} item${D.lines.length === 1 ? '' : 's'} (${qtySum})` : '0 items';
      $('#lines').innerHTML = D.lines.length ? D.lines.map((l, i) => `<div class="bl" data-i="${i}"><div class="nm">${esc(l.name)}</div><button type="button" class="x" data-del="${i}" aria-label="Remove">×</button>
<div class="ctl"><button type="button" class="qb" data-qd="-1">−</button><input class="q" data-f="qty" inputmode="numeric" value="${l.qty}" aria-label="Qty"><button type="button" class="qb" data-qd="1">+</button> × ₹<input data-f="price" inputmode="decimal" value="${esc(l.price)}" aria-label="Price"><span class="amt">${rs(l.qty * (Number(l.price) || 0))}</span></div>${l.stock <= 0 ? '<small class="bad span">Out of stock</small>' : l.qty > l.stock ? `<small class="bad span">Only ${l.stock} in stock</small>` : l.stock <= (l.low_stock ?? 3) ? `<small class="warn span">Low stock — only ${l.stock} left</small>` : ''}</div>`).join('') : '<div class="empty sm"><span class="muted">No products added yet. Search, scan, or tap a Best Seller above.</span></div>';
      const t = total(); $('#total').textContent = rs(t.total);
      const bd = $('#breakdown'); if (bd) bd.innerHTML = (t.disc || t.coin.value || t.coin.err || t.wallet) ? `<div class="bdl"><span>Subtotal</span><span>${rs(t.sub)}</span></div>${t.disc ? `<div class="bdl"><span>Discount${Number(D.exvalue) > 0 ? ' + exchange' : ''}</span><span>−${rs(t.disc)}</span></div>` : ''}${t.coin.value ? `<div class="bdl"><span>Coins (${t.coin.coins})</span><span>−${rs(t.coin.value)}</span></div>` : ''}${t.wallet ? `<div class="bdl"><span>Wallet</span><span>−${rs(t.wallet)}</span></div>` : ''}${t.coin.err ? `<p class="err m0">${esc(t.coin.err)}</p>` : ''}` : '';
      const cn = $('#coinnote'); if (cn && coinBal) cn.textContent = `1 coin = ${rs(CC.value)} · max ${t.coin.maxCoins} coins on this bill · earns ${CC.earnPer100} coins per ₹100 paid`;
      [...document.querySelectorAll('#mode button')].forEach((b) => b.classList.toggle('on', b.dataset.m === D.mode)); $('#paidw').hidden = D.mode !== 'due'; const sw = $('#splitw'); if (sw) sw.hidden = D.mode !== 'split'; save();
    };
    const add = (p, v) => { if (!p) return; const vid = v ? v.id : null; const l = D.lines.find((x) => x.id === p.id && (x.variant_id || null) === vid);
      const stk = v ? v.stock : (p.effective_stock != null ? p.effective_stock : p.stock); const low = p.low_stock != null ? p.low_stock : 3;
      if (l) { l.qty++; l.stock = stk; l.low_stock = low; } else D.lines.push({ id: p.id, variant_id: vid, variant_name: v ? v.name : null, name: v ? `${p.name} (${v.name})` : p.name, price: v ? v.price : p.sell_price, qty: 1, stock: stk, low_stock: low, serial_track: !!p.serial_track });
      if (stk <= 0) toast(p.name + ' is out of stock', true); else if (stk <= low) toast(p.name + ': low stock, only ' + stk + ' left'); lines(); };
    const pickVariant = async (p, cb) => {
      const vars = await getVars(p.id);
      if (!vars.length) { cb(null); return; }
      const { el, close } = modalForm('Choose variant — ' + p.name, `<div class="list">${vars.map((v) => `<button type="button" class="row" data-vp="${v.id}"><div class="t"><b>${esc(v.name)}</b><small>${rs(v.price)} · stock ${v.stock}</small></div></button>`).join('')}</div>`);
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-vp]'); if (b) { close(); cb(vars.find((v) => v.id === Number(b.dataset.vp))); } });
    };
    const byCode = (code) => list.find((x) => x.barcode === code || (x.sku && x.sku === code));
    const fillCustomer = ({ name, phone }) => {
      if (name) { D.name = name; $('#cnm').value = name; }
      if (phone) { D.phone = phone; $('#cph').value = phone; }
      save(); checkCoins();
    };
    $('#bc-pick').addEventListener('click', () => pickPhoneContact('customer', fillCustomer));
    $('#bc-saved').addEventListener('click', () => openPartyPicker('customer', fillCustomer));
    const paintBest = (rows, q) => {
      const g = $('#bsgrid'); if (!g) return;
      const shown = (rows || []).filter((x) => !q || matchItem(x, q)).slice(0, 12);
      g.innerHTML = shown.length ? `<div class="bsh">Best Sellers <small>tap to add</small></div><div class="bsgrid">${shown.map((x) => `<button type="button" class="bsi" data-bs="${x.id}">${x.photo ? `<img src="/img/${x.photo}" alt="" loading="lazy" width="72" height="72">` : `<span class="bsph">${ic('box')}</span>`}<span class="bsn">${esc(x.name)}</span><span class="bsp">${rs(x.sell_price)}</span>${x.stock <= 0 ? '<span class="pill r">Out of stock</span>' : x.stock <= (x.low_stock ?? 3) ? `<span class="pill w">${x.stock} left</span>` : ''}</button>`).join('')}</div>` : '';
    };
    let bestRows = [];
    api('best-sellers').then((r) => { bestRows = r.items || []; paintBest(bestRows, ''); }).catch(() => {});
    const bsEl = $('#bsgrid'); if (bsEl) bsEl.addEventListener('click', async (e) => { const b = e.target.closest('[data-bs]'); if (!b) return; const p = list.find((x) => x.id === Number(b.dataset.bs)); if (!p) return; if (p.vcount) pickVariant(p, (v) => add(p, v)); else add(p); });
    const bsearch = $('#bsearch'); if (bsearch) { bsearch.addEventListener('input', () => paintBest(bestRows, bsearch.value.trim())); bsearch.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); openProductPicker(); const q = $('#apq'); if (q) { q.value = bsearch.value; q.dispatchEvent(new Event('input')); } } }); }
    const openProductPicker = () => {
      if ($('.pickm')) return;
      const stage = new Map();
      for (const l of D.lines) stage.set(l.id, { ...l });
      let q = '', cat = '';
      const ov = document.createElement('div'); ov.className = 'modal pickm'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = `<div class="picksheet">
  <div class="pickhd"><h2 class="m0">Add Products to Bill</h2><button type="button" class="ibx" id="apclose" aria-label="Close">×</button></div>
  <div class="picktop">
    <div class="sbar"><input id="apq" type="search" placeholder="Search product, company, model…" autocomplete="off" enterkeyhint="go"><button type="button" class="btn sec sm" id="apscan">${ic('scan')} Scan 1x</button></div>
    <div class="tabs mt8" id="apcats"><button type="button" class="on" data-cat="">All</button>${ME.cats.map((c) => `<button type="button" data-cat="${esc(c.slug)}">${esc(c.icon || '')} ${esc(c.name)}</button>`).join('')}</div>
  </div>
  <div class="pickbody" id="aplist"></div>
  <div class="pickfoot">
    <div class="picksum"><b id="apsum-cnt">0 items</b><small id="apsum-tot">₹0</small></div>
    <button type="button" class="btn green" id="apok">OK → Add to Bill</button>
  </div>
</div>`;
      const close = () => { ov.remove(); document.removeEventListener('keydown', kd); };
      const kd = (e) => { if (e.key === 'Escape' && !scanStop) close(); };
      document.addEventListener('keydown', kd);
      document.body.appendChild(ov);
      const drawSummary = () => {
        let cnt = 0, qty = 0, sub = 0;
        for (const l of stage.values()) { cnt++; qty += l.qty; sub += l.qty * (Number(l.price) || 0); }
        $('#apsum-cnt', ov).textContent = `${cnt} item${cnt === 1 ? '' : 's'}${qty ? ` (${qty} qty)` : ''}`;
        $('#apsum-tot', ov).textContent = rs(sub);
      };
      const drawList = () => {
        let L = list;
        if (cat) L = L.filter((x) => x.category === cat);
        if (q) L = L.filter((x) => matchItem(x, q));
        $('#aplist', ov).innerHTML = L.slice(0, 200).map((x) => {
          const cur = stage.get(x.id);
          return `<div class="prow ${x.stock <= 0 ? 'out' : ''}">
  <div class="t"><b>${esc(x.name)}</b><small>${rs(x.sell_price)} · <span class="${x.stock <= 0 ? 'bad' : ''}">Stock: ${x.stock}</span>${x.company ? ' · ' + esc(x.company) : ''}</small></div>
  <div class="pctl">${cur ? `<div class="pstep"><button type="button" data-pqd="${x.id}" data-d="-1" aria-label="Decrease">−</button><span>${cur.qty}</span><button type="button" data-pqd="${x.id}" data-d="1" aria-label="Increase">+</button></div>` : `<button type="button" class="btn sec sm" data-padd="${x.id}">+ Add</button>`}</div>
</div>`;
        }).join('') || (list.length ? '<div class="empty sm"><span class="muted">No products match your search.</span></div>' : `<div class="empty">No items yet.<br><a class="btn sm mt8" href="#item/new">${ic('plus')} Add item</a></div>`);
        drawSummary();
        return L;
      };
      const stageInc = (p, d) => {
        if (!p) return;
        const cur = stage.get(p.id);
        if (cur) { cur.qty += d; if (cur.qty <= 0) stage.delete(p.id); }
        else if (d > 0) { stage.set(p.id, { id: p.id, name: p.name, price: p.sell_price, qty: d, stock: p.stock }); if (p.stock <= 0) toast(p.name + ' is out of stock', true); }
        drawList();
      };
      drawList();
      $('#apclose', ov).addEventListener('click', close);
      ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
      const apq = $('#apq', ov);
      apq.addEventListener('input', () => { q = apq.value.trim(); drawList(); });
      apq.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const v = apq.value.trim(); if (!v) return;
        const p = byCode(v); const L = drawList();
        if (p) { stageInc(p, 1); toast('Selected ' + p.name); }
        else if (L.length === 1) { stageInc(L[0], 1); toast('Selected ' + L[0].name); }
        else if (/^\d{6,}$/.test(v)) toast('No item with barcode ' + v, true);
        else return;
        apq.value = ''; q = ''; drawList();
      });
      $('#apcats', ov).addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; [...$('#apcats', ov).children].forEach((x) => x.classList.toggle('on', x === b)); drawList(); });
      $('#aplist', ov).addEventListener('click', (e) => {
        const a = e.target.closest('[data-padd]'); if (a) { stageInc(list.find((x) => x.id === Number(a.dataset.padd)), 1); return; }
        const qd = e.target.closest('[data-pqd]'); if (qd) { stageInc(list.find((x) => x.id === Number(qd.dataset.pqd)), Number(qd.dataset.d)); }
      });
      $('#apscan', ov).addEventListener('click', () => openScanner((code) => {
        const p = byCode(code);
        if (p) { stageInc(p, 1); toast('Selected ' + p.name); }
        else toast('No item with barcode ' + code, true);
      }, false));
      $('#apok', ov).addEventListener('click', () => {
        D.lines = [...stage.values()];
        lines();
        close();
      });
      if (matchMedia('(min-width:900px)').matches) setTimeout(() => apq.focus(), 30);
    };
    lines();
    $('#lines').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { D.lines.splice(Number(d.dataset.del), 1); lines(); return; } const qd = e.target.closest('[data-qd]'); if (qd) { const l = D.lines[Number(qd.closest('.bl').dataset.i)]; l.qty = Math.max(1, l.qty + Number(qd.dataset.qd)); lines(); } });
    $('#lines').addEventListener('change', (e) => { const inp = e.target.closest('[data-f]'); if (!inp) return; const l = D.lines[Number(inp.closest('.bl').dataset.i)]; if (inp.dataset.f === 'qty') l.qty = Math.max(1, parseInt(inp.value, 10) || 1); else l.price = inp.value.trim() === '' ? l.price : r2(inp.value); lines(); });
    $('#mode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { D.mode = b.dataset.m; lines(); } });
    for (const [id, k] of [['disc', 'discount'], ['cph', 'phone'], ['cnm', 'name'], ['paid', 'paid']]) $('#' + id).addEventListener('input', (e) => { D[k] = e.target.value; if (k === 'discount') lines(); else save(); });
    $('#cph').addEventListener('change', checkCoins);
    const coinInp = $('#coins'); if (coinInp) coinInp.addEventListener('input', (e) => { D.coins = e.target.value; lines(); });
    const coinMax = $('#coinmax'); if (coinMax) coinMax.addEventListener('click', () => { const t = total(); D.coins = t.coin.maxCoins >= CC.minRedeem ? String(t.coin.maxCoins) : ''; if (coinInp) coinInp.value = D.coins; if (!D.coins) toast(coinBal ? `Need at least ${CC.minRedeem} coins to redeem` : 'Write customer phone first', true); lines(); });
    if (D.phone) checkCoins();
    act.addprod = openProductPicker;
    act.scanpos = () => openScanner((code) => { const p = byCode(code); if (p) { add(p); toast('Added ' + p.name); } else toast('No item with barcode ' + code, true); }, false);
    act.clearbill = async () => { if (D.lines.length && !(await ask('Clear this bill? The items you added will be removed.', 'Clear', true))) return; localStorage.removeItem(DRAFT); route(); };
    const submit = async () => {
      const er = $('#err'); er.hidden = true; if (!D.lines.length) { er.textContent = 'Add at least one item'; er.hidden = false; return; }
      const t0 = total(); if (t0.coin.err) { er.textContent = t0.coin.err; er.hidden = false; return; }
      const btn = $('#savebill'); btn.disabled = true; btn.textContent = 'Saving…';
      const body = { items: D.lines.map((l) => ({ product_id: l.id, qty: l.qty, price: l.price })), discount: D.discount || 0, coins: t0.coin.coins, customer_name: D.name, phone: D.phone, pay_mode: D.mode, paid: D.paid || 0 };
      // one client_ref per bill content: retries and offline sync send the same ref, and the server returns the same bill instead of making a duplicate
      const sig = JSON.stringify(body);
      if (!D.ref || D.refFor !== sig) { D.ref = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : (Date.now().toString(16) + Math.random().toString(16).slice(2, 14)); D.refFor = sig; save(); }
      body.client_ref = D.ref;
      try {
        const r = await api('bills', { method: 'POST', body });
        localStorage.removeItem(DRAFT); ITEMS = null; billDone(r, D);
      } catch (x) {
        if (x.uncertain || x.offline) {
          const q = offq(); q.push(body); try { localStorage.setItem(OFFQ, JSON.stringify(q)); } catch (_) {}
          localStorage.removeItem(DRAFT); ITEMS = null;
          toast('No internet — bill saved on this phone. It will send automatically.');
          location.hash = '#home'; route();
        } else { er.textContent = x.message; er.hidden = false; btn.disabled = false; btn.textContent = 'Save bill (F9)'; }
      }
    };
    $('#savebill').addEventListener('click', submit); act.f9 = submit;
  }
  // calculator billing: type amounts, tap + to add each one, save a real bill (no stock items)
  const CALCDRAFT = 'dk_calc_draft';
  function calcEvalC(expr) { // same safe arithmetic as the server: × first, then +/−
    const s = String(expr || '').replace(/\s+/g, '').replace(/×/g, '*').replace(/x/gi, '*').replace(/−/g, '-');
    if (!s || s.length > 60 || !/^[0-9.+\-*]+$/.test(s)) return null;
    const toks = s.match(/\d+(?:\.\d*)?|\.\d+|[+\-*]/g);
    if (!toks || toks.join('') !== s) return null;
    const nums = [], ops = [];
    for (let i = 0; i < toks.length; i++) {
      if (i % 2 === 0) { if (!/^[0-9.]/.test(toks[i])) return null; const n = Number(toks[i]); if (!Number.isFinite(n)) return null; nums.push(n); }
      else { if (!/^[+\-*]$/.test(toks[i])) return null; ops.push(toks[i]); }
    }
    if (!nums.length || ops.length !== nums.length - 1) return null;
    const n2 = [nums[0]], o2 = [];
    for (let i = 0; i < ops.length; i++) { if (ops[i] === '*') n2[n2.length - 1] = r2(n2[n2.length - 1] * nums[i + 1]); else { o2.push(ops[i]); n2.push(nums[i + 1]); } }
    let v = n2[0]; for (let i = 0; i < o2.length; i++) v = o2[i] === '+' ? r2(v + n2[i + 1]) : r2(v - n2[i + 1]);
    return Number.isFinite(v) ? v : null;
  }
  const calcLabelC = (expr) => { const s = String(expr || '').replace(/\s+/g, '').replace(/\*/g, '×').replace(/x/gi, '×').replace(/-/g, '−'); return /^[0-9.+×−]+$/.test(s) && /[+×−]/.test(s) ? s.replace(/([+×−])/g, ' $1 ') : ''; };
  async function vCalcBill() {
    frame('calcbill', 'Calc Bill', SK, { back: true });
    let D; try { D = JSON.parse(localStorage.getItem(CALCDRAFT) || 'null'); } catch (_) {}
    D = D || { lines: [], expr: '', disc: '', discMode: 'rs', name: '', phone: '', mode: 'cash', paid: '', split: { cash: '', upi: '', due: '' }, note: '' };
    D.split = D.split || { cash: '', upi: '', due: '' }; D.lines = Array.isArray(D.lines) ? D.lines : [];
    const save = () => { try { localStorage.setItem(CALCDRAFT, JSON.stringify(D)); } catch (_) {} };
    const subtotal = () => r2(D.lines.reduce((a, l) => a + (Number(l.amount) || 0), 0));
    const discRs = () => { const v = Number(D.disc) || 0; return D.discMode === 'pct' ? r2(subtotal() * Math.min(100, Math.max(0, v)) / 100) : r2(Math.max(0, v)); };
    const total = () => r2(subtotal() - discRs());
    frame('calcbill', 'Calc Bill', `<div class="vbill stack">
<div class="calctog" role="tablist" aria-label="Bill type"><a class="btn sec" href="#bill">Item Bill</a><a class="btn" href="#calcbill" aria-current="page">Calc Bill</a></div>
<div class="box stack">
  <div class="calcdisp"><div class="cexpr" id="cexpr">0</div><div class="cres" id="cres"></div></div>
  <div class="calckeys" id="calckeys">
    <button type="button" data-k="7">7</button><button type="button" data-k="8">8</button><button type="button" data-k="9">9</button><button type="button" class="op" data-k="back" aria-label="Backspace">⌫</button>
    <button type="button" data-k="4">4</button><button type="button" data-k="5">5</button><button type="button" data-k="6">6</button><button type="button" class="op" data-k="clear">C</button>
    <button type="button" data-k="1">1</button><button type="button" data-k="2">2</button><button type="button" data-k="3">3</button><button type="button" class="op" data-k="*">×</button>
    <button type="button" data-k="0">0</button><button type="button" data-k=".">.</button><button type="button" class="op" data-k="-">−</button><button type="button" class="op" data-k="+">+</button>
    <button type="button" class="op eqkey" data-k="=">=</button><button type="button" class="addkey" data-k="add">＋ Add amount</button>
  </div>
  <p class="tiny muted m0">Type an amount, tap <b>+</b> to add it. You can also type like <b>3×50</b> or <b>200−30</b>.</p>
  <div class="vch"><b>Amounts</b><span class="pill b" id="clcnt">0 amounts</span><button type="button" class="btn ghost sm" data-act="clearcalc">Clear all</button></div>
  <div class="calclines" id="clines"></div>
  <div class="bdl"><span>Subtotal</span><span id="csub">₹0</span></div>
</div>
<div class="box stack">
  <div class="vch"><b>Discount</b><div class="seg seg2" id="discmode" style="min-width:150px"><button type="button" data-dm="rs">₹</button><button type="button" data-dm="pct">%</button></div></div>
  <label>Discount <span id="discunit">₹</span><input id="cdisc" inputmode="decimal" value="${esc(D.disc)}" placeholder="0"></label>
  <div id="cbreak"></div>
  <div class="g2">
    <label>Customer name<input id="cnm" maxlength="80" value="${esc(D.name)}" placeholder="optional (needed for Due)"></label>
    <label>Mobile number<input id="cph" inputmode="numeric" maxlength="14" value="${esc(D.phone)}" placeholder="10-digit mobile"></label>
  </div>
  <button type="button" class="btn ghost sm" id="bc-saved">${ic('users')} Saved customers</button>
  <div class="seg" id="mode"><button type="button" data-m="cash">Cash</button><button type="button" data-m="upi">UPI</button><button type="button" data-m="due">Due (udhaar)</button><button type="button" data-m="split">Split</button></div>
  <label id="paidw" hidden>Paid now ₹ (rest goes to udhaar)<input id="paid" inputmode="decimal" value="${esc(D.paid)}" placeholder="0"></label>
  <div id="splitw" class="g3" hidden><label>Cash ₹<input id="spcash" inputmode="decimal" value="${esc(D.split.cash)}"></label><label>UPI ₹<input id="spupi" inputmode="decimal" value="${esc(D.split.upi)}"></label><label>Due ₹<input id="spdue" inputmode="decimal" value="${esc(D.split.due)}"></label></div>
  <label>Note (optional)<input id="cnote" maxlength="200" value="${esc(D.note)}" placeholder="e.g. home delivery"></label>
  <div class="tot"><span>Total</span><span id="ctotal">₹0</span></div>
  <p id="err" class="err" hidden></p>
  <button class="btn full" id="savebill">Save bill</button>
  <p class="tiny muted m0">Calculator bills save like normal bills — History, reports and baki all include them. Stock does not change.</p>
</div></div>`, { back: true });
    const err = (t) => { const e = $('#err'); e.textContent = t || ''; e.hidden = !t; };
    const draw = () => {
      const v = calcEvalC(D.expr);
      $('#cexpr').textContent = D.expr ? D.expr.replace(/\*/g, '×').replace(/-/g, '−') : '0';
      $('#cres').textContent = D.expr && /[+\-*]/.test(D.expr) ? (v === null ? '' : '= ' + rs(v)) : '';
      $('#clcnt').textContent = `${D.lines.length} amount${D.lines.length === 1 ? '' : 's'}`;
      $('#clines').innerHTML = D.lines.length ? D.lines.map((l, i) => `<div class="cline"><span class="cl-n">${esc(l.label || ('Amount ' + rs(l.amount)))}</span><span class="cl-a">${rs(l.amount)}</span><button type="button" class="x" data-cdel="${i}" aria-label="Remove amount">×</button></div>`).join('') : '<div class="empty sm"><span class="muted">No amounts yet. Type an amount above and tap +.</span></div>';
      $('#csub').textContent = rs(subtotal());
      const d = discRs();
      $('#cbreak').innerHTML = d ? `<div class="bdl"><span>Discount${D.discMode === 'pct' ? ' (' + (Number(D.disc) || 0) + '%)' : ''}</span><span>−${rs(d)}</span></div>` : '';
      $('#ctotal').textContent = rs(total());
      [...document.querySelectorAll('#mode button')].forEach((b) => b.classList.toggle('on', b.dataset.m === D.mode));
      [...document.querySelectorAll('#discmode button')].forEach((b) => b.classList.toggle('on', b.dataset.dm === D.discMode));
      $('#discunit').textContent = D.discMode === 'pct' ? '%' : '₹';
      $('#paidw').hidden = D.mode !== 'due'; $('#splitw').hidden = D.mode !== 'split';
      save();
    };
    const commit = () => {
      if (!D.expr) return true;
      const v = calcEvalC(D.expr);
      if (v === null) { err('Finish the amount first (example: 120 or 3×50)'); return false; }
      if (!(v > 0)) { err('Amount must be more than ₹0'); return false; }
      D.lines.push({ amount: r2(v), label: calcLabelC(D.expr) });
      D.expr = ''; err(''); draw(); return true;
    };
    const key = (k) => {
      err('');
      if (k === 'add' || k === '+') { commit(); return; }
      if (k === '=') { const v = calcEvalC(D.expr); if (v === null) { err('Finish the amount first'); return; } D.expr = String(v); draw(); return; }
      if (k === 'clear') { D.expr = ''; draw(); return; }
      if (k === 'back') { D.expr = D.expr.slice(0, -1); draw(); return; }
      if (k === '*' || k === '-') {
        if (!D.expr) { if (k === '-') D.expr = '-'; draw(); return; }
        D.expr = /[+\-*]$/.test(D.expr) ? D.expr.slice(0, -1) + k : D.expr + k; draw(); return;
      }
      if (k === '.') { const part = D.expr.split(/[+\-*]/).pop(); if (part.includes('.')) return; D.expr += part ? '.' : '0.'; draw(); return; }
      if (/^\d$/.test(k)) { if (D.expr.length >= 24) return; D.expr += k; draw(); }
    };
    $('#calckeys').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) key(b.dataset.k); });
    $('#clines').addEventListener('click', (e) => { const d = e.target.closest('[data-cdel]'); if (d) { D.lines.splice(Number(d.dataset.cdel), 1); draw(); } });
    $('#mode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { D.mode = b.dataset.m; draw(); } });
    $('#discmode').addEventListener('click', (e) => { const b = e.target.closest('[data-dm]'); if (b) { D.discMode = b.dataset.dm; draw(); } });
    for (const [id, k] of [['cdisc', 'disc'], ['cph', 'phone'], ['cnm', 'name'], ['paid', 'paid'], ['cnote', 'note']]) $('#' + id).addEventListener('input', (e) => { D[k] = e.target.value; draw(); });
    for (const [id, k] of [['spcash', 'cash'], ['spupi', 'upi'], ['spdue', 'due']]) $('#' + id).addEventListener('input', (e) => { D.split[k] = e.target.value; save(); });
    $('#bc-saved').addEventListener('click', () => openPartyPicker('customer', ({ name, phone }) => { if (name) { D.name = name; $('#cnm').value = name; } if (phone) { D.phone = phone; $('#cph').value = phone; } draw(); }));
    act.clearcalc = async () => { if ((D.lines.length || D.expr) && !(await ask('Clear this calculator bill? The amounts you added will be removed.', 'Clear', true))) return; localStorage.removeItem(CALCDRAFT); route(); };
    const submit = async () => {
      err('');
      if (!commit()) return;
      if (!D.lines.length) { err('Add at least one amount'); return; }
      const tot = total();
      if (discRs() > subtotal()) { err('Discount cannot be more than the bill'); return; }
      if (D.mode === 'due' && !D.name.trim() && !D.phone.trim()) { err('For Due (udhaar), write customer name or phone'); return; }
      if (D.mode === 'split') {
        const s = r2((Number(D.split.cash) || 0) + (Number(D.split.upi) || 0) + (Number(D.split.due) || 0));
        if (s !== tot) { err(`Split must add up to ${rs(tot)} (now ${rs(s)})`); return; }
        if ((Number(D.split.due) || 0) > 0 && !D.name.trim() && !D.phone.trim()) { err('For Due (udhaar), write customer name or phone'); return; }
      }
      const btn = $('#savebill'); btn.disabled = true; btn.textContent = 'Saving…';
      const body = { calc_lines: D.lines.map((l) => ({ amount: l.amount, label: l.label || '' })), discount: discRs(), customer_name: D.name, phone: D.phone, pay_mode: D.mode === 'split' ? 'cash' : D.mode, paid: D.paid || 0, note: D.note || '' };
      if (D.mode === 'split') body.split = { cash: Number(D.split.cash) || 0, upi: Number(D.split.upi) || 0, due: Number(D.split.due) || 0 };
      const sig = JSON.stringify(body);
      if (!D.ref || D.refFor !== sig) { D.ref = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : (Date.now().toString(16) + Math.random().toString(16).slice(2, 14)); D.refFor = sig; save(); }
      body.client_ref = D.ref;
      try {
        const r = await api('bills', { method: 'POST', body });
        const done = { lines: D.lines.map((l) => ({ name: l.label || ('Amount ' + rs(l.amount)), qty: 1, price: l.amount })), phone: D.phone };
        localStorage.removeItem(CALCDRAFT); ITEMS = null; billDone(r, done);
      } catch (x) {
        if (x.uncertain || x.offline) {
          const q = offq(); q.push(body); try { localStorage.setItem(OFFQ, JSON.stringify(q)); } catch (_) {}
          localStorage.removeItem(CALCDRAFT); ITEMS = null;
          toast('No internet — bill saved on this phone. It will send automatically.');
          location.hash = '#home'; route();
        } else { err(x.message); btn.disabled = false; btn.textContent = 'Save bill'; }
      }
    };
    $('#savebill').addEventListener('click', submit); act.f9 = submit;
    draw();
  }
  function billText(r, D) {
    return `${ME.shop.name}\nBill No: ${r.no}\n${D.lines.map((l) => `${l.name} x ${l.qty} = ${rs(l.qty * l.price)}`).join('\n')}\n${r.discount ? 'Discount: ' + rs(r.discount) + '\n' : ''}${r.coin_value ? `Coins used (${r.coins_used}): -${rs(r.coin_value)}\n` : ''}Total: ${rs(r.total)}${r.due ? '\nDue: ' + rs(r.due) : ''}${r.coins_earned ? `\nYou earned ${r.coins_earned} coins` : ''}\nBill: ${r.url}${r.upi_link ? '\nPay ' + rs(r.upi_amount) + ' by UPI: ' + r.upi_link : ''}\nThank you!`;
  }
  async function collectPay(billId, mount) {
    mount.innerHTML = '<p class="muted">Starting payment…</p>';
    try {
      const x = await api('pay/collect', { method: 'POST', body: { bill_id: billId } });
      if (x.redirect_url) { mount.innerHTML = `<p><b>Pay ${rs(x.amount_pay)}</b></p><a class="btn full" href="${esc(x.redirect_url)}">📱 Pay with UPI Apps / Card</a><p class="tiny muted center" data-cwait>⏳ Waiting for payment…</p>`; }
      else mount.innerHTML = `<p><b>Customer pays ${rs(x.amount_pay)}</b> <span class="tiny muted">(exact amount — confirms by itself)</span></p><div id="cqr" class="qr center" role="img" aria-label="UPI QR code"></div><a class="btn full" href="${esc(x.upi_link)}">📱 Pay with UPI Apps</a><p class="tiny muted center" data-cwait>⏳ Waiting for payment… this screen updates by itself.</p>`;
      if (x.upi_link) qrLib().then((qr) => { const Q = qr(0, 'M'); Q.addData(x.upi_link); Q.make(); const n = Q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) if (Q.isDark(y, xx)) d += `M${xx + 4} ${y + 4}h1v1h-1z`; const el = document.getElementById('cqr'); if (el) el.innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111827"/></svg>`; }).catch(() => {});
      const poll = async () => {
        try {
          const s = await api('pay/attempt?id=' + x.attempt_id);
          if (s.paid) { mount.innerHTML = '<h3 class="m04">✅ Payment Successful</h3><p>Bill marked paid. You can print now.</p>'; toast('Payment Successful ✓'); ME = await api('me'); return; }
          if (s.status === 'expired' || s.status === 'failed' || s.status === 'cancelled') { mount.innerHTML = '<p class="note r">Payment link expired.</p><button class="btn sec" data-cretry>Try again</button>'; const rb = mount.querySelector('[data-cretry]'); if (rb) rb.addEventListener('click', () => collectPay(billId, mount)); return; }
        } catch (e) {}
        if (document.body.contains(mount)) setTimeout(poll, 3000);
      };
      poll();
    } catch (x) { mount.innerHTML = `<p class="err">${esc(x.message)}</p><p class="tiny muted">Turn on auto payments in Store settings → Payment Gateway, or take payment the old UPI way.</p>`; }
  }
  function billDone(r, D) {
    const ph = String(D.phone || '').replace(/\D/g, '').slice(-10); const txt = billText(r, D);
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="sheet"><h2 class="m04">Bill #${r.no} saved ✓</h2><p class="muted m012">Total ${rs(r.total)}${r.due ? ` · Due ${rs(r.due)}` : ''}${r.coins_used ? ` · ${r.coins_used} coins used` : ''}${r.coins_earned ? ` · 🪙 +${r.coins_earned} coins earned` : ''}</p>
${r.upi_link ? `<div class="doneqr"><div id="doneqr" class="qr" role="img" aria-label="UPI QR code"></div><small class="muted">Customer can scan &amp; pay ${rs(r.upi_amount)} by UPI</small></div>` : ''}
<div id="collectMount"></div>
<div class="stack">${r.due > 0 || r.upi_link ? '<button class="btn green" data-act="collectpay">📱 Collect UPI payment (auto)</button>' : ''}<a class="btn" href="${esc(r.url)}#print58" target="_blank" rel="noopener">${ic('print')} Print (58mm thermal)</a><a class="btn sec" href="${esc(r.url)}#printa4" target="_blank" rel="noopener">${ic('print')} Print A4 / Save PDF</a>
<a class="btn green" href="https://wa.me/${ph.length === 10 ? '91' + ph : ''}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">${ic('wa')} Send on WhatsApp</a>${navigator.share ? '<button class="btn ghost" data-act="sharebill"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/></svg> Share</button>' : ''}
<button class="btn ghost" data-act="newbill">＋ New bill</button></div></div>`;
    document.body.appendChild(m);
    if (r.upi_link) qrLib().then((qr) => { const Q = qr(0, 'M'); Q.addData(r.upi_link); Q.make(); const n = Q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; const el = document.getElementById('doneqr'); if (el) el.innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111827"/></svg>`; }).catch(() => { const el = document.getElementById('doneqr'); if (el) el.innerHTML = '<p class="tiny muted">QR did not load — use the UPI link in the WhatsApp bill.</p>'; });
    act.sharebill = () => navigator.share({ title: 'Bill ' + r.no, text: txt, url: r.url }).catch(() => {});
    act.collectpay = () => collectPay(r.id, document.getElementById('collectMount'));
    act.newbill = () => { m.remove(); route(); };
  }
  async function vBillView(id) {
    frame('bills', 'Bill', SK, { back: true });
    const r = await api('bills/' + id); const b = r.bill;
    frame('bills', 'Bill #' + b.no, `<div class="box"><p><b>${rs(b.total)}</b> · ${b.pay_mode.toUpperCase()} · ${fdt(b.created_at)} ${b.status === 'void' ? '<span class="pill r">Cancelled</span>' : ''}</p>${b.customer_name || b.phone ? `<p>${esc(b.customer_name)} ${esc(b.phone)}</p>` : ''}
<table class="t">${r.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty} × ${rs(i.price)}</td><td class="n">${rs(i.qty * i.price)}</td></tr>`).join('')}${b.discount ? `<tr><td>Discount</td><td></td><td class="n">−${rs(b.discount)}</td></tr>` : ''}${b.coin_value ? `<tr><td>Coins used (${b.coins_used || 0})</td><td></td><td class="n">−${rs(b.coin_value)}</td></tr>` : ''}${b.due ? `<tr><td>Due</td><td></td><td class="n">${rs(b.due)}</td></tr>` : ''}${b.coins_earned ? `<tr><td colspan="3">🪙 Customer earned ${b.coins_earned} coins</td></tr>` : ''}</table></div>
<div class="btns"><a class="btn" href="${esc(r.url)}#print58" target="_blank" rel="noopener">${ic('print')} 58mm</a><a class="btn sec" href="${esc(r.url)}#printa4" target="_blank" rel="noopener">A4 / PDF</a><a class="btn green" href="https://wa.me/${b.phone ? '91' + b.phone : ''}?text=${encodeURIComponent(ME.shop.name + ' Bill #' + b.no + ': ' + rs(b.total) + '\n' + r.url + (r.upi_link ? '\nPay ' + rs(r.upi_amount) + ' by UPI: ' + r.upi_link : ''))}" target="_blank" rel="noopener">${ic('wa')} WhatsApp</a></div>
${b.due > 0 && b.status === 'ok' ? '<div id="collectMount" class="mt10"><button class="btn green full" data-act="collectpay">📱 Collect UPI payment (auto)</button></div>' : ''}
${b.deleted_at ? '<p class="note r">This bill is in the Recycle bin.</p><p><button class="btn full" data-act="restorebill">Restore this bill</button></p>' : `<div class="btns mt10">${b.status === 'ok' ? '<button class="btn danger" data-act="voidbill">Cancel bill (stock comes back)</button>' : ''}<button class="btn ghost danger-t" data-act="delbill">${ic('trash')} Delete</button></div>`}`, { back: true });
    act.collectpay = () => collectPay(b.id, document.getElementById('collectMount'));
    act.delbill = async () => { if (!(await ask('Delete bill #' + b.no + '? It goes to the Recycle bin (Settings).' + (b.status === 'ok' ? ' Stock comes back and its due is removed.' : '') + ' You can restore it.', 'Delete', true))) return; try { await api('bills/' + b.id, { method: 'DELETE' }); toast('Bill moved to Recycle bin'); location.hash = '#bills'; } catch (x) { toast(x.message, true); } };
    act.restorebill = async () => { try { await api('bills/' + b.id + '/restore', { method: 'POST', body: {} }); toast('Bill restored'); route(); } catch (x) { toast(x.message, true); } };
    act.voidbill = async () => { if (!(await ask('Cancel bill #' + b.no + '? Stock will come back and due will be removed.', 'Cancel bill', true))) return; try { await api('bills/' + b.id + '/void', { method: 'POST', body: {} }); toast('Bill cancelled'); route(); } catch (x) { toast(x.message, true); } };
  }
  async function vBills() {
    let day = d8(Date.now());
    const draw = () => { const d0 = day; if (sget('bills:' + d0) === undefined) $('#bl').innerHTML = SK; return swr('bills:' + d0, 'bills?day=' + d0, (r) => { const tot = r.bills.filter((b) => b.status === 'ok').reduce((a, b) => a + b.total, 0);
      $('#bl').innerHTML = `<p class="muted">${r.bills.length} bills · total ${rs(tot)}</p>` + (r.bills.length ? `<div class="list">${r.bills.map((b) => `<a class="row" href="#billview/${b.id}"><div class="t"><b>Bill #${b.no} ${b.customer_name ? '· ' + esc(b.customer_name) : ''}</b><small>${fdt(b.created_at)} · ${b.pay_mode.toUpperCase()}</small></div><div class="v"><b>${rs(b.total)}</b>${b.status === 'void' ? '<br><span class="pill r">Cancelled</span>' : b.due ? `<br><span class="pill w">Due ${rs(b.due)}</span>` : ''}</div></a>`).join('')}</div>` : emptyBox(ic('receipt'), 'No bills on this day.')); }, () => day === d0).catch((x) => { if (!x || !x.stale) toast(x.message, true); }); };
    frame('bills', 'Sale bills', `<div class="sbar"><input type="date" id="bd" value="${day}"><a class="btn" href="#bill">＋ New bill</a></div><div id="bl">${SK}</div>`, { back: true });
    $('#bd').addEventListener('change', (e) => { day = e.target.value; draw(); }); draw();
  }
  // ---------------------------------------------------------------- purchase / stock in
  async function vPurchase(pid) {
    frame('purchase', 'Purchase / Stock in', SK, { back: true });
    const list = await items(true); const rec = (await api('purchases')).rows; let sel = pid ? list.find((x) => x.id === Number(pid)) : null;
    frame('purchase', 'Purchase / Stock in', `<form id="pf" class="stack box" autocomplete="off"><label>Item<div class="inrow"><input id="psq" list="pdl" placeholder="Search item or scan" value="${sel ? esc(sel.name) : ''}"><button type="button" class="btn sec sm" data-act="scanpur" aria-label="Scan">${ic('scan')} Scan 1x</button></div></label>
<datalist id="pdl">${list.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist><p id="pinfo" class="tiny muted m0"></p>
<div class="g2"><label>Quantity bought<input name="qty" inputmode="numeric" required placeholder="0"></label><label>Buy price ₹ (each)<input name="buy_price" inputmode="decimal" placeholder="0"></label></div>
<div class="vch mt6"><span class="tiny muted"><b>Supplier (optional)</b></span><div class="vcbtns"><button type="button" class="btn sec sm" id="pur-contacts">${ic('contact')} Contacts</button><button type="button" class="btn ghost sm" id="pur-saved">${ic('users')} Saved List</button></div></div>
<div class="g2"><label>Supplier name<input name="supplier_name" maxlength="80" placeholder="Supplier name"></label><label>Supplier phone<input name="supplier_phone" inputmode="numeric" maxlength="14" placeholder="10-digit mobile"></label></div>
<label>Amount not paid yet ₹ (goes to supplier due)<input name="unpaid" inputmode="decimal" placeholder="0"></label><label>Note<input name="note" maxlength="120" placeholder="optional"></label>
<p id="err" class="err" hidden></p><button class="btn full">Save stock in</button></form>
<h2 class="h">Recent purchases</h2>${rec.length ? `<div class="list">${rec.map((m) => `<div class="row"><div class="t"><b>${esc(m.name)}</b><small>${fdt(m.at)}${m.supplier ? ' · ' + esc(m.supplier) : ''}${m.note ? ' · ' + esc(m.note) : ''}</small></div><div class="v"><b class="ok">+${m.delta}</b>${m.buy_price ? `<br><small>${rs(m.buy_price)} each</small>` : ''}</div></div>`).join('')}</div>` : '<p class="muted">No purchases yet.</p>'}`, { back: true });
    const f = $('#pf'); const info = () => { $('#pinfo').textContent = sel ? `In stock: ${sel.stock} · last buy price ${rs(sel.buy_price)}` : ''; if (sel && !f.buy_price.value) f.buy_price.value = sel.buy_price || ''; };
    info();
    const fillSup = ({ name, phone }) => { if (name) f.supplier_name.value = name; if (phone) f.supplier_phone.value = phone; };
    $('#pur-contacts').addEventListener('click', () => pickPhoneContact('supplier', fillSup));
    $('#pur-saved').addEventListener('click', () => openPartyPicker('supplier', fillSup));
    $('#psq').addEventListener('change', (e) => { sel = list.find((x) => x.name === e.target.value) || list.find((x) => x.barcode === e.target.value.trim()) || null; info(); });
    act.scanpur = () => openScanner((code) => { sel = list.find((x) => x.barcode === code || x.sku === code) || null; if (sel) { $('#psq').value = sel.name; info(); toast('Selected ' + sel.name); } else toast('No item with barcode ' + code, true); }, false);
    f.addEventListener('submit', async (e) => { e.preventDefault(); const er = $('#err'); er.hidden = true; if (!sel) { er.textContent = 'Choose an item from the list'; er.hidden = false; return; }
      try { const r = await api('stock-in', { method: 'POST', body: { ...Object.fromEntries(new FormData(f).entries()), product_id: sel.id } }); ITEMS = null; toast(`Saved. ${sel.name}: ${r.stock} in stock`); route(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  }
  // ---------------------------------------------------------------- dues list + reminders (v1.8)
  async function vDues() {
    const paint = (r) => {
    const rows = r.customers.map((c) => `<div class="row due"><span class="ni">🙂</span><div class="t"><a href="#party/${c.id}"><b>${esc(c.name || c.phone || 'Customer')}</b></a><small>${c.phone ? esc(c.phone) : 'no phone saved'}</small></div><div class="v"><b class="bad">${rs(c.balance)}</b>${c.phone ? `<a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/91${esc(c.phone)}?text=${encodeURIComponent(c.remind_text)}">${ic('wa')} Remind</a>` : ''}</div></div>`).join('');
    frame('dues', 'Dues', `<div class="kc r"><small>Total to collect from ${r.count} customer${r.count === 1 ? '' : 's'}</small><b>${rs(r.total)}</b></div>
${r.count ? `<div class="list">${rows}</div><p class="tiny muted">Remind opens WhatsApp with the message ready. Nothing is sent until you tap Send there.</p>` : emptyBox('🙂', 'No dues right now. Everyone has paid up.')}`, { back: true }); };
    if (sget('dues') === undefined) frame('dues', 'Dues', SK, { back: true });
    await swr('dues', 'dues', paint);
  }
  // ---------------------------------------------------------------- parties (udhaar)
  async function vParties(type) {
    type = type === 'supplier' ? 'supplier' : 'customer';
    const paint = (r) => { const tot = r.parties.reduce((a, p) => a + Math.max(0, p.balance), 0);
    frame('parties', 'Parties', `<div class="tabs"><a href="#parties" class="${type === 'customer' ? 'on' : ''}">Customers</a><a href="#parties/supplier" class="${type === 'supplier' ? 'on' : ''}">Suppliers</a></div>
${type === 'customer' ? '<a class="btn sec full" href="#dues">Dues list and WhatsApp reminders</a>' : ''}
<details class="box"><summary><b>＋ Add ${type}</b></summary><form id="apf" class="stack mt10"><input name="name" placeholder="Name" required maxlength="80"><input name="phone" placeholder="Phone (optional)" inputmode="numeric" maxlength="14"><input name="opening" placeholder="Old due ₹ (optional)" inputmode="decimal"><button class="btn">Save</button></form></details>
${r.parties.length ? `<div class="list">${r.parties.map((p) => `<a class="row" href="#party/${p.id}"><span class="ni">${type === 'customer' ? '🙂' : '🏭'}</span><div class="t"><b>${esc(p.name || p.phone)}</b><small>${esc(p.phone || '')}${type === 'customer' && p.coins ? ` · 🪙 ${p.coins} coins` : ''}</small></div><div class="v"><b class="${p.balance > 0 ? (type === 'customer' ? 'bad' : 'warn') : 'ok'}">${rs(p.balance)}</b><br><small class="muted">${p.balance > 0 ? (type === 'customer' ? 'to collect' : 'to pay') : 'settled'}</small></div></a>`).join('')}</div>`
      : emptyBox(type === 'customer' ? '🙂' : '🏭', type === 'customer' ? 'No customers yet. They are added when you make a bill with a name or phone.' : 'No suppliers yet. Add one when you do Purchase / Stock in.')}`);
    $('#apf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('parties', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target).entries()), type } }); toast('Saved'); route(); } catch (x) { toast(x.message, true); } });
    };
    if (sget('parties:' + type) === undefined) frame('parties', 'Parties', SK);
    await swr('parties:' + type, 'parties?type=' + type, paint);
  }
  async function vParty(id) {
    frame('parties', 'Party', SK, { back: true });
    const r = await api('parties/' + id); const p = r.party; const cust = p.type === 'customer';
    const KIND = { bill: 'Bill (due)', payment: 'Payment received', purchase: 'Purchase (unpaid)', paid: 'Paid to supplier', opening: 'Old balance' };
    const remind = cust && p.phone && r.balance > 0 ? `<a class="btn green" target="_blank" rel="noopener" href="https://wa.me/91${esc(p.phone)}?text=${encodeURIComponent(`Namaskar${p.name ? ' ' + p.name : ''}, ${ME.shop.name} e apnar baki ${rs(r.balance)}. Please pay when you can. Thank you!`)}">${ic('wa')} Send reminder</a>` : '';
    const CKIND = { earn: 'Coins earned', redeem: 'Coins used on bill', refund: 'Coins returned (bill cancelled)', clawback: 'Coins taken back (bill cancelled)' };
    const coinCard = cust ? `<div class="kc"><small>🪙 Coin balance</small><b>${r.coins || 0} coins</b><small class="muted">Worth ${rs((r.coins || 0) * (Number(ME.settings.coin_value) > 0 ? Number(ME.settings.coin_value) : 0.5))} · use on next bill</small></div>
${(r.coin_ledger || []).length ? `<h2 class="h">Coin history</h2><div class="list">${r.coin_ledger.map((l) => `<div class="row"><div class="t"><b>${CKIND[l.kind] || l.kind}</b><small>${fdt(l.at)} ${l.note ? '· ' + esc(l.note) : ''}</small></div><div class="v"><b class="${l.delta > 0 ? 'ok' : 'bad'}">${l.delta > 0 ? '+' : '−'}${Math.abs(l.delta)}</b></div></div>`).join('')}</div>` : ''}` : '';
    frame('parties', p.name || p.phone, `<div class="kc ${r.balance > 0 ? 'r' : 'g'}"><small>${cust ? 'Customer owes you' : 'You owe supplier'}</small><b>${rs(r.balance)}</b></div>${coinCard}${p.phone ? `<p><a href="tel:${esc(p.phone)}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg> ${esc(p.phone)}</a></p>` : ''}
${r.balance > 0 ? `<form id="payf" class="box stack"><b>${cust ? 'Receive payment' : 'Pay supplier'}</b><div class="inrow"><input name="amount" inputmode="decimal" placeholder="Amount ₹" required><button class="btn">Save</button></div><input name="note" placeholder="Note (optional)" maxlength="100"></form>` : ''}<div class="btns">${remind}</div>
<h2 class="h">History</h2>${r.ledger.length ? `<div class="list">${r.ledger.map((l) => `<div class="row"><div class="t"><b>${KIND[l.kind] || l.kind}</b><small>${fdt(l.at)} ${l.note ? '· ' + esc(l.note) : ''}</small></div><div class="v"><b class="${l.amount > 0 ? 'bad' : 'ok'}">${l.amount > 0 ? '+' : '−'}${rs(Math.abs(l.amount))}</b></div></div>`).join('')}</div>` : '<p class="muted">No entries yet.</p>'}`, { back: true });
    const f = $('#payf'); if (f) f.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('parties/' + p.id + '/pay', { method: 'POST', body: Object.fromEntries(new FormData(f).entries()) }); toast('Saved. Balance ' + rs(x.balance) + (x.coins_earned ? ` · +${x.coins_earned} coins earned` : '')); route(); } catch (x) { toast(x.message, true); } });
    // v2 party extras: profile, credit score, history, settle, advance, wallet, gift coins, EMI, statement
    const pg = app.querySelector('.pg'); const px = document.createElement('div'); px.innerHTML = '<p class="muted">Loading customer tools…</p>'; pg.appendChild(px);
    (async () => {
      const g0 = GEN;
      const [credit, hist, emis, wallets] = await Promise.all([
        api('parties/' + p.id + '/credit').catch(() => null),
        api('parties/' + p.id + '/history').catch(() => null),
        api('emi').catch(() => ({ plans: [] })),
        api('wallets').catch(() => ({ wallets: [] })),
      ]);
      if (g0 !== GEN) return;
      const myEmis = (emis.plans || []).filter((e) => e.party_id === p.id || (p.phone && e.party_phone === p.phone));
      const myWallet = (wallets.wallets || []).find((w) => p.phone && w.phone === p.phone);
      const payLink = p.phone && ME.settings.upi_id ? `upi://pay?pa=${encodeURIComponent(ME.settings.upi_id)}&pn=${encodeURIComponent(ME.settings.upi_name || ME.shop.name)}&am=${Math.max(0, r.balance)}&cu=INR&tn=${encodeURIComponent('Baki payment ' + ME.shop.name)}` : '';
      const waReceipt = p.phone ? `https://wa.me/91${esc(p.phone)}?text=${encodeURIComponent(`Namaskar${p.name ? ' ' + p.name : ''}, your baki balance at ${ME.shop.name} is ${rs(r.balance)}. ${payLink ? 'Pay here: ' + payLink : 'Please pay at the shop when you can.'} Thank you!`)}` : '';
      px.innerHTML = `
${credit ? `<div class="cards"><div class="kc"><small>Credit score</small><b>${credit.score ?? '—'}</b><small class="muted">${esc(credit.label || '')}</small></div><div class="kc"><small>All-business baki</small><b>${rs(r.balance + (credit.cross_business || []).reduce((a, x) => a + (x.balance || 0), 0))}</b><small class="muted">${(credit.cross_business || []).length ? (credit.cross_business || []).map((x) => esc(x.shop) + ': ' + rs(x.balance)).join(' · ') : 'This business only'}</small></div><div class="kc"><small>Wallet</small><b>${rs(myWallet ? myWallet.balance : 0)}</b><small class="muted">Store wallet balance</small></div><div class="kc"><small>Advance</small><b>${rs(p.advance_balance || 0)}</b><small class="muted">Advance booking money</small></div></div>` : ''}
<details class="box"><summary><b>Edit party details</b></summary><form id="pef" class="stack mt10">
<div class="g2"><label>Name<input name="name" value="${esc(p.name || '')}" maxlength="80"></label><label>Phone<input name="phone" value="${esc(p.phone || '')}" inputmode="numeric" maxlength="14"></label></div>
<div class="g2"><label>Baki limit ₹<input name="baki_limit" inputmode="decimal" value="${esc(p.baki_limit || '')}"></label><label>Baki due date<input name="baki_due_date" type="date" value="${esc(p.baki_due_date || '')}"></label></div>
<div class="g2"><label>Guarantor name<input name="guarantor_name" value="${esc(p.guarantor_name || '')}" maxlength="80"></label><label>Guarantor phone<input name="guarantor_phone" value="${esc(p.guarantor_phone || '')}" inputmode="numeric"></label></div>
<div class="g2"><label>Group<input name="group_name" value="${esc(p.group_name || '')}" maxlength="40" placeholder="VIP, village, wholesale"></label><label>Credit days<input name="credit_days" inputmode="numeric" value="${esc(p.credit_days || '')}"></label></div>
<div class="g2"><label>Birthday<input name="birthday" type="date" value="${esc(p.birthday || '')}"></label><label>Anniversary<input name="anniversary" type="date" value="${esc(p.anniversary || '')}"></label></div>
<div class="g2"><label>Rating (0-5)<input name="rating" inputmode="numeric" value="${esc(p.rating || '')}"></label><label>Size preference<input name="size_pref" value="${esc(p.size_pref || '')}" maxlength="20"></label></div>
<label>Address<textarea name="address" rows="2" maxlength="300">${esc(p.address || '')}</textarea></label>
<div class="g2"><label>GSTIN<input name="gstin" value="${esc(p.gstin || '')}" maxlength="20" style="text-transform:uppercase"></label><label>Credit plan<input name="credit_plan" value="${esc(p.credit_plan || '')}" maxlength="40" placeholder="Weekly / monthly"></label></div>
<label>Link (map / social)<input name="link" value="${esc(p.link || '')}" maxlength="300"></label>
<label>Notes<textarea name="notes" rows="2" maxlength="300">${esc(p.notes || '')}</textarea></label>
<label class="chk"><input type="checkbox" name="blocked" ${p.blocked ? 'checked' : ''}> Block this party (no new bills/orders)</label>
<p class="err" hidden></p><button class="btn full">Save party details</button></form></details>
<div class="btns">${waReceipt ? `<a class="btn sec" target="_blank" rel="noopener" href="${waReceipt}">${ic('wa')} WhatsApp receipt</a>` : ''}<button type="button" class="btn sec" id="pstmt">Print statement</button><button type="button" class="btn sec" id="psettle">Settlement discount</button></div>
<div class="g2"><form id="padv" class="box stack"><b>Advance money</b><div class="inrow"><input name="amount" inputmode="decimal" placeholder="Amount ₹" required><button class="btn sec">Add</button></div></form>
<form id="pwallet" class="box stack"><b>Wallet top-up</b><div class="inrow"><input name="amount" inputmode="decimal" placeholder="Amount ₹" required><button class="btn sec">Top up</button></div></form></div>
<form id="pgift" class="box stack"><b>Gift Bcoin</b><div class="inrow"><input name="coins" inputmode="numeric" placeholder="Coins" required><button class="btn sec">Gift</button></div></form>
${myEmis.length ? `<h2 class="h">EMI plans</h2><div class="list">${myEmis.map((e) => `<div class="row"><div class="t"><b>${rs(e.total)} · ${e.months} months</b><small>Paid ${rs(e.paid)} · next ${e.next_due_at ? fd(e.next_due_at) : ''} · ${esc(e.status)}</small></div><a class="btn sm sec" href="#emi">Open</a></div>`).join('')}</div>` : ''}
${hist ? `<h2 class="h">Customer history</h2><div class="cards"><div class="kc"><small>Total spent</small><b>${rs((hist.bills || []).reduce((a, x) => a + (x.total || 0), 0) + (hist.orders || []).reduce((a, x) => a + (x.total || 0), 0))}</b></div><div class="kc"><small>Orders</small><b>${(hist.orders || []).length}</b></div><div class="kc"><small>Bills</small><b>${(hist.bills || []).length}</b></div><div class="kc"><small>Balance</small><b>${rs(hist.balance || 0)}</b></div></div>${(hist.favourites || []).length ? `<p class="note">Favourite items: ${hist.favourites.map((x) => esc(x.name) + ' × ' + x.qty).join(' · ')}</p>` : ''}${(hist.bills || []).length ? `<div class="list">${hist.bills.slice(0, 10).map((x) => `<a class="row" href="#bill/${x.id}"><div class="t"><b>Bill #${x.no}</b><small>${fdt(x.created_at)} · ${esc(x.pay_mode || '')}</small></div><div class="v"><b>${rs(x.total)}</b></div></a>`).join('')}</div>` : ''}${(hist.orders || []).length ? `<div class="list">${hist.orders.slice(0, 10).map((x) => `<a class="row" href="#orders"><div class="t"><b>Order ${esc(x.no)}</b><small>${fdt(x.created_at)} · ${esc(x.status)}</small></div><div class="v"><b>${rs(x.total)}</b></div></a>`).join('')}</div>` : ''}` : ''}`;
      $('#pef').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); b.blocked = e.target.blocked.checked ? 1 : 0; if (await submitForm(e.target, () => api('parties/' + p.id, { method: 'PUT', body: b }))) { toast('Party saved ✓'); route(); } });
      $('#padv').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('parties/' + p.id + '/advance', { method: 'POST', body: formBody(e.target) }); toast('Advance saved ✓'); route(); } catch (x) { toast(x.message, true); } });
      $('#pwallet').addEventListener('submit', async (e) => { e.preventDefault(); if (!p.phone) { toast('Add a phone number first', true); return; } try { await api('wallets/topup', { method: 'POST', body: { phone: p.phone, name: p.name, amount: formBody(e.target).amount } }); toast('Wallet topped up ✓'); route(); } catch (x) { toast(x.message, true); } });
      $('#pgift').addEventListener('submit', async (e) => { e.preventDefault(); if (!p.phone) { toast('Add a phone number first', true); return; } try { await api('coins/gift', { method: 'POST', body: { phone: p.phone, name: p.name, coins: formBody(e.target).coins } }); toast('Bcoin gifted ✓'); route(); } catch (x) { toast(x.message, true); } });
      $('#pstmt').addEventListener('click', () => printHtml('Baki statement', `<p>Customer: <b>${esc(p.name || p.phone || '')}</b> ${p.phone ? '· ' + esc(p.phone) : ''}</p><p>Balance due: <b>${rs(r.balance)}</b></p><table><tr><th>Date</th><th>Entry</th><th class="n">Amount</th></tr>${r.ledger.map((l) => `<tr><td>${fd(l.at)}</td><td>${esc(KIND[l.kind] || l.kind)}${l.note ? ' · ' + esc(l.note) : ''}</td><td class="n">${l.amount > 0 ? '+' : '−'}${rs(Math.abs(l.amount))}</td></tr>`).join('')}</table>${payLink ? `<p>Pay by UPI: ${esc(payLink)}</p>` : ''}`));
      $('#psettle').addEventListener('click', () => {
        const { el, close } = modalForm('Settlement discount', `<form id="sf2" class="stack"><p class="muted m0">Offer a discount if the customer clears the full baki now. Balance: <b>${rs(r.balance)}</b></p><label>Discount %<input name="off_pct" inputmode="decimal" value="5"></label><div id="sout"></div><p class="err" hidden></p><div class="btns"><button type="button" class="btn sec" id="scalc">Calculate</button><button class="btn">Confirm settlement</button></div></form>`);
        const calc = async () => { const off = el.querySelector('[name=off_pct]').value; const x = await api('parties/' + p.id + '/settle', { method: 'POST', body: { off_pct: off } }); el.querySelector('#sout').innerHTML = `<p class="note g">Customer pays <b>${rs(x.pay_now)}</b> · you forgive <b>${rs(x.forgiven)}</b></p>`; return x; };
        el.querySelector('#scalc').addEventListener('click', () => calc().catch((x) => toast(x.message, true)));
        el.querySelector('#sf2').addEventListener('submit', async (e) => { e.preventDefault(); if (!(await ask('Confirm settlement? This closes the baki.', 'Settle', true))) return; if (await submitForm(e.target, (b) => api('parties/' + p.id + '/settle', { method: 'POST', body: { off_pct: b.off_pct, confirm: true } }))) { close(); toast('Baki settled ✓'); route(); } });
      });
    })().catch((x) => { px.innerHTML = `<p class="err">${esc(x.message)}</p>`; });
  }
  // ---------------------------------------------------------------- online orders
  const OST = { placed: ['New', 'b'], confirmed: ['Confirmed', 'w'], shipped: ['Shipped', 'w'], delivered: ['Delivered', 'g'], cancelled: ['Cancelled', 'r'] };
  const PST = { awaiting: ['Waiting for UPI payment', ''], pending: ['UPI paid? Check UTR', 'w'], paid: ['Paid', 'g'], rejected: ['Payment not found', 'r'], cod: ['Cash on Delivery', 'b'] };
  async function vOrders(st) {
    st = st || 'new'; frame('orders', 'Online orders', SK);
    const [r, boysR] = await Promise.all([api('orders?status=' + st), api('boys').catch(() => ({ boys: [] }))]);
    const boys = boysR.boys || [];
    const tabs = [['new', 'New'], ['confirmed', 'Confirmed'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['all', 'All']];
    const fakeHint = (o) => { const hints = []; if (!o.address || String(o.address).length < 10) hints.push('Short address'); if (!/^\d{6}$/.test(String(o.pin || ''))) hints.push('PIN looks wrong'); if (o.pay_method === 'cod' && o.total > 5000) hints.push('Big COD order — call to confirm'); return hints; };
    const card = (o) => { const hints = fakeHint(o); const mapUrl = o.address_lat && o.address_lng ? `https://maps.google.com/?q=${o.address_lat},${o.address_lng}` : `https://maps.google.com/?q=${encodeURIComponent([o.address, o.city, o.pin].filter(Boolean).join(', '))}`;
      return `<div class="box ord${o.status === 'placed' ? ' isnew' : ''}" data-id="${o.id}"><div class="hd"><b>${esc(o.no)}</b>${o.status === 'placed' ? '<span class="pill newp">NEW</span>' : `<span class="pill ${OST[o.status][1]}">${OST[o.status][0]}</span>`}${o.urgent ? '<span class="pill r">Urgent</span>' : ''}${o.vip ? '<span class="pill w">VIP</span>' : ''}${o.pickup ? '<span class="pill b">Pickup</span>' : ''}${o.group_code ? '<span class="pill b">Group</span>' : ''}</div>
<div class="tiny muted">${fdt(o.created_at)}${o.delivery_date ? ' · delivery ' + esc(o.delivery_date) : ''}${o.slot_label || o.slot ? ' · 🕐 ' + esc((o.slot_date ? o.slot_date + ' ' : '') + (o.slot_label || o.slot)) : ''}</div><div class="its">${o.items.map((i) => `${esc(i.name)} × ${i.qty}`).join(', ')}</div>
<div><b>${rs(o.total)}</b> · <span class="pill ${PST[o.pay_status][1]}">${PST[o.pay_status][0]}</span>${o.utr ? ` UTR <b>${esc(o.utr)}</b>` : ''}${o.discount ? ` · <span class="pill b">Coupon ${esc(o.coupon_code || '')} −${rs(o.discount)}</span>` : ''}${o.coin_value ? ` · Bcoin −${rs(o.coin_value)}` : ''}${o.wallet_used ? ` · Wallet −${rs(o.wallet_used)}` : ''}</div>
<div class="tiny mt6">${esc(o.name)} · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a><br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.state)} - ${esc(o.pin)}${o.landmark ? '<br>Landmark: ' + esc(o.landmark) : ''}${o.instruction ? '<br>Note: ' + esc(o.instruction) : ''}${o.gift_message ? '<br>Gift: ' + esc(o.gift_message) + (o.gift_hide_sender ? ' (sender hidden)' : '') : ''}</div>
${o.courier ? `<div class="tiny">🚚 ${esc(o.courier)} ${esc(o.tracking_no || '')}${o.delivery_otp ? ' · Delivery OTP <b>' + esc(o.delivery_otp) + '</b>' : ''}</div>` : ''}
${o.pickup_token ? `<div class="tiny">Pickup token: <b>${esc(o.pickup_token)}</b></div>` : ''}
${o.negotiation_status === 'offered' && o.negotiated_price ? `<p class="note">Customer offered <b>${rs(o.negotiated_price)}</b> for this order.</p>` : ''}
${o.return_reason ? `<p class="note">Return asked: ${esc(o.return_reason)}</p>` : ''}
${hints.length ? `<p class="note r">Check: ${hints.map(esc).join(' · ')}</p>` : ''}
${o.photo_id ? `<div class="mt6"><img src="/img/${Number(o.photo_id)}" alt="Order photo" style="max-width:180px;border-radius:10px"></div>` : ''}
<div class="btns mt8">${o.status === 'placed' && o.pay_method === 'upi' && o.pay_status === 'pending' ? '<button class="btn sm green" data-oa="approve">✓ Payment received</button><button class="btn sm danger" data-oa="reject">Not received</button>' : ''}
${o.status === 'placed' && (o.pay_method === 'cod' || o.pay_status === 'paid') ? '<button class="btn sm" data-oa="confirm">✓ Confirm order</button>' : ''}${o.status === 'confirmed' && !o.pickup ? `<button class="btn sm" data-oa="ship">${ic('truck')} Mark shipped</button>` : ''}
${o.pickup && (o.status === 'confirmed' || o.status === 'placed') ? '<button class="btn sm" data-oa="pickup-ready">Pickup ready</button>' : ''}
${o.status === 'shipped' || o.status === 'confirmed' ? '<button class="btn sm sec" data-oa="deliver">Delivered</button><button class="btn sm sec" data-oa="deliver-otp">Deliver with OTP</button>' : ''}
${o.negotiation_status === 'offered' ? '<button class="btn sm green" data-oa="negotiate-accept">Accept price</button><button class="btn sm ghost" data-oa="negotiate-reject">Reject price</button>' : ''}
${o.return_reason ? '<button class="btn sm sec" data-oa="return-approve">Approve return</button>' : ''}
${o.status !== 'cancelled' && o.status !== 'delivered' ? '<button class="btn sm ghost" data-oa="edit">Edit</button><button class="btn sm ghost" data-oa="cancel">Cancel</button>' : ''}
<button class="btn sm ghost" data-oa="packing">Packing</button><button class="btn sm ghost" data-oa="slip">Print slip</button>
<a class="btn sm ghost" target="_blank" rel="noopener" href="${mapUrl}">Map</a>
<a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/91${esc(o.phone)}?text=${encodeURIComponent(`${ME.shop.name}: your order ${o.no} is ${OST[o.status][0]}. Track: ${location.origin}/o/${o.token}`)}">💬</a></div>
${boys.length && o.status !== 'cancelled' && o.status !== 'delivered' ? `<label class="tiny">Delivery boy<select data-boy="${o.id}"><option value="">Not assigned</option>${boys.filter((b) => b.active).map((b) => `<option value="${b.id}"${o.boy_id === b.id ? ' selected' : ''}>${esc(b.name)} · ${esc(b.phone)}</option>`).join('')}</select></label>` : ''}</div>`; };
    frame('orders', 'Online orders', `<div class="tabs">${tabs.map(([k, t]) => `<a href="#orders/${k}" class="${k === st ? 'on' : ''}">${t}</a>`).join('')}</div>
<div class="btns mt6"><button type="button" class="btn sm sec" id="packlist">Packing list</button><button type="button" class="btn sm sec" id="routelist">Delivery route</button><a class="btn sm sec" href="#delivery">Delivery & queue</a></div>
${r.orders.length ? r.orders.map(card).join('') : emptyBox(ic('cart'), st === 'new' ? 'No new orders. Share your store link to get orders.' : 'No orders here.', `<a class="btn sec" href="#store">${ic('globe')} Online store</a>`)}`);
    const byId = (id) => r.orders.find((o) => o.id === Number(id));
    $('#packlist').addEventListener('click', async () => { try { const x = await api('orders/packing-list'); printHtml('Packing list', x.orders.length ? x.orders.map((o) => `<h2>${esc(o.no)} — ${esc(o.name)} (${esc(o.phone)})</h2><table><tr><th>Item</th><th class="n">Qty</th><th>Packed ✓</th></tr>${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td>☐</td></tr>`).join('')}</table>`).join('') : '<p>No orders to pack.</p>'); } catch (x) { toast(x.message, true); } });
    $('#routelist').addEventListener('click', async () => { try { const x = await api('orders/delivery-route'); printHtml('Delivery route', x.route.length ? `<table><tr><th>Order</th><th>Customer</th><th>Address</th><th class="n">Amount</th><th>Map</th></tr>${x.route.map((o) => `<tr><td>${esc(o.no)}${o.urgent ? ' (urgent)' : ''}${o.slot_label ? `<br><small>🕐 ${esc(o.slot_date || '')} ${esc(o.slot_label)}</small>` : ''}</td><td>${esc(o.name)}<br>${esc(o.phone)}</td><td>${esc(o.address)}, ${esc(o.pin)}${o.landmark ? '<br>' + esc(o.landmark) : ''}</td><td class="n">${o.pay_method === 'cod' ? rs(o.total) : 'Paid'}</td><td><a href="https://maps.google.com/?q=${encodeURIComponent(o.address + ', ' + o.pin)}">Open</a></td></tr>`).join('')}</table>` : '<p>No deliveries waiting.</p>'); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-boy]').forEach((sel) => sel.addEventListener('change', async () => { try { await api('orders/' + sel.dataset.boy, { method: 'POST', body: { action: 'assign-boy', boy_id: sel.value } }); toast('Delivery boy assigned ✓'); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-oa]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.closest('[data-id]').dataset.id; const a = b.dataset.oa; const o = byId(id); const body = { action: a };
      if (a === 'slip') { printHtml('Order slip ' + o.no, `<p><b>${esc(o.no)}</b> · ${fdt(o.created_at)}</p><p>${esc(o.name)} · ${esc(o.phone)}<br>${esc(o.address)}, ${esc(o.city)} - ${esc(o.pin)}</p><table><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr>${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${rs(i.qty * i.price)}</td></tr>`).join('')}</table><p>Total: <b>${rs(o.total)}</b> · ${esc(o.pay_method.toUpperCase())}</p>`); return; }
      if (a === 'packing') {
        const { el, close } = modalForm('Packing — ' + o.no, `<form id="pkf" class="stack">${o.items.map((i) => `<label class="chk"><input type="checkbox" required> ${esc(i.name)} × ${i.qty}</label>`).join('')}<label>Packing photo<input type="file" id="pkphoto" accept="image/*"></label><label class="chk"><input type="checkbox" name="address_verified" ${o.address_verified ? 'checked' : ''}> Address verified (called customer)</label><label>Delivery charge ₹<input name="ship_fee" inputmode="decimal" value="${esc(o.ship_fee || '')}"></label><label>COD charge ₹<input name="cod_fee" inputmode="decimal" value="${esc(o.cod_fee || '')}"></label><p class="err" hidden></p><button class="btn full">Save packing</button></form>`);
        el.querySelector('#pkf').addEventListener('submit', async (e) => { e.preventDefault(); let photoId = o.packing_photo || null; const f = el.querySelector('#pkphoto').files[0]; if (f) { try { photoId = await uploadPhoto(f); } catch (x) { toast(x.message, true); return; } }
          const bd = formBody(e.target); if (await submitForm(e.target, () => api('orders/' + id, { method: 'POST', body: { action: 'edit', items: o.items.map((i) => ({ product_id: i.product_id, variant_id: i.variant_id || undefined, qty: i.qty })), ship_fee: bd.ship_fee, cod_fee: bd.cod_fee, packing_photo: photoId || undefined, address_verified: e.target.address_verified.checked } }))) { close(); toast('Packing saved ✓'); route(); } });
        return;
      }
      if (a === 'edit') {
        const { el, close } = modalForm('Edit order ' + o.no, `<form id="edf" class="stack">${o.items.map((i, ix) => `<label>${esc(i.name)}<input name="q${ix}" inputmode="numeric" value="${i.qty}"></label>`).join('')}<label>Delivery charge ₹<input name="ship_fee" inputmode="decimal" value="${esc(o.ship_fee || '')}"></label><label>COD charge ₹<input name="cod_fee" inputmode="decimal" value="${esc(o.cod_fee || '')}"></label><p class="err" hidden></p><button class="btn full">Save order</button></form>`);
        el.querySelector('#edf').addEventListener('submit', async (e) => { e.preventDefault(); const bd = formBody(e.target); const items = o.items.map((i, ix) => ({ product_id: i.product_id, variant_id: i.variant_id || undefined, qty: Number(bd['q' + ix]) || 0 })).filter((i) => i.qty > 0); if (await submitForm(e.target, () => api('orders/' + id, { method: 'POST', body: { action: 'edit', items, ship_fee: bd.ship_fee, cod_fee: bd.cod_fee } }))) { close(); toast('Order updated ✓'); route(); } });
        return;
      }
      if (a === 'return-approve') { if (!(await ask('Approve this return? Stock and refund will be handled.', 'Approve return', true))) return; try { await api('orders/' + id + '/return-approve', { method: 'POST', body: {} }); toast('Return approved ✓'); route(); } catch (x) { toast(x.message, true); } return; }
      if (a === 'ship') {
        const { el, close } = modalForm('Ship order ' + o.no, `<form id="shf2" class="stack"><label>Courier name<input name="courier" required placeholder="India Post, DTDC, Delhivery, Own delivery"></label><label>Tracking number<input name="tracking_no"></label>${boys.length ? `<label>Delivery boy<select name="boy_id"><option value="">None</option>${boys.filter((x) => x.active).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>` : ''}<p class="err" hidden></p><button class="btn full">Mark shipped</button></form>`);
        el.querySelector('#shf2').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (bd) => api('orders/' + id, { method: 'POST', body: { action: 'ship', courier: bd.courier, tracking_no: bd.tracking_no, boy_id: bd.boy_id || undefined } }))) { close(); toast('Shipped ✓ Delivery OTP sent to customer'); route(); } });
        return;
      }
      if (a === 'deliver-otp') { const otp = prompt('Ask the customer for the 4-digit delivery OTP'); if (!otp) return; body.otp = otp; }
      if (a === 'cancel') { const reason = prompt('Cancel reason (customer will see it)'); if (reason === null) return; body.reason = reason; if (!(await ask('Cancel this order? If stock was taken it comes back.', 'Cancel order', true))) return; }
      try { const x = await api('orders/' + id, { method: 'POST', body }); toast(x.pickup_token ? 'Pickup token: ' + x.pickup_token : x.delivery_otp ? 'Delivery OTP: ' + x.delivery_otp : 'Done'); route(); } catch (x) { toast(x.message, true); }
    }));
  }
  // ---------------------------------------------------------------- reports
  async function vReports(rg) {
    rg = rg || 'today';
    const hideP = ME.settings.profit_hide === '1' && sessionStorage.getItem('dkShowProfit') !== '1';
    const pv = (v) => hideP ? '•••' : rs(v);
    const paint = (r) => { const R = r.report;
    const k = (cls, l, v) => `<div class="kc ${cls}"><small>${l}</small><b>${v}</b></div>`;
    frame('reports', 'Reports', `<div class="tabs">${[['today', 'Today'], ['yesterday', 'Yesterday'], ['month', 'This month'], ['all', 'All time'], ['custom', 'Custom']].map(([x, t]) => `<a href="#reports/${x}" class="${x === rg ? 'on' : ''}">${t}</a>`).join('')}</div>
${rg === 'custom' ? `<form id="crg" class="box stack"><div class="g2"><label>From<input name="from" type="date" required></label><label>To<input name="to" type="date" required></label></div><button class="btn sec">Show report</button></form>` : ''}
<div class="btns mt10"><a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(r.text || '')}">${ic('wa')} Share summary</a><button type="button" class="btn sm sec" id="repPrint">Print weekly report</button><button type="button" class="btn sm sec" id="repPhoto">Daily report photo</button>${ME.settings.profit_hide === '1' ? `<button type="button" class="btn sm ghost" id="repProfit">${hideP ? 'Show profit' : 'Hide profit'}</button>` : ''}</div>
<div class="cards">${k('g', 'Total sale', rs(R.sales))}${k('g', 'Gross profit (sell − buy)', pv(R.profit))}${k('r', 'Expenses', rs(R.expenses || 0))}${k('g', 'Net profit', pv(R.net_profit ?? R.profit))}
${k('', 'Shop bills (' + R.counter.bills + ')', rs(R.counter.sales))}${k('', 'Online orders (' + R.online.orders + ')', rs(R.online.sales))}${k('', 'Cash received', rs(R.counter.cash))}${k('', 'UPI received', rs(R.counter.upi))}${k('r', 'Given on due', rs(R.counter.due))}${k('r', 'Total to collect now', rs(r.dues.collect))}</div>
<h2 class="h">Top items</h2>${R.top.length ? `<table class="t"><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr>${R.top.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${t.qty}</td><td class="n">${rs(t.amount)}</td></tr>`).join('')}</table>` : '<p class="muted">No sales in this time.</p>'}
<h2 class="h">Stock value</h2><div class="cards">${k('', 'Items', r.stock.items)}${k('', 'Pieces in stock', r.stock.pieces)}${k('', 'Value at buy price', pv(r.stock.buy_value))}${k('', 'Value at sell price', rs(r.stock.sell_value))}</div>
<h2 class="h">Low stock (${r.low.length}) <a class="r" href="#purchase">Stock in</a></h2>${r.low.length ? `<div class="list">${r.low.map((x) => `<a class="row" href="#item/${x.id}"><div class="t"><b>${esc(x.name)}</b><small>alert at ${x.low_stock}</small></div><div class="v"><span class="pill ${x.stock <= 0 ? 'r' : 'w'}">${x.stock <= 0 ? 'Out of stock' : x.stock + ' left'}</span></div></a>`).join('')}</div>` : '<p class="muted">All good 👍</p>'}
<h2 class="h">Dead stock <a class="r" href="#deadstock">See all</a></h2><div id="dsbox"><p class="muted">Checking…</p></div><div id="repX"><p class="muted">Loading more reports…</p></div>`, { back: true });
    const cf = $('#crg'); if (cf) cf.addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(cf); try { paint(await api(`reports?range=custom&from=${b.from}&to=${b.to}`)); } catch (x) { toast(x.message, true); } });
    const rp = $('#repProfit'); if (rp) rp.addEventListener('click', () => { if (hideP) sessionStorage.setItem('dkShowProfit', '1'); else sessionStorage.removeItem('dkShowProfit'); route(); });
    const g0 = GEN;
    const loadX = async () => {
      const [ch, pp, pk, cmp, tax, health, cf2, dem, tc, cat, trend, pred, fest, shelf, war, crowd, mood, sw] = await Promise.allSettled([
        api('reports/charts?days=7'), api('reports/product-profit?range=month'), api('reports/peak?range=month'), api('reports/compare?days=7'), api('reports/tax?range=month'), api('reports/health'), api('reports/cashflow'), api('reports/demand'), api('reports/top-customers?range=month'), api('reports/category-stock'), api('reports/trend'), api('reports/prediction'), api('reports/festival-plan'), api('reports/smart-shelf'), api('reports/price-war'), api('reports/crowd'), api('reports/mood-offer'), api('reports/staff-work?range=month')]);
      const el = $('#repX'); if (g0 !== GEN || !el) return;
      const V = (x) => x.status === 'fulfilled' ? x.value : null;
      const bars = (daily, key) => { const mx = Math.max(1, ...daily.map((d) => Number(d[key]) || 0)); return `<div class="bars">${daily.map((d) => `<div class="barw"><div class="bar" style="height:${Math.max(4, Math.round((Number(d[key]) || 0) / mx * 100))}%"></div><span>${esc(String(d.day).slice(5))}</span><small>${rs(d[key])}</small></div>`).join('')}</div>`; };
      const tbl = (heads, rows) => `<table class="t"><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>${rows}</table>`;
      let h = '';
      const c1 = V(ch); if (c1) h += `<h2 class="h">Last 7 days — sales</h2>${bars(c1.daily, 'sales')}<h2 class="h">Last 7 days — profit</h2>${bars(c1.daily, 'profit')}`;
      const c4 = V(cmp); if (c4) h += `<h2 class="h">Sale compare (last ${c4.days} days vs before)</h2><div class="cards">${k('', 'Sales now', rs(c4.current.sales))}${k('', 'Sales before', rs(c4.previous.sales))}${k(c4.change.sales_pct >= 0 ? 'g' : 'r', 'Sales change', c4.change.sales_pct + '%')}${k(c4.change.profit_pct >= 0 ? 'g' : 'r', 'Profit change', c4.change.profit_pct + '%')}</div>`;
      const c2 = V(pp); if (c2) { const tot = c2.items.reduce((a, x) => ({ sales: a.sales + x.sales, profit: a.profit + (x.profit || 0) }), { sales: 0, profit: 0 });
        h += `<h2 class="h">Product profit (this month)</h2>${c2.items.length ? tbl(['Item', 'Qty', 'Sales', 'Profit', 'Margin'], c2.items.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${x.qty}</td><td class="n">${rs(x.sales)}</td><td class="n">${x.cost_set ? pv(x.profit) : '<span class="muted">cost not set</span>'}</td><td class="n">${x.cost_set ? x.margin_pct + '%' : '—'}</td></tr>`).join('') + `<tr><td><b>Total</b></td><td></td><td class="n"><b>${rs(tot.sales)}</b></td><td class="n"><b>${pv(tot.profit)}</b></td><td></td></tr>`) + `<p class="tiny muted">“Cost not set” = buy price missing; set it in Items → item → Buy price for exact profit.</p><p><button type="button" class="btn sm sec" id="ppCsv">Download profit CSV</button></p>` : '<p class="muted">No sales yet.</p>'}`; }
      const c3 = V(pk); if (c3) { const mx = Math.max(1, ...c3.hours.map((x) => x.bills)); h += `<h2 class="h">Peak time</h2><p class="note">Busiest hour: <b>${c3.peak_hour}:00</b> (${c3.peak_bills} bills). Keep extra hands ready then.</p><div class="bars sm">${c3.hours.map((x) => `<div class="barw"><div class="bar" style="height:${Math.max(4, Math.round(x.bills / mx * 100))}%"></div><span>${x.hour}</span></div>`).join('')}</div>`; }
      const c5 = V(tax); if (c5) h += `<h2 class="h">Tax report (GST, this month)</h2><div class="cards">${k('', 'GST bills', c5.bills)}${k('', 'Taxable', rs(c5.taxable))}${k('', 'CGST', rs(c5.cgst))}${k('', 'SGST', rs(c5.sgst))}${k('', 'Total tax', rs(c5.tax))}${k('', 'GSTIN', esc(c5.gstin || '—'))}</div>`;
      const c6 = V(health); if (c6) h += `<h2 class="h">Shop health score</h2><div class="cards">${k(c6.score >= 70 ? 'g' : 'w', esc(c6.label), c6.score + ' / 100')}${k('', 'Week sales', rs(c6.week_sales))}${k(c6.trend_pct >= 0 ? 'g' : 'r', 'Sales trend', c6.trend_pct + '%')}</div>${(c6.notes || []).length ? `<p class="note">${c6.notes.map(esc).join(' · ')}</p>` : ''}`;
      const c7 = V(cf2); if (c7) h += `<h2 class="h">Cash-flow forecast (next 30 days)</h2><div class="cards">${k('', 'Average daily sale', rs(c7.avg_day))}${k('', 'Expected sales', rs(c7.next30_sales))}${k('', 'Dues expected', rs(c7.dues_expected))}${k('r', 'Expenses', rs(c7.expenses))}${k('g', 'Expected net', pv(c7.net))}</div>`;
      const c8 = V(dem); if (c8 && c8.areas.length) h += `<h2 class="h">Demand by area (PIN)</h2>${tbl(['Area (PIN start)', 'Orders', 'Amount'], c8.areas.map((x) => `<tr><td>${esc(x.area || '—')}</td><td class="n">${x.orders}</td><td class="n">${rs(x.amount)}</td></tr>`).join(''))}`;
      const c9 = V(tc); if (c9 && c9.customers.length) h += `<h2 class="h">Top customers (this month)</h2>${tbl(['Customer', 'Bills', 'Spent'], c9.customers.map((x) => `<tr><td>${esc(x.name || x.phone || '')}</td><td class="n">${x.bills}</td><td class="n">${rs(x.spent)}</td></tr>`).join(''))}`;
      const c10 = V(cat); if (c10 && c10.categories.length) h += `<h2 class="h">Category stock</h2>${tbl(['Category', 'Items', 'Pieces', 'Value'], c10.categories.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${x.items}</td><td class="n">${x.pieces}</td><td class="n">${pv(x.value)}</td></tr>`).join(''))}`;
      const c11 = V(trend); if (c11 && c11.items.length) h += `<h2 class="h">Trend products</h2>${tbl(['Item', 'Last 7 days', 'Before', 'Trend'], c11.items.slice(0, 12).map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${x.recent}</td><td class="n">${x.before}</td><td>${x.trend === 'rising' ? '📈 Rising' : x.trend === 'falling' ? '📉 Falling' : '➡ Steady'}</td></tr>`).join(''))}`;
      const c12 = V(pred); if (c12) h += `<h2 class="h">Sales prediction</h2><p class="note">${esc(c12.advice || '')}</p><div class="cards">${k('', 'Average daily sale', rs(c12.avg_day))}${k('', 'Next day guess', rs(c12.prediction && c12.prediction.next_price ? c12.prediction.next_price : 0))}</div>`;
      const c13 = V(fest); if (c13 && c13.plan.length) h += `<h2 class="h">Festival stock plan</h2><p class="tiny muted">${esc(c13.note)}</p>${tbl(['Item', 'Sold (60 days)', 'Keep ready'], c13.plan.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${x.sold60}</td><td class="n">${x.suggested_stock}</td></tr>`).join(''))}`;
      const c14 = V(shelf); if (c14 && c14.eye_level.length) h += `<h2 class="h">Smart shelf (eye level)</h2><p class="tiny muted">${esc(c14.note)}</p><div class="list">${c14.eye_level.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.reason)}</small></div></div>`).join('')}</div>`;
      const c15 = V(war); if (c15 && c15.alerts.length) h += `<h2 class="h">Price war alert</h2><p class="note r">Another shop in the market sells these cheaper:</p>${tbl(['Item', 'Market price', 'Your price'], c15.alerts.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${rs(x.market_price)}</td><td class="n">${rs(x.sell_price)}</td></tr>`).join(''))}`;
      const c16 = V(crowd); if (c16) h += `<h2 class="h">Shop crowd now</h2><div class="cards">${k('', 'Customers online', c16.live_customers)}${k('', 'Orders last hour', c16.orders_last_hour)}${k('', 'Meter', esc(c16.meter))}</div>`;
      const c17 = V(mood); if (c17) h += `<h2 class="h">Mood offer idea</h2><p class="note">💡 <b>${esc(c17.title)}</b> — ${esc(c17.text)} <a href="#offers">Make an offer</a></p>`;
      const c18 = V(sw); if (c18 && c18.staff.length) h += `<h2 class="h">Staff work (this month)</h2>${tbl(['Staff', 'Bills', 'Sales'], c18.staff.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${x.bills}</td><td class="n">${rs(x.sales)}</td></tr>`).join(''))}`;
      el.innerHTML = h || '<p class="muted">More reports will appear as sales grow.</p>';
      const pc = $('#ppCsv'); if (pc && c2) pc.addEventListener('click', () => { const rows = [['Item', 'Qty', 'Sales', 'Cost', 'Profit', 'Margin %'], ...c2.items.map((x) => [x.name, x.qty, x.sales, x.cost_set ? x.cost : '', x.cost_set ? x.profit : 'cost not set', x.cost_set ? x.margin_pct : ''])]; const csv = rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'product-profit.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
      const pr = $('#repPrint'); if (pr) pr.addEventListener('click', () => printHtml('Weekly report', `<p>Shop: <b>${esc(ME.shop.name)}</b> · ${fd(Date.now())}</p><div class="cards">${k('', 'Sales (selected)', rs(R.sales))}${k('', 'Net profit', pv(R.net_profit ?? R.profit))}${k('', 'Bills', R.counter.bills)}${k('', 'Online orders', R.online.orders)}</div>${c1 ? `<h2>Last 7 days</h2>${tbl(['Day', 'Sales', 'Profit', 'Bills', 'Orders'], c1.daily.map((d) => `<tr><td>${esc(d.day)}</td><td class="n">${rs(d.sales)}</td><td class="n">${pv(d.profit)}</td><td class="n">${d.bills}</td><td class="n">${d.orders}</td></tr>`).join(''))}` : ''}`));
      const ph = $('#repPhoto'); if (ph) ph.addEventListener('click', () => { const cv = document.createElement('canvas'); cv.width = 720; cv.height = 480; const cx = cv.getContext('2d'); cx.fillStyle = '#fff7ed'; cx.fillRect(0, 0, 720, 480); cx.fillStyle = '#7f1d2d'; cx.font = 'bold 34px sans-serif'; cx.fillText(ME.shop.name, 30, 60); cx.font = '24px sans-serif'; cx.fillStyle = '#111827'; cx.fillText('Daily report · ' + fd(Date.now()), 30, 105); cx.fillText('Sales: ' + rs(R.sales), 30, 165); cx.fillText('Net profit: ' + pv(R.net_profit ?? R.profit), 30, 210); cx.fillText('Bills: ' + R.counter.bills + ' · Online orders: ' + R.online.orders, 30, 255); cx.fillText('To collect: ' + rs(r.dues.collect), 30, 300); if (c1) { const mx = Math.max(1, ...c1.daily.map((d) => d.sales)); c1.daily.forEach((d, i) => { const hh = Math.max(6, d.sales / mx * 120); cx.fillStyle = '#b45309'; cx.fillRect(40 + i * 95, 450 - hh, 55, hh); cx.fillStyle = '#374151'; cx.font = '16px sans-serif'; cx.fillText(String(d.day).slice(5), 42 + i * 95, 470); }); } cv.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'daily-report.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'); });
    };
    loadX().catch(() => { const el = $('#repX'); if (el) el.innerHTML = ''; });
    api('deadstock?days=30').then((d) => { const el = $('#dsbox'); if (g0 !== GEN || !el) return;
      el.innerHTML = d.count ? `<div class="kc w"><small>${d.count} items not sold in 30 days · money stuck</small><b>${rs(d.total_stuck)}</b></div><div class="list">${d.items.slice(0, 5).map((x) => `<a class="row" href="#item/${x.id}"><div class="t"><b>${esc(x.name)}</b><small>${x.stock} pcs · ${x.days_idle} days no sale</small></div><div class="v"><b>${rs(x.stuck)}</b></div></a>`).join('')}</div>`
        : '<p class="muted">No dead stock. Everything is selling 👍</p>'; }).catch(() => { const el = $('#dsbox'); if (el) el.innerHTML = ''; }); };
    if (rg === 'custom') { frame('reports', 'Reports', `<div class="tabs">${[['today', 'Today'], ['yesterday', 'Yesterday'], ['month', 'This month'], ['all', 'All time'], ['custom', 'Custom']].map(([x, t]) => `<a href="#reports/${x}" class="${x === rg ? 'on' : ''}">${t}</a>`).join('')}</div><form id="crg0" class="box stack"><div class="g2"><label>From<input name="from" type="date" required></label><label>To<input name="to" type="date" required></label></div><button class="btn sec">Show report</button></form>`, { back: true });
      $('#crg0').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); try { paint(await api(`reports?range=custom&from=${b.from}&to=${b.to}`)); } catch (x) { toast(x.message, true); } }); return; }
    if (sget('reports:' + rg) === undefined) frame('reports', 'Reports', SK, { back: true });
    await swr('reports:' + rg, 'reports?range=' + rg, paint);
  }
  // ---------------------------------------------------------------- online store + settings
  async function vStore() {
    const s = ME.settings;
    const C = (n, l) => `<label class="chk"><input type="checkbox" name="${n}" ${s[n] === '1' ? 'checked' : ''}> ${l}</label>`;
    const T = (n, l, a = '') => `<label>${l}<input name="${n}" value="${esc(s[n] || '')}" ${a}></label>`;
    const N = (n, l) => T(n, l, 'inputmode="decimal"');
    const SEC = (n, l) => `<label>${l}<input name="${n}" type="password" autocomplete="new-password" placeholder="${s[n + '_set'] ? 'Saved — leave blank to keep' : 'Not set'}"></label>`;
    let zones = []; try { zones = JSON.parse(s.delivery_zones || '[]'); } catch (_) {}
    let days = [0, 1, 2, 3, 4, 5, 6]; try { days = JSON.parse(s.delivery_days || '[0,1,2,3,4,5,6]'); } catch (_) {}
    let slots = []; try { slots = JSON.parse(s.delivery_slots || '[]'); } catch (_) {}
    const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    frame('store', 'Online store', `<div class="box"><b>Your store link</b><p class="brk"><a href="${esc(ME.store_url)}" target="_blank" rel="noopener">${esc(ME.store_url)}</a></p>
<div class="btns"><button class="btn sm sec" data-act="copylink">Copy</button><a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Order from ' + ME.shop.name + ' online: ' + ME.store_url)}">${ic('wa')} Share</a><a class="btn sm ghost" href="${esc(ME.store_url)}" target="_blank" rel="noopener">Open</a></div></div>
<div class="list"><a class="row" href="#store/design"><span class="ni">${ic('palette')}</span><div class="t"><b>Store design</b><small>Themes, colors, banner, sections, pages</small></div><span class="muted">›</span></a>
<a class="row" href="#apps"><span class="ni">${ic('box')}</span><div class="t"><b>Apps</b><small>Install store apps (payments, chat, offers…)</small></div><span class="muted">›</span></a>
<a class="row" href="#payments"><span class="ni">${ic('rupee')}</span><div class="t"><b>Payments to check</b><small>UTR approvals${ME.pending_utr ? ` · ${ME.pending_utr} waiting` : ''}</small></div><span class="muted">›</span></a></div>
<form id="stf" class="box stack"><b>Store basics</b>${C('store_on', 'Store is open for customers')}
${T('whatsapp', 'WhatsApp number (orders come here)', 'inputmode="numeric" maxlength="14"')}
<div class="g2">${T('shop_status', 'Shop status (open / busy / closed)')}${T('shop_status_note', 'Status note')}</div>
<div class="g2">${T('shop_open_time', 'Opening time (HH:MM, blank = always open)')}${T('shop_close_time', 'Closing time (HH:MM)')}</div>
${C('vacation_on', 'Vacation mode (orders paused)')}${T('vacation_note', 'Vacation message')}
${C('switch_show', 'Show “Our Businesses” switch menu')}${C('price_show', 'Show prices')}${C('stock_show', 'Show stock counts')}${C('guest_order_on', 'Guest orders (no login needed)')}${C('self_checkout_on', 'Self checkout in shop')}
<p id="err" class="err" hidden></p><button class="btn full">Save store basics</button></form>
<form id="payf" class="box stack"><b>Payments (UPI + UTR, Razorpay, COD)</b><p class="tiny muted m0">Customer pays by UPI and types the 12-digit UTR. You approve it in <a href="#payments">Payments</a>, then the order is marked paid. Razorpay is optional for cards/netbanking.</p>
${C('online_pay_on', 'Online payment on')}${C('pay_upi_on', 'UPI app pay button')}${C('pay_qr_on', 'Show UPI QR')}${C('pay_copy_upi', 'Copy UPI ID button')}
<div class="g2">${T('upi_id', 'UPI ID', 'placeholder="e.g. 9876543210@ybl"')}${T('upi_name', 'Name on UPI', 'maxlength="60"')}</div><div id="qrp" class="qrbox center"></div>
<label>Your own UPI QR photo (optional)<input type="file" id="qrimg" accept="image/*"></label><input type="hidden" name="upi_qr_img" value="${esc(s.upi_qr_img || '')}">
${C('pay_custom_on', 'Custom pay link on')}${T('custom_pay_link', 'Custom pay link (https://…)', 'placeholder="https://…"')}
${C('rzp_on', 'Razorpay on (card / netbanking)')}${T('rzp_key_id', 'Razorpay Key ID')}${SEC('rzp_key_secret', 'Razorpay Key Secret')}${SEC('rzp_webhook_secret', 'Razorpay Webhook Secret')}
<b>Payment Gateway — auto Payment Success (no UTR)</b>
<p class="tiny muted m0">Choose how online payments confirm by themselves. <b>Free QR Auto-Verify</b>: customer pays your UPI QR, Dokanly reads your bank alert and marks Paid — ₹0 fee. <b>PhonePe / Paytm</b>: official gateway, 1.99% + GST fee, most sure. Manual UTR approval always stays as backup.</p>
<label>Receiving account (money comes here)<select name="pay_receiver"><option value="bharatpe" ${!s.pay_receiver || s.pay_receiver === 'bharatpe' ? 'selected' : ''}>BharatPe merchant UPI ⭐ Recommended — ₹0 fee</option><option value="bank" ${s.pay_receiver === 'bank' ? 'selected' : ''}>Bank merchant UPI — ₹0 fee</option><option value="other" ${s.pay_receiver === 'other' ? 'selected' : ''}>Other UPI ID</option><option value="fampay" ${s.pay_receiver === 'fampay' ? 'selected' : ''}>FamPay — small amounts only (fee after ₹5,000/month, ₹10,000 limit)</option></select></label>
<p class="tiny muted m0">Fee per ₹1,000 received: <b>BharatPe ₹0 · Bank UPI ₹0</b> · FamPay: monthly slab fee after ₹5,000 · PhonePe/Paytm ₹23.48</p>
${s.pay_receiver === 'fampay' ? '<p class="note r">⚠ FamPay is a personal wallet, not a merchant account: fee starts after ₹5,000/month and payments can stop at the ₹10,000 limit. For shop sales, BharatPe or bank merchant UPI is safer. See this month\'s total in Payments.</p>' : ''}
<label>Auto payment method<select name="pay_method"><option value="manual" ${s.pay_method === 'manual' || !s.pay_method ? 'selected' : ''}>Manual UPI + UTR (old way)</option><option value="freeqr" ${s.pay_method === 'freeqr' ? 'selected' : ''}>Free QR Auto-Verify (₹0 fee)</option><option value="phonepe" ${s.pay_method === 'phonepe' ? 'selected' : ''}>PhonePe Gateway (official)</option><option value="paytm" ${s.pay_method === 'paytm' ? 'selected' : ''}>Paytm Gateway (official)</option></select></label>
${N('pay_auto_limit', 'Auto-approve limit ₹ (0 = no limit; bigger payments wait for your OK)')}
<div class="box stack"><b>Free QR Auto-Verify setup</b>
<p class="tiny muted m0">1) <b>Scan your QR photo</b> — take a screenshot/photo of your BharatPe (or bank) QR and upload it; Dokanly fills the UPI ID and name for you. Or type the UPI ID above.<br>2) Tap <b>Save payment settings</b>.<br>3) In the Dokanly Android app: Settings → Payment Gateway → turn on <b>notification access</b> (one tap) so bank/BharatPe alerts reach Dokanly.<br>4) Do the <b>₹1 test payment</b> below and watch it turn Paid by itself.<br>No app? Paste the bank SMS in <a href="#payments">Payments → Paste bank alert</a>.</p>
<label>📷 Scan QR photo to fill UPI ID<input type="file" id="gwQrPhoto" accept="image/*"></label>
<p class="tiny" id="gwQrOut"></p>
<div class="btns"><button type="button" class="btn sec sm" id="gwTestFree">₹1 test payment</button><button type="button" class="btn sec sm" id="gwToken">Make alert token</button></div>
<p class="tiny" id="gwTokenOut">${s.pay_alert_token_set ? 'Alert token is set ✓ (make a new one only if you change phones or Gmail script)' : 'No alert token yet — tap “Make alert token”.'}</p>
<div class="box stack"><b>Set up with Gmail ⭐ Recommended</b>
<p class="tiny muted m0">No phone permission needed. Your BharatPe/bank sends a “payment received” email to Gmail, and Gmail forwards it to Dokanly every minute — payments confirm by themselves.<br>
1) In the <b>BharatPe app</b> (or your bank app), turn on <b>email alerts</b> for payments received.<br>
2) Make an alert token above and copy it.<br>
3) In Gmail, make a filter for BharatPe/bank alert emails → label <b>Dokanly-Payments</b>, and paste the Dokanly Gmail script (guide: <b>docs/gmail-alert-setup</b> in the Dokanly repo) with the endpoint + token below. Approve the script once.<br>
4) Tap <b>Send test</b>, pay ₹1, and watch it turn Paid by itself in 1–2 minutes.</p>
<p class="tiny m0">Gmail endpoint: <span class="sel">${esc(location.origin)}/api/pay/alert/${esc(ME.shop.slug)}</span> <button type="button" class="link copy" id="gwGmailCopy">Copy</button></p>
<p class="tiny m0" id="gwGmailStatus">Checking Gmail alerts…</p>
<div class="btns"><button type="button" class="btn sec sm" id="gwGmailTest">Send test (₹1)</button></div>
<p class="tiny muted m0">Phone notification/SMS reading in the Android app also works — Gmail is an extra route; you can use either or both. Making a new token stops the old Gmail script until you paste the new token.</p></div>
<div id="gwQr" class="qrbox center"></div></div>
<div class="box stack"><b>PhonePe Gateway</b>
<p class="tiny muted m0">Get Client ID/Secret from PhonePe Business → Developer Settings. Webhook URL: <span class="sel">${esc(location.origin)}/api/pay/phonepe/webhook/${esc(ME.shop.slug)}</span> <button type="button" class="link copy" data-copy="${esc(location.origin)}/api/pay/phonepe/webhook/${esc(ME.shop.slug)}">Copy</button></p>
<div class="g2">${T('pp_client_id', 'PhonePe Client ID')}${T('pp_client_version', 'Client Version')}</div>
${SEC('pp_client_secret', 'PhonePe Client Secret')}
<div class="g2">${T('pp_wh_user', 'Webhook username (you choose)')}${SEC('pp_wh_pass', 'Webhook password (you choose)')}</div>
<label>PhonePe mode<select name="pp_env"><option value="prod" ${s.pp_env !== 'uat' ? 'selected' : ''}>Live</option><option value="uat" ${s.pp_env === 'uat' ? 'selected' : ''}>Test (UAT)</option></select></label>
<button type="button" class="btn sec sm" id="gwTestPp">Test PhonePe connection</button></div>
<div class="box stack"><b>Paytm Gateway</b>
<p class="tiny muted m0">Get MID and Merchant Key from the Paytm Business dashboard. Callback URL: <span class="sel">${esc(location.origin)}/api/pay/paytm/callback/${esc(ME.shop.slug)}</span> <button type="button" class="link copy" data-copy="${esc(location.origin)}/api/pay/paytm/callback/${esc(ME.shop.slug)}">Copy</button></p>
${T('pt_mid', 'Paytm MID')}${SEC('pt_key', 'Paytm Merchant Key')}
<label>Paytm mode<select name="pt_env"><option value="prod" ${s.pt_env !== 'uat' ? 'selected' : ''}>Live</option><option value="uat" ${s.pt_env === 'uat' ? 'selected' : ''}>Test (staging)</option></select></label>
<button type="button" class="btn sec sm" id="gwTestPt">Test Paytm connection</button></div>
${C('bill_upi_qr', 'Show UPI QR on bills')}${C('bill_qr_pay', 'Pay QR on printed bill')}
<div class="g2">${C('cod_on', 'Cash on Delivery on')}${N('cod_fee', 'COD extra charge ₹')}</div>
<div class="g2">${C('cod_partial_on', 'Partial COD (pay part now)')}${N('cod_partial_pct', 'Pay-now % for partial COD')}</div>
<p id="err" class="err" hidden></p><button class="btn full">Save payment settings</button></form>
<form id="delf" class="box stack"><b>Delivery & orders</b>
${C('home_delivery_on', 'Home delivery on')}${C('pickup_on', 'Self pickup on')}${C('auto_accept_on', 'Auto-accept new orders')}${C('return_on', 'Returns accepted')}${N('return_days', 'Return window (days)')}
<div class="g2">${N('ship_flat', 'Delivery charge ₹')}${N('ship_free_above', 'Free delivery above ₹ (0 = never)')}</div>
<div class="g2">${N('min_order', 'Minimum order ₹')}${N('delivery_eta_days', 'Delivery time (days)')}</div>
<div class="g2">${N('weight_charge_per_kg', 'Weight charge per kg ₹')}${N('dist_per_km', 'Distance charge per km ₹')}</div>
<div class="g2">${T('shop_lat', 'Shop latitude (for distance charge)')}${T('shop_lng', 'Shop longitude')}</div>
<label>Delivery zones — one per line: PIN start, fee, free above, days, name<textarea name="zones_txt" rows="4" placeholder="742,40,999,2,Local">${esc(zones.map((z) => [z.pin, z.fee, z.free_above || 0, z.days ?? '', z.name || ''].join(',')).join('\n'))}</textarea></label>
<fieldset class="fs"><legend>Delivery days</legend><div class="btns">${DN.map((d, i) => `<label class="chk"><input type="checkbox" name="dday" value="${i}" ${days.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div></fieldset>
${C('delivery_slot_on', 'Delivery time slots on')}<label>Time slots — one per line: Label | start | end | max orders<textarea name="slots_txt" rows="3" placeholder="Morning 9–12 | 09:00 | 12:00 | 10">${esc(slots.map((x) => typeof x === 'string' ? x : [x.label, x.start || '', x.end || '', x.cap || ''].join(' | ').replace(/ \|  \| $/, '')).join('\n'))}</textarea></label><p class="tiny muted m0">Example: Evening 4–7 PM | 16:00 | 19:00 | 8 — customers pick a date + slot; full slots hide automatically. Leave max orders empty for unlimited.</p>${N('slot_days_ahead', 'Slot booking days ahead')}
${T('holidays', 'Shop holidays (YYYY-MM-DD, comma separated)')}
<p id="err" class="err" hidden></p><button class="btn full">Save delivery settings</button></form>
<form id="featf" class="box stack"><b>Store features</b>
${C('reviews_on', 'Product reviews')}${C('qna_on', 'Product questions')}${C('chat_on', 'Customer chat')}${C('wishlist_on', 'Wishlist')}${C('compare_on', 'Compare products')}${C('notify_wa_on', 'WhatsApp order alerts')}
${C('preorder_on', 'Pre-orders')}${C('rental_on', 'Rental products')}${C('secondhand_on', 'Second-hand section')}${C('market_on', 'Shop-to-shop market')}${C('price_negotiate_on', 'Price negotiation')}${C('emergency_priority_on', 'Emergency priority orders')}
${C('group_order_on', 'Group orders')}${N('group_discount_pct', 'Group discount %')}
${C('refer_on', 'Refer & earn')}<div class="g2">${N('refer_coins', 'Referrer Bcoin')}${N('refer_min_order', 'Refer minimum order ₹')}</div><div class="g2">${N('refer_friend_coins', 'Friend Bcoin (empty = same as referrer)')}</div>
${C('combo_on', 'Combo offers on storefront')}${C('free_bar_on', 'Free-delivery progress bar in cart')}
${C('price_drop_on', 'Price-drop alerts')}<div class="g2">${N('price_drop_min_pct', 'Price-drop minimum %')}</div>
${C('cart_remind_on', 'Abandoned-cart reminder')}<div class="g2">${N('cart_remind_hours', 'Remind after (hours)')}</div>
${C('sale_announce_on', 'Sale start push to customers')}
${C('birthday_on', 'Birthday gifts')}<label>Birthday gift<select name="birthday_gift_kind"><option value="coins" ${s.birthday_gift_kind === 'coupon' ? '' : 'selected'}>Bcoin</option><option value="coupon" ${s.birthday_gift_kind === 'coupon' ? 'selected' : ''}>Coupon % OFF</option></select></label>
<div class="g2">${N('birthday_coins', 'Birthday Bcoin')}${N('birthday_coupon_pct', 'Birthday coupon %')}</div><div class="g2">${N('birthday_coupon_days', 'Birthday coupon valid (days)')}</div>
${C('label_shopname_on', 'Shop name on barcode labels')}
<div class="g2">${N('dead_days', 'Dead-stock days')}${N('dead_off_pct', 'Dead-stock sale %')}</div>
${T('poster_headline', 'Counter poster headline')}${C('poster_deal_on', 'Top deal on poster')}<label>Poster size<select name="poster_size"><option value="a4" ${s.poster_size === 'a5' ? '' : 'selected'}>A4</option><option value="a5" ${s.poster_size === 'a5' ? 'selected' : ''}>A5</option></select></label>
<p class="tiny muted m0"><a href="/app/labels?kind=qrstand" target="_blank" rel="noopener">Open counter poster (print)</a> · <a href="#carts">Abandoned carts — WhatsApp list</a></p>
${C('spin_on', 'Spin & Win')}<label>Spin prizes (comma list, e.g. 10 Bcoin, 5% off)<input name="spin_prizes" value="${esc(s.spin_prizes || '')}"></label>
${C('scratch_on', 'Scratch Card — win Bcoin / coupon after an order')}
<label>Scratch card mode<select name="scratch_mode"><option value="order" ${s.scratch_mode === 'daily' ? '' : 'selected'}>Per order / paid bill</option><option value="daily" ${s.scratch_mode === 'daily' ? 'selected' : ''}>One per customer per day</option></select></label>
<div class="g2">${N('scratch_min_amount', 'Scratch minimum order ₹ (per-order mode)')}${N('scratch_expiry_days', 'Scratch card expiry (days)')}</div>
<div class="g2"><label>Campaign start date<input name="scratch_start" type="date" value="${esc(s.scratch_start || '')}"></label><label>Campaign end date<input name="scratch_end" type="date" value="${esc(s.scratch_end || '')}"></label></div>
<p class="tiny muted m0">Leave the dates empty for no date limit. New cards are given only inside the campaign dates; cards already given can still be scratched until their own expiry.</p>
${N('scratch_monthly_cap', 'Max scratch cards per customer per month (0 = no limit)')}
<label>Scratch prizes (JSON list — leave empty for default prizes)<textarea name="scratch_prizes" rows="4" placeholder='[{"label":"10 Bcoin","type":"coins","value":10,"weight":35},{"label":"5% off","type":"percent","value":5,"weight":15},{"label":"Better luck next time","type":"none","value":0,"weight":20}]'>${esc(s.scratch_prizes || '')}</textarea></label>
<p class="tiny muted m0">Prize types: coins (Bcoin added to the customer), percent (% off coupon), flat (₹ off coupon), none. Bigger weight = more chance. The card shows on the order page after a paid or Cash-on-Delivery order, and on paid counter bills. See card counts in Bcoin &amp; wallet.</p>
<p class="tiny err" id="scratchPrizeErr" hidden></p>
${C('lucky_draw_on', 'Lucky draw')}${T('lucky_draw_prize', 'Lucky draw prize')}
${C('review_contest_on', 'Review contest')}${T('review_contest_prize', 'Review contest prize')}
${C('chatbot_on', 'Store chatbot')}
<div class="g2">${N('first_order_off', 'First-order discount %')}${N('first_order_min', 'First-order minimum ₹')}</div>
${N('featured_rotate', 'Rotate featured products daily (1 = on)')}
<p id="err" class="err" hidden></p><button class="btn full">Save features</button></form>
<form id="emif" class="box stack"><b>Store EMI (pay in parts)</b>${C('store_emi_on', 'Store EMI on')}
${T('store_emi_months', 'EMI months (comma list)', 'placeholder="3,6,9,12"')}${N('store_emi_rate', 'EMI yearly rate % (0 = no extra charge)')}
<p id="err" class="err" hidden></p><button class="btn full">Save EMI settings</button></form>
<form id="mktf" class="box stack"><b>Marketing, SEO & sounds</b>
${C('popup_on', 'Popup offer')}${T('popup_text', 'Popup text')}${T('popup_link', 'Popup link')}
${T('announce_text', 'Announcement bar text')}
${T('seo_title', 'Google title (SEO)')}<label>Google description (SEO)<textarea name="seo_desc" rows="2" maxlength="300">${esc(s.seo_desc || '')}</textarea></label>
${T('ig_handle', 'Instagram handle')}<label>Instagram post links (one per line)<textarea name="ig_posts" rows="3">${esc(s.ig_posts || '')}</textarea></label>
${T('trust_badges', 'Trust badges (comma list: original, warranty, returns, cod, secure, eco)')}
${T('store_lang', 'Store language (en / hi)')}${C('order_sound', 'Order sound')}${C('stock_alert_sound', 'Stock alert sound')}${C('target_sound', 'Target sound')}
<p id="err" class="err" hidden></p><button class="btn full">Save marketing settings</button></form>`, { back: true });
    const qr = async () => { try { $('#qrp').innerHTML = (await api('upi-qr')).svg + '<div class="tiny muted">Your UPI QR</div>'; } catch (_) { $('#qrp').innerHTML = ''; } }; qr();
    act.copylink = () => { navigator.clipboard && navigator.clipboard.writeText(ME.store_url).then(() => toast('Link copied')); };
    const spz = document.querySelector('#featf [name="scratch_prizes"]'); const spe = $('#scratchPrizeErr');
    const scratchPrizeCheck = () => { if (!spz) return true; const v = spz.value.trim(); if (!v) { spe.hidden = true; return true; } try { const x = JSON.parse(v); if (!Array.isArray(x) || !x.length) throw new Error('bad'); for (const p of x) { if (!p || !['coins', 'percent', 'flat', 'none'].includes(p.type) || !(Number(p.weight) > 0)) throw new Error('bad'); } spe.hidden = true; return true; } catch (_) { spe.textContent = 'Scratch prizes: write a JSON list like [{"label":"10 Bcoin","type":"coins","value":10,"weight":35}] — or leave it empty for the default prizes.'; spe.hidden = false; return false; } };
    if (spz) { spz.addEventListener('input', scratchPrizeCheck); $('#featf').addEventListener('submit', (e) => { if (!scratchPrizeCheck()) { e.preventDefault(); e.stopImmediatePropagation(); } }); }
    saveForm($('#stf')); saveForm($('#payf'), async () => { await qr(); }); saveForm($('#featf')); saveForm($('#emif')); saveForm($('#mktf'));
    const gwTest = async (provider) => { try { const x = await api('pay/test', { method: 'POST', body: { provider } }); toast(x.message || 'OK ✓'); if (x.upi_link) { const q = await api('upi-qr'); $('#gwQr').innerHTML = q.svg + '<div class="tiny muted">Scan with any UPI app — ₹1 test goes to your UPI ID</div>'; } } catch (x) { toast(x.message, true); } };
    const gwTestFree = async () => {
      try {
        const x = await api('pay/test', { method: 'POST', body: { provider: 'freeqr' } });
        const box = $('#gwQr');
        box.innerHTML = `<p><b>Pay ${rs(x.amount_pay)} to test</b></p><div id="gwTestQr" class="qr center"></div><a class="btn full" href="${esc(x.upi_link)}">📱 Pay with UPI Apps</a><p class="tiny muted center" id="gwTestWait">⏳ Waiting for the ₹1 payment… (keep the Dokanly app open, or paste the bank SMS in Payments)</p>`;
        qrLib().then((qr) => { const Q = qr(0, 'M'); Q.addData(x.upi_link); Q.make(); const n = Q.getModuleCount(); let d = ''; for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) if (Q.isDark(yy, xx)) d += `M${xx + 4} ${yy + 4}h1v1h-1z`; const el = document.getElementById('gwTestQr'); if (el) el.innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111827"/></svg>`; }).catch(() => {});
        const poll = async () => {
          try { const s2 = await api('pay/attempt?id=' + x.attempt_id); if (s2.paid) { box.innerHTML = '<h3 class="m04">✅ Test successful</h3><p>Auto payments are working — real payments will confirm by themselves.</p>'; toast('Test payment successful ✓'); return; } if (s2.status === 'expired' || s2.status === 'cancelled') { box.innerHTML = '<p class="note r">Test expired. Tap “₹1 test payment” to try again.</p>'; return; } } catch (e) {}
          if (document.body.contains(box)) setTimeout(poll, 3000);
        };
        poll();
      } catch (x) { toast(x.message, true); }
    };
    const gtf = $('#gwTestFree'); if (gtf) gtf.addEventListener('click', gwTestFree);
    const gqp = $('#gwQrPhoto');
    if (gqp) gqp.addEventListener('change', async () => {
      const f = gqp.files && gqp.files[0]; if (!f) return;
      const out = $('#gwQrOut'); out.textContent = 'Reading QR photo…';
      try {
        if (!window.__Html5QrcodeLibrary__) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '/scan-lib.js'; sc.onload = ok; sc.onerror = () => no(new Error('Scanner did not load')); document.head.appendChild(sc); });
        const L = window.__Html5QrcodeLibrary__;
        const h5 = new L.Html5Qrcode('gwQr', { verbose: false });
        const txt = await h5.scanFile(f, false);
        const u = new URL(txt);
        const pa = u.searchParams.get('pa') || ''; const pn = u.searchParams.get('pn') || '';
        if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(pa)) { out.innerHTML = '<span class="err">This QR does not have a UPI ID. Try a clearer photo, or type the UPI ID above.</span>'; return; }
        const idInp = document.querySelector('#payf [name="upi_id"]'); const nmInp = document.querySelector('#payf [name="upi_name"]');
        if (idInp) idInp.value = pa;
        if (nmInp && pn) nmInp.value = pn;
        out.innerHTML = `Found: <b>${esc(pa)}</b>${pn ? ' · Name: <b>' + esc(pn) + '</b>' : ''} — name thik ache? Then tap <b>Save payment settings</b>.`;
        toast('UPI ID filled from QR ✓');
      } catch (x) { out.innerHTML = '<span class="err">QR could not be read. Take a straight, clear photo of the QR, or type the UPI ID above.</span>'; }
    });
    const gtp = $('#gwTestPp'); if (gtp) gtp.addEventListener('click', () => gwTest('phonepe'));
    const gtt = $('#gwTestPt'); if (gtt) gtt.addEventListener('click', () => gwTest('paytm'));
    const gtk = $('#gwToken'); if (gtk) gtk.addEventListener('click', async () => { try { const x = await api('pay/alert-token', { method: 'POST', body: {} }); $('#gwTokenOut').innerHTML = 'Your alert token: <b class="sel">' + esc(x.token) + '</b> — paste it in the Gmail script (Script Properties → DOKANLY_TOKEN). The Dokanly app also uses it automatically when you log in. Keep it private.'; toast('Alert token ready ✓'); } catch (x) { toast(x.message, true); } });
    const ggs = $('#gwGmailStatus');
    if (ggs) { api('pay/attempts').then((x) => { ggs.innerHTML = x.gmail_last_at ? 'Last Gmail alert received: <b>' + esc(new Date(x.gmail_last_at).toLocaleString('en-IN')) + '</b> · status: ' + esc(x.gmail_last_status || '') : 'No Gmail alert received yet — after setup, pay the ₹1 test and it will show here.'; }).catch(() => { ggs.textContent = ''; }); }
    const ggt = $('#gwGmailTest'); if (ggt) ggt.addEventListener('click', () => { if (ggs) ggs.innerHTML = 'Test started — pay ₹1 now. Gmail checks every minute, so Paid can take 1–2 minutes.'; gwTestFree(); });
    const ggc = $('#gwGmailCopy'); if (ggc) ggc.addEventListener('click', () => { if (navigator.clipboard) navigator.clipboard.writeText(location.origin + '/api/pay/alert/' + ME.shop.slug).then(() => toast('Gmail endpoint copied ✓')); });
    $('#qrimg').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { $('#payf').upi_qr_img.value = await uploadPhoto(f); toast('QR photo ready. Tap Save.'); } catch (x) { toast(x.message, true); } });
    $('#delf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const er = $('#err', f); er.hidden = true;
      const b = formBody(f); delete b.zones_txt; delete b.slots_txt; delete b.dday;
      f.querySelectorAll('input[type=checkbox][name]:not([name=dday])').forEach((c) => { b[c.name] = c.checked ? '1' : '0'; });
      b.delivery_zones = JSON.stringify(String(f.zones_txt.value || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [pin, fee, free, dd, ...nm] = x.split(',').map((y) => y.trim()); return { pin, fee: Number(fee) || 0, free_above: Number(free) || 0, days: dd === '' ? 3 : Number(dd), name: nm.join(',') }; }).filter((z) => z.pin));
      b.delivery_days = JSON.stringify([...f.querySelectorAll('[name=dday]:checked')].map((c) => Number(c.value)));
      b.delivery_slots = JSON.stringify(String(f.slots_txt.value || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12).map((line) => { const parts = line.split('|').map((y) => y.trim()); return parts.length > 1 ? { label: parts[0].slice(0, 60), start: parts[1] || '', end: parts[2] || '', cap: Math.max(0, Math.round(Number(parts[3]) || 0)), cutoff: parts[2] || '' } : line.slice(0, 60); }));
      try { await api('settings', { method: 'PUT', body: b }); ME = await api('me'); toast('Saved ✓'); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  }
  function saveForm(f, after) {
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const er = $('#err', f); er.hidden = true; const b = Object.fromEntries(new FormData(f).entries());
      f.querySelectorAll('input[type=checkbox]').forEach((c) => { b[c.name] = c.checked ? '1' : '0'; });
      try { await api('settings', { method: 'PUT', body: b }); ME = await api('me'); toast('Saved ✓'); if (after) after(); } catch (x) { er.textContent = x.message; er.hidden = false; }
    });
  }
  async function vSettings() {
    const s = ME.settings;
    const C = (n, l) => `<label class="chk"><input type="checkbox" name="${n}" ${s[n] === '1' ? 'checked' : ''}> ${l}</label>`;
    const T = (n, l, a = '') => `<label>${l}<input name="${n}" value="${esc(s[n] || '')}" ${a}></label>`;
    const N = (n, l) => T(n, l, 'inputmode="decimal"');
    const TH = ME.app_themes || [['blue', 'Royal Blue'], ['emerald', 'Emerald'], ['purple', 'Purple'], ['orange', 'Orange'], ['red', 'Red'], ['dark', 'Dark mode']];
    const cur = document.documentElement.dataset.theme || 'blue';
    frame('settings', 'Settings', `<div class="box stack"><b>Setup</b><p class="tiny muted m0">Set once, then daily work stays on Home, Bills, Tools, Khata, Users and Money.</p><div class="setidx">
<span>Business setup</span><button type="button" data-scroll="shf">Business Profile</button><button type="button" data-scroll="gstf">GST Setup</button><button type="button" data-scroll="bdf">Bill Design</button>
<span>Data &amp; safety</span><a href="#import">Import / Export</a><a href="#backup">Backup &amp; Drive</a><a href="#staff">Staff &amp; Security</a>
<span>Store &amp; app</span><a href="#store/design">Store Theme</a><a href="#apps">App Store Settings</a>${ME.user.is_platform ? '<a href="/owner">Owner Admin</a>' : ''}</div></div><h2 class="h">Store &amp; app</h2><div class="box stack" id="apth"><b>${ic('palette')} App theme</b><p class="tiny muted m0">Changes the colour of this app on your phone and PC. Your online store has its own themes in <a href="#store/design">Store design</a>.</p>
<div class="thg">${TH.map(([k, t]) => `<button type="button" class="thb ${k === cur ? 'on' : ''}" data-act="apptheme" data-th="${k}" aria-pressed="${k === cur}"><span class="ths ths-${k}"><i></i><i></i></span><span>${esc(t)}</span></button>`).join('')}</div></div>
<div class="box stack" id="aply"><b>${ic('palette')} Home layout</b><p class="tiny muted m0">Choose how the app looks. You can change it any time.</p>
<div class="thl">${[['b', 'B: Big colour buttons'], ['e', 'E: 3 buttons + today strip']].map(([k, t]) => `<button type="button" class="thb ${k === (document.documentElement.dataset.layout || 'b') ? 'on' : ''}" data-act="applayout" data-ly="${k}" aria-pressed="${k === (document.documentElement.dataset.layout || 'b')}"><span>${esc(t)}</span></button>`).join('')}</div></div>
<h2 class="h">Business setup</h2><form id="shf" class="box stack"><b>Business Profile (on bill)</b><div class="photos" id="lg"></div><input type="file" id="lgf" accept="image/*" hidden>
<label>Shop name<input name="shop_name" value="${esc(ME.shop.name)}" maxlength="60" required></label><label>Address<input name="address" value="${esc(s.address)}" maxlength="200"></label>
<div class="g2"><label>Phone on bill<input name="bill_phone" value="${esc(s.bill_phone)}" maxlength="20"></label><label>Bill bottom line<input name="bill_note" value="${esc(s.bill_note)}" maxlength="100"></label></div><input type="hidden" name="logo" value="${esc(s.logo)}">
<label class="chk"><input type="checkbox" name="hide_credit" ${s.hide_credit === '1' && ME.plan && ME.plan.premium ? 'checked' : ''} ${ME.plan && ME.plan.premium ? '' : 'disabled'}> Hide “Made with Dokanly” on bills &amp; store ${ME.plan && ME.plan.premium ? '' : `<a class="pill prem" href="#premium">${ic('lock')} Premium</a>`}</label>
<p id="err" class="err" hidden></p><button class="btn full">Save shop details</button></form>
<form id="gstf" class="box stack"><b>GST Setup &amp; Print Setup</b>${C('gst_on', 'GST on bills')}<div class="g2">${T('gstin', 'GSTIN (15 characters)', 'maxlength="15" style="text-transform:uppercase"')}${N('gst_rate', 'Default GST %')}</div>
${C('gst_inclusive', 'Prices include GST')}<div class="g2">${T('invoice_prefix', 'Invoice prefix')}${T('bill_lang', 'Bill language (en / hi)')}</div>
${C('amount_words_on', 'Amount in words on bill')}${N('thermal_width', 'Thermal paper width (58 / 80 mm)')}
<p id="err" class="err" hidden></p><button class="btn full">Save GST settings</button></form>
<form id="bdf" class="box stack"><b>Bill design</b><p class="tiny muted m0">Choose how your printed bill looks. A4 design is used for A4 print and the GST invoice page. Thermal design is used for the bill page and thermal printer (80mm, or 58mm for Mini). Your shop name, logo, GSTIN and UPI QR fill in automatically.</p>
<label>A4 bill design<select name="bill_a4_design">${[['classic', 'Design 1 · Classic GST'], ['maroon', 'Design 2 · Maroon Gold'], ['minimal', 'Design 3 · Minimal Clean'], ['bold', 'Design 4 · Bold Header'], ['half', 'Design 5 · Half Page']].map(([k, t]) => `<option value="${k}" ${s.bill_a4_design === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<label>Thermal bill design<select name="bill_thermal_design">${[['pos80', 'Design 6 · Standard POS 80mm'], ['savings', 'Design 7 · Savings Highlight'], ['qrpay', 'Design 8 · UPI QR Pay'], ['gst80', 'Design 9 · GST Detailed'], ['mini58', 'Design 10 · Mini 58mm']].map(([k, t]) => `<option value="${k}" ${s.bill_thermal_design === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<label>Shop stamp on bill<select name="bill_stamp">${[['round', 'Round stamp'], ['rect', 'Rectangular stamp'], ['off', 'No stamp']].map(([k, t]) => `<option value="${k}" ${s.bill_stamp === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<div class="photos" id="stmp"></div><input type="file" id="stmpf" accept="image/*" hidden><input type="hidden" name="bill_stamp_img" value="${esc(s.bill_stamp_img || '')}">
<div class="photos" id="stmpr"></div><input type="file" id="stmprf" accept="image/*" hidden><input type="hidden" name="bill_stamp_img_rect" value="${esc(s.bill_stamp_img_rect || '')}">
<p class="tiny muted m0">Upload your round and rectangular stamp images. The chosen style prints on A4 and thermal bills.</p>
${C('review_qr_on', 'Google review QR on bill')}${T('google_review_link', 'Your Google review link (https://…)')}
<p class="tiny muted m0">Paste your Google Maps review link. Customers scan the bill QR and rate your shop. Leave empty to hide it.</p>
<p id="err" class="err" hidden></p><button class="btn full">Save bill design</button></form>
<form id="pinf" class="box stack"><b>App PIN lock</b><p class="tiny muted m0">${s.app_pin_hash_set ? 'A PIN is set. Enter a new PIN to change it, or remove it below.' : 'No PIN set. Set a 4–8 digit PIN to lock the app on this device.'}</p>
<label>New PIN<input name="app_pin" inputmode="numeric" maxlength="8" type="password" autocomplete="new-password"></label>
<div class="btns"><button class="btn sec">Set PIN</button>${s.app_pin_hash_set ? '<button type="button" class="btn ghost danger-t" id="pinClear">Remove PIN</button>' : ''}</div><p id="err" class="err" hidden></p></form>
<form id="cnf" class="box stack"><b>${ic('coin')} Coins &amp; loyalty (${esc(s.coin_name || 'Bcoin')})</b><p class="tiny muted m0">One Bcoin balance works on all your business websites. Customers earn coins on paid bills and use them as discount.</p>
${C('coins_on', 'Coins on')}${T('coin_name', 'Coin name')}
<div class="g2"><label>Coins earned per ₹100 paid<input name="coins_earn_per100" inputmode="numeric" value="${esc(s.coins_earn_per100)}"></label><label>1 coin = ₹<input name="coin_value" inputmode="decimal" value="${esc(s.coin_value)}"></label></div>
<div class="g2"><label>Minimum coins to redeem<input name="coins_min_redeem" inputmode="numeric" value="${esc(s.coins_min_redeem)}"></label><label>Max % of bill by coins<input name="coins_max_pct" inputmode="numeric" value="${esc(s.coins_max_pct)}"></label></div>
<div class="g2">${N('coin_expiry_days', 'Coin expiry (days, 0 = never)')}${T('double_coin_days', 'Double-coin days (e.g. Sat,Sun or dates)')}</div>
${C('coin_gift_on', 'Customers can gift coins')}${C('coin_donate_on', 'Coin donation on')}
${C('stamp_on', 'Stamp card on')}<div class="g2">${N('stamp_target', 'Stamps needed')}${N('stamp_reward_coins', 'Reward coins')}</div>
<p id="err" class="err" hidden></p><button class="btn full">Save coin settings</button></form>
<form id="bkf" class="box stack"><b>Baki & targets</b><div class="g2">${N('baki_limit', 'Default baki limit ₹ (0 = no limit)')}${N('baki_reminder_days', 'Remind after (days)')}</div>
<div class="g2">${N('monthly_target', 'Monthly sales target ₹')}${N('rent_reminder_day', 'Rent reminder day (1–31)')}</div>
<div class="g2">${T('shop_anniversary', 'Shop anniversary (YYYY-MM-DD)')}${T('trade_license_exp', 'Trade licence expiry (YYYY-MM-DD)')}</div>
${C('profit_hide', 'Hide profit amounts (tap to show)')}
<p id="err" class="err" hidden></p><button class="btn full">Save baki settings</button></form>
<h2 class="h">Data &amp; safety</h2><div class="box stack"><b>${ic('shield')} Backup &amp; Drive</b><p class="tiny muted m0">Backups go to Google Drive. Other shops can never see your data. Deleted bills and items go to the Recycle bin.</p>
<div class="btns"><a class="btn sec" href="#backup">Drive backup & restore</a><button class="btn ghost" data-act="bkjson">${ic('download')} Download backup</button><button class="btn ghost" data-act="bkxls">${ic('sheet')} Excel copy</button></div>
<form id="drf" class="stack">${C('drive_on', 'Google Drive backup on')}${C('auto_backup_on', 'Daily auto backup')}<p id="err" class="err" hidden></p><button class="btn sec">Save backup settings</button></form>
<div class="list"><a class="row" href="#bin"><span class="ni">${ic('trash')}</span><div class="t"><b>Recycle bin</b><small>Restore deleted bills and items</small></div><span class="muted">›</span></a><a class="row" href="#activity"><span class="ni">${ic('clock')}</span><div class="t"><b>Activity log</b><small>Who did what and when</small></div><span class="muted">›</span></a><a class="row" href="#businesses"><span class="ni">${ic('globe')}</span><div class="t"><b>My businesses</b><small>Switch business, combined totals</small></div><span class="muted">›</span></a><a class="row" href="#help"><span class="ni">${ic('headset')}</span><div class="t"><b>Help</b><small>How to use Dokanly, step by step</small></div><span class="muted">›</span></a></div></div>
<div class="box stack"><b>Alerts & updates</b><div class="btns"><button type="button" class="btn sec" id="pushBtn">Turn on phone alerts</button><button type="button" class="btn ghost" id="updBtn">Check for updates</button></div><p class="tiny muted m0" id="updOut">App version ${esc(ME.version || '')}. Alerts tell you about new orders and payments on this phone.</p></div>
<form id="clf" class="box stack"><b>Custom menu links & webhooks</b><label>Menu links — one per line: Name | https://link<textarea name="custom_links" rows="3" placeholder="Supplier site | https://example.com">${esc(s.custom_links || '')}</textarea></label><p id="err" class="err" hidden></p><div class="btns"><button class="btn sec">Save links</button><a class="btn ghost" href="#webhooks">Webhooks & messages</a></div></form>
<div class="list mt10"><a class="row" href="#cats"><span class="ni">${ic('tag')}</span><div class="t"><b>Categories</b><small>Name, photo, offer and order</small></div><span class="muted">›</span></a><a class="row" href="#import"><span class="ni">${ic('sheet')}</span><div class="t"><b>Excel import / export</b><small>Add items from Excel or download your list</small></div><span class="muted">›</span></a></div>
<div class="box"><b>Categories</b><div class="list mt8">${ME.cats.map((c) => `<div class="row"><span>${esc(c.icon || '')}</span><div class="t"><b>${esc(c.name)}</b></div><button class="btn sm ghost" data-rcat="${esc(c.slug)}">Rename</button><button class="btn sm danger" data-dcat="${esc(c.slug)}">×</button></div>`).join('')}</div>
<form id="cf" class="inrow mt8"><input name="name" placeholder="New category name" maxlength="40"><button class="btn">Add</button></form></div>
<a class="btn sec full" href="#store">${ic('globe')} Online store settings (UPI, COD, delivery)</a>
<form id="pwf" class="box stack mt10"><b>Change password</b><input type="password" name="current" placeholder="Current password" autocomplete="current-password"><input type="password" name="password" placeholder="New password (6+)" autocomplete="new-password"><input type="password" name="confirm" placeholder="New password again" autocomplete="new-password"><button class="btn sec">Change password</button></form>
<p class="muted tiny">Login: ${esc(ME.user.mobile)} · Store link: ${esc(ME.store_url)}</p><button class="btn danger full" data-act="logout">Log out</button>`, { back: true });
    const lg = () => { const v = $('#shf').logo.value; $('#lg').innerHTML = (v ? `<div class="p"><img src="/img/${Number(v)}" alt=""><button type="button" data-rmlogo="1">×</button></div>` : '') + '<label class="add" for="lgf"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg><span>Shop logo</span></label>'; }; lg();
    $('#lg').addEventListener('click', (e) => { if (e.target.closest('[data-rmlogo]')) { $('#shf').logo.value = ''; lg(); } });
    $('#lgf').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { $('#shf').logo.value = await uploadPhoto(f); lg(); toast('Logo ready. Tap Save.'); } catch (x) { toast(x.message, true); } });
    const stampBox = (box, field, fileId, label, rmAttr) => { const render = () => { const v = $('#bdf')[field].value; $(box).innerHTML = (v ? `<div class="p"><img src="/img/${Number(v)}" alt=""><button type="button" ${rmAttr}="1">×</button></div>` : '') + `<label class="add" for="${fileId}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg><span>${label}</span></label>`; }; render();
      $(box).addEventListener('click', (e) => { if (e.target.closest('[' + rmAttr + ']')) { $('#bdf')[field].value = ''; render(); } });
      $('#' + fileId).addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { $('#bdf')[field].value = await uploadPhoto(f); render(); toast('Stamp ready. Tap Save.'); } catch (x) { toast(x.message, true); } }); };
    stampBox('#stmp', 'bill_stamp_img', 'stmpf', 'Round stamp', 'data-rmstmp');
    stampBox('#stmpr', 'bill_stamp_img_rect', 'stmprf', 'Rectangular stamp', 'data-rmstmpr');
    app.querySelectorAll('[data-scroll]').forEach((b) => b.addEventListener('click', () => { const t = document.getElementById(b.dataset.scroll); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    saveForm($('#shf')); saveForm($('#gstf')); saveForm($('#bdf')); saveForm($('#cnf')); saveForm($('#bkf')); saveForm($('#drf')); saveForm($('#clf'));
    $('#pinf').addEventListener('submit', async (e) => { e.preventDefault(); const er = $('#err', e.target); er.hidden = true; const pin = e.target.app_pin.value.trim(); if (!/^\d{4,8}$/.test(pin)) { er.textContent = 'PIN must be 4–8 digits'; er.hidden = false; return; }
      try { await api('settings', { method: 'PUT', body: { app_pin: pin } }); sessionStorage.setItem('dkPinOk', '1'); toast('PIN set ✓'); route(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    const pc = $('#pinClear'); if (pc) pc.addEventListener('click', async () => { if (!(await ask('Remove the app PIN?', 'Remove', true))) return; try { await api('settings', { method: 'PUT', body: { app_pin: '' } }); toast('PIN removed'); route(); } catch (x) { toast(x.message, true); } });
    $('#pushBtn').addEventListener('click', async () => { try { await enablePush(); toast('Phone alerts on ✓'); } catch (x) { toast(x.message, true); } });
    $('#updBtn').addEventListener('click', async () => { const out = $('#updOut'); out.textContent = 'Checking…'; try { const r = await api('me'); out.textContent = 'You are on the latest version (v' + (r.version || ME.version) + '). The app updates itself when a new version comes.'; } catch (x) { out.textContent = x.message; } });
    act.bkjson = () => downloadBackup('json').catch((x) => toast(x.message, true)); act.bkxls = () => downloadBackup('xlsx').catch((x) => toast(x.message, true));
    $('#cf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('cats', { method: 'POST', body: { name: e.target.name.value } }); ME = await api('me'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-rcat]').forEach((b) => b.addEventListener('click', async () => { const n = prompt('New name'); if (!n) return; try { await api('cats/' + b.dataset.rcat, { method: 'PUT', body: { name: n } }); ME = await api('me'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-dcat]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Delete this category?', 'Delete', true))) return; try { await api('cats/' + b.dataset.dcat, { method: 'DELETE' }); ME = await api('me'); route(); } catch (x) { toast(x.message, true); } }));
    $('#pwf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('password', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) }); toast('Password changed'); e.target.reset(); } catch (x) { toast(x.message, true); } });
  }
  // ---------------------------------------------------------------- v1.6: Dokanly Premium + small house ads (free shops only)
  function fd(t) { return t ? d8(t).split('-').reverse().join('/') : ''; }
  function adCard(ad, closeAct) {
    return `<div class="adc"><a href="${esc(ad.go)}" rel="noopener sponsored"${ad.ext ? ' target="_blank"' : ''}>${ad.image ? `<img src="/img/${Number(ad.image)}" alt="" loading="lazy">` : `<span class="adi">${ic('star')}</span>`}<span class="adt"><b>${esc(ad.title)}</b>${ad.body ? `<small>${esc(ad.body)}</small>` : ''}</span></a><i class="adl">Ad</i>${closeAct ? `<button type="button" class="x" data-act="${closeAct}" aria-label="Hide ad">${ic('x')}</button>` : ''}</div>`;
  }
  async function vPremium() {
    frame('premium', 'Dokanly Premium', SK, { back: true }); const g = GEN;
    const r = await api('premium'); if (g !== GEN) return; const P = r.plan; let plan = 'month';
    const last = r.requests[0]; const pending = last && last.status === 'pending';
    const status = P.owner ? `<div class="pstat on">${ic('star')}<div><b>Platform owner</b><small>Your shop has every Premium feature.</small></div></div>`
      : P.premium ? `<div class="pstat on">${ic('star')}<div><b>Premium active</b><small>Valid till ${fd(P.until)} · ${P.days_left} day${P.days_left === 1 ? '' : 's'} left</small></div></div>`
      : `<div class="pstat">${ic('star')}<div><b>Free plan</b><small>${P.until ? 'Premium ended on ' + fd(P.until) : 'All billing & stock features are free. Premium removes ads.'}</small></div></div>`;
    const reqNote = pending ? `<p class="note">⏳ Payment sent (UTR ${esc(last.utr)}). Waiting for approval — usually within a day.</p>`
      : last && last.status === 'rejected' ? `<p class="note r">Last request was not approved${last.note ? ': ' + esc(last.note) : ''}. Check the UTR and try again.</p>`
      : last && last.status === 'approved' && P.premium ? `<p class="note g">✓ Payment approved on ${fd(last.decided_at)}. Thank you!</p>` : '';
    const ben = [['No ads', 'App and online store stay ad-free'], ['All store themes', 'Every store theme unlocked, including premium designs'], ['Hide “Made with Dokanly”', 'On bills and your online store'], ['Premium badge', 'Shown in your app']];
    const payBox = () => { const p = r.pay[plan]; return `<div class="seg pl" role="group" aria-label="Plan"><button type="button" data-act="pplan" data-p="month" class="${plan === 'month' ? 'on' : ''}">Monthly<b>₹${r.price.month}</b></button><button type="button" data-act="pplan" data-p="year" class="${plan === 'year' ? 'on' : ''}">Yearly<b>₹${r.price.year}</b>${r.price.year < r.price.month * 12 ? `<small>Save ₹${Math.round(r.price.month * 12 - r.price.year)}</small>` : ''}</button></div>
<ol class="steps"><li><b>Pay ₹${p.amount}</b> to ${esc(r.upi_name || 'Dokanly')} (UPI: <span class="sel">${esc(r.upi)}</span>)<a class="btn full mt8" href="${esc(p.link)}">${ic('rupee')} Open UPI app to pay ₹${p.amount}</a><div class="qrbox center"><div class="qr">${p.qr}</div><small>Or scan from another phone</small></div></li>
<li><b>Type the 12-digit UTR</b> <small class="muted">(UPI app → payment → UTR / UPI Ref No.)</small><form id="pf" class="inrow mt8"><input name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit UTR" autocomplete="off" required><button class="btn">Submit</button></form><p id="perr" class="err" hidden></p></li></ol>`; };
    const draw = () => {
      app.querySelector('.pg').innerHTML = `${status}${reqNote}<div class="box"><b>What you get</b><ul class="ben">${ben.map(([a, b]) => `<li>${ic('check')}<span><b>${a}</b><small>${b}</small></span></li>`).join('')}</ul></div>
${P.owner ? '' : !r.open ? '<div class="box"><p class="muted m0">Premium payments are not open right now. Please check again later.</p></div>' : pending ? '' : `<div class="box stack"><b>${P.premium ? 'Renew / extend Premium' : 'Get Premium'}</b>${payBox()}</div>`}
<p class="tiny muted">Payment goes to the Dokanly owner by UPI. After checking it he turns on Premium for your shop. Your customers' payments always go straight to your own UPI — Dokanly never holds your money.</p>`;
      const f = $('#pf'); if (f) f.addEventListener('submit', async (e) => { e.preventDefault(); const er = $('#perr'); er.hidden = true; const utr = f.utr.value.replace(/\s/g, '');
        if (!/^\d{12}$/.test(utr)) { er.textContent = 'UTR must be exactly 12 digits'; er.hidden = false; return; }
        try { await api('premium', { method: 'POST', body: { plan, utr } }); toast('Sent ✓ Waiting for approval'); route(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
    };
    act.pplan = (b) => { plan = b.dataset.p; draw(); };
    draw();
  }
  // ---------------------------------------------------------------- v1.21: coupons, staff, dead stock
  async function vCoupons() {
    frame('coupons', 'Coupons', SK, { back: true });
    const r = await api('coupons');
    const row = (c) => `<div class="box" data-cid="${c.id}"><div class="hd"><b class="sel">${esc(c.code)}</b><span class="pill ${c.active ? 'g' : 'r'}">${c.active ? 'Active' : 'Off'}</span></div>
<div class="tiny muted">${c.kind === 'ship' ? 'Free delivery' : c.kind === 'flat' ? rs(c.value) + ' off' : c.value + '% off'}${c.min_order ? ` · min order ${rs(c.min_order)}` : ''}${c.expires_at ? ` · till ${fd(c.expires_at)}` : ''} · used ${c.used_count} time${c.used_count === 1 ? '' : 's'}</div>
<div class="btns mt8"><button class="btn sm sec" data-ctgl="${c.id}">${c.active ? 'Turn off' : 'Turn on'}</button><button class="btn sm ghost" data-cedit="${c.id}">Edit</button><button class="btn sm ghost danger-t" data-cdel="${c.id}">Delete</button></div></div>`;
    frame('coupons', 'Coupons', `<p class="muted">Offer codes for your online store. Customers type the code at checkout (example: EID10).</p>
<details class="box" id="cnew"><summary><b>＋ New coupon</b></summary><form id="cf2" class="stack mt10">
<label>Coupon code<input name="code" maxlength="20" placeholder="EID10" required style="text-transform:uppercase"></label>
<div class="g2"><label>Discount type<select name="kind"><option value="percent">Percent %</option><option value="flat">Flat ₹</option><option value="ship">Free delivery</option></select></label><label>Discount value<input name="value" inputmode="decimal" placeholder="10 (not needed for free delivery)"></label></div>
<div class="g2"><label>Minimum order ₹<input name="min_order" inputmode="decimal" placeholder="0"></label><label>Last date (optional)<input name="expires" type="date"></label></div>
<p id="err" class="err" hidden></p><button class="btn full">Create coupon</button></form></details>
<div id="clist">${r.coupons.length ? r.coupons.map(row).join('') : emptyBox(ic('tag'), 'No coupons yet. Make your first offer code above.')}</div>`, { back: true });
    const save = async (body, id) => { try { await api(id ? 'coupons/' + id : 'coupons', { method: id ? 'PUT' : 'POST', body }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } };
    $('#cf2').addEventListener('submit', async (e) => { e.preventDefault(); const b = Object.fromEntries(new FormData(e.target).entries()); b.code = String(b.code || '').trim().toUpperCase(); if (b.kind === 'ship') b.value = 0; else if (!(Number(b.value) > 0)) { toast('Write the discount value', true); return; } save(b, 0); });
    app.querySelectorAll('[data-ctgl]').forEach((b) => b.addEventListener('click', () => { const c = r.coupons.find((x) => x.id === Number(b.dataset.ctgl)); save({ code: c.code, kind: c.kind, value: c.value, min_order: c.min_order, expires: c.expires_at ? d8(c.expires_at) : '', active: c.active ? 0 : 1 }, c.id); }));
    app.querySelectorAll('[data-cdel]').forEach((b) => b.addEventListener('click', async () => { const c = r.coupons.find((x) => x.id === Number(b.dataset.cdel)); if (!(await ask(`Delete coupon ${c.code}? Customers will not be able to use it.`, 'Delete', true))) return;
      try { await api('coupons/' + c.id, { method: 'DELETE' }); toast('Coupon deleted'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-cedit]').forEach((b) => b.addEventListener('click', () => { const c = r.coupons.find((x) => x.id === Number(b.dataset.cedit)); const d = $('#cnew'); d.open = true; const f = $('#cf2');
      f.code.value = c.code; f.kind.value = c.kind; f.value.value = c.value; f.min_order.value = c.min_order || ''; f.expires.value = c.expires_at ? d8(c.expires_at) : '';
      f.querySelector('button').textContent = 'Save changes'; f.onsubmit = (e) => { e.preventDefault(); const nb = Object.fromEntries(new FormData(f).entries()); nb.code = String(nb.code || '').trim().toUpperCase(); nb.active = c.active ? 1 : 0; save(nb, c.id); };
      d.scrollIntoView({ behavior: 'smooth' }); }));
  }
  async function vStaff(month) {
    frame('staff', 'Staff & salary', SK, { back: true });
    const r = await api('staff' + (month ? '?month=' + month : '')); month = r.month; const today = r.today;
    const comm = await api('staff/commission?month=' + month).catch(() => ({ staff: [] }));
    const commOf = (id) => (comm.staff || []).find((x) => x.id === id) || {};
    const card = (s) => { const cm = commOf(s.id); return `<div class="box" data-sid="${s.id}"><div class="hd"><b>${esc(s.name)}</b>${s.active ? '' : '<span class="pill r">Inactive</span>'}</div>
<div class="tiny muted">${s.phone ? esc(s.phone) + ' · ' : ''}Salary ${rs(s.monthly_salary)}/month${s.salary_date ? ' · pay on day ' + s.salary_date : ''}${s.id_card_no ? ' · ID ' + esc(s.id_card_no) : ''}</div>
${s.photo_id || s.login_photo ? `<div class="photos mt6"><div class="p"><img src="/img/${Number(s.login_photo || s.photo_id)}" alt=""></div></div>` : ''}
<div class="attb mt8"><button type="button" class="btn ${s.today_present === true ? 'green' : 'ghost'}" data-att="1">Present today</button><button type="button" class="btn ${s.today_present === false ? 'danger' : 'ghost'}" data-att="0">Absent today</button></div>
<div class="btns mt6"><button type="button" class="btn sm sec" data-attv2="1">📷 Attendance with photo</button>${s.today_in ? `<span class="tiny muted">In ${fdt(s.today_in)}${s.today_out ? ' · Out ' + fdt(s.today_out) : ''}</span>` : ''}</div>
<div class="bdl mt8"><span>Present in ${month}</span><span>${s.present_days} days</span></div><div class="bdl"><span>Salary paid</span><span>${rs(s.paid)}</span></div><div class="bdl"><span><b>Due</b></span><span><b class="${s.due > 0 ? 'bad' : 'ok'}">${rs(s.due)}</b></span></div>
${cm.sold !== undefined ? `<div class="bdl"><span>Sold this month</span><span>${rs(cm.sold)} · ${cm.bills || 0} bills</span></div><div class="bdl"><span>Commission (${s.commission_pct || 0}%)</span><span>${rs(cm.commission || 0)}</span></div>${cm.target_pct !== null && cm.target_pct !== undefined ? `<div class="tbar"><i style="width:${cm.target_pct}%"></i></div><div class="tiny muted">Target ${rs(s.target)} · ${cm.target_pct}% done</div>` : ''}` : ''}
${s.payments.length ? `<div class="tiny muted mt6">${s.payments.map((p) => `${fd(p.paid_at)}: ${rs(p.amount)}${p.note ? ' · ' + esc(p.note) : ''}`).join('<br>')}</div>` : ''}
<div class="btns mt8"><button type="button" class="btn sm sec" data-idcard="${s.id}">🪪 ID card</button><button type="button" class="btn sm sec" data-slip="${s.id}">🧾 Salary slip</button></div>
<details class="mt8"><summary><b>Pay salary</b></summary><form class="stack mt8 payf"><div class="inrow"><input name="amount" inputmode="decimal" value="${s.due || ''}" placeholder="Amount ₹" required><button class="btn">Mark paid</button></div><input name="note" placeholder="Note (optional)" maxlength="120"></form></details>
<details class="mt6"><summary>Edit staff</summary><form class="stack mt8 edf"><input name="name" value="${esc(s.name)}" maxlength="80" required><input name="phone" value="${esc(s.phone)}" inputmode="numeric" maxlength="14" placeholder="Phone (optional)"><label>Monthly salary ₹<input name="monthly_salary" inputmode="decimal" value="${s.monthly_salary}"></label>
<label class="chk"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> Active (works here now)</label><button class="btn sec">Save</button></form></details>
<details class="mt6"><summary>Target, commission & documents</summary><form class="stack mt8 exf">
<div class="g2"><label>Monthly target ₹<input name="target" inputmode="decimal" value="${s.target || ''}"></label><label>Commission %<input name="commission_pct" inputmode="decimal" value="${s.commission_pct || ''}"></label></div>
<div class="g2"><label>Incentive ₹<input name="incentive" inputmode="decimal" value="${s.incentive || ''}"></label><label>Salary date (1–28)<input name="salary_date" inputmode="numeric" value="${s.salary_date || ''}"></label></div>
<div class="g2"><label>Leave days<input name="leave_days" inputmode="numeric" value="${s.leave_days || ''}"></label><label>Overtime hours<input name="overtime_hours" inputmode="decimal" value="${s.overtime_hours || ''}"></label></div>
<label>ID card number<input name="id_card_no" value="${esc(s.id_card_no || '')}" maxlength="30"></label>
<label>Documents note (Aadhaar etc. — numbers only if you wish)<textarea name="doc_note" rows="2" maxlength="300">${esc((() => { try { return JSON.parse(s.doc_json || '{}').note || ''; } catch (_) { return ''; } })())}</textarea></label>
<label class="chk"><input type="checkbox" name="fingerprint_on" ${s.fingerprint_on ? 'checked' : ''}> Fingerprint attendance (uses PIN + photo + location on phone)</label>
<button class="btn sec">Save extra details</button></form>
<form class="stack mt8 pinf"><label>Staff login PIN ${s.pin_set ? '(set — enter to change)' : ''}<input name="pin" inputmode="numeric" maxlength="8" type="password" autocomplete="new-password"></label><label>Staff photo<input type="file" class="pinphoto" accept="image/*"></label><button class="btn ghost">Set staff PIN</button></form></details></div>`; };
    frame('staff', 'Staff & salary', `<form id="mform" class="sbar"><input type="month" id="mth" value="${month}"><button class="btn sec">Show</button><button type="button" class="btn ghost" id="attCsv">Attendance CSV</button></form>
<details class="box"><summary><b>＋ Add staff</b></summary><form id="nsf" class="stack mt10"><input name="name" placeholder="Staff name" maxlength="80" required><input name="phone" placeholder="Phone (optional)" inputmode="numeric" maxlength="14"><label>Monthly salary ₹<input name="monthly_salary" inputmode="decimal" placeholder="8000"></label><p id="err" class="err" hidden></p><button class="btn full">Add staff</button></form></details>
${r.staff.length ? r.staff.map(card).join('') : emptyBox(ic('cal'), 'No staff yet. Add your first staff member above.')}`, { back: true });
    $('#mform').addEventListener('submit', (e) => { e.preventDefault(); location.hash = '#staff/' + $('#mth').value; });
    $('#attCsv').addEventListener('click', () => { const rows = [['Staff', 'Month', 'Present days', 'Salary', 'Paid', 'Due']].concat(r.staff.map((x) => [x.name, month, x.present_days, x.monthly_salary, x.paid, x.due])); const csv = rows.map((x) => x.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'attendance-' + month + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
    $('#nsf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('staff', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) }); toast('Staff added ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-sid]').forEach((box) => { const id = Number(box.dataset.sid); const st = r.staff.find((x) => x.id === id);
      box.querySelectorAll('[data-att]').forEach((b) => b.addEventListener('click', async () => { try { await api('attendance', { method: 'POST', body: { staff_id: id, day: today, present: b.dataset.att === '1' } }); toast(b.dataset.att === '1' ? 'Marked present ✓' : 'Marked absent'); route(); } catch (x) { toast(x.message, true); } }));
      box.querySelector('[data-attv2]').addEventListener('click', async () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'user'; inp.onchange = async () => { try { let photo_id = null; if (inp.files[0]) photo_id = await uploadPhoto(inp.files[0]); let lat = null, lng = null; try { const pos = await new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { timeout: 4000 }) : no(new Error('no'))); lat = pos.coords.latitude; lng = pos.coords.longitude; } catch (_) {} const x = await api('staff/attendance-v2', { method: 'POST', body: { staff_id: id, photo_id, lat, lng } }); toast(x.action === 'out' ? 'Checked out ✓' : 'Checked in ✓'); route(); } catch (x) { toast(x.message, true); } }; inp.click(); });
      box.querySelector('[data-idcard]').addEventListener('click', () => printHtml('Staff ID card', `<div class="idcard"><h2>${esc(ME.shop.name)}</h2><p><b>${esc(st.name)}</b></p><p>ID: ${esc(st.id_card_no || 'DK-' + st.id)}</p><p>${esc(st.phone || '')}</p><p class="tiny">Staff ID card · Dokanly</p></div>`));
      box.querySelector('[data-slip]').addEventListener('click', () => { const cm = commOf(id); printHtml('Salary slip', `<p>Shop: <b>${esc(ME.shop.name)}</b> · Month: ${month}</p><p>Staff: <b>${esc(st.name)}</b></p><table><tr><td>Monthly salary</td><td class="n">${rs(st.monthly_salary)}</td></tr><tr><td>Present days</td><td class="n">${st.present_days}</td></tr><tr><td>Commission</td><td class="n">${rs(cm.commission || 0)}</td></tr><tr><td>Incentive</td><td class="n">${rs(st.incentive || 0)}</td></tr><tr><td>Paid</td><td class="n">${rs(st.paid)}</td></tr><tr><td><b>Due</b></td><td class="n"><b>${rs(st.due)}</b></td></tr></table>${st.payments.length ? `<p>${st.payments.map((x) => fd(x.paid_at) + ': ' + rs(x.amount)).join('<br>')}</p>` : ''}`); });
      const pf = box.querySelector('.payf'); pf.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('salary', { method: 'POST', body: { ...Object.fromEntries(new FormData(pf).entries()), staff_id: id, month } }); toast(`Paid ✓ Due now ${rs(x.due)}`); route(); } catch (x) { toast(x.message, true); } });
      const ef = box.querySelector('.edf'); ef.addEventListener('submit', async (e) => { e.preventDefault(); const b = Object.fromEntries(new FormData(ef).entries()); b.active = ef.querySelector('[name=active]').checked ? 1 : 0;
        try { await api('staff/' + id, { method: 'PUT', body: b }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } });
      const xf = box.querySelector('.exf'); xf.addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(xf); b.fingerprint_on = xf.fingerprint_on.checked ? 1 : 0; b.doc_json = { note: b.doc_note || '' }; delete b.doc_note;
        try { await api('staff/' + id + '/extra', { method: 'PUT', body: b }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } });
      const nf = box.querySelector('.pinf'); nf.addEventListener('submit', async (e) => { e.preventDefault(); try { let photo_id = null; const f = nf.querySelector('.pinphoto').files[0]; if (f) photo_id = await uploadPhoto(f); await api('staff/' + id + '/pin', { method: 'POST', body: { pin: nf.pin.value, photo_id } }); toast('Staff PIN set ✓'); route(); } catch (x) { toast(x.message, true); } });
    });
  }
  async function vDeadStock(days) {
    days = [30, 60, 90].includes(Number(days)) ? Number(days) : 30;
    const paint = (r) => {
      frame('deadstock', 'Dead stock', `<div class="tabs">${[30, 60, 90].map((d) => `<a href="#deadstock/${d}" class="${d === days ? 'on' : ''}">No sale ${d} days</a>`).join('')}</div>
<div class="kc w"><small>${r.count} items not sold in ${days} days · money stuck (at buy price)</small><b>${rs(r.total_stuck)}</b></div>
${r.count ? `<div class="list">${r.items.map((x) => `<div class="row"><a class="t" href="#item/${x.id}"><b>${esc(x.name)}</b><small>${x.stock} pcs · buy ${rs(x.buy_price)} · sell ${rs(x.sell_price)} · ${x.last_sold_at ? 'last sold ' + fd(x.last_sold_at) : 'never sold'} · ${x.days_idle} days</small></a><div class="v"><b>${rs(x.stuck)}</b><br><button class="btn sm sec" data-dsdisc="${x.id}">Put ${Math.max(1, Number(ME.settings.dead_off_pct) || 15)}% OFF</button></div></div>`).join('')}</div><p class="tiny muted">“Put OFF” starts a 14-day sale on that item (your normal price stays). Change the % in Settings → Store features.</p>` : emptyBox(ic('box'), 'No dead stock. Everything is selling 👍')}`, { back: true });
      app.querySelectorAll('[data-dsdisc]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; try { const x = await api('items/deadstock-discount', { method: 'POST', body: { product_id: Number(b.dataset.dsdisc) } }); toast('Sale started: ' + x.pct + '% OFF for 14 days ✓'); } catch (e) { toast(e.message, true); b.disabled = false; } })); };
    if (sget('deadstock:' + days) === undefined) frame('deadstock', 'Dead stock', SK, { back: true });
    await swr('deadstock:' + days, 'deadstock?days=' + days, paint);
  }
  async function vCarts() {
    frame('carts', 'Abandoned carts', SK, { back: true });
    const d = await api('abandoned-carts');
    frame('carts', 'Abandoned carts', `<p class="tiny muted">Customers who left items in the cart. Tap WhatsApp to send a reminder yourself — nothing is sent automatically. Push reminders go automatically when the reminder is ON in Store features.</p>${d.carts.length ? `<div class="list">${d.carts.map((x) => `<div class="row"><div class="t"><b>${esc(x.phone || 'Guest')}</b><small>${esc(x.items.join(', '))} · ${rs(x.total)} · ${fdt(x.updated_at)}${x.reminded ? ' · push sent' : ''}</small></div>${x.phone ? `<a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/91${esc(String(x.phone).replace(/\D/g, '').slice(-10))}?text=${encodeURIComponent('Namaste! Your cart at ' + ME.shop.name + ' is waiting: ' + x.items.join(', ') + ' (' + rs(x.total) + '). Order here: ' + ME.store_url + '/cart')}">WhatsApp</a>` : ''}</div>`).join('')}</div>` : emptyBox(ic('cart'), 'No abandoned carts. Good!')}`, { back: true });
  }
  function vMore() {
    const PL = ME.plan || {};
    const row = (r, i, t, sub) => `<a class="row" href="#${r}"><span class="ni">${ic(i)}</span><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><span class="muted">›</span></a>`;
    frame('more', 'More', `<h2 class="h">Business setup</h2><div class="list">
${row('settings', 'gear', 'Business Profile', 'Shop name, address, logo')}
${row('settings', 'sheet', 'GST Setup', 'GSTIN, tax rate, invoice')}
${row('settings', 'print', 'Print Setup', 'Bill size, note, prefix')}
${row('store/design', 'palette', 'Store Theme', 'Online store look')}
${row('apps', 'star', 'App Store Settings', 'Store apps on/off')}</div>
<h2 class="h">Data &amp; safety</h2><div class="list">
${row('import', 'sheet', 'Import / Export', 'Excel items in and out')}
${row('backup', 'download', 'Backup &amp; Drive', 'Save and restore your data')}
${row('staff', 'shield', 'Staff &amp; Security', 'Staff, PIN, permissions')}
${row('bin', 'trash', 'Recycle Bin', 'Deleted items and bills')}
${row('activity', 'clock', 'Activity Log', 'Who changed what')}
${row('companies', 'box', 'Companies', 'Brands you sell')}
${row('cats', 'tag', 'Categories', 'Item categories')}</div>
${ME.user.is_platform ? `<h2 class="h">Owner Admin</h2><div class="list"><a class="row" href="/owner"><span class="ni">${ic('shield')}</span><div class="t"><b>Platform panel</b><small>App prices, approvals, payment UPI</small></div><span class="muted">›</span></a></div>` : ''}
<div id="mad"></div><p class="dkv"><img src="/icon.svg" alt="" width="20" height="20"><span><b>Dokanly</b> · Billing, stock &amp; online shop${ME.version ? ' · v' + esc(ME.version) : ''}</span>${PL.premium ? ' <span class="pill prem">★ Premium</span>' : ''}</p>
${deferredInstall ? '<p><button class="btn sec full" data-act="install">Install app on this phone</button></p>' : ''}<p><button class="btn danger full" data-act="logout">Log out</button></p>`);
    if (!PL.premium) { const g0 = GEN; api('ads?place=bottom').then((x) => { const el = $('#mad'); if (g0 === GEN && x.ad && el) el.innerHTML = adCard(x.ad, ''); }).catch(() => {}); }
  }

  // ---------------------------------------------------------------- invite shopkeepers (referral link, WhatsApp, QR; tracking only)
  async function qrLib() { if (!window.qrcode) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/qr.js'; s.onload = ok; s.onerror = () => no(new Error('QR tool did not load. Check internet.')); document.head.appendChild(s); }); return window.qrcode; }
  async function vInvite() {
    frame('invite', 'Invite shopkeepers', SK, { back: true }); const g = GEN;
    const r = await api('referrals'); if (g !== GEN) return;
    const msg = `Free billing + stock + online dokan app — Dokanly. Bill, stock, barcode ar nijer online shop, sob free. Join with my link: ${r.link}`;
    const list = r.shops.length ? `<div class="list">${r.shops.map((x) => `<div class="row"><span class="ni">${ic('globe')}</span><div class="t"><b>${esc(x.name)}</b><small>Joined ${fdt(x.created_at).split(' ')[0]}</small></div></div>`).join('')}</div>`
      : `<p class="tiny muted m0">No shop has joined with your link yet. Share it in your WhatsApp groups or with nearby shops.</p>`;
    app.querySelector('.pg').innerHTML = `<div class="box stack inv"><div class="invh"><span class="ni">${ic('gift')}</span><div><b>Invite other shopkeepers</b><small>Dokanly is free for every shop. Share your link — shops that join with it show below.</small></div></div>
<div class="invlink"><input id="invl" readonly value="${esc(r.link)}" aria-label="Your invite link"><button type="button" class="btn sec" data-act="invcopy">${ic('copy')} Copy</button></div>
<a class="btn green full" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${ic('wa')} Share on WhatsApp</a>
<div class="qrbox"><div id="invqr" class="qr" role="img" aria-label="QR code of your invite link"></div><small>Shopkeepers can scan this to join</small></div>
<button type="button" class="btn sec full" data-act="invpng">${ic('download')} Download QR (PNG)</button></div>
<div class="box stack"><div class="thd"><b>Joined with your link</b><span class="pill b" id="invn">${r.count}</span></div>${list}</div>`;
    let Q = null;
    try { const qr = await qrLib(); if (g !== GEN) return; Q = qr(0, 'M'); Q.addData(r.link); Q.make();
      const n = Q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
      $('#invqr').innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111827"/></svg>`;
    } catch (x) { $('#invqr').innerHTML = `<p class="tiny muted">${esc(x.message)}</p>`; }
    act.invcopy = () => { const i = $('#invl'); const done = () => toast('Link copied ✓');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.link).then(done, () => { i.select(); document.execCommand('copy'); done(); }); else { i.select(); document.execCommand('copy'); done(); } };
    act.invpng = () => {
      if (!Q) return toast('QR not ready yet', true);
      const n = Q.getModuleCount(), W = 720, s = Math.floor(560 / (n + 8)), qw = s * (n + 8), H = qw + 250, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#ff7a00'; x.fillRect(0, 0, W, 14);
      x.textAlign = 'center'; x.fillStyle = '#111827'; x.font = 'bold 40px system-ui, sans-serif'; x.fillText('Dokanly', W / 2, 74); x.fillStyle = '#4b5563'; x.font = '24px system-ui, sans-serif'; x.fillText('Free billing • stock • online shop', W / 2, 110);
      const ox = (W - qw) / 2, oy = 130; x.fillStyle = '#111827'; for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) if (Q.isDark(yy, xx)) x.fillRect(ox + (xx + 4) * s, oy + (yy + 4) * s, s, s);
      x.fillStyle = '#111827'; x.font = 'bold 26px system-ui, sans-serif'; x.fillText('Scan to join · Invited by ' + ME.shop.name.slice(0, 28), W / 2, oy + qw + 44); x.fillStyle = '#1a56db'; x.font = '22px system-ui, sans-serif'; x.fillText(r.link, W / 2, oy + qw + 84);
      c.toBlob((b) => { if (!b) return toast('Could not make the image', true); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'dokanly-invite-' + ME.shop.slug + '.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 4000); toast('QR downloaded ✓'); }, 'image/png');
    };
  }

  // ---------------------------------------------------------------- data safety: backup, recycle bin, activity
  async function downloadBackup(kind) {
    toast('Preparing backup…');
    let r; try { r = await fetch('/api/app/backup', { credentials: 'same-origin' }); } catch (_) { return toast('No internet. Please try again.', true); }
    if (!r.ok) return toast('Backup failed. Please try again.', true);
    const j = await r.json(); const day = new Date(Date.now() + IST).toISOString().slice(0, 10); const name = 'bagbulshops-' + ME.shop.slug + '-' + day;
    if (kind === 'json') { const url = URL.createObjectURL(new Blob([JSON.stringify(j)], { type: 'application/json' })); const el = document.createElement('a'); el.href = url; el.download = name + '.json'; document.body.appendChild(el); el.click(); setTimeout(() => { URL.revokeObjectURL(url); el.remove(); }, 4000); return toast('Backup downloaded ✓'); }
    const X = await xlsx(); const T = j.tables; const wb = X.utils.book_new(); const pname = Object.fromEntries(T.parties.map((p) => [p.id, p.name || p.phone || '']));
    const dt = (t) => (t ? fdt(t) : '');
    const add = (rows, nm) => X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows.length ? rows : [{ '': 'No data' }]), nm);
    add(T.products.map((p) => ({ ID: p.id, Name: p.name, Category: catName(p.category), 'Buy price': p.buy_price, 'Sell price': p.sell_price, MRP: p.mrp, Stock: p.stock, 'Low stock level': p.low_stock, Barcode: p.barcode || p.deleted_barcode || '', SKU: p.sku || '', 'In Recycle bin': p.deleted ? 'Yes' : '' })), 'Items');
    add(T.bills.filter((b) => b.status !== 'pending').map((b) => ({ 'Bill no': b.no, Date: dt(b.created_at), Customer: b.customer_name || '', Phone: b.phone || '', Subtotal: b.subtotal, Discount: b.discount, Total: b.total, Mode: b.pay_mode, Paid: b.paid, Due: b.due, Status: b.deleted_at ? 'In Recycle bin' : b.status === 'void' ? 'Cancelled' : 'OK' })), 'Bills');
    const bno = Object.fromEntries(T.bills.map((b) => [b.id, b.no]));
    add(T.bill_items.map((i) => ({ 'Bill no': bno[i.bill_id], Item: i.name, Qty: i.qty, Price: i.price, Amount: Math.round(i.qty * i.price * 100) / 100, 'Buy price': i.buy_price })), 'Bill items');
    const bal = {}; for (const l of T.ledger) bal[l.party_id] = Math.round(((bal[l.party_id] || 0) + l.amount) * 100) / 100;
    add(T.parties.map((p) => ({ ID: p.id, Type: p.type, Name: p.name || '', Phone: p.phone || '', Balance: bal[p.id] || 0 })), 'Parties');
    add(T.ledger.map((l) => ({ Date: dt(l.at), Party: pname[l.party_id] || '', Amount: l.amount, Kind: l.kind, Note: l.note || '' })), 'Udhaar ledger');
    add(T.orders.map((o) => ({ 'Order no': o.no, Date: dt(o.created_at), Name: o.name, Phone: o.phone, City: o.city, State: o.state, Total: o.total, Payment: o.pay_method, Status: o.status })), 'Online orders');
    saveBook(X, wb, name + '.xlsx'); toast('Excel downloaded ✓');
  }
  async function vBin(tab) {
    tab = tab === 'items' ? 'items' : 'bills';
    frame('bin', 'Recycle bin', SK, { back: true });
    const r = await api('bin');
    const tabs = `<div class="seg"><a href="#bin/bills" class="${tab === 'bills' ? 'on' : ''}">Bills (${r.bills.length})</a><a href="#bin/items" class="${tab === 'items' ? 'on' : ''}">Items (${r.items.length})</a></div>`;
    const rows = tab === 'bills'
      ? (r.bills.length ? `<div class="list">${r.bills.map((b) => `<div class="row"><div class="t"><b>Bill #${b.no}${b.customer_name ? ' · ' + esc(b.customer_name) : ''}</b><small>${rs(b.total)} · ${fdt(b.created_at)}${b.status === 'void' ? ' · Cancelled' : ''}<br>Deleted ${fdt(b.deleted_at)}${b.deleted_by ? ' by ' + esc(b.deleted_by) : ''}</small></div><a class="btn sm ghost" href="#billview/${b.id}">View</a><button class="btn sm" data-rb="${b.id}">${ic('restore')} Restore</button></div>`).join('')}</div>` : emptyBox(ic('trash'), 'No deleted bills.'))
      : (r.items.length ? `<div class="list">${r.items.map((p) => `<div class="row"><div class="t"><b>${esc(p.name)}</b><small>${rs(p.sell_price)} · Stock ${p.stock}${p.deleted_at ? '<br>Deleted ' + fdt(p.deleted_at) : ''}</small></div><button class="btn sm" data-ri="${p.id}">${ic('restore')} Restore</button></div>`).join('')}</div>` : emptyBox(ic('trash'), 'No deleted items.'));
    frame('bin', 'Recycle bin', `${tabs}<p class="tiny muted">Deleted bills and items stay here. Nothing is erased. Restoring a bill takes its stock out again.</p>${rows}`, { back: true });
    app.querySelectorAll('[data-rb]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; try { await api('bills/' + b.dataset.rb + '/restore', { method: 'POST', body: {} }); toast('Bill restored ✓'); ITEMS = null; route(); } catch (x) { b.disabled = false; toast(x.message, true); } }));
    app.querySelectorAll('[data-ri]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; try { const x = await api('items/' + b.dataset.ri + '/restore', { method: 'POST', body: {} }); ITEMS = null; toast(x.barcode_changed ? 'Item restored with a new barcode' : 'Item restored ✓'); route(); } catch (x) { b.disabled = false; toast(x.message, true); } }));
  }
  const ACT_LABEL = { '': 'All', bill: 'Bills', item: 'Items', stock: 'Stock', settings: 'Settings', order: 'Orders', party: 'Payments', account: 'Account', backup: 'Backup' };
  const ACT_IC = { bill: 'receipt', item: 'box', stock: 'truck', settings: 'gear', order: 'cart', party: 'users', account: 'shield', backup: 'download' };
  async function vActivity(type) {
    type = ACT_LABEL[type] ? type : '';
    frame('activity', 'Activity log', SK, { back: true });
    const r = await api('activity' + (type ? '?type=' + type : ''));
    frame('activity', 'Activity log', `<div class="chips">${Object.entries(ACT_LABEL).map(([k, v]) => `<a class="chip ${k === type ? 'on' : ''}" href="#activity${k ? '/' + k : ''}">${v}</a>`).join('')}</div>
${r.rows.length ? `<div class="list">${r.rows.map((x) => `<div class="row act"><span class="ni">${ic(ACT_IC[x.type])}</span><div class="t"><b>${esc(x.summary)}</b><small>${fdt(x.at)} · ${esc(x.user_name || '')}</small></div></div>`).join('')}</div><p class="tiny muted center">Latest ${r.rows.length} entries</p>` : emptyBox(ic('clock'), 'Nothing here yet. Every bill, item change, stock-in and setting change will show here.')}`, { back: true });
  }
  // ---------------------------------------------------------------- online store design (Shopify-style)
  async function vDesign() {
    frame('store', 'Store design', SK, { back: true });
    const g = await api('design'); const all = await items();
    let D = JSON.parse(JSON.stringify(g.design)); const PG = { ...g.pages };
    const SEC = Object.fromEntries(g.sections);
    const FONT_LABEL = { system: 'Clean (default)', serif: 'Classic (serif)', rounded: 'Rounded' };
    const IC_LABEL = { truck: 'Delivery', shield: 'Original', rupee: 'Price', star: 'Star', refresh: 'Return', headset: 'Support' };
    const img = (id, cls) => id ? `<img class="${cls || ''}" src="/img/${Number(id)}" alt="">` : '';
    const draw = () => {
      const secRows = D.sections.map((s, i) => `<div class="row sec"><label class="chk"><input type="checkbox" data-son="${i}" ${s.on ? 'checked' : ''}> ${esc(SEC[s.id])}</label><button type="button" class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move up">${ic('up')}</button><button type="button" class="btn sm ghost" data-dn="${i}" ${i < D.sections.length - 1 ? '' : 'disabled'} aria-label="Move down">${ic('down')}</button></div>`).join('');
      const feat = D.featured.map((id) => all.find((p) => p.id === id)).filter(Boolean);
      const cur = (g.themes || []).find((t) => t.id === D.theme) || { name: 'Classic' };
      const locked = (id) => !(ME.plan && ME.plan.premium) && !(ME.free_themes || ['classic', 'minimal']).includes(id); const lockedNow = locked(D.theme); // grandfathered: a Premium theme applied before stays
      const thumb = (id) => `<div class="tthumb tt-${id}" aria-hidden="true"><i class="t1"></i><i class="t2"></i><i class="t3"></i><span class="tg"><i></i><i></i><i></i><i></i></span></div>`;
      app.querySelector('.pg').innerHTML = `<div class="box stack"><div class="thd"><b>Choose theme</b><span class="pill b">Now: ${esc(cur.name)}</span></div><p class="tiny muted m0">Each theme changes the whole look of your store. Colors and sections below still work on top.</p>
${lockedNow ? `<p class="note">${ic('star')} Your store uses <b>${esc(cur.name)}</b>, a Premium theme. It keeps working. To change to another Premium theme, <a href="#premium">get Premium</a>.</p>` : ''}
<div class="tgal">${(g.themes || []).map((t) => `<div class="tcard ${D.theme === t.id ? 'on' : ''}">${thumb(t.id)}<div class="tb"><b>${esc(t.name)}${D.theme === t.id ? ` <span class="tick">${ic('check')}</span>` : ''}</b><small>${esc(t.desc)}</small><div class="tbt"><a class="btn sm sec" href="${esc(ME.store_url)}?theme_preview=${t.id}" target="_blank" rel="noopener">${ic('eye')} Preview</a>${D.theme === t.id ? '<button type="button" class="btn sm ghost" disabled>Applied</button>' : locked(t.id) ? `<a class="btn sm prem" href="#premium">${ic('lock')} Premium</a>` : `<button type="button" class="btn sm" data-act="tapply" data-id="${t.id}">Apply</button>`}</div></div></div>`).join('')}</div></div>
<div class="dform"><div class="box"><div class="btns"><a class="btn sec" href="${esc(ME.store_url)}" target="_blank" rel="noopener">${ic('eye')} Live preview</a><button class="btn ghost" data-act="dreset">Reset to default</button></div><p class="tiny muted m0">Save first, then open Live preview to see changes.</p></div>
<div class="box stack"><b>Colors &amp; style</b>
<div class="swatches">${g.presets.map((c) => `<button type="button" class="sw ${D.color === c ? 'on' : ''}" data-color="${c}" aria-label="Color ${c}"><i class="c-${c.slice(1)}"></i></button>`).join('')}<label class="sw pick" aria-label="Pick any color"><input type="color" id="dcol" value="${esc(D.color)}"></label></div>
<div class="g2"><label>Header<select id="dhead"><option value="color">Brand color</option><option value="light">Light (white)</option><option value="dark">Dark</option></select></label><label>Font<select id="dfont">${g.fonts.map((f) => `<option value="${f}">${FONT_LABEL[f] || f}</option>`).join('')}</select></label></div>
<label>Buttons<select id="dbtn"><option value="rounded">Rounded</option><option value="square">Square</option><option value="pill">Pill</option></select></label>
<div class="g2 icons"><div><span class="lbl">Favicon (small icon on browser tab)</span><div class="photos">${D.favicon ? `<div class="p">${img(D.favicon)}<button type="button" data-rmfav="1" aria-label="Remove">×</button></div>` : ''}<label class="add" for="favf">${ic('plus')}<span>Upload</span></label></div><input type="file" id="favf" accept="image/*" hidden></div>
<div><span class="lbl">Logo</span><p class="tiny muted m0">Change logo in <a href="#settings">Settings</a>.</p></div></div>
<label class="chk"><input type="checkbox" id="annon" ${D.announce_on ? 'checked' : ''}> Announcement bar on top</label><input id="ann" maxlength="140" value="${esc(D.announce)}" placeholder="e.g. Free delivery above ₹499 · COD available"></div>
<div class="box stack"><b>Home page sections</b><p class="tiny muted m0">Tick to show. Use the arrows to change the order.</p><div class="list">${secRows}</div></div>
<div class="box stack"><b>Banner slider</b> <span class="tiny muted">(up to 5 wide photos, 1200×500 looks best)</span>
${D.banners.map((b, i) => `<div class="row ban">${img(b.img, 'bimg')}<input data-blink="${i}" value="${esc(b.link)}" placeholder="Link (optional) e.g. ${esc('/s/' + ME.shop.slug + '/c/chargers')}"><button type="button" class="btn sm ghost" data-bdel="${i}" aria-label="Remove">${ic('trash')}</button></div>`).join('')}
${D.banners.length < 5 ? `<label class="btn sec" for="banf">${ic('plus')} Add banner photo</label><input type="file" id="banf" accept="image/*" hidden>` : ''}</div>
<div class="box stack"><b>Featured products</b>${feat.length ? `<div class="list">${feat.map((p) => `<div class="row"><div class="t"><b>${esc(p.name)}</b><small>${rs(p.sell_price)}</small></div><button type="button" class="btn sm ghost" data-fdel="${p.id}" aria-label="Remove">${ic('trash')}</button></div>`).join('')}</div>` : '<p class="tiny muted m0">No featured products yet.</p>'}
${D.featured.length < 12 ? `<select id="fadd"><option value="">＋ Add a product…</option>${all.filter((p) => !D.featured.includes(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>` : ''}</div>
<div class="box stack"><b>Offer strip</b><input id="oft" maxlength="60" value="${esc(D.offer.title)}" placeholder="Title e.g. Diwali Sale"><input id="ofx" maxlength="140" value="${esc(D.offer.text)}" placeholder="Text e.g. Up to 50% off on earbuds"><input id="ofl" value="${esc(D.offer.link)}" placeholder="Link (optional)"></div>
<div class="box stack"><b>Theme texts</b><p class="tiny muted m0">Used by the Fashion, Grocery and Food themes on your store home. Leave a box empty to use the theme's own wording.</p>
<label>Hero headline<input id="thh" maxlength="60" value="${esc(D.hero_headline || '')}" placeholder="e.g. The Winter Edit"></label>
<label>Hero line below headline<input id="ths" maxlength="120" value="${esc(D.hero_sub || '')}" placeholder="e.g. Jackets & sweaters, up to 40% off"></label>
<label>Hero button text<input id="thb" maxlength="24" value="${esc(D.hero_btn || '')}" placeholder="e.g. SHOP NOW"></label>
<label>Delivery line (Grocery / Food)<input id="thd" maxlength="60" value="${esc(D.delivery_text || '')}" placeholder="e.g. ⚡ 30 minutes"></label>
<label>Sale banner (Grocery)<input id="thsale" maxlength="60" value="${esc(D.sale_text || '')}" placeholder="e.g. BIG SALE"></label>
<label>Kitchen name (Food)<input id="thkn" maxlength="60" value="${esc(D.kitchen_name || '')}" placeholder="e.g. Bagbul Kitchen"></label>
<label>Kitchen note (Food)<input id="thkno" maxlength="140" value="${esc(D.kitchen_note || '')}" placeholder="e.g. Fresh & hot, made to order"></label></div>
<div class="box stack"><b>Why buy from us</b>${D.why.map((w, i) => `<div class="why3"><select data-wic="${i}">${g.icons.map((x) => `<option value="${x}" ${w.icon === x ? 'selected' : ''}>${IC_LABEL[x] || x}</option>`).join('')}</select><input data-wt="${i}" maxlength="40" value="${esc(w.title)}" placeholder="Title"><input data-wx="${i}" maxlength="100" value="${esc(w.text)}" placeholder="Short line"></div>`).join('')}</div>
<div class="box stack"><b>Customer reviews</b>${D.reviews.map((r, i) => `<div class="rev"><div class="g2"><input data-rn="${i}" maxlength="40" value="${esc(r.name)}" placeholder="Customer name"><select data-rs="${i}">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${r.stars === n ? 'selected' : ''}>${'★'.repeat(n)}</option>`).join('')}</select></div><textarea data-rt="${i}" maxlength="240" rows="2" placeholder="What they said">${esc(r.text)}</textarea><button type="button" class="btn sm ghost" data-rdel="${i}">${ic('trash')} Remove</button></div>`).join('')}
${D.reviews.length < 10 ? `<button type="button" class="btn sec" data-act="radd">${ic('plus')} Add review</button>` : ''}</div>
<div class="box stack"><b>Footer social links</b><input id="sfb" value="${esc(D.social.facebook)}" placeholder="Facebook page link"><input id="sig" value="${esc(D.social.instagram)}" placeholder="Instagram link"><input id="syt" value="${esc(D.social.youtube)}" placeholder="YouTube link"><p class="tiny muted m0">Address and phone come from Settings.</p></div>
<div class="box stack"><b>Pages (shown in footer)</b><p class="tiny muted m0">Plain text. Empty line = new paragraph, start a line with “- ” for a list, **bold**. Leave empty to hide.</p>${g.page_list.map(([id, t]) => `<label>${esc(t)}<textarea data-pg="${id}" rows="4" maxlength="8000">${esc(PG[id])}</textarea></label>`).join('')}</div>
<p id="derr" class="err" hidden></p><div class="savebar"><button class="btn full" data-act="dsave">Save store design</button></div></div>`;
      $('#dhead').value = D.header; $('#dfont').value = D.font; $('#dbtn').value = D.buttons;
    };
    const pull = () => { // copy form fields into D before redraw/save
      const v = (s) => { const e = $(s); return e ? e.value : ''; };
      D.header = v('#dhead') || D.header; D.font = v('#dfont') || D.font; D.buttons = v('#dbtn') || D.buttons; D.announce_on = !!($('#annon') || {}).checked; D.announce = v('#ann');
      D.offer = { title: v('#oft'), text: v('#ofx'), link: v('#ofl') }; D.social = { facebook: v('#sfb'), instagram: v('#sig'), youtube: v('#syt') };
      D.hero_headline = v('#thh'); D.hero_sub = v('#ths'); D.hero_btn = v('#thb'); D.delivery_text = v('#thd'); D.sale_text = v('#thsale'); D.kitchen_name = v('#thkn'); D.kitchen_note = v('#thkno');
      app.querySelectorAll('[data-son]').forEach((c) => { D.sections[+c.dataset.son].on = c.checked; });
      app.querySelectorAll('[data-blink]').forEach((c) => { D.banners[+c.dataset.blink].link = c.value; });
      app.querySelectorAll('[data-wic]').forEach((c) => { const i = +c.dataset.wic; D.why[i] = { icon: c.value, title: v(`[data-wt="${i}"]`), text: v(`[data-wx="${i}"]`) }; });
      app.querySelectorAll('[data-rn]').forEach((c) => { const i = +c.dataset.rn; D.reviews[i] = { name: c.value, stars: +v(`[data-rs="${i}"]`), text: v(`[data-rt="${i}"]`) }; });
      app.querySelectorAll('[data-pg]').forEach((c) => { PG[c.dataset.pg] = c.value; });
    };
    const redraw = () => { pull(); draw(); };
    draw();
    app.querySelector('.pg').addEventListener('click', (e) => {
      const t = e.target.closest('button,[data-color]'); if (!t) return;
      if (t.dataset.color) { pull(); D.color = t.dataset.color; draw(); }
      else if (t.dataset.up) { pull(); const i = +t.dataset.up; [D.sections[i - 1], D.sections[i]] = [D.sections[i], D.sections[i - 1]]; draw(); }
      else if (t.dataset.dn) { pull(); const i = +t.dataset.dn; [D.sections[i + 1], D.sections[i]] = [D.sections[i], D.sections[i + 1]]; draw(); }
      else if (t.dataset.bdel) { pull(); D.banners.splice(+t.dataset.bdel, 1); draw(); }
      else if (t.dataset.fdel) { pull(); D.featured = D.featured.filter((x) => x !== +t.dataset.fdel); draw(); }
      else if (t.dataset.rdel) { pull(); D.reviews.splice(+t.dataset.rdel, 1); draw(); }
      else if (t.dataset.rmfav) { pull(); D.favicon = ''; draw(); }
    });
    app.querySelector('.pg').addEventListener('change', async (e) => {
      const t = e.target;
      if (t.id === 'dcol') { pull(); D.color = t.value; draw(); }
      else if (t.id === 'fadd' && t.value) { pull(); D.featured.push(+t.value); draw(); }
      else if ((t.id === 'banf' || t.id === 'favf') && t.files[0]) { try { toast('Uploading…'); const id = await uploadPhoto(t.files[0]); pull(); if (t.id === 'banf') D.banners.push({ img: id, link: '' }); else D.favicon = id; draw(); toast('Photo ready. Tap Save.'); } catch (x) { toast(x.message, true); } }
    });
    act.radd = () => { pull(); D.reviews.push({ name: '', text: '', stars: 5 }); draw(); };
    act.dreset = async () => { if (!(await ask('Reset theme and home sections to default? Your pages and products stay.', 'Reset', true))) return; try { D = (await api('design/reset', { method: 'POST', body: {} })).design; draw(); toast('Reset to default'); } catch (x) { toast(x.message, true); } };
    act.tapply = async (b) => { const id = b.dataset.id; const t = (g.themes || []).find((x) => x.id === id); if (!t) return; pull(); b.disabled = true; b.textContent = 'Applying…';
      try { const r = await api('design/theme', { method: 'PUT', body: { theme: id } }); D = { ...D, theme: r.design.theme, color: r.design.color, header: r.design.header, font: r.design.font, buttons: r.design.buttons }; draw(); toast(t.name + ' theme applied ✓'); } catch (x) { toast(x.message, true); b.disabled = false; b.textContent = 'Apply'; } };
    act.dsave = async () => { pull(); const er = $('#derr'); er.hidden = true; try { D = (await api('design', { method: 'PUT', body: { design: D, pages: PG } })).design; draw(); toast('Store design saved ✓'); } catch (x) { er.textContent = x.message; er.hidden = false; } };
    void redraw;
  }
  // ---------------------------------------------------------------- labels
  async function vLabels(pid) {
    frame('labels', 'Labels & posters', SK, { back: true }); const list = await items(true);
    frame('labels', 'Labels & posters', `<p class="muted">Write how many stickers to print for each item (printing stickers never changes product stock). Items without a barcode get one made automatically.</p>
<div class="btns"><button class="btn sec" data-kind="barcode">Barcode labels</button><button class="btn sec" data-kind="mrp">MRP stickers</button><button class="btn sec" data-kind="pricetag">Price tags + QR</button><button class="btn sec" data-kind="fest">Festival price tags</button></div>
<div class="btns mt6"><a class="btn ghost" href="/app/labels?kind=shopqr" target="_blank" rel="noopener">Shop QR poster</a><a class="btn ghost" href="/app/labels?kind=qrstand" target="_blank" rel="noopener">QR stand</a><a class="btn ghost" href="/app/labels?kind=bizqr" target="_blank" rel="noopener">All-business QR poster</a><a class="btn ghost" href="/app/labels?kind=ratecard" target="_blank" rel="noopener">Wholesale rate card</a></div>
<div class="sbar mt10"><input id="lq" type="search" placeholder="Search item"></div>
<div class="list mt8" id="ll">${list.map((x) => `<div class="row" data-n="${esc(x.name.toLowerCase())}"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.barcode || 'no barcode yet')} · ${rs(x.sell_price)} · <b class="${x.stock <= 0 ? 'bad' : ''}">Stock: ${x.stock}</b></small></div><label class="lblqty"><span>Stickers</span><input class="w76" type="number" min="0" max="200" inputmode="numeric" data-lid="${x.id}" value="${Number(pid) === x.id ? 1 : ''}" placeholder="0"></label></div>`).join('') || '<p class="muted p12">No items yet.</p>'}</div>
<div class="btns mt10"><button class="btn" data-act="lbl" data-size="roll">🏷️ 50×25 mm sticker roll</button><button class="btn sec" data-act="lbl" data-size="a4">📄 A4 sheet</button></div>`, { back: true });
    let kind = 'barcode';
    app.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind; app.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('green', x === b)); toast('Label type: ' + b.textContent.trim()); }));
    $('#lq').addEventListener('input', (e) => { const w = e.target.value.toLowerCase(); app.querySelectorAll('#ll .row').forEach((r) => { r.hidden = w && !r.dataset.n.includes(w); }); });
    act.lbl = (b) => { const sel = [...app.querySelectorAll('[data-lid]')].filter((i) => Number(i.value) > 0).map((i) => i.dataset.lid + ':' + Math.min(200, Number(i.value))); if (!sel.length) return toast('Write a number for at least one item', true); const k2 = kind === 'fest' ? 'pricetag&fest=1' : kind; window.open('/app/labels?size=' + b.dataset.size + '&kind=' + k2 + '&items=' + sel.join(','), '_blank'); };
  }
  // ---------------------------------------------------------------- Excel import / export
  const COLS = ['Name', 'Category', 'Buy Price', 'Sell Price', 'MRP', 'Stock', 'Low Stock Alert', 'Barcode', 'Description', 'Photo URL', 'Supported Models', 'Company'];
  function saveBook(X, wb, name) { const buf = X.write(wb, { bookType: 'xlsx', type: 'array' }); const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); const el = document.createElement('a'); el.href = url; el.download = name; document.body.appendChild(el); el.click(); setTimeout(() => { URL.revokeObjectURL(url); el.remove(); }, 4000); }
  async function xlsx() { if (!window.XLSX) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/xlsx.js'; s.onload = ok; s.onerror = () => no(new Error('Excel tool did not load. Check internet.')); document.head.appendChild(s); }); return window.XLSX; }
  async function vCompanies() {
    const draw = async () => {
      const j = await api('items'); const m = {}; (j.items || []).forEach((x) => { if (x.company) m[x.company] = (m[x.company] || 0) + 1; }); const names = Object.keys(m).sort((p, q) => p.localeCompare(q));
      frame('items', 'Companies', `<div class="box"><p class="tiny muted m0">Edit changes the name on all items. Delete removes only the company name — items stay.</p><div class="list mt8">${names.length ? names.map((n) => `<div class="row"><div class="t"><b>${esc(n)}</b><small>${m[n]} item</small></div><button class="btn sm ghost" data-ec="${esc(n)}">Edit</button><button class="btn sm danger" data-dc="${esc(n)}">Delete</button></div>`).join('') : '<p class="muted">No companies yet.</p>'}</div></div>`, { back: true });
      app.querySelectorAll('[data-ec]').forEach((b) => b.addEventListener('click', async () => { const cur = b.dataset.ec; const n = prompt('Company name', cur); if (!n || n === cur) return; try { await api('companies', { method: 'POST', body: { from: cur, to: n } }); localStorage.removeItem('dkc:items'); await draw(); toast('Saved \u2713'); } catch (x) { toast(x.message, true); } }));
      app.querySelectorAll('[data-dc]').forEach((b) => b.addEventListener('click', async () => { const cur = b.dataset.dc; if (!(await ask('Delete company "' + cur + '"? Items will stay.', 'Delete', true))) return; try { await api('companies', { method: 'POST', body: { from: cur, delete: true } }); localStorage.removeItem('dkc:items'); await draw(); toast('Deleted'); } catch (x) { toast(x.message, true); } }));
    };
    await draw();
  }
  async function vCats() {
    const draw = () => {
      frame('items', 'Categories', `<div class="box"><p class="tiny muted m0">Tap the photo to change it. Edit sets the name, category offer, order and visibility.</p><div class="list mt8">${ME.cats.map((c) => `<div class="row"><label class="cph" for="cf_${esc(c.slug)}">${c.photo ? `<img src="/img/${Number(c.photo)}" alt="" loading="lazy">` : `<span>${esc(c.icon || '📦')}</span>`}</label><input type="file" id="cf_${esc(c.slug)}" data-cph="${esc(c.slug)}" accept="image/*" hidden><div class="t"><b>${esc(c.name)}</b><small>${c.offer_pct ? c.offer_pct + '% category offer · ' : ''}${c.active === 0 ? 'Hidden · ' : ''}Order ${c.sort ?? ''}</small></div><button class="btn sm ghost" data-rcat="${esc(c.slug)}">Edit</button>${c.photo ? `<button class="btn sm ghost" data-xph="${esc(c.slug)}" aria-label="Remove photo">×</button>` : ''}</div>`).join('')}</div>
<form id="cf2" class="inrow mt8"><input name="name" placeholder="New category name" maxlength="40"><button class="btn">Add</button></form></div>`, { back: true });
      const refresh = async () => { ME = await api('me'); draw(); };
      $('#cf2').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('cats', { method: 'POST', body: { name: e.target.name.value } }); await refresh(); toast('Added ✓'); } catch (x) { toast(x.message, true); } });
      app.querySelectorAll('[data-rcat]').forEach((b) => b.addEventListener('click', () => { const c = ME.cats.find((x) => x.slug === b.dataset.rcat) || {};
        const { el, close } = modalForm('Edit category', `<form id="cef" class="stack"><label>Name<input name="name" value="${esc(c.name || '')}" maxlength="40" required></label><label>Icon (emoji)<input name="icon" value="${esc(c.icon || '')}" maxlength="8"></label><div class="g2"><label>Category offer %<input name="offer_pct" inputmode="decimal" value="${c.offer_pct || ''}"></label><label>Order (smaller first)<input name="sort" inputmode="numeric" value="${c.sort ?? ''}"></label></div><label class="chk"><input type="checkbox" name="active" ${c.active === 0 ? '' : 'checked'}> Show in store</label><p class="err" hidden></p><button class="btn full">Save category</button></form>`);
        el.querySelector('#cef').addEventListener('submit', async (e) => { e.preventDefault(); const bd = formBody(e.target); bd.active = e.target.active.checked ? 1 : 0; if (await submitForm(e.target, () => api('cats/' + b.dataset.rcat, { method: 'PUT', body: bd }))) { close(); await refresh(); toast('Saved ✓'); } }); }));
      app.querySelectorAll('[data-cph]').forEach((inp) => inp.addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; const slug = inp.dataset.cph; const c = ME.cats.find((x) => x.slug === slug); try { toast('Uploading photo…'); const id = await uploadPhoto(f); await api('cats/' + slug, { method: 'PUT', body: { name: c.name, photo: id, offer_pct: c.offer_pct || 0, active: c.active === 0 ? 0 : 1 } }); await refresh(); toast('Photo saved ✓'); } catch (x) { toast(x.message, true); } }));
      app.querySelectorAll('[data-xph]').forEach((b) => b.addEventListener('click', async () => { const c = ME.cats.find((x) => x.slug === b.dataset.xph); try { await api('cats/' + b.dataset.xph, { method: 'PUT', body: { name: c.name, photo: 0, offer_pct: c.offer_pct || 0, active: c.active === 0 ? 0 : 1 } }); await refresh(); } catch (x) { toast(x.message, true); } }));
    };
    draw();
  }
  async function vImport() {
    frame('import', 'Excel import / export', `<div class="box stack"><b>1. Download the sample file</b><p class="muted tiny m0">Columns: ${COLS.join(', ')}. Only Name and Sell Price are needed. Same barcode (or same name) again = price/stock updated, not a new item.</p><button class="btn sec" data-act="tpl">⬇️ Download sample Excel</button></div>
<div class="box stack"><b>2. Upload your Excel or CSV</b><input type="file" id="xf" accept=".xlsx,.xls,.csv"><div id="prev"></div></div>
<div class="box stack"><b>Export</b><p class="muted tiny m0">All items with stock, prices and barcodes.</p><button class="btn sec" data-act="exp">⬇️ Export items to Excel</button></div>`, { back: true });
    act.tpl = async () => { try { const X = await xlsx(); const ws = X.utils.aoa_to_sheet([COLS, ['Boat Type-C Cable 1m', 'Cables', 60, 149, 299, 20, 5, '', 'Fast charging, 1 metre', '', ''], ['Realme 18W Charger', 'Chargers', 220, 399, 699, 10, 3, '', '', '', ''], ['Glass 6.5 inch Waterdrop', 'Tempered Glass', 40, 99, 199, 30, 5, '', '', '', 'Narzo 30, Redmi 9, Realme C11']]);
      ws['!cols'] = COLS.map((c) => ({ wch: Math.max(12, c.length + 4) })); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Items'); saveBook(X, wb, 'dokanly-items-sample.xlsx'); } catch (x) { toast(x.message, true); } };
    act.exp = async () => { try { const X = await xlsx(); const list = await items(true); const rows = [COLS.concat(['Stock Value'])].concat(list.map((x) => [x.name, catName(x.category), x.buy_price, x.sell_price, x.mrp || '', x.stock, x.low_stock, x.barcode || '', x.description || '', '', x.supported_models || '', x.company || '', r2(x.stock * x.buy_price)]));
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'Items'); saveBook(X, wb, 'items-' + d8(Date.now()) + '.xlsx'); } catch (x) { toast(x.message, true); } };
    let rows = [];
    $('#xf').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return; const pv = $('#prev'); pv.innerHTML = '<p class="muted">Reading…</p>';
      try {
        const X = await xlsx(); const wb = X.read(await file.arrayBuffer(), { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]];
        rows = X.utils.sheet_to_json(ws, { defval: '', raw: false }).filter((r) => Object.values(r).some((v) => String(v).trim())).slice(0, 1000);
        if (!rows.length) { pv.innerHTML = '<p class="err">No rows found in the file.</p>'; return; }
        const r = await api('items/import', { method: 'POST', body: { rows, dry: true } }); const bad = r.rows.filter((x) => !x.ok);
        pv.innerHTML = `<p><b>${rows.length} rows</b> · <span class="ok">${r.rows.filter((x) => x.ok && x.action === 'new').length} new</span> · <span class="warn">${r.rows.filter((x) => x.ok && x.action === 'update').length} update</span> · <span class="bad">${bad.length} with errors</span></p>
<div class="scroll320"><table class="t"><tr><th>Row</th><th>Name</th><th>Result</th></tr>${r.rows.map((x, i) => `<tr><td>${i + 2}</td><td>${esc(rows[i].Name || rows[i].name || '')}</td><td class="${x.ok ? 'ok' : 'bad'}">${x.ok ? (x.action === 'new' ? 'New item' : 'Update') : esc(x.errors.join(', '))}</td></tr>`).join('')}</table></div>
${r.rows.some((x) => x.ok) ? `<button class="btn full" data-act="doimp">Save ${r.rows.filter((x) => x.ok).length} items${bad.length ? ' (skip errors)' : ''}</button>` : ''}`;
      } catch (x) { pv.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
    });
    act.doimp = async (b) => {
      b.disabled = true; b.textContent = 'Saving…';
      try {
        const r = await api('items/import', { method: 'POST', body: { rows } }); ITEMS = null;
        const ph = r.rows.filter((x) => x.ok && x.photo_url && x.id); let done = 0, fail = 0;
        for (const x of ph) { b.textContent = `Downloading photos ${done + fail + 1}/${ph.length}…`; try { await api('items/' + x.id + '/photo-url', { method: 'POST', body: { url: x.photo_url } }); done++; } catch (_) { fail++; } }
        $('#prev').innerHTML = `<div class="kc g"><small>Import done</small><b>${r.created} new · ${r.updated} updated</b></div>${r.errors ? `<p class="bad">${r.errors} rows skipped (errors)</p>` : ''}${ph.length ? `<p class="muted">Photos: ${done} added${fail ? `, ${fail} could not download` : ''}</p>` : ''}<a class="btn" href="#items">See items</a>`;
      } catch (x) { toast(x.message, true); b.disabled = false; b.textContent = 'Try again'; }
    };
  }
  // ---------------------------------------------------------------- v2 helpers: sounds, PIN lock, offline bills, voice, print
  let audioCtx = null;
  function beep(kind) {
    try {
      const s2 = (ME && ME.settings) || {};
      const on = kind === 'stock' ? s2.stock_alert_sound !== '0' : kind === 'target' ? s2.target_sound !== '0' : s2.order_sound !== '0';
      if (!on) return;
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = audioCtx.currentTime; const notes = kind === 'pay' ? [880, 1174] : kind === 'target' ? [659, 880, 1174] : [784, 784];
      notes.forEach((f, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.12, t0 + i * 0.16); g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.16 + 0.15); o.connect(g); g.connect(audioCtx.destination); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.16); });
      if (navigator.vibrate) navigator.vibrate(80);
    } catch (_) {}
  }
  function speak(text) { try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-IN'; speechSynthesis.speak(u); } } catch (_) {} }
  let lastAlert = { orders: -1, utr: -1, low: -1, targetDone: false };
  function checkAlerts(d) {
    if (lastAlert.orders >= 0 && d.pending > lastAlert.orders) { beep('order'); toast('New online order received'); }
    if (lastAlert.utr >= 0 && (d.pending_utr || 0) > lastAlert.utr) { beep('pay'); toast('New UPI payment to check'); }
    if (lastAlert.low >= 0 && d.low > lastAlert.low) beep('stock');
    const monthSales = d.month ? d.month.sales : 0;
    if (d.monthly_target > 0 && monthSales >= d.monthly_target && !lastAlert.targetDone) { lastAlert.targetDone = true; beep('target'); toast('Monthly target reached 🎉'); }
    lastAlert = { orders: d.pending, utr: d.pending_utr || 0, low: d.low, targetDone: lastAlert.targetDone };
  }
  // PIN lock (Step 7): if an app PIN is set, ask once per browser session
  function pinGate() {
    if (!ME || !ME.settings || !ME.settings.app_pin_hash_set) return;
    try { if (sessionStorage.getItem('dk_pin_ok') === '1') return; } catch (_) {}
    const ov = $('#pinlock'); if (!ov) return;
    ov.hidden = false;
    const inp = $('#pinInput'), msg = $('#pinMsg');
    const tryPin = async () => {
      const pin = (inp.value || '').trim(); if (!pin) return;
      try { await api('pin-verify', { method: 'POST', body: { pin } }); try { sessionStorage.setItem('dk_pin_ok', '1'); } catch (_) {} ov.hidden = true; }
      catch (x) { msg.textContent = x.message; inp.value = ''; inp.focus(); }
    };
    $('#pinGo').addEventListener('click', tryPin);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryPin(); });
    setTimeout(() => inp.focus(), 50);
  }
  // offline bills: saved on this phone when the network fails, sent automatically when back online
  const OFFQ = 'dk_offline_bills';
  const offq = () => { try { return JSON.parse(localStorage.getItem(OFFQ) || '[]'); } catch (_) { return []; } };
  async function syncOffline() {
    const q = offq(); if (!q.length || !ME) return;
    const left = [];
    for (const b of q) { try { await api('bills', { method: 'POST', body: b }); } catch (x) { if (x && x.offline) left.push(b); else toast('One offline bill could not save: ' + x.message, true); } }
    try { localStorage.setItem(OFFQ, JSON.stringify(left)); } catch (_) {}
    if (q.length - left.length > 0) { toast((q.length - left.length) + ' offline bill(s) saved ✓'); ITEMS = null; }
  }
  window.addEventListener('online', syncOffline);
  // voice input (Web Speech API; typed fallback everywhere)
  function voiceInto(input, onText) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Voice works in Chrome. Please type instead.', true); return; }
    const r = new SR(); r.lang = 'en-IN'; r.interimResults = false;
    r.onresult = (e) => { const txt = e.results[0][0].transcript; if (input) { input.value = txt; input.dispatchEvent(new Event('input', { bubbles: true })); } if (onText) onText(txt); };
    r.onerror = () => toast('Could not hear. Please try again or type.', true);
    try { r.start(); toast('Listening… speak now'); } catch (_) {}
  }
  const micBtn = (id) => (window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button type="button" class="btn sec sm" data-mic="${id}" aria-label="Voice input">🎤</button>` : '';
  document.addEventListener('click', (e) => { const m = e.target.closest('[data-mic]'); if (m) { const inp = document.getElementById(m.dataset.mic); voiceInto(inp); } });
  // printable page (reports, slips, posters) via a new window
  function printHtml(title, bodyHtml) {
    const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print', true); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="stylesheet" href="/bill.css"><style>body{font-family:system-ui,sans-serif;padding:16px;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px;text-align:left}.n{text-align:right}h1{font-size:20px}h2{font-size:16px;margin-top:18px}@media print{button{display:none}}</style></head><body><h1>${esc(ME.shop.name)} — ${esc(title)}</h1>${bodyHtml}<p><button onclick="window.print()">Print / Save PDF</button></p></body></html>`);
    w.document.close();
  }
  function modalForm(title, innerHtml) {
    const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="sheet stack"><div class="vch"><h2 class="m0">${esc(title)}</h2><button type="button" class="ibx" data-x="1" aria-label="Close">×</button></div>${innerHtml}</div>`;
    const close = () => { m.remove(); document.removeEventListener('keydown', kd); };
    const kd = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-x]')) close(); });
    document.addEventListener('keydown', kd); document.body.appendChild(m);
    return { el: m, close };
  }
  const fval = (form, name) => { const el = form.elements[name]; return el ? el.value : ''; };
  const formBody = (form) => { const b = Object.fromEntries(new FormData(form).entries()); form.querySelectorAll('input[type=checkbox]').forEach((c) => { b[c.name] = c.checked ? 1 : 0; }); return b; };
  async function submitForm(form, fn) {
    if (form.dataset.busy) return false; form.dataset.busy = '1';
    const er = form.querySelector('.err'); if (er) er.hidden = true;
    const btn = form.querySelector('button:not([type="button"])') || form.querySelector('button');
    const old = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Saving… please wait'; }
    try { await fn(formBody(form)); return true; }
    catch (x) { if (er) { er.textContent = x.message + (x.uncertain ? ' Tap the button again to retry.' : ''); er.hidden = false; } else toast(x.message, true); return false; }
    finally { delete form.dataset.busy; if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = old; } }
  }
  // ---------------------------------------------------------------- router + global actions
  const act = {};
  let deferredInstall = null; window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });
  act.install = () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } };
  act.back = () => { if (history.length > 1) history.back(); else location.hash = '#home'; };
  act.logout = async () => { try { await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }); } catch (_) {} if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('logout'); localStorage.removeItem(DRAFT); try { Object.keys(localStorage).filter((k) => k.startsWith('dkc:')).forEach((k) => localStorage.removeItem(k)); } catch (_) {} location.href = '/login'; };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && act[b.dataset.act]) { e.preventDefault(); act[b.dataset.act](b); } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F2') { e.preventDefault(); const s = $('#apq') || $('#pq') || $('#iq'); if (s) s.focus(); else if (location.hash.startsWith('#bill') && act.addprod) act.addprod(); else location.hash = '#bill'; }
    if (e.key === 'F9') { e.preventDefault(); if (location.hash.startsWith('#bill') && act.f9) act.f9(); else location.hash = '#bill'; }
    if (e.key === 'Escape' && scanStop) scanStop();
  });
  // ---------------------------------------------------------------- v2.0.0 screens
  const itemOpts = (list, sel) => list.map((x) => `<option value="${x.id}"${Number(sel) === x.id ? ' selected' : ''}>${esc(x.name)} (stock ${x.stock})</option>`).join('');
  const bizOpts = (list, exclude) => list.filter((b) => b.id !== exclude).map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('');
  async function vBusinesses() {
    frame('businesses', 'My businesses', SK, { back: true });
    // the business list is the essential part: load it first and keep it (with the create form) on screen even if the heavier report calls fail on slow net
    let L = sget('bizlist'); let listErr = null;
    try { const fresh = await api('business/list'); L = fresh; sset('bizlist', fresh); } catch (x) { if (x && x.stale) throw x; listErr = x; }
    if (!L) { frame('businesses', 'My businesses', `<div class="empty">${esc(listErr ? listErr.message : 'Could not load')}<br><button class="btn" data-act="retry">Try again</button></div>`, { back: true }); return; }
    const [C2, AL, OR, RV, CH] = await Promise.all([api('business/combined?range=month').catch(() => null), api('business/alerts').catch(() => ({ notifications: [] })), api('business/orders').catch(() => ({ orders: [] })), api('business/reviews').catch(() => ({ reviews: [] })), api('business/chats').catch(() => ({ chats: [] }))]);
    const os = L.owner_settings || {};
    const k = (l, v) => `<div class="kc"><small>${l}</small><b>${v}</b></div>`;
    frame('businesses', 'My businesses', `<p class="muted">One login, many businesses. Each business has its own store, stock, bills and reports. Bcoin, backup and totals work together.</p>
${listErr ? '<div class="swrh warn">Slow or no connection. Showing businesses saved on this phone — creating a new one needs internet.</div>' : ''}
${C2 ? `<div class="cards">${k('All sales (month)', rs(C2.totals.sales))}${k('Net profit (month)', rs(C2.totals.net_profit))}${k('Cash (month)', rs(C2.totals.cash))}${k('Stock value', rs(C2.totals.stock_value))}${k('To collect', rs(C2.totals.dues_collect))}</div>` : '<p class="muted">Monthly totals could not load on this connection. Your businesses below are up to date.</p>'}
<h2 class="h">Your businesses</h2><div class="list">${L.businesses.map((b) => `<div class="row"><div class="t"><b>${esc(b.name)} ${b.active ? '<span class="pill g">Open now</span>' : ''}</b><small>Today ${rs(b.today_sales)} · ${b.items} items · stock ${rs(b.stock_value)}<br><a href="${esc(b.store_url)}" target="_blank" rel="noopener">${esc(b.store_url)}</a></small></div>${b.active ? '' : `<button class="btn sm sec" data-bswitch="${b.id}">Open</button>`}</div>`).join('')}</div>
<details class="box"><summary><b>＋ New business</b></summary><form id="nbf" class="stack mt10"><label>Business name<input name="name" maxlength="80" required placeholder="e.g. Bagbul Garments"></label><p class="err" hidden></p><button class="btn full">Create business</button></form></details>
${C2 ? `<h2 class="h">Combined report (this month)</h2><table class="t"><tr><th>Business</th><th class="n">Sales</th><th class="n">Net profit</th><th class="n">Bills</th><th class="n">Orders</th><th class="n">Tax</th><th class="n">Target</th></tr>${C2.businesses.map((b) => `<tr><td>${esc(b.name)}</td><td class="n">${rs(b.sales)}</td><td class="n">${rs(b.net_profit)}</td><td class="n">${b.bills}</td><td class="n">${b.orders}</td><td class="n">${rs(b.tax)}</td><td class="n">${b.target ? rs(b.target) : '—'}</td></tr>`).join('')}</table>
${C2.businesses.some((b) => (b.years || []).length) ? `<h2 class="h">Yearly compare</h2>${C2.businesses.map((b) => `<p class="tiny"><b>${esc(b.name)}:</b> ${(b.years || []).map((y) => y.y + ': ' + rs(y.s)).join(' · ') || '—'}</p>`).join('')}` : ''}` : ''}
<form id="osf" class="box stack"><b>Together settings</b><label class="chk"><input type="checkbox" name="onecart_on" ${os.onecart_on === '1' ? 'checked' : ''}> One cart for all businesses (grouped by business)</label><label class="chk"><input type="checkbox" name="combined_backup_on" ${os.combined_backup_on !== '0' ? 'checked' : ''}> Combined Drive backup (all businesses together)</label><label>Coin name<input name="coin_name" value="${esc(os.coin_name || 'Bcoin')}" maxlength="20"></label><p class="err" hidden></p><button class="btn sec">Save together settings</button></form>
<form id="cpf" class="box stack"><b>Copy a product to another business</b><label>Product<select name="product_id" id="cpItem"></select></label><label>Copy to<select name="to_shop_id">${bizOpts(L.businesses, ME.shop.id)}</select></label><p class="err" hidden></p><button class="btn sec">Copy product (stock starts at 0)</button></form>
<div class="box stack"><b>Restore one business from a combined backup</b><p class="tiny muted m0">Choose the combined backup file, then the business to restore. Other businesses stay untouched.</p><label>Backup file<input type="file" id="rbf" accept=".json,application/json"></label><label>Restore into<select id="rbBiz">${L.businesses.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label><button type="button" class="btn sec" id="rbGo">Restore this business</button><p class="err" hidden id="rbErr"></p></div>
<h2 class="h">Alerts from all businesses</h2>${AL.notifications.length ? `<div class="list">${AL.notifications.slice(0, 20).map((n) => `<div class="row"><div class="t"><b>${esc(n.title)}</b><small>${esc(n.shop_name || '')} · ${esc(n.body || '')}</small></div><small class="muted">${fdt(n.created_at)}</small></div>`).join('')}</div>` : '<p class="muted">No alerts.</p>'}
<h2 class="h">Orders from all businesses</h2>${OR.orders.length ? `<div class="list">${OR.orders.slice(0, 20).map((o) => `<div class="row"><div class="t"><b>${esc(o.no)} · ${esc(o.shop_name || '')}</b><small>${esc(o.name || '')} · ${esc(o.status)}</small></div><div class="v"><b>${rs(o.total)}</b></div></div>`).join('')}</div>` : '<p class="muted">No orders yet.</p>'}
<h2 class="h">Reviews from all businesses</h2>${RV.reviews.length ? `<div class="list">${RV.reviews.slice(0, 15).map((x) => `<div class="row"><div class="t"><b>${'★'.repeat(x.stars || 0)} ${esc(x.product_name || '')}</b><small>${esc(x.shop_name || '')} · ${esc(x.text || '')}</small></div></div>`).join('')}</div>` : '<p class="muted">No reviews yet.</p>'}
<h2 class="h">Chats from all businesses</h2>${CH.chats.length ? `<div class="list">${CH.chats.slice(0, 15).map((c) => `<div class="row"><div class="t"><b>${esc(c.name || c.phone || 'Customer')} · ${esc(c.shop_name || '')}</b><small>${esc(c.last_text || '')}</small></div><a class="btn sm sec" href="#customers">Open</a></div>`).join('')}</div>` : '<p class="muted">No chats yet.</p>'}`, { back: true });
    const list = await items(true); $('#cpItem').innerHTML = itemOpts(list);
    app.querySelectorAll('[data-bswitch]').forEach((b) => b.addEventListener('click', async () => { try { await api('business/switch', { method: 'POST', body: { shop_id: Number(b.dataset.bswitch) } }); clearSaved(); ME = await api('me'); cset('me', ME); toast('Business changed ✓'); location.hash = '#home'; route(); } catch (x) { toast(x.message, true); } }));
    $('#nbf').addEventListener('submit', async (e) => {
      e.preventDefault(); const form = e.target; if (form.dataset.busy) return; form.dataset.busy = '1';
      const er = form.querySelector('.err'); const btn = form.querySelector('button');
      const name = String(formBody(form).name || '').trim();
      const before = new Set(L.businesses.map((b) => b.id));
      const showErr = (m) => { er.textContent = m; er.hidden = false; btn.disabled = false; btn.textContent = 'Try again'; delete form.dataset.busy; };
      er.hidden = true; btn.disabled = true; btn.textContent = 'Creating… please wait (slow net can take a minute)';
      // confirm against the server list: a slow connection may have created the business even when its answer never arrived
      const verify = async () => { try { const l2 = await api('business/list'); sset('bizlist', l2); return l2.businesses.find((b) => !before.has(b.id) && b.name.trim().toLowerCase() === name.toLowerCase()) || null; } catch (_) { return null; } };
      const done = async (bname) => { try { ME = await api('me'); cset('me', ME); } catch (_) {} toast('Business created ✓ ' + bname); route(); };
      try {
        const r = await api('business/create', { method: 'POST', body: { name } });
        const hit = await verify();
        if (hit || r.id) { await done(hit ? hit.name : name); return; }
        showErr('Could not confirm the new business. Please check the list above, then try again.');
      } catch (x) {
        if (x.uncertain || x.offline) { const hit = await verify(); if (hit) { await done(hit.name); return; } showErr('Slow connection — the business was not created yet. Tap Try again.'); }
        else showErr(x.message);
      }
    });
    $('#osf').addEventListener('submit', async (e) => { e.preventDefault(); const b = { onecart_on: e.target.onecart_on.checked ? 1 : 0, combined_backup_on: e.target.combined_backup_on.checked ? 1 : 0, coin_name: e.target.coin_name.value }; if (await submitForm(e.target, () => api('business/settings', { method: 'PUT', body: b }))) { ME = await api('me'); toast('Saved ✓'); } });
    $('#cpf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('business/copy-product', { method: 'POST', body: { product_id: Number(b.product_id), to_shop_id: Number(b.to_shop_id) } }))) toast('Product copied ✓'); });
    $('#rbGo').addEventListener('click', async () => { const f = $('#rbf').files[0]; const er = $('#rbErr'); er.hidden = true; if (!f) { er.textContent = 'Choose the backup file first'; er.hidden = false; return; }
      try { const data = JSON.parse(await f.text()); const bid = Number($('#rbBiz').value); let backup = data; if (data.kind === 'combined' && Array.isArray(data.businesses)) { const hit = data.businesses.find((x) => x.shop && x.shop.id === bid) || data.businesses[0]; backup = hit.backup; }
        if (!(await ask('Restore this business from the backup? Current data of this business will be replaced.', 'Restore', true))) return;
        const r = await api('business/restore-backup', { method: 'POST', body: { shop_id: bid, backup } }); toast('Restored ✓ ' + JSON.stringify(r.restored || {})); clearSaved(); ME = await api('me'); route(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  }
  async function vPayments() {
    frame('payments', 'Payments (UPI)', SK, { back: true });
    const r = await api('payments');
    const gw = await api('pay/attempts').catch(() => ({ attempts: [], alerts: [], method: 'manual', ready: false }));
    const kindL = { order: 'Online order', bill: 'Bill due', baki: 'Baki payment', app: 'App purchase', premium: 'Premium', group: 'Group order' };
    const aRow = (x) => `<div class="box"><div class="hd"><b>${rs(x.amount_base)}</b><span class="pill ${x.status === 'paid' ? 'g' : x.status === 'waiting' ? 'w' : 'r'}">${x.status === 'paid' ? 'Payment Successful ✓' : esc(x.status)}</span></div><div class="tiny muted">${esc(kindL[x.kind] || x.kind)} · ${x.provider === 'freeqr' ? 'Free QR' : esc(x.provider)} · pay amount ${rs(x.amount_pay)}${x.utr ? ' · UTR ' + esc(x.utr) : ''} · ${fdt(x.created_at)}</div>${x.status === 'waiting' ? `<div class="btns mt8"><button class="btn sm green" data-pconfirm="${x.id}">Payment received ✓</button><button class="btn sm ghost" data-pcancel="${x.id}">Cancel</button></div>` : ''}</div>`;
    const famWarn = gw.receiver === 'fampay' ? `<div class="box"><b>FamPay this month: ${rs(gw.month_inflow || 0)} received</b>${(gw.month_inflow || 0) >= 9500 ? '<p class="note r">⚠ Almost at the ₹10,000 FamPay limit — switch the receiving UPI to BharatPe or bank now, or payments can stop.</p>' : (gw.month_inflow || 0) >= 5000 ? `<p class="note r">FamPay fee has started (about ₹${gw.fam_fee || 0} this month). BharatPe/bank UPI has ₹0 fee.</p>` : (gw.month_inflow || 0) >= 4500 ? '<p class="note">Near ₹5,000 — FamPay fee starts after ₹5,000/month.</p>' : '<p class="tiny muted">FamPay fee starts after ₹5,000/month; wallet limit ₹10,000. (Fee as per FamPay app charges today — can change.)</p>'}</div>` : '';
    const gwSec = `<h2 class="h">Auto payments ${gw.ready ? '<span class="pill g">ON</span>' : '<span class="pill w">Not set up</span>'}</h2>
${famWarn}
${gw.ready ? '<p class="muted">Payments confirm by themselves — no UTR typing. Waiting payments can be confirmed by hand if an alert is missed.</p>' : '<p class="muted">Turn on auto Payment Success in <a href="#store">Store settings → Payment Gateway</a> (Free QR costs ₹0).</p>'}
${(gw.attempts || []).filter((x) => x.status === 'waiting').map(aRow).join('')}
${(gw.attempts || []).filter((x) => x.status !== 'waiting').slice(0, 15).map(aRow).join('') || (gw.ready ? '<p class="muted">No auto payments yet.</p>' : '')}
<form id="paf" class="box stack"><b>Paste bank alert</b><p class="tiny muted m0">Got a bank/BharatPe SMS or notification? Paste it here and Dokanly will match it to the waiting payment.</p><label>Alert text<textarea name="text" rows="3" placeholder="e.g. Rs.500.37 credited to your account..."></textarea></label><div id="paOut"></div><p class="err" hidden></p><button class="btn sec">Match this payment</button></form>`;
    const row = (x) => `<div class="box"><div class="hd"><b>${rs(x.amount)}</b><span class="pill ${x.status === 'pending' ? 'w' : x.status === 'approved' ? 'g' : 'r'}">${esc(x.status)}</span></div><div class="tiny muted">${esc(kindL[x.kind] || x.kind)} · UTR <span class="sel">${esc(x.utr)}</span>${x.phone ? ' · ' + esc(x.phone) : ''}${x.payer_name ? ' · ' + esc(x.payer_name) : ''} · ${fdt(x.created_at)}</div>${x.status === 'pending' ? `<div class="btns mt8"><button class="btn sm green" data-putr="approve" data-id="${x.id}">Payment received ✓</button><button class="btn sm danger" data-putr="reject" data-id="${x.id}">Not received</button></div>` : ''}</div>`;
    frame('payments', 'Payments (UPI)', `${gwSec}
<p class="muted">Customers pay by UPI and send the 12-digit UTR. Check your UPI app, then approve. Approved payments mark the order/bill paid automatically.</p>
<h2 class="h">Waiting to check (${r.pending})</h2>${r.utr_payments.filter((x) => x.status === 'pending').map(row).join('') || '<p class="muted">Nothing waiting 👍</p>'}
<h2 class="h">Recent payments</h2>${r.utr_payments.filter((x) => x.status !== 'pending').slice(0, 20).map(row).join('') || '<p class="muted">No payments yet.</p>'}
${r.rzp_payments.length ? `<h2 class="h">Razorpay payments</h2><div class="list">${r.rzp_payments.map((x) => `<div class="row"><div class="t"><b>${rs(x.amount)}</b><small>${esc(x.status)} · ${esc(x.rzp_payment_id || '')} · ${fdt(x.created_at)}</small></div></div>`).join('')}</div>` : ''}
<form id="scf" class="box stack"><b>UPI settlement check</b><p class="tiny muted m0">Paste UTRs from your bank/UPI statement to match them with Dokanly payments.</p><label>UTRs<textarea name="utrs" rows="4" placeholder="One UTR per line"></textarea></label><div id="scOut"></div><p class="err" hidden></p><button class="btn sec">Match with my payments</button></form>
<form id="fkf" class="box stack"><b>Fake UPI check</b><p class="tiny muted m0">A screenshot is not proof. Check the UTR and amount before approving.</p><div class="g2"><label>UTR<input name="utr" inputmode="numeric" maxlength="14"></label><label>Amount ₹<input name="amount" inputmode="decimal"></label></div><div id="fkOut"></div><p class="err" hidden></p><button class="btn sec">Check this payment</button></form>
<a class="btn ghost full" href="#store">Payment settings (UPI ID, Razorpay keys)</a>`, { back: true });
    app.querySelectorAll('[data-pconfirm]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Confirm this payment as received? The bill/order will be marked paid.', 'Confirm', false))) return; try { await api('pay/attempt-confirm', { method: 'POST', body: { id: Number(b.dataset.pconfirm) } }); toast('Payment Successful ✓'); ME = await api('me'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-pcancel]').forEach((b) => b.addEventListener('click', async () => { try { await api('pay/attempt-cancel', { method: 'POST', body: { id: Number(b.dataset.pcancel) } }); toast('Cancelled'); route(); } catch (x) { toast(x.message, true); } }));
    const paf = $('#paf'); if (paf) paf.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('pay/paste-alert', { method: 'POST', body: formBody(paf) }); $('#paOut').innerHTML = x.matched ? '<p class="note g">Payment Successful ✓ matched and marked paid.</p>' : x.status === 'held' ? '<p class="note">Payment found but above your auto limit — confirm it above.</p>' : x.status === 'duplicate' ? '<p class="note">This alert was already used.</p>' : '<p class="note r">No waiting payment matches this alert. Check the amount.</p>'; if (x.matched) { ME = await api('me'); setTimeout(route, 1200); } } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-putr]').forEach((b) => b.addEventListener('click', async () => { const ok = b.dataset.putr === 'approve'; if (!(await ask(ok ? 'Approve this payment? The order/bill will be marked paid.' : 'Reject this payment? The customer will be told it was not found.', ok ? 'Approve' : 'Reject', !ok))) return;
      try { await api(`payments/${b.dataset.id}/${b.dataset.putr}`, { method: 'POST', body: {} }); toast(ok ? 'Payment approved ✓' : 'Payment rejected'); ME = await api('me'); route(); } catch (x) { toast(x.message, true); } }));
    $('#scf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('payments/settlement-check', { method: 'POST', body: formBody(e.target) }); $('#scOut').innerHTML = `<p class="note g">Matched: ${x.matched.length}</p>${x.missing.length ? `<p class="note r">Not in Dokanly: ${x.missing.map(esc).join(', ')}</p>` : ''}${x.unclaimed.length ? `<p class="note">Approved in Dokanly but not in your list: ${x.unclaimed.map((u) => esc(u.utr)).join(', ')}</p>` : ''}`; } catch (x) { toast(x.message, true); } });
    $('#fkf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('payments/fake-check', { method: 'POST', body: formBody(e.target) }); $('#fkOut').innerHTML = `<div class="list">${x.checks.map((c) => `<div class="row"><div class="t"><b>${esc(c.name)}</b></div><span>${c.ok === null ? '⚠️' : c.ok ? '✅' : '❌'}</span></div>`).join('')}</div><p class="note">${esc(x.verdict)}</p>`; } catch (x) { toast(x.message, true); } });
  }
  async function vApps() {
    frame('apps', 'App Store', SK, { back: true });
    const r = await api('apps');
    const pend = {}; (r.purchases || []).forEach((x) => { if (x.status === 'pending') pend[x.app_id] = x; });
    const openBtn = (a) => String(a.open || '').startsWith('sheet:') ? `<button class="btn sm sec" data-aopen="${a.id}">Open</button>` : `<a class="btn sm sec" href="#${esc(a.open || 'store')}">Open</a>`;
    const card = (a) => `<div class="box appc"><div class="hd"><b>${esc(a.name)}</b>${a.owner_free ? '<span class="pill g">Free for you</span>' : a.price > 0 ? `<span class="pill prem">${rs(a.price)}</span>` : '<span class="pill g">Free</span>'}</div><p class="tiny muted">${esc(a.desc || '')}</p>
<div class="tiny">${a.owned ? (a.installed ? (a.enabled ? '✅ Installed and ON' : 'Installed, OFF') : 'Owned — not installed') : pend[a.id] ? '⏳ Payment sent — waiting for approval' : 'Not owned'}${a.owner_free ? ' · Yours as platform owner' : ''}${a.available === false && !a.owned ? ' · Not available right now' : ''}</div>
<div class="btns mt8">${!a.owned ? (pend[a.id] ? '<span class="pill w">Waiting for approval</span>' : `<button class="btn sm" data-abuy="${a.id}" ${a.available === false ? 'disabled' : ''}>Buy ${rs(a.price)}</button>`) : !a.installed ? `<button class="btn sm" data-ainstall="${a.id}">Install</button>` : `${openBtn(a)}<button class="btn sm ${a.enabled ? 'ghost' : 'sec'}" data-atoggle="${a.id}" data-on="${a.enabled ? '0' : '1'}">${a.enabled ? 'Turn OFF' : 'Turn ON'}</button>`}</div></div>`;
    frame('apps', 'App Store', `<p class="muted">Install apps to your store website in one tap. Free apps work at once. Premium apps unlock after payment approval.</p>${ME.user.is_platform ? '<a class="btn sec full" href="/owner#apps">Manage app prices (Owner Panel)</a>' : ''}<div class="appg">${r.apps.map(card).join('')}</div>
<h2 class="h">Your app purchases</h2>${r.purchases.length ? `<div class="list">${r.purchases.map((x) => `<div class="row"><div class="t"><b>${esc(x.app_id)}</b><small>UTR ${esc(x.utr)} · ${fdt(x.created_at)}</small></div><div class="v"><b>${rs(x.amount)}</b><br><span class="pill ${x.status === 'approved' ? 'g' : x.status === 'pending' ? 'w' : 'r'}">${esc(x.status)}</span></div></div>`).join('')}</div>` : '<p class="muted">No purchases yet.</p>'}`, { back: true });
    app.querySelectorAll('[data-ainstall]').forEach((b) => b.addEventListener('click', async () => { try { await api(`apps/${b.dataset.ainstall}/install`, { method: 'POST', body: {} }); toast('Installed ✓'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-atoggle]').forEach((b) => b.addEventListener('click', async () => { try { await api(`apps/${b.dataset.atoggle}/toggle`, { method: 'POST', body: { enabled: b.dataset.on === '1' } }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-aopen]').forEach((b) => b.addEventListener('click', () => { const a = r.apps.find((x) => x.id === b.dataset.aopen); const rel = String(a.open || '').slice(6) || 'store';
      const { el, close } = modalForm(a.name, `<div class="stack"><p class="muted m0">${esc(a.desc || '')}</p><p class="m0">${a.enabled ? '✅ This app is ON for your store.' : 'This app is OFF for your store.'}</p><p class="tiny muted m0">It works in your store automatically when ON. Related work (orders, customers) happens in the linked screen.</p><div class="btns"><button class="btn sec" data-ostog="${a.id}" data-on="${a.enabled ? '0' : '1'}">${a.enabled ? 'Turn OFF' : 'Turn ON'}</button><a class="btn" href="#${esc(rel)}" data-osgo="1">Open related screen</a></div></div>`);
      el.querySelector('[data-osgo]').addEventListener('click', () => close());
      el.querySelector('[data-ostog]').addEventListener('click', async (e2) => { try { await api(`apps/${a.id}/toggle`, { method: 'POST', body: { enabled: e2.target.dataset.on === '1' } }); close(); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } }); }));
    app.querySelectorAll('[data-abuy]').forEach((b) => b.addEventListener('click', () => { const a = r.apps.find((x) => x.id === b.dataset.abuy);
      if (!r.pay_ready || !a.pay) { modalForm('Buy ' + a.name, '<div class="stack"><p class="m0">Payments are being set up — try again soon.</p><p class="tiny muted m0">The receiving UPI for app payments is not set yet, so this app cannot be bought right now.</p></div>'); return; }
      const { el, close } = modalForm('Buy ' + a.name, `<form id="abf" class="stack"><p class="muted m0">Pay <b>${rs(a.price)}</b> for <b>${esc(a.name)}</b> by UPI. Scan the QR or open your UPI app, then write the 12-digit UTR. The app unlocks after approval.</p><div class="qrbox">${a.pay.qr}<p class="tiny muted m0">Scan to pay ${rs(a.price)} · ${esc(a.name)}</p></div><p class="m0">UPI ID: <span class="sel">${esc(r.pay_upi)}</span> <button type="button" class="btn sm sec" data-copyupi="1">Copy</button></p><a class="btn full" href="${esc(a.pay.link)}">Open UPI app to pay</a><label>12-digit UTR<input name="utr" inputmode="numeric" maxlength="14" required></label><p class="err" hidden></p><button class="btn full">Submit payment</button></form>`);
      el.querySelector('[data-copyupi]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(r.pay_upi); toast('UPI ID copied ✓'); } catch (_) { toast('Copy the UPI ID shown above', true); } });
      el.querySelector('#abf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (bd) => api(`apps/${a.id}/buy`, { method: 'POST', body: bd }))) { close(); toast('Payment sent ✓ Waiting for approval'); route(); } }); }));
  }
  async function vExpenses() {
    frame('expenses', 'Expenses & day close', SK, { back: true });
    const [r, dc] = await Promise.all([api('expenses?range=month'), api('day-close')]);
    frame('expenses', 'Expenses & day close', `<div class="cards"><div class="kc r"><small>Expenses (month)</small><b>${rs(r.total)}</b></div>${Object.entries(r.by_category || {}).map(([c, v]) => `<div class="kc"><small>${esc(c)}</small><b>${rs(v)}</b></div>`).join('')}</div>
<details class="box" open><summary><b>＋ Add expense</b></summary><form id="exf" class="stack mt10"><div class="g2"><label>Category<select name="category">${r.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label><label>Amount ₹<input name="amount" inputmode="decimal" required></label></div><div class="g2"><label>Date<input name="day" type="date" value="${dc.day}"></label><label>Note<input name="note" maxlength="200" placeholder="What was it for?"></label></div><label>Bill photo (optional)<input type="file" id="exphoto" accept="image/*"></label><p class="err" hidden></p><button class="btn full">Save expense</button></form></details>
<h2 class="h">Recent expenses</h2>${r.expenses.length ? `<div class="list">${r.expenses.map((x) => `<div class="row"><div class="t"><b>${esc(x.category)}</b><small>${fd(x.at)}${x.note ? ' · ' + esc(x.note) : ''}</small></div><div class="v"><b>${rs(x.amount)}</b><br><button class="btn sm ghost" data-exdel="${x.id}">Delete</button></div></div>`).join('')}</div>` : '<p class="muted">No expenses this month.</p>'}
<h2 class="h">Day close — ${dc.day}</h2><div class="cards"><div class="kc"><small>Opening cash</small><b>${rs(dc.opening_cash)}</b></div><div class="kc"><small>Cash sales</small><b>${rs(dc.cash)}</b></div><div class="kc"><small>Dues received</small><b>${rs(dc.dues_received)}</b></div><div class="kc"><small>Supplier paid</small><b>${rs(dc.supplier_paid)}</b></div><div class="kc r"><small>Expenses</small><b>${rs(dc.expenses)}</b></div><div class="kc g"><small>Expected cash in box</small><b>${rs(dc.expected_cash)}</b></div><div class="kc"><small>Sales</small><b>${rs(dc.sales)}</b></div><div class="kc g"><small>Net profit</small><b>${rs(dc.net_profit)}</b></div></div>
<form id="dcf" class="box stack"><b>Count the cash and close the day</b><div class="g2"><label>Cash counted ₹<input name="counted_cash" inputmode="decimal" required></label><label>Note<input name="note" maxlength="200"></label></div><div id="dcOut"></div><p class="err" hidden></p><button class="btn full">Close day</button></form>
<details class="box"><summary><b>Cash count helper (notes)</b></summary><form id="ccf" class="stack mt10"><div class="g2">${[500, 200, 100, 50, 20, 10, 5, 2, 1].map((d) => `<label>₹${d} notes<input name="n${d}" inputmode="numeric" placeholder="0"></label>`).join('')}</div><div id="ccOut"></div><button class="btn sec">Count cash</button></form></details>`, { back: true });
    $('#exf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); const f = $('#exphoto').files[0]; try { if (f) b.photo_id = await uploadPhoto(f); await api('expenses', { method: 'POST', body: b }); toast('Expense saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-exdel]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Delete this expense?', 'Delete', true))) return; try { await api('expenses/' + b.dataset.exdel, { method: 'DELETE' }); toast('Deleted'); route(); } catch (x) { toast(x.message, true); } }));
    $('#dcf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('day-close', { method: 'POST', body: formBody(e.target) }); $('#dcOut').innerHTML = `<p class="note ${x.diff === 0 ? 'g' : 'r'}">Day closed ✓ Counted ${rs(x.counted_cash)} · expected ${rs(x.expected_cash)} · difference ${rs(x.diff)}</p>`; } catch (x) { toast(x.message, true); } });
    $('#ccf').addEventListener('submit', async (e) => { e.preventDefault(); const notes = {}; [500, 200, 100, 50, 20, 10, 5, 2, 1].forEach((d) => { notes[d] = Number(e.target['n' + d].value) || 0; }); try { const x = await api('cash-count', { method: 'POST', body: { notes } }); $('#ccOut').innerHTML = `<p class="note">Total counted: <b>${rs(x.total)}</b> · expected ${rs(x.expected)} · difference ${rs(x.diff)}</p>`; $('#dcf').counted_cash.value = x.total; } catch (x) { toast(x.message, true); } });
  }
  async function vReturns() {
    frame('returns', 'Returns & exchange', SK, { back: true });
    const r = await api('returns');
    frame('returns', 'Returns & exchange', `<p class="muted">Returned items go back to stock. Refund can be cash, wallet, Bcoin or exchange.</p>
<details class="box" open><summary><b>＋ New return</b></summary><form id="rtf" class="stack mt10"><div class="g2"><label>From<select name="src"><option value="bill">Shop bill</option><option value="order">Online order</option></select></label><label>Bill / order ID<input name="src_id" inputmode="numeric" required></label></div><button type="button" class="btn sec" id="rtLoad">Load items</button><div id="rtItems"></div>
<label>Refund to<select name="refund_mode"><option value="wallet">Shop wallet</option><option value="coins">Bcoin</option><option value="cash">Cash / UPI</option><option value="exchange">Exchange</option></select></label><label>Reason<input name="reason" maxlength="200" placeholder="Why is it returned?"></label><p class="err" hidden></p><button class="btn full">Save return</button></form></details>
<h2 class="h">Past returns</h2>${r.returns.length ? `<div class="list">${r.returns.map((x) => { let its = []; try { its = JSON.parse(x.items_json || '[]'); } catch (_) {} return `<div class="row"><div class="t"><b>${rs(x.amount)} · ${esc(x.refund_mode)}</b><small>${esc(x.customer_name || x.phone || '')} · ${its.map((i) => esc(i.name) + ' × ' + i.qty).join(', ')}${x.reason ? ' · ' + esc(x.reason) : ''}</small></div><small class="muted">${fdt(x.created_at)}</small></div>`; }).join('')}</div>` : '<p class="muted">No returns yet.</p>'}`, { back: true });
    let srcItems = [];
    $('#rtLoad').addEventListener('click', async () => { const f = $('#rtf'); const id = Number(f.src_id.value); if (!id) { toast('Write the bill/order ID', true); return; }
      try { if (f.src.value === 'bill') { const x = await api('bills/' + id); srcItems = x.items; } else { const x = await api('orders'); const o = (x.orders || []).find((y) => y.id === id); if (!o) throw new Error('Order not found'); srcItems = o.items || []; }
        $('#rtItems').innerHTML = srcItems.length ? srcItems.map((i, ix) => `<label class="chk"><input type="checkbox" data-rtix="${ix}"> ${esc(i.name)}${i.variant_name ? ' (' + esc(i.variant_name) + ')' : ''} × <input type="number" min="1" max="${i.qty}" value="${i.qty}" data-rtq="${ix}" class="w76"> <small class="muted">of ${i.qty} · ${rs(i.price)}</small></label>`).join('') : '<p class="muted">No items found.</p>';
      } catch (x) { toast(x.message, true); } });
    $('#rtf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const items = [...f.querySelectorAll('[data-rtix]:checked')].map((c) => { const i = srcItems[Number(c.dataset.rtix)]; return { item_id: i.id, product_id: i.product_id, variant_id: i.variant_id || 0, qty: Number(f.querySelector(`[data-rtq="${c.dataset.rtix}"]`).value) || 1 }; });
      if (!items.length) { toast('Load items and tick what is returned', true); return; }
      const b = { items, refund_mode: f.refund_mode.value, reason: f.reason.value }; if (f.src.value === 'bill') b.bill_id = Number(f.src_id.value); else b.order_id = Number(f.src_id.value);
      if (await submitForm(f, () => api('returns', { method: 'POST', body: b }))) { toast('Return saved ✓ Stock updated'); ITEMS = null; route(); } });
  }
  async function vWarranties() {
    frame('warranties', 'Warranties', SK, { back: true });
    const r = await api('warranties');
    frame('warranties', 'Warranties', `<p class="muted">Warranty cards are made automatically when a warranty item is sold. Register a claim when a customer comes back.</p>
<h2 class="h">Warranty cards</h2>${r.warranties.length ? `<div class="list">${r.warranties.map((w) => `<div class="row"><div class="t"><b>${esc(w.pname || 'Item')}</b><small>${esc(w.customer_name || w.phone || '')} · till ${fd(w.expires_at)}${w.serial ? ' · Serial ' + esc(w.serial) : ''}</small></div><span class="pill ${w.expires_at > Date.now() ? 'g' : 'r'}">${w.expires_at > Date.now() ? 'Covered' : 'Expired'}</span></div>`).join('')}</div>` : '<p class="muted">No warranty cards yet. Set warranty months on an item, then sell it.</p>'}
<form id="wcf" class="box stack"><b>New warranty claim</b><label>Warranty card<select name="warranty_id">${r.warranties.map((w) => `<option value="${w.id}">${esc(w.pname || 'Item')} — ${esc(w.customer_name || w.phone || '')} (till ${fd(w.expires_at)})</option>`).join('')}</select></label><label>Problem<textarea name="issue" rows="2" maxlength="300" required></textarea></label><p class="err" hidden></p><button class="btn sec">Register claim</button></form>
<h2 class="h">Claims</h2>${r.claims.length ? r.claims.map((c) => `<div class="box" data-claim="${c.id}"><div class="hd"><b>Claim #${c.id}</b><span class="pill ${c.status === 'done' || c.status === 'replaced' ? 'g' : 'w'}">${esc(c.status)}</span></div><p class="tiny">${esc(c.issue || '')}</p><form class="stack clf"><div class="g2"><label>Status<select name="status">${['open', 'repairing', 'replaced', 'rejected', 'done'].map((x) => `<option ${c.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Resolution<input name="resolution" value="${esc(c.resolution || '')}" maxlength="200"></label></div><button class="btn sm sec">Save claim</button></form></div>`).join('') : '<p class="muted">No claims yet.</p>'}`, { back: true });
    const wf = $('#wcf'); if (wf) wf.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('warranties/claim', { method: 'POST', body: formBody(e.target) }); toast(x.covered ? 'Claim registered ✓ Covered by warranty' : 'Claim registered (warranty expired)'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-claim]').forEach((box) => { box.querySelector('.clf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('warranties/claim/' + box.dataset.claim, { method: 'PUT', body: formBody(e.target) }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } }); });
  }
  async function vStocktools() {
    frame('stocktools', 'Stock tools', SK, { back: true });
    const [list, mm, re, ex, se, ba, tr, L] = await Promise.all([items(true), api('stock/mismatch').catch(() => ({ mismatches: [] })), api('stock/reorder-smart').catch(() => ({ items: [] })), api('stock/expiry').catch(() => ({ expiring_soon: [], expired: [] })), api('stock/serials').catch(() => ({ serials: [] })), api('stock/batches').catch(() => ({ batches: [] })), api('stock/transfers').catch(() => ({ transfers: [] })), api('business/list').catch(() => ({ businesses: [] }))]);
    frame('stocktools', 'Stock tools', `<p class="muted">Count stock, fix differences, record damage and move stock between your businesses.</p>
${mm.mismatches.length ? `<p class="note r">⚠️ Stock mismatch: ${mm.mismatches.map((x) => esc(x.name) + ' (total ' + x.stock + ', variants ' + x.variant_sum + ')').join(' · ')}</p>` : ''}
<details class="box"><summary><b>Stock audit (count & fix)</b></summary><p class="tiny muted mt8">Count the real stock and write it here. Differences are shown before anything changes.</p><div class="list" id="audList">${list.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>System stock: ${x.stock}</small></div><label class="lblqty"><span>Counted</span><input class="w76" type="number" min="0" inputmode="numeric" data-aud="${x.id}" placeholder="${x.stock}"></label></div>`).join('')}</div><div id="audOut"></div><div class="btns mt8"><button type="button" class="btn sec" id="audRun">Check differences</button></div></details>
<div class="g2"><form id="dmf" class="box stack"><b>Damage entry</b><label>Item<select name="product_id">${itemOpts(list)}</select></label><div class="g2"><label>Quantity<input name="qty" inputmode="numeric" required></label><label>Reason<input name="reason" maxlength="120" placeholder="Broken / expired"></label></div><label>Photo (optional)<input type="file" id="dmphoto" accept="image/*"></label><p class="err" hidden></p><button class="btn sec">Record damage</button></form>
<form id="adjf" class="box stack"><b>Stock adjustment</b><label>Item<select name="product_id" id="adjItem">${itemOpts(list)}</select></label><label>Variant (if any)<select name="variant_id" id="adjVar"><option value="">Whole item</option></select></label><div class="g2"><label>New stock<input name="stock" inputmode="numeric" required></label><label>Reason (required)<input name="reason" maxlength="120" required></label></div><p class="err" hidden></p><button class="btn sec">Set stock</button></form></div>
<form id="trf" class="box stack"><b>Stock transfer to another business</b><div class="g2"><label>Item<select name="product_id">${itemOpts(list)}</select></label><label>To business<select name="to_shop_id">${bizOpts(L.businesses, ME.shop.id)}</select></label></div><label>Quantity<input name="qty" inputmode="numeric" required></label><p class="err" hidden></p><button class="btn sec">Transfer stock</button>${tr.transfers.length ? `<div class="tiny muted mt6">${tr.transfers.slice(0, 5).map((x) => esc(x.note || '')).join('<br>')}</div>` : ''}</form>
<h2 class="h">Smart reorder</h2>${re.items.length ? `<div class="list">${re.items.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>Stock ${x.stock} · sold ${x.sold30} in 30 days${x.days_left !== null ? ' · about ' + x.days_left + ' days left' : ''}</small></div><div class="v"><b>Order ${x.order_qty}</b></div></div>`).join('')}</div><p><a class="btn sec" href="#suppliers">Order from supplier</a></p>` : '<p class="muted">Nothing to reorder right now.</p>'}
<h2 class="h">Expiry</h2>${ex.expiring_soon.length || ex.expired.length ? `<div class="list">${ex.expired.map((x) => `<a class="row" href="#item/${x.id}"><div class="t"><b>${esc(x.name)}</b><small>Expired ${esc(x.expiry_date)} · ${x.stock} pcs</small></div><span class="pill r">Expired</span></a>`).join('')}${ex.expiring_soon.map((x) => `<a class="row" href="#item/${x.id}"><div class="t"><b>${esc(x.name)}</b><small>Expires ${esc(x.expiry_date)} · ${x.stock} pcs</small></div><span class="pill w">Soon</span></a>`).join('')}</div><button type="button" class="btn sec" id="exSale">Start expiry sale (discount expiring items)</button>` : '<p class="muted">No expiring items.</p>'}
<div class="g2"><form id="sef" class="box stack"><b>Serial numbers</b><label>Item<select name="product_id">${itemOpts(list)}</select></label><label>Serials (comma or space separated)<textarea name="serials" rows="2"></textarea></label><p class="err" hidden></p><button class="btn sec">Add serials</button>${se.serials.length ? `<div class="tiny muted">${se.serials.slice(0, 10).map((x) => esc(x.pname) + ': ' + esc(x.serial) + ' (' + esc(x.status) + ')').join('<br>')}</div>` : ''}</form>
<form id="baf" class="box stack"><b>Batches</b><label>Item<select name="product_id">${itemOpts(list)}</select></label><div class="g2"><label>Batch no.<input name="batch_no" maxlength="40"></label><label>Quantity<input name="qty" inputmode="numeric"></label></div><div class="g2"><label>Expiry<input name="expiry_date" type="date"></label><label>Buy price ₹<input name="buy_price" inputmode="decimal"></label></div><p class="err" hidden></p><button class="btn sec">Add batch</button>${ba.batches.length ? `<div class="tiny muted">${ba.batches.slice(0, 10).map((x) => esc(x.pname) + ' · ' + esc(x.batch_no || '') + ' · ' + x.qty + ' pcs' + (x.expiry_date ? ' · exp ' + esc(x.expiry_date) : '')).join('<br>')}</div>` : ''}</form></div>`, { back: true });
    let auditId = null;
    $('#audRun').addEventListener('click', async () => { const counts = [...app.querySelectorAll('[data-aud]')].filter((i) => i.value !== '').map((i) => ({ product_id: Number(i.dataset.aud), counted: Number(i.value) })); if (!counts.length) { toast('Write counted stock for at least one item', true); return; }
      try { const x = await api('stock/audit', { method: 'POST', body: { counts } }); auditId = x.id; $('#audOut').innerHTML = x.diffs.length ? `<p class="note r">${x.diffs.length} items differ:</p><div class="list">${x.diffs.map((d) => `<div class="row"><div class="t"><b>${esc(d.name)}</b><small>System ${d.system} · counted ${d.counted}</small></div><b class="${d.diff < 0 ? 'bad' : 'ok'}">${d.diff > 0 ? '+' : ''}${d.diff}</b></div>`).join('')}</div><button type="button" class="btn" id="audApply">Fix stock to counted numbers</button>` : '<p class="note g">All counted items match ✓</p>';
        const ap = $('#audApply'); if (ap) ap.addEventListener('click', async () => { if (!(await ask('Fix stock to the counted numbers?', 'Fix stock', true))) return; try { const y = await api(`stock/audit/${auditId}/apply`, { method: 'POST', body: {} }); toast(`Stock fixed for ${y.corrected} items ✓`); ITEMS = null; route(); } catch (x) { toast(x.message, true); } });
      } catch (x) { toast(x.message, true); } });
    $('#dmf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); const f = $('#dmphoto').files[0]; try { if (f) b.photo_id = await uploadPhoto(f); await api('stock/damage', { method: 'POST', body: b }); toast('Damage recorded ✓'); ITEMS = null; route(); } catch (x) { toast(x.message, true); } });
    $('#adjItem').addEventListener('change', async (e) => { try { const x = await api('items/' + e.target.value); $('#adjVar').innerHTML = '<option value="">Whole item</option>' + (x.item.variants || []).map((v) => `<option value="${v.id}">${esc(v.name)} (stock ${v.stock})</option>`).join(''); } catch (_) {} });
    $('#adjf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('stock/adjust', { method: 'POST', body: b }))) { toast('Stock updated ✓'); ITEMS = null; route(); } });
    $('#trf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('stock/transfer', { method: 'POST', body: b }))) { toast('Stock transferred ✓'); ITEMS = null; route(); } });
    const es = $('#exSale'); if (es) es.addEventListener('click', async () => { if (!(await ask('Discount expiring items now?', 'Start sale'))) return; try { const x = await api('stock/expiry-sale', { method: 'POST', body: {} }); toast(`Expiry sale on for ${x.discounted} items ✓`); ITEMS = null; route(); } catch (x) { toast(x.message, true); } });
    $('#sef').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('stock/serials', { method: 'POST', body: b }))) { toast('Serials added ✓'); route(); } });
    $('#baf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('stock/batches', { method: 'POST', body: b }))) { toast('Batch added ✓'); route(); } });
  }
  async function vSuppliers() {
    frame('suppliers', 'Suppliers', SK, { back: true });
    const [sup, ord, pc, list] = await Promise.all([api('parties?type=supplier'), api('suppliers/orders'), api('suppliers/price-compare').catch(() => ({ items: [] })), items(true)]);
    const supOpts = (sup.parties || []).map((x) => `<option value="${x.id}" data-name="${esc(x.name)}" data-phone="${esc(x.phone || '')}">${esc(x.name)}${x.phone ? ' · ' + esc(x.phone) : ''}</option>`).join('');
    frame('suppliers', 'Suppliers', `<p class="muted">Supplier orders are drafts first. Nothing is sent until you tap OK — then WhatsApp opens with the ready message.</p>
<div class="list"><a class="row" href="#parties/supplier"><span class="ni">${ic('users')}</span><div class="t"><b>Supplier list & payments</b><small>${(sup.parties || []).length} suppliers</small></div><span class="muted">›</span></a></div>
<form id="sof" class="box stack"><b>New supplier order (draft)</b><label>Supplier<select name="supplier_pick" id="soPick"><option value="">New supplier…</option>${supOpts}</select></label><div class="g2"><label>Supplier name<input name="supplier_name" required></label><label>Supplier WhatsApp<input name="supplier_phone" inputmode="numeric"></label></div>
<label>Items — one per line: Item name x quantity<textarea name="items_txt" rows="5" placeholder="Type-C Cable x 20"></textarea></label><label>Note<input name="note" maxlength="200"></label><p class="err" hidden></p><button class="btn full">Make draft order</button></form>
<button type="button" class="btn sec full" id="rsDraft">Make restock draft from low stock</button>
<h2 class="h">Orders</h2>${ord.orders.length ? ord.orders.map((o) => { let its = []; try { its = JSON.parse(o.items_json || '[]'); } catch (_) {} const wa = o.supplier_phone ? `https://wa.me/91${o.supplier_phone}?text=${encodeURIComponent(o.text || '')}` : ''; return `<div class="box" data-so="${o.id}"><div class="hd"><b>${esc(o.supplier_name || 'Supplier')}</b><span class="pill ${o.status === 'sent' ? 'g' : 'w'}">${o.status === 'sent' ? 'Sent ✓' : 'Draft — not sent'}</span></div><p class="tiny">${its.map((i) => esc(i.name) + ' × ' + i.qty).join(' · ')}</p><pre class="pre">${esc(o.text || '')}</pre>${o.status !== 'sent' ? `<div class="btns">${wa ? `<a class="btn sm green" target="_blank" rel="noopener" href="${wa}">${ic('wa')} Open WhatsApp</a>` : ''}<button class="btn sm sec" data-sosent="${o.id}">I sent it — mark sent (my OK)</button></div>` : `<p class="tiny muted">Sent ${o.sent_at ? fdt(o.sent_at) : ''}</p>`}</div>`; }).join('') : '<p class="muted">No supplier orders yet.</p>'}
<div class="g2"><form id="svf" class="box stack"><b>Supplier visit</b><label>Supplier<select name="supplier_id">${supOpts}</select></label><label>Note<input name="note" maxlength="200" placeholder="What was discussed?"></label><label>Next visit<input name="next_day" type="date"></label><button class="btn sec">Save visit</button></form>
<form id="srf" class="box stack"><b>Return to supplier</b><label>Supplier<select name="supplier_id">${supOpts}</select></label><label>Item<select name="product_id">${itemOpts(list)}</select></label><div class="g2"><label>Quantity<input name="qty" inputmode="numeric" required></label><label>Reason<input name="reason" maxlength="120"></label></div><p class="err" hidden></p><button class="btn sec">Return stock</button></form></div>
<h2 class="h">Supplier price compare</h2>${pc.items.length ? `<table class="t"><tr><th>Item</th><th class="n">Buy price</th><th class="n">Last buy</th><th class="n">Best buy</th></tr>${pc.items.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${rs(x.buy_price)}</td><td class="n">${x.last_buy ? rs(x.last_buy) : '—'}</td><td class="n">${x.best_buy ? rs(x.best_buy) : '—'}</td></tr>`).join('')}</table>` : '<p class="muted">Buy prices will appear after purchases.</p>'}`, { back: true });
    $('#soPick').addEventListener('change', (e) => { const o = e.target.selectedOptions[0]; if (o && o.value) { $('#sof').supplier_name.value = o.dataset.name || ''; $('#sof').supplier_phone.value = o.dataset.phone || ''; } });
    $('#sof').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const items = String(f.items_txt.value || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const m2 = x.match(/^(.*?)(?:\s*[x×]\s*(\d+))?$/i); return { name: (m2[1] || x).trim(), qty: Number(m2[2]) || 1 }; });
      try { const x = await api('suppliers/orders', { method: 'POST', body: { supplier_name: f.supplier_name.value, supplier_phone: f.supplier_phone.value, items, note: f.note.value } }); toast('Draft ready ✓ Check it below, then send'); route(); } catch (x) { toast(x.message, true); } });
    $('#rsDraft').addEventListener('click', async () => { const f = $('#sof'); if (!f.supplier_name.value.trim()) { toast('Write the supplier name first', true); f.supplier_name.focus(); return; } try { await api('suppliers/restock-draft', { method: 'POST', body: { supplier_name: f.supplier_name.value, supplier_phone: f.supplier_phone.value } }); toast('Restock draft ready ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-sosent]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Mark this order as sent? Only do this after you sent the WhatsApp message.', 'Yes, I sent it'))) return; try { await api(`suppliers/orders/${b.dataset.sosent}/sent`, { method: 'POST', body: { confirmed: true } }); toast('Marked sent ✓'); route(); } catch (x) { toast(x.message, true); } }));
    $('#svf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); b.next_at = b.next_day ? Date.parse(b.next_day + 'T12:00:00Z') : null; delete b.next_day; try { await api('suppliers/visits', { method: 'POST', body: b }); toast('Visit saved ✓'); e.target.reset(); } catch (x) { toast(x.message, true); } });
    $('#srf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('suppliers/returns', { method: 'POST', body: b }))) { toast('Returned to supplier ✓'); ITEMS = null; route(); } });
  }
  async function vDelivery() {
    frame('delivery', 'Delivery & queue', SK, { back: true });
    const [boys, q, pack, route2] = await Promise.all([api('boys'), api('queue'), api('orders/packing-list').catch(() => ({ orders: [] })), api('orders/delivery-route').catch(() => ({ route: [] }))]);
    frame('delivery', 'Delivery & queue', `<h2 class="h">Delivery boys</h2>${boys.boys.length ? `<div class="list">${boys.boys.map((b) => `<div class="row" data-boy="${b.id}"><div class="t"><b>${esc(b.name)} ${b.active ? '' : '<span class="pill r">Off</span>'}</b><small>${esc(b.phone)} · ${b.deliveries || 0} deliveries${b.rating ? ' · ★ ' + b.rating : ''} · cash with him ${rs(b.cash_collected || 0)}${b.lat ? ` · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${b.lat},${b.lng}">location</a>` : ''}</small></div><div class="btns"><button class="btn sm sec" data-bcash="${b.id}">Cash received</button><button class="btn sm ghost" data-btog="${b.id}" data-on="${b.active ? '0' : '1'}">${b.active ? 'Turn off' : 'Turn on'}</button></div></div>`).join('')}</div>` : '<p class="muted">No delivery boys yet.</p>'}
<details class="box"><summary><b>＋ Add delivery boy</b></summary><form id="boyf" class="stack mt10"><div class="g2"><label>Name<input name="name" maxlength="60" required></label><label>Mobile<input name="phone" inputmode="numeric" required></label></div><label>Login PIN (4–8 digits)<input name="pin" inputmode="numeric" maxlength="8"></label><label class="chk"><input type="checkbox" name="share"> Also add to my other businesses</label><p class="err" hidden></p><button class="btn full">Add delivery boy</button><p class="tiny muted m0">He logs in at your store link → Delivery boy login, with mobile + PIN.</p></form></details>
<h2 class="h">Smart queue (today)</h2><div class="btns"><button type="button" class="btn" id="qNext">Call next token</button></div>${q.tokens.length ? `<div class="list">${q.tokens.map((t) => `<div class="row"><div class="t"><b>Token ${t.token_no}</b><small>${esc(t.name || '')} ${esc(t.phone || '')} · ${esc(t.status)}</small></div>${t.status !== 'done' ? `<button class="btn sm sec" data-qdone="${t.id}">Done</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">No tokens today. Customers take tokens from your store page.</p>'}
<h2 class="h">Packing list</h2>${pack.orders.length ? pack.orders.map((o) => `<div class="box"><b>${esc(o.no)} · ${esc(o.name || '')}</b><p class="tiny">${(o.items || []).map((i) => esc(i.name) + ' × ' + i.qty).join(' · ')}</p><p class="tiny muted">${esc(o.address || '')} ${esc(o.pin || '')}</p></div>`).join('') + '<button type="button" class="btn sec" id="packPrint">Print packing list</button>' : '<p class="muted">No orders to pack.</p>'}
<h2 class="h">Delivery route (by PIN)</h2>${route2.route.length ? `<div class="list">${route2.route.map((o) => `<div class="row"><div class="t"><b>${esc(o.no)} · ${esc(o.name || '')} ${o.urgent ? '<span class="pill r">Urgent</span>' : ''}</b><small>${esc(o.address || '')} ${esc(o.pin || '')}${o.landmark ? ' · ' + esc(o.landmark) : ''} · ${rs(o.total)}</small></div><a class="btn sm sec" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((o.address || '') + ' ' + (o.pin || ''))}">Map</a></div>`).join('')}</div>` : '<p class="muted">No deliveries waiting.</p>'}`, { back: true });
    $('#boyf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); b.share = e.target.share.checked; if (await submitForm(e.target, () => api('boys', { method: 'POST', body: b }))) { toast('Delivery boy added ✓'); route(); } });
    app.querySelectorAll('[data-bcash]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Mark cash as received from this delivery boy?', 'Cash received'))) return; try { await api(`boys/${b.dataset.bcash}/cash-reset`, { method: 'POST', body: {} }); toast('Cash cleared ✓'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-btog]').forEach((b) => b.addEventListener('click', async () => { const boy = boys.boys.find((x) => x.id === Number(b.dataset.btog)); try { await api('boys/' + boy.id, { method: 'PUT', body: { name: boy.name, active: b.dataset.on === '1' } }); route(); } catch (x) { toast(x.message, true); } }));
    $('#qNext').addEventListener('click', async () => { try { const x = await api('queue/next', { method: 'POST', body: {} }); beep(); toast(`Token ${x.token.token_no} called 📣`); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-qdone]').forEach((b) => b.addEventListener('click', async () => { try { await api(`queue/${b.dataset.qdone}/done`, { method: 'POST', body: {} }); route(); } catch (x) { toast(x.message, true); } }));
    const pp = $('#packPrint'); if (pp) pp.addEventListener('click', () => printHtml('Packing list', pack.orders.map((o) => `<h3>${esc(o.no)} · ${esc(o.name || '')}</h3><p>${(o.items || []).map((i) => '☐ ' + esc(i.name) + ' × ' + i.qty).join('<br>')}</p><p>${esc(o.address || '')} ${esc(o.pin || '')}</p>`).join('')));
  }
  async function vOffers() {
    frame('offers', 'Offers & combos', SK, { back: true });
    const [list, combos, events, polls, notices, gifts, wallets] = await Promise.all([items(true), api('combos'), api('events'), api('polls'), api('notices'), api('giftcards'), api('wallets')]);
    frame('offers', 'Offers & combos', `<div class="list"><a class="row" href="#coupons"><span class="ni">${ic('tag')}</span><div class="t"><b>Coupons</b><small>Discount codes and free-delivery codes</small></div><span class="muted">›</span></a><a class="row" href="#store"><span class="ni">${ic('gift')}</span><div class="t"><b>Spin, group order & first-order offer</b><small>Set in Store settings → Store features</small></div><span class="muted">›</span></a></div>
<h2 class="h">Combo offers</h2>${combos.combos.length ? `<div class="list">${combos.combos.map((c) => { let its = []; try { its = JSON.parse(c.items_json || '[]'); } catch (_) {} return `<div class="row"><div class="t"><b>${esc(c.name)}</b><small>${its.map((i) => { const p = list.find((x) => x.id === i.product_id); return esc(p ? p.name : '#' + i.product_id) + ' × ' + i.qty; }).join(' + ')} · ${rs(c.price)}</small></div>${c.active ? `<button class="btn sm ghost danger-t" data-cbdel="${c.id}">Turn off</button>` : '<span class="pill r">Off</span>'}</div>`; }).join('')}</div>` : '<p class="muted">No combos yet.</p>'}
<form id="cbf" class="box stack"><b>New combo</b><label>Combo name<input name="name" maxlength="80" placeholder="Cable + Charger combo"></label><div class="g2"><label>Item 1<select name="p1">${itemOpts(list)}</select></label><label>Qty<input name="q1" inputmode="numeric" value="1"></label></div><div class="g2"><label>Item 2<select name="p2">${itemOpts(list)}</select></label><label>Qty<input name="q2" inputmode="numeric" value="1"></label></div><div class="g2"><label>Item 3 (optional)<select name="p3"><option value="">—</option>${itemOpts(list)}</select></label><label>Qty<input name="q3" inputmode="numeric" value="1"></label></div><label>Combo price ₹<input name="price" inputmode="decimal" required></label><p class="err" hidden></p><button class="btn sec">Create combo</button></form>
<h2 class="h">Sales & festival offers</h2>${events.events.length ? `<div class="list">${events.events.map((e) => `<div class="row"><div class="t"><b>${esc(e.name)}</b><small>${e.kind === 'flat' ? rs(e.value) + ' off' : e.value + '% off'} · ${esc(e.scope)}${e.starts_at ? ' · ' + fd(e.starts_at) : ''}${e.ends_at ? ' → ' + fd(e.ends_at) : ''}</small></div>${e.active ? `<button class="btn sm ghost danger-t" data-evdel="${e.id}">Turn off</button>` : '<span class="pill r">Off</span>'}</div>`).join('')}</div>` : '<p class="muted">No sales running.</p>'}
<form id="evf" class="box stack"><b>New sale</b><label>Sale name<input name="name" maxlength="80" placeholder="Eid Sale"></label><div class="g2"><label>Type<select name="kind"><option value="percent">Percent %</option><option value="flat">Flat ₹</option></select></label><label>Discount<input name="value" inputmode="decimal" required></label></div><div class="g2"><label>On<select name="scope"><option value="all">All items</option><option value="category">One category</option><option value="product">One item (ID)</option></select></label><label>Category slug / item ID<input name="scope_ref"></label></div><div class="g2"><label>Starts<input name="starts" type="date"></label><label>Ends<input name="ends" type="date"></label></div><label class="chk"><input type="checkbox" name="all_businesses"> Run this sale on all my businesses</label><p class="err" hidden></p><button class="btn sec">Start sale</button></form>
<h2 class="h">Customer poll</h2>${polls.polls.length ? polls.polls.map((x) => { let opts = []; try { opts = JSON.parse(x.options_json || '[]'); } catch (_) {} const votes = {}; (x.votes || []).forEach((v) => { votes[v.choice] = v.c; }); return `<div class="box"><b>${esc(x.question)}</b><div class="tiny mt6">${opts.map((o) => `${esc(o)}: ${votes[o] || 0} votes`).join(' · ')}</div>${x.active ? `<button class="btn sm ghost danger-t mt6" data-poldel="${x.id}">Close poll</button>` : ''}</div>`; }).join('') : '<p class="muted">No polls yet.</p>'}
<form id="polf" class="box stack"><b>New poll</b><label>Question<input name="question" maxlength="200" placeholder="Which new item should we bring?"></label><label>Options — one per line<textarea name="options" rows="3"></textarea></label><p class="err" hidden></p><button class="btn sec">Start poll</button></form>
<h2 class="h">Notice board</h2>${notices.notices.length ? `<div class="list">${notices.notices.map((n) => `<div class="row"><div class="t"><b>${esc(n.title)}</b><small>${esc(n.body || '')}</small></div>${n.active ? `<button class="btn sm ghost" data-ndel="${n.id}">Hide</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">No notices.</p>'}
<form id="ntf" class="box stack"><b>New notice</b><label>Title<input name="title" maxlength="100"></label><label>Message<textarea name="body" rows="2" maxlength="500"></textarea></label><button class="btn sec">Post notice</button></form>
<h2 class="h">Gift cards</h2>${gifts.cards.length ? `<div class="list">${gifts.cards.map((g) => `<div class="row"><div class="t"><b class="sel">${esc(g.code)}</b><small>Balance ${rs(g.balance)} of ${rs(g.amount)}${g.receiver_phone ? ' · for ' + esc(g.receiver_phone) : ''}</small></div></div>`).join('')}</div>` : '<p class="muted">No gift cards yet.</p>'}
<form id="gcf" class="box stack"><b>New gift card</b><div class="g2"><label>Amount ₹<input name="amount" inputmode="decimal" required></label><label>Receiver mobile<input name="receiver_phone" inputmode="numeric"></label></div><label>Message<input name="message" maxlength="200"></label><div class="g2"><label>Expiry<input name="expires" type="date"></label><label class="chk"><input type="checkbox" name="hide_sender"> Hide sender name</label></div><p class="err" hidden></p><button class="btn sec">Create gift card</button></form>
<h2 class="h">Customer wallets</h2>${wallets.wallets.length ? `<div class="list">${wallets.wallets.map((w) => `<div class="row"><div class="t"><b>${esc(w.name || w.phone)}</b><small>${esc(w.phone)}</small></div><div class="v"><b>${rs(w.balance)}</b></div></div>`).join('')}</div>` : '<p class="muted">No wallet balances yet.</p>'}
<form id="wtf" class="box stack"><b>Wallet top-up</b><div class="g2"><label>Customer mobile<input name="phone" inputmode="numeric" required></label><label>Amount ₹<input name="amount" inputmode="decimal" required></label></div><p class="err" hidden></p><button class="btn sec">Top up wallet</button></form>
<div class="box stack"><b>Lucky draw</b><p class="tiny muted m0">Picks a winner from customers who ordered in the last 30 days and gifts Bcoin.</p><form id="ldf" class="inrow"><input name="prize_coins" inputmode="numeric" value="100" aria-label="Prize coins"><button class="btn sec">Draw winner</button></form><div id="ldOut"></div></div>`, { back: true });
    $('#cbf').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const items = [[f.p1.value, f.q1.value], [f.p2.value, f.q2.value], [f.p3.value, f.q3.value]].filter(([id]) => id).map(([id, q]) => ({ product_id: Number(id), qty: Number(q) || 1 }));
      if (await submitForm(f, () => api('combos', { method: 'POST', body: { name: f.name.value, price: f.price.value, items } }))) { toast('Combo created ✓'); route(); } });
    app.querySelectorAll('[data-cbdel]').forEach((b) => b.addEventListener('click', async () => { try { await api('combos/' + b.dataset.cbdel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#evf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); b.all_businesses = e.target.all_businesses.checked; if (await submitForm(e.target, () => api('events', { method: 'POST', body: b }))) { toast('Sale started ✓'); route(); } });
    app.querySelectorAll('[data-evdel]').forEach((b) => b.addEventListener('click', async () => { try { await api('events/' + b.dataset.evdel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#polf').addEventListener('submit', async (e) => { e.preventDefault(); const b = { question: e.target.question.value, options: String(e.target.options.value || '').split('\n') }; if (await submitForm(e.target, () => api('polls', { method: 'POST', body: b }))) { toast('Poll started ✓'); route(); } });
    app.querySelectorAll('[data-poldel]').forEach((b) => b.addEventListener('click', async () => { try { await api('polls/' + b.dataset.poldel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#ntf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('notices', { method: 'POST', body: formBody(e.target) }); toast('Notice posted ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-ndel]').forEach((b) => b.addEventListener('click', async () => { try { await api('notices/' + b.dataset.ndel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#gcf').addEventListener('submit', async (e) => { e.preventDefault(); const b = formBody(e.target); b.hide_sender = e.target.hide_sender.checked; try { const x = await api('giftcards', { method: 'POST', body: b }); toast('Gift card code: ' + x.code); route(); } catch (x) { toast(x.message, true); } });
    $('#wtf').addEventListener('submit', async (e) => { e.preventDefault(); if (await submitForm(e.target, (b) => api('wallets/topup', { method: 'POST', body: b }))) { toast('Wallet topped up ✓'); route(); } });
    $('#ldf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('luckydraw', { method: 'POST', body: formBody(e.target) }); $('#ldOut').innerHTML = `<p class="note g">🎉 Winner: <b>${esc(x.winner.name || x.winner.phone)}</b> (${esc(x.winner.phone)}) — ${x.prize_coins} Bcoin gifted. ${x.entrants} customers took part.</p>`; } catch (x) { toast(x.message, true); } });
  }
  async function vCustomers() {
    frame('customers', 'Online customers', SK, { back: true });
    const [chats, rev, comp, reqs, lb, wb, bd, refs, alerts] = await Promise.all([api('chats'), api('reviews'), api('complaints'), api('requests'), api('customers/leaderboard').catch(() => ({ leaderboard: [] })), api('customers/winback').catch(() => ({ customers: [] })), api('customers/birthdays').catch(() => ({ customers: [] })), api('customers/referrals').catch(() => ({ referrals: [], codes: [] })), api('price-alerts').catch(() => ({ price_alerts: [], stock_alerts: [] }))]);
    frame('customers', 'Online customers', `<h2 class="h">Chats</h2>${chats.chats.length ? `<div class="list">${chats.chats.map((c) => `<div class="row"><div class="t"><b>${esc(c.name || c.phone || 'Customer')}</b><small>${esc(c.last_text || '')}</small></div><button class="btn sm sec" data-chat="${c.id}">Open</button></div>`).join('')}</div>` : '<p class="muted">No chats yet. Customers chat from your store page.</p>'}
<h2 class="h">Reviews</h2><div class="btns"><button type="button" class="btn sm sec" id="contestBtn">Pick review-contest winner</button></div>${rev.reviews.length ? rev.reviews.map((x) => `<div class="box" data-rev="${x.id}"><div class="hd"><b>${'★'.repeat(x.stars || 0)} ${esc(x.pname || '')}</b><small class="muted">${esc(x.name || x.phone || '')}</small></div><p class="tiny">${esc(x.text || '')}</p>${x.photo ? `<img class="revph" src="/img/${Number(x.photo)}" alt="" loading="lazy">` : ''}${x.reply ? `<p class="tiny muted">Your reply: ${esc(x.reply)}</p>` : ''}<form class="inrow rvf"><input name="reply" placeholder="Reply to this review" maxlength="300"><button class="btn sm sec">Reply</button><button type="button" class="btn sm ghost danger-t" data-rvdel="${x.id}">Delete</button></form></div>`).join('') : '<p class="muted">No reviews yet.</p>'}
<h2 class="h">Product questions</h2>${rev.qna.length ? rev.qna.map((q) => `<div class="box" data-qna="${q.id}"><b>${esc(q.pname || '')}</b><p class="tiny">${esc(q.question || '')}</p>${q.answer ? `<p class="tiny muted">Answer: ${esc(q.answer)}</p>` : ''}<form class="inrow qaf"><input name="answer" placeholder="Your answer" maxlength="500"><button class="btn sm sec">Answer</button></form></div>`).join('') : '<p class="muted">No questions yet.</p>'}
<h2 class="h">Complaints</h2>${comp.complaints.length ? comp.complaints.map((c) => `<div class="box" data-comp="${c.id}"><b>${esc(c.name || c.phone || 'Customer')}</b><p class="tiny">${esc(c.text || '')}</p><form class="stack cpf"><div class="g2"><label>Status<select name="status">${['open', 'working', 'done'].map((x) => `<option ${c.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Reply<input name="reply" value="${esc(c.reply || '')}" maxlength="300"></label></div><button class="btn sm sec">Save</button></form></div>`).join('') : '<p class="muted">No complaints. Good sign 👍</p>'}
<h2 class="h">Product requests</h2>${reqs.requests.length ? `<div class="list">${reqs.requests.map((x) => `<div class="row"><div class="t"><b>${esc(x.product_name || x.text || '')}</b><small>${esc(x.name || x.phone || '')} · ${fdt(x.created_at)}</small></div></div>`).join('')}</div>` : '<p class="muted">No requests yet.</p>'}
<h2 class="h">Top customers this month</h2>${lb.leaderboard.length ? `<div class="list">${lb.leaderboard.map((x) => `<div class="row"><div class="t"><b>#${x.rank} ${esc(x.name || x.phone || '')}</b><small>${x.bills} bills</small></div><div class="v"><b>${rs(x.spent)}</b></div></div>`).join('')}</div>` : '<p class="muted">No sales yet this month.</p>'}
<h2 class="h">Win back quiet customers</h2>${wb.customers.length ? `<div class="list">${wb.customers.map((x) => `<div class="row"><div class="t"><b>${esc(x.name || x.phone)}</b><small>Spent ${rs(x.total_spent || 0)}${x.last_order_at ? ' · last order ' + fd(x.last_order_at) : ''}</small></div><a class="btn sm green" target="_blank" rel="noopener" href="${esc(x.wa_link)}">${ic('wa')} Message</a></div>`).join('')}</div>` : '<p class="muted">No quiet customers.</p>'}
<h2 class="h">Birthdays & anniversaries</h2>${bd.customers.length ? `<div class="list">${bd.customers.map((x) => `<div class="row"><div class="t"><b>${esc(x.name || x.phone)}</b><small>${x.birthday ? 'Birthday ' + esc(x.birthday) : ''}${x.anniversary ? ' · Anniversary ' + esc(x.anniversary) : ''}</small></div>${x.phone ? `<a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/91${esc(x.phone)}?text=${encodeURIComponent('Happy wishes from ' + ME.shop.name + '! We have a special offer for you 🎉')}">${ic('wa')} Wish</a>` : ''}</div>`).join('')}</div>` : '<p class="muted">No birthdays saved. Add them in Parties → Edit party details.</p>'}
<h2 class="h">Refer & earn</h2>${refs.codes.length ? `<div class="list">${refs.codes.slice(0, 15).map((x) => `<div class="row"><div class="t"><b>${esc(x.name || x.phone)}</b><small>Code: <span class="sel">${esc(x.referral_code || '')}</span></small></div></div>`).join('')}</div>` : '<p class="muted">Referral codes appear for customers with a mobile number.</p>'}${refs.referrals.length ? `<p class="tiny muted">${refs.referrals.length} referrals recorded.</p>` : ''}
<h2 class="h">Price & stock alerts</h2>${alerts.price_alerts.length || alerts.stock_alerts.length ? `<div class="list">${alerts.price_alerts.map((x) => `<div class="row"><div class="t"><b>${esc(x.product_name || '')}</b><small>Price alert at ${rs(x.target_price || x.price || 0)} · now ${rs(x.sell_price || 0)}</small></div></div>`).join('')}${alerts.stock_alerts.map((x) => `<div class="row"><div class="t"><b>${esc(x.product_name || '')}</b><small>Back-in-stock alert · stock ${x.stock}</small></div></div>`).join('')}</div>` : '<p class="muted">No alerts set by customers.</p>'}`, { back: true });
    app.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', async () => { try { const x = await api('chats/' + b.dataset.chat); const { el, close } = modalForm('Chat', `<div class="chatlog">${x.messages.map((m2) => `<p class="msg ${m2.sender}"><b>${m2.sender === 'owner' ? 'You' : 'Customer'}:</b> ${esc(m2.text)}<br><small class="muted">${fdt(m2.at)}</small></p>`).join('') || '<p class="muted">No messages.</p>'}</div><form id="chf" class="inrow mt8"><input name="text" placeholder="Write a reply" maxlength="500" required><button class="btn">Send</button></form>`);
      el.querySelector('#chf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api(`chats/${b.dataset.chat}/reply`, { method: 'POST', body: formBody(e.target) }); close(); toast('Reply sent ✓'); route(); } catch (x2) { toast(x2.message, true); } }); } catch (x) { toast(x.message, true); } }));
    $('#contestBtn').addEventListener('click', async () => { try { const x = await api('reviews/contest-winner', { method: 'POST', body: {} }); toast(`Winner: ${x.winner.name || x.winner.phone} — ${x.prize} Bcoin gifted 🎉`); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-rev]').forEach((box) => { box.querySelector('.rvf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api(`reviews/${box.dataset.rev}/reply`, { method: 'POST', body: formBody(e.target) }); toast('Reply saved ✓'); route(); } catch (x) { toast(x.message, true); } }); });
    app.querySelectorAll('[data-rvdel]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Delete this review?', 'Delete', true))) return; try { await api('reviews/' + b.dataset.rvdel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-qna]').forEach((box) => { box.querySelector('.qaf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api(`qna/${box.dataset.qna}/answer`, { method: 'POST', body: formBody(e.target) }); toast('Answer saved ✓'); route(); } catch (x) { toast(x.message, true); } }); });
    app.querySelectorAll('[data-comp]').forEach((box) => { box.querySelector('.cpf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('complaints/' + box.dataset.comp, { method: 'PUT', body: formBody(e.target) }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } }); });
  }
  async function vEmi() {
    frame('emi', 'EMI / kisti', SK, { back: true });
    const r = await api('emi');
    frame('emi', 'EMI / kisti', `<p class="muted">EMI plans are created from a bill (choose EMI when billing). Record each instalment here.</p>${r.plans.length ? r.plans.map((e) => { const rem = Math.max(0, e.total - e.paid); const per = e.months ? Math.round(e.total / e.months) : rem; return `<div class="box" data-emi="${e.id}"><div class="hd"><b>${esc(e.party_name || e.party_phone || 'Customer')}</b><span class="pill ${e.status === 'done' ? 'g' : 'w'}">${esc(e.status)}</span></div><div class="bdl"><span>Total</span><span>${rs(e.total)} · ${e.months} months</span></div><div class="bdl"><span>Paid</span><span>${rs(e.paid)}</span></div><div class="bdl"><span><b>Remaining</b></span><span><b>${rs(rem)}</b></span></div><div class="tiny muted">Next due: ${e.next_due_at ? fd(e.next_due_at) : '—'}</div>${e.status !== 'done' ? `<form class="inrow mt8 emf"><input name="amount" inputmode="decimal" value="${per}" aria-label="Instalment amount"><button class="btn sm">Record instalment</button></form>` : ''}</div>`; }).join('') : emptyBox(ic('cal'), 'No EMI plans yet. Make a bill and choose EMI payment.')}`, { back: true });
    app.querySelectorAll('[data-emi]').forEach((box) => { const f = box.querySelector('.emf'); if (f) f.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api(`emi/${box.dataset.emi}/pay`, { method: 'POST', body: formBody(f) }); toast(x.done ? 'EMI finished 🎉' : `Instalment saved ✓ Remaining ${rs(x.remaining)}`); route(); } catch (x) { toast(x.message, true); } }); });
  }
  async function vMarket() {
    frame('market', 'Market & services', SK, { back: true });
    const [mk, sv, rn, sb] = await Promise.all([api('market'), api('services'), api('rentals'), api('subscriptions')]);
    frame('market', 'Market & services', `<h2 class="h">Shop-to-shop market</h2><p class="tiny muted">Sell extra stock to other Dokanly shops, or find stock near you.</p>
<form id="mkf" class="box stack"><b>Post stock for sale</b><div class="g3"><label>Item name<input name="product_name" maxlength="100" required></label><label>Price ₹<input name="price" inputmode="decimal" required></label><label>Qty<input name="qty" inputmode="numeric"></label></div><label>Note<input name="note" maxlength="200"></label><button class="btn sec">Post to market</button></form>
<h3 class="h">My posts</h3>${mk.mine.length ? `<div class="list">${mk.mine.map((x) => `<div class="row"><div class="t"><b>${esc(x.product_name)}</b><small>${rs(x.price)} · qty ${x.qty} · ${x.active ? 'live' : 'off'}</small></div>${x.active ? `<button class="btn sm ghost" data-mkdel="${x.id}">Remove</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">No posts yet.</p>'}
<h3 class="h">From other shops</h3>${mk.posts.filter((x) => x.shop_id !== ME.shop.id).length ? `<div class="list">${mk.posts.filter((x) => x.shop_id !== ME.shop.id).map((x) => `<div class="row"><div class="t"><b>${esc(x.product_name)}</b><small>${esc(x.shop_name)} · ${rs(x.price)} · qty ${x.qty}${x.note ? ' · ' + esc(x.note) : ''}</small></div><a class="btn sm sec" href="/s/${esc(x.slug)}" target="_blank" rel="noopener">Visit shop</a></div>`).join('')}</div>` : '<p class="muted">No posts from other shops yet.</p>'}
<h2 class="h">Service bookings</h2>${sv.bookings.length ? sv.bookings.map((x) => `<div class="box" data-svc="${x.id}"><b>${esc(x.service)}</b><p class="tiny">${esc(x.name || '')} ${esc(x.phone || '')} · ${esc(x.date || '')} ${esc(x.time_slot || '')} · ${esc(x.status)}</p><div class="btns"><button class="btn sm sec" data-svcst="done">Done</button><button class="btn sm ghost" data-svcst="cancelled">Cancel</button></div></div>`).join('') : '<p class="muted">No bookings yet. Customers book from your store page.</p>'}
<form id="svf" class="box stack"><b>Add a booking</b><div class="g2"><label>Service<input name="service" maxlength="80" placeholder="Repair / fitting"></label><label>Customer name<input name="name" maxlength="60"></label></div><div class="g3"><label>Mobile<input name="phone" inputmode="numeric"></label><label>Date<input name="date" type="date"></label><label>Time<input name="time_slot" maxlength="30" placeholder="4 pm"></label></div><label>Note<input name="note" maxlength="200"></label><button class="btn sec">Save booking</button></form>
<h2 class="h">Rentals</h2>${rn.rentals.length ? `<div class="list">${rn.rentals.map((x) => `<div class="row"><div class="t"><b>${esc(x.pname || 'Item')}</b><small>${esc(x.name || x.phone || '')} · due ${x.due_at ? fd(x.due_at) : '—'} · ${esc(x.status)}</small></div>${x.status !== 'returned' ? `<button class="btn sm sec" data-rnret="${x.id}">Returned</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">No rentals. Mark an item as rental in Items, then rent it from the store.</p>'}
<h2 class="h">Subscriptions (regular orders)</h2>${sb.subscriptions.length ? `<div class="list">${sb.subscriptions.map((x) => `<div class="row"><div class="t"><b>${esc(x.name || x.phone || 'Customer')}</b><small>Every ${x.every_days} days · next ${x.next_at ? fd(x.next_at) : '—'} · ${x.active ? 'active' : 'stopped'}</small></div>${x.active ? `<div class="btns"><button class="btn sm sec" data-sbord="${x.id}">Order now</button><button class="btn sm ghost" data-sbstop="${x.id}">Stop</button></div>` : ''}</div>`).join('')}</div>` : '<p class="muted">No subscriptions yet. Customers subscribe from product pages.</p>'}`, { back: true });
    $('#mkf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('market', { method: 'POST', body: formBody(e.target) }); toast('Posted ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-mkdel]').forEach((b) => b.addEventListener('click', async () => { try { await api('market/' + b.dataset.mkdel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#svf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('services', { method: 'POST', body: formBody(e.target) }); toast('Booking saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-svc]').forEach((box) => box.querySelectorAll('[data-svcst]').forEach((b) => b.addEventListener('click', async () => { try { await api('services/' + box.dataset.svc, { method: 'PUT', body: { status: b.dataset.svcst } }); route(); } catch (x) { toast(x.message, true); } })));
    app.querySelectorAll('[data-rnret]').forEach((b) => b.addEventListener('click', async () => { try { await api(`rentals/${b.dataset.rnret}/return`, { method: 'POST', body: {} }); toast('Rental returned ✓'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-sbord]').forEach((b) => b.addEventListener('click', async () => { try { await api(`subscriptions/${b.dataset.sbord}/order`, { method: 'POST', body: {} }); toast('Subscription order placed ✓'); route(); } catch (x) { toast(x.message, true); } }));
    app.querySelectorAll('[data-sbstop]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Stop this subscription?', 'Stop', true))) return; try { await api('subscriptions/' + b.dataset.sbstop, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
  }
  async function vAitools() {
    frame('aitools', 'AI & smart tools', SK, { back: true });
    const [list, tests] = await Promise.all([items(true), api('items/price-tests').catch(() => ({ tests: [] }))]);
    frame('aitools', 'AI & smart tools', `<p class="muted">AI runs on the free tier. If the free limit ends, ready-made text is used — your work never stops.</p>
<form id="aidf" class="box stack"><b>AI product description</b><label>Product<select name="product_id">${itemOpts(list)}</select></label><div id="aidOut"></div><button class="btn sec">Write description</button></form>
<form id="aitf" class="box stack"><b>AI search tags</b><label>Product name<input name="name" maxlength="100" required></label><div id="aitOut"></div><button class="btn sec">Make tags</button></form>
<form id="airf" class="box stack"><b>AI customer reply</b><label>Customer question<textarea name="question" rows="2" maxlength="300" required></textarea></label><label>Product (optional)<select name="product_id"><option value="">—</option>${itemOpts(list)}</select></label><div id="airOut"></div><button class="btn sec">Write reply</button></form>
<form id="aibf" class="box stack"><b>AI banner text</b><label>Your offer<input name="offer" maxlength="120" placeholder="50% off on earbuds"></label><div id="aibOut"></div><button class="btn sec">Make banner text</button></form>
<form id="aisf" class="box stack"><b>Social post draft</b><label>Product<select name="product_id">${itemOpts(list)}</select></label><div id="aisOut"></div><button class="btn sec">Make post</button></form>
<form id="ilf" class="box stack"><b>Import product from a link</b><label>Product page link<input name="url" placeholder="https://…" required></label><div id="ilOut"></div><button class="btn sec">Read link</button></form>
<form id="bpf" class="box stack"><b>Bulk price change</b><div class="g3"><label>Change %<input name="pct" inputmode="decimal" required placeholder="10 or -5"></label><label>Round to<select name="round"><option value="">No rounding</option><option value="9">…9</option><option value="5">Nearest 5</option><option value="0">Nearest 10</option></select></label><label>Category<select name="category"><option value="">All items</option>${ME.cats.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</select></label></div><p class="err" hidden></p><button class="btn sec">Change prices</button></form>
<div class="box stack"><b>Dead-stock sale</b><p class="tiny muted m0">Discounts items not sold for 60+ days and makes sale posts.</p><button type="button" class="btn sec" id="dsBtn">Start dead-stock sale</button><div id="dsOut"></div></div>
<form id="ptf" class="box stack"><b>Price test</b><label>Product<select name="product_id">${itemOpts(list)}</select></label><div class="g2"><label>Price A ₹<input name="price_a" inputmode="decimal"></label><label>Price B ₹<input name="price_b" inputmode="decimal"></label></div><button class="btn sec">Start test</button>${tests.tests.length ? `<div class="list mt8">${tests.tests.map((t) => `<div class="row"><div class="t"><b>${esc(t.pname)}</b><small>A ${rs(t.price_a)} · B ${rs(t.price_b)} · ${t.active ? 'running' : 'stopped'}</small></div>${t.active ? `<button class="btn sm ghost" data-ptstop="${t.id}">Stop</button>` : ''}</div>`).join('')}</div>` : ''}</form>`, { back: true });
    const out = (id, html) => { $(id).innerHTML = html; };
    $('#aidf').addEventListener('submit', async (e) => { e.preventDefault(); out('#aidOut', '<p class="muted">Writing…</p>'); try { const x = await api('ai/description', { method: 'POST', body: formBody(e.target) }); out('#aidOut', `<div class="note">${esc(x.description)}</div><div class="btns"><button type="button" class="btn sm sec" id="aidSave">Save to product</button></div>`); $('#aidSave').addEventListener('click', async () => { const id = e.target.product_id.value; try { const cur = await api('items/' + id); await api('items/' + id, { method: 'PUT', body: { ...cur.item, description: x.description } }); toast('Description saved ✓'); ITEMS = null; } catch (x2) { toast(x2.message, true); } }); } catch (x) { out('#aidOut', `<p class="err">${esc(x.message)}</p>`); } });
    $('#aitf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('ai/tags', { method: 'POST', body: formBody(e.target) }); out('#aitOut', `<p class="note">${esc(x.tags)}</p>`); } catch (x) { toast(x.message, true); } });
    $('#airf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('ai/reply', { method: 'POST', body: formBody(e.target) }); out('#airOut', `<p class="note">${esc(x.reply)}</p>`); } catch (x) { toast(x.message, true); } });
    $('#aibf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('ai/banner', { method: 'POST', body: formBody(e.target) }); out('#aibOut', `<p class="note"><b>${esc(x.title)}</b> — ${esc(x.text)}</p><p class="tiny muted">Use it in Store design → Offer strip.</p>`); } catch (x) { toast(x.message, true); } });
    $('#aisf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('ai/social-post', { method: 'POST', body: formBody(e.target) }); out('#aisOut', `<pre class="pre">${esc(x.text)}</pre><div class="btns"><a class="btn sm green" target="_blank" rel="noopener" href="${esc(x.share.whatsapp)}">WhatsApp</a><a class="btn sm sec" target="_blank" rel="noopener" href="${esc(x.share.telegram)}">Telegram</a><a class="btn sm sec" target="_blank" rel="noopener" href="${esc(x.share.facebook)}">Facebook</a></div>`); } catch (x) { toast(x.message, true); } });
    $('#ilf').addEventListener('submit', async (e) => { e.preventDefault(); out('#ilOut', '<p class="muted">Reading…</p>'); try { const x = await api('items/import-link', { method: 'POST', body: formBody(e.target) }); out('#ilOut', `<p class="note"><b>${esc(x.name || 'No title found')}</b>${x.price ? ' · ' + rs(x.price) : ''}</p><a class="btn sm sec" href="#item/new">Add this product</a>`); } catch (x) { out('#ilOut', `<p class="err">${esc(x.message)}</p>`); } });
    $('#bpf').addEventListener('submit', async (e) => { e.preventDefault(); if (!(await ask('Change prices for these items?', 'Change prices'))) return; try { const x = await api('items/bulk-price', { method: 'POST', body: formBody(e.target) }); toast(`Prices changed on ${x.changed} items ✓`); ITEMS = null; } catch (x) { toast(x.message, true); } });
    $('#dsBtn').addEventListener('click', async () => { if (!(await ask('Discount dead-stock items now?', 'Start sale'))) return; try { const x = await api('items/deadstock-sale', { method: 'POST', body: {} }); out('#dsOut', `<p class="note g">${x.discounted} items discounted.</p>${(x.posts || []).map((p) => `<p class="tiny">${esc(p.name)}: <s>${rs(p.was)}</s> → ${rs(p.now)} (${p.off}% off)</p>`).join('')}`); ITEMS = null; } catch (x) { toast(x.message, true); } });
    $('#ptf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('items/price-test', { method: 'POST', body: formBody(e.target) }); toast('Price test started ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-ptstop]').forEach((b) => b.addEventListener('click', async () => { try { await api(`items/price-test/${b.dataset.ptstop}/stop`, { method: 'POST', body: {} }); route(); } catch (x) { toast(x.message, true); } }));
  }
  async function vBackup() {
    frame('backup', 'Backup & Drive', SK, { back: true });
    const st = await api('backup/drive-status').catch(() => ({ connected: false, log: [], google_ready: false }));
    frame('backup', 'Backup & Drive', `<div class="box stack"><b>Google Drive backup</b><p class="tiny muted m0">${st.connected ? `Connected: ${esc(st.email || '')} · since ${st.connected_at ? fd(st.connected_at) : ''}` : st.google_ready ? 'Not connected yet. Connect your Google Drive for daily automatic backups.' : 'Google connection is not set up by the platform owner yet. You can still download backups below.'}</p>
<div class="btns">${st.google_ready && !st.connected ? '<button type="button" class="btn sec" id="drConn">Connect Google Drive</button>' : ''}${st.connected ? '<button type="button" class="btn sec" id="drNow">Backup now</button><button type="button" class="btn sec" id="drComb">Backup all businesses</button>' : ''}</div>
${st.log && st.log.length ? `<div class="tiny muted">${st.log.map((x) => `${fdt(x.at)} · ${esc(x.kind || '')} · ${esc(x.status || '')}`).join('<br>')}</div>` : ''}</div>
<div class="box stack"><b>Download backups</b><div class="btns"><button type="button" class="btn sec" id="bkJ">This business (JSON)</button><button type="button" class="btn sec" id="bkX">Excel copy</button><button type="button" class="btn sec" id="bkC">All businesses (combined)</button></div><p class="tiny muted m0">Keep the file safe. Secrets like Razorpay keys are never included in backups.</p></div>
<div class="box stack"><b>Restore</b><p class="tiny muted m0">Restore replaces this business's data with the backup file. Take a fresh backup first.</p><label>Backup file<input type="file" id="rsf" accept=".json,application/json"></label><button type="button" class="btn danger" id="rsGo">Restore this business</button><p class="err" hidden id="rsErr"></p></div>
<a class="btn ghost full" href="#businesses">Restore one business from a combined file</a>`, { back: true });
    const dc = $('#drConn'); if (dc) dc.addEventListener('click', async () => { try { const x = await api('backup/drive-connect'); location.href = x.url; } catch (x) { toast(x.message, true); } });
    const dn = $('#drNow'); if (dn) dn.addEventListener('click', async () => { try { await api('backup/drive-now', { method: 'POST', body: {} }); toast('Backup saved to Drive ✓'); route(); } catch (x) { toast(x.message, true); } });
    const db2 = $('#drComb'); if (db2) db2.addEventListener('click', async () => { try { const x = await api('backup/drive-combined', { method: 'POST', body: {} }); toast(`Combined backup saved ✓ (${x.businesses} businesses)`); route(); } catch (x) { toast(x.message, true); } });
    $('#bkJ').addEventListener('click', () => downloadBackup('json').catch((x) => toast(x.message, true)));
    $('#bkX').addEventListener('click', () => downloadBackup('xlsx').catch((x) => toast(x.message, true)));
    $('#bkC').addEventListener('click', async () => { try { const x = await api('backup/combined-download'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(x)], { type: 'application/json' })); a.download = 'dokanly-all-businesses-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } catch (x) { toast(x.message, true); } });
    $('#rsGo').addEventListener('click', async () => { const f = $('#rsf').files[0]; const er = $('#rsErr'); er.hidden = true; if (!f) { er.textContent = 'Choose the backup file first'; er.hidden = false; return; }
      try { const data = JSON.parse(await f.text()); let backup = data; if (data.kind === 'combined' && Array.isArray(data.businesses)) { const hit = data.businesses.find((x) => x.shop && x.shop.id === ME.shop.id); if (!hit) throw new Error('This combined file has no backup for this business'); backup = hit.backup; }
        if (!(await ask('Restore now? This business\'s current data will be replaced.', 'Restore', true))) return;
        const r = await api('backup/restore', { method: 'POST', body: { backup } }); toast('Restored ✓ ' + JSON.stringify(r.restored || r.counts || {})); clearSaved(); ME = await api('me'); route(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  }
  async function vNotifications() {
    frame('notifications', 'Notifications', SK, { back: true });
    const [r, ps] = await Promise.all([api('notifications'), api('push').catch(() => ({ subscribers: 0, broadcasts_left: 3 }))]);
    const pushCard = `<section class="box"><h2 class="h">${ic('bell')} Phone notifications</h2>
<p class="tiny muted">Turn this on to get new-order and payment alerts on this device, even when Dokanly is closed. Free.</p>
<button type="button" class="btn sec full" id="pushEnable">Enable notifications on this device</button><p class="tiny" id="pushStatus" role="status"></p>
<h2 class="h mt10">Send a message to customers</h2>
<p class="tiny muted"><b id="pushSubs">${ps.subscribers || 0}</b> customer phone(s) will get it. You can send <b id="pushLeft">${ps.broadcasts_left}</b> more today (max 3 a day). It also appears in their account notifications.</p>
<form id="pushBroadcast" class="stack"><label>Title<input name="title" maxlength="80" required placeholder="e.g. Diwali offer is live"></label><label>Message<textarea name="body" maxlength="200" rows="2" placeholder="e.g. Flat 20% off on all covers, today only"></textarea></label><label>Open this page (optional)<input name="url" maxlength="300" placeholder="/s/${esc(ME.shop.slug)}"></label><button class="btn full">Send to customers</button><p class="tiny" data-msg></p></form></section>`;
    frame('notifications', 'Notifications', `${pushCard}${r.unread ? `<button type="button" class="btn sec full mt10" id="nRead">Mark all read (${r.unread})</button>` : ''}${r.notifications.length ? `<div class="list mt10">${r.notifications.map((n) => `<div class="row"><div class="t"><b>${n.read_at ? '' : '🔵 '}${esc(n.title)}</b><small>${esc(n.body || '')}</small></div><small class="muted">${fdt(n.created_at)}</small></div>`).join('')}</div>` : emptyBox(ic('bell'), 'No notifications yet. New orders and payments will appear here.')}`, { back: true });
    const nb = $('#nRead'); if (nb) nb.addEventListener('click', async () => { try { await api('notifications/read', { method: 'POST', body: {} }); badges.notif = 0; route(); } catch (x) { toast(x.message, true); } });
    // push.js loads on demand (same-origin script, CSP-safe); it owns the subscribe flow
    const loadPush = () => new Promise((res, rej) => { if (window.dkPush) return res(window.dkPush); const s = document.createElement('script'); s.src = '/push.js'; s.onload = () => res(window.dkPush); s.onerror = rej; document.head.appendChild(s); });
    const pe = $('#pushEnable'); const pstat = $('#pushStatus');
    if (pe) {
      loadPush().then((dk) => dk.state()).then((s) => {
        if (!s.supported) { pstat.textContent = 'This browser cannot show push notifications. On iPhone, add Dokanly to your Home Screen first.'; pe.disabled = true; return; }
        pe.textContent = s.subscribed ? 'Turn off notifications on this device' : 'Enable notifications on this device';
        pe.setAttribute('data-on', s.subscribed ? '1' : '');
        if (s.subscribed) pstat.textContent = 'Notifications are ON on this device ✓';
        else if (s.permission === 'denied') pstat.textContent = 'Notifications are blocked in browser settings. Allow them there, then tap the button.';
      }).catch(() => {});
      pe.addEventListener('click', async () => {
        pe.disabled = true;
        try {
          const dk = await loadPush();
          const out = pe.getAttribute('data-on') ? await dk.disable({ audience: 'owner', statusEl: pstat }) : await dk.enable({ audience: 'owner', statusEl: pstat });
          const s = await dk.state(); pe.textContent = s.subscribed ? 'Turn off notifications on this device' : 'Enable notifications on this device'; pe.setAttribute('data-on', s.subscribed ? '1' : '');
          if (out.ok && s.subscribed) toast('Notifications are on ✓');
        } catch (x) { toast(x.message || 'Could not change notifications', true); }
        pe.disabled = false;
      });
    }
    const bf = $('#pushBroadcast');
    if (bf) bf.addEventListener('submit', async (e) => {
      e.preventDefault(); const msg = bf.querySelector('[data-msg]'); const btn = bf.querySelector('button'); btn.disabled = true; msg.textContent = 'Sending…';
      try {
        const fd = new FormData(bf);
        const out = await api('push/broadcast', { method: 'POST', body: { title: fd.get('title'), body: fd.get('body'), url: fd.get('url') } });
        msg.textContent = `Sent ✓ ${out.sent} of ${out.subscribers} phone(s) got it.`; toast('Message sent ✓');
        const fresh = await api('push').catch(() => null); if (fresh) { $('#pushSubs').textContent = fresh.subscribers; $('#pushLeft').textContent = fresh.broadcasts_left; }
        bf.reset();
      } catch (x) { msg.textContent = x.message; toast(x.message, true); }
      btn.disabled = false;
    });
  }

  // ---------------------------------------------------------------- Khata (Customers + Suppliers + Due & Ageing, one place)
  async function vKhata(tab) {
    tab = tab === 'supplier' ? 'supplier' : tab === 'ageing' ? 'ageing' : 'customer';
    frame('khata', 'Khata', SK);
    const tabs = `<div class="tabs k3"><a href="#khata" class="${tab === 'customer' ? 'on' : ''}">Customers</a><a href="#khata/supplier" class="${tab === 'supplier' ? 'on' : ''}">Suppliers</a><a href="#khata/ageing" class="${tab === 'ageing' ? 'on' : ''}">Due &amp; Ageing</a></div>`;
    if (tab === 'ageing') {
      const a = await api('khata/ageing');
      const bucketRow = (label, b) => `<div class="box stack"><b>${label} — ${rs(b.total)}</b><div class="agegrid">${['0-30', '31-60', '61-90', '90+'].map((k) => `<span><small>${k} days</small><b class="${k === '90+' && b[k] > 0 ? 'bad' : ''}">${rs(b[k])}</b></span>`).join('')}</div></div>`;
      frame('khata', 'Khata', `${tabs}${bucketRow('Customer Baki (to collect)', a.receivables)}${bucketRow('Supplier Due (to pay)', a.payables)}
<h2 class="h">Oldest dues first</h2>${a.parties.length ? `<div class="list">${a.parties.map((x) => `<a class="row" href="#party/${x.party_id}"><span class="ni">${ic(x.type === 'supplier' ? 'truck' : 'users')}</span><div class="t"><b>${esc(x.name || x.phone || '')}</b><small>${x.type === 'supplier' ? 'Supplier' : 'Customer'} · oldest ${x.oldest_days} days · 90+ : ${rs(x.buckets['90+'])}</small></div><div class="v"><b class="${x.type === 'customer' ? 'bad' : 'warn'}">${rs(x.balance)}</b></div></a>`).join('')}</div>` : '<p class="muted">No dues right now. Baki is clear.</p>'}`);
      return;
    }
    const type = tab;
    const [r, m] = await Promise.all([api('parties?type=' + type), api('money').catch(() => null)]);
    const tot = r.parties.reduce((a2, x) => a2 + Math.max(0, x.balance), 0);
    const stats = `<div class="dkkpi three"><a class="dkk" href="#khata"><small>Customer Baki</small><b>${rs(m ? m.dues.collect : 0)}</b><span>to collect</span></a><a class="dkk" href="#khata/supplier"><small>Supplier Due</small><b>${rs(m ? m.dues.pay : 0)}</b><span>to pay</span></a><a class="dkk" href="#money"><small>Collected today</small><b>${rs(m ? m.collected : 0)}</b><span>baki received</span></a></div>`;
    frame('khata', 'Khata', `${tabs}${stats}
${type === 'customer' ? '<a class="btn sec full" href="#dues">Dues list and WhatsApp reminders</a>' : '<a class="btn sec full" href="#suppliers">Supplier order (WhatsApp — your OK first)</a>'}
<details class="box"><summary><b>＋ Add ${type}</b></summary><form id="apf" class="stack mt10"><input name="name" placeholder="Name" required maxlength="80"><input name="phone" placeholder="Phone (optional)" inputmode="numeric" maxlength="14"><input name="opening" placeholder="Old due ₹ (optional)" inputmode="decimal"><button class="btn">Save</button></form></details>
${r.parties.length ? `<div class="list">${r.parties.map((x) => `<a class="row" href="#party/${x.id}"><span class="ni">${ic(type === 'customer' ? 'users' : 'truck')}</span><div class="t"><b>${esc(x.name || x.phone)}</b><small>${esc(x.phone || '')}${type === 'customer' && x.coins ? ` · ${x.coins} coins` : ''}</small></div><div class="v"><b class="${x.balance > 0 ? (type === 'customer' ? 'bad' : 'warn') : 'ok'}">${rs(x.balance)}</b><br><small class="muted">${x.balance > 0 ? (type === 'customer' ? 'to collect' : 'to pay') : 'settled'}</small></div></a>`).join('')}</div>`
      : emptyBox(ic(type === 'customer' ? 'users' : 'truck'), type === 'customer' ? 'No customers yet. They are added when you make a bill with a name or phone.' : 'No suppliers yet. Add one when you do Purchase / Stock in.')}`);
    $('#apf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('parties', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target).entries()), type } }); toast('Saved'); route(); } catch (x) { toast(x.message, true); } });
  }
  // ---------------------------------------------------------------- Users (website + normal, one profile per phone)
  async function vUsers() {
    frame('users', 'Users', SK);
    const r = await api('users');
    let filter = 'all'; let q = '';
    const draw = () => {
      const list = r.users.filter((u) => (filter === 'all' || (filter === 'website' ? u.website : u.normal)) && (!q || (u.name || '').toLowerCase().includes(q) || (u.phone || '').includes(q) || (u.email || '').toLowerCase().includes(q)));
      $('#ulist').innerHTML = list.length ? `<div class="list">${list.map((u) => `<div class="row urow"><span class="ni">${ic('users')}</span><div class="t"><b>${esc(u.name || u.phone || u.email || 'User')}</b><small>${esc(u.phone || u.email || '')} · <span class="pill ${u.type === 'both' ? 'g' : u.type === 'website' ? 'b' : ''}">${esc(u.badge)}</span></small><small>${u.website ? `${u.orders || 0} orders` : ''}${u.website && u.normal ? ' · ' : ''}${u.normal ? `Baki ${rs(u.baki || 0)}` : ''}${u.coins ? ` · ${u.coins} Bcoin` : ''}</small></div><div class="v">${u.party_id ? `<a class="btn sm sec" href="#party/${u.party_id}">Khata</a>` : `<button type="button" class="btn sm sec" data-khata="${u.customer_id}">Add to Khata</button>`}</div></div>`).join('')}</div>` : '<p class="muted">No users here yet.</p>';
      $('#ulist').querySelectorAll('[data-khata]').forEach((b) => b.addEventListener('click', async () => { const u = r.users.find((x) => x.customer_id === Number(b.dataset.khata)); try { await api('parties', { method: 'POST', body: { name: u.name || 'Customer', phone: u.phone || '', type: 'customer' } }); toast('Added to Khata ✓'); route(); } catch (x) { toast(x.message, true); } }));
    };
    frame('users', 'Users', `<div class="dkkpi three"><span class="dkk"><small>Total Users</small><b>${r.stats.total}</b><span>all</span></span><span class="dkk"><small>Website</small><b>${r.stats.website}</b><span>online store</span></span><span class="dkk"><small>Normal</small><b>${r.stats.normal}</b><span>khata customers</span></span></div>
<div class="tabs" id="uf"><button type="button" data-f="all" class="on">All Users</button><button type="button" data-f="website">Website</button><button type="button" data-f="normal">Normal</button></div>
<div class="sbar"><input id="uq" type="search" placeholder="Search name, phone or email…" autocomplete="off"></div>
<div class="g2"><details class="box"><summary><b>＋ Add Normal User</b></summary><form id="unf" class="stack mt10"><input name="name" placeholder="Name" required maxlength="80"><input name="phone" placeholder="Mobile number" inputmode="numeric" maxlength="14"><input name="opening" placeholder="Old baki ₹ (optional)" inputmode="decimal"><button class="btn">Save</button></form></details>
<details class="box"><summary><b>＋ Add Website User</b></summary><form id="uwf" class="stack mt10"><input name="name" placeholder="Name" maxlength="80"><input name="phone" placeholder="Mobile number" inputmode="numeric" maxlength="14"><input name="email" placeholder="Email (optional)" maxlength="120"><button class="btn">Save</button></form></details></div>
<p class="tiny muted">Same mobile number = one profile. A website customer with baki shows as “Both · Khata”.</p>
<div id="ulist"></div>
<div class="box stack"><b>Website customer tools</b><p class="tiny muted m0">Chats, reviews, questions, complaints and win-back messages live here.</p><a class="btn sec" href="#customers">Open customer tools</a></div>`);
    draw();
    $('#uf').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; [...$('#uf').children].forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    $('#uq').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
    $('#unf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('parties', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target).entries()), type: 'customer' } }); toast('Normal user saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    $('#uwf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('users/website', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) }); toast('Website user saved ✓'); route(); } catch (x) { toast(x.message, true); } });
  }
  // ---------------------------------------------------------------- Money (In / Out / Expense / Day Book, one place)
  async function vMoney() {
    frame('money', 'Money', SK);
    const m = await api('money?range=today');
    const cb = m.cash_bank || { cash: 0, upi: 0, total: 0 };
    const grp = (title, rows) => `<h2 class="h">${title}</h2><div class="list">${rows.map(([r, i, t, sub, amt]) => `<a class="row" href="#${r}"><span class="ni">${ic(i)}</span><div class="t"><b>${t}</b><small>${sub}</small></div>${amt != null ? `<div class="v"><b>${rs(amt)}</b></div>` : '<span class="muted">›</span>'}</a>`).join('')}</div>`;
    frame('money', 'Money', `<div class="dkkpi"><span class="dkk main"><small>Cash / Bank</small><b>${rs(cb.total)}</b><span>Cash ${rs(cb.cash)} · UPI ${rs(cb.upi)}</span></span><span class="dkk"><small>Payment In today</small><b>${rs(m.payment_in)}</b><span>${m.bill_count} bills · online ${rs(m.online_paid)}</span></span><span class="dkk"><small>Payment Out today</small><b>${rs(m.payment_out)}</b><span>supplier payments</span></span><span class="dkk"><small>Expense today</small><b>${rs(m.expense)}</b><span>net ${rs(m.net)}</span></span></div>
${grp('Payment In', [['bakicollect', 'rupee', 'Baki collection', 'Collect customer dues', m.collected], ['payments', 'rupee', 'UPI payments', 'Check UPI / UTR payments', null], ['khata', 'users', 'Customer Khata', 'Who owes how much', m.dues.collect]])}
${grp('Payment Out', [['khata/supplier', 'truck', 'Supplier payments', 'Pay supplier dues', m.dues.pay], ['purchase', 'truck', 'Purchase / Stock in', 'Buy stock', null]])}
${grp('Expense &amp; Day Close', [['expenses', 'rupee', 'Expense', 'Daily kharcha', m.expense], ['accounting/daybook', 'book', 'Day Book', 'Cash / UPI / Online split', null], ['expenses', 'check', 'Day Close', 'Close today’s cash', null]])}
<h2 class="h">Recent money entries</h2>${m.recent.length ? `<div class="list">${m.recent.map((x) => `<div class="row"><span class="ni">${ic('rupee')}</span><div class="t"><b>${esc(x.pname || '')}</b><small>${x.kind === 'paid' ? 'Paid to supplier' : 'Payment received'} · ${fdt(x.at)}</small></div><div class="v"><b class="${x.kind === 'paid' ? 'bad' : 'ok'}">${x.kind === 'paid' ? '−' : '+'}${rs(Math.abs(x.amount))}</b></div></div>`).join('')}</div>` : '<p class="muted">No payments yet today.</p>'}
<div class="dkdaily"><button type="button" class="btn sm sec" data-act="moneyshare">${ic('wa')} Daily summary</button><a class="btn sm sec" href="#accounting">Accounting ›</a></div>`);
    act.moneyshare = async () => { try { const r = await api('reports?range=today'); window.open('https://wa.me/?text=' + encodeURIComponent(r.text || ''), '_blank', 'noopener'); } catch (x) { toast(x.message, true); } };
  }
  // ---------------------------------------------------------------- Quotation
  async function vQuotations(a) {
    if (a === 'new') return vQuotationNew();
    if (a && /^\d+$/.test(a)) return vQuotationView(Number(a));
    frame('quotation', 'Quotation', SK, { back: true });
    const r = await api('quotations');
    frame('quotation', 'Quotation', `<a class="btn full" href="#quotation/new">${ic('plus')} New Quotation</a>
${r.quotations.length ? `<div class="list mt10">${r.quotations.map((q) => `<a class="row" href="#quotation/${q.id}"><span class="ni">${ic('sheet')}</span><div class="t"><b>Q-${q.no} · ${esc(q.customer_name || q.phone || 'Customer')}</b><small>${fdt(q.created_at)} · ${q.items_n} items · valid till ${fd(q.valid_till)}</small></div><div class="v"><b>${rs(q.total)}</b><br><span class="pill ${q.status === 'converted' ? 'g' : 'w'}">${q.status === 'converted' ? 'Converted' : 'Open'}</span></div></a>`).join('')}</div>` : emptyBox(ic('sheet'), 'No quotations yet. Make one for a customer who asks the price first.', '<a class="btn" href="#quotation/new">New Quotation</a>')}`, { back: true });
  }
  async function vQuotationNew() {
    frame('quotation', 'New Quotation', SK, { back: true });
    const list = await items(true);
    const lines = [];
    const draw = () => { $('#qlines').innerHTML = lines.length ? lines.map((l, i) => `<div class="bl"><div class="nm">${esc(l.name)}</div><button type="button" class="x" data-qdel="${i}" aria-label="Remove">×</button><div class="ctl"><input class="q" data-qf="qty" data-i="${i}" inputmode="numeric" value="${l.qty}" aria-label="Qty"> × ₹<input data-qf="price" data-i="${i}" inputmode="decimal" value="${l.price}" aria-label="Price"><span class="amt">${rs(l.qty * l.price)}</span></div></div>`).join('') : '<p class="muted m0">Add items below.</p>';
      const sub = lines.reduce((a2, l) => a2 + l.qty * l.price, 0); $('#qtot').textContent = rs(Math.max(0, sub - (Number($('#qdisc').value) || 0))); };
    frame('quotation', 'New Quotation', `<form id="qf" class="stack"><div class="box stack"><b>Customer</b><div class="g2"><label>Name<input name="customer_name" maxlength="80"></label><label>Mobile<input name="phone" inputmode="numeric" maxlength="14"></label></div><label>Valid for (days)<input name="valid_days" inputmode="numeric" value="7"></label></div>
<div class="box stack"><b>Items</b><div class="sbar"><input id="qq" type="search" placeholder="Search item…" autocomplete="off"></div><div id="qpick"></div><div id="qlines"></div>
<label>Discount ₹<input id="qdisc" inputmode="decimal" placeholder="0"></label><div class="tot"><span>Total</span><span id="qtot">₹0</span></div></div>
<label>Note<input name="note" maxlength="300" placeholder="Optional"></label><p id="err" class="err" hidden></p><button class="btn full">Save Quotation</button></form>`, { back: true });
    const pick = (q) => { const L = list.filter((x) => matchItem(x, q)).slice(0, 8); $('#qpick').innerHTML = q && L.length ? `<div class="list">${L.map((x) => `<button type="button" class="row" data-qadd="${x.id}"><div class="t"><b>${esc(x.name)}</b><small>${rs(x.sell_price)}</small></div><span class="pill b">Add</span></button>`).join('')}</div>` : ''; };
    $('#qq').addEventListener('input', (e) => pick(e.target.value.trim()));
    $('#qpick').addEventListener('click', (e) => { const b = e.target.closest('[data-qadd]'); if (!b) return; const x = list.find((i) => i.id === Number(b.dataset.qadd)); const l = lines.find((i) => i.product_id === x.id); if (l) l.qty++; else lines.push({ product_id: x.id, name: x.name, qty: 1, price: x.sell_price }); draw(); });
    $('#qlines').addEventListener('click', (e) => { const b = e.target.closest('[data-qdel]'); if (b) { lines.splice(Number(b.dataset.qdel), 1); draw(); } });
    $('#qlines').addEventListener('input', (e) => { const f = e.target.dataset.qf; if (!f) return; const l = lines[Number(e.target.dataset.i)]; l[f] = f === 'qty' ? Math.max(1, Math.round(Number(e.target.value) || 1)) : Math.max(0, Number(e.target.value) || 0); draw(); });
    $('#qdisc').addEventListener('input', draw); draw();
    $('#qf').addEventListener('submit', async (e) => { e.preventDefault(); if (!lines.length) return toast('Add at least one item', true);
      const b = formBody(e.target); const days = Math.max(1, Math.round(Number(b.valid_days) || 7));
      try { const r = await api('quotations', { method: 'POST', body: { customer_name: b.customer_name, phone: b.phone, note: b.note, discount: Number($('#qdisc').value) || 0, valid_till: Date.now() + days * 86400e3, items: lines } }); toast('Quotation Q-' + r.no + ' saved ✓'); location.hash = '#quotation/' + r.id; } catch (x) { toast(x.message, true); } });
  }
  async function vQuotationView(id) {
    frame('quotation', 'Quotation', SK, { back: true });
    const r = await api('quotations/' + id); const q = r.quotation;
    const txt = `${ME.shop.name} — Quotation Q-${q.no}\n${r.items.map((i) => `${i.name} × ${i.qty} = ${rs(i.qty * i.price)}`).join('\n')}\nTotal: ${rs(q.total)} (valid till ${fd(q.valid_till)})`;
    frame('quotation', 'Quotation Q-' + q.no, `<div class="box stack"><b>${esc(q.customer_name || 'Customer')}</b><small class="muted">${esc(q.phone || '')} · ${fdt(q.created_at)} · valid till ${fd(q.valid_till)} · ${q.status === 'converted' ? 'Converted to bill' : 'Open'}</small>
<div class="list">${r.items.map((i) => `<div class="row"><div class="t"><b>${esc(i.name)}</b><small>${i.qty} × ${rs(i.price)}</small></div><div class="v"><b>${rs(i.qty * i.price)}</b></div></div>`).join('')}</div>
<div class="bdl"><span>Subtotal</span><span>${rs(q.subtotal)}</span></div>${q.discount ? `<div class="bdl"><span>Discount</span><span>−${rs(q.discount)}</span></div>` : ''}<div class="tot"><span>Total</span><span>${rs(q.total)}</span></div>${q.note ? `<p class="note">${esc(q.note)}</p>` : ''}</div>
<div class="btns"><a class="btn green" target="_blank" rel="noopener" href="https://wa.me/${q.phone ? '91' + esc(q.phone) : ''}?text=${encodeURIComponent(txt)}">${ic('wa')} Send on WhatsApp</a><button type="button" class="btn sec" data-act="qprint">${ic('print')} Print</button></div>
${q.status !== 'converted' ? `<form id="qconv" class="box stack"><b>Convert to bill</b><div class="seg" id="qmode"><button type="button" data-m="cash" class="on">Cash</button><button type="button" data-m="upi">UPI</button><button type="button" data-m="due">Due (baki)</button></div><button class="btn full">Make Bill</button></form>` : `<a class="btn full" href="#billview/${q.converted_bill_id}">Open bill</a>`}`, { back: true });
    act.qprint = () => printHtml('Quotation Q-' + q.no, `<table><tr><th>Item</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr>${r.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${rs(i.price)}</td><td class="n">${rs(i.qty * i.price)}</td></tr>`).join('')}<tr><td colspan="3"><b>Total</b></td><td class="n"><b>${rs(q.total)}</b></td></tr></table><p>Valid till ${fd(q.valid_till)}</p>`);
    const f = $('#qconv'); if (f) { let mode = 'cash'; $('#qmode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; [...$('#qmode').children].forEach((x) => x.classList.toggle('on', x === b)); });
      f.addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('quotations/' + q.id + '/convert', { method: 'POST', body: { pay_mode: mode } }); toast('Bill made ✓'); location.hash = '#billview/' + x.bill_id; } catch (err) { toast(err.message, true); } }); }
  }
  // ---------------------------------------------------------------- Accounting
  const ACC_TABS = [['pl', 'P&L'], ['daybook', 'Day Book'], ['ledger', 'Ledger'], ['journal', 'Journal'], ['tb', 'Trial Balance'], ['bs', 'Balance Sheet'], ['ageing', 'Ageing'], ['ca', 'CA Export']];
  async function vAccounting(a) {
    let tab = ACC_TABS.some(([k]) => k === a) ? a : 'pl'; let range = 'month';
    frame('accounting', 'Accounting', SK, { back: true });
    const load = async () => {
      const r = await api('accounting?range=' + range);
      const kv = (label, v, cls) => `<div class="bdl"><span>${label}</span><span class="${cls || ''}">${rs(v)}</span></div>`;
      const pl = `<div class="box stack"><b>Profit &amp; Loss (${esc(r.range)})</b>${kv('Sales (counter)', r.pl.sales)}${kv('Online sales', r.pl.online_sales)}${kv('Cost of goods (approx.)', r.pl.cogs)}${kv('Gross profit', r.pl.gross_profit, 'ok')}${kv('Expenses', r.pl.expenses)}<div class="tot"><span>Net profit</span><span class="${r.pl.net_profit < 0 ? 'bad' : 'ok'}">${rs(r.pl.net_profit)}</span></div></div>
<div class="box stack"><b>Cash Flow</b>${kv('Money in', r.cashflow.money_in, 'ok')}${kv('Cash in', r.cashflow.cash_in)}${kv('UPI / Bank in', r.cashflow.upi_in)}${kv('Online in', r.cashflow.online_in)}${kv('Money out', r.cashflow.money_out, 'bad')}<div class="tot"><span>Net cash flow</span><span>${rs(r.cashflow.net)}</span></div></div>`;
      const daybook = r.daybook.length ? r.daybook.map((d) => `<div class="box stack"><b>${d.date.split('-').reverse().join('/')}</b><div class="agegrid"><span><small>Cash in</small><b>${rs(d.cash_in)}</b></span><span><small>UPI in</small><b>${rs(d.upi_in)}</b></span><span><small>Online</small><b>${rs(d.online_in)}</b></span><span><small>Due given</small><b>${rs(d.due_in)}</b></span><span><small>Out</small><b>${rs(d.out)}</b></span></div>${d.entries.slice(0, 20).map((e) => `<div class="bdl"><span>${esc(e.note || e.kind)} <small class="muted">${esc(e.debit)} ← ${esc(e.credit)}</small></span><span>${rs(e.amount)}</span></div>`).join('')}</div>`).join('') : '<p class="muted">No entries in this range.</p>';
      const tb = `<div class="box stack"><b>Trial Balance (till today)</b><div class="twrap"><table class="tt"><tr><th>Account</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr>${r.tb.rows.map((x) => `<tr><td>${esc(x.account)}</td><td class="n">${rs(x.debit)}</td><td class="n">${rs(x.credit)}</td><td class="n">${rs(x.balance)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="n"><b>${rs(r.tb.total_debit)}</b></td><td class="n"><b>${rs(r.tb.total_credit)}</b></td><td class="n"></td></tr></table></div><p class="tiny muted m0">${Math.abs(r.tb.total_debit - r.tb.total_credit) < 0.01 ? 'Balanced ✓' : 'Difference ' + rs(Math.abs(r.tb.total_debit - r.tb.total_credit))}</p></div>`;
      const bs = `<div class="box stack"><b>Balance Sheet (today)</b><h3 class="h3">Assets</h3>${kv('Cash / Bank (derived)', r.bs.assets.cash_bank)}${kv('Receivables (customer baki)', r.bs.assets.receivables)}${kv('Stock at buy price', r.bs.assets.stock)}<div class="tot"><span>Total assets</span><span>${rs(r.bs.total_assets)}</span></div><h3 class="h3">Liabilities</h3>${kv('Payables (supplier due)', r.bs.liabilities.payables)}${kv('GST payable (est.)', r.bs.liabilities.gst_payable)}${kv('Bcoin liability', r.bs.liabilities.bcoin)}${kv('Wallet balances', r.bs.liabilities.wallet)}${kv('Gift card balances', r.bs.liabilities.gift_cards)}<div class="tot"><span>Total liabilities</span><span>${rs(r.bs.total_liabilities)}</span></div><div class="tot"><span>Owner capital + retained profit (balancing)</span><span>${rs(r.bs.equity)}</span></div></div>`;
      const ageing = `<div class="box stack"><b>Receivables ageing — ${rs(r.ageing.receivables.total)}</b><div class="agegrid">${['0-30', '31-60', '61-90', '90+'].map((k) => `<span><small>${k} days</small><b>${rs(r.ageing.receivables[k])}</b></span>`).join('')}</div></div><div class="box stack"><b>Payables ageing — ${rs(r.ageing.payables.total)}</b><div class="agegrid">${['0-30', '31-60', '61-90', '90+'].map((k) => `<span><small>${k} days</small><b>${rs(r.ageing.payables[k])}</b></span>`).join('')}</div></div><a class="btn sec full" href="#khata/ageing">Open Khata ageing</a>`;
      const ledger = `<div class="box stack"><b>Ledger</b><label>Account<select id="accsel">${r.accounts.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><div id="accout"><p class="muted m0">Choose an account.</p></div></div>`;
      const journal = `<form id="jf" class="box stack"><b>New journal entry (adjustment)</b><div class="g2"><label>Debit account<input name="debit_account" required maxlength="60" placeholder="Expense: Rent"></label><label>Credit account<input name="credit_account" required maxlength="60" placeholder="Cash"></label></div><div class="g2"><label>Amount ₹<input name="amount" inputmode="decimal" required></label><label>Note<input name="note" maxlength="200"></label></div><button class="btn">Save entry</button></form><p class="tiny muted">Journal entries appear in Day Book, Ledger and Trial Balance.</p>`;
      const ca = `<div class="box stack"><b>CA Export (${esc(r.range)})</b><p class="tiny muted m0">P&amp;L, Trial Balance, Balance Sheet, GST summary, ageing and Day Book in one file for your CA.</p><div class="btns"><button type="button" class="btn" data-act="caxls">Excel download</button><button type="button" class="btn sec" data-act="cacsv">CSV download</button></div></div>`;
      const body = { pl, daybook, ledger, journal, tb, bs, ageing, ca }[tab];
      frame('accounting', 'Accounting', `<div class="tabs" id="atabs">${ACC_TABS.map(([k, t]) => `<button type="button" data-t="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
<div class="tabs" id="arange">${[['today', 'Today'], ['week', '7 days'], ['month', 'Month'], ['all', 'All']].map(([k, t]) => `<button type="button" data-r="${k}" class="${range === k ? 'on' : ''}">${t}</button>`).join('')}</div>
<p class="note">${esc(r.note)}</p>${body}`, { back: true });
      $('#atabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; load().catch((x) => toast(x.message, true)); } });
      $('#arange').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { range = b.dataset.r; load().catch((x) => toast(x.message, true)); } });
      const sel = $('#accsel'); if (sel) { const show = async () => { const x = await api('accounting/ledger?account=' + encodeURIComponent(sel.value)); $('#accout').innerHTML = x.rows.length ? `<div class="twrap"><table class="tt"><tr><th>Date</th><th>Note</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr>${x.rows.map((y) => `<tr><td>${fd(y.at)}</td><td>${esc(y.note || y.kind)}</td><td class="n">${y.debit ? rs(y.debit) : ''}</td><td class="n">${y.credit ? rs(y.credit) : ''}</td><td class="n">${rs(y.balance)}</td></tr>`).join('')}</table></div>` : '<p class="muted m0">No entries.</p>'; }; sel.addEventListener('change', () => show().catch((x) => toast(x.message, true))); show().catch(() => {}); }
      const jf = $('#jf'); if (jf) jf.addEventListener('submit', async (e) => { e.preventDefault(); try { await api('accounting/journal', { method: 'POST', body: formBody(e.target) }); toast('Journal entry saved ✓'); load(); } catch (x) { toast(x.message, true); } });
      const caRows = async () => { const x = await api('accounting/ca-export?range=' + range); const rows = [['Dokanly CA Export', x.range], [], ['Profit & Loss'], ['Sales', x.pl.sales], ['Online sales', x.pl.online_sales], ['COGS (approx)', x.pl.cogs], ['Gross profit', x.pl.gross_profit], ['Expenses', x.pl.expenses], ['Net profit', x.pl.net_profit], [], ['Trial Balance', 'Debit', 'Credit', 'Balance'], ...x.tb.rows.map((y) => [y.account, y.debit, y.credit, y.balance]), ['Total', x.tb.total_debit, x.tb.total_credit], [], ['Balance Sheet'], ['Cash/Bank', x.bs.assets.cash_bank], ['Receivables', x.bs.assets.receivables], ['Stock', x.bs.assets.stock], ['Total assets', x.bs.total_assets], ['Payables', x.bs.liabilities.payables], ['GST payable', x.bs.liabilities.gst_payable], ['Bcoin liability', x.bs.liabilities.bcoin], ['Wallet', x.bs.liabilities.wallet], ['Gift cards', x.bs.liabilities.gift_cards], ['Total liabilities', x.bs.total_liabilities], ['Equity (balancing)', x.bs.equity], [], ['GST'], ['Taxable', x.gst.gstr1.taxable], ['Output tax', x.gst.gstr1.tax], ['ITC estimate', x.gst.gstr3b.itc_estimate], ['Net payable', x.gst.gstr3b.net_payable], [], ['HSN', 'Qty', 'Taxable', 'Tax'], ...x.gst.hsn.map((y) => [y.hsn, y.qty, y.taxable, y.tax]), [], ['Ageing Receivables', x.ageing.receivables.total], ['Ageing Payables', x.ageing.payables.total], [], ['Day Book', 'Cash in', 'UPI in', 'Online', 'Due', 'Out'], ...x.daybook.map((y) => [y.date, y.cash_in, y.upi_in, y.online_in, y.due_in, y.out])]; return rows; };
      act.caxls = async () => { try { const rows = await caRows(); const X = await xlsx(); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'CA Export'); saveBook(X, wb, 'dokanly-ca-' + range + '.xlsx'); toast('Excel downloaded ✓'); } catch (x) { toast(x.message, true); } };
      act.cacsv = async () => { try { const rows = await caRows(); const csv = rows.map((r2v) => r2v.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const el = document.createElement('a'); el.href = url; el.download = 'dokanly-ca-' + range + '.csv'; document.body.appendChild(el); el.click(); setTimeout(() => { URL.revokeObjectURL(url); el.remove(); }, 4000); } catch (x) { toast(x.message, true); } };
    };
    await load();
  }
  // ---------------------------------------------------------------- GST Reports
  async function vGst(a) {
    let tab = ['gstr1', 'gstr3b', 'hsn', 'einvoice', 'eway'].includes(a) ? a : 'gstr1'; let range = 'month';
    frame('gst', 'GST Reports', SK, { back: true });
    const load = async () => {
      const r = await api('gst?range=' + range);
      const kv = (label, v) => `<div class="bdl"><span>${label}</span><span>${rs(v)}</span></div>`;
      const head = r.gst_on ? `<p class="note">GSTIN ${esc(r.gstin || '—')} · rate ${r.rate}% · prices ${r.inclusive ? 'include' : 'exclude'} GST · ${esc(r.range)}</p>` : '<p class="note">GST is off. Turn it on in Settings → GST Setup to make GST bills.</p>';
      const gstr1 = `<div class="box stack"><b>GSTR-1 summary</b><div class="bdl"><span>Invoices</span><span>${r.gstr1.invoices}</span></div>${kv('Taxable value', r.gstr1.taxable)}${kv('CGST', r.gstr1.cgst)}${kv('SGST', r.gstr1.sgst)}${kv('Total tax', r.gstr1.tax)}<h3 class="h3">B2B (buyer GSTIN)</h3><div class="bdl"><span>Invoices</span><span>${r.gstr1.b2b.n}</span></div>${kv('Taxable', r.gstr1.b2b.taxable)}${kv('Tax', r.gstr1.b2b.tax)}<h3 class="h3">B2C</h3><div class="bdl"><span>Invoices</span><span>${r.gstr1.b2c.n}</span></div>${kv('Taxable', r.gstr1.b2c.taxable)}${kv('Tax', r.gstr1.b2c.tax)}</div>`;
      const gstr3b = `<div class="box stack"><b>GSTR-3B summary</b>${kv('Taxable sales', r.gstr3b.taxable)}${kv('Output tax', r.gstr3b.output_tax)}${kv('Purchases (stock in)', r.gstr3b.purchases)}${kv('ITC estimate', r.gstr3b.itc_estimate)}<div class="tot"><span>Net payable (est.)</span><span>${rs(r.gstr3b.net_payable)}</span></div><p class="tiny muted m0">ITC is estimated from purchase values at your GST rate. Confirm with your CA before filing.</p></div>`;
      const hsn = `<div class="box stack"><b>HSN summary</b>${r.hsn.length ? `<div class="twrap"><table class="tt"><tr><th>HSN</th><th class="n">Qty</th><th class="n">Taxable</th><th class="n">CGST</th><th class="n">SGST</th><th class="n">Tax</th></tr>${r.hsn.map((x) => `<tr><td>${esc(x.hsn)}</td><td class="n">${x.qty}</td><td class="n">${rs(x.taxable)}</td><td class="n">${rs(x.cgst)}</td><td class="n">${rs(x.sgst)}</td><td class="n">${rs(x.tax)}</td></tr>`).join('')}</table></div>` : '<p class="muted m0">No GST bill items in this range. Add HSN codes in Items for a fuller report.</p>'}</div>`;
      const payload = (title, status, data) => `<div class="box stack"><b>${title}</b><p class="note">${esc(status)}</p>${data ? `<pre class="jsonpre">${esc(JSON.stringify(data, null, 2))}</pre><button type="button" class="btn sec" data-copy="${esc(JSON.stringify(data))}">Copy JSON</button>` : ''}</div>`;
      const body = { gstr1, gstr3b, hsn, einvoice: payload('E-Invoice', r.einvoice.status, r.einvoice.payload), eway: payload('E-Way Bill', r.eway.status, r.eway.payload) }[tab];
      frame('gst', 'GST Reports', `<div class="tabs" id="gtabs">${[['gstr1', 'GSTR-1'], ['gstr3b', 'GSTR-3B'], ['hsn', 'HSN'], ['einvoice', 'E-Invoice'], ['eway', 'E-Way']].map(([k, t]) => `<button type="button" data-t="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
<div class="tabs" id="grange">${[['today', 'Today'], ['week', '7 days'], ['month', 'Month'], ['all', 'All']].map(([k, t]) => `<button type="button" data-r="${k}" class="${range === k ? 'on' : ''}">${t}</button>`).join('')}</div>${head}${body}`, { back: true });
      $('#gtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; load().catch((x) => toast(x.message, true)); } });
      $('#grange').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { range = b.dataset.r; load().catch((x) => toast(x.message, true)); } });
      app.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => { if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(() => toast('JSON copied ✓')); }));
    };
    await load();
  }

  async function vTools() {
    const calcForms = `<form id="mgf" class="box stack"><b>Margin calculator</b><div class="g2"><label>Buy price ₹<input name="buy" inputmode="decimal" required></label><label>Sell price ₹<input name="sell" inputmode="decimal" required></label></div><div id="mgOut"></div><button class="btn sec">Calculate</button></form>
<form id="ucf" class="box stack"><b>Unit converter</b><div class="g3"><label>Quantity<input name="qty" inputmode="decimal" required></label><label>From<select name="from">${['piece', 'dozen', 'kg', 'g', 'litre', 'ml', 'metre', 'cm', 'box', 'packet'].map((u) => `<option>${u}</option>`).join('')}</select></label><label>To<select name="to">${['piece', 'dozen', 'kg', 'g', 'litre', 'ml', 'metre', 'cm', 'box', 'packet'].map((u) => `<option>${u}</option>`).join('')}</select></label></div><div id="ucOut"></div><button class="btn sec">Convert</button></form>
<form id="szf" class="box stack"><b>Size suggest</b><div class="g2"><label>Height (cm)<input name="height_cm" inputmode="decimal"></label><label>Weight (kg)<input name="weight_kg" inputmode="decimal"></label></div><div id="szOut"></div><button class="btn sec">Suggest size</button></form>
<form id="dcf2" class="box stack"><b>Duplicate item check</b><div class="g2"><label>Item name<input name="name"></label><label>Barcode<input name="barcode"></label></div><div id="dcOut"></div><button class="btn sec">Check</button></form>
<div class="box stack"><b>Fake-discount check</b><p class="tiny muted m0">Finds items where the MRP looks raised just to show a big discount.</p><button type="button" class="btn sec" id="fdBtn">Check my items</button><div id="fdOut"></div></div>`;
    const G = [
      ['Calculator Tools', [['#tool-margin', 'Margin Calculator', 'Profit % on buy/sell'], ['#tool-unit', 'Unit Converter', 'Dozen, kg, litre…'], ['#tool-size', 'Size Suggest', 'Height/weight to size'], ['emi', 'EMI / Kisti', 'Instalment plans']]],
      ['Daily Tools', [['history', 'Bills / History', 'All bills and payments'], ['returns', 'Returns & Exchange', 'Take items back'], ['expenses', 'Expenses & Day Close', 'Kharcha and cash close'], ['items', 'Items', 'Products and stock']]],
      ['Stock Tools', [['labels', 'Labels & Posters', 'Barcode labels'], ['stocktools', 'Stock Tools', 'Count, damage, expiry'], ['#tool-dup', 'Duplicate Item Check', 'Same item twice?'], ['#tool-fake', 'Fake Discount Check', 'MRP looks raised?'], ['deadstock', 'Dead Stock', 'Items not selling']]],
      ['Store Tools', [['orders', 'Online Orders', 'Handle store orders'], ['store', 'Store Settings', 'Store on/off, delivery'], ['store/design', 'Store Design', 'Theme and sections'], ['store', 'QR Poster', 'Store QR for shop wall'], ['coupons', 'Coupons & Offers', 'Discount codes'], ['coins', 'Bcoin & Wallet', 'Coins and wallet'], ['delivery', 'Delivery & Queue', 'Delivery boys, tokens'], ['users', 'Website Users', 'Store customers']]],
      ['Business Tools', [['khata/supplier', 'Suppliers', 'Supplier khata and orders'], ['businesses', 'My Businesses', 'Switch shop'], ['payments', 'Payments (UPI)', 'UPI and UTR check'], ['staff', 'Staff & Salary', 'Attendance and pay'], ['warranties', 'Warranties', 'Warranty claims'], ['market', 'Market & Services', 'Market posts, bookings'], ['webhooks', 'Broadcast & Webhooks', 'WhatsApp broadcast (your OK)'], ['records', 'Targets & Records', 'Target, deposits, licences'], ['aitools', 'AI & Smart Tools', 'Smart help'], ['apps', 'App Store', 'Apps for your store']]],
      ['More Tools', [['invite', 'Invite Shopkeepers', 'Referral link and QR'], ['premium', 'Dokanly Premium', 'Remove ads'], ['notifications', 'Notifications', 'Orders and alerts'], ['help', 'Help', 'How to use Dokanly'], ['bin', 'Recycle Bin', 'Restore deleted'], ['activity', 'Activity Log', 'Who changed what']]],
      ['Settings Tools', [['import', 'Excel Import / Export', 'Items from Excel'], ['backup', 'Backup & Drive', 'Save your data'], ['staff', 'Staff & Security', 'PIN and permissions']]],
    ];
    const dir = G.map(([g, rows]) => `<section class="toolgrp" data-g="${esc(g.toLowerCase())}"><h2 class="h">${g}</h2><div class="list">${rows.map(([r, t, sub]) => `${r.startsWith('#tool-') ? `<button type="button" class="row toolrow" data-t="${esc((t + ' ' + sub).toLowerCase())}" data-scroll="${{ '#tool-margin': 'mgf', '#tool-unit': 'ucf', '#tool-size': 'szf', '#tool-dup': 'dcf2', '#tool-fake': 'fdBtn' }[r]}"><div class="t"><b>${t}</b><small>${sub}</small></div><span class="muted">›</span></button>` : `<a class="row toolrow" data-t="${esc((t + ' ' + sub).toLowerCase())}" href="#${r}"><div class="t"><b>${t}</b><small>${sub}</small></div><span class="muted">›</span></a>`}`).join('')}</div></section>`).join('');
    frame('tools', 'Tools', `<div class="sbar"><input id="tq" type="search" placeholder="Search tools…" autocomplete="off" aria-label="Search tools"></div>
<div id="tdir">${dir}</div>
<h2 class="h">Calculators</h2>${calcForms}`, { back: false });
    app.querySelectorAll('[data-scroll]').forEach((b) => b.addEventListener('click', () => { const t = document.getElementById(b.dataset.scroll); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    $('#tq').addEventListener('input', (e) => { const q = e.target.value.trim().toLowerCase(); app.querySelectorAll('.toolgrp').forEach((g) => { let any = false; g.querySelectorAll('.toolrow').forEach((r) => { const hit = !q || r.dataset.t.includes(q); r.style.display = hit ? '' : 'none'; if (hit) any = true; }); g.style.display = any ? '' : 'none'; }); });
    $('#mgf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('tools/margin', { method: 'POST', body: formBody(e.target) }); $('#mgOut').innerHTML = `<p class="note">Profit ${rs(x.profit)} · margin ${x.margin_pct}% · markup ${x.markup_pct}%</p>`; } catch (x) { toast(x.message, true); } });
    $('#ucf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('tools/unit-convert', { method: 'POST', body: formBody(e.target) }); $('#ucOut').innerHTML = `<p class="note g">${esc(e.target.qty.value)} ${esc(e.target.from.value)} = <b>${x.result} ${esc(e.target.to.value)}</b></p>`; } catch (x) { toast(x.message, true); } });
    $('#szf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('tools/size-suggest', { method: 'POST', body: formBody(e.target) }); $('#szOut').innerHTML = `<p class="note">${esc(x.note)}</p>`; } catch (x) { toast(x.message, true); } });
    $('#dcf2').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('tools/duplicate-check', { method: 'POST', body: formBody(e.target) }); $('#dcOut').innerHTML = x.duplicates.length ? `<p class="note r">Possible duplicates: ${x.duplicates.map((d) => `<a href="#item/${d.id}">${esc(d.name)}</a>`).join(' · ')}</p>` : '<p class="note g">No duplicate found ✓</p>'; } catch (x) { toast(x.message, true); } });
    $('#fdBtn').addEventListener('click', async () => { try { const x = await api('tools/fake-discount'); $('#fdOut').innerHTML = x.items.length ? `<div class="list">${x.items.map((i) => `<a class="row" href="#item/${i.id}"><div class="t"><b>${esc(i.name)}</b><small>${esc(i.note || '')}</small></div><span class="pill ${i.fake ? 'r' : 'g'}">${i.fake ? 'Check MRP' : 'OK'}</span></a>`).join('')}</div>` : '<p class="muted">No discounted items to check.</p>'; } catch (x) { toast(x.message, true); } });
  }
  async function vRecords() {
    frame('records', 'Targets & records', SK, { back: true });
    const [tg, dep, rec] = await Promise.all([api('targets'), api('deposits'), api('records')]);
    const pct = tg.target > 0 ? Math.min(100, Math.round(tg.achieved / tg.target * 100)) : 0;
    frame('records', 'Targets & records', `<div class="box stack"><b>Monthly target — ${esc(tg.month)}</b><div class="tbar"><i style="width:${pct}%"></i></div><p class="tiny muted m0">${rs(tg.achieved)} of ${rs(tg.target)} (${pct}%)</p><form id="tgf" class="inrow"><input name="target" inputmode="decimal" value="${tg.target || ''}" placeholder="Target ₹" aria-label="Monthly target"><button class="btn sec">Save target</button></form>
${tg.staff && tg.staff.length ? `<div class="list">${tg.staff.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>Sold ${rs(x.sold)}${x.target ? ' · target ' + rs(x.target) : ''}</small></div></div>`).join('')}</div>` : ''}</div>
<h2 class="h">Bank deposits</h2>${dep.deposits.length ? `<div class="list">${dep.deposits.map((x) => `<div class="row"><div class="t"><b>${rs(x.amount)}</b><small>${esc(x.bank || '')} ${esc(x.ref || '')} · ${fd(x.at)}</small></div></div>`).join('')}</div>` : '<p class="muted">No deposits recorded.</p>'}
<form id="dpf" class="box stack"><b>Record a bank deposit</b><div class="g3"><label>Amount ₹<input name="amount" inputmode="decimal" required></label><label>Bank<input name="bank" maxlength="60"></label><label>Ref / slip no.<input name="ref" maxlength="60"></label></div><button class="btn sec">Save deposit</button></form>
<h2 class="h">Insurance</h2>${rec.insurance.length ? `<div class="list">${rec.insurance.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.provider || '')} · ${esc(x.policy_no || '')}${x.renew_at ? ' · renew ' + fd(x.renew_at) : ''}</small></div><div class="v">${x.premium ? rs(x.premium) : ''}</div></div>`).join('')}</div>` : '<p class="muted">No insurance records.</p>'}
<form id="inf" class="box stack"><b>Add insurance</b><div class="g2"><label>Name<input name="name" maxlength="80" placeholder="Shop insurance"></label><label>Company<input name="provider" maxlength="60"></label></div><div class="g3"><label>Policy no.<input name="policy_no" maxlength="40"></label><label>Premium ₹<input name="premium" inputmode="decimal"></label><label>Renew date<input name="renew" type="date"></label></div><button class="btn sec">Save insurance</button></form>
<h2 class="h">Trade licences</h2>${rec.licenses.length ? `<div class="list">${rec.licenses.map((x) => `<div class="row"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.license_no || '')}${x.expires_at ? ' · expires ' + fd(x.expires_at) : ''}</small></div><span class="pill ${x.expires_at && x.expires_at < Date.now() + 30 * 86400e3 ? 'r' : 'g'}">${x.expires_at && x.expires_at < Date.now() ? 'Expired' : 'OK'}</span></div>`).join('')}</div>` : '<p class="muted">No licences recorded.</p>'}
<form id="licf" class="box stack"><b>Add licence</b><div class="g3"><label>Name<input name="name" maxlength="80" placeholder="Trade licence"></label><label>Licence no.<input name="license_no" maxlength="40"></label><label>Expiry<input name="expires" type="date"></label></div><button class="btn sec">Save licence</button></form>`, { back: true });
    $('#tgf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('targets', { method: 'POST', body: { target: e.target.target.value } }); toast('Target saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    $('#dpf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('deposits', { method: 'POST', body: formBody(e.target) }); toast('Deposit saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    $('#inf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('records/insurance', { method: 'POST', body: formBody(e.target) }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    $('#licf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('records/license', { method: 'POST', body: formBody(e.target) }); toast('Saved ✓'); route(); } catch (x) { toast(x.message, true); } });
  }
  async function vWebhooks() {
    frame('webhooks', 'Broadcast & webhooks', SK, { back: true });
    const [wh, em] = await Promise.all([api('webhooks'), api('email-campaigns')]);
    frame('webhooks', 'Broadcast & webhooks', `<form id="bcf" class="box stack"><b>WhatsApp broadcast (your OK first)</b><p class="tiny muted m0">Dokanly makes the message and a WhatsApp link for each customer. You tap send yourself — nothing goes automatically.</p><label>Message<textarea name="text" rows="3" maxlength="500" placeholder="Eid offer: 20% off today at our shop!"></textarea></label><label>Customer group (optional)<input name="group" maxlength="40"></label><label class="chk"><input type="checkbox" name="ok" required> I checked the message — make the send links</label><div id="bcOut"></div><button class="btn sec">Make send links</button></form>
<h2 class="h">Webhooks</h2><p class="tiny muted">For other apps: Dokanly sends order/payment news to your https link.</p>${wh.webhooks.length ? `<div class="list">${wh.webhooks.map((x) => `<div class="row"><div class="t"><b class="brk">${esc(x.url)}</b><small>${esc(x.events || '')}</small></div><button class="btn sm ghost danger-t" data-whdel="${x.id}">Delete</button></div>`).join('')}</div>` : '<p class="muted">No webhooks yet.</p>'}
<form id="whf" class="box stack"><b>New webhook</b><label>URL<input name="url" placeholder="https://…" required></label><label>Events<input name="events" value="order.placed,payment.approved"></label><button class="btn sec">Add webhook</button></form>
<h2 class="h">Email campaigns</h2>${em.mail_ready ? '' : '<p class="note">Email sending is not set up yet (platform mail key missing). You can still save drafts.</p>'}${em.campaigns.length ? `<div class="list">${em.campaigns.map((x) => `<div class="row"><div class="t"><b>${esc(x.subject)}</b><small>${esc(x.status)}${x.recipients ? ' · sent to ' + x.recipients : ''}</small></div>${x.status === 'draft' ? `<button class="btn sm sec" data-emsend="${x.id}">Send</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">No campaigns yet.</p>'}
<form id="emf" class="box stack"><b>New email campaign</b><label>Subject<input name="subject" maxlength="120" required></label><label>Message<textarea name="body" rows="4" maxlength="2000"></textarea></label><button class="btn sec">Save draft</button></form>`, { back: true });
    $('#bcf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('broadcast', { method: 'POST', body: { text: e.target.text.value, group: e.target.group.value, confirmed: true } }); $('#bcOut').innerHTML = `<p class="note g">${x.targets.length} customers ready. Tap each to send:</p><div class="list">${x.targets.map((t) => `<div class="row"><div class="t"><b>${esc(t.name || t.phone)}</b><small>${esc(t.phone)}</small></div><a class="btn sm green" target="_blank" rel="noopener" href="${esc(t.wa_link)}">${ic('wa')} Send</a></div>`).join('')}</div>`; } catch (x) { toast(x.message, true); } });
    $('#whf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('webhooks', { method: 'POST', body: formBody(e.target) }); toast('Webhook added ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-whdel]').forEach((b) => b.addEventListener('click', async () => { try { await api('webhooks/' + b.dataset.whdel, { method: 'DELETE' }); route(); } catch (x) { toast(x.message, true); } }));
    $('#emf').addEventListener('submit', async (e) => { e.preventDefault(); try { await api('email-campaigns', { method: 'POST', body: formBody(e.target) }); toast('Draft saved ✓'); route(); } catch (x) { toast(x.message, true); } });
    app.querySelectorAll('[data-emsend]').forEach((b) => b.addEventListener('click', async () => { if (!(await ask('Send this email campaign now?', 'Send'))) return; try { const x = await api(`email-campaigns/${b.dataset.emsend}/send`, { method: 'POST', body: {} }); toast(x.sent ? `Sent to ${x.sent} customers ✓` : x.note, !x.sent); route(); } catch (x) { toast(x.message, true); } }));
  }
  async function vCoins() {
    frame('coins', (ME.settings.coin_name || 'Bcoin') + ' & wallet', SK, { back: true });
    const [lb, wallets, scratch] = await Promise.all([api('coins/leaderboard').catch(() => ({ leaders: [] })), api('wallets').catch(() => ({ wallets: [] })), api('scratch').catch(() => null)]);
    frame('coins', (ME.settings.coin_name || 'Bcoin') + ' & wallet', `<p class="muted">One Bcoin balance works on all your business websites. Earn ${ME.settings.coins_earn_per100} coins per ₹100 · 1 coin = ${rs(ME.settings.coin_value)} · minimum redeem ${ME.settings.coins_min_redeem} coins.</p>
<form id="chf" class="box stack"><b>Customer coin balance</b><div class="inrow"><input name="phone" inputmode="numeric" placeholder="Mobile number" required><button class="btn sec">Check</button></div><div id="chOut"></div></form>
<div class="g2"><form id="cgf" class="box stack"><b>Gift coins</b><label>Mobile<input name="phone" inputmode="numeric" required></label><label>Coins<input name="coins" inputmode="numeric" required></label><button class="btn sec">Gift</button></form>
<form id="cdf" class="box stack"><b>Donate coins (from customer)</b><label>Mobile<input name="phone" inputmode="numeric" required></label><label>Coins<input name="coins" inputmode="numeric" required></label><label>Cause<input name="cause" maxlength="100" placeholder="Help fund"></label><button class="btn sec">Donate</button></form></div>
<h2 class="h">Top coin holders</h2>${lb.leaders.length ? `<div class="list">${lb.leaders.map((x, i) => `<div class="row"><div class="t"><b>#${i + 1} ${esc(x.phone)}</b></div><div class="v"><b>${x.balance} coins</b></div></div>`).join('')}</div>` : '<p class="muted">No coin balances yet.</p>'}
<h2 class="h">Wallets</h2>${wallets.wallets.length ? `<div class="list">${wallets.wallets.map((w) => `<div class="row"><div class="t"><b>${esc(w.name || w.phone)}</b><small>${esc(w.phone)}</small></div><div class="v"><b>${rs(w.balance)}</b></div></div>`).join('')}</div>` : '<p class="muted">No wallet balances yet.</p>'}
<h2 class="h">🎁 Scratch cards</h2>${scratch && scratch.stats ? `<div class="cards"><div class="kc"><small>Cards given</small><b>${scratch.stats.issued}</b></div><div class="kc"><small>Scratched</small><b>${scratch.stats.scratched}</b></div><div class="kc"><small>Prizes won</small><b>${scratch.stats.won}</b></div><div class="kc"><small>Coupons redeemed</small><b>${scratch.stats.used}</b></div><div class="kc"><small>Bcoin given</small><b>${scratch.stats.coins_given}</b></div></div>
${scratch.recent.length ? `<div class="list">${scratch.recent.map((x) => `<div class="row"><div class="t"><b>${esc(x.phone || '—')}</b><small>${esc(x.prize_label || (x.status === 'issued' ? 'Not scratched yet' : x.status))}${x.code ? ' · ' + esc(x.code) : ''}${x.order_id ? ' · Order' : x.bill_id ? ' · Bill' : ''}</small></div><div class="v"><b>${esc(x.status)}</b><br><small class="muted">${fdt(x.issued_at)}</small></div></div>`).join('')}</div>` : '<p class="muted">No scratch cards yet. Turn Scratch Card on in Online store → Store features.</p>'}` : '<p class="muted">Scratch card counts could not load.</p>'}
<a class="btn ghost full" href="#settings">Coin settings (earn rate, value, expiry)</a>`, { back: true });
    $('#chf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('coins/history?phone=' + encodeURIComponent(e.target.phone.value)); $('#chOut').innerHTML = `<p class="note g">Balance: <b>${x.balance} coins</b></p>${x.history.length ? `<div class="list">${x.history.map((h) => `<div class="row"><div class="t"><b>${h.delta > 0 ? '+' : ''}${h.delta} · ${esc(h.kind)}</b><small>${esc(h.shop_name || '')} ${esc(h.note || '')}</small></div><small class="muted">${fdt(h.at)}</small></div>`).join('')}</div>` : ''}`; } catch (x) { toast(x.message, true); } });
    $('#cgf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('coins/gift', { method: 'POST', body: formBody(e.target) }); toast(`Gifted ✓ Balance now ${x.balance}`); route(); } catch (x) { toast(x.message, true); } });
    $('#cdf').addEventListener('submit', async (e) => { e.preventDefault(); try { const x = await api('coins/donate', { method: 'POST', body: formBody(e.target) }); toast(`Donated ✓ Balance now ${x.balance}`); route(); } catch (x) { toast(x.message, true); } });
  }
  async function vBakiCollect() {
    frame('bakicollect', 'Baki collection', SK, { back: true });
    const r = await api('baki/collection');
    frame('bakicollect', 'Baki collection', `<div class="cards"><div class="kc r"><small>Total to collect</small><b>${rs(r.total)}</b></div><div class="kc"><small>Customers with baki</small><b>${r.count}</b></div></div>
${r.collection.length ? `<div class="list">${r.collection.map((c) => { const link = ME.settings.upi_id ? `upi://pay?pa=${encodeURIComponent(ME.settings.upi_id)}&pn=${encodeURIComponent(ME.settings.upi_name || ME.shop.name)}&am=${c.balance}&cu=INR&tn=${encodeURIComponent('Baki payment ' + ME.shop.name)}` : ''; const wa = c.phone ? `https://wa.me/91${c.phone}?text=${encodeURIComponent(`Namaskar${c.name ? ' ' + c.name : ''}, your baki balance at ${ME.shop.name} is ${rs(c.balance)}. ${link ? 'Pay here: ' + link : 'Please pay at the shop when you can.'} Thank you!`)}` : ''; return `<div class="row"><div class="t"><b>${esc(c.name || c.phone)}</b><small>${c.oldest_due_days} days old${c.phone ? ' · ' + esc(c.phone) : ''}</small></div><div class="v"><b class="bad">${rs(c.balance)}</b><br><a class="btn sm sec" href="#party/${c.id}">Open</a>${wa ? ` <a class="btn sm green" target="_blank" rel="noopener" href="${wa}">${ic('wa')}</a>` : ''}</div></div>`; }).join('')}</div>` : emptyBox(ic('check'), 'No baki due. All clear 👍')}
<form id="fgf" class="box stack"><b>Baki Forgive Day</b><p class="tiny muted m0">Forgive all small dues up to an amount — good customers remember kindness.</p><div class="inrow"><input name="max_amount" inputmode="decimal" value="50" aria-label="Forgive up to rupees"><button class="btn sec">Forgive small dues</button></div></form>`, { back: true });
    $('#fgf').addEventListener('submit', async (e) => { e.preventDefault(); if (!(await ask('Forgive all dues up to this amount?', 'Forgive', true))) return; try { const x = await api('baki/forgive-day', { method: 'POST', body: formBody(e.target) }); toast(`Forgiven ${rs(x.forgiven_total)} for ${x.forgiven_customers} customers 🎉`); route(); } catch (x) { toast(x.message, true); } });
  }
  function vHelp() {
    const sec = (t, rows) => `<h2 class="h">${t}</h2><div class="list">${rows.map(([q, a]) => `<details class="box"><summary><b>${q}</b></summary><p class="tiny mt6">${a}</p></details>`).join('')}</div>`;
    frame('help', 'Help', `${sec('What\'s new in v2.0.4', [['New Maroon Gold look?', 'Home now shows Ajker Hishab (today sales, to collect, to pay, cash/bank), a small stock strip, and Quick Create. The bottom menu is Home, Bills, Sale, Tools, Khata, More.'], ['Where is Calc Bill?', 'Inside New Bill — tap the Calc Bill tab at the top of the bill screen. Barcode scan is also inside New Bill, and Best Sellers tap-to-add is on the bill screen.'], ['Khata, Users and Money?', 'Khata keeps customer and supplier baki in one place with Due & Ageing. Users shows website customers and normal customers together (same mobile = one profile). Money groups Payment In, Payment Out, Expense and Day Book.'], ['Quotation and Accounting?', 'Make a quotation and convert it to a bill in one tap. Accounting gives P&L, Balance Sheet, Trial Balance, Day Book, Ledger, Journal, ageing and a CA Export file — all from your Dokanly bills and payments. GST Reports give GSTR-1, GSTR-3B and HSN summaries.']])}
${sec('Billing & stock', [['How do I make a bill?', 'Tap New Bill, scan or search items, choose payment (cash, UPI, due, split, wallet, gift card, EMI), then Save. Print or send the WhatsApp bill from the bill screen.'], ['How do variants work?', 'Open an item and add variants (like Type-C / V8 or S/M/L). Each variant has its own stock, price and barcode. Billing and the online store let you pick the variant.'], ['Stock is wrong — how to fix?', 'Stock tools → Stock audit: count the real stock, check differences, then Fix. Every change needs a reason and is recorded.'], ['Offline billing?', 'If internet stops, bills are saved on this phone and sent automatically when internet returns. The Home screen shows waiting bills.'], ['Calculator Bill?', 'Open New Bill and tap the Calc Bill tab, type amounts and tap + to add each one (3×50 works too), then Save. It makes a normal bill — History, reports and baki include it — but stock does not change. If GST is on, the same GST as item bills applies.']])}
${sec('Baki (due)', [['How does baki work?', 'Give a bill on due to a customer. Their balance shows in Khata. Send a WhatsApp receipt with a UPI pay link, or take part payment any time.'], ['Settlement discount?', 'Open the customer in Khata → Settlement discount. Offer a % off for full payment now; the discount is recorded and the baki closes.'], ['Baki limit?', 'Set a default limit in Settings → Baki & targets, or per customer in Edit party details. Bills over the limit are blocked with a clear message.']])}
${sec('Online store & payments', [['How do customers pay?', 'They order on your store link and pay by UPI (UTR), Razorpay (if on) or Cash on Delivery. Check UTRs in Payments and approve — the order is marked paid.'], ['App Store?', 'Apps install to your store website in one tap: payments, WhatsApp chat, delivery, SEO, coupons and more. Premium apps unlock after payment approval.'], ['One cart for all businesses?', 'In My businesses → Together settings. Customers can buy from all your stores in one checkout; items stay grouped by business and orders split automatically.']])}
${sec('Money & reports', [['True profit?', 'Reports show gross profit minus expenses = net profit. Add daily expenses in Expenses & day close.'], ['Day close?', 'Count the cash box at night. Dokanly shows expected cash (opening + cash sales + dues received − supplier paid − expenses) and the difference.'], ['Bcoin?', 'Customers earn Bcoin on paid bills and spend it as discount on any of your business websites. Rates are in Settings → Bcoin & loyalty.']])}
${sec('Safety & backup', [['Backup?', 'Backup & Drive: connect Google Drive for daily backups, or download a backup file. Backups never include secret keys.'], ['App PIN?', 'Settings → App PIN lock. The app asks for the PIN when opened on this device.'], ['Forgot password?', 'Use “Forgot password” on the login page, or contact the platform owner. Never share your password or OTP with anyone.']])}
<p class="tiny muted">Dokanly v${esc(ME.version || '')} · Made for shopkeepers — billing, stock & your own online shop, free.</p>`, { back: true });
  }
  async function route() {
    if (!ME) return; GEN++; if (scanStop) scanStop(); document.querySelectorAll('.modal').forEach((m) => m.remove());
    for (const k of ['scanitems', 'scanbc', 'scanpos', 'scanpur', 'addprod', 'f9', 'delitem', 'voidbill', 'delbill', 'restorebill', 'radd', 'dreset', 'dsave', 'tapply', 'hmore', 'bkjson', 'bkxls', 'invcopy', 'invpng', 'addis', 'pplan']) delete act[k];
    const [r, a] = (location.hash.slice(1) || 'home').split('/');
    try {
      if (r === 'home') await vHome(); else if (r === 'items') await vItems(a); else if (r === 'item') await vItem(a || 'new'); else if (r === 'bill') await vBill(); else if (r === 'calcbill') await vBill('calc');
      else if (r === 'bills') await vBills(); else if (r === 'history') await vHistory(); else if (r === 'billview') await vBillView(a); else if (r === 'purchase') await vPurchase(a); else if (r === 'parties') await vKhata(a); else if (r === 'khata') await vKhata(a); else if (r === 'users') await vUsers(); else if (r === 'money') await vMoney(); else if (r === 'quotation') await vQuotations(a); else if (r === 'accounting') await vAccounting(a); else if (r === 'gst') await vGst(a);
      else if (r === 'party') await vParty(a); else if (r === 'orders') await vOrders(a); else if (r === 'reports') await vReports(a); else if (r === 'store') await (a === 'design' ? vDesign() : vStore());
      else if (r === 'dues') await vDues(); else if (r === 'invite') await vInvite(); else if (r === 'premium') await vPremium(); else if (r === 'companies') await vCompanies(); else if (r === 'cats') await vCats(); else if (r === 'settings') await vSettings(); else if (r === 'more') vMore(); else if (r === 'labels') await vLabels(a); else if (r === 'import') await vImport(); else if (r === 'bin') await vBin(a); else if (r === 'activity') await vActivity(a); else if (r === 'coupons') await vCoupons(); else if (r === 'staff') await vStaff(a); else if (r === 'deadstock') await vDeadStock(a); else if (r === 'carts') await vCarts();
      else if (r === 'businesses') await vBusinesses(); else if (r === 'payments') await vPayments(); else if (r === 'apps') await vApps(); else if (r === 'expenses') await vExpenses(); else if (r === 'returns') await vReturns(); else if (r === 'warranties') await vWarranties(); else if (r === 'stocktools') await vStocktools(); else if (r === 'suppliers') await vSuppliers(); else if (r === 'delivery') await vDelivery(); else if (r === 'offers') await vOffers(); else if (r === 'customers') await vCustomers(); else if (r === 'emi') await vEmi(); else if (r === 'market') await vMarket(); else if (r === 'aitools') await vAitools(); else if (r === 'backup') await vBackup(); else if (r === 'notifications') await vNotifications(); else if (r === 'tools') await vTools(); else if (r === 'records') await vRecords(); else if (r === 'webhooks') await vWebhooks(); else if (r === 'coins') await vCoins(); else if (r === 'bakicollect') await vBakiCollect(); else if (r === 'help') vHelp(); else { location.hash = '#home'; }
    } catch (x) { if (x && x.stale) return; app.querySelector('.pg') ? (app.querySelector('.pg').innerHTML = `<div class="empty">${esc(x.message)}<br><button class="btn" data-act="retry">Try again</button></div>`) : toast(x.message, true); }
  }
  act.retry = () => route();
  const doSwitch = async (id) => { await api('business/switch', { method: 'POST', body: { shop_id: Number(id) } }); clearSaved(); ME = await api('me'); cset('me', ME); toast('Business changed ✓'); location.hash = '#home'; route(); };
  act.bizswitch = () => {
    const list = ME.businesses || [{ id: ME.shop.id, name: ME.shop.name, active: true }];
    const { el, close } = modalForm('Switch business', `<div class="stack"><p class="muted m0">Now open: <b>${esc(ME.shop.name)}</b></p><div class="list">${list.map((b) => `<div class="row"><div class="t"><b>${esc(b.name)}</b>${b.active ? '<small>Open now</small>' : ''}</div>${b.active ? '<span class="pill g">Current</span>' : `<button class="btn sm sec" data-bsw="${b.id}">Open</button>`}</div>`).join('')}</div><a class="btn ghost full" href="#businesses" data-bswgo="1">My businesses — add new, totals, settings</a></div>`);
    el.querySelector('[data-bswgo]').addEventListener('click', () => close());
    el.querySelectorAll('[data-bsw]').forEach((b) => b.addEventListener('click', async () => { try { close(); await doSwitch(b.dataset.bsw); } catch (x) { toast(x.message, true); } }));
  };
  act.reorder = async () => { const w = window.open('', '_blank'); try { const r = await api('low-stock'); if (!r.count) { if (w) w.close(); toast('No low stock items right now'); return; } const u = 'https://wa.me/?text=' + encodeURIComponent(r.text); if (w) w.location = u; else location.href = u; } catch (x) { if (w) w.close(); toast(x.message, true); } };
  act.applayout = (b) => { setLayout(b.dataset.ly); document.querySelectorAll('[data-act=applayout]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); toast('Layout changed ✓'); };
  act.apptheme = async (b) => { const th = b.dataset.th; const prev = document.documentElement.dataset.theme; setTheme(th); document.querySelectorAll('.thb').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    try { await api('app-theme', { method: 'PUT', body: { theme: th } }); ME.app_theme = th; toast('Theme changed ✓'); } catch (x) { setTheme(prev); toast(x.message, true); } };
  window.addEventListener('hashchange', route);
  (async () => {
    const cm = cget('me'); if (cm) { ME = cm; setTheme(ME.app_theme); route(); }
    try { const fresh = await api('me'); const changed = JSON.stringify(fresh) !== JSON.stringify(cm); ME = fresh; cset('me', fresh); setTheme(ME.app_theme); pinGate(); syncOffline(); if (!cm || changed) route(); if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then((reg) => { const sw = reg.active || navigator.serviceWorker.controller; if (sw) sw.postMessage('precache'); }).catch(() => {}); }
    catch (x) { if (!cm) { app.innerHTML = `<div class="empty m30">${esc(x.message)}<br><button class="btn" data-act="retry2">Try again</button></div>`; act.retry2 = () => location.reload(); } else { pinGate(); syncOffline(); } }
  })();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
