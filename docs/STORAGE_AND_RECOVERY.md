# Storage, Recovery & Reliability

This document covers Gimerra's client-side persistence, recovery protections, schema migration rules, and developer verification scripts.

## Gimerra-Scoped Storage (`gimerra:*`)

All browser storage keys are strictly prefixed with `gimerra:`:

- `localStorage` keys:
  - `gimerra:draftData` — active JSON library draft
  - `gimerra:draftFileName` — name of the active library file (default `gimerra-data.json`)
  - `gimerra:draftMeta` — draft metadata (save state / interrupted-write tracking)
  - `gimerra:recoveryBackup` — intact copy of corrupted, invalid-schema, or unsupported-version JSON documents
  - `gimerra:theme` — validated theme preference (`light` or `dark`)
  - `gimerra:lang` — UI language preference (`en` or `id`)
  - `gimerra:hidePrices` — price privacy mask state
- `sessionStorage` flag:
  - `gimerra:assetReloadAttempted` — prevents repeated automatic reload loops on deployment asset failures

On startup, Gimerra performs a one-time silent fallback read from legacy `gimme:*` keys so existing local preferences and drafts are preserved. Cleanup and recovery never call `localStorage.clear()` and never touch sibling apps hosted on the same origin.

## Startup Guard & Error Boundary

- **`public/boot-guard.js`:** Loaded as a CSP-safe external script (no inline `<script>` tags in `index.html`). It hydrates the validated `.dark` theme class safely before React mounts, catches pre-mount boot and asset errors, retries deployment asset failures **at most once** (and only when pending changes are recoverable), and exposes a plain-DOM fallback screen with draft export and Gimerra-only reset.
- **`src/components/ErrorBoundary.tsx`:** Catches unexpected rendering errors inside React and provides an accessible recovery screen with expandable technical details, draft download, and a retry action without deleting your local draft or disk file.

## Schema Validation & Safe Migration

Stored and opened JSON files are validated and migrated safely without mutating numeric `boughtPrice` values:

- Older unversioned files, `schemaVersion: 0`, string `"1"`, and ASCII-hyphen enum formats are normalized cleanly to the current v1 schema.
- Legacy `S — Must Play` through `D — Optional` values in `playPriority` are silently mapped to `P1 — Must Play` through `P5 — Optional` on file open/import. (During BYO-LLM AI Sync, only `P1`–`P5` values are accepted.)
- Corrupted JSON, invalid schemas, and unsupported newer versions (for example, `schemaVersion: 2`) are never overwritten. They are preserved intact in `gimerra:recoveryBackup` with **Download raw JSON**, **Copy raw JSON**, and **Discard preserved draft** controls in the recovery banner.

## Accurate Save States & Disk Safety

The header status pill distinguishes 5 save states:

| State | Indicator | Meaning |
| --- | --- | --- |
| **Saved to disk** | `bg-tier-a` | Written and verified against the linked disk file handle. |
| **Local draft** | `bg-tier-b` | Saved in browser `localStorage` only (no linked disk file). |
| **Saving...** | `bg-tier-s` | Serialized disk write currently in progress. |
| **Unsaved** | `bg-tier-d` | Disk write failed, permission was lost, storage is blocked, or an interrupted save was recovered. |
| **Conflict** | `bg-coral` | External file modification detected before write; offers **Download my copy**, **Overwrite with my copy**, or **Reload from disk**. |

## Known Limitations

- Browsers cannot serialize `FileSystemFileHandle` objects in `localStorage` across full page reloads. After reloading a tab, Gimerra resumes as **Local draft** (or **Unsaved** if an interrupted disk write was detected) until you re-open the disk file.
- No Service Worker or PWA caching is used.

## Verification Scripts

Run these commands locally before committing changes or releasing:

```bash
npm run typecheck
npx tsc -p tsconfig.app.json --noEmit
npx tsc -p tsconfig.node.json --noEmit
npm test
npm run check:slop
npm run check:json
npm run build
```
