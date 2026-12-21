// Barro cru procedural: manchas de tom, grão, pontinhos e marcas de modelagem.
// O modelo não tem textura; tudo é calculado no shader a partir da posição.
// Em aparelhos fracos o ruído usa menos camadas (lowQuality).
// O mesmo shader pinta a região possível do furo destacado (ver regions.js).
import * as THREE from 'three';
import { REGION_MAX, REGION_SLOTS, REGION_VERTS } from './regions.js';

const regionGlsl = `
varying vec3 vClayN;
uniform float uROn;
uniform int uRCount;
uniform vec3 uRC[${REGION_MAX}];
uniform vec3 uRU[${REGION_MAX}];
uniform vec3 uRV[${REGION_MAX}];
uniform vec3 uRN[${REGION_MAX}];
uniform sampler2D uRMap;
uniform mat4 uRProj;
uniform int uRLen[${REGION_MAX}];
uniform vec4 uRP[${REGION_MAX * REGION_SLOTS}];
`;

// pinta por cima da cor do barro: dentro da região um vermelho claro, na borda um tracejado
const regionPaint = `
  if (uROn > .5) {
    vec3 nm = normalize(vClayN);
    // só a pele que aparece na vista de desenho (mapa de profundidade) recebe tinta
    vec4 rc = uRProj * vec4(vClay, 1.);
    vec3 rn = rc.xyz / rc.w;
    float seenDepth = unpackRGBAToDepth(texture2D(uRMap, rn.xy * .5 + .5));
    bool seen = rn.z * .5 + .5 <= seenDepth + .006 && all(lessThan(abs(rn.xy), vec2(1.)));
    float fill = 0., line = 0.;
    for (int r = 0; r < ${REGION_MAX}; r++) {
      if (r >= uRCount) break;
      vec3 q = vClay - uRC[r];
      vec2 p = vec2(dot(q, uRU[r]), dot(q, uRV[r]));
      // tamanho de um pixel no plano da região (antes de qualquer desvio, para a derivada valer)
      vec2 fw = fwidth(p);
      float px = max(max(fw.x, fw.y), 1e-6);
      if (!seen || dot(nm, uRN[r]) < -.1) continue;
      bool odd = false;
      float cum = 0., bestD = 1e9, bestS = 0.;
      for (int i = 0; i < ${REGION_VERTS}; i++) {
        if (i >= uRLen[r]) break;
        vec4 wa = uRP[r * ${REGION_SLOTS} + i / 2];
        vec4 wb = uRP[r * ${REGION_SLOTS} + (i + 1) / 2];
        vec2 a = mod(float(i), 2.) < .5 ? wa.xy : wa.zw;
        vec2 b = mod(float(i + 1), 2.) < .5 ? wb.xy : wb.zw;
        vec2 e = b - a;
        float len = length(e);
        float t = clamp(dot(p - a, e) / max(len * len, 1e-12), 0., 1.);
        float d = length(p - a - e * t);
        if (d < bestD) { bestD = d; bestS = cum + t * len; }
        cum += len;
        if ((a.y > p.y) != (b.y > p.y) && p.x < e.x * (p.y - a.y) / (b.y - a.y) + a.x) odd = !odd;
      }
      if (odd) fill = 1.;
      float dash = step(.4, fract(bestS / (px * 16.)));
      line = max(line, smoothstep(2. * px, 1. * px, bestD) * dash);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .1, .08), .5 * fill);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .03, .02), line);
  }
`;

const noise = (octaves) => `
varying vec3 vClay;
uniform float uBump;
float hsh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<${octaves};i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float clayH(vec3 p){
  float h=fb(p*38.)*.7+vn(p*190.)*.22+vn(p*420.)*.06;
  float marks=smoothstep(.5,.72,fb(p*4.+3.));
  h+=marks*.3*(sin(dot(p,vec3(.6,1.,.3))*140.+fb(p*14.)*7.)*.5+.5);
  return h;}
vec3 clayN(vec3 pos,vec3 n,float h){vec3 dx=dFdx(pos),dy=dFdy(pos);vec3 r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);
  vec2 dh=vec2(dFdx(h),dFdy(h))*uBump;vec3 g=sign(det)*(dh.x*r1+dh.y*r2);return normalize(abs(det)*n-g);}
`;

export function createClayMaterial(color, { lowQuality = false } = {}) {
  const octaves = lowQuality ? 2 : 4;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0, envMapIntensity: 0.45 });
  material.extensions = { derivatives: true };
  material.customProgramCacheKey = () => `clay-${octaves}`;
  // uniforms da região: o mesmo objeto vai para o shader, então basta mudar os valores
  const region = {
    uROn: { value: 0 },
    uRCount: { value: 0 },
    uRC: { value: Array.from({ length: REGION_MAX }, () => new THREE.Vector3()) },
    uRU: { value: Array.from({ length: REGION_MAX }, () => new THREE.Vector3()) },
    uRV: { value: Array.from({ length: REGION_MAX }, () => new THREE.Vector3()) },
    uRN: { value: Array.from({ length: REGION_MAX }, () => new THREE.Vector3()) },
    uRMap: { value: null },
    uRProj: { value: new THREE.Matrix4() },
    uRLen: { value: new Array(REGION_MAX).fill(0) },
    uRP: { value: new Float32Array(REGION_MAX * REGION_SLOTS * 4) },
  };
  /**
   * Mostra a região (dados de regionUniforms) ou esconde com null. Os dados estão no
   * espaço dos pontos; toMesh leva para o espaço da malha (o arquivo gira a escultura).
   * depth = { texture, matrix }: profundidade vista da câmera da região (index.js).
   */
  material.userData.setRegion = (data, toMesh, depth) => {
    region.uROn.value = data && depth ? 1 : 0;
    if (!data || !depth) return;
    region.uRMap.value = depth.texture;
    region.uRProj.value.copy(depth.matrix);
    region.uRCount.value = data.count;
    data.planes.forEach((plane, r) => {
      region.uRC.value[r].fromArray(plane.center).applyMatrix4(toMesh);
      region.uRU.value[r].fromArray(plane.u).transformDirection(toMesh);
      region.uRV.value[r].fromArray(plane.v).transformDirection(toMesh);
      region.uRN.value[r].fromArray(plane.normal).transformDirection(toMesh);
      region.uRLen.value[r] = plane.polygon.length;
    });
    region.uRP.value.set(data.packed);
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBump = { value: 0.0028 };
    Object.assign(shader.uniforms, region);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClay;\nvarying vec3 vClayN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClay=position;vClayN=normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${noise(octaves)}${regionGlsl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bl=fb(vClay*7.);float gr=vn(vClay*150.);
        vec3 tint=mix(vec3(.78,.72,.68),vec3(1.12,1.05,.97),bl);
        tint*=.93+.14*gr;
        tint*=1.-.3*smoothstep(.86,.95,vn(vClay*480.+11.));
        tint=mix(tint,vec3(1.28,1.2,1.1),.55*smoothstep(.9,.97,vn(vClay*300.+4.)));
        diffuseColor.rgb*=tint;
        ${regionPaint}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.14*(fb(vClay*20.)-.5),.6,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=clayN(-vViewPosition,normal,clayH(vClay));`);
  };
  return material;
}
