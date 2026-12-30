/* EduLabo — moteur des circuits électriques (3AC loi d'Ohm, 2BAC RC, RL, RLC).
   Tout sort des équations du programme : aucune courbe n'est dessinée d'avance,
   les points viennent de ce que l'élève relève. */

export const KINDS = {
  ohm: {
    id: 'ohm', title: 'Loi d\'Ohm', level: '3AC', file: 'ohm',
    sub: 'U = R × I', unit: 'A',
  },
  rc: {
    id: 'rc', title: 'Charge d\'un condensateur', level: '2BAC PC / SM', file: 'rc',
    sub: 'u_C(t) = E (1 − e^(−t/τ))', unit: 'V',
  },
  rl: {
    id: 'rl', title: 'Établissement du courant', level: '2BAC PC / SM', file: 'rl',
    sub: 'i(t) = (E/R)(1 − e^(−t/τ))', unit: 'A',
  },
  rlc: {
    id: 'rlc', title: 'Oscillations libres', level: '2BAC PC / SM', file: 'rlc',
    sub: 'T₀ = 2π√(LC)', unit: 'V',
  },
};

export const R_CHOICES = [47, 100, 220];        // Ω
export const E_MAX = 12;                        // V

/* ---- loi d'Ohm : régime permanent ---- */
export function ohmCurrent(E, R) { return E / R; }

/* ---- RC : charge à courant imposé par la résistance ---- */
export function rcVoltage(E, R, C, t) { return E * (1 - Math.exp(-t / (R * C))); }
export function rcTau(R, C) { return R * C; }

/* ---- RL : établissement du courant ---- */
export function rlCurrent(E, R, L, t) { return (E / R) * (1 - Math.exp(-t / (L / R))); }
export function rlTau(R, L) { return L / R; }

/* ---- RLC : oscillations libres amorties ----
   Régime pseudo-périodique : u(t) = E·e^(−t/τd)·cos(ωt), avec
   ω = √(1/LC − (R/2L)²). Si l'amortissement est trop fort, le régime
   est apériodique : on le dit au lieu de dessiner une fausse sinusoïde. */
export function rlcOmega(L, C, R) {
  const w0 = 1 / Math.sqrt(L * C);
  const alpha = R / (2 * L);
  const disc = w0 * w0 - alpha * alpha;
  return { w0, alpha, w: disc > 0 ? Math.sqrt(disc) : 0, periodic: disc > 0 };
}
export function rlcVoltage(E, L, C, R, t) {
  const { alpha, w, periodic } = rlcOmega(L, C, R);
  if (!periodic) return E * Math.exp(-alpha * t) * (1 + alpha * t);
  return E * Math.exp(-alpha * t) * Math.cos(w * t);
}

/* Période propre et pseudo-période, en secondes. */
export function rlcPeriod(L, C, R) {
  const { w, w0, periodic } = rlcOmega(L, C, R);
  return periodic ? (2 * Math.PI) / w : (2 * Math.PI) / w0;
}

/* ---- appareils de mesure ----
   Un voltmètre et un ampèremètre de paillasse : résolution finie, petite
   dérive de lecture. Ils ne bougent pas instantanément. */
export class Meter {
  constructor({ tau = 0.12, resolution = 0.01, noiseAbs = 0.001, noiseRel = 0 } = {}) {
    this.tau = tau; this.resolution = resolution;
    this.noiseAbs = noiseAbs; this.noiseRel = noiseRel;
    this.value = 0; this.target = 0;
  }
  setTarget(v) { this.target = v; }
  update(dt) {
    this.value += (this.target - this.value) * (1 - Math.exp(-dt / this.tau));
    // interrupteur ouvert : l'aiguille revient exactement à zéro
    if (this.target === 0 && Math.abs(this.value) < 1e-4) this.value = 0;
  }
  read() {
    if (this.value === 0 && this.target === 0) return 0;
    const amp = this.noiseAbs + this.noiseRel * Math.abs(this.value);
    const n = (Math.random() * 2 - 1) * amp;
    const r = Math.round((this.value + n) / this.resolution) * this.resolution;
    return +r.toFixed(3);
  }
  reset() { this.value = 0; this.target = 0; }
}

/* Ajustement linéaire y = a·x + b, pour la droite U = R·I. */
export function linearFit(points) {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y] of points) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-12) return null;
  const a = (n * sxy - sx * sy) / den;
  return { a, b: (sy - a * sx) / n };
}
