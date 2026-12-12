// Pointeur (réticule) et flèche de direction vers la cible recherchée.
import * as THREE from 'three';

export class Cursor {
  constructor() {
    this.uniforms = { uProgress: { value: 0 }, uActive: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uProgress; uniform float uActive; varying vec2 vUv;
        void main(){ vec2 p = vUv*2.0-1.0; float r = length(p);
          float ring = smoothstep(0.62,0.66,r) * (1.0 - smoothstep(0.78,0.82,r));
          float dot0 = 1.0 - smoothstep(0.14,0.2,r);
          float ang = atan(p.x, p.y) / 6.2831853 + 0.5;
          float prog = step(ang, uProgress) * smoothstep(0.82,0.86,r) * (1.0 - smoothstep(0.98,1.0,r));
          vec3 c = mix(vec3(1.0), vec3(1.0,0.82,0.4), uActive);
          float a = max(max(ring*0.9, dot0), prog);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(c, vec3(1.0,0.75,0.2), prog), a); }`,
      transparent: true, depthTest: false, depthWrite: false,
    }));
    this.mesh.renderOrder = 100;
  }
  place(eye, q, dist, progress, active) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    this.mesh.position.copy(eye).addScaledVector(f, dist);
    this.mesh.quaternion.copy(q);
    const s = 0.028 * dist;
    this.mesh.scale.set(s, s, s);
    this.uniforms.uProgress.value = progress;
    this.uniforms.uActive.value = active ? 1 : 0;
  }
}

// Petite flèche collée au pointeur (même distance que lui) qui indique la direction de la cible.
// Toutes les tailles sont angulaires : la flèche garde la même taille apparente quelle que soit
// la distance du pointeur (de 0,5 m à l'infini).
function labelCanvas(w, h) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, tex };
}
// taille des éléments du HUD : 1 sur téléphone et en casque ; plus petite sur un grand écran (PC), où le HUD
// (dessiné à l'échelle de la fenêtre) donnerait des textes énormes
export const hudK = { v: 1 };
const T = (deg) => Math.tan(THREE.MathUtils.degToRad(deg)) * hudK.v;

export class Arrow {
  constructor() {
    this.group = new THREE.Group();
    const shape = new THREE.Shape();
    // flèche unitaire (longueur 1) : pointe à droite
    shape.moveTo(1, 0); shape.lineTo(0.35, 0.42); shape.lineTo(0.35, 0.16); shape.lineTo(-0.2, 0.16);
    shape.lineTo(-0.2, -0.16); shape.lineTo(0.35, -0.16); shape.lineTo(0.35, -0.42); shape.closePath();
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x8cff9a, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
    this.arrow.renderOrder = 90;
    this.group.add(this.arrow);
    const { canvas, tex } = labelCanvas(512, 64);
    this.canvas = canvas; this.tex = tex;
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.125), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    this.label.renderOrder = 91;
    this.group.add(this.label);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), new THREE.MeshBasicMaterial({ color: 0x8cff9a, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
    this.ring.renderOrder = 89;
    this.group.add(this.ring);
    this.lastText = '';
  }
  setText(t) {
    if (t === this.lastText) return;
    this.lastText = t;
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, 512, 64);
    let fs = 34;
    c.font = `600 ${fs}px system-ui, sans-serif`;
    while (c.measureText(t).width > 500 && fs > 16) { fs -= 2; c.font = `600 ${fs}px system-ui, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(t, 256, 32);
    c.fillStyle = '#8cff9a'; c.fillText(t, 256, 32);
    this.tex.needsUpdate = true;
  }
  // D : distance du pointeur ; targetDir : direction apparente de la cible (monde)
  update(eye, qHead, targetDir, name, ringAngle, D = 2) {
    if (!targetDir) { this.group.visible = false; return; }
    this.group.visible = true;
    const t = targetDir.clone().applyQuaternion(qHead.clone().invert()); // repère tête : -z devant
    const deg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-t.z, -1, 1)));
    const at = (x, y) => new THREE.Vector3(x * D, y * D, -D).applyQuaternion(qHead).add(eye);
    const lw = 24 * T(1) * D; // largeur de l'étiquette ≈ 24°
    this.label.scale.set(lw, lw, 1);
    this.label.quaternion.copy(qHead);
    if (deg < 4) {
      this.arrow.visible = false;
      this.ring.visible = (ringAngle || 0) < 0.2;
      this.ring.position.copy(eye).addScaledVector(targetDir, D);
      this.ring.quaternion.copy(qHead);
      const r = Math.max(T(0.8), Math.tan(ringAngle || 0.01) * 1.3) * D;
      this.ring.scale.setScalar(r);
      this.label.position.copy(this.ring.position).add(new THREE.Vector3(0, -r - lw * 0.08, 0).applyQuaternion(qHead));
      this.setText(name);
      return;
    }
    this.ring.visible = false;
    this.arrow.visible = true;
    const ang = Math.atan2(t.y, t.x);
    // à côté du pointeur (≈ 2,2° du centre), longueur ≈ 1,3°
    this.arrow.position.copy(at(Math.cos(ang) * T(2.2), Math.sin(ang) * T(2.2)));
    this.arrow.quaternion.copy(qHead).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang));
    this.arrow.scale.setScalar(T(1.3) * D);
    this.label.position.copy(at(0, -T(3.6)));
    this.setText(`${name} — ${Math.round(deg)}°`);
  }
}

// Repère d'identification : 4 petits segments en croix autour de l'objet visé + nom (et détails).
export class HoverMark {
  constructor() {
    this.group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    this.segs = [0, 1, 2, 3].map((k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.13), mat);
      m.renderOrder = 92; this.group.add(m); return m;
    });
    const { canvas, tex } = labelCanvas(768, 192);
    this.canvas = canvas; this.tex = tex;
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    this.label.renderOrder = 93;
    this.group.add(this.label);
    this.key = '';
  }
  setText(lines) {
    const key = lines.join('|');
    if (key === this.key) return;
    this.key = key;
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, 768, 192);
    c.textAlign = 'left'; c.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      let fs = i === 0 ? 62 : 40;
      c.font = `${i === 0 ? 700 : 500} ${fs}px system-ui, sans-serif`;
      while (c.measureText(ln).width > 750 && fs > 20) { fs -= 2; c.font = `${i === 0 ? 700 : 500} ${fs}px system-ui, sans-serif`; }
      const y = i === 0 ? 40 : 40 + 52 + (i - 1) * 48;
      c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(ln, 8, y);
      c.fillStyle = i === 0 ? '#ffd166' : '#ffeccc'; c.fillText(ln, 8, y);
    });
    this.tex.needsUpdate = true;
  }
  // dir : direction apparente de l'objet ; radius : rayon apparent (radians)
  update(eye, qHead, dir, lines, radius, D) {
    if (!dir) { this.group.visible = false; return; }
    this.group.visible = true;
    const center = eye.clone().addScaledVector(dir, D);
    const gap = Math.max(T(1.0), Math.tan(radius) * 1.15) * D, len = T(1.3) * D;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(qHead), up = new THREE.Vector3(0, 1, 0).applyQuaternion(qHead);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([x, y], k) => {
      const m = this.segs[k];
      m.position.copy(center).addScaledVector(right, x * (gap + len / 2)).addScaledVector(up, y * (gap + len / 2));
      m.quaternion.copy(qHead);
      if (y) m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
      m.scale.set(len, len * 1.0, 1);
    });
    this.setText(lines);
    const lw = 26 * T(1) * D;
    this.label.scale.set(lw, lw, 1);
    this.label.quaternion.copy(qHead);
    // objet grand à l'écran : le nom passe sous le repère au lieu de sortir de l'écran à droite
    if (gap > T(5) * D) this.label.position.copy(center).addScaledVector(right, lw * 0.15).addScaledVector(up, -(gap + len + lw * 0.12));
    else this.label.position.copy(center).addScaledVector(right, gap + len + lw / 2).addScaledVector(up, -lw * 0.06);
  }
}
