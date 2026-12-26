# Storage, Recovery & Reliability

This document covers Gimerra's client-side persistence, IndexedDB working copies, hardened direct-file saving, schema validation, production CSP, and developer verification scripts.

## App-Scoped IndexedDB & Browser Keys

Gimerra keeps its working copies in a dedicated, app-scoped IndexedDB database (`gimerra-working-copy`, object store `records`) with 4 record keys:
- `active` — current validated working copy with monotonically increasing CAS `version`, `data` (`GimerraDataFile`), and `meta` (`DraftMeta`).
- `previous` — immediately preceding working copy snapshot captured atomically inside the same `readwrite` transaction.
- `recovery` — verbatim copy of any corrupted, invalid-schema, or unsupported-version JSON document.
- `legacy-migration-backup` — verbatim pre-migration backup of any legacy `localStorage` draft (`gimerra:draftData` or `gimme:draftData`) plus `migratedAt` completion marker.

Gimerra-scoped `localStorage` preference keys (all strictly prefixed with `gimerra:`):
- `gimerra:theme` — validated theme (`light` or `dark`)
- `gimerra:lang` — UI language (`en` or `id`)
- `gimerra:hidePrices` — price privacy mask state
- `gimerra:activeTab` — last selected tab (`overview`, `library`, or `insights`) restored cleanly on refresh without URL hash/query pollution
- `gimerra:recoveryBackup` — mirror of preserved recovery JSON for pre-mount fallback download
- Legacy `gimerra:draft*` and `gimme:draft*` keys are read during one-time migration only and are **never auto-deleted**.

Gimerra-scoped `sessionStorage` flag:
- `gimerra:assetReloadAttempted` — prevents repeated automatic reload loops on deployment asset failures.

Cleanup and recovery never call `localStorage.clear()` and never touch sibling apps hosted on the same origin.

## Verified-Backup Legacy Migration

When no `active` IndexedDB record exists and a legacy `localStorage` draft (`gimerra:draftData` or `gimme:draftData`) is found:
1. Gimerra writes the verbatim raw string and metadata to `legacy-migration-backup` in IndexedDB and reads it back in a fresh `readonly` transaction.
2. **If backup write or verification fails, migration stops immediately** without altering or deleting original data.
3. Gimerra validates and migrates the JSON safely (preserving corrupted or future-version documents in `recovery` instead of discarding them).
4. Gimerra atomically writes the validated working copy to `active` with post-write readback verification, then records `migratedAt` on `legacy-migration-backup`.
5. Original `localStorage` keys remain intact.

## Atomic Compare-and-Swap (CAS) & Safe Close/Switch

- Every IndexedDB working-copy write checks `expectedVersion` against `active.version` inside a single `readwrite` transaction. If another tab updated the working copy, the transaction aborts cleanly and surfaces a truthful conflict banner with **Download my copy** and **Reload local copy**.
- Closing/switching a file defaults to **Keep copy & switch**, marking `closedForSwitch: true` on the active record so the Welcome screen presents **Saved working copy available** (**Resume session**, **Download backup JSON**, **Discard local copy**).

## Hardened Direct-File Saving

When linked to a disk file via the File System Access API:
- **Permission checks:** Checks `readwrite` permission before every write; reports **Unsaved changes** truthfully when denied or prompted.
- **Fail-closed pre-write baseline check:** Reads `handle.getFile().text()` and compares exact raw text against `expectedSnapshot.rawText`. Any reread error aborts the save (never caught and ignored).
- **Mid-write (pre-close) verification:** Re-verifies exact raw baseline immediately before `writable.close()`; aborts the staged stream on mismatch or read failure.
- **Post-write byte verification:** Immediately rereads the saved file after `close()` and asserts exact equality with the serialized JSON before reporting **Saved to disk**.
- **Safe Create New File:** Inspects the selected file handle and refuses to overwrite an existing non-empty file.
- **Serialized latest-wins queue:** `DiskSaveCoordinator` guarantees max concurrency of 1.

## Schema Validation & Strict JSON Parsing

- Enforces a **10 MiB** UTF-8 size limit (`src/lib/storage/jsonSafety.ts`).
- Rejects duplicate JSON object keys at any nesting depth (including unicode-escaped duplicates).
- Rejects duplicate `game.id` values.
- Validates or backfills `datasetId` and `revision` (`0` for older v1 files) cleanly without mutating numeric `boughtPrice` values.
- Silently maps legacy `S — Must Play`..`D — Optional` values in `playPriority` to `P1 — Must Play`..`P5 — Optional` on file open/import. (AI Sync accepts only `P1`–`P5`.)

## Production CSP & Startup Recovery

- Production builds inject a strict `<meta http-equiv="Content-Security-Policy">` (`default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none';`) and set `build.assetsInlineLimit: 0`.
- Zero inline `<script>` tags or inline `style` attributes exist in production output (`public/boot-guard.js`, `public/boot-fallback.css`, native `<meter>`, SVG `<rect>`, and CSS dialog scroll lock).
- `public/boot-guard.js` and `ErrorBoundary.tsx` both support exporting saved drafts from IndexedDB (`gimerra-working-copy`) and Gimerra-only resets.

## Verification Scripts

```bash
npm run typecheck
npm run lint
npm test
npm run check:json
npm run check:slop
npm run build
npm run test:browser
```
