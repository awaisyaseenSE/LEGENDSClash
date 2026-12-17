import { createFighter, createStats, stepCombat, STEP_MS, NEUTRAL_INPUT } from '../src/game/combat.js';
import { getFighter } from '../src/config/fighters.js';

export const N = NEUTRAL_INPUT;
export const inp = (o = {}) => ({ ...N, ...o });

export function duel(id0 = 'ryuzo', id1 = 'titan', x0 = -1.5, x1 = 1.5) {
  return {
    fighters: [createFighter(getFighter(id0), 0, x0), createFighter(getFighter(id1), 1, x1)],
    stats: [createStats(), createStats()],
    time: 0,
    hitstop: 0,
  };
}

/** Step a raw duel n times; inputFn(i) -> [in0, in1]. Returns all events. */
export function run(m, n, inputFn = () => [N, N], opts = { control: true, hits: true, passiveMeter: false }) {
  const events = [];
  for (let i = 0; i < n; i++) {
    m.time += STEP_MS;
    stepCombat(m, inputFn(i), STEP_MS, events, opts);
  }
  return events;
}

export const msToSteps = (ms) => Math.ceil(ms / STEP_MS);
