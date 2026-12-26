---
name: gimerra-llm-sync
description: Protects the Bring-Your-Own-LLM JSON prompt builder, validation engine, and safe blank-only diff merge workflow in Gimerra. Use whenever editing src/lib/aiSync/ or AiSyncModal.tsx.
---

# Gimerra BYO-LLM Sync Contract

## Automated Validator
```bash
node .agents/skills/gimerra-llm-sync/scripts/validate-gimerra-json.mjs example-gimerra-data.json
```

## Non-Negotiable Safety Rules
1. **Blank-Only Fills:** Only populate `playPriority` (when `""`, allowed: `"P1 — Must Play"`, `"P2 — High"`, `"P3 — Medium"`, `"P4 — Low"`, `"P5 — Optional"`), `gameplayExperience` (when `""`), and `category` (when `[]`). Never overwrite existing non-empty values during AI Sync.
2. **Read-Only Protection:** Automatically reject and surface warnings for any LLM attempt to modify `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, or `gameStore`, or to remove/invent game records.
3. **Skip Software:** Never enrich entries with `backlogStatus === "N/A — Software"`.
4. **Vocabulary Discipline:** Inject live `vocabularies.experiences` and `vocabularies.categories` into the prompt. Any new tag proposed by the LLM is surfaced in Step 2 with opt-in approval checkboxes before adding to `vocabularies`.
5. **Fence Stripping:** Step 2 paste input MUST tolerate raw JSON or markdown-fenced (` ```json ... ``` `) LLM output.
