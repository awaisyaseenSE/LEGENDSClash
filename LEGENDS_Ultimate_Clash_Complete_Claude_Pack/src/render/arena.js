// Two original arenas built from simple lit geometry + runtime canvas textures.
// The fight zone (x in [-5, 5], z ~ 0) is always kept clear; decor sits behind (z < -3).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../game/rng.js';
import { tileTexture, windowTexture, neonSignTexture } from './textures.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function skyDome(stops) {
  const geo = new THREE.SphereGeometry(90, 24, 16);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cols = stops.map(([, c]) => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 90; // -1..1
    let k = 0;
    while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0] = stops[k];
    const [y1] = stops[k + 1];
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
    _c.copy(cols[k]).lerp(cols[k + 1], t);
    col[i * 3] = _c.r;
    col[i * 3 + 1] = _c.g;
    col[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -10;
  return mesh;
}

function ridge(rng, { width = 180, base = -2, height = 8, rough = 3, z = -40, color, step = 3, peaks = 3 }) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, base);
  const ph = rng.range(0, 10);
  for (let x = -width / 2; x <= width / 2; x += step) {
    const y = height * (0.55 + 0.45 * Math.sin(x * 0.045 * peaks + ph) * Math.cos(x * 0.021 + ph * 2)) + rng.range(0, rough);
    shape.lineTo(x, Math.max(base + 1, y));
  }
  shape.lineTo(width / 2, base);
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false }));
  mesh.position.z = z;
  return mesh;
}

// Curved temple roof via extruded profile.
function roofGeo(w, d, h, curl = 0.35) {
  const s = new THREE.Shape();
  const hw = w / 2;
  s.moveTo(-hw - 0.3, curl);
  s.quadraticCurveTo(-hw * 0.55, -0.05, 0, h);
  s.quadraticCurveTo(hw * 0.55, -0.05, hw + 0.3, curl);
  s.lineTo(hw + 0.2, curl - 0.12);
  s.quadraticCurveTo(hw * 0.5, -0.25, 0, h - 0.2);
  s.quadraticCurveTo(-hw * 0.5, -0.25, -hw - 0.2, curl - 0.12);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -d / 2);
  return g;
}

function instanced(geo, mat, transforms, colors) {
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  transforms.forEach((t, i) => {
    _q.setFromEuler(_e.set(...(t.r || [0, 0, 0])));
    _m.compose(_p.set(...t.p), _q, _s.set(...(t.s || [1, 1, 1])));
    mesh.setMatrixAt(i, _m);
    if (colors) mesh.setColorAt(i, _c.set(colors[i]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

const disposeTree = (obj) => {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
};

function floor(texOpts, color, rough = 0.85, metal = 0) {
  const t = tileTexture(texOpts);
  t.repeat.set(14, 9);
  const mat = new THREE.MeshStandardMaterial({ map: t, color, roughness: rough, metalness: metal });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 44), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0, 18.1);
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- Sunset Temple
function buildTemple(quality) {
  const g = new THREE.Group();
  const rng = createRng(11);
  g.add(skyDome([[-1, '#3b2a44'], [-0.02, '#f6b48a'], [0.06, '#f19a7a'], [0.22, '#c8708a'], [0.5, '#5e4a82'], [1, '#2a2450']]));
  // sun
  const sun = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: '#ffe3a6', fog: false }));
  sun.position.set(14, 7, -70);
  g.add(sun);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(11, 32), new THREE.MeshBasicMaterial({ color: '#ffc58a', transparent: true, opacity: 0.25, fog: false, depthWrite: false }));
  halo.position.set(14, 7, -70.5);
  g.add(halo);
  // layered hills (far -> near)
  g.add(ridge(rng, { z: -62, height: 16, color: '#b97a96', peaks: 2 }));
  g.add(ridge(rng, { z: -48, height: 11, color: '#9a5f84', peaks: 3 }));
  g.add(ridge(rng, { z: -34, height: 7, color: '#6f4466', peaks: 4, rough: 1.5 }));
  // distant pagoda on hill
  const pag = new THREE.Group();
  const pagMat = new THREE.MeshBasicMaterial({ color: '#4c2f4c', fog: false });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.2 - i * 0.5, 1.1, 1.5), pagMat);
    b.position.y = i * 1.4 + 0.55;
    pag.add(b);
    const r = new THREE.Mesh(roofGeo(3.2 - i * 0.6, 2.2, 0.7, 0.25), pagMat);
    r.position.y = i * 1.4 + 1.1;
    pag.add(r);
  }
  pag.position.set(-16, 8, -46);
  g.add(pag);
  const pag2 = pag.clone();
  pag2.scale.setScalar(0.6);
  pag2.position.set(22, 6.5, -50);
  g.add(pag2);

  // floor
  g.add(floor({ base: '#c39a7c', line: '#86604e', seed: 5, cols: 4, rows: 4 }, '#ffffff', 0.82));

  const stone = new THREE.MeshStandardMaterial({ color: '#b8a08f', roughness: 0.9 });
  const darkStone = new THREE.MeshStandardMaterial({ color: '#8c7569', roughness: 0.92 });
  const redWood = new THREE.MeshStandardMaterial({ color: '#a3242a', roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#3b2a36', roughness: 0.6, metalness: 0.15 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d8a84a', roughness: 0.4, metalness: 0.7 });
  const glowWarm = new THREE.MeshBasicMaterial({ color: '#ffd08a' });

  // balustrade behind fight zone
  const posts = [];
  for (let x = -14; x <= 14; x += 1.4) posts.push({ p: [x, 0.45, -3.6], s: [0.22, 0.9, 0.22] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), stone, posts));
  const rail = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.12, 0.26), stone);
  rail.position.set(0, 0.92, -3.6);
  g.add(rail);
  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.1, 0.16), darkStone);
  rail2.position.set(0, 0.3, -3.6);
  g.add(rail2);
  // ground beyond balustrade (lower terrace)
  const terrace = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.MeshStandardMaterial({ color: '#7d5a5e', roughness: 1 }));
  terrace.rotation.x = -Math.PI / 2;
  terrace.position.set(0, -1.2, -19);
  g.add(terrace);

  // temple hall (back-left)
  const hall = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 4.5), darkStone);
  base.position.y = 0.3;
  hall.add(base);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.6, 3.2), new THREE.MeshStandardMaterial({ color: '#5a2c2a', roughness: 0.85 }));
  wall.position.y = 1.9;
  hall.add(wall);
  const pillars = [];
  for (let i = 0; i < 6; i++) pillars.push({ p: [-3.6 + i * 1.44, 1.9, 1.7], s: [1, 1, 1] });
  hall.add(instanced(new THREE.CylinderGeometry(0.16, 0.18, 2.6, 10), redWood, pillars));
  const beam = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.3, 0.3), redWood);
  beam.position.set(0, 3.25, 1.7);
  hall.add(beam);
  const roof = new THREE.Mesh(roofGeo(9.4, 5, 1.6, 0.5), roofMat);
  roof.position.y = 3.3;
  hall.add(roof);
  const ridgeBar = new THREE.Mesh(new THREE.BoxGeometry(4, 0.16, 0.16), gold);
  ridgeBar.position.set(0, 4.95, 0);
  hall.add(ridgeBar);
  // banner (abstract lotus-free mark: simple gold diamond on red)
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), redWood);
  banner.position.set(0, 2.1, 1.62);
  hall.add(banner);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), gold);
  mark.rotation.z = Math.PI / 4;
  mark.position.set(0, 2.2, 1.63);
  hall.add(mark);
  // hanging lanterns
  const lanterns = [];
  for (const x of [-2.2, 2.2]) lanterns.push({ p: [x, 2.7, 1.8], s: [0.17, 0.22, 0.17] });
  hall.add(instanced(new THREE.SphereGeometry(1, 12, 10), glowWarm, lanterns));
  hall.position.set(-8.5, 0, -8.5);
  hall.rotation.y = 0.32;
  g.add(hall);

  // gate (back-right, distant)
  const gate = new THREE.Group();
  for (const x of [-1.7, 1.7]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 4.2, 10), redWood);
    p.position.set(x, 2.1, 0);
    gate.add(p);
  }
  const gb = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 0.34), redWood);
  gb.position.y = 3.4;
  gate.add(gb);
  const groof = new THREE.Mesh(roofGeo(5.2, 1.0, 0.6, 0.3), roofMat);
  groof.position.y = 4.1;
  gate.add(groof);
  gate.position.set(9, -1.2, -16);
  g.add(gate);

  // stone lanterns flanking the courtyard
  for (const x of [-6.2, 6.2]) {
    const l = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, 0.6), stone);
    b1.position.y = 0.12;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.8, 8), stone);
    b2.position.y = 0.6;
    const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), stone);
    b3.position.y = 1.2;
    const lite = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.52), glowWarm);
    lite.position.y = 1.2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.35, 4), darkStone);
    cap.position.y = 1.58;
    cap.rotation.y = Math.PI / 4;
    l.add(b1, b2, b3, lite, cap);
    l.position.set(x, 0, -2.9);
    g.add(l);
  }

  // maple trees
  const leafGeo = new THREE.IcosahedronGeometry(1, 0);
  const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a2e2a', roughness: 0.9 });
  const leaves = [];
  const leafCols = [];
  const palette = ['#c8322c', '#e0482e', '#b0242a', '#ef6a32', '#d43f2c', '#9a1f28'];
  const trees = [[-11.5, -5.5, 1.2], [11, -6.5, 1.1], [-17, -9, 0.9], [17, -10, 1.0], [4.5, -14, 0.8]];
  for (const [tx, tz, sc] of trees) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.26 * sc, 3.4 * sc, 8), trunkMat);
    trunk.position.set(tx, 1.7 * sc, tz);
    trunk.rotation.z = tx > 0 ? 0.12 : -0.12;
    g.add(trunk);
    const n = quality === 'low' ? 10 : 18;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0, 1.9) * sc;
      leaves.push({ p: [tx + Math.cos(a) * r + (tx > 0 ? -0.6 : 0.6) * sc, (3.2 + rng.range(-0.3, 1.4)) * sc, tz + Math.sin(a) * r * 0.6], s: Array(3).fill(rng.range(0.55, 0.95) * sc), r: [rng.range(0, 3), rng.range(0, 3), 0] });
      leafCols.push(rng.pick(palette));
    }
  }
  g.add(instanced(leafGeo, leafMat, leaves, leafCols));

  // falling leaves (animated instanced quads)
  const fallN = quality === 'low' ? 10 : quality === 'high' ? 40 : 26;
  const fallGeo = new THREE.PlaneGeometry(0.12, 0.09);
  const fallMat = new THREE.MeshBasicMaterial({ color: '#e0482e', side: THREE.DoubleSide });
  const fall = new THREE.InstancedMesh(fallGeo, fallMat, fallN);
  const fstate = Array.from({ length: fallN }, () => ({ x: rng.range(-12, 12), y: rng.range(0, 7), z: rng.range(-3.2, 2.5), s: rng.range(0.4, 0.9), ph: rng.range(0, 6), r: rng.range(0, 6) }));
  g.add(fall);

  const update = (dt, t) => {
    for (let i = 0; i < fallN; i++) {
      const f = fstate[i];
      f.y -= dt * f.s * 0.7;
      f.x += Math.sin(t * 0.9 + f.ph) * dt * 0.35 + dt * 0.12;
      f.r += dt * 1.6;
      if (f.y < 0.02) {
        f.y = rng.range(5, 7.5);
        f.x = rng.range(-12, 12);
      }
      _q.setFromEuler(_e.set(f.r, f.r * 0.7, f.ph));
      _m.compose(_p.set(f.x, f.y, f.z), _q, _s.set(1, 1, 1));
      fall.setMatrixAt(i, _m);
    }
    fall.instanceMatrix.needsUpdate = true;
  };

  return {
    group: g,
    update,
    env: {
      fog: ['#d99382', 24, 95],
      hemi: ['#ffd9c2', '#5a3a46', 1.15],
      key: ['#ffd8a8', 2.4, [7, 9, 8]],
      rim: ['#ff9a6a', 1.5, [-6, 5, -7]],
      exposure: 1.0,
    },
  };
}

// ---------------------------------------------------------------- Neon Rooftop
function buildRooftop(quality) {
  const g = new THREE.Group();
  const rng = createRng(23);
  g.add(skyDome([[-1, '#090c1e'], [-0.02, '#3c2670'], [0.05, '#2a2160'], [0.18, '#141a40'], [1, '#05070f']]));

  // skyline: far silhouettes and near window-lit towers
  const far = [];
  const farCols = [];
  for (let i = 0; i < 46; i++) {
    const w = rng.range(3, 7);
    const h = rng.range(8, 34);
    far.push({ p: [rng.range(-80, 80), h / 2 - 9, rng.range(-78, -60)], s: [w, h, w] });
    farCols.push(rng.pick(['#141a38', '#18163a', '#101634']));
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), far, farCols));
  const winTex = windowTexture({ seed: 5, density: 0.2, lit: ['#e8c27a', '#5fc8e0', '#9a7ad8', '#3a4a7a'] });
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
  const near = [];
  for (let i = 0; i < 30; i++) {
    const w = rng.range(4, 8);
    const h = rng.range(8, 24);
    const x = rng.range(-60, 60);
    near.push({ p: [x, h / 2 - 9, rng.range(-52, -34)], s: [w, h, w] });
  }
  const nearMesh = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: winTex, color: '#8d96c8', fog: false }), near);
  g.add(nearMesh);
  // neon strips on towers
  const strips = [];
  const stripCols = [];
  for (let i = 0; i < 14; i++) {
    const b = near[i * 2 % near.length];
    strips.push({ p: [b.p[0] + rng.range(-1, 1), b.p[1] + rng.range(-3, 6), b.p[2] + b.s[2] / 2 + 0.1], s: [rng.chance(0.5) ? 0.25 : rng.range(2, 5), rng.chance(0.5) ? rng.range(3, 9) : 0.25, 0.1] });
    stripCols.push(rng.pick(['#3fe7ff', '#b06bff', '#ff5ad1', '#3fe7ff']));
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), strips, stripCols));
  // abstract signs
  const signs = [];
  const signDefs = [['tri', '#3fe7ff', '#b06bff', -19, 5.5, -36], ['chev', '#b06bff', '#3fe7ff', 16, 6.5, -36], ['ring', '#ff5ad1', '#3fe7ff', 30, 5, -36], ['zig', '#3fe7ff', '#ff5ad1', -34, 9, -38]];
  for (const [kind, c1, c2, x, y, z] of signDefs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: neonSignTexture(kind, c1, c2), transparent: true, fog: false }));
    m.position.set(x, y, z);
    g.add(m);
    signs.push(m);
  }
  g.add(floor({ base: '#3d4258', line: '#1c2032', seed: 9, cols: 4, rows: 4, vary: 10 }, '#b8bcd8', 0.55, 0.2));

  const metal = new THREE.MeshStandardMaterial({ color: '#3b4260', roughness: 0.45, metalness: 0.6 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#23283c', roughness: 0.6, metalness: 0.5 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#4a4f68', roughness: 0.9 });
  const cyan = new THREE.MeshBasicMaterial({ color: '#3fe7ff' });
  const violet = new THREE.MeshBasicMaterial({ color: '#b06bff' });

  // railing behind the fight zone
  const posts = [];
  for (let x = -14; x <= 14; x += 1.6) posts.push({ p: [x, 0.55, -3.5], s: [0.1, 1.1, 0.1] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), metal, posts));
  for (const [y, h] of [[1.1, 0.08], [0.6, 0.05]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(28.4, h, 0.08), metal);
    r.position.set(0, y, -3.5);
    g.add(r);
  }
  const curb = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.22, 0.5), darkMetal);
  curb.position.set(0, 0.11, -3.55);
  g.add(curb);
  const lightBars = [];
  for (let x = -12; x <= 12; x += 4) lightBars.push({ p: [x, 0.13, -3.28], s: [1.6, 0.06, 0.05] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), cyan, lightBars));
  const pylons = [];
  for (const x of [-7.6, 7.6]) pylons.push({ p: [x, 0.7, -3.5], s: [0.22, 1.4, 0.22] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), darkMetal, pylons));
  const pylonGlow = [];
  for (const x of [-7.6, 7.6]) pylonGlow.push({ p: [x, 0.8, -3.38], s: [0.08, 0.9, 0.02] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), cyan, pylonGlow));

  // stairwell hut (left back) with door lamp and dish
  const hut = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 3), concrete);
  body.position.y = 1.5;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.06), darkMetal);
  door.position.set(0.6, 1.05, 1.52);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#ffe0a0' }));
  lamp.position.set(0.6, 2.35, 1.58);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), metal);
  dish.position.set(-0.8, 3.6, 0);
  dish.rotation.set(-1.1, 0.5, 0);
  const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), metal);
  dishPole.position.set(-0.8, 3.2, 0);
  hut.add(body, door, lamp, dish, dishPole);
  hut.position.set(-10.5, 0, -6.2);
  hut.rotation.y = 0.25;
  g.add(hut);

  // AC units and water tank (right back)
  const ac = [];
  for (const [x, z] of [[8.6, -4.8], [10.2, -5.2], [9.4, -6.6]]) ac.push({ p: [x, 0.5, z], s: [1.3, 1.0, 1.0] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), concrete, ac));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 16), darkMetal);
  tank.position.set(13.5, 2.6, -8.5);
  g.add(tank);
  const legs = [];
  for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) legs.push({ p: [13.5 + dx, 0.7, -8.5 + dz], s: [0.12, 1.4, 0.12] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), metal, legs));
  // overhead truss (far right, out of the fight zone)
  const truss = new THREE.Group();
  for (const z of [-1.5, -5]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.6, 0.25), darkMetal);
    p.position.set(0, 2.3, z);
    truss.add(p);
  }
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 4.2), darkMetal);
  tb.position.set(0, 4.5, -3.25);
  truss.add(tb);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 3.4), cyan);
  tl.position.set(-0.22, 4.3, -3.25);
  truss.add(tl);
  truss.position.set(11.5, 0, 0);
  g.add(truss);
  // floor hazard stripes at the edges (decor)
  const stripe = [];
  for (let i = 0; i < 6; i++) stripe.push({ p: [-14 + i * 0.7, 0.005, 6.2], s: [0.35, 0.01, 1.4], r: [0, 0.6, 0] });
  for (let i = 0; i < 6; i++) stripe.push({ p: [10.5 + i * 0.7, 0.005, 6.2], s: [0.35, 0.01, 1.4], r: [0, 0.6, 0] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), violet, stripe));

  const update = (dt, t) => {
    for (let i = 0; i < signs.length; i++) {
      const flick = Math.sin(t * (1.3 + i * 0.4)) > 0.97 ? 0.55 : 1;
      signs[i].material.opacity = flick;
    }
  };
  return {
    group: g,
    update,
    env: {
      fog: ['#151a3a', 28, 110],
      hemi: ['#7b8ad8', '#24163a', 1.05],
      key: ['#dbe6ff', 2.1, [-6, 9, 8]],
      rim: ['#c36bff', 2.2, [7, 5, -7]],
      exposure: 1.05,
    },
  };
}

/**
 * Merge static, untextured, opaque meshes that share a material into one mesh
 * per material (fewer draw calls). Instanced, textured, transparent,
 * vertex-coloured and animated meshes are left untouched.
 */
function mergeStatic(group, keep) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || keep.has(o)) return;
    const m = o.material;
    if (Array.isArray(m) || m.map || m.transparent || m.vertexColors || o.geometry.attributes.color) return;
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m).push(o);
  });
  let removed = 0;
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((o) => {
      let g = o.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.applyMatrix4(o.matrixWorld);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.receiveShadow = meshes.some((o) => o.receiveShadow);
    mesh.castShadow = meshes.some((o) => o.castShadow);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    for (const o of meshes) {
      o.removeFromParent();
      o.geometry.dispose();
    }
    removed += meshes.length - 1;
  }
  return removed;
}

export function buildArena(id, quality) {
  const a = id === 'rooftop' ? buildRooftop(quality) : buildTemple(quality);
  a.id = id;
  a.mergedMeshes = mergeStatic(a.group, a.keep || new Set());
  a.dispose = () => disposeTree(a.group);
  return a;
}
