# Dokanly — Product context

## Who it is for
Small shopkeepers in West Bengal, India (first user: BAGBUL BASTRALAY, a clothing/general store). Many run the whole shop from one low-cost Android phone, often on slow or patchy mobile data. Bengali is their first language; the app UI is English-only by the owner's decision, with simple words.

## What it must do
- Billing in seconds: item bill, calculator bill, barcode scan — works offline and syncs later.
- Baki khata (customer dues + supplier dues) in one Khata place, with ageing.
- Stock, purchases, returns, expenses, day close.
- Money in/out in one place; accounting (P&L, Balance Sheet, Trial Balance, Day Book, GST) derived from the same records — never a second set of books.
- Online store with orders, coupons, Bcoin loyalty, WhatsApp bill sharing after save.
- Multi-business: one login, separate shops, one Bcoin across businesses.

## Constraints
- Low-cost phones (e.g. Realme Narzo 30, 4 GB RAM), slow networks: screens must open fast, show last-known data first, never block on heavy sections.
- Zero/near-zero running cost: free tiers only; no paid SMS/OTP gateways; AI features must degrade to templates when free limits end.
- Touch-first: big targets (≥44px), one-thumb reach for Sale, no hover-only actions.
- Owner-only platform items (App prices, approvals, payment UPI) must never be visible or reachable by normal shopkeepers.
- Data safety: schema changes strictly additive; a shop's bills/stock must never be lost in an update.

## Brand
Maroon Gold: deep maroon primary (#7f1d2d family) with gold accent (#d4a017 family), warm paper background. Professional, calm, ledger-like — a shop's hisab book, not a flashy SaaS dashboard.
