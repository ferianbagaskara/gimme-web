# PRD.md — Gimerra

## 1. Product Summary
**Gimerra** is a local-first, zero-backend web application for tracking a personal video game library across any platform (Steam, EGS, PS Store, Nintendo Store, GOG, Xbox Store, etc.). Modeled on the FINANS local JSON architecture, all user data lives in a single portable `gimerra-data.json` file.

Its signature workflow is the **Bring-Your-Own-LLM (BYO-LLM) Sync Loop**: users log minimal details manually (`Name`, `Backlog Status`, `My Rating`, `Bought Price`, `Game Store`), then export or copy a strict schema prompt + JSON to any LLM. The LLM studies the user's rated games and fills **only blank** `Play Priority`, `Gameplay Experience`, and `Category` fields. When re-imported, Gimerra validates the JSON and displays a diff preview that automatically rejects any mutation to read-only fields.

## 2. Data Model (`gimerra-data.json`)
- **Default Currency:** `IDR` (`Rp`), display-only symbol/formatting switcher (supports `IDR`, `USD`, `JPY`, `EUR`, `GBP`). Switching currency never modifies stored numeric values.
- **Canonical Stored Enums:** Stored in English regardless of active UI language (`English` or `Indonesia`).

### Game Parameters
1. **`name`** (`string`, required): Title of the game.
2. **`backlogStatus`** (`enum`, default `"Not Started"`):
   `Not Started` | `Playing` | `On Hold` | `Completed` | `Abandoned` | `Replay Later` | `N/A — Software`
3. **`myRating`** (`enum`, default `"N/A — Not Started"`):
   `S — Best` | `A — Great` | `B — Good` | `C — Bad` | `D — Trash` | `N/A — Software` | `N/A — Not Started`
4. **`boughtPrice`** (`number`, 2 decimals, default `0`): Numeric purchase price.
5. **`playPriority`** (`enum | ""`, default `""`):
   `S — Must Play` | `A — Highly Interested` | `B — Worth Playing` | `C — Low Priority` | `D — Optional` | `N/A — Software` | `""` (blank / unassigned)
6. **`gameplayExperience`** (`string`, single value, default `""`): Editable vocabulary (11 defaults: `Epic Adventure`, `Narrative & Cinematic`, `Action & Power Fantasy`, `Horror & Suspense`, `Challenging & Skill-Based`, `Sandbox & Open-Ended`, `Relaxing & Cozy`, `Building & Management`, `Tactical & Strategic`, `Arcade & Quick Sessions`, `Competitive & Social`).
7. **`category`** (`string[]`, multi-tag, default `[]`): Editable vocabulary (23 defaults: `Action`, `Hack & Slash`, `Fighting`, `Stealth`, `FPS`, `Third-Person Shooter`, `RPG`, `JRPG`, `Adventure`, `Open World`, `Narrative`, `Platformer`, `Metroidvania`, `Roguelike`, `Horror`, `Survival`, `Puzzle`, `Point & Click`, `Strategy`, `Sim`, `Sandbox`, `Racing`, `Co-op`).
8. **`gameStore`** (`string`, single value, default `"N/A"`): Editable vocabulary (e.g., `N/A`, `Steam`, `EGS`, `PS Store`, `Nintendo Store`, `GOG`, `Xbox Store`).

### Smart Field Invariants
- Selecting `backlogStatus: "N/A — Software"` automatically sets `myRating` and `playPriority` to `"N/A — Software"`, clears `gameplayExperience` (`""`) and `category` (`[]`), and excludes the item from playable library metrics by default.
- An entry counts as **Needs AI Fill** when `backlogStatus !== "N/A — Software"` and any of `playPriority === ""`, `gameplayExperience === ""`, or `category.length === 0`.

## 3. Navigation & Header (FINANS Parity)
Floating pill header on seamless canvas (no full-width bar border):
- **Left:** Pill Controller SVG logo + `Gimerra` wordmark (no subtitle).
- **Center:** Floating pill dock with 3 tabs: `Overview`, `Library`, `Insights`.
- **Right (4 controls):**
  1. `• Saved ▾` file status pill → opens dropdown (`gimerra-data.json`, auto-save status, `Download backup JSON`, `AI Sync (Prompt & Merge)`, `Close / Switch file`).
  2. Circular **Eye** button → toggles price privacy masking across all KPIs, rows, and charts.
  3. Circular **Settings** gear button → opens Settings popover (`Appearance: Light | Dark`, `Language: English | Indonesia`, `Currency: IDR (Rp)` dropdown with note *"Changes display symbol only — numbers stay as-is"*, plus link to manage editable vocabularies).
  4. Coral-Tangerine (`#FF8A4C`, `#111111` ink) **`+ Add Game`** primary CTA pill.
- **Mobile (`< 768px`):** Compact top bar + fixed bottom pill tab bar (`Overview`, `Library`, `Insights`).

## 4. Core Views
1. **Overview:** 4 KPI cards (`Playable Library`, `Completion Rate`, `Unplayed Backlog`, `Needs AI Fill` with `Sync JSON →` shortcut), `Currently Playing` (capped at 3–4 with quick status update), `Up Next — Must Play` (`Priority S` unplayed picks), and compact `Replay Later` strip.
2. **Library:** Search input, filter dropdowns (`Status`, `Priority`, `Rating`, `Experience`, `Category`, `Store`), `Unanalyzed (N)` toggle, `Sort` selector, and typography-first data table / responsive mobile cards. Clicking any row opens Edit Game modal.
3. **Insights:** `Exclude N/A — Software` toggle (default ON), 3 Spend KPIs (`Total Spent`, `Average Price`, `Free Games`), `Backlog Health` segmented bar, `Spend Breakdown` (by status and by store), and `Taste Profile` (`S & A Rated` top experiences and categories).

## 5. 2-Step AI Sync Modal
Reachable from `• Saved ▾ → AI Sync (Prompt & Merge)`, Overview's `Needs AI Fill → Sync JSON →`, and Library's `Unanalyzed` bar.
- **Step 1 — Export & Prompt:** Shows count of games needing AI fill, strict schema prompt preview injected with live `vocabularies`, `Copy Prompt Only`, `Download JSON`, and primary CTA `Copy Prompt + JSON`.
- **Step 2 — Import & Review:** Paste LLM JSON (auto-strips markdown code fences) or upload `.json` file. Displays:
  - `N Enriched` (blank-to-filled updates)
  - `N Blocked` (auto-rejected read-only edits to `id`, `name`, `backlogStatus`, `myRating`, `boughtPrice`, `gameStore`, or deleted games)
  - `N New Tags` (optional checkboxes to approve adding LLM-suggested tags to `vocabularies`)
  - Primary CTA: `Apply N Approved Fills`.
