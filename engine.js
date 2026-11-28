// owns: player powertrain — generator burn, propellant pick, aim state, launch, recoil
// edit for: energy constants, burn yield, push curve, ejecta mass growth

const E_PER_G = 200000;
const PUSH_B = 0.5;
const M_BASE = 0.05;
const M_GROW = 0.12;
const M_CAP = 0.55;
const V_MIN = 60;
const V_MAX = 1000;
const AIM_IDLE = 2.5;
const DBL_WIN = 0.45;

const eng = {
        aiming: false, pendingM: 0, wheelV: 420,
        burnRate: 0, mixR: 0.3, mixG: 0.3, mixB: 0.4,
        sx: 0, sy: 0, svx: 0, svy: 0, sm: 0, shotT: -99,
        plan: { ok: false, m: 0, v: 0, dirx: 1, diry: 0, fr: 0.3, fg: 0.3, fb: 0.4,
                ex: 0, ey: 0, evx: 0, evy: 0, pvx: 0, pvy: 0 }
};

function engineStep(dt) {
        if (w.playerDead) return;
        burnStep(dt);
        if (eng.aiming) {
                const cap = M_CAP * massOf(0);
                eng.pendingM = Math.min(cap, eng.pendingM + M_GROW * massOf(0) * dt);
        }
        if (eng.aiming && !ptr.down && w.t - ptr.upT > AIM_IDLE) eng.aiming = false;
}

function burnStep(dt) {
        if (eng.burnRate <= 0) return;
        const m = massOf(0);
        if (m <= 2.5) return;
        const s = Math.min(eng.burnRate * dt, m - 2);
        const fr = w.q[0] / m;
        for (let c = 0; c < 6; c++) w.q[c] -= s * w.q[c] / m;
        w.q[1] += s * fr;
        const vent = s * (1 - fr);
        if (vent > 0.01) spawnVent(w.px[0], w.py[0], radiusOf(0), vent);
}

function engineAimStart() {
        eng.aiming = true;
        eng.pendingM = Math.max(1, M_BASE * massOf(0));
}

function planLaunch(out) {
        out.ok = false;
        const m0 = massOf(0);
        if (w.playerDead || m0 < 5) return out;
        screenToWorld(ptr.x, ptr.y, SCR);
        const dx = SCR.x - w.px[0], dy = SCR.y - w.py[0];
        const dl = Math.hypot(dx, dy);
        if (dl < 1) return out;
        out.dirx = dx / dl; out.diry = dy / dl;
        let fr = eng.mixR * (w.q[0] > 0.01 ? 1 : 0);
        let fg = eng.mixG * (w.q[1] > 0.01 ? 1 : 0);
        let fb = eng.mixB * (w.q[2] > 0.01 ? 1 : 0);
        const fs = fr + fg + fb;
        if (fs < 0.01) return out;
        fr /= fs; fg /= fs; fb /= fs;
        let m = eng.pendingM;
        if (fr > 0.01) m = Math.min(m, w.q[0] / fr);
        if (fg > 0.01) m = Math.min(m, w.q[1] / fg);
        if (fb > 0.01) m = Math.min(m, w.q[2] / fb);
        m = Math.min(m, m0 - 2);
        if (m < 0.5) return out;
        out.fr = fr; out.fg = fg; out.fb = fb;
        out.m = m;
        const push = Math.min(1, fb / PUSH_B);
        let v = eng.wheelV * push;
        const gLeft = Math.max(0, w.q[1] - m * fg);
        const vAff = Math.sqrt(2 * E_PER_G * gLeft / m);
        if (v > vAff) v = vAff;
        out.v = v;
        const rp = RAD_K * Math.sqrt(m0), re = RAD_K * Math.sqrt(m);
        out.ex = w.px[0] + out.dirx * (rp + re + 8);
        out.ey = w.py[0] + out.diry * (rp + re + 8);
        out.evx = w.vx[0] + out.dirx * v;
        out.evy = w.vy[0] + out.diry * v;
        const kick = m * v / (m0 - m);
        out.pvx = w.vx[0] - out.dirx * kick;
        out.pvy = w.vy[0] - out.diry * kick;
        out.ok = true;
        return out;
}

function engineLaunch() {
        const p = eng.plan;
        planLaunch(p);
        if (!p.ok) return;
        w.q[0] -= p.m * p.fr;
        w.q[1] -= p.m * p.fg;
        w.q[2] -= p.m * p.fb;
        const eNeed = 0.5 * p.m * p.v * p.v;
        const gSpend = Math.min(w.q[1], eNeed / E_PER_G);
        w.q[1] -= gSpend;
        w.vx[0] = p.pvx; w.vy[0] = p.pvy;
        addCircle(p.ex, p.ey, p.evx, p.evy,
                p.m * p.fr, p.m * p.fg, p.m * p.fb, 0, 0, 0);
        spawnBurst(p.ex, p.ey, p.fr, p.fg, p.fb, 8, 60 + p.v * 0.25);
        eng.sx = p.ex; eng.sy = p.ey;
        eng.svx = p.evx; eng.svy = p.evy;
        eng.sm = p.m; eng.shotT = w.t;
        eng.aiming = false;
        eng.pendingM = 0;
}

if (typeof module !== 'undefined') module.exports = {
        eng, engineStep, burnStep, engineAimStart, engineLaunch, planLaunch
};
