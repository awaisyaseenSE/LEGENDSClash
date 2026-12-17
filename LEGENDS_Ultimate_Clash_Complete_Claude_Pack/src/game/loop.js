// Single requestAnimationFrame loop with a fixed-timestep accumulator.
// Simulation runs at 60 Hz regardless of display refresh (60/120/144/165 Hz).
import { STEP_MS } from './combat.js';

export const MAX_STEPS_PER_FRAME = 5;

/** Pure accumulator helper (unit-testable). Returns number of steps to run. */
export function accumulate(acc, frameMs, step = STEP_MS, maxSteps = MAX_STEPS_PER_FRAME) {
  let a = acc + Math.min(frameMs, 250);
  let steps = 0;
  while (a >= step && steps < maxSteps) {
    a -= step;
    steps++;
  }
  if (steps === maxSteps && a >= step) a = a % step; // drop backlog: capped catch-up
  return { acc: a, steps, alpha: a / step };
}

export function createLoop({ step, frame }) {
  let raf = 0;
  let last = 0;
  let acc = 0;
  let running = false;
  const tick = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const dt = last ? now - last : STEP_MS;
    last = now;
    const r = accumulate(acc, dt);
    acc = r.acc;
    for (let i = 0; i < r.steps; i++) step(STEP_MS);
    frame(r.alpha, Math.min(dt, 100) / 1000, now);
  };
  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      acc = 0;
      raf = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    resetClock() {
      last = 0;
      acc = 0;
    },
    get running() {
      return running;
    },
  };
}
