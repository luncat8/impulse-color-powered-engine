// owns: #ui_help drawer — zone legend, contact-rule diagrams, open/close, current-zone mark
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
		where: 'amber hatched patches where quark density runs low; overrides A–C',
		blurb: 'No annihilation and no symbol privileges: the larger always absorbs. Every circle inside slowly burns into quarks.'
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
const HELP_ORB_SCALE = 5;
const HELP_ORB_BASE = 6;
// Indexed by open * 4 + zone so marking never builds strings per frame
const HELP_CLASS = ['cur0', 'cur1', 'cur2', 'cur3', 'open cur0', 'open cur1', 'open cur2', 'open cur3'];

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
function helpOrb(zone, c) {
	const m = c[0] + c[1] + c[2];
	if (m < help.worldRef.MIN_MASS) return '';
	const hi = Math.max(c[0], c[1], c[2]);
	const dr = (255 * c[0] / hi) | 0;
	const dg = (255 * c[1] / hi) | 0;
	const db = (255 * c[2] / hi) | 0;
	const ink = (dr * 299 + dg * 587 + db * 114) > 155000 ? 'dark' : 'light';
	const d = Math.round(HELP_ORB_SCALE * Math.sqrt(m) + HELP_ORB_BASE);
	return '<span class="orb ' + ink + '" style="width:' + d + 'px;height:' + d + 'px;background:#' +
		helpHex(dr) + helpHex(dg) + helpHex(db) + '" title="R ' + c[0] + ' · G ' + c[1] + ' · B ' + c[2] + '">' +
		helpGlyph(zone, c) + '</span>';
}

function helpOp(ch) {
	return '<span class="op">' + ch + '</span>';
}

function annihilateHtml(zone, a, b) {
	const ar = [0, 0, 0, a[3]];
	const br = [0, 0, 0, b[3]];
	for (let k = 0; k < 3; k++) {
		const s = Math.min(a[k], b[k]);
		ar[k] = a[k] - s;
		br[k] = b[k] - s;
	}
	return helpOrb(zone, ar) + helpOrb(zone, br) + helpOp('+') + '<span class="spark">✦</span>';
}

function absorbHtml(zone, rel, a, b) {
	const w = help.worldRef;
	const aWins = w.firstWins(rel, a[0] + a[1] + a[2], b[0] + b[1] + b[2], false, false);
	const sum = [a[0] + b[0], a[1] + b[1], a[2] + b[2], aWins ? a[3] : b[3]];
	return helpOrb(zone, sum);
}

function ruleCaption(rel) {
	const w = help.worldRef;
	if (rel === w.REL_OPPOSITE) return 'annihilate — shared color bursts into quarks';
	if (rel === w.REL_INERT) return 'inert — bounce, no exchange';
	if (rel === w.REL_OWN) return 'same symbol — larger absorbs';
	if (rel === w.REL_FIRST || rel === w.REL_SECOND) return 'symbol absorbs neutral, even when smaller';
	return 'larger absorbs';
}

function helpRuleHtml(rule) {
	const w = help.worldRef;
	const a = rule.a;
	const b = rule.b;
	const rel = w.relationIn(rule.zone, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]);
	const pair = helpOrb(rule.zone, a) + helpOp(rel === w.REL_INERT ? '↔' : '+') + helpOrb(rule.zone, b);
	let result = '';
	if (rel === w.REL_OPPOSITE) result = helpOp('=') + annihilateHtml(rule.zone, a, b);
	else if (rel !== w.REL_INERT) result = helpOp('=') + absorbHtml(rule.zone, rel, a, b);
	return '<div class="rule"><div class="eq">' + pair + result + '</div><div class="cap">' +
		(rule.cap || ruleCaption(rel)) + '</div></div>';
}

function burnRuleHtml() {
	const big = [5, 3, 2, 0];
	const small = [2, 1.2, 0.8, 0];
	return '<div class="rule"><div class="eq">' + helpOrb(3, big) + helpOp('→') + helpOrb(3, small) +
		helpOp('+') + '<span class="spark">✦</span></div><div class="cap">burns into quarks while inside</div></div>';
}

function zoneSectionHtml(z) {
	const info = HELP_ZONES[z];
	let rules = '';
	for (let i = 0; i < HELP_RULES.length; i++) {
		if (HELP_RULES[i].zone === z) rules += helpRuleHtml(HELP_RULES[i]);
	}
	if (z === help.worldRef.ZONE_D) rules += burnRuleHtml();
	return '<section class="hz z' + z + '"><h3><span class="zdot"></span>' + helpZoneTitle(z) +
		'<span class="here">you are here</span></h3><p>' + info.blurb + '</p><p class="where">' + info.where +
		'</p>' + rules + '</section>';
}

function helpIntroHtml() {
	return '<p class="intro">The zone under a contact point decides what two touching circles do. ' +
		'Annihilation cancels the color both share, channel by channel; the rest survives. ' +
		'Absorption drains the loser into the winner. Your ship wins ties between equal symbols.</p>';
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
