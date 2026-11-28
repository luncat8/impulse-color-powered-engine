// owns: L1 deterministic verification of predict.js wall-bounce raycast and swept impact times
// edit for: trajectory coordinate drift, wall-bounced impact accuracy, and encounter classification

const assert = require('node:assert/strict');
const world = require('../world.js');
const engine = require('../engine.js');
const predict = require('../predict.js');

const DT = 1 / 60;

// 1. Multi-wall bounce analytical path matches 540 discrete world.step(1/60) calls over 9.0s
world.reset(900, 650);
world.playerIdx = world.spawn(180, 140, -230, 195, 16, 16, 16, world.SYM_PLUS, 0);
engine.reset(world);
engine.burnRate = 0;
predict.compute(world, engine);
assert(predict.curPath.count >= 5, `expected multiple wall bounces, got ${predict.curPath.count}`);
const predEndX = predict.samplePathX(predict.curPath, predict.T_HORIZON);
const predEndY = predict.samplePathY(predict.curPath, predict.T_HORIZON);
for (let s = 0; s < 540; s++) world.step(DT);
const bouncePosErr = Math.hypot(world.x[0] - predEndX, world.y[0] - predEndY);
assert(bouncePosErr < 1.0, `9s multi-bounce position error too high: ${bouncePosErr}`);

// 2. Swept quadratic impact time against a wall-bouncing moving target matches world.step within <= 1 frame
world.reset(1200, 800);
world.playerIdx = world.spawn(250, 220, 140, -130, 20, 20, 20, world.SYM_PLUS, 0);
const targ = world.spawn(830, 190, -120, -110, 15, 15, 15, world.SYM_MINUS, 1);
engine.reset(world);
engine.burnRate = 0;
predict.compute(world, engine);
assert(predict.curHits.count === 1 && predict.curHits.target[0] === targ);
assert(predict.curHits.kind[0] === predict.HIT_ANNIHILATE);
const tPredCur = predict.curHits.time[0];

let firstOverlapSec = -1;
for (let s = 1; s <= 540; s++) {
	const rSumPre = world.rad[0] + world.rad[targ];
	world.step(DT);
	if (Math.hypot(world.x[targ] - world.x[0], world.y[targ] - world.y[0]) < rSumPre) {
		firstOverlapSec = s * DT;
		break;
	}
}
assert(firstOverlapSec > 0, 'stepped world did not reach predicted wall-bounce collision');
const curTimeErr = Math.abs(firstOverlapSec - tPredCur);
assert(curTimeErr <= DT + 1e-6, `curPath impact time error > 1 frame: ${curTimeErr}`);

// 3. Post-launch intercept timing + live HIT_ABSORB -> HIT_DANGER flip when mShip - mp < mTarget
world.reset(2400, 1600);
world.playerIdx = world.spawn(600, 800, 0, 40, 34, 34, 32, world.SYM_PLUS, 0);
const enemy = world.spawn(820, 800, 0, 40, 30, 30, 25, world.SYM_UP, 1);
const bigFriend = world.spawn(600, 1050, 0, 0, 70, 70, 70, world.SYM_PLUS, 2);
engine.reset(world);
engine.burnRate = 0;
engine.charge = engine.maxCharge;
engine.mixR = 0; engine.mixG = 0; engine.mixB = 1;
engine.aimDx = 1; engine.aimDy = 0;
engine.reqSpeed = 420;

engine.reqMass = 10;
engine.updatePlan(world);
predict.compute(world, engine);
assert(predict.curHits.count === 1 && predict.curHits.target[0] === bigFriend);
assert(predict.curHits.kind[0] === predict.HIT_ABSORB, 'larger same-symbol circle must classify as HIT_ABSORB');
assert(predict.launchHits.count >= 1 && predict.launchHits.target[0] === enemy);
assert(predict.launchHits.kind[0] === predict.HIT_ABSORB, 'mLaunch 90 >= 85 must classify as HIT_ABSORB');

engine.reqMass = 22;
engine.updatePlan(world);
predict.compute(world, engine);
assert(predict.launchHits.target[0] === enemy);
assert(predict.launchHits.kind[0] === predict.HIT_DANGER, 'mLaunch 78 < 85 must flip to HIT_DANGER');
const tPredLaunch = predict.launchHits.time[0];

engine.launch(world);
let launchOverlapSec = -1;
for (let s = 1; s <= 540; s++) {
	const rSumPre = world.rad[0] + world.rad[enemy];
	world.step(DT);
	if (Math.hypot(world.x[enemy] - world.x[0], world.y[enemy] - world.y[0]) < rSumPre) {
		launchOverlapSec = s * DT;
		break;
	}
}
assert(launchOverlapSec > 0, 'launched ship did not intercept predicted target');
const launchTimeErr = Math.abs(launchOverlapSec - tPredLaunch);
assert(launchTimeErr <= DT + 1e-6, `launchPath impact time error > 1 frame: ${launchTimeErr}`);

console.log(`plan=0.3.0 bounce_pos_err=${bouncePosErr.toExponential(2)} cur_hit_err_s=${curTimeErr.toExponential(2)} launch_hit_err_s=${launchTimeErr.toExponential(2)} segs=${predict.curPath.count} status=ok`);
