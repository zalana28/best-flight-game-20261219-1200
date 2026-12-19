// Dawn Patrol Post — an original golden-hour flight game.
// You are the dawn mail pilot for a coastal valley: thread eight glowing post rings
// (over the harbour, the river town, the pine ridge and the lighthouse), then bring
// the little cream-and-crimson monoplane home to the grass strip before the sun is up.
// Pure canvas 2.5D: a projected heightfield world (sea, coast, fields, river, town,
// mountains), a hand-drawn aircraft, lit instruments, and no network, no library.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

// ---------- deterministic helpers ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function mixc(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ---------- world shape ----------
// x = east, z = north, y = up (metres). The sea is west, mountains east and north,
// a river winds down the valley floor past the town to the harbour.
const coastX = (z) => -1900 + 650 * Math.sin(z / 1900) + 260 * Math.sin(z / 640 + 1.7);
const riverX = (z) => -250 + 520 * Math.sin(z / 1500 + 0.4) + 140 * Math.sin(z / 520);
const RUNWAY = { x: -780, z0: -3300, z1: -1500, w: 90, y: 22 }; // grass strip, heading north
const TOWN = { x: 650, z: 750 };
function terrainH(x, z) {
  const dCoast = x - coastX(z);
  let h = 55 + 34 * Math.sin(x / 900 + 1.3) * Math.cos(z / 1100)
        + 22 * Math.sin(x / 380 - z / 610) + 12 * Math.sin((x + z) / 210);
  h += smooth(900, 4200, x) * 980 * (0.72 + 0.28 * Math.sin(z / 1300 + 0.8));       // eastern range
  h += smooth(3000, 5600, z) * 760 * (0.7 + 0.3 * Math.cos(x / 1500));              // northern ridge
  h += smooth(2600, 5200, -z) * 260;                                               // southern hills
  const dRiver = Math.abs(x - riverX(z));
  h = lerp(26 + 6 * Math.sin(z / 700), h, smooth(180, 950, dRiver));               // valley floor
  const dTown = Math.hypot(x - TOWN.x, z - TOWN.z);
  h = lerp(34, h, smooth(420, 1100, dTown));                                       // town bench
  const inStrip = smooth(260, 60, Math.abs(x - RUNWAY.x)) * smooth(-3700, -3350, z) * smooth(-1150, -1480, z);
  h = lerp(h, RUNWAY.y, clamp(inStrip, 0, 1));                                     // airfield flatten
  if (dCoast < 0) h = lerp(-26, h, smooth(-420, 60, dCoast));                      // seabed to beach
  return h;
}
const RINGS = [
  { x: -780, y: 300, z: -700, name: 'Harbour Gate' },
  { x: -1650, y: 360, z: 350, name: 'Lighthouse Turn' },
  { x: -350, y: 330, z: 1250, name: 'River Bend' },
  { x: 650, y: 420, z: 2050, name: 'Town Clock' },
  { x: 1750, y: 720, z: 2750, name: 'Pine Ridge' },
  { x: 600, y: 980, z: 3750, name: 'North Col' },
  { x: -900, y: 640, z: 2900, name: 'Cloud Shelf' },
  { x: -1500, y: 430, z: 900, name: 'Homeward Hoop' },
].map((r) => ({ ...r, r: 95 }));
const FIELD_COLORS = [[196, 164, 92], [150, 172, 84], [110, 158, 78], [212, 182, 110], [128, 166, 96], [176, 140, 84]];
const rng = mulberry(20261219);
const fields = [];
for (let i = 0; i < 90; i++) {
  const z = -4200 + rng() * 7800, x = riverX(z) + (rng() - 0.5) * 2600;
  if (Math.abs(x - RUNWAY.x) < 320 && z > -3800 && z < -1000) continue;
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < 650) continue;
  fields.push({ x, z, w: 260 + rng() * 420, d: 220 + rng() * 380, rot: (rng() - 0.5) * 0.5, c: FIELD_COLORS[i % FIELD_COLORS.length] });
}
const buildings = [];
for (let i = 0; i < 110; i++) {
  const a = rng() * TAU, rad = Math.pow(rng(), 0.6) * 520;
  const x = TOWN.x + Math.cos(a) * rad * 1.25, z = TOWN.z + Math.sin(a) * rad;
  buildings.push({ x, z, w: 34 + rng() * 46, d: 34 + rng() * 46, h: 26 + rng() * (rad < 180 ? 95 : 46),
    wall: [[238, 222, 196], [226, 198, 168], [214, 178, 150], [240, 230, 210]][i % 4],
    roof: [[168, 74, 58], [142, 62, 52], [120, 70, 66], [186, 92, 64]][i % 4] });
}
buildings.push({ x: TOWN.x, z: TOWN.z, w: 54, d: 54, h: 210, wall: [244, 232, 204], roof: [150, 58, 50], tower: true });
const trees = [];
for (let i = 0; i < 520; i++) {
  const x = -2600 + rng() * 7600, z = -5200 + rng() * 10400;
  const h = terrainH(x, z);
  if (h < 30 || h > 720) continue;
  if (Math.abs(x - riverX(z)) < 130 || Math.hypot(x - TOWN.x, z - TOWN.z) < 620) continue;
  if (Math.abs(x - RUNWAY.x) < 300 && z > -3900 && z < -950) continue;
  trees.push({ x, z, h, s: 0.7 + rng() * 0.9, pine: rng() < 0.72 });
}
const clouds = [];
for (let i = 0; i < 46; i++) clouds.push({ x: -5200 + rng() * 10400, y: 900 + rng() * 850, z: -5600 + rng() * 11200, s: 260 + rng() * 560, seed: rng() * 10 });
const boats = [];
for (let i = 0; i < 9; i++) { const z = -3600 + rng() * 7200; boats.push({ x: coastX(z) - 500 - rng() * 1600, z, rot: rng() * TAU, c: [[240, 238, 230], [196, 80, 64], [70, 110, 150]][i % 3] }); }
const LIGHTHOUSE = { x: coastX(350) + 60, z: 350 };
LIGHTHOUSE.y = terrainH(LIGHTHOUSE.x, LIGHTHOUSE.z);

// ---------- game state ----------
const S = {
  mode: 'title', // title | flying | paused | crashed | finished
  view: 'chase', // chase | cockpit
  frozen: false, time: 0, score: 0, ring: 0, message: '', messageT: 0,
  pos: { x: RUNWAY.x, y: RUNWAY.y + 4, z: RUNWAY.z0 + 180 },
  heading: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, vy: 0,
  grounded: true, stall: false, muted: false, best: Number(localStorage.getItem('dawn-patrol-best') || 0),
  particles: [], shake: 0, prop: 0, mouseSteer: null, finishedAt: 0,
};
function reset(toTitle) {
  S.mode = toTitle ? 'title' : 'flying'; S.time = 0; S.score = 0; S.ring = 0;
  S.pos = { x: RUNWAY.x, y: RUNWAY.y + 4, z: RUNWAY.z0 + 180 };
  S.heading = 0; S.pitch = 0; S.roll = 0; S.speed = 0; S.throttle = 0; S.vy = 0;
  S.grounded = true; S.stall = false; S.particles = []; S.shake = 0;
  say(toTitle ? '' : 'Throttle up (Shift), lift off at 55 kt, thread the gold ring');
}
function say(m) { S.message = m; S.messageT = 4.5; statusEl.textContent = m; }
const knots = () => S.speed * 1.944;
const altFt = () => Math.max(0, S.pos.y * 3.281);
const headingDeg = () => ((S.heading * 180 / Math.PI) % 360 + 360) % 360;
function objective() {
  if (S.ring < RINGS.length) return `Ring ${S.ring + 1}/${RINGS.length} — ${RINGS[S.ring].name}`;
  return 'All mail delivered — land on the strip';
}
function targetPos() {
  return S.ring < RINGS.length ? RINGS[S.ring] : { x: RUNWAY.x, y: RUNWAY.y + 60, z: (RUNWAY.z0 + RUNWAY.z1) / 2 };
}

// ---------- audio (synthesised, starts on first interaction) ----------
let AC = null, engOsc = null, engGain = null, windGain = null;
function ensureAudio() {
  if (AC || S.frozen) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 55;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    engGain = AC.createGain(); engGain.gain.value = 0;
    engOsc.connect(lp).connect(engGain).connect(AC.destination); engOsc.start();
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700;
    windGain = AC.createGain(); windGain.gain.value = 0;
    src.connect(bp).connect(windGain).connect(AC.destination); src.start();
  } catch (e) { AC = null; }
}
function chime(good) {
  if (!AC || S.muted) return;
  const t = AC.currentTime;
  (good ? [880, 1318] : [196, 147]).forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.16, t + i * 0.13); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.13 + 0.5);
    o.connect(g).connect(AC.destination); o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.55);
  });
}
function updateAudio() {
  if (!AC) return;
  const on = !S.muted && (S.mode === 'flying');
  engGain.gain.value = on ? 0.015 + S.throttle * 0.05 : 0;
  engOsc.frequency.value = 48 + S.throttle * 85 + S.speed * 0.25;
  windGain.gain.value = on ? clamp(S.speed / 90, 0, 1) * 0.035 : 0;
}

// ---------- input ----------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  ensureAudio(); if (AC && AC.state === 'suspended') AC.resume();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === 'enter' && S.mode === 'title') reset(false);
  else if ((k === 'enter' || k === 'r') && (S.mode === 'crashed' || S.mode === 'finished')) reset(false);
  else if (k === 'c') { S.view = S.view === 'chase' ? 'cockpit' : 'chase'; say(S.view === 'cockpit' ? 'Cockpit view' : 'Chase view'); }
  else if (k === 'p' && (S.mode === 'flying' || S.mode === 'paused')) S.mode = S.mode === 'flying' ? 'paused' : 'flying';
  else if (k === 'm') { S.muted = !S.muted; say(S.muted ? 'Sound off' : 'Sound on'); }
  else if (k === 'r' && S.mode === 'flying') reset(false);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove', (e) => {
  S.mouseSteer = { x: (e.clientX / W) * 2 - 1, y: (e.clientY / H) * 2 - 1, t: performance.now() };
});
canvas.addEventListener('pointerdown', () => {
  ensureAudio(); if (AC && AC.state === 'suspended') AC.resume();
  if (S.mode === 'title' || S.mode === 'crashed' || S.mode === 'finished') reset(false);
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); S.throttle = clamp(S.throttle - Math.sign(e.deltaY) * 0.08, 0, 1); }, { passive: false });

// ---------- flight model ----------
function burst(x, y, z, color, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, b = Math.random() * TAU, v = spread * (0.3 + Math.random());
    S.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(b) * v * 0.7, vz: Math.sin(a) * v, life: 1.4, color, size: 3 + Math.random() * 5 });
  }
}
function crash(why) {
  if (S.mode !== 'flying') return;
  S.mode = 'crashed'; S.shake = 14; chime(false);
  burst(S.pos.x, S.pos.y + 6, S.pos.z, [232, 150, 80], 70, 26);
  say(why);
}
function step(dt) {
  if (S.mode !== 'flying') return;
  S.time += dt;
  const left = keys.has('arrowleft') || keys.has('a'), right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup') || keys.has('w'), down = keys.has('arrowdown') || keys.has('s');
  let rollTarget = (right ? 0.85 : 0) - (left ? 0.85 : 0);
  let pitchTarget = (up ? 0.34 : 0) - (down ? 0.38 : 0);
  const mouseFresh = S.mouseSteer && performance.now() - S.mouseSteer.t < 2600 && !left && !right && !up && !down;
  if (mouseFresh && !S.grounded) {
    rollTarget = clamp(S.mouseSteer.x * 1.15, -0.95, 0.95);
    pitchTarget = clamp(-S.mouseSteer.y * 0.42, -0.42, 0.38);
  }
  if (keys.has('shift')) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.has('control')) S.throttle = clamp(S.throttle - dt * 0.7, 0, 1);
  const brake = keys.has(' ') ? 14 : 0;
  S.roll += (rollTarget - S.roll) * Math.min(1, dt * 3.2);
  S.pitch += (pitchTarget - S.pitch) * Math.min(1, dt * 2.6);
  const groundH = terrainH(S.pos.x, S.pos.z);
  const agl = S.pos.y - groundH;
  // speed: engine thrust vs drag, gravity along the flight path
  const thrust = S.throttle * 17, drag = 0.0021 * S.speed * S.speed + brake * 0.25;
  S.speed = clamp(S.speed + (thrust - drag - Math.sin(S.pitch) * 9.8 * (S.grounded ? 0 : 1)) * dt, 0, 96);
  S.stall = !S.grounded && S.speed < 27 && agl > 12;
  if (S.stall) S.pitch += (-0.42 - S.pitch) * dt * 1.6;
  if (!S.grounded) S.heading += Math.tan(S.roll) * 9.8 / Math.max(24, S.speed) * dt * 1.55;
  else S.heading += ((right ? 1 : 0) - (left ? 1 : 0)) * dt * 0.22 * clamp(S.speed / 30, 0, 1);
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  S.vy = S.grounded ? 0 : Math.sin(S.pitch) * S.speed - (S.stall ? 13 : 0) - Math.abs(S.roll) * 2.2;
  S.pos.x += fx * Math.cos(S.pitch) * S.speed * dt;
  S.pos.z += fz * Math.cos(S.pitch) * S.speed * dt;
  S.pos.y += S.vy * dt;
  S.pos.x = clamp(S.pos.x, -5800, 5800); S.pos.z = clamp(S.pos.z, -5800, 5800);
  S.pos.y = Math.min(S.pos.y, 2400);
  // ground contact
  const onStrip = Math.abs(S.pos.x - RUNWAY.x) < RUNWAY.w / 2 + 14 && S.pos.z > RUNWAY.z0 - 60 && S.pos.z < RUNWAY.z1 + 60;
  const floorY = (onStrip ? RUNWAY.y : groundH) + 4;
  if (S.grounded) {
    S.pos.y = floorY;
    if (S.speed > 29 && S.pitch > 0.1) { S.grounded = false; S.pos.y += 2; say('Airborne — climb to the gold ring'); burst(S.pos.x, S.pos.y, S.pos.z, [240, 230, 205], 22, 9); }
    if (!onStrip && S.speed > 16) crash('You rolled off the strip into the rough. Press R to try again.');
    if (S.ring >= RINGS.length && S.speed < 6 && S.time > 20) finish();
  } else if (S.pos.y <= floorY) {
    const sink = -S.vy, aligned = Math.abs(angNorm(S.heading)) < 0.35 || Math.abs(angNorm(S.heading - Math.PI)) < 0.35;
    if (onStrip && sink < 9 && S.speed < 46 && Math.abs(S.roll) < 0.42 && aligned) {
      S.grounded = true; S.pos.y = floorY; S.pitch = 0; S.roll *= 0.3;
      say(S.ring >= RINGS.length ? 'Touchdown! Roll to a stop to finish the run' : 'Touchdown — throttle up and go again');
      burst(S.pos.x, S.pos.y + 2, S.pos.z, [238, 226, 198], 30, 11); chime(true);
      if (S.ring >= RINGS.length) S.score += Math.max(0, 600 - Math.round(sink * 45));
    } else if (terrainH(S.pos.x, S.pos.z) < 4) crash('Ditched in the harbour. The mail is soggy — press R.');
    else crash(onStrip ? 'Hard arrival — too fast, steep or sideways. Press R.' : 'Down in the fields. The strip is home — press R.');
  }
  // ring threading
  if (S.ring < RINGS.length) {
    const r = RINGS[S.ring];
    const d = Math.hypot(S.pos.x - r.x, S.pos.y - r.y, S.pos.z - r.z);
    if (d < r.r * 0.92) {
      const centred = 1 - d / (r.r * 0.92);
      const pts = 400 + Math.round(centred * 350) + Math.round(clamp(S.speed - 40, 0, 45) * 4);
      S.score += pts; S.ring++;
      burst(r.x, r.y, r.z, [255, 205, 92], 90, 34); chime(true);
      say(S.ring >= RINGS.length ? `Last ring +${pts} — now land on the grass strip` : `${r.name} +${pts} — next: ${RINGS[S.ring].name}`);
    }
  }
  // wingtip vapour in a hard bank
  if (!S.grounded && Math.abs(S.roll) > 0.62 && Math.random() < 0.75) {
    const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
    for (const s of [-1, 1]) S.particles.push({ x: S.pos.x + rx * 17 * s, y: S.pos.y - 1, z: S.pos.z + rz * 17 * s, vx: 0, vy: -1, vz: 0, life: 0.9, color: [255, 244, 230], size: 4 });
  }
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 4 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
}
function finish() {
  if (S.mode !== 'flying') return;
  S.mode = 'finished'; S.finishedAt = S.time;
  const timeBonus = Math.max(0, Math.round(2400 - S.time * 7));
  S.score += timeBonus;
  if (S.score > S.best) { S.best = S.score; try { localStorage.setItem('dawn-patrol-best', String(S.best)); } catch (e) { /* private mode */ } }
  say(`Run complete in ${fmtTime(S.time)} — score ${S.score} (time bonus ${timeBonus})`);
  chime(true);
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---------- camera + projection ----------
let cam = { x: 0, y: 0, z: 0 }, basis = null, focal = 800, horizonRoll = 0;
function setupCamera() {
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  if (S.view === 'cockpit') {
    cam = { x: S.pos.x + fx * 4, y: S.pos.y + 5.2, z: S.pos.z + fz * 4 };
    horizonRoll = S.roll * 0.92;
  } else {
    const dist = S.grounded ? 74 : 88, lift = S.grounded ? 22 : 30;
    cam = { x: S.pos.x - fx * dist, y: S.pos.y + lift - Math.sin(S.pitch) * 26, z: S.pos.z - fz * dist };
    const minY = terrainH(cam.x, cam.z) + 14;
    if (cam.y < minY) cam.y = minY;
    horizonRoll = S.roll * 0.55;
  }
  const lookPitch = S.pitch * 0.72 - 0.045;
  const fwd = norm3(fx * Math.cos(lookPitch), Math.sin(lookPitch), fz * Math.cos(lookPitch));
  const r2 = norm3(fwd.z, 0, -fwd.x); // screen-right: heading north -> +x (east), heading east -> -z (south)
  const up = cross(fwd, r2);
  basis = { r: r2, u: up, f: fwd };
  focal = H * 1.12;
}
function norm3(x, y, z) { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; }
function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
function project(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * basis.f.x + dy * basis.f.y + dz * basis.f.z;
  if (cz < 8) return null;
  let sx = (dx * basis.r.x + dy * basis.r.y + dz * basis.r.z) / cz;
  let sy = (dx * basis.u.x + dy * basis.u.y + dz * basis.u.z) / cz;
  const cr = Math.cos(horizonRoll), sr = Math.sin(horizonRoll);
  const rx = sx * cr - sy * sr, ry = sx * sr + sy * cr;
  return { x: W / 2 + rx * focal, y: H * 0.46 - ry * focal, z: cz, s: focal / cz };
}
function poly(pts, fill, stroke) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
const HAZE = [246, 196, 150];
function hazed(c, depth) { return css(mixc(c, HAZE, clamp((depth - 900) / 6500, 0, 0.60))); }

// ---------- world rendering ----------
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2e4a7d'); g.addColorStop(0.34, '#7d86b4'); g.addColorStop(0.55, '#e8a37c');
  g.addColorStop(0.68, '#f7c489'); g.addColorStop(1, '#f2b183');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun low in the west, with a warm halo; stars fading overhead
  const sun = project(cam.x - 9000, 620, cam.z + 2600);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, H * 0.55);
    glow.addColorStop(0, 'rgba(255,236,190,0.95)'); glow.addColorStop(0.12, 'rgba(255,196,120,0.55)');
    glow.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(sun.x, sun.y, H * 0.032, 0, TAU); ctx.fill();
  }
  const sr = mulberry(77);
  ctx.fillStyle = 'rgba(255,250,235,0.75)';
  for (let i = 0; i < 90; i++) { const x = sr() * W, y = sr() * H * 0.3; ctx.globalAlpha = 0.25 + sr() * 0.5; ctx.fillRect(x, y, 1.6, 1.6); }
  ctx.globalAlpha = 1;
}
function cellColor(x, z, h, slope) {
  const dCoast = x - coastX(z);
  let c;
  if (h < 3) c = mixc([38, 96, 128], [64, 140, 158], clamp((h + 26) / 30, 0, 1));       // sea
  else if (dCoast < 130 && h < 46) c = [226, 198, 150];                                 // beach
  else if (h > 780) c = mixc([112, 102, 132], [246, 240, 236], smooth(900, 1250, h));   // rock to snow
  else if (h > 430) c = mixc([78, 122, 80], [112, 102, 132], smooth(430, 800, h));      // high pasture to rock
  else if (h > 190) c = mixc([104, 150, 82], [86, 118, 82], smooth(190, 430, h));       // hills
  else c = mixc([140, 172, 92], [104, 150, 82], smooth(40, 190, h));                    // valley green
  const shade = clamp(1 - slope * 0.55, 0.62, 1.12);
  return [clamp(c[0] * shade * 1.06, 0, 255), clamp(c[1] * shade, 0, 255), clamp(c[2] * shade * 0.94, 0, 255)];
}
function drawTerrain() {
  const step = 300, ext = 6300, cells = [];
  for (let gx = -ext; gx < ext; gx += step) for (let gz = -ext; gz < ext; gz += step) {
    const cx = gx + step / 2, cz = gz + step / 2;
    const dCam = Math.hypot(cx - cam.x, cz - cam.z);
    if (dCam > 9800) continue;
    const corners = [[gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step]];
    const hs = corners.map(([x, z]) => Math.max(0, terrainH(x, z)));
    const pts = corners.map(([x, z], i) => project(x, hs[i], z));
    if (pts.some((p) => !p)) continue;
    if (pts.every((p) => p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80)) continue;
    const hAvg = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
    const slope = Math.max(...hs) - Math.min(...hs);
    cells.push({ pts, depth: Math.max(...pts.map((p) => p.z)), c: cellColor(cx, cz, hAvg, slope / step), sea: hAvg < 3 });
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) poly(cell.pts, hazed(cell.c, cell.depth));
  // sun glitter path on the water
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gr = mulberry(4242);
  for (let i = 0; i < 130; i++) {
    const z = cam.z - 4200 + gr() * 8400, x = coastX(z) - 300 - gr() * 2600;
    const p = project(x, 1.5, z);
    if (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
    ctx.fillStyle = `rgba(255,205,130,${0.10 + gr() * 0.22})`;
    ctx.fillRect(p.x, p.y, clamp(p.s * 26, 2, 46), Math.max(1, p.s * 1.6));
  }
  ctx.restore();
}
function groundQuad(x, z, w, d, rot, y, fill) {
  const c = Math.cos(rot), s = Math.sin(rot), pts = [];
  for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) {
    const wx = x + lx * c - lz * s, wz = z + lx * s + lz * c;
    const p = project(wx, y !== null ? y : terrainH(wx, wz) + 1.6, wz);
    if (!p) return null;
    pts.push(p);
  }
  poly(pts, fill);
  return pts;
}
function drawFieldsRiverRoads() {
  const items = [];
  for (const f of fields) items.push({ d: Math.hypot(f.x - cam.x, f.z - cam.z), fn: () => groundQuad(f.x, f.z, f.w, f.d, f.rot, null, hazed(f.c, Math.hypot(f.x - cam.x, f.z - cam.z))) });
  items.sort((a, b) => b.d - a.d).forEach((i) => i.fn());
  // river ribbon, catching the dawn
  for (let z = -5600; z < 5600; z += 260) {
    const x1 = riverX(z), x2 = riverX(z + 260), wdt = 62;
    const pts = [[x1 - wdt, z], [x1 + wdt, z], [x2 + wdt, z + 260], [x2 - wdt, z + 260]]
      .map(([x, zz]) => project(x, Math.max(4, terrainH(x, zz)) + 1.2, zz));
    if (pts.some((p) => !p)) continue;
    poly(pts, hazed([92, 158, 176], Math.max(...pts.map((p) => p.z))));
  }
  // coast road + valley road to the town
  const road = (pts3) => {
    for (let i = 0; i < pts3.length - 1; i++) {
      const [x1, z1] = pts3[i], [x2, z2] = pts3[i + 1];
      const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 13, nz = dx / l * 13;
      const pts = [[x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x2 - nx, z2 - nz], [x2 + nx, z2 + nz]]
        .map(([x, z]) => project(x, terrainH(x, z) + 2, z));
      if (pts.some((p) => !p)) continue;
      poly(pts, hazed([196, 178, 152], Math.max(...pts.map((p) => p.z))));
    }
  };
  const coastPts = [], valleyPts = [];
  for (let z = -5200; z <= 5200; z += 520) { coastPts.push([coastX(z) + 210, z]); valleyPts.push([riverX(z) + 240, z]); }
  road(coastPts); road(valleyPts);
  road([[RUNWAY.x + 160, RUNWAY.z1], [riverX(-600) + 240, -600], [TOWN.x - 300, TOWN.z - 200]]);
}
function drawRunway() {
  const { x, z0, z1, w, y } = RUNWAY;
  groundQuad(x, (z0 + z1) / 2, w + 130, z1 - z0 + 240, 0, y + 0.6, hazed([128, 160, 88], 1600)); // mown apron
  const strip = groundQuad(x, (z0 + z1) / 2, w, z1 - z0, 0, y + 1.2, hazed([96, 96, 104], 1400));
  if (!strip) return;
  // threshold bars, centreline dashes, edge lights, windsock, hangars
  for (let i = 0; i < 6; i++) groundQuad(x - w / 2 + 12 + i * (w - 24) / 5, z0 + 46, 8, 74, 0, y + 2, 'rgba(248,246,238,0.92)');
  for (let i = 0; i < 6; i++) groundQuad(x - w / 2 + 12 + i * (w - 24) / 5, z1 - 46, 8, 74, 0, y + 2, 'rgba(248,246,238,0.92)');
  for (let z = z0 + 220; z < z1 - 160; z += 190) groundQuad(x, z, 6, 86, 0, y + 2, 'rgba(248,246,238,0.85)');
  for (let z = z0; z <= z1; z += 240) for (const s of [-1, 1]) {
    const p = project(x + s * (w / 2 + 16), y + 5, z);
    if (p) { ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 3.4, 1.4, 6), 0, TAU); ctx.fill(); }
  }
  drawBox(x + 240, z0 + 420, 150, 210, 52, [176, 96, 72], [120, 66, 56]);
  drawBox(x + 250, z0 + 760, 130, 170, 44, [196, 172, 140], [140, 84, 64]);
  const wp = project(x - 190, y, z1 - 260), wt = project(x - 190, y + 52, z1 - 260);
  if (wp && wt) {
    ctx.strokeStyle = 'rgba(240,238,230,0.9)'; ctx.lineWidth = Math.max(1, wt.s * 1.4);
    ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wt.x, wt.y); ctx.stroke();
    const sway = Math.sin(S.prop * 0.7) * 6;
    poly([wt, { x: wt.x + wt.s * 44, y: wt.y + wt.s * (7 + sway) }, { x: wt.x, y: wt.y + wt.s * 15 }], '#e8763a');
  }
}
function drawBox(x, z, w, d, h, wall, roof, tower) {
  const base = terrainH(x, z);
  const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const bot = c.map(([lx, lz]) => project(x + lx, base, z + lz));
  const top = c.map(([lx, lz]) => project(x + lx, base + h, z + lz));
  if (bot.some((p) => !p) || top.some((p) => !p)) return;
  const depth = Math.max(...top.map((p) => p.z));
  const faces = [0, 1, 2, 3].map((i) => ({ i, d: (bot[i].z + bot[(i + 1) % 4].z) / 2 })).sort((a, b) => b.d - a.d);
  for (const { i } of faces) {
    const j = (i + 1) % 4;
    const lit = i === 3 || i === 0; // west/south faces catch the sun
    poly([bot[i], bot[j], top[j], top[i]], hazed(lit ? wall : mixc(wall, [70, 64, 84], 0.42), depth));
  }
  // pitched roof ridge along z, plus lit windows on the tower
  const r1 = project(x, base + h + h * 0.34, z - d / 2), r2 = project(x, base + h + h * 0.34, z + d / 2);
  if (r1 && r2) {
    poly([top[0], top[1], r1], hazed(mixc(roof, [60, 50, 70], 0.25), depth));
    poly([top[2], top[3], r2], hazed(roof, depth));
    poly([top[1], top[2], r2, r1], hazed(mixc(roof, [255, 190, 130], 0.22), depth));
    poly([top[3], top[0], r1, r2], hazed(mixc(roof, [60, 50, 70], 0.38), depth));
  }
  if (tower) {
    const clock = project(x - w / 2 - 1, base + h * 0.82, z);
    if (clock) {
      ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(clock.x, clock.y, clamp(clock.s * 15, 2, 26), 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(clock.x, clock.y);
      ctx.lineTo(clock.x + clock.s * 9, clock.y - clock.s * 7); ctx.moveTo(clock.x, clock.y);
      ctx.lineTo(clock.x - clock.s * 4, clock.y - clock.s * 11); ctx.stroke();
    }
  }
}
function drawTownTreesBoats() {
  const items = [];
  for (const b of buildings) items.push({ d: Math.hypot(b.x - cam.x, b.z - cam.z), fn: () => drawBox(b.x, b.z, b.w, b.d, b.h, b.wall, b.roof, b.tower) });
  for (const t of trees) {
    const d = Math.hypot(t.x - cam.x, t.z - cam.z);
    if (d > 5200) continue;
    items.push({ d, fn: () => {
      const base = project(t.x, t.h, t.z), tip = project(t.x, t.h + (t.pine ? 46 : 34) * t.s, t.z);
      if (!base || !tip) return;
      const wdt = clamp(base.s * 15 * t.s, 1, 30);
      if (t.pine) {
        poly([{ x: base.x - wdt, y: base.y }, { x: base.x + wdt, y: base.y }, tip], hazed([52, 96, 62], d));
        const mid = { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2 };
        poly([{ x: mid.x - wdt * 0.68, y: mid.y }, { x: mid.x + wdt * 0.68, y: mid.y }, tip], hazed([66, 116, 72], d));
      } else {
        ctx.fillStyle = hazed([96, 128, 62], d);
        ctx.beginPath(); ctx.arc(tip.x, tip.y + wdt * 0.4, wdt * 0.95, 0, TAU); ctx.fill();
        ctx.fillStyle = hazed([128, 156, 76], d);
        ctx.beginPath(); ctx.arc(tip.x - wdt * 0.3, tip.y, wdt * 0.55, 0, TAU); ctx.fill();
      }
    } });
  }
  for (const b of boats) items.push({ d: Math.hypot(b.x - cam.x, b.z - cam.z), fn: () => {
    const p = project(b.x, 3, b.z); if (!p) return;
    const s = clamp(p.s, 0.02, 1.4);
    poly([{ x: p.x - 34 * s, y: p.y }, { x: p.x + 40 * s, y: p.y }, { x: p.x + 26 * s, y: p.y + 9 * s }, { x: p.x - 22 * s, y: p.y + 9 * s }], hazed(b.c, p.z));
    poly([{ x: p.x, y: p.y }, { x: p.x, y: p.y - 52 * s }, { x: p.x + 30 * s, y: p.y - 4 * s }], 'rgba(252,248,238,0.95)');
    poly([{ x: p.x - 3 * s, y: p.y }, { x: p.x - 3 * s, y: p.y - 44 * s }, { x: p.x - 26 * s, y: p.y - 4 * s }], 'rgba(240,228,205,0.9)');
  } });
  items.sort((a, b) => b.d - a.d).forEach((i) => i.fn());
  // lighthouse with a rotating beam
  const lh = LIGHTHOUSE;
  drawBox(lh.x, lh.z, 42, 42, 150, [246, 240, 228], [176, 62, 52]);
  for (let i = 0; i < 3; i++) groundQuad(lh.x, lh.z, 46, 46, 0, lh.y + 34 + i * 44, 'rgba(196,70,58,0.85)');
  const lamp = project(lh.x, lh.y + 168, lh.z);
  if (lamp) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const ang = S.prop * 0.35;
    const beam = ctx.createLinearGradient(lamp.x, lamp.y, lamp.x + Math.cos(ang) * W * 0.4, lamp.y + Math.sin(ang) * H * 0.16);
    beam.addColorStop(0, 'rgba(255,240,190,0.5)'); beam.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y);
    ctx.lineTo(lamp.x + Math.cos(ang) * W * 0.42, lamp.y + Math.sin(ang) * H * 0.16 - 26);
    ctx.lineTo(lamp.x + Math.cos(ang) * W * 0.42, lamp.y + Math.sin(ang) * H * 0.16 + 26);
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(lamp.x, lamp.y, clamp(lamp.s * 9, 2, 12), 0, TAU); ctx.fill();
  }
}
function drawClouds() {
  const list = clouds.map((c) => ({ c, p: project(c.x, c.y, c.z) })).filter((o) => o.p).sort((a, b) => b.p.z - a.p.z);
  for (const { c, p } of list) {
    const s = clamp(p.s * c.s * 0.72, 8, W * 0.62);
    if (p.x < -s || p.x > W + s || p.y < -s * 0.4 || p.y > H) continue;
    const r = mulberry(Math.floor(c.seed * 1000));
    for (let i = 0; i < 5; i++) {
      const ox = (r() - 0.5) * s * 1.5, oy = (r() - 0.5) * s * 0.34, rad = s * (0.22 + r() * 0.24);
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy - rad * 0.3, rad * 0.1, p.x + ox, p.y + oy, rad);
      g.addColorStop(0, 'rgba(255,238,224,0.52)'); g.addColorStop(0.62, 'rgba(250,205,178,0.30)'); g.addColorStop(1, 'rgba(240,180,165,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, rad, 0, TAU); ctx.fill();
    }
  }
}
function drawRings() {
  const order = RINGS.map((r, i) => ({ r, i, d: Math.hypot(r.x - cam.x, r.z - cam.z) })).sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const done = i < S.ring, next = i === S.ring;
    const c = project(r.x, r.y, r.z);
    if (!c) continue;
    const rad = clamp(c.s * r.r, 3, H * 0.85);
    const pulse = next ? 1 + Math.sin(S.prop * 2.4) * 0.035 : 1;
    ctx.save();
    if (next) { ctx.shadowColor = 'rgba(255,190,70,0.95)'; ctx.shadowBlur = 34; }
    ctx.strokeStyle = done ? 'rgba(140,220,170,0.28)' : next ? '#ffcf5e' : 'rgba(110,220,205,0.38)';
    ctx.lineWidth = clamp(c.s * (next ? 7.5 : 5), 1.6, 17);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rad * pulse, rad * pulse * 0.94, 0, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = next ? 'rgba(255,246,214,0.95)' : 'rgba(235,255,250,0.5)';
    ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.32);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rad * pulse, rad * pulse * 0.94, 0, 0, TAU); ctx.stroke();
    // chevrons + number flag on the active ring, light pillar to the ground
    if (next && rad > 16) {
      ctx.fillStyle = '#ffcf5e';
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const px = c.x + Math.cos(a) * rad * 1.14, py = c.y + Math.sin(a) * rad * 1.07;
        ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 6); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      const gnd = project(r.x, terrainH(r.x, r.z), r.z);
      if (gnd) {
        const lg = ctx.createLinearGradient(0, c.y, 0, gnd.y);
        lg.addColorStop(0, 'rgba(255,207,94,0.34)'); lg.addColorStop(1, 'rgba(255,207,94,0)');
        ctx.fillStyle = lg; ctx.fillRect(c.x - 3, c.y, 6, gnd.y - c.y);
      }
      ctx.font = `700 ${clamp(rad * 0.34, 13, 34)}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,246,214,0.96)';
      ctx.fillText(String(i + 1), c.x, c.y - rad * 1.14);
    }
    ctx.restore();
  }
}
function drawParticles() {
  for (const p of S.particles) {
    const q = project(p.x, p.y, p.z);
    if (!q) continue;
    ctx.fillStyle = css(p.color, clamp(p.life, 0, 1) * 0.9);
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.s * p.size, 1, 15), 0, TAU); ctx.fill();
  }
}

// ---------- the aircraft (hand-drawn vector monoplane) ----------
function drawPlaneChase() {
  const p = project(S.pos.x, S.pos.y, S.pos.z);
  if (!p) return;
  // soft shadow on the ground below
  const sh = project(S.pos.x + 26, terrainH(S.pos.x, S.pos.z) + 2, S.pos.z - 14);
  if (sh && S.pos.y - terrainH(S.pos.x, S.pos.z) < 900) {
    ctx.fillStyle = 'rgba(40,34,52,0.30)';
    ctx.beginPath(); ctx.ellipse(sh.x, sh.y, clamp(sh.s * 34, 4, 90), clamp(sh.s * 9, 2, 24), 0, 0, TAU); ctx.fill();
  }
  const u = H / 720; // design units
  ctx.save();
  ctx.translate(p.x, p.y - 64 * u);
  ctx.rotate(S.roll * 0.82);
  ctx.scale(u * 0.88, u * 0.88);
  const cream = '#f6ead2', crimson = '#b23a34', dark = '#3a2c33';
  // main wing (slight dihedral, crimson tips, cream roundels)
  const wing = (s) => {
    const g = ctx.createLinearGradient(0, -8, 0, 26);
    g.addColorStop(0, '#fdf3dc'); g.addColorStop(0.55, cream); g.addColorStop(1, '#d9c49c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s * 14, -16); ctx.quadraticCurveTo(s * 150, -30, s * 238, -20);
    ctx.quadraticCurveTo(s * 252, -16, s * 246, -2); ctx.quadraticCurveTo(s * 150, 16, s * 16, 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = crimson;
    ctx.beginPath();
    ctx.moveTo(s * 196, -25); ctx.quadraticCurveTo(s * 238, -20, s * 246, -2);
    ctx.quadraticCurveTo(s * 222, 6, s * 196, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.beginPath(); ctx.arc(s * 158, -6, 15, 0, TAU); ctx.fill();
    ctx.fillStyle = crimson; ctx.beginPath(); ctx.arc(s * 158, -6, 9.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.beginPath(); ctx.arc(s * 158, -6, 4, 0, TAU); ctx.fill();
    // aileron line + navigation light
    ctx.strokeStyle = 'rgba(90,60,40,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(s * 120, 8); ctx.quadraticCurveTo(s * 190, 4, s * 240, -1); ctx.stroke();
    ctx.fillStyle = s < 0 ? '#ff5a4e' : '#52e88a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(s * 248, -8, 4.2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  };
  wing(-1); wing(1);
  // tailplane + fin (nearest the camera)
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-86, 96); ctx.quadraticCurveTo(0, 82, 86, 96); ctx.quadraticCurveTo(88, 108, 74, 110);
  ctx.quadraticCurveTo(0, 100, -74, 110); ctx.quadraticCurveTo(-88, 108, -86, 96); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.45)'; ctx.stroke();
  ctx.fillStyle = crimson;
  ctx.beginPath();
  ctx.moveTo(-7, 104); ctx.quadraticCurveTo(-9, 44, 0, 34); ctx.quadraticCurveTo(10, 44, 8, 104);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fdf6e3'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('DP', 0.5, 84);
  // fuselage: tapered body from tail (near) to cowling (far)
  const body = ctx.createLinearGradient(-32, 0, 32, 0);
  body.addColorStop(0, '#c9ae84'); body.addColorStop(0.32, '#f8eed6'); body.addColorStop(0.55, '#fff8e6'); body.addColorStop(1, '#bfa27c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 108); ctx.quadraticCurveTo(-30, 40, -27, -34); ctx.quadraticCurveTo(-24, -78, -13, -96);
  ctx.lineTo(13, -96); ctx.quadraticCurveTo(24, -78, 27, -34); ctx.quadraticCurveTo(30, 40, 13, 108);
  ctx.quadraticCurveTo(0, 116, -13, 108); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  // crimson cheatline + mail satchel emblem
  ctx.fillStyle = crimson;
  ctx.beginPath(); ctx.moveTo(-28, 6); ctx.quadraticCurveTo(0, -2, 28, 6); ctx.lineTo(27, 20); ctx.quadraticCurveTo(0, 12, -27, 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fdf6e3'; ctx.fillRect(-11, 34, 22, 15);
  ctx.strokeStyle = crimson; ctx.lineWidth = 1.6; ctx.strokeRect(-11, 34, 22, 15);
  ctx.beginPath(); ctx.moveTo(-11, 34); ctx.lineTo(0, 44); ctx.lineTo(11, 34); ctx.stroke();
  // canopy glass with dawn reflection, pilot silhouette
  const glass = ctx.createLinearGradient(-16, -78, 16, -30);
  glass.addColorStop(0, '#ffe2b0'); glass.addColorStop(0.45, '#7fa8c4'); glass.addColorStop(1, '#33506e');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -52, 16.5, 30, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(46,34,40,0.85)';
  ctx.beginPath(); ctx.arc(0, -44, 8.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -28, 11, 8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,214,0.75)';
  ctx.beginPath(); ctx.ellipse(-6, -66, 4.5, 13, 0.35, 0, TAU); ctx.fill();
  // cowling + spinning propeller disc
  ctx.fillStyle = crimson;
  ctx.beginPath(); ctx.ellipse(0, -98, 17, 12, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(0, -104);
  ctx.fillStyle = 'rgba(60,44,40,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 13, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(70,50,42,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 13, 0, 0, TAU); ctx.stroke();
  const pa = S.prop * 9;
  ctx.strokeStyle = 'rgba(52,38,34,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -58, Math.sin(pa) * -11); ctx.lineTo(Math.cos(pa) * 58, Math.sin(pa) * 11);
  ctx.stroke();
  ctx.fillStyle = '#e8d9b8'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
  ctx.restore();
  // fixed gear + spats, visible when low
  if (S.pos.y - terrainH(S.pos.x, S.pos.z) < 260) {
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 18, 26); ctx.lineTo(s * 44, 66); ctx.stroke();
      ctx.fillStyle = crimson;
      ctx.beginPath(); ctx.ellipse(s * 47, 74, 10, 17, s * 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2c2428'; ctx.beginPath(); ctx.arc(s * 47, 86, 8, 0, TAU); ctx.fill();
    }
  }
  // exhaust wisps
  if (S.throttle > 0.15 && S.mode === 'flying') {
    ctx.fillStyle = 'rgba(250,240,225,0.35)';
    for (let i = 0; i < 4; i++) {
      const t = ((S.prop * 2.2 + i * 0.27) % 1);
      ctx.beginPath(); ctx.arc(24 + t * 16, -66 + t * 66, 3 + t * 8, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- instruments & HUD ----------
function panel(x, y, w, h, r = 12, alpha = 0.62) {
  ctx.fillStyle = `rgba(24,20,34,${alpha})`;
  ctx.strokeStyle = 'rgba(255,214,150,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function gauge(cx, cy, rad, label, valueText, frac, warn) {
  const g = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
  g.addColorStop(0, '#3d3a4e'); g.addColorStop(1, '#17141f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.fill();
  ctx.strokeStyle = warn ? '#ff7a5e' : 'rgba(255,214,150,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 9 ? '#ff8a6a' : 'rgba(255,240,210,0.8)'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rad * 0.8, cy + Math.sin(a) * rad * 0.8);
    ctx.lineTo(cx + Math.cos(a) * rad * 0.93, cy + Math.sin(a) * rad * 0.93); ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = Math.max(2, rad * 0.07); ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,190,90,0.8)'; ctx.shadowBlur = 7;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * rad * 0.78, cy + Math.sin(na) * rad * 0.78); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f4e8ce'; ctx.beginPath(); ctx.arc(cx, cy, rad * 0.11, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(11, rad * 0.42)}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText(valueText, cx, cy + rad * 0.52);
  ctx.font = `600 ${Math.max(8, rad * 0.26)}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,189,0.75)';
  ctx.fillText(label, cx, cy - rad * 0.42);
}
function horizonGauge(cx, cy, rad) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-S.roll);
  const off = clamp(S.pitch, -0.6, 0.6) * rad * 1.5;
  ctx.fillStyle = '#5d84b4'; ctx.fillRect(-rad * 1.5, -rad * 1.5 + off, rad * 3, rad * 1.5);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-rad * 1.5, off, rad * 3, rad * 1.5);
  ctx.fillStyle = '#ffe9bd'; ctx.fillRect(-rad * 1.5, off - 1.2, rad * 3, 2.4);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,150,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - rad * 0.62, cy); ctx.lineTo(cx - rad * 0.18, cy); ctx.lineTo(cx, cy + rad * 0.14);
  ctx.lineTo(cx + rad * 0.18, cy); ctx.lineTo(cx + rad * 0.62, cy); ctx.stroke();
  ctx.fillStyle = 'rgba(255,233,189,0.8)'; ctx.textAlign = 'center';
  ctx.font = `600 ${Math.max(8, rad * 0.26)}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText('ATTITUDE', cx, cy - rad * 0.55);
}
function drawInstrumentStrip() {
  const u = H / 720, bw = Math.min(W * 0.62, 760 * u), bh = 118 * u;
  const x = (W - bw) / 2, y = H - bh - 12 * u;
  panel(x, y, bw, bh, 16 * u, 0.58);
  const cy = y + bh / 2, rad = 46 * u, stepX = bw / 6;
  gauge(x + stepX * 0.5, cy, rad, 'KNOTS', String(Math.round(knots())), knots() / 185, knots() < 54 && !S.grounded);
  horizonGauge(x + stepX * 1.5, cy, rad);
  gauge(x + stepX * 2.5, cy, rad, 'ALT FT', String(Math.round(altFt())), altFt() / 8000, false);
  gauge(x + stepX * 3.5, cy, rad, 'HEADING', `${String(Math.round(headingDeg())).padStart(3, '0')}°`, headingDeg() / 360, false);
  gauge(x + stepX * 4.5, cy, rad, 'CLIMB', `${S.vy >= 0 ? '+' : ''}${Math.round(S.vy * 197)}`, 0.5 + clamp(S.vy * 197, -2000, 2000) / 4000, S.vy < -7);
  // throttle quadrant
  const tx = x + stepX * 5.5, tw = 20 * u, th = 82 * u;
  ctx.fillStyle = 'rgba(255,240,210,0.16)';
  ctx.beginPath(); ctx.roundRect(tx - tw / 2, cy - th / 2, tw, th, 8 * u); ctx.fill();
  const fillH = th * S.throttle;
  const tg = ctx.createLinearGradient(0, cy + th / 2, 0, cy - th / 2);
  tg.addColorStop(0, '#e8763a'); tg.addColorStop(1, '#ffcf5e');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.roundRect(tx - tw / 2, cy + th / 2 - fillH, tw, Math.max(fillH, 3), 8 * u); ctx.fill();
  ctx.fillStyle = '#ffe9bd'; ctx.textAlign = 'center';
  ctx.font = `700 ${13 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText(`${Math.round(S.throttle * 100)}%`, tx, cy - th / 2 - 6 * u);
  ctx.font = `600 ${10 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,189,0.75)'; ctx.fillText('THROTTLE', tx, cy + th / 2 + 15 * u);
}
function drawCompass() {
  const u = H / 720, w = 396 * u, x = (W - w) / 2, y = 14 * u, h = 44 * u;
  panel(x, y, w, h, 12 * u, 0.55);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(headingDeg() / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (d - (headingDeg() - Math.round(headingDeg() / 5) * 5)) * (w / 150);
    if (px < x + 8 || px > x + w - 8) continue;
    ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.lineWidth = deg % 45 === 0 ? 2.2 : 1.1;
    ctx.beginPath(); ctx.moveTo(px, y + h - 8 * u); ctx.lineTo(px, y + h - (deg % 45 === 0 ? 20 : 14) * u); ctx.stroke();
    if (names[deg]) {
      ctx.fillStyle = deg === 0 ? '#ffcf5e' : '#ffe9bd';
      ctx.font = `700 ${15 * u}px "Trebuchet MS", Verdana, sans-serif`;
      ctx.fillText(names[deg], px, y + 19 * u);
    }
  }
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7 * u, y + 2 * u); ctx.lineTo(W / 2 + 7 * u, y + 2 * u); ctx.lineTo(W / 2, y + 11 * u); ctx.closePath(); ctx.fill();
}
function drawMinimap() {
  const u = H / 720, s = 196 * u, x = W - s - 16 * u, y = 16 * u;
  panel(x, y, s, s, 14 * u, 0.6);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, s - 8, s - 8, 11 * u); ctx.clip();
  const mx = (wx) => x + ((wx + 6000) / 12000) * s, mz = (wz) => y + s - ((wz + 6000) / 12000) * s;
  ctx.fillStyle = '#2e5d78'; ctx.fillRect(x, y, s, s);
  ctx.fillStyle = '#7d9c5e'; ctx.beginPath();
  ctx.moveTo(mx(coastX(6000)), y);
  for (let z = 6000; z >= -6000; z -= 600) ctx.lineTo(mx(coastX(z)), mz(z));
  ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(150,140,150,0.42)';
  ctx.beginPath(); ctx.ellipse(mx(3600), mz(600), s * 0.24, s * 0.5, 0.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mx(600), mz(4700), s * 0.42, s * 0.2, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7fc4d4'; ctx.lineWidth = 2.4 * u; ctx.beginPath();
  for (let z = -5600; z <= 5600; z += 400) { const px = mx(riverX(z)), py = mz(z); z === -5600 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
  ctx.stroke();
  ctx.fillStyle = '#e8d9ae';
  for (const b of buildings.slice(0, 60)) ctx.fillRect(mx(b.x) - 1.4 * u, mz(b.z) - 1.4 * u, 2.8 * u, 2.8 * u);
  ctx.strokeStyle = '#f4f0e2'; ctx.lineWidth = 3.4 * u;
  ctx.beginPath(); ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.z0)); ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.z1)); ctx.stroke();
  RINGS.forEach((r, i) => {
    ctx.strokeStyle = i < S.ring ? 'rgba(140,220,170,0.8)' : i === S.ring ? '#ffcf5e' : 'rgba(110,220,205,0.85)';
    ctx.lineWidth = i === S.ring ? 3 * u : 2 * u;
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), (i === S.ring ? 8 : 6) * u, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#fff6dc'; ctx.font = `700 ${10 * u}px Verdana, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), mx(r.x), mz(r.z) + 3.5 * u);
  });
  // plane arrow
  ctx.save(); ctx.translate(mx(S.pos.x), mz(S.pos.z)); ctx.rotate(S.heading);
  ctx.fillStyle = '#ffcf5e'; ctx.strokeStyle = '#5a3a14'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, -11 * u); ctx.lineTo(7 * u, 8 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-7 * u, 8 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#ffe9bd'; ctx.font = `700 ${12 * u}px "Trebuchet MS", Verdana, sans-serif`; ctx.textAlign = 'left';
  ctx.fillText('N ↑  VALLEY CHART', x + 12 * u, y + 20 * u);
}
function drawObjective() {
  const u = H / 720;
  panel(16 * u, 16 * u, 398 * u, 118 * u, 14 * u, 0.58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf5e'; ctx.font = `700 ${15 * u}px Georgia, serif`;
  ctx.fillText('✉  DAWN PATROL POST', 32 * u, 42 * u);
  ctx.fillStyle = '#fff6dc'; ctx.font = `700 ${18 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText(objective(), 32 * u, 70 * u);
  const t = targetPos(), dist = Math.hypot(t.x - S.pos.x, t.z - S.pos.z);
  ctx.font = `600 ${15 * u}px "Trebuchet MS", Verdana, sans-serif`; ctx.fillStyle = 'rgba(255,233,189,0.92)';
  ctx.fillText(`Score ${S.score}    Time ${fmtTime(S.time)}    Target ${(dist / 1000).toFixed(1)} km`, 32 * u, 96 * u);
  // ring pips
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = i < S.ring ? '#8ae0aa' : i === S.ring ? '#ffcf5e' : 'rgba(255,240,210,0.28)';
    ctx.beginPath(); ctx.arc(40 * u + i * 26 * u, 118 * u, 7.5 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2c1c'; ctx.font = `700 ${10 * u}px Verdana, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), 40 * u + i * 26 * u, 121.5 * u); ctx.textAlign = 'left';
  }
  // off-screen target arrow
  const tp = project(t.x, t.y, t.z);
  const onScreen = tp && tp.x > 60 && tp.x < W - 60 && tp.y > 60 && tp.y < H - 160 * u;
  if (!onScreen && S.mode === 'flying') {
    const bearing = Math.atan2(t.x - S.pos.x, t.z - S.pos.z);
    const rel = angNorm(bearing - S.heading);
    const ax = W / 2 + Math.sin(rel) * W * 0.36, ay = H * 0.30 - Math.cos(rel) * H * 0.10;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.fillStyle = '#ffcf5e'; ctx.shadowColor = 'rgba(255,190,70,0.9)'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.moveTo(0, -20 * u); ctx.lineTo(13 * u, 12 * u); ctx.lineTo(0, 5 * u); ctx.lineTo(-13 * u, 12 * u); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function drawWarnings() {
  const u = H / 720;
  const agl = S.pos.y - terrainH(S.pos.x, S.pos.z);
  let warn = '';
  if (S.stall) warn = '⚠ STALL — nose down, add power';
  else if (!S.grounded && agl < 95 && S.vy < -6) warn = '⚠ TERRAIN — pull up';
  else if (!S.grounded && agl < 60 && S.ring < RINGS.length) warn = 'Low! Mind the rooftops and pines';
  if (warn && Math.floor(S.prop * 2.4) % 2 === 0) {
    ctx.textAlign = 'center'; ctx.font = `800 ${24 * u}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.fillStyle = 'rgba(60,16,12,0.55)';
    const wdt = ctx.measureText(warn).width + 44 * u;
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, H * 0.185, wdt, 42 * u, 12 * u); ctx.fill();
    ctx.fillStyle = '#ffb09a'; ctx.fillText(warn, W / 2, H * 0.185 + 30 * u);
  }
  if (S.message && S.messageT > 0) {
    ctx.textAlign = 'center'; ctx.font = `700 ${21 * u}px "Trebuchet MS", Verdana, sans-serif`;
    const wdt = ctx.measureText(S.message).width + 48 * u;
    ctx.fillStyle = 'rgba(24,20,34,0.62)';
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 142 * u, wdt, 44 * u, 13 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,150,0.55)'; ctx.stroke();
    ctx.fillStyle = '#fff6dc'; ctx.fillText(S.message, W / 2, 171 * u);
  }
}

function drawCockpit() {
  const u = H / 720;
  // nose + propeller arc ahead of the windscreen
  ctx.save(); ctx.translate(W / 2, H * 0.60); ctx.scale(u, u);
  const nose = ctx.createLinearGradient(-70, 0, 70, 0);
  nose.addColorStop(0, '#8e2f2c'); nose.addColorStop(0.5, '#c94a40'); nose.addColorStop(1, '#7e2a28');
  ctx.fillStyle = nose;
  ctx.beginPath(); ctx.moveTo(-64, 130); ctx.quadraticCurveTo(-52, 10, -26, -34); ctx.lineTo(26, -34);
  ctx.quadraticCurveTo(52, 10, 64, 130); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,170,0.5)'; ctx.fillRect(-30, -20, 9, 120);
  ctx.strokeStyle = 'rgba(52,38,34,0.5)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(0, -44, 150, 26, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(60,44,40,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -44, 150, 26, 0, 0, TAU); ctx.fill();
  const pa = S.prop * 9;
  ctx.strokeStyle = 'rgba(52,38,34,0.8)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -142, -44 + Math.sin(pa) * -23); ctx.lineTo(Math.cos(pa) * 142, -44 + Math.sin(pa) * 23); ctx.stroke();
  ctx.fillStyle = '#e8d9b8'; ctx.beginPath(); ctx.arc(0, -44, 11, 0, TAU); ctx.fill();
  ctx.restore();
  // windscreen frame
  ctx.strokeStyle = '#2c2230'; ctx.lineWidth = 15 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W * 0.06, H); ctx.quadraticCurveTo(W * 0.10, H * 0.30, W * 0.30, H * 0.10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.94, H); ctx.quadraticCurveTo(W * 0.90, H * 0.30, W * 0.70, H * 0.10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.30, H * 0.10); ctx.quadraticCurveTo(W / 2, H * 0.035, W * 0.70, H * 0.10); ctx.stroke();
  ctx.lineWidth = 7 * u;
  ctx.beginPath(); ctx.moveTo(W / 2, H * 0.055); ctx.lineTo(W / 2, H * 0.20); ctx.stroke();
  // glareshield + big lit panel
  const py = H * 0.665;
  const pg = ctx.createLinearGradient(0, py, 0, H);
  pg.addColorStop(0, '#4a3644'); pg.addColorStop(0.14, '#332636'); pg.addColorStop(1, '#1d1624');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(W * 0.045, H); ctx.lineTo(W * 0.075, py + 26 * u);
  ctx.quadraticCurveTo(W / 2, py - 34 * u, W * 0.925, py + 26 * u);
  ctx.lineTo(W * 0.955, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.65)'; ctx.lineWidth = 2.4 * u; ctx.stroke();
  ctx.fillStyle = '#6e4a3a'; ctx.fillRect(W * 0.10, py + 8 * u, W * 0.80, 7 * u); // leather coaming strip
  const cy = py + (H - py) * 0.56, rad = 62 * u, cx0 = W / 2;
  gauge(cx0 - 330 * u, cy, rad, 'KNOTS', String(Math.round(knots())), knots() / 185, knots() < 54 && !S.grounded);
  horizonGauge(cx0 - 165 * u, cy, rad);
  gauge(cx0, cy, rad, 'ALT FT', String(Math.round(altFt())), altFt() / 8000, false);
  gauge(cx0 + 165 * u, cy, rad, 'HEADING', `${String(Math.round(headingDeg())).padStart(3, '0')}°`, headingDeg() / 360, false);
  gauge(cx0 + 330 * u, cy, rad, 'CLIMB', `${S.vy >= 0 ? '+' : ''}${Math.round(S.vy * 197)}`, 0.5 + clamp(S.vy * 197, -2000, 2000) / 4000, S.vy < -7);
  // switch row + compass ball + placard
  for (let i = 0; i < 7; i++) {
    const sx = cx0 - 150 * u + i * 50 * u, sy = H - 34 * u;
    ctx.fillStyle = i % 3 === 0 ? '#ffcf5e' : '#8ae0aa';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(sx, sy, 5.5 * u, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(sx, sy + 8 * u); ctx.lineTo(sx + (i % 2 ? 5 : -5) * u, sy + 20 * u); ctx.stroke();
  }
  ctx.fillStyle = '#e8d9ae'; ctx.textAlign = 'center';
  ctx.font = `700 ${14 * u}px Georgia, serif`;
  ctx.fillText('✉  DAWN PATROL POST  ·  G-DP01', cx0, py + 40 * u);
  ctx.font = `600 ${12.5 * u}px "Trebuchet MS", Verdana, sans-serif`; ctx.fillStyle = 'rgba(255,233,189,0.85)';
  ctx.fillText(`THROTTLE ${Math.round(S.throttle * 100)}%`, cx0 - 470 * u, cy + 6 * u);
  ctx.fillText(S.grounded ? 'ON THE STRIP' : `${Math.round(S.pos.y - terrainH(S.pos.x, S.pos.z))} m AGL`, cx0 + 470 * u, cy + 6 * u);
}
function drawTitle() {
  const u = H / 720;
  const g = ctx.createLinearGradient(0, 0, W * 0.62, 0);
  g.addColorStop(0, 'rgba(20,16,32,0.78)'); g.addColorStop(1, 'rgba(20,16,32,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W * 0.62, H);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf5e'; ctx.font = `700 ${19 * u}px Georgia, serif`;
  ctx.fillText('✉  THE VALLEY MAIL RUN', 56 * u, 108 * u);
  ctx.fillStyle = '#fff6dc'; ctx.font = `800 ${74 * u}px Georgia, serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillText('Dawn Patrol', 52 * u, 182 * u);
  ctx.fillText('Post', 52 * u, 258 * u);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = `italic 600 ${21 * u}px Georgia, serif`; ctx.fillStyle = '#ffe2b0';
  ctx.fillText('Eight rings before breakfast — harbour, river town,', 56 * u, 300 * u);
  ctx.fillText('pine ridge and lighthouse — then home to the strip.', 56 * u, 330 * u);
  const lines = [
    ['Shift / Ctrl / wheel', 'throttle'],
    ['← →  or  A D  ·  mouse', 'bank & turn'],
    ['↑ ↓  or  W S', 'climb & dive'],
    ['C', 'chase / cockpit view'],
    ['Space', 'brake      P pause      M sound'],
  ];
  ctx.font = `600 ${17.5 * u}px "Trebuchet MS", Verdana, sans-serif`;
  lines.forEach(([k, v], i) => {
    const y = 386 * u + i * 33 * u;
    ctx.fillStyle = '#ffcf5e'; ctx.fillText(k, 56 * u, y);
    ctx.fillStyle = 'rgba(255,246,220,0.94)'; ctx.fillText(v, 316 * u, y);
  });
  const pulse = 0.72 + Math.sin(S.prop * 2.6) * 0.28;
  ctx.fillStyle = `rgba(255,207,94,${pulse})`;
  ctx.font = `800 ${26 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText('Press ENTER or click to roll', 56 * u, 592 * u);
  if (S.best > 0) {
    ctx.fillStyle = 'rgba(255,233,189,0.9)'; ctx.font = `700 ${17 * u}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.fillText(`Best run: ${S.best} pts`, 56 * u, 630 * u);
  }
}
function drawEndCard() {
  const u = H / 720, w = 640 * u, h = 330 * u, x = (W - w) / 2, y = H * 0.24;
  panel(x, y, w, h, 22 * u, 0.82);
  ctx.textAlign = 'center';
  const won = S.mode === 'finished';
  ctx.fillStyle = won ? '#ffcf5e' : '#ffb09a';
  ctx.font = `800 ${44 * u}px Georgia, serif`;
  ctx.fillText(won ? '✉  Mail delivered!' : 'Down in the valley', W / 2, y + 76 * u);
  ctx.fillStyle = '#fff6dc'; ctx.font = `600 ${20 * u}px "Trebuchet MS", Verdana, sans-serif`;
  const lines = won
    ? [`All 8 rings threaded and a safe landing home.`,
       `Time ${fmtTime(S.finishedAt)}    Score ${S.score}    Best ${S.best}`]
    : [S.message.replace(/ Press R.*$/, ''), `Rings ${S.ring}/8    Score ${S.score}    Time ${fmtTime(S.time)}`];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + (132 + i * 40) * u));
  ctx.fillStyle = '#ffcf5e'; ctx.font = `800 ${24 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillText('Press R or click to fly again', W / 2, y + 262 * u);
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (S.shake > 0.2) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
  setupCamera();
  drawSky();
  drawTerrain();
  drawFieldsRiverRoads();
  drawRunway();
  drawTownTreesBoats();
  drawRings();
  drawParticles();
  drawClouds();
  if (S.view === 'cockpit' && S.mode !== 'title') drawCockpit();
  else drawPlaneChase();
  if (S.mode === 'title') drawTitle();
  else {
    drawCompass(); drawObjective(); drawMinimap();
    if (S.view === 'chase') drawInstrumentStrip();
    drawWarnings();
    if (S.mode === 'paused') {
      ctx.fillStyle = 'rgba(16,12,26,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff6dc'; ctx.textAlign = 'center';
      ctx.font = `800 ${46 * (H / 720)}px Georgia, serif`;
      ctx.fillText('Paused — P to resume', W / 2, H / 2);
    }
    if (S.mode === 'crashed' || S.mode === 'finished') drawEndCard();
  }
}

// ---------- screenshot presets (deterministic staging for shots.json) ----------
function applyShot(n) {
  S.frozen = true;
  const stage = (o) => Object.assign(S, o);
  if (n === 1) {
    stage({ mode: 'title', view: 'chase', ring: 0, score: 0, time: 0, heading: 0.16, pitch: 0.05, roll: -0.14, speed: 58, throttle: 0.78, vy: 4, grounded: false });
    S.pos = { x: -860, y: 330, z: -1520 };
  } else if (n === 2) {
    stage({ mode: 'flying', view: 'chase', ring: 2, score: 2140, time: 96, heading: 0.62, pitch: 0.07, roll: 0.52, speed: 66, throttle: 0.86, vy: 5, grounded: false });
    S.pos = { x: -1180, y: 405, z: 620 };
    S.message = 'Lighthouse Turn +812 — next: River Bend'; S.messageT = 99;
    burst(RINGS[1].x, RINGS[1].y, RINGS[1].z, [255, 205, 92], 46, 30);
    for (const p of S.particles) p.life = 1.2;
  } else if (n === 3) {
    stage({ mode: 'flying', view: 'cockpit', ring: 3, score: 3380, time: 154, heading: 0.38, pitch: 0.02, roll: -0.20, speed: 61, throttle: 0.72, vy: 2, grounded: false });
    S.pos = { x: 300, y: 448, z: 1250 };
    S.message = 'Thread the Town Clock ring'; S.messageT = 99;
  } else if (n === 4) {
    stage({ mode: 'flying', view: 'chase', ring: 8, score: 6940, time: 318, heading: 0.015, pitch: -0.055, roll: 0.05, speed: 34, throttle: 0.30, vy: -3.4, grounded: false });
    S.pos = { x: RUNWAY.x + 18, y: 168, z: RUNWAY.z0 - 640 };
    S.message = 'Final approach — flare over the threshold'; S.messageT = 99;
  }
  S.prop = 2.35;
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) applyShot(Number(shotParam));

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  S.prop += dt * (2 + S.throttle * 7 + S.speed * 0.05);
  if (S.messageT > 0 && !S.frozen) S.messageT -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 26);
  if (!S.frozen) {
    if (S.mode === 'title') {
      // gentle attract flight over the valley behind the title
      S.time += dt;
      const t = S.time * 0.045;
      S.pos = { x: -500 + Math.sin(t) * 1500, y: 430 + Math.sin(S.time * 0.24) * 55, z: -600 + Math.cos(t * 0.9) * 2100 };
      S.heading = Math.atan2(Math.cos(t) * 1500, -Math.sin(t * 0.9) * 1890) + Math.PI;
      S.roll = clamp(Math.cos(t) * 0.34, -0.4, 0.4); S.pitch = 0.03; S.speed = 58; S.throttle = 0.74; S.vy = 2;
    } else step(dt);
    if (S.mode === 'crashed' || S.mode === 'finished') {
      for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 4 * dt; p.life -= dt; }
      S.particles = S.particles.filter((p) => p.life > 0);
    }
  }
  render();
  updateAudio();
}
requestAnimationFrame(frame);
window.__dawnPatrol = S; // play-test hook (state inspection only)
