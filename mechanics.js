/* EduLabo — moteur de mécanique (vague 3) : chute libre, projectile, pendule simple.
   Tout sort des équations du programme (2BAC PC / SM) : aucune trajectoire n'est
   dessinée d'avance, les points viennent du temps qui s'écoule réellement. */

export const G = 9.81; // m·s⁻²

export const MECH_KINDS = {
  chute: {
    id: 'chute', title: 'Chute libre', level: '2BAC PC / SM',
    sub: 'h(t) = h₀ − ½ g t²   ·   v(t) = g t',
    yLabel: 'hauteur h (m)', xLabel: 't (s)',
  },
  projectile: {
    id: 'projectile', title: 'Tir d\'un projectile', level: '2BAC PC / SM',
    sub: 'y(x) = y₀ + x·tan α − g x² / (2 v₀² cos² α)',
    yLabel: 'hauteur y (m)', xLabel: 'portée x (m)',
  },
  pendule: {
    id: 'pendule', title: 'Pendule simple', level: '2BAC PC / SM',
    sub: 'T₀ = 2π√(L/g)',
    yLabel: 'angle θ (°)', xLabel: 't (s)',
  },
};

/* ---------------- chute libre (sans vitesse initiale) ---------------- */
export function chuteTime(h0, g = G) { return Math.sqrt((2 * h0) / g); }
export function chuteSpeed(h0, g = G) { return Math.sqrt(2 * g * h0); }
export function chuteHeight(h0, t, g = G) {
  const h = h0 - 0.5 * g * t * t;
  return h > 0 ? h : 0;
}
export function chuteVelocity(t, g = G) { return g * t; }

/* ---------------- projectile (dans un plan vertical) ---------------- */
export function projectilePoint(v0, alphaDeg, y0, t, g = G) {
  const a = (alphaDeg * Math.PI) / 180;
  return {
    x: v0 * Math.cos(a) * t,
    y: y0 + v0 * Math.sin(a) * t - 0.5 * g * t * t,
    vx: v0 * Math.cos(a),
    vy: v0 * Math.sin(a) - g * t,
  };
}

/* temps de vol : on cherche l'instant où y repasse à 0 */
export function projectileFlightTime(v0, alphaDeg, y0, g = G) {
  const a = (alphaDeg * Math.PI) / 180;
  const vy = v0 * Math.sin(a);
  return (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
}
export function projectileRange(v0, alphaDeg, y0, g = G) {
  const a = (alphaDeg * Math.PI) / 180;
  return v0 * Math.cos(a) * projectileFlightTime(v0, alphaDeg, y0, g);
}
export function projectileApex(v0, alphaDeg, y0, g = G) {
  const a = (alphaDeg * Math.PI) / 180;
  const vy = v0 * Math.sin(a);
  return { x: (v0 * Math.cos(a) * vy) / g, y: y0 + (vy * vy) / (2 * g) };
}

/* ---------------- pendule simple (petites oscillations) ---------------- */
export function pendulumOmega(L, g = G) { return Math.sqrt(g / L); }
export function pendulumPeriod(L, g = G) { return 2 * Math.PI * Math.sqrt(L / g); }
/* écart relatif de la période réelle pour une amplitude θ₀ (rad) */
export function pendulumPeriodCorrection(theta0Rad) { return 1 + (theta0Rad * theta0Rad) / 16; }
export function pendulumAngle(theta0Deg, L, t, g = G) {
  return theta0Deg * Math.cos(pendulumOmega(L, g) * t);
}
/* vitesse au passage par la verticale : v = θ₀√(gL) */
export function pendulumSpeed(theta0Deg, L, g = G) {
  return ((theta0Deg * Math.PI) / 180) * Math.sqrt(g * L);
}

/* ---------------- réglages proposés ---------------- */
export const CHOICES = {
  chute: { h0: [0.5, 1, 2], g: [G] },
  projectile: { v0: [5, 10, 15], alpha: [30, 45, 60], y0: [0, 1] },
  pendule: { L: [0.5, 1, 1.5], theta0: [10, 20] },
};
