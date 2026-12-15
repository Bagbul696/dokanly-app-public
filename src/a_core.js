// B Pay Store — online shop + counter billing + stock. One Cloudflare Worker + D1 (binding DB). Built by tools/build.mjs.
// ---------------------------------------------------------------- basics
const APP_VERSION = '2.3.0';
const now = () => Date.now();
function safeJson(v, dflt) { try { const x = JSON.parse(v); return x === null || x === undefined ? dflt : x; } catch (_) { return dflt; } }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const rs = (n) => '₹' + r2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pctOff = (mrp, p) => mrp && p && mrp > p ? Math.round((1 - p / mrp) * 100) : 0;
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
const IST = 5.5 * 3600e3;
const dayOf = (t) => new Date(t + IST).toISOString().slice(0, 10);
const fmtDate = (t) => dayOf(t).split('-').reverse().join('/');
const fmtTime = (t) => { const d = new Date(t + IST); const h = d.getUTCHours(), m = String(d.getUTCMinutes()).padStart(2, '0'); return `${(h % 12) || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
const fmtDateTime = (t) => `${fmtDate(t)} ${fmtTime(t)}`;
const dayStart = (t) => Date.parse(dayOf(t) + 'T00:00:00Z') - IST;
const monthStart = (t) => Date.parse(dayOf(t).slice(0, 7) + '-01T00:00:00Z') - IST;
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self'; style-src 'self'; connect-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function headers(h = {}) {
  return { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin',
    'strict-transport-security': 'max-age=31536000; includeSubDomains', 'permissions-policy': 'camera=(self), microphone=(), geolocation=(), payment=()', 'cross-origin-opener-policy': 'same-origin', ...h };
}
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h }) });
const html = (body, status = 200, h = {}) => new Response(body, { status, headers: headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...h }) });
const bad = (msg, status = 400, extra = {}) => json({ ok: false, error: msg, ...extra }, status);
async function sha256hex(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
const randHex = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
function safeEq(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const str = (v, max = 200) => (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, max) : '';
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };

// ---------------------------------------------------------------- schema (multi-shop: every business row has shop_id; additive migrations — each step runs once, in order; never edit an old step, add a new one)
const MIGRATIONS = [
  [
    `CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)`,
    `CREATE TABLE IF NOT EXISTS shops (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, owner_name TEXT, business_type TEXT, blocked INTEGER DEFAULT 0, created_at INTEGER, last_active_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS shop_settings (shop_id INTEGER NOT NULL, k TEXT NOT NULL, v TEXT, PRIMARY KEY (shop_id, k))`,
    `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, mobile TEXT NOT NULL UNIQUE, name TEXT, pw_hash TEXT NOT NULL, salt TEXT NOT NULL, iter INTEGER NOT NULL, is_platform INTEGER DEFAULT 0, created_at INTEGER, last_login_at INTEGER, pw_changed_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS sessions (id_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, created_at INTEGER, expires_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER, start INTEGER)`,
    `CREATE TABLE IF NOT EXISTS images (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, mime TEXT NOT NULL, data TEXT NOT NULL, size INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, icon TEXT, sort INTEGER DEFAULT 100, UNIQUE (shop_id, slug))`,
    `CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, slug TEXT, category TEXT, description TEXT, photos TEXT DEFAULT '[]',
       buy_price REAL DEFAULT 0, sell_price REAL NOT NULL, mrp REAL, stock INTEGER NOT NULL DEFAULT 0, low_stock INTEGER DEFAULT 3, barcode TEXT, sku TEXT,
       active INTEGER DEFAULT 1, deleted INTEGER DEFAULT 0, created_at INTEGER, updated_at INTEGER)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS products_barcode ON products (shop_id, barcode) WHERE barcode IS NOT NULL AND barcode <> ''`,
    `CREATE INDEX IF NOT EXISTS products_shop ON products (shop_id, deleted, category)`,
    `CREATE TABLE IF NOT EXISTS stock_moves (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT, buy_price REAL, party_id INTEGER, note TEXT, stock_after INTEGER, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS stock_moves_p ON stock_moves (shop_id, product_id, at)`,
    `CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, no TEXT NOT NULL, token TEXT UNIQUE, name TEXT, phone TEXT, address TEXT, city TEXT, pin TEXT, state TEXT,
       items_total REAL, ship_fee REAL, cod_fee REAL, total REAL, pay_method TEXT, pay_status TEXT, utr TEXT, status TEXT, courier TEXT, tracking_no TEXT, stock_applied INTEGER DEFAULT 0,
       note TEXT, created_at INTEGER, updated_at INTEGER, confirmed_at INTEGER, shipped_at INTEGER, delivered_at INTEGER, cancelled_at INTEGER, UNIQUE (shop_id, no))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS orders_utr ON orders (shop_id, utr) WHERE utr IS NOT NULL`,
    `CREATE TABLE IF NOT EXISTS order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, order_id INTEGER NOT NULL, product_id INTEGER, name TEXT, qty INTEGER, price REAL, buy_price REAL)`,
    `CREATE INDEX IF NOT EXISTS order_items_o ON order_items (order_id)`,
    `CREATE TABLE IF NOT EXISTS bills (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, no INTEGER NOT NULL, token TEXT UNIQUE, party_id INTEGER, customer_name TEXT, phone TEXT, subtotal REAL, discount REAL, total REAL, pay_mode TEXT, paid REAL, due REAL, status TEXT DEFAULT 'ok', created_at INTEGER, UNIQUE (shop_id, no))`,
    `CREATE TABLE IF NOT EXISTS bill_items (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, bill_id INTEGER NOT NULL, product_id INTEGER, name TEXT, qty INTEGER, price REAL, mrp REAL, buy_price REAL)`,
    `CREATE INDEX IF NOT EXISTS bill_items_b ON bill_items (bill_id)`,
    `CREATE TABLE IF NOT EXISTS parties (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, type TEXT NOT NULL, name TEXT, phone TEXT, created_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS parties_s ON parties (shop_id, type, phone)`,
    `CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, party_id INTEGER NOT NULL, amount REAL NOT NULL, kind TEXT, ref TEXT, note TEXT, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS ledger_p ON ledger (shop_id, party_id)`,
  ],
  [ // v2 (1.1): recycle bin (soft delete) + per-shop activity log
    `ALTER TABLE products ADD COLUMN deleted_at INTEGER`,
    `ALTER TABLE products ADD COLUMN deleted_barcode TEXT`,
    `ALTER TABLE bills ADD COLUMN deleted_at INTEGER`,
    `ALTER TABLE bills ADD COLUMN deleted_by TEXT`,
    `CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, user_id INTEGER, user_name TEXT, type TEXT NOT NULL, action TEXT NOT NULL, ref TEXT, summary TEXT, data TEXT, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS audit_s ON audit (shop_id, type, id)`,
  ],
  [ // v3 (1.5): shopkeeper invites shopkeeper — which shop's link a new shop signed up through (tracking only, no money logic)
    `ALTER TABLE shops ADD COLUMN referred_by_shop_id INTEGER`,
    `CREATE INDEX IF NOT EXISTS shops_ref ON shops (referred_by_shop_id)`,
  ],
  [ // v4 (1.6): Dokanly Premium (paid to the platform owner by UPI, approved by hand) + house ads for free shops
    `ALTER TABLE shops ADD COLUMN premium_until INTEGER`,
    `CREATE TABLE IF NOT EXISTS premium_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, plan TEXT NOT NULL, amount REAL, utr TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created_at INTEGER, decided_at INTEGER, decided_by INTEGER)`,
    `CREATE INDEX IF NOT EXISTS premium_requests_s ON premium_requests (shop_id, id)`,
    `CREATE TABLE IF NOT EXISTS ads (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, link TEXT, image_id INTEGER, places TEXT NOT NULL DEFAULT 'home', active INTEGER NOT NULL DEFAULT 1, impressions INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, created_at INTEGER)`,
    `INSERT INTO ads (title, body, link, places, active, impressions, clicks, created_at) SELECT 'Dokanly Premium', 'No ads, all 5 store themes, Premium badge. From Rs 49/month.', '/app#premium', 'home,bottom', 1, 0, 0, 0 WHERE NOT EXISTS (SELECT 1 FROM ads)`,
    `INSERT INTO ads (title, body, link, places, active, impressions, clicks, created_at) SELECT 'Make your own free online shop', 'Billing, stock & online dokan app for shopkeepers. Free on Dokanly.', '/', 'store', 1, 0, 0, 0 WHERE (SELECT COUNT(*) FROM ads) = 1`,
  ],
  [ // v5 (1.7): supported phone models per item ("Narzo 30, Redmi 9") — one glass fits many phones; nullable, additive
    `ALTER TABLE products ADD COLUMN supported_models TEXT`,
  ],
  [ // v6 (1.13): company / brand per item (RACE, FIRE, Tyvon) — nullable, additive
    `ALTER TABLE products ADD COLUMN company TEXT`,
  ],
  [ // v7 (1.16): optional photo per category (image id) — nullable, additive
    `ALTER TABLE categories ADD COLUMN photo INTEGER`,
  ],
  [ // v8 (1.21): Phase 3 — coins & loyalty, online-store coupons, staff attendance + salary. Additive only.
    `ALTER TABLE bills ADD COLUMN coins_used INTEGER DEFAULT 0`,
    `ALTER TABLE bills ADD COLUMN coins_earned INTEGER DEFAULT 0`,
    `ALTER TABLE bills ADD COLUMN coin_value REAL DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN coupon_code TEXT`,
    `ALTER TABLE orders ADD COLUMN discount REAL DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN coins INTEGER DEFAULT 0`,
    `CREATE TABLE IF NOT EXISTS coin_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, party_id INTEGER NOT NULL, delta INTEGER NOT NULL, kind TEXT, ref TEXT, note TEXT, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS coin_ledger_p ON coin_ledger (shop_id, party_id)`,
    `CREATE TABLE IF NOT EXISTS coupons (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, code TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'percent', value REAL NOT NULL DEFAULT 0, min_order REAL NOT NULL DEFAULT 0, expires_at INTEGER, active INTEGER NOT NULL DEFAULT 1, used_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER, UNIQUE (shop_id, code))`,
    `CREATE TABLE IF NOT EXISTS staff (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT, monthly_salary REAL NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, staff_id INTEGER NOT NULL, day TEXT NOT NULL, present INTEGER NOT NULL DEFAULT 0, UNIQUE (shop_id, staff_id, day))`,
    `CREATE TABLE IF NOT EXISTS salary_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, staff_id INTEGER NOT NULL, month TEXT NOT NULL, amount REAL NOT NULL, note TEXT, paid_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS salary_payments_s ON salary_payments (shop_id, staff_id, month)`,
  ],
  // v9 (v2.0.0 combined build): variants, multi-business, Bcoin accounts, customer accounts, payments, App Store,
  // delivery, returns, expenses, offers, chat, reviews, backups and the rest of the approved plan. Additive only.
  [
    `ALTER TABLE shops ADD COLUMN owner_id INTEGER`,
    `ALTER TABLE products ADD COLUMN expiry_date TEXT`,
    `ALTER TABLE products ADD COLUMN unit TEXT`,
    `ALTER TABLE products ADD COLUMN unit_qty REAL`,
    `ALTER TABLE products ADD COLUMN size_chart TEXT`,
    `ALTER TABLE products ADD COLUMN video_url TEXT`,
    `ALTER TABLE products ADD COLUMN care_guide TEXT`,
    `ALTER TABLE products ADD COLUMN warranty_months INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN wholesale_price REAL`,
    `ALTER TABLE products ADD COLUMN wholesale_min INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN is_rental INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN rental_price REAL`,
    `ALTER TABLE products ADD COLUMN is_secondhand INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN preorder_on INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN preorder_price REAL`,
    `ALTER TABLE products ADD COLUMN tags TEXT`,
    `ALTER TABLE products ADD COLUMN stock_location TEXT`,
    `ALTER TABLE products ADD COLUMN serial_track INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN subscribe_on INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN weight_kg REAL`,
    `ALTER TABLE products ADD COLUMN authentic_code TEXT`,
    `ALTER TABLE products ADD COLUMN cost_price REAL`,
    `ALTER TABLE bill_items ADD COLUMN variant_id INTEGER`,
    `ALTER TABLE bill_items ADD COLUMN variant_name TEXT`,
    `ALTER TABLE order_items ADD COLUMN variant_id INTEGER`,
    `ALTER TABLE order_items ADD COLUMN variant_name TEXT`,
    `ALTER TABLE stock_moves ADD COLUMN variant_id INTEGER`,
    `ALTER TABLE bills ADD COLUMN gstin TEXT`,
    `ALTER TABLE bills ADD COLUMN tax_json TEXT`,
    `ALTER TABLE bills ADD COLUMN invoice_no TEXT`,
    `ALTER TABLE bills ADD COLUMN customer_id INTEGER`,
    `ALTER TABLE bills ADD COLUMN hold_note TEXT`,
    `ALTER TABLE bills ADD COLUMN warranty_until INTEGER`,
    `ALTER TABLE bills ADD COLUMN emi_json TEXT`,
    `ALTER TABLE bills ADD COLUMN gift_card_code TEXT`,
    `ALTER TABLE bills ADD COLUMN wallet_used REAL DEFAULT 0`,
    `ALTER TABLE bills ADD COLUMN split_json TEXT`,
    `ALTER TABLE bills ADD COLUMN delivery_json TEXT`,
    `ALTER TABLE bills ADD COLUMN signature TEXT`,
    `ALTER TABLE bills ADD COLUMN photo_id INTEGER`,
    `ALTER TABLE bills ADD COLUMN return_status TEXT`,
    `ALTER TABLE bills ADD COLUMN channel TEXT DEFAULT 'counter'`,
    `ALTER TABLE bills ADD COLUMN group_id TEXT`,
    `ALTER TABLE bills ADD COLUMN subscription_id INTEGER`,
    `ALTER TABLE bills ADD COLUMN preorder INTEGER DEFAULT 0`,
    `ALTER TABLE bills ADD COLUMN urgent INTEGER DEFAULT 0`,
    `ALTER TABLE bills ADD COLUMN service_id INTEGER`,
    `ALTER TABLE bills ADD COLUMN coins_phone TEXT`, `ALTER TABLE bills ADD COLUMN staff_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN customer_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN slot TEXT`,
    `ALTER TABLE orders ADD COLUMN instruction TEXT`,
    `ALTER TABLE orders ADD COLUMN gift_message TEXT`,
    `ALTER TABLE orders ADD COLUMN delivery_otp TEXT`,
    `ALTER TABLE orders ADD COLUMN pickup_token TEXT`,
    `ALTER TABLE orders ADD COLUMN boy_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN zone TEXT`,
    `ALTER TABLE orders ADD COLUMN coin_used INTEGER DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN coin_value REAL DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN wallet_used REAL DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN gift_card_code TEXT`,
    `ALTER TABLE orders ADD COLUMN gift_card_used REAL DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN group_id TEXT`,
    `ALTER TABLE orders ADD COLUMN group_token TEXT`,
    `ALTER TABLE orders ADD COLUMN rzp_link_id TEXT`,
    `ALTER TABLE orders ADD COLUMN rzp_status TEXT`,
    `ALTER TABLE orders ADD COLUMN return_status TEXT`,
    `ALTER TABLE orders ADD COLUMN return_reason TEXT`,
    `ALTER TABLE orders ADD COLUMN cancel_reason TEXT`,
    `ALTER TABLE orders ADD COLUMN preorder INTEGER DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN urgent INTEGER DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN delivered_at INTEGER`,
    `ALTER TABLE orders ADD COLUMN packing_photo INTEGER`,
    `ALTER TABLE orders ADD COLUMN delivery_photo INTEGER`,
    `ALTER TABLE orders ADD COLUMN distance_km REAL`,
    `ALTER TABLE orders ADD COLUMN emi_json TEXT`,
    `ALTER TABLE orders ADD COLUMN subscription_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN address_lat REAL`,
    `ALTER TABLE orders ADD COLUMN address_lng REAL`,
    `ALTER TABLE orders ADD COLUMN landmark TEXT`,
    `ALTER TABLE orders ADD COLUMN negotiated_price REAL`,
    `ALTER TABLE orders ADD COLUMN negotiation_status TEXT`,
    `ALTER TABLE orders ADD COLUMN exchange_json TEXT`,
    `ALTER TABLE orders ADD COLUMN coins_phone TEXT`,
    `ALTER TABLE parties ADD COLUMN gstin TEXT`,
    `ALTER TABLE parties ADD COLUMN address TEXT`,
    `ALTER TABLE parties ADD COLUMN credit_days INTEGER DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN rating INTEGER DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN baki_limit REAL`,
    `ALTER TABLE parties ADD COLUMN baki_due_date INTEGER`,
    `ALTER TABLE parties ADD COLUMN guarantor_name TEXT`,
    `ALTER TABLE parties ADD COLUMN guarantor_phone TEXT`,
    `ALTER TABLE parties ADD COLUMN credit_score INTEGER`,
    `ALTER TABLE parties ADD COLUMN blocked INTEGER DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN group_name TEXT`,
    `ALTER TABLE parties ADD COLUMN birthday TEXT`,
    `ALTER TABLE parties ADD COLUMN anniversary TEXT`,
    `ALTER TABLE parties ADD COLUMN size_pref TEXT`,
    `ALTER TABLE parties ADD COLUMN advance_balance REAL DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN customer_id INTEGER`,
    `ALTER TABLE parties ADD COLUMN referral_code TEXT`,
    `ALTER TABLE parties ADD COLUMN referred_by TEXT`,
    `ALTER TABLE parties ADD COLUMN loyalty_level TEXT`,
    `ALTER TABLE parties ADD COLUMN last_order_at INTEGER`,
    `ALTER TABLE parties ADD COLUMN total_spent REAL DEFAULT 0`,
    `ALTER TABLE parties ADD COLUMN notes TEXT`,
    `ALTER TABLE parties ADD COLUMN credit_plan TEXT`,
    `ALTER TABLE coupons ADD COLUMN scope TEXT DEFAULT 'all'`,
    `ALTER TABLE coupons ADD COLUMN scope_id TEXT`,
    `ALTER TABLE coupons ADD COLUMN first_order_only INTEGER DEFAULT 0`,
    `ALTER TABLE coupons ADD COLUMN auto_apply INTEGER DEFAULT 0`,
    `ALTER TABLE coupons ADD COLUMN max_discount REAL`,
    `ALTER TABLE coupons ADD COLUMN starts_at INTEGER`,
    `ALTER TABLE coupons ADD COLUMN category TEXT`,
    `ALTER TABLE staff ADD COLUMN pin_hash TEXT`,
    `ALTER TABLE staff ADD COLUMN photo_id INTEGER`,
    `ALTER TABLE staff ADD COLUMN doc_json TEXT`,
    `ALTER TABLE staff ADD COLUMN id_card_no TEXT`,
    `ALTER TABLE staff ADD COLUMN target REAL DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN commission_pct REAL DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN leave_days INTEGER DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN overtime_hours REAL DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN incentive REAL DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN login_photo INTEGER`,
    `ALTER TABLE staff ADD COLUMN fingerprint_on INTEGER DEFAULT 0`,
    `ALTER TABLE staff ADD COLUMN salary_date INTEGER DEFAULT 1`,
    `ALTER TABLE attendance ADD COLUMN photo_id INTEGER`,
    `ALTER TABLE attendance ADD COLUMN lat REAL`,
    `ALTER TABLE attendance ADD COLUMN lng REAL`,
    `ALTER TABLE attendance ADD COLUMN in_at INTEGER`,
    `ALTER TABLE attendance ADD COLUMN out_at INTEGER`,
    `ALTER TABLE categories ADD COLUMN offer_pct REAL DEFAULT 0`,
    `ALTER TABLE categories ADD COLUMN active INTEGER DEFAULT 1`,
    `CREATE TABLE IF NOT EXISTS owner_settings (owner_id INTEGER NOT NULL, k TEXT NOT NULL, v TEXT, PRIMARY KEY (owner_id, k))`,
    `CREATE TABLE IF NOT EXISTS product_variants (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, name TEXT NOT NULL, price REAL NOT NULL DEFAULT 0, mrp REAL, buy_price REAL, stock INTEGER NOT NULL DEFAULT 0, barcode TEXT, photo INTEGER, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS variants_p ON product_variants (shop_id, product_id)`,
    `CREATE TABLE IF NOT EXISTS batches (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, batch_no TEXT, qty INTEGER NOT NULL DEFAULT 0, expiry_date TEXT, buy_price REAL, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS price_history (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, sell_price REAL, mrp REAL, buy_price REAL, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS stock_transfers (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER, from_shop_id INTEGER, to_shop_id INTEGER, product_id INTEGER, to_product_id INTEGER, variant_id INTEGER, qty INTEGER NOT NULL DEFAULT 0, note TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS stock_transfer_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, from_shop INTEGER NOT NULL, to_shop INTEGER NOT NULL, product_id INTEGER NOT NULL, variant_id INTEGER, qty INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created_at INTEGER, decided_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, category TEXT NOT NULL DEFAULT 'Other', amount REAL NOT NULL, note TEXT, photo_id INTEGER, at INTEGER, created_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS expenses_s ON expenses (shop_id, at)`,
    `CREATE TABLE IF NOT EXISTS day_closes (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, day TEXT NOT NULL, opening_cash REAL, cash_sales REAL, upi_sales REAL, dues_received REAL, expenses REAL, counted_cash REAL, diff REAL, note TEXT, at INTEGER, UNIQUE (shop_id, day))`,
    `CREATE TABLE IF NOT EXISTS cash_counts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, day TEXT, notes_json TEXT, total REAL, expected REAL, diff REAL, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS returns (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, bill_id INTEGER, order_id INTEGER, party_id INTEGER, customer_name TEXT, phone TEXT, items_json TEXT, amount REAL NOT NULL DEFAULT 0, refund_mode TEXT, reason TEXT, status TEXT NOT NULL DEFAULT 'done', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS warranties (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, bill_id INTEGER, order_id INTEGER, product_id INTEGER, variant_id INTEGER, serial TEXT, customer_name TEXT, customer_phone TEXT, months INTEGER NOT NULL DEFAULT 0, starts_at INTEGER, ends_at INTEGER, expires_at INTEGER, card_no TEXT, product_name TEXT, claim_status TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS warranty_claims (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, warranty_id INTEGER NOT NULL, issue TEXT, status TEXT NOT NULL DEFAULT 'open', resolution TEXT, resolved_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS delivery_boys (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT, pin_hash TEXT, salt TEXT, token TEXT, active INTEGER NOT NULL DEFAULT 1, lat REAL, lng REAL, loc_at INTEGER, rating_sum REAL NOT NULL DEFAULT 0, rating_count INTEGER NOT NULL DEFAULT 0, deliveries INTEGER NOT NULL DEFAULT 0, cash_collected REAL NOT NULL DEFAULT 0, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS queue_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, token_no INTEGER NOT NULL, phone TEXT, name TEXT, status TEXT NOT NULL DEFAULT 'waiting', day TEXT, called_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, email TEXT, google_sub TEXT, pw_hash TEXT, salt TEXT, iter INTEGER, size_pref TEXT, birthday TEXT, created_at INTEGER, last_login_at INTEGER)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS customers_email ON customers (email) WHERE email IS NOT NULL AND email<>''`,
    `CREATE UNIQUE INDEX IF NOT EXISTS customers_google ON customers (google_sub) WHERE google_sub IS NOT NULL AND google_sub<>''`,
    `CREATE TABLE IF NOT EXISTS customer_sessions (id_hash TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, created_at INTEGER, expires_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS customer_addresses (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, label TEXT, name TEXT, phone TEXT, address TEXT, city TEXT, pin TEXT, state TEXT, landmark TEXT, lat REAL, lng REAL, is_default INTEGER NOT NULL DEFAULT 0, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS customer_otps (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, code_hash TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'reset', expires_at INTEGER, used INTEGER NOT NULL DEFAULT 0, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS wishlists (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, phone TEXT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'wish', share_token TEXT, last_price REAL, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS price_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, phone TEXT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, target_price REAL, last_price REAL, active INTEGER NOT NULL DEFAULT 1, notified_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS stock_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, phone TEXT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, notified_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS category_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, phone TEXT, shop_id INTEGER NOT NULL, category TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, customer_id INTEGER, name TEXT, phone TEXT, stars INTEGER NOT NULL DEFAULT 5, text TEXT, photo_id INTEGER, helpful INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'shown', reply TEXT, verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS reviews_p ON reviews (shop_id, product_id)`,
    `CREATE TABLE IF NOT EXISTS product_qna (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, name TEXT, question TEXT NOT NULL, answer TEXT, asked_at INTEGER, answered_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS product_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER, phone TEXT, name TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, question TEXT NOT NULL, options_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS poll_votes (id INTEGER PRIMARY KEY AUTOINCREMENT, poll_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, voter TEXT, choice INTEGER NOT NULL DEFAULT 0, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS complaints (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER, phone TEXT, name TEXT, text TEXT, status TEXT NOT NULL DEFAULT 'open', reply TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, title TEXT NOT NULL, body TEXT, active INTEGER NOT NULL DEFAULT 1, expires_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER, phone TEXT, name TEXT, product_id INTEGER, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER, updated_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS bcoin_accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL, phone TEXT NOT NULL, balance INTEGER NOT NULL DEFAULT 0, created_at INTEGER, UNIQUE (owner_id, phone))`,
    `CREATE TABLE IF NOT EXISTS bcoin_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, shop_id INTEGER, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT, note TEXT, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS bcoin_ledger_a ON bcoin_ledger (account_id, id)`,
    `CREATE TABLE IF NOT EXISTS wallets (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, phone TEXT NOT NULL, name TEXT, balance REAL NOT NULL DEFAULT 0, created_at INTEGER, UNIQUE (shop_id, phone))`,
    `CREATE TABLE IF NOT EXISTS wallet_tx (id INTEGER PRIMARY KEY AUTOINCREMENT, wallet_id INTEGER, shop_id INTEGER NOT NULL, delta REAL NOT NULL, kind TEXT, ref TEXT, note TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS gift_cards (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, code TEXT NOT NULL, amount REAL NOT NULL, balance REAL NOT NULL, buyer_phone TEXT, receiver_phone TEXT, message TEXT, hide_sender INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', expires_at INTEGER, created_at INTEGER, UNIQUE (shop_id, code))`,
    `CREATE TABLE IF NOT EXISTS gift_card_tx (id INTEGER PRIMARY KEY AUTOINCREMENT, card_id INTEGER, shop_id INTEGER NOT NULL, delta REAL NOT NULL, ref TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS combos (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, items_json TEXT NOT NULL, price REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1, starts_at INTEGER, ends_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS sales_events (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'pct', value REAL NOT NULL DEFAULT 0, scope TEXT NOT NULL DEFAULT 'all', scope_ref TEXT, starts_at INTEGER, ends_at INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER, phone TEXT, name TEXT, items_json TEXT, every_days INTEGER NOT NULL DEFAULT 30, next_at INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS service_bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, service TEXT, name TEXT, phone TEXT, date TEXT, time_slot TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'booked', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS rentals (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, order_id INTEGER, phone TEXT, name TEXT, rent_price REAL, deposit REAL, due_at INTEGER, returned_at INTEGER, status TEXT NOT NULL DEFAULT 'booked', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS market_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_name TEXT, price REAL, qty INTEGER, note TEXT, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS group_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, token TEXT, creator_phone TEXT, creator_name TEXT, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS group_members (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, name TEXT, phone TEXT, qty INTEGER NOT NULL DEFAULT 1, order_id INTEGER, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS supplier_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, supplier_id INTEGER, items_json TEXT, text TEXT, status TEXT NOT NULL DEFAULT 'draft', sent_at INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS supplier_visits (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, supplier_id INTEGER, note TEXT, next_at INTEGER, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS supplier_returns (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, supplier_id INTEGER, product_id INTEGER, qty INTEGER NOT NULL DEFAULT 0, reason TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS utr_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, kind TEXT NOT NULL, ref_id INTEGER, ref_token TEXT, utr TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, phone TEXT, payer_name TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER, decided_at INTEGER, decided_by TEXT, UNIQUE (shop_id, utr))`,
    `CREATE TABLE IF NOT EXISTS rzp_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, order_id INTEGER, link_id TEXT, short_url TEXT, amount REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'created', payment_id TEXT, created_at INTEGER, paid_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS store_apps (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, app_id TEXT NOT NULL, installed INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 0, purchased INTEGER NOT NULL DEFAULT 0, created_at INTEGER, UNIQUE (shop_id, app_id))`,
    `CREATE TABLE IF NOT EXISTS app_purchases (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, app_id TEXT NOT NULL, amount REAL NOT NULL, utr TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER, decided_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER, audience TEXT NOT NULL DEFAULT 'owner', customer_id INTEGER, phone TEXT, title TEXT NOT NULL, body TEXT, kind TEXT, ref TEXT, read_at INTEGER, created_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS notif_s ON notifications (shop_id, audience, read_at)`,
    `CREATE TABLE IF NOT EXISTS push_subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER, customer_id INTEGER, endpoint TEXT NOT NULL, p256dh TEXT, auth TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS backup_log (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER, kind TEXT NOT NULL, destination TEXT, size INTEGER, ok INTEGER NOT NULL DEFAULT 1, note TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS drive_tokens (shop_id INTEGER PRIMARY KEY, refresh_token TEXT, email TEXT, connected_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS spin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, phone TEXT, prize TEXT, coins INTEGER NOT NULL DEFAULT 0, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS customer_referrals (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, referrer_phone TEXT, referee_phone TEXT, reward_coins INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS loyalty_stamps (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, phone TEXT NOT NULL, stamps INTEGER NOT NULL DEFAULT 0, rewards INTEGER NOT NULL DEFAULT 0, UNIQUE (shop_id, phone))`,
    `CREATE TABLE IF NOT EXISTS serials (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, variant_id INTEGER, serial TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'in', bill_id INTEGER, customer_phone TEXT, warranty_until INTEGER, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS damage_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, variant_id INTEGER, qty INTEGER NOT NULL DEFAULT 1, reason TEXT, photo_id INTEGER, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS stock_audits (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, items_json TEXT, diff_json TEXT, note TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS targets (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, month TEXT NOT NULL, target_amount REAL NOT NULL DEFAULT 0, UNIQUE (shop_id, month))`,
    `CREATE TABLE IF NOT EXISTS bank_deposits (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, amount REAL NOT NULL, bank TEXT, ref TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS insurance_records (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, provider TEXT, policy_no TEXT, premium REAL, renew_at INTEGER, note TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS trade_licenses (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, license_no TEXT, expires_at INTEGER, note TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS price_tests (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, product_id INTEGER NOT NULL, price_a REAL NOT NULL, price_b REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1, views_a INTEGER NOT NULL DEFAULT 0, views_b INTEGER NOT NULL DEFAULT 0, sales_a INTEGER NOT NULL DEFAULT 0, sales_b INTEGER NOT NULL DEFAULT 0, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS festival_stock_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, festival TEXT NOT NULL, date TEXT, items_json TEXT, note TEXT, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS shopping_lists (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER, customer_id INTEGER, name TEXT, items_json TEXT, shared_with TEXT, token TEXT, created_at INTEGER, updated_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS saved_carts (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, phone TEXT, shop_id INTEGER NOT NULL, items_json TEXT, notified_at INTEGER, updated_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS email_campaigns (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, subject TEXT NOT NULL, body TEXT, segment TEXT, sent_at INTEGER, recipients INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS social_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, platform TEXT, text TEXT NOT NULL, link TEXT, status TEXT NOT NULL DEFAULT 'draft', at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS webhooks (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, url TEXT NOT NULL, events TEXT, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS sms_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, phone TEXT, text TEXT, kind TEXT, status TEXT NOT NULL DEFAULT 'wa-link', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS order_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL, token TEXT NOT NULL, customer_id INTEGER, phone TEXT, total REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'placed', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS emi_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, party_id INTEGER, bill_id INTEGER, total REAL NOT NULL, months INTEGER NOT NULL DEFAULT 3, paid REAL NOT NULL DEFAULT 0, next_due_at INTEGER, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS emi_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, emi_id INTEGER NOT NULL, amount REAL NOT NULL, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS orders_shop_status ON orders (shop_id, status)`,
    `CREATE INDEX IF NOT EXISTS bills_shop_created ON bills (shop_id, created_at)`,
    `CREATE INDEX IF NOT EXISTS products_shop_cat ON products (shop_id, category)`,
  ],
  [
    // v10 (2.0.0 late additions): pickup orders, delivery date, photo orders, stock freeze, customer budget, list share tokens, address verification
    `ALTER TABLE orders ADD COLUMN pickup INTEGER DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN delivery_date TEXT`,
    `ALTER TABLE orders ADD COLUMN photo_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN address_verified INTEGER DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN boy_rating INTEGER`,
    `ALTER TABLE order_items ADD COLUMN mrp REAL`,
    `ALTER TABLE bills ADD COLUMN note TEXT`,
    `ALTER TABLE parties ADD COLUMN link TEXT`,
    `ALTER TABLE orders ADD COLUMN gift_hide_sender INTEGER DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN frozen INTEGER DEFAULT 0`,
    `ALTER TABLE customers ADD COLUMN budget_monthly REAL DEFAULT 0`,
    `CREATE INDEX IF NOT EXISTS orders_group_token ON orders(shop_id, group_token)`,
  ],
  [
    // v11 (2.0.4): quotations, accounting journal, manual website users, product HSN. Additive only.
    `CREATE TABLE IF NOT EXISTS quotations (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, no INTEGER NOT NULL, party_id INTEGER, customer_name TEXT, phone TEXT, subtotal REAL NOT NULL DEFAULT 0, discount REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', valid_till INTEGER, note TEXT, converted_bill_id INTEGER, created_at INTEGER, UNIQUE (shop_id, no))`,
    `CREATE TABLE IF NOT EXISTS quotation_items (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, quotation_id INTEGER NOT NULL, product_id INTEGER, variant_id INTEGER, name TEXT, qty INTEGER NOT NULL DEFAULT 1, price REAL NOT NULL DEFAULT 0)`,
    `CREATE INDEX IF NOT EXISTS quotation_items_q ON quotation_items (quotation_id)`,
    `CREATE TABLE IF NOT EXISTS journal_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, debit_account TEXT NOT NULL, credit_account TEXT NOT NULL, amount REAL NOT NULL, note TEXT, at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS journal_shop_at ON journal_entries (shop_id, at)`,
    `CREATE TABLE IF NOT EXISTS shop_customers (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'manual', created_at INTEGER, UNIQUE (shop_id, customer_id))`,
    `ALTER TABLE products ADD COLUMN hsn TEXT`,
  ],
  [
    // v12: owner login by email + Google. Additive only: nullable columns + partial unique indexes.
    `ALTER TABLE users ADD COLUMN email TEXT`,
    `ALTER TABLE users ADD COLUMN google_sub TEXT`,
    `CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email) WHERE email IS NOT NULL AND email<>''`,
    `CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users (google_sub) WHERE google_sub IS NOT NULL AND google_sub<>''`,
  ],
  [
    // v13 (2.0.6): payment gateway — free QR auto-verify + PhonePe/Paytm. Additive only.
    `CREATE TABLE IF NOT EXISTS pay_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, kind TEXT NOT NULL, ref_id INTEGER, ref_token TEXT, provider TEXT NOT NULL DEFAULT 'freeqr', amount_base REAL NOT NULL DEFAULT 0, amount_pay REAL NOT NULL DEFAULT 0, paise_tag INTEGER NOT NULL DEFAULT 0, merchant_ref TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'waiting', utr TEXT, payer_name TEXT, provider_ref TEXT, matched_via TEXT, created_at INTEGER, expires_at INTEGER, paid_at INTEGER)`,
    `CREATE INDEX IF NOT EXISTS pay_attempts_shop ON pay_attempts (shop_id, status, id)`,
    `CREATE TABLE IF NOT EXISTS pay_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, source TEXT, sender TEXT, amount REAL, utr TEXT, raw_hash TEXT, raw_excerpt TEXT, status TEXT NOT NULL DEFAULT 'unmatched', attempt_id INTEGER, created_at INTEGER)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS pay_alerts_hash ON pay_alerts (shop_id, raw_hash) WHERE raw_hash IS NOT NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS pay_alerts_utr ON pay_alerts (shop_id, utr) WHERE utr IS NOT NULL AND utr<>''`,
  ],
  [
    // v14 (Zepio build): scratch cards + web push subscriptions. Additive only.
    `CREATE TABLE IF NOT EXISTS scratch_cards (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, order_id INTEGER, bill_id INTEGER, customer_id INTEGER, phone TEXT, code TEXT, prize_type TEXT NOT NULL DEFAULT 'coins', prize_coins INTEGER NOT NULL DEFAULT 0, prize_label TEXT, discount_kind TEXT, discount_value REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'issued', issued_at INTEGER, scratched_at INTEGER, expires_at INTEGER, used_order_id INTEGER)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS scratch_order ON scratch_cards (shop_id, order_id) WHERE order_id IS NOT NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS scratch_bill ON scratch_cards (shop_id, bill_id) WHERE bill_id IS NOT NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS scratch_code ON scratch_cards (shop_id, code) WHERE code IS NOT NULL AND code<>''`,
    `CREATE INDEX IF NOT EXISTS scratch_phone ON scratch_cards (shop_id, phone, issued_at)`,
    `ALTER TABLE push_subscriptions ADD COLUMN user_id INTEGER`,
    `ALTER TABLE push_subscriptions ADD COLUMN audience TEXT NOT NULL DEFAULT 'customer'`,
    `ALTER TABLE push_subscriptions ADD COLUMN ua TEXT`,
    `ALTER TABLE push_subscriptions ADD COLUMN last_ok_at INTEGER`,
    `ALTER TABLE push_subscriptions ADD COLUMN fail_count INTEGER NOT NULL DEFAULT 0`,
    `CREATE UNIQUE INDEX IF NOT EXISTS push_endpoint ON push_subscriptions (endpoint)`,
  ],
  [
    // v15 (Zepio build): veg/non-veg item flag for Food theme. Additive only. NULL = not set (no mark shown).
    `ALTER TABLE products ADD COLUMN veg INTEGER`,
  ],
  [
    // v16 (features batch 2026-12-10): birthday gifts dedupe, delivery slot date/label, sale announce flag. Additive only.
    `CREATE TABLE IF NOT EXISTS birthday_gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, customer_id INTEGER, phone TEXT, year INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'coins', amount REAL NOT NULL DEFAULT 0, code TEXT, at INTEGER)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS birthday_gift_once ON birthday_gifts (shop_id, customer_id, year) WHERE customer_id IS NOT NULL`,
    `CREATE INDEX IF NOT EXISTS birthday_gift_phone ON birthday_gifts (shop_id, phone, year)`,
    `ALTER TABLE orders ADD COLUMN slot_date TEXT`,
    `ALTER TABLE orders ADD COLUMN slot_label TEXT`,
    `CREATE INDEX IF NOT EXISTS orders_slot ON orders (shop_id, slot_date, slot_label)`,
    `ALTER TABLE sales_events ADD COLUMN announced INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE coupons ADD COLUMN max_uses INTEGER`,
  ],
];
let ensured = null;
async function ensure(env) {
  if (ensured === env.DB) return;
  const DB = env.DB;
  await DB.prepare(MIGRATIONS[0][0]).run();
  // D1-limit guard: one tiny read of the done-flags; when schema + one-time
  // backfills are all done, a cold start costs just this read (no writes).
  const flags = {};
  for (const r of (await DB.prepare(`SELECT k, v FROM settings WHERE k IN ('schema_v','maroon_gold_v2','bcoin_migrated','owner_backfill_done')`).all()).results) flags[r.k] = r.v;
  if (Number(flags.schema_v || 0) >= MIGRATIONS.length && flags.maroon_gold_v2 === '1' && flags.bcoin_migrated && flags.owner_backfill_done === '1') { ensured = DB; return; }
  let v = Number(flags.schema_v || 0);
  for (; v < MIGRATIONS.length; v++) {
    for (const sql of MIGRATIONS[v]) { // a re-run after a half-finished step (or two isolates at once) must not fail on a column that is already there
      try { await DB.prepare(sql).run(); } catch (e) { if (!/duplicate column/i.test(String(e && e.message || e))) throw e; }
    }
    await DB.prepare(`INSERT INTO settings (k, v) VALUES ('schema_v', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(String(v + 1)).run();
  }
  // v2.0.0 one-time data backfills (idempotent; run on every cold start until done, then they are no-ops)
  try {
    if (flags.owner_backfill_done !== '1') { await DB.prepare(`UPDATE shops SET owner_id=(SELECT id FROM users WHERE users.shop_id=shops.id ORDER BY id LIMIT 1) WHERE owner_id IS NULL`).run(); await setSetting(DB, 'owner_backfill_done', '1'); }
    // one-time: BAGBUL SHOPS moves to the Maroon Gold theme (matches his shop logo)
    try {
      const mg = await getSetting(DB, 'maroon_gold_v2');
      if (mg !== '1') {
        const bs = await DB.prepare(`SELECT id FROM shops WHERE slug='bagbul-shops'`).first();
        if (bs) {
          const dr = await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='store_design'`).bind(bs.id).first();
          let dj = {}; try { dj = JSON.parse(dr && dr.v || '{}'); } catch (_) {}
          if (dj.theme !== 'maroon-gold') { dj.theme = 'maroon-gold'; dj.color = '#7f1d2d'; dj.header = 'color'; dj.font = 'serif'; dj.buttons = 'rounded'; await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, 'store_design', ?) ON CONFLICT(shop_id, k) DO UPDATE SET v=excluded.v`).bind(bs.id, JSON.stringify(dj)).run(); }
          await setSetting(DB, 'maroon_gold_v2', '1');
        } else await setSetting(DB, 'maroon_gold_v2', '1'); // no such shop on this install: nothing to migrate, let cold starts short-circuit
      }
    } catch (_) {}
    const done = await DB.prepare(`SELECT v FROM settings WHERE k='bcoin_migrated'`).first();
    if (!done) {
      // move v1.21 per-party coins into Bcoin accounts (one balance per customer phone across the owner's businesses)
      const rows = (await DB.prepare(`SELECT cl.shop_id, cl.party_id, cl.delta, cl.kind, cl.ref, cl.note, cl.at, p.phone, sh.owner_id FROM coin_ledger cl LEFT JOIN parties p ON p.id=cl.party_id LEFT JOIN shops sh ON sh.id=cl.shop_id ORDER BY cl.id`).all()).results;
      for (const r of rows) {
        if (!r.owner_id) continue;
        const phone = cleanPhone(r.phone || '') || ('p' + r.party_id);
        const acc = await DB.prepare(`INSERT INTO bcoin_accounts (owner_id, phone, balance, created_at) VALUES (?, ?, 0, ?) ON CONFLICT(owner_id, phone) DO NOTHING RETURNING id`).bind(r.owner_id, phone, r.at || now()).first()
          || await DB.prepare(`SELECT id FROM bcoin_accounts WHERE owner_id=? AND phone=?`).bind(r.owner_id, phone).first();
        if (!acc) continue;
        await DB.prepare(`INSERT INTO bcoin_ledger (account_id, shop_id, delta, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(acc.id, r.shop_id, r.delta, r.kind, r.ref, r.note, r.at).run();
        await DB.prepare(`UPDATE bcoin_accounts SET balance=balance+? WHERE id=?`).bind(r.delta, acc.id).run();
      }
      await DB.prepare(`INSERT INTO settings (k, v) VALUES ('bcoin_migrated', '1') ON CONFLICT(k) DO UPDATE SET v='1'`).run();
    }
  } catch (_) { /* backfills retry on the next cold start; the app itself must still open */ }
  ensured = DB;
}

// ---------------------------------------------------------------- settings: platform (settings) and per shop (shop_settings)
const DEFAULTS = { whatsapp: '', upi_id: '', upi_name: '', address: '', bill_phone: '', logo: '', cod_on: '1', cod_fee: '0', ship_flat: '0', ship_free_above: '0', bill_note: 'Thank you! Visit again.', store_on: '1', bill_upi_qr: '1', hide_credit: '0',
  coins_on: '1', coins_earn_per100: '5', coin_value: '0.5', coins_min_redeem: '20', coins_max_pct: '50',
  // v2.0.0 payment gateway (B Pay-style manual UPI + UTR, Razorpay option)
  pay_upi_on: '1', pay_qr_on: '1', pay_copy_upi: '1', pay_custom_on: '0', custom_pay_link: '', upi_qr_img: '', rzp_on: '0', rzp_key_id: '', rzp_key_secret: '', rzp_webhook_secret: '',
  // v2.0.6 payment gateway: free QR auto-verify + PhonePe/Paytm (per-shop credentials; Dokanly never holds money)
  pay_method: 'manual', pay_receiver: 'bharatpe', pay_auto_limit: '0', pay_alert_token: '', pp_client_id: '', pp_client_version: '1', pp_client_secret: '', pp_wh_user: '', pp_wh_pass: '', pp_env: 'prod', pt_mid: '', pt_key: '', pt_env: 'prod',
  // v2.0.0 store + order toggles (Step 35/36 and friends)
  return_on: '1', return_days: '7', home_delivery_on: '1', online_pay_on: '1', auto_accept_on: '0', vacation_on: '0', vacation_note: '', price_show: '1', stock_show: '1', guest_order_on: '1',
  cod_partial_on: '0', cod_partial_pct: '20', min_order: '0', delivery_zones: '', delivery_days: '', delivery_slot_on: '0', delivery_slots: '', delivery_eta_days: '3', pickup_on: '1', weight_charge_per_kg: '0',
  // v2.0.0 GST + bill
  gst_on: '0', gstin: '', gst_rate: '0', gst_inclusive: '1', invoice_prefix: 'INV', bill_lang: 'en', amount_words_on: '1', bill_qr_pay: '1', profit_hide: '0', app_pin_hash: '', thermal_width: '58',
  // v2.2.0 bill designs (10 selectable: 5 A4 + 5 thermal; defaults keep the pre-2.2.0 look: Classic GST invoice + standard POS bill)
  bill_a4_design: 'classic', bill_thermal_design: 'pos80',
  // v2.2.0 bill stamp (shop's own stamp image printed on bills) + Google review QR (QR shows only when the owner sets his review link)
  bill_stamp: 'round', bill_stamp_img: '', bill_stamp_img_rect: '', google_review_link: '', review_qr_on: '1',
  // v2.3.0 features batch: poster, cart reminder, price drop, combo, free-delivery bar, sale announce, labels, dead stock, birthday, referral, slots
  poster_headline: '', poster_deal_on: '1', poster_size: 'a4',
  cart_remind_on: '1', cart_remind_hours: '4',
  price_drop_on: '1', price_drop_min_pct: '0',
  combo_on: '1', free_bar_on: '1', sale_announce_on: '1', label_shopname_on: '1',
  dead_days: '60', dead_off_pct: '15',
  birthday_on: '1', birthday_gift_kind: 'coins', birthday_coins: '50', birthday_coupon_pct: '10', birthday_coupon_days: '7',
  refer_friend_coins: '', slot_days_ahead: '2',
  // v2.0.0 Bcoin extras
  coin_name: 'Bcoin', coin_expiry_days: '0', double_coin_days: '', coin_gift_on: '1', coin_donate_on: '0', stamp_on: '0', stamp_target: '10', stamp_reward_coins: '50',
  // v2.0.0 multi-business + store behaviour
  switch_show: '1', store_lang: 'en', shop_status: 'open', shop_status_note: '', emergency_priority_on: '1', price_negotiate_on: '0', preorder_on: '1', rental_on: '0', secondhand_on: '0',
  market_on: '1', reviews_on: '1', qna_on: '1', chat_on: '1', wishlist_on: '1', compare_on: '1', notify_wa_on: '1', store_emi_on: '0', store_emi_months: '3,6,9,12', store_emi_rate: '0',
  // v2.0.0 baki + offers
  baki_limit: '0', baki_reminder_days: '3', first_order_off: '0', first_order_min: '0', spin_on: '0', spin_prizes: '', refer_on: '1', refer_coins: '20', refer_min_order: '0',
  // Zepio build: scratch cards (prize = Bcoin or single-use coupon; JSON prizes like spin)
  scratch_on: '0', scratch_min_amount: '0', scratch_prizes: '', scratch_expiry_days: '30', scratch_monthly_cap: '0', scratch_home_on: '0', scratch_mode: 'order', scratch_start: '', scratch_end: '',
  // Zepio build: shop open/closed timing (HH:MM, empty = always open unless shop_status/vacation says closed)
  shop_open_time: '', shop_close_time: '',
  // v2.0.0 backup + misc
  drive_on: '0', auto_backup_on: '1', custom_links: '', order_sound: '1', stock_alert_sound: '1', target_sound: '1', monthly_target: '0', rent_reminder_day: '0', shop_anniversary: '', trade_license_exp: '',
  // v2.0.0 App Store surfaces (popup offer, SEO, Instagram, trust badges, group orders, lucky draw)
  popup_on: '0', popup_text: '', popup_link: '', announce_text: '', seo_title: '', seo_desc: '', ig_handle: '', ig_posts: '', trust_badges: 'original,warranty,returns',
  group_order_on: '1', group_discount_pct: '5', shop_lat: '', shop_lng: '', dist_per_km: '0', holidays: '', featured_rotate: '0', lucky_draw_on: '0', lucky_draw_prize: '', self_checkout_on: '1', chatbot_on: '1', review_contest_on: '0', review_contest_prize: '' };
// how each setting is cleaned on save: bool = 1/0 switch, money, int, text (100), long (4000, JSON allowed), secret (never echoed back)
const SETTING_TYPES = {};
for (const k of ['cod_on', 'store_on', 'bill_upi_qr', 'hide_credit', 'coins_on', 'pay_upi_on', 'pay_qr_on', 'pay_copy_upi', 'pay_custom_on', 'rzp_on', 'return_on', 'home_delivery_on', 'online_pay_on', 'auto_accept_on', 'vacation_on', 'price_show', 'stock_show', 'guest_order_on', 'cod_partial_on', 'delivery_slot_on', 'pickup_on', 'gst_on', 'gst_inclusive', 'amount_words_on', 'bill_qr_pay', 'profit_hide', 'coin_gift_on', 'coin_donate_on', 'stamp_on', 'switch_show', 'emergency_priority_on', 'price_negotiate_on', 'preorder_on', 'rental_on', 'secondhand_on', 'market_on', 'reviews_on', 'qna_on', 'chat_on', 'wishlist_on', 'compare_on', 'notify_wa_on', 'store_emi_on', 'refer_on', 'drive_on', 'auto_backup_on', 'order_sound', 'stock_alert_sound', 'target_sound', 'spin_on', 'scratch_on', 'scratch_home_on', 'popup_on', 'group_order_on', 'lucky_draw_on', 'self_checkout_on', 'chatbot_on', 'review_contest_on', 'review_qr_on', 'poster_deal_on', 'cart_remind_on', 'price_drop_on', 'combo_on', 'free_bar_on', 'sale_announce_on', 'label_shopname_on', 'birthday_on']) SETTING_TYPES[k] = 'bool';
for (const k of ['cod_fee', 'ship_flat', 'ship_free_above', 'coin_value', 'min_order', 'gst_rate', 'baki_limit', 'first_order_off', 'first_order_min', 'scratch_min_amount', 'monthly_target', 'weight_charge_per_kg', 'store_emi_rate']) SETTING_TYPES[k] = 'money';
for (const k of ['coins_earn_per100', 'coins_min_redeem', 'coins_max_pct', 'return_days', 'cod_partial_pct', 'delivery_eta_days', 'coin_expiry_days', 'stamp_target', 'stamp_reward_coins', 'baki_reminder_days', 'refer_coins', 'refer_min_order', 'scratch_expiry_days', 'scratch_monthly_cap', 'rent_reminder_day', 'thermal_width', 'group_discount_pct', 'cart_remind_hours', 'price_drop_min_pct', 'dead_days', 'dead_off_pct', 'birthday_coins', 'birthday_coupon_pct', 'birthday_coupon_days', 'refer_friend_coins', 'slot_days_ahead']) SETTING_TYPES[k] = 'int';
for (const k of ['delivery_zones', 'delivery_slots', 'spin_prizes', 'scratch_prizes', 'custom_links', 'double_coin_days', 'store_emi_months', 'delivery_days', 'ig_posts', 'seo_desc', 'popup_text', 'announce_text', 'ig_handle']) SETTING_TYPES[k] = 'long';
for (const k of ['rzp_key_secret', 'rzp_webhook_secret', 'app_pin_hash', 'pay_alert_token', 'pp_client_secret', 'pp_wh_pass', 'pt_key']) SETTING_TYPES[k] = 'secret';
SETTING_TYPES.pay_auto_limit = 'money';
const SECRET_SHOP_KEYS = new Set(Object.keys(SETTING_TYPES).filter((k) => SETTING_TYPES[k] === 'secret'));
const SETTING_KEYS = Object.keys(DEFAULTS);
async function getPlatform(DB) { const { results } = await DB.prepare(`SELECT k, v FROM settings`).all(); const o = { signup_open: '1' }; for (const r of results) o[r.k] = r.v; return o; }
async function getSetting(DB, k) { const r = await DB.prepare(`SELECT v FROM settings WHERE k=?`).bind(k).first(); return r ? r.v : null; }
async function setSetting(DB, k, v) { await DB.prepare(`INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(k, String(v)).run(); }
async function setPlatform(DB, k, v) { await DB.prepare(`INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(k, String(v)).run(); }
async function shopSettings(DB, shop) {
  const { results } = await DB.prepare(`SELECT k, v FROM shop_settings WHERE shop_id=?`).bind(shop.id).all();
  const s = { ...DEFAULTS }; for (const r of results) s[r.k] = r.v; s.shop_name = shop.name; s.slug = shop.slug; s.shop_id = shop.id; return s;
}
async function setShopSetting(DB, shopId, k, v) { await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, ?, ?) ON CONFLICT(shop_id, k) DO UPDATE SET v=excluded.v`).bind(shopId, k, String(v)).run(); }
// Zepio build: shop open/closed state. Closed when store off, vacation, shop_status closed, or outside shop_open_time..shop_close_time (Asia/Kolkata HH:MM; empty times = always open; close<open means overnight).
function shopOpenNow(s, atMs) {
  if (String(s.store_on) === '0') return { open: false, reason: 'store_off', opens_at: '' };
  if (String(s.vacation_on) === '1') return { open: false, reason: 'vacation', opens_at: '' };
  if (String(s.shop_status) === 'closed') return { open: false, reason: 'closed', opens_at: '' };
  const hm = (x) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(x || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const o = hm(s.shop_open_time), c = hm(s.shop_close_time);
  if (o === null || c === null || o === c) return { open: true, reason: '', opens_at: '' };
  const d = new Date((atMs || Date.now()) + 5.5 * 3600e3); const t = d.getUTCHours() * 60 + d.getUTCMinutes();
  const open = o < c ? (t >= o && t < c) : (t >= o || t < c);
  const fmt = (x) => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
  return open ? { open: true, reason: '', opens_at: '' } : { open: false, reason: 'hours', opens_at: fmt(o) };
}
// v2.0.0 multi-business: one owner login runs several businesses (shops). owner_id links them; owner_settings holds owner-wide choices.
async function ownerOfShop(DB, shopId) {
  const r = await DB.prepare(`SELECT owner_id FROM shops WHERE id=?`).bind(shopId).first();
  if (r && r.owner_id) return r.owner_id;
  const u = await DB.prepare(`SELECT id FROM users WHERE shop_id=? ORDER BY id LIMIT 1`).bind(shopId).first();
  return u ? u.id : null;
}
async function ownerShops(DB, ownerId) { return (await DB.prepare(`SELECT * FROM shops WHERE owner_id=? OR id IN (SELECT shop_id FROM users WHERE id=?) ORDER BY id`).bind(ownerId, ownerId).all()).results; }
const OWNER_DEFAULTS = { onecart_on: '1', combined_backup_on: '1', coin_name: 'Bcoin' };
async function ownerSettings(DB, ownerId) {
  const o = { ...OWNER_DEFAULTS }; if (!ownerId) return o;
  const { results } = await DB.prepare(`SELECT k, v FROM owner_settings WHERE owner_id=?`).bind(ownerId).all();
  for (const r of results) o[r.k] = r.v; return o;
}
async function setOwnerSetting(DB, ownerId, k, v) { await DB.prepare(`INSERT INTO owner_settings (owner_id, k, v) VALUES (?, ?, ?) ON CONFLICT(owner_id, k) DO UPDATE SET v=excluded.v`).bind(ownerId, k, String(v)).run(); }

// ---------------------------------------------------------------- accounts: mobile + PBKDF2 password, hashed session tokens, rate limits, one-time /setup code for the platform owner
const SETUP_CODE_SHA256 = ''; // set at build time (tools/build.mjs) from the platform owner's one-time setup code
const PBKDF2_ITER = 100000; const SESSION_DAYS = 180; const COOKIE = '__Host-bps';
const RESERVED = new Set(['app', 'api', 'admin', 'owner', 'login', 'signup', 'setup', 'store', 'shop', 'static', 'img', 'www', 'help', 'support', 'bpay', 'tab', 'new', 'test']);
function validSlug(s) { return /^[a-z0-9][a-z0-9-]{2,29}$/.test(s) && !/--|-$/.test(s) && !RESERVED.has(s); }
async function hashPw(pw, saltHex, iter = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function pwProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 6) return 'Password must be at least 6 characters';
  if (pw.length > 200) return 'Password is too long';
  if (/^(.)\1+$/.test(pw) || /^(123456|1234567|12345678|123456789|password|qwerty|abcdef|abc123|111111|000000)$/i.test(pw)) return 'That password is too easy to guess';
  return null;
}
const ipKey = async (req) => (await sha256hex('ip:' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 24);
async function rateOk(DB, key, limit, windowMs) {
  const t = now(); const row = await DB.prepare(`SELECT n, start FROM rate WHERE k=?`).bind(key).first();
  if (!row || t - row.start > windowMs) { await DB.prepare(`INSERT INTO rate (k, n, start) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n=1, start=excluded.start`).bind(key, t).run(); return true; }
  if (row.n >= limit) return false;
  await DB.prepare(`UPDATE rate SET n=n+1 WHERE k=?`).bind(key).run(); return true;
}
function cookieOf(req, name) { const c = req.headers.get('cookie') || ''; for (const part of c.split(/;\s*/)) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); } return null; }
// the signed-in user + their active business (multi-business: the session's shop, when the user owns it), or null
async function sessionOf(req, DB) {
  const tok = cookieOf(req, COOKIE); if (!tok || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const r = await DB.prepare(`SELECT s.expires_at, s.shop_id sess_shop, u.id uid, u.name uname, u.mobile, u.email, u.google_sub, u.is_platform, u.shop_id home_shop FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=?`).bind(await sha256hex(tok)).first();
  if (!r || r.expires_at <= now()) return null;
  let sh = null;
  if (r.sess_shop && r.sess_shop !== r.home_shop) sh = await DB.prepare(`SELECT id, slug, name, blocked, last_active_at, owner_id FROM shops WHERE id=? AND owner_id=?`).bind(r.sess_shop, r.uid).first();
  if (!sh) sh = await DB.prepare(`SELECT id, slug, name, blocked, last_active_at, owner_id FROM shops WHERE id=?`).bind(r.home_shop).first();
  if (!sh) return null;
  return { user: { id: r.uid, name: r.uname, mobile: r.mobile, email: r.email || '', google_linked: !!r.google_sub, is_platform: !!r.is_platform }, shop: { id: sh.id, slug: sh.slug, name: sh.name, blocked: !!sh.blocked, last_active_at: sh.last_active_at, owner_id: sh.owner_id || r.uid }, token_hash: await sha256hex(tok) };
}
async function newSession(DB, userId, shopId) {
  const tok = randHex(32); const t = now();
  await DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(t).run();
  await DB.prepare(`INSERT INTO sessions (id_hash, user_id, shop_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`).bind(await sha256hex(tok), userId, shopId, t, t + SESSION_DAYS * 86400e3).run();
  return `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
function sameOrigin(req) {
  const o = req.headers.get('origin'); const self = new URL(req.url).origin;
  if (o && o !== self) return false;
  if (!o) { const ref = req.headers.get('referer'); if (ref && !ref.startsWith(self + '/')) return false; }
  return true;
}
const BODY_CACHE = new WeakMap();
async function body(req, max = 100000) { // cached: v2 handlers run before v1 handlers and both may read the same JSON body
  if (BODY_CACHE.has(req)) return BODY_CACHE.get(req);
  let out = null;
  if (/application\/json/i.test(req.headers.get('content-type') || '')) { try { const t = await req.text(); if (t.length <= max) { const j = JSON.parse(t); out = j && typeof j === 'object' ? j : null; } } catch (_) {} }
  BODY_CACHE.set(req, out); return out;
}
async function platformExists(DB) { return !!(await DB.prepare(`SELECT 1 x FROM users WHERE is_platform=1`).first()); }
async function touchShop(DB, shopId, last) { const t = now(); if (!last || t - last > 10 * 60e3) await DB.prepare(`UPDATE shops SET last_active_at=? WHERE id=?`).bind(t, shopId).run(); }
// create shop + its first user (sign-up and /setup share this)
async function createAccount(DB, b, isPlatform) {
  const shopName = str(b.shop_name, 60), owner = str(b.owner_name, 60), mobile = cleanPhone(b.mobile), slug = str(b.slug, 30).toLowerCase(), btype = str(b.business_type, 40);
  if (shopName.length < 2) return { error: 'Write your shop name' };
  if (owner.length < 2) return { error: 'Write your name' };
  if (!mobile) return { error: 'Mobile number should be 10 digits (starts with 6-9)' };
  if (!validSlug(slug)) return { error: 'Store link: 3-30 small letters, numbers or - (example: rahul-mobile)' };
  const prob = pwProblem(b.password); if (prob) return { error: prob };
  if (b.confirm !== undefined && b.password !== b.confirm) return { error: 'The two passwords are not the same' };
  const email = b.email ? cleanEmail(b.email) : '';
  if (b.email && !email) return { error: 'Write a correct email' };
  if (await DB.prepare(`SELECT 1 x FROM users WHERE mobile=?`).bind(mobile).first()) return { error: 'This mobile number already has an account. Please log in.', status: 409 };
  if (email && await DB.prepare(`SELECT 1 x FROM users WHERE email=?`).bind(email).first()) return { error: 'This email already has an account. Please log in.', status: 409 };
  if (await DB.prepare(`SELECT 1 x FROM shops WHERE slug=?`).bind(slug).first()) return { error: 'This store link is taken. Try another.', status: 409 };
  const t = now();
  let shopId;
  try { shopId = (await DB.prepare(`INSERT INTO shops (slug, name, owner_name, business_type, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(slug, shopName, owner, btype, t, t).run()).meta.last_row_id; }
  catch (_) { return { error: 'This store link is taken. Try another.', status: 409 }; }
  const salt = randHex(16);
  try { await DB.prepare(`INSERT INTO users (shop_id, mobile, name, email, pw_hash, salt, iter, is_platform, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(shopId, mobile, owner, email || null, await hashPw(b.password, salt), salt, PBKDF2_ITER, isPlatform ? 1 : 0, t, t).run(); }
  catch (_) { await DB.prepare(`DELETE FROM shops WHERE id=?`).bind(shopId).run(); return { error: 'This mobile number already has an account. Please log in.', status: 409 }; }
  const uid = (await DB.prepare(`SELECT id FROM users WHERE mobile=?`).bind(mobile).first()).id;
  await DB.prepare(`UPDATE shops SET owner_id=? WHERE id=?`).bind(uid, shopId).run();
  await DB.batch(CATEGORIES.map(([s, n, ic], i) => DB.prepare(`INSERT OR IGNORE INTO categories (shop_id, slug, name, icon, sort) VALUES (?, ?, ?, ?, ?)`).bind(shopId, s, n, ic, i * 10)));
  return { ok: true, shopId, userId: uid };
}
async function apiSetup(req, env) {
  const DB = env.DB; if (await platformExists(DB)) return bad('Not found', 404);
  if (!sameOrigin(req)) return bad('Bad origin', 403);
  if (!(await rateOk(DB, 'setup:' + await ipKey(req), 10, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
  const b = await body(req); if (!b) return bad('Bad request');
  if (!SETUP_CODE_SHA256 || !safeEq(await sha256hex(String(b.code || '')), SETUP_CODE_SHA256)) return bad('This setup link is not right. Use the exact link you were sent.', 403);
  const r = await createAccount(DB, b, true); if (r.error) return bad(r.error, r.status || 400);
  return json({ ok: true }, 200, { 'set-cookie': await newSession(DB, r.userId, r.shopId) });
}
// referral: ?ref=<shop slug> on the landing page (kept 30 days in a cookie + localStorage) → shops.referred_by_shop_id of the new shop.
// Unknown / blocked / malformed refs are ignored; a shop can never be its own referrer; an already-set referrer is never changed.
const REF_COOKIE = 'dk_ref'; const REF_DAYS = 30;
function refSlug(v) { const s = String(v ?? '').trim().toLowerCase(); return s.length <= 30 && validSlug(s) ? s : ''; }
const refCookie = (slug) => `${REF_COOKIE}=${slug}; Max-Age=${REF_DAYS * 86400}; Path=/; Secure; SameSite=Lax`;
async function refShop(DB, slug) { return slug ? DB.prepare(`SELECT id, slug, name FROM shops WHERE slug=? AND (blocked IS NULL OR blocked=0)`).bind(slug).first() : null; }
async function applyReferral(DB, newShopId, slug) {
  const sh = await refShop(DB, slug); if (!sh || sh.id === newShopId) return false;
  await DB.prepare(`UPDATE shops SET referred_by_shop_id=? WHERE id=? AND id<>? AND referred_by_shop_id IS NULL`).bind(sh.id, newShopId, sh.id).run(); return true;
}
async function apiSignup(req, env) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  if ((await getPlatform(DB)).signup_open !== '1') return bad('New sign-ups are closed right now.', 403);
  if (!(await rateOk(DB, 'signup:' + await ipKey(req), 5, 60 * 60e3)) || !(await rateOk(DB, 'signup:all', 200, 60 * 60e3))) return bad('Too many sign-ups from here. Please try after an hour.', 429);
  const b = await body(req); if (!b) return bad('Bad request');
  const r = await createAccount(DB, b, false); if (r.error) return bad(r.error, r.status || 400);
  await applyReferral(DB, r.shopId, refSlug(b.ref) || refSlug(cookieOf(req, REF_COOKIE)));
  return json({ ok: true }, 200, { 'set-cookie': await newSession(DB, r.userId, r.shopId) });
}
async function apiLogin(req, env) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  const b = await body(req); const ip = await ipKey(req); const mobile = b ? cleanPhone(b.mobile) : '';
  if (!(await rateOk(DB, 'login:' + ip, 8, 15 * 60e3)) || (mobile && !(await rateOk(DB, 'loginm:' + mobile, 8, 15 * 60e3))) || !(await rateOk(DB, 'login:all', 300, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes and try again.', 429);
  if (!mobile || typeof b.password !== 'string' || b.password.length > 200) return bad('Wrong mobile number or password', 401);
  const u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.mobile=?`).bind(mobile).first();
  if (!u || !safeEq(await hashPw(b.password, u.salt, u.iter), u.pw_hash)) return bad('Wrong mobile number or password', 401);
  if (u.blocked && !u.is_platform) return bad('This account is blocked. Please contact support.', 403);
  await DB.prepare(`DELETE FROM rate WHERE k=? OR k=?`).bind('login:' + ip, 'loginm:' + mobile).run();
  await DB.prepare(`UPDATE users SET last_login_at=? WHERE id=?`).bind(now(), u.id).run(); await touchShop(DB, u.shop_id, 0);
  return json({ ok: true }, 200, { 'set-cookie': await newSession(DB, u.id, u.shop_id) });
}
// shared finish for every owner login route (mobile / email / Google): blocked check + session cookie
async function finishOwnerLogin(DB, u) {
  if (u.blocked && !u.is_platform) return bad('This account is blocked. Please contact support.', 403);
  await DB.prepare(`UPDATE users SET last_login_at=? WHERE id=?`).bind(now(), u.id).run(); await touchShop(DB, u.shop_id, 0);
  return json({ ok: true }, 200, { 'set-cookie': await newSession(DB, u.id, u.shop_id) });
}
async function ownerLoginRate(DB, ip, idKey) {
  return (await rateOk(DB, 'login:' + ip, 8, 15 * 60e3)) && (!idKey || (await rateOk(DB, 'loginm:' + idKey, 8, 15 * 60e3))) && (await rateOk(DB, 'login:all', 300, 15 * 60e3));
}
async function apiLoginEmail(req, env) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  const b = await body(req); const ip = await ipKey(req); const email = b ? cleanEmail(b.email) : '';
  if (!(await ownerLoginRate(DB, ip, email))) return bad('Too many tries. Wait 15 minutes and try again.', 429);
  if (!email || typeof b.password !== 'string' || b.password.length > 200) return bad('Wrong email or password', 401);
  const u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.email=?`).bind(email).first();
  if (!u || !safeEq(await hashPw(b.password, u.salt, u.iter), u.pw_hash)) return bad('Wrong email or password', 401);
  await DB.prepare(`DELETE FROM rate WHERE k=? OR k=?`).bind('login:' + ip, 'loginm:' + email).run();
  return finishOwnerLogin(DB, u);
}
// verify a Google ID token for OWNER login: tokeninfo + aud/iss/exp/email_verified checks
async function ownerGoogleVerify(DB, idToken) {
  const cid = await getSetting(DB, 'google_client_id');
  if (!cid) return { ok: false, error: 'Google login is not set up yet. Use your password.' };
  if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > 4000) return { ok: false, error: 'Google login failed. Try again.' };
  let j = null;
  try { const r = await io.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken)); j = await r.json().catch(() => null); if (!r.ok) j = null; } catch (_) { j = null; }
  if (!j || !j.sub) return { ok: false, error: 'Google login failed. Try again.' };
  if (j.aud !== cid) return { ok: false, error: 'Google login failed. Try again.' };
  if (j.iss !== 'https://accounts.google.com' && j.iss !== 'accounts.google.com') return { ok: false, error: 'Google login failed. Try again.' };
  const exp = Number(j.exp); if (!Number.isFinite(exp) || exp * 1000 <= now()) return { ok: false, error: 'Google login failed. Try again.' };
  const verified = j.email_verified === true || j.email_verified === 'true';
  const email = cleanEmail(j.email);
  if (!email || !verified) return { ok: false, error: 'Your Google email is not verified. Use your password.' };
  return { ok: true, sub: String(j.sub), email, name: str(j.name, 80) };
}
async function apiLoginGoogle(req, env) {
  const DB = env.DB; if (!sameOrigin(req)) return bad('Bad origin', 403);
  const b = await body(req); const ip = await ipKey(req);
  if (!(await ownerLoginRate(DB, ip, ''))) return bad('Too many tries. Wait 15 minutes and try again.', 429);
  if (!b || !b.id_token) return bad('Google login failed. Try again.', 401);
  const v = await ownerGoogleVerify(DB, String(b.id_token)); if (!v.ok) return bad(v.error, 401);
  let u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.google_sub=?`).bind(v.sub).first();
  if (!u) {
    u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.email=?`).bind(v.email).first();
    if (u && !u.google_sub) await DB.prepare(`UPDATE users SET google_sub=? WHERE id=?`).bind(v.sub, u.id).run();
  }
  if (!u) return bad('This Google account is not linked to a Dokanly shop. Log in with your password once and link Google in Settings.', 401);
  await DB.prepare(`DELETE FROM rate WHERE k=?`).bind('login:' + ip).run();
  return finishOwnerLogin(DB, u);
}
async function apiAuthConfig(req, env) {
  const DB = env.DB;
  return json({ ok: true, google_client_id: (await getSetting(DB, 'google_client_id')) || '' });
}
// ---- owner Google login on the web (redirect flow, mirrors the customer one) ----
function googleStateCookie(req) {
  const m = /(?:^|;\s*)dk_gstate=([a-f0-9]{32})/.exec(req.headers.get('cookie') || '');
  return m ? m[1] : '';
}
async function apiLoginGoogleStart(req, env) {
  const DB = env.DB; const url = new URL(req.url);
  const cid = await getSetting(DB, 'google_client_id'); const secret = await getSetting(DB, 'google_client_secret');
  if (!cid || !secret) return redirect('/login?err=google');
  const state = randHex(16);
  const auth = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(cid) + '&redirect_uri=' + encodeURIComponent(url.origin + '/api/login/google-callback') + '&response_type=code&scope=' + encodeURIComponent('openid email profile') + '&state=' + state;
  return redirect(auth, { 'set-cookie': 'dk_gstate=' + state + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=600' });
}
async function apiLoginGoogleCallback(req, env) {
  const DB = env.DB; const url = new URL(req.url);
  const clearState = 'dk_gstate=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  const fail = () => redirect('/login?err=google', { 'set-cookie': clearState });
  const code = url.searchParams.get('code'); const state = url.searchParams.get('state') || '';
  if (!code || !state || !safeEq(state, googleStateCookie(req))) return fail();
  const ip = await ipKey(req);
  if (!(await ownerLoginRate(DB, ip, ''))) return redirect('/login?err=rate', { 'set-cookie': clearState });
  const cid = await getSetting(DB, 'google_client_id'); const secret = await getSetting(DB, 'google_client_secret');
  if (!cid || !secret) return fail();
  try {
    const r = await io.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: cid, client_secret: secret, redirect_uri: url.origin + '/api/login/google-callback', grant_type: 'authorization_code' }).toString() });
    const j = await r.json().catch(() => null); if (!j || !j.id_token) return fail();
    const v = await ownerGoogleVerify(DB, String(j.id_token)); if (!v.ok) return fail();
    let u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.google_sub=?`).bind(v.sub).first();
    if (!u) {
      u = await DB.prepare(`SELECT u.*, sh.blocked FROM users u JOIN shops sh ON sh.id=u.shop_id WHERE u.email=?`).bind(v.email).first();
      if (u && !u.google_sub) await DB.prepare(`UPDATE users SET google_sub=? WHERE id=?`).bind(v.sub, u.id).run();
    }
    if (!u) return redirect('/login?err=notlinked', { 'set-cookie': clearState });
    if (u.blocked && !u.is_platform) return redirect('/login?err=blocked', { 'set-cookie': clearState });
    await DB.prepare(`DELETE FROM rate WHERE k=?`).bind('login:' + ip).run();
    await DB.prepare(`UPDATE users SET last_login_at=? WHERE id=?`).bind(now(), u.id).run(); await touchShop(DB, u.shop_id, 0);
    const ses = await newSession(DB, u.id, u.shop_id);
    return new Response(null, { status: 302, headers: headers({ location: '/app', 'cache-control': 'no-store', 'set-cookie': ses }) });
  } catch (_) { return fail(); }
}
async function apiAccountEmail(req, env, ses) {
  const DB = env.DB; const b = await body(req); if (!b) return bad('Bad request');
  if (!(await rateOk(DB, 'acctemail:' + ses.user.id, 5, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
  const email = cleanEmail(b.email); if (!email) return bad('Write a correct email');
  const a = await DB.prepare(`SELECT pw_hash, salt, iter FROM users WHERE id=?`).bind(ses.user.id).first();
  if (typeof b.current_password !== 'string' || !safeEq(await hashPw(b.current_password, a.salt, a.iter), a.pw_hash)) return bad('Current password is wrong', 401);
  const other = await DB.prepare(`SELECT id FROM users WHERE email=? AND id<>?`).bind(email, ses.user.id).first();
  if (other) return bad('This email is already used by another Dokanly account.');
  await DB.prepare(`UPDATE users SET email=? WHERE id=?`).bind(email, ses.user.id).run();
  return json({ ok: true, email });
}
async function apiAccountGoogleLink(req, env, ses) {
  const DB = env.DB; const b = await body(req); if (!b || !b.id_token) return bad('Bad request');
  if (!(await rateOk(DB, 'acctgoogle:' + ses.user.id, 5, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
  const v = await ownerGoogleVerify(DB, String(b.id_token)); if (!v.ok) return bad(v.error, 401);
  const other = await DB.prepare(`SELECT id FROM users WHERE google_sub=? AND id<>?`).bind(v.sub, ses.user.id).first();
  if (other) return bad('This Google account is already linked to another Dokanly account.');
  const byEmail = await DB.prepare(`SELECT id FROM users WHERE email=? AND id<>?`).bind(v.email, ses.user.id).first();
  if (byEmail) return bad('This Google email is already used by another Dokanly account.');
  const me = await DB.prepare(`SELECT email FROM users WHERE id=?`).bind(ses.user.id).first();
  if (me && me.email) await DB.prepare(`UPDATE users SET google_sub=? WHERE id=?`).bind(v.sub, ses.user.id).run();
  else await DB.prepare(`UPDATE users SET google_sub=?, email=? WHERE id=?`).bind(v.sub, v.email, ses.user.id).run();
  return json({ ok: true, google_linked: true, email: (me && me.email) || v.email });
}
async function apiPassword(req, env, ses) {
  const DB = env.DB; const b = await body(req); if (!b) return bad('Bad request');
  if (!(await rateOk(DB, 'pwchange:' + ses.user.id, 5, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
  const a = await DB.prepare(`SELECT pw_hash, salt, iter FROM users WHERE id=?`).bind(ses.user.id).first();
  if (typeof b.current !== 'string' || !safeEq(await hashPw(b.current, a.salt, a.iter), a.pw_hash)) return bad('Current password is wrong', 401);
  const prob = pwProblem(b.password); if (prob) return bad(prob);
  if (b.password !== b.confirm) return bad('The two passwords are not the same');
  const salt = randHex(16);
  await DB.prepare(`UPDATE users SET pw_hash=?, salt=?, iter=?, pw_changed_at=? WHERE id=?`).bind(await hashPw(b.password, salt), salt, PBKDF2_ITER, now(), ses.user.id).run();
  await DB.prepare(`DELETE FROM sessions WHERE user_id=?`).bind(ses.user.id).run();
  return json({ ok: true }, 200, { 'set-cookie': await newSession(DB, ses.user.id, ses.shop.id) });
}

// ---------------------------------------------------------------- v2.0.0 customer accounts (store login: Google + email, free route only)
const CUST_COOKIE = 'dk_cust'; const CUST_DAYS = 180;
const cleanEmail = (v) => { const s = String(v ?? '').trim().toLowerCase().slice(0, 120); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : ''; };
async function newCustomerSession(DB, customerId) {
  const tok = randHex(32); const t = now();
  await DB.prepare(`DELETE FROM customer_sessions WHERE expires_at < ?`).bind(t).run();
  await DB.prepare(`INSERT INTO customer_sessions (id_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)`).bind(await sha256hex(tok), customerId, t, t + CUST_DAYS * 86400e3).run();
  return `${CUST_COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${CUST_DAYS * 86400}`;
}
const clearCustCookie = `${CUST_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
async function customerOf(req, DB) {
  const tok = cookieOf(req, CUST_COOKIE); if (!tok || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const r = await DB.prepare(`SELECT c.id, c.name, c.phone, c.email, c.size_pref, c.birthday, c.budget_monthly, s.expires_at FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.id_hash=?`).bind(await sha256hex(tok)).first();
  if (!r || r.expires_at <= now()) return null;
  return { id: r.id, name: r.name || '', phone: r.phone || '', email: r.email || '', size_pref: r.size_pref || '', birthday: r.birthday || '', budget_monthly: Number(r.budget_monthly) || 0 };
}
// find or create the customer row for a phone (used by bills/orders so Bcoin + history attach to one identity)
async function customerByPhone(DB, phone, name) {
  const ph = cleanPhone(phone || ''); if (!ph) return null;
  let c = await DB.prepare(`SELECT * FROM customers WHERE phone=? ORDER BY id LIMIT 1`).bind(ph).first();
  if (!c) { const id = (await DB.prepare(`INSERT INTO customers (name, phone, created_at) VALUES (?, ?, ?)`).bind(str(name, 80), ph, now()).run()).meta.last_row_id; c = { id, phone: ph, name: str(name, 80) }; }
  else if (name && !c.name) await DB.prepare(`UPDATE customers SET name=? WHERE id=?`).bind(str(name, 80), c.id).run();
  return c;
}
// in-app notification (owner bell / customer account). kind: order, utr, stock, baki, system, offer...
// After the in-app row, the same news goes out as a web push (bounded + fully swallowed: push can never break a caller).
async function notify(DB, shopId, audience, title, bodyText, kind, ref, customerId, phone) {
  try { await DB.prepare(`INSERT INTO notifications (shop_id, audience, customer_id, phone, title, body, kind, ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(shopId || null, audience || 'owner', customerId || null, phone || null, str(title, 120), str(bodyText, 300), kind || 'system', ref ? String(ref) : null, now()).run(); } catch (_) {}
  try {
    let url = '/app#notifications';
    if ((audience || 'owner') === 'owner') url = kind === 'order' ? '/app#orders' : '/app#notifications';
    else {
      url = '/';
      const om = /^order:(\d+)$/.exec(String(ref || ''));
      if (kind === 'order' && om) { const o = await DB.prepare(`SELECT token FROM orders WHERE id=?`).bind(Number(om[1])).first(); if (o && o.token) url = '/o/' + o.token; }
      if (url === '/' && shopId) { const s = await DB.prepare(`SELECT slug FROM shops WHERE id=?`).bind(shopId).first(); if (s && s.slug) url = '/s/' + s.slug + '/account'; }
    }
    await pushNotify(DB, { shopId, audience: audience || 'owner', customerId, phone, title, body: bodyText, url });
  } catch (_) {}
}
