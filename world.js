// owns: circle store, charge model, motion, collision rules, npc population
// edit for: charge channels, collision outcomes, spawn tuning

const WORLD_W = 3600;
const WORLD_H = 2400;
const RAD_K = 6;
const CAP = 256;
const NPC_TARGET = 34;
const SYMS = 'RGBCMY';
const HUE = [
	[1, 0, 0], [0, 1, 0], [0, 0.35, 1], [0, 1, 1], [1, 0, 1], [1, 0.9, 0]
];

const w = {
	px: new Float64Array(CAP), py: new Float64Array(CAP),
	vx: new Float64Array(CAP), vy: new Float64Array(CAP),
	q: new Float64Array(CAP * 6),
	dead: new Uint8Array(CAP),
	n: 0, t: 0, playerDead: false, respawnT: 0, spawnT: 0
};

const BCOL = [0, 0, 0];
const FOOD_Q = new Float64Array(6);
const SAFE = [0, 0];

function massOf(i) {
	let s = 0;
	for (let c = 0; c < 6; c++) s += w.q[i * 6 + c];
	return s;
}

function radiusOf(i) {
	return RAD_K * Math.sqrt(massOf(i));
}

function symOf(i) {
	let best = 0, bv = -1;
	for (let c = 0; c < 6; c++) {
		const v = w.q[i * 6 + c];
		if (v > bv) { bv = v; best = c; }
	}
	return best;
}

function colorOf(i, out) {
	out[0] = 0; out[1] = 0; out[2] = 0;
	for (let c = 0; c < 6; c++) {
		const v = w.q[i * 6 + c];
		out[0] += v * HUE[c][0];
		out[1] += v * HUE[c][1];
		out[2] += v * HUE[c][2];
	}
	const mx = Math.max(out[0], out[1], out[2]);
	if (mx > 1e-9) { out[0] /= mx; out[1] /= mx; out[2] /= mx; }
	return out;
}

function addCircle(x, y, vx, vy, qr, qg, qb, qc, qm, qy) {
	if (w.n >= CAP) return -1;
	const i = w.n++;
	const b = i * 6;
	w.px[i] = x; w.py[i] = y;
	w.vx[i] = vx; w.vy[i] = vy;
	w.q[b] = qr; w.q[b + 1] = qg; w.q[b + 2] = qb;
	w.q[b + 3] = qc; w.q[b + 4] = qm; w.q[b + 5] = qy;
	w.dead[i] = 0;
	return i;
}

function internalAnnihilate(i) {
	const b = i * 6;
	for (let c = 0; c < 3; c++) {
		const d = Math.min(w.q[b + c], w.q[b + c + 3]);
		w.q[b + c] -= d;
		w.q[b + c + 3] -= d;
	}
}

function mergeInto(a, b) {
	const ma = massOf(a), mb = massOf(b), mt = ma + mb;
	colorOf(b, BCOL);
	w.vx[a] = (w.vx[a] * ma + w.vx[b] * mb) / mt;
	w.vy[a] = (w.vy[a] * ma + w.vy[b] * mb) / mt;
	w.px[a] = (w.px[a] * ma + w.px[b] * mb) / mt;
	w.py[a] = (w.py[a] * ma + w.py[b] * mb) / mt;
	const ba = a * 6, bb = b * 6;
	for (let c = 0; c < 6; c++) w.q[ba + c] += w.q[bb + c];
	internalAnnihilate(a);
	spawnBurst(w.px[b], w.py[b], BCOL[0], BCOL[1], BCOL[2], 6, 70);
	if (b === 0) return killPlayer();
	w.dead[b] = 1;
}

function killPlayer() {
	for (let c = 0; c < 6; c++) w.q[c] = 0;
	w.vx[0] = 0; w.vy[0] = 0;
	w.dead[0] = 1;
	w.playerDead = true;
	w.respawnT = w.t + 2.5;
}

function cancelCharges(i, j) {
	const bi = i * 6, bj = j * 6;
	let burnt = 0;
	for (let c = 0; c < 3; c++) {
		const di = Math.min(w.q[bi + c], w.q[bj + c + 3]);
		w.q[bi + c] -= di; w.q[bj + c + 3] -= di;
		const dj = Math.min(w.q[bi + c + 3], w.q[bj + c]);
		w.q[bi + c + 3] -= dj; w.q[bj + c] -= dj;
		burnt += di + dj;
	}
	const mx = (w.px[i] + w.px[j]) / 2, my = (w.py[i] + w.py[j]) / 2;
	spawnBurst(mx, my, 1, 1, 1, Math.min(24, 3 + burnt * 3), 110);
}

function bounce(i, j) {
	const dx = w.px[j] - w.px[i], dy = w.py[j] - w.py[i];
	const d = Math.hypot(dx, dy);
	const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
	const vn = (w.vx[i] - w.vx[j]) * nx + (w.vy[i] - w.vy[j]) * ny;
	if (vn > 0) {
		const mi = massOf(i), mj = massOf(j), k = 2 * vn / (mi + mj);
		w.vx[i] -= k * mj * nx; w.vy[i] -= k * mj * ny;
		w.vx[j] += k * mi * nx; w.vy[j] += k * mi * ny;
	}
	const ov = radiusOf(i) + radiusOf(j) - d;
	if (ov > 0) {
		const mi = massOf(i), mj = massOf(j), mt = mi + mj;
		w.px[i] -= nx * ov * (mj / mt); w.py[i] -= ny * ov * (mj / mt);
		w.px[j] += nx * ov * (mi / mt); w.py[j] += ny * ov * (mi / mt);
	}
}

function eat(i, j, same) {
	const mi = massOf(i), mj = massOf(j);
	if (same) {
		if (i === 0) return mergeInto(0, j);
		if (j === 0) return mergeInto(0, i);
		return mi >= mj ? mergeInto(i, j) : mergeInto(j, i);
	}
	if (i === 0) return mi >= mj ? mergeInto(0, j) : mergeInto(j, 0);
	if (j === 0) return mj >= mi ? mergeInto(0, i) : mergeInto(i, 0);
	return mi >= mj ? mergeInto(i, j) : mergeInto(j, i);
}

function annihilation(i, j) {
	cancelCharges(i, j);
	const mi = massOf(i), mj = massOf(j);
	if (mi > 0.01 && mj > 0.01) return bounce(i, j);
	if (mi <= 0.01 && mj <= 0.01) return dropBoth(i, j);
	if (mi <= 0.01) return dropOne(i);
	dropOne(j);
}

function dropOne(i) {
	if (i === 0) return killPlayer();
	w.dead[i] = 1;
}

function dropBoth(i, j) {
	dropOne(i);
	dropOne(j);
}

function resolvePair(i, j) {
	const si = symOf(i), sj = symOf(j);
	if (si === sj) return eat(i, j, true);
	if ((si + 3) % 6 === sj) return annihilation(i, j);
	eat(i, j, false);
}

function bounceWalls(i) {
	const r = radiusOf(i);
	if (w.px[i] < r && w.vx[i] < 0) { w.vx[i] = -w.vx[i]; w.px[i] = r; }
	if (w.px[i] > WORLD_W - r && w.vx[i] > 0) { w.vx[i] = -w.vx[i]; w.px[i] = WORLD_W - r; }
	if (w.py[i] < r && w.vy[i] < 0) { w.vy[i] = -w.vy[i]; w.py[i] = r; }
	if (w.py[i] > WORLD_H - r && w.vy[i] > 0) { w.vy[i] = -w.vy[i]; w.py[i] = WORLD_H - r; }
}

function compact() {
	for (let i = w.n - 1; i > 0; i--) {
		if (!w.dead[i]) continue;
		const last = --w.n;
		if (i === last) continue;
		copyCircle(last, i);
	}
}

function copyCircle(a, b) {
	w.px[b] = w.px[a]; w.py[b] = w.py[a];
	w.vx[b] = w.vx[a]; w.vy[b] = w.vy[a];
	for (let c = 0; c < 6; c++) w.q[b * 6 + c] = w.q[a * 6 + c];
	w.dead[b] = 0;
}

function respawnPlayer() {
	if (!w.playerDead || w.t < w.respawnT) return;
	w.q[0] = 20; w.q[1] = 10; w.q[2] = 10;
	w.q[3] = 0; w.q[4] = 0; w.q[5] = 0;
	w.vx[0] = 0; w.vy[0] = 0;
	safePos(600);
	w.px[0] = SAFE[0]; w.py[0] = SAFE[1];
	w.dead[0] = 0;
	w.playerDead = false;
	spawnBurst(SAFE[0], SAFE[1], 1, 0.6, 0.3, 14, 120);
}

function safePos(minD) {
	SAFE[0] = WORLD_W / 2; SAFE[1] = WORLD_H / 2;
	for (let t = 0; t < 16; t++) {
		const x = 200 + Math.random() * (WORLD_W - 400);
		const y = 200 + Math.random() * (WORLD_H - 400);
		if (nearAny(x, y, minD)) continue;
		SAFE[0] = x; SAFE[1] = y;
		break;
	}
	return SAFE;
}

function nearAny(x, y, minD) {
	const m2 = minD * minD;
	for (let i = 0; i < w.n; i++) {
		const dx = w.px[i] - x, dy = w.py[i] - y;
		if (dx * dx + dy * dy < m2) return true;
	}
	return false;
}

function populate(dt) {
	w.spawnT += dt;
	if (w.spawnT < 1.2) return;
	w.spawnT = 0;
	if (w.n - 1 >= NPC_TARGET) return;
	spawnFood();
}

function pickChannel() {
	const r = Math.random() * 9;
	return r < 2 ? 0 : r < 4 ? 1 : r < 6 ? 2 : r < 7 ? 3 : r < 8 ? 4 : 5;
}

function spawnFood() {
	FOOD_Q.fill(0);
	const roll = Math.random();
	const m = roll < 0.05 ? 30 + Math.random() * 60 :
		roll < 0.3 ? 15 + Math.random() * 15 : 4 + Math.random() * 10;
	const base = pickChannel();
	FOOD_Q[base] = m;
	if (Math.random() < 0.3) {
		const keep = 0.4 + 0.3 * Math.random();
		const rest = m - m * keep;
		FOOD_Q[base] = m * keep;
		FOOD_Q[pickChannel()] += rest * 0.7;
		FOOD_Q[pickChannel()] += rest * 0.3;
	}
	SAFE[0] = -1;
	for (let t = 0; t < 14; t++) {
		const x = 60 + Math.random() * (WORLD_W - 120);
		const y = 60 + Math.random() * (WORLD_H - 120);
		const dxp = x - w.px[0], dyp = y - w.py[0];
		if (dxp * dxp + dyp * dyp < 700 * 700) continue;
		if (overlapAny(x, y, 14)) continue;
		SAFE[0] = x; SAFE[1] = y;
		break;
	}
	if (SAFE[0] < 0) return;
	const an = Math.random() * 6.2832, sp = 10 + Math.random() * 60;
	addCircle(SAFE[0], SAFE[1], Math.cos(an) * sp, Math.sin(an) * sp,
		FOOD_Q[0], FOOD_Q[1], FOOD_Q[2], FOOD_Q[3], FOOD_Q[4], FOOD_Q[5]);
}

function overlapAny(x, y, r) {
	for (let i = 0; i < w.n; i++) {
		if (w.dead[i]) continue;
		const rr = radiusOf(i) + r;
		const dx = w.px[i] - x, dy = w.py[i] - y;
		if (dx * dx + dy * dy < rr * rr) return true;
	}
	return false;
}

function stepWorld(dt) {
	w.t += dt;
	for (let i = 0; i < w.n; i++) {
		if (w.dead[i]) continue;
		w.px[i] += w.vx[i] * dt;
		w.py[i] += w.vy[i] * dt;
		bounceWalls(i);
	}
	for (let i = 0; i < w.n; i++) {
		if (w.dead[i]) continue;
		for (let j = i + 1; j < w.n; j++) {
			if (w.dead[j]) continue;
			const dx = w.px[j] - w.px[i], dy = w.py[j] - w.py[i];
			const rr = radiusOf(i) + radiusOf(j);
			if (dx * dx + dy * dy < rr * rr) resolvePair(i, j);
		}
	}
	compact();
	respawnPlayer();
	populate(dt);
}

function worldInit() {
	w.n = 0; w.t = 0; w.playerDead = false; w.respawnT = 0; w.spawnT = 0;
	w.px.fill(0); w.py.fill(0); w.vx.fill(0); w.vy.fill(0);
	w.q.fill(0); w.dead.fill(0);
	addCircle(WORLD_W / 2, WORLD_H / 2, 0, 0, 20, 10, 10, 0, 0, 0);
	for (let k = 0; k < NPC_TARGET; k++) spawnFood();
}

if (typeof module !== 'undefined') module.exports = {
	w, addCircle, massOf, radiusOf, symOf, colorOf, stepWorld, worldInit,
	spawnFood, resolvePair, internalAnnihilate, killPlayer, SYMS, HUE,
	WORLD_W, WORLD_H, RAD_K, CAP, NPC_TARGET
};
