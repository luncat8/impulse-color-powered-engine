# Plan gui.1.1 — Game Speed Slider

## Scope

A SPEED row in `#ui_panel`: range `ui_speed` 0–400 % (step 5), readout `ui_speed_val` (`1.00x`, `pause` at 0), and a `1x` reset button `ui_speed_reset`.

## File Ownership

- `hud.js` — owns `hud.gameSpeed` (0…4), slider/reset handlers, clamped dirty-checked sync (`S_SPEED`).
- `main.js` — `accumSec += elapsed * hud.gameSpeed`; `controls.step(elapsed)` runs once per frame on wall time.
- `index.html` — SPEED section markup.

## Decisions

- Speed scales sim time fed to the fixed-step accumulator; `FIXED_DT` stays 1/60 so physics, collision and prediction stay identical at any speed. Real elapsed is clamped to `MAX_SUBSTEPS` frames before scaling (max 16 substeps/frame at 4x).
- Input (hold delay, double-click window, key repeat, mass growth) runs on wall time so aiming feels the same at 0.25x and while paused; launches still apply while paused.

## Validation

- **L0**: `node --check hud.js main.js`
- **L1**: `node experiments/hud_smoke.js` — slider sets `hud.gameSpeed`, `pause` readout at 0, `1x` resets, external writes clamp to 4 and mirror, steady sync zero writes.
- **L2**: `node experiments/boot_smoke.js`.
- **Manual pass**: 0 freezes motion but aim/telegraph keep updating; 4x stays smooth; double-click launch works at every speed.
