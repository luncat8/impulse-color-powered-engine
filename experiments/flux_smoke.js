// owns: L1 deterministic verification of flux.js ledger, nucleation, clearance, capture, and seek docking
// edit for: conservation ledger, pair spawn, ring rotation, seek-mode behavior tests

const assert = require('node:assert/strict');
const world = require('../world.js');
const flux = require('../flux.js');

const DT = 1 / 60;

function worldRGB() {
	let sum = 0;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		sum += world.r[i] + world.g[i] + world.b[i];
	}
	return sum;
}

function fluxHeld() {
	let held = 0;
	for (let i = 0; i < flux.MAX_QUARKS; i++) held += flux.qr[i] + flux.qg[i] + flux.qb[i];
	for (let k = 0; k < flux.np; k++) held += flux.pmr[k] + flux.pmg[k] + flux.pmb[k];
	return held;
}

function aliveCount() {
	let n = 0;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (world.alive[i]) n++;
	}
	return n;
}

function clearNebulae() {
	for (let k = 0; k < flux.MAX_NEBULAE; k++) flux.nal[k] = 0;
	for (let i = 0; i < flux.MAX_QUARKS; i++) {
		if (flux.qstate[i] === flux.Q_RING || flux.qstate[i] === flux.Q_DOCK) flux.qstate[i] = flux.Q_NONE;
	}
}

function findNebula() {
	for (let k = 0; k < flux.MAX_NEBULAE; k++) {
		if (flux.nal[k]) return k;
	}
	return -1;
}

function ringQuarkSum(k) {
	let sum = 0;
	for (let i = 0; i < flux.MAX_QUARKS; i++) {
		if (flux.qstate[i] === flux.Q_RING && flux.qneb[i] === k) sum += flux.qr[i] + flux.qg[i] + flux.qb[i];
	}
	return sum;
}

// 1. Conservation ledger: 40 s of injections plus live world collisions
world.reset(2400, 1600);
flux.reset(world, 0xC0FFEE);
world.onAnnihilate = flux.onAnnihilate;
world.onDust = flux.onDust;
world.playerIdx = world.spawn(1200, 800, 0, 0, 30, 30, 30, world.SYM_PLUS, 0);
world.spawn(400, 400, 60, 20, 20, 18, 12, world.SYM_MINUS);
world.spawn(2000, 1200, -50, 40, 15, 20, 25, world.SYM_DOWN);
world.spawn(700, 1300, 30, -70, 22, 22, 10, world.SYM_UP);
world.spawn(1700, 300, -20, -60, 10, 14, 18, world.SYM_NONE);
let injected = 0;
const baseline = worldRGB() + fluxHeld();
const t0 = Date.now();
for (let s = 0; s < 2400; s++) {
	world.step(DT);
	if (s % 13 === 0) {
		flux.onExhaust(world.x[0], world.y[0], 0.30, 0.22, 0.14);
		injected += 0.66;
	}
	if (s % 29 === 0) {
		const px = 200 + (s * 7) % 2000;
		const py = 150 + (s * 11) % 1300;
		flux.onAnnihilate(px, py, 0.6, 0.8, 5, -3, 0.9, 0.5, 0.4);
		injected += 1.8;
	}
	if (s % 47 === 0) {
		flux.onDust(600 + (s * 3) % 1200, 400 + (s * 5) % 800, 0.02, 0.01, 0.005);
		injected += 0.035;
	}
	flux.step(world, DT);
}
const ledgerErr = Math.abs(baseline + injected - worldRGB() - fluxHeld());
assert(ledgerErr < 1e-6, `conservation ledger broken: err=${ledgerErr}`);
const perfKSteps = 2400 / (Date.now() - t0);

// 2. Nucleation: steady injection in clear space condenses into opposite-symbol twin pairs
world.reset(1600, 1200);
flux.reset(world, 0xBEEF01);
world.onDust = flux.onDust;
world.playerIdx = world.spawn(200, 200, 0, 0, 20, 20, 20, world.SYM_PLUS, 0);
let twinSymA = -1;
let twinSymB = -1;
let twinErr = Infinity;
for (let s = 0; s < 1800 && twinSymA < 0; s++) {
	const before = aliveCount();
	world.step(DT);
	flux.step(world, DT);
	if (aliveCount() <= before) continue;
	for (let i = 0; i < world.MAX_CIRCLES && twinSymA < 0; i++) {
		if (!world.alive[i]) continue;
		for (let j = i + 1; j < world.MAX_CIRCLES; j++) {
			if (!world.alive[j] || world.OPPOSITE[world.sym[i]] !== world.sym[j]) continue;
			const dr = Math.abs(world.r[i] - world.r[j]);
			const dg = Math.abs(world.g[i] - world.g[j]);
			const db = Math.abs(world.b[i] - world.b[j]);
			if (Math.max(dr, dg, db) < 1e-9 && world.r[i] + world.g[i] + world.b[i] > 1) {
				twinSymA = world.sym[i];
				twinSymB = world.sym[j];
				twinErr = Math.max(dr, dg, db);
			}
		}
	}
}
assert(twinSymA > 0, 'no twin pair condensed from clear-space injection');
assert(twinErr < 1e-9, `twin halves not exact: err=${twinErr}`);

// 3. Clearance: steady annihilation bursts under a large circle condense only beyond the decrement core
world.reset(1600, 1200);
flux.reset(world, 0xD00DAA);
clearNebulae();
world.onDust = flux.onDust;
world.playerIdx = world.spawn(900, 700, 0, 0, 200, 200, 200, world.SYM_PLUS, 0);
const shadowStr = flux.SHADOW_BASE + flux.SHADOW_MASS_K * Math.min(600, flux.SHADOW_MASS_CAP);
const shadowSpan = world.rad[0] * flux.SHADOW_SPAN + flux.SHADOW_PAD;
const coreR = shadowSpan * (1 - Math.sqrt(flux.SHADOW_BASE / shadowStr)) + 10;
let checked = 0;
for (let s = 0; s < 1800; s++) {
	const npPre = flux.np;
	if (s % 6 === 0) flux.onAnnihilate(900, 700, Math.cos(s), Math.sin(s), 0, 0, 1.5, 1.2, 0.9);
	world.step(DT);
	flux.step(world, DT);
	for (let k = npPre; k < flux.np; k++) {
		const d = Math.hypot(flux.pdx[k] - 900, flux.pdy[k] - 700);
		assert(d >= coreR, `telegraph at ${d.toFixed(0)} inside decrement core ${coreR.toFixed(0)} at step ${s}`);
		checked++;
	}
}
assert(checked > 0, 'injection never produced a telegraph outside the core');

// 4. Mode A: quark crosses a ring band and is captured; impulse and sums hold
world.reset(1600, 1200);
flux.reset(world, 0x5EED01);
clearNebulae();
world.onDust = flux.onDust;
world.playerIdx = world.spawn(150, 150, 0, 0, 20, 20, 20, world.SYM_PLUS, 0);
for (let s = 0; s < 900 && findNebula() < 0; s++) {
	if (s % 30 === 0) flux.onAnnihilate(800, 600, 0, 1, 0, 0, 3.0, 1.8, 1.2);
	world.step(DT);
	flux.step(world, DT);
}
const boot = findNebula();
assert(boot >= 0, 'no minimal nebula condensed from a stray quark');
const bootCount = flux.ncount[boot];
let spinNeb = -1;
for (let s = 0; s < 600 && spinNeb < 0; s++) {
	if (s % 18 === 0) flux.onAnnihilate(flux.nx[boot] - 320, flux.ny[boot] - 40, 0, 1, 0, 0, 3.0, 1.8, 1.2);
	world.step(DT);
	flux.step(world, DT);
	if (flux.ncount[boot] > bootCount && Math.abs(flux.nL[boot]) > 1e-6) spinNeb = boot;
}
assert(spinNeb >= 0, 'crossing quark never captured into the ring');
const k = spinNeb;
assert(Math.abs(flux.nL[k]) > 1000, `capture impulse missing from L: ${flux.nL[k]}`);
for (let i = 0; i < flux.MAX_QUARKS; i++) {
	if (flux.qstate[i] === flux.Q_FREE) {
		flux.qr[i] = 0;
		flux.qg[i] = 0;
		flux.qb[i] = 0;
		flux.qstate[i] = flux.Q_NONE;
	}
}
for (let s = 0; s < 120; s++) {
	world.step(DT);
	flux.step(world, DT);
}
const spinCap = flux.SPIN_RIM_SPEED / Math.max(flux.ringR(k), 20);
assert(Math.abs(flux.nspin[k]) > spinCap * 0.5, `ring barely rotates after impulse: ${flux.nspin[k]}`);
assert(Math.abs(flux.nspin[k]) <= spinCap + 0.05, `spin exceeds rim-speed cap: ${flux.nspin[k]} vs ${spinCap}`);
const wantR = 3 * flux.QUARK_SIZE * Math.sqrt(flux.ncount[k]);
assert(Math.abs(flux.ringR(k) - wantR) < 1e-9, `ring radius formula off: ${flux.ringR(k)} vs ${wantR}`);
assert(Math.abs(flux.nmass[k] - ringQuarkSum(k)) < 1e-9, 'nebula mass drifts from ring-quark sum');
const drift = Math.sqrt(flux.nvx[k] * flux.nvx[k] + flux.nvy[k] * flux.nvy[k]);
assert(drift <= 14 + 1e-9, `nebula drift too fast: ${drift}`);

// 5. Seek mode: a matching quark steers in and docks past the rim
flux.seekMode = true;
for (let i = 0; i < flux.MAX_QUARKS; i++) {
	if (flux.qstate[i] === flux.Q_FREE) flux.qstate[i] = flux.Q_NONE;
}
const dockBefore = flux.ncount[k];
let docked = -1;
let maxRing = dockBefore;
for (let s = 0; s < 600; s++) {
	if (s % 90 === 0) flux.onAnnihilate(flux.nx[k] - 500, flux.ny[k] - 30, 0, 1, 0, 0, 3.0, 1.8, 1.2);
	world.step(DT);
	flux.step(world, DT);
	if (flux.ncount[k] > maxRing) maxRing = flux.ncount[k];
	if (docked < 0) {
		for (let i = 0; i < flux.MAX_QUARKS; i++) {
			if (flux.qstate[i] === flux.Q_RING && flux.qneb[i] === k) {
				docked = i;
				break;
			}
		}
	}
}
assert(maxRing > dockBefore, 'seek-mode docking never grew the ring');
// The original slot can evaporate or be reused during the ten-second run.
docked = -1;
for (let i = 0; i < flux.MAX_QUARKS; i++) {
	if (flux.qstate[i] === flux.Q_RING && flux.qneb[i] === k) { docked = i; break; }
}
assert(docked >= 0, 'no ring quark found after seek-mode run');
assert(flux.qband[docked] >= 0 && flux.qband[docked] <= 1, 'docked band slot out of range');
const ddx = flux.qx[docked] - flux.nx[k];
const ddy = flux.qy[docked] - flux.ny[k];
assert(Math.sqrt(ddx * ddx + ddy * ddy) <= flux.ringR(k) + 1e-6, 'docked quark sits beyond the rim');
flux.seekMode = false;

// 6. Exhaust contract: payload 1.2 spawns one cool quark carrying exactly the payload
flux.onExhaust(flux.nx[k] + 600, flux.ny[k], 0.5, 0.4, 0.3);
let cool = -1;
for (let i = 0; i < flux.MAX_QUARKS; i++) {
	if (flux.qstate[i] === flux.Q_FREE && Math.abs(flux.qr[i] - 0.5) < 1e-12 && Math.abs(flux.qg[i] - 0.4) < 1e-12) cool = i;
}
assert(cool >= 0, 'exhaust quark missing or wrong split');
const coolSpd = Math.sqrt(flux.qvx[cool] * flux.qvx[cool] + flux.qvy[cool] * flux.qvy[cool]);
assert(coolSpd <= 30 + 1e-9, `exhaust vapor too hot: ${coolSpd}`);

console.log(`flux_smoke=ok ledger_err=${ledgerErr.toExponential(2)} ksteps_s=${perfKSteps.toFixed(0)} spin_L=${flux.nL[k].toFixed(1)} dock_band=${flux.qband[docked].toFixed(2)}`);
