/**
 * ACABADO ULTRA COMÚN A LOS EDIFICIOS CON PARCELA (S ≥ 4)
 * Volumen en los muros (sombra al pie, aristas y remate) y vida en la acera. Todo se pinta dentro de
 * las caras o sobre la parcela, así la silueta es la misma a cualquier densidad.
 */

import { mix, hex, hash01 } from './pixel-canvas.js';
import { createDiorama } from './diorama-kit.js';

const COOL = hex('#2e2468');
const WARM = hex('#fff1cf');

const tinted = (fn, f) => (u, v, z, x, y) => {
  const col = fn(u, v, z, x, y);
  if (!col || col[3] < 255) return col;
  const k = f(u, v, z);
  return k > 0 ? mix(col, COOL, k) : k < 0 ? mix(col, WARM, -k) : col;
};

/** Sombreadores de un prisma grande con volumen; los pequeños se quedan como están. */
export function richBox(u0, u1, v0, v1, z0, z1, rp, fns) {
  if (z1 - z0 < 9 || u1 - u0 < 0.4 || v1 - v0 < 0.4) return fns;
  const face = (along, end, edge) => (u, v, z) => {
    if ((end - along(u, v)) * 16 < 0.5) return edge; // arista delantera: la cara soleada la recoge, la otra la pierde
    if (z1 - z < 0.6) return -0.3; // remate iluminado
    if (z1 - z < 2.2) return 0.16; // sombra bajo el remate
    if (z - z0 < 1.4) return 0.3;
    if (z - z0 < 3.2) return 0.13;
    return 0;
  };
  const top = (u, v) => {
    const back = Math.min(u - u0, v - v0) * 16;
    return back < 1.6 ? 0.2 : back < 2.4 ? 0.09 : 0;
  };
  return {
    left: tinted(fns.left || (() => rp.mid), face((u) => u, u1, -0.45)),
    right: tinted(fns.right || (() => rp.dark), face((u, v) => v, v1, 0.3)),
    top: tinted(fns.top || (() => rp.light), top),
  };
}

const SHIRTS = ['#d9542c', '#2f6fd0', '#e8a22c', '#c2447c', '#3f9a63', '#7c5cc4'];

/** Vecinos en la acera del frente de la parcela. */
export function streetLife(out, p) {
  const look = p.season || { snow: 0 };
  if (out.S < 4 || p.closed || p.suspended || (p.night && look.snow > 0.3)) return out;
  const w = Math.round((out.W - 8) / 32);
  if (w < 1 || out.W !== 32 * w + 8) return out;
  const dio = createDiorama(out.ground, out.body);
  const seed = p.seed || 0;
  const alongU = (p.rotation || 0) % 2 === 0;
  const count = Math.max(1, Math.round((p.night ? 0.6 : 1.3) * w));
  for (let i = 0; i < count; i++) {
    const l = ((i + 0.2 + hash01(seed, i, 61) * 0.6) / count) * w;
    const f = w - 0.14 - hash01(seed, i, 62) * 0.1;
    const [x, y] = out.body.project(alongU ? f : l, alongU ? l : f, 0);
    dio.person(x, y, {
      seed: (seed + i) % 9,
      shirt: SHIRTS[Math.floor(hash01(seed, i, 63) * SHIRTS.length)],
      child: hash01(seed, i, 64) < 0.15,
      carry: hash01(seed, i, 65) < 0.3 ? 'bag' : undefined,
      back: hash01(seed, i, 66) < 0.35,
      mirror: hash01(seed, i, 67) < 0.5,
    });
  }
  if (out.comp) {
    out.comp.draw(out.ground);
    out.comp.draw(out.body);
  }
  return out;
}
