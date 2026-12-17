import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTERS } from '../src/config/fighters.js';
import { deriveFighter, ARENA_BOUNDS, HURT_HALF, METER_MAX, BUFFER_MS } from '../src/game/combat.js';
import { duel, run, inp, N, msToSteps } from './helpers.js';

const press = (k) => (i) => (i === 0 ? [inp({ [k]: true }), N] : [N, N]);

test('roster: exactly 10 unique fighters with required data', () => {
  assert.equal(FIGHTERS.length, 10);
  assert.equal(new Set(FIGHTERS.map((f) => f.id)).size, 10);
  for (const f of FIGHTERS) {
    assert.ok(f.name && f.style && f.special.name, f.id);
    for (const k of ['power', 'speed', 'defense']) assert.ok(f.stats[k] > 0 && f.stats[k] <= 100);
    const d = deriveFighter(f);
    assert.ok(d.walkSpeed >= 2.2 - 1e-9 && d.walkSpeed <= 3.3 + 1e-9, `${f.id} walk ${d.walkSpeed}`);
    assert.ok(d.damageMult >= 0.85 - 1e-9 && d.damageMult <= 1.16 + 1e-9);
    assert.ok(d.guardChip >= 0.15 - 1e-9 && d.guardChip <= 0.28 + 1e-9);
    const sp = d.moves.special.hits.reduce((s, h) => s + h.damage, 0);
    assert.ok(sp >= 16 - 1e-9 && sp <= 25 + 1e-9, `${f.id} special ${sp}`);
  }
  // Distinct specials (type) for every fighter.
  assert.equal(new Set(FIGHTERS.map((f) => f.moves.special.type)).size, 10);
});

test('no stun-lock: defender can guard before attacker’s next strike lands', () => {
  for (const f of FIGHTERS) {
    const d = deriveFighter(f);
    const fastest = Math.min(...FIGHTERS.map((g) => deriveFighter(g).moves.punch.startup));
    for (const id of ['punch', 'kick', 'special']) {
      const m = d.moves[id];
      const lastHitAt = m.hits[m.hits.length - 1].at;
      const attackerRemaining = id === 'special' ? m.active - lastHitAt + m.recovery : m.recovery;
      assert.ok(m.hitstun + 50 <= attackerRemaining + fastest + 1, `${f.id} ${id}: hitstun ${m.hitstun} vs remaining ${attackerRemaining}`);
    }
  }
});

test('punch in range hits exactly once, out of range whiffs', () => {
  // In range: centers 1.1 apart
  let m = duel('ryuzo', 'ryuzo', -0.55, 0.55);
  let ev = run(m, 40, press('punch'));
  assert.equal(ev.filter((e) => e.type === 'hit').length, 1);
  assert.ok(m.fighters[1].hp < 100);
  // Out of range: centers 3 apart
  m = duel('ryuzo', 'ryuzo', -1.5, 1.5);
  ev = run(m, 40, press('punch'));
  assert.equal(ev.filter((e) => e.type === 'hit').length, 0);
  assert.equal(ev.filter((e) => e.type === 'whiff').length, 1);
  assert.equal(m.fighters[1].hp, 100);
});

test('damage only during active window (not on press)', () => {
  const m = duel('ryuzo', 'ryuzo', -0.55, 0.55);
  const startup = deriveFighter(m.fighters[0].def).moves.punch.startup;
  run(m, msToSteps(startup) - 2, press('punch'));
  assert.equal(m.fighters[1].hp, 100, 'no damage during startup');
  run(m, 10);
  assert.ok(m.fighters[1].hp < 100);
});

test('kick reaches farther than punch', () => {
  const gap = HURT_HALF + 1.25; // between punch (1.0) and kick (1.45) reach
  let m = duel('ryuzo', 'ryuzo', -gap / 2, gap / 2);
  run(m, 40, press('punch'));
  assert.equal(m.fighters[1].hp, 100);
  m = duel('ryuzo', 'ryuzo', -gap / 2, gap / 2);
  run(m, 60, press('kick'));
  assert.ok(m.fighters[1].hp < 100);
});

test('block reduces damage to chip, grants meter, and releases', () => {
  const m = duel('ryuzo', 'ryuzo', -0.55, 0.55);
  const ev = run(m, 40, (i) => [i === 5 ? inp({ punch: true }) : N, inp({ block: true })]);
  const blocks = ev.filter((e) => e.type === 'block');
  assert.equal(blocks.length, 1);
  assert.ok(blocks[0].damage >= 1 && blocks[0].damage <= 3, `chip ${blocks[0].damage}`);
  assert.ok(m.fighters[1].meter >= 8);
  // Release
  run(m, 20, () => [N, N]);
  assert.equal(m.fighters[1].state, 'idle');
});

test('tap-block spam cannot block instantly (50ms guard startup)', () => {
  const m = duel('ryuzo', 'ryuzo', -0.55, 0.55);
  const startup = deriveFighter(m.fighters[0].def).moves.punch.startup;
  const blockFrom = msToSteps(startup) - 1; // guard pressed too late
  const ev = run(m, 40, (i) => [i === 0 ? inp({ punch: true }) : N, i >= blockFrom ? inp({ block: true }) : N]);
  assert.equal(ev.filter((e) => e.type === 'hit').length, 1);
});

test('special unavailable below full meter; consumes exactly once', () => {
  const m = duel('ryuzo', 'titan', -0.6, 0.6);
  m.fighters[0].meter = 99;
  let ev = run(m, 5, press('special'));
  assert.equal(ev.filter((e) => e.type === 'special').length, 0);
  assert.ok(ev.some((e) => e.type === 'special-denied'));
  assert.equal(m.fighters[0].meter, 99, 'unavailable special does not spend meter');
  m.fighters[0].meter = 100;
  ev = run(m, 90, (i) => [i < 8 ? inp({ special: true }) : N, N]);
  assert.equal(ev.filter((e) => e.type === 'special').length, 1);
  assert.ok(m.fighters[0].meter < 5);
  assert.equal(ev.filter((e) => e.type === 'hit' && e.move === 'special').length, 1);
});

test('every special: hit, block and miss behave', () => {
  for (const f of FIGHTERS) {
    const d = deriveFighter(f);
    const nHits = d.moves.special.hits.length;
    // hit
    let m = duel(f.id, 'brutus', -0.7, 0.7);
    m.fighters[0].meter = METER_MAX;
    let ev = run(m, 120, press('special'));
    const hits = ev.filter((e) => e.type === 'hit' && e.move === 'special');
    assert.equal(hits.length, nHits, `${f.id} special hits`);
    const total = hits.reduce((s, e) => s + e.damage, 0);
    assert.ok(total >= 13 && total <= 25, `${f.id} special dmg ${total}`);
    // block
    m = duel(f.id, 'brutus', -0.7, 0.7);
    m.fighters[0].meter = METER_MAX;
    ev = run(m, 120, (i) => [i === 0 ? inp({ special: true }) : N, inp({ block: true })]);
    assert.ok(ev.some((e) => e.type === 'block' && e.move === 'special'), `${f.id} special blocked`);
    assert.ok(100 - m.fighters[1].hp <= 8, `${f.id} chip too high`);
    // miss (too far away)
    m = duel(f.id, 'brutus', -4.4, 4.4);
    m.fighters[0].meter = METER_MAX;
    ev = run(m, 120, press('special'));
    assert.equal(ev.filter((e) => e.type === 'hit').length, 0, `${f.id} should miss`);
    assert.ok(ev.some((e) => e.type === 'whiff'));
    assert.equal(m.fighters[0].meter < METER_MAX, true);
  }
});

test('boundaries clamp and fighters never overlap or pass', () => {
  const m = duel('shadow', 'brutus', -1, 1);
  run(m, 400, () => [inp({ right: true }), inp({ left: true })]);
  const [a, b] = m.fighters;
  assert.ok(b.x - a.x >= a.d.pushHalf + b.d.pushHalf - 1e-6);
  assert.ok(a.x < b.x);
  const m2 = duel('storm', 'titan', -1, 1);
  run(m2, 600, () => [inp({ left: true }), inp({ right: true })]);
  assert.ok(m2.fighters[0].x >= ARENA_BOUNDS.min);
  assert.ok(m2.fighters[1].x <= ARENA_BOUNDS.max);
  // Dash special cannot pass through
  const m3 = duel('shadow', 'ryuzo', -0.8, 0.8);
  m3.fighters[0].meter = 100;
  run(m3, 60, press('special'));
  assert.ok(m3.fighters[0].x < m3.fighters[1].x);
});

test('fighters auto-face each other', () => {
  const m = duel();
  assert.equal(m.fighters[0].facing, 1);
  assert.equal(m.fighters[1].facing, -1);
  run(m, 10);
  assert.equal(m.fighters[0].facing, 1);
  assert.equal(m.fighters[1].facing, -1);
});

test('input buffer: press during recovery executes within 100ms window, not later', () => {
  const m = duel('ryuzo', 'ryuzo', -1.5, 1.5);
  const p = deriveFighter(m.fighters[0].def).moves.punch;
  const lateStep = msToSteps(p.total - 60);
  const ev = run(m, 80, (i) => [i === 0 || i === lateStep ? inp({ punch: true }) : N, N]);
  assert.equal(ev.filter((e) => e.type === 'attack').length, 2);
  // Too early (well before buffer window) is dropped
  const m2 = duel('ryuzo', 'ryuzo', -1.5, 1.5);
  const early = msToSteps(p.startup + 20);
  const ev2 = run(m2, 80, (i) => [i === 0 || i === early ? inp({ punch: true }) : N, N]);
  assert.equal(ev2.filter((e) => e.type === 'attack').length, 1);
  assert.ok(BUFFER_MS === 100);
});

test('meter gains: punch +12, kick +18, block +8', () => {
  let m = duel('ryuzo', 'ryuzo', -0.55, 0.55);
  run(m, 40, press('punch'));
  assert.equal(m.fighters[0].meter, 12);
  m = duel('ryuzo', 'ryuzo', -0.6, 0.6);
  run(m, 60, press('kick'));
  assert.equal(m.fighters[0].meter, 18);
});

test('attacks cannot be spammed faster than recovery', () => {
  const m = duel('shadow', 'ryuzo', -1.5, 1.5);
  const ev = run(m, 60, () => [inp({ punch: true }), N]);
  const p = deriveFighter(m.fighters[0].def).moves.punch;
  const maxAttacks = Math.ceil((60 * (1000 / 60)) / p.total) + 1;
  assert.ok(ev.filter((e) => e.type === 'attack').length <= maxAttacks);
});
