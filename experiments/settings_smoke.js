// owns: L1 deterministic verification of settings.js slider bindings, panel isolation, and clipboard payload
// edit for: exposed parameter write-through and copy format regression checks

const assert = require('node:assert/strict');
const world = require('../world.js');
const engine = require('../engine.js');
const flux = require('../flux.js');
const settings = require('../settings.js');

function makeNode(id, tag = 'DIV', type = '') {
	const listeners = new Map();
	return {
		id,
		tagName: tag,
		type,
		value: '0',
		textContent: '',
		blurred: false,
		style: {},
		addEventListener(ev, fn) { listeners.set(ev, fn); },
		emit(ev, payload = {}) {
			const fn = listeners.get(ev);
			if (fn) fn({ target: this, stopPropagation() { payload.stopped = true; }, ...payload });
		},
		blur() { this.blurred = true; }
	};
}

const domMap = new Map();
const rangeIds = new Set(['ui_set_noise', 'ui_set_nuc', 'ui_set_gen', 'ui_set_umax']);
const allIds = [
	'ui_settings', 'ui_copy',
	'ui_set_noise', 'ui_set_noise_val', 'ui_set_nuc', 'ui_set_nuc_val',
	'ui_set_gen', 'ui_set_gen_val', 'ui_set_umax', 'ui_set_umax_val',
	'ui_set_ring'
];
for (const id of allIds) {
	const tag = rangeIds.has(id) || id === 'ui_set_ring' ? 'INPUT' : id === 'ui_copy' ? 'BUTTON' : 'SPAN';
	const type = rangeIds.has(id) ? 'range' : id === 'ui_set_ring' ? 'checkbox' : id === 'ui_copy' ? 'button' : '';
	domMap.set(id, makeNode(id, tag, type));
}

world.reset(2400, 1600);
flux.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 20, 40, 10, world.SYM_PLUS, 0);
engine.reset(world);

settings.init(id => domMap.get(id), flux, engine);

// 1. Sliders initialize from live parameters
assert(domMap.get('ui_set_noise').value === '8', `noise slider init: ${domMap.get('ui_set_noise').value}`);
assert(domMap.get('ui_set_noise_val').textContent === '0.008');
assert(domMap.get('ui_set_nuc').value === '10' && domMap.get('ui_set_nuc_val').textContent === '10');
assert(domMap.get('ui_set_gen').value === '50' && domMap.get('ui_set_gen_val').textContent === '50%');
assert(domMap.get('ui_set_umax').value === '3360' && domMap.get('ui_set_umax_val').textContent === '3360');

// 2. Slider input writes through to flux/engine and refreshes the readout
const setRange = (id, val) => {
	const el = domMap.get(id);
	el.value = String(val);
	el.emit('input');
	el.emit('change');
	return el;
};
setRange('ui_set_noise', 20);
assert(Math.abs(flux.noiseRate - 0.02) < 1e-12 && domMap.get('ui_set_noise_val').textContent === '0.020');
setRange('ui_set_nuc', 14);
assert(flux.NUCLEATE_MASS === 14 && domMap.get('ui_set_nuc_val').textContent === '14');
setRange('ui_set_gen', 25);
assert(Math.abs(engine.genEff - 0.25) < 1e-12 && domMap.get('ui_set_gen_val').textContent === '25%');
engine.reqSpeed = 3000;
const umaxEl = setRange('ui_set_umax', 420);
assert(engine.uMax === 420 && engine.reqSpeed <= 420, 'lowering uMax must clamp reqSpeed');
assert(umaxEl.blurred, 'range change must blur so flight keys stay live');

// 3. Panel isolates canvas gestures
for (const ev of ['mousedown', 'dblclick', 'wheel', 'contextmenu']) {
	const bag = { stopped: false };
	domMap.get('ui_settings').emit(ev, bag);
	assert(bag.stopped, `expected #ui_settings to stopPropagation on ${ev}`);
}

// 4. Ring-mode checkbox writes through to flux and blurs so flight keys stay live
const ringEl = domMap.get('ui_set_ring');
assert(ringEl.checked === false && flux.ringMode === 0, 'ring checkbox must init from flux.ringMode');
ringEl.checked = true;
ringEl.emit('change');
assert(flux.ringMode === 1, 'checking ring must enable ringMode');
assert(ringEl.blurred, 'ring change must blur so flight keys stay live');
ringEl.checked = false;
ringEl.emit('change');
assert(flux.ringMode === 0, 'unchecking ring must disable ringMode');

// 5. Copy payload is a parseable one-liner of every tunable
const text = settings.paramsText();
assert(text === 'noise=0.020 nucMass=14 genEff=0.25 uMax=420 ring=0', `payload: ${text}`);

console.log(`plan=0.5.0 payload=${text} status=ok`);
