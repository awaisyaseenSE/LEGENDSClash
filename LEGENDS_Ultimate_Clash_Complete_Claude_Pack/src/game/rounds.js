// Match / round state machine: countdown -> active -> roundOver -> (countdown | matchOver).
// Pure: advanced only by stepMatch with fixed dt. Pause = caller stops stepping.
import { createFighter, stepCombat, createStats, NEUTRAL_INPUT } from './combat.js';

export const ROUND_TIME = 60;
export const SUDDEN_DEATH_TIME = 15;
export const SUDDEN_DEATH_HP = 25;
export const WINS_NEEDED = 2;
export const SPAWN_X = 1.5; // 3 units apart
export const COUNTDOWN = { fight: 1100, start: 1700 };
export const ROUND_OVER_MS = 2400;
export const VICTORY_POSE_AT = 900;

const NEUTRALS = [NEUTRAL_INPUT, NEUTRAL_INPUT];

export function createMatch({ p1, p2 }) {
  const m = {
    defs: [p1, p2],
    fighters: null,
    phase: 'countdown',
    phaseTime: 0,
    time: 0,
    round: 1,
    clock: ROUND_TIME,
    wins: [0, 0],
    ties: 0,
    suddenDeath: false,
    hitstop: 0,
    roundWinner: null,
    roundReason: null,
    endPending: null,
    result: null,
    history: [],
    stats: [createStats(), createStats()],
  };
  startRound(m);
  return m;
}

function startRound(m) {
  const hp = m.suddenDeath ? SUDDEN_DEATH_HP : 100;
  m.fighters = [createFighter(m.defs[0], 0, -SPAWN_X, hp), createFighter(m.defs[1], 1, SPAWN_X, hp)];
  m.phase = 'countdown';
  m.phaseTime = 0;
  m.hitstop = 0;
  m.clock = m.suddenDeath ? SUDDEN_DEATH_TIME : ROUND_TIME;
  m.roundWinner = null;
  m.roundReason = null;
}

function endRound(m, winner, reason, events) {
  m.phase = 'roundOver';
  m.phaseTime = 0;
  m.hitstop = 0;
  m.roundWinner = winner;
  m.roundReason = reason;
  const [a, b] = m.fighters;
  m.history.push({ round: m.round, winner, reason, suddenDeath: m.suddenDeath, hp: [a.hp, b.hp] });
  for (const f of m.fighters) {
    f.buffer = null;
    if (f.state === 'block' || f.state === 'blockEnd' || f.state === 'walk') {
      f.state = 'idle';
      f.t = 0;
    }
  }
  if (winner === null) {
    m.ties++;
    if (m.suddenDeath) {
      // Tie in the sudden-death replay: match ends as a draw (never replay forever).
      m.endPending = { winner: null };
    } else {
      m.suddenDeath = true; // replay the same round number
    }
  } else {
    m.wins[winner]++;
    if (m.suddenDeath) {
      const loser = m.fighters[1 - winner];
      if (loser.state !== 'ko') {
        loser.state = 'ko';
        loser.t = 0;
        loser.move = null;
      }
    }
    m.suddenDeath = false;
    if (m.wins[winner] >= WINS_NEEDED) m.endPending = { winner };
    else m.round++;
  }
  events.push({ type: 'round-end', winner, reason, wins: [...m.wins] });
}

/**
 * Advance the match by one fixed step.
 * @returns events array for audio/vfx/UI
 */
export function stepMatch(m, inputs, dt) {
  const events = [];
  m.time += dt;
  if (m.phase === 'matchOver') {
    stepCombat(m, NEUTRALS, dt, events, { control: false, hits: false, passiveMeter: false });
    return events;
  }
  m.phaseTime += dt;

  if (m.phase === 'countdown') {
    if (m.phaseTime - dt <= 0) events.push({ type: 'round-call', round: m.round, suddenDeath: m.suddenDeath });
    if (m.phaseTime >= COUNTDOWN.fight && m.phaseTime - dt < COUNTDOWN.fight) events.push({ type: 'fight' });
    stepCombat(m, NEUTRALS, dt, events, { control: false, hits: false, passiveMeter: false });
    if (m.phaseTime >= COUNTDOWN.start) {
      m.phase = 'active';
      m.phaseTime = 0;
      events.push({ type: 'active-start' });
    }
    return events;
  }

  if (m.phase === 'active') {
    if (m.hitstop > 0) {
      m.hitstop -= dt;
      return events;
    }
    const [a, b] = m.fighters;
    const hpBefore0 = a.hp;
    const hpBefore1 = b.hp;
    stepCombat(m, inputs, dt, events, { control: true, hits: true, passiveMeter: true });
    m.clock = Math.max(0, m.clock - dt / 1000);
    const took0 = a.hp < hpBefore0;
    const took1 = b.hp < hpBefore1;
    if (m.suddenDeath && (took0 || took1)) {
      endRound(m, took0 && took1 ? null : took0 ? 1 : 0, 'first-hit', events);
    } else if (a.hp <= 0 || b.hp <= 0) {
      endRound(m, a.hp <= 0 && b.hp <= 0 ? null : a.hp <= 0 ? 1 : 0, 'ko', events);
    } else if (m.clock <= 0) {
      endRound(m, a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1, 'time', events);
    }
    return events;
  }

  if (m.phase === 'roundOver') {
    // Let in-flight animations finish; no control, no hits.
    stepCombat(m, NEUTRALS, dt, events, { control: false, hits: false, passiveMeter: false });
    if (m.phaseTime >= VICTORY_POSE_AT && m.phaseTime - dt < VICTORY_POSE_AT && m.roundWinner !== null) {
      const w = m.fighters[m.roundWinner];
      if (w.state !== 'ko') {
        w.state = 'victory';
        w.t = 0;
        w.move = null;
      }
      events.push({ type: 'victory-pose', side: m.roundWinner });
    }
    if (m.phaseTime >= ROUND_OVER_MS) {
      if (m.endPending) {
        m.phase = 'matchOver';
        m.phaseTime = 0;
        m.result = {
          winner: m.endPending.winner,
          wins: [...m.wins],
          rounds: m.history.map((h) => ({ ...h })),
          stats: m.stats.map((s) => ({ ...s })),
        };
        events.push({ type: 'match-end', result: m.result });
      } else {
        startRound(m);
      }
    }
    return events;
  }
  return events;
}

export function isInteractivePhase(m) {
  return m.phase === 'active';
}
