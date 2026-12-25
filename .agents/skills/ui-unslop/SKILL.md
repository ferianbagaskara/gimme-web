---
name: ui-unslop
description: Enforces Gimerra's Soft Modern Consumer (Anti-Slop) visual language across all React components and Tailwind v4 CSS. Use whenever creating, styling, or reviewing UI components, pages, modals, or responsive layouts.
---

# UI Unslop — Gimerra Visual Guardrails

## Automated Pre-Check
Always run the scanner before finishing UI work:
```bash
node .agents/skills/ui-unslop/scripts/check-slop.mjs
```

## Non-Negotiable Rules
1. **90 / 8 / 2 Ratio:** 90% neutral canvas/surfaces (`bg-canvas`, `bg-surface`), 8% semantic tier pills (`S/A/B/C/D`), 2% Coral-Tangerine (`bg-coral text-ink-fixed`) strictly for the single primary CTA per view.
2. **Zero Slop Classes:** Never use `backdrop-blur*`, `shadow-md`, `shadow-lg`, `shadow-xl`, `bg-gradient-*`, or neon `ring-*/glow` effects.
3. **High-Contrast Ink:** Bright fills (`#FF8A4C`, `#FDE047`, `#34D399`, `#38BDF8`, `#D6C2AE`, `#FDA4AF`) MUST ALWAYS use `#111111` ink (`text-[#111111]`) in both Light Mode and Dark Mode. Never `text-white` on bright pills.
4. **Hairline Separation:** Use `border border-hairline` (`1px`) and `rounded-3xl` (desktop cards) / `rounded-2xl` (mobile & inner modal cards) / `rounded-full` (pills, nav dock, buttons).
5. **Typography & Tabular Numbers:** Always apply `tabular-nums-clean` to prices, totals, percentages, and counts. No cover art images, no raw emojis as UI icons (use `lucide-react` only).
6. **FINANS Header Purity:** Keep the floating top bar strictly to: Left Brand Lockup, Center 3-Tab Pill Dock, Right 4 Controls (`• Saved ▾`, Eye toggle, Settings gear, `+ Add Game`). Never add extra top-level buttons.
