// Pure combat simulation: fighter state machine, movement, pushboxes,
// hit/hurt detection, guard, meter. No rendering, no DOM, no wall-clock.
import { BASE_MOVES, BLOCK, MOVE_IDS, CHAINS, CHAIN_SCALE } from '../config/fighters.js';

export const STEP_MS = 1000 / 60;
export const ARENA_BOUNDS = { min: -4.6, max: 4.6 };
export const HURT_HALF = 0.3;
export const BUFFER_MS = 100;
export const METER_MAX = 100;
export const METER_BLOCK = 8;
export const METER_PASSIVE_PER_SEC = 1;
export const SPECIAL_MIN = 16;
export const SPECIAL_MAX = 25;
export const HITSTOP = { hit: 70, block: 45, special: 110, finisher: 95 };
export const CHAIN_DELAY = 40; // ms after contact before the next string move may start
export const DOWN_MS = 820; // fall + lie on the ground after a knockdown (invulnerable)
export const GETUP_MS = 420; // getting back up (invulnerable)
export const DASH = { window: 260, fwdMs: 230, fwdDist: 1.05, backMs: 260, backDist: 0.85, attackCancel: 90 };
export const INVULNERABLE = new Set(['ko', 'down', 'getup']);

export const NEUTRAL_INPUT = Object.freeze({ left: false, right: false, block: false, punch: false, kick: false, special: false });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const norm = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

const derivedCache = new WeakMap();

/** Derive concrete combat numbers from a fighter definition (cached). */
export function deriveFighter(def) {
  const cached = derivedCache.get(def);
  if (cached) return cached;
  const { power, speed, defense } = def.stats;
  const damageMult = 0.85 + norm(power, 60, 96) * 0.31; // 0.85 - 1.16
  const takenMult = 1.12 - norm(defense, 56, 91) * 0.24; // 1.12 - 0.88
  const guardChip = 0.28 - norm(defense, 56, 91) * 0.13; // 0.28 - 0.15
  const walkSpeed = 2.2 + norm(speed, 46, 96) * 1.1; // 2.2 - 3.3 units/s
  const timing = 1.06 - norm(speed, 46, 96) * 0.12; // 1.06 - 0.94
  const moves = {};
  for (const id of MOVE_IDS) {
    const o = (def.moves && def.moves[id]) || {};
    const m = { ...BASE_MOVES[id], ...o, id };
    const tm = o.fixedTiming ? 1 : timing;
    m.startup = Math.round(m.startup * tm);
    m.active = Math.round(m.active * tm);
    m.recovery = Math.round(m.recovery * tm);
    m.total = m.startup + m.active + m.recovery;
    const hits = (o.hits || [{ at: 0, damage: m.damage }]).map((h) => ({ at: Math.round(h.at * tm), damage: h.damage * damageMult }));
    if (id === 'special') {
      const sum = hits.reduce((s, h) => s + h.damage, 0);
      const scale = sum > SPECIAL_MAX ? SPECIAL_MAX / sum : sum < SPECIAL_MIN ? SPECIAL_MIN / sum : 1;
      hits.forEach((h) => (h.damage *= scale));
    }
    m.hits = hits;
    m.reach += ((def.body && def.body.pushHalf) || 0.36) - 0.36; // bigger bodies reach a little farther
    m.path = (o.path || BASE_MOVES[id].path || []).map((p) => ({ from: p.from * tm, to: p.to * tm, dist: p.dist }));
    moves[id] = m;
  }
  const d = {
    damageMult, takenMult, guardChip, walkSpeed, backSpeed: walkSpeed * 0.8, timing, moves,
    pushHalf: (def.body && def.body.pushHalf) || 0.36,
  };
  derivedCache.set(def, d);
  return d;
}

export function createFighter(def, side, x, hp = 100) {
  return {
    def, d: deriveFighter(def), side,
    x, prevX: x, facing: side === 0 ? 1 : -1,
    hp, maxHp: hp, meter: 0,
    state: 'idle', t: 0, dur: 0, move: null, buffer: null,
    walkDir: 0, push: 0, pushDir: 0,
    lastHitAt: -1, lastBlockAt: -1,
    age: 0, prevDir: 0, tapDir: 0, tapAt: -1e9, dashDir: 0,
    combo: 0, hurtKind: 'high',
  };
}

/** True when the fighter is free to act (idle / walking). */
export function isFree(f) {
  return f.state === 'idle' || f.state === 'walk';
}

export function isGuarding(f) {
  return (f.state === 'block' && f.t >= BLOCK.startup) || f.state === 'blockstun';
}

export function movePhase(f) {
  if (f.state !== 'attack' || !f.move) return null;
  const m = f.move.m;
  if (f.t < m.startup) return 'startup';
  if (f.t < m.startup + m.active) return 'active';
  return 'recovery';
}

function startMove(f, id, events, depth = 0) {
  const m = f.d.moves[id];
  f.state = 'attack';
  f.t = 0;
  f.walkDir = 0;
  f.move = { id, m, hitIdx: 0, landed: false, blocked: false, whiffReported: false, depth, contactT: -1 };
  if (id === 'special') {
    f.meter = 0; // consumed exactly once, on acceptance
    events.push({ type: 'special', side: f.side, fx: m.fx, specialType: m.type });
  } else {
    events.push({ type: 'attack', side: f.side, move: id, depth });
  }
}

/** Next move in a string if the buffered press continues one (only after contact). */
function chainTarget(f) {
  const mv = f.move;
  if (!f.buffer || !mv || mv.contactT < 0) return null;
  if (f.t < mv.contactT + CHAIN_DELAY) return null;
  if (f.t > mv.m.total - mv.m.recovery * 0.2) return null;
  const action = f.buffer.action;
  if (action === 'special') return mv.id !== 'special' && f.meter >= METER_MAX ? 'special' : null; // special cancel
  if (mv.depth >= 2) return null;
  const next = CHAINS[mv.id] && CHAINS[mv.id][action];
  return next || null;
}

function setState(f, state, dur = 0) {
  f.state = state;
  f.t = 0;
  f.dur = dur;
  if (state !== 'attack') f.move = null;
}

/** Process one fighter's input and timers for one fixed step. */
function stepFighter(f, input, dt, events, controlEnabled) {
  // Input buffer: latest press, special > kick > punch on the same step.
  if (f.buffer) {
    f.buffer.age += dt;
    if (f.buffer.age > BUFFER_MS) f.buffer = null;
  }
  if (controlEnabled) {
    let press = null;
    if (input.special) {
      if (f.meter >= METER_MAX) press = 'special';
      else events.push({ type: 'special-denied', side: f.side });
    }
    if (!press && input.kick) press = 'kick';
    if (!press && input.punch) press = 'punch';
    if (press) f.buffer = { action: press, age: 0 };
  } else {
    f.buffer = null;
  }

  // Double-tap detection (press edges of left/right) for dash / backdash.
  f.age += dt;
  const dirNow = controlEnabled ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
  let dashReq = 0;
  if (dirNow !== 0 && dirNow !== f.prevDir) {
    if (f.tapDir === dirNow && f.age - f.tapAt <= DASH.window) {
      dashReq = dirNow;
      f.tapDir = 0;
      f.tapAt = -1e9;
    } else {
      f.tapDir = dirNow;
      f.tapAt = f.age;
    }
  }
  f.prevDir = dirNow;

  f.t += dt;
  switch (f.state) {
    case 'ko':
    case 'victory':
      return;
    case 'down':
      if (f.t >= 360 && f.t - dt < 360) events.push({ type: 'land', side: f.side, x: f.x });
      if (f.t >= DOWN_MS) setState(f, 'getup');
      return;
    case 'getup':
      if (f.t >= GETUP_MS) {
        setState(f, 'idle');
        f.combo = 0;
        break;
      }
      return;
    case 'dash': {
      const fwd = f.dashDir > 0;
      const dur = fwd ? DASH.fwdMs : DASH.backMs;
      const dist = (fwd ? DASH.fwdDist : DASH.backDist) * f.dashDir;
      const e = (k) => 1 - (1 - Math.min(1, k)) * (1 - Math.min(1, k));
      f.x += f.facing * dist * (e(f.t / dur) - e((f.t - dt) / dur));
      if (fwd && f.buffer && f.t >= DASH.attackCancel && f.buffer.action !== 'special') {
        const a = f.buffer.action;
        f.buffer = null;
        startMove(f, a, events);
        return;
      }
      if (f.t >= dur) setState(f, 'idle');
      else return;
      break;
    }
    case 'hitstun':
      if (f.t >= f.dur) {
        setState(f, 'idle');
        f.combo = 0;
      }
      break;
    case 'blockstun':
      if (f.t >= f.dur) {
        if (controlEnabled && input.block) {
          setState(f, 'block');
          f.t = BLOCK.startup; // already guarding
        } else setState(f, 'blockEnd');
      }
      break;
    case 'block':
      if (!controlEnabled || !input.block) setState(f, 'blockEnd');
      return;
    case 'blockEnd':
      if (f.t >= BLOCK.release) setState(f, 'idle');
      break;
    case 'attack': {
      const next = chainTarget(f);
      if (next) {
        const depth = next === 'special' ? f.move.depth : f.move.depth + 1;
        f.buffer = null;
        startMove(f, next, events, depth);
        return;
      }
      const m = f.move.m;
      // Scripted travel (dashes, lunges, feints).
      for (const p of m.path) {
        const a = Math.max(p.from, f.t - dt);
        const b = Math.min(p.to, f.t);
        if (b > a) f.x += f.facing * p.dist * ((b - a) / (p.to - p.from));
      }
      const activeEnd = m.startup + m.active;
      if (!f.move.whiffReported && f.t >= activeEnd) {
        f.move.whiffReported = true;
        if (!f.move.landed && !f.move.blocked) events.push({ type: 'whiff', side: f.side, move: f.move.id });
      }
      if (f.t >= m.total) setState(f, 'idle');
      break;
    }
    default:
      break;
  }

  if (!isFree(f)) return;
  if (!controlEnabled) {
    f.state = 'idle';
    f.walkDir = 0;
    return;
  }
  if (f.buffer) {
    const action = f.buffer.action;
    f.buffer = null;
    if (action !== 'special' || f.meter >= METER_MAX) {
      startMove(f, action, events);
      return;
    }
  }
  if (input.block) {
    setState(f, 'block');
    f.walkDir = 0;
    return;
  }
  if (dashReq) {
    setState(f, 'dash');
    f.dashDir = dashReq === f.facing ? 1 : -1;
    f.walkDir = 0;
    events.push({ type: 'dash', side: f.side, dir: f.dashDir });
    return;
  }
  const dir = dirNow;
  if (dir !== 0) {
    const forward = dir === f.facing;
    f.x += dir * (forward ? f.d.walkSpeed : f.d.backSpeed) * (dt / 1000);
    if (f.state !== 'walk') f.t = 0;
    f.state = 'walk';
    f.walkDir = forward ? 1 : -1;
  } else {
    if (f.state !== 'idle') f.t = 0;
    f.state = 'idle';
    f.walkDir = 0;
  }
}

function clampX(f) {
  const lo = ARENA_BOUNDS.min + f.d.pushHalf * 0.5;
  const hi = ARENA_BOUNDS.max - f.d.pushHalf * 0.5;
  f.x = clamp(f.x, lo, hi);
}

/** Keep pushboxes apart and preserve left/right ordering (no passing through). */
export function separate(a, b, order) {
  clampX(a);
  clampX(b);
  const minSep = a.d.pushHalf + b.d.pushHalf;
  const dir = order || Math.sign(b.x - a.x) || a.facing; // +1 when b is to the right of a
  const gap = (b.x - a.x) * dir;
  if (gap < minSep) {
    const overlap = minSep - gap;
    a.x -= (dir * overlap) / 2;
    b.x += (dir * overlap) / 2;
    clampX(a);
    clampX(b);
    const gap2 = (b.x - a.x) * dir;
    if (gap2 < minSep - 1e-6) {
      // One fighter is pinned against a wall: move the other one.
      const aPinned = dir > 0 ? a.x <= ARENA_BOUNDS.min + a.d.pushHalf * 0.5 + 1e-6 : a.x >= ARENA_BOUNDS.max - a.d.pushHalf * 0.5 - 1e-6;
      if (aPinned) b.x = a.x + dir * minSep;
      else a.x = b.x - dir * minSep;
    }
  }
}

function applyPush(f, other, dt) {
  if (f.push <= 0) return;
  const step = Math.min(f.push, Math.max(0.004, f.push * (dt / 55)));
  const before = f.x;
  f.x += f.pushDir * step;
  clampX(f);
  const moved = Math.abs(f.x - before);
  f.push -= step;
  // Pushed into a wall: transfer the remainder to the attacker (corner pushback).
  if (moved < step - 1e-6 && other) {
    other.x -= f.pushDir * (step - moved);
    clampX(other);
  }
  if (f.push < 0.002) f.push = 0;
}

/** Can attacker's current hit contact the target? */
export function inReach(att, tgt, reach) {
  const dx = (tgt.x - att.x) * att.facing;
  return dx > 0 && dx - HURT_HALF <= reach;
}

function pendingHit(att, tgt) {
  if (att.state !== 'attack' || !att.move) return null;
  const mv = att.move;
  const m = mv.m;
  const at = att.t - m.startup;
  if (at < 0 || at >= m.active) return null;
  if (mv.hitIdx >= m.hits.length) return null;
  const h = m.hits[mv.hitIdx];
  const next = m.hits[mv.hitIdx + 1];
  if (at < h.at) return null;
  if (next && at >= next.at) {
    mv.hitIdx++; // window for this hit passed without contact
    return pendingHit(att, tgt);
  }
  if (INVULNERABLE.has(tgt.state)) return null;
  if (!inReach(att, tgt, m.reach)) return null;
  return { idx: mv.hitIdx, damage: h.damage, m, mv };
}

function applyHit(match, att, tgt, hit, events) {
  const m = hit.m;
  const mv = hit.mv;
  mv.hitIdx++;
  const blocked = isGuarding(tgt);
  const raw = hit.damage * tgt.d.takenMult * (CHAIN_SCALE[mv.depth] || CHAIN_SCALE[CHAIN_SCALE.length - 1]);
  const lastHit = mv.hitIdx >= m.hits.length;
  let dmg;
  const armored = !blocked && tgt.state === 'attack' && tgt.move && tgt.move.m.armor && tgt.t < tgt.move.m.startup && !tgt.move.armorUsed;
  if (armored) {
    // Super-armor: heavy windups absorb one hit (damage taken, no flinch).
    tgt.move.armorUsed = true;
    dmg = Math.max(1, Math.round(raw * 0.8));
    mv.landed = true;
    const dealtA = Math.min(dmg, tgt.hp);
    tgt.hp = Math.max(0, tgt.hp - dmg);
    tgt.lastHitAt = match.time;
    if (tgt.hp <= 0) setState(tgt, 'ko');
    att.meter = Math.min(METER_MAX, att.meter + m.meter);
    match.stats[att.side].hits++;
    match.stats[att.side].damage += dealtA;
    if (att.move === mv && m.id !== 'special' && mv.hitIdx >= m.hits.length) att.t = Math.max(att.t, m.startup + m.active);
    if (att.move === mv) mv.contactT = att.t;
    match.hitstop = Math.max(match.hitstop || 0, HITSTOP.block);
    events.push({ type: 'armor', side: att.side, target: tgt.side, move: m.id, damage: dmg, x: (att.x + tgt.x) / 2, ko: tgt.hp <= 0 });
    return;
  }
  const hpBefore = tgt.hp;
  if (blocked) {
    dmg = Math.max(1, Math.round(raw * tgt.d.guardChip));
    mv.blocked = true;
    tgt.hp = Math.max(0, tgt.hp - dmg);
    tgt.meter = Math.min(METER_MAX, tgt.meter + METER_BLOCK);
    tgt.lastBlockAt = match.time;
    if (tgt.hp <= 0) setState(tgt, 'ko');
    else setState(tgt, 'blockstun', m.blockstun);
    tgt.push = m.pushback * 1.25;
    match.stats[tgt.side].blocks++;
  } else {
    dmg = Math.max(1, Math.round(raw));
    mv.landed = true;
    const wasStunned = tgt.state === 'hitstun';
    tgt.hp = Math.max(0, tgt.hp - dmg);
    tgt.lastHitAt = match.time;
    tgt.buffer = null;
    tgt.combo = wasStunned ? tgt.combo + 1 : 1;
    tgt.hurtKind = m.height || 'mid';
    if (tgt.hp <= 0) setState(tgt, 'ko');
    else if (m.knockdown && lastHit) {
      setState(tgt, 'down');
      events.push({ type: 'knockdown', side: att.side, target: tgt.side, move: m.id });
    } else setState(tgt, 'hitstun', m.hitstun);
    att.meter = Math.min(METER_MAX, att.meter + m.meter);
    tgt.push = m.pushback;
    const st = match.stats[att.side];
    st.hits++;
    if (m.id === 'special') st.specialsLanded++;
  }
  match.stats[att.side].damage += Math.min(dmg, hpBefore);
  tgt.pushDir = att.facing;
  // Single-hit normals skip the rest of their active window once they connect.
  if (att.move === mv && m.id !== 'special' && mv.hitIdx >= m.hits.length) att.t = Math.max(att.t, m.startup + m.active);
  if (att.move === mv) mv.contactT = att.t;
  const stop = blocked ? HITSTOP.block : m.id === 'special' ? HITSTOP.special : m.knockdown ? HITSTOP.finisher : HITSTOP.hit;
  match.hitstop = Math.max(match.hitstop || 0, stop);
  events.push({
    type: blocked ? 'block' : 'hit', side: att.side, target: tgt.side, move: m.id, fx: m.fx,
    damage: dmg, x: (att.x + tgt.x) / 2, ko: tgt.hp <= 0, combo: blocked ? 0 : tgt.combo, depth: mv.depth,
    knockdown: !blocked && !!m.knockdown && lastHit, height: m.height || 'mid',
  });
}

/**
 * Advance both fighters one fixed step.
 * @param match object with fighters[2], stats[2], time, hitstop
 * @param inputs [input0, input1]
 * @param opts { control: bool (inputs accepted), hits: bool (hit detection), passiveMeter: bool }
 */
export function stepCombat(match, inputs, dt, events, opts) {
  const [a, b] = match.fighters;
  a.prevX = a.x;
  b.prevX = b.x;
  const order = Math.sign(b.x - a.x) || 1;
  if (opts.passiveMeter) {
    for (const f of match.fighters) {
      if (f.state !== 'ko') f.meter = Math.min(METER_MAX, f.meter + (METER_PASSIVE_PER_SEC * dt) / 1000);
    }
  }
  stepFighter(a, inputs[0] || NEUTRAL_INPUT, dt, events, opts.control);
  stepFighter(b, inputs[1] || NEUTRAL_INPUT, dt, events, opts.control);
  applyPush(a, b, dt);
  applyPush(b, a, dt);
  separate(a, b, order);
  // Auto-face opponent when not committed to a move.
  for (const [f, o] of [[a, b], [b, a]]) {
    if (f.state !== 'attack' && f.state !== 'victory' && !INVULNERABLE.has(f.state) && f.state !== 'dash') {
      const s = Math.sign(o.x - f.x);
      if (s) f.facing = s;
    }
  }
  if (!opts.hits) return;
  // Collect first, then apply, so simultaneous hits trade fairly.
  const ha = pendingHit(a, b);
  const hb = pendingHit(b, a);
  if (ha) applyHit(match, a, b, ha, events);
  if (hb) applyHit(match, b, a, hb, events);
}

export function createStats() {
  return { hits: 0, damage: 0, blocks: 0, specialsLanded: 0 };
}
