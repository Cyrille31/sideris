// Sol du planétarium (Terre) : plaine + silhouette d'horizon + points cardinaux.
import * as THREE from 'three';
import { LabelSet } from './labels.js';

// opacité du sol, partagée (sol, collines, relief réel) : 1 = opaque, 0 = transparent
export const uGroundA = { value: 1 };

export class EarthGround {
  constructor() {
    this.group = new THREE.Group();
    this.uLight = { value: 0.02 };
    this.uSkyCol = { value: new THREE.Color(0.02, 0.03, 0.05) };
    const disk = new THREE.Mesh(new THREE.CircleGeometry(3000, 96), new THREE.ShaderMaterial({
      uniforms: { uLight: this.uLight, uSkyCol: this.uSkyCol, uA: uGroundA }, transparent: true,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uLight; uniform vec3 uSkyCol; uniform float uA; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 p = vW.xz; float d = length(p);
          float t = n(p*0.8)*0.5 + n(p*3.1)*0.3 + n(p*0.07)*0.6;
          vec3 g = mix(vec3(0.13,0.2,0.07), vec3(0.24,0.28,0.12), t);
          vec3 col = g * uLight;
          col = mix(col, uSkyCol * 0.5, smoothstep(50.0, 2500.0, d));
          gl_FragColor = vec4(col, uA); }`,
    }));
    disk.rotation.x = -Math.PI / 2;
    disk.position.y = -1.65;
    this.group.add(disk);
    this.disk = disk;

    // silhouette : collines et arbres
    const seg = 720, R = 900;
    const pos = [], idx = [];
    const noise = (a) => {
      let s = 0;
      for (let k = 1; k <= 6; k++) s += Math.sin(a * k * 3 + k * 1.7) * Math.sin(a * k * 5.3 + k) / k;
      return s;
    };
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      let hgt = 6 + 10 * (0.5 + 0.5 * noise(a));
      const tree = Math.pow(Math.max(0, Math.sin(a * 97) * Math.sin(a * 41.3 + 1)), 3) * 14;
      hgt += tree;
      const x = Math.sin(a) * R, z = -Math.cos(a) * R;
      pos.push(x, -40, z, x, hgt, z);
      if (i < seg) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hg.setIndex(idx);
    this.uHill = { value: new THREE.Color(0.01, 0.012, 0.01) };
    const hills = new THREE.Mesh(hg, new THREE.ShaderMaterial({
      uniforms: { uCol: this.uHill, uA: uGroundA }, transparent: true,
      vertexShader: `void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform vec3 uCol; uniform float uA; void main(){ gl_FragColor = vec4(uCol,uA);} `,
      side: THREE.DoubleSide,
    }));
    this.group.add(hills);
    this.hills = hills;

    const card = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270], ['NO', 315]];
    this.labels = new LabelSet(card.map(([t, az]) => {
      const a = THREE.MathUtils.degToRad(az);
      return { text: t, color: t.length === 1 ? '#ff8080' : '#d08888', size: t.length === 1 ? 1.6 : 1.1, offset: [-8, 0], pos: new THREE.Vector3(Math.sin(a) * 300, 3, -Math.cos(a) * 300) };
    }), { renderOrder: 20 });
    this.group.add(this.labels.mesh);
  }

  // éclairage selon le Soleil et la Lune
  update(sunAlt, moonAlt, moonIllum, skyCol) {
    const day = THREE.MathUtils.smoothstep(sunAlt, -8, 10);
    const moonL = moonAlt > 0 ? 0.05 * moonIllum * Math.min(1, moonAlt / 20 + 0.2) : 0;
    this.uLight.value = 0.025 + moonL + day * 0.95;
    this.uSkyCol.value.copy(skyCol);
    this.uHill.value.setRGB(0.008 + day * 0.08, 0.01 + day * 0.1, 0.008 + day * 0.06).lerp(skyCol, 0.15);
  }
}
