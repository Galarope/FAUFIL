import * as THREE from 'three';
import { easeOutBack } from '../core/math';
import type { Cloth } from '../game/cloth';
import { Boss } from '../game/enemies/boss';
import { Larva } from '../game/enemies/larva';
import { Scissors } from '../game/enemies/scissors';
import { Thimble } from '../game/enemies/thimble';
import type { World } from '../game/world';
import { felt, metal } from './materials';
import * as M from './models';
import { Pool } from './pool';

const m4 = new THREE.Matrix4(), root = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), p = new THREE.Vector3(), s3 = new THREE.Vector3(), tint = new THREE.Color();
const set = (out: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, sy = s) =>
  out.compose(p.set(x, y, z), q.setFromEuler(e3.set(rx, ry, rz, 'YZX')), s3.set(s, sy, s));

/** Dessine tous les insectes et outils ennemis à partir de leur état. */
export class EnemyView {
  readonly group = new THREE.Group();
  private pools: Record<string, Pool>;

  constructor() {
    const f = felt(), wings = felt({ side: THREE.DoubleSide }), steel = metal('#f2f6fb', 0.3), brass = metal('#e8b45a', 0.32), grip = felt();
    steel.vertexColors = true;
    const a = M.scissorBlade(1), b = M.scissorBlade(-1), P = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => new Pool(this.group, g, m, n);
    const dimples = document.createElement('canvas'); dimples.width = 64; dimples.height = 64;
    const c = dimples.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#222';
    for (const [x, y] of [[16, 16], [48, 48]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    const bump = new THREE.CanvasTexture(dimples); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(12, 5);
    brass.bumpMap = bump; brass.bumpScale = 0.9; steel.metalness = 0.62;
    this.pools = {
      body: P(M.mothBody(), f, 24), wingL: P(M.mothWing(1), wings, 24), wingR: P(M.mothWing(-1), wings, 24),
      seg: P(M.larvaSegment(), f, 40), head: P(M.larvaHead(), f, 8),
      steelA: P(a.steel, steel, 6), steelB: P(b.steel, steel, 6), gripA: P(a.grip, grip, 6), gripB: P(b.grip, grip, 6),
      thimble: P(M.thimbleGeometry(), brass, 4), wrap: P(new THREE.TorusGeometry(1, 0.12, 8, 30).rotateX(Math.PI / 2), felt({ vertexColors: false }), 12),
    };
  }

  private put(name: string, local: THREE.Matrix4 | null, c: THREE.Color) {
    this.pools[name].add(local ? m4.multiplyMatrices(root, local) : root, c);
  }

  update(w: World, threadColor: THREE.Color) {
    const P = Object.values(this.pools), local = new THREE.Matrix4(), cloth: Cloth = w.cloth;
    for (const x of P) x.begin();
    for (const e of w.enemies) {
      const g = cloth.height(e.x, e.z), k = e.emerge < 1 ? Math.max(0.01, easeOutBack(e.emerge)) : 1;
      const base = g + e.y - (1 - Math.min(1, e.emerge)) * 1.6;
      const shiver = e.stunned > 0 ? Math.sin(e.age * 50) * 0.05 : 0;
      tint.setScalar(1 + e.flash * 1.5); if (e.stunned > 0 && e.kind !== 'larva') tint.multiplyScalar(0.72);
      if (e.kind === 'moth') {
        const gnaw = e.state === 'gnaw' && e.stunned <= 0;
        set(root, e.x + shiver, base + 0.42, e.z, 0, -e.heading, gnaw ? -0.22 + Math.sin(e.age * 30) * 0.12 : 0.1, 1.18 * k);
        const speed = e.stunned > 0 ? 5 : gnaw ? 9 : 26, flap = Math.sin(e.age * speed + e.phase) * (gnaw || e.stunned > 0 ? 0.25 : 0.75) + (gnaw ? 0.85 : 0.35);
        this.put('body', null, tint);
        this.put('wingL', set(local, 0.12, 0.2, 0.1, -flap, 0, 0, 1), tint);
        this.put('wingR', set(local, 0.12, 0.2, -0.1, flap, 0, 0, 1), tint);
      } else if (e instanceof Larva) {
        if (e.curled && e.stunned > 0) {
          for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + e.age * 0.4; set(root, e.x + Math.cos(a) * 0.55 + shiver, base + 0.5, e.z + Math.sin(a) * 0.55, 0, -a - Math.PI / 2, 0, 0.95 * k); this.put('seg', null, tint); }
          set(root, e.x, base + 0.95, e.z, 0, -e.heading, 0, 0.75 * k); this.put('head', null, tint);
        } else {
          const wave = (i: number) => Math.max(0, Math.sin(e.age * 7 - i * 0.9)) * 0.22;
          set(root, e.x, base + 0.5 + wave(0), e.z, 0, -e.heading, 0, 1.05 * k); this.put('head', null, tint);
          for (let i = 1; i <= 6; i++) {
            const t = e.trail[Math.min(e.trail.length - 1, i * 4)] ?? e, u = e.trail[Math.min(e.trail.length - 1, i * 4 - 3)] ?? e;
            const back = e.trail.length < i * 4 ? (i * 4 - e.trail.length) * 0.12 : 0, dir = back ? e.heading : Math.atan2(u.z - t.z, u.x - t.x);
            const x = t.x - Math.cos(e.heading) * back, z = t.z - Math.sin(e.heading) * back;
            set(root, x, cloth.height(x, z) + 0.45 + wave(i) - (1 - Math.min(1, e.emerge)) * 1.6, z, 0, -dir, 0, (1.12 - i * 0.075) * k); this.put('seg', null, tint);
          }
        }
      } else if (e instanceof Scissors) {
        const boss = e instanceof Boss, sc = (boss ? 2.6 : 1.05) * k, stuck = e.state === 'stuck', charge = e.state === 'charge', aim = e.state === 'aim';
        // Debout sur les pointes en marche, rasante en charge, plantée ensuite.
        const pitch = charge ? -0.16 : aim ? -0.75 + Math.sin(e.t * 40) * 0.03 : stuck ? -1.12 + Math.sin(e.t * 22) * 0.07 * Math.max(0, 1 - e.t) : -1.25 + Math.sin(e.age * 9) * 0.1;
        const lift = charge ? 0.35 : Math.sin(-pitch) * 2.45 - (stuck ? 0.75 : 0) + (charge || aim || stuck ? 0 : Math.abs(Math.sin(e.age * 9)) * 0.3);
        const off = charge ? 0 : -Math.cos(pitch) * 1.6;
        set(root, e.x + Math.cos(e.heading) * off * sc + shiver, base + lift * sc, e.z + Math.sin(e.heading) * off * sc, 0, -e.heading, pitch, sc);
        const o = 0.08 + e.open * 0.42;
        if (e.stunned > 0 || stuck) tint.multiplyScalar(0.9);
        this.put('steelA', set(local, 0, 0, 0, 0, o, 0, 1), tint); this.put('gripA', local, tint);
        this.put('steelB', set(local, 0, 0, 0, 0, -o, 0, 1), tint); this.put('gripB', local, tint);
        if (e instanceof Boss) for (let i = 0; i < e.hits; i++) this.put('wrap', set(local, 0.5 + i * 0.45, 0, 0, 0.15 * i, 0, Math.PI / 2 + 0.2, 0.62, 1), threadColor);
      } else if (e instanceof Thimble) {
        const s = 1.05 * k; set(root, e.x + shiver, base, e.z, Math.sin(e.age * 3) * 0.04, e.phase, e.state === 'hop' ? Math.sin(e.t * 8) * 0.2 : 0, s, s * e.squash);
        this.put('thimble', null, tint);
      }
    }
    for (const x of P) x.end();
  }
}
