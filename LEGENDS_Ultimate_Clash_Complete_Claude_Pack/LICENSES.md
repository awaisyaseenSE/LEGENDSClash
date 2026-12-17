# Licenses and asset audit

Audit date: 17 December 2026.

## Summary
- **No third-party art, models, animations, textures, fonts, music or sound files** are used. Every fighter, arena, texture, icon, effect and sound is generated in code at runtime (Three.js geometry, canvas-drawn textures, inline SVG icons, Web Audio synthesis).
- No assets are hotlinked and no runtime network requests are made (verified by `npm run test:browser`: 0 external requests).
- The only third-party code **shipped to players** is **three.js** (MIT). Its license text ships in every build as `THIRD_PARTY_NOTICES.txt`.

## Shipped in the game build
| Component | Version | License | Source | Commercial use | Redistribution (public repo / builds) |
| --- | --- | --- | --- | --- | --- |
| three.js (core + `BufferGeometryUtils` addon) | 0.187.0 | MIT | https://github.com/mrdoob/three.js | Yes | Yes, with copyright + license notice (included in `public/THIRD_PARTY_NOTICES.txt` → `dist/*/THIRD_PARTY_NOTICES.txt`) |

## Development only (not shipped)
| Tool | Version | License | Use |
| --- | --- | --- | --- |
| Vite | 8.4.4 | MIT | dev server + bundler |
| playwright-core | 1.66.0 | Apache-2.0 | automated browser checks/screenshots (drives the locally installed Chrome) |
| Node.js `node:test` | built-in | MIT (Node.js) | unit tests |

Transitive dev dependencies are listed in `package-lock.json`. None of them end up in `dist/`.

## Original game content
- All game code, fighter designs and names, arena designs, UI, procedural textures, effects and synthesized sounds were created for this project. You (the owner) hold the rights to them. The repository currently has **no open-source license** (`"license": "UNLICENSED"` in package.json), which means all rights are reserved. Add a LICENSE file if you want others to reuse the code.
- **Concept sheets** in `references/` are reference illustrations only. They are excluded from every build and kept out of the public repo by default (`.gitignore`). No portraits, numbers or labels from them were copied into the game.
- **Title:** "LEGENDS: ULTIMATE CLASH" is a working title. Trademark and name availability have **not** been checked; do that before commercial publication.
- **Fonts:** system fonts only; no font files are shipped.
- **Marketing images** in `release/marketing/` are screenshots of the actual game build (script: `scripts/capture-marketing.mjs`).

## Genre note
The game takes genre inspiration only (1v1 arcade martial arts). It contains no characters, names, logos, music, levels, models, animations or proprietary UI from any commercial fighting game. Content is non-graphic: no blood, gore, weapons, gambling or paid currency.
