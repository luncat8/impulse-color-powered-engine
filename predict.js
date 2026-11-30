// owns: analytical wall-bounced trajectory raycast and swept circle-circle intersection solver
// edit for: lookahead horizons, bounce caps, impact classification, encounter sorting

const T_HORIZON = 9.0;
const T_PROP_HORIZON = 3.0;
const MAX_SEGS = 10;
const MAX_HITS = 8;

const HIT_ABSORB = 1;
const HIT_DANGER = 2;
const HIT_ANNIHILATE = 3;
const HIT_INERT = 4;

function makePathBuffer() {
	return {
		count: 0,
		t0: new Float64Array(MAX_SEGS),
		t1: new Float64Array(MAX_SEGS),
		x0: new Float64Array(MAX_SEGS),
		y0: new Float64Array(MAX_SEGS),
		x1: new Float64Array(MAX_SEGS),
		y1: new Float64Array(MAX_SEGS),
		vx: new Float64Array(MAX_SEGS),
		vy: new Float64Array(MAX_SEGS)
	};
}

function makeHitBuffer() {
	return {
		count: 0,
		time: new Float64Array(MAX_HITS),
		target: new Int32Array(MAX_HITS),
		shipX: new Float64Array(MAX_HITS),
		shipY: new Float64Array(MAX_HITS),
		targX: new Float64Array(MAX_HITS),
		targY: new Float64Array(MAX_HITS),
		kind: new Uint8Array(MAX_HITS)
	};
}

const curPath = makePathBuffer();
const launchPath = makePathBuffer();
const propPath = makePathBuffer();
const targScratch = makePathBuffer();

const curHits = makeHitBuffer();
const launchHits = makeHitBuffer();

const predict = {
	T_HORIZON,
	T_PROP_HORIZON,
	MAX_SEGS,
	MAX_HITS,
	HIT_ABSORB,
	HIT_DANGER,
	HIT_ANNIHILATE,
	HIT_INERT,
	launchActive: 0,
	curPath,
	launchPath,
	propPath,
	curHits,
	launchHits,
	traceWallPath,
	samplePathX,
	samplePathY,
	compute: computePredictions
};

function traceWallPath(out, arenaW, arenaH, startX, startY, startVx, startVy, rad, horizon) {
	out.count = 0;
	if (rad <= 0 || horizon <= 0) return;
	const minX = rad;
	const maxX = arenaW - rad;
	const minY = rad;
	const maxY = arenaH - rad;
	if (minX >= maxX || minY >= maxY) return;

	let px = startX < minX ? minX : startX > maxX ? maxX : startX;
	let py = startY < minY ? minY : startY > maxY ? maxY : startY;
	let vx = startVx;
	let vy = startVy;
	let t = 0;

	for (let seg = 0; seg < MAX_SEGS && t < horizon - 1e-7; seg++) {
		const tx = vx > 1e-9 ? (maxX - px) / vx : vx < -1e-9 ? (minX - px) / vx : Infinity;
		const ty = vy > 1e-9 ? (maxY - py) / vy : vy < -1e-9 ? (minY - py) / vy : Infinity;
		const tRem = horizon - t;
		let dtSeg = tRem;
		if (tx < dtSeg) dtSeg = tx;
		if (ty < dtSeg) dtSeg = ty;
		if (dtSeg < 0) dtSeg = 0;

		const i = out.count++;
		const nx = px + vx * dtSeg;
		const ny = py + vy * dtSeg;
		out.t0[i] = t;
		out.t1[i] = t + dtSeg;
		out.x0[i] = px;
		out.y0[i] = py;
		out.x1[i] = nx;
		out.y1[i] = ny;
		out.vx[i] = vx;
		out.vy[i] = vy;

		t += dtSeg;
		px = nx;
		py = ny;
		if (dtSeg >= tRem - 1e-9) break;
		if (tx <= ty + 1e-9) {
			px = vx > 0 ? maxX : minX;
			vx = -vx;
		}
		if (ty <= tx + 1e-9) {
			py = vy > 0 ? maxY : minY;
			vy = -vy;
		}
	}
}

function samplePathX(path, t) {
	for (let i = 0; i < path.count; i++) {
		if (t <= path.t1[i] || i === path.count - 1) {
			return path.x0[i] + path.vx[i] * (t - path.t0[i]);
		}
	}
	return 0;
}

function samplePathY(path, t) {
	for (let i = 0; i < path.count; i++) {
		if (t <= path.t1[i] || i === path.count - 1) {
			return path.y0[i] + path.vy[i] * (t - path.t0[i]);
		}
	}
	return 0;
}

function findFirstImpact(shipPath, targPath, rSum) {
	const rSum2 = rSum * rSum;
	let ia = 0;
	let ib = 0;
	while (ia < shipPath.count && ib < targPath.count) {
		const ta0 = shipPath.t0[ia];
		const ta1 = shipPath.t1[ia];
		const tb0 = targPath.t0[ib];
		const tb1 = targPath.t1[ib];
		const tStart = ta0 > tb0 ? ta0 : tb0;
		const tEnd = ta1 < tb1 ? ta1 : tb1;
		const span = tEnd - tStart;

		if (span > 1e-8) {
			const dtA = tStart - ta0;
			const dtB = tStart - tb0;
			const rx = (shipPath.x0[ia] + shipPath.vx[ia] * dtA) - (targPath.x0[ib] + targPath.vx[ib] * dtB);
			const ry = (shipPath.y0[ia] + shipPath.vy[ia] * dtA) - (targPath.y0[ib] + targPath.vy[ib] * dtB);
			const rvx = shipPath.vx[ia] - targPath.vx[ib];
			const rvy = shipPath.vy[ia] - targPath.vy[ib];
			const b = 2 * (rx * rvx + ry * rvy);
			const c = rx * rx + ry * ry - rSum2;

			// Ignore pairs already overlapping when separating (b >= 0) so past grazes never stick at t=0
			if (c <= 0) {
				if (b < 0) return tStart;
			} else if (b < 0) {
				const a = rvx * rvx + rvy * rvy;
				const disc = b * b - 4 * a * c;
				if (a > 1e-9 && disc >= 0) {
					const tau = (-b - Math.sqrt(disc)) / (2 * a);
					if (tau >= 0 && tau <= span) return tStart + tau;
				}
			}
		}

		if (ta1 <= tb1 + 1e-9) ia++;
		if (tb1 <= ta1 + 1e-9) ib++;
	}
	return -1;
}

function classifyEncounter(w, sr, sg, sb, mShip, j, hx, hy) {
	const rel = w.relationFor(sr, sg, sb, w.sym[w.playerIdx], w.r[j], w.g[j], w.b[j], w.sym[j], hx, hy, w.playerIdx, j);
	if (rel === w.REL_INERT) return HIT_INERT;
	if (rel === w.REL_OPPOSITE) return HIT_ANNIHILATE;
	return w.firstWins(rel, mShip, w.mass[j], true, false) ? HIT_ABSORB : HIT_DANGER;
}

function insertHitSorted(hits, tHit, target, sx, sy, tx, ty, kind) {
	let pos = hits.count;
	if (pos === MAX_HITS && tHit >= hits.time[MAX_HITS - 1]) return;
	if (pos < MAX_HITS) hits.count++;
	else pos = MAX_HITS - 1;

	while (pos > 0 && hits.time[pos - 1] > tHit) {
		hits.time[pos] = hits.time[pos - 1];
		hits.target[pos] = hits.target[pos - 1];
		hits.shipX[pos] = hits.shipX[pos - 1];
		hits.shipY[pos] = hits.shipY[pos - 1];
		hits.targX[pos] = hits.targX[pos - 1];
		hits.targY[pos] = hits.targY[pos - 1];
		hits.kind[pos] = hits.kind[pos - 1];
		pos--;
	}
	hits.time[pos] = tHit;
	hits.target[pos] = target;
	hits.shipX[pos] = sx;
	hits.shipY[pos] = sy;
	hits.targX[pos] = tx;
	hits.targY[pos] = ty;
	hits.kind[pos] = kind;
}

function computePredictions(w, eng) {
	curPath.count = 0;
	launchPath.count = 0;
	propPath.count = 0;
	curHits.count = 0;
	launchHits.count = 0;
	predict.launchActive = 0;

	const p = w.playerIdx;
	if (!w.alive[p]) return;

	const aw = w.arenaW;
	const ah = w.arenaH;
	const mCur = w.mass[p];
	const rCur = w.rad[p];
	traceWallPath(curPath, aw, ah, w.x[p], w.y[p], w.vx[p], w.vy[p], rCur, T_HORIZON);

	const pl = eng ? eng.plan : null;
	const hasLaunch = pl && pl.valid && pl.uEff > 0 ? 1 : 0;
	predict.launchActive = hasLaunch;
	const mLaunch = hasLaunch ? mCur - pl.mp : 0;
	const rLaunch = hasLaunch ? pl.radShipNew : 0;
	if (hasLaunch) {
		traceWallPath(launchPath, aw, ah, pl.xShip, pl.yShip, pl.vxShip, pl.vyShip, rLaunch, T_HORIZON);
		traceWallPath(propPath, aw, ah, pl.xProp, pl.yProp, pl.vxProp, pl.vyProp, pl.radProp, T_PROP_HORIZON);
	}

	for (let j = 0; j < w.MAX_CIRCLES; j++) {
		if (j === p || !w.alive[j]) continue;
		const rj = w.rad[j];
		traceWallPath(targScratch, aw, ah, w.x[j], w.y[j], w.vx[j], w.vy[j], rj, T_HORIZON);

		const tCur = findFirstImpact(curPath, targScratch, rCur + rj);
		if (tCur >= 0) {
			const sx = samplePathX(curPath, tCur);
			const tx = samplePathX(targScratch, tCur);
			const sy = samplePathY(curPath, tCur);
			const ty = samplePathY(targScratch, tCur);
			const f = rCur / (rCur + rj);
			insertHitSorted(
				curHits, tCur, j,
				sx, sy, tx, ty,
				classifyEncounter(w, w.r[p], w.g[p], w.b[p], mCur, j, sx + (tx - sx) * f, sy + (ty - sy) * f)
			);
		}
		if (!hasLaunch) continue;
		const tLn = findFirstImpact(launchPath, targScratch, rLaunch + rj);
		if (tLn >= 0) {
			const sx = samplePathX(launchPath, tLn);
			const tx = samplePathX(targScratch, tLn);
			const sy = samplePathY(launchPath, tLn);
			const ty = samplePathY(targScratch, tLn);
			const f = rLaunch / (rLaunch + rj);
			insertHitSorted(
				launchHits, tLn, j,
				sx, sy, tx, ty,
				classifyEncounter(w, w.r[p] - pl.rp, w.g[p] - pl.gp, w.b[p] - pl.bp, mLaunch, j, sx + (tx - sx) * f, sy + (ty - sy) * f)
			);
		}
	}
}

if (typeof module !== 'undefined') module.exports = predict;
