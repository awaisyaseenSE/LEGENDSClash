# CrazyGames — Basic Launch submission kit

**Status: prepared, NOT submitted.** Submitting needs your own CrazyGames developer account, your acceptance of their terms, and your consent. Acceptance and earnings are not guaranteed.

## Rules checked (official docs, 17 Dec 2026). Re-check before submitting.
Sources: https://docs.crazygames.com/requirements/intro/, …/requirements/technical/, …/requirements/gameplay/, …/requirements/game-covers/, …/sdk/game/

| Rule | Our build |
| --- | --- |
| Basic Launch: SDK optional, no monetization | No SDK loaded; `src/services/platform.js` is a no-op adapter |
| No external ads, no external login | None |
| Initial download ≤ 50 MB (≤ 20 MB for mobile homepage); total ≤ 50 MB without SDK; ≤ 1500 files | **~0.74 MB uncompressed, 5 files** (`release/crazygames-package-report.json`) |
| Relative paths only | Vite `base: './'`; the packager rejects absolute or external URLs |
| Works in Chrome and Edge; Safari issues get the game disabled on Safari | Tested in desktop Chrome 159 only. **Edge, Safari and real phones are untested** |
| Mouse, keyboard and touch if mobile is supported | Keyboard + on-screen touch controls; mouse can click the on-screen buttons |
| Readable at 16:9 iframe sizes (907×510, 1216×684, 1280×720, 1920×1080, 800×450) | Responsive layout; smallest checked landscape size is 667×375 |
| Frame-rate independent physics (144/165 Hz) | Fixed 60 Hz simulation step (unit-tested at 60/120/144/165 Hz) |
| No custom in-game fullscreen button | Hidden in the CrazyGames build (`allowFullscreenButton: false`) |
| English, PEGI 12-friendly | English UI; stylized non-graphic martial arts, no blood, weapons or gambling |
| `user-select: none` for mobile; resume AudioContext in a click/touchend handler | Done |
| Don't use touch detection to show mobile controls; use the SDK system info (requirement for **Full** Launch) | Basic build uses `(pointer: coarse)` or first touch, plus a Settings override. Switch to SDK system info if you go for Full Launch |
| Full Launch: SDK, gameplayStart/Stop, respect `muteAudio`, ads via SDK, land in gameplay | **Not done.** Hooks exist (`gameplayStart/Stop` around active fighting). Integrate against the *current* SDK docs only after Full Launch selection |

## Files to upload
- Game ZIP: `release/legends-clash-crazygames-basic-v1.0.0.zip` (index.html at the root; rebuild with `npm run build:crazygames && npm run package:crazygames`)
- Covers (real game renders, title text only):
  - `release/marketing/cover-landscape-1920x1080.png` (16:9)
  - `release/marketing/cover-portrait-800x1200.png` (2:3)
  - `release/marketing/cover-square-800x800.png` (1:1)
- Extra screenshots: `release/marketing/screenshot-*.png`
- A preview video (15–20 s, no sound, 1080p landscape and portrait) is listed as mandatory on the covers page. **Not produced.** Record real gameplay yourself (for example, macOS screen recording of the game, trimmed to 15–20 s).

## Listing text (draft, edit freely)
**Title:** LEGENDS: Ultimate Clash *(working title; check availability)*

**Short description:**
Pick one of ten original martial artists and battle the CPU in fast, stylized 3D best-of-three fights. Punch, kick, block and unleash each fighter's unique special.

**Description:**
LEGENDS: Ultimate Clash is a quick 1v1 arcade fighting game. Choose from ten original fighters, from Ryuzo's Ember Palm and Titan's Seismic Uppercut to Cyber-X's Pulse Wave and Storm's Thunder Heel. Each fighter has their own power, speed and defense, plus a signature special move. Battle a CPU opponent on Easy, Normal or Hard across two arenas, Sunset Temple and Neon Rooftop. Fill your special meter by landing hits and blocking, then time your special to turn the round. Win two rounds to win the match and build your streak!

**Controls:**
- Keyboard: A/D or ←/→ move · J punch · K kick · hold L block · I special (full meter) · Esc pause
- Touch: left/right pad to move · PUNCH, KICK, hold BLOCK, SPECIAL buttons · ⏸ pause

**Genre / tags:** Fighting, 3D, Arcade, Martial Arts, 1 Player, Mobile
**Devices:** Desktop (keyboard), mobile and tablet (touch, landscape recommended)
**Orientation:** Landscape (portrait playable with a rotate hint)

**Age-rating disclosure:** Stylized, non-graphic hand-to-hand martial arts against a CPU. Knocked-out fighters fall down. No blood, gore, weapons, gambling, purchases, chat, user-generated content, accounts or data collection. No ads.

## Your checklist
1. `npm ci && npm test && npm run build:crazygames && npm run package:crazygames`
2. Unzip the ZIP somewhere and confirm `index.html` is at the top level (the packager verifies this too).
3. Sign in at https://developer.crazygames.com/, create a new game, choose **Basic Launch**, upload the ZIP and covers, and paste the listing text.
4. Use the portal's **QA tool / preview**: play 3 full matches on desktop, resize the window, and test on a real Android phone and iPhone.
5. Submit only when you're happy with it.
