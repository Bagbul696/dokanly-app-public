
// ---------------------------------------------------------------- pure business rules (unit-tested)
const CATEGORIES = [
  ['chargers', 'Chargers', '🔌'], ['cables', 'Cables', '🔗'], ['earphones', 'Earphones / Earbuds', '🎧'], ['covers', 'Covers & Cases', '📱'],
  ['tempered-glass', 'Tempered Glass', '🛡️'], ['power-banks', 'Power Banks', '🔋'], ['smart-watches', 'Smart Watches', '⌚'], ['others', 'Others', '🛍️'],
];
const CAT_NAME = Object.fromEntries(CATEGORIES.map((c) => [c[0], c[1]]));
const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
// 12-digit UPI reference (UTR / RRN)
function cleanUTR(s) { return String(s ?? '').replace(/[\s-]/g, ''); }
function validUTR(s) { return /^\d{12}$/.test(cleanUTR(s)); }
// Indian mobile: returns 10 digits or '' (accepts +91 / 91 / 0 prefixes and spaces)
function cleanPhone(s) { let d = String(s ?? '').replace(/[\s()+-]/g, ''); if (!/^\d+$/.test(d)) return ''; if (d.length === 12 && d.startsWith('91')) d = d.slice(2); else if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ''; }
function validPin(s) { return /^[1-9]\d{5}$/.test(String(s ?? '').trim()); }
function validUpiId(s) { return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(String(s ?? '').trim()); }
const money = (v) => { const n = num(v); return Number.isFinite(n) && n >= 0 && n <= 10000000 ? r2(n) : NaN; };
const intQty = (v) => { const n = num(v); return Number.isInteger(n) && n > 0 && n <= 9999 ? n : NaN; };
// shipping + COD for an online order (coupon discount comes off the items total first; free-delivery limit is checked on the discounted total)
function orderCharges(itemsTotal, s, method, discount = 0) {
  const flat = r2(s.ship_flat), freeAbove = r2(s.ship_free_above);
  const disc = Math.min(r2(discount || 0), r2(itemsTotal)); const net = r2(itemsTotal - disc);
  const ship = net <= 0 ? 0 : (freeAbove > 0 && net >= freeAbove) ? 0 : flat;
  const cod = method === 'cod' ? r2(s.cod_fee) : 0;
  const out = { ship, cod, total: r2(net + ship + cod) }; if (disc > 0) out.discount = disc;
  return out;
}
// counter bill math: lines [{qty, price}], discount ₹, pay mode, paid now (for Due), coinValue ₹ paid by loyalty coins
function billTotals(lines, discount, payMode, paidNow, coinValue = 0) {
  const subtotal = r2(lines.reduce((a, l) => a + l.qty * l.price, 0));
  const d = r2(discount || 0);
  if (!(d >= 0) || d > subtotal) return { error: 'Discount cannot be more than the bill' };
  const cv = r2(coinValue || 0);
  if (!(cv >= 0) || cv > r2(subtotal - d)) return { error: 'Coin value cannot be more than the bill' };
  const total = r2(subtotal - d - cv);
  let paid = total;
  if (payMode === 'due') { paid = r2(paidNow || 0); if (!(paid >= 0) || paid > total) return { error: 'Paid amount cannot be more than the bill' }; }
  const out = { subtotal, discount: d, total, paid, due: r2(total - paid) }; if (cv > 0) out.coin_value = cv;
  return out;
}
// calculator billing: safe arithmetic for amount expressions like "3×50", "120+80", "200−30" (× first, then +/−). Returns null when the expression is not clean.
function calcEval(expr) {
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
// "3x50" -> "3 × 50" for the bill line name; a plain number gets no label (the line reads "Amount ₹120")
function calcLabel(expr) {
  const s = String(expr || '').replace(/\s+/g, '').replace(/\*/g, '×').replace(/x/gi, '×').replace(/-/g, '−');
  if (!/^[0-9.+×−]+$/.test(s) || !/[+×−]/.test(s)) return '';
  return s.replace(/([+×−])/g, ' $1 ');
}
// ---- v1.21 Phase 3: coins & loyalty (pure rules; settings come from shop_settings with these defaults)
function coinCfg(s) {
  const i = (v, d, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const val = Number(s && s.coin_value);
  return { on: !s || s.coins_on !== '0', earnPer100: i(s && s.coins_earn_per100, 5, 0, 1000), value: Number.isFinite(val) && val > 0 ? Math.min(100, val) : 0.5,
    minRedeem: i(s && s.coins_min_redeem, 20, 0, 100000), maxPct: i(s && s.coins_max_pct, 50, 0, 100), coin_name: (s && s.coin_name) || 'Bcoin' };
}
function coinsEarn(cfg, paidAmount) { return cfg.on ? Math.floor(Math.max(0, r2(paidAmount)) / 100) * cfg.earnPer100 : 0; }
// how many coins may be used on a bill of `base` ₹ (subtotal − discount), and what they are worth
function coinRedeem(cfg, balance, want, base) {
  const bal = Math.max(0, Math.floor(Number(balance) || 0)); const w = Math.floor(Number(want) || 0); const b = r2(base);
  const maxValue = r2(b * cfg.maxPct / 100); const maxCoins = Math.min(bal, cfg.value > 0 ? Math.floor(maxValue / cfg.value) : 0);
  if (!w) return { ok: true, coins: 0, value: 0, maxCoins };
  if (!cfg.on) return { ok: false, error: 'Coins are switched off in Settings' };
  if (w > bal) return { ok: false, error: `Customer has only ${bal} coins` };
  if (w < cfg.minRedeem) return { ok: false, error: `Minimum ${cfg.minRedeem} coins to redeem` };
  const value = r2(w * cfg.value);
  if (value > maxValue) return { ok: false, error: `Coins can pay at most ${cfg.maxPct}% of the bill (max ${maxCoins} coins = ${rs(maxValue)})` };
  return { ok: true, coins: w, value: Math.min(value, b), maxCoins };
}
// ---- v1.21 Phase 3: online-store coupons (pure rules)
function cleanCouponCode(v) { const c = String(v ?? '').trim().toUpperCase().replace(/\s+/g, ''); return /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(c) ? c : ''; }
function couponDiscount(cpn, itemsTotal, t) {
  if (!cpn) return { ok: false, error: 'This coupon code is not valid' };
  if (!cpn.active) return { ok: false, error: 'This coupon is not active' };
  if (cpn.max_uses && (cpn.used_count || 0) >= cpn.max_uses) return { ok: false, error: 'This coupon was already used' };
  if (cpn.expires_at && t > cpn.expires_at) return { ok: false, error: 'This coupon has expired' };
  const total = r2(itemsTotal);
  if (total < r2(cpn.min_order || 0)) return { ok: false, error: `This coupon needs a minimum order of ${rs(cpn.min_order)}` };
  const raw = cpn.kind === 'flat' ? r2(cpn.value) : r2(total * r2(cpn.value) / 100);
  return { ok: true, discount: Math.min(raw, total) };
}
function deadDaysOk(v) { const n = Number(v); return [30, 60, 90].includes(n) ? n : 30; }
function upiLink({ pa, pn, am, tn }) {
  const q = [['pa', pa], ['pn', pn || ''], ['am', am != null ? r2(am).toFixed(2) : ''], ['cu', 'INR'], ['tn', tn || '']].filter((x) => x[1] !== '');
  return 'upi://pay?' + q.map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
}
function qrSvg(text, px = 220) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 4, size = n + m * 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="UPI QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// ---- barcodes
function ean13Check(d12) { let s = 0; for (let i = 0; i < 12; i++) s += Number(d12[i]) * (i % 2 ? 3 : 1); return String((10 - (s % 10)) % 10); }
function validEan13(c) { return /^\d{13}$/.test(c) && ean13Check(c.slice(0, 12)) === c[12]; }
// in-store code: EAN-13 with prefix 20 (GS1 "restricted circulation" range) + product id
function internalBarcode(id, salt = 0) { const d12 = '20' + String(Number(id) + salt * 1e8).padStart(10, '0').slice(-10); return d12 + ean13Check(d12); }
function cleanBarcode(s) { const c = String(s ?? '').trim().replace(/\s+/g, ''); return /^[\x21-\x7e]{3,40}$/.test(c) ? c : ''; }
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function ean13Bits(c) { const p = EAN_PAR[c[0]]; let b = '101'; for (let i = 1; i <= 6; i++) b += (p[i - 1] === 'L' ? EAN_L : EAN_G)[c[i]]; b += '01010'; for (let i = 7; i <= 12; i++) b += EAN_R[c[i]]; return b + '101'; }
const C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function code128Bits(text) { // Code Set B
  const codes = [104]; for (const ch of text) codes.push(ch.charCodeAt(0) - 32);
  let sum = 104; for (let i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103, 106);
  let b = ''; for (const c of codes) { const w = C128[c]; for (let i = 0; i < w.length; i++) b += (i % 2 ? '0' : '1').repeat(Number(w[i])); }
  return b;
}
function barcodeSvg(code, h = 40) {
  const ean = validEan13(code); const bits = ean ? ean13Bits(code) : code128Bits(code); const q = 10; const w = bits.length + q * 2; let d = '';
  for (let i = 0; i < bits.length;) { if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; d += `M${i + q} 0h${j - i}v${h}h-${j - i}z`; i = j; } else i++; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + 11}" preserveAspectRatio="none" class="bc" role="img" aria-label="Barcode ${esc(code)}"><rect width="${w}" height="${h + 11}" fill="#fff"/><path d="${d}" fill="#000"/><text x="${w / 2}" y="${h + 9.5}" font-size="9" font-family="monospace" text-anchor="middle">${esc(code)}</text></svg>`;
}

// ---- Excel/CSV import: one row (header names as in the template, any case/spacing) → clean product or row errors
const IMPORT_COLS = ['Name', 'Category', 'Buy Price', 'Sell Price', 'MRP', 'Stock', 'Low Stock Alert', 'Barcode', 'Description', 'Photo URL', 'Supported Models', 'Company'];
// ---- supported models: one glass fits many phones. Stored as "Narzo 30, Redmi 9, Realme C11"; search ignores case, spaces and dashes.
function cleanModels(v, max = 600) {
  const seen = new Set(); const out = [];
  for (const raw of String(v ?? '').split(/[,\n;|]+/)) { const p = raw.replace(/\s+/g, ' ').trim().slice(0, 40); if (!p || seen.has(p.toLowerCase())) continue; seen.add(p.toLowerCase()); out.push(p); if (out.length >= 60) break; }
  return out.join(', ').slice(0, max);
}
const searchKey = (s) => String(s ?? '').toLowerCase().replace(/[\s\-_,%]+/g, ''); // query side: commas go too
const keyExpr = (col) => `LOWER(REPLACE(REPLACE(REPLACE(COALESCE(${col},''),' ',''),'-',''),'_',''))`; // SQL twin of the stored-side key (commas kept, so a match never spans two models)
function catSlug(v, shopCats = []) {
  const t = String(v ?? '').trim().toLowerCase(); if (!t) return 'others';
  for (const c of shopCats) if (t === c.slug || t === String(c.name).toLowerCase()) return c.slug;
  for (const [slug, name] of CATEGORIES) if (t === slug || t === name.toLowerCase()) return slug;
  const k = [['charger', 'chargers'], ['adapter', 'chargers'], ['cable', 'cables'], ['earphone', 'earphones'], ['earbud', 'earphones'], ['headphone', 'earphones'], ['neckband', 'earphones'],
    ['cover', 'covers'], ['case', 'covers'], ['glass', 'tempered-glass'], ['guard', 'tempered-glass'], ['power', 'power-banks'], ['watch', 'smart-watches']].find(([w]) => t.includes(w));
  return k ? k[1] : null;
}
function importRow(raw, shopCats = []) {
  const r = {}; for (const [k, v] of Object.entries(raw || {})) r[String(k).toLowerCase().replace(/[^a-z]/g, '')] = v;
  const g = (k) => r[k] == null ? '' : String(r[k]).trim();
  const errors = []; const p = {};
  p.name = g('name').slice(0, 120); if (p.name.length < 2) errors.push('Name missing');
  const cat = catSlug(g('category'), shopCats); if (!cat) errors.push('Unknown category "' + g('category').slice(0, 30) + '"'); p.category = cat || 'others';
  const m = (k, label, req) => { const t = g(k).replace(/[₹,\s]/g, ''); if (t === '') { if (req) errors.push(label + ' missing'); return null; } const n = money(t); if (!Number.isFinite(n)) { errors.push(label + ' is not a number'); return null; } return n; };
  p.buy_price = m('buyprice', 'Buy Price', false) ?? 0; p.sell_price = m('sellprice', 'Sell Price', true); p.mrp = m('mrp', 'MRP', false);
  if (p.sell_price != null && p.mrp != null && p.mrp > 0 && p.mrp < p.sell_price) errors.push('MRP is less than Sell Price');
  const i = (k, label, def) => { const t = g(k).replace(/[,\s]/g, ''); if (t === '') return def; const n = Number(t); if (!Number.isInteger(n) || n < 0 || n > 999999) { errors.push(label + ' must be a whole number'); return def; } return n; };
  p.stock = i('stock', 'Stock', null); p.low_stock = i('lowstockalert', 'Low Stock Alert', null) ?? i('lowstock', 'Low Stock Alert', 3);
  const bc = g('barcode'); p.barcode = bc ? cleanBarcode(bc.replace(/\.0$/, '')) : ''; if (bc && !p.barcode) errors.push('Barcode has bad characters');
  p.description = g('description').slice(0, 2000);
  p.supported_models = cleanModels(g('supportedmodels'));
  p.company = g('company').replace(/\s+/g, ' ').slice(0, 40);
  const url = g('photourl'); p.photo_url = ''; if (url) { if (/^https?:\/\/[^\s]{4,500}$/i.test(url)) p.photo_url = url; else errors.push('Photo URL must start with http'); }
  return { ok: !errors.length, errors, product: p };
}

// ---- store design (Shopify-style customisation per shop). Pure + unit-tested: everything the owner types is validated here and only ever escaped when shown.
const SECTIONS = [['banner', 'Banner slider'], ['cats', 'Category tiles'], ['featured', 'Featured products'], ['new', 'New arrivals'], ['best', 'Best sellers'], ['deals', 'Top deals'], ['combos', 'Combo offers'], ['offer', 'Offer strip'], ['secondhand', 'Second-hand deals'], ['rentals', 'Rentals'], ['why', 'Why buy from us'], ['reviews', 'Customer reviews'], ['notice', 'Notice board'], ['poll', 'Customer poll'], ['whatsapp', 'WhatsApp chat button'], ['footer', 'Footer']];
const SECTION_IDS = SECTIONS.map((x) => x[0]);
const COLOR_PRESETS = ['#1a56db', '#7f1d2d', '#b45309', '#4f46e5', '#0f766e', '#dc2626', '#ea580c', '#7c3aed', '#0369a1'];
const FONTS = { system: 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali",sans-serif', serif: 'Georgia,"Times New Roman","Noto Serif Bengali",serif', rounded: 'ui-rounded,"SF Pro Rounded","Nunito","Varela Round",system-ui,sans-serif' };
const WHY_ICONS = ['truck', 'shield', 'rupee', 'star', 'refresh', 'headset'];
const PAGES = [['about', 'About us'], ['contact', 'Contact us'], ['privacy', 'Privacy policy'], ['returns', 'Return & refund policy'], ['shipping', 'Shipping policy']];
// online store themes (v2.0.0, plan Step 1): each one is a LAYOUT (static CSS file /st/<id>.css + body class th-<id>) plus a starting colour/header/font/button preset.
const STORE_THEMES = [
  { id: 'maroon-gold', name: 'Maroon Gold', desc: 'Rich maroon with gold touch. Matches the BAGBUL BASTRALAY shop logo.', color: '#7f1d2d', header: 'color', font: 'serif', buttons: 'rounded' },
  { id: 'modern-minimal', name: 'Modern Minimal', desc: 'White, lots of space, large photos, simple text.', color: '#111827', header: 'light', font: 'system', buttons: 'square' },
  { id: 'colorful-bazaar', name: 'Colorful Bazaar', desc: 'Colourful offers, category chips, dense grid like big shopping apps.', color: '#2874f0', header: 'color', font: 'rounded', buttons: 'rounded' },
  { id: 'dark-premium', name: 'Dark Premium', desc: 'Dark premium look, big product cards, glowing prices.', color: '#3b82f6', header: 'dark', font: 'system', buttons: 'rounded' },
  { id: 'multi-purpose', name: 'Multi-Purpose', desc: 'Sells every kind of product together: clothes, electronics, grocery and more.', color: '#1a56db', header: 'color', font: 'system', buttons: 'rounded' },
  { id: 'fashion', name: 'Fashion', desc: 'White boutique look, serif logo, big photos. For clothes and fashion shops.', color: '#111827', header: 'light', font: 'serif', buttons: 'square' },
  { id: 'grocery', name: 'Grocery', desc: 'Yellow sale header, green Add buttons, fast-delivery look. For grocery and daily-needs shops.', color: '#128a3e', header: 'color', font: 'system', buttons: 'rounded' },
  { id: 'food', name: 'Food Delivery', desc: 'Orange kitchen look, dish list with ratings. For restaurants and food shops.', color: '#ea580c', header: 'light', font: 'system', buttons: 'rounded' },
];
const STORE_THEME_IDS = STORE_THEMES.map((t) => t.id);
// v1.x theme ids keep working after the v2.0.0 rename (a shop that picked one lands on its closest new theme)
const THEME_ALIAS = { classic: 'multi-purpose', mobilepro: 'dark-premium', minimal: 'modern-minimal', bazaar: 'colorful-bazaar', boutique: 'modern-minimal' };
const storeThemeId = (x) => (STORE_THEME_IDS.includes(x) ? x : (Object.prototype.hasOwnProperty.call(THEME_ALIAS, x) ? THEME_ALIAS[x] : null));
// business-app colour themes (per user)
const APP_THEMES = [['maroon', 'Maroon Gold', '#7f1d2d'], ['blue', 'Royal Blue', '#1a56db'], ['emerald', 'Emerald', '#059669'], ['purple', 'Purple', '#7c3aed'], ['orange', 'Orange', '#ea580c'], ['red', 'Red', '#dc2626'], ['dark', 'Dark mode', '#0f172a']];
const appThemeId = (x) => (APP_THEMES.some((t) => t[0] === x) ? x : null);
// History screen filters: range today|week|month|all|custom (from/to YYYY-MM-DD, IST days, inclusive) + type list
const HISTORY_TYPES = ['sale', 'purchase', 'payment', 'order'];
function historyRange(p, t) {
  const range = String((p && p.range) || 'month'); const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) ? Date.parse(s + 'T00:00:00Z') - IST : null);
  if (range === 'today') return { ok: true, range, from: dayStart(t), to: dayStart(t) + 86400e3 };
  if (range === 'week') return { ok: true, range, from: dayStart(t) - 6 * 86400e3, to: dayStart(t) + 86400e3 };
  if (range === 'month') return { ok: true, range, from: monthStart(t), to: dayStart(t) + 86400e3 };
  if (range === 'all') return { ok: true, range, from: 0, to: dayStart(t) + 86400e3 };
  if (range === 'custom') {
    let f = day(p.from), e = day(p.to); if (f === null && e === null) return { ok: false, error: 'Pick a date' };
    if (f === null) f = e; if (e === null) e = f; if (f > e) [f, e] = [e, f];
    if (e - f > 366 * 86400e3) return { ok: false, error: 'Pick up to 1 year at a time' };
    return { ok: true, range, from: f, to: e + 86400e3 };
  }
  return { ok: false, error: 'Unknown date filter' };
}
function historyTypes(s) { const L = String(s || '').split(',').map((x) => x.trim()).filter((x) => HISTORY_TYPES.includes(x)); return L.length ? [...new Set(L)] : HISTORY_TYPES.slice(); }
const DESIGN_DEFAULT = { theme: 'multi-purpose', color: '#1a56db', header: 'color', font: 'system', buttons: 'rounded', favicon: '', announce_on: false, announce: '',
  sections: SECTION_IDS.map((id) => ({ id, on: ['cats', 'new', 'best', 'deals', 'combos', 'whatsapp', 'footer'].includes(id) })),
  banners: [], featured: [], offer: { title: '', text: '', link: '' },
  why: [{ icon: 'truck', title: 'All India delivery', text: 'Fast and safe delivery to your door.' }, { icon: 'shield', title: 'Original products', text: 'Checked before we send.' }, { icon: 'rupee', title: 'Best price', text: 'Pay by UPI or Cash on Delivery.' }],
  reviews: [], social: { facebook: '', instagram: '', youtube: '' },
  hero_headline: '', hero_sub: '', hero_btn: '', delivery_text: '', sale_text: '', kitchen_name: '', kitchen_note: '' };
const t0 = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').trim().slice(0, n);
// a link the owner puts on a banner/offer: a path inside his own store, or an https web address. Anything else (javascript:, data:, //x) is dropped.
function safeLink(v, base) {
  const s = String(v ?? '').trim(); if (!s) return '';
  if (/^\/[a-z0-9/_\-?=&.%]*$/i.test(s) && !s.startsWith('//')) return s.slice(0, 200);
  if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(s)) return s.slice(0, 300);
  return '';
}
function safeSocial(v, host) { const s = String(v ?? '').trim(); if (!s) return ''; let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (_) { return ''; }
  const h = u.hostname.toLowerCase(); return (h === host || h.endsWith('.' + host) || (host === 'youtube.com' && h === 'youtu.be')) && !/["'<>\s]/.test(u.href) ? 'https://' + u.host + u.pathname + u.search : ''; }
const imgId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 1e10 ? n : ''; };
function cleanDesign(input) {
  const b = input && typeof input === 'object' ? input : {}; const D = DESIGN_DEFAULT; const o = {};
  o.theme = storeThemeId(b.theme) || D.theme;
  o.color = /^#[0-9a-f]{6}$/i.test(String(b.color || '')) ? String(b.color).toLowerCase() : D.color;
  o.header = ['color', 'light', 'dark'].includes(b.header) ? b.header : D.header;
  o.font = FONTS[b.font] ? b.font : D.font; o.buttons = ['rounded', 'square', 'pill'].includes(b.buttons) ? b.buttons : D.buttons;
  o.favicon = imgId(b.favicon); o.announce_on = b.announce_on === true || b.announce_on === '1' || b.announce_on === 1; o.announce = t0(b.announce, 140);
  const seen = new Set(); o.sections = [];
  for (const x of Array.isArray(b.sections) ? b.sections : []) { const id = x && x.id; if (SECTION_IDS.includes(id) && !seen.has(id)) { seen.add(id); o.sections.push({ id, on: !!x.on }); } }
  for (const x of D.sections) if (!seen.has(x.id)) o.sections.push({ ...x });
  o.banners = (Array.isArray(b.banners) ? b.banners : []).map((x) => ({ img: imgId(x && x.img), link: safeLink(x && x.link), from: /^\d{4}-\d{2}-\d{2}$/.test(x && x.from || '') ? x.from : '', to: /^\d{4}-\d{2}-\d{2}$/.test(x && x.to || '') ? x.to : '' })).filter((x) => x.img).slice(0, 5);
  o.featured = [...new Set((Array.isArray(b.featured) ? b.featured : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 12);
  const of = b.offer || {}; o.offer = { title: t0(of.title, 60), text: t0(of.text, 140), link: safeLink(of.link) };
  o.why = (Array.isArray(b.why) ? b.why : D.why).slice(0, 3).map((x) => ({ icon: WHY_ICONS.includes(x && x.icon) ? x.icon : 'star', title: t0(x && x.title, 40), text: t0(x && x.text, 100) }));
  o.reviews = (Array.isArray(b.reviews) ? b.reviews : []).map((x) => ({ name: t0(x && x.name, 40), text: t0(x && x.text, 240), stars: Math.min(5, Math.max(1, Math.round(Number(x && x.stars) || 5))) })).filter((x) => x.name && x.text).slice(0, 10);
  const so = b.social || {}; o.social = { facebook: safeSocial(so.facebook, 'facebook.com'), instagram: safeSocial(so.instagram, 'instagram.com'), youtube: safeSocial(so.youtube, 'youtube.com') };
  // theme texts (Fashion/Grocery/Food hero + delivery lines): plain text, length-capped, empty = theme default wording
  o.hero_headline = t0(b.hero_headline, 60); o.hero_sub = t0(b.hero_sub, 120); o.hero_btn = t0(b.hero_btn, 24);
  o.delivery_text = t0(b.delivery_text, 60); o.sale_text = t0(b.sale_text, 60);
  o.kitchen_name = t0(b.kitchen_name, 60); o.kitchen_note = t0(b.kitchen_note, 140);
  return o;
}
function parseDesign(json) { try { return cleanDesign(JSON.parse(json || '{}')); } catch (_) { return cleanDesign({}); } }
// policy pages: plain text in, safe HTML out. Blank line = new paragraph, "- " = bullet, **bold**. Everything is escaped first; no tag the owner types survives.
function pageHtml(text) {
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/\*\*([^*\n]{1,200})\*\*/g, '<b>$1</b>');
  const blocks = String(text ?? '').replace(/\r/g, '').slice(0, 8000).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => { const lines = b.split('\n'); return lines.every((l) => /^\s*[-*•]\s+/.test(l)) ? '<ul>' + lines.map((l) => '<li>' + e(l.replace(/^\s*[-*•]\s+/, '')) + '</li>').join('') + '</ul>' : '<p>' + lines.map(e).join('<br>') + '</p>'; }).join('');
}
// theme CSS for one shop (served from /s/<slug>/theme.css so the CSP stays style-src 'self')
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)); return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''); }
function themeCss(d) {
  const r = d.buttons === 'square' ? '4px' : d.buttons === 'pill' ? '999px' : '12px';
  const head = d.header === 'light' ? '--hbg:#ffffff;--hfg:#111827;--hline:#e5e7eb' : d.header === 'dark' ? '--hbg:#111827;--hfg:#ffffff;--hline:#111827' : `--hbg:${d.color};--hfg:#ffffff;--hline:${d.color}`;
  return `:root{--pri:${d.color};--pri2:${shade(d.color, -0.18)};--soft:${shade(d.color, 0.9)};--btnr:${r};${head};--font:${FONTS[d.font]}}`;
}
function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

// v1.8: reorder note, udhaar reminder, report share text (pure; used by /api/app/low-stock, /api/app/dues, /api/app/reports)
function reorderQty(x) { return Math.max(1, Math.ceil(2 * Number(x.low_stock || 0) - Number(x.stock || 0))); } // back up to twice the alert level
function reorderNote(shopName, items) {
  if (!items.length) return `Reorder list (${shopName})\nNo low stock items.`;
  return [`Reorder list (${shopName})`, ...items.map((x) => `- ${x.name}: ${x.stock} left (alert at ${x.low_stock}) → order ${x.reorder_qty}`), `${items.length} item${items.length > 1 ? 's' : ''} low`].join('\n');
}
function dueReminder(shopName, name, balance) { return `Hello${name ? ' ' + name : ''}, your due at ${shopName} is ${rs(balance)}. Please pay when you can. Thank you!`; }
function reportNote(shopName, label, R, dues) {
  const lines = [`${shopName} · sales ${label}`, `Sale ${rs(R.sales)} · Profit ${rs(R.profit)}`, `Bills ${R.counter.bills} · Cash ${rs(R.counter.cash)} · UPI ${rs(R.counter.upi)}`];
  if (R.counter.due > 0) lines.push(`Given on due ${rs(R.counter.due)}`);
  if (R.online.orders) lines.push(`Online orders ${R.online.orders} · ${rs(R.online.sales)}`);
  if (R.top.length) lines.push('Top: ' + R.top.slice(0, 3).map((t) => `${t.name} x${t.qty}`).join(', '));
  if (dues) lines.push(`To collect now ${rs(dues.collect)}`);
  return lines.join('\n');
}

// ---------------------------------------------------------------- v2.0.0 pure rules
// GST: rate% on the taxable value. Inclusive = the price already contains GST (usual for MRP billing).
function gstCalc(amount, rate, inclusive) {
  const a = Math.max(0, Number(amount) || 0); const r = Math.min(28, Math.max(0, Number(rate) || 0));
  if (!r) return { taxable: r2(a), tax: 0, cgst: 0, sgst: 0, total: r2(a) };
  if (inclusive) { const tax = r2(a - a / (1 + r / 100)); return { taxable: r2(a - tax), tax, cgst: r2(tax / 2), sgst: r2(tax - tax / 2), total: r2(a) }; }
  const tax = r2(a * r / 100); return { taxable: r2(a), tax, cgst: r2(tax / 2), sgst: r2(tax - tax / 2), total: r2(a + tax) };
}
// amount in words, Indian system (lakh / crore), for bills and invoices
function amountInWords(n) {
  n = Math.round(Math.abs(Number(n) || 0)); if (!n) return 'Zero rupees only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : '');
  const three = (x) => (Math.floor(x / 100) ? ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  const parts = []; const cr = Math.floor(n / 1e7); const lk = Math.floor(n / 1e5) % 100; const th = Math.floor(n / 1e3) % 100; const rest = n % 1000;
  if (cr) parts.push(two(cr) + ' Crore'); if (lk) parts.push(two(lk) + ' Lakh'); if (th) parts.push(two(th) + ' Thousand'); if (rest) parts.push(three(rest));
  return parts.join(' ') + ' rupees only';
}
// delivery charge: zone rules (JSON [{pin:'742', fee:40, free_above:999, days:2, name:'Local'}] — pin prefix match), then flat + free-above, plus weight charge
function parseZones(json) { try { const a = JSON.parse(json || '[]'); return Array.isArray(a) ? a.filter((z) => z && typeof z === 'object').slice(0, 30) : []; } catch (_) { return []; } }
function deliveryFor(settings, itemsTotal, pin, weightKg, distanceKm) {
  const zones = parseZones(settings.delivery_zones); const p = String(pin || '');
  let fee = money(settings.ship_flat); let days = Math.max(0, Math.round(Number(settings.delivery_eta_days) || 3)); let zone = null;
  let bestLen = -1;
  for (const z of zones) { const zp = String(z.pin || ''); if (zp && p.startsWith(zp) && zp.length > bestLen) { bestLen = zp.length; zone = z; } }
  if (zone) { fee = money(zone.fee); if (Number(zone.days) >= 0) days = Math.round(Number(zone.days)); }
  const freeAbove = zone && Number(zone.free_above) > 0 ? Number(zone.free_above) : money(settings.ship_free_above);
  if (freeAbove > 0 && itemsTotal >= freeAbove) fee = 0;
  const wk = money(settings.weight_charge_per_kg); const w = Math.max(0, Number(weightKg) || 0);
  if (wk > 0 && w > 0) fee = r2(fee + wk * Math.ceil(w));
  const dRate = money(settings.dist_per_km); const dk = Math.max(0, Number(distanceKm) || 0);
  if (dRate > 0 && dk > 0) fee = r2(fee + dRate * Math.ceil(dk));
  return { fee: r2(fee), days, zone: zone ? String(zone.name || '') : '', free_above: freeAbove, distance_km: dk };
}
// EMI/kisti: monthly instalment + schedule (rate 0 = simple split)
function emiMonthly(total, months, ratePct) {
  const T = Math.max(0, Number(total) || 0); const m = Math.min(60, Math.max(1, Math.round(Number(months) || 1))); const r = Math.max(0, Number(ratePct) || 0) / 1200;
  if (!T) return 0; if (!r) return r2(T / m);
  return r2(T * r * Math.pow(1 + r, m) / (Math.pow(1 + r, m) - 1));
}
function emiSchedule(total, months, ratePct, fromAt) {
  const m = Math.min(60, Math.max(1, Math.round(Number(months) || 1))); const per = emiMonthly(total, m, ratePct); const out = [];
  for (let i = 1; i <= m; i++) out.push({ n: i, amount: i === m ? r2(Math.max(0, Number(total) || 0) + (per * m - (Number(total) || 0)) - per * (m - 1)) : per, due_at: (fromAt || now()) + i * 30 * 86400e3 });
  return out;
}
// customer credit score from baki behaviour (300–900): paid-on-time history lifts it, old unpaid dues drop it
function creditScore(s) {
  let score = 600;
  const bills = Number(s.bills || 0), paid = Number(s.paid_count || 0), late = Number(s.late_count || 0), due = Number(s.due || 0), oldestDays = Number(s.oldest_due_days || 0), spent = Number(s.total_spent || 0);
  score += Math.min(120, paid * 8) + Math.min(60, bills * 2) + Math.min(40, Math.floor(spent / 5000) * 5);
  score -= Math.min(180, late * 30) + Math.min(120, oldestDays * 2) + (due > 0 ? Math.min(60, Math.floor(due / 500) * 5) : 0);
  score = Math.max(300, Math.min(900, Math.round(score)));
  return { score, label: score >= 750 ? 'Excellent' : score >= 650 ? 'Good' : score >= 550 ? 'Fair' : score >= 450 ? 'Weak' : 'Risky' };
}
// is this discount real? compare the MRP with the product's own price history (owner-side check)
function fakeDiscount(mrp, price, history) {
  const m = Number(mrp) || 0, p = Number(price) || 0; if (!m || m <= p) return { real: true, fake: false, pct: 0, note: 'No discount shown' };
  const pct = Math.round((m - p) / m * 100);
  const hist = (history || []).map((h) => Number(h.price)).filter((x) => x > 0);
  if (hist.length >= 2) { const avg = hist.reduce((a, b) => a + b, 0) / hist.length; if (m > avg * 1.6) return { real: false, fake: true, pct, note: `MRP looks inflated: usual price is about ${rs(avg)}` }; }
  return { real: true, fake: false, pct, note: pct >= 50 ? 'Big discount — check stock and quality' : 'Discount looks normal' };
}
function buyNowOrWait(price, history) {
  const p = Number(price) || 0; const hist = (history || []).map((h) => Number(h.price)).filter((x) => x > 0);
  if (!hist.length) return { advice: 'buy', note: 'No price history yet' };
  const low = Math.min(...hist); const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
  if (p <= low * 1.02) return { advice: 'buy', note: `Lowest price seen (${rs(low)})` };
  if (p <= avg * 0.95) return { advice: 'buy', note: `Below the usual ${rs(avg)}` };
  if (p > avg * 1.1) return { advice: 'wait', note: `Usual price is about ${rs(avg)} — waiting may save money` };
  return { advice: 'buy', note: 'Price is near its usual level' };
}
function pricePrediction(history) {
  const pts = (history || []).filter((h) => Number(h.price) > 0).map((h) => ({ t: Number(h.at), p: Number(h.price) }));
  if (pts.length < 3) return { ok: false, note: 'Not enough price readings yet' };
  const t0 = pts[0].t; const xs = pts.map((x) => (x.t - t0) / 86400e3); const ys = pts.map((x) => x.p);
  const n = xs.length; const mx = xs.reduce((a, b) => a + b, 0) / n; const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const slope = den ? num / den : 0; const last = ys[ys.length - 1];
  const next7 = Math.max(1, Math.round(last + slope * 7));
  return { ok: true, trend: slope < -0.5 ? 'falling' : slope > 0.5 ? 'rising' : 'steady', next7, note: slope < -0.5 ? `Price is falling — about ${rs(next7)} in a week` : slope > 0.5 ? `Price is rising — about ${rs(next7)} in a week` : 'Price looks steady' };
}
function marginCalc(buy, sell) {
  const b = Math.max(0, Number(buy) || 0), s = Math.max(0, Number(sell) || 0);
  const profit = r2(s - b);
  return { profit, margin_pct: s > 0 ? r2(profit / s * 100) : 0, markup_pct: b > 0 ? r2(profit / b * 100) : 0 };
}
function spinPick(prizes, rand) {
  const list = (prizes || []).filter((p) => p && Number(p.weight) > 0); if (!list.length) return null;
  const total = list.reduce((a, p) => a + Number(p.weight), 0); let x = (rand === undefined ? Math.random() : rand) * total;
  for (const p of list) { x -= Number(p.weight); if (x <= 0) return p; } return list[list.length - 1];
}
function loyaltyLevel(totalSpent) { const t = Number(totalSpent) || 0; return t >= 50000 ? { level: 'Gold', next: null } : t >= 15000 ? { level: 'Silver', next: 50000 } : { level: 'Bronze', next: 15000 }; }
function shopHealthScore(m) {
  let s = 100; const notes = [];
  if (Number(m.low_stock || 0) > 0) { s -= Math.min(20, Number(m.low_stock) * 2); notes.push(`${m.low_stock} items low on stock`); }
  if (Number(m.dead_stock || 0) > 0) { s -= Math.min(15, Number(m.dead_stock)); notes.push(`${m.dead_stock} dead-stock items`); }
  if (Number(m.old_dues || 0) > 0) { s -= Math.min(20, Math.floor(Number(m.old_dues) / 1000) * 2 + 5); notes.push(`${rs(m.old_dues)} in old dues`); }
  if (Number(m.pending_orders || 0) > 3) { s -= 10; notes.push(`${m.pending_orders} orders waiting`); }
  if (Number(m.sales_trend_pct || 0) < -20) { s -= 10; notes.push('Sales down this week'); } else if (Number(m.sales_trend_pct || 0) > 20) { s += 5; notes.push('Sales growing'); }
  if (Number(m.expiring || 0) > 0) { s -= Math.min(10, Number(m.expiring) * 2); notes.push(`${m.expiring} items expiring soon`); }
  s = Math.max(0, Math.min(100, Math.round(s)));
  return { score: s, label: s >= 85 ? 'Excellent' : s >= 70 ? 'Good' : s >= 50 ? 'Needs attention' : 'Risky', notes };
}
function roundPrice(p, mode) {
  const v = Math.max(0, Number(p) || 0);
  if (mode === '9') return Math.max(9, Math.floor(v / 10) * 10 + 9);
  if (mode === '5') return Math.round(v / 5) * 5;
  if (mode === '0') return Math.round(v / 10) * 10;
  return r2(v);
}
const UNITS = { piece: { base: 'piece', f: 1 }, dozen: { base: 'piece', f: 12 }, kg: { base: 'g', f: 1000 }, g: { base: 'g', f: 1 }, litre: { base: 'ml', f: 1000 }, ml: { base: 'ml', f: 1 }, metre: { base: 'cm', f: 100 }, cm: { base: 'cm', f: 1 }, box: { base: 'piece', f: 1 }, packet: { base: 'piece', f: 1 } };
function unitConvert(qty, from, to) {
  const a = UNITS[String(from || '').toLowerCase()], b = UNITS[String(to || '').toLowerCase()];
  if (!a || !b || a.base !== b.base) return null;
  return r2(Number(qty) * a.f / b.f);
}
function sizeSuggest(heightCm, weightKg) {
  const h = Number(heightCm) || 0, w = Number(weightKg) || 0; if (!h && !w) return null;
  const bmi = h ? w / Math.pow(h / 100, 2) : 0;
  let size = 'M';
  if (w) size = w < 50 ? 'S' : w < 65 ? 'M' : w < 80 ? 'L' : w < 95 ? 'XL' : 'XXL';
  else size = h < 155 ? 'S' : h < 165 ? 'M' : h < 175 ? 'L' : 'XL';
  return { size, note: `Suggested size ${size}${bmi ? ` (based on height/weight)` : ''} — please check the size chart too` };
}
function returnWindowOk(deliveredAt, settings, t) {
  if (String(settings.return_on) === '0') return { ok: false, note: 'Returns are off for this store' };
  const days = Math.max(0, Math.round(Number(settings.return_days) || 7));
  if (!deliveredAt) return { ok: true, note: `Return within ${days} days of delivery` };
  const left = Math.ceil((deliveredAt + days * 86400e3 - (t || now())) / 86400e3);
  return left >= 0 ? { ok: true, note: `${left} day${left === 1 ? '' : 's'} left to return` } : { ok: false, note: 'Return window is over' };
}
function reorderSmart(sold30, stock, leadDays) {
  const perDay = Math.max(0, Number(sold30) || 0) / 30; const lead = Math.max(1, Number(leadDays) || 3);
  const need = Math.ceil(perDay * lead * 1.5) - Math.max(0, Number(stock) || 0);
  return { per_day: r2(perDay), order_qty: Math.max(0, need), days_left: perDay > 0 ? Math.floor(Math.max(0, Number(stock) || 0) / perDay) : null };
}
function cashFlowForecast(dailySales, duesTotal, monthlyExpenses) {
  const avg = dailySales && dailySales.length ? dailySales.reduce((a, b) => a + Number(b || 0), 0) / dailySales.length : 0;
  const next30 = r2(avg * 30); const exp = Math.max(0, Number(monthlyExpenses) || 0);
  return { avg_day: r2(avg), next30_sales: next30, dues_expected: r2(Number(duesTotal) || 0), expenses: exp, net: r2(next30 + (Number(duesTotal) || 0) * 0.6 - exp) };
}
// ---- v2.0.4 accounting helpers (pure; unit-tested)
// FIFO ageing: positive ledger amounts are dues, negatives are payments applied to the oldest dues first.
// Returns the still-open amount in each age bucket for one party.
function ageingBuckets(entries, t) {
  const open = []; let balance = 0;
  const rows = [...(entries || [])].sort((a, b) => (a.at || 0) - (b.at || 0) || (a.id || 0) - (b.id || 0));
  for (const e of rows) {
    const amt = r2(e.amount); balance = r2(balance + amt);
    if (amt > 0) open.push({ at: e.at || t, amt });
    else if (amt < 0) { let pay = -amt; while (pay > 0 && open.length) { const take = Math.min(pay, open[0].amt); open[0].amt = r2(open[0].amt - take); pay = r2(pay - take); if (open[0].amt <= 0) open.shift(); } }
  }
  const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  for (const o of open) { const days = Math.max(0, Math.floor(((t || now()) - o.at) / 86400e3)); const k = days <= 30 ? '0-30' : days <= 60 ? '31-60' : days <= 90 ? '61-90' : '90+'; buckets[k] = r2(buckets[k] + o.amt); }
  return { balance: Math.max(0, balance), buckets, oldest_at: open.length ? open[0].at : null };
}
// Trial balance from balanced double-entry rows [{debit, credit, amount}]: per-account debit/credit totals.
function trialBalanceFromEntries(entries) {
  const acc = new Map();
  const add = (name, dr, cr) => { const k = String(name || 'Other'); const cur = acc.get(k) || { account: k, debit: 0, credit: 0 }; cur.debit = r2(cur.debit + dr); cur.credit = r2(cur.credit + cr); acc.set(k, cur); };
  for (const e of entries || []) { const amt = Math.max(0, r2(e.amount)); if (!amt) continue; add(e.debit, amt, 0); add(e.credit, 0, amt); }
  const rows = [...acc.values()].map((x) => ({ ...x, balance: r2(x.debit - x.credit) })).sort((a, b) => a.account.localeCompare(b.account));
  return { rows, total_debit: r2(rows.reduce((a, x) => a + x.debit, 0)), total_credit: r2(rows.reduce((a, x) => a + x.credit, 0)) };
}
// HSN summary from bill lines [{hsn, qty, amount, rate, inclusive}]: taxable value + tax per HSN.
function hsnSummaryCalc(lines) {
  const m = new Map();
  for (const l of lines || []) {
    const hsn = String(l.hsn || '').trim() || '—'; const rate = Math.max(0, Number(l.rate) || 0); const amt = Math.max(0, r2(l.amount));
    const taxable = l.inclusive && rate > 0 ? r2(amt * 100 / (100 + rate)) : amt; const tax = l.inclusive ? r2(amt - taxable) : r2(amt * rate / 100);
    const cur = m.get(hsn) || { hsn, qty: 0, taxable: 0, tax: 0, cgst: 0, sgst: 0, rate };
    cur.qty += Number(l.qty) || 0; cur.taxable = r2(cur.taxable + taxable); cur.tax = r2(cur.tax + tax); cur.cgst = r2(cur.cgst + tax / 2); cur.sgst = r2(cur.sgst + tax / 2); cur.rate = rate;
    m.set(hsn, cur);
  }
  return [...m.values()].sort((a, b) => b.taxable - a.taxable);
}
// Users merge: normal parties + website customers become one profile per phone (no duplicates).
function mergeUsersCalc(normal, website) {
  const byPhone = new Map(); const noPhone = [];
  const put = (u, kind) => {
    const ph = String(u.phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!ph) { noPhone.push({ ...u, type: kind, khata: !!u.party_id, badge: kind === 'website' ? 'Website' : 'Normal' }); return; }
    const cur = byPhone.get(ph) || { phone: ph, name: '', email: '', party_id: null, customer_id: null, orders: 0, baki: 0, coins: 0, normal: false, website: false };
    if (kind === 'normal') { cur.normal = true; cur.party_id = u.party_id || u.id || cur.party_id; cur.baki = r2(u.baki || u.balance || 0); }
    else { cur.website = true; cur.customer_id = u.customer_id || u.id || cur.customer_id; cur.orders = Number(u.orders) || 0; cur.email = u.email || cur.email; }
    cur.name = u.name || cur.name; cur.coins = Math.max(cur.coins || 0, Number(u.coins) || 0);
    byPhone.set(ph, cur);
  };
  for (const u of normal || []) put(u, 'normal');
  for (const u of website || []) put(u, 'website');
  const finish = (u) => ({ ...u, khata: !!u.party_id, type: u.normal && u.website ? 'both' : u.website ? 'website' : 'normal', badge: u.normal && u.website ? 'Both · Khata' : u.website ? 'Website' : 'Normal' });
  return [...byPhone.values()].map(finish).concat(noPhone.map(finish)).sort((a, b) => (b.baki || 0) - (a.baki || 0) || String(a.name).localeCompare(String(b.name)));
}
function deadStockSalePrice(buy, sell, daysIdle) {
  const s = Math.max(0, Number(sell) || 0), b = Math.max(0, Number(buy) || 0), d = Number(daysIdle) || 0;
  const off = d >= 180 ? 40 : d >= 90 ? 30 : d >= 60 ? 20 : d >= 30 ? 10 : 0;
  const price = Math.max(b > 0 ? r2(b * 1.05) : 1, r2(s * (1 - off / 100)));
  return { off_pct: off, price, note: off ? `Try ${off}% off to clear this stock` : 'Still fresh — no discount needed' };
}
// AI fallback templates (used when the free Workers AI tier is unavailable or exhausted — posting/billing never stops)
function aiDescriptionTemplate(p) {
  const bits = [`${p.name} — available at our shop.`];
  if (p.category) bits.push(`Category: ${p.category}.`);
  if (p.sell_price) bits.push(`Price ${rs(p.sell_price)}${p.mrp && Number(p.mrp) > Number(p.sell_price) ? ` (MRP ${rs(p.mrp)})` : ''}.`);
  bits.push('Quality checked before packing. Cash on Delivery and UPI accepted. Order now — stock is limited!');
  return bits.join(' ');
}
function aiTagsTemplate(name, category) {
  const words = String(name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2);
  const tags = [...new Set([...words, String(category || '').toLowerCase()].filter(Boolean))].slice(0, 8);
  return tags.join(', ');
}
function aiReplyTemplate(kind, ctx) {
  if (kind === 'price') return `Hello! The price is ${rs(ctx.price)}. You can order from our online store or visit the shop. Thank you!`;
  if (kind === 'stock') return ctx.in_stock ? 'Yes, it is in stock. You can order now.' : 'Sorry, it is out of stock right now. We will inform you when it comes back.';
  if (kind === 'delivery') return `Delivery usually takes ${ctx.days || 3} days. Cash on Delivery is available.`;
  if (kind === 'return') return ctx.return_on ? `You can return within ${ctx.days || 7} days of delivery if the product is unused.` : 'Sorry, returns are not available for this order. Please contact the shop for help.';
  return 'Thank you for your message! We will reply shortly. For urgent help, please call the shop.';
}
function aiBannerTextTemplate(offer) { return { title: offer.title || 'Special Offer!', text: offer.text || 'Limited time — order now and save big.' }; }
// store language (Step 14): English default, Hindi customer choice. Keys used by store pages.
const STORE_STR = {
  en: { add: 'Add', buy_now: 'Buy now', cart: 'Cart', checkout: 'Checkout', search: 'Search products', home: 'Home', categories: 'Categories', my_orders: 'My orders', track: 'Track order', account: 'My account', login: 'Login', logout: 'Logout', place_order: 'Place order', total: 'Total', delivery: 'Delivery', free: 'FREE', in_stock: 'In stock', out_stock: 'Out of stock', qty: 'Qty', name: 'Your name', phone: 'Mobile number', address: 'Full address', pin: 'PIN code', pay_upi: 'Pay by UPI', pay_cod: 'Cash on Delivery', order_done: 'Order placed!', wishlist: 'Wishlist', compare: 'Compare', reviews: 'Reviews', ask_wa: 'Ask on WhatsApp', call: 'Call', shop_now: 'Shop now', new_arrivals: 'New arrivals', best_sellers: 'Best sellers', top_deals: 'Top deals', our_businesses: 'Our Businesses', pay_now: 'Pay now', submit_utr: 'Submit UTR', write_review: 'Write a review', ask_question: 'Ask a question', back: 'Back', continue: 'Continue', apply: 'Apply', coupon: 'Coupon code', coins: 'Bcoin', earn: 'You will earn', redeem: 'Use Bcoin', track_hint: 'Enter your order number and mobile number' },
  hi: { add: 'जोड़ें', buy_now: 'अभी खरीदें', cart: 'कार्ट', checkout: 'चेकआउट', search: 'प्रोडक्ट खोजें', home: 'होम', categories: 'श्रेणियाँ', my_orders: 'मेरे ऑर्डर', track: 'ऑर्डर ट्रैक करें', account: 'मेरा खाता', login: 'लॉगिन', logout: 'लॉगआउट', place_order: 'ऑर्डर करें', total: 'कुल', delivery: 'डिलीवरी', free: 'मुफ़्त', in_stock: 'स्टॉक में है', out_stock: 'स्टॉक ख़त्म', qty: 'मात्रा', name: 'आपका नाम', phone: 'मोबाइल नंबर', address: 'पूरा पता', pin: 'पिन कोड', pay_upi: 'UPI से भुगतान', pay_cod: 'कैश ऑन डिलीवरी', order_done: 'ऑर्डर हो गया!', wishlist: 'विशलिस्ट', compare: 'तुलना करें', reviews: 'रिव्यू', ask_wa: 'WhatsApp पर पूछें', call: 'कॉल करें', shop_now: 'अभी खरीदें', new_arrivals: 'नए प्रोडक्ट', best_sellers: 'सबसे ज़्यादा बिकने वाले', top_deals: 'टॉप डील्स', our_businesses: 'हमारी दुकानें', pay_now: 'अभी भुगतान करें', submit_utr: 'UTR भेजें', write_review: 'रिव्यू लिखें', ask_question: 'सवाल पूछें', back: 'वापस', continue: 'आगे बढ़ें', apply: 'लागू करें', coupon: 'कूपन कोड', coins: 'Bcoin', earn: 'आपको मिलेंगे', redeem: 'Bcoin इस्तेमाल करें', track_hint: 'अपना ऑर्डर नंबर और मोबाइल नंबर डालें' },
};
const storeStr = (lang, key) => (STORE_STR[lang] && STORE_STR[lang][key]) || STORE_STR.en[key] || key;
// App Store catalogue (Step 65): 20 website-builder apps. premium price in ₹ (one-time), 0 = free.
const STORE_APPS = [
  { id: 'payment-gateway', name: 'Payment Gateway', desc: 'UPI + UTR approval and Razorpay card payments in your store.', premium: 499 },
  { id: 'whatsapp-chat', name: 'WhatsApp Chat', desc: 'Floating WhatsApp button and order-on-WhatsApp for customers.', premium: 0 },
  { id: 'delivery-app', name: 'Delivery App', desc: 'Delivery boys, live tracking, pickup tokens and delivery OTP.', premium: 399 },
  { id: 'seo-app', name: 'SEO App', desc: 'Google-friendly titles, descriptions and sitemap for your store.', premium: 299 },
  { id: 'marketing-app', name: 'Marketing App', desc: 'Offers, festival banners, announcements and social posts.', premium: 299 },
  { id: 'review-app', name: 'Review App', desc: 'Customer ratings, photo reviews and review replies.', premium: 0 },
  { id: 'live-chat', name: 'Live Chat', desc: 'Chat with store visitors and answer product questions.', premium: 399 },
  { id: 'coupon-app', name: 'Coupon App', desc: 'Coupons, auto-apply offers and first-order discounts.', premium: 0 },
  { id: 'wholesale-app', name: 'Wholesale App', desc: 'Wholesale prices and bulk packs for bulk buyers.', premium: 299 },
  { id: 'pdf-invoice', name: 'PDF Invoice', desc: 'GST invoices and bill PDFs customers can download.', premium: 199 },
  { id: 'abandoned-cart', name: 'Abandoned Cart', desc: 'Remind customers who left items in the cart.', premium: 299 },
  { id: 'announcement-bar', name: 'Announcement Bar', desc: 'Top bar message: offers, delivery news, shop status.', premium: 0 },
  { id: 'popup-offer', name: 'Popup Offer', desc: 'Offer popup for first-time visitors.', premium: 199 },
  { id: 'instagram-feed', name: 'Instagram Feed', desc: 'Show your Instagram posts inside the store.', premium: 199 },
  { id: 'stock-alert', name: 'Stock Alert', desc: 'Back-in-stock and price-drop alerts for customers.', premium: 0 },
  { id: 'bcoin-loyalty', name: 'Bcoin Loyalty', desc: 'Bcoin rewards, spin & win, stamps and referral coins.', premium: 0 },
  { id: 'trust-badge', name: 'Trust Badge', desc: 'Authenticity QR and trust badges on products.', premium: 199 },
  { id: 'email-marketing', name: 'Email Marketing', desc: 'Send offer emails to your customers.', premium: 399 },
  { id: 'quick-buy', name: 'Quick Buy', desc: 'One-tap buy buttons and sticky buy bar.', premium: 0 },
  { id: 'sticky-cart', name: 'Sticky Cart', desc: 'Cart bar that stays visible while scrolling.', premium: 0 },
];
const STORE_APP_IDS = STORE_APPS.map((a) => a.id);
const storeApp = (id) => STORE_APPS.find((a) => a.id === id) || null;
// where each app's Open button goes: an app screen route, or 'sheet:<route>' for a settings sheet with a link to the related screen
const APP_OPEN = {
  'payment-gateway': 'payments', 'whatsapp-chat': 'store', 'delivery-app': 'delivery', 'seo-app': 'store',
  'marketing-app': 'offers', 'review-app': 'customers', 'live-chat': 'customers', 'coupon-app': 'coupons',
  'wholesale-app': 'items', 'pdf-invoice': 'settings', 'abandoned-cart': 'sheet:orders', 'announcement-bar': 'store',
  'popup-offer': 'store', 'instagram-feed': 'store/design', 'stock-alert': 'customers', 'bcoin-loyalty': 'coins',
  'trust-badge': 'store', 'email-marketing': 'webhooks', 'quick-buy': 'store/design', 'sticky-cart': 'store/design',
};

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371, t = (d) => d * Math.PI / 180; const a = Math.sin(t(lat2 - lat1) / 2) ** 2 + Math.cos(t(lat1)) * Math.cos(t(lat2)) * Math.sin(t(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)) * 10) / 10;
}
function coinEarnMult(settings, atMs) {
  const days = String(settings.double_coin_days || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!days.length) return 1;
  const ist = new Date((atMs || Date.now()) + 5.5 * 3600e3);
  const wd = ist.getUTCDay();
  const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const full = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const dateStr = ist.toISOString().slice(0, 10);
  return (days.includes(String(wd)) || days.includes(names[wd]) || days.includes(full[wd]) || days.includes(dateStr)) ? 2 : 1;
}
