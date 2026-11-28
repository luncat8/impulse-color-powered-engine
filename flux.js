// owns: annihilation color quarks, generator exhaust vapor, 2D vacuum flux grid, background noise seeding, self-condensation, and chromatic pair nucleation
// edit for: quark cooling/speed, noise and condensation rates, clearance rules, pair production split

const MAX_QUARKS = 384;
const GRID_W = 16;
const GRID_H = 12;
const GRID_CELLS = GRID_W * GRID_H;

const QUARK_MIN = 0.55;
const QUARK_PACKET = 1.1;
const QUARK_SPEED_MIN = 220;
const QUARK_SPEED_SPAN = 140;
const QUARK_COOL_RATE = 0.55;
const QUARK_DRAG = 0.5;
const VAPOR_SPEED = 30;
const VAPOR_HEAT = 0.35;

const DIFFUSE_RATE = 0.025;
const CONDENSE_RATE = 0.38;
const CLEAR_PUSH_RATE = 0.55;
const NUCLEATE_DELAY = 1.8;
const NOISE_SEED_MULT = 60;
const SAFE_CLEARANCE = 150;
const NPC_CLEARANCE = 55;
const PAIR_DRIFT_SPEED = 24;

const DIPOLE_W = Float64Array.of(
	0.72, 0.28, 0.50,
	0.50, 0.72, 0.28,
	0.28, 0.50, 0.72
);

const qx = new Float64Array(MAX_QUARKS);
const qy = new Float64Array(MAX_QUARKS);
const qvx = new Float64Array(MAX_QUARKS);
const qvy = new Float64Array(MAX_QUARKS);
const qr = new Float64Array(MAX_QUARKS);
const qg = new Float64Array(MAX_QUARKS);
const qb = new Float64Array(MAX_QUARKS);
const qheat = new Float64Array(MAX_QUARKS);
const qalive = new Uint8Array(MAX_QUARKS);

const nseR = new Float64Array(GRID_CELLS);
const nseG = new Float64Array(GRID_CELLS);
const nseB = new Float64Array(GRID_CELLS);
const fr = new Float64Array(GRID_CELLS);
const fg = new Float64Array(GRID_CELLS);
const fb = new Float64Array(GRID_CELLS);
const dfr = new Float64Array(GRID_CELLS);
const dfg = new Float64Array(GRID_CELLS);
const dfb = new Float64Array(GRID_CELLS);
const nucTimer = new Float64Array(GRID_CELLS);
const nucPair = new Uint8Array(GRID_CELLS);
const cellClear = new Uint8Array(GRID_CELLS);

let jetSeq = 0;

const flux = {
	MAX_QUARKS,
	GRID_W,
	GRID_H,
	GRID_CELLS,
	NUCLEATE_MASS: 10,
	NUCLEATE_DELAY,
	SAFE_CLEARANCE,
	noiseRate: 0.008,
	noiseInR: 0,
	noiseInG: 0,
	noiseInB: 0,
	arenaW: 2400,
	arenaH: 1600,
	resR: 0,
	resG: 0,
	resB: 0,
	nucleations: 0,
	qx, qy, qvx, qvy, qr, qg, qb, qheat, qalive,
	fr, fg, fb, nucTimer, nucPair,
	onPairSpawn: null,
	reset: resetFlux,
	onAnnihilate: handleAnnihilate,
	onExhaust: handleExhaust,
	step: stepFlux
};

function resetFlux(arenaW = 2400, arenaH = 1600) {
	flux.arenaW = arenaW;
	flux.arenaH = arenaH;
	flux.resR = 0;
	flux.resG = 0;
	flux.resB = 0;
	flux.nucleations = 0;
	flux.noiseInR = 0;
	flux.noiseInG = 0;
	flux.noiseInB = 0;
	qalive.fill(0);
	qr.fill(0);
	qg.fill(0);
	qb.fill(0);
	qheat.fill(0);
	fr.fill(0);
	fg.fill(0);
	fb.fill(0);
	nucTimer.fill(0);
	nucPair.fill(0);
	seedNoise();
}

function noiseHash(gx, gy, k) {
	let h = Math.imul(gx + 1, 0x2545f491) ^ Math.imul(gy + 1, 0x9e3779b9) ^ Math.imul(k + 1, 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Static per-cell deposit rates: hash picks where nebulae form, a second mix picks each quark's tint
function seedNoise() {
	for (let c = 0; c < GRID_CELLS; c++) {
		const gx = c % GRID_W;
		const gy = (c / GRID_W) | 0;
		const isSeed = noiseHash(gx, gy, 4) > 0.95;
		const amp = (0.15 + 0.85 * noiseHash(gx, gy, 0)) * (isSeed ? NOISE_SEED_MULT : 1);
		const wr = noiseHash(gx, gy, 1) + 0.05;
		const wg = noiseHash(gx, gy, 2) + 0.05;
		const wb = noiseHash(gx, gy, 3) + 0.05;
		const wSum = wr + wg + wb;
		nseR[c] = amp * wr / wSum;
		nseG[c] = amp * wg / wSum;
		nseB[c] = amp * wb / wSum;
	}
}

function stepBackgroundNoise(dt) {
	const amt = flux.noiseRate * dt;
	if (amt <= 0) return;
	for (let c = 0; c < GRID_CELLS; c++) {
		const dr = nseR[c] * amt;
		const dg = nseG[c] * amt;
		const db = nseB[c] * amt;
		fr[c] += dr;
		fg[c] += dg;
		fb[c] += db;
		flux.noiseInR += dr;
		flux.noiseInG += dg;
		flux.noiseInB += db;
	}
}

function cellIndexAt(x, y) {
	let gx = ((x / flux.arenaW) * GRID_W) | 0;
	let gy = ((y / flux.arenaH) * GRID_H) | 0;
	if (gx < 0) gx = 0;
	else if (gx >= GRID_W) gx = GRID_W - 1;
	if (gy < 0) gy = 0;
	else if (gy >= GRID_H) gy = GRID_H - 1;
	return gy * GRID_W + gx;
}

function depositAtWorld(x, y, dr, dg, db) {
	if (dr <= 0 && dg <= 0 && db <= 0) return;
	const c = cellIndexAt(x, y);
	fr[c] += dr;
	fg[c] += dg;
	fb[c] += db;
}

function findFreeQuark() {
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) return i;
	}
	return -1;
}

function placeQuark(i, x, y, vx, vy, cr, cg, cb, heat) {
	qx[i] = x < 1 ? 1 : x > flux.arenaW - 1 ? flux.arenaW - 1 : x;
	qy[i] = y < 1 ? 1 : y > flux.arenaH - 1 ? flux.arenaH - 1 : y;
	qvx[i] = vx;
	qvy[i] = vy;
	qr[i] = cr;
	qg[i] = cg;
	qb[i] = cb;
	qheat[i] = heat;
	qalive[i] = 1;
}

function spawnQuark(x, y, nx, ny, vAvgX, vAvgY, cr, cg, cb) {
	const i = findFreeQuark();
	if (i < 0) {
		depositAtWorld(x, y, cr, cg, cb);
		return;
	}
	jetSeq = (jetSeq + 1) | 0;
	const side = (jetSeq & 1) ? 1 : -1;
	const spread = (((jetSeq * 0.6180339887) % 1) - 0.5) * 1.15;
	const baseAng = Math.atan2(nx * side, -ny * side) + spread;
	const spd = QUARK_SPEED_MIN + ((jetSeq * 0.3819660113) % 1) * QUARK_SPEED_SPAN;
	placeQuark(i, x, y, vAvgX + Math.cos(baseAng) * spd, vAvgY + Math.sin(baseAng) * spd, cr, cg, cb, 1.0);
}

// Burnt ship matter vents as slow cool vapor quarks instead of dropping straight into the grid
function handleExhaust(x, y, dr, dg, db) {
	if (dr <= 0 && dg <= 0 && db <= 0) return;
	const i = findFreeQuark();
	if (i < 0) {
		depositAtWorld(x, y, dr, dg, db);
		return;
	}
	jetSeq = (jetSeq + 1) | 0;
	const ang = ((jetSeq * 0.6180339887) % 1) * Math.PI * 2;
	const spd = VAPOR_SPEED * (0.5 + ((jetSeq * 0.3819660113) % 1));
	placeQuark(i, x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, dr, dg, db, VAPOR_HEAT);
}

function emitChannelQuarks(chan, cx, cy, nx, ny, vAvgX, vAvgY) {
	const avail = chan === 0 ? flux.resR : chan === 1 ? flux.resG : flux.resB;
	if (avail < QUARK_MIN) return;
	const n = Math.min(4, Math.max(1, (avail / QUARK_PACKET) | 0));
	const stepAmt = avail / n;
	let rem = avail;
	for (let k = 0; k < n; k++) {
		const amt = k === n - 1 ? rem : stepAmt;
		rem -= amt;
		if (chan === 0) spawnQuark(cx, cy, nx, ny, vAvgX, vAvgY, amt, 0, 0);
		else if (chan === 1) spawnQuark(cx, cy, nx, ny, vAvgX, vAvgY, 0, amt, 0);
		else spawnQuark(cx, cy, nx, ny, vAvgX, vAvgY, 0, 0, amt);
	}
	if (chan === 0) flux.resR = 0;
	else if (chan === 1) flux.resG = 0;
	else flux.resB = 0;
}

function handleAnnihilate(cx, cy, nx, ny, vAvgX, vAvgY, totR, totG, totB) {
	flux.resR += totR;
	flux.resG += totG;
	flux.resB += totB;
	emitChannelQuarks(0, cx, cy, nx, ny, vAvgX, vAvgY);
	emitChannelQuarks(1, cx, cy, nx, ny, vAvgX, vAvgY);
	emitChannelQuarks(2, cx, cy, nx, ny, vAvgX, vAvgY);
}

function stepQuarks(dt) {
	const aw = flux.arenaW;
	const ah = flux.arenaH;
	const damp = Math.max(0, 1 - QUARK_DRAG * dt);
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) continue;
		qx[i] += qvx[i] * dt;
		qy[i] += qvy[i] * dt;
		if (qx[i] < 0) {
			qx[i] = -qx[i];
			if (qvx[i] < 0) qvx[i] = -qvx[i];
		} else if (qx[i] > aw) {
			qx[i] = 2 * aw - qx[i];
			if (qvx[i] > 0) qvx[i] = -qvx[i];
		}
		if (qy[i] < 0) {
			qy[i] = -qy[i];
			if (qvy[i] < 0) qvy[i] = -qvy[i];
		} else if (qy[i] > ah) {
			qy[i] = 2 * ah - qy[i];
			if (qvy[i] > 0) qvy[i] = -qvy[i];
		}
		qvx[i] *= damp;
		qvy[i] *= damp;
		qheat[i] -= QUARK_COOL_RATE * dt;
		if (qheat[i] > 0) continue;
		depositAtWorld(qx[i], qy[i], qr[i], qg[i], qb[i]);
		qr[i] = 0;
		qg[i] = 0;
		qb[i] = 0;
		qheat[i] = 0;
		qalive[i] = 0;
	}
}

function updateCellClearance(w) {
	const cellW = flux.arenaW / GRID_W;
	const cellH = flux.arenaH / GRID_H;
	const p = w.playerIdx;
	for (let gy = 0; gy < GRID_H; gy++) {
		const cy = (gy + 0.5) * cellH;
		for (let gx = 0; gx < GRID_W; gx++) {
			const cx = (gx + 0.5) * cellW;
			const c = gy * GRID_W + gx;
			let clear = 1;
			for (let i = 0; i < w.MAX_CIRCLES; i++) {
				if (!w.alive[i]) continue;
				// +40 pad guarantees both offset pair twins spawn >= SAFE_CLEARANCE from player surface
				const minGap = i === p ? SAFE_CLEARANCE + 40 : NPC_CLEARANCE;
				const need = w.rad[i] + minGap;
				const dx = cx - w.x[i];
				const dy = cy - w.y[i];
				if (dx * dx + dy * dy < need * need) {
					clear = 0;
					break;
				}
			}
			cellClear[c] = clear;
		}
	}
}

function exchangeEdge(a, b, dt) {
	const ma = fr[a] + fg[a] + fb[a];
	const mb = fr[b] + fg[b] + fb[b];
	if (ma + mb <= 1e-9) return;

	const diff = DIFFUSE_RATE * dt;
	const drDiff = (fr[a] - fr[b]) * diff;
	const dgDiff = (fg[a] - fg[b]) * diff;
	const dbDiff = (fb[a] - fb[b]) * diff;
	dfr[a] -= drDiff; dfr[b] += drDiff;
	dfg[a] -= dgDiff; dfg[b] += dgDiff;
	dfb[a] -= dbDiff; dfb[b] += dbDiff;

	let lo = -1;
	let hi = -1;
	let rate = 0;
	if (cellClear[a] !== cellClear[b]) {
		lo = cellClear[a] ? b : a;
		hi = cellClear[a] ? a : b;
		rate = CLEAR_PUSH_RATE * dt;
	} else if (cellClear[a] && ma + mb > 1.2 && Math.max(ma, mb) < flux.NUCLEATE_MASS * 1.35) {
		lo = ma <= mb ? a : b;
		hi = lo === a ? b : a;
		const mHi = lo === a ? mb : ma;
		rate = CONDENSE_RATE * dt * (mHi / (ma + mb + 1));
	}
	if (lo < 0) return;

	// Cap per-edge fraction <= 0.04 so 4-neighbor sum never drives any channel negative
	const f = rate < 0.04 ? rate : 0.04;
	const cr = fr[lo] * f;
	const cg = fg[lo] * f;
	const cb = fb[lo] * f;
	dfr[lo] -= cr; dfr[hi] += cr;
	dfg[lo] -= cg; dfg[hi] += cg;
	dfb[lo] -= cb; dfb[hi] += cb;
}

function stepFluxTransport(dt) {
	dfr.fill(0);
	dfg.fill(0);
	dfb.fill(0);
	for (let gy = 0; gy < GRID_H; gy++) {
		const row = gy * GRID_W;
		for (let gx = 0; gx < GRID_W; gx++) {
			const c = row + gx;
			if (gx + 1 < GRID_W) exchangeEdge(c, c + 1, dt);
			if (gy + 1 < GRID_H) exchangeEdge(c, c + GRID_W, dt);
		}
	}
	for (let c = 0; c < GRID_CELLS; c++) {
		fr[c] += dfr[c];
		fg[c] += dfg[c];
		fb[c] += dfb[c];
	}
}

function countFreeCircleSlots(w) {
	let free = 0;
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) free++;
	}
	return free;
}

function spawnNucleatedPair(w, c) {
	const cellW = flux.arenaW / GRID_W;
	const cellH = flux.arenaH / GRID_H;
	const gx = c % GRID_W;
	const gy = (c / GRID_W) | 0;
	const cx = (gx + 0.5) * cellW;
	const cy = (gy + 0.5) * cellH;

	const R0 = fr[c];
	const G0 = fg[c];
	const B0 = fb[c];
	const base = ((c + flux.nucleations) % 3) * 3;
	const r1 = R0 * DIPOLE_W[base];
	const g1 = G0 * DIPOLE_W[base + 1];
	const b1 = B0 * DIPOLE_W[base + 2];
	const r2 = R0 - r1;
	const g2 = G0 - g1;
	const b2 = B0 - b1;
	const m1 = r1 + g1 + b1;
	const m2 = r2 + g2 + b2;
	if (m1 < w.MIN_MASS || m2 < w.MIN_MASS) return false;

	const rad1 = w.RAD_SCALE * Math.sqrt(m1);
	const rad2 = w.RAD_SCALE * Math.sqrt(m2);
	const sep = rad1 + rad2 + 3.0;
	const ang = ((c * 0.6180339887 + flux.nucleations * 0.3819660113) % 1) * Math.PI * 2;
	const ax = Math.cos(ang);
	const ay = Math.sin(ang);
	const pMag = PAIR_DRIFT_SPEED * 0.5 * (m1 + m2);

	const symA = nucPair[c] === 0 ? w.SYM_PLUS : w.SYM_UP;
	const symB = nucPair[c] === 0 ? w.SYM_MINUS : w.SYM_DOWN;
	const i1 = w.spawn(cx + ax * sep * 0.5, cy + ay * sep * 0.5, ax * (pMag / m1), ay * (pMag / m1), r1, g1, b1, symA);
	if (i1 < 0) return false;
	const i2 = w.spawn(cx - ax * sep * 0.5, cy - ay * sep * 0.5, -ax * (pMag / m2), -ay * (pMag / m2), r2, g2, b2, symB);
	if (i2 < 0) {
		w.r[i1] = 0; w.g[i1] = 0; w.b[i1] = 0;
		w.syncCircle(i1);
		return false;
	}

	fr[c] = 0;
	fg[c] = 0;
	fb[c] = 0;
	nucTimer[c] = 0;
	flux.nucleations++;
	if (flux.onPairSpawn) flux.onPairSpawn(i1, i2, c);
	return true;
}

function stepNucleation(w, dt) {
	let freeSlots = countFreeCircleSlots(w);
	let massPM = 0;
	let massUD = 0;
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const s = w.sym[i];
		if (s === w.SYM_PLUS || s === w.SYM_MINUS) massPM += w.mass[i];
		else if (s === w.SYM_UP || s === w.SYM_DOWN) massUD += w.mass[i];
	}

	for (let c = 0; c < GRID_CELLS; c++) {
		const m = fr[c] + fg[c] + fb[c];
		if (m < flux.NUCLEATE_MASS || !cellClear[c] || freeSlots < 2) {
			if (nucTimer[c] > 0) nucTimer[c] = Math.max(0, nucTimer[c] - dt * 1.5);
			continue;
		}
		if (nucTimer[c] === 0) nucPair[c] = massPM <= massUD ? 0 : 1;
		nucTimer[c] += dt;
		if (nucTimer[c] < NUCLEATE_DELAY) continue;

		const totalSpawned = m;
		const pairKind = nucPair[c];
		if (spawnNucleatedPair(w, c)) {
			freeSlots -= 2;
			if (pairKind === 0) massPM += totalSpawned;
			else massUD += totalSpawned;
		}
	}
}

function stepFlux(w, dt) {
	flux.arenaW = w.arenaW;
	flux.arenaH = w.arenaH;
	stepBackgroundNoise(dt);
	stepQuarks(dt);
	updateCellClearance(w);
	stepFluxTransport(dt);
	stepNucleation(w, dt);
}

if (typeof module !== 'undefined') module.exports = flux;
