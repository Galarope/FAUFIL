import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Prépare une géométrie pour la fusion : couleur par sommet, transformation appliquée. */
export function part(g: THREE.BufferGeometry, color: string, pos = V(), rot = V(), scale: THREE.Vector3 | number = 1): THREE.BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g.clone();
  const s = typeof scale === 'number' ? V(scale, scale, scale) : scale;
  out.applyMatrix4(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(rot.x, rot.y, rot.z)), s));
  const c = new THREE.Color(color), n = out.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.dispose();
  return out;
}
export const merge = (list: THREE.BufferGeometry[]) => { const m = mergeGeometries(list)!; list.forEach(g => g.dispose()); return m; };
const ball = (r: number, d = 14) => new THREE.SphereGeometry(r, d, Math.ceil(d * 0.7));

/** Boule de feutre légèrement bosselée. */
function fuzz(r: number, amount = 0.08, detail = 3) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    const k = 1 + amount * Math.sin(x * 9 + y * 5) * Math.sin(y * 8 - z * 6) * Math.sin(z * 9 + x * 4);
    p.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Aiguille pointée vers +X, chas à l'origine arrière (x = -1.5). */
export function needleGeometry(): THREE.BufferGeometry {
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    prof.push(new THREE.Vector2(0.155 * Math.pow(1 - t, 0.62) * (0.9 + 0.1 * Math.sin(t * 3)) + 0.002, t * 2.75 - 1));
  }
  const shaft = new THREE.LatheGeometry(prof, 18).rotateZ(-Math.PI / 2);
  const eye = new THREE.TorusGeometry(0.21, 0.085, 10, 26).scale(1.75, 1, 1).translate(-1.3, 0, 0).rotateX(Math.PI / 2);
  return merge([part(shaft, '#ffffff'), part(eye, '#ffd88a')]);
}
export const EYE_OFFSET = -1.35;

export const mothBody = () => merge([
  part(fuzz(0.36), '#8d7f9c', V(-0.22, 0, 0), V(), V(1.5, 0.9, 0.95)),
  part(fuzz(0.35, 0.12), '#d9cfe0', V(0.24, 0.06, 0)),
  part(fuzz(0.25), '#8d7f9c', V(0.55, 0.1, 0)),
  part(ball(0.1), '#17121f', V(0.71, 0.18, 0.13)), part(ball(0.1), '#17121f', V(0.71, 0.18, -0.13)),
  part(ball(0.035, 8), '#ffffff', V(0.79, 0.23, 0.13)), part(ball(0.035, 8), '#ffffff', V(0.79, 0.23, -0.13)),
  ...[1, -1].map(s => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.65, 0.25, 0.08 * s), V(0.85, 0.5, 0.2 * s), V(1.12, 0.5, 0.36 * s)]), 8, 0.03, 5), '#5c5068')),
]);
export function mothWing(side: 1 | -1) {
  const shape = (pts: number[][]) => { const s = new THREE.Shape(); s.moveTo(0, 0); for (const p of pts) s.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 10 }); };
  const fore = shape([[0.4, 0.4, 0.75, 1.1, 0.35, 1.35], [-0.1, 1.45, -0.4, 0.8, 0, 0]]);
  const hind = shape([[-0.1, 0.5, -0.4, 1.1, -0.75, 0.95], [-1, 0.75, -0.6, 0.1, 0, 0]]);
  const g = merge([
    part(fore, '#b9a9c6', V(0.12, 0, 0)), part(hind, '#9d8cae', V(-0.02, 0, -0.03)),
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14), '#f1e4c8', V(0.36, 0.98, 0.03), V(Math.PI / 2)),
    part(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 12), '#4a3b57', V(0.36, 0.98, 0.03), V(Math.PI / 2)),
  ]).rotateX(Math.PI / 2);
  if (side < 0) { g.scale(1, 1, -1); flip(g); }
  return g;
}
/** Réoriente les triangles après une symétrie. */
function flip(g: THREE.BufferGeometry) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
    const t = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(i + 1, k)); a.setComponent(i + 1, k, t);
  }
}

export const larvaSegment = () => merge([
  part(fuzz(0.5, 0.1), '#c9a56b', V(0, 0, 0), V(), V(0.8, 0.85, 1)),
  part(new THREE.TorusGeometry(0.44, 0.085, 6, 18), '#6d4630', V(), V(0, Math.PI / 2, 0), V(1, 0.9, 1.05)),
]);
export const larvaHead = () => merge([
  part(fuzz(0.46, 0.05), '#6d4630'),
  part(ball(0.15), '#fff4dd', V(0.33, 0.24, 0.2)), part(ball(0.15), '#fff4dd', V(0.33, 0.24, -0.2)),
  part(ball(0.08), '#1a1012', V(0.45, 0.26, 0.2)), part(ball(0.08), '#1a1012', V(0.45, 0.26, -0.2)),
  part(new THREE.ConeGeometry(0.09, 0.26, 7), '#f1e4c8', V(0.44, -0.08, 0.13), V(0, 0, -1.9)), part(new THREE.ConeGeometry(0.09, 0.26, 7), '#f1e4c8', V(0.44, -0.08, -0.13), V(0, 0, -1.9)),
]);

/** Une branche de ciseaux : pivot à l'origine, lame vers +X, anneau vers -X. */
export function scissorBlade(side: 1 | -1): { steel: THREE.BufferGeometry; grip: THREE.BufferGeometry } {
  const s = new THREE.Shape();
  s.moveTo(-0.25, -0.17); s.lineTo(2.6, 0.12); s.quadraticCurveTo(1.6, 0.3, 0.2, 0.3); s.lineTo(-0.35, 0.2); s.lineTo(-1.1, -0.18); s.lineTo(-1.05, -0.4); s.closePath();
  const blade = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  const steel = merge([part(blade, '#ffffff', V(0, 0, side * 0.075 - 0.035)), part(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 16), '#ffd48a', V(0, 0.03, side * 0.12), V(Math.PI / 2))]);
  const grip = merge([part(new THREE.TorusGeometry(0.42, 0.14, 10, 24), '#2f3340', V(-1.5, -0.5, side * 0.075), V(), V(1.15, 0.9, 1))]);
  if (side < 0) for (const g of [steel, grip]) { g.scale(1, -1, 1); flip(g); }
  // Plan de coupe horizontal : l'épaisseur devient verticale.
  for (const g of [steel, grip]) g.rotateX(Math.PI / 2);
  return { steel, grip };
}

export const thimbleGeometry = () => {
  const p = [[0, 1.75], [0.45, 1.72], [0.72, 1.55], [0.85, 1.2], [1.02, 0.25], [1.12, 0.2], [1.14, 0.02], [1.02, 0], [0.92, 0.2], [0.7, 1.2], [0, 1.4]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(p, 34);
};

export function buttonGeometry(holes = 4): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.absarc(0, 0, 1, 0, Math.PI * 2);
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2 + Math.PI / 4, h = new THREE.Path();
    h.absarc(Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.125, 0, Math.PI * 2, true); s.holes.push(h);
  }
  const disc = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 36 }).rotateX(-Math.PI / 2);
  return merge([part(disc, '#ffffff'), part(new THREE.TorusGeometry(0.88, 0.12, 10, 40).rotateX(Math.PI / 2), '#ffffff', V(0, 0.2, 0))]);
}

// ——— Décor qui pousse sur la broderie ———
export const flowerPetals = () => merge(Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  return part(ball(0.3, 10), i % 2 ? '#ffffff' : '#ececec', V(Math.cos(a) * 0.36, 0.62, Math.sin(a) * 0.36), V(0, -a, 0.35), V(1, 0.24, 0.68));
}));
export const flowerHeart = () => merge([
  part(fuzz(0.2, 0.12, 2), '#ffe2a0', V(0, 0.7, 0), V(), V(1, 0.7, 1)),
  part(new THREE.CylinderGeometry(0.045, 0.06, 0.64, 6), '#7fae5a', V(0, 0.3, 0)),
  part(ball(0.2, 8), '#7fae5a', V(0.16, 0.22, 0), V(0, 0, 0.6), V(1, 0.18, 0.5)),
]);
export const pompomGeometry = () => {
  const list: THREE.BufferGeometry[] = [part(fuzz(0.3, 0.1, 2), '#d8d8d8', V(0, 0.34, 0))];
  for (let i = 0; i < 70; i++) {
    const y = 1 - (i / 69) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r);
    const g = new THREE.ConeGeometry(0.055, 0.22, 4), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d));
    list.push(part(g, i % 3 ? '#ffffff' : '#c8c8c8', d.multiplyScalar(0.33).add(V(0, 0.34, 0)), V(e.x, e.y, e.z)));
  }
  return merge(list);
};
export const leafTuft = () => merge(Array.from({ length: 5 }, (_, i) => {
  const a = (i / 5) * Math.PI * 2;
  return part(new THREE.ConeGeometry(0.13, 0.62 + (i % 2) * 0.22, 6), i % 2 ? '#ffffff' : '#d5d5d5', V(Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17), V(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45), V(1, 1, 0.55));
}));
export const toadstool = () => merge([
  part(new THREE.CylinderGeometry(0.13, 0.17, 0.5, 10), '#fff6e4', V(0, 0.25, 0)),
  part(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff', V(0, 0.45, 0), V(), V(1, 0.85, 1)),
]);
export const toadDots = () => merge([[0, 0.8, 0], [0.24, 0.7, 0.1], [-0.2, 0.7, 0.18], [0.02, 0.7, -0.26], [-0.3, 0.58, -0.12], [0.18, 0.6, 0.31]].map(([x, y, z]) => part(ball(0.075, 8), '#fff6e4', V(x, y, z))));

export function spoolGeometry(): { wood: THREE.BufferGeometry; yarn: THREE.BufferGeometry } {
  const p = [[0.3, 0], [1, 0], [1.05, 0.08], [1, 0.22], [0.62, 0.34], [0.6, 2.06], [1, 2.18], [1.05, 2.32], [1, 2.4], [0.3, 2.4], [0.3, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const y: THREE.Vector2[] = [new THREE.Vector2(0.6, 0.36)];
  for (let i = 0; i <= 44; i++) y.push(new THREE.Vector2(0.9 + (i % 2) * 0.035, 0.38 + (i / 44) * 1.64));
  y.push(new THREE.Vector2(0.6, 2.04));
  return { wood: new THREE.LatheGeometry(p, 36), yarn: new THREE.LatheGeometry(y, 40) };
}
