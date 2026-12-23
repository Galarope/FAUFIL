export interface P2 { x: number; z: number }

/** Intersection de deux segments : renvoie t sur AB, ou -1. */
export function segmentHit(a: P2, b: P2, c: P2, d: P2): number {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}

export function polygonArea(p: readonly P2[]): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j].x * p[i].z - p[i].x * p[j].z;
  return Math.abs(s) / 2;
}

export function centroid(p: readonly P2[]): P2 {
  let x = 0, z = 0;
  for (const q of p) { x += q.x; z += q.z; }
  return { x: x / p.length, z: z / p.length };
}

export function pointInPolygon(x: number, z: number, p: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if (p[i].z > z !== p[j].z > z &&
      x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) inside = !inside;
  }
  return inside;
}

export function distToPolygon(x: number, z: number, p: readonly P2[]): number {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const dx = p[i].x - p[j].x, dz = p[i].z - p[j].z;
    const l = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - p[j].x) * dx + (z - p[j].z) * dz) / l));
    best = Math.min(best, Math.hypot(x - p[j].x - dx * t, z - p[j].z - dz * t));
  }
  return best;
}
