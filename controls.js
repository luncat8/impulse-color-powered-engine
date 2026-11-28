// owns: cursor world aim, LMB hold/freeze/double-click state machine, wheel speed, wheel/pinch zoom, and -=[]\ keys
// edit for: mouse gesture thresholds, zoom factors, wheel/key step rates, input bindings

const HOLD_DELAY_MS = 180;
const DBLCLICK_MS = 320;
const KEY_REPEAT_DELAY_MS = 160;
const MASS_GROW_RATE = 14.0;
const MASS_KEY_STEP = 1.2;
const SPEED_WHEEL_STEP = 16;
const SPEED_KEY_STEP = 16;
const SPEED_KEY_RATE = 150;
const SPEED_REF_U = 420;
const ZOOM_STEP = 1.15;

const controls = {
	clockMs: 0,
	hasPointer: false,
	screenX: 0,
	screenY: 0,
	lmbDown: false,
	downAtMs: 0,
	charging: false,
	lastClickMs: -1000,
	keyMassDir: 0,
	keyMassDownMs: 0,
	keySpeedDir: 0,
	keySpeedDownMs: 0,
	worldRef: null,
	engineRef: null,
	renderRef: null,
	onRestart: null,
	init: initControls,
	reset: resetControls,
	syncAim: syncAimDirection,
	onMouseMove,
	onMouseDown,
	onMouseUp,
	onContextMenu,
	onWheel,
	onGestureStart,
	onGestureChange,
	onGestureEnd,
	onKeyDown,
	onKeyUp,
	step: stepControls
};

function resetControls() {
	controls.lmbDown = false;
	controls.charging = false;
	controls.lastClickMs = -1000;
	controls.keyMassDir = 0;
	controls.keySpeedDir = 0;
}

function initControls(canvas, w, eng, ren) {
	controls.worldRef = w;
	controls.engineRef = eng;
	controls.renderRef = ren;
	canvas.addEventListener('mousemove', onMouseMove);
	canvas.addEventListener('mousedown', onMouseDown);
	window.addEventListener('mouseup', onMouseUp);
	canvas.addEventListener('contextmenu', onContextMenu);
	canvas.addEventListener('wheel', onWheel, { passive: false });
	window.addEventListener('gesturestart', onGestureStart);
	window.addEventListener('gesturechange', onGestureChange);
	window.addEventListener('gestureend', onGestureEnd);
	window.addEventListener('keydown', onKeyDown);
	window.addEventListener('keyup', onKeyUp);
	window.addEventListener('blur', resetControls);
}

function onMouseMove(e) {
	controls.hasPointer = true;
	controls.screenX = e.clientX;
	controls.screenY = e.clientY;
}

function onMouseDown(e) {
	if (e.button === 2) {
		cancelAimMass();
		return;
	}
	if (e.button !== 0) return;
	controls.hasPointer = true;
	controls.screenX = e.clientX;
	controls.screenY = e.clientY;
	// Defer resetting reqMass until HOLD_DELAY_MS so a double-click's first press preserves frozen mass
	controls.lmbDown = true;
	controls.downAtMs = controls.clockMs;
	controls.charging = false;
}

function onMouseUp(e) {
	if (e.button !== 0 || !controls.lmbDown) return;
	controls.lmbDown = false;
	if (controls.charging) {
		controls.charging = false;
		controls.lastClickMs = -1000;
		return;
	}
	if (controls.clockMs - controls.lastClickMs <= DBLCLICK_MS) {
		controls.lastClickMs = -1000;
		syncAimDirection();
		controls.engineRef.launch(controls.worldRef);
		return;
	}
	controls.lastClickMs = controls.clockMs;
}

function onContextMenu(e) {
	e.preventDefault();
	cancelAimMass();
}

function cancelAimMass() {
	controls.lmbDown = false;
	controls.charging = false;
	controls.lastClickMs = -1000;
	if (controls.engineRef && controls.worldRef) {
		controls.engineRef.clampReqMass(controls.worldRef, controls.engineRef.MIN_PROP_MASS);
	}
}

function speedScale(eng) {
	return eng.uMax / SPEED_REF_U;
}

function onWheel(e) {
	e.preventDefault();
	// Trackpad horizontal scroll carries the gesture when shift converts deltaY to deltaX
	const dy = e.deltaY !== 0 ? e.deltaY : e.deltaX;
	if (dy === 0) return;
	if (e.shiftKey || e.ctrlKey) {
		const ren = controls.renderRef;
		if (ren) ren.zoomAt(dy < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, controls.screenX, controls.screenY);
		return;
	}
	if (!controls.engineRef) return;
	const dir = dy < 0 ? 1 : -1;
	controls.engineRef.clampReqSpeed(controls.engineRef.reqSpeed + dir * SPEED_WHEEL_STEP * speedScale(controls.engineRef));
}

let gestureScale = 1;

function onGestureStart(e) {
	e.preventDefault();
	gestureScale = 1;
}

function onGestureChange(e) {
	e.preventDefault();
	const ren = controls.renderRef;
	if (!ren) return;
	const factor = e.scale / gestureScale;
	gestureScale = e.scale;
	ren.zoomAt(factor, controls.screenX, controls.screenY);
}

function onGestureEnd() {
	gestureScale = 1;
}

function massStepForShip(w) {
	const p = w.playerIdx;
	return w.alive[p] ? Math.max(MASS_KEY_STEP, w.mass[p] * 0.025) : MASS_KEY_STEP;
}

function massRateForShip(w) {
	const p = w.playerIdx;
	return w.alive[p] ? Math.max(MASS_GROW_RATE, w.mass[p] * 0.28) : MASS_GROW_RATE;
}

function isEditableTarget(el) {
	if (!el || !el.tagName) return false;
	const tag = el.tagName;
	if (tag === 'INPUT') return el.type !== 'range' && el.type !== 'button';
	return tag === 'TEXTAREA' || tag === 'SELECT';
}

function onKeyDown(e) {
	if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
	const eng = controls.engineRef;
	const w = controls.worldRef;
	if (!eng || !w) return;

	const code = e.code;
	const key = e.key;
	if (code === 'Minus' || key === '-') {
		e.preventDefault();
		if (!e.repeat) {
			eng.clampReqMass(w, eng.reqMass - massStepForShip(w));
			controls.keyMassDir = -1;
			controls.keyMassDownMs = controls.clockMs;
		}
		return;
	}
	if (code === 'Equal' || key === '=' || key === '+') {
		e.preventDefault();
		if (!e.repeat) {
			eng.clampReqMass(w, eng.reqMass + massStepForShip(w));
			controls.keyMassDir = 1;
			controls.keyMassDownMs = controls.clockMs;
		}
		return;
	}
	if (code === 'BracketLeft' || key === '[') {
		e.preventDefault();
		if (!e.repeat) {
			eng.clampReqSpeed(eng.reqSpeed - SPEED_KEY_STEP * speedScale(eng));
			controls.keySpeedDir = -1;
			controls.keySpeedDownMs = controls.clockMs;
		}
		return;
	}
	if (code === 'BracketRight' || key === ']') {
		e.preventDefault();
		if (!e.repeat) {
			eng.clampReqSpeed(eng.reqSpeed + SPEED_KEY_STEP * speedScale(eng));
			controls.keySpeedDir = 1;
			controls.keySpeedDownMs = controls.clockMs;
		}
		return;
	}
	if (code === 'Backslash' || key === '\\') {
		e.preventDefault();
		if (!e.repeat) {
			syncAimDirection();
			eng.launch(w);
		}
		return;
	}
	if (code === 'Escape' || key === 'Escape') {
		cancelAimMass();
		return;
	}
	if ((code === 'KeyR' || key === 'r' || key === 'R') && !e.repeat && controls.onRestart) {
		e.preventDefault();
		controls.onRestart();
	}
}

function onKeyUp(e) {
	const code = e.code;
	const key = e.key;
	if ((code === 'Minus' || key === '-') && controls.keyMassDir < 0) controls.keyMassDir = 0;
	else if ((code === 'Equal' || key === '=' || key === '+') && controls.keyMassDir > 0) controls.keyMassDir = 0;
	else if ((code === 'BracketLeft' || key === '[') && controls.keySpeedDir < 0) controls.keySpeedDir = 0;
	else if ((code === 'BracketRight' || key === ']') && controls.keySpeedDir > 0) controls.keySpeedDir = 0;
}

function syncAimDirection() {
	const w = controls.worldRef;
	const eng = controls.engineRef;
	const ren = controls.renderRef;
	if (!w || !eng || !ren || !controls.hasPointer) return;
	const p = w.playerIdx;
	if (!w.alive[p]) return;
	const wx = ren.screenToWorldX(controls.screenX);
	const wy = ren.screenToWorldY(controls.screenY);
	const dx = wx - w.x[p];
	const dy = wy - w.y[p];
	const len = Math.hypot(dx, dy);
	if (len > 1e-4) {
		eng.aimDx = dx / len;
		eng.aimDy = dy / len;
	}
}

function stepControls(dt) {
	controls.clockMs += dt * 1000;
	const w = controls.worldRef;
	const eng = controls.engineRef;
	if (!w || !eng) return;

	syncAimDirection();

	if (controls.lmbDown) {
		const heldMs = controls.clockMs - controls.downAtMs;
		if (!controls.charging && heldMs >= HOLD_DELAY_MS) {
			controls.charging = true;
			eng.clampReqMass(w, eng.MIN_PROP_MASS);
		}
		if (controls.charging) {
			const holdSec = (heldMs - HOLD_DELAY_MS) * 0.001;
			eng.clampReqMass(w, eng.reqMass + massRateForShip(w) * (1 + 0.8 * holdSec) * dt);
		}
	}

	if (controls.keyMassDir !== 0 && controls.clockMs - controls.keyMassDownMs >= KEY_REPEAT_DELAY_MS) {
		eng.clampReqMass(w, eng.reqMass + controls.keyMassDir * massRateForShip(w) * dt);
	}
	if (controls.keySpeedDir !== 0 && controls.clockMs - controls.keySpeedDownMs >= KEY_REPEAT_DELAY_MS) {
		eng.clampReqSpeed(eng.reqSpeed + controls.keySpeedDir * SPEED_KEY_RATE * speedScale(eng) * dt);
	}
}

if (typeof module !== 'undefined') module.exports = controls;
