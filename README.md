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
npm run check:slop
npm run check:json
npm run build
```
