// Maps combat events + move phases to visual effects and camera feedback.
// Effect footprints for specials are sized from the actual move reach so the
// visible effect matches the hitbox.
import * as THREE from 'three';
import { FX_COLORS } from './effects.js';
import { movePhase } from '../game/combat.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

export class FxDirector {
  constructor(stage) {
    this.stage = stage;
    this.fx = stage.effects;
    this.last = [{ phase: null, id: null, t: 0, streakT: 0 }, { phase: null, id: null, t: 0, streakT: 0 }];
  }

  reset() {
    for (const l of this.last) {
      l.phase = null;
      l.id = null;
      l.streakT = 0;
    }
    this.fx.clear();
  }

  color(def, fx) {
    return FX_COLORS[fx] ?? def.palette.glow ?? FX_COLORS.default;
  }

  /** Per-frame: detect move phase changes to spawn swing/special effects. */
  frame(fighters, views, dt, reduced) {
    for (let i = 0; i < 2; i++) {
      const f = fighters[i];
      const view = views[i];
      if (!f || !view) continue;
      const L = this.last[i];
      const phase = movePhase(f);
      const id = f.move ? f.move.id : null;
      const started = phase !== L.phase || id !== L.id;
      if (started && phase) this.onPhase(f, view, id, phase, reduced);
      // continuous effects during dashes
      if (phase && id === 'special') {
        const type = f.d.moves.special.type;
        if (type === 'dash' || type === 'rush' || type === 'knee') {
          L.streakT -= dt;
          const moving = Math.abs(f.x - f.prevX) > 0.012;
          if (moving && L.streakT <= 0) {
            L.streakT = 0.035;
            view.chest.getWorldPosition(v1);
            this.fx.streak(v1, this.color(f.def, f.d.moves.special.fx), f.facing, type === 'knee' ? 1.0 : 1.5);
          }
        }
      }
      L.phase = phase;
      L.id = id;
    }
  }

  onPhase(f, view, id, phase, reduced) {
    const fx = this.fx;
    const m = f.d.moves[id];
    const facing = f.facing;
    const col = this.color(f.def, m.fx);
    if (id !== 'special') {
      if (phase === 'active') {
        const isKick = id === 'kick' || id === 'kick2' || id === 'pkick';
        const j = isKick ? (id === 'pkick' && f.def.motion.pk === 'knee' ? view.kneeR : view.footR) : id === 'punch2' ? (f.def.motion.punch === 'jab' ? view.handR : view.handL) : f.def.motion.punch === 'jab' && id === 'punch' ? view.handL : view.handR;
        j.getWorldPosition(v1);
        const fin = id === 'punch3' || id === 'kick2' || id === 'pkick';
        fx.arc(v1, fin ? 0xc8902a : isKick ? 0x8a6a3a : 0x5a5040, facing, { radius: fin ? 0.5 : isKick ? 0.4 : 0.24, life: fin ? 0.18 : 0.12, grow: 1.4 });
      }
      return;
    }
    const type = m.type;
    const reach = m.reach;
    if (phase === 'startup') {
      if (type === 'palm' || type === 'charge' || type === 'burst') fx.orb(type === 'burst' ? view.handL : view.handR, col, type === 'charge' ? 0.22 : 0.15, m.startup / 1000 + 0.12);
      if (type === 'knee') fx.orb(view.kneeR, col, 0.16, m.startup / 1000 + 0.15);
      if (type === 'slam') fx.orb(view.handR, col, 0.12, m.startup / 1000);
      if (type === 'rush') {
        view.chest.getWorldPosition(v1);
        fx.streak(v1, col, -facing, 1.2, 0.25);
      }
      return;
    }
    if (phase !== 'active') return;
    view.chest.getWorldPosition(v1);
    const chestY = v1.y;
    const base = v2.set(f.x, chestY, 0);
    const shake = reduced ? 0 : 1;
    switch (type) {
      case 'palm':
        view.handR.getWorldPosition(v1);
        fx.burst(v1, col, 1.1, 0.25);
        fx.sparkBurst(v1, col, 18, 3.5, facing);
        fx.arc(v1, col, facing, { radius: 0.5, life: 0.25 });
        break;
      case 'uppercut':
        view.handR.getWorldPosition(v1);
        fx.arc(v1, col, facing, { radius: 0.7, life: 0.3, tilt: 0, yaw: 0, grow: 1.6 });
        fx.ring(base.set(f.x + facing * 0.6, 0, 0), col, 1.6, 0.5);
        fx.dustPuff(base, 5, 0);
        this.stage.shake(0.05 * shake);
        break;
      case 'dash':
        view.handR.getWorldPosition(v1);
        fx.arc(v1, col, facing, { radius: 0.6, life: 0.25, grow: 1.8 });
        break;
      case 'knee':
        view.kneeR.getWorldPosition(v1);
        fx.burst(v1, col, 1.2, 0.25);
        fx.sparkBurst(v1, col, 16, 3.2, facing);
        break;
      case 'burst': {
        // three expanding arcs out to the true reach
        for (let k = 1; k <= 3; k++) {
          v1.set(f.x + facing * (reach * k) / 3, chestY, 0.05);
          fx.arc(v1, col, facing, { radius: 0.25 + k * 0.18, life: 0.22 + k * 0.05, grow: 1.5 });
        }
        v1.set(f.x + facing * reach * 0.75, chestY, 0);
        fx.sparkBurst(v1, col, 16, 3, facing);
        fx.ring(base.set(f.x + facing * reach * 0.5, 0, 0), col, reach * 0.6, 0.35);
        break;
      }
      case 'spiral':
        view.handR.getWorldPosition(v1);
        fx.arc(v1, col, facing, { radius: 0.35, life: 0.22, tilt: 1.2 });
        fx.arc(v1, col, facing, { radius: 0.45, life: 0.3, tilt: -0.6 });
        break;
      case 'slam':
        view.handR.getWorldPosition(v1);
        v1.y = 0.15;
        fx.burst(v1, col, 1.3, 0.28);
        fx.ring(v1, col, reach, 0.55);
        fx.ring(v1, 0xffffff, reach * 0.7, 0.4);
        fx.dustPuff(v1, 8, facing * 0.8);
        fx.sparkBurst(v1, col, 22, 4, facing);
        this.stage.shake(0.1 * shake);
        break;
      case 'rush':
        view.handR.getWorldPosition(v1);
        fx.burst(v1, col, 1.0, 0.22);
        break;
      case 'spin':
        view.footR.getWorldPosition(v1);
        v2.set(f.x + facing * reach * 0.55, v1.y, 0.1);
        fx.arc(v2, col, facing, { radius: reach * 0.55, life: 0.3, grow: 1.15 });
        fx.arc(v2, 0xffffff, facing, { radius: reach * 0.45, life: 0.2, grow: 1.1, tilt: 0.3 });
        fx.sparkBurst(v1, col, 14, 3, facing);
        break;
      case 'charge':
      default:
        view.handR.getWorldPosition(v1);
        fx.burst(v1, col, 1.6, 0.3);
        fx.sparkBurst(v1, col, 22, 4, facing);
        fx.ring(base.set(f.x + facing * 0.8, 0, 0), col, reach, 0.45);
        this.stage.shake(0.05 * shake);
        break;
    }
  }

  /** Combat events from the simulation. */
  event(e, fighters, views, reduced) {
    const fx = this.fx;
    if (e.type === 'land') {
      v1.set(e.x, 0, 0);
      fx.dustPuff(v1, 6, 0);
      fx.ring(v1, 0xd8c8b0, 1.1, 0.4);
      if (!reduced) this.stage.shake(0.05);
      return;
    }
    if (e.type === 'dash') {
      const f = fighters[e.side];
      if (f) fx.dustPuff(v1.set(f.x, 0, 0), 2, -f.facing * e.dir * 1.2);
      return;
    }
    if (e.type === 'hit' || e.type === 'block' || e.type === 'armor') {
      const att = fighters[e.side];
      const tgt = fighters[e.target];
      const tv = views[e.target];
      if (!att || !tgt || !tv) return;
      const special = e.move === 'special';
      const h = e.move === 'kick' ? 1.05 : 1.3;
      v1.set(tgt.x - att.facing * 0.22, h * tgt.def.body.scale, 0.15);
      if (e.type === 'block') {
        fx.shield(v1.set(tgt.x - att.facing * 0.05, 1.15 * tgt.def.body.scale, 0.1), -att.facing);
        fx.sparkBurst(v1, FX_COLORS.block, 8, 2.5, att.facing);
        tv.flash(0x6fd8ff, 0.08);
        this.stage.shake(reduced ? 0 : 0.02);
        return;
      }
      const col = special ? this.color(att.def, att.d.moves.special.fx) : e.knockdown ? 0xffb347 : FX_COLORS.default;
      const big = special || e.knockdown;
      const size = special ? 1.4 : e.knockdown ? 1.3 : (e.move.startsWith('kick') || e.move === 'pkick' ? 1.0 : 0.8) * (1 + Math.min(2, (e.combo || 1) - 1) * 0.12);
      fx.burst(v1, special ? col : 0xffe2a0, size, big ? 0.24 : 0.16);
      fx.sparkBurst(v1, col, big ? 20 : 10, big ? 4 : 3, att.facing);
      if (e.knockdown && !special) {
        fx.arc(v1, 0xffd27a, att.facing, { radius: 0.5, life: 0.22, grow: 1.6 });
        fx.ring(v2.set(tgt.x, 0, 0), 0xffd27a, 1.2, 0.35);
      }
      if (special && att.d.moves.special.type === 'spiral') {
        fx.arc(v1, col, att.facing, { radius: 0.3, life: 0.2, tilt: 0.8 });
      }
      tv.flash(e.type === 'armor' ? 0xff9a3a : 0xffffff, e.type === 'armor' ? 0.14 : 0.1);
      v2.set(tgt.x, 0, 0);
      if (e.move !== 'punch') fx.dustPuff(v2, special ? 4 : 2, att.facing * 1.2);
      if (!reduced) this.stage.shake(special ? 0.11 : e.knockdown ? 0.09 : e.move === 'punch' || e.move === 'punch2' ? 0.035 : 0.06);
    }
  }
}
