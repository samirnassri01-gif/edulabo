/* EduLabo — interface : consignes de montage, cadrans, feuilles (aide, mesures, exploitation). */

const fmt = (v, d = 2) => v.toFixed(d).replace('.', ',');

export function createUI({ exp, curve, actions }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    steps: $('steps'), setupPanel: $('setupPanel'), phase: $('phaseChip'), perf: $('perfChip'),
    curveWrap: document.querySelector('.curveWrap'),
    ph: $('phRead'), v: $('vRead'), b: $('bRead'),
    pourRow: $('pourRow'), pour: $('btnPour'), pourLabel: $('pourLabel'),
    speeds: $('speeds'), finishRow: $('finishRow'), finish: $('btnFinish'),
    toast: $('toast'), sheet: $('sheet'), sheetTitle: $('sheetTitle'), sheetBody: $('sheetBody'),
    sheetClose: $('sheetClose'), tapHint: $('tapHint'), mode: $('btnMode'), subtitle: $('subtitle'),
    loupe: $('loupe'), loupeCv: $('loupeCv'), readRow: $('readRow'), veSlider: $('veSlider'),
    veVal: $('veVal'), btnStir: $('btnStir'), perfChip: $('perfChip'),
    eqSense: $('eqSense'), eqLine: $('eqLine'), btnFlip: $('btnFlip'),
  };

  function stepLabels(state) {
    const acidInBeaker = state.direction !== 'acid';
    const inBeaker = acidInBeaker ? 'd\'acide chlorhydrique' : 'de soude';
    const inBurette = acidInBeaker ? 'de soude' : 'd\'acide chlorhydrique';
    return [
      `Pipetter 10,0 mL ${inBeaker} et les verser dans le bécher`,
      'Plonger l\'électrode du pH-mètre dans la solution',
      `Remplir la burette ${inBurette} jusqu'à la graduation 0`,
      'Mettre l\'agitation magnétique en route',
    ];
  }

  let lastToastAt = 0;

  // Lecture de la burette : on regarde le ménisque contre les graduations,
  // dans une fenêtre de ±0,55 mL autour de la valeur lue.
  const lctx = el.loupeCv ? el.loupeCv.getContext('2d') : null;
  function drawLoupe(mL) {
    if (!lctx) return;
    const W = 132, H = 212, span = 1.05, Ht = H - 26;
    const top = mL - span / 2;
    lctx.fillStyle = '#f4f8fd';
    lctx.fillRect(0, 0, W, H);
    // colonne de liquide (au-dessus du ménisque, la burette est pleine)
    const ym = ((mL - top) / span) * Ht;
    lctx.fillStyle = 'rgba(150,196,240,0.35)';
    lctx.fillRect(34, 0, W - 68, Math.max(0, ym));
    // graduations
    for (let i = Math.round(top * 20); i <= Math.round((top + span) * 20); i++) {
      const v = i / 20;
      if (v < 0) continue;
      const y = ((v - top) / span) * Ht;
      const major = Math.abs(v * 10 - Math.round(v * 10)) < 0.001 && Math.abs(Math.round(v * 10) % 5) === 0;
      const mid = Math.abs(v * 10 - Math.round(v * 10)) < 0.001;
      const len = major ? 30 : mid ? 20 : 11;
      lctx.strokeStyle = major ? '#101a28' : '#3d4d63';
      lctx.lineWidth = major ? 1.6 : 1;
      lctx.beginPath(); lctx.moveTo(30, y); lctx.lineTo(30 + len, y); lctx.stroke();
      if (major) {
        lctx.fillStyle = '#101a28';
        lctx.font = '600 15px ui-monospace, monospace';
        lctx.textAlign = 'left'; lctx.textBaseline = 'middle';
        lctx.fillText(v.toFixed(1).replace('.', ','), 64, y);
      }
    }
    // ménisque : arc concave, plus sombre que le verre
    lctx.strokeStyle = '#0d1725';
    lctx.lineWidth = 3;
    lctx.beginPath();
    for (let x = 34; x <= W - 34; x += 2) {
      const t = (x - 34) / (W - 68);
      const dy = -Math.sin(Math.PI * t) * 3.2;
      if (x === 34) lctx.moveTo(x, ym + dy); else lctx.lineTo(x, ym + dy);
    }
    lctx.stroke();
    // repère de lecture
    lctx.strokeStyle = 'rgba(217,154,31,0.9)';
    lctx.lineWidth = 1.5;
    lctx.beginPath(); lctx.moveTo(0, ym); lctx.lineTo(30, ym); lctx.stroke();
    // valeur, dans un bandeau
    lctx.fillStyle = '#e6eef9';
    lctx.fillRect(0, H - 24, W, 24);
    lctx.fillStyle = '#0b3b82';
    lctx.font = '700 17px ui-monospace, monospace';
    lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    lctx.fillText(mL.toFixed(2).replace('.', ','), W / 2, H - 12);
  }

  function refreshSteps(state) {
    el.steps.innerHTML = '';
    stepLabels(state).forEach((label, i) => {
      const li = document.createElement('li');
      if (state.steps[i]) li.className = 'done';
      li.innerHTML = `<span class="dot">${state.steps[i] ? '✓' : i + 1}</span><span class="lbl">${label}</span>`;
      li.addEventListener('click', () => actions.step(i));
      el.steps.appendChild(li);
    });
  }

  function toast(msg, ok = false) {
    const now = performance.now();
    if (now - lastToastAt < 1200 && !ok) return;
    lastToastAt = now;
    el.toast.textContent = msg;
    el.toast.className = 'toast' + (ok ? ' ok' : '');
    el.toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.toast.hidden = true; }, ok ? 2600 : 3400);
  }

  function openSheet(kind) {
    const r = exp.result();
    const c = exp.cfg;
    let title = '', body = '';

    if (kind === 'help') {
      title = 'Comment ça marche';
      body = `
        <p>Tu montes le poste, tu verses la soude goutte à goutte, et la courbe
        <b>pH = f(V)</b> se construit avec les points que tu relèves vraiment.</p>
        <h3>Ce qui est calculé</h3>
        <p>Le pH sort d'un bilan de charges résolu à chaque goutte :
        <span class="note">[Na⁺] + [H₃O⁺] = [A⁻] + [OH⁻]</span>, avec l'autoprotolyse de l'eau
        (K<sub>e</sub> = 10⁻¹⁴ à 25 °C). Rien n'est une animation : si tu verses trop vite,
        le pH-mètre n'a pas le temps de suivre et ta courbe est fausse.</p>
        <h3>Les lois du programme</h3>
        <p>À l'équivalence : <b>C<sub>A</sub>·V<sub>A</sub> = C<sub>B</sub>·V<sub>E</sub></b>.
        Acide fort + base forte : pH = 7 à l'équivalence. Acide faible + base forte :
        pH = 7 + ½(pK<sub>a</sub> + log C) au-dessus de 7, et le saut est moins net.</p>
        <h3>Le geste</h3>
        <p>Maintiens « Ouvrir le robinet » pour verser. Ralentis à l'approche du saut :
        une goutte vaut 0,05 mL. La loupe en bas à droite donne la lecture du ménisque
        comme à hauteur d'œil.</p>
        <h3>L'agitation compte</h3>
        <p>La soude versée n'entre dans la solution qu'au bout d'un moment : plus l'agitation
        est faible, plus la coloration et le pH traînent. Arrête l'agitateur et verse : tu verras
        la courbe se décaler.</p>`;
    } else if (kind === 'data') {
      title = 'Mesures relevées';
      const rows = exp.points.map(([v, p], i) =>
        `<tr><td>${i + 1}</td><td>${fmt(v)}</td><td>${fmt(p)}</td></tr>`).join('');
      body = exp.points.length
        ? `<p class="note">${exp.points.length} points, un par goutte versée.</p>
           <table><thead><tr><th>n°</th><th>V (mL)</th><th>pH</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<p>Aucune mesure pour l'instant. Verse la soude pour commencer.</p>`;
    } else if (kind === 'settings') {
      title = 'Réglages';
      const st = actions.stats();
      const tierName = (t) => t === 'high' ? 'Haute' : 'Légère';
      body = `
        <h3 style="margin-top:0">Qualité graphique</h3>
        <div class="setRow">
          <button class="setChip ${st.mode === 'auto' ? 'on' : ''}" data-q="auto">Automatique</button>
          <button class="setChip ${st.mode === 'high' ? 'on' : ''}" data-q="high">Haute</button>
          <button class="setChip ${st.mode === 'light' ? 'on' : ''}" data-q="light">Légère</button>
        </div>
        <p class="note">Haute : réfraction du verre, ombres dynamiques, bloom, suréchantillonnage,
        géométrie plus fine. Légère : reflets précalculés, sans ombres ni bloom.</p>
        <div class="statLine"><span>Niveau actif</span><b>${tierName(st.tier)}</b></div>
        <div class="statLine"><span>Choix au démarrage</span><b>${tierName(st.probeTier)} (${st.probeMs} ms)</b></div>
        <div class="statLine"><span>Images par seconde</span><b>${st.fps} im/s</b></div>
        <div class="statLine"><span>Temps par image</span><b>${st.ms} ms</b></div>
        <div class="statLine"><span>Compteur à l'écran</span>
          <button class="setChip ${st.fpsOn ? 'on' : ''}" data-fps="1"
            style="flex:0 0 auto;min-width:74px;padding:5px 10px">${st.fpsOn ? 'visible' : 'masqué'}</button></div>`;
    } else if (kind === 'result') {
      title = 'Exploitation';
      if (r.ve == null) {
        body = `<p>Tu n'as pas encore lu de volume équivalent. Pose la règle sur le saut de la
        courbe (le curseur sous le graphique), puis reviens ici.</p>`;
      } else {
        const ok = Math.abs(r.ecart) < 6;
        body = `
          <div class="kv"><span>Volume équivalent lu sur la courbe</span><b>V<sub>E</sub> = ${fmt(r.ve)} mL</b></div>
          <div class="kv"><span>Concentration retrouvée</span><b>C<sub>A</sub> = ${fmt(r.ca, 3)} mol/L</b></div>
          <div class="kv"><span>Valeur attendue</span><b>${fmt(r.caTheorique, 3)} mol/L</b></div>
          <div class="kv"><span>Écart</span><b style="color:${ok ? '#5ce0a0' : '#f4b942'}">${r.ecart > 0 ? '+' : ''}${fmt(r.ecart, 1)} %</b></div>
          <h3>Par le calcul</h3>
          <p class="note">C<sub>A</sub> = C<sub>B</sub> × V<sub>E</sub> / V<sub>A</sub> =
          ${fmt(c.Cb, 2)} × ${fmt(r.ve)} / ${fmt(c.Va, 1)} = ${fmt(r.ca, 3)} mol/L.</p>
          ${exp.eq ? `<div class="kv"><span>Équivalence détectée par l'app</span>
            <b style="color:#0b6b4a">${fmt(exp.eq.volume)} mL</b></div>
          <p class="note">Ta lecture et la détection automatique diffèrent de
            ${fmt(r.ve - exp.eq.volume, 2)} mL.</p>` : ''}
          <h3>Repères de l'expérience</h3>
          <div class="kv"><span>pH initial</span><b>${fmt(r.pHinitial)}</b></div>
          <div class="kv"><span>pH à l'équivalence (théorie)</span><b>${fmt(r.pHequivalent)}</b></div>
          <div class="kv"><span>Volume équivalent (théorie)</span><b>${fmt(r.veTheorique)} mL</b></div>
          <p class="note">${ok
            ? 'Le geste est propre : la lecture tombe juste.'
            : 'Écart élevé : c\'est le signe d\'un versement trop rapide près du saut, ou d\'un arrêt avant l\'équivalence.'}</p>`;
      }
    }

    el.sheetTitle.textContent = title;
    el.sheetBody.innerHTML = body;
    el.sheet.hidden = false;
    if (kind === 'settings') {
      el.sheetBody.querySelectorAll('[data-q]').forEach((b) =>
        b.addEventListener('click', () => { actions.setQuality(b.dataset.q); openSheet('settings'); }));
      const fb = el.sheetBody.querySelector('[data-fps]');
      if (fb) fb.addEventListener('click', () => { actions.toggleFps(); openSheet('settings'); });
    }
  }

  function closeSheet() { el.sheet.hidden = true; }

  // --- écouteurs
  el.steps.addEventListener('click', () => {});
  el.pour.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    actions.pour(true);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) =>
    el.pour.addEventListener(t, () => actions.pour(false)));
  el.speeds.querySelectorAll('.chip').forEach((b) => {
    b.addEventListener('click', () => {
      el.speeds.querySelectorAll('.chip').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      actions.rate(parseFloat(b.dataset.rate));
    });
  });
  el.finish.addEventListener('click', () => openSheet('result'));
  el.sheetClose.addEventListener('click', closeSheet);
  el.sheet.addEventListener('click', (e) => { if (e.target === el.sheet) closeSheet(); });
  document.getElementById('btnHelp').addEventListener('click', () => openSheet('help'));
  document.getElementById('btnSettings').addEventListener('click', () => openSheet('settings'));
  document.getElementById('btnData').addEventListener('click', () => openSheet('data'));
  document.getElementById('btnReset').addEventListener('click', () => { actions.reset(); });
  el.mode.addEventListener('click', () => actions.mode());
  el.btnStir.addEventListener('click', () => actions.stir());
  el.btnFlip.addEventListener('click', () => actions.flip());
  el.veSlider.addEventListener('input', () => actions.readVe(parseFloat(el.veSlider.value)));

  // --- mise à jour
  let lastPH = null, lastScreen = null;
  function update(s) {
    const pH = s.pH;
    if (pH !== lastPH) {
      el.ph.textContent = fmt(pH);
      el.ph.classList.toggle('warn', pH > 10.5);
      lastPH = pH;
    }
    el.v.innerHTML = `${fmt(s.vAdded)}<small> mL</small>`;
    el.b.innerHTML = `${fmt(s.burette)}<small> mL</small>`;

    const showSetup = s.phase === 'setup';
    const titrating = s.phase === 'titrate';
    el.loupe.hidden = !(titrating && s.steps[2]);
    el.btnStir.hidden = !(titrating && s.steps[3]);
    if (titrating && s.steps[2]) drawLoupe(s.burette === 25 ? 0 : 25 - s.burette);
    el.btnStir.textContent = 'Agitation : ' + (s.stir > 0.6 ? 'forte' : s.stir > 0.2 ? 'douce' : 'arrêtée');
    const showRead = titrating && s.vAdded >= 6;
    el.readRow.hidden = !showRead;
    if (showRead && document.activeElement !== el.veSlider) {
      const v = s.ve != null ? s.ve : 0;
      el.veSlider.value = String(v);
      el.veVal.textContent = fmt(v) + ' mL';
    }
    el.setupPanel.hidden = !showSetup;
    el.curveWrap.hidden = showSetup;
    el.pourRow.hidden = showSetup;
    el.finishRow.hidden = !(s.phase === 'titrate' && s.canFinish);
    el.tapHint.hidden = !(s.phase === 'titrate' && s.vAdded === 0);
    el.phase.textContent = s.phase === 'setup' ? '1 · Montage'
      : s.phase === 'done' ? '3 · Exploitation' : '2 · Dosage';

    if (s.pouring !== el.pour.classList.contains('on')) {
      el.pour.classList.toggle('on', s.pouring);
      el.pourLabel.textContent = s.pouring ? 'Refermer le robinet' : 'Ouvrir le robinet';
    }
    if (s.stepsDirty) refreshSteps(s);
    if (s.eqSense && el._eq !== s.eqSense + s.eqLine) {
      el._eq = s.eqSense + s.eqLine;
      el.eqSense.textContent = s.eqSense;
      el.eqLine.textContent = s.eqLine;
    }
    el.btnFlip.textContent = s.direction === 'acid' ? 'Acide → base' : 'Base → acide';
    if (s.mode !== el._mode) {
      el._mode = s.mode;
      el.mode.textContent = s.mode === 'strong' ? 'Acide faible' : 'Acide fort';
      el.subtitle.textContent = `Dosage acido-basique · ${s.mode === 'strong' ? 'acide fort' : 'acide faible'}`;
    }
  }

  function setPerf(text, show) {
    if (!el.perfChip) return;
    el.perfChip.hidden = !show;
    if (show) el.perfChip.textContent = text;
  }
  return { update, toast, openSheet, closeSheet, refreshSteps, setPerf };
}
