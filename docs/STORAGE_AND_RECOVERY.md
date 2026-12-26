# Storage, Recovery & Reliability

This document covers Gimerra's client-side persistence, IndexedDB working copies, hardened direct-file saving, schema validation, production CSP, and developer verification scripts.

## App-Scoped IndexedDB & Browser Keys

Gimerra keeps its working copies in a dedicated, app-scoped IndexedDB database (`gimerra-working-copy`, object store `records`) with 4 record keys:
- `active` — current validated working copy with monotonically increasing CAS `version`, `data` (`GimerraDataFile`), verbatim `rawText`, and `meta` (`DraftMeta`).
- `previous` — immediately preceding working copy snapshot (including verbatim `rawText`) captured atomically inside the same `readwrite` transaction.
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

## Atomic Compare-and-Swap (CAS) & Ephemeral Close/Switch

- Every IndexedDB working-copy mutation requires an explicit numeric `expectedVersion` (no blind `null` overwrites):
  - `writeWorkingCopyAtomic` rejects stale versions inside a single `readwrite` transaction, archives the existing record (with verbatim `rawText`) to `previous`, and verifies readback.
  - `updateWorkingCopyMetaAtomic` verifies `version`, `datasetId`, and `revision` before updating only disk metadata, preventing delayed older disk-save completions from rolling back newer revisions.
  - `clearWorkingCopyAtomic` verifies `expectedVersion` and archives the existing record to `previous` before deleting `active`; stale tabs fail closed.
- Closing/switching with **Keep copy & switch** is ephemeral UI state (`isSwitchGateOpen`): opening, canceling, or resuming it does **not** mutate IndexedDB, `revision`, or save status. Older v1.2.0 `closedForSwitch: true` records are still honored on boot without writing on Resume.
- `openDatabase` attaches `db.onversionchange` to close cleanly during upgrades and enforces a timeout guard so blocked upgrades surface recoverable UI instead of hanging.
- Failed migration completion marker writes degrade cleanly with a warning instead of throwing or deleting originals.

## Hardened Direct-File Saving

When linked to a disk file via the File System Access API:
- **Durable-first edit pipeline:** Every edit is persisted and readback-verified in IndexedDB before scheduling a disk write. `DiskSaveCoordinator` strictly serializes writes across sessions and tags completions with `sessionToken`; `onSaved` ignores superseded sessions/datasets/revisions and updates only matching metadata via `updateWorkingCopyMetaAtomic`.
- **Safe reload guard:** `canSafeReload()` blocks auto-reload while any IDB write is pending or while the durable `datasetId`/`revision` lags behind live in-memory state.
- **Permission checks:** Checks `readwrite` permission before every write; reports **Unsaved changes** truthfully when denied or prompted.
- **Exclusive staged write:** Calls `createWritable({ keepExistingData: false })` and aborts on any error or mismatch.
- **Fail-closed pre-write baseline check:** Checks `Blob.size` before reading, decodes UTF-8 strictly (`TextDecoder('utf-8', { fatal: true })`), and compares exact raw text against `expectedSnapshot.rawText`. Any reread error aborts the save.
- **Mid-write (pre-close) verification:** Re-verifies exact raw baseline immediately before `writable.close()`; aborts the staged stream on mismatch or read failure.
- **Post-write byte verification:** Immediately rereads the saved file after `close()` (strict UTF-8) and asserts exact equality with the serialized JSON before reporting **Saved to disk**.
- **Safe Create New File:** Uses `requireEmptyBaseline: true` (never `forceOverwrite: true`) to verify an empty target at both `pre-write` and `pre-close`, plus post-write readback verification.
- **Serialized latest-wins queue:** `DiskSaveCoordinator` guarantees max concurrency of 1.

## Schema Validation & Strict JSON Parsing

- Enforces a **10 MiB** UTF-8 size limit (`src/lib/storage/jsonSafety.ts`), checking `Blob.size` **before** reading bytes into memory.
- Decodes UTF-8 strictly with `TextDecoder('utf-8', { fatal: true })` to reject malformed byte sequences.
- Rejects duplicate JSON object keys and dangerous prototype-pollution keys (`__proto__`, `constructor`, `prototype`, including unicode-escaped variants) at any nesting depth.
- Rejects duplicate `game.id` values and invalid canonical v1 field values (`backlogStatus`, `myRating`, `playPriority`, negative/non-finite `boughtPrice`, unknown `settings.currency`, malformed `category`/`vocabularies`, >50,000 games).
- Explicitly supported legacy migrations (e.g., `S — Must Play`..`D — Optional`, unversioned/v0 docs, em-dash variants) are preserved verbatim in `recovery` **before** migrating. (AI Sync accepts only `P1`–`P5`.)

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
