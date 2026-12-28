/* EduLabo — assemblage : boucle de rendu, gestes de montage, versement, courbe. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildLab, LAB } from './lab.js';
import { Experiment, DROP_VOLUME, equation } from './sim.js';
import { CurveView } from './curve.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('gl');
const exp = new Experiment('strong');
let lab = buildLab({ high: false });
const curve = new CurveView(document.getElementById('curve'));

let pouring = false;
let tier = 'light';
let qualityMode = 'auto';
let fpsOn = false;
let probe = { tier: 'light', ms: 0, done: false, n: 0, sum: 0 };
let emaMs = 16.7;
let stepsDirty = true;
let mode = 'strong';

const stage = createStage(canvas, onTap);
stage.scene.add(lab.root);

/* ---------------- niveaux de qualité ---------------- */
function rebuildLab(high) {
  stage.scene.remove(lab.root);
  lab.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  lab = buildLab({ high });
  stage.scene.add(lab.root);
  lab.probe.position.y = exp.steps[1] ? 0 : 0.075;
  lab.pipette.visible = false;
  lab.setBuretteFraction(exp.burette / 25);
  lab.setBeakerVolume((exp.steps[0] ? exp.cfg.Va : 0) + exp.vAdded);
  const col = exp.liquidColor();
  lab.setLiquidColor(col.hex, col.opacity);
  lab.setTitrantLabel([exp.direction === 'base' ? exp.cfg.shortBase : exp.cfg.shortAcid, '0,10 mol/L']);
  stirOn = !!exp.steps[3];
}

function applyTier(t, mode = 'manual') {
  tier = t === 'high' ? 'high' : 'light';
  qualityMode = mode;
  stage.setTier(tier);
  rebuildLab(tier === 'high');
}

function stats() {
  return {
    tier, mode: qualityMode, probeTier: probe.tier, probeMs: probe.ms.toFixed(1),
    ms: emaMs.toFixed(1), fps: Math.round(1000 / Math.max(1, emaMs)), fpsOn,
  };
}

/* ---------------- petites animations ---------------- */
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
let stirOn = false;
let probeDown = false;

function applySetupVisuals() {
  lab.setBeakerVolume(exp.steps[0] ? exp.cfg.Va : 0);
  lab.probe.position.y = exp.steps[1] ? 0 : 0.075;
  lab.setBuretteFraction(exp.steps[2] ? 1 : 0);
  stirOn = !!exp.steps[3];
}

function doStep(i) {
  if (exp.phase !== 'setup' || exp.steps[i]) return;
  if (i === 0) {
    lab.pipette.visible = true;
    lab.pipette.position.set(0.03, 0.36, 0.02);
    lab.pipette.rotation.z = 0;
    tween(0.55, (k) => {
      lab.pipette.position.y = 0.36 - 0.13 * ease(k);
    }, () => {
      tween(0.9, (k) => {
        lab.pipette.rotation.z = -0.45 * ease(k);
        lab.setBeakerVolume(exp.cfg.Va * ease(k));
      }, () => {
        tween(0.4, (k) => {
          lab.pipette.position.y = 0.23 + 0.2 * ease(k);
          lab.pipette.material && (lab.pipette.material.opacity = 1 - k);
        }, () => { lab.pipette.visible = false; });
        exp.completeSetup(0); stepsDirty = true;
      });
    });
  } else if (i === 1) {
    tween(0.9, (k) => { lab.probe.position.y = 0.075 * (1 - ease(k)); },
      () => { probeDown = true; exp.completeSetup(1); stepsDirty = true; });
  } else if (i === 2) {
    tween(1.4, (k) => { lab.setBuretteFraction(ease(k)); },
      () => { exp.completeSetup(2); stepsDirty = true; });
  } else if (i === 3) {
    stirOn = true;
    exp.completeSetup(3); stepsDirty = true;
    curve.setPoints(exp.points);
    ui.toast('Poste prêt. Ouvre le robinet pour verser la soude.', true);
  }
  if (exp.phase === 'titrate') stepsDirty = true;
}

/* ---------------- versement ---------------- */
function setPour(on) {
  if (exp.phase !== 'titrate') return;
  pouring = on;
  if (on) exp.openValve(); else exp.closeValve();
}

function onTap(nx, ny) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx * 2 - 1, -(ny * 2 - 1)), stage.camera);
  const hits = ray.intersectObjects([lab.knob, lab.root], true);
  if (hits.length) {
    // un tap sur le robinet ouvre / ferme le débit
    setPour(!pouring);
  }
}

/* ---------------- gouttes et jet ---------------- */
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
    if (d.position.y <= surfY) {
      d.userData.active = false;
      d.visible = false;
      spawnRipple(surfY);
    }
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
const ui = createUI({
  exp, curve,
  actions: {
    step: doStep,
    rate: (r) => exp.setRate(r),
    pour: setPour,
    reset: () => resetAll(),
    mode: () => {
      mode = mode === 'strong' ? 'weak' : 'strong';
      exp.setMode(mode);
      resetAll(true);
      ui.toast(mode === 'strong'
        ? 'Parcours acide fort : le saut est net, pH = 7 à l\'équivalence.'
        : 'Parcours acide faible : le saut est moins net, pH > 7 à l\'équivalence.', true);
    },
    finish: () => { exp.phase = 'done'; ui.openSheet('result'); },
    readVe: (v) => { exp.studentVe = v; curve.setCursor(v); },
    flip: () => {
      exp.setDirection(exp.direction === 'base' ? 'acid' : 'base');
      resetAll();
      lab.setTitrantLabel([exp.direction === 'base' ? exp.cfg.shortBase : exp.cfg.shortAcid, '0,10 mol/L']);
      ui.toast(exp.direction === 'base'
        ? 'Sens inversé : la soude est versée sur l\'acide.'
        : 'Sens inversé : l\'acide est versé sur la soude.', true);
    },
    stats,
    setQuality: (q) => {
      if (q === 'auto') applyTier(probe.done ? probe.tier : 'light', 'auto');
      else applyTier(q, q);
    },
    toggleFps: () => { fpsOn = !fpsOn; if (!fpsOn) ui.setPerf('', false); },
    stir: () => {
      if (exp.phase !== 'titrate' || !exp.steps[3]) return;
      exp.setStir(exp.stir > 0.6 ? 0.5 : exp.stir > 0.2 ? 0 : 1);
    },
  },
});

function resetAll(keepMode = false) {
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
  lab.setLiquidColor(0xa8d4ff, 0.42);
  curve.setPoints([]);
  curve.setEquivalence(null);
  curve.setCursor(null);
  curve.setCurrent(0);
  stirOn = false;
  probeDown = false;
  stepsDirty = true;
  ui.refreshSteps(exp);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
let sampleAt = 0;
let shownPH = exp.reading();

function frame(now) {
  window.__frames = (window.__frames || 0) + 1;
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;

  // mesure réelle du temps par image (non plafonnée)
  emaMs = emaMs * 0.9 + raw * 1000 * 0.1;
  if (!probe.done && now > 1200) {
    probe.n++; probe.sum += raw * 1000;
    if (probe.n >= 24 || now > 7200) {
      probe.ms = probe.n ? probe.sum / probe.n : emaMs;
      probe.tier = probe.ms < 20 ? 'high' : 'light';
      probe.done = true;
      applyTier(probe.tier, 'auto');
    }
  }

  updateTweens(dt);
  window.__loopExp = exp;
  const __v0 = exp.vAdded;
  const ev = exp.update(dt);
  window.__dbg = { dt: +dt.toFixed(4), flow: exp.flow, phase: exp.phase, v0: __v0, v1: exp.vAdded, b: exp.burette };

  for (let i = 0; i < Math.min(ev.drop, 3); i++) spawnDrop();
  if (ev.drop > 3) spawnDrop();
  updateDrops(dt);

  // liquide : volume et couleur
  const totalV = (exp.steps[0] ? exp.cfg.Va : 0) + exp.vAdded;
  lab.setBeakerVolume(totalV);
  const col = exp.liquidColor();
  lab.setLiquidColor(col.hex, col.opacity);

  // burette
  lab.setBuretteFraction(exp.burette / 25);
  // robinet : rotation progressive, pas un interrupteur
  const knobTarget = exp.flow > 0 ? Math.PI / 2 : 0;
  lab.knob.rotation.z += (knobTarget - lab.knob.rotation.z) * Math.min(1, dt * 14);

  // agitation : barreau qui tourne, vortex, panache local
  const stirLevel = exp.stir;
  if (stirOn && stirLevel > 0) lab.bar.rotation.y += dt * (14 + 26 * stirLevel);
  const vk = stirOn ? stirLevel : 0;
  lab.vortex.visible = vk > 0.05;
  lab.vortex.scale.setScalar(0.6 + 0.5 * vk);
  lab.vortex.material.opacity = 0.28 + 0.3 * vk;
  // panache : la soude qui vient d'arriver colore localement avant de se mélanger
  const pocket = Math.max(0, exp.vAdded - exp.vMixed);
  const flash = Math.min(1, pocket / 0.25);
  lab.plume.material.opacity = 0.95 * flash;
  lab.plume.material.color.setHex(0xe8106e);
  lab.plume.scale.set(0.9 + flash * 1.1, 0.3 + flash * 0.35, 0.9 + flash * 1.1);

  // pH-mètre : lecture échantillonnée (un appareil ne change pas 60 fois par seconde)
  if (now > sampleAt) {
    sampleAt = now + 120;
    shownPH = exp.reading();
    lab.drawScreen(shownPH.toFixed(2));
  }

  if (ev.recorded) curve.setPoints(exp.points);
  if (ev.equivalence || (!curve.autoVe && exp.eq)) curve.setAutoVe(exp.eq ? exp.eq.volume : null);
  // pas d'annonce automatique de l'équivalence : c'est à l'élève de la lire
  if (ev.empty) ui.toast('Burette vide : remets de la soude pour continuer.');
  if (!ev.equivalence && exp.flow > 1.0 && !exp.warnedFast &&
      Math.abs(exp.vAdded - exp.veTheorique) < 1.6 && exp.vAdded < exp.veTheorique) {
    exp.warnedFast = true;
    ui.toast('Près de l\'équivalence : ralentis, tu vas rater le saut de pH.');
  }
  curve.setCurrent(exp.vAdded);

  const canFinish = exp.phase !== 'setup' && exp.vAdded >= 6;
  const eqTxt = equation(exp.cfg);
  const eqSense = exp.direction === 'base'
    ? `Soude versée sur ${exp.cfg.acid}`
    : `Acide versé sur ${exp.cfg.base}`;
  ui.update({
    pH: shownPH, vAdded: exp.vAdded, burette: exp.burette,
    phase: exp.phase, steps: exp.steps, stepsDirty, pouring,
    canFinish, mode, stir: exp.stir, ve: exp.studentVe,
    direction: exp.direction, eqSense, eqLine: eqTxt.bilan,
  });
  stepsDirty = false;

  if (fpsOn) {
    if (now > (frame._fpsAt || 0)) {
      frame._fpsAt = now + 250;
      ui.setPerf(emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, emaMs)) + ' im/s', true);
    }
  }

  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}
window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

applySetupVisuals();
ui.refreshSteps(exp);
requestAnimationFrame(frame);

// exposition pour la capture automatisée (vidéo / captures d'écran)
window.__edulabo = { exp, stage, curve, doStep, setPour, resetAll, ui, stats, applyTier, get lab() { return lab; }, setMode: (m) => { mode = m; exp.setMode(m); resetAll(); } };
