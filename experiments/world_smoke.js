// owns: L1 deterministic verification of world.js conservation and collision invariants
// edit for: world physics regression checks

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const world = require('../world.js');

const DT = 1 / 60;

function totals() {
	let r = 0, g = 0, b = 0, px = 0, py = 0, alive = 0;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		alive++;
		r += world.r[i];
		g += world.g[i];
		b += world.b[i];
		px += world.mass[i] * world.vx[i];
		py += world.mass[i] * world.vy[i];
	}
	return { r, g, b, px, py, alive };
}

// 1. Elastic wall bounce across all 4 boundaries preserves KE and RGB
world.reset(500, 400);
const wIdx = world.spawn(60, 60, -240, -190, 12, 8, 5, world.SYM_PLUS, 0);
const ke0 = world.vx[wIdx] ** 2 + world.vy[wIdx] ** 2;
for (let s = 0; s < 360; s++) world.step(DT);
const ke1 = world.vx[wIdx] ** 2 + world.vy[wIdx] ** 2;
const keErr = Math.abs(ke1 - ke0);
assert(keErr < 1e-12, `wall bounce KE drift: ${keErr}`);
assert(Math.abs(world.r[wIdx] - 12) < 1e-12 && Math.abs(world.g[wIdx] - 8) < 1e-12 && Math.abs(world.b[wIdx] - 5) < 1e-12);

// 2. Friendly, neutral, and hostile non-opposite overlaps conserve RGB and momentum
world.reset(2000, 2000);
world.spawn(900, 1000, 65, 10, 40, 20, 10, world.SYM_UP, 0);
world.spawn(960, 1005, -35, -15, 8, 12, 5, world.SYM_PLUS, 1);
world.spawn(1020, 995, -50, 8, 4, 4, 9, world.SYM_NONE, 2);
const t0 = totals();
for (let s = 0; s < 300; s++) world.step(DT);
const t1 = totals();
const rgbErr = Math.max(Math.abs(t1.r - t0.r), Math.abs(t1.g - t0.g), Math.abs(t1.b - t0.b));
const momErr = Math.hypot(t1.px - t0.px, t1.py - t0.py);
assert(t1.alive === 1, `expected single merged survivor, got ${t1.alive}`);
assert(rgbErr < 1e-9, `merge RGB drift: ${rgbErr}`);
assert(momErr < 1e-9, `merge momentum drift: ${momErr}`);

// 3. Player absorbs 3x larger same-symbol circle
world.reset(2000, 2000);
world.playerIdx = world.spawn(1000, 1000, 25, 0, 10, 10, 10, world.SYM_MINUS, 0);
const bigSame = world.spawn(1045, 1000, -25, 0, 30, 30, 30, world.SYM_MINUS, 1);
for (let s = 0; s < 360; s++) world.step(DT);
assert(world.alive[world.playerIdx] === 1 && world.alive[bigSame] === 0);
assert(Math.abs(world.mass[world.playerIdx] - 120) < 1e-9);

// 4. Opposite symbols (10,4,0) vs (2,9,5) annihilate equal (2,4,0) and bounce apart
world.reset(2000, 2000);
let annR = 0, annG = 0, annB = 0;
world.onAnnihilate = (_cx, _cy, _nx, _ny, _vx, _vy, tr, tg, tb) => {
	annR += tr;
	annG += tg;
	annB += tb;
};
const oppA = world.spawn(975, 1000, 40, 0, 10, 4, 0, world.SYM_PLUS, 0);
const oppB = world.spawn(1025, 1000, -40, 0, 2, 9, 5, world.SYM_MINUS, 1);
for (let s = 0; s < 240; s++) world.step(DT);
const remErr = Math.max(
	Math.abs(world.r[oppA] - 8), Math.abs(world.g[oppA] - 0), Math.abs(world.b[oppA] - 0),
	Math.abs(world.r[oppB] - 0), Math.abs(world.g[oppB] - 5), Math.abs(world.b[oppB] - 5),
	Math.abs(annR - 4), Math.abs(annG - 8), Math.abs(annB - 0)
);
const separating = (world.x[oppB] - world.x[oppA]) * (world.vx[oppB] - world.vx[oppA]) > 0;
assert(remErr < 1e-9, `opposite remnant error: ${remErr}`);
assert(separating, 'expected opposite survivors to separate after annihilation');

// 5. 40-body stress run preserves global RGB budget (circles + annihilated + dust)
world.reset(2400, 1600);
annR = 0; annG = 0; annB = 0;
let dustR = 0, dustG = 0, dustB = 0;
world.onDust = (_x, _y, dr, dg, db) => { dustR += dr; dustG += dg; dustB += db; };
for (let i = 0; i < 40; i++) {
	const x = 150 + ((i * 197) % 2100);
	const y = 150 + ((i * 311) % 1300);
	const vx = ((i * 73) % 160) - 80;
	const vy = ((i * 131) % 160) - 80;
	world.spawn(x, y, vx, vy, 3 + (i % 15), 2 + ((i * 3) % 14), 4 + ((i * 7) % 13), i % 5);
}
const initSum = totals();
for (let s = 0; s < 600; s++) world.step(DT);
const endSum = totals();
const budgetErr = Math.max(
	Math.abs((endSum.r + annR + dustR) - initSum.r),
	Math.abs((endSum.g + annG + dustG) - initSum.g),
	Math.abs((endSum.b + annB + dustB) - initSum.b)
);
assert(budgetErr < 1e-9, `global RGB budget drift: ${budgetErr}`);

// 6. Boot smoke: derive script order from index.html, bind window[id], run boot + frameTick
const rootDir = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
let arcCalls = 0;
const mockCtx = {
	fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
	setTransform() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
	moveTo() {}, lineTo() {}, stroke() {}, fill() {},
	arc() { arcCalls++; }
};
const mockCanvas = { width: 0, height: 0, getContext: () => mockCtx };
let rafCb = null;
const sandbox = {
	Math, Int8Array, Uint8Array, Int32Array, Float64Array, Array,
	devicePixelRatio: 2, innerWidth: 1280, innerHeight: 720,
	addEventListener() {},
	requestAnimationFrame(cb) { rafCb = cb; return 1; },
	document: { getElementById: id => (id === 'canv' ? mockCanvas : null) }
};
sandbox.window = sandbox;
for (const m of html.matchAll(/\bid="([^"]+)"/g)) sandbox[m[1]] = mockCanvas;
vm.createContext(sandbox);
for (const m of html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)) {
	const src = fs.readFileSync(path.join(rootDir, m[1]), 'utf8');
	vm.runInContext(src, sandbox, { filename: m[1] });
}
assert(typeof rafCb === 'function', 'boot did not schedule requestAnimationFrame');
rafCb(16);
rafCb(48);
assert(arcCalls > 10, `expected rendered circles, got arcCalls=${arcCalls}`);

console.log(`plan=0.1.0 wall_ke_err=${keErr.toExponential(2)} merge_rgb_err=${rgbErr.toExponential(2)} merge_mom_err=${momErr.toExponential(2)} opp_rem_err=${remErr.toExponential(2)} stress_rgb_err=${budgetErr.toExponential(2)} survivors=${endSum.alive} boot_arcs=${arcCalls} status=ok`);
