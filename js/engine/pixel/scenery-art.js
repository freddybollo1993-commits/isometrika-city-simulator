/**
 * ELEMENTOS SUELTOS DEL PAISAJE (los que no son árboles)
 * Palmeras, troncos, rocas, matas de flores, tocones, barcas, sombrillas, juncos, estanques y, en el mar,
 * escollos y boyas. Se dibujan en píxeles reales sobre plantillas, como trees-hd.js, con medidas para S = 4.
 */

import { hex, mix, shade, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { stencil, createDiorama } from './diorama-kit.js';

const W = 116;
const H = 92;
const BASE = H - 4;
const CX = W >> 1;
const ROCK = hex('#8f97a5');
const BARK = hex('#7d5636');
const SNOW = hex('#eef4fb');
const FOAM = [240, 249, 255, 210];
const PETALS = ['#d9574b', '#f0c552', '#b393d8', '#faf3e2', '#ec94b6'].map(hex);

/** Roca con caras: una luz plana arriba, sombra abajo a la derecha y alguna grieta. */
function boulder(g, cx, cy, rx, ry, seed, color = ROCK) {
  const t = toneRamp(color);
  for (let y = -ry; y <= 3; y++) {
    for (let x = -rx; x <= rx; x++) {
      const bump = 1 + (hash01(Math.round(Math.atan2(y, x) * 3), 0, seed) - 0.5) * 0.24;
      if ((x / rx) ** 2 + (y / ry) ** 2 > bump || (y > 0 && Math.abs(x) > rx * (0.95 - y * 0.12))) continue;
      const lit = -x / rx * 0.8 - y / ry * 1.3;
      g.set(cx + x, cy + y, t[lit > 1.05 ? 4 : lit > 0.45 ? 3 : lit > -0.25 ? 2 : lit > -0.7 ? 1 : 0]);
    }
  }
  g.line(cx + (rx >> 2), cy - ry + 3, cx + (rx >> 1), cy - (ry >> 2), t[1]);
}

function grassTuft(g, x, y, seed, color = hex('#4f9a45')) {
  const t = toneRamp(color);
  for (let k = 0; k < 5; k++) {
    const lean = (hash01(seed, k, 31) - 0.5) * 7;
    const h = 4 + Math.floor(hash01(seed, k, 32) * 5);
    g.line(x + k - 2, y, x + k - 2 + lean, y - h, t[1 + (k % 3)]);
  }
}

function palm(g, look, seed, v) {
  const lean = [16, -13, 9][v];
  const tall = [62, 54, 46][v];
  const bark = toneRamp(hex('#a57c4f'));
  const topX = CX + lean;
  const topY = BASE - tall;
  for (let i = 0; i <= tall; i++) {
    const k = i / tall;
    const x = Math.round(CX + lean * k ** 1.7);
    const half = i < 5 ? 4 : k < 0.5 ? 3 : 2;
    const ring = i % 5 === 0;
    for (let q = -half; q <= half; q++) g.set(x + q, BASE - i, ring ? bark[0] : bark[q < -half * 0.3 ? 3 : q > half * 0.4 ? 1 : 2]);
  }
  const leaf = toneRamp(mix(hex('#4b9e48'), hex('#a9a04a'), (look.tint || 0) * 0.35));
  // hojas: arcos que caen, con foliolos a ambos lados del nervio
  const fronds = [[-0.35, -0.9, 25], [0.4, -0.85, 26], [-1, 0.05, 37], [1, 0, 38], [-0.8, -0.5, 32], [0.82, -0.45, 33], [-0.78, 0.8, 32], [0.8, 0.85, 33], [0.08, 1.1, 22]];
  fronds.forEach(([dx, dy, len], n) => {
    const r = len * (0.92 + hash01(seed, n, 33) * 0.16);
    for (let i = 0; i <= r; i++) {
      const k = i / r;
      const x = topX + dx * i;
      const y = topY - Math.sin(k * 2.1) * 13 * (1 - dy * 0.45) + k * k * 24 * (0.8 + dy * 0.35);
      const w = Math.round(7 * Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.14)));
      for (let q = -1; q <= w; q++) {
        if ((i + q) % 3 === 2 && q > 1) continue; // huecos entre foliolos
        g.set(x - dx * q * 0.4, y + q, leaf[q <= 0 ? 4 : q < w * 0.5 ? (dy > 0.3 ? 2 : 3) : 1]);
      }
    }
  });
  for (const [x, y] of [[-3, 3], [2, 4], [0, 6]]) g.oval(topX + x, topY + y, 2.6, 2.6, hex('#7b4a26'));
}

function log(g, seed, wet = false, v = 0) {
  const len = [44, 34, 52][v];
  const x0 = CX - (len >> 1) - 2;
  const y0 = BASE + 7 - (len >> 1);
  const c = wet ? hex('#b9aa94') : BARK;
  const t = toneRamp(c);
  // tronco tumbado siguiendo la diagonal de la casilla
  for (let i = 0; i < len; i++) {
    const x = x0 + i;
    const y = y0 + (i >> 1);
    for (let q = 0; q < 10; q++) g.set(x, y - 5 + q, t[q < 2 ? 4 : q < 4 ? 3 : q < 7 ? 2 : 1]);
    if (hash01(i >> 2, 1, seed) < 0.3) g.set(x, y - 1 + (i % 4), t[0]);
  }
  g.oval(x0 + len, BASE + 1, 4, 5.4, hex(wet ? '#d9cdb8' : '#d6a86c'));
  g.ring(x0 + len, BASE + 1, 2, hex(wet ? '#a89a84' : '#a87842'));
  // ramas: a cada tronco le quedan en un sitio distinto
  for (const [at, dx, dy] of [[[0.36, -5, -11]], [[0.7, 6, -9]], [[0.25, -7, -8], [0.62, 3, -13]]][v]) {
    const bx = x0 + Math.round(len * at);
    const by = y0 + Math.round((len * at) / 2) - 3;
    g.line(bx, by, bx + dx, by + dy, t[2], 3);
    g.line(bx + dx, by + dy, bx + dx + 4, by + dy - 5, t[2], 1);
  }
  if (!wet) {
    const moss = toneRamp(hex('#6aa544'));
    for (let i = 4; i < len * 0.6; i++) if (hash01(i >> 1, 2, seed) < 0.75) g.rect(x0 + i, y0 - 5 + (i >> 1), 1, 2 + (i % 3), moss[3 - (i % 2)]);
    if (v !== 1) for (const k of [0.72, 0.84]) { const [x, y] = [x0 + Math.round(len * k), y0 + Math.round((len * k) / 2)]; g.rect(x, y - 9, 2, 4, hex('#f3e6cf')); g.oval(x + 1, y - 10, 3, 2, hex('#d8523f')); }
  }
}

function stump(g, seed, v = 0) {
  const t = toneRamp(BARK);
  const tall = [10, 6, 14][v];
  for (let q = -9; q <= 9; q++) {
    const y = Math.round(Math.sqrt(1 - (q / 9.5) ** 2) * 4);
    for (let j = -tall; j <= y; j++) g.set(CX + q, BASE - 5 + j, t[q < -3 ? 3 : q > 4 ? 1 : (q + j) % 4 === 0 ? 1 : 2]);
  }
  g.oval(CX, BASE - 5 - tall, 9, 4.4, hex('#dcb078'));
  g.ring(CX, BASE - 5 - tall, 3, hex('#b98548'));
  if (v === 1) { g.line(CX + 2, BASE - 12, CX + 12, BASE - 30, hex('#8a5f36'), 2); g.rect(CX, BASE - 14, 7, 5, hex('#aeb7c4')); } // el hacha clavada
  if (v === 2) { g.line(CX - 4, BASE - 18, CX - 9, BASE - 27, hex('#5f9a48')); g.oval(CX - 9, BASE - 28, 3, 2, hex('#6fae55')); } // un brote nuevo
  g.rect(CX - 13, BASE - 3, 5, 3, t[2]);
  g.rect(CX + 8, BASE - 2, 6, 3, t[1]);
  for (const [x, y, r] of [[[15, 0, 3], [-15, 2, 4], [20, 3, 2]], [], [[-14, 3, 3], [-19, 1, 2]]][v]) {
    g.rect(CX + x, BASE + y - 5, 2, 5, hex('#f3e6cf'));
    g.oval(CX + x + 1, BASE + y - 6, r, r * 0.7, hex('#d8523f'));
    g.set(CX + x, BASE + y - 7, hex('#fff4e6'));
  }
  grassTuft(g, CX - 9, BASE + 3, seed);
}

/** Árbol quemado: tronco negro partido, muñones y brasas apagadas al pie. */
function snag(g, seed, v) {
  for (let j = -6; j <= 6; j++) for (let i = -23; i <= 23; i++) { // cerco de ceniza
    const d = Math.hypot(i / 23, j / 6) + (hash01((i + 64) >> 2, j + 9, seed) - 0.5) * 0.5;
    if (d < 1) g.set(CX + i, BASE - 2 + j, hex(d < 0.55 ? '#4a4648' : '#6b6562'));
  }
  const t = toneRamp(hex('#5d5350'));
  const tall = [48, 36, 56][v];
  const lean = [3, -5, 1][v];
  for (let i = 0; i <= tall; i++) {
    const k = i / tall;
    const half = 5.5 * (1 - k * 0.62) + (i < 4 ? 2 : 0);
    const x = CX + lean * k * k * 2;
    for (let q = -Math.round(half); q <= half; q++) {
      if (i > tall - 6 && hash01(q, seed, 71) * 6 < i - (tall - 6)) continue; // punta astillada
      const crack = (q + (i >> 2) * 3 + 40) % 5 === 0;
      g.set(x + q, BASE - 3 - i, t[crack ? 0 : q < -half * 0.4 ? 3 : q > half * 0.35 ? 1 : 2]);
    }
  }
  for (const [at, dx, dy] of [[[0.5, -14, -12], [0.68, 12, -10], [0.85, -7, -9]], [[0.6, 13, -11]], [[0.42, 15, -9], [0.6, -13, -14], [0.8, 9, -10]]][v]) {
    const [x, y] = [CX + lean * at * at * 2, BASE - 3 - tall * at];
    g.line(x, y, x + dx, y + dy, t[2], 3);
    g.line(x + dx, y + dy, x + dx * 1.35, y + dy * 1.7, t[1], 1);
  }
  for (let k = 0; k < 16; k++) { // ceniza y rescoldos
    const [x, y] = [CX + (hash01(k, seed, 72) - 0.5) * 42, BASE - 3 + (hash01(k, seed, 73) - 0.4) * 9];
    g.rect(Math.round(x), Math.round(y), 2 + (k % 3), 1, k % 5 === 0 ? hex('#c8642c') : t[k % 3]);
  }
}

/** Lo que deja un huracán en la arena: cajas, un barril, un trozo de casco y redes. */
function wreck(g, seed, v) {
  const wood = toneRamp(hex('#a9744a'));
  const old = toneRamp(hex('#8c7f70'));
  // costillas de una barca partida
  if (v === 1) { // un mástil roto con su vela
    for (let i = 0; i < 40; i++) g.rect(CX - 24 + (i >> 3), BASE - 8 - i, 4, 1, wood[i % 13 === 0 ? 0 : 2]);
    for (let j = 0; j < 22; j++) for (let i = 0; i < 20 - j * 0.6 - (j % 5 === 0 ? 3 : 0); i++) g.set(CX - 15 + i + (j >> 3), BASE - 45 + j + (i >> 2), hex(j % 8 < 3 ? '#c9503c' : i > 12 ? '#cfd3d8' : '#f3f1ea'));
  } else for (let k = 0; k < 3; k++) {
    const x = CX - 38 + k * 13;
    const h = (v ? [15, 27, 20] : [24, 19, 13])[k];
    for (let i = 0; i < h; i++) { const q = Math.round(x + Math.sin(i / 8) * 4); g.rect(q, BASE - 8 - i + (k >> 1), 5, 1, old[2]); g.set(q, BASE - 8 - i + (k >> 1), old[4]); g.set(q + 4, BASE - 8 - i + (k >> 1), old[0]); }
  }
  for (let i = 0; i < 44; i++) for (let j = 0; j < 7; j++) g.set(CX - 42 + i, BASE - 8 + (i >> 3) + j, (j === 3 || (i + j * 5) % 17 === 0) ? old[0] : old[j < 2 ? 3 : 2]);
  // caja con zuncho
  const crate = (x, y, s) => {
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const edge = i < 2 || j < 2 || i > s - 3 || j > s - 3;
      g.set(x + i, y - s + j, edge ? wood[3] : Math.abs(i - j) < 2 ? wood[3] : wood[(i + j) % 6 === 0 ? 0 : 1]);
    }
    for (let i = 0; i < s; i++) for (let k = 0; k < 5; k++) g.set(x + i + k, y - s - 1 - (k >> 1) - (k & 1), wood[4]);
    for (let j = 0; j < s; j++) for (let k = 0; k < 5; k++) g.set(x + s + k, y - s + j - (k >> 1), wood[1]);
  };
  if (v === 2) { crate(CX + 14, BASE - 1, 13); crate(CX - 2, BASE - 10, 11); } else crate(CX + 6, BASE - 2, 17);
  if (v === 0) crate(CX + 13, BASE - 21, 12);
  // barril tumbado
  const red = toneRamp(hex(['#c9503c', '#3b7fc0', '#d59b2e'][v]));
  for (let j = -7; j <= 7; j++) for (let i = 0; i < 20; i++) if (Math.abs(j) < 7.5 - (i < 2 || i > 17 ? 1 : 0)) g.set(CX - 14 + i, BASE + j - 4, i === 5 || i === 14 ? hex('#3b4252') : red[j < -4 ? 4 : j < -1 ? 3 : j < 4 ? 2 : 1]);
  g.oval(CX + 6, BASE - 4, 3, 7, red[1]);
  // red y flotadores
  for (let i = 0; i < 22; i++) for (let j = 0; j < 8; j++) if ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0) if ((i - 11) ** 2 / 121 + (j - 4) ** 2 / 16 < 1) g.set(CX + 28 + i, BASE - 8 + j, hex('#4f8a7a'));
  for (const [x, y] of [[30, -6], [40, -2], [47, -5]]) { g.oval(CX + x, BASE + y, 3, 3, hex('#f08a3c')); g.set(CX + x - 1, BASE + y - 1, hex('#ffd9b0')); }
}

function rocks(g, look, seed, v, beach) {
  const c = beach ? hex('#a39a8c') : ROCK;
  if (v === 0) { boulder(g, CX - 6, BASE - 4, 19, 17, seed, c); boulder(g, CX + 16, BASE, 10, 9, seed + 1, c); boulder(g, CX - 24, BASE + 1, 6, 5, seed + 2, c); }
  else if (v === 1) { boulder(g, CX + 5, BASE - 6, 14, 22, seed, c); boulder(g, CX - 12, BASE - 1, 13, 10, seed + 1, c); }
  else { boulder(g, CX - 13, BASE - 5, 11, 9, seed, c); boulder(g, CX + 5, BASE - 7, 10, 8, seed + 1, c); boulder(g, CX + 13, BASE + 1, 14, 10, seed + 2, c); }
  if (beach) {
    // la franja que moja el mar, más oscura
    for (let x = 0; x < W; x++) for (let y = BASE - 5 + (x % 3 === 0 ? 1 : 0); y < H; y++) if (g.cells[y * W + x]) g.set(x, y, mix(shade(g.cells[y * W + x], 0.62), hex('#3f6f86'), 0.35));
  }
  if (!beach && look.cover > 0.3) {
    const moss = hex('#7fae4c');
    for (let x = CX - 20; x < CX + 20; x++) for (let y = BASE - 28; y < BASE; y++) if (g.cells[y * W + x] && !g.cells[(y - 3) * W + x] && hash01(x >> 2, 3, seed) < 0.45) g.set(x, y, moss);
    grassTuft(g, CX - 24, BASE + 3, seed);
    grassTuft(g, CX + 24, BASE + 3, seed + 4);
  }
}

function flowers(g, look, seed, v) {
  const stem = toneRamp(mix(hex('#4c9646'), hex('#8f9a48'), (look.tint || 0) * 0.7));
  // cojín de follaje del que salen las flores
  for (let k = 0; k < 11; k++) {
    const a = hash01(seed, k, 47) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed, k, 48));
    const x = CX + Math.cos(a) * d * 26;
    const y = BASE - 8 + Math.sin(a) * d * 9;
    g.oval(x, y, 7, 4, stem[1]);
    g.oval(x - 1, y - 2, 5, 3, stem[2]);
    g.rect(x - 3, y - 4, 3, 1, stem[3]);
  }
  const alive = look.cover > 0.4 && !(look.snow > 0.3);
  const color = PETALS[Math.floor(hash01(seed, 0, 34) * PETALS.length)];
  const other = PETALS[(Math.floor(hash01(seed, 0, 34) * PETALS.length) + 1 + v) % PETALS.length];
  for (let k = 0; k < 18; k++) {
    const a = hash01(seed, k, 35) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed, k, 36));
    const x = Math.round(CX + Math.cos(a) * d * 30);
    const y = Math.round(BASE - 10 + Math.sin(a) * d * 11 + (k / 18) * 3);
    const h = 5 + Math.floor(hash01(seed, k, 37) * 7);
    g.line(x, y, x + (k % 3) - 1, y - h, stem[1 + (k % 2)]);
    g.set(x - 1, y - 2, stem[3]);
    g.set(x + 1, y - 3, stem[2]);
    if (!alive) continue;
    const c = k % 4 === 0 ? other : color;
    const fx = x + (k % 3) - 1;
    g.rect(fx - 1, y - h - 2, 4, 3, c);
    g.set(fx - 1, y - h - 2, shade(c, 1.15));
    g.set(fx + 1, y - h, shade(c, 0.78));
    g.set(fx, y - h - 1, hex('#f6b73c'));
  }
}

function boat(g, seed, v) {
  const c = hex(['#d9483b', '#2f7fb5', '#e9b23a'][v]);
  const t = toneRamp(c);
  const wood = toneRamp(hex('#c39158'));
  // casco visto de tres cuartos, tumbado sobre la arena
  for (let i = -36; i <= 36; i++) {
    const k = i / 36;
    const half = Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 2.4)) * 11;
    const y = BASE - 16 + Math.round(i * 0.36) - Math.round(k * k * 3);
    for (let q = Math.round(-half); q <= Math.round(half) + 9 * Math.sqrt(Math.max(0, 1 - k * k)); q++) {
      const rim = q <= Math.round(-half) + 1 || Math.abs(q - Math.round(half)) < 1.2;
      const inside = q < half - 1;
      g.set(CX + i, y + q, rim ? hex('#f4efe4') : inside ? wood[q < 0 ? 1 : 2] : q < half + 4 ? t[3] : q < half + 6 ? hex('#f4efe4') : t[1]);
    }
  }
  for (const i of [-14, 2, 17]) for (let q = -8; q <= 8; q++) g.rect(CX + i, BASE - 16 + Math.round(i * 0.36) + q, 4, 1, wood[4]);
  g.line(CX - 22, BASE - 26, CX + 20, BASE - 6, hex('#8a5f36'), 2); // remo
  g.oval(CX + 23, BASE - 4, 5, 2.4, hex('#a8784a'));
}

function parasol(g, seed, v) {
  const c = hex(['#e5484d', '#2f86c9', '#f0a02e'][v]);
  // toalla
  for (let i = 0; i < 26; i++) for (let q = 0; q < 14; q++) g.set(CX - 4 + i + (q >> 0) - 7, BASE - 9 + (i >> 1) - (q >> 1) + 2, q % 4 < 2 ? shade(c, 1.1) : hex('#fdf6ec'));
  g.line(CX - 14, BASE - 4, CX - 10, BASE - 44, hex('#e8e3da'), 2);
  const top = BASE - 52;
  for (let x = -27; x <= 27; x++) {
    const up = Math.sqrt(Math.max(0, 1 - (x / 28) ** 2)) * 17;
    const scallop = Math.abs(((x + 27) % 9) - 4.5) * 0.7;
    for (let y = -Math.round(up); y <= 3 - scallop + (1 - (x / 27) ** 2) * 3; y++) {
      const wedge = Math.floor(((x / (6 + (y + 17) * 1.15)) + 8) * 1.0) % 2 === 0;
      const base = wedge ? c : hex('#fbf4e8');
      g.set(CX - 9 + x, top + 17 + y, shade(base, x < -10 ? 1.1 : x > 11 ? 0.82 : 1));
    }
  }
  g.rect(CX - 10, top - 3, 3, 4, hex('#e8e3da'));
  g.oval(CX + 20, BASE - 1, 5, 5, hex('#fbf4e8')); // pelota
  g.rect(CX + 18, BASE - 6, 3, 9, c);
}

function reeds(g, look, seed) {
  const t = toneRamp(mix(hex('#6f9c46'), hex('#b69a52'), Math.min(1, (look.tint || 0) + (look.snow || 0))));
  for (let j = -6; j <= 6; j++) for (let i = -30; i <= 30; i++) if ((i / 30) ** 2 + (j / 6) ** 2 < 0.85 + hash01(i >> 2, j, seed) * 0.3) g.set(CX + i, BASE - 6 + j, hash01(i >> 1, j, seed + 1) < 0.25 ? hex('#5f7f8c') : hex('#5c6b42')); // suelo encharcado
  for (let k = 0; k < 46; k++) {
    const a = hash01(seed, k, 38) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed, k, 39));
    const x = Math.round(CX + Math.cos(a) * d * 27);
    const y = Math.round(BASE - 9 + Math.sin(a) * d * 9);
    const h = (k % 2 ? 8 : 14) + Math.floor(hash01(seed, k, 40) * 12 * (1.2 - d));
    const lean = (hash01(seed, k, 41) - 0.5) * 9 + Math.cos(a) * d * 9;
    g.line(x, y, x + lean * 0.4, y - h * 0.6, t[1 + (k % 3)], 2);
    g.line(x + lean * 0.4, y - h * 0.6, x + lean, y - h, t[2 + (k % 3)]);
    if (k % 6 === 0) { g.rect(x + lean - 1, y - h - 6, 3, 7, hex('#7a4a28')); g.rect(x + lean, y - h - 8, 1, 2, t[3]); }
  }
}

function buoy(g, v) {
  const c = hex(['#e0453a', '#2f9e63', '#e8b62f'][v]);
  g.oval(CX, BASE - 8, 13, 6, shade(c, 0.85));
  for (let y = 0; y < 22; y++) {
    const half = Math.round(9 - y * 0.32);
    for (let q = -half; q <= half; q++) g.set(CX + q, BASE - 10 - y, shade(y > 8 && y < 14 ? hex('#f7f2e8') : c, q < -half * 0.3 ? 1.15 : q > half * 0.4 ? 0.75 : 1));
  }
  g.rect(CX - 1, BASE - 40, 2, 9, hex('#4a5364'));
  g.oval(CX, BASE - 42, 3, 3, hex('#ffe08a'));
}

/** Estanque de la casilla: orilla de piedras, agua con brillo y nenúfares (hielo en invierno). */
function pond(ground, look, seed) {
  const ice = look.snow > 0.5;
  ground.floor(0, 1, 0, 1, 0, (u, v, z, x, y) => {
    const a = Math.atan2(v - 0.5, u - 0.5);
    const r = Math.hypot(u - 0.5, v - 0.5) / (0.4 + Math.sin(a * 3 + seed) * 0.035 + Math.sin(a * 5 + seed * 2) * 0.02);
    if (r > 1.13) return null;
    if (r > 1) return hash01(Math.floor(a * 7), 1, seed) < 0.55 ? shade(ROCK, 0.85 + hash01(x >> 1, y >> 1, seed) * 0.3) : hex('#8f8a5c');
    if (r > 0.86 && u + v < 1) return hex('#3f5a5c'); // talud en sombra: el agua queda hundida
    if (ice) return mix(hex('#cfe6f3'), SNOW, hash01(x >> 2, y >> 1, seed) < 0.3 ? 0.8 : 0.2);
    const c = mix(hex('#467f96'), hex('#7fb0b8'), r > 0.82 ? 0.85 : r > 0.55 ? 0.45 : 0.1);
    return (y % 5 === 0 && hash01(x >> 3, y, seed + 2) < 0.3) ? mix(c, SNOW, 0.45) : c;
  });
}

/** Aro de espuma alrededor de lo que asoma del mar. */
function foam(ground, x, y, rx, seed) {
  const S = ground.S;
  const R = Math.max(3, Math.round(rx * S / 4));
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i / R, j / (R / 2));
      const edge = 0.82 + hash01(Math.round(Math.atan2(j * 2, i) * 4), 0, seed) * 0.2;
      const swell = Math.sin(Math.atan2(j * 2, i) * 2 + 0.6 + seed); // la ola rompe por dos lados, no en anillo
      if (j < 0 && swell < 0.5) continue;
      if (d < edge && d > edge - 0.1 - Math.max(0, swell) * 0.2) ground.setPhys(Math.round(x * S + i), Math.round(y * S + j), FOAM);
    }
  }
}

const FLIPS = new Set(['log', 'snag', 'driftwood', 'stump', 'rocks', 'searock', 'palm', 'flowers', 'reeds']); // también se dibujan en espejo

/** Dibuja `name` con los pies en el punto lógico (x, y). `v` (0–2) elige la forma. */
export function drawScenery(ground, body, x, y, name, seed, v, look) {
  const S = body.S;
  const dio = createDiorama(ground, body);
  const g = stencil(W, H);
  g.soft = name === 'flowers' || name === 'reeds' ? 0.4 : 0.1; // las matas llevan el contorno más suave
  g.plain = S < 4 && g.soft > 0.3;
  if (name === 'pond') {
    pond(ground, look, seed);
    if (look.snow > 0.5) return;
    for (const [dx, dy] of [[-14, -6], [8, 4], [-2, 9]]) {
      g.oval(CX + dx, BASE - 12 + dy, 5, 2.6, hex('#5da34a'));
      if (dx < 0) { g.rect(CX + dx, BASE - 15 + dy, 3, 2, hex('#f6a6c9')); g.set(CX + dx + 1, BASE - 16 + dy, hex('#fff1f7')); }
    }
    for (const [dx, dy] of [[-40, 0], [-36, 3], [37, -2]]) grassTuft(g, CX + dx, BASE - 9 + dy, seed + dx, hex('#6f9c46'));
    dio.stamp(g, x, y + 3, false, S / 4);
    return;
  }
  if (name === 'palm') palm(g, look, seed, v);
  else if (name === 'log') log(g, seed, false, v);
  else if (name === 'driftwood') log(g, seed, true, v);
  else if (name === 'stump') stump(g, seed, v);
  else if (name === 'snag') snag(g, seed, v);
  else if (name === 'wreck') wreck(g, seed, v);
  else if (name === 'rocks') rocks(g, look, seed, v, false);
  else if (name === 'searock') rocks(g, look, seed, v, true);
  else if (name === 'flowers') { g.soft = 0.38; flowers(g, look, seed, v); } // contorno suave: a lo lejos se enmarañaba
  else if (name === 'boat') boat(g, seed, v);
  else if (name === 'parasol') parasol(g, seed, v);
  else if (name === 'reeds') reeds(g, look, seed);
  else if (name === 'buoy') buoy(g, v);

  if (look.snow > 0.05 && name !== 'flowers' && name !== 'reeds') {
    for (let i = 0; i < W; i++) {
      for (let j = 1; j < H; j++) {
        if (!g.cells[j * W + i] || g.cells[(j - 1) * W + i]) continue;
        if (hash01(i >> 1, j >> 1, seed + 5) < look.snow) { g.set(i, j, SNOW); g.set(i, j + 1, SNOW); }
      }
    }
  }

  if (name === 'searock' || name === 'buoy') foam(ground, x, y + (name === 'buoy' ? -2 : 0), name === 'buoy' ? 19 : 36, seed);
  else {
    const rx = ({ palm: 26, log: 24, driftwood: 24, stump: 14, snag: 17, wreck: 42, rocks: 25, boat: 38, parasol: 26 }[name] || 0) * (S / 4);
    for (let j = -rx / 2; j <= rx / 2; j++) {
      for (let i = -rx; i <= rx; i++) {
        if ((i / rx) ** 2 + (j / (rx / 2)) ** 2 <= 1) ground.setPhys(Math.round(x * S + i + rx * 0.2), Math.round(y * S + j), [27, 32, 56, 62]);
      }
    }
  }
  dio.stamp(g, x, y + 2, FLIPS.has(name) && hash01(seed, 9, 49) < 0.5, S / 4);
}
