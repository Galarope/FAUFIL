import type { Boss } from './enemies/boss';
import type { Steer } from './needle';
import type { World } from './world';

/**
 * Pilote automatique : anime l'écran-titre et joue les parties de test.
 * Vise une cible, s'en approche par une tangente, puis tourne autour.
 */
export class Autopilot {
  private cx = 0; private cz = 0; private r = 5; private t = 0; private dir = 1; private diveFor = 0;
  constructor(private readonly free = false) {}

  private choose(w: World) {
    const n = w.needle; this.t = 0;
    const spots: { x: number; z: number; r: number; v: number }[] = [];
    if (this.free) {
      // Reste au-dessus ou au-dessous du titre brodé.
      const up = w.rng.chance(0.55);
      spots.push({ x: w.rng.range(-12, 12), z: up ? w.rng.range(-17, -12) : w.rng.range(9, 13), r: w.rng.range(2.6, 4.2), v: 1 });
    } else {
      const boss = w.enemies.find(e => e.kind === 'boss') as Boss | undefined;
      if (boss?.vulnerable) spots.push({ x: boss.x, z: boss.z, r: 3.6, v: 1000 });
      for (const t of w.openTears) spots.push({ x: t.x, z: t.z, r: t.r + 1.8, v: 30 });
      for (const e of w.enemies) if (e.kind !== 'boss' && e.emerge >= 1)
        spots.push({ x: e.x, z: e.z, r: 4.2, v: 14 + 6 * w.enemies.filter(o => Math.hypot(o.x - e.x, o.z - e.z) < 4).length });
      if (w.spec.objective === 'cover') for (let i = 0; i < 8; i++) {
        const a = w.rng.range(0, 6.28), d = w.rng.range(0, 19), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (!w.cloth.isSewn(x, z)) spots.push({ x, z, r: 6.4, v: 36 });
      }
      if (!spots.length) spots.push({ x: 0, z: 0, r: 7, v: 1 });
    }
    const near = (s: { x: number; z: number; v: number }) => s.v - Math.hypot(s.x - n.x, s.z - n.z);
    const s = spots.sort((a, b) => near(b) - near(a))[0];
    this.r = s.r;
    const l = Math.hypot(s.x, s.z), max = 24.4 - s.r, k = l > max ? max / l : 1;
    this.cx = s.x * k; this.cz = s.z * k;
    const cross = Math.cos(n.heading) * (s.z - n.z) - Math.sin(n.heading) * (s.x - n.x);
    this.dir = cross > 0 ? 1 : -1;
  }

  reset() { this.t = 99; }

  steer(dt: number, w: World): Steer {
    const n = w.needle;
    this.t += dt; this.diveFor -= dt;
    if (this.t > 6.5) this.choose(w);
    const dx = n.x - this.cx, dz = n.z - this.cz, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx);
    // Loin : vers la tangente du cercle. Près : suivre le cercle en corrigeant l'écart.
    const lead = d > this.r * 1.6 ? Math.acos(Math.min(1, this.r / d)) : 0.55;
    const ta = d > this.r * 1.6 ? a + this.dir * lead : a + this.dir * lead;
    let sx = this.cx + Math.cos(ta) * this.r - n.x, sz = this.cz + Math.sin(ta) * this.r - n.z;
    const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;

    if (this.free) {
      if (this.diveFor < -5) this.diveFor = 0.5;
      return { x: sx, z: sz, dive: this.diveFor > 0 && d > this.r * 2 };
    }
    // Esquives : obstacles et accrocs droit devant, charges, ondes.
    const fx = n.x + Math.cos(n.heading) * 2.4, fz = n.z + Math.sin(n.heading) * 2.4;
    if (n.mode === 'over') {
      if (w.cloth.tearAt(fx, fz, 0.3) || w.enemies.some(e => (e.kind === 'larva' && Math.hypot(e.x - fx, e.z - fz) < 1.8)
        || (e.state === 'charge' && Math.hypot(e.x - n.x, e.z - n.z) < 9))) this.diveFor = 0.4;
      if (w.waves.some(v => Math.hypot(v.x - n.x, v.z - n.z) - v.age * 13 < 4.5)) this.diveFor = 0.13;
    }
    return { x: sx, z: sz, dive: this.diveFor > 0 };
  }
}
