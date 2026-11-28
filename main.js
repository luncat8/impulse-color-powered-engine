// owns: $, boot order, fixed-step frame loop
// edit for: boot steps, step rate

const $ = id => document.getElementById(id);
const STEP = 1 / 60;
let acc = 0;
let lastT = 0;

function boot() {
	worldInit();
	viewBoot();
	inputBoot();
	uiBoot();
	requestAnimationFrame(tick);
}

function tick(t) {
	const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
	lastT = t;
	acc += dt;
	while (acc >= STEP) {
		engineStep(STEP);
		stepWorld(STEP);
		acc -= STEP;
	}
	view.dt = dt;
	drawFrame();
	requestAnimationFrame(tick);
}

if (typeof requestAnimationFrame !== 'undefined') boot();

if (typeof module !== 'undefined') module.exports = { $, boot, tick };
