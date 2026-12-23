import { angleDiff, clamp } from '../../core/math';
import type { P2 } from '../../core/geometry2d';
import type { World } from '../world';
import { Enemy } from './enemy';

/** Larve : défait la broderie sur son passage. Se met en boule quand on la pique. */
export class Larva extends Enemy {
  readonly kind = 'larva';
  r = 0.9;
  /** Traînée du corps, de la tête vers la queue. */
  readonly trail: P2[] = [];
  curled = false;
  private goal: P2 | null = null;
  private bite = 0;

  protected whileStunned() {}

  onPierce(): boolean {
    if (this.curled) return true;
    this.curled = true; this.stunned = 3; this.flash = 1;
    return false;
  }

  protected think(dt: number, w: World) {
    this.curled = false;
    if (!this.goal || this.t > 7 || this.distTo(this.goal.x, this.goal.z) < 1) {
      this.goal = w.cloth.findSewn(w.rng);
      if (!this.goal) {
        const a = w.rng.range(0, 6.28), d = w.rng.range(3, 18);
        this.goal = { x: Math.cos(a) * d, z: Math.sin(a) * d };
      }
      this.t = 0;
    }
    this.heading += clamp(angleDiff(this.heading, this.angleTo(this.goal.x, this.goal.z)), -2.2 * dt, 2.2 * dt);
    const eating = w.cloth.isSewn(this.x, this.z);
    // Avance par à-coups, comme une chenille.
    this.move(dt, (eating ? 1.5 : 2.6) * (0.55 + 0.9 * Math.max(0, Math.sin(this.age * 7))));
    this.bite -= dt;
    if (eating && this.bite <= 0) {
      this.bite = 0.22;
      if (w.cloth.fillDisc(this.x, this.z, 1.05, false) > 0) w.events.emit('unravel', { x: this.x, z: this.z });
    }
    const last = this.trail[0];
    if (!last || Math.hypot(last.x - this.x, last.z - this.z) > 0.12) {
      this.trail.unshift({ x: this.x, z: this.z });
      if (this.trail.length > 30) this.trail.pop();
    }
    w.touch(this, 0.9);
  }
}
