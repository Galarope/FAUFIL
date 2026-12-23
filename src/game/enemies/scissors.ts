import { angleDiff, clamp, damp } from '../../core/math';
import { ARENA_R } from '../../data/tuning';
import type { EnemyKind } from '../../data/hoops';
import type { World } from '../world';
import { Enemy } from './enemy';

/** Ciseaux : annoncent leur charge à la craie, foncent en coupant, puis restent plantés. */
export class Scissors extends Enemy {
  readonly kind: EnemyKind = 'scissors';
  r = 1.1;
  /** Ouverture des lames, 0 à 1. */
  open = 0.4;
  aim = 0; reach = 17;
  protected aimTime = 0.9; protected stuckTime = 2.8; protected chargeSpeed = 29;
  protected walk = 3.3; protected hitRadius = 1.25;
  protected cooldown = 1.6;
  private side = 1; private left = 0;

  get vulnerable() { return this.state === 'stuck'; }
  onLoop(_w: World): boolean { return this.state !== 'charge'; }
  onPierce(_w: World): boolean { if (this.state === 'stuck') { this.t = Math.max(0, this.t - 1); } this.flash = 1; return false; }
  onStun(time: number) { if (this.state !== 'charge' && this.state !== 'stuck') super.onStun(time * 0.6); }

  protected charges(_w: World) { return 1; }
  protected onChargeEnd(_w: World) {}
  private remaining = 0;

  protected think(dt: number, w: World) {
    const n = w.needle, d = this.distTo(n.x, n.z);
    switch (this.state) {
      case 'aim': {
        // Suit la cible au début, puis se fige : la fin de l'annonce est toujours fiable.
        if (this.t < this.aimTime * 0.45) {
          this.aim = this.angleTo(n.x + n.vx * 0.3, n.z + n.vz * 0.3);
          this.left = this.reachFrom(this.aim);
        }
        this.heading = this.aim;
        this.open = damp(this.open, 1, 9, dt);
        if (this.t > this.aimTime) { this.set('charge'); w.events.emit('snip', { x: this.x, z: this.z }); }
        break;
      }
      case 'charge': {
        const a = { x: this.x, z: this.z }, step = Math.min(this.left, this.chargeSpeed * dt);
        this.x += Math.cos(this.aim) * step; this.z += Math.sin(this.aim) * step;
        this.left -= step;
        this.open = 0.5 + 0.5 * Math.sin(this.t * 45);
        const ahead = this.hitRadius;
        w.sliceThread(a, { x: this.x + Math.cos(this.aim) * ahead, z: this.z + Math.sin(this.aim) * ahead });
        w.touch(this, this.hitRadius);
        if (this.left <= 0) {
          this.onChargeEnd(w);
          this.remaining--;
          if (this.remaining > 0) { this.set('aim'); this.t = this.aimTime * 0.25; }
          else { this.set('stuck'); w.cloth.ripple(this.x, this.z, 0.5); w.events.emit('stuck', { x: this.x, z: this.z }); }
        }
        break;
      }
      case 'stuck':
        this.open = damp(this.open, 0.08, 10, dt);
        if (this.t > this.stuckTime) { this.set('idle'); this.cooldown = w.rng.range(1.6, 2.8); }
        break;
      default: {
        // Tourne autour de l'aiguille à distance, sans lui foncer dessus.
        if (w.rng.chance(dt * 0.35)) this.side *= -1;
        const want = this.angleTo(n.x, n.z) + this.side * clamp(1.5 + (10 - d) * 0.14, 0.3, 2.6);
        this.heading += clamp(angleDiff(this.heading, want), -3 * dt, 3 * dt);
        this.move(dt, this.walk);
        this.open = 0.4 + 0.2 * Math.sin(this.age * 6);
        this.cooldown -= dt;
        if (this.cooldown <= 0 && d < 18) {
          this.remaining = this.charges(w); this.set('aim');
          w.events.emit('aim', { x: this.x, z: this.z });
        }
      }
    }
  }

  private reachFrom(a: number): number {
    let l = this.reach;
    while (l > 1 && Math.hypot(this.x + Math.cos(a) * l, this.z + Math.sin(a) * l) > ARENA_R - 2 - this.r) l -= 0.5;
    return l;
  }
  /** Longueur de la ligne de craie à afficher. */
  get lineLength() { return this.left; }
}
