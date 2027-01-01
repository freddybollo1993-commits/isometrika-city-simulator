/**
 * EDIFICIOS DAÑADOS
 * Rompe un edificio ya dibujado usando su volumen real: cada píxel del arte fino sabe a qué punto (u, v, z)
 * pertenece, así que se puede quitar una esquina y enseñar lo que hay detrás (paredes por dentro, pisos,
 * hierros) en vez de pintar rayas encima. Grados:
 *   1 grietas y algún cristal roto; si es bajo, además, una esquina mordida y un claro de tejas · 2 desconchones con el ladrillo a la vista, ventanas tapiadas, un agujero
 *   en la cubierta y cascotes · 3 se ha caído una esquina, el resto se inclina apuntalado y hay cinta de
 *   peligro: puede venirse abajo · 4 ruina: muros a media altura y un montón de escombros.
 * Trabaja a densidad 4 o 2; para la 1, pixel-buildings.js reduce la 2.
 */

import { hex, hash01, mix } from './pixel-canvas.js';

const G = 32; // celdas del plano por casilla
const G2 = G / 2;
const PAPERS = ['#d9c9a3', '#a9bfa6', '#a8b6c9', '#c9a7a0', '#c7bfb4'].map(hex); // paredes por dentro
const FLOORS = ['#8c6a48', '#7d8088', '#9a7b57'].map(hex);
const BRICK = ['#9c4f3a', '#b0604a', '#84402f'].map(hex);
const MORTAR = hex('#c3b6a4');
const CONCRETE = ['#a7a9ad', '#8a8d93', '#6a6d74'].map(hex);
const WOOD = ['#a9773f', '#835628', '#5c3a1b'].map(hex);
const RUST = hex('#7a3f26');
const DARK = hex('#1d1a20');
const DUST = hex('#8f877c');

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const tint = (c, f) => [clamp(c[0] * f, 0, 255), clamp(c[1] * f, 0, 255), clamp(c[2] * f, 0, 255), 255];

/** Ruido suave en [0, 1]. */
function noise(x, y, seed) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [smooth(x - i), smooth(y - j)];
  const top = hash01(i, j, seed) * (1 - a) + hash01(i + 1, j, seed) * a;
  const low = hash01(i, j + 1, seed) * (1 - a) + hash01(i + 1, j + 1, seed) * a;
  return top * (1 - b) + low * b;
}

// ---------------------------------------------------------------------------
// Volumen del edificio
// ---------------------------------------------------------------------------

/** Cuerpos macizos: los prismas grandes desde el suelo y los que se apoyan encima. */
function bodies(casters, geo, size) {
  const big = casters.filter((c) => !c[6] && c[1] - c[0] >= 0.5 && c[3] - c[2] >= 0.5);
  const list = big.filter((c) => c[4] <= 1 && c[5] >= 7);
  if (list.length) list.push(...casters.filter((c) => !c[6] && !big.includes(c) && c[4] <= 1 && c[5] >= 14 && c[1] - c[0] >= 0.34 && c[3] - c[2] >= 0.34)); // torres estrechas adosadas
  for (let n = 0; n < 3; n++) {
    for (const c of big) {
      if (list.includes(c) || c[5] - c[4] < 4) continue;
      const mid = [(c[0] + c[1]) / 2, (c[2] + c[3]) / 2];
      if (list.some((b) => Math.abs(b[5] - c[4]) < 1.6 && mid[0] > b[0] && mid[0] < b[1] && mid[1] > b[2] && mid[1] < b[3])) list.push(c);
    }
  }
  if (list.length) return list.map((c) => c.slice(0, 6));
  // casas: sus paredes son caras sueltas; se deduce el prisma de las dos mayores
  const walls = [new Map(), new Map()];
  for (let i = 0; i < geo.length; i += 4) {
    const k = geo[i + 3];
    if (k !== 1 && k !== 2) continue;
    const plane = Math.round((k === 1 ? geo[i + 1] : geo[i]) * 64);
    const a = k === 1 ? geo[i] : geo[i + 1];
    let w = walls[k - 1].get(plane);
    if (!w) walls[k - 1].set(plane, (w = { n: 0, a0: Infinity, a1: -Infinity, z: 0, at: plane / 64 }));
    w.n++;
    w.a0 = Math.min(w.a0, a); w.a1 = Math.max(w.a1, a); w.z = Math.max(w.z, geo[i + 2]);
  }
  const [left, right] = walls.map((m) => [...m.values()].sort((p, q) => q.n - p.n)[0]);
  if (!left || !right || left.z < 7 || left.a1 - left.a0 < 0.3 || right.a1 - right.a0 < 0.3) return [];
  return [[Math.max(0, Math.min(left.a0, right.at - 0.3)), right.at, Math.max(0, Math.min(right.a0, left.at - 0.3)), Math.min(size, left.at), 0, Math.max(left.z, right.z)]];
}

/** Altura de la cubierta en cada celda del plano y dónde hay muro. */
function plan(list, geo, cells) {
  const top = new Float32Array(cells * cells);
  const wall = new Uint8Array(cells * cells);
  for (const [u0, u1, v0, v1, , z1] of list) {
    for (let j = Math.floor(v0 * G); j < v1 * G && j < cells; j++) for (let i = Math.floor(u0 * G); i < u1 * G && i < cells; i++) if (i >= 0 && j >= 0) top[j * cells + i] = Math.max(top[j * cells + i], z1);
  }
  const roof = new Float32Array(cells * cells);
  for (let n = 0; n < geo.length; n += 4) { // faldones de tejado
    if (geo[n + 3] % 10 !== 4) continue;
    const [i, j] = [Math.floor(geo[n] * G), Math.floor(geo[n + 1] * G)];
    if (i < 0 || j < 0 || i >= cells || j >= cells) continue;
    const q = j * cells + i;
    if (top[q] && geo[n + 2] > top[q] - 1) roof[q] = Math.max(roof[q], geo[n + 2]);
  }
  const main = list[0];
  if (main) {
    const [ci, cj] = [(main[0] + main[1]) * G, (main[2] + main[3]) * G];
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { // la vertiente que no se ve es la simétrica
      const q = j * cells + i;
      if (!top[q]) continue;
      const [mi, mj] = [clamp(Math.round(ci - i - 1), 0, cells - 1), clamp(Math.round(cj - j - 1), 0, cells - 1)];
      const z = Math.max(roof[q], roof[j * cells + mi], roof[mj * cells + i], roof[mj * cells + mi]);
      if (z) top[q] = z;
    }
  }
  const at = (i, j) => (i < 0 || j < 0 || i >= cells || j >= cells ? 0 : top[j * cells + i]);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const h = at(i, j);
    if (!h) continue;
    for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (h - at(i + a, j + b) > 9) wall[j * cells + i] = 1;
  }
  if (main) { // tabiques
    const [mi, mj] = [Math.floor((main[0] * 0.45 + main[1] * 0.55) * G), Math.floor((main[2] * 0.5 + main[3] * 0.5) * G)];
    for (let q = 0; q < cells; q++) for (let w = 0; w < 2; w++) {
      if (at(mi + w, q) && !wall[q * cells + mi + w]) wall[q * cells + mi + w] = 2;
      if (at(q, mj + w) && !wall[(mj + w) * cells + q]) wall[(mj + w) * cells + q] = 2;
    }
  }
  return { top, wall };
}

// ---------------------------------------------------------------------------
// Fachada: grietas, desconchones y cristales
// ---------------------------------------------------------------------------

const [CRACK, RIM, BARE, LIP] = [1, 2, 3, 4];

/** Mapa de una orientación de pared (a = distancia a lo largo ×16, z) en píxeles reales. */
function faceMap(size, H, tier, seed, S, [a0, a1]) {
  const w = Math.ceil(size * 16 * S);
  const h = Math.ceil((H + 2) * S);
  const map = new Uint8Array(w * h);
  const put = (x, y, k) => { if (x >= 0 && y >= 0 && x < w && y < h && !(k === RIM && map[y * w + x])) map[y * w + x] = k; };
  const spots = Math.round(size * (1.2 + tier * 1.3) + H / 14);
  const blobs = [];
  const walk = (x, y, dir, len, thick, depth) => {
    for (let s = 0; s < len; s++) {
      const n = hash01(s >> 2, depth * 31 + Math.floor(x), seed + 3);
      x += dir[0] + (n < 0.4 ? -1 : n > 0.6 ? 1 : 0) * 0.8;
      y += dir[1] * (0.55 + n * 0.6);
      const t = s < len * 0.55 ? thick : 1;
      for (let q = 0; q < t; q++) put(Math.floor(x) + q, Math.floor(y), CRACK);
      put(Math.floor(x) + t, Math.floor(y), RIM);
      if (depth < 2 && s > 1.5 * S && hash01(s, depth, seed + Math.floor(x) * 7) < 0.045) walk(x, y, [dir[0] + (n < 0.5 ? -0.9 : 0.9), dir[1] * 0.7], len * 0.45, 1, depth + 1);
    }
  };
  for (let k = 0; k < spots; k++) {
    const x = hash01(k, 1, seed + 5) * w;
    const down = hash01(k, 2, seed + 5) < 0.6;
    const y = down ? h * (0.7 + 0.3 * hash01(k, 3, seed + 5)) : h * 0.25 * hash01(k, 3, seed + 5);
    walk(x, y, [(hash01(k, 4, seed + 5) - 0.5) * 1.1, down ? -1 : 1], (8 + hash01(k, 5, seed + 5) * 9) * S * (0.75 + tier * 0.17), S > 2 ? 3 : 1, 0);
    if (hash01(k, 6, seed + 5) < [0, 0.3, 0.42, 0.5, 0.5][tier]) blobs.push([x, y + (down ? -1 : 1) * 4 * S * hash01(k, 7, seed + 5), (3 + hash01(k, 8, seed + 5) * 4.5) * S * [0, 0.6, 1, 1.2, 1.2][tier]]);
  }
  if (tier < 4) { // la grieta maestra: baja en zigzag por toda la fachada y se abre al empeorar
    let x = (a0 + (a1 - a0) * (0.3 + 0.4 * hash01(1, 1, seed + 41))) * 16 * S;
    let dir = hash01(1, 2, seed + 41) < 0.5 ? -1 : 1;
    const wide = Math.max(1, Math.round([0, 0.5, 0.8, 1.3][tier] * S));
    for (let y = h - 1, k = 0; y > h * [0, 0.4, 0.2, 0][tier]; k++, dir = -dir) {
      const leg = (3 + 4 * hash01(k, 3, seed + 41)) * S;
      const slope = 0.45 + 0.7 * hash01(k, 4, seed + 41);
      for (let q = 0; q < leg && y > 0; q++, y--, x += dir * slope) {
        const t = Math.max(1, Math.round(wide * (0.6 + 0.4 * (y / h))));
        for (let i = 0; i < t; i++) put(Math.floor(x) + i, y, CRACK);
        put(Math.floor(x) + t, y, RIM);
      }
    }
  }
  for (const [bx, by, r] of blobs) {
    for (let y = Math.floor(by - r); y <= by + r; y++) for (let x = Math.floor(bx - r * 1.3); x <= bx + r * 1.3; x++) {
      const d = Math.hypot((x - bx) / 1.3, y - by) / r + (noise((x / S) * 0.8, y / S, seed + 9) - 0.5) * 0.9;
      if (d < 0.78) put(x, y, BARE);
      else if (d < 0.95 && x >= 0 && y >= 0 && x < w && y < h && map[y * w + x] !== BARE) put(x, y, LIP);
    }
  }
  return (a, z) => {
    const [x, y] = [Math.floor(a * S), Math.floor(z * S)];
    return x < 0 || y < 0 || x >= w || y >= h ? 0 : map[y * w + x];
  };
}

/** Ladrillo a la vista bajo el revoco. */
function brickAt(a, z, lit, seed) {
  const row = Math.floor(z / 1.75);
  const off = a + (row % 2 ? 1.75 : 0);
  const col = Math.floor(off / 3.5);
  const joint = z - row * 1.75 < 0.3 || off - col * 3.5 < 0.3;
  return tint(joint ? MORTAR : BRICK[Math.floor(hash01(col, row, seed) * 3)], (joint ? 0.72 : 1) * (lit ? 1 : 0.7));
}

/** Rompe y tapia los cristales, ventana a ventana (cada mancha unida de cristal es una). */
function breakPanes(body, panes, tier, seed, night) {
  const { data, pw, ph, S } = body;
  const seen = new Uint8Array(panes.length);
  const share = [0, 0.3, 0.68, 0.9, 1][tier];
  const boards = [0, 0.35, 0.35, 0.3, 0.12][tier];
  const queue = [];
  let pane = 0;
  for (let n = 1; n < panes.length; n++) if (panes[n] && !panes[n - 1] && (n < pw || !panes[n - pw])) pane++;
  const few = tier === 1 && pane > 60 ? 0.4 : 1;
  for (let n0 = 0; n0 < panes.length; n0++) {
    if (!panes[n0] || seen[n0]) continue;
    queue.length = 0;
    queue.push(n0);
    seen[n0] = 1;
    let [x0, x1, y0, y1] = [pw, 0, ph, 0];
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q];
      const [x, y] = [n % pw, Math.floor(n / pw)];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const m of [n - 1, n + 1, n - pw, n + pw]) if (m >= 0 && m < panes.length && panes[m] && !seen[m]) { seen[m] = 1; queue.push(m); }
    }
    if (queue.length < S * 1.5) continue;
    const curtain = x1 - x0 > 14 * S; // un muro cortina se rompe por paños
    for (const n of queue) {
      const [x, y] = [n % pw, Math.floor(n / pw)];
      const [bx, by] = curtain ? [Math.floor((x - x0) / (5 * S)), Math.floor((y - y0) / (5 * S))] : [0, 0];
      const h = hash01(bx + x0 * 3, by + y0 * 5, seed + 21);
      const i = n * 4;
      if (night && tier > 1) { data[i] = 38; data[i + 1] = 44; data[i + 2] = 62; }
      if (h > share * few) continue;
      if (h < share * boards * few * few && !curtain) {
        const row = Math.floor(((y - y0) * 4) / S + Math.floor(hash01(x0, y0, seed) * 2) * ((x - x0) / S)) % 9;
        if (row > 6) { data[i] = 24; data[i + 1] = 20; data[i + 2] = 22; continue; }
        const c = row === 0 ? WOOD[0] : row > 4 ? WOOD[2] : WOOD[1];
        const nail = S > 2 && row === 3 && (x === x0 + 2 || x === x1 - 2);
        for (let q = 0; q < 3; q++) data[i + q] = nail ? 40 : c[q];
        continue;
      }
      const [cx, cy] = curtain ? [x0 + (bx + 0.5) * 5 * S, y0 + (by + 0.5) * 5 * S] : [(x0 + x1) / 2, (y0 + y1) / 2];
      const [rx, ry] = curtain ? [2.5 * S, 2.5 * S] : [(x1 - x0) / 2 + 1, (y1 - y0) / 2 + 1];
      const ang = Math.atan2(y - cy, x - cx);
      const ray = Math.floor((ang / Math.PI + 1) * 5);
      const d = Math.max(Math.abs(x - cx) / rx, Math.abs(y - cy) / ry) - (0.45 + hash01(ray, x0 + bx, seed + 23) * (tier > 1 ? 0.6 : 0.3));
      if (d > 0.12) continue; // esquirla que aguanta en el marco
      const c = d > 0 ? [214, 232, 240] : [26, 24, 32];
      for (let q = 0; q < 3; q++) data[i + q] = d > 0 && night ? c[q] * 0.5 : c[q];
    }
  }
}

// ---------------------------------------------------------------------------
// Derrumbe
// ---------------------------------------------------------------------------

/**
 * Aplica el grado `tier` a las capas de `out`.
 * @param {{geo:Float32Array, dep:Float32Array, casters:number[][], panes:Uint8Array, size:number, seed:number, night:boolean}} o
 */
export function wreck(out, tier, o) {
  const { body, ground, S, ox, oy } = out;
  const { geo, dep, panes, night } = o;
  const seed = (o.seed || 0) % 9973;
  const { data, pw, ph } = body;
  const size = o.size || 2;
  const cells = Math.ceil(size * G);
  const list = bodies(o.casters || [], geo, size);
  const { top, wall } = plan(list, geo, cells);
  const cell = (u, v) => (u < 0 || v < 0 || u >= size || v >= size ? -1 : Math.floor(v * G) * cells + Math.floor(u * G));
  const topAt = (u, v) => { const c = cell(u, v); return c < 0 ? 0 : top[c]; };
  let H = 0;
  for (const z of top) H = Math.max(H, z);
  const soft = !list.length; // tanques, paneles, puestos…: sin interior que enseñar
  let main = list.reduce((a, b) => (!a || (b[1] - b[0]) * (b[3] - b[2]) * b[5] > (a[1] - a[0]) * (a[3] - a[2]) * a[5] ? b : a), null);
  if (soft) {
    let [u0, u1, v0, v1] = [size, 0, size, 0];
    for (let i = 0; i < geo.length; i += 4) {
      if (!geo[i + 3] || geo[i + 2] < 2.5) continue;
      H = Math.max(H, geo[i + 2]);
      u0 = Math.min(u0, geo[i]); u1 = Math.max(u1, geo[i]); v0 = Math.min(v0, geo[i + 1]); v1 = Math.max(v1, geo[i + 1]);
    }
    main = u1 > u0 && v1 > v0 ? [u0, u1, v0, v1, 0, H] : [0.2, size - 0.2, 0.2, size - 0.2, 0, 8];
  }
  H = Math.max(6, H);
  // lo que no es macizo: qué celdas ocupa, para que los restos caigan solo ahí
  const stuff = soft ? new Uint8Array(cells * cells) : null;
  if (soft) for (let i = 0; i < geo.length; i += 4) {
    if (!geo[i + 3] || geo[i + 2] < (H > 24 ? H * 0.35 : 2.2)) continue;
    const [a, b] = [Math.floor(geo[i] * G), Math.floor(geo[i + 1] * G)];
    if (a < 4 || b < 4 || a > cells - 5 || b > cells - 5) continue; // la valla del borde no cuenta
    for (let q = -2; q <= 2; q++) for (let w = -2; w <= 2; w++) stuff[(b + w) * cells + a + q] = 1;
  }
  const tall = soft && H > 24; // torres y chimeneas: no se cortan, se inclinan
  const lofty = soft && (o.casters || []).some((c) => c[5] > 24); // depósito en alto
  const slight = tier === 1 && (soft || H < 34 || (out.mesh && size <= 2)); // en lo bajo las grietas no se ven de lejos: se rompe un poco de verdad
  const span = Math.max(main[1] - main[0], main[3] - main[2]);
  const side = Math.floor(hash01(3, 7, seed) * 3); // esquina por la que cede: delante, a la derecha o a la izquierda
  const Q = [[main[1], main[3]], [main[1], main[2] + (main[3] - main[2]) * 0.2], [main[0] + (main[1] - main[0]) * 0.2, main[3]]][side];
  const far = (u, v) => Math.hypot(u - Q[0], v - Q[1]);
  // la cubierta cede hacia el lado que ve el jugador: primero un claro sin tejas y después un agujero
  const hole = [main[0] + (main[1] - main[0]) * (side === 2 ? 0.7 : 0.44), main[2] + (main[3] - main[2]) * (side === 2 ? 0.44 : 0.7), clamp(span * (tier === 1 ? (out.mesh ? 0.27 : 0.17) : 0.21), 0.2, tier === 1 ? 0.38 : 0.5)];
  const rough = (u, v) => Math.round((hash01(Math.floor(u * 9), Math.floor(v * 9), seed + 2) * 4 + hash01(Math.floor(u * 18), Math.floor(v * 18), seed + 4) * 2.4 - 3.2) / 1.75) * 1.75;

  /** Hasta qué altura queda en pie lo que hay en (u, v). */
  const standing = (u, v) => {
    const T = topAt(u, v) || H;
    let c = Infinity;
    if (soft) {
      if (lofty && tier === 1) return c;
      if (tier === 4) return tall ? 1.6 + hash01(Math.floor(u * 6), Math.floor(v * 6), seed + 12) * H * 0.2 : noise(u * 2.1 + 4, v * 2.1, seed + 12) * 2.6;
      if (!tall && !lofty && size > 1 && tier > 1 && noise(u * 1.3 + 2, v * 1.3, seed + 38) > (tier === 3 ? 0.62 : 0.68)) return 1.8; // puestos o placas enteros en el suelo
      return !tall && size > 1 && noise(u * 3.4, v * 3.4, seed + 13) > [0, 0.76, 0.66, 0.54][tier] ? 1.8 : c;
    }
    if (tier >= 2 && tier < 4) {
      const d = Math.hypot(u - hole[0], v - hole[1]) + (noise(u * 11, v * 11, seed + 6) - 0.5) * 0.22;
      if (d < hole[2]) c = T - 7;
    }
    if (tier === 1) {
      const r = clamp(span * 0.14, 0.17, 0.28);
      const d = far(u, v);
      if (d < r) c = T - (1 - d / r) * Math.min(6, H * 0.28) + rough(u, v) * 0.4;
    } else if (tier === 2) {
      const r = Math.min(0.6, span * 0.34);
      const d = far(u, v);
      if (d < r) c = Math.min(c, T - (1 - d / r) * Math.min(16, H * 0.62) + rough(u, v) * 0.6);
    } else if (tier === 3) {
      const d = (far(u, v) / span + (noise(u * 4, v * 4, seed + 8) - 0.5) * 0.16 - 0.24) / 0.5;
      if (d < 1) c = Math.min(c, H * (0.1 + 0.95 * smooth(d)) + rough(u, v));
    } else if (tier === 4) {
      const q = cell(u, v);
      const near = Math.min((u - main[0]) / (main[1] - main[0]), (v - main[2]) / (main[3] - main[2])); // 0 en los muros del fondo
      const n = noise(u * 2.3 + 5, v * 2.3, seed + 12);
      c = q >= 0 && wall[q] ? Math.min(T, 46) * (near < 0.12 ? 0.34 + 0.5 * n : 0.12 + 0.3 * n * n) + rough(u, v) : 0;
    }
    return c;
  };
  const cutGrid = new Float32Array(cells * cells);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) cutGrid[j * cells + i] = tier > 1 || slight ? standing((i + 0.5) / G, (j + 0.5) / G) : Infinity;
  const cutAt = (u, v) => cutGrid[clamp(Math.floor(v * G), 0, cells - 1) * cells + clamp(Math.floor(u * G), 0, cells - 1)];

  // montón de escombros (altura en cada celda)
  const heapGrid = new Float32Array(cells * cells);
  const heapMax = tier < 2 ? (slight && !soft ? 1.8 : 0) : tier === 2 ? 3.6 : tier === 3 ? clamp(H * 0.24, 4, 9) : soft && !tall && !lofty ? 3 : clamp(H * 0.28, 5, 13);
  if (heapMax) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const [u, v] = [(i + 0.5) / G, (j + 0.5) / G];
    let k;
    if (soft) {
      const near = tier < 4 ? stuff[j * cells + i] : stuff[clamp(j + Math.round((hash01(i >> 2, j >> 2, seed + 39) - 0.5) * 9), 0, cells - 1) * cells + clamp(i + Math.round((hash01(i >> 2, j >> 2, seed + 40) - 0.5) * 9), 0, cells - 1)]; // en ruinas, desparramado
      k = !near ? 0 : tier === 4 ? (tall ? 0.3 : noise(u * 1.9, v * 1.9, seed + 42) * 0.7 - 0.2) + 0.5 * noise(u * 4, v * 4, seed + 14) * hash01(Math.floor(u * 10), Math.floor(v * 10), seed + 21) : cutGrid[j * cells + i] < 3 ? 0.3 : 0;
    } else if (tier === 4) {
      const [du, dv] = [Math.max(main[0] - u, 0, u - main[1]), Math.max(main[2] - v, 0, v - main[3])];
      k = 1 - Math.hypot(du, dv) / Math.min(0.42, 0.14 + H * 0.012);
      k = Math.min(1, k) * clamp(1.5 * noise(u * 2.6, v * 2.6, seed + 14) + 0.1, 0.12, 1.1); // montones y claros
    } else k = 1 - far(u, v) / (tier === 3 ? Math.min(0.75, span * 0.5) : tier === 2 ? 0.44 : 0.22);
    if (k <= 0) continue;
    const block = hash01(Math.floor(u * 8 + v), Math.floor(v * 8), seed + 15) * 0.6 + hash01(Math.floor(u * 15), Math.floor(v * 15 + u * 2), seed + 16) * 0.4;
    const z = heapMax * Math.min(1, k * 1.5) * (0.35 + block * 0.75);
    heapGrid[j * cells + i] = z > 0.7 ? z : 0;
  }
  const box = [pw, 0, ph, 0];
  if (heapMax) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const h = heapGrid[j * cells + i];
    if (!h) continue;
    const [x, y] = [(ox + ((i - j) / G) * 16) * S, (oy + ((i + j) / G) * 8) * S];
    box[0] = Math.min(box[0], x - S); box[1] = Math.max(box[1], x + S); box[2] = Math.min(box[2], y - (h + 1) * S); box[3] = Math.max(box[3], y + S);
  }
  const heapAt = (u, v) => { const c = cell(u, v); return c < 0 ? 0 : heapGrid[c]; };

  // punto (u, v, z) de cada píxel del dibujo
  const N = pw * ph;
  const P = new Float32Array(N * 3).fill(NaN);
  for (let x = 0; x < pw; x++) {
    let from = -1; // último píxel con punto conocido
    const X = ((x + 0.5) / S - ox) / 16;
    for (let y = ph - 1; y >= 0; y--) {
      const n = y * pw + x;
      if (data[n * 4 + 3] === 0) continue;
      const Y = (y + 0.5) / S - oy;
      const k = n * 3;
      if (geo[n * 4 + 3]) { P[k] = geo[n * 4]; P[k + 1] = geo[n * 4 + 1]; P[k + 2] = geo[n * 4 + 2]; from = y; }
      else if (dep && dep[n] > 0 && 8 * dep[n] - Y > -0.5) { P[k] = (dep[n] + X) / 2; P[k + 1] = (dep[n] - X) / 2; P[k + 2] = 8 * dep[n] - Y; from = y; }
      else if (from >= 0) { const m = (from * pw + x) * 3; P[k] = P[m]; P[k + 1] = P[m + 1]; P[k + 2] = P[m + 2] + (from - y) / S; } // remates sin apuntar: siguen a lo que tienen debajo
    }
  }

  // ---- fachada y cubierta que siguen en pie ----
  breakPanes(body, panes, tier, seed, night);
  if (night && tier > 1) for (let i = 0; i < data.length; i += 4) { // sin luz: ni ventanas ni escaparates encendidos
    const k = geo[i + 3] % 10;
    if ((k === 1 || k === 2) && data[i + 3] && data[i] > 185 && data[i + 1] > 135 && data[i + 2] < 165 && data[i] - data[i + 2] > 70 && geo[i + 2] > 0.5) { data[i] = 40; data[i + 1] = 45; data[i + 2] = 62; }
  }
  const faces = [1, 2].map((k) => faceMap(size, H, tier, seed + k * 101, S, k === 1 ? [main[0], main[1]] : [main[2], main[3]]));
  const paint = [0, 0, 0, 0]; // color medio de la fachada, para los cascotes
  for (let n = 0; n < N; n++) {
    const i = n * 4;
    const kind = geo[i + 3] % 10;
    if (!data[i + 3] || !kind) continue;
    const [u, v, z] = [geo[i], geo[i + 1], geo[i + 2]];
    if (soft && (slight || (size === 1 && tier < 4)) && z > 2.2 && (size === 1 || Math.min(u, v, size - u, size - v) > 0.12)) { // lona rasgada, placas estrelladas, chapa abollada
      const [a, b] = [(u + v) * 7, (u - v) * 7 + z * 0.35];
      const line = Math.min(Math.abs(noise(a, b, seed + 35) - 0.5), Math.abs(noise(a * 0.8 + 7, b * 0.8, seed + 36) - 0.5)) * 14;
      if (noise(u * 2.3 + 3, v * 2.3, seed + 37) > 0.42 && line < 0.5) {
        const glass = data[i] + data[i + 1] + data[i + 2] < 330;
        for (let q = 0; q < 3; q++) data[i + q] += ((glass ? [214, 228, 238] : [48, 34, 34])[q] - data[i + q]) * 0.72;
      }
      continue;
    }
    if (kind > 2) {
      if (slight && z > 5 && topAt(u, v)) { // claro sin tejas: se ven los listones
        const [p, q] = [(Math.floor(u * 11) + 0.5) / 11, (Math.floor(v * 11) + 0.5) / 11]; // a trozos: teja a teja
        const d = Math.hypot(p - hole[0], q - hole[1]) / hole[2] + (hash01(p * 22, q * 22, seed + 37) - 0.5) * 0.75;
        if (d < 1) {
          const slat = ((((kind === 4 ? z : u * 16) / 2.6) % 1) + 1) % 1;
          const c = slat < 0.3 ? [128, 92, 62] : slat < 0.42 ? [70, 48, 38] : [40, 33, 36];
          for (let q = 0; q < 3; q++) data[i + q] = c[q];
          continue;
        }
      }
      if (z > 5 && topAt(u, v)) { // tejas que faltan, polvo y manchas en la cubierta
        const lost = noise(Math.floor(u * 12) * 0.55, Math.floor(v * 12) * 0.55, seed + 32);
        const bare = lost > (out.mesh ? [1, 0.69, 0.58, 0.58, 0.6] : [1, 0.8, 0.74, 0.7, 0.7])[tier];
        const k = bare ? 0.78 : noise(u * 7, v * 7, seed + 31) * 0.26 * (out.mesh ? 0.7 + tier * 0.7 : tier - 0.5);
        const c = bare ? (Math.floor((kind === 4 ? z : (u + v) * 16) / 1.4) % 2 ? [58, 46, 42] : [104, 78, 58]) : [96, 88, 82];
        for (let q = 0; q < 3; q++) data[i + q] += (c[q] - data[i + q]) * k;
      }
      continue;
    }
    if (geo[i + 3] > 10 && z < 5) continue; // vallas, bancos y coches
    if (panes[n]) continue;
    if (geo[i + 3] < 10) { for (let q = 0; q < 3; q++) paint[q] += data[i + q]; paint[3]++; }
    const a = (kind === 1 ? u : v) * 16;
    const m = faces[kind - 1](a, z);
    if (m === CRACK) for (let q = 0; q < 3; q++) data[i + q] = data[i + q] * 0.2 + DARK[q] * 0.5;
    else if (m === RIM) for (let q = 0; q < 3; q++) data[i + q] = Math.min(255, data[i + q] * 1.14 + 6);
    else if (m === BARE) { const c = brickAt(a, z, kind === 1, seed + 33); for (let q = 0; q < 3; q++) data[i + q] = c[q]; }
    else if (m === LIP) for (let q = 0; q < 3; q++) data[i + q] = data[i + q] * 0.55 + 118 * (kind === 1 ? 0.55 : 0.36);
    else if (tier > 1 || out.mesh) {
      const k = clamp(noise(a / 5, z / 9, seed + 34) * (out.mesh ? 0.22 + tier * 0.32 : 0.42 * (tier - 1)) - 0.1, 0, 0.5); // chorretones y polvo
      for (let q = 0; q < 3; q++) data[i + q] += ([104, 92, 82][q] * (kind === 1 ? 1 : 0.7) - data[i + q]) * k;
    }
  }
  if (lofty && tier < 4) for (let n = 0; n < N; n++) { // el depósito: chorretones de óxido y abolladuras
    const i = n * 4;
    if (geo[i + 3] || !data[i + 3] || !(P[n * 3 + 2] > 20)) continue;
    const [x, y] = [(n % pw) / S, n / pw / S];
    const drip = noise(x * 0.62, y * 0.07, seed + 74) - [0, 0.68, 0.5, 0.44][tier];
    const dent = noise(x * 0.2, y * 0.26, seed + 75) > [1, 0.78, 0.64, 0.6][tier];
    if (dent) for (let q = 0; q < 3; q++) data[i + q] *= 0.66;
    if (drip > 0) for (let q = 0; q < 3; q++) data[i + q] += ([134, 74, 40][q] - data[i + q]) * Math.min(0.75, 0.42 + drip * 2);
  }
  if (tier < 2 && !slight) return finish(out);
  const skin = paint[3] ? [paint[0] / paint[3], paint[1] / paint[3], paint[2] / paint[3], 255] : CONCRETE[0];
  // lo que no es macizo se rompe en trozos de sus propios colores: lona, tablas, chapa, cristal
  const bits = [];
  if (soft) {
    const from = [];
    for (let i = 0; i < geo.length; i += 4) if (geo[i + 3] && data[i + 3] && geo[i + 2] > 2.2 && data[i] + data[i + 1] + data[i + 2] > 170) from.push(i);
    for (let k = 0; k < 9 && from.length; k++) { const i = from[Math.floor(hash01(k, 41, seed) * from.length)]; bits.push([data[i], data[i + 1], data[i + 2], 255]); }
  }
  const RUBBLE = soft ? [...bits, skin, WOOD[1], tint(skin, 0.8), CONCRETE[1]] : [skin, tint(skin, 0.86), BRICK[0], CONCRETE[0], CONCRETE[1], BRICK[1], CONCRETE[0], WOOD[1]];
  const storey = H < 13 ? H : H / Math.max(1, Math.round(H / 10));

  const rubble = (u, v, x, y) => {
    const id = hash01(Math.floor(u * 8 + v), Math.floor(v * 8), seed + 17) * 0.45 + noise(u * 2.4, v * 2.4, seed + 19) * 0.75;
    const c = mix(RUBBLE[Math.floor(id * 11) % RUBBLE.length], DUST, soft ? (tier === 4 ? 0.42 : 0.2) : 0.34);
    const h = heapAt(u, v);
    const f = h - heapAt(u, v + 0.05) > 0.8 ? 0.94 : h - heapAt(u + 0.05, v) > 0.8 ? 0.6 : h - heapAt(u - 0.05, v) < -1.2 ? 0.76 : 1.14;
    return tint(c, f * (0.93 + 0.12 * hash01(x >> 1, y >> 1, seed + 18)));
  };

  /** Lo que se ve al mirar por el hueco: [color, z] o null si se ve el suelo de la parcela. */
  const look = (x, y, s0) => {
    const X = ((x + 0.5) / S - ox) / 16;
    const Y = (y + 0.5) / S - oy;
    for (let s = s0; s * 8 > Y; s -= 0.026) {
      const u = (s + X) / 2;
      const v = (s - X) / 2;
      const z = s * 8 - Y;
      if (u < 0 || v < 0 || u >= size || v >= size) continue;
      const c = ((v * G) | 0) * cells + ((u * G) | 0);
      if (z > top[c] && z > heapGrid[c]) continue;
      if (z < heapGrid[c]) return [rubble(u, v, x, y), z];
      const T = top[c];
      if (!T || z > T) continue;
      const cut = cutGrid[c];
      const under = cut > z + storey && T - z > 3; // con techo encima
      const lamp = under ? 0.5 : 1;
      const level = Math.floor(z / storey);
      const rise = z - level * storey;
      if (tier < 4 && level > 0 && rise < 1.5 && z < cut + 2.5 + hash01(Math.floor(u * 14), Math.floor(v * 14), seed + 41) * 5 - 2) { // forjado
        if (rise > 1.05) return [tint(FLOORS[level % 3], lamp * (((u * 48) & 7) === 0 ? 0.72 : 0.95)), z];
        return [tint(CONCRETE[rise > 0.6 ? 0 : 1], under ? 0.7 : 1.08), z];
      }
      if (z > cut) continue;
      if (T - z < 1.4 && cut === Infinity) return [tint(CONCRETE[2], 0.62), z]; // canto de la cubierta
      if (!wall[c]) continue;
      if (cut - z < 1.1) return [brickAt((u + v) * 16, z, true, seed + 42).map((q, k) => (k < 3 ? Math.min(255, q * 1.2) : 255)), z]; // muro partido
      const right = !wall[clamp(c + 2, 0, wall.length - 1)]; // cara que mira a la derecha
      const a = (right ? v : u) * 16;
      if (wall[c] === 2 && rise < storey * 0.72 && ((a + level * 5) % 14) < 3.4) continue; // puerta
      const room = Math.floor(a / 13);
      if (wall[c] === 1 && ((a % 9) + 9) % 9 > 3 && ((a % 9) + 9) % 9 < 6.4 && rise > storey * 0.36 && rise < storey * 0.78) return [tint([92, 116, 138], lamp * (right ? 0.6 : 0.85)), z]; // ventana del fondo
      const m = noise(a / 3, z / 2.2, seed + 43);
      let col = m > 0.78 ? brickAt(a, z, !right, seed + 44) : tint(PAPERS[Math.floor(hash01(room, level, seed + 45) * PAPERS.length)], (right ? 0.68 : 0.95) * (rise < 2.4 ? 0.72 : 1) * (0.9 + m * 0.14));
      if (under) col = tint(col, 0.52);
      return [col, z];
    }
    const s = Y / 8;
    const [u, v] = [(s + X) / 2, (s - X) / 2];
    if (!topAt(u, v)) return null;
    return [tint(mix(CONCRETE[1], hex('#6b5a48'), noise(u * 9, v * 9, seed + 46)), 0.62 + 0.4 * noise(u * 20, v * 20, seed + 47)), 0]; // solera
  };

  // casetas y máquinas de la azotea: si cede el suelo bajo una parte, se va la pieza entera
  const roofAt = (u, v) => Math.max(topAt(u, v), topAt(u - 0.03, v - 0.03)); // una pared pisa la celda de al lado: cuenta la suya
  const lost = new Uint8Array(cells * cells);
  if (!soft && (tier > 1 || slight)) {
    const tops = new Uint8Array(cells * cells);
    for (let n = 0; n < N; n++) {
      if (!data[n * 4 + 3] || !(P[n * 3 + 2] > 5)) continue;
      const c = cell(P[n * 3], P[n * 3 + 1]);
      if (c >= 0 && top[c] && P[n * 3 + 2] > roofAt(P[n * 3], P[n * 3 + 1]) + 3.5) tops[c] = 1;
    }
    const most = (main[1] - main[0]) * (main[3] - main[2]) * G * G * 0.3; // un peto que rodea la azotea no es una pieza
    const piece = [];
    for (let c0 = 0; c0 < tops.length; c0++) {
      if (tops[c0] !== 1) continue;
      piece.length = 0;
      piece.push(c0);
      tops[c0] = 2;
      let cut = 0;
      for (let q = 0; q < piece.length; q++) {
        const c = piece[q];
        if (cutGrid[c] < top[c]) cut++;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const m = c + b * cells + a; if (m >= 0 && m < tops.length && tops[m] === 1) { tops[m] = 2; piece.push(m); } }
      }
      if (piece.length < most) for (const c of piece) lost[c] = cut > piece.length * 0.12 ? 1 : 2; // 2: sigue entera
    }
  }

  // torres y mástiles del patio que pisan el borde del derrumbe: enteros o caídos, nunca a medias
  const yard = new Uint8Array(cells * cells);
  if (!soft && (tier > 1 || slight)) {
    const high = new Uint8Array(cells * cells);
    for (let n = 0; n < N; n++) {
      if (!data[n * 4 + 3] || !(P[n * 3 + 2] > 12)) continue;
      const c = cell(P[n * 3], P[n * 3 + 1]);
      if (c >= 0 && !top[c] && !topAt(P[n * 3] - 0.12, P[n * 3 + 1] - 0.05) && !topAt(P[n * 3] - 0.05, P[n * 3 + 1] - 0.12)) high[c] = 1;
    }
    const alone = (list) => { // una torre suelta cabe en una casilla; silos con pasarela, no
      let [a0, a1, b0, b1] = [cells, 0, cells, 0];
      for (const c of list) { const [a, b] = [c % cells, Math.floor(c / cells)]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      return Math.max(a1 - a0, b1 - b0) < G * 0.8 && !(o.casters || []).some((c) => c[5] > 12 && c[0] * G < a1 && c[1] * G > a0 && c[2] * G < b1 && c[3] * G > b0 && Math.max(c[1] - c[0], c[3] - c[2]) > 0.8);
    };
    const piece = [];
    for (let c0 = 0; c0 < high.length; c0++) {
      if (high[c0] !== 1) continue;
      piece.length = 0;
      piece.push(c0);
      high[c0] = 2;
      let near = 0;
      for (let q = 0; q < piece.length; q++) {
        const c = piece[q];
        const [u, v] = [((c % cells) + 0.5) / G, (Math.floor(c / cells) + 0.5) / G];
        if (Math.max(main[0] - u, u - main[1], main[2] - v, v - main[3]) < 0.45) near++;
        for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const m = c + b * cells + a; if (m >= 0 && m < high.length && high[m] === 1) { high[m] = 2; piece.push(m); } }
      }
      if (near && near < piece.length) for (const c of piece) yard[c] = tier > 2 && near > piece.length * 0.2 && alone(piece) ? 1 : 2;
    }
  }

  // ---- cortar ----
  const col = new Uint8ClampedArray(N * 4);
  const high = new Float32Array(N).fill(-1); // altura de los píxeles que son del edificio
  const props = new Uint8Array(N); // lo que estaba delante o alrededor
  const gone = new Uint8Array(N);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const n = y * pw + x;
      const i = n * 4;
      if (!data[i + 3] && !(x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3])) continue;
      const X = ((x + 0.5) / S - ox) / 16;
      const Y = (y + 0.5) / S - oy;
      const full = data[i + 3] > 0 && !Number.isNaN(P[n * 3]);
      const [u, v, z] = full ? [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]] : [0, 0, 0];
      let mine = false;
      let alive = true;
      if (full) {
        const off = Math.max(main[0] - u, u - main[1], main[2] - v, v - main[3]);
        const [cu, cv] = [clamp(u, main[0] + 0.02, main[1] - 0.02), clamp(v, main[2] + 0.02, main[3] - 0.02)];
        const on = topAt(u, v) || topAt(u - 0.12, v - 0.05) || topAt(u - 0.05, v - 0.12);
        mine = soft ? z > 0.4 && (size === 1 || Math.min(u, v, size - u, size - v) > 0.12) : !!on || (off < 0.45 && z > 2.6);
        const pole = on || soft ? 0 : yard[Math.max(0, cell(u, v))];
        if (pole) { mine = pole === 1; alive = !mine; }
        if (mine && alive) {
          const inside = topAt(u, v) > 0;
          const C = inside ? cutAt(u - 0.012, v - 0.012) : cutAt(cu, cv);
          const T = inside ? roofAt(u, v) : Infinity;
          alive = z <= C && !(z > T - 0.6 && C < T); // lo de la azotea se va con ella
          const piece = inside ? lost[cell(u, v)] || lost[Math.max(0, cell(u - 0.03, v - 0.03))] : 0;
          if (alive && !soft && inside && z > T + 1.5 && !piece) for (const [a, b] of [[0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28]]) if (topAt(u + a, v + b) && cutAt(u + a, v + b) < topAt(u + a, v + b)) alive = false;
          if (alive && inside && z > T + 0.4 && piece === 1) alive = false;
          if (!inside && tier === 4 && z > 3) alive = false; // toldos, balcones y rótulos
        }
      }
      // escombros por delante
      const sEnd = full && alive ? Math.max(Y / 8, u + v) : Y / 8;
      let hit = null;
      if (x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3]) for (let s = (Y + heapMax) / 8; s >= sEnd; s -= 0.026) {
        const a = (s + X) * G2;
        const b = (s - X) * G2;
        if (a < 0 || b < 0 || a >= cells || b >= cells) continue;
        if (s * 8 - Y < heapGrid[(b | 0) * cells + (a | 0)]) { hit = [rubble((s + X) / 2, (s - X) / 2, x, y), s * 8 - Y]; break; }
      }
      if (!hit && full && !alive) { gone[n] = 1; if (!soft) hit = look(x, y, u + v + 0.02); }
      if (hit) {
        col.set(hit[0], i);
        high[n] = hit[1];
        continue;
      }
      if (!data[i + 3] || (full && !alive)) continue;
      for (let q = 0; q < 4; q++) col[i + q] = data[i + q];
      if (mine) high[n] = z; else props[n] = 1;
    }
  }
  // nada se queda flotando: lo que no llega al suelo por ningún lado se va
  const seen = new Uint8Array(N);
  const chunk = [];
  for (let n0 = 0; n0 < N; n0++) {
    if (high[n0] < 0 || seen[n0]) continue;
    chunk.length = 0;
    chunk.push(n0);
    seen[n0] = 1;
    let low = Infinity;
    for (let q = 0; q < chunk.length; q++) {
      const n = chunk[q];
      low = Math.min(low, high[n]);
      for (const m of [n - 1, n + 1, n - pw, n + pw]) if (m >= 0 && m < N && !seen[m] && high[m] >= 0) { seen[m] = 1; chunk.push(m); }
    }
    if (tier === 1 && !chunk.some((n) => gone[n - 1] || gone[n + 1] || gone[n - pw] || gone[n + pw])) continue; // no lo ha tocado nada
    if (low > 3 || (chunk.length < 40 && low > 1)) for (const n of chunk) { high[n] = -1; gone[n] = 1; }
  }
  if (tier > (soft ? 1 : 2)) {
    seen.fill(0);
    for (let n0 = 0; n0 < N; n0++) {
      if (!props[n0] || seen[n0]) continue;
      chunk.length = 0;
      chunk.push(n0);
      seen[n0] = 1;
      let low = Infinity;
      let broken = 0;
      for (let q = 0; q < chunk.length; q++) {
        const n = chunk[q];
        low = Math.min(low, P[n * 3 + 2]);
        for (const m of [n - 1, n + 1, n - pw, n + pw]) {
          if (m < 0 || m >= N) continue;
          if (props[m]) { if (!seen[m]) { seen[m] = 1; chunk.push(m); } } else if (gone[m] || (high[m] >= 0 && high[m] < low - 6)) broken++;
        }
      }
      if (low > 5 && (tier === 4 || broken > 3)) for (const n of chunk) { props[n] = 0; gone[n] = 1; }
    }
  }
  // borde roto: el revoco partido, claro arriba y con el ladrillo debajo
  for (let y = 0; y < ph; y++) for (let x = 1; x < pw - 1; x++) {
    const n = y * pw + x;
    if (gone[n] || high[n] < 0 || !geo[n * 4 + 3]) continue;
    let up = 0;
    while (up < S + 1 && y - up > 0 && !gone[n - up * pw]) up++;
    const k = geo[n * 4 + 3] % 10;
    if (up < S + 1) {
      const c = up <= S >> 2 ? [226, 214, 196] : brickAt((k === 1 ? geo[n * 4] : geo[n * 4 + 1]) * 16, geo[n * 4 + 2], k !== 2, seed + 51);
      for (let q = 0; q < 3; q++) col[n * 4 + q] = c[q] * (k === 2 ? 0.72 : 1);
    } else if (gone[n - 1] || gone[n + 1]) for (let q = 0; q < 3; q++) col[n * 4 + q] *= 0.5;
  }

  // ---- inclinar lo que está a punto de caer ----
  const lean = (side === 2 ? -1 : 1) * (soft ? (tall || lofty ? [0, 0, 0.09, 0.19, 0][tier] : size > 1 ? [0, 0, 0.1, 0.2, 0][tier] : [0, 0.09, 0.18, 0.42, 0][tier]) : tier === 3 ? clamp(2.6 / H, 0.05, 0.1) : 0);
  // depósito en alto: lo que sobresale mucho de lo macizo y ha caído
  const mast = { z: 0, n: 0, u: 0, v: 0 };
  if (tier === 4) for (let n = 0; n < N; n++) {
    const z = P[n * 3 + 2];
    if (!gone[n] || !data[n * 4 + 3] || !(z > Math.max(24, tall ? 0 : H * 1.6))) continue;
    mast.n++; mast.z = Math.max(mast.z, z); mast.u += P[n * 3]; mast.v += P[n * 3 + 1];
  }
  const was = mast.n > 150 * S * S ? data.slice() : null;
  data.fill(0);
  if (lean) {
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const n = y * pw + x;
      if (high[n] < 0) continue;
      const to = x + Math.round(lean * high[n] * S);
      const next = x + 1 < pw && high[n + 1] >= 0 && Math.abs(high[n + 1] - high[n]) < 3 ? x + 1 + Math.round(lean * high[n + 1] * S) : to + 1;
      for (let q = to; q < Math.max(to + 1, next); q++) if (q >= 0 && q < pw) data.set(col.subarray(n * 4, n * 4 + 4), (y * pw + q) * 4);
    }
  } else for (let n = 0; n < N; n++) if (high[n] >= 0) data.set(col.subarray(n * 4, n * 4 + 4), n * 4);
  for (let n = 0; n < N; n++) if (props[n]) {
    data.set(col.subarray(n * 4, n * 4 + 4), n * 4);
    if (tier < 3) continue; // coches, bancos y toldos de alrededor quedan cubiertos de polvo
    const [u, v] = [P[n * 3], P[n * 3 + 1]];
    const d = Math.max(main[0] - u, u - main[1], main[2] - v, v - main[3], 0);
    const [bx, by] = [(n % pw) / S, n / pw / S];
    if (tier === 4 && !soft && P[n * 3 + 2] < 6 && d < 1.3 && noise(bx * 0.42, by * 0.55, seed + 76) > 0.6 + d * 0.16) { // cascotes encima
      const c = RUBBLE[Math.floor(hash01(Math.floor(bx * 0.7 + (Math.floor(by) % 2) * 0.5), Math.floor(by), seed + 80) * RUBBLE.length)];
      data.set(tint(mix(c, DUST, 0.4), hash01(Math.floor(bx * 0.7), Math.floor(by), seed + 81) < 0.3 ? 0.72 : 1.05), n * 4);
      continue;
    }
    const k = clamp((tier === 4 ? 0.8 : 0.36) * (1.1 - d / (tier === 4 ? 1.9 : 1.1)), tier === 4 ? 0.36 : 0, tier === 4 ? 0.64 : 0.5) * (0.75 + 0.5 * noise((n % pw) / S / 3, n / pw / S / 3, seed + 73));
    if (k > 0.04) for (let q = 0; q < 3; q++) data[n * 4 + q] += ([158, 146, 130][q] - data[n * 4 + q]) * k;
  }

  if (was) { // la torre entera, tumbada: su mitad de arriba girada un cuarto de vuelta sobre la parcela
    const b = [pw, 0, ph, 0];
    const up = (n) => was[n * 4 + 3] && P[n * 3 + 2] > mast.z * 0.45 && gone[n];
    for (let n = 0; n < N; n++) if (up(n)) { const [x, y] = [n % pw, Math.floor(n / pw)]; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); }
    const [mu, mv] = [mast.u / mast.n, mast.v / mast.n];
    const cx = Math.round((ox + (mu - mv) * 16) * S);
    const foot = Math.round((oy + (mu + mv) * 8 + 4) * S);
    const [long, wide] = [b[3] - b[2], b[1] - b[0]];
    for (let y = b[2]; y <= b[3]; y++) for (let x = b[0]; x <= b[1]; x++) {
      const n = y * pw + x;
      if (!up(n)) continue;
      const tx = cx + (side === 2 ? 1 : -1) * Math.round(long / 2 - (y - b[2]));
      const ty = foot - wide + (x - b[0]);
      if (tx < 0 || tx >= pw || ty < 0 || ty >= ph) continue;
      const dent = noise(tx / S / 3, ty / S / 3, seed + 71);
      const k = (1.06 - 0.5 * ((x - b[0]) / wide)) * (dent > 0.66 ? 0.62 : 1); // luz de arriba y abolladuras
      const rust = dent < 0.3 ? 0.5 : 0.1;
      const to = (ty * pw + tx) * 4;
      for (let q = 0; q < 3; q++) data[to + q] = (was[n * 4 + q] + ([122, 78, 54][q] - was[n * 4 + q]) * rust) * k;
      data[to + 3] = 255;
    }
  }

  // ---- remates: hierros, vigas, puntales, polvo y cinta ----
  const tools = kit(body, S);
  if (!soft && tier > 2) {
    for (let k = 0; k < 12 + size * 5; k++) { // hierros que asoman del borde
      const x = Math.floor(hash01(k, 1, seed + 61) * pw);
      let y = 1;
      while (y < ph && !(gone[y * pw + x] === 0 && gone[(y - 1) * pw + x] === 1 && high[y * pw + x] > 3)) y++;
      if (y >= ph) continue;
      const sx = x + Math.round(lean * high[y * pw + x] * S);
      const len = (2 + hash01(k, 2, seed + 61) * 3.4) * S;
      for (let q = 0; q < len; q++) tools.dot(sx + Math.round(Math.pow(q / len, 2) * (hash01(k, 3, seed + 61) - 0.5) * 3 * S), y - q, 1, q > len - 3 ? hex('#a65a35') : RUST);
    }
  }
  if (tier > 2 && !soft) for (let k = 0; k < (tier === 4 ? 4 + size * 2 : 3); k++) { // vigas caídas
    const r = tier === 4 ? 0.5 : 0.22;
    const u = tier === 4 ? main[0] + (main[1] - main[0]) * hash01(k, 1, seed + 62) : Q[0] + (hash01(k, 1, seed + 62) - 0.5) * r;
    const v = tier === 4 ? main[2] + (main[3] - main[2]) * hash01(k, 2, seed + 62) : Q[1] + (hash01(k, 2, seed + 62) - 0.5) * r;
    const a = hash01(k, 3, seed + 62) * Math.PI;
    const [du, dv] = [Math.cos(a) * 0.24, Math.sin(a) * 0.24];
    if (!heapAt(u, v)) continue;
    tools.beam([u - du, v - dv, heapAt(u, v) * 0.6], [u + du, v + dv, heapAt(u, v) + 1.5 + hash01(k, 4, seed + 62) * 5], k % 3 === 1 ? CONCRETE : WOOD);
  }
  if (tier === 3 && !soft) { // puntales contra la fachada que cede
    const onU = side !== 2;
    for (let k = 0; k < 3; k++) {
      const t = 0.42 + k * 0.24;
      const z = Math.min(H * 0.62, 26);
      if (onU) { const v = main[3] - (main[3] - main[2]) * t; if (cutAt(main[1] - 0.05, v) > z + 2) tools.beam([Math.min(size - 0.08, main[1] + 0.34), v, 0], [main[1] + 0.02 + lean * z * 0.06, v, z], WOOD); }
      else { const u = main[1] - (main[1] - main[0]) * t; if (cutAt(u, main[3] - 0.05) > z + 2) tools.beam([u, Math.min(size - 0.08, main[3] + 0.34), 0], [u, main[3] + 0.02, z], WOOD); }
    }
  }
  if (tier > 1 || !soft) dust(ground, S, ox, oy, size, main, tier, seed);
  if (lofty && (tier === 2 || tier === 3)) { // el depósito pierde agua
    const tank = o.casters.reduce((a, c) => (c[5] > 24 && c[1] - c[0] > a[1] - a[0] ? c : a), [0, 0, 0, 0, 0, 0]);
    const [u, v, z0] = [(tank[0] + tank[1]) / 2 + 0.2, tank[3], tank[4] + 1];
    const [x0, y0] = tools.at([u, v, z0]);
    const [x1, y1] = tools.at([u, v, 0]);
    const at = Math.round(x0 + lean * z0 * S);
    for (let y = Math.round(y0); y <= y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const w = Math.round(S * (0.6 + t * 1.1));
      const bend = Math.round(at + S * 3 * (side === 2 ? -1 : 1) * t * (1.6 - t));
      for (let q = -w; q <= w; q++) if (hash01(bend + q, y >> 1, seed + 77) < 0.94 - Math.abs(q / w) * 0.5 * t) body.setPhys(bend + q, y, hex(q < 0 ? '#d8f1fb' : q === 0 ? '#9fd6ee' : '#5fa9d0'));
    }
    const [px, py] = [at + S * 1.8 * (side === 2 ? -1 : 1), y1];
    for (let y = -4 * S; y <= 4 * S; y++) for (let x = -8 * S; x <= 8 * S; x++) {
      const d = Math.hypot(x / 8, y / 4) / S + (noise((px + x) / S / 2, (py + y) / S / 2, seed + 78) - 0.5) * 0.5;
      if (d < 0.86) ground.setPhys(Math.round(px + x), Math.round(py + y), hex(d > 0.72 ? '#4a7f9e' : hash01((px + x) >> 2, (py + y) >> 1, seed + 79) < 0.12 ? '#bfe6f5' : '#6db2d6'));
    }
  }
  if (tier < 2) return finish(out); // sigue en uso: conserva su humo y sus luces
  if (tier > 2) tape(tools, size, tier === 4);
  out.emitters = [];
  if (tier > 2) { // de dónde cae el polvo (pixi-renderer.js)
    const z = tier === 3 ? H * 0.45 : heapMax;
    const [u, v] = tier === 3 ? Q : [(main[0] + main[1]) / 2, (main[2] + main[3]) / 2];
    const e = { x: (u - v) * 16, y: (u + v) * 8 - z, dust: tier };
    if (tier === 3) { // señal de peligro sobre lo que queda en pie y balizas en la cinta (pixi-renderer.js)
      const cx = Math.round((ox + ((main[0] + main[1]) / 2 - (main[2] + main[3]) / 2) * 16) * S);
      let y = 0;
      const solid = () => { for (let x = cx - 5 * S; x <= cx + 5 * S; x++) if (x >= 0 && x < pw && high[y * pw + x] > 1) return true; return false; };
      while (y < ph - 1 && !solid()) y++;
      const far = size - 0.07;
      e.sign = [cx / S - ox, y / S - oy - 9];
      e.lamps = [[0.07, far], [far, far], [far, 0.07]].map(([a, b]) => [(a - b) * 16, (a + b) * 8 - 8]);
    }
    out.emitters.push(e);
  }
  return finish(out);
}

/** Trazos con grosor sobre el volumen ya roto. */
function kit(body, S) {
  const { ox, oy } = body;
  const dot = (x, y, t, c) => { for (let j = 0; j < t; j++) for (let i = 0; i < t; i++) body.setPhys(x + i, y + j, c); };
  const at = ([u, v, z]) => [(ox + (u - v) * 16) * S, (oy + (u + v) * 8 - z) * S];
  const beam = (a, b, [light, mid, dark]) => {
    const [p, q] = [at(a), at(b)];
    const n = Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])));
    const steep = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
    for (let k = 0; k <= n; k++) {
      const [x, y] = [Math.round(p[0] + ((q[0] - p[0]) * k) / n), Math.round(p[1] + ((q[1] - p[1]) * k) / n)];
      if (S < 4) { for (let w = 0; w < 3; w++) body.setPhys(x + (steep ? w - 1 : 0), y + (steep ? 0 : w - 1), w === 0 ? light : w === 1 ? mid : tint(dark, 0.62)); continue; }
      for (let w = 0; w < 6; w++) body.setPhys(x + (steep ? w - 3 : 0), y + (steep ? 0 : w - 3), w === 0 || w === 5 ? tint(dark, 0.62) : w < 3 ? light : w === 3 ? mid : dark);
    }
  };
  return { dot, beam, at, body, S };
}

/** Polvo y cascotes sueltos en la parcela. */
function dust(ground, S, ox, oy, size, main, tier, seed) {
  const { data, pw, ph } = ground;
  const reach = [0, 0.16, 0.3, 0.5, 0.75][tier];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const i = (y * pw + x) * 4;
    if (data[i + 3] < 255) continue;
    const X = ((x + 0.5) / S - ox) / 16;
    const Y = ((y + 0.5) / S - oy) / 8;
    const [u, v] = [(X + Y) / 2, (Y - X) / 2];
    const d = Math.max(main[0] - u, u - main[1], main[2] - v, v - main[3]);
    const k = 1 - d / reach + (noise(u * 6, v * 6, seed + 71) - 0.5) * 0.9;
    if (k <= 0) continue;
    const chip = hash01(Math.floor(u * 34), Math.floor(v * 34), seed + 72);
    if (chip < 0.05 * k) { const c = CONCRETE[chip < 0.02 ? 0 : 2]; for (let q = 0; q < 3; q++) data[i + q] = c[q]; continue; }
    const a = Math.min(0.5, Math.floor(k * 4) / 4 * 0.5);
    for (let q = 0; q < 3; q++) data[i + q] += ([150, 138, 122][q] - data[i + q]) * a;
  }
}

/** Cinta de peligro en los dos lados que dan al jugador; en las ruinas (`old`), una valla gris ya sin color. */
function tape(tools, size, old) {
  const { at, body, S } = tools;
  const e = size - 0.07;
  const line = (a, b) => {
    const [p, q] = [at(a), at(b)];
    const n = Math.round(Math.abs(q[0] - p[0]));
    const posts = Math.max(2, Math.round(size * 1.4));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const sag = Math.sin(((t * posts) % 1) * Math.PI) * 1.1 * S;
      const [x, y] = [Math.round(p[0] + (q[0] - p[0]) * t), Math.round(p[1] + (q[1] - p[1]) * t + sag)];
      if (old) { for (const drop of [0, 2.4 * S]) for (let w = 0; w < Math.max(1, S >> 1); w++) body.setPhys(x, Math.round(p[1] + (q[1] - p[1]) * t + drop) + w, hex(w ? '#6f7178' : '#a9abb0')); continue; }
      for (let w = 0; w < S + 1; w++) body.setPhys(x, y + w, Math.floor((k + w) / (S * 1.75)) % 2 ? hex(w ? '#e8b21c' : '#ffd85a') : hex('#24262d'));
    }
    for (let k = 0; k <= posts; k++) {
      const [x, y] = [Math.round(p[0] + ((q[0] - p[0]) * k) / posts), Math.round(p[1] + ((q[1] - p[1]) * k) / posts)];
      for (let h = -S - 1; h < 6 * S; h++) for (let w = 0; w < S; w++) body.setPhys(x + w - (S >> 1), y + h, hex(old ? (w === 0 ? '#b4b6ba' : w === S - 1 ? '#55575e' : '#8b8d94') : h < -1 ? '#f4f1e8' : w === 0 ? '#e2622f' : w === S - 1 ? '#8c3212' : '#c94a1e'));
      for (let w = -S; w < S; w++) for (let h = 0; h < S - 1; h++) body.setPhys(x + w, y + 6 * S - 1 + h, hex('#2b2d35'));
    }
  };
  line([0.07, e, 6], [e, e, 6]);
  line([e, e, 6], [e, 0.07, 6]);
}

function finish(out) {
  out.comp.data.fill(0);
  out.comp.draw(out.ground);
  out.comp.draw(out.body);
  return out;
}

/** Pasa un dibujo de densidad 4 a la densidad `S` (1 o 2) promediando bloques. */
export function shrink(out, S) {
  const k = out.S / S;
  const less = (pc) => {
    const r = new pc.constructor(pc.w, pc.h, pc.ox, pc.oy, S);
    for (let y = 0; y < r.ph; y++) for (let x = 0; x < r.pw; x++) {
      let [a, b, c, n, alpha] = [0, 0, 0, 0, 0];
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const q = ((y * k + j) * pc.pw + x * k + i) * 4;
        const w = pc.data[q + 3];
        a += pc.data[q] * w; b += pc.data[q + 1] * w; c += pc.data[q + 2] * w; alpha += w; n++;
      }
      if (alpha / n < 100) { if (alpha / n > 24 && pc !== out.body) r.data.set([a / alpha, b / alpha, c / alpha, alpha / n], (y * r.pw + x) * 4); continue; }
      r.data.set([a / alpha, b / alpha, c / alpha, pc === out.body ? 255 : alpha / n], (y * r.pw + x) * 4);
    }
    return r;
  };
  const [body, ground] = [less(out.body), less(out.ground)];
  const comp = new body.constructor(out.W, out.H, out.ox, out.oy, S);
  comp.draw(ground);
  comp.draw(body);
  return { ...out, body, ground, comp, S };
}
