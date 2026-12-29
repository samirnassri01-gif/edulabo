/* EduLabo — décor des tests d'ions : porte-tubes, quatre tubes, deux flacons compte-gouttes.
   Les couleurs de départ sont celles des vraies solutions diluées (Fe²⁺ verdâtre,
   Fe³⁺ jaune-orangé, Cu²⁺ bleu, chlorure incolore). */

import * as THREE from './three.module.min.js';
import { labelTexture } from './lab.js';
import { buildBench, glassTube } from './lab-bench.js';

const T = THREE;

export const TUBE_X = [-0.048, -0.016, 0.016, 0.048];
export const TUBE_Z = 0.012;
export const TUBE_H = 0.095;
export const TUBE_R = 0.0085;

export function buildIons({ high = false } = {}) {
  const { root, M, shadow } = buildBench({ high });
  const S = high ? 2 : 1;

  // ---- porte-tubes : plaque percée + deux montants + barre arrière
  shadow(0.20, 0.10, 0, TUBE_Z + 0.01, 0.9);
  const plate = new T.Mesh(new T.BoxGeometry(0.160, 0.009, 0.058), M.wood);
  plate.position.set(0, 0.0045, TUBE_Z + 0.004);
  root.add(plate);
  for (const x of TUBE_X) {
    const hole = new T.Mesh(new T.CylinderGeometry(TUBE_R + 0.0014, TUBE_R + 0.0014, 0.012, 12, 1, true),
      new T.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 }));
    hole.position.set(x, 0.005, TUBE_Z + 0.004);
    root.add(hole);
  }
  // petit rebord arrière : donne l'épaisseur du porte-tubes sans masquer les tubes
  const backRail = new T.Mesh(new T.BoxGeometry(0.160, 0.030, 0.006), M.wood);
  backRail.position.set(0, 0.019, TUBE_Z + 0.031);
  root.add(backRail);

  // ---- tubes
  const tubes = TUBE_X.map((x, i) => {
    const g = new T.Group();
    g.position.set(x, 0.004, TUBE_Z);
    root.add(g);
    g.add(glassTube(M, { r: TUBE_R, h: TUBE_H, seg: 16 * S }));

    const liquidMat = new T.MeshStandardMaterial({
      color: 0xe8f4ff, transparent: true, opacity: 0.55, roughness: 0.05, envMapIntensity: 1.4,
    });
    const liquid = new T.Mesh(new THREE.CylinderGeometry(TUBE_R - 0.0013, TUBE_R - 0.0013, 1, 16 * S), liquidMat);
    liquid.position.y = 0.022;
    liquid.scale.y = 0.045;
    g.add(liquid);

    // précipité : un nuage qui tombe au fond, puis un dépôt
    const precipMat = new T.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0, roughness: 0.85, metalness: 0.0,
    });
    const precip = new T.Mesh(new THREE.CylinderGeometry(TUBE_R - 0.0018, TUBE_R - 0.0018, 1, 14 * S), precipMat);
    precip.position.y = 0.010;
    precip.scale.y = 0.016;
    precip.visible = false;
    g.add(precip);

    // nuage juste après le versement
    const cloudMat = new T.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0, roughness: 0.95, depthWrite: false,
    });
    const cloud = new T.Mesh(new THREE.CylinderGeometry(TUBE_R - 0.002, TUBE_R - 0.002, 1, 12 * S), cloudMat);
    cloud.position.y = 0.028;
    cloud.scale.y = 0.04;
    cloud.visible = false;
    g.add(cloud);

    return { group: g, liquid, liquidMat, precip, precipMat, cloud, cloudMat, i };
  });

  // ---- flacons compte-gouttes
  function bottle(x, lines, capColor) {
    const g = new T.Group();
    g.position.set(x, 0, -0.055);
    root.add(g);
    shadow(0.05, 0.05, x, -0.055, 0.7);
    const body = new T.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 16 * S), M.glass);
    body.position.y = 0.025;
    g.add(body);
    const cap = new T.Mesh(new THREE.CylinderGeometry(0.0075, 0.009, 0.014, 12), new T.MeshStandardMaterial({
      color: capColor, roughness: 0.5, metalness: 0.2,
    }));
    cap.position.y = 0.057;
    g.add(cap);
    const tip = new T.Mesh(new THREE.CylinderGeometry(0.0022, 0.0012, 0.022, 8), M.white);
    tip.position.y = 0.073;
    g.add(tip);
    const lab = new T.Mesh(new THREE.PlaneGeometry(0.026, 0.02),
      new T.MeshBasicMaterial({ map: labelTexture(lines, { w: 256, h: 128, size: 30 }) }));
    lab.position.set(0, 0.026, 0.0142);
    g.add(lab);
    return g;
  }
  const bAg = bottle(-0.115, ['AgNO₃'], 0x8ea1bf);
  const bNa = bottle(0.115, ['NaOH'], 0xf4b942);

  // ---- pipette du compte-gouttes
  const dropper = new T.Group();
  dropper.visible = false;
  root.add(dropper);
  const dBody = new T.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.05, 10), M.glass);
  dBody.position.y = 0.025;
  dropper.add(dBody);
  const dBulb = new T.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.02, 10), M.plastic);
  dBulb.position.y = 0.058;
  dropper.add(dBulb);
  const dTip = new T.Mesh(new THREE.CylinderGeometry(0.0032, 0.0012, 0.016, 8), M.glass);
  dTip.position.y = -0.008;
  dropper.add(dTip);

  // goutte qui tombe
  const dropMat = new T.MeshStandardMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.9, roughness: 0.05 });
  const drop = new T.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), dropMat);
  drop.visible = false;
  root.add(drop);

  root.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = o.material && o.material.transparent;
    o.castShadow = !transparent && high;
    o.receiveShadow = true;
  });

  const api = {
    root, M, tubes, bottleAg: bAg, bottleNa: bNa, dropper, drop,

    /* Solution de départ de chaque tube. */
    setSolution(i, hex, opacity = 0.5) {
      const t = tubes[i];
      t.liquidMat.color.setHex(hex);
      t.liquidMat.opacity = opacity;
    },

    /* Précipité : amount 0 → 1 fait apparaître le nuage puis le dépôt. */
    setPrecipitate(i, hex, amount) {
      const t = tubes[i];
      if (amount <= 0.001) {
        t.precip.visible = false;
        t.cloud.visible = false;
        return;
      }
      t.precip.visible = true;
      t.cloud.visible = true;
      t.precipMat.color.setHex(hex);
      t.cloudMat.color.setHex(hex);
      // le nuage se forme puis retombe : au début très diffus, à la fin tassé au fond
      const cloudK = Math.max(0, 1 - amount * 1.4);
      t.cloudMat.opacity = 0.85 * cloudK;
      t.cloud.scale.y = 0.045 * (0.4 + cloudK);
      t.precipMat.opacity = Math.min(1, 0.5 + amount * 0.6);
      t.precip.scale.y = 0.005 + 0.019 * amount;
      t.precip.position.y = 0.005 + t.precip.scale.y / 2;
      // les ions ont précipité : la solution au-dessus s'éclaircit
      t.liquidMat.opacity = (1 - amount) * 0.42 + 0.07;
      t.liquidMat.color.lerp(new T.Color(0xf2f8ff), amount * 0.75);
    },

    /* La pipette se place au-dessus du tube i. */
    placeDropper(i, y = 0.135) {
      dropper.visible = true;
      dropper.position.set(TUBE_X[i], y, TUBE_Z);
    },
    hideDropper() { dropper.visible = false; },
  };

  return api;
}
