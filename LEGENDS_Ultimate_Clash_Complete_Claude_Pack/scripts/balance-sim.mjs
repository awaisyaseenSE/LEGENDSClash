// Dev tool: CPU-vs-CPU round-robin to inspect balance. Usage: node scripts/balance-sim.mjs [difficulty] [seeds]
import { createMatch, stepMatch } from '../src/game/rounds.js';
import { createAI } from '../src/game/ai.js';
import { STEP_MS } from '../src/game/combat.js';
import { FIGHTERS } from '../src/config/fighters.js';
const diff = process.argv[2] || 'normal';
const seeds = +(process.argv[3] || 6);
const table = Object.fromEntries(FIGHTERS.map((f) => [f.id, { w: 0, l: 0, d: 0, specials: 0, hits: 0, blocks: 0, armor: 0, roundSec: 0, rounds: 0, ko: 0, time: 0 }]));
for (const a of FIGHTERS) for (const b of FIGHTERS) {
  if (a === b) continue;
  for (let s = 1; s <= seeds; s++) {
    const m = createMatch({ p1: a, p2: b });
    const ai0 = createAI({ difficulty: diff, seed: s * 31 + 1 }), ai1 = createAI({ difficulty: diff, seed: s * 17 + 3 });
    let activeMs = 0;
    while (m.phase !== 'matchOver') {
      const i0 = { ...ai0.update(m, 0, STEP_MS) }, i1 = { ...ai1.update(m, 1, STEP_MS) };
      if (m.phase === 'active') activeMs += STEP_MS;
      for (const e of stepMatch(m, [i0, i1], STEP_MS)) { const t = e.side !== undefined ? table[m.fighters[e.side].def.id] : null; if (t && e.type === 'special') t.specials++; if (t && e.type === 'hit') t.hits++; if (t && e.type === 'block') t.blocks++; if (t && e.type === 'armor') t.armor++; }
    }
    const w = m.result.winner;
    if (w === null) { table[a.id].d++; table[b.id].d++; } else { table[(w === 0 ? a : b).id].w++; table[(w === 0 ? b : a).id].l++; }
    for (const r of m.result.rounds) { table[a.id].rounds++; table[a.id][r.reason === 'ko' ? 'ko' : 'time']++; }
    table[a.id].roundSec += activeMs / 1000;
  }
}
console.log(`difficulty=${diff} seeds=${seeds}`);
for (const [id, t] of Object.entries(table)) console.log(id.padEnd(9), 'win%', ((100 * t.w) / (t.w + t.l + t.d)).toFixed(1).padStart(5), 'draws', t.d, 'specials/match', (t.specials / (2 * 9 * seeds)).toFixed(2), 'avgRoundSec', (t.roundSec / t.rounds).toFixed(1), 'KO%', ((100 * t.ko) / t.rounds).toFixed(0), 'hits/m', (t.hits / (2 * 9 * seeds)).toFixed(1), 'blocked/m', (t.blocks / (2 * 9 * seeds)).toFixed(1), 'armor/m', (t.armor / (2 * 9 * seeds)).toFixed(1));
