# DESIGN.md — Gimerra Visual System

Gimerra shares the **Soft Modern Consumer (Anti-Slop)** studio language across the Erra app family while keeping its own gaming identity through the Pill Controller mark, Coral-Tangerine primary CTA, and high-contrast tier pills.

## 1. Visual Ratio (90 / 8 / 2)
- **90% Neutrals:** Cool off-white canvas (`#F6F7F9`) + pure white surfaces (`#FFFFFF`) in Light Mode; deep obsidian canvas (`#0F1115`) + charcoal surfaces (`#171A21`) in Dark Mode, separated strictly by `1px` hairline borders.
- **8% Semantic Accents:** High-contrast solid tier pills for `My Rating` (`S` Lemon-Gold, `A` Emerald, `B` Sky Blue, `C` Soft Taupe, `D` Soft Rose) and quiet hairline queue pills with leading status dots for `Play Priority` (`P1`–`P5`).
- **2% Primary CTA:** Coral-Tangerine (`#FF8A4C`, hover `#F27A3A`) with `#111111` ink reserved strictly for the single primary action per view (`+ Add Game`, `Copy Prompt + JSON`, `Apply Approved Fills`).

## 2. Shared Neutral Light / Dark Palette (`src/styles/index.css`)
| Role | Token | Light | Dark |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg-canvas` / `bg-canvas` | `#F6F7F9` | `#0F1115` |
| Surface | `--bg-surface` / `bg-surface` | `#FFFFFF` | `#171A21` |
| Elevated | `--bg-elevated` / `bg-elevated` | `#FFFFFF` | `#1E222B` |
| Subtle | `--bg-subtle` / `bg-subtle` | `#EEF0F3` | `#222731` |
| Hairline Border | `--border-hairline` / `border-hairline` | `#E6E8EC` | `#2A303C` |
| Primary Ink | `--text-ink` / `text-ink` | `#111111` | `#F3F4F6` |
| Muted Ink | `--text-muted` / `text-muted` | `#6B7280` | `#9CA3AF` |
| Muted Ink on Subtle | `--text-muted-on-subtle` / `text-muted-subtle` | `#626B79` | `#9CA3AF` |
| Active Nav Pill | `--bg-active-pill` / `bg-active-pill` | `#1F2937` | `#F3F4F6` |
| Active Nav Ink | `--text-active-ink` / `text-active-ink` | `#FFFFFF` | `#111111` |
| Coral CTA | `--color-coral` / `bg-coral` | `#FF8A4C` | `#FF8A4C` |
| Coral Hover | `--color-coral-hover` / `bg-coral-hover` | `#F27A3A` | `#F27A3A` |
| Fixed Ink on Bright | `--color-ink-fixed` / `text-ink-fixed` | `#111111` | `#111111` |

`color-scheme: light` (`:root`) and `color-scheme: dark` (`.dark`) ensure native form controls and scrollbars adapt cleanly to the selected theme.

## 3. Hard Bans (Anti-Slop Rules & Production CSP)
- NO `backdrop-blur`, glassmorphism, or heavy drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`, `shadow-2xl`).
- NO background gradients, neon dark-mode glows, or pastel-flooded card backgrounds.
- NO white text on bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) — ALWAYS use `#111111` ink in both Light and Dark Mode.
- NO emojis as UI icons — use `lucide-react` exclusively (`strokeWidth={1.75}`).
- NO game cover art — Gimerra is 100% typography + semantic badges.
- NO inline `<script>` tags or inline `style` attributes in production. Progress bars use native `<meter>` elements styled in `src/styles/index.css`; the Backlog Health bar uses `<svg>` `<rect>` segments; boot fallback UI uses `public/boot-fallback.css`.

## 4. Tier Badge & Status Mapping

### My Rating (Solid Semantic Tier Pills)
| Rating Tier / State | Background | Ink |
| :--- | :--- | :--- |
| `S — Best` | `#FDE047` (Lemon-Gold) | `#111111` |
| `A — Great` | `#34D399` (Emerald) | `#111111` |
| `B — Good` | `#38BDF8` (Sky Blue) | `#111111` |
| `C — Bad` | `#D6C2AE` (Soft Taupe) | `#111111` |
| `D — Trash` | `#FDA4AF` (Soft Rose) | `#111111` |
| `N/A — Software` / `N/A — Not Started` | Neutral tint (`#EEF0F3` / `#222731`) | Muted Ink |

### Play Priority (Quiet Hairline Queue Pills with Leading Dot)
All `P1`–`P5` pills use `rounded-full border border-hairline bg-elevated` with a crisp `tabular-nums-clean` prefix and a small leading status dot:

| Priority Queue / State | Dot / Style | Ink |
| :--- | :--- | :--- |
| `P1 — Must Play` | `#FF8A4C` (Coral-Tangerine dot) | Primary Ink |
| `P2 — High` | `#34D399` (Emerald dot) | Primary Ink |
| `P3 — Medium` | `#38BDF8` (Sky Blue dot) | Primary Ink |
| `P4 — Low` | `#D6C2AE` (Soft Taupe dot) | Primary Ink |
| `P5 — Optional` | Muted Ink dot | Primary Ink |
| `Unassigned` (blank) | Transparent + `1px dashed` hairline | Muted Ink |
| `N/A — Software` | Neutral tint (`#EEF0F3` / `#222731`) | Muted Ink |

## 5. Typography, Geometry & Layout Shell
- **Font:** `'Plus Jakarta Sans', system-ui, sans-serif` (weights 400, 500, 600, 700) bundled via `@fontsource/plus-jakarta-sans`.
- **Numbers:** Apply `.tabular-nums-clean` (`font-variant-numeric: tabular-nums lining-nums`) on all prices, counts, and percentages.
- **Type Scale:**
  - Page title (`h1`): `20px` SemiBold (`600`), `26px` line-height, tracking `-0.025em`.
  - Section headings (`h2`): `16px` SemiBold (`600`).
  - Body text, navigation & standard controls: `14px` Regular/Medium (`400`/`500`), line-height `1.5`.
  - Metadata labels, chips & table headers: `12px` Medium (`500`).
  - KPI figures: `30px` desktop / `24px` mobile, Bold (`700`), line-height `1.15`.
- **Radii & Spacing:**
  - Cards: `rounded-3xl` (`24px`) desktop, `rounded-2xl` (`16px`) mobile/inner blocks.
  - Card padding: `20px` (`md:p-5`) desktop, `16px` (`p-4`) mobile. Grid and section gaps: `16px` (`gap-4`, `space-y-4`).
  - Inputs & selects: `rounded-xl` (`12px`). Pills, buttons, nav dock: `rounded-full`.
- **Container & Gutters:** `max-w-[1200px]` centered container including `24px` desktop (`md:px-6`) and `16px` mobile (`px-4`) horizontal gutters (`box-sizing: border-box`).
- **Desktop Header (`>= 1024px`):** `82px` height using `lg:grid-cols-[1fr_auto_1fr]` so the `50px` pill navigation dock (`p-[4px]`, `1px` border, `40px` inner tab buttons) is truly centered between the wordmark lockup and the 4 right-side controls (`File status ▾`, Eye privacy toggle, Settings gear, `+ Add Game`). Desktop controls are `40px` tall (`lg:h-10`).
- **Desktop KPI Baseline:** `82px` header + `8px` main top padding + `26px` heading row + `12px` gap (`!mt-3`) aligns Overview and Insights KPI cards at `y = 128px`, with `min-height: 156px` (expanding cleanly for real content). On Insights, the `40px` desktop `Exclude N/A — Software` switch uses `-my-[7px]` so the heading row remains `26px` tall without shrinking the control.
- **Tablet & Mobile Shell (`< 1024px`):** `76px` header (`h-[76px]`); controls and touch targets stay `>= 44px` (`h-11`). Navigation moves to a centered fit-based floating bottom dock (`w-fit`, `rounded-full`) with icon positioned directly above the label (`min-h-[48px]`, `11px` compact label), safe-area clearance (`env(safe-area-inset-bottom)`), and zero overflow at `320px`.
- **Compact Dropdowns:** File status menu (`w-64`) and Settings popover (`w-72`) are viewport-clamped (`left-4 right-4` on mobile), dismiss on outside click or `Escape`, and restore keyboard focus to the trigger button.
- **Interactive Cursor & Accessibility:**
  - `@layer base` enforces `cursor: pointer` on enabled buttons, links, selects, summaries, and `[role="button"]`, and `cursor: not-allowed` on disabled controls.
  - Global `:focus-visible` outline (`2px solid var(--color-ink)`, `2px` offset).
  - Active nav tabs use `aria-current="page"`; Settings segments, Eye toggle, and filter toggles use `aria-pressed`; modal tab strips use `role="tablist"` / `role="tab"` / `aria-selected`.
  - Library desktop table uses `<caption>`, native `<tr>` rows (`h-[52px]`), `<th scope="row"><button>`, and an explicit Edit button column. Mobile cards use `<article>` with real `<button>` actions.
  - All dialogs render via `AccessibleDialog` with `role="dialog"`, `aria-modal="true"`, CSS scroll lock (`body:has([data-gimerra-dialog="true"])`), `Tab`/`Shift+Tab` focus trap, `Escape` dismissal, and focus restoration to the trigger.
- **Standard Modals & Welcome:** Centered `560px` (`max-w-[560px]`) panel for `WelcomeScreen` (with Open / Create / Import / Load example + optional Resume block), `GameFormModal`, `VocabularyManagerModal`, and `ErrorBoundary`. `AiSyncModal` stays `max-w-3xl` for diff review legibility.
- **Brand Mark:** Pill Controller SVG (`#111111` body in Light Mode / `#F3F4F6` body in Dark Mode with cutout D-pad and `#FF8A4C` circular button) beside bold `Gimerra` wordmark only (no subtitle).
