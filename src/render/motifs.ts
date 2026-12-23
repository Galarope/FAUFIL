import { Rng } from '../core/rng';
import type { Palette } from '../data/palettes';

/** Taille d'un carreau de broderie, en unités de jeu. */
export const TILE = 22;
const S = 2048, PX = S / TILE;

type Ctx = CanvasRenderingContext2D;
export interface MotifCanvases { color: HTMLCanvasElement; relief: HTMLCanvasElement }

const canvas = (s: number) => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };

function shade(hex: string, k: number): string {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  // Accepte « #rrggbb » comme une couleur déjà nuancée « rgb(r,g,b) ».
  const n = parseInt(hex.slice(1), 16), [r, g, b] = hex[0] === '#' ? [n >> 16, (n >> 8) & 255, n & 255] : hex.match(/\d+/g)!.map(Number);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/** Dessine simultanément la couleur et le relief (rouge = hauteur, vert = tracé de transfert). */
class Pen {
  constructor(readonly c: Ctx, readonly h: Ctx, readonly r: Rng) {}
  line(x0: number, y0: number, x1: number, y1: number, col: string, w: number, height = 200) {
    const k = this.r.range(0.86, 1.12);
    for (const [g, s] of [[this.c, shade(col, k)], [this.h, `rgb(${Math.round(height * this.r.range(0.72, 1.12))},0,0)`]] as [Ctx, string][]) {
      g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
  outline(pts: [number, number][]) {
    const g = this.h; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgb(0,230,0)'; g.lineWidth = 5;
    g.setLineDash([13, 9]); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); g.restore();
  }
  /** Forme au point de satin : fils obliques partant de l'axe. */
  satin(x: number, y: number, a: number, len: number, wid: number, col: string, tip = 0.8, slant = 0.35) {
    const cx = Math.cos(a), cy = Math.sin(a), left: [number, number][] = [], right: [number, number][] = [];
    const prof = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, tip)), 0.75) * wid;
    const step = 5 / len;
    for (let t = 0.02; t <= 1; t += step) {
      const w = prof(t), u = Math.min(1, t + (slant * w) / len);
      const ax = x + cx * t * len, ay = y + cy * t * len, bx = x + cx * u * len, by = y + cy * u * len;
      this.line(ax, ay, bx - cy * w, by + cx * w, shade(col, 1.04), 6);
      this.line(ax, ay, bx + cy * w, by - cx * w, shade(col, 0.88), 6);
      left.push([bx - cy * w, by + cx * w]); right.unshift([bx + cy * w, by - cx * w]);
    }
    this.outline([...left, ...right]);
  }
  /** Point de nœud. */
  knot(x: number, y: number, r: number, col: string) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283;
      this.line(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, col, r * 0.62, 245);
    }
  }
  stem(pts: [number, number][], col: string, w = 11) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x, y] = pts[i], [u, v] = pts[i + 1], dx = u - x, dy = v - y;
      this.line(x - dx * 0.15 - dy * 0.1, y - dy * 0.15 + dx * 0.1, u + dx * 0.15 + dy * 0.1, v + dy * 0.15 - dx * 0.1, col, w);
    }
  }
}

function daisy(p: Pen, x: number, y: number, s: number, pal: Palette, col: string) {
  const n = p.r.int(6, 9), a0 = p.r.range(0, 6), alt = p.r.pick(pal.petals);
  for (let i = 0; i < n; i++) p.satin(x, y, a0 + (i / n) * 6.283, s, (s * 2.1) / n, col);
  for (let i = 0; i < n; i++) p.satin(x, y, a0 + (i / n) * 6.283, s * 0.55, (s * 0.7) / n, alt);
  for (let i = 0; i < 7; i++) p.knot(x + (i ? Math.cos(i) * s * 0.15 : 0), y + (i ? Math.sin(i) * s * 0.15 : 0), s * 0.09, pal.heart);
}

function sprig(p: Pen, x: number, y: number, s: number, a: number, pal: Palette) {
  const pts: [number, number][] = []; let ax = x, ay = y, d = a; const bend = p.r.range(-0.09, 0.09), leaf = p.r.pick(pal.leaf);
  for (let i = 0; i < 12; i++) { pts.push([ax, ay]); d += bend; ax += Math.cos(d) * s * 0.13; ay += Math.sin(d) * s * 0.13; }
  p.stem(pts, leaf);
  for (let i = 2; i < 11; i += 2) for (const side of [-1, 1]) p.satin(pts[i][0], pts[i][1], a + bend * i + side * 0.95, s * 0.42 * (1 - i * 0.045), s * 0.1, leaf, 0.9, 0.9);
  p.satin(ax, ay, d, s * 0.3, s * 0.09, leaf);
}

function berries(p: Pen, x: number, y: number, s: number, a: number, pal: Palette) {
  const col = p.r.pick(pal.petals);
  for (let i = -2; i <= 2; i++) {
    const d = a + i * 0.42, l = s * (0.8 - Math.abs(i) * 0.09), pts: [number, number][] = [];
    for (let k = 0; k <= 6; k++) pts.push([x + Math.cos(d + k * 0.03 * i) * l * (k / 6), y + Math.sin(d + k * 0.03 * i) * l * (k / 6)]);
    p.stem(pts, pal.leaf[0], 8);
    p.knot(pts[6][0], pts[6][1], s * 0.13, col);
  }
}

function tulip(p: Pen, x: number, y: number, s: number, a: number, pal: Palette, col: string) {
  const pts: [number, number][] = Array.from({ length: 9 }, (_, i) => [x - Math.cos(a) * s * i * 0.14, y - Math.sin(a) * s * i * 0.14]);
  p.stem(pts, pal.leaf[1]);
  for (const k of [-1, 1]) p.satin(pts[6][0], pts[6][1], a + k * 0.6, s * 0.75, s * 0.13, pal.leaf[0], 0.8, 0.8);
  for (const k of [-1, 1]) p.satin(x, y, a + k * 0.5, s * 0.75, s * 0.2, col);
  p.satin(x, y, a, s * 0.85, s * 0.2, p.r.pick(pal.petals));
}

/** Un carreau répétable : fond en points comptés, puis semis de fleurs folkloriques. */
export function drawMotif(pal: Palette, seed: number): MotifCanvases {
  const color = canvas(S), relief = canvas(S), r = new Rng(seed);
  const c = color.getContext('2d')!, h = relief.getContext('2d')!;
  c.lineCap = h.lineCap = 'round';
  c.fillStyle = shade(pal.ground, 0.72); c.fillRect(0, 0, S, S);
  h.fillStyle = 'rgb(40,0,0)'; h.fillRect(0, 0, S, S);
  const bg = new Pen(c, h, r);
  for (let y = 0; y < S; y += 8) {
    const off = ((y / 8) % 4) * 14;
    for (let x = -64; x < S; x += 56) bg.line(x + off + 4, y + 4, x + off + 50, y + 4, (Math.floor(y / 128) + Math.floor(x / 224)) % 2 ? pal.ground : pal.groundAlt, 7, 120);
  }
  const placed: { x: number; y: number; r: number }[] = [];
  const spot = (rad: number): { x: number; y: number } | null => {
    for (let t = 0; t < 120; t++) {
      const x = r.range(0, S), y = r.range(0, S);
      if (placed.every(q => { const dx = Math.abs(q.x - x), dy = Math.abs(q.y - y); return Math.hypot(Math.min(dx, S - dx), Math.min(dy, S - dy)) > q.r + rad; })) { placed.push({ x, y, r: rad }); return { x, y }; }
    }
    return null;
  };
  const stamp = (rad: number, fn: (p: Pen, x: number, y: number) => void) => {
    const q = spot(rad); if (!q) return;
    const s = r.int(1, 1e9);
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const x = q.x + ox, y = q.y + oy;
      if (x < -rad * 1.5 || y < -rad * 1.5 || x > S + rad * 1.5 || y > S + rad * 1.5) continue;
      fn(new Pen(c, h, new Rng(s)), x, y);
    }
  };
  for (let i = 0; i < 7; i++) stamp(PX * 2, (p, x, y) => daisy(p, x, y, PX * p.r.range(1.6, 1.95), pal, pal.petals[i % 3]));
  for (let i = 0; i < 7; i++) stamp(PX * 1.5, (p, x, y) => tulip(p, x, y, PX * 1.35, p.r.range(0, 6.28), pal, pal.petals[(i + 1) % 3]));
  for (let i = 0; i < 9; i++) stamp(PX * 1.35, (p, x, y) => { const a = p.r.range(0, 6.28); sprig(p, x - Math.cos(a) * PX, y - Math.sin(a) * PX, PX * 1.35, a, pal); });
  for (let i = 0; i < 9; i++) stamp(PX * 0.95, (p, x, y) => berries(p, x, y, PX * 1.05, p.r.range(0, 6.28), pal));
  for (let i = 0; i < 14; i++) stamp(PX * 0.62, (p, x, y) => daisy(p, x, y, PX * 0.6, pal, p.r.pick(pal.petals)));
  for (let i = 0; i < 60; i++) stamp(PX * 0.22, (p, x, y) => p.knot(x, y, PX * 0.12, pal.accent));
  return { color, relief };
}

/** Trame de lin, répétable. */
export function drawWeave(): HTMLCanvasElement {
  const s = 512, n = 32, w = s / n, cv = canvas(s), g = cv.getContext('2d')!, img = g.createImageData(s, s), r = new Rng(4);
  const kx = Array.from({ length: n }, () => r.range(0.82, 1)), ky = Array.from({ length: n }, () => r.range(0.82, 1));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = Math.floor(x / w), j = Math.floor(y / w), fx = (x % w) / w - 0.5, fy = (y % w) / w - 0.5;
    const over = (i + j) % 2 === 0;
    const v = over ? (1 - 2.6 * fx * fx) * (1 - 1.1 * fy * fy) * kx[i] : (1 - 2.6 * fy * fy) * (1 - 1.1 * fx * fx) * ky[j];
    const k = (y * s + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, v) * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}
