---
title: "Design Drift Inspector: stop AI agents from breaking your design system"
organization: PhynixClub
version: 0.1.0
status: published
permalink: https://joinphynixclub.com/explore/p/024d7949-dd61-41fa-9dc9-545f1d536026
---

# Design Drift Inspector: stop AI agents from breaking your design system

AI coding agents are fast, and they are bad at remembering your design system. A button gets `#ff5604` instead of `#FD5603`. A card gets `13px` padding on a 4/8/12/16 scale. A typo turns `var(--color-primary)` into `var(--color-primry)`, which silently renders nothing. Tests pass. The UI drifts.

**Design Drift Inspector** is a small open-source tool that checks source code against an explicit token file and reports exactly what drifted, with no AI inference and no guessing.

## What it does

- Compares hardcoded colors, font sizes and weights, spacing and border radii with your tokens.
- Separates values that **match** a token (replace them with the variable) from values that **violate** the system (decide on purpose).
- Flags undefined `var(--…)` references.
- Reads CSS, literal JSX/TSX styles and static Tailwind arbitrary values such as `p-[13px]`.
- Reports unsupported syntax (`calc()`, `hsl()`, CSS-in-JS) instead of pretending to parse it.
- Runs as a zero-dependency Node.js 20+ CLI, a static browser page that processes everything locally, and an Agent Skill.

## Example

Tokens: primary `#FD5603`, text `#1A1A2E`, spacing 4/8/12/16/24, radii 4/8.

```css
.card { color: #1a1a2e; border: 1px solid #ff5604; padding: 13px 16px; border-radius: 6px; }
```

```
WARNING DD001  color: #1a1a2e   → var(--color-text)
ERROR   DD002  border: #ff5604  → not in tokens (allowed: primary=#FD5603, …)
WARNING DD006  padding: 13px    → not in spacing scale (4, 8, 12, 16, 24)
WARNING DD007  border-radius: 6px → not in radii (4, 8)
```

The first is a safe mechanical fix. The other three need a decision, so the tool lists the allowed values and never invents a mapping.

## Practical workflow

1. Keep a `tokens.json` next to your design system.
2. Run `design-drift scan src --tokens tokens.json --format json` after an agent edits UI code.
3. Apply `suggestion` values; ask a human about the rest.
4. Re-scan only the modified files.
5. In CI, add `--fail-on error` (or `--strict`) to stop new drift from merging. Exit code `1` means the threshold was exceeded.

With the bundled Agent Skill, Codex or Claude Code follows this loop itself, and is told never to edit tokens just to silence a finding.

## Privacy and limits

Scans are read-only. The browser inspector has no network calls and stores nothing. The tool analyzes literal values only; a clean report means no drift in supported syntax, not complete compliance. See the README for the full list.

Built by [PhynixClub](https://joinphynixclub.com). MIT licensed.

[Repository](https://github.com/mr-arbab/design-drift-inspector) · [Online inspector](https://mr-arbab.github.io/design-drift-inspector/docs/) · [Agent Skill](https://github.com/mr-arbab/design-drift-inspector/blob/main/skills/design-drift/SKILL.md)
