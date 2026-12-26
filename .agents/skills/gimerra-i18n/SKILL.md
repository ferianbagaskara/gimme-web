---
name: gimerra-i18n
description: Manages English and Bahasa Indonesia UI localization in Gimerra while keeping stored JSON enum values canonical. Use when adding labels, buttons, tooltips, or Settings language options.
---

# Gimerra Localization (English | Indonesia)

- UI supports `en` (default) and `id` switched inside the Settings popover (`Language: English | Indonesia`).
- **Canonical Storage Rule:** Always store canonical English enum values in `gimerra-data.json` (`Not Started`, `P1 — Must Play`, `N/A — Software`, etc.) so the BYO-LLM prompt and JSON schema remain 100% consistent regardless of UI language.
- **Compact Labels:** Keep Indonesian pill and tab labels concise so the floating pill dock (`Ringkasan`, `Pustaka`, `Wawasan`) and table headers never wrap or overflow on 1280px desktop or 375px mobile screens.
