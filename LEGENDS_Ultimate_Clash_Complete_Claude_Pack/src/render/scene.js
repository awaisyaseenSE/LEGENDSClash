// One WebGLRenderer, one scene, cached arenas. Handles camera framing for
// the selection showcase and the side-view battle, quality tiers, thumbnails,
// and WebGL context loss.
import * as THREE from 'three';
import { buildArena } from './arena.js';
import { Effects } from './effects.js';

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

const QUALITY = {
  low: { dpr: 1, shadows: false, particles: 0.45 },
  auto: { dpr: null, shadows: null, particles: 1 },
  high: { dpr: 2, shadows: true, particles: 1 },
};

export class Stage {
  constructor(canvas, { quality = 'auto', mobile = false, onContextLost, onContextRestored } = {}) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', alpha: false, stencil: false });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x000000, 30, 100);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 220);
    this.camera.position.set(0, 1.5, 9);
    this.camPos = new THREE.Vector3(0, 1.5, 9);
    this.camLook = new THREE.Vector3(0, 1, 0);
    this.shakeAmt = 0;
    this.shakeT = 0;
    // lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.key = new THREE.DirectionalLight(0xffffff, 2);
    this.key.castShadow = false;
    this.key.shadow.mapSize.set(1024, 1024);
    const sc = this.key.shadow.camera;
    sc.left = -8;
    sc.right = 8;
    sc.top = 6;
    sc.bottom = -2;
    sc.near = 1;
    sc.far = 40;
    this.key.shadow.bias = -0.0008;
    this.key.shadow.normalBias = 0.02;
    this.rim = new THREE.DirectionalLight(0xffffff, 1);
    this.scene.add(this.hemi, this.key, this.key.target, this.rim);
    this.arenaRoot = new THREE.Group();
    this.fighterRoot = new THREE.Group();
    this.showcaseRoot = new THREE.Group();
    this.scene.add(this.arenaRoot, this.fighterRoot, this.showcaseRoot);
    this.arenas = {};
    this.arena = null;
    this.mode = 'showcase';
    this.quality = quality;
    this.effects = new Effects(this.scene);
    this.buildPedestal();
    this.focus = null; // { cx, cy, w, h } in CSS px: region to centre the subject in
    this.adaptive = { acc: 0, frames: 0, dprScale: 1, downgraded: 0 };
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      onContextLost && onContextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.applyQuality();
      onContextRestored && onContextRestored();
    });
    this.applyQuality();
    this.resize();
  }

  buildPedestal() {
    const g = this.showcaseRoot;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 40), new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.5, metalness: 0.5 }));
    base.position.y = -0.08;
    base.receiveShadow = false;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.025, 8, 64), new THREE.MeshStandardMaterial({ color: 0xe9b85d, roughness: 0.3, metalness: 0.9, emissive: 0x6a4a10, emissiveIntensity: 0.6 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    const glow = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9b85d, transparent: true, opacity: 0.12, depthWrite: false }));
    glow.position.y = 0.01;
    g.add(base, ring, glow);
    this.pedestal = g;
  }

  get dprCap() {
    const q = QUALITY[this.quality] || QUALITY.auto;
    const base = q.dpr ?? (this.mobile ? 1.5 : 2);
    return Math.max(0.75, base * this.adaptive.dprScale);
  }

  get shadowsOn() {
    const q = QUALITY[this.quality] || QUALITY.auto;
    const on = q.shadows ?? !this.mobile;
    return on && this.adaptive.downgraded < 2;
  }

  setQuality(q) {
    this.quality = QUALITY[q] ? q : 'auto';
    this.adaptive.dprScale = 1;
    this.adaptive.downgraded = 0;
    this.applyQuality();
    this.resize();
  }

  applyQuality() {
    const r = this.renderer;
    const shadows = this.shadowsOn;
    r.shadowMap.enabled = shadows;
    this.key.castShadow = shadows;
    r.shadowMap.needsUpdate = true;
    const q = QUALITY[this.quality] || QUALITY.auto;
    this.effects.setParticleScale(q.particles * (this.adaptive.downgraded ? 0.6 : 1));
    this.scene.traverse((o) => {
      if (o.material && o.material.needsUpdate !== undefined) o.material.needsUpdate = true;
    });
  }

  /** Called every frame with frame time; reduces DPR/shadows on sustained poor FPS (Auto only). */
  adapt(frameMs) {
    if (this.quality !== 'auto') return;
    const a = this.adaptive;
    a.acc += frameMs;
    a.frames++;
    if (a.acc < 3000) return;
    const avg = a.acc / a.frames;
    a.acc = 0;
    a.frames = 0;
    if (avg > 26 && a.downgraded < 3) {
      a.downgraded++;
      if (a.downgraded === 1) a.dprScale = 0.8;
      if (a.downgraded === 3) a.dprScale = 0.65;
      this.applyQuality();
      this.resize();
      console.info(`[quality] avg frame ${avg.toFixed(1)}ms -> downgrade step ${a.downgraded}`);
    }
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.w = w;
    this.h = h;
  }

  setArena(id) {
    if (this.arena && this.arena.id === id) return this.arena;
    if (!this.arenas[id]) {
      this.arenas[id] = buildArena(id, this.quality);
      this.arenaRoot.add(this.arenas[id].group);
    }
    for (const k in this.arenas) this.arenas[k].group.visible = k === id;
    this.arena = this.arenas[id];
    const env = this.arena.env;
    this.scene.fog.color.set(env.fog[0]);
    this.scene.fog.near = env.fog[1];
    this.scene.fog.far = env.fog[2];
    this.hemi.color.set(env.hemi[0]);
    this.hemi.groundColor.set(env.hemi[1]);
    this.hemi.intensity = env.hemi[2];
    this.key.color.set(env.key[0]);
    this.key.intensity = env.key[1];
    this.key.position.set(...env.key[2]);
    this.rim.color.set(env.rim[0]);
    this.rim.intensity = env.rim[1];
    this.rim.position.set(...env.rim[2]);
    this.renderer.toneMappingExposure = env.exposure;
    this.renderer.shadowMap.needsUpdate = true;
    return this.arena;
  }

  setMode(mode) {
    this.mode = mode;
    this.showcaseRoot.visible = mode === 'showcase';
    this.effects.clear();
    this.shakeAmt = 0;
  }

  shake(amount) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  /** Centre the subject inside a CSS-pixel rect of the canvas. */
  setFocus(rect) {
    this.focus = rect;
  }

  applyFocus() {
    const cam = this.camera;
    const f = this.focus;
    if (!f) {
      cam.clearViewOffset();
      return 1;
    }
    const W = this.w;
    const H = this.h;
    cam.setViewOffset(W, H, W / 2 - f.cx, H / 2 - f.cy, W, H);
    return f;
  }

  /** Distance so that a box of worldW x worldH fits inside the focus rect. */
  fitDistance(worldW, worldH) {
    const cam = this.camera;
    const f = this.focus || { w: this.w, h: this.h };
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const tanV = Math.tan(vfov / 2);
    const aspect = this.w / this.h;
    const tanH = tanV * aspect;
    const dV = (worldH / 2) / (tanV * (f.h / this.h));
    const dH = (worldW / 2) / (tanH * (f.w / this.w));
    return Math.max(dV, dH);
  }

  frameShowcase(time, dt) {
    this.applyFocus();
    const d = Math.min(14, Math.max(3.2, this.fitDistance(2.0, 2.35)));
    const sway = Math.sin(time * 0.25) * 0.35;
    this.camPos.set(sway, 1.2 + d * 0.06, d);
    this.camLook.set(0, 1.0, 0);
    this.camera.position.lerp(this.camPos, 1 - Math.exp(-6 * dt));
    this.camera.lookAt(this.camLook);
  }

  frameBattle(x0, x1, dt, { extraWidth = 0, snap = false, time = 0, reduced = false } = {}) {
    this.applyFocus();
    const mid = Math.max(-2.6, Math.min(2.6, (x0 + x1) / 2));
    const span = Math.abs(x1 - x0);
    const W = Math.max(6.0, span + 3.4) + extraWidth;
    const d = Math.min(19, Math.max(5, this.fitDistance(W, 3.0)));
    this.camPos.set(mid, 1.35 + d * 0.06, d);
    const k = snap ? 1 : 1 - Math.exp(-4 * dt);
    this.camera.position.lerp(this.camPos, k);
    this.camLook.set(this.camera.position.x, 1.0, 0);
    // shake (decays); reduced motion keeps it minimal
    if (this.shakeAmt > 0.001) {
      const a = reduced ? this.shakeAmt * 0.15 : this.shakeAmt;
      this.camera.position.x += (Math.sin(time * 91) + Math.sin(time * 57)) * 0.5 * a;
      this.camera.position.y += Math.sin(time * 73) * 0.5 * a;
      this.shakeAmt *= Math.exp(-14 * dt);
    }
    this.camera.lookAt(this.camLook);
  }

  update(dt, time) {
    if (this.arena) this.arena.update(dt, time);
    this.effects.update(dt);
  }

  render() {
    if (this.lost) return;
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  stats() {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : 0 };
  }

  /**
   * Render an off-screen thumbnail by drawing a scissored region of the
   * canvas into a 2D canvas right after rendering (same task, so the
   * drawing buffer is still valid). Returns a data URL.
   */
  snapshot(cam, w, h, setup, teardown) {
    const r = this.renderer;
    const dpr = r.getPixelRatio();
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    const prevFog = this.scene.fog;
    setup && setup();
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    r.setScissorTest(true);
    r.setScissor(0, 0, w, h);
    r.setViewport(0, 0, w, h);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, cam);
    const out = document.createElement('canvas');
    out.width = pw;
    out.height = ph;
    const ctx = out.getContext('2d');
    const ch = r.domElement.height;
    ctx.drawImage(r.domElement, 0, ch - ph, pw, ph, 0, 0, pw, ph);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
    this.scene.fog = prevFog;
    teardown && teardown();
    return out.toDataURL('image/png');
  }

  dispose() {
    for (const k in this.arenas) this.arenas[k].dispose();
    this.effects.dispose();
    this.renderer.dispose();
  }
}
