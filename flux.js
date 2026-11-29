// owns: annihilation/exhaust quarks, vacuum-flux nebula rings, seeded Catalyst-bias metaball field,
//       temporal player/circle clearance, capture/seeding/condensation logic, and pair-nucleation telegraphs
// edit for: quark/ring SoA, density grid tuning, condensation thresholds, pair spawning

const MAX_QUARKS = 1024;
const MAX_RINGS = 16;
const MAX_PENDING = 4;
const GRID_CELL = 40;
const GW_MAX = 64;
const GH_MAX = 48;
const QUARK_R = 3.2;
const TWO_PI = Math.PI * 2;
const PAD_G3 = 4.6; // sum of the 3x3 gaussian kernel
const COOLDOWN_S = 0.6;
const COOLDOWN_CELLS = 2;
const SPAWN_INTERVAL_S = 0.45;
const PAIR_DRIFT = 12;
const PAIR_GAP = 2;
const RING_MIN_MASS = 1e-3;
const SPAWN_BUDGET = 2;

const Q_FREE = 0;
const Q_CAPTURE = 1;
const Q_RESIDE = 2;

const G3 = [
	0.30 / PAD_G3, 0.60 / PAD_G3, 0.30 / PAD_G3,
	0.60 / PAD_G3, 1.00 / PAD_G3, 0.60 / PAD_G3,
	0.30 / PAD_G3, 0.60 / PAD_G3, 0.30 / PAD_G3
];

// quark SoA
const qx = new Float64Array(MAX_QUARKS);
const qy = new Float64Array(MAX_QUARKS);
const qvx = new Float64Array(MAX_QUARKS);
const qvy = new Float64Array(MAX_QUARKS);
const qr = new Float64Array(MAX_QUARKS);
const qg = new Float64Array(MAX_QUARKS);
const qb = new Float64Array(MAX_QUARKS);
const qstate = new Uint8Array(MAX_QUARKS);
const qring = new Int16Array(MAX_QUARKS);
const qphase = new Float64Array(MAX_QUARKS);
const qdelay = new Float32Array(MAX_QUARKS);
const qage = new Float32Array(MAX_QUARKS);
const qalive = new Uint8Array(MAX_QUARKS);

// ring SoA
const ringX = new Float64Array(MAX_RINGS);
const ringY = new Float64Array(MAX_RINGS);
const ringVX = new Float64Array(MAX_RINGS);
const ringVY = new Float64Array(MAX_RINGS);
const ringMR = new Float64Array(MAX_RINGS);
const ringMG = new Float64Array(MAX_RINGS);
const ringMB = new Float64Array(MAX_RINGS);
const ringRad = new Float64Array(MAX_RINGS);
const ringL = new Float64Array(MAX_RINGS);
const ringOmega = new Float64Array(MAX_RINGS);
const ringDom = new Uint8Array(MAX_RINGS);
const ringAlive = new Uint8Array(MAX_RINGS);

// density grid + Catalyst-bias noise + temporal clearance + per-cell spawn cooldown
const density = new Float32Array(GW_MAX * GH_MAX);
const noise = new Float32Array(GW_MAX * GH_MAX);
const clearM = new Float32Array(GW_MAX * GH_MAX);
const cellCool = new Float32Array(GW_MAX * GH_MAX);

// spawn telegraph slots (pair appears after SPAWN_INTERVAL_S)
const pendX = new Float64Array(MAX_PENDING);
const pendY = new Float64Array(MAX_PENDING);
const pendR = new Float64Array(MAX_PENDING);
const pendG = new Float64Array(MAX_PENDING);
const pendB = new Float64Array(MAX_PENDING);
const pendVX = new Float64Array(MAX_PENDING);
const pendVY = new Float64Array(MAX_PENDING);
const pendSymA = new Uint8Array(MAX_PENDING);
const pendSymB = new Uint8Array(MAX_PENDING);
const pendT = new Float32Array(MAX_PENDING);
const pendAlive = new Uint8Array(MAX_PENDING);

let gridW = 0;
let gridH = 0;
let fluxRngState = 0x9e3779b9;

function fluxRand() {
	fluxRngState = (fluxRngState ^ (fluxRngState << 13)) | 0;
	fluxRngState = (fluxRngState ^ (fluxRngState >>> 17)) | 0;
	fluxRngState = (fluxRngState ^ (fluxRngState << 5)) | 0;
	return ((fluxRngState >>> 0) / 4294967296);
}

function dom3(r, g, b) {
	if (r >= g && r >= b) return 0;
	if (g >= b) return 1;
	return 2;
}

function clamp(v, lo, hi) {
	return v < lo ? lo : v > hi ? hi : v;
}

function resetFlux(w, seed = 0x51f15e) {
	gridW = Math.min(GW_MAX, Math.ceil(w.arenaW / GRID_CELL));
	gridH = Math.min(GH_MAX, Math.ceil(w.arenaH / GRID_CELL));
	fluxRngState = (seed ^ Math.imul(w.arenaW, 31) ^ w.arenaH) | 0;
	if (!fluxRngState) fluxRngState = 0x9e3779b9;
	generateNoise();
	qalive.fill(0);
	ringAlive.fill(0);
	density.fill(0);
	clearM.fill(0);
	cellCool.fill(0);
	pendAlive.fill(0);
}

// seeded value noise so the same arena seed yields the same bias field
function generateNoise() {
	const LW = 9, LH = 7;
	const lat = new Float32Array(LW * LH);
	for (let i = 0; i < lat.length; i++) lat[i] = fluxRand();
	for (let j = 0; j < gridH; j++) {
		const v = gridH > 1 ? (j / (gridH - 1)) * (LH - 1) : 0;
		const j0 = v | 0;
		const j1 = j0 < LH - 1 ? j0 + 1 : j0;
		const fy = v - j0;
		const sy = fy * fy * (3 - 2 * fy);
		for (let i = 0; i < gridW; i++) {
			const u = gridW > 1 ? (i / (gridW - 1)) * (LW - 1) : 0;
			const i0 = u | 0;
			const i1 = i0 < LW - 1 ? i0 + 1 : i0;
			const fx = u - i0;
			const sx = fx * fx * (3 - 2 * fx);
			const a = lat[j0 * LW + i0] * (1 - sx) + lat[j0 * LW + i1] * sx;
			const b = lat[j1 * LW + i0] * (1 - sx) + lat[j1 * LW + i1] * sx;
			noise[j * gridW + i] = a * (1 - sy) + b * sy;
		}
	}
}

function freeQuarkSlot() {
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) return i;
	}
	return -1;
}

function spawnQuark(x, y, vx, vy, r, g, b) {
	if (r + g + b <= 0) return -1;
	const i = freeQuarkSlot();
	if (i < 0) return -1;
	qx[i] = x; qy[i] = y; qvx[i] = vx; qvy[i] = vy;
	qr[i] = r; qg[i] = g; qb[i] = b;
	qstate[i] = Q_FREE; qring[i] = -1; qphase[i] = 0; qdelay[i] = 0; qage[i] = 0;
	qalive[i] = 1;
	return i;
}

function killQuark(i) {
	if (qstate[i] !== Q_FREE && qring[i] >= 0) {
		const r = qring[i];
		ringMR[r] -= qr[i];
		ringMG[r] -= qg[i];
		ringMB[r] -= qb[i];
	}
	qalive[i] = 0;
	qstate[i] = Q_FREE;
	qring[i] = -1;
}

// A saturated pool coalesces incoming matter into an existing particle instead of losing it.
function mergeEmission(x, y, vx, vy, r, g, b) {
	let i = -1;
	for (let k = 0; k < MAX_QUARKS; k++) {
		if (qalive[k] && qstate[k] === Q_FREE) { i = k; break; }
	}
	if (i < 0) {
		i = 0;
		const ring = qring[i];
		ringMR[ring] -= qr[i]; ringMG[ring] -= qg[i]; ringMB[ring] -= qb[i];
		qstate[i] = Q_FREE; qring[i] = -1;
	}
	const oldMass = qr[i] + qg[i] + qb[i];
	const added = r + g + b;
	const total = oldMass + added;
	qvx[i] = (oldMass * qvx[i] + added * vx) / total;
	qvy[i] = (oldMass * qvy[i] + added * vy) / total;
	qr[i] += r; qg[i] += g; qb[i] += b;
}

function emitQuarks(x, y, bvx, bvy, tr, tg, tb, speed) {
	const tot = tr + tg + tb;
	if (tot <= 0) return;
	let free = 0;
	for (let i = 0; i < MAX_QUARKS; i++) if (!qalive[i]) free++;
	const pairs = Math.min(clamp(Math.ceil(tot / 6), 1, 4), free >> 1);
	if (!pairs) { mergeEmission(x, y, bvx, bvy, tr, tg, tb); return; }
	const n = pairs * 2;
	const r = tr / n, g = tg / n, b = tb / n;
	for (let p = 0; p < pairs; p++) {
		const ang = fluxRand() * TWO_PI;
		const jx = Math.cos(ang) * speed, jy = Math.sin(ang) * speed;
		spawnQuark(x, y, bvx + jx, bvy + jy, r, g, b);
		spawnQuark(x, y, bvx - jx, bvy - jy, r, g, b);
	}
}

// world.onAnnihilate hook: conserve destroyed RGB and momentum exactly into hot quarks
function onAnnihilate(cx, cy, nx, ny, vAvgX, vAvgY, tr, tg, tb) {
	emitQuarks(cx, cy, vAvgX, vAvgY, tr, tg, tb, flux.ANNIHIL_QUARK_SPEED);
}

// engine.onExhaust hook (Plan 0.5.1): cool vapor, no hot sizzle
function onExhaust(x, y, er, eg, eb) {
	emitQuarks(x, y, 0, 0, er, eg, eb, flux.EXHAUST_QUARK_SPEED);
}

function freeRingSlot() {
	for (let r = 0; r < MAX_RINGS; r++) {
		if (!ringAlive[r]) return r;
	}
	return -1;
}

function ringMass(r) {
	return ringMR[r] + ringMG[r] + ringMB[r];
}

function updateRingGeometry(r) {
	const m = ringMass(r);
	ringRad[r] = flux.RING_R0 + flux.RING_K * Math.sqrt(m);
	const I = m * ringRad[r] * ringRad[r];
	ringOmega[r] = I > 1e-9 ? clamp(ringL[r] / I, -flux.OMEGA_MAX, flux.OMEGA_MAX) : 0;
	ringDom[r] = dom3(ringMR[r], ringMG[r], ringMB[r]);
}

function foundRing(i) {
	const r = freeRingSlot();
	if (r < 0) return;
	ringX[r] = qx[i]; ringY[r] = qy[i];
	ringVX[r] = qvx[i]; ringVY[r] = qvy[i];
	ringMR[r] = qr[i]; ringMG[r] = qg[i]; ringMB[r] = qb[i];
	ringL[r] = 0; ringOmega[r] = 0;
	ringAlive[r] = 1;
	updateRingGeometry(r);
	qstate[i] = Q_RESIDE; qring[i] = r; qphase[i] = fluxRand() * TWO_PI;
	qx[i] = ringX[r] + ringRad[r] * Math.cos(qphase[i]);
	qy[i] = ringY[r] + ringRad[r] * Math.sin(qphase[i]);
}

function captureQuark(i, r) {
	const mq = qr[i] + qg[i] + qb[i];
	const mold = ringMass(r);
	const rx = qx[i] - ringX[r];
	const ry = qy[i] - ringY[r];
	const rlen = Math.hypot(rx, ry) || 1;
	const tx = -ry / rlen, ty = rx / rlen;
	const dvx = qvx[i] - ringVX[r];
	const dvy = qvy[i] - ringVY[r];
	const vtan = dvx * tx + dvy * ty;
	ringVX[r] = (mold * ringVX[r] + mq * qvx[i]) / (mold + mq);
	ringVY[r] = (mold * ringVY[r] + mq * qvy[i]) / (mold + mq);
	ringL[r] += mq * rlen * vtan;
	ringMR[r] += qr[i]; ringMG[r] += qg[i]; ringMB[r] += qb[i];
	updateRingGeometry(r);
	qstate[i] = Q_CAPTURE;
	qring[i] = r;
	qdelay[i] = flux.CAPTURE_DELAY_MIN +
		fluxRand() * (flux.CAPTURE_DELAY_MAX - flux.CAPTURE_DELAY_MIN);
}

function bounceQuarkWall(i, w) {
	const minX = QUARK_R, maxX = w.arenaW - QUARK_R;
	const minY = QUARK_R, maxY = w.arenaH - QUARK_R;
	if (qx[i] < minX) { qx[i] = minX; if (qvx[i] < 0) qvx[i] = -qvx[i]; }
	else if (qx[i] > maxX) { qx[i] = maxX; if (qvx[i] > 0) qvx[i] = -qvx[i]; }
	if (qy[i] < minY) { qy[i] = minY; if (qvy[i] < 0) qvy[i] = -qvy[i]; }
	else if (qy[i] > maxY) { qy[i] = maxY; if (qvy[i] > 0) qvy[i] = -qvy[i]; }
}

function farFromAll(i, w, dist) {
	for (let r = 0; r < MAX_RINGS; r++) {
		if (!ringAlive[r]) continue;
		if (Math.hypot(qx[i] - ringX[r], qy[i] - ringY[r]) < dist) return false;
	}
	const rad = QUARK_R;
	for (let c = 0; c < w.MAX_CIRCLES; c++) {
		if (!w.alive[c]) continue;
		if (Math.hypot(qx[i] - w.x[c], qy[i] - w.y[c]) < dist + w.rad[c] - rad) return false;
	}
	return true;
}

function pushPending(w, x, y, r, g, b, vx, vy) {
	for (let p = 0; p < MAX_PENDING; p++) {
		if (pendAlive[p]) continue;
		pendX[p] = x; pendY[p] = y;
		pendR[p] = r; pendG[p] = g; pendB[p] = b;
		pendVX[p] = vx; pendVY[p] = vy;
		const up = fluxRand() < 0.5;
		pendSymA[p] = up ? w.SYM_PLUS : w.SYM_UP;
		pendSymB[p] = up ? w.SYM_MINUS : w.SYM_DOWN;
		pendT[p] = SPAWN_INTERVAL_S;
		pendAlive[p] = 1;
		return;
	}
}

function spawnPair(p, w) {
	let free = 0;
	for (let i = 0; i < w.MAX_CIRCLES && free < 2; i++) if (!w.alive[i]) free++;
	if (free < 2) return false;
	const r2 = pendR[p] * 0.5, g2 = pendG[p] * 0.5, b2 = pendB[p] * 0.5;
	const mass = r2 + g2 + b2;
	if (mass < w.MIN_MASS) return false;
	const rad = w.RAD_SCALE * Math.sqrt(mass);
	const sep = 2 * rad + PAIR_GAP;
	const ang = fluxRand() * TWO_PI;
	const dx = Math.cos(ang), dy = Math.sin(ang);
	const x1 = pendX[p] + dx * sep * 0.5;
	const y1 = pendY[p] + dy * sep * 0.5;
	const x2 = pendX[p] - dx * sep * 0.5;
	const y2 = pendY[p] - dy * sep * 0.5;
	w.spawn(x1, y1, pendVX[p] + dx * PAIR_DRIFT, pendVY[p] + dy * PAIR_DRIFT, r2, g2, b2, pendSymA[p]);
	w.spawn(x2, y2, pendVX[p] - dx * PAIR_DRIFT, pendVY[p] - dy * PAIR_DRIFT, r2, g2, b2, pendSymB[p]);
	return true;
}

function stepTelegraphs(w, dt) {
	for (let p = 0; p < MAX_PENDING; p++) {
		if (!pendAlive[p]) continue;
		pendT[p] -= dt;
		if (pendT[p] <= 0 && spawnPair(p, w)) pendAlive[p] = 0;
	}
}

function buildField(w) {
	const GW = gridW, GH = gridH;
	const n = GW * GH;
	for (let c = 0; c < n; c++) density[c] = noise[c] * flux.NOISE_AMP;
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i] || qstate[i] !== Q_FREE) continue;
		const mq = qr[i] + qg[i] + qb[i];
		const ci = clamp((qx[i] / GRID_CELL) | 0, 0, GW - 1);
		const cj = clamp((qy[i] / GRID_CELL) | 0, 0, GH - 1);
		for (let dj = -1; dj <= 1; dj++) {
			const gj = cj + dj;
			if (gj < 0 || gj >= GH) continue;
			for (let di = -1; di <= 1; di++) {
				const gi = ci + di;
				if (gi < 0 || gi >= GW) continue;
				density[gj * GW + gi] += mq * G3[(dj + 1) * 3 + (di + 1)];
			}
		}
	}
	for (let r = 0; r < MAX_RINGS; r++) {
		if (!ringAlive[r]) continue;
		const m = ringMass(r);
		const share = m / 32;
		for (let s = 0; s < 32; s++) {
			const a = (s / 32) * TWO_PI;
			const px = ringX[r] + ringRad[r] * Math.cos(a);
			const py = ringY[r] + ringRad[r] * Math.sin(a);
			const gi = clamp((px / GRID_CELL) | 0, 0, GW - 1);
			const gj = clamp((py / GRID_CELL) | 0, 0, GH - 1);
			density[gj * GW + gi] += share;
		}
	}
}

function stampClearance(w, dt) {
	const GW = gridW, GH = gridH;
	const decay = Math.pow(flux.CLEAR_DECAY, dt * 60);
	for (let c = 0; c < GW * GH; c++) clearM[c] *= decay;
	for (let c = 0; c < w.MAX_CIRCLES; c++) {
		if (!w.alive[c]) continue;
		const rad = w.rad[c];
		const i0 = clamp(((w.x[c] - rad) / GRID_CELL) | 0, 0, GW - 1);
		const i1 = clamp(((w.x[c] + rad) / GRID_CELL) | 0, 0, GW - 1);
		const j0 = clamp(((w.y[c] - rad) / GRID_CELL) | 0, 0, GH - 1);
		const j1 = clamp(((w.y[c] + rad) / GRID_CELL) | 0, 0, GH - 1);
		for (let j = j0; j <= j1; j++) {
			for (let i = i0; i <= i1; i++) clearM[j * GW + i] = 1;
		}
	}
	for (let c = 0; c < GW * GH; c++) density[c] *= 1 - clearM[c];
}


function setCellCool(ci, cj, gw, val) {
	for (let dj = -COOLDOWN_CELLS; dj <= COOLDOWN_CELLS; dj++) {
		const j = cj + dj;
		if (j < 0 || j >= gridH) continue;
		for (let di = -COOLDOWN_CELLS; di <= COOLDOWN_CELLS; di++) {
			const i = ci + di;
			if (i < 0 || i >= gw) continue;
			cellCool[j * gw + i] = val;
		}
	}
}

function hasPendingSpace() {
	for (let p = 0; p < MAX_PENDING; p++) if (!pendAlive[p]) return true;
	return false;
}

function condenseField(w, dt) {
	const GW = gridW, GH = gridH;
	let budget = SPAWN_BUDGET;
	for (let j = 0; j < GH && budget > 0; j++) {
		for (let i = 0; i < GW; i++) {
			const c = j * GW + i;
			if (budget <= 0 || !hasPendingSpace()) return;
			if (density[c] < flux.THRESH) continue;
			if (cellCool[c] > 0) continue;
			if (clearM[c] >= flux.SPAWN_BLOCK) continue;
			const ccx = (i + 0.5) * GRID_CELL;
			const ccy = (j + 0.5) * GRID_CELL;
			const r2 = flux.SITE_R * flux.SITE_R;
			let sr = 0, sg = 0, sb = 0, svx = 0, svy = 0;
			let count = 0;
			for (let k = 0; k < MAX_QUARKS; k++) {
				if (!qalive[k] || qstate[k] !== Q_FREE) continue;
				const ddx = qx[k] - ccx, ddy = qy[k] - ccy;
				if (ddx * ddx + ddy * ddy > r2) continue;
				const m = qr[k] + qg[k] + qb[k];
				sr += qr[k]; sg += qg[k]; sb += qb[k];
				svx += m * qvx[k]; svy += m * qvy[k];
				count++;
			}
			if (count === 0) { setCellCool(i, j, GW, COOLDOWN_S); continue; }
			const tot = sr + sg + sb;
			if (tot < flux.MIN_SPAWN_MASS) { setCellCool(i, j, GW, COOLDOWN_S); continue; }
			const cvx = svx / tot, cvy = svy / tot;
			for (let k = 0; k < MAX_QUARKS; k++) {
				if (!qalive[k] || qstate[k] !== Q_FREE) continue;
				const ddx = qx[k] - ccx, ddy = qy[k] - ccy;
				if (ddx * ddx + ddy * ddy > r2) continue;
				killQuark(k);
			}
			pushPending(w, ccx, ccy, sr, sg, sb, cvx, cvy);
			setCellCool(i, j, GW, COOLDOWN_S);
			budget--;
		}
	}
}

function circleLensArea(r0, r1, d) {
	if (d >= r0 + r1) return 0;
	if (d <= Math.abs(r0 - r1)) {
		const rm = Math.min(r0, r1);
		return Math.PI * rm * rm;
	}
	const a0 = Math.acos(clamp((d * d + r0 * r0 - r1 * r1) / (2 * d * r0), -1, 1));
	const a1 = Math.acos(clamp((d * d + r1 * r1 - r0 * r0) / (2 * d * r1), -1, 1));
	return r0 * r0 * (a0 - Math.sin(2 * a0) / 2) + r1 * r1 * (a1 - Math.sin(2 * a1) / 2);
}

function condenseLenses(w, dt) {
	let budget = SPAWN_BUDGET;
	for (let a = 0; a < MAX_RINGS && budget > 0; a++) {
		if (!ringAlive[a]) continue;
		for (let b = a + 1; b < MAX_RINGS; b++) {
			if (!ringAlive[b] || budget <= 0) continue;
			if (!hasPendingSpace()) return;
			const dx = ringX[b] - ringX[a];
			const dy = ringY[b] - ringY[a];
			const d = Math.hypot(dx, dy);
			const r0 = ringRad[a], r1 = ringRad[b];
			if (d >= r0 + r1) continue;
			const cx = (ringX[a] + ringX[b]) * 0.5, cy = (ringY[a] + ringY[b]) * 0.5;
			const ci = clamp((cx / GRID_CELL) | 0, 0, gridW - 1);
			const cj = clamp((cy / GRID_CELL) | 0, 0, gridH - 1);
			const cell = cj * gridW + ci;
			if (clearM[cell] >= flux.SPAWN_BLOCK || cellCool[cell] > 0) continue;
			const overlap = circleLensArea(r0, r1, d);
			let sr = 0, sg = 0, sb = 0, svx = 0, svy = 0, count = 0;
			for (let k = 0; k < MAX_QUARKS; k++) {
				if (!qalive[k] || qstate[k] === Q_CAPTURE) continue;
				const ddx = qx[k] - ringX[a], ddy = qy[k] - ringY[a];
				if (ddx * ddx + ddy * ddy > r0 * r0) continue;
				const edx = qx[k] - ringX[b], edy = qy[k] - ringY[b];
				if (edx * edx + edy * edy > r1 * r1) continue;
				const m = qr[k] + qg[k] + qb[k];
				sr += qr[k]; sg += qg[k]; sb += qb[k];
				svx += m * qvx[k]; svy += m * qvy[k];
				count++;
			}
			const tot = sr + sg + sb;
			if (tot < flux.MIN_SPAWN_MASS || count === 0) continue;
			const prob = clamp(overlap * tot * flux.LENS_RATE * dt, 0, 0.9);
			if (fluxRand() >= prob) continue;
			const cvx = svx / tot, cvy = svy / tot;
			for (let k = 0; k < MAX_QUARKS; k++) {
				if (!qalive[k] || qstate[k] === Q_CAPTURE) continue;
				const dx0 = qx[k] - ringX[a], dy0 = qy[k] - ringY[a];
				const dx1 = qx[k] - ringX[b], dy1 = qy[k] - ringY[b];
				if (dx0 * dx0 + dy0 * dy0 > r0 * r0 || dx1 * dx1 + dy1 * dy1 > r1 * r1) continue;
				killQuark(k);
			}
			pushPending(w, cx, cy, sr, sg, sb, cvx, cvy);
			setCellCool(ci, cj, gridW, COOLDOWN_S);
			budget--;
		}
	}
}

function stepFlux(w, dt) {
	if (gridW === 0) return;

	stepTelegraphs(w, dt);

	// ring pre-pass: geometry, drift, wall reflection, deactivation of starved rings
	for (let r = 0; r < MAX_RINGS; r++) {
		if (!ringAlive[r]) continue;
		ringX[r] += ringVX[r] * dt;
		ringY[r] += ringVY[r] * dt;
		const rad = ringRad[r];
		const minX = rad, maxX = w.arenaW - rad;
		const minY = rad, maxY = w.arenaH - rad;
		if (ringX[r] < minX) { ringX[r] = minX; ringVX[r] = -ringVX[r]; }
		else if (ringX[r] > maxX) { ringX[r] = maxX; ringVX[r] = -ringVX[r]; }
		if (ringY[r] < minY) { ringY[r] = minY; ringVY[r] = -ringVY[r]; }
		else if (ringY[r] > maxY) { ringY[r] = maxY; ringVY[r] = -ringVY[r]; }
		updateRingGeometry(r);
		if (ringMass(r) < RING_MIN_MASS) {
			for (let k = 0; k < MAX_QUARKS; k++) {
				if (qalive[k] && qring[k] === r) { qstate[k] = Q_FREE; qring[k] = -1; }
			}
			ringAlive[r] = 0;
		}
	}

	// quark pass: move free quarks, resolve capture / seeding, advance residents
	for (let i = 0; i < MAX_QUARKS; i++) {
		if (!qalive[i]) continue;
		qage[i] += dt;
		if (qstate[i] === Q_RESIDE) {
			const r = qring[i];
			if (r < 0 || !ringAlive[r]) { qstate[i] = Q_FREE; qring[i] = -1; }
			else {
				qphase[i] += ringOmega[r] * dt;
				qvx[i] = ringVX[r] - ringRad[r] * ringOmega[r] * Math.sin(qphase[i]);
				qvy[i] = ringVY[r] + ringRad[r] * ringOmega[r] * Math.cos(qphase[i]);
				qx[i] = ringX[r] + ringRad[r] * Math.cos(qphase[i]);
				qy[i] = ringY[r] + ringRad[r] * Math.sin(qphase[i]);
				continue;
			}
		}
		if (qstate[i] === Q_CAPTURE) {
			const r = qring[i];
			if (r >= 0 && ringAlive[r]) {
				const rx = qx[i] - ringX[r], ry = qy[i] - ringY[r];
				const rlen = Math.hypot(rx, ry) || 1;
				const pull = 0.12 * dt * (ringRad[r] - rlen);
				qx[i] += qvx[i] * dt + (rx / rlen) * pull;
				qy[i] += qvy[i] * dt + (ry / rlen) * pull;
				bounceQuarkWall(i, w);
				qdelay[i] -= dt * 1000;
				if (qdelay[i] <= 0) {
					qstate[i] = Q_RESIDE;
					qphase[i] = fluxRand() * TWO_PI;
				}
				continue;
			}
			qstate[i] = Q_FREE;
			qring[i] = -1;
		}
		// Q_FREE
		qx[i] += qvx[i] * dt;
		qy[i] += qvy[i] * dt;
		bounceQuarkWall(i, w);
		if (qage[i] > flux.SEED_AGE_S && farFromAll(i, w, flux.SEED_DIST)) {
			foundRing(i);
			continue;
		}
		for (let r = 0; r < MAX_RINGS; r++) {
			if (!ringAlive[r]) continue;
			const rx = qx[i] - ringX[r], ry = qy[i] - ringY[r];
			const d = Math.hypot(rx, ry);
			if (d < ringRad[r] - flux.RING_PAD || d > ringRad[r] + flux.RING_PAD) continue;
			if (dom3(qr[i], qg[i], qb[i]) === ringDom[r]) {
				captureQuark(i, r);
				break;
			}
		}
	}

	// decay per-cell spawn cooldown
	for (let c = 0; c < gridW * gridH; c++) {
		if (cellCool[c] > 0) cellCool[c] -= dt;
	}

	if (flux.fieldOn) buildField(w);
	stampClearance(w, dt);
	if (flux.fieldOn) condenseField(w, dt);
	else condenseLenses(w, dt);
}

const flux = {
	THRESH: 0.55,
	NOISE_AMP: 0.32,
	CLEAR_DECAY: 0.92,
	SPAWN_BLOCK: 0.55,
	SITE_R: 130,
	MIN_SPAWN_MASS: 7,
	CAPTURE_DELAY_MIN: 250,
	CAPTURE_DELAY_MAX: 1100,
	SEED_AGE_S: 7,
	SEED_DIST: 280,
	RING_R0: 60,
	RING_K: 14,
	ANNIHIL_QUARK_SPEED: 70,
	EXHAUST_QUARK_SPEED: 30,
	RING_PAD: 34,
	LENS_RATE: 0.0009,
	OMEGA_MAX: 4,
	fieldOn: true,
	QUARK_R, SPAWN_INTERVAL_S,
	get gridW() { return gridW; },
	get gridH() { return gridH; },
	reset: resetFlux,
	step: stepFlux,
	onAnnihilate,
	onExhaust,
	qx, qy, qvx, qvy, qr, qg, qb, qstate, qring, qphase, qage, qalive,
	ringX, ringY, ringVX, ringVY, ringMR, ringMG, ringMB, ringRad, ringL, ringOmega, ringDom, ringAlive,
	density, noise, clearM, cellCool,
	pendX, pendY, pendR, pendG, pendB, pendVX, pendVY, pendT, pendAlive
};

if (typeof module !== 'undefined') module.exports = flux;
