---
name: gimerra-orchestrator
description: Coordinates multi-file feature implementation and parallel subagents in Google Antigravity Manager View for Gimerra. Use for full-page builds, modals, or multi-module refactors; skip for single-line fixes or minor copy edits.
---

# Gimerra Orchestrator

Follow this strict 4-phase pipeline to keep parallel work conflict-free and token-efficient.

## Phase 1: Contract Lock (Sequential)
Before spawning parallel subagents, lock shared contracts in a single pass:
- `src/types/game.ts` (types, enums, state shape)
- `src/styles/index.css` (Tailwind v4 `@theme` tokens)
- `src/lib/i18n.ts` (shared EN/ID keys, if adding new UI copy)

## Phase 2: Parallel Build (Disjoint File Ownership)
Assign each subagent strictly non-overlapping file paths:
- **Agent A (Data & Persistence):** `src/lib/storage/`, `src/hooks/useGimerraStore.ts`
- **Agent B (AI Sync Engine & Modal):** `src/lib/aiSync/`, `src/components/modals/AiSyncModal.tsx`
- **Agent C (Overview & Insights Views):** `src/components/views/OverviewView.tsx`, `src/components/views/InsightsView.tsx`
- **Agent D (Library View & Game Form Modal):** `src/components/views/LibraryView.tsx`, `src/components/modals/GameFormModal.tsx`

Subagents MUST return a concise 5-line summary (files touched, exported symbols, edge cases handled) instead of pasting full source files.

## Phase 3: Anti-Slop & Schema Audit
Run automated gates:
1. `npm run check:slop`
2. `npm run check:json`
3. `npm run typecheck`

## Phase 4: Integration & Verify
Wire routes/modals in `src/App.tsx`, invoke `gimerra-verify`, and confirm `npm run build` passes cleanly.
