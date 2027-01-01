/**
 * EDIFICIOS CON VOLUMEN DE VERDAD
 *
 * Un edificio se describe como piezas 3D (muros, tejados, columnas, hojas) y este motor las convierte en pixel
 * art: qué se ve en cada píxel, a qué altura está, hacia dónde mira, si le da el sol o le hace sombra otra
 * pieza, y con eso elige uno de los siete tonos de la rampa de su material. No hay suavizado: cada píxel es de
 * un solo tono, con contorno donde una pieza tapa a otra.
 *
 * Coordenadas de parcela (f, l, z) en casillas: f avanza hacia la calle, l a lo largo de la fachada y z es la
 * altura (1 casilla = ZK píxeles lógicos). Una pieza se ve de lo que mira a +f, a +l y hacia arriba. En las dos
 * orientaciones del edificio cambia qué lado es cuál, y con él la luz: el sol no se mueve.
 *
 * La profundidad es u + v, la misma que usan los vecinos, los coches y los daños: por eso los dibujos planos de
 * siempre (personas, coches) pueden mezclarse con el volumen y quedar tapados donde toca.
 */

import { addLamp } from './night-glow.js';
import { stage } from './pixel-canvas.js';
import { SUN } from './car-model.js';

export const ZK = 19.596; // píxeles lógicos por casilla de altura
export const zpx = (n) => n / ZK; // altura en píxeles lógicos → casillas
const TILE = 22.627; // píxeles lógicos por casilla de largo
const CAM = [Math.sqrt(0.375), Math.sqrt(0.375), 0.5];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Ensancha una casilla en todas direcciones las marcas de una cuadrícula. */
function widen(a, w, h) {
  const r = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x]) for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) r[j * w + i] = 1;
  return r;
}

export function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido suave en [0, 1). */
export function noise(x, y, s = 0) {
  const a = Math.floor(x);
  const b = Math.floor(y);
  let f = x - a;
  let g = y - b;
  f *= f * (3 - 2 * f);
  g *= g * (3 - 2 * g);
  return (hash(a, b, s) * (1 - f) + hash(a + 1, b, s) * f) * (1 - g) + (hash(a, b + 1, s) * (1 - f) + hash(a + 1, b + 1, s) * f) * g;
}

// ---- rampas de siete tonos: sombras frías y luces cálidas ----
const ramps = [];
const known = new Map();
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const blend = (a, b, t) => [clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t)];

/** Número de la rampa de un color ('#rrggbb' o [r, g, b]) o de una lista de siete. */
export function ramp7(c) {
  const key = typeof c === 'string' ? c : c.join();
  if (known.has(key)) return known.get(key);
  let list;
  if (Array.isArray(c) && typeof c[0] === 'string') list = c.map(rgb);
  else {
    const b = typeof c === 'string' ? rgb(c) : c.slice(0, 3);
    const k = (f) => b.map((v) => v * f);
    list = [blend(k(0.34), [38, 34, 92], 0.42), blend(k(0.5), [38, 34, 92], 0.3), blend(k(0.68), [42, 38, 98], 0.18), blend(k(0.86), [46, 42, 104], 0.07), b.map(clamp), blend(k(1.08), [255, 232, 170], 0.24), blend(k(1.1), [255, 248, 224], 0.54)];
  }
  ramps.push(list);
  known.set(key, ramps.length - 1);
  return ramps.length - 1;
}

const COOL = [43, 37, 102];
const WARM = [255, 196, 110];
const SNOWY = ramp7(['#5d6f9c', '#7f92bd', '#a3b5d6', '#c6d5ea', '#e0eaf5', '#f4f8fc', '#ffffff']);

/**
 * @param {object} o
 * @param {PixelCanvas} o.body, o.ground  capas del edificio (mismo tamaño y origen)
 * @param {'u'|'v'} o.front  hacia qué lado del mapa queda la calle
 * @param {boolean} o.night
 * @param {object} o.look    estación ({ snow, … })
 * @param {number} o.seed
 * @param {boolean} [o.survey] hace falta el volumen píxel a píxel (edificio dañado)
 */
export function createMesh(o) {
  const { body, ground, front, seed = 0 } = o;
  const { S, pw, ph, ox, oy } = body;
  const night = !!o.night;
  const snow = (o.look && o.look.snow) || 0;
  const tris = [];
  const lamps = [];
  const masses = [];
  let id = 1;
  let held = 0;
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const pt = (p) => [M[0] * p[0] + M[3] * p[1] + M[6] * p[2] + M[9], M[1] * p[0] + M[4] * p[1] + M[7] * p[2] + M[10], M[2] * p[0] + M[5] * p[1] + M[8] * p[2] + M[11]];
  const dir = (p) => [M[0] * p[0] + M[3] * p[1] + M[6] * p[2], M[1] * p[0] + M[4] * p[1] + M[7] * p[2], M[2] * p[0] + M[5] * p[1] + M[8] * p[2]];
  const world = front === 'u' ? (p) => p : (p) => [p[1], p[0], p[2]];

  // ---- colocación ----
  const at = (origin, draw, x = [1, 0, 0], y = [0, 1, 0], z = [0, 0, 1]) => {
    const old = M;
    const [X, Y, Z, O] = [dir(x), dir(y), dir(z), pt(origin)];
    M = [...X, ...Y, ...Z, ...O];
    draw();
    M = old;
  };
  const turn = (origin, a, draw, k = 1) => at(origin, draw, [Math.cos(a) * k, Math.sin(a) * k, 0], [-Math.sin(a) * k, Math.cos(a) * k, 0], [0, 0, k]);
  /** Dibuja sobre una pared: x a lo largo, y hacia fuera. 'f': la que mira a la calle; 'l': la del costado. */
  const onWall = (side, where, draw) => (side === 'f' ? at([where, 0, 0], draw, [0, 1, 0], [1, 0, 0]) : at([0, where, 0], draw));
  /** Todo lo que se dibuje dentro es una sola pieza: sin contornos entre sus partes. */
  const group = (draw) => { const old = held; held = ++id; draw(); held = old; };

  // ---- materiales ----
  /**
   * `fn(c)` ajusta cada píxel: c.a y c.b (coordenadas de la cara), c.f, c.l, c.z; puede cambiar c.r (rampa), c.s
   * (tonos de más o de menos), c.t (tono fijo, sin luz) y c.e (luz propia, 0–6), o devolver false para dejar un hueco (con holes: 1).
   */
  const mat = (color, fn = null, opts = {}) => ({ r: typeof color === 'number' ? color : ramp7(color), fn, gloss: 0, edge: 1, holes: 0, pane: 0, indoor: 0, flat: 0, snow: 1, noShadow: 0, glass: null, ...opts });

  // ---- piezas ----
  const poly = (P, m, uv = null, N = null, keep = false, solid = false) => {
    if (!keep) id++;
    let n;
    let soft = null;
    let hidden = false;
    if (N && N[0].length) {
      soft = N.map((q) => norm(world(dir(q))));
      if (solid) hidden = soft.every((q) => dot(q, CAM) < 0);
      if (hidden && soft.every((q) => dot(q, SUN) <= 0)) return;
    } else if (N) { // ni se ve ni da sombra: fuera
      const x = M[0] * N[0] + M[3] * N[1] + M[6] * N[2];
      const y = M[1] * N[0] + M[4] * N[1] + M[7] * N[2];
      const z = M[2] * N[0] + M[5] * N[1] + M[8] * N[2];
      const l = (front === 'u' ? Math.sqrt(x * x + y * y + z * z) : Math.sqrt(y * y + x * x + z * z)) || 1;
      n = front === 'u' ? [x / l, y / l, z / l] : [y / l, x / l, z / l];
      hidden = n[0] * CAM[0] + n[1] * CAM[1] + n[2] * CAM[2] < 0.001;
      if (hidden && n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2] <= 0) return;
    }
    const Q = new Array(P.length);
    for (let i = 0; i < Q.length; i++) Q[i] = world(pt(P[i]));
    if (!N) n = norm(cross([Q[1][0] - Q[0][0], Q[1][1] - Q[0][1], Q[1][2] - Q[0][2]], [Q[2][0] - Q[0][0], Q[2][1] - Q[0][1], Q[2][2] - Q[0][2]]));
    for (let i = 1; i + 1 < P.length; i++) {
      const j = i + 1;
      tris.push({ p: [Q[0], Q[i], Q[j]], n, soft: soft && [soft[0], soft[i], soft[j]], uv: uv ? [uv[0], uv[i], uv[j]] : null, m, id: held || id, hidden, g: null, sun: null });
    }
  };
  /** Prisma recto. `o.f`, `o.l`, `o.top`: material propio de esa cara. */
  const box = (f0, f1, l0, l1, z0, z1, m, q = {}) => {
    id++;
    const F = q.f || q.side || m;
    const L = q.l || q.side || m;
    poly([[f1, l0, z0], [f1, l1, z0], [f1, l1, z1], [f1, l0, z1]], F, [[l0, z0], [l1, z0], [l1, z1], [l0, z1]], [1, 0, 0], true);
    poly([[f0, l1, z0], [f1, l1, z0], [f1, l1, z1], [f0, l1, z1]], L, [[f0, z0], [f1, z0], [f1, z1], [f0, z1]], [0, 1, 0], true);
    poly([[f0, l0, z1], [f1, l0, z1], [f1, l1, z1], [f0, l1, z1]], q.top || m, [[f0, l0], [f1, l0], [f1, l1], [f0, l1]], [0, 0, 1], true);
    poly([[f0, l0, z0], [f0, l1, z0], [f0, l1, z1], [f0, l0, z1]], F, [[l0, z0], [l1, z0], [l1, z1], [l0, z1]], [-1, 0, 0], true);
    poly([[f0, l0, z0], [f1, l0, z0], [f1, l0, z1], [f0, l0, z1]], L, [[f0, z0], [f1, z0], [f1, z1], [f0, z1]], [0, -1, 0], true);
    if (z0 > 0.02) poly([[f0, l0, z0], [f1, l0, z0], [f1, l1, z0], [f0, l1, z0]], m, [[f0, l0], [f1, l0], [f1, l1], [f0, l1]], [0, 0, -1], true);
  };
  /** Tronco de cono entre dos puntos cualesquiera. */
  const max2 = (a, b) => (a > b ? a : b);
  const tube = (a, b, ra, rb, m, n = 10, caps = true, cap = m) => {
    id++;
    if (S < 4) n = Math.min(n, max2(ra, rb) > 0.14 ? 12 : 5); else if (S < 8 && n > 6) n = Math.max(6, Math.round(n * 0.7));
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const e = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const g = cross(d, e);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const slope = (ra - rb) / (L || 1);
    const ring = (c, r, t) => { const [x, y] = [Math.cos(t), Math.sin(t)]; return [c[0] + (e[0] * x + g[0] * y) * r, c[1] + (e[1] * x + g[1] * y) * r, c[2] + (e[2] * x + g[2] * y) * r]; };
    const out = (t) => { const [x, y] = [Math.cos(t), Math.sin(t)]; return [e[0] * x + g[0] * y + d[0] * slope, e[1] * x + g[1] * y + d[1] * slope, e[2] * x + g[2] * y + d[2] * slope]; };
    const turns = Array.from({ length: n + 1 }, (_, i) => (i / n) * Math.PI * 2);
    const [A, B, O] = [turns.map((t) => ring(a, ra, t)), turns.map((t) => ring(b, rb, t)), turns.map(out)];
    for (let i = 0; i < n; i++) {
      const t = turns[i];
      const u = turns[i + 1];
      const s = [(i / n) * Math.PI * 2 * Math.max(ra, rb), ((i + 1) / n) * Math.PI * 2 * Math.max(ra, rb)];
      poly([A[i], A[i + 1], B[i + 1], B[i]], m, [[s[0], 0], [s[1], 0], [s[1], L], [s[0], L]], [O[i], O[i + 1], O[i + 1], O[i]], true, caps);
      if (!caps) continue;
      if (rb > 0) poly([b, B[i], B[i + 1]], cap, [[0, 0], [Math.cos(t) * rb, Math.sin(t) * rb], [Math.cos(u) * rb, Math.sin(u) * rb]], d, true);
      if (ra > 0) poly([a, A[i], A[i + 1]], cap, [[0, 0], [Math.cos(t) * ra, Math.sin(t) * ra], [Math.cos(u) * ra, Math.sin(u) * ra]], [-d[0], -d[1], -d[2]], true);
    }
  };
  /** Elipsoide, entero o una parte (`cut`: ángulos desde arriba). */
  const ball = (c, r, m, n = 8, cut = [0, Math.PI]) => {
    id++;
    const [a, b, d] = typeof r === 'number' ? [r, r, r] : r;
    if (S < 4) n = Math.min(n, max2(a, d) > 0.14 ? 7 : 4);
    const point = (t, u) => { const s = Math.sin(t); const q = [s * Math.cos(u), s * Math.sin(u), Math.cos(t)]; return [[c[0] + q[0] * a, c[1] + q[1] * b, c[2] + q[2] * d], norm([q[0] / a, q[1] / b, q[2] / d])]; };
    const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n * 2 + 1 }, (_, j) => point(cut[0] + ((cut[1] - cut[0]) * i) / n, (j / n) * Math.PI)));
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const t0 = cut[0] + ((cut[1] - cut[0]) * i) / n;
      const t1 = cut[0] + ((cut[1] - cut[0]) * (i + 1)) / n;
      const u0 = (j / n) * Math.PI;
      const u1 = ((j + 1) / n) * Math.PI;
      const q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
      poly(q.map((v) => v[0]), m, [[u0, t0], [u0, t1], [u1, t1], [u1, t0]], q.map((v) => v[1]), true, cut[1] - cut[0] > 3);
    }
  };
  const path = (pts, r, m, n = 6) => group(() => { for (let i = 0; i + 1 < pts.length; i++) tube(pts[i], pts[i + 1], r, r, m, n, true); });
  /** Silueta plana (en f, l) levantada de z0 a z1. */
  const slab = (P, z0, z1, m, top = m) => {
    id++;
    poly(P.map((p) => [p[0], p[1], z1]), top, P.map((p) => [p[0], p[1]]), [0, 0, 1], true);
    let run = 0;
    const turnWay = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      poly([[...p, z0], [...q, z0], [...q, z1], [...p, z1]], m, [[run, z0], [run + len, z0], [run + len, z1], [run, z1]], [(q[1] - p[1]) * turnWay, (p[0] - q[0]) * turnWay, 0], true);
      run += len;
    });
  };
  /** Farol o foco que alumbra lo que tiene cerca (solo de noche). */
  const lamp = (p, r = 0.5, k = 2.2, g = 0.3, drop = 0) => { if (night) lamps.push({ p: world(pt(p)), r, k, g, drop }); }; // g: fuerza del charco en el suelo; drop: altura de una farola, que además lleva halo
  /** Volumen macizo del edificio: por aquí se rompe cuando recibe daños. */
  const mass = (f0, f1, l0, l1, z0, z1) => { const [a, b] = [world([f0, l0, 0]), world([f1, l1, 0])]; masses.push([a[0], b[0], a[1], b[1], z0 * ZK, z1 * ZK]); };

  // ---- del volumen a los píxeles ----
  const C = { a: 0, b: 0, f: 0, l: 0, u: 0, v: 0, z: 0, nx: 0, ny: 0, nz: 1, r: 0, s: 0, e: 0, t: -1, px: 1 / (TILE * S), x: 0, y: 0, k: 1 };

  /** Coeficientes para saber (profundidad, a, b, normal) en cualquier píxel del triángulo. */
  const gradient = (X, Y, val) => {
    const det = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(det) < 1e-7) return null;
    const d1 = val[1] - val[0];
    const d2 = val[2] - val[0];
    const gx = (d1 * (Y[2] - Y[0]) - d2 * (Y[1] - Y[0])) / det;
    const gy = (d2 * (X[1] - X[0]) - d1 * (X[2] - X[0])) / det;
    return [val[0] - gx * X[0] - gy * Y[0], gx, gy];
  };

  /** Recorre los píxeles de un triángulo por renglones. */
  const scan = (X, Y, w, h, each) => {
    const y0 = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2]) - 0.5));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(Y[0], Y[1], Y[2]) - 0.5) - 1);
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 3; i++) {
        const j = i === 2 ? 0 : i + 1;
        if ((Y[i] > cy) === (Y[j] > cy)) continue;
        const x = X[i] + ((X[j] - X[i]) * (cy - Y[i])) / (Y[j] - Y[i]);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      if (lo > hi) continue;
      const x0 = Math.max(0, Math.ceil(lo - 0.5));
      const x1 = Math.min(w - 1, Math.ceil(hi - 0.5) - 1);
      if (x1 >= x0) each(y, x0, x1);
    }
  };

  /** Lo que hace falta para colorear una cara: se calcula la primera vez que se ve un píxel suyo. */
  const ready = (t) => {
    const { g, uv, soft } = t;
    const { X, Y } = g;
    if (uv) { g.a = gradient(X, Y, [uv[0][0], uv[1][0], uv[2][0]]); g.b = gradient(X, Y, [uv[0][1], uv[1][1], uv[2][1]]); }
    if (soft) g.n = [0, 1, 2].map((i) => gradient(X, Y, [soft[0][i], soft[1][i], soft[2][i]]));
    g.ready = true;
    return g;
  };
  /** ¿Cae algún centro de píxel en la caja del triángulo? Las piezas diminutas ni se miran. */
  const misses = (a, b, c, d, e, f, w, h) => {
    const x0 = Math.ceil(Math.min(a, b, c) - 0.5);
    const x1 = Math.ceil(Math.max(a, b, c) - 0.5) - 1;
    if (x1 < x0 || x1 < 0 || x0 >= w) return true;
    const y0 = Math.ceil(Math.min(d, e, f) - 0.5);
    const y1 = Math.ceil(Math.max(d, e, f) - 0.5) - 1;
    return y1 < y0 || y1 < 0 || y0 >= h;
  };

  const fill = (t, x, y, s) => {
    const cx = x + 0.5;
    const cy = y + 0.5;
    const d = (cx / S - ox) / 16;
    const u = (s + d) / 2;
    const v = (s - d) / 2;
    C.u = u;
    C.v = v;
    if (front === 'u') { C.f = u; C.l = v; } else { C.f = v; C.l = u; }
    C.z = (s * 8 - (cy / S - oy)) / ZK;
    const g = t.g.ready ? t.g : ready(t);
    if (g.a) { C.a = g.a[0] + g.a[1] * cx + g.a[2] * cy; C.b = g.b[0] + g.b[1] * cx + g.b[2] * cy; } else { C.a = C.f + C.l; C.b = C.z; }
    if (g.n) {
      const a = g.n[0][0] + g.n[0][1] * cx + g.n[0][2] * cy;
      const b = g.n[1][0] + g.n[1][1] * cx + g.n[1][2] * cy;
      const c = g.n[2][0] + g.n[2][1] * cx + g.n[2][2] * cy;
      const k = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
      C.nx = a * k; C.ny = b * k; C.nz = c * k;
    } else { C.nx = t.n[0]; C.ny = t.n[1]; C.nz = t.n[2]; }
    C.r = t.m.r;
    C.s = 0;
    C.e = 0;
    C.t = -1;
    C.x = x;
    C.y = y;
  };

  /** Dibuja todo en las capas. Devuelve la sombra sobre el suelo (para que los vecinos busquen el sol o la sombra). */
  const render = () => {
    const N = pw * ph;
    const depth = new Float32Array(N).fill(-1);
    const who = new Int32Array(N);
    // --- qué triángulo se ve en cada píxel ---
    const prep = (t) => {
      const [a, b, c] = t.p;
      const xa = (ox + (a[0] - a[1]) * 16) * S;
      const xb = (ox + (b[0] - b[1]) * 16) * S;
      const xc = (ox + (c[0] - c[1]) * 16) * S;
      const ya = (oy + (a[0] + a[1]) * 8 - a[2] * ZK) * S;
      const yb = (oy + (b[0] + b[1]) * 8 - b[2] * ZK) * S;
      const yc = (oy + (c[0] + c[1]) * 8 - c[2] * ZK) * S;
      if (misses(xa, xb, xc, ya, yb, yc, pw, ph)) return null;
      const X = [xa, xb, xc];
      const Y = [ya, yb, yc];
      const s = gradient(X, Y, [a[0] + a[1], b[0] + b[1], c[0] + c[1]]);
      if (!s) return null;
      t.g = { X, Y, s, a: null, b: null, n: null, ready: false };
      return t.g;
    };
    const glass = [];
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if (t.hidden) continue;
      const g = prep(t);
      if (!g) continue;
      if (t.m.glass) { glass.push(t); continue; }
      const { s } = g;
      const holes = t.m.holes;
      scan(g.X, g.Y, pw, ph, (y, x0, x1) => {
        let d = s[0] + s[1] * (x0 + 0.5) + s[2] * (y + 0.5);
        for (let x = x0, k = y * pw + x0; x <= x1; x++, k++, d += s[1]) {
          if (d <= depth[k]) continue;
          if (holes) { fill(t, x, y, d); if (t.m.fn(C) === false) continue; }
          depth[k] = d;
          who[k] = i + 1;
        }
      });
    }

    // --- mapa de sombras: lo primero que toca cada rayo de sol ---
    const LX = norm(cross([0, 0, 1], SUN));
    const LY = cross(SUN, LX);
    const q = S * 14;
    let sun = null;
    if (!night) {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      const flat = new Float64Array(tris.length * 6); // cada triángulo visto desde el sol
      for (let i = 0; i < tris.length; i++) {
        const t = tris[i];
        t.sun = null;
        if (t.m.noShadow || t.m.glass) continue;
        t.sun = flat;
        for (let k = 0, at = i * 6; k < 3; k++, at++) {
          const c = t.p[k];
          const x = (c[0] * LX[0] + c[1] * LX[1] + c[2] * LX[2]) * q;
          const y = (c[0] * LY[0] + c[1] * LY[1] + c[2] * LY[2]) * q;
          flat[at] = x;
          flat[at + 3] = y;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      const sw = Math.max(1, Math.ceil(x1 - x0) + 2);
      const sh = Math.max(1, Math.ceil(y1 - y0) + 2);
      if (Number.isFinite(sw * sh) && sw * sh < 6e6) {
        const map = new Float32Array(sw * sh).fill(-1e9);
        for (let i = 0, at = 0; i < tris.length; i++, at += 6) {
          const { sun: seen, p } = tris[i];
          if (!seen) continue;
          const xa = seen[at] - x0 + 1;
          const xb = seen[at + 1] - x0 + 1;
          const xc = seen[at + 2] - x0 + 1;
          const ya = seen[at + 3] - y0 + 1;
          const yb = seen[at + 4] - y0 + 1;
          const yc = seen[at + 5] - y0 + 1;
          if (misses(xa, xb, xc, ya, yb, yc, sw, sh)) continue;
          const X = [xa, xb, xc];
          const Y = [ya, yb, yc];
          const g = gradient(X, Y, [dot(p[0], SUN), dot(p[1], SUN), dot(p[2], SUN)]);
          if (!g) continue;
          scan(X, Y, sw, sh, (y, a, b) => {
            let d = g[0] + g[1] * (a + 0.5) + g[2] * (y + 0.5);
            for (let x = a, k = y * sw + a; x <= b; x++, k++, d += g[1]) if (d > map[k]) map[k] = d;
          });
        }
        // bloques de 8 × 8 del mapa que tienen algo dentro o al lado: en los demás da el sol sin mirar más
        const bw = (sw >> 3) + 3;
        const bh = (sh >> 3) + 3;
        const some = new Uint8Array(bw * bh);
        for (let y = 0, k = 0; y < sh; y++) for (let x = 0; x < sw; x++, k++) if (map[k] > -1e9) some[((y >> 3) + 1) * bw + (x >> 3) + 1] = 1;
        const busy = widen(some, bw, bh);
        sun = (u, v, z, bias) => {
          const X = (u * LX[0] + v * LX[1] + z * LX[2]) * q - x0 + 1;
          const Y = (u * LY[0] + v * LY[1] + z * LY[2]) * q - y0 + 1;
          const bx = (Math.floor(X) >> 3) + 1;
          const by = (Math.floor(Y) >> 3) + 1;
          if (bx < 0 || by < 0 || bx >= bw || by >= bh || !busy[by * bw + bx]) return 1;
          const d = u * SUN[0] + v * SUN[1] + z * SUN[2] + bias;
          let lit = 0;
          for (let i = 0; i < 4; i++) {
            const x = Math.floor(X + (i & 1 ? 0.6 : -0.6));
            const y = Math.floor(Y + (i & 2 ? 0.6 : -0.6));
            if (x < 0 || y < 0 || x >= sw || y >= sh || map[y * sw + x] < d) lit += 0.25;
          }
          return lit;
        };
      }
    }

    // --- luz de cada píxel ---
    const val = new Float32Array(N);
    const tone = new Uint16Array(N);
    const flags = new Uint8Array(N); // 1 liso, 2 dentro de casa, 4 luz propia, 8 cristal
    const up = new Float32Array(N);
    const warm = night ? new Float32Array(N) : null;
    const rings = [];
    for (const [R, w] of [[0.022, 0.62], [0.085, 0.8]]) for (let i = 0; i < 3; i++) {
      const t = (i / 3) * Math.PI + R * 30;
      const r = Math.max(1, R * TILE * S);
      rings.push([Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r), w / 3, (r / (TILE * S)) * 1.9]);
    }
    const half = norm([SUN[0] + CAM[0], SUN[1] + CAM[1], SUN[2] + CAM[2]]);
    const geo = o.survey ? (body.geo = new Float32Array(N * 4)) : null;
    const panes = new Uint8Array(N);
    const glints = [];
    for (let y = 0, k = 0; y < ph; y++) for (let x = 0; x < pw; x++, k++) {
      if (!who[k]) continue;
      const t = tris[who[k] - 1];
      const m = t.m;
      fill(t, x, y, depth[k]);
      if (m.fn) m.fn(C);
      let { nx, ny, nz } = C;
      if (nx * CAM[0] + ny * CAM[1] + nz * CAM[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      // nieve cuajada en lo que mira hacia arriba
      if (snow > 0.02 && nz > 0.35 && m.snow && !m.indoor && !C.e) {
        const n = 0.5 + (noise(C.u * 2.3, C.v * 2.3, seed + 5) - 0.5) * 1.2 + (noise(C.u * 13, C.v * 13 + C.z * 9, seed + 6) - 0.5) * 0.5;
        if (n < snow * (0.75 + nz * 0.45)) { C.r = SNOWY; C.s = C.s * 0.3 - 0.8 + (noise(C.u * 6, C.v * 6 + C.z * 5, seed + 9) - 0.4) * 1.3; }
      }
      // huecos y cantos: se compara la profundidad con la de los vecinos a un lado y a otro
      let cave = 0;
      for (let i = 0; i < 6; i++) {
        const r = rings[i];
        const xa = x + r[0];
        const ya = y + r[1];
        const xb = x - r[0];
        const yb = y - r[1];
        if (xa < 0 || xb < 0 || ya < 0 || yb < 0 || xa >= pw || xb >= pw || ya >= ph || yb >= ph) continue;
        const lim = r[3];
        let a = depth[yb * pw + xb] - depth[k];
        let b = depth[ya * pw + xa] - depth[k];
        a = a < -lim || a > lim * 3 ? (a < 0 ? -lim : lim) : a > lim ? lim : a;
        b = b < -lim || b > lim * 3 ? (b < 0 ? -lim : lim) : b > lim ? lim : b;
        const c = (a + b) / (2 * lim);
        cave += (c < -0.35 ? -0.35 : c) * r[2];
      }
      const ao = Math.max(-0.35, Math.min(1.7, cave * 1.5));
      const nl = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
      let value;
      let lit = 0;
      if (m.indoor) value = (night ? 3.6 : 2.9) + 0.6 * nz - ao * 0.6;
      else if (night) value = 2.75 + 0.6 * nz + 1.1 * nl + 0.3 * Math.max(0, nx) - ao * 0.85;
      else {
        lit = nl > 0.02 ? (sun ? sun(C.u + nx * 0.012, C.v + ny * 0.012, C.z + nz * 0.012, 0.012) : 1) : 0;
        value = 2.3 + 0.3 * nz + 0.55 * Math.max(0, nx) + 3.05 * nl * lit - ao * (lit > 0.5 ? 0.75 : 1);
        if (m.gloss) {
          const h = Math.max(0, nx * half[0] + ny * half[1] + nz * half[2]);
          const g = 1 - Math.max(0, nx * CAM[0] + ny * CAM[1] + nz * CAM[2]);
          value += lit * m.gloss * Math.pow(h, 24) * 3 + m.gloss * g * g * 0.9;
        }
      }
      if (warm) for (const L of lamps) {
        const [a, b, c] = [L.p[0] - C.u, L.p[1] - C.v, L.p[2] - C.z];
        const d = Math.sqrt(a * a + b * b + c * c);
        if (d > L.r) continue;
        const p = (0.35 + 0.65 * Math.max(0, (nx * a + ny * b + nz * c) / (d || 1))) * (1 - d / L.r) ** 1.4 * L.k;
        value += p;
        warm[k] = Math.max(warm[k], Math.min(0.6, p * 0.25));
      }
      value += S < 4 ? C.s * 0.45 : C.s; // de lejos las juntas se funden: si no, el muro hormiguea
      if (C.t >= 0) value = C.t - (!night && lit < 0.5 ? 0.35 : 0); // tono fijo: cristales
      if (C.e) value = Math.max(value, C.e);
      val[k] = value;
      tone[k] = C.r;
      up[k] = nz;
      flags[k] = (t.soft && !m.flat ? 1 : 0) | (m.indoor ? 2 : 0) | (C.e ? 4 : 0);
      if (m.pane && (m.pane < 2 || C.g)) { // pane: 2 = pared con ventanas pintadas: solo es cristal donde el material pone c.g
        panes[k] = 1;
        if (!night && lit > 0.5 && glints.length < 12 && hash(x, y, seed + 53) < 0.002) glints.push({ x: (x + 0.5) / S - ox, y: (y + 0.5) / S - oy });
      }
      if (geo) {
        geo[k * 4] = C.u;
        geo[k * 4 + 1] = C.v;
        geo[k * 4 + 2] = C.z * ZK;
        geo[k * 4 + 3] = (Math.abs(nz) > 0.95 ? 3 : Math.abs(nz) > 0.1 ? 4 : ny >= nx ? 1 : 2) + (m.small || !masses.some((q) => C.u > q[0] - 0.05 && C.u < q[1] + 0.05 && C.v > q[2] - 0.05 && C.v < q[3] + 0.05) ? 10 : 0); // +10: enseres de la parcela
      }
    }

    // --- tonos, contornos y cantos iluminados ---
    const out = body.data;
    const lights = night ? new Uint8Array(N) : null;
    const thin = S >= 8 ? 1 : S >= 4 ? 0.72 : 0.45;
    for (let y = 0, k = 0; y < ph; y++) for (let x = 0; x < pw; x++, k++) {
      if (!who[k]) continue;
      const t = tris[who[k] - 1];
      const d = depth[k];
      const edge = t.m.edge;
      let value = val[k];
      let line = 0;
      if (edge) for (let i = 0; i < 4; i++) {
        const xx = x + (i === 0 ? 1 : i === 1 ? -1 : 0);
        const yy = y + (i === 2 ? 1 : i === 3 ? -1 : 0);
        const j = xx < 0 || yy < 0 || xx >= pw || yy >= ph ? -1 : yy * pw + xx;
        if (j < 0 || !who[j]) { line = 1.7; break; }
        if (depth[j] < d - 0.03 && tris[who[j] - 1].id !== t.id) line = Math.max(line, depth[j] < d - 0.09 ? 1.6 : 0.85);
      }
      if (line) value = Math.min(value, 3.7) - line * edge * thin;
      else if (edge && y > 0) {
        const j = k - pw;
        if (who[j] && tris[who[j] - 1].id === t.id && Math.abs(depth[j] - d) < 0.02 && up[j] > up[k] + 0.45) value += 0.8;
      }
      value = value < 0 ? 0 : value > 6 ? 6 : value;
      const i = Math.floor(value);
      const f = value - i;
      const step = Math.min(6, (flags[k] & 1 ? f > 0.57 || (f > 0.47 && ((x + y) & 1)) : f >= 0.5) ? i + 1 : i);
      let c = ramps[tone[k]][step];
      if (night) {
        const w = flags[k] & 4 ? 0 : warm[k];
        if (w) c = blend(c, [Math.min(255, c[0] * 1.15), c[1] * 0.95, c[2] * 0.62], Math.min(1, Math.round(w * 8) / 5));
        if (flags[k] & 4) { lights[k] = 1; if (t.m.pane) c = [Math.min(255, c[0] * 0.72 + 88), c[1] * 0.74 + 46, c[2] * 0.58]; } // la bombilla tiñe el cuarto
      }
      const n = k * 4;
      out[n] = c[0];
      out[n + 1] = c[1];
      out[n + 2] = c[2];
      out[n + 3] = 255;
    }

    // --- cristales sueltos encima (barandillas, invernaderos) ---
    for (const t of glass) {
      const { s } = t.g;
      scan(t.g.X, t.g.Y, pw, ph, (y, x0, x1) => {
        let d = s[0] + s[1] * (x0 + 0.5) + s[2] * (y + 0.5);
        for (let x = x0, k = y * pw + x0; x <= x1; x++, k++, d += s[1]) {
          if (d <= depth[k]) continue;
          fill(t, x, y, d);
          const g = t.m.glass(C, night);
          if (!g) continue;
          const n = k * 4;
          const under = out[n + 3] ? [out[n], out[n + 1], out[n + 2]] : ground.data[n + 3] ? [ground.data[n], ground.data[n + 1], ground.data[n + 2]] : g[0];
          const c = blend(under, g[0], g[1]);
          out[n] = c[0]; out[n + 1] = c[1]; out[n + 2] = c[2]; out[n + 3] = 255;
          if (!who[k] || d - depth[k] > 0.05) panes[k] = panes[k] || 1;
          depth[k] = d;
          who[k] = -1;
        }
      });
    }

    // --- sombra y apoyo sobre el suelo ---
    const shade = new Uint8Array(N);
    const gd = ground.data;
    const foot = Math.max(1, Math.round(S * 0.4));
    // solo hay apoyo cerca de algo dibujado: el resto del suelo no se compara con sus vecinos
    const cell = foot * 6;
    const cw = Math.ceil(pw / cell);
    const ch = Math.ceil(ph / cell);
    const full = new Uint8Array(cw * ch);
    for (let y = 0, k = 0; y < ph; y++) for (let x = 0, r = Math.floor(y / cell) * cw; x < pw; x++, k++) if (who[k]) full[r + Math.floor(x / cell)] = 1;
    const close = widen(full, cw, ch);
    for (let y = 0, k = 0; y < ph; y++) for (let x = 0; x < pw; x++, k++) {
      const n = k * 4;
      if (who[k] || (gd[n + 3] < 255 && (!o.bare || gd[n + 3] || !sun))) continue;
      const s = ((y + 0.5) / S - oy) / 8;
      const d = ((x + 0.5) / S - ox) / 16;
      const [u, v] = [(s + d) / 2, (s - d) / 2];
      const dark = sun ? 1 - sun(u, v, 0, 0.004) : 0;
      let near = 0;
      if (close[Math.floor(y / cell) * cw + Math.floor(x / cell)]) for (let i = 1; i <= 3; i++) {
        const r = foot * i;
        for (let j = 0; j < 4; j++) {
          const xx = x + (j === 0 ? r * 2 : j === 1 ? -r * 2 : 0);
          const yy = y + (j === 2 ? r : j === 3 ? -r : 0);
          if (xx < 0 || yy < 0 || xx >= pw || yy >= ph) continue;
          const q2 = yy * pw + xx;
          if (who[q2] && Math.abs(depth[q2] - s) < 0.14) near++;
        }
      }
      if (dark >= 0.5) shade[k] = 1;
      if (!gd[n + 3]) { if (dark >= 0.5) { gd[n] = 27; gd[n + 1] = 32; gd[n + 2] = 56; gd[n + 3] = 92; } continue; } // sin suelo propio: solo la mancha de sombra
      let mixK = (dark >= 0.5 ? 0.4 : 0) + Math.min(3, near) * 0.07;
      if (mixK) { mixK = Math.min(0.55, mixK); for (let i = 0; i < 3; i++) gd[n + i] += (COOL[i] - gd[n + i]) * mixK; }
      if (night) for (const L of lamps) {
        const r = Math.hypot(L.p[0] - u, L.p[1] - v, L.p[2]);
        if (r < L.r * 1.3) { const w = Math.round((1 - r / (L.r * 1.3)) * 5) / 5 * L.g; for (let i = 0; i < 3; i++) gd[n + i] += (WARM[i] - gd[n + i]) * w; }
      }
    }

    for (const L of lamps) if (L.drop) addLamp(body, body.ox + (L.p[0] - L.p[1]) * 16 + 0.5, body.oy + (L.p[0] + L.p[1]) * 8 - L.p[2] * ZK, L.drop * ZK);
    body.zbuf = depth; // lo plano que se pinte después queda detrás de lo que tenga delante
    body.paneMap = panes;
    body.lights = lights;
    if (body.dep) for (let k = 0; k < N; k++) if (who[k]) { body.dep[k] = depth[k]; body.tick[k] = 1; }
    if (o.survey) body.casters = masses;
    return { shade, glints, tris: tris.length };
  };

  /** Pinta sobre el volumen un dibujo plano (persona, coche, árbol) que está en la parcela a (f, l). */
  const stamp = (f, l, draw, extra = 0.04) => {
    const key = f + l + extra;
    const old = stage.key;
    stage.key = f + l;
    body.zkey = key;
    draw();
    body.zkey = 0;
    stage.key = old;
  };

  return { at, turn, onWall, group, mat, poly, box, tube, ball, path, slab, lamp, mass, render, stamp, S, night, snow, seed, look: o.look, front, count: () => tris.length };
}
