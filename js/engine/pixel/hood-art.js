/**
 * LO QUE EL BARRIO LE HACE A UNA FACHADA
 * Trabaja sobre el edificio ya dibujado usando su volumen: cada píxel sabe a qué punto (u, v, z) y a qué cara
 * pertenece, así que la suciedad chorrea por la pared, los tablones caen sobre las ventanas y los grafitis siguen
 * el plano del muro. Un barrio próspero pone jardineras; uno que decae acumula suciedad, baja persianas, pierde
 * pintura y tejas, y acaba con pintadas y tablones. Todo mide en píxeles lógicos: sirve a cualquier densidad.
 *
 * El aspecto (hood-look.js) es un texto: un grado — p jardineras, q alguna jardinera, 1 descuidado, 2 en declive,
 * m marginal, a abandonado — y, detrás, `g` si el aire es sucio y `x` si está cerrado o tapiado por el barrio.
 */

import { hex, hash01 } from './pixel-canvas.js';
import { clamp, noise, graffiti, scribble, SIGNS } from './hood-kit.js';

const BRICK = ['#a85a44', '#b96a50', '#8f4838'].map(hex);
const WOOD = ['#b5864e', '#9a6c3a', '#8a5d31', '#a87a45'].map(hex);
const PETAL = ['#f2557a', '#ffd34f', '#ffffff', '#ff8a4c', '#b57bea'].map(hex);
const PLANE = 32; // planos por casilla
const COVER = 0.6; // parte de una celda que ha de ser pared para pintar en ella

/** Desgaste de cada grado, de 0 a 1. */
const WEAR = {
  1: { dirt: 0.4, peel: 0.12, fade: 0.2, roof: 0.12, dry: 0.35 },
  2: { dirt: 0.75, peel: 0.3, fade: 0.42, roof: 0.36, dry: 0.62 },
  m: { dirt: 0.9, peel: 0.5, fade: 0.38, roof: 0.6, dry: 0.85 },
  a: { dirt: 1, peel: 0.75, fade: 0.72, roof: 1, dry: 1 },
};
const SMOG = { dirt: 0.5, fade: 0.42, dry: 0.65, soot: 0.95 };

// ---------------------------------------------------------------------------
// Volumen: paredes y ventanas
// ---------------------------------------------------------------------------

/** Paredes del edificio, de mayor a menor. Cada una con sus píxeles y una rejilla de celdas de un píxel lógico. */
function wallsOf(body, panes) {
  const { geo, data, S } = body;
  const total = geo.length / 4;
  const keyOf = (n) => {
    const k = geo[n * 4 + 3];
    if ((k !== 1 && k !== 2) || !data[n * 4 + 3]) return -1;
    return (Math.round((k === 1 ? geo[n * 4 + 1] : geo[n * 4]) * PLANE) + PLANE) * 2 + k - 1;
  };
  const count = new Map();
  const keys = new Int32Array(total);
  for (let n = 0; n < total; n++) {
    const q = keyOf(n);
    keys[n] = q;
    if (q >= 0) count.set(q, (count.get(q) || 0) + 1);
  }
  // los planos pegados (revoque, zócalo, molduras) cuentan como uno solo
  const roots = [];
  const owner = new Map();
  for (const [q, c] of [...count].sort((a, b) => b[1] - a[1])) {
    let r = roots.find((o) => (o.key & 1) === (q & 1) && Math.abs(o.key - q) <= 2);
    if (!r) roots.push((r = { key: q, n: 0 }));
    r.n += c;
    owner.set(q, r);
  }
  const walls = roots.filter((r) => r.n > 15 * S * S);
  for (const w of walls) Object.assign(w, { face: (w.key & 1) + 1, px: new Int32Array(w.n), fill: 0, a0: Infinity, a1: -Infinity, z1: 0 });
  for (let n = 0; n < total; n++) {
    const w = keys[n] >= 0 ? owner.get(keys[n]) : null;
    if (!w || !w.px) continue;
    w.px[w.fill++] = n;
    const a = geo[n * 4 + (w.face === 1 ? 0 : 1)] * 16;
    w.a0 = Math.min(w.a0, a); w.a1 = Math.max(w.a1, a); w.z1 = Math.max(w.z1, geo[n * 4 + 2]);
  }
  for (const w of walls) {
    w.a0 = Math.floor(w.a0);
    w.cols = Math.floor(w.a1) - w.a0 + 1;
    w.rows = Math.floor(w.z1) + 1;
    w.all = new Uint16Array(w.cols * w.rows);
    w.free = new Uint16Array(w.cols * w.rows);
    w.glass = new Uint8Array(w.cols * w.rows);
    w.used = new Uint8Array(w.cols * w.rows);
    for (const n of w.px) {
      const z = geo[n * 4 + 2];
      if (z < 0) continue;
      const c = Math.floor(z) * w.cols + Math.floor(geo[n * 4 + (w.face === 1 ? 0 : 1)] * 16) - w.a0;
      w.all[c]++;
      if (panes && panes[n]) w.glass[c] = 1; else w.free[c]++;
    }
  }
  return walls;
}

/** Ventanas: los cristales cercanos de una misma pared, juntos. { wall, a0, a1, z0, z1 } */
function windowsOf(walls) {
  const out = [];
  for (const wall of walls) {
    const { cols, rows, glass } = wall;
    const seen = new Uint8Array(glass.length);
    for (let start = 0; start < glass.length; start++) {
      if (!glass[start] || seen[start]) continue;
      const w = { wall, a0: Infinity, a1: -Infinity, z0: Infinity, z1: -Infinity };
      const list = [start];
      seen[start] = 1;
      while (list.length) {
        const c = list.pop();
        const [a, z] = [c % cols, Math.floor(c / cols)];
        w.a0 = Math.min(w.a0, a); w.a1 = Math.max(w.a1, a + 1); w.z0 = Math.min(w.z0, z); w.z1 = Math.max(w.z1, z + 1);
        for (let j = Math.max(0, z - 2); j <= Math.min(rows - 1, z + 2); j++) for (let i = Math.max(0, a - 1); i <= Math.min(cols - 1, a + 1); i++) {
          const q = j * cols + i;
          if (glass[q] && !seen[q]) { seen[q] = 1; list.push(q); }
        }
      }
      w.a0 += wall.a0; w.a1 += wall.a0;
      if (w.a1 - w.a0 >= 2 && w.z1 - w.z0 >= 2) out.push(w);
    }
  }
  return out;
}

/** Recorre los píxeles de la pared que caen en el recuadro: fn(n, a, z). */
function within(geo, wall, a0, a1, z0, z1, fn) {
  const k = wall.face === 1 ? 0 : 1;
  for (const n of wall.px) {
    const a = geo[n * 4 + k] * 16;
    if (a < a0 || a > a1) continue;
    const z = geo[n * 4 + 2];
    if (z >= z0 && z <= z1) fn(n, a, z);
  }
}

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

const put = (d, o, c, k) => { d[o] = c[0] * k; d[o + 1] = c[1] * k; d[o + 2] = c[2] * k; };
const blend = (d, o, r, g, b, t) => { d[o] += (r - d[o]) * t; d[o + 1] += (g - d[o + 1]) * t; d[o + 2] += (b - d[o + 2]) * t; };

/** Verde → paja. */
export function wither(d, o, k) {
  const g = d[o + 1] - Math.max(d[o], d[o + 2] * 1.02);
  if (!k || g < 7) return;
  const l = (d[o] + d[o + 1] * 1.4 + d[o + 2] * 0.6) / 3;
  blend(d, o, Math.min(255, l * 1.12), l * 0.96, l * 0.6, clamp(k * (0.5 + g / 60), 0, 0.95));
}

/** Suciedad que chorrea, pintura que se cae, tejas que faltan, hollín y jardín seco. */
function weather(r, { dirt = 0, peel = 0, fade = 0, roof = 0, dry = 0, soot = 0, cloth = 0 }, seed) {
  const { body, ground, panes } = r;
  const { geo, data: d, pw, S } = body;
  const half = Math.max(1, S >> 1);
  const th = 1 - peel * 0.5;
  for (let n = 0; n < geo.length / 4; n++) {
    const o = n * 4;
    if (!d[o + 3]) continue;
    const k = geo[o + 3];
    wither(d, o, dry);
    if (fade) {
      const l = d[o] * 0.35 + d[o + 1] * 0.5 + d[o + 2] * 0.15;
      blend(d, o, l * 1.02, l, l * 0.94, fade * (k > 10 && !cloth ? 0.5 : 1));
      // toldos: cercos de mugre y jirones
      if (cloth && geo[o + 2] > 6) {
        const m = noise(geo[o] * 6, geo[o + 1] * 6, seed + 11);
        if (m > 0.72 - cloth * 0.1) blend(d, o, 96, 84, 68, m > 0.8 - cloth * 0.1 ? 0.6 : 0.34);
      }
    }
    if (!k || k > 10) continue;
    const z = geo[o + 2];
    const dith = (Math.floor((n % pw) / half) + Math.floor(Math.floor(n / pw) / half)) % 2 ? 0.05 : -0.05;
    if (k <= 2) {
      const a = geo[o + k - 1] * 16;
      const sh = k === 1 ? 1 : 0.68;
      const glass = panes && panes[n];
      if (peel && !glass) {
        const pn = noise(a / 3.4 + k * 9, z / 3, seed + 31) * 0.75 + noise(a * 1.1, z * 1.1, seed + 32) * 0.25;
        if (pn > th) { // se ve el ladrillo
          const row = Math.floor(z / 0.75);
          const off = (row % 2) * 0.75;
          const bx = (((a + off) % 1.5) + 1.5) % 1.5;
          put(d, o, z - row * 0.75 < 0.2 || bx < 0.22 ? [176, 160, 142] : BRICK[Math.floor(hash01(Math.floor((a + off) / 1.5), row, seed) * 3)], sh * 0.95);
          continue;
        }
        if (pn > th - 0.03) { blend(d, o, 236 * sh, 228 * sh, 212 * sh, 0.55); continue; }
      }
      let t = dirt * (clamp(1 - z / 4.5, 0, 1) * 0.55 + clamp(noise(a * 1.2, z * 0.14, seed + 3) - 0.46, 0, 1) * 1.1);
      t = Math.floor((t + dith) * 9) / 9;
      if (t > 0) blend(d, o, 92 * sh, 82 * sh, 66 * sh, Math.min(t, 0.62));
      if (soot) {
        const s = Math.floor((soot * clamp(noise(a * 0.9, z * 0.1, seed + 5) * 0.9 - 0.12 + (glass ? 0.1 : 0), 0, 1) + dith) * 9) / 9;
        if (s > 0) blend(d, o, 58, 56, 62, Math.min(s, 0.6));
      }
    } else if (z > 5 && (roof || soot)) {
      const [u, v] = [geo[o], geo[o + 1]];
      const m = noise(u * 7, v * 7, seed + 6);
      if (roof) {
        const cell = noise(Math.floor(u * 11) * 0.6, Math.floor(k === 4 ? z / 1.5 : v * 11) * 0.6, seed + 7);
        if (cell > 1 - roof * 0.34) { // teja que falta: se ven los listones
          if (Math.floor((k === 4 ? z : u * 16) / 0.8) % 2) blend(d, o, 52, 42, 42, 0.9); else blend(d, o, 112, 84, 60, 0.9);
          continue;
        }
        if (m > 1 - roof * 0.45) blend(d, o, 96, 112, 66, 0.34); // musgo
      }
      if (soot) blend(d, o, 66, 64, 70, Math.max(0, Math.floor((soot * (0.25 + m * 0.35) + dith) * 9) / 9));
    }
  }
  const g = ground.data;
  for (let o = 0; o < g.length; o += 4) {
    if (!g[o + 3]) continue;
    wither(g, o, dry);
    const n = o / 4;
    const t = (Math.floor((noise((n % ground.pw) / S / 6.5, Math.floor(n / ground.pw) / S / 3.25, seed + 8) - 0.35) * 10) / 10) * (dirt + soot) * 0.5;
    if (t > 0) blend(g, o, 84, 78, 70, Math.min(t, 0.5));
  }
}

/** Tablones clavados sobre parte de las ventanas (`share`) y cristales rotos en otras (`broken`). */
function board(r, share, broken, seed) {
  const { geo, data: d, lights } = r.body;
  r.windows.forEach((w, i) => {
    const h = hash01(i, 7, seed);
    if (h > share + broken) return;
    const sh = w.wall.face === 1 ? 1 : 0.7;
    if (h < share) {
      const T = 2.1; // ancho de un tablón
      const tilt = (hash01(i, 3, seed) - 0.5) * 0.12;
      within(geo, w.wall, w.a0 - 1.1, w.a1 + 1.1, w.z0 - 0.5, w.z1 + 0.5, (n, a, z) => {
        const o = n * 4;
        if (lights) lights[n] = 0;
        const zz = z - w.z0 + 0.5 + (a - w.a0) * tilt;
        const row = Math.floor(zz / T);
        const f = zz - row * T;
        if (f > T - 0.28) { if (r.panes[n]) put(d, o, [26, 24, 30], 1); return; } // rendija
        if (a < w.a0 - 1.1 + hash01(row, i, seed + 2) * 0.7 || a > w.a1 + 1.1 - hash01(row, i, seed + 3) * 0.7) return;
        const nail = Math.abs(f - T * 0.45) < 0.16 && (Math.abs(a - w.a0 + 0.1) < 0.16 || Math.abs(a - w.a1 + 0.1) < 0.16);
        const g = f > T - 0.55 ? 1.32 : f < 0.3 ? 0.58 : 0.95 + (noise(a * 0.7, zz * 5, seed) - 0.5) * 0.35;
        put(d, o, nail ? [44, 44, 44] : WOOD[Math.floor(hash01(row, i, seed + 4) * 4)], (nail ? 1 : g) * sh);
      });
      return;
    }
    const [ca, cz] = [(w.a0 + w.a1) / 2 + h - 0.5, (w.z0 + w.z1) / 2];
    const size = Math.min(w.a1 - w.a0, w.z1 - w.z0) * 0.4;
    within(geo, w.wall, w.a0, w.a1, w.z0, w.z1, (n, a, z) => {
      if (!r.panes[n]) return;
      if (lights) lights[n] = 0;
      const o = n * 4;
      const R = Math.hypot(a - ca, z - cz);
      const lim = (0.7 + 0.9 * hash01(Math.floor((Math.atan2(z - cz, a - ca) + 4) * 2.2), i, seed + 5)) * size;
      if (R < lim) put(d, o, [30, 32, 44], 1);
      else if (r.night) put(d, o, [43, 46, 64], R < lim + 0.3 ? 1.6 : 1);
      else if (R < lim + 0.3) for (let q = 0; q < 3; q++) d[o + q] = d[o + q] * 1.25 + 24;
    });
  });
}

/** Persianas bajadas, del todo o a medias, en parte de las ventanas. */
function shutters(r, share, seed) {
  const { geo, data: d, lights } = r.body;
  r.windows.forEach((w, i) => {
    if (hash01(i, 21, seed) > share) return;
    const sh = w.wall.face === 1 ? 1 : 0.72;
    const low = w.z0 + (w.z1 - w.z0) * (hash01(i, 22, seed) < 0.6 ? 0 : 0.35);
    within(geo, w.wall, w.a0, w.a1, low, w.z1, (n, a, z) => {
      const f = (z * 1.35) % 1;
      if (lights) lights[n] = 0;
      put(d, n * 4, [142, 146, 150], (z - low < 0.5 ? 0.7 : f < 0.3 ? 0.74 : f > 0.75 ? 1.12 : 0.96) * sh);
    });
  });
}

/** De noche, ventanas a oscuras: hay casas vacías. */
function darken(r, share, seed) {
  const { geo, data: d, lights } = r.body;
  r.windows.forEach((w, i) => {
    if (hash01(i, 31, seed) > share) return;
    within(geo, w.wall, w.a0, w.a1, w.z0, w.z1, (n) => { if (r.panes[n]) { put(d, n * 4, [43, 46, 64], 1); if (lights) lights[n] = 0; } });
  });
}

/** Jardineras con flores bajo las ventanas de los pisos. */
function planters(r, share, seed) {
  const { geo, data: d, lights } = r.body;
  r.windows.forEach((w, i) => {
    if (w.z0 < 2.5 || hash01(i, 9, seed) > share) return;
    const sh = w.wall.face === 1 ? 1 : 0.76;
    const hue = Math.floor(hash01(i, 2, seed) * 5);
    within(geo, w.wall, w.a0 - 0.5, w.a1 + 0.5, w.z0 - 1.7, w.z0 + 1.1, (n, a, z) => {
      const f = z - w.z0;
      let c = null;
      if (f < -0.6) c = f > -0.85 ? [196, 120, 78] : f < -1.5 ? [104, 54, 36] : [158, 88, 56];
      else {
        const q = hash01(Math.floor(a * 2), Math.floor(z * 2), seed + i);
        if (f < 0.1 + q) c = q > 0.66 ? PETAL[(hue + (q > 0.85 ? 1 : 0)) % 5] : q > 0.33 ? [86, 156, 74] : [52, 112, 62];
      }
      if (!c) return;
      put(d, n * 4, c, sh);
      if (lights) lights[n] = 0;
    });
  });
}

/**
 * Pega un dibujo (4 píxeles por píxel lógico) en el hueco más libre de las paredes, cerca del suelo.
 * @param {boolean} over también por encima de ventanas y puertas
 * @returns {boolean} si cupo
 */
function paste(r, im, { low = 1, high = 13, need = 0.55, seed = 0, over = true } = {}) {
  const { geo, data: d, S, lights } = r.body;
  const [W, H] = [Math.ceil(im.w / 4), Math.ceil(im.h / 4)];
  let best = null;
  for (const p of r.walls) {
    const { cols, rows } = p;
    const cells = over ? p.all : p.free;
    // suma acumulada de celdas válidas: contar un recuadro cuesta lo mismo sea cual sea su tamaño
    const sat = new Int32Array((cols + 1) * (rows + 1));
    for (let z = 0; z < rows; z++) for (let a = 0; a < cols; a++) {
      const c = z * cols + a;
      sat[(z + 1) * (cols + 1) + a + 1] = (cells[c] >= COVER * S * S && !p.used[c] ? 1 : 0) + sat[z * (cols + 1) + a + 1] + sat[(z + 1) * (cols + 1) + a] - sat[z * (cols + 1) + a];
    }
    for (let a = 0; a + W <= cols; a++) for (let z = low; z <= high && z + H <= Math.max(rows - 3, low + H); z++) { // por debajo de la cornisa
      const top = Math.min(rows, z + H);
      const f = (sat[top * (cols + 1) + a + W] - sat[z * (cols + 1) + a + W] - sat[top * (cols + 1) + a] + sat[z * (cols + 1) + a]) / (W * H);
      const score = f - z * 0.012 + hash01(a + p.a0, z, seed) * 0.03;
      if (f >= need && (!best || score > best.score)) best = { score, p, a, z };
    }
  }
  if (!best) return false;
  const { p, z: z0 } = best;
  for (let j = z0; j < Math.min(p.rows, z0 + H); j++) for (let i = 0; i < W; i++) p.used[j * p.cols + best.a + i] = 1;
  const a0 = best.a + p.a0;
  const front = p.face === 1;
  within(geo, p, a0, a0 + W, z0, z0 + H, (n, a, z) => {
    if (!over && r.panes[n]) return;
    const x = Math.floor((front ? a - a0 : a0 + W - a) * 4 + 0.01);
    const y = Math.floor((z0 + H - z) * 4);
    if (x < 0 || y < 0 || x >= im.w || y >= im.h) return;
    const i = (y * im.w + x) * 4;
    if (!im.data[i + 3]) return;
    const o = n * 4;
    const L = clamp((d[o] * 0.3 + d[o + 1] * 0.5 + d[o + 2] * 0.2) / (front ? 190 : 130), 0.78, 1.1);
    const k = (front ? 1 : 0.74) * (0.55 + 0.45 * L);
    blend(d, o, Math.min(255, im.data[i] * k), Math.min(255, im.data[i + 1] * k), Math.min(255, im.data[i + 2] * k), 0.92);
    if (lights) lights[n] = 0;
  });
  return true;
}

// ---------------------------------------------------------------------------
// Receta de cada grado
// ---------------------------------------------------------------------------

const SHOPS = new Set(['shop', 'super', 'market', 'boulevard']);
/** Tipos de dibujo que el barrio cambia: viviendas y comercios. */
export const dressed = (kind) => kind === 'house' || kind === 'social' || kind === 'tower' || SHOPS.has(kind);

/**
 * Viste o desgasta un edificio recién dibujado (antes de sus luces de noche y de sus daños).
 * @param {{body, ground}} out dibujo con volumen: body.geo y body.paneMap
 * @param {object} p parámetros del dibujo; `p.hood` es el aspecto
 */
export function dressHood(out, p, kind) {
  const { hood } = p;
  const { body, ground } = out;
  if (!hood || !body.geo || !body.paneMap) return;
  const grade = hood[0];
  const smog = hood.includes('g');
  const shut = hood.includes('x');
  const lot = p.lot || 0;
  const shop = SHOPS.has(kind);
  const big = kind === 'social' || kind === 'tower' || (p.size || 1) > 2;
  const seed = lot * 9 + 2 + (typeof p.kind === 'number' ? p.kind * 5 : p.size || 0);
  const r = { body, ground, panes: body.paneMap, night: !!p.night };
  const wear = { ...WEAR[grade] };
  if (kind === 'market' && wear.dirt) Object.assign(wear, { roof: 0, cloth: wear.dirt, fade: Math.min(0.8, wear.fade + 0.15) });
  if (smog) for (const k of Object.keys(SMOG)) wear[k] = Math.max(wear[k] || 0, SMOG[k]);
  if (Object.keys(wear).length) weather(r, wear, seed);
  if (p.damage || grade === 'g') return; // dañado: bastante tiene con sus grietas
  r.walls = wallsOf(body, r.panes);
  r.windows = windowsOf(r.walls);
  if (grade === 'p' || grade === 'q') planters(r, grade === 'p' ? 0.9 : 0.5, seed);
  else if (grade === '1') shutters(r, shop ? 0.12 : 0.22, seed);
  else if (grade === '2') {
    board(r, lot === 2 ? 0.14 : 0, 0.1, seed);
    shutters(r, shut ? 1 : shop ? 0.3 : 0.45, seed);
    if (p.night && !shop) darken(r, 0.35, seed);
    if (shut) paste(r, shop ? SIGNS.shut() : SIGNS.sale(), { low: 3, need: 0.6, seed });
    else if (lot === 1 && !shop) paste(r, SIGNS.sale(), { low: 3, need: 0.6, seed });
    if (lot % 2 === 0) paste(r, scribble(lot ? 'ISO' : 'NEO', lot ? '#1d2a6b' : '#2b3044'), { over: false, need: 0.6, seed });
    if (big) paste(r, scribble('PUM', '#a02a4a'), { over: false, need: 0.6, seed: seed + 4 });
  } else if (grade === 'm' || grade === 'a') {
    const old = grade === 'a';
    if (shut) board(r, big ? 0.55 : old ? 0.8 : 1, big ? 0.4 : old ? 0.2 : 0, seed);
    else board(r, big ? 0.25 : old ? 0.5 : shop ? 0.15 : 0.3, old ? 0.35 : 0.25, seed);
    if (p.night) darken(r, shut || old ? 1 : 0.62, seed);
    if (shut && shop) paste(r, old ? SIGNS.let() : SIGNS.shut(), { low: 3, need: 0.55, seed });
    if (big) {
      for (const [word, i] of [['RUMBA', 0], [lot % 2 ? 'KRAK' : 'ZAS!', 5]]) {
        if (!paste(r, graffiti(word, 3, old), { need: 0.6, high: 9, seed: seed + i })) paste(r, graffiti(word, 2, old), { need: 0.5, high: 9, seed: seed + i });
      }
    } else if (!old || lot % 2 === 0) paste(r, graffiti(['KRAK', 'ZAS', 'OLA', 'ISO'][(lot + seed) % 4], 2, old), { need: 0.5, seed });
    if (!old) paste(r, scribble(['NEO', 'PUM', 'ISO', 'ZAS'][lot], lot % 2 ? '#a02a4a' : '#1d2a6b'), { over: false, need: 0.5, seed: seed + 9 });
  }
}
