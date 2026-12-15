# Dokanly (v1.18.0) - Self-Hosting & Update Guide (No AI Needed)

This repository contains the full source code for **Dokanly (v1.18.0)**.
It runs on **Cloudflare Workers + Cloudflare D1** (free tier at https://dash.cloudflare.com).

## What is new in v1.18.0
- Single-shot 1x barcode scanning (camera never double-scans or adds qty twice) + duplicate-barcode warning.
- Vyapar-style New Bill: Customer card (Name, Mobile, Phone Contacts picker, Saved List) and a "+ Add Product" sheet with search, Scan 1x, category pills, qty steppers and a green "OK -> Add to Bill" bar.
- Contacts picked from the phone are auto-saved as customers/suppliers (deduplicated by phone).
- Vyapar-style Add/Edit Item with 2 tabs: Pricing | Stock & Details.
- Barcode Labels screen shows "Stock: X" and a clear STICKERS label; printing stickers never changes stock.

## 1. Prerequisites (one-time)
1. Install Node.js (v20+) from https://nodejs.org
2. Create a free Cloudflare account at https://dash.cloudflare.com
3. Open a terminal in this folder and run:
   ```bash
   npm install -g wrangler
   wrangler login
   ```

## 2. Create Database & Configure Wrangler (one-time)
1. Copy `wrangler.example.toml` to `wrangler.toml`.
2. Create your D1 database:
   ```bash
   wrangler d1 create dokanly-app-db
   ```
3. Paste the `database_id` from the output into `wrangler.toml`.
4. The app creates its tables automatically on first run (CREATE TABLE IF NOT EXISTS).

## 3. Set Your Owner Codes (one-time, before first deploy)
The platform setup code and backup key are baked in as SHA-256 hashes at build time.
Choose two codes only you know, then build with them:
```bash
SETUP_CODE_SHA256=$(printf %s 'YOUR-SETUP-CODE' | sha256sum | cut -d' ' -f1) \
BACKUP_KEY_SHA256=$(printf %s 'YOUR-BACKUP-KEY' | sha256sum | cut -d' ' -f1) \
npm run build
```
Keep the codes themselves private. Never commit codes, keys or passwords to GitHub.

## 4. Build, Test & Deploy Updates Anytime
Whenever you edit files under `src/`:
```bash
npm run build
npm test
wrangler deploy
```

## 5. Database Safety Rule (IMPORTANT)
- Schema changes must stay **strictly additive**: only `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN`. Never DROP or rename tables/columns, so existing shop data is never lost.
- Always keep your latest JSON backup file safe in Google Drive.
- Restore a backup from the app's Admin / Backup section once deployed.
- Set any future secrets with `wrangler secret put SECRET_NAME`, never in code.
