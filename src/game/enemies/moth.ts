import { angleDiff, clamp, damp } from '../../core/math';
import { THREAD } from '../../data/tuning';
import type { ThreadPoint } from '../thread';
import type { World } from '../world';
import { Enemy } from './enemy';

/** Mite : ne blesse pas, mais coupe le fil. Craintive, sauf si l'aiguille est sous la toile. */
export class Moth extends Enemy {
  readonly kind = 'moth';
  y = 0;
  private target: ThreadPoint | null = null;
  private look = 0; private calm = 0;
  private snagged = false;

  private turnTo(a: number, rate: number, dt: number) {
    this.heading += clamp(angleDiff(this.heading, a), -rate * dt, rate * dt);
  }

  protected whileStunned(dt: number) { this.y = damp(this.y, 0, 9, dt); }

  onStun(time: number) { super.onStun(time); this.target = null; this.set('idle'); }

  protected think(dt: number, w: World) {
    const n = w.needle, near = this.distTo(n.x, n.z);
    this.calm -= dt;
    if (near < 3.3 && n.mode !== 'under' && this.state !== 'flee' && this.calm <= 0) {
      this.set('flee'); this.target = null;
      this.heading = this.angleTo(n.x, n.z) + Math.PI + w.rng.range(-0.5, 0.5);
    }
    switch (this.state) {
      case 'flee':
        this.y = damp(this.y, 2.4, 8, dt);
        this.move(dt, 8.5);
        if (this.t > 0.65) { this.set('idle'); this.calm = 0.7; }
        break;
      case 'approach': {
        const p = this.target;
        if (!p || !w.thread.points.includes(p)) { this.set('idle'); this.target = null; break; }
        this.turnTo(this.angleTo(p.x, p.z), 6, dt);
        const d = this.distTo(p.x, p.z);
        this.y = damp(this.y, clamp(d * 0.5, 0.1, 2), 6, dt);
        this.move(dt, Math.min(6.2, 1.5 + d * 2.5));
        if (d < 0.45) {
          this.set('gnaw');
          if (w.mods.barbed && !this.snagged) { this.snagged = true; this.onStun(3.2); }
        }
        break;
      }
      case 'gnaw': {
        const p = this.target;
        const i = p ? w.thread.points.indexOf(p) : -1;
        if (i < 0) { this.set('idle'); this.target = null; break; }
        this.y = damp(this.y, 0.05, 12, dt);
        if (this.t > THREAD.gnawTime * w.mods.gnawTime) { w.cutThread(i, this.x, this.z); this.target = null; this.set('idle'); this.look = 1.5; }
        break;
      }
      default:
        this.y = damp(this.y, 1.7 + Math.sin(this.age * 3 + this.phase) * 0.4, 4, dt);
        this.heading += Math.sin(this.age * 1.7 + this.phase * 3) * 2.4 * dt;
        if (Math.hypot(this.x, this.z) > 19) this.turnTo(Math.atan2(-this.z, -this.x), 4, dt);
        this.move(dt, 3.8);
        this.look -= dt;
        if (this.look <= 0) {
          this.look = 0.5;
          const hit = w.thread.length > 7 ? w.thread.nearest(this.x, this.z, 9) : null;
          if (hit && hit.dist < 15) { this.target = w.thread.points[hit.index]; this.set('approach'); }
        }
    }
  }
}
