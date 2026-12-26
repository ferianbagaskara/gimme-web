# AGENTS.md — Gimerra Workspace Rules

## Project Stack
- **Framework:** Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first `@theme` in `src/styles/index.css`).
- **Icons & Fonts:** `lucide-react`, `@fontsource/plus-jakarta-sans`.
- **Architecture:** 100% client-side, local-first JSON (`gimerra-data.json`) with app-scoped IndexedDB working copies (`gimerra-working-copy`). Zero backend, zero external API calls, zero telemetry.
- **Core Symbols:** `GimerraDataFile`, `GimerraVocabularies`, `AiSyncMetadata`, `useGimerraStore` (`src/hooks/useGimerraStore.ts`).

## Always-On Invariants
1. **Default Currency:** `IDR` (`Rp`), display-only formatting. Never convert or mutate `boughtPrice` numbers when switching currency.
2. **Read-Only AI Sync Protection:** AI Sync uses a minimized, required versioned `aiSync` contract (`contractVersion`, `datasetId`, `baseRevision`, `exportId`, `sessionId`), omits `boughtPrice`/`gameStore`/`addedAt`/`updatedAt`/`settings`/`vocabularies.stores`, rejects duplicate/dangerous keys, duplicate IDs, and stale revisions/sessions, revalidates every still-blank field and novel tag approval at apply time, and may ONLY fill blank `playPriority`, `gameplayExperience`, and `category` fields. Never allow re-import to overwrite `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, `addedAt`, `updatedAt`, or delete/invent games.
3. **`N/A — Software` Auto-Sync:** Setting `backlogStatus = "N/A — Software"` forces `myRating = "N/A — Software"` and `playPriority = "N/A — Software"`.
4. **Hardened Storage & Direct-File Saving:** Working copies live in `gimerra-working-copy` IndexedDB with strict transactional CAS versioning (`writeWorkingCopyAtomic`, `updateWorkingCopyMetaAtomic`, `clearWorkingCopyAtomic` — never blind `null` overwrites), verbatim `rawText` preserved in `previous`, ephemeral Close/Switch gate (zero IDB writes on keep-copy/Resume), open timeout + `onversionchange` safety, and verified-backup migration from `localStorage` (`gimerra:draft*` and legacy `gimme:draft*`). Never auto-delete originals or clear sibling-app storage. Direct-file writes check `Blob.size` before reading, decode UTF-8 strictly, use `createWritable({ keepExistingData: false })`, fail closed on baseline reread errors, check exact raw bytes (or empty target for Create New) before/during staged write, and verify disk bytes after `close()`. Each edit is persisted durably in IDB before scheduling disk writes, and delayed disk completions never overwrite newer revisions.
5. **Anti-Slop Enforcement:** Follow `DESIGN.md` and run `npm run check:slop` before finishing any UI change.
6. **Strict Production CSP:** Zero inline `<script>` tags and zero inline `style` attributes. Use `public/boot-guard.js`, `public/boot-fallback.css`, native `<meter>`, SVG `<rect>`, and CSS dialog scroll lock (`body:has([data-gimerra-dialog="true"])`).

## Verification Scripts
- `npm run typecheck` — Checks `tsconfig.app.json` and `tsconfig.node.json` directly (never references-only root config).
- `npm run lint` — Runs ESLint flat config (`eslint.config.js`).
- `npm test` — Runs Vitest unit tests (`currencyInput`, `diffEngine`, `reliability`).
- `npm run check:json` — Validates `example-gimerra-data.json` (including duplicate keys & IDs).
- `npm run check:slop` — Scans `src/` for banned visual patterns.
- `npm run build` — Builds production bundle with strict CSP `<meta>` injection.
- `npm run test:browser` — Runs Playwright Chromium regression suite (`scripts/browser-regression.mjs`).

## Antigravity Skills Map (`.agents/skills/`)
- `gimerra-orchestrator` — Multi-file feature planning, phase gating, and parallel subagent file-ownership locks.
- `ui-unslop` — Soft Modern Consumer UI/UX anti-slop rubric + `scripts/check-slop.mjs`.
- `gimerra-local-json` — IndexedDB working copy CAS, File System Access API hardened auto-save, IDR currency display, and Eye privacy mask.
- `gimerra-llm-sync` — Strict versioned BYO-LLM prompt builder, diff/validation engine + `scripts/validate-gimerra-json.mjs`.
- `gimerra-i18n` — `English` & `Indonesia` UI localization while keeping JSON enums canonical.
- `gimerra-verify` — Final Definition-of-Done checklist (typecheck, lint, unit tests, slop check, JSON check, build, browser regressions).
