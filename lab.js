/* EduLabo — décor 3D du poste de dosage.
   Géométrie simple et peu de maillages : la contrainte est un téléphone modeste.
   Tout est en mètres, à l'échelle du matériel réel (bécher 250 mL, burette 25 mL). */

import * as THREE from './three.module.min.js';
const T = THREE;

export const LAB = {
  buretteX: -0.02,
  tipY: 0.175,
  beakerY: 0.018,        // dessus de l'agitateur magnétique
  beakerH: 0.095,
  beakerR: 0.035,
  gradTop: 0.500,
  gradBottom: 0.210,     // 25 mL de graduation
};

function cyl(r1, r2, h, seg = 20) {
  return new T.CylinderGeometry(r1, r2, h, seg, 1, false);
}

export function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function gradTexture() {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 1024;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(18,30,46,0.92)';
  g.fillStyle = 'rgba(18,30,46,0.95)';
  g.font = '600 26px ui-monospace, monospace';
  g.textBaseline = 'middle';
  for (let i = 0; i <= 250; i++) {
    const y = (i / 250) * 1024;
    const major = i % 10 === 0, mid = i % 5 === 0;
    const w = major ? 34 : mid ? 22 : 12;
    g.lineWidth = major ? 2.6 : 1.6;
    g.beginPath(); g.moveTo(6, y); g.lineTo(6 + w, y); g.stroke();
    if (major && i > 0) g.fillText(String(i / 10), 48, y);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}

export function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b98a5a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = `rgba(${90 + Math.random() * 40},${58 + Math.random() * 30},${28 + Math.random() * 20},${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 0.6 + Math.random() * 2.4;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin((x / 256) * 6 + i) * 2.2);
    g.stroke();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(1.6, 1);
  return t;
}

export function labelTexture(lines, { w = 256, h = 128, bg = '#eef3fa', fg = '#0b3b82', size = 22 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#c8d6e8'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((ln, i) => {
    g.font = `700 ${size}px system-ui, sans-serif`;
    g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (size + 8));
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function buildLab({ high = false, instrument = 'ph', clearLiquid = false } = {}) {
  const S = high ? 2 : 1;
  const HIGH = high;
  const root = new T.Group();
  const blob = blobTexture();

  const M = {
    bench: new T.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.55, metalness: 0.05 }),
    benchEdge: new T.MeshStandardMaterial({ color: 0x7c5228, roughness: 0.6, metalness: 0.05 }),
    glassHigh: new T.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 0.95, thickness: 0.01,
      ior: 1.5, transparent: true, envMapIntensity: 0.55, side: T.DoubleSide,
    }),
    glass: new T.MeshStandardMaterial({
      color: 0xe8f3ff, transparent: true, opacity: 0.22, roughness: 0.015,
      metalness: 0.0, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2.6,
    }),
    glassEdge: new T.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9, roughness: 0.0,
      metalness: 0.0, envMapIntensity: 3.2,
    }),
    chrome: new T.MeshStandardMaterial({ color: 0xa8b6c8, roughness: 0.24, metalness: 0.65, envMapIntensity: 1.3 }),
    dark: new T.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.55, metalness: 0.25 }),
    liquid: new T.MeshStandardMaterial({
      color: 0xd6ecff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.0,
      envMapIntensity: 1.4,
    }),
    plastic: new T.MeshStandardMaterial({ color: 0x22304a, roughness: 0.7, metalness: 0.1 }),
    white: new T.MeshStandardMaterial({ color: 0xe8eef7, roughness: 0.55 }),
    gold: new T.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.35, metalness: 0.6 }),
  };

  // ---- plan de travail
  const bench = new T.Mesh(new T.BoxGeometry(0.78, 0.04, 0.42), M.bench);
  bench.position.set(0, -0.02, -0.03);
  root.add(bench);
  const lip = new T.Mesh(new T.BoxGeometry(0.79, 0.012, 0.43), M.benchEdge);
  lip.position.set(0, -0.006, -0.03);
  root.add(lip);

  function shadow(w, d, x, z, op = 1) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.5 * op, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.0012, z);
    root.add(m);
    return m;
  }

  // ---- support et pince
  shadow(0.18, 0.14, -0.155, -0.03, 0.9);
  const base = new T.Mesh(new T.BoxGeometry(0.135, 0.009, 0.095), M.dark);
  base.position.set(-0.155, 0.0045, -0.03);
  root.add(base);
  const rod = new T.Mesh(cyl(0.0048, 0.0048, 0.60, 12), M.chrome);
  rod.position.set(-0.155, 0.30, -0.03);
  root.add(rod);
  const arm = new T.Mesh(new T.BoxGeometry(0.14, 0.007, 0.007), M.chrome);
  arm.position.set(-0.088, 0.455, -0.03);
  root.add(arm);
  const clampA = new T.Mesh(cyl(0.011, 0.011, 0.028, 10), M.dark);
  clampA.rotation.z = Math.PI / 2;
  clampA.position.set(-0.03, 0.455, -0.03);
  root.add(clampA);

  // ---- burette
  const bGrp = new T.Group();
  bGrp.position.set(LAB.buretteX, 0, 0);
  root.add(bGrp);
  const tubeH = 0.52 - 0.19;
  const tube = new T.Mesh(cyl(0.0082, 0.0082, tubeH, 16 * S), high ? M.glassHigh : M.glass);
  tube.position.set(0, 0.19 + tubeH / 2, 0);
  bGrp.add(tube);
  const tip = new T.Mesh(cyl(0.0082, 0.0024, 0.035, 12 * S), high ? M.glassHigh : M.glass);
  tip.position.set(0, 0.1725, 0);
  bGrp.add(tip);
  const tap = new T.Mesh(new T.BoxGeometry(0.024, 0.015, 0.015), M.plastic);
  tap.position.set(0, 0.198, 0);
  bGrp.add(tap);
  const knob = new T.Mesh(cyl(0.0055, 0.0055, 0.028, 10), M.gold);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.013, 0.198, 0.011);
  bGrp.add(knob);
  const bStreak = new T.Mesh(new T.PlaneGeometry(0.0022, tubeH * 0.94),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  bStreak.position.set(-0.0052, 0.19 + tubeH / 2, 0.0052);
  bStreak.rotation.y = 0.7;
  bGrp.add(bStreak);

  const grad = new T.Mesh(
    new T.PlaneGeometry(0.024, LAB.gradTop - LAB.gradBottom),
    new T.MeshBasicMaterial({ map: gradTexture(), transparent: true, depthWrite: false, opacity: 0.95 })
  );
  grad.position.set(0, (LAB.gradTop + LAB.gradBottom) / 2, 0.0085);
  bGrp.add(grad);
  const buretteLiquidMat = new T.MeshStandardMaterial({
    color: 0xbfe0ff, transparent: true, opacity: 0.5, roughness: 0.03, metalness: 0.0, envMapIntensity: 1.6,
  });
  const bLiquid = new T.Mesh(cyl(0.0069, 0.0069, 1, 14), buretteLiquidMat);
  bLiquid.position.set(0, LAB.gradBottom, 0);
  bGrp.add(bLiquid);
  const meniscus = new T.Mesh(new T.TorusGeometry(0.0069, 0.0011, 6, 16), new T.MeshStandardMaterial({
    color: 0xf2f8ff, roughness: 0.05, transparent: true, opacity: 0.9, envMapIntensity: 2.0,
  }));
  meniscus.rotation.x = Math.PI / 2;
  bGrp.add(meniscus);

  // ---- agitateur magnétique + bécher
  shadow(0.13, 0.13, 0, 0.01, 0.9);
  const stirrer = new T.Mesh(new T.BoxGeometry(0.082, 0.018, 0.072), new T.MeshStandardMaterial({ color: 0x3b4a60, roughness: 0.45, metalness: 0.35 }));
  stirrer.position.set(0, 0.009, 0);
  root.add(stirrer);
  const plate = new T.Mesh(new T.BoxGeometry(0.062, 0.002, 0.056), M.white);
  plate.position.set(0, 0.0185, 0);
  plate.material = new T.MeshStandardMaterial({ color: 0xf2f5f9, roughness: 0.25, metalness: 0.15 });
  root.add(plate);

  const beaker = new T.Group();
  beaker.position.set(0, LAB.beakerY, 0);
  root.add(beaker);
  const GM = high ? M.glassHigh : M.glass;
  const wall = new T.Mesh(cyl(LAB.beakerR, LAB.beakerR, LAB.beakerH, 26 * S, true), GM);
  wall.position.y = LAB.beakerH / 2;
  beaker.add(wall);
  const bottom = new T.Mesh(new T.CircleGeometry(LAB.beakerR, 26 * S), GM);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.001;
  beaker.add(bottom);
  const rim = new T.Mesh(new T.TorusGeometry(LAB.beakerR, 0.0013, 6, 26 * S), M.glassEdge);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = LAB.beakerH;
  beaker.add(rim);

  const kStreak = new T.Mesh(new T.PlaneGeometry(0.0028, LAB.beakerH * 0.82),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
  kStreak.position.set(-LAB.beakerR * 0.72, LAB.beakerH * 0.5, LAB.beakerR * 0.6);
  kStreak.rotation.y = -0.8;
  beaker.add(kStreak);

  const liquid = new T.Mesh(cyl(LAB.beakerR - 0.0015, LAB.beakerR - 0.0015, 1, 26 * S), M.liquid);
  liquid.position.y = 0.004;
  beaker.add(liquid);
  const surf = new T.Mesh(new T.CircleGeometry(LAB.beakerR - 0.0015, 26 * S), new T.MeshStandardMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.7, roughness: 0.01, metalness: 0.4, envMapIntensity: 2.4,
  }));
  surf.rotation.x = -Math.PI / 2;
  beaker.add(surf);
  const bar = new T.Mesh(new T.BoxGeometry(0.013, 0.003, 0.004), M.white);
  bar.position.y = 0.006;
  beaker.add(bar);
  // ménisque : liseré clair au bord de la surface libre
  const meniscusB = new T.Mesh(new T.TorusGeometry(LAB.beakerR - 0.0016, 0.0008, 6, 26), M.glassEdge);
  meniscusB.rotation.x = Math.PI / 2;
  beaker.add(meniscusB);
  // vortex : cône retourné sous la surface, visible quand l'agitation tourne
  const vortex = new T.Mesh(new T.ConeGeometry(0.016, 0.024, 18, 1, true),
    new T.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.6, side: T.DoubleSide, roughness: 0.05, envMapIntensity: 2.0 }));
  vortex.rotation.x = Math.PI;
  beaker.add(vortex);
  // panache local : la goutte qui arrive colore localement avant de se mélanger
  const plume = new T.Mesh(new T.SphereGeometry(0.012, 12, 8),
    new T.MeshBasicMaterial({ color: 0xff7fb0, transparent: true, opacity: 0, depthWrite: false }));
  plume.scale.y = 0.45;
  beaker.add(plume);

  // ---- pH-mètre : boîtier, mât, bras, électrode
  const meter = new T.Group();
  meter.position.set(0.145, 0.05, 0.03);
  meter.rotation.y = -0.45;
  root.add(meter);
  const body = new T.Mesh(new T.BoxGeometry(0.07, 0.095, 0.03), M.dark);
  body.position.y = 0.0475;
  meter.add(body);
  const stand = new T.Mesh(new T.BoxGeometry(0.05, 0.008, 0.055), M.plastic);
  stand.position.y = 0.004;
  meter.add(stand);

  const scr = document.createElement('canvas');
  scr.width = 256; scr.height = 160;
  const sg = scr.getContext('2d');
  const scrTex = new T.CanvasTexture(scr);
  scrTex.colorSpace = T.SRGBColorSpace;
  const screen = new T.Mesh(new T.PlaneGeometry(0.054, 0.034), new T.MeshBasicMaterial({ map: scrTex }));
  screen.position.set(0, 0.068, 0.0155);
  meter.add(screen);
  function drawScreen(text, unit = 'pH') {
    sg.fillStyle = '#07130f'; sg.fillRect(0, 0, 256, 160);
    sg.strokeStyle = 'rgba(92,224,160,0.22)'; sg.lineWidth = 3; sg.strokeRect(3, 3, 250, 154);
    sg.fillStyle = '#7cf0b4'; sg.textAlign = 'right'; sg.textBaseline = 'middle';
    sg.font = '700 82px ui-monospace, monospace';
    sg.fillText(text, 198, 78);
    sg.font = '600 28px system-ui, sans-serif';
    sg.font = unit.length > 3 ? '600 22px system-ui, sans-serif' : '600 28px system-ui, sans-serif';
    sg.fillText(unit, 238, 126);
    scrTex.needsUpdate = true;
  }
  drawScreen('7.00');

  // mât du pH-mètre puis bras horizontal vers le bécher
  const mast = new T.Mesh(cyl(0.004, 0.004, 0.14, 10), M.chrome);
  mast.position.set(0.118, 0.17, 0.018);
  root.add(mast);
  const armE = new T.Mesh(new T.BoxGeometry(0.095, 0.006, 0.006), M.chrome);
  armE.position.set(0.07, 0.238, 0.011);
  root.add(armE);

  const probe = new T.Group();
  probe.position.set(0.022, 0, 0.005);
  root.add(probe);
  const probeBody = new T.Mesh(cyl(0.0032, 0.0032, 0.185, 12), M.plastic);
  probeBody.position.y = 0.14;
  probe.add(probeBody);
  const bulb = new T.Mesh(new T.SphereGeometry(0.004, 12, 8), M.glass);
  bulb.position.y = 0.042;
  probe.add(bulb);
  // cellule conductimétrique : deux plaques de platine sur un corps isolant
  const cell = new T.Group();
  cell.visible = false;
  probe.add(cell);
  const pt = new T.MeshStandardMaterial({ color: 0xe6ecf4, roughness: 0.18, metalness: 0.95, envMapIntensity: 1.6 });
  for (const dx of [-0.0042, 0.0042]) {
    const plate = new T.Mesh(new T.BoxGeometry(0.0009, 0.022, 0.016), pt);
    plate.position.set(dx, 0.030, 0);
    cell.add(plate);
  }
  const cellBody = new T.Mesh(cyl(0.0036, 0.0036, 0.05, 12), M.plastic);
  cellBody.position.y = 0.062;
  cell.add(cellBody);
  if (instrument === 'conducti') { bulb.visible = false; cell.visible = true; }
  const collar = new T.Mesh(cyl(0.0045, 0.0045, 0.012, 10), M.dark);
  collar.position.y = 0.232;
  probe.add(collar);

  // ---- flacons
  const bottle = new T.Group();
  bottle.position.set(-0.225, 0, 0.075);
  root.add(bottle);
  shadow(0.09, 0.09, -0.225, 0.075, 0.8);
  const bt = new T.Mesh(cyl(0.030, 0.030, 0.125, 18 * S), M.glass);
  bt.position.y = 0.0625; bottle.add(bt);
  const bcap = new T.Mesh(cyl(0.013, 0.015, 0.02, 12), M.gold);
  bcap.position.y = 0.135; bottle.add(bcap);
  const bLabelMat = new T.MeshBasicMaterial({ map: labelTexture(['NaOH', '0,10 mol/L']) });
  const bLabel = new T.Mesh(new T.PlaneGeometry(0.048, 0.036), bLabelMat);
  bLabel.position.set(0, 0.06, 0.0302);
  bottle.add(bLabel);

  const bottle2 = new T.Group();
  bottle2.position.set(0.235, 0, 0.065);
  root.add(bottle2);
  shadow(0.09, 0.09, 0.235, 0.065, 0.7);
  const bt2 = new T.Mesh(cyl(0.024, 0.024, 0.095, 16 * S), M.glass);
  bt2.position.y = 0.0475; bottle2.add(bt2);
  const spout = new T.Mesh(cyl(0.0035, 0.0035, 0.055, 8), M.white);
  spout.position.set(0.011, 0.12, 0); spout.rotation.z = -0.45; bottle2.add(spout);

  // ---- pipette (visible pendant le prélèvement)
  const pipette = new T.Group();
  pipette.position.set(0.03, 0.30, 0.02);
  pipette.visible = false;
  root.add(pipette);
  const pip = new T.Mesh(cyl(0.0032, 0.0032, 0.19, 10), M.glass);
  pip.position.y = 0.095; pipette.add(pip);
  const pipTop = new T.Mesh(cyl(0.0055, 0.0032, 0.02, 10), M.glass);
  pipTop.position.y = 0.20; pipette.add(pipTop);
  const pipBulb = new T.Mesh(cyl(0.0075, 0.0075, 0.05, 12), M.glass);
  pipBulb.position.y = 0.235; pipette.add(pipBulb);

  // ---- gouttes
  const dropGeo = new T.SphereGeometry(0.003, 8, 6);
  const dropMat = new T.MeshStandardMaterial({ color: 0xd6ebff, transparent: true, opacity: 0.9, roughness: 0.05 });
  const drops = [];
  for (let i = 0; i < 14; i++) {
    const d = new T.Mesh(dropGeo, dropMat);
    d.visible = false;
    d.userData = { active: false, y: 0, v: 0 };
    root.add(d);
    drops.push(d);
  }
  const stream = new T.Mesh(cyl(0.0015, 0.0015, 1, 8), dropMat.clone());
  stream.visible = false;
  root.add(stream);

  const ripples = [];
  for (let i = 0; i < 4; i++) {
    const r = new T.Mesh(new T.RingGeometry(0.004, 0.0056, 16), new T.MeshBasicMaterial({
      color: 0xcfe6ff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false,
    }));
    r.rotation.x = -Math.PI / 2;
    r.visible = false;
    root.add(r);
    ripples.push(r);
  }

  root.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = o.material && o.material.transparent;
    o.castShadow = !transparent;
    o.receiveShadow = true;
  });

  const api = {
    root, M, beaker, liquid, surf, bar, bLiquid, meniscus, probe, pipette, screen, drawScreen,
    stream, drops, ripples, knob, beakerGroup: beaker, bottle, bottle2, stirrer, plate,
    vortex, plume, meniscusB,
    setTitrantLabel(lines) {
      if (bLabelMat.map) bLabelMat.map.dispose();
      bLabelMat.map = labelTexture(lines);
      bLabelMat.needsUpdate = true;
    },
    setBuretteFraction(f) {
      const h = Math.max(0.001, f * (LAB.gradTop - LAB.gradBottom));
      bLiquid.scale.y = h;
      bLiquid.position.y = LAB.gradBottom + h / 2;
      meniscus.position.y = LAB.gradBottom + h;
      meniscus.visible = f > 0.01;
    },
    setBeakerVolume(vmL, total = 40) {
      const h = 0.006 + (vmL / total) * (LAB.beakerH - 0.02);
      liquid.scale.y = h;
      liquid.position.y = 0.002 + h / 2;
      surf.position.y = 0.002 + h;
      meniscusB.position.y = 0.002 + h;
      vortex.position.y = 0.002 + h - 0.006;
      plume.position.y = 0.002 + h - 0.004;
      return 0.002 + h;
    },
    setLiquidColor(hex, opacity) {
      M.liquid.color.setHex(hex);
      // en qualité haute, le verre transmet la scène : le liquide doit être
      // opaque pour être vu à travers, sinon la réfraction ne montre que le mur.
      // Une solution incolore fait exception : opaque, elle ressemble à du lait.
      if (HIGH && clearLiquid) {
        M.liquid.transparent = true;
        M.liquid.opacity = Math.min(0.74, opacity + 0.45);
        surf.material.transparent = true;
        surf.material.opacity = 0.5;
      } else {
        M.liquid.transparent = !HIGH;
        M.liquid.opacity = HIGH ? 1 : opacity;
        surf.material.transparent = !HIGH;
        surf.material.opacity = HIGH ? 1 : 0.7;
      }
      surf.material.color.setHex(hex);
    },
    surfaceY() { return LAB.beakerY + surf.position.y; },
  };
  return api;
}
