// Versioned local progress (no personal data). Falls back to memory when
// localStorage is unavailable (private mode, sandboxed iframe, quota).
export const STORAGE_KEY = 'legends-clash:v1';

const FIGHTER_IDS = ['ryuzo', 'titan', 'shadow', 'blaze', 'cyberx', 'luna', 'brutus', 'ghost', 'storm', 'overlord'];

export function defaults(prefersReducedMotion = false) {
  return {
    version: 1,
    record: { wins: 0, losses: 0, draws: 0, streak: 0, best: 0 },
    settings: { muted: false, reducedMotion: prefersReducedMotion, quality: 'auto', touch: 'auto', portraitOk: false },
    last: { fighter: 'ryuzo', cpu: 'titan', arena: 'temple', difficulty: 'normal' },
  };
}

const int = (v, d = 0) => (Number.isFinite(v) && v >= 0 && v < 1e7 ? Math.floor(v) : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Validate untrusted parsed data into a clean state object. */
export function sanitize(raw, prefersReducedMotion = false) {
  const d = defaults(prefersReducedMotion);
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return d;
  const r = raw.record || {};
  const s = raw.settings || {};
  const l = raw.last || {};
  return {
    version: 1,
    record: { wins: int(r.wins), losses: int(r.losses), draws: int(r.draws), streak: int(r.streak), best: int(r.best) },
    settings: {
      muted: bool(s.muted, d.settings.muted),
      reducedMotion: bool(s.reducedMotion, d.settings.reducedMotion),
      quality: oneOf(s.quality, ['low', 'auto', 'high'], 'auto'),
      touch: oneOf(s.touch, ['auto', 'on', 'off'], 'auto'),
      portraitOk: bool(s.portraitOk, false),
    },
    last: {
      fighter: oneOf(l.fighter, FIGHTER_IDS, d.last.fighter),
      cpu: oneOf(l.cpu, [...FIGHTER_IDS, 'random'], d.last.cpu),
      arena: oneOf(l.arena, ['temple', 'rooftop'], d.last.arena),
      difficulty: oneOf(l.difficulty, ['easy', 'normal', 'hard'], d.last.difficulty),
    },
  };
}

export function createStore(backend, prefersReducedMotion = false) {
  let memory = null;
  let persistent = true;
  let data;
  const read = () => {
    try {
      const txt = backend && backend.getItem(STORAGE_KEY);
      return txt ? JSON.parse(txt) : null;
    } catch {
      persistent = false;
      return null;
    }
  };
  data = sanitize(read(), prefersReducedMotion);
  const write = () => {
    memory = JSON.stringify(data);
    if (!persistent || !backend) return;
    try {
      backend.setItem(STORAGE_KEY, memory);
    } catch {
      persistent = false; // quota / disabled: keep playing from memory
    }
  };
  return {
    get data() {
      return data;
    },
    get persistent() {
      return persistent && !!backend;
    },
    setSetting(k, v) {
      data.settings[k] = v;
      write();
    },
    setLast(patch) {
      Object.assign(data.last, patch);
      write();
    },
    /** outcome: 'win' | 'loss' | 'draw'. Caller guarantees once per match. */
    recordResult(outcome) {
      const r = data.record;
      if (outcome === 'win') {
        r.wins++;
        r.streak++;
        r.best = Math.max(r.best, r.streak);
      } else if (outcome === 'loss') {
        r.losses++;
        r.streak = 0;
      } else {
        r.draws++;
      }
      write();
      return { ...r };
    },
    resetRecord() {
      data.record = defaults().record;
      write();
    },
  };
}

export function safeLocalStorage() {
  try {
    const ls = window.localStorage;
    const probe = '__lc_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}
