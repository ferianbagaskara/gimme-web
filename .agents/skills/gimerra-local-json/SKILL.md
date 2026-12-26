---
name: gimerra-local-json
description: Governs local-first JSON persistence, IndexedDB working copies, File System Access API hardened auto-saving, IDR default display-only currency formatting, and the Eye hide-price privacy toggle in Gimerra.
---

# Gimerra Local JSON & Privacy

## Persistence Rules
- Primary mode: Browser File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) with serialized latest-wins writes (`DiskSaveCoordinator`), permission checks, fail-closed pre-write and pre-close exact raw baseline verification, post-write disk byte verification, and refusal to overwrite non-empty files on Create New File.
- Save pill states (5 distinct states):
  - `saved` (`Saved to disk`, `bg-tier-a`)
  - `local-draft` (`Local draft`, `bg-tier-b`)
  - `saving` (`Saving...`, `bg-tier-s`)
  - `unsaved` (`Unsaved changes`, `bg-tier-d`)
  - `conflict` (`File conflict`, `bg-coral`)
- Working copy store: App-scoped IndexedDB (`gimerra-working-copy`, object store `records`) with `active`, `previous`, `recovery`, and `legacy-migration-backup` keys using atomic compare-and-swap (CAS) versioning and readback verification.
- Legacy migration: One-time verified-backup migration from `localStorage` (`gimerra:draft*` and legacy `gimme:draft*`). Stops immediately if backup write/verify fails. Never auto-deletes original keys or clears sibling-app storage.
- Preference keys (all prefixed `gimerra:`): `gimerra:theme`, `gimerra:lang`, `gimerra:hidePrices`, `gimerra:activeTab` (clean base URL resume on refresh), `gimerra:recoveryBackup`.
- Asset recovery retries at most once via `sessionStorage` (`gimerra:assetReloadAttempted`) and only auto-reloads when pending changes are durably recoverable.
- Never transmit user library data to any server.

## Currency Rules (`IDR` Default)
- Default `settings.currency` is `"IDR"`.
- Supported display options: `IDR (Rp)`, `USD ($)`, `JPY (¥)`, `EUR (€)`, `GBP (£)`.
- Changing currency ONLY updates the display symbol and locale formatting; `boughtPrice` numeric values in JSON remain untouched.

## Eye Privacy Mask
- Clicking the header Eye icon toggles `hidePrices: boolean` (`aria-pressed`, persisted in `localStorage`).
- When `true`, mask all monetary values across Overview KPIs, Library rows, Insights spend totals/charts, and AI Sync price diffs as `••••••` while preserving layout width via `tabular-nums-clean`.
