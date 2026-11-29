// owns: L1/L2 deterministic verification of engine.js, controls.js, and telegraph boot
// edit for: RGB engine conservation, B% solenoid cap, G generator cap, and input gesture tests

const assert = require('node:assert/strict');
const world = require('../world.js');
const engine = require('../engine.js');
const controls = require('../controls.js');

const DT = 1 / 60;

function worldTotals() {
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

// 1. Launch conserves RGB and momentum; ship accelerates along +aim, neutral prop moves opposite
world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 145, -90, 40, 35, 25, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = engine.maxCharge;
engine.aimDx = 0.6;
engine.aimDy = -0.8;
engine.reqMass = 18;
engine.reqSpeed = 120;
engine.updatePlan(world);
const preM = world.mass[0];
const preMp = engine.plan.mp;
const preUEff = engine.plan.uEff;
const preUSep = engine.plan.uSep;
const preLaunch = worldTotals();
const vxBefore = world.vx[0];
const vyBefore = world.vy[0];
const propIdx = engine.launch(world);
assert(propIdx > 0 && world.sym[propIdx] === world.SYM_NONE);
const postLaunch = worldTotals();
const launchRgbErr = Math.max(
	Math.abs(postLaunch.r - preLaunch.r),
	Math.abs(postLaunch.g - preLaunch.g),
	Math.abs(postLaunch.b - preLaunch.b)
);
const launchMomErr = Math.hypot(postLaunch.px - preLaunch.px, postLaunch.py - preLaunch.py);
const shipForwardDv = (world.vx[0] - vxBefore) * 0.6 + (world.vy[0] - vyBefore) * (-0.8);
const propForwardDv = (world.vx[propIdx] - vxBefore) * 0.6 + (world.vy[propIdx] - vyBefore) * (-0.8);
assert(launchRgbErr < 1e-11, `launch RGB drift: ${launchRgbErr}`);
assert(launchMomErr < 1e-11, `launch momentum drift: ${launchMomErr}`);
assert(shipForwardDv > 0 && propForwardDv < 0, 'ship and propellant must separate in opposite directions');

// 1b. Engine impulse gain: uSep = uEff * ENGINE_GAIN, ship dv scales by the same factor
const gainRatio = preUSep / preUEff;
assert(Math.abs(gainRatio - engine.ENGINE_GAIN) < 1e-9, `uSep/uEff must be ENGINE_GAIN: ${gainRatio}`);
const plainDv = (preMp / preM) * preUEff;
const gainedDv = (preMp / preM) * preUSep;
assert(Math.abs(gainedDv / plainDv - engine.ENGINE_GAIN) < 1e-9, `gained/plain ship dv must be ${engine.ENGINE_GAIN}`);
assert(Math.abs(shipForwardDv - gainedDv) < 1e-9, `ship dv must equal (mp/M)*uSep: ${shipForwardDv} vs ${gainedDv}`);

// 2. Galilean invariance of reduced-mass shot energy cost dE
function measureShotEnergy(vx0, vy0) {
	world.reset(2400, 1600);
	world.playerIdx = world.spawn(1200, 800, vx0, vy0, 30, 30, 30, world.SYM_UP, 0);
	engine.reset(world);
	engine.charge = engine.maxCharge;
	engine.mixR = 0.2; engine.mixG = 0.3; engine.mixB = 0.5;
	engine.reqMass = 12;
	engine.reqSpeed = 180;
	engine.aimDx = 0.8; engine.aimDy = 0.6;
	engine.updatePlan(world);
	return engine.plan.dE;
}
const dERest = measureShotEnergy(0, 0);
const dEDrift = measureShotEnergy(300, -180);
const galileanErr = Math.abs(dERest - dEDrift);
assert(dERest > 0 && galileanErr < 1e-9, `Galilean dE mismatch: ${galileanErr}`);

// 3. B% solenoid speed ceiling: zero B blocks launch, low B caps speed, pure B unlocks U_MAX
world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 40, 40, 40, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = engine.maxCharge;
engine.reqMass = 10;
engine.reqSpeed = engine.U_MAX;

engine.mixR = 1; engine.mixG = 1; engine.mixB = 0;
engine.updatePlan(world);
assert(engine.plan.uMag === 0 && engine.plan.uEff === 0);
assert(engine.launch(world) === -1, 'zero-B propellant must not launch');

engine.mixR = 0.5; engine.mixG = 0.8; engine.mixB = 0.1;
engine.updatePlan(world);
assert(Math.abs(engine.plan.uMag - engine.U_MAX * (0.1 / 1.4)) < 1e-9);

engine.mixR = 0; engine.mixG = 0; engine.mixB = 1;
engine.updatePlan(world);
assert(Math.abs(engine.plan.uMag - engine.U_MAX) < 1e-9);

// 4. Generator saturation: conserves RGB into onExhaust and stops burning at maxCharge
world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 30, 30, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = 0;
engine.burnRate = 8.0;
let exR = 0, exG = 0, exB = 0, stepExhaust = 0, stepExErr = 0;
engine.onExhaust = (_x, _y, er, eg, eb) => { exR += er; exG += eg; exB += eb; stepExhaust = er + eg + eb; };
for (let s = 0; s < 400; s++) {
	const mBefore = world.mass[0];
	stepExhaust = 0;
	engine.step(world, DT);
	stepExErr = Math.max(stepExErr, Math.abs((mBefore - world.mass[0]) - stepExhaust));
}
const massAtFull = world.mass[0];
const capErr = Math.abs(engine.charge - engine.maxCharge);
for (let s = 0; s < 60; s++) engine.step(world, DT);
const idleBurnErr = Math.abs(world.mass[0] - massAtFull);
const genRgbErr = Math.max(
	Math.abs(world.r[0] + exR - 30),
	Math.abs(world.g[0] + exG - 30),
	Math.abs(world.b[0] + exB - 30)
);
assert(capErr < 1e-6, `generator failed to reach maxCharge: ${capErr}`);
assert(idleBurnErr === 0, `generator burned mass after full capacitor: ${idleBurnErr}`);
assert(genRgbErr < 1e-11, `generator RGB conservation error: ${genRgbErr}`);
assert(stepExErr < 1e-9, `onExhaust RGB sum must equal mass removed each step: ${stepExErr}`);

// 5. Wall/corner launch preserves non-overlapping separation
world.reset(2400, 1600);
const r0 = world.RAD_SCALE * Math.sqrt(90);
world.playerIdx = world.spawn(r0, r0, 0, 0, 30, 30, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = engine.maxCharge;
engine.aimDx = Math.SQRT1_2;
engine.aimDy = Math.SQRT1_2;
engine.reqMass = 20;
const cornerProp = engine.launch(world);
assert(cornerProp > 0);
const sepDist = Math.hypot(world.x[0] - world.x[cornerProp], world.y[0] - world.y[cornerProp]);
assert(sepDist >= world.rad[0] + world.rad[cornerProp] + 1.0, `wall launch overlapped: ${sepDist}`);

// 6. Controls gesture: hold LMB freezes mass, double-click launches frozen mass without resetting; keys work
world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 40, 40, 40, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = engine.maxCharge;
const mockRen = { screenToWorldX: x => x, screenToWorldY: y => y };
controls.worldRef = world;
controls.engineRef = engine;
controls.renderRef = mockRen;
controls.reset();

controls.onMouseDown({ button: 0, clientX: 1500, clientY: 800 });
for (let s = 0; s < 40; s++) controls.step(DT);
controls.onMouseUp({ button: 0 });
const frozenMass = engine.reqMass;
assert(frozenMass > 8.0, `expected hold to grow reqMass, got ${frozenMass}`);

for (let s = 0; s < 10; s++) controls.step(DT);
controls.onMouseDown({ button: 0, clientX: 1500, clientY: 800 });
for (let s = 0; s < 3; s++) controls.step(DT);
controls.onMouseUp({ button: 0 });
assert(Math.abs(engine.reqMass - frozenMass) < 1e-9, 'single click must not wipe frozen mass');

for (let s = 0; s < 6; s++) controls.step(DT);
controls.onMouseDown({ button: 0, clientX: 1500, clientY: 800 });
for (let s = 0; s < 3; s++) controls.step(DT);
controls.onMouseUp({ button: 0 });
assert(Math.abs(world.mass[0] - (120 - frozenMass)) < 1e-9, 'double-click must launch exact frozen mass');

const noopEvt = { ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: null, preventDefault() {} };
const mBeforeKey = engine.reqMass;
const uBeforeKey = engine.reqSpeed;
controls.onKeyDown({ ...noopEvt, code: 'Equal', key: '=' });
controls.onKeyUp({ code: 'Equal', key: '=' });
controls.onKeyDown({ ...noopEvt, code: 'BracketRight', key: ']' });
controls.onKeyUp({ code: 'BracketRight', key: ']' });
assert(engine.reqMass > mBeforeKey && engine.reqSpeed > uBeforeKey, 'keys = and ] must step mass and speed');
const massPreBackslash = world.mass[0];
controls.onKeyDown({ ...noopEvt, code: 'Backslash', key: '\\' });
assert(world.mass[0] < massPreBackslash, 'backslash key must launch impulse');

// 7. Generator yield: FUEL_YIELD 80000 burns 2x the mass of the 0.2.0 yield for the same charge
world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 30, 30, 30, world.SYM_PLUS, 0);
engine.reset(world);
engine.charge = 0;
engine.burnRate = 4.0;
const M0 = world.mass[0];
const R0 = world.r[0];
const G0 = world.g[0];
let yieldExhaust = 0;
engine.onExhaust = (_x, _y, er, eg, eb) => { yieldExhaust += er + eg + eb; };
for (let s = 0; s < 4000 && engine.charge < engine.maxCharge - 1e-6; s++) engine.step(world, DT);
const dmFill = M0 - world.mass[0];
const expectedFill = M0 * engine.CHARGE_PER_G * G0 / (engine.FUEL_YIELD * R0 + engine.CHARGE_PER_G * G0);
assert(engine.FUEL_YIELD === 80000, `FUEL_YIELD must be 80000 (2x less efficient than 0.2.0's 160000), got ${engine.FUEL_YIELD}`);
assert(Math.abs(dmFill - expectedFill) < 1e-6, `fill burn ${dmFill} != FUEL_YIELD-derived ${expectedFill}`);
assert(Math.abs(yieldExhaust - dmFill) < 1e-9, `exhaust RGB sum must equal mass removed: ${yieldExhaust} vs ${dmFill}`);

console.log(`plan=0.5.1 launch_rgb_err=${launchRgbErr.toExponential(2)} launch_mom_err=${launchMomErr.toExponential(2)} galilean_err=${galileanErr.toExponential(2)} gen_rgb_err=${genRgbErr.toExponential(2)} gain=${engine.ENGINE_GAIN} fill_burn=${dmFill.toFixed(3)} frozen_mass=${frozenMass.toFixed(2)} status=ok`);
