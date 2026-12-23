import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Settings } from '../save/save';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** Rendu principal : scène anticrénelée, flou de bascule « miniature », vignettage, qualité adaptative. */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private rt!: THREE.WebGLRenderTarget; private blurA!: THREE.WebGLRenderTarget; private blurB!: THREE.WebGLRenderTarget;
  private blur: THREE.ShaderMaterial; private final: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  private scale = 1; private slow = 0; private fast = 0; private avg = 1 / 60;
  private quality: Settings['quality'] = 'auto';

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.32;
    pm.dispose();
    this.blur = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 d;
        void main(){ vec4 c=texture2D(t,vUv)*.196; 
          c+=(texture2D(t,vUv+d*1.41)+texture2D(t,vUv-d*1.41))*.297; c+=(texture2D(t,vUv+d*3.29)+texture2D(t,vUv-d*3.29))*.094;
          c+=(texture2D(t,vUv+d*5.2)+texture2D(t,vUv-d*5.2))*.011; gl_FragColor=c; }`,
    });
    this.final = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, b: { value: null }, tilt: { value: 1 }, hurt: { value: 0 } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t,b; uniform float tilt,hurt;
        void main(){ vec3 s=texture2D(t,vUv).rgb, f=texture2D(b,vUv).rgb;
          float y=abs(vUv.y-.47); float k=smoothstep(.27,.52,y)*tilt;
          vec3 c=mix(s,f,k); c+=max(f-.75,0.)*.22;
          vec2 q=vUv-.5; float v=smoothstep(.35,.95,length(q*vec2(1.15,1.)));
          c*=1.-v*.62; c=mix(c,vec3(.55,.02,.04)*(.4+dot(c,vec3(.33))),v*hurt);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.resize();
  }

  setQuality(q: Settings['quality']) {
    this.quality = q;
    this.scale = q === 'low' ? 0.7 : 1;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 2 : 1.5) * this.scale);
    r.setSize(w, h);
    const s = r.getDrawingBufferSize(new THREE.Vector2());
    this.rt?.dispose(); this.blurA?.dispose(); this.blurB?.dispose();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: this.quality === 'low' ? 0 : 4 });
    const bw = Math.max(1, s.x >> 1), bh = Math.max(1, s.y >> 1);
    this.blurA = new THREE.WebGLRenderTarget(bw, bh, opt);
    this.blurB = new THREE.WebGLRenderTarget(bw, bh, opt);
  }

  /** En mode automatique, baisse la résolution si la cadence chute, la remonte si elle tient. */
  private adapt(dt: number) {
    if (this.quality !== 'auto' || document.hidden || dt > 0.25) return;
    this.avg += (dt - this.avg) * 0.05;
    this.slow = this.avg > 1 / 48 ? this.slow + dt : 0;
    this.fast = this.avg < 1 / 57 ? this.fast + dt : 0;
    if (this.slow > 1.5 && this.scale > 0.55) { this.scale -= 0.15; this.slow = 0; this.avg = 1 / 60; this.resize(); }
    else if (this.fast > 20 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.15); this.fast = 0; this.resize(); }
  }

  /** Compile d'avance tous les matériaux, y compris ceux des ennemis pas encore apparus. */
  warm(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    r.setRenderTarget(this.rt); r.compile(scene, camera); r.setRenderTarget(null);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number, tilt: number, hurt: number) {
    const r = this.renderer;
    this.adapt(dt);
    r.info.reset();
    r.setRenderTarget(this.rt); r.render(scene, camera);
    const pass = (m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => { this.quad.material = m; r.setRenderTarget(target); this.quad.render(r); };
    const b = this.blur.uniforms;
    // Deux passages, le second plus large : flou doux sans blocs visibles.
    for (const [src, k] of [[this.rt, 1], [this.blurB, 2.1]] as const) {
      b.t.value = src.texture; b.d.value.set(k / this.blurA.width, 0); pass(this.blur, this.blurA);
      b.t.value = this.blurA.texture; b.d.value.set(0, k / this.blurA.height); pass(this.blur, this.blurB);
    }
    const f = this.final.uniforms;
    f.t.value = this.rt.texture; f.b.value = this.blurB.texture; f.tilt.value = tilt; f.hurt.value = hurt;
    pass(this.final, null);
  }
}
