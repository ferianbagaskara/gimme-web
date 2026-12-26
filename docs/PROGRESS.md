# Gimerra — Progress Log

**Last Updated:** 2026-12-26

## Completed Milestones
- **Gimerra Rebrand (Wordmark Only):** Renamed app, files (`gimerra-data.json`, `example-gimerra-data.json`), types (`GimerraDataFile`, `GimerraVocabularies`), store (`useGimerraStore`), `gimerra:*` storage keys (with silent fallback from legacy `gimme:*`), skills, and docs.
- **Expanded Default Vocabularies & Live Currency Input:** Upgraded defaults to 11 experiences and 23 categories; added locale-aware thousand/decimal live formatting for `Bought Price` (`src/lib/currencyInput.ts`).
- **Play Priority (`P1–P5`) Separation:** Migrated `Play Priority` off `S/A/B/C/D` onto quiet hairline `P1–P5` queue pills with status dots while keeping solid semantic tier pills exclusively for `My Rating`.
- **README Rewrite & Storage Doc Split:** Rewrote `README.md` in user-focused English and moved storage/recovery implementation details to `docs/STORAGE_AND_RECOVERY.md`.

## Erra UI/UX Alignment (2026-12-26)
Aligned Gimerra's UI/UX with the approved Erra shared design system while preserving all existing game-library features, JSON schema, AI Sync rules, storage/recovery behavior, price privacy toggle, and Coral-Tangerine branding:
- **Shared Tokens & Focus (`src/styles/index.css`):** Added `--text-muted-on-subtle` (`#626B79` light / `#9CA3AF` dark), `14px` body baseline, global `:focus-visible` high-contrast outline (`2px solid var(--color-ink)`), and `scroll-padding-bottom: 96px` for mobile dock clearance.
- **App Shell (`src/App.tsx`):**
  - `1200px` max-width container including `24px` desktop (`md:px-6`) and `16px` mobile (`px-4`) gutters.
  - `82px` desktop header (`lg:grid-cols-[1fr_auto_1fr]`) with truly centered `50px` pill nav and `40px` inner tab items.
  - `40px` desktop header controls; `>= 44px` touch targets below `lg` (`1024px`).
  - Compact viewport-clamped File (`w-64`) and Settings (`w-72`) dropdowns with `Escape` focus restoration to triggers.
  - Floating bottom dock below `1024px` (`lg:hidden`) with icon stacked directly above label.
- **Views (`OverviewView.tsx`, `LibraryView.tsx`, `InsightsView.tsx`, `WelcomeScreen.tsx`):**
  - Added `20px` page headings on Overview and Library; matched Insights heading to `20px`.
  - Set KPI figures to `30px` (`tabular-nums-clean`) across Overview's 4 actual KPIs and Insights' 3 spend KPIs.
  - Standardized card padding (`20px`), radii (`24px` desktop / `16px` mobile), and gaps (`16–20px`).
  - Set Library desktop rows to `>= 52px` (`h-[52px]`) with visible `focus-visible` outlines; mobile cards `min-h-[56px]`.
  - Aligned `WelcomeScreen` to `560px` max width.
- **Modals & Recovery (`GameFormModal.tsx`, `VocabularyManagerModal.tsx`, `SafeCloseModal.tsx`, `AiSyncModal.tsx`, `RecoveryBanner.tsx`):**
  - Standardized `GameFormModal` and `VocabularyManagerModal` to `max-w-[560px]` with `20px` spacing and `>= 44px` mobile / `40px` desktop controls.
  - Preserved `AiSyncModal` at `max-w-3xl` for diff review legibility.
- **Docs Updated:** `DESIGN.md` and `docs/PROGRESS.md`.

## Verification Summary
- `npm.cmd test`: 3 test files, 42/42 tests passed.
- `npm.cmd run typecheck`: 0 errors.
- `npm.cmd run check:slop`: 30 files scanned, 0 violations.
- `npm.cmd run check:json`: valid (`example-gimerra-data.json`, 4 entries).
- `npm.cmd run build`: succeeded (`index-C9CPqHOo.css` 54.02 kB, `index-D_i7OFRz.js` 404.48 kB).
- Headless Chromium QA (`320`, `390`, `768`, `1440` × Light/Dark + old-browser storage/recovery): **123/123 passed, 0 failed** (zero runtime/console errors).
  - Verified fixes during QA: eliminated `320px` header overflow (`340px` → `320px`) via tighter `< sm` `BrandLogo` scaling and icon-only `44×44px` file-status button; clamped mobile File and Settings dropdowns to viewport gutters (`left-4 right-4 top-[72px]`); moved `role="dialog"` onto the inner `560px` panel of `VocabularyManagerModal`.

## Remaining Limitations
- `FileSystemFileHandle` cannot be serialized reliably across reloads in Gimerra's current persistence model; users re-link disk files after a full reload.
- No Service Worker / PWA offline caching is enabled.
- Verification uses headless Chromium on Windows; physical mobile devices, native OS file pickers, Safari/Firefox rendering quirks, and screen-reader output were not manually tested.
