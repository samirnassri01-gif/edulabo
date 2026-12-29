/* EduLabo — paillasse nue, réutilisée par les expériences de chimie (ions, métaux).
   Même bois, mêmes lumières que le poste de dosage : la charte ne change pas. */

import * as THREE from './three.module.min.js';
import { woodTexture, blobTexture } from './lab.js';

const T = THREE;

export function buildBench({ high = false } = {}) {
  const root = new T.Group();
  const blob = blobTexture();

  const M = {
    bench: new T.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.55, metalness: 0.05 }),
    edge: new T.MeshStandardMaterial({ color: 0x7c5228, roughness: 0.6, metalness: 0.05 }),
    glass: high
      ? new T.MeshPhysicalMaterial({
        color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 0.95, thickness: 0.01,
        ior: 1.5, transparent: true, envMapIntensity: 0.55, side: T.DoubleSide,
      })
      : new T.MeshStandardMaterial({
        color: 0xe8f3ff, transparent: true, opacity: 0.22, roughness: 0.015,
        metalness: 0.0, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2.6,
      }),
    // verre fin des tubes : toujours le même, même en qualité haute.
    // Avec la transmission, un tube de 8 mm cache complètement son contenu.
    glassThin: new T.MeshStandardMaterial({
      color: 0xeaf4ff, transparent: true, opacity: 0.20, roughness: 0.02,
      metalness: 0.0, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2.4,
    }),
    glassEdge: new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, roughness: 0.0, envMapIntensity: 3.2 }),
    chrome: new T.MeshStandardMaterial({ color: 0xa8b6c8, roughness: 0.24, metalness: 0.65, envMapIntensity: 1.3 }),
    dark: new T.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.55, metalness: 0.25 }),
    plastic: new T.MeshStandardMaterial({ color: 0x22304a, roughness: 0.7, metalness: 0.1 }),
    white: new T.MeshStandardMaterial({ color: 0xe8eef7, roughness: 0.55 }),
    gold: new T.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.35, metalness: 0.6 }),
    wood: new T.MeshStandardMaterial({ color: 0xa9784a, roughness: 0.62, metalness: 0.04 }),
  };

  const bench = new T.Mesh(new T.BoxGeometry(0.78, 0.04, 0.42), M.bench);
  bench.position.set(0, -0.02, -0.03);
  root.add(bench);
  const lip = new T.Mesh(new T.BoxGeometry(0.79, 0.012, 0.43), M.edge);
  lip.position.set(0, -0.006, -0.03);
  root.add(lip);

  function shadow(w, d, x, z, op = 1) {
    const m = new T.Mesh(new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.5 * op, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.0012, z);
    root.add(m);
    return m;
  }

  root.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
  });

  return { root, M, shadow };
}

/* Cylindre de verre avec fond et liseré : sert aux tubes à essais et aux béchers. */
export function glassTube(M, { r = 0.008, h = 0.10, seg = 18, open = true, bottom = true } = {}) {
  const g = new T.Group();
  const wall = new T.Mesh(new T.CylinderGeometry(r, r, h, seg, 1, open), M.glassThin);
  wall.position.y = h / 2;
  g.add(wall);
  if (bottom) {
    const b = new T.Mesh(new T.CircleGeometry(r, seg), M.glassThin);
    b.rotation.x = -Math.PI / 2;
    b.position.y = 0.0015;
    g.add(b);
  }
  const rim = new T.Mesh(new T.TorusGeometry(r, 0.0009, 5, seg), M.glassEdge);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = h;
  g.add(rim);
  return g;
}
