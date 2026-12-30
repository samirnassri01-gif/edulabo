/* EduLabo — identification des ions (3AC).
   Quatre solutions inconnues, deux réactifs, une seule conclusion possible :
   l'élève doit trouver quel tube contient quel ion. Rien n'est révélé avant. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildIons, TUBE_X, TUBE_Z, TUBE_H } from './lab-ions.js';
import { createChrome, makeQuality, fmt } from './expkit.js';

/* ---------------- les ions et leurs tests ---------------- */
const IONS = [
  {
    id: 'cl', tag: 'Cl⁻', name: 'ion chlorure Cl⁻', color: 0xe8f4ff, op: 0.22,
    agno3: { color: 0xf2f6fa, name: 'précipité blanc' },
    naoh: null,
    eq: 'Ag⁺ + Cl⁻ → AgCl (s)',
  },
  {
    id: 'fe2', tag: 'Fe²⁺', name: 'ion fer II Fe²⁺', color: 0xbfe8cf, op: 0.5,
    agno3: null,
    naoh: { color: 0x4f9e58, name: 'précipité vert' },
    eq: 'Fe²⁺ + 2 HO⁻ → Fe(OH)₂ (s)',
  },
  {
    id: 'fe3', tag: 'Fe³⁺', name: 'ion fer III Fe³⁺', color: 0xf0c060, op: 0.55,
    agno3: null,
    naoh: { color: 0xa5502a, name: 'précipité rouille' },
    eq: 'Fe³⁺ + 3 HO⁻ → Fe(OH)₃ (s)',
  },
  {
    id: 'cu', tag: 'Cu²⁺', name: 'ion cuivre II Cu²⁺', color: 0x4aa8e8, op: 0.6,
    agno3: null,
    naoh: { color: 0x2f86d8, name: 'précipité bleu' },
    eq: 'Cu²⁺ + 2 HO⁻ → Cu(OH)₂ (s)',
  },
];

const REAGENTS = [
  { id: 'agno3', name: 'Nitrate d\'argent', short: 'AgNO₃', x: -0.115 },
  { id: 'naoh', name: 'Soude', short: 'NaOH', x: 0.115 },
];

/* ---------------- état ---------------- */
const st = {
  order: [0, 1, 2, 3],     // tube i contient IONS[order[i]]
  tube: null,
  reagent: null,
  busy: false,
  obs: [[null, null], [null, null], [null, null], [null, null]],   // [tube][0=AgNO3,1=NaOH]
  precip: [0, 0, 0, 0],
};

function shuffle() {
  const a = [0, 1, 2, 3];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  st.order = a;
}

const canvas = document.getElementById('gl');
const chrome = createChrome();
let lab = buildIons({ high: false });
const stage = createStage(canvas, onTap);
stage.scene.add(lab.root);
stage.target.set(0, 0.062, TUBE_Z);
stage.view.radius = 0.40;
stage.view.polar = 1.44;
stage.applyCamera();

const q = makeQuality({ stage, chrome, onRebuild: (high) => rebuildLab(high) });

function rebuildLab(high) {
  stage.scene.remove(lab.root);
  lab.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  lab = buildIons({ high });
  stage.scene.add(lab.root);
  st.order.forEach((ionIdx, i) => {
    const ion = IONS[ionIdx];
    lab.setSolution(i, ion.color, ion.op);
    const which = st.obs[i][0] ? 'agno3' : st.obs[i][1] ? 'naoh' : null;
    const p = which ? ion[which] : null;
    if (p && st.precip[i] > 0) lab.setPrecipitate(i, p.color, st.precip[i]);
  });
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
function flushTweens() { let g = 0; while (tweens.length && g++ < 40) { const tw = tweens.shift(); tw.fn(1); if (tw.done) tw.done(); } }
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/* ---------------- interface ---------------- */
const el = {
  tubes: document.getElementById('tubes'),
  reagents: document.getElementById('reagents'),
  tubeRead: document.getElementById('tubeRead'),
  reagRead: document.getElementById('reagRead'),
  obsRead: document.getElementById('obsRead'),
  finish: document.getElementById('btnFinish'),
};

function buildPicks() {
  el.tubes.innerHTML = '';
  [0, 1, 2, 3].forEach((i) => {
    const b = document.createElement('button');
    b.className = 'pick';
    b.dataset.tube = i;
    b.innerHTML = `<span style="font-size:16px">${i + 1}</span><br><small style="color:var(--dim)">tube</small>`;
    b.addEventListener('click', () => selectTube(i));
    el.tubes.appendChild(b);
  });
  el.reagents.innerHTML = '';
  REAGENTS.forEach((r) => {
    const b = document.createElement('button');
    b.className = 'pick';
    b.dataset.reag = r.id;
    b.innerHTML = `${r.short}<br><small style="color:var(--dim);font-weight:500">${r.name}</small>`;
    b.addEventListener('click', () => selectReagent(r));
    el.reagents.appendChild(b);
  });
}

function selectTube(i) {
  if (st.busy) return;
  st.tube = i;
  document.querySelectorAll('#tubes .pick').forEach((b) => b.classList.toggle('on', +b.dataset.tube === i));
  el.tubeRead.innerHTML = `n° ${i + 1}`;
  updateObs();
}

function selectReagent(r) {
  if (st.busy) return;
  st.reagent = r;
  document.querySelectorAll('#reagents .pick').forEach((b) => b.classList.toggle('on', b.dataset.reag === r.id));
  el.reagRead.textContent = r.short;
  if (st.tube == null) {
    chrome.toast('Choisis d\'abord un tube.');
    return;
  }
  pour(r);
}

function pour(r) {
  const i = st.tube;
  const ion = IONS[st.order[i]];
  const res = ion[r.id];
  st.busy = true;
  lab.placeDropper(i, 0.15);
  lab.dropper.visible = true;
  tween(0.6, (k) => { lab.dropper.position.y = 0.15 - 0.045 * ease(k); }, () => {
    // la goutte tombe dans le tube
    lab.drop.visible = true;
    lab.drop.position.set(TUBE_X[i], 0.103, TUBE_Z);
    tween(0.35, (k) => { lab.drop.position.y = 0.103 - 0.075 * k; }, () => {
      lab.drop.visible = false;
      lab.hideDropper();
      if (!res) {
        st.obs[i][r.id === 'agno3' ? 0 : 1] = 'rien';
        el.obsRead.textContent = 'rien ne se passe';
        st.busy = false;
        updateObs();
        chrome.toast('Rien ne se passe : ce réactif ne décèle pas cet ion.');
        return;
      }
      st.obs[i][r.id === 'agno3' ? 0 : 1] = res.name;
      el.obsRead.textContent = res.name;
      tween(1.6, (k) => {
        st.precip[i] = ease(k);
        lab.setPrecipitate(i, res.color, st.precip[i]);
      }, () => {
        st.busy = false;
        updateObs();
        chrome.toast(`${res.name[0].toUpperCase() + res.name.slice(1)} : la solution contient ${ion.tag}.`, true);
      });
    });
  });
}

/* On n'affiche que le DERNIER test du tube : deux résultats de deux réactifs
   différents empilés se contredisaient à l'écran. Le carnet garde tout. */
function updateObs() {
  if (st.tube == null) { el.obsRead.textContent = '—'; return; }
  const i = st.tube;
  const o = st.obs[i];
  if (o[1]) el.obsRead.textContent = `NaOH : ${o[1]}`;
  else if (o[0]) el.obsRead.textContent = `AgNO₃ : ${o[0]}`;
  else el.obsRead.textContent = 'pas encore testé';
}

function onTap(nx, ny) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx * 2 - 1, -(ny * 2 - 1)), stage.camera);
  const hits = ray.intersectObjects(lab.tubes.map((t) => t.group), true);
  if (!hits.length) return;
  // retrouve le tube touché
  let o = hits[0].object;
  while (o && o.parent && !lab.tubes.some((t) => t.group === o)) o = o.parent;
  const idx = lab.tubes.findIndex((t) => t.group === o);
  if (idx >= 0) selectTube(idx);
}

/* ---------------- feuilles ---------------- */
document.getElementById('btnReset').addEventListener('click', resetAll);
el.finish.addEventListener('click', openResult);
document.getElementById('btnData').addEventListener('click', openCarnet);
document.getElementById('btnHelp').addEventListener('click', openHelp);

function resetAll() {
  tweens.length = 0;
  st.busy = false;
  st.tube = null;
  st.reagent = null;
  st.obs = [[null, null], [null, null], [null, null], [null, null]];
  st.precip = [0, 0, 0, 0];
  shuffle();
  st.order.forEach((ionIdx, i) => {
    const ion = IONS[ionIdx];
    lab.setSolution(i, ion.color, ion.op);
    lab.setPrecipitate(i, 0xffffff, 0);
  });
  lab.hideDropper();
  lab.drop.visible = false;
  document.querySelectorAll('#tubes .pick').forEach((b) => b.classList.remove('on'));
  document.querySelectorAll('#reagents .pick').forEach((b) => b.classList.remove('on'));
  el.tubeRead.textContent = '—';
  el.reagRead.textContent = '—';
  el.obsRead.textContent = '—';
  chrome.toast('Quatre nouvelles solutions. À toi de les identifier.', true);
}

function tableHTML() {
  const rows = [0, 1, 2, 3].map((i) => {
    const a = st.obs[i][0] || '—';
    const n = st.obs[i][1] || '—';
    return `<tr><td><b>Tube ${i + 1}</b></td><td>${a}</td><td>${n}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Tube</th><th>AgNO₃</th><th>NaOH</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function openCarnet() {
  chrome.sheet('Carnet de tests', `<p class="note">Ce que tu as réellement observé, tube par tube.</p>${tableHTML()}`);
}

function openResult() {
  const found = st.obs.map((o) => o.some(Boolean));
  const solved = st.order.map((ionIdx, i) => {
    const ion = IONS[ionIdx];
    const obs = st.obs[i];
    const known = obs[0] === 'précipité blanc' ? 'cl'
      : obs[1] === 'précipité vert' ? 'fe2'
        : obs[1] === 'précipité rouille' ? 'fe3'
          : obs[1] === 'précipité bleu' ? 'cu' : null;
    return { i, ion, known, ok: known === ion.id };
  });
  const rows = solved.map((s) => `<tr><td><b>Tube ${s.i + 1}</b></td>
    <td>${s.ion.name}</td>
    <td>${s.known ? (s.ok ? '✓ juste' : '✗ à revoir') : '<span style="color:#8ea1bf">pas encore identifié</span>'}</td></tr>`).join('');
  const eqs = solved.map((s) => `<div class="kv"><span>Tube ${s.i + 1}</span><b style="font-size:12px">${s.ion.eq}</b></div>`).join('');
  chrome.sheet('Conclure', `
    <p>Tu as testé ${found.filter(Boolean).length} tube(s) sur 4.</p>
    <table><thead><tr><th>Tube</th><th>Contenu réel</th><th>Ta conclusion</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Les tests du programme</h3>
    <p>Le <b>nitrate d'argent</b> décèle l'ion chlorure : un précipité <b>blanc</b> de chlorure d'argent
    qui noircit à la lumière. La <b>soude</b> décèle les ions métalliques par la couleur de leur hydroxyde :
    <b>vert</b> pour Fe²⁺, <b>rouille</b> pour Fe³⁺, <b>bleu</b> pour Cu²⁺.</p>
    <h3>Les équations</h3>
    ${eqs}
    <p class="note">Un tube qui ne donne rien avec un réactif n'est pas vide : c'est le réactif qui ne
    décèle pas cet ion. Il faut les deux tests pour trancher.</p>`);
}

function openHelp() {
  chrome.sheet('Comment ça marche', `
    <p>Quatre tubes numérotés contiennent chacun une solution d'un ion différent : chlorure,
    fer II, fer III ou cuivre II. Tu ne sais pas lequel. Tu disposes de deux réactifs.</p>
    <h3>Le geste</h3>
    <p>Touche un tube, puis un réactif : quelques gouttes tombent dans le tube. Observe ce qui se forme,
    puis note-le. Les couleurs de départ donnent déjà un indice, mais elles ne suffisent pas :
    deux solutions peuvent être pâles.</p>
    <h3>Ce qui est simulé</h3>
    <p>La couleur et la vitesse d'apparition des précipités suivent la chimie réelle
    (AgCl blanc, Fe(OH)₂ vert, Fe(OH)₃ rouille, Cu(OH)₂ bleu). La forme du nuage est une
    image : en réalité le précipité se forme en fines particules qui s'agglomèrent, puis tombent.</p>`);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);
  updateTweens(dt);
  if (q.fpsOn && now > (frame._fpsAt || 0)) {
    frame._fpsAt = now + 250;
    q.setPerf(q.emaMs.toFixed(1) + ' ms · ' + Math.round(1000 / Math.max(1, q.emaMs)) + ' im/s', true);
  }
  stage.render();
  stage.tickPerf(dt);
  requestAnimationFrame(frame);
}

window.addEventListener('error', (e) => { window.__err = String(e.message) + ' @' + e.lineno; });

shuffle();
buildPicks();
st.order.forEach((ionIdx, i) => {
  const ion = IONS[ionIdx];
  lab.setSolution(i, ion.color, ion.op);
});
requestAnimationFrame(frame);

window.__edulabo = {
  st, stage, q, lab: () => lab, selectTube, selectReagent, pour, resetAll, openResult, flushTweens,
  ions: IONS, reagents: REAGENTS, order: () => st.order.slice(),
  test: (tube, reagId) => { selectTube(tube); selectReagent(REAGENTS.find((r) => r.id === reagId)); },
};
