// Procedural articulated humanoid builder. Every fighter shares one joint
// hierarchy; proportions and costume parts are data/function driven.
// Parts are merged per (bone, material) with vertex colours to keep draw calls low.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'anL', 'thR', 'knR', 'anR'];
export const DIM = { hipsY: 0.95, spineY: 0.06, chestY: 0.2, neckY: 0.3, headY: 0.08, shY: 0.245, upper: 0.29, fore: 0.26, hipJY: -0.03, thigh: 0.44, shin: 0.41, ankleH: 0.07 };

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function xf(geo, o = {}) {
  const p = o.p || [0, 0, 0];
  const r = o.r || [0, 0, 0];
  const s = o.s || [1, 1, 1];
  _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
  geo.applyMatrix4(_m);
  return geo;
}

function prep(geo, color) {
  geo.deleteAttribute('uv');
  if (geo.attributes.uv1) geo.deleteAttribute('uv1');
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// ---------- primitive shapes ----------
export const shape = {
  sphere(rx, ry, rz, o = {}, ws = 14, hs = 10) {
    const g = new THREE.SphereGeometry(1, ws, hs);
    const s = [rx, ry, rz];
    return xf(g, { ...o, s: o.s ? s.map((v, i) => v * o.s[i]) : s });
  },
  // Tapered rounded limb hanging from y=0 down to y=-len.
  limb(len, r1, r2, o = {}, bulge = 1.06, seg = 10) {
    const rm = Math.max(r1, r2) * bulge;
    const pts = [
      [0, r1 * 0.55], [r1 * 0.72, r1 * 0.42], [r1, 0], [rm, -len * 0.3],
      [(rm + r2) / 2, -len * 0.65], [r2, -len], [r2 * 0.72, -len - r2 * 0.42], [0, -len - r2 * 0.55],
    ].map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y));
    const g = new THREE.LatheGeometry(pts, seg);
    return xf(g, o);
  },
  // Lathe from explicit [radius, y] profile (bottom->top), flattened by sz.
  lathe(profile, o = {}, seg = 14) {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
    return xf(g, o);
  },
  box(w, h, d, o = {}) {
    return xf(new THREE.BoxGeometry(w, h, d), o);
  },
  cyl(rt, rb, h, o = {}, seg = 12, open = false) {
    return xf(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), o);
  },
  cone(r, h, o = {}, seg = 6) {
    return xf(new THREE.ConeGeometry(r, h, seg), o);
  },
  torus(r, t, o = {}, arc = Math.PI * 2) {
    return xf(new THREE.TorusGeometry(r, t, 6, 16, arc), o);
  },
};

/** Part collector bound to one fighter's proportions. */
export class Kit {
  constructor(body) {
    this.b = body;
    this.parts = [];
    this.dangles = [];
    const B = body;
    this.sx = 0.19 * B.shoulders; // shoulder joint x
    this.hx = 0.095 * B.waist; // hip joint x
    this.armR = [0.058 * B.arms, 0.046 * B.arms, 0.048 * B.arms, 0.036 * B.arms];
    this.legR = [0.088 * B.legs, 0.062 * B.legs, 0.06 * B.legs, 0.041 * B.legs];
    this.headR = 0.105 * B.head;
  }
  add(bone, geo, color, mat = 'cloth') {
    if (mat === 'skin') mat = 'cloth'; // one shared matte material per fighter keeps draw calls low
    this.parts.push({ bone, geo: prep(geo, color), mat });
    return this;
  }
  /** Same part on both sides; bone suffix L/R; x mirrored. */
  pair(boneBase, make, color, mat = 'cloth') {
    this.add(boneBase + 'L', make(1), color, mat);
    this.add(boneBase + 'R', make(-1), color, mat);
    return this;
  }
  /** Secondary-motion piece (scarf, ponytail, coat flap) on its own pivot. */
  dangle(bone, pivot, parts, opts = {}) {
    this.dangles.push({ bone, pivot, parts: parts.map(([geo, color, mat]) => ({ geo: prep(geo, color), mat: mat && mat !== 'skin' ? mat : 'cloth' })), ...opts });
    return this;
  }

  // ---------- common anatomy ----------
  head(skin, o = {}) {
    const r = this.headR;
    const S = shape;
    this.add('head', S.sphere(r * 0.95, r * 1.12, r * 1.0, { p: [0, 0.11, 0] }), skin, 'skin');
    this.add('head', S.sphere(r * 0.8, r * 0.6, r * 0.82, { p: [0, 0.055, 0.005] }), skin, 'skin'); // jaw
    if (!o.noEars) {
      this.add('head', S.sphere(0.018, 0.03, 0.014, { p: [r * 0.93, 0.1, -0.005] }), skin, 'skin');
      this.add('head', S.sphere(0.018, 0.03, 0.014, { p: [-r * 0.93, 0.1, -0.005] }), skin, 'skin');
    }
    if (!o.noFace) {
      const eye = o.eye || 0x1b1a22;
      const ez = r * 0.9;
      this.add('head', S.sphere(0.017, 0.012, 0.008, { p: [0.036, 0.122, ez] }), 0xf4f1ea, 'skin');
      this.add('head', S.sphere(0.017, 0.012, 0.008, { p: [-0.036, 0.122, ez] }), 0xf4f1ea, 'skin');
      this.add('head', S.sphere(0.009, 0.01, 0.006, { p: [0.036, 0.122, ez + 0.006] }), eye, 'skin');
      this.add('head', S.sphere(0.009, 0.01, 0.006, { p: [-0.036, 0.122, ez + 0.006] }), eye, 'skin');
      const brow = o.brow ?? 0x1a1414;
      this.add('head', S.box(0.036, 0.008, 0.012, { p: [0.037, 0.145, ez - 0.002], r: [0, 0, -0.18] }), brow);
      this.add('head', S.box(0.036, 0.008, 0.012, { p: [-0.037, 0.145, ez - 0.002], r: [0, 0, 0.18] }), brow);
      this.add('head', S.sphere(0.013, 0.02, 0.014, { p: [0, 0.098, r * 0.98] }), skin, 'skin'); // nose
      this.add('head', S.box(0.028, 0.005, 0.01, { p: [0, 0.066, r * 0.84] }), o.mouth || 0x7a3e36);
    }
    return this;
  }
  neck(color, mat = 'skin') {
    return this.add('neck', shape.limb(0.1, 0.048 * this.b.torso ** 0.5, 0.052 * this.b.torso ** 0.5, { p: [0, 0.1, 0] }), color, mat);
  }
  /** Torso: pelvis (hips), abdomen (spine), chest (chest). */
  torso({ chest, abdomen, pelvis, muscular = false, chestMat = 'cloth', absMat = 'cloth', pelvisMat = 'cloth', skin }) {
    const B = this.b;
    const S = shape;
    const w = 0.2 * B.torso;
    const sw = 0.215 * B.shoulders;
    const wa = 0.145 * B.waist;
    const fem = B.female ? 1 : 0;
    const zf = 0.62 + (muscular ? 0.06 : 0);
    // chest
    this.add('chest', S.lathe([[wa * 1.0, -0.02], [w * 0.98, 0.08], [w * (1.05 + fem * 0.02), 0.16], [sw, 0.24], [sw * 0.6, 0.3], [0.05, 0.31]], { s: [1, 1, zf] }), chest, chestMat);
    // abdomen
    this.add('spine', S.lathe([[wa * 1.05, -0.03], [wa * 0.98, 0.08], [wa * 1.02, 0.18], [wa * 1.05, 0.22]], { s: [1, 1, 0.68] }), abdomen, absMat);
    // pelvis
    this.add('hips', S.sphere(0.16 * B.waist * (1 + fem * 0.08), 0.11, 0.115 * B.waist, { p: [0, -0.01, 0] }), pelvis, pelvisMat);
    if (muscular && skin !== undefined) {
      const pz = w * zf * 0.82;
      this.add('chest', S.sphere(w * 0.46, 0.065, 0.05, { p: [w * 0.4, 0.17, pz] , r: [0, 0, 0.12] }), skin, 'skin');
      this.add('chest', S.sphere(w * 0.46, 0.065, 0.05, { p: [-w * 0.4, 0.17, pz], r: [0, 0, -0.12] }), skin, 'skin');
      for (let i = 0; i < 3; i++) {
        this.add('spine', S.sphere(0.034, 0.028, 0.02, { p: [0.036, 0.04 + i * 0.058, wa * 0.66] }), skin, 'skin');
        this.add('spine', S.sphere(0.034, 0.028, 0.02, { p: [-0.036, 0.04 + i * 0.058, wa * 0.66] }), skin, 'skin');
      }
    }
    if (B.female && !muscular) {
      this.add('chest', S.sphere(w * 0.34, 0.06, 0.05, { p: [w * 0.36, 0.14, w * zf * 0.8] }), chest, chestMat);
      this.add('chest', S.sphere(w * 0.34, 0.06, 0.05, { p: [-w * 0.36, 0.14, w * zf * 0.8] }), chest, chestMat);
    }
    return this;
  }
  /** Shoulder caps (deltoids or pads) on the chest at each shoulder. */
  shoulders(color, size = 1, mat = 'cloth') {
    const r = 0.07 * this.b.arms * size;
    this.add('chest', shape.sphere(r, r * 0.9, r, { p: [this.sx, this.b.female ? 0.23 : 0.235, 0] }), color, mat);
    this.add('chest', shape.sphere(r, r * 0.9, r, { p: [-this.sx, this.b.female ? 0.23 : 0.235, 0] }), color, mat);
    return this;
  }
  arms({ upper, fore, hand, upperMat = 'cloth', foreMat = 'cloth', sleeve = 1, cuff, cuffMat = 'cloth', glove, gloveTrim, gloveSize = 1, gloveMat = 'cloth', bulge = 1.08 }) {
    const [u1, u2, f1, f2] = this.armR;
    const S = shape;
    this.add('shL', S.limb(DIM.upper, u1 * sleeve, u2 * sleeve, {}, bulge), upper, upperMat);
    this.add('shR', S.limb(DIM.upper, u1 * sleeve, u2 * sleeve, {}, bulge), upper, upperMat);
    this.add('elL', S.limb(DIM.fore, f1 * sleeve, f2, {}, 1.05), fore, foreMat);
    this.add('elR', S.limb(DIM.fore, f1 * sleeve, f2, {}, 1.05), fore, foreMat);
    if (cuff !== undefined) {
      this.add('elL', S.cyl(f2 * 1.35, f2 * 1.25, 0.05, { p: [0, -DIM.fore + 0.03, 0] }), cuff, cuffMat);
      this.add('elR', S.cyl(f2 * 1.35, f2 * 1.25, 0.05, { p: [0, -DIM.fore + 0.03, 0] }), cuff, cuffMat);
    }
    if (glove !== undefined) {
      const g = 0.062 * gloveSize * Math.max(1, this.b.arms * 0.9);
      for (const s of ['L', 'R']) {
        this.add('ha' + s, S.sphere(g * 0.95, g * 1.1, g * 1.05, { p: [0, -g * 0.85, 0.008] }), glove, gloveMat);
        this.add('ha' + s, S.cyl(g * 0.78, g * 0.8, g * 0.6, { p: [0, -g * 0.05, 0] }), gloveTrim ?? glove, gloveMat);
      }
    } else {
      for (const s of ['L', 'R']) {
        this.add('ha' + s, S.sphere(0.04, 0.05, 0.045, { p: [0, -0.045, 0.006] }), hand, 'skin');
        this.add('ha' + s, S.sphere(0.016, 0.03, 0.018, { p: [s === 'L' ? 0.034 : -0.034, -0.03, 0.02], r: [0.3, 0, 0] }), hand, 'skin');
      }
    }
    return this;
  }
  legs({ thigh, shin, foot, sole = 0xf2f0ea, baggy = 1, footType = 'sneaker', thighMat = 'cloth', shinMat = 'cloth', footMat = 'cloth', cuff, trim }) {
    const [t1, t2, s1, s2] = this.legR;
    const S = shape;
    for (const s of ['L', 'R']) {
      this.add('th' + s, S.limb(DIM.thigh, t1 * baggy, t2 * baggy * 1.02, {}, 1.04), thigh, thighMat);
      this.add('kn' + s, S.limb(DIM.shin, s1 * baggy * 1.08, s2 * (baggy > 1.1 ? baggy * 1.12 : 1), {}, baggy > 1.1 ? 1.08 : 1.12), shin, shinMat);
      if (cuff !== undefined) this.add('kn' + s, S.cyl(s2 * 1.45, s2 * 1.35, 0.06, { p: [0, -DIM.shin + 0.02, 0] }), cuff);
      if (trim !== undefined) this.add('th' + s, S.box(0.012, DIM.thigh * 0.9, 0.012, { p: [(s === 'L' ? 1 : -1) * t1 * baggy * 0.95, -DIM.thigh * 0.48, 0] }), trim);
      // foot below ankle, pointing +z
      if (footType === 'bare') {
        this.add('an' + s, S.sphere(0.045, 0.034, 0.105, { p: [0, -0.038, 0.05] }), foot, 'skin');
      } else if (footType === 'boot') {
        this.add('an' + s, S.cyl(s2 * 1.55, s2 * 1.45, 0.16, { p: [0, 0.04, 0] }), foot, footMat);
        this.add('an' + s, S.sphere(0.055, 0.042, 0.12, { p: [0, -0.034, 0.045] }), foot, footMat);
        this.add('an' + s, S.box(0.1, 0.02, 0.23, { p: [0, -0.066, 0.045] }), sole);
      } else {
        this.add('an' + s, S.sphere(0.05, 0.04, 0.115, { p: [0, -0.032, 0.05] }), foot, footMat);
        this.add('an' + s, S.box(0.094, 0.022, 0.22, { p: [0, -0.062, 0.05] }), sole);
      }
    }
    return this;
  }
  belt(color, h = 0.05, mat = 'cloth', knot) {
    const wa = 0.152 * this.b.waist;
    this.add('hips', shape.cyl(wa * 1.06, wa * 1.08, h, { p: [0, 0.05, 0], s: [1, 1, 0.78] }, 16), color, mat);
    if (knot !== undefined) {
      this.add('hips', shape.sphere(0.03, 0.025, 0.02, { p: [0, 0.05, wa * 0.85] }), knot, mat);
      this.add('hips', shape.box(0.03, 0.14, 0.012, { p: [0.03, -0.03, wa * 0.84], r: [0, 0, 0.15] }), knot, mat);
      this.add('hips', shape.box(0.03, 0.12, 0.012, { p: [-0.025, -0.03, wa * 0.84], r: [0, 0, -0.2] }), knot, mat);
    }
    return this;
  }
  /** Shorts/trunks covering pelvis + upper thigh. */
  shorts(color, trim, len = 0.22, flare = 1.25, mat = 'cloth') {
    const [t1] = this.legR;
    for (const s of ['L', 'R']) {
      this.add('th' + s, shape.cyl(t1 * flare, t1 * flare * 1.08, len, { p: [0, -len / 2 + 0.03, 0] }, 12), color, mat);
      if (trim !== undefined) this.add('th' + s, shape.cyl(t1 * flare * 1.1, t1 * flare * 1.1, 0.025, { p: [0, -len + 0.03, 0] }, 12), trim, mat);
    }
    this.add('hips', shape.sphere(0.17 * this.b.waist, 0.12, 0.125 * this.b.waist, { p: [0, -0.015, 0] }), color, mat);
    return this;
  }
}

const MATS = ['cloth', 'skin', 'metal', 'glow'];

export function createMaterials(palette) {
  const glow = new THREE.Color(palette.glow);
  return {
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02 }),
    skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.0 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.62 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glowColor: glow,
  };
}

/** Build joint hierarchy + merged meshes from a Kit. */
export function assemble(kit, body, materials, { castShadow = true } = {}) {
  const root = new THREE.Group(); // world x position + mirror
  const turn = new THREE.Group(); // turn toward camera / face direction
  const scaleG = new THREE.Group();
  scaleG.scale.setScalar(body.scale);
  root.add(turn);
  turn.add(scaleG);
  const j = {};
  const mk = (name, parent, x, y, z) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    j[name] = g;
    return g;
  };
  const kitSx = kit.sx;
  const kitHx = kit.hx;
  mk('hips', scaleG, 0, DIM.hipsY, 0);
  mk('spine', j.hips, 0, DIM.spineY, 0);
  mk('chest', j.spine, 0, DIM.chestY, 0);
  mk('neck', j.chest, 0, DIM.neckY, 0);
  mk('head', j.neck, 0, DIM.headY, 0);
  for (const [s, sign] of [['L', 1], ['R', -1]]) {
    mk('sh' + s, j.chest, sign * kitSx, DIM.shY, 0);
    mk('el' + s, j['sh' + s], 0, -DIM.upper, 0);
    mk('ha' + s, j['el' + s], 0, -DIM.fore, 0);
    mk('th' + s, j.hips, sign * kitHx, DIM.hipJY, 0);
    mk('kn' + s, j['th' + s], 0, -DIM.thigh, 0);
    mk('an' + s, j['kn' + s], 0, -DIM.shin, 0);
  }
  // merge parts per bone+material
  const groups = new Map();
  for (const p of kit.parts) {
    const key = p.bone + '|' + p.mat;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p.geo);
  }
  const meshes = [];
  let triangles = 0;
  for (const [key, geos] of groups) {
    const [bone, mat] = key.split('|');
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geo, materials[mat]);
    mesh.castShadow = castShadow && mat !== 'glow';
    mesh.receiveShadow = false;
    j[bone].add(mesh);
    meshes.push(mesh);
    triangles += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
  }
  // dangles
  const dangles = [];
  for (const d of kit.dangles) {
    const pivot = new THREE.Group();
    pivot.position.set(...d.pivot);
    if (d.rest) pivot.rotation.set(...d.rest);
    j[d.bone].add(pivot);
    const byMat = new Map();
    for (const p of d.parts) {
      if (!byMat.has(p.mat)) byMat.set(p.mat, []);
      byMat.get(p.mat).push(p.geo);
    }
    for (const [mat, geos] of byMat) {
      const geo = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(geo, materials[mat]);
      mesh.castShadow = castShadow && mat !== 'glow';
      pivot.add(mesh);
      meshes.push(mesh);
      triangles += geo.index.count / 3;
    }
    dangles.push({ pivot, rest: d.rest ? [...d.rest] : [0, 0, 0], amp: d.amp ?? 0.3, freq: d.freq ?? 2, lag: d.lag ?? 0.5, phase: Math.random() * 6, axis: d.axis || 'x' });
  }
  return { root, turn, scaleG, joints: j, meshes, dangles, triangles };
}

export { MATS };
