# Skybound Courier — dossier

## The game

An original, complete flight game. You fly the mail plane **Petrel** at
golden hour over a coastal valley: take off from the home runway, fly
through eight glowing courier rings in sequence (the next one is gold,
with a beacon pillar and chevrons; finished ones turn green), then land
back on the strip. Score = 1,200 per ring + 2,000 landing + a time bonus;
best delivery time persists in localStorage. Crashing into terrain or the
sea ends the run with a score card; touching down early lets you take off
again. A soft world edge turns the nose home instead of a wall.

## What the screenshots show

1. **1-title-ring-circuit.jpg** — title/objective overlay over the chase
   view: aircraft large in frame (cream/teal/orange mail livery, roundels,
   spinning prop, pilot in the canopy), runway with threshold markings and
   edge lights below, harbour town right, river and foothills ahead, ring
   chevrons ahead, compass tape, minimap, lit instrument panel.
2. **2-ring-over-the-sea.jpg** — banking over the sea toward gold ring 3,
   sailboats below, altitude/speed tapes, objective panel with ring pips,
   distance, timer, score and bearing arrow.
3. **3-runway-final.jpg** — all 8 rings done (MAIL lamp lit), on final for
   the runway with the town, lighthouse, coast and completed green rings
   in frame.
4. **4-cockpit-foothills.jpg** — cockpit view: nose and prop disc, canopy
   frame, rear-view mirror, gold ring 7 against the foothills, bigger
   instrument panel.

Every shot carries altitude, speed and heading three ways (tapes, dials,
compass), because the brief asks for them on the HUD.

## Controls

Arrows/WASD pitch and bank, mouse steers by offset, SHIFT/CTRL throttle
(SPACE full), C cockpit/chase, P pause, M mute, R restart, ENTER/click to
start. Ground roll, lift-off above ~34 m/s with pitch, stall mush below
30 m/s, banked turns, speed bleed in climbs — a forgiving arcade model.

## How it is built

- One ES module, `game/src/main.js` (~1,050 lines), no libraries, no
  assets, no network requests. `game/index.html` is a canvas shell.
- Hand-rolled 3D: camera basis from heading/pitch/roll, perspective
  projection, painter's-algorithm sorting. Terrain is a heightfield from
  deterministic hash-noise (coast curve, river carve, eastern/northern
  peaks, flattened airfield/town shelf), coloured by biome (sea with sun
  glitter, beach, patchwork fields, forest, rock, snow), west-sun shaded,
  contour-banded on high ground, hazed with distance.
- Scenery is generated once from fixed seeds: ~1,150 pines, ~120 town
  buildings with lit windows, hangar, tower, windsock, lighthouse with a
  sweeping beam, sailboats, drifting clouds, birds, early stars.
- The runway is subdivided geometry with centreline dashes, threshold
  piano keys and glowing edge lights; roads and the coast road are
  projected ribbons.
- Audio is synthesized: two detuned oscillators through a lowpass for the
  engine (pitch follows throttle/speed), sine chimes for rings/landing.
  Starts on first input; M mutes.
- `?shot=1..4` presets stage deterministic screenshot moments (position,
  heading, ring progress, camera); the plane keeps flying forward from
  each preset, so frames are live renders, never frozen or identical.

## Verification done

- Served locally (`node serve.ts`) and screenshotted all four presets in
  headless Chromium at 1280×720; viewed each shot and fixed overlaps
  (title vs HUD, objective arrow, mirror vs compass), ring orientation
  (rings now face the approaching pilot), and camera pitch so the target
  sits above the nose.
- Play-tested with synthetic keys: ENTER → SHIFT throttle → lift-off →
  climb (airborne, ~93 m, 65 m/s, mode flying). Zero console/page errors,
  zero external requests. ~34 fps in headless Chromium on this VM.
- Frame-diff: the four screenshots are four different scenes/states
  (title, sea ring, runway final, cockpit); within a preset the plane,
  prop, clouds, birds and beacon keep moving.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` produces `out/game`,
  `out/screenshots` and a valid `out/dossier.json` under the kit caps
  (4 screenshots, each well under 256 KiB).

## Originality

Name, livery, valley layout, ring circuit, HUD and sounds are all
original to this entry; no commercial game is copied or referenced.
