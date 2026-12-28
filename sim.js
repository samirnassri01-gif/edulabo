/* EduLabo — état de l'expérience et déroulé du dosage.
   Aucune valeur n'est inventée pour l'affichage : le pH vient de chemistry.js,
   la courbe ne contient que les points réellement relevés. */

import { pHExact, volumeEquivalent, equivalenceFromPoints, pHMeter } from './chemistry.js';

export const MODES = {
  strong: {
    id: 'strong',
    title: 'Acide chlorhydrique + soude',
    acid: 'acide chlorhydrique HCl',
    base: 'soude NaOH',
    shortAcid: 'HCl',
    shortBase: 'NaOH',
    Ca: 0.10, Va: 10.0, Cb: 0.10, pKa: null,
    indicator: true,
    note: 'acide fort / base forte',
  },
  weak: {
    id: 'weak',
    title: 'Acide éthanoïque + soude',
    acid: 'acide éthanoïque CH₃COOH',
    base: 'soude NaOH',
    Ca: 0.10, Va: 10.0, Cb: 0.10, pKa: 4.75,
    indicator: true,
    note: 'acide faible / base forte, phénolphtaléine',
  },
};

export function equation(cfg) {
  if (cfg.id === 'weak') {
    return {
      bilan: 'CH₃COOH + NaOH → CH₃COO⁻ + Na⁺ + H₂O',
      net: 'CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O',
    };
  }
  return {
    bilan: 'HCl + NaOH → Na⁺ + Cl⁻ + H₂O',
    net: 'H₃O⁺ + OH⁻ → 2 H₂O',
  };
}

export const DROP_VOLUME = 0.05;     // mL par goutte
export const BURETTE_MAX = 25.0;     // mL

export class Experiment {
  constructor(mode = 'strong') {
    this.meter = new pHMeter();
    this.setMode(mode);
    this.reset();
  }

  setMode(mode) {
    this.mode = MODES[mode] ? mode : 'strong';
    this.cfg = MODES[this.mode];
    this.reset();
  }

  reset() {
    const c = this.cfg;
    this.phase = 'setup';            // setup | titrate | done
    this.steps = [false, false, false, false];
    this.vAdded = 0;                 // mL versés
    this.flow = 0;                   // mL/s (0 = robinet fermé)
    this.rate = 0.5;                 // débit choisi
    this.points = [];
    this.lastRecorded = -1;
    this.eq = null;
    this.veTheorique = this.direction === 'acid'
      ? (c.Cb * c.Va) / c.Ca
      : volumeEquivalent(c.Ca, c.Va, c.Cb);
    this.meter.reset();
    this.meter.setTarget(this.direction === 'acid'
      ? pHExact(c.Ca, 0, c.Cb, c.Va, c.pKa)
      : pHExact(c.Ca, c.Va, c.Cb, 0, c.pKa));
    this.meter.value = this.meter.target;
    this.drops = 0;
    this.warnedFast = false;
    this.lastSample = 0;
    this.vMixed = 0;        // volume réellement homogénéisé (ce que voit l'électrode)
    this.stir = 1;          // 0 = agitation arrêtée, 0.5 = douce, 1 = forte
    this.studentVe = null;  // volume équivalent lu par l'élève sur la courbe
    if (this.direction == null) this.direction = 'base';  // 'base' = soude dans la burette
  }

  // Volume initial dans le bécher (mL) : l'acide en sens normal, la soude en sens inverse.
  get vBeaker() { return this.cfg.Va; }
  // pH vu par l'électrode : calculé sur la part effectivement mélangée.
  // Sens 'base' : acide au bécher, soude versée. Sens 'acid' : l'inverse.
  get pH() {
    const c = this.cfg;
    return this.direction === 'base'
      ? pHExact(c.Ca, c.Va, c.Cb, this.vMixed, c.pKa)
      : pHExact(c.Ca, this.vMixed, c.Cb, c.Va, c.pKa);
  }
  get pHDelivered() {
    const c = this.cfg;
    return this.direction === 'base'
      ? pHExact(c.Ca, c.Va, c.Cb, this.vAdded, c.pKa)
      : pHExact(c.Ca, this.vAdded, c.Cb, c.Va, c.pKa);
  }
  setDirection(d) { this.direction = d === 'acid' ? 'acid' : 'base'; }
  // nom de ce qui est versé et de ce qui est dans le bécher
  get titrant() { return this.direction === 'base' ? this.cfg.base : this.cfg.acid; }
  get titrated() { return this.direction === 'base' ? this.cfg.acid : this.cfg.base; }
  // constante de temps d'homogénéisation, en secondes
  mixTau() { return this.stir > 0.6 ? 0.45 : this.stir > 0.2 ? 2.0 : 12; }
  setStir(v) { this.stir = v; }
  get pHRead() { return this.meter.read(); }
  get burette() { return Math.max(0, BURETTE_MAX - this.vAdded); }

  completeSetup(i) {
    if (i < 0 || i > 3 || this.steps[i]) return false;
    this.steps[i] = true;
    if (this.steps.every(Boolean)) {
      this.phase = 'titrate';
      // première mesure : pH de la solution avant tout versement
      this.points.push([0, this.meter.read()]);
      this.lastRecorded = 0;
    }
    return true;
  }

  setRate(r) { this.rate = r; if (this.flow > 0) this.flow = r; }
  openValve() { if (this.phase === 'titrate') this.flow = this.rate; }
  closeValve() { this.flow = 0; }

  /* Avance la simulation. Renvoie les événements de ce pas de temps. */
  update(dt) {
    const ev = { drop: 0, recorded: false, equivalence: false, empty: false, fast: false };
    if (this.phase !== 'titrate') return ev;

    if (this.flow > 0 && this.burette > 0) {
      const before = this.vAdded;
      this.vAdded = Math.min(BURETTE_MAX, this.vAdded + this.flow * dt);
      const target = this.pH;
      this.meter.setTarget(target);
      ev.drop = Math.floor(this.vAdded / DROP_VOLUME) - Math.floor(before / DROP_VOLUME);

      // un point par goutte, avec la valeur affichée à cet instant
      const step = Math.floor(this.vAdded / DROP_VOLUME);
      if (step > Math.floor(this.lastRecorded / DROP_VOLUME)) {
        this.points.push([+this.vAdded.toFixed(3), this.meter.read()]);
        this.lastRecorded = this.vAdded;
        ev.recorded = true;
      }
      if (this.burette <= 0) { this.flow = 0; ev.empty = true; }
    } else {
      this.meter.setTarget(this.pH);
    }

    // homogénéisation : la soude versée entre dans la solution avec un retard
    // d'autant plus long que l'agitation est faible
    const tau = this.mixTau();
    this.vMixed += (this.vAdded - this.vMixed) * (1 - Math.exp(-dt / tau));

    this.meter.update(dt);

    // équivalence : seulement quand le saut a été franchi et lu
    if (!this.eq) {
      const found = equivalenceFromPoints(this.points);
      if (found && found.slope > 1.2) {
        this.eq = found;
        ev.equivalence = true;
      }
    }
    return ev;
  }

  /* Ce que l'élève peut lire à l'écran, avec l'erreur du pH-mètre. */
  reading() { return this.meter.read(); }

  /* Exploitation : volume équivalent retenu, concentration retrouvée. */
  result() {
    const c = this.cfg;
    const ve = this.studentVe != null ? this.studentVe : (this.eq ? this.eq.volume : null);
    const ca = ve != null ? (c.Cb * ve) / c.Va : null;
    return {
      ve,
      ca,
      caTheorique: c.Ca,
      veTheorique: this.veTheorique,
      ecart: ca != null ? ((ca - c.Ca) / c.Ca) * 100 : null,
      pHinitial: this.direction === 'acid'
        ? pHExact(c.Ca, 0, c.Cb, c.Va, c.pKa)
        : pHExact(c.Ca, c.Va, c.Cb, 0, c.pKa),
      pHequivalent: this.direction === 'acid'
        ? pHExact(c.Ca, this.veTheorique, c.Cb, c.Va, c.pKa)
        : pHExact(c.Ca, c.Va, c.Cb, this.veTheorique, c.pKa),
    };
  }

  /* Couleur du liquide : phénolphtaléine incolore sous pH 8,2, rose au-dessus. */
  liquidColor() {
    if (!this.cfg.indicator) return { hex: 0xd6ecff, opacity: 0.3 };
    const p = this.pH;
    if (p < 8.2) return { hex: 0xd6ecff, opacity: 0.3 };      // limpide, comme de l'eau
    const t = Math.min(1, (p - 8.2) / 0.9);
    // du rose clair au rose franc de la phénolphtaléine
    const r = Math.round(244 + (214 - 244) * t);
    const g = Math.round(120 - 100 * t);
    const b = Math.round(170 - 60 * t);
    return { hex: (r << 16) | (g << 8) | b, opacity: 0.55 + 0.4 * t };
  }
}
