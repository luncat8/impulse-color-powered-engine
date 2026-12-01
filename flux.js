// owns: annihilation/exhaust/dust quarks, quark/antiquark density and matter fields, depletion burn, nebula rings, homing, condensation telegraphs, pair nucleation
// edit for: quark lifecycle, ring capture/rotation, density thresholds, circle halo field, circle spawning

const MAX_QUARKS = 384;
const MAX_NEBULAE = 24;
const MAX_PENDING = 3;

const Q_NONE = 0;
const Q_FREE = 1;
const Q_RING = 2;
const Q_DOCK = 3;

const QUARK_SIZE = 7;
const Q_SPEED_MIN = 240;
const Q_SPEED_MAX = 380;
const EXHAUST_SPEED = 30;
const Q_MERGE_MASS = 0.3;
const Q_MERGE_R = 60;
const Q_MERGE_AGE = 0.3;
const Q_DRAG = 0.1;
const SPIN_RIM_SPEED = 30;
const SPIN_RELAX = 1.8;
const DRIFT_MAX = 14;
const DRIFT_DAMP = 0.4;
const EVAP_RATE = 0.02;
const BREATHE_AMP = 0.04;
const BREATHE_RATE = 0.9;

const QUARK_BLOB_R = 150;
const DEPLETION_COLS = 25;
const DEPLETION_ROWS = 17;
const DEPLETION_THRESHOLD = 0.5;
const DEPLETION_BURN = 0.12;
const DEPLETION_SCAN = 0.5;
const DEPLETION_RELAX = 5;
const DEPLETION_DENSITY_CAP = DEPLETION_THRESHOLD * 4;
// Each circle feeds one quark-equivalent into its surroundings, regardless of size, so big
// circles carry the same small oasis as the ship and can still enter and burn inside Zone D.
// The 380-unit reach keeps touching neighbours shielded while letting Zone D cover the gaps
// between circles, so circles pass into depletion instead of walling it off
const MATTER_COLS = 97;
const MATTER_ROWS = 65;
const MATTER_UNIT = 1;
const MATTER_R = 380;
// Halo anchors ease toward their circles with this time constant so Zone D boundaries glide
const MATTER_RELAX = 2;
// Mirrors world.MAX_CIRCLES without a definition-time cross-file read
const MATTER_SLOTS = 256;

const THRESH = 11;
const VAC_SCAN_DT = 0.3;
const CONDENSE_R = 110;

const SHADOW_BASE = 10;
const SHADOW_MASS_K = 0.3;
const SHADOW_MASS_CAP = 80;
const SHADOW_SPAN = 2.6;
const SHADOW_PAD = 40;

const PAIR_MIN = 7;
const PAIR_MAX = 26;
const PAIR_SHARE = 0.55;
const PAIR_DRIFT = 7;
const TELEGRAPH_T = 1.6;
const NUC_RATE_A = 0.04;
const NUC_COOLDOWN = 2.4;
const SPAWN_CIRCLE_CAP = 110;

const NEB_QUARK_MIN = 0.35;
const NEB_AGE_MIN = 1.0;
const NEB_RATE = 0.5;
const NEB_ISOLATION = 180;
const SEEK_RANGE = 700;
const HOME_AGE = 5;
const HOME_RANGE = 3000;
const SEEK_SPEED_MIN = 60;
const SEEK_STEER = 2.2;
const SEEK_SPIRAL = 0.5;
const DOCK_ENTER = 1.35;
const CAPTURE_DELAY_MIN = 0.2;
const CAPTURE_DELAY_MAX = 1.2;

const FTAU = Math.PI * 2;

const qx = new Float64Array(MAX_QUARKS);
const qy = new Float64Array(MAX_QUARKS);
const qvx = new Float64Array(MAX_QUARKS);
const qvy = new Float64Array(MAX_QUARKS);
const qr = new Float64Array(MAX_QUARKS);
const qg = new Float64Array(MAX_QUARKS);
const qb = new Float64Array(MAX_QUARKS);
const qage = new Float64Array(MAX_QUARKS);
const qphase = new Float64Array(MAX_QUARKS);
const qband = new Float64Array(MAX_QUARKS);
const qdockT = new Float64Array(MAX_QUARKS);
const qstate = new Uint8Array(MAX_QUARKS);
const qdom = new Uint8Array(MAX_QUARKS);
const qneb = new Int16Array(MAX_QUARKS);

const nal = new Uint8Array(MAX_NEBULAE);
const nx = new Float64Array(MAX_NEBULAE);
const ny = new Float64Array(MAX_NEBULAE);
const nvx = new Float64Array(MAX_NEBULAE);
const nvy = new Float64Array(MAX_NEBULAE);
const nang = new Float64Array(MAX_NEBULAE);
const nspin = new Float64Array(MAX_NEBULAE);
const nL = new Float64Array(MAX_NEBULAE);
const nI = new Float64Array(MAX_NEBULAE);
const nmass = new Float64Array(MAX_NEBULAE);
const ncount = new Float64Array(MAX_NEBULAE);
const nr = new Float64Array(MAX_NEBULAE);
const ng = new Float64Array(MAX_NEBULAE);
const nb = new Float64Array(MAX_NEBULAE);
const nphase = new Float64Array(MAX_NEBULAE);
const ndom = new Uint8Array(MAX_NEBULAE);

const pdx = new Float64Array(MAX_PENDING);
const pdy = new Float64Array(MAX_PENDING);
const pt = new Float64Array(MAX_PENDING);
const pr0 = new Float64Array(MAX_PENDING);
const pr1 = new Float64Array(MAX_PENDING);
const pmr = new Float64Array(MAX_PENDING);
const pmg = new Float64Array(MAX_PENDING);
const pmb = new Float64Array(MAX_PENDING);
const ppair = new Uint8Array(MAX_PENDING);
const psrc = new Int16Array(MAX_PENDING);

const depletionField = new Float64Array(DEPLETION_COLS * DEPLETION_ROWS);
const depletionTarget = new Float64Array(DEPLETION_COLS * DEPLETION_ROWS);
// Stationary virtual particles bake into a grid: no pool overflow or extra RGB matter.
const antiquarkField = new Float64Array(DEPLETION_COLS * DEPLETION_ROWS);
const matterField = new Float64Array(MATTER_COLS * MATTER_ROWS);
// Anchors ease after their circles (EMA); Qx/Qy snapshot what the last bake actually used, so
// matterUnitAt still subtracts a circle's own kernel exactly
const matterGlideX = new Float64Array(MATTER_SLOTS);
const matterGlideY = new Float64Array(MATTER_SLOTS);
const matterSeen = new Uint8Array(MATTER_SLOTS);
const matterQx = new Float64Array(MATTER_SLOTS);
const matterQy = new Float64Array(MATTER_SLOTS);

const ringScratch = new Int32Array(MAX_QUARKS);

let simT = 0;
let scanT = 0;
let nucCd = 0;
let qCursor = 0;
let np = 0;
let fluxRng = 0x51f15e;
let fluxWorld = null;
let depletionScanT = 0;

const flux = {
	MAX_QUARKS,
	MAX_NEBULAE,
	MAX_PENDING,
	Q_NONE,
	Q_FREE,
	Q_RING,
	Q_DOCK,
	QUARK_SIZE,
	THRESH,
	CAPTURE_DELAY_MAX,
	SPIN_RIM_SPEED,
	SHADOW_BASE,
	SHADOW_MASS_K,
	SHADOW_MASS_CAP,
	SHADOW_SPAN,
	SHADOW_PAD,
	BREATHE_AMP,
	BREATHE_RATE,
	TELEGRAPH_T,
	DEPLETION_COLS, DEPLETION_ROWS, DEPLETION_THRESHOLD, DEPLETION_BURN, depletionField, antiquarkField,
	MATTER_COLS, MATTER_ROWS, MATTER_UNIT, MATTER_R, matterField,
	depletionValueAt,
	matterValueAt, matterUnitAt, densityValueAt, depletedAt,
	seekMode: false,
	countRingQuarks: true,
	showAntiquarks: false,
	qx, qy, qvx, qvy, qr, qg, qb, qage, qphase, qband, qdockT, qstate, qdom, qneb,
	nal, nx, ny, nvx, nvy, nang, nspin, nL, nI, nmass, ncount, nr, ng, nb, nphase, ndom,
	pdx, pdy, pt, pr0, pr1, pmr, pmg, pmb, ppair, psrc,
	get simT() { return simT; },
	get np() { return np; },
	ringR,
	reset: resetFlux,
	step: stepFlux,
	onAnnihilate,
	onExhaust,
	onDust
};

function frand() {
	fluxRng = (fluxRng + 0x6d2b79f5) | 0;
	let t = Math.imul(fluxRng ^ (fluxRng >>> 15), 1 | fluxRng);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function dominantOf(r, g, b) {
	return r >= g && r >= b ? 0 : g >= b ? 1 : 2;
}

function kernel(d, R) {
	if (d >= R) return 0;
	const u = 1 - d / R;
	return u * u;
}

function quarkBlob(x, y, ring) {
	const r2 = QUARK_BLOB_R * QUARK_BLOB_R;
	let d = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		const st = qstate[i];
		if (ring ? (st !== Q_RING && st !== Q_DOCK) : st !== Q_FREE) continue;
		const dx = qx[i] - x;
		const dy = qy[i] - y;
		const d2 = dx * dx + dy * dy;
		if (d2 >= r2) continue;
		d += (qr[i] + qg[i] + qb[i]) * kernel(Math.sqrt(d2), QUARK_BLOB_R);
	}
	return d;
}

function freeBlob(x, y) {
	return quarkBlob(x, y, false);
}

// Pool exhaustion never drops matter: the payload rides on the nearest live quark
function mergeIntoNearest(x, y, vx, vy, r, g, b) {
	let best = -1;
	let bestD2 = Infinity;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] === Q_NONE) continue;
		const dx = qx[i] - x;
		const dy = qy[i] - y;
		const d2 = dx * dx + dy * dy + (qstate[i] === Q_RING ? 1e12 : 0);
		if (d2 < bestD2) {
			bestD2 = d2;
			best = i;
		}
	}
	addPayload(best, vx, vy, r, g, b);
}

function addPayload(i, vx, vy, r, g, b) {
	const m = r + g + b;
	const m0 = qr[i] + qg[i] + qb[i];
	qvx[i] = (qvx[i] * m0 + vx * m) / (m0 + m);
	qvy[i] = (qvy[i] * m0 + vy * m) / (m0 + m);
	qr[i] += r;
	qg[i] += g;
	qb[i] += b;
	qdom[i] = dominantOf(qr[i], qg[i], qb[i]);
	if (qstate[i] === Q_RING) recalcNeb(qneb[i]);
}

function freshQuarkNear(x, y) {
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] !== Q_FREE || qage[i] > Q_MERGE_AGE) continue;
		const dx = qx[i] - x;
		const dy = qy[i] - y;
		if (dx * dx + dy * dy < Q_MERGE_R * Q_MERGE_R) return i;
	}
	return -1;
}

function nebulaBlob(x, y, skip) {
	let d = 0;
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || k === skip) continue;
		const dx = x - nx[k];
		const dy = y - ny[k];
		d += nmass[k] * kernel(Math.sqrt(dx * dx + dy * dy), ringR(k) * 1.4);
	}
	return d;
}

function shadowAt(w, x, y) {
	let s = 0;
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const dx = x - w.x[i];
		const dy = y - w.y[i];
		const R = w.rad[i] * SHADOW_SPAN + SHADOW_PAD;
		const str = SHADOW_BASE + SHADOW_MASS_K * Math.min(w.mass[i], SHADOW_MASS_CAP);
		s += str * kernel(Math.sqrt(dx * dx + dy * dy), R);
	}
	return s;
}

function densityAt(w, x, y) {
	return freeBlob(x, y) + nebulaBlob(x, y, -1) - shadowAt(w, x, y);
}

function updateDepletionTarget(w) {
	const withRings = !!flux.countRingQuarks;
	for (let y = 0; y < DEPLETION_ROWS; y++) {
		const py = w.arenaH * y / (DEPLETION_ROWS - 1);
		for (let x = 0; x < DEPLETION_COLS; x++) {
			const px = w.arenaW * x / (DEPLETION_COLS - 1);
			const i = y * DEPLETION_COLS + x;
			const ringD = withRings ? Math.max(quarkBlob(px, py, true), nebulaBlob(px, py, -1)) : 0;
			const density = quarkBlob(px, py, false) + ringD;
			// Bounding density keeps even a massive burst from defeating the time smoothing.
			depletionTarget[i] = Math.min(DEPLETION_DENSITY_CAP, Math.max(0, density - antiquarkField[i]));
		}
	}
}

function depositAntiquarks(x, y, mass) {
	if (!fluxWorld || mass <= 0) return;
	const cw = fluxWorld.arenaW / (DEPLETION_COLS - 1);
	const ch = fluxWorld.arenaH / (DEPLETION_ROWS - 1);
	const x0 = Math.max(0, Math.ceil((x - QUARK_BLOB_R) / cw));
	const x1 = Math.min(DEPLETION_COLS - 1, Math.floor((x + QUARK_BLOB_R) / cw));
	const y0 = Math.max(0, Math.ceil((y - QUARK_BLOB_R) / ch));
	const y1 = Math.min(DEPLETION_ROWS - 1, Math.floor((y + QUARK_BLOB_R) / ch));
	for (let gy = y0; gy <= y1; gy++) {
		const dy = gy * ch - y;
		for (let gx = x0; gx <= x1; gx++) {
			const dx = gx * cw - x;
			antiquarkField[gy * DEPLETION_COLS + gx] += mass * kernel(Math.sqrt(dx * dx + dy * dy), QUARK_BLOB_R);
		}
	}
}

function relaxDepletionField(dt) {
	const blend = 1 - Math.exp(-dt / DEPLETION_RELAX);
	for (let i = 0; i < depletionField.length; i++) {
		depletionField[i] += (depletionTarget[i] - depletionField[i]) * blend;
	}
}

// Halo anchors ease toward their circles so a moved circle's oasis trails it and Zone D
// boundaries glide instead of teleporting on scan cadence
function glideMatterHalos(w, dt) {
	const blend = 1 - Math.exp(-dt / MATTER_RELAX);
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i] || !matterSeen[i]) continue;
		matterGlideX[i] += (w.x[i] - matterGlideX[i]) * blend;
		matterGlideY[i] += (w.y[i] - matterGlideY[i]) * blend;
	}
}

// Circle halos bake at scan cadence with their anchors snapshotted, so a query can subtract a
// circle's own baked kernel exactly (bilinear error only) instead of carrying a ghost of it
function updateMatterField(w) {
	matterField.fill(0);
	const cw = w.arenaW / (MATTER_COLS - 1);
	const ch = w.arenaH / (MATTER_ROWS - 1);
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) {
			matterSeen[i] = 0;
			continue;
		}
		if (!matterSeen[i]) {
			matterGlideX[i] = w.x[i];
			matterGlideY[i] = w.y[i];
			matterSeen[i] = 1;
		}
		const cx = matterGlideX[i];
		const cy = matterGlideY[i];
		matterQx[i] = cx;
		matterQy[i] = cy;
		const gx0 = Math.max(0, Math.ceil((cx - MATTER_R) / cw));
		const gx1 = Math.min(MATTER_COLS - 1, Math.floor((cx + MATTER_R) / cw));
		const gy0 = Math.max(0, Math.ceil((cy - MATTER_R) / ch));
		const gy1 = Math.min(MATTER_ROWS - 1, Math.floor((cy + MATTER_R) / ch));
		for (let gy = gy0; gy <= gy1; gy++) {
			const dy = gy * ch - cy;
			const row = gy * MATTER_COLS;
			for (let gx = gx0; gx <= gx1; gx++) {
				const dx = gx * cw - cx;
				const d = Math.sqrt(dx * dx + dy * dy);
				if (d >= MATTER_R) continue;
				const u = 1 - d / MATTER_R;
				matterField[row + gx] += MATTER_UNIT * u * u;
			}
		}
	}
}

function gridValueAt(f, cols, rows, w, x, y) {
	const gx = Math.max(0, Math.min(cols - 1, x / w.arenaW * (cols - 1)));
	const gy = Math.max(0, Math.min(rows - 1, y / w.arenaH * (rows - 1)));
	const x0 = Math.min(cols - 2, Math.floor(gx));
	const y0 = Math.min(rows - 2, Math.floor(gy));
	const fx = gx - x0;
	const fy = gy - y0;
	const i = y0 * cols + x0;
	const a = f[i] * (1 - fx) + f[i + 1] * fx;
	const b = f[i + cols] * (1 - fx) + f[i + cols + 1] * fx;
	return a * (1 - fy) + b * fy;
}

function depletionValueAt(w, x, y) {
	return gridValueAt(depletionField, DEPLETION_COLS, DEPLETION_ROWS, w, x, y);
}

function matterValueAt(w, x, y) {
	return gridValueAt(matterField, MATTER_COLS, MATTER_ROWS, w, x, y);
}

// A queried circle's own halo contribution, evaluated from its baked position
function matterUnitAt(w, x, y, skip) {
	if (skip < 0 || skip >= w.MAX_CIRCLES || !w.alive[skip]) return 0;
	const dx = x - matterQx[skip];
	const dy = y - matterQy[skip];
	const d = Math.sqrt(dx * dx + dy * dy);
	if (d >= MATTER_R) return 0;
	const u = 1 - d / MATTER_R;
	return MATTER_UNIT * u * u;
}

// Depletion seen by the queried circles: skip1/skip2 exclude the actors themselves, so a lone
// circle in a void still burns and a touching pair still meets Zone D rules
function densityValueAt(w, x, y, skip1 = -1, skip2 = -1) {
	return depletionValueAt(w, x, y) + matterValueAt(w, x, y) - matterUnitAt(w, x, y, skip1) - matterUnitAt(w, x, y, skip2);
}

function depletedAt(w, x, y, skip1 = -1, skip2 = -1) {
	return densityValueAt(w, x, y, skip1, skip2) < DEPLETION_THRESHOLD;
}

function burnDepletedCircles(w, dt) {
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i] || !depletedAt(w, w.x[i], w.y[i], i, -1)) continue;
		let amount = Math.min(w.mass[i], flux.DEPLETION_BURN * dt);
		if (w.mass[i] - amount < w.MIN_MASS) amount = w.mass[i];
		const f = amount / w.mass[i];
		const r = w.r[i] * f;
		const g = w.g[i] * f;
		const b = w.b[i] * f;
		w.r[i] -= r;
		w.g[i] -= g;
		w.b[i] -= b;
		spawnQuark(w.x[i], w.y[i], w.vx[i], w.vy[i], r, g, b);
		w.syncCircle(i);
	}
}

function clearanceOK(w, x, y) {
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const dx = x - w.x[i];
		const dy = y - w.y[i];
		const rr = w.rad[i] * SHADOW_SPAN + SHADOW_PAD + 14;
		if (dx * dx + dy * dy < rr * rr) return false;
	}
	return true;
}

function aliveCircles(w) {
	let n = 0;
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (w.alive[i]) n++;
	}
	return n;
}

function ringR(k) {
	return 3 * QUARK_SIZE * Math.sqrt(Math.max(1, ncount[k]));
}

function ringDist(k, band) {
	return ringR(k) * (0.5 + 0.5 * band);
}

function recalcNeb(k) {
	let mass = 0;
	let count = 0;
	let sr = 0;
	let sg = 0;
	let sb = 0;
	let inertia = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] !== Q_RING || qneb[i] !== k) continue;
		const m = qr[i] + qg[i] + qb[i];
		mass += m;
		count++;
		sr += qr[i];
		sg += qg[i];
		sb += qb[i];
		const d = ringDist(k, qband[i]);
		inertia += m * d * d;
	}
	nmass[k] = mass;
	ncount[k] = count;
	nr[k] = sr;
	ng[k] = sg;
	nb[k] = sb;
	nI[k] = inertia;
}

function captureQuark(i, k, keepSlot) {
	const rvx = qvx[i] - nvx[k];
	const rvy = qvy[i] - nvy[k];
	const m = qr[i] + qg[i] + qb[i];
	const mNext = nmass[k] + m;
	// Mass-weighted blend keeps the nebula drift momentum-conserving on capture
	nvx[k] = (nvx[k] * nmass[k] + m * qvx[i]) / mNext;
	nvy[k] = (nvy[k] * nmass[k] + m * qvy[i]) / mNext;
	const rx = qx[i] - nx[k];
	const ry = qy[i] - ny[k];
	nL[k] += m * (rx * rvy - ry * rvx);
	qstate[i] = Q_RING;
	qneb[i] = k;
	if (!keepSlot) {
		qphase[i] = Math.atan2(ry, rx) + (frand() - 0.5) * 0.8;
		qband[i] = frand();
	}
	recalcNeb(k);
}

function releaseQuark(i, k) {
	const m = qr[i] + qg[i] + qb[i];
	const d = ringDist(k, qband[i]);
	const ang = nang[k] + qphase[i];
	const ca = Math.cos(ang);
	const sa = Math.sin(ang);
	qx[i] = nx[k] + ca * d;
	qy[i] = ny[k] + sa * d;
	// Evaporation keeps the ring's tangential velocity plus a small radial kick
	qvx[i] = nvx[k] - sa * nspin[k] * d + ca * 8;
	qvy[i] = nvy[k] + ca * nspin[k] * d + sa * 8;
	qstate[i] = Q_FREE;
	qneb[i] = -1;
	qage[i] = 0;
	nL[k] -= d * d * m * nspin[k];
	recalcNeb(k);
	if (ncount[k] <= 0) nal[k] = 0;
}

function allocQuark() {
	for (let t = 0; t < MAX_QUARKS; t++) {
		const i = qCursor;
		qCursor = (qCursor + 1) % MAX_QUARKS;
		if (qstate[i] === Q_NONE) return i;
	}
	return -1;
}

function spawnQuark(x, y, vx, vy, r, g, b) {
	depositAntiquarks(x, y, r + g + b);
	// Per-step trickles (sizzle contact, generator burn) grow one fresh quark instead of flooding the pool
	const host = r + g + b < Q_MERGE_MASS ? freshQuarkNear(x, y) : -1;
	if (host >= 0) {
		addPayload(host, vx, vy, r, g, b);
		return;
	}
	const i = allocQuark();
	if (i < 0) {
		mergeIntoNearest(x, y, vx, vy, r, g, b);
		return;
	}
	qx[i] = x;
	qy[i] = y;
	qvx[i] = vx;
	qvy[i] = vy;
	qr[i] = r;
	qg[i] = g;
	qb[i] = b;
	qage[i] = 0;
	qdom[i] = dominantOf(r, g, b);
	qstate[i] = Q_FREE;
	qneb[i] = -1;
}

function spawnCone(x, y, dirAng, spread, spdMin, spdMax, dvx, dvy, tr, tg, tb, n) {
	const per = 1 / n;
	for (let s = 0; s < n; s++) {
		const a = dirAng + (frand() - 0.5) * spread;
		const spd = spdMin + frand() * (spdMax - spdMin);
		spawnQuark(x, y, dvx + Math.cos(a) * spd, dvy + Math.sin(a) * spd, tr * per, tg * per, tb * per);
	}
}

function onAnnihilate(x, y, tnx, tny, vax, vay, dr, dg, db) {
	const payload = dr + dg + db;
	if (payload <= 0 || !fluxWorld) return;
	// Quarks blast sideways out of the collision line: ±90° off the normal, hot
	const n = Math.max(1, Math.min(6, Math.round(payload / 2.5)));
	const side = frand() < 0.5 ? -1 : 1;
	spawnCone(x, y, Math.atan2(tnx * side, -tny * side), 0.7, Q_SPEED_MIN, Q_SPEED_MAX, vax * 0.5, vay * 0.5, dr, dg, db, n);
}

function onExhaust(x, y, er, eg, eb) {
	const payload = er + eg + eb;
	if (payload <= 0 || !fluxWorld) return;
	const n = Math.max(1, Math.min(4, Math.ceil(payload / 6)));
	spawnCone(x, y, 0, FTAU, 0, EXHAUST_SPEED, 0, 0, er, eg, eb, n);
}

function onDust(x, y, r, g, b) {
	if (r + g + b > 0) spawnQuark(x, y, 0, 0, r, g, b);
}

function takeNebulaQuarks(k, target) {
	let n = 0;
	let removed = 0;
	let tr = 0;
	let tg = 0;
	let tb = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] === Q_RING && qneb[i] === k) ringScratch[n++] = i;
	}
	for (let s = n - 1; s > 0; s--) {
		const j = (frand() * (s + 1)) | 0;
		const tmp = ringScratch[s];
		ringScratch[s] = ringScratch[j];
		ringScratch[j] = tmp;
	}
	for (let s = 0; s < n && removed < target; s++) {
		const i = ringScratch[s];
		removed += qr[i] + qg[i] + qb[i];
		tr += qr[i];
		tg += qg[i];
		tb += qb[i];
		qr[i] = 0;
		qg[i] = 0;
		qb[i] = 0;
		qstate[i] = Q_NONE;
	}
	recalcNeb(k);
	if (ncount[k] <= 0) nal[k] = 0;
	return { r: tr, g: tg, b: tb };
}

function freeMassInDisc(x, y) {
	let avail = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] !== Q_FREE) continue;
		const dx = qx[i] - x;
		const dy = qy[i] - y;
		if (dx * dx + dy * dy <= CONDENSE_R * CONDENSE_R) avail += qr[i] + qg[i] + qb[i];
	}
	return avail;
}

function takeFreeQuarksInDisc(x, y, target) {
	let removed = 0;
	let tr = 0;
	let tg = 0;
	let tb = 0;
	for (let i = 0; i < MAX_QUARKS && removed < target; i++) {
		if (qstate[i] !== Q_FREE) continue;
		const dx = qx[i] - x;
		const dy = qy[i] - y;
		if (dx * dx + dy * dy > CONDENSE_R * CONDENSE_R) continue;
		removed += qr[i] + qg[i] + qb[i];
		tr += qr[i];
		tg += qg[i];
		tb += qb[i];
		qr[i] = 0;
		qg[i] = 0;
		qb[i] = 0;
		qstate[i] = Q_NONE;
	}
	return { r: tr, g: tg, b: tb };
}

function scatterPayload(x, y, r, g, b) {
	spawnCone(x, y, 0, FTAU, 0, EXHAUST_SPEED, 0, 0, r, g, b, 2);
}

function startTelegraph(x, y, mr, mg, mb, src) {
	const slot = np++;
	pt[slot] = TELEGRAPH_T;
	pdx[slot] = x;
	pdy[slot] = y;
	pmr[slot] = mr;
	pmg[slot] = mg;
	pmb[slot] = mb;
	ppair[slot] = frand() < 0.5 ? 0 : 1;
	psrc[slot] = src;
	pr1[slot] = fluxWorld.RAD_SCALE * Math.sqrt((mr + mg + mb) * 0.5) * 0.85;
	pr0[slot] = src >= 0 ? ringR(src) * 0.85 : CONDENSE_R * 0.5;
	nucCd = NUC_COOLDOWN;
}

function spawnPair(slot) {
	const w = fluxWorld;
	const hr = pmr[slot] * 0.5;
	const hg = pmg[slot] * 0.5;
	const hb = pmb[slot] * 0.5;
	const ang = frand() * FTAU;
	const dx = Math.cos(ang);
	const dy = Math.sin(ang);
	const sep = w.RAD_SCALE * Math.sqrt(hr + hg + hb) + 4;
	const src = psrc[slot];
	const dvx = src >= 0 ? nvx[src] : 0;
	const dvy = src >= 0 ? nvy[src] : 0;
	const x = pdx[slot];
	const y = pdy[slot];
	const sym1 = ppair[slot] === 0 ? w.SYM_PLUS : w.SYM_UP;
	const sym2 = ppair[slot] === 0 ? w.SYM_MINUS : w.SYM_DOWN;
	const i1 = w.spawn(x + dx * sep, y + dy * sep, dvx + dx * PAIR_DRIFT, dvy + dy * PAIR_DRIFT, hr, hg, hb, sym1);
	if (i1 < 0) {
		scatterPayload(x, y, pmr[slot], pmg[slot], pmb[slot]);
		return;
	}
	const i2 = w.spawn(x - dx * sep, y - dy * sep, dvx - dx * PAIR_DRIFT, dvy - dy * PAIR_DRIFT, hr, hg, hb, sym2);
	if (i2 < 0) scatterPayload(x, y, hr, hg, hb);
}

function updatePending(dt) {
	for (let k = 0; k < np; k++) {
		pt[k] -= dt;
		if (pt[k] > 0) continue;
		spawnPair(k);
		np--;
		if (k < np) {
			pdx[k] = pdx[np];
			pdy[k] = pdy[np];
			pt[k] = pt[np];
			pr0[k] = pr0[np];
			pr1[k] = pr1[np];
			pmr[k] = pmr[np];
			pmg[k] = pmg[np];
			pmb[k] = pmb[np];
			ppair[k] = ppair[np];
			psrc[k] = psrc[np];
		}
		k--;
	}
}

function nucleationCapsOK(w) {
	return np < MAX_PENDING && nucCd <= 0 && aliveCircles(w) < SPAWN_CIRCLE_CAP;
}

function triggerNebulae(w, dt) {
	if (!nucleationCapsOK(w)) return;
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || nmass[k] < PAIR_MIN) continue;
		const ang = frand() * FTAU;
		const rr = ringR(k) * 0.75;
		const x = nx[k] + Math.cos(ang) * rr;
		const y = ny[k] + Math.sin(ang) * rr;
		if (!clearanceOK(w, x, y)) continue;
		const overlap = nebulaBlob(nx[k], ny[k], k) + freeBlob(nx[k], ny[k]);
		// Heavy rings shed pairs proportionally faster so homing consolidation never hoards matter
		const rate = NUC_RATE_A * (nmass[k] / PAIR_MIN) * (1 + overlap / THRESH);
		if (frand() >= rate * dt) continue;
		const target = Math.min(nmass[k] * PAIR_SHARE, PAIR_MAX);
		const got = takeNebulaQuarks(k, target);
		startTelegraph(x, y, got.r, got.g, got.b, k);
		return;
	}
}

function triggerVacuum(w, dt) {
	scanT += dt;
	if (scanT < VAC_SCAN_DT) return;
	scanT = 0;
	if (!nucleationCapsOK(w)) return;
	if (frand() >= 0.7) return;
	let bestD = 0;
	let bx = 0;
	let by = 0;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (qstate[i] !== Q_FREE) continue;
		const d = densityAt(w, qx[i], qy[i]);
		if (d > bestD) {
			bestD = d;
			bx = qx[i];
			by = qy[i];
		}
	}
	if (bestD < THRESH || !clearanceOK(w, bx, by)) return;
	const avail = freeMassInDisc(bx, by);
	if (avail < PAIR_MIN) return;
	const got = takeFreeQuarksInDisc(bx, by, Math.min(PAIR_MAX, avail));
	startTelegraph(bx, by, got.r, got.g, got.b, -1);
}

function updateNebulae(dt) {
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k]) continue;
		// 1:1 angular impulse from captures, relaxed and capped to 10x-slower rim speed
		const spinCap = SPIN_RIM_SPEED / Math.max(ringR(k), 20);
		let target = nI[k] > 1e-9 ? nL[k] / nI[k] : 0;
		if (target > spinCap) target = spinCap;
		else if (target < -spinCap) target = -spinCap;
		nspin[k] += (target - nspin[k]) * Math.min(1, SPIN_RELAX * dt);
		nang[k] += nspin[k] * dt;
		const damp = Math.max(0, 1 - DRIFT_DAMP * dt);
		nvx[k] *= damp;
		nvy[k] *= damp;
		const spd = Math.sqrt(nvx[k] * nvx[k] + nvy[k] * nvy[k]);
		if (spd > DRIFT_MAX) {
			nvx[k] *= DRIFT_MAX / spd;
			nvy[k] *= DRIFT_MAX / spd;
		}
		nx[k] += nvx[k] * dt;
		ny[k] += nvy[k] * dt;
		const rr = ringR(k);
		if (nx[k] < rr) {
			nx[k] = rr;
			nvx[k] = Math.abs(nvx[k]);
		} else if (nx[k] > fluxWorld.arenaW - rr) {
			nx[k] = fluxWorld.arenaW - rr;
			nvx[k] = -Math.abs(nvx[k]);
		}
		if (ny[k] < rr) {
			ny[k] = rr;
			nvy[k] = Math.abs(nvy[k]);
		} else if (ny[k] > fluxWorld.arenaH - rr) {
			ny[k] = fluxWorld.arenaH - rr;
			nvy[k] = -Math.abs(nvy[k]);
		}
	}
	for (let i = 0; i < MAX_QUARKS; i++) {
		const k = qneb[i];
		if (qstate[i] !== Q_RING || !nal[k]) continue;
		const d = ringDist(k, qband[i]);
		const ang = nang[k] + qphase[i];
		const ca = Math.cos(ang);
		const sa = Math.sin(ang);
		qx[i] = nx[k] + ca * d;
		qy[i] = ny[k] + sa * d;
		qvx[i] = nvx[k] - sa * nspin[k] * d;
		qvy[i] = nvy[k] + ca * nspin[k] * d;
		if (frand() < EVAP_RATE * dt) releaseQuark(i, k);
	}
}

function tryCaptureCrossing(i) {
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || ndom[k] !== qdom[i]) continue;
		const dx = qx[i] - nx[k];
		const dy = qy[i] - ny[k];
		const d2 = dx * dx + dy * dy;
		const outer = ringR(k) * 1.45;
		const inner = ringR(k) * 0.5;
		if (d2 < inner * inner || d2 > outer * outer) continue;
		captureQuark(i, k, false);
		return true;
	}
	return false;
}

function trySeekNebula(i, dt, range) {
	let bestK = -1;
	let bestD2 = 0;
	let bestScore = Infinity;
	// Distance discounted by ring mass: strays consolidate into heavy rings that can nucleate
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || ndom[k] !== qdom[i]) continue;
		const dx = nx[k] - qx[i];
		const dy = ny[k] - qy[i];
		const d2 = dx * dx + dy * dy;
		const score = d2 / (1 + nmass[k]);
		if (d2 < range * range && score < bestScore) {
			bestScore = score;
			bestD2 = d2;
			bestK = k;
		}
	}
	if (bestK < 0) return false;
	if (bestD2 <= ringR(bestK) * DOCK_ENTER * (ringR(bestK) * DOCK_ENTER)) {
		qstate[i] = Q_DOCK;
		qneb[i] = bestK;
		qdockT[i] = CAPTURE_DELAY_MIN + frand() * (CAPTURE_DELAY_MAX - CAPTURE_DELAY_MIN);
		qphase[i] = frand() * FTAU;
		qband[i] = frand();
		return true;
	}
	// Spiral approach: blend heading toward the center direction rotated off-axis
	const dx = (nx[bestK] - qx[i]) / Math.sqrt(bestD2);
	const dy = (ny[bestK] - qy[i]) / Math.sqrt(bestD2);
	const cross = dx * qvy[i] - dy * qvx[i];
	const side = cross >= 0 ? 1 : -1;
	const ca = Math.cos(side * SEEK_SPIRAL);
	const sa = Math.sin(side * SEEK_SPIRAL);
	const spd = Math.max(SEEK_SPEED_MIN, Math.sqrt(qvx[i] * qvx[i] + qvy[i] * qvy[i]));
	const blend = Math.min(1, SEEK_STEER * dt);
	qvx[i] += (dx * ca - dy * sa) * spd * blend - qvx[i] * blend;
	qvy[i] += (dy * ca + dx * sa) * spd * blend - qvy[i] * blend;
	return true;
}

function stepDocking(i, dt) {
	const k = qneb[i];
	if (!nal[k]) {
		qstate[i] = Q_FREE;
		qneb[i] = -1;
		return;
	}
	qdockT[i] -= dt;
	// The delay carries the quark past the rim onto its pre-chosen band slot
	const d = ringDist(k, qband[i]);
	const ang = nang[k] + qphase[i];
	const tx = nx[k] + Math.cos(ang) * d;
	const ty = ny[k] + Math.sin(ang) * d;
	const px = qx[i];
	const py = qy[i];
	const blend = Math.min(1, 3 * dt);
	qx[i] += (tx - qx[i]) * blend;
	qy[i] += (ty - qy[i]) * blend;
	qvx[i] = (qx[i] - px) / dt;
	qvy[i] = (qy[i] - py) / dt;
	if (qdockT[i] <= 0) captureQuark(i, k, true);
}

function tryMinimalNebula(w, i, dt) {
	if (qage[i] < NEB_AGE_MIN || qr[i] + qg[i] + qb[i] < NEB_QUARK_MIN) return;
	if (frand() >= NEB_RATE * dt) return;
	// Only same-color rings block founding: different colors may overlap and raise local density
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || ndom[k] !== qdom[i]) continue;
		const dx = qx[i] - nx[k];
		const dy = qy[i] - ny[k];
		const iso = ringR(k) * 1.5 + NEB_ISOLATION;
		if (dx * dx + dy * dy < iso * iso) return;
	}
	if (!clearanceOK(w, qx[i], qy[i])) return;
	const k = allocNebula();
	if (k < 0) return;
	nx[k] = qx[i];
	ny[k] = qy[i];
	nang[k] = frand() * FTAU;
	nspin[k] = 0;
	nL[k] = 0;
	nI[k] = 0;
	nmass[k] = 0;
	ncount[k] = 0;
	nvx[k] = 0;
	nvy[k] = 0;
	nphase[k] = frand() * FTAU;
	ndom[k] = qdom[i];
	nal[k] = 1;
	captureQuark(i, k, false);
	// Born from a moving quark: halve the inherited drift so mini-rings glide slowly
	nvx[k] *= 0.5;
	nvy[k] *= 0.5;
}

function allocNebula() {
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k]) return k;
	}
	return -1;
}

function updateQuarks(w, dt) {
	for (let i = 0; i < MAX_QUARKS; i++) {
		const st = qstate[i];
		if (st === Q_NONE || st === Q_RING) continue;
		if (st === Q_DOCK) {
			stepDocking(i, dt);
			continue;
		}
		const damp = Math.max(0, 1 - Q_DRAG * dt);
		qvx[i] *= damp;
		qvy[i] *= damp;
		qx[i] += qvx[i] * dt;
		qy[i] += qvy[i] * dt;
		if (qx[i] < 0) {
			qx[i] = -qx[i];
			qvx[i] = Math.abs(qvx[i]);
		} else if (qx[i] > fluxWorld.arenaW) {
			qx[i] = 2 * fluxWorld.arenaW - qx[i];
			qvx[i] = -Math.abs(qvx[i]);
		}
		if (qy[i] < 0) {
			qy[i] = -qy[i];
			qvy[i] = Math.abs(qvy[i]);
		} else if (qy[i] > fluxWorld.arenaH) {
			qy[i] = 2 * fluxWorld.arenaH - qy[i];
			qvy[i] = -Math.abs(qvy[i]);
		}
		qage[i] += dt;
		if (flux.seekMode && trySeekNebula(i, dt, SEEK_RANGE)) continue;
		// Old strays home to any same-color ring so no matter idles invisibly forever
		if (qage[i] > HOME_AGE && trySeekNebula(i, dt, HOME_RANGE)) continue;
		if (tryCaptureCrossing(i)) continue;
		tryMinimalNebula(w, i, dt);
	}
}

function stepFlux(w, dt) {
	fluxWorld = w;
	simT += dt;
	nucCd -= dt;
	updateNebulae(dt);
	updateQuarks(w, dt);
	glideMatterHalos(w, dt);
	depletionScanT += dt;
	if (depletionScanT >= DEPLETION_SCAN) {
		updateDepletionTarget(w);
		updateMatterField(w);
		depletionScanT %= DEPLETION_SCAN;
	}
	relaxDepletionField(dt);
	burnDepletedCircles(w, dt);
	triggerNebulae(w, dt);
	triggerVacuum(w, dt);
	updatePending(dt);
}

function seedNebula(w, idx) {
	const k = allocNebula();
	if (k < 0) return;
	// The middle seed pins to the arena center, hosting the ship spawn inside its live ring
	const mid = idx === 1;
	for (let t = 0; t < 8; t++) {
		const x = w.arenaW * (mid ? 0.5 : 0.22 + 0.28 * idx) + (frand() - 0.5) * (mid ? 60 : 240);
		const y = w.arenaH * (mid ? 0.5 : 0.3 + 0.4 * frand()) + (frand() - 0.5) * (mid ? 60 : 240);
		if (!mid && !clearanceOK(w, x, y)) continue;
		nx[k] = x;
		ny[k] = y;
		nang[k] = frand() * FTAU;
		nspin[k] = (frand() - 0.5) * 0.3;
		nL[k] = 0;
		nI[k] = 0;
		nmass[k] = 0;
		ncount[k] = 0;
		nvx[k] = 0;
		nvy[k] = 0;
		nphase[k] = frand() * FTAU;
		ndom[k] = idx % 3;
		nal[k] = 1;
		const n = 10 + ((frand() * 5) | 0);
		for (let s = 0; s < n; s++) {
			const i = allocQuark();
			if (i < 0) break;
			const m = 0.9 + frand() * 1.4;
			const dom = ndom[k];
			qr[i] = dom === 0 ? m * 0.7 : m * 0.15;
			qg[i] = dom === 1 ? m * 0.7 : m * 0.15;
			qb[i] = dom === 2 ? m * 0.7 : m * 0.15;
			qx[i] = x;
			qy[i] = y;
			qvx[i] = 0;
			qvy[i] = 0;
			qage[i] = 0;
			qdom[i] = dom;
			qstate[i] = Q_RING;
			qneb[i] = k;
			qphase[i] = frand() * FTAU;
			qband[i] = frand();
		}
		recalcNeb(k);
		for (let i = 0; i < MAX_QUARKS; i++) {
			if (qstate[i] !== Q_RING || qneb[i] !== k) continue;
			const d = ringDist(k, qband[i]);
			const ang = nang[k] + qphase[i];
			qx[i] = x + Math.cos(ang) * d;
			qy[i] = y + Math.sin(ang) * d;
		}
		return;
	}
}

function resetFlux(w, seed = 0x51f15e) {
	fluxWorld = w;
	fluxRng = seed | 0;
	qstate.fill(Q_NONE);
	qneb.fill(-1);
	nal.fill(0);
	np = 0;
	simT = 0;
	scanT = 0;
	nucCd = 0;
	qCursor = 0;
	seedNebula(w, 0);
	seedNebula(w, 1);
	seedNebula(w, 2);
	depletionScanT = 0;
	depletionField.fill(0);
	depletionTarget.fill(0);
	antiquarkField.fill(0);
	matterField.fill(0);
	matterGlideX.fill(0);
	matterGlideY.fill(0);
	matterSeen.fill(0);
	matterQx.fill(0);
	matterQy.fill(0);
	updateDepletionTarget(w);
	depletionField.set(depletionTarget);
	updateMatterField(w);
}

if (typeof module !== 'undefined') module.exports = flux;
