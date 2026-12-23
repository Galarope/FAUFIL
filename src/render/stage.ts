import * as THREE from 'three';
import { damp } from '../core/math';
import { PALETTES, type Palette } from '../data/palettes';
import { ARENA_R, RIPPLE_SPEED } from '../data/tuning';
import { Scissors } from '../game/enemies/scissors';
import { Thimble } from '../game/enemies/thimble';
import { WAVE_RADIUS, type World } from '../game/world';
import type { Settings } from '../save/save';
import { CameraRig } from './cameraRig';
import { ClothView } from './clothView';
import { Decor } from './decor';
import { EnemyView } from './enemyView';
import { Chalk, Lint, Stitches } from './fx';
import { metal } from './materials';
import { buttonGeometry, EYE_OFFSET, needleGeometry } from './models';
import { Pipeline } from './pipeline';
import { Pool } from './pool';
import { buildScenery } from './scenery';
import { ThreadView } from './threadView';
import { titleStrokes } from './title';

export const THREADS: Record<string, { name: string; color: string }> = {
  rouge: { name: 'Vermillon', color: '#e5202b' }, jaune: { name: 'Bouton d’or', color: '#ffc21a' },
  bleu: { name: 'Outremer', color: '#2457ff' }, blanc: { name: 'Écru', color: '#fff3dc' },
};
const COIN_COLORS = ['#f0b429', '#e8572b', '#fff3dc', '#4aa3df', '#d8456b'].map(c => new THREE.Color(c));

/** Assemble la scène et traduit l'état du monde en images. */
export class Stage {
  readonly scene = new THREE.Scene(); readonly rig = new CameraRig(); readonly pipe: Pipeline;
  readonly lint: Lint; readonly stitches: Stitches;
  threadColor = THREADS.rouge.color;
  palette: Palette = PALETTES[0];
  private readonly chalk: Chalk; private readonly enemies = new EnemyView(); private readonly threadView: ThreadView;
  private readonly needle: THREE.Mesh; private readonly coins: Pool; private readonly studs: Pool; private readonly sun: THREE.DirectionalLight;
  private cloth: ClothView | null = null; private decor: Decor | null = null; private world: World | null = null;
  private roll = 0; private pitch = 0; private hurtFx = 0; private bloomT = 0; private t = 0;
  private readonly eye = new THREE.Vector3();
  private readonly tc = new THREE.Color();

  constructor(canvas: HTMLCanvasElement) {
    const s = this.scene;
    s.background = new THREE.Color('#0b2429');
    this.pipe = new Pipeline(canvas, s);
    s.add(new THREE.HemisphereLight('#bcd4ff', '#3b2a36', 0.85));
    const sun = this.sun = new THREE.DirectionalLight('#ffe3b8', 3.3);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 130 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
    s.add(sun, sun.target);
    const rim = new THREE.DirectionalLight('#6fa8ff', 0.75); rim.position.set(25, 18, -35); s.add(rim);
    s.add(buildScenery());
    this.lint = new Lint(s); this.stitches = new Stitches(s); this.chalk = new Chalk(s);
    s.add(this.enemies.group);
    this.threadView = new ThreadView(this.threadColor); s.add(this.threadView.mesh);
    const nm = metal('#f2f6fa', 0.14); nm.vertexColors = true; nm.emissive.set('#8fb4d6'); nm.emissiveIntensity = 0.12;
    this.needle = new THREE.Mesh(needleGeometry(), nm); this.needle.castShadow = true; this.needle.rotation.order = 'YZX'; s.add(this.needle);
    const plastic = new THREE.MeshStandardMaterial({ roughness: 0.28, envMapIntensity: 2 });
    this.coins = new Pool(s, buttonGeometry(2), plastic, 80); this.studs = new Pool(s, buttonGeometry(4), plastic, 8);
  }

  applySettings(s: Settings) {
    this.pipe.setQuality(s.quality); this.rig.shakeScale = s.shake;
    this.threadColor = (THREADS[s.thread] ?? THREADS.rouge).color;
    this.threadView.setColor(this.threadColor);
  }

  load(w: World, mode: CameraRig['mode']) {
    const { cloth: oldCloth, decor: oldDecor } = this;
    this.world = w; this.palette = PALETTES[w.spec.palette];
    this.cloth = new ClothView(w.cloth, this.palette, Math.min(8, this.pipe.renderer.capabilities.getMaxAnisotropy()));
    this.decor = new Decor(w, this.palette);
    this.scene.add(this.cloth.mesh, this.decor.group);
    if (oldCloth) this.scene.remove(oldCloth.mesh);
    if (oldDecor) this.scene.remove(oldDecor.group);
    this.stitches.clear(); this.bloomT = 0; this.hurtFx = 0;
    this.rig.mode = mode;
    this.pipe.warm(this.scene, this.rig.camera);
    // L'ancienne toile n'est libérée qu'après la compilation, pour que son shader soit réutilisé.
    oldCloth?.dispose(); oldDecor?.dispose();
    if (mode === 'title') {
      // Un jardin déjà brodé encadre le titre.
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 6.283, r = 24 + Math.sin(i * 2.7) * 1.2;
        w.cloth.fillDisc(Math.cos(a) * r, Math.sin(a) * r, 4.4 + Math.sin(i * 1.9) * 1.5);
      }
      const y = PALETTES[2].petals[2];
      for (const l of titleStrokes('FAUFIL', 0, -1.6, 1.28)) {
        this.stitches.along(w.cloth, l.map(p => ({ x: p.x + 0.2, z: p.z + 0.25 })), false, y, 0.5, 0.86, 0.24);
        this.stitches.along(w.cloth, l, false, this.threadColor, 0.78, 0.86, 0.24);
      }
    }
  }

  hurt() { this.hurtFx = 1; }

  /** Position d'un point du monde en pixels, pour les textes flottants et l'anneau de souffle. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.rig.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }
  /** Point de la toile sous le curseur. */
  pick(px: number, py: number): { x: number; z: number } | null {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.rig.camera);
    const o = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return o ? { x: o.x, z: o.z } : null;
  }

  update(dt: number, realDt: number) {
    const w = this.world; if (!w || !this.cloth || !this.decor) return;
    this.t += dt;
    const n = w.needle, cloth = w.cloth, h = cloth.height(n.x, n.z);
    if (w.state === 'won') this.bloomT = Math.min(1, this.bloomT + dt * 0.5);
    this.cloth.bloom(n.x, n.z, this.bloomT);
    this.cloth.update(n.x, n.z, n.depth, this.threadColor);
    this.decor.update(dt, this.bloomT > 0.5);

    // Aiguille : tangage selon la vitesse verticale, roulis selon le virage.
    const pitch = n.mode === 'air' ? Math.atan2(n.vy, n.speed * 1.1) : n.mode === 'under' ? -0.55 * (1 - n.depth) : 0.05;
    this.pitch = damp(this.pitch, pitch, 16, dt); this.roll += dt * n.speed * 0.5;
    const o = this.needle;
    o.visible = !(w.state === 'lost') && !(n.invuln > 0 && w.state === 'play' && Math.sin(n.invuln * 32) > 0.35);
    o.position.set(n.x, (n.mode === 'air' ? n.y : h) + 0.26 - n.depth * 1.15, n.z);
    o.rotation.set(this.roll * 0.15, -n.heading, this.pitch); o.scale.setScalar(1.12); o.updateMatrixWorld();
    this.eye.set(EYE_OFFSET, 0, 0).applyMatrix4(o.matrixWorld);
    this.threadView.update(w.thread, cloth, this.eye);
    this.enemies.update(w, this.tc.set(this.threadColor));

    this.drawChalk(w);
    this.drawButtons(w);
    this.lint.update(dt, cloth);

    this.rig.update(realDt, w, innerWidth / innerHeight);
    const f = this.rig.focus; this.sun.target.position.set(f.x, 0, f.z); this.sun.position.set(f.x - 26, 48, f.z - 20);
    this.hurtFx = Math.max(0, this.hurtFx - realDt * 1.6);
    this.pipe.render(this.scene, this.rig.camera, realDt, this.rig.mode === 'play' ? 0.75 : 1, this.hurtFx);
  }

  private drawChalk(w: World) {
    const k = this.chalk, c = w.cloth, n = w.needle;
    k.begin();
    for (const e of w.enemies) {
      if (e instanceof Scissors && e.state === 'aim' && e.stunned <= 0) {
        const boss = e.kind === 'boss', off = boss ? 1.6 : 0.8, L = e.lineLength, locked = e.t > 0.42;
        for (const s of [-1, 1]) k.line(c, e.x - Math.sin(e.aim) * off * s, e.z + Math.cos(e.aim) * off * s, e.aim, L, e.t * 3, locked ? 0.34 : 0.18);
        k.line(c, e.x, e.z, e.aim, L * Math.min(1, e.t * 2.4), 0, locked ? 0.6 : 0.3, locked ? '#ff8a5c' : '#ffffff');
      }
      if (e instanceof Thimble && e.aiming) {
        k.ring(c, e.tx, e.tz, 1.5, this.t * 2, 0.3, '#ff8a5c'); k.ring(c, e.tx, e.tz, 2.4, -this.t, 0.18);
      }
      if (e instanceof Scissors && e.state === 'stuck') k.ring(c, e.x, e.z, e.kind === 'boss' ? 3.4 : 2.3, this.t * 1.4, 0.26, '#ffe08a');
    }
    for (const v of w.waves) { const r = v.age * RIPPLE_SPEED; if (r < WAVE_RADIUS && r > 0.5) k.ring(c, v.x, v.z, r, 0, 0.45, '#ffffff', 34); }
    // Repère d'atterrissage.
    if (n.mode === 'air') k.ring(c, n.x, n.z, 0.55 + Math.min(1, (n.y - c.base(n.x, n.z)) * 0.12), this.t * 4, 0.12, '#fff3dc', 8);
    k.end();
  }

  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly e = new THREE.Euler(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly col = new THREE.Color();
  private drawButtons(w: World) {
    const { m, q, e, p, s } = this;
    this.coins.begin();
    for (const c of w.coins) {
      const blink = c.age > 11 && c.age < 100 && Math.sin(c.age * 18) > 0 ? 0 : 1;
      m.compose(p.set(c.x, w.cloth.height(c.x, c.z) + 0.45 + c.y, c.z), q.setFromEuler(e.set(0.9 + c.y * 0.5, c.age * 4, 0)), s.setScalar(0.42 * Math.min(1, c.age * 6) * blink));
      this.coins.add(m, COIN_COLORS[c.hue]);
    }
    this.coins.end(); this.studs.begin();
    w.studs.forEach((b, i) => {
      if (Math.hypot(b.x, b.z) > ARENA_R) return;
      const y = w.cloth.height(b.x, b.z), wob = Math.sin(b.wobble * 22) * b.wobble * 0.12, S = 1.5;
      const gx = w.cloth.base(b.x + S, b.z) - w.cloth.base(b.x - S, b.z), gz = w.cloth.base(b.x, b.z + S) - w.cloth.base(b.x, b.z - S);
      m.compose(p.set(b.x, y + 0.12, b.z), q.setFromEuler(e.set(-gz / (2 * S) + wob, 0, gx / (2 * S) + wob, 'XZY')), s.set(b.r, 1.35, b.r));
      this.studs.add(m, this.col.set(this.palette.petals[i % 3]));
    });
    this.studs.end();
  }
}
