/**
 * PIEZAS DE ARQUITECTURA CON VOLUMEN (sobre mesh-kit.js)
 * Materiales (tablas, ladrillo, piedra, estuco, tejas…), ventanas con su habitación detrás del cristal, puertas,
 * tejados con alero, chimeneas, balcones, porches y todo lo que llena un jardín. Medidas en casillas: una persona
 * mide 0,34 y una puerta 0,42. En las piezas de pared, `side` es 'f' (la que mira a la calle) o 'l' (el costado),
 * `w` dónde está esa pared y `a` la posición a lo largo de ella.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { hex, mix, hash01 } from './pixel-canvas.js';

const fr = (v) => v - Math.floor(v);
const { sin, cos, PI, min, max, abs, floor, hypot } = Math;

const WHITE = ['#4a5568', '#76849a', '#a3afbe', '#cdd2d4', '#eeede6', '#ffffff', '#ffffff'];
const SKY = ramp7(['#1d3350', '#2c5278', '#4579a6', '#6fa6cf', '#9fcbe8', '#cfe8f7', '#ffffff']);
const DARK = ramp7(['#101725', '#182234', '#223049', '#2d3f5e', '#3d5478', '#56719a', '#7f9cc2']);
const GLOW = ramp7(['#8a4a1c', '#b8692a', '#dd933c', '#f5b94a', '#fbd06a', '#fde68a', '#fff6c2']);
const LEAF_STOPS = ['#3f9e55', '#d9b73a', '#d27a2a', '#b04a34'].map(hex);

export function createArch(m, o = {}) {
  const { mat, box, poly, tube, ball, path, slab, at, turn, onWall, group, lamp, night, seed, S } = m;
  const look = o.look || { snow: 0, cover: 1, tint: 0 };
  const dead = !!(o.closed || o.vacant || o.suspended); // sin luz ni vida
  const wear = o.wear || 0;
  const px = 1 / (22.627 * S);
  const fine = S >= 8;
  const far = S < 4; // de lejos, lo mismo con menos piezas: la ciudad entera se dibuja así al cargar
  let serial = 0;
  const R = (k, s = 0) => hash(k, s, seed + 300);
  const lineOf = (w) => max(w, px * 0.95); // una junta nunca baja de un píxel

  // ---- materiales ----
  const grime = (c, top = 0) => { if (wear >= 50) { const n = noise(c.a * 7, c.b * 9, seed + 9); if (n > (wear >= 75 ? 0.56 : 0.68)) c.s -= 0.8; } if (top && c.z < top && noise(c.a * 12, c.b * 7, 9) > 0.55) c.s -= 0.35; };
  /** Tablas horizontales solapadas. */
  const boards = (color, h = 0.036, s = 1) => mat(color, (c) => {
    const row = floor(c.b / h);
    const g = c.b - row * h;
    const off = c.a + hash(row, 1, s) * 0.5;
    const piece = floor(off / 0.42);
    c.s = (hash(row, piece, 3) - 0.5) * 0.7;
    if (g < lineOf(0.005)) c.s -= 1.25; else if (g > h - lineOf(0.006)) c.s += 0.45;
    if (off - piece * 0.42 < px) c.s -= 0.8;
    if (fine && noise(c.a * 9 + row * 7, c.b * 200, 4) > 0.82) c.s -= 0.4;
    grime(c, 0.16);
  });
  /** Tablas verticales con tapajuntas. */
  const planks = (color, w = 0.05) => mat(color, (c) => {
    const k = floor(c.a / w);
    const g = c.a - k * w;
    c.s = (hash(k, 7, seed) - 0.5) * 0.8;
    if (g < lineOf(0.006)) c.s -= 1.2; else if (g < lineOf(0.006) * 2) c.s += 0.4;
    if (fine && noise(c.a * 190, c.b * 8, 5) > 0.8) c.s -= 0.4;
    grime(c);
  });
  const brick = (color, mortar = '#d8c8b4', h = 0.033, w = 0.074) => {
    const mr = ramp7(mortar);
    return mat(color, (c) => {
      const row = floor(c.b / h);
      const g = c.b - row * h;
      const x = c.a + (row & 1) * w * 0.5;
      const k = floor(x / w);
      const n = hash(k, row, 51);
      if (g < lineOf(0.004) || x - k * w < lineOf(0.004)) { if (!far) c.r = mr; c.s = -1.1; } else {
        c.s = n < 0.14 ? -0.95 : n > 0.86 ? 0.75 : (n - 0.5) * 0.7;
        if (g > h - px * 1.2) c.s += 0.35;
      }
      grime(c, 0.18);
    });
  };
  /** Mampostería irregular. */
  const stone = (color, h = 0.075, mortar = null) => {
    const mr = mortar && ramp7(mortar);
    return mat(color, (c) => {
      const row = floor(c.b / h + 0.25 * noise(c.a * 6, floor(c.b / h), 3));
      const g = c.b / h + 0.25 * noise(c.a * 6, floor(c.b / h), 3) - row;
      const w = 0.085 + hash(row, 2, 9) * 0.05;
      const x = c.a + hash(row, 5, 9) * 0.2;
      const k = floor(x / w);
      const e = x - k * w;
      const t = lineOf(0.006);
      if (g * h < t || e < t) { if (mr) c.r = mr; c.s = -1.6; } else {
        c.s = (hash(k, row, 52) - 0.5) * 1.5;
        if (g * h > h - t * 1.6 || e < t * 2) c.s += 0.5; else if (g * h < t * 2.2) c.s -= 0.4;
      }
      if (c.z < 0.1 && noise(c.a * 9, c.b * 20, 8) > 0.62) { c.r = ramp7('#6f8a4a'); c.s -= 0.2; }
      grime(c);
    });
  };
  const stucco = (color, chipped = false) => mat(color, (c) => {
    const n = noise(c.a * 5, c.b * 5, seed + 3) * 0.7 + noise(c.a * 31, c.b * 31, 4) * 0.3;
    c.s = n > 0.68 ? 0.35 : n < 0.3 ? -0.35 : 0;
    if (chipped && noise(c.a * 9 + 3, c.b * 8, seed + 11) > 0.9) { c.r = ramp7('#d2ab80'); c.s = hash(floor((c.a + (floor(c.b / 0.03) & 1) * 0.03) / 0.06), floor(c.b / 0.03), 2) * 0.8 - 0.6; }
    if (fine && c.b > 0.1 && noise(c.a * 60, c.b * 3, 6) > 0.83) c.s -= 0.3; // chorreones
    grime(c, 0.14);
  });
  const concrete = (color, w = 0.3, h = 0.28) => mat(color, (c) => {
    const e = min(fr(c.a / w) * w, fr(c.b / h) * h);
    c.s = (hash(floor(c.a / w), floor(c.b / h), 4) - 0.5) * 0.4;
    if (e < lineOf(0.004)) c.s -= 0.8;
    if (noise(c.a * 40, c.b * 40, 3) > 0.84) c.s -= 0.25;
    grime(c);
  });
  /** Troncos tumbados. */
  const logs = (color, h = 0.07) => mat(color, (c) => {
    const g = fr(c.b / h);
    const row = floor(c.b / h);
    c.s = (hash(row, 3, seed) - 0.5) * 0.5 + (g > 0.8 ? 0.9 : g > 0.55 ? 0.5 : g < 0.12 ? -1.9 : g < 0.3 ? -0.9 : 0);
    if (noise(c.a * 12 + row * 3, c.b * 120, 5) > 0.76) c.s -= 0.5;
  });
  const wood = (color, k = 60) => mat(color, (c) => { const g = noise(c.a * 9, c.b * k, 3) ; c.s += g > 0.74 ? -0.55 : g < 0.16 ? 0.35 : 0; });
  const deck = (color, w = 0.045, alongL = true) => mat(color, (c) => {
    const q = alongL ? c.f : c.l;
    const k = floor(q / w);
    c.s = (hash(k, 11, seed) - 0.5) * 0.7 - 0.2;
    if (q - k * w < lineOf(0.005)) c.s -= 1.4;
  });
  const white = mat(WHITE);
  const metal = (color, gloss = 0.6) => mat(color, null, { gloss });
  const iron = metal('#39404f', 0.4);

  // tejados: a a lo largo del alero y b subiendo por el faldón
  const moss = (c, k = 0.8) => { if (noise(c.u * 11, c.v * 11, seed + 12) > k + 0.1 && noise(c.u * 60, c.v * 60, 13) > 0.5) { c.r = ramp7('#66763c'); c.s -= 0.2; } };
  const shingles = (color, h = 0.046, w = 0.06, mossy = 0.8) => mat(color, (c) => {
    const row = floor(c.b / h);
    const g = c.b - row * h;
    const x = c.a + (row & 1) * w * 0.5 + hash(row, 3, 8) * 0.012;
    const k = floor(x / w);
    const n = hash(k, row, 20);
    c.s = n < 0.12 ? -0.9 : n > 0.9 ? 0.7 : (n - 0.5) * 0.8;
    if (g < lineOf(0.007)) c.s -= 1.5; else if (g < lineOf(0.007) * 2) c.s += 0.35;
    if (x - k * w < px) c.s -= 0.8;
    moss(c, mossy);
  });
  /** Teja árabe: canales redondeadas. */
  const pantiles = (color, w = 0.056, h = 0.085) => mat(color, (c) => {
    const k = floor(c.a / w);
    const q = (c.a - k * w) / w;
    const row = floor(c.b / h + hash(k, 1, 4) * 0.15);
    const g = fr(c.b / h + hash(k, 1, 4) * 0.15) * h;
    c.s = (hash(k, row, 21) - 0.5) * 0.9 + (q < 0.16 ? -1.9 : q < 0.34 ? 0.35 : q < 0.58 ? 0.75 : q < 0.8 ? -0.1 : -0.9);
    if (g < lineOf(0.008)) c.s -= 1;
    moss(c, 0.88);
  });
  /** Escamas de pez. */
  const scales = (color, h = 0.042, w = 0.05) => mat(color, (c) => {
    let row = floor(c.b / h);
    const g = c.b / h - row;
    let x = c.a / w + (row & 1) * 0.5;
    if (g < 0.5 - Math.sqrt(max(0, 0.25 - (fr(x) - 0.5) ** 2))) { row--; x = c.a / w + (row & 1) * 0.5; c.s = -0.9; } else c.s = 0;
    c.s += (hash(floor(x), row, 22) - 0.5) * 0.9;
    const e = g - (0.5 - Math.sqrt(max(0, 0.25 - (fr(x) - 0.5) ** 2)));
    if (abs(e) < lineOf(0.005) / h) c.s -= 1;
  });
  const seam = (color, w = 0.1) => mat(color, (c) => { const g = fr(c.a / w) * w; c.s = g < px * 1.1 ? 1 : g < px * 2.2 ? -1.1 : (hash(floor(c.a / w), 2, 5) - 0.5) * 0.3; }, { gloss: 0.35 });
  const membrane = (color) => mat(color, (c) => {
    const e = min(fr(c.a / 0.32) * 0.32, fr(c.b / 0.7) * 0.7);
    c.s = e < px * 1.1 ? -0.7 : noise(c.a * 5, c.b * 5, seed + 2) > 0.66 ? -0.4 : noise(c.a * 45, c.b * 45, 3) > 0.8 ? 0.35 : 0;
  });

  // ---- hojas y estaciones ----
  const leafTone = (color, th = 0) => {
    const t = max(0, min(0.999, (look.tint || 0) * 1.35 - th * 0.35)) * 3;
    const stops = [typeof color === 'string' ? hex(color) : color, ...LEAF_STOPS.slice(1)];
    const i = floor(t);
    return mix(stops[i], stops[i + 1], t - i);
  };
  const cover = (th = 0) => max(0, min(1, (look.cover === undefined ? 1 : look.cover) * 1.25 - th * 0.25));

  /** Mata redonda hecha de hojas sueltas. */
  const leaves = (c, r, color, { n = 70, leaf = 0.022, keep = 1, evergreen = false, bloom = null, flowers = 0, th = null } = {}) => {
    const key = ++serial;
    const col = evergreen ? color : leafTone(color, th === null ? R(key) : th + R(key) * 0.5);
    const [a, b, d] = typeof r === 'number' ? [r, r, r] : r;
    if (keep > 0.35) { const k = far ? 0.86 : 0.77; ball(c, [a * k, b * k, d * k], mat(col, (q) => { const g = noise(q.f * 62, q.l * 62 + q.z * 55, 9); q.s = far ? -1.9 : g > 0.62 ? -0.9 : g < 0.4 ? -2.8 : -1.9; }, { edge: 0.4 }), far ? 3 : 6); }
    const lm = mat(col, (q) => { q.s = q.a; }, { edge: 0.5 });
    const many = floor(n * (fine ? 1.3 : far ? 0.16 : 0.7));
    const size = leaf * (fine ? 1 : far ? 2.3 : 1.35);
    group(() => {
      for (let i = 0; i < many; i++) {
        if (hash(i, key, 31) > keep) continue;
        const t = Math.acos(1 - 1.8 * ((i + 0.5) / many));
        const u = i * 2.39996 + R(i, key) * 0.5;
        const q = [sin(t) * cos(u), sin(t) * sin(u), cos(t)];
        const k = 0.88 + R(i, key + 1) * 0.2;
        const p = [c[0] + q[0] * a * k, c[1] + q[1] * b * k, c[2] + q[2] * d * k];
        if (p[2] < 0.01) continue;
        const s = size * (0.8 + R(i, key + 2) * 0.5);
        const v = R(i, key + 3) * 6.28;
        const e = [cos(v) * s, sin(v) * s, (R(i, key + 4) * 0.7 - 0.5) * s];
        const g = [-sin(v) * s * 0.45, cos(v) * s * 0.45, s * 0.5];
        const sh = R(i, key + 5) * 1.1 - 0.65 + (k - 0.98) * 5;
        poly([[p[0] - e[0], p[1] - e[1], p[2] - e[2]], [p[0] + g[0], p[1] + g[1], p[2] + g[2]], [p[0] + e[0], p[1] + e[1], p[2] + e[2]], [p[0] - g[0], p[1] - g[1], p[2] - g[2] * 0.6]], lm, [[sh, 0], [sh, 0], [sh, 0], [sh, 0]], [[q[0], q[1], q[2] + 0.3], [q[0], q[1], q[2] + 0.3], [q[0], q[1], q[2] + 0.3], [q[0], q[1], q[2] + 0.3]]);
      }
    });
    if (bloom && keep > 0.5) for (let i = 0; i < flowers; i += far ? 3 : 1) {
      const t = 0.15 + R(i, key + 6) * 1.35;
      const u = R(i, key + 7) * 6.28;
      ball([c[0] + sin(t) * cos(u) * a * 1.02, c[1] + sin(t) * sin(u) * b * 1.02, c[2] + cos(t) * d * 1.02], 0.013, mat(Array.isArray(bloom) ? bloom[i % bloom.length] : bloom, null, { edge: 0.5 }), 3);
    }
  };

  /** Árbol con tronco, ramas y copa en racimos. kind: round, tall, pine, cypress, blossom, olive, palm. */
  const tree = (f, l, k = 1, kind = 'round') => at([f, l, 0], () => {
    const key = ++serial + floor(f * 97 + l * 53) + ((o.seed || 0) % 7);
    const bark = mat(kind === 'olive' ? '#8d8272' : '#7b5235', (c) => { c.s = noise(c.a * 50, c.b * 12, 4) > 0.6 ? -0.7 : 0.1; });
    const th = R(key, 1);
    const turnA = R(key, 2) * 6.28;
    if (kind === 'pine') {
      tube([0, 0, 0], [0, 0, 0.9], 0.03, 0.012, bark, 7);
      for (let i = 0; i < 6; i++) {
        const z = 0.16 + i * 0.135;
        const r = 0.24 * (1 - i / 7.2);
        const nm = mat(['#2f6b48', '#37784e', '#2a6044'][i % 3], (c) => { const q = fr(c.a * 22 + i * 0.3); c.s = (q < 0.3 ? -0.9 : q > 0.75 ? 0.5 : 0) + (c.b < 0.03 ? -0.6 : 0); }, { edge: 0.6 });
        group(() => { const n = 14; for (let j = 0; j < n; j++) { const t = (j / n) * 6.283 + i; const r1 = r * (0.85 + R(j, key + i) * 0.3); tube([0, 0, z + 0.19], [cos(t) * r1, sin(t) * r1, z - 0.02], 0.008, 0.045 * (1 - i / 9), nm, 4, false); } });
      }
      return;
    }
    if (kind === 'cypress') {
      tube([0, 0, 0], [0, 0, 0.2], 0.022, 0.02, bark, 6);
      for (let i = 0; i < 4; i++) leaves([0, 0, 0.22 + i * 0.19], [0.085 - i * 0.014, 0.085 - i * 0.014, 0.16], '#37693f', { n: 60, leaf: 0.018, evergreen: true });
      return;
    }
    if (kind === 'birch') {
      const white2 = mat('#eef0ec', (c) => { const n = hash(floor(c.b / 0.034), floor(c.a / 0.03), key); c.s = n > 0.72 && fr(c.b / 0.034) < 0.42 ? -4.2 : noise(c.a * 40, c.b * 9, 3) > 0.7 ? -0.9 : 0.1; });
      const k2 = cover(th);
      for (let s = 0; s < (key % 3 === 0 ? 1 : 2); s++) {
        const [dx, dy] = s ? [0.07, -0.05] : [-0.02, 0.02];
        const H = s ? 0.62 : 0.8;
        tube([dx, dy, 0], [dx * 1.9, dy * 1.9, H], 0.024 - s * 0.005, 0.01, white2, 8);
        for (let i = 0; i < 6; i++) {
          const t = turnA + i * 2.4 + s;
          const z = H * (0.5 + i * 0.1);
          const r = 0.1 * (1 - i * 0.1);
          const c = [dx * 1.6 + cos(t) * r, dy * 1.6 + sin(t) * r, z];
          tube([dx * 1.5, dy * 1.5, z - 0.07], c, 0.007, 0.003, white2, 4);
          if (k2 > 0.12) leaves(c, [0.085, 0.085, 0.1], ['#8cbf4f', '#9bc958', '#7db34a'][(key + i) % 3], { n: 52, keep: k2 * 0.92, leaf: 0.02, th: 2 });
        }
      }
      return;
    }
    if (kind === 'willow') {
      const k2 = cover(th);
      tube([0, 0, 0], [0, 0, 0.07], 0.07, 0.045, bark, 9, false); tube([0, 0, 0.05], [0.03, -0.02, 0.4], 0.046, 0.032, bark, 8);
      for (let i = 0; i < 5; i++) { const t = turnA + i * 1.257; tube([0.03, -0.02, 0.36], [0.03 + cos(t) * 0.17, -0.02 + sin(t) * 0.17, 0.6], 0.018, 0.008, bark, 5); }
      const col = leafTone('#93b94a', th);
      if (k2 > 0.3) leaves([0.02, -0.01, 0.64], [0.25, 0.25, 0.13], '#9cc253', { n: 120, leaf: 0.024, keep: k2 });
      const strand = mat(col, (c) => { c.s = c.a + (fr(c.b / 0.03) < 0.3 ? -0.7 : 0.1); }, { edge: 0.35 });
      const n2 = floor((fine ? 150 : far ? 46 : 90) * max(0.25, k2));
      const w2 = far ? 0.022 : fine ? 0.011 : 0.015;
      group(() => { for (let i = 0; i < n2; i++) {
        const t = i * 2.39996; const q = Math.sqrt((i + 0.5) / n2); const r = 0.1 + q * 0.23; const p = [0.02 + cos(t) * r, -0.01 + sin(t) * r];
        const z1 = 0.74 - q * q * 0.17; const z0 = 0.07 + R(i, key) * 0.2 + (1 - q) * 0.2; const o2 = [cos(t) * 0.05, sin(t) * 0.05]; const s = [-sin(t) * w2, cos(t) * w2]; const tn = R(i, key + 1) * 1.9 - 1.1 + (q - 0.5) * 0.9;
        const mid = [p[0] + o2[0], p[1] + o2[1], z1 - 0.1];
        poly([[p[0] - s[0], p[1] - s[1], z1], [p[0] + s[0], p[1] + s[1], z1], [mid[0] + s[0], mid[1] + s[1], mid[2]], [mid[0] - s[0], mid[1] - s[1], mid[2]]], strand, [[tn, z1], [tn, z1], [tn, mid[2]], [tn, mid[2]]], [cos(t), sin(t), 0.7]);
        poly([[mid[0] - s[0], mid[1] - s[1], mid[2]], [mid[0] + s[0], mid[1] + s[1], mid[2]], [mid[0] + o2[0] * 0.3, mid[1] + o2[1] * 0.3, z0]], strand, [[tn, mid[2]], [tn, mid[2]], [tn, z0]], [cos(t), sin(t), 0.35]);
      } });
      return;
    }
    const keep = kind === 'olive' ? 1 : cover(th);
    const h = kind === 'tall' ? 0.42 : kind === 'olive' ? 0.24 : 0.32;
    tube([0, 0, 0], [0, 0, 0.05], 0.05, 0.032, bark, 8, false);
    tube([0, 0, 0.04], [0.01, -0.01, h], 0.033, 0.022, bark, 8);
    const color = kind === 'blossom' ? (look.phase === undefined || (look.phase > 0.02 && look.phase < 0.26) ? '#ee9cc0' : '#5f9a4e') : kind === 'olive' ? '#8aa377' : ['#4a9a4e', '#5ca548', '#3f8f58'][key % 3];
    const n = kind === 'tall' ? 5 : 6;
    for (let i = 0; i < n; i++) {
      const t = turnA + i * 2.4;
      const r = i === 0 ? 0 : kind === 'tall' ? 0.08 : 0.15;
      const z = h + (kind === 'tall' ? 0.06 + i * 0.1 : i === 0 ? 0.24 : 0.08 + (i % 3) * 0.06);
      const c = [cos(t) * r, sin(t) * r, z];
      tube([0.01, -0.01, h - 0.04], [c[0] * 0.9, c[1] * 0.9, c[2]], 0.014, 0.007, bark, 5);
      if (keep < 0.6) for (let j = 0; j < 4; j++) { const w = t + j * 1.7; tube([c[0] * 0.8, c[1] * 0.8, c[2] - 0.03], [c[0] + cos(w) * 0.09, c[1] + sin(w) * 0.09, c[2] + 0.07 + j * 0.02], 0.006, 0.002, bark, 4); }
      const q = (kind === 'tall' ? 0.125 : i === 0 ? 0.155 : 0.135) * (0.92 + R(i, key) * 0.2);
      if (keep > 0.12) leaves(c, [q, q, q * 0.88], color, { n: 78, keep, leaf: 0.025, evergreen: kind === 'olive', th: (key % 4) * 0.85 }); // en otoño unos van del verde al oro y otros ya están rojos
    }
  }, [cos(0) * k, 0, 0], [0, k, 0], [0, 0, k]);

  const bush = (f, l, r = 0.1, color = '#4f9a4c', q = {}) => leaves([f, l, r * 0.72], [r, r, r * 0.85], color, { n: floor(60 * max(1, r / 0.1)), leaf: 0.02, keep: max(0.45, cover(R(floor(f * 90), floor(l * 90)))), ...q });
  /** Seto recortado. */
  const hedge = (f0, f1, l0, l1, h = 0.17, color = '#3f8549', evergreen = false) => {
    const col = evergreen ? hex(color) : leafTone(color, 0.6);
    const lm = mat(col, (c) => { const n = noise(c.a * 34, c.b * 34, 3); c.s = n > 0.66 ? 0.7 : n < 0.34 ? -1 : 0; if (hash(floor(c.a * 90), floor(c.b * 90), 5) > 0.86) c.s += 0.6; }, { edge: 0.7 });
    box(f0, f1, l0, l1, 0, h, lm);
    const key = ++serial;
    const len = max(f1 - f0, l1 - l0);
    group(() => { for (let i = 0; i < len * (fine ? 150 : 70); i++) { const p = [f0 + R(i, key) * (f1 - f0), l0 + R(i, key + 1) * (l1 - l0), h]; const s = 0.016; const a = R(i, key + 2) * 6.3; poly([[p[0] - cos(a) * s, p[1] - sin(a) * s, h], [p[0], p[1], h + 0.022], [p[0] + cos(a) * s, p[1] + sin(a) * s, h + 0.004]], lm, [[i * 0.1, 0], [i * 0.1, 0.01], [i * 0.1, 0]], [0, 0, 1]); } });
  };
  /** Parterre: tierra, mata baja y flores. */
  const flowers = (f0, f1, l0, l1, colors = ['#ef4d5a', '#f9a8d4', '#ffd23f'], dense = 130, z = 0) => {
    const key = ++serial;
    box(f0, f1, l0, l1, z, z + 0.018, mat('#6b4630', (c) => { c.s = noise(c.f * 50, c.l * 50, 6) > 0.6 ? 0.3 : -0.7; }));
    const live = cover(0.3);
    const n = floor((f1 - f0) * (l1 - l0) * dense * 10 * (fine ? 1 : far ? 0.25 : 0.6));
    const green = mat(leafTone('#4f9a44', 0.5), (c) => { c.s = c.a; }, { edge: 0.4 });
    for (let i = 0; i < n; i++) {
      const p = [f0 + 0.012 + R(i, key) * (f1 - f0 - 0.024), l0 + 0.012 + R(i, key + 1) * (l1 - l0 - 0.024)];
      const h = z + 0.035 + R(i, key + 2) * 0.03;
      const w = 0.014;
      const t = (R(i, key + 3) - 0.5) * 1.4;
      poly([[p[0] - w, p[1] + w, z + 0.01], [p[0], p[1], h], [p[0] + w, p[1] - w, z + 0.01]], green, [[t, 0], [t, 0], [t, 0]], [0.3, 0.3, 0.9]);
      if (hash(i, key, 8) < 0.42 * live) ball([p[0], p[1], h + 0.006], [0.0135, 0.0135, 0.011], mat(colors[i % colors.length], null, { edge: 0.5 }), 3);
    }
  };
  const ivy = (side, w, a0, a1, z0, z1, k = 1, bloom = null) => onWall(side, w, () => {
    const key = ++serial;
    const live = cover(0.5);
    const lm = mat(leafTone('#3f7f43', 0.3), (c) => { c.s = c.a; }, { edge: 0.5 });
    const bm = bloom && mat(bloom, (c) => { c.s = c.a * 0.7; }, { edge: 0.5 });
    const n = floor((a1 - a0) * (z1 - z0) * 1500 * k * (fine ? 1 : far ? 0.2 : 0.5));
    group(() => {
      for (let i = 0; i < n; i++) {
        const a = a0 + R(i, key) * (a1 - a0);
        const z = z0 + R(i, key + 1) * (z1 - z0);
        if (noise(a * 9, z * 7, seed + 21) < 0.2 + 0.55 * ((z - z0) / (z1 - z0)) || hash(i, key, 4) > live) continue;
        const s = fine ? 0.016 : far ? 0.034 : 0.022;
        const t = R(i, key + 2) * 6.3;
        const y = 0.012 + R(i, key + 3) * 0.03;
        const sh = R(i, key + 4) * 1.6 - 0.9;
        poly([[a - cos(t) * s, y, z - sin(t) * s], [a + sin(t) * s * 0.7, y + 0.01, z - cos(t) * s * 0.7], [a + cos(t) * s, y, z + sin(t) * s], [a - sin(t) * s * 0.7, y + 0.01, z + cos(t) * s * 0.7]], bm && noise(a * 11, z * 11, 31) > 0.46 ? bm : lm, [[sh, 0], [sh, 0], [sh, 0], [sh, 0]], [0, 0.9, 0.45]);
      }
    });
  });

  // ---- ventanas ----
  const ROOMS = [['#e6c79a', '#b07a48'], ['#8fb7a8', '#9a6a40'], ['#c9a9cf', '#b07a48'], ['#9fc0dc', '#8a5a34'], ['#e9d6b8', '#a86a3c'], ['#d99a84', '#7a4d2c']];
  const CURTAINS = ['#f08a84', '#cfe4f0', '#f4ead2', '#e9c46a', '#9ec7a4', '#d8b4e2'];
  /** El cristal: se ve la habitación de dentro con su profundidad, las cortinas y el cielo reflejado. */
  const paneOf = (w, h, { lit = true, curtain = null, blind = 0, tint = null } = {}) => {
    const key = ++serial;
    const [wallC, floorC] = ROOMS[floor(R(key, 1) * ROOMS.length)];
    const [wr, fl] = [ramp7(wallC), ramp7(floorC)];
    const cr = curtain && ramp7(curtain);
    const thing = floor(R(key, 2) * 5);
    const plant = ramp7('#4c9a4a');
    const dark = ramp7('#6f452a');
    const on = night && lit && !dead;
    const sky = tint ? ramp7(tint) : SKY;
    return mat('#6fa6cf', (c) => {
      const a = c.a;
      const b = c.b;
      const q = a / w;
      const t = b / h;
      const set = (r, v) => { c.r = r; if (on) c.e = v + 1.5; else c.t = night ? max(0, v - 2) : v; };
      if (night && !on) { c.r = DARK; c.t = 1 + (fr((a + b * 0.8) * 5) < 0.22 ? 1 : 0) + (t > 0.7 ? 0.6 : 0); return; }
      if (blind && t > 1 - blind) { set(ramp7('#e9e4d6'), fr(b / 0.022) < 0.35 ? 2.6 : 3.9); return; }
      // cortinas recogidas a los lados
      if (cr !== null && cr !== undefined && curtain) {
        const tie = 1 - 0.42 * Math.exp(-(((t - 0.4) / 0.18) ** 2));
        const d = min(q, 1 - q);
        if (d < 0.25 * tie) { set(cr, 3.6 + (fr(d * 11) > 0.55 ? 0.7 : -0.5) - (t < 0.06 ? 0.6 : 0)); return; }
        if (t > 0.9) { set(cr, 3); return; }
      }
      // reflejo del cielo en franjas
      const d = fr((a * 0.9 + b * 0.75) * (w > 0.22 ? 2.6 : 4.2) + R(key, 5));
      if (!on && ((d > 0.2 && d < (w > 0.22 ? 0.27 : 0.33)) || (d > 0.37 && d < 0.4))) { c.r = sky; c.t = t > 0.5 ? 4.4 : 3.7; return; }
      // mueble pegado a la ventana
      const x = a - 0.07;
      const z = b - 0.057;
      if (z < 0.05 && x > w * 0.15 && x < w * 0.85) { set(dark, z > 0.035 ? 3.6 : 2.4); return; }
      if (thing === 0 && hypot((x - w * 0.5) * 1.4, z - 0.12) < 0.062) { set(plant, 2.6 + (hash(floor(a / 0.014), floor(b / 0.014), key) - 0.3) * 2); return; }
      if (thing === 1 && abs(x - w * 0.55) < 0.035 + (0.16 - z) * 0.18 && z > 0.1 && z < 0.16) { c.r = GLOW; if (on) c.e = 6; else c.t = 4.6; return; }
      if (thing === 1 && abs(x - w * 0.55) < 0.008 && z < 0.12) { set(dark, 2); return; }
      if (thing === 2 && z < 0.15) { const k = floor(x / 0.016); set(ramp7(['#c2473d', '#3f6fae', '#e0b040', '#4c8a5a', '#e8dcc4'][floor(hash(k, 3, key) * 5)]), z > 0.11 + hash(k, 5, key) * 0.04 ? 1.4 : 3); return; }
      // paredes y suelo del cuarto
      const floorAt = (b + 0.16) / 0.816;
      const sideAt = a + 0.1;
      const back = 0.34;
      if (floorAt < back && floorAt < sideAt) { set(fl, 2.7); return; }
      if (sideAt < back) { set(wr, 1.9); return; }
      const [A, B] = [a - back + 0.3, b - back * 0.816 + 0.16];
      if (thing > 2 && A > 0.1 && A < 0.2 && B > 0.1 && B < 0.19) { set(A < 0.11 || A > 0.19 || B < 0.11 || B > 0.18 ? dark : ramp7(thing === 3 ? '#4d93c9' : '#e0b040'), 3); return; }
      set(wr, on ? 3.6 : 2.7);
    }, { pane: 1, edge: 0.3, snow: 0 });
  };

  /**
   * Ventana en una pared. `o`: cols y rows (palillería), frame (material del marco), sill, lintel (material),
   * arch (medio punto), shutters, flowers, awning, curtain, blind, lit, trim: false sin molduras, deep (saliente).
   */
  const win = (side, w, a, z, W, H, q = {}) => onWall(side, w, () => {
    const key = ++serial;
    const fm = q.frame || white;
    const [a0, a1, z1] = [a - W / 2, a + W / 2, z + H];
    const b = q.trim === false ? 0 : q.trim || 0.022;
    const lit = q.lit !== undefined ? q.lit : R(key, 9) < 0.72;
    const curtain = q.curtain === undefined ? (R(key, 8) < 0.65 ? CURTAINS[floor(R(key, 7) * CURTAINS.length)] : null) : q.curtain;
    if (o.closed) { box(a0, a1, 0, 0.014, z, z1, planks('#8a5f36', H / 4)); return; }
    const glass = paneOf(W, H, { lit, curtain, blind: q.blind || 0, tint: q.tint });
    const arch = q.arch ? 9 : 0;
    if (arch) {
      const r = W / 2;
      const zc = z1 - r;
      const P = [[a0, 0.003, z], [a1, 0.003, z], [a1, 0.003, zc]];
      for (let i = 1; i < arch; i++) P.push([a + cos((i / arch) * PI) * r, 0.003, zc + sin((i / arch) * PI) * r]);
      P.push([a0, 0.003, zc]);
      poly(P, glass, P.map((p) => [p[0] - a0, p[2] - z]), [0, 1, 0]);
      if (b) group(() => { for (let i = 0; i < 12; i++) { const t = (i / 12) * PI; const u = ((i + 1) / 12) * PI; const c0 = [cos(t), sin(t)]; const c1 = [cos(u), sin(u)]; const y = 0.024; const [r0, r1] = [r - 0.002, r + b]; poly([[a + c0[0] * r0, y, zc + c0[1] * r0], [a + c0[0] * r1, y, zc + c0[1] * r1], [a + c1[0] * r1, y, zc + c1[1] * r1], [a + c1[0] * r0, y, zc + c1[1] * r0]], q.lintel || fm, null, [0, 1, 0]); poly([[a + c0[0] * r1, 0, zc + c0[1] * r1], [a + c1[0] * r1, 0, zc + c1[1] * r1], [a + c1[0] * r1, y, zc + c1[1] * r1], [a + c0[0] * r1, y, zc + c0[1] * r1]], q.lintel || fm, null, [c0[0], 0, c0[1]]); } });
      if (b) { box(a0 - b, a0, 0, 0.024, z, zc, q.lintel || fm); box(a1, a1 + b, 0, 0.024, z, zc, q.lintel || fm); }
      box(a - 0.005, a + 0.005, 0, 0.012, z, z1 - 0.004, fm);
      box(a0, a1, 0, 0.012, zc - 0.005, zc + 0.005, fm);
    } else {
      poly([[a0, 0.003, z], [a1, 0.003, z], [a1, 0.003, z1], [a0, 0.003, z1]], glass, [[0, 0], [W, 0], [W, H], [0, H]], [0, 1, 0]);
      const t = q.thin || 0.012;
      group(() => { box(a0, a0 + t, 0, 0.014, z, z1, fm); box(a1 - t, a1, 0, 0.014, z, z1, fm); box(a0, a1, 0, 0.014, z, z + t, fm); box(a0, a1, 0, 0.014, z1 - t, z1, fm); });
      const cols = q.cols || (W > 0.17 ? 2 : 1);
      for (let i = 1; i < cols; i++) { const x = a0 + (W * i) / cols; box(x - t * 0.42, x + t * 0.42, 0, 0.011, z, z1, fm); }
      const rows = q.rows || 2;
      for (let i = 1; i < rows; i++) { const y = z + (H * i) / rows; box(a0, a1, 0, 0.015, y - t * 0.5, y + t * 0.5, fm); }
      if (b) group(() => { box(a0 - b, a0, 0, 0.024, z - 0.004, z1, fm); box(a1, a1 + b, 0, 0.024, z - 0.004, z1, fm); });
      if (b) { const lm = q.lintel || fm; box(a0 - b - (q.lintel ? 0.018 : 0), a1 + b + (q.lintel ? 0.018 : 0), 0, 0.028, z1, z1 + 0.034, lm); if (!q.lintel) box(a0 - b - 0.01, a1 + b + 0.01, 0, 0.04, z1 + 0.034, z1 + 0.044, fm); }
    }
    if (b && q.sill !== false) box(a0 - b - 0.01, a1 + b + 0.01, 0, 0.048, z - 0.024, z - 0.002, q.sill || q.lintel || fm);
    if (q.shutters) for (const s of [-1, 1]) {
      const sw = W * 0.46;
      const x0 = s < 0 ? a0 - b - sw - 0.004 : a1 + b + 0.004;
      const sm = mat(q.shutters, (c) => { const g = fr(c.b / 0.024); const e = min(c.a - x0, x0 + sw - c.a); if (e > 0.014) c.s = g < 0.35 ? -1.1 : 0.2; else c.s = 0.3; });
      box(x0, x0 + sw, 0.004, 0.02, z - 0.006, z1 + 0.01, sm);
    }
    if (q.flowers) flowerBox(a0 - 0.012, a1 + 0.012, z - 0.03, q.flowers);
    if (q.awning) awning(a0 - 0.03, a1 + 0.03, z1 + 0.05, 0.13, q.awning);
    if (on(lit) && q.spill !== false) lamp([a, 0.1, z + H * 0.35], 0.4, 1.5);
  });
  const on = (lit) => night && lit && !dead;

  const flowerBox = (a0, a1, z, colors) => {
    const key = ++serial;
    box(a0, a1, 0.03, 0.085, z - 0.045, z, wood('#8f5a34'));
    const live = cover(0.2);
    for (let i = 0; i < (a1 - a0) * (fine ? 190 : far ? 45 : 110); i++) {
      const p = [a0 + 0.008 + R(i, key) * (a1 - a0 - 0.016), 0.035 + R(i, key + 1) * 0.055, z + R(i, key + 2) * 0.034];
      const bloom = hash(i, key, 2) < 0.45 && live > 0.4;
      ball(p, bloom ? 0.0125 : [0.016, 0.012, 0.01], mat(bloom ? colors[i % colors.length] : leafTone('#4f9a44', 0.4), null, { edge: 0.45 }), 3);
    }
    if (!far) for (let i = 0; i < (a1 - a0) * 40; i++) { const x = a0 + R(i, key + 4) * (a1 - a0); tube([x, 0.088, z], [x + 0.004, 0.095, z - 0.035 - R(i, key + 5) * 0.05], 0.006, 0.003, mat(leafTone('#63a24c', 0.4), null, { edge: 0.4 }), 4, false); }
  };
  /** Toldo de rayas, dentro de onWall. */
  const awning = (a0, a1, z, d, [c0, c1], drop = 0.1) => {
    const n = max(3, 2 * Math.round((a1 - a0) / 0.09) + 1);
    const w = (a1 - a0) / n;
    const m1 = [mat(c0), mat(c1)];
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [a0 + i * w, a0 + (i + 1) * w];
      group(() => { poly([[x0, d, z - drop], [x1, d, z - drop], [x1, 0.01, z], [x0, 0.01, z]], m1[i % 2], null, [0, drop, d]); poly([[x0, d, z - drop], [x1, d, z - drop], [x1, d, z - drop - 0.028], [(x0 + x1) / 2, d, z - drop - 0.042], [x0, d, z - drop - 0.028]], m1[i % 2], null, [0, 1, 0]); });
    }
    poly([[a1, 0.01, z], [a1, 0.01, z - drop], [a1, d, z - drop]], m1[0], null, [1, 0, 0]);
  };

  /** Puerta con su marco. `o`: color, fan (montante), glass, steps, lamp. */
  const door = (side, w, a, z, W = 0.17, H = 0.42, q = {}) => onWall(side, w, () => {
    const fm = q.frame || white;
    const [a0, a1] = [a - W / 2, a + W / 2];
    const dm = mat(q.color || '#7a3f24', (c) => {
      const x = (c.a - a0) / W;
      const t = (c.b - z) / H;
      const px2 = min(abs(fr(x * 2) - 0.5), 1) * W / 2;
      const inP = abs(fr(x * 2) - 0.5) < 0.34 && ((t > 0.08 && t < 0.38) || (t > 0.46 && t < 0.9));
      c.s = inP ? (px2 > 0.027 || (t > 0.36 && t < 0.38) || t > 0.88 ? -1.1 : -0.15) : 0.15;
      if (q.glass && t > 0.46 && inP) { c.r = on(true) ? GLOW : SKY; if (on(true)) c.e = 5; else c.t = night ? 1.5 : fr((c.a + c.b) * 9) < 0.35 ? 4.6 : 3.2; }
    });
    if (o.closed) box(a0, a1, 0, 0.016, z, z + H, planks('#8a5f36', W / 4));
    else box(a0, a1, 0, 0.008, z, z + H, dm);
    if (!o.closed) ball([a1 - 0.024, 0.014, z + H * 0.46], 0.01, mat('#e3b34a', null, { gloss: 1 }), 4);
    const b = 0.026;
    const top = z + H + (q.fan ? 0.09 : 0);
    if (q.fan) { poly([[a0, 0.004, z + H + 0.012], [a1, 0.004, z + H + 0.012], [a1, 0.004, top], [a0, 0.004, top]], paneOf(W, 0.08, { lit: true }), [[0, 0], [W, 0], [W, 0.08], [0, 0.08]], [0, 1, 0]); box(a0, a1, 0, 0.018, z + H, z + H + 0.012, fm); box(a - 0.004, a + 0.004, 0, 0.012, z + H, top, fm); }
    group(() => { box(a0 - b, a0, 0, 0.026, z, top, fm); box(a1, a1 + b, 0, 0.026, z, top, fm); });
    box(a0 - b - 0.008, a1 + b + 0.008, 0, 0.034, top, top + 0.036, q.lintel || fm);
    if (q.lamp !== false) { const s = q.lamp === 'l' ? -1 : 1; wallLamp(a + s * (W / 2 + 0.075), z + H * 0.82); }
  });
  /** Farol de pared, dentro de onWall. */
  const wallLamp = (a, z) => {
    const lit = night && !dead;
    box(a - 0.006, a + 0.006, 0, 0.035, z + 0.03, z + 0.04, iron);
    box(a - 0.015, a + 0.015, 0.02, 0.05, z - 0.026, z + 0.022, mat(lit ? GLOW : '#e8eef4', (c) => { if (lit) c.e = 6; }));
    box(a - 0.02, a + 0.02, 0.015, 0.055, z + 0.022, z + 0.032, iron);
    if (lit) lamp([a, 0.06, z], 0.6, 2.1);
  };
  /** Peldaños hacia la calle desde (f, z) bajando a 0. */
  const steps = (f, a0, a1, z, material, n = 3, run = 0.055) => { for (let i = 0; i < n; i++) box(f, f + run * (i + 1), a0, a1, (z * (n - 1 - i)) / n, (z * (n - i)) / n, material); };

  // ---- muros ----
  /** Cuerpo macizo con zócalo. `q`: base (material), baseH, corners (material de esquineros), quoins (sillares). */
  const block = (f0, f1, l0, l1, z0, z1, wall, q = {}) => {
    m.mass(f0, f1, l0, l1, z0, z1);
    box(f0, f1, l0, l1, z0, z1, wall);
    if (q.base) box(f0 - 0.012, f1 + 0.014, l0 - 0.012, l1 + 0.014, z0, z0 + (q.baseH || 0.07), q.base);
    const b = z0 + (q.base ? q.baseH || 0.07 : 0);
    if (q.corners) {
      const c = 0.03;
      const e = 0.012;
      for (const [x, y] of [[f1, l1], [f1, l0], [f0, l1]]) group(() => { box(x === f1 ? f1 - c : f0 - e, x === f1 ? f1 + e : f0 + c, y === l1 ? l1 - c : l0 - e, y === l1 ? l1 + e : l0 + c, b, z1, q.corners); });
    }
    if (q.quoins) for (let z = b, i = 0; z < z1 - 0.03; z += 0.062, i++) {
      const e = 0.012;
      const c = i % 2 ? 0.085 : 0.05;
      const d = i % 2 ? 0.05 : 0.085;
      const h = min(z1, z + 0.057);
      box(f1 - c, f1 + e, l1 - d, l1 + e, z, h, q.quoins);
      box(f1 - 0.02, f1 + e, l0 - e, l0 + d, z, h, q.quoins);
      box(f0 - e, f0 + c, l1 - 0.02, l1 + e, z, h, q.quoins);
    }
    if (q.band) for (const z of [].concat(q.band)) box(f0 - 0.012, f1 + 0.016, l0 - 0.012, l1 + 0.016, z - 0.014, z + 0.014, q.corners || q.quoins || white);
  };

  // ---- tejados ----
  /** Faldón con grosor: A–B es el alero y D–C la parte alta. */
  const slope = (A, B, Ct, D, top, edge = white, th = 0.03) => {
    const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const len = (v) => hypot(v[0], v[1], v[2]);
    const e = sub(B, A);
    const L = len(e);
    const ux = e.map((v) => v / L);
    const pos = (p) => { const d = sub(p, A); const a = d[0] * ux[0] + d[1] * ux[1] + d[2] * ux[2]; return [a, Math.sqrt(max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - a * a))]; };
    const P = D ? [A, B, Ct, D] : [A, B, Ct];
    poly(P, top, P.map(pos));
    const low = (p) => [p[0], p[1], p[2] - th];
    group(() => { for (let i = 0; i < P.length; i++) { const [p, q] = [P[i], P[(i + 1) % P.length]]; if (abs(p[2] - q[2]) < 1e-6 && i > 0) continue; poly([p, q, low(q), low(p)], edge, [[0, 0], [len(sub(q, p)), 0], [len(sub(q, p)), th], [0, th]]); } });
    if (!far && m.snow > 0.35 && L > 0.24 && abs(e[2]) < 1e-6) { // la nieve asoma por el alero, con algún carámbano
      const wad = mat('#e0eaf5', null, { snow: 0, edge: 0.5 });
      const ice = mat('#bfe0f2', null, { snow: 0, edge: 0.4, gloss: 0.8 });
      const n = Math.ceil(L / 0.06);
      group(() => { for (let i = 0; i < n; i++) { const at = (t) => [0, 1, 2].map((k) => A[k] + e[k] * t); const r = 0.017 + hash(i, floor(L * 90), 31) * 0.013; const [p, q] = [at(i / n), at((i + 1) / n)]; tube([p[0], p[1], p[2] + 0.004], [q[0], q[1], q[2] + 0.004], r, 0.017 + hash(i + 1, floor(L * 90), 31) * 0.013, wad, 6); } });
      for (let i = 0; i < n; i++) if (hash(i, floor(L * 90), 32) < 0.45) { const t = (i + 0.5) / n; const p = [0, 1, 2].map((k) => A[k] + e[k] * t); tube([p[0], p[1], p[2] - th], [p[0], p[1], p[2] - th - 0.03 - hash(i, 5, 33) * 0.05], 0.008, 0.002, ice, 4); }
    }
  };
  /** Canalón en el alero de A a B. */
  const gutter = (A, B, color = '#5b6675') => tube(A, B, 0.014, 0.014, metal(color), 6);
  const downpipe = (f, l, z0, z1, color = '#5b6675') => { tube([f, l, z0], [f, l, z1], 0.011, 0.011, metal(color), 6); for (let z = z0 + 0.15; z < z1; z += 0.3) tube([f, l, z], [f, l, z + 0.014], 0.016, 0.016, metal(color), 6); };

  /**
   * Tejado a dos aguas sobre un rectángulo. `along`: 'l' (la cumbrera va paralela a la calle) o 'f'. `wall`:
   * material del hastial. `q`: e (vuelo del alero), g (vuelo del hastial), edge, ridge (color), deco (calados).
   */
  const gable = (f0, f1, l0, l1, z, rise, along, top, wall, q = {}) => {
    const e = q.e === undefined ? 0.06 : q.e;
    const g = q.g === undefined ? 0.05 : q.g;
    const edge = q.edge || white;
    const swap = along === 'l' ? (x, y, h) => [x, y, h] : (x, y, h) => [y, x, h];
    const [a0, a1, b0, b1] = along === 'l' ? [f0, f1, l0, l1] : [l0, l1, f0, f1]; // a: de alero a alero; b: a lo largo
    const c = (a0 + a1) / 2;
    const k = rise / ((a1 - a0) / 2);
    const ze = z - e * k;
    const lift = 0.02;
    poly([swap(a0, b1, z), swap(a1, b1, z), swap(c, b1, z + rise)], wall, [[a0, z], [a1, z], [c, z + rise]], swap(0, 1, 0));
    poly([swap(a0, b0, z), swap(a1, b0, z), swap(c, b0, z + rise)], wall, [[a0, z], [a1, z], [c, z + rise]], swap(0, -1, 0));
    slope(swap(a1 + e, b0 - g, ze + lift), swap(a1 + e, b1 + g, ze + lift), swap(c, b1 + g, z + rise + lift), swap(c, b0 - g, z + rise + lift), top, edge);
    slope(swap(a0 - e, b0 - g, ze + lift), swap(a0 - e, b1 + g, ze + lift), swap(c, b1 + g, z + rise + lift), swap(c, b0 - g, z + rise + lift), top, edge);
    if (q.ridge !== false) { const rm = mat(q.ridge || top.r, (cc) => { cc.s = fr(cc.b / 0.07) < 0.14 ? -1.2 : 0.3; }); tube(swap(c, b0 - g, z + rise + lift + 0.004), swap(c, b1 + g, z + rise + lift + 0.004), 0.018, 0.018, rm, 7); }
    if (q.gutter !== false) gutter(swap(a1 + e + 0.01, b0 - g, ze + lift - 0.014), swap(a1 + e + 0.01, b1 + g, ze + lift - 0.014), q.gutter);
    if (q.deco) { // tablas del hastial con calados
      const y = b1 + g + 0.004;
      for (const s of [-1, 1]) { const n = 9; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const x = c + s * ((a1 - a0) / 2 + e) * t; const h = z + rise - k * abs(x - c) + lift - 0.05; tube(swap(x, y - 0.006, h), swap(x, y + 0.006, h), 0.017, 0.017, q.deco, 6); } }
      tube(swap(c, y - 0.004, z + rise - 0.13), swap(c, y - 0.004, z + rise + 0.16), 0.009, 0.005, q.deco, 5);
      box(...(along === 'l' ? [c - 0.1, c + 0.1, y - 0.012, y] : [y - 0.012, y, c - 0.1, c + 0.1]), z + rise - 0.13, z + rise - 0.115, q.deco);
    }
  };
  /** Cuatro aguas. */
  const hip = (f0, f1, l0, l1, z, rise, top, q = {}) => {
    const e = q.e === undefined ? 0.07 : q.e;
    const [a, b, c, d] = [f0 - e, f1 + e, l0 - e, l1 + e];
    const h = min(b - a, d - c) / 2;
    const k = rise / h;
    const ze = z + 0.02;
    const zt = ze + (q.cut ? rise * q.cut : rise);
    const r = q.cut ? h * q.cut : h;
    const T = [[b - r, c + r, zt], [b - r, d - r, zt], [a + r, d - r, zt], [a + r, c + r, zt]];
    const edge = q.edge || white;
    slope([b, c, ze], [b, d, ze], T[1], T[0], top, edge);
    slope([a, d, ze], [b, d, ze], T[1], T[2], top, edge);
    slope([a, c, ze], [a, d, ze], T[2], T[3], top, edge);
    slope([a, c, ze], [b, c, ze], T[0], T[3], top, edge);
    if (q.cut) poly(T, q.cap || top, null, [0, 0, 1]);
    const rm = mat(q.ridge || top.r, (cc) => { cc.s = fr(cc.b / 0.07) < 0.14 ? -1.1 : 0.3; });
    if (q.ridge !== false) { for (const [p, t] of [[[b, d, ze], T[1]], [[b, c, ze], T[0]], [[a, d, ze], T[2]]]) tube([...p.slice(0, 2), p[2] + 0.004], [t[0], t[1], t[2] + 0.004], 0.015, 0.015, rm, 6); if (!q.cut) tube([T[2][0], T[2][1], zt + 0.004], [T[0][0], T[0][1], zt + 0.004], 0.017, 0.017, rm, 6); }
    if (q.gutter !== false) { gutter([b + 0.01, c, ze - 0.016], [b + 0.01, d, ze - 0.016], q.gutter); gutter([a, d + 0.01, ze - 0.016], [b, d + 0.01, ze - 0.016], q.gutter); }
    return k;
  };
  /** Un agua: pegado a una pared en f0 y cayendo hacia f1 (o hacia +l con dir 'l'). */
  const shed = (f0, f1, l0, l1, z, drop, dir, top, q = {}) => {
    const edge = q.edge || white;
    if (dir === 'f') slope([f1, l0, z - drop], [f1, l1, z - drop], [f0, l1, z], [f0, l0, z], top, edge, q.th || 0.026);
    else slope([f0, l1, z - drop], [f1, l1, z - drop], [f1, l0, z], [f0, l0, z], top, edge, q.th || 0.026);
    if (q.gutter !== false) { if (dir === 'f') gutter([f1 + 0.008, l0, z - drop - 0.012], [f1 + 0.008, l1, z - drop - 0.012]); else gutter([f0, l1 + 0.008, z - drop - 0.012], [f1, l1 + 0.008, z - drop - 0.012]); }
  };
  /** Azotea con peto. */
  const flatRoof = (f0, f1, l0, l1, z, h, wall, top, cap = white, t = 0.035) => {
    box(f0 + t * 0.5, f1 - t * 0.5, l0 + t * 0.5, l1 - t * 0.5, z - 0.03, z + 0.003, wall, { top });
    for (const [a, b, c, d] of [[f0, f1, l0, l0 + t], [f0, f0 + t, l0, l1], [f0, f1, l1 - t, l1], [f1 - t, f1, l0, l1]]) { box(a, b, c, d, z - 0.02, z + h, wall); group(() => box(a - 0.01, b + 0.01, c - 0.01, d + 0.01, z + h, z + h + 0.02, cap)); }
  };
  /** Buhardilla sobre un faldón que cae hacia +f (o +l): (f, l) es el centro de su ventana. */
  const dormer = (dir, f, l, z, W, H, depth, top, wall, q = {}) => {
    const h = W / 2;
    if (dir === 'f') { box(f - depth, f, l - h, l + h, z, z + H, wall); gable(f - depth, f, l - h, l + h, z + H, q.rise || W * 0.42, 'f', top, wall, { e: 0.025, g: 0.03, gutter: false, ridge: q.ridge, edge: q.edge }); win('f', f, l, z + H * 0.16, W * 0.6, H * 0.74, { trim: 0.016, spill: false, ...q.win }); } else { box(f - h, f + h, l - depth, l, z, z + H, wall); gable(f - h, f + h, l - depth, l, z + H, q.rise || W * 0.42, 'l', top, wall, { e: 0.025, g: 0.03, gutter: false, ridge: q.ridge, edge: q.edge }); win('l', l, f, z + H * 0.16, W * 0.6, H * 0.74, { trim: 0.016, spill: false, ...q.win }); }
  };
  const smoke = []; // por dónde sale el humo
  /** Chimenea con corona y cañones. */
  const chimney = (f, l, z0, z1, wf, wl, wall, cap = null, pots = 2, live = true) => {
    box(f - wf / 2, f + wf / 2, l - wl / 2, l + wl / 2, z0, z1, wall);
    const c = cap || mat('#cfc6b4');
    box(f - wf / 2 - 0.016, f + wf / 2 + 0.016, l - wl / 2 - 0.016, l + wl / 2 + 0.016, z1 - 0.075, z1 - 0.045, wall);
    box(f - wf / 2 - 0.026, f + wf / 2 + 0.026, l - wl / 2 - 0.026, l + wl / 2 + 0.026, z1, z1 + 0.034, c);
    for (let i = 0; i < pots; i++) { const t = pots > 1 ? (i / (pots - 1) - 0.5) * 0.6 : 0; const p = wl > wf ? [f, l + t * wl] : [f + t * wf, l]; tube([...p, z1 + 0.034], [...p, z1 + 0.115], 0.024, 0.019, mat('#b9603c'), 8); tube([...p, z1 + 0.1], [...p, z1 + 0.116], 0.026, 0.026, mat('#c97048'), 8); if (live && i === 0) smoke.push([p[0], p[1], z1 + 0.13]); }
  };
  const antenna = (f, l, z, h = 0.24) => { const r = max(0.005, px * 0.75); tube([f, l, z], [f, l, z + h], r, r, iron, 4); tube([f - 0.07, l, z + h], [f + 0.07, l, z + h], 0.004, 0.004, iron, 4); for (let i = -2; i <= 2; i++) tube([f + i * 0.032, l - 0.045, z + h], [f + i * 0.032, l + 0.045, z + h], 0.003, 0.003, iron, 4); };
  const dish = (f, l, z) => { tube([f, l, z], [f, l, z + 0.08], 0.006, 0.006, iron, 4); ball([f + 0.02, l + 0.02, z + 0.1], [0.05, 0.05, 0.05], metal('#dfe5ec', 0.5), 6, [0, 1.1]); };
  /** Placas solares apoyadas en un faldón: esquina baja A, a lo largo (ux) y subiendo (uy). */
  const solar = (A, ux, uy, n, rows = 1) => {
    const pm = mat('#24407c', (c) => { const g = min(fr(c.a / 0.045) * 0.045, fr(c.b / 0.045) * 0.045); c.t = (g < px * 1.1 ? 4.3 : fr((c.a + c.b) * 2.4) < 0.3 ? 3.2 : 2.2) - (night ? 0.7 : 0); }, { snow: 0.5 });
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const p = [0, 1, 2].map((q) => A[q] + ux[q] * i * 1.06 + uy[q] * j * 1.06);
      const P = [p, p.map((v, q) => v + ux[q]), p.map((v, q) => v + ux[q] + uy[q]), p.map((v, q) => v + uy[q])];
      const [w, h] = [hypot(...ux), hypot(...uy)];
      slope(P[0], P[1], P[2], P[3], { ...pm }, metal('#c7ced8'), 0.018);
    }
  };

  // ---- barandillas, porches y jardín ----
  /** Barandilla de p a q (puntos [f, l]) a la altura z. kind: 'wood', 'iron', 'glass'. */
  const rail = (p, q, z, h = 0.15, kind = 'wood', color = null) => {
    const L = hypot(q[0] - p[0], q[1] - p[1]);
    const at2 = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    if (kind === 'glass') {
      const bm = metal(color || '#5c6878');
      poly([[...p, z + 0.01], [...q, z + 0.01], [...q, z + h], [...p, z + h]], mat('#9fd0e6', null, { glass: (c, dark) => (dark ? [[110, 140, 190], 0.2] : fr((c.a + c.b) * 3.4) < 0.28 ? [[232, 246, 252], 0.5] : [[150, 205, 226], 0.3]) }));
      tube([...p, z + h], [...q, z + h], 0.008, 0.008, bm, 5);
      const n = max(1, Math.round(L / 0.3));
      for (let i = 0; i <= n; i++) tube([...at2(i / n), z], [...at2(i / n), z + h], 0.007, 0.007, bm, 5);
      return;
    }
    const rm = kind === 'iron' ? iron : color ? mat(color) : white;
    const t = kind === 'iron' ? 0.0045 : 0.008;
    group(() => {
      tube([...p, z + h], [...q, z + h], t * 1.5, t * 1.5, rm, 5);
      tube([...p, z + 0.025], [...q, z + 0.025], t * 1.1, t * 1.1, rm, 5);
      const n = max(1, Math.round(L / (kind === 'iron' ? 0.034 : 0.042)));
      for (let i = 0; i <= n; i++) tube([...at2(i / n), z + 0.02], [...at2(i / n), z + h], t, t, rm, 4, false);
    });
  };
  /** Columna torneada o poste. */
  const post = (f, l, z0, z1, r = 0.018, color = null, turned = false) => {
    const pm = color ? mat(color) : white;
    if (!turned) { box(f - r, f + r, l - r, l + r, z0, z1, pm); box(f - r * 1.5, f + r * 1.5, l - r * 1.5, l + r * 1.5, z1 - 0.024, z1, pm); box(f - r * 1.5, f + r * 1.5, l - r * 1.5, l + r * 1.5, z0, z0 + 0.03, pm); return; }
    group(() => { const H = z1 - z0; box(f - r * 1.2, f + r * 1.2, l - r * 1.2, l + r * 1.2, z0, z0 + H * 0.24, pm); tube([f, l, z0 + H * 0.24], [f, l, z0 + H * 0.5], r * 0.7, r * 1.15, pm, 8); tube([f, l, z0 + H * 0.5], [f, l, z0 + H * 0.86], r * 1.15, r * 0.65, pm, 8); box(f - r * 1.2, f + r * 1.2, l - r * 1.2, l + r * 1.2, z0 + H * 0.86, z1, pm); });
  };
  const pot = (f, l, k = 1, color = '#bf5f38', bloom = null, z = 0) => {
    tube([f, l, z], [f, l, z + 0.07 * k], 0.034 * k, 0.046 * k, mat(color), 9);
    tube([f, l, z + 0.058 * k], [f, l, z + 0.074 * k], 0.051 * k, 0.051 * k, mat(color), 9);
    leaves([f, l, z + 0.12 * k], 0.062 * k, '#4f9a4c', { n: 34, leaf: 0.018, keep: max(0.5, cover(0.3)), bloom, flowers: bloom ? 12 : 0 });
  };
  /** Valla de estacas de p a q. */
  const picket = (p, q, h = 0.17, color = null, skip = null) => {
    const L = hypot(q[0] - p[0], q[1] - p[1]);
    const d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    const pm = color ? mat(color) : white;
    const n = Math.round(L / 0.046);
    const free = (t) => !skip || !skip(p[0] + d[0] * t, p[1] + d[1] * t);
    for (let i = 0; i < n; i++) {
      const t0 = (i * L) / n;
      const mid = t0 + L / n / 2;
      if (!free(mid)) continue;
      const a = [p[0] + d[0] * (mid - 0.0125), p[1] + d[1] * (mid - 0.0125)];
      const b = [p[0] + d[0] * (mid + 0.0125), p[1] + d[1] * (mid + 0.0125)];
      const c = [p[0] + d[0] * mid, p[1] + d[1] * mid];
      const flat = abs(d[0]) > 0.5;
      const o2 = flat ? [0, 0.008] : [0.008, 0];
      poly([[a[0] + o2[0], a[1] + o2[1], 0.02], [b[0] + o2[0], b[1] + o2[1], 0.02], [b[0] + o2[0], b[1] + o2[1], h - 0.018], [c[0] + o2[0], c[1] + o2[1], h], [a[0] + o2[0], a[1] + o2[1], h - 0.018]], pm, null, flat ? [0, 1, 0] : [1, 0, 0]);
      if (free(mid + L / n)) for (const z of [0.05, h - 0.06]) { const e = [p[0] + d[0] * (t0 + (L / n) * 1.5), p[1] + d[1] * (t0 + (L / n) * 1.5)]; if (i < n - 1) poly([[...c, z], [...e, z], [...e, z + 0.018], [...c, z + 0.018]], pm, null, flat ? [0, 1, 0] : [1, 0, 0]); }
      if (i % 9 === 0 || i === n - 1 || !free(mid - L / n) || !free(mid + L / n)) { box(c[0] - 0.015, c[0] + 0.015, c[1] - 0.015, c[1] + 0.015, 0, h + 0.016, pm); ball([c[0], c[1], h + 0.03], 0.016, pm, 4); }
    }
  };
  /** Muro bajo de p0 a p1 con albardilla. */
  const lowWall = (f0, f1, l0, l1, h, wall, cap = null) => { box(f0, f1, l0, l1, 0, h, wall); if (cap) box(f0 - 0.012, f1 + 0.012, l0 - 0.012, l1 + 0.012, h, h + 0.022, cap); };
  const bench = (f, l, along = 'l', color = '#9a6236') => at([f, l, 0], () => {
    const wm = wood(color);
    for (const s of [-0.13, 0.13]) { box(-0.03, 0.035, s - 0.008, s + 0.008, 0, 0.075, iron); box(-0.035, -0.022, s - 0.008, s + 0.008, 0.07, 0.17, iron); }
    for (let i = 0; i < 3; i++) box(-0.028 + i * 0.023, -0.01 + i * 0.023, -0.17, 0.17, 0.075, 0.086, wm);
    for (let i = 0; i < 3; i++) box(-0.032, -0.02, -0.17, 0.17, 0.1 + i * 0.026, 0.119 + i * 0.026, wm);
  }, along === 'l' ? [1, 0, 0] : [0, 1, 0], along === 'l' ? [0, 1, 0] : [1, 0, 0]);
  const mailbox = (f, l, color = '#d33a36') => { box(f - 0.01, f + 0.01, l - 0.01, l + 0.01, 0, 0.15, wood('#7a5030')); const mm = metal(color, 0.5); box(f - 0.03, f + 0.045, l - 0.024, l + 0.024, 0.15, 0.185, mm); tube([f - 0.03, l, 0.185], [f + 0.045, l, 0.185], 0.024, 0.024, mm, 8); box(f - 0.005, f + 0.005, l + 0.025, l + 0.03, 0.18, 0.225, mat('#ffd23f')); };
  /** Bicicleta apoyada, con la rueda de delante hacia +l. */
  const bike = (f, l, a = 0, color = '#2f6fd0') => turn([f, l, 0], a, () => {
    const c = metal(color, 0.7);
    const ring = (y) => group(() => { for (let i = 0; i < 14; i++) { const t = (i / 14) * 2 * PI; const u = ((i + 1) / 14) * 2 * PI; tube([0, y + cos(t) * 0.058, 0.062 + sin(t) * 0.058], [0, y + cos(u) * 0.058, 0.062 + sin(u) * 0.058], 0.006, 0.006, mat('#2b303c', null, { flat: 1 }), 4, false); } for (let i = 0; i < 4; i++) { const t = i * 0.785; tube([0, y - cos(t) * 0.055, 0.062 - sin(t) * 0.055], [0, y + cos(t) * 0.055, 0.062 + sin(t) * 0.055], 0.0018, 0.0018, metal('#cbd5e1'), 3, false); } });
    ring(-0.095); ring(0.095);
    const [b0, b1, seat, crank, head] = [[0, -0.095, 0.062], [0, 0.095, 0.062], [0, -0.035, 0.14], [0, -0.012, 0.06], [0, 0.06, 0.145]];
    for (const [p, q] of [[b0, crank], [b0, seat], [seat, crank], [seat, head], [crank, head], [head, b1]]) tube(p, q, 0.0065, 0.0065, c, 5);
    box(-0.014, 0.014, -0.062, -0.014, 0.148, 0.16, mat('#3a2f2a'));
    tube([0, 0.06, 0.145], [0, 0.055, 0.175], 0.005, 0.005, iron, 4); tube([-0.034, 0.05, 0.178], [0.034, 0.05, 0.178], 0.005, 0.005, iron, 4);
    box(-0.026, 0.026, 0.074, 0.118, 0.13, 0.168, wood('#c79a62'));
  });
  const bins = (f, l) => { for (const [d, c] of [[0, '#3f6f4a'], [0.1, '#3a4656']]) { const q = metal(c, 0.2); box(f - 0.032, f + 0.032, l + d - 0.032, l + d + 0.032, 0.012, 0.115, q); box(f - 0.038, f + 0.038, l + d - 0.037, l + d + 0.037, 0.115, 0.128, q); } };
  /** Farola de jardín. */
  const gardenLamp = (f, l, h = 0.5) => {
    const lit = night && !o.suspended && !o.vacant; // el alumbrado sigue encendido fuera de horario
    tube([f, l, 0], [f, l, 0.05], 0.03, 0.016, iron, 8);
    tube([f, l, 0.05], [f, l, h], 0.01, 0.008, iron, 6);
    box(f - 0.022, f + 0.022, l - 0.022, l + 0.022, h, h + 0.06, mat(lit ? GLOW : '#e6edf3', (c) => { if (lit) c.e = 6; }));
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(f + a * 0.024 - 0.004, f + a * 0.024 + 0.004, l + b * 0.024 - 0.004, l + b * 0.024 + 0.004, h, h + 0.06, iron);
    tube([f, l, h + 0.06], [f, l, h + 0.095], 0.04, 0.004, iron, 8);
    if (lit) lamp([f, l, h + 0.03], 0.95, 2.4);
  };
  /** Losas sueltas de (f, l) en (f, l). */
  const pavers = (list, color = '#b4b2a8') => list.forEach(([f, l, r], i) => { const n = 8; const P = Array.from({ length: n }, (_, j) => { const t = (j / n) * 2 * PI; const q = r * (0.85 + 0.25 * hash(j, i, seed)); return [f + cos(t) * q, l + sin(t) * q]; }); slab(P, 0, 0.014, mat(color, (c) => { c.s = noise(c.f * 40, c.l * 40, 2) > 0.7 ? -0.6 : 0; })); });
  const parasol = (f, l, [c0, c1], h = 0.36, r = 0.2) => {
    tube([f, l, 0], [f, l, h + 0.06], 0.007, 0.007, white, 5);
    if (dead) { tube([f, l, h * 0.42], [f, l, h + 0.05], r * 0.2, 0.01, mat(c0, (q) => { if (fr(q.a / 0.03) < 0.4) q.r = ramp7(c1); }), 8); return; } // cerrado: sombrilla plegada
    const n = 10;
    for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI; const u = ((i + 1) / n) * 2 * PI; const q = mat(i % 2 ? c0 : c1); group(() => { poly([[f, l, h + 0.07], [f + cos(t) * r, l + sin(t) * r, h], [f + cos(u) * r, l + sin(u) * r, h]], q); poly([[f + cos(t) * r, l + sin(t) * r, h], [f + cos(u) * r, l + sin(u) * r, h], [f + cos(u) * r, l + sin(u) * r, h - 0.022], [f + cos(t) * r, l + sin(t) * r, h - 0.022]], q); }); }
    ball([f, l, h + 0.078], 0.012, white, 4);
  };
  const table = (f, l, r = 0.085, color = '#a9743f', z = 0) => { tube([f, l, z + 0.13], [f, l, z + 0.145], r, r, wood(color), 14); tube([f, l, z], [f, l, z + 0.13], 0.01, 0.01, iron, 6); tube([f, l, z], [f, l, z + 0.012], 0.045, 0.035, iron, 8); };
  const chair = (f, l, a, color = '#a9743f', z = 0) => turn([f, l, z], a, () => { const c = wood(color); box(-0.032, 0.032, -0.032, 0.032, 0.075, 0.088, c); box(-0.034, -0.024, -0.032, 0.032, 0.088, 0.18, c); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x * 0.027 - 0.005, x * 0.027 + 0.005, y * 0.027 - 0.005, y * 0.027 + 0.005, 0, 0.075, c); });
  /** Lámina de agua con ondas y luz. */
  const water = (f0, f1, l0, l1, z, lit = false) => poly([[f0, l0, z], [f1, l0, z], [f1, l1, z], [f0, l1, z]], mat(['#174f66', '#226c84', '#358ca2', '#55adbd', '#7cc6d0', '#aee0e6', '#ffffff'], (c) => {
    const w = abs(noise(c.f * 13, c.l * 13, 41) - 0.5) + abs(noise(c.f * 21 + 5, c.l * 21, 42) - 0.5) * 0.6;
    c.s = w < 0.035 ? 1.7 : w < 0.075 ? 0.5 : w > 0.42 ? -0.5 : 0;
    c.s -= 0.9;
    if (lit && night && !dead) c.e = 2.4 + (w < 0.05 ? 1.8 : 0);
  }, { edge: 0.5, snow: 0 }), null, [0, 0, 1]);

  return { boards, planks, brick, stone, stucco, concrete, logs, wood, deck, white, metal, iron, shingles, pantiles, scales, seam, membrane, leaves, tree, bush, hedge, flowers, ivy, paneOf, win, door, wallLamp, flowerBox, awning, steps, block, slope, gable, hip, shed, flatRoof, dormer, chimney, smoke, antenna, dish, solar, rail, post, pot, picket, lowWall, bench, mailbox, bins, bike, gardenLamp, pavers, parasol, table, chair, water, gutter, downpipe, leafTone, cover, GLOW, dead, px, fine, R, path, hash01 };
}
