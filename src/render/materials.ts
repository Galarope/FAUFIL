import * as THREE from 'three';

/** Feutre : mat, couleurs par sommet, liseré duveteux à contre-jour. */
export function felt(opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true, ...opts });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float fz=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2);
      outgoingLight+=diffuseColor.rgb*fz*.55+vec3(.05,.06,.09)*fz;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'felt';
  return m;
}

export const metal = (color: string, rough = 0.24) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1, envMapIntensity: 3.6 });

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
