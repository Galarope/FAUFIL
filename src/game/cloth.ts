import { clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { ARENA_R, RIPPLE_SPEED } from '../data/tuning';
import type { P2 } from '../core/geometry2d';

export const GRID = 256;
export const HALF = ARENA_R + 2;
const CELL = (HALF * 2) / GRID;

export interface Tear { x: number; z: number; r: number; open: number; mended: boolean; seed: number }
export interface Ripple { x: number; z: number; age: number; amp: number }
export const MAX_RIPPLES = 6;

/** La toile : relief, broderie, accrocs et ondulations. Aucune dépendance au rendu. */
export class Cloth {
  /** RG par case : R = broderie affichée, G = accroc. Téléversé tel quel en texture. */
  readonly pixels = new Uint8Array(GRID * GRID * 2);
  readonly tears: Tear[] = [];
  readonly ripples: Ripple[] = Array.from({ length: MAX_RIPPLES }, () => ({ x: 0, z: 0, age: 99, amp: 0 }));
  dirty = true;
  covered = 0;
  private readonly target = new Uint8Array(GRID * GRID);
  private readonly shown = new Float32Array(GRID * GRID);
  private readonly delay = new Float32Array(GRID * GRID);
  private active: number[] = [];
  private readonly inActive = new Uint8Array(GRID * GRID);
  private readonly inside = new Uint8Array(GRID * GRID);
  private total = 0;
  private waves: { kx: number; kz: number; ph: number; a: number }[] = [];
  private mounds: { x: number; z: number; r: number; h: number }[] = [];
  private nextRipple = 0;

  constructor(seed: number) {
    const r = new Rng(seed);
    for (let i = 0; i < 5; i++) {
      const a = r.range(0, Math.PI * 2), k = r.range(0.1, 0.27);
      this.waves.push({ kx: Math.cos(a) * k, kz: Math.sin(a) * k, ph: r.range(0, 6.28), a: r.range(0.16, 0.34) });
    }
    for (let i = 0; i < 4; i++) {
      const a = r.range(0, 6.28), d = r.range(6, ARENA_R - 8);
      this.mounds.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: r.range(5, 8), h: r.range(0.9, 1.9) * (r.chance(0.3) ? -0.6 : 1) });
    }
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const c = this.cellPos(i, j);
      if (c.x * c.x + c.z * c.z < (ARENA_R - 0.4) ** 2) { this.inside[j * GRID + i] = 1; this.total++; }
    }
  }

  cellPos(i: number, j: number): P2 { return { x: (i + 0.5) * CELL - HALF, z: (j + 0.5) * CELL - HALF }; }
  private index(x: number, z: number): number {
    const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
    return i < 0 || j < 0 || i >= GRID || j >= GRID ? -1 : j * GRID + i;
  }

  /** Relief au repos. */
  base(x: number, z: number): number {
    let h = 0;
    for (const w of this.waves) h += Math.sin(x * w.kx + z * w.kz + w.ph) * w.a;
    for (const m of this.mounds) {
      const d = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r);
      if (d < 4) h += m.h * Math.exp(-d * 1.6);
    }
    return h * (1 - smoothstep(ARENA_R * 0.72, ARENA_R, Math.hypot(x, z)));
  }

  /** Relief avec ondulations ; même formule que le vertex shader. */
  height(x: number, z: number): number {
    let h = this.base(x, z);
    for (const r of this.ripples) {
      if (r.age > 2.2) continue;
      const q = Math.hypot(x - r.x, z - r.z) - r.age * RIPPLE_SPEED;
      h += r.amp * Math.exp(-r.age * 2.1) * Math.exp(-q * q * 0.12) * Math.cos(q * 1.3);
    }
    return h;
  }

  ripple(x: number, z: number, amp: number) {
    const r = this.ripples[this.nextRipple];
    this.nextRipple = (this.nextRipple + 1) % MAX_RIPPLES;
    r.x = x; r.z = z; r.age = 0; r.amp = amp;
  }

  get coverage() { return (this.covered / this.total) * 100; }

  isSewn(x: number, z: number): boolean {
    const i = this.index(x, z);
    return i >= 0 && this.target[i] === 1;
  }

  private setCell(k: number, on: boolean, delay: number) {
    if (!this.inside[k] || (this.target[k] === 1) === on) return false;
    this.target[k] = on ? 1 : 0;
    this.covered += on ? 1 : -1;
    this.delay[k] = delay;
    if (!this.inActive[k]) { this.inActive[k] = 1; this.active.push(k); }
    return true;
  }

  /** Brode l'intérieur d'un polygone ; renvoie la surface nouvellement brodée. */
  fillPolygon(poly: readonly P2[], origin: P2): number {
    let z0 = Infinity, z1 = -Infinity, cells = 0;
    for (const p of poly) { z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const j0 = clamp(Math.floor((z0 + HALF) / CELL), 0, GRID - 1), j1 = clamp(Math.floor((z1 + HALF) / CELL), 0, GRID - 1);
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) * CELL - HALF;
      xs.length = 0;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const p = poly[a], q = poly[b];
        if (p.z > z !== q.z > z) xs.push(((q.x - p.x) * (z - p.z)) / (q.z - p.z) + p.x);
      }
      xs.sort((a, b) => a - b);
      for (let s = 0; s + 1 < xs.length; s += 2) {
        const i0 = clamp(Math.ceil((xs[s] + HALF) / CELL - 0.5), 0, GRID - 1);
        const i1 = clamp(Math.floor((xs[s + 1] + HALF) / CELL - 0.5), 0, GRID - 1);
        for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * CELL - HALF;
          if (this.setCell(j * GRID + i, true, Math.hypot(x - origin.x, z - origin.z) * 0.035)) cells++;
        }
      }
    }
    return cells * CELL * CELL;
  }

  /** Brode (ou défait) un disque. */
  fillDisc(x: number, z: number, r: number, on = true): number {
    let cells = 0;
    const n = Math.ceil(r / CELL), ci = Math.floor((x + HALF) / CELL), cj = Math.floor((z + HALF) / CELL);
    for (let j = Math.max(0, cj - n); j <= Math.min(GRID - 1, cj + n); j++)
      for (let i = Math.max(0, ci - n); i <= Math.min(GRID - 1, ci + n); i++) {
        const c = this.cellPos(i, j), d = Math.hypot(c.x - x, c.z - z);
        if (d <= r && this.setCell(j * GRID + i, on, d * 0.05)) cells++;
      }
    return cells * CELL * CELL;
  }

  /** Cherche au hasard un point brodé (cible des larves). */
  findSewn(rng: Rng): P2 | null {
    if (this.covered < 60) return null;
    for (let t = 0; t < 60; t++) {
      const k = Math.floor(rng.next() * GRID * GRID);
      if (this.target[k]) return this.cellPos(k % GRID, Math.floor(k / GRID));
    }
    return null;
  }

  addTear(x: number, z: number, r: number, rng: Rng): Tear {
    const t: Tear = { x, z, r, open: 0, mended: false, seed: rng.range(0, 100) };
    this.tears.push(t);
    return t;
  }

  tearAt(x: number, z: number, margin = 0): Tear | null {
    for (const t of this.tears) if (!t.mended && t.open > 0.8 && Math.hypot(t.x - x, t.z - z) < t.r + margin) return t;
    return null;
  }

  private stampTear(t: Tear) {
    const R = t.r * 1.9, n = Math.ceil(R / CELL);
    const ci = Math.floor((t.x + HALF) / CELL), cj = Math.floor((t.z + HALF) / CELL);
    for (let j = Math.max(0, cj - n); j <= Math.min(GRID - 1, cj + n); j++)
      for (let i = Math.max(0, ci - n); i <= Math.min(GRID - 1, ci + n); i++) {
        const c = this.cellPos(i, j), a = Math.atan2(c.z - t.z, c.x - t.x), d = Math.hypot(c.x - t.x, c.z - t.z);
        const edge = t.r * t.open * (1 + 0.13 * Math.sin(a * 3 + t.seed) + 0.09 * Math.sin(a * 7 + t.seed * 2.3)) + 1e-4;
        // 0,5 au bord du trou ; la valeur décroît vers l'extérieur.
        this.pixels[(j * GRID + i) * 2 + 1] = Math.round(clamp(1 - (0.5 * d) / edge, 0, 1) * 255 * smoothstep(0, 0.15, t.open));
      }
    this.dirty = true;
  }

  update(dt: number) {
    for (const r of this.ripples) r.age += dt;
    for (const t of this.tears) {
      const goal = t.mended ? 0 : 1;
      if (t.open !== goal) {
        t.open = goal > t.open ? Math.min(1, t.open + dt * 1.6) : Math.max(0, t.open - dt * 2.4);
        this.stampTear(t);
      }
    }
    if (this.active.length) {
      const keep: number[] = [];
      for (const k of this.active) {
        if (this.delay[k] > 0) { this.delay[k] -= dt; keep.push(k); continue; }
        const goal = this.target[k];
        const v = goal > this.shown[k] ? Math.min(1, this.shown[k] + dt * 3.6) : Math.max(0, this.shown[k] - dt * 3);
        this.shown[k] = v;
        this.pixels[k * 2] = Math.round(v * 255);
        if (v !== goal) keep.push(k); else this.inActive[k] = 0;
      }
      this.active = keep;
      this.dirty = true;
    }
  }

  /** Masque réduit 64×64 en hexadécimal, pour la sauvegarde et l'écran final. */
  thumbnail(size = 64): string {
    const f = GRID / size;
    let out = '', acc = 0, bits = 0;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      acc = (acc << 1) | this.target[Math.floor((j + 0.5) * f) * GRID + Math.floor((i + 0.5) * f)];
      if (++bits === 4) { out += acc.toString(16); acc = 0; bits = 0; }
    }
    return out;
  }
}
