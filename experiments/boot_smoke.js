#!/usr/bin/env node
// owns: headless boot + physics smoke (vm, stub dom); never loaded by the page
// edit for: new assertions

const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [];
const re = /<script src="([^"]+)"><\/script>/g;
let m;
while ((m = re.exec(html))) scripts.push(m[1]);

let clock = 0;
let rafCb = null;
const els = {};
function elStub(id) {
        if (els[id]) return els[id];
        const vals = { burn: '0', mixR: '30', mixG: '30', mixB: '40' };
        els[id] = {
                addEventListener() {},
                value: vals[id] || '0',
                textContent: '',
                style: {}
        };
        return els[id];
}
const ctxStub = new Proxy({}, {
        get: (t, k) => { return k === 'canvas' ? elStub('canv') : () => {}; },
        set: () => true
});
elStub('canv').getContext = () => ctxStub;

const sandbox = {
        window: {
                addEventListener() {},
                innerWidth: 1600,
                innerHeight: 900,
                devicePixelRatio: 1,
                requestAnimationFrame: cb => { rafCb = cb; return 1; }
        },
        document: { getElementById: elStub },
        setInterval: () => 0,
        console
};
sandbox.requestAnimationFrame = sandbox.window.requestAnimationFrame;
vm.createContext(sandbox);

for (const s of scripts) {
        vm.runInContext(fs.readFileSync(path.join(root, s), 'utf8'), sandbox, { filename: s });
}

function ev(code) {
        return vm.runInContext(code, sandbox);
}

function frames(n) {
        for (let i = 0; i < n; i++) {
                clock += 1 / 60;
                const cb = rafCb;
                cb(clock * 1000);
        }
}

function scanNear(x, y, rad) {
        return ev('(function(){ let s=""; for(let i=0;i<w.n;i++){' +
                'const dx=w.px[i]-' + x + ', dy=w.py[i]-' + y + ';' +
                'if(dx*dx+dy*dy<' + rad * rad + ') s+=i+"|R"+w.q[i*6].toFixed(2)+' +
                '"|G"+w.q[i*6+1].toFixed(2)+"|C"+w.q[i*6+3].toFixed(2)+";";} return s; })()');
}

let fails = 0;
function check(name, cond, info) {
        console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' | ' + info : ''));
        if (!cond) fails++;
}

frames(5);

ev('w.spawnT = 0');
ev('addCircle(3300, 2100, 0, 0, 5, 0, 0, 0, 0, 0)');
ev('addCircle(3300, 2100, 0, 0, 0, 0, 0, 3, 0, 0)');
ev('w.spawnT = 0');
frames(3);
const ann = scanNear(3300, 2100, 60);
check('annihilation: remainder R2, no C left', /R2\.00/.test(ann) && !/C[1-9]/.test(ann), ann);

ev('w.spawnT = 0');
ev('addCircle(3300, 300, 0, 0, 0, 4, 0, 0, 0, 0)');
ev('addCircle(3300, 300, 0, 0, 0, 6, 0, 0, 0, 0)');
ev('w.spawnT = 0');
frames(3);
const mrg = scanNear(3300, 300, 60);
check('same-symbol merge: one circle G10', /G10\.00/.test(mrg) && mrg.split(';').filter(Boolean).length === 1, mrg);

frames(300);
const nSoak = ev('w.n');
const mSoak = ev('massOf(0)');
const finite = ev('(function(){ for(let i=0;i<w.n;i++) if(!isFinite(w.px[i])||!isFinite(w.q[i*6])) return false; return true; })()');
check('soak: population alive', nSoak >= 28, 'n=' + nSoak);
check('soak: player untouched', Math.abs(mSoak - 40) < 0.01, 'mass=' + mSoak.toFixed(2));
check('soak: state finite', finite);

ev('eng.burnRate = 4');
frames(120);
const gBurn = ev('w.q[1]');
const rBurn = ev('w.q[0]');
check('burn: whole-mix scoop, R fraction -> G charge', gBurn > 11.5 && gBurn < 12.5 && rBurn > 15.5 && rBurn < 16.5,
        'G=' + gBurn.toFixed(2) + ' R=' + rBurn.toFixed(2) + ' (expect 12 / 16)');

ev('ptr.x = 1100; ptr.y = 450');
ev('engineAimStart(); ptr.upT = w.t');
frames(30);
const nPre = ev('w.n');
ev('engineLaunch()');
const nPost = ev('w.n');
const vxRec = ev('w.vx[0]');
const mPost = ev('massOf(0)');
check('launch: ejecta spawned', nPost === nPre + 1, nPre + '->' + nPost);
check('launch: recoil opposite aim', vxRec < -30, 'vx=' + vxRec.toFixed(1));
check('launch: mass ejected', mPost < 33, 'mass=' + mPost.toFixed(2));

frames(60);
check('post-launch: still alive', ev('massOf(0)') > 5, 'mass=' + ev('massOf(0)').toFixed(2));

console.log(fails ? 'RESULT fail=' + fails : 'RESULT all-green');
process.exitCode = fails ? 1 : 0;
