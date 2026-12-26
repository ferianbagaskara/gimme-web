---
name: gimerra-verify
description: Final Definition-of-Done verification gate for Gimerra before completing any feature or release. Runs typecheck, lint, unit tests, anti-slop scan, JSON validation, production build, and Playwright browser regressions.
---

# Gimerra Verification Gate

Run all commands and confirm zero errors:
```bash
npm run typecheck
npm run lint
npm test
npm run check:json
npm run check:slop
npm run build
npm run test:browser
```

## Spot-Check Checklist
- [ ] Light Mode & Dark Mode toggle cleanly with `#111111` ink on all bright fills and zero CSP violations.
- [ ] `320`, `390`, `768`, `960`, and `1440px` layouts show zero horizontal overflow, clean floating bottom dock below `1024px`, and desktop KPIs at `y=128px` (`min-h >= 156px`).
- [ ] Active tabs use `aria-current="page"`, toggles use `aria-pressed`, Library rows use native `<th scope="row"><button>`, and dialogs trap/restore focus and dismiss on `Escape`.
- [ ] Refresh restores validated document and last selected tab with clean base URL.
- [ ] Legacy `gimme:*` and `gimerra:*` drafts migrate into `gimerra-working-copy` IndexedDB only after verified backup, leaving originals and sibling keys intact.
- [ ] Direct-file save fails closed on baseline read error, checks exact raw bytes before/during write, and verifies disk bytes after `close()`.
- [ ] AI Sync rejects wrong `datasetId`, stale `baseRevision`, duplicate keys/IDs, and blocked `boughtPrice` edits while applying approved blank-only fills.
