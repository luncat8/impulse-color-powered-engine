// owns: deterministic zone boundaries, hue encounters, depletion and prediction regression checks
// edit for: zone placement, interaction thresholds, quark burn and field response

const assert = require('node:assert/strict');
const w = require('../world.js');
const flux = require('../flux.js');
const engine = require('../engine.js');
const predict = require('../predict.js');
const dt = 1 / 60;

w.reset(2000, 1600);
const cX = 1950, cY = 800;
assert.equal(w.zoneAt(300, 800), w.ZONE_B);
assert.equal(w.zoneAt(1200, 800), w.ZONE_A);
assert.equal(w.zoneAt(cX, cY), w.ZONE_C);
assert.equal(w.zoneAt(2000 - w.hueZoneRadius() - 1, cY), w.ZONE_A);
const rel = (a, b, x = cX, y = cY) => w.relationFor(...a, w.SYM_PLUS, ...b, w.SYM_PLUS, x, y);
const rgb = h => {
	const x = (h % 360 + 360) % 360 / 60;
	const v = 1 - Math.abs(x % 2 - 1);
	if (x < 1) return [1, v, 0];
	if (x < 2) return [v, 1, 0];
	if (x < 3) return [0, 1, v];
	if (x < 4) return [0, v, 1];
	if (x < 5) return [v, 0, 1];
	return [1, 0, v];
};
// Four 90° hue sectors centered on R/G/C/M primaries; the sector symbol is drawn and decides the rule
assert.equal(rel(rgb(0), rgb(44)), w.REL_OWN);
assert.equal(rel(rgb(0), rgb(46)), w.REL_NEUTRAL);
assert.equal(rel(rgb(0), rgb(130)), w.REL_NEUTRAL);
assert.equal(rel(rgb(0), rgb(136)), w.REL_OPPOSITE);
assert.equal(rel(rgb(0), rgb(180)), w.REL_OPPOSITE);
assert.equal(rel(rgb(90), rgb(270)), w.REL_OPPOSITE);
assert.equal(rel(rgb(350), rgb(10)), w.REL_OWN, 'sector wheel wraps so near-red hues stay own');
assert.equal(rel([1, 0.9, 0.9], rgb(180)), w.REL_INERT);
// Displayed symbol must equal the sector that decides the relation, for every hue pair
assert.equal(w.symFor(...rgb(0), w.SYM_MINUS, cX, cY), w.SYM_PLUS);
assert.equal(w.symFor(...rgb(180), w.SYM_PLUS, cX, cY), w.SYM_MINUS);
assert.equal(w.symFor(...rgb(90), w.SYM_PLUS, cX, cY), w.SYM_UP);
assert.equal(w.symFor(...rgb(270), w.SYM_PLUS, cX, cY), w.SYM_DOWN);
assert.equal(w.symFor(...[1, 0.9, 0.9], w.SYM_PLUS, cX, cY), w.SYM_NONE);
const shownRel = (a, b) => {
	const sa = w.symFor(...a, w.SYM_PLUS, cX, cY);
	const sb = w.symFor(...b, w.SYM_MINUS, cX, cY);
	if (w.OPPOSITE[sa] === sb) return w.REL_OPPOSITE;
	if (sa === sb && sa !== w.SYM_NONE) return w.REL_OWN;
	return w.REL_NEUTRAL;
};
for (let ha = 0; ha < 360; ha += 5) {
	for (let hb = 0; hb < 360; hb += 5) {
		assert.equal(rel(rgb(ha), rgb(hb)), shownRel(rgb(ha), rgb(hb)), `glyph lies about ${ha}/${hb}`);
	}
}
assert.equal(rel([8, 2, 3], [1, 2, 9], 400), w.REL_OPPOSITE);
assert.equal(rel([8, 2, 3], [1, 9, 2], 400), w.REL_FIRST);
assert.equal(rel([2, 8, 3], [1, 9, 2], 400), w.REL_NEUTRAL);

// Inert contacts bounce rather than transferring mass; saturated own contacts favor the player.
w.playerIdx = w.spawn(1900, 800, 10, 0, 10, 10, 10, w.SYM_PLUS, 0);
const other = w.spawn(1940, 800, -10, 0, 20, 1, 1, w.SYM_MINUS, 1);
w.step(dt);
assert.equal(w.mass[0], 30);
assert.equal(w.mass[other], 22);
assert(w.vx[0] < 0 && w.vx[other] > 0);

w.reset(2000, 1600);
w.playerIdx = w.spawn(1850, 800, 40, 0, 20, 0, 0, w.SYM_PLUS, 0);
const target = w.spawn(1930, 800, 0, 0, 10, 10, 10, w.SYM_MINUS, 1);
engine.reset(w);
engine.burnRate = 0;
predict.compute(w, engine);
assert.equal(predict.curHits.target[0], target);
assert.equal(predict.curHits.kind[0], predict.HIT_INERT);

// D overrides the inert contact and prediction in C, even when the player is smaller.
w.isDepleted = () => true;
predict.compute(w, engine);
assert.equal(predict.curHits.kind[0], predict.HIT_DANGER);
w.x[0] = 1900; w.x[target] = 1935;
w.vx[0] = 0; w.vx[target] = 0;
const oldPlayerMass = w.mass[0];
const oldTargetMass = w.mass[target];
w.step(dt);
assert(w.mass[0] < oldPlayerMass && w.mass[target] > oldTargetMass);
w.isDepleted = () => false;

// Field is initialized from quarks, relaxes gradually and does not include circle shadows.
w.reset(2000, 1600);
w.onDust = flux.onDust;
w.playerIdx = w.spawn(100, 100, 0, 0, 4, 3, 3, w.SYM_PLUS, 0);
const peer = w.spawn(1800, 100, 0, 0, 2, 1, 1, w.SYM_PLUS, 1);
flux.reset(w, 123);
flux.qstate.fill(flux.Q_NONE);
flux.nal.fill(0);
flux.depletionField.fill(0);
w.isDepleted = (x, y) => flux.depletionAt(w, x, y);
assert.equal(rel(rgb(0), rgb(180)), w.REL_NEUTRAL, 'D overrides even opposite hues with largest wins');
assert(!w.firstWins(w.REL_NEUTRAL, 4, 8, true, false), 'D must favor the larger circle over the player');
assert.equal(rel([1, 1, 1], rgb(180)), w.REL_NEUTRAL, 'D overrides inert hues');
const before = [w.r[0] + w.r[1], w.g[0] + w.g[1], w.b[0] + w.b[1]];
for (let i = 0; i < 60; i++) flux.step(w, dt);
assert(Math.abs(w.mass[0] - (10 - flux.DEPLETION_BURN)) < 1e-9);
assert(Math.abs(w.mass[peer] - (4 - flux.DEPLETION_BURN)) < 1e-9);
const after = [w.r[0] + w.r[1], w.g[0] + w.g[1], w.b[0] + w.b[1]];
for (let i = 0; i < flux.MAX_QUARKS; i++) {
	if (flux.qstate[i] === flux.Q_NONE) continue;
	after[0] += flux.qr[i]; after[1] += flux.qg[i]; after[2] += flux.qb[i];
}
for (let i = 0; i < 3; i++) assert(Math.abs(before[i] - after[i]) < 1e-9);
flux.depletionField.fill(flux.DEPLETION_THRESHOLD * 2);
const mass = w.mass[0];
flux.step(w, dt);
assert.equal(w.mass[0], mass);
assert.equal(rel(rgb(0), rgb(180)), w.REL_OPPOSITE, 'C rules return outside D');
for (let i = 0; i < 31; i++) flux.step(w, dt);
assert(!flux.depletionAt(w, 100, 100), 'density must relax rather than change instantly');

// Quark influx changes the sampled boundary gradually, and a last sub-threshold tail is conserved.
w.reset(2000, 1600);
flux.reset(w, 321);
flux.qstate.fill(flux.Q_NONE);
flux.nal.fill(0);
flux.depletionField.fill(0);
flux.onDust(1000, 800, 8, 0, 0);
assert(flux.depletionAt(w, 1000, 800));
for (let i = 0; i < 31; i++) flux.step(w, dt);
assert(!flux.depletionAt(w, 1000, 800), 'quark influx must move the boundary');

w.reset(2000, 1600);
flux.reset(w, 456);
flux.qstate.fill(flux.Q_NONE);
flux.nal.fill(0);
flux.depletionField.fill(0);
const tiny = w.spawn(100, 100, 0, 0, 0.051, 0, 0, w.SYM_PLUS, 0);
flux.step(w, dt);
assert(!w.alive[tiny]);
let remainder = 0;
for (let i = 0; i < flux.MAX_QUARKS; i++) if (flux.qstate[i] !== flux.Q_NONE) remainder += flux.qr[i];
assert(Math.abs(remainder - 0.051) < 1e-12);

// Ring quarks inside nebula rings clear D by default (including small off-grid rings and rims), and unchecking excludes them.
assert.equal(flux.countRingQuarks, true, 'countRingQuarks must default to true');
w.reset(2400, 1600);
flux.reset(w, 0x51f15e);
for (let k = 0; k < flux.MAX_NEBULAE; k++) {
	if (!flux.nal[k]) continue;
	const R = flux.ringR(k);
	assert(!flux.depletionAt(w, flux.nx[k], flux.ny[k]), 'seeded nebula center must not be depleted');
	for (let a = 0; a < 8; a++) {
		const rx = flux.nx[k] + Math.cos(a * Math.PI * 0.25) * R;
		const ry = flux.ny[k] + Math.sin(a * Math.PI * 0.25) * R;
		assert(!flux.depletionAt(w, rx, ry), 'seeded nebula rim must not be depleted');
	}
}
flux.countRingQuarks = false;
for (let k = 0; k < flux.MAX_NEBULAE; k++) {
	if (!flux.nal[k]) continue;
	assert(flux.depletionAt(w, flux.nx[k], flux.ny[k]), 'excluding ring quarks must leave quark-free rings depleted');
}
flux.countRingQuarks = true;
assert(!flux.depletionAt(w, flux.nx[0], flux.ny[0]), 're-enabling ring quarks must clear D inside nebula rings');

// Small off-grid ring (between field samples) still clears D when ring quarks are counted.
flux.qstate.fill(flux.Q_NONE);
flux.nal.fill(0);
flux.nal[0] = 1;
flux.nx[0] = 833;
flux.ny[0] = 733;
flux.nvx[0] = 0;
flux.nvy[0] = 0;
flux.nang[0] = 0;
flux.nspin[0] = 0;
flux.nL[0] = 0;
flux.nI[0] = 1;
flux.ncount[0] = 3;
flux.nmass[0] = 2.4;
for (let i = 0; i < 3; i++) {
	flux.qstate[i] = flux.Q_RING;
	flux.qneb[i] = 0;
	flux.qphase[i] = i * 2;
	flux.qband[i] = 0.5;
	flux.qr[i] = 0.8;
	flux.qg[i] = 0;
	flux.qb[i] = 0;
}
flux.depletionField.fill(0);
for (let s = 0; s < 360; s++) flux.step(w, dt);
assert(!flux.depletionAt(w, 833, 733), 'small off-grid ring quarks must prevent depletion at the ring');

console.log('zones_smoke=ok hue_thresholds=ok prediction=ok depletion_rgb=ok field_relax=ok ring_quarks=ok');
