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

## Data Integrity & Security Hardening (v1.2.1, 2026-12-26)
Hardened storage CAS, ephemeral Close/Switch gating, delayed disk-save ordering, strict JSON/UTF-8 validation, exclusive staged FSA writes, minimized AI Sync, dependency audit, and GitHub Actions CI gate (zero UI/Erra design changes, strict CSP preserved):

### Pre-Fix P0 Reproduction Proof
- **Bug 1 (Two-tab stale-close):** Before fix, `active = { version: 2, revision: 1, games: 5 }` dropped back to `active = { version: 3, revision: 0, games: 4, closedForSwitch: true }` after stale Tab B ran Close / Switch (while `previous` held the 5-game record).
- **Bug 2 (Single-tab false conflict on delayed Resume):** Before fix, closing and resuming a clean local draft produced alert `"Working copy changed in another tab"`, header status `"File conflict — example-gimerra-data.json"`, and bumped IDB `version` from `1` to `2`.

### Phase 1 & 2 Changes
- **`src/types/game.ts`, `src/lib/storage/workingCopyDb.ts`:** Added `rawText` archival in `previous`, `openTimeoutMs` (default 5000ms) + `db.onversionchange` safety in `openDatabase`, strict numeric `expectedVersion` in `writeWorkingCopyAtomic` (removed blind `null` overwrites), new `updateWorkingCopyMetaAtomic` & `clearWorkingCopyAtomic`, backup-before-migration for migrated active IDB records, and graceful warning handling if the migration completion marker write fails.
- **`src/lib/storage/saveCoordinator.ts`, `src/hooks/useGimerraStore.ts`, `src/App.tsx`:** Made Close/Switch an ephemeral UI gate (`isSwitchGateOpen`) with zero IDB writes on keep-copy/Resume; CAS-protected `activateOpenedLibrary` (Open/Create/Import/Load example) and `closeFile({ discardWorkingCopy: true })` failing closed on conflict; durable-IDB-first `persistData`; strictly serialized disk writes across resets tagged with `sessionToken`; `onSaved` ignores superseded sessions/datasets/revisions and updates only matching metadata via `updateWorkingCopyMetaAtomic`; `canSafeReload()` and `beforeunload` block reload while IDB writes are pending or durable revision lags live state; startup `try/catch/finally` prevents infinite loading.
- **`src/lib/storage/jsonSafety.ts`, `src/lib/storage/fileStorage.ts`:** Added pre-read `Blob.size` check and strict UTF-8 decoding (`readFileTextStrictUtf8`), rejected dangerous keys (`__proto__`, `constructor`, `prototype`, including unicode-escaped variants), enforced strict canonical v1 field validation (with explicit legacy migration backup), switched `createWritable` to `{ keepExistingData: false }`, and enforced empty-target checks at both `pre-write` and `pre-close` for `createNewJsonFile` (removed `forceOverwrite: true`).
- **`src/lib/aiSync/{promptBuilder.ts,diffEngine.ts,applyMerge.ts}`, `src/components/modals/AiSyncModal.tsx`:** Minimized AI Sync exports (omits `boughtPrice`, `gameStore`, `addedAt`, `updatedAt`, `settings`, `vocabularies.stores`), added `sessionId` to `AiSyncMetadata`, required `aiSync` envelope unconditionally, added `updatedAt` to `readOnlyFields`, validated `sessionId` in both diff and apply phases, and replaced `FileReader` with `readFileTextStrictUtf8`.
- **`package.json`, `package-lock.json`:** Updated `eslint` and `@eslint/js` from `^9.23.0` to `^9.39.5` (same v9 major, retains `typescript@5.9.3` and `typescript-eslint@8.77.0`), resolving both remaining dev-only low advisories (`@eslint/plugin-kit <0.3.4`).
- **`.github/workflows/deploy.yml`, `scripts/browser-regression.mjs`:** Added cross-platform Chromium discovery and wired `typecheck`, `lint`, `test`, `check:json`, `check:slop`, `build`, Playwright Chromium install, and `npm run test:browser` into CI before deployment.

### Verification Summary (v1.2.1)
- Clean `npm.cmd ci` (after deleting `node_modules`): exit `0`, 218 packages added (225 audited), 0 vulnerabilities.
- `npm.cmd run typecheck`: exit `0` (`tsconfig.app.json` + `tsconfig.node.json`).
- `npm.cmd run lint`: exit `0` (0 errors, 0 warnings).
- `npm.cmd test`: 3 test files, **53/53 passed**.
- `npm.cmd run check:json`: valid (`example-gimerra-data.json`, 4 entries).
- `npm.cmd run check:slop`: 33 files scanned, 0 violations.
- `npm.cmd run build`: succeeded (`index-CIKOCjsi.css` 40.86 kB, `index-BZ_PtKTs.js` 447.69 kB).
- `npm.cmd run test:browser`: **172/172 passed, 0 failed** (includes two-tab stale-close, fail-closed stale replace/discard, single-tab delayed Resume, switch Cancel & non-stale replace preserving `previous`, delayed older disk completion, non-empty Create refusal, blocked IDB recoverable UI, malformed UTF-8 import, minimized AI Sync + `sessionId` checks, and sibling storage isolation).
- `npm.cmd audit --omit=dev`: **0 vulnerabilities**. Full `npm.cmd audit`: **0 vulnerabilities**.

## CI Chromium Compatibility & Dialog Focus Fix (v1.2.2, 2026-12-27)
- **Root Cause:** GitHub Actions run `51980189829` passed `npm ci`, verification, and build, but Chromium installation failed because `playwright-core@1.52.0` does not support the Ubuntu 26.04 runner.
- **Dependency Update:** Updated `playwright-core` from `^1.52.0` to `^1.66.1` in `package.json` (`engines.node` `>=18` → `>=20`, compatible with Node `22` in CI) and regenerated `package-lock.json` via plain `npm install` (no `--force`, no `--legacy-peer-deps`, zero unrelated upgrades; `typescript@5.9.3`, `typescript-eslint@8.77.0`, `eslint@9.39.5`, and `vitest@4.1.12` unchanged).
- **AccessibleDialog Timing Fix:** Running the browser regression suite against Playwright `1.66.1` / Chromium `161.0.8219.4` caught a focus/`Escape` race in `src/components/AccessibleDialog.tsx` (`requestAnimationFrame` delayed initial focus, and `Escape` was only bound on the dialog element). Switched initial focus to run synchronously after commit and added a document-level `Escape` handler scoped to the topmost open dialog (`[data-gimerra-dialog="true"]`) with `onCloseRef`.
- **Verification Summary (v1.2.2):**
  - `npm.cmd ci`: exit `0` (218 added, 225 audited, Node `v22.24.0`).
  - `npm.cmd run typecheck`: exit `0` (`tsconfig.app.json` + `tsconfig.node.json`).
  - `npm.cmd run lint`: exit `0` (0 errors, 0 warnings).
  - `npm.cmd test`: 3 test files, **53/53 passed**.
  - `npm.cmd run check:json`: valid (`example-gimerra-data.json`, 4 entries).
  - `npm.cmd run check:slop`: 33 files scanned, 0 violations.
  - `npm.cmd run build`: succeeded (`index-CIKOCjsi.css` 40.86 kB, `index-NYYqTJH9.js` 447.90 kB).
  - `npx.cmd playwright-core install chromium`: installed Chrome for Testing `161.0.8219.4` (playwright chromium `v1260`) to `D:\ai-tools\tmp\ms-playwright\chromium-1260\chrome-win64\chrome.exe`.
  - `npm.cmd run test:browser` (against Chromium `161.0.8219.4`): **172/172 passed, 0 failed**.
  - `npm.cmd audit --omit=dev`: **0 vulnerabilities**. Full `npm.cmd audit`: **0 vulnerabilities**.

## Remaining Limitations
- `FileSystemFileHandle` cannot be serialized reliably across full page reloads; users resume from the verified IndexedDB working copy (`Local draft` / `Unsaved changes`) and re-link the disk file when desired.
- `eslint@9.39.5` is the final v9 release (npm logs an EOL notice for ESLint v9 in favor of v10, which is outside this targeted non-breaking fix).
- No Service Worker / PWA offline caching is enabled.
- Verification uses headless Chromium on Windows; physical mobile devices, native OS file pickers, Safari/Firefox rendering quirks, and screen-reader output were not manually tested.
