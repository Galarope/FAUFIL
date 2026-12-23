import * as THREE from 'three';
import type { P2 } from '../core/geometry2d';
import type { Cloth } from '../game/cloth';
import { Pool } from './pool';
import { felt } from './materials';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();

/** Brins de fil projetés : les « étincelles » du jeu. */
export class Lint {
  private readonly pool: Pool;
  private list: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; spin: number; life: number; max: number; size: number; col: THREE.Color }[] = [];
  constructor(parent: THREE.Object3D) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(0, 0.22, 0.05), new THREE.Vector3(0.3, 0, 0));
    this.pool = new Pool(parent, new THREE.TubeGeometry(curve, 5, 0.045, 4), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 700, false);
  }
  burst(x: number, y: number, z: number, n: number, color: string, power = 6, up = 7, size = 1) {
    for (let i = 0; i < n && this.list.length < 700; i++) {
      const a = Math.random() * 6.283, v = power * (0.3 + Math.random() * 0.7), life = 0.5 + Math.random() * 0.6;
      this.list.push({ x, y: y + 0.2, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.4 + Math.random() * 0.7), rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 16, life, max: life, size: size * (0.7 + Math.random() * 0.6), col: new THREE.Color(color) });
    }
  }
  update(dt: number, cloth: Cloth) {
    this.pool.begin();
    this.list = this.list.filter(o => {
      if ((o.life -= dt) <= 0) return false;
      const f = Math.exp(-dt * 1.8);
      o.vx *= f; o.vz *= f; o.vy -= 17 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.spin * dt;
      const h = cloth.base(o.x, o.z) + 0.05;
      if (o.y < h) { o.y = h; o.vy *= -0.25; o.vx *= 0.7; o.vz *= 0.7; }
      this.pool.add(m.compose(p.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx, o.ry, 0)), s.setScalar(o.size * Math.min(1, o.life / o.max * 2.2))), o.col);
      return true;
    });
    this.pool.end();
  }
}

/** Points cousus définitifs : contours des boucles, reprises d'accrocs, lettres du titre. */
export class Stitches {
  private readonly mesh: THREE.InstancedMesh;
  private next = 0; private used = 0;
  private static readonly CAP = 4000;
  constructor(parent: THREE.Object3D) {
    this.mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.5, 1.6, 3, 7).rotateZ(Math.PI / 2), felt({ vertexColors: false, roughness: 0.75 }), Stitches.CAP);
    this.mesh.setColorAt(0, c.set('#fff'));
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    parent.add(this.mesh);
  }
  clear() { this.next = this.used = this.mesh.count = 0; }
  one(cloth: Cloth, ax: number, az: number, bx: number, bz: number, color: string, w = 0.2) {
    const len = Math.hypot(bx - ax, bz - az), ya = cloth.base(ax, az), yb = cloth.base(bx, bz);
    m.compose(p.set((ax + bx) / 2, (ya + yb) / 2 + w * 0.22, (az + bz) / 2),
      q.setFromEuler(e.set(0, -Math.atan2(bz - az, bx - ax), Math.atan2(yb - ya, len), 'YZX')), s.set(len / 2.6, w * 0.75, w));
    this.mesh.setMatrixAt(this.next, m); this.mesh.setColorAt(this.next, c.set(color));
    this.next = (this.next + 1) % Stitches.CAP; this.used = Math.min(Stitches.CAP, this.used + 1);
    this.mesh.count = this.used; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
  /** Coud une ligne brisée au point avant. */
  along(cloth: Cloth, pts: readonly P2[], closed: boolean, color: string, w = 0.2, len = 0.62, gap = 0.3) {
    let carry = 0, on = true, sx = pts[0].x, sz = pts[0].z;
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.z - a.z); let d = 0;
      while (L - d > (on ? len : gap) - carry) {
        d += (on ? len : gap) - carry; carry = 0;
        const x = a.x + ((b.x - a.x) * d) / L, z = a.z + ((b.z - a.z) * d) / L;
        if (on) this.one(cloth, sx, sz, x, z, color, w);
        sx = x; sz = z; on = !on;
      }
      carry += L - d;
    }
  }
  /** Reprise d'un accroc : fils croisés serrés. */
  darn(cloth: Cloth, x: number, z: number, r: number, color: string) {
    for (let v = -r; v <= r; v += 0.42) {
      const h = Math.sqrt(Math.max(0, r * r - v * v)) + 0.25;
      this.one(cloth, x - h, z + v, x + h, z + v, color, 0.17);
      if (Math.abs(v) < r * 0.85) this.one(cloth, x + v, z - h, x + v, z + h, '#fff6e0', 0.13);
    }
  }
}

/** Marques de craie : toutes les annonces d'attaque passent par ici. */
export class Chalk {
  private readonly pool: Pool;
  constructor(parent: THREE.Object3D) {
    this.pool = new Pool(parent, new THREE.BoxGeometry(1, 0.03, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.94, toneMapped: false }), 500, false);
  }
  begin() { this.pool.begin(); }
  dash(cloth: Cloth, ax: number, az: number, bx: number, bz: number, w = 0.24, color = '#ffffff') {
    const len = Math.hypot(bx - ax, bz - az), ya = cloth.height(ax, az), yb = cloth.height(bx, bz);
    this.pool.add(m.compose(p.set((ax + bx) / 2, (ya + yb) / 2 + 0.09, (az + bz) / 2), q.setFromEuler(e.set(0, -Math.atan2(bz - az, bx - ax), Math.atan2(yb - ya, len), 'YZX')), s.set(len, 1, w)), c.set(color));
  }
  line(cloth: Cloth, x: number, z: number, a: number, len: number, phase: number, w = 0.24, color?: string) {
    for (let d = (phase % 1) * 1.3; d < len; d += 1.3) this.dash(cloth, x + Math.cos(a) * d, z + Math.sin(a) * d, x + Math.cos(a) * Math.min(len, d + 0.8), z + Math.sin(a) * Math.min(len, d + 0.8), w, color);
  }
  ring(cloth: Cloth, x: number, z: number, r: number, spin: number, w = 0.22, color?: string, n = Math.max(8, Math.round(r * 5))) {
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * 6.283, b = a + (6.283 / n) * 0.62;
      this.dash(cloth, x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(b) * r, z + Math.sin(b) * r, w, color);
    }
  }
  end() { this.pool.end(); }
}
