import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTERS, CHAINS } from '../src/config/fighters.js';
import { deriveFighter, DOWN_MS, GETUP_MS, DASH } from '../src/game/combat.js';
import { duel, run, inp, N, msToSteps } from './helpers.js';

const mash = (k, every = 4) => (i) => [i % every === 0 ? inp({ [k]: true }) : N, N];

test('P,P,P string: 3 hits, last one knocks down', () => {
  const m = duel('ryuzo', 'brutus', -0.6, 0.6);
  const ev = run(m, 90, mash('punch'));
  const hits = ev.filter((e) => e.type === 'hit');
  assert.deepEqual(hits.slice(0, 3).map((e) => e.move), ['punch', 'punch2', 'punch3']);
  assert.deepEqual(hits.slice(0, 3).map((e) => e.combo), [1, 2, 3]);
  assert.ok(ev.some((e) => e.type === 'knockdown' && e.move === 'punch3'));
});

test('K,K string and P,K string both end in a knockdown finisher', () => {
  let m = duel('storm', 'titan', -0.7, 0.7);
  let ev = run(m, 90, mash('kick', 5));
  assert.deepEqual(ev.filter((e) => e.type === 'hit').slice(0, 2).map((e) => e.move), ['kick', 'kick2']);
  m = duel('ghost', 'titan', -0.6, 0.6);
  ev = run(m, 90, (i) => [i === 0 ? inp({ punch: true }) : i % 4 === 0 ? inp({ kick: true }) : N, N]);
  assert.deepEqual(ev.filter((e) => e.type === 'hit').slice(0, 2).map((e) => e.move), ['punch', 'pkick']);
  assert.ok(ev.some((e) => e.type === 'knockdown'));
});

test('strings only continue after contact (whiffed jab does not chain)', () => {
  const m = duel('ryuzo', 'brutus', -2, 2);
  const ev = run(m, 60, mash('punch'));
  assert.ok(ev.filter((e) => e.type === 'attack').every((e) => e.move === 'punch'));
});

test('strings are bounded: never more than 3 string hits before the defender can act', () => {
  for (const f of FIGHTERS) {
    const m = duel(f.id, 'ryuzo', -0.6, 0.6);
    const ev = run(m, 300, mash('punch', 3));
    let run3 = 0;
    let maxRun = 0;
    for (const e of ev) {
      if (e.type === 'hit') {
        run3 = e.combo;
        maxRun = Math.max(maxRun, run3);
      }
    }
    assert.ok(maxRun <= 3, `${f.id} combo ${maxRun}`);
  }
});

test('knocked-down fighter is invulnerable, then gets up', () => {
  const m = duel('ryuzo', 'brutus', -0.6, 0.6);
  run(m, 60, mash('punch'));
  const tgt = m.fighters[1];
  assert.ok(['down', 'getup'].includes(tgt.state), tgt.state);
  const hp = tgt.hp;
  // attacker keeps punching the downed fighter: no damage
  run(m, msToSteps(300), mash('punch', 6));
  if (tgt.state === 'down' || tgt.state === 'getup') assert.equal(tgt.hp, hp);
  run(m, msToSteps(DOWN_MS + GETUP_MS + 200));
  assert.equal(tgt.state, 'idle');
});

test('combo damage scaling: 2nd/3rd hits of a string do less than fresh hits', () => {
  const m = duel('ryuzo', 'ryuzo', -0.6, 0.6);
  const ev = run(m, 90, mash('punch'));
  const [a, b] = ev.filter((e) => e.type === 'hit');
  const p2 = deriveFighter(m.fighters[0].def).moves.punch2.hits[0].damage;
  assert.ok(b.damage < Math.round(p2 * m.fighters[1].d.takenMult) + 1);
  assert.ok(a.damage >= 6);
});

test('blocked strings keep the defender guarding (chip only)', () => {
  const m = duel('ryuzo', 'ryuzo', -0.6, 0.6);
  const ev = run(m, 90, (i) => [i % 4 === 0 ? inp({ punch: true }) : N, inp({ block: true })]);
  assert.ok(ev.filter((e) => e.type === 'block').length >= 2);
  assert.equal(ev.filter((e) => e.type === 'hit').length, 0);
  assert.ok(m.fighters[1].hp >= 92);
});

test('special can cancel a connected normal when meter is full', () => {
  const m = duel('ryuzo', 'brutus', -0.6, 0.6);
  m.fighters[0].meter = 100;
  const ev = run(m, 120, (i) => [i === 0 ? inp({ punch: true }) : i === 9 ? inp({ special: true }) : N, N]);
  const hits = ev.filter((e) => e.type === 'hit').map((e) => e.move);
  assert.deepEqual(hits.slice(0, 2), ['punch', 'special']);
});

test('double-tap forward dashes, double-tap back backdashes', () => {
  const m = duel('ryuzo', 'brutus', -3, 3);
  const x0 = m.fighters[0].x;
  const ev = run(m, 40, (i) => [i < 2 || (i >= 5 && i < 7) ? inp({ right: true }) : N, N]);
  assert.ok(ev.some((e) => e.type === 'dash' && e.dir === 1));
  assert.ok(m.fighters[0].x - x0 > DASH.fwdDist * 0.9);
  const x1 = m.fighters[0].x;
  const ev2 = run(m, 40, (i) => [i < 2 || (i >= 5 && i < 7) ? inp({ left: true }) : N, N]);
  assert.ok(ev2.some((e) => e.type === 'dash' && e.dir === -1));
  assert.ok(x1 - m.fighters[0].x > DASH.backDist * 0.9);
  // slow taps do not dash
  const ev3 = run(m, 60, (i) => [i < 2 || (i >= 30 && i < 32) ? inp({ right: true }) : N, N]);
  assert.ok(!ev3.some((e) => e.type === 'dash'));
});

test('chain table only references real moves; every fighter derives all moves', () => {
  for (const f of FIGHTERS) {
    const d = deriveFighter(f);
    for (const [from, to] of Object.entries(CHAINS)) {
      assert.ok(d.moves[from]);
      for (const id of Object.values(to)) assert.ok(d.moves[id], id);
    }
  }
});
