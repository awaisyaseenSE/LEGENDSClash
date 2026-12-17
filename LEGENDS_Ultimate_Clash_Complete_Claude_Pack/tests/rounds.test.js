import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, stepMatch, COUNTDOWN, ROUND_TIME, ROUND_OVER_MS, SUDDEN_DEATH_HP } from '../src/game/rounds.js';
import { STEP_MS, NEUTRAL_INPUT as N } from '../src/game/combat.js';
import { getFighter } from '../src/config/fighters.js';

const newMatch = () => createMatch({ p1: getFighter('ryuzo'), p2: getFighter('titan') });

function stepN(m, n, inputs = [N, N]) {
  const all = [];
  for (let i = 0; i < n; i++) all.push(...stepMatch(m, inputs, STEP_MS));
  return all;
}
function stepUntil(m, pred, max = 100000, inputs = [N, N]) {
  const all = [];
  for (let i = 0; i < max && !pred(m); i++) all.push(...stepMatch(m, inputs, STEP_MS));
  return all;
}
const toActive = (m) => stepUntil(m, (x) => x.phase === 'active');
function koSide(m, side) {
  m.fighters[side].hp = 1;
  m.fighters[side].state = 'idle';
  // emulate a lethal hit via direct HP change (rules engine reads HP each step)
  m.fighters[side].hp = 0;
  m.fighters[side].state = 'ko';
  return stepN(m, 1);
}

test('countdown precedes the clock; clock counts only in active', () => {
  const m = newMatch();
  assert.equal(m.phase, 'countdown');
  const ev = stepN(m, Math.floor(COUNTDOWN.fight / STEP_MS) + 2);
  assert.ok(ev.some((e) => e.type === 'round-call'));
  assert.ok(ev.some((e) => e.type === 'fight'));
  assert.equal(m.clock, ROUND_TIME, 'clock frozen during countdown');
  toActive(m);
  stepN(m, 60);
  assert.ok(Math.abs(m.clock - (ROUND_TIME - 1)) < 0.05, `clock ${m.clock}`);
});

test('timeout: higher HP wins the round', () => {
  const m = newMatch();
  toActive(m);
  m.fighters[1].hp = 40;
  const ev = stepUntil(m, (x) => x.phase === 'roundOver');
  const end = ev.find((e) => e.type === 'round-end');
  assert.equal(end.winner, 0);
  assert.equal(end.reason, 'time');
});

test('KO 2-0 ends match with one match-end event', () => {
  const m = newMatch();
  toActive(m);
  koSide(m, 1);
  stepUntil(m, (x) => x.phase === 'countdown');
  assert.equal(m.round, 2);
  assert.equal(m.fighters[1].hp, 100, 'HP reset');
  assert.equal(m.fighters[0].meter, 0, 'meter reset');
  assert.equal(m.fighters[0].x, -1.5, 'positions reset');
  toActive(m);
  koSide(m, 1);
  const ev = stepN(m, Math.ceil(ROUND_OVER_MS / STEP_MS) + 300);
  assert.equal(m.phase, 'matchOver');
  assert.equal(ev.filter((e) => e.type === 'match-end').length, 1);
  assert.equal(m.result.winner, 0);
  assert.deepEqual(m.result.wins, [2, 0]);
});

test('2-1 result', () => {
  const m = newMatch();
  for (const loser of [1, 0, 1]) {
    toActive(m);
    koSide(m, loser);
    stepUntil(m, (x) => x.phase === 'countdown' || x.phase === 'matchOver');
  }
  assert.equal(m.phase, 'matchOver');
  assert.deepEqual(m.result.wins, [2, 1]);
  assert.equal(m.result.winner, 0);
});

test('equal-HP timeout -> sudden death (25 HP, 15s); first damage wins', () => {
  const m = newMatch();
  toActive(m);
  const ev = stepUntil(m, (x) => x.phase === 'roundOver');
  assert.equal(ev.find((e) => e.type === 'round-end').winner, null);
  stepUntil(m, (x) => x.phase === 'countdown');
  assert.equal(m.suddenDeath, true);
  assert.equal(m.round, 1, 'same round replayed');
  assert.equal(m.fighters[0].hp, SUDDEN_DEATH_HP);
  toActive(m);
  assert.ok(Math.abs(m.clock - 15) < 0.01);
  m.fighters[0].x = -0.5; // CPU lands a real punch
  m.fighters[1].x = 0.5;
  const ev2 = stepUntil(m, (x) => x.phase === 'roundOver', 200, [N, { ...N, punch: true }]);
  const end = ev2.find((e) => e.type === 'round-end');
  assert.ok(m.fighters[0].hp < SUDDEN_DEATH_HP && m.fighters[0].hp > 0, 'non-lethal first damage ends round');
  assert.equal(end.winner, 1);
  assert.equal(end.reason, 'first-hit');
  assert.deepEqual(m.wins, [0, 1]);
});

test('simultaneous KO counts as a tie; tie again in sudden death -> DRAW', () => {
  const m = newMatch();
  toActive(m);
  m.fighters[0].hp = 0;
  m.fighters[1].hp = 0;
  let ev = stepN(m, 1);
  assert.equal(ev.find((e) => e.type === 'round-end').winner, null);
  stepUntil(m, (x) => x.phase === 'countdown');
  toActive(m);
  ev = stepUntil(m, (x) => x.phase === 'matchOver'); // sudden death times out with no damage
  assert.equal(m.result.winner, null);
  assert.equal(ev.filter((e) => e.type === 'match-end').length, 1);
});

test('match is always bounded (never infinite replay)', () => {
  const m = newMatch();
  let rounds = 0;
  while (m.phase !== 'matchOver' && rounds < 20) {
    toActive(m);
    stepUntil(m, (x) => x.phase !== 'active'); // timeout with equal HP every time
    stepUntil(m, (x) => x.phase === 'countdown' || x.phase === 'matchOver');
    rounds++;
  }
  assert.equal(m.phase, 'matchOver');
  assert.ok(rounds <= 2);
});

test('no inputs accepted during countdown or round over', () => {
  const m = newMatch();
  const punch = { ...N, punch: true, right: true };
  const ev = stepN(m, 30, [punch, punch]);
  assert.equal(ev.filter((e) => e.type === 'attack').length, 0);
  assert.equal(m.fighters[0].x, -1.5);
});
