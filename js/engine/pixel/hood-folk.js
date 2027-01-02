/**
 * GENTE DE LOS BARRIOS: lo que se añade a una figura de people-art.js para hacer un ladrón de tebeo o un vecino que pinta
 * Reciben y devuelven { data, w, h, ox, oy, S } a densidad 4, con (ox, oy) su apoyo en píxeles de mundo.
 */

import { hex, shade, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';

/** Lienzo más grande con la figura en (x0, y0). */
function grow(e, w, h, x0, y0) {
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) data.set([c[0], c[1], c[2], c[3] === undefined ? 255 : c[3]], (y * w + x) * 4); };
  return { set, out: { data, w, h, ox: e.ox + x0 / e.S, oy: e.oy + y0 / e.S, S: e.S } };
}
const pixel = (e, x, y) => e.data.subarray((y * e.w + x) * 4, (y * e.w + x) * 4 + 4);

/** Gorro rojo oscuro calado, antifaz, camiseta a rayas y saco al hombro. */
export function asThief(e, sack, back) {
  const [X0, Y0] = [18, 14];
  const { set, out } = grow(e, 64, 60, X0, Y0);
  let top = 0;
  while (top < e.h && !Array.from({ length: e.w }, (_, x) => pixel(e, x, top)[3]).includes(255)) top++;
  const bag = () => {
    const c = toneRamp(hex('#c9a36a'));
    const ink = hex('#4d3524');
    const [cx, cy] = [21, Y0 + top + 16];
    for (let y = -12; y <= 11; y++) for (let x = -11; x <= 11; x++) {
      const q = Math.hypot(x / (y < 0 ? 10 : 11), y / (y < 0 ? 12 : 10.5));
      if (q <= 1) set(cx + x, cy + y, q > 0.87 ? ink : c[Math.max(0, Math.min(4, Math.round(2.5 - x * 0.09 - y * 0.12 + (hash01((x + 12) >> 1, (y + 12) >> 1, 3) - 0.5) * 0.6)))]);
    }
    for (let k = 0; k < 8; k++) for (let j = 0; j < 4; j++) set(cx + 4 + k, cy - 9 + Math.round(k * 0.4) + j, j === 0 || j === 3 ? ink : c[3]);
  };
  if (sack && !back) bag();
  for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) {
    const p = pixel(e, x, y);
    if (!p[3]) continue;
    const r = y - top;
    const l = (p[0] * 0.3 + p[1] * 0.5 + p[2] * 0.2) / 255;
    let c = p;
    if (p[3] === 255) {
      if (r <= 6 && l > 0.16) c = r >= 5 ? [150 + l * 40, 44 + l * 20, 40 + l * 20] : [34 + l * 46, 38 + l * 48, 54 + l * 58]; // gorro con su vuelta
      else if ((r === 7 || r === 8) && l > 0.1) c = [26, 28, 40]; // antifaz
      else if (r >= 12 && r < 23 && l > 0.62 && Math.abs(p[0] - p[2]) < 34 && (r >> 1) % 2) c = [44, 50, 74]; // rayas
    }
    set(x + X0, y + Y0, c);
  }
  if (!back) for (const x of [17, 21]) if (pixel(e, x, top + 8)[3] === 255) for (const j of [7, 8]) set(x + X0, top + j + Y0, [255, 255, 255]);
  if (sack && back) bag();
  return out;
}

const PAINT = ['#58c4dd', '#ffd75e', '#f2557a'];
/** Vecino con un rodillo en alto. */
export function asPainter(e, seed) {
  const { set, out } = grow(e, 60, 74, 8, 28);
  for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) { const p = pixel(e, x, y); if (p[3]) set(x + 8, y + 28, p); }
  for (let k = 0; k < 9; k++) { set(36 + Math.round(k * 0.3), 42 - k, hex('#8a6436')); set(37 + Math.round(k * 0.3), 42 - k, hex('#b98a4e')); }
  const c = hex(PAINT[seed % PAINT.length]);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 6; j++) set(33 + i, 25 + (i >> 1) + j, i === 0 || i === 13 || j === 0 || j === 5 ? hex('#2b3044') : j === 1 ? shade(c, 1.3) : c);
  return out;
}
