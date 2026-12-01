// owns: canvas 2D context, viewport scaling, camera, RGB fill cache, glyphs, trajectories, telegraph, flux visuals
// edit for: visual styling, camera zoom/follow, circle/symbol/trajectory/marker rendering, fog and nebula layers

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
const HIT_COLORS = ['', '#38e889', '#ff5263', '#ffbe3b', '#aab5c8'];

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
const COLOR_HALF_TINT = 'rgba(120, 60, 140, 0.05)';
const HUE_ZONE_TINT = 'rgba(48, 166, 180, 0.09)';
const MIDLINE_COLOR = 'rgba(170, 130, 220, 0.35)';
const DEPLETION_HEX = '#e89228';
const DEPLETION_LINE = 'rgba(232, 152, 56, 0.36)';
const DEPLETION_MARK = 'rgba(232, 152, 56, 0.22)';
const ANTIQUARK_GLYPH = '#a9b7d4';
const DEP_COLS = 72;
const DEP_ROWS = 48;
const DEP_TICK = 6;
const DASH_MIDLINE = [14, 10];
// Oriented so (-dy, dx) always points toward field < threshold (into Zone D)
const MS_A = Int8Array.of(-1, 0, 1, 1, 2, -1, 2, 2, 3, 0, -1, 1, 3, 0, 3, -1);
const MS_B = Int8Array.of(-1, 3, 0, 3, 1, -1, 0, 3, 2, 2, -1, 2, 1, 1, 0, -1);
const depEdgeX = new Float64Array(4);
const depEdgeY = new Float64Array(4);
const depSegs = new Float64Array(2048 * 4);
const depLayer = { canvas: null, ctx: null, sig: NaN };
let depRowA = new Float64Array(DEP_COLS);
let depRowB = new Float64Array(DEP_COLS);
const VIEW_SPAN_W = 1600;
const VIEW_SPAN_H = 1050;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 8;
const ZOOM_RATE = 0.0045;
const PINCH_RATE = 0.0025;
const BAR_SCALE = 0.45;
const HALF_PI = Math.PI * 0.5;
const TAU = Math.PI * 2;
const FOG_SCALE = 0.2;
const FOG_ALPHA = 0.62;

// Low-res offscreen fog is the metaball blur: additive blobs, subtractive circle
// shadows, then a smoothed upscale. 64-entry quantized palette avoids per-blob strings.
const FLUX_PAL = new Array(64);
const fog = { canvas: null, ctx: null, w: 0, h: 0 };

function fluxPal(cr, cg, cb) {
	const dr = (255 * cr) | 0;
	const dg = (255 * cg) | 0;
	const db = (255 * cb) | 0;
	const idx = ((dr >> 6) << 4) | ((dg >> 6) << 2) | (db >> 6);
	let s = FLUX_PAL[idx];
	if (s === undefined) {
		s = '#' + HEX[dr] + HEX[dg] + HEX[db];
		FLUX_PAL[idx] = s;
	}
	return s;
}

function syncFogCanvas(w) {
	const fw = Math.max(8, Math.ceil(w.arenaW * FOG_SCALE));
	const fh = Math.max(8, Math.ceil(w.arenaH * FOG_SCALE));
	if (fog.canvas && fog.w === fw && fog.h === fh) return;
	fog.w = fw;
	fog.h = fh;
	if (!fog.canvas) {
		fog.canvas = document.createElement('canvas');
		fog.ctx = fog.canvas.getContext('2d');
	}
	fog.canvas.width = fw;
	fog.canvas.height = fh;
}

function fogBlob(c, x, y, rad, cr, cg, cb, alpha) {
	c.globalAlpha = alpha;
	c.fillStyle = fluxPal(cr, cg, cb);
	c.beginPath();
	c.arc(x * FOG_SCALE, y * FOG_SCALE, rad * FOG_SCALE, 0, TAU);
	c.fill();
}

function drawFogLayer(w, fx) {
	if (!fx) return;
	syncFogCanvas(w);
	const c = fog.ctx;
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.globalCompositeOperation = 'source-over';
	c.clearRect(0, 0, fog.w, fog.h);
	c.globalCompositeOperation = 'lighter';
	for (let k = 0; k < fx.MAX_NEBULAE; k++) {
		if (!fx.nal[k] || fx.nmass[k] <= 0) continue;
		const mx = Math.max(fx.nr[k], fx.ng[k], fx.nb[k], 1e-9);
		fogBlob(c, fx.nx[k], fx.ny[k], fx.ringR(k) * 1.25, fx.nr[k] / mx, fx.ng[k] / mx, fx.nb[k] / mx, Math.min(0.42, 0.1 + 0.008 * fx.nmass[k]));
	}
	for (let i = 0; i < fx.MAX_QUARKS; i++) {
		const m = fx.qr[i] + fx.qg[i] + fx.qb[i];
		if (fx.qstate[i] === fx.Q_NONE || m <= 0) continue;
		const mx = Math.max(fx.qr[i], fx.qg[i], fx.qb[i], 1e-9);
		fogBlob(c, fx.qx[i], fx.qy[i], Math.min(70, 22 + 6 * m), fx.qr[i] / mx, fx.qg[i] / mx, fx.qb[i] / mx, Math.min(0.55, 0.18 + 0.12 * m));
	}
	c.globalCompositeOperation = 'destination-out';
	c.fillStyle = '#000000';
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		const str = fx.SHADOW_BASE + fx.SHADOW_MASS_K * Math.min(w.mass[i], fx.SHADOW_MASS_CAP);
		c.globalAlpha = Math.min(0.9, 0.35 + 0.02 * str);
		c.beginPath();
		c.arc(w.x[i] * FOG_SCALE, w.y[i] * FOG_SCALE, (w.rad[i] * fx.SHADOW_SPAN + fx.SHADOW_PAD) * FOG_SCALE, 0, TAU);
		c.fill();
	}
	const ctx = render.ctx;
	ctx.globalAlpha = FOG_ALPHA;
	ctx.globalCompositeOperation = 'lighter';
	ctx.drawImage(fog.canvas, 0, 0, w.arenaW, w.arenaH);
	ctx.globalCompositeOperation = 'source-over';
	ctx.globalAlpha = 1;
}

// Stationary virtual antiquarks left by emissions, drawn at their deposit nodes when enabled
function drawAntiquarks(ctx, w, fx) {
	ctx.strokeStyle = ANTIQUARK_GLYPH;
	ctx.lineWidth = 1.2;
	for (let gy = 0; gy < fx.DEPLETION_ROWS; gy++) {
		const py = w.arenaH * gy / (fx.DEPLETION_ROWS - 1);
		for (let gx = 0; gx < fx.DEPLETION_COLS; gx++) {
			const v = fx.antiquarkField[gy * fx.DEPLETION_COLS + gx];
			if (v < 0.05) continue;
			ctx.globalAlpha = Math.min(0.65, 0.18 + 0.08 * v);
			ctx.beginPath();
			ctx.arc(w.arenaW * gx / (fx.DEPLETION_COLS - 1), py, 1.5 + Math.min(4.5, v * 1.5), 0, TAU);
			ctx.stroke();
		}
	}
	ctx.globalAlpha = 1;
}

function drawFluxCrisp(ctx, w, fx) {
	if (!fx) return;
	if (fx.showAntiquarks) drawAntiquarks(ctx, w, fx);
	ctx.lineWidth = 1.5;
	for (let k = 0; k < fx.MAX_NEBULAE; k++) {
		if (!fx.nal[k]) continue;
		const breathe = 1 + fx.BREATHE_AMP * Math.sin(fx.simT * fx.BREATHE_RATE + fx.nphase[k]);
		const mx = Math.max(fx.nr[k], fx.ng[k], fx.nb[k], 1e-9);
		ctx.strokeStyle = fluxPal(fx.nr[k] / mx, fx.ng[k] / mx, fx.nb[k] / mx);
		ctx.globalAlpha = 0.16;
		ctx.beginPath();
		ctx.arc(fx.nx[k], fx.ny[k], fx.ringR(k) * breathe, 0, TAU);
		ctx.stroke();
	}
	for (let i = 0; i < fx.MAX_QUARKS; i++) {
		const st = fx.qstate[i];
		if (st === fx.Q_NONE) continue;
		const m = fx.qr[i] + fx.qg[i] + fx.qb[i];
		if (m <= 0) continue;
		const mx = Math.max(fx.qr[i], fx.qg[i], fx.qb[i], 1e-9);
		const col = fluxPal(fx.qr[i] / mx, fx.qg[i] / mx, fx.qb[i] / mx);
		if (st === fx.Q_FREE) {
			ctx.strokeStyle = col;
			ctx.globalAlpha = 0.5;
			ctx.lineWidth = 1.8;
			ctx.beginPath();
			ctx.moveTo(fx.qx[i], fx.qy[i]);
			ctx.lineTo(fx.qx[i] - fx.qvx[i] * 0.045, fx.qy[i] - fx.qvy[i] * 0.045);
			ctx.stroke();
		}
		ctx.fillStyle = col;
		ctx.globalAlpha = st === fx.Q_RING ? 0.85 : st === fx.Q_DOCK ? 0.8 : 0.9;
		ctx.beginPath();
		ctx.arc(fx.qx[i], fx.qy[i], 2.4, 0, TAU);
		ctx.fill();
	}
	for (let k = 0; k < fx.np; k++) {
		const t = 1 - fx.pt[k] / fx.TELEGRAPH_T;
		const ease = 1 - (1 - t) * (1 - t);
		const rad = fx.pr0[k] + (fx.pr1[k] - fx.pr0[k]) * ease;
		const mx = Math.max(fx.pmr[k], fx.pmg[k], fx.pmb[k], 1e-9);
		const col = fluxPal(fx.pmr[k] / mx, fx.pmg[k] / mx, fx.pmb[k] / mx);
		const rot = fx.simT * 1.3;
		ctx.strokeStyle = col;
		ctx.globalAlpha = 0.25 + 0.6 * t;
		ctx.lineWidth = 1.6;
		ctx.beginPath();
		ctx.arc(fx.pdx[k], fx.pdy[k], rad, rot, rot + 2.4);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(fx.pdx[k], fx.pdy[k], rad, rot + Math.PI, rot + Math.PI + 2.4);
		ctx.stroke();
		ctx.globalAlpha = 0.08;
		ctx.fillStyle = col;
		ctx.beginPath();
		ctx.arc(fx.pdx[k], fx.pdy[k], rad, 0, TAU);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}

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

function drawLetterR(ctx, x, y, r) {
	const s = r * 0.4;
	ctx.beginPath();
	ctx.moveTo(x - 0.5 * s, y + s);
	ctx.lineTo(x - 0.5 * s, y - s);
	ctx.lineTo(x + 0.1 * s, y - s);
	ctx.arc(x + 0.1 * s, y - 0.5 * s, 0.5 * s, -HALF_PI, HALF_PI);
	ctx.lineTo(x - 0.5 * s, y);
	ctx.moveTo(x, y);
	ctx.lineTo(x + 0.6 * s, y + s);
	ctx.stroke();
}

function drawLetterG(ctx, x, y, r) {
	const s = r * 0.4;
	ctx.beginPath();
	ctx.arc(x, y, s, -0.8, 0, true);
	ctx.lineTo(x + 0.15 * s, y);
	ctx.stroke();
}

function drawLetterB(ctx, x, y, r) {
	const s = r * 0.4;
	ctx.beginPath();
	ctx.moveTo(x - 0.5 * s, y + s);
	ctx.lineTo(x - 0.5 * s, y - s);
	ctx.lineTo(x, y - s);
	ctx.arc(x, y - 0.5 * s, 0.5 * s, -HALF_PI, HALF_PI);
	ctx.lineTo(x - 0.5 * s, y);
	ctx.moveTo(x, y);
	ctx.arc(x + 0.05 * s, y + 0.5 * s, 0.5 * s, -HALF_PI, HALF_PI);
	ctx.lineTo(x - 0.5 * s, y + s);
	ctx.stroke();
}

const GLYPHS = [null, drawPlus, drawMinus, drawUp, drawDown];
const COLOR_GLYPHS = [drawLetterR, drawLetterG, drawLetterB];
// Indexed by hueSector() + 1, matching world.HUE_SECTOR_SYM: inert (slot 0) draws nothing
const HUE_GLYPHS = [null, drawPlus, drawUp, drawMinus, drawDown];

function circleGlyph(w, i, x, y) {
	const zone = w.zoneAt(x, y);
	if (zone === w.ZONE_B) return COLOR_GLYPHS[w.dominantChannel(w.r[i], w.g[i], w.b[i])];
	if (zone === w.ZONE_C) return HUE_GLYPHS[w.hueSector(w.r[i], w.g[i], w.b[i]) + 1];
	return GLYPHS[w.sym[i]];
}

const render = {
	canvas: null,
	ctx: null,
	viewW: 1,
	viewH: 1,
	dpr: 1,
	camX: 1200,
	camY: 800,
	zoom: 1,
	zoomUser: 1,
	fitZoom: 1,
	ZOOM_RATE,
	PINCH_RATE,
	camReady: false,
	init: initRender,
	resize: resizeRender,
	zoomBy(f) {
		const z = render.zoomUser * f;
		render.zoomUser = z < ZOOM_MIN ? ZOOM_MIN : z > ZOOM_MAX ? ZOOM_MAX : z;
		render.zoom = render.fitZoom * render.zoomUser;
	},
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
	render.fitZoom = Math.min(w / VIEW_SPAN_W, h / VIEW_SPAN_H);
	render.zoom = render.fitZoom * render.zoomUser;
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

function syncDepLayer(w, fl) {
	fl.depletionValueAt(w, 0, 0);
	const f = fl.depletionField;
	const thresh = fl.DEPLETION_THRESHOLD;
	let sig = w.arenaW * 31 + w.arenaH * 17 + thresh * 997;
	for (let i = 0; i < f.length; i++) sig = sig * 1.0003 + f[i] * (i + 1);
	// Halos glide, so the baked matter field moves the amber boundary without circles moving
	const mf = fl.matterField;
	for (let i = 0; i < mf.length; i++) sig = sig * 1.0003 + mf[i] * (i + 2);
	// Circle halos ride on the field, so moved circles must repaint the amber layer too
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (!w.alive[i]) continue;
		sig = sig * 1.0003 + w.x[i] * (i + 7) + w.y[i] * (i + 11);
	}
	if (!depLayer.canvas) {
		depLayer.canvas = document.createElement('canvas');
		depLayer.canvas.width = DEP_COLS;
		depLayer.canvas.height = DEP_ROWS;
		depLayer.ctx = depLayer.canvas.getContext('2d');
	}
	if (sig === depLayer.sig) return;
	depLayer.sig = sig;
	const c = depLayer.ctx;
	c.clearRect(0, 0, DEP_COLS, DEP_ROWS);
	if (thresh <= 0) return;
	c.fillStyle = DEPLETION_HEX;
	for (let y = 0; y < DEP_ROWS; y++) {
		const wy = (y + 0.5) / DEP_ROWS * w.arenaH;
		for (let x = 0; x < DEP_COLS; x++) {
			const val = fl.densityValueAt(w, (x + 0.5) / DEP_COLS * w.arenaW, wy, -1, -1);
			if (val >= thresh) continue;
			c.globalAlpha = 0.045 + 0.075 * (1 - Math.max(0, val) / thresh);
			c.fillRect(x, y, 1, 1);
		}
	}
	c.globalAlpha = 1;
}

function pushDepSeg(n, ea, eb) {
	const o = n * 4;
	depSegs[o] = depEdgeX[ea];
	depSegs[o + 1] = depEdgeY[ea];
	depSegs[o + 2] = depEdgeX[eb];
	depSegs[o + 3] = depEdgeY[eb];
	return n + 1;
}

function depNodeValue(w, fl, gx, gy) {
	return fl.densityValueAt(w, gx * w.arenaW / (DEP_COLS - 1), gy * w.arenaH / (DEP_ROWS - 1), -1, -1);
}

function collectDepletionSegs(w, fl) {
	const thresh = fl.DEPLETION_THRESHOLD;
	const cw = w.arenaW / (DEP_COLS - 1);
	const ch = w.arenaH / (DEP_ROWS - 1);
	let n = 0;
	for (let gx = 0; gx < DEP_COLS; gx++) depRowA[gx] = depNodeValue(w, fl, gx, 0);
	for (let gy = 0; gy < DEP_ROWS - 1; gy++) {
		for (let gx = 0; gx < DEP_COLS; gx++) depRowB[gx] = depNodeValue(w, fl, gx, gy + 1);
		const y0 = gy * ch;
		const y1 = y0 + ch;
		for (let gx = 0; gx < DEP_COLS - 1; gx++) {
			const v00 = depRowA[gx];
			const v10 = depRowA[gx + 1];
			const v01 = depRowB[gx];
			const v11 = depRowB[gx + 1];
			const mask = (v00 < thresh ? 1 : 0) | (v10 < thresh ? 2 : 0) | (v11 < thresh ? 4 : 0) | (v01 < thresh ? 8 : 0);
			if (mask === 0 || mask === 15) continue;
			const x0 = gx * cw;
			const x1 = x0 + cw;
			depEdgeX[0] = v10 !== v00 ? x0 + cw * (thresh - v00) / (v10 - v00) : x0;
			depEdgeY[0] = y0;
			depEdgeX[1] = x1;
			depEdgeY[1] = v11 !== v10 ? y0 + ch * (thresh - v10) / (v11 - v10) : y0;
			depEdgeX[2] = v11 !== v01 ? x0 + cw * (thresh - v01) / (v11 - v01) : x0;
			depEdgeY[2] = y1;
			depEdgeX[3] = x0;
			depEdgeY[3] = v01 !== v00 ? y0 + ch * (thresh - v00) / (v01 - v00) : y0;
			if (mask === 5) {
				const dCenter = (v00 + v10 + v01 + v11) * 0.25 < thresh;
				n = pushDepSeg(n, 0, dCenter ? 1 : 3);
				n = pushDepSeg(n, 2, dCenter ? 3 : 1);
				continue;
			}
			if (mask === 10) {
				const dCenter = (v00 + v10 + v01 + v11) * 0.25 < thresh;
				n = pushDepSeg(n, dCenter ? 3 : 1, 0);
				n = pushDepSeg(n, dCenter ? 1 : 3, 2);
				continue;
			}
			n = pushDepSeg(n, MS_A[mask], MS_B[mask]);
		}
		const t = depRowA;
		depRowA = depRowB;
		depRowB = t;
	}
	return n;
}

function drawDepletionMarks(ctx, w, fl) {
	const segCount = collectDepletionSegs(w, fl);
	if (segCount > 0) {
		ctx.strokeStyle = DEPLETION_LINE;
		ctx.lineWidth = 1.6;
		ctx.setLineDash(DASH_MIDLINE);
		ctx.beginPath();
		for (let k = 0; k < segCount; k++) {
			const o = k * 4;
			ctx.moveTo(depSegs[o], depSegs[o + 1]);
			ctx.lineTo(depSegs[o + 2], depSegs[o + 3]);
		}
		ctx.stroke();
		ctx.setLineDash(DASH_SOLID);
	}
	ctx.strokeStyle = DEPLETION_MARK;
	ctx.lineWidth = 1.2;
	ctx.beginPath();
	for (let k = 0; k < segCount; k++) {
		const o = k * 4;
		const ax = depSegs[o];
		const ay = depSegs[o + 1];
		const dx = depSegs[o + 2] - ax;
		const dy = depSegs[o + 3] - ay;
		const len = Math.hypot(dx, dy);
		if (len < 16) continue;
		const mx = ax + dx * 0.5;
		const my = ay + dy * 0.5;
		ctx.moveTo(mx, my);
		ctx.lineTo(mx - dy / len * DEP_TICK, my + dx / len * DEP_TICK);
	}
	for (let y = GRID_STEP; y < w.arenaH; y += GRID_STEP) {
		for (let x = GRID_STEP; x < w.arenaW; x += GRID_STEP) {
			if (!fl.depletedAt(w, x, y, -1, -1)) continue;
			ctx.moveTo(x - 3.5, y - 3.5);
			ctx.lineTo(x + 3.5, y + 3.5);
			ctx.moveTo(x + 3.5, y - 3.5);
			ctx.lineTo(x - 3.5, y + 3.5);
		}
	}
	ctx.stroke();
}

function drawArenaGrid(ctx, w, fl) {
	const arenaW = w.arenaW;
	const arenaH = w.arenaH;
	ctx.fillStyle = COLOR_HALF_TINT;
	ctx.fillRect(0, 0, arenaW * 0.5, arenaH);
	ctx.fillStyle = HUE_ZONE_TINT;
	ctx.beginPath();
	ctx.arc(arenaW, arenaH * 0.5, w.hueZoneRadius(), HALF_PI, HALF_PI * 3);
	ctx.closePath();
	ctx.fill();
	if (fl) {
		syncDepLayer(w, fl);
		ctx.drawImage(depLayer.canvas, 0, 0, arenaW, arenaH);
	}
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

	ctx.strokeStyle = MIDLINE_COLOR;
	ctx.lineWidth = 2;
	ctx.setLineDash(DASH_MIDLINE);
	ctx.beginPath();
	ctx.moveTo(arenaW * 0.5, 0);
	ctx.lineTo(arenaW * 0.5, arenaH);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(arenaW, arenaH * 0.5, w.hueZoneRadius(), HALF_PI, HALF_PI * 3);
	ctx.stroke();
	ctx.setLineDash(DASH_SOLID);
	if (fl) drawDepletionMarks(ctx, w, fl);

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

	const glyph = circleGlyph(w, i, x, y);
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
	const gain = eng.ENGINE_GAIN;
	const startR = rad + 8;
	const bx = x + dx * startR;
	const by = y + dy * startR;
	const reqLen = eng.reqSpeed * gain * BAR_SCALE;
	const effLen = pl.uSep * BAR_SCALE;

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
		drawBarTick(ctx, bx, by, dx, dy, pl.uMag * gain * BAR_SCALE, TICK_MAG);
	}
	if (pl.uEnergy < eng.reqSpeed - 0.5) {
		drawBarTick(ctx, bx, by, dx, dy, pl.uEnergy * gain * BAR_SCALE, TICK_ENG);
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
		const glyph = circleGlyph(w, targ, tx, ty);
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

	drawArenaGrid(ctx, w, fx);
	drawFogLayer(w, fx);
	drawFluxCrisp(ctx, w, fx);
	drawTrajectories(ctx, pred);
	for (let i = 0; i < w.MAX_CIRCLES; i++) {
		if (w.alive[i]) drawCircle(ctx, w, i, eng);
	}
	drawIntersections(ctx, w, eng, pred);
	drawTelegraph(ctx, w, eng);
}

if (typeof module !== 'undefined') module.exports = render;
