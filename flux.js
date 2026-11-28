// owns: annihilation color quarks, generator exhaust vapor, 2D vacuum flux grid, background noise seeding, grid self-condensation, and ring-nebula condensation (seeking quarks, rotating capture rings, overlap density boost)
// edit for: quark cooling/speed, noise and condensation rates, clearance rules, pair production split, ring capture and rotation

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

const MAX_NEBULAE = 16;
const NEBULA_RING_R = 62;
const NEBULA_SEEK_R = 560;
const NEBULA_CAPTURE_K = 1.35;
const NEBULA_MAX_PARTS = 28;
const ACCEPT_BASE = 0.62;
const SEEK_LIFE = 2.5;
const CAPTURE_LIFE = 1.0;
const SEEK_TURN = 2.8;
const CAPTURE_TURN = 6.0;
const DRINK_FRAC = 0.9;
const OMEGA_MAX = 1.6;
const OMEGA_DRAG = 0.12;
const Q_FREE = 0;
const Q_SEEK = 1;
const Q_CAPTURE = 2;
const Q_RING = 3;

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
const seedFlag = new Uint8Array(GRID_CELLS);

const qState = new Uint8Array(MAX_QUARKS);
const qNeb = new Int16Array(MAX_QUARKS);
const qAngle = new Float64Array(MAX_QUARKS);
const qSlotR = new Float64Array(MAX_QUARKS);

const nebAlive = new Uint8Array(MAX_NEBULAE);
const nebX = new Float64Array(MAX_NEBULAE);
const nebY = new Float64Array(MAX_NEBULAE);
const nebAx = new Float64Array(MAX_NEBULAE);
const nebAy = new Float64Array(MAX_NEBULAE);
const nebPhase = new Float64Array(MAX_NEBULAE);
const nebRingR = new Float64Array(MAX_NEBULAE);
const nebAngle = new Float64Array(MAX_NEBULAE);
const nebOmega = new Float64Array(MAX_NEBULAE);
const nebMass = new Float64Array(MAX_NEBULAE);
const nebDom = new Uint8Array(MAX_NEBULAE);
const nebTintR = new Float64Array(MAX_NEBULAE);
const nebTintG = new Float64Array(MAX_NEBULAE);
const nebTintB = new Float64Array(MAX_NEBULAE);
const nebTimer = new Float64Array(MAX_NEBULAE);
const nebCool = new Float64Array(MAX_NEBULAE);
const nebOverlap = new Float64Array(MAX_NEBULAE);
const nebPartner = new Int16Array(MAX_NEBULAE);
const nebRipple = new Float64Array(MAX_NEBULAE);
const nebRippleAng = new Float64Array(MAX_NEBULAE);
const nebScale = new Float64Array(MAX_NEBULAE);
const nebCount = new Int16Array(MAX_NEBULAE);
const nebLastQ = new Int16Array(MAX_NEBULAE);
const nebCell = new Int16Array(MAX_NEBULAE);

let jetSeq = 0;

const flux = {
	MAX_QUARKS,
	GRID_W,
	GRID_H,
	GRID_CELLS,
	MAX_NEBULAE,
	NUCLEATE_MASS: 10,
	NUCLEATE_DELAY,
	SAFE_CLEARANCE,
	noiseRate: 0.008,
	ringMode: 0,
	randState: 0x51f15e,
	time: 0,
	noiseInR: 0,
	noiseInG: 0,
	noiseInB: 0,
	arenaW: 2400,
	arenaH: 1600,
	resR: 0,
	resG: 0,
	resB: 0,
	nucleations: 0,
	qx, qy, qvx, qvy, qr, qg, qb, qheat, qalive, qState, qNeb,
	fr, fg, fb, nucTimer, nucPair,
	nebAlive, nebX, nebY, nebRingR, nebAngle, nebMass, nebDom,
	nebTintR, nebTintG, nebTintB, nebTimer, nebOverlap, nebPartner,
	nebRipple, nebRippleAng, nebScale, nebCount,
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
	flux.randState = 0x51f15e;
	flux.time = 0;
	qalive.fill(0);
	qr.fill(0);
	qg.fill(0);
	qb.fill(0);
	qheat.fill(0);
	qState.fill(0);
	qNeb.fill(-1);
	fr.fill(0);
	fg.fill(0);
	fb.fill(0);
	nucTimer.fill(0);
	nucPair.fill(0);
	seedNoise();
	initNebulae();
}

function nextRand() {
	flux.randState = (Math.imul(flux.randState, 1664525) + 1013904223) | 0;
	return (flux.randState >>> 0) / 4294967296;
}

function domOf(r, g, b) {
	return r >= g && r >= b ? 0 : g >= b ? 1 : 2;
}

// Ring nebulae are promoted noise seeds: same hash, same cells, so grid and ring modes share one geography
function initNebulae() {
	nebAlive.fill(0);
	nebMass.fill(0);
	nebTimer.fill(0);
	nebCool.fill(0);
	nebOverlap.fill(0);
	nebPartner.fill(-1);
	nebRipple.fill(0);
	nebScale.fill(0);
	nebCount.fill(0);
	nebLastQ.fill(-1);
	nebOmega.fill(0);
	nebAngle.fill(0);
	const cellW = flux.arenaW / GRID_W;
	const cellH = flux.arenaH / GRID_H;
	let count = 0;
	for (let c = 0; c < GRID_CELLS && count < MAX_NEBULAE; c++) {
		if (!seedFlag[c]) continue;
		const gx = c % GRID_W;
		const gy = (c / GRID_W) | 0;
		const tSum = nseR[c] + nseG[c] + nseB[c];
		if (tSum <= 1e-9) continue;
		nebAlive[count] = 1;
		nebX[count] = (gx + 0.5) * cellW;
		nebY[count] = (gy + 0.5) * cellH;
		nebAx[count] = nebX[count];
		nebAy[count] = nebY[count];
		nebPhase[count] = noiseHash(gx, gy, 7) * Math.PI * 2;
		nebRingR[count] = NEBULA_RING_R;
		nebTintR[count] = nseR[c] / tSum;
		nebTintG[count] = nseG[c] / tSum;
		nebTintB[count] = nseB[c] / tSum;
		nebDom[count] = domOf(nebTintR[count], nebTintG[count], nebTintB[count]);
		nebCell[count] = c;
		count++;
	}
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
		seedFlag[c] = isSeed ? 1 : 0;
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
	qState[i] = Q_FREE;
	qNeb[i] = -1;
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

function killQuark(i) {
	depositAtWorld(qx[i], qy[i], qr[i], qg[i], qb[i]);
	qr[i] = 0;
	qg[i] = 0;
	qb[i] = 0;
	qheat[i] = 0;
	qalive[i] = 0;
	qState[i] = Q_FREE;
	qNeb[i] = -1;
}

function nebDriftVx(n) {
	return Math.cos(flux.time * 0.13 + nebPhase[n]) * 9 + (nebAx[n] - nebX[n]) * 0.05;
}

function nebDriftVy(n) {
	return Math.sin(flux.time * 0.11 + nebPhase[n] * 1.7) * 9 + (nebAy[n] - nebY[n]) * 0.05;
}

function nebPlayerClear(w, n) {
	const p = w.playerIdx;
	if (!w.alive[p]) return true;
	const dx = nebX[n] - w.x[p];
	const dy = nebY[n] - w.y[p];
	const need = w.rad[p] + SAFE_CLEARANCE + nebRingR[n];
	return dx * dx + dy * dy >= need * need;
}

// Cooled quarks look for the nearest same-color nebula; without one they fall back to the grid deposit
function trySeek(w, i) {
	const dom = domOf(qr[i], qg[i], qb[i]);
	let best = -1;
	let bestD2 = NEBULA_SEEK_R * NEBULA_SEEK_R;
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nebAlive[n] || nebDom[n] !== dom || nebCount[n] >= NEBULA_MAX_PARTS) continue;
		if (!nebPlayerClear(w, n)) continue;
		const dx = nebX[n] - qx[i];
		const dy = nebY[n] - qy[i];
		const d2 = dx * dx + dy * dy;
		if (d2 < bestD2) {
			bestD2 = d2;
			best = n;
		}
	}
	if (best < 0) return false;
	qState[i] = Q_SEEK;
	qNeb[i] = best;
	qheat[i] = SEEK_LIFE;
	return true;
}

function steerTo(i, tx, ty, turn, dt) {
	const dx = tx - qx[i];
	const dy = ty - qy[i];
	const d = Math.sqrt(dx * dx + dy * dy);
	if (d < 1e-6) return d;
	const spd = d * 1.4 < 90 ? 90 : d * 1.4 > 280 ? 280 : d * 1.4;
	const k = turn * dt < 1 ? turn * dt : 1;
	qvx[i] += (dx / d * spd - qvx[i]) * k;
	qvy[i] += (dy / d * spd - qvy[i]) * k;
	return d;
}

// Captured mass joins the ring and its tangential momentum spins the nebula; the ring keeps that spin until drag settles it
function becomeRing(i, n) {
	const m = qr[i] + qg[i] + qb[i];
	nebMass[n] += m;
	nebCount[n]++;
	nebLastQ[n] = i;
	const ang = nebAngle[n] + qAngle[i];
	const vt = -Math.sin(ang) * qvx[i] + Math.cos(ang) * qvy[i];
	const inertia = nebMass[n] * qSlotR[i] * qSlotR[i];
	let dw = inertia > 1e-6 ? m * vt * qSlotR[i] / inertia : 0;
	dw = dw < -0.45 ? -0.45 : dw > 0.45 ? 0.45 : dw;
	nebOmega[n] += dw;
	nebOmega[n] = nebOmega[n] < -OMEGA_MAX ? -OMEGA_MAX : nebOmega[n] > OMEGA_MAX ? OMEGA_MAX : nebOmega[n];
	qState[i] = Q_RING;
	qheat[i] = 1;
	qx[i] = nebX[n] + Math.cos(ang) * qSlotR[i];
	qy[i] = nebY[n] + Math.sin(ang) * qSlotR[i];
}

function rejectAtRim(i, n, entryAng) {
	const dx = qx[i] - nebX[n];
	const dy = qy[i] - nebY[n];
	const d = Math.sqrt(dx * dx + dy * dy);
	if (d > 1e-6) {
		const nx = dx / d;
		const ny = dy / d;
		const vn = qvx[i] * nx + qvy[i] * ny;
		qvx[i] -= 1.6 * vn * nx;
		qvy[i] -= 1.6 * vn * ny;
		const capR = nebRingR[n] * NEBULA_CAPTURE_K + 3;
		qx[i] = nebX[n] + nx * capR;
		qy[i] = nebY[n] + ny * capR;
	}
	nebRipple[n] = 1;
	nebRippleAng[n] = entryAng;
	qState[i] = Q_FREE;
	qNeb[i] = -1;
	qheat[i] = 0.7;
}

function stepQuarks(w, dt) {
	const aw = flux.arenaW;
	const ah = flux.arenaH;
	const damp = Math.max(0, 1 - QUARK_DRAG * dt);
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) continue;
		const st = qState[i];
		if (st === Q_RING) {
			const n = qNeb[i];
			if (n < 0 || !nebAlive[n]) {
				killQuark(i);
				continue;
			}
			const ang = nebAngle[n] + qAngle[i];
			const r = qSlotR[i] * (1 + 0.06 * Math.sin(flux.time * 2.1 + qAngle[i] * 3));
			qx[i] = nebX[n] + Math.cos(ang) * r;
			qy[i] = nebY[n] + Math.sin(ang) * r;
			qvx[i] = -Math.sin(ang) * nebOmega[n] * r + nebDriftVx(n);
			qvy[i] = Math.cos(ang) * nebOmega[n] * r + nebDriftVy(n);
			qheat[i] = 1;
			continue;
		}
		if (st === Q_SEEK) {
			const n = qNeb[i];
			if (n < 0 || !nebAlive[n] || !nebPlayerClear(w, n)) {
				qState[i] = Q_FREE;
				qNeb[i] = -1;
				qheat[i] = 0.2;
			} else {
				steerTo(i, nebX[n], nebY[n], SEEK_TURN, dt);
			}
		} else if (st === Q_CAPTURE) {
			const n = qNeb[i];
			if (n < 0 || !nebAlive[n]) {
				qState[i] = Q_FREE;
				qNeb[i] = -1;
				qheat[i] = 0.2;
			} else {
				const ang = nebAngle[n] + qAngle[i];
				steerTo(i, nebX[n] + Math.cos(ang) * qSlotR[i], nebY[n] + Math.sin(ang) * qSlotR[i], CAPTURE_TURN, dt);
			}
		}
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
		if (st === Q_FREE) {
			qvx[i] *= damp;
			qvy[i] *= damp;
			qheat[i] -= QUARK_COOL_RATE * dt;
			if (qheat[i] > 0) continue;
			if (flux.ringMode && trySeek(w, i)) continue;
			killQuark(i);
			continue;
		}
		if (st === Q_SEEK) {
			qheat[i] -= dt;
			if (qheat[i] <= 0) {
				killQuark(i);
				continue;
			}
			const n = qNeb[i];
			if (n < 0 || !nebAlive[n]) continue;
			const dx = qx[i] - nebX[n];
			const dy = qy[i] - nebY[n];
			const d = Math.sqrt(dx * dx + dy * dy);
			if (d >= nebRingR[n] * NEBULA_CAPTURE_K) continue;
			const entryAng = Math.atan2(dy, dx);
			const prob = ACCEPT_BASE * (1 + 1.3 * nebOverlap[n]);
			if (domOf(qr[i], qg[i], qb[i]) !== nebDom[n] || nebCount[n] >= NEBULA_MAX_PARTS || nextRand() >= prob) {
				rejectAtRim(i, n, entryAng);
				continue;
			}
			qAngle[i] = entryAng - nebAngle[n] + nebCount[n] * 2.399963;
			qSlotR[i] = nebRingR[n] * (0.58 + 0.27 * nextRand());
			qState[i] = Q_CAPTURE;
			qheat[i] = CAPTURE_LIFE;
			continue;
		}
		qheat[i] -= dt;
		const n = qNeb[i];
		if (n < 0 || !nebAlive[n]) continue;
		const ang = nebAngle[n] + qAngle[i];
		const dx = qx[i] - (nebX[n] + Math.cos(ang) * qSlotR[i]);
		const dy = qy[i] - (nebY[n] + Math.sin(ang) * qSlotR[i]);
		if (dx * dx + dy * dy < 49 || qheat[i] <= 0) becomeRing(i, n);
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
	} else if (!flux.ringMode && cellClear[a] && ma + mb > 1.2 && Math.max(ma, mb) < flux.NUCLEATE_MASS * 1.35) {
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

// Nebulae drink grid flux in packets so noise-injected mass reaches the rings instead of piling up in cells
function drinkNebula(w, n, dt) {
	if (!nebPlayerClear(w, n) || nebCount[n] >= NEBULA_MAX_PARTS) return;
	const c = cellIndexAt(nebX[n], nebY[n]);
	const m = fr[c] + fg[c] + fb[c];
	if (m < QUARK_MIN) return;
	const amt = Math.min(m * DRINK_FRAC * dt * (1 + nebOverlap[n]), m);
	if (amt <= 1e-9) return;
	let qi = nebLastQ[n];
	const useLast = qi >= 0 && qalive[qi] && qState[qi] === Q_RING && qNeb[qi] === n &&
		(qr[qi] + qg[qi] + qb[qi]) <= QUARK_PACKET * 2;
	if (!useLast) {
		qi = findFreeQuark();
		if (qi < 0) return;
		qAngle[qi] = nebCount[n] * 2.399963 + nextRand() * 0.5;
		qSlotR[qi] = nebRingR[n] * (0.58 + 0.27 * nextRand());
		qr[qi] = 0;
		qg[qi] = 0;
		qb[qi] = 0;
		qState[qi] = Q_RING;
		qNeb[qi] = n;
		qheat[qi] = 1;
		qalive[qi] = 1;
		nebCount[n]++;
		nebLastQ[n] = qi;
	}
	const dr = fr[c] / m * amt;
	const dg = fg[c] / m * amt;
	const db = fb[c] / m * amt;
	fr[c] -= dr;
	fg[c] -= dg;
	fb[c] -= db;
	qr[qi] += dr;
	qg[qi] += dg;
	qb[qi] += db;
	nebMass[n] += amt;
}

// Overlap lens density feeds capture, drinking, and condensation; the spawn lands in the lens, not at either center
function spawnNebulaPair(w, n) {
	let R0 = 0;
	let G0 = 0;
	let B0 = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qState[i] !== Q_RING || qNeb[i] !== n) continue;
		R0 += qr[i];
		G0 += qg[i];
		B0 += qb[i];
	}
	const partner = nebPartner[n];
	const sx = partner >= 0 && nebOverlap[n] > 0.15 ? 0.5 * (nebX[n] + nebX[partner]) : nebX[n];
	const sy = partner >= 0 && nebOverlap[n] > 0.15 ? 0.5 * (nebY[n] + nebY[partner]) : nebY[n];
	const p = w.playerIdx;
	if (w.alive[p]) {
		const dx = sx - w.x[p];
		const dy = sy - w.y[p];
		if (dx * dx + dy * dy < (w.rad[p] + SAFE_CLEARANCE) * (w.rad[p] + SAFE_CLEARANCE)) return false;
	}
	const base = ((nebCell[n] + flux.nucleations) % 3) * 3;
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
	const ax = -Math.sin(nebAngle[n]);
	const ay = Math.cos(nebAngle[n]);
	const pMag = PAIR_DRIFT_SPEED * 0.5 * (m1 + m2);
	const dvx = nebDriftVx(n);
	const dvy = nebDriftVy(n);
	const symA = nebCell[n] % 2 === 0 ? w.SYM_PLUS : w.SYM_UP;
	const symB = symA === w.SYM_PLUS ? w.SYM_MINUS : w.SYM_DOWN;
	const i1 = w.spawn(sx + ax * sep * 0.5, sy + ay * sep * 0.5, ax * (pMag / m1) + dvx, ay * (pMag / m1) + dvy, r1, g1, b1, symA);
	if (i1 < 0) return false;
	const i2 = w.spawn(sx - ax * sep * 0.5, sy - ay * sep * 0.5, -ax * (pMag / m2) + dvx, -ay * (pMag / m2) + dvy, r2, g2, b2, symB);
	if (i2 < 0) {
		w.r[i1] = 0; w.g[i1] = 0; w.b[i1] = 0;
		w.syncCircle(i1);
		return false;
	}
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qState[i] !== Q_RING || qNeb[i] !== n) continue;
		qr[i] = 0;
		qg[i] = 0;
		qb[i] = 0;
		qheat[i] = 0;
		qalive[i] = 0;
		qState[i] = Q_FREE;
		qNeb[i] = -1;
	}
	nebMass[n] = 0;
	nebCount[n] = 0;
	nebLastQ[n] = -1;
	flux.nucleations++;
	if (flux.onPairSpawn) flux.onPairSpawn(i1, i2, nebCell[n]);
	return true;
}

function stepNebulae(w, dt) {
	flux.time += dt;
	const freeSlots = countFreeCircleSlots(w);
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nebAlive[n]) continue;
		nebX[n] += nebDriftVx(n) * dt;
		nebY[n] += nebDriftVy(n) * dt;
		const rad = nebRingR[n];
		nebX[n] = nebX[n] < rad ? rad : nebX[n] > flux.arenaW - rad ? flux.arenaW - rad : nebX[n];
		nebY[n] = nebY[n] < rad ? rad : nebY[n] > flux.arenaH - rad ? flux.arenaH - rad : nebY[n];
		nebAngle[n] += nebOmega[n] * dt;
		nebOmega[n] *= Math.max(0, 1 - OMEGA_DRAG * dt);
		const fill = nebMass[n] / flux.NUCLEATE_MASS;
		nebRingR[n] = NEBULA_RING_R * (1 + 0.35 * (fill > 1 ? 1 : fill));
		if (nebScale[n] < 1) nebScale[n] = Math.min(1, nebScale[n] + dt * 0.8);
		if (nebCool[n] > 0) nebCool[n] -= dt;
		if (nebRipple[n] > 0) nebRipple[n] = Math.max(0, nebRipple[n] - dt * 1.4);
		nebOverlap[n] = 0;
		nebPartner[n] = -1;
	}
	for (let a = 0; a < MAX_NEBULAE; a++) {
		if (!nebAlive[a]) continue;
		for (let b = a + 1; b < MAX_NEBULAE; b++) {
			if (!nebAlive[b]) continue;
			const dx = nebX[b] - nebX[a];
			const dy = nebY[b] - nebY[a];
			const rSum = nebRingR[a] + nebRingR[b];
			const d2 = dx * dx + dy * dy;
			if (d2 >= rSum * rSum) continue;
			const overlap = (rSum - Math.sqrt(d2)) / rSum;
			if (overlap > nebOverlap[a]) {
				nebOverlap[a] = overlap;
				nebPartner[a] = b;
			}
			if (overlap > nebOverlap[b]) {
				nebOverlap[b] = overlap;
				nebPartner[b] = a;
			}
		}
	}
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nebAlive[n]) continue;
		drinkNebula(w, n, dt);
		if (nebMass[n] < flux.NUCLEATE_MASS || nebCool[n] > 0 || freeSlots < 2 || !nebPlayerClear(w, n)) {
			if (nebTimer[n] > 0) nebTimer[n] = Math.max(0, nebTimer[n] - dt * 1.5);
			continue;
		}
		nebTimer[n] += dt * (1 + 2 * nebOverlap[n]);
		if (nebTimer[n] < NUCLEATE_DELAY * 0.6) continue;
		if (spawnNebulaPair(w, n)) {
			nebTimer[n] = 0;
			nebCool[n] = 1.2;
			nebOmega[n] *= 0.5;
		}
	}
}

function stepFlux(w, dt) {
	flux.arenaW = w.arenaW;
	flux.arenaH = w.arenaH;
	stepBackgroundNoise(dt);
	stepQuarks(w, dt);
	updateCellClearance(w);
	stepFluxTransport(dt);
	if (flux.ringMode) stepNebulae(w, dt);
	else stepNucleation(w, dt);
}

if (typeof module !== 'undefined') module.exports = flux;
