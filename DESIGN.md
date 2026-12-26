# DESIGN.md — Gimerra Visual System

Gimerra shares the **Soft Modern Consumer (Anti-Slop)** studio language across the Erra app family (`Finerra`, `Filmerra`, `Gimerra`) while establishing its own gaming identity through the Pill Controller mark, Coral-Tangerine primary CTA, and high-contrast tier pills.

## 1. Visual Ratio (90 / 8 / 2)
- **90% Neutrals:** Cool off-white canvas (`#F6F7F9`) + pure white surfaces (`#FFFFFF`) in Light Mode; deep obsidian canvas (`#0F1115`) + elevated charcoal (`#171A21`) in Dark Mode, separated strictly by `1px` hairline borders.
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

## 3. Hard Bans (Anti-Slop Rules)
- NO `backdrop-blur`, glassmorphism, or heavy drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`, `shadow-2xl`).
- NO background gradients, neon dark-mode glows, or pastel-flooded card backgrounds.
- NO white text on bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) — ALWAYS use `#111111` ink in both Light and Dark Mode.
- NO emojis as UI icons — use `lucide-react` exclusively (`strokeWidth={1.75}`).
- NO game cover art — Gimerra is 100% typography + semantic badges.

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
- **Font:** `'Plus Jakarta Sans', system-ui, sans-serif` bundled via `@fontsource/plus-jakarta-sans`.
- **Numbers:** Apply `.tabular-nums-clean` (`font-variant-numeric: tabular-nums lining-nums`) on all prices, counts, and percentages.
- **Type Scale:**
  - Page heading (`h1`): `20px` Bold (`700`), tracking tight.
  - KPI figures: `30px` Bold (`700`), line-height `1.15`, tracking tight.
  - Section headings (`h2`): `16px` SemiBold (`600`).
  - Body text & standard controls: `14px` Regular/Medium (`400`/`500`), line-height `1.5`.
  - Metadata labels, chips & table headers: `12px` Medium (`500`).
- **Radii & Spacing:**
  - Cards: `rounded-3xl` (`24px`) desktop, `rounded-2xl` (`16px`) mobile/inner blocks.
  - Card padding: `20px` (`p-5`). Grid and section gaps: `16px`–`20px` (`gap-4 md:gap-5`, `space-y-4 md:space-y-5`).
  - Inputs & selects: `rounded-xl` (`12px`). Pills, buttons, nav dock: `rounded-full`.
- **Container & Gutters:** `max-w-[1200px]` centered container including `24px` desktop (`md:px-6`) and `16px` mobile (`px-4`) horizontal gutters (`box-sizing: border-box`).
- **Desktop Header (`>= 1024px`):** `82px` airy height using `lg:grid-cols-[1fr_auto_1fr]` so the `50px` pill navigation dock (`p-[4px]`, `1px` border, `40px` inner tab buttons) is truly centered between the wordmark lockup and the 4 right-side controls (`File status ▾`, Eye privacy toggle, Settings gear, `+ Add Game`). Desktop controls are `40px` tall (`lg:h-10`).
- **Tablet & Mobile Shell (`< 1024px`):** Header controls and interactive touch targets stay `>= 44px` (`h-11`). Navigation moves to a centered floating bottom dock (`rounded-full`) with icon positioned directly above the label (`min-h-[48px]`, `11px` compact label), paired with `scroll-padding-bottom: 96px` and `pb-28` main clearance.
- **Compact Dropdowns:** File status menu (`w-64`) and Settings popover (`w-72`) are viewport-clamped (`max-w-[calc(100vw-2rem)]`), positioned `8px` below their triggers, dismiss on outside click or `Escape`, and restore keyboard focus to the trigger button.
- **Library Row Density:** Desktop table rows maintain `>= 52px` height (`h-[52px]`, within `48–56px` density target) with crisp `focus-visible` outlines. Mobile library cards use `min-h-[56px]`.
- **Standard Modals & Welcome:** `WelcomeScreen`, `GameFormModal`, and `VocabularyManagerModal` use a standard `560px` max width (`max-w-[560px]`). `AiSyncModal` stays `max-w-3xl` to accommodate side-by-side diff previews. Modal inputs (`h-11 lg:h-10 rounded-xl border border-hairline bg-elevated px-3 focus:border-coral`) and circular close buttons (`h-11 w-11 lg:h-10 lg:w-10 rounded-full border border-hairline bg-elevated`) are unified across all modals.
- **Keyboard Focus:** Global `:focus-visible` outline (`2px solid var(--color-ink)`, `2px` offset) ensures high-contrast keyboard navigation in both Light and Dark Mode.
- **Brand Mark:** Pill Controller SVG (`#111111` body in Light Mode / `#F3F4F6` body in Dark Mode with cutout D-pad and `#FF8A4C` circular button) beside bold `Gimerra` wordmark only (no subtitle).
