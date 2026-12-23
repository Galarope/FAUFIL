import * as THREE from 'three';
import { ARENA_R } from '../data/tuning';
import { canvasTexture, felt, metal } from './materials';
import { buttonGeometry, needleGeometry, scissorBlade, spoolGeometry, thimbleGeometry } from './models';
import { Rng } from '../core/rng';

function woodTexture() {
  const r = new Rng(12);
  return canvasTexture(1024, 256, g => {
    g.fillStyle = '#c98f4e'; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 240; i++) {
      const y = r.range(0, 256), a = r.range(1, 6), k = r.int(1, 3);
      g.strokeStyle = r.chance(0.5) ? `rgba(110,62,24,${r.range(0.08, 0.3)})` : `rgba(240,190,120,${r.range(0.06, 0.22)})`;
      g.lineWidth = r.range(0.6, 3.2); g.beginPath();
      for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin((x / 1024) * 6.283 * k + i) * a);
      g.stroke();
    }
  });
}

/** Tapis de découpe quadrillé, sous la scène. */
function matTexture() {
  return canvasTexture(1024, 1024, g => {
    g.fillStyle = '#0f3a41'; g.fillRect(0, 0, 1024, 1024);
    const r = new Rng(3);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.05)'; g.fillRect(r.range(0, 1024), r.range(0, 1024), 3, 3); }
    for (let i = 0; i < 25; i++) {
      g.strokeStyle = i % 5 ? 'rgba(150,215,205,.13)' : 'rgba(170,230,220,.42)'; g.lineWidth = i % 5 ? 1.5 : 3;
      const v = (i * 1024) / 25 + 2; g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 1024); g.moveTo(0, v); g.lineTo(1024, v); g.stroke();
    }
  });
}

function tapeTexture() {
  return canvasTexture(1024, 128, g => {
    g.fillStyle = '#e7b93e'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#3a2a12'; g.font = '900 54px Overlock, sans-serif'; g.textAlign = 'center';
    for (let i = 0; i < 40; i++) g.fillRect(i * 25.6, 0, i % 10 ? 3 : 5, i % 10 === 0 ? 62 : i % 5 === 0 ? 44 : 26);
    for (let i = 0; i < 4; i++) g.fillText(String(12 + i), i * 256 + 40, 108);
  });
}

/** Tout ce qui entoure la toile : table, cercle à broder, fournitures. Construit une seule fois. */
export function buildScenery(): THREE.Group {
  const root = new THREE.Group(), wood = woodTexture(), add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s = 1) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; root.add(o); return o;
  };
  const mt = matTexture(); mt.repeat.set(5, 5);
  const table = add(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mt, roughness: 0.85 }), 0, -3.2, 0);
  table.castShadow = false;

  // Pénombre sous la toile, visible par les accrocs.
  const pit = add(new THREE.CircleGeometry(ARENA_R + 0.4, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#160d1c' }), 0, -2.6, 0);
  pit.castShadow = false;

  // Cercle à broder : deux anneaux de bois et une vis en laiton.
  const ring = (r: number, w: number, y0: number, y1: number) => {
    const b = 0.22, p = [[r, y0], [r + w, y0], [r + w, y1 - b], [r + w - b, y1], [r + b, y1], [r, y1 - b], [r, y0]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(p, 128), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 0.8);
    return g;
  };
  const w1 = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5 }), w2 = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5, color: '#d9b083' });
  add(ring(ARENA_R - 0.15, 0.75, -3.1, 0.62), w2);
  add(ring(ARENA_R + 0.68, 0.95, -2.7, 0.95), w1);
  const brass = metal('#e3aa4c', 0.3), a = -0.95, R = ARENA_R + 1.7;
  for (const k of [-1, 1]) { const o = add(new THREE.BoxGeometry(1.3, 2.4, 0.5), brass, Math.cos(a + k * 0.03) * (R + 0.4), 0, Math.sin(a + k * 0.03) * (R + 0.4)); o.rotation.y = -a; }
  const screw = add(new THREE.CylinderGeometry(0.26, 0.26, 5, 12), brass, Math.cos(a) * (R + 0.6), 0.2, Math.sin(a) * (R + 0.6)); screw.rotation.set(Math.PI / 2, 0, a, 'YXZ'); screw.rotation.y = -a;
  const knob = add(new THREE.CylinderGeometry(0.85, 0.85, 0.9, 14), brass, Math.cos(a - 0.09) * (R + 0.6), 0.2, Math.sin(a - 0.09) * (R + 0.6)); knob.rotation.set(Math.PI / 2, -a, 0, 'YXZ');

  // Bobines.
  const sp = spoolGeometry(), pale = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.6, color: '#efd2a4' });
  const spool = (x: number, z: number, s: number, c: string, tip = false) => {
    const g = new THREE.Group(), u = new THREE.Mesh(sp.wood, pale), v = new THREE.Mesh(sp.yarn, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    u.castShadow = v.castShadow = u.receiveShadow = v.receiveShadow = true; g.add(u, v); g.scale.setScalar(s); g.position.set(x, -3.2, z);
    if (tip) { g.rotation.set(Math.PI / 2, 0, 0.6); g.position.y += s * 1.05; }
    root.add(g);
  };
  spool(-35, -17, 5, '#2f6fb3'); spool(-43, -8, 5, '#f0b429'); spool(-36, -29, 5, '#d8456b', true); spool(37, 13, 4.6, '#3f9d6d'); spool(43, 3, 4.6, '#e8572b', true); spool(-37, 22, 4.4, '#7b4fa3');

  // Coussin à épingles.
  const cushion = new THREE.Group(), red = felt({ vertexColors: false, color: '#b52a3a' });
  for (let i = 0; i < 8; i++) { const an = (i / 8) * 6.283, o = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), red); o.scale.set(4.6, 4.2, 3); o.position.set(Math.cos(an) * 3.2, 0, Math.sin(an) * 3.2); o.rotation.y = -an; o.castShadow = o.receiveShadow = true; cushion.add(o); }
  const r = new Rng(8), heads = ['#f4f1de', '#f0b429', '#4aa3df', '#6fc28a'];
  for (let i = 0; i < 9; i++) {
    const pin = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5, 6), metal('#dddddd')), hd = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), new THREE.MeshStandardMaterial({ color: heads[i % 4], roughness: 0.25 }));
    st.position.y = 2.5; hd.position.y = 5; hd.castShadow = st.castShadow = true; pin.add(st, hd); pin.position.set(r.range(-3.4, 3.4), 3, r.range(-3.4, 3.4)); pin.rotation.set(pin.position.z * 0.12, 0, -pin.position.x * 0.12); cushion.add(pin);
  }
  cushion.position.set(37, -0.6, -20); root.add(cushion);

  // Mètre ruban.
  const curve = new THREE.CatmullRomCurve3([[-60, 0, 34], [-36, 0, 37], [-14, 0, 33.5], [8, 0, 37], [30, 0, 33], [58, 0, 38]].map(v => new THREE.Vector3(...v as [number, number, number])));
  const N = 160, tape = new THREE.PlaneGeometry(1, 1, N, 1), tp = tape.attributes.position, uv = tape.attributes.uv;
  for (let i = 0; i <= N; i++) {
    const c = curve.getPointAt(i / N), t = curve.getTangentAt(i / N);
    for (const k of [0, 1]) { const o = (k ? 1 : -1) * 1.7; tp.setXYZ(k * (N + 1) + i, c.x - t.z * o, -2.95 + Math.sin(i * 0.12) * 0.12, c.z + t.x * o); uv.setXY(k * (N + 1) + i, (i / N) * 8, 1 - k); }
  }
  tape.computeVertexNormals();
  add(tape, new THREE.MeshStandardMaterial({ map: tapeTexture(), roughness: 0.7, side: THREE.DoubleSide }));

  // Ciseaux au repos, dé, boutons, aiguilles.
  const steel = metal('#d5dde6', 0.22); steel.vertexColors = true;
  for (const k of [1, -1] as const) { const b = scissorBlade(k); for (const [g, m] of [[b.steel, steel], [b.grip, felt({ color: '#ffffff' })]] as const) { const o = add(g, m, 10, -2.5, -41, 7); o.rotation.y = 2.8 + k * 0.17; } }
  add(thimbleGeometry(), brass, -20, -3.2, -36, 2.6);
  const bg = buttonGeometry(), cols = ['#f0b429', '#e8572b', '#f4f1de', '#4aa3df', '#d8456b', '#6fc28a'];
  for (let i = 0; i < 20; i++) {
    const an = r.range(0, 6.283), d = r.range(32, 48);
    const o = add(bg, new THREE.MeshStandardMaterial({ color: cols[i % 6], roughness: 0.32 }), Math.cos(an) * d, -3.1, Math.sin(an) * d, r.range(1.1, 2.1)); o.rotation.y = r.range(0, 6);
  }
  const ng = needleGeometry(), nm = metal('#e8edf2', 0.16); nm.vertexColors = true;
  for (const [x, z, t] of [[33, 24, 0.5], [35.5, 25, 0.8], [-31, 28, 2.2]]) { const o = add(ng, nm, x, -2.9, z, 2); o.rotation.y = t; }
  root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return root;
}
