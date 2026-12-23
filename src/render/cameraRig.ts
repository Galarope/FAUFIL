import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { World } from '../game/world';

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(38, 1, 1, 260);
  readonly focus = new THREE.Vector3(0, 0, 0);
  mode: 'title' | 'play' | 'show' = 'title';
  private dist = 60; private tilt = 1.02; private trauma = 0; private t = 0; private kick = 0;
  shakeScale = 1;

  shake(v: number) { this.trauma = Math.min(1, this.trauma + v); }
  /** Petit coup de zoom sur les boucles réussies. */
  punch(v: number) { this.kick = Math.min(3, this.kick + v); }

  snap(x: number, z: number) { this.focus.set(x, 0, z); }

  update(dt: number, w: World, aspect: number) {
    const n = w.needle, c = this.camera;
    this.t += dt;
    if (c.aspect !== aspect) { c.aspect = aspect; c.updateProjectionMatrix(); }
    // Sur un écran étroit, on recule pour garder la même largeur visible.
    const wide = Math.max(1, 1.45 / aspect);
    let fx = 0, fz = 0, dist = 33 * wide, tilt = 0.98, k = 4.2;
    if (this.mode === 'play') {
      fx = clamp(n.x + n.vx * 0.26, -19, 19); fz = clamp(n.z + n.vz * 0.3 + 0.6, -19, 20);
      dist += (n.mode === 'air' ? Math.min(3, n.y * 0.45) : n.mode === 'under' ? -1.2 : 0);
      const boss = w.enemies.find(e => e.kind === 'boss');
      if (boss) { fx = fx * 0.8 + boss.x * 0.2; fz = fz * 0.8 + boss.z * 0.2; dist += 5; }
    } else if (this.mode === 'title') { fx = Math.sin(this.t * 0.12) * 1.5; fz = 5.5; dist = 52 * wide; tilt = 0.93; k = 1.6; }
    else { fx = 0; fz = 2; dist = 74 * wide; tilt = 1.12; k = 1.5; }
    this.focus.x = damp(this.focus.x, fx, k, dt); this.focus.z = damp(this.focus.z, fz, k, dt);
    this.dist = damp(this.dist, dist, this.mode === 'play' ? 3 : 1.5, dt); this.tilt = damp(this.tilt, tilt, 2.5, dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma ** 2 * this.shakeScale, d = this.dist - this.kick;
    c.position.set(this.focus.x + Math.sin(this.t * 47) * s * 0.9, Math.sin(this.tilt) * d + Math.sin(this.t * 39 + 1) * s * 0.7, this.focus.z + Math.cos(this.tilt) * d);
    c.lookAt(this.focus.x + Math.sin(this.t * 41) * s * 0.4, 0, this.focus.z);
  }
}
