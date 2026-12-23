import type { EnemyKind } from '../../data/hoops';
import { ARENA_R } from '../../data/tuning';
import type { World } from '../world';

export abstract class Enemy {
  abstract readonly kind: EnemyKind;
  x: number; z: number;
  /** Hauteur au-dessus de la toile. */
  y = 0;
  heading: number; r = 0.8;
  state = 'emerge'; t = 0; age = 0;
  stunned = 0; dead = false; flash = 0;
  /** 0 à 1 : sortie de l'accroc. */
  emerge = 0;
  readonly phase: number;

  constructor(x: number, z: number, w: World) {
    this.x = x; this.z = z;
    this.heading = w.rng.range(0, Math.PI * 2);
    this.phase = w.rng.range(0, 10);
  }

  set(state: string) { this.state = state; this.t = 0; }

  update(dt: number, w: World) {
    this.age += dt; this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.emerge < 1) {
      this.emerge = Math.min(1, this.emerge + dt * 1.7);
      if (this.emerge >= 1 && this.state === 'emerge') this.set('idle');
      return;
    }
    if (this.stunned > 0) { this.stunned -= dt; this.whileStunned(dt, w); return; }
    this.think(dt, w);
    const d = Math.hypot(this.x, this.z), max = ARENA_R - 0.8 - this.r;
    if (d > max) { this.x *= max / d; this.z *= max / d; }
  }

  protected abstract think(dt: number, w: World): void;
  protected whileStunned(_dt: number, _w: World) {}

  move(dt: number, speed: number) {
    this.x += Math.cos(this.heading) * speed * dt;
    this.z += Math.sin(this.heading) * speed * dt;
  }
  protected angleTo(x: number, z: number) { return Math.atan2(z - this.z, x - this.x); }
  protected distTo(x: number, z: number) { return Math.hypot(x - this.x, z - this.z); }

  /** Une boucle vient de l'entourer : vrai si la capture est acceptée. */
  onLoop(_w: World): boolean { return true; }
  /** Transpercé par le dessous : vrai si cela suffit à l'éliminer. */
  onPierce(_w: World): boolean { return true; }
  onStun(time: number) { this.stunned = Math.max(this.stunned, time); }
}
