---
name: gimerra-verify
description: Final Definition-of-Done verification gate for Gimerra before completing any feature or release. Runs typecheck, anti-slop scan, JSON validation, production build, and responsive UX checks.
---

# Gimerra Verification Gate

Run all four commands and confirm zero errors:
```bash
npm run typecheck
npm run check:slop
npm run check:json
npm run build
```

## Manual / Browser Spot-Check
- [ ] Light Mode & Dark Mode toggle cleanly with zero `#FFFFFF`-on-bright-pill contrast issues.
- [ ] `IDR (Rp)` is default currency; switching to `USD`/`JPY` changes display only.
- [ ] Eye button masks every price across Overview, Library, and Insights.
- [ ] Setting `N/A — Software` auto-syncs `My Rating` and `Play Priority`.
- [ ] AI Sync Step 2 blocks a simulated `boughtPrice` change and applies only blank fills.
- [ ] Mobile (`< 768px`) shows bottom navigation bar with zero horizontal overflow.
