/* EduLabo — décor de mécanique (vague 3) : tour de chute, lanceur de projectile,
   pendule simple. Un seul banc, une seule charte ; seul le dispositif change. */

import * as THREE from './three.module.min.js';
import { labelTexture } from './lab.js';
import { buildBench } from './lab-bench.js';

const T = THREE;

/* échelle visuelle : 1 m réel = SC m sur la paillasse */
const SC = 0.20;

function plate(w, d, y, mat) {
  const m = new T.Mesh(new T.BoxGeometry(w, 0.008, d), mat);
  m.position.y = y;
  return m;
}

function rod(h, r, mat) {
  const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 12), mat);
  return m;
}

export function buildMech({ high = false, kind = 'chute' } = {}) {
  const { root, M, shadow } = buildBench({ high });

  const steel = new T.MeshStandardMaterial({ color: 0xb9c6d6, roughness: 0.28, metalness: 0.7, envMapIntensity: 1.2 });
  const ballMat = new T.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.1 });
  const blue = new T.MeshStandardMaterial({ color: 0x2f6bff, roughness: 0.5, metalness: 0.2 });

  const out = { root, M, setBall() {}, setAngle() {}, setTimer() {}, setArc() {} };

  /* ---------------- tour de chute ---------------- */
  if (kind === 'chute') {
    const H = 2 * SC;                       // 2 m réels
    const g = new T.Group();
    g.position.set(-0.02, 0.02, 0);
    root.add(g);

    shadow(0.26, 0.20, -0.02, 0.021, 0.9);
    const base = plate(0.24, 0.16, 0.024, M.dark);
    base.position.x = -0.02;
    root.add(base);

    // deux rails verticaux qui encadrent la bille
    for (const dx of [-0.030, 0.030]) {
      const r = rod(H, 0.0035, steel);
      r.position.set(-0.02 + dx, 0.028 + H / 2, 0);
      root.add(r);
      const foot = new T.Mesh(new T.BoxGeometry(0.014, 0.006, 0.05), M.dark);
      foot.position.set(-0.02 + dx, 0.028, 0);
      root.add(foot);
    }
    // règle graduée sur le rail gauche
    const rule = new T.Mesh(new T.BoxGeometry(0.011, H, 0.0025), M.white);
    rule.position.set(-0.075, 0.028 + H / 2, 0.058);
    root.add(rule);
    for (let i = 0; i <= 4; i++) {               // 0,5 m réels par cran, 0 en bas
      const y = 0.028 + (i * H) / 4;
      const tick = new T.Mesh(new T.BoxGeometry(0.013, 0.0014, 0.0026), M.dark);
      tick.position.set(-0.075, y, 0.058);
      root.add(tick);
      const lb = new T.Mesh(new T.PlaneGeometry(0.034, 0.015),
        new T.MeshBasicMaterial({ map: labelTexture([`${(i * 0.5).toFixed(1)}`.replace('.', ',')], { w: 128, h: 56, size: 36, bg: '#f7fafd' }), transparent: true }));
      lb.position.set(-0.098, y, 0.060);
      root.add(lb);
    }
    // électroaimant de largage, en haut
    const mag = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.016, 14), M.dark);
    mag.position.set(-0.02, 0.028 + H - 0.006, 0);
    root.add(mag);

    // bille
    const ball = new T.Mesh(new T.SphereGeometry(0.011, 20, 14), ballMat);
    ball.position.set(-0.02, 0.028 + H - 0.024, 0);
    root.add(ball);

    // cellule de détection au bas de la course
    const gate = new T.Group();
    gate.position.set(-0.02, 0.028 + 0.012, 0);
    for (const z of [-0.026, 0.026]) {
      const p = new T.Mesh(new T.BoxGeometry(0.012, 0.030, 0.008), blue);
      p.position.z = z;
      gate.add(p);
    }
    const beam = new T.Mesh(new T.BoxGeometry(0.002, 0.002, 0.052),
      new T.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.55 }));
    beam.position.y = 0.006;
    gate.add(beam);
    root.add(gate);

    out.setBall = (h) => {                     // h en mètres réels
      ball.position.y = 0.028 + Math.max(0, Math.min(2, h)) * SC + 0.013;
    };
    out.ball = ball;
    out.gate = gate;
    out.top = 0.028 + H;
  }

  /* ---------------- lanceur de projectile ---------------- */
  if (kind === 'projectile') {
    const g = new T.Group();
    g.position.set(-0.20, 0.02, 0);
    root.add(g);

    shadow(0.16, 0.14, -0.20, 0.021, 0.9);
    const base = plate(0.10, 0.11, 0.024, M.dark);
    base.position.x = -0.20;
    root.add(base);

    const post = rod(0.055, 0.006, steel);
    post.position.set(-0.20, 0.028 + 0.0275, 0);
    root.add(post);

    const pivot = new T.Group();
    pivot.position.set(-0.20, 0.028 + 0.055, 0);
    root.add(pivot);

    const barrel = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.075, 14), M.dark);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = 0.037;
    pivot.add(barrel);
    const muzzle = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.008, 14), blue);
    muzzle.rotation.z = Math.PI / 2;
    muzzle.position.x = 0.076;
    pivot.add(muzzle);

    // bille dans le canon
    const ball = new T.Mesh(new T.SphereGeometry(0.0075, 18, 12), ballMat);
    ball.position.set(-0.20, 0.028 + 0.055, 0);
    root.add(ball);

    // cible au sol, déplaçable
    const target = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.004, 24), blue);
    target.position.set(0.10, 0.024, 0.0);
    root.add(target);

    // repères de distance sur la paillasse (tous les 5 m réels)
    const PSC = 0.03;
    for (let i = 1; i <= 4; i++) {
      const tick = new T.Mesh(new T.BoxGeometry(0.0025, 0.001, 0.05), M.white);
      tick.position.set(-0.20 + i * 5 * PSC, 0.0415, 0.0);
      root.add(tick);
      const lb = new T.Mesh(new T.PlaneGeometry(0.03, 0.012),
        new T.MeshBasicMaterial({ map: labelTexture([`${i * 5} m`]), transparent: true }));
      lb.rotation.x = -Math.PI / 2;
      lb.position.set(-0.20 + i * 5 * PSC, 0.0422, 0.045);
      root.add(lb);
    }

    out.pivot = pivot;
    out.ball = ball;
    out.target = target;
    out.launchPos = new T.Vector3(-0.20, 0.028 + 0.055, 0);
    out.setAngle = (deg) => { pivot.rotation.z = (deg * Math.PI) / 180; };
    out.setBall = (x, y) => { ball.position.set(-0.20 + x * PSC, 0.028 + 0.055 + y * PSC, 0); };
    out.setTarget = (x) => { target.position.x = -0.20 + x * PSC; };
  }

  /* ---------------- pendule simple ---------------- */
  if (kind === 'pendule') {
    shadow(0.22, 0.16, 0, 0.021, 0.9);
    const base = plate(0.22, 0.13, 0.024, M.dark);
    root.add(base);

    const post = rod(0.33, 0.006, steel);
    post.position.set(-0.10, 0.028 + 0.165, 0);
    root.add(post);

    const arm = new T.Mesh(new T.BoxGeometry(0.17, 0.008, 0.010), steel);
    arm.position.set(-0.015, 0.028 + 0.328, 0);
    root.add(arm);

    const pivot = new T.Group();
    pivot.position.set(0.045, 0.028 + 0.324, 0);
    root.add(pivot);

    // fil
    const thread = new T.Mesh(new T.CylinderGeometry(0.0008, 0.0008, 1, 6), M.white);
    thread.position.y = -0.5;
    pivot.add(thread);

    // masse
    const bob = new T.Mesh(new T.SphereGeometry(0.020, 22, 16), ballMat);
    bob.position.y = -1;
    pivot.add(bob);

    // rapporteur : arc de cercle derrière la masse
    const arcGeo = new T.RingGeometry(0.118, 0.123, 60, 1, Math.PI * 0.34, Math.PI * 0.32);
    const arc = new T.Mesh(arcGeo, new T.MeshBasicMaterial({ color: 0x9fb2cc, transparent: true, opacity: 0.55, side: T.DoubleSide }));
    arc.position.set(0.045, 0.028 + 0.324, -0.028);
    root.add(arc);

    out.pivot = pivot;
    out.bob = bob;
    out.thread = thread;
    // L en mètres réels → longueur visuelle (0,20 m par mètre)
    out.setLength = (L) => {
      const len = L * 0.16;
      thread.scale.y = len;
      thread.position.y = -len / 2;
      bob.position.y = -len;
    };
    out.setAngle = (deg) => { pivot.rotation.z = (-deg * Math.PI) / 180; };
  }

  root.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = o.material && o.material.transparent;
    o.castShadow = !transparent && high;
    o.receiveShadow = true;
  });

  return out;
}
