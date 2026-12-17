// Procedural pose library. Poses are flat Float32Arrays so blending is
// allocation-free. Convention (character faces +z):
//   spine/chest/neck/head x>0 leans forward; limbs x<0 swing forward;
//   knees x>0 bend; elbows x<0 bend. For y/z on paired joints, values are
//   written "outward positive" and mirrored automatically for the R side.
import { JOINTS } from './models.js';

export const EXTRAS = ['rootZ', 'rootY', 'rootRX', 'rootRY', 'rootRZ', 'flatL', 'flatR', 'lock'];
export const POSE_LEN = JOINTS.length * 3 + EXTRAS.length;
const JI = Object.fromEntries(JOINTS.map((j, i) => [j, i * 3]));
const EI = Object.fromEntries(EXTRAS.map((e, i) => [e, JOINTS.length * 3 + i]));
export const IDX = { joint: JI, extra: EI };

const RIGHT = new Set(['shR', 'elR', 'haR', 'thR', 'knR', 'anR']);

/** Build a flat pose from a sparse description. */
export function pose(desc, base) {
  const out = base ? Float32Array.from(base) : new Float32Array(POSE_LEN);
  if (!base) {
    out[EI.flatL] = 1;
    out[EI.flatR] = 1;
    out[EI.lock] = 1;
  }
  for (const k in desc) {
    const v = desc[k];
    if (k in EI) {
      out[EI[k]] = v;
      continue;
    }
    const i = JI[k];
    if (i === undefined) continue;
    const m = RIGHT.has(k) ? -1 : 1;
    out[i] = v[0];
    out[i + 1] = (v[1] || 0) * m;
    out[i + 2] = (v[2] || 0) * m;
  }
  return out;
}

export function lerpPose(out, a, b, t) {
  for (let i = 0; i < POSE_LEN; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

export const ease = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - (1 - t) * (1 - t),
  in: (t) => t * t,
};

// ---------- stances ----------
const STANCES = {
  karate: { crouch: 0.3, lead: -0.32, rear: 0.36, spread: 0.08, lean: 0.06, twist: -0.25, gL: [-1.15, -0.15, -1.55], gR: [-0.55, -0.2, -2.15], head: 0.05 },
  boxer: { crouch: 0.36, lead: -0.28, rear: 0.32, spread: 0.1, lean: 0.2, twist: -0.2, gL: [-0.95, -0.3, -2.1], gR: [-0.75, -0.32, -2.25], head: 0.18 },
  ninja: { crouch: 0.55, lead: -0.45, rear: 0.5, spread: 0.12, lean: 0.25, twist: -0.3, gL: [-1.25, -0.1, -1.1], gR: [-0.2, 0.25, -1.3], head: 0.1 },
  muaythai: { crouch: 0.2, lead: -0.25, rear: 0.28, spread: 0.06, lean: 0.02, twist: -0.12, gL: [-1.05, -0.25, -2.0], gR: [-0.95, -0.28, -2.05], head: 0.05 },
  cyber: { crouch: 0.2, lead: -0.24, rear: 0.3, spread: 0.1, lean: 0.04, twist: -0.18, gL: [-0.95, -0.15, -1.6], gR: [-0.6, -0.1, -1.8], head: 0.0 },
  kungfu: { crouch: 0.42, lead: -0.4, rear: 0.4, spread: 0.12, lean: 0.05, twist: -0.3, gL: [-1.4, -0.05, -0.55], gR: [-0.5, -0.25, -1.9], head: 0.02 },
  wrestler: { crouch: 0.5, lead: -0.3, rear: 0.36, spread: 0.18, lean: 0.32, twist: -0.12, gL: [-0.9, 0.35, -1.1], gR: [-0.85, 0.35, -1.15], head: 0.2 },
  street: { crouch: 0.24, lead: -0.26, rear: 0.3, spread: 0.08, lean: -0.02, twist: -0.22, gL: [-0.8, -0.1, -1.7], gR: [-0.35, -0.1, -1.6], head: -0.04 },
  tkd: { crouch: 0.26, lead: -0.3, rear: 0.38, spread: 0.06, lean: -0.04, twist: -0.4, gL: [-0.85, -0.15, -1.55], gR: [-0.45, -0.15, -1.75], head: 0.0 },
  power: { crouch: 0.18, lead: -0.2, rear: 0.26, spread: 0.12, lean: -0.04, twist: -0.15, gL: [-0.7, 0.05, -1.35], gR: [-0.35, 0.2, -0.9], head: -0.06 },
};

function stanceDesc(st, o = {}) {
  const c = st.crouch + (o.crouch || 0);
  const lead = st.lead + (o.lead || 0);
  const rear = st.rear + (o.rear || 0);
  return {
    hips: [0, st.twist, 0],
    spine: [st.lean * 0.6 + (o.lean || 0), -st.twist * 0.5, 0],
    chest: [st.lean * 0.4, -st.twist * 0.3 + (o.chestY || 0), 0],
    neck: [0, 0, 0],
    head: [st.head, -st.twist * 0.2, 0],
    thL: [lead - c * 0.5, 0, st.spread],
    knL: [c * 1.05, 0, 0],
    thR: [rear - c * 0.5, 0, st.spread],
    knR: [c * 1.05, 0, 0],
    shL: [st.gL[0] + (o.armL || 0), 0, st.gL[1]],
    elL: [st.gL[2] + (o.elL || 0), 0, 0],
    shR: [st.gR[0] + (o.armR || 0), 0, st.gR[1]],
    elR: [st.gR[2] + (o.elR || 0), 0, 0],
  };
}

/** Build all named poses for a fighter definition. */
export function buildPoses(def) {
  const mo = def.motion;
  const st = STANCES[mo.stance] || STANCES.karate;
  const P = {};
  const D = (o) => stanceDesc(st, o);
  P.stance = pose(D());
  P.stanceB = pose(D({ crouch: 0.05, armL: 0.06, armR: -0.05, elL: -0.06 }));
  // walk cycle (forward); legs scissor
  P.walkA = pose({ ...D({ lead: -0.3, rear: 0.25 }), knL: [st.crouch + 0.1, 0, 0], knR: [st.crouch + 0.45, 0, 0] });
  P.walkB = pose({ ...D({ lead: 0.22, rear: -0.28 }), knL: [st.crouch + 0.5, 0, 0], knR: [st.crouch + 0.1, 0, 0] });
  // block: forearms raised in front of face
  P.block = pose({ ...D({ crouch: 0.08 }), spine: [0.18, 0, 0], chest: [0.1, 0.1, 0], head: [0.25, 0, 0], shL: [-1.3, 0, -0.45], elL: [-1.85, 0, 0], shR: [-1.25, 0, -0.5], elR: [-1.9, 0, 0] });
  P.blockHit = pose({ ...D({ crouch: 0.12 }), spine: [0.02, 0, 0], chest: [-0.1, 0.1, 0], head: [0.1, 0, 0], shL: [-1.2, 0, -0.45], elL: [-1.95, 0, 0], shR: [-1.15, 0, -0.5], elR: [-2.0, 0, 0], rootZ: -0.04 });
  P.hurt = pose({ ...D({ crouch: 0.1 }), spine: [-0.35, 0.15, 0.05], chest: [-0.25, 0.1, 0], head: [-0.45, 0.2, 0], shL: [-0.4, 0, 0.5], elL: [-0.6, 0, 0], shR: [-0.2, 0, 0.6], elR: [-0.5, 0, 0], rootZ: -0.06 });
  P.ko = pose({
    hips: [0, 0, 0], spine: [-0.1, 0, 0], chest: [0, 0, 0], head: [-0.3, 0.5, 0],
    shL: [-0.2, 0, 1.3], elL: [-0.4, 0, 0], shR: [0.1, 0, 1.0], elR: [-0.8, 0, 0],
    thL: [-0.25, 0, 0.12], knL: [0.5, 0, 0], thR: [0.0, 0, 0.1], knR: [0.15, 0, 0],
    rootRX: -1.5, rootY: 0.1, rootZ: -0.15, lock: 0, flatL: 0, flatR: 0,
  });

  // ---------- punch ----------
  const pType = mo.punch;
  if (pType === 'jab') {
    P.punchWind = pose({ ...D(), chest: [st.lean * 0.4, 0.15, 0], shL: [-0.9, 0, -0.2], elL: [-2.0, 0, 0] });
    P.punchHit = pose({ ...D({ lead: -0.1 }), hips: [0, st.twist - 0.25, 0], chest: [0.05, -0.45, 0], shL: [-1.55, 0, -0.08], elL: [-0.06, 0, 0], rootZ: 0.08 });
  } else if (pType === 'hook') {
    P.punchWind = pose({ ...D(), chest: [st.lean * 0.4, -0.35, 0], shR: [-0.5, 0, 0.6], elR: [-1.6, 0, 0] });
    P.punchHit = pose({ ...D({ lead: -0.08 }), hips: [0, 0.25, 0], spine: [0.15, 0.25, 0], chest: [0.1, 0.55, 0], shR: [-1.45, 0, 0.6], elR: [-1.15, 0, 0], rootZ: 0.1 });
  } else if (pType === 'palm') {
    P.punchWind = pose({ ...D(), chest: [st.lean * 0.4, -0.3, 0], shR: [-0.3, 0, 0.1], elR: [-2.2, 0, 0] });
    P.punchHit = pose({ ...D({ lead: -0.1, crouch: 0.06 }), hips: [0, 0.2, 0], chest: [0.08, 0.55, 0], shR: [-1.55, 0, -0.15], elR: [-0.12, 0, 0], haR: [0.9, 0, 0], shL: [-0.6, 0, 0.2], elL: [-1.8, 0, 0], rootZ: 0.12 });
  } else {
    P.punchWind = pose({ ...D(), chest: [st.lean * 0.4, -0.3, 0], shR: [-0.45, 0, 0.15], elR: [-2.15, 0, 0] });
    P.punchHit = pose({ ...D({ lead: -0.12, rear: 0.1 }), hips: [0, 0.2, 0], spine: [0.1, 0.15, 0], chest: [0.08, 0.5, 0], shR: [-1.55, 0, -0.14], elR: [-0.06, 0, 0], rootZ: 0.12 });
  }

  // ---------- kick (rear/right leg) ----------
  const kType = mo.kick;
  const kick = {
    front: [{ thR: [-1.4, 0, 0], knR: [2.0, 0, 0], spine: [-0.05, 0, 0] }, { thR: [-1.55, 0, 0], knR: [0.08, 0, 0], anR: [0.6, 0, 0], spine: [-0.25, 0, 0], chest: [-0.1, 0, 0], flatR: 0, rootZ: 0.1 }],
    side: [{ hips: [0, 0.6, 0], thR: [-1.2, 0, 0.3], knR: [2.1, 0, 0] }, { hips: [0, 0.9, 0], spine: [-0.1, -0.5, -0.35], chest: [0, -0.3, 0], thR: [-1.5, 0, 0.6], knR: [0.05, 0, 0], flatR: 0, rootZ: 0.06 }],
    round: [{ hips: [0, 0.5, 0], thR: [-1.0, 0, 0.6], knR: [2.0, 0, 0] }, { hips: [0, 1.0, 0], spine: [-0.1, -0.55, -0.3], chest: [0, -0.3, 0], thR: [-1.35, 0, 0.75], knR: [0.15, 0, 0], flatR: 0, rootZ: 0.08 }],
    high: [{ hips: [0, 0.6, 0], thR: [-1.4, 0, 0.6], knR: [2.1, 0, 0] }, { hips: [0, 1.05, 0], spine: [-0.25, -0.6, -0.35], chest: [-0.05, -0.3, 0], thR: [-2.0, 0, 0.65], knR: [0.1, 0, 0], flatR: 0, rootZ: 0.06 }],
    push: [{ thR: [-1.3, 0, 0.1], knR: [1.9, 0, 0], spine: [-0.1, 0, 0] }, { thR: [-1.25, 0, 0.1], knR: [0.25, 0, 0], anR: [-0.3, 0, 0], spine: [-0.22, 0, 0], flatR: 0, rootZ: 0.12 }],
    stomp: [{ thR: [-1.6, 0, 0.15], knR: [1.8, 0, 0], spine: [-0.15, 0, 0], shL: [-0.6, 0, 0.6], shR: [-0.5, 0, 0.7] }, { thR: [-0.95, 0, 0.1], knR: [0.2, 0, 0], spine: [0.15, 0, 0], flatR: 0.5, rootZ: 0.18 }],
  }[kType] || null;
  const [kw, kh] = kick || [{}, {}];
  P.kickWind = pose({ ...D({ crouch: -0.1 }), ...kw, knL: [st.crouch * 0.7, 0, 0], thL: [st.lead * 0.3, 0, st.spread] });
  P.kickHit = pose({ ...D({ crouch: -0.15 }), ...kh, knL: [0.15, 0, 0], thL: [0.05, 0, st.spread * 0.5] });

  // ---------- reactions, knockdown, dash ----------
  P.hurtHigh = P.hurt;
  P.hurtMid = pose({ ...D({ crouch: 0.22 }), spine: [0.55, -0.1, 0], chest: [0.3, 0, 0], head: [0.35, 0, 0], shL: [-0.9, 0, -0.25], elL: [-1.9, 0, 0], shR: [-0.8, 0, -0.3], elR: [-2.0, 0, 0], rootZ: -0.1 });
  P.getupCrouch = pose({ ...D({ crouch: 0.75 }), spine: [0.55, 0, 0], chest: [0.2, 0, 0], head: [-0.2, 0, 0], shL: [-0.9, 0, 0.2], elL: [-0.4, 0, 0], shR: [-0.3, 0, 0.3], elR: [-0.6, 0, 0] });
  P.dash = pose({ ...D({ lead: -0.45, rear: 0.5, crouch: 0.12 }), spine: [0.35, 0, 0], chest: [0.1, 0, 0], head: [-0.15, 0, 0] });
  P.backdash = pose({ ...D({ lead: 0.15, rear: -0.1, crouch: 0.15 }), spine: [-0.25, 0, 0], head: [0.1, 0, 0], rootZ: -0.05 });

  // ---------- strings ----------
  // punch2: the other hand
  if (pType === 'jab') {
    P.punch2Wind = pose({ ...D(), chest: [st.lean * 0.4, -0.35, 0], shR: [-0.45, 0, 0.15], elR: [-2.15, 0, 0] });
    P.punch2Hit = pose({ ...D({ lead: -0.15, rear: 0.12 }), hips: [0, 0.25, 0], spine: [0.12, 0.2, 0], chest: [0.08, 0.6, 0], shR: [-1.58, 0, -0.14], elR: [-0.05, 0, 0], rootZ: 0.14 });
  } else {
    P.punch2Wind = pose({ ...D(), chest: [st.lean * 0.4, 0.3, 0], shL: [-0.6, 0, 0.1], elL: [-2.1, 0, 0] });
    P.punch2Hit = pose({ ...D({ lead: -0.18 }), hips: [0, st.twist - 0.3, 0], spine: [0.12, -0.25, 0], chest: [0.06, -0.55, 0], shL: [-1.58, 0, -0.1], elL: [-0.05, 0, 0], shR: [-0.7, 0, -0.2], elR: [-2.1, 0, 0], rootZ: 0.14 });
  }
  const finP = {
    uppercut: [{ crouch: 0.32, spine: [0.45, -0.45, 0], chest: [0.15, -0.35, 0], shR: [0.25, 0, 0.3], elR: [-1.8, 0, 0] }, { crouch: -0.2, spine: [-0.2, 0.45, 0], chest: [-0.12, 0.45, 0], shR: [-2.7, 0, -0.1], elR: [-0.8, 0, 0], shL: [-0.7, 0, 0.3], elL: [-1.9, 0, 0], head: [-0.3, 0, 0], rootZ: 0.16 }],
    hook: [{ crouch: 0.1, chest: [0.1, -0.7, 0], hips: [0, -0.3, 0], shR: [-0.6, 0, 0.9], elR: [-1.3, 0, 0] }, { crouch: 0.12, hips: [0, 0.45, 0], spine: [0.2, 0.35, 0], chest: [0.12, 0.75, 0], shR: [-1.45, 0, 0.75], elR: [-1.15, 0, 0], shL: [-0.6, 0, 0.2], elL: [-2.0, 0, 0], rootZ: 0.16 }],
    backfist: [{ hips: [0, -0.6, 0], chest: [0, -0.7, 0], shL: [-1.0, 0, -0.5], elL: [-2.2, 0, 0] }, { hips: [0, -0.9, 0], spine: [0.05, -0.4, 0], chest: [0, -0.7, 0], shL: [-1.55, 0, 0.55], elL: [-0.15, 0, 0], shR: [-0.6, 0, 0.3], elR: [-1.9, 0, 0], head: [0, -0.3, 0], rootZ: 0.14 }],
    elbow: [{ chest: [0.05, -0.5, 0], shR: [-1.8, 0, 0.6], elR: [-2.5, 0, 0] }, { crouch: 0.12, hips: [0, 0.4, 0], spine: [0.25, 0.3, 0], chest: [0.15, 0.7, 0], shR: [-1.45, 0, 0.35], elR: [-2.45, 0, 0], shL: [-0.7, 0, 0.2], elL: [-2.0, 0, 0], rootZ: 0.2 }],
    hammer: [{ crouch: -0.15, spine: [-0.3, 0, 0], chest: [-0.15, 0, 0], shL: [-2.9, 0, -0.25], elL: [-0.6, 0, 0], shR: [-2.9, 0, -0.25], elR: [-0.6, 0, 0], head: [-0.25, 0, 0] }, { crouch: 0.3, spine: [0.6, 0, 0], chest: [0.25, 0, 0], shL: [-1.15, 0, -0.3], elL: [-0.3, 0, 0], shR: [-1.15, 0, -0.3], elR: [-0.3, 0, 0], head: [-0.3, 0, 0], rootZ: 0.16 }],
    palm: [{ crouch: 0.12, shL: [0.45, 0, 0.3], elL: [-1.7, 0, 0], shR: [0.45, 0, 0.3], elR: [-1.7, 0, 0] }, { crouch: 0.22, lead: -0.25, spine: [0.2, 0, 0], shL: [-1.55, 0, -0.2], elL: [-0.05, 0, 0], haL: [1.0, 0, 0], shR: [-1.55, 0, -0.25], elR: [-0.05, 0, 0], haR: [1.0, 0, 0], rootZ: 0.18 }],
  }[mo.finP || 'uppercut'];
  const withStance = (o) => {
    const { crouch = 0, lead = 0, ...rest } = o;
    return { ...D({ crouch, lead }), ...rest };
  };
  P.punch3Wind = pose(withStance(finP[0]));
  P.punch3Hit = pose(withStance(finP[1]));
  const finK = {
    round: [{ hips: [0, 0.6, 0], thR: [-1.3, 0, 0.7], knR: [2.1, 0, 0] }, { hips: [0, 1.1, 0], spine: [-0.28, -0.6, -0.4], chest: [-0.05, -0.3, 0], thR: [-2.05, 0, 0.7], knR: [0.08, 0, 0], flatR: 0, rootZ: 0.08 }],
    front: [{ thR: [-1.6, 0, 0], knR: [2.1, 0, 0], spine: [-0.1, 0, 0] }, { thR: [-1.95, 0, 0], knR: [0.05, 0, 0], anR: [0.4, 0, 0], spine: [-0.38, 0, 0], chest: [-0.12, 0, 0], flatR: 0, rootZ: 0.14 }],
    side: [{ hips: [0, 0.7, 0], thR: [-1.4, 0, 0.4], knR: [2.2, 0, 0] }, { hips: [0, 1.0, 0], spine: [-0.15, -0.55, -0.5], chest: [0, -0.3, 0], thR: [-1.75, 0, 0.75], knR: [0.03, 0, 0], flatR: 0, rootZ: 0.08 }],
    axe: [{ thR: [-2.7, 0, 0.2], knR: [0.05, 0, 0], spine: [-0.3, 0, 0], flatR: 0, shL: [-1.0, 0, 0.3], shR: [-0.6, 0, 0.6] }, { thR: [-1.25, 0, 0.1], knR: [0.05, 0, 0], spine: [0.15, 0, 0], flatR: 0.3, rootZ: 0.16 }],
  }[mo.finK || 'round'];
  P.kick2Wind = pose({ ...D({ crouch: -0.12 }), ...finK[0], knL: [st.crouch * 0.6, 0, 0], thL: [st.lead * 0.3, 0, st.spread] });
  P.kick2Hit = pose({ ...D({ crouch: -0.18 }), ...finK[1], knL: [0.12, 0, 0], thL: [0.05, 0, st.spread * 0.5] });
  const pkk = {
    knee: [{ thR: [0.4, 0, 0], knR: [0.9, 0, 0], shL: [-1.8, 0, -0.2], elL: [-1.2, 0, 0], shR: [-1.8, 0, -0.25], elR: [-1.2, 0, 0] }, { thR: [-1.85, 0, 0], knR: [2.3, 0, 0], anR: [0.5, 0, 0], flatR: 0, spine: [-0.15, 0, 0], shL: [-1.1, 0, -0.35], elL: [-1.3, 0, 0], shR: [-1.05, 0, -0.35], elR: [-1.3, 0, 0], rootZ: 0.16 }],
    side: [{ hips: [0, 0.6, 0], thR: [-1.2, 0, 0.3], knR: [2.1, 0, 0] }, { hips: [0, 0.95, 0], spine: [-0.1, -0.5, -0.35], chest: [0, -0.3, 0], thR: [-1.45, 0, 0.6], knR: [0.05, 0, 0], flatR: 0, rootZ: 0.1 }],
    front: [{ thR: [-1.3, 0, 0], knR: [2.0, 0, 0] }, { thR: [-1.5, 0, 0], knR: [0.08, 0, 0], anR: [0.6, 0, 0], spine: [-0.22, 0, 0], flatR: 0, rootZ: 0.14 }],
  }[mo.pk || 'front'];
  P.pkickWind = pose({ ...D({ crouch: -0.08 }), ...pkk[0], knL: [st.crouch * 0.6, 0, 0], thL: [st.lead * 0.3, 0, st.spread] });
  P.pkickHit = pose({ ...D({ crouch: -0.12 }), ...pkk[1], knL: [0.15, 0, 0], thL: [0.05, 0, st.spread * 0.5] });

  // ---------- victory ----------
  const vic = {
    fistRaise: [{ shR: [-2.9, 0, 0.2], elR: [-0.25, 0, 0], shL: [-0.3, 0, 0.25], elL: [-1.2, 0, 0], head: [-0.2, 0, 0] }, { shR: [-3.0, 0, 0.1], elR: [-0.1, 0, 0], shL: [-0.25, 0, 0.3], elL: [-1.3, 0, 0], head: [-0.25, 0, 0] }],
    flex: [{ shL: [-0.1, 0, 1.45], elL: [0, 0, 1.6], shR: [-0.1, 0, 1.45], elR: [0, 0, 1.6], chest: [-0.12, 0, 0] }, { shL: [-0.25, 0, 1.3], elL: [0, 0, 1.9], shR: [-0.25, 0, 1.3], elR: [0, 0, 1.9], chest: [-0.18, 0, 0] }],
    armsCrossed: [{ shL: [-0.75, 0, -0.35], elL: [-1.75, 0.4, 0], shR: [-0.7, 0, -0.38], elR: [-1.75, 0.4, 0], head: [-0.12, 0, 0] }, { shL: [-0.78, 0, -0.35], elL: [-1.78, 0.4, 0], shR: [-0.73, 0, -0.38], elR: [-1.78, 0.4, 0], head: [-0.16, 0.15, 0] }],
    glovesUp: [{ shL: [-2.8, 0, 0.5], elL: [-0.5, 0, 0], shR: [-2.8, 0, 0.5], elR: [-0.5, 0, 0], head: [-0.25, 0, 0] }, { shL: [-2.95, 0, 0.35], elL: [-0.3, 0, 0], shR: [-2.95, 0, 0.35], elR: [-0.3, 0, 0], head: [-0.3, 0, 0] }],
    salute: [{ shR: [-1.0, 0, 1.2], elR: [0, 0, 2.2], shL: [-0.1, 0, 0.15], elL: [-0.2, 0, 0] }, { shR: [-1.05, 0, 1.25], elR: [0, 0, 2.25], shL: [-0.1, 0, 0.15], elL: [-0.25, 0, 0], head: [-0.06, 0, 0] }],
    bow: [{ spine: [0.35, 0, 0], head: [0.3, 0, 0], shR: [-1.2, 0, -0.45], elR: [-1.5, 0, 0], shL: [-1.25, 0, -0.4], elL: [-1.4, 0, 0] }, { spine: [0.1, 0, 0], head: [0.05, 0, 0], shR: [-1.25, 0, -0.45], elR: [-1.5, 0, 0], shL: [-1.3, 0, -0.4], elL: [-1.4, 0, 0] }],
    point: [{ shR: [-1.9, 0, 0.1], elR: [-0.05, 0, 0], shL: [-0.2, 0, 0.5], elL: [-1.4, 0, 0], head: [-0.1, -0.2, 0] }, { shR: [-1.95, 0, 0.05], elR: [-0.1, 0, 0], shL: [-0.2, 0, 0.55], elL: [-1.5, 0, 0], head: [-0.15, -0.25, 0] }],
    kickPose: [{ thR: [-2.1, 0, 0.5], knR: [0.1, 0, 0], hips: [0, 0.9, 0], spine: [-0.25, -0.5, -0.3], shL: [-1.0, 0, -0.2], elL: [-1.6, 0, 0], shR: [-0.6, 0, 0.6], elR: [-1.2, 0, 0], flatR: 0, knL: [0.1, 0, 0] }, { thR: [-2.15, 0, 0.5], knR: [0.08, 0, 0], hips: [0, 0.92, 0], spine: [-0.28, -0.5, -0.32], shL: [-1.05, 0, -0.2], elL: [-1.6, 0, 0], shR: [-0.6, 0, 0.65], elR: [-1.2, 0, 0], flatR: 0, knL: [0.12, 0, 0] }],
  }[mo.victory] || [{}, {}];
  const up = { crouch: -st.crouch + 0.08, lean: -st.lean * 0.6 };
  P.victoryA = pose({ ...D(up), hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], ...vic[0] });
  P.victoryB = pose({ ...D(up), hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], ...vic[1] });

  // ---------- special ----------
  Object.assign(P, specialPoses(def.moves.special.type, D, st));
  return P;
}

function specialPoses(type, D, st) {
  const P = {};
  switch (type) {
    case 'palm':
      P.spWind = pose({ ...D({ crouch: 0.12 }), chest: [0, -0.55, 0], shR: [0.35, 0, 0.2], elR: [-1.9, 0, 0], shL: [-1.4, 0, -0.1], elL: [-0.4, 0, 0], haL: [0.9, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.18, lead: -0.2, rear: 0.25 }), hips: [0, 0.25, 0], spine: [0.2, 0.2, 0], chest: [0.12, 0.6, 0], shR: [-1.6, 0, -0.1], elR: [-0.05, 0, 0], haR: [1.1, 0, 0], shL: [-0.4, 0, 0.3], elL: [-1.9, 0, 0], rootZ: 0.15 });
      break;
    case 'uppercut':
      P.spWind = pose({ ...D({ crouch: 0.35 }), spine: [0.4, -0.4, 0], chest: [0.2, -0.3, 0], shR: [0.2, 0, 0.3], elR: [-1.7, 0, 0], head: [0.1, 0, 0] });
      P.spHit = pose({ ...D({ crouch: -0.25 }), spine: [-0.25, 0.4, 0], chest: [-0.15, 0.4, 0], shR: [-2.75, 0, -0.1], elR: [-0.7, 0, 0], shL: [-0.7, 0, 0.3], elL: [-1.9, 0, 0], head: [-0.35, 0, 0], rootZ: 0.12 });
      break;
    case 'dash':
      P.spWind = pose({ ...D({ crouch: 0.3 }), spine: [0.55, 0, 0], chest: [0.2, 0, 0], shR: [0.9, 0, 0.3], elR: [-0.3, 0, 0], shL: [0.7, 0, 0.3], elL: [-0.3, 0, 0], head: [-0.3, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.25, lead: -0.35, rear: 0.3 }), spine: [0.5, 0.3, 0], chest: [0.15, 0.5, 0], shR: [-1.6, 0, 0.5], elR: [-0.05, 0, 0], shL: [0.8, 0, 0.35], elL: [-0.3, 0, 0], head: [-0.35, 0, 0], rootZ: 0.15 });
      break;
    case 'knee':
      P.spWind = pose({ ...D({ crouch: 0.05 }), shL: [-1.9, 0, -0.2], elL: [-1.2, 0, 0], shR: [-1.9, 0, -0.25], elR: [-1.2, 0, 0], thR: [0.5, 0, 0], knR: [0.8, 0, 0], spine: [-0.1, 0, 0] });
      P.spHit = pose({ ...D({ crouch: -0.2 }), thR: [-1.95, 0, 0], knR: [2.3, 0, 0], anR: [0.5, 0, 0], flatR: 0, knL: [0.05, 0, 0], thL: [0.25, 0, 0], spine: [-0.2, 0, 0], shL: [-1.2, 0, -0.35], elL: [-1.3, 0, 0], shR: [-1.15, 0, -0.35], elR: [-1.3, 0, 0], rootZ: 0.15 });
      break;
    case 'burst':
      P.spWind = pose({ ...D({ crouch: 0.15 }), shL: [0.5, 0, 0.35], elL: [-1.6, 0, 0], shR: [0.5, 0, 0.35], elR: [-1.6, 0, 0], chest: [-0.1, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.2, lead: -0.1 }), shL: [-1.55, 0, -0.2], elL: [-0.05, 0, 0], haL: [1.0, 0, 0], shR: [-1.55, 0, -0.25], elR: [-0.05, 0, 0], haR: [1.0, 0, 0], spine: [0.15, 0, 0], chest: [0.05, 0, 0], rootZ: 0.06 });
      break;
    case 'spiral':
      P.spWind = pose({ ...D({ crouch: 0.15 }), chest: [0, -0.5, 0], shR: [-0.8, 0, 0.8], elR: [-1.2, 0, 0], shL: [-1.6, 0, 0.3], elL: [-0.6, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.2, lead: -0.15 }), hips: [0, 0.3, 0], chest: [0.1, 0.6, 0], shR: [-1.55, 0, -0.1], elR: [-0.05, 0, 0], haR: [1.0, 0, 0], shL: [-0.5, 0, 0.3], elL: [-1.8, 0, 0], rootZ: 0.12 });
      P.spHit2 = pose({ ...D({ crouch: 0.22, lead: -0.25 }), hips: [0, -0.35, 0], chest: [0.1, -0.6, 0], shL: [-1.55, 0, -0.1], elL: [-0.05, 0, 0], haL: [1.0, 0, 0], shR: [-0.5, 0, 0.3], elR: [-1.8, 0, 0], rootZ: 0.16 });
      break;
    case 'slam':
      P.spWind = pose({ ...D({ crouch: -0.2 }), spine: [-0.3, 0, 0], chest: [-0.2, 0, 0], shL: [-2.95, 0, -0.25], elL: [-0.5, 0, 0], shR: [-2.95, 0, -0.25], elR: [-0.5, 0, 0], head: [-0.3, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.45, lead: -0.2 }), spine: [0.75, 0, 0], chest: [0.3, 0, 0], shL: [-1.1, 0, -0.25], elL: [-0.2, 0, 0], shR: [-1.1, 0, -0.25], elR: [-0.2, 0, 0], head: [-0.4, 0, 0], rootZ: 0.12 });
      break;
    case 'rush':
      P.spFeint = pose({ ...D({ crouch: -0.05, lean: -0.3 }), shL: [-0.3, 0, 0.3], elL: [-0.8, 0, 0], shR: [-0.2, 0, 0.35], elR: [-0.6, 0, 0], head: [-0.15, 0.2, 0] });
      P.spWind = pose({ ...D({ crouch: 0.15 }), spine: [0.45, 0, 0], chest: [0.1, -0.4, 0], shR: [-0.3, 0, 0.2], elR: [-2.1, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.15, lead: -0.3, rear: 0.35 }), hips: [0, 0.3, 0], spine: [0.3, 0.2, 0], chest: [0.1, 0.6, 0], shR: [-1.6, 0, -0.12], elR: [-0.05, 0, 0], shL: [-0.5, 0, 0.3], elL: [-1.9, 0, 0], rootZ: 0.2 });
      break;
    case 'spin':
      P.spWind = pose({ ...D({ crouch: 0.05 }), hips: [0, -0.8, 0], chest: [0, -0.4, 0], shL: [-0.6, 0, 0.9], elL: [-1.0, 0, 0], shR: [-0.6, 0, 0.9], elR: [-1.0, 0, 0] });
      P.spHit = pose({ ...D({ crouch: -0.2 }), hips: [0, 1.15, 0], spine: [-0.3, -0.55, -0.45], chest: [-0.05, -0.3, 0], thR: [-1.75, 0, 0.75], knR: [0.05, 0, 0], flatR: 0, knL: [0.1, 0, 0], shL: [-0.9, 0, 0.5], elL: [-1.4, 0, 0], shR: [-0.3, 0, 1.0], elR: [-0.6, 0, 0], rootZ: 0.06 });
      break;
    case 'charge':
    default:
      P.spWind = pose({ ...D({ crouch: 0.25 }), spine: [0.2, -0.3, 0], chest: [0.1, -0.2, 0], shL: [0.3, 0, 0.1], elL: [-1.7, 0, 0], shR: [0.4, 0, 0.1], elR: [-1.7, 0, 0], head: [0.1, 0, 0] });
      P.spHit = pose({ ...D({ crouch: 0.25, lead: -0.25 }), spine: [0.25, 0.15, 0], chest: [0.1, 0.25, 0], shL: [-1.55, 0, -0.3], elL: [-0.1, 0, 0], haL: [0.9, 0, 0], shR: [-1.55, 0, -0.32], elR: [-0.1, 0, 0], haR: [0.9, 0, 0], rootZ: 0.18 });
      break;
  }
  if (!P.spHit2) P.spHit2 = P.spHit;
  return P;
}

/** Keyframe timeline for an attack: [[timeMs, poseName], ...]. */
export function attackTimeline(moveId, m, specialType) {
  const S = m.startup;
  const A = m.active;
  const T = m.total;
  if (moveId === 'punch2' || moveId === 'punch3' || moveId === 'kick2' || moveId === 'pkick') {
    // string follow-ups start from the previous hit pose: go straight to the wind-up
    return [[0, moveId + 'Wind'], [S * 0.55, moveId + 'Wind'], [S, moveId + 'Hit'], [S + A + m.recovery * 0.3, moveId + 'Hit'], [T, 'stance']];
  }
  if (moveId !== 'special') {
    return [[0, 'stance'], [S * 0.55, moveId + 'Wind'], [S, moveId + 'Hit'], [S + A + m.recovery * 0.25, moveId + 'Hit'], [T, 'stance']];
  }
  switch (specialType) {
    case 'spiral': {
      const h2 = S + (m.hits[1] ? m.hits[1].at : A * 0.5);
      return [[0, 'stance'], [S * 0.7, 'spWind'], [S, 'spHit'], [h2 - 40, 'spHit'], [h2, 'spHit2'], [S + A + 80, 'spHit2'], [T, 'stance']];
    }
    case 'rush':
      return [[0, 'stance'], [120, 'spFeint'], [Math.max(160, S * 0.82), 'spWind'], [S, 'spHit'], [S + A + 100, 'spHit'], [T, 'stance']];
    case 'dash':
      return [[0, 'stance'], [S * 0.5, 'spWind'], [S, 'spHit'], [S + A + 120, 'spHit'], [T, 'stance']];
    default:
      return [[0, 'stance'], [S * 0.72, 'spWind'], [S * 0.9, 'spWind'], [S, 'spHit'], [S + A + 120, 'spHit'], [T, 'stance']];
  }
}
