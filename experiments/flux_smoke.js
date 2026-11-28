// owns: L1 deterministic 3000-step closed-ecology verification of flux.js conservation and pair nucleation
// edit for: RGB budget across circles/quarks/reservoir/grid, pair neutrality, and player clearance checks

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
	return { r, g, b };
}

world.reset(2400, 1600);
flux.reset(2400, 1600);
world.onAnnihilate = flux.onAnnihilate;
world.onDust = flux.onExhaust;
engine.onExhaust = flux.onExhaust;

// Player parked safely near center with active generator burn
world.playerIdx = world.spawn(1200, 800, 0, 0, 50, 40, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = 0;
engine.burnRate = 3.5;

// Multiple colliding opposite pairs around the arena to drive annihilations -> quarks -> nebulae -> pairs
world.spawn(360, 340, 65, 0, 22, 18, 12, world.SYM_PLUS);
world.spawn(450, 340, -65, 0, 20, 22, 14, world.SYM_MINUS);

world.spawn(1950, 360, 55, 10, 14, 24, 22, world.SYM_UP);
world.spawn(2040, 375, -55, -10, 18, 20, 24, world.SYM_DOWN);

world.spawn(420, 1280, 60, -8, 26, 10, 20, world.SYM_PLUS);
world.spawn(510, 1268, -60, 8, 24, 14, 18, world.SYM_MINUS);

let spawnedPairs = 0;
let minPlayerGap = Infinity;
let maxPairMomErr = 0;

flux.onPairSpawn = (i1, i2) => {
	spawnedPairs++;
	assert(world.OPPOSITE[world.sym[i1]] === world.sym[i2], 'nucleated twins must be opposite symbols');
	const px = world.mass[i1] * world.vx[i1] + world.mass[i2] * world.vx[i2];
	const py = world.mass[i1] * world.vy[i1] + world.mass[i2] * world.vy[i2];
	const pErr = Math.hypot(px, py);
	if (pErr > maxPairMomErr) maxPairMomErr = pErr;
	assert(pErr < 1e-9, `pair production violated zero momentum: ${pErr}`);

	const p = world.playerIdx;
	if (world.alive[p]) {
		const gap1 = Math.hypot(world.x[i1] - world.x[p], world.y[i1] - world.y[p]) - world.rad[p] - world.rad[i1];
		const gap2 = Math.hypot(world.x[i2] - world.x[p], world.y[i2] - world.y[p]) - world.rad[p] - world.rad[i2];
		minPlayerGap = Math.min(minPlayerGap, gap1, gap2);
		assert(minPlayerGap >= flux.SAFE_CLEARANCE - 1e-6, `pair spawned too close to player: ${minPlayerGap}`);
	}
};

const initRgb = universeRgb();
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
		const err = Math.max(
			Math.abs(cur.r - initRgb.r),
			Math.abs(cur.g - initRgb.g),
			Math.abs(cur.b - initRgb.b)
		);
		if (err > maxRgbErr) maxRgbErr = err;
	}
}

assert(peakQuarks >= 12, `expected energetic quark shower during annihilations, got peakQuarks=${peakQuarks}`);
assert(spawnedPairs >= 2, `expected delayed pair nucleations within 3000 steps, got ${spawnedPairs}`);
assert(maxRgbErr < 1e-9, `closed-universe RGB drift exceeded 1e-9: ${maxRgbErr}`);

console.log(`plan=0.4.0 rgb_err=${maxRgbErr.toExponential(2)} peak_quarks=${peakQuarks} nucleations=${spawnedPairs} min_player_gap=${minPlayerGap.toFixed(1)} pair_mom_err=${maxPairMomErr.toExponential(2)} status=ok`);
