---
name: ui-unslop
description: Enforces Gimerra's Soft Modern Consumer (Anti-Slop) visual language and Erra family standard across all React components and Tailwind v4 CSS. Use whenever creating, styling, or reviewing UI components, pages, modals, or responsive layouts.
---

# UI Unslop — Gimerra Visual Guardrails

## Automated Pre-Check
Always run the scanner before finishing UI work:
```bash
node .agents/skills/ui-unslop/scripts/check-slop.mjs
```

## Non-Negotiable Rules
1. **90 / 8 / 2 Ratio:** 90% neutral canvas/surfaces (`bg-canvas`, `bg-surface`), 8% semantic tier pills (`S/A/B/C/D`), 2% Coral-Tangerine (`bg-coral text-ink-fixed`) strictly for the single primary CTA per view.
2. **Zero Slop & Zero Inline Styles:** Never use `backdrop-blur*`, `shadow-md`, `shadow-lg`, `shadow-xl`, `bg-gradient-*`, neon glow effects, or inline `style` attributes (production CSP enforces `style-src 'self'`).
3. **High-Contrast Ink:** Bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) MUST ALWAYS use `#111111` ink (`text-ink-fixed`) in both Light Mode and Dark Mode. Never `text-white` on bright pills.
4. **Erra Shared Geometry & Typography:** `max-w-[1200px]` container (`24px/16px` gutters), `82px/76px` header, centered `50px` desktop pill dock (`40px` tabs), `20px/600` page titles, `16px/600` section titles, `14px` body, `12px` metadata, `30px/24px` KPI figures (`tabular-nums-clean`), desktop KPIs at `y=128px` (`min-h-[156px]`), `24px/16px` card radii, `20px/16px` padding, `16px` gaps, `560px` standard dialogs.
5. **Accessibility & Cursor:** Pointer cursor on enabled interactive controls, `aria-current="page"` on active nav tabs, `aria-pressed` on toggle buttons, native table semantics (`<caption>`, `<th scope="row"><button>`), and `AccessibleDialog` (focus trap, restoration, `Escape`).
6. **Header Purity:** Left Brand Lockup, Center 3-Tab Pill Dock, Right 4 Controls (File status pill, Eye toggle, Settings gear, `+ Add Game`). No cover art images, no raw emojis as UI icons.
