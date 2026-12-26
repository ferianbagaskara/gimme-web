---
name: gimerra-llm-sync
description: Protects the Bring-Your-Own-LLM JSON prompt builder, versioned export contract, validation engine, and safe blank-only diff merge workflow in Gimerra. Use whenever editing src/lib/aiSync/ or AiSyncModal.tsx.
---

# Gimerra BYO-LLM Sync Contract

## Automated Validator
```bash
node .agents/skills/gimerra-llm-sync/scripts/validate-gimerra-json.mjs example-gimerra-data.json
```

## Non-Negotiable Safety Rules
1. **Minimized Versioned Export Identity:** Step 1 generates an `aiSync` envelope (`contractVersion: 1`, `datasetId`, `baseRevision`, `exportId`, `sessionId`) and omits `boughtPrice`, `gameStore`, `addedAt`, `updatedAt`, `settings`, and `vocabularies.stores`. Step 2 unconditionally requires `aiSync`, rejects missing/mismatched `datasetId`, stale `baseRevision`, mismatched `exportId`/`sessionId`, duplicate/dangerous JSON keys (`__proto__`, `constructor`, `prototype`), duplicate game IDs, malformed UTF-8, and payloads over 10 MiB.
2. **Blank-Only Fills & Apply-Time Revalidation:** Only populate `playPriority` (when `""`, allowed: `"P1 — Must Play"`, `"P2 — High"`, `"P3 — Medium"`, `"P4 — Low"`, `"P5 — Optional"`), `gameplayExperience` (when `""`), and `category` (when `[]`). Revalidate session identity, revision, explicit novel tag approval, and every still-blank eligible field against live state at application time; never overwrite existing non-empty values.
3. **Read-Only Protection:** Automatically reject and surface warnings for any LLM attempt to modify `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, `addedAt`, or `updatedAt`, or to remove/invent game records.
4. **Skip Software:** Never enrich entries with `backlogStatus === "N/A — Software"`.
5. **Vocabulary Discipline:** Inject live `vocabularies.experiences` and `vocabularies.categories` into the prompt. Any new tag proposed by the LLM is surfaced in Step 2 with opt-in approval checkboxes before adding to `vocabularies`.
6. **Fence Stripping:** Step 2 paste input MUST tolerate raw JSON or markdown-fenced (` ```json ... ``` `) LLM output.
