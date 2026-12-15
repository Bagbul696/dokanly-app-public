# Changelog

All notable changes to Dokanly are listed here, newest first.
APKs for every release are on the [Releases page](https://dokanlyapp.pages.dev/s/bagbul-shops).

## v3.4.0 + server v2.0.8 — 2026-12-08
**Home completed + item photos + Gmail payment alerts**
- **New Home:** Ajker Hishab, stock strip (value, low, out of stock), Bcoin,
  AI Tools and Coupons cards, Quick Create (New Bill, Purchase, Users, Khata,
  Quotation, Money, Return, Add Item), GST & Reports (E-Invoice, E-Way,
  GSTR-1, GSTR-3B, Day Book, P&L, Stock Report, CA Export) and an Online
  Store card — one compact screen, same colorful tiles
- **Calculator inside New Bill:** Item · Calc · Scan in one screen; item lines
  and calculator lines can mix in a single bill
- **Item photos:** add photos with Camera or Gallery in Item Edit (up to 6);
  photos show in Items and New Bill; fast thumbnails with caching
- **New native screens:** Bcoin (balance, gift, top customers), Coupons
  (create/edit offers), AI Tools (sales prediction, smart shelf, festival
  plan, product description/tags, customer reply, banner, social post),
  Users (website + normal customers in one list), Quotations (create, share,
  convert to bill), Online Store (orders, store switches, store link)
- **Gmail payment alerts (new):** Free QR Auto-Verify can now confirm
  payments from bank/BharatPe **email** alerts forwarded by Gmail — works
  even when the phone is off. Set up in Settings → Payment Gateway →
  "Set up with Gmail" (guide in `docs/gmail-alert-setup/`). Phone
  notification/SMS route still works; use either or both
- Server v2.0.8: Gmail email-alert ingest with sender allowlist, credit-only
  parsing, duplicate rejection and per-shop token (email bodies are never
  stored); coupon list now returns full scope fields for native editing

## v3.3.0 + server v2.0.6 — 2026-12-08
**Payment gateway — auto "Payment Successful", no UTR typing**
- **Free QR Auto-Verify (₹0 fee):** dynamic UPI QR/intent from your own UPI ID
  (BharatPe/FamPay/any merchant ID), unique paise-tagged amount per payment,
  auto-verified from your own bank/merchant alerts (app notification listener,
  SMS, or paste-alert) — bills and online orders mark themselves Paid
- **PhonePe PG + Paytm PG:** connect your own merchant account per shop;
  webhook + status-API verification; Dokanly never holds your money
- Mobile shows a **Pay with UPI Apps** button; computer shows the dynamic QR;
  the screen flips to **Payment Successful** by itself
- Counter bills: **Collect UPI payment (auto)** right after saving a bill
- Safety: unique amounts, time-window matching, duplicate/fake alert
  rejection, optional auto-approve limit, manual confirm always available
- Manual UPI + UTR flow unchanged as fallback

## v3.2.1 — 2026-12-08
**Two-option login + Create Account**
- Premium login screen with the final Dokanly logo (navy receipt + gold ₹ coin)
- Log in with **Email + Password** or **Continue with Google**; mobile + password still works
- **Create Account** in the app — new shopkeepers open a shop in under a minute
- Settings → Login & security: save your login email, link your Google account
- Animated splash screen (logo assembles from four sides)

## v3.2.0 — 2026-12-08
- First two-option login build (superseded by v3.2.1 the same day)

## v3.1.0 — 2026-12-08
**Native app Phase 2 — money, purchases, reports**
- Money & Cash Book with running balance, Payment In/Out, Expenses
- Day Close with denomination counting
- Purchases & supplier orders (WhatsApp order drafts you approve first)
- Reports, GST reports (GSTR-1/3B, HSN), CA reports with CSV export
- GST invoice + A4 print, Returns, EMI/kisti

## v3.0.0 — 2026-12-08
**Native app Phase 1 — Dokanly goes fully native**
- Native Kotlin/Compose app on the same live data as the website
- Home (Ajker Hishab), item billing + Calculator Billing, barcode scan
- Items/stock with out-of-stock items at the bottom, Khata/baki
- Online orders with NEW badge, offline bill queue with safe sync
- Thermal (58/80mm) printing, PDF & WhatsApp bill sharing

## v2.0.5 — 2026-12-08 (server)
- EMI plan creation endpoint for the native app
- GST B2B/B2C bucket fix (buyer GSTIN handling)

## v2.0.4 — 2026-12-08
**Home redesign**
- Maroon Gold compact Home: Ajker Hishab, Quick Create, Money, GST & Reports
- Out-of-stock items sort to the bottom of Items and billing lists
- Tools directory, Users merged by phone, Khata with Due & Ageing
- One-click auto-deploy (GitHub Actions → Cloudflare) goes live

## v2.0.3 — 2026-12-08
- **Calculator Billing** — bill by typing amounts like a calculator

## v2.0.2 — 2026-12-07
- Out-of-stock products hidden from the online store (direct link shows
  "Out of stock" with a back-in-stock alert)
- Online Orders card at the top of Home with NEW badge and order sound

## v2.0.1 — 2026-12-07
- Slow-net & offline fixes: the app opens and saves reliably on weak networks
- App Store owner flow fixed (owner Install/Open free, Buy shows UPI QR)
- Business switcher icon in the top corner

## v2.0.0 — 2026-12-07
**The big combined build**
- Multi-business: one login, fully separate businesses, combined totals
- **Bcoin** loyalty coin (earn 5 per ₹100, 1 coin = ₹0.50)
- Product variants, App Store (20 shop apps)
- UPI + UTR payments and Razorpay option
- Customer accounts with Google + email login, Google Drive backup
- 5 store themes, grouped one-cart checkout across businesses
