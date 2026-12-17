// Costume/silhouette builders for the ten original fighters.
// Each receives a Kit (bound to that fighter's proportions) and its palette.
import * as THREE from 'three';
import { shape as S, DIM } from './models.js';

const hoodGeo = (r, o) => {
  const g = new THREE.SphereGeometry(1, 16, 10, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.72);
  g.applyMatrix4(new THREE.Matrix4().makeScale(r * 1.0, r * 1.12, r * 1.08));
  g.applyMatrix4(new THREE.Matrix4().makeTranslation(...o));
  return g;
};

function spikyHair(k, color, { count = 7, len = 0.09, back = 0.04, up = 0.16, spread = 0.07 } = {}) {
  const r = k.headR;
  k.add('head', S.sphere(r * 1.0, r * 0.72, r * 1.04, { p: [0, 0.15, -0.012] }), color);
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1) - 0.5) * 2;
    k.add('head', S.cone(0.032, len, { p: [a * spread, up + 0.06 - Math.abs(a) * 0.02, -back + Math.abs(a) * 0.01], r: [-0.5 - Math.abs(a) * 0.2, 0, -a * 0.6] }, 5), color);
  }
  // fringe
  k.add('head', S.cone(0.03, 0.07, { p: [0.03, 0.2, r * 0.75], r: [1.9, 0, 0.3] }, 5), color);
  k.add('head', S.cone(0.028, 0.06, { p: [-0.035, 0.2, r * 0.72], r: [1.9, 0, -0.4] }, 5), color);
}

function shortHair(k, color, h = 0.7) {
  const r = k.headR;
  k.add('head', S.sphere(r * 1.0, r * h, r * 1.04, { p: [0, 0.155, -0.012] }), color);
}

export const LOOKS = {
  ryuzo(k, P) {
    k.head(P.skin);
    spikyHair(k, P.hair);
    k.neck(P.skin);
    k.torso({ chest: P.primary, abdomen: P.secondary, pelvis: P.secondary });
    const w = 0.2 * k.b.torso;
    // asymmetric jacket: black left panel, white slash stripe, popped collar
    k.add('chest', S.box(0.13, 0.25, 0.03, { p: [0.085, 0.14, w * 0.56], r: [0.05, 0.25, 0] }), P.secondary);
    k.add('chest', S.box(0.03, 0.3, 0.035, { p: [-0.05, 0.14, w * 0.6], r: [0, 0, 0.5] }), P.accent);
    k.add('chest', S.cyl(0.085, 0.1, 0.07, { p: [0, 0.29, 0] }, 12, true), P.primary);
    k.add('chest', S.box(0.06, 0.07, 0.02, { p: [0.06, 0.31, 0.055], r: [-0.4, 0.5, 0] }), P.primary);
    k.add('chest', S.box(0.06, 0.07, 0.02, { p: [-0.06, 0.31, 0.055], r: [-0.4, -0.5, 0] }), P.primary);
    k.add('chest', S.box(0.05, 0.08, 0.01, { p: [0, 0.24, w * 0.6] }), P.skin, 'skin'); // open collar
    k.shoulders(P.primary, 1.05);
    k.arms({ upper: P.primary, fore: P.primary, sleeve: 1.25, cuff: P.secondary, glove: 0x9e1a24, gloveTrim: P.secondary, gloveSize: 0.82 });
    k.add('shR', S.box(0.02, 0.22, 0.03, { p: [-0.07, -0.14, 0] }), P.secondary);
    k.belt(P.secondary, 0.055, 'cloth', P.secondary);
    k.legs({ thigh: P.secondary, shin: P.secondary, baggy: 1.28, trim: P.accent, cuff: P.secondary, foot: P.primary, sole: P.accent });
  },

  titan(k, P) {
    k.head(P.skin, { brow: P.hair });
    // bald with a short beard and stubble line
    k.add('head', S.sphere(k.headR * 0.78, k.headR * 0.5, k.headR * 0.7, { p: [0, 0.035, 0.035] }), P.hair);
    k.add('head', S.box(0.05, 0.012, 0.01, { p: [0, 0.075, k.headR * 0.92] }), P.hair);
    k.neck(P.skin);
    k.torso({ chest: P.skin, abdomen: P.skin, pelvis: P.primary, muscular: true, skin: P.skin, chestMat: 'skin', absMat: 'skin' });
    k.shoulders(P.skin, 1.35);
    k.arms({ upper: P.skin, fore: P.skin, upperMat: 'skin', foreMat: 'skin', glove: P.primary, gloveTrim: P.secondary, gloveSize: 1.5, gloveMat: 'metal', bulge: 1.16 });
    // gold glove stripe
    for (const s of ['L', 'R']) k.add('ha' + s, S.box(0.035, 0.1, 0.012, { p: [0, -0.07, 0.085] }), P.secondary, 'metal');
    k.shorts(P.primary, P.secondary, 0.24, 1.35);
    k.belt(P.secondary, 0.07, 'metal');
    k.add('hips', S.box(0.09, 0.05, 0.02, { p: [0, 0.05, 0.135 * k.b.waist] }), P.primary, 'metal');
    k.legs({ thigh: P.skin, shin: P.skin, thighMat: 'skin', shinMat: 'skin', footType: 'boot', foot: P.primary, sole: P.secondary, cuff: P.secondary });
  },

  shadow(k, P) {
    k.head(P.skin, { eye: 0x5b2bb0 });
    spikyHair(k, P.hair, { count: 6, len: 0.08, up: 0.17, spread: 0.06 });
    const r = k.headR;
    // face mask covering mouth and nose
    k.add('head', S.sphere(r * 0.86, r * 0.6, r * 0.9, { p: [0, 0.05, 0.02] }), P.primary);
    k.add('head', S.cyl(r * 1.04, r * 1.04, 0.022, { p: [0, 0.16, -0.005] }, 14), P.secondary); // headband
    k.neck(P.primary, 'cloth');
    k.torso({ chest: P.primary, abdomen: P.primary, pelvis: P.primary });
    const w = 0.2 * k.b.torso;
    k.add('chest', S.box(0.035, 0.38, 0.03, { p: [0, 0.14, w * 0.6], r: [0, 0, 0.62] }), P.secondary);
    k.add('chest', S.box(0.035, 0.38, 0.03, { p: [0, 0.14, -w * 0.6], r: [0, 0, -0.62] }), P.secondary);
    k.add('chest', S.cyl(0.08, 0.11, 0.08, { p: [0, 0.3, 0] }, 12), P.secondary); // scarf wrap
    k.shoulders(P.skin, 0.95, 'skin');
    k.arms({ upper: P.skin, fore: P.primary, upperMat: 'skin', sleeve: 1.08, cuff: P.secondary, glove: P.primary, gloveTrim: P.secondary, gloveSize: 0.8 });
    for (const s of ['L', 'R']) k.add('sh' + s, S.cyl(0.062, 0.06, 0.035, { p: [0, -0.1, 0] }), P.secondary);
    k.belt(0x55506a, 0.05, 'cloth', 0x55506a);
    k.legs({ thigh: P.primary, shin: P.primary, baggy: 1.22, cuff: P.secondary, trim: P.secondary, foot: P.secondary, sole: 0x1a1a1f });
    // flowing scarf tails
    k.dangle('chest', [0.02, 0.3, -0.09], [
      [S.box(0.07, 0.012, 0.38, { p: [0, 0, -0.19] }), P.secondary],
      [S.box(0.06, 0.012, 0.3, { p: [0.05, -0.03, -0.17], r: [0, 0.2, 0] }), P.secondary],
    ], { rest: [-0.7, 0, 0], amp: 0.35, freq: 2.6, axis: 'x' });
  },

  blaze(k, P) {
    k.head(P.skin);
    shortHair(k, P.hair, 0.66);
    const r = k.headR;
    for (let i = 0; i < 5; i++) k.add('head', S.cone(0.028, 0.06, { p: [(i - 2) * 0.03, 0.215, -0.01 - Math.abs(i - 2) * 0.01], r: [-0.3, 0, (i - 2) * -0.4] }, 5), P.hair);
    k.add('head', S.cyl(r * 1.04, r * 1.05, 0.03, { p: [0, 0.165, -0.005] }, 14), 0xd8262a); // headband
    k.neck(P.skin);
    k.torso({ chest: P.skin, abdomen: P.skin, pelvis: P.primary, muscular: true, skin: P.skin, chestMat: 'skin', absMat: 'skin' });
    k.shoulders(P.skin, 1.12, 'skin');
    k.arms({ upper: P.skin, fore: P.skin, hand: P.skin, upperMat: 'skin', foreMat: 'skin', cuff: P.accent, bulge: 1.12 });
    for (const s of ['L', 'R']) {
      k.add('ha' + s, S.cyl(0.05, 0.048, 0.06, { p: [0, -0.04, 0] }), P.accent); // hand wraps
      k.add('sh' + s, S.cyl(0.066, 0.064, 0.03, { p: [0, -0.09, 0] }), 0xd8262a); // armbands (prajioud-style, original)
    }
    k.shorts(P.primary, P.secondary, 0.2, 1.4);
    k.belt(P.secondary, 0.07);
    // flame motif on shorts
    for (const s of ['L', 'R']) k.add('th' + s, S.cone(0.035, 0.1, { p: [0, -0.11, 0.1], r: [0, 0, Math.PI] }, 4), P.secondary);
    k.legs({ thigh: P.skin, shin: P.skin, thighMat: 'skin', shinMat: 'skin', footType: 'bare', foot: P.skin, cuff: P.accent });
    k.dangle('head', [0, 0.165, -r * 1.0], [
      [S.box(0.025, 0.012, 0.16, { p: [0.015, 0, -0.08] }), 0xd8262a],
      [S.box(0.025, 0.012, 0.13, { p: [-0.02, -0.01, -0.065], r: [0, -0.3, 0] }), 0xd8262a],
    ], { rest: [-0.9, 0, 0], amp: 0.3, freq: 3, axis: 'x' });
  },

  cyberx(k, P) {
    const r = k.headR;
    // helmet
    k.add('head', S.sphere(r * 1.02, r * 1.15, r * 1.08, { p: [0, 0.11, 0] }), P.primary, 'metal');
    k.add('head', S.sphere(r * 0.8, r * 0.62, r * 0.86, { p: [0, 0.045, 0.02] }), P.accent, 'metal');
    k.add('head', S.box(0.15, 0.03, 0.03, { p: [0, 0.12, r * 0.95], r: [0, 0, 0] }), P.glow, 'glow'); // visor
    k.add('head', S.box(0.03, 0.09, 0.03, { p: [0.028, 0.2, r * 0.72], r: [-0.5, 0, -0.5] }), P.secondary, 'metal'); // V crest
    k.add('head', S.box(0.03, 0.09, 0.03, { p: [-0.028, 0.2, r * 0.72], r: [-0.5, 0, 0.5] }), P.secondary, 'metal');
    k.add('head', S.cyl(0.03, 0.03, 0.03, { p: [r * 0.98, 0.11, 0], r: [0, 0, Math.PI / 2] }), P.glow, 'glow');
    k.add('head', S.cyl(0.03, 0.03, 0.03, { p: [-r * 0.98, 0.11, 0], r: [0, 0, Math.PI / 2] }), P.glow, 'glow');
    k.neck(P.accent, 'metal');
    k.torso({ chest: P.primary, abdomen: P.accent, pelvis: P.primary, chestMat: 'metal', absMat: 'metal', pelvisMat: 'metal' });
    const w = 0.2 * k.b.torso;
    k.add('chest', S.box(0.2, 0.1, 0.04, { p: [0, 0.18, w * 0.6], r: [-0.12, 0, 0] }), P.secondary, 'metal');
    k.add('chest', S.cyl(0.035, 0.035, 0.02, { p: [0, 0.13, w * 0.64], r: [Math.PI / 2, 0, 0] }, 10), P.glow, 'glow'); // core
    k.add('chest', S.box(0.012, 0.2, 0.012, { p: [0.07, 0.1, w * 0.62], r: [0, 0, 0.35] }), P.glow, 'glow');
    k.add('chest', S.box(0.012, 0.2, 0.012, { p: [-0.07, 0.1, w * 0.62], r: [0, 0, -0.35] }), P.glow, 'glow');
    for (let i = 0; i < 3; i++) k.add('spine', S.box(0.13, 0.012, 0.012, { p: [0, 0.03 + i * 0.06, 0.1] }), P.glow, 'glow');
    k.shoulders(P.secondary, 1.35, 'metal');
    k.arms({ upper: P.primary, fore: P.secondary, upperMat: 'metal', foreMat: 'metal', sleeve: 1.1, cuff: P.glow, cuffMat: 'glow', glove: P.secondary, gloveTrim: P.primary, gloveSize: 1.05, gloveMat: 'metal' });
    for (const s of ['L', 'R']) {
      k.add('el' + s, S.box(0.012, 0.18, 0.012, { p: [0, -0.12, 0.05] }), P.glow, 'glow');
      k.add('kn' + s, S.box(0.012, 0.26, 0.012, { p: [0, -0.18, 0.06] }), P.glow, 'glow');
      k.add('kn' + s, S.sphere(0.065, 0.06, 0.06, { p: [0, 0, 0.03] }), P.secondary, 'metal'); // knee cap
    }
    k.belt(P.accent, 0.06, 'metal');
    k.legs({ thigh: P.primary, shin: P.secondary, thighMat: 'metal', shinMat: 'metal', footType: 'boot', foot: P.primary, footMat: 'metal', sole: P.accent, baggy: 1.08 });
  },

  luna(k, P) {
    k.head(P.skin, { mouth: 0xa0484a });
    const r = k.headR;
    // sleek cap with side-swept bangs and a high top-knot with jade pin + long braid
    k.add('head', S.sphere(r * 1.02, r * 0.78, r * 1.05, { p: [0, 0.15, -0.015] }), P.hair);
    k.add('head', S.sphere(0.05, 0.04, 0.06, { p: [0.05, 0.175, r * 0.72], r: [0.4, 0, -0.5] }), P.hair);
    k.add('head', S.sphere(0.045, 0.05, 0.045, { p: [0, 0.26, -0.03] }), P.hair);
    k.add('head', S.cyl(0.006, 0.006, 0.16, { p: [0, 0.26, -0.03], r: [0, 0, Math.PI / 2 - 0.25] }, 6), P.primary, 'metal');
    k.add('head', S.sphere(0.014, 0.014, 0.014, { p: [0.08, 0.28, -0.03] }), P.glow, 'glow');
    k.neck(P.skin);
    k.torso({ chest: P.primary, abdomen: P.secondary, pelvis: P.secondary });
    const w = 0.2 * k.b.torso;
    k.add('chest', S.box(0.025, 0.22, 0.02, { p: [0.02, 0.17, w * 0.62], r: [0, 0, -0.45] }), P.accent); // wrap trim
    k.add('chest', S.cyl(0.065, 0.075, 0.05, { p: [0, 0.29, 0] }, 12, true), P.accent);
    k.shoulders(P.primary, 0.9);
    k.arms({ upper: P.skin, fore: P.skin, hand: P.skin, upperMat: 'skin', foreMat: 'skin', cuff: P.primary });
    k.belt(P.primary, 0.07, 'cloth', P.accent);
    k.legs({ thigh: P.secondary, shin: P.secondary, baggy: 1.35, cuff: P.primary, foot: P.secondary, sole: P.primary });
    k.dangle('head', [0, 0.24, -0.06], [
      [S.limb(0.32, 0.022, 0.014, { p: [0, 0, 0] }, 1.1, 6), P.hair],
      [S.sphere(0.018, 0.018, 0.018, { p: [0, -0.34, 0] }), P.primary],
    ], { rest: [0.5, 0, 0], amp: 0.25, freq: 2.2, axis: 'x' });
  },

  brutus(k, P) {
    k.head(P.skin, { brow: P.hair });
    const r = k.headR;
    k.add('head', S.sphere(r * 0.88, r * 0.72, r * 0.82, { p: [0, 0.02, 0.04] }), P.hair); // big beard
    k.add('head', S.box(0.07, 0.014, 0.012, { p: [0, 0.078, r * 0.95] }), P.hair); // mustache
    k.add('head', S.box(0.05, 0.05, 0.2, { p: [0, 0.22, -0.01] }), P.hair); // short mohawk
    k.neck(P.skin);
    k.torso({ chest: P.primary, abdomen: P.primary, pelvis: P.primary, muscular: true, skin: P.skin });
    const w = 0.2 * k.b.torso;
    // singlet straps and steel side panels
    k.add('chest', S.box(0.08, 0.2, 0.03, { p: [0, 0.12, w * 0.6] }), P.secondary);
    k.add('chest', S.box(0.08, 0.2, 0.03, { p: [0, 0.12, -w * 0.6] }), P.secondary);
    k.add('spine', S.box(0.06, 0.2, 0.03, { p: [0, 0.1, 0.105 * k.b.waist] }), P.secondary);
    k.shoulders(P.skin, 1.4, 'skin');
    k.arms({ upper: P.skin, fore: P.skin, hand: P.skin, upperMat: 'skin', foreMat: 'skin', cuff: P.secondary, bulge: 1.18 });
    for (const s of ['L', 'R']) k.add('ha' + s, S.sphere(0.06, 0.065, 0.06, { p: [0, -0.05, 0] }), P.skin, 'skin');
    k.shorts(P.primary, P.secondary, 0.17, 1.3);
    for (const s of ['L', 'R']) k.add('kn' + s, S.sphere(0.075, 0.07, 0.045, { p: [0, -0.03, 0.05] }), P.secondary, 'metal');
    k.legs({ thigh: P.skin, shin: P.skin, thighMat: 'skin', shinMat: 'skin', footType: 'boot', foot: 0x7a1c1c, sole: 0x1a1414, cuff: 0x1a1414 });
  },

  ghost(k, P) {
    k.head(P.skin);
    const r = k.headR;
    // white fringe peeking from a hood
    for (let i = 0; i < 4; i++) k.add('head', S.cone(0.026, 0.07, { p: [(i - 1.5) * 0.028, 0.19, r * 0.68], r: [2.1, 0, (i - 1.5) * 0.3] }, 5), P.hair);
    k.add('head', S.sphere(r * 1.0, r * 0.72, r * 1.04, { p: [0, 0.15, -0.015] }), P.hair);
    k.add('head', hoodGeo(r * 1.32, [0, 0.12, -0.02]), P.primary);
    k.add('head', S.torus(r * 1.0, 0.012, { p: [0, 0.12, r * 0.7], r: [0, 0, 0], s: [1, 1.15, 1] }, Math.PI * 1.3), P.secondary);
    k.neck(P.skin);
    k.torso({ chest: P.primary, abdomen: P.accent, pelvis: P.accent });
    const w = 0.2 * k.b.torso;
    k.add('chest', S.box(0.1, 0.12, 0.03, { p: [0.08, 0.2, w * 0.57], r: [0, 0.25, 0.2] }), P.secondary);
    k.add('chest', S.box(0.06, 0.26, 0.03, { p: [0, 0.13, w * 0.6] }), P.accent); // open zip
    k.add('chest', S.box(0.12, 0.08, 0.03, { p: [-0.07, 0.06, w * 0.58], r: [0, -0.2, -0.3] }), P.secondary);
    k.add('spine', S.cyl(0.165 * k.b.waist, 0.155 * k.b.waist, 0.07, { p: [0, 0.03, 0], s: [1, 1, 0.75] }, 14), P.primary); // jacket hem
    k.shoulders(P.primary, 1.05);
    k.arms({ upper: P.primary, fore: P.primary, sleeve: 1.25, cuff: P.secondary, glove: P.secondary, gloveTrim: P.accent, gloveSize: 1.0 });
    for (const s of ['L', 'R']) k.add('sh' + s, S.box(0.02, 0.24, 0.02, { p: [s === 'L' ? 0.07 : -0.07, -0.14, 0] }), P.secondary);
    k.legs({ thigh: P.accent, shin: P.accent, baggy: 1.22, trim: P.secondary, cuff: P.accent, foot: P.secondary, sole: 0xf2f0ea });
  },

  storm(k, P) {
    k.head(P.skin, { mouth: 0xa0484a });
    const r = k.headR;
    k.add('head', S.sphere(r * 1.02, r * 0.78, r * 1.05, { p: [0, 0.15, -0.015] }), P.hair);
    k.add('head', S.sphere(0.06, 0.035, 0.05, { p: [-0.045, 0.19, r * 0.72], r: [0.6, 0, 0.6] }), P.hair);
    k.add('head', S.cyl(0.03, 0.03, 0.03, { p: [0, 0.2, -r * 0.92], r: [1.2, 0, 0] }, 8), P.secondary); // tie
    k.neck(P.skin);
    k.torso({ chest: P.primary, abdomen: P.primary, pelvis: P.primary });
    const w = 0.2 * k.b.torso;
    // dobok V-collar in cobalt
    k.add('chest', S.box(0.03, 0.24, 0.025, { p: [0.04, 0.17, w * 0.62], r: [0, 0, -0.45] }), P.secondary);
    k.add('chest', S.box(0.03, 0.24, 0.025, { p: [-0.04, 0.17, w * 0.62], r: [0, 0, 0.45] }), P.secondary);
    k.shoulders(P.primary, 0.95);
    k.arms({ upper: P.primary, fore: P.primary, sleeve: 1.25, cuff: P.secondary, glove: P.secondary, gloveTrim: P.primary, gloveSize: 0.9 });
    for (const s of ['L', 'R']) k.add('sh' + s, S.box(0.02, 0.26, 0.02, { p: [s === 'L' ? 0.072 : -0.072, -0.14, 0] }), P.secondary);
    k.belt(P.accent, 0.05, 'cloth', P.accent);
    k.legs({ thigh: P.primary, shin: P.primary, baggy: 1.3, trim: P.secondary, cuff: P.primary, foot: P.secondary, sole: P.primary });
    k.dangle('head', [0, 0.2, -r * 0.95], [
      [S.limb(0.36, 0.035, 0.012, { p: [0, 0, 0] }, 1.25, 8), P.hair],
    ], { rest: [0.55, 0, 0], amp: 0.35, freq: 2.8, axis: 'x' });
  },

  overlord(k, P) {
    k.head(P.skin, { eye: 0x5a2aa8 });
    const r = k.headR;
    k.add('head', S.sphere(r * 1.0, r * 0.7, r * 1.08, { p: [0, 0.16, -0.03] }), P.hair); // slicked back
    k.add('head', S.sphere(r * 0.7, r * 0.5, r * 0.6, { p: [0, 0.12, -0.08] }), P.hair);
    k.neck(P.primary, 'metal');
    k.torso({ chest: P.primary, abdomen: P.primary, pelvis: P.primary, chestMat: 'metal', absMat: 'metal', pelvisMat: 'metal' });
    const w = 0.2 * k.b.torso;
    // gold V plate with violet glow inlay
    k.add('chest', S.box(0.05, 0.22, 0.03, { p: [0.05, 0.15, w * 0.62], r: [0, 0, 0.42] }), P.secondary, 'metal');
    k.add('chest', S.box(0.05, 0.22, 0.03, { p: [-0.05, 0.15, w * 0.62], r: [0, 0, -0.42] }), P.secondary, 'metal');
    k.add('chest', S.box(0.016, 0.16, 0.012, { p: [0.03, 0.13, w * 0.66], r: [0, 0, 0.42] }), P.accent, 'glow');
    k.add('chest', S.box(0.016, 0.16, 0.012, { p: [-0.03, 0.13, w * 0.66], r: [0, 0, -0.42] }), P.accent, 'glow');
    k.add('chest', S.cyl(0.09, 0.1, 0.08, { p: [0, 0.3, 0] }, 12, true), P.secondary, 'metal'); // gorget
    // big pauldrons
    for (const s of [1, -1]) {
      k.add('chest', S.sphere(0.12, 0.08, 0.11, { p: [s * k.sx * 1.05, 0.27, 0], r: [0, 0, -s * 0.3] }), P.primary, 'metal');
      k.add('chest', S.sphere(0.125, 0.03, 0.115, { p: [s * k.sx * 1.08, 0.235, 0], r: [0, 0, -s * 0.3] }), P.secondary, 'metal');
    }
    k.arms({ upper: P.primary, fore: P.secondary, upperMat: 'metal', foreMat: 'metal', sleeve: 1.1, cuff: P.accent, cuffMat: 'glow', glove: 0x2a1f3a, gloveTrim: P.secondary, gloveSize: 1.1, gloveMat: 'metal' });
    k.belt(P.secondary, 0.06, 'metal');
    for (const s of ['L', 'R']) k.add('kn' + s, S.sphere(0.07, 0.07, 0.06, { p: [0, -0.01, 0.04] }), P.secondary, 'metal');
    k.legs({ thigh: P.primary, shin: P.primary, thighMat: 'metal', shinMat: 'metal', footType: 'boot', foot: P.secondary, footMat: 'metal', sole: P.primary, baggy: 1.1, cuff: P.primary });
    // coat tails (violet-lined) for silhouette
    k.dangle('hips', [0, 0.04, -0.12], [
      [S.box(0.26, 0.62, 0.02, { p: [0, -0.31, 0] }), P.primary],
      [S.box(0.22, 0.56, 0.01, { p: [0, -0.3, 0.012] }), 0x4a1f9a],
      [S.box(0.02, 0.6, 0.024, { p: [0.12, -0.3, 0] }), P.secondary],
      [S.box(0.02, 0.6, 0.024, { p: [-0.12, -0.3, 0] }), P.secondary],
    ], { rest: [0.12, 0, 0], amp: 0.12, freq: 1.6, axis: 'x' });
  },
};

export { DIM };
