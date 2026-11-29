// owns: canvas 2D context, viewport scaling, camera, RGB fill cache, glyphs, trajectories, and telegraph
// edit for: visual styling, camera zoom/follow, circle/symbol/trajectory/marker rendering

const HEX = new Array(256);
for (let i = 0; i < 256; i++) HEX[i] = (i < 16 ? '0' : '') + i.toString(16);

const RENDER_SLOTS = 257;
const PHANTOM_SLOT = 256;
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

function drawFrame(w, eng, pred, flux) {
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
	if (flux) drawFluxField(ctx, w, flux);
	drawTrajectories(ctx, pred);
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (w.alive[i]) drawCircle(ctx, w, i, eng);
	}
	if (flux) drawFluxEntities(ctx, w, flux);
	drawIntersections(ctx, w, eng, pred);
	drawTelegraph(ctx, w, eng);
}

// ---- flux visuals: seeded Catalyst-bias metaball field, nebula rings, quarks, spawn telegraphs ----

const fieldStyles = Array.from({ length: 65 }, (_, i) => `rgba(90,165,205,${i / 128})`);
const FLUX_QN = 1024;
const qFillCache = new Array(FLUX_QN).fill(null);
const qFillR = new Float64Array(FLUX_QN);
const qFillG = new Float64Array(FLUX_QN);
const qFillB = new Float64Array(FLUX_QN);
let fluxFieldCanvas = null;
let fluxFieldCtx = null;

function normColorCss(r, g, b) {
	const cMax = Math.max(r, g, b, 1e-9);
	const dr = (255 * r / cMax) | 0;
	const dg = (255 * g / cMax) | 0;
	const db = (255 * b / cMax) | 0;
	return '#' + HEX[dr] + HEX[dg] + HEX[db];
}

function quarkCss(flux, i) {
	if (qFillCache[i] !== null && qFillR[i] === flux.qr[i] && qFillG[i] === flux.qg[i] && qFillB[i] === flux.qb[i]) {
		return qFillCache[i];
	}
	const c = normColorCss(flux.qr[i], flux.qg[i], flux.qb[i]);
	qFillCache[i] = c;
	qFillR[i] = flux.qr[i];
	qFillG[i] = flux.qg[i];
	qFillB[i] = flux.qb[i];
	return c;
}

function ensureFluxField() {
	if (fluxFieldCanvas) return typeof fluxFieldCtx.drawImage === 'function';
	if (typeof document === 'undefined' || !document.createElement) return false;
	const c = document.createElement('canvas');
	const fc = c && c.getContext ? c.getContext('2d') : null;
	if (!fc || typeof fc.drawImage !== 'function' || typeof fc.clearRect !== 'function' || typeof fc.fillRect !== 'function') {
		return false;
	}
	fluxFieldCanvas = c;
	fluxFieldCtx = fc;
	return true;
}

function drawFluxField(ctx, w, flux) {
	if (!flux.fieldOn || flux.gridW === 0) return;
	if (!ensureFluxField()) return;
	const GW = flux.gridW, GH = flux.gridH;
	if (fluxFieldCanvas.width !== GW || fluxFieldCanvas.height !== GH) { fluxFieldCanvas.width = GW; fluxFieldCanvas.height = GH; }
	const fc = fluxFieldCtx;
	fc.clearRect(0, 0, GW, GH);
	const thr = flux.THRESH;
	for (let j = 0; j < GH; j++) {
		for (let i = 0; i < GW; i++) {
			const d = flux.density[j * GW + i];
			const a = (d - thr * 0.5) / thr;
			if (a <= 0.02) continue;
			fc.fillStyle = fieldStyles[Math.min(64, (a * 64) | 0)];
			fc.fillRect(i, j, 1, 1);
		}
	}
	ctx.save();
	ctx.imageSmoothingEnabled = true;
	ctx.globalCompositeOperation = 'lighter';
	ctx.drawImage(fluxFieldCanvas, 0, 0, GW, GH, 0, 0, w.arenaW, w.arenaH);
	ctx.globalCompositeOperation = 'source-over';
	ctx.restore();
}

function drawRings(ctx, w, flux) {
	for (let r = 0; r < flux.ringAlive.length; r++) {
		if (!flux.ringAlive[r]) continue;
		const x = flux.ringX[r], y = flux.ringY[r], rad = flux.ringRad[r];
		ctx.strokeStyle = normColorCss(flux.ringMR[r], flux.ringMG[r], flux.ringMB[r]);
		ctx.globalAlpha = 0.5;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(x, y, rad, 0, TAU);
		ctx.stroke();
		ctx.globalAlpha = 1;
		// resident quarks ride the rotating rim
		for (let k = 0; k < flux.qalive.length; k++) {
			if (!flux.qalive[k] || flux.qstate[k] !== 2 || flux.qring[k] !== r) continue;
			ctx.fillStyle = quarkCss(flux, k);
			ctx.beginPath();
			ctx.arc(flux.qx[k], flux.qy[k], flux.QUARK_R * 0.8, 0, TAU);
			ctx.fill();
		}
	}
}

function drawQuarks(ctx, w, flux) {
	for (let k = 0; k < flux.qalive.length; k++) {
		if (!flux.qalive[k] || flux.qstate[k] === 2) continue;
		ctx.fillStyle = quarkCss(flux, k);
		ctx.globalAlpha = flux.qstate[k] === 1 ? 0.55 : 0.85;
		ctx.beginPath();
		ctx.arc(flux.qx[k], flux.qy[k], flux.QUARK_R, 0, TAU);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}

function drawFluxTelegraphs(ctx, w, flux) {
	for (let p = 0; p < flux.pendAlive.length; p++) {
		if (!flux.pendAlive[p]) continue;
		const t = Math.min(1, 1 - flux.pendT[p] / flux.SPAWN_INTERVAL_S);
		const site = flux.SITE_R * t;
		ctx.strokeStyle = 'rgba(240,246,255,0.5)';
		ctx.lineWidth = 1.4;
		ctx.setLineDash(DASH_LAUNCH);
		ctx.beginPath();
		ctx.arc(flux.pendX[p], flux.pendY[p], site, 0, TAU);
		ctx.stroke();
		ctx.setLineDash(DASH_SOLID);
		ctx.fillStyle = normColorCss(flux.pendR[p], flux.pendG[p], flux.pendB[p]);
		ctx.globalAlpha = 0.18 + 0.5 * t;
		ctx.beginPath();
		ctx.arc(flux.pendX[p], flux.pendY[p], site, 0, TAU);
		ctx.fill();
		ctx.globalAlpha = 1;
	}
}

function drawFluxEntities(ctx, w, flux) {
	drawRings(ctx, w, flux);
	drawQuarks(ctx, w, flux);
	drawFluxTelegraphs(ctx, w, flux);
}


if (typeof module !== 'undefined') module.exports = render;
