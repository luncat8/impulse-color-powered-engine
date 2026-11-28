// owns: #ui_settings runtime tunables (nebula noise, nucleation threshold, generator efficiency, engine speed, ring condensation mode) and clipboard export
// edit for: exposed parameter list, slider ranges, copy payload format

const COPY_GLYPH = '⧉';

const settings = {
	paramsText: collectParamsText,
	init: initSettings
};

let fluxRef = null;
let engineRef = null;
let copyBtn = null;

function stopPanelLeak(e) {
	e.stopPropagation();
}

function bindRange(el, valEl, read, write, format) {
	const v0 = read();
	el.value = String(v0);
	valEl.textContent = format(v0);
	el.addEventListener('input', () => {
		const v = Number(el.value);
		write(v);
		valEl.textContent = format(v);
	});
	el.addEventListener('change', () => el.blur());
}

function collectParamsText() {
	return 'noise=' + fluxRef.noiseRate.toFixed(3) +
		' nucMass=' + fluxRef.NUCLEATE_MASS +
		' genEff=' + engineRef.genEff.toFixed(2) +
		' uMax=' + engineRef.uMax +
		' ring=' + (fluxRef.ringMode ? 1 : 0);
}

function flashCopy(label) {
	copyBtn.textContent = label;
	setTimeout(() => { copyBtn.textContent = COPY_GLYPH; }, 1200);
}

function onCopyClick(e) {
	if (e.target && e.target.blur) e.target.blur();
	if (!navigator.clipboard) {
		flashCopy('✗');
		return;
	}
	navigator.clipboard.writeText(collectParamsText()).then(
		() => flashCopy('✓'),
		() => flashCopy('✗')
	);
}

function initSettings(getById, fx, eng) {
	fluxRef = fx;
	engineRef = eng;
	const panel = getById('ui_settings');
	if (!panel) return;
	panel.addEventListener('mousedown', stopPanelLeak);
	panel.addEventListener('dblclick', stopPanelLeak);
	panel.addEventListener('wheel', stopPanelLeak);
	panel.addEventListener('contextmenu', stopPanelLeak);

	bindRange(getById('ui_set_noise'), getById('ui_set_noise_val'),
		() => Math.round(fluxRef.noiseRate * 1000),
		v => { fluxRef.noiseRate = v * 0.001; },
		v => (v * 0.001).toFixed(3));
	bindRange(getById('ui_set_nuc'), getById('ui_set_nuc_val'),
		() => fluxRef.NUCLEATE_MASS,
		v => { fluxRef.NUCLEATE_MASS = v; },
		v => String(v));
	bindRange(getById('ui_set_gen'), getById('ui_set_gen_val'),
		() => Math.round(engineRef.genEff * 100),
		v => { engineRef.genEff = v * 0.01; },
		v => v + '%');
	bindRange(getById('ui_set_umax'), getById('ui_set_umax_val'),
		() => engineRef.uMax,
		v => {
			engineRef.uMax = v;
			engineRef.clampReqSpeed(engineRef.reqSpeed);
		},
		v => String(v));

	const ringEl = getById('ui_set_ring');
	if (ringEl) {
		ringEl.checked = !!fluxRef.ringMode;
		ringEl.addEventListener('change', () => {
			fluxRef.ringMode = ringEl.checked ? 1 : 0;
			ringEl.blur();
		});
	}

	copyBtn = getById('ui_copy');
	copyBtn.textContent = COPY_GLYPH;
	copyBtn.addEventListener('click', onCopyClick);
}

if (typeof module !== 'undefined') module.exports = settings;
