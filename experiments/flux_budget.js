// owns: L1 measurement of where seeded-arena matter lives over time (circles, free/ring quarks, pending telegraphs)
// edit for: matter-cycle balance checks after flux or world rule changes; usage: node experiments/flux_budget.js [seconds]

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const sandbox = { Math, Number, Int8Array, Uint8Array, Int16Array, Int32Array, Float32Array, Float64Array, Array };
vm.createContext(sandbox);
for (const name of ['world', 'engine', 'flux', 'controls', 'predict', 'render', 'hud', 'main']) {
	const src = fs.readFileSync(path.join(rootDir, name + '.js'), 'utf8');
	vm.runInContext(src + `\nglobalThis.__${name} = ${name};`, sandbox, { filename: name + '.js' });
}
const world = sandbox.__world;
const flux = sandbox.__flux;
const engine = sandbox.__engine;
world.onAnnihilate = flux.onAnnihilate;
world.onDust = flux.onDust;
world.isDepleted = (x, y, skip1, skip2) => flux.depletedAt(world, x, y, skip1, skip2);
engine.onExhaust = flux.onExhaust;
sandbox.__main.seedArena();

function report(t) {
	let circles = 0, nCirc = 0, freeQ = 0, nFree = 0, ringQ = 0, nRing = 0, pend = 0, neb = 0;
	for (let i = 0; i < world.MAX_CIRCLES; i++) {
		if (!world.alive[i]) continue;
		circles += world.r[i] + world.g[i] + world.b[i];
		nCirc++;
	}
	for (let i = 0; i < flux.MAX_QUARKS; i++) {
		const m = flux.qr[i] + flux.qg[i] + flux.qb[i];
		if (flux.qstate[i] === flux.Q_RING) { ringQ += m; nRing++; }
		else if (flux.qstate[i] !== flux.Q_NONE) { freeQ += m; nFree++; }
	}
	for (let k = 0; k < flux.np; k++) pend += flux.pmr[k] + flux.pmg[k] + flux.pmb[k];
	for (let k = 0; k < flux.MAX_NEBULAE; k++) neb += flux.nal[k];
	const total = circles + freeQ + ringQ + pend;
	console.log(`t_s=${t} circles=${circles.toFixed(2)} n_circ=${nCirc} free_q=${freeQ.toFixed(2)} n_free=${nFree} ring_q=${ringQ.toFixed(2)} n_ring=${nRing} pend=${pend.toFixed(2)} neb=${neb} total=${total.toFixed(6)}`);
}

const DT = 1 / 60;
const seconds = Number(process.argv[2]) || 120;
for (let s = 0; s <= seconds * 60; s++) {
	if (s % 1200 === 0) report(s / 60);
	engine.step(world, DT);
	world.step(DT);
	flux.step(world, DT);
}
