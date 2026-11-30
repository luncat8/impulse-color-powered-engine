// owns: boot, DOM lookup $, seed scenario, and fixed-step animation loop
// edit for: load wiring, initial arena population, frame loop timing

const $ = id => document.getElementById(id);

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 4;

let rngState = 0x51f15e;
let lastMs = 0;
let accumSec = 0;

function nextRand() {
	rngState = (rngState + 0x6d2b79f5) | 0;
	let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function seedArena(seed = 0x51f15e) {
	rngState = seed | 0;
	world.reset(2400, 1600);
	render.camReady = false;

	const cx = world.arenaW * 0.5;
	const cy = world.arenaH * 0.5;
	world.playerIdx = world.spawn(cx, cy, 18, -12, 34, 34, 34, world.SYM_PLUS, 0);

	const count = 34;
	for (let n = 0; n < count; n++) {
		const x = 140 + nextRand() * (world.arenaW - 280);
		const y = 140 + nextRand() * (world.arenaH - 280);
		if (Math.hypot(x - cx, y - cy) < 230) continue;

		const ang = nextRand() * Math.PI * 2;
		const spd = 22 + nextRand() * 72;
		const scale = 6 + nextRand() * nextRand() * 78;
		const r = (0.05 + nextRand()) * scale * 0.55;
		const g = (0.05 + nextRand()) * scale * 0.55;
		const b = (0.05 + nextRand()) * scale * 0.55;
		const roll = nextRand();
		const sym = roll < 0.14 ? world.SYM_NONE : 1 + ((roll - 0.14) / 0.86 * 4) | 0;
		world.spawn(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, r, g, b, sym);
	}
	engine.reset(world);
	controls.reset();
	flux.reset(world, (seed ^ 0x9e3779b9) | 0);
	predict.compute(world, engine);
	hud.sync(world, engine);
}

function restartArena() {
	seedArena((rngState + 0x9e3779b9) | 0);
}

function frameTick(nowMs) {
	if (lastMs === 0) lastMs = nowMs;
	let elapsed = (nowMs - lastMs) * 0.001;
	lastMs = nowMs;
	if (elapsed > FIXED_DT * MAX_SUBSTEPS) elapsed = FIXED_DT * MAX_SUBSTEPS;
	// Input gestures run on wall time so hold/double-click feel the same at any game speed or paused
	controls.step(elapsed);
	accumSec += elapsed * hud.gameSpeed;

	while (accumSec >= FIXED_DT) {
		engine.step(world, FIXED_DT);
		world.step(FIXED_DT);
		flux.step(world, FIXED_DT);
		accumSec -= FIXED_DT;
	}
	controls.syncAim();
	engine.updatePlan(world);
	predict.compute(world, engine);
	render.draw(world, engine, predict, flux);
	hud.sync(world, engine);
	requestAnimationFrame(frameTick);
}

function boot() {
	const canvas = $('canv');
	render.init(canvas);
	controls.init(canvas, world, engine, render);
	controls.onRestart = restartArena;
	world.onAnnihilate = flux.onAnnihilate;
	world.onDust = flux.onDust;
	world.isDepleted = (x, y, skip1, skip2) => flux.depletedAt(world, x, y, skip1, skip2);
	engine.onExhaust = flux.onExhaust;
	seedArena();
	help.init($, world);
	hud.init($, world, engine, flux, restartArena, help);
	requestAnimationFrame(frameTick);
}

const main = { $, seedArena, boot };

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
	boot();
}

if (typeof module !== 'undefined') module.exports = main;
