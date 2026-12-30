/* EduLabo — décor de la mesure de pH : bécher, pissette d'eau distillée,
   électrode sur son support, pH-mètre de paillasse. Pas de burette ni de robinet :
   ici on ne dose rien, on mesure. */

import * as THREE from './three.module.min.js';
import { labelTexture } from './lab.js';
import { buildBench, glassTube } from './lab-bench.js';

const T = THREE;

export const PH = { beakerY: 0.018, beakerH: 0.088, beakerR: 0.032 };

export function buildPhLab({ high = false } = {}) {
  const { root, M, shadow } = buildBench({ high });
  const S = high ? 2 : 1;

  // ---- bécher
  shadow(0.11, 0.11, 0, 0.01, 0.9);
  const beaker = new T.Group();
  beaker.position.set(0, PH.beakerY, 0);
  root.add(beaker);
  beaker.add(glassTube(M, { r: PH.beakerR, h: PH.beakerH, seg: 24 * S }));

  const liquidMat = new T.MeshStandardMaterial({
    color: 0xd8ecff, transparent: true, opacity: 0.3, roughness: 0.05, envMapIntensity: 1.4,
  });
  const liquid = new T.Mesh(new T.CylinderGeometry(PH.beakerR - 0.0014, PH.beakerR - 0.0014, 1, 24 * S, 1, true), liquidMat);
  beaker.add(liquid);
  const surf = new T.Mesh(new T.CircleGeometry(PH.beakerR - 0.0014, 24 * S),
    new T.MeshStandardMaterial({ color: 0xdcecff, transparent: true, opacity: 0.4, roughness: 0.28, metalness: 0.05, envMapIntensity: 1.1 }));
  surf.rotation.x = -Math.PI / 2;
  beaker.add(surf);

  // ---- pissette d'eau distillée
  const wash = new T.Group();
  wash.position.set(-0.105, 0, 0.028);
  root.add(wash);
  shadow(0.07, 0.07, -0.105, 0.028, 0.7);
  const wBody = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.095, 18 * S), new T.MeshStandardMaterial({
    color: 0xdfeaf6, roughness: 0.45, metalness: 0.05, transparent: true, opacity: 0.55,
  }));
  wBody.position.y = 0.0475;
  wash.add(wBody);
  const wCap = new T.Mesh(new T.CylinderGeometry(0.011, 0.013, 0.018, 12), M.gold);
  wCap.position.y = 0.104;
  wash.add(wCap);
  const wTube = new T.Mesh(new T.CylinderGeometry(0.0028, 0.0028, 0.05, 8), new T.MeshStandardMaterial({
    color: 0xe8eef7, roughness: 0.5,
  }));
  wTube.position.set(0.016, 0.126, 0);
  wTube.rotation.z = -0.55;
  wash.add(wTube);
  const wTip = new T.Mesh(new THREE.ConeGeometry(0.0032, 0.014, 8), new T.MeshStandardMaterial({ color: 0xe8eef7, roughness: 0.5 }));
  wTip.position.set(0.033, 0.148, 0);
  wTip.rotation.z = -1.0;
  wash.add(wTip);
  const wLabel = new T.Mesh(new T.PlaneGeometry(0.034, 0.024),
    new T.MeshBasicMaterial({ map: labelTexture(['eau distillée'], { w: 256, h: 128, size: 24 }) }));
  wLabel.position.set(0, 0.05, 0.0252);
  wash.add(wLabel);

  // ---- électrode sur son support
  shadow(0.08, 0.08, 0.115, 0.02, 0.8);
  const stand = new T.Mesh(new T.BoxGeometry(0.06, 0.008, 0.045), M.dark);
  stand.position.set(0.118, 0.004, 0.02);
  root.add(stand);
  const rod = new T.Mesh(new T.CylinderGeometry(0.0035, 0.0035, 0.20, 10), M.chrome);
  rod.position.set(0.118, 0.10, 0.02);
  root.add(rod);
  const arm = new T.Mesh(new T.BoxGeometry(0.108, 0.005, 0.005), M.chrome);
  arm.position.set(0.066, 0.196, 0.02);
  root.add(arm);
  const clamp = new T.Mesh(new T.CylinderGeometry(0.0065, 0.0065, 0.014, 10), M.dark);
  clamp.position.set(0.014, 0.196, 0.02);
  root.add(clamp);

  const probe = new T.Group();          // position.y = 0 en bas (dans le bécher)
  probe.position.set(0.014, 0.105, 0.02);
  root.add(probe);
  const body = new T.Mesh(new T.CylinderGeometry(0.0042, 0.0042, 0.115, 12), new T.MeshStandardMaterial({
    color: 0x22304a, roughness: 0.45, metalness: 0.15,
  }));
  body.position.y = 0.112;
  probe.add(body);
  const grip = new T.Mesh(new T.CylinderGeometry(0.0052, 0.0052, 0.022, 12), M.gold);
  grip.position.y = 0.174;
  probe.add(grip);
  const stem = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0032, 0.045, 10), M.glass);
  stem.position.y = 0.044;
  probe.add(stem);
  const bulb = new T.Mesh(new T.SphereGeometry(0.0038, 12, 8), new T.MeshStandardMaterial({
    color: 0xf2f8ff, roughness: 0.05, transparent: true, opacity: 0.9, envMapIntensity: 2.2,
  }));
  bulb.position.y = 0.024;
  probe.add(bulb);

  // ---- pH-mètre de paillasse
  const meter = new T.Group();
  meter.position.set(0.135, 0.048, -0.045);
  meter.rotation.y = -0.5;
  root.add(meter);
  const mBody = new T.Mesh(new T.BoxGeometry(0.062, 0.082, 0.026), M.dark);
  mBody.position.y = 0.041;
  meter.add(mBody);
  const mStand = new T.Mesh(new T.BoxGeometry(0.046, 0.007, 0.05), M.plastic);
  mStand.position.y = 0.0035;
  meter.add(mStand);

  const scr = document.createElement('canvas');
  scr.width = 256; scr.height = 160;
  const sg = scr.getContext('2d');
  const scrTex = new T.CanvasTexture(scr);
  scrTex.colorSpace = T.SRGBColorSpace;
  const screen = new T.Mesh(new T.PlaneGeometry(0.048, 0.030), new T.MeshBasicMaterial({ map: scrTex }));
  screen.position.set(0, 0.058, 0.0135);
  meter.add(screen);

  function drawScreen(text) {
    sg.fillStyle = '#07130f'; sg.fillRect(0, 0, 256, 160);
    sg.strokeStyle = 'rgba(92,224,160,0.22)'; sg.lineWidth = 3; sg.strokeRect(3, 3, 250, 154);
    sg.fillStyle = '#7cf0b4'; sg.textAlign = 'right'; sg.textBaseline = 'middle';
    sg.font = '700 78px ui-monospace, monospace';
    sg.fillText(text, 196, 78);
    sg.font = '600 28px system-ui, sans-serif';
    sg.fillText('pH', 238, 126);
    scrTex.needsUpdate = true;
  }
  drawScreen('—');

  // ---- flacon de la solution choisie
  const bottle = new T.Group();
  bottle.position.set(-0.075, 0, -0.062);
  root.add(bottle);
  shadow(0.05, 0.05, -0.075, -0.062, 0.7);
  const bBody = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.062, 14 * S), M.glass);
  bBody.position.y = 0.031;
  bottle.add(bBody);
  const bCap = new T.Mesh(new T.CylinderGeometry(0.008, 0.009, 0.012, 10), M.gold);
  bCap.position.y = 0.068;
  bottle.add(bCap);
  let bLabelMat = new T.MeshBasicMaterial({ map: labelTexture(['solution'], { w: 256, h: 128, size: 28 }) });
  const bLabel = new T.Mesh(new T.PlaneGeometry(0.03, 0.022), bLabelMat);
  bLabel.position.set(0, 0.033, 0.0172);
  bottle.add(bLabel);

  root.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = o.material && o.material.transparent;
    o.castShadow = !transparent && high;
    o.receiveShadow = true;
  });

  const api = {
    root, M, beaker, probe, meter, wash, bottle,
    setBeakerVolume(vmL, total = 100) {
      const h = 0.005 + (vmL / total) * (PH.beakerH - 0.018);
      liquid.scale.y = h;
      liquid.position.y = 0.0015 + h / 2;
      surf.position.y = 0.0015 + h;
    },
    setLiquidColor(hex, opacity) {
      liquidMat.color.setHex(hex);
      liquidMat.opacity = opacity;
      surf.material.color.setHex(hex);
    },
    setTitrantLabel(lines) {
      if (bLabelMat.map) bLabelMat.map.dispose();
      bLabelMat.map = labelTexture(lines, { w: 256, h: 128, size: 26 });
      bLabelMat.needsUpdate = true;
    },
    drawScreen,
    surfaceY() { return PH.beakerY + surf.position.y; },
  };
  return api;
}
