/* EduLabo — tracé de la courbe pH = f(V) sur un canvas 2D.
   Aucune fonction tracée d'avance : on ne dessine que les points réellement
   relevés, dans l'ordre où l'élève les a obtenus. */

export class CurveView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.points = [];
    this.eq = null;
    this.cursor = null;
    this.autoVe = null;
    this.vNow = 0;
    this.xMax = 20;
    this.hoverV = null;
    this.resize();
  }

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

  setPoints(pts) { this.points = pts; this.draw(); }
  setEquivalence(eq) { this.eq = eq; this.draw(); }
  setCursor(v) { this.cursor = v; this.draw(); }
  setAutoVe(v) { this.autoVe = v; this.draw(); }
  setCurrent(v) { this.vNow = v; this.draw(); }

  draw() {
    const g = this.ctx, w = this.w, h = this.h;
    if (!g || !w) return;
    const padL = 30, padR = 9, padT = 12, padB = 16;
    const iw = w - padL - padR, ih = h - padT - padB;
    const xMax = this.xMax, yMax = 14;
    const X = (v) => padL + (v / xMax) * iw;
    const Y = (p) => padT + ih - (p / yMax) * ih;

    g.clearRect(0, 0, w, h);
    g.fillStyle = '#f5f8fd';
    g.fillRect(0, 0, w, h);

    // grille
    g.strokeStyle = '#d3ddec';
    g.lineWidth = 1;
    for (let v = 0; v <= xMax; v += 5) {
      g.beginPath(); g.moveTo(X(v), padT); g.lineTo(X(v), padT + ih); g.stroke();
    }
    for (let p = 0; p <= yMax; p += 2) {
      g.beginPath(); g.moveTo(padL, Y(p)); g.lineTo(padL + iw, Y(p)); g.stroke();
    }
    // axes
    g.strokeStyle = '#9aabc4';
    g.beginPath();
    g.moveTo(padL, padT); g.lineTo(padL, padT + ih); g.lineTo(padL + iw, padT + ih);
    g.stroke();

    // graduations
    g.fillStyle = '#4a5c78';
    g.font = '9.5px ui-monospace, monospace';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let p = 0; p <= yMax; p += 4) g.fillText(String(p), padL - 4, Y(p));
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let v = 0; v <= xMax; v += 5) g.fillText(String(v), X(v), padT + ih + 4);
    g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.fillText('V (mL)', padL + iw - 2, padT + ih - 3);
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('pH', padL + 3, padT + 2);

    // équivalence
    if (this.eq) {
      const xe = X(Math.min(this.eq.volume, xMax));
      g.save();
      g.strokeStyle = 'rgba(180,120,20,0.85)';
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(xe, padT); g.lineTo(xe, padT + ih); g.stroke();
      g.restore();
      g.fillStyle = '#8a5a06';
      g.font = '700 9.5px ui-monospace, monospace';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(`V_E ${this.eq.volume.toFixed(2).replace('.', ',')} mL`, Math.min(xe + 3, w - 74), padT + 2);
    }

    // équivalence détectée par l'app
    if (this.autoVe != null && this.autoVe > 0) {
      const xa = X(Math.min(this.autoVe, xMax));
      g.save();
      g.strokeStyle = '#12805c';
      g.lineWidth = 1.4;
      g.setLineDash([2, 3]);
      g.beginPath(); g.moveTo(xa, padT); g.lineTo(xa, padT + ih); g.stroke();
      g.restore();
      g.fillStyle = '#0b6b4a';
      g.font = '700 9px ui-monospace, monospace';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(`auto ${this.autoVe.toFixed(2).replace('.', ',')}`, Math.min(xa + 3, w - 62), padT + ih - 22);
    }

    // règle posée par l'élève
    if (this.cursor != null && this.cursor > 0) {
      const xc = X(Math.min(this.cursor, xMax));
      g.save();
      g.strokeStyle = '#d97706';
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(xc, padT); g.lineTo(xc, padT + ih); g.stroke();
      g.restore();
      g.fillStyle = '#8a5a06';
      g.font = '700 9.5px ui-monospace, monospace';
      g.textAlign = 'right'; g.textBaseline = 'bottom';
      g.fillText(`V_E ${this.cursor.toFixed(2).replace('.', ',')} mL`, Math.min(xc + 72, w - 3), padT + 13);
    }

    // position courante
    if (this.vNow > 0 && this.vNow <= xMax) {
      g.strokeStyle = 'rgba(30,80,190,0.18)';
      g.beginPath(); g.moveTo(X(this.vNow), padT); g.lineTo(X(this.vNow), padT + ih); g.stroke();
    }

    // courbe
    if (this.points.length) {
      g.strokeStyle = '#1246c8';
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.beginPath();
      let started = false;
      for (const [v, p] of this.points) {
        const x = X(Math.min(v, xMax)), y = Y(Math.max(0, Math.min(yMax, p)));
        if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#c07a12';
      for (const [v, p] of this.points) {
        if (v > xMax) continue;
        g.beginPath();
        g.arc(X(v), Y(Math.max(0, Math.min(yMax, p))), 1.7, 0, Math.PI * 2);
        g.fill();
      }
      // dernier point mis en avant
      const last = this.points[this.points.length - 1];
      if (last && last[0] <= xMax) {
        g.fillStyle = '#0b3b82';
        g.beginPath();
        g.arc(X(last[0]), Y(Math.max(0, Math.min(yMax, last[1]))), 2.6, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.fillStyle = '#7c8ca6';
      g.font = '11px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('les points apparaîtront à chaque goutte versée', padL + iw / 2, padT + ih / 2);
    }
  }
}
