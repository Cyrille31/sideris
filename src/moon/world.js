// Monde lunaire : sol, cailloux, station, jeep, marche, traces et commandes VR.
import * as THREE from 'three';
import { heightAt, TerrainPatch, FLAT } from './terrain.js';
import { regolithMaterial, footprintMaterial, trackMaterial, lunarUniforms } from './materials.js';
import { Rocks } from './rocks.js';
import { buildStation } from './station.js';
import { buildMyRoom } from './myroom.js';
import { loadRoom, yawOfQuat } from '../vr/roomscan.js';
import { Rover } from './rover.js';
import { Pedometer, STRIDE } from './walker.js';
import { Panel } from '../vr/panel.js';
import { state } from '../state.js';
import { headYaw, headPitch } from '../vr/head.js';

const EYE = 1.65;
const MAX_PRINTS = 3000;

export class MoonWorld {
  constructor(app) {
    this.app = app;
    this.group = new THREE.Group();
    this.hud = new THREE.Group();
    // lumière : Soleil (dur), clair de Terre, renvoi du sol
    this.sun = new THREE.DirectionalLight(0xfff8ee, 2.6);
    this.sun.castShadow = true;
    // ombres nettes (pas d'atmosphère sur la Lune) : carte 4096 sur ±30 m, plage de profondeur serrée
    const ms = Math.min(4096, app.renderer.capabilities.maxTextureSize);
    this.sun.shadow.mapSize.set(ms, ms);
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 90; sc.far = 220;
    this.sun.shadow.bias = -0.0001; this.sun.shadow.normalBias = 0.02; // 2 cm : pas d'« acné » sur les surfaces courbes
    this.group.add(this.sun, this.sun.target);
    this.earthLight = new THREE.DirectionalLight(0xc9d3e2, 0.0);
    this.group.add(this.earthLight, this.earthLight.target);
    this.bounce = new THREE.HemisphereLight(0x000000, 0x8a857c, 0.06);
    this.group.add(this.bounce);

    // terrain
    const mat = regolithMaterial();
    this.nearHole = { uNearC: { value: new THREE.Vector2(1e9, 1e9) }, uNearHalf: { value: 94 } };
    this.near = new TerrainPatch(192, 192, mat);
    this.far = new TerrainPatch(4800, 160, regolithMaterial(this.nearHole));
    this.far.mesh.receiveShadow = false;
    this.group.add(this.near.mesh, this.far.mesh);
    this.rocks = new Rocks();
    this.group.add(this.rocks.group);
    const st = buildStation();
    this.station = st;
    this.group.add(st.group);
    this.loadMyRoom();
    // le cosmonaute : invisible pour la caméra, mais il projette son ombre
    this.astro = buildAstronautShadow();
    this.group.add(this.astro.group);
    this.rover = new Rover();
    // la jeep roule sur le terrain ET sur les pierres (bosses)
    this.rover.groundAt = (x, z) => heightAt(x, z) + this.rocks.bumpAt(x, z);
    // environnement pour les reflets des métaux : ciel noir, sol lunaire gris, Soleil éclatant
    {
      const env = new THREE.Scene();
      env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 c = mix(vec3(0.42, 0.40, 0.37), vec3(0.0), smoothstep(-0.05, 0.08, y)); gl_FragColor = vec4(c, 1.0); }',
      })));
      const pm = new THREE.PMREMGenerator(app.renderer);
      this.env = pm.fromScene(env, 0.02).texture;
      pm.dispose();
    }
    this.group.add(this.rover.group);

    // empreintes (instances) et traces de roues
    this.printMat = footprintMaterial();
    this.prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.32).rotateX(-Math.PI / 2), this.printMat, MAX_PRINTS);
    this.prints.count = 0; this.prints.receiveShadow = true; this.prints.frustumCulled = false;
    this.printIdx = 0;
    this.group.add(this.prints);
    this.trackMat = trackMaterial();
    this.ribbons = [this.newRibbon(), this.newRibbon()];
    this.lastTrack = null;

    // joueur
    this.player = new THREE.Vector3();
    this.inRover = false;
    this.stepQueue = 0;
    this.moveFrom = null;
    this.bob = 0;
    this.foot = 0;
    this.distSincePrint = 0;
    this.crouch = 0;
    this.pedometer = new Pedometer(() => { if (!this.inRover) this.footStep(); },
      () => (app.head.sensor && app.head.hasRel ? { q: app.head.rel, screenOrient: app.head.screenOrient } : null));

    // HUD : pavé de conduite, bouton descendre, bouton monter
    this.pad = new Panel(512, 384, 0.46);
    this.pad.mesh.renderOrder = 60;
    this.hud.add(this.pad.mesh);
    this.exitBtn = new Panel(400, 140, 0.3);
    this.exitBtn.setItems([{ id: 'exit', x: 10, y: 10, w: 380, h: 120, label: 'Descendre', size: 48, onClick: () => this.exitRover() }]);
    this.hud.add(this.exitBtn.mesh);
    this.boardBtn = new Panel(460, 140, 0.9);
    this.boardBtn.setItems([{ id: 'board', x: 10, y: 10, w: 440, h: 120, label: '🚙 Monter dans la jeep', size: 40, onClick: () => this.enterRover() }]);
    this.hud.add(this.boardBtn.mesh);
    this.padInput = null;
    this.drawPad(null);
    this.respawn();
  }

  newRibbon() {
    const MAX = 6000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 2), 2));
    const idx = new Uint32Array((MAX - 1) * 6);
    for (let i = 0; i < MAX - 1; i++) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, this.trackMat);
    m.frustumCulled = false; m.receiveShadow = true;
    this.group.add(m);
    return { mesh: m, n: 0, MAX, v: 0 };
  }

  avoid(x, z) {
    return Math.hypot(x - FLAT.x, z - FLAT.z) < 22 || false;
  }

  collide(x, z, rad) {
    if (Math.abs(x - 1) < 26 && Math.abs(z) < 14 && this.station.collide(x, z, rad)) return true;
    if (this.myRoom && this.myRoom.collide(x, z, rad)) return true;
    for (const c of this.rocks.colliders) if (c.s > 0.45 && Math.hypot(x - c.x, z - c.z) < c.r + rad * 0.6) return true;
    return false;
  }

  respawn() {
    this.roomMode = false;
    if (this.inRover) this.exitRover(true);
    this.player.set(this.station.spawn.x, 0, this.station.spawn.z);
    this.player.y = this.groundY(this.player.x, this.player.z);
    this.refreshGround(true);
  }

  // entrer directement dans la station (pièce de vie)
  enterStation() {
    this.roomMode = false;
    if (this.inRover) this.exitRover(true);
    this.player.set(this.station.inside.x, 0, this.station.inside.z);
    this.player.y = this.groundY(this.player.x, this.player.z);
    this.refreshGround(true);
  }

  // membre d'équipage le plus proche (à moins de maxDist mètres), ou null
  nearestCrew(maxDist = 4) {
    let best = null, bd = maxDist;
    for (const c of this.station.crew) { const d = Math.hypot(this.player.x - c.x, this.player.z - c.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // hauteur du sol sous les pieds : plancher de la station ou terrain
  groundY(x, z) {
    const f = this.station.floorAt(x, z); if (f !== null) return f;
    const g = this.myRoom && this.myRoom.floorAt(x, z); return g != null ? g : heightAt(x, z);
  }

  // ---------- « ma pièce » : module construit aux dimensions de la pièce réelle ----------
  loadMyRoom() {
    if (this.myRoom) { this.group.remove(this.myRoom.group); this.myRoom.dispose(); this.myRoom = null; }
    this.roomMode = false;
    this.roomData = loadRoom();
    if (!this.roomData) return false;
    // accolé à la façade nord du bâtiment principal (mur à z = −4, épaisseur 0,2 m)
    this.myRoom = buildMyRoom(this.roomData, this.station.floorAt(0, 0), 1, -4.3);
    this.group.add(this.myRoom.group);
    this.shadowDirty = true;
    return true;
  }
  // point (a, b) de la pièce relevée correspondant à un point du repère « point de départ »
  roomLocal(qx, qz) {
    const R = this.roomData, c = Math.cos(R.phi), s = Math.sin(R.phi);
    return [(qx - R.cx) * c - (qz - R.cz) * s, (qx - R.cx) * s + (qz - R.cz) * c];
  }
  // entrer dans ma pièce : on doit se tenir au point de départ du relevé, dans la même direction
  // (avec le suivi par la caméra, c'est ce qui cale la pièce virtuelle sur la pièce réelle)
  enterMyRoom() {
    if (!this.myRoom) return 'none';
    if (this.inRover) this.exitRover(true);
    const xr = this.app.xr && this.app.xr.active && this.app.xr.tracking ? this.app.xr : null;
    if (xr) { this.roomAnchor = { x: xr.pos.x, z: xr.pos.z, yaw: yawOfQuat(xr.quat) }; this.roomMode = true; } else this.roomMode = false;
    let [a, b] = this.roomLocal(0, 0);
    let p = this.myRoom.toWorld(a, b);
    // sans le suivi par la caméra, on évite d'apparaître coincé contre un meuble
    if (!xr && this.collide(p.x, p.z, 0.35)) {
      search: for (let r = 0.1; r < 3; r += 0.1) for (let k = 0; k < 16; k++) {
        const x = p.x + r * Math.cos(k * Math.PI / 8), z = p.z + r * Math.sin(k * Math.PI / 8);
        if (this.myRoom.isInside(x, z) && !this.collide(x, z, 0.35)) { p = { x, z }; break search; }
      }
    }
    this.player.set(p.x, 0, p.z); this.player.y = this.groundY(p.x, p.z);
    this.refreshGround(true);
    return xr ? 'ar' : 'free';
  }
  exitMyRoom() { this.roomMode = false; this.enterStation(); }

  walkToRover() {
    const f = this.rover.forward();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    this.player.set(this.rover.pos.x - r.x * 2.2, 0, this.rover.pos.z - r.z * 2.2);
    this.player.y = heightAt(this.player.x, this.player.z);
    this.refreshGround(true);
  }

  wheelWalk(d) { this.walkQ = THREE.MathUtils.clamp((this.walkQ || 0) + d * 0.008, -6, 6); }
  // conduite hors du casque : la position de la souris ou du doigt sur l'écran (haut : avancer, côtés : tourner)
  screenDrive() {
    const a = this.app, n = a.pointerNdc, mouse = a.pointerType === 'mouse';
    if (!n || (mouse ? a.pointerBtn : !a.head.touching)) return null; // bouton enfoncé : on regarde autour
    // souris : la conduite commence quand elle est passée près du centre (sinon la jeep partirait toute seule)
    if (mouse && !this.driveOn) { if (Math.hypot(n.x, n.y) > 0.25) return null; this.driveOn = true; }
    return { x: THREE.MathUtils.clamp(n.x * 1.15, -1, 1), y: THREE.MathUtils.clamp(-n.y * 1.25, -1, 1) };
  }
  // la vue tourne avec la jeep (sans casque, le siège tourne avec elle)
  turnView(da) { const hd = this.app.head; if (hd.sensor && hd.hasRel && hd.useSensors) hd.yawOffset += da; else hd.mouse.yaw += da; }

  enterRover() { this.driveOn = false;
    if (!state.stereo) {
      const m = this.app.head.mouse; if (this.app.manual2d) { m.yaw = this.rover.heading; m.pitch = -0.08; }
      this.app.showToast(matchMedia('(pointer: fine)').matches ? 'Conduite : amenez la souris au centre, puis vers le haut pour avancer, vers le bas pour reculer, sur les côtés pour tourner. Bouton enfoncé : regarder autour.'
        : 'Conduite : posez le doigt au-dessus du centre pour avancer, au-dessous pour reculer, sur les côtés pour tourner. Levez-le pour vous arrêter.', 7000);
    }
    this.roomMode = false; this.inRover = true; this.rover.speed = 0; this.app.menu && this.app.menu.build(); }
  exitRover(silent) {
    this.inRover = false;
    const f = this.rover.forward();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    this.player.set(this.rover.pos.x - r.x * 1.6, 0, this.rover.pos.z - r.z * 1.6);
    this.player.y = heightAt(this.player.x, this.player.z);
    if (!silent) this.app.menu && this.app.menu.build();
  }
  roverYaw() { return this.rover.heading; }

  refreshGround(force) {
    const p = this.player;
    if (force) { this.near.center.set(1e9, 1e9); this.far.center.set(1e9, 1e9); this.near.job = this.far.job = null; this.rocks.sets.forEach((r) => { r.job = null; r.center.set(1e9, 1e9); }); }
    if (Math.hypot(p.x - this.near.center.x, p.z - this.near.center.y) > 40) this.near.request(p.x, p.z);
    if (Math.hypot(p.x - this.far.center.x, p.z - this.far.center.y) > 600) this.far.request(p.x, p.z);
    this.rocks.update(p.x, p.z, (x, z) => this.avoid(x, z));
    if (force) { this.near.finish(); this.far.finish(); this.rocks.finish(); }
    else {
      // travail réparti : ~5 ms par image au maximum
      if (this.near.busy) this.near.work(3); else this.far.work(2);
      this.rocks.work(2);
    }
    this.nearHole.uNearC.value.copy(this.near.center);
  }


  footStep() {
    this.foot = 1 - this.foot;
    const yaw = this.lastYaw || 0;
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    // le pied se pose un peu devant
    this.addPrint(this.player.clone().addScaledVector(f, 0.25), yaw, this.foot ? 1 : -1);
  }

  addPrint(pos, yaw, side) {
    if (this.station.floorAt(pos.x, pos.z) !== null || (this.myRoom && this.myRoom.floorAt(pos.x, pos.z) !== null)) return; // pas d'empreintes dans la station
    const r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const x = pos.x + r.x * side * 0.12, z = pos.z + r.z * side * 0.12;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + 0.012, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + (Math.random() - 0.5) * 0.15, 0)), new THREE.Vector3(1, 1, 1));
    this.prints.setMatrixAt(this.printIdx, m);
    this.printIdx = (this.printIdx + 1) % MAX_PRINTS;
    this.prints.count = Math.min(MAX_PRINTS, Math.max(this.prints.count, this.printIdx === 0 ? MAX_PRINTS : this.printIdx));
    this.prints.instanceMatrix.needsUpdate = true;
  }

  addTrackPoint() {
    const c = this.rover.contacts();
    const f = this.rover.forward();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    c.forEach((p, k) => {
      const rb = this.ribbons[k];
      if (rb.n >= rb.MAX) { this.ribbons[k] = this.newRibbon(); return; }
      const pos = rb.mesh.geometry.attributes.position, nor = rb.mesh.geometry.attributes.normal, uv = rb.mesh.geometry.attributes.uv;
      for (const s of [-1, 1]) {
        const x = p.x + r.x * s * 0.125, z = p.z + r.z * s * 0.125;
        const i = rb.n * 2 + (s > 0 ? 1 : 0);
        pos.setXYZ(i, x, heightAt(x, z) + 0.015, z);
        nor.setXYZ(i, 0, 1, 0);
        uv.setXY(i, s > 0 ? 1 : 0, rb.v);
      }
      rb.v += 0.3 / 0.25;
      rb.n++;
      rb.mesh.geometry.setDrawRange(0, Math.max(0, (rb.n - 1) * 6));
      pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
    });
  }

  update(dt, qHead) {
    const sky = this.app.sky;
    // lumière solaire
    const sunDir = sky.sunWorld;
    lunarUniforms.uSunW.value.copy(sunDir);
    const sunUp = THREE.MathUtils.smoothstep(sunDir.y, -0.01, 0.02);
    this.sun.intensity = 2.8 * sunUp;
    // Ombres : la carte d'ombres n'est recalculée que si quelque chose a vraiment changé
    // (Soleil déplacé de plus de 0,05°, joueur à plus de 1 m du centre, jeep en mouvement,
    // nouveaux cailloux). Sinon elle reste identique d'une image à l'autre : aucun scintillement.
    {
      if (!this.shadowSun || this.shadowSun.angleTo(sunDir) > 0.0025) { this.shadowSun = sunDir.clone(); this.shadowDirty = true; }
      if (!this.shadowCenter || Math.hypot(this.player.x - this.shadowCenter.x, this.player.z - this.shadowCenter.z) > 1) {
        this.shadowCenter = this.player.clone(); this.shadowDirty = true;
      }
      // centre calé sur la grille des texels de la carte d'ombres : quand il se déplace, les bords des ombres
      // ne « grouillent » pas (sinon les ombres de la station et des panneaux semblent clignoter)
      const sd = this.shadowSun, c = this.shadowCenter.clone();
      {
        const tex = 60 / this.sun.shadow.mapSize.x;
        const u = new THREE.Vector3(0, 1, 0).cross(sd).normalize(), v = sd.clone().cross(u);
        const a = c.dot(u), b = c.dot(v);
        c.addScaledVector(u, Math.round(a / tex) * tex - a).addScaledVector(v, Math.round(b / tex) * tex - b);
      }
      this.sun.target.position.copy(c);
      this.sun.position.copy(c).addScaledVector(sd, 150);
      if (this.near.changed) { this.near.changed = false; this.forceShadow = true; }
      if (this.rover.speed !== 0 || this.inRover || this.rocks.changed || this.forceShadow) { this.shadowDirty = true; this.rocks.changed = false; this.forceShadow = false; }
    }
    this.app.worldScene.environment = this.env;
    const earth = sky.bodies.Earth;
    if (earth) {
      const ew = sky.localToWorldDir(earth.local);
      this.rover.earthDir = ew;
      const earthIllum = (1 + Math.cos(earth.phaseAngle * Math.PI / 180)) / 2;
      this.earthLight.intensity = ew.y > 0 ? 0.09 * earthIllum : 0;
      this.earthLight.position.copy(this.player).addScaledVector(ew, 100);
      this.earthLight.target.position.copy(this.player);
    }
    this.bounce.intensity = 0.015 + 0.06 * sunUp * Math.max(0.2, sunDir.y); // les ombres lunaires sont très sombres
    // panneaux solaires orientés vers le Soleil (suivent la même direction que les ombres)
    if (this.shadowDirty) for (const a of this.station.arrays) a.lookAt(a.position.clone().add(this.shadowSun)), a.rotateX(Math.PI / 2);

    const yaw = headYaw(qHead);
    this.lastYaw = yaw;
    if (this.inRover) {
      const pin = this.padInput;
      const thr = pin ? -dead(pin.y) : 0, st = pin ? dead(pin.x) : 0;
      const k = this.app.head.keys;
      let kt = 0, ks = 0;
      if (k.has('z') || k.has('w') || k.has('arrowup')) kt += 1; if (k.has('s') || k.has('arrowdown')) kt -= 1;
      if (k.has('q') || k.has('a') || k.has('arrowleft')) ks -= 1; if (k.has('d') || k.has('arrowright')) ks += 1;
      const gp = this.app.gamepad;
      const h0 = this.rover.heading;
      this.rover.update(dt, THREE.MathUtils.clamp(thr + kt - gp.y, -1, 1), THREE.MathUtils.clamp(st + ks + gp.x, -1, 1), (x, z, r) => this.collide(x, z, r));
      if (!state.stereo) this.turnView(Math.atan2(Math.sin(this.rover.heading - h0), Math.cos(this.rover.heading - h0)));
      const last = this.lastTrack;
      if (!last || last.distanceTo(this.rover.pos) > 0.3) { this.addTrackPoint(); this.lastTrack = this.rover.pos.clone(); }
      this.player.copy(this.rover.pos);
      this.rover.seatEye(this.app.eye);
      // assis dans la jeep
      const seat = new THREE.Vector3(-0.33, 0.62, 0.12).applyMatrix4(this.rover.group.matrixWorld);
      if (this.astro.place(seat, this.rover.heading, 0.62, 0, true)) this.shadowDirty = true;
      this.app.crouchZoom = 1;
    } else {
      // marche : pas détectés (téléphone) ou clavier
      const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const rt = new THREE.Vector3(-f.z, 0, f.x);
      let move = new THREE.Vector3();
      const k = this.app.head.keys;
      if (k.has('z') || k.has('w') || k.has('arrowup')) move.add(f);
      if (k.has('s') || k.has('arrowdown')) move.sub(f);
      if (!state.stereo) this.turnView(((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * 1.2 * dt);
      if (k.has('q') || k.has('a')) move.sub(rt);
      if (k.has('d')) move.add(rt);
      const gp = this.app.gamepad;
      if (gp.x || gp.y) move.addScaledVector(f, -gp.y).addScaledVector(rt, gp.x);
      // clavier / manette : vitesse d'un marcheur
      if (move.lengthSq() > 0) move.normalize().multiplyScalar((k.has('shift') ? 4 : 1.6) * dt);
      // molette de la souris : distance à parcourir, parcourue en douceur
      if (this.walkQ) { const s = Math.sign(this.walkQ) * Math.min(Math.abs(this.walkQ), Math.min(4, 1 + Math.abs(this.walkQ) * 1.5) * dt); this.walkQ -= s; if (Math.abs(this.walkQ) < 1e-3) this.walkQ = 0; move.addScaledVector(f, s); }
      // pas détectés : distance exactement égale aux pas réalisés, dans la direction du regard
      // suivi par la caméra (ARCore) : on reproduit le déplacement réel dans la pièce
      const xr = this.app.xr && this.app.xr.active && this.app.xr.tracking ? this.app.xr : null;
      if (xr) {
        const hd = this.app.head;
        const rot = hd.camYaw ?? ((hd.yawOffset || 0) - (hd.northOffset || 0));
        const dd = xr.delta.clone().setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
        // un saut énorme, ou une caméra qui a « décroché » (plafond uni, zénith) : déplacement ignoré
        if (hd.camBad) dd.set(0, 0, 0);
        if (dd.length() < 0.5) move.add(dd);
        xr.speed += ((dd.length() / Math.max(dt, 1e-3)) - xr.speed) * Math.min(1, dt * 4);
      }
      let d = this.pedometer.advance(dt);
      if (xr && xr.speed > 0.15) d = 0; // on marche réellement : pas de double comptage avec les pas sur place
      // ma pièce, avec le suivi par la caméra : la position réelle dans la pièce donne directement la
      // position dans le module (pas de collisions : ce sont les vrais murs et les vrais meubles)
      if (this.roomMode && this.myRoom) {
        d = 0; move.set(0, 0, 0);
        if (xr) {
          const an = this.roomAnchor, R = this.roomData;
          const dx = xr.pos.x - an.x, dz = xr.pos.z - an.z, ay = -an.yaw;
          const qx = dx * Math.cos(ay) + dz * Math.sin(ay), qz = -dx * Math.sin(ay) + dz * Math.cos(ay);
          const [a, b] = this.roomLocal(qx, qz);
          const p = this.myRoom.toWorld(a, b);
          if (Math.hypot(p.x - this.player.x, p.z - this.player.z) > 0.004) this.bob += (Math.hypot(p.x - this.player.x, p.z - this.player.z) / STRIDE) * Math.PI;
          this.player.x = p.x; this.player.z = p.z;
          // repère de la caméra tourné pour que les murs réels tombent sur les murs du module
          const hd = this.app.head;
          const cur = hd.camYaw ?? ((hd.yawOffset || 0) - (hd.northOffset || 0));
          if (Number.isFinite(cur)) {
            const err = Math.atan2(Math.sin(-(R.phi + an.yaw) - cur), Math.cos(-(R.phi + an.yaw) - cur));
            hd.yawOffset = (hd.yawOffset || 0) + err;
            if (hd.camYaw != null) hd.camYaw += err;
          }
        }
      }
      if (d > 0) {
        // direction lissée (les petits mouvements de tête ne font pas zigzaguer)
        // au départ d'une marche, on part droit devant (et non dans la direction de la marche précédente)
        const nowT = performance.now();
        if (!this.walkDir || nowT - (this.lastWalkT || 0) > 600) this.walkDir = f.clone();
        else this.walkDir.lerp(f, Math.min(1, dt * 4)).normalize();
        this.lastWalkT = nowT;
        move.addScaledVector(this.walkDir, d);
      }
      if (move.lengthSq() > 0) {
        const nx = this.player.x + move.x, nz = this.player.z + move.z;
        if (!this.collide(nx, nz, 0.35)) { this.player.x = nx; this.player.z = nz; }
        const len = move.length();
        this.bob += (len / STRIDE) * Math.PI;
        if (d === 0) {
          // empreintes pour le clavier ; avec les capteurs elles sont posées à chaque pas détecté
          this.distSincePrint += len;
          if (this.distSincePrint > STRIDE) { this.distSincePrint = 0; this.footStep(); }
        }
      }
      this.player.y = this.groundY(this.player.x, this.player.z);
      const hop = Math.abs(Math.sin(this.bob)) * 0.05;
      // accroupissement : hauteur des yeux mesurée par les capteurs (touche C au clavier)
      const kc = this.app.head.keys.has('c');
      const target = kc ? -0.85 : this.app.xr && this.app.xr.active && this.app.xr.tracking ? this.app.xr.crouch : state.crouchOn ? this.pedometer.height : 0;
      this.crouch += (target - this.crouch) * Math.min(1, dt * 5);
      const eyeH = Math.max(0.35, EYE + this.crouch);
      this.app.eye.set(this.player.x, this.player.y + eyeH + hop, this.player.z);
      if (this.astro.place(new THREE.Vector3(this.player.x, this.player.y + hop, this.player.z), yaw, eyeH / EYE, this.bob, false)) this.shadowDirty = true;
      // en se penchant vers le sol, on « regarde de plus près » : zoom progressif
      const c = THREE.MathUtils.clamp(-this.crouch / 0.9, 0, 1);
      const down = THREE.MathUtils.smoothstep(-headPitch(qHead), 0.35, 0.8);
      this.app.crouchZoom = 1 + 1.6 * c * down;
    }
    // station : portes automatiques et équipage
    this.stClock = (this.stClock || 0) + dt;
    if (this.station.update(dt, this.stClock, this.player, this.app.eye.y, (m) => this.app.showToast(m, 7000))) this.shadowDirty = true;
    this.refreshGround(false);
  }

  // distance de ce qui est sous le regard (sol, station, jeep, gros rochers), ou Infinity
  // le ciel est-il caché dans cette direction ? (les vitres ne cachent rien)
  hidesSky(eye, dir) { return this.pickDistance(eye, dir, true) < Infinity; }
  pickDistance(eye, dir, sky = false) {
    let best = Infinity;
    // sol : marche le long du rayon puis affinage par dichotomie
    let t0 = 0, t = 0.3;
    while (t < (sky ? 5000 : 400)) {
      const x = eye.x + dir.x * t, y = eye.y + dir.y * t, z = eye.z + dir.z * t;
      if (heightAt(x, z) > y) {
        for (let k = 0; k < 10; k++) { const m = (t0 + t) / 2; if (heightAt(eye.x + dir.x * m, eye.z + dir.z * m) > eye.y + dir.y * m) t = m; else t0 = m; }
        best = t; break;
      }
      t0 = t; t = t * 1.06 + 0.05;
    }
    // objets : station et jeep (et rochers proches)
    this._rc = this._rc || new THREE.Raycaster();
    this._rc.set(eye, dir); this._rc.far = Math.min(best, 200);
    if (sky && best < Infinity) return best;
    let hits = this._rc.intersectObjects([this.station.group, this.rover.group], true);
    if (sky) hits = hits.filter((h) => h.object.visible && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.6));
    if (hits.length) best = Math.min(best, hits[0].distance);
    // rochers : approximés par des sphères (beaucoup plus rapide que les triangles)
    for (const set of this.rocks.sets.slice(1)) for (const c of set.list || []) {
      const cy = (c.base + c.top) / 2, r = Math.max(c.r, (c.top - c.base) / 2);
      const ox = c.x - eye.x, oy = cy - eye.y, oz = c.z - eye.z;
      const b = ox * dir.x + oy * dir.y + oz * dir.z;
      if (b <= 0 || b > best) continue;
      const d2 = ox * ox + oy * oy + oz * oz - b * b;
      if (d2 < r * r) best = Math.min(best, b - Math.sqrt(r * r - d2));
    }
    return best;
  }

  // --- HUD ---
  hudTargets() {
    const t = [];
    if (this.inRover) {
      t.push(this.pad.mesh, this.exitBtn.mesh);
    } else if (this.boardBtn.mesh.visible) t.push(this.boardBtn.mesh);
    return t;
  }

  hudInteract(dt, hit, tap) {
    const eye = this.app.eye, flat = !state.stereo;
    if (flat) hit = null; // hors du casque : on touche les boutons, le regard ne les actionne pas
    this.pad.mesh.visible = this.inRover && !flat;
    this.exitBtn.mesh.visible = this.inRover;
    let res = null;
    if (this.inRover) {
      // pavé placé devant le siège, sous l'horizon, solidaire de la jeep
      const h = this.rover.heading;
      const place = (mesh, fwd, down, side, tilt) => {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, h, 0, 'YXZ'));
        mesh.position.copy(eye).add(new THREE.Vector3(side, -down, -fwd).applyAxisAngle(new THREE.Vector3(0, 1, 0), h));
        mesh.quaternion.copy(q);
      };
      // pavé juste sous la ligne d'horizon (≈ -20°) : on voit la route au-dessus en le regardant
      place(this.pad.mesh, 0.75, 0.27, 0, 0.35);
      if (flat) {
        // bouton « Descendre » en bas à gauche de l'écran, au-dessus de la barre
        const T = Math.tan(this.app.baseFov() * Math.PI / 360), asp = window.innerWidth / Math.max(1, window.innerHeight), s = Math.min(1, T * asp * 1.2, T * 1.2), q = this.app.head.quaternion;
        this.exitBtn.mesh.scale.setScalar(s);
        this.exitBtn.mesh.position.copy(eye).add(new THREE.Vector3(-0.8 * T * asp + 0.17 * s, -0.8 * T * 0.62, -0.8).applyQuaternion(q)); this.exitBtn.mesh.quaternion.copy(q);
      } else { this.exitBtn.mesh.scale.setScalar(1); place(this.exitBtn.mesh, 0.7, 0.32, -0.55, 0.4); }
      const onPad = hit && hit.object === this.pad.mesh;
      this.padInput = flat ? this.screenDrive() : onPad ? { x: hit.uv.x * 2 - 1, y: (1 - hit.uv.y) * 2 - 1 } : null;
      this.drawPad(this.padInput);
      const it = this.exitBtn.update(dt, hit && hit.object === this.exitBtn.mesh ? hit.uv : null, tap && hit && hit.object === this.exitBtn.mesh);
      if (it) res = { progress: this.exitBtn.progress, active: true };
      else if (onPad) res = { progress: 0, active: true };
      this.boardBtn.mesh.visible = false;
    } else {
      // bouton « Monter » au-dessus de la jeep quand on est proche et qu'on la regarde
      const d = this.player.distanceTo(this.rover.pos);
      const toRover = this.rover.pos.clone().add(new THREE.Vector3(0, 1, 0)).sub(eye).normalize();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.app.head.quaternion);
      const looking = fwd.angleTo(toRover) < 0.45;
      const show = d < 9 && (looking || (hit && hit.object === this.boardBtn.mesh));
      this.boardBtn.mesh.visible = show;
      if (show) {
        this.boardBtn.mesh.position.copy(this.rover.pos).add(new THREE.Vector3(0, 2.3, 0));
        this.boardBtn.mesh.lookAt(eye);
        const on = hit && hit.object === this.boardBtn.mesh;
        const it = this.boardBtn.update(dt, on ? hit.uv : null, tap && on);
        if (it) res = { progress: this.boardBtn.progress, active: true };
      }
      this.padInput = null;
    }
    void headPitch; void state;
    return res;
  }

  drawPad(p) {
    const key = p ? `${p.x.toFixed(2)},${p.y.toFixed(2)}` : 'none';
    if (key === this.padKey) return;
    this.padKey = key;
    const c = this.pad.ctx, W = 512, H = 384;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(10,18,36,0.38)'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 26); c.fill();
    c.strokeStyle = p ? '#ffd166' : 'rgba(120,170,255,0.7)'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = 'rgba(120,170,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(W / 2, 20); c.lineTo(W / 2, H - 20); c.moveTo(20, H / 2); c.lineTo(W - 20, H / 2); c.stroke();
    c.beginPath(); c.arc(W / 2, H / 2, 0.12 * W / 2, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#cfe0ff'; c.font = '600 30px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('▲ Avancer', W / 2, 40); c.fillText('▼ Reculer', W / 2, H - 40);
    c.fillText('◀', 40, H / 2); c.fillText('▶', W - 40, H / 2);
    if (p) {
      c.fillStyle = '#ffd166';
      c.beginPath(); c.arc((p.x + 1) / 2 * W, (p.y + 1) / 2 * H, 16, 0, Math.PI * 2); c.fill();
    }
    this.pad.texture.needsUpdate = true;
  }
}

function dead(v) { const a = Math.abs(v); return a < 0.12 ? 0 : Math.sign(v) * Math.min(1, (a - 0.12) / 0.75); }

// Silhouette du cosmonaute (combinaison A7L : casque, sac de survie PLSS, bras, jambes, bottes)
// qui ne sert qu'à projeter son ombre sur le sol.
function buildAstronautShadow() {
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const group = new THREE.Group();
  const body = new THREE.Group(); group.add(body);
  const add = (geo, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const legs = [-0.12, 0.12].map((x) => {
    const hip = new THREE.Group(); hip.position.set(x, 0.88, 0); body.add(hip);
    add(new THREE.CylinderGeometry(0.1, 0.09, 0.82, 10), 0, -0.42, 0, hip);
    add(new THREE.BoxGeometry(0.16, 0.12, 0.3), 0, -0.84, -0.05, hip);
    return hip;
  });
  add(new THREE.BoxGeometry(0.52, 0.66, 0.32), 0, 1.22, 0);          // torse
  add(new THREE.BoxGeometry(0.5, 0.68, 0.26), 0, 1.27, 0.29);        // sac PLSS
  add(new THREE.BoxGeometry(0.34, 0.16, 0.2), 0, 1.68, 0.29);        // OPS au-dessus du sac
  add(new THREE.SphereGeometry(0.18, 14, 10), 0, 1.7, -0.02);        // casque
  const arms = [-0.37, 0.37].map((x) => {
    const sh = new THREE.Group(); sh.position.set(x, 1.48, 0); body.add(sh);
    add(new THREE.CylinderGeometry(0.075, 0.07, 0.7, 8), 0, -0.35, 0, sh);
    add(new THREE.SphereGeometry(0.075, 8, 6), 0, -0.72, 0, sh);
    return sh;
  });
  return {
    group,
    // pos : pieds (ou siège), yaw : orientation, k : hauteur relative (accroupi < 1), phase : pas
    // renvoie true si la silhouette a bougé (la carte d'ombres doit alors être recalculée)
    last: null,
    place(pos, yaw, k, phase, seated) {
      const sig = [pos.x, pos.y, pos.z, yaw, k, Math.sin(phase), seated ? 1 : 0];
      const L = this.last;
      const moved = !L || Math.abs(L[0] - sig[0]) + Math.abs(L[1] - sig[1]) + Math.abs(L[2] - sig[2]) > 0.01 || Math.abs(L[3] - sig[3]) > 0.01 || Math.abs(L[4] - sig[4]) > 0.01 || Math.abs(L[5] - sig[5]) > 0.03 || L[6] !== sig[6];
      if (!moved) return false;
      this.last = sig;
      group.position.copy(pos);
      group.rotation.set(0, yaw, 0);
      body.scale.set(1, seated ? 1 : Math.max(0.45, k), 1);
      body.position.y = seated ? -0.88 : 0;
      const sw = seated ? 0 : Math.sin(phase) * 0.35;
      legs[0].rotation.x = seated ? -1.4 : sw; legs[1].rotation.x = seated ? -1.4 : -sw;
      arms[0].rotation.x = -sw * 0.6; arms[1].rotation.x = sw * 0.6;
      group.updateMatrixWorld(true);
      return true;
    },
  };
}
