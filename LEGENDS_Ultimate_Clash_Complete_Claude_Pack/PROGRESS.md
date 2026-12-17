# PROGRESS — LEGENDS: ULTIMATE CLASH

## Status (17 Dec 2026)
v1.0.0 is complete and locally verified: playable, both builds and the CrazyGames ZIP produced, all automated checks passing. Nothing has been published or submitted. That needs the owner's approval and accounts (see "Next action").

## Environment
macOS 26.6.2 (Apple M4), Node v26.8.2, npm 11.19.1, git 2.54.0, Google Chrome 159. Dependencies: three 0.187.0; dev: vite 8.4.4, playwright-core 1.66.0 (uses the installed Chrome; no browser download).

## Milestones
- [x] Phase 0: bootstrap (package.json + lockfile, Vite `base: './'` with `github`/`crazygames` modes, procedural-art decision).
- [x] Phase 1: UI: selection (roster, CPU picker + Random, arena thumbnails, difficulty, FIGHT), battle HUD, pause/result/settings modals, responsive + portrait fallback.
- [x] Phase 2: pure fixed-step simulation (pushboxes, reach, guard/chip, meter, specials, hitstop, input buffer), rounds (KO/timeout/sudden death/draw), seeded CPU AI.
- [x] Phase 3: per-pointer multi-touch, keyboard, lifecycle (blur/hidden/rotate/resize), Web Audio SFX, pooled VFX, loading + WebGL error/context-loss recovery.
- [x] Phase 4: 10 procedural fighters with unique specials; Neon Rooftop; balance via CPU-vs-CPU and scripted-player sims.
- [x] Phase 5: polish (hit flash, arcs, skyline, announcer, touch target sizes, portrait layout).
- [x] Phase 6: QA: 40 unit tests, 44 browser checks, perf probe, draw-call reduction (static arena merge, shared matte material).
- [x] Phase 7: GitHub Pages workflow, CrazyGames ZIP + report, real-game marketing captures, license audit.
- [x] Phase 8: docs (README, ART_DIRECTION, LICENSES, RELEASE_QA, docs/CRAZYGAMES_SUBMISSION).

## Commands run / results (actual)
- `npm ci` (clean copy) → OK; `npm test` → 40/40 pass.
- `npm run build:all` → `dist/github`, `dist/crazygames` (JS 712 KB / 188 KB gzip; total ~737 KB; 5 files).
- `npm run test:browser` → 44/44 pass (`test-results/browser-smoke.json`).
- `npm run package:crazygames` → `release/legends-clash-crazygames-basic-v1.0.0.zip` (192.6 KB, index.html at root, CRC verified; `unzip -t` OK).
- `node scripts/perf-probe.mjs` → selection screen 0.36 s (desktop) / 1.75 s (4× CPU + slow network emulation); 60 FPS desktop; 97 draw calls desktop with shadows, ~60 on mobile defaults.
- `node scripts/capture-marketing.mjs` → 4 screenshots + 3 covers in `release/marketing/`.

## Decisions
- Procedural Three.js humanoids (shared 17-joint rig, per-fighter proportions/costume/motion, merged per bone): no licensing risk, tiny download.
- Super-armor on the Titan/Brutus/Overlord special windups (one hit absorbed) offsets their slow speed. Found via balance sims.
- Draw rule: a tie inside the sudden-death replay ends the match as a DRAW, so the match is always bounded.
- No CrazyGames SDK in the Basic build. The in-game fullscreen button is hidden there (CrazyGames forbids custom fullscreen buttons).
- `references/` and the brief text are git-ignored by default (owner's private planning material; never shipped in dist).
- Local QA preview used port 4791 (4173 was occupied by another local process).

## v1.1 — combat feel update (owner request: "more like a classic 3D arcade fighter")
- Combo strings (P,P,P · P,K · P,P,K · K,K · K,P,P), max 3 moves, with damage scaling (100/88/78%). Each fighter has its own punch, kick and knee finishers.
- Knockdown (fall, ground impact, invulnerable get-up), double-tap dash/backdash, head vs body hurt reactions, combo counter HUD, new SFX/VFX.
- CPU: continues strings after contact, cancels into specials, dashes, guards while recovering, punishes blocked finishers, raises guard against mashing.
- Verified: `npm test` 50/50 (10 new combo tests), `npm run test:browser` 44/44, battle draw calls 91.
- CPU vs scripted players (30 matches each): Normal: masher 21/30, tactical 20/30 player wins; Hard: masher 15/30, tactical 1/30.
- Deployed via GitHub Pages workflow at the repo root (the git repo is the parent folder `LEGENDSClash/`).

## Next action (owner)
1. Play on a real iPhone (Safari) and Android phone (Chrome) via `npm run dev -- --host 0.0.0.0` on the same Wi-Fi.
2. If happy: create the public GitHub repo, push, set Pages source to GitHub Actions, and verify the live URL (README §GitHub Pages).
3. Optional: CrazyGames Basic Launch submission (docs/CRAZYGAMES_SUBMISSION.md).
