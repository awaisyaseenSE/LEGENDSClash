# Release QA report — v1.0.0

Date: 17 December 2026 · Machine: Apple M4 Mac, macOS 26.6.2 · Browser: Google Chrome 159.0.8154.59 (desktop), driven by playwright-core 1.66.0 · Node 26.8.2 / npm 11.19.1

**Important:** every browser result below comes from **desktop Chrome**. Some runs used mobile emulation (viewport, touch events, 4× CPU slowdown, throttled network). None of this is real Android or iPhone hardware testing. Safari, Firefox and Edge were **not** tested.

## How to reproduce
```bash
npm ci
npm test                      # 40 unit tests
npm run build:all             # dist/github + dist/crazygames
npm run test:browser          # 44 browser checks -> test-results/browser-smoke.json
npm run package:crazygames    # ZIP + release/crazygames-package-report.json
node scripts/perf-probe.mjs   # -> test-results/perf-probe.json
```

## Results summary (actual runs on the final code)
- `npm ci` in a clean copy (lockfile only) → install OK, `npm test` **40/40 pass**, both builds OK, package OK.
- `npm run test:browser` → **44/44 pass**. It also passed twice in a row on the previous iteration, after two timing-dependent tests were made deterministic.
- CrazyGames ZIP: `release/legends-clash-crazygames-basic-v1.0.0.zip`, **192.6 KB**, 5 files, `index.html` at the root, CRCs verified by the packager and by `unzip -t`.

## Acceptance checklist (brief §9)
| # | Item | Result | Evidence / notes |
| --- | --- | --- | --- |
| 1 | Clean `npm ci`, test and build without errors | **PASS** | clean-copy run; 40/40 unit tests; both builds |
| 2 | Production build loads at root AND nested `/legends-clash/`; no missing files, uncaught errors or paywalled/external requests | **PASS** | browser checks 1–2: 0 errors, 0 failed, 0 external requests |
| 3 | All 10 fighters + CPU options select; Random works; name/style/stats/special match | **PASS** | browser checks (10 tiles, 11 CPU options, Random resolves); roster unit test |
| 4 | Both arenas, all 3 difficulties work | **PASS** | 14 matches cycling arenas × difficulties × fighters |
| 5 | Countdown before timer; active clock correct | **PASS** | unit + browser (clock 60 during countdown; 57.98 after ~2.1 s active) |
| 6 | Correct facing, boundary, no overlap | **PASS** | unit tests (walls, pushboxes, dash cannot pass through, auto-face) |
| 7 | Range miss vs hit; hit counted once per move | **PASS** | unit tests (punch/kick reach, once per strike, damage only in active window) |
| 8 | Block reduces damage, releases; no spam bypass | **PASS** | unit (chip 1–3, 50 ms guard startup, 80 ms release) + browser (hold/release) |
| 9 | Special unavailable below full meter; consumed exactly once; all 10 hit/block/miss | **PASS** | unit test over all 10 specials (hit, block, miss); browser (meter 50 → denied; 100 → 0.1, CPU HP 100 → 80) |
| 10 | KO and timeout 2-0, 2-1, tied round / draw | **PASS** | unit tests (timeout winner, 2-0, 2-1, sudden death 25 HP/15 s, simultaneous KO, draw, bounded) + browser 2-0 KO flow |
| 11 | Pause freezes clock, movement, AI; resume continues | **PASS** | browser |
| 12 | Hidden/blur/rotate/resize clear input, keep legal state | **PASS** | browser: blur, `visibilitychange`, `orientationchange` → paused, no stuck movement. Resize clears input (code path); no dedicated resize assertion |
| 13 | Restart/rematch/change fighter reset cleanly; result recorded once | **PASS** | browser (exactly +1 win, streak +1, not re-recorded while idle; rematch resets HP/meter/positions/rounds) |
| 14 | AI approaches and fights, no deadlock or cheats | **PASS** | unit (AI vs AI for all 10 fighters, all matches finish, deterministic seeds, no HP/damage cheats) + scripted-player sims below |
| 15 | Multi-touch move + attack, hold/release block, cancel in different orders, no stuck input or double attacks | **PASS (emulated)** | browser: synthetic PointerEvents with distinct pointerIds; one real `tap` = exactly 1 attack. **Not tested with real fingers on a phone** |
| 16 | Desktop keys / focus / pause; no menu key hijack | **PASS** | browser (arrow keys move within the focused roster; J does nothing on the menu; Esc pauses) |
| 17 | Mute all audio; no autoplay before interaction | **PASS** | browser (AudioContext count 0 before input; mute toggle; mute persists across reload). Audio is **not listened to** by automation; sound quality was not judged |
| 18 | Invalid/disabled localStorage doesn't break gameplay | **PASS** | browser (localStorage throws; corrupted JSON) + unit tests |
| 19 | 10+ repeated matches/stage changes: no accumulating resources | **PASS** | 14 matches: GPU geometries 271→272, textures 12→12, programs 32→32; JS heap 18.0→19.6 MB (GC-dependent). Only one rAF loop by design |
| 20 | Viewports 360×800, 667×375, 844×390, 1024×768, 1366×768 | **PASS (emulated)** | no horizontal clipping; HUD/controls inside the viewport; no page scroll in battle; portrait shows the rotate hint with "Play in portrait". In portrait the selection screen scrolls vertically (allowed for menus). Touch targets ≥ 44 px at 844×390 |
| 21 | WebGL unavailable / context loss → recovery message | **PASS** | browser (forced no-WebGL → message; `WEBGL_lose_context` → overlay + pause; restore → hidden, resumes) |
| 22 | Both builds work; GitHub ad-free; CrazyGames ZIP has index.html at root, no dev files | **PASS** | both builds load/play; no ad or SDK code; packager rejects maps/src/tests/references |
| 23 | Performance/budget measured | **PASS (desktop/emulation)** | see below |
| 24 | License/attribution audit | **PASS** | LICENSES.md; three.js MIT notice shipped |
| 25 | README with controls, launch, deployment | **PASS** | README.md |

## Performance (measured; not guaranteed)
| Measure | Result | Method |
| --- | --- | --- |
| Build size | `dist/github` 737 KB uncompressed (JS 712 KB, CSS 23 KB, HTML 18 KB); **~192 KB gzip**; 5 files | Vite output + packager gzip estimate |
| Initial download target (≤ 10 MB ideal / ≤ 20 MB) | **~0.19 MB transfer** | gzip estimate |
| First usable screen (selection) | 363 ms desktop local; 548 ms with 4× CPU slowdown; **1.75 s** with 4× CPU + 150 ms / 1.6 Mbps network | `scripts/perf-probe.mjs` (gzip-serving local server) |
| Loading indicator visible | 186 ms / 421 ms / 1.62 s (same three runs) | same |
| Battle frame rate | 60 FPS avg, p95 16.7 ms (desktop 1366×768, shadows on); 60 FPS in 844×390 emulation with 4× CPU | rAF timing over 5 s. **The emulation does not slow the GPU; the M4 GPU is far faster than a phone's** |
| Draw calls / triangles in battle | 97 calls / 36k tris (desktop, shadows, 1366×768); 89 / 39k (1280×720); **60–62 / 21k** (mobile Auto: no shadows) | `renderer.info` |
| Quality scaling | Low: DPR 1, no shadows; High: shadows on (verified). Auto drops DPR, then shadows, after 3 s averages above 26 ms/frame (code path; not exercised on slow hardware) | browser settings check |

## Gameplay/balance evidence
- CPU-vs-CPU round robin, Normal, 6 seeds × 90 pairings (`node scripts/balance-sim.mjs normal 6`): fighter win rates **39–65%**.
- CPU vs scripted players, 30 matches per cell:
  | CPU level | passive player | button-masher | basic tactical player |
  | --- | --- | --- | --- |
  | Easy | 0 / 30 wins | 27 / 30 | 30 / 30 |
  | Normal | 0 / 30 | 13 / 30 | 23 / 30 |
  | Hard | 0 / 30 | 1 / 30 | 0 / 30 |
  The CPU attacks about 0.65 / 1.0 / 1.3 times per second (Easy / Normal / Hard), never idles indefinitely, and its guards are time-limited.

## Not tested / still required (owner)
- **Real phones:** iPhone Safari and Android Chrome. Rotate, use two fingers (move + attack), hold block while moving, and play 3 full matches on each. Check frame rate, heat and audio. This is the most important remaining test.
- Safari (desktop or iOS), Firefox and Edge.
- Audio by ear (all sounds are synthesized; check loudness and taste).
- A real GitHub Pages deployment: the workflow is written and its action versions were checked against the official tags, but it has **never run**, because nothing was pushed (needs your approval and account).
- CrazyGames portal QA tool and submission (needs your account). The preview video was not produced.
- Title and trademark availability.

## Known limitations
- Fighters are stylized procedural models (primitives on a rigid 17-joint rig), not sculpted or skinned AAA characters. Faces are simple.
- On **Hard**, CPU-vs-CPU results favour fast fighters (Storm/Shadow above 80%, Brutus/Cyber-X/Titan 15–30%). As a human, playing a heavy fighter against a fast Hard CPU will feel tougher than the reverse.
- No music (optional in the brief); sound effects only.
- The Basic CrazyGames build detects touch through `(pointer: coarse)` or the first touch. Full Launch would need the SDK's device info instead, plus a full SDK integration (not implemented, by design).
- The portrait battle is a fitted fallback: fighters appear smaller. Landscape is recommended.
