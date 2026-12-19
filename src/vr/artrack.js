// Suivi de la tête par la caméra du téléphone (WebXR « immersive-ar » / ARCore, Android).
// ARCore combine la caméra arrière et les capteurs pour donner la position réelle de la tête
// (au centimètre) et son orientation, sans dérive. Le flux vidéo de la caméra n'est pas affiché :
// on dessine par-dessus, en stéréo, l'image habituelle (fond opaque).
// Le calcul du suivi est fait par ARCore (optimisé pour le processeur du téléphone).
import * as THREE from 'three';

export class ARTracker {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.start0 = null;
    this.delta = new THREE.Vector3();
    this.speed = 0;
  }

  static async supported() {
    try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch (e) { return false; }
  }

  // à appeler pendant un geste de l'utilisateur (bouton « Lancer »)
  async start() {
    const app = this.app, r = app.renderer, gl = r.getContext();
    // couche HTML par-dessus l'image (dom-overlay) : seul le bouton ☰ y est placé, pour pouvoir sortir du casque
    let ov = document.getElementById('xrOverlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'xrOverlay'; document.body.appendChild(ov); }
    const btn = document.getElementById('exitBtn');
    this.btnHome = btn && btn.parentNode;
    if (btn) ov.appendChild(btn);
    let session;
    try { session = await navigator.xr.requestSession('immersive-ar', { optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: ov } }); }
    catch (e) { if (btn && this.btnHome) this.btnHome.appendChild(btn); throw e; }
    await gl.makeXRCompatible();
    const layer = new XRWebGLLayer(session, gl, { framebufferScaleFactor: 0.85, antialias: true, alpha: false });
    session.updateRenderState({ baseLayer: layer, depthNear: 0.01, depthFar: 6000 });
    let space;
    try { space = await session.requestReferenceSpace('local-floor'); this.floor = true; } catch (e) { space = await session.requestReferenceSpace('local'); this.floor = false; }
    this.session = session; this.space = space; this.layer = layer;
    this.target = new THREE.WebGLRenderTarget(layer.framebufferWidth, layer.framebufferHeight, { depthBuffer: true });
    r.setRenderTargetFramebuffer(this.target, layer.framebuffer);
    this.active = true;
    this.start0 = null;
    r.setAnimationLoop(null);
    const loop = (t, frame) => {
      if (!this.active) return;
      session.requestAnimationFrame(loop);
      const pose = frame.getViewerPose(space);
      if (pose) {
        const p = pose.transform.position, o = pose.transform.orientation;
        const np = new THREE.Vector3(p.x, p.y, p.z);
        if (!this.start0) { this.start0 = np.clone(); this.pos.copy(np); }
        this.delta.subVectors(np, this.pos);
        this.pos.copy(np);
        this.quat.set(o.x, o.y, o.z, o.w);
        this.tracking = !pose.emulatedPosition;
      }
      // le framebuffer de la couche XR peut changer d'une image à l'autre
      r.setRenderTargetFramebuffer(this.target, session.renderState.baseLayer.framebuffer);
      app.frame(this);
    };
    session.requestAnimationFrame(loop);
    session.addEventListener('end', () => {
      this.active = false;
      const b = document.getElementById('exitBtn');
      if (b && this.btnHome && b.parentNode !== this.btnHome) this.btnHome.appendChild(b);
      app.xr = null;
      app.head.externalQ = null;
      r.setRenderTarget(null);
      app.start();
    });
    app.xr = this;
    return true;
  }

  // hauteur relative à la position de départ (debout) : négative quand on s'accroupit
  get crouch() { return this.start0 ? Math.min(0.1, this.pos.y - this.start0.y) : 0; }

  stop() { if (this.session) this.session.end(); }
}
