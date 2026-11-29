// owns: annihilation/exhaust/dust quarks, vacuum flux grid, nebula rings, condensation telegraphs, pair nucleation
// edit for: quark lifecycle, ring capture/rotation, density thresholds, circle spawning

const MAX_QUARKS = 384;
const MAX_NEBULAE = 12;
const MAX_PENDING = 3;

const Q_NONE = 0;
const Q_FREE = 1;
const Q_RING = 2;
const Q_DOCK = 3;

const QUARK_SIZE = 7;
const QUARK_DUST = 0.05;
const Q_SPEED_MIN = 240;
const Q_SPEED_MAX = 380;
const EXHAUST_SPEED = 30;
const Q_DRAG = 0.1;
const DEPOSIT_RATE = 0.45;
const SPIN_RIM_SPEED = 30;
const SPIN_RELAX = 1.8;
const DRIFT_MAX = 14;
const DRIFT_DAMP = 0.4;
const EVAP_RATE = 0.02;
const BREATHE_AMP = 0.04;
const BREATHE_RATE = 0.9;

const FLUX_CELL = 80;
const GW_MAX = 64;
const GH_MAX = 40;
const CELL_CAP = 18;
const GRID_BLOB_R = 150;

const THRESH = 11;
const VAC_SCAN_DT = 0.3;
const VAC_MIN_CELL = 2;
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

const gR = new Float64Array(GW_MAX * GH_MAX);
const gG = new Float64Array(GW_MAX * GH_MAX);
const gB = new Float64Array(GW_MAX * GH_MAX);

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

const ringScratch = new Int32Array(MAX_QUARKS);

let gw = 30;
let gh = 20;
let simT = 0;
let scanT = 0;
let nucCd = 0;
let qCursor = 0;
let np = 0;
let fluxRng = 0x51f15e;
let fluxWorld = null;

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
	seekMode: false,
	qx, qy, qvx, qvy, qr, qg, qb, qage, qphase, qband, qdockT, qstate, qdom, qneb,
	nal, nx, ny, nvx, nvy, nang, nspin, nL, nI, nmass, ncount, nr, ng, nb, nphase, ndom,
	gR, gG, gB,
	pdx, pdy, pt, pr0, pr1, pmr, pmg, pmb, ppair, psrc,
	get simT() { return simT; },
	get np() { return np; },
	get gw() { return gw; },
	get gh() { return gh; },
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

function cellIndex(x, y) {
	let cx = (x / FLUX_CELL) | 0;
	let cy = (y / FLUX_CELL) | 0;
	if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1;
	if (cy < 0) cy = 0; else if (cy >= gh) cy = gh - 1;
	return cy * gw + cx;
}

function cellSum(ci) {
	return gR[ci] + gG[ci] + gB[ci];
}

// The cap is a preference, never a loss: overflow walks to the least-full neighbor
// so the conservation ledger stays exact even in saturated fog.
function depositAt(x, y, r, g, b) {
	let ci = cellIndex(x, y);
	for (let hop = 0; hop < 9; hop++) {
		const need = r + g + b;
		if (need <= 1e-12) return;
		const room = CELL_CAP - cellSum(ci);
		const take = room > 0 && need < room ? 1 : room > 0 ? room / need : 0;
		gR[ci] += r * take;
		gG[ci] += g * take;
		gB[ci] += b * take;
		r -= r * take;
		g -= g * take;
		b -= b * take;
		if (r + g + b <= 1e-12) return;
		const cx = ci % gw;
		const cy = (ci / gw) | 0;
		let best = -1;
		let bestRoom = -1;
		for (let dy = -1; dy <= 1; dy++) {
			const yy = cy + dy;
			if (yy < 0 || yy >= gh) continue;
			for (let dx = -1; dx <= 1; dx++) {
				const xx = cx + dx;
				if (xx < 0 || xx >= gw) continue;
				const n = yy * gw + xx;
				const rm = CELL_CAP - cellSum(n);
				if (rm > bestRoom) {
					bestRoom = rm;
					best = n;
				}
			}
		}
		if (best < 0 || best === ci) break;
		ci = best;
	}
	gR[ci] += r;
	gG[ci] += g;
	gB[ci] += b;
}

function gridBlob(x, y) {
	const cx = (x / FLUX_CELL) | 0;
	const cy = (y / FLUX_CELL) | 0;
	let d = 0;
	for (let dy = -2; dy <= 2; dy++) {
		const yy = cy + dy;
		if (yy < 0 || yy >= gh) continue;
		for (let dx = -2; dx <= 2; dx++) {
			const xx = cx + dx;
			if (xx < 0 || xx >= gw) continue;
			const ci = yy * gw + xx;
			const m = cellSum(ci);
			if (m <= 0) continue;
			const ddx = (xx + 0.5) * FLUX_CELL - x;
			const ddy = (yy + 0.5) * FLUX_CELL - y;
			d += m * kernel(Math.sqrt(ddx * ddx + ddy * ddy), GRID_BLOB_R);
		}
	}
	return d;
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
	return gridBlob(x, y) + nebulaBlob(x, y, -1) - shadowAt(w, x, y);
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
	nL[k] -= d * d * m * nspin[k];
	recalcNeb(k);
	if (ncount[k] <= 0) nal[k] = 0;
}

function allocQuark() {
	for (let t = 0; t < MAX_QUARKS; t++) {
		const i = qCursor;
		qCursor = (qCursor + 1) % MAX_QUARKS;
		if (qstate[i] === Q_NONE) return i;
		// Recycled free quarks hand their remaining mass to the grid before reuse
		if (qstate[i] === Q_FREE && qage[i] > 4) {
			depositAt(qx[i], qy[i], qr[i], qg[i], qb[i]);
			return i;
		}
	}
	return -1;
}

function spawnQuark(x, y, vx, vy, r, g, b) {
	const i = allocQuark();
	if (i < 0) {
		depositAt(x, y, r, g, b);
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
	if (r + g + b > 0) depositAt(x, y, r, g, b);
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

function gridMassInDisc(x, y) {
	const cx = (x / FLUX_CELL) | 0;
	const cy = (y / FLUX_CELL) | 0;
	const span = Math.ceil(CONDENSE_R / FLUX_CELL);
	let avail = 0;
	for (let dy = -span; dy <= span; dy++) {
		const yy = cy + dy;
		if (yy < 0 || yy >= gh) continue;
		for (let dx = -span; dx <= span; dx++) {
			const xx = cx + dx;
			if (xx < 0 || xx >= gw) continue;
			const cxx = (xx + 0.5) * FLUX_CELL - x;
			const cyy = (yy + 0.5) * FLUX_CELL - y;
			if (cxx * cxx + cyy * cyy > CONDENSE_R * CONDENSE_R) continue;
			avail += cellSum(yy * gw + xx);
		}
	}
	return avail;
}

function consumeGridDisc(x, y, f) {
	const cx = (x / FLUX_CELL) | 0;
	const cy = (y / FLUX_CELL) | 0;
	const span = Math.ceil(CONDENSE_R / FLUX_CELL);
	let tr = 0;
	let tg = 0;
	let tb = 0;
	for (let dy = -span; dy <= span; dy++) {
		const yy = cy + dy;
		if (yy < 0 || yy >= gh) continue;
		for (let dx = -span; dx <= span; dx++) {
			const xx = cx + dx;
			if (xx < 0 || xx >= gw) continue;
			const cxx = (xx + 0.5) * FLUX_CELL - x;
			const cyy = (yy + 0.5) * FLUX_CELL - y;
			if (cxx * cxx + cyy * cyy > CONDENSE_R * CONDENSE_R) continue;
			const ci = yy * gw + xx;
			tr += gR[ci] * f;
			tg += gG[ci] * f;
			tb += gB[ci] * f;
			gR[ci] -= gR[ci] * f;
			gG[ci] -= gG[ci] * f;
			gB[ci] -= gB[ci] * f;
		}
	}
	return { r: tr, g: tg, b: tb };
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
		depositAt(x, y, pmr[slot], pmg[slot], pmb[slot]);
		return;
	}
	const i2 = w.spawn(x - dx * sep, y - dy * sep, dvx - dx * PAIR_DRIFT, dvy - dy * PAIR_DRIFT, hr, hg, hb, sym2);
	if (i2 < 0) depositAt(x, y, hr, hg, hb);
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
		const overlap = nebulaBlob(nx[k], ny[k], k) + gridBlob(nx[k], ny[k]);
		const rate = NUC_RATE_A * (1 + overlap / THRESH);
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
	for (let cy = 0; cy < gh; cy++) {
		for (let cx = 0; cx < gw; cx++) {
			const ci = cy * gw + cx;
			if (cellSum(ci) < VAC_MIN_CELL) continue;
			const x = (cx + 0.5) * FLUX_CELL;
			const y = (cy + 0.5) * FLUX_CELL;
			const d = densityAt(w, x, y);
			if (d > bestD) {
				bestD = d;
				bx = x;
				by = y;
			}
		}
	}
	if (bestD < THRESH || !clearanceOK(w, bx, by)) return;
	const avail = gridMassInDisc(bx, by);
	if (avail < PAIR_MIN) return;
	const target = Math.min(PAIR_MAX, avail);
	const got = consumeGridDisc(bx, by, target / avail);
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

function trySeekNebula(i, dt) {
	let bestK = -1;
	let bestD2 = SEEK_RANGE * SEEK_RANGE;
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k] || ndom[k] !== qdom[i]) continue;
		const dx = nx[k] - qx[i];
		const dy = ny[k] - qy[i];
		const d2 = dx * dx + dy * dy;
		if (d2 < bestD2) {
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
	const spd = Math.max(40, Math.sqrt(qvx[i] * qvx[i] + qvy[i] * qvy[i]));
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
	if (cellSum(cellIndex(qx[i], qy[i])) > 1) return;
	for (let k = 0; k < MAX_NEBULAE; k++) {
		if (!nal[k]) continue;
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
		// Circle shadows push the flux out: quarks hold their cargo until clear space
		const sup = shadowAt(w, qx[i], qy[i]);
		const scale = sup >= SHADOW_BASE ? 0 : 1 - sup / SHADOW_BASE;
		if (scale > 0) {
			const dep = Math.min(1, DEPOSIT_RATE * scale * dt);
			depositAt(qx[i], qy[i], qr[i] * dep, qg[i] * dep, qb[i] * dep);
			qr[i] -= qr[i] * dep;
			qg[i] -= qg[i] * dep;
			qb[i] -= qb[i] * dep;
		}
		if (qr[i] + qg[i] + qb[i] < QUARK_DUST) {
			depositAt(qx[i], qy[i], qr[i], qg[i], qb[i]);
			qr[i] = 0;
			qg[i] = 0;
			qb[i] = 0;
			qstate[i] = Q_NONE;
			continue;
		}
		if (flux.seekMode && trySeekNebula(i, dt)) continue;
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
	triggerNebulae(w, dt);
	triggerVacuum(w, dt);
	updatePending(dt);
}

function seedNebula(w, idx) {
	const k = allocNebula();
	if (k < 0) return;
	for (let t = 0; t < 8; t++) {
		const x = w.arenaW * (0.22 + 0.28 * idx) + (frand() - 0.5) * 240;
		const y = w.arenaH * (0.3 + 0.4 * frand()) + (frand() - 0.5) * 240;
		if (!clearanceOK(w, x, y)) continue;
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
		return;
	}
}

function resetFlux(w, seed = 0x51f15e) {
	fluxWorld = w;
	fluxRng = seed | 0;
	gw = Math.min(GW_MAX, Math.max(4, Math.ceil(w.arenaW / FLUX_CELL)));
	gh = Math.min(GH_MAX, Math.max(4, Math.ceil(w.arenaH / FLUX_CELL)));
	qstate.fill(Q_NONE);
	qneb.fill(-1);
	nal.fill(0);
	gR.fill(0);
	gG.fill(0);
	gB.fill(0);
	np = 0;
	simT = 0;
	scanT = 0;
	nucCd = 0;
	qCursor = 0;
	seedNebula(w, 0);
	seedNebula(w, 1);
	seedNebula(w, 2);
}

if (typeof module !== 'undefined') module.exports = flux;
