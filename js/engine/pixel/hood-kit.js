/**
 * MATERIALES DE LOS BARRIOS: lienzo pequeño, ruido rápido, letras, grafitis, carteles y el mural
 * Los usan las fachadas (hood-art.js) y lo que se ve en la calle y los solares (hood-props.js).
 */

import { hex, mix, hash01 } from './pixel-canvas.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);

/** Dibujo suelto en RGBA. */
export class Pic {
  constructor(w, h, data = null) { this.w = w; this.h = h; this.data = data || new Uint8ClampedArray(w * h * 4); }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return CLEAR;
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0]; this.data[i + 1] = c[1]; this.data[i + 2] = c[2];
    this.data[i + 3] = c.length > 3 ? c[3] : 255;
  }

  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
}
const CLEAR = [0, 0, 0, 0];

// El desgaste pide millones de valores por fachada: el azar sale de una tabla, no de calcularlo cada vez
const SIDE = 256;
const TABLE = new Float32Array(SIDE * SIDE);
for (let i = 0; i < TABLE.length; i++) TABLE[i] = hash01(i % SIDE, Math.floor(i / SIDE), 11);

/** Ruido suave en [0, 1]. */
export function noise(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const a = smooth(x - i);
  const b = smooth(y - j);
  const c0 = (i + seed * 37) & 255;
  const c1 = (c0 + 1) & 255;
  const r0 = ((j + seed * 91) & 255) * SIDE;
  const r1 = ((j + seed * 91 + 1) & 255) * SIDE;
  return (TABLE[r0 + c0] * (1 - a) + TABLE[r0 + c1] * a) * (1 - b) + (TABLE[r1 + c0] * (1 - a) + TABLE[r1 + c1] * a) * b;
}

// ---------------------------------------------------------------------------
// Letras
// ---------------------------------------------------------------------------

const FONT = {
  A: '01110 10001 10001 11111 10001 10001 10001',
  B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01111 10000 10000 10000 10000 10000 01111',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
  I: '111 010 010 010 010 010 111',
  K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001',
  N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110',
  F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01111 10000 10000 10011 10001 10001 01110',
  H: '10001 10001 10001 11111 10001 10001 10001',
  J: '00111 00010 00010 00010 00010 10010 01100',
  Y: '10001 10001 01010 00100 00100 00100 00100',
  V: '10001 10001 10001 10001 10001 01010 00100',
  Z: '11111 00001 00010 00100 01000 10000 11111',
  '!': '1 1 1 1 1 0 1',
  ' ': '00 00 00 00 00 00 00',
};

/** Casillas encendidas de una palabra: { w, on(x, y) }. */
function word(text) {
  const glyphs = [...text].map((c) => FONT[c].split(' '));
  const w = glyphs.reduce((n, r) => n + r[0].length + 1, -1);
  const cells = new Set();
  let x = 0;
  for (const rows of glyphs) {
    rows.forEach((l, y) => [...l].forEach((q, i) => q === '1' && cells.add(y * 1000 + x + i)));
    x += rows[0].length + 1;
  }
  return { w, on: (a, b) => a >= 0 && b >= 0 && a < w && b < 7 && cells.has(b * 1000 + a) };
}

/** Pieza grande: letras gordas con relleno de dos colores, borde, sombra, brillo y algún chorreón. */
function piece(text, [c1, c2, line, back], k) {
  const q = word(text);
  const im = new Pic(q.w * k + 12, 7 * k + 14);
  const on = (x, y) => {
    const i = Math.floor((x - 5) / k);
    return q.on(i, Math.floor((y - 5 - Math.round(Math.sin(i / 6.2) * 1.4)) / k));
  };
  const near = (x, y, r) => {
    const lim = r + (r > 1 ? 1 : 0);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.abs(i) + Math.abs(j) <= lim && on(x + i, y + j)) return true;
    return false;
  };
  const [A, B, L, K] = [c1, c2, line, back].map(hex);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const v = (y - 5) / (7 * k);
    if (on(x, y)) {
      const lit = !on(x, y - 1) || !on(x - 1, y);
      const mid = 0.5 + 0.16 * Math.sin(x / 5);
      im.set(x, y, lit && v < 0.5 ? mix(A, [255, 255, 255], 0.65) : v < mid - 0.08 ? A : v > mid + 0.08 ? B : (x + y) % 2 ? A : B);
    } else if (near(x, y, 1)) im.set(x, y, L);
    else if (near(x - 2, y - 2, 1)) im.set(x, y, mix(L, K, 0.3));
    else if (near(x, y, 4)) im.set(x, y, K);
  }
  for (let n = 0; n < q.w / 3; n++) { // chorreones
    const x = Math.floor(hash01(n, 3, text.length * 7 + k) * (im.w - 10)) + 5;
    let y = im.h - 1;
    while (y > 0 && !im.get(x, y)[3]) y--;
    const l = 2 + hash01(n, 5, 9) * 5;
    for (let i = 1; i < l; i++) im.set(x, y + i, K);
  }
  return im;
}

/** Firma rápida de rotulador. */
function tag(text, color, k) {
  const q = word(text);
  const im = new Pic(q.w * k + 10, 7 * k + 8);
  const c = hex(color);
  for (let y = 0; y < 7 * k; y++) for (let x = 0; x < q.w * k; x++) if (q.on(Math.floor(x / k), Math.floor(y / k))) im.set(x + 2 + Math.round((7 * k - y) * 0.28), y + 1, c);
  for (let x = 0; x < q.w * k + 4; x++) im.set(x + 1, 7 * k + 3 + Math.round(Math.sin(x / 4)), c);
  return im;
}

/** Cartel rectangular con letras. */
function sign(text, bg, fg) {
  const q = word(text);
  const im = new Pic(q.w + 6, 13);
  im.rect(0, 0, im.w, im.h, hex(fg));
  im.rect(1, 1, im.w - 2, im.h - 2, hex(bg));
  for (let y = 0; y < 7; y++) for (let x = 0; x < q.w; x++) if (q.on(x, y)) im.set(x + 3, y + 3, hex(fg));
  return im;
}

/** Gasta un grafiti: menos color y mordiscos por donde asoma la pared. */
function worn(im, k, bite, seed) {
  const o = new Pic(im.w, im.h);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const c = im.get(x, y);
    if (!c[3] || noise(x / 5, y / 4, seed) < 0.2 + bite) continue;
    const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    const w = l > 225 ? 0.9 : 1;
    o.set(x, y, [(c[0] + (l - c[0]) * k) * w, (c[1] + (l - c[1]) * k) * w, (c[2] + (l - c[2]) * k) * w, 255]);
  }
  return o;
}

const SPRAY = {
  KRAK: ['#ffd23f', '#ff6b35', '#2b1d3a', '#f4f1e6'],
  'ZAS!': ['#7ef0d0', '#2a9df4', '#1c1b3a', '#ffffff'],
  ZAS: ['#7ef0d0', '#2a9df4', '#1c1b3a', '#ffffff'],
  RUMBA: ['#ff9ad5', '#8a4fe0', '#24143f', '#ffe9fb'],
  ISO: ['#ff9ad5', '#8a4fe0', '#24143f', '#ffe9fb'],
  OLA: ['#d8f06a', '#3fae5a', '#16301f', '#f5ffe0'],
};
const made = new Map();
const once = (key, draw) => { if (!made.has(key)) made.set(key, draw()); return made.get(key); };

/** Grafiti de un barrio; `old` si lleva años a la intemperie. */
export const graffiti = (text, k, old = false) => once(`g${text}${k}${old}`, () => worn(piece(text, SPRAY[text], k), old ? 0.45 : 0.16, old ? 0 : -0.1, text.length + k));
export const scribble = (text, color, k = 1) => once(`t${text}${color}${k}`, () => tag(text, color, k));
export const SIGNS = {
  sale: () => once('sale', () => sign('SE VENDE', '#f6f0dc', '#b02a30')),
  shut: () => once('shut', () => sign('CERRADO', '#f6f0dc', '#2b3044')),
  let: () => once('let', () => sign('SE ALQUILA', '#ffe27a', '#2b3044')),
};

/** Mural de los vecinos: sol, colinas y flores. */
export const mural = (w, h) => once(`m${w}.${h}`, () => {
  const im = new Pic(w, h);
  const P = ['#ffd75e', '#ff9d5c', '#58c4dd', '#2f8f83', '#f46a7c', '#fff3d6', '#3d5aa8'].map(hex);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [dx, dy] = [x - w * 0.3, y - h * 0.48];
    const d = Math.hypot(dx, dy);
    let c = Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 9) % 2 ? P[2] : mix(P[2], P[5], 0.35);
    if (d < h * 0.3) c = P[0]; else if (d < h * 0.36) c = P[1];
    if (y > h * (0.66 + 0.09 * Math.sin(x / 7))) c = P[3];
    if (y > h * (0.82 + 0.07 * Math.sin(x / 5 + 2))) c = P[6];
    im.set(x, y, c);
  }
  const flower = (fx, fy, r, c) => {
    const [x, y] = [Math.round(w * fx), Math.round(h * fy)];
    for (let j = y; j < h; j++) im.set(x, j, hex('#1f5f4a'));
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.hypot(i, j) <= r + 0.3) im.set(x + i, y + j, Math.hypot(i, j) < 1.3 ? P[0] : c);
  };
  flower(0.66, 0.42, 4, P[4]);
  flower(0.82, 0.58, 3, P[5]);
  flower(0.53, 0.64, 3, P[1]);
  flower(0.93, 0.36, 3, P[4]);
  return im;
});
