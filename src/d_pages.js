
// ---------------------------------------------------------------- HTML (server-rendered, small, no inline scripts/styles)
const APP_NAME = 'Dokanly';
const APP_TAGLINE = 'Billing, stock & online shop — free';
const APP_WORDMARK = '<b class="wm">Dokan<span>ly</span></b>';
const asset = (n) => '/' + n + '?v=' + ASSETS_MAP[n].etag.replace(/"/g, '');
function page({ title, body, site = APP_NAME, scripts = ['shop.js'], noindex = false, css = 'shop.css', bodyClass = '', desc = '', manifest = '/manifest.webmanifest', head = '', theme = '#1a56db', icon = '/icon.svg' }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}${title ? ' · ' : ''}${esc(site)}</title><meta name="theme-color" content="${esc(theme)}">${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta name="description" content="${esc(desc || 'Dokanly: billing, stock, barcode and your own online shop — free app for shopkeepers.')}"><meta property="og:title" content="${esc(title || site)}"><meta property="og:site_name" content="${esc(site)}">
<link rel="manifest" href="${manifest}"><link rel="icon" href="${esc(icon)}"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="${asset(css)}">${head}${scripts.map((x) => `<script src="${asset(x)}" defer></script>`).join('')}</head>
<body class="${bodyClass}">${body}</body></html>`;
}
// ---- one shop's public store at /s/<slug>
function logoTag(s, cls = 'logo') { return s.logo ? `<img class="${cls}" src="/img/${Number(s.logo)}" alt="" width="36" height="36">` : `<span class="${cls} lt">${esc((s.shop_name || 'S').trim()[0] || 'S')}</span>`; }
// one line-icon set (24px stroke icons) used across the store
const SVG_P = { receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>', scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>', phonepc: '<rect x="2" y="4" width="14" height="10" rx="1.5"/><path d="M6 18h6M9 14v4"/><rect x="17" y="8" width="5" height="12" rx="1"/>', cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  rupee: '<path d="M6 4h12M6 9h12M14 20 7 13h2a5 5 0 0 0 0-9"/>', star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>', headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
  facebook: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5z"/>', instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>', box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  heart: '<path d="M12 20.5 4.7 13a4.9 4.9 0 0 1 0-6.9 5 5 0 0 1 7 0l.3.3.3-.3a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 6.9z"/>' };
const svgI = (n, cls = 'si') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG_P[n] || SVG_P.box}</svg>`;
function appOnC(c, id) { const a = Array.isArray(c.apps) ? c.apps.find((x) => x.id === id) : (c.apps && c.apps[id]); return !!(a && a.owned && a.installed && a.enabled); }
// ---- Zepio themes (fashion / grocery / food): shared hooks, each theme's CSS does the styling
const ZEPIO_THEMES = ['fashion', 'grocery', 'food'];
const themeIsZepio = (c) => !!(c && c.d && ZEPIO_THEMES.includes(c.d.theme));
// owner-editable theme texts (store_design JSON); empty field = the theme's default wording below
function themeTexts(c) {
  const d = (c && c.d) || {}; const t = d.theme || '';
  const pick = (v, def) => (String(v || '').trim() ? String(v).trim() : def);
  return {
    headline: pick(d.hero_headline, t === 'food' ? 'Hungry? Order fresh & hot' : 'The New Edit'),
    sub: pick(d.hero_sub, t === 'food' ? 'Hot food delivered to your door.' : t === 'grocery' ? 'Daily needs at honest prices.' : 'Fresh styles, honest prices.'),
    btn: pick(d.hero_btn, t === 'food' ? 'ORDER NOW' : 'SHOP NOW'),
    delivery: pick(d.delivery_text, t === 'food' ? '25–30 min' : '⚡ 30 minutes'),
    sale: pick(d.sale_text, 'BIG SALE'),
    kname: pick(d.kitchen_name, (c && c.s && c.s.shop_name) || 'Our Kitchen'),
    knote: pick(d.kitchen_note, 'Fresh & hot, made to order'),
  };
}
// shop open/closed for the storefront: owner status + vacation + daily open/close times (HH:MM shop-local = IST; empty = always open)
function themeShopState(c) {
  if (c._shopState) return c._shopState;
  const s = c.s || {};
  const parse = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim()); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; };
  const fmt = (mins) => String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  const o = parse(s.shop_open_time), cl = parse(s.shop_close_time);
  let open = !(String(s.vacation_on) === '1' || s.shop_status === 'closed');
  if (open && o !== null && cl !== null && o !== cl) {
    const d = new Date(now() + IST); const t = d.getUTCHours() * 60 + d.getUTCMinutes();
    open = o < cl ? (t >= o && t < cl) : (t >= o || t < cl); // close before open = overnight window (e.g. 18:00-02:00)
  }
  c._shopState = { open, opensAt: !open && o !== null ? fmt(o) : '' };
  return c._shopState;
}
// veg / non-veg for the food theme: products.veg (1 = veg, 0 = non-veg, NULL = no mark) wins; owner tags ("veg"/"non-veg") are the fallback
function themeVegKind(p) {
  if (p && (p.veg === 1 || p.veg === '1')) return 'veg';
  if (p && (p.veg === 0 || p.veg === '0')) return 'nonveg';
  const tg = String((p && p.tags) || '').toLowerCase();
  if (/(^|[^a-z])non[-\s]?veg/.test(tg)) return 'nonveg';
  if (/(^|[^a-z])veg([^a-z]|$)/.test(tg)) return 'veg';
  return '';
}
// products.veg is not in PUB_COLS (c_store), so attach it here with one IN query per list
async function themeAttachVeg(DB, list) {
  if (!list.length) return list;
  try { const rows = (await DB.prepare(`SELECT id, veg FROM products WHERE id IN (${list.map(() => '?').join(',')})`).bind(...list.map((p) => p.id)).all()).results; const m = Object.fromEntries(rows.map((r) => [r.id, r.veg])); for (const p of list) p.veg = m[p.id] === undefined ? null : m[p.id]; } catch (_) {}
  return list;
}
function themeVegMark(p) {
  const k = themeVegKind(p);
  return k === 'nonveg' ? '<span class="vegmark nveg"><i>▲</i>NON-VEG</span>' : k === 'veg' ? '<span class="vegmark veg"><i>●</i>VEG</span>' : '';
}
// "Buy and earn N Bcoin" note on the product page (every theme, only when coins are on and this price earns at least 1)
function themeCoinNote(s, price, priceOn) {
  if (!priceOn) return '';
  const cfg = coinCfg(s); if (!cfg.on) return '';
  const earn = coinsEarn(cfg, price); if (!earn) return '';
  return `<div class="coinnote">● Buy and earn ${earn} ${esc(cfg.coin_name)} (${rs(r2(earn * cfg.value))} cashback)</div>`;
}
// bottom menu for EVERY storefront theme (Maroon Gold included): Home, Categories, Cart, Wishlist, Account.
// Grocery swaps Categories for Reorder (its category tabs already sit under the header).
function themeBottomNav(c) {
  if (!c || !c.base) return '';
  const on = (...ks) => (ks.includes(c.navActive) ? ' class="on" aria-current="page"' : '');
  const cartHref = c.onecart_on ? c.base + '/cart-all' : c.base + '/cart';
  const second = c.d && c.d.theme === 'grocery'
    ? `<a href="${c.base}/account"${on('reorder')}>${svgI('refresh')}<span>Reorder</span></a>`
    : `<a href="${c.base}/menu"${on('cats', 'search')}>${svgI('grid')}<span>Categories</span></a>`;
  return `<nav class="thnav" aria-label="Store menu"><a href="${c.base}"${on('home')}>${svgI('home')}<span>Home</span></a>${second}<a href="${cartHref}"${on('cart')}><span class="thic">${svgI('cart')}<span class="cc navcc" data-navcount="cart" hidden>0</span></span><span>Cart</span></a><a href="${c.base}/wishlist"${on('wishlist')}><span class="thic">${svgI('heart')}<span class="cc navcc" data-navcount="wish" hidden>0</span></span><span>Wishlist</span></a><a href="${c.base}/account"${on('account')}>${svgI('user')}<span>Account</span></a></nav>`;
}
// header strips for the Zepio themes: grocery delivery line above the search bar, category tab rows below it (categories come from Items, never fixed)
function themeHeaderStrips(c) {
  if (!themeIsZepio(c)) return { deliv: '', tabs: '' };
  const T = themeTexts(c); const cats = (c.cats || []).slice(0, 6);
  const deliv = c.d.theme === 'grocery' ? `<div class="thdeliv"><b>${esc(T.delivery)}</b>${c.s.address ? `<span>${esc(String(c.s.address).split(',')[0])}</span>` : ''}</div>` : '';
  let tabs = '';
  if (c.d.theme === 'fashion' && cats.length) tabs = `<nav class="thtabs" aria-label="Categories">${cats.map((k) => `<a href="${c.base}/c/${esc(k.slug)}">${esc(k.name)}</a>`).join('')}</nav>`;
  if (c.d.theme === 'grocery') tabs = `<nav class="thtabs gtabs" aria-label="Categories"><a class="on" href="${c.base}"><span>🛒</span>All</a>${cats.slice(0, 4).map((k) => `<a href="${c.base}/c/${esc(k.slug)}"><span>${esc(k.icon || '🛍️')}</span>${esc(k.name)}</a>`).join('')}</nav>`;
  return { deliv, tabs };
}
function switchMenu(c) {
  if (!c.siblings || c.siblings.length < 2 || String(c.s.switch_show) === '0') return '';
  return `<details class="swm"><summary>Our Businesses ▾</summary><nav>${c.siblings.map((x) => `<a href="/s/${esc(x.slug)}" class="${x.id === c.shop.id ? 'on' : ''}">${esc(x.name)}</a>`).join('')}</nav></details>`;
}
function shopHeader(s, base, q = '', d, c) {
  const L = (k) => storeStr(c ? c.lang : 'en', k);
  const ann = (d && d.announce_on && d.announce) || (c && appOnC(c, 'announcement-bar') && s.announce_text) ? `<div class="ann">${esc((d && d.announce) || s.announce_text || '')}</div>` : '';
  const form = (cls) => `<form class="search ${cls}" action="${base}/search" method="get" role="search"><input type="search" name="q" value="${esc(q)}" placeholder="${esc(L('search'))}" aria-label="Search products" maxlength="60"><button aria-label="Search">${svgI('search')}</button></form>`;
  const banners = [];
  if (c && String(s.vacation_on) === '1') banners.push(`<div class="vbanner">🌴 ${esc(s.vacation_note || 'We are on a short break. Orders will open soon.')}</div>`);
  else if (c && !themeShopState(c).open) { const st = themeShopState(c); banners.push(`<div class="vbanner warn">🔴 Shop is closed now${st.opensAt ? ' · Opens at ' + esc(st.opensAt) : ''}${s.shop_status_note ? ' — ' + esc(s.shop_status_note) : ''}. You can still browse.</div>`); }
  if (c && s.shop_status === 'busy') banners.push(`<div class="vbanner warn">🟡 Shop is busy — delivery may take a little longer.</div>`);
  const acct = c && c.customer ? `<a class="hlink" href="${base}/account" aria-label="${esc(L('account'))}">👤<span class="hlbl">${esc((c.customer.name || 'Account').split(' ')[0])}</span></a>` : `<a class="hlink" href="${base}/account" aria-label="${esc(L('login'))}">👤<span class="hlbl">${esc(L('login'))}</span></a>`;
  const langT = ''; // English-only storefront header (owner rule): no language pill
  const strips = themeHeaderStrips(c);
  // sticky header: logo/name, business switch, search, account, wishlist, cart with count badge
  return `${ann}${banners.join('')}<header class="top hd-${d && ['light', 'dark'].includes(d.header) ? d.header : 'color'}" data-shop="${esc(s.slug)}" data-base="${esc(base)}" data-onecart="${c && c.onecart_on ? '1' : '0'}" data-lang="${c ? c.lang : 'en'}"><a class="brand" href="${base}">${logoTag(s)}<b>${esc(s.shop_name)}</b></a>${c ? switchMenu(c) : ''}
<button type="button" class="sbtn" id="sbtn" aria-label="Search" aria-expanded="false" aria-controls="hsearch">${svgI('search')}</button>${acct}<a class="hlink" href="${base}/wishlist" aria-label="${esc(L('wishlist'))}">♥<span id="wishCount" class="cc" hidden>0</span></a>${langT}<a class="cartbtn" id="cartBtn" href="${c && c.onecart_on ? base + '/cart-all' : base + '/cart'}" aria-label="${esc(L('cart'))}">${svgI('cart')}<span id="cartCount" class="cc" hidden>0</span></a>
${form('sh" id="hsearch')}</header>${strips.deliv}<div class="sbar2">${form('sb')}</div>${strips.tabs}${c ? `<p class="livep" data-live hidden></p>` : ''}`;
}
function shopFooter(s, base, d, pages, plan, c) {
  const wa = cleanPhone(s.whatsapp); const on = (id) => !d || (d.sections.find((x) => x.id === id) || {}).on;
  const L = (k) => storeStr(c ? c.lang : 'en', k);
  const soc = d ? ['facebook', 'instagram', 'youtube'].filter((k) => d.social[k]).map((k) => `<a class="soc" href="${esc(d.social[k])}" rel="noopener" target="_blank" aria-label="${k}">${svgI(k)}</a>`).join('') : '';
  const pg = (pages || []).map(([id, t]) => `<a href="${base}/page/${id}">${esc(t)}</a>`).join('');
  const waBtn = wa && (on('whatsapp') || (c && appOnC(c, 'whatsapp-chat'))) ? `<a class="wafab" href="https://wa.me/91${wa}?text=${encodeURIComponent('Hi ' + s.shop_name)}" rel="noopener" target="_blank" aria-label="Chat on WhatsApp">${svgI('wa')}</a><div class="wasp" aria-hidden="true"></div>` : '';
  const extra = c ? `<a href="${base}/account">${esc(L('account'))}</a><a href="${base}/wishlist">${esc(L('wishlist'))}</a><a href="${base}/menu">Menu</a>${String(s.self_checkout_on) === '1' ? `<a href="${base}/self-checkout">Self checkout</a>` : ''}` : '';
  const biz = c && c.siblings && c.siblings.length > 1 && String(s.switch_show) !== '0' ? `<nav class="fbiz"><b>Our Businesses</b>${c.siblings.map((x) => `<a href="/s/${esc(x.slug)}">${esc(x.name)}</a>`).join('')}</nav>` : '';
  const badges = c && appOnC(c, 'trust-badge') ? `<p class="tbadge">${String(s.trust_badges || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => `<span>✔ ${esc(x === 'original' ? 'Original products' : x === 'warranty' ? 'Warranty support' : x === 'returns' ? 'Easy returns' : x === 'cod' ? 'Cash on Delivery' : x === 'secure' ? 'Safe payment' : x === 'eco' ? 'Eco friendly' : x)}</span>`).join('')}</p>` : '';
  if (!on('footer')) return `<footer class="foot"><nav><a href="${base}/track">${esc(L('track'))}</a><a href="${base}/cart">${esc(L('cart'))}</a>${extra}${pg}</nav>${biz}${badges}${showCredit(s, plan) ? `<p class="tiny muted">Made with <a href="/">${APP_NAME}</a></p>` : ''}</footer>${waBtn}${cartUi(base)}`;
  return `<footer class="foot"><nav><a href="${base}/track">${esc(L('track'))}</a>${wa ? `<a href="https://wa.me/91${wa}" rel="noopener">WhatsApp us</a>` : ''}<a href="${base}/cart">${esc(L('cart'))}</a>${extra}${pg}</nav>${biz}${badges}
${s.address ? `<p>${esc(s.address)}</p>` : ''}${s.bill_phone ? `<p>Phone: ${esc(s.bill_phone)}</p>` : ''}<p>Delivery all over India${validUpiId(s.upi_id) ? ' · UPI' : ''}${s.cod_on === '1' ? ' · Cash on Delivery' : ''}</p>${soc ? `<p class="socs">${soc}</p>` : ''}${showCredit(s, plan) ? `<p class="tiny muted">Made with <a href="/">${APP_NAME}</a></p>` : ''}</footer>${waBtn}${cartUi(base)}`;
}
// cart drawer (slides in from the right) + floating "View cart" bar on phones; filled by shop.js from this phone's cart. /cart still works on its own.
function cartUi(base) {
  return `<div class="cdr" id="cdrawer" hidden><div class="cdr-bg" data-cclose></div><aside class="cdr-p" role="dialog" aria-modal="true" aria-labelledby="cdrT" tabindex="-1">
<div class="cdr-h"><b id="cdrT">Your cart</b><button type="button" class="cdr-x" data-cclose aria-label="Close cart">×</button></div><div class="cdr-b" id="cdrBody"></div>
<div class="cdr-f" id="cdrFoot"><div class="cdr-t"><span>Total</span><b id="cdrTotal">₹0</b></div><a class="btn full" id="cdrGo" href="${base}/checkout">Checkout</a><a class="cdr-v" href="${base}/cart">View full cart</a></div></aside></div>
<a class="fcart" id="fcart" href="${base}/cart" hidden><span class="fci">${svgI('cart')}</span><span id="fcTxt">0 items</span><span class="fcv">View cart ›</span></a>`;
}
const shell = (c, inner, q) => `${shopHeader(c.s, c.base, q, c.d, c)}<main class="wrap">${inner}</main>${storeAdHtml(c.ad)}${shopFooter(c.s, c.base, c.d, c.pages, c.plan, c)}${popupHtml(c)}${stickyCartHtml(c)}${themeBottomNav(c)}`; // c.ad is set only for browse pages (never cart / checkout / track / order)
function popupHtml(c) {
  if (!c || !appOnC(c, 'popup-offer') || String(c.s.popup_on) !== '1' || !c.s.popup_text) return '';
  return `<div class="popwrap" id="popOffer" hidden><div class="popbox" role="dialog" aria-modal="true"><button type="button" class="popx" data-popclose aria-label="Close">×</button><p>${esc(c.s.popup_text)}</p>${c.s.popup_link ? `<a class="btn full" href="${esc(c.s.popup_link)}">See offer</a>` : ''}</div></div>`;
}
function stickyCartHtml(c) {
  if (!c || !appOnC(c, 'sticky-cart')) return '';
  return `<a class="stickcart" id="stickyCart" href="${c.onecart_on ? c.base + '/cart-all' : c.base + '/cart'}" hidden><span id="stickyTxt">Cart</span><b>Checkout ›</b></a>`;
}
const spage = (c, o) => page({ site: c.s.shop_name, manifest: c.base + '/manifest.webmanifest', theme: c.d ? (c.d.header === 'light' ? '#ffffff' : c.d.header === 'dark' ? '#111827' : c.d.color) : '#4f46e5',
  icon: c.d && c.d.favicon ? '/img/' + c.d.favicon : '/icon-192.png', head: c.d ? `<link rel="stylesheet" href="${asset('st-' + c.d.theme + '.css').replace('/st-', '/st/')}"><link rel="stylesheet" href="${c.base}/theme.css?v=${c.dv}${c.preview ? '&theme_preview=' + c.preview : ''}">` : '',
  scripts: c.d && (c.d.theme === 'grocery' || c.d.theme === 'food') ? ['shop.js', 'stepper.js'] : ['shop.js'], ...o,
  bodyClass: ['th-' + (c.d ? c.d.theme : 'multi-purpose'), themeShopState(c).open ? '' : 'shopclosed', o.bodyClass || ''].join(' ').trim() });
function catIcon(c, slug) { const x = c.cats.find((k) => k.slug === slug); return x && x.icon ? x.icon : '🛍️'; }
function stockNote(p, s) {
  if (s && String(s.stock_show) === '0') return p.stock <= 0 ? '<span class="st out">Out of stock</span>' : '';
  return p.stock <= 0 ? '<span class="st out">Out of stock</span>' : p.low ? `<span class="st low">Only ${p.stock} left</span>` : '';
}
function priceTag(p, s) {
  if (s && String(s.price_show) === '0') return `<span class="pr ask">Ask price</span>`;
  const off = pctOff(p.mrp, p.price); return `<span class="pr">${rs(p.price)}</span>${off ? ` <s>${rs(p.mrp)}</s> <span class="off">${off}% off</span>` : ''}`;
}
// festival sale display price: percent events show the real charged price on the card (cart maths applies the same %)
function salePriceFor(c, p) {
  const evs = (c && c.sales) || []; let best = null;
  for (const ev of evs) {
    if (ev.kind === 'flat') continue;
    const hit = ev.scope === 'category' ? p.category === ev.scope_ref : ev.scope === 'product' ? String(p.id) === String(ev.scope_ref) : true;
    if (!hit) continue;
    const pct = Math.min(100, Number(ev.value) || 0); if (!(pct > 0)) continue;
    const price = p.price - Math.round(p.price * pct / 100);
    if (!best || price < best.price) best = { price, pct, name: ev.name };
  }
  return best;
}
function priceTagSale(c, p) {
  if (String(c.s.price_show) === '0') return priceTag(p, c.s);
  const sp = salePriceFor(c, p);
  if (!sp) return priceTag(p, c.s);
  return `<span class="pr sale">${rs(sp.price)}</span> <s>${rs(p.price)}</s> <span class="off">Sale ${sp.pct}% off</span>`;
}
function pBadges(p) {
  const b = [];
  if (p.created_at && now() - p.created_at < 7 * 86400e3) b.push('<span class="pb new">New</span>');
  if (p.is_secondhand) b.push('<span class="pb used">Second-hand</span>');
  if (p.is_rental) b.push('<span class="pb rent">For rent</span>');
  if (p.preorder_on) b.push('<span class="pb pre">Pre-order</span>');
  if (p.wholesale_price > 0) b.push('<span class="pb wholesale">Wholesale</span>');
  const tg = String(p.tags || '').toLowerCase();
  if (tg.includes('limited')) b.push('<span class="pb">Limited</span>');
  if (tg.includes('mystery')) b.push('<span class="pb">Mystery box</span>');
  return b.length ? `<span class="pbs">${b.join('')}</span>` : '';
}
function starsHtml(avg, n) {
  if (!n) return '';
  const full = Math.round(avg);
  return `<span class="stars sm" aria-label="${avg} of 5 stars">${'★'.repeat(full)}<span>${'★'.repeat(5 - full)}</span></span> <small class="muted">(${n})</small>`;
}
function card(c, p, models = false) {
  const img = p.photos[0] ? `<img src="/img/${p.photos[0]}" alt="" loading="lazy" decoding="async" width="300" height="300">` : `<span class="noimg">${catIcon(c, p.category)}</span>`;
  const priceOn = String(c.s.price_show) !== '0';
  // quick add: "Add" on every in-stock card (becomes a − n + stepper once in the cart) without opening the product page; variant products open the page to choose
  // grocery/food cards use the /stepper.js ADD stepper (same cart storage as shop.js); other themes keep shop.js quick-add
  const useStepper = c.d && (c.d.theme === 'grocery' || c.d.theme === 'food');
  const qa = p.stock > 0 && priceOn && !(p.variants && p.variants.length)
    ? (useStepper ? `<div class="zstep" data-zstep="${p.id}" data-vid="0" data-max="${p.stock}" data-price="${r2(p.price)}"><button type="button" class="zadd" data-zinc aria-label="Add ${esc(p.name)} to cart" ${themeShopState(c).open ? '' : 'disabled'}>ADD</button></div>`
      : `<div class="qa" data-qa="${p.id}" data-max="${p.stock}" data-price="${r2(p.price)}"><button type="button" class="qadd" aria-label="Add ${esc(p.name)} to cart">Add</button></div>`)
    : (p.variants && p.variants.length && p.stock > 0 ? `<div class="qa"><a class="qadd" href="${c.base}/p/${p.id}-${esc(p.slug || 'item')}">Choose</a></div>` : '');
  const wish = String(c.s.wishlist_on) !== '0' ? `<button type="button" class="wishbtn" data-wish="${p.id}" aria-label="Save ${esc(p.name)} to wishlist">♥</button>` : '';
  const cmp = String(c.s.compare_on) !== '0' ? `<label class="cmpchk"><input type="checkbox" data-compare="${p.id}"> Compare</label>` : '';
  const emi = String(c.s.store_emi_on) === '1' && priceOn && p.price >= 1000 ? `<div class="tiny muted">EMI from ${rs(emiMonthly(p.price, Number(c.s.store_emi_rate) || 0, Math.min(24, Math.max(1, Number(c.s.store_emi_months) || 6))))}/month</div>` : '';
  // Zepio theme hooks: % OFF badge on the photo (styled only by the 3 theme files), one-line rating pill, food veg mark + dish line, grocery ₹-off line
  const off = priceOn ? pctOff(p.mrp, p.price) : 0;
  const rate = themeIsZepio(c) ? (p.rcount ? `<span class="rtpill">★ ${p.rating} <small>(${Number(p.rcount).toLocaleString('en-IN')})</small></span>` : '') : starsHtml(p.rating || 0, p.rcount || 0);
  const veg = c.d && c.d.theme === 'food' ? themeVegMark(p) : '';
  const cdesc = c.d && c.d.theme === 'food' && p.description ? `<div class="cdesc">${esc(String(p.description).replace(/\s+/g, ' ').slice(0, 90))}</div>` : '';
  const amtOff = c.d && c.d.theme === 'grocery' && off ? `<div class="amtoff">${rs(r2(p.mrp - p.price))} OFF</div>` : '';
  return `<div class="card${p.stock <= 0 ? ' oos' : ''}">${wish}<a class="clink" href="${c.base}/p/${p.id}-${esc(p.slug || 'item')}"><div class="ph">${img}${off ? `<span class="offbadge">${off}% OFF</span>` : ''}</div>${pBadges(p)}${veg}<div class="nm">${esc(p.name)}</div>${models && p.models ? `<div class="mdl">Fits: ${esc(p.models)}</div>` : ''}${rate}<div class="prrow">${priceTagSale(c, p)}</div>${amtOff}${cdesc}${p.is_rental && p.rental_price ? `<div class="tiny">Rent: ${rs(p.rental_price)}/day</div>` : ''}${emi}${stockNote(p, c.s)}</a>${qa}${cmp}</div>`;
}
const grid = (c, list, empty, models = false) => list.length ? `<div class="grid">${list.map((p) => card(c, p, models)).join('')}</div>` : `<div class="empty">${empty}</div>`;
async function attachRatings(DB, list) {
  if (!list.length) return list;
  const ids = list.map((p) => p.id);
  const { results } = await DB.prepare(`SELECT product_id, ROUND(AVG(stars),1) a, COUNT(*) n FROM reviews WHERE product_id IN (${ids.map(() => '?').join(',')}) AND status='shown' GROUP BY product_id`).bind(...ids).all();
  const map = Object.fromEntries(results.map((r) => [r.product_id, r]));
  for (const p of list) { p.rating = map[p.id] ? map[p.id].a : 0; p.rcount = map[p.id] ? map[p.id].n : 0; }
  return list;
}
async function pubList(DB, sid, where = '', args = [], limit = 60) {
  const { results } = await DB.prepare(`SELECT ${PUB_COLS} FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} ${where} ORDER BY updated_at DESC LIMIT ${limit}`).bind(sid, ...args).all();
  const list = results.map(pubProduct);
  for (const p of list) p.variants = await getVariants(DB, sid, p.id);
  try { const sold = (await DB.prepare(`SELECT product_id, SUM(qty) q FROM bill_items WHERE shop_id=? GROUP BY product_id`).bind(sid).all()).results; const sm = {}; for (const r of sold) sm[r.product_id] = r.q; for (const p of list) p.sold = sm[p.id] || 0; } catch (_) {}
  return themeAttachVeg(DB, await attachRatings(DB, list));
}
// the shop's real top deal (biggest real % OFF in stock) — hero copy always comes from live products, never invented
async function topDealOf(DB, sid) {
  try {
    const r = await DB.prepare(`SELECT id, slug, name, category, sell_price, mrp FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} AND mrp>sell_price AND sell_price>0 ORDER BY (mrp-sell_price)*1.0/mrp DESC LIMIT 1`).bind(sid).first();
    if (!r) return null;
    return { id: r.id, slug: r.slug, name: r.name, category: r.category, price: r.sell_price, off: pctOff(r.mrp, r.sell_price) };
  } catch (_) { return null; }
}
// Zepio home hero: fashion = full-bleed photo + overlay text, grocery = BIG SALE + category offer tiles, food = photo + kitchen rating card.
// Hero photo = first live banner, else the newest product photo. At most 2 extra queries, none per product.
async function themeHeroHtml(env, c, liveBanners, T) {
  const DB = env.DB; const t = c.d.theme;
  let img = liveBanners.length ? liveBanners[0].img : '';
  if (!img && t !== 'grocery') {
    try { const r = await DB.prepare(`SELECT photos FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} AND photos IS NOT NULL AND photos<>'[]' AND photos<>'' ORDER BY created_at DESC LIMIT 1`).bind(c.shop.id).first();
      if (r) { const ph = safeJson(r.photos, []); if (Array.isArray(ph) && ph[0]) img = Number(ph[0]) || ''; } } catch (_) {}
  }
  const im = img ? `<img class="zheroimg" src="/img/${img}" alt="" decoding="async" width="1200" height="700">` : '';
  if (t === 'fashion') {
    const kick = c.cats && c.cats.length ? c.cats[0].name : 'New season';
    const td = String(c.d.hero_headline || '').trim() ? null : await topDealOf(DB, c.shop.id);
    const head = td ? `Up to ${td.off}% OFF` : T.headline;
    const sub = td ? `${td.name} from ${rs(td.price)}` : T.sub;
    const href = td ? `${c.base}/p/${td.id}-${esc(td.slug || 'item')}` : '#new';
    return `<section class="thhero">${im}<div class="zov"><div class="zk">${esc(kick)} · New season</div><h1>${esc(head)}</h1><p>${esc(sub)}</p><a class="hcta" href="${href}">${esc(T.btn)}</a></div></section>`;
  }
  if (t === 'grocery') {
    let offs = {};
    try { const rows = (await DB.prepare(`SELECT category, MAX(CASE WHEN mrp>sell_price AND mrp>0 THEN CAST((mrp-sell_price)*100.0/mrp AS INTEGER) ELSE 0 END) mx FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} GROUP BY category`).bind(c.shop.id).all()).results; offs = Object.fromEntries(rows.map((r) => [r.category, r.mx || 0])); } catch (_) {}
    const promos = (c.cats || []).slice(0, 4).map((k) => `<a class="zpromo" href="${c.base}/c/${esc(k.slug)}">${offs[k.slug] ? `<span class="zoff">Up to <b>${offs[k.slug]}% OFF</b></span>` : ''}<span class="zpt">${esc(k.name)}</span>${k.photo ? `<img src="/img/${Number(k.photo)}" alt="" loading="lazy" width="300" height="160">` : `<span class="zpic">${esc(k.icon || '🛍️')}</span>`}</a>`).join('');
    return `<section class="thsale"><h1>${esc(T.sale)}</h1>${promos ? `<div class="zpromos">${promos}</div>` : ''}</section>`;
  }
  // food: one aggregate rating query for the whole shop
  let kr = { a: 0, n: 0 };
  try { const r = await DB.prepare(`SELECT ROUND(AVG(stars),1) a, COUNT(*) n FROM reviews WHERE shop_id=? AND status='shown'`).bind(c.shop.id).first(); if (r) kr = { a: r.a || 0, n: r.n || 0 }; } catch (_) {}
  const shopSt = themeShopState(c); const closed = !shopSt.open;
  const freeAbove = Number(c.s.ship_free_above) || 0;
  const catLine = (c.cats || []).slice(0, 3).map((k) => k.name).join(' · ');
  const promos = [];
  if (c.d.offer && (c.d.offer.title || c.d.offer.text)) promos.push(`<div class="zpromo2 zo">${esc(c.d.offer.title || 'Special offer')}<small>${esc(c.d.offer.text || '')}</small></div>`);
  if (freeAbove > 0) promos.push(`<div class="zpromo2 zg">Free Delivery<small>Above ${rs(freeAbove)}</small></div>`);
  return `<section class="thhero">${im}<div class="zov"><h1>${esc(T.headline)}</h1><p>${esc(T.sub)}</p></div></section><section class="thkcard"><div class="zkn">${esc(T.kname)}</div><div class="zkr">${kr.n ? `★ ${kr.a} (${Number(kr.n).toLocaleString('en-IN')} reviews)` : 'New kitchen — be our first reviewer'}${catLine ? ` · ${esc(catLine)}` : ''}</div><div class="zkr"><span class="${closed ? 'zclosed' : 'zopen'}">● ${closed ? 'Closed now' + (shopSt.opensAt ? ' · Opens at ' + esc(shopSt.opensAt) : '') : 'Open Now'}</span> · ${esc(T.delivery)}${freeAbove > 0 ? ` · <span class="zpill">Free delivery above ${rs(freeAbove)}</span>` : ''}</div>${T.knote ? `<div class="zkr">${esc(T.knote)}</div>` : ''}</section>${promos.length ? `<div class="zpromos2">${promos.join('')}</div>` : ''}`;
}
async function storeHome(env, c) {
  const DB = env.DB; const sid = c.shop.id; const d = c.d; const out = []; c.navActive = 'home';
  const sel = async (sql, ...a) => { const l = (await DB.prepare(`SELECT ${PUB_COLS} FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} ${sql}`).bind(sid, ...a).all()).results.map(pubProduct); for (const p of l) p.variants = await getVariants(DB, sid, p.id); return themeAttachVeg(DB, await attachRatings(DB, l)); };
  const todayStr = dayOf(now());
  const liveBanners = d.banners.filter((b) => (!b.from || b.from <= todayStr) && (!b.to || b.to >= todayStr));
  const hasBanner = d.sections.some((x) => x.id === 'banner' && x.on) && liveBanners.length;
  const zepio = themeIsZepio(c);
  if (zepio) out.push(await themeHeroHtml(env, c, liveBanners, themeTexts(c))); // the Zepio hero uses the first banner photo, so the slider below stays off for these themes
  else if (!hasBanner) {
    // polished default hero: the shop's real top deal, straight from live products (owner overrides it with a banner)
    const td = await topDealOf(DB, sid);
    const head = td ? `Up to ${td.off}% OFF` : c.s.shop_name;
    const sub = td ? `${td.name} from ${rs(td.price)} · Delivery all over India` : 'Best prices. Delivery all over India.';
    const href = td ? `${c.base}/p/${td.id}-${esc(td.slug || 'item')}` : '#new';
    out.push(`<section class="hero"><div class="hx"><h1>${esc(head)}</h1><p>${esc(sub)}</p><a class="hcta" href="${href}">Shop now</a></div></section>`);
  }
  const perks = [['truck', Number(c.s.ship_free_above) > 0 ? 'Free delivery above ₹' + Number(c.s.ship_free_above) : 'All India delivery']]; if (c.s.cod_on === '1') perks.push(['rupee', 'Cash on Delivery']); if (validUpiId(c.s.upi_id)) perks.push(['shield', 'Safe UPI payment']); perks.push(['star', 'Best price']);
  out.push(`<div class="tperks">${perks.map(([i, t]) => `<span>${svgI(i, 'pi')}${esc(t)}</span>`).join('')}</div>`);
  for (const sec of d.sections) {
    if (!sec.on) continue;
    if (sec.id === 'banner' && liveBanners.length && !zepio) out.push(`<section class="slider" aria-label="Offers">${liveBanners.map((b, i) => { const im = `<img src="/img/${b.img}" alt="Offer banner" ${i ? 'loading="lazy"' : ''} decoding="async" width="1200" height="500">`; return b.link ? `<a class="slide" href="${esc(b.link)}">${im}</a>` : `<div class="slide">${im}</div>`; }).join('')}</section>${liveBanners.length > 1 ? `<div class="dots">${liveBanners.map(() => '<i></i>').join('')}</div>` : ''}`);
    if (sec.id === 'cats') {
      const counts = Object.fromEntries((await DB.prepare(`SELECT category, COUNT(*) n FROM products WHERE shop_id=? AND active=1 AND deleted=0 AND ${SELLABLE_SQL} GROUP BY category`).bind(sid).all()).results.map((r) => [r.category, r.n]));
      out.push(`<h2 class="h">${d.theme === 'food' ? "What's on your mind?" : 'Shop by category'}</h2><div class="cats">${c.cats.map((k) => `<a href="${c.base}/c/${esc(k.slug)}">${k.photo ? `<img class="catph" src="/img/${Number(k.photo)}" alt="" loading="lazy" width="160" height="160">` : `<span class="ic">${esc(k.icon || '🛍️')}</span>`}<span>${esc(k.name)}</span>${counts[k.slug] ? `<small>${counts[k.slug]} items</small>` : ''}</a>`).join('')}</div>`);
    }
    if (sec.id === 'featured' && d.featured.length) { const l = await sel(`AND id IN (${d.featured.map(() => '?').join(',')})`, ...d.featured); l.sort((x, y) => d.featured.indexOf(x.id) - d.featured.indexOf(y.id)); if (String(c.s.featured_rotate) === '1' && l.length > 1) { const off = Math.floor(now() / 86400e3) % l.length; l.push(...l.splice(0, off)); } if (l.length) out.push(`<h2 class="h">Featured</h2>${grid(c, l, '')}`); }
    if (sec.id === 'new') { const nh = d.theme === 'food' ? 'Recommended for you' : d.theme === 'grocery' ? 'Trending Near You' : 'New arrivals'; const seeAll = zepio ? ` <a class="seeall" href="${c.base}/menu">See All ›</a>` : ''; out.push(`<h2 class="h" id="new">${nh}${seeAll}</h2>${grid(c, await sel(`ORDER BY (stock>0) DESC, created_at DESC LIMIT 20`), '<b>New products are coming soon.</b><br>Please check again in a little while.')}`); }
    if (sec.id === 'best') {
      const ids = (await DB.prepare(`SELECT product_id, SUM(qty) q FROM (SELECT i.product_id, i.qty FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.status='ok' AND b.deleted_at IS NULL
        UNION ALL SELECT i.product_id, i.qty FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.shop_id=? AND o.status<>'cancelled') WHERE product_id IS NOT NULL GROUP BY product_id ORDER BY q DESC LIMIT 8`).bind(sid, sid).all()).results.map((r) => r.product_id);
      if (ids.length) { const l = await sel(`AND id IN (${ids.map(() => '?').join(',')})`, ...ids); l.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id)); if (l.length) out.push(`<h2 class="h">Best sellers</h2>${grid(c, l, '')}`); }
    }
    if (sec.id === 'offer' && (d.offer.title || d.offer.text)) { const inner = `<b>${esc(d.offer.title)}</b>${d.offer.text ? `<span>${esc(d.offer.text)}</span>` : ''}`; out.push(d.offer.link ? `<a class="offer" href="${esc(d.offer.link)}">${inner}<span class="go">Shop now ›</span></a>` : `<div class="offer">${inner}</div>`); }
    if (sec.id === 'why' && d.why.some((w) => w.title)) out.push(`<h2 class="h">Why buy from us</h2><div class="why">${d.why.filter((w) => w.title).map((w) => `<div>${svgI(w.icon, 'wi')}<b>${esc(w.title)}</b><p>${esc(w.text)}</p></div>`).join('')}</div>`);
    if (sec.id === 'reviews' && d.reviews.length) out.push(`<h2 class="h">What customers say</h2><div class="revs">${d.reviews.map((r) => `<figure><div class="stars" aria-label="${r.stars} stars">${'★'.repeat(r.stars)}<span>${'★'.repeat(5 - r.stars)}</span></div><blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)}</figcaption></figure>`).join('')}</div>`);
    if (sec.id === 'deals') {
      const l = await sel(`AND mrp>sell_price AND stock>0 ORDER BY (mrp-sell_price)*1.0/mrp DESC LIMIT 12`);
      if (l.length) out.push(`<h2 class="h">🔥 Top deals</h2>${grid(c, await attachRatings(DB, l), '')}`);
    }
    if (sec.id === 'combos' && String(c.s.combo_on) !== '0') {
      const combos = (await DB.prepare(`SELECT * FROM combos WHERE shop_id=? AND active=1 ORDER BY id DESC LIMIT 6`).bind(sid).all()).results;
      if (combos.length) { const comboCards = []; for (const cb of combos) { let citems = []; try { citems = JSON.parse(cb.items_json || '[]'); } catch (_) {} const named = []; let comboOk = citems.length > 0; let normal = 0; for (const it of citems) { const p = await getProduct(DB, sid, it.product_id); if (!p || !p.active) { comboOk = false; break; } const vs = await getVariants(DB, sid, p.id); if (!sellableStock(p, vs)) { comboOk = false; break; } named.push({ id: p.id, name: p.name, qty: it.qty || 1, stock: p.stock, price: p.sell_price }); normal += p.sell_price * (it.qty || 1); } if (!comboOk) continue;
        const save = cb.price ? Math.max(0, r2(normal - cb.price)) : 0;
        comboCards.push(`<div class="box combo"><b>${esc(cb.name)}</b>${named.length ? `<p class="tiny">${named.map((x) => esc(x.name) + ' × ' + x.qty).join(' + ')}</p>` : ''}<p>${cb.price ? `Combo price <b>${rs(cb.price)}</b>${save > 0 ? ` <s>${rs(normal)}</s> <span class="off">Save ${rs(save)}</span>` : ''}` : ''}</p><div class="btnrow"><button type="button" class="btn" data-combo-add="${cb.id}" data-items="${esc(JSON.stringify(named.map((x) => ({ id: x.id, qty: x.qty, max: x.stock, price: x.price }))))}">Add combo to cart</button></div></div>`); }
        if (comboCards.length) out.push(`<h2 class="h">🎁 Combo deals</h2><div class="combos">${comboCards.join('')}</div>`); }
    }
    if (sec.id === 'secondhand' && String(c.s.secondhand_on) !== '0') {
      const l = await sel(`AND is_secondhand=1 ORDER BY updated_at DESC LIMIT 12`);
      if (l.length) out.push(`<h2 class="h">Second-hand deals</h2>${grid(c, await attachRatings(DB, l), '')}`);
    }
    if (sec.id === 'rentals' && String(c.s.rental_on) !== '0') {
      const l = await sel(`AND is_rental=1 ORDER BY updated_at DESC LIMIT 12`);
      if (l.length) out.push(`<h2 class="h">For rent</h2>${grid(c, await attachRatings(DB, l), '')}`);
    }
    if (sec.id === 'notice') {
      const notes = (await DB.prepare(`SELECT * FROM notices WHERE shop_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?) ORDER BY id DESC LIMIT 5`).bind(sid, now()).all()).results;
      if (notes.length) out.push(`<h2 class="h">📌 Notice board</h2>${notes.map((n) => `<div class="box notice"><b>${esc(n.title)}</b><p>${esc(n.body || '')}</p></div>`).join('')}`);
    }
    if (sec.id === 'poll') {
      const poll = await DB.prepare(`SELECT * FROM polls WHERE shop_id=? AND active=1 ORDER BY id DESC LIMIT 1`).bind(sid).first();
      if (poll) { const opts = safeJson(poll.options_json, []); const votes = (await DB.prepare(`SELECT choice, COUNT(*) n FROM poll_votes WHERE poll_id=? GROUP BY choice`).bind(poll.id).all()).results; const vm = Object.fromEntries(votes.map((v) => [v.choice, v.n])); const tot = votes.reduce((a, v) => a + v.n, 0) || 1;
        out.push(`<h2 class="h">📊 ${esc(poll.question)}</h2><div class="box poll" data-poll="${poll.id}">${opts.map((o, i) => `<button type="button" class="pollopt" data-pollopt="${i}">${esc(o)} <small>${Math.round((vm[i] || 0) / tot * 100)}%</small></button>`).join('')}<p class="tiny muted" data-pollmsg></p></div>`); }
    }
  }
  // live sales event / festival countdown (Steps 11/20/23)
  const ev = await activeSalesEvents(DB, sid);
  if (ev.length) out.unshift(`<div class="evbanner">${ev.map((e) => `<b>${esc(e.name)}</b>${e.value ? ` — ${e.kind === 'flat' ? rs(e.value) + ' off' : e.value + '% off'}` : ''}${e.ends_at ? ` <span data-countdown="${e.ends_at}">ends soon</span>` : ''}`).join('<br>')}</div>`);
  // real customer reviews + photo wall (Steps 11/25) when the review app is on
  if (appOnC(c, 'review-app') && String(c.s.reviews_on) !== '0') {
    const revs = (await DB.prepare(`SELECT r.*, p.name pname FROM reviews r JOIN products p ON p.id=r.product_id WHERE r.shop_id=? AND r.status='shown' ORDER BY r.id DESC LIMIT 6`).bind(sid).all()).results;
    if (revs.length) out.push(`<h2 class="h">⭐ Customer reviews</h2><div class="revs">${revs.map((r) => `<figure>${r.photo_id ? `<img src="/img/${r.photo_id}" alt="" loading="lazy" width="300" height="300">` : ''}<div class="stars">${'★'.repeat(r.stars)}<span>${'★'.repeat(5 - r.stars)}</span></div><blockquote>${esc(r.text || '')}</blockquote><figcaption>${esc(r.name || 'Customer')} · ${esc(r.pname)}</figcaption></figure>`).join('')}</div>`);
  }
  // Instagram feed (App Store) from owner-added post links
  if (appOnC(c, 'instagram-feed') && c.s.ig_posts) {
    const links = String(c.s.ig_posts).split(/[\s,]+/).filter((x) => /^https:\/\/(www\.)?instagram\.com\//.test(x)).slice(0, 6);
    if (links.length) out.push(`<h2 class="h">📸 On Instagram</h2><div class="igfeed">${links.map((l) => `<a class="igcard" href="${esc(l)}" rel="noopener" target="_blank">View post on Instagram ›</a>`).join('')}</div>${c.s.ig_handle ? `<p class="tiny center"><a href="https://instagram.com/${esc(String(c.s.ig_handle).replace('@', ''))}" rel="noopener">@${esc(String(c.s.ig_handle).replace('@', ''))}</a></p>` : ''}`);
  }
  // Order tracking lives on the Account page and /track — not on Home (owner decision 2026-12-09)
  if (String(c.s.spin_on) === '1') out.push(`<section class="box spinbox"><h2 class="h2">🎡 Lucky Spin</h2><p class="tiny muted">Spin and win ${esc(c.s.coin_name || 'Bcoin')} or a coupon. One free spin every day.</p><div id="spinBox"><input id="spinPhone" inputmode="numeric" maxlength="14" placeholder="Your mobile number" aria-label="Mobile number for spin"><button type="button" class="btn" id="spinBtn">Spin now</button><p id="spinMsg" class="tiny"></p></div></section>`);
  if (String(c.s.group_order_on) === '1') out.push(`<section class="box"><h2 class="h2">👥 Group order</h2><p class="tiny muted">Order together with friends and get ${Number(c.s.group_discount_pct) || 0}% off when the group reaches the target.</p><p><a class="btn sec" href="${c.base}/checkout?group=1">Start a group order</a></p></section>`);
  out.push(`<section class="box"><h2 class="h2">🎫 Smart Queue</h2><p class="tiny muted">Visiting the shop? Take a token and wait comfortably — we will call your number.</p><form id="queueForm" class="stack"><label>Your name<input name="name" maxlength="60" autocomplete="name"></label><label>Mobile number<input name="phone" inputmode="numeric" maxlength="14" autocomplete="tel"></label><p class="tiny" data-msg></p><button class="btn sec">Take token</button></form></section>`);
  return html(spage(c, { title: c.s.seo_title || '', desc: c.s.seo_desc || '', body: shell(c, out.join('')) }));
}
async function storePage(env, c, id) {
  const t = PAGES.find((p) => p[0] === id); const text = t && c.s['page_' + id]; if (!text) return notFound();
  return html(spage(c, { title: t[1], body: shell(c, `<p class="crumb"><a href="${c.base}">Home</a> › ${esc(t[1])}</p><article class="box prose"><h1 class="h">${esc(t[1])}</h1>${pageHtml(text)}</article>`) }));
}
function themeResponse(c, req) {
  const body = themeCss(c.d); const etag = '"t' + c.dv + '"'; const h = { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', etag };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: headers(h) });
  return new Response(body, { headers: headers(h) });
}
function filterBar(c, url, action) {
  const q = url ? url.searchParams : new URLSearchParams();
  const v = (k) => esc(q.get(k) || '');
  const vegSel = c.d && c.d.theme === 'food' ? `<label>Type<select name="veg"><option value="">All</option><option value="1"${q.get('veg') === '1' ? ' selected' : ''}>● Veg only</option><option value="0"${q.get('veg') === '0' ? ' selected' : ''}>▲ Non-veg</option></select></label>` : '';
  return `<form class="fbar" method="get" action="${action}">${q.get('q') ? `<input type="hidden" name="q" value="${v('q')}">` : ''}<label>Min ₹<input name="min" inputmode="numeric" value="${v('min')}" placeholder="0"></label><label>Max ₹<input name="max" inputmode="numeric" value="${v('max')}" placeholder="Any"></label>${vegSel}<label>Rating<select name="minrating"><option value="">Any</option>${[4, 3, 2].map((r) => `<option value="${r}"${q.get('minrating') === String(r) ? ' selected' : ''}>${r}★ &amp; up</option>`).join('')}</select></label><label>Sort<select name="sort">${[['new', 'Newest'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['sales', 'Best selling'], ['rating', 'Top rated']].map(([x, t]) => `<option value="${x}"${q.get('sort') === x ? ' selected' : ''}>${t}</option>`).join('')}</select></label><button class="btn sm">Apply</button></form>`;
}
function applyFilters(list, url) {
  if (!url) return list;
  const min = Number(url.searchParams.get('min')) || 0, max = Number(url.searchParams.get('max')) || 0, mr = Number(url.searchParams.get('minrating')) || 0, sort = url.searchParams.get('sort') || 'new';
  const vegRaw = url.searchParams.get('veg');
  const veg = vegRaw === '1' || vegRaw === 'veg' ? 'veg' : vegRaw === '0' || vegRaw === 'nonveg' ? 'nonveg' : '';
  let out = list.filter((p) => (!min || p.price >= min) && (!max || p.price <= max) && (!mr || (p.rating || 0) >= mr) && (!veg || themeVegKind(p) === veg));
  if (sort === 'price-asc') out = [...out].sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') out = [...out].sort((a, b) => b.price - a.price);
  else if (sort === 'rating') out = [...out].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  else if (sort === 'sales') out = [...out].sort((a, b) => (b.sold || 0) - (a.sold || 0));
  return out;
}
async function catPage(env, c, slug, url) {
  const k = c.cats.find((x) => x.slug === slug); if (!k) return notFound(); c.navActive = 'cats';
  let list = await pubList(env.DB, c.shop.id, 'AND category=?', [slug], 200);
  list = applyFilters(list, url);
  return html(spage(c, { title: k.name, bodyClass: 'catp', body: shell(c, `<p class="crumb"><a href="${c.base}">Home</a> › ${esc(k.name)}</p><h1 class="h">${esc(k.name)}</h1>${filterBar(c, url, `${c.base}/c/${esc(slug)}`)}${grid(c, list, `No products here yet. <a href="${c.base}">See all products</a>`)}`) }));
}
async function searchPage(env, c, url) { c.navActive = 'search';
  const q = str(url.searchParams.get('q'), 60); const words = q.toLowerCase().split(/\s+/).filter((w) => searchKey(w)).slice(0, 5);
  // every word must match the name or one of the supported models ("narzo 30" finds "Glass 6.5" listed for Narzo 30)
  let list = words.length ? await pubList(env.DB, c.shop.id, words.map(() => `AND (LOWER(name) LIKE ? OR barcode=? OR ${keyExpr('name')} LIKE ? OR ${keyExpr('supported_models')} LIKE ?)`).join(' '), words.flatMap((w) => ['%' + w + '%', w, '%' + searchKey(w) + '%', '%' + searchKey(w) + '%']), 100) : [];
  list = applyFilters(list, url);
  return html(spage(c, { title: q ? 'Search: ' + q : 'Search', noindex: true, body: shell(c, `<h1 class="h">${q ? `Results for “${esc(q)}”` : 'Search'}</h1>${words.length ? filterBar(c, url, `${c.base}/search`) : ''}${grid(c, list, q ? 'Nothing found. Try a shorter word, like “cable” or “cover”.' : 'Type what you want in the search box.', true)}`, q) }));
}
async function productPage(env, c, id, url, req) {
  c.navActive = '';
  const DB = env.DB; const r = await DB.prepare(`SELECT ${PUB_COLS}, active, description, veg FROM products WHERE id=? AND shop_id=? AND deleted=0`).bind(id, c.shop.id).first();
  if (!r || !r.active) return notFound();
  const p = pubProduct(r); p.veg = r.veg === undefined ? null : r.veg; const s = c.s; const k = c.cats.find((x) => x.slug === p.category);
  const variants = await getVariants(DB, c.shop.id, id);
  const priceOn = String(s.price_show) !== '0';
  // price test (Step 25): stable per-visitor A/B by cookie; view recorded, order records the conversion
  let testPrice = null, pt = null;
  const test = await DB.prepare(`SELECT * FROM price_tests WHERE shop_id=? AND product_id=? AND active=1 ORDER BY id DESC LIMIT 1`).bind(c.shop.id, id).first();
  if (test && !variants.length) {
    const ck = req ? (cookieOf(req, 'dk_pts') || '') : '';
    const bucket = ck ? (hash32(ck + ':' + test.id) % 2) : 0;
    pt = { id: test.id, v: bucket ? 'b' : 'a' };
    testPrice = bucket ? test.price_b : test.price_a;
    await DB.prepare(`UPDATE price_tests SET ${bucket ? 'views_b' : 'views_a'}=${bucket ? 'views_b' : 'views_a'}+1 WHERE id=?`).bind(test.id).run();
  }
  const price = testPrice != null ? testPrice : p.price;
  const photos = p.photos.length ? `<div class="gal">${p.photos.map((ph, i) => `<img src="/img/${ph}" alt="${esc(p.name)} photo ${i + 1}" ${i ? 'loading="lazy"' : ''} width="600" height="600">`).join('')}</div>${p.photos.length > 1 ? `<p class="tiny center muted">Swipe for more photos (${p.photos.length})</p>` : ''}`
    : `<div class="gal"><span class="noimg big">${catIcon(c, p.category)}</span></div>`;
  const wa = cleanPhone(s.whatsapp);
  const vSel = variants.length ? `<div class="vsel" role="radiogroup" aria-label="Choose option"><b>Choose:</b><div class="vopts">${variants.map((v, i) => `<button type="button" class="vopt${v.stock <= 0 ? ' oos' : ''}" data-variant="${v.id}" data-vprice="${r2(v.price)}" data-vstock="${v.stock}" ${v.stock <= 0 ? 'disabled' : ''} aria-pressed="false">${esc(v.name)}${v.stock > 0 ? '' : ' (out)'}<small>${rs(v.price)}</small></button>`).join('')}</div></div>` : '';
  const stockNow = variants.length ? Math.max(...variants.map((v) => v.stock)) : p.stock;
  const buy = stockNow > 0 && priceOn ? `<div class="qtyrow"><button type="button" class="qb" data-q="-1" aria-label="Less">−</button><input id="qty" type="number" inputmode="numeric" min="1" max="${stockNow}" value="1" aria-label="Quantity"><button type="button" class="qb" data-q="1" aria-label="More">+</button></div>
${p.is_rental ? `<label class="rentdays">Rent for <input id="rentDays" type="number" min="1" max="90" value="1" inputmode="numeric"> day(s) · ${rs(p.rental_price)}/day</label>` : ''}
<div class="btns"><button class="btn sec" id="addCart" data-id="${p.id}" data-max="${stockNow}" data-price="${r2(price)}" data-pt="${pt ? pt.id + ':' + pt.v : ''}">Add to cart</button><button class="btn" id="buyNow" data-id="${p.id}" data-max="${stockNow}" data-price="${r2(price)}" data-pt="${pt ? pt.id + ':' + pt.v : ''}">Buy now</button>${appOnC(c, 'quick-buy') ? `<button class="btn gold" id="quickBuy" data-id="${p.id}">⚡ Quick buy</button>` : ''}</div>`
    : (stockNow <= 0 && !p.preorder_on ? `<p class="st out big">Out of stock</p>` : (p.preorder_on && priceOn ? `<p class="note">This item is on pre-order${p.preorder_price ? ` at ${rs(p.preorder_price)}` : ''}. Order now, we will deliver when stock comes.</p><div class="btns"><button class="btn" id="buyNow" data-id="${p.id}" data-max="99" data-price="${r2(p.preorder_price || price)}">Pre-order now</button></div>` : `<p class="note">Price on request — ask us on WhatsApp.</p>`));
  const alerts = `<div class="alerts">
${String(s.wishlist_on) !== '0' ? `<button type="button" class="btn sec sm" data-wish="${p.id}">♥ Wishlist</button>` : ''}
${String(s.compare_on) !== '0' ? `<label class="cmpchk"><input type="checkbox" data-compare="${p.id}"> Compare</label>` : ''}
<button type="button" class="btn sec sm" data-alert="price" data-pid="${p.id}">🔔 Price drop alert</button>
${stockNow <= 0 ? `<button type="button" class="btn sec sm" data-alert="stock" data-pid="${p.id}">🔔 Tell me when back</button>` : ''}
<button type="button" class="btn sec sm" data-share>Share</button></div>
<form id="alertForm" class="stack" hidden><label>Your mobile number<input name="phone" inputmode="numeric" maxlength="14" required></label><p class="tiny" data-alertmsg></p><button class="btn sec">Save alert</button></form>`;
  const revs = appOnC(c, 'review-app') && String(s.reviews_on) !== '0' ? (await DB.prepare(`SELECT * FROM reviews WHERE shop_id=? AND product_id=? AND status='shown' ORDER BY id DESC LIMIT 20`).bind(c.shop.id, id).all()).results : [];
  const rAvg = revs.length ? Math.round(revs.reduce((a, x) => a + x.stars, 0) / revs.length * 10) / 10 : 0;
  const qna = String(s.qna_on) !== '0' ? (await DB.prepare(`SELECT * FROM product_qna WHERE shop_id=? AND product_id=? ORDER BY id DESC LIMIT 20`).bind(c.shop.id, id).all()).results : [];
  const emi = String(s.store_emi_on) === '1' && priceOn && price >= 1000 ? `<p class="tiny">💳 EMI from ${rs(emiMonthly(price, Number(s.store_emi_rate) || 0, Math.min(24, Math.max(1, Number(s.store_emi_months) || 6))))}/month × ${Math.min(24, Math.max(1, Number(s.store_emi_months) || 6))}</p>` : '';
  const jsonld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: (r.description || '').slice(0, 300), sku: p.sku || undefined, offers: { '@type': 'Offer', priceCurrency: 'INR', price, availability: stockNow > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: (url ? url.origin : '') + c.base + '/p/' + p.id }, aggregateRating: revs.length ? { '@type': 'AggregateRating', ratingValue: rAvg, reviewCount: revs.length } : undefined }).replace(/</g, '\\u003c');
  const body = `<p class="crumb"><a href="${c.base}">Home</a> › <a href="${c.base}/c/${esc(p.category)}">${esc(k ? k.name : 'Others')}</a></p><div class="pd">${photos}<div class="info"><h1>${esc(p.name)}</h1>${c.d && c.d.theme === 'food' ? themeVegMark(p) : ''}${pBadges(p)}${starsHtml(rAvg, revs.length)}
<div class="bigprice" id="bigPrice">${price === p.price ? priceTagSale(c, p) : priceTag({ ...p, price }, s)}</div>${p.mrp && p.mrp > price ? `<p class="tiny muted">MRP ${rs(p.mrp)} (incl. of all taxes) · You save ${rs(p.mrp - price)}</p>` : ''}
${p.wholesale_price > 0 ? `<p class="tiny">📦 Wholesale: ${rs(p.wholesale_price)} each for ${p.wholesale_min || 10}+ pieces</p>` : ''}${emi}${stockNote(p, s)}${vSel}${themeCoinNote(s, price, priceOn)}${buy}${alerts}
<ul class="perks"><li>🚚 Delivery all over India${Number(s.delivery_eta_days) ? ` · about ${Number(s.delivery_eta_days)} days` : ''}</li>${themeIsZepio(c) && c.d.theme !== 'fashion' ? `<li>⚡ ${esc(themeTexts(c).delivery)}</li>` : ''}${validUpiId(s.upi_id) ? '<li>📲 Pay by UPI</li>' : ''}${s.cod_on === '1' ? '<li>💵 Cash on Delivery available</li>' : ''}${String(s.return_on) !== '0' ? `<li>↩ Easy return within ${Number(s.return_days) || 7} days</li>` : ''}${p.warranty_months ? `<li>🛡 ${p.warranty_months} months warranty</li>` : ''}</ul>
${p.video_url ? `<p><a class="btn sec" href="${esc(p.video_url)}" rel="noopener" target="_blank">▶ Watch product video</a></p>` : ''}
${r.description ? `<h2 class="h2">Details</h2><div class="desc">${esc(r.description).replace(/\n/g, '<br>')}</div>` : ''}
${p.care_guide ? `<h2 class="h2">Care guide</h2><div class="desc">${esc(p.care_guide).replace(/\n/g, '<br>')}</div>` : ''}
${p.size_chart ? `<h2 class="h2">Size chart</h2>${/^img:\d+$/.test(p.size_chart.trim()) ? `<img src="/img/${p.size_chart.trim().slice(4)}" alt="Size guide for ${esc(p.name)}" loading="lazy" style="max-width:100%">` : `<div class="desc">${esc(p.size_chart).replace(/\n/g, '<br>')}</div>`}<form id="sizeForm" class="stack"><div class="two"><label>Your height (cm)<input name="h" type="number" min="80" max="220"></label><label>Weight (kg)<input name="w" type="number" min="20" max="200"></label></div><button class="btn sec">Suggest my size</button><p class="tiny" data-sizemsg></p></form>` : ''}${String(p.tags || '').toLowerCase().includes('before-after') && p.photos.length >= 2 ? `<h2 class="h2">Before / After</h2><div class="ba"><figure><img src="/img/${p.photos[0]}" alt="Before: ${esc(p.name)}" loading="lazy"><figcaption>Before</figcaption></figure><figure><img src="/img/${p.photos[1]}" alt="After: ${esc(p.name)}" loading="lazy"><figcaption>After</figcaption></figure></div>` : ''}
${p.subscribe_on ? `<p class="tiny">🔁 Monthly subscription available — choose it at checkout and never run out.</p>` : ''}
${p.authentic_code ? `<div class="authbox"><b>✔ Genuine product</b><p class="tiny">Scan to verify: <a href="${c.base}/verify/${esc(p.authentic_code)}">${esc(p.authentic_code)}</a></p><div class="qr sm">${qrSvg((url ? url.origin : '') + c.base + '/verify/' + p.authentic_code)}</div></div>` : ''}
${wa ? `<p><a class="wa" href="https://wa.me/91${wa}?text=${encodeURIComponent('Hi, I want to ask about: ' + p.name)}" rel="noopener">💬 Ask on WhatsApp</a></p>` : ''}
${String(s.chat_on) !== '0' && appOnC(c, 'live-chat') ? `<div class="chatbox" data-chat data-pid="${p.id}"><h2 class="h2">Chat with shop</h2><div class="chatmsgs" data-chatmsgs></div><form data-chatform class="stack"><input name="name" placeholder="Your name" maxlength="60"><input name="phone" placeholder="Mobile number" inputmode="numeric" maxlength="14"><div class="chatrow"><input name="text" placeholder="Write your question…" maxlength="500" required><button class="btn sec">Send</button></div></form></div>` : ''}
</div></div>
${appOnC(c, 'review-app') && String(s.reviews_on) !== '0' ? `<section class="box"><h2 class="h2">Customer reviews ${revs.length ? `(${revs.length})` : ''}</h2>${revs.length ? revs.map((rv) => `<div class="rev">${rv.photo_id ? `<img src="/img/${rv.photo_id}" alt="" loading="lazy" width="120" height="120">` : ''}<div><div class="stars">${'★'.repeat(rv.stars)}<span>${'★'.repeat(5 - rv.stars)}</span></div><b>${esc(rv.name || 'Customer')}</b><p>${esc(rv.text || '')}</p>${rv.reply ? `<p class="tiny muted">Shop reply: ${esc(rv.reply)}</p>` : ''}<button type="button" class="link" data-helpful="${rv.id}">Helpful (${rv.helpful || 0})</button></div></div>`).join('') : '<p class="muted">No reviews yet. Be the first!</p>'}
<form id="reviewForm" class="stack" data-pid="${p.id}"><h3 class="h2">Write a review</h3><label>Your name<input name="name" maxlength="60"></label><label>Mobile number<input name="phone" inputmode="numeric" maxlength="14"></label><label>Rating<select name="rating"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label><label>Review<textarea name="text" maxlength="1000" rows="3"></textarea></label><label>Add a photo (optional)<input type="file" name="photo" accept="image/*"></label><p class="tiny" data-revmsg></p><button class="btn sec">Send review</button></form></section>` : ''}
${String(s.qna_on) !== '0' ? `<section class="box"><h2 class="h2">Questions & answers</h2>${qna.length ? qna.map((q) => `<div class="qa-item"><b>Q: ${esc(q.question)}</b>${q.answer ? `<p>A: ${esc(q.answer)}</p>` : '<p class="tiny muted">Waiting for shop answer</p>'}</div>`).join('') : '<p class="muted">No questions yet.</p>'}
<form id="qnaForm" class="stack" data-pid="${p.id}"><label>Your name<input name="name" maxlength="60"></label><label>Your question<input name="question" maxlength="300" required></label><p class="tiny" data-qnamsg></p><button class="btn sec">Ask question</button></form></section>` : ''}
<section class="box"><h2 class="h2">You may also like</h2><div data-similar="${p.id}">${grid(c, await pubList(DB, c.shop.id, 'AND category=? AND id<>?', [p.category, id], 8), 'More products coming soon.')}</div></section>`;
  return html(spage(c, { title: p.name, desc: `${p.name} at ${rs(price)}. Delivery all over India.`, bodyClass: 'pp', head: `<script type="application/ld+json">${jsonld}</script><meta property="og:title" content="${esc(p.name)}"><meta property="og:type" content="product">${p.photos[0] ? `<meta property="og:image" content="/img/${p.photos[0]}">` : ''}`, body: shell(c, body) }));
}
function cartPage(c) { c.navActive = 'cart'; return html(spage(c, { title: 'Cart', noindex: true, bodyClass: 'pp', body: shell(c, `<h1 class="h">Your cart</h1>${c.onecart_on && c.siblings.length > 1 ? `<p class="note">One cart for all our businesses — <a href="${c.base}/cart-all">see the combined cart</a>.</p>` : ''}${String(c.s.free_bar_on) !== '0' && Number(c.s.ship_free_above) > 0 ? `<div class="fdbar" data-fdbar data-free="${r2(c.s.ship_free_above)}"><p class="fdt" data-fdt>Add ${rs(c.s.ship_free_above)} more for FREE delivery</p><div class="fdtrack"><div class="fdfill" data-fdfill style="width:0%"></div></div></div>` : ''}<div id="cart" data-page="cart"><p class="muted">Loading…</p></div>`) })); }
async function cartAllPage(env, c) {
  const DB = env.DB;
  const shops = [];
  for (const x of c.siblings) { const sh = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(x.id).first(); const s = await shopSettings(DB, sh); shops.push({ id: x.id, slug: x.slug, name: s.shop_name, base: '/s/' + x.slug }); }
  const body = `<h1 class="h">Your cart — all businesses</h1><p class="tiny muted">Items are grouped by business. One checkout, one payment where possible; each business packs its own order.</p><div id="cartAll" data-shops="${esc(JSON.stringify(shops))}"><p class="muted">Loading…</p></div>`;
  return html(spage(c, { title: 'Cart', noindex: true, bodyClass: 'pp', body: shell(c, body) }));
}
async function checkoutPage(env, c, url) {
  const DB = env.DB; const s = c.s; const upi = validUpiId(s.upi_id), cod = s.cod_on === '1';
  const gw = payReady(s) ? payMethodOf(s) : '';
  const rzp = appOnC(c, 'payment-gateway') && String(s.rzp_on) === '1' && s.rzp_key_id;
  if (String(s.vacation_on) === '1') return html(spage(c, { title: 'Checkout', noindex: true, body: shell(c, `<div class="empty"><b>🌴 ${esc(s.vacation_note || 'We are on a short break.')}</b><br>Ordering will open again soon.</div>`) }));
  if (!themeShopState(c).open) { const st = themeShopState(c); return html(spage(c, { title: 'Checkout', noindex: true, body: shell(c, `<div class="empty"><b>🔴 Shop is closed now${st.opensAt ? ' · Opens at ' + esc(st.opensAt) : ''}${s.shop_status_note ? ' — ' + esc(s.shop_status_note) : ''}.</b><br>Please order when we open again. You can still browse the store.</div>`) })); }
  if (!upi && !cod && !rzp) return html(spage(c, { title: 'Checkout', noindex: true, body: shell(c, `<div class="empty"><b>Online ordering is not open yet.</b>${cleanPhone(s.whatsapp) ? `<br><a class="wa" href="https://wa.me/91${cleanPhone(s.whatsapp)}">Order on WhatsApp</a>` : ''}</div>`) }));
  if (String(s.guest_order_on) === '0' && !c.customer) return html(spage(c, { title: 'Checkout', noindex: true, body: shell(c, `<div class="empty"><b>Please login to order.</b><br><a class="btn" href="${c.base}/account">Login / Register</a></div>`) }));
  const f = (n, label, attrs, val = '') => `<label>${label}<input name="${n}" ${attrs} value="${esc(val)}"></label>`;
  const cust = c.customer;
  const addrs = cust ? (await DB.prepare(`SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC, id DESC`).bind(cust.id).all()).results : [];
  const def = addrs[0] || {};
  const slotOpts = String(s.delivery_slot_on) === '1' ? await slotOptions(DB, c.shop.id, s) : [];
  const days = safeJson(s.delivery_days, [0, 1, 2, 3, 4, 5, 6]);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const coinName = s.coin_name || 'Bcoin';
  const groupMode = url && url.searchParams.get('group') === '1';
  const body = `<h1 class="h">Checkout</h1><form id="checkout" class="stack box" novalidate data-ship="${r2(s.ship_flat)}" data-free="${r2(s.ship_free_above)}" data-cod="${r2(s.cod_fee)}" data-minorder="${r2(s.min_order)}" data-codpartial="${String(s.cod_partial_on) === '1' ? Number(s.cod_partial_pct) || 20 : 0}" data-zones="${esc(s.delivery_zones || '')}" data-coinvalue="${Number(s.coin_value) || 0.5}" data-coinmax="${Number(s.coins_max_pct) || 50}" data-coinmin="${Number(s.coins_min_redeem) || 20}">
${String(s.free_bar_on) !== '0' && Number(s.ship_free_above) > 0 ? `<div class="fdbar" data-fdbar data-free="${r2(s.ship_free_above)}"><p class="fdt" data-fdt>Add ${rs(s.ship_free_above)} more for FREE delivery</p><div class="fdtrack"><div class="fdfill" data-fdfill style="width:0%"></div></div></div>` : ''}
<div id="sum" class="sum"></div>
<div class="cpn"><label>Coupon code (if you have one)<span class="cpnrow"><input id="cpncode" placeholder="e.g. EID10" maxlength="20" autocomplete="off"><button type="button" class="btn sec" id="cpnapply">Apply</button></span></label><p id="cpnmsg" class="tiny" hidden></p><p class="tiny muted">Best offer (coupon / combo / sale) is applied automatically.</p></div>
${String(s.coins_on) !== '0' ? `<div class="coinbox"><label>Use ${esc(coinName)} <span class="tiny muted">(balance shows after you enter your mobile number)</span><span class="cpnrow"><input id="coinUse" type="number" min="0" step="1" placeholder="0"><button type="button" class="btn sec" id="coinMax">Use max</button></span></label><p id="coinMsg" class="tiny"></p></div>` : ''}
<div class="two"><label>Gift card code<input id="giftCode" maxlength="30" placeholder="Optional"></label><label>Use wallet balance (₹)<input id="walletUse" type="number" min="0" step="1" placeholder="0"></label></div>
<h2 class="h2">Delivery address</h2>
${addrs.length ? `<label>Saved address<select id="savedAddr"><option value="">Type a new address</option>${addrs.map((a) => `<option value="${a.id}" data-json="${esc(JSON.stringify(a))}">${esc(a.label)} — ${esc(a.address)}, ${esc(a.city)} ${esc(a.pin)}</option>`).join('')}</select></label>` : ''}
${f('name', 'Full name', 'required maxlength="80" autocomplete="name"', cust ? cust.name : def.name || '')}
${f('phone', 'Mobile number (10 digits)', 'required inputmode="numeric" maxlength="14" autocomplete="tel"', cust ? cust.phone : def.phone || '')}
<label>Full address (house no., street, village/area)<textarea name="address" required maxlength="300" rows="3" autocomplete="street-address">${esc(def.address || '')}</textarea></label>
${f('landmark', 'Landmark (optional)', 'maxlength="100"', def.landmark || '')}
<div class="two">${f('city', 'City / Town', 'required maxlength="60" autocomplete="address-level2"', def.city || '')}${f('pin', 'PIN code', 'required inputmode="numeric" maxlength="6" autocomplete="postal-code"', def.pin || '')}</div>
<label>State<select name="state" required><option value="">Choose state</option>${STATES.map((x) => `<option ${def.state === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
<p><button type="button" class="btn sec sm" id="geoBtn">📍 Use my location (map pin)</button> <span class="tiny muted" id="geoMsg"></span></p><input type="hidden" name="lat"><input type="hidden" name="lng">
${String(s.home_delivery_on) !== '0' ? '' : '<p class="note">Home delivery is off — pickup from shop only.</p>'}
${String(s.pickup_on) === '1' ? `<label class="opt"><input type="checkbox" id="pickupChk"> <span><b>Pick up from shop</b><small>No delivery charge; you get a pickup token</small></span></label>` : ''}
${slotOpts.length ? `<label>Delivery time slot<select name="slot"><option value="">Any time</option>${slotOpts.map((x) => `<option value="${esc(x.date)}|${esc(x.label)}">${esc(x.dayLabel)} · ${esc(x.label)}${x.left !== null ? ` (${x.left} left)` : ''}</option>`).join('')}</select></label>` : ''}
<label>Delivery date (optional)<input type="date" name="delivery_date" min="${dayOf(now())}"></label><p class="tiny muted">Delivery days: ${days.map((d) => dayNames[d]).join(', ')}</p>
<label>Delivery instruction (optional)<input name="instruction" maxlength="200" placeholder="e.g. Call before coming"></label>
<label>Gift message (optional)<input name="gift_message" maxlength="200" placeholder="Message for the receiver"></label><label class="chk"><input type="checkbox" name="gift_hide_sender" value="1"> Hide my name from the receiver (gift)</label>
<details class="moreopts"><summary>More options</summary>
<label class="opt"><input type="checkbox" id="subChk"> <span><b>Monthly subscription</b><small>Same order every month; we remind you before sending</small></span></label>
<label>Subscription every (days)<input type="number" id="subDays" min="7" max="90" value="30"></label>
${String(s.emergency_priority_on) === '1' ? `<label class="opt"><input type="checkbox" id="urgentChk"> <span><b>Emergency / urgent order</b><small>We pack this first</small></span></label>` : ''}
<label>Exchange old product (optional)<input id="exName" maxlength="80" placeholder="Old product name"><input id="exValue" type="number" min="0" placeholder="Expected value ₹"></label>
<label>Order by photo (optional)<input type="file" id="orderPhoto" accept="image/*"></label>
${String(s.price_negotiate_on) === '1' ? `<label>Your price offer for the full order (₹, optional)<input type="number" id="negoPrice" min="1" placeholder="Shop will accept or reject"></label>` : ''}
${String(s.group_order_on) === '1' ? `<label class="opt"><input type="checkbox" id="groupChk" ${groupMode ? 'checked' : ''}> <span><b>Start a group order</b><small>Share the link; ${Number(s.group_discount_pct) || 0}% off when the group target is reached</small></span></label><label>Join a group (code)<input id="groupCode" maxlength="16" placeholder="Group code from a friend"></label>` : ''}
</details>
<h2 class="h2">Payment</h2><div class="pay">
${upi ? `<label class="opt"><input type="radio" name="pay" value="upi" checked> <span><b>UPI</b> (PhonePe, Google Pay, Paytm, BHIM…)<small>${gw ? 'Pay online — confirms automatically, no UTR needed' : 'Pay after placing the order'}</small></span></label>` : ''}
${gw === 'phonepe' ? `<label class="opt"><input type="radio" name="pay" value="phonepe"> <span><b>PhonePe Gateway</b><small>UPI, cards, netbanking — auto confirms</small></span></label>` : ''}
${gw === 'paytm' ? `<label class="opt"><input type="radio" name="pay" value="paytm"> <span><b>Paytm Gateway</b><small>UPI, cards, netbanking — auto confirms</small></span></label>` : ''}
${rzp ? `<label class="opt"><input type="radio" name="pay" value="razorpay" ${upi ? '' : 'checked'}> <span><b>Card / Netbanking / UPI</b><small>Secure payment by Razorpay</small></span></label>` : ''}
${cod ? `<label class="opt"><input type="radio" name="pay" value="cod" ${upi || rzp ? '' : 'checked'}> <span><b>Cash on Delivery</b>${r2(s.cod_fee) > 0 ? `<small>Extra ${rs(s.cod_fee)} for COD</small>` : '<small>Pay when you get the parcel</small>'}${String(s.cod_partial_on) === '1' ? `<small>Pay ${Number(s.cod_partial_pct) || 20}% advance by UPI now, rest on delivery</small>` : ''}</span></label>` : ''}
<label class="opt"><input type="radio" name="pay" value="harvest"> <span><b>Pay later (baki)</b><small>For known customers — pay after delivery, amount goes to your baki</small></span></label></div>
<p id="err" class="err" role="alert" hidden></p><button class="btn full" id="placeBtn">Place order</button></form>`;
  return html(spage(c, { title: 'Checkout', noindex: true, bodyClass: 'pp', body: shell(c, body) }));
}
function timeline(o) {
  if (o.status === 'cancelled') return `<ol class="tl"><li class="done">Placed</li><li class="done bad">Cancelled</li></ol>`;
  const steps = ['placed', 'confirmed', 'shipped', 'delivered']; const at = steps.indexOf(o.status);
  return `<ol class="tl">${steps.map((x, i) => `<li class="${i <= at ? 'done' : ''}">${STATUS_LABEL[x]}${x === 'shipped' && o.courier ? `<small>${esc(o.courier)}${o.tracking_no ? ' · ' + esc(o.tracking_no) : ''}</small>` : ''}</li>`).join('')}</ol>`;
}
function orderSummary(o, items) {
  return `<table class="items">${items.map((i) => `<tr><td>${esc(i.name)} × ${i.qty}</td><td>${rs(i.qty * i.price)}</td></tr>`).join('')}
<tr class="sub"><td>Items</td><td>${rs(o.items_total)}</td></tr>${o.discount ? `<tr class="sub"><td>${o.coupon_code && !String(o.coupon_code).includes(' ') ? 'Coupon ' + esc(o.coupon_code) : esc(o.coupon_code || 'Discount')}</td><td>−${rs(o.discount)}</td></tr>` : ''}<tr class="sub"><td>Delivery</td><td>${o.ship_fee ? rs(o.ship_fee) : 'Free'}</td></tr>${o.cod_fee ? `<tr class="sub"><td>COD charge</td><td>${rs(o.cod_fee)}</td></tr>` : ''}${o.coin_value ? `<tr class="sub"><td>Coins used</td><td>−${rs(o.coin_value)}</td></tr>` : ''}${o.wallet_used ? `<tr class="sub"><td>Wallet</td><td>−${rs(o.wallet_used)}</td></tr>` : ''}${o.gift_card_used ? `<tr class="sub"><td>Gift card</td><td>−${rs(o.gift_card_used)}</td></tr>` : ''}
<tr class="tot"><td>Total</td><td>${rs(o.total)}</td></tr></table>`;
}
function waOrderText(o, items, origin) {
  return `New order ${o.no}\n${items.map((i) => `${i.name} x ${i.qty}`).join('\n')}${o.discount ? `\nCoupon ${o.coupon_code || ''}: -${rs(o.discount)}` : ''}\nTotal: ${rs(o.total)} (${o.pay_method === 'upi' ? 'UPI' + (o.utr ? ', UTR ' + o.utr : '') : 'COD'})\n${o.name}, ${o.phone}\n${o.address}, ${o.city}, ${o.state} - ${o.pin}\n${origin}/o/${o.token}`;
}
// web-push opt-in (order + account pages): button wired by /push.js, status line next to it
function pushBlock(slug, orderToken) {
  return `<section class="box"><h2 class="h2">🔔 Order updates on this phone</h2><p class="tiny muted">Get a notification when your order is confirmed, shipped or delivered. Free — no app needed. On iPhone, add this shop to your Home Screen first.</p><button type="button" class="btn sec full" data-push-enable data-shop-slug="${esc(slug)}" data-audience="customer"${orderToken ? ` data-order-token="${esc(orderToken)}"` : ''}>Get order updates on this phone</button><p class="tiny" data-push-status role="status"></p></section>`;
}
async function orderPage(env, origin, token) {
  const DB = env.DB; const o = await DB.prepare(`SELECT * FROM orders WHERE token=?`).bind(token).first(); if (!o) return notFound();
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(o.shop_id).first(); const s = await shopSettings(DB, shop);
  const d = parseDesign(s.store_design);
  const c = { shop, s, d, base: '/s/' + shop.slug, cats: await shopCats(DB, shop.id), plan: await planOf(DB, shop), pages: PAGES.filter((p) => s['page_' + p[0]]), dv: hash32(JSON.stringify(d)), siblings: (await ownerShops(DB, await ownerOfShop(DB, shop.id))).map((x) => ({ id: x.id, slug: x.slug, name: x.name })), onecart_on: true, lang: s.store_lang === 'hi' ? 'hi' : 'en', apps: await shopApps(DB, shop.id), customer: null, sales: await activeSalesEvents(DB, shop.id) };
  const items = await orderItems(DB, shop.id, o.id); const wa = cleanPhone(s.whatsapp);
  const scratchCard = await scratchEnsureForOrder(DB, shop, s, o); // scratch card: issued here (idempotent) once the order is paid/COD and big enough
  const upiPayBox = (amount, note) => {
    if (!validUpiId(s.upi_id)) return `<section class="box"><p>UPI payment is not ready right now. ${wa ? `Please <a href="https://wa.me/91${wa}">message us on WhatsApp</a>.` : ''}</p></section>`;
    const link = upiLink({ pa: s.upi_id.trim(), pn: s.upi_name || s.shop_name, am: amount, tn: note });
    return `<section class="box paybox">
<h2 class="h2">Step 1: Pay ${rs(amount)} by UPI</h2>
${String(s.pay_upi_on) !== '0' ? `<a class="btn full" href="${esc(link)}">Open UPI app to pay</a>` : ''}
${String(s.pay_custom_on) === '1' && s.custom_pay_link ? `<a class="btn full sec" href="${esc(s.custom_pay_link)}" rel="noopener" target="_blank">Pay with payment link</a>` : ''}
${String(s.pay_qr_on) !== '0' ? `<p class="center muted tiny">or scan this QR from another phone</p><div class="qr">${s.upi_qr_img ? `<img src="/img/${Number(s.upi_qr_img)}" alt="UPI QR" width="220" height="220">` : qrSvg(link)}</div>` : ''}
${String(s.pay_copy_upi) !== '0' ? `<p class="center">UPI ID: <b class="sel">${esc(s.upi_id)}</b> <button type="button" class="link copy" data-copy="${esc(s.upi_id)}">Copy</button><br><span class="tiny muted">Name: ${esc(s.upi_name || s.shop_name)}</span></p>` : ''}
<h2 class="h2">Step 2: Enter UTR number</h2><p class="tiny muted">After paying, open the payment in your UPI app and copy the 12-digit UTR / UPI Ref. No.</p>
<form id="utrForm" class="stack" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}"><input name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit UTR, e.g. 412345678901" required aria-label="UTR number"><p id="err" class="err" role="alert" hidden></p><button class="btn full">Submit UTR</button></form></section>`;
  };
  const gwPayBox = async (amount, note, kind, refTok) => {
    const gw = payReady(s) ? payMethodOf(s) : '';
    if (!gw) return upiPayBox(amount, note);
    if (gw === 'freeqr') {
      const st = await payStart(DB, shop, s, { kind, ref_id: kind === 'order' ? o.id : null, ref_token: refTok || o.token, amount_base: amount, note }, origin);
      if (!st.ok) return upiPayBox(amount, note);
      return `<section class="box paybox" data-paybox data-shop="${esc(shop.slug)}" data-attempt="${st.attempt_id}">
<h2 class="h2">Pay ${rs(st.amount_pay)} by UPI</h2>
<p class="tiny muted">Pay the exact amount <b>${rs(st.amount_pay)}</b> — your payment confirms automatically. No UTR needed.</p>
<a class="btn full" href="${esc(st.upi_link)}">📱 Pay with UPI Apps</a>
<p class="center muted tiny">On computer? Scan this QR with your phone</p><div class="qr">${qrSvg(st.upi_link)}</div>
${String(s.pay_copy_upi) !== '0' ? `<p class="center">UPI ID: <b class="sel">${esc(s.upi_id)}</b> <button type="button" class="link copy" data-copy="${esc(s.upi_id)}">Copy</button></p>` : ''}
<p class="paywait center" data-paywait>⏳ Waiting for payment… this page updates by itself.</p>
<details class="moreopts"><summary>Already paid but not confirmed?</summary>
<p class="tiny muted">Enter the 12-digit UTR from your UPI app and the shop will check it.</p>
<form id="utrForm" class="stack" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}"><input name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit UTR, e.g. 412345678901" aria-label="UTR number"><p id="err" class="err" role="alert" hidden></p><button class="btn sec full">Submit UTR</button></form></details></section>`;
    }
    return `<section class="box paybox" data-paybox data-shop="${esc(shop.slug)}" data-gw="${gw}" data-token="${esc(o.token)}">
<h2 class="h2">Pay ${rs(amount)} online</h2>
<p class="tiny muted">Secure payment by ${gw === 'phonepe' ? 'PhonePe' : 'Paytm'} — UPI, cards, netbanking. Confirms automatically.</p>
<button type="button" class="btn full" data-gwstart>📱 Pay with UPI Apps / Card</button>
<p class="paywait center" data-paywait hidden>⏳ Waiting for payment…</p>
<p class="tiny muted center">On computer, the payment page shows a QR code to scan.</p></section>`;
  };
  let pay = '';
  const advanceDue = o.pay_method === 'cod' && String(s.cod_partial_on) === '1' && o.status === 'placed' && o.pay_status === 'cod' ? r2(o.total * Math.min(90, Math.max(1, Number(s.cod_partial_pct) || 20)) / 100) : 0;
  if (o.pay_method === 'upi' && o.status === 'placed' && (o.pay_status === 'awaiting' || o.pay_status === 'rejected')) {
    pay = (o.pay_status === 'rejected' ? '<p class="err box">We could not find your payment with that UTR. Please check and enter the correct 12-digit UTR.</p>' : '') + await gwPayBox(o.total, 'Order ' + o.no, 'order');
    if (String(s.rzp_on) === '1' && s.rzp_key_id && appOnC(c, 'payment-gateway')) pay += `<section class="box"><h2 class="h2">Pay by card / netbanking</h2><button type="button" class="btn full" id="rzpBtn" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}">Pay ${rs(o.total)} securely</button><p class="tiny muted">Cards, netbanking, wallets — by Razorpay.</p></section>`;
  } else if (advanceDue > 0) {
    pay = `<section class="box"><h2 class="h2">Pay ${rs(advanceDue)} advance</h2><p class="tiny">Cash on Delivery with part advance: pay ${rs(advanceDue)} now by UPI, and ${rs(r2(o.total - advanceDue))} when your parcel arrives.</p></section>` + await gwPayBox(advanceDue, 'Advance ' + o.no, 'order');
  } else if (o.pay_method === 'razorpay' && o.status === 'placed' && o.pay_status !== 'paid') {
    pay = `<section class="box"><h2 class="h2">Complete your payment</h2><button type="button" class="btn full" id="rzpBtn" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}">Pay ${rs(o.total)} securely</button><p class="tiny muted">Cards, netbanking, UPI — by Razorpay.</p></section>` + (validUpiId(s.upi_id) ? await gwPayBox(o.total, 'Order ' + o.no, 'order') : '');
  }
  const boy = o.boy_id ? await DB.prepare(`SELECT name, phone, lat, lng, loc_at FROM delivery_boys WHERE id=?`).bind(o.boy_id).first() : null;
  const track = `<section class="box" data-trackbox data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}"><h2 class="h2">Delivery tracking</h2>${timeline(o)}
${o.pickup ? `<p>🏪 Shop pickup${o.pickup_token ? ` — your pickup token: <b class="sel">${esc(o.pickup_token)}</b>` : ' — we will give a token when your order is ready.'}</p>` : ''}
${o.status === 'shipped' && o.delivery_otp ? `<p>🔐 Delivery OTP: <b class="sel">${esc(o.delivery_otp)}</b> — give this code to the delivery person.</p>` : ''}
${boy ? `<p>🛵 Delivery by <b>${esc(boy.name)}</b>${boy.phone ? ` · <a href="tel:${esc(boy.phone)}">${esc(boy.phone)}</a>` : ''}${boy.lat && boy.lng ? ` · <a href="https://maps.google.com/?q=${boy.lat},${boy.lng}" rel="noopener" target="_blank">See location</a>` : ''}</p>` : ''}
${o.slot_label || o.slot ? `<p class="tiny">🕐 Delivery slot: ${o.slot_date ? esc(o.slot_date) + ' · ' : ''}${esc(o.slot_label || o.slot)}</p>` : ''}${o.delivery_date ? `<p class="tiny">Delivery date: ${esc(o.delivery_date)}</p>` : ''}
${o.delivered_at && !o.boy_rating && boy ? `<form id="boyRate" class="stack" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}"><label>Rate delivery<select name="rating"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label><button class="btn sec">Send rating</button></form>` : ''}</section>`;
  const canReturn = String(s.return_on) !== '0' && o.status === 'delivered' && returnWindowOk(o.delivered_at || o.created_at, s.return_days, now()) && o.return_status !== 'done';
  const returns = canReturn ? `<section class="box"><h2 class="h2">Return / exchange</h2><form id="returnForm" class="stack" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}">${items.map((i) => `<label class="opt"><input type="checkbox" name="ritem" value="${i.product_id || ''}" data-qty="${i.qty}"> <span>${esc(i.name)} × ${i.qty}</span></label>`).join('')}<label>Reason<input name="reason" maxlength="200" placeholder="Why are you returning?"></label><label>Refund to<select name="mode"><option value="wallet">Shop wallet</option><option value="coins">${esc(s.coin_name || 'Bcoin')}</option><option value="cash">Cash / UPI (shop will contact)</option><option value="exchange">Exchange with another product</option></select></label><p class="tiny" data-retmsg></p><button class="btn sec">Request return</button></form></section>` : (o.return_status ? `<p class="note">Return status: ${esc(o.return_status)}</p>` : '');
  const nego = String(s.price_negotiate_on) === '1' && o.status === 'placed' && o.negotiation_status !== 'accepted' ? `<section class="box"><h2 class="h2">Price offer</h2>${o.negotiation_status === 'offered' ? `<p>Your offer of ${rs(o.negotiated_price)} is with the shop.</p>` : o.negotiation_status === 'rejected' ? '<p>The shop could not accept your offer. You can try another price.</p>' : ''}<form id="negoForm" class="stack" data-token="${esc(o.token)}" data-shop="${esc(shop.slug)}"><label>Your price for this order (₹)<input name="offer" type="number" min="1" required></label><p class="tiny" data-negomsg></p><button class="btn sec">Send offer</button></form></section>` : '';
  const warranties = o.status === 'delivered' ? (await DB.prepare(`SELECT * FROM warranties WHERE shop_id=? AND order_id=?`).bind(shop.id, o.id).all()).results : [];
  const groupInfo = o.group_token ? `<section class="box"><h2 class="h2">Group order</h2><p>Group code: <b class="sel">${esc(o.group_token)}</b> — share it with friends. ${Number(s.group_discount_pct) || 0}% off starts when the group reaches 3 orders.</p><p><a href="${c.base}/group/${esc(o.group_token)}">See group progress</a></p></section>` : '';
  const body = `<section class="box ok"><h1 class="h">${o.status === 'cancelled' ? 'Order cancelled' : 'Thank you! Order placed ✅'}</h1><p>Order no. <b class="sel">${esc(o.no)}</b> · ${fmtDateTime(o.created_at)}</p><p><b>Payment:</b> ${esc(PAY_LABEL[o.pay_status] || o.pay_status)}${o.utr ? ` (UTR ${esc(o.utr)})` : ''}${o.coin_used ? ` · ${o.coin_used} ${esc(s.coin_name || 'Bcoin')} used (−${rs(o.coin_value)})` : ''}</p>${o.urgent ? '<p class="note">⚡ Emergency priority order — we pack this first.</p>' : ''}${o.preorder ? `<p class="note">Pre-order: we will deliver when stock arrives. Your advance token: <b>${esc(o.no)}</b> — show this token at delivery.</p>` : ''}</section>${String(s.review_qr_on) !== '0' && /^https:\/\//.test(String(s.google_review_link || '')) && o.status !== 'cancelled' ? `<section class="box"><h2 class="h2">⭐ Rate us on Google</h2><p class="tiny muted">Your review helps our shop grow. Thank you!</p><p><a class="btn sec" href="${esc(s.google_review_link)}" target="_blank" rel="noopener">Write a Google review</a></p></section>` : ''}
${pay}${o.pay_status === 'pending' ? '<p class="note">⏳ Payment pending verification. The shop will check and confirm your order soon.</p>' : ''}${o.pay_status === 'partial' ? '<p class="note">✔ Advance received. Pay the rest when your parcel arrives.</p>' : ''}
${track}${groupInfo}
${scratchBlockHtml(c, scratchCard)}
${pushBlock(shop.slug, o.token)}
<section class="box"><h2 class="h2">Order details</h2>${orderSummary(o, items)}<p class="tiny muted">Deliver to: ${esc(o.name)}, ${esc(o.phone)}<br>${esc(o.address)}${o.landmark ? ' · ' + esc(o.landmark) : ''}, ${esc(o.city)}, ${esc(o.state)} - ${esc(o.pin)}</p>
${o.gift_message ? `<p class="tiny">🎁 Gift message: ${esc(o.gift_message)}${o.gift_hide_sender ? ' <span class="muted">(sender hidden)</span>' : ''}</p>` : ''}${o.instruction ? `<p class="tiny">Note: ${esc(o.instruction)}</p>` : ''}
<p><a class="btn sec sm" href="/o/${esc(o.token)}" data-print>Print / save invoice</a></p></section>
${warranties.length ? `<section class="box"><h2 class="h2">🛡 Digital warranty cards</h2>${warranties.map((w) => `<p><b>${esc(w.product_name)}</b> — valid till ${fmtDate(w.expires_at)}<br><span class="tiny muted">Card no. ${esc(w.card_no)}</span></p>`).join('')}</section>` : ''}
${returns}${nego}
${wa ? `<a class="wa full" href="https://wa.me/91${wa}?text=${encodeURIComponent(waOrderText(o, items, origin))}" rel="noopener">💬 Send order on WhatsApp</a>` : ''}
<p class="tiny muted center">Save this page. You can also track with order no. <b>${esc(o.no)}</b> and your phone on the <a href="${c.base}/track">Track order</a> page.</p>`;
  return html(spage(c, { title: 'Order ' + o.no, noindex: true, scripts: ['shop.js', 'push.js', 'scratch.js'], body: shell(c, body) }), 200, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
}
async function trackPage(req, env, c, url) {
  const DB = env.DB; const no = str(url.searchParams.get('no'), 20).toUpperCase().replace(/\s/g, ''), ph = cleanPhone(url.searchParams.get('phone'));
  let res = '';
  if (url.searchParams.has('no')) {
    if (!(await rateOk(DB, 'track:' + await ipKey(req), 30, 15 * 60e3))) res = '<p class="err">Too many tries. Please wait 15 minutes.</p>';
    else {
      const o = no && ph ? await DB.prepare(`SELECT * FROM orders WHERE shop_id=? AND no=? AND phone=?`).bind(c.shop.id, /^\d+$/.test(no) ? 'BP' + no : no, ph).first() : null;
      res = o ? `<section class="box"><h2 class="h2">Order ${esc(o.no)}</h2><p>${fmtDateTime(o.created_at)} · ${rs(o.total)}</p><p><b>Payment:</b> ${esc(PAY_LABEL[o.pay_status] || '')}</p>${timeline(o)}<p><a class="btn sec" href="/o/${esc(o.token)}">See full order</a></p></section>`
        : '<p class="err">No order found. Check the order number and the phone number you used.</p>';
    }
  }
  const body = `<h1 class="h">Track your order</h1><form class="stack box" method="get" action="${c.base}/track"><label>Order number<input name="no" value="${esc(no)}" placeholder="e.g. BP1001" required maxlength="20"></label>
<label>Mobile number used in the order<input name="phone" inputmode="numeric" maxlength="14" value="${esc(ph)}" required></label><button class="btn full">Track</button></form>${res}`;
  return html(spage(c, { title: 'Track order', noindex: true, body: shell(c, body) }), 200, { 'cache-control': 'no-store' });
}
// ---- v2.2.0 bill designs: 5 A4 + 5 thermal, chosen per shop in Settings → Bill design.
// The bill page shows the thermal design on screen; A4 print swaps in the A4 design (CSS .a4only/.thonly).
// The GST invoice page (/i/) renders the A4 design full-page. Savings come only from real MRP vs price;
// GST rows/HSN appear only when the bill really carries tax data — nothing is invented.
const BILL_A4_DESIGNS = [['classic', 'Classic GST'], ['maroon', 'Maroon Gold'], ['minimal', 'Minimal Clean'], ['bold', 'Bold Header'], ['half', 'Half Page']];
const BILL_TH_DESIGNS = [['pos80', 'Standard POS 80mm'], ['savings', 'Savings Highlight'], ['qrpay', 'UPI QR Pay'], ['gst80', 'GST Detailed'], ['mini58', 'Mini 58mm']];
function billA4DesignId(v) { return BILL_A4_DESIGNS.some(([k]) => k === v) ? v : 'classic'; }
function billThDesignId(v) { return BILL_TH_DESIGNS.some(([k]) => k === v) ? v : 'pos80'; }
function billThWidth(id) { return id === 'mini58' ? 58 : 80; }
function billLabels(s) {
  return String(s.bill_lang) === 'hi'
    ? { item: 'सामान', qty: 'मात्रा', rate: 'दर', amt: 'रकम', sub: 'उप-योग', disc: 'छूट', total: 'कुल', paid: 'भुगतान', due: 'बाकी', billno: 'बिल नं', to: 'नाम', saved: 'आपने बचाया', mrpTotal: 'MRP कुल', youPay: 'आप देंगे', scanPay: 'स्कैन करके भुगतान करें', taxable: 'कर योग्य मूल्य', taxInv: 'टैक्स इनवॉइस', bill: 'बिल', invNo: 'इनवॉइस नं', date: 'तारीख', earned: 'आपने कमाया', gift: 'गिफ्ट रसीद', giftNote: 'गिफ्ट रसीद पर कीमत छिपी होती है। इस बिल से एक्सचेंज हो सकता है।', compGen: 'यह कंप्यूटर से बना इनवॉइस है।', forShop: 'के लिए', signatory: 'अधिकृत हस्ताक्षर', custSign: 'ग्राहक हस्ताक्षर', thanks: 'धन्यवाद!', scanBill: 'यह बिल ऑनलाइन देखें', scanBillSub: 'बिल कभी भी सेव या शेयर करें', payTo: 'पैसा सीधे दुकान को जाता है' }
    : { item: 'Item', qty: 'Qty', rate: 'Rate', amt: 'Amt', sub: 'Subtotal', disc: 'Discount', total: 'TOTAL', paid: 'Paid', due: 'Due (baki)', billno: 'Bill No', to: 'To', saved: 'YOU SAVED', mrpTotal: 'MRP Total', youPay: 'YOU PAY', scanPay: 'Scan & pay', taxable: 'Taxable value', taxInv: 'TAX INVOICE', bill: 'BILL', invNo: 'Invoice No', date: 'Date', earned: 'You earned', gift: 'Gift receipt', giftNote: 'Prices are hidden on gift receipts. Exchange is welcome with this bill.', compGen: 'This is a computer-generated invoice.', forShop: 'For', signatory: 'Authorized Signatory', custSign: 'Customer signature', thanks: 'Thank you!', scanBill: 'Scan for this bill online', scanBillSub: 'Save or share this bill anytime', payTo: 'Money goes straight to' };
}
const f2 = (n) => (Number(n) || 0).toFixed(2);
function billCtx(s, b, items, o = {}) {
  const tax = b.tax_json ? safeJson(b.tax_json, null) : null;
  if (tax && tax.tax && !tax.rate) tax.rate = tax.taxable > 0 ? Math.round(tax.tax / tax.taxable * 10000) / 100 : (Number(s.gst_rate) || 0);
  const hasTax = !!(tax && tax.tax);
  const gstin = b.gstin || s.gstin || '';
  const mrpSum = items.reduce((a, i) => a + (i.mrp && i.mrp > i.price ? i.mrp : i.price) * i.qty, 0);
  const saved = Math.max(0, r2(mrpSum - b.total));
  return { s, b, items, o, L: billLabels(s), tax, hasTax, gstin, gift: !!o.gift, mrpSum: r2(mrpSum), saved, savedPct: mrpSum > 0 ? Math.round(saved / mrpSum * 100) : 0, hasHsn: items.some((i) => i.hsn), isTax: hasTax || !!b.invoice_no, coin: esc(s.coin_name || 'Bcoin') };
}
function billTotalsRows(c, { taxable = false } = {}) {
  const { b, L, tax, hasTax, s } = c;
  if (c.gift) return `<tr class="g"><td>${L.gift}</td><td></td></tr><tr><td colspan="2">${L.giftNote}</td></tr>`;
  return `<tr><td>${L.sub}</td><td>${rs(b.subtotal)}</td></tr>${b.discount ? `<tr><td>${L.disc}</td><td>− ${rs(b.discount)}</td></tr>` : ''}${hasTax && taxable ? `<tr><td>${L.taxable}</td><td>${rs(tax.taxable)}</td></tr>` : ''}${hasTax ? `<tr><td>CGST (${tax.rate / 2}%)</td><td>${rs(tax.cgst)}</td></tr><tr><td>SGST (${tax.rate / 2}%)</td><td>${rs(tax.sgst)}</td></tr>` : ''}${b.coin_value ? `<tr><td>${c.coin} used (${b.coins_used || 0})</td><td>− ${rs(b.coin_value)}</td></tr>` : ''}${b.wallet_used ? `<tr><td>Wallet</td><td>− ${rs(b.wallet_used)}</td></tr>` : ''}${b.gift_card_code ? `<tr><td>Gift card ${esc(b.gift_card_code)}</td><td></td></tr>` : ''}<tr class="g"><td>${L.total}</td><td>${rs(b.total)}</td></tr><tr><td>${L.paid} (${esc(b.pay_mode === 'due' ? 'Due' : String(b.pay_mode).toUpperCase())})</td><td>${rs(b.paid)}</td></tr>${b.due ? `<tr><td>${L.due}</td><td>${rs(b.due)}</td></tr>` : ''}${String(s.amount_words_on) !== '0' ? `<tr><td colspan="2" class="words">${esc(amountInWords(b.total))}</td></tr>` : ''}${b.coins_earned ? `<tr><td colspan="2">🪙 ${L.earned} ${b.coins_earned} ${c.coin}</td></tr>` : ''}`;
}
function billExtras(c, { bigQr = false } = {}) {
  const { s, b, o, L } = c;
  const upiBlock = o.upi ? (bigQr
    ? `<div class="bdqr"><b>${esc(L.scanPay)} ${rs(o.upi.amount)}</b><div class="bqr">${qrSvg(o.upi.link, 180)}</div><span>UPI: ${esc(o.upi.upi)}</span><small>${L.payTo} ${esc(s.shop_name)}</small></div>`
    : `<div class="bupi"><div class="bqr">${qrSvg(o.upi.link, 132)}</div><div class="bupt"><b>${esc(L.scanPay)} ${rs(o.upi.amount)}</b><span>UPI: ${esc(o.upi.upi)}</span><small>${L.payTo} ${esc(s.shop_name)}</small></div></div>`) : '';
  const stampImg = s.bill_stamp === 'rect' ? Number(s.bill_stamp_img_rect) : Number(s.bill_stamp_img);
  const stamp = ['round', 'rect'].includes(s.bill_stamp) && stampImg > 0
    ? `<div class="bstampw"><img class="bstamp ${s.bill_stamp === 'round' ? 'round' : 'rect'}" src="/img/${stampImg}" alt="${esc(s.shop_name)} stamp"></div>` : '';
  const reviewQr = String(s.review_qr_on) !== '0' && /^https:\/\//.test(String(s.google_review_link || ''))
    ? `<div class="brqr breview"><div class="bqr">${qrSvg(String(s.google_review_link), 110)}</div><div class="bupt"><b>Rate us on Google</b><span>Scan &amp; give your review</span><small>Your review helps our shop grow</small></div></div>` : '';
  return `${b.status === 'void' ? '<p class="void">CANCELLED BILL</p>' : ''}${b.signature ? `<div class="bsig"><img src="${esc(b.signature)}" alt="${L.custSign}" width="160"><span>${L.custSign}</span></div>` : ''}${stamp}${upiBlock}${reviewQr}${o.receiptQr ? `<div class="brqr"><div class="bqr">${qrSvg(o.receiptQr, 110)}</div><div class="bupt"><b>${L.scanBill}</b><span>${L.scanBillSub}</span></div></div>` : ''}<p class="bf">${esc(s.bill_note || '')}</p>${o.credit === false ? '' : `<p class="mw">Made with ${APP_NAME}</p>`}`;
}
function billHeadLines(c) {
  const { s } = c;
  return `${s.address ? `<div>${esc(s.address)}</div>` : ''}${s.bill_phone || s.whatsapp ? `<div>Ph: ${esc(s.bill_phone || s.whatsapp)}</div>` : ''}${c.gstin ? `<div>GSTIN: ${esc(c.gstin)}</div>` : ''}`;
}
function billMetaLine(c) {
  const { b, L } = c;
  return `${b.invoice_no ? `${L.invNo}: <b>${esc(b.invoice_no)}</b>` : `${L.billno}: <b>${b.no}</b>`}`;
}
function billCustLine(c) {
  const { b, L } = c;
  return b.customer_name || b.phone ? `${L.to}: ${esc(b.customer_name)}${b.phone ? ' · ' + esc(b.phone) : ''}` : '';
}
// ---- thermal designs (screen + thermal print; B/W safe, monospace friendly)
function billThermalHtml(c, design) {
  const { s, b, items, L } = c;
  const rowsStd = items.map((i) => c.gift ? `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td></td><td></td></tr>` : `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${f2(i.price)}</td><td>${f2(i.qty * i.price)}</td></tr>`).join('');
  const tableStd = `<table class="bt"><thead><tr><th>${L.item}</th><th>${L.qty}</th><th>${L.rate}</th><th>${L.amt}</th></tr></thead><tbody>${rowsStd}</tbody></table>`;
  const headStd = `<div class="bh">${s.logo ? `<img src="/img/${Number(s.logo)}" alt="" width="40" height="40">` : ''}<b class="bn">${esc(s.shop_name)}</b>${billHeadLines(c)}</div><div class="bm"><span>${billMetaLine(c)}</span><span>${fmtDateTime(b.created_at)}</span></div>${billCustLine(c) ? `<div class="bm"><span>${billCustLine(c)}</span></div>` : ''}`;
  const note = b.note ? `<p class="bf">${esc(b.note)}</p>` : '';
  if (design === 'savings' && !c.gift) {
    const rows = items.map((i) => `<tr><td>${esc(i.name)}${i.mrp && i.mrp > i.price ? ` <s>${f2(i.mrp)}</s>` : ''}<br>${i.qty} x ${f2(i.price)}</td><td>${f2(i.qty * i.price)}</td></tr>`).join('');
    return `<div class="bill bd-th bd-savings" data-bill-design="savings">${headStd}<table class="bt bd-lines"><tbody>${rows}</tbody></table>${note}<table class="btot">${c.saved > 0 ? `<tr><td>${L.mrpTotal}</td><td>${rs(c.mrpSum)}</td></tr>` : ''}${billTotalsRows(c)}</table>${c.saved > 0 ? `<div class="bdsave">${L.saved} ${rs(c.saved)}${c.savedPct ? ` (${c.savedPct}% OFF)` : ''}</div>` : ''}${billExtras(c)}</div>`;
  }
  if (design === 'qrpay') {
    return `<div class="bill bd-th bd-qrpay" data-bill-design="qrpay">${headStd}${tableStd}${note}<table class="btot">${billTotalsRows(c)}</table>${billExtras(c, { bigQr: true })}</div>`;
  }
  if (design === 'gst80') {
    const rows = items.map((i) => c.gift ? `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td></td><td></td></tr>` : `<tr><td>${esc(i.name)}${i.hsn ? `<br><small>HSN ${esc(i.hsn)}</small>` : ''}</td><td>${i.qty}</td><td>${f2(i.price)}</td><td>${f2(i.qty * i.price)}</td></tr>`).join('');
    return `<div class="bill bd-th bd-gst80" data-bill-design="gst80"><div class="bh"><b class="bn">${esc(s.shop_name)}</b>${billHeadLines(c)}${c.isTax ? `<div class="bdtitle">${L.taxInv}</div>` : ''}</div><div class="bm"><span>${billMetaLine(c)}</span><span>${fmtDateTime(b.created_at)}</span></div>${billCustLine(c) ? `<div class="bm"><span>${billCustLine(c)}</span></div>` : ''}<table class="bt"><thead><tr><th>${L.item}</th><th>${L.qty}</th><th>${L.rate}</th><th>${L.amt}</th></tr></thead><tbody>${rows}</tbody></table>${note}<table class="btot">${billTotalsRows(c, { taxable: true })}</table>${c.isTax ? `<p class="bf bdcomp">${L.compGen}</p>` : ''}${billExtras(c)}</div>`;
  }
  if (design === 'mini58') {
    const rows = items.map((i) => c.gift ? `<tr><td>${esc(i.name)} x${i.qty}</td><td></td></tr>` : `<tr><td>${esc(i.name)} x${i.qty}</td><td>${f2(i.qty * i.price)}</td></tr>`).join('');
    return `<div class="bill bd-th bd-mini58" data-bill-design="mini58"><div class="bh"><b class="bn">${esc(s.shop_name)}</b>${s.bill_phone || s.whatsapp ? `<div>${esc(s.bill_phone || s.whatsapp)}</div>` : ''}${c.gstin ? `<div>GSTIN: ${esc(c.gstin)}</div>` : ''}</div><div class="bm"><span>${billMetaLine(c)}</span><span>${fmtDate(b.created_at)}</span></div>${billCustLine(c) ? `<div class="bm"><span>${billCustLine(c)}</span></div>` : ''}<table class="bt bd-lines"><tbody>${rows}</tbody></table>${note}<table class="btot">${billTotalsRows(c)}</table>${billExtras(c)}</div>`;
  }
  return `<div class="bill bd-th bd-pos80" data-bill-design="pos80">${headStd}${tableStd}${note}<table class="btot">${billTotalsRows(c)}</table>${billExtras(c)}</div>`;
}
// ---- A4 designs (A4 print + GST invoice page)
function billA4Html(c, design) {
  const { s, b, items, L } = c;
  const note = b.note ? `<p class="bf">${esc(b.note)}</p>` : '';
  const rows4 = items.map((i) => c.gift ? `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td></td><td></td></tr>` : `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${f2(i.price)}</td><td>${f2(i.qty * i.price)}</td></tr>`).join('');
  const table4 = `<table class="bt bda4t"><thead><tr><th>${L.item}</th><th>${L.qty}</th><th>${L.rate}</th><th>${L.amt}</th></tr></thead><tbody>${rows4}</tbody></table>`;
  const logo = s.logo ? `<img class="bdlogo" src="/img/${Number(s.logo)}" alt="" width="44" height="44">` : '';
  if (design === 'maroon') {
    return `<div class="bill bd-a4 bd-maroon" data-bill-design="maroon"><div class="bdband"><div>${logo}<div class="bdsn">${esc(s.shop_name)}</div><div class="bdgold">${esc(s.address || '')}${c.gstin ? ` · GSTIN: ${esc(c.gstin)}` : ''}</div></div><div class="bdbandr">${c.isTax ? L.taxInv : L.bill}<br><b>${esc(b.invoice_no || ('#' + b.no))}</b><br>${fmtDate(b.created_at)}</div></div><div class="bdmeta"><span>${billCustLine(c) || '&nbsp;'}</span><span>${s.bill_phone || s.whatsapp ? 'Ph: ' + esc(s.bill_phone || s.whatsapp) : ''}</span></div>${table4}${note}<table class="btot">${billTotalsRows(c)}</table><div class="bdfoot"><span>${L.thanks}</span><span>${L.forShop} ${esc(s.shop_name)}</span></div>${billExtras(c)}</div>`;
  }
  if (design === 'minimal') {
    return `<div class="bill bd-a4 bd-minimal" data-bill-design="minimal"><div class="bdminh"><div class="bdsn">${esc(s.shop_name)}</div><div class="bdinv">${c.isTax ? L.taxInv : L.bill}</div></div><div class="bdmut">${esc(s.address || '')}${s.bill_phone || s.whatsapp ? ' · ' + esc(s.bill_phone || s.whatsapp) : ''}${c.gstin ? ' · GSTIN: ' + esc(c.gstin) : ''} · ${billMetaLine(c)} · ${fmtDate(b.created_at)}</div>${billCustLine(c) ? `<p class="bdbillto">${billCustLine(c)}</p>` : ''}${table4}${note}<table class="btot">${billTotalsRows(c)}</table>${billExtras(c)}</div>`;
  }
  if (design === 'bold') {
    return `<div class="bill bd-a4 bd-bold" data-bill-design="bold"><div class="bdbanner">${logo}<div class="bdsn">${esc(s.shop_name)}</div><div class="bdtag">${esc(s.address || '')}${s.bill_phone || s.whatsapp ? ' · ' + esc(s.bill_phone || s.whatsapp) : ''}</div></div><div class="bdmeta"><span>${billMetaLine(c)}</span><span>${fmtDate(b.created_at)}</span><span>${billCustLine(c)}</span></div>${table4}${note}<table class="btot">${billTotalsRows(c)}</table>${!c.gift && c.saved > 0 ? `<div class="bdsave">🎉 ${L.saved} ${rs(c.saved)}${c.savedPct ? ` (${c.savedPct}% OFF)` : ''}</div>` : ''}${billExtras(c)}</div>`;
  }
  if (design === 'half') {
    return `<div class="bill bd-a4 bd-half" data-bill-design="half"><div class="bdtitle">${esc(s.shop_name)}</div><div class="bdmeta"><span>${billMetaLine(c)}</span><span>${fmtDateTime(b.created_at)}</span></div><div class="bdmeta"><span>${billCustLine(c)}</span><span>${c.gstin ? 'GSTIN: ' + esc(c.gstin) : ''}</span></div>${table4}${note}<table class="btot">${billTotalsRows(c)}</table>${billExtras(c)}</div>`;
  }
  // classic GST (default)
  const rowsC = items.map((i, ix) => c.gift ? `<tr><td>${ix + 1}</td><td>${esc(i.name)}</td>${c.hasHsn ? '<td></td>' : ''}<td>${i.qty}</td><td></td>${c.hasTax ? '<td></td>' : ''}<td></td></tr>` : `<tr><td>${ix + 1}</td><td>${esc(i.name)}</td>${c.hasHsn ? `<td>${esc(i.hsn || '')}</td>` : ''}<td>${i.qty}</td><td>${f2(i.price)}</td>${c.hasTax ? `<td>${c.tax.rate}%</td>` : ''}<td>${f2(i.qty * i.price)}</td></tr>`).join('');
  return `<div class="bill bd-a4 bd-classic" data-bill-design="classic"><div class="bdtitle">${c.isTax ? L.taxInv : L.bill}</div><div class="bdgrid2"><div>${logo}<b>${esc(s.shop_name)}</b>${billHeadLines(c)}</div><div class="bdr">${billMetaLine(c)}<br>${L.date}: ${fmtDate(b.created_at)}${b.invoice_no ? '<br>Original' : ''}</div></div>${billCustLine(c) ? `<div class="bdgrid2"><div>${billCustLine(c)}</div><div class="bdr"></div></div>` : ''}<table class="bt bdgrid"><thead><tr><th>#</th><th>${L.item}</th>${c.hasHsn ? '<th>HSN</th>' : ''}<th>${L.qty}</th><th>${L.rate}</th>${c.hasTax ? '<th>GST%</th>' : ''}<th>${L.amt}</th></tr></thead><tbody>${rowsC}</tbody></table>${note}<table class="btot bdgrid">${billTotalsRows(c, { taxable: true })}</table><div class="bdsign">${L.forShop} ${esc(s.shop_name)}<br><br>${L.signatory}</div>${c.isTax ? `<p class="bf bdcomp">${L.compGen}</p>` : ''}${billExtras(c)}</div>`;
}
function billHtml(s, b, items, o = {}) {
  const c = billCtx(s, b, items, o);
  const th = billThDesignId(s.bill_thermal_design), a4 = billA4DesignId(s.bill_a4_design);
  return `<div class="thonly">${billThermalHtml(c, th)}</div><div class="a4only">${billA4Html(c, a4)}</div>`;
}
async function billPage(env, token, giftMode, origin) {
  const DB = env.DB; const b = await DB.prepare(`SELECT * FROM bills WHERE token=? AND status<>'pending' AND deleted_at IS NULL`).bind(token).first(); if (!b) return notFound();
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(b.shop_id).first(); const s = await shopSettings(DB, shop);
  const items = (await DB.prepare(`SELECT bi.name, bi.qty, bi.price, bi.mrp, COALESCE(p.hsn, '') hsn FROM bill_items bi LEFT JOIN products p ON p.id=bi.product_id WHERE bi.bill_id=? AND bi.shop_id=? ORDER BY bi.id`).bind(b.id, shop.id).all()).results;
  const upi = billUpi(s, b); const plan = await planOf(DB, shop); // no ads ever on a bill
  const warranties = (await DB.prepare(`SELECT * FROM warranties WHERE shop_id=? AND bill_id=?`).bind(shop.id, b.id).all()).results;
  const scratchCard = giftMode ? null : await scratchEnsureForBill(DB, shop, s, b); // scratch card for a fully paid bill (not on the gift receipt)
  let payDue = '';
  if (b.due > 0 && b.status === 'ok' && validUpiId(s.upi_id)) {
    if (payReady(s) && payMethodOf(s) === 'freeqr') {
      const st = await payStart(DB, shop, s, { kind: 'bill', ref_id: b.id, ref_token: b.token, amount_base: b.due, note: 'Bill ' + b.no }, origin);
      payDue = st.ok ? `<section class="box noprint" data-paybox data-shop="${esc(shop.slug)}" data-attempt="${st.attempt_id}"><h2 class="h2">Pay your due ${rs(st.amount_pay)}</h2><p class="tiny">Pay the exact amount <b>${rs(st.amount_pay)}</b> — it confirms automatically, no UTR needed.</p><a class="btn full" href="${esc(st.upi_link)}">📱 Pay with UPI Apps</a><p class="center muted tiny">On computer? Scan this QR</p><div class="qr">${qrSvg(st.upi_link)}</div><p class="paywait center" data-paywait>⏳ Waiting for payment…</p><details class="moreopts"><summary>Already paid?</summary><form id="billUtrForm" class="stack" data-token="${esc(b.token)}" data-shop="${esc(shop.slug)}"><input name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit UTR" aria-label="UTR number"><p id="err" class="err" role="alert" hidden></p><button class="btn sec full">Submit UTR</button></form></details></section>` : '';
    } else if (payReady(s)) {
      payDue = `<section class="box noprint" data-paybox data-shop="${esc(shop.slug)}" data-gw="${payMethodOf(s)}" data-billtoken="${esc(b.token)}"><h2 class="h2">Pay your due ${rs(b.due)}</h2><p class="tiny">Pay online — confirms automatically.</p><button type="button" class="btn full" data-gwstart>📱 Pay with UPI Apps / Card</button><p class="paywait center" data-paywait hidden>⏳ Waiting for payment…</p></section>`;
    } else {
      payDue = `<section class="box noprint"><h2 class="h2">Pay your due ${rs(b.due)}</h2><p class="tiny">Pay by UPI and enter the 12-digit UTR. The shop will confirm and your due will clear.</p><form id="billUtrForm" class="stack" data-token="${esc(b.token)}" data-shop="${esc(shop.slug)}"><input name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit UTR" required aria-label="UTR number"><p id="err" class="err" role="alert" hidden></p><button class="btn full">Submit UTR</button></form></section>`;
    }
  }
  const thW = billThWidth(billThDesignId(s.bill_thermal_design));
  const body = `<div class="billwrap">${billHtml(s, b, items, { upi, credit: showCredit(s, plan), gift: giftMode, receiptQr: (origin || '') + '/b/' + b.token })}${payDue}${scratchBlockHtml({ shop, s, base: '/s/' + shop.slug }, scratchCard)}${warranties.length ? `<section class="box noprint"><h2 class="h2">🛡 Warranty cards</h2>${warranties.map((w) => `<p><b>${esc(w.product_name)}</b> — valid till ${fmtDate(w.expires_at)}<br><span class="tiny muted">Card no. ${esc(w.card_no)}</span></p>`).join('')}</section>` : ''}${upi ? `<p class="noprint"><a class="btn upib" href="${esc(upi.link)}">Pay ${rs(upi.amount)} by UPI</a></p>` : ''}<div class="noprint btns"><button class="btn" data-print="thermal">🖨️ Print Thermal (${thW}mm)</button><button class="btn sec" data-print="a4">Print A4 / Save PDF</button>${b.invoice_no ? `<a class="btn sec" href="/i/${esc(b.token)}">GST invoice</a>` : ''}<a class="btn sec" href="/b/${esc(b.token)}${giftMode ? '' : '?gift=1'}">${giftMode ? 'Normal bill' : 'Gift receipt'}</a></div></div>`;
  return html(page({ title: 'Bill ' + b.no, site: s.shop_name, noindex: true, css: 'bill.css', bodyClass: 'thw' + thW, scripts: ['bill.js', 'scratch.js'], body }), 200, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
}
async function invoicePage(env, token) {
  const DB = env.DB; const b = await DB.prepare(`SELECT * FROM bills WHERE token=? AND deleted_at IS NULL`).bind(token).first(); if (!b) return notFound();
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(b.shop_id).first(); const s = await shopSettings(DB, shop);
  const items = (await DB.prepare(`SELECT bi.name, bi.qty, bi.price, bi.mrp, COALESCE(p.hsn, '') hsn FROM bill_items bi LEFT JOIN products p ON p.id=bi.product_id WHERE bi.bill_id=? AND bi.shop_id=? ORDER BY bi.id`).bind(b.id, shop.id).all()).results;
  const plan = await planOf(DB, shop);
  const c = billCtx(s, b, items, { upi: billUpi(s, b), credit: showCredit(s, plan), receiptQr: '/b/' + b.token });
  const body = `<div class="billwrap invwrap">${billA4Html(c, billA4DesignId(s.bill_a4_design))}<div class="noprint btns"><button class="btn" data-print="a4">Print / Save PDF</button><a class="btn sec" href="/b/${esc(b.token)}">Back to bill</a></div></div>`;
  return html(page({ title: 'Invoice ' + (b.invoice_no || b.no), site: s.shop_name, noindex: true, css: 'bill.css', scripts: ['bill.js'], body }), 200, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
}
function notFound() { return html(page({ title: 'Not found', noindex: true, scripts: [], body: `<main class="wrap"><div class="empty"><b>Page not found</b><br><a href="/">Go to home</a></div></main>` }), 404); }
function closedStore(s) { return html(page({ title: 'Closed', site: s ? s.shop_name : APP_NAME, noindex: true, scripts: [], body: `<main class="wrap"><div class="empty"><b>This online shop is closed right now.</b><br>Please check again later.</div></main>` }), 404); }
// ---- platform pages
function privacyPolicyPage() {
  return page({ title: 'Privacy Policy', bodyClass: 'dk', scripts: [], body: `<header class="top lt"><a class="brand" href="/"><img class="logo" src="/icon.svg" alt="" width="36" height="36">${APP_WORDMARK}</a><a class="btn sm sec" href="/login">Login</a></header>
<main class="wrap"><section class="card stack"><h1>Privacy Policy</h1><p class="mut">Last updated: 8 December 2026</p>
<p>Dokanly is a billing, stock and online-shop app for small shops in India. This page explains what data Dokanly collects, why, and the choices you have.</p>
<h2>Data we collect</h2>
<ul>
<li><b>Account data:</b> your name, mobile number, email address (if you add one) and password (stored only as a secure hash). If you sign in with Google, we receive your Google account email address, name and profile picture from Google to create or link your Dokanly account.</li>
<li><b>Shop data:</b> the products, prices, stock, bills, customers, suppliers and payment records you enter in your shop. This data belongs to you.</li>
<li><b>Customer data:</b> when a customer orders from your online shop, we store the name, phone number and address they provide so the order can be delivered.</li>
<li><b>Payment data:</b> UPI payment confirmations (amount, time and transaction reference) needed to mark a bill or order as paid. Dokanly never asks for or stores your UPI PIN, card number or bank password.</li>
</ul>
<h2>How we use data</h2>
<ul>
<li>To run your shop: billing, stock, online orders, reports and backups.</li>
<li>To sign you in, including Google sign-in.</li>
<li>Google Drive backup (only if you turn it on): Dokanly uploads your shop backup file to your own Google Drive. We access only the files Dokanly creates for backup.</li>
<li>We do not sell your data or your customers' data to anyone.</li>
</ul>
<h2>Where data is stored</h2>
<p>Shop data is stored on Cloudflare servers. Backups you enable go to your own Google Drive. Data is encrypted in transit (HTTPS).</p>
<h2>Your choices</h2>
<ul>
<li>You can export your shop data (items, bills, customers) from the app at any time.</li>
<li>You can unlink Google sign-in or turn off Drive backup in Settings at any time.</li>
<li>To delete your account and shop data, contact us and we will delete it within 30 days.</li>
</ul>
<h2>Contact</h2>
<p>Questions about this policy: your-email@example.com</p>
</section></main>` });
}
function landingPage(signupOpen, ref) {
  const su = '/signup' + (ref ? '?ref=' + encodeURIComponent(ref.slug) : '');
  const inv = ref ? `<p class="invited">${svgI('star', 'pi')}<span><b>${esc(ref.name)}</b> invited you to ${APP_NAME}</span></p>` : '';
  const f = (ic, t, d) => `<div class="feat"><span class="ic">${ic}</span><b>${t}</b><p>${d}</p></div>`;
  return page({ title: APP_TAGLINE, bodyClass: 'dk', scripts: ['shop.js'], body: `<header class="top lt"><a class="brand" href="/"><img class="logo" src="/icon.svg" alt="" width="36" height="36">${APP_WORDMARK}</a><a class="btn sm sec" href="/login">Login</a></header>
<main class="wrap land">${inv}<section class="lhero"><img class="lhmark" src="/icon.svg" alt="" width="72" height="72"><h1>Billing, stock and your own online shop. <span>All in one free app.</span></h1><p>Dokanly is made for mobile shops and every small shop in India. Works on any phone and on computer.</p>
<div class="btns">${signupOpen ? `<a class="btn" href="${su}">Sign up free</a>` : ''}<a class="btn sec" href="/login">Login</a></div></section>
<section class="feats">${f(svgI('receipt'), 'Quick bills', 'Make a bill in seconds. Print on 58mm thermal or A4, or send on WhatsApp.')}${f(svgI('box'), 'Stock', 'Stock goes down by itself when you sell. Low stock alert.')}${f(svgI('scan'), 'Barcode', 'Scan with phone camera or scanner gun. Print barcode stickers.')}
${f(svgI('cart'), 'Online shop', 'Your own shop link. Customers order and pay by UPI or Cash on Delivery.')}${f(svgI('book'), 'Udhaar (due)', 'Track who owes you and whom you owe. Take payments.')}${f(svgI('chart'), 'Reports', 'Today and month sale, profit, top items, stock value.')}
${f(svgI('sheet'), 'Excel', 'Upload all items from Excel. Download your stock anytime.')}${f(svgI('phonepc'), 'Phone + PC', 'Use on phone or computer. Install like an app.')}
${f(svgI('box'), 'Many businesses, one login', 'Run 2–3 shops from one login. Each shop separate, one combined backup and totals.')}
${f(svgI('star'), 'Bcoin loyalty', 'One coin balance for your customers across all your shops.')}
${f(svgI('cart'), 'App Store for your shop', 'Add payments, reviews, delivery, SEO and more apps to your store in one tap.')}</section></main>
<footer class="foot"><p><b>${APP_NAME}</b> · ${esc(APP_TAGLINE)}</p></footer>` });
}
function loginPage(googleOn) {
  const gBtn = googleOn ? `<a class="btn full sec" href="/api/login/google-start">Continue with Google</a><p class="tiny center">or</p>` : '';
  return page({ title: 'Login', bodyClass: 'dk', noindex: false, scripts: ['owner.js'], body: `<main class="wrap narrow"><a class="brand big" href="/"><img class="logo" src="/icon.svg" alt="" width="44" height="44">${APP_WORDMARK}</a><form id="loginForm" class="stack box"><h1 class="h">Login</h1>${gBtn}
<label>Mobile number<input name="mobile" inputmode="numeric" autocomplete="username" maxlength="14" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label>
<p id="err" class="err" role="alert" hidden></p><button class="btn full">Login</button><p class="tiny center">New here? <a href="/signup">Sign up free</a></p></form></main>` });
}
function signupForm(id, extra, title, intro) {
  return `<main class="wrap narrow"><a class="brand big" href="/"><img class="logo" src="/icon.svg" alt="" width="44" height="44">${APP_WORDMARK}</a><form id="${id}" class="stack box"><h1 class="h">${title}</h1>${intro}
<label>Shop name<input name="shop_name" required maxlength="60" placeholder="e.g. Rahul Mobile Store"></label><label>Your name<input name="owner_name" required maxlength="60" autocomplete="name"></label>
<label>Mobile number (login ID)<input name="mobile" inputmode="numeric" maxlength="14" required autocomplete="username"></label>
<label>Your online shop link<span class="slug"><span class="pre">/s/</span><input name="slug" required maxlength="30" pattern="[a-z0-9-]{3,30}" placeholder="rahul-mobile" autocapitalize="none"></span></label>
<label>Business type (optional)<select name="business_type"><option value="">Choose</option><option>Mobile accessories</option><option>Mobile & recharge</option><option>Electronics</option><option>Grocery / Kirana</option><option>Clothes</option><option>Medical</option><option>Stationery</option><option>Other</option></select></label>
<label>Password (6+ characters)<input type="password" name="password" required minlength="6" autocomplete="new-password"></label><label>Type password again<input type="password" name="confirm" required minlength="6" autocomplete="new-password"></label>${extra}
<p id="err" class="err" role="alert" hidden></p><button class="btn full">Create my shop</button></form></main>`;
}
function signupPage(open) {
  if (!open) return page({ title: 'Sign up', bodyClass: 'dk', scripts: [], body: `<main class="wrap narrow"><div class="empty"><b>New sign-ups are closed right now.</b><br><a href="/login">Login</a></div></main>` });
  return page({ title: 'Sign up free', bodyClass: 'dk', scripts: ['owner.js'], body: signupForm('signupForm', '<p class="tiny muted">Free. No card needed.</p><input type="hidden" name="ref" value=""><p class="tiny invited2" id="refNote" hidden></p>', 'Create your free shop', '') + '<p class="tiny center">Already have an account? <a href="/login">Login</a></p>' });
}
function setupPage() { return page({ title: 'First-time setup', bodyClass: 'dk', noindex: true, scripts: ['owner.js'], body: signupForm('setupForm', '', 'First-time setup', '<p class="tiny">This page works once. The account made here is the main (platform owner) account and also has its own shop.</p>') }); }
function appShell(ses) {
  return page({ title: ses.shop.name, site: APP_NAME, noindex: true, css: 'app.css', scripts: ['app.js'], bodyClass: 'appb', manifest: '/app.webmanifest', head: '<link rel="preload" href="/api/app/me" as="fetch" crossorigin="same-origin">', body: `<div id="app" data-shop="${esc(ses.shop.slug)}" data-platform="${ses.user.is_platform ? 1 : 0}" data-photo="${asset('photo.js')}"><div class="dksk-shell" aria-hidden="true"><div class="dksk-top"></div><div class="dksk"><i></i><i></i><i></i><i></i></div></div></div><div id="pinlock" hidden><div class="pinbox"><b>Enter app PIN</b><input id="pinInput" inputmode="numeric" maxlength="8" type="password" aria-label="App PIN"><p class="tiny err" id="pinMsg"></p><button class="btn full" id="pinGo">Unlock</button></div></div><div id="toast" role="status" aria-live="polite"></div>` });
}
function ownerShell() { return page({ title: 'Owner panel', noindex: true, css: 'app.css', scripts: ['ownerpanel.js'], bodyClass: 'appb', body: `<div id="app"><p class="boot">Loading…</p></div>` }); }
async function accountPage(env, c, url) {
  c.navActive = 'account';
  const DB = env.DB; const cust = c.customer; const err = url && url.searchParams.get('err');
  if (!cust) {
    const gBtn = c.google_client_id ? `<a class="btn full sec" href="https://accounts.google.com/o/oauth2/v2/auth?client_id=${esc(c.google_client_id)}&redirect_uri=${esc(url.origin)}/api/customer/google-callback&response_type=code&scope=openid%20email%20profile&state=${esc(c.shop.slug)}">Continue with Google</a><p class="center muted tiny">or</p>` : '';
    const body = `<h1 class="h">My account</h1>${err ? '<p class="err box">Google login did not work. Please try email login.</p>' : ''}
<section class="box"><h2 class="h2">Login</h2>${gBtn}<form id="custLogin" class="stack"><label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><p class="tiny err" data-msg></p><button class="btn full">Login</button></form>
<details><summary>Forgot password?</summary><form id="custForgot" class="stack"><label>Email<input name="email" type="email" required></label><button class="btn sec">Send reset code</button><p class="tiny" data-msg></p></form><form id="custReset" class="stack"><label>Email<input name="email" type="email" required></label><label>Reset code<input name="code" inputmode="numeric" required></label><label>New password<input name="password" type="password" required></label><button class="btn sec">Set new password</button><p class="tiny" data-msg></p></form></details></section>
<section class="box"><h2 class="h2">New customer? Register</h2><form id="custRegister" class="stack"><label>Your name<input name="name" maxlength="80" required autocomplete="name"></label><label>Mobile number<input name="phone" inputmode="numeric" maxlength="14" autocomplete="tel"></label><label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" required autocomplete="new-password"></label><p class="tiny err" data-msg></p><button class="btn full">Create account</button></form>
<p class="tiny muted">One login works on all our businesses. Your ${esc(c.s.coin_name || 'Bcoin')}, orders and addresses stay together.</p></section>`;
    return html(spage(c, { title: 'My account', noindex: true, body: shell(c, body) }), 200, { 'cache-control': 'no-store' });
  }
  const orders = (await DB.prepare(`SELECT o.id, o.shop_id, o.no, o.token, o.total, o.status, o.pay_status, o.pay_method, o.phone, o.customer_id, o.created_at, s.slug, s.name shop_name FROM orders o JOIN shops s ON s.id=o.shop_id WHERE o.customer_id=? OR (o.phone=? AND ?<>'') ORDER BY o.id DESC LIMIT 30`).bind(cust.id, cust.phone || '', cust.phone || '').all()).results;
  // scratch cards: make sure recent eligible orders of this shop have their card, then list this customer's cards across our businesses
  let scratchCards = [];
  if (cust.phone) {
    if (scratchCfg(c.s).mode === 'daily') await scratchEnsureDaily(DB, c.shop, c.s, cust.phone, cust.id); // daily mode: today's card on account-page hit, keyed by phone
    else for (const o of orders.slice(0, 5)) if (o.shop_id === c.shop.id) await scratchEnsureForOrder(DB, c.shop, c.s, o);
    const sibIds = (c.siblings && c.siblings.length ? c.siblings.map((x) => x.id) : [c.shop.id]);
    scratchCards = (await DB.prepare(`SELECT sc.*, sh.slug shop_slug FROM scratch_cards sc JOIN shops sh ON sh.id=sc.shop_id WHERE sc.phone=? AND sc.shop_id IN (${sibIds.map(() => '?').join(',')}) ORDER BY sc.id DESC LIMIT 10`).bind(cust.phone, ...sibIds).all()).results;
    for (const sc of scratchCards) await scratchTouch(DB, sc);
  }
  const addrs = (await DB.prepare(`SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC, id DESC`).bind(cust.id).all()).results;
  const coinBal = cust.phone ? Number(((await DB.prepare(`SELECT COALESCE(SUM(balance),0) s FROM bcoin_accounts WHERE phone=?`).bind(cust.phone).first()) || {}).s) || 0 : 0;
  const coinHist = cust.phone ? (await DB.prepare(`SELECT l.delta, l.kind, l.note, l.at, s.name shop_name FROM bcoin_ledger l JOIN bcoin_accounts a ON a.id=l.account_id LEFT JOIN shops s ON s.id=l.shop_id WHERE a.phone=? ORDER BY l.id DESC LIMIT 20`).bind(cust.phone).all()).results : [];
  const wallet = cust.phone ? await walletBalance(DB, c.shop.id, cust.phone) : 0;
  const notifs = (await DB.prepare(`SELECT title, body, created_at, read_at FROM notifications WHERE audience='customer' AND (customer_id=? OR (phone=? AND ?<>'')) ORDER BY id DESC LIMIT 20`).bind(cust.id, cust.phone || '', cust.phone || '').all()).results;
  const wish = (await DB.prepare(`SELECT product_id, shop_id FROM wishlists WHERE customer_id=? ORDER BY id DESC LIMIT 50`).bind(cust.id).all()).results;
  const lists = (await DB.prepare(`SELECT * FROM shopping_lists WHERE customer_id=? ORDER BY id DESC LIMIT 20`).bind(cust.id).all()).results;
  const baki = cust.phone ? await DB.prepare(`SELECT COALESCE(SUM(l.amount),0) bal FROM ledger l JOIN parties p ON p.id=l.party_id WHERE p.shop_id=? AND p.phone=?`).bind(c.shop.id, cust.phone).first() : null;
  const monthSpend = orders.filter((o) => o.created_at > now() - 30 * 86400e3 && o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);
  // Shopping streak (Step 54): consecutive weeks with at least one order, counting back from this week
  const weekKey = (t) => Math.floor((t + 5.5 * 3600e3) / (7 * 86400e3));
  const weeks = new Set(orders.filter((o) => o.status !== 'cancelled').map((o) => weekKey(o.created_at)));
  let streak = 0; for (let w = weekKey(now()); weeks.has(w); w--) streak++;
  // saved cart (abandoned-cart reminder landing) + Invite & Earn
  let savedCartCard = '';
  if (cust.phone) { const sc = await DB.prepare(`SELECT * FROM saved_carts WHERE shop_id=? AND phone=? ORDER BY updated_at DESC LIMIT 1`).bind(c.shop.id, cust.phone).first();
    if (sc) { const items = safeJson(sc.items_json, []); if (Array.isArray(items) && items.length) savedCartCard = `<section class="box"><h2 class="h2">🛒 Your saved cart</h2><p class="tiny muted">You left ${items.length} item${items.length > 1 ? 's' : ''} in your cart. Prices and stock may change — complete your order soon.</p><p><a class="btn" href="${c.base}/cart">Resume my cart</a></p></section>`; } }
  let inviteCard = '';
  if (String(c.s.refer_on) === '1' && cust.phone) {
    let party = await DB.prepare(`SELECT id, referral_code FROM parties WHERE shop_id=? AND phone=?`).bind(c.shop.id, cust.phone).first();
    if (!party) { const pid = (await DB.prepare(`INSERT INTO parties (shop_id, type, name, phone, created_at) VALUES (?, 'customer', ?, ?, ?)`).bind(c.shop.id, cust.name || '', cust.phone, now()).run()).meta.last_row_id; party = { id: pid, referral_code: null }; }
    if (!party.referral_code) { party.referral_code = 'R' + party.id.toString(36).toUpperCase() + 'DK'; await DB.prepare(`UPDATE parties SET referral_code=? WHERE id=?`).bind(party.referral_code, party.id).run(); }
    const link = c.base + '?ref=' + party.referral_code;
    const refs = (await DB.prepare(`SELECT referee_phone, reward_coins, status, created_at FROM customer_referrals WHERE shop_id=? AND referrer_phone=? ORDER BY id DESC LIMIT 10`).bind(c.shop.id, cust.phone).all()).results;
    const earned = refs.filter((r) => r.status === 'rewarded').reduce((a, r) => a + (r.reward_coins || 0), 0);
    inviteCard = `<section class="box"><h2 class="h2">🎁 Invite & Earn</h2><p class="tiny muted">Share your link. When your friend places their first order, you both get ${esc(c.s.coin_name || 'Bcoin')}.</p><p><input class="sel" readonly value="${esc(link)}" onclick="this.select()" style="width:100%"></p><p><a class="btn sec" href="https://wa.me/?text=${encodeURIComponent('Shop at ' + c.s.shop_name + ' — use my link: ' + link)}" target="_blank" rel="noopener">Share on WhatsApp</a> <button type="button" class="btn sec" data-copy="${esc(link)}">Copy link</button></p>${earned ? `<p class="tiny"><b>${earned} ${esc(c.s.coin_name || 'Bcoin')}</b> earned from invites.</p>` : ''}${refs.length ? refs.map((r) => `<p class="tiny muted">Friend ${esc(String(r.referee_phone || '').slice(-4))} · ${r.status === 'rewarded' ? 'Rewarded +' + r.reward_coins : 'Waiting for first order'}</p>`).join('') : ''}</section>`;
  }
  const body = `<h1 class="h">Namaste, ${esc((cust.name || 'Customer').split(' ')[0])} 👋</h1>
<section class="box acctgrid"><div><b>${coinBal}</b><span>${esc(c.s.coin_name || 'Bcoin')} balance</span></div><div><b>${rs(wallet)}</b><span>Wallet</span></div><div><b>${baki && baki.bal > 0 ? rs(baki.bal) : '₹0'}</b><span>Baki due</span></div><div><b>${orders.length}</b><span>Orders</span></div><div><b>${streak} 🔥</b><span>Week streak</span></div></section>
${baki && baki.bal > 0 ? `<section class="box"><h2 class="h2">Pay your baki</h2><form id="bakiForm" class="stack" data-shop="${esc(c.shop.slug)}"><label>Amount (₹)<input name="amount" type="number" min="1" value="${r2(baki.bal)}"></label><p class="tiny">Pay by UPI to <b class="sel">${esc(c.s.upi_id || '')}</b>, then enter the 12-digit UTR.</p><label>UTR<input name="utr" inputmode="numeric" maxlength="14" required></label><p class="tiny" data-msg></p><button class="btn full">Submit payment</button></form></section>` : ''}
${savedCartCard}${inviteCard}
<section class="box"><h2 class="h2">My orders</h2>${orders.length ? orders.map((o) => `<div class="ordrow"><div><b>${esc(o.no)}</b> · ${esc(o.shop_name)}<br><span class="tiny muted">${fmtDate(o.created_at)} · ${esc(STATUS_LABEL[o.status] || o.status)} · ${esc(PAY_LABEL[o.pay_status] || '')}</span></div><div><b>${rs(o.total)}</b><br><a class="btn sec sm" href="/o/${esc(o.token)}">Track</a> ${c.d && (c.d.theme === 'grocery' || c.d.theme === 'food') ? `<button type="button" class="btn sec sm" data-reorder="${o.id}" data-shop="${esc(o.slug)}">Reorder</button>` : `<button type="button" class="btn sec sm" data-repeat="${esc(o.token)}">Order again</button>`}</div></div>`).join('') : '<p class="muted">No orders yet.</p>'}</section>
<section class="box"><h2 class="h2">Notifications</h2>${notifs.length ? notifs.map((n) => `<p class="${n.read_at ? 'muted' : ''}"><b>${esc(n.title)}</b> — ${esc(n.body || '')} <span class="tiny">${fmtDate(n.created_at)}</span></p>`).join('') : '<p class="muted">No notifications.</p>'}<button type="button" class="btn sec sm" id="notifRead">Mark all read</button></section>
${scratchCards.length ? `<h2 class="h">🎁 My scratch cards</h2>${scratchCards.map((sc) => scratchBlockHtml(c, sc)).join('')}` : ''}
${pushBlock(c.shop.slug)}
<section class="box"><h2 class="h2">${esc(c.s.coin_name || 'Bcoin')} history</h2>${coinHist.length ? coinHist.map((h) => `<p>${h.delta > 0 ? '+' : ''}${h.delta} · ${esc(h.note || h.kind)} <span class="tiny muted">${esc(h.shop_name || '')} ${fmtDate(h.at)}</span></p>`).join('') : '<p class="muted">Earn coins on every order.</p>'}
<form id="coinGift" class="stack" data-shop="${esc(c.shop.slug)}"><h3 class="h2">Gift coins to family</h3><label>Family mobile number<input name="to_phone" inputmode="numeric" maxlength="14" required></label><label>Coins<input name="coins" type="number" min="1" required></label><p class="tiny" data-msg></p><button class="btn sec">Gift coins</button></form></section>
<section class="box"><h2 class="h2">My addresses</h2>${addrs.map((a) => `<p><b>${esc(a.label)}</b> — ${esc(a.address)}, ${esc(a.city)}, ${esc(a.state)} ${esc(a.pin)} <button type="button" class="link" data-deladdr="${a.id}">Delete</button></p>`).join('')}
<form id="addrForm" class="stack"><label>Label<input name="label" value="Home" maxlength="30"></label><label>Full address<textarea name="address" required maxlength="300" rows="2"></textarea></label><div class="two"><label>City<input name="city" maxlength="60"></label><label>PIN<input name="pin" inputmode="numeric" maxlength="6" required></label></div><label>State<select name="state"><option value="">Choose</option>${STATES.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><label>Landmark<input name="landmark" maxlength="100"></label><button class="btn sec">Save address</button><p class="tiny" data-msg></p></form></section>
<section class="box"><h2 class="h2">Wishlist (${wish.length})</h2><p><a class="btn sec" href="${c.base}/wishlist">Open wishlist</a> <button type="button" class="btn sec" data-sharewish>Share wishlist</button></p>
<h2 class="h2">Shopping lists</h2>${lists.map((l) => `<p><b>${esc(l.name)}</b>: ${esc(safeJson(l.items_json, []).join(', '))} <button type="button" class="link" data-dellist="${l.id}">Delete</button></p>`).join('')}
<form id="listForm" class="stack"><label>List name<input name="name" value="Monthly bazar" maxlength="60"></label><label>Items (one per line)<textarea name="items" rows="4" placeholder="Rice 5kg&#10;Oil 1L&#10;Soap"></textarea></label><label>Share with family mobile (optional)<input name="shared_with" inputmode="numeric" maxlength="14"></label><button class="btn sec">Save list</button><p class="tiny" data-msg></p></form></section>
<section class="box"><h2 class="h2">Shopping budget</h2><p class="tiny muted">Spent in last 30 days: <b>${rs(monthSpend)}</b></p><form id="budgetForm" class="stack"><label>Monthly budget (₹)<input name="budget" type="number" min="0" value="${Number(cust.budget_monthly) || ''}"></label><button class="btn sec">Save budget</button><p class="tiny" data-msg></p></form></section>
<section class="box"><h2 class="h2">Profile</h2><form id="profileForm" class="stack"><label>Name<input name="name" value="${esc(cust.name || '')}" maxlength="80"></label><label>Mobile<input name="phone" value="${esc(cust.phone || '')}" inputmode="numeric" maxlength="14"></label><label>Usual size (for size suggestions)<input name="size_pref" value="${esc(cust.size_pref || '')}" maxlength="20" placeholder="e.g. L, 42"></label><label>Birthday<input name="birthday" type="date" value="${esc(cust.birthday || '')}"></label><button class="btn sec">Save profile</button><p class="tiny" data-msg></p></form>
<p><button type="button" class="btn sec" id="custLogout">Logout</button></p></section>`;
  return html(spage(c, { title: 'My account', noindex: true, scripts: ['shop.js', 'push.js', 'scratch.js', ...(c.d && (c.d.theme === 'grocery' || c.d.theme === 'food') ? ['stepper.js'] : [])], body: shell(c, body) }), 200, { 'cache-control': 'no-store' });
}
async function wishlistPage(env, c) {
  c.navActive = 'wishlist';
  const DB = env.DB; let items = [];
  if (c.customer) {
    const rows = (await DB.prepare(`SELECT w.product_id, w.shop_id, s.slug, s.name shop_name FROM wishlists w JOIN shops s ON s.id=w.shop_id WHERE w.customer_id=? ORDER BY w.id DESC LIMIT 100`).bind(c.customer.id).all()).results;
    for (const r of rows) { const p = await DB.prepare(`SELECT ${PUB_COLS} FROM products WHERE id=? AND shop_id=? AND active=1 AND deleted=0`).bind(r.product_id, r.shop_id).first(); if (p) items.push({ ...pubProduct(p), shop_slug: r.slug, shop_name: r.shop_name, shop_id: r.shop_id }); }
    await themeAttachVeg(DB, items);
  }
  const body = `<h1 class="h">My wishlist</h1><div id="wishPage" data-server="${c.customer ? '1' : '0'}">${items.length ? `<div class="grid">${items.map((p) => card({ ...c, base: '/s/' + p.shop_slug, s: { ...c.s } }, p)).join('')}</div>` : '<p class="muted">Tap ♥ on any product to save it here. Your wishlist works on all our businesses.</p>'}</div>`;
  return html(spage(c, { title: 'Wishlist', noindex: true, body: shell(c, body) }));
}
async function comparePage(env, c, url) {
  const DB = env.DB; const ids = String(url.searchParams.get('ids') || '').split(',').map(Number).filter((x) => x > 0).slice(0, 4);
  const items = [];
  for (const id of ids) { const p = await DB.prepare(`SELECT ${PUB_COLS} FROM products WHERE id=? AND shop_id=? AND active=1 AND deleted=0`).bind(id, c.shop.id).first(); if (p) { const pp = pubProduct(p); pp.variants = await getVariants(DB, c.shop.id, id); items.push(pp); } }
  await themeAttachVeg(DB, await attachRatings(DB, items));
  const row = (label, fn) => `<tr><th>${label}</th>${items.map((p) => `<td>${fn(p)}</td>`).join('')}</tr>`;
  const body = `<h1 class="h">Compare products</h1>${items.length < 2 ? '<p class="muted">Tick “Compare” on 2–4 products, then open this page.</p>' : `<div class="cmptable"><table class="items cmp">
${row('', (p) => `<a href="${c.base}/p/${p.id}"><b>${esc(p.name)}</b></a>`)}
${row('Price', (p) => priceTag(p, c.s))}
${row('Rating', (p) => starsHtml(p.rating || 0, p.rcount || 0) || '—')}
${row('Stock', (p) => p.stock > 0 ? 'In stock' : 'Out of stock')}
${row('Options', (p) => p.variants && p.variants.length ? esc(p.variants.map((v) => v.name).join(', ')) : '—')}
${row('Warranty', (p) => p.warranty_months ? p.warranty_months + ' months' : '—')}
${row('Wholesale', (p) => p.wholesale_price ? rs(p.wholesale_price) + ' (' + (p.wholesale_min || 10) + '+)' : '—')}
${row('', (p) => sellableStock(p, p.variants) ? `<button type="button" class="btn sm" data-qa-add="${p.id}" data-max="${p.stock}">Add to cart</button>` : '<span class="st out">Out of stock</span>')}
</table></div>`}`;
  return html(spage(c, { title: 'Compare', noindex: true, body: shell(c, body) }));
}
async function menuPage(env, c) {
  c.navActive = 'cats';
  const DB = env.DB; const list = await pubList(DB, c.shop.id, '', [], 500);
  const byCat = {}; for (const p of list) (byCat[p.category] = byCat[p.category] || []).push(p);
  const body = `<h1 class="h">${esc(c.s.shop_name)} — Price list</h1><p class="tiny muted">Scan-and-shop menu. Tap any item to open it.</p>${c.cats.filter((k) => byCat[k.slug]).map((k) => `<h2 class="h2">${esc(k.icon || '')} ${esc(k.name)}</h2><table class="items">${byCat[k.slug].map((p) => `<tr><td><a href="${c.base}/p/${p.id}">${esc(p.name)}</a></td><td>${priceTag(p, c.s)}</td><td>${p.stock > 0 ? '' : '<span class="st out">Out</span>'}</td></tr>`).join('')}</table>`).join('')}`;
  return html(spage(c, { title: 'Price list', body: shell(c, body) }));
}
async function selfCheckoutPage(env, c) {
  if (String(c.s.self_checkout_on) !== '1') return notFound();
  const body = `<h1 class="h">Self checkout</h1><p class="tiny muted">Scan the barcode on each product (or type it), pay by UPI, and show your bill at the counter.</p>
<section class="box"><form id="scForm" class="stack"><label>Barcode<input id="scCode" inputmode="numeric" placeholder="Scan or type barcode" autocomplete="off"></label><button class="btn sec" type="button" id="scScan">📷 Scan with camera</button><button class="btn">Add item</button><p class="tiny" data-msg></p></form>
<div id="scItems"></div><div id="scTotal"></div>
<form id="scPay" class="stack" hidden><label>Your name<input name="name" maxlength="60"></label><label>Mobile number<input name="phone" inputmode="numeric" maxlength="14"></label><p class="tiny">Pay the total by UPI to <b class="sel">${esc(c.s.upi_id || '')}</b>, then enter the 12-digit UTR.</p><label>UTR<input name="utr" inputmode="numeric" maxlength="14" required></label><p class="tiny" data-msg></p><button class="btn full">Pay & get bill</button></form>
<div id="scDone"></div></section>`;
  return html(spage(c, { title: 'Self checkout', noindex: true, body: shell(c, body) }));
}
async function boyPage(env, c) {
  const body = `<h1 class="h">Delivery partner</h1>
<section class="box" id="boyLogin"><form id="boyForm" class="stack"><label>Mobile number<input name="phone" inputmode="numeric" maxlength="14" required></label><label>PIN<input name="pin" inputmode="numeric" maxlength="8" required></label><p class="tiny err" data-msg></p><button class="btn full">Login</button></form></section>
<section class="box" id="boyOrders" hidden><h2 class="h2">My deliveries</h2><div id="boyList"><p class="muted">Loading…</p></div><p><button type="button" class="btn sec sm" id="boyLoc">📍 Update my location</button> <button type="button" class="btn sec sm" id="boyOut">Logout</button></p></section>`;
  return html(spage(c, { title: 'Delivery partner', noindex: true, body: shell(c, body) }));
}
async function groupPage(env, c, token) {
  const DB = env.DB;
  const g = await DB.prepare(`SELECT * FROM order_groups WHERE token=?`).bind(token).first();
  if (g) {
    const orders = (await DB.prepare(`SELECT o.no, o.token, o.total, o.status, o.pay_status, s.name shop_name, s.slug FROM orders o JOIN shops s ON s.id=o.shop_id WHERE o.group_id=?`).bind(g.id).all()).results;
    const body = `<h1 class="h">Your combined order</h1><p class="tiny muted">One checkout across our businesses. Each business packs its own order.</p>${orders.map((o) => `<div class="box ordrow"><div><b>${esc(o.no)}</b> · ${esc(o.shop_name)}<br><span class="tiny muted">${esc(STATUS_LABEL[o.status] || o.status)} · ${esc(PAY_LABEL[o.pay_status] || '')}</span></div><div><b>${rs(o.total)}</b><br><a class="btn sec sm" href="/o/${esc(o.token)}">Open</a></div></div>`).join('')}<p class="box"><b>Combined total: ${rs(g.total)}</b></p>`;
    return html(spage(c, { title: 'Combined order', noindex: true, body: shell(c, body) }), 200, { 'cache-control': 'no-store' });
  }
  const orders = (await DB.prepare(`SELECT no, total, status, name FROM orders WHERE shop_id=? AND group_token=? AND status<>'cancelled' ORDER BY id`).bind(c.shop.id, token).all()).results;
  if (!orders.length) return notFound();
  const body = `<h1 class="h">Group order ${esc(token)}</h1><p>${orders.length} of 3 orders joined. ${orders.length >= 3 ? `🎉 Group complete — ${Number(c.s.group_discount_pct) || 0}% discount is on!` : `Share this code: <b class="sel">${esc(token)}</b> — discount starts at 3 orders.`}</p>${orders.map((o) => `<p>✔ ${esc(o.no)} — ${esc(o.name)} · ${rs(o.total)}</p>`).join('')}<p><a class="btn" href="${c.base}/checkout?group=${esc(token)}">Join this group</a></p>`;
  return html(spage(c, { title: 'Group order', noindex: true, body: shell(c, body) }));
}
async function verifyPage(env, c, code) {
  const DB = env.DB; const p = await DB.prepare(`SELECT name, photos FROM products WHERE shop_id=? AND authentic_code=? AND deleted=0`).bind(c.shop.id, code).first();
  const body = p ? `<section class="box ok"><h1 class="h">✔ Genuine product</h1><p><b>${esc(p.name)}</b> is an original product sold by ${esc(c.s.shop_name)}.</p><p class="tiny muted">Code ${esc(code)} verified.</p></section>` : `<section class="box"><h1 class="h">Code not found</h1><p>This code does not match any product of ${esc(c.s.shop_name)}. Please ask the shop.</p></section>`;
  return html(spage(c, { title: 'Verify product', noindex: true, body: shell(c, body) }));
}
async function rzpCallbackPage(req, env, c, url) {
  const DB = env.DB; const token = url.searchParams.get('token') || '';
  const o = /^[0-9a-f]{32}$/.test(token) ? await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(token, c.shop.id).first() : null;
  if (!o) return notFound();
  const v = await rzpVerify(DB, c.shop, c.s, Object.fromEntries(url.searchParams));
  return redirect('/o/' + o.token);
}
async function sitemapPage(env, c, origin) {
  const DB = env.DB; const list = await pubList(DB, c.shop.id, '', [], 1000);
  const urls = [c.base, ...c.cats.map((k) => c.base + '/c/' + k.slug), ...list.map((p) => c.base + '/p/' + p.id + '-' + (p.slug || 'item'))];
  const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(origin + u)}</loc></url>`).join('')}</urlset>`;
  return new Response(body, { headers: headers({ 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }) });
}
async function feedPage(env, c, origin) {
  const DB = env.DB; const list = await pubList(DB, c.shop.id, '', [], 1000);
  const items = list.map((p) => ({ id: String(p.id), title: p.name, description: (p.description || p.name).slice(0, 500), link: origin + c.base + '/p/' + p.id, image_link: p.photos[0] ? origin + '/img/' + p.photos[0] : undefined, price: r2(p.price) + ' INR', availability: p.stock > 0 ? 'in stock' : 'preorder', brand: c.s.shop_name }));
  return new Response(JSON.stringify({ shop: c.s.shop_name, items }), { headers: headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' }) });
}
async function labelsPage(env, sid, url) {
  const DB = env.DB; const size = url.searchParams.get('size') === 'a4' ? 'a4' : 'roll';
  const kind = str(url.searchParams.get('kind'), 20) || 'barcode';
  const shop = await DB.prepare(`SELECT * FROM shops WHERE id=?`).bind(sid).first(); const s = await shopSettings(DB, shop);
  const storeUrl = url.origin + '/s/' + shop.slug;
  if (kind === 'shopqr' || kind === 'qrstand' || kind === 'bizqr') {
    const siblings = await ownerShops(DB, await ownerOfShop(DB, sid));
    const psize = url.searchParams.get('psize') === 'a5' || (url.searchParams.get('psize') !== 'a4' && s.poster_size === 'a5') ? 'a5' : 'a4';
    const headline = String(s.poster_headline || '').trim() || 'Scan & Shop Online';
    const td = String(s.poster_deal_on) !== '0' ? await topDealOf(DB, sid) : null;
    const cards = (kind === 'bizqr' ? siblings : [shop]).map((x) => `<div class="poster ${psize}"><b>${esc(x.name)}</b><div class="qr big">${qrSvg(url.origin + '/s/' + x.slug, 220)}</div><p class="phl">${esc(headline)}</p><p class="tiny">${esc(url.origin + '/s/' + x.slug)}</p><p class="tiny">Cash on Delivery · Home Delivery · Best Price</p>${td && x.id === sid ? `<p class="pdeal">🔥 ${esc(td.name)} — up to ${td.off}% OFF, from ${rs(td.price)}</p>` : ''}</div>`).join('');
    return html(page({ title: 'Counter poster', noindex: true, css: 'bill.css', scripts: ['bill.js'], bodyClass: 'lblpage a4', body: `<div class="noprint lbar"><b>Counter poster</b> · <a href="?kind=${kind}&psize=a4">A4</a> · <a href="?kind=${kind}&psize=a5">A5</a> <button class="btn" data-print="a4">🖨️ Print</button> <a href="/app#labels">Back</a></div><div class="posters">${cards}</div>` }), 200, { 'cache-control': 'no-store' });
  }
  if (kind === 'ratecard') {
    const list = (await DB.prepare(`SELECT name, sell_price, wholesale_price, wholesale_min, mrp FROM products WHERE shop_id=? AND deleted=0 AND active=1 ORDER BY name LIMIT 500`).bind(sid).all()).results;
    const body = `<div class="noprint lbar"><b>Wholesale rate card</b> <button class="btn" data-print="a4">🖨️ Print / PDF</button> <a href="/app#reports">Back</a></div><div class="invoice"><h1>${esc(s.shop_name)} — Wholesale rate card</h1><table class="bt inv"><thead><tr><th>Item</th><th>MRP</th><th>Retail</th><th>Wholesale</th><th>Min qty</th></tr></thead><tbody>${list.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.mrp ? rs(p.mrp) : ''}</td><td>${rs(p.sell_price)}</td><td>${p.wholesale_price ? rs(p.wholesale_price) : ''}</td><td>${p.wholesale_min || ''}</td></tr>`).join('')}</tbody></table><p class="tiny muted">Prices on ${fmtDate(now())}. Scan to order: ${esc(storeUrl)}</p></div>`;
    return html(page({ title: 'Rate card', noindex: true, css: 'bill.css', scripts: ['bill.js'], body }), 200, { 'cache-control': 'no-store' });
  }
  const pairs = String(url.searchParams.get('items') || '').split(',').map((x) => x.split(':').map(Number)).filter(([id, q]) => Number.isInteger(id) && id > 0 && Number.isInteger(q) && q > 0).slice(0, 100);
  const out = [];
  for (const [id, q] of pairs) { const p = await getProduct(DB, sid, id); if (!p) continue; const code = p.barcode || await assignBarcode(DB, sid, p.id);
    const off = pctOff(p.mrp, p.sell_price);
    for (let i = 0; i < Math.min(q, 200); i++) {
      if (kind === 'mrp') out.push(`<div class="lbl mrp"><div class="ln">${esc(p.name.slice(0, 40))}</div><div class="lp big">${rs(p.sell_price)}</div>${p.mrp && p.mrp > p.sell_price ? `<div class="lm">MRP <s>${rs(p.mrp)}</s> · ${off}% OFF</div>` : ''}<div class="tiny">Incl. of all taxes</div></div>`);
      else if (kind === 'pricetag') out.push(`<div class="lbl tag">${url.searchParams.get('fest') === '1' ? '<div class="ln fest">🎉 Festival Offer</div>' : ''}<div class="ln">${esc(p.name.slice(0, 40))}</div><div class="lp big">${rs(p.sell_price)}</div>${p.mrp && p.mrp > p.sell_price ? `<div class="lm"><s>${rs(p.mrp)}</s> ${off}% OFF</div>` : ''}<div class="qr sm">${qrSvg(storeUrl + '/p/' + p.id, 64)}</div></div>`);
      else out.push(`<div class="lbl">${String(s.label_shopname_on) !== '0' ? `<div class="lsn">${esc(s.shop_name)}</div>` : ''}<div class="ln">${esc(p.name.slice(0, 40))}</div>${barcodeSvg(code)}<div class="lp">${rs(p.sell_price)}${p.mrp && p.mrp > p.sell_price ? ` <s>MRP ${rs(p.mrp)}</s>` : ''}</div></div>`);
    } }
  const it = esc(url.searchParams.get('items') || '');
  const body = `<div class="noprint lbar"><b>${out.length} labels</b> · <a href="?items=${it}&size=roll&kind=${kind}">50×25 mm roll</a> · <a href="?items=${it}&size=a4&kind=${kind}">A4 sheet</a> · <a href="?items=${it}&kind=barcode">Barcode</a> · <a href="?items=${it}&kind=mrp">MRP sticker</a> · <a href="?items=${it}&kind=pricetag">Price tag + QR</a> <button class="btn" data-print="labels">🖨️ Print</button> <a href="/app#items">Back</a></div>
<div class="labels ${size}">${out.join('') || '<p>No items picked.</p>'}</div>`;
  return html(page({ title: 'Labels', noindex: true, css: 'bill.css', scripts: ['bill.js'], bodyClass: 'lblpage ' + size, body }), 200, { 'cache-control': 'no-store' });
}
