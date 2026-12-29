/* EduLabo — rendu, caméra et contrôle tactile.
   Un seul canvas, pas d'ombres dynamiques, ratio de pixels plafonné :
   c'est ce qui tient sur un téléphone d'entrée de gamme sans chauffer. */

import * as THREE from './three.module.min.js';
import { EffectComposer } from './EffectComposer.js';
import { RenderPass } from './RenderPass.js';
import { UnrealBloomPass } from './UnrealBloomPass.js';

export function createStage(canvas, onTap) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe6ef);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 12);
  let tier = 'light';
  let composer = null, bloom = null;

  // environnement : une seule texture équirectangulaire, générée une fois.
  // C'est ce qui donne au verre des reflets et des arêtes lisibles, pour
  // beaucoup moins cher qu'un rendu de réfraction (voir le rapport).
  const ec = document.createElement('canvas');
  ec.width = 256; ec.height = 128;
  const eg = ec.getContext('2d');
  const egr = eg.createLinearGradient(0, 0, 0, 128);
  egr.addColorStop(0, '#dceaff');
  egr.addColorStop(0.42, '#a9c0dc');
  egr.addColorStop(0.5, '#8d8674');
  egr.addColorStop(1, '#4a3d2c');
  eg.fillStyle = egr; eg.fillRect(0, 0, 256, 128);
  eg.fillStyle = 'rgba(255,255,255,0.95)'; eg.fillRect(26, 6, 66, 38);
  eg.fillStyle = 'rgba(255,236,200,0.9)'; eg.fillRect(148, 12, 48, 32);
  eg.fillStyle = 'rgba(190,225,255,0.8)'; eg.fillRect(212, 26, 34, 26);
  const envTex = new THREE.CanvasTexture(ec);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  scene.environment = envTex;

  // --- lumière : une ambiante froide, une directionnelle, un appoint chaud
  const hemi = new THREE.HemisphereLight(0xdceaff, 0x5a4630, 0.42);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff3e2, 2.25);
  key.position.set(0.62, 1.05, 0.78);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -0.55; key.shadow.camera.right = 0.55;
  key.shadow.camera.top = 0.55; key.shadow.camera.bottom = -0.55;
  key.shadow.camera.near = 0.2; key.shadow.camera.far = 2.4;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ec6ff, 1.9);
  rim.position.set(-0.85, 0.75, -0.95);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(0.95, 0.35, -0.15);
  scene.add(fill);

  // --- sol sombre (plan large, très peu coûteux)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshStandardMaterial({ color: 0x9a8f7e, roughness: 0.95 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.045;
  scene.add(floor);

  // mur du fond : dégradé peint une fois, aucune lumière dessus
  const wc = document.createElement('canvas');
  wc.width = 8; wc.height = 128;
  const wg = wc.getContext('2d');
  const wgrad = wg.createLinearGradient(0, 0, 0, 128);
  wgrad.addColorStop(0, '#e8edf4');
  wgrad.addColorStop(0.55, '#d3dae4');
  wgrad.addColorStop(1, '#bcc5d2');
  wg.fillStyle = wgrad; wg.fillRect(0, 0, 8, 128);
  const wallTex = new THREE.CanvasTexture(wc);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.4),
    new THREE.MeshBasicMaterial({ map: wallTex })
  );
  wall.position.set(0, 0.6, -0.30);
  scene.add(wall);

  // crédence : bande plus sombre derrière la paillasse, pour détacher le verre
  const splash = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x9fadc0, roughness: 0.8 })
  );
  splash.position.set(0, 0.21, -0.295);
  scene.add(splash);

  // --- caméra orbitale bornée
  const target = new THREE.Vector3(-0.005, 0.215, 0);
  const view = { radius: 0.78, polar: 1.46, azimuth: 0.0 };
  function applyCamera() {
    const r = view.radius;
    camera.position.set(
      target.x + r * Math.sin(view.polar) * Math.sin(view.azimuth),
      target.y + r * Math.cos(view.polar),
      target.z + r * Math.sin(view.polar) * Math.cos(view.azimuth)
    );
    camera.lookAt(target);
  }
  applyCamera();

  const pointers = new Map();
  let lastDist = 0, lastMid = null, moved = 0, downAt = 0;

  function pointerXY(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pointerXY(e));
    moved = 0; downAt = performance.now();
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      lastDist = Math.hypot(a.x - b.x, a.y - b.y);
      lastMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const q = pointerXY(e);
    const dx = q.x - p.x, dy = q.y - p.y;
    pointers.set(e.pointerId, q);
    moved += Math.abs(dx) + Math.abs(dy);

    if (pointers.size === 1) {
      view.azimuth = Math.max(-0.75, Math.min(0.75, view.azimuth - dx * 0.005));
      view.polar = Math.max(1.05, Math.min(1.52, view.polar - dy * 0.004));
      applyCamera();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastDist > 0) {
        view.radius = Math.max(0.62, Math.min(1.45, view.radius * (lastDist / dist)));
        applyCamera();
      }
      lastDist = dist;
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    lastDist = 0;
    if (pointers.size === 0 && moved < 12 && performance.now() - downAt < 450 && onTap) {
      const q = pointerXY(e);
      onTap(q.x / q.w, q.y / q.h, q);
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // --- redimensionnement
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement);
  resize();

  // --- qualité : ratio plafonné, et baisse automatique si la machine souffre
  let quality = 'auto';
  let ratio = Math.min(window.devicePixelRatio || 1, 1.6);
  renderer.setPixelRatio(ratio);
  resize();

  // ---- niveaux de qualité
  function buildComposer() {
    if (composer) return;
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.42, 1.05);
    composer.addPass(bloom);
    composer.setSize(renderer.domElement.width, renderer.domElement.height);
  }
  function dropComposer() {
    if (!composer) return;
    composer.passes.forEach((p) => p.dispose && p.dispose());
    composer = null; bloom = null;
  }
  function setTier(t) {
    tier = t === 'high' ? 'high' : 'light';
    if (tier === 'high') {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.88;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      buildComposer();
    } else {
      renderer.shadowMap.enabled = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      dropComposer();
    }
    resize();
  }

  let frames = 0, acc = 0, slow = 0;
  function tickPerf(dt) {
    if (quality !== 'auto') return;
    frames++; acc += dt;
    if (acc > 2) {
      const fps = frames / acc;
      if (fps < 32) slow++; else slow = 0;
      if (slow >= 2 && ratio > 1) {
        ratio = 1; renderer.setPixelRatio(1); resize();
      }
      frames = 0; acc = 0;
    }
  }

  function setQuality(q) {
    quality = q;
    ratio = q === 'low' ? 0.9 : q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.6);
    renderer.setPixelRatio(ratio);
    resize();
  }

  return {
    renderer, scene, camera, target, view, resize, setQuality, applyCamera,
    get tier() { return tier; },
    setTier,
    render() {
      if (tier === 'high' && composer) composer.render();
      else renderer.render(scene, camera);
    },
    tickPerf,
    get fps() { return frames && acc ? frames / acc : 0; },
    dispose() { ro.disconnect(); renderer.dispose(); },
  };
}

/* Projette un point du monde en coordonnées écran (fractions 0..1). */
export function projectToScreen(camera, vec3, w, h) {
  const v = vec3.clone().project(camera);
  return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, z: v.z };
}
