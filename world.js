// owns: arena geometry, circle SoA pool, inertial motion, zone-based polarity, continuous overlap collisions
// edit for: circle physics, wall bounce, absorption and annihilation rules, symbol and color zone rules

const MAX_CIRCLES = 256;
const SYM_NONE = 0;
const SYM_PLUS = 1;
const SYM_MINUS = 2;
const SYM_UP = 3;
const SYM_DOWN = 4;
const SYM_RED = 5;
const SYM_BLUE = 6;

// -1 at index 0 guarantees two SYM_NONE circles never match as opposites
const OPPOSITE = Int8Array.of(-1, 2, 1, 4, 3, 6, 5);
// Left-half color regime: dominant channel picks the symbol, G is neutral
const COLOR_SYM = Uint8Array.of(SYM_RED, SYM_NONE, SYM_BLUE);
// Zone C hue wheel: four 90° sectors centered on the R/G/C/M primaries carry the zone-A symbol set,
// so complementary hues (R↔C, G↔M) land on opposite glyphs and the drawn symbol predicts the reaction.
// Indexed by hueSector() + 1: slot 0 is the inert (low-saturation) SYM_NONE
const HUE_SECTOR_SYM = Uint8Array.of(SYM_NONE, SYM_PLUS, SYM_UP, SYM_MINUS, SYM_DOWN);

const ZONE_A = 0;
const ZONE_B = 1;
const ZONE_C = 2;
// Zone D is not a region: low sustained density (quark field plus one halo unit per nearby
// circle) overrides whichever geometric zone lies under it
const ZONE_D = 3;
const REL_INERT = -2;
const REL_OPPOSITE = -1;
const REL_OWN = 0;
const REL_FIRST = 1;
const REL_SECOND = 2;
const REL_NEUTRAL = 3;
const HUE_SAT_MIN = 0.15;

const MIN_MASS = 0.05;
const RAD_SCALE = 4.2;
const ABSORB_RATE = 0.95;
const ANNIHILATE_RATE = 1.15;
const MIN_DRAIN = 2.0;
const SIZZLE_SPEED = 28;

const world = {
	MAX_CIRCLES,
	SYM_NONE,
	SYM_PLUS,
	SYM_MINUS,
	SYM_UP,
	SYM_DOWN,
	SYM_RED,
	SYM_BLUE,
	OPPOSITE,
	ZONE_A, ZONE_B, ZONE_C, ZONE_D, REL_INERT, REL_OPPOSITE, REL_OWN, REL_FIRST, REL_SECOND, REL_NEUTRAL, HUE_SAT_MIN, HUE_SECTOR_SYM,
	MIN_MASS,
	RAD_SCALE,
	arenaW: 2400,
	arenaH: 1600,
	playerIdx: 0,
	x: new Float64Array(MAX_CIRCLES),
	y: new Float64Array(MAX_CIRCLES),
	vx: new Float64Array(MAX_CIRCLES),
	vy: new Float64Array(MAX_CIRCLES),
	r: new Float64Array(MAX_CIRCLES),
	g: new Float64Array(MAX_CIRCLES),
	b: new Float64Array(MAX_CIRCLES),
	mass: new Float64Array(MAX_CIRCLES),
	rad: new Float64Array(MAX_CIRCLES),
	sym: new Uint8Array(MAX_CIRCLES),
	alive: new Uint8Array(MAX_CIRCLES),
	onAnnihilate() {},
	onDust() {},
	isDepleted() { return false; },
	reset: resetWorld,
	spawn: spawnCircle,
	syncCircle,
	clampInsideArena,
	dominantChannel,
	inColorHalf,
	zoneAt, ruleZoneAt, hueZoneRadius, colorHue, hueSector, relationIn, relationFor, firstWins,
	symIn, symFor,
	symOf,
	step: stepWorld
};

function dominantChannel(r, g, b) {
	return r >= g && r >= b ? 0 : g >= b ? 1 : 2;
}

function inColorHalf(x) {
	return x < world.arenaW * 0.5;
}

function hueZoneRadius() {
	return Math.min(world.arenaW, world.arenaH) * 0.2;
}

function zoneAt(x, y) {
	const dx = x - world.arenaW;
	const dy = y - world.arenaH * 0.5;
	const radius = hueZoneRadius();
	if (dx * dx + dy * dy <= radius * radius) return ZONE_C;
	return inColorHalf(x) ? ZONE_B : ZONE_A;
}

function colorHue(r, g, b) {
	const hi = Math.max(r, g, b);
	const lo = Math.min(r, g, b);
	const delta = hi - lo;
	if (hi <= 0 || delta / hi < HUE_SAT_MIN) return -1;
	let h = hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
	if (h < 0) h += 6;
	return h * 60;
}

// Sector index 0..3 for hues within ±45° of the R/G/C/M primaries, -1 for inert (low-saturation) colors
function hueSector(r, g, b) {
	const h = colorHue(r, g, b);
	return h < 0 ? -1 : ((h + 45) % 360) / 90 | 0;
}

// skip1/skip2 name the acting circles so a query never counts their own halos: the environment,
// not the matter an actor carries, decides whether it is depleted
function ruleZoneAt(x, y, skip1 = -1, skip2 = -1) {
	return world.isDepleted(x, y, skip1, skip2) ? ZONE_D : zoneAt(x, y);
}

function relationIn(zone, r1, g1, b1, sym1, r2, g2, b2, sym2) {
	if (zone === ZONE_D) return REL_NEUTRAL;
	if (zone === ZONE_C) {
		const s1 = hueSector(r1, g1, b1);
		const s2 = hueSector(r2, g2, b2);
		if (s1 < 0 || s2 < 0) return REL_INERT;
		const d = (s1 - s2 + 4) % 4;
		return d === 0 ? REL_OWN : d === 2 ? REL_OPPOSITE : REL_NEUTRAL;
	}
	const a = symIn(zone, r1, g1, b1, sym1);
	const b = symIn(zone, r2, g2, b2, sym2);
	if (OPPOSITE[a] === b) return REL_OPPOSITE;
	if (a === b && a !== SYM_NONE) return REL_OWN;
	if (a !== SYM_NONE && b === SYM_NONE) return REL_FIRST;
	if (a === SYM_NONE && b !== SYM_NONE) return REL_SECOND;
	return REL_NEUTRAL;
}

function relationFor(r1, g1, b1, sym1, r2, g2, b2, sym2, x, y, skip1 = -1, skip2 = -1) {
	return relationIn(ruleZoneAt(x, y, skip1, skip2), r1, g1, b1, sym1, r2, g2, b2, sym2);
}

function firstWins(rel, firstMass, secondMass, firstPlayer, secondPlayer) {
	if (rel === REL_FIRST) return true;
	if (rel === REL_SECOND) return false;
	if (rel === REL_OWN) {
		if (firstPlayer) return true;
		if (secondPlayer) return false;
	}
	return firstMass >= secondMass;
}

function symIn(zone, r, g, b, sym) {
	if (zone === ZONE_C) return HUE_SECTOR_SYM[hueSector(r, g, b) + 1];
	return zone === ZONE_B ? COLOR_SYM[dominantChannel(r, g, b)] : sym;
}

function symFor(r, g, b, sym, x, y) {
	return symIn(zoneAt(x, y), r, g, b, sym);
}

function symOf(i, x, y) {
	return symFor(world.r[i], world.g[i], world.b[i], world.sym[i], x, y);
}

function resetWorld(w = 2400, h = 1600) {
	world.arenaW = w;
	world.arenaH = h;
	world.playerIdx = 0;
	world.alive.fill(0);
	world.mass.fill(0);
	world.rad.fill(0);
}

function findFreeSlot(preferred) {
	if (preferred >= 0 && preferred < MAX_CIRCLES && !world.alive[preferred]) return preferred;
	for (let i = 0; i < MAX_CIRCLES; i++) {
		if (!world.alive[i]) return i;
	}
	return -1;
}

function spawnCircle(x, y, vx, vy, r, g, b, sym, preferred = -1) {
	if (r + g + b < MIN_MASS) return -1;
	const i = findFreeSlot(preferred);
	if (i < 0) return -1;
	world.x[i] = x;
	world.y[i] = y;
	world.vx[i] = vx;
	world.vy[i] = vy;
	world.r[i] = r;
	world.g[i] = g;
	world.b[i] = b;
	world.sym[i] = sym;
	world.alive[i] = 1;
	syncCircle(i);
	clampInsideArena(i);
	return i;
}

function syncCircle(i) {
	const m = world.r[i] + world.g[i] + world.b[i];
	if (m >= MIN_MASS) {
		world.mass[i] = m;
		world.rad[i] = RAD_SCALE * Math.sqrt(m);
		return m;
	}
	if (m > 0) world.onDust(world.x[i], world.y[i], world.r[i], world.g[i], world.b[i]);
	world.r[i] = 0;
	world.g[i] = 0;
	world.b[i] = 0;
	world.mass[i] = 0;
	world.rad[i] = 0;
	world.alive[i] = 0;
	return 0;
}

function clampInsideArena(i) {
	const rad = world.rad[i];
	const maxX = world.arenaW - rad;
	const maxY = world.arenaH - rad;
	if (world.x[i] < rad) world.x[i] = rad;
	else if (world.x[i] > maxX) world.x[i] = maxX;
	if (world.y[i] < rad) world.y[i] = rad;
	else if (world.y[i] > maxY) world.y[i] = maxY;
}

function bounceWalls(i) {
	const rad = world.rad[i];
	const maxX = world.arenaW - rad;
	const maxY = world.arenaH - rad;
	// Flip velocity only when moving into the wall so circles growing near a wall never reverse inward
	if (world.x[i] < rad) {
		world.x[i] = Math.min(maxX, 2 * rad - world.x[i]);
		if (world.vx[i] < 0) world.vx[i] = -world.vx[i];
	} else if (world.x[i] > maxX) {
		world.x[i] = Math.max(rad, 2 * maxX - world.x[i]);
		if (world.vx[i] > 0) world.vx[i] = -world.vx[i];
	}
	if (world.y[i] < rad) {
		world.y[i] = Math.min(maxY, 2 * rad - world.y[i]);
		if (world.vy[i] < 0) world.vy[i] = -world.vy[i];
	} else if (world.y[i] > maxY) {
		world.y[i] = Math.max(rad, 2 * maxY - world.y[i]);
		if (world.vy[i] > 0) world.vy[i] = -world.vy[i];
	}
}

function resolveAbsorption(i, j, rel, pen, dt) {
	const win = firstWins(rel, world.mass[i], world.mass[j], i === world.playerIdx, j === world.playerIdx) ? i : j;
	const lose = win === i ? j : i;
	const mLose = world.mass[lose];
	const mWin = world.mass[win];
	let dm = ABSORB_RATE * (pen * Math.sqrt(mLose) + MIN_DRAIN) * dt;
	// Snap sub-threshold tail so final mass and momentum transfer without loss
	const full = mLose - dm < MIN_MASS;
	if (full) dm = mLose;
	const f = dm / mLose;
	const dr = full ? world.r[lose] : world.r[lose] * f;
	const dg = full ? world.g[lose] : world.g[lose] * f;
	const db = full ? world.b[lose] : world.b[lose] * f;
	world.r[win] += dr;
	world.g[win] += dg;
	world.b[win] += db;
	world.r[lose] = full ? 0 : world.r[lose] - dr;
	world.g[lose] = full ? 0 : world.g[lose] - dg;
	world.b[lose] = full ? 0 : world.b[lose] - db;
	const mNext = mWin + dm;
	world.vx[win] = (mWin * world.vx[win] + dm * world.vx[lose]) / mNext;
	world.vy[win] = (mWin * world.vy[win] + dm * world.vy[lose]) / mNext;
	syncCircle(win);
	syncCircle(lose);
	clampInsideArena(win);
}

function bounceDisjointPair(i, j, nx, ny, pen) {
	const invI = 1 / world.mass[i];
	const invJ = 1 / world.mass[j];
	const invSum = invI + invJ;
	world.x[i] -= nx * pen * (invI / invSum);
	world.y[i] -= ny * pen * (invI / invSum);
	world.x[j] += nx * pen * (invJ / invSum);
	world.y[j] += ny * pen * (invJ / invSum);
	const rvn = (world.vx[j] - world.vx[i]) * nx + (world.vy[j] - world.vy[i]) * ny;
	if (rvn < 0) {
		const imp = -(2 * rvn) / invSum;
		world.vx[i] -= nx * imp * invI;
		world.vy[i] -= ny * imp * invI;
		world.vx[j] += nx * imp * invJ;
		world.vy[j] += ny * imp * invJ;
	}
	clampInsideArena(i);
	clampInsideArena(j);
}

function resolveAnnihilation(i, j, nx, ny, pen, dt) {
	const sr = Math.min(world.r[i], world.r[j]);
	const sg = Math.min(world.g[i], world.g[j]);
	const sb = Math.min(world.b[i], world.b[j]);
	const sTot = sr + sg + sb;
	if (sTot <= 0) {
		bounceDisjointPair(i, j, nx, ny, pen);
		return;
	}
	let ds = ANNIHILATE_RATE * (pen * Math.sqrt(sTot) + MIN_DRAIN) * dt;
	const full = sTot - ds < MIN_MASS;
	if (full) ds = sTot;
	const k = ds / sTot;
	const dr = full ? sr : sr * k;
	const dg = full ? sg : sg * k;
	const db = full ? sb : sb * k;
	world.r[i] = Math.max(0, world.r[i] - dr);
	world.g[i] = Math.max(0, world.g[i] - dg);
	world.b[i] = Math.max(0, world.b[i] - db);
	world.r[j] = Math.max(0, world.r[j] - dr);
	world.g[j] = Math.max(0, world.g[j] - dg);
	world.b[j] = Math.max(0, world.b[j] - db);
	const cx = 0.5 * (world.x[i] + world.rad[i] * nx + world.x[j] - world.rad[j] * nx);
	const cy = 0.5 * (world.y[i] + world.rad[i] * ny + world.y[j] - world.rad[j] * ny);
	const vAvgX = 0.5 * (world.vx[i] + world.vx[j]);
	const vAvgY = 0.5 * (world.vy[i] + world.vy[j]);
	const mi = syncCircle(i);
	const mj = syncCircle(j);
	// Paired recoil requires both circles alive so momentum stays balanced
	if (mi > 0 && mj > 0) {
		const jAnn = SIZZLE_SPEED * (dr + dg + db);
		world.vx[i] -= nx * (jAnn / mi);
		world.vy[i] -= ny * (jAnn / mi);
		world.vx[j] += nx * (jAnn / mj);
		world.vy[j] += ny * (jAnn / mj);
	}
	world.onAnnihilate(cx, cy, nx, ny, vAvgX, vAvgY, 2 * dr, 2 * dg, 2 * db);
}

function stepWorld(dt) {
	for (let i = 0; i < MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		world.x[i] += world.vx[i] * dt;
		world.y[i] += world.vy[i] * dt;
		bounceWalls(i);
	}
	for (let i = 0; i < MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		for (let j = i + 1; j < MAX_CIRCLES; j++) {
			if (!world.alive[j] || !world.alive[i]) continue;
			const dx = world.x[j] - world.x[i];
			const dy = world.y[j] - world.y[i];
			const rSum = world.rad[i] + world.rad[j];
			const d2 = dx * dx + dy * dy;
			if (d2 >= rSum * rSum) continue;
			const d = Math.sqrt(d2);
			const nx = d > 1e-6 ? dx / d : 1;
			const ny = d > 1e-6 ? dy / d : 0;
			const pen = rSum - d;
			// A single contact point decides the rule even when circles straddle a boundary.
			const cx = world.x[i] + nx * (world.rad[i] - pen * 0.5);
			const cy = world.y[i] + ny * (world.rad[i] - pen * 0.5);
			const rel = relationFor(world.r[i], world.g[i], world.b[i], world.sym[i], world.r[j], world.g[j], world.b[j], world.sym[j], cx, cy, i, j);
			if (rel === REL_INERT) bounceDisjointPair(i, j, nx, ny, pen);
			else if (rel === REL_OPPOSITE) resolveAnnihilation(i, j, nx, ny, pen, dt);
			else resolveAbsorption(i, j, rel, pen, dt);
		}
	}
}

if (typeof module !== 'undefined') module.exports = world;
