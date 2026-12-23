import { clamp, damp } from '../../core/math';
import { ARENA_R } from '../../data/tuning';
import type { World } from '../world';
import { Enemy } from './enemy';

const CROUCH = 0.55, FLIGHT = 0.75;

/** Dé à coudre : vise la trajectoire de l'aiguille et frappe la toile. Insensible aux piqûres. */
export class Thimble extends Enemy {
  readonly kind = 'thimble';
  r = 1.3;
  tx = 0; tz = 0; squash = 1;
  private sx = 0; private sz = 0;

  get aiming() { return this.state === 'crouch' || this.state === 'hop'; }
  onLoop() { return this.y < 1.4; }
  onPierce(w: World) { this.flash = 1; w.events.emit('clang', { x: this.x, z: this.z }); return false; }
  onStun(time: number) { if (this.state === 'idle') super.onStun(time * 0.7); }

  protected think(dt: number, w: World) {
    const n = w.needle;
    if (this.state === 'crouch') {
      this.squash = damp(this.squash, 0.7, 10, dt);
      if (this.t > CROUCH) { this.set('hop'); this.sx = this.x; this.sz = this.z; w.events.emit('hop', { x: this.x, z: this.z }); }
    } else if (this.state === 'hop') {
      const k = clamp(this.t / FLIGHT, 0, 1);
      this.x = this.sx + (this.tx - this.sx) * k; this.z = this.sz + (this.tz - this.sz) * k;
      this.y = Math.sin(k * Math.PI) * 5.5;
      this.squash = damp(this.squash, 1.15, 10, dt);
      if (k >= 1) {
        this.y = 0; this.squash = 0.6; this.set('idle');
        w.slam(this.x, this.z);
      }
    } else {
      this.squash = damp(this.squash, 1, 8, dt);
      if (this.t > 1.7) {
        let dx = n.x + n.vx * 0.8 - this.x, dz = n.z + n.vz * 0.8 - this.z;
        const d = Math.hypot(dx, dz), k = Math.min(1, 12 / (d || 1));
        dx *= k; dz *= k;
        this.tx = this.x + dx; this.tz = this.z + dz;
        const l = Math.hypot(this.tx, this.tz), max = ARENA_R - 3;
        if (l > max) { this.tx *= max / l; this.tz *= max / l; }
        this.set('crouch');
      }
    }
  }
}
