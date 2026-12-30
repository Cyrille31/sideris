// Étiquettes texte à taille constante à l'écran, regroupées dans un atlas.
import * as THREE from 'three';
import { skyUniforms } from './common.js';

const ROW = 34, FONT = 23;

export class LabelSet {
  // items : [{ text, pos: Vector3, color: '#rrggbb', cat: int, mag: number, offset: [px,py], size: 1 }]
  constructor(items, { renderOrder = 8, dynamic = false } = {}) {
    this.items = items;
    const W = 2048;
    const ctx0 = document.createElement('canvas').getContext('2d');
    ctx0.font = `600 ${FONT}px system-ui, sans-serif`;
    let x = 0, y = 0;
    const rects = items.map((it) => {
      const w = Math.ceil(ctx0.measureText(it.text).width) + 8;
      if (x + w > W) { x = 0; y += ROW; }
      const r = [x, y, w, ROW]; x += w; return r;
    });
    const H = THREE.MathUtils.ceilPowerOfTwo(Math.max(64, y + ROW));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.font = `600 ${FONT}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    items.forEach((it, i) => {
      const [rx, ry] = rects[i];
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(it.text, rx + 4, ry + ROW / 2);
      ctx.fillStyle = it.color || '#ffffff';
      ctx.fillText(it.text, rx + 4, ry + ROW / 2);
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;

    const n = items.length;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(n * 3);
    // positions exactes (double précision) ; this.pos = position − origine (voir recenter)
    this.p64 = new Float64Array(n * 3);
    this.origin = new THREE.Vector3();
    const uvr = new Float32Array(n * 4), size = new Float32Array(n * 2), off = new Float32Array(n * 2);
    const cat = new Float32Array(n), mag = new Float32Array(n);
    this.visible = new Float32Array(n).fill(1);
    items.forEach((it, i) => {
      if (it.pos) { it.pos.toArray(this.pos, i * 3); it.pos.toArray(this.p64, i * 3); }
      const [rx, ry, rw, rh] = rects[i];
      uvr.set([rx / W, 1 - (ry + rh) / H, rw / W, rh / H], i * 4);
      const s = it.size || 1;
      size.set([rw * s * 0.62, rh * s * 0.62], i * 2);
      off.set(it.offset || [8, 0], i * 2);
      cat[i] = it.cat || 0; mag[i] = it.mag ?? -10;
    });
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(this.pos, 3));
    geo.setAttribute('aUv', new THREE.InstancedBufferAttribute(uvr, 4));
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 2));
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
    geo.setAttribute('aCat', new THREE.InstancedBufferAttribute(cat, 1));
    geo.setAttribute('aMag', new THREE.InstancedBufferAttribute(mag, 1));
    geo.setAttribute('aVis', new THREE.InstancedBufferAttribute(this.visible, 1));
    this.depth = new Float32Array(n); // relief : 1 / distance apparente
    geo.setAttribute('aDq', new THREE.InstancedBufferAttribute(this.depth, 1));
    this.behind = new Float32Array(n).fill(-1e6); // satellites : distance derrière leur planète, en rayons de celle-ci
    geo.setAttribute('aBeh', new THREE.InstancedBufferAttribute(this.behind, 1));
    geo.instanceCount = n;
    this.geometry = geo;
    this.uniforms = {
      map: { value: tex },
      uViewport: { value: new THREE.Vector2(1000, 1000) },
      uCatOn: { value: new Array(8).fill(1) },
      uCatMag: { value: new Array(8).fill(99) },
      uScale: { value: 1 },
      uRot: { value: 0 },
      uPl: { value: new THREE.Vector4() }, uPlQ: { value: 0 }, uPlN: { value: new THREE.Vector3() }, // planète qui cache les noms (position, demi-angle), son relief, axe de ses anneaux
      uSt: skyUniforms.uSt, uOcc: skyUniforms.uOcc, uOccD: skyUniforms.uOccD,
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute vec3 aPos; attribute vec4 aUv; attribute vec2 aSize; attribute vec2 aOff;
        attribute float aCat; attribute float aMag; attribute float aVis; attribute float aDq; uniform vec2 uSt;
        uniform vec4 uOcc; uniform float uOccD;
        uniform vec2 uViewport; uniform float uCatOn[8]; uniform float uCatMag[8]; uniform float uScale; uniform float uRot;
        attribute float aBeh; uniform vec4 uPl; uniform float uPlQ; uniform vec3 uPlN;
        varying vec2 vUv; varying float vA; varying vec2 vD; varying float vBeh; varying vec3 vPole;
        void main() {
          int c = int(aCat + 0.5);
          float on = 0.0; float mm = 0.0;
          for (int k = 0; k < 8; k++) { if (k == c) { on = uCatOn[k] * aVis; mm = uCatMag[k]; } }
          vec4 clip = projectionMatrix * modelViewMatrix * vec4(aPos, 1.0);
          vec3 wpo = (modelMatrix * vec4(aPos, 1.0)).xyz;
          float lo = length(wpo);
          bool occ = lo > uOccD * 0.95 && abs(lo - uOccD) > uOccD * 2e-5 && dot(wpo / lo, uOcc.xyz) > uOcc.w;
          if (occ || on < 0.01 || aMag > mm || aVis < 0.01 || clip.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 px = (position.xy * aSize + vec2(aOff.x, aOff.y)) * uScale;
          // image tournée d'un quart de tour (casque, écran en portrait) : le texte tourne avec elle
          if (uRot > 0.5) px = vec2(px.y, -px.x); else if (uRot < -0.5) px = vec2(-px.y, px.x);
          clip.xy += (px * 2.0 / uViewport + uSt * aDq) * clip.w;
          gl_Position = clip;
          vBeh = uPl.w > 0.0 ? aBeh : -1e6; vD = vec2(9.0); vPole = vec3(0.0);
          if (vBeh > -1e5) { // écart au centre de la planète, en rayons de celle-ci, dans l'image de cet œil
            vec4 q = projectionMatrix * modelViewMatrix * vec4(uPl.xyz, 1.0);
            vD = (clip.xy / clip.w - q.xy / q.w - uSt * uPlQ) * uViewport / (projectionMatrix[1][1] * uViewport.y * uPl.w);
            vPole = mat3(viewMatrix) * uPlN;
          }
          vA = on;
          vUv = aUv.xy + vec2(position.x, position.y + 0.5) * aUv.zw;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; varying vec2 vUv; varying float vA; varying vec2 vD; varying float vBeh; varying vec3 vPole;
        void main() { vec4 t = texture2D(map, vUv); if (t.a < 0.02) discard;
          if (vBeh > 0.0 && dot(vD, vD) < 1.0) discard; // derrière le globe
          if (vBeh > -1e5 && abs(vPole.z) > 0.01) { // derrière les anneaux (B et A)
            float z = -dot(vPole.xy, vD) / vPole.z, r = length(vec3(vD, z));
            if (-z < vBeh && r > 1.527 && r < 2.269 && !(r > 1.951 && r < 2.027)) t.a *= 0.15;
          } gl_FragColor = vec4(t.rgb, t.a * 0.92); }`,
      transparent: true, depthTest: false, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.dynamic = dynamic;
  }
  setPos(i, v) { this.setPosRaw(i, v); this.geometry.attributes.aPos.needsUpdate = true; }
  setPosRaw(i, v) {
    const k = i * 3, o = this.origin;
    this.p64[k] = v.x; this.p64[k + 1] = v.y; this.p64[k + 2] = v.z;
    this.pos[k] = v.x - o.x; this.pos[k + 1] = v.y - o.y; this.pos[k + 2] = v.z - o.z;
  }
  // Très forts zooms : la carte graphique calcule en simple précision, et une étiquette à ~1000 unités
  // « tremble » de quelques pixels (nom d'Europe au centre de l'image). On exprime alors les positions
  // par rapport à un point proche du centre de la vue (petits nombres), le décalage étant porté par
  // la position de l'objet (matrice calculée en double précision).
  recenter(viewDirWorld, on, fovRad = 0.01) {
    const m = this.mesh;
    let o;
    if (!on || !m.parent) o = new THREE.Vector3();
    else {
      const inv = new THREE.Matrix4().copy(m.parent.matrixWorld).invert();
      const dl = viewDirWorld.clone().transformDirection(inv);
      // origine : sur l'axe de la vue, à la distance de l'étiquette la plus proche de cet axe
      const p = this.p64;
      let R = 1000, best = -2;
      for (let k = 0; k < p.length; k += 3) {
        const r = Math.hypot(p[k], p[k + 1], p[k + 2]); if (!r) continue;
        const c = (p[k] * dl.x + p[k + 1] * dl.y + p[k + 2] * dl.z) / r;
        if (c > best) { best = c; R = r; }
      }
      o = viewDirWorld.clone().multiplyScalar(R).applyMatrix4(inv);
    }
    const R0 = Math.max(1, o.length(), this.origin.length());
    if (this.origin.distanceTo(o) < Math.min(0.002, fovRad * 0.1) * R0 && (on || this.origin.lengthSq() === 0)) return;
    this.origin.copy(o);
    const p = this.p64, q = this.pos;
    for (let k = 0; k < q.length; k += 3) { q[k] = p[k] - o.x; q[k + 1] = p[k + 1] - o.y; q[k + 2] = p[k + 2] - o.z; }
    this.geometry.attributes.aPos.needsUpdate = true;
    if (this._pl) { const u = this.uniforms.uPl.value, c = this._pl; u.x = c.x - o.x; u.y = c.y - o.y; u.z = c.z - o.z; }
    m.position.copy(o);
    m.updateMatrix(); m.matrixWorldNeedsUpdate = true;
  }
  setVisible(i, on) { this.visible[i] = typeof on === 'number' ? Math.max(0, Math.min(1, on)) : on ? 1 : 0; this.geometry.attributes.aVis.needsUpdate = true; }
  setBehind(i, v) { if (this.behind[i] !== v) { this.behind[i] = v; this.geometry.attributes.aBeh.needsUpdate = true; } }
  // p : position (repère des étiquettes), ang : demi-angle, pole : axe des anneaux (monde) ou null, q : relief
  setPlanet(p, ang, pole, q) {
    const U = this.uniforms; this._pl = p; U.uPl.value.w = p ? ang : 0; if (p) U.uPl.value.set(p.x - this.origin.x, p.y - this.origin.y, p.z - this.origin.z, ang);
    U.uPlQ.value = q; if (pole) U.uPlN.value.copy(pole); else U.uPlN.value.set(0, 0, 0);
  }
  setViewport(w, h) { this.uniforms.uViewport.value.set(w, h); }
}
