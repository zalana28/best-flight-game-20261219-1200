# Skybound Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zalana28/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zalana28/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original golden-hour flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

You are the evening mail pilot of the little prop plane **Petrel**. Take off
from the home strip, thread **eight glowing courier rings** — out over the
sea, past the lighthouse, back through the foothills — and land on the
runway before the light goes. The whole valley is recognisable from the
air: a curving coastline and beach, patchwork fields, a winding river, a
harbour town with lit windows, sailboats, pine forest, and snow-capped
peaks to the east, all under a low western sun.

![Title over the valley](screenshots/1-title-ring-circuit.jpg)
![Ring 3 over the sea](screenshots/2-ring-over-the-sea.jpg)
![Runway final](screenshots/3-runway-final.jpg)
![Cockpit in the foothills](screenshots/4-cockpit-foothills.jpg)

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). No network, no build, no assets — everything is
generated in code.

| Control | Action |
|---|---|
| ↑ / ↓ or W / S | pitch the nose |
| ← / → or A / D | bank and turn |
| Mouse | steer (offset from centre banks/pitches) |
| SHIFT / CTRL | throttle up / down (SPACE for full) |
| C | cockpit ⇄ chase view |
| P / M / R | pause / mute / restart |

The HUD shows altitude (ft tape + dial), speed (kt tape + dial), heading
(compass tape + dial), an attitude indicator, throttle, warning lamps
(STALL / GEAR / MAIL), a north-up minimap with the ring circuit, and the
current objective with distance and a bearing arrow. Score is 1,200 per
ring plus a landing and time bonus; your best delivery time is kept.

## Tech

- `game/src/main.js` — the entire game: a hand-rolled 3D projector on
  Canvas 2D. Heightfield terrain (deterministic hash-noise) with biome
  colouring, sun shading, contour bands and distance haze; projected
  runway with markings and edge lights, roads, river, ~1,100 pine trees,
  a 120-building town, lighthouse with sweeping beam, sailboats, clouds,
  birds, and glowing rings with beacon pillars.
- The aircraft is drawn vector-style in chase view (banking, spinning prop,
  nav-light strobes, exhaust wisps) and as a cockpit with nose, prop disc,
  canopy frame and rear-view mirror.
- Engine sound is synthesized with WebAudio oscillators; ring chimes too.
- `main.ts` (Node 22, standard library only) hands the entry in: it copies
  `game/` and `screenshots/` to `/output` and writes `dossier.json` using
  the vendored `vendor/makefun-game.ts`, copied unchanged from the kit.
- Screenshots are real renders of the game's own code, staged with the
  deterministic `?shot=1..4` presets listed in `shots.json` (the plane
  keeps flying from each preset, so no two frames are identical).

## License

MIT — see [LICENSE](LICENSE).
