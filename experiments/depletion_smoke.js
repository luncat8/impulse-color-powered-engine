// owns: L1 regression checks for stationary antiquarks and continuous Zone D density response
// edit for: emission compensation, persistence/reset, sustained burn and boundary timing

const assert = require('node:assert/strict');
const w = require('../world.js');
const flux = require('../flux.js');
const dt = 1 / 60;
const center = 8 * flux.DEPLETION_COLS + 12;

function emptyArena() {
	w.reset(2400, 1600);
	flux.reset(w, 123);
	flux.qstate.fill(flux.Q_NONE);
	flux.nal.fill(0);
	flux.step(w, 0.5);
	flux.depletionField.fill(0);
}

function advance(seconds) {
	for (let i = 0; i < Math.round(seconds / dt); i++) flux.step(w, dt);
}

function quarkMass() {
	let mass = 0;
	for (let i = 0; i < flux.MAX_QUARKS; i++) {
		if (flux.qstate[i] !== flux.Q_NONE) mass += flux.qr[i] + flux.qg[i] + flux.qb[i];
	}
	return mass;
}

emptyArena();
flux.onDust(1200, 800, 0.1, 0.05, 0.05);
assert(Math.abs(flux.antiquarkField[center] - 0.2) < 1e-12, 'birth must leave equal virtual mass at the source');
assert(Math.abs(quarkMass() - 0.2) < 1e-12, 'antiquarks must not duplicate real matter');
const q = flux.qstate.findIndex(st => st === flux.Q_FREE);
flux.qvx[q] = 300;
advance(0.5);
assert(flux.qx[q] > 1300, 'real quark must move away');
assert(Math.abs(flux.antiquarkField[center] - 0.2) < 1e-12, 'antiquark must stay fixed, not follow the quark');
assert.equal(flux.antiquarkField[center + 4], 0, 'antiquark must not advect with the outgoing flow');
assert(flux.depletedAt(w, 1200, 800), 'emission must leave the source depleted');
advance(11.5);
assert(Math.abs(flux.antiquarkField[center] - 0.2) < 1e-12, 'stationary compensation must persist over time');
flux.reset(w, 123);
assert(flux.antiquarkField.every(v => v === 0), 'restart must clear every antiquark');

for (const source of ['dust', 'exhaust', 'annihilation']) {
	emptyArena();
	if (source === 'dust') flux.onDust(1200, 800, 3, 2, 1);
	if (source === 'exhaust') flux.onExhaust(1200, 800, 3, 2, 1);
	if (source === 'annihilation') flux.onAnnihilate(1200, 800, 1, 0, 0, 0, 3, 2, 1);
	assert(Math.abs(flux.antiquarkField[center] - 6) < 1e-12, `${source} must create source compensation`);
	assert(Math.abs(quarkMass() - 6) < 1e-12, `${source} must conserve real RGB mass`);
	advance(1);
	assert(flux.depletedAt(w, 1200, 800), `${source} must not immediately erase D`);
}

// Trickles merge and pool overflow merges, but both still leave their own birth footprints.
emptyArena();
flux.onDust(1200, 800, 0.1, 0, 0);
flux.onDust(1200, 800, 0.1, 0, 0);
assert.equal(flux.qstate.filter(st => st !== flux.Q_NONE).length, 1);
assert(Math.abs(flux.antiquarkField[center] - 0.2) < 1e-12);
flux.qstate.fill(flux.Q_FREE);
flux.onDust(1200, 800, 1, 0, 0);
assert(Math.abs(flux.antiquarkField[center] - 1.2) < 1e-12, 'full pool must not drop antiquark compensation');

emptyArena();
const loner = w.spawn(1200, 800, 0, 0, 5, 3, 2, w.SYM_PLUS, 0);
advance(20);
assert(Math.abs(w.mass[loner] - (10 - 20 * flux.DEPLETION_BURN)) < 1e-9, 'a lone circle must keep burning rather than extinguish D with its own quarks');
assert(flux.depletedAt(w, 1200, 800, loner), 'self-excluded source must remain depleted after sustained emission');

emptyArena();
// Block nucleation so this measures field response rather than quark-to-circle conversion.
const observer = w.spawn(1200, 800, 0, 0, 100, 100, 100, w.SYM_PLUS, 0);
flux.onDust(1200, 800, 10000, 0, 0);
flux.antiquarkField.fill(0);
let previous = 0;
let maxStep = 0;
for (let i = 0; i < 180; i++) {
	flux.step(w, dt);
	const value = flux.depletionValueAt(w, 1200, 800);
	maxStep = Math.max(maxStep, Math.abs(value - previous));
	previous = value;
	if (i < 60) assert(flux.depletedAt(w, 1200, 800, observer), 'even massive incoming density must not erase D within one second');
}
assert(maxStep < 0.007, 'density must ease every frame, not jump on scan boundaries');
assert(!flux.depletedAt(w, 1200, 800, observer), 'sustained outside density must eventually clear D');

console.log(`depletion_smoke=ok source_compensation=ok stationary=ok persistence=ok rgb=ok sustained_burn_s=20 max_density_step=${maxStep.toFixed(6)}`);
