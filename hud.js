// owns: #ui_panel DOM refs, burn-speed and propellant RGB mix controls, event isolation, dirty-checked sync
// edit for: HUD layout bindings, preset ratios, readout formatting

const HUD_SLOTS = 20;
const hudCache = new Int32Array(HUD_SLOTS).fill(-999999);

const S_ALIVE = 0;
const S_MASS = 1;
const S_R_VAL = 2;
const S_G_VAL = 3;
const S_B_VAL = 4;
const S_R_BAR = 5;
const S_G_BAR = 6;
const S_B_BAR = 7;
const S_CHG_PCT = 8;
const S_BURN = 9;
const S_PURITY = 10;
const S_MIX_R = 11;
const S_MIX_G = 12;
const S_MIX_B = 13;
const S_SWATCH = 14;
const S_PROP_B = 15;
const S_PROP_UMAG = 16;
const S_SHOT_M = 17;
const S_SHOT_U = 18;
const S_NEBULA_MODE = 19;

const hudDom = {
	panel: null,
	mass: null,
	rBar: null,
	rVal: null,
	gBar: null,
	gVal: null,
	bBar: null,
	bVal: null,
	chgBar: null,
	chgVal: null,
	burn: null,
	burnVal: null,
	burnOff: null,
	purity: null,
	mixR: null,
	mixG: null,
	mixB: null,
	preShip: null,
	preMag: null,
	preDump: null,
	swatch: null,
	propInfo: null,
	shotInfo: null,
	nebulaMode: null,
	nebulaInfo: null,
	restart: null
};

const hud = {
	dom: hudDom,
	cache: hudCache,
	worldRef: null,
	engineRef: null,
	fluxRef: null,
	onRestart: null,
	writes: 0,
	init: initHud,
	resetCache: resetHudCache,
	applyPreset: applyMixPreset,
	sync: syncHud
};

function resetHudCache() {
	hudCache.fill(-999999);
}

function slotChanged(slot, val) {
	if (hudCache[slot] === val) return false;
	hudCache[slot] = val;
	hud.writes++;
	return true;
}

function formatTenths(q) {
	const whole = (q / 10) | 0;
	const frac = q - whole * 10;
	return whole + '.' + frac;
}

function hexByte(v) {
	return (v < 16 ? '0' : '') + v.toString(16);
}

function stopCanvasLeak(e) {
	e.stopPropagation();
}

function releaseFocus(e) {
	if (e && e.target && e.target.blur) e.target.blur();
}

function onBurnInput() {
	const eng = hud.engineRef;
	const w = hud.worldRef;
	if (!eng || !w) return;
	eng.burnRate = Number(hudDom.burn.value) * 0.1;
	eng.updatePlan(w);
}

function onBurnOff(e) {
	releaseFocus(e);
	const eng = hud.engineRef;
	const w = hud.worldRef;
	if (!eng || !w) return;
	eng.burnRate = 0;
	hudDom.burn.value = '0';
	eng.updatePlan(w);
}

function onMixInput() {
	const eng = hud.engineRef;
	const w = hud.worldRef;
	if (!eng || !w) return;
	eng.mixR = Number(hudDom.mixR.value) * 0.01;
	eng.mixG = Number(hudDom.mixG.value) * 0.01;
	eng.mixB = Number(hudDom.mixB.value) * 0.01;
	eng.updatePlan(w);
}

function applyMixPreset(rPct, gPct, bPct) {
	const eng = hud.engineRef;
	const w = hud.worldRef;
	if (!eng || !w) return;
	eng.mixR = rPct * 0.01;
	eng.mixG = gPct * 0.01;
	eng.mixB = bPct * 0.01;
	hudDom.mixR.value = String(rPct);
	hudDom.mixG.value = String(gPct);
	hudDom.mixB.value = String(bPct);
	hudCache[S_MIX_R] = rPct;
	hudCache[S_MIX_G] = gPct;
	hudCache[S_MIX_B] = bPct;
	eng.updatePlan(w);
}

function onPresetShip(e) {
	releaseFocus(e);
	const w = hud.worldRef;
	if (!w) return;
	const p = w.playerIdx;
	if (!w.alive[p]) return;
	const cMax = Math.max(w.r[p], w.g[p], w.b[p], 1e-9);
	applyMixPreset(
		(100 * w.r[p] / cMax + 0.5) | 0,
		(100 * w.g[p] / cMax + 0.5) | 0,
		(100 * w.b[p] / cMax + 0.5) | 0
	);
}

function onPresetMag(e) {
	releaseFocus(e);
	applyMixPreset(0, 0, 100);
}

function onPresetDump(e) {
	releaseFocus(e);
	applyMixPreset(45, 45, 10);
}

function onRestartClick(e) {
	releaseFocus(e);
	if (hud.onRestart) hud.onRestart();
}

function onNebulaMode(e) {
	releaseFocus(e);
	const fx = hud.fluxRef;
	if (!fx) return;
	fx.setRingMode(hudDom.nebulaMode.checked);
	hudCache[S_NEBULA_MODE] = -1;
}

function initHud(getById, w, eng, fx, onRestart) {
	hud.worldRef = w;
	hud.engineRef = eng;
	hud.fluxRef = fx;
	hud.onRestart = onRestart || null;
	resetHudCache();

	hudDom.panel = getById('ui_panel');
	if (!hudDom.panel) return;
	hudDom.mass = getById('ui_mass');
	hudDom.rBar = getById('ui_r_bar');
	hudDom.rVal = getById('ui_r_val');
	hudDom.gBar = getById('ui_g_bar');
	hudDom.gVal = getById('ui_g_val');
	hudDom.bBar = getById('ui_b_bar');
	hudDom.bVal = getById('ui_b_val');
	hudDom.chgBar = getById('ui_chg_bar');
	hudDom.chgVal = getById('ui_chg_val');
	hudDom.burn = getById('ui_burn');
	hudDom.burnVal = getById('ui_burn_val');
	hudDom.burnOff = getById('ui_burn_off');
	hudDom.purity = getById('ui_purity');
	hudDom.mixR = getById('ui_mix_r');
	hudDom.mixG = getById('ui_mix_g');
	hudDom.mixB = getById('ui_mix_b');
	hudDom.preShip = getById('ui_pre_ship');
	hudDom.preMag = getById('ui_pre_mag');
	hudDom.preDump = getById('ui_pre_dump');
	hudDom.swatch = getById('ui_prop_swatch');
	hudDom.propInfo = getById('ui_prop_info');
	hudDom.shotInfo = getById('ui_shot_info');
	hudDom.nebulaMode = getById('ui_nebula_mode');
	hudDom.nebulaInfo = getById('ui_nebula_info');
	hudDom.restart = getById('ui_restart');

	// Block mousedown/dblclick/wheel/contextmenu from reaching canvas while leaving window mouseup free
	hudDom.panel.addEventListener('mousedown', stopCanvasLeak);
	hudDom.panel.addEventListener('dblclick', stopCanvasLeak);
	hudDom.panel.addEventListener('wheel', stopCanvasLeak);
	hudDom.panel.addEventListener('contextmenu', stopCanvasLeak);

	hudDom.burn.addEventListener('input', onBurnInput);
	hudDom.burn.addEventListener('change', releaseFocus);
	hudDom.burnOff.addEventListener('click', onBurnOff);
	hudDom.mixR.addEventListener('input', onMixInput);
	hudDom.mixR.addEventListener('change', releaseFocus);
	hudDom.mixG.addEventListener('input', onMixInput);
	hudDom.mixG.addEventListener('change', releaseFocus);
	hudDom.mixB.addEventListener('input', onMixInput);
	hudDom.mixB.addEventListener('change', releaseFocus);
	hudDom.preShip.addEventListener('click', onPresetShip);
	hudDom.preMag.addEventListener('click', onPresetMag);
	hudDom.preDump.addEventListener('click', onPresetDump);
	hudDom.restart.addEventListener('click', onRestartClick);
	hudDom.nebulaMode.addEventListener('change', onNebulaMode);

	syncHud(w, eng, fx);
}

function syncReservesAndCharge(w, eng) {
	const p = w.playerIdx;
	const alive = w.alive[p];
	const R = alive ? w.r[p] : 0;
	const G = alive ? w.g[p] : 0;
	const B = alive ? w.b[p] : 0;
	const M = alive ? w.mass[p] : 0;
	const cMax = Math.max(R, G, B, 1e-9);

	if (slotChanged(S_ALIVE, alive)) {
		hudDom.restart.textContent = alive ? 'Restart [R]' : 'Destroyed · [R]';
	}
	const qM = (M * 10 + 0.5) | 0;
	if (slotChanged(S_MASS, qM)) hudDom.mass.textContent = formatTenths(qM);

	const qR = (R * 10 + 0.5) | 0;
	if (slotChanged(S_R_VAL, qR)) hudDom.rVal.textContent = formatTenths(qR);
	const qG = (G * 10 + 0.5) | 0;
	if (slotChanged(S_G_VAL, qG)) hudDom.gVal.textContent = formatTenths(qG);
	const qB = (B * 10 + 0.5) | 0;
	if (slotChanged(S_B_VAL, qB)) hudDom.bVal.textContent = formatTenths(qB);

	const wR = alive ? ((100 * R / cMax + 0.5) | 0) : 0;
	if (slotChanged(S_R_BAR, wR)) hudDom.rBar.style.width = wR + '%';
	const wG = alive ? ((100 * G / cMax + 0.5) | 0) : 0;
	if (slotChanged(S_G_BAR, wG)) hudDom.gBar.style.width = wG + '%';
	const wB = alive ? ((100 * B / cMax + 0.5) | 0) : 0;
	if (slotChanged(S_B_BAR, wB)) hudDom.bBar.style.width = wB + '%';

	const chgPct = eng.maxCharge > 0 ? ((100 * eng.charge / eng.maxCharge + 0.5) | 0) : 0;
	if (slotChanged(S_CHG_PCT, chgPct)) {
		hudDom.chgBar.style.width = chgPct + '%';
		hudDom.chgVal.textContent = chgPct + '%';
	}

	const purity = M > 0 ? ((100 * R / M + 0.5) | 0) : 0;
	if (slotChanged(S_PURITY, purity)) hudDom.purity.textContent = 'R ' + purity + '%';
}

function syncGeneratorAndMix(eng) {
	const qBurn = (eng.burnRate * 10 + 0.5) | 0;
	if (slotChanged(S_BURN, qBurn)) {
		hudDom.burn.value = String(qBurn);
		hudDom.burnVal.textContent = formatTenths(qBurn) + '/s';
	}

	const mR = (eng.mixR * 100 + 0.5) | 0;
	if (slotChanged(S_MIX_R, mR)) hudDom.mixR.value = String(mR);
	const mG = (eng.mixG * 100 + 0.5) | 0;
	if (slotChanged(S_MIX_G, mG)) hudDom.mixG.value = String(mG);
	const mB = (eng.mixB * 100 + 0.5) | 0;
	if (slotChanged(S_MIX_B, mB)) hudDom.mixB.value = String(mB);

	const pl = eng.plan;
	const sr = pl.valid ? pl.rp : eng.mixR;
	const sg = pl.valid ? pl.gp : eng.mixG;
	const sb = pl.valid ? pl.bp : eng.mixB;
	const sMax = Math.max(sr, sg, sb, 1e-9);
	const dr = (255 * sr / sMax) | 0;
	const dg = (255 * sg / sMax) | 0;
	const db = (255 * sb / sMax) | 0;
	const packed = (dr << 16) | (dg << 8) | db;
	if (slotChanged(S_SWATCH, packed)) {
		hudDom.swatch.style.backgroundColor = '#' + hexByte(dr) + hexByte(dg) + hexByte(db);
	}

	const bPct = pl.valid ? ((pl.bFrac * 100 + 0.5) | 0) : 0;
	const uMag = pl.valid ? ((pl.uMag + 0.5) | 0) : 0;
	const propChanged = slotChanged(S_PROP_B, bPct);
	if (slotChanged(S_PROP_UMAG, uMag) || propChanged) {
		hudDom.propInfo.textContent = 'B ' + bPct + '% · max ' + uMag;
	}

	const qMp = pl.valid ? ((pl.mp * 10 + 0.5) | 0) : 0;
	const qUEff = pl.valid ? ((pl.uEff + 0.5) | 0) : 0;
	const shotMChanged = slotChanged(S_SHOT_M, qMp);
	if (slotChanged(S_SHOT_U, qUEff) || shotMChanged) {
		hudDom.shotInfo.textContent = 'm ' + formatTenths(qMp) + ' · u ' + qUEff;
	}
}

function syncNebulaMode(fx) {
	if (!hudDom.nebulaInfo) return;
	const mode = fx && fx.ringMode ? 1 : 0;
	if (slotChanged(S_NEBULA_MODE, mode)) {
		hudDom.nebulaInfo.textContent = mode ? 'ring' : 'grid';
	}
}

function syncHud(w, eng, fx) {
	if (!hudDom.panel) return;
	syncReservesAndCharge(w, eng);
	syncGeneratorAndMix(eng);
	syncNebulaMode(fx);
}

if (typeof module !== 'undefined') module.exports = hud;
