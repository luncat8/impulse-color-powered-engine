// owns: L1 camera zoom clamp, screen<->world round-trip, and fit*user recompute checks
// edit for: zoom model changes in render.js

const assert = require('node:assert/strict');
const render = require('../render.js');

render.canvas = { width: 0, height: 0 };
global.window = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720 };

render.zoomUser = 1;
render.fitZoom = 1;
render.zoom = 1;
render.camX = 1200;
render.camY = 800;
render.zoomBy(1000);
assert.equal(render.zoomUser, 8, 'zoomBy must clamp at ZOOM_MAX');
assert.equal(render.camX, 1200, 'zoomBy must not move the camera');
render.zoomBy(0.0001);
assert.equal(render.zoomUser, 0.4, 'zoomBy must clamp at ZOOM_MIN');

render.viewW = 1280;
render.viewH = 720;
for (const z of [0.4, 0.7, 2.5, 8]) {
	render.zoom = z;
	const wx = render.camX + 333.3;
	const wy = render.camY - 217.9;
	const sx = (wx - render.camX) * z + render.viewW * 0.5;
	const sy = (wy - render.camY) * z + render.viewH * 0.5;
	assert(Math.abs(render.screenToWorldX(sx) - wx) < 1e-9, `X round-trip failed at zoom=${z}`);
	assert(Math.abs(render.screenToWorldY(sy) - wy) < 1e-9, `Y round-trip failed at zoom=${z}`);
}

render.zoomUser = 2;
render.resize();
const fit = Math.min(1280 / 1600, 720 / 1050);
assert(Math.abs(render.fitZoom - fit) < 1e-12, 'fitZoom must be min(w/SPAN_W, h/SPAN_H)');
assert(Math.abs(render.zoom - fit * 2) < 1e-12, 'resize must preserve the user multiplier');

console.log(`camera_smoke=ok zoom_min=0.4 zoom_max=8 fit=${render.fitZoom.toFixed(6)}`);