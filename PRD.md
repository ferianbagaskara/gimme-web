# PRD.md — Gimerra

## 1. Product Summary
**Gimerra** is a local-first, zero-backend web application for tracking a personal video game library across any platform (Steam, EGS, PS Store, Nintendo Store, GOG, Xbox Store, etc.). All user data lives in a single portable `gimerra-data.json` file with an app-scoped IndexedDB working copy (`gimerra-working-copy`) for durable local drafts, atomic updates, and safe recovery.

Its signature workflow is the **Bring-Your-Own-LLM (BYO-LLM) Sync Loop**: users log minimal details manually (`Name`, `Backlog Status`, `My Rating`, `Bought Price`, `Game Store`), then export or copy a strict versioned schema prompt + JSON to any LLM. The LLM studies the user's rated games and fills **only blank** `Play Priority`, `Gameplay Experience`, and `Category` fields. When re-imported, Gimerra validates the export identity (`contractVersion`, `datasetId`, `baseRevision`, `exportId`), rejects duplicate keys/IDs or stale revisions, blocks read-only field mutations, and revalidates every still-blank field before applying approved changes.

## 2. Data Model (`gimerra-data.json`)
- **Top-Level Envelope:**
  - `schemaVersion`: `1`
  - `datasetId`: stable unique library identifier (backfilled cleanly on older v1 files)
  - `revision`: monotonically increasing non-negative integer incremented on edits (backfilled to `0` on older v1 files)
  - `exportedAt`: ISO timestamp
  - `settings`: `{ currency: "IDR" | "USD" | "JPY" | "EUR" | "GBP" }`
  - `vocabularies`: `{ stores, experiences, categories }`
  - `games`: `GameEntry[]` (unique `id` required)
- **Default Currency:** `IDR` (`Rp`), display-only symbol/formatting switcher. Switching currency never modifies stored numeric values.
- **Canonical Stored Enums:** Stored in English regardless of active UI language (`English` or `Indonesia`).

### Game Parameters
1. **`name`** (`string`, required): Title of the game.
2. **`backlogStatus`** (`enum`, default `"Not Started"`):
   `Not Started` | `Playing` | `On Hold` | `Completed` | `Abandoned` | `Replay Later` | `N/A — Software`
3. **`myRating`** (`enum`, default `"N/A — Not Started"`):
   `S — Best` | `A — Great` | `B — Good` | `C — Bad` | `D — Trash` | `N/A — Software` | `N/A — Not Started`
4. **`boughtPrice`** (`number`, 2 decimals, default `0`): Numeric purchase price.
5. **`playPriority`** (`enum | ""`, default `""`):
   `P1 — Must Play` | `P2 — High` | `P3 — Medium` | `P4 — Low` | `P5 — Optional` | `N/A — Software` | `""` (blank / unassigned)
6. **`gameplayExperience`** (`string`, single value, default `""`): Editable vocabulary (11 defaults: `Epic Adventure`, `Narrative & Cinematic`, `Action & Power Fantasy`, `Horror & Suspense`, `Challenging & Skill-Based`, `Sandbox & Open-Ended`, `Relaxing & Cozy`, `Building & Management`, `Tactical & Strategic`, `Arcade & Quick Sessions`, `Competitive & Social`).
7. **`category`** (`string[]`, multi-tag, default `[]`): Editable vocabulary (23 defaults: `Action`, `Hack & Slash`, `Fighting`, `Stealth`, `FPS`, `Third-Person Shooter`, `RPG`, `JRPG`, `Adventure`, `Open World`, `Narrative`, `Platformer`, `Metroidvania`, `Roguelike`, `Horror`, `Survival`, `Puzzle`, `Point & Click`, `Strategy`, `Sim`, `Sandbox`, `Racing`, `Co-op`).
8. **`gameStore`** (`string`, single value, default `"N/A"`): Editable vocabulary (e.g., `N/A`, `Steam`, `EGS`, `PS Store`, `Nintendo Store`, `GOG`, `Xbox Store`).

### Smart Field Invariants
- Selecting `backlogStatus: "N/A — Software"` automatically sets `myRating` and `playPriority` to `"N/A — Software"`, clears `gameplayExperience` (`""`) and `category` (`[]`), and excludes the item from playable library metrics by default.
- An entry counts as **Needs AI Fill** when `backlogStatus !== "N/A — Software"` and any of `playPriority === ""`, `gameplayExperience === ""`, or `category.length === 0`.

## 3. Navigation, Welcome & Clean URLs
- **Welcome Screen (Centered `560px` Panel):** Standardized real actions:
  1. `Open gimerra-data.json` (Coral CTA)
  2. `Create new file` (refuses non-empty target files)
  3. `Import JSON copy` (non-linking file copy import)
  4. `Load example library`
  - When a retained working copy exists (e.g., after `Close / Switch file`), displays an inline **Saved working copy available** card with **Resume session**, **Download backup JSON**, and **Discard local copy**.
- **Header (`82px` desktop / `76px` mobile):**
  - Left: Pill Controller SVG logo + `Gimerra` wordmark (no subtitle).
  - Center (`>= 1024px`): `50px` pill dock with `40px` tabs (`Overview`, `Library`, `Insights`) using `aria-current="page"`.
  - Right: Adaptive File status pill (`Saved to disk`, `Local draft`, `Saving...`, `Unsaved changes`, `File conflict`), Eye privacy toggle (`aria-pressed`), Settings popover (`Appearance`, `Language`, display-only `Currency`, `Manage Vocabularies`), and Coral `+ Add Game` CTA.
- **Mobile (`< 1024px`):** Centered floating bottom icon-over-label dock with safe-area clearance and zero overflow at `320px`.
- **Clean Base URL & Refresh Resume:** No hash or query routing. On refresh, Gimerra validates and restores the prior working copy and last selected tab (`gimerra:activeTab`) when safe, or shows a recovery/resume gate if user action is needed.

## 4. Core Views
1. **Overview:** 4 KPI cards (`Playable Library`, `Completion Rate`, `Unplayed Backlog`, `Needs AI Fill` with `Sync JSON →` shortcut), `Currently Playing`, `Up Next — Must Play` (`P1 — Must Play` unplayed picks), and compact `Replay Later` strip.
2. **Library:** Search input, filter dropdowns (`Status`, `Priority`, `Rating`, `Experience`, `Category`, `Store`), `Unanalyzed (N)` toggle, `Sort` selector, and semantic table (`<caption>`, `<th scope="row"><button>`, explicit Edit button) / mobile `<article>` cards.
3. **Insights:** `Exclude N/A — Software` toggle (default ON), 3 Spend KPIs (`Total Spent`, `Average Price`, `Free Games`), SVG `Backlog Health` segmented bar, native `<meter>` `Spend Breakdown` (by status and by store), and `Taste Profile` (`S & A Rated` top experiences and categories).

## 5. Hardened 2-Step AI Sync Modal
Reachable from File menu → `AI Sync (Prompt & Merge)`, Overview's `Needs AI Fill → Sync JSON →`, and Library's `Unanalyzed` bar.
- **Step 1 — Export & Prompt:** Generates a versioned `aiSync` session (`contractVersion: 1`, `datasetId`, `baseRevision`, `exportId`), injects live `vocabularies`, and offers `Copy Prompt Only`, `Download JSON` (sync-tagged), and primary CTA `Copy Prompt + JSON`.
- **Step 2 — Import & Review:** Bounded (10 MiB) strict JSON parser rejecting duplicate keys, duplicate game IDs, missing/mismatched `datasetId`, stale `baseRevision`, and mismatched `exportId`. Displays `N Enriched`, `N Blocked` (read-only mutations/deletions/invented entries), `N New Tags` (opt-in approval checkboxes), and primary CTA `Apply N Approved Fills`. Every still-blank eligible field is revalidated against live state before applying.
