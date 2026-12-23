import * as THREE from 'three';
import { easeOutBack } from '../core/math';
import { Rng } from '../core/rng';
import { ARENA_R } from '../data/tuning';
import type { Palette } from '../data/palettes';
import type { World } from '../game/world';
import { felt } from './materials';
import * as M from './models';

interface Sprout { x: number; z: number; rot: number; size: number; grow: number; target: number; meshes: THREE.InstancedMesh[]; i: number; bend: number }
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

let geos: THREE.BufferGeometry[][] | null = null;

/** Fleurs, pompons et touffes : invisibles au départ, ils poussent là où la toile est brodée. */
export class Decor {
  readonly group = new THREE.Group();
  private readonly sprouts: Sprout[] = [];
  private readonly all: THREE.InstancedMesh[] = [];
  private cursor = 0;
  private readonly mat = felt();

  constructor(private readonly w: World, pal: Palette) {
    geos ??= [[M.flowerPetals(), M.flowerHeart()], [M.pompomGeometry()], [M.leafTuft()], [M.toadstool(), M.toadDots()]];
    const r = new Rng(w.spec.seed ^ 0xdec0), spots: { x: number; z: number }[] = [];
    for (let i = 0; i < 3000 && spots.length < 300; i++) {
      const a = r.range(0, 6.283), d = Math.sqrt(r.next()) * (ARENA_R - 1.4), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (spots.some(o => Math.hypot(o.x - x, o.z - z) < 1.45) || w.studs.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.7)) continue;
      spots.push({ x, z });
    }
    const counts = [0, 0, 0, 0], kinds = spots.map(() => { const v = r.next(); return v < 0.42 ? 0 : v < 0.55 ? 1 : v < 0.92 ? 2 : 3; });
    for (const k of kinds) counts[k]++;
    const meshes = geos.map((gs, k) => gs.map(g => {
      const im = new THREE.InstancedMesh(g, this.mat, Math.max(1, counts[k]));
      im.castShadow = true; im.frustumCulled = false; this.group.add(im); this.all.push(im);
      return im;
    }));
    const used = [0, 0, 0, 0], c = new THREE.Color();
    spots.forEach((o, n) => {
      const k = kinds[n], i = used[k]++;
      c.set(k === 2 ? r.pick(pal.leaf) : k === 3 ? '#e2413a' : r.pick(pal.petals));
      if (k === 3) c.set(pal.petals[2]);
      meshes[k].forEach((im, j) => { im.setMatrixAt(i, HIDDEN); im.setColorAt(i, j ? new THREE.Color(1, 1, 1) : c); });
      this.sprouts.push({ ...o, rot: r.range(0, 6.28), size: r.range(0.8, 1.25) * (k === 2 ? 0.95 : 1.1), grow: 0, target: 0, meshes: meshes[k], i, bend: 0 });
    });
  }

  update(dt: number, all: boolean) {
    const n = this.w.needle, touched = new Set<THREE.InstancedMesh>(), S = this.sprouts;
    // L'état de la toile est relu par petits lots.
    for (let k = 0; k < 40; k++) {
      const o = S[this.cursor = (this.cursor + 1) % S.length];
      const on = all || (this.w.cloth.isSewn(o.x, o.z) && !this.w.openTears.some(t => Math.hypot(t.x - o.x, t.z - o.z) < t.r * 1.3));
      if (on && !o.target) o.target = 1; else if (!on && o.target) o.target = 0;
    }
    for (const o of S) {
      const near = n.mode === 'over' && Math.hypot(n.x - o.x, n.z - o.z) < 1.1 ? 1 : 0;
      if (o.grow === o.target && !near && o.bend < 0.01) continue;
      o.bend += (near - o.bend) * Math.min(1, dt * (near ? 25 : 6));
      o.grow = o.target ? Math.min(1, o.grow + dt * 1.9) : Math.max(0, o.grow - dt * 3);
      const k = o.grow <= 0 ? 0 : o.target ? Math.max(0.001, easeOutBack(o.grow)) : o.grow;
      const a = Math.atan2(o.z - n.z, o.x - n.x), t = o.bend * 1.1;
      m.compose(p.set(o.x, this.w.cloth.base(o.x, o.z) - 0.03, o.z), q.setFromEuler(e.set(Math.sin(a) * t, o.rot, -Math.cos(a) * t, 'XZY')), s.setScalar(o.size * k));
      for (const im of o.meshes) { im.setMatrixAt(o.i, m); touched.add(im); }
    }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const im of this.all) im.dispose(); this.mat.dispose(); }
}
