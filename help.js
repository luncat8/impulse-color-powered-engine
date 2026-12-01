// owns: #ui_help drawer — zone legend, contact-rule diagrams with channel bars and hue wheel, open/close, current-zone mark
// edit for: zone titles and blurbs, rule example table, drawer behavior

const HELP_ZONES = [
	{
		key: 'A', name: 'Symbols',
		where: 'right half of the arena',
		blurb: 'Circles keep their own symbol. + ⇄ − and ↑ ⇄ ↓ annihilate. A symbol absorbs an unmarked circle at any size; otherwise the larger absorbs.'
	},
	{
		key: 'B', name: 'Color',
		where: 'left half, purple tint behind the dashed midline',
		blurb: 'The dominant channel is the symbol: R, G or B. R ⇄ B annihilate. G is neutral: R or B absorb it at any size.'
	},
	{
		key: 'C', name: 'Hue wheel',
		where: 'teal half-disc on the right wall',
		blurb: 'Hue is the symbol: red +, green ↑, cyan −, blue/magenta ↓. Complements R ⇄ C and G ⇄ M annihilate, neighbours merge (larger absorbs), gray is inert and bounces.'
	},
	{
		key: 'D', name: 'Depletion',
		where: 'amber voids far from quark clouds, nebula rings and other circles; overrides A–C',
		blurb: 'No annihilation and no symbol privileges: the larger always absorbs. Every circle inside slowly burns into quarks. Each circle feeds one halo unit back into the field — huddle or ride a quark cloud to stop the burn; your ship carries a unit too. Quark emissions leave stationary virtual antiquarks behind, countering their density at the source — the FLUX checkbox reveals them. Antiquarks stay at their birth sites; zone boundaries respond gradually.'
	}
];

// Contact examples; outcomes are derived from world.relationIn so the drawer cannot drift from the sim
const HELP_RULES = [
	{ zone: 0, a: [6, 2, 2, 1], b: [2, 2, 5, 2] },
	{ zone: 0, a: [2, 5, 2, 3], b: [2, 2, 6, 4] },
	{ zone: 0, a: [2, 2, 2, 1], b: [5, 4, 5, 0] },
	{ zone: 0, a: [6, 3, 3, 1], b: [2, 2, 1, 3] },
	{ zone: 1, a: [6, 1, 1, 0], b: [1, 2, 5, 0] },
	{ zone: 1, a: [2, 1, 1, 0], b: [2, 6, 2, 0] },
	{ zone: 1, a: [5, 2, 1, 0], b: [3, 1, 1, 0] },
	{ zone: 2, a: [6, 1, 1, 0], b: [1, 5, 5, 0] },
	{ zone: 2, a: [1, 6, 1, 0], b: [5, 1, 5, 0] },
	{ zone: 2, a: [6, 2, 1, 0], b: [1, 4, 1, 0] },
	{ zone: 2, a: [3, 3, 3, 0], b: [6, 1, 1, 0] },
	{ zone: 3, a: [6, 2, 2, 1], b: [2, 2, 5, 2], cap: 'larger absorbs — even + and −' }
];

const HELP_SYM_CHAR = ['', '+', '−', '↑', '↓', 'R', 'B'];
const HELP_RGB_CHAR = ['R', 'G', 'B'];
const HELP_BAR_CLS = ['br', 'bg', 'bb'];
const HELP_ORB_SCALE = 5;
const HELP_ORB_BASE = 6;
const HELP_ZERO = [0, 0, 0, 0];
const HELP_WHEEL_COLS = ['#ff4d5e', '#38e889', '#22d3d3', '#d84dd8'];
const HELP_WHEEL_GLYPHS = ['+', '↑', '−', '↓'];
// Indexed by open * 4 + zone so marking never builds strings per frame; 'play' runs the bar drain
const HELP_CLASS = ['cur0', 'cur1', 'cur2', 'cur3', 'open play cur0', 'open play cur1', 'open play cur2', 'open play cur3'];

const help = {
	ZONES: HELP_ZONES,
	worldRef: null,
	drawer: null,
	isOpen: false,
	zone: 0,
	init: initHelp,
	toggle: toggleHelp,
	close: closeHelp,
	markZone: markHelpZone,
	zoneTitle: helpZoneTitle,
	ruleHtml: helpRuleHtml
};

function helpZoneTitle(z) {
	return HELP_ZONES[z].key + ' · ' + HELP_ZONES[z].name;
}

function helpHex(v) {
	return (v < 16 ? '0' : '') + v.toString(16);
}

function helpGlyph(zone, c) {
	const w = help.worldRef;
	if (zone === w.ZONE_B) return HELP_RGB_CHAR[w.dominantChannel(c[0], c[1], c[2])];
	return HELP_SYM_CHAR[w.symIn(zone, c[0], c[1], c[2], c[3])];
}

// Same normalization and ink threshold as render.syncColorCache, so orbs match the arena
function helpCss(c) {
	const hi = Math.max(c[0], c[1], c[2], 1e-9);
	return '#' + helpHex((255 * c[0] / hi) | 0) + helpHex((255 * c[1] / hi) | 0) + helpHex((255 * c[2] / hi) | 0);
}

// One orb with its R/G/B channel bars. fc is the post-reaction color: bars and orb animate from
// c to fc once the drawer gains .play; fc null keeps the unit static. rowMax scales bars within a
// row. 'out' units are results that grow from empty — their bars start at 0 and the orb scales up,
// so the result visibly accumulates while the sources drain.
function helpUnit(zone, c, fc, rowMax, cls) {
	const w = help.worldRef;
	const m = c[0] + c[1] + c[2];
	if (m < w.MIN_MASS) return '';
	const hi = Math.max(c[0], c[1], c[2]);
	const dr = (255 * c[0] / hi) | 0;
	const dg = (255 * c[1] / hi) | 0;
	const db = (255 * c[2] / hi) | 0;
	const ink = (dr * 299 + dg * 587 + db * 114) > 155000 ? 'dark' : 'light';
	const d0 = Math.round(HELP_ORB_SCALE * Math.sqrt(m) + HELP_ORB_BASE);
	const mf = fc ? fc[0] + fc[1] + fc[2] : m;
	const d1 = fc ? Math.max(4, Math.round(HELP_ORB_SCALE * Math.sqrt(mf) + HELP_ORB_BASE)) : d0;
	const isOut = cls.indexOf('out') >= 0;
	let bars = '';
	for (let k = 0; k < 3; k++) {
		const full = Math.min(100, 100 * c[k] / rowMax).toFixed(1);
		const w0 = isOut ? '0' : full;
		const w1 = fc ? Math.min(100, 100 * fc[k] / rowMax).toFixed(1) : full;
		bars += '<i class="' + HELP_BAR_CLS[k] + '" style="--w0:' + w0 + '%;--w1:' + w1 + '%"></i>';
	}
	const gone = fc && mf < w.MIN_MASS ? ' gone' : '';
	return '<span class="unit ' + cls + gone + '"><span class="orb ' + ink + '" style="--d0:' + d0 + 'px;--d1:' + d1 +
		'px;--c0:' + helpCss(c) + ';--c1:' + (fc ? helpCss(fc) : helpCss(c)) +
		'" title="R ' + c[0] + ' · G ' + c[1] + ' · B ' + c[2] + '">' + helpGlyph(zone, c) +
		'</span><span class="cbar">' + bars + '</span></span>';
}

function rowMaxOf() {
	let hi = 1e-9;
	for (let i = 0; i < arguments.length; i++) {
		const c = arguments[i];
		for (let k = 0; k < 3; k++) if (c[k] > hi) hi = c[k];
	}
	return hi;
}

function helpShared(a, b) {
	const ra = [a[0], a[1], a[2], a[3]];
	const rb = [b[0], b[1], b[2], b[3]];
	for (let k = 0; k < 3; k++) {
		const s = Math.min(a[k], b[k]);
		ra[k] -= s;
		rb[k] -= s;
	}
	return [ra, rb];
}

function helpOp(ch) {
	return '<span class="op">' + ch + '</span>';
}

// Quark shower from an annihilation or burn: dots burst out of the contact point and settle into a
// loose pile, matching the arena's sideways cone emission (flux.onAnnihilate). Count scales with the
// drained payload (payload/2, floored at a visible pile) so the drawer can't drift from the physics.
function helpQuarks(color, payload) {
	let n = Math.max(3, Math.min(6, Math.round(payload / 2)));
	let s = '';
	const R = 6;
	for (let k = 0; k < n; k++) {
		const a = -Math.PI * 0.6 + k * (Math.PI * 1.2 / Math.max(1, n - 1));
		const rr = R * (0.6 + 0.4 * ((k % 3) / 2));
		const x = (Math.cos(a) * rr).toFixed(1);
		const y = (Math.sin(a) * rr).toFixed(1);
		s += '<i style="--qx:' + x + 'px;--qy:' + y + 'px;--qc:' + color + '"></i>';
	}
	return '<span class="quarks">' + s + '</span>';
}

function ruleCaption(rel) {
	const w = help.worldRef;
	if (rel === w.REL_OPPOSITE) return 'annihilate — shared color drains from both sides and bursts into quarks';
	if (rel === w.REL_INERT) return 'inert — bounce, no exchange';
	if (rel === w.REL_OWN) return 'same symbol — larger absorbs';
	if (rel === w.REL_FIRST || rel === w.REL_SECOND) return 'symbol absorbs neutral, even when smaller';
	return 'larger absorbs';
}

function helpRuleHtml(rule) {
	const w = help.worldRef;
	const a = rule.a;
	const b = rule.b;
	const zone = rule.zone;
	const rel = w.relationIn(zone, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]);
	const op = helpOp(rel === w.REL_INERT ? '↔' : '+');
	let pair;
	let result = '';
	if (rel === w.REL_OPPOSITE) {
		const rem = helpShared(a, b);
		const drain = [a[0] - rem[0][0], a[1] - rem[0][1], a[2] - rem[0][2]];
		const drainSum = drain[0] + drain[1] + drain[2];
		const rowMax = rowMaxOf(a, b);
		pair = helpUnit(zone, a, rem[0], rowMax, 'in') + op + helpUnit(zone, b, rem[1], rowMax, 'in');
		result = helpOp('=') + helpQuarks(helpCss(drain), drainSum) +
			helpUnit(zone, rem[0], null, rowMax, 'out') + helpUnit(zone, rem[1], null, rowMax, 'out');
	} else if (rel === w.REL_INERT) {
		const rowMax = rowMaxOf(a, b);
		pair = helpUnit(zone, a, null, rowMax, 'fix') + op + helpUnit(zone, b, null, rowMax, 'fix');
	} else {
		const sum = [a[0] + b[0], a[1] + b[1], a[2] + b[2], 0];
		const aWins = w.firstWins(rel, a[0] + a[1] + a[2], b[0] + b[1] + b[2], false, false);
		sum[3] = aWins ? a[3] : b[3];
		const rowMax = rowMaxOf(a, b, sum);
		pair = helpUnit(zone, a, aWins ? sum : HELP_ZERO, rowMax, 'in') + op +
			helpUnit(zone, b, aWins ? HELP_ZERO : sum, rowMax, 'in');
		result = helpOp('=') + helpUnit(zone, sum, null, rowMax, 'out');
	}
	return '<div class="rule"><div class="eq">' + pair + result + '</div><div class="cap">' +
		(rule.cap || ruleCaption(rel)) + '</div></div>';
}

function burnRuleHtml() {
	const big = [5, 3, 2, 0];
	const small = [3.5, 2.1, 1.4, 0];
	return '<div class="rule"><div class="eq">' + helpUnit(3, big, small, rowMaxOf(big), 'in loop') +
		helpOp('→') + helpQuarks(helpCss(big), big[0] + big[1] + big[2]) +
		'</div><div class="cap">burns into quarks while inside</div></div>';
}

function helpWheelHtml() {
	const R = 40;
	let svg = '';
	for (let s = 0; s < 4; s++) {
		const a0 = (s * 90 - 45) * Math.PI / 180;
		const a1 = (s * 90 + 45) * Math.PI / 180;
		const x0 = (Math.sin(a0) * R).toFixed(2);
		const y0 = (-Math.cos(a0) * R).toFixed(2);
		const x1 = (Math.sin(a1) * R).toFixed(2);
		const y1 = (-Math.cos(a1) * R).toFixed(2);
		const gx = (Math.sin(s * Math.PI / 2) * R * 0.5).toFixed(2);
		const gy = (-Math.cos(s * Math.PI / 2) * R * 0.5).toFixed(2);
		svg += '<path d="M0 0 L' + x0 + ' ' + y0 + ' A' + R + ' ' + R + ' 0 0 1 ' + x1 + ' ' + y1 +
			' Z" fill="' + HELP_WHEEL_COLS[s] + '"/><text x="' + gx + '" y="' + gy +
			'" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="bold" fill="#090c14">' +
			HELP_WHEEL_GLYPHS[s] + '</text>';
	}
	svg += '<circle r="7" fill="#2a3140" stroke="#4a5568"/>';
	return '<div class="wheelrow"><svg class="wheel" viewBox="-46 -46 92 92">' + svg +
		'</svg><p class="wheelcap">Sectors ±45° around R, G, C, M carry the glyphs. Complements (R⇄C, G⇄M) annihilate, neighbours merge, the gray center is inert.</p></div>';
}

function zoneSectionHtml(z) {
	const info = HELP_ZONES[z];
	let rules = '';
	for (let i = 0; i < HELP_RULES.length; i++) {
		if (HELP_RULES[i].zone === z) rules += helpRuleHtml(HELP_RULES[i]);
	}
	if (z === help.worldRef.ZONE_D) rules += burnRuleHtml();
	if (z === help.worldRef.ZONE_C) rules = helpWheelHtml() + rules;
	return '<section class="hz z' + z + '"><h3><span class="zdot"></span>' + helpZoneTitle(z) +
		'<span class="here">you are here</span></h3><p>' + info.blurb + '</p><p class="where">' + info.where +
		'</p>' + rules + '</section>';
}

function helpIntroHtml() {
	return '<p class="intro">The zone under a contact point decides what two touching circles do. ' +
		'Every orb carries its R/G/B bars: annihilation drains the shared channel from both sides at once ' +
		'and bursts it into a shower of quarks, absorption drains the loser into the winner. ' +
		'Your ship wins ties between equal symbols.</p>';
}

function syncHelpClass() {
	help.drawer.className = HELP_CLASS[(help.isOpen ? 4 : 0) + help.zone];
}

function toggleHelp() {
	help.isOpen = !help.isOpen;
	syncHelpClass();
}

function closeHelp() {
	help.isOpen = false;
	syncHelpClass();
}

function markHelpZone(z) {
	help.zone = z;
	syncHelpClass();
}

function onHelpKey(e) {
	if (help.isOpen && e.key === 'Escape') closeHelp();
}

function onHelpCloseClick(e) {
	if (e.target.blur) e.target.blur();
	closeHelp();
}

function initHelp(getById, w) {
	help.worldRef = w;
	help.drawer = getById('ui_help');
	let html = helpIntroHtml();
	for (let z = 0; z < HELP_ZONES.length; z++) html += zoneSectionHtml(z);
	getById('ui_help_body').innerHTML = html;
	getById('ui_help_close').addEventListener('click', onHelpCloseClick);
	window.addEventListener('keydown', onHelpKey);
	syncHelpClass();
}

if (typeof module !== 'undefined') module.exports = help;
