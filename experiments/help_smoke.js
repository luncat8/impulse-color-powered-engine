// owns: L1 verification of the HUD zone chip/tint and the help drawer rule diagrams, toggle and Escape
// edit for: zone indicator wiring, help rule table outcome checks

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const keyListeners = [];
global.window = { addEventListener(ev, fn) { if (ev === 'keydown') keyListeners.push(fn); } };
const world = require('../world.js');
const engine = require('../engine.js');
const flux = require('../flux.js');
const hud = require('../hud.js');
const help = require('../help.js');

function makeNode(id) {
	const listeners = new Map();
	return {
		id, tagName: 'DIV', type: '', value: '0', textContent: '', innerHTML: '', className: '', checked: false,
		style: {},
		addEventListener(ev, fn) { listeners.set(ev, fn); },
		emit(ev) { const fn = listeners.get(ev); if (fn) fn({ target: this, stopPropagation() {} }); },
		blur() {}
	};
}

const domMap = new Map();
const getById = id => {
	if (!domMap.has(id)) domMap.set(id, makeNode(id));
	return domMap.get(id);
};

world.reset(2400, 1600);
world.playerIdx = world.spawn(1200, 800, 0, 0, 20, 20, 20, world.SYM_PLUS, 0);
engine.reset(world);
help.init(getById, world);
hud.init(getById, world, engine, flux, () => {}, help);

const body = domMap.get('ui_help_body').innerHTML;
const rules = body.split('class="rule"').length - 1;
const sparks = body.split('class="quarks"').length - 1;
const bounces = body.split('<span class="op">↔</span>').length - 1;
assert(rules === 13, `expected 13 rule diagrams, got ${rules}`);
// annihilations: A 2, B 1, C 2, plus the D burn row; the D +/− pair merges instead
assert(sparks === 6, `expected 6 quark bursts (5 annihilations + burn), got ${sparks}`);
assert(bounces === 1, `expected one inert bounce, got ${bounces}`);
const dRule = help.ruleHtml({ zone: world.ZONE_D, a: [6, 2, 2, 1], b: [2, 2, 5, 2] });
assert(!dRule.includes('quarks') && dRule.includes('R 8 · G 4 · B 7'), 'zone D must merge opposite symbols into the larger');
const bRule = help.ruleHtml({ zone: world.ZONE_B, a: [6, 1, 1, 0], b: [1, 2, 5, 0] });
assert(bRule.includes('R 5 · G 0 · B 0') && bRule.includes('R 0 · G 1 · B 4'), 'zone B R⇄B must leave unshared remainders');
const neutralRule = help.ruleHtml({ zone: world.ZONE_B, a: [2, 1, 1, 0], b: [2, 6, 2, 0] });
assert(neutralRule.includes('R 4 · G 7 · B 3') && neutralRule.includes('>G</span>'), 'R absorbs neutral G and turns G-dominant');

const orbCount = body.split('class="orb').length - 1;
const barCount = body.split('class="cbar"').length - 1;
assert(orbCount === barCount && orbCount > 30, `every orb must carry channel bars, got ${orbCount}/${barCount}`);
assert(body.includes('class="wheel"'), 'zone C must render the hue-sector wheel');
let drains = 0;
for (const m of body.matchAll(/--w0:([\d.]+)%;--w1:([\d.]+)%/g)) {
	if (Number(m[1]) > Number(m[2]) + 0.5) drains++;
}
assert(drains >= 20, `annihilation and losers must drain bars on both sides, got ${drains} shrinking segments`);
assert(body.split('class="unit in loop"').length - 1 === 1, 'zone D burn row must loop its drain');

const css = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
for (const name of ['helpchannels', 'helporb', 'helpresult', 'helpgone', 'quarkburst']) {
	assert(css.includes(`animation: ${name} 6s ease-in-out infinite;`), `${name} must repeat every six seconds`);
	assert(css.includes(`@keyframes ${name}`), `${name} needs its reset keyframes`);
}
assert(css.includes('46%, 100%'), 'every part must hold its result until the loop restarts');
assert(!css.includes('58%'), 'forward-only: no rewind segment between hold and restart');
assert(!css.includes('transition: width 0.7s'), 'one-shot bar transitions must not override the loop');
assert(body.includes('antiquarks'), 'D help must explain the stationary compensation');

const zoneName = domMap.get('ui_zone_name');
const panel = domMap.get('ui_panel');
const drawer = domMap.get('ui_help');
assert(zoneName.textContent === 'A · Symbols' && panel.className === 'z0' && drawer.className === 'cur0');

const p = world.playerIdx;
const spots = [[300, 800, 'B · Color', 'z1'], [2390, 800, 'C · Hue wheel', 'z2']];
for (const [x, y, name, cls] of spots) {
	world.x[p] = x;
	world.y[p] = y;
	hud.sync(world, engine);
	assert(zoneName.textContent === name && panel.className === cls, `zone chip at ${x},${y}: ${zoneName.textContent}`);
}
world.isDepleted = () => true;
hud.sync(world, engine);
assert(zoneName.textContent === 'D · Depletion' && panel.className === 'z3' && drawer.className === 'cur3');
const before = hud.writes;
for (let f = 0; f < 20; f++) hud.sync(world, engine);
assert(hud.writes === before, 'zone sync must be churn-free when unchanged');

domMap.get('ui_zone').emit('click');
assert(help.isOpen && drawer.className === 'open play cur3', 'zone chip click must open the drawer with the drain playing');
for (const fn of keyListeners) fn({ key: 'Escape' });
assert(!help.isOpen && drawer.className === 'cur3', 'Escape must close the drawer and stop the play state');
domMap.get('ui_zone').emit('click');
domMap.get('ui_help_close').emit('click');
assert(!help.isOpen, 'close button must close the drawer');

console.log(`help_smoke=ok rules=${rules} sparks=${sparks} bounces=${bounces} zone_writes_steady=0`);
