/* EduLabo — dosage conductimétrique (2BAC PC/SM).
   Même banc, même verrerie, même geste que le dosage pH-métrique : seule
   l'instrumentation change. La conductivité sort d'un calcul de concentrations
   ioniques, la courbe ne contient que les points réellement relevés. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildLab, LAB } from './lab.js';
import { conductivity, ConductivityMeter, conductiEquivalence } from './chemistry.js';
import { Plot, createChrome, makeQuality, fmt, stepsPanel } from './expkit.js';

const Ca = 0.10, Va = 10.0, Cb = 0.10;   // mêmes valeurs qu'au dosage pH-métrique
const BURETTE_MAX = 25.0;
const DROP_VOLUME = 0.05;

/* ---------------- état de l'expérience ---------------- */
class Conducti {
  constructor() { this.reset(); }

  reset() {
    this.phase = 'setup';
    this.steps = [false, false, false, false];
    this.vAdded = 0;
    this.vMixed = 0;
    this.flow = 0;
    this.rate = 0.5;
    this.points = [];
    this.eq = null;
    this.stir = 1;
    this.lastRecorded = -1;
    this.meter = new ConductivityMeter();
    this.meter.setTarget(conductivity(Ca, Va, Cb, 0));
    this.meter.value = this.meter.target;
    this.warnedFast = false;
  }

  get sigma() { return conductivity(Ca, Va, Cb, this.vMixed); }
  get burette() { return Math.max(0, BURETTE_MAX - this.vAdded); }
  get mixTau() { return this.stir > 0.6 ? 0.18 : this.stir > 0.2 ? 1.0 : 8; }

  completeStep(i) {
    if (this.phase !== 'setup' || this.steps[i]) return false;
    this.steps[i] = true;
    if (this.steps.every(Boolean)) {
      this.phase = 'titrate';
      this.points.push([0, this.meter.read()]);
      this.lastRecorded = 0;
    }
    return true;
  }

  setRate(r) { this.rate = r; if (this.flow > 0) this.flow = r; }
  openValve() { if (this.phase === 'titrate') this.flow = this.rate; }
  closeValve() { this.flow = 0; }

  update(dt) {
    const ev = { drop: 0, recorded: false, equivalence: false, empty: false };
    if (this.phase !== 'titrate') return ev;

    if (this.flow > 0 && this.burette > 0) {
      const before = this.vAdded;
      this.vAdded = Math.min(BURETTE_MAX, this.vAdded + this.flow * dt);
      ev.drop = Math.floor(this.vAdded / DROP_VOLUME) - Math.floor(before / DROP_VOLUME);
      const step = Math.floor(this.vAdded / DROP_VOLUME);
      if (step > Math.floor(this.lastRecorded / DROP_VOLUME)) {
        this.points.push([+this.vAdded.toFixed(3), this.meter.read()]);
        this.lastRecorded = this.vAdded;
        ev.recorded = true;
      }
      if (this.burette <= 0) { this.flow = 0; ev.empty = true; }
    }

    this.vMixed += (this.vAdded - this.vMixed) * (1 - Math.exp(-dt / this.mixTau));
    this.meter.setTarget(this.sigma);
    this.meter.update(dt);

    // on réajuste à chaque point : la première estimation, faite trop tôt,
    // se recale quand la remontée s'allonge. Rien n'est figé.
    const found = conductiEquivalence(this.points);
    if (found) { if (!this.eq) ev.equivalence = true; this.eq = found; }
    return ev;
  }

  reading() { return this.meter.read(); }

  result() {
    const ve = this.eq ? this.eq.volume : null;
    return {
      ve,
      ca: ve != null ? (Cb * ve) / Va : null,
      caTheo: Ca,
      veTheo: (Ca * Va) / Cb,
      ecart: ve != null ? (((Cb * ve) / Va - Ca) / Ca) * 100 : null,
      sInit: conductivity(Ca, Va, Cb, 0),
      sEq: conductivity(Ca, Va, Cb, (Ca * Va) / Cb),
    };
  }
}

/* ---------------- scène ---------------- */
const canvas = document.getElementById('gl');
const exp = new Conducti();
const chrome = createChrome();
const plot = new Plot(document.getElementById('plot'));
plot.config({ xMin: 0, xMax: 25, yMin: 0, yMax: 40, xStep: 5, yStep: 5, xLabel: 'V (mL)', yLabel: '', color: '#0b6b4a', yFmt: (v) => String(Math.round(v)) });

let lab = buildLab({ high: false, instrument: 'conducti', clearLiquid: true });
let pouring = false;
let stirOn = false;
const stage = createStage(canvas, onTap);
stage.scene.add(lab.root);

const q = makeQuality({ stage, chrome, onRebuild: (high) => rebuildLab(high) });

function rebuildLab(high) {
  stage.scene.remove(lab.root);
  lab.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  lab = buildLab({ high, instrument: 'conducti', clearLiquid: true });
  stage.scene.add(lab.root);
  lab.probe.position.y = exp.steps[1] ? 0 : 0.075;
  lab.pipette.visible = false;
  lab.setBuretteFraction(exp.burette / BURETTE_MAX);
  lab.setBeakerVolume((exp.steps[0] ? Va : 0) + exp.vAdded);
  lab.setLiquidColor(0xcfe4ff, 0.28);
  lab.setTitrantLabel(['NaOH', '0,10 mol/L']);
  stirOn = !!exp.steps[3];
  lab.drawScreen(exp.reading().toFixed(2), 'mS/cm');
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
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/* ---------------- montage ---------------- */
const STEP_LABELS = [
  'Pipetter 10,0 mL d\'acide chlorhydrique et les verser dans le bécher',
  'Plonger la cellule conductimétrique dans la solution',
  'Remplir la burette de soude jusqu\'à la graduation 0',
  'Mettre l\'agitation magnétique en route',
];

function doStep(i) {
  if (exp.phase !== 'setup' || exp.steps[i]) return;
  if (i === 0) {
    lab.pipette.visible = true;
    lab.pipette.position.set(0.03, 0.36, 0.02);
    lab.pipette.rotation.z = 0;
    tween(0.55, (k) => { lab.pipette.position.y = 0.36 - 0.13 * ease(k); }, () => {
      tween(0.9, (k) => { lab.pipette.rotation.z = -0.45 * ease(k); lab.setBeakerVolume(Va * ease(k)); }, () => {
        tween(0.4, (k) => { lab.pipette.position.y = 0.23 + 0.2 * ease(k); }, () => { lab.pipette.visible = false; });
        exp.completeStep(0); refreshSteps();
      });
    });
  } else if (i === 1) {
    tween(0.9, (k) => { lab.probe.position.y = 0.075 * (1 - ease(k)); }, () => { exp.completeStep(1); refreshSteps(); });
  } else if (i === 2) {
    tween(1.4, (k) => { lab.setBuretteFraction(ease(k)); }, () => { exp.completeStep(2); refreshSteps(); });
  } else if (i === 3) {
    stirOn = true; exp.completeStep(3); refreshSteps();
    chrome.toast('Poste prêt. Ouvre le robinet et verse doucement.', true);
  }
}

function setPour(on) {
  if (exp.phase !== 'titrate') return;
  pouring = on;
  if (on) exp.openValve(); else exp.closeValve();
}

function onTap(nx, ny) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx * 2 - 1, -(ny * 2 - 1)), stage.camera);
  if (ray.intersectObjects([lab.knob, lab.root], true).length) setPour(!pouring);
}

/* ---------------- gouttes ---------------- */
function spawnDrop() {
  const d = lab.drops.find((x) => !x.userData.active);
  if (!d) return;
  d.userData.active = true;
  d.userData.v = 0.45;
  d.visible = true;
  d.position.set(LAB.buretteX, LAB.tipY - 0.012, 0);
}
function spawnRipple(y) {
  const r = lab.ripples.find((x) => !x.visible);
  if (!r) return;
  r.visible = true;
  r.position.set(LAB.buretteX, y + 0.001, 0);
  r.scale.setScalar(1);
  r.material.opacity = 0.5;
}
function updateDrops(dt) {
  const surfY = lab.surfaceY();
  for (const d of lab.drops) {
    if (!d.userData.active) continue;
    d.userData.v += 2.4 * dt;
    d.position.y -= d.userData.v * dt;
    if (d.position.y <= surfY) { d.userData.active = false; d.visible = false; spawnRipple(surfY); }
  }
  for (const r of lab.ripples) {
    if (!r.visible) continue;
    r.scale.x += dt * 5; r.scale.y += dt * 5;
    r.material.opacity -= dt * 1.5;
    if (r.material.opacity <= 0) r.visible = false;
  }
  const fast = exp.flow > 1.2 && exp.burette > 0;
  lab.stream.visible = fast;
  if (fast) {
    const len = Math.max(0.01, LAB.tipY - 0.012 - surfY);
    lab.stream.scale.y = len;
    lab.stream.position.set(LAB.buretteX, surfY + len / 2, 0);
  }
}

/* ---------------- interface ---------------- */
const el = {
  steps: document.getElementById('steps'),
  phase: document.getElementById('phaseChip'),
  s: document.getElementById('sRead'),
  v: document.getElementById('vRead'),
  b: document.getElementById('bRead'),
  setup: document.getElementById('setupPanel'),
  wrap: document.querySelector('.curveWrap'),
  pourRow: document.getElementById('pourRow'),
  pour: document.getElementById('btnPour'),
  pourLabel: document.getElementById('pourLabel'),
  finishRow: document.getElementById('finishRow'),
  finish: document.getElementById('btnFinish'),
  tapHint: document.getElementById('tapHint'),
  badge: document.getElementById('curveBadge'),
};

function refreshSteps() { stepsPanel(el.steps, STEP_LABELS, exp.steps, doStep); }

el.pour.addEventListener('pointerdown', (e) => { e.preventDefault(); setPour(true); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => el.pour.addEventListener(t, () => setPour(false)));
document.querySelectorAll('#speeds .chip').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#speeds .chip').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    exp.setRate(parseFloat(b.dataset.rate));
  });
});
document.getElementById('btnReset').addEventListener('click', () => resetAll());
document.getElementById('btnFinish').addEventListener('click', () => openResult());
document.getElementById('btnData').addEventListener('click', openData);
document.getElementById('btnHelp').addEventListener('click', openHelp);

function openResult() {
  const r = exp.result();
  if (r.ve == null) {
    chrome.sheet('Exploitation', `<p>Il faut d'abord franchir l'équivalence : verse au moins
      jusqu'à 12 mL pour que les deux droites se croisent.</p>`);
    return;
  }
  const ok = Math.abs(r.ecart) < 6;
  chrome.sheet('Exploitation', `
    <div class="kv"><span>Volume équivalent (croisement)</span><b>V<sub>E</sub> = ${fmt(r.ve)} mL</b></div>
    <div class="kv"><span>Concentration retrouvée</span><b>C<sub>A</sub> = ${fmt(r.ca, 3)} mol/L</b></div>
    <div class="kv"><span>Valeur attendue</span><b>${fmt(r.caTheo, 3)} mol/L</b></div>
    <div class="kv"><span>Écart</span><b style="color:${ok ? '#0b6b4a' : '#a1650f'}">${r.ecart > 0 ? '+' : ''}${fmt(r.ecart, 1)} %</b></div>
    <h3>Par le calcul</h3>
    <p class="note">C<sub>A</sub> = C<sub>B</sub> × V<sub>E</sub> / V<sub>A</sub> =
    ${fmt(Cb, 2)} × ${fmt(r.ve)} / ${fmt(Va, 1)} = ${fmt(r.ca, 3)} mol/L.</p>
    <h3>Ce que montre la courbe</h3>
    <p>Avant l'équivalence, les ions H₃O⁺ disparaissent et sont remplacés par des ions Na⁺,
    bien moins conducteurs : la conductivité <b>baisse</b>. Après, on ajoute des ions
    Na⁺ et OH⁻ sans en retirer : elle <b>remonte</b>. Le minimum n'est pas exactement
    l'équivalence, c'est le <b>croisement des deux droites</b> qui la donne.</p>
    <div class="kv"><span>σ au départ (acide seul)</span><b>${fmt(r.sInit, 1)} mS/cm</b></div>
    <div class="kv"><span>σ à l'équivalence</span><b>${fmt(r.sEq, 1)} mS/cm</b></div>`);
}

function openData() {
  const rows = exp.points.map(([v, s], i) =>
    `<tr><td>${i + 1}</td><td>${fmt(v)}</td><td>${fmt(s, 2)}</td></tr>`).join('');
  chrome.sheet('Mesures relevées', exp.points.length
    ? `<p class="note">${exp.points.length} points, un par goutte versée.</p>
       <table><thead><tr><th>n°</th><th>V (mL)</th><th>σ (mS/cm)</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p>Aucune mesure pour l'instant.</p>`);
}

function openHelp() {
  chrome.sheet('Comment ça marche', `
    <p>Tu verses de la soude dans l'acide chlorhydrique et tu suis la conductivité
    au lieu du pH. La courbe <b>σ = f(V)</b> se construit avec les points que tu relèves.</p>
    <h3>Ce qui est calculé</h3>
    <p>À chaque goutte, les concentrations de H₃O⁺, OH⁻, Na⁺ et Cl⁻ sortent du même bilan
    que le pH, puis <span class="note">σ = Σ λᵢ·Cᵢ</span> avec les conductivités molaires
    ioniques de tables (λ(H⁺) = 35,0 ; λ(OH⁻) = 19,8 ; λ(Na⁺) = 5,0 ; λ(Cl⁻) = 7,6 en
    mS·m²/mol).</p>
    <h3>Pourquoi deux droites</h3>
    <p>Avant V<sub>E</sub> : on remplace H₃O⁺ par Na⁺, donc σ baisse. Après : on ajoute
    Na⁺ et OH⁻, donc σ remonte. L'intersection des deux droites donne V<sub>E</sub>,
    puis C<sub>A</sub> = C<sub>B</sub>·V<sub>E</sub>/V<sub>A</sub>.</p>
    <h3>Le geste</h3>
    <p>Maintiens « Ouvrir le robinet ». Si tu verses trop vite, le conductimètre n'a pas
    le temps de suivre (il lui faut environ une demi-seconde) et la courbe s'arrondit
    autour du minimum : c'est exactement ce qui se passe au laboratoire.</p>`);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
let sampleAt = 0;
let shown = exp.reading();

function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;

  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);

  updateTweens(dt);
  const ev = exp.update(dt);

  for (let i = 0; i < Math.min(ev.drop, 3); i++) spawnDrop();
  if (ev.drop > 3) spawnDrop();
  updateDrops(dt);

  lab.setBeakerVolume((exp.steps[0] ? Va : 0) + exp.vAdded);
  lab.setBuretteFraction(exp.burette / BURETTE_MAX);
  const knobTarget = exp.flow > 0 ? Math.PI / 2 : 0;
  lab.knob.rotation.z += (knobTarget - lab.knob.rotation.z) * Math.min(1, dt * 14);

  const vk = stirOn ? exp.stir : 0;
  if (stirOn && exp.stir > 0) lab.bar.rotation.y += dt * (14 + 26 * exp.stir);
  lab.vortex.visible = vk > 0.05;
  lab.vortex.scale.setScalar(0.6 + 0.5 * vk);
  lab.vortex.material.opacity = 0.28 + 0.3 * vk;
  lab.plume.material.opacity = 0;

  if (now > sampleAt) {
    sampleAt = now + 140;
    shown = exp.reading();
    lab.drawScreen(shown.toFixed(2), 'mS/cm');
  }

  if (ev.recorded) plot.setPoints(exp.points);
  if (ev.equivalence && exp.eq) plot.setMarkers([{ x: exp.eq.volume, color: 'rgba(11,107,74,0.85)', label: 'V_E' }]);
  if (ev.empty) chrome.toast('Burette vide : remets de la soude pour continuer.');
  if (!exp.warnedFast && exp.flow > 2 && Math.abs(exp.vAdded - 10) < 3) {
    exp.warnedFast = true;
    chrome.toast('Près de l\'équivalence : ralentis, le conductimètre va s\'arrondir.');
  }

  // interface
  const showSetup = exp.phase === 'setup';
  el.setup.hidden = !showSetup;
  el.wrap.hidden = showSetup;
  el.pourRow.hidden = showSetup;
  el.finishRow.hidden = !(exp.phase === 'titrate' && exp.vAdded >= 8);
  el.tapHint.hidden = !(exp.phase === 'titrate' && exp.vAdded === 0);
  el.phase.textContent = exp.phase === 'setup' ? '1 · Montage' : '2 · Dosage';
  el.s.textContent = fmt(shown);
  el.v.innerHTML = `${fmt(exp.vAdded)}<small> mL</small>`;
  el.b.innerHTML = `${fmt(exp.burette)}<small> mL</small>`;
  el.pour.classList.toggle('on', pouring);
  el.pourLabel.textContent = pouring ? 'Refermer le robinet' : 'Ouvrir le robinet';
  if (q.fpsOn && now > (frame._fpsAt || 0)) {
    frame._fpsAt = now + 250;
    q.setPerf(q.emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, q.emaMs)) + ' im/s', true);
  }

  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}

function resetAll() {
  tweens.length = 0;
  pouring = false;
  exp.reset();
  lab.pipette.visible = false;
  lab.pipette.rotation.z = 0;
  lab.probe.position.y = 0.075;
  lab.setBuretteFraction(0);
  lab.setBeakerVolume(0);
  lab.stream.visible = false;
  lab.drops.forEach((d) => { d.userData.active = false; d.visible = false; });
  lab.ripples.forEach((r) => { r.visible = false; });
  plot.setPoints([]);
  plot.setMarkers([]);
  stirOn = false;
  refreshSteps();
}

window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

refreshSteps();
requestAnimationFrame(frame);

window.__edulabo = { exp, stage, plot, doStep, setPour, resetAll, q, openResult, get lab() { return lab; } };
