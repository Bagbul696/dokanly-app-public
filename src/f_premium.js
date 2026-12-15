
// ---------------------------------------------------------------- v1.6: Dokanly Premium (shops pay the platform owner by UPI, owner approves) + light house ads for free shops + per-shop UPI on bills
// LEGAL NOTE: Dokanly never collects money for a shop's customers. Customer payments always go straight to that shop's own UPI ID.
// The only payment to the platform owner is a shop paying him for Premium (his own service), checked by hand (UTR) in /owner.
const FREE_THEMES = ['modern-minimal', 'multi-purpose', 'fashion', 'grocery', 'food']; // the 3 Zepio themes are free so every shop can use them
const AD_PLACES = [['home', 'App home card'], ['bottom', 'App bottom banner (More page)'], ['store', 'Online store footer']];
const AD_PLACE_IDS = AD_PLACES.map((p) => p[0]);
// Future Google AdSense: OFF. Nothing third-party is loaded (CSP also blocks it). To use later: own domain + AdSense approval, then
// set the publisher ID in /owner → Ads (stored as platform setting adsense_client), widen CSP, and render the slot. Not wired now on purpose.
const ADSENSE = { enabled: false, setting: 'adsense_client' };
const PREM_DEFAULTS = { prem_on: '1', prem_month: '49', prem_year: '499', prem_upi: '', prem_upi_name: '' };
const DAY = 86400e3;
function premCfg(p) { const o = {}; for (const k of Object.keys(PREM_DEFAULTS)) o[k] = p[k] ?? PREM_DEFAULTS[k]; return o; }
const planDays = (plan) => (plan === 'year' ? 365 : 30);
async function isPlatformShop(DB, shopId) { return !!(await DB.prepare(`SELECT 1 x FROM users WHERE shop_id=? AND is_platform=1`).bind(shopId).first()); }
// plan state is computed on every request, so Premium ends by itself when premium_until passes
async function planOf(DB, shop, t = now()) {
  const until = Number(shop.premium_until) || 0; const owner = await isPlatformShop(DB, shop.id);
  const premium = owner || until > t;
  return { premium, owner, until: until || null, days_left: until > t ? Math.ceil((until - t) / DAY) : 0, renew_soon: !owner && until > t && until - t <= 3 * DAY, expired_recently: !owner && until && until <= t && t - until < 7 * DAY };
}
const showCredit = (s, plan) => !(plan && plan.premium && s.hide_credit === '1');
const themeLocked = (id, plan) => !(plan && plan.premium) && !FREE_THEMES.includes(id);
// amount the customer still has to pay on this bill, by UPI straight to the shop: the due part, or the whole bill when it was billed as UPI
function billUpiAmount(b) { if (!b || b.status === 'void' || b.status === 'pending') return 0; const due = r2(b.due); if (due > 0) return due; return b.pay_mode === 'upi' ? r2(b.total) : 0; }
function billUpi(s, b) {
  if (!validUpiId(s.upi_id) || s.bill_upi_qr === '0') return null; const am = billUpiAmount(b); if (!(am > 0)) return null;
  return { link: upiLink({ pa: s.upi_id.trim(), pn: s.upi_name || s.shop_name, am, tn: 'Bill ' + b.no }), amount: am, upi: s.upi_id.trim() };
}
// ---- ads
const adLink = (v) => { const s = String(v ?? '').trim(); if (/^\/[a-z0-9/_\-?=&.%#]*$/i.test(s) && !s.startsWith('//')) return s.slice(0, 200); return safeLink(s); };
async function pickAd(DB, place, plan) {
  if (!AD_PLACE_IDS.includes(place) || (plan && plan.premium)) return null;
  const { results } = await DB.prepare(`SELECT id, title, body, link, image_id FROM ads WHERE active=1 AND (',' || places || ',') LIKE ? ORDER BY id`).bind('%,' + place + ',%').all();
  if (!results.length) return null;
  const a = results[Math.floor(Math.random() * results.length)];
  await DB.prepare(`UPDATE ads SET impressions=impressions+1 WHERE id=?`).bind(a.id).run();
  return { id: a.id, title: a.title || '', body: a.body || '', image: a.image_id || null, go: '/ad/' + a.id, ext: /^https:/.test(a.link || '') };
}
async function adClick(DB, id) {
  const a = await DB.prepare(`SELECT id, link FROM ads WHERE id=?`).bind(id).first(); if (!a) return redirect('/');
  await DB.prepare(`UPDATE ads SET clicks=clicks+1 WHERE id=?`).bind(a.id).run();
  return redirect(adLink(a.link) || '/');
}
function storeAdHtml(ad) {
  if (!ad) return '';
  return `<aside class="dkad" aria-label="Ad"><a href="${esc(ad.go)}" rel="noopener sponsored"${ad.ext ? ' target="_blank"' : ''}>${ad.image ? `<img src="/img/${Number(ad.image)}" alt="" loading="lazy">` : ''}<span><b>${esc(ad.title)}</b>${ad.body ? `<small>${esc(ad.body)}</small>` : ''}</span></a><i>Ad</i></aside>`;
}
function cleanAd(b) {
  const title = str(b.title, 60), body = str(b.body, 140), link = adLink(b.link);
  if (!title && !b.image_id) return { error: 'Write a title or add an image' };
  if (String(b.link || '').trim() && !link) return { error: 'Link must start with https:// or /' };
  const places = (Array.isArray(b.places) ? b.places : String(b.places || '').split(',')).map((x) => String(x).trim()).filter((x) => AD_PLACE_IDS.includes(x));
  if (!places.length) return { error: 'Choose where to show the ad' };
  const img = b.image_id ? imgId(b.image_id) : null;
  return { title, body, link, places: [...new Set(places)].join(','), image_id: img || null, active: b.active === false || b.active === '0' || b.active === 0 ? 0 : 1 };
}
// ---- app side: GET/POST premium, GET ads
async function apiPremiumApp(req, env, ses, rest, url) {
  if (rest !== 'ads' && rest !== 'premium') return null;
  const DB = env.DB; const sid = ses.shop.id; const m = req.method; const t = now();
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first(); const plan = await planOf(DB, shop, t);
  if (rest === 'ads' && m === 'GET') return json({ ok: true, ad: await pickAd(DB, str(url.searchParams.get('place'), 10), plan) });
  const cfg = premCfg(await getPlatform(DB));
  const price = { month: money(cfg.prem_month), year: money(cfg.prem_year) };
  const open = cfg.prem_on === '1' && validUpiId(cfg.prem_upi) && price.month > 0 && price.year > 0;
  const requests = (await DB.prepare(`SELECT id, plan, amount, utr, status, note, created_at, decided_at FROM premium_requests WHERE shop_id=? ORDER BY id DESC LIMIT 10`).bind(sid).all()).results;
  if (rest === 'premium' && m === 'GET') {
    const pay = open ? Object.fromEntries(['month', 'year'].map((p) => { const link = upiLink({ pa: cfg.prem_upi.trim(), pn: cfg.prem_upi_name || 'Dokanly', am: price[p], tn: 'Dokanly Premium ' + p + ' ' + ses.shop.slug }); return [p, { amount: price[p], link, qr: qrSvg(link, 200) }]; })) : null;
    return json({ ok: true, plan, open, price, upi: open ? cfg.prem_upi.trim() : '', upi_name: open ? (cfg.prem_upi_name || '') : '', pay, requests, free_themes: FREE_THEMES });
  }
  if (rest === 'premium' && m === 'POST') {
    if (plan.owner) return bad('You are the platform owner. Your shop already has every Premium feature.');
    if (!open) return bad('Premium payments are not open right now. Please try later.');
    const b = await body(req); if (!b) return bad('Bad request');
    const p = b.plan === 'year' ? 'year' : b.plan === 'month' ? 'month' : null; if (!p) return bad('Choose monthly or yearly');
    const utr = String(b.utr ?? '').replace(/\s/g, ''); if (!/^\d{12}$/.test(utr)) return bad('UTR must be exactly 12 digits (UPI app → payment details → UTR / UPI Ref No.)');
    if (requests.some((r) => r.status === 'pending')) return bad('Your last request is still waiting for approval');
    if (!(await rateOk(DB, 'prem:' + sid, 5, DAY))) return bad('Too many requests today. Please try tomorrow.', 429);
    if (await DB.prepare(`SELECT 1 x FROM premium_requests WHERE utr=? AND status<>'rejected'`).bind(utr).first()) return bad('This UTR was already used');
    const id = (await DB.prepare(`INSERT INTO premium_requests (shop_id, plan, amount, utr, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`).bind(sid, p, price[p], utr, t).run()).meta.last_row_id;
    await audit(DB, ses, 'account', 'premium-request', id, `Premium (${p}) requested, paid ${rs(price[p])}, UTR ${utr}`);
    return json({ ok: true, id });
  }
  return null;
}
// ---- owner side
async function grantPremium(DB, shopId, days, t = now()) {
  const sh = await DB.prepare(`SELECT premium_until FROM shops WHERE id=?`).bind(shopId).first(); if (!sh) return null;
  const base = Math.max(t, Number(sh.premium_until) || 0); const until = base + days * DAY; // extends when already Premium
  await DB.prepare(`UPDATE shops SET premium_until=? WHERE id=?`).bind(until, shopId).run(); return until;
}
async function apiPremiumOwner(req, env, ses, rest, url) {
  const DB = env.DB; const m = req.method; const t = now();
  if (rest === 'premium' && m === 'GET') {
    const p = await getPlatform(DB);
    const requests = (await DB.prepare(`SELECT r.id, r.shop_id, r.plan, r.amount, r.utr, r.status, r.note, r.created_at, r.decided_at, s.name shop_name, s.slug, s.premium_until FROM premium_requests r JOIN shops s ON s.id=r.shop_id ORDER BY (r.status='pending') DESC, r.id DESC LIMIT 300`).all()).results;
    const premium_shops = (await DB.prepare(`SELECT id, name, slug, premium_until FROM shops WHERE premium_until>? ORDER BY premium_until`).bind(t).all()).results;
    return json({ ok: true, settings: premCfg(p), requests, premium_shops, pending: requests.filter((r) => r.status === 'pending').length });
  }
  if (rest === 'premium/settings' && m === 'POST') {
    const b = await body(req); if (!b) return bad('Bad request');
    const mo = money(b.prem_month), yr = money(b.prem_year);
    if (!(mo >= 1 && mo <= 100000) || !(yr >= 1 && yr <= 1000000)) return bad('Prices must be numbers (Rs 1 or more)');
    const upi = String(b.prem_upi ?? '').trim(); if (upi && !validUpiId(upi)) return bad('UPI ID looks wrong (example: 9876543210@ybl)');
    const v = { prem_on: b.prem_on === true || b.prem_on === '1' ? '1' : '0', prem_month: String(mo), prem_year: String(yr), prem_upi: upi, prem_upi_name: str(b.prem_upi_name, 60) };
    for (const [k, x] of Object.entries(v)) await setPlatform(DB, k, x);
    return json({ ok: true, settings: v });
  }
  const rm = /^premium-requests\/(\d+)\/(approve|reject)$/.exec(rest);
  if (rm && m === 'POST') {
    const b = (await body(req)) || {};
    const r = await DB.prepare(`SELECT * FROM premium_requests WHERE id=?`).bind(Number(rm[1])).first(); if (!r) return bad('Request not found', 404);
    if (r.status !== 'pending') return bad('This request was already ' + r.status);
    if (rm[2] === 'approve') {
      const until = await grantPremium(DB, r.shop_id, planDays(r.plan), t); if (!until) return bad('Shop not found', 404);
      await DB.prepare(`UPDATE premium_requests SET status='approved', decided_at=?, decided_by=?, note=? WHERE id=?`).bind(t, ses.user.id, str(b.note, 140), r.id).run();
      return json({ ok: true, premium_until: until });
    }
    await DB.prepare(`UPDATE premium_requests SET status='rejected', decided_at=?, decided_by=?, note=? WHERE id=?`).bind(t, ses.user.id, str(b.note, 140) || 'Payment not found', r.id).run();
    return json({ ok: true });
  }
  const gm = /^shops\/(\d+)\/premium$/.exec(rest);
  if (gm && m === 'POST') {
    const b = await body(req); if (!b) return bad('Bad request');
    const sh = await DB.prepare(`SELECT id FROM shops WHERE id=?`).bind(Number(gm[1])).first(); if (!sh) return bad('Shop not found', 404);
    if (b.remove) { await DB.prepare(`UPDATE shops SET premium_until=NULL WHERE id=?`).bind(sh.id).run(); return json({ ok: true, premium_until: null }); }
    const days = Math.floor(Number(b.days)); if (!(days >= 1 && days <= 3650)) return bad('Days must be 1 to 3650');
    return json({ ok: true, premium_until: await grantPremium(DB, sh.id, days, t) });
  }
  if (rest === 'ads' && m === 'GET') {
    const p = await getPlatform(DB);
    return json({ ok: true, ads: (await DB.prepare(`SELECT * FROM ads ORDER BY id DESC`).all()).results, places: AD_PLACES, adsense: { enabled: ADSENSE.enabled, client: p.adsense_client || '' } });
  }
  if (rest === 'ads' && m === 'POST') {
    const b = await body(req); if (!b) return bad('Bad request'); const a = cleanAd(b); if (a.error) return bad(a.error);
    if (a.image_id && !(await DB.prepare(`SELECT 1 x FROM images WHERE id=? AND shop_id=?`).bind(a.image_id, ses.shop.id).first())) return bad('Image not found');
    const id = (await DB.prepare(`INSERT INTO ads (title, body, link, image_id, places, active, impressions, clicks, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`).bind(a.title, a.body, a.link, a.image_id, a.places, a.active, t).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  const am = /^ads\/(\d+)$/.exec(rest);
  if (am && (m === 'PUT' || m === 'DELETE')) {
    const ad = await DB.prepare(`SELECT * FROM ads WHERE id=?`).bind(Number(am[1])).first(); if (!ad) return bad('Ad not found', 404);
    if (m === 'DELETE') { await DB.prepare(`DELETE FROM ads WHERE id=?`).bind(ad.id).run(); return json({ ok: true }); }
    const b = await body(req); if (!b) return bad('Bad request');
    const a = cleanAd({ title: ad.title, body: ad.body, link: ad.link, image_id: ad.image_id, places: ad.places, active: ad.active, ...b }); if (a.error) return bad(a.error);
    if (a.image_id && a.image_id !== ad.image_id && !(await DB.prepare(`SELECT 1 x FROM images WHERE id=? AND shop_id=?`).bind(a.image_id, ses.shop.id).first())) return bad('Image not found');
    await DB.prepare(`UPDATE ads SET title=?, body=?, link=?, image_id=?, places=?, active=? WHERE id=?`).bind(a.title, a.body, a.link, a.image_id, a.places, a.active, ad.id).run();
    return json({ ok: true });
  }
  if (rest === 'ads/image' && m === 'POST') {
    const b = await body(req, 800000); if (!b || typeof b.data !== 'string') return bad('Bad request');
    const mt = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.data); if (!mt) return bad('Only JPG, PNG or WEBP photos');
    const r = await saveImage(DB, ses.shop.id, b64ToBytes(mt[2])); return r.ok ? json(r) : bad(r.error);
  }
  if (rest === 'adsense' && m === 'POST') { // placeholder only: stores the ID, loads nothing
    const b = await body(req); if (!b) return bad('Bad request'); const v = String(b.client ?? '').trim();
    if (v && !/^ca-pub-\d{10,20}$/.test(v)) return bad('Publisher ID looks like ca-pub-1234567890123456');
    await setPlatform(DB, ADSENSE.setting, v); return json({ ok: true });
  }
  return null;
}
