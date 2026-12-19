# Dawn Patrol Post

![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/zalana28/best-flight-game-20261219-1200/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/zalana28/best-flight-game-20261219-1200/reward.svg)

An entry for [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200) on make.fun.

You are the dawn mail pilot for a coastal valley. Roll down the grass strip as the
sun comes up over the harbour, thread **eight glowing post rings** — Harbour Gate,
Lighthouse Turn, River Bend, Town Clock, Pine Ridge, North Col, Cloud Shelf and the
Homeward Hoop — then bring the little cream-and-crimson monoplane home and roll to a
stop before breakfast. Centred, fast ring passes score more; a gentle touchdown and
a quick run add bonuses. Stall it, ditch it in the harbour or arrive sideways and
the mail is soggy.

## Play

Serve the folder and open it in a desktop browser — no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

| Control | Action |
| --- | --- |
| Shift / Ctrl / mouse wheel | throttle up / down |
| ← → or A D, or mouse position | bank and turn |
| ↑ ↓ or W S | climb and dive |
| C | chase view / cockpit view |
| Space | brake |
| P | pause |
| M | sound on/off |
| R | restart the run |
| Enter / click | start |

## What is in the valley

- A projected heightfield world drawn on plain canvas: sea with sun glitter and
  sailboats, a curving coast and beach, a river winding past patchwork fields and
  roads, a red-roofed town with a clock tower, pine forests, a lighthouse with a
  rotating beam, hangars and a windsock at the strip, and snow-dusted ranges east
  and north — all under a golden-hour sky with fading stars and dawn clouds.
- A hand-drawn vector monoplane (roundels, mail satchel emblem, spinning propeller,
  nav lights, exhaust wisps, wingtip vapour in hard banks) in chase view, and a
  full cockpit with windscreen frame, cowling and propeller arc.
- Lit instruments in both views: airspeed (knots), attitude, altitude (feet),
  heading, climb rate and a throttle quadrant — plus a compass tape, an objective
  card with ring pips, score, timer, target distance, an off-screen target arrow,
  and a valley chart minimap.
- A real little flight model: throttle/drag/gravity speed, banked turns, stall
  break, ground roll and rotation, touchdown quality judged on sink, speed,
  alignment and bank, rough-field and harbour crash states, and a finish card.
- Synthesised WebAudio: engine note tied to throttle, wind with airspeed, ring
  chimes — silent until the first key or click, M to mute.

## Layout

- `game/` — the playable game as static files (`game/index.html` + `game/src/main.js`),
  zero network requests, zero dependencies.
- `screenshots/` — four real renders of the game (title, banked chase, cockpit,
  final approach), staged with the deterministic `?shot=1..4` presets in `shots.json`.
- `main.ts` — Node 22 entry that hands the game in: copies `game/` and
  `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
  with the vendored `vendor/makefun-game.ts`, copied from the kit unchanged.
- `NOTES.md` — the design dossier.

## License

MIT — see `LICENSE`. The name, art, sounds and valley are original to this entry.
