---
name: gimme-local-json
description: Governs local-first JSON persistence, File System Access API auto-saving, IDR default display-only currency formatting, and the Eye hide-price privacy toggle in Gimme.
---

# Gimme Local JSON & Privacy

## Persistence Rules
- Primary mode: Browser File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) with silent auto-save and `Saved` (emerald dot) / `Saving...` / `Unsaved` header pill states.
- Fallback mode (Safari/Firefox): In-memory state synced with `localStorage` draft backup + one-click `Download backup JSON` and `Import JSON` file picker.
- Never transmit user library data to any server.

## Currency Rules (`IDR` Default)
- Default `settings.currency` is `"IDR"`.
- Supported display options: `IDR (Rp)`, `USD ($)`, `JPY (¥)`, `EUR (€)`, `GBP (£)`.
- Changing currency ONLY updates the display symbol and locale formatting; `boughtPrice` numeric values in JSON remain untouched.

## Eye Privacy Mask
- Clicking the header Eye icon toggles `hidePrices: boolean` (persisted in `localStorage`).
- When `true`, mask all monetary values across Overview KPIs, Library rows, Insights spend totals/charts, and AI Sync price diffs as `••••••` while preserving layout width via `tabular-nums-clean`.
