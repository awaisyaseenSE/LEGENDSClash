# LEGENDS: ULTIMATE CLASH

An original, mobile-first 1v1 stylized 3D arcade fighting game that runs in the browser (Android Chrome, iPhone Safari, desktop). Pick one of ten fighters, a CPU opponent (or Random), an arena and a difficulty, then fight best-of-three 60-second rounds.

- 10 original fighters, each with its own model, stats, timing, reach and an animated special move
- 2 original arenas: **Sunset Temple** and **Neon Rooftop**
- CPU opponent on Easy / Normal / Hard, using exactly the same rules as the player
- 3-hit combo strings with knockdowns, dash/backdash, head/body hit reactions and a combo counter
- Touch controls (multi-touch) and keyboard, pause, rematch, local win/loss/streak record, mute, reduced motion and graphics quality settings
- No accounts, servers, ads, analytics, paid services or downloaded assets. All art and sound are generated in code at runtime.

> "LEGENDS: ULTIMATE CLASH" is a **working title**. Check that the name is available and that you have the rights to it before any commercial release.

## Controls

| Action | Phone / tablet | Keyboard |
| --- | --- | --- |
| Move left / right | Left/right pad (bottom-left). Slide your finger to switch direction | **A / D** or **← / →** |
| Punch | **PUNCH** | **J** |
| Kick | **KICK** | **K** |
| Block | Hold **BLOCK** | Hold **L** |
| Special (needs a full meter) | **SPECIAL** (glows when READY) | **I** |
| Pause | ⏸ button (top-right) | **Esc** |
| Dash / backdash | Double-tap the pad forward / back | Double-tap **D** / **A** (or arrows) |

**Combos:** keep pressing as your hits land to chain up to 3 moves. The last hit is a finisher that **knocks the opponent down**:
- PUNCH, PUNCH, PUNCH: jab, cross, then the fighter's own finisher (uppercut, hook, backfist, elbow, hammer fist or double palm)
- PUNCH, KICK / PUNCH, PUNCH, KICK: string into a knockdown kick (knee, side kick or front kick)
- KICK, KICK: kick into the fighter's finishing kick (roundhouse, axe kick, high front or side kick)
- With a full meter, SPECIAL can cancel a landed hit.

Later hits in a combo do slightly less damage. A knocked-down fighter can't be hit until they're back on their feet. Strings only continue when the previous hit connects (hit or block), and blocked finishers are slow, so the CPU will punish them.

You can move and attack at the same time with two fingers. The special meter fills when you land hits (punch +12, kick +18), block (+8), and slowly over time (+1 per second). First to win 2 rounds wins the match. If a round ends tied, a 15-second **sudden death** round follows (25 HP each, first hit wins). If sudden death also ties, the match is a **draw** and nothing is recorded.

Touch controls appear automatically on touch devices. You can force them on or off in **Settings → Touch controls**.

## Requirements

- Node.js **20.19+** (tested with Node 26.8.2), npm 10+ (tested with 11.19.1), Git
- No Blender, no accounts, no paid services

## Run it locally (Mac)

```bash
cd LEGENDS_Ultimate_Clash_Complete_Claude_Pack
node --version
npm --version
git --version
npm ci                          # install exactly what package-lock.json lists
npm run dev -- --host 0.0.0.0   # dev server with hot reload; prints Local + Network URLs
```

Open the **Local** URL that Vite prints (usually `http://localhost:5173/`). To try it on your phone on the same trusted Wi‑Fi, open the **Network** URL it prints (`http://<your-Mac-LAN-IP>:5173/`). macOS may ask you to allow incoming connections.

Production build + preview:

```bash
npm run test            # unit tests (combat, rounds, AI, input, storage, platform)
npm run build:github    # -> dist/github
npm run preview         # serves dist/github; open the printed URL (default http://localhost:4173/)
```

If port 4173 is already in use, Vite picks the next free port and prints it. Use the URL it prints.

## All scripts

| Script | What it does | Output |
| --- | --- | --- |
| `npm run dev` | Dev server | – |
| `npm run build` / `build:github` | Ad-free, SDK-free GitHub Pages build | `dist/github/` |
| `npm run build:crazygames` | CrazyGames Basic Launch build (no SDK, no fullscreen button) | `dist/crazygames/` |
| `npm run build:all` | Both builds | both |
| `npm run preview` / `preview:crazygames` | Serve a production build locally | – |
| `npm test` | Unit tests (`node:test`) | – |
| `npm run test:browser` | Browser acceptance checks against both builds, served at `/` **and** `/legends-clash/`. Uses your installed Chrome (set `CHROME_PATH` if needed) | `test-results/browser-smoke.json` |
| `npm run package:crazygames` | Flat ZIP with `index.html` at the root, verified | `release/legends-clash-crazygames-basic-v1.0.0.zip` |
| `node scripts/perf-probe.mjs` | Load time, FPS, draw calls (desktop + mobile emulation) | `test-results/perf-probe.json` |
| `node scripts/capture-marketing.mjs` | Real in-game screenshots and covers | `release/marketing/` |
| `node scripts/balance-sim.mjs [difficulty] [seeds]` | CPU-vs-CPU balance table | console |

Every build uses Vite `base: './'` (relative asset URLs), so the same output works at a domain root, under `/legends-clash/` on GitHub Pages, and inside the CrazyGames iframe. Builds contain no source maps, reference sheets, tests or dev files.

## Share with friends: GitHub Pages (free, ad-free)

Free GitHub Pages needs a **public** repository. Nothing is published until you do these steps yourself.

1. On github.com, create an **empty public** repository, for example `legends-clash` (no README, license or .gitignore).
2. In this project folder:
   ```bash
   git init
   git add .
   git commit -m "Complete mobile fighting game"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/legends-clash.git
   git push -u origin main
   ```
   Sign in through the GitHub prompt or the GitHub CLI. Never paste a token into chat. If the folder is already a repo with a remote, check `git remote -v` first, and never force-push over existing work.
3. On GitHub, go to the repo's **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Open the **Actions** tab and wait for **Deploy to GitHub Pages** to finish green. It runs `npm ci`, the unit tests and `npm run build:github`, then deploys `dist/github`.
5. The game will be at `https://<USERNAME>.github.io/legends-clash/` (use your own username and repo name). Open that link, play a match, then share it.

`.gitignore` keeps `references/` (concept sheets), the original brief text, `node_modules/`, `dist/` and `release/` out of the public repo by default. These are your private planning files. Edit `.gitignore` if you want them public.

## CrazyGames (Basic Launch)

See [docs/CRAZYGAMES_SUBMISSION.md](docs/CRAZYGAMES_SUBMISSION.md) for the prepared title, description, controls and age-rating notes, plus a checklist. Short version:

```bash
npm ci && npm test
npm run build:crazygames
npm run package:crazygames      # -> release/legends-clash-crazygames-basic-v1.0.0.zip
node scripts/capture-marketing.mjs   # -> release/marketing/ (covers + screenshots)
```

Upload the ZIP and the cover images yourself at https://developer.crazygames.com/, then test the game in their QA tool. Acceptance and earnings are not guaranteed. The build has **no SDK and no ads**. Full Launch would need a real SDK integration, done against the official docs at that time (see `src/services/platform.js`).

## Project layout

```
index.html               app shell (all screens, modals, accessible controls)
src/main.js              orchestrator: one state, one loop, lifecycle, audio, platform hooks
src/config/              fighters.js (10 data-driven fighters), arenas.js
src/game/                pure simulation: combat.js, rounds.js, ai.js, input.js, loop.js, rng.js
src/render/              scene.js (renderer/camera/quality), models.js + looks.js (procedural fighters),
                         poses.js (pose library), fighter.js (animation), arena.js, effects.js, director.js
src/ui/                  select.js, battle.js (HUD), overlays.js (modals)
src/services/            audio.js (Web Audio synth), storage.js (versioned localStorage), platform.js (no-op adapters)
public/                  favicon + third-party notices (copied into builds)
tests/                   node:test unit tests
scripts/                 browser-smoke, package-release, perf-probe, capture-marketing, balance-sim
.github/workflows/       deploy.yml (GitHub Pages)
references/              concept sheets (reference only, never shipped)
```

Docs: [PROGRESS.md](PROGRESS.md) · [ART_DIRECTION.md](ART_DIRECTION.md) · [LICENSES.md](LICENSES.md) · [RELEASE_QA.md](RELEASE_QA.md)

## Debug hook

Adding `?lcdebug` to the URL exposes a small read-only state object (`window.__LC__`) plus a few test helpers that the automated browser checks use. Without the query parameter, none of this is exposed in production builds.
