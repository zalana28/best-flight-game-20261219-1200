// Skybound Courier — an original golden-hour flight game.
// Fly the mail plane "Petrel" through eight glowing courier rings over a
// coastal valley (sea, beach, patchwork fields, a river, a harbour town,
// foothills and snow peaks), then land back on the home runway.
// Pure Canvas 2D with a hand-rolled 3D projector: heightfield terrain,
// projected runway / roads / river / buildings / trees / rings, a detailed
// chase-view aircraft, a cockpit view, lit instruments and a full HUD
// (altitude, speed, heading, compass tape, minimap). No libraries, no
// network, no assets — every pixel and sound is generated here.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.6);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrapPi = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const deg = r => ((r * 180 / Math.PI) % 360 + 360) % 360;
// Deterministic hash noise so the world is identical every visit.
function hash(x, z) { let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

// ------------------------------------------------------------------ world
const coastX = z => -950 + 330 * Math.sin(z * 0.00042) + 180 * Math.sin(z * 0.00125 + 1.7);
const riverX = z => 620 + 380 * Math.sin(z * 0.00055 + 0.6);
const RUNWAY = { x: 0, z0: -470, z1: 470, halfW: 34, y: 14 };

function terrainHeight(x, z) {
  const coast = coastX(z);
  if (x < coast - 60) return -14;                       // seabed under the water
  let h = 14 + 26 * smoothNoise(x * 0.0011, z * 0.0011) + 12 * smoothNoise(x * 0.004, z * 0.004);
  const beach = clamp((x - (coast - 60)) / 260, 0, 1); // rise gently from the shore
  h = lerp(-6, h, beach * beach);
  const east = clamp((x - 1000) / 1250, 0, 1);          // eastern foothills -> peaks
  h += east * east * (430 + 540 * smoothNoise(x * 0.0009 + 9, z * 0.0009));
  const north = clamp((z - 2300) / 1500, 0, 1);
  h += north * north * (260 + 380 * smoothNoise(x * 0.0008 + 4, z * 0.0008 + 7));
  const south = clamp((-z - 2600) / 1500, 0, 1);
  h += south * south * 220;
  const rd = Math.abs(x - riverX(z));                   // carve the river valley
  if (rd < 150 && x > coast + 200) h = lerp(6, h, clamp(rd / 150, 0, 1));
  // Flatten the airfield + town shelf.
  const flat = clamp(1 - Math.max(Math.abs(x - 260) / 950, Math.abs(z) / 1050), 0, 1);
  if (flat > 0) h = lerp(h, 13 + 4 * smoothNoise(x * 0.01, z * 0.01), Math.min(1, flat * 1.6));
  if (Math.abs(x - RUNWAY.x) < 120 && z > RUNWAY.z0 - 160 && z < RUNWAY.z1 + 160) h = RUNWAY.y - 2;
  return h;
}

// Courier rings: a circuit out over the sea, back through the foothills.
const RINGS = [
  { x: 0,     y: 185, z: 980 },
  { x: -560,  y: 255, z: 1780 },
  { x: -1180, y: 310, z: 1180 },
  { x: -980,  y: 265, z: 120 },
  { x: -260,  y: 205, z: -720 },
  { x: 640,   y: 285, z: -1180 },
  { x: 1280,  y: 400, z: -320 },
  { x: 560,   y: 230, z: 620 },
];
RINGS.forEach((r, i) => {
  const prev = i === 0 ? { x: 0, z: -400 } : RINGS[i - 1];
  r.yaw = Math.atan2(r.x - prev.x, r.z - prev.z); r.r = 46;
});

// Scenery, generated once from fixed seeds.
const trees = [], buildings = [], clouds = [], boats = [];
for (let i = 0; i < 2600 && trees.length < 1150; i++) {
  const x = -1500 + hash(i, 1) * 4200, z = -3200 + hash(i, 2) * 6400;
  const h = terrainHeight(x, z);
  if (h < 16 || h > 330) continue;
  if (Math.abs(x) < 170 && Math.abs(z) < 700) continue;              // airfield
  if (x > 240 && x < 980 && Math.abs(z) < 720) continue;             // town
  if (Math.abs(x - riverX(z)) < 60) continue;
  trees.push({ x, z, y: h, s: 13 + hash(i, 3) * 17, tone: hash(i, 4) });
}
for (let i = 0; i < 150; i++) {                                       // harbour town
  const gx = i % 15, gz = Math.floor(i / 15);
  const x = 330 + gx * 44 + hash(i, 5) * 22, z = -620 + gz * 128 + hash(i, 6) * 60;
  if (hash(i, 7) < 0.18) continue;
  buildings.push({ x, z, y: terrainHeight(x, z), w: 22 + hash(i, 8) * 20,
    d: 22 + hash(i, 9) * 20, h: 16 + hash(i, 10) * 46, tone: hash(i, 11) });
}
for (let i = 0; i < 64; i++) clouds.push({
  x: -3200 + hash(i, 21) * 7000, y: 660 + hash(i, 22) * 360,
  z: -3800 + hash(i, 23) * 7600, s: 130 + hash(i, 24) * 240, seed: i });
for (let i = 0; i < 9; i++) boats.push({
  x: coastX(-1800 + i * 430) - 260 - hash(i, 31) * 520, z: -1800 + i * 430,
  yaw: hash(i, 32) * TAU, tone: hash(i, 33) });

// ------------------------------------------------------------------ state
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const S = {
  mode: 'title',            // title | flying | finished | crashed
  x: 0, y: 16, z: -380, heading: 0, pitch: 0, roll: 0,
  speed: 0, throttle: 0, ground: true,
  ring: 0, time: 0, score: 0, msg: '', msgT: 0,
  cockpit: false, paused: false, muted: false, t: 0,
  best: Number(localStorage.getItem('skybound-best') || 0),
};
function say(m) { S.msg = m; S.msgT = 4; statusEl.textContent = m; }
function resetToRunway() {
  Object.assign(S, { mode: 'flying', x: 0, y: RUNWAY.y + 3, z: -400, heading: 0,
    pitch: 0, roll: 0, speed: 0, throttle: 0, ground: true, ring: 0, time: 0, score: 0 });
  say('Throttle up with SHIFT — lift off, then chase the gold ring');
}
function aimAt(tx, ty, tz) {
  S.heading = Math.atan2(tx - S.x, tz - S.z);
  const d = Math.hypot(tx - S.x, tz - S.z);
  S.pitch = Math.atan2(ty - S.y, d);
}
// Staged, deterministic moments for screenshots (?shot=1..4). The plane
// still flies forward from each preset, so no two frames are identical.
if (shotMode) {
  const presets = {
    '1': () => { S.mode = 'title'; S.x = -380; S.y = 305; S.z = -220; S.speed = 58;
                 S.throttle = 0.72; S.ring = 0; S.roll = -0.20; aimAt(RINGS[0].x, RINGS[0].y, RINGS[0].z); },
    '2': () => { S.mode = 'flying'; S.x = -430; S.y = 285; S.z = 1560; S.speed = 66;
                 S.throttle = 0.8; S.ring = 2; S.roll = 0.24; S.time = 74; S.score = 2400;
                 aimAt(RINGS[2].x, RINGS[2].y, RINGS[2].z); },
    '3': () => { S.mode = 'flying'; S.x = 205; S.y = 128; S.z = -1090; S.speed = 43;
                 S.throttle = 0.34; S.ring = 8; S.roll = 0.05; S.time = 231; S.score = 9800;
                 aimAt(-10, 22, 40); },
    '4': () => { S.mode = 'flying'; S.x = 690; S.y = 372; S.z = -720; S.speed = 71;
                 S.throttle = 0.86; S.ring = 6; S.roll = 0.31; S.time = 168; S.score = 7200;
                 S.cockpit = true; aimAt(RINGS[6].x, RINGS[6].y, RINGS[6].z); },
  };
  (presets[shotMode] || presets['1'])();
  S.ground = false;
}

// ------------------------------------------------------------------ input
const keys = new Set(); let mouseX = 0, mouseY = 0, mouseSeen = false;
addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Enter' && S.mode !== 'flying') resetToRunway();
  if (e.code === 'KeyR' && S.mode === 'flying') resetToRunway();
  if (e.code === 'KeyC') { S.cockpit = !S.cockpit; say(S.cockpit ? 'Cockpit view' : 'Chase view'); }
  if (e.code === 'KeyP') S.paused = !S.paused;
  if (e.code === 'KeyM') { S.muted = !S.muted; if (audio.gain) audio.gain.gain.value = S.muted ? 0 : 0.5; }
  startAudio();
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousemove', e => {
  mouseX = (e.clientX / W - 0.5) * 2; mouseY = (e.clientY / H - 0.5) * 2; mouseSeen = true;
});
canvas.addEventListener('pointerdown', () => {
  startAudio();
  if (S.mode !== 'flying') resetToRunway();
});

// ------------------------------------------------------------------ audio
const audio = { ctx: null, osc: null, gain: null };
function startAudio() {
  if (audio.ctx || shotMode) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator(), osc2 = ac.createOscillator();
    const gain = ac.createGain(), filter = ac.createBiquadFilter();
    osc.type = 'sawtooth'; osc2.type = 'square';
    filter.type = 'lowpass'; filter.frequency.value = 420;
    gain.gain.value = S.muted ? 0 : 0.5;
    const eg = ac.createGain(); eg.gain.value = 0.045;
    osc.connect(filter); osc2.connect(filter); filter.connect(eg); eg.connect(gain);
    gain.connect(ac.destination); osc.start(); osc2.start();
    Object.assign(audio, { ctx: ac, osc, osc2, gain, eg });
  } catch { /* sound is optional */ }
}
function chime(good) {
  if (!audio.ctx) return;
  const ac = audio.ctx, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.value = good ? 880 : 196;
  g.gain.setValueAtTime(0.12, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.55);
  o.connect(g); g.connect(audio.gain); o.start(); o.stop(ac.currentTime + 0.6);
  if (good) setTimeout(() => { o.frequency.value = 1318; }, 110);
}

// ------------------------------------------------------------------ physics
function step(dt) {
  S.t += dt;
  if (S.msgT > 0) S.msgT -= dt;
  const flying = S.mode === 'flying' || shotMode;
  if (!flying || S.paused) return;
  if (S.mode === 'flying') S.time += dt;

  const pitchIn = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0)
                - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0)
                + (mouseSeen && !shotMode ? -mouseY * 0.55 : 0);
  const rollIn = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
               - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0)
               + (mouseSeen && !shotMode ? mouseX * 0.7 : 0);
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.has('ControlLeft') || keys.has('ControlRight')) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
  if (keys.has('Space')) S.throttle = clamp(S.throttle + dt * 1.4, 0, 1);

  if (S.ground) {
    S.speed = clamp(S.speed + (S.throttle * 26 - S.speed * 0.16 - 2.2) * dt, 0, 80);
    S.roll = lerp(S.roll, 0, dt * 4);
    S.heading += rollIn * dt * 0.12 * clamp(S.speed / 30, 0, 1);
    S.x += Math.sin(S.heading) * S.speed * dt;
    S.z += Math.cos(S.heading) * S.speed * dt;
    S.y = RUNWAY.y + 3;
    S.pitch = lerp(S.pitch, pitchIn > 0.25 && S.speed > 30 ? 0.16 : 0, dt * 3);
    if (S.speed > 34 && pitchIn > 0.25) { S.ground = false; S.pitch = Math.max(S.pitch, 0.14); say('Airborne! Follow the gold ring'); }
    if (Math.abs(S.x) > 90 || S.z > RUNWAY.z1 + 220) { // ran off the end
      if (S.speed > 30) { S.ground = false; } else { say('Off the strip — press R to restart'); }
    }
  } else {
    const targetRoll = clamp(rollIn, -1, 1) * 0.95 + (shotMode ? S.roll : 0);
    S.roll = lerp(S.roll, shotMode ? S.roll : targetRoll, dt * 2.6);
    if (!shotMode) {
      S.pitch = clamp(S.pitch + clamp(pitchIn, -1, 1) * dt * 0.62, -0.62, 0.58);
      S.heading += Math.sin(S.roll) * dt * (52 / Math.max(S.speed, 26)) * 0.85;
    }
    const thrust = S.throttle * 30, drag = 0.0038 * S.speed * S.speed;
    S.speed = clamp(S.speed + (thrust - drag - Math.sin(S.pitch) * 21) * dt, 17, 108);
    if (S.speed < 30) S.pitch = lerp(S.pitch, -0.18, dt * 1.5);   // stall mush
    S.x += Math.sin(S.heading) * Math.cos(S.pitch) * S.speed * dt;
    S.z += Math.cos(S.heading) * Math.cos(S.pitch) * S.speed * dt;
    S.y += Math.sin(S.pitch) * S.speed * dt + Math.sin(S.t * 1.7) * dt * 1.1;
    S.y = Math.min(S.y, 1150);
    // Soft world edge: nudge the nose home instead of a wall.
    const dHome = Math.hypot(S.x, S.z);
    if (dHome > 3900 && !shotMode) {
      const home = Math.atan2(-S.x, -S.z);
      S.heading += wrapPi(home - S.heading) * dt * 0.35;
      if (S.msgT <= 0) say('Edge of the valley — turning for home');
    }
    checkRing(); checkGround();
  }
  if (audio.osc) {
    const f = 42 + S.throttle * 58 + S.speed * 0.22;
    audio.osc.frequency.value = f; audio.osc2.frequency.value = f * 1.503;
    audio.eg.gain.value = S.mode === 'flying' ? 0.028 + S.throttle * 0.045 : 0.012;
  }
}
function checkRing() {
  if (S.ring >= RINGS.length || shotMode) return;
  const r = RINGS[S.ring];
  const d = Math.hypot(S.x - r.x, S.y - r.y, S.z - r.z);
  if (d < r.r + 6) {
    S.ring++; S.score += 1200; chime(true);
    say(S.ring >= RINGS.length ? 'All 8 rings! Land on the home runway'
                               : `Ring ${S.ring} of 8 — next ring lit gold`);
  }
}
function checkGround() {
  const groundY = terrainHeight(S.x, S.z);
  const onStrip = Math.abs(S.x - RUNWAY.x) < RUNWAY.halfW + 8 && S.z > RUNWAY.z0 && S.z < RUNWAY.z1;
  if (S.y > Math.max(groundY, onStrip ? RUNWAY.y : -99) + 4) return;
  if (Math.sin(S.pitch) * S.speed > 0.5) return;   // climbing away after lift-off
  if (onStrip && S.speed < 58 && Math.abs(S.roll) < 0.45 && S.pitch > -0.3) {
    S.y = RUNWAY.y + 3; S.ground = true; S.pitch = 0; S.roll = 0;
    if (S.ring >= RINGS.length && S.mode === 'flying') {
      S.mode = 'finished';
      const bonus = Math.max(0, 6000 - Math.floor(S.time) * 12);
      S.score += bonus + 2000;
      if (!S.best || S.time < S.best) { S.best = Math.floor(S.time); localStorage.setItem('skybound-best', S.best); }
      chime(true); say('Delivered! The mail is home before sunset');
    } else if (S.mode === 'flying') say('Touchdown — rings remain, throttle up and go again');
  } else if (!shotMode) {
    S.mode = 'crashed'; chime(false);
    say('You ditched in the valley — press ENTER to fly again');
  }
}

// ------------------------------------------------------------------ camera
let cam = null;
function makeCamera() {
  const back = S.cockpit ? 2 : 40, up = S.cockpit ? 3.4 : 14.5;
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  const cx = S.x - fx * back, cz = S.z - fz * back;
  const cy = S.y + up - Math.sin(S.pitch) * back * 0.5;
  const yaw = S.heading, pitch = S.pitch * 0.55 - (S.cockpit ? 0.03 : 0.17);
  const roll = S.roll * (S.cockpit ? 0.85 : 0.42);
  const fwd = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  let right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  let upv = [fwd[1] * right[2] - fwd[2] * right[1],
             fwd[2] * right[0] - fwd[0] * right[2],
             fwd[0] * right[1] - fwd[1] * right[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = right.map((v, i) => v * cr + upv[i] * sr);
  const u2 = upv.map((v, i) => v * cr - right[i] * sr);
  cam = { x: cx, y: cy, z: cz, fwd, right: r2, up: u2, focal: H * 0.98, pitch };
}
function project(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
  if (cz < 3) return null;
  const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  return { x: W / 2 + cx / cz * cam.focal, y: H / 2 - cy / cz * cam.focal, z: cz, s: cam.focal / cz };
}
function poly(pts, fill, stroke) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(lerp(a[i], b[i], t)));
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const HAZE = [244, 196, 152];

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2e5f8a'); g.addColorStop(0.34, '#6fa3c4');
  g.addColorStop(0.58, '#e8b98a'); g.addColorStop(0.72, '#f7c489'); g.addColorStop(1, '#e9a06b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low in the west-northwest, with a warm halo.
  const sun = project(cam.x - 5200, 620, cam.z + 2600);
  if (sun) {
    const r = H * 0.55;
    const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, r);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.12, 'rgba(255,205,130,0.55)');
    halo.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = halo; ctx.fillRect(sun.x - r, sun.y - r, r * 2, r * 2);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, H * 0.045, 0, TAU); ctx.fill();
  }
  // Haze plain below the horizon so the terrain edge melts into sunset.
  const hy = H / 2 + Math.tan(cam.pitch) * cam.focal;
  const hg = ctx.createLinearGradient(0, hy, 0, H);
  hg.addColorStop(0, 'rgba(240,190,140,0.55)');
  hg.addColorStop(0.25, 'rgba(196,158,118,0.75)');
  hg.addColorStop(1, 'rgba(120,110,92,0.95)');
  ctx.fillStyle = hg; ctx.fillRect(0, Math.max(0, hy), W, H);
  // Early stars up top + a few distant birds.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 46; i++) {
    const x = hash(i, 41) * W, y = hash(i, 42) * H * 0.22;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.strokeStyle = 'rgba(40,45,60,0.7)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    const bx = ((hash(i, 43) * W + S.t * (14 + i * 3)) % (W + 80)) - 40;
    const by = H * (0.16 + hash(i, 44) * 0.16) + Math.sin(S.t * 2 + i) * 5;
    const flap = Math.sin(S.t * 7 + i * 1.7) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap); ctx.quadraticCurveTo(bx, by - 3, bx, by);
    ctx.quadraticCurveTo(bx, by - 3, bx + 8, by + flap); ctx.stroke();
  }
}

const FIELD_COLORS = [[196,168,92],[128,168,84],[92,148,76],[214,190,110],[150,118,74],[104,160,96]];
function terrainColor(x, z, h, slope) {
  let c;
  if (h < 1) {                                   // sea: teal to deep blue, sun glitter
    const glint = hash(Math.floor(x / 90), Math.floor(z / 90) + Math.floor(S.t * 2));
    c = mix([38, 110, 138], [24, 74, 116], clamp(-h / 16, 0, 1));
    if (glint > 0.965) c = mix(c, [255, 214, 150], 0.30);
  } else if (h < 9) c = [232, 204, 152];          // beach
  else if (h > 470) c = [238, 240, 244];          // snow
  else if (h > 330) c = mix([122, 116, 112], [210, 208, 210], (h - 330) / 140);
  else if (h > 190) c = mix([86, 128, 78], [128, 120, 104], (h - 190) / 140);
  else if (x > 240 && x < 1000 && Math.abs(z) < 740) c = [168, 158, 140]; // town shelf
  else if (Math.abs(x - riverX(z)) < 55 && x > coastX(z) + 200) c = [64, 138, 168]; // river
  else {
    const patch = Math.floor(hash(Math.floor(x / 300), Math.floor(z / 300)) * FIELD_COLORS.length);
    c = FIELD_COLORS[patch].slice();
    const n = smoothNoise(x * 0.01, z * 0.01);
    c = mix(c, [70, 120, 66], n * 0.35);
  }
  if (slope > 0.55) c = mix(c, [110, 102, 96], clamp((slope - 0.55), 0, 0.6));
  if (h > 150 && (h % 58) < 7) c = mix(c, [84, 78, 72], 0.35);   // contour bands
  return c;
}
function drawTerrain() {
  const step = 175, ext = 4550;
  const gx0 = Math.floor((cam.x - ext) / step) * step, gz0 = Math.floor((cam.z - ext) / step) * step;
  const n = Math.ceil(ext * 2 / step);
  const grid = [];
  for (let j = 0; j <= n; j++) {
    grid[j] = [];
    for (let i = 0; i <= n; i++) {
      const x = gx0 + i * step, z = gz0 + j * step;
      const h = Math.max(terrainHeight(x, z), 0);
      grid[j][i] = { x, z, h, p: project(x, h, z) };
    }
  }
  const quads = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
    if (!a.p || !b.p || !c.p || !d.p) continue;
    const zAvg = (a.p.z + b.p.z + c.p.z + d.p.z) / 4;
    if (zAvg > 4200) continue;
    // Cheap frustum cull.
    const xs = [a.p.x, b.p.x, c.p.x, d.p.x], ys = [a.p.y, b.p.y, c.p.y, d.p.y];
    if (Math.max(...xs) < -80 || Math.min(...xs) > W + 80 || Math.max(...ys) < -80 || Math.min(...ys) > H + 80) continue;
    quads.push({ a, b, c, d, zAvg });
  }
  quads.sort((p, q) => q.zAvg - p.zAvg);
  for (const q of quads) {
    const cx = (q.a.x + q.c.x) / 2, cz = (q.a.z + q.c.z) / 2;
    const hAvg = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
    const slope = Math.max(Math.abs(q.b.h - q.a.h), Math.abs(q.d.h - q.a.h)) / step;
    let col = terrainColor(cx, cz, hAvg, slope);
    // Sun shading from the west + distance haze.
    const shade = clamp(0.86 + (q.a.h - q.b.h) / step * 0.35, 0.68, 1.12);
    col = col.map(v => clamp(v * shade, 0, 255));
    col = mix(col, HAZE, clamp((q.zAvg - 1100) / 3400, 0, 0.62));
    poly([q.a.p, q.b.p, q.c.p, q.d.p], css(col), css(col));
  }
}

function groundQuad(x0, z0, x1, z1, y, fill) {
  const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => project(x, y, z));
  if (pts.some(p => !p)) return;
  poly(pts, fill);
}
function drawRunwayAndRoads() {
  // Apron + runway slab, subdivided so it clips gracefully up close.
  for (let z = RUNWAY.z0 - 60; z < RUNWAY.z1 + 60; z += 60)
    groundQuad(-RUNWAY.halfW - 16, z, RUNWAY.halfW + 16, z + 60, RUNWAY.y - 0.4, '#7d7a72');
  for (let z = RUNWAY.z0; z < RUNWAY.z1; z += 47)
    groundQuad(-RUNWAY.halfW, z, RUNWAY.halfW, z + 47, RUNWAY.y, '#3c4148');
  for (let z = RUNWAY.z0 + 14; z < RUNWAY.z1 - 30; z += 76)   // centreline dashes
    groundQuad(-2.2, z, 2.2, z + 38, RUNWAY.y + 0.3, '#f4f1e4');
  for (const zz of [RUNWAY.z0 + 8, RUNWAY.z1 - 44])           // threshold piano keys
    for (let i = -3; i <= 3; i++)
      groundQuad(i * 9 - 2.6, zz, i * 9 + 2.6, zz + 36, RUNWAY.y + 0.3, '#f4f1e4');
  // Edge lights, lit amber.
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 78) for (const sx of [-1, 1]) {
    const p = project(sx * (RUNWAY.halfW + 5), RUNWAY.y + 1.6, z);
    if (!p) continue;
    const r = clamp(90 * p.s, 1.2, 6);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
    g.addColorStop(0, 'rgba(255,196,92,0.55)'); g.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.1, 0, TAU); ctx.fill();
  }
  // Hangar + windsock + tower beside the strip.
  drawBox(-165, RUNWAY.y, -160, 86, 54, 30, '#b5533c', '#8c3f2c');
  drawBox(150, RUNWAY.y, 210, 34, 34, 58, '#e8e0cc', '#c9bda0');
  const sockBase = project(88, RUNWAY.y, 60), sockTop = project(88, RUNWAY.y + 30, 60);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1.4, sockTop.s * 2);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const wave = Math.sin(S.t * 3) * 4 * sockTop.s;
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 34 * sockTop.s, sockTop.y + 5 * sockTop.s + wave);
    ctx.lineTo(sockTop.x, sockTop.y + 11 * sockTop.s); ctx.closePath(); ctx.fill();
  }
  // Coast road + town streets as pale ribbons.
  ctx.lineCap = 'round';
  const road = (pts, width, color) => {
    ctx.strokeStyle = color;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = project(pts[i][0], terrainHeight(pts[i][0], pts[i][1]) + 1.2, pts[i][1]);
      const b = project(pts[i + 1][0], terrainHeight(pts[i + 1][0], pts[i + 1][1]) + 1.2, pts[i + 1][1]);
      if (!a || !b) continue;
      ctx.lineWidth = clamp(width * ((a.s + b.s) / 2), 1, 26);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  };
  const coastRoad = []; for (let z = -2600; z <= 2600; z += 260) coastRoad.push([coastX(z) + 190, z]);
  road(coastRoad, 15, 'rgba(226,214,188,0.85)');
  road([[60, -60], [330, -40], [620, 30], [940, 90]], 17, 'rgba(220,208,182,0.9)');
  road([[620, -680], [640, 0], [660, 700]], 15, 'rgba(220,208,182,0.85)');
}

function drawBox(x, y, z, w, d, h, wall, roof) {
  const c = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx, sz]) => ({
    b: project(x + sx * w / 2, y, z + sz * d / 2),
    t: project(x + sx * w / 2, y + h, z + sz * d / 2),
  }));
  if (c.some(p => !p.b || !p.t)) return;
  const dist = Math.hypot(x - cam.x, z - cam.z);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    faces.push({ pts: [a.b, b.b, b.t, a.t], z: (a.b.z + b.b.z) / 2, i });
  }
  faces.sort((p, q) => q.z - p.z);
  for (const f of faces) {
    const lit = f.i === 3 || f.i === 2;      // west / south faces catch the sun
    poly(f.pts, lit ? wall : shadeHex(wall, 0.62));
  }
  poly(c.map(p => p.t), roof);
  // Lit windows on the nearest face when close enough to read.
  if (dist < 1500) {
    const f = faces[faces.length - 1];
    ctx.fillStyle = 'rgba(255,214,130,0.95)';
    for (let i = 0; i < 6; i++) {
      const u = 0.18 + (i % 3) * 0.3, v = 0.3 + Math.floor(i / 3) * 0.38;
      const px = lerp(lerp(f.pts[0].x, f.pts[1].x, u), lerp(f.pts[3].x, f.pts[2].x, u), v);
      const py = lerp(lerp(f.pts[0].y, f.pts[1].y, u), lerp(f.pts[3].y, f.pts[2].y, u), v);
      const s = clamp(260 / dist, 1, 5);
      ctx.fillRect(px - s / 2, py - s / 2, s, s * 1.3);
    }
  }
}
function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return css([((n >> 16) & 255) * f, ((n >> 8) & 255) * f, (n & 255) * f].map(v => Math.round(v)));
}
const WALLS = ['#e6d7b8', '#d9a066', '#c97b5a', '#e8e2d2', '#b8c4c9', '#dcc39a'];
const ROOFS = ['#9c4a34', '#7a4a3a', '#5d6a72', '#a85f3c'];
function drawScenery() {
  const items = [];
  for (const t of trees) {
    const d = Math.hypot(t.x - cam.x, t.z - cam.z);
    if (d < 2400) items.push({ d, kind: 'tree', o: t });
  }
  for (const b of buildings) {
    const d = Math.hypot(b.x - cam.x, b.z - cam.z);
    if (d < 2600) items.push({ d, kind: 'bldg', o: b });
  }
  for (const b of boats) {
    const d = Math.hypot(b.x - cam.x, b.z - cam.z);
    if (d < 2800) items.push({ d, kind: 'boat', o: b });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    if (it.kind === 'tree') {
      const t = it.o, base = project(t.x, t.y, t.z), top = project(t.x, t.y + t.s, t.z);
      if (!base || !top) continue;
      const w = t.s * 0.42 * base.s;
      const col = css(mix([38, 92, 52], [96, 142, 62], t.tone));
      const hazeC = css(mix(mix([38, 92, 52], [96, 142, 62], t.tone), HAZE, clamp((it.d - 900) / 3000, 0, 0.7)));
      ctx.fillStyle = hazeC;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,110,0.35)';   // sunlit west edge
      ctx.beginPath();
      ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x - w * 0.25, base.y);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === 'bldg') {
      const b = it.o;
      drawBox(b.x, b.y, b.z, b.w, b.d, b.h,
        WALLS[Math.floor(b.tone * WALLS.length)], ROOFS[Math.floor(b.tone * 7) % ROOFS.length]);
    } else {
      const b = it.o, p = project(b.x, 2, b.z);
      if (!p) continue;
      const s = p.s;
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath();                       // sail
      ctx.moveTo(p.x, p.y - 44 * s); ctx.lineTo(p.x, p.y - 4 * s); ctx.lineTo(p.x + 26 * s, p.y - 4 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = b.tone > 0.5 ? '#b5533c' : '#2e6f7a';   // hull
      ctx.beginPath();
      ctx.moveTo(p.x - 24 * s, p.y); ctx.lineTo(p.x + 30 * s, p.y);
      ctx.lineTo(p.x + 18 * s, p.y + 8 * s); ctx.lineTo(p.x - 14 * s, p.y + 8 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  // Lighthouse on the point, beam sweeping.
  const lx = coastX(880) + 90, ly = terrainHeight(lx, 880);
  const lb = project(lx, ly, 880), lt = project(lx, ly + 95, 880);
  if (lb && lt) {
    const w = 13 * lb.s;
    for (let i = 0; i < 5; i++) {
      const y0 = lerp(lb.y, lt.y, i / 5), y1 = lerp(lb.y, lt.y, (i + 1) / 5);
      const ww = w * (1 - i * 0.09);
      ctx.fillStyle = i % 2 ? '#c8433a' : '#f4efe2';
      ctx.fillRect(lb.x - ww, y1, ww * 2, y0 - y1 + 1);
    }
    ctx.fillStyle = '#2c3440'; ctx.fillRect(lt.x - w * 0.8, lt.y - 12 * lb.s, w * 1.6, 12 * lb.s);
    const beamA = S.t * 0.7;
    const bg = ctx.createRadialGradient(lt.x, lt.y - 6 * lb.s, 0, lt.x, lt.y - 6 * lb.s, 60 * lb.s);
    bg.addColorStop(0, 'rgba(255,240,180,0.9)'); bg.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(lt.x, lt.y - 6 * lb.s, 60 * lb.s, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,180,0.35)'; ctx.lineWidth = Math.max(2, 7 * lb.s);
    ctx.beginPath(); ctx.moveTo(lt.x, lt.y - 6 * lb.s);
    ctx.lineTo(lt.x + Math.cos(beamA) * 340 * lb.s, lt.y - 6 * lb.s + Math.sin(beamA) * 60 * lb.s);
    ctx.stroke();
  }
}

function drawRings() {
  const order = RINGS.map((r, i) => ({ r, i, d: Math.hypot(r.x - cam.x, r.z - cam.z) }))
                     .sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const isNext = i === S.ring, done = i < S.ring;
    const pts = [];
    const rx = Math.cos(r.yaw), rz = -Math.sin(r.yaw);   // ring's local right
    for (let k = 0; k <= 44; k++) {
      const a = k / 44 * TAU;
      const p = project(r.x + rx * Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, r.z + rz * Math.cos(a) * r.r);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    const centre = project(r.x, r.y, r.z);
    const lw = clamp(r.r * 0.16 * (centre ? centre.s : 0.01), 2, 17);
    const pulse = isNext ? 0.75 + Math.sin(S.t * 4.2) * 0.25 : 1;
    ctx.lineJoin = 'round';
    const trace = () => { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); };
    ctx.globalAlpha = (done ? 0.30 : isNext ? 0.5 * pulse : 0.34);
    ctx.strokeStyle = done ? '#5fd68a' : isNext ? '#ffb52e' : '#39d5c0';
    ctx.lineWidth = lw * 2.6; trace(); ctx.stroke();
    ctx.globalAlpha = done ? 0.55 : 1;
    ctx.strokeStyle = done ? '#7fe8a4' : isNext ? '#ffd23e' : '#7ff2dd';
    ctx.lineWidth = lw; trace(); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, lw * 0.32); trace(); ctx.stroke();
    if (isNext && centre) {   // beacon pillar + chevrons so it reads from anywhere
      const gnd = project(r.x, Math.max(terrainHeight(r.x, r.z), 0), r.z);
      if (gnd) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, gnd.y);
        grad.addColorStop(0, 'rgba(255,190,60,0.34)'); grad.addColorStop(1, 'rgba(255,190,60,0)');
        ctx.fillStyle = grad;
        const bw = clamp(26 * centre.s, 3, 42);
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, gnd.y - centre.y);
      }
      ctx.fillStyle = '#ffd23e';
      const bob = Math.sin(S.t * 3.4) * 5;
      for (let k = 0; k < 3; k++) {
        const cy = centre.y - r.r * centre.s - 26 - k * 17 + bob;
        ctx.globalAlpha = 1 - k * 0.28;
        ctx.beginPath();
        ctx.moveTo(centre.x - 15, cy); ctx.lineTo(centre.x, cy + 11); ctx.lineTo(centre.x + 15, cy);
        ctx.lineTo(centre.x + 15, cy + 6); ctx.lineTo(centre.x, cy + 17); ctx.lineTo(centre.x - 15, cy + 6);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawClouds() {
  const list = clouds.map(c => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
                     .filter(o => o.d < 5200).sort((a, b) => b.d - a.d);
  for (const { c } of list) {
    const drift = (S.t * 6) % 800;
    const p = project(c.x + drift, c.y, c.z);
    if (!p || p.x < -420 || p.x > W + 420 || p.y < -220 || p.y > H + 120) continue;
    if (p.z < 320) continue;
    const s = Math.min(c.s * p.s, 340);
    for (let i = 0; i < 4; i++) {
      const ox = (hash(c.seed, i) - 0.5) * s * 1.7, oy = (hash(i, c.seed) - 0.5) * s * 0.34;
      const r = s * (0.34 + hash(c.seed + i, 3) * 0.3);
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.3, 0, p.x + ox, p.y + oy, r);
      g.addColorStop(0, 'rgba(255,246,232,0.62)');
      g.addColorStop(0.65, 'rgba(250,214,178,0.34)');
      g.addColorStop(1, 'rgba(246,196,164,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(p.x + ox, p.y + oy, r * 1.5, r * 0.62, 0, 0, TAU); ctx.fill();
    }
  }
}

// ------------------------------------------------------------------ aircraft
// The Petrel, drawn from behind-and-above: nose away, tail near, banking
// with the plane. Cream + teal + sunset-orange mail livery.
function drawPlane() {
  if (S.cockpit) return drawCockpit();
  const cx = W / 2, cy = H * 0.615 - S.pitch * H * 0.10;
  const u = Math.min(W, H) / 720 * 0.80;               // unit scale
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(S.roll * 0.72);
  ctx.scale(u, u);
  // Soft shadow blob far below is skipped (altitude varies); instead a
  // warm rim-light halo separates the plane from bright terrain.
  const halo = ctx.createRadialGradient(0, -30, 10, 0, -30, 330);
  halo.addColorStop(0, 'rgba(30,40,60,0.20)'); halo.addColorStop(1, 'rgba(30,40,60,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.ellipse(0, -30, 340, 190, 0, 0, TAU); ctx.fill();

  const wing = (side) => {                       // main wing, slight sweep + dihedral
    const g = ctx.createLinearGradient(0, -70, 0, 30);
    g.addColorStop(0, '#f7efdc'); g.addColorStop(0.55, '#e9dcc0'); g.addColorStop(1, '#cbb891');
    ctx.beginPath();
    ctx.moveTo(side * 26, -64);
    ctx.lineTo(side * 308, -30 + Math.abs(S.roll) * 8);
    ctx.quadraticCurveTo(side * 330, -24, side * 326, -6);
    ctx.lineTo(side * 300, 22);
    ctx.lineTo(side * 30, 6);
    ctx.closePath();
    ctx.fillStyle = '#eee2c8'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,50,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    // teal tip + orange stripe + aileron line + roundel
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#177e89';
    ctx.fillRect(side > 0 ? 252 : -330, -80, 80, 130);
    ctx.fillStyle = '#ff7a3c';
    ctx.fillRect(side > 0 ? 232 : -252, -80, 20, 130);
    ctx.strokeStyle = 'rgba(90,70,50,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 120, 2); ctx.lineTo(side * 298, 18); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(side * 178, -26, 27, 0, TAU);
    ctx.fillStyle = '#ff7a3c'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 178, -26, 18, 0, TAU);
    ctx.fillStyle = '#f7efdc'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 178, -26, 9, 0, TAU);
    ctx.fillStyle = '#177e89'; ctx.fill();
    // nav light: red left, green right, strobing white tip
    const blink = (S.t * 1.4) % 1 < 0.09;
    ctx.fillStyle = side < 0 ? '#ff4040' : '#35e065';
    ctx.beginPath(); ctx.arc(side * 322, -14, 6, 0, TAU); ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(side * 322, -14, 11, 0, TAU); ctx.fill();
    }
  };
  wing(-1); wing(1);

  // Horizontal stabiliser (near camera, below fuselage tail).
  ctx.beginPath();
  ctx.moveTo(-118, 128); ctx.lineTo(-30, 108); ctx.lineTo(30, 108); ctx.lineTo(118, 128);
  ctx.lineTo(104, 152); ctx.lineTo(-104, 152); ctx.closePath();
  ctx.fillStyle = '#e9dcc0'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,50,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#177e89';
  ctx.fillRect(-118, 126, 26, 27); ctx.fillRect(92, 126, 26, 27);

  // Fuselage: tapered body nose (far, up) to tail (near, down).
  const body = ctx.createLinearGradient(-48, 0, 48, 0);
  body.addColorStop(0, '#b7a888'); body.addColorStop(0.28, '#f2e7cf');
  body.addColorStop(0.55, '#fbf4e2'); body.addColorStop(1, '#a89474');
  ctx.beginPath();
  ctx.moveTo(0, -196);
  ctx.bezierCurveTo(34, -190, 46, -140, 44, -80);
  ctx.bezierCurveTo(42, -10, 34, 70, 20, 128);
  ctx.lineTo(12, 158); ctx.lineTo(-12, 158); ctx.lineTo(-20, 128);
  ctx.bezierCurveTo(-34, 70, -42, -10, -44, -80);
  ctx.bezierCurveTo(-46, -140, -34, -190, 0, -196);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,50,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Livery stripes down the spine.
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#177e89'; ctx.fillRect(-46, -58, 92, 15);
  ctx.fillStyle = '#ff7a3c'; ctx.fillRect(-46, -43, 92, 8);
  ctx.restore();
  // Canopy glass with sky reflection + pilot silhouette.
  const glass = ctx.createLinearGradient(-30, -150, 30, -70);
  glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.45, '#3d7ea6'); glass.addColorStop(1, '#173d57');
  ctx.beginPath(); ctx.ellipse(0, -108, 29, 52, 0, 0, TAU);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.65)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-9, -128, 10, 26, -0.35, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -96, 13, 0, TAU);          // pilot helmet
  ctx.fillStyle = '#8c4a2f'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -100, 13, Math.PI, TAU);
  ctx.fillStyle = '#f2e7cf'; ctx.fill();
  // Engine cowling + spinning prop disc at the nose.
  ctx.beginPath(); ctx.ellipse(0, -188, 30, 17, 0, 0, TAU);
  ctx.fillStyle = '#14586b'; ctx.fill();
  const propA = S.t * (14 + S.throttle * 46);
  ctx.save(); ctx.translate(0, -196);
  ctx.beginPath(); ctx.ellipse(0, 0, 96, 15, 0, 0, TAU);
  ctx.fillStyle = 'rgba(40,38,44,0.20)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,38,44,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = propA + i * TAU / 3;
    ctx.save(); ctx.rotate(0); ctx.scale(1, 0.16); ctx.rotate(a);
    ctx.fillStyle = 'rgba(35,33,40,0.78)';
    ctx.beginPath(); ctx.ellipse(52, 0, 52, 13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(94, 0, 11, 12, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fillStyle = '#ff7a3c'; ctx.fill();
  ctx.restore();
  // Vertical fin with a sun emblem, closest to camera.
  ctx.beginPath();
  ctx.moveTo(-7, 58); ctx.lineTo(0, 168); ctx.lineTo(9, 168); ctx.lineTo(7, 66);
  ctx.quadraticCurveTo(0, 52, -7, 58); ctx.closePath();
  ctx.fillStyle = '#177e89'; ctx.fill();
  ctx.strokeStyle = 'rgba(10,50,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(1, 128, 15, 0, TAU); ctx.fillStyle = '#ffb52e'; ctx.fill();
  ctx.beginPath(); ctx.arc(1, 128, 8, 0, TAU); ctx.fillStyle = '#ff7a3c'; ctx.fill();
  // Exhaust wisps when throttling hard.
  if (S.throttle > 0.55 && !S.ground) {
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    for (let i = 0; i < 5; i++) {
      const yy = 60 + ((S.t * 160 + i * 34) % 150);
      ctx.beginPath(); ctx.ellipse(-30 + Math.sin(yy * 0.08) * 8, yy, 7 + yy * 0.05, 12, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(30 - Math.sin(yy * 0.08) * 8, yy, 7 + yy * 0.05, 12, 0, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

function drawCockpit() {
  const u = Math.min(W, H) / 720;
  // Nose + prop ahead.
  ctx.save(); ctx.translate(W / 2, H * 0.80); ctx.scale(u * 0.82, u * 0.82); ctx.rotate(S.roll * 0.12);
  const nose = ctx.createLinearGradient(-190, 0, 190, 0);
  nose.addColorStop(0, '#8a7a5e'); nose.addColorStop(0.5, '#f2e7cf'); nose.addColorStop(1, '#7d6c52');
  ctx.beginPath();
  ctx.moveTo(-205, 190); ctx.quadraticCurveTo(-150, -70, -52, -128);
  ctx.lineTo(52, -128); ctx.quadraticCurveTo(150, -70, 205, 190); ctx.closePath();
  ctx.fillStyle = nose; ctx.fill();
  ctx.fillStyle = '#177e89'; ctx.fillRect(-58, -128, 116, 26);
  const propA = S.t * (14 + S.throttle * 46);
  ctx.save(); ctx.translate(0, -140);
  ctx.beginPath(); ctx.ellipse(0, 0, 238, 238, 0, 0, TAU);
  ctx.fillStyle = 'rgba(40,38,44,0.05)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,38,44,0.15)'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.rotate(propA + i * TAU / 3);
    ctx.fillStyle = 'rgba(35,33,40,0.30)';
    ctx.beginPath(); ctx.ellipse(0, -132, 10, 118, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(0, -228, 15, 22, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fillStyle = '#ff7a3c'; ctx.fill();
  ctx.restore(); ctx.restore();
  // Canopy frame pillars + glareshield.
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.085, 0); ctx.lineTo(W * 0.20, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.915, 0); ctx.lineTo(W * 0.80, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.035);
  ctx.fillStyle = 'rgba(255,190,110,0.5)'; ctx.fillRect(0, H * 0.035, W, 2);
  // Rear-view mirror.
  ctx.fillStyle = '#18242e'; roundRect(W / 2 - 74, 92, 148, 42, 9); ctx.fill();
  const mg = ctx.createLinearGradient(0, 92, 0, 134);
  mg.addColorStop(0, '#7fb2cc'); mg.addColorStop(1, '#e9b57e');
  ctx.fillStyle = mg; roundRect(W / 2 - 68, 97, 136, 32, 7); ctx.fill();
  ctx.fillStyle = '#2c4a3a';
  ctx.beginPath(); ctx.moveTo(W / 2 - 68, 129);
  ctx.lineTo(W / 2 - 20, 110); ctx.lineTo(W / 2 + 24, 118);
  ctx.lineTo(W / 2 + 68, 129); ctx.closePath(); ctx.fill();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ------------------------------------------------------------------ HUD
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
function panel(x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(16,28,40,${alpha})`;
  roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(str, x, y, size, color = '#fff6e6', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,18,28,0.55)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function drawCompass() {
  const w = Math.min(460, W * 0.42), x = W / 2 - w / 2, y = 16;
  panel(x, y, w, 44, 0.55);
  const hdg = deg(S.heading);
  ctx.save(); roundRect(x + 4, y + 4, w - 8, 36, 9); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const val = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * (w / 130);
    const major = val % 30 === 0;
    ctx.strokeStyle = major ? '#ffd98f' : 'rgba(255,246,230,0.6)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(px, y + 30); ctx.lineTo(px, y + (major ? 18 : 24)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[val] || String(val / 10).padStart(2, '0');
      text(label, px, y + 12, 15, val === 0 ? '#ffb52e' : '#fff6e6', 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, y + 44); ctx.lineTo(W / 2 + 8, y + 44); ctx.lineTo(W / 2, y + 34);
  ctx.closePath(); ctx.fill();
  text(`${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 56, 17, '#ffd98f', 'center');
}

function tape(x, y, h, value, step, fmt, label, color) {
  panel(x, y, 86, h, 0.55);
  text(label, x + 43, y + 16, 13, '#ffd98f', 'center');
  ctx.save(); roundRect(x + 3, y + 26, 80, h - 32, 8); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    const py = y + h / 2 + 12 - (v - value) / step * 34;
    ctx.strokeStyle = 'rgba(255,246,230,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 8, py); ctx.lineTo(x + 24, py); ctx.stroke();
    text(fmt(v), x + 28, py, 14, '#fff6e6', 'left', 600);
  }
  ctx.restore();
  ctx.fillStyle = color; roundRect(x + 6, y + h / 2 - 2, 74, 28, 7); ctx.fill();
  text(fmt(value), x + 43, y + h / 2 + 12, 19, '#14202e', 'center', 800);
}
function drawTapes() {
  const altFt = Math.max(0, S.y * 3.281), kt = S.speed * 1.55;
  tape(18, H * 0.30, 238, altFt, 200, v => v < 0 ? '' : String(Math.round(v)), 'ALT · FT', '#ffd23e');
  tape(W - 104, H * 0.30, 238, kt, 20, v => String(Math.max(0, Math.round(v))), 'SPEED · KT', '#7ff2dd');
  // Vertical-speed caret beside the altimeter tape.
  const vs = Math.sin(S.pitch) * S.speed * 196.85;
  text(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs / 50) * 50)}`, 61, H * 0.30 + 262, 14,
       vs >= 0 ? '#8fe8a4' : '#ffb08a', 'center');
}

function gauge(cx, cy, r, frac, label, value, color, ticks = 9) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = '#101c28'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.75)'; ctx.lineWidth = 2.4; ctx.stroke();
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
  glow.addColorStop(0, 'rgba(255,190,100,0.20)'); glow.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  for (let i = 0; i < ticks; i++) {
    const a = Math.PI * 0.75 + i / (ticks - 1) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffe9c4'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.13, 0, TAU); ctx.fillStyle = '#ffd98f'; ctx.fill();
  text(label, cx, cy + r * 0.52, Math.max(10, r * 0.30), '#ffd98f', 'center', 700);
  text(value, cx, cy - r * 0.48, Math.max(11, r * 0.36), '#fff6e6', 'center', 800);
}
function attitude(cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-S.roll); ctx.translate(0, S.pitch * r * 1.15);
  ctx.fillStyle = '#4a90c2'; ctx.fillRect(-r * 1.6, -r * 1.8, r * 3.2, r * 1.8);
  ctx.fillStyle = '#9c6b42'; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.8);
  ctx.fillStyle = '#fff6e6'; ctx.fillRect(-r * 1.6, -1.4, r * 3.2, 2.8);
  ctx.strokeStyle = 'rgba(255,246,230,0.8)'; ctx.lineWidth = 1.6;
  for (const k of [-2, -1, 1, 2]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.34, k * r * 0.24); ctx.lineTo(r * 0.34, k * r * 0.24); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  ctx.strokeStyle = 'rgba(255,205,140,0.85)'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy); ctx.stroke();
  text('ATTITUDE', cx, cy + r + 13, 11, '#ffd98f', 'center');
}
function drawInstruments() {
  const big = S.cockpit;
  const ph = big ? 168 : 126, y = H - ph;
  const grad = ctx.createLinearGradient(0, y, 0, H);
  grad.addColorStop(0, 'rgba(18,30,44,0.82)'); grad.addColorStop(1, 'rgba(10,18,28,0.94)');
  ctx.fillStyle = grad; ctx.fillRect(0, y, W, ph);
  ctx.fillStyle = 'rgba(255,190,110,0.65)'; ctx.fillRect(0, y, W, 2.4);
  const cy = y + ph / 2 - (big ? 8 : 4), r = big ? 58 : 42;
  const cx = W / 2, gap = big ? 148 : 118;
  attitude(cx, cy, r);
  gauge(cx - gap, cy, r, S.speed * 1.55 / 220, 'KNOTS', String(Math.round(S.speed * 1.55)), '#7ff2dd');
  gauge(cx - gap * 2, cy, r, (S.y * 3.281 % 1000) / 1000, 'ALT ×100FT',
        String(Math.round(S.y * 3.281 / 100)), '#ffd23e', 10);
  gauge(cx + gap, cy, r, deg(S.heading) / 360, 'HEADING',
        `${String(Math.round(deg(S.heading))).padStart(3, '0')}°`, '#ffb52e', 12);
  gauge(cx + gap * 2, cy, r, S.throttle, 'THROTTLE', `${Math.round(S.throttle * 100)}%`, '#ff7a3c');
  // Throttle quadrant lever, far right of the panel.
  const qx = Math.min(W - 66, cx + gap * 2 + r + 58);
  if (qx > cx + gap * 2 + r + 26) {
    ctx.fillStyle = '#0c1622'; roundRect(qx - 13, cy - r, 26, r * 2, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,140,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    const ly = cy + r - S.throttle * r * 2;
    ctx.fillStyle = '#ff7a3c'; roundRect(qx - 19, ly - 8, 38, 16, 7); ctx.fill();
    text('PWR', qx, cy + r + 16, 11, '#ffd98f', 'center');
  }
  // Warning lamps, lit amber/red like a real panel.
  const lamps = [
    ['STALL', S.speed < 32 && !S.ground, '#ff5040'],
    ['GEAR', S.ground, '#5fd68a'],
    ['MAIL', S.ring >= RINGS.length, '#ffd23e'],
  ];
  lamps.forEach(([label, on, color], i) => {
    const lx = 34 + i * 74, ly = y + 30;
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.13)';
    roundRect(lx, ly, 62, 24, 6); ctx.fill();
    if (on) { ctx.shadowColor = color; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0; }
    text(label, lx + 31, ly + 12, 12, on ? '#14202e' : 'rgba(255,246,230,0.5)', 'center', 800);
  });
  text(S.cockpit ? 'C chase view · P pause · M mute' : 'C cockpit · P pause · M mute · R restart',
       34, H - 22, 13, 'rgba(255,246,230,0.75)', 'left', 600);
}

function drawMinimap() {
  const r = 84, cx = W - r - 24, cy = r + 24;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.fillStyle = '#2a6b8c'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);       // sea
  ctx.fillStyle = '#7fae62';                                                  // land
  ctx.beginPath();
  for (let z = 3400; z >= -3400; z -= 200) {
    const px = cx + (coastX(z)) / 42, py = cy - z / 42;
    z === 3400 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.lineTo(cx + r + 4, cy + r + 4); ctx.lineTo(cx + r + 4, cy - r - 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a89a7c'; ctx.fillRect(cx + 330 / 42, cy - 700 / 42, 650 / 42, 1400 / 42); // town
  ctx.strokeStyle = '#57b6d9'; ctx.lineWidth = 3;                             // river
  ctx.beginPath();
  for (let z = -3400; z <= 3400; z += 200) {
    const px = cx + riverX(z) / 42, py = cy - z / 42;
    z === -3400 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = '#3c4148'; ctx.fillRect(cx - 2.5, cy - RUNWAY.z1 / 42, 5, (RUNWAY.z1 - RUNWAY.z0) / 42);
  RINGS.forEach((ring, i) => {
    const px = cx + ring.x / 42, py = cy - ring.z / 42;
    ctx.beginPath(); ctx.arc(px, py, i === S.ring ? 7 + Math.sin(S.t * 4) * 1.6 : 5, 0, TAU);
    ctx.fillStyle = i < S.ring ? '#5fd68a' : i === S.ring ? '#ffd23e' : 'rgba(127,242,221,0.85)';
    ctx.fill(); ctx.strokeStyle = 'rgba(10,18,28,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(String(i + 1), px, py + 0.5, 9, '#14202e', 'center', 800);
  });
  // Plane arrow, rotated to heading (map is north-up).
  ctx.save(); ctx.translate(cx + S.x / 42, cy - S.z / 42); ctx.rotate(S.heading);
  ctx.fillStyle = '#fff6e6'; ctx.strokeStyle = '#14202e'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  ctx.strokeStyle = 'rgba(255,205,140,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  text('N', cx, cy - r - 13, 15, '#ffd98f', 'center', 800);
}

function objective() {
  if (S.ring < RINGS.length) {
    const r = RINGS[S.ring];
    return { label: `RING ${S.ring + 1} OF 8`, x: r.x, y: r.y, z: r.z };
  }
  return { label: 'LAND ON THE HOME RUNWAY', x: 0, y: 30, z: -120 };
}
function drawObjective() {
  const o = objective();
  const dist = Math.hypot(o.x - S.x, o.y - S.y, o.z - S.z);
  const bearing = Math.atan2(o.x - S.x, o.z - S.z);
  const rel = wrapPi(bearing - S.heading);
  panel(18, 16, 348, 86, 0.58);
  text('✉ SKYBOUND COURIER', 36, 38, 15, '#ffd98f', 'left', 800);
  text(o.label, 36, 63, o.label.length > 16 ? 17 : 20, '#fff6e6', 'left', 800);
  text(`${Math.round(dist)} m · ${fmtTime(S.time)} · score ${S.score}`, 36, 87, 14,
       'rgba(255,246,230,0.85)', 'left', 600);
  // Bearing arrow.
  const ax = 330, ay = 59;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 12); ctx.lineTo(0, 6); ctx.lineTo(-10, 12);
  ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(ax, ay, 24, 0, TAU);
  ctx.strokeStyle = 'rgba(255,205,140,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Ring pips.
  for (let i = 0; i < 8; i++) {
    ctx.beginPath(); ctx.arc(40 + i * 26, 122, 9, 0, TAU);
    ctx.fillStyle = i < S.ring ? '#5fd68a' : i === S.ring ? '#ffd23e' : 'rgba(255,246,230,0.25)';
    ctx.fill(); ctx.strokeStyle = 'rgba(10,18,28,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(String(i + 1), 40 + i * 26, 122.5, 10, '#14202e', 'center', 800);
  }
  if (S.msgT > 0 && S.mode === 'flying') {
    ctx.font = `700 19px ${FONT}`;
    const w = ctx.measureText(S.msg).width + 44;
    panel(W / 2 - w / 2, 104, w, 40, 0.66);
    text(S.msg, W / 2, 124, 19, '#ffe9c4', 'center');
  }
  if (S.paused) text('PAUSED — press P', W / 2, H * 0.4, 34, '#fff6e6', 'center', 800);
}

function drawTitle() {
  const x = W * 0.055, y = H * 0.16;
  panel(x - 26, y - 34, Math.min(560, W * 0.52), 392, 0.52);
  text('✉  SKYBOUND', x, y + 18, 58, '#fff6e6', 'left', 900);
  text('COURIER', x, y + 76, 58, '#ffd23e', 'left', 900);
  text('Eight rings over the sunset valley, then land the mail home.', x, y + 122, 18,
       'rgba(255,246,230,0.92)', 'left', 600);
  const lines = [
    ['↑ ↓  or  W S', 'pitch the nose'],
    ['← →  or  A D', 'bank & turn  (mouse steers too)'],
    ['SHIFT / CTRL', 'throttle up / down'],
    ['C', 'cockpit ⇄ chase view'],
  ];
  lines.forEach(([k, v], i) => {
    text(k, x, y + 162 + i * 31, 17, '#7ff2dd', 'left', 800);
    text(v, x + 172, y + 162 + i * 31, 17, 'rgba(255,246,230,0.9)', 'left', 600);
  });
  const pulse = 0.72 + Math.sin(S.t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text('PRESS ENTER OR CLICK TO TAKE OFF', x, y + 318, 21, '#ffb52e', 'left', 900);
  ctx.globalAlpha = 1;
  if (S.best) text(`Best delivery: ${fmtTime(S.best)}`, x, y + 350, 15,
                   'rgba(255,246,230,0.8)', 'left', 600);
}
function drawEndCard() {
  const w = Math.min(620, W * 0.8), x = W / 2 - w / 2, y = H * 0.24;
  panel(x, y, w, 252, 0.72);
  if (S.mode === 'finished') {
    text('✉  MAIL DELIVERED!', W / 2, y + 52, 40, '#ffd23e', 'center', 900);
    text(`All 8 rings and a sunset landing in ${fmtTime(S.time)}`, W / 2, y + 98, 19, '#fff6e6', 'center', 600);
    text(`Score ${S.score}   ·   Best ${fmtTime(S.best)}`, W / 2, y + 136, 22, '#7ff2dd', 'center', 800);
  } else {
    text('DITCHED IN THE VALLEY', W / 2, y + 52, 36, '#ff9a7a', 'center', 900);
    text(`You threaded ${S.ring} of 8 rings in ${fmtTime(S.time)}`, W / 2, y + 98, 19, '#fff6e6', 'center', 600);
    text(`Score ${S.score}`, W / 2, y + 136, 22, '#7ff2dd', 'center', 800);
  }
  const pulse = 0.72 + Math.sin(S.t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text('PRESS ENTER TO FLY AGAIN', W / 2, y + 196, 20, '#ffb52e', 'center', 900);
  ctx.globalAlpha = 1;
}

function draw() {
  makeCamera();
  drawSky();
  drawTerrain();
  drawRunwayAndRoads();
  drawScenery();
  drawClouds();
  drawRings();
  drawPlane();
  // Vignette to seat the HUD.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(20,26,40,0)'); vg.addColorStop(1, 'rgba(20,26,40,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawCompass();
  if (S.mode !== 'title') drawTapes();
  drawMinimap();
  if (S.mode !== 'title') drawObjective();
  drawInstruments();
  if (S.mode === 'title') drawTitle();
  if (S.mode === 'finished' || S.mode === 'crashed') drawEndCard();
}

// ------------------------------------------------------------------ loop
let last = performance.now(), frames = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  step(dt);
  draw();
  if (++frames === 3) window.__ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__skybound = S;   // handy for play-testing in the console
