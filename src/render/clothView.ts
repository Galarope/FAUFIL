import * as THREE from 'three';
import type { Palette } from '../data/palettes';
import { ARENA_R, RIPPLE_SPEED } from '../data/tuning';
import { GRID, HALF, MAX_RIPPLES, type Cloth } from '../game/cloth';
import { drawMotif, drawWeave, TILE, type MotifCanvases } from './motifs';

const cache = new Map<string, MotifCanvases>();
export function motifFor(pal: Palette): MotifCanvases {
  let m = cache.get(pal.id);
  if (!m) { m = drawMotif(pal, 77 + pal.id.length * 31); cache.set(pal.id, m); }
  return m;
}
let weave: THREE.CanvasTexture | null = null;

const DISP = /* glsl */`
  uniform vec4 uRip[${MAX_RIPPLES}]; uniform vec4 uBulge; varying vec2 vP;
  float disp(vec2 p){
    float h=0.;
    for(int i=0;i<${MAX_RIPPLES};i++){ vec4 r=uRip[i]; if(r.z<2.2){ float q=distance(p,r.xy)-r.z*${RIPPLE_SPEED.toFixed(1)};
      h+=r.w*exp(-r.z*2.1)*exp(-q*q*.12)*cos(q*1.3); } }
    vec2 d=p-uBulge.xy; return h+uBulge.z*exp(-dot(d,d)*.8);
  }`;

/** Affiche une toile : relief animé, trame, broderie révélée, accrocs effilochés. */
export class ClothView {
  readonly mesh: THREE.Mesh;
  private readonly tex: THREE.DataTexture; private readonly motif: THREE.CanvasTexture; private readonly relief: THREE.CanvasTexture;
  private readonly u;

  constructor(private readonly cloth: Cloth, pal: Palette, aniso: number) {
    const seg = 190, size = HALF * 2, g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, cloth.base(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    this.tex = new THREE.DataTexture(cloth.pixels, GRID, GRID, THREE.RGFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.unpackAlignment = 1;
    const m = motifFor(pal), wrap = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    this.motif = wrap(m.color, true); this.relief = wrap(m.relief, false);
    weave ??= wrap(drawWeave(), false);
    this.u = {
      uRip: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, 99, 0)) },
      uBulge: { value: new THREE.Vector4() }, uMask: { value: this.tex }, uMotif: { value: this.motif }, uRelief: { value: this.relief },
      uWeave: { value: weave }, uAll: { value: 0 }, uAllAt: { value: new THREE.Vector2() }, uGlow: { value: new THREE.Color() },
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DISP}`)
        .replace('#include <beginnormal_vertex>', `vP=position.xz; float e0=disp(vP);
          vec3 objectNormal=normalize(normal+vec3(-(disp(vP+vec2(.2,0.))-e0)/.2,0.,-(disp(vP+vec2(0.,.2))-e0)/.2));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=position+vec3(0.,e0,0.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vP; uniform sampler2D uMask,uMotif,uRelief,uWeave; uniform float uAll; uniform vec2 uAllAt; uniform vec4 uBulge; uniform vec3 uGlow;
          float gSewn; vec2 gW, gM;
          float relief(vec2 dw, vec2 dm){ return mix(texture2D(uWeave,gW+dw).r*.035, texture2D(uRelief,gM+dm).r*.11, gSewn); }`)
        .replace('#include <color_fragment>', `
          if(length(vP)>${(ARENA_R + 0.5).toFixed(1)}) discard;
          gW=vP/2.6; gM=vP/${TILE.toFixed(1)};
          vec2 mk=texture2D(uMask,(vP+${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)}).rg;
          float wv=texture2D(uWeave,gW).r; vec3 rl=texture2D(uRelief,gM).rgb;
          float bloom=clamp((uAll*62.-distance(vP,uAllAt))*.35,0.,1.);
          // Les fils se posent un à un : la valeur monte, chaque fil a son propre seuil.
          gSewn=smoothstep(0.,.18,max(mk.r,bloom)*1.2-.12-(1.-rl.r)*.75);
          float hole=mk.g+(wv-.5)*.07; if(hole>.5) discard;
          float fray=smoothstep(.36,.5,hole);
          vec3 lin=vec3(.335,.395,.475)*(.62+.46*wv);
          lin=mix(lin,vec3(.16,.30,.52),rl.g*.62);
          vec3 emb=texture2D(uMotif,gM).rgb*(.72+.42*rl.r);
          vec3 col=mix(lin,emb,gSewn);
          col=mix(col,vec3(.16,.09,.12)*(.5+wv),fray*.85);
          // Halo discret : on suit l’aiguille même sous la toile.
          vec2 bd=vP-uBulge.xy; col=mix(col,uGlow,clamp(uBulge.z,0.,1.)*exp(-dot(bd,bd)*.75)*.55);
          diffuseColor.rgb=col;`)
        .replace('#include <normal_fragment_maps>', `{
          vec2 dwx=dFdx(gW),dwy=dFdy(gW),dmx=dFdx(gM),dmy=dFdy(gM); float h0=relief(vec2(0.),vec2(0.));
          vec2 dh=vec2(relief(dwx,dmx)-h0,relief(dwy,dmy)-h0);
          vec3 sx=normalize(dFdx(-vViewPosition))*length(dFdx(-vViewPosition)),sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1)*faceDirection;
          normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2)); }`);
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.receiveShadow = true;
  }

  /** Floraison complète de la toile, à la victoire (0 à 1). */
  bloom(x: number, z: number, k: number) { this.u.uAllAt.value.set(x, z); this.u.uAll.value = k; }

  update(nx: number, nz: number, depth: number, glow: string) {
    this.u.uGlow.value.set(glow);
    this.cloth.ripples.forEach((r, i) => this.u.uRip.value[i].set(r.x, r.z, r.age, r.amp));
    this.u.uBulge.value.set(nx, nz, depth * 0.95, 0);
    if (this.cloth.dirty) { this.tex.needsUpdate = true; this.cloth.dirty = false; }
  }

  dispose() {
    this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose(); this.motif.dispose(); this.relief.dispose();
  }
}
