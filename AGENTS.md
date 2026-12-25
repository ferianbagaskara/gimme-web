# AGENTS.md — Gimerra Workspace Rules

## Project Stack
- **Framework:** Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first `@theme` in `src/styles/index.css`).
- **Icons & Fonts:** `lucide-react`, `@fontsource/plus-jakarta-sans`.
- **Architecture:** 100% client-side, local-first JSON (`gimerra-data.json`). Zero backend, zero external API calls, zero telemetry.
- **Core Symbols:** `GimerraDataFile`, `GimerraVocabularies`, `useGimerraStore` (`src/hooks/useGimerraStore.ts`).

## Always-On Invariants
1. **Default Currency:** `IDR` (`Rp`), display-only formatting. Never convert or mutate `boughtPrice` numbers when switching currency.
2. **Read-Only AI Sync Protection:** AI Sync may ONLY fill blank `playPriority`, `gameplayExperience`, and `category` fields. Never allow re-import to overwrite `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, or delete existing games.
3. **`N/A — Software` Auto-Sync:** Setting `backlogStatus = "N/A — Software"` forces `myRating = "N/A — Software"` and `playPriority = "N/A — Software"`.
4. **Anti-Slop Enforcement:** Follow `DESIGN.md` and run `npm run check:slop` before finishing any UI change.
5. **Strict CSP:** No inline `<script>` tags in `index.html`. Hydrate `.dark` class in `src/main.tsx` before React mounts.

## Antigravity Skills Map (`.agents/skills/`)
- `gimerra-orchestrator` — Multi-file feature planning, phase gating, and parallel subagent file-ownership locks.
- `ui-unslop` — Soft Modern Consumer UI/UX anti-slop rubric + `scripts/check-slop.mjs`.
- `gimerra-local-json` — File System Access API auto-save, backup download, IDR currency display, and Eye privacy mask.
- `gimerra-llm-sync` — Strict BYO-LLM prompt builder, diff/validation engine + `scripts/validate-gimerra-json.mjs`.
- `gimerra-i18n` — `English` & `Indonesia` UI localization while keeping JSON enums canonical.
- `gimerra-verify` — Final Definition-of-Done checklist (typecheck, slop check, JSON check, build, responsive QA).
