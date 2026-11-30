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

export class Arrow {
  constructor() {
    this.group = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.06); shape.lineTo(0.1, 0); shape.lineTo(0, -0.06); shape.lineTo(0, -0.025);
    shape.lineTo(-0.08, -0.025); shape.lineTo(-0.08, 0.025); shape.lineTo(0, 0.025); shape.closePath();
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x8cff9a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }));
    this.arrow.renderOrder = 90;
    this.group.add(this.arrow);
    // étiquette
    this.canvas = document.createElement('canvas'); this.canvas.width = 512; this.canvas.height = 96;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.049), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }));
    this.label.renderOrder = 91;
    this.group.add(this.label);
    // anneau de visée autour de la cible
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64), new THREE.MeshBasicMaterial({ color: 0x8cff9a, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
    this.ring.renderOrder = 89;
    this.group.add(this.ring);
    this.lastText = '';
  }
  setText(t) {
    if (t === this.lastText) return;
    this.lastText = t;
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, 512, 96);
    let fs = 40;
    c.font = `600 ${fs}px system-ui, sans-serif`;
    while (c.measureText(t).width > 490 && fs > 18) { fs -= 2; c.font = `600 ${fs}px system-ui, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.8)'; c.strokeText(t, 256, 48);
    c.fillStyle = '#8cff9a'; c.fillText(t, 256, 48);
    this.tex.needsUpdate = true;
  }
  // eye : position ; qHead ; targetDir : direction monde (ou null) ; zoomedFovFactor
  update(eye, qHead, targetDir, name, ringAngle) {
    if (!targetDir) { this.group.visible = false; return; }
    this.group.visible = true;
    const inv = qHead.clone().invert();
    const t = targetDir.clone().applyQuaternion(inv); // repère tête : -z devant
    const off = Math.acos(THREE.MathUtils.clamp(-t.z, -1, 1));
    const D = 1.2;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(qHead);
    const deg = THREE.MathUtils.radToDeg(off);
    if (deg < 6) {
      this.arrow.visible = false;
      this.ring.visible = (ringAngle || 0) < 0.2;
      this.ring.position.copy(eye).addScaledVector(targetDir, D);
      this.ring.quaternion.copy(qHead);
      const s = Math.max(0.03, D * Math.tan(ringAngle || 0.01) * 1.3);
      this.ring.scale.setScalar(s);
      this.label.position.copy(this.ring.position).add(new THREE.Vector3(0, -s - 0.04, 0).applyQuaternion(qHead));
      this.label.quaternion.copy(qHead);
      this.setText(name);
      return;
    }
    this.ring.visible = false;
    this.arrow.visible = true;
    const ang = Math.atan2(t.y, t.x);
    const local = new THREE.Vector3(Math.cos(ang) * 0.09, Math.sin(ang) * 0.09, -D);
    this.arrow.position.copy(local.applyQuaternion(qHead)).add(eye);
    this.arrow.quaternion.copy(qHead).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang));
    const s = 0.45 + Math.min(1, deg / 90) * 0.2;
    this.arrow.scale.setScalar(s);
    this.label.position.copy(eye).add(new THREE.Vector3(0, -0.075, -D).applyQuaternion(qHead));
    this.label.quaternion.copy(qHead);
    this.setText(`${name} — ${Math.round(deg)}°`);
    void fwd;
  }
}
