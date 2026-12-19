# Dawn Patrol Post — dossier

Entry for make.fun `best-flight-game-20261219-1200` ("Make the best flight game").
Original name, art, sounds and world; no library, no assets, no network.

## The game in one paragraph

A golden-hour mail run. Take off from a grass strip beside a harbour, thread eight
glowing rings in sequence over a recognisable coastal valley (lighthouse, river,
red-roofed town with clock tower, pine ridge, north col), then land back on the
strip and roll to a stop. Score rewards centred fast ring passes, a gentle
touchdown and a quick run; the best score persists in `localStorage`.

## How it is built

- `game/index.html` is a shell; everything lives in `game/src/main.js` (~1,100 lines
  of plain ES module, canvas 2D). It loads nothing else.
- World: an analytic heightfield `terrainH(x, z)` — coast curve, river valley,
  eastern range, northern ridge, town bench, flattened airfield — rendered as a
  projected, depth-sorted, slope-shaded, haze-blended polygon mesh. Fields, river
  ribbon, roads, runway with threshold bars/centreline/edge lights, hangars,
  windsock, ~110 town buildings with pitched roofs and a clock tower, ~400 trees,
  sailboats, a lighthouse with rotating beam, dawn clouds, sun glitter on the sea.
- Aircraft: hand-drawn vector monoplane for chase view (banking, prop disc, nav
  lights, gear, exhaust, wingtip vapour, ground shadow) and a cockpit view
  (windscreen frame, cowling, prop arc, glareshield, switch row).
- Instruments lit in both views: knots, attitude, altitude ft, heading, climb
  fpm, throttle quadrant; plus compass tape, objective card (ring pips, score,
  timer, target distance), off-screen target arrow, valley-chart minimap,
  stall/terrain warnings and message banners.
- Flight model: throttle vs drag vs gravity-along-path speed, banked-turn heading,
  stall break below ~52 kt, ground roll/rotation, touchdown judged on sink rate,
  speed, runway alignment and bank; off-strip or harbour arrivals crash; finishing
  requires all 8 rings plus a full stop on the strip.
- Controls: arrows/WASD, mouse-position steering, wheel/Shift/Ctrl throttle,
  Space brake, C camera, P pause, M mute, R restart, Enter/click start.
- Audio: WebAudio synthesis only (engine sawtooth + lowpass, band-passed wind
  noise, two-note ring chime), created on first interaction, mutable.
- Screenshot presets `?shot=1..4` deterministically stage title / banked chase /
  cockpit / final approach (see `shots.json`); screenshots are unedited JPEG
  renders of the game's own code at 1280×720, each under 256 KiB.

## Verification done locally

- Served with `node serve.ts`, driven headless in Chromium: all four presets
  rendered and visually inspected (no overlaps, no blank frames); synthetic
  Enter + Shift + ArrowUp play-test rolled, rotated and climbed airborne.
- Zero console errors; the only requests were the page and `src/main.js` on
  localhost — no external network.
- `MAKEFUN_OUTPUT_DIR=<tmp> node main.ts` produces `game/`, `screenshots/` and
  `dossier.json` without refusal.

## Files

- `main.ts` — kit-pattern hand-in program (Node 22, stdlib only).
- `vendor/makefun-game.ts` — copied from the official kit unchanged.
- `serve.ts` — tiny static server for local play.
- `game/index.html`, `game/src/main.js` — the game.
- `screenshots/1-title.jpg`, `2-bank.jpg`, `3-cockpit.jpg`, `4-landing.jpg`.
- `shots.json`, `README.md`, `LICENSE` (MIT), `.makefun/owner.json`.
