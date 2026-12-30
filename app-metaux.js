/* EduLabo — action de l'acide chlorhydrique sur les métaux (3AC).
   Le dégagement de dihydrogène n'est pas une animation : il sort de la quantité
   de métal réellement consommée, avec la bonne stœchiométrie et Vm = 24 L/mol. */

import * as THREE from './three.module.min.js';
import { createStage } from './scene.js';
import { buildBench } from './lab-bench.js';
import { createChrome, makeQuality, fmt } from './expkit.js';

const C_ACID = 0.5;          // mol/L
const V_ACID = 100;          // mL dans le bécher
const VM = 24;               // L/mol à 25 °C, valeur des manuels marocains

const METALS = {
  zn: { tag: 'Zn', name: 'Zinc', M: 65.4, n: 2, k: 0.55, color: 0xb9c2cb, mass: 0.20, tint: 0xe6f2ff },
  fe: { tag: 'Fe', name: 'Fer', M: 55.8, n: 2, k: 0.30, color: 0x8f959c, mass: 0.20, tint: 0xc6e6cf },
  al: { tag: 'Al', name: 'Aluminium', M: 27.0, n: 3, k: 0.16, color: 0xc9ced6, mass: 0.10, tint: 0xe6f2ff },
  cu: { tag: 'Cu', name: 'Cuivre', M: 63.5, n: 2, k: 0, color: 0xc07a3e, mass: 0.20, tint: 0xe6f2ff },
};

/* ---------------- état ---------------- */
const st = {
  metal: null,
  dipped: false,
  m: 0, m0: 0,
  nH2: 0,          // mol
  t: 0,
  done: false,
  log: [],
};

const canvas = document.getElementById('gl');
const chrome = createChrome();
const { root, M, shadow } = buildBench({ high: false });
const stage = createStage(canvas, null);
stage.scene.add(root);
stage.target.set(0, 0.098, 0.004);
stage.view.radius = 0.46;
stage.view.polar = 1.40;
stage.applyCamera();

/* ---------------- décor ---------------- */
const beakerY = 0.018, beakerH = 0.095, beakerR = 0.035;
let glassMat = M.glass, glassEdge = M.glassEdge;

let beaker, liquid, liquidMat, surf, strip, stripMat, bubbles = [], splint, flame, flash;

function buildScene(high) {
  // vide l'ancien
  while (root.children.length) {
    const c = root.children.pop();
    c.traverse && c.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.material && o.material.map) o.material.map.dispose();
      if (o.material && o.material.dispose) o.material.dispose();
    });
    root.remove(c);
  }
  const fresh = buildBench({ high });
  while (fresh.root.children.length) root.add(fresh.root.children[0]);
  glassMat = fresh.M.glass; glassEdge = fresh.M.glassEdge;
  const MM = fresh.M;
  shadow(0.13, 0.13, 0, 0.01, 0.9);

  // agitateur + bécher
  const stirrer = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.018, 0.072),
    new THREE.MeshStandardMaterial({ color: 0x3b4a60, roughness: 0.45, metalness: 0.35 }));
  stirrer.position.set(0, 0.009, 0);
  root.add(stirrer);

  beaker = new THREE.Group();
  beaker.position.set(0, beakerY, 0);
  root.add(beaker);
  const S = high ? 2 : 1;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(beakerR, beakerR, beakerH, 26 * S, 1, true), glassMat);
  wall.position.y = beakerH / 2;
  beaker.add(wall);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(beakerR, 26 * S), glassMat);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.001;
  beaker.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(beakerR, 0.0013, 6, 26 * S), glassEdge);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = beakerH;
  beaker.add(rim);

  liquidMat = new THREE.MeshStandardMaterial({
    color: 0xd6ecff, transparent: true, opacity: 0.4, roughness: 0.05, envMapIntensity: 1.4,
  });
  liquid = new THREE.Mesh(new THREE.CylinderGeometry(beakerR - 0.0015, beakerR - 0.0015, 1, 26 * S, 1, true), liquidMat);
  beaker.add(liquid);
  surf = new THREE.Mesh(new THREE.CircleGeometry(beakerR - 0.0015, 26 * S),
    new THREE.MeshStandardMaterial({ color: 0xdcecff, transparent: true, opacity: 0.42, roughness: 0.3, metalness: 0.04, envMapIntensity: 1.1 }));
  surf.rotation.x = -Math.PI / 2;
  beaker.add(surf);
  setLiquidLevel(V_ACID);

  // lame de métal
  stripMat = new THREE.MeshStandardMaterial({ color: 0xb9c2cb, roughness: 0.35, metalness: 0.8, envMapIntensity: 1.3 });
  strip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.003), stripMat);
  strip.position.set(0.010, 0.16, 0.004);
  strip.rotation.z = -0.12;
  strip.visible = false;
  root.add(strip);

  // bulles
  bubbles = [];
  const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, roughness: 0.1, envMapIntensity: 2.2 });
  for (let i = 0; i < 34; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0024 + Math.random() * 0.0022, 6, 5), bMat);
    b.visible = false;
    b.userData = { y: 0, v: 0, x: 0, z: 0 };
    root.add(b);
    bubbles.push(b);
  }

  // bûchette et flamme pour le test du gaz
  splint = new THREE.Group();
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.09, 6),
    new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.85 }));
  wood.position.y = 0.045;
  splint.add(wood);
  flame = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.018, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.95 }));
  flame.position.y = 0.098;
  splint.add(flame);
  splint.position.set(0.14, 0.06, 0.02);
  splint.rotation.z = -0.9;
  splint.visible = false;
  root.add(splint);

  flash = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0 }));
  flash.position.set(0, beakerY + beakerH + 0.01, 0);
  root.add(flash);
}

function setLiquidLevel(vmL) {
  const h = 0.006 + (vmL / 150) * (beakerH - 0.02);
  liquid.scale.y = h;
  liquid.position.y = 0.002 + h / 2;
  surf.position.y = 0.002 + h;
}

buildScene(false);

const q = makeQuality({ stage, chrome, onRebuild: (high) => { buildScene(high); refreshVisuals(); } });

function refreshVisuals() {
  if (st.metal) {
    stripMat.color.setHex(METALS[st.metal].color);
    strip.visible = st.dipped;
    const f = st.m0 > 0 ? Math.max(0.06, st.m / st.m0) : 1;
    strip.scale.y = f;
    strip.position.y = 0.030 + 0.030 * f;   // bas de la lame à 0,030 m : toujours dans le liquide
  }
  const met = st.metal ? METALS[st.metal] : null;
  if (met && st.nH2 > 0) liquidMat.color.setHex(met.tint);
}

/* ---------------- simulation ---------------- */
function rate() {
  if (!st.dipped || !st.metal || st.m0 <= 0) return 0;
  const met = METALS[st.metal];
  const surfK = Math.pow(Math.max(0.02, st.m / st.m0), 2 / 3);
  const acidK = Math.max(0.15, 1 - st.nH2 * 4);      // l'acide s'épuise un peu
  return met.k * surfK * acidK;                       // mmol de métal par seconde
}

function step(dt) {
  if (!st.dipped || !st.metal) return;
  const met = METALS[st.metal];
  if (met.k === 0) { st.t += dt; return; }
  const dm = Math.min(st.m / (met.M / 1000), rate() * dt);   // mmol
  if (dm <= 0) return;
  st.m -= (dm * met.M) / 1000;
  st.nH2 += (dm / 1000) * (met.n / 2);
  st.t += dt;
  if (st.m <= 1e-4) { st.m = 0; st.done = true; }
}

/* ---------------- interface ---------------- */
const el = {
  metals: document.getElementById('metals'),
  mass: document.getElementById('massRead'),
  gas: document.getElementById('gasRead'),
  time: document.getElementById('timeRead'),
  dip: document.getElementById('btnDip'),
  dipLabel: document.getElementById('dipLabel'),
  gasBtn: document.getElementById('btnGas'),
  finishRow: document.getElementById('finishRow'),
  finish: document.getElementById('btnFinish'),
  phase: document.getElementById('phaseChip'),
  eqSense: document.getElementById('eqSense'),
  eqLine: document.getElementById('eqLine'),
};

Object.entries(METALS).forEach(([id, m]) => {
  const b = document.createElement('button');
  b.className = 'pick';
  b.dataset.metal = id;
  b.innerHTML = `${m.tag}<br><small style="color:var(--dim);font-weight:500">${fmt(m.mass, 2)} g</small>`;
  b.addEventListener('click', () => pickMetal(id, b));
  el.metals.appendChild(b);
});

function pickMetal(id, btn) {
  document.querySelectorAll('#metals .pick').forEach((x) => x.classList.remove('on'));
  btn.classList.add('on');
  st.metal = id;
  st.dipped = false;
  st.m0 = METALS[id].mass;
  st.m = st.m0;
  st.nH2 = 0;
  st.t = 0;
  st.done = false;
  stripMat.color.setHex(METALS[id].color);
  strip.visible = false;
  strip.scale.y = 1;
  strip.position.set(0.010, 0.16, 0.004);
  liquidMat.color.setHex(0xd6ecff);
  bubbles.forEach((b) => { b.visible = false; });
  el.dipLabel.textContent = 'Plonger le métal';
  el.gasBtn.disabled = true;
  el.finishRow.hidden = true;
  el.eqLine.textContent = id === 'cu' ? 'Cu + H₃O⁺ → pas de réaction' : 'M + n H₃O⁺ → Mⁿ⁺ + n/2 H₂ + n H₂O';
  el.eqSense.textContent = `${METALS[id].name} dans l'acide chlorhydrique ${fmt(C_ACID, 1).replace(',0', '')} mol/L`;
  el.phase.textContent = 'Métal choisi · plonge-le';
  updateGauges();
}

el.dip.addEventListener('click', () => {
  if (!st.metal) { chrome.toast('Choisis d\'abord un métal.'); return; }
  if (!st.dipped) {
    st.dipped = true;
    strip.visible = true;
    strip.position.set(0.010, 0.20, 0.004);
    el.dipLabel.textContent = 'Retirer le métal';
    el.phase.textContent = 'Réaction en cours';
    chrome.toast(METALS[st.metal].k === 0
      ? 'Le cuivre est plongé : rien ne se passe.'
      : 'Ça dégage : des bulles montent du métal.', true);
  } else {
    st.dipped = false;
    strip.visible = false;
    el.dipLabel.textContent = 'Plonger le métal';
    if (st.metal) st.log.push({ metal: st.metal, gas: st.nH2 * 1000 * VM, m: st.m, t: st.t });
    el.finishRow.hidden = false;
  }
});

el.gasBtn.addEventListener('click', testGas);

function testGas() {
  splint.visible = true;
  splint.position.set(0.16, 0.10, 0.04);
  splint.rotation.z = -0.5;
  const t0 = performance.now();
  const anim = () => {
    const k = Math.min(1, (performance.now() - t0) / 700);
    splint.position.x = 0.16 - 0.13 * k;
    splint.position.y = 0.10 + 0.055 * k;
    splint.rotation.z = -0.5 + 1.35 * k;
    if (k < 1) requestAnimationFrame(anim);
    else {
      const hasGas = st.nH2 * 1000 * VM > 1.0;
      if (hasGas) {
        flash.material.opacity = 0.95;
        chrome.toast('Détonation : le gaz est du dihydrogène H₂.', true);
        st.log.push({ metal: st.metal, test: 'détonation' });
      } else {
        chrome.toast('Rien : il n\'y a pas de dihydrogène à enflammer.');
      }
      setTimeout(() => { splint.visible = false; }, 900);
    }
  };
  anim();
}

document.getElementById('btnReset').addEventListener('click', resetAll);
el.finish.addEventListener('click', openResult);
document.getElementById('btnData').addEventListener('click', openLog);
document.getElementById('btnHelp').addEventListener('click', openHelp);

function resetAll() {
  st.metal = null; st.dipped = false; st.m = 0; st.m0 = 0; st.nH2 = 0; st.t = 0; st.done = false;
  strip.visible = false;
  splint.visible = false;
  flash.material.opacity = 0;
  bubbles.forEach((b) => { b.visible = false; });
  liquidMat.color.setHex(0xd6ecff);
  document.querySelectorAll('#metals .pick').forEach((x) => x.classList.remove('on'));
  el.dipLabel.textContent = 'Plonger le métal';
  el.gasBtn.disabled = true;
  el.finishRow.hidden = true;
  el.phase.textContent = 'Choisis un métal';
  el.eqSense.textContent = 'Acide chlorhydrique 0,5 mol/L';
  el.eqLine.textContent = 'M + n H₃O⁺ → Mⁿ⁺ + n/2 H₂ + n H₂O';
  updateGauges();
}

function updateGauges() {
  el.mass.innerHTML = st.metal ? `${fmt(st.m, 3)}<small> g</small>` : '—';
  el.gas.innerHTML = `${fmt(st.nH2 * 1000 * VM, 1)}<small> mL</small>`;
  el.time.innerHTML = `${fmt(st.t, 1)}<small> s</small>`;
}

function openResult() {
  const rows = st.log.filter((r) => r.gas != null).map((r) => {
    const met = METALS[r.metal];
    return `<tr><td><b>${met.tag}</b></td><td>${fmt(r.gas, 0)} mL</td><td>${fmt(r.t, 1)} s</td>
      <td>${r.m < 1e-4 ? 'dissous' : 'reste ' + fmt(r.m, 3) + ' g'}</td></tr>`;
  }).join('');
  chrome.sheet('Conclure', `
    <p>Avec l'acide chlorhydrique, les métaux ne réagissent pas tous, et pas à la même vitesse.</p>
    ${rows ? `<table><thead><tr><th>Métal</th><th>H₂</th><th>Durée</th><th>Fin</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
    <h3>Ce que dit le programme</h3>
    <p>L'acide chlorhydrique attaque le zinc, le fer et l'aluminium : il se dégage du
    <b>dihydrogène</b> et il reste des ions métalliques en solution. Le cuivre, lui,
    ne réagit pas : il est moins réactif que l'hydrogène.</p>
    <div class="kv"><span>Zinc</span><b style="font-size:12px">Zn + 2 H₃O⁺ → Zn²⁺ + H₂ + 2 H₂O</b></div>
    <div class="kv"><span>Fer</span><b style="font-size:12px">Fe + 2 H₃O⁺ → Fe²⁺ + H₂ + 2 H₂O</b></div>
    <div class="kv"><span>Aluminium</span><b style="font-size:12px">2 Al + 6 H₃O⁺ → 2 Al³⁺ + 3 H₂ + 6 H₂O</b></div>
    <h3>Le test du gaz</h3>
    <p>Une bûchette enflammée approchée du gaz provoque une petite <b>détonation</b> :
    c'est le test du dihydrogène.</p>
    <p class="note">Le volume est calculé à partir du métal réellement consommé,
    avec V<sub>m</sub> = 24 L/mol. La vitesse dépend de la surface attaquée : plus la
    lame mince, plus ça va vite. L'aluminium est plus lent, sa couche d'oxyde le protège.</p>`);
}

function openLog() {
  chrome.sheet('Observations', st.log.length
    ? `<table><thead><tr><th>Métal</th><th>H₂</th><th>Test</th></tr></thead><tbody>
       ${st.log.map((r) => `<tr><td>${r.metal ? METALS[r.metal].tag : '—'}</td>
       <td>${r.gas != null ? fmt(r.gas, 0) + ' mL' : '—'}</td><td>${r.test || '—'}</td></tr>`).join('')}
       </tbody></table>`
    : '<p>Aucune observation pour l\'instant.</p>');
}

function openHelp() {
  chrome.sheet('Comment ça marche', `
    <p>Tu choisis un métal, tu le plonges dans l'acide chlorhydrique et tu regardes
    ce qui se passe : bulles, métal qui diminue, solution qui se colore.</p>
    <h3>Ce qui est calculé</h3>
    <p>La vitesse de réaction dépend de la surface du métal encore intacte et de la
    concentration de l'acide. Chaque millimole de métal consommé donne n/2 millimole de
    dihydrogène, soit un volume calculé avec V<sub>m</sub> = 24 L/mol. Le volume affiché
    n'est donc pas une animation : il suit la masse réellement dissoute.</p>
    <h3>Les observations du programme</h3>
    <p>Zinc et fer : dégagement net. Aluminium : plus lent, sa couche d'oxyde le protège.
    Cuivre : rien, il ne cède pas d'électrons à H₃O⁺.</p>
    <p class="note">La forme des bulles est une image : en réalité elles naissent sur les
    aspérités du métal et grossissent avant de se détacher.</p>`);
}

/* ---------------- boucle ---------------- */
let last = performance.now();
let acc = 0;

function frame(now) {
  const raw = Math.max(0.001, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  q.setEma(raw * 1000);
  q.probeTick(now, raw * 1000);

  // pas de simulation fixe : la réaction avance par petits pas stables
  acc += dt;
  while (acc > 1 / 60) { step(1 / 60); acc -= 1 / 60; }

  if (strip.visible) {
    const f = st.m0 > 0 ? Math.max(0.06, st.m / st.m0) : 1;
    strip.scale.y = f;
    strip.position.y = 0.030 + 0.030 * f;   // bas de la lame à 0,030 m : toujours dans le liquide
  }

  // bulles : débit proportionnel à la vitesse de réaction
  const r = rate();
  if (st.dipped && r > 0.01) {
    const spawn = Math.min(3, r * 0.9);
    for (let i = 0; i < bubbles.length; i++) {
      if (Math.random() < spawn / 60 && !bubbles[i].visible) {
        const b = bubbles[i];
        b.visible = true;
        b.userData.y = beakerY + 0.012;
        b.userData.v = 0.02 + Math.random() * 0.03;
        b.userData.x = 0.006 + (Math.random() - 0.5) * 0.028;
        b.userData.z = (Math.random() - 0.5) * 0.03;
      }
    }
  }
  for (const b of bubbles) {
    if (!b.visible) continue;
    b.userData.y += b.userData.v * dt;
    b.position.set(b.userData.x, b.userData.y, b.userData.z);
    if (b.userData.y > beakerY + 0.078) b.visible = false;
  }

  if (flash.material.opacity > 0) flash.material.opacity = Math.max(0, flash.material.opacity - dt * 1.6);

  // coloration de la solution (ions métalliques)
  if (st.metal && st.nH2 > 0 && METALS[st.metal].tint) {
    const target = new THREE.Color(METALS[st.metal].tint);
    liquidMat.color.lerp(target, Math.min(1, dt * 0.8));
  }

  el.gasBtn.disabled = !(st.nH2 * 1000 * VM > 0.6);
  updateGauges();
  if (st.done && st.dipped) {
    st.dipped = false;
    strip.visible = false;
    el.dipLabel.textContent = 'Plonger le métal';
    el.finishRow.hidden = false;
    st.log.push({ metal: st.metal, gas: st.nH2 * 1000 * VM, m: st.m, t: st.t });
    chrome.toast('Le métal est entièrement dissous : la réaction s\'arrête.', true);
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

updateGauges();
requestAnimationFrame(frame);

window.__edulabo = {
  st, stage, q, pickMetal, resetAll, openResult, testGas,
  metals: METALS,
  dip: () => el.dip.click(),
  // avance la réaction de n secondes, pour les captures
  run: (sec) => { for (let i = 0; i < sec * 60; i++) step(1 / 60); },
};
