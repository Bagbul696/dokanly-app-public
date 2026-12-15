# Dokanly — Design system (v2.0.4 Maroon Gold)

Source of truth: approved screenshots in `~/workspace/goals/dokanly-apk-launch/files/dokanly-home-design-20261208/`. This file records the tokens/rules so future changes stay consistent.

## Tokens
- Primary (maroon): `#7f1d2d`; deep maroon for headers/hero: `#5f1220`; maroon soft tint: `#f7e8ea`.
- Gold accent: `#c9920e` (text-safe on white for large/bold only); gold soft tint: `#fbf3dd`.
- Ink: `#22181b`; secondary text: `#6f5f64` (never gray text on maroon/gold — use white or maroon ink there).
- Paper background: `#faf6f2`; card surface: `#ffffff`; border: `#eadfe0`.
- Success: `#177245`; warning: `#b45309`; danger: `#b42318` — always paired with text, never color alone.
- Radius: cards 14px, tiles 12px, pills 999px. One soft shadow only (`0 1px 3px rgba(60,20,28,.08)`); no stacked shadows, no cards inside cards.

## Typography
- System font stack (fast on slow net; no webfont download). Headings 700, body 400/500.
- Scale: screen title 20px, section head 15px, card value 20–24px, body 14px, meta 12px. Numbers tabular where shown in tables.
- Line length ≤ 65ch on desktop; tables scroll inside their card on mobile, never widen the page.

## Layout rules
- 360px-first. Home is one compact screen: Ajker Hishab KPIs → stock strip → Bcoin/AI/Coupons → Quick Create → GST & Reports → Online Store.
- Bottom nav: 6 filled slots — Home, Bills, Sale (center, raised maroon), Tools, Khata, More. Touch targets ≥44px tall; labels always visible.
- Desktop: left sidebar mirrors the same groups; More never repeats sidebar rows or the brand footer.
- Spacing rhythm: 8px grid; section gap 16px; card padding 14px; tile gap 8px. No cramped padding — if it feels tight, remove content, not padding.
- Hierarchy: one primary number per card; section heads small-caps maroon; gold reserved for the primary action and key highlights.

## Components
- KPI card: label (12px, muted) + value (22px bold) + one-line context. To Collect/To Pay open the right Khata tab.
- Quick Create tile: icon + label + one-line hint; 2 columns mobile, 4 desktop. Icons are single-stroke, maroon on soft tint — not a rainbow of rounded tiles.
- List row: 48px min height, name left, amount/status right, whole row tappable.
- Buttons: primary maroon fill/white text; secondary white/maroon border; danger only for destructive confirms. Focus ring visible (2px gold offset).
- Empty states: one line of text + one action button. Skeletons while loading; last-known data shown first on slow net.

## Anti-slop rules (Impeccable gate)
- No purple/blue gradients, no gradient text, no glassmorphism, no bounce easing.
- No nested cards; group with dividers and spacing instead.
- No gray text on colored backgrounds; check contrast ≥4.5:1 for body text.
- No repetitive identical icon tiles without hierarchy; vary by section purpose.
- No skipped heading levels; every screen has one clear title.
- Motion: 120–180ms ease-out only, respects reduced-motion; nothing animates on the billing path.
