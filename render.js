// owns: canvas 2D context, viewport scaling, camera, RGB caches, glyphs, flux, trajectories, telegraph
// edit for: visual styling, camera zoom/follow, flux/circle/symbol/trajectory/marker rendering

const HEX = new Array(256);
for (let i = 0; i < 256; i++) HEX[i] = (i < 16 ? '0' : '') + i.toString(16);

const RENDER_SLOTS = 473;
const PHANTOM_SLOT = 256;
const FLUX_SLOT_BASE = 257;
const NEBULA_SLOT_BASE = 449;
const packedRgb = new Int32Array(RENDER_SLOTS).fill(-1);
const fillCss = new Array(RENDER_SLOTS).fill('#000000');
const glyphDark = new Uint8Array(RENDER_SLOTS);

const DASH_SOLID = [];
const DASH_CUR = [4, 6];
const DASH_LAUNCH = [8, 5];
const DASH_PROP = [3, 5];
const DASH_CHORD = [3, 3];
const HIT_COLORS = ['', '#38e889', '#ff5263', '#ffbe3b'];

const BG_COLOR = '#080a10';
const GRID_COLOR = '#101522';
const WALL_GLOW = '#1e2c48';
const WALL_STROKE = '#4c6b9e';
const QUARK_R_COLOR = '#ff3b52';
const QUARK_G_COLOR = '#38ff92';
const QUARK_B_COLOR = '#4aa8ff';
const PATH_CUR_COLOR = '#9cb2d6';
const PATH_LAUNCH_COLOR = '#7ce2ff';
const PATH_PROP_COLOR = '#cad6eb';
const RIM_DARK = 'rgba(6, 8, 14, 0.55)';
const PLAYER_RING = 'rgba(240, 246, 255, 0.32)';
const CHARGE_ARC = '#38e889';
const POST_RING = 'rgba(240, 246, 255, 0.38)';
const PHANTOM_RIM = 'rgba(240, 246, 255, 0.72)';
const BAR_TRACK = 'rgba(180, 198, 230, 0.25)';
const BAR_ACTIVE = '#f0f6ff';
const BAR_BLOCKED = '#ff6b6b';
const TICK_MAG = '#4da6ff';
const TICK_ENG = '#38e889';
const INK_DARK = '#090c14';
const INK_LIGHT = '#f3f7ff';
const GRID_STEP = 200;
const VIEW_SPAN_W = 1600;
const VIEW_SPAN_H = 1050;
const BAR_SCALE = 0.45;
const HALF_PI = Math.PI * 0.5;
const TAU = Math.PI * 2;

function drawPlus(ctx, x, y, r) {
	const s = r * 0.38;
	ctx.beginPath();
	ctx.moveTo(x - s, y);
	ctx.lineTo(x + s, y);
	ctx.moveTo(x, y - s);
	ctx.lineTo(x, y + s);
	ctx.stroke();
}

function drawMinus(ctx, x, y, r) {
	const s = r * 0.38;
	ctx.beginPath();
	ctx.moveTo(x - s, y);
	ctx.lineTo(x + s, y);
	ctx.stroke();
}

function drawUp(ctx, x, y, r) {
	const s = r * 0.42;
	ctx.beginPath();
	ctx.moveTo(x, y - s * 0.95);
	ctx.lineTo(x + s * 0.9, y + s * 0.65);
	ctx.lineTo(x - s * 0.9, y + s * 0.65);
	ctx.closePath();
	ctx.stroke();
}

function drawDown(ctx, x, y, r) {
	const s = r * 0.42;
	ctx.beginPath();
	ctx.moveTo(x, y + s * 0.95);
	ctx.lineTo(x + s * 0.9, y - s * 0.65);
	ctx.lineTo(x - s * 0.9, y - s * 0.65);
	ctx.closePath();
	ctx.stroke();
}

const GLYPHS = [null, drawPlus, drawMinus, drawUp, drawDown];

const render = {
	canvas: null,
	ctx: null,
	viewW: 1,
	viewH: 1,
	dpr: 1,
	camX: 1200,
	camY: 800,
	zoom: 1,
	camReady: false,
	init: initRender,
	resize: resizeRender,
	screenToWorldX(sx) { return render.camX + (sx - render.viewW * 0.5) / render.zoom; },
	screenToWorldY(sy) { return render.camY + (sy - render.viewH * 0.5) / render.zoom; },
	draw: drawFrame
};

function initRender(canvas) {
	render.canvas = canvas;
	render.ctx = canvas.getContext('2d', { alpha: false });
	resizeRender();
	window.addEventListener('resize', resizeRender);
}

function resizeRender() {
	if (!render.canvas) return;
	const dpr = window.devicePixelRatio || 1;
	const w = window.innerWidth || 800;
	const h = window.innerHeight || 600;
	render.dpr = dpr;
	render.viewW = w;
	render.viewH = h;
	render.canvas.width = (w * dpr) | 0;
	render.canvas.height = (h * dpr) | 0;
	render.zoom = Math.min(w / VIEW_SPAN_W, h / VIEW_SPAN_H);
}

function syncColorCache(i, r, g, b) {
	const cMax = Math.max(r, g, b, 1e-9);
	const dr = (255 * r / cMax) | 0;
	const dg = (255 * g / cMax) | 0;
	const db = (255 * b / cMax) | 0;
	const packed = (dr << 16) | (dg << 8) | db;
	if (packed === packedRgb[i]) return;
	packedRgb[i] = packed;
	fillCss[i] = '#' + HEX[dr] + HEX[dg] + HEX[db];
	glyphDark[i] = (dr * 299 + dg * 587 + db * 114) > 155000 ? 1 : 0;
}

function updateCamera(w) {
	const p = w.playerIdx;
	const tx = w.alive[p] ? w.x[p] : w.arenaW * 0.5;
	const ty = w.alive[p] ? w.y[p] : w.arenaH * 0.5;
	if (!render.camReady) {
		render.camX = tx;
		render.camY = ty;
		render.camReady = true;
		return;
	}
	render.camX += (tx - render.camX) * 0.14;
	render.camY += (ty - render.camY) * 0.14;
}

function drawArenaGrid(ctx, arenaW, arenaH) {
	ctx.strokeStyle = GRID_COLOR;
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let x = GRID_STEP; x < arenaW; x += GRID_STEP) {
		ctx.moveTo(x, 0);
		ctx.lineTo(x, arenaH);
	}
	for (let y = GRID_STEP; y < arenaH; y += GRID_STEP) {
		ctx.moveTo(0, y);
		ctx.lineTo(arenaW, y);
	}
	ctx.stroke();

	ctx.strokeStyle = WALL_GLOW;
	ctx.lineWidth = 6;
	ctx.strokeRect(0, 0, arenaW, arenaH);
	ctx.strokeStyle = WALL_STROKE;
	ctx.lineWidth = 2;
	ctx.strokeRect(0, 0, arenaW, arenaH);
}

function drawCircle(ctx, w, i, eng) {
	const x = w.x[i];
	const y = w.y[i];
	const rad = w.rad[i];
	syncColorCache(i, w.r[i], w.g[i], w.b[i]);

	ctx.fillStyle = fillCss[i];
	ctx.beginPath();
	ctx.arc(x, y, rad, 0, TAU);
	ctx.fill();

	ctx.strokeStyle = RIM_DARK;
	ctx.lineWidth = 1.5;
	ctx.stroke();

	if (i === w.playerIdx) {
		ctx.strokeStyle = PLAYER_RING;
		ctx.lineWidth = 2.2;
		ctx.beginPath();
		ctx.arc(x, y, rad + 4.5, 0, TAU);
		ctx.stroke();
		if (eng && eng.maxCharge > 0 && eng.charge > 0) {
			const ratio = Math.min(1, eng.charge / eng.maxCharge);
			ctx.strokeStyle = CHARGE_ARC;
			ctx.lineWidth = 2.4;
			ctx.beginPath();
			ctx.arc(x, y, rad + 4.5, -HALF_PI, -HALF_PI + TAU * ratio);
			ctx.stroke();
		}
	}

	const glyph = GLYPHS[w.sym[i]];
	if (!glyph || rad < 3.5) return;
	ctx.strokeStyle = glyphDark[i] ? INK_DARK : INK_LIGHT;
	ctx.lineWidth = Math.max(1.6, rad * 0.12);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	glyph(ctx, x, y, rad);
}

function drawBarTick(ctx, bx, by, px, py, dist, color) {
	const tx = bx + px * dist;
	const ty = by + py * dist;
	const nx = -py * 5.5;
	const ny = px * 5.5;
	ctx.strokeStyle = color;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(tx - nx, ty - ny);
	ctx.lineTo(tx + nx, ty + ny);
	ctx.stroke();
}

function drawPropellantPhantom(ctx, pl) {
	syncColorCache(PHANTOM_SLOT, pl.rp, pl.gp, pl.bp);
	ctx.globalAlpha = 0.42;
	ctx.fillStyle = fillCss[PHANTOM_SLOT];
	ctx.beginPath();
	ctx.arc(pl.xProp, pl.yProp, pl.radProp, 0, TAU);
	ctx.fill();
	ctx.globalAlpha = 1;
	ctx.strokeStyle = PHANTOM_RIM;
	ctx.lineWidth = 1.4;
	ctx.stroke();
}

function drawImpulseBar(ctx, x, y, rad, eng, pl) {
	const dx = eng.aimDx;
	const dy = eng.aimDy;
	const startR = rad + 8;
	const bx = x + dx * startR;
	const by = y + dy * startR;
	const reqLen = eng.reqSpeed * BAR_SCALE;
	const effLen = pl.uEff * BAR_SCALE;

	ctx.lineCap = 'round';
	ctx.strokeStyle = BAR_TRACK;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.moveTo(bx, by);
	ctx.lineTo(bx + dx * reqLen, by + dy * reqLen);
	ctx.stroke();

	if (effLen > 0.5) {
		ctx.strokeStyle = BAR_ACTIVE;
		ctx.lineWidth = 3.2;
		ctx.beginPath();
		ctx.moveTo(bx, by);
		ctx.lineTo(bx + dx * effLen, by + dy * effLen);
		ctx.stroke();
	} else {
		drawBarTick(ctx, bx, by, dx, dy, 0, BAR_BLOCKED);
	}

	if (pl.uMag < eng.reqSpeed - 0.5) {
		drawBarTick(ctx, bx, by, dx, dy, pl.uMag * BAR_SCALE, TICK_MAG);
	}
	if (pl.uEnergy < eng.reqSpeed - 0.5) {
		drawBarTick(ctx, bx, by, dx, dy, pl.uEnergy * BAR_SCALE, TICK_ENG);
	}
}

function drawTelegraph(ctx, w, eng) {
	if (!eng) return;
	const p = w.playerIdx;
	const pl = eng.plan;
	if (!w.alive[p] || !pl.valid) return;

	const x = w.x[p];
	const y = w.y[p];
	ctx.strokeStyle = POST_RING;
	ctx.lineWidth = 1.2;
	ctx.beginPath();
	ctx.arc(x, y, pl.radShipNew, 0, TAU);
	ctx.stroke();

	drawPropellantPhantom(ctx, pl);
	drawImpulseBar(ctx, x, y, w.rad[p], eng, pl);
}

function drawPathSegments(ctx, path, color, dash, width, baseAlpha, horizon) {
	if (!path || path.count === 0) return;
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.setLineDash(dash);
	for (let i = 0; i < path.count; i++) {
		const fade = 1 - 0.72 * (path.t0[i] / horizon);
		ctx.globalAlpha = baseAlpha * (fade > 0.18 ? fade : 0.18);
		ctx.beginPath();
		ctx.moveTo(path.x0[i], path.y0[i]);
		ctx.lineTo(path.x1[i], path.y1[i]);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
	ctx.setLineDash(DASH_SOLID);
}

function drawTrajectories(ctx, pred) {
	if (!pred) return;
	drawPathSegments(ctx, pred.curPath, PATH_CUR_COLOR, DASH_CUR, 1.5, 0.42, pred.T_HORIZON);
	if (!pred.launchActive) return;
	drawPathSegments(ctx, pred.propPath, PATH_PROP_COLOR, DASH_PROP, 1.3, 0.34, pred.T_PROP_HORIZON);
	drawPathSegments(ctx, pred.launchPath, PATH_LAUNCH_COLOR, DASH_LAUNCH, 1.9, 0.78, pred.T_HORIZON);
}

function drawHitSet(ctx, w, hits, shipRad, horizon, priAlpha, secAlpha) {
	for (let k = 0; k < hits.count; k++) {
		const targ = hits.target[k];
		if (!w.alive[targ]) continue;
		const sx = hits.shipX[k];
		const sy = hits.shipY[k];
		const tx = hits.targX[k];
		const ty = hits.targY[k];
		const tr = w.rad[targ];
		const color = HIT_COLORS[hits.kind[k]];
		const alpha = (k === 0 ? priAlpha : secAlpha) * (1 - 0.45 * (hits.time[k] / horizon));

		ctx.strokeStyle = color;
		ctx.fillStyle = color;
		ctx.globalAlpha = alpha;
		ctx.lineWidth = 1.2;
		ctx.setLineDash(DASH_CHORD);
		ctx.beginPath();
		ctx.moveTo(sx, sy);
		ctx.lineTo(tx, ty);
		ctx.stroke();

		ctx.setLineDash(DASH_SOLID);
		ctx.lineWidth = k === 0 ? 1.8 : 1.2;
		ctx.beginPath();
		ctx.arc(tx, ty, tr, 0, TAU);
		ctx.stroke();

		ctx.beginPath();
		ctx.arc(sx, sy, 3.2, 0, TAU);
		ctx.fill();

		if (k !== 0) continue;
		const glyph = GLYPHS[w.sym[targ]];
		if (glyph && tr >= 5) {
			ctx.lineWidth = Math.max(1.4, tr * 0.1);
			glyph(ctx, tx, ty, tr);
		}
		ctx.globalAlpha = alpha * 0.45;
		ctx.lineWidth = 1.1;
		ctx.beginPath();
		ctx.arc(sx, sy, shipRad, 0, TAU);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
	ctx.setLineDash(DASH_SOLID);
}

function drawIntersections(ctx, w, eng, pred) {
	if (!pred) return;
	const p = w.playerIdx;
	if (!w.alive[p]) return;
	drawHitSet(ctx, w, pred.curHits, w.rad[p], pred.T_HORIZON, 0.42, 0.2);
	if (pred.launchActive && eng) {
		drawHitSet(ctx, w, pred.launchHits, eng.plan.radShipNew, pred.T_HORIZON, 0.88, 0.4);
	}
}

function drawLens(ctx, x1, y1, r1, x2, y2, r2, color, alpha) {
	const dx = x2 - x1;
	const dy = y2 - y1;
	const d = Math.hypot(dx, dy);
	if (d < 1e-4 || d >= r1 + r2 || d <= Math.abs(r1 - r2)) return;
	const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
	const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
	const px = x1 + a * dx / d;
	const py = y1 + a * dy / d;
	const ix1 = px - h * dy / d;
	const iy1 = py + h * dx / d;
	const ix2 = px + h * dy / d;
	const iy2 = py - h * dx / d;
	const a1 = Math.atan2(iy1 - y1, ix1 - x1);
	const a2 = Math.atan2(iy2 - y1, ix2 - x1);
	const b1 = Math.atan2(iy1 - y2, ix1 - x2);
	const b2 = Math.atan2(iy2 - y2, ix2 - x2);
	ctx.fillStyle = color;
	ctx.globalAlpha = alpha;
	ctx.beginPath();
	ctx.moveTo(ix1, iy1);
	ctx.arc(x1, y1, r1, a1, a2, false);
	ctx.lineTo(ix2, iy2);
	ctx.arc(x2, y2, r2, b2, b1, true);
	ctx.closePath();
	ctx.fill();
}

function drawNebulae(ctx, fx) {
	if (!fx.ringMode) return;
	ctx.globalCompositeOperation = 'lighter';
	ctx.lineCap = 'round';

	for (let n = 0; n < fx.MAX_NEBULAE; n++) {
		if (!fx.nalive[n]) continue;
		const x = fx.nx[n];
		const y = fx.ny[n];
		const r = fx.nrad[n];
		const m = fx.nmass[n];
		const slot = NEBULA_SLOT_BASE + n;
		syncColorCache(slot, fx.nr[n], fx.ng[n], fx.nb[n]);
		const color = fillCss[slot];
		const flash = fx.nflash[n];
		const readiness = Math.min(1, m / fx.SPAWN_MASS);
		const alpha = 0.16 * readiness + flash * 2.2;

		ctx.fillStyle = color;
		ctx.globalAlpha = 0.10 * readiness;
		ctx.beginPath();
		ctx.arc(x, y, r * 0.5, 0, TAU);
		ctx.fill();

		ctx.strokeStyle = color;
		ctx.globalAlpha = alpha > 1 ? 1 : alpha;
		ctx.lineWidth = r * 0.16;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, TAU);
		ctx.stroke();

		const prog = fx.ntimer[n] / fx.NUCLEATE_DELAY;
		if (fx.ntimer[n] > 0.04) {
			const pr = prog > 1 ? 1 : prog;
			ctx.globalAlpha = 0.3 + 0.6 * pr;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.arc(x, y, r + 6 - 4 * pr, 0, TAU);
			ctx.stroke();
		}
	}

	for (let a = 0; a < fx.MAX_NEBULAE; a++) {
		if (!fx.nalive[a]) continue;
		for (let b = a + 1; b < fx.MAX_NEBULAE; b++) {
			if (!fx.nalive[b]) continue;
			const dx = fx.nx[b] - fx.nx[a];
			const dy = fx.ny[b] - fx.ny[a];
			const d = Math.hypot(dx, dy);
			if (d >= fx.nrad[a] + fx.nrad[b] || d < 1e-4) continue;
			const slotA = NEBULA_SLOT_BASE + a;
			syncColorCache(slotA, fx.nr[a], fx.ng[a], fx.nb[a]);
			const prog = Math.min(1, Math.max(fx.ntimer[a], fx.ntimer[b]) / fx.NUCLEATE_DELAY);
			drawLens(ctx, fx.nx[a], fx.ny[a], fx.nrad[a], fx.nx[b], fx.ny[b], fx.nrad[b], fillCss[slotA], 0.10 + 0.28 * prog);
		}
	}

	for (let i = 0; i < fx.MAX_QUARKS; i++) {
		if (!fx.qalive[i] || fx.qstate[i] !== fx.QS_RING) continue;
		const cr = fx.qr[i];
		const cg = fx.qg[i];
		const cb = fx.qb[i];
		ctx.strokeStyle = cr >= cg && cr >= cb ? QUARK_R_COLOR : cg >= cb ? QUARK_G_COLOR : QUARK_B_COLOR;
		ctx.fillStyle = ctx.strokeStyle;
		ctx.globalAlpha = 0.85;
		ctx.beginPath();
		ctx.arc(fx.qx[i], fx.qy[i], 2.2, 0, TAU);
		ctx.fill();
		ctx.globalAlpha = 0.4;
		ctx.lineWidth = 1.4;
		ctx.beginPath();
		ctx.moveTo(fx.qx[i] - fx.qvx[i] * 0.03, fx.qy[i] - fx.qvy[i] * 0.03);
		ctx.lineTo(fx.qx[i], fx.qy[i]);
		ctx.stroke();
	}

	ctx.globalAlpha = 1;
}

function drawFluxLayer(ctx, w, fx) {
	if (!fx) return;
	const cellW = w.arenaW / fx.GRID_W;
	const cellH = w.arenaH / fx.GRID_H;
	const outerR = Math.max(cellW, cellH) * 0.85;
	const innerR = outerR * 0.52;

	ctx.globalCompositeOperation = 'lighter';
	ctx.lineCap = 'round';

	for (let c = 0; c < fx.GRID_CELLS; c++) {
		const r = fx.fr[c];
		const g = fx.fg[c];
		const b = fx.fb[c];
		const m = r + g + b;
		if (m < 0.12 && fx.nucTimer[c] <= 0.04) continue;

		const gx = c % fx.GRID_W;
		const gy = (c / fx.GRID_W) | 0;
		const cx = (gx + 0.5) * cellW;
		const cy = (gy + 0.5) * cellH;
		const slot = FLUX_SLOT_BASE + c;
		syncColorCache(slot, r, g, b);
		const color = fillCss[slot];

		if (m >= 0.12) {
			let norm = m / fx.SPAWN_MASS;
			if (norm > 1.3) norm = 1.3;
			ctx.fillStyle = color;
			ctx.globalAlpha = 0.10 * norm;
			ctx.beginPath();
			ctx.arc(cx, cy, outerR, 0, TAU);
			ctx.fill();
			ctx.globalAlpha = 0.16 * norm;
			ctx.beginPath();
			ctx.arc(cx, cy, innerR, 0, TAU);
			ctx.fill();
		}

		if (fx.nucTimer[c] > 0.04) {
			let prog = fx.nucTimer[c] / fx.NUCLEATE_DELAY;
			if (prog > 1) prog = 1;
			ctx.strokeStyle = color;
			ctx.globalAlpha = 0.25 + 0.65 * prog;
			ctx.lineWidth = 1.8;
			ctx.beginPath();
			ctx.arc(cx, cy, 48 - 30 * prog, 0, TAU);
			ctx.stroke();
			if (prog > 0.35) {
				const symA = fx.nucPair[c] === 0 ? 1 : 3;
				ctx.lineWidth = 1.5;
				GLYPHS[symA](ctx, cx - 11, cy, 18);
				GLYPHS[symA + 1](ctx, cx + 11, cy, 18);
			}
		}
	}

	drawNebulae(ctx, fx);

	ctx.lineWidth = 2.2;
	for (let i = 0; i < fx.MAX_QUARKS; i++) {
		if (!fx.qalive[i]) continue;
		const x = fx.qx[i];
		const y = fx.qy[i];
		const cr = fx.qr[i];
		const cg = fx.qg[i];
		const cb = fx.qb[i];
		ctx.strokeStyle = cr >= cg && cr >= cb ? QUARK_R_COLOR : cg >= cb ? QUARK_G_COLOR : QUARK_B_COLOR;
		ctx.globalAlpha = 0.22 + 0.78 * fx.qheat[i];
		ctx.beginPath();
		ctx.moveTo(x - fx.qvx[i] * 0.032, y - fx.qvy[i] * 0.032);
		ctx.lineTo(x, y);
		ctx.stroke();
	}

	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'source-over';
}

function drawFrame(w, eng, pred, fx) {
	const ctx = render.ctx;
	if (!ctx) return;
	updateCamera(w);

	const dpr = render.dpr;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.fillStyle = BG_COLOR;
	ctx.fillRect(0, 0, render.viewW, render.viewH);

	const z = render.zoom * dpr;
	const ox = (render.viewW * 0.5 - render.camX * render.zoom) * dpr;
	const oy = (render.viewH * 0.5 - render.camY * render.zoom) * dpr;
	ctx.setTransform(z, 0, 0, z, ox, oy);

	drawArenaGrid(ctx, w.arenaW, w.arenaH);
	drawFluxLayer(ctx, w, fx);
	drawTrajectories(ctx, pred);
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (w.alive[i]) drawCircle(ctx, w, i, eng);
	}
	drawIntersections(ctx, w, eng, pred);
	drawTelegraph(ctx, w, eng);
}

if (typeof module !== 'undefined') module.exports = render;
