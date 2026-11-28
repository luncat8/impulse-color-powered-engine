// owns: canvas, camera, grid, circle/symbol drawing, particles, aim overlay
// edit for: visuals, camera scale, particle pool size

const BG = '#0b0d12';
const GRID_C = '#141a26';
const EDGE_C = '#33415e';
const PMAX = 600;
const DASH = [5, 7];
const NODASH = [];

const view = {
	cv: null, ctx: null, dpr: 1, w: 0, h: 0,
	camX: WORLD_W / 2, camY: WORLD_H / 2, scale: 1, dt: 0
};
const SCR = { x: 0, y: 0 };
const COL = [0, 0, 0];
const FONTS = [];
const CKEYS = new Array(4096);
const part = {
	x: new Float64Array(PMAX), y: new Float64Array(PMAX),
	vx: new Float64Array(PMAX), vy: new Float64Array(PMAX),
	life: new Float64Array(PMAX), max: new Float64Array(PMAX),
	col: new Int32Array(PMAX), head: 0
};
const EMBER_CI = cIdx(1, 0.55, 0.25);

function viewBoot() {
	view.cv = $('canv');
	view.ctx = view.cv.getContext('2d');
	buildCaches();
	onResize();
	window.addEventListener('resize', onResize);
}

function buildCaches() {
	for (let s = 6; s <= 90; s++) FONTS.push('bold ' + s + 'px system-ui, sans-serif');
	for (let k = 0; k < 4096; k++) {
		const r = (k >> 8) & 15, g = (k >> 4) & 15, b = k & 15;
		CKEYS[k] = 'rgb(' + (r * 17) + ',' + (g * 17) + ',' + (b * 17) + ')';
	}
}

function onResize() {
	view.dpr = window.devicePixelRatio || 1;
	view.w = window.innerWidth;
	view.h = window.innerHeight;
	view.cv.width = (view.w * view.dpr) | 0;
	view.cv.height = (view.h * view.dpr) | 0;
	view.cv.style.width = view.w + 'px';
	view.cv.style.height = view.h + 'px';
}

function screenToWorld(sx, sy, out) {
	out.x = view.camX + (sx - view.w / 2) / view.scale;
	out.y = view.camY + (sy - view.h / 2) / view.scale;
	return out;
}

function cIdx(r, g, b) {
	const qr = Math.min(15, (r * 15.99) | 0);
	const qg = Math.min(15, (g * 15.99) | 0);
	const qb = Math.min(15, (b * 15.99) | 0);
	return (qr << 8) | (qg << 4) | qb;
}

function updateCamera() {
	view.camX += (w.px[0] - view.camX) * 0.12;
	view.camY += (w.py[0] - view.camY) * 0.12;
	const tr = Math.max(0.32, Math.min(1.5, 62 / Math.max(1, radiusOf(0))));
	view.scale += (tr - view.scale) * 0.04;
}

function drawFrame() {
	const ctx = view.ctx;
	ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
	ctx.fillStyle = BG;
	ctx.fillRect(0, 0, view.w, view.h);
	updateCamera();
	ctx.translate(view.w / 2, view.h / 2);
	ctx.scale(view.scale, view.scale);
	ctx.translate(-view.camX, -view.camY);
	drawGrid(ctx);
	drawCircles(ctx);
	drawParticles(ctx);
	if (eng.aiming) planLaunch(eng.plan);
	tjDraw(ctx);
	drawAim(ctx);
	if (w.playerDead) drawDeadMsg(ctx);
}

function drawGrid(ctx) {
	const step = 250;
	const hw = view.w / 2 / view.scale, hh = view.h / 2 / view.scale;
	const l = view.camX - hw, r = view.camX + hw;
	const t = view.camY - hh, b = view.camY + hh;
	ctx.strokeStyle = GRID_C;
	ctx.lineWidth = 1 / view.scale;
	ctx.beginPath();
	for (let x = Math.floor(l / step) * step; x <= r; x += step) {
		ctx.moveTo(x, t); ctx.lineTo(x, b);
	}
	for (let y = Math.floor(t / step) * step; y <= b; y += step) {
		ctx.moveTo(l, y); ctx.lineTo(r, y);
	}
	ctx.stroke();
	ctx.strokeStyle = EDGE_C;
	ctx.lineWidth = 3 / view.scale;
	ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
}

function drawCircles(ctx) {
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	for (let i = 0; i < w.n; i++) {
		if (w.dead[i]) continue;
		const m = massOf(i);
		if (m < 0.05) continue;
		const r = RAD_K * Math.sqrt(m);
		colorOf(i, COL);
		ctx.fillStyle = CKEYS[cIdx(COL[0], COL[1], COL[2])];
		ctx.beginPath();
		ctx.arc(w.px[i], w.py[i], r, 0, 6.2832);
		ctx.fill();
		if (i === 0) {
			ctx.strokeStyle = '#e8ecf1';
			ctx.lineWidth = 2 / view.scale;
			ctx.stroke();
		}
		const fs = Math.max(6, Math.min(90, (r * 1.1) | 0));
		ctx.font = FONTS[fs - 6];
		ctx.fillStyle = COL[0] * 0.3 + COL[1] * 0.59 + COL[2] * 0.11 > 0.55 ? '#10131a' : '#eef2f7';
		ctx.fillText(SYMS[symOf(i)], w.px[i], w.py[i]);
	}
}

function drawParticles(ctx) {
	const dt = view.dt;
	for (let k = 0; k < PMAX; k++) {
		const l = part.life[k];
		if (l <= 0) continue;
		part.life[k] = l - dt;
		part.x[k] += part.vx[k] * dt;
		part.y[k] += part.vy[k] * dt;
		const f = part.life[k] / part.max[k];
		ctx.globalAlpha = f * 0.8;
		ctx.fillStyle = CKEYS[part.col[k]];
		ctx.beginPath();
		ctx.arc(part.x[k], part.y[k], 2 + 4 * f, 0, 6.2832);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}

function spawnBurst(x, y, r, g, b, n, sp) {
	const ci = cIdx(r, g, b);
	for (let k = 0; k < n; k++) {
		const i = part.head;
		part.head = (part.head + 1) % PMAX;
		const an = Math.random() * 6.2832;
		const s = sp * (0.3 + Math.random() * 0.7);
		part.x[i] = x; part.y[i] = y;
		part.vx[i] = Math.cos(an) * s;
		part.vy[i] = Math.sin(an) * s;
		part.max[i] = part.life[i] = 0.3 + Math.random() * 0.5;
		part.col[i] = ci;
	}
}

function spawnVent(x, y, rim, amount) {
	const n = Math.min(2, 1 + (amount * 10) | 0);
	for (let k = 0; k < n; k++) {
		const an = Math.random() * 6.2832;
		spawnPuff(x + Math.cos(an) * rim, y + Math.sin(an) * rim,
			Math.cos(an) * 50 + w.vx[0], Math.sin(an) * 50 + w.vy[0]);
	}
}

function spawnPuff(x, y, vx, vy) {
	const i = part.head;
	part.head = (part.head + 1) % PMAX;
	part.x[i] = x; part.y[i] = y;
	part.vx[i] = vx; part.vy[i] = vy;
	part.max[i] = part.life[i] = 0.4 + Math.random() * 0.4;
	part.col[i] = EMBER_CI;
}

function drawAim(ctx) {
	if (!eng.aiming || w.playerDead) return;
	const p = eng.plan;
	const rp = radiusOf(0);
	ctx.globalAlpha = 0.55;
	ctx.strokeStyle = '#88c9e0';
	ctx.lineWidth = 1.5 / view.scale;
	ctx.setLineDash(DASH);
	ctx.beginPath();
	ctx.moveTo(w.px[0] + p.dirx * (rp + 4), w.py[0] + p.diry * (rp + 4));
	ctx.lineTo(p.ex, p.ey);
	ctx.stroke();
	ctx.setLineDash(NODASH);
	if (p.ok) {
		COL[0] = p.fr;
		COL[1] = p.fg + p.fb * 0.35;
		COL[2] = p.fb;
		const mx = Math.max(COL[0], COL[1], COL[2]) || 1;
		COL[0] /= mx; COL[1] /= mx; COL[2] /= mx;
		ctx.globalAlpha = 0.35;
		ctx.fillStyle = CKEYS[cIdx(COL[0], COL[1], COL[2])];
		ctx.beginPath();
		ctx.arc(p.ex, p.ey, RAD_K * Math.sqrt(p.m), 0, 6.2832);
		ctx.fill();
		ctx.globalAlpha = 0.7;
		ctx.setLineDash(DASH);
		ctx.stroke();
		ctx.setLineDash(NODASH);
	}
	const len = p.ok ? p.v / V_MAX * 240 : 6;
	ctx.globalAlpha = 0.9;
	ctx.strokeStyle = p.ok && p.v > 40 ? '#f2d986' : '#e05252';
	ctx.lineWidth = Math.min(14, 2 + p.m * 0.25) / view.scale;
	const bx = w.px[0] + p.dirx * (rp + 8), by = w.py[0] + p.diry * (rp + 8);
	ctx.beginPath();
	ctx.moveTo(bx, by);
	ctx.lineTo(bx + p.dirx * len, by + p.diry * len);
	ctx.stroke();
	ctx.globalAlpha = 1;
}

function drawDeadMsg(ctx) {
	ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
	ctx.font = FONTS[10];
	ctx.fillStyle = '#e05252';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText('vessel lost — rebuilding', view.w / 2, view.h / 2);
}

if (typeof module !== 'undefined') module.exports = {
	view, viewBoot, screenToWorld, spawnBurst, spawnVent, drawFrame, drawAim
};
