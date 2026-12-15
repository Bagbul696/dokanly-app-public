<p align="center"><img src="screenshots/logo.png" width="120" alt="Dokanly logo"></p>

# Dokanly — Billing, Khata & Online Shop for Small Businesses

Dokanly is a complete shop-management system built for small shopkeepers in
India. One app runs the counter, the credit book (khata), the stock, and the
shop's own online store — fast even on low-cost phones and slow internet, and
designed to run at zero monthly cost on free-tier cloud services.

**Live demo store:** https://dokanlyapp.pages.dev/s/bagbul-shops

**Download Android app:** https://github.com/Bagbul696/dokanly-app-public/releases/latest

## Screenshots

### The App

| Home | Billing (New Bill) | Add Item | Tools |
|---|---|---|---|
| ![Home](screenshots/app-home.png) | ![Billing](screenshots/app-billing.png) | ![Add Item](screenshots/app-add-item.png) | ![Tools](screenshots/app-tools.png) |

| Khata (credit book) | Add to Khata | Bcoin rewards |  |
|---|---|---|---|
| ![Khata](screenshots/app-khata.png) | ![Add to Khata](screenshots/app-add-khata.png) | ![Bcoin rewards](screenshots/app-bcoin.png) |  |

### Online Store

| Store home | Products |
|---|---|
| ![Store home](screenshots/store-top.png) | ![Products](screenshots/store-products.png) |

## Features

- **Billing** — counter bills with barcode scan, calculator bill, 10 bill
  designs (A4 + thermal 58/80mm), bill stamp, WhatsApp bill sharing, GST
  invoices, quotations that convert to bills
- **Khata book** — customer & supplier dues in Khatabook style: "Will Give /
  Will Get" entries, running balance, date-wise history, WhatsApp payment
  reminders, add members from phone contacts, due-ageing report
- **Stock** — items with variants (size/colour), photos, low-stock alerts,
  stock-in purchases with supplier dues, barcode labels, dead-stock alerts
- **Online store** — every shop gets a public storefront (`/s/<shop>`) with
  cart, checkout, COD, delivery slots, free-delivery progress bar, coupons,
  combo offers, festival sale scheduler, abandoned-cart reminders, price-drop
  alerts, scratch cards, and multiple store themes (fashion, grocery, food
  delivery, and more)
- **Payments** — UPI QR with automatic payment confirmation (dynamic QR +
  Gmail payment-alert verification, no UTR typing), Razorpay / PhonePe /
  Paytm gateway options, EMI tracking
- **Customer rewards** — Bcoin loyalty coins with owner-editable earn rate,
  coin value, minimum redeem and max discount per bill; referral coins,
  birthday offers
- **Reports** — today's accounts, profit per product, GST GSTR-1 / GSTR-3B /
  HSN summaries, e-invoice & e-way bill previews, accounting views
- **Multi-shop** — one login, fully separate businesses, combined backup and
  totals; staff roles; delivery-boy system; web push notifications
- **Android app** — native Kotlin/Jetpack Compose app (same data as the web),
  offline queue, Google + email login, designed for low-cost phones

## Tech stack

- **Backend:** one Cloudflare Worker (Pages) + Cloudflare D1 database —
  no server to maintain, runs on the free tier
- **Web app:** server-rendered pages + vanilla JS, built from `src/` into a
  single worker by `tools/build.mjs`
- **Android:** Kotlin + Jetpack Compose (`android-native/`), built and
  released by GitHub Actions
- **Tests:** Node test suite (`npm test`) using `node:sqlite` as a D1 stand-in

## Run your own copy

You need your own free Cloudflare account and (for the Android app) your own
signing key. Nothing in this repo contains the original shop's keys or data.

1. **Database** — create a D1 database in Cloudflare, put its ID in
   `wrangler.toml` (replace `YOUR_D1_DATABASE_ID`). Schema migrations run
   automatically on first request.
2. **Setup secrets** — choose a one-time setup code and a backup key. Only
   their SHA-256 hashes are baked into the build:
   `SETUP_CODE_SHA256` and `BACKUP_KEY_SHA256` environment variables when
   running `node tools/build.mjs`.
3. **Build & deploy** — `npm test`, then `node tools/build.mjs`, then deploy
   `site/_worker.js` to Cloudflare Pages (the built worker is git-ignored;
   CI builds it). GitHub Actions can do this for you if you add a
   `.github/workflows/deploy.yml` workflow and these Actions secrets:
   - `CLOUDFLARE_API_TOKEN` — Pages edit + KV read
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_KV_NAMESPACE_ID` — KV namespace holding a
     `dokanly-prod-hashes` key with `{"setup": "<sha256>", "backup": "<sha256>"}`
4. **First account** — open `/setup?code=<your setup code>` once to create
   the platform owner and first shop. After that `/setup` is disabled.
5. **Android app** — generate your own keystore, then add GitHub Actions
   secrets `KEYSTORE_B64` (base64 of the keystore file) and
   `KEYSTORE_PASSWORD`. A `build-native.yml` GitHub Actions workflow can build, test and
   release the APK. Update `config/assetlinks.json` with your key's SHA-256
   fingerprint and your own package name if you change it.
6. **Optional integrations** — Google login, Razorpay, Gmail payment alerts
   (`docs/gmail-alert-setup/`) are configured per shop in Settings with your
   own keys; none are included in this repo.

## Repository layout

```
src/            Worker source (a_core, b_logic, c_store, d_pages, e_api, ...)
tools/          Build + release scripts
test/           Node test suite
android-native/ Kotlin/Compose Android app
android/        TWA manifest for the web-wrapper APK
docs/           Setup guides (e.g. Gmail payment alerts)
screenshots/    App screenshots used in this README
```

## License

No license file is included — all rights reserved. You may view the code,
but reuse requires the owner's permission.
