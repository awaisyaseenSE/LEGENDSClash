// Data-driven definitions for the ten original fighters.
// UI stats are ratings; combat.js derives actual numbers from them plus the
// per-move overrides below. All times in milliseconds, distances in world units.

export const BASE_MOVES = {
  // height: which hurt reaction plays (high = head snap, mid = body fold). knockdown: target falls.
  punch: { startup: 110, active: 100, recovery: 240, damage: 7, reach: 1.0, hitstun: 230, blockstun: 140, pushback: 0.12, meter: 12, height: 'high' },
  punch2: { startup: 92, active: 90, recovery: 260, damage: 7, reach: 1.05, hitstun: 260, blockstun: 150, pushback: 0.12, meter: 10, height: 'high', path: [{ from: 0, to: 90, dist: 0.18 }] },
  punch3: { startup: 140, active: 110, recovery: 430, damage: 10, reach: 1.1, hitstun: 400, blockstun: 210, pushback: 0.55, meter: 14, height: 'high', knockdown: true, path: [{ from: 20, to: 140, dist: 0.26 }] },
  kick: { startup: 200, active: 120, recovery: 350, damage: 11, reach: 1.4, hitstun: 320, blockstun: 180, pushback: 0.2, meter: 18, height: 'mid' },
  kick2: { startup: 175, active: 120, recovery: 460, damage: 12, reach: 1.5, hitstun: 400, blockstun: 220, pushback: 0.6, meter: 16, height: 'high', knockdown: true, path: [{ from: 30, to: 170, dist: 0.18 }] },
  pkick: { startup: 150, active: 110, recovery: 430, damage: 11, reach: 1.3, hitstun: 400, blockstun: 210, pushback: 0.55, meter: 14, height: 'mid', knockdown: true, path: [{ from: 20, to: 150, dist: 0.24 }] },
  special: { startup: 320, active: 180, recovery: 650, damage: 20, reach: 1.5, hitstun: 480, blockstun: 240, pushback: 0.32, meter: 0, height: 'mid', knockdown: true },
};

export const MOVE_IDS = ['punch', 'punch2', 'punch3', 'kick', 'kick2', 'pkick', 'special'];

// Combo strings: after a move CONNECTS (hit or block), the next press continues the string.
// Max three moves per string; finishers (punch3, kick2, pkick) end it with a knockdown.
export const CHAINS = {
  punch: { punch: 'punch2', kick: 'pkick' },
  punch2: { punch: 'punch3', kick: 'pkick' },
  kick: { kick: 'kick2', punch: 'punch2' },
};
export const CHAIN_SCALE = [1, 0.88, 0.78]; // damage scaling for 1st/2nd/3rd hit of a string

export const BLOCK = { startup: 50, release: 80 };

// path: forward travel during a move [{ from, to, dist }] in move-time ms (negative dist = step back)
// hits: multi-hit timing offsets (ms from active start) with base damage each.
export const FIGHTERS = [
  {
    id: 'ryuzo', name: 'RYUZO', style: 'Karate', ai: { guard: 0, tempo: 1 },
    stats: { power: 84, speed: 77, defense: 73 },
    special: { name: 'Ember Palm', desc: 'Advancing palm strike wreathed in embers.' },
    palette: { primary: 0xb3202c, secondary: 0x16161c, accent: 0xf2f0ea, skin: 0xd59a6c, hair: 0x1a1414, glow: 0xff7a2a },
    body: { scale: 1.0, shoulders: 1.0, torso: 1.0, arms: 1.0, legs: 1.0, head: 1.0, waist: 1.0, pushHalf: 0.36 },
    motion: { stance: 'karate', bounce: 0.012, idleRate: 1.6, punch: 'straight', kick: 'front', victory: 'fistRaise', finP: 'uppercut', finK: 'round', pk: 'side' },
    moves: {
      kick: { reach: 1.45 },
      special: { type: 'palm', fx: 'ember', startup: 320, active: 180, recovery: 640, damage: 20, reach: 1.25, path: [{ from: 140, to: 420, dist: 1.1 }] },
    },
  },
  {
    id: 'titan', name: 'TITAN', style: 'Boxing', ai: { guard: 0.12, tempo: 1.1 },
    stats: { power: 94, speed: 57, defense: 84 },
    special: { name: 'Seismic Uppercut', desc: 'Crushing close-range uppercut that shakes the ground.' },
    palette: { primary: 0x15151a, secondary: 0xd9a63e, accent: 0x2a2a30, skin: 0x7a4a30, hair: 0x1a1210, glow: 0xffc24a },
    body: { scale: 1.08, shoulders: 1.3, torso: 1.28, arms: 1.32, legs: 1.18, head: 0.98, waist: 1.12, pushHalf: 0.42 },
    motion: { stance: 'boxer', bounce: 0.02, idleRate: 2.4, punch: 'hook', kick: 'push', victory: 'flex', finP: 'uppercut', finK: 'front', pk: 'knee' },
    moves: {
      punch: { damage: 8, reach: 1.02, startup: 96 },
      kick: { reach: 1.3, damage: 12 },
      special: { type: 'uppercut', fx: 'seismic', armor: true, startup: 340, active: 170, recovery: 680, damage: 24, reach: 1.05, pushback: 0.42, path: [{ from: 180, to: 360, dist: 0.4 }] },
    },
  },
  {
    id: 'shadow', name: 'SHADOW', style: 'Ninjutsu', ai: { guard: -0.08, tempo: 0.9 },
    stats: { power: 65, speed: 96, defense: 56 },
    special: { name: 'Violet Dash', desc: 'Blink-fast dash strike leaving a violet trail.' },
    palette: { primary: 0x17141f, secondary: 0x7b3fe4, accent: 0x3a3344, skin: 0xd9a27a, hair: 0x101014, glow: 0xa064ff },
    body: { scale: 0.97, shoulders: 0.92, torso: 0.9, arms: 0.9, legs: 0.95, head: 0.98, waist: 0.92, pushHalf: 0.33 },
    motion: { stance: 'ninja', bounce: 0.01, idleRate: 2.0, punch: 'jab', kick: 'side', victory: 'armsCrossed', finP: 'backfist', finK: 'round', pk: 'front' },
    moves: {
      punch: { damage: 7 },
      kick: { damage: 11.5, reach: 1.45 },
      special: { type: 'dash', fx: 'violet', startup: 240, active: 140, recovery: 600, damage: 19, reach: 0.95, path: [{ from: 110, to: 360, dist: 2.4 }] },
    },
  },
  {
    id: 'blaze', name: 'BLAZE', style: 'Muay Thai', ai: { guard: 0, tempo: 0.95 },
    stats: { power: 87, speed: 84, defense: 66 },
    special: { name: 'Phoenix Knee', desc: 'Leaping knee strike that bursts into flame.' },
    palette: { primary: 0xe0491f, secondary: 0xffb02e, accent: 0xf3efe6, skin: 0xc98a5e, hair: 0x231712, glow: 0xff8a1e },
    body: { scale: 1.0, shoulders: 1.02, torso: 0.98, arms: 1.0, legs: 1.0, head: 1.0, waist: 0.95, pushHalf: 0.35 },
    motion: { stance: 'muaythai', bounce: 0.016, idleRate: 2.2, punch: 'straight', kick: 'round', victory: 'glovesUp', finP: 'elbow', finK: 'round', pk: 'knee' },
    moves: {
      kick: { damage: 11.5, reach: 1.4, path: [{ from: 60, to: 200, dist: 0.1 }] },
      special: { type: 'knee', fx: 'phoenix', startup: 300, active: 160, recovery: 640, damage: 21, reach: 1.0, path: [{ from: 100, to: 400, dist: 1.5 }] },
    },
  },
  {
    id: 'cyberx', name: 'CYBER-X', style: 'Cyber Combat', ai: { guard: 0.1, tempo: 1.05 },
    stats: { power: 88, speed: 65, defense: 90 },
    special: { name: 'Pulse Wave', desc: 'Short-range cyan energy burst from both palms.' },
    palette: { primary: 0xb9c6d6, secondary: 0x2b4a8a, accent: 0x1c2230, skin: 0x8a9aae, hair: 0x2b4a8a, glow: 0x39e6ff },
    body: { scale: 1.04, shoulders: 1.1, torso: 1.05, arms: 1.05, legs: 1.05, head: 0.96, waist: 0.95, pushHalf: 0.38 },
    motion: { stance: 'cyber', bounce: 0.006, idleRate: 1.2, punch: 'straight', kick: 'side', victory: 'salute', finP: 'hammer', finK: 'side', pk: 'side' },
    moves: {
      special: { type: 'burst', fx: 'pulse', startup: 360, active: 200, recovery: 640, damage: 18, reach: 1.95, pushback: 0.38 },
    },
  },
  {
    id: 'luna', name: 'LUNA', style: 'Kung Fu', ai: { guard: 0.02, tempo: 0.95 },
    stats: { power: 72, speed: 91, defense: 69 },
    special: { name: 'Jade Spiral', desc: 'Two rapid spiralling palm strikes.' },
    palette: { primary: 0x1f8a63, secondary: 0xf1efe8, accent: 0xd8b25a, skin: 0xe3b48f, hair: 0x15121a, glow: 0x4cf0a8 },
    body: { scale: 0.93, shoulders: 0.86, torso: 0.86, arms: 0.85, legs: 0.92, head: 0.97, waist: 0.82, female: true, pushHalf: 0.32 },
    motion: { stance: 'kungfu', bounce: 0.012, idleRate: 1.5, punch: 'palm', kick: 'round', victory: 'bow', finP: 'palm', finK: 'axe', pk: 'front' },
    moves: {
      punch: { damage: 7, reach: 1.05 },
      special: { type: 'spiral', fx: 'jade', startup: 260, active: 260, recovery: 600, reach: 1.15, hits: [{ at: 0, damage: 11 }, { at: 140, damage: 10 }], path: [{ from: 150, to: 460, dist: 0.7 }] },
    },
  },
  {
    id: 'brutus', name: 'BRUTUS', style: 'Wrestling', ai: { guard: 0.15, tempo: 1.15 },
    stats: { power: 96, speed: 46, defense: 91 },
    special: { name: 'Boulder Slam', desc: 'Overhead double-fist ground slam with a shockwave.' },
    palette: { primary: 0x8a3524, secondary: 0x8c96a3, accent: 0x2a1c18, skin: 0xe2ab8a, hair: 0x2b1a12, glow: 0xffb26b },
    body: { scale: 1.1, shoulders: 1.38, torso: 1.42, arms: 1.38, legs: 1.25, head: 1.02, waist: 1.3, pushHalf: 0.44 },
    motion: { stance: 'wrestler', bounce: 0.014, idleRate: 1.3, punch: 'hook', kick: 'stomp', victory: 'flex', finP: 'hammer', finK: 'front', pk: 'knee' },
    moves: {
      punch: { damage: 8, reach: 0.95 },
      kick: { reach: 1.3, damage: 12 },
      special: { type: 'slam', fx: 'boulder', armor: true, startup: 440, active: 160, recovery: 720, damage: 25, reach: 1.35, pushback: 0.4, path: [{ from: 0, to: 300, dist: 0.3 }], fixedTiming: true },
    },
  },
  {
    id: 'ghost', name: 'GHOST', style: 'Street Combat', ai: { guard: -0.02, tempo: 0.95 },
    stats: { power: 81, speed: 87, defense: 67 },
    special: { name: 'Mirage Rush', desc: 'Feint backstep, then a phantom rushing punch.' },
    palette: { primary: 0x6b6f78, secondary: 0xb3202e, accent: 0x15151a, skin: 0xd8a682, hair: 0xd9dde4, glow: 0xff4a5a },
    body: { scale: 1.0, shoulders: 1.0, torso: 0.96, arms: 0.98, legs: 0.98, head: 1.0, waist: 0.95, pushHalf: 0.35 },
    motion: { stance: 'street', bounce: 0.018, idleRate: 2.1, punch: 'straight', kick: 'round', victory: 'point', finP: 'hook', finK: 'round', pk: 'front' },
    moves: {
      special: { type: 'rush', fx: 'mirage', startup: 360, active: 150, recovery: 620, damage: 19, reach: 1.05, path: [{ from: 0, to: 140, dist: -0.35 }, { from: 140, to: 430, dist: 2.0 }] },
    },
  },
  {
    id: 'storm', name: 'STORM', style: 'Taekwondo', ai: { guard: -0.05, tempo: 0.95 },
    stats: { power: 77, speed: 92, defense: 64 },
    special: { name: 'Thunder Heel', desc: 'Long spinning heel kick crackling with lightning.' },
    palette: { primary: 0xf2f3f7, secondary: 0x1f4fc7, accent: 0x15151a, skin: 0xe0ae88, hair: 0x121218, glow: 0x7ad6ff },
    body: { scale: 0.96, shoulders: 0.88, torso: 0.88, arms: 0.86, legs: 1.0, head: 0.97, waist: 0.84, female: true, pushHalf: 0.33 },
    motion: { stance: 'tkd', bounce: 0.022, idleRate: 2.6, punch: 'jab', kick: 'high', victory: 'kickPose', finP: 'backfist', finK: 'axe', pk: 'side' },
    moves: {
      punch: { damage: 6.5 },
      kick: { reach: 1.5, damage: 10.5 },
      special: { type: 'spin', fx: 'thunder', startup: 320, active: 200, recovery: 640, damage: 19, reach: 1.85, path: [{ from: 150, to: 360, dist: 0.3 }] },
    },
  },
  {
    id: 'overlord', name: 'OVERLORD', style: 'Power Combat', ai: { guard: 0.1, tempo: 1.05 },
    stats: { power: 91, speed: 69, defense: 83 },
    special: { name: 'Eclipse Burst', desc: 'Charged two-hand strike of violet eclipse energy.' },
    palette: { primary: 0x24232b, secondary: 0xd2a84a, accent: 0x6a2bd9, skin: 0xc9a089, hair: 0x15131a, glow: 0xb066ff },
    body: { scale: 1.07, shoulders: 1.22, torso: 1.12, arms: 1.1, legs: 1.08, head: 0.98, waist: 1.0, pushHalf: 0.4 },
    motion: { stance: 'power', bounce: 0.008, idleRate: 1.1, punch: 'straight', kick: 'push', victory: 'armsCrossed', finP: 'hook', finK: 'side', pk: 'knee' },
    moves: {
      special: { type: 'charge', fx: 'eclipse', armor: true, startup: 480, active: 180, recovery: 620, damage: 24, reach: 1.5, pushback: 0.4, path: [{ from: 380, to: 520, dist: 0.5 }], fixedTiming: true },
    },
  },
];

export const FIGHTER_BY_ID = Object.fromEntries(FIGHTERS.map((f) => [f.id, f]));

export function getFighter(id) {
  return FIGHTER_BY_ID[id] || FIGHTERS[0];
}
