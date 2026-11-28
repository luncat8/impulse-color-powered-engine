# Plan gui.1.0 — Generator & Propellant Mix HUD

## Scope

Minimal translucent overlay HUD for controlling generator burn rate, monitoring `G` charge and ship `(R, G, B)` reserves, and configuring the impulse engine's propellant RGB mix without interfering with canvas mouse input.

## File Ownership

- `index.html` — adds minimal embedded `<style>` and `#ui_panel` DOM structure using `ui_*` ids exclusively (avoiding `window[id]` collision with top-level `const hud`).
- `hud.js` — owns `#ui_panel` DOM references, slider/preset event listeners, canvas event isolation, and dirty-checked readout rendering.
- `controls.js` — ensures range/button inputs never block flight keys and routes `R` key to restart hook.
- `main.js` — wires `hud.init()`, restart callback, and `hud.sync()` once per frame.
- `experiments/hud_smoke.js` — deterministic Node verification of slider/preset bindings and zero-churn DOM updates.

## Layout & Controls (`index.html` + `hud.js`)

Compact panel `#ui_panel` anchored top-left (`stopPropagation` on `mousedown`, `dblclick`, `wheel`, `contextmenu` so panel interactions never trigger canvas aiming or launches, while leaving `mouseup` unblocked on `window` so canvas-started holds release cleanly):

1. **Ship Reserves & Capacitor**:
	- Absolute channel bars and numeric readouts for ship `R`, `G`, `B`, and total mass `M`.
	- `G` Charge bar (`charge / maxCharge`) showing numeric stored energy vs current `G`-capacity ceiling.
2. **Generator Control**:
	- Burn speed range slider `ui_burn` (`0` to `BURN_MAX`) + numeric mass/sec label + quick `0` (Off) button.
	- Fuel purity readout (`R / M` percentage) indicating how much of burnt ship mix yields energy vs vented `G`/`B` loss.
3. **Engine Propellant Mix**:
	- Three compact ratio sliders `ui_mix_r`, `ui_mix_g`, `ui_mix_b` (`0..100`).
	- Preset buttons:
		- `Ship`: matches current ship `(R, G, B)` proportions.
		- `Mag`: `0, 0, 100` (pure `B` slug for `100%` solenoid speed).
		- `Dump`: low-`B` mix (`45, 45, 10`) to shed excess `R`/`G` at low exhaust speed while conserving `B`.
	- Live effective propellant preview swatch (normalized RGB), resolved `B%`, and resulting `uMag` speed cap.
4. **Controls Hint Strip**:
	- Single-line static legend: `Hold LMB / -= mass · Wheel / [] speed · DblClick / \ fire` + `Restart` button (`R` key or click).

## Zero-Churn DOM Sync

`hud.sync()` quantizes displayed floats (`(val * 10) | 0`) and compares against last written integers stored in a flat `Int32Array(16)`. DOM `textContent` and bar `style.width` update only when a quantized slot changes, producing zero string allocations on steady frames.

## Validation

- **L0**: `node --check hud.js main.js`
- **L1**: Node DOM stub smoke verifying slider changes write `engine` mix/burn parameters and `hud.sync()` skips redundant writes when state is unchanged.
- **L2 Manual Pass List**:
	- Dragging HUD sliders and double-clicking preset buttons never triggers a ship launch or resets frozen propellant mass.
	- Increasing burn rate visibly grows the `G` charge bar while shrinking ship `R, G, B` proportionally; charge bar halts automatically at `100%`.
	- Adjusting `R / G / B` mix sliders immediately updates the rear propellant phantom color on canvas and shifts the solenoid speed cap tick on the aim bar.
