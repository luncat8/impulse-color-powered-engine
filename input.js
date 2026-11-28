// owns: pointer state, press/double-press detection, wheel, cursor tracking
// edit for: bindings, double-press window, wheel factor

const ptr = { x: 800, y: 450, down: false, upT: -9, lx: 0, ly: 0 };

function inputBoot() {
	const cv = $('canv');
	cv.addEventListener('mousedown', onDown);
	cv.addEventListener('mousemove', onMove);
	cv.addEventListener('mouseup', onUp);
	cv.addEventListener('wheel', onWheel, { passive: false });
}

function onDown(e) {
	ptr.x = e.clientX; ptr.y = e.clientY;
	const dbl = w.t - ptr.upT < DBL_WIN &&
		Math.hypot(ptr.x - ptr.lx, ptr.y - ptr.ly) < 60;
	ptr.down = true;
	ptr.lx = ptr.x; ptr.ly = ptr.y;
	if (dbl) engineLaunch();
	else engineAimStart();
}

function onMove(e) {
	ptr.x = e.clientX; ptr.y = e.clientY;
}

function onUp() {
	ptr.down = false;
	ptr.upT = w.t;
}

function onWheel(e) {
	e.preventDefault();
	eng.wheelV = Math.max(V_MIN, Math.min(V_MAX,
		eng.wheelV * Math.pow(1.15, -Math.sign(e.deltaY))));
}

if (typeof module !== 'undefined') module.exports = { ptr, inputBoot, onDown, onMove, onUp, onWheel };
