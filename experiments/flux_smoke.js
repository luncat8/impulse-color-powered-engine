// owns: L1 deterministic closed-ecology verification of flux.js conservation, pair nucleation, and nebula ring mode
// edit for: RGB budget across circles/quarks/reservoir/grid/nebula, pair neutrality, capture invariance, player clearance

const assert = require('node:assert/strict');
const world = require('../world.js');
const flux = require('../flux.js');
const engine = require('../engine.js');

const DT = 1 / 60;

function universeRgb() {
	let r = flux.resR, g = flux.resG, b = flux.resB;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		r += world.r[i];
		g += world.g[i];
		b += world.b[i];
	}
	for (let i = 0; i < flux.MAX_QUARKS; i++) {
		if (!flux.qalive[i]) continue;
		r += flux.qr[i];
		g += flux.qg[i];
		b += flux.qb[i];
	}
	for (let c = 0; c < flux.GRID_CELLS; c++) {
		assert(flux.fr[c] >= -1e-12 && flux.fg[c] >= -1e-12 && flux.fb[c] >= -1e-12, `negative flux cell ${c}`);
		r += flux.fr[c];
		g += flux.fg[c];
		b += flux.fb[c];
	}
	for (let n = 0; n < flux.MAX_NEBULAE; n++) {
		if (!flux.nalive[n]) continue;
		assert(flux.nmass[n] >= -1e-12, `negative nebula mass ${n}`);
		r += flux.nr[n];
		g += flux.ng[n];
		b += flux.nb[n];
	}
	return { r, g, b };
}

function seedColliders() {
	world.spawn(360, 340, 65, 0, 22, 18, 12, world.SYM_PLUS);
	world.spawn(450, 340, -65, 0, 20, 22, 14, world.SYM_MINUS);
	world.spawn(1950, 360, 55, 10, 14, 24, 22, world.SYM_UP);
	world.spawn(2040, 375, -55, -10, 18, 20, 24, world.SYM_DOWN);
	world.spawn(420, 1280, 60, -8, 26, 10, 20, world.SYM_PLUS);
	world.spawn(510, 1268, -60, 8, 24, 14, 18, world.SYM_MINUS);
	world.spawn(1100, 250, 40, 30, 18, 20, 16, world.SYM_PLUS);
	world.spawn(1180, 270, -40, -30, 16, 22, 18, world.SYM_MINUS);
	world.spawn(1500, 1300, -45, 20, 20, 16, 24, world.SYM_UP);
	world.spawn(1580, 1280, 45, -20, 24, 20, 16, world.SYM_DOWN);
}

// Clustered approaching pairs so ring mode forms overlapping nebulas reliably
function seedCollidersDense() {
	const clusters = [
		[700, 700], [1100, 700], [1500, 700], [700, 1000], [1100, 1000], [1500, 1000]
	];
	const pairs = [
		[world.SYM_PLUS, world.SYM_MINUS],
		[world.SYM_UP, world.SYM_DOWN],
		[world.SYM_PLUS, world.SYM_MINUS]
	];
	for (let ci = 0; ci < clusters.length; ci++) {
		const [cx, cy] = clusters[ci];
		const [s1, s2] = pairs[ci % pairs.length];
		for (let k = 0; k < 4; k++) {
			const off = k * 55;
			world.spawn(cx - 30 - off, cy, 80, 0, 22, 18, 12, s1);
			world.spawn(cx + 30 + off, cy, -80, 0, 20, 22, 14, s2);
		}
	}
}

function pairGuard(label) {
	flux.onPairSpawn = (i1, i2) => {
		assert(world.OPPOSITE[world.sym[i1]] === world.sym[i2], `${label}: nucleated twins must be opposite symbols`);
		const px = world.mass[i1] * world.vx[i1] + world.mass[i2] * world.vx[i2];
		const py = world.mass[i1] * world.vy[i1] + world.mass[i2] * world.vy[i2];
		const pErr = Math.hypot(px, py);
		assert(pErr < 1e-9, `${label}: pair production violated zero momentum: ${pErr}`);
		const p = world.playerIdx;
		if (world.alive[p]) {
			const gap1 = Math.hypot(world.x[i1] - world.x[p], world.y[i1] - world.y[p]) - world.rad[p] - world.rad[i1];
			const gap2 = Math.hypot(world.x[i2] - world.x[p], world.y[i2] - world.y[p]) - world.rad[p] - world.rad[i2];
			assert(Math.min(gap1, gap2) >= flux.SAFE_CLEARANCE - 1e-6, `${label}: pair spawned too close to player`);
		}
	};
}

// ---- grid mode (0.4 behavior, noise-biased threshold) ----
world.reset(2400, 1600);
flux.reset(2400, 1600, 0x51f15e);
world.onAnnihilate = flux.onAnnihilate;
world.onDust = flux.onExhaust;
engine.onExhaust = flux.onExhaust;

world.playerIdx = world.spawn(1200, 800, 0, 0, 50, 40, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = 0;
engine.burnRate = 3.5;
seedColliders();

let spawnedPairs = 0;
flux.onPairSpawn = (i1, i2, c) => {
	spawnedPairs++;
	assert(world.OPPOSITE[world.sym[i1]] === world.sym[i2], 'grid: nucleated twins must be opposite symbols');
	const px = world.mass[i1] * world.vx[i1] + world.mass[i2] * world.vx[i2];
	const py = world.mass[i1] * world.vy[i1] + world.mass[i2] * world.vy[i2];
	assert(Math.hypot(px, py) < 1e-9, 'grid: pair production violated zero momentum');
	const p = world.playerIdx;
	if (world.alive[p]) {
		const gap = Math.min(
			Math.hypot(world.x[i1] - world.x[p], world.y[i1] - world.y[p]) - world.rad[p] - world.rad[i1],
			Math.hypot(world.x[i2] - world.x[p], world.y[i2] - world.y[p]) - world.rad[p] - world.rad[i2]
		);
		assert(gap >= flux.SAFE_CLEARANCE - 1e-6, `grid: pair spawned too close to player: ${gap}`);
	}
};

const gridInit = universeRgb();
let peakQuarks = 0;
let maxRgbErr = 0;
for (let s = 0; s < 3000; s++) {
	engine.step(world, DT);
	world.step(DT);
	flux.step(world, DT);
	let liveQ = 0;
	for (let q = 0; q < flux.MAX_QUARKS; q++) if (flux.qalive[q]) liveQ++;
	if (liveQ > peakQuarks) peakQuarks = liveQ;
	if ((s & 63) === 63 || s === 2999) {
		const cur = universeRgb();
		const err = Math.max(Math.abs(cur.r - gridInit.r), Math.abs(cur.g - gridInit.g), Math.abs(cur.b - gridInit.b));
		if (err > maxRgbErr) maxRgbErr = err;
	}
}
assert(peakQuarks >= 12, `grid: expected energetic quark shower, got peakQuarks=${peakQuarks}`);
assert(spawnedPairs >= 2, `grid: expected delayed pair nucleations, got ${spawnedPairs}`);
assert(maxRgbErr < 1e-9, `grid: closed-universe RGB drift exceeded 1e-9: ${maxRgbErr}`);
console.log(`plan=0.5.0 mode=grid rgb_err=${maxRgbErr.toExponential(2)} peak_quarks=${peakQuarks} nucleations=${spawnedPairs} status=ok`);

// ---- ring mode ----
world.reset(2400, 1600);
flux.reset(2400, 1600, 0xbeef);
flux.setRingMode(true);
world.onAnnihilate = flux.onAnnihilate;
world.onDust = flux.onExhaust;
engine.onExhaust = flux.onExhaust;

world.playerIdx = world.spawn(1200, 800, 0, 0, 50, 40, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = 0;
engine.burnRate = 4.0;
seedCollidersDense();

let ringSpawned = 0;
let minPlayerGap = Infinity;
flux.onPairSpawn = (i1, i2) => {
	ringSpawned++;
	const p = world.playerIdx;
	if (world.alive[p]) {
		const gap = Math.min(
			Math.hypot(world.x[i1] - world.x[p], world.y[i1] - world.y[p]) - world.rad[p] - world.rad[i1],
			Math.hypot(world.x[i2] - world.x[p], world.y[i2] - world.y[p]) - world.rad[p] - world.rad[i2]
		);
		if (gap < minPlayerGap) minPlayerGap = gap;
	}
};

const ringInit = universeRgb();
let peakNebulae = 0;
let peakRingQuarks = 0;
let ringRgbErr = 0;
for (let s = 0; s < 6000; s++) {
	engine.step(world, DT);
	world.step(DT);
	flux.step(world, DT);
	let liveN = 0;
	let ringQ = 0;
	for (let n = 0; n < flux.MAX_NEBULAE; n++) if (flux.nalive[n]) liveN++;
	for (let q = 0; q < flux.MAX_QUARKS; q++) {
		if (flux.qalive[q] && flux.qstate[q] === flux.QS_RING) ringQ++;
	}
	if (liveN > peakNebulae) peakNebulae = liveN;
	if (ringQ > peakRingQuarks) peakRingQuarks = ringQ;
	if ((s & 63) === 63 || s === 5999) {
		const cur = universeRgb();
		const err = Math.max(Math.abs(cur.r - ringInit.r), Math.abs(cur.g - ringInit.g), Math.abs(cur.b - ringInit.b));
		if (err > ringRgbErr) ringRgbErr = err;
	}
}
assert(peakNebulae >= 2, `ring: expected nebulas to form, got peakNebulae=${peakNebulae}`);
assert(peakRingQuarks >= 3, `ring: expected quarks to seat on rings, got peakRingQuarks=${peakRingQuarks}`);
assert(ringSpawned >= 2, `ring: expected overlap condensation within 6000 steps, got ${ringSpawned}`);
assert(ringRgbErr < 1e-9, `ring: closed-universe RGB drift exceeded 1e-9: ${ringRgbErr}`);
assert(minPlayerGap >= flux.SAFE_CLEARANCE - 1e-6, `ring: condensation spawned too close to player: ${minPlayerGap}`);
console.log(`plan=0.5.0 mode=ring rgb_err=${ringRgbErr.toExponential(2)} peak_nebulae=${peakNebulae} peak_ring_quarks=${peakRingQuarks} condensations=${ringSpawned} min_player_gap=${minPlayerGap.toFixed(1)} status=ok`);
