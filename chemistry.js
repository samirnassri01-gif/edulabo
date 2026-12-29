/* EduLabo — moteur de calcul acido-basique.
   Pas d'animation décorative : le pH sort d'un bilan de charges résolu
   numériquement, avec l'autoprotolyse de l'eau. */

export const KW = 1e-14;          // produit ionique de l'eau à 25 °C
export const T_KELVIN = 298.15;

/* pH exact d'un mélange acide monoprotique (fort ou faible) + base forte.
   Ca, Cb en mol/L ; Va, Vb en mL ; pKa = null pour un acide fort.
   Bilan de charges : [Na+] + [H+] = [A-] + [OH-]
   avec [A-] = CtA·Ka/(Ka+[H+]) et [OH-] = Kw/[H+].
   f([H+]) est strictement croissante : dichotomie en échelle log. */
export function pHExact(Ca, Va, Cb, Vb, pKa = null) {
  const Vt = Va + Vb;
  if (Vt <= 0) return 7;
  const CtA = (Ca * Va) / Vt;      // concentration totale de l'acide
  const CtB = (Cb * Vb) / Vt;      // apport de soude (Na+)
  const Ka = pKa == null ? 1e6 : Math.pow(10, -pKa);
  const f = (h) => h + CtB - (CtA * Ka) / (Ka + h) - KW / h;
  let lo = 1e-16, hi = 1;
  for (let i = 0; i < 90; i++) {
    const mid = Math.sqrt(lo * hi);
    if (f(mid) > 0) hi = mid; else lo = mid;
  }
  const h = Math.sqrt(lo * hi);
  return -Math.log10(h);
}

/* Volume équivalent théorique (mL). */
export function volumeEquivalent(Ca, Va, Cb) {
  return (Ca * Va) / Cb;
}

/* Courbe théorique pour l'affichage de contrôle (pas de 0,05 mL). */
export function theoreticalCurve(Ca, Va, Cb, Vmax, pKa = null, step = 0.05) {
  const pts = [];
  for (let v = 0; v <= Vmax + 1e-9; v += step) {
    pts.push([+v.toFixed(3), pHExact(Ca, Va, Cb, v, pKa)]);
  }
  return pts;
}

/* Point d'équivalence de la courbe expérimentale : maximum de |ΔpH/ΔV|,
   affiné par interpolation parabolique sur les trois pentes voisines.
   Renvoie { volume, pH, slope } ou null si la courbe n'a pas encore de saut lisible. */
export function equivalenceFromPoints(points) {
  if (!points || points.length < 5) return null;
  const d = [];                       // pentes entre points consécutifs
  for (let i = 0; i < points.length - 1; i++) {
    const dv = points[i + 1][0] - points[i][0];
    if (dv <= 1e-9) continue;
    d.push({ v: (points[i][0] + points[i + 1][0]) / 2, s: Math.abs(points[i + 1][1] - points[i][1]) / dv, i });
  }
  if (d.length < 3) return null;
  let k = 0;
  for (let i = 1; i < d.length; i++) if (d[i].s > d[k].s) k = i;
  if (d[k].s < 2.5) return null;      // saut trop faible : équivalence pas encore franchie
  // il faut aussi que la courbe se calme après le saut, sinon on lit trop tôt
  let flattened = false;
  for (let i = k + 1; i < d.length; i++) {
    if (d[i].s < d[k].s * 0.35) { flattened = true; break; }
  }
  if (!flattened) return null;
  let vE = d[k].v;
  if (k > 0 && k < d.length - 1) {
    const s0 = d[k - 1].s, s1 = d[k].s, s2 = d[k + 1].s;
    const denom = s0 - 2 * s1 + s2;
    const h = d[k + 1].v - d[k].v;
    if (Math.abs(denom) > 1e-12) {
      vE = d[k].v + (0.5 * h * (s0 - s2)) / denom;
      vE = Math.max(points[0][0], Math.min(points[points.length - 1][0], vE));
    }
  }
  // pH interpolé au volume équivalent
  let pH = 7;
  for (let i = 0; i < points.length - 1; i++) {
    if (vE >= points[i][0] && vE <= points[i + 1][0]) {
      const t = (vE - points[i][0]) / ((points[i + 1][0] - points[i][0]) || 1e-9);
      pH = points[i][1] + t * (points[i + 1][1] - points[i][1]);
      break;
    }
  }
  return { volume: vE, pH, slope: d[k].s };
}

/* Concentration déduite de l'équivalence : Ca = Cb·Ve/Va. */
export function concentrationFromVe(Cb, Ve, Va) {
  return (Cb * Ve) / Va;
}

/* ================= Conductimétrie =================
   Conductivités molaires ioniques limites à 25 °C, en S·m²/mol.
   Ce sont les valeurs de tables ; elles servent au calcul, pas à l'affichage. */
export const LAMBDA = {
  H: 0.03498, OH: 0.01980, Na: 0.00501, Cl: 0.00763,
};

/* Conductivité d'un mélange acide fort + base forte, en mS/cm.
   σ = Σ λi·Ci avec Ci en mol/m³, puis conversion 1 S/m = 10 mS/cm.
   Les concentrations viennent du même bilan que le pH : rien n'est tracé d'avance. */
export function conductivity(Ca, Va, Cb, Vb) {
  const Vt = (Va + Vb) / 1000;              // litres
  if (Vt <= 0) return 0;
  const nA = (Ca * Va) / 1000;              // mol d'acide versés au départ
  const nB = (Cb * Vb) / 1000;              // mol de soude versées
  let nH, nOH;
  if (Math.abs(nB - nA) < 1e-12) { nH = Math.sqrt(KW); nOH = nH; }   // neutralité exacte
  else if (nB < nA) { nH = (nA - nB) / Vt; nOH = KW / nH; }
  else { nOH = (nB - nA) / Vt; nH = KW / nOH; }
  const cNa = nB / Vt, cCl = nA / Vt;       // mol/L
  const sigma = (LAMBDA.H * nH + LAMBDA.OH * nOH + LAMBDA.Na * cNa + LAMBDA.Cl * cCl) * 1000;
  return sigma * 10;                        // mS/cm
}

/* Conductimètre de paillasse : réponse plus lente que le pH-mètre,
   résolution 0,01 mS/cm, bruit de lecture. */
export class ConductivityMeter {
  constructor({ tau = 0.30, noise = 0.02, resolution = 0.01 } = {}) {
    this.tau = tau; this.noise = noise; this.resolution = resolution;
    this.value = 0; this.target = 0;
  }
  setTarget(v) { this.target = v; }
  update(dt) { this.value += (this.target - this.value) * (1 - Math.exp(-dt / this.tau)); }
  read() {
    const n = (Math.random() * 2 - 1) * this.noise;
    const r = Math.round((this.value + n) / this.resolution) * this.resolution;
    return Math.max(0, +r.toFixed(2));
  }
  reset() { this.value = 0; this.target = 0; }
}

/* Point d'équivalence conductimétrique : intersection des deux droites.
   On repère le minimum de σ, puis on ajuste une droite sur les 3 derniers
   millilitres avant ce minimum et une sur les 2 premiers après, et on les croise.
   Ajuster sur toute la courbe serait faux : la dilution la courbe. */
export function conductiEquivalence(points) {
  if (!points || points.length < 10) return null;
  let kMin = 0;
  for (let i = 1; i < points.length; i++) if (points[i][1] < points[kMin][1]) kMin = i;
  const vMin = points[kMin][0];
  if (vMin - points[0][0] < 2.5) return null;                       // pas assez de recul à gauche
  if (points[points.length - 1][0] - vMin < 1.2) return null;       // remontée trop courte

  const fit = (arr) => {
    const n = arr.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const [x, y] of arr) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
    const den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-9) return null;
    const a = (n * sxy - sx * sy) / den;
    return { a, b: (sy - a * sx) / n };
  };

  const L = points.filter((p) => p[0] >= vMin - 3 && p[0] <= vMin);
  const R = points.filter((p) => p[0] >= vMin && p[0] <= vMin + 2);
  if (L.length < 4 || R.length < 4) return null;
  const left = fit(L);
  const right = fit(R);
  if (!left || !right) return null;
  if (!(right.a > 0.1 && left.a < -0.1)) return null;               // pentes de signes opposés
  const vE = (right.b - left.b) / (left.a - right.a);
  if (!isFinite(vE) || vE < vMin - 2.5 || vE > vMin + 2.5) return null;
  return { volume: vE, slopeL: left.a, slopeR: right.a, vMin };
}

/* ================= pH papier et dilution =================
   Couleur d'un papier indicateur universel, interpolée sur l'échelle usuelle. */
const PAPER = [
  [1, 0xd81e05], [3, 0xf07400], [5, 0xf3d400], [6, 0xc6dc00],
  [7, 0x2ea043], [8, 0x009e8c], [9, 0x1c62b8], [11, 0x3b3fa8], [13, 0x6a1d8c],
];
export function pHPaperColor(pH) {
  const p = Math.max(1, Math.min(13, pH));
  for (let i = 0; i < PAPER.length - 1; i++) {
    const [p0, c0] = PAPER[i], [p1, c1] = PAPER[i + 1];
    if (p >= p0 && p <= p1) {
      const t = (p - p0) / (p1 - p0);
      const r = Math.round(((c0 >> 16) & 255) + (((c1 >> 16) & 255) - ((c0 >> 16) & 255)) * t);
      const g = Math.round(((c0 >> 8) & 255) + (((c1 >> 8) & 255) - ((c0 >> 8) & 255)) * t);
      const b = Math.round((c0 & 255) + ((c1 & 255) - (c0 & 255)) * t);
      return (r << 16) | (g << 8) | b;
    }
  }
  return 0x2ea043;
}

/* ---- Modèle du pH-mètre (ce que l'élève lit) ----
   Électrode du commerce : temps de réponse ~1 s, résolution 0,01,
   dérive de ±0,01 pH. On ne simule pas le vieillissement ni l'étalonnage. */
export class pHMeter {
  constructor({ tau = 0.35, noise = 0.012, resolution = 0.01 } = {}) {
    this.tau = tau; this.noise = noise; this.resolution = resolution;
    this.value = 7; this.target = 7;
  }
  setTarget(v) { this.target = v; }
  update(dt) {
    const a = 1 - Math.exp(-dt / this.tau);
    this.value += (this.target - this.value) * a;
  }
  read() {
    const n = (Math.random() * 2 - 1) * this.noise;
    const r = Math.round((this.value + n) / this.resolution) * this.resolution;
    return Math.max(0, Math.min(14, +r.toFixed(2)));
  }
  reset() { this.value = 7; this.target = 7; }
}
