// owns: predicted trajectory rays, circle/wall hit solving, impact markers
// edit for: prediction horizon, marker styling

const T_HORIZON = 6;
const TJ = { t: 0 };

function tjDraw(ctx) {
	if (w.playerDead) return;
	const p = eng.plan;
	const sp = Math.hypot(w.vx[0], w.vy[0]);
	if (sp > 8) castRay(ctx, w.px[0], w.py[0], w.vx[0], w.vy[0], radiusOf(0), 0, '#3d5a80', 0.4);
	if (eng.aiming && p.ok) {
		castRay(ctx, p.ex, p.ey, p.evx, p.evy, RAD_K * Math.sqrt(p.m), -1, '#7ee787', 0.9);
		castRay(ctx, w.px[0], w.py[0], p.pvx, p.pvy, radiusOf(0), 0, '#c9a0ff', 0.8);
	}
	if (eng.shotT > 0 && w.t - eng.shotT < 4) {
		const a = 0.7 * (1 - (w.t - eng.shotT) / 4);
		castRay(ctx, eng.sx, eng.sy, eng.svx, eng.svy, RAD_K * Math.sqrt(eng.sm), findShot(), '#7ee787', a);
	}
}

function findShot() {
	for (let i = 1; i < w.n; i++)
		if (w.vx[i] === eng.svx && w.vy[i] === eng.svy) return i;
	return -1;
}

function castRay(ctx, ox, oy, vx, vy, rSelf, skipI, style, alpha) {
	let tHit = T_HORIZON, hitI = -2;
	for (let i = 0; i < w.n; i++) {
		if (i === skipI || w.dead[i]) continue;
		const dpx = w.px[i] - ox, dpy = w.py[i] - oy;
		const dvx = w.vx[i] - vx, dvy = w.vy[i] - vy;
		const a = dvx * dvx + dvy * dvy;
		const b = 2 * (dpx * dvx + dpy * dvy);
		const rr = radiusOf(i) + rSelf;
		const c = dpx * dpx + dpy * dpy - rr * rr;
		const t = hitTime(a, b, c);
		if (t > 0 && t < tHit) { tHit = t; hitI = i; }
	}
	wallTime(ox, oy, vx, vy, rSelf, TJ);
	if (TJ.t < tHit) { tHit = TJ.t; hitI = -1; }
	const ex = ox + vx * tHit, ey = oy + vy * tHit;
	ctx.globalAlpha = alpha;
	ctx.strokeStyle = style;
	ctx.lineWidth = 1.5 / view.scale;
	ctx.setLineDash(DASH);
	ctx.beginPath();
	ctx.moveTo(ox, oy);
	ctx.lineTo(ex, ey);
	ctx.stroke();
	ctx.setLineDash(NODASH);
	if (hitI >= 0) {
		const hx = w.px[hitI] + w.vx[hitI] * tHit;
		const hy = w.py[hitI] + w.vy[hitI] * tHit;
		ctx.beginPath();
		ctx.arc(hx, hy, radiusOf(hitI) + 8 / view.scale, 0, 6.2832);
		ctx.stroke();
		ctx.fillStyle = style;
		ctx.beginPath();
		ctx.arc(ex, ey, 3 / view.scale, 0, 6.2832);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}

function hitTime(a, b, c) {
	if (a < 1e-9) return c <= 0 ? 0.02 : -1;
	const disc = b * b - 4 * a * c;
	if (disc < 0) return -1;
	const sq = Math.sqrt(disc);
	const t1 = (-b - sq) / (2 * a);
	if (t1 > 0.02) return t1;
	const t2 = (-b + sq) / (2 * a);
	return t2 > 0.02 ? t2 : -1;
}

function wallTime(ox, oy, vx, vy, rSelf, out) {
	out.t = T_HORIZON;
	if (vx > 1e-6) out.t = Math.min(out.t, Math.max(0.02, (WORLD_W - rSelf - ox) / vx));
	if (vx < -1e-6) out.t = Math.min(out.t, Math.max(0.02, (rSelf - ox) / vx));
	if (vy > 1e-6) out.t = Math.min(out.t, Math.max(0.02, (WORLD_H - rSelf - oy) / vy));
	if (vy < -1e-6) out.t = Math.min(out.t, Math.max(0.02, (rSelf - oy) / vy));
	return out;
}

if (typeof module !== 'undefined') module.exports = { tjDraw, castRay, hitTime, wallTime, findShot };
