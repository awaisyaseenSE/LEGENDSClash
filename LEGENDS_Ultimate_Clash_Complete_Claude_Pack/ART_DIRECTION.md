# Art direction — LEGENDS: ULTIMATE CLASH

## Pillars
- **Premium arcade, stylized semi-realistic, low-poly friendly.** Strong silhouettes and readable poses matter more than detail.
- **Dark midnight-navy UI with champagne gold.** Warm orange marks the player and cool teal marks the CPU, always paired with a text label (YOU / CPU) so status never depends on colour alone.
- **Original everything.** The concept sheets in `references/` set the mood and composition only. No portraits, stat numbers or labels were copied, and no commercial game's characters, names, logos, UI or levels were used.

## Palette (CSS tokens in `src/styles.css`)
| Token | Hex | Use |
| --- | --- | --- |
| Background | `#0A0F1C` | page / loading |
| Panel / Panel 2 | `#121C2D` / `#1A283C` | cards, buttons |
| Text / Muted | `#F5F3ED` / `#AAB5C8` | copy |
| Gold / Gold light | `#E9B85D` / `#FFD991` | primary actions, selection, logo |
| Player / CPU | `#F5A35E` / `#47D6DF` | side accents (with YOU/CPU text) |
| Health / Danger | `#65D28B` / `#E66C70` | HP bar, low HP |

Typography uses system fonts only (no font downloads). Display text uses a condensed italic stack (Avenir Next Condensed / Arial Narrow / Roboto Condensed fallbacks) at weight 900.

## Fighters: how they are made
All ten share one **17-joint rig**: hips, spine, chest, neck, head, shoulders, elbows, wrists, hips, knees and ankles. Each fighter differs by:
- **Proportions** (`body` in `src/config/fighters.js`): overall scale, shoulder width, torso girth, limb thickness, head size, waist, and male/female torso profile.
- **Costume and silhouette** (`src/render/looks.js`): primitives (lathe-turned torsos, tapered limbs, ellipsoids, cylinders, cones, extruded parts) for hair, masks, hoods, gloves, wraps, belts, shorts, armour, pauldrons and coat tails. Scarves, braids, ponytails, headband tails and coat tails swing with secondary motion.
- **Motion** (`src/render/poses.js`): a stance archetype (karate, boxer, ninja, muay thai, cyber, kung fu, wrestler, street, taekwondo, power), plus punch type, kick type, victory pose and a unique special-move pose timeline.
- **Materials**: matte cloth/skin, metal (Cyber-X, Overlord, gloves, trims) and unlit glow (seams, visor, inlays). These are vertex-coloured and merged per bone for performance.

| Fighter | Silhouette notes | Special (visual) |
| --- | --- | --- |
| RYUZO | spiky dark hair, red/black asymmetric jacket with white slash, baggy black pants | Ember Palm: ember orb charge, advancing palm, orange burst |
| TITAN | very broad bald boxer, short beard, oversized black-gold gloves, trunks, boots | Seismic Uppercut: gold rising arc + ground ring |
| SHADOW | lean, purple-banded mask and headband, chest straps, trailing scarf | Violet Dash: violet streak trail, slash arc |
| BLAZE | shirtless, red headband with tails, flame-trim shorts, white wraps, barefoot | Phoenix Knee: flame orb at the knee, fire trail and burst |
| CYBER-X | silver/blue robot, cyan visor, seams and chest core, V crest | Pulse Wave: three expanding cyan arcs out to the true reach |
| LUNA | top-knot with jade pin and long braid, jade wrap top, white baggy pants | Jade Spiral: two alternating palms with jade swirl arcs |
| BRUTUS | huge wrestler, big beard and mohawk, russet singlet, steel knee pads | Boulder Slam: overhead slam, shockwave rings and dust |
| GHOST | ash hooded jacket with crimson panels, white fringe | Mirage Rush: feint back-step, crimson streaks, rushing punch |
| STORM | white dobok with cobalt trim, black belt, long ponytail | Thunder Heel: full spin into a long lightning-blue arc |
| OVERLORD | charcoal/gold plated armour, big pauldrons, violet inlays, coat tails | Eclipse Burst: violet orb charge, two-hand burst + ring |

Every fighter has idle, walk, punch, kick, block, hurt, knockout and victory animations. The special-move effects are sized from each move's real reach, so what you see matches the hitbox.

## Arenas
- **Sunset Temple**: peach-to-violet sky gradient, sun with halo, three layered hill ridges, distant pagodas, a temple hall with curved roof and lanterns, a gate, stone balustrade, stone lanterns, low-poly red maple trees and falling leaves. Warm key light with a peach rim.
- **Neon Rooftop**: navy sky, instanced skyline with procedurally lit windows, abstract non-brand neon signs (triangle, chevrons, ring, zig-zag), rooftop rail with cyan light strips, stairwell hut with satellite dish, AC units, water tank, overhead truss and floor hazard stripes. Cool key light with a violet rim. No hazards and no falling.

The fight zone (x from −5 to +5) stays clear. All decor sits behind the fighters or outside the frame.

## Effects
Impact burst (star sprite), sparks (single Points buffer), energy arcs (partial tori), ground shock rings, block shield (icosphere shell + wireframe), dust puffs, dash streaks and charge orbs. Everything is pooled, nothing is allocated per frame, and everything is additive. Feedback also includes a short hit flash, hitstop, mild camera shake, KO slow-motion and a screen flash. **Reduced motion** removes the shake, flashes and slow-mo but keeps gameplay unchanged.

## UI composition
- **Selection:** logo + record + mute/settings across the top. Fighter info and stats on the left, the live 3D preview on a gold pedestal in the centre, and CPU opponent, arena (with real rendered thumbnails), difficulty and a big gold FIGHT button on the right. The roster runs along the bottom. Portrait phones stack everything into a scrollable column.
- **Battle:** health, name and round pips top-left and top-right (skewed bars with a damage trail), a central timer with round label, special meters with a READY state, and pause top-right. The movement pad sits bottom-left and the 2×2 action buttons bottom-right (56–72 px).
- **Portraits and thumbnails** are rendered from the actual in-game models and arenas at load time.

## Quality tiers
Low (DPR 1, no shadows, fewer particles, no MSAA) · Auto (mobile: DPR ≤ 1.5, no shadows; desktop: DPR ≤ 2, shadows. Drops resolution or shadows after sustained slow frames) · High (DPR ≤ 2, shadows).
