// owns: L2 index.html script-order VM boot, window[id] collision check, and frame render smoke
// edit for: shared/boot validation when index.html, main.js, or render.js change

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

let drawOps = 0;
const mockCtx = {
	fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
	globalAlpha: 1, globalCompositeOperation: 'source-over',
	setTransform() {}, save() {}, restore() {}, setLineDash() {},
	fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
	moveTo() {}, lineTo() { drawOps++; }, stroke() {}, fill() {},
	arc() { drawOps++; }
};

function makeMockElement(id) {
	return {
		id,
		tagName: id === 'canv' ? 'CANVAS' : 'DIV',
		width: 0,
		height: 0,
		value: '0',
		textContent: '',
		style: {},
		addEventListener() {},
		getContext: () => mockCtx
	};
}

const elements = new Map();
for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
	elements.set(m[1], makeMockElement(m[1]));
}

let rafCb = null;
const sandbox = {
	Math, Number, Int8Array, Uint8Array, Int32Array, Float32Array, Float64Array, Array,
	devicePixelRatio: 2, innerWidth: 1280, innerHeight: 720,
	addEventListener() {},
	requestAnimationFrame(cb) { rafCb = cb; return 1; },
	document: {
		getElementById: id => elements.get(id) || null,
		createElement: tag => makeMockElement(tag)
	}
};
sandbox.window = sandbox;
for (const [id, el] of elements) sandbox[id] = el;

vm.createContext(sandbox);
const scripts = [];
for (const m of html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)) {
	scripts.push(m[1]);
	const src = fs.readFileSync(path.join(rootDir, m[1]), 'utf8');
	vm.runInContext(src, sandbox, { filename: m[1] });
}

assert(typeof rafCb === 'function', 'boot did not schedule requestAnimationFrame');
vm.runInContext('if (typeof flux !== "undefined") { flux.onAnnihilate(300, 300, 1, 0, 0, 0, 4, 4, 4); flux.onExhaust(200, 200, 12, 8, 6); flux.nucTimer[0] = 1.2; }', sandbox);
rafCb(16);
rafCb(48);
assert(drawOps > 60, `expected rendered circles, flux, and telegraph, got drawOps=${drawOps}`);

// Ring mode must render its nebulae without throwing: enable it and draw a frame
const opsBeforeRing = drawOps;
vm.runInContext('flux.ringMode = 1;', sandbox);
rafCb(64);
rafCb(80);
assert(drawOps > opsBeforeRing + 4, `ring mode must draw nebula rings, got drawOps delta=${drawOps - opsBeforeRing}`);
vm.runInContext('flux.ringMode = 0;', sandbox);

console.log(`boot_smoke=ok scripts=${scripts.length} ids=${elements.size} draw_ops=${drawOps}`);
