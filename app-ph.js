/* EduLabo — mesurer le pH : papier indicateur, pH-mètre, effet de la dilution (3AC).
   Le pH sort du même moteur que le dosage (bilan de charges), le papier ne fait
   que l'arrondir à sa résolution, et la dilution divise vraiment la concentration. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildPhLab } from './lab-ph.js';
import { pHExact, pHMeter, pHPaperColor } from './chemistry.js';
import { createChrome, makeQuality, fmt } from './expkit.js';

/* ---------------- solutions proposées ---------------- */
const SOLUTIONS = [
  { id: 'hcl', name: 'Acide chlorhydrique', sub: '0,010 mol/L', kind: 'strong', C: 0.010, tag: 'HCl' },
  { id: 'vinegar', name: 'Vinaigre', sub: 'acide éthanoïque 0,10 mol/L', kind: 'weak', C: 0.10, pKa: 4.75, tag: 'CH₃COOH' },
  { id: 'water', name: 'Eau du robinet', sub: 'pH 7,3', kind: 'water', pH: 7.3, tag: 'H₂O' },
  { id: 'naoh', name: 'Soude', sub: '0,010 mol/L', kind: 'base', C: 0.010, tag: 'NaOH' },
];

function pHOf(sol, dilution) {
  if (!sol) return null;
  if (sol.kind === 'water') return sol.pH;
  const C = sol.C / dilution;
  if (sol.kind === 'base') return 14 + Math.log10(C);
  return pHExact(C, 100, 0, 0, sol.kind === 'weak' ? sol.pKa : null);
}

/* ---------------- état ---------------- */
const st = {
  sol: null,
  dilution: 1,
  vol: 0,            // mL dans le bécher (100 au complet)
  paper: null,       // { pH, color }
  probeIn: false,
  meter: new pHMeter(),
  log: [],
  busy: false,
};

const canvas = document.getElementById('gl');
const chrome = createChrome();
let lab = buildPhLab({ high: false });
const stage = createStage(canvas, null);
stage.scene.add(lab.root);
stage.target.set(0, 0.072, 0.012);
stage.view.radius = 0.50;
stage.view.polar = 1.42;
stage.applyCamera();
const q = makeQuality({ stage, chrome, onRebuild: (high) => rebuildLab(high) });

/* ---------------- bandelette de papier pH ---------------- */
let stripGrp, paperMat;
function buildStrip() {
  stripGrp = new THREE.Group();
  paperMat = new THREE.MeshStandardMaterial({ color: 0xf3d400, roughness: 0.9, metalness: 0 });
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.05, 0.0009), paperMat);
  paper.position.y = -0.026;
  stripGrp.add(paper);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.016, 0.0016),
    new THREE.MeshStandardMaterial({ color: 0xe8eef7, roughness: 0.6 }));
  handle.position.y = 0.006;
  stripGrp.add(handle);
  stripGrp.position.set(0.028, 0.34, 0.022);
  stripGrp.rotation.z = 0.12;
  stripGrp.visible = false;
  lab.root.add(stripGrp);
}

function rebuildLab(high) {
  stage.scene.remove(lab.root);
  lab.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  lab = buildPhLab({ high });
  stage.scene.add(lab.root);
  lab.probe.position.y = st.probeIn ? 0 : 0.105;
  lab.setBeakerVolume(st.vol, 100);
  lab.setLiquidColor(0xd8ecff, 0.28);
  lab.drawScreen(st.probeIn ? st.meter.read().toFixed(2) : '—');
  buildStrip();
  if (st.paper) {
    paperMat.color.setHex(st.paper.color);
    stripGrp.visible = true;
    restStrip();                 // la bandelette déjà utilisée reste posée sur la paillasse
  }
  if (st.sol) lab.setTitrantLabel([st.sol.tag, st.sol.sub.replace('acide éthanoïque ', '')]);
}

function restStrip() {
  stripGrp.position.set(0.100, 0.018, 0.072);
  stripGrp.rotation.set(-1.25, 0, 1.22);
}

/* ---------------- animations ---------------- */
const tweens = [];
function tween(dur, fn, done) { tweens.push({ t: 0, dur, fn, done }); }
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
  }
}
function flushTweens() { let guard = 0; while (tweens.length && guard++ < 40) { const tw = tweens.shift(); tw.fn(1); if (tw.done) tw.done(); } }

const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/* ---------------- interface ---------------- */
const el = {
  sol: document.getElementById('solutions'),
  phase: document.getElementById('phaseChip'),
  ph: document.getElementById('phRead'),
  paper: document.getElementById('paperRead'),
  vol: document.getElementById('volRead'),
  scale: document.getElementById('phScale'),
  mark: document.getElementById('phMark'),
  paperBtn: document.getElementById('btnPaper'),
  probeBtn: document.getElementById('btnProbe'),
  dilBtn: document.getElementById('btnDilute'),
  finishRow: document.getElementById('finishRow'),
  finish: document.getElementById('btnFinish'),
};

SOLUTIONS.forEach((s) => {
  const b = document.createElement('button');
  b.className = 'pick';
  b.innerHTML = `${s.tag}<br><small style="color:var(--dim);font-weight:500">${s.sub}</small>`;
  b.addEventListener('click', () => chooseSolution(s, b));
  el.sol.appendChild(b);
});

function chooseSolution(s, btn) {
  if (st.busy) return;
  document.querySelectorAll('#solutions .pick').forEach((x) => x.classList.remove('on'));
  btn.classList.add('on');
  st.sol = s;
  lab.setTitrantLabel([s.tag, s.sub.replace('acide éthanoïque ', '')]);
  st.dilution = 1;
  st.paper = null;
  st.probeIn = false;
  st.vol = 0;
  st.log = [];
  st.meter.reset();
  st.meter.value = pHOf(s, 1);
  lab.probe.position.y = 0.105;
  stripGrp.visible = false;
  paperMat.color.setHex(0xf3d400);
  el.paper.textContent = '—';
  el.ph.textContent = '—';
  el.mark.hidden = true;
  st.busy = true;
  // versement de 10 mL dans le bécher
  tween(0.9, (k) => { st.vol = 10 * ease(k); lab.setBeakerVolume(st.vol, 100); }, () => {
    st.busy = false;
    chrome.toast('10,0 mL de solution dans le bécher. Trempe le papier ou plonge l\'électrode.', true);
  });
  updateButtons();
}

function updateButtons() {
  const ready = !!st.sol;
  el.paperBtn.disabled = !ready || st.busy;
  el.probeBtn.disabled = !ready || st.busy;
  el.dilBtn.disabled = !ready || st.busy || st.dilution >= 100;
  el.finishRow.hidden = !(st.paper != null || st.probeIn);
  el.phase.textContent = !st.sol ? '1 · Choix de la solution'
    : st.dilution > 1 ? `2 · Solution diluée ${st.dilution} fois` : '2 · Mesures';
}

/* --- papier --- */
function dipPaper() {
  if (!st.sol || st.busy) return;
  st.busy = true;
  updateButtons();
  const pH = pHOf(st.sol, st.dilution);
  stripGrp.visible = true;
  paperMat.color.setHex(0xf3d400);
  stripGrp.position.set(0.028, 0.34, 0.022);
  tween(0.7, (k) => { stripGrp.position.y = 0.34 - 0.29 * ease(k); }, () => {
    tween(0.7, (k) => { stripGrp.position.y = 0.05 + 0.29 * ease(k); }, () => {
      // lecture : le papier donne une teinte, donc une valeur arrondie au demi-point
      const raw = Math.round((pH + (Math.random() * 2 - 1) * 0.28) * 2) / 2;
      const val = Math.max(1, Math.min(14, raw));
      st.paper = { pH: val, color: pHPaperColor(pH) };
      paperMat.color.setHex(st.paper.color);
      // la bandelette usagée est posée sur la paillasse, à côté du bécher
      tween(0.5, (k) => {
        stripGrp.position.set(0.028 + 0.072 * ease(k), 0.34 - 0.322 * ease(k), 0.022 + 0.05 * ease(k));
        stripGrp.rotation.z = 0.12 + 1.1 * ease(k);
        stripGrp.rotation.x = -1.25 * ease(k);
      });
      el.paper.innerHTML = `≈ ${fmt(val, 1)}<small> ±0,5</small>`;
      st.log.push({ what: 'Papier pH', v: val, d: st.dilution });
      st.busy = false;
      updateButtons();
      chrome.toast(`Le papier prend la teinte du pH ${fmt(val, 1)}. Lecture à ±0,5 près.`, true);
    });
  });
}

/* --- électrode --- */
function dipProbe() {
  if (!st.sol || st.busy) return;
  st.busy = true;
  updateButtons();
  const down = !st.probeIn;
  tween(0.9, (k) => {
    lab.probe.position.y = down ? 0.105 * (1 - ease(k)) : 0.105 * ease(k);
  }, () => {
    st.probeIn = down;
    st.busy = false;
    if (down) {
      st.meter.value = pHOf(st.sol, st.dilution);   // l'électrode plonge : elle part de la vraie valeur
      st.meter.setTarget(pHOf(st.sol, st.dilution));
      chrome.toast('Électrode dans la solution : lis la valeur sur l\'appareil.', true);
    } else {
      st.log.push({ what: 'pH-mètre', v: st.meter.read(), d: st.dilution });
      chrome.toast('Électrode retirée.');
    }
    updateButtons();
  });
}

/* --- dilution --- */
function dilute() {
  if (!st.sol || st.busy || st.dilution >= 100) return;
  st.busy = true;
  if (st.probeIn) {
    st.probeIn = false;
    lab.probe.position.y = 0.105;
    st.log.push({ what: 'pH-mètre', v: st.meter.read(), d: st.dilution });
  }
  updateButtons();
  chrome.toast('On prélève 10 mL et on complète à 100 mL avec de l\'eau.');
  tween(0.7, (k) => { st.vol = 100 - 90 * ease(k); lab.setBeakerVolume(st.vol, 100); }, () => {
    st.dilution *= 10;
    st.paper = null;
    stripGrp.visible = false;
    paperMat.color.setHex(0xf3d400);
    el.paper.textContent = '—';
    tween(1.1, (k) => { st.vol = 10 + 90 * ease(k); lab.setBeakerVolume(st.vol, 100); }, () => {
      st.busy = false;
      st.meter.reset();
      st.meter.value = pHOf(st.sol, st.dilution);
      updateButtons();
      chrome.toast(`Solution diluée ${st.dilution} fois. Refais les deux mesures.`, true);
    });
  });
}

el.paperBtn.addEventListener('click', dipPaper);
el.probeBtn.addEventListener('click', dipProbe);
el.dilBtn.addEventListener('click', dilute);
document.getElementById('btnReset').addEventListener('click', resetAll);
el.finish.addEventListener('click', openResult);
document.getElementById('btnData').addEventListener('click', openData);
document.getElementById('btnHelp').addEventListener('click', openHelp);

function resetAll() {
  tweens.length = 0;
  st.sol = null; st.dilution = 1; st.vol = 0; st.paper = null; st.probeIn = false;
  st.log = []; st.busy = false; st.meter.reset(); st.meter.value = 7;
  document.querySelectorAll('#solutions .pick').forEach((x) => x.classList.remove('on'));
  lab.probe.position.y = 0.105;
  lab.setBeakerVolume(0, 100);
  stripGrp.visible = false;
  el.paper.textContent = '—';
  el.ph.textContent = '—';
  el.mark.hidden = true;
  updateButtons();
}

function openResult() {
  const s = st.sol;
  if (!s) return;
  const pH = pHOf(s, st.dilution);
  const h3o = Math.pow(10, -pH);
  const rows = st.log.map((r) => `<tr><td>${r.what}</td><td>${fmt(r.v, 2)}</td><td>×${r.d}</td></tr>`).join('');
  const dil = st.dilution;
  const initial = pHOf(s, 1);
  chrome.sheet('Conclure', `
    <p>Solution : <b>${s.name}</b> (${s.sub}).</p>
    <table><thead><tr><th>Mesure</th><th>pH</th><th>Dilution</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Le lien avec les ions</h3>
    <p>pH = ${fmt(pH, 2)} donc <span class="note">[H₃O⁺] = 10<sup>−pH</sup> = ${h3o.toExponential(1).replace('.', ',')} mol/L</span>.
    Plus la solution est acide, plus [H₃O⁺] est grande et plus le pH est petit.</p>
    ${dil > 1 ? `<h3>Ce que la dilution a changé</h3>
      <p>Diluée ${dil} fois, la même solution passe de pH ${fmt(initial, 2)} à pH ${fmt(pH, 2)},
      soit <b>${fmt(pH - initial, 2)} unité</b>. ${s.kind === 'weak'
        ? 'Pour un acide faible, la dilution ne fait pas monter le pH d\'une unité entière : une partie des ions H₃O⁺ est reformée par l\'acide non dissocié.'
        : 'Pour un acide fort, diluer 10 fois fait monter le pH d\'exactement une unité : [H₃O⁺] est divisée par 10.'}</p>` : ''}
    <h3>Les deux instruments</h3>
    <p>Le papier donne une <b>teinte</b>, donc une valeur à ±0,5 près : il suffit pour dire acide, neutre ou basique.
    Le pH-mètre donne 0,01 près, mais il faut l'étalonner et le laisser se stabiliser.</p>`);
}

function openData() {
  chrome.sheet('Mesures relevées', st.log.length
    ? `<table><thead><tr><th>Mesure</th><th>pH</th><th>Dilution</th></tr></thead><tbody>
       ${st.log.map((r) => `<tr><td>${r.what}</td><td>${fmt(r.v, 2)}</td><td>×${r.d}</td></tr>`).join('')}
       </tbody></table>`
    : '<p>Aucune mesure pour l\'instant.</p>');
}

function openHelp() {
  chrome.sheet('Comment ça marche', `
    <p>Tu choisis une solution, tu mesures son pH au papier puis au pH-mètre,
    puis tu la dilues 10 fois et tu recommences.</p>
    <h3>Ce qui est calculé</h3>
    <p>Le pH vient du même bilan de charges que le dosage : pour un acide fort,
    pH = −log C ; pour un acide faible, l'acide ne se dissocie qu'en partie, donc
    le pH est plus élevé que −log C. Le papier ne calcule rien : il donne une teinte,
    que l'app l'arrondit au demi-point comme une vraie bandelette.</p>
    <h3>La dilution</h3>
    <p>On prélève 10 mL et on complète à 100 mL : la concentration est divisée par 10.
    Pour un acide fort, pH augmente de 1. Pour un acide faible, moins : la dilution
    déplace l'équilibre et libère de nouveaux ions H₃O⁺.</p>`);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
let sampleAt = 0;

function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;

  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);
  updateTweens(dt);

  if (st.probeIn && st.sol) {
    st.meter.setTarget(pHOf(st.sol, st.dilution));
  }
  st.meter.update(dt);

  if (now > sampleAt) {
    sampleAt = now + 130;
    if (st.probeIn) {
      const v = st.meter.read();
      el.ph.innerHTML = fmt(v);
      lab.drawScreen(v.toFixed(2));
      el.mark.hidden = false;
      el.mark.style.left = `${((v - 1) / 12) * 100}%`;
      el.mark.dataset.v = fmt(v, 1);
    } else if (st.sol && st.paper) {
      el.mark.hidden = false;
      el.mark.style.left = `${((st.paper.pH - 1) / 12) * 100}%`;
      el.mark.dataset.v = '≈ ' + fmt(st.paper.pH, 1);
    }
  }

  el.vol.innerHTML = `${Math.round(st.vol)}<small> mL</small>`;
  if (q.fpsOn && now > (frame._fpsAt || 0)) {
    frame._fpsAt = now + 250;
    q.setPerf(q.emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, q.emaMs)) + ' im/s', true);
  }

  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}

window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

buildStrip();
lab.drawScreen('—');
updateButtons();
requestAnimationFrame(frame);

window.__edulabo = {
  st, stage, q, chooseSolution, dipPaper, dipProbe, dilute, resetAll, openResult,
  solutions: SOLUTIONS, get lab() { return lab; },
  pick: (i) => { const b = document.querySelectorAll('#solutions .pick')[i]; b.click(); },
  fast: flushTweens,
  settle: () => { st.meter.value = st.meter.target; },
};
