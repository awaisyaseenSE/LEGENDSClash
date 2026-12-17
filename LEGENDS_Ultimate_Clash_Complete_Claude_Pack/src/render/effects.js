// Pooled, allocation-free combat VFX: impact bursts, sparks, energy arcs,
// shock rings, block shields, dust, dash streaks and charge orbs.
import * as THREE from 'three';
import { starBurst, softDot, streakTexture } from './textures.js';

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };

class Pool {
  constructor(n, make) {
    this.items = Array.from({ length: n }, make);
    this.i = 0;
  }
  next() {
    const it = this.items[this.i];
    this.i = (this.i + 1) % this.items.length;
    return it;
  }
}

export const FX_COLORS = {
  default: 0xffd27a,
  ember: 0xff7a2a,
  seismic: 0xffc24a,
  violet: 0xa064ff,
  phoenix: 0xff8a1e,
  pulse: 0x39e6ff,
  jade: 0x4cf0a8,
  boulder: 0xffb26b,
  mirage: 0xff4a5a,
  thunder: 0x7ad6ff,
  eclipse: 0xb066ff,
  block: 0x6fd8ff,
};

export class Effects {
  constructor(scene, { particleScale = 1 } = {}) {
    this.root = new THREE.Group();
    this.root.name = 'fx';
    scene.add(this.root);
    this.particleScale = particleScale;
    const starTex = starBurst();
    const dotTex = softDot('#ffffff');
    const streakTex = streakTexture();
    this.textures = [starTex, dotTex, streakTex];
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    this.geos = [planeGeo];
    // impact bursts (camera-facing sprites)
    this.bursts = new Pool(8, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xffffff, ...ADD }));
      s.visible = false;
      s.userData = { t: 0, life: 0.2, size: 1 };
      this.root.add(s);
      return s;
    });
    // dust puffs
    this.dust = new Pool(10, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xd8c8b0, transparent: true, depthWrite: false, opacity: 0.5 }));
      s.visible = false;
      s.userData = { t: 0, life: 0.6, vx: 0, size: 0.5 };
      this.root.add(s);
      return s;
    });
    // sparks: one Points object, fixed-size buffers
    const N = 96;
    this.sparkN = N;
    this.sparkPos = new Float32Array(N * 3);
    this.sparkCol = new Float32Array(N * 3);
    this.sparkVel = new Float32Array(N * 3);
    this.sparkLife = new Float32Array(N);
    this.sparkMax = new Float32Array(N);
    this.sparkBase = new Float32Array(N * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.09, map: dotTex, vertexColors: true, ...ADD }));
    this.sparks.frustumCulled = false;
    this.root.add(this.sparks);
    this.sparkI = 0;
    this.geos.push(sg);
    // shock rings on the floor
    const ringGeo = new THREE.RingGeometry(0.7, 1, 40).rotateX(-Math.PI / 2);
    this.geos.push(ringGeo);
    this.rings = new Pool(4, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, ...ADD, side: THREE.DoubleSide }));
      m.visible = false;
      m.userData = { t: 0, life: 0.45, r0: 0.2, r1: 1.5 };
      this.root.add(m);
      return m;
    });
    // energy arcs (partial tori, swing trails)
    const arcGeo = new THREE.TorusGeometry(1, 0.06, 4, 24, Math.PI * 0.9);
    this.geos.push(arcGeo);
    this.arcs = new Pool(6, () => {
      const m = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, ...ADD, side: THREE.DoubleSide }));
      m.visible = false;
      m.userData = { t: 0, life: 0.22, s0: 0.4, s1: 0.8 };
      this.root.add(m);
      return m;
    });
    // block shield
    const shieldGeo = new THREE.IcosahedronGeometry(0.55, 1);
    this.geos.push(shieldGeo);
    this.shields = new Pool(2, () => {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(shieldGeo, new THREE.MeshBasicMaterial({ color: FX_COLORS.block, ...ADD, opacity: 0.25 }));
      const wire = new THREE.Mesh(shieldGeo, new THREE.MeshBasicMaterial({ color: 0xbff4ff, ...ADD, wireframe: true, opacity: 0.6 }));
      g.add(shell, wire);
      g.scale.set(0.45, 1, 1);
      g.visible = false;
      g.userData = { t: 0, life: 0.25 };
      this.root.add(g);
      return g;
    });
    // dash streaks
    this.streaks = new Pool(8, () => {
      const m = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: streakTex, color: 0xffffff, ...ADD, side: THREE.DoubleSide }));
      m.visible = false;
      m.userData = { t: 0, life: 0.3 };
      this.root.add(m);
      return m;
    });
    // charge orbs
    const orbGeo = new THREE.SphereGeometry(1, 16, 12);
    this.geos.push(orbGeo);
    this.orbs = new Pool(2, () => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, ...ADD, opacity: 0.9 }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffffff, ...ADD, opacity: 0.8 }));
      glow.scale.setScalar(4);
      g.add(core, glow);
      g.visible = false;
      g.userData = { t: 0, life: 0.4, follow: null, size: 0.15, color: new THREE.Color() };
      this.root.add(g);
      return g;
    });
    this._v = new THREE.Vector3();
  }

  setParticleScale(s) {
    this.particleScale = s;
  }

  burst(pos, color = FX_COLORS.default, size = 0.9, life = 0.18) {
    const s = this.bursts.next();
    s.visible = true;
    s.position.copy(pos);
    s.material.color.set(color);
    s.material.rotation = Math.random() * Math.PI;
    s.userData.t = 0;
    s.userData.life = life;
    s.userData.size = size;
    s.scale.setScalar(size * 0.3);
  }

  sparkBurst(pos, color, count = 14, speed = 3.5, dir = 0) {
    const n = Math.max(3, Math.round(count * this.particleScale));
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.sparkI;
      this.sparkI = (this.sparkI + 1) % this.sparkN;
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const sp = speed * (0.4 + Math.random() * 0.8);
      const s = Math.sqrt(1 - u * u);
      this.sparkPos[i * 3] = pos.x;
      this.sparkPos[i * 3 + 1] = pos.y;
      this.sparkPos[i * 3 + 2] = pos.z;
      this.sparkVel[i * 3] = Math.cos(a) * s * sp + dir * sp * 0.6;
      this.sparkVel[i * 3 + 1] = Math.abs(u) * sp * 0.8 + 0.6;
      this.sparkVel[i * 3 + 2] = Math.sin(a) * s * sp * 0.5;
      this.sparkBase[i * 3] = c.r;
      this.sparkBase[i * 3 + 1] = c.g;
      this.sparkBase[i * 3 + 2] = c.b;
      this.sparkLife[i] = this.sparkMax[i] = 0.25 + Math.random() * 0.3;
    }
  }

  ring(pos, color, r1 = 1.5, life = 0.45) {
    const m = this.rings.next();
    m.visible = true;
    m.position.set(pos.x, 0.03, pos.z);
    m.material.color.set(color);
    m.userData.t = 0;
    m.userData.life = life;
    m.userData.r1 = r1;
    m.scale.setScalar(0.1);
  }

  /** Swing arc centred at pos; facing = +-1; tilt rotates arc plane. */
  arc(pos, color, facing, { radius = 0.6, life = 0.22, tilt = 0, yaw = 0, grow = 1.5 } = {}) {
    const m = this.arcs.next();
    m.visible = true;
    m.position.copy(pos);
    m.material.color.set(color);
    m.rotation.set(tilt, yaw, -Math.PI * 0.45); // mirrored by scale.x for facing
    m.scale.set(facing * radius, radius, radius);
    m.userData.t = 0;
    m.userData.life = life;
    m.userData.s0 = radius;
    m.userData.s1 = radius * grow;
    m.userData.facing = facing;
  }

  shield(pos, facing) {
    const g = this.shields.next();
    g.visible = true;
    g.position.set(pos.x + facing * 0.35, pos.y, pos.z);
    g.userData.t = 0;
    g.scale.set(0.35, 1, 1);
  }

  dustPuff(pos, n = 3, vx = 0) {
    const cnt = Math.max(1, Math.round(n * this.particleScale));
    for (let k = 0; k < cnt; k++) {
      const s = this.dust.next();
      s.visible = true;
      s.position.set(pos.x + (Math.random() - 0.5) * 0.3, 0.12 + Math.random() * 0.1, pos.z + (Math.random() - 0.5) * 0.3);
      s.userData.t = 0;
      s.userData.life = 0.5 + Math.random() * 0.3;
      s.userData.vx = vx + (Math.random() - 0.5) * 0.8;
      s.userData.size = 0.35 + Math.random() * 0.3;
      s.material.opacity = 0.5;
    }
  }

  streak(pos, color, facing, len = 1.6, life = 0.32) {
    const m = this.streaks.next();
    m.visible = true;
    m.position.set(pos.x - facing * len * 0.5, pos.y + (Math.random() - 0.5) * 0.5, pos.z + 0.05);
    m.scale.set(len * facing, 0.18 + Math.random() * 0.12, 1);
    m.material.color.set(color);
    m.userData.t = 0;
    m.userData.life = life;
  }

  orb(follow, color, size = 0.14, life = 0.4) {
    const g = this.orbs.next();
    g.visible = true;
    g.userData.t = 0;
    g.userData.life = life;
    g.userData.follow = follow;
    g.userData.size = size;
    g.children[0].material.color.set(color);
    g.children[1].material.color.set(color);
    follow.getWorldPosition(g.position);
    g.scale.setScalar(size * 0.3);
  }

  update(dt) {
    for (const s of this.bursts.items) {
      if (!s.visible) continue;
      const u = s.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        s.visible = false;
        continue;
      }
      s.scale.setScalar(u.size * (0.35 + k * 0.9));
      s.material.opacity = 1 - k * k;
    }
    for (const s of this.dust.items) {
      if (!s.visible) continue;
      const u = s.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        s.visible = false;
        continue;
      }
      s.position.x += u.vx * dt;
      s.position.y += dt * 0.35;
      s.scale.setScalar(u.size * (0.6 + k * 1.2));
      s.material.opacity = 0.45 * (1 - k);
    }
    // sparks
    const P = this.sparkPos;
    const V = this.sparkVel;
    const C = this.sparkCol;
    for (let i = 0; i < this.sparkN; i++) {
      if (this.sparkLife[i] <= 0) {
        C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0;
        continue;
      }
      this.sparkLife[i] -= dt;
      V[i * 3 + 1] -= 9 * dt;
      P[i * 3] += V[i * 3] * dt;
      P[i * 3 + 1] = Math.max(0.02, P[i * 3 + 1] + V[i * 3 + 1] * dt);
      P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const f = Math.max(0, this.sparkLife[i] / this.sparkMax[i]);
      C[i * 3] = this.sparkBase[i * 3] * f;
      C[i * 3 + 1] = this.sparkBase[i * 3 + 1] * f;
      C[i * 3 + 2] = this.sparkBase[i * 3 + 2] * f;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.color.needsUpdate = true;
    for (const m of this.rings.items) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        m.visible = false;
        continue;
      }
      m.scale.setScalar(0.1 + (u.r1 - 0.1) * Math.sqrt(k));
      m.material.opacity = 1 - k;
    }
    for (const m of this.arcs.items) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        m.visible = false;
        continue;
      }
      const s = u.s0 + (u.s1 - u.s0) * k;
      m.scale.set(u.facing * s, s, s);
      m.material.opacity = 1 - k;
    }
    for (const g of this.shields.items) {
      if (!g.visible) continue;
      const u = g.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        g.visible = false;
        continue;
      }
      const s = 1 + k * 0.25;
      g.scale.set(0.35 * s, s, s);
      g.children[0].material.opacity = 0.3 * (1 - k);
      g.children[1].material.opacity = 0.7 * (1 - k);
    }
    for (const m of this.streaks.items) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        m.visible = false;
        continue;
      }
      m.material.opacity = 0.85 * (1 - k);
    }
    for (const g of this.orbs.items) {
      if (!g.visible) continue;
      const u = g.userData;
      u.t += dt;
      const k = u.t / u.life;
      if (k >= 1) {
        g.visible = false;
        continue;
      }
      if (u.follow) u.follow.getWorldPosition(g.position);
      const pulse = 1 + Math.sin(u.t * 40) * 0.08;
      g.scale.setScalar(u.size * Math.min(1, k * 3) * pulse);
      g.children[0].material.opacity = 0.9 * (1 - k * k);
      g.children[1].material.opacity = 0.6 * (1 - k * k);
    }
  }

  clear() {
    for (const pool of [this.bursts, this.dust, this.rings, this.arcs, this.shields, this.streaks, this.orbs]) for (const o of pool.items) o.visible = false;
    this.sparkLife.fill(0);
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o.material) o.material.dispose();
    });
    this.geos.forEach((g) => g.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
