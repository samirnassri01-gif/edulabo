/* EduLabo — vague 3 : chute libre, projectile, pendule simple (2BAC PC / SM).
   Une seule page, trois dispositifs : ?kind=chute|projectile|pendule.
   Une seule chronophase par expérience. Les valeurs affichées sortent du même
   instant que le point tracé : pas de chiffre qui contredit la courbe. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildMech } from './lab-mech.js';
import {
  G, MECH_KINDS, CHOICES, chuteTime, chuteSpeed, chuteHeight, chuteVelocity,
  projectilePoint, projectileFlightTime, projectileRange, projectileApex,
  pendulumPeriod, pendulumAngle, pendulumSpeed,
} from './mechanics.js';
import { Plot, createChrome, makeQuality, fmt } from './expkit.js?v=6';

const params = new URLSearchParams(location.search);
const kindId = MECH_KINDS[params.get('kind')] ? params.get('kind') : 'chute';
const K = MECH_KINDS[kindId];

/* ralenti : une chute de 0,64 s est invisible en temps réel */
const SLOW = { chute: 0.12, projectile: 0.22, pendule: 1 }[kindId];

const st = {
  h0: 1, v0: 10, alpha: 45, y0: 0, L: 1, theta0: 10,
  t: 0,
  running: false,
  done: false,
  points: [],
  result: null,
};

/* ---------------- scène ---------------- */
const canvas = document.getElementById('gl');
const chrome = createChrome();
let lab = buildMech({ high: false, kind: kindId });
const stage = createStage(canvas, null);
stage.scene.add(lab.root);
stage.target.set(0, kindId === 'chute' ? 0.23 : kindId === 'pendule' ? 0.21 : 0.10, 0.005);
stage.view.radius = kindId === 'chute' ? 0.95 : kindId === 'projectile' ? 0.62 : 0.72;
stage.view.polar = 1.30;
stage.applyCamera();

const q = makeQuality({ stage, chrome, onRebuild: (high) => {
  stage.scene.remove(lab.root);
  lab = buildMech({ high, kind: kindId });
  stage.scene.add(lab.root);
  applyScene();
} });

/* ---------------- tracé ---------------- */
const plot = new Plot(document.getElementById('plot'));
function configurePlot() {
  if (kindId === 'chute') {
    const T0 = chuteTime(st.h0);
    plot.config({
      xMin: 0, xMax: Math.ceil(T0 * 10) / 10, yMin: 0, yMax: st.h0,
      xStep: 0.1, yStep: st.h0 / 4, xLabel: 't (s)', yLabel: '',
      color: '#2f6bff',
      xFmt: (v) => v.toFixed(1).replace('.', ','), yFmt: (v) => v.toFixed(2).replace('.', ','),
    });
  } else if (kindId === 'projectile') {
    const R = projectileRange(st.v0, st.alpha, st.y0);
    const A = projectileApex(st.v0, st.alpha, st.y0);
    const yMax = Math.max(1, Math.ceil(A.y));
    plot.config({
      xMin: 0, xMax: Math.ceil(R / 5) * 5, yMin: 0, yMax,
      xStep: Math.max(1, Math.round(Math.ceil(R / 5) * 5 / 5)), yStep: Math.max(1, Math.round(yMax / 4)),
      xLabel: 'x (m)', yLabel: '', color: '#2f6bff',
      xFmt: (v) => String(Math.round(v)), yFmt: (v) => String(Math.round(v)),
    });
  } else {
    const T0 = pendulumPeriod(st.L);
    plot.config({
      xMin: 0, xMax: Math.ceil(2 * T0 * 10) / 10, yMin: -st.theta0, yMax: st.theta0,
      xStep: 0.5, yStep: st.theta0 / 2, xLabel: 't (s)', yLabel: '', color: '#2f6bff',
      xFmt: (v) => v.toFixed(1).replace('.', ','), yFmt: (v) => v.toFixed(0),
    });
  }
}
configurePlot();

/* ---------------- grandeurs à l'instant t ---------------- */
function sample(t) {
  if (kindId === 'chute') {
    const tEnd = chuteTime(st.h0);
    const tc = Math.min(t, tEnd);
    return { t: tc, h: chuteHeight(st.h0, tc), v: Math.min(chuteVelocity(tc), chuteSpeed(st.h0)), y: chuteHeight(st.h0, tc), end: t >= tEnd };
  }
  if (kindId === 'projectile') {
    const tf = projectileFlightTime(st.v0, st.alpha, st.y0);
    const tc = Math.min(t, tf);
    const p = projectilePoint(st.v0, st.alpha, st.y0, tc);
    return { t: tc, x: p.x, y: Math.max(0, p.y), v: Math.hypot(p.vx, p.vy), end: t >= tf };
  }
  const T0 = pendulumPeriod(st.L);
  const tc = Math.min(t, 2 * T0);
  const a = pendulumAngle(st.theta0, st.L, tc);
  const v = st.theta0 * (Math.PI / 180) * Math.sqrt(G * st.L) * Math.abs(Math.sin(Math.sqrt(G / st.L) * tc));
  return { t: tc, theta: a, v, y: a, end: t >= 2 * T0 };
}

function applyScene() {
  if (kindId === 'chute') lab.setBall(st.h0);
  else if (kindId === 'projectile') { lab.setAngle(st.alpha); lab.setBall(0, 0); }
  else { lab.setLength(st.L); lab.setAngle(st.theta0); }
}

/* ---------------- interface ---------------- */
const el = {
  title: document.getElementById('title'), subtitle: document.getElementById('subtitle'),
  phase: document.getElementById('phaseChip'),
  g1k: document.getElementById('g1k'), g1: document.getElementById('g1'),
  g2k: document.getElementById('g2k'), g2: document.getElementById('g2'),
  g3k: document.getElementById('g3k'), g3: document.getElementById('g3'),
  note: document.getElementById('measNote'),
  rowA: document.getElementById('rowA'), rowB: document.getElementById('rowB'), rowC: document.getElementById('rowC'),
  labA: document.getElementById('labA'), labB: document.getElementById('labB'), labC: document.getElementById('labC'),
  pickA: document.getElementById('pickA'), pickB: document.getElementById('pickB'), pickC: document.getElementById('pickC'),
  sw: document.getElementById('btnSwitch'), swLabel: document.getElementById('swLabel'),
  finishRow: document.getElementById('finishRow'), finish: document.getElementById('btnFinish'),
  badge: document.getElementById('curveBadge'),
  eqSense: document.getElementById('eqSense'), eqLine: document.getElementById('eqLine'),
  reset: document.getElementById('btnReset'), data: document.getElementById('btnData'),
};

el.title.textContent = K.title;
el.subtitle.textContent = `${K.level} · ${K.sub}`;
el.eqSense.textContent = `${K.title} · ${K.level}`;
el.eqLine.textContent = K.sub;
el.badge.hidden = true;
el.note.textContent = kindId === 'chute'
  ? 'Chronophase unique, ralentie ×0,12 : une chute de 0,64 s ne se voit pas à l\'œil nu.'
  : kindId === 'projectile'
    ? 'Chronophase unique, ralentie ×0,22. Les repères au sol sont en mètres réels.'
    : 'Chronophase unique sur deux périodes. Petites oscillations : θ₀ ≤ 20°, l\'écart de période reste sous 1 %.';

function chips(host, values, current, onPick, fmtFn) {
  host.innerHTML = '';
  values.forEach((v) => {
    const b = document.createElement('button');
    b.className = 'pick' + (v === current ? ' on' : '');
    b.textContent = fmtFn(v);
    b.addEventListener('click', () => onPick(v));
    host.appendChild(b);
  });
}

const nf = (v, d = 1) => fmt(v, d);

function buildParams() {
  if (kindId === 'chute') {
    el.labA.textContent = 'h₀';
    chips(el.pickA, CHOICES.chute.h0, st.h0, (v) => { st.h0 = v; buildParams(); reset(); }, (v) => `${nf(v, 1)} m`);
    el.rowB.hidden = true; el.rowC.hidden = true;
  } else if (kindId === 'projectile') {
    el.labA.textContent = 'v₀';
    chips(el.pickA, CHOICES.projectile.v0, st.v0, (v) => { st.v0 = v; buildParams(); reset(); }, (v) => `${v} m/s`);
    el.labB.textContent = 'α';
    chips(el.pickB, CHOICES.projectile.alpha, st.alpha, (v) => { st.alpha = v; buildParams(); reset(); }, (v) => `${v}°`);
    el.labC.textContent = 'y₀';
    chips(el.pickC, CHOICES.projectile.y0, st.y0, (v) => { st.y0 = v; buildParams(); reset(); }, (v) => `${v} m`);
    el.rowC.hidden = false;
  } else {
    el.labA.textContent = 'L';
    chips(el.pickA, CHOICES.pendule.L, st.L, (v) => { st.L = v; buildParams(); reset(); }, (v) => `${nf(v, 1)} m`);
    el.labB.textContent = 'θ₀';
    chips(el.pickB, CHOICES.pendule.theta0, st.theta0, (v) => { st.theta0 = v; buildParams(); reset(); }, (v) => `${v}°`);
    el.rowC.hidden = true;
  }
}

/* ---------------- chronophase ---------------- */
function reset() {
  st.t = 0; st.running = false; st.done = false; st.points = []; st.result = null;
  configurePlot();
  plot.setPoints([]);
  applyScene();
  el.swLabel.textContent = kindId === 'chute' ? 'Lâcher la bille' : kindId === 'projectile' ? 'Tirer' : 'Lâcher le pendule';
  el.phase.textContent = '1 · Montage';
  el.finishRow.hidden = true;
  el.g1.textContent = '—'; el.g2.textContent = '—'; el.g3.innerHTML = '0,00<small> s</small>';
  if (kindId === 'chute') {
    el.g1k.textContent = 'Hauteur h'; el.g2k.textContent = 'Vitesse v';
  } else if (kindId === 'projectile') {
    el.g1k.textContent = 'Hauteur y'; el.g2k.textContent = 'Vitesse v';
  } else {
    el.g1k.textContent = 'Angle θ'; el.g2k.textContent = 'Vitesse v';
  }
}

function start() {
  if (st.running) return;
  if (st.done) reset();
  st.running = true;
  st.t = 0; st.points = [];
  el.phase.textContent = '2 · Chronophase';
  el.swLabel.textContent = 'En cours…';
}

el.sw.addEventListener('click', start);
el.reset.addEventListener('click', reset);

el.finish.addEventListener('click', () => { if (st.result) openResult(); });

/* ---------------- résultats ---------------- */
function openResult() {
  const r = st.result || {};
  const rows = (pairs) => pairs.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  if (kindId === 'chute') {
    const tt = chuteTime(st.h0), vt = chuteSpeed(st.h0);
    chrome.sheet('Chute libre — exploitation',
      `${rows([
        ['Hauteur de chute', `${nf(st.h0, 1)} m`],
        ['Durée mesurée', `${nf(r.t, 3)} s`],
        ['Durée calculée √(2h/g)', `${nf(tt, 3)} s`],
        ['Vitesse à l\'arrivée mesurée', `${nf(r.v, 2)} m·s⁻¹`],
        ['Vitesse calculée √(2gh)', `${nf(vt, 2)} m·s⁻¹`],
      ])}
      <p class="note">La hauteur tombe comme t² : la courbe h(t) est une parabole. Sa pente à l'arrivée, c'est la vitesse.</p>`);
  } else if (kindId === 'projectile') {
    const R = projectileRange(st.v0, st.alpha, st.y0);
    const A = projectileApex(st.v0, st.alpha, st.y0);
    chrome.sheet('Projectile — exploitation',
      `${rows([
        ['Vitesse initiale', `${st.v0} m·s⁻¹ à ${st.alpha}°`],
        ['Portée mesurée', `${nf(r.x, 2)} m`],
        ['Portée calculée', `${nf(R, 2)} m`],
        ['Hauteur maximale', `${nf(A.y, 2)} m`],
        ['Durée du vol', `${nf(r.t, 2)} s`],
      ])}
      <p class="note">Le mouvement se décompose en deux : horizontal uniforme, vertical uniformément varié. La portée est maximale pour 45°.</p>`);
  } else {
    const T0 = pendulumPeriod(st.L);
    chrome.sheet('Pendule simple — exploitation',
      `${rows([
        ['Longueur L', `${nf(st.L, 2)} m`],
        ['Amplitude θ₀', `${st.theta0}°`],
        ['Période mesurée', `${nf(r.T, 3)} s`],
        ['Période calculée 2π√(L/g)', `${nf(T0, 3)} s`],
        ['Écart relatif', `${nf(Math.abs(r.T - T0) / T0 * 100, 2)} %`],
      ])}
      <p class="note">La période ne dépend ni de la masse ni de l'amplitude (aux petites oscillations) : seulement de la longueur.</p>`);
  }
}

function openData() {
  const head = kindId === 'projectile' ? ['x (m)', 'y (m)'] : ['t (s)', kindId === 'chute' ? 'h (m)' : 'θ (°)'];
  const rows = st.points.map(([x, y], i) => `<tr><td>${i + 1}</td><td>${nf(x, 3)}</td><td>${nf(y, 3)}</td></tr>`).join('');
  chrome.sheet('Points enregistrés', st.points.length
    ? `<table><thead><tr><th>n°</th><th>${head[0]}</th><th>${head[1]}</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p>Aucun point pour l\'instant : lance la chronophase.</p>');
}

function openHelp() {
  const help = {
    chute: `<h3>Le geste</h3><p>Choisis la hauteur, lâche la bille sans vitesse initiale. La chronophase enregistre h(t) jusqu'à la cellule de détection.</p>
      <h3>Ce qui est calculé</h3><p>h(t) = h₀ − ½gt² et v(t) = gt, avec g = 9,81 m·s⁻². La bille tombe de plus en plus vite : la courbe est une parabole.</p>
      <h3>La lecture</h3><p>La durée de chute vaut √(2h₀/g) et la vitesse d'arrivée √(2gh₀). Doubler la hauteur multiplie la durée par 1,41, pas par 2.</p>`,
    projectile: `<h3>Le geste</h3><p>Choisis la vitesse initiale, l'angle et la hauteur de tir, puis tire. La bille suit sa trajectoire et retombe sur la cible.</p>
      <h3>Ce qui est calculé</h3><p>x(t) = v₀cosα·t et y(t) = y₀ + v₀sinα·t − ½gt². On trace y en fonction de x : une parabole.</p>
      <h3>La lecture</h3><p>À hauteur nulle, la portée vaut v₀²sin(2α)/g : elle est maximale pour 45°.</p>`,
    pendule: `<h3>Le geste</h3><p>Choisis la longueur et l'amplitude, lâche la masse sans vitesse. Deux périodes s'enregistrent.</p>
      <h3>Ce qui est calculé</h3><p>θ(t) = θ₀cos(2πt/T₀) avec T₀ = 2π√(L/g). Le modèle suppose de petites oscillations.</p>
      <h3>La lecture</h3><p>La période mesurée entre deux passages par la verticale est très proche de T₀. La masse n'intervient pas.</p>`,
  }[kindId];
  chrome.sheet('Comment ça marche', help);
}

el.data.addEventListener('click', openData);
document.getElementById('btnHelp').addEventListener('click', openHelp);

/* ---------------- boucle ---------------- */
let last = performance.now();
let acc = 0, sampleAt = 0;

function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);

  if (st.running && !st.done) {
    acc += dt * SLOW;
    while (acc > 1 / 240) {
      acc -= 1 / 240;
      st.t += 1 / 240;
      const s = sample(st.t);
      // un point toutes les 4 ms de temps simulé
      if (!st._k || st.t - st._k >= 0.004) { st._k = st.t; pushPoint(s); }
      if (s.end) { finishRun(s); break; }
    }
  }

  // l'affichage sort du même instant que le dernier point
  if (st.points.length) {
    const s = sample(st.t);
    if (now > sampleAt) {
      sampleAt = now + 90;
      showInstant(s);
    }
    updateScene(s);
  }

  if (q.fpsOn && now > (frame._fpsAt || 0)) {
    frame._fpsAt = now + 250;
    q.setPerf(q.emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, q.emaMs)) + ' im/s', true);
  }
  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}

function pushPoint(s) {
  if (kindId === 'chute') st.points.push([+s.t.toFixed(4), +s.h.toFixed(4)]);
  else if (kindId === 'projectile') st.points.push([+s.x.toFixed(3), +s.y.toFixed(3)]);
  else st.points.push([+s.t.toFixed(4), +s.theta.toFixed(3)]);
  plot.setPoints(st.points);
}

function showInstant(s) {
  if (kindId === 'chute') {
    el.g1.innerHTML = `${nf(s.h, 2)}<small> m</small>`;
    el.g2.innerHTML = `${nf(s.v, 2)}<small> m/s</small>`;
  } else if (kindId === 'projectile') {
    el.g1.innerHTML = `${nf(s.y, 2)}<small> m</small>`;
    el.g2.innerHTML = `${nf(s.v, 1)}<small> m/s</small>`;
  } else {
    el.g1.innerHTML = `${nf(s.theta, 1)}<small> °</small>`;
    el.g2.innerHTML = `${nf(s.v, 2)}<small> m/s</small>`;
  }
  el.g3.innerHTML = `${nf(s.t, 2)}<small> s</small>`;
}

function updateScene(s) {
  if (kindId === 'chute') lab.setBall(s.h);
  else if (kindId === 'projectile') lab.setBall(s.x, s.y);
  else lab.setAngle(s.theta);
}

function finishRun(s) {
  st.running = false; st.done = true;
  el.swLabel.textContent = kindId === 'chute' ? 'Bille arrivée' : kindId === 'projectile' ? 'Tir terminé' : 'Chronophase finie';
  el.phase.textContent = '3 · Exploitation';
  el.finishRow.hidden = false;

  if (kindId === 'chute') {
    st.result = { t: s.t, v: s.v };
    chrome.toast(`Chute en ${nf(s.t, 3)} s, arrivée à ${nf(s.v, 2)} m/s.`, true);
  } else if (kindId === 'projectile') {
    st.result = { x: s.x, t: s.t };
    chrome.toast(`Portée ${nf(s.x, 2)} m, vol ${nf(s.t, 2)} s.`, true);
  } else {
    // période mesurée : moyenne des intervalles entre passages par zéro
    const pts = st.points;
    const zeros = [];
    for (let i = 1; i < pts.length; i++) {
      const [t0, a0] = pts[i - 1], [t1, a1] = pts[i];
      if (a0 === 0 || (a0 < 0) !== (a1 < 0)) {
        const tt = t0 + (t1 - t0) * (a0 / (a0 - a1));
        zeros.push(tt);
      }
    }
    let T = pendulumPeriod(st.L);
    if (zeros.length >= 3) {
      const spans = [];
      for (let i = 2; i < zeros.length; i++) spans.push(zeros[i] - zeros[i - 2]);
      T = spans.reduce((a, b) => a + b, 0) / spans.length;
    }
    st.result = { T };
    chrome.toast(`Période mesurée : ${nf(T, 3)} s.`, true);
  }
}

window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

buildParams();
reset();
requestAnimationFrame(frame);

/* crochets de capture */
window.__edulabo = {
  st, stage, q, plot, kindId, K, reset, openResult,
  toggle: () => el.sw.click(),
  pick: (key, v) => {
    const host = { A: el.pickA, B: el.pickB, C: el.pickC }[key];
    if (!host) return;
    [...host.children].forEach((b) => { if (b.textContent === v) b.click(); });
  },
  run: (sec) => {           // avance la chronophase pour les captures
    if (!st.running) start();
    const end = Math.min(sec, 60);
    for (let i = 0; i < end * 240; i++) {
      st.t += 1 / 240;
      const s = sample(st.t);
      if (!st._k || st.t - st._k >= 0.004) { st._k = st.t; pushPoint(s); }
      if (s.end) { finishRun(s); break; }
    }
    if (!st.done) { st.running = false; showInstant(sample(st.t)); updateScene(sample(st.t)); }
    return { n: st.points.length, t: +st.t.toFixed(3) };
  },
};
