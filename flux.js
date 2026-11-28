// owns: annihilation color quarks, 2D vacuum flux grid, self-condensation, nebula ring mode, and chromatic pair nucleation
// edit for: quark cooling/speed, nebula formation/ring capture, overlap condensation, clearance rules, pair production split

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

const DIFFUSE_RATE = 0.025;
const CONDENSE_RATE = 0.38;
const CLEAR_PUSH_RATE = 0.55;
const NUCLEATE_DELAY = 1.8;
const SAFE_CLEARANCE = 150;
const NPC_CLEARANCE = 55;
const PAIR_DRIFT_SPEED = 24;

// 0.5 ring-mode tuning
const SPAWN_MASS = 12.0;
const NOISE_AMP = 0.5;
const NOISE_PULL = 0.6;
const MAX_NEBULAE = 24;
const RAD_NEB = 2.4;
const RAD_NEB_MIN = 24;
const RAD_NEB_MAX = 90;
const HOMING_RADIUS = 360;
const HOMING_FORCE = 700;
const CAPTURE_BAND = 24;
const ORBIT_PULL = 1400;
const ORBIT_DRAG = 0.8;
const SEAT_MIN = 0.22;
const SEAT_MAX = 0.55;
const CONDENSE_DENSITY = 1;
const CONDENSE_TAKE = 0.4;
const RADIATE_RATE = 0.2;
const NEBULA_MIN_MASS = 1.5;
const EVAP_RATE = 0.0008;
const NEAR_NEBULA_RADIUS = 130;

const QS_FREE = 0;
const QS_ORBIT = 1;
const QS_RING = 2;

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
const qstate = new Uint8Array(MAX_QUARKS);
const qring = new Int32Array(MAX_QUARKS);
const qphi = new Float64Array(MAX_QUARKS);
const qseat = new Float64Array(MAX_QUARKS);
const qL = new Float64Array(MAX_QUARKS);

const fr = new Float64Array(GRID_CELLS);
const fg = new Float64Array(GRID_CELLS);
const fb = new Float64Array(GRID_CELLS);
const dfr = new Float64Array(GRID_CELLS);
const dfg = new Float64Array(GRID_CELLS);
const dfb = new Float64Array(GRID_CELLS);
const nnoise = new Float64Array(GRID_CELLS);
const nucTimer = new Float64Array(GRID_CELLS);
const nucPair = new Uint8Array(GRID_CELLS);
const cellClear = new Uint8Array(GRID_CELLS);

const nx = new Float64Array(MAX_NEBULAE);
const ny = new Float64Array(MAX_NEBULAE);
const nrad = new Float64Array(MAX_NEBULAE);
const nangle = new Float64Array(MAX_NEBULAE);
const nomega = new Float64Array(MAX_NEBULAE);
const nlinVX = new Float64Array(MAX_NEBULAE);
const nlinVY = new Float64Array(MAX_NEBULAE);
const nr = new Float64Array(MAX_NEBULAE);
const ng = new Float64Array(MAX_NEBULAE);
const nb = new Float64Array(MAX_NEBULAE);
const nmass = new Float64Array(MAX_NEBULAE);
const nNM = new Float64Array(MAX_NEBULAE);
const nNL = new Float64Array(MAX_NEBULAE);
const ntimer = new Float64Array(MAX_NEBULAE);
const npartner = new Int32Array(MAX_NEBULAE);
const nflash = new Float64Array(MAX_NEBULAE);
const nalive = new Uint8Array(MAX_NEBULAE);

let jetSeq = 0;
let fluxRandState = 0x51f15e;

const flux = {
	MAX_QUARKS,
	GRID_W,
	GRID_H,
	GRID_CELLS,
	MAX_NEBULAE,
	SPAWN_MASS,
	NUCLEATE_DELAY,
	SAFE_CLEARANCE,
	QS_FREE,
	QS_ORBIT,
	QS_RING,
	arenaW: 2400,
	arenaH: 1600,
	resR: 0,
	resG: 0,
	resB: 0,
	nucleations: 0,
	ringMode: false,
	qx, qy, qvx, qvy, qr, qg, qb, qheat, qalive, qstate, qring, qphi, qseat,
	fr, fg, fb, nnoise, nucTimer, nucPair,
	nx, ny, nrad, nangle, nomega, nlinVX, nlinVY, nr, ng, nb, nmass, nNM, nNL, ntimer, npartner, nflash, nalive,
	onPairSpawn: null,
	reset: resetFlux,
	setRingMode,
	onAnnihilate: handleAnnihilate,
	onExhaust: exhaustEvent,
	step: stepFlux
};

function nextFluxRand() {
	fluxRandState = (Math.imul(fluxRandState, 1664525) + 1013904223) | 0;
	return (fluxRandState >>> 0) / 4294967296;
}

function hashNoise(gx, gy, seed) {
	let h = (Math.imul(gx, 374761393) + Math.imul(gy, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}

function computeNoise(seed) {
	for (let gy = 0; gy < GRID_H; gy++) {
		for (let gx = 0; gx < GRID_W; gx++) {
			nnoise[gy * GRID_W + gx] = hashNoise(gx, gy, seed);
		}
	}
}

function effSpawnMass(c) {
	return SPAWN_MASS * (1 - NOISE_AMP * nnoise[c]);
}

function resetFlux(arenaW = 2400, arenaH = 1600, seed = 0x51f15e) {
	flux.arenaW = arenaW;
	flux.arenaH = arenaH;
	flux.resR = 0;
	flux.resG = 0;
	flux.resB = 0;
	flux.nucleations = 0;
	fluxRandState = seed | 0;
	qalive.fill(0);
	qr.fill(0);
	qg.fill(0);
	qb.fill(0);
	qheat.fill(0);
	qstate.fill(QS_FREE);
	qring.fill(-1);
	qphi.fill(0);
	qseat.fill(0);
	qL.fill(0);
	fr.fill(0);
	fg.fill(0);
	fb.fill(0);
	nucTimer.fill(0);
	nucPair.fill(0);
	nalive.fill(0);
	nmass.fill(0);
	nr.fill(0);
	ng.fill(0);
	nb.fill(0);
	ntimer.fill(0);
	npartner.fill(-1);
	nflash.fill(0);
	computeNoise(seed);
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

function exhaustEvent(x, y, er, eg, eb) {
	if (!flux.ringMode) {
		depositAtWorld(x, y, er, eg, eb);
		return;
	}
	// Half the ash becomes a slow quark mote to feed rings, half returns to the vapor grid
	const i = findFreeQuark();
	if (i < 0) {
		depositAtWorld(x, y, er, eg, eb);
		return;
	}
	const ang = nextFluxRand() * Math.PI * 2;
	const spd = 60 + nextFluxRand() * 60;
	qx[i] = x;
	qy[i] = y;
	qvx[i] = Math.cos(ang) * spd;
	qvy[i] = Math.sin(ang) * spd;
	qr[i] = er * 0.5;
	qg[i] = eg * 0.5;
	qb[i] = eb * 0.5;
	qheat[i] = 1.0;
	qstate[i] = QS_FREE;
	qring[i] = -1;
	qalive[i] = 1;
	depositAtWorld(x, y, er * 0.5, eg * 0.5, eb * 0.5);
}

function findFreeQuark() {
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) return i;
	}
	return -1;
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

	qx[i] = x < 1 ? 1 : x > flux.arenaW - 1 ? flux.arenaW - 1 : x;
	qy[i] = y < 1 ? 1 : y > flux.arenaH - 1 ? flux.arenaH - 1 : y;
	qvx[i] = vAvgX + Math.cos(baseAng) * spd;
	qvy[i] = vAvgY + Math.sin(baseAng) * spd;
	qr[i] = cr;
	qg[i] = cg;
	qb[i] = cb;
	qheat[i] = 1.0;
	qstate[i] = QS_FREE;
	qring[i] = -1;
	qalive[i] = 1;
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

function bounceQuark(i) {
	const aw = flux.arenaW;
	const ah = flux.arenaH;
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
}

function stepQuarks(dt) {
	const aw = flux.arenaW;
	const ah = flux.arenaH;
	const damp = Math.max(0, 1 - QUARK_DRAG * dt);
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qstate[i] !== QS_FREE) continue;
		qx[i] += qvx[i] * dt;
		qy[i] += qvy[i] * dt;
		bounceQuark(i);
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
		qstate[i] = QS_FREE;
		qring[i] = -1;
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

function pointClear(x, y, w) {
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const clearance = i === w.playerIdx ? SAFE_CLEARANCE : NPC_CLEARANCE;
		const need = w.rad[i] + clearance;
		const dx = x - w.x[i];
		const dy = y - w.y[i];
		if (dx * dx + dy * dy < need * need) return false;
	}
	return true;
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
	} else if (cellClear[a] && ma + mb > 1.2 && Math.max(ma, mb) < SPAWN_MASS * 1.35) {
		lo = ma <= mb ? a : b;
		hi = lo === a ? b : a;
		const mHi = lo === a ? mb : ma;
		rate = CONDENSE_RATE * dt * (mHi / (ma + mb + 1)) * (1 + NOISE_PULL * nnoise[lo]);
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

function spawnDipolePair(w, cx, cy, R0, G0, B0, pairKind, cellIdx) {
	const base = (flux.nucleations % 3) * 3;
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
	const ang = ((flux.nucleations * 0.6180339887) % 1) * Math.PI * 2;
	const ax = Math.cos(ang);
	const ay = Math.sin(ang);
	const pMag = PAIR_DRIFT_SPEED * 0.5 * (m1 + m2);

	const symA = pairKind === 0 ? w.SYM_PLUS : w.SYM_UP;
	const symB = pairKind === 0 ? w.SYM_MINUS : w.SYM_DOWN;
	const i1 = w.spawn(cx + ax * sep * 0.5, cy + ay * sep * 0.5, ax * (pMag / m1), ay * (pMag / m1), r1, g1, b1, symA);
	if (i1 < 0) return false;
	const i2 = w.spawn(cx - ax * sep * 0.5, cy - ay * sep * 0.5, -ax * (pMag / m2), -ay * (pMag / m2), r2, g2, b2, symB);
	if (i2 < 0) {
		w.r[i1] = 0; w.g[i1] = 0; w.b[i1] = 0;
		w.syncCircle(i1);
		return false;
	}

	flux.nucleations++;
	if (flux.onPairSpawn) flux.onPairSpawn(i1, i2, cellIdx);
	return true;
}

function symbolBalance(w) {
	let massPM = 0;
	let massUD = 0;
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const s = w.sym[i];
		if (s === w.SYM_PLUS || s === w.SYM_MINUS) massPM += w.mass[i];
		else if (s === w.SYM_UP || s === w.SYM_DOWN) massUD += w.mass[i];
	}
	return massPM <= massUD ? 0 : 1;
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
		if (m < effSpawnMass(c) || !cellClear[c] || freeSlots < 2) {
			if (nucTimer[c] > 0) nucTimer[c] = Math.max(0, nucTimer[c] - dt * 1.5);
			continue;
		}
		if (nucTimer[c] === 0) nucPair[c] = massPM <= massUD ? 0 : 1;
		nucTimer[c] += dt;
		if (nucTimer[c] < NUCLEATE_DELAY) continue;

		const totalSpawned = m;
		const pairKind = nucPair[c];
		if (spawnDipolePair(w, (c % GRID_W + 0.5) * (flux.arenaW / GRID_W), (((c / GRID_W) | 0) + 0.5) * (flux.arenaH / GRID_H), fr[c], fg[c], fb[c], pairKind, c)) {
			freeSlots -= 2;
			fr[c] = 0;
			fg[c] = 0;
			fb[c] = 0;
			nucTimer[c] = 0;
			if (pairKind === 0) massPM += totalSpawned;
			else massUD += totalSpawned;
		}
	}
}

function clampRad(m) {
	let r = RAD_NEB * Math.sqrt(m);
	if (r < RAD_NEB_MIN) r = RAD_NEB_MIN;
	else if (r > RAD_NEB_MAX) r = RAD_NEB_MAX;
	return r;
}

function findFreeNebula() {
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nalive[n]) return n;
	}
	return -1;
}

function nebulaChannel(n) {
	const a = nr[n], b = ng[n], c = nb[n];
	if (a >= b && a >= c) return 0;
	if (b >= c) return 1;
	return 2;
}

function quarkChannel(i) {
	const a = qr[i], b = qg[i], c = qb[i];
	if (a >= b && a >= c) return 0;
	if (b >= c) return 1;
	return 2;
}

function nearNebula(cx, cy) {
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nalive[n]) continue;
		if (Math.hypot(nx[n] - cx, ny[n] - cy) < NEAR_NEBULA_RADIUS) return true;
	}
	return false;
}

function stepFormNebulae(w) {
	const cellW = flux.arenaW / GRID_W;
	const cellH = flux.arenaH / GRID_H;
	for (let c = 0; c < GRID_CELLS; c++) {
		const m = fr[c] + fg[c] + fb[c];
		if (m < effSpawnMass(c) || !cellClear[c]) continue;
		const n = findFreeNebula();
		if (n < 0) return;
		const cx = ((c % GRID_W) + 0.5) * cellW;
		const cy = (((c / GRID_W) | 0) + 0.5) * cellH;
		if (nearNebula(cx, cy)) continue;
		nx[n] = cx;
		ny[n] = cy;
		nr[n] = fr[c];
		ng[n] = fg[c];
		nb[n] = fb[c];
		nmass[n] = m;
		nrad[n] = clampRad(m);
		nangle[n] = 0;
		nomega[n] = 0;
		nlinVX[n] = 0;
		nlinVY[n] = 0;
		nNM[n] = 0;
		nNL[n] = 0;
		ntimer[n] = 0;
		npartner[n] = -1;
		nflash[n] = 0;
		nalive[n] = 1;
		fr[c] = 0;
		fg[c] = 0;
		fb[c] = 0;
	}
}

function applyHoming(i, n, dt) {
	const dx = nx[n] - qx[i];
	const dy = ny[n] - qy[i];
	const dist = Math.hypot(dx, dy) || 1e-6;
	const rx = dx / dist;
	const ry = dy / dist;
	const dir = dist > nrad[n] ? 1 : -1;
	const tx = -ry;
	const ty = rx;
	const f = HOMING_FORCE * dt;
	qvx[i] += (rx * dir + tx * 0.7) * f;
	qvy[i] += (ry * dir + ty * 0.7) * f;
}

function enterOrbit(i, n) {
	qstate[i] = QS_ORBIT;
	qring[i] = n;
	qseat[i] = SEAT_MIN + nextFluxRand() * (SEAT_MAX - SEAT_MIN);
}

function orbitMove(i, n, dt) {
	const dx = nx[n] - qx[i];
	const dy = ny[n] - qy[i];
	const dist = Math.hypot(dx, dy) || 1e-6;
	const rx = dx / dist;
	const ry = dy / dist;
	const dir = dist > nrad[n] ? 1 : -1;
	const f = ORBIT_PULL * dt;
	qvx[i] += rx * dir * f;
	qvy[i] += ry * dir * f;
	const damp = Math.max(0, 1 - ORBIT_DRAG * dt);
	qvx[i] *= damp;
	qvy[i] *= damp;
	qx[i] += qvx[i] * dt;
	qy[i] += qvy[i] * dt;
	bounceQuark(i);
}

function seatQuark(i, n) {
	const m = qr[i] + qg[i] + qb[i];
	const rx = qx[i] - nx[n];
	const ry = qy[i] - ny[n];
	const L = m * (rx * qvy[i] - ry * qvx[i]);
	const oldNM = nNM[n];
	nNM[n] = oldNM + m;
	nNL[n] += L;
	qL[i] = L;
	nomega[n] = nNL[n] / (nNM[n] * nrad[n] * nrad[n] + 1e-9);
	if (oldNM > 1e-9) {
		nlinVX[n] = (oldNM * nlinVX[n] + m * qvx[i]) / (oldNM + m);
		nlinVY[n] = (oldNM * nlinVY[n] + m * qvy[i]) / (oldNM + m);
	} else {
		nlinVX[n] = qvx[i];
		nlinVY[n] = qvy[i];
	}
	qphi[i] = Math.atan2(ry, rx);
	qstate[i] = QS_RING;
	qseat[i] = 0;
	nflash[n] = 0.18;
}

function updateRingPos(i, n) {
	const ang = nangle[n] + qphi[i];
	const c = Math.cos(ang);
	const s = Math.sin(ang);
	qx[i] = nx[n] + nrad[n] * c;
	qy[i] = ny[n] + nrad[n] * s;
	const sp = nomega[n] * nrad[n];
	qvx[i] = -s * sp;
	qvy[i] = c * sp;
}

function stepQuarkRing(w, dt) {
	if (!flux.ringMode) return;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qstate[i] !== QS_FREE) continue;
		const qch = quarkChannel(i);
		let nearN = -1;
		let nearD = Infinity;
		for (let n = 0; n < MAX_NEBULAE; n++) {
			if (!nalive[n] || nebulaChannel(n) !== qch) continue;
			const dx = nx[n] - qx[i];
			const dy = ny[n] - qy[i];
			const dist = Math.hypot(dx, dy);
			if (Math.abs(dist - nrad[n]) < CAPTURE_BAND) {
				enterOrbit(i, n);
				nearN = -1;
				break;
			}
			if (dist < HOMING_RADIUS && dist < nearD) {
				nearN = n;
				nearD = dist;
			}
		}
		if (nearN >= 0) applyHoming(i, nearN, dt);
	}
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qstate[i] !== QS_ORBIT) continue;
		const n = qring[i];
		if (n < 0 || !nalive[n]) {
			qstate[i] = QS_FREE;
			qring[i] = -1;
			continue;
		}
		orbitMove(i, n, dt);
		qseat[i] -= dt;
		if (qseat[i] <= 0) seatQuark(i, n);
	}
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qstate[i] !== QS_RING) continue;
		const n = qring[i];
		if (n < 0 || !nalive[n]) {
			qstate[i] = QS_FREE;
			qring[i] = -1;
			continue;
		}
		updateRingPos(i, n);
	}
}

function dissolveNebula(n) {
	if (nmass[n] > 0) depositAtWorld(nx[n], ny[n], nr[n], ng[n], nb[n]);
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qalive[i] && qstate[i] === QS_RING && qring[i] === n) {
			depositAtWorld(qx[i], qy[i], qr[i], qg[i], qb[i]);
			qr[i] = 0;
			qg[i] = 0;
			qb[i] = 0;
			qheat[i] = 0;
			qalive[i] = 0;
			qstate[i] = QS_FREE;
			qring[i] = -1;
			qL[i] = 0;
		}
	}
	nalive[n] = 0;
	nmass[n] = 0;
	nr[n] = 0;
	ng[n] = 0;
	nb[n] = 0;
	nNM[n] = 0;
	nNL[n] = 0;
	ntimer[n] = 0;
	npartner[n] = -1;
	nflash[n] = 0;
}

function fireCondensation(w, a, b) {
	if (!nalive[a] || !nalive[b]) return;
	const cx = (nx[a] + nx[b]) * 0.5;
	const cy = (ny[a] + ny[b]) * 0.5;
	if (!pointClear(cx, cy, w)) {
		ntimer[a] = 0; npartner[a] = -1;
		ntimer[b] = 0; npartner[b] = -1;
		return;
	}
	const m1 = nmass[a];
	const m2 = nmass[b];
	if (m1 <= 0 || m2 <= 0) {
		ntimer[a] = 0; npartner[a] = -1;
		return;
	}
	const take = Math.min(m1, m2) * CONDENSE_TAKE;
	const f1 = take / m1;
	const f2 = take / m2;
	const R0 = nr[a] * f1 + nr[b] * f2;
	const G0 = ng[a] * f1 + ng[b] * f2;
	const B0 = nb[a] * f1 + nb[b] * f2;
	nr[a] -= nr[a] * f1; ng[a] -= ng[a] * f1; nb[a] -= nb[a] * f1;
	nmass[a] -= take;
	nr[b] -= nr[b] * f2; ng[b] -= ng[b] * f2; nb[b] -= nb[b] * f2;
	nmass[b] -= take;
	nrad[a] = clampRad(nmass[a]);
	nrad[b] = clampRad(nmass[b]);
	spawnDipolePair(w, cx, cy, R0, G0, B0, symbolBalance(w), -1);
	ntimer[a] = 0; npartner[a] = -1;
	ntimer[b] = 0; npartner[b] = -1;
}

function stepNebulae(w, dt) {
	if (!flux.ringMode) return;
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nalive[n]) continue;
		nangle[n] += nomega[n] * dt;
		nx[n] += nlinVX[n] * dt;
		ny[n] += nlinVY[n] * dt;
		const r = nrad[n];
		if (nx[n] < r) nx[n] = r;
		else if (nx[n] > flux.arenaW - r) nx[n] = flux.arenaW - r;
		if (ny[n] < r) ny[n] = r;
		else if (ny[n] > flux.arenaH - r) ny[n] = flux.arenaH - r;

		if (nmass[n] > 0) {
			const dm = RADIATE_RATE * dt;
			if (dm >= nmass[n]) {
				dissolveNebula(n);
				continue;
			}
			const f = (nmass[n] - dm) / nmass[n];
			depositAtWorld(nx[n], ny[n], nr[n] * (1 - f), ng[n] * (1 - f), nb[n] * (1 - f));
			nr[n] *= f;
			ng[n] *= f;
			nb[n] *= f;
			nmass[n] -= dm;
			nrad[n] = clampRad(nmass[n]);
		}
		if (nflash[n] > 0) nflash[n] = Math.max(0, nflash[n] - dt);
	}

	for (let a = 0; a < MAX_NEBULAE; a++) {
		if (!nalive[a]) continue;
		let partner = -1;
		for (let b = 0; b < MAX_NEBULAE; b++) {
			if (b === a || !nalive[b]) continue;
			const dx = nx[b] - nx[a];
			const dy = ny[b] - ny[a];
			const d = Math.hypot(dx, dy);
			if (d >= nrad[a] + nrad[b] || d < 1e-4) continue;
			let cnt = 0;
			for (let i = 0; i < MAX_QUARKS; i++) {
				if (!qalive[i] || qstate[i] !== QS_RING) continue;
				if (qring[i] === a) {
					if (Math.hypot(qx[i] - nx[b], qy[i] - ny[b]) < nrad[b]) cnt++;
				} else if (qring[i] === b) {
					if (Math.hypot(qx[i] - nx[a], qy[i] - ny[a]) < nrad[a]) cnt++;
				}
			}
			if (cnt >= CONDENSE_DENSITY) {
				partner = b;
				break;
			}
		}
		if (partner >= 0) {
			npartner[a] = partner;
			ntimer[a] += dt;
		} else {
			npartner[a] = -1;
			if (ntimer[a] > 0) ntimer[a] = Math.max(0, ntimer[a] - dt * 1.5);
		}
		if (ntimer[a] >= NUCLEATE_DELAY && npartner[a] >= 0) {
			fireCondensation(w, a, npartner[a]);
		}
	}

	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (!nalive[n]) continue;
		for (let i = 0; i < MAX_QUARKS; i++) {
			if (!qalive[i] || qstate[i] !== QS_RING || qring[i] !== n) continue;
			if (nextFluxRand() < EVAP_RATE * dt) {
				const m = qr[i] + qg[i] + qb[i];
				nNM[n] -= m;
				nNL[n] -= qL[i];
				qstate[i] = QS_FREE;
				qring[i] = -1;
				qL[i] = 0;
				nomega[n] = nNL[n] / (nNM[n] * nrad[n] * nrad[n] + 1e-9);
			}
		}
	}
}

function setRingMode(on) {
	if (flux.ringMode === on) return;
	flux.ringMode = on;
	for (let n = 0; n < MAX_NEBULAE; n++) {
		if (nalive[n]) dissolveNebula(n);
	}
}

function stepFlux(w, dt) {
	flux.arenaW = w.arenaW;
	flux.arenaH = w.arenaH;
	stepQuarks(dt);
	updateCellClearance(w);
	stepFluxTransport(dt);
	if (flux.ringMode) {
		stepFormNebulae(w);
		stepQuarkRing(w, dt);
		stepNebulae(w, dt);
	} else {
		stepNucleation(w, dt);
	}
}

if (typeof module !== 'undefined') module.exports = flux;
