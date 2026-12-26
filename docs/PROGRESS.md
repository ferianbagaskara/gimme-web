# Gimerra — Progress Log

**Last Updated:** 2026-12-26

## Completed Milestones
- **Gimerra Rebrand (Wordmark Only):** Renamed app, files (`gimerra-data.json`, `example-gimerra-data.json`), types (`GimerraDataFile`, `GimerraVocabularies`), store (`useGimerraStore`), `gimerra:*` storage keys (with silent fallback from legacy `gimme:*`), skills, and docs.
- **Expanded Default Vocabularies & Live Currency Input:** Upgraded defaults to 11 experiences and 23 categories; added locale-aware thousand/decimal live formatting for `Bought Price` (`src/lib/currencyInput.ts`).
- **Play Priority (`P1–P5`) Separation:** Migrated `Play Priority` off `S/A/B/C/D` onto quiet hairline `P1–P5` queue pills with status dots while keeping solid semantic tier pills exclusively for `My Rating`.
- **README Rewrite & Storage Doc Split:** Rewrote `README.md` in user-focused English and moved storage/recovery implementation details to `docs/STORAGE_AND_RECOVERY.md`.

## Erra Family Standard Conformance (2026-12-26)
Aligned Gimerra with the shared Erra design system, accessibility standards, hardened local storage, direct-file save verification, versioned AI Sync, strict production CSP, and real verification tooling while preserving all gaming features, Coral-Tangerine (`#FF8A4C`) CTA, Pill Controller logo, IDR display-only currency, Eye privacy toggle, and personal data compatibility:

### Tooling, Typecheck, Lint & Security
- Fixed `package.json` `typecheck` to check `tsconfig.app.json` and `tsconfig.node.json` directly instead of the references-only root `tsconfig.json`.
- Added ESLint flat config (`eslint.config.js`, `npm run lint`) and Playwright regression suite (`scripts/browser-regression.mjs`, `npm run test:browser`).
- Upgraded `vitest` from `3.2.4` to `4.1.12` (targeted compatible fix eliminating the 2 critical `tinypool`/`vitest` advisories and 1 moderate `@vitest/mocker` advisory).
- `npm audit --omit=dev`: **0 vulnerabilities**. Full `npm audit`: **0 critical, 0 high** (9 dev-only low/moderate advisories in ESLint transitive tooling).

### Storage, IndexedDB Working Copies & Direct-File Save Hardening
- Added `datasetId` and `revision` to `GimerraDataFile` (`src/types/game.ts`, `src/lib/defaults.ts`, `example-gimerra-data.json`, `validate-gimerra-json.mjs`) with backward-compatible backfill on legacy v1 files.
- Created `src/lib/storage/jsonSafety.ts` enforcing a 10 MiB UTF-8 size limit and strict duplicate JSON key rejection (including unicode-escaped duplicates).
- Created `src/lib/storage/workingCopyDb.ts` using app-scoped IndexedDB (`gimerra-working-copy`) with atomic compare-and-swap versioning, `previous`/`recovery`/`legacy-migration-backup` slots, and readback verification.
- Legacy `localStorage` drafts (`gimerra:draft*` and `gimme:draft*`) migrate only after a verified backup write; migration stops immediately on backup failure and never auto-deletes originals or clears sibling-app storage.
- Hardened `src/lib/storage/fileStorage.ts`: fail-closed pre-write and pre-close exact raw baseline verification, abort on mismatch, post-write disk byte verification, non-empty file refusal on `createNewJsonFile`, and `importJsonCopyViaInput`.
- Updated `src/lib/storage/safeStorage.ts` (`gimerra:activeTab`) and `src/hooks/useGimerraStore.ts` (async loading state, CAS conflict tracking, revision incrementing, retained working copy on Close/Switch, clean base URL tab resume, toast notifications).

### Hardened BYO-LLM AI Sync
- Updated `src/lib/aiSync/{promptBuilder.ts,diffEngine.ts,applyMerge.ts}` and `src/components/modals/AiSyncModal.tsx` with a versioned `aiSync` export contract (`contractVersion: 1`, `datasetId`, `baseRevision`, `exportId`), duplicate key & duplicate game ID rejection, stale-revision guard, bounded tag limits, and full blank-field revalidation at apply time.

### Production CSP, Shared Design System & Accessibility
- Added build-only strict CSP `<meta>` tag (`default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none';`) and `build.assetsInlineLimit: 0` in `vite.config.ts`.
- Eliminated all inline styles (`public/boot-fallback.css`, class-based `public/boot-guard.js` with IDB draft export, native `<meter>` bars in `OverviewView.tsx`/`InsightsView.tsx`, SVG `<rect>` Backlog Health bar, `sr-only` clipboard fallback in `AiSyncModal.tsx`, CSS dialog scroll lock).
- Updated `src/styles/index.css` with `color-scheme: light/dark`, pointer cursor rules on enabled interactive controls, `scroll-padding-bottom`, and high-contrast `:focus-visible` outlines.
- Created `src/components/AccessibleDialog.tsx` (focus trap, pre-commit trigger focus capture & restoration, `Escape` dismissal) and migrated `GameFormModal`, `VocabularyManagerModal`, `AiSyncModal`, and `SafeCloseModal`.
- Standardized `WelcomeScreen` (Open / Create / Import JSON copy / Load example + retained session Resume card), `76px/82px` header, centered `50px` desktop pill dock (`40px` tabs, `aria-current="page"`), `aria-pressed` on toggles, native Library table semantics (`<caption>`, `<th scope="row"><button>`, explicit Edit column), mobile `<article>` cards, `20px/600` page titles, `16px/600` section headings, `24px/30px` KPI figures, desktop KPI row aligned at `y=128px` (`min-h-[156px]`), `16px/20px` padding, `16px` gaps, and adaptive file status pill with safe-area floating mobile dock.
- Updated `RecoveryBanner.tsx` so `permissionLost` renders independently of `conflictState`.
- Updated `DESIGN.md`, `PRD.md`, `AGENTS.md`, `README.md`, `docs/STORAGE_AND_RECOVERY.md`, and `.agents/skills/{gimerra-local-json,gimerra-llm-sync,ui-unslop,gimerra-verify}/SKILL.md`.

## Verification Summary
- `npm.cmd run typecheck`: 0 errors (`tsconfig.app.json` + `tsconfig.node.json`).
- `npm.cmd run lint`: 0 errors, 0 warnings.
- `npm.cmd test`: 3 test files, **48/48 passed** (Vitest 4.1.12).
- `npm.cmd run check:json`: valid (`example-gimerra-data.json`, 4 entries).
- `npm.cmd run check:slop`: 33 files scanned, 0 violations.
- `npm.cmd run build`: succeeded (`index-tHmCDe7-.css` 40.89 kB, `index-Ddqrt0bD.js` 435.66 kB, CSP injected cleanly).
- Inline style scan (`src/`, `public/`, `index.html`): `INLINE_STYLE_HITS=0`.
- `npm.cmd run test:browser`: **154/154 passed, 0 failed** (320/390/768/960/1440px × Light/Dark, zero console/page/CSP errors, keyboard focus trap/restore, native table semantics, refresh + tab restore + clean URL, legacy `gimme:*` migration + sibling storage isolation, corrupted/future schema recovery, mocked FSA denied permission/baseline read error/conflict, hardened AI Sync rejections + approved blank-only merge, Close/Switch retention).
- `npm.cmd audit --omit=dev`: **0 vulnerabilities**. `npm.cmd audit`: **0 critical, 0 high, 9 dev-only (2 low, 7 moderate)** in ESLint transitive tooling.

## CI `npm ci` Dependency Alignment Fix (v1.2.0, 2026-12-26)
- **Root Cause:** Failed GitHub Actions run `51975453460` (`npm ci`) failed because `typescript-eslint@8.28.0` required `typescript >=4.8.4 <5.9.0`, conflicting with locked `typescript@5.9.3`.
- **Fix:** Updated `typescript-eslint` in `package.json` from `^8.28.0` to `^8.77.0` (peerDependencies: `eslint "^8.57.0 || ^9.0.0 || ^10.0.0"`, `typescript ">=4.8.4 <6.1.0"`) and regenerated `package-lock.json` via plain `npm install` (no `--force`, no `--legacy-peer-deps`, `.github/workflows/deploy.yml` unchanged). Retained `typescript@5.9.3` and all other unrelated locked packages (`eslint@9.23.0`, `vite@6.4.6`, `vitest@4.1.12`, `react@19.3.1`).
- **Verification:**
  - Clean `npm ci` (after deleting `node_modules`): exit `0`, 219 packages added (226 audited), zero peer conflicts.
  - `npm.cmd run typecheck`: exit `0` (`tsconfig.app.json` + `tsconfig.node.json`).
  - `npm.cmd run lint`: exit `0` (0 errors, 0 warnings with `typescript-eslint@8.77.0`).
  - `npm.cmd test`: 3 test files, **48/48 passed**.
  - `npm.cmd run check:json`: valid (`example-gimerra-data.json`, 4 entries).
  - `npm.cmd run check:slop`: 33 files scanned, 0 violations.
  - `npm.cmd run build`: succeeded (`index-CIKOCjsi.css` 40.86 kB, `index-CV1tA0Z6.js` 435.66 kB).
  - `npm.cmd run test:browser`: **154/154 passed, 0 failed**.
- **Audit Review:** `npm audit --omit=dev` shows **0 vulnerabilities**. Full `npm audit` improved from 9 advisories (2 low, 7 moderate) down to **2 low** dev-only advisories (`@eslint/plugin-kit <0.3.4` via `eslint@9.23.0`, `GHSA-xffm-g5w8-qvg7`). Zero new advisories introduced.

## Remaining Limitations
- `FileSystemFileHandle` cannot be serialized reliably across full page reloads; users resume from the verified IndexedDB working copy (`Local draft` / `Unsaved changes`) and re-link the disk file when desired.
- 2 dev-only low transitive advisories remain in `eslint@9.23.0` (`@eslint/plugin-kit <0.3.4`); zero runtime/production dependencies are affected (`npm audit --omit=dev` = 0).
- No Service Worker / PWA offline caching is enabled.
- Verification uses headless Chromium on Windows; physical mobile devices, native OS file pickers, Safari/Firefox rendering quirks, and screen-reader output were not manually tested.
