/* EduLabo — décor du circuit : plaque, générateur, interrupteur, composant,
   voltmètre et ampèremètre. Un seul décor pour les quatre expériences de la
   vague 2 ; seul le composant monté change (R, C, L ou les trois en série). */

import * as THREE from './three.module.min.js';
import { labelTexture } from './lab.js';
import { buildBench } from './lab-bench.js';

const T = THREE;

export function buildCircuit({ high = false, kind = 'ohm' } = {}) {
  const { root, M, shadow } = buildBench({ high });
  const S = high ? 2 : 1;

  // ---- plaque de montage
  shadow(0.30, 0.20, 0, 0.005, 0.95);
  const plate = new T.Mesh(new T.BoxGeometry(0.30, 0.010, 0.185),
    new T.MeshStandardMaterial({ color: 0x1e2a3a, roughness: 0.7, metalness: 0.15 }));
  plate.position.set(0, 0.005, 0);
  root.add(plate);

  // ---- fils : quatre segments qui dessinent un rectangle
  const wireMat = new T.MeshStandardMaterial({ color: 0x2f6bff, roughness: 0.55, metalness: 0.1 });
  function wire(w, d, x, z, y = 0.011) {
    const m = new T.Mesh(new T.BoxGeometry(w, 0.0035, d), wireMat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  }
  wire(0.24, 0.004, 0, -0.062);
  wire(0.24, 0.004, 0, 0.062);
  wire(0.004, 0.128, -0.12, 0);
  wire(0.004, 0.128, 0.12, 0);

  // ---- générateur (à gauche)
  const gen = new T.Group();
  gen.position.set(-0.145, 0, -0.055);
  root.add(gen);
  const genBody = new T.Mesh(new T.BoxGeometry(0.055, 0.045, 0.05), M.dark);
  genBody.position.y = 0.0225;
  gen.add(genBody);
  const knob = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.010, 12), M.gold);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0, 0.028, 0.028);
  gen.add(knob);
  for (const dx of [-0.012, 0.012]) {
    const term = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0032, 0.012, 10), M.chrome);
    term.position.set(dx, 0.050, 0);
    gen.add(term);
  }
  const genLabel = new T.Mesh(new T.PlaneGeometry(0.036, 0.018),
    new T.MeshBasicMaterial({ map: labelTexture(['générateur'], { w: 256, h: 128, size: 26 }) }));
  genLabel.position.set(0, 0.022, 0.0252);
  gen.add(genLabel);

  // ---- interrupteur (en haut au milieu)
  const sw = new T.Group();
  sw.position.set(0, 0.010, -0.062);
  root.add(sw);
  const swBase = new T.Mesh(new T.BoxGeometry(0.030, 0.008, 0.016), M.plastic);
  swBase.position.y = 0.004;
  sw.add(swBase);
  const lever = new T.Mesh(new T.BoxGeometry(0.026, 0.004, 0.006), M.gold);
  lever.position.set(0.008, 0.010, 0);
  lever.rotation.z = 0.35;
  sw.add(lever);

  // ---- composant(s) au centre
  const comps = [];
  const labels = kind === 'rlc' ? ['R', 'L', 'C'] : [kind === 'ohm' ? 'R' : kind === 'rc' ? 'C' : 'L'];
  labels.forEach((lab, i) => {
    const g = new T.Group();
    g.position.set(-0.05 + i * 0.055, 0.012, 0);
    root.add(g);
    const body = new T.Mesh(new T.BoxGeometry(0.038, 0.026, 0.026),
      new T.MeshStandardMaterial({ color: lab === 'R' ? 0x6f7b8c : lab === 'C' ? 0x2f6bff : 0xa1650f, roughness: 0.5, metalness: 0.2 }));
    body.position.y = 0.013;
    g.add(body);
    const l = new T.Mesh(new T.PlaneGeometry(0.028, 0.014),
      new T.MeshBasicMaterial({ map: labelTexture([lab], { w: 128, h: 128, size: 64 }) }));
    l.position.set(0, 0.013, 0.0132);
    g.add(l);
    comps.push(g);
  });

  // ---- voltmètre et ampèremètre (à droite)
  function instrument(x, z, title) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    root.add(g);
    const body = new T.Mesh(new T.BoxGeometry(0.055, 0.042, 0.032), M.dark);
    body.position.y = 0.021;
    g.add(body);
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 160;
    const ctx = cv.getContext('2d');
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    const screen = new T.Mesh(new T.PlaneGeometry(0.042, 0.024), new T.MeshBasicMaterial({ map: tex }));
    screen.position.set(0, 0.024, 0.0162);
    g.add(screen);
    function draw(text) {
      ctx.fillStyle = '#07130f'; ctx.fillRect(0, 0, 256, 160);
      ctx.strokeStyle = 'rgba(92,224,160,0.22)'; ctx.lineWidth = 3; ctx.strokeRect(3, 3, 250, 154);
      ctx.fillStyle = '#7cf0b4'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = '700 64px ui-monospace, monospace';
      ctx.fillText(text, 210, 76);
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(title, 236, 126);
      tex.needsUpdate = true;
    }
    draw('—');
    return { group: g, draw };
  }
  const volt = instrument(0.145, -0.045, 'V');
  const amp = instrument(0.145, 0.045, 'A');

  root.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = o.material && o.material.transparent;
    o.castShadow = !transparent && high;
    o.receiveShadow = true;
  });

  return {
    root, M, comps, gen, lever, volt, amp,
    setSwitch(on) {
      lever.rotation.z = on ? -0.35 : 0.35;
    },
    setVolt(t) { volt.draw(t); },
    setAmp(t) { amp.draw(t); },
  };
}
