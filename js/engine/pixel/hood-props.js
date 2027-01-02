/**
 * COSAS DE LOS BARRIOS: lo que aparece en aceras y solares según cómo esté el barrio
 * Cada pieza es una función (S, …) que devuelve { data, w, h, ax, ay }, con (ax, ay) su apoyo en píxeles reales. Las que
 * tienen cuerpo se modelan con piezas macizas (ship-art.js); las planas se pintan en el suelo con `flats`.
 */

import { PixelCanvas, hex, mix, shade, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { ell, cap, box } from './creature-model.js';
import { renderSolid } from './ship-art.js';
import { renderVehicle } from './vehicle-art.js';
import { Pic, noise, graffiti, scribble, mural } from './hood-kit.js';

const made = new Map();
/** Cada pieza se dibuja una vez por densidad. */
const once = (key, draw) => {
  if (!made.has(key)) { if (made.size > 400) made.clear(); made.set(key, draw()); }
  return made.get(key);
};
const canvas = (pc, ox, oy) => ({ data: pc.data, w: pc.pw, h: pc.ph, ax: ox * pc.S, ay: oy * pc.S });

/** Un dibujo hecho a 4 píxeles por píxel lógico, llevado a la densidad S. */
function fit(im, ax, ay, S) {
  if (S === 4) return { data: im.data, w: im.w, h: im.h, ax, ay };
  const k = S / 4;
  const o = new Pic(Math.ceil(im.w * k), Math.ceil(im.h * k));
  const n = Math.max(1, 1 / k);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    let [r, g, b, a] = [0, 0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = im.get(Math.floor(x / k) + i, Math.floor(y / k) + j); r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
    if (a / (n * n) > 60) o.set(x, y, [r / a, g / a, b / a, k > 1 ? a : 255]);
  }
  return { data: o.data, w: o.w, h: o.h, ax: Math.round(ax * k), ay: Math.round(ay * k) };
}

// ---------------------------------------------------------------------------
// Piezas macizas
// ---------------------------------------------------------------------------

const PAL = Object.fromEntries(Object.entries({
  bag: '#3a3f52', bag2: '#4d5a86', card: '#c69a62', steel: '#8d99a8', green: '#3f7d5c', red: '#c2483c', cloth: '#8f6f9e', cushion: '#a98ab8', white: '#e4e0d4', tire: '#41465a',
  wood: '#a8743f', yellow: '#f2bf3a', blue: '#4a8fd0', rust: '#9a5530', cream: '#f6e8c6',
}).map(([k, c]) => [k, toneRamp(hex(c))]));

const cyl = (x, y, z0, z1, R) => {
  const f = (a, c, z) => {
    const d = Math.hypot(a - x, c - y) - R;
    const h = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2;
    return Math.min(0, Math.max(d, h)) + Math.hypot(Math.max(d, 0), Math.max(h, 0));
  };
  f.ball = [x, y, (z0 + z1) / 2, Math.hypot(R, (z1 - z0) / 2)];
  return f;
};
const ring = (x, y, z0, R, q) => {
  const f = (a, c, z) => Math.hypot(Math.hypot(a - x, c - y) - R, z - z0) - q;
  f.ball = [x, y, z0, R + q];
  return f;
};

/** Objeto con volumen: lista de [forma, material]. */
const thing = (name, S, list, { W = 24, H = 24, OY = 16, top = 16, heading = 0, scale = 1 } = {}) => once(`${name}|${S}`, () => {
  const parts = list().map(([f, id]) => ({ f, id, ball: f.ball }));
  const r = renderSolid({ parts, W, H, OY, top, material: (t, id) => t.tone(PAL[id], 0.2) }, { heading, scale, still: true }, { S });
  return canvas(r.canvas, r.ox, r.oy);
});

export const bags = (S, one = false) => thing(`bags${one}`, S, () => (one
  ? [[ell(0, 0, 1.6, 2.2, 1.9, 1.9), 'bag'], [cap([0, 0, 3], [0.3, 0, 3.9], 0.5, 0.25), 'bag']]
  : [[ell(-1.8, 0, 1.7, 2.3, 2, 2), 'bag'], [cap([-1.8, 0, 3.3], [-1.5, 0, 4.2], 0.5, 0.25), 'bag'], [ell(2, 0.8, 1.4, 2, 1.8, 1.7), 'bag2'], [cap([2, 0.8, 2.8], [2.2, 0.8, 3.5], 0.4, 0.2), 'bag2'], [box(0.4, -2.6, 1.5, 1.7, 1.4, 1.5, 0.15), 'card']]));
export const sofa = (S) => thing('sofa', S, () => [[box(0, 0, 1.3, 5, 2, 0.8, 0.4), 'cloth'], [box(0, -1.7, 2.9, 5, 0.6, 2, 0.5), 'cloth'], [box(-4.6, 0, 2.2, 0.7, 2, 1.5, 0.5), 'cloth'], [box(4.6, 0, 2.2, 0.7, 2, 1.5, 0.5), 'cloth'],
  [box(-1.9, 0.3, 2.3, 1.8, 1.5, 0.5, 0.4), 'cushion'], [box(1.9, 0.5, 2.4, 1.8, 1.5, 0.5, 0.4), 'cushion']], { W: 30, H: 26 });
/** Papelera volcada. */
export const spilled = (S) => thing('bin', S, () => [[cap([-2.4, 0, 1.6], [1.8, 0.4, 1.6], 1.6), 'green'], [cap([1.8, 0.4, 1.6], [2.1, 0.45, 1.6], 1.8), 'steel'], [ell(4, 0.6, 0.7, 1, 0.9, 0.7), 'bag'], [box(5.4, -0.6, 0.5, 0.7, 0.5, 0.5, 0.1), 'card']]);
export const tires = (S) => thing('tires', S, () => [[ring(0, 0, 0.8, 1.7, 0.85), 'tire'], [ring(0.3, 0.2, 2.2, 1.7, 0.85), 'tire'], [ring(-0.2, 0, 3.6, 1.7, 0.85), 'tire'], [ring(3.9, 1, 0.8, 1.7, 0.85), 'tire']]);
export const barrel = (S) => thing('barrel', S, () => [[cyl(0, 0, 0, 5, 1.9), 'rust'], [cyl(0, 0, 1.4, 1.9, 2.1), 'steel'], [cyl(0, 0, 3.2, 3.7, 2.1), 'steel']]);
export const buckets = (S) => thing('buckets', S, () => [[cyl(-1.5, 0, 0, 2.2, 1.1), 'steel'], [cyl(-1.5, 0, 2, 2.35, 0.95), 'blue'], [cyl(1.5, 0.6, 0, 2.2, 1.1), 'steel'], [cyl(1.5, 0.6, 2, 2.35, 0.95), 'yellow']]);
export const ladder = (S) => thing('ladder', S, () => [[cap([-1.4, 1, 0], [-1, -1, 10], 0.28), 'yellow'], [cap([1.4, 1, 0], [1, -1, 10], 0.28), 'yellow'],
  ...[2, 4, 6, 8].map((z) => [cap([-1.3, 1 - z * 0.2, z], [1.3, 1 - z * 0.2, z], 0.2), 'steel'])], { W: 20, H: 28, OY: 20 });
export const slide = (S) => thing('slide', S, () => [[cap([-3, 0, 0], [-3, 0, 7], 0.35), 'blue'], [cap([-3, 2.4, 0], [-3, 2.4, 7], 0.35), 'blue'], [box(-2.6, 1.2, 6, 1.3, 1.4, 0.3, 0.1), 'yellow'], [cap([-1.4, 1.2, 6], [5, 1.2, 0.8], 0.9), 'red'],
  [cap([-3, 0.1, 2], [-3, 2.3, 2], 0.25), 'yellow'], [cap([-3, 0.1, 4], [-3, 2.3, 4], 0.25), 'yellow']], { W: 32, H: 32, OY: 22, scale: 1.4 });
export const swing = (S) => thing('swing', S, () => [...[-5, 5].flatMap((x) => [-1.6, 1.6].map((y) => [cap([x, y, 0], [x, 0, 8], 0.35), 'green'])), [cap([-5, 0, 8], [5, 0, 8], 0.35), 'green'],
  [cap([1.2, 0, 8], [1.2, 0.3, 2.4], 0.13), 'steel'], [cap([3.2, 0, 8], [3.2, 0.3, 2.4], 0.13), 'steel'], [box(2.2, 0.3, 2.2, 1.2, 0.5, 0.2, 0.1), 'red'],
  [cap([-3.4, 0, 8], [-3.4, 1, 2.6], 0.13), 'steel'], [cap([-1.4, 0, 8], [-1.4, 1, 2.6], 0.13), 'steel'], [box(-2.4, 1, 2.4, 1.2, 0.5, 0.2, 0.1), 'yellow']], { W: 34, H: 34, OY: 22, scale: 1.25 });
/** Puesto de limonada. */
export const stand = (S) => thing('stand', S, () => [[box(0, 0, 2, 3.4, 1.1, 2, 0.2), 'wood'], [box(0, 0, 4.2, 3.8, 1.5, 0.25, 0.1), 'cream'], [cap([-3.4, 0, 4], [-3.4, 0, 9], 0.22), 'wood'], [cap([3.4, 0, 4], [3.4, 0, 9], 0.22), 'wood'],
  [box(0, 0, 9.2, 4.2, 1.6, 0.7, 0.2), 'yellow'], [cap([1.4, 0, 4.4], [1.4, 0, 6], 0.6), 'yellow'], [cap([-1, 0.2, 4.4], [-1, 0.2, 5.2], 0.35), 'white'], [cap([0, 0.2, 4.4], [0, 0.2, 5.2], 0.35), 'white']], { W: 28, H: 30, OY: 20, scale: 1.25 });
/** Mesa de terraza con sombrilla y dos sillas. */
export const parasol = (S, c) => thing(`parasol${c}`, S, () => [[cap([0, 0, 0], [0, 0, 9], 0.25), 'white'], [box(0, 0, 3.2, 1.7, 1.7, 0.25, 0.2), 'cream'], [ell(0, 0, 8.6, 4.6, 4.6, 1.5), c], [cap([0, 0, 9.8], [0, 0, 10.6], 0.3), 'white'],
  [box(-3, 0.4, 1.4, 0.8, 0.8, 0.25, 0.1), 'wood'], [box(-3.7, 0.4, 2.6, 0.2, 0.8, 1.3, 0.1), 'wood'], [box(3, 0.4, 1.4, 0.8, 0.8, 0.25, 0.1), 'wood'], [box(3.7, 0.4, 2.6, 0.2, 0.8, 1.3, 0.1), 'wood']], { W: 26, H: 32, OY: 21 });

/** Coche desguazado y oxidado. */
export const wreckCar = (S) => once(`car|${S}`, () => {
  const v = renderVehicle({ type: 'sedan', dir: 0, color: '#7f8f9c', S });
  const d = new Uint8ClampedArray(v.canvas.data);
  const w = v.canvas.pw;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 255) continue;
    const [x, y] = [((i / 4) % w) / S, Math.floor(i / 4 / w) / S];
    const r = noise(x / 1.75, y / 1.5, 4) * 0.7 + noise(x / 0.63, y / 0.63, 8) * 0.3;
    const k = r > 0.56 ? 0.75 : 0.12;
    const c = r > 0.66 ? [110, 58, 36] : [156, 88, 50];
    const l = (d[i] + d[i + 1] + d[i + 2]) / 430;
    for (let q = 0; q < 3; q++) d[i + q] += (c[q] * l - d[i + q]) * k;
  }
  return { data: d, w, h: v.canvas.ph, ax: v.ox * S, ay: v.oy * S };
});

// ---------------------------------------------------------------------------
// Muros, paradas, vallas y mesas
// ---------------------------------------------------------------------------

const WALL_H = 12;
const PAINTS = {
  clean: null,
  tags: () => [[scribble('ISO', '#1d2a6b', 2), 6, 14]],
  tags2: () => [[scribble('NEO', '#a02a4a', 2), 4, 12]],
  krak: () => [[graffiti('KRAK', 2), 3, 12]], zas: () => [[graffiti('ZAS', 2), 6, 10]], ola: () => [[graffiti('OLA', 2), 8, 12]],
  krak2: () => [[graffiti('KRAK', 2, true), 3, 12]], zas2: () => [[graffiti('ZAS', 2, true), 6, 10]],
  mural0: () => [[mural(192, 46), 0, 1]], mural1: () => [[mural(192, 46), -64, 1]], mural2: () => [[mural(192, 46), -128, 1]],
};
/** Tramo de muro de una casilla a lo largo de u. `paint`: qué lleva pintado; `broke`: cuánto se ha desmoronado por arriba. */
export const wall = (S, paint, { base = '#b9b3a8', broke = 0, tin = false } = {}) => once(`wall${paint}${base}${broke}${tin}|${S}`, () => {
  const pc = new PixelCanvas(28, 30, 4, WALL_H + 6, S);
  const c = hex(base);
  const list = PAINTS[paint] ? PAINTS[paint]() : [];
  const face = (left) => (u, v, z) => {
    const a = (left ? u : 1 - v) * 16;
    const y = WALL_H - z;
    if (broke && z > WALL_H - broke * (noise(a / 5, 1, 3) * 1.6 - 0.3)) return [0, 0, 0, 0];
    const sh = left ? 1 : 0.74;
    if (left) for (const [im, x0, y0] of list) {
      const q = im.get(Math.floor(a * 4) - x0, Math.floor(y * 4) - y0);
      if (!q[3]) continue;
      const row = Math.floor(z / 2.2); // por debajo de la pintura se nota el ladrillo
      const t = (z - row * 2.2 < 0.24 || (a + (row % 2) * 2.4) % 4.8 < 0.24 ? 0.86 : 0.95 + 0.08 * noise(a * 0.7, z * 0.7, 3)) * (z < 1 ? 0.84 : 1);
      return [q[0] * t, q[1] * t, q[2] * t, 255];
    }
    let t = 1;
    if (tin) { const w = (a % 2) / 2; t = w < 0.25 ? 1.12 : w < 0.5 ? 1 : w < 0.75 ? 0.84 : 0.94; } else {
      const row = Math.floor(z / 2.2);
      if (z - row * 2.2 < 0.24 || (a + (row % 2) * 2.4) % 4.8 < 0.24) t = 0.84;
    }
    return shade(c, t * (z < 2.5 ? 0.86 : 1) * sh * (0.95 + 0.1 * noise(a, z, 3)));
  };
  pc.box(0, 1, 0, 0.1, 0, WALL_H, { light: c, mid: c, dark: c }, { left: face(true), right: face(false), top: () => (broke ? [0, 0, 0, 0] : shade(c, 1.2)) });
  return canvas(pc, 4, WALL_H + 6);
});

/** Parada de autobús a lo largo de u o de v. `state`: 'new' cuidada, 'old' oxidada, 'broken' sin cristal y con el techo roto. */
export const busStop = (S, axis, state) => once(`stop${axis}${state}|${S}`, () => {
  const H = 11;
  const L = 1.05;
  const pc = new PixelCanvas(44, 40, axis === 'u' ? 6 : 34, 22, S);
  const ok = state !== 'broken';
  const fresh = state === 'new';
  const st = { light: hex('#78849c'), mid: hex('#54607a'), dark: hex('#343c54') };
  const rf = fresh ? { light: hex('#60bed6'), mid: hex('#3a96b8'), dark: hex('#24688c') } : { light: hex('#969692'), mid: hex('#767674'), dark: hex('#525254') };
  const turned = (fn) => fn && (axis === 'u' ? fn : (u, v, z) => fn(v, u, z));
  /** Prisma en (a a lo largo, c hacia la calzada); `face` es el lado largo que mira a la calle. */
  const B = (a0, a1, c0, c1, z0, z1, m, face, top) => {
    const fns = { ...(face ? { [axis === 'u' ? 'left' : 'right']: turned(face) } : {}), ...(top ? { top: turned(top) } : {}) };
    if (axis === 'u') pc.box(a0, a1, c0, c1, z0, z1, m, fns); else pc.box(c0, c1, a0, a1, z0, z1, m, fns);
  };
  const post = (a, c) => B(a, a + 0.05, c, c + 0.05, 0, H, st);
  const dim = axis === 'u' ? 1 : 0.84;
  post(0, 0); post(L - 0.05, 0);
  B(0, L, 0, 0.03, 1, H - 1, st, (a, c, z) => {
    const q = (a / L) * 3;
    if (q - Math.floor(q) < 0.05 || z < 1.5) return shade(st.mid, dim);
    if (!ok && q > 1 && q < 2 && noise(a * 9, z * 0.6, 4) > 0.35) return [0, 0, 0, 0];
    if (q < 1) { // cartel
      const ad = fresh ? [[255, 214, 92], [242, 110, 90], [250, 246, 232]] : [[150, 140, 120], [122, 104, 92], [176, 168, 150]];
      return shade(ad[Math.floor(hash01(Math.floor(a * 14), Math.floor(z * 0.9), 6) * 3)], dim);
    }
    return shade((a * 30 + z * 1.1) % 7 < 1.6 ? [226, 244, 250] : fresh ? [166, 208, 222] : [150, 172, 176], dim);
  });
  B(0.2, L - 0.2, 0.12, 0.26, 2.2, 2.8, { light: [206, 140, 76], mid: [178, 112, 58], dark: [122, 72, 40] });
  post(0, 0.36); post(L - 0.05, 0.36);
  B(-0.06, L + 0.06, -0.06, 0.48, H, H + 0.9, rf, null, fresh ? null : (a, c) => {
    const n = noise(a * 5, c * 7, 8);
    const rib = (a * 16) % 2 < 0.5;
    if (!ok && n > 0.62) return [0, 0, 0, 0];
    return !ok && n > 0.55 ? [92, 56, 40] : n > (ok ? 0.66 : 0.42) ? [156, 92, 56] : rib ? [156, 158, 158] : [136, 140, 142];
  });
  return canvas(pc, pc.ox, pc.oy);
});

/** Valla baja de madera pintada. */
export const fence = (S, axis) => once(`fence${axis}|${S}`, () => {
  const pc = new PixelCanvas(28, 20, axis === 'u' ? 3 : 22, 5, S);
  const w = { light: [255, 252, 240], mid: [238, 232, 214], dark: [186, 180, 174] };
  const B = (a0, a1, z0, z1) => (axis === 'u' ? pc.box(a0, a1, 0, 0.04, z0, z1, w) : pc.box(0, 0.04, a0, a1, z0, z1, w));
  B(0, 1, 1, 1.5);
  B(0, 1, 2.2, 2.7);
  for (let a = 0; a <= 0.95; a += 0.17) B(a, a + 0.07, 0, 3.2);
  return canvas(pc, pc.ox, pc.oy);
});

/** Mesa de pícnic con mantel y comida. */
export const picnic = (S) => once(`picnic|${S}`, () => {
  const pc = new PixelCanvas(36, 34, 14, 12, S);
  const m = { light: [214, 158, 98], mid: [182, 122, 68], dark: [124, 78, 44] };
  pc.box(0, 0.52, 0, 0.08, 1.2, 1.6, m);
  pc.box(0.06, 0.1, 0.17, 0.33, 0, 2.5, m);
  pc.box(0.42, 0.46, 0.17, 0.33, 0, 2.5, m);
  pc.box(-0.01, 0.53, 0.13, 0.37, 2.5, 3, m, { top: (u, v) => {
    const d = (p, q, r) => Math.hypot(u - p, v - q) < r;
    return d(0.14, 0.25, 0.045) ? [246, 246, 240] : d(0.4, 0.22, 0.04) ? [126, 196, 92] : d(0.28, 0.29, 0.035) ? [255, 190, 70] : (Math.floor(u * 15) + Math.floor(v * 15)) % 2 ? [232, 86, 86] : [252, 246, 236];
  } });
  pc.box(0, 0.52, 0.43, 0.51, 1.2, 1.6, m);
  return canvas(pc, 14, 12);
});


// ---------------------------------------------------------------------------
// Dibujos finos, a 4 píxeles por píxel lógico
// ---------------------------------------------------------------------------

/** Matas: secas o verdes con alguna flor. */
export const weeds = (S, seed, dry) => once(`weeds${seed}${dry}|${S}`, () => {
  const im = new Pic(70, 46);
  const c = (dry ? ['#8f8748', '#b5a75c', '#6f6a3c'] : ['#4d8a3e', '#79b552', '#35692f']).map(hex);
  const n = dry ? 14 : 20;
  for (let i = 0; i < n; i++) {
    let x = 12 + hash01(i, 1, seed) * 46;
    const y = 42 - hash01(i, 2, seed) * 8;
    const l = 9 + hash01(i, 3, seed) * 20;
    const b = (hash01(i, 4, seed) - 0.5) * 0.9;
    for (let k = 0; k < l; k++) {
      im.set(Math.round(x), Math.round(y - k), c[k > l * 0.6 ? 1 : k < 3 ? 2 : i % 2 ? 0 : 2]);
      if (k < l * 0.5) im.set(Math.round(x) + 1, Math.round(y - k), c[2]);
      x += b * (k / l);
    }
    if (!dry && i % 4 === 0) im.rect(Math.round(x), Math.round(y - l), 2, 2, hex(i % 8 ? '#ffe27a' : '#ffffff'));
  }
  return fit(im, 35, 41, S);
});

/** Árbol seco; `l0` es lo que mide el tronco. */
export const deadTree = (S, seed, l0 = 62) => once(`dead${seed}.${l0}|${S}`, () => {
  const im = new Pic(150, 190);
  const c = ['#8a7767', '#6b5a50', '#4a3d3c'].map(hex);
  const branch = (x, y, a, l, w, n) => {
    for (let k = 0; k < l; k++) {
      const ww = Math.max(1, w * (1 - (k / l) * 0.45));
      for (let i = 0; i < ww; i++) im.set(Math.round(x - ww / 2 + i), Math.round(y), c[i < ww * 0.3 ? 0 : i < ww * 0.7 ? 1 : 2]);
      x += Math.cos(a);
      y -= Math.sin(a);
      a += (hash01(k, n, seed) - 0.5) * 0.12;
    }
    const kids = n > 2 ? 3 : n > 0 ? 2 : 0;
    for (let i = 0; i < kids; i++) branch(x, y, a + (i - (n > 2 ? 1 : 0.5)) * 0.95 + (hash01(i, n, seed + Math.floor(l)) - 0.5) * 0.4, l * (0.58 + hash01(i, 5, seed + n) * 0.2), w * 0.6, n - 1);
  };
  branch(75, 182, 1.57, l0, l0 / 7, 4);
  return fit(im, 75, 181, S);
});

/** Farola rota: el poste doblado y la lámpara colgando. */
export const brokenLamp = (S) => once(`lamp|${S}`, () => {
  const im = new Pic(70, 110);
  const c = ['#6d7788', '#4a5364', '#2f3646'].map(hex);
  const dot = (x, y) => { for (let i = 0; i < 4; i++) im.set(Math.round(x) + i, Math.round(y), c[i === 0 ? 0 : i < 3 ? 1 : 2]); };
  for (let k = 0; k < 62; k++) dot(20, 104 - k);
  let [x, y] = [20, 42];
  for (let k = 0; k < 34; k++) { dot(x, y); const a = 1.5 - k * 0.085; x += Math.cos(a) * 1.1; y -= Math.sin(a) * 1.1; }
  [x, y] = [Math.round(x), Math.round(y)];
  for (let k = 0; k < 9; k++) im.set(x + 2 + (k % 3 === 1 ? 1 : 0), y + k, hex('#20242f'));
  im.rect(x - 3, y + 9, 12, 5, c[1]);
  im.rect(x - 2, y + 14, 10, 3, hex('#5f6b62'));
  im.rect(15, 102, 14, 4, c[2]);
  return fit(im, 22, 104, S);
});

/** Parterre de flores alargado, a lo largo de u. */
export const bed = (S, seed) => once(`bed${seed}|${S}`, () => {
  const L = 46;
  const im = new Pic(L * 2 + 20, L + 26);
  const P = ['#f2557a', '#ffd34f', '#ffffff', '#ff8a4c', '#b57bea'].map(hex);
  const G = ['#3c8a46', '#5cb257', '#2c6a3c'].map(hex);
  for (let i = 0; i < L * 2; i++) {
    const y = 10 + (i >> 1);
    im.rect(8 + i, y + 9, 1, 4, hex('#9a6a48'));
    im.set(8 + i, y + 9, hex('#c8956a'));
    for (let j = 0; j < 9; j++) {
      const q = hash01(i >> 1, j >> 1, seed);
      if (j < 3 && q > 0.4 + j * 0.2) continue;
      im.set(8 + i, y + j, q > 0.62 ? P[Math.floor(hash01(i >> 3, 1, seed) * 5)] : G[Math.floor(q * 4) % 3]);
    }
  }
  return fit(im, 8, 22, S);
});

export const flames = (S) => once(`fire|${S}`, () => {
  const im = new Pic(40, 48);
  for (let y = 20; y < 48; y += 2) for (let x = 0; x < 40; x += 2) {
    const q = (y - 20) / 28;
    const w = 11 * q * (0.75 + 0.4 * noise(y / 9, 3, 5));
    const d = Math.abs(x - 20 - (noise(y / 10, 1, 3) - 0.5) * 16 * (1 - q)) / (w + 0.01);
    if (d > 1 || noise(x / 6, y / 8, 9) < 0.24 * (1 - q)) continue;
    im.rect(x, y, 2, 2, hex(d < 0.35 && q > 0.45 ? '#fff3b0' : d < 0.65 && q > 0.25 ? '#ffc23d' : '#f4732a'));
  }
  return fit(im, 20, 46, S);
});

/** Poste fino de una guirnalda, de H píxeles lógicos de alto. */
export const pole = (S, H) => once(`pole${H}|${S}`, () => {
  const im = new Pic(13, H * 4 + 6);
  const c = ['#9aa6bd', '#66728c', '#3d475e'].map(hex);
  for (let y = 2; y < H * 4 + 4; y++) for (let i = 0; i < 4; i++) im.set(4 + i, y, c[i === 0 ? 0 : i < 3 ? 1 : 2]);
  im.rect(4, 0, 4, 3, hex('#f2c14a'));
  im.rect(2, H * 4 + 2, 8, 3, c[2]);
  return fit(im, 6, H * 4 + 3, S);
});

/** Color de una bombilla encendida: el halo de la noche las reconoce por él (night-glow.js). */
const BULB = '#ffe08a';
/** Guirnalda de una casilla y media a lo largo de u: banderines ('flags') o bombillas ('bulbs', encendidas con `lit`). */
export const garland = (S, kind, lit = false) => once(`garland${kind}${lit}|${S}`, () => {
  const [dx, dy, sag] = [102, 51, 12];
  const im = new Pic(dx + 40, dy + sag + 50);
  const C = ['#f2557a', '#ffd34f', '#4fc3e8', '#7ed06a', '#ff8a4c'].map(hex);
  const L = Math.hypot(dx, dy);
  for (let k = 0; k <= L; k++) {
    const t = k / L;
    const x = Math.round(20 + dx * t);
    const y = Math.round(10 + dy * t + Math.sin(t * Math.PI) * sag);
    im.set(x, y, hex(kind === 'bulbs' ? '#aab2c4' : '#3b4254'));
    const n = Math.floor(k / 15);
    if (kind === 'flags') {
      const i = k % 15;
      if (i >= 11) continue;
      const h = Math.round((1 - Math.abs(i - 5) / 5.5) * 11) + 1;
      for (let j = 1; j <= h; j++) im.set(x, y + j, j === h ? shade(C[n % 5], 0.7) : C[n % 5]);
    } else if (k % 15 === 7) {
      im.rect(x - 1, y + 1, 3, 2, hex('#3b4254'));
      im.rect(x - 2, y + 3, 5, 5, lit ? hex(BULB) : hex('#e8d6a8'));
      im.rect(x - 1, y + 4, 2, 2, lit ? hex('#fffbe0') : hex('#fbf3dc'));
    }
  }
  return fit(im, 20, 10, S);
});

// ---------------------------------------------------------------------------
// Pegar y pintar
// ---------------------------------------------------------------------------

/**
 * Pega una pieza con su apoyo en el píxel lógico (x, y) del lienzo. `flip` la refleja: lo que corría a lo largo de u corre a lo largo de v.
 * @param {boolean} [lights] apunta las bombillas encendidas como luces (body.lights, mesh-kit.js)
 */
export function stampProp(pc, e, x, y, { flip = false, lights = false } = {}) {
  const X = Math.round(x * pc.S) - (flip ? e.w - 1 - e.ax : e.ax);
  const Y = Math.round(y * pc.S) - e.ay;
  for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) {
    const q = (j * e.w + (flip ? e.w - 1 - i : i)) * 4;
    const a = e.data[q + 3];
    if (!a) continue;
    const c = [e.data[q], e.data[q + 1], e.data[q + 2], a];
    if (a < 255) { const under = pc.getPhys(X + i, Y + j); if (under[3]) { const m = mix(under, c, a / 255); m[3] = Math.max(a, under[3]); pc.setPhys(X + i, Y + j, m); continue; } }
    pc.setPhys(X + i, Y + j, c);
    if (lights && pc.lights && c[0] === 255 && c[1] > 220) pc.lights[(Y + j) * pc.pw + X + i] = 1;
  }
}

/** Mancha de sombra al pie de una pieza, algo tendida hacia la derecha como las demás. `r`: su media anchura en píxeles lógicos. */
export function footShade(pc, x, y, r) {
  const { S } = pc;
  pc.shaded = pc.shaded || new Uint8Array(pc.pw * pc.ph); // dos sombras no se suman
  const [cx, cy] = [(x + r * 0.3) * S, y * S];
  const [rx, ry] = [r * 1.15 * S, Math.max(0.8, r * 0.5) * S];
  for (let j = Math.floor(-ry); j <= ry; j++) for (let i = Math.floor(-rx); i <= rx; i++) {
    if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue;
    const [X, Y] = [Math.round(cx) + i, Math.round(cy) + j];
    if (X < 0 || Y < 0 || X >= pc.pw || Y >= pc.ph || pc.shaded[Y * pc.pw + X]) continue;
    pc.shaded[Y * pc.pw + X] = 1;
    const under = pc.getPhys(X, Y);
    if (!under[3]) { pc.setPhys(X, Y, [24, 30, 54, 70]); continue; }
    const m = mix(under, [24, 30, 54], 0.28);
    m[3] = under[3];
    pc.setPhys(X, Y, m);
  }
}

/** Cosas planas sobre el suelo: cada una es (pc, u0, v0, semilla). Se mezclan con lo que haya debajo. */
const lay = (pc, u0, v0, w, h, fn) => {
  const q = Math.max(1, pc.S >> 1); // grano de medio píxel lógico
  pc.floor(u0, u0 + w, v0, v0 + h, 0, (u, v, z, x, y) => {
    const c = fn(u - u0, v - v0, Math.floor(x / q), Math.floor(y / q));
    if (!c) return null;
    if (c[3] === undefined || c[3] >= 255) return c;
    const under = pc.getPhys(x, y);
    if (!under[3]) return c;
    const m = mix(under, c, c[3] / 255);
    m[3] = under[3];
    return m;
  });
};
const PAPER = [[238, 234, 222], [214, 190, 142], [198, 72, 62], [92, 150, 196], [238, 234, 222]];
export const flats = {
  pothole: (pc, u0, v0, seed) => lay(pc, u0, v0, 0.9, 0.9, (u, v, x, y) => {
    const d = Math.hypot(u - 0.45, (v - 0.45) * 1.25) + (noise(u * 7, v * 7, seed) - 0.5) * 0.26;
    if (d > 0.36) return null;
    if (d > 0.31) return [74, 77, 90];
    if (d > 0.24) return [38, 40, 50];
    if (d < 0.18) return noise(u * 14 + v * 9, v * 5, seed + 2) > 0.62 ? [168, 196, 216] : [84, 108, 134];
    return hash01(x, y, seed) > 0.72 ? [104, 92, 80] : [66, 60, 62];
  }),
  litter: (pc, u0, v0, seed, w = 1, h = 0.3) => {
    const n = Math.ceil(7 * Math.sqrt(w * h * 3));
    lay(pc, u0, v0, w, h, (u, v) => {
      for (let i = 0; i < n; i++) {
        const [a, c, r] = [0.05 + hash01(i, 1, seed) * (w - 0.1), 0.04 + hash01(i, 2, seed) * (h - 0.08), 0.022 + hash01(i, 3, seed) * 0.035];
        const t = hash01(i, 4, seed) > 0.5 ? 1 : 0.5;
        if (Math.abs(u - a) < r * t && Math.abs(v - c) < r) return PAPER[i % 5];
        if (Math.abs(u - a - 0.015) < r * t && Math.abs(v - c - 0.02) < r) return [40, 42, 54, 110];
      }
      return null;
    });
  },
  stain: (pc, u0, v0, seed, w = 0.9) => lay(pc, u0, v0, w, w * 0.8, (u, v, x, y) => {
    const d = Math.hypot(u / w - 0.5, v / (w * 0.8) - 0.5) * 2 + (noise(u * 4, v * 4, seed) - 0.5) * 0.7;
    return d > 0.9 || (d > 0.65 && (x + y) % 2) ? null : [52, 48, 50, d > 0.65 ? 60 : 84];
  }),
  hopscotch: (pc, u0, v0) => lay(pc, u0, v0, 1.5, 0.3, (u, y) => {
    const v = y / 0.6;
    const n = Math.floor(u / 0.25);
    const f = u / 0.25 - n;
    const c = [[255, 236, 120, 235], [255, 160, 180, 235], [150, 226, 255, 235]][n % 3];
    const edge = f < 0.1 || f > 0.9;
    if (n === 2 || n === 4) return v < 0.03 || v > 0.47 ? null : edge || v < 0.07 || v > 0.43 || Math.abs(v - 0.25) < 0.025 ? c : null;
    return v < 0.12 || v > 0.38 ? null : edge || v < 0.16 || v > 0.34 ? c : null;
  }),
  /** Tierra pisada de un solar, con borde irregular que se pierde en la hierba. */
  dirt: (pc, seed) => lay(pc, -0.3, -0.3, 1.6, 1.6, (u, v, x, y) => {
    const e = Math.min(u, v, 1.6 - u, 1.6 - v) + (noise(u * 2.6, v * 2.6, seed) - 0.5) * 0.9 - 0.12;
    if (e < 0.06 || (e < 0.14 && (x + y) % 2)) return null;
    const n = noise(u * 2.2, v * 2.2, seed + 4) * 0.7 + noise(u * 9, v * 9, seed + 5) * 0.3;
    return n > 0.52 ? [[156, 140, 104], [148, 132, 98], [164, 148, 112]][Math.floor(hash01(x, y, seed) * 2.99)] : [[160, 162, 96], [153, 155, 90], [168, 168, 104]][Math.floor(noise(u * 6, v * 6, seed + 7) * 2.99)];
  }),
  sand: (pc) => lay(pc, 0.02, 0.02, 0.96, 0.96, (u, v, x, y) => (Math.min(u, v, 0.96 - u, 0.96 - v) < 0.045 ? [176, 122, 70] : hash01(x, y, 7) > 0.85 ? [222, 190, 130] : [240, 212, 154])),
  pave: (pc) => lay(pc, 0, 0, 1, 1, (u, v) => {
    const r = Math.floor(v * 3);
    const b = u * 3 + (r % 2) * 0.5;
    if (b - Math.floor(b) < 0.05 || v * 3 - r < 0.05) return [176, 160, 138];
    return [[214, 196, 168], [204, 184, 154], [222, 206, 180]][Math.floor(hash01(Math.floor(b), r, 4) * 2.99)];
  }),
};
