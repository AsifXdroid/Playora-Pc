# Playora PC — premium design pass

Direction, from the product: **cinema after dark**. Warm near-black rooms,
poster art carries the colour, one red accent spent sparingly (brand mark,
progress, the tick beside a section heading, Best source). White stays for
selection and success. Green stays out. No live blur in lists, no new
dependencies, motion respects `prefers-reduced-motion` and low-perf mode.

## What was audited (the slop signs, named)

- No brand colour at all — white-on-black everywhere read as a generic
  Linear/Vercel clone, not Playora.
- Inter as the UI font: the default AI-UI tell.
- `rounded-2xl` and pills on nearly every surface; nothing had weight.
- Uppercase tracked eyebrow labels above every heading and section.
- A green "healthy" dot, against the settled no-green rule.
- `blur-3xl` ambient hero posters: expensive filter, muddy colour.
- Empty states were one grey sentence with no next step.
- Settings copy spoke engineer ("GLArea overlay · d3d11va IPC",
  "playora-core router stats") instead of plain words.
- The toast sat top-right as a pill and could eat clicks.
- Detail back button was a labelled pill; settled design is a bare icon.

## Passes applied (spacing → colour → icons → copy → type → layout → details → motion)

- Tokens first (`--pc-*` in `src/index.css`): warm canvas/surfaces, one
  `--pc-accent`, display serif for hero/detail titles only, system
  grotesque for UI. Consistent components over one-off classes
  (`.pc-section-title`, `.pc-page-title`, `.pc-display`).
- Radius scale tightened: cards/panels `rounded-xl`, buttons `rounded-lg`,
  pills only where a pill is the control (filters, chips).
- Sentence-case labels; the red tick replaces the uppercase eyebrow.
- Progress (continue watching, downloads) and the Best badge carry the red.
- Empty states use one Hairline-style line figure (screen, play triangle,
  seat rows) that leans a few pixels toward the cursor; hit areas never
  move, no words inside the figure, frozen under reduced-motion/low-perf.
- Toast is a top-centre banner, fake glass, `pointer-events: none`.
- Copy says what happens: "Open title" (it opens detail, it does not play),
  "Save" (matches Library), plain Settings descriptions.

## Sources and credit

- **Unslop** by Damir Sokolovsky (github.com/heydamir/unslop, CC BY 4.0) —
  the audit-then-passes workflow above is adapted from it.
- **Hallmark** (github.com/Nutlope/hallmark) — anti-AI-slop principles:
  a material/theme with a point of view, gates for contrast, focus,
  reduced motion, and broken layouts.
- **Hairline** (github.com/lucasmarkes/hairline) — the ten-rule discipline
  behind the empty-state figure.
- **Astryx** (Meta's design system) — discipline borrowed (tokens,
  templates, consistent components); not installed: beta, React 19, and
  its bundle weight fights this app's size and settled minimal-dark look.
- **21st Dev MCP** — not used: generation needs a paid tier and an API
  key. The borrowed idea is only "reuse proven patterns", which the
  shared poster card / section title / empty state already do.

## Redesign (2026-12-28, user-approved list)

Sidebar removed completely — content is full screen, edge to edge. Navigation
is a floating bottom pill (Home · Library · Settings, icons only, white
capsule on the selected one) with a separate search circle on its right;
Ctrl+K still opens search. The pill fades while scrolling down and returns
on scroll-up, mouse to the bottom edge, or keyboard focus; it is hidden
while watching. Saved lives behind the heart floating top-right on Home.
Library is History + Downloads only (red downloads badge on the Library
icon). The old Browse tab is folded into Home: Movies/Series/Anime rows,
then an "All titles" section with the All/Movies/Series/Anime filter chips,
refresh, full grid and load-more. Detail keeps its full-screen backdrop and
bare back arrow, with Download + Favourite floating top-right.
