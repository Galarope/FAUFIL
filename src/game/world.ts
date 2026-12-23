import { Emitter } from '../core/events';
import { centroid, distToPolygon, pointInPolygon, type P2 } from '../core/geometry2d';
import { Rng } from '../core/rng';
import { layoutHoop, type EnemyKind, type HoopSpec, type Spot } from '../data/hoops';
import type { Mods } from '../data/notions';
import { ARENA_R, COMBO, NEEDLE, RIPPLE_SPEED, THREAD } from '../data/tuning';
import { Cloth, type Tear } from './cloth';
import { Boss } from './enemies/boss';
import type { Enemy } from './enemies/enemy';
import { Larva } from './enemies/larva';
import { Moth } from './enemies/moth';
import { Scissors } from './enemies/scissors';
import { Thimble } from './enemies/thimble';
import { Needle, type Steer } from './needle';
import { Thread, type Loop, type ThreadPoint } from './thread';

export interface LoopResult {
  poly: P2[]; center: P2; area: number; fresh: number; captured: Enemy[]; mended: Tear[];
  combo: number; points: number;
}
export type HurtCause = 'tear' | 'touch' | 'wave';
export interface WorldEvents {
  dive: P2; leap: P2 & { power: number }; land: P2 & { force: number }; bump: P2;
  loop: LoopResult; capture: { e: Enemy }; pierceKill: { e: Enemy }; mend: { t: Tear }; cut: { points: ThreadPoint[]; x: number; z: number };
  hurt: P2 & { cause: HurtCause; hp: number }; shield: P2; coin: P2; heal: P2; spawn: { e: Enemy };
  tear: { t: Tear }; unravel: P2; aim: P2; snip: P2; stuck: P2; hop: P2; slam: P2; clang: P2;
  bossHit: P2 & { hits: number }; won: null; lost: null;
}
export interface Stud extends Spot { wobble: number }
export interface Coin extends P2 { vx: number; vz: number; y: number; vy: number; age: number; hue: number }
export interface Wave extends P2 { age: number; hit: boolean }

export const WAVE_RADIUS = 9.5;
const CAPS: Record<EnemyKind, number> = { moth: 9, larva: 3, scissors: 2, thimble: 1, boss: 1 };

/** Simulation d'un tambour. Ne connaît ni le rendu, ni le son, ni l'interface. */
export class World {
  readonly events = new Emitter<WorldEvents>();
  readonly cloth: Cloth; readonly thread = new Thread(); readonly needle: Needle;
  readonly rng: Rng;
  enemies: Enemy[] = []; studs: Stud[] = []; coins: Coin[] = []; waves: Wave[] = [];
  time = 0; score = 0; buttons = 0; captures = 0; mends = 0; bestLoop = 0;
  combo = 0; comboTime = 0;
  state: 'play' | 'won' | 'lost' = 'play';
  /** Suspend les apparitions (tutoriel, écran-titre). */
  calm = false;
  private spawnTimer = 2.2; private emptyFor = 0;

  constructor(readonly spec: HoopSpec, readonly mods: Mods, hp: number, maxHp: number) {
    this.rng = new Rng(spec.seed);
    this.cloth = new Cloth(spec.seed);
    this.needle = new Needle(maxHp);
    this.needle.hp = Math.min(hp, maxHp);
    this.needle.shield = mods.thimble;
    this.thread.maxLength = THREAD.length * mods.threadLength;
    this.thread.hem = mods.hem;
    const l = layoutHoop(spec);
    this.studs = l.buttons.map(b => ({ ...b, wobble: 0 }));
    for (const t of l.tears) this.cloth.addTear(t.x, t.z, t.r, this.rng);
    if (spec.objective === 'boss') {
      const b = new Boss(0, -13, this);
      this.enemies.push(b);
    }
  }

  get openTears() { return this.cloth.tears.filter(t => !t.mended); }
  /** Avancement de l'objectif. */
  get progress(): number {
    switch (this.spec.objective) {
      case 'mend': return this.mends;
      case 'cover': return Math.floor(this.cloth.coverage);
      case 'hunt': return this.captures;
      case 'boss': return (this.enemies.find(e => e instanceof Boss) as Boss | undefined)?.hits ?? 3;
    }
  }

  update(dt: number, steer: Steer) {
    this.time += dt;
    this.cloth.update(dt);
    this.thread.update(dt);
    if (this.state === 'lost') return;
    const n = this.needle;
    n.update(dt, steer, this);
    const h = this.cloth.height(n.x, n.z);
    const loop = this.thread.lay(n.x, n.z, n.mode === 'air' ? Math.max(0, n.y - h) : 0, n.mode);
    if (loop) this.closeLoop(loop);

    for (const e of this.enemies) if (!e.dead) e.update(dt, this);
    this.updateWaves(dt);
    this.updateCoins(dt);
    this.enemies = this.enemies.filter(e => !e.dead);
    for (const s of this.studs) s.wobble = Math.max(0, s.wobble - dt * 2.5);
    if (this.comboTime > 0) { this.comboTime -= dt; if (this.comboTime <= 0) this.combo = 0; }

    if (this.state !== 'play') return;
    if (!this.calm) this.direct(dt);
    if (this.progress >= this.spec.goal) { this.state = 'won'; this.events.emit('won', null); }
  }

  // ——— Boucles ———

  closeLoop(loop: Loop) {
    const m = this.mods, c = centroid(loop.poly);
    const fresh0 = this.cloth.fillPolygon(loop.poly, c);
    let fresh = fresh0;
    if (m.border > 0) for (let i = 0; i < loop.poly.length; i += 2) fresh += this.cloth.fillDisc(loop.poly[i].x, loop.poly[i].z, m.border);

    const captured: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead || e.emerge < 0.5) continue;
      const near = e.kind === 'moth' ? 0.9 : 0.4;
      const pull = e.kind === 'boss' ? 0 : m.slipKnot;
      if (!pointInPolygon(e.x, e.z, loop.poly) && distToPolygon(e.x, e.z, loop.poly) > near + pull) continue;
      if (e.onLoop(this)) captured.push(e);
    }
    const mended = this.openTears.filter(t => pointInPolygon(t.x, t.z, loop.poly));
    for (const t of mended) { t.mended = true; this.mends++; this.events.emit('mend', { t }); }
    for (const e of captured) this.removeEnemy(e, true);
    for (const k of this.coins) if (pointInPolygon(k.x, k.z, loop.poly)) k.age = Math.max(k.age, 100);

    const useful = fresh > 3 || captured.length > 0 || mended.length > 0;
    if (useful) { this.combo = Math.min(COMBO.max, this.combo + 1); this.comboTime = COMBO.window; }
    const points = Math.round((fresh * 2 + captured.length ** 2 * 50 + mended.length * 150) * Math.max(1, this.combo));
    this.score += points;
    this.bestLoop = Math.max(this.bestLoop, captured.length);
    if (m.goldThread && captured.length >= 4) this.heal(1);
    this.cloth.ripple(c.x, c.z, 0.35 + Math.min(0.6, loop.area / 160));
    this.events.emit('loop', { poly: loop.poly, center: c, area: loop.area, fresh, captured, mended, combo: this.combo, points });
  }

  private removeEnemy(e: Enemy, looped: boolean) {
    e.dead = true;
    this.captures++;
    const r = this.rng, count = e.kind === 'moth' ? 1 : e.kind === 'boss' ? 20 : 3;
    for (let i = 0; i < count + (looped ? 0 : -1) || i < 1; i++) {
      const a = r.range(0, 6.28), v = r.range(2, 5);
      this.coins.push({ x: e.x, z: e.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, y: 0.5, vy: r.range(6, 9), age: 0, hue: r.int(0, 4) });
    }
    if (this.mods.pompom > 0) this.cloth.fillDisc(e.x, e.z, this.mods.pompom);
    this.events.emit(looped ? 'capture' : 'pierceKill', { e });
  }

  // ——— Actions de l'aiguille ———

  pierce(x: number, z: number, radius: number) {
    for (const e of this.enemies) {
      if (e.dead || e.emerge < 0.5 || Math.hypot(e.x - x, e.z - z) > radius + e.r * 0.5 || e.y > 3) continue;
      if (e.onPierce(this)) { this.score += 25; this.removeEnemy(e, false); }
    }
  }

  stun(x: number, z: number, radius: number) {
    for (const e of this.enemies) if (e.emerge >= 1 && Math.hypot(e.x - x, e.z - z) < radius + e.r) e.onStun(NEEDLE.stunTime);
  }

  heal(n: number) {
    if (this.needle.hp >= this.needle.maxHp) return;
    this.needle.hp = Math.min(this.needle.maxHp, this.needle.hp + n);
    this.events.emit('heal', { x: this.needle.x, z: this.needle.z });
  }

  /** Dégât au contact, si l'aiguille est à portée et pas sous la toile. */
  touch(e: Enemy, radius: number) {
    const n = this.needle;
    if (n.mode === 'under' || Math.hypot(n.x - e.x, n.z - e.z) > radius + 0.35) return;
    if (n.mode === 'air' && n.y - this.cloth.base(n.x, n.z) > 1.7) return;
    this.hurt('touch');
  }

  hurt(cause: HurtCause) {
    const n = this.needle;
    if (n.invuln > 0 || this.state !== 'play') return;
    n.invuln = NEEDLE.invuln;
    if (n.shield) { n.shield = false; this.events.emit('shield', { x: n.x, z: n.z }); return; }
    n.hp--;
    this.combo = 0; this.comboTime = 0;
    this.events.emit('hurt', { x: n.x, z: n.z, cause, hp: n.hp });
    if (n.hp <= 0) { this.state = 'lost'; this.events.emit('lost', null); }
  }

  // ——— Fil ———

  cutThread(index: number, x: number, z: number) {
    const points = this.thread.cutAt(index);
    if (points.length) this.events.emit('cut', { points, x, z });
  }
  sliceThread(a: P2, b: P2) {
    const points = this.thread.cutBySegment(a, b);
    if (points.length) this.events.emit('cut', { points, x: b.x, z: b.z });
  }

  // ——— Ondes ———

  slam(x: number, z: number) {
    this.cloth.ripple(x, z, 1.05);
    this.waves.push({ x, z, age: 0, hit: false });
    this.events.emit('slam', { x, z });
  }

  private updateWaves(dt: number) {
    const n = this.needle;
    for (const w of this.waves) {
      w.age += dt;
      const r = w.age * RIPPLE_SPEED;
      if (w.hit || r > WAVE_RADIUS) continue;
      const airborne = n.mode === 'air' && n.y - this.cloth.base(n.x, n.z) > 0.5;
      if (Math.abs(Math.hypot(n.x - w.x, n.z - w.z) - r) < 0.7 && !airborne) { w.hit = true; this.hurt('wave'); }
    }
    this.waves = this.waves.filter(w => w.age * RIPPLE_SPEED < WAVE_RADIUS + 1);
  }

  // ——— Boutons ramassés ———

  private updateCoins(dt: number) {
    const n = this.needle;
    this.coins = this.coins.filter(c => {
      c.age += dt;
      if (c.y > 0 || c.vy > 0) { c.vy -= 24 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y === 0) c.vy = 0; }
      const dx = n.x - c.x, dz = n.z - c.z, d = Math.hypot(dx, dz) || 1;
      const drawn = c.age > 100 || (c.age > 0.5 && d < 5.5);
      if (drawn) { const v = c.age > 100 ? 34 : 19; c.vx = (dx / d) * v; c.vz = (dz / d) * v; }
      else { const f = Math.exp(-dt * 3); c.vx *= f; c.vz *= f; }
      c.x += c.vx * dt; c.z += c.vz * dt;
      const l = Math.hypot(c.x, c.z);
      if (l > ARENA_R - 1.5) { c.x *= (ARENA_R - 1.5) / l; c.z *= (ARENA_R - 1.5) / l; }
      if (d < 1.1 && c.age > 0.4) { this.buttons++; this.events.emit('coin', { x: c.x, z: c.z }); return false; }
      return c.age < 14 || c.age > 100;
    });
  }

  // ——— Mise en scène des vagues ———

  private direct(dt: number) {
    const open = this.openTears.filter(t => t.open >= 1), o = this.spec.objective;
    if (o === 'hunt' || o === 'cover') {
      this.emptyFor = this.openTears.length ? 0 : this.emptyFor + dt;
      if (this.emptyFor > (o === 'hunt' ? 2.5 : 9)) { this.openTear(); this.emptyFor = 0; }
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const alive = this.enemies.filter(e => e.kind !== 'boss').length;
    const budget = this.spec.budget + Math.min(4, Math.floor(this.time / 30));
    this.spawnTimer = this.spec.interval * this.rng.range(0.75, 1.25);
    if (alive >= budget) return;
    const kind = this.pickKind();
    if (!kind) return;
    if (open.length) {
      const t = this.rng.pick(open);
      this.addEnemy(kind, t.x, t.z);
    } else if (o === 'boss') this.spawnFromRim(kind);
  }

  private pickKind(): EnemyKind | null {
    const list = (Object.entries(this.spec.mix) as [EnemyKind, number][])
      .filter(([k]) => this.enemies.filter(e => e.kind === k).length < CAPS[k])
      // Les ennemis lourds n'ouvrent jamais le bal.
      .filter(([k]) => this.time > (k === 'scissors' ? 9 : k === 'thimble' ? 16 : 0));
    let x = this.rng.next() * list.reduce((s, [, v]) => s + v, 0);
    for (const [k, v] of list) { x -= v; if (x <= 0) return k; }
    return null;
  }

  addEnemy(kind: EnemyKind, x: number, z: number): Enemy {
    const e = kind === 'moth' ? new Moth(x, z, this) : kind === 'larva' ? new Larva(x, z, this)
      : kind === 'scissors' ? new Scissors(x, z, this) : kind === 'thimble' ? new Thimble(x, z, this) : new Boss(x, z, this);
    this.enemies.push(e);
    this.events.emit('spawn', { e });
    return e;
  }

  spawnFromRim(kind: EnemyKind) {
    // Toujours du côté opposé à l'aiguille.
    const a = Math.atan2(-this.needle.z, -this.needle.x) + this.rng.range(-1, 1);
    this.addEnemy(kind, Math.cos(a) * (ARENA_R - 2.5), Math.sin(a) * (ARENA_R - 2.5));
  }

  /** Ouvre un accroc à distance de l'aiguille, des boutons et des autres accrocs. */
  openTear() {
    for (let i = 0; i < 80; i++) {
      const a = this.rng.range(0, 6.28), d = this.rng.range(5, ARENA_R - 7), r = this.rng.range(1.3, 1.9);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.hypot(x - this.needle.x, z - this.needle.z) < 8) continue;
      if (this.studs.some(s => Math.hypot(s.x - x, s.z - z) < s.r + r + 2.5)) continue;
      if (this.openTears.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r + 4)) continue;
      const t = this.cloth.addTear(x, z, r, this.rng);
      this.events.emit('tear', { t });
      return;
    }
  }
}
