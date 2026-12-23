import * as THREE from 'three';

/** Lot d'instances reconstruit à chaque image : un seul draw call par pièce. */
export class Pool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private static white = new THREE.Color(1, 1, 1);
  constructor(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, private readonly cap: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(g, m, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, Pool.white);
    this.mesh.castShadow = shadow; this.mesh.frustumCulled = false; this.mesh.count = 0;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, c: THREE.Color = Pool.white) {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, c); this.n++;
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
