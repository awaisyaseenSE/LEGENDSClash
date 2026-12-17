// Player input: independent keyboard and per-pointer touch states, merged into
// one sim input per step. Press actions (punch/kick/special) are edge events
// queued once per key-down / pointer-down; held actions are left/right/block.

export const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', KeyI: 'special',
};
const HELD = new Set(['left', 'right', 'block']);
const PRESS = new Set(['punch', 'kick', 'special']);

/** Pure per-pointer tracker. Each pointerId maps to one held action. */
export class PointerTracker {
  constructor() {
    this.map = new Map();
  }
  down(id, action) {
    this.map.set(id, action);
  }
  move(id, action) {
    if (this.map.has(id)) this.map.set(id, action);
  }
  up(id) {
    this.map.delete(id);
  }
  isHeld(action) {
    for (const a of this.map.values()) if (a === action) return true;
    return false;
  }
  clear() {
    this.map.clear();
  }
  get size() {
    return this.map.size;
  }
}

/** Pure merged input state. */
export class InputState {
  constructor() {
    this.keys = new Set(); // held key actions
    this.pointers = new PointerTracker();
    this.presses = { punch: 0, kick: 0, special: 0 };
    this.out = { left: false, right: false, block: false, punch: false, kick: false, special: false };
  }
  keyDown(action, repeat = false) {
    if (HELD.has(action)) this.keys.add(action);
    else if (PRESS.has(action) && !repeat) this.presses[action]++;
  }
  keyUp(action) {
    this.keys.delete(action);
  }
  pointerDown(id, action) {
    if (PRESS.has(action)) {
      this.presses[action]++;
      return;
    }
    this.pointers.down(id, action);
  }
  pointerMove(id, action) {
    this.pointers.move(id, action);
  }
  pointerUp(id) {
    this.pointers.up(id);
  }
  held(action) {
    return this.keys.has(action) || this.pointers.isHeld(action);
  }
  /** Snapshot for one sim step; consumes at most one queued press per action. */
  consume() {
    const o = this.out;
    o.left = this.held('left');
    o.right = this.held('right');
    o.block = this.held('block');
    for (const k of PRESS) {
      o[k] = this.presses[k] > 0;
      if (this.presses[k] > 0) this.presses[k] = 0; // collapse bursts: one attack per press window
    }
    return o;
  }
  clear() {
    this.keys.clear();
    this.pointers.clear();
    this.presses.punch = this.presses.kick = this.presses.special = 0;
  }
}

/**
 * Bind DOM sources. `isActive()` says whether battle input is live
 * (battle screen, not paused, no modal). Returns { state, dispose }.
 */
export function bindInput({ root = window, pad, buttons, isActive, onPause, onAnyInput }) {
  const state = new InputState();
  const cleanups = [];
  const on = (el, ev, fn, opts) => {
    el.addEventListener(ev, fn, opts);
    cleanups.push(() => el.removeEventListener(ev, fn, opts));
  };

  const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA');

  on(root, 'keydown', (e) => {
    if (!isActive()) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      onPause && onPause();
      return;
    }
    if (isTyping(document.activeElement)) return;
    const action = KEYMAP[e.code];
    if (!action) return;
    e.preventDefault(); // stops arrow scrolling only while battle is live
    state.keyDown(action, e.repeat);
    onAnyInput && onAnyInput('keyboard');
  });
  on(root, 'keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) state.keyUp(action);
  });

  // Movement pad: one element, direction from pointer position (finger can slide).
  if (pad) {
    const dirAt = (e) => {
      const r = pad.getBoundingClientRect();
      return e.clientX < r.left + r.width / 2 ? 'left' : 'right';
    };
    const setPadVisual = () => {
      pad.dataset.left = state.pointers.isHeld('left') ? '1' : '0';
      pad.dataset.right = state.pointers.isHeld('right') ? '1' : '0';
    };
    on(pad, 'pointerdown', (e) => {
      if (!isActive()) return;
      e.preventDefault();
      try {
        pad.setPointerCapture(e.pointerId);
      } catch {
        /* capture unsupported */
      }
      state.pointerDown(e.pointerId, dirAt(e));
      setPadVisual();
      onAnyInput && onAnyInput('touch');
    });
    on(pad, 'pointermove', (e) => {
      if (!state.pointers.map.has(e.pointerId)) return;
      state.pointerMove(e.pointerId, dirAt(e));
      setPadVisual();
    });
    const release = (e) => {
      state.pointerUp(e.pointerId);
      setPadVisual();
    };
    on(pad, 'pointerup', release);
    on(pad, 'pointercancel', release);
    on(pad, 'lostpointercapture', release);
    cleanups.push(() => {
      pad.dataset.left = '0';
      pad.dataset.right = '0';
    });
    state.onClearVisual = () => setPadVisual();
  }

  for (const btn of buttons) {
    const action = btn.dataset.action;
    on(btn, 'pointerdown', (e) => {
      if (!isActive()) return;
      e.preventDefault();
      if (!PRESS.has(action)) {
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      state.pointerDown(e.pointerId, action);
      btn.classList.add('is-down');
      onAnyInput && onAnyInput('touch');
    });
    const release = (e) => {
      state.pointerUp(e.pointerId);
      if (!state.pointers.isHeld(action)) btn.classList.remove('is-down');
    };
    on(btn, 'pointerup', (e) => {
      release(e);
      if (PRESS.has(action)) btn.classList.remove('is-down');
    });
    on(btn, 'pointercancel', release);
    on(btn, 'lostpointercapture', release);
    on(btn, 'pointerleave', (e) => {
      if (PRESS.has(action)) btn.classList.remove('is-down');
      else if (e.pointerType === 'mouse') release(e);
    });
    // Keyboard activation of a focused on-screen button (click with detail 0).
    // Pointer-originated clicks are ignored to avoid double attacks.
    on(btn, 'click', (e) => {
      if (e.detail !== 0 || !isActive()) return;
      if (PRESS.has(action)) state.presses[action]++;
    });
    on(btn, 'contextmenu', (e) => e.preventDefault());
  }

  const clearAll = () => {
    state.clear();
    for (const b of buttons) b.classList.remove('is-down');
    state.onClearVisual && state.onClearVisual();
  };

  return {
    state,
    clear: clearAll,
    dispose() {
      cleanups.forEach((c) => c());
      clearAll();
    },
  };
}
