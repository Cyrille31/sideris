// Points cardinaux, toujours visibles : à leur place sur l'horizon ; si l'horizon est plus bas que l'écran, ils
// restent alignés en bas, comme une boussole. Quand le champ est étroit, des azimuts chiffrés s'ajoutent.
import * as THREE from 'three';
import { LabelSet } from './labels.js';

const W16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const R = 300, ALT = 3 / 300, D = Math.PI / 180;

export class Cardinals {
  constructor() {
    this.items = [];
    for (let d = 0; d < 360; d += 5) if (d % 45) this.items.push({ az: d, rank: 2, text: `${W16[Math.round(d / 22.5) % 16]} ${d}°`, color: '#c89090', size: 0.95 });
    W16.forEach((t, i) => { if (!(i % 2)) this.items.push({ az: i * 22.5, rank: i % 4 ? 1 : 0, text: t, color: i % 4 ? '#d08888' : '#ff8080', size: i % 4 ? 1.1 : 1.6 }); });
    this.labels = new LabelSet(this.items.map((o) => ({ ...o, offset: [-6 * o.text.length, 0], pos: new THREE.Vector3() })), { renderOrder: 20 });
    const g = this.labels.geometry.attributes, S = g.aSize.array; // centrés sur leur azimut
    this.items.forEach((o, i) => { g.aOff.array[i * 2] = -S[i * 2] / 2; });
    this.p = new THREE.Vector3(); this.q = new THREE.Quaternion();
  }
  // fovRad : champ vertical ; asp : largeur / hauteur ; low : hauteur (−1…1) de la ligne du bas, ou null (casque)
  update(on, qView, fovRad, asp, low) {
    this.labels.mesh.visible = on; if (!on) return;
    const t = Math.tan(fovRad / 2), hx = 2 * Math.atan(t * asp) / D, q = this.q.copy(qView).invert(), p = this.p;
    const fwd = p.set(0, 0, -1).applyQuaternion(qView), pitch = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
    const at = (az, h) => { p.set(Math.sin(az) * Math.cos(h), Math.sin(h), -Math.cos(az) * Math.cos(h)); };
    const y = (az, h) => { at(az, h); p.applyQuaternion(q); return p.z < -1e-6 ? p.y / -p.z / t : null; };
    this.items.forEach((o, i) => {
      const az = o.az * D; let h = ALT, vis = o.rank < 2 || (hx < (o.az % 10 ? 17 : 34) && hx > 1.5 && low !== null);
      if (vis && low !== null && pitch > 0) {
        const y0 = y(az, h);
        if (y0 === null || y0 < low) { // horizon hors de l'écran : hauteur qui tombe sur la ligne du bas
          let a = ALT, b = Math.min(pitch, 1.35); const yb = y(az, b);
          if (yb === null || yb < low || pitch > 1.3) vis = false;
          else { for (let k = 0; k < 22; k++) { const m = (a + b) / 2, v = y(az, m); if (v === null || v < low) a = m; else b = m; } h = b; }
        }
      }
      if (vis !== !!this.labels.visible[i]) this.labels.setVisible(i, vis);
      if (vis) { at(az, h); this.labels.setPosRaw(i, p.multiplyScalar(R)); }
    });
    this.labels.geometry.attributes.aPos.needsUpdate = true;
  }
}
