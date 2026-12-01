// owns: L1 deterministic verification of hud.js slider/preset bindings, event isolation, and zero-churn sync
// edit for: HUD control wiring and DOM write-count regression checks

const assert = require('node:assert/strict');
const world = require('../world.js');
const engine = require('../engine.js');
const flux = require('../flux.js');
const controls = require('../controls.js');
const hud = require('../hud.js');

function makeNode(id, tag = 'DIV', type = '') {
	const listeners = new Map();
	return {
		id,
		tagName: tag,
		type,
		value: '0',
		textContent: '',
		checked: false,
		blurred: false,
		style: { width: '', backgroundColor: '' },
		addEventListener(ev, fn) { listeners.set(ev, fn); },
		emit(ev, payload = {}) {
			const fn = listeners.get(ev);
			if (fn) fn({ target: this, stopPropagation() { payload.stopped = true; }, ...payload });
		},
		blur() { this.blurred = true; }
	};
}

const domMap = new Map();
const rangeIds = new Set(['ui_burn', 'ui_mix_r', 'ui_mix_g', 'ui_mix_b', 'ui_speed']);
const buttonIds = new Set(['ui_burn_off', 'ui_pre_ship', 'ui_pre_mag', 'ui_pre_dump', 'ui_restart', 'ui_speed_reset']);
const checkIds = new Set(['ui_flux_seek', 'ui_flux_rings', 'ui_flux_anti']);
const allIds = [
	'ui_panel', 'ui_mass', 'ui_r_bar', 'ui_r_val', 'ui_g_bar', 'ui_g_val', 'ui_b_bar', 'ui_b_val',
	'ui_chg_bar', 'ui_chg_val', 'ui_burn', 'ui_burn_val', 'ui_burn_off', 'ui_purity',
	'ui_mix_r', 'ui_mix_g', 'ui_mix_b', 'ui_pre_ship', 'ui_pre_mag', 'ui_pre_dump',
	'ui_flux_seek', 'ui_flux_rings', 'ui_flux_anti', 'ui_prop_swatch', 'ui_prop_info', 'ui_shot_info', 'ui_restart',
	'ui_speed', 'ui_speed_val', 'ui_speed_reset'
];
for (const id of allIds) {
	const tag = rangeIds.has(id) ? 'INPUT' : buttonIds.has(id) ? 'BUTTON' : checkIds.has(id) ? 'INPUT' : 'SPAN';
	const type = rangeIds.has(id) ? 'range' : buttonIds.has(id) ? 'button' : checkIds.has(id) ? 'checkbox' : '';
	domMap.set(id, makeNode(id, tag, type));
}

world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 20, 40, 10, world.SYM_PLUS, 0);
engine.reset(world);

let restarted = 0;
hud.init(id => domMap.get(id), world, engine, flux, () => { restarted++; });

// 1. Steady-frame zero-churn sync: repeated sync() with unchanged state performs zero DOM writes
const writesAfterInit = hud.writes;
for (let f = 0; f < 30; f++) hud.sync(world, engine);
const steadyWrites = hud.writes - writesAfterInit;
assert(steadyWrites === 0, `expected 0 steady HUD writes, got ${steadyWrites}`);

// 2. Panel isolates mousedown / dblclick / wheel / contextmenu from canvas
for (const ev of ['mousedown', 'dblclick', 'wheel', 'contextmenu']) {
	const bag = { stopped: false };
	domMap.get('ui_panel').emit(ev, bag);
	assert(bag.stopped, `expected #ui_panel to stopPropagation on ${ev}`);
}

// 3. Burn slider and Off button update engine.burnRate and blur focus
const burnSlider = domMap.get('ui_burn');
burnSlider.value = '45';
burnSlider.emit('input');
burnSlider.emit('change');
assert(Math.abs(engine.burnRate - 4.5) < 1e-9 && burnSlider.blurred);
hud.sync(world, engine);
assert(domMap.get('ui_burn_val').textContent === '4.5/s');

domMap.get('ui_burn_off').emit('click');
assert(engine.burnRate === 0);
hud.sync(world, engine);
assert(domMap.get('ui_burn_val').textContent === '0.0/s');

// 4. Mix sliders and presets (Mag, Dump, Ship) update engine.plan and swatch
domMap.get('ui_pre_mag').emit('click');
hud.sync(world, engine);
assert(engine.mixR === 0 && engine.mixG === 0 && engine.mixB === 1);
assert(Math.abs(engine.plan.uMag - engine.U_MAX) < 1e-9);
assert(domMap.get('ui_prop_swatch').style.backgroundColor === '#0000ff');

domMap.get('ui_pre_dump').emit('click');
assert(Math.abs(engine.mixR - 0.45) < 1e-9 && Math.abs(engine.mixB - 0.10) < 1e-9);

domMap.get('ui_pre_ship').emit('click');
assert(engine.mixR === 0.5 && engine.mixG === 1.0 && engine.mixB === 0.25);

// 4b. Seek checkbox toggles flux.seekMode, blurs on change, and mirrors in sync
const seekBox = domMap.get('ui_flux_seek');
seekBox.checked = true;
seekBox.emit('change');
assert(flux.seekMode === true && seekBox.blurred, 'seek checkbox must set flux.seekMode and blur');
hud.sync(world, engine);
assert(seekBox.checked === true, 'sync must mirror seek mode back to the DOM');
seekBox.checked = false;
seekBox.emit('change');
assert(flux.seekMode === false, 'seek checkbox must clear flux.seekMode');
hud.sync(world, engine);
const seekWritesBefore = hud.writes;
for (let f = 0; f < 10; f++) hud.sync(world, engine);
assert(hud.writes - seekWritesBefore === 0, 'seek sync must be churn-free when unchanged');

// 4b2. Ring-quarks checkbox defaults checked, toggles flux.countRingQuarks, blurs, and mirrors in sync
const ringBox = domMap.get('ui_flux_rings');
assert(ringBox.checked === true && flux.countRingQuarks === true, 'ring quarks checkbox must start checked');
ringBox.checked = false;
ringBox.emit('change');
assert(flux.countRingQuarks === false && ringBox.blurred, 'ring quarks checkbox must clear flux.countRingQuarks and blur');
hud.sync(world, engine);
assert(ringBox.checked === false);
flux.countRingQuarks = true;
hud.sync(world, engine);
assert(ringBox.checked === true, 'sync must mirror external flux.countRingQuarks changes');
const ringWritesBefore = hud.writes;
for (let f = 0; f < 10; f++) hud.sync(world, engine);
assert(hud.writes - ringWritesBefore === 0, 'ring quarks sync must be churn-free when unchanged');

// 4b3. Antiquarks checkbox defaults unchecked, toggles flux.showAntiquarks, blurs, and mirrors in sync
const antiBox = domMap.get('ui_flux_anti');
assert(antiBox.checked === false && flux.showAntiquarks === false, 'antiquarks checkbox must start unchecked');
antiBox.checked = true;
antiBox.emit('change');
assert(flux.showAntiquarks === true && antiBox.blurred, 'antiquarks checkbox must set flux.showAntiquarks and blur');
hud.sync(world, engine);
assert(antiBox.checked === true, 'sync must mirror antiquarks toggle back to the DOM');
antiBox.checked = false;
antiBox.emit('change');
assert(flux.showAntiquarks === false, 'antiquarks checkbox must clear flux.showAntiquarks');
hud.sync(world, engine);
const antiWritesBefore = hud.writes;
for (let f = 0; f < 10; f++) hud.sync(world, engine);
assert(hud.writes - antiWritesBefore === 0, 'antiquarks sync must be churn-free when unchanged');

// 4c. Game speed slider sets hud.gameSpeed, pause at 0, 1x button resets, external writes clamp and mirror
const speedSlider = domMap.get('ui_speed');
assert(domMap.get('ui_speed_val').textContent === '1.00x', 'speed readout must start at 1.00x');
speedSlider.value = '250';
speedSlider.emit('input');
speedSlider.emit('change');
hud.sync(world, engine);
assert(hud.gameSpeed === 2.5 && speedSlider.blurred && domMap.get('ui_speed_val').textContent === '2.50x');
speedSlider.value = '0';
speedSlider.emit('input');
hud.sync(world, engine);
assert(hud.gameSpeed === 0 && domMap.get('ui_speed_val').textContent === 'pause');
domMap.get('ui_speed_reset').emit('click');
hud.sync(world, engine);
assert(hud.gameSpeed === 1 && speedSlider.value === '100');
hud.gameSpeed = 9;
hud.sync(world, engine);
assert(hud.gameSpeed === 4 && domMap.get('ui_speed_val').textContent === '4.00x', 'external speed must clamp to 4x');
hud.gameSpeed = 1;
hud.sync(world, engine);

// 5. Focused range slider never blocks flight keys (- = [ ] \ R) in controls.js
controls.worldRef = world;
controls.engineRef = engine;
controls.onRestart = () => { restarted++; };
const mBefore = engine.reqMass;
controls.onKeyDown({
	code: 'Equal', key: '=', repeat: false,
	ctrlKey: false, metaKey: false, altKey: false,
	target: burnSlider,
	preventDefault() {}
});
assert(engine.reqMass > mBefore, 'range input focus must not block flight keys');

domMap.get('ui_restart').emit('click');
controls.onKeyDown({
	code: 'KeyR', key: 'r', repeat: false,
	ctrlKey: false, metaKey: false, altKey: false,
	target: null,
	preventDefault() {}
});
assert(restarted === 2, `expected button + KeyR restart, got ${restarted}`);

console.log(`plan=gui.1.0 init_writes=${writesAfterInit} steady_writes=${steadyWrites} swatch=${domMap.get('ui_prop_swatch').style.backgroundColor} restarts=${restarted} status=ok`);
