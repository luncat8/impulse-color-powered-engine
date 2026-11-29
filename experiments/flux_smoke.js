// owns: L1 deterministic verification of flux.js — quark conservation, ring capture, both
//       condensation paths, clearance blocking, and Catalyst-bias noise determinism
// edit for: flux.js SoA conservation and nucleation regression checks

const assert = require('node:assert/strict');
const world = require('../world.js');
const flux = require('../flux.js');

const DT = 1 / 60;
const Q_FREE = 0, Q_CAPTURE = 1, Q_RESIDE = 2;

function resetArena() {
	world.reset(2400, 1600);
	flux.reset(world);
}

function sumQuarks() {
	let r = 0, g = 0, b = 0, px = 0, py = 0, alive = 0;
	for (let k = 0; k < flux.qalive.length; k++) {
		if (!flux.qalive[k]) continue;
		alive++;
		const m = flux.qr[k] + flux.qg[k] + flux.qb[k];
		r += flux.qr[k]; g += flux.qg[k]; b += flux.qb[k];
		px += m * flux.qvx[k]; py += m * flux.qvy[k];
	}
	return { r, g, b, px, py, alive };
}

function sumCircles() {
	let r = 0, g = 0, b = 0, alive = 0;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		alive++;
		r += world.r[i]; g += world.g[i]; b += world.b[i];
	}
	return { r, g, b, alive };
}

function sumPending() {
	let r = 0, g = 0, b = 0, alive = 0;
	for (let p = 0; p < flux.pendAlive.length; p++) {
		if (!flux.pendAlive[p]) continue;
		alive++;
		r += flux.pendR[p]; g += flux.pendG[p]; b += flux.pendB[p];
	}
	return { r, g, b, alive };
}

function closedLoop() {
	const q = sumQuarks(), c = sumCircles(), p = sumPending();
	return { r: q.r + c.r + p.r, g: q.g + c.g + p.g, b: q.b + c.b + p.b };
}

// 1. onAnnihilate conserves destroyed RGB and momentum exactly into hot quarks
resetArena();
const tr = 6, tg = 4, tb = 2;
flux.onAnnihilate(1200, 800, 1, 0, 30, -12, tr, tg, tb);
const q1 = sumQuarks();
const rgbErr = Math.max(Math.abs(q1.r - tr), Math.abs(q1.g - tg), Math.abs(q1.b - tb));
const totM = tr + tg + tb;
const momErr = Math.hypot(q1.px - totM * 30, q1.py - totM * -12);
assert(q1.alive >= 2, 'annihilation must emit quarks');
assert(rgbErr < 1e-9, `annihilation RGB drift: ${rgbErr}`);
assert(momErr < 1e-9, `annihilation momentum drift: ${momErr}`);

// 2. Ring capture adds quark mass exactly and spins the ring in the tangential direction
resetArena();
const ringRad0 = flux.RING_R0 + flux.RING_K * Math.sqrt(10);
flux.ringAlive[0] = 1;
flux.ringX[0] = 1200; flux.ringY[0] = 800;
flux.ringVX[0] = 0; flux.ringVY[0] = 0;
flux.ringMR[0] = 10; flux.ringMG[0] = 0; flux.ringMB[0] = 0;
flux.ringL[0] = 0; flux.ringRad[0] = ringRad0; flux.ringOmega[0] = 0; flux.ringDom[0] = 0;
// free quark on the +x rim moving +y (counterclockwise -> positive omega)
flux.qalive[0] = 1;
flux.qx[0] = 1200 + ringRad0; flux.qy[0] = 800;
flux.qvx[0] = 0; flux.qvy[0] = 50;
flux.qr[0] = 5; flux.qg[0] = 0; flux.qb[0] = 0;
flux.qstate[0] = Q_FREE; flux.qring[0] = -1; flux.qage[0] = 0;
flux.step(world, DT);
assert(Math.abs(flux.ringMR[0] - 15) < 1e-6, `capture mass not added: ringMR=${flux.ringMR[0]}`);
assert(flux.ringOmega[0] > 0, `ring must spin in tangential (+) direction, got ${flux.ringOmega[0]}`);
assert(flux.qstate[0] === Q_CAPTURE, 'captured quark must enter CAPTURE dwell');

// 3. Field condensation nucleates an opposite-symbol pair conserving the gathered RGB
resetArena();
flux.fieldOn = true;
const ccx = 1220, ccy = 820; // cell (30,20) center
const NQ = 12;
for (let k = 0; k < NQ; k++) {
	flux.qalive[k] = 1;
	flux.qx[k] = ccx; flux.qy[k] = ccy;
	flux.qvx[k] = 0; flux.qvy[k] = 0;
	flux.qr[k] = 1; flux.qg[k] = 0; flux.qb[k] = 0;
	flux.qstate[k] = Q_FREE; flux.qring[k] = -1; flux.qage[k] = 0;
}
const beforeLoop = closedLoop();
let sawPending = false;
for (let f = 0; f < 40; f++) {
	flux.step(world, DT);
	if (flux.pendAlive[0] || flux.pendAlive[1] || flux.pendAlive[2] || flux.pendAlive[3]) sawPending = true;
}
const afterLoop = closedLoop();
const loopErr = Math.max(
	Math.abs(afterLoop.r - beforeLoop.r),
	Math.abs(afterLoop.g - beforeLoop.g),
	Math.abs(afterLoop.b - beforeLoop.b)
);
assert(sawPending, 'field condensation must create a spawn telegraph');
const cAlive = sumCircles();
assert(cAlive.alive === 2, `nucleated pair must spawn as two circles, got ${cAlive.alive}`);
let ai = [];
for (let i = 0; i < world.MAX_CIRCLES; i++) if (world.alive[i]) ai.push(i);
const symA = world.sym[ai[0]], symB = world.sym[ai[1]];
assert(world.OPPOSITE[symA] === symB, `nucleated pair must be opposite symbols: ${symA},${symB}`);
assert(loopErr < 1e-6, `closed-loop RGB leaked during field nucleation: ${loopErr}`);

// 4. Temporal clearance of 1 blocks spawning at that cell
resetArena();
flux.fieldOn = true;
for (let k = 0; k < NQ; k++) {
	flux.qalive[k] = 1;
	flux.qx[k] = ccx; flux.qy[k] = ccy;
	flux.qvx[k] = 0; flux.qvy[k] = 0;
	flux.qr[k] = 1; flux.qg[k] = 0; flux.qb[k] = 0;
	flux.qstate[k] = Q_FREE; flux.qring[k] = -1; flux.qage[k] = 0;
}
const GW = flux.gridW;
const ci = (ccx / 40) | 0, cj = (ccy / 40) | 0;
for (let dj = -1; dj <= 1; dj++)
	for (let di = -1; di <= 1; di++)
		flux.clearM[(cj + dj) * GW + (ci + di)] = 1;
flux.step(world, DT);
assert(!flux.pendAlive[0] && !flux.pendAlive[1] && !flux.pendAlive[2] && !flux.pendAlive[3],
	'clearance=1 cell must not nucleate');
assert(sumQuarks().alive === NQ, 'blocked quarks must remain free');

// 5. Same arena seed yields identical Catalyst-bias noise grid
resetArena();
const noiseA = Float64Array.from(flux.noise.subarray(0, flux.gridW * flux.gridH));
resetArena();
const noiseB = Float64Array.from(flux.noise.subarray(0, flux.gridW * flux.gridH));
let noiseSame = noiseA.length === noiseB.length;
for (let i = 0; i < noiseA.length && noiseSame; i++) {
	if (noiseA[i] !== noiseB[i]) noiseSame = false;
}
assert(noiseSame, 'noise grid must be deterministic for a given arena seed');

// 6. Field-OFF path nucleates at ring-overlap lenses
resetArena();
flux.fieldOn = false;
flux.ringAlive[0] = 1; flux.ringX[0] = 1200; flux.ringY[0] = 800;
flux.ringMR[0] = 10; flux.ringMG[0] = 0; flux.ringMB[0] = 0; flux.ringVX[0] = 0; flux.ringVY[0] = 0; flux.ringL[0] = 0;
flux.ringAlive[1] = 1; flux.ringX[1] = 1300; flux.ringY[1] = 800;
flux.ringMR[1] = 10; flux.ringMG[1] = 0; flux.ringMB[1] = 0; flux.ringVX[1] = 0; flux.ringVY[1] = 0; flux.ringL[1] = 0;
for (let k = 0; k < 15; k++) {
	flux.qalive[k] = 1;
	flux.qx[k] = 1250; flux.qy[k] = 800;
	flux.qvx[k] = 0; flux.qvy[k] = 0;
	flux.qr[k] = 1; flux.qg[k] = 0; flux.qb[k] = 0;
	flux.qstate[k] = Q_FREE; flux.qring[k] = -1; flux.qage[k] = 0;
}
const beforeLens = closedLoop();
let lensSpawn = false;
for (let f = 0; f < 30; f++) {
	flux.step(world, DT);
	if (flux.pendAlive[0] || flux.pendAlive[1] || flux.pendAlive[2] || flux.pendAlive[3]) lensSpawn = true;
}
const afterLens = closedLoop();
const lensErr = Math.max(
	Math.abs(afterLens.r - beforeLens.r),
	Math.abs(afterLens.g - beforeLens.g),
	Math.abs(afterLens.b - beforeLens.b)
);
assert(lensSpawn, 'ring-overlap lens must nucleate a pair');
assert(lensErr < 1e-6, `closed-loop RGB leaked during lens nucleation: ${lensErr}`);

// Ring founders remain represented by a resident quark, including their RGB mass.
resetArena();
flux.fieldOn = false;
flux.qalive[0] = 1; flux.qstate[0] = Q_FREE; flux.qring[0] = -1;
flux.qx[0] = 1200; flux.qy[0] = 800; flux.qvx[0] = 0; flux.qvy[0] = 0;
flux.qr[0] = 3; flux.qg[0] = 2; flux.qb[0] = 1; flux.qage[0] = flux.SEED_AGE_S;
flux.step(world, DT);
assert.equal(flux.qstate[0], Q_RESIDE);
assert.equal(flux.ringMR[0], flux.qr[0]);
assert.deepEqual(closedLoop(), { r: 3, g: 2, b: 1 });

// Saturated quark pools coalesce emission rather than dropping matter or momentum.
resetArena();
for (let i = 0; i < flux.qalive.length; i++) {
	flux.qalive[i] = 1; flux.qstate[i] = Q_FREE; flux.qring[i] = -1;
	flux.qr[i] = 1; flux.qg[i] = 0; flux.qb[i] = 0;
	flux.qvx[i] = 0; flux.qvy[i] = 0;
}
flux.onAnnihilate(1200, 800, 1, 0, 3, -2, 6, 4, 2);
const saturated = sumQuarks();
assert.equal(saturated.r, flux.qalive.length + 6);
assert.equal(saturated.g, 4);
assert.equal(saturated.b, 2);
assert(Math.hypot(saturated.px - 36, saturated.py + 24) < 1e-9);

// When the circle pool is full, the telegraph holds its mass until two slots open.
resetArena();
for (let i = 0; i < world.MAX_CIRCLES; i++) world.spawn(1200, 800, 0, 0, 1, 0, 0, world.SYM_PLUS);
flux.pendAlive[0] = 1; flux.pendT[0] = 0;
flux.pendR[0] = 8; flux.pendG[0] = 2; flux.pendB[0] = 0;
flux.pendX[0] = 1200; flux.pendY[0] = 800; flux.pendVX[0] = 0; flux.pendVY[0] = 0;
flux.step(world, DT);
assert.equal(flux.pendAlive[0], 1);
world.alive[0] = 0; world.alive[1] = 0;
flux.step(world, DT);
assert.equal(flux.pendAlive[0], 0);
assert.equal(world.r[0] + world.r[1], 8);

// Reset seed controls the bias field, not just arena dimensions.
flux.reset(world, 123);
const seeded = Array.from(flux.noise.subarray(0, flux.gridW * flux.gridH));
flux.reset(world, 124);
assert(seeded.some((value, i) => value !== flux.noise[i]));

console.log(`plan=0.4.0 annih_rgb_err=${rgbErr.toExponential(2)} annih_mom_err=${momErr.toExponential(2)} field_circles=${cAlive.alive} lens_spawn=${lensSpawn} loop_err=${loopErr.toExponential(2)} noise_det=${noiseSame} status=ok`);
