import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputState, PointerTracker } from '../src/game/input.js';
import { accumulate } from '../src/game/loop.js';
import { STEP_MS } from '../src/game/combat.js';

test('multi-touch: move + attack simultaneously, release in any order', () => {
  const s = new InputState();
  s.pointerDown(1, 'right');
  s.pointerDown(2, 'punch');
  let o = s.consume();
  assert.equal(o.right, true);
  assert.equal(o.punch, true);
  o = s.consume();
  assert.equal(o.punch, false, 'press fires once');
  assert.equal(o.right, true, 'still held');
  s.pointerDown(3, 'block');
  s.pointerUp(1); // release movement first
  o = s.consume();
  assert.equal(o.right, false);
  assert.equal(o.block, true);
  s.pointerUp(3);
  assert.equal(s.consume().block, false);
});

test('two fingers on the same held action: release one keeps it held', () => {
  const t = new PointerTracker();
  t.down(1, 'block');
  t.down(2, 'block');
  t.up(1);
  assert.equal(t.isHeld('block'), true);
  t.up(2);
  assert.equal(t.isHeld('block'), false);
});

test('sliding finger across pad changes direction', () => {
  const s = new InputState();
  s.pointerDown(7, 'left');
  assert.equal(s.consume().left, true);
  s.pointerMove(7, 'right');
  const o = s.consume();
  assert.equal(o.left, false);
  assert.equal(o.right, true);
});

test('keyboard + touch are independent; opposite directions both held', () => {
  const s = new InputState();
  s.keyDown('left');
  s.pointerDown(1, 'right');
  const o = s.consume();
  assert.equal(o.left && o.right, true); // sim resolves opposite as neutral
  s.keyUp('left');
  assert.equal(s.consume().left, false);
});

test('key repeat does not re-trigger attacks', () => {
  const s = new InputState();
  s.keyDown('kick');
  s.keyDown('kick', true);
  s.keyDown('kick', true);
  assert.equal(s.consume().kick, true);
  assert.equal(s.consume().kick, false);
});

test('clear() releases everything (blur / hidden / pause)', () => {
  const s = new InputState();
  s.keyDown('left');
  s.pointerDown(1, 'block');
  s.pointerDown(2, 'special');
  s.clear();
  const o = s.consume();
  assert.deepEqual(o, { left: false, right: false, block: false, punch: false, kick: false, special: false });
});

test('fixed-step accumulator: same sim steps at 60/120/144Hz, capped catch-up', () => {
  for (const hz of [60, 120, 144, 165]) {
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < hz; i++) {
      const r = accumulate(acc, 1000 / hz);
      acc = r.acc;
      steps += r.steps;
    }
    assert.ok(Math.abs(steps - 60) <= 1, `${hz}Hz -> ${steps}`);
  }
  const r = accumulate(0, 2000);
  assert.ok(r.steps <= 5);
  assert.ok(r.acc < STEP_MS);
});
