// The Glasshouse Rain v0.5.0 — browser shell over the pure sim in
// physics.js. Canvas 2D, no build step, no CDN. Victorian glasshouse
// at dawn rain: deep teal ironwork, terracotta, sage, amber lantern
// light, rain-streaked panes. The flow path is never previewed —
// openings are drawn truthfully and the rain judges the rest.
import {
  VERSION, LEVELS, SYSTEMS, DIRS, TILE_SHAPES, createRun, rotate, rain,
  failReasons,
} from './physics.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SAVE_KEY = 'glasshouse-rain-save-v1';

const save = loadSave();
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      unlocked: s.unlocked ?? 1,
      ranks: s.ranks || {},
      settings: { shake: false, flash: false, sound: true, volume: 70, ...(s.settings || {}) },
    };
  } catch {
    return { unlocked: 1, ranks: {}, settings: { shake: false, flash: false, sound: true, volume: 70 } };
  }
}
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}
const unlockAll = params.get('unlock') === '1';
const unlockedCount = () => (unlockAll ? LEVELS.length : Math.min(save.unlocked, LEVELS.length));

let screen = 'menu'; // menu | play
let levelIndex = 0;
let run = null;
let cursor = { x: 1, y: 1 };
let hover = null;
let paused = false;
let animating = false; // rain flow in progress
let flowStart = 0;
let resultShown = false;
let shakeUntil = 0;
const splashedPots = new Set();
let toastTimer = 0;
const tileAnim = new Map(); // index -> {from, to, start} display rotation in quarter turns
const particles = [];
let W = 0, H = 0, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize);
resize();

// ---------- audio: WebAudio synth, rain + plinks ----------
let audio = null;
function ensureAudio() {
  if (audio) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  let ac;
  try { ac = new AC(); } catch { return; }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const master = ac.createGain();
  master.connect(ac.destination);
  // looping rain: filtered noise, slowly breathing
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
  const rainSrc = ac.createBufferSource();
  rainSrc.buffer = buf; rainSrc.loop = true;
  const rainFilter = ac.createBiquadFilter();
  rainFilter.type = 'lowpass'; rainFilter.frequency.value = 1400;
  const rainGain = ac.createGain(); rainGain.gain.value = 0.05;
  rainSrc.connect(rainFilter).connect(rainGain).connect(master);
  rainSrc.start();
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ac.createGain(); lfoGain.gain.value = 0.018;
  lfo.connect(lfoGain).connect(rainGain.gain); lfo.start();
  audio = { ctx: ac, master, rainGain, noiseBuf: buf };
  applyVolume();
}
function applyVolume() {
  if (!audio) return;
  const v = save.settings.sound ? (save.settings.volume / 100) * 0.9 : 0;
  audio.master.gain.setTargetAtTime(v, audio.ctx.currentTime, 0.05);
}
function tone(freqFrom, freqTo, dur, type = 'sine', gain = 0.16, delay = 0) {
  if (!audio || !save.settings.sound) return;
  const t = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.master);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function noiseBurst(dur, freq, gain = 0.12, delay = 0, type = 'bandpass') {
  if (!audio || !save.settings.sound) return;
  const t = audio.ctx.currentTime + delay;
  const src = audio.ctx.createBufferSource();
  src.buffer = audio.noiseBuf; src.loop = true;
  const f = audio.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(audio.master);
  src.start(t); src.stop(t + dur + 0.02);
}
const sfx = {
  turn() { noiseBurst(0.16, 700, 0.1); tone(210, 140, 0.14, 'triangle', 0.07); tone(1320, 880, 0.18, 'sine', 0.05, 0.1); },
  denied() { tone(150, 110, 0.16, 'square', 0.045); noiseBurst(0.08, 300, 0.06); },
  rain() { noiseBurst(1.6, 900, 0.2, 0, 'lowpass'); for (let i = 0; i < 7; i++) tone(1500 - i * 130, 700, 0.22, 'sine', 0.045, 0.12 * i + Math.random() * 0.05); },
  splash() { noiseBurst(0.35, 1800, 0.09); tone(980, 520, 0.25, 'sine', 0.06); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.11, i * 0.13)); },
  fail() { tone(196, 130, 0.55, 'triangle', 0.12); noiseBurst(0.4, 240, 0.08, 0.05, 'lowpass'); },
};

// ---------- layout ----------
function boardLayout() {
  const level = LEVELS[levelIndex];
  const labelW = W > 980 && W > H ? 280 : 0;
  const availW = W - labelW - 48;
  const availH = H - 76 /* hud */ - 108 /* bottom bar + pot tags */;
  const cell = Math.max(34, Math.min(availW / level.w, availH / level.h, 124));
  const bw = cell * level.w, bh = cell * level.h;
  const ox = labelW + (W - labelW - bw) / 2;
  const oy = 76 + (availH - bh) * (H > W ? 0.38 : 0.5);
  return { cell, bw, bh, ox, oy };
}
const cellCenter = (lay, x, y) => [lay.ox + (x + 0.5) * lay.cell, lay.oy + (y + 0.5) * lay.cell];

// Deterministic hash for decorative variation (never in the sim).
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// Rain drops sliding down the glass (normalized coords).
const glassDrops = Array.from({ length: 90 }, (_, i) => ({
  x: hash(i, 3), y: hash(i, 7), len: 0.02 + hash(i, 11) * 0.07,
  speed: 0.008 + hash(i, 13) * 0.03, w: 0.8 + hash(i, 17) * 1.6,
}));

// ---------- background: the day relights the glasshouse ----------
// Dawn (houses 1-3) -> morning (4-9) -> storm dusk (10-12): the
// scene itself is the progression, not a HUD number. The menu
// relights with the furthest house opened.
const LIGHTS = {
  dawn: {
    sky: ['#16383d', '#2c5a58', '#7d9276', '#d9a45e', '#8a5f3a'],
    glow: '255,196,110', glowA: 0.55, hill: 'rgba(24,54,50,0.55)',
    tree: 'rgba(16,42,40,0.7)', lantern: 0.5, rainA: 0.5,
  },
  morning: {
    sky: ['#2a5a63', '#4d8577', '#a9bd8a', '#ecc987', '#a97c4a'],
    glow: '255,224,150', glowA: 0.62, hill: 'rgba(38,74,58,0.5)',
    tree: 'rgba(24,58,46,0.66)', lantern: 0.34, rainA: 0.42,
  },
  dusk: {
    sky: ['#101c2e', '#24384a', '#4a5a63', '#b0703f', '#4a3226'],
    glow: '240,150,80', glowA: 0.4, hill: 'rgba(14,26,34,0.66)',
    tree: 'rgba(8,18,24,0.82)', lantern: 0.78, rainA: 0.62,
  },
};
function currentLight() {
  if (screen === 'play') return LIGHTS[LEVELS[levelIndex].light] || LIGHTS.dawn;
  const open = unlockedCount();
  return open > 9 ? LIGHTS.dusk : open > 3 ? LIGHTS.morning : LIGHTS.dawn;
}
function drawBackground(t) {
  const light = currentLight();
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, light.sky[0]);
  sky.addColorStop(0.38, light.sky[1]);
  sky.addColorStop(0.66, light.sky[2]);
  sky.addColorStop(0.85, light.sky[3]);
  sky.addColorStop(1, light.sky[4]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sun glow, low and to the east, sinking as the day storms over
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.72, 10, W * 0.78, H * 0.72, H * 0.75);
  glow.addColorStop(0, `rgba(${light.glow},${light.glowA})`);
  glow.addColorStop(0.4, `rgba(${light.glow},${light.glowA * 0.33})`);
  glow.addColorStop(1, `rgba(${light.glow},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // distant garden: hill + tree silhouettes through the glass
  ctx.fillStyle = light.hill;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  for (let x = 0; x <= W; x += W / 24) {
    ctx.lineTo(x, H * (0.70 + 0.05 * Math.sin(x / W * 5.2 + 1.3)));
  }
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = light.tree;
  for (let i = 0; i < 14; i++) {
    const tx = (i + 0.5) / 14 * W + (hash(i, 21) - 0.5) * 60;
    const th = Math.min(H * (0.10 + hash(i, 23) * 0.10), W * 0.17);
    const base = H * 0.80;
    ctx.fillRect(tx - 2.5, base - th * 0.45, 5, th * 0.45);
    ctx.beginPath();
    ctx.arc(tx, base - th * 0.72, th * 0.34, 0, Math.PI * 2);
    ctx.arc(tx - th * 0.24, base - th * 0.55, th * 0.24, 0, Math.PI * 2);
    ctx.arc(tx + th * 0.24, base - th * 0.55, th * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // clipped hedge scalloping the garden's near edge
  ctx.fillStyle = light.tree;
  const hedgeY = H * 0.815;
  const hedgeR = Math.min(W, H) * 0.045;
  for (let x = -hedgeR; x < W + hedgeR; x += hedgeR * 1.55) {
    ctx.beginPath();
    ctx.arc(x + hedgeR * 0.4 * hash(Math.round(x), 41), hedgeY, hedgeR * (0.8 + hash(Math.round(x), 43) * 0.45), Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(0, hedgeY, W, H - hedgeY);

  // glass panes: mullions + arched ribs, deep teal ironwork
  ctx.strokeStyle = 'rgba(18,48,46,0.85)';
  ctx.lineWidth = 5;
  const cols = Math.max(6, Math.round(W / 170));
  for (let i = 0; i <= cols; i++) {
    const x = i / cols * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.lineWidth = 4;
  for (const fy of [0.24, 0.5, 0.76]) {
    ctx.beginPath(); ctx.moveTo(0, H * fy); ctx.lineTo(W, H * fy); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(13,38,36,0.95)';
  const archR = Math.max(W * 0.72, H * 0.62);
  const archCy = H * 0.18 + archR * 0.82;
  for (let r = 0; r < 3; r++) {
    ctx.lineWidth = 13 - r * 3;
    ctx.beginPath();
    ctx.arc(W / 2, archCy, archR * (1 - r * 0.18), Math.PI * 1.16, Math.PI * 1.84);
    ctx.stroke();
  }
  // rivets along the main arch
  ctx.fillStyle = 'rgba(227,192,120,0.8)';
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * (1.16 + 0.68 * i / 24);
    const x = W / 2 + Math.cos(a) * archR;
    const y = archCy + Math.sin(a) * archR;
    if (y > -10 && y < H + 10) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill(); }
  }
  // pane sheen
  ctx.fillStyle = 'rgba(220,240,230,0.05)';
  for (let i = 0; i < cols; i += 2) {
    const x = i / cols * W;
    ctx.beginPath();
    ctx.moveTo(x + 8, H); ctx.lineTo(x + W / cols * 0.55, 0);
    ctx.lineTo(x + W / cols * 0.8, 0); ctx.lineTo(x + W / cols * 0.35, H);
    ctx.closePath(); ctx.fill();
  }

  // rain streaks sliding down the glass
  ctx.lineCap = 'round';
  for (const d of glassDrops) {
    d.y += d.speed / 60;
    if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
    const x = d.x * W, y = d.y * H, len = Math.min(d.len * H, 95);
    const grad = ctx.createLinearGradient(x, y - len, x, y);
    grad.addColorStop(0, 'rgba(200,230,225,0)');
    grad.addColorStop(1, `rgba(200,230,225,${light.rainA})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = d.w;
    ctx.beginPath(); ctx.moveTo(x, y - len); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = 'rgba(215,240,235,0.75)';
    ctx.beginPath(); ctx.arc(x, y, d.w * 1.15, 0, Math.PI * 2); ctx.fill();
  }

  // condensation: a held breath of tiny droplets on every pane
  for (let i = 0; i < 150; i++) {
    const x = hash(i, 51) * W, y = hash(i, 53) * H;
    const r = 0.8 + hash(i, 57) * 1.9;
    ctx.fillStyle = `rgba(215,240,235,${0.10 + hash(i, 59) * 0.22})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (hash(i, 61) > 0.82) {
      ctx.strokeStyle = 'rgba(215,240,235,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 7); ctx.stroke();
    }
  }

  // hanging lanterns, amber, gently swaying
  for (const [fx, fy, s] of [[0.14, 0.16, 1], [0.86, 0.13, 0.85], [0.62, 0.09, 0.65]]) {
    const sway = Math.sin(t / 1600 + fx * 9) * 7;
    const x = W * fx + sway, y = H * fy;
    ctx.strokeStyle = 'rgba(13,38,36,0.9)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(W * fx, 0); ctx.quadraticCurveTo(W * fx + sway * 0.4, y / 2, x, y); ctx.stroke();
    const flicker = save.settings.flash ? 1 : 0.9 + 0.1 * Math.sin(t / 90 + fx * 40);
    const halo = ctx.createRadialGradient(x, y + 16 * s, 2, x, y + 16 * s, 95 * s);
    halo.addColorStop(0, `rgba(255,190,95,${light.lantern * flicker})`);
    halo.addColorStop(1, 'rgba(255,190,95,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 100 * s, y - 84 * s, 200 * s, 200 * s);
    ctx.fillStyle = '#12302d';
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y + 4 * s); ctx.lineTo(x + 13 * s, y + 4 * s);
    ctx.lineTo(x + 8 * s, y - 8 * s); ctx.lineTo(x - 8 * s, y - 8 * s);
    ctx.closePath(); ctx.fill();
    const lampGlass = ctx.createLinearGradient(x, y, x, y + 34 * s);
    lampGlass.addColorStop(0, '#ffd98f'); lampGlass.addColorStop(1, '#e08a3a');
    ctx.fillStyle = lampGlass;
    roundRect(x - 10 * s, y + 4 * s, 20 * s, 28 * s, 5 * s); ctx.fill();
    ctx.strokeStyle = '#12302d'; ctx.lineWidth = 2;
    roundRect(x - 10 * s, y + 4 * s, 20 * s, 28 * s, 5 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 4 * s); ctx.lineTo(x, y + 32 * s); ctx.stroke();
  }

  // fern silhouettes crowding the bottom corners
  drawFernSilhouette(26, H + 8, Math.min(W, H) * 0.34, 1, t);
  drawFernSilhouette(W - 26, H + 8, Math.min(W, H) * 0.30, -1, t);
  // stone floor slabs with seams and a wet sheen
  const floorY = H > W * 1.15 ? H * 0.885 : H * 0.93;
  const floor = ctx.createLinearGradient(0, floorY, 0, H);
  floor.addColorStop(0, 'rgba(38,52,48,0.25)');
  floor.addColorStop(0.25, 'rgba(30,44,42,0.72)');
  floor.addColorStop(1, 'rgba(16,28,26,0.95)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = 'rgba(200,225,215,0.13)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();
  ctx.strokeStyle = 'rgba(8,16,15,0.55)';
  const slabW = Math.max(120, W / 7);
  for (let x = slabW * 0.4; x < W; x += slabW) {
    ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x - slabW * 0.16, H); ctx.stroke();
  }
  for (const fy of [0.4, 0.72]) {
    const y = floorY + (H - floorY) * fy;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  // portrait: the tall glasshouse earns its height — hanging
  // planters above the bench, spare pots waiting on the floor
  if (H > W * 1.15) {
    drawHangingPlanter(W * 0.18, H * 0.145, Math.min(W, H) * 0.085, t);
    drawHangingPlanter(W * 0.82, H * 0.115, Math.min(W, H) * 0.07, t + 900);
    drawHangingPlanter(W * 0.52, H * 0.085, Math.min(W, H) * 0.055, t + 1800);
    drawSparePots(floorY, t);
  }
}

function drawFernSilhouette(x, y, size, flip, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.strokeStyle = 'rgba(14,40,36,0.88)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const ang = -Math.PI / 2 + (i - 4) * 0.24 + Math.sin(t / 2200 + i) * 0.012;
    const len = size * (0.75 + hash(i, 31) * 0.45);
    const bend = 0.55;
    const tipX = Math.cos(ang) * len * 0.82;
    const tipY = Math.sin(ang) * len - len * 0.12;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(ang) * len * bend, Math.sin(ang) * len * bend, tipX, tipY + len * 0.22);
    ctx.stroke();
    // leaflets
    ctx.lineWidth = 1.7;
    for (let k = 2; k <= 8; k++) {
      const f = k / 9;
      const px = Math.cos(ang) * len * f * 0.9;
      const py = Math.sin(ang) * len * f + len * 0.2 * f * f;
      const ll = len * 0.16 * (1 - f * 0.6);
      ctx.beginPath();
      ctx.moveTo(px, py); ctx.lineTo(px - ll * 0.7, py - ll * 0.45);
      ctx.moveTo(px, py); ctx.lineTo(px + ll * 0.7, py - ll * 0.45);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHangingPlanter(x, y, s, t) {
  const sway = Math.sin(t / 2100 + x) * s * 0.08;
  ctx.strokeStyle = 'rgba(13,38,36,0.9)'; ctx.lineWidth = 2;
  for (const dx of [-0.8, 0, 0.8]) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + sway + dx * s, y); ctx.stroke();
  }
  ctx.save(); ctx.translate(x + sway, y);
  const terra = ctx.createLinearGradient(-s, 0, s, 0);
  terra.addColorStop(0, '#6d3a22'); terra.addColorStop(0.4, '#a85a38'); terra.addColorStop(1, '#5c2f1b');
  ctx.fillStyle = terra;
  ctx.beginPath();
  ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.lineTo(s * 0.62, s * 0.95);
  ctx.quadraticCurveTo(0, s * 1.12, -s * 0.62, s * 0.95);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f4a2c';
  roundRect(-s * 1.08, -s * 0.18, s * 2.16, s * 0.3, s * 0.08); ctx.fill();
  // trailing stems with round leaves, swaying over the rim
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const dx = (i - 4) * s * 0.22;
    const len = s * (1.1 + hash(i, Math.round(x)) * 1.5);
    const drift = Math.sin(t / 1700 + i * 1.3) * s * 0.12;
    ctx.strokeStyle = 'rgba(53,96,63,0.92)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(dx, -s * 0.1);
    ctx.quadraticCurveTo(dx * 1.5 + drift, len * 0.55, dx * 1.35 + drift, len);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#4d7d52' : '#64955f';
    for (let k = 1; k <= 4; k++) {
      const f = k / 4.5;
      ctx.beginPath();
      ctx.ellipse(dx * (1 + f * 0.4) + drift * f + (k % 2 ? 5 : -5), len * f,
        s * 0.13, s * 0.085, k % 2 ? 0.7 : -0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // crown of leaves above the rim
  ctx.fillStyle = '#557f57';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + i / 6 * Math.PI;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * s * 0.55, -s * 0.22 + Math.sin(a) * s * 0.3,
      s * 0.3, s * 0.16, a + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSparePots(floorY, t) {
  // a row of waiting pots and the watering can, silhouetted
  // against the dusk glass along the stone floor
  const base = floorY + (H - floorY) * 0.16;
  const s = Math.min(W, H) * 0.052;
  const spots = [[0.58, 1], [0.70, 0.78], [0.80, 1.14], [0.92, 0.86]];
  for (const [fx, k] of spots) {
    const x = W * fx, w = s * k, h = s * 1.25 * k;
    ctx.fillStyle = 'rgba(10,22,20,0.88)';
    ctx.beginPath();
    ctx.moveTo(x - w, base - h); ctx.lineTo(x + w, base - h);
    ctx.lineTo(x + w * 0.68, base); ctx.lineTo(x - w * 0.68, base);
    ctx.closePath(); ctx.fill();
    roundRect(x - w * 1.1, base - h - s * 0.16 * k, w * 2.2, s * 0.24 * k, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(24,52,44,0.95)'; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI / 2 + (i - 2) * 0.4 + Math.sin(t / 2000 + fx * 20 + i) * 0.02;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, base - h);
      ctx.quadraticCurveTo(x + Math.cos(ang) * w * 1.1, base - h + Math.sin(ang) * h * 0.8,
        x + Math.cos(ang) * w * 1.7, base - h + Math.sin(ang) * h * 1.15);
      ctx.stroke();
    }
  }
  // watering can
  const x = W * 0.44, y = base;
  ctx.fillStyle = 'rgba(10,22,20,0.9)';
  roundRect(x - s * 0.85, y - s * 1.05, s * 1.7, s * 1.05, s * 0.22); ctx.fill();
  ctx.strokeStyle = 'rgba(10,22,20,0.9)'; ctx.lineWidth = s * 0.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - s * 0.7, y - s * 0.75); ctx.lineTo(x - s * 1.75, y - s * 1.45); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + s * 0.15, y - s * 1.05, s * 0.62, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - s * 1.85, y - s * 1.5, s * 0.34, s * 0.2, -0.7, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- the bench: gutters, cistern, pots ----------
function flowProgress() {
  if (!run || !run.rained) return -1;
  return (performance.now() - flowStart) / 170; // in flow steps
}
function wetStepOf(index) {
  if (!run || !run.result) return null;
  const w = run.result.wetTiles.find((t) => t.index === index);
  return w ? w.steps : null;
}
function potWetAmount(i) {
  if (!run || !run.result) return 0;
  const p = run.result.pots[i];
  if (!p.wet) return 0;
  const f = flowProgress() - p.steps;
  return Math.max(0, Math.min(1, f));
}

function drawBoard(t) {
  const level = LEVELS[levelIndex];
  const lay = boardLayout();
  const { cell, bw, bh, ox, oy } = lay;

  // potting bench: iron frame, weathered slats, soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  const bench = ctx.createLinearGradient(ox, oy, ox, oy + bh);
  bench.addColorStop(0, '#5d4a33');
  bench.addColorStop(0.5, '#4c3b28');
  bench.addColorStop(1, '#3a2d1e');
  ctx.fillStyle = bench;
  roundRect(ox - 16, oy - 16, bw + 32, bh + 32, 14);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#173f3a';
  ctx.lineWidth = 5;
  roundRect(ox - 16, oy - 16, bw + 32, bh + 32, 14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(227,192,120,0.5)';
  ctx.lineWidth = 1.6;
  roundRect(ox - 9, oy - 9, bw + 18, bh + 18, 10);
  ctx.stroke();
  // bench planks: one weathered board per row, grain, knots,
  // plank-end seams and nail heads — timber, not checkerboard
  for (let y = 0; y < level.h; y++) {
    const rv = hash(y * 13 + levelIndex * 7, 3);
    const plank = ctx.createLinearGradient(ox, oy + y * cell, ox, oy + (y + 1) * cell);
    const warm = 0.05 + rv * 0.07;
    plank.addColorStop(0, `rgba(255,222,170,${warm + 0.05})`);
    plank.addColorStop(0.12, `rgba(255,222,170,${warm * 0.4})`);
    plank.addColorStop(0.88, `rgba(12,7,2,${0.05 + rv * 0.06})`);
    plank.addColorStop(1, 'rgba(8,5,2,0.30)');
    ctx.fillStyle = plank;
    ctx.fillRect(ox, oy + y * cell, bw, cell);
    // plank-end seams, staggered row to row
    ctx.strokeStyle = 'rgba(16,10,4,0.4)'; ctx.lineWidth = 1.6;
    for (let sx = (rv * 3) % 1; sx < level.w; sx += 3.4) {
      ctx.beginPath();
      ctx.moveTo(ox + sx * cell, oy + y * cell + 2);
      ctx.lineTo(ox + sx * cell, oy + (y + 1) * cell - 2);
      ctx.stroke();
    }
    // nail heads near the plank ends
    ctx.fillStyle = 'rgba(24,18,12,0.75)';
    for (const nx of [0.12, level.w - 0.12]) {
      ctx.beginPath();
      ctx.arc(ox + nx * cell, oy + (y + 0.5) * cell, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    const v = hash(x * 7 + levelIndex * 31, y * 11);
    ctx.fillStyle = (x + y) % 2
      ? `rgba(255,226,180,${0.015 + v * 0.03})`
      : `rgba(10,6,2,${0.03 + v * 0.05})`;
    ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    for (let g = 0; g < 3; g++) {
      const gv = hash(x * 17 + g * 29, y * 19 + levelIndex);
      ctx.strokeStyle = `rgba(28,18,8,${0.10 + gv * 0.12})`;
      ctx.lineWidth = 1;
      const gy = oy + y * cell + cell * (0.2 + g * 0.3) + (gv - 0.5) * 7;
      ctx.beginPath();
      ctx.moveTo(ox + x * cell + 5, gy);
      ctx.quadraticCurveTo(ox + (x + 0.5) * cell, gy + (gv - 0.5) * 10, ox + (x + 1) * cell - 5, gy + (v - 0.5) * 5);
      ctx.stroke();
    }
    if (v > 0.86) { // a knot in the timber
      const kx = ox + (x + 0.3 + v * 0.4) * cell, ky = oy + (y + 0.55) * cell;
      ctx.strokeStyle = 'rgba(30,19,9,0.5)'; ctx.lineWidth = 1.4;
      for (const kr of [0.045, 0.085]) {
        ctx.beginPath(); ctx.ellipse(kx, ky, cell * kr, cell * kr * 0.62, 0.2, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(24,15,7,0.65)';
      ctx.beginPath(); ctx.ellipse(kx, ky, cell * 0.022, cell * 0.015, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (v > 0.72) { // moss creeping from a bench corner
      for (let m = 0; m < 4; m++) {
        const mv = hash(x * 23 + m * 7, y * 29);
        ctx.fillStyle = `rgba(${80 + mv * 40},${118 + mv * 34},70,${0.22 + mv * 0.2})`;
        ctx.beginPath();
        ctx.ellipse(ox + x * cell + cell * (0.08 + mv * 0.2), oy + (y + 1) * cell - cell * (0.05 + mv * 0.1),
          cell * (0.07 + mv * 0.09), cell * 0.045, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = 'rgba(20,14,8,0.35)';
  ctx.lineWidth = 1;
  for (let x = 1; x < level.w; x++) {
    ctx.beginPath(); ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + bh); ctx.stroke();
  }
  for (let y = 1; y < level.h; y++) {
    ctx.beginPath(); ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + bw, oy + y * cell); ctx.stroke();
  }

  // iron corner brackets bolted over the bench frame
  for (const [bx, by, dx, dy] of [[ox - 16, oy - 16, 1, 1], [ox + bw + 16, oy - 16, -1, 1],
                                  [ox - 16, oy + bh + 16, 1, -1], [ox + bw + 16, oy + bh + 16, -1, -1]]) {
    ctx.strokeStyle = '#122e2a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + dx * 34, by + dy * 3.5);
    ctx.lineTo(bx + dx * 3.5, by + dy * 3.5);
    ctx.lineTo(bx + dx * 3.5, by + dy * 34);
    ctx.stroke();
    ctx.fillStyle = '#c9a45c';
    for (const [rx, ry] of [[26, 3.5], [3.5, 26]]) {
      ctx.beginPath(); ctx.arc(bx + dx * rx, by + dy * ry, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  // front lip: the bench has thickness, lit along its top edge
  ctx.fillStyle = 'rgba(24,16,9,0.85)';
  roundRect(ox - 16, oy + bh + 13, bw + 32, 9, 4); ctx.fill();
  ctx.fillStyle = 'rgba(227,192,120,0.35)';
  ctx.fillRect(ox - 10, oy + bh + 13, bw + 20, 1.6);

  const occupied = new Set();
  level.tiles.forEach((tile) => occupied.add(tile.x + ',' + tile.y));
  level.pots.forEach((p) => occupied.add(p.x + ',' + p.y));
  (level.drains || []).forEach((d) => occupied.add(d.x + ',' + d.y));
  occupied.add(level.source.x + ',' + level.source.y);

  // quiet bench dressing on empty cells: seedlings, a stone, moss
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    if (occupied.has(x + ',' + y)) continue;
    const [cx, cy] = cellCenter(lay, x, y);
    const h = hash(x * 3 + levelIndex * 17, y * 5);
    if (h < 0.30) drawSeedling(cx, cy + cell * 0.22, cell * 0.34, t + x * 300);
    else if (h < 0.42) { // a smooth stone, moss on its shoulder
      ctx.fillStyle = 'rgba(120,128,118,0.85)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + cell * 0.18, cell * 0.17, cell * 0.11, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,200,185,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx - cell * 0.05, cy + cell * 0.13, cell * 0.08, cell * 0.045, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(95,130,80,0.6)';
      ctx.beginPath();
      ctx.ellipse(cx + cell * 0.09, cy + cell * 0.12, cell * 0.07, cell * 0.04, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (h < 0.52) { // fallen leaf, amber gone sage at the edges
      ctx.save(); ctx.translate(cx, cy + cell * 0.16); ctx.rotate(h * 9);
      ctx.fillStyle = 'rgba(176,116,52,0.8)';
      ctx.beginPath();
      ctx.moveTo(-cell * 0.16, 0);
      ctx.quadraticCurveTo(0, -cell * 0.13, cell * 0.17, 0);
      ctx.quadraticCurveTo(0, cell * 0.11, -cell * 0.16, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,26,0.8)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-cell * 0.16, 0); ctx.lineTo(cell * 0.2, 0); ctx.stroke();
      ctx.restore();
    } else if (h < 0.60) { // terracotta shard from a broken pot
      ctx.save(); ctx.translate(cx, cy + cell * 0.18); ctx.rotate(h * 7);
      ctx.fillStyle = 'rgba(168,84,50,0.9)';
      ctx.beginPath();
      ctx.moveTo(-cell * 0.15, cell * 0.06);
      ctx.quadraticCurveTo(-cell * 0.02, -cell * 0.13, cell * 0.15, -cell * 0.04);
      ctx.lineTo(cell * 0.1, cell * 0.09);
      ctx.quadraticCurveTo(0, cell * 0.03, -cell * 0.15, cell * 0.06);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,190,0.4)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-cell * 0.12, cell * 0.02);
      ctx.quadraticCurveTo(0, -cell * 0.08, cell * 0.13, -cell * 0.03);
      ctx.stroke();
      ctx.restore();
    } else if (h < 0.67) { // coil of twine
      ctx.strokeStyle = 'rgba(169,141,85,0.85)'; ctx.lineWidth = 1.8;
      for (const rr of [0.05, 0.09, 0.13]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy + cell * 0.17, cell * rr, cell * rr * 0.62, 0.15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + cell * 0.12, cy + cell * 0.2);
      ctx.quadraticCurveTo(cx + cell * 0.24, cy + cell * 0.26, cx + cell * 0.3, cy + cell * 0.18);
      ctx.stroke();
    } else if (h < 0.74) { // a spare plant label stuck in the bench crack
      ctx.save(); ctx.translate(cx, cy + cell * 0.24); ctx.rotate(-0.09 + h * 0.2);
      ctx.fillStyle = '#8a6a44';
      ctx.fillRect(-1.6, -cell * 0.2, 3.2, cell * 0.22);
      ctx.fillStyle = 'rgba(243,232,207,0.92)';
      roundRect(-cell * 0.15, -cell * 0.36, cell * 0.3, cell * 0.17, 3); ctx.fill();
      ctx.strokeStyle = '#a98d55'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.strokeStyle = 'rgba(90,72,44,0.75)';
      ctx.beginPath();
      ctx.moveTo(-cell * 0.1, -cell * 0.29); ctx.lineTo(cell * 0.08, -cell * 0.29);
      ctx.moveTo(-cell * 0.1, -cell * 0.235); ctx.lineTo(cell * 0.04, -cell * 0.235);
      ctx.stroke();
      ctx.restore();
    }
  }

  (level.drains || []).forEach((d) => drawDrain(lay, d.x, d.y));
  level.tiles.forEach((tile, i) => drawGutter(lay, tile, i, t));
  drawCistern(lay, level, t);
  level.pots.forEach((pot, i) => drawPot(lay, pot, i, t));
  // the moment water reaches a pot: splash + plink, once each
  if (run && run.result && animating) {
    level.pots.forEach((pot, i) => {
      if (potWetAmount(i) > 0.04 && !splashedPots.has(i)) {
        splashedPots.add(i);
        const [px, py] = cellCenter(lay, pot.x, pot.y);
        spawnSplash(px, py - cell * 0.18, 16, '#a8ddd2');
        sfx.splash();
      }
    });
    // a cracked gutter under pressure sprays from its crack
    level.tiles.forEach((tile, i) => {
      if (!tile.cracked) return;
      const step = wetStepOf(i);
      if (step === null || flowProgress() < step + 0.4) return;
      if (Math.random() < 0.45) {
        const [gx, gy] = cellCenter(lay, tile.x, tile.y);
        particles.push({
          x: gx - cell * 0.1, y: gy + cell * 0.12,
          vx: -40 - Math.random() * 70, vy: 30 + Math.random() * 60,
          life: 0, ttl: 0.4 + Math.random() * 0.3,
          r: 1.4 + Math.random() * 1.8, color: '#96d7cd', grav: 1,
        });
      }
    });
  }

  // spills drip once the water reaches them
  if (run && run.result) {
    const f = flowProgress();
    for (const s of run.result.spills) {
      const tileIdx = level.tiles.findIndex((tl) => tl.x === s.x && tl.y === s.y);
      const step = tileIdx >= 0 ? wetStepOf(tileIdx) : 0;
      if (step === null || f < step + 0.6) continue;
      const [cx, cy] = cellCenter(lay, s.x, s.y);
      const ex = cx + DIRS[s.dir].dx * cell * 0.5;
      const ey = cy + DIRS[s.dir].dy * cell * 0.5;
      drawDrip(ex, ey, cell, t, s.x * 7 + s.y * 13 + s.dir);
    }
  }

  // cursor: brass corner brackets
  if (screen === 'play' && !run.rained) {
    const x = ox + cursor.x * cell, y = oy + cursor.y * cell;
    const m = 5, L = cell * 0.24;
    const pulse = save.settings.flash ? 0.9 : 0.72 + 0.28 * Math.sin(t / 260);
    ctx.strokeStyle = `rgba(232,169,78,${pulse})`;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(x + sx * cell + dx * m, y + sy * cell + dy * (m + L));
      ctx.lineTo(x + sx * cell + dx * m, y + sy * cell + dy * m);
      ctx.lineTo(x + sx * cell + dx * (m + L), y + sy * cell + dy * m);
      ctx.stroke();
    }
  }
  if (hover && screen === 'play' && !run.rained) {
    ctx.fillStyle = 'rgba(255,220,150,0.10)';
    roundRect(ox + hover.x * cell + 3, oy + hover.y * cell + 3, cell - 6, cell - 6, 10);
    ctx.fill();
  }
}

function drawSeedling(cx, cy, s, t) {
  ctx.strokeStyle = 'rgba(110,150,95,0.9)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const sway = Math.sin(t / 1800) * s * 0.05;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + sway, cy - s * 0.5, cx + sway, cy - s * 0.8); ctx.stroke();
  ctx.fillStyle = 'rgba(125,165,105,0.95)';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sway + dir * s * 0.22, cy - s * 0.82, s * 0.24, s * 0.11, dir * -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDrain(lay, gx, gy) {
  const { cell } = lay;
  const [cx, cy] = cellCenter(lay, gx, gy);
  const r = cell * 0.34;
  const iron = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r);
  iron.addColorStop(0, '#3d4a47'); iron.addColorStop(1, '#1c2624');
  ctx.fillStyle = iron;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0e1a18'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(176,138,62,0.75)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#0a1211';
  for (let i = -2; i <= 2; i++) {
    roundRect(cx + i * r * 0.3 - r * 0.09, cy - r * 0.55, r * 0.18, r * 1.1, r * 0.09);
    ctx.fill();
  }
}

function displayRot(index, t) {
  const anim = tileAnim.get(index);
  if (!anim) {
    // after the rain the loose gutter rests where the gust left it
    return run.result ? run.result.rotationsAfterStorm[index] : run.rotations[index];
  }
  const f = Math.max(0, Math.min(1, (t - anim.start) / 190));
  const ease = 1 - Math.pow(1 - f, 3);
  if (f >= 1) tileAnim.delete(index);
  return anim.from + (anim.to - anim.from) * ease;
}

function drawGutter(lay, tile, index, t) {
  const { cell } = lay;
  const [cx, cy] = cellCenter(lay, tile.x, tile.y);
  const pad = cell * 0.07;
  // iron plate
  const plate = ctx.createLinearGradient(cx, cy - cell / 2, cx, cy + cell / 2);
  if (tile.fixed) { plate.addColorStop(0, '#2c3835'); plate.addColorStop(1, '#182220'); }
  else { plate.addColorStop(0, '#33524c'); plate.addColorStop(1, '#1d3631'); }
  ctx.fillStyle = plate;
  roundRect(cx - cell / 2 + pad, cy - cell / 2 + pad, cell - pad * 2, cell - pad * 2, cell * 0.12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,24,22,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
  // corner rivets
  ctx.fillStyle = tile.fixed ? '#5a6a64' : '#c9a45c';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.arc(cx + dx * (cell / 2 - pad - 5), cy + dy * (cell / 2 - pad - 5), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // rotating brass insert
  const angle = displayRot(index, t) * Math.PI / 2;
  const r = cell * 0.40;
  const disc = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.15, cx, cy, r);
  disc.addColorStop(0, tile.fixed ? '#46554f' : '#38635a');
  disc.addColorStop(0.75, tile.fixed ? '#2e3c38' : '#22463f');
  disc.addColorStop(1, '#122b27');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = tile.fixed ? '#141d1b' : '#e3c078';
  ctx.lineWidth = tile.fixed ? 2 : 2.4;
  ctx.stroke();

  const step = wetStepOf(index);
  const fill = step === null ? 0 : Math.max(0, Math.min(1, flowProgress() - step + 0.35));
  // verdigris patina speckling the insert, older on fixed iron
  for (let i = 0; i < 9; i++) {
    const pa = hash(index * 31 + i * 7, 71) * Math.PI * 2;
    const pr = r * (0.25 + hash(index * 17 + i * 11, 73) * 0.68);
    ctx.fillStyle = `rgba(110,175,160,${tile.fixed ? 0.20 : 0.13})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(pa) * pr, cy + Math.sin(pa) * pr, 1.4 + hash(i, index + 3) * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const drawChannel = (width, style, dash, shift = 0) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
    for (const d of TILE_SHAPES[tile.type]) {
      const a = angle + (d - 1) * Math.PI / 2; // dir 1 = east = angle 0
      const px = -Math.sin(a) * shift, py = Math.cos(a) * shift;
      const ex = cx + Math.cos(a) * cell * 0.50 + px;
      const ey = cy + Math.sin(a) * cell * 0.50 + py;
      ctx.beginPath(); ctx.moveTo(cx + px, cy + py); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.setLineDash([]);
  };
  drawChannel(cell * 0.27, tile.fixed ? '#57665f' : '#b08a3e');
  drawChannel(cell * 0.27, 'rgba(255,240,200,0.20)');
  drawChannel(cell * 0.185, '#17322e');
  // groove shading: a lit lip and a shadowed lip inside the channel
  drawChannel(cell * 0.045, 'rgba(240,255,248,0.30)', null, -cell * 0.062);
  drawChannel(cell * 0.04, 'rgba(4,12,10,0.45)', null, cell * 0.068);
  // flared mouths where the channel leaves the tile
  for (const d of TILE_SHAPES[tile.type]) {
    const a = angle + (d - 1) * Math.PI / 2;
    const mx = cx + Math.cos(a) * cell * 0.485, my = cy + Math.sin(a) * cell * 0.485;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(a);
    ctx.strokeStyle = tile.fixed ? 'rgba(139,154,146,0.85)' : 'rgba(227,192,120,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.028, cell * 0.105, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (tile.fixed) { // rust weeping from the locked hub
    ctx.strokeStyle = 'rgba(150,84,40,0.4)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + cell * 0.05, cy + cell * 0.06);
    ctx.lineTo(cx + cell * 0.07, cy + cell * 0.3); ctx.stroke();
  }
  if (fill > 0) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r + cell * 0.13, 0, Math.PI * 2); ctx.clip();
    const water = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    water.addColorStop(0, '#7fc4bb'); water.addColorStop(0.55, '#3d968b'); water.addColorStop(1, '#25655c');
    ctx.globalAlpha = fill;
    drawChannel(cell * 0.125, water);
    ctx.lineDashOffset = -t / 28;
    drawChannel(cell * 0.05, 'rgba(230,250,245,0.75)', [cell * 0.10, cell * 0.16]);
    ctx.restore();
  }
  // cap spout: a brass stopper ball seals the dead end;
  // cross gutter: four diagonal rivets mark the pour-every-way insert
  if (tile.type === 'cap') {
    const stopper = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.12, 1, cx, cy, r * 0.34);
    stopper.addColorStop(0, '#f0d493'); stopper.addColorStop(0.6, '#c9a45c'); stopper.addColorStop(1, '#7a5c22');
    ctx.fillStyle = stopper;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(60,42,10,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  if (tile.type === 'cross') {
    ctx.fillStyle = '#e3c078';
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * r * 0.62, cy + dy * r * 0.62, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // centre hub + direction notch
  ctx.fillStyle = tile.fixed ? '#39463f' : '#8a6a2c';
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.085, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,6,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (tile.fixed) {
    // locked cross bolts: this one will not turn
    ctx.strokeStyle = '#8b9a92'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    const b = cell * 0.055;
    ctx.beginPath();
    ctx.moveTo(cx - b, cy - b); ctx.lineTo(cx + b, cy + b);
    ctx.moveTo(cx + b, cy - b); ctx.lineTo(cx - b, cy + b);
    ctx.stroke();
  }
  if (tile.cracked) {
    // branching crack across the insert with a rust weep below it
    ctx.strokeStyle = 'rgba(150,84,40,0.55)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy - r * 0.52);
    ctx.lineTo(cx - r * 0.28, cy - r * 0.08);
    ctx.lineTo(cx - r * 0.48, cy + r * 0.38);
    ctx.lineTo(cx - r * 0.04, cy + r * 0.74);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,8,6,0.92)'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy - r * 0.52);
    ctx.lineTo(cx - r * 0.28, cy - r * 0.08);
    ctx.lineTo(cx - r * 0.48, cy + r * 0.38);
    ctx.lineTo(cx - r * 0.04, cy + r * 0.74);
    ctx.moveTo(cx - r * 0.28, cy - r * 0.08);
    ctx.lineTo(cx + r * 0.18, cy - r * 0.34);
    ctx.moveTo(cx - r * 0.48, cy + r * 0.38);
    ctx.lineTo(cx - r * 0.82, cy + r * 0.52);
    ctx.stroke();
    if (!run.rained) drawDrip(cx - r * 0.3, cy + r * 0.55, cell * 0.7, t, index * 3 + 5);
  }
  if (tile.loose) {
    // loose in its plate: dashed amber ring + wind swirl, swaying
    const sway = Math.sin(t / 700) * 0.06;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(sway);
    ctx.strokeStyle = 'rgba(232,169,78,0.95)'; ctx.lineWidth = 2.6;
    ctx.setLineDash([cell * 0.09, cell * 0.07]);
    ctx.beginPath(); ctx.arc(0, 0, r + cell * 0.045, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(240,220,170,0.95)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (const [wy, wl] of [[-0.62, 0.5], [-0.44, 0.34]]) {
      ctx.beginPath();
      ctx.moveTo(-r * wl, r * wy);
      ctx.quadraticCurveTo(0, r * (wy - 0.14), r * wl, r * wy);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCistern(lay, level, t) {
  const { cell } = lay;
  const [cx, cy] = cellCenter(lay, level.source.x, level.source.y);
  const w = cell * 0.78, h = cell * 0.92;
  const x = cx - w / 2, y = cy - h / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.52, w * 0.52, cell * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  const copper = ctx.createLinearGradient(x, y, x + w, y);
  copper.addColorStop(0, '#7a4a2c');
  copper.addColorStop(0.3, '#c47a45');
  copper.addColorStop(0.55, '#a35f33');
  copper.addColorStop(1, '#5f3820');
  ctx.fillStyle = copper;
  roundRect(x, y + h * 0.08, w, h * 0.84, w * 0.16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(46,26,14,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  // domed lid + finial
  ctx.fillStyle = '#8a5636';
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.10, w * 0.5, h * 0.13, 0, Math.PI, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e3c078';
  ctx.beginPath(); ctx.arc(cx, y - h * 0.045, cell * 0.045, 0, Math.PI * 2); ctx.fill();
  // riveted bands
  for (const fy of [0.30, 0.78]) {
    ctx.fillStyle = 'rgba(70,40,22,0.85)';
    ctx.fillRect(x + 2, y + h * fy, w - 4, h * 0.055);
    ctx.fillStyle = '#e3c078';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(x + w * (0.14 + i * 0.18), y + h * fy + h * 0.027, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // verdigris bloom on the copper, heaviest low on the belly
  for (let i = 0; i < 12; i++) {
    const px = x + w * (0.1 + hash(i, 83) * 0.8);
    const py = y + h * (0.35 + hash(i, 89) * 0.55);
    ctx.fillStyle = `rgba(96,168,152,${0.10 + hash(i, 97) * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(px, py, w * (0.05 + hash(i, 101) * 0.09), h * 0.035, hash(i, 103), 0, Math.PI * 2);
    ctx.fill();
  }
  // water gauge glass
  const gx = cx - w * 0.30, gy = y + h * 0.40, gw = w * 0.13, gh = h * 0.32;
  ctx.fillStyle = 'rgba(220,240,235,0.28)';
  roundRect(gx, gy, gw, gh, gw * 0.5); ctx.fill();
  const levelFrac = run && run.rained ? Math.max(0.18, 0.85 - flowProgress() * 0.12) : 0.85;
  const waterGrad = ctx.createLinearGradient(0, gy + gh, 0, gy);
  waterGrad.addColorStop(0, '#25655c'); waterGrad.addColorStop(1, '#7fc4bb');
  ctx.fillStyle = waterGrad;
  roundRect(gx + 1.5, gy + gh * (1 - levelFrac), gw - 3, gh * levelFrac - 1.5, gw * 0.4);
  ctx.fill();
  ctx.strokeStyle = '#3a2413'; ctx.lineWidth = 1.6;
  roundRect(gx, gy, gw, gh, gw * 0.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(58,36,19,0.85)'; ctx.lineWidth = 1.3;
  for (let i = 1; i <= 3; i++) {
    const ty = gy + gh * i / 4;
    ctx.beginPath(); ctx.moveTo(gx + gw, ty); ctx.lineTo(gx + gw + 4.5, ty); ctx.stroke();
  }
  // spout toward its direction, dripping before the rain
  const d = DIRS[level.source.dir];
  const sx = cx + d.dx * w * 0.5, sy = cy + d.dy * h * 0.5;
  const ex = cx + d.dx * cell * 0.54, ey = cy + d.dy * cell * 0.54;
  ctx.strokeStyle = '#8a5636'; ctx.lineWidth = cell * 0.15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx - d.dx * cell * 0.1, sy - d.dy * cell * 0.1); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = '#17322e'; ctx.lineWidth = cell * 0.085;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
  if (!run || !run.rained) drawDrip(ex, ey, cell * 0.8, t, 41);
  // name plate
  ctx.fillStyle = '#f3e8cf';
  const pw = w * 0.74, ph = cell * 0.16;
  roundRect(cx - pw / 2 + w * 0.14, y + h * 0.46, pw, ph, 3); ctx.fill();
  ctx.strokeStyle = '#8a6a2c'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#43351d';
  let plateFont = Math.max(8, cell * 0.105);
  ctx.font = `700 ${plateFont}px Georgia, serif`;
  const plateTextW = ctx.measureText('CISTERN').width;
  if (plateTextW > pw - 6) {
    plateFont *= (pw - 6) / plateTextW;
    ctx.font = `700 ${plateFont}px Georgia, serif`;
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('CISTERN', cx + w * 0.14, y + h * 0.46 + ph / 2 + 0.5);
}

function drawDrip(x, y, cell, t, seed) {
  const cycle = ((t / 900) + hash(seed, 3)) % 1;
  const dy = cycle * cell * 0.34;
  ctx.fillStyle = `rgba(150,215,205,${0.9 - cycle * 0.55})`;
  ctx.beginPath();
  ctx.ellipse(x, y + dy, 2.6, 3.8 + cycle * 2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (cycle > 0.82) {
    ctx.strokeStyle = `rgba(150,215,205,${(1 - cycle) * 2.4})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y + cell * 0.34, cell * 0.10 * (cycle - 0.82) * 5, cell * 0.035 * (cycle - 0.82) * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPot(lay, pot, index, t) {
  const { cell } = lay;
  const [cx, cy] = cellCenter(lay, pot.x, pot.y);
  const wet = potWetAmount(index);
  const droop = 1 - wet; // thirsty plants hang; watered ones lift
  const pw = cell * 0.62, ph = cell * 0.5;
  const topY = cy + cell * 0.06;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, topY + ph + 4, pw * 0.52, cell * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  // plant first, behind the rim front
  drawPlant(cx, topY, cell, pot.plant, droop, t + index * 700);
  // terracotta body
  const terra = ctx.createLinearGradient(cx - pw / 2, topY, cx + pw / 2, topY);
  terra.addColorStop(0, '#8f4426');
  terra.addColorStop(0.35, '#c06a42');
  terra.addColorStop(0.62, '#a85532');
  terra.addColorStop(1, '#71351d');
  ctx.fillStyle = terra;
  ctx.beginPath();
  ctx.moveTo(cx - pw * 0.46, topY);
  ctx.lineTo(cx + pw * 0.46, topY);
  ctx.lineTo(cx + pw * 0.34, topY + ph);
  ctx.quadraticCurveTo(cx, topY + ph + cell * 0.045, cx - pw * 0.34, topY + ph);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,34,18,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
  // kiln speckle and a thumbprint swirl in the clay
  for (let i = 0; i < 10; i++) {
    const px = cx + (hash(i, index * 7 + 2) - 0.5) * pw * 0.72;
    const py = topY + ph * (0.15 + hash(i, index * 11 + 5) * 0.75);
    ctx.fillStyle = `rgba(255,226,196,${0.10 + hash(i, 3) * 0.14})`;
    ctx.beginPath(); ctx.arc(px, py, 1.3 + hash(i, 7) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  if (wet > 0.5) { // rain sheen down the watered clay
    ctx.strokeStyle = 'rgba(200,240,232,0.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - pw * 0.3, topY + ph * 0.12);
    ctx.quadraticCurveTo(cx - pw * 0.34, topY + ph * 0.55, cx - pw * 0.26, topY + ph * 0.9);
    ctx.stroke();
  }
  // incised band + saucer
  ctx.strokeStyle = 'rgba(255,220,190,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - pw * 0.42, topY + ph * 0.42);
  ctx.quadraticCurveTo(cx, topY + ph * 0.52, cx + pw * 0.42, topY + ph * 0.42);
  ctx.stroke();
  ctx.fillStyle = '#7c3c20';
  ctx.beginPath();
  ctx.ellipse(cx, topY + ph + cell * 0.035, pw * 0.46, cell * 0.055, 0, 0, Math.PI);
  ctx.fill();
  // rim + soil (darkens when watered); a delicate pot wears a
  // pale porcelain rim so she reads at a glance
  ctx.fillStyle = pot.delicate ? '#e8ddc8' : '#b45a36';
  roundRect(cx - pw * 0.53, topY - cell * 0.075, pw * 1.06, cell * 0.13, cell * 0.04);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,34,18,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  const soil = wet > 0.5 ? '#2e2015' : '#54402a';
  ctx.fillStyle = soil;
  ctx.beginPath(); ctx.ellipse(cx, topY - cell * 0.045, pw * 0.44, cell * 0.05, 0, 0, Math.PI * 2); ctx.fill();
  if (wet > 0 && wet < 1) {
    ctx.fillStyle = 'rgba(150,215,205,0.85)';
    for (let i = 0; i < 6; i++) {
      const a = hash(i, index + 2) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * pw * 0.3, topY - cell * 0.1 - hash(i, 5) * cell * 0.12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // twine name tag
  ctx.font = `italic 600 ${Math.max(10, Math.min(14, cell * 0.135))}px Georgia, serif`;
  const label = pot.name;
  const tw = Math.min(cell * 1.28, ctx.measureText(label).width + 16);
  const labelW = ctx.measureText(label).width;
  if (labelW > tw - 10) {
    const base = Math.max(10, Math.min(14, cell * 0.135));
    ctx.font = `italic 600 ${base * (tw - 10) / labelW}px Georgia, serif`;
  }
  const tx = cx - tw / 2, ty = topY + ph + cell * 0.10;
  ctx.strokeStyle = 'rgba(169,141,85,0.9)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(cx, topY + ph * 0.55); ctx.lineTo(cx, ty); ctx.stroke();
  ctx.save();
  ctx.translate(cx, ty + cell * 0.085);
  ctx.rotate(-0.03);
  ctx.fillStyle = wet > 0.5 ? '#eef3d8' : '#f3e8cf';
  roundRect(-tw / 2, -cell * 0.085, tw, cell * 0.17, 4); ctx.fill();
  ctx.strokeStyle = '#a98d55'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#43351d';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
  if (pot.delicate) {
    // white twine bow on the tag: handle with care, one feed only
    ctx.strokeStyle = '#fdf6e3'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    const bx = cx + tw / 2 - 4, by = ty + cell * 0.02;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(bx + dir * cell * 0.055, by, cell * 0.06, cell * 0.035, dir * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath(); ctx.arc(bx, by, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlant(cx, baseY, cell, kind, droop, t) {
  const sway = Math.sin(t / 1900) * cell * 0.012;
  const green = droop > 0.6 ? '#5f7f52' : '#35703f';
  const greenHi = droop > 0.6 ? '#7d9b6a' : '#5da05e';
  ctx.lineCap = 'round';
  if (kind === 'fern') {
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI / 2 + (i - 3) * 0.34;
      const len = cell * (0.64 - Math.abs(i - 3) * 0.055);
      const tipX = cx + Math.cos(ang) * len + sway;
      const tipY = baseY + Math.sin(ang) * len + droop * cell * 0.17;
      ctx.strokeStyle = green; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.quadraticCurveTo(cx + Math.cos(ang) * len * 0.55, baseY + Math.sin(ang) * len * 0.72, tipX, tipY);
      ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = greenHi;
      for (let k = 2; k <= 6; k++) {
        const f = k / 7;
        const px = cx + (tipX - cx) * f, py = baseY + (tipY - baseY) * f * (0.7 + f * 0.3);
        const ll = cell * 0.085 * (1 - f * 0.55);
        ctx.beginPath();
        ctx.moveTo(px, py); ctx.lineTo(px - ll, py - ll * 0.4);
        ctx.moveTo(px, py); ctx.lineTo(px + ll, py - ll * 0.4);
        ctx.stroke();
      }
    }
    return;
  }
  // leafy mound shared by cyclamen / azalea / orchid base
  for (let i = 0; i < 9; i++) {
    const a = hash(i, kind.length) * Math.PI * 2;
    const r = cell * (0.10 + hash(i, 4) * 0.17);
    const lx = cx + Math.cos(a) * r + sway;
    const ly = baseY - cell * 0.10 - hash(i, 6) * cell * 0.20 + droop * cell * 0.07;
    ctx.fillStyle = i % 2 ? green : greenHi;
    ctx.beginPath();
    ctx.ellipse(lx, ly, cell * 0.115, cell * 0.07, a, 0, Math.PI * 2);
    ctx.fill();
  }
  const bloom = (x, y, r, petal, centre) => {
    ctx.fillStyle = petal;
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.58, r * 0.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = centre;
    ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2); ctx.fill();
  };
  const lift = (1 - droop) * cell * 0.05;
  if (kind === 'palm') {
    // arching fronds from a short crown shaft
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = cell * 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, baseY); ctx.lineTo(cx + sway * 0.5, baseY - cell * 0.22); ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI / 2 + (i - 3) * 0.42;
      const len = cell * (0.78 - Math.abs(i - 3) * 0.07);
      const tipX = cx + Math.cos(ang) * len + sway;
      const tipY = baseY - cell * 0.22 + Math.sin(ang) * len * 0.62 + droop * cell * 0.22;
      ctx.strokeStyle = i % 2 ? green : greenHi; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, baseY - cell * 0.22);
      ctx.quadraticCurveTo(cx + Math.cos(ang) * len * 0.6, baseY - cell * 0.22 + Math.sin(ang) * len * 0.75, tipX, tipY);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      for (let k = 2; k <= 5; k++) {
        const f = k / 6;
        const px = cx + (tipX - cx) * f, py = (baseY - cell * 0.22) + (tipY - baseY + cell * 0.22) * f;
        ctx.beginPath();
        ctx.moveTo(px, py); ctx.lineTo(px - cell * 0.05, py + cell * 0.07);
        ctx.moveTo(px, py); ctx.lineTo(px + cell * 0.05, py + cell * 0.07);
        ctx.stroke();
      }
    }
    return;
  }
  if (kind === 'citrus') {
    // glossy dark leaves with round amber fruit
    for (const [dx, dy, r] of [[-0.2, -0.3, 0.085], [0.02, -0.44, 0.095], [0.22, -0.28, 0.08], [-0.06, -0.2, 0.07], [0.14, -0.38, 0.065]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.06;
      const fruit = ctx.createRadialGradient(x - r * cell * 0.35, y - r * cell * 0.35, 1, x, y, r * cell);
      fruit.addColorStop(0, droop > 0.6 ? '#d9b06a' : '#f6b73c');
      fruit.addColorStop(1, droop > 0.6 ? '#a87f3e' : '#dd7f1e');
      ctx.fillStyle = fruit;
      ctx.beginPath(); ctx.arc(x, y, r * cell, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = greenHi;
      ctx.beginPath(); ctx.ellipse(x + r * cell * 0.5, y - r * cell * 0.95, r * cell * 0.55, r * cell * 0.28, -0.6, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  if (kind === 'rose') {
    // thorny stems, spiral blooms
    for (const [dx, dy] of [[-0.2, -0.34], [0.04, -0.46], [0.24, -0.3]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.07;
      ctx.strokeStyle = green; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(cx, baseY);
      ctx.quadraticCurveTo(cx + dx * cell * 0.3, baseY - cell * 0.22, x, y); ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + dx * cell * 0.45, baseY - cell * 0.18);
      ctx.lineTo(cx + dx * cell * 0.45 + cell * 0.045, baseY - cell * 0.13);
      ctx.stroke();
      const r = cell * 0.105;
      ctx.fillStyle = droop > 0.6 ? '#b57d8a' : '#c22e4e';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = droop > 0.6 ? '#8a5a66' : '#7e1a34'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 4.2; a += 0.35) {
        const rr = r * (1 - a / (Math.PI * 5.2));
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.92;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,224,0.75)';
      ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.22, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  if (kind === 'camellia' || kind === 'myrtle' || kind === 'jasmine') {
    // glossy evergreen mound (already drawn) with authored blooms:
    // camellia layered rosettes, myrtle white puffs, jasmine stars
    const spots = [[-0.2, -0.3], [0.02, -0.44], [0.22, -0.28], [-0.08, -0.18], [0.14, -0.38]];
    for (const [dx, dy] of spots) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.06;
      if (kind === 'camellia') {
        const r = cell * 0.095;
        for (let ring = 0; ring < 2; ring++) {
          ctx.fillStyle = droop > 0.6
            ? (ring ? '#c9a3ad' : '#b58a96') : (ring ? '#f2c9d4' : '#d94f70');
          for (let p = 0; p < 6; p++) {
            const a = p / 6 * Math.PI * 2 + ring * 0.5;
            ctx.beginPath();
            ctx.ellipse(x + Math.cos(a) * r * (0.62 - ring * 0.3),
              y + Math.sin(a) * r * (0.62 - ring * 0.3),
              r * (0.52 - ring * 0.16), r * (0.38 - ring * 0.1), a, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = '#f2d06b';
        ctx.beginPath(); ctx.arc(x, y, r * 0.26, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'myrtle') {
        ctx.strokeStyle = 'rgba(253,246,230,0.9)'; ctx.lineWidth = 1.3;
        for (let p = 0; p < 9; p++) {
          const a = p / 9 * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * cell * 0.055, y + Math.sin(a) * cell * 0.055);
          ctx.stroke();
        }
        ctx.fillStyle = droop > 0.6 ? '#e6dcc4' : '#fff8ea';
        ctx.beginPath(); ctx.arc(x, y, cell * 0.032, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = droop > 0.6 ? '#ddd6c2' : '#fffdf4';
        for (let p = 0; p < 5; p++) {
          const a = p / 5 * Math.PI * 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * cell * 0.05, y + Math.sin(a) * cell * 0.05,
            cell * 0.055, cell * 0.024, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#e8a94e';
        ctx.beginPath(); ctx.arc(x, y, cell * 0.02, 0, Math.PI * 2); ctx.fill();
      }
    }
    return;
  }
  if (kind === 'fig') {
    // big lobed leaves and purple figs on a woody stem
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = cell * 0.055; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + sway * 0.4, baseY - cell * 0.24, cx + sway, baseY - cell * 0.4);
    ctx.stroke();
    for (const [dx, dy, rot] of [[-0.24, -0.34, -0.7], [0.0, -0.5, 0], [0.25, -0.36, 0.7], [-0.13, -0.2, -0.4], [0.15, -0.22, 0.4]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.07;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = droop > 0.6 ? '#6d8a5c' : '#2f6b3a';
      for (let lobe = -2; lobe <= 2; lobe++) {
        ctx.beginPath();
        ctx.ellipse(lobe * cell * 0.045, -cell * (0.1 - Math.abs(lobe) * 0.018),
          cell * 0.042, cell * (0.11 - Math.abs(lobe) * 0.02), lobe * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const [dx, dy] of [[-0.17, -0.24], [0.1, -0.34], [0.2, -0.16]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.06;
      const fig = ctx.createRadialGradient(x - 2, y - 3, 1, x, y, cell * 0.06);
      fig.addColorStop(0, droop > 0.6 ? '#9a7d96' : '#7a4a72');
      fig.addColorStop(1, droop > 0.6 ? '#6d5570' : '#4a2a48');
      ctx.fillStyle = fig;
      ctx.beginPath(); ctx.ellipse(x, y, cell * 0.048, cell * 0.062, 0.15, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  if (kind === 'vine') {
    // curling tendrils and a hanging grape cluster
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = cell * 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx - cell * 0.1 + sway, baseY - cell * 0.26, cx + sway, baseY - cell * 0.42);
    ctx.stroke();
    ctx.strokeStyle = greenHi; ctx.lineWidth = 1.8;
    for (const [dx, dy, dir] of [[-0.22, -0.4, -1], [0.24, -0.44, 1]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.06;
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 3.4; a += 0.3) {
        const r = cell * 0.075 * (1 - a / (Math.PI * 4.2));
        const px = x + Math.cos(a * dir) * r, py = y + Math.sin(a * dir) * r;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (const [dx, dy] of [[-0.05, -0.3], [0.07, -0.32], [0.01, -0.22], [-0.09, -0.2], [0.1, -0.21], [0.0, -0.13]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.05;
      const grape = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, cell * 0.055);
      grape.addColorStop(0, droop > 0.6 ? '#a08bb0' : '#8a6aa8');
      grape.addColorStop(1, droop > 0.6 ? '#6d5a80' : '#4e3670');
      ctx.fillStyle = grape;
      ctx.beginPath(); ctx.arc(x, y, cell * 0.052, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  if (kind === 'heather') {
    // wiry stems tipped with purple bell spikes
    for (let i = 0; i < 11; i++) {
      const dx = (i - 5) * 0.045;
      const topY = baseY - cell * (0.34 + hash(i, 9) * 0.18) - lift + droop * cell * 0.08;
      const x = cx + dx * cell + sway;
      ctx.strokeStyle = green; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(cx + dx * cell * 0.4, baseY);
      ctx.quadraticCurveTo(x, (baseY + topY) / 2, x + dx * cell * 0.5, topY);
      ctx.stroke();
      for (let b = 0; b < 5; b++) {
        const f = b / 5;
        ctx.fillStyle = droop > 0.6 ? '#b08bb0' : (b % 2 ? '#a85aa0' : '#c97ab8');
        ctx.beginPath();
        ctx.ellipse(x + dx * cell * 0.5 + (b % 2 ? 3.4 : -3.4), topY + f * cell * 0.13,
          cell * 0.026, cell * 0.036, b % 2 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }
  if (kind === 'cyclamen') {
    for (const [dx, dy] of [[-0.16, -0.34], [0.05, -0.42], [0.2, -0.30]]) {
      const x = cx + dx * cell + sway, y = baseY + dy * cell - lift + droop * cell * 0.08;
      ctx.strokeStyle = green; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, baseY); ctx.quadraticCurveTo(cx + dx * cell * 0.4, baseY - cell * 0.2, x, y); ctx.stroke();
      bloom(x, y, cell * 0.075, droop > 0.6 ? '#c9a0a8' : '#e06a8a', '#f6d8a0');
    }
  } else if (kind === 'azalea') {
    for (const [dx, dy] of [[-0.2, -0.24], [0, -0.36], [0.2, -0.22], [-0.08, -0.16], [0.13, -0.33]]) {
      bloom(cx + dx * cell + sway, baseY + dy * cell - lift + droop * cell * 0.05,
        cell * 0.07, droop > 0.6 ? '#c48a92' : '#d94f70', '#ffe3ec');
    }
  } else if (kind === 'orchid') {
    ctx.strokeStyle = green; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + cell * 0.06 + sway, baseY - cell * 0.34, cx + cell * 0.22 + sway, baseY - cell * 0.46 + droop * cell * 0.1);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      bloom(cx + cell * (0.10 + f * 0.17) + sway,
        baseY - cell * (0.38 + f * 0.13) - lift + droop * cell * 0.1,
        cell * (0.085 - f * 0.016), droop > 0.6 ? '#cbb8d4' : '#b678c9', '#f2d06b');
    }
  }
}

// ---------- particles ----------
function spawnSplash(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 190,
      vy: -Math.random() * 190 - 40,
      life: 0, ttl: 0.55 + Math.random() * 0.5,
      r: 1.6 + Math.random() * 2.6, color, grav: 1,
    });
  }
}
function spawnLeaves(x, y, n) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 260, y: y + (Math.random() - 0.5) * 120,
      vx: 130 + Math.random() * 190, vy: -30 + Math.random() * 60,
      life: 0, ttl: 1.1 + Math.random() * 0.8,
      r: 2.4 + Math.random() * 2.6,
      color: ['#7d9b6a', '#a8b87a', '#c9a45c'][i % 3], grav: 0.16, leaf: true,
    });
  }
}
function drawParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life > p.ttl) { particles.splice(i, 1); continue; }
    p.vy += 520 * (p.grav ?? 1) * dt;
    if (p.leaf) p.vy += Math.sin(p.life * 9 + p.r * 7) * 130 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = 1 - p.life / p.ttl;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.leaf) ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.75, p.life * 6 + p.r, 0, Math.PI * 2);
    else ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- UI flow ----------
function toast(message, ms = 2600) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function refreshHud() {
  const level = LEVELS[levelIndex];
  $('hud-title').textContent = `Glasshouse ${levelIndex + 1} — ${level.name}`;
  const pips = $('hud-pips');
  pips.innerHTML = '';
  for (let i = 0; i < level.budget; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip' + (i < run.handsUsed ? ' spent' : '') + (i === level.par - 1 ? ' par' : '');
    pips.appendChild(pip);
  }
  const left = level.budget - run.handsUsed;
  $('hud-hands-text').textContent = run.rained
    ? 'the rain has fallen'
    : `${left} turn${left === 1 ? '' : 's'} left · par ${level.par}`;
  $('btn-mute').textContent = save.settings.sound ? 'Sound ♪' : 'Muted';
  $('btn-rain').disabled = run.rained;
  // plant label
  $('label-house').textContent = level.house;
  $('label-hint').textContent = level.hint;
  const potsEl = $('label-pots');
  potsEl.innerHTML = '';
  level.pots.forEach((pot, i) => {
    const li = document.createElement('li');
    const state = !run.result ? 'thirsty'
      : run.result.pots[i].drowned ? 'drowned'
      : run.result.pots[i].wet ? 'drank ✓' : 'still dry';
    li.className = run.result && run.result.pots[i].wet && !run.result.pots[i].drowned ? 'wet' : '';
    li.innerHTML = '';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'pot-name';
    nameSpan.textContent = pot.delicate ? `${pot.name} (delicate — one feed)` : pot.name;
    li.append(nameSpan);
    const span = document.createElement('span');
    span.className = 'pot-state';
    span.textContent = state;
    li.appendChild(span);
    potsEl.appendChild(li);
  });
  const sys = $('label-systems');
  sys.innerHTML = '';
  for (const id of level.systems || []) {
    const s = SYSTEMS.find((x) => x.id === id);
    if (!s) continue;
    const chip = document.createElement('span');
    chip.className = 'chip live';
    chip.textContent = s.name;
    chip.title = s.blurb;
    sys.appendChild(chip);
  }
}

const MENU_GROUPS = [
  { light: 'dawn', title: 'The dawn houses' },
  { light: 'morning', title: 'The morning houses' },
  { light: 'dusk', title: 'The storm-dusk houses' },
];
function buildMenu() {
  const cards = $('menu-cards');
  cards.innerHTML = '';
  let groupEl = null, groupLight = null;
  LEVELS.forEach((level, i) => {
    if (level.light !== groupLight) {
      groupLight = level.light;
      const group = MENU_GROUPS.find((g) => g.light === groupLight);
      const wrap = document.createElement('div');
      wrap.className = 'menu-group';
      const head = document.createElement('div');
      head.className = 'group-title';
      head.textContent = group ? group.title : groupLight;
      groupEl = document.createElement('div');
      groupEl.className = 'group-cards';
      wrap.append(head, groupEl);
      cards.appendChild(wrap);
    }
    const locked = i >= unlockedCount();
    const card = document.createElement('button');
    card.className = 'card' + (locked ? ' locked' : '');
    const rank = save.ranks[i];
    card.innerHTML = `
      <div class="card-no">Glasshouse ${i + 1}</div>
      <h3></h3>
      <div class="card-house"></div>
      <div class="card-meta"></div>
      ${rank ? `<div class="card-seal">${rank}</div>` : ''}`;
    card.querySelector('h3').textContent = level.name;
    card.querySelector('.card-house').textContent = level.house;
    card.querySelector('.card-meta').textContent = locked
      ? 'Water the house before to open its door.'
      : `${level.pots.map((p) => p.name).join(' · ')} — par ${level.par} turns, ${level.budget} hands.`;
    if (!locked) card.addEventListener('click', () => { ensureAudio(); startLevel(i); });
    groupEl.appendChild(card);
  });
  const sys = $('menu-systems');
  sys.innerHTML = '';
  for (const s of SYSTEMS) {
    const chip = document.createElement('span');
    chip.className = 'chip live';
    chip.textContent = `${s.name} — glasshouse ${s.house}`;
    chip.title = s.blurb;
    sys.appendChild(chip);
  }
  const watered = Object.keys(save.ranks).length;
  $('menu-foot').textContent = watered === 0
    ? 'No glasshouse watered yet. The rain is waiting.'
    : `${watered} of ${LEVELS.length} glasshouses watered. The rain keeps falling.`;
  $('set-shake').checked = save.settings.shake;
  $('set-flash').checked = save.settings.flash;
  $('set-sound').checked = save.settings.sound;
  $('set-volume').value = save.settings.volume;
}

function showMenu() {
  screen = 'menu';
  const board = $('menu-board');
  board.classList.remove('enter'); void board.offsetWidth; board.classList.add('enter');
  paused = false;
  $('menu').hidden = false;
  $('hud').hidden = true;
  $('label').hidden = true;
  $('controls-bar').hidden = true;
  $('result').hidden = true;
  $('paused').hidden = true;
  buildMenu();
}

function startLevel(i) {
  levelIndex = i;
  run = createRun(LEVELS[i]);
  tileAnim.clear();
  particles.length = 0;
  splashedPots.clear();
  animating = false;
  resultShown = false;
  paused = false;
  screen = 'play';
  const first = LEVELS[i].tiles.find((t) => !t.fixed) || LEVELS[i].tiles[0];
  cursor = { x: first.x, y: first.y };
  $('menu').hidden = true;
  $('result').hidden = true;
  $('paused').hidden = true;
  $('hud').hidden = false;
  $('label').hidden = false;
  $('controls-bar').hidden = false;
  for (const id of ['hud', 'label', 'controls-bar']) {
    const el = $(id);
    el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  }
  refreshHud();
}

function restart() {
  if (screen !== 'play') return;
  startLevel(levelIndex);
  toast('A fresh morning — the gutters are as you found them.', 1600);
}

function tryRotate(index) {
  if (screen !== 'play' || paused || animating) return false;
  ensureAudio();
  const before = run.rotations[index];
  const out = rotate(run, index);
  if (!out.ok) {
    toast(out.denied);
    sfx.denied();
    if (!save.settings.shake) shakeUntil = performance.now() + 140;
    return false;
  }
  tileAnim.set(index, { from: before, to: before + 1, start: performance.now() });
  const lay = boardLayout();
  const tile = LEVELS[levelIndex].tiles[index];
  const [tx, ty] = cellCenter(lay, tile.x, tile.y);
  spawnSplash(tx, ty, 7, '#e3c078'); // brass dust off the turning insert
  sfx.turn();
  refreshHud();
  return true;
}

function tryRain() {
  if (screen !== 'play' || paused || animating) return false;
  ensureAudio();
  const out = rain(run);
  if (!out.ok) { toast(out.denied); sfx.denied(); return false; }
  animating = true;
  splashedPots.clear();
  flowStart = performance.now();
  sfx.rain();
  if (out.result.stormApplied) {
    const i = out.result.stormApplied.index;
    tileAnim.set(i, { from: run.rotations[i], to: run.rotations[i] + 1, start: performance.now() + 260 });
    setTimeout(() => {
      toast(`The gust turns ${out.result.stormApplied.name} as the rain falls.`, 2400);
      noiseBurst(0.7, 500, 0.16, 0, 'bandpass');
      const lay = boardLayout();
      const tile = LEVELS[levelIndex].tiles[i];
      const [lx, ly] = cellCenter(lay, tile.x, tile.y);
      spawnLeaves(lx - lay.cell * 1.6, ly, 22);
    }, 260);
  }
  refreshHud();
  const maxStep = Math.max(0, ...out.result.wetTiles.map((t) => t.steps),
    ...out.result.pots.map((p) => p.steps || 0));
  setTimeout(() => finishRain(out.result), maxStep * 170 + 950);
  return true;
}

function finishRain(result) {
  animating = false;
  resultShown = true;
  const level = LEVELS[levelIndex];
  const lay = boardLayout();
  refreshHud();
  if (result.clear) {
    sfx.clear();
    level.pots.forEach((pot) => {
      const [cx, cy] = cellCenter(lay, pot.x, pot.y);
      spawnSplash(cx, cy - lay.cell * 0.2, 26, '#a8ddd2');
      spawnSplash(cx, cy - lay.cell * 0.3, 12, '#f2c9d8');
    });
    const prev = save.ranks[levelIndex];
    const order = { S: 3, A: 2, B: 1 };
    if (!prev || order[result.rank] > order[prev]) save.ranks[levelIndex] = result.rank;
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIndex + 2));
    persist();
    $('result-seal').textContent = result.rank;
    $('result-seal').className = '';
    $('result-title').textContent = 'Every pot drank';
    $('result-line').textContent =
      `${level.house} is watered in ${result.handsUsed} turn${result.handsUsed === 1 ? '' : 's'} ` +
      `(par ${level.par}) — rank ${result.rank}. The leaves lift toward the glass.` +
      (result.stormApplied ? ` The gust turned ${result.stormApplied.name}, and the line held.` : '');
    $('result-reasons').innerHTML = '';
    $('btn-next').textContent = levelIndex + 1 < LEVELS.length ? 'Next glasshouse' : 'Back to the seed packets';
    $('btn-result-menu').hidden = levelIndex + 1 >= LEVELS.length;
    $('btn-replay').textContent = 'Water it again';
  } else {
    sfx.fail();
    if (!save.settings.shake) shakeUntil = performance.now() + 320;
    $('result-seal').textContent = '☂';
    $('result-seal').className = 'dry';
    $('result-title').textContent = 'The rain has fallen';
    $('result-line').textContent = (result.dryPots.length === 0 && result.drownedPots.length === 0)
      ? 'Every pot drank — but the rain was not clean. Cap the spare branches and try the morning again; restarting is free.'
      : 'Not every pot drank. Turn the gutters another way and try the morning again — restarting is free.';
    const ul = $('result-reasons');
    ul.innerHTML = '';
    for (const reason of failReasons(result)) {
      const li = document.createElement('li');
      li.textContent = reason;
      ul.appendChild(li);
    }
    $('btn-next').textContent = 'Try again (R)';
    $('btn-result-menu').hidden = false;
    $('btn-replay').textContent = 'Same gutters, fresh rain';
  }
  $('result').hidden = false;
}

// ---------- input ----------
function cellFromEvent(ev) {
  const lay = boardLayout();
  const x = Math.floor((ev.clientX - lay.ox) / lay.cell);
  const y = Math.floor((ev.clientY - lay.oy) / lay.cell);
  const level = LEVELS[levelIndex];
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return null;
  return { x, y };
}
canvas.addEventListener('pointermove', (ev) => {
  hover = screen === 'play' ? cellFromEvent(ev) : null;
});
canvas.addEventListener('pointerdown', (ev) => {
  ensureAudio();
  if (screen !== 'play' || paused) return;
  const cell = cellFromEvent(ev);
  if (!cell) return;
  cursor = cell;
  const idx = LEVELS[levelIndex].tiles.findIndex((t) => t.x === cell.x && t.y === cell.y);
  if (idx >= 0) tryRotate(idx);
  else toast('There is no gutter there to turn.');
});

window.addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (key === 'm' || key === 'M') {
    save.settings.sound = !save.settings.sound;
    persist(); applyVolume(); refreshHud(); buildMenuSettingsOnly();
    toast(save.settings.sound ? 'Sound on — rain on the glass.' : 'Muted.', 1400);
    return;
  }
  if (screen === 'menu') {
    if (key === 'Enter' || key === ' ') { ensureAudio(); startLevel(Math.min(unlockedCount() - 1, LEVELS.length - 1)); }
    return;
  }
  if (key === 'p' || key === 'P' || key === 'Escape') {
    paused = !paused;
    $('paused').hidden = !paused;
    return;
  }
  if (paused) return;
  const level = LEVELS[levelIndex];
  if (key.startsWith('Arrow')) {
    ev.preventDefault();
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key];
    cursor.x = Math.max(0, Math.min(level.w - 1, cursor.x + d[0]));
    cursor.y = Math.max(0, Math.min(level.h - 1, cursor.y + d[1]));
  } else if (key === ' ') {
    ev.preventDefault();
    const idx = level.tiles.findIndex((t) => t.x === cursor.x && t.y === cursor.y);
    if (idx >= 0) tryRotate(idx);
    else toast('There is no gutter there to turn.');
  } else if (key === 'Enter') {
    if (resultShown) { /* result card owns Enter */ }
    else tryRain();
  } else if (key === 'r' || key === 'R') {
    restart();
  }
});
function buildMenuSettingsOnly() {
  $('set-sound').checked = save.settings.sound;
}

$('btn-start').addEventListener('click', () => {
  ensureAudio();
  startLevel(Math.min(unlockedCount() - 1, LEVELS.length - 1));
});
$('btn-rain').addEventListener('click', tryRain);
$('btn-restart').addEventListener('click', restart);
$('btn-menu').addEventListener('click', showMenu);
$('btn-pause').addEventListener('click', () => { paused = true; $('paused').hidden = false; });
$('btn-resume').addEventListener('click', () => { paused = false; $('paused').hidden = true; });
$('btn-mute').addEventListener('click', () => {
  ensureAudio();
  save.settings.sound = !save.settings.sound;
  persist(); applyVolume(); refreshHud(); buildMenuSettingsOnly();
});
$('btn-next').addEventListener('click', () => {
  if (run.result && run.result.clear) {
    if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1);
    else showMenu();
  } else restart();
});
$('btn-replay').addEventListener('click', restart);
$('btn-result-menu').addEventListener('click', showMenu);
for (const [id, keyName] of [['set-shake', 'shake'], ['set-flash', 'flash'], ['set-sound', 'sound']]) {
  $(id).addEventListener('change', (ev) => {
    save.settings[keyName] = ev.target.checked;
    persist(); applyVolume(); if (run) refreshHud();
  });
}
$('set-volume').addEventListener('input', (ev) => {
  save.settings.volume = Number(ev.target.value);
  persist(); ensureAudio(); applyVolume();
});

// ---------- main loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!save.settings.shake && now < shakeUntil) {
    const f = (shakeUntil - now) / 320;
    ctx.translate((Math.random() - 0.5) * 7 * f, (Math.random() - 0.5) * 5 * f);
  }
  drawBackground(paused ? lastT : now);
  if (screen === 'play') drawBoard(now);
  drawParticles(paused ? 0 : dt);
  requestAnimationFrame(frame);
}

// ---------- init + test hook ----------
const levelParam = Number(params.get('level'));
if (levelParam >= 1 && levelParam <= LEVELS.length && (unlockAll || levelParam <= unlockedCount())) {
  startLevel(levelParam - 1);
} else {
  showMenu();
}
requestAnimationFrame(frame);

window.__glasshouse = {
  version: VERSION,
  get screen() { return screen; },
  get level() { return levelIndex; },
  get handsUsed() { return run ? run.handsUsed : 0; },
  get budget() { return LEVELS[levelIndex].budget; },
  get par() { return LEVELS[levelIndex].par; },
  get rained() { return !!(run && run.rained); },
  get cleared() { return !!(run && run.result && run.result.clear); },
  get animating() { return animating; },
  get cursor() { return { ...cursor }; },
  rotate: (i) => tryRotate(i),
  rain: () => tryRain(),
  restart: () => restart(),
  startLevel: (i) => startLevel(i),
  tileCenter: (i) => {
    const lay = boardLayout();
    const tile = LEVELS[levelIndex].tiles[i];
    const [x, y] = cellCenter(lay, tile.x, tile.y);
    return { x, y };
  },
};
