# DESIGN.md — Gimerra Visual System

Gimerra shares the **Soft Modern Consumer (Anti-Slop)** studio language with FINANS while establishing its own gaming identity through a Coral-Tangerine primary CTA and high-contrast tier pills.

## 1. Visual Ratio (90 / 8 / 2)
- **90% Neutrals:** Cool off-white canvas (`#F6F7F9`) + pure white surfaces (`#FFFFFF`) in Light Mode; deep obsidian canvas (`#0F1115`) + elevated charcoal (`#171A21`) in Dark Mode, separated strictly by `1px` hairline borders.
- **8% Semantic Accents:** High-contrast solid tier pills for `My Rating` (`S` Lemon-Gold, `A` Emerald, `B` Sky Blue, `C` Soft Taupe, `D` Soft Rose) and quiet hairline queue pills with leading status dots for `Play Priority` (`P1`–`P5`).
- **2% Primary CTA:** Coral-Tangerine (`#FF8A4C`, hover `#F27A3A`) with `#111111` ink reserved strictly for the single primary action per view (`+ Add Game`, `Copy Prompt + JSON`, `Apply Approved Fills`).

## 2. Hard Bans (Anti-Slop Rules)
- NO `backdrop-blur`, glassmorphism, or heavy drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`).
- NO background gradients, neon dark-mode glows, or pastel-flooded card backgrounds.
- NO white text on bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) — ALWAYS use `#111111` ink in both Light and Dark Mode.
- NO emojis as UI icons — use `lucide-react` exclusively (`strokeWidth={1.75}`).
- NO game cover art — Gimerra is 100% typography + semantic badges.

## 3. Tier Badge & Status Mapping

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

## 4. Typography & Geometry
- **Font:** `'Plus Jakarta Sans', system-ui, sans-serif` bundled via `@fontsource/plus-jakarta-sans`.
- **Numbers:** Apply `.tabular-nums-clean` (`font-variant-numeric: tabular-nums lining-nums`) on all prices, counts, and percentages.
- **Radii:** Desktop cards `rounded-3xl` (`24px`), mobile cards/modals inner blocks `rounded-2xl` (`16px`), inputs `rounded-xl` (`12px`), pills/buttons/nav dock `rounded-full`.
- **Brand Mark:** Pill Controller SVG (`#111111` body in Light Mode / `#F3F4F6` body in Dark Mode with cutout D-pad and `#FF8A4C` circular button).
