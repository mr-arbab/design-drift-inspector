# Design Drift Inspector

**Stop AI agents from breaking your design system.**

A zero-dependency, deterministic inspector that compares the design values in your source code against an explicit design-token file. It runs as a CLI (Node.js 20+) and as a static browser page that shares the same engine. Built by [PhynixClub](https://joinphynixclub.com). MIT licensed. Version 0.1.0.

[Online inspector](https://mr-arbab.github.io/design-drift-inspector/docs/) · [Agent Skill](https://github.com/mr-arbab/design-drift-inspector/blob/main/skills/design-drift/SKILL.md) · [PhynixClub Explore Resource](https://joinphynixclub.com/explore/p/024d7949-dd61-41fa-9dc9-545f1d536026)

## The problem

AI coding agents and tired humans paste `#ff5604` next to your `#FD5603` brand color, use `13px` padding on a 4/8/12/16 scale, or reference `var(--color-primry)`. Nothing fails; the UI just drifts. This tool finds those values and tells you which token was probably meant, without guessing.

## Quick start

```bash
git clone https://github.com/mr-arbab/design-drift-inspector.git && cd design-drift-inspector
node bin/design-drift.mjs scan ./examples --tokens ./examples/tokens.json
```

No install step: there are no dependencies. (After npm publication: `npx design-drift-inspector scan …`.)

### Tokens (compact JSON)

```json
{
  "colors":      { "primary": "#FD5603", "surface": "#FFFFFF" },
  "fontSizes":   { "sm": "14px", "md": "16px" },
  "fontWeights": { "regular": 400, "bold": 700 },
  "spacing":     { "1": "4px", "2": "8px" },
  "radii":       { "sm": "4px", "md": "8px" },
  "variables":   ["--shadow-card"]
}
```

Every group is optional (at least one required). Token `colors.primary` is expected as CSS variable `--color-primary`; the prefixes are `color`, `font-size`, `font-weight`, `space`, `radius`. Use `variables` to allow other custom properties. Custom properties declared in scanned files also count as defined.

## Example (synthetic)

Input `examples/src/Card.css`:

```css
.card { color: #1a1a2e; border: 1px solid #ff5604; padding: 13px 16px; border-radius: 6px; }
```

Output (abridged):

```
Card.css:6:3  WARNING  DD001 hardcoded-matches-token
  found:    color: #1a1a2e
  expected: colors.text (#1A1A2E)
  fix:      var(--color-text)
Card.css:7:3  ERROR  DD002 off-system-color
  found:    border: #ff5604
  expected: one of: accent=#9CDAF9, danger=#D00000, primary=#FD5603, surface=#FFFFFF, text=#1A1A2E
Card.css:8:3  WARNING  DD006 off-scale-spacing
  found:    padding: 13px
```

| Rule | Severity | Meaning |
|---|---|---|
| DD001 | warning | Hardcoded value equals an existing token (suggestion given only if exactly one token matches) |
| DD002 | error | Color not in tokens |
| DD003 | error | `var(--x)` not defined by tokens or any scanned file |
| DD004 / DD005 | warning | Font size / weight not in tokens |
| DD006 | warning | Margin, padding or gap not in the spacing scale (0 is always allowed) |
| DD007 | warning | Border radius not in tokens |
| DD008 | info | Unsupported syntax, reported rather than silently ignored |

Each finding has `ruleId`, `severity`, `file`, `line`, `column`, `property`, `detected`, `expected`, `suggestion` (or `null`) and `message`. Mappings are never invented: off-system values get the allowed list, not a nearest guess.

## CLI

```
design-drift scan <path> --tokens <tokens.json> [--format text|json] [--fail-on error|warning|info] [--strict]
```

Exit codes: `0` scan completed · `1` CI threshold exceeded (`--fail-on`, `--strict` = `--fail-on warning`) · `2` invalid input or error. Output is deterministic (sorted, no timestamps). The scanner only reads files; it never modifies them. It skips `node_modules`, `dist`, `build`, `coverage`, `vendor`, `out`, hidden entries, `*.min.*`, `*.map`, files with an `@generated`/`DO NOT EDIT` header, binary files, files over 2 MB and symlinks. Scanned types: `.css .html .js .jsx .mjs .cjs .ts .tsx`.

CI example: `node bin/design-drift.mjs scan src --tokens tokens.json --fail-on error`.

## Browser inspector

Open `docs/index.html` through any static server (ES modules need `http://`, not `file://`), e.g. `python3 -m http.server` in the repo root, then visit `/docs/`. Paste tokens and source, press **Inspect** (or **Load demo**), then copy or download the JSON report. It imports `../src/engine.mjs`, so serve the repository root (for GitHub Pages: branch `main`, folder `/ (root)`, page at `/docs/`).

**Privacy, as implemented:** processing is local; the page contains no network calls and a CSP with `connect-src 'none'`; there is no `eval`, storage, cookies or telemetry; user text is rendered only via `textContent`.

## Agent Skill

`skills/design-drift/SKILL.md` teaches Codex / Claude Code to find the tokens, run the inspector, apply minimal fixes, never edit the design system to silence findings, and re-verify modified files only. Copy the folder into your agent's skills directory.

## Scope and limitations

Supported: static CSS declarations (`.css`, `<style>`/inline styles in `.html`), literal JSX/TSX/JS style objects (`padding: 13`, `color: '#fff'`), and static Tailwind arbitrary values (`bg-[#fff]`, `p-[13px]`, `text-[15px]`, `rounded-[6px]`, `font-[600]`).

Not supported (not claimed): a full CSS or JavaScript parser. Not analyzed: values built from variables, ternaries or functions; `em`, `%`, `vw` and keyword sizes; named colors; `hsl()` (reported as DD008); `calc()/clamp()/env()`, SCSS/Less variables, CSS-in-JS template literals (reported as DD008); Tailwind theme classes like `p-3`; Vue/Svelte files. Colors in `rgb()`/hex are compared after normalization; reported column is the start of the declaration. A clean report means "no drift in supported syntax", not full compliance.

## Development

`npm test` (Node's built-in runner, no dependencies). Files: `src/engine.mjs` (shared engine), `bin/` (CLI), `docs/` (static UI), `examples/`, `tests/`, `skills/`.

Made by [PhynixClub](https://joinphynixclub.com).
