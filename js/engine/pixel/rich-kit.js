/**
 * ACABADO ULTRA COMÚN A LOS EDIFICIOS CON PARCELA (S ≥ 4)
 * Volumen en los muros (sombra al pie, aristas y remate) y vida en la acera. Todo se pinta dentro de
 * las caras o sobre la parcela, así la silueta es la misma a cualquier densidad.
 */

import { mix, hex, hash01 } from './pixel-canvas.js';
import { createDiorama } from './diorama-kit.js';
import { textHit } from './lot-kit.js';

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

const SHIRTS = ['#d9542c', '#2f6fd0', '#e8a22c', '#c2447c', '#3f9a63', '#7c5cc4', '#e9e4d8', '#0f766e', '#8c2f39', '#475569'];
const PANTS = ['#2f4a7a', '#3b3f4c', '#6b5a44', '#274b45', '#59637a'];
/** Oficios: en la puerta de estos sitios se ve sobre todo a la plantilla, con casco y chaleco. */
const CREW = new Set(['agro', 'powerplant', 'waterplant', 'quarry', 'factory', 'components', 'maintenance', 'logistics']);

/**
 * Vecinos en la acera del frente de la parcela: sueltos, en pareja charlando o con un niño de la mano,
 * a distancias desiguales y mirando a sitios distintos, para que ninguna acera parezca copiada de otra.
 */
export function streetLife(out, p, kind = '') {
  const look = p.season || { snow: 0 };
  if (out.S < 4 || p.closed || p.suspended || (p.night && look.snow > 0.3)) return out;
  const w = Math.round((out.W - 8) / 32);
  if (w < 1 || out.W !== 32 * w + 8) return out;
  const dio = createDiorama(out.ground, out.body);
  const seed = (p.seed || 0) + w * 131 + kind.length * 17;
  const alongU = (p.rotation || 0) % 2 === 0;
  const crew = CREW.has(kind);
  const h = (i, q) => hash01(seed, i, q);
  const list = [];
  const add = (i, l, f, o = {}) => {
    if (l < 0.08 || l > w - 0.08) return;
    const staff = crew && h(i, 60) < 0.38;
    list.push([f, l, {
      seed: Math.floor(h(i, 61) * 12),
      shirt: staff ? (h(i, 62) < 0.5 ? '#f07a1f' : '#d3e04a') : SHIRTS[Math.floor(h(i, 63) * SHIRTS.length)],
      pants: PANTS[Math.floor(h(i, 64) * PANTS.length)],
      hat: staff ? (h(i, 65) < 0.7 ? '#f6c62c' : '#f3f5f8') : h(i, 65) < 0.12 ? '#b9472f' : undefined,
      carry: !o.child && h(i, 66) < 0.26 ? 'bag' : undefined,
      back: h(i, 67) < 0.4,
      mirror: h(i, 68) < 0.5,
      ...o,
    }]);
  };
  // de un extremo a otro de la acera, con huecos desiguales
  let l = 0.12 + h(0, 69) * 0.9;
  for (let i = 1; l < w - 0.1 && i < 40; i++) {
    const f = w - 0.08 - h(i, 70) * 0.16;
    const g = h(i, 71);
    add(i, l, f);
    if (g < 0.2) { add(i + 100, l + 0.2, f - 0.02, { mirror: true, back: false }); l += 0.2; } // charlan
    else if (g < 0.32 && !crew) { add(i + 100, l + 0.15, f + 0.02, { child: true, back: false }); l += 0.15; }
    l += (p.night ? 1.5 : 0.55) + h(i, 72) * h(i, 73) * (p.night ? 3 : 2.6);
  }
  list.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  for (const [f, q, opts] of list) {
    const [x, y] = out.body.project(alongU ? f : q, alongU ? q : f, 0);
    dio.person(x, y, opts);
  }
  if (out.comp) {
    out.comp.draw(out.ground);
    out.comp.draw(out.body);
  }
  return out;
}

const OPEN_AIR = new Set(['market', 'farm', 'quarry', 'botanical']); // sin fachada a la calle

/** Cartel de «CERRADO» colgado junto a la puerta, inclinado con la fachada (fuera del horario, hours.js). */
/** Local cerrado: la fachada se apaga para distinguirlo desde lejos, y queda un piloto rojo sobre la puerta. */
export function dimClosed({ body, life, S }, kind, night, size, front) {
  if (OPEN_AIR.has(kind)) return;
  const { data } = body;
  const k = night ? 0.42 : 0.24;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 255 || (body.lights && body.lights[i >> 2] === 1)) continue; // las farolas no se apagan
    data[i] += (38 - data[i]) * k;
    data[i + 1] += (48 - data[i + 1]) * k;
    data[i + 2] += (77 - data[i + 2]) * k;
  }
  if (!night) return;
  // sin vecinos (de lejos) no se sabe dónde está la puerta: vale el centro de la fachada
  const [u, v] = (life && life.doors[0]) || (front === 'u' ? [size * 0.85, size * 0.5] : [size * 0.5, size * 0.85]);
  const cx = Math.round((body.ox + (u - v) * 16) * S);
  const cy = Math.round((body.oy + (u + v) * 8 - 13) * S);
  if (body.getPhys(cx, cy)[3] < 255) return;
  const led = hex('#ff6b6b');
  for (let j = 0; j < 2 * S; j++) for (let i = 0; i < 2 * S; i++) {
    body.setPhys(cx + i, cy + j, led);
    if (body.lights) body.lights[(cy + j) * body.pw + cx + i] = 1;
  }
}

export function closedSign({ body, life, S }) {
  const door = life.doors[0];
  if (!door || S < 4 || OPEN_AIR.has(life.kind)) return;
  const side = life.front === 'u' ? 1 : -1; // hacia dónde sube la fachada en pantalla
  const cx = Math.round((body.ox + (door[0] - door[1]) * 16 - side * 2.4) * S);
  const cy = Math.round((body.oy + (door[0] + door[1]) * 8 - 9.5) * S);
  const [W, H] = [31, 9];
  if (body.getPhys(cx, cy)[3] < 255) return; // sin pared detrás no hay de dónde colgarlo
  const [edge, red, ink] = [hex('#f4ead6'), hex('#b3322f'), hex('#fff6e0')];
  for (let i = 0; i < W; i++) {
    const x = cx - (W >> 1) + i;
    const slope = -side * Math.round((i - (W >> 1)) / 2);
    for (let j = 0; j < H; j++) {
      const rim = i === 0 || j === 0 || i === W - 1 || j === H - 1;
      body.setPhys(x, cy - (H >> 1) + j + slope, rim ? edge : textHit('CERRADO', i, j - 2, 2, 1) ? ink : red);
    }
    if (i === 4 || i === W - 5) for (let j = 1; j < 5; j++) body.setPhys(x, cy - (H >> 1) - j + slope, hex('#3a3f4c')); // cadenas
  }
}
