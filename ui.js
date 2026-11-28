// owns: gui sliders (burn rate, propellant mix) and hud readout text
// edit for: readout fields, slider ranges

function uiBoot() {
	$('burn').addEventListener('input', onBurn);
	$('mixR').addEventListener('input', onMix);
	$('mixG').addEventListener('input', onMix);
	$('mixB').addEventListener('input', onMix);
	onMix();
	hudTick();
	setInterval(hudTick, 125);
}

function onBurn(e) {
	eng.burnRate = +e.target.value;
}

function onMix() {
	const r = +$('mixR').value, g = +$('mixG').value, b = +$('mixB').value;
	const s = r + g + b;
	if (s <= 0) { eng.mixR = 0.3; eng.mixG = 0.3; eng.mixB = 0.4; return; }
	eng.mixR = r / s; eng.mixG = g / s; eng.mixB = b / s;
}

function hudTick() {
	const m0 = massOf(0);
	const sp = Math.hypot(w.vx[0], w.vy[0]);
	let s = 'mass ' + m0.toFixed(1) + '  vel ' + sp.toFixed(0) + '\n';
	s += 'R ' + w.q[0].toFixed(1) + '  G ' + w.q[1].toFixed(1) + '  B ' + w.q[2].toFixed(1);
	const anti = w.q[3] + w.q[4] + w.q[5];
	if (anti > 0.05) s += '  anti ' + anti.toFixed(1);
	s += '\ncharge ' + w.q[1].toFixed(1) + '  burn ' + eng.burnRate.toFixed(1) + '/s';
	s += '\nexhaust ' + eng.wheelV.toFixed(0) + '  circles ' + (w.n - 1);
	if (eng.aiming) {
		planLaunch(eng.plan);
		s += '\nejecta ' + eng.plan.m.toFixed(1) + ' @ ' + eng.plan.v.toFixed(0);
		if (!eng.plan.ok) s += ' — no propellant for this mix';
	}
	$('hud').textContent = s;
}

if (typeof module !== 'undefined') module.exports = { uiBoot, onBurn, onMix, hudTick };
