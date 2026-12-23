import * as THREE from 'three';
import { THREAD } from '../data/tuning';
import type { Cloth } from '../game/cloth';
import type { Thread } from '../game/thread';
import { canvasTexture } from './materials';

const SIDES = 6, RING = SIDES + 1, MAX = THREAD.maxPoints + 4, RADIUS = 0.13;

/** Le fil : un tube torsadé qui entre et sort de la toile au point avant. */
export class ThreadView {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  private readonly pos = new Float32Array(MAX * RING * 3); private readonly nor = new Float32Array(MAX * RING * 3); private readonly uv = new Float32Array(MAX * RING * 2);
  private readonly path = new Float32Array(MAX * 3);

  constructor(color: string) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    for (let i = 0; i < MAX - 1; i++) for (let k = 0; k < SIDES; k++) {
      const a = i * RING + k, b = a + RING;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const attr = (a: Float32Array, n: number) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setIndex(idx).setAttribute('position', attr(this.pos, 3)).setAttribute('normal', attr(this.nor, 3)).setAttribute('uv', attr(this.uv, 2));
    const twist = canvasTexture(64, 64, c => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#8a8a8a'; c.lineWidth = 9;
      for (let i = -64; i < 128; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); }
    });
    this.material = new THREE.MeshStandardMaterial({ color, map: twist, roughness: 0.65, emissive: color, emissiveIntensity: 0.22 });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }

  setColor(c: string) { this.material.color.set(c); this.material.emissive.set(c); }

  update(thread: Thread, cloth: Cloth, eye: THREE.Vector3) {
    const pts = thread.points, n = pts.length, P = this.path;
    if (!n) { this.mesh.geometry.setDrawRange(0, 0); return; }
    for (let i = 0; i < n; i++) {
      const p = pts[i], wave = Math.sin(p.s * 4.3);
      const stitch = p.mode === 'under' ? -0.16 + 0.2 * wave : 0.06 + 0.17 * wave;
      const nearHead = Math.max(0, 1 - (n - 1 - i) / 5);
      P[i * 3] = p.x; P[i * 3 + 2] = p.z;
      P[i * 3 + 1] = cloth.height(p.x, p.z) + p.lift + stitch * (1 - Math.min(1, p.lift)) + nearHead * 0.1;
    }
    P[n * 3] = eye.x; P[n * 3 + 1] = eye.y; P[n * 3 + 2] = eye.z;
    const count = n + 1;
    for (let i = 0; i < count; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(count - 1, i + 1) * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2];
      const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      // Repère local : côté = T × haut, puis dessus = côté × T.
      let sx = -tz, sz = tx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
      const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty;
      const r = RADIUS * Math.min(1, (i + 1) / 6), s = i < n ? pts[i].s : pts[n - 1].s + 0.4;
      for (let k = 0; k <= SIDES; k++) {
        const an = (k / SIDES) * Math.PI * 2, c = Math.cos(an), q = Math.sin(an), v = (i * RING + k) * 3;
        const nx = sx * c + ux * q, ny = uy * q, nz = sz * c + uz * q;
        this.nor[v] = nx; this.nor[v + 1] = ny; this.nor[v + 2] = nz;
        this.pos[v] = P[i * 3] + nx * r; this.pos[v + 1] = P[i * 3 + 1] + ny * r; this.pos[v + 2] = P[i * 3 + 2] + nz * r;
        this.uv[(i * RING + k) * 2] = s * 1.6; this.uv[(i * RING + k) * 2 + 1] = k / SIDES;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
    g.setDrawRange(0, (count - 1) * SIDES * 6);
  }

  dispose() { this.mesh.geometry.dispose(); this.material.map?.dispose(); this.material.dispose(); }
}
