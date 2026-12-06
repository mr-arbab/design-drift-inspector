---
name: design-drift
description: Detect and fix design-system drift (hardcoded colors, off-scale spacing, font sizes, radii, undefined CSS tokens) in CSS, JSX/TSX and Tailwind arbitrary values using the Design Drift Inspector. Use after editing UI code or when asked to check design-token compliance.
---

# Design Drift

Deterministic checker that compares source values against the project's declared design tokens. Requires Node.js 20+.

[Repository](https://github.com/mr-arbab/design-drift-inspector) · [Online inspector](https://mr-arbab.github.io/design-drift-inspector/docs/) · [PhynixClub Explore Resource](https://joinphynixclub.com/explore/p/024d7949-dd61-41fa-9dc9-545f1d536026)

## Steps

1. **Locate tokens.** Find the project's token file (e.g. `tokens.json`, `design-tokens.json`, a theme file). The inspector needs this schema: `{"colors":{},"fontSizes":{},"fontWeights":{},"spacing":{},"radii":{}}` with optional `"variables": ["--extra"]`. If none exists, ask the user; never invent tokens. Convert a theme file into this schema only when values map exactly.
2. **Run on relevant files only** (changed UI files or the component folder):
   `node /path/to/design-drift-inspector/bin/design-drift.mjs scan <path> --tokens <tokens.json> --format json`
   using a clone of the repository. Scans are read-only.
3. **Interpret findings.** Each has `ruleId`, `severity`, `file`, `line`, `detected`, `expected`, `suggestion`.
   - `DD001` (warning): hardcoded value equals a token → replace with `suggestion` (e.g. `var(--color-primary)`).
   - `DD002` error off-system color; `DD004`–`DD007` off-scale font size/weight, spacing, radius → pick the intended allowed value from `expected`; if the intent is unclear, ask the user.
   - `DD003` error: undefined `var(--x)` → fix the typo or declare the variable; never guess.
   - `DD008` info: unsupported syntax (calc, hsl, CSS-in-JS, SCSS vars). Review manually; it is not a pass.
4. **Apply minimal corrections.** Change only the flagged values. Use a `suggestion` only when present; when `suggestion` is null, choose from `expected` or ask. Preserve layout, behavior, and unrelated code.
5. **Never weaken the design system.** Do not add, edit, or delete tokens, or add ignores, just to silence findings. Add a token only if the user explicitly requests it.
6. **Verify.** Re-run the inspector on the modified files only, then the project's own tests/build if they exist. Report remaining findings and why.

## Limits

Only literal values are checked: CSS declarations, literal JSX/TSX style objects, and static Tailwind arbitrary values like `p-[13px]`. Dynamic values and non-literal styles are not analyzed; a clean report does not prove full compliance.

Exit codes: `0` ok · `1` threshold exceeded (`--fail-on error|warning`, `--strict`) · `2` invalid input.
