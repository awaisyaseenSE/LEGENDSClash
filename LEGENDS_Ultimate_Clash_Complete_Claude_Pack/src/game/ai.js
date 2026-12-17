// CPU opponent: small decision state machine producing the SAME input object
// a human produces. It perceives the opponent through a reaction-delay buffer
// and never touches HP, damage or timers directly.
import { createRng } from './rng.js';
import { HURT_HALF, METER_MAX, ARENA_BOUNDS, INVULNERABLE, movePhase } from './combat.js';
import { CHAINS } from '../config/fighters.js';

export const AI_PROFILES = {
  easy: { chain: 0.25, dash: 0.05, reaction: [450, 700], blockChance: 0.2, punishChance: 0.25, attackGap: [900, 1700], specialChance: 0.35, spacing: 0.15, maxIdle: 2600, mistake: 0.25, retreatChance: 0.12 },
  normal: { chain: 0.6, dash: 0.14, reaction: [250, 450], blockChance: 0.46, punishChance: 0.62, attackGap: [520, 1000], specialChance: 0.6, spacing: 0.09, maxIdle: 2000, mistake: 0.14, retreatChance: 0.16 },
  hard: { chain: 0.82, dash: 0.22, reaction: [140, 280], blockChance: 0.6, punishChance: 0.8, attackGap: [380, 800], specialChance: 0.75, spacing: 0.04, maxIdle: 1500, mistake: 0.09, retreatChance: 0.2 },
};

const HISTORY = 48; // ~800 ms of snapshots at 60 Hz

export function createAI({ difficulty = 'normal', seed = 1 } = {}) {
  const prof = AI_PROFILES[difficulty] || AI_PROFILES.normal;
  const rng = createRng(seed);
  const hist = Array.from({ length: HISTORY }, () => ({ x: 0, state: 'idle', phase: null, moveId: null, reach: 0, stamp: -1, valid: false }));
  let head = 0;
  let reaction = rng.range(prof.reaction[0], prof.reaction[1]);
  const out = { left: false, right: false, block: false, punch: false, kick: false, special: false };
  const plan = { type: 'approach', until: 0, blockUntil: 0, blockCooldown: 0, nextAttack: 0, lastAttack: 0, retreatUntil: 0, reacted: -1e9, chainMove: null, macro: [], stunRef: -1, oppAttacks: [], lastOppStamp: -1, punishRef: null, punishReady: false };
  let clock = 0;

  function reset() {
    head = 0;
    clock = 0;
    hist.forEach((h) => (h.valid = false));
    Object.assign(plan, { type: 'approach', until: 0, blockUntil: 0, blockCooldown: 0, nextAttack: 400, lastAttack: 0, retreatUntil: 0, reacted: -1e9, chainMove: null, macro: [], stunRef: -1, oppAttacks: [], lastOppStamp: -1, punishRef: null, punishReady: false });
    clearOut();
  }

  function clearOut() {
    out.left = out.right = out.block = out.punch = out.kick = out.special = false;
  }

  function record(opp) {
    const h = hist[head];
    h.x = opp.x;
    h.state = opp.state;
    h.phase = movePhase(opp);
    h.moveId = opp.move ? opp.move.id : null;
    h.reach = opp.move ? opp.move.m.reach : 0;
    h.stamp = opp.state === 'attack' ? Math.round(clock - opp.t) : -1;
    h.valid = true;
    // track how often the opponent attacks (anti-mash awareness)
    if (h.stamp >= 0 && Math.abs(h.stamp - plan.lastOppStamp) > 20) {
      plan.lastOppStamp = h.stamp;
      plan.oppAttacks.push(clock);
    }
    while (plan.oppAttacks.length && clock - plan.oppAttacks[0] > 2500) plan.oppAttacks.shift();
    head = (head + 1) % HISTORY;
  }

  function perceived(dt) {
    const back = Math.min(HISTORY - 1, Math.max(1, Math.round(reaction / dt)));
    const h = hist[(head - back + HISTORY * 2) % HISTORY];
    return h.valid ? h : hist[(head - 1 + HISTORY) % HISTORY];
  }

  /** Produce this step's input for fighter `side`. */
  function update(match, side, dt) {
    clock += dt;
    clearOut();
    const self = match.fighters[side];
    const opp = match.fighters[1 - side];
    record(opp);
    if (match.phase !== 'active') return out;
    const seen = perceived(dt);
    const dist = Math.abs(seen.x - self.x);
    const edge = dist - HURT_HALF;
    const fwd = self.facing; // +1 means "right" is forward
    const moves = self.d.moves;
    const style = self.def.ai || {};
    const mashRate = plan.oppAttacks.length / 2.5; // opponent attacks per second
    const blockChance = Math.min(0.9, prof.blockChance + (style.guard || 0) + Math.min(0.25, Math.max(0, mashRate - 1) * 0.12));
    const press = (k) => {
      out[k] = true;
      plan.lastAttack = clock;
      plan.nextAttack = clock + rng.range(prof.attackGap[0], prof.attackGap[1]) * (style.tempo || 1);
      reaction = rng.range(prof.reaction[0], prof.reaction[1]);
    };
    const walk = (dir) => {
      // never walk into the wall behind us
      const nx = self.x + dir * fwd * 0.3;
      if (nx < ARENA_BOUNDS.min + 0.25 || nx > ARENA_BOUNDS.max - 0.25) return;
      if (dir * fwd > 0) out.right = true;
      else out.left = true;
    };

    // Scripted input sequences (dash = tap, release, tap) run step by step.
    if (plan.macro.length) {
      const dir = plan.macro.shift();
      if (dir) walk(dir);
      return out;
    }

    // Continue a string once our move has connected (decided once per move).
    if (self.state === 'attack' && self.move && self.move.contactT >= 0 && plan.chainMove !== self.move) {
      plan.chainMove = self.move;
      const opts = CHAINS[self.move.id];
      const p = self.move.landed ? prof.chain : prof.chain * 0.35;
      if (self.move.landed && self.meter >= METER_MAX && self.move.id !== 'special' && rng.chance(prof.specialChance * 0.5)) {
        out.special = true;
        plan.lastAttack = clock;
      } else if (opts && self.move.depth < 2 && rng.chance(p)) {
        const keys = Object.keys(opts);
        out[rng.pick(keys)] = true;
        plan.lastAttack = clock;
      }
      return out;
    }

    // Guard on recovery: decide once per hit/knockdown whether to hold block as we recover.
    if (self.state === 'hitstun' || self.state === 'down' || self.state === 'getup') {
      if (plan.stunRef !== self.lastHitAt) {
        plan.stunRef = self.lastHitAt;
        plan.stunGuard = rng.chance(blockChance * 0.85);
        if (plan.stunGuard) plan.blockUntil = clock + (self.state === 'hitstun' ? Math.max(0, self.dur - self.t) : 1200) + rng.range(250, 500);
      }
      if (plan.stunGuard) out.block = true;
      return out;
    }

    // Blocked a slow finisher/special: drop guard when blockstun ends and punish it.
    if (self.state === 'blockstun' && opp.move && opp.move.m.knockdown && plan.punishRef !== opp.move) {
      plan.punishRef = opp.move;
      plan.punishReady = rng.chance(prof.punishChance);
      if (plan.punishReady) plan.blockUntil = 0;
    }
    if (plan.punishReady && (self.state === 'idle' || self.state === 'walk' || self.state === 'blockEnd')) {
      plan.punishReady = false;
      const e = Math.abs(opp.x - self.x) - HURT_HALF;
      if (e <= moves.punch.reach + 0.15) {
        press('punch');
        return out;
      }
      if (e <= moves.kick.reach) {
        press('kick');
        return out;
      }
    }

    // Hold guard plan (bounded so the CPU never blocks forever).
    if (self.state === 'block' || self.state === 'blockstun') {
      if (clock < plan.blockUntil) {
        out.block = true;
        return out;
      }
      plan.blockCooldown = clock + 350;
      return out; // release
    }
    if (self.state === 'blockEnd') return out;

    const threatened =
      seen.state === 'attack' && seen.phase === 'startup' && edge <= seen.reach + 0.35;
    const oppRecovering =
      (seen.state === 'attack' && seen.phase === 'recovery') || seen.state === 'hitstun' || seen.state === 'blockEnd';

    // Opponent knocked down: don't waste attacks; wait at mid range for the get-up.
    if (INVULNERABLE.has(seen.state) || INVULNERABLE.has(opp.state)) {
      if (self.state === 'idle' || self.state === 'walk') {
        if (edge > moves.kick.reach + 0.3) walk(1);
        else if (edge < moves.punch.reach * 0.6) walk(-1);
      }
      return out;
    }

    if (self.state !== 'idle' && self.state !== 'walk') {
      // Busy (attacking or stunned): optionally pre-buffer a guard press near the end of hitstun.
      return out;
    }

    // React to a visible incoming attack.
    if (threatened && Math.abs(plan.reacted - seen.stamp) > 20) {
      plan.reacted = seen.stamp;
      if (clock >= plan.blockCooldown && rng.chance(blockChance)) {
        plan.blockUntil = clock + rng.range(260, 620);
        out.block = true;
        return out;
      }
      if (rng.chance(blockChance * 0.4)) {
        plan.retreatUntil = clock + rng.range(180, 380);
      }
    }

    const idleTooLong = clock - plan.lastAttack > prof.maxIdle;
    const canAttack = clock >= plan.nextAttack || idleTooLong;

    // Anticipation guard: inside the opponent's striking range while waiting to attack.
    const oppReach = opp.d.moves.kick.reach + 0.15;
    if (!canAttack && edge <= oppReach && clock >= plan.blockCooldown && seen.state !== 'hitstun' && seen.state !== 'blockstun' &&
        rng.chance(blockChance * 0.9 * (dt / 260))) {
      plan.blockUntil = clock + rng.range(220, 520);
      out.block = true;
      return out;
    }
    const mistake = rng.chance(prof.mistake * (dt / 100));

    // Retreat briefly (never forever, never into the wall).
    if (clock < plan.retreatUntil && !idleTooLong) {
      walk(-1);
      return out;
    }

    // Punish a whiffed or recovering opponent.
    if (oppRecovering && canAttack && rng.chance(prof.punishChance * (dt / 60))) {
      if (edge <= moves.punch.reach - prof.spacing) {
        press(rng.chance(0.5) ? 'punch' : 'kick');
        return out;
      }
      if (edge <= moves.kick.reach - prof.spacing) {
        press('kick');
        return out;
      }
    }

    if (canAttack && !mistake) {
      const spReach = moves.special.reach + moves.special.path.reduce((s, p) => s + Math.max(0, p.dist), 0) * 0.85;
      if (self.meter >= METER_MAX && edge <= spReach - 0.05 && rng.chance(prof.specialChance * (dt / 120))) {
        press('special');
        return out;
      }
      if (edge <= moves.punch.reach - prof.spacing) {
        const r = rng.next();
        if (r < 0.5) press('punch');
        else if (r < 0.8) press('kick');
        else if (rng.chance(prof.retreatChance) && !idleTooLong) plan.retreatUntil = clock + rng.range(200, 500);
        else press('punch');
        return out;
      }
      if (edge <= moves.kick.reach - prof.spacing) {
        if (rng.chance(0.55) || idleTooLong) press('kick');
        else walk(1);
        return out;
      }
    }

    // Close big gaps with a dash (double tap), sometimes backdash out of close range.
    if (edge > moves.kick.reach + 1.1 && rng.chance(prof.dash * (dt / 120))) {
      plan.macro = [1, 1, 0, 0, 1, 1, 1, 1];
      walk(1);
      return out;
    }
    if (edge < moves.punch.reach && !canAttack && rng.chance(prof.dash * 0.3 * (dt / 120))) {
      plan.macro = [-1, -1, 0, 0, -1, -1, -1];
      walk(-1);
      return out;
    }

    // Spacing: approach to striking range; occasionally hover at its edge.
    const want = canAttack || idleTooLong ? moves.punch.reach * 0.8 : moves.kick.reach + 0.25;
    if (edge > want + 0.05) walk(1);
    else if (edge < want - 0.4 && !canAttack && rng.chance(prof.retreatChance * (dt / 200))) {
      plan.retreatUntil = clock + rng.range(150, 350);
    }
    return out;
  }

  reset();
  return { update, reset, profile: prof };
}
