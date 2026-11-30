# Plan gui.3.0 — Zone Indicator and Reactions Help Drawer

## Scope

The ship panel always shows which rule zone the ship is in and tints itself in that zone's color. Clicking the zone chip opens a right-side drawer listing every zone with its rules drawn as equations of colored circles: `orb + orb = result`.

## File Ownership

- `world.js` — `ZONE_D = 3`, `ruleZoneAt(x, y)` (depletion overrides the geometric zone), pure `relationIn(zone, …)` and `symIn(zone, …)`; `relationFor`/`symFor` delegate to them.
- `hud.js` — `#ui_zone` chip + `#ui_zone_name`, panel class `z0..z3`, dirty-checked `S_ZONE` slot, chip click → `help.toggle()`, zone change → `help.markZone(z)`; `hud.init(…, onRestart, help)`.
- `help.js` (new) — `#ui_help` drawer: zone titles/blurbs (`HELP_ZONES`, single owner of zone names), example table `HELP_RULES`, HTML built once at init, open/close, Escape, current-zone mark.
- `index.html` — `.z0..z3 { --zc }` palette, panel/chip/drawer CSS, `#ui_help` markup, `help.js` before `hud.js`.
- `main.js` — `help.init($, world)` before `hud.init`.

## Zones and colors

| zone | title | color (`--zc`) | rule summary |
|---|---|---|---|
| A | Symbols | steel blue 126,162,222 | own symbol; +⇄−, ↑⇄↓ annihilate; symbol eats unmarked at any size |
| B | Color | purple 182,132,236 | dominant channel is symbol; R⇄B annihilate; G neutral |
| C | Hue wheel | teal 64,200,212 | hue sectors R+, G↑, C−, M↓; complements annihilate; gray inert |
| D | Depletion | amber 240,156,56 | no annihilation, larger absorbs, circles burn into quarks |

## Diagrams

- Each example is `{ zone, a: [r, g, b, sym], b: [r, g, b, sym], cap? }`. Outcome = `world.relationIn`: opposite → both unshared remainders + `✦` (quarks); inert → `orb ↔ orb`; otherwise `firstWins` picks the winner and the result orb is the RGB sum carrying the winner's symbol.
- Orb fill uses render's max-normalized RGB and ink threshold; diameter `5·√m + 6` px; glyph = zone symbol (`R/G/B` letters in B).
- Captions auto-derive from the relation; a row may override (`D`: "even + and −"). Zone D appends a static burn row.

## Behavior

- Zone is sampled at the ship center with `ruleZoneAt`, so D lights up whenever depletion covers the ship.
- Drawer marks the current zone section ("you are here") via one class write `HELP_CLASS[open*4 + zone]`, no per-frame strings.
- Close: ✕ button, Escape, or chip click again. Game keeps running.

## Validation

- L1 `experiments/help_smoke.js`: rule count, annihilation/bounce counts, D merge, B remainders, neutral absorption, chip text/panel class across A/B/C/D, zero-churn sync, toggle/Escape/close.
- L2 `boot_smoke` (index.html touched), `hud_smoke`, `zones_smoke`, `world_smoke`, `predict_smoke`.
- Manual pass: fly across the midline, into the teal disc and an amber patch — chip text and panel tint follow; open drawer, the current zone is highlighted; orbs read as arena colors.
