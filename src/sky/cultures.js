// Ciels d'autres cultures (chinoise, nordique, navajo, pieds-noirs, égyptienne, inuit, aztèque, boorong) :
// tracés dorés, noms et, quand ils existent, dessins — données Stellarium (voir LICENSE).
import * as THREE from 'three';
import { SKY_R } from './stars.js';
import { solveAffine } from './constellations.js';
import { LabelSet } from './labels.js';

export class CultureSky {
  constructor(app) {
    this.app = app;
    this.cache = new Map();   // clé -> données
    this.group = new THREE.Group();
    this.group.renderOrder = 5;
    this.shown = [];          // clés affichées
    this.labels = null;
  }

  async load(key) {
    if (this.cache.has(key)) return this.cache.get(key);
    const d = await fetch(import.meta.env.BASE_URL + 'data/cultures/' + key + '.json').then((r) => r.json());
    for (const c of d.cons) c.culture = key;
    this.cache.set(key, d);
    return d;
  }

  // constellation par « culture:id »
  get(ref) {
    const [k, id] = ref.split(':');
    const d = this.cache.get(k);
    return d ? d.cons.find((c) => c.id === id) : null;
  }

  target(c) {
    const app = this.app;
    return { name: c.fr, kind: 'const', culture: c.culture, dir: () => { app.consFit(c); return app.sky.localToWorldDir(c._cen); }, fit: () => app.consFit(c), size: () => 0.15 };
  }

  // keep : constellations à nommer quand la culture en a beaucoup (Chine : plus de 300)
  async show(keys, keep = []) {
    const ds = await Promise.all(keys.map((k) => this.load(k)));
    this.hide();
    this.shown = keys.slice();
    const st = this.app.stars, P = [], items = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (const cu of ds) for (const c of cu.cons) {
      for (const l of c.lines) for (let k = 0; k < l.length - 1; k++) {
        const i = st.hipIndex.get(l[k]), j = st.hipIndex.get(l[k + 1]);
        if (i === undefined || j === undefined) continue;
        st.pos(i, a); st.pos(j, b); d.subVectors(b, a);
        const s = Math.min(0.15, (0.006 * SKY_R) / Math.max(d.length(), 1e-6));
        a.addScaledVector(d, s); b.addScaledVector(d, -s);
        P.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      const named = cu.cons.length <= 40 || keep.includes(`${c.culture}:${c.id}`);
      if (named && this.app.consFit(c)) (c._li = items.length), items.push({ text: c.fr, color: '#ffd27a', cat: 1, pos: c._cen.clone().multiplyScalar(SKY_R * 0.97), offset: [-40, 0], size: 1.1 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xe8b04a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 5;
    this.group.add(this.lines);
    if (items.length) {
      this.labels = new LabelSet(items, { renderOrder: 9 });
      this.labels.uniforms.uCatOn.value = [1, 1, 1, 1];
      this.group.add(this.labels.mesh);
    }
    // dessins
    const loader = new THREE.TextureLoader();
    for (const cu of ds) for (const c of cu.cons) if (c.img) {
      loader.loadAsync(import.meta.env.BASE_URL + 'data/cultures/' + c.img.file).then((tex) => {
        if (!this.shown.includes(c.culture)) { tex.dispose(); return; }
        const m = artMesh(st, c.img, tex);
        if (m) this.group.add(m);
      }).catch(() => {});
    }
    if (!this.group.parent) this.app.celestial.add(this.group);
    this.group.visible = true;
  }

  hide() {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.geometry && o.geometry.dispose();
      if (o.material) { o.material.map && o.material.map.dispose(); o.material.uniforms && o.material.uniforms.map && o.material.uniforms.map.value.dispose(); o.material.dispose(); }
    }
    this.labels = null; this.lines = null; this.shown = []; this.focused = null;
  }

  // l'étiquette de la constellation verrouillée est masquée (le cadenas l'affiche déjà)
  focus(c) {
    if (!this.labels) return;
    if (this.focused && this.focused._li !== undefined) this.labels.setVisible(this.focused._li, true);
    this.focused = c;
    if (c && c._li !== undefined) this.labels.setVisible(c._li, false);
  }

  // fondu avec le zoom, comme les constellations occidentales
  update(zc) {
    if (!this.shown.length) return;
    if (this.lines) this.lines.material.opacity = 0.8 * zc;
    if (this.labels) this.labels.uniforms.uCatOn.value[1] = zc;
    for (const o of this.group.children) if (o.userData.art) o.material.uniforms.uOpacity.value = 1.5 * zc;
  }
}

function artMesh(st, img, tex) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // ancre : [px, py, hip] (étoile) ou [px, py, null, x, y, z] (direction dans le ciel)
  const an = img.anchors.map(([px, py, hip, x, y, z]) => ({ px, py, d: hip ? (st.hipIndex.has(hip) ? st.dir(st.hipIndex.get(hip)).clone() : null) : new THREE.Vector3(x, y, z) })).filter((a) => a.d);
  if (an.length < 3) return null;
  const cen = new THREE.Vector3();
  an.forEach((x) => cen.add(x.d)); cen.normalize();
  const up0 = Math.abs(cen.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const e = new THREE.Vector3().crossVectors(up0, cen).normalize();
  const nn = new THREE.Vector3().crossVectors(cen, e).normalize();
  const proj = (v) => { const k = v.dot(cen); return [v.dot(e) / k, v.dot(nn) / k]; };
  const M = solveAffine(an.slice(0, 3).map((x) => ({ px: x.px, py: x.py, uv: proj(x.d) })));
  if (!M) return null;
  const N = 8, [w, h] = img.size, pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const px = (i / N) * w, py = (j / N) * h;
    const u = M[0] * px + M[1] * py + M[2], v = M[3] * px + M[4] * py + M[5];
    const d = new THREE.Vector3().copy(cen).addScaledVector(e, u).addScaledVector(nn, v).normalize().multiplyScalar(SKY_R * 0.98);
    pos.push(d.x, d.y, d.z); uv.push(i / N, 1 - j / N);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uOpacity: { value: 1.5 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float uOpacity; varying vec2 vUv; void main(){ vec3 c = texture2D(map, vUv).rgb; float l = pow(max(c.r, max(c.g, c.b)), 0.7); gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * l * uOpacity * 0.7, 1.0); }',
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  m.frustumCulled = false; m.renderOrder = 3; m.userData.art = true;
  return m;
}
