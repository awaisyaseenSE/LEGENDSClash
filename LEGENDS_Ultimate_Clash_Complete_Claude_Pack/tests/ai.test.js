import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, stepMatch } from '../src/game/rounds.js';
import { createAI } from '../src/game/ai.js';
import { STEP_MS } from '../src/game/combat.js';
import { FIGHTERS } from '../src/config/fighters.js';

function simulate(id0, id1, diff0, diff1, seed, maxMinutes = 6) {
  const m = createMatch({ p1: FIGHTERS.find((f) => f.id === id0), p2: FIGHTERS.find((f) => f.id === id1) });
  const ai0 = createAI({ difficulty: diff0, seed: seed * 7 + 1 });
  const ai1 = createAI({ difficulty: diff1, seed: seed * 13 + 5 });
  const counts = { attack: 0, special: 0, hit: 0, block: 0 };
  const maxSteps = (maxMinutes * 60 * 1000) / STEP_MS;
  let steps = 0;
  while (m.phase !== 'matchOver' && steps < maxSteps) {
    const i0 = { ...ai0.update(m, 0, STEP_MS) };
    const i1 = { ...ai1.update(m, 1, STEP_MS) };
    for (const e of stepMatch(m, [i0, i1], STEP_MS)) if (counts[e.type] !== undefined) counts[e.type]++;
    steps++;
  }
  return { m, counts, steps };
}

test('AI vs AI: every fighter fights, matches finish, no deadlock', () => {
  const ids = FIGHTERS.map((f) => f.id);
  ids.forEach((id, i) => {
    const opp = ids[(i + 3) % ids.length];
    const { m, counts } = simulate(id, opp, 'normal', 'normal', i + 1);
    assert.equal(m.phase, 'matchOver', `${id} vs ${opp} did not finish`);
    assert.ok(counts.attack > 10, `${id} vs ${opp} too passive (${counts.attack})`);
    assert.ok(counts.hit > 5, `${id} vs ${opp}: few hits`);
  });
});

test('AI uses specials and blocks at normal/hard', () => {
  let specials = 0;
  let blocks = 0;
  for (let s = 1; s <= 4; s++) {
    const { counts } = simulate('ryuzo', 'cyberx', 'hard', 'normal', s);
    specials += counts.special;
    blocks += counts.block;
  }
  assert.ok(specials > 0, 'no specials');
  assert.ok(blocks > 0, 'no blocks');
});

test('difficulty ordering: hard beats easy more often than not', () => {
  let hardWins = 0;
  let easyWins = 0;
  for (let s = 1; s <= 12; s++) {
    const { m } = simulate('ghost', 'ghost', 'hard', 'easy', s);
    if (m.result.winner === 0) hardWins++;
    if (m.result.winner === 1) easyWins++;
  }
  assert.ok(hardWins > easyWins, `hard ${hardWins} vs easy ${easyWins}`);
});

test('AI is deterministic for a given seed', () => {
  const a = simulate('luna', 'storm', 'normal', 'hard', 42);
  const b = simulate('luna', 'storm', 'normal', 'hard', 42);
  assert.equal(a.steps, b.steps);
  assert.deepEqual(a.m.result.wins, b.m.result.wins);
});

test('AI never gets extra HP or damage (CPU uses player rules)', () => {
  const { m } = simulate('brutus', 'shadow', 'normal', 'hard', 9);
  for (const r of m.result.rounds) for (const hp of r.hp) assert.ok(hp <= 100 && hp >= 0);
});
