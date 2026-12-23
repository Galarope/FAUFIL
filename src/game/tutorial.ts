import type { Input } from '../core/input';
import type { Hud } from '../ui/hud';
import type { World } from './world';

/** Apprentissage par le geste : chaque consigne disparaît quand on l'a réussie. */
export class Tutorial {
  active = true;
  private step = 0; private moved = 0; private done = { loop: false, leap: false, mend: false }; private shown = ''; private rest = 3;

  constructor(private readonly w: World, private readonly hud: Hud, private readonly input: Input, private readonly finish: () => void) {
    w.calm = true;
    w.events.on('loop', () => { if (this.step >= 1) this.done.loop = true; }).on('leap', () => { if (this.step >= 2) this.done.leap = true; }).on('mend', () => { this.done.mend = true; });
  }

  private text(): string {
    const d = this.input.device;
    switch (this.step) {
      case 0: return d === 'pad' ? 'Dirigez l’aiguille avec le <kbd>stick gauche</kbd>' : 'Dirigez l’aiguille avec <kbd>ZQSD</kbd>, les flèches, ou le <kbd>clic gauche</kbd> maintenu';
      case 1: return 'Tournez en rond et recoupez votre fil : la boucle se ferme et brode la toile';
      case 2: return `Maintenez ${d === 'pad' ? '<kbd>A</kbd>' : d === 'mouse' ? 'le <kbd>clic droit</kbd>' : '<kbd>Espace</kbd>'} pour plonger sous la toile, relâchez pour bondir`;
      default: return 'Des accrocs percent la toile. Tracez une boucle autour de chacun pour les repriser';
    }
  }

  update(dt: number) {
    if (!this.active) return;
    if (this.rest > 0) { this.rest -= dt; return; }
    const n = this.w.needle;
    if (this.step === 0 && n.speed > 7) this.moved += dt;
    const ok = [this.moved > 1.4, this.done.loop, this.done.leap, this.done.mend][this.step];
    if (ok) {
      this.step++; this.shown = '';
      if (this.step > 3) { this.active = false; this.w.calm = false; this.hud.tip(null); this.finish(); return; }
      this.hud.tip(null); this.rest = 0.45; return;
    }
    const t = this.text(); if (t !== this.shown) { this.shown = t; this.hud.tip(t); }
  }
}
