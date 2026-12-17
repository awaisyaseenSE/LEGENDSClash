// Runtime-generated canvas textures (no external image assets).
import * as THREE from 'three';
import { createRng } from '../game/rng.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

/** Stone floor tiles. */
export function tileTexture({ base = '#b88f74', line = '#7d5a48', vary = 18, seed = 3, w = 512, h = 512, cols = 4, rows = 4, glowLine = null, speck = true }) {
  const [c, g] = canvas(w, h);
  const rng = createRng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? cw / 2 : 0;
    for (let i = -1; i < cols + 1; i++) {
      const x = i * cw + off;
      const v = rng.range(-vary, vary);
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 235 : 0},${v > 0 ? 210 : 0},${Math.abs(v) / 160})`;
      g.fillRect(x + 2, r * rh + 2, cw - 4, rh - 4);
      // subtle gradient sheen
      const grd = g.createLinearGradient(x, r * rh, x + cw, r * rh + rh);
      grd.addColorStop(0, 'rgba(255,255,255,0.05)');
      grd.addColorStop(1, 'rgba(0,0,0,0.07)');
      g.fillStyle = grd;
      g.fillRect(x + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  g.strokeStyle = line;
  g.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    g.beginPath();
    g.moveTo(0, r * rh);
    g.lineTo(w, r * rh);
    g.stroke();
    const off = r % 2 ? cw / 2 : 0;
    for (let i = 0; i <= cols; i++) {
      g.beginPath();
      g.moveTo(i * cw + off, r * rh);
      g.lineTo(i * cw + off, r * rh + rh);
      g.stroke();
    }
  }
  if (speck) {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(0,0,0,${rng.range(0.02, 0.08)})`;
      g.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  }
  if (glowLine) {
    g.strokeStyle = glowLine;
    g.lineWidth = 2;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.moveTo(0, h * 0.5);
    g.lineTo(w, h * 0.5);
    g.stroke();
    g.globalAlpha = 1;
  }
  return tex(c, { repeat: [1, 1] });
}

/** Lit-window facade for skyline buildings. */
export function windowTexture({ seed = 7, lit = ['#ffd27a', '#7ee8ff', '#c79bff'], base = '#0b1022', density = 0.32 }) {
  const [c, g] = canvas(128, 256);
  const rng = createRng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 250; y += 12) {
    for (let x = 6; x < 122; x += 10) {
      if (rng.chance(density)) {
        g.fillStyle = rng.pick(lit);
        g.globalAlpha = rng.range(0.35, 0.95);
        g.fillRect(x, y, 6, 7);
      }
    }
  }
  g.globalAlpha = 1;
  return tex(c);
}

/** Abstract, non-brand neon sign. */
export function neonSignTexture(kind, color, accent) {
  const [c, g] = canvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(8,10,30,0.85)';
  g.fillRect(8, 8, 240, 240);
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.lineWidth = 10;
  g.strokeRect(18, 18, 220, 220);
  g.lineWidth = 12;
  g.beginPath();
  if (kind === 'tri') {
    g.moveTo(128, 50);
    g.lineTo(210, 200);
    g.lineTo(46, 200);
    g.closePath();
    g.stroke();
    g.strokeStyle = accent;
    g.beginPath();
    g.moveTo(128, 100);
    g.lineTo(170, 176);
    g.lineTo(86, 176);
    g.closePath();
  } else if (kind === 'chev') {
    for (let i = 0; i < 3; i++) {
      g.moveTo(60, 60 + i * 50);
      g.lineTo(128, 100 + i * 50);
      g.lineTo(196, 60 + i * 50);
    }
  } else if (kind === 'ring') {
    g.arc(128, 128, 70, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = accent;
    g.beginPath();
    g.moveTo(80, 128);
    g.lineTo(176, 128);
  } else {
    g.moveTo(60, 190);
    g.lineTo(110, 60);
    g.lineTo(150, 150);
    g.lineTo(196, 70);
  }
  g.stroke();
  return tex(c);
}

/** Soft round sprite (dust/glow). */
export function softDot(color = '#ffffff') {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, color);
  grd.addColorStop(0.35, color);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.globalAlpha = 1;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}

/** Star-shaped impact burst. */
export function starBurst() {
  const [c, g] = canvas(128, 128);
  g.translate(64, 64);
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 60);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  const n = 10;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? (i % 4 === 0 ? 62 : 46) : 12;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  return tex(c);
}

/** Horizontal gradient strip used for streaks/arcs (alpha fades along u). */
export function streakTexture() {
  const [c, g] = canvas(128, 16);
  const grd = g.createLinearGradient(0, 0, 128, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.7)');
  grd.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 16);
  const v = g.createLinearGradient(0, 0, 0, 16);
  v.addColorStop(0, 'rgba(0,0,0,1)');
  v.addColorStop(0.5, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 16);
  return tex(c);
}
