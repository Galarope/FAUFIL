import { angleDiff, clamp, damp } from '../core/math';
import { ARENA_R, NEEDLE } from '../data/tuning';
import type { World } from './world';

export interface Steer { x: number; z: number; dive: boolean }

export class Needle {
  x = 0; z = 4; y = 0; vy = 0;
  heading = -Math.PI / 2; speed = 6;
  mode: 'over' | 'under' | 'air' = 'over';
  hp: number; maxHp: number;
  breath = 1; breathMax = 1;
  invuln = 0; underTime = 0; airTime = 0;
  /** Profondeur affichée sous la toile (0 à 1). */
  depth = 0;
  shield = false;
  private held = false; private regenWait = 0; private exhausted = false;

  constructor(maxHp: number) { this.hp = this.maxHp = maxHp; }

  get vx() { return Math.cos(this.heading) * this.speed; }
  get vz() { return Math.sin(this.heading) * this.speed; }

  update(dt: number, s: Steer, w: World) {
    const m = w.mods, mag = Math.min(1, Math.hypot(s.x, s.z));
    this.breathMax = NEEDLE.breath * m.breath;
    this.invuln = Math.max(0, this.invuln - dt);

    const turn = this.mode === 'air' ? NEEDLE.airTurn : NEEDLE.turn;
    if (mag > 0.15) {
      const d = angleDiff(this.heading, Math.atan2(s.z, s.x));
      this.heading += clamp(d * 11 * dt, -turn * dt, turn * dt);
    }
    const mul = this.mode === 'under' ? NEEDLE.underSpeed : this.mode === 'air' ? NEEDLE.airSpeed : 1;
    let goal = (mag > 0.15 ? NEEDLE.cruise * (0.55 + 0.45 * mag) : NEEDLE.idle) * mul * m.speed;
    if (this.mode === 'over') {
      const e = 0.5, c = Math.cos(this.heading) * e, n = Math.sin(this.heading) * e;
      goal *= 1 - clamp((w.cloth.base(this.x + c, this.z + n) - w.cloth.base(this.x - c, this.z - n)) * 0.45, -0.22, 0.22);
    }
    this.speed = damp(this.speed, goal, NEEDLE.accel, dt);

    const pressed = s.dive && !this.held;
    this.held = s.dive;
    if (!s.dive) this.exhausted = false;

    if (this.mode === 'over') {
      this.regenWait -= dt;
      if (this.regenWait <= 0) this.breath = Math.min(1, this.breath + dt * NEEDLE.breathRegen / NEEDLE.breath);
      if ((pressed || (s.dive && !this.exhausted)) && this.breath > NEEDLE.minBreath) this.dive(w);
    } else if (this.mode === 'under') {
      this.underTime += dt;
      this.breath = Math.max(0, this.breath - dt / this.breathMax);
      if (this.breath <= 0) this.exhausted = true;
      if ((!s.dive && this.underTime > 0.12) || this.breath <= 0) this.leap(w);
    } else {
      this.airTime += dt;
      this.vy -= NEEDLE.gravity * (s.dive && this.vy < 6 ? 2.1 : 1) * dt;
    }

    this.x += this.vx * dt; this.z += this.vz * dt;
    this.collide(w);

    const h = w.cloth.height(this.x, this.z);
    if (this.mode === 'air') {
      this.y += this.vy * dt;
      if (this.y <= h && this.vy < 0) this.land(w, h, s.dive);
    } else this.y = h;
    this.depth = damp(this.depth, this.mode === 'under' ? 1 : 0, 18, dt);

    if (this.mode === 'over') {
      const t = w.cloth.tearAt(this.x, this.z, -0.35);
      if (t) { this.launch(9); w.hurt('tear'); }
    }
  }

  private dive(w: World) {
    this.mode = 'under'; this.underTime = 0;
    w.cloth.ripple(this.x, this.z, 0.22);
    w.events.emit('dive', { x: this.x, z: this.z });
  }

  private leap(w: World) {
    const k = clamp(this.underTime / NEEDLE.leapCharge, 0, 1);
    this.launch((NEEDLE.leapMin + (NEEDLE.leapMax - NEEDLE.leapMin) * k) * w.mods.leap);
    this.regenWait = 0.25;
    w.cloth.ripple(this.x, this.z, 0.3 + k * 0.3);
    w.events.emit('leap', { x: this.x, z: this.z, power: k });
    w.pierce(this.x, this.z, NEEDLE.pierceRadius * w.mods.pierceRadius);
  }

  launch(vy: number) { this.mode = 'air'; this.airTime = 0; this.vy = vy; }

  private land(w: World, h: number, dive: boolean) {
    this.y = h; this.vy = 0; this.mode = 'over';
    const force = clamp(this.airTime / 0.9, 0.2, 1);
    w.cloth.ripple(this.x, this.z, force * 0.5);
    w.events.emit('land', { x: this.x, z: this.z, force });
    if (this.airTime > 0.3) w.stun(this.x, this.z, NEEDLE.stunRadius * w.mods.stunRadius);
    if (dive && this.breath > NEEDLE.minBreath) this.dive(w);
  }

  private collide(w: World) {
    const d = Math.hypot(this.x, this.z), max = ARENA_R - 0.9;
    if (d > max) {
      const nx = this.x / d, nz = this.z / d;
      this.x = nx * max; this.z = nz * max;
      // On glisse le long du cercle au lieu de s'y arrêter.
      const out = Math.cos(this.heading) * nx + Math.sin(this.heading) * nz;
      if (out > 0) {
        const tx = Math.cos(this.heading) - nx * out, tz = Math.sin(this.heading) - nz * out;
        if (Math.hypot(tx, tz) > 0.05) this.heading = Math.atan2(tz, tx);
      }
    }
    if (this.mode === 'under') return;
    for (const b of w.studs) {
      const dx = this.x - b.x, dz = this.z - b.z, l = Math.hypot(dx, dz) || 1, r = b.r + 0.35;
      if (l > r || this.y > w.cloth.base(b.x, b.z) + 1.3) continue;
      const nx = dx / l, nz = dz / l, into = Math.cos(this.heading) * nx + Math.sin(this.heading) * nz;
      this.x = b.x + nx * r; this.z = b.z + nz * r;
      if (into < 0) {
        this.heading = Math.atan2(Math.sin(this.heading) - 2 * into * nz, Math.cos(this.heading) - 2 * into * nx);
        if (into < -0.45) { this.speed *= 1.15; b.wobble = 1; w.events.emit('bump', { x: this.x, z: this.z }); }
      }
    }
  }
}
