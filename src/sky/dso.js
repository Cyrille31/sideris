// Objets du ciel profond : rendu procédural (galaxies, nébuleuses, amas) + repères.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

export const GALAXY_TYPES = ['s', 'e', 'i', 'g', 's0', 'sd', 'gg'];
export const DSO_KIND = (t) => (GALAXY_TYPES.includes(t) ? 'galaxy' : (t === 'oc' || t === 'gc' || t === 'pos') ? 'cluster' : 'nebula');
const TYPE_ID = (t) => ({ s: 0, s0: 0, sd: 0, g: 0, gg: 0, e: 1, i: 2, oc: 3, gc: 4, pn: 5, snr: 6, rn: 7, pos: 9 }[t] ?? 8); // 9 = groupe d'étoiles (M40, M73…) : les étoiles suffisent, pas de dessin // 8 = émission/formation

export class DSO {
  async load(base) {
    this.list = await fetch(base + 'data/dso.json').then((r) => r.json());
    const n = this.list.length;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const c = new Float32Array(n * 3), e = new Float32Array(n * 3), nn = new Float32Array(n * 3);
    const sz = new Float32Array(n * 2), type = new Float32Array(n), seed = new Float32Array(n), mag = new Float32Array(n), kind = new Float32Array(n);
    this.list.forEach((o, i) => {
      const cen = radecToLocal(o.ra, o.dec);
      o.local = cen.clone();
      o.kind = DSO_KIND(o.type);
      const up0 = Math.abs(cen.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const ee = new THREE.Vector3().crossVectors(up0, cen).normalize();
      const n2 = new THREE.Vector3().crossVectors(cen, ee).normalize();
      // orientation pseudo-aléatoire stable
      const ang = (hash(o.id) * Math.PI);
      const e2 = ee.clone().multiplyScalar(Math.cos(ang)).addScaledVector(n2, Math.sin(ang));
      const n3 = new THREE.Vector3().crossVectors(cen, e2);
      c.set(cen.toArray(), i * 3); e.set(e2.toArray(), i * 3); nn.set(n3.toArray(), i * 3);
      // demi-taille en radians (dim en minutes d'arc)
      const a = Math.max(o.dim[0], 0.6) / 60 * Math.PI / 180 / 2, b = Math.max(o.dim[1], 0.6) / 60 * Math.PI / 180 / 2;
      o.angSize = Math.max(a, b) * 2; // radians
      sz[i * 2] = a; sz[i * 2 + 1] = b;
      type[i] = TYPE_ID(o.type); seed[i] = hash(o.id + 'x'); mag[i] = o.mag;
      kind[i] = o.kind === 'galaxy' ? 0 : o.kind === 'nebula' ? 1 : 2;
    });
    for (const [k, v, s] of [['aC', c, 3], ['aE', e, 3], ['aN', nn, 3], ['aSz', sz, 2], ['aType', type, 1], ['aSeed', seed, 1], ['aMag', mag, 1], ['aKind', kind, 1], ['aPhoto', this.photo = new Float32Array(n), 1]]) {
      geo.setAttribute(k, new THREE.InstancedBufferAttribute(v, s));
    }
    geo.instanceCount = n;
    this.geo = geo;
    this.uniforms = { ...skyUniforms, uKindOn: { value: [1, 1, 1] }, uMarker: { value: 0 }, uHi: { value: 0 }, uHiDir: { value: new THREE.Vector3(0, 0, 1) } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        ${SKY_GLSL}
        attribute vec3 aC; attribute vec3 aE; attribute vec3 aN; attribute vec2 aSz;
        attribute float aType; attribute float aSeed; attribute float aMag; attribute float aKind; attribute float aPhoto;
        uniform float uKindOn[3]; uniform float uHi; uniform vec3 uHiDir;
        varying vec2 vQ; varying float vType; varying float vSeed; varying float vBright; varying float vRatio; varying vec3 vW;
        void main(){
          int k = int(aKind + 0.5);
          float on = k == 0 ? uKindOn[0] : (k == 1 ? uKindOn[1] : uKindOn[2]);
          // objet verrouillé : toujours visible et très lumineux
          float hi = uHi > 0.5 && dot(normalize(aC), uHiDir) > 0.9999999 ? 1.0 : 0.0;
          on = max(on, hi);
          vec3 d0 = normalize((modelMatrix * vec4(aC, 0.0)).xyz);
          float B = skyB(d0);
          // luminosité de surface approximative
          float area = max(aSz.x * aSz.y * 4.0 * 4.25e10, 1.0); // arcsec²
          float sb = aMag + 2.5 * log(area) / log(10.0) + extinction(d0);
          float skyMag = 26.33 - 2.5 * log(max(B, 0.05)) / log(10.0) + 0.0; // nL -> mag/arcsec² approx
          float vis = clamp((skyMag - sb + 4.5) / 3.5, 0.0, 1.0);
          vis = max(vis, 0.28 * smoothstep(17.0, 19.5, skyMag)); // reste visible sauf en plein jour / ciel urbain
          vBright = (hi > 0.5 ? max(vis * 2.0, 1.2) : vis * on * uPhotoB) * (1.0 - aPhoto); // la vraie photo remplace le dessin
          if (aType > 8.5 && hi < 0.5) vBright = 0.0;
          // agrandissement minimal pour rester visible quand on dézoome
          float minAng = 0.006 / uZoom;
          float sx = max(aSz.x, minAng), sy = max(aSz.y, minAng * aSz.y / aSz.x);
          vRatio = aSz.y / aSz.x;
          // objet plus petit que sa taille d'affichage minimale : même lumière totale, étalée (pas une tache vive)
          if (hi < 0.5) vBright *= max(aSz.x * aSz.y / (sx * sy), 0.06);
          vec3 p = aC + aE * position.x * sx * 1.6 + aN * position.y * sy * 1.6;
          vQ = position.xy * 1.6; vType = aType; vSeed = aSeed;
          if (on < 0.5) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
          vW = (modelMatrix * vec4(p, 0.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(normalize(p) * ${(SKY_R * 0.985).toFixed(1)}, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uZoom; uniform float uZoomB;
        uniform vec4 uOcc; varying vec2 vQ; varying float vType; varying float vSeed; varying float vBright; varying float vRatio; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 91.7) * 43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
        void main(){
          if (dot(normalize(vW), uOcc.xyz) > uOcc.w) discard; // derrière le disque du Soleil
          vec2 q = vQ; float r = length(q);
          int t = int(vType + 0.5);
          vec3 col = vec3(0.0); float a = 0.0;
          if (t <= 2) { // galaxies
            float e = exp(-r * r * 2.2);
            float core = exp(-r * r * 30.0);
            float ang = atan(q.y, q.x / max(vRatio, 0.15));
            float arms = t == 0 ? 0.6 + 0.4 * sin(ang * 2.0 - log(r + 0.05) * 5.0) : 1.0;
            float dust = t == 0 ? mix(0.7, 1.0, fbm(q * 6.0)) : 1.0;
            a = (e * arms * dust * 0.8 + core * 1.5);
            col = mix(vec3(1.0, 0.88, 0.7), vec3(0.75, 0.85, 1.0), smoothstep(0.1, 0.9, r)) ;
          } else if (t == 3) { // amas ouvert : léger voile
            a = exp(-r * r * 2.0) * 0.18; col = vec3(0.8, 0.9, 1.0);
          } else if (t == 4) { // amas globulaire
            float g = exp(-r * r * 6.0);
            float spark = step(0.985 - 0.06 * g, h(floor(q * 60.0)));
            a = g * 0.9 + spark * g * 1.5; col = vec3(1.0, 0.95, 0.8);
          } else if (t == 5) { // planétaire : anneau
            float ring = exp(-pow((r - 0.45) * 7.0, 2.0)) + exp(-r * r * 20.0) * 0.3;
            a = ring; col = vec3(0.5, 1.0, 0.85);
          } else { // nébuleuses
            float f = fbm(q * 2.5 + vSeed * 10.0);
            float f2 = fbm(q * 5.0 - vSeed * 7.0);
            a = smoothstep(0.25, 0.75, f * exp(-r * r * 1.2) * 1.6) * (0.7 + 0.6 * f2);
            col = t == 7 ? vec3(0.55, 0.7, 1.0) : mix(vec3(1.0, 0.35, 0.45), vec3(0.6, 1.0, 0.9), f2 * 0.6 * (t == 6 ? 1.0 : 0.4));
          }
          a *= vBright * 1.7 * (1.0 - smoothstep(1.0, 1.6, r));
          a *= clamp(1.0 + 0.45 * log2(max(uZoom / 1.5, 1.0)), 1.0, uZoomB); // plus lumineux en zoomant (réglage)
          if (a < 0.003) discard;
          gl_FragColor = vec4(col * a, 1.0);
        }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    return this;
  }
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
