// owns: player R generator (genEff), G charge storage, B% propellant speed cap (uMax), launch plan, and impulse execution
// edit for: RGB thermodynamics, propellant mix clamping, energy/speed equations, recoil launch

const CHARGE_PER_G = 30000;
const FUEL_YIELD = 160000;
const U_MAX = 420;
const U_MAX_DEFAULT = U_MAX * 8;
const REQ_SPEED_DEFAULT = 180;
const MIN_SPEED = 20;
const MIN_PROP_MASS = 0.5;
const MIN_SHIP_MASS = 2.0;
const MAX_PROP_FRAC = 0.75;
const BURN_MAX = 12.0;
const LAUNCH_GAP = 1.5;

const plan = {
	valid: 0,
	rp: 0,
	gp: 0,
	bp: 0,
	mp: 0,
	bFrac: 0,
	uMag: 0,
	uEnergy: 0,
	uEff: 0,
	dE: 0,
	radShipNew: 0,
	radProp: 0,
	xShip: 0,
	yShip: 0,
	vxShip: 0,
	vyShip: 0,
	xProp: 0,
	yProp: 0,
	vxProp: 0,
	vyProp: 0
};

const engine = {
	CHARGE_PER_G,
	FUEL_YIELD,
	U_MAX,
	MIN_SPEED,
	MIN_PROP_MASS,
	MIN_SHIP_MASS,
	MAX_PROP_FRAC,
	BURN_MAX,
	charge: 0,
	maxCharge: 0,
	genEff: 0.5,
	uMax: U_MAX_DEFAULT,
	burnRate: 1.2,
	mixR: 1,
	mixG: 1,
	mixB: 1,
	reqMass: 8.0,
	reqSpeed: 180,
	aimDx: 1,
	aimDy: 0,
	plan,
	onExhaust() {},
	reset: resetEngine,
	clampReqMass,
	clampReqSpeed,
	step: stepEngine,
	updatePlan,
	launch: launchImpulse
};

function clampVal(v, lo, hi) {
	return v < lo ? lo : v > hi ? hi : v;
}

function resetEngine(w) {
	const p = w.playerIdx;
	const g = w.alive[p] ? w.g[p] : 0;
	engine.maxCharge = CHARGE_PER_G * g;
	engine.charge = engine.maxCharge * 0.75;
	engine.burnRate = 1.2;
	engine.mixR = 1;
	engine.mixG = 1;
	engine.mixB = 1;
	engine.reqMass = 8.0;
	engine.reqSpeed = REQ_SPEED_DEFAULT * (engine.uMax / U_MAX);
	engine.aimDx = 1;
	engine.aimDy = 0;
	updatePlan(w);
}

function clampReqMass(w, m) {
	const p = w.playerIdx;
	if (!w.alive[p]) {
		engine.reqMass = MIN_PROP_MASS;
		return MIN_PROP_MASS;
	}
	const M = w.mass[p];
	const hi = Math.max(MIN_PROP_MASS, Math.min(MAX_PROP_FRAC * M, M - MIN_SHIP_MASS));
	engine.reqMass = clampVal(m, MIN_PROP_MASS, hi);
	return engine.reqMass;
}

function clampReqSpeed(u) {
	engine.reqSpeed = clampVal(u, MIN_SPEED, engine.uMax);
	return engine.reqSpeed;
}

function syncCapacitor(w) {
	const p = w.playerIdx;
	if (!w.alive[p]) {
		engine.maxCharge = 0;
		engine.charge = 0;
		return;
	}
	engine.maxCharge = CHARGE_PER_G * w.g[p];
	if (engine.charge > engine.maxCharge) engine.charge = engine.maxCharge;
}

function stepGenerator(w, dt) {
	const p = w.playerIdx;
	if (!w.alive[p] || engine.burnRate <= 0) return;
	const M = w.mass[p];
	if (M <= MIN_SHIP_MASS) return;
	syncCapacitor(w);
	const room = engine.maxCharge - engine.charge;
	if (room <= 1e-6) return;

	const R = w.r[p];
	const G = w.g[p];
	const B = w.b[p];
	const yld = FUEL_YIELD * engine.genEff;
	const denom = yld * R + engine.maxCharge;
	if (denom <= 1e-9) return;
	// Exact fCap solves charge + yld*f*R <= CHARGE_PER_G*(1-f)*G so generator halts cleanly at 100%
	const fCap = room / denom;
	const dm = Math.min(engine.burnRate * dt, M - MIN_SHIP_MASS, fCap * M);
	if (dm <= 0) return;

	const f = dm / M;
	const er = R * f;
	const eg = G * f;
	const eb = B * f;
	w.r[p] = Math.max(0, R - er);
	w.g[p] = Math.max(0, G - eg);
	w.b[p] = Math.max(0, B - eb);
	w.syncCircle(p);
	engine.maxCharge = CHARGE_PER_G * w.g[p];
	engine.charge = Math.min(engine.maxCharge, engine.charge + yld * er);
	engine.onExhaust(w.x[p], w.y[p], er, eg, eb);
}

function placeTangentPair(w, x0, y0, dx, dy, mRem, mp, rShip, rProp) {
	const M = mRem + mp;
	const sep = rShip + rProp + LAUNCH_GAP;
	let xs = clampVal(x0 + (mp / M) * sep * dx, rShip, w.arenaW - rShip);
	let ys = clampVal(y0 + (mp / M) * sep * dy, rShip, w.arenaH - rShip);
	let xp = clampVal(x0 - (mRem / M) * sep * dx, rProp, w.arenaW - rProp);
	let yp = clampVal(y0 - (mRem / M) * sep * dy, rProp, w.arenaH - rProp);

	// Re-separate along unblocked axes if wall clamping squeezed circles closer than sep
	if (Math.hypot(xs - xp, ys - yp) < sep - 1e-4) {
		xs = clampVal(xp + dx * sep, rShip, w.arenaW - rShip);
		ys = clampVal(yp + dy * sep, rShip, w.arenaH - rShip);
	}
	if (Math.hypot(xs - xp, ys - yp) < sep - 1e-4) {
		xp = clampVal(xs - dx * sep, rProp, w.arenaW - rProp);
		yp = clampVal(ys - dy * sep, rProp, w.arenaH - rProp);
	}
	if (Math.hypot(xs - xp, ys - yp) < sep - 1e-4) {
		const dyGot = ys - yp;
		const remX = Math.sqrt(Math.max(0, sep * sep - dyGot * dyGot)) * (dx >= 0 ? 1 : -1);
		if (xp - rProp < w.arenaW - rShip - xs) xs = clampVal(xp + remX, rShip, w.arenaW - rShip);
		else xp = clampVal(xs - remX, rProp, w.arenaW - rProp);
	}
	plan.xShip = xs;
	plan.yShip = ys;
	plan.xProp = xp;
	plan.yProp = yp;
}

function updatePlan(w) {
	syncCapacitor(w);
	const p = w.playerIdx;
	if (!w.alive[p]) {
		plan.valid = 0;
		plan.mp = 0;
		plan.uEff = 0;
		return plan;
	}
	const M = w.mass[p];
	const maxThrow = Math.min(MAX_PROP_FRAC * M, M - MIN_SHIP_MASS);
	if (maxThrow < MIN_PROP_MASS) {
		plan.valid = 0;
		plan.mp = 0;
		plan.uEff = 0;
		return plan;
	}

	const R = w.r[p];
	const G = w.g[p];
	const B = w.b[p];
	const mTarget = clampVal(engine.reqMass, MIN_PROP_MASS, maxThrow);
	const wSum = engine.mixR + engine.mixG + engine.mixB;
	const wR = wSum > 1e-6 ? engine.mixR / wSum : R / M;
	const wG = wSum > 1e-6 ? engine.mixG / wSum : G / M;
	const wB = wSum > 1e-6 ? engine.mixB / wSum : B / M;

	const rp = Math.min(mTarget * wR, R);
	const gp = Math.min(mTarget * wG, G);
	const bp = Math.min(mTarget * wB, B);
	const mp = rp + gp + bp;
	const mRem = M - mp;
	if (mp < MIN_PROP_MASS || mRem < MIN_SHIP_MASS) {
		plan.valid = 0;
		plan.mp = mp;
		plan.uEff = 0;
		return plan;
	}

	const bFrac = bp / mp;
	const uMag = engine.uMax * bFrac;
	const mu = (mp * mRem) / M;
	const uEnergy = mu > 0 ? Math.sqrt((2 * engine.charge) / mu) : 0;
	const uEff = Math.min(engine.reqSpeed, uMag, uEnergy);
	const dE = 0.5 * mu * uEff * uEff;

	const dx = engine.aimDx;
	const dy = engine.aimDy;
	const radShipNew = w.RAD_SCALE * Math.sqrt(mRem);
	const radProp = w.RAD_SCALE * Math.sqrt(mp);

	plan.valid = 1;
	plan.rp = rp;
	plan.gp = gp;
	plan.bp = bp;
	plan.mp = mp;
	plan.bFrac = bFrac;
	plan.uMag = uMag;
	plan.uEnergy = uEnergy;
	plan.uEff = uEff;
	plan.dE = dE;
	plan.radShipNew = radShipNew;
	plan.radProp = radProp;
	placeTangentPair(w, w.x[p], w.y[p], dx, dy, mRem, mp, radShipNew, radProp);
	plan.vxShip = w.vx[p] + (mp / M) * uEff * dx;
	plan.vyShip = w.vy[p] + (mp / M) * uEff * dy;
	plan.vxProp = w.vx[p] - (mRem / M) * uEff * dx;
	plan.vyProp = w.vy[p] - (mRem / M) * uEff * dy;
	return plan;
}

function stepEngine(w, dt) {
	stepGenerator(w, dt);
	updatePlan(w);
}

function launchImpulse(w) {
	updatePlan(w);
	if (!plan.valid || plan.uEff <= 0) return -1;

	const p = w.playerIdx;
	const propIdx = w.spawn(
		plan.xProp, plan.yProp,
		plan.vxProp, plan.vyProp,
		plan.rp, plan.gp, plan.bp,
		w.SYM_NONE
	);
	if (propIdx < 0) return -1;

	w.r[p] = Math.max(0, w.r[p] - plan.rp);
	w.g[p] = Math.max(0, w.g[p] - plan.gp);
	w.b[p] = Math.max(0, w.b[p] - plan.bp);
	w.x[p] = plan.xShip;
	w.y[p] = plan.yShip;
	w.vx[p] = plan.vxShip;
	w.vy[p] = plan.vyShip;
	w.syncCircle(p);
	w.clampInsideArena(p);

	engine.charge = Math.max(0, engine.charge - plan.dE);
	syncCapacitor(w);
	updatePlan(w);
	return propIdx;
}

if (typeof module !== 'undefined') module.exports = engine;
