import { polygonArea, segmentHit, type P2 } from '../core/geometry2d';
import { ARENA_R, THREAD } from '../data/tuning';

export type LayMode = 'over' | 'under' | 'air';
export interface ThreadPoint extends P2 { lift: number; mode: LayMode; s: number; edge: boolean }
export interface Loop { poly: P2[]; area: number }

/** Le fil derrière l'aiguille : pose, longueur limitée, fermeture de boucles, coupure. */
export class Thread {
  points: ThreadPoint[] = [];
  maxLength = THREAD.length;
  hem = false;
  /** Vrai tant que le dernier tronçon longe le cercle de bois. */
  private onEdge = false;

  get length() { return this.points.length < 2 ? 0 : this.points[this.points.length - 1].s - this.points[0].s; }
  get head(): ThreadPoint | undefined { return this.points[this.points.length - 1]; }
  clear() { this.points.length = 0; this.onEdge = false; }

  /** Ajoute la position de l'aiguille ; renvoie une boucle si le fil vient de se croiser. */
  lay(x: number, z: number, lift: number, mode: LayMode): Loop | null {
    const last = this.head;
    if (!last) { this.points.push({ x, z, lift, mode, s: 0, edge: false }); return null; }
    const d = Math.hypot(x - last.x, z - last.z);
    if (d < THREAD.step) return null;
    const p: ThreadPoint = { x, z, lift, mode, s: last.s + d, edge: Math.hypot(x, z) > ARENA_R - 2.2 };

    const loop = this.findCrossing(last, p) ?? this.findTail(p) ?? this.findHem(p);
    this.points.push(p);
    this.onEdge = p.edge;
    while (this.length > this.maxLength || this.points.length > THREAD.maxPoints - 4) this.points.shift();
    return loop;
  }

  private findCrossing(a: ThreadPoint, b: ThreadPoint): Loop | null {
    const pts = this.points;
    // Du plus récent au plus ancien : on ferme la plus petite boucle valable.
    for (let i = pts.length - 5; i >= 0; i--) {
      const t = segmentHit(a, b, pts[i], pts[i + 1]);
      if (t < 0) continue;
      const cross = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      const poly: P2[] = [cross, ...pts.slice(i + 1).map(p => ({ x: p.x, z: p.z }))];
      const area = polygonArea(poly);
      if (area < THREAD.minArea) continue;
      this.points = pts.slice(0, i + 1);
      return { poly, area };
    }
    return null;
  }

  /** Aide à la visée : rejoindre presque le bout du fil ferme aussi la boucle. */
  private findTail(b: ThreadPoint): Loop | null {
    const pts = this.points;
    if (pts.length < 16) return null;
    const t = pts[0];
    if (Math.hypot(t.x - b.x, t.z - b.z) > THREAD.tailSnap) return null;
    const area = polygonArea(pts);
    if (area < THREAD.minArea * 3) return null;
    const poly = pts.map(p => ({ x: p.x, z: p.z }));
    this.points = [];
    return { poly, area };
  }

  /** Notion « Ourlet » : deux contacts avec le bord ferment la boucle par le bord. */
  private findHem(b: ThreadPoint): Loop | null {
    if (!this.hem || !b.edge || this.onEdge) return null;
    const pts = this.points;
    let i = pts.length - 1;
    while (i >= 0 && !pts[i].edge) i--;
    if (i < 0) return null;
    const poly: P2[] = pts.slice(i).map(p => ({ x: p.x, z: p.z }));
    poly.push({ x: b.x, z: b.z });
    let a0 = Math.atan2(b.z, b.x), da = Math.atan2(pts[i].z, pts[i].x) - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const steps = Math.ceil(Math.abs(da) / 0.12);
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (da * k) / Math.max(1, steps);
      poly.push({ x: Math.cos(a) * ARENA_R, z: Math.sin(a) * ARENA_R });
    }
    const area = polygonArea(poly);
    if (area < THREAD.minArea * 2) return null;
    this.points = [];
    return { poly, area };
  }

  /** Coupe le fil : tout ce qui est plus ancien que l'indice est perdu. */
  cutAt(index: number): ThreadPoint[] { return this.points.splice(0, Math.min(index + 1, this.points.length)); }

  /** Coupe là où un segment traverse le fil posé dessus ; renvoie les points perdus. */
  cutBySegment(a: P2, b: P2): ThreadPoint[] {
    for (let i = this.points.length - 2; i >= 0; i--) {
      if (this.points[i].mode === 'under') continue;
      if (segmentHit(a, b, this.points[i], this.points[i + 1]) >= 0) return this.cutAt(i);
    }
    return [];
  }

  nearest(x: number, z: number, skipHead = 6): { index: number; dist: number } | null {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.points.length - skipHead; i++) {
      const p = this.points[i];
      if (p.mode === 'under') continue;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best < 0 ? null : { index: best, dist: Math.sqrt(bd) };
  }

  update(dt: number) {
    const k = Math.exp(-dt * 7);
    for (const p of this.points) p.lift *= k;
  }
}
