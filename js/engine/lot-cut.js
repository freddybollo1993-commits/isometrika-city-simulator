/**
 * COCHES DETRÁS DE LAS COSAS DE SU PARCELA
 * Un coche dentro de una parcela va en un sprite por encima de la imagen del edificio. Con la profundidad de cada
 * píxel de esa imagen (`life.dep`, life-kit.js) se sabe qué tiene delante —contenedores, silos, árboles, vallas— y
 * se le quita esa parte, igual que a los vecinos (city-life.js).
 */

import { nearMap } from './pixel/life-kit.js';

const HALF = 0.14; // casillas entre el eje del coche y su costado: lo que está más cerca que eso, le tapa

/**
 * Imagen del coche sin lo que queda tapado, o null si se ve entero.
 * @param {{data:Uint8ClampedArray, w:number, h:number}} px imagen del coche; `ox`, `oy` y `S`, su punto de apoyo y su densidad
 * @param {{X:number, Y:number, dir:number}} at punto de apoyo desde el origen de la parcela, en píxeles lógicos, y sentido
 * @param {object} life datos de la parcela
 */
export function cutByLot({ px, ox, oy, S }, { X, Y, dir }, life) {
  if (!life.dep) return null;
  const q = life.S / S;
  const x0 = (X - ox + life.ox) * life.S;
  const y0 = (Y - oy + life.oy) * life.S;
  const [x1, y1] = [x0 + px.w * q, y0 + px.h * q];
  if (x1 < 0 || y1 < 0 || x0 >= life.pw || y0 >= life.ph) return null;
  // a lo largo de u la profundidad crece hacia la derecha de la pantalla; a lo largo de v, hacia la izquierda
  const lean = (dir % 2 === 0 ? 1 : -1) / 16 / S;
  const mid = Y / 8 + HALF;
  const limit = (i) => (mid + Math.max(-0.45, Math.min(0.45, (i + 0.5 - ox * S) * lean))) * life.depK;

  // descarte rápido por bloques de 8×8
  if (!life.near) life.near = nearMap(life);
  const bw = Math.ceil(life.pw / 8);
  const low = (mid - 0.45) * life.depK;
  let some = false;
  for (let j = Math.max(0, y0) >> 3, jn = Math.min(life.ph - 1, y1) >> 3; j <= jn && !some; j++) {
    for (let i = Math.max(0, x0) >> 3, n = Math.min(life.pw - 1, x1) >> 3; i <= n; i++) if (life.near[j * bw + i] > low) { some = true; break; }
  }
  if (!some) return null;

  let out = null;
  for (let i = 0; i < px.w; i++) {
    const x = Math.floor(x0 + i * q);
    if (x < 0 || x >= life.pw) continue;
    const lim = limit(i);
    for (let j = 0; j < px.h; j++) {
      const n = (j * px.w + i) * 4 + 3;
      if (!px.data[n]) continue;
      const y = Math.floor(y0 + j * q);
      if (y < 0 || y >= life.ph || life.dep[y * life.pw + x] <= lim) continue;
      if (!out) out = new Uint8ClampedArray(px.data);
      out[n] = 0;
    }
  }
  return out;
}
