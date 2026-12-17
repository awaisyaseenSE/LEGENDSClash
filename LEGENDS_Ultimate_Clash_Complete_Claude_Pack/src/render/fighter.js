// FighterView: builds a fighter model once and animates it from sim state.
// Rendering only reads the simulation; it never changes combat outcomes.
import * as THREE from 'three';
import { Kit, assemble, createMaterials, JOINTS, DIM } from './models.js';
import { LOOKS } from './looks.js';
import { buildPoses, attackTimeline, lerpPose, POSE_LEN, IDX, ease } from './poses.js';
import { deriveFighter, GETUP_MS, DASH } from '../game/combat.js';
import { MOVE_IDS } from '../config/fighters.js';

export const TURN = Math.PI / 2 - 0.42; // 3/4 view toward the camera
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _inv = new THREE.Matrix4();

let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  blobTex.colorSpace = THREE.SRGBColorSpace;
  return blobTex;
}
const blobGeo = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export class FighterView {
  constructor(def, { castShadow = true } = {}) {
    this.def = def;
    this.d = deriveFighter(def);
    this.materials = createMaterials(def.palette);
    const kit = new Kit(def.body);
    (LOOKS[def.id] || LOOKS.ryuzo)(kit, def.palette);
    const a = assemble(kit, def.body, this.materials, { castShadow });
    Object.assign(this, a); // root, turn, scaleG, joints, meshes, dangles, triangles
    this.turn.rotation.y = TURN;
    this.poses = buildPoses(def);
    this.timelines = {};
    for (const id of MOVE_IDS) this.timelines[id] = attackTimeline(id, this.d.moves[id], this.d.moves.special.type);
    this.cur = Float32Array.from(this.poses.stance);
    this.target = new Float32Array(POSE_LEN);
    this.tmp = new Float32Array(POSE_LEN);
    this.walkPhase = 0;
    this.flashT = 0;
    this.flashColor = new THREE.Color(1, 1, 1);
    this.lastState = 'idle';
    this.swayVel = 0;
    this.lastX = 0;
    this.jointList = JOINTS.map((n) => this.joints[n]);
    // contact shadow
    const blob = new THREE.Mesh(blobGeo(), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
    blob.scale.set(0.95 * def.body.shoulders * def.body.scale, 1, 0.6 * def.body.scale);
    blob.position.y = 0.012;
    blob.renderOrder = 1;
    this.blob = blob;
    this.root.add(blob);
    // hand anchors for effects
    this.handR = this.joints.haR;
    this.handL = this.joints.haL;
    this.footR = this.joints.anR;
    this.kneeR = this.joints.knR;
    this.chest = this.joints.chest;
  }

  setShadows(on) {
    for (const m of this.meshes) m.castShadow = on && m.material !== this.materials.glow;
  }

  flash(color = 0xffffff, dur = 0.12) {
    this.flashColor.set(color);
    this.flashT = dur;
    this.flashDur = dur;
  }

  /** World position of a joint (for effects). */
  jointWorld(name, out) {
    return this.joints[name].getWorldPosition(out);
  }

  evalTimeline(tl, t) {
    const P = this.poses;
    if (t <= tl[0][0]) return lerpPose(this.target, P[tl[0][1]], P[tl[0][1]], 0);
    for (let i = 0; i < tl.length - 1; i++) {
      const [t0, a] = tl[i];
      const [t1, b] = tl[i + 1];
      if (t <= t1) {
        const k = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
        const e = b === 'stance' ? ease.inOut(k) : ease.out(k);
        return lerpPose(this.target, P[a], P[b], e);
      }
    }
    const last = P[tl[tl.length - 1][1]];
    return lerpPose(this.target, last, last, 0);
  }

  /**
   * Animate from a sim fighter (or showcase pseudo-state).
   * f: { x, prevX, facing, state, t, move, walkDir }
   */
  update(f, dt, time, alpha = 1, opts = {}) {
    const P = this.poses;
    const mo = this.def.motion;
    let rate = 14;
    const state = f.state;
    if (state !== this.lastState) {
      this.lastState = state;
      this.stateChangedAt = time;
    }
    switch (state) {
      case 'walk': {
        this.walkPhase += dt * (6.5 + this.d.walkSpeed) * (f.walkDir || 1);
        const s = 0.5 + 0.5 * Math.sin(this.walkPhase);
        lerpPose(this.target, P.walkA, P.walkB, s);
        rate = 16;
        break;
      }
      case 'attack': {
        const tl = this.timelines[f.move.id];
        this.evalTimeline(tl, f.t + alpha * 16.67);
        rate = 42;
        break;
      }
      case 'block':
        lerpPose(this.target, P.stance, P.block, Math.min(1, f.t / 50));
        rate = 30;
        break;
      case 'blockEnd':
        lerpPose(this.target, P.block, P.stance, Math.min(1, f.t / 80));
        rate = 24;
        break;
      case 'blockstun':
        lerpPose(this.target, P.blockHit, P.block, Math.min(1, f.t / Math.max(1, f.dur)));
        rate = 36;
        break;
      case 'hitstun': {
        const k = Math.min(1, f.t / Math.max(1, f.dur));
        lerpPose(this.target, f.hurtKind === 'mid' ? P.hurtMid : P.hurtHigh, P.stance, ease.in(k));
        rate = k < 0.3 ? 46 : 16;
        break;
      }
      case 'down': {
        const k = Math.min(1, f.t / 380);
        lerpPose(this.target, f.hurtKind === 'mid' ? P.hurtMid : P.hurtHigh, P.ko, ease.out(k));
        rate = 20;
        break;
      }
      case 'getup': {
        const k = Math.min(1, f.t / GETUP_MS);
        if (k < 0.5) lerpPose(this.target, P.ko, P.getupCrouch, ease.inOut(k * 2));
        else lerpPose(this.target, P.getupCrouch, P.stance, ease.inOut((k - 0.5) * 2));
        rate = 22;
        break;
      }
      case 'dash': {
        const dur = f.dashDir > 0 ? DASH.fwdMs : DASH.backMs;
        const pz = f.dashDir > 0 ? P.dash : P.backdash;
        const k = Math.min(1, f.t / dur);
        lerpPose(this.target, pz, P.stance, k < 0.6 ? 0 : (k - 0.6) / 0.4);
        rate = 26;
        break;
      }
      case 'ko': {
        const k = Math.min(1, f.t / 520);
        lerpPose(this.target, P.hurt, P.ko, ease.out(k));
        rate = 18;
        break;
      }
      case 'victory': {
        const s = 0.5 + 0.5 * Math.sin(time * 2.2);
        lerpPose(this.target, P.victoryA, P.victoryB, s);
        rate = 7;
        break;
      }
      case 'showcase': {
        // pseudo-state used by the selection screen
        this.evalTimeline(opts.timeline, f.t);
        rate = opts.rate || 20;
        break;
      }
      default: {
        const s = 0.5 + 0.5 * Math.sin(time * mo.idleRate * 2);
        lerpPose(this.target, P.stance, P.stanceB, s);
        rate = 10;
      }
    }
    // smooth toward target
    const k = 1 - Math.exp(-rate * dt);
    const cur = this.cur;
    const tgt = this.target;
    for (let i = 0; i < POSE_LEN; i++) cur[i] += (tgt[i] - cur[i]) * k;
    this.apply(f, dt, time, alpha, opts);
  }

  apply(f, dt, time, alpha, opts) {
    const cur = this.cur;
    const J = this.jointList;
    for (let i = 0; i < J.length; i++) {
      J[i].rotation.set(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]);
    }
    const E = IDX.extra;
    const jj = this.joints;
    // idle bounce
    const bounce = f.state === 'idle' || f.state === 'walk' ? Math.sin(time * this.def.motion.idleRate * 4) * this.def.motion.bounce : 0;
    // auto-flatten feet
    const fl = cur[E.flatL];
    const fr = cur[E.flatR];
    jj.anL.rotation.x += -(cur[IDX.joint.thL] + cur[IDX.joint.knL] + cur[IDX.joint.hips]) * fl;
    jj.anR.rotation.x += -(cur[IDX.joint.thR] + cur[IDX.joint.knR] + cur[IDX.joint.hips]) * fr;
    // spin special overlay (Storm)
    let spin = 0;
    if (f.state === 'attack' && f.move && f.move.id === 'special' && this.d.moves.special.type === 'spin') {
      const S = this.d.moves.special.startup;
      spin = Math.PI * 2 * ease.inOut(Math.min(1, Math.max(0, (f.t - S * 0.25) / (S * 0.75))));
    }
    // root transform
    const x = opts.x !== undefined ? opts.x : f.prevX + (f.x - f.prevX) * alpha;
    this.root.position.x = x;
    this.root.scale.x = opts.mirror !== undefined ? opts.mirror : f.facing;
    this.scaleG.position.z = cur[E.rootZ];
    this.scaleG.rotation.set(cur[E.rootRX], cur[E.rootRY] + spin, cur[E.rootRZ]);
    jj.hips.position.y = DIM.hipsY;
    this.scaleG.position.y = 0;
    // ground lock: lowest ankle sits at ankle height
    const lock = cur[E.lock];
    this.root.updateMatrixWorld(true);
    _inv.copy(this.scaleG.matrixWorld).invert();
    jj.anL.getWorldPosition(_v).applyMatrix4(_inv);
    jj.anR.getWorldPosition(_w).applyMatrix4(_inv);
    const minY = Math.min(_v.y, _w.y);
    if (lock > 0.01) jj.hips.position.y += (DIM.ankleH - minY) * lock + bounce;
    this.scaleG.position.y = cur[E.rootY];
    // secondary motion: dangles respond to velocity and time
    const vx = dt > 0 ? (x - this.lastX) / dt : 0;
    this.lastX = x;
    this.swayVel += ((Math.max(-6, Math.min(6, vx * (this.root.scale.x || 1))) - this.swayVel) * Math.min(1, dt * 6));
    for (const d of this.dangles) {
      const s = Math.sin(time * d.freq + d.phase) * d.amp * 0.35;
      const v = this.swayVel * 0.08;
      d.pivot.rotation.x = d.rest[0] + s - Math.abs(v) * d.amp * 1.6;
      d.pivot.rotation.z = d.rest[2] + Math.sin(time * d.freq * 0.7 + d.phase) * d.amp * 0.25;
    }
    // blob shadow follows hips horizontally
    this.blob.position.z = cur[E.rootZ] * 0.6;
    const ko = f.state === 'ko' || f.state === 'down' ? Math.min(1, f.t / 500) : f.state === 'getup' ? 1 - Math.min(1, f.t / 300) : 0;
    this.blob.scale.z = 0.6 * this.def.body.scale * (1 + ko * 2.2);
    this.blob.position.x = 0;
    // hit flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      const kf = Math.max(0, this.flashT / this.flashDur);
      const c = this.flashColor;
      this.materials.cloth.emissive.setRGB(c.r * kf * 0.2, c.g * kf * 0.2, c.b * kf * 0.2);
      this.materials.skin.emissive.copy(this.materials.cloth.emissive);
      this.materials.metal.emissive.copy(this.materials.cloth.emissive);
    } else if (this.flashT > -1) {
      this.flashT = -2;
      this.materials.cloth.emissive.setRGB(0, 0, 0);
      this.materials.skin.emissive.setRGB(0, 0, 0);
      this.materials.metal.emissive.setRGB(0, 0, 0);
    }
  }

  resetPose() {
    this.cur.set(this.poses.stance);
    this.flashT = 0;
    this.walkPhase = 0;
    this.lastState = 'idle';
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.meshes) m.geometry.dispose();
    this.blob.geometry.dispose();
    this.blob.material.dispose();
    for (const k of ['cloth', 'skin', 'metal', 'glow']) this.materials[k].dispose();
  }
}
