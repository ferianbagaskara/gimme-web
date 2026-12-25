# Gimme — Game of Me

A local-first, JSON-backed cross-platform game library tracker with a Bring-Your-Own-LLM (BYO-LLM) enrichment loop.

## Key Features
- **Zero Backend / Local-First:** Uses a portable `gimme-data.json` file on your device via the File System Access API (with automatic download/upload fallback).
- **BYO-LLM AI Sync:** Enter minimal game details (`Name`, `Backlog Status`, `My Rating`, `Bought Price`, `Game Store`), copy the strict schema prompt + JSON, paste into any LLM, and safely merge blank `Play Priority`, `Gameplay Experience`, and `Category` fields back with a diff preview that blocks read-only edits.
- **Soft Modern Consumer UI:** 90/8/2 visual ratio, `Plus Jakarta Sans` with tabular numerals, Light & Dark Mode, `English | Indonesia` UI, `IDR (Rp)` default display-only currency switcher, and Eye price privacy toggle.

## Quick Start
```bash
npm install
npm run dev
```

## Verification Scripts
```bash
npm run typecheck
npx tsc -p tsconfig.app.json --noEmit
npx tsc -p tsconfig.node.json --noEmit
npm test
npm run check:slop
npm run check:json
npm run build
```

## Reliability, Local Storage & Recovery
- **Gimme-Scoped Storage (`gimme:*`):** All browser storage keys (`gimme:draftData`, `gimme:draftFileName`, `gimme:draftMeta`, `gimme:recoveryBackup`, `gimme:theme`, `gimme:language`, `gimme:hidePrices`, and session flag `gimme:assetReloadAttempted`) are strictly prefixed with `gimme:`. Cleanup and recovery never call `localStorage.clear()` and never touch sibling apps on the same origin (such as FINANS).
- **Startup Guard & Error Boundary:** `public/boot-guard.js` (CSP-safe external script, no inline `<script>` in `index.html`) hydrates validated theme safely before React mounts, catches pre-mount boot/asset errors, retries deployment asset failures **at most once** (and only when pending changes are recoverable), and exposes a plain-DOM fallback with draft export and Gimme-only reset. Inside React, `src/components/ErrorBoundary.tsx` provides an accessible recovery screen with error details and draft download.
- **Schema Validation & Safe Migration:** Stored and opened JSON files are validated and migrated safely for older unversioned / `schemaVersion: 0` / string `"1"` / ASCII-hyphen enum formats without mutating `boughtPrice`. Corrupted JSON, invalid schemas, and unsupported newer versions (e.g., `schemaVersion: 2`) are preserved intact in `gimme:recoveryBackup` with actionable Download / Copy / Discard controls.
- **Accurate Save States & Disk Safety:** The header pill distinguishes 5 states:
  - **Saved to disk** (`bg-tier-a`) — written and verified against the linked disk handle.
  - **Local draft** (`bg-tier-b`) — saved in browser `localStorage` only (no linked disk file).
  - **Saving...** (`bg-tier-s`) — serialized disk write in progress.
  - **Unsaved** (`bg-tier-d`) — disk write failed, permission lost, storage blocked, or interrupted save recovered.
  - **Conflict** (`bg-coral`) — external file modification detected before write; offers Download, Overwrite, or Reload from disk.
- **Known Limitations:** Browsers cannot serialize `FileSystemFileHandle` objects in `localStorage` across full page reloads, so a reloaded tab resumes as `Local draft` (or `Unsaved` if an interrupted disk write was detected) until the disk file is re-opened. No Service Worker / PWA is used.
