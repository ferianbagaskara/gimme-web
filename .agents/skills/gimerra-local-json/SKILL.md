---
name: gimerra-local-json
description: Governs local-first JSON persistence, File System Access API auto-saving, IDR default display-only currency formatting, and the Eye hide-price privacy toggle in Gimerra.
---

# Gimerra Local JSON & Privacy

## Persistence Rules
- Primary mode: Browser File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) with serialized latest-wins writes, permission checks, and external-file conflict detection (`DiskSaveCoordinator`).
- Save pill states (5 distinct states):
  - `saved` (`Saved to disk`, `bg-tier-a`)
  - `local-draft` (`Local draft`, `bg-tier-b`)
  - `saving` (`Saving...`, `bg-tier-s`)
  - `unsaved` (`Unsaved`, `bg-tier-d`)
  - `conflict` (`Conflict`, `bg-coral`)
- Fallback mode (Safari/Firefox/after reload): Durable `localStorage` working copy (`gimerra:draftData` + `gimerra:draftMeta` + `gimerra:draftFileName`) with one-click `Download backup JSON` and `Open gimerra-data.json`.
- Recovery & Isolation: All Gimerra keys MUST use the `gimerra:` prefix (with one-time silent fallback migration from legacy `gimme:*` keys on startup). Never call `localStorage.clear()` or mutate sibling-app keys (such as FINANS). Corrupted JSON and unsupported future schemas are preserved verbatim in `gimerra:recoveryBackup` instead of silently discarded.
- Asset recovery retries at most once via `sessionStorage` (`gimerra:assetReloadAttempted`) and only auto-reloads when pending changes are durably recoverable.
- Never transmit user library data to any server.

## Currency Rules (`IDR` Default)
- Default `settings.currency` is `"IDR"`.
- Supported display options: `IDR (Rp)`, `USD ($)`, `JPY (¥)`, `EUR (€)`, `GBP (£)`.
- Changing currency ONLY updates the display symbol and locale formatting; `boughtPrice` numeric values in JSON remain untouched.

## Eye Privacy Mask
- Clicking the header Eye icon toggles `hidePrices: boolean` (persisted in `localStorage`).
- When `true`, mask all monetary values across Overview KPIs, Library rows, Insights spend totals/charts, and AI Sync price diffs as `••••••` while preserving layout width via `tabular-nums-clean`.
