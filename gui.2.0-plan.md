# Plan gui.2.0 — Settings Panel: Live Tunables, Clipboard Export, Reset

## Scope

A second HUD panel exposing every balance knob we tune between runs (engine, generator, flux, camera), a readonly token line + ⧉ button that copies the current parameter set to the clipboard as a single paste-safe line for sharing in chat (export-only — no import field), and a Reset-to-defaults button.

## File Ownership

- `settings.js` (new) — owns `#set_panel` DOM refs, the tunable registry, token formatting, clipboard copy, reset, dirty-checked value echo.
- `index.html` — `#set_panel` markup + CSS, `settings.js` script tag (after its feature files, before `main.js`); all new ids carry the `ui_` prefix.
- `engine.js`, `flux.js`, `render.js` — tunables become mutable public fields on the owning object; internal code reads via the owner (`engine.FUEL_YIELD`, `flux.THRESH`, `render.ZOOM_RATE`, …) instead of bare top-level constants.
- `main.js` — `settings.init($, …)` wiring in `boot()`.
- `experiments/settings_smoke.js` — registry binding, token round-trip of values, reset, and zero-churn sync verification.

## Tunable Registry (`settings.js`)

Flat data table, one entry per parameter — no per-parameter functions:

```
{ id, label, owner, key, min, max, step, def }
```

| Section | id | owner.key | range (step) | default |
|---|---|---|---|---|
| Engine | `fy` | `engine.FUEL_YIELD` | 20000–400000 (5000) | 80000 |
| | `gain` | `engine.ENGINE_GAIN` | 1–16 (0.5) | 8 |
| | `umax` | `engine.U_MAX` | 100–2000 (50) | 420 |
| | `cpg` | `engine.CHARGE_PER_G` | 5000–200000 (5000) | 30000 |
| Flux | `th` | `flux.THRESH` | 0.1–2.0 (0.05) | plan-0.4.0 default |
| | `noise` | `flux.NOISE_AMP` | 0–1 (0.05) | plan-0.4.0 default |
| | `cdelay` | `flux.CAPTURE_DELAY_MAX` | 0–3000 ms (50) | plan-0.4.0 default |
| Camera | `zr` | `render.ZOOM_RATE` | 0.001–0.02 (0.0005) | 0.0045 |
| | `zmin` | `render.ZOOM_MIN` | 0.1–1 (0.05) | 0.4 |
| | `zmax` | `render.ZOOM_MAX` | 2–16 (0.5) | 8 |

- Defaults are snapshotted from the owners at `init()` (single source of truth — the table stores ranges only, no duplicated default literals).
- Range inputs write `owner[key]` directly on `input` (same pattern as `hud.js` writing `engine.burnRate`); values echoed into a adjacent readout, dirty-checked.
- Clamp cross-dependencies on write: `zmin ≤ zmax`, `gain ≥ 1`, `fy ≥ 1`.

## Export Token

- One readonly line (`ui_set_token`) always showing the current set, plus a ⧉ button (`ui_set_copy`):
	`fy=80000;gain=8;umax=420;cpg=30000;th=0.65;noise=0.35;cdelay=700;zr=0.0045;zmin=0.4;zmax=8`
- Fixed key order, `;`-separated, `key=value`, plain ASCII — paste-safe in any chat.
- Copy: `navigator.clipboard.writeText(token)`; button label flips to `copied` for ~1 s (dirty-checked, no timers beyond a single timeout).
- No import field — the token is read by humans/agents, not parsed back by the page.

## Reset

- `ui_set_reset` writes every `def` back to its owner and refreshes all rows in one pass; engine/flux state that derives from the changed constants (charge ceiling, plan) re-derives on the next `engine.step`/`updatePlan` — no direct calls into other files.

## Panel Behavior

- Fixed top-right, same visual language as `#ui_panel` (compact dark rows); collapsible via its header click (pure class toggle).
- Event isolation identical to `#ui_panel`: block `mousedown`/`dblclick`/`wheel`/`contextmenu` on the panel, leave `mouseup` open; range inputs excluded from `isEditableTarget` handling by the existing rules, blurred on `change` so `- = [ ] \` keep working.
- `settings.sync()` runs per frame from `main.js` next to `hud.sync`, dirty-checked against owner values so external changes (Reset, plans) appear without churn.

## Owner Refactor (prerequisite, same plan)

- `engine.js`: `FUEL_YIELD`, `ENGINE_GAIN`, `U_MAX`, `CHARGE_PER_G`, `BURN_MAX` read as `engine.*` everywhere (they already exist as snapshot properties; make the code read those).
- `flux.js`: `THRESH`, `NOISE_AMP`, `CAPTURE_DELAY_MAX` live on the `flux` object.
- `render.js`: `ZOOM_RATE`, `ZOOM_MIN`, `ZOOM_MAX` live on `render` (controls already reads them through `renderRef`).
- Pure move of bindings — no behavior change; values identical after the refactor.

## Validation

- **L0**: `node --check settings.js engine.js flux.js render.js main.js`
- **L1**: `node experiments/settings_smoke.js`
	- writing each registry row mutates exactly `owner[key]`;
	- token string matches a fixed expected snapshot after a known sequence of writes;
	- Reset restores every owner key to the init snapshot;
	- 60 × `settings.sync()` calls with no external change produce zero DOM writes.
- **L1**: `node experiments/engine_smoke.js` — owner refactor kept every constant and equation intact.
- **L2**: `node experiments/boot_smoke.js` (index.html + new globals), then manual pass:
	- drag `gain` → impulse bar and shot power change on the next shot without reload;
	- ⧉ → token lands in the clipboard and matches the panel line exactly;
	- Reset → all rows and in-game behavior return to defaults;
	- wheel/keys over the panel don't leak into launch speed; panel collapse doesn't affect the HUD;
	- 60 fps with both panels visible.
