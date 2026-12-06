# Distribution checklist — Design Drift Inspector 0.1.0

Nothing below has been done yet. Fill in real URLs only after each step succeeds; do not guess them.

## 1. GitHub
- [ ] Create the public repository under the PhynixClub organization; push `main`.
- [ ] Set description ("Stop AI agents from breaking your design system.") and topics: `design-system`, `design-tokens`, `ai-agents`, `linter`, `tailwind`, `claude-code`.
- [ ] Replace `<repository-url>` in README with the real URL.
- [ ] Tag `v0.1.0` and create a release with notes.
- [ ] Re-run `npm test` and the CLI smoke command on a fresh clone.

## 2. GitHub Pages
- [ ] Settings → Pages → Deploy from branch `main`, folder `/ (root)` (the page imports `../src/engine.mjs`).
- [ ] Open `<pages-url>/docs/`: click **Load demo**, confirm findings render, copy and download work, DevTools network tab shows no requests after load.
- [ ] Put the verified page URL in the README and publication.md.

## 3. skills.sh
- [ ] Confirm the current submission process on skills.sh (not researched here).
- [ ] Submit the repository; `skills/design-drift/SKILL.md` has `name` and `description` frontmatter.
- [ ] Verify the listing and a test install in a clean agent environment.

## 4. PhynixClub Explore
- [ ] Review `publication.md` (front matter, links, no unverified claims).
- [ ] Publish through the PhynixClub Explore flow; use the real repo and Pages URLs.
- [ ] Open the live Explore page and confirm text, links and branding render.

## 5. Sitemap and RSS verification
- [ ] Confirm the new Explore URL appears in the PhynixClub sitemap.
- [ ] Confirm the item appears in the RSS feed with correct title, link and date.
- [ ] Fix and re-check if either is missing; record the verified URLs here.

## 6. Optional
- [ ] npm publish (`npm publish --access public`) after confirming the package name is free.
