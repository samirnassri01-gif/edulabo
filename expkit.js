/* EduLabo — briques communes aux expériences (hors dosage, qui garde son propre code).
   Feuille (aide, réglages, résultats), bandeau d'information, gestion des deux
   paliers de qualité, et tracé 2D générique. Rien ici ne calcule de chimie. */

export const fmt = (v, d = 2) => (v == null || !isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));

/* ---------------- bandeau + feuille ---------------- */
export function createChrome() {
  const toastEl = document.getElementById('toast');
  const sheetEl = document.getElementById('sheet');
  const titleEl = document.getElementById('sheetTitle');
  const bodyEl = document.getElementById('sheetBody');
  const closeEl = document.getElementById('sheetClose');
  let lastAt = 0;

  function toast(msg, ok = false) {
    const now = performance.now();
    if (now - lastAt < 1100 && !ok) return;
    lastAt = now;
    toastEl.textContent = msg;
    toastEl.className = 'toast' + (ok ? ' ok' : '');
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.hidden = true; }, ok ? 2800 : 3600);
  }

  function sheet(title, html, onMount) {
    titleEl.textContent = title;
    bodyEl.innerHTML = html;
    sheetEl.hidden = false;
    if (onMount) onMount(bodyEl);
  }
  function close() { sheetEl.hidden = true; }
  closeEl.addEventListener('click', close);
  sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) close(); });
  const help = document.getElementById('btnHelp');
  if (help) help.addEventListener('click', () => sheet._help && sheet._help());

  return { toast, sheet, close };
}

/* ---------------- deux paliers de qualité ---------------- */
/* Le palier est choisi par une sonde de temps par image au démarrage,
   puis peut être forcé dans les réglages. Les chiffres affichés sont
   mesurés, jamais simulés. */
export function makeQuality({ stage, onRebuild, chrome, title = 'Réglages' }) {
  let tier = 'light';
  let mode = 'auto';
  let fpsOn = false;
  let emaMs = 16.7;
  const probe = { tier: 'light', ms: 0, done: false, n: 0, sum: 0 };

  function apply(t, m = 'manual') {
    tier = t === 'high' ? 'high' : 'light';
    mode = m;
    stage.setTier(tier);
    onRebuild(tier === 'high');
  }

  function probeTick(now, rawMs) {
    if (probe.done || now < 1200) return;
    probe.n++; probe.sum += rawMs;
    if (probe.n >= 24 || now > 7200) {
      probe.ms = probe.n ? probe.sum / probe.n : emaMs;
      probe.tier = probe.ms < 20 ? 'high' : 'light';
      probe.done = true;
      apply(probe.tier, 'auto');
    }
  }

  const stats = () => ({
    tier, mode, probeTier: probe.tier, probeMs: probe.ms.toFixed(1),
    ms: emaMs.toFixed(1), fps: Math.round(1000 / Math.max(1, emaMs)), fpsOn,
  });

  function settingsHTML() {
    const st = stats();
    const name = (t) => (t === 'high' ? 'Haute' : 'Légère');
    return `
      <h3 style="margin-top:0">Qualité graphique</h3>
      <div class="setRow">
        <button class="setChip ${st.mode === 'auto' ? 'on' : ''}" data-q="auto">Automatique</button>
        <button class="setChip ${st.mode === 'high' ? 'on' : ''}" data-q="high">Haute</button>
        <button class="setChip ${st.mode === 'light' ? 'on' : ''}" data-q="light">Légère</button>
      </div>
      <p class="note">Haute : verre réfractant, ombres dynamiques, bloom, géométrie plus fine.
      Légère : reflets précalculés, sans ombres ni bloom.</p>
      <div class="statLine"><span>Niveau actif</span><b>${name(st.tier)}</b></div>
      <div class="statLine"><span>Choix au démarrage</span><b>${name(st.probeTier)} (${st.probeMs} ms)</b></div>
      <div class="statLine"><span>Images par seconde</span><b>${st.fps} im/s</b></div>
      <div class="statLine"><span>Temps par image</span><b>${st.ms} ms</b></div>
      <div class="statLine"><span>Compteur à l'écran</span>
        <button class="setChip ${st.fpsOn ? 'on' : ''}" data-fps="1"
          style="flex:0 0 auto;min-width:74px;padding:5px 10px">${st.fpsOn ? 'visible' : 'masqué'}</button></div>`;
  }

  function openSettings() {
    chrome.sheet(title, settingsHTML(), (body) => {
      body.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
        const q = b.dataset.q;
        if (q === 'auto') apply(probe.done ? probe.tier : 'light', 'auto');
        else apply(q, q);
        openSettings();
      }));
      const fb = body.querySelector('[data-fps]');
      if (fb) fb.addEventListener('click', () => { fpsOn = !fpsOn; setPerf('', false); openSettings(); });
    });
  }

  const perfEl = document.getElementById('perfChip');
  function setPerf(text, show) {
    if (!perfEl) return;
    perfEl.hidden = !show;
    if (show) perfEl.textContent = text;
  }

  const gear = document.getElementById('btnSettings');
  if (gear) gear.addEventListener('click', openSettings);

  return {
    apply, probeTick, stats, setPerf, openSettings,
    get tier() { return tier; },
    get fpsOn() { return fpsOn; },
    setEma(v) { emaMs = emaMs * 0.9 + v * 0.1; },
    get emaMs() { return emaMs; },
  };
}

/* ---------------- tracé 2D générique ---------------- */
/* Une seule courbe à la fois, avec des repères verticaux. Le tracé ne contient
   que les points qu'on lui donne : aucun modèle n'est dessiné d'avance. */
export class Plot {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.points = [];
    this.markers = [];
    this.cursor = null;
    this.xMin = 0; this.xMax = 20; this.yMin = 0; this.yMax = 14;
    this.xLabel = 'V (mL)'; this.yLabel = 'pH';
    this.xStep = 5; this.yStep = 2;
    this.color = '#0b6b4a';
    this.resize();
  }

  config(c) { Object.assign(this, c); this.draw(); }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 120;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
    this.draw();
  }

  setPoints(p) { this.points = p; this.draw(); }
  setMarkers(m) { this.markers = m || []; this.draw(); }
  setCursor(v) { this.cursor = v; this.draw(); }

  X(v) {
    const padL = 34, padR = 10;
    const iw = this.w - padL - padR;
    return padL + ((v - this.xMin) / (this.xMax - this.xMin)) * iw;
  }
  Y(y) {
    const padT = 12, padB = 17;
    const ih = this.h - padT - padB;
    return padT + ih - ((y - this.yMin) / (this.yMax - this.yMin)) * ih;
  }

  draw() {
    const g = this.ctx, w = this.w, h = this.h;
    if (!g || !w) return;
    const padL = 34, padR = 10, padT = 12, padB = 17;
    const iw = w - padL - padR, ih = h - padT - padB;

    g.clearRect(0, 0, w, h);
    g.fillStyle = '#f5f8fd';
    g.fillRect(0, 0, w, h);

    g.strokeStyle = '#d3ddec';
    g.lineWidth = 1;
    const gx = Math.max(1, Math.round((this.xMax - this.xMin) / this.xStep));
    for (let i = 0; i <= gx; i++) {
      const v = this.xMin + i * this.xStep;
      g.beginPath(); g.moveTo(this.X(v), padT); g.lineTo(this.X(v), padT + ih); g.stroke();
    }
    const gy = Math.max(1, Math.round((this.yMax - this.yMin) / this.yStep));
    for (let i = 0; i <= gy; i++) {
      const p = this.yMin + i * this.yStep;
      g.beginPath(); g.moveTo(padL, this.Y(p)); g.lineTo(padL + iw, this.Y(p)); g.stroke();
    }
    g.strokeStyle = '#9aabc4';
    g.beginPath();
    g.moveTo(padL, padT); g.lineTo(padL, padT + ih); g.lineTo(padL + iw, padT + ih);
    g.stroke();

    g.fillStyle = '#4a5c78';
    g.font = '9.5px ui-monospace, monospace';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    const yLab = Math.max(1, Math.round((this.yMax - this.yMin) / this.yStep));
    const yDec = this.yStep >= 1 ? 0 : this.yStep >= 0.1 ? 1 : 2;
    for (let i = 0; i <= yLab; i++) {
      const v = this.yMin + i * this.yStep;
      g.fillText(this.yFmt ? this.yFmt(v) : v.toFixed(yDec).replace('.', ','), padL - 4, this.Y(v));
    }
    g.textAlign = 'center'; g.textBaseline = 'top';
    const nx = Math.max(1, Math.round((this.xMax - this.xMin) / this.xStep));
    const xDec = this.xStep >= 1 ? 0 : this.xStep >= 0.1 ? 1 : this.xStep >= 0.01 ? 2 : 3;
    for (let i = 0; i <= nx; i++) {
      const v = this.xMin + i * this.xStep;
      const label = this.xFmt ? this.xFmt(v) : v.toFixed(xDec).replace('.', ',');
      const x = this.X(v);
      // les extrémités sont alignées vers l'intérieur pour ne pas être coupées
      g.textAlign = i === 0 ? 'left' : i === nx ? 'right' : 'center';
      g.fillText(label, Math.min(Math.max(x, padL), padL + iw), padT + ih + 4);
    }
    g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.fillText(this.xLabel, padL + iw - 2, padT + ih - 3);
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(this.yLabel, padL + 3, padT + 2);

    // repères verticaux (équivalence, seuils)
    for (const m of this.markers) {
      if (m.x < this.xMin || m.x > this.xMax) continue;
      const x = this.X(m.x);
      g.save();
      g.strokeStyle = m.color || 'rgba(180,120,20,0.85)';
      g.lineWidth = 1.4;
      g.setLineDash(m.dashed === false ? [] : [4, 3]);
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ih); g.stroke();
      g.restore();
      if (m.label) {
        g.fillStyle = m.color || '#8a5a10';
        g.font = '600 9px system-ui, sans-serif';
        g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText(m.label, Math.min(x + 3, padL + iw - 46), padT + 2);
      }
    }

    // courbe
    if (this.points.length > 1) {
      g.strokeStyle = this.color;
      g.lineWidth = 1.8;
      g.lineJoin = 'round';
      g.beginPath();
      this.points.forEach(([x, y], i) => {
        if (i === 0) g.moveTo(this.X(x), this.Y(y));
        else g.lineTo(this.X(x), this.Y(y));
      });
      g.stroke();
      g.fillStyle = this.color;
      for (const [x, y] of this.points) {
        g.beginPath(); g.arc(this.X(x), this.Y(y), 1.6, 0, Math.PI * 2); g.fill();
      }
    } else if (this.points.length === 1) {
      const [x, y] = this.points[0];
      g.fillStyle = this.color;
      g.beginPath(); g.arc(this.X(x), this.Y(y), 2.2, 0, Math.PI * 2); g.fill();
    }

    // curseur de l'élève
    if (this.cursor != null && this.cursor >= this.xMin && this.cursor <= this.xMax) {
      const x = this.X(this.cursor);
      g.save();
      g.strokeStyle = '#d99a1f';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ih); g.stroke();
      g.restore();
    }
  }
}

/* ---------------- petites aides d'interface ---------------- */
export function stepsPanel(host, labels, state, onStep) {
  host.innerHTML = '';
  labels.forEach((label, i) => {
    const li = document.createElement('li');
    if (state[i]) li.className = 'done';
    li.innerHTML = `<span class="dot">${state[i] ? '✓' : i + 1}</span><span class="lbl">${label}</span>`;
    li.addEventListener('click', () => onStep(i));
    host.appendChild(li);
  });
}
