/* EduLabo — vague 2 : loi d'Ohm (3AC), RC, RL, RLC (2BAC PC/SM).
   Une seule page, quatre montages : ?kind=ohm|rc|rl|rlc.
   Les valeurs affichées viennent des équations du programme, les courbes ne
   contiennent que les points réellement relevés. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildCircuit } from './lab-circuit.js';
import {
  KINDS, R_CHOICES, E_MAX, ohmCurrent, rcVoltage, rcTau,
  rlCurrent, rlTau, rlcVoltage, rlcPeriod, rlcOmega, Meter, linearFit,
} from './circuit.js';
import { Plot, createChrome, makeQuality, fmt } from './expkit.js?v=5';

const params = new URLSearchParams(location.search);
const kindId = KINDS[params.get('kind')] ? params.get('kind') : 'ohm';
const K = KINDS[kindId];

/* ---------------- choix de composants ---------------- */
const CHOICES = {
  ohm: { E: [2, 4, 6, 8, 10], R: R_CHOICES },
  rc: { E: [3, 6, 9], R: [1000, 2200, 4700], C: [100e-6, 470e-6, 1000e-6] },
  rl: { E: [3, 6, 9], R: [10, 47, 100], L: [0.1, 0.5, 1.0] },
  rlc: { E: [3, 6], L: [0.1, 0.5], C: [10e-6, 47e-6], R: [5, 20, 50] },
}[kindId];

const DEF = { rc: { R: 2200, C: 470e-6 }, rl: { R: 10, L: 0.5 }, rlc: { L: 0.5, C: 47e-6, R: 5 } }[kindId] || {};
const st = {
  E: CHOICES.E[0],
  R: DEF.R != null ? DEF.R : CHOICES.R[0],
  C: CHOICES.C ? (DEF.C != null ? DEF.C : CHOICES.C[0]) : null,
  L: CHOICES.L ? (DEF.L != null ? DEF.L : CHOICES.L[0]) : null,
  closed: false,
  t: 0,
  points: [],       // ohm : [I, U] ; transitoires : [t, grandeur]
  // 3AC : bruit de lecture ±0,001 A. 2BAC : ±1 %, la mesure bruitée fait partie de la leçon.
  meterU: new Meter({ resolution: 0.01, noiseAbs: kindId === 'ohm' ? 0.005 : 0.01, noiseRel: 0 }),
  meterI: new Meter({ resolution: 0.001, noiseAbs: kindId === 'ohm' ? 0.001 : 0, noiseRel: kindId === 'ohm' ? 0 : 0.01 }),
  readR: null,
  tau: null,
};

/* ---------------- scène ---------------- */
const canvas = document.getElementById('gl');
const chrome = createChrome();
let lab = buildCircuit({ high: false, kind: kindId });
const stage = createStage(canvas, null);
stage.scene.add(lab.root);
stage.target.set(0, 0.038, 0.005);
stage.view.radius = 0.38;
stage.view.polar = 1.30;
stage.applyCamera();

const q = makeQuality({ stage, chrome, onRebuild: (high) => {
  stage.scene.remove(lab.root);
  lab = buildCircuit({ high, kind: kindId });
  stage.scene.add(lab.root);
  lab.setSwitch(st.closed);
} });

/* ---------------- tracé ---------------- */
const plot = new Plot(document.getElementById('plot'));
function configurePlot() {
  st.xMax = kindId === 'ohm' ? 0.25 : kindId === 'rc' ? 5 : kindId === 'rl' ? 0.3 : 0.15;
  if (kindId === 'ohm') {
    plot.config({ xMin: 0, xMax: 0.25, yMin: 0, yMax: 12, xStep: 0.05, yStep: 2, xLabel: 'I (A)', yLabel: '', color: '#2f6bff', xFmt: (v) => v.toFixed(2).replace('.', ','), yFmt: (v) => String(Math.round(v)) });
  } else if (kindId === 'rc') {
    plot.config({ xMin: 0, xMax: 5, yMin: 0, yMax: st.E <= 3 ? 4 : st.E <= 6 ? 7 : 10, xStep: 1, yStep: st.E <= 3 ? 1 : 2, xLabel: 't (s)', yLabel: '', color: '#2f6bff', xFmt: (v) => v.toFixed(1).replace('.', ','), yFmt: (v) => String(Math.round(v)) });
  } else if (kindId === 'rl') {
    plot.config({ xMin: 0, xMax: 0.3, yMin: 0, yMax: 0.4, xStep: 0.05, yStep: 0.1, xLabel: 't (s)', yLabel: '', color: '#a1650f', xFmt: (v) => v.toFixed(2).replace('.', ','), yFmt: (v) => v.toFixed(1).replace('.', ',') });
  } else {
    plot.config({ xMin: 0, xMax: 0.15, yMin: -4, yMax: 4, xStep: 0.05, yStep: 1, xLabel: 't (s)', yLabel: '', color: '#2f6bff', xFmt: (v) => v.toFixed(2).replace('.', ','), yFmt: (v) => String(Math.round(v)) });
  }
}
configurePlot();

/* ---------------- grandeurs ---------------- */
function value(t) {
  switch (kindId) {
    case 'ohm': return { U: st.E, I: ohmCurrent(st.E, st.R) };
    case 'rc': return { U: rcVoltage(st.E, st.R, st.C, t), I: (st.E / st.R) * Math.exp(-t / (st.R * st.C)) };
    case 'rl': return { U: st.E, I: rlCurrent(st.E, st.R, st.L, t) };
    default: return { U: rlcVoltage(st.E, st.L, st.C, st.R, t), I: 0 };
  }
}

/* ---------------- interface ---------------- */
const el = {
  title: document.getElementById('title'), subtitle: document.getElementById('subtitle'),
  phase: document.getElementById('phaseChip'),
  g1k: document.getElementById('g1k'), g1: document.getElementById('g1'),
  g2k: document.getElementById('g2k'), g2: document.getElementById('g2'),
  g3: document.getElementById('g3'), g3k: document.getElementById('g3k'),
  measNote: document.getElementById('measNote'),
  pickE: document.getElementById('pickE'), pickR: document.getElementById('pickR'),
  pickC: document.getElementById('pickC'), pickL: document.getElementById('pickL'),
  rowR: document.getElementById('rowR'), rowC: document.getElementById('rowC'), rowL: document.getElementById('rowL'),
  sw: document.getElementById('btnSwitch'), swLabel: document.getElementById('swLabel'),
  measure: document.getElementById('btnMeasure'), finishRow: document.getElementById('finishRow'),
  finish: document.getElementById('btnFinish'), badge: document.getElementById('curveBadge'),
  eqSense: document.getElementById('eqSense'), eqLine: document.getElementById('eqLine'),
};

el.title.textContent = K.title;
el.subtitle.textContent = `${K.level} · ${K.sub}`;
if (el.measNote) {
  el.measNote.textContent = kindId === 'ohm'
    ? 'Palier 3AC · lecture à ±0,001 A près'
    : 'Palier 2BAC · lecture bruitée à ±1 % : l\'incertitude de mesure fait partie de la leçon';
}
el.badge.textContent = kindId === 'ohm' ? 'U en V · I en A' : kindId === 'rl' ? 'i en A · t en s' : 'u en V · t en s';
el.eqSense.textContent = `${K.title} · ${K.level}`;
el.eqLine.textContent = K.sub;

function chips(host, values, current, onPick, fmtFn) {
  host.innerHTML = '';
  values.forEach((v) => {
    const b = document.createElement('button');
    b.className = 'pick' + (v === current ? ' on' : '');
    b.textContent = fmtFn(v);
    b.addEventListener('click', () => onPick(v, host));
    host.appendChild(b);
  });
}

const fmtR = (v) => (v >= 1000 ? `${(v / 1000).toString().replace('.', ',')} kΩ` : `${v} Ω`);
const fmtC = (v) => `${(v * 1e6).toFixed(0)} µF`;
const fmtL = (v) => `${v.toString().replace('.', ',')} H`;

function buildParams() {
  chips(el.pickE, CHOICES.E, st.E, (v) => { st.E = v; buildParams(); if (kindId !== 'ohm') reset(); }, (v) => `${v} V`);
  chips(el.pickR, CHOICES.R, st.R, (v) => { st.R = v; buildParams(); reset(); }, fmtR);
  if (CHOICES.C) chips(el.pickC, CHOICES.C, st.C, (v) => { st.C = v; buildParams(); reset(); }, fmtC);
  else el.rowC.hidden = true;
  if (CHOICES.L) chips(el.pickL, CHOICES.L, st.L, (v) => { st.L = v; buildParams(); reset(); }, fmtL);
  else el.rowL.hidden = true;
}

function reset() {
  configurePlot();
  st.closed = false; st.frozen = false; st.t = 0; st.points = []; st.tau = null; st._k = 0; st.readR = null;
  st.meterU.reset(); st.meterI.reset();
  lab.setSwitch(false);
  lab.setVolt('—'); lab.setAmp('—');
  plot.setPoints([]); plot.setMarkers([]);
  el.swLabel.textContent = kindId === 'ohm' ? 'Mettre sous tension' : 'Fermer l\'interrupteur';
  el.finishRow.hidden = true;
  el.phase.textContent = kindId === 'ohm' ? '1 · Montage' : '1 · Montage';
  el.g1.textContent = '—'; el.g2.textContent = '—';
  el.g3.innerHTML = kindId === 'ohm' ? '—' : '0,0<small> s</small>';
  el.g3k.textContent = kindId === 'ohm' ? 'Résistance lue' : 'Temps';
}

el.sw.addEventListener('click', () => {
  st.closed = !st.closed;
  st.frozen = false;
  lab.setSwitch(st.closed);
  if (st.closed) {
    st.t = 0; st.points = [];
    if (kindId !== 'ohm') st.points.push([0, +(kindId === 'rl' ? 0 : st.E).toFixed(4)]);
    plot.setPoints([]); plot.setMarkers([]);
    el.swLabel.textContent = kindId === 'ohm' ? 'Couper' : 'Ouvrir l\'interrupteur';
    el.phase.textContent = kindId === 'ohm' ? '2 · Mesures' : '2 · Enregistrement';
    if (kindId !== 'ohm') chrome.toast('Interrupteur fermé : la courbe s\'enregistre.', true);
  } else {
    el.swLabel.textContent = kindId === 'ohm' ? 'Mettre sous tension' : 'Fermer l\'interrupteur';
    if (st.points.length >= 2) el.finishRow.hidden = false;
  }
});

el.measure.addEventListener('click', () => {
  if (!st.closed) { chrome.toast('Ferme d\'abord l\'interrupteur.'); return; }
  if (kindId === 'ohm') {
    // on relève sur le régime établi : l'affichage, le message et le point tracé disent la même chose
    const vv = value(st.t);
    st.meterU.value = vv.U;
    st.meterI.value = vv.I;
    const I = st.meterI.read(), U = st.meterU.read();
    if (I <= 0.0005) { chrome.toast('Intensité trop faible pour être lue.'); return; }
    st.points.push([I, U]);
    plot.setPoints(st.points);
    el.finishRow.hidden = st.points.length < 2;
    chrome.toast(`Point relevé : U = ${fmt(U)} V, I = ${fmt(I, 3)} A.`, true);
  } else {
    el.finishRow.hidden = false;
    chrome.toast('Utilise « Exploiter » pour lire la constante de temps sur la courbe.');
  }
});

document.getElementById('btnReset').addEventListener('click', reset);
el.finish.addEventListener('click', openResult);
document.getElementById('btnData').addEventListener('click', openData);
document.getElementById('btnHelp').addEventListener('click', openHelp);

/* ---------------- exploitation ---------------- */
function measuredTau() {
  // constante de temps lue sur la courbe : 63 % de la valeur finale
  if (!st.points.length) return null;
  const target = kindId === 'rc' ? 0.632 * st.E : 0.632 * (st.E / st.R);
  for (let i = 1; i < st.points.length; i++) {
    const [t0, v0] = st.points[i - 1], [t1, v1] = st.points[i];
    if ((v0 - target) * (v1 - target) <= 0) {
      const k = (target - v0) / ((v1 - v0) || 1e-9);
      return t0 + k * (t1 - t0);
    }
  }
  return null;
}

function measuredPeriod() {
  if (kindId !== 'rlc' || st.points.length < 8) return null;
  const zeros = [];
  for (let i = 1; i < st.points.length; i++) {
    const [t0, v0] = st.points[i - 1], [t1, v1] = st.points[i];
    if (v0 * v1 < 0) zeros.push(t0 + (v1 - 0) / ((v1 - v0) || 1e-9) * 0);
  }
  if (zeros.length < 3) return null;
  return (zeros[zeros.length - 1] - zeros[0]) / (zeros.length - 1);
}

function openResult() {
  if (kindId === 'ohm') {
    const fit = linearFit(st.points);
    const ok = fit && fit.a > 0;
    chrome.sheet('Exploiter', `
      <p>${st.points.length} couple(s) tension / intensité relevés.</p>
      ${fit ? `<div class="kv"><span>Pente de la droite</span><b>R = ${fmt(fit.a, 1)} Ω</b></div>
      <div class="kv"><span>Valeur du résistor</span><b>${fmt(st.R, 0)} Ω</b></div>
      <div class="kv"><span>Écart</span><b style="color:${Math.abs(fit.a - st.R) / st.R < 0.05 ? '#0b6b4a' : '#a1650f'}">${fmt(((fit.a - st.R) / st.R) * 100, 1)} %</b></div>
      <p class="note">U = R × I : la droite passe par l'origine. Sa pente, c'est la résistance.</p>`
      : '<p>Il faut au moins deux points pour tracer la droite.</p>'}`);
  } else if (kindId === 'rc' || kindId === 'rl') {
    const tauM = measuredTau();
    const tauT = kindId === 'rc' ? rcTau(st.R, st.C) : rlTau(st.R, st.L);
    chrome.sheet('Exploiter', `
      <div class="kv"><span>Constante de temps lue (63 %)</span><b>τ = ${fmt(tauM, 3)} s</b></div>
      <div class="kv"><span>Valeur attendue</span><b>${fmt(tauT, 3)} s</b></div>
      ${kindId === 'rc'
        ? `<p class="note">τ = R × C = ${fmt(st.R, 0)} × ${(st.C * 1e6).toFixed(0)}·10⁻⁶ = ${fmt(tauT, 3)} s.</p>`
        : `<p class="note">τ = L / R = ${fmt(st.L, 2)} / ${fmt(st.R, 0)} = ${fmt(tauT, 3)} s.</p>`}
      <p>Au bout de 5τ, le régime permanent est atteint à mieux que 1 %.</p>`);
  } else {
    const T = measuredPeriod();
    const Tt = rlcPeriod(st.L, st.C, st.R);
    const { periodic, w0, alpha } = rlcOmega(st.L, st.C, st.R);
    chrome.sheet('Exploiter', `
      <div class="kv"><span>Pseudo-période lue</span><b>T = ${fmt(T, 4)} s</b></div>
      <div class="kv"><span>Période propre attendue</span><b>T₀ = ${fmt(Tt, 4)} s</b></div>
      <div class="kv"><span>Amortissement α = R/2L</span><b>${fmt(alpha, 1)} s⁻¹</b></div>
      <div class="kv"><span>Pulsation propre ω₀</span><b>${fmt(w0, 0)} rad/s</b></div>
      <p class="note">${periodic
        ? 'Régime pseudo-périodique : la pseudo-période est proche de T₀ = 2π√(LC).'
        : 'Régime apériodique : l\'amortissement est trop fort, il n\'y a plus d\'oscillation.'}</p>`);
  }
}

function openData() {
  const rows = st.points.map(([x, y], i) => kindId === 'ohm'
    ? `<tr><td>${i + 1}</td><td>${fmt(x, 3)}</td><td>${fmt(y)}</td></tr>`
    : `<tr><td>${i + 1}</td><td>${fmt(x, 3)}</td><td>${fmt(y, 3)}</td></tr>`).join('');
  chrome.sheet('Mesures relevées', st.points.length
    ? `<table><thead><tr><th>n°</th><th>${kindId === 'ohm' ? 'I (A)' : 't (s)'}</th><th>${kindId === 'ohm' ? 'U (V)' : 'valeur'}</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p>Aucune mesure pour l\'instant.</p>');
}

function openHelp() {
  const help = {
    ohm: `<h3>Le geste</h3><p>Choisis une tension E, ferme l'interrupteur, puis relève un point : tu lis U au voltmètre et I à l'ampèremètre. Change la tension et recommence.</p>
      <h3>Ce qui est calculé</h3><p>I = E / R. Les appareils ont une résolution finie (0,01 V et 0,001 A) et une petite dérive : deux mesures de la même tension ne donnent pas exactement le même point.</p>
      <h3>La loi</h3><p>U = R × I. La droite passe par l'origine, sa pente est la résistance.</p>`,
    rc: `<h3>Le geste</h3><p>Choisis R et C, ferme l'interrupteur : le condensateur se charge. La courbe u_C(t) s'enregistre.</p>
      <h3>Ce qui est calculé</h3><p>u_C(t) = E(1 − e^(−t/τ)) avec τ = RC. Le condensateur ne se charge pas instantanément : c'est la résistance qui limite le courant.</p>
      <h3>La lecture</h3><p>Au bout d'une constante de temps, la tension atteint 63 % de sa valeur finale. Cinq τ et c'est fini à 1 % près.</p>`,
    rl: `<h3>Le geste</h3><p>Choisis R et L, ferme l'interrupteur : le courant s'établit progressivement, freiné par la bobine.</p>
      <h3>Ce qui est calculé</h3><p>i(t) = (E/R)(1 − e^(−t/τ)) avec τ = L/R. La bobine s'oppose à la variation du courant.</p>
      <h3>La lecture</h3><p>Même règle que pour le condensateur : 63 % du courant final au bout de τ.</p>`,
    rlc: `<h3>Le geste</h3><p>Le condensateur est chargé, puis lâché dans la bobine : la tension oscille et s'amortit.</p>
      <h3>Ce qui est calculé</h3><p>u(t) = E·e^(−αt)·cos(ωt), avec α = R/2L et ω = √(1/LC − α²). Si l'amortissement dépasse la pulsation propre, le régime devient apériodique : l'app le dit au lieu de dessiner une fausse sinusoïde.</p>
      <h3>La lecture</h3><p>La pseudo-période mesurée est proche de T₀ = 2π√(LC).</p>`,
  }[kindId];
  chrome.sheet('Comment ça marche', help);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
let acc = 0, sampleAt = 0;

function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);

  if (st.closed && !st.frozen) {
    acc += dt;
    const h = 1 / 1000;                 // pas de calcul : 1 ms
    const every = kindId === 'rlc' ? 1 : 8;   // un point tous les 1 ou 8 ms
    while (acc > h) {
      st.t += h;
      acc -= h;
      if (kindId !== 'ohm') {
        st._k = (st._k || 0) + 1;
        if (st._k % every === 0 && st.t <= st.xMax) {
          const v = value(st.t);
          st.points.push([+st.t.toFixed(4), +(kindId === 'rl' ? v.I : v.U).toFixed(4)]);
          if (st.points.length > 1700) st.points.splice(1, 200);
        }
      }
    }
    const v = value(st.t);
    // interrupteur ouvert : aucune grandeur dans le circuit
    st.meterU.setTarget(st.closed ? v.U : 0);
    st.meterI.setTarget(st.closed ? v.I : 0);
  }
  st.meterU.update(dt); st.meterI.update(dt);

  if (now > sampleAt) {
    sampleAt = now + 130;
    const u = st.meterU.read(), i = Math.max(0, st.meterI.read());
    if (kindId === 'ohm') {
      el.g1k.textContent = 'Tension'; el.g1.innerHTML = `${fmt(u)}<small> V</small>`;
      el.g2k.textContent = 'Intensité'; el.g2.innerHTML = `${fmt(i, 3)}<small> A</small>`;
      lab.setVolt(u.toFixed(2)); lab.setAmp(i.toFixed(3));
    } else if (kindId === 'rl') {
      el.g1k.textContent = 'Tension E'; el.g1.innerHTML = `${fmt(st.E)}<small> V</small>`;
      el.g2k.textContent = 'Intensité'; el.g2.innerHTML = `${fmt(i, 3)}<small> A</small>`;
      lab.setVolt(st.E.toFixed(2)); lab.setAmp(i.toFixed(3));
    } else {
      el.g1k.textContent = 'Tension u_C'; el.g1.innerHTML = `${fmt(u)}<small> V</small>`;
      el.g2k.textContent = kindId === 'rc' ? 'Intensité' : 'Amortissement';
      el.g2.innerHTML = kindId === 'rc' ? `${fmt(i, 4)}<small> A</small>` : `${fmt(rlcOmega(st.L, st.C, st.R).alpha, 0)}<small> s⁻¹</small>`;
      lab.setVolt(u.toFixed(2)); lab.setAmp(kindId === 'rc' ? i.toFixed(3) : '—');
    }
    if (kindId === 'ohm') {
      el.g3k.textContent = 'Résistance lue';
      if (st.closed && i > 0.004) st.readR = u / i;
      el.g3.innerHTML = st.closed && st.readR ? `${fmt(st.readR, 0)}<small> Ω</small>` : '—';
    } else {
      el.g3.innerHTML = `${fmt(st.t, 2)}<small> s</small>`;
    }
    if (kindId !== 'ohm' && st.closed) {
      plot.setPoints(st.points);
    }
  }

  if (q.fpsOn && now > (frame._fpsAt || 0)) {
    frame._fpsAt = now + 250;
    q.setPerf(q.emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, q.emaMs)) + ' im/s', true);
  }
  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}

window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

buildParams();
reset();
requestAnimationFrame(frame);

window.__edulabo = {
  st, stage, q, plot, kindId, K, reset, openResult,
  toggle: () => el.sw.click(),
  settle: () => { const v = value(st.t); st.meterU.value = st.meterU.target = v.U; st.meterI.value = st.meterI.target = v.I; },
  measure: () => el.measure.click(),
  run: (sec) => { // avance le temps pour les captures, puis fige l'image
    if (!st.closed) el.sw.click();
    const h = 1 / 1000;
    const every = kindId === 'rlc' ? 1 : 8;
    let k = 0;
    for (let i = 0; i < sec * 1000; i++) {
      st.t += h;
      if (kindId !== 'ohm' && (++k % every === 0) && st.t <= st.xMax) {
        const v = value(st.t);
        st.points.push([+st.t.toFixed(4), +(kindId === 'rl' ? v.I : v.U).toFixed(4)]);
      }
    }
    st.frozen = true;
    st.meterU.value = st.meterU.target = value(st.t).U;
    st.meterI.value = st.meterI.target = value(st.t).I;
    if (kindId !== 'ohm') plot.setPoints(st.points);
  },
  pick: (key, v) => {
    const host = { E: el.pickE, R: el.pickR, C: el.pickC, L: el.pickL }[key];
    [...host.children].forEach((b) => {
      if (b.textContent === v) b.click();
    });
  },
};
