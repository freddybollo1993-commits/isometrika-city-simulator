/**
 * INSTITUCIONES Y DEFENSAS
 *   Ayuntamiento (5×5): palacio de piedra con torre del reloj · moderno de cristal con cámara redonda · de ladrillo y cobre con aguja.
 *   Radar sísmico (2×2): estación de antenas · observatorio sísmico con sensores · refugio sobre un cerro de rocas.
 *   Dique (2×2, siempre de cara al mar): muro con compuerta · esclusa entre pilares · dique verde con carril bici.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit } from './facade-kit.js';
import { wing } from './campus-mesh.js';
import { shrink } from './wreck-art.js';

export const CITYHALL_LOT_DESIGNS = ['Jardines', 'Estatua', 'Mercadillo', 'Arboleda'];
export const INFRA_LOT_DESIGNS = ['Sencillo', 'Con farolas', 'Con banco', 'Con señales'];

const fr = (v) => v - Math.floor(v);
const { floor, abs, sin, cos, min, max, PI, round, hypot } = Math;
const levelOf = (o) => max(1, min(3, o.level || 1));
function open(o, q) { const c = openLot(o, q); c.K = createShopKit(c); c.Q = createFacadeKit(c); return c; }

// ---------------------------------------------------------------------------
// Ayuntamiento
// ---------------------------------------------------------------------------

export function renderCityHall(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderCityHall({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 5, top: [[25, 33, 33], [13, 20, 20], [26, 33, 33]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, person } = c;
  const pave = tiles(['#dfd3bb', '#d6dce2', '#d8c3a8'][kind], 0.24, 0.24, { bond: 0, moss: 1, vary: 0.5 });
  const dark = tiles(['#b98f6c', '#8fa0b2', '#a8684e'][kind], 0.12, 0.12, { vary: 0.4 });
  fl(0.3, 4.74, 0.4, 4.7, pave);
  // alfombra de losas hacia la puerta y estrella alrededor de la fuente
  fl(2.3, 4.74, 2.24, 2.76, (f, l, x, y) => (min(l - 2.24, 2.76 - l) < 0.06 ? dark(f, l, x, y) : pave(f, l, x, y)));
  fl(2.9, 4.6, 1.65, 3.35, (f, l, x, y) => { const [a, b] = [f - 3.75, l - 2.5]; const r = hypot(a, b); if (r > 0.82) return null; const t = Math.atan2(b, a); const star = 0.5 + 0.22 * abs(sin(t * 4)); return r > 0.74 || r < star ? dark(f, l, x, y) : pave(f, l, x, y); });
  [hallPalace, hallModern, hallBrick][kind](c);
  if (kind !== 1) Q.fountain(3.75, 2.5, 0.44, 2); else { // lámina de agua con chorros
    const rim = m.mat('#e6eaec'); for (const q of [[3.3, 3.36, 2, 3], [4.14, 4.2, 2, 3], [3.36, 4.14, 2, 2.06], [3.36, 4.14, 2.94, 3]]) m.box(...q, 0, 0.09, rim);
    A.water(3.36, 4.14, 2.06, 2.94, 0.06, true);
    if (c.look.snow < 0.6 && !c.quiet) { const jet = m.mat('#eaf6fc', (q) => { if (lit) q.e = 4.8; }, { edge: 0, snow: 0, noShadow: 1 }); for (let i = 0; i < 4; i++) { const l = 2.2 + i * 0.2; const h = [0.24, 0.36, 0.36, 0.24][i]; for (const s of [-1, 1]) m.path([[3.75, l, 0.06], [3.75 + s * 0.05, l, 0.06 + h * 0.85], [3.75 + s * 0.12, l, 0.06 + h], [3.75 + s * 0.2, l, 0.06 + h * 0.75], [3.75 + s * 0.26, l, 0.06]], 0.011, jet, 5); } }
  }
  // banderas
  const flags = [['#8a2433', '#f2e3c0', '#8a2433'], ['#2f6fd0', '#f7f8f6', '#f2c230'], ['#2f8f5f', '#f7f8f6', '#2f8f5f']];
  flags.forEach((s, i) => { Q.flag(2.64, 1.0 + i * 0.22, 1.25, s); Q.flag(2.64, 3.84 + i * 0.22, 1.25, s); });
  // parterres
  const cols = [['#f0506a', '#ffd23f', '#ffffff'], ['#7fb0f0', '#ffffff', '#c084fc'], ['#f2894a', '#ffd23f', '#f0506a']][kind];
  for (const [l0, l1] of [[1.5, 2.12], [2.88, 3.5]]) { A.hedge(4.42, 4.48, l0, l1, 0.09); A.flowers(4.28, 4.42, l0, l1, cols, 90); A.flowers(2.96, 3.06, l0 + 0.04, l1 - 0.04, cols, 90); }
  for (const [f, l] of [[4.58, 2.2], [4.58, 2.8], [2.7, 2.2], [2.7, 2.8]]) K.streetLamp(f, l, 1.0, [0, l < 2.5 ? -1 : 1]);
  A.hedge(0.16, 0.25, 0.3, 4.8, 0.2);
  const stone = A.stone('#c9bfa8', 0.06); const cap = m.mat('#ece4d2');
  const box = (f, l, t, r = 0.17) => { A.lowWall(f - r, f + r, l - r, l + r, 0.1, stone, cap); m.at([0, 0, 0.08], () => A.tree(f, l, 1, t)); };
  const tk = ['round', 'round', 'tall'][kind];
  if (lot === 0) { for (const l of [0.74, 4.3]) { c.fl(2.7, 4.5, l - 0.34, l + 0.34, (f, q, x, y) => (c.snowAt(x, y, 1) ? [244, 248, 252, 255] : hash(x, y, 5) < 0.2 ? [110, 172, 84, 255] : [128, 190, 96, 255])); A.hedge(2.7, 4.5, l - 0.36, l - 0.3, 0.1); A.hedge(2.7, 4.5, l + 0.3, l + 0.36, 0.1); A.tree(2.96, l, 1, tk); A.tree(4.26, l, 1, tk); A.flowers(3.3, 3.9, l - 0.12, l + 0.12, cols, 90); A.bush(3.16, l, 0.1); A.bush(4.04, l, 0.1); } } else if (lot === 1) { Q.statue(3.6, 0.9, 1.7); for (let i = 0; i < 6; i++) { const t = (i / 6) * 2 * PI; A.bush(3.6 + cos(t) * 0.42, 0.9 + sin(t) * 0.42, 0.09, i % 2 ? '#5ca548' : '#3f8a4c', i % 2 ? { bloom: cols[0], flowers: 10 } : {}); } box(3.0, 4.2, tk); box(4.1, 4.2, tk); A.bench(3.55, 4.2, 'f'); } else if (lot === 2) { [[3.0, ['#d9453a', '#fbf3e2']], [3.6, ['#2f8f5f', '#fbf3e2']], [4.2, ['#2f6fd0', '#fbf3e2']]].forEach(([f, q], i) => { K.booth(f, 0.8, q, [['fruit', 'greens'], ['flowers', 'bread'], ['bread', 'cakes']][i], { W: 0.44 }); }); box(3.0, 4.2, tk); box(4.1, 4.2, tk); A.bench(3.55, 4.2, 'f'); } else for (const l of [0.7, 1.15, 4.3]) for (const f of [3.0, 3.6, 4.2]) box(f, l, (f + l) % 0.5 < 0.25 ? 'blossom' : tk, 0.14);
  const shirts = ['#3f78c9', '#e8703a', '#f4f4f0', '#3f9a63', '#8a5fd0'];
  [[3.1, 2.5], [2.9, 1.7], [4.3, 2.46], [3.5, 3.5], [3.86, 1.5], [2.5, 3.2]].forEach(([f, l], i) => person(f, l, { seed: 50 + i, shirt: shirts[i % 5], tie: i % 2 === 0, carry: i % 3 ? undefined : 'bag' }));
  if (lit) { m.lamp([2.6, 2.5, 0.4], 1.3, 2); m.lamp([3.75, 2.5, 0.6], 1.6, 1.2); }
  c.door = [2.62, 2.5];
  return c.finish();
}

/** Palacio de piedra: alas con mansarda, pórtico noble y torre del reloj con cúpula. */
function hallPalace(c) {
  const { m, A, K, Q, level } = c;
  const stone = A.stone('#e6d8ba', 0.1);
  const cream = m.mat('#f6ecd8');
  const slate = A.shingles('#566a86', 0.05, 0.06);
  const copper = A.seam('#5fa08c', 0.06);
  const gold = m.mat('#d9a441', null, { gloss: 1 });
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, quoins: cream, win: { arch: true, bars: 0, W: 0.15, H: 0.24, trim: '#f6ecd8' }, fh: 0.38 };
  for (const [l0, l1, key] of [[0.8, 2.0, 61], [3.0, 4.2, 63]]) {
    const h = wing(c, [0.6, 2.06, l0, l1], k, stone, { ...q, key, nf: 4, nl: 5 });
    K.mansard(0.6, 2.06, l0, l1, h + 0.02, 0.32, 0.15, slate, cream, A.membrane('#8a95a6'));
    for (const l of [l0 + 0.33, l1 - 0.33]) A.dormer('f', 2.04, l, h + 0.05, 0.2, 0.18, 0.2, slate, cream, { edge: cream });
    for (const f of [0.95, 1.7]) A.dormer('l', f, l1 - 0.02, h + 0.05, 0.2, 0.18, 0.2, slate, cream, { edge: cream });
    for (const l of [l0 + 0.2, l1 - 0.2]) { m.tube([1.9, l, h + 0.34], [1.9, l, h + 0.5], 0.008, 0.004, gold, 5); A.chimney(1.1, l, h + 0.2, h + 0.56, 0.11, 0.16, stone, cream, 2, false); }
  }
  const h = wing(c, [0.5, 2.24, 2.0, 3.0], k, stone, { ...q, key: 65, extra: 0.16, nf: 3, skipF: (i, r) => r === 0 || (r === 1 && i === 1 && k === 2) });
  m.group(() => { const n = 11; for (let i = 0; i <= n; i++) m.box(2.2, 2.25, 2.02 + (0.96 * i) / n - 0.016, 2.02 + (0.96 * i) / n + 0.016, h, h + 0.1, cream); m.box(2.18, 2.27, 2.0, 3.0, h + 0.1, h + 0.13, cream); }); m.box(0.5, 2.22, 2.0, 3.0, h, h + 0.02, A.membrane('#8a95a6'));
  // torre del reloj
  const [f0, f1, l0, l1] = [1.3, 1.84, 2.23, 2.77];
  const T = h + 0.72;
  A.block(f0, f1, l0, l1, h, T, stone, { base: cream, baseH: 0.05, quoins: cream });
  K.clock('f', f1, 2.5, h + 0.42, 0.19, '#f6ecd8'); K.clock('l', l1, 1.57, h + 0.42, 0.19, '#f6ecd8');
  K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], T - 0.05, cream, 1);
  for (const f of [f0 + 0.03, f1 - 0.03]) for (const l of [l0 + 0.03, l1 - 0.03]) { m.box(f - 0.035, f + 0.035, l - 0.035, l + 0.035, T, T + 0.1, cream); m.ball([f, l, T + 0.13], 0.035, gold, 6); }
  Q.dome(1.57, 2.5, T + 0.02, 0.24, { drum: 0.24, wall: cream, top: copper, rise: 1.15, ribs: 10, spire: 0.34 });
  // entrada
  Q.portico(2.24, 2.04, 2.96, 0.34, 0.1, 0.6, 6, cream, slate, { rise: 0.22, r: 0.038 });
  A.door('f', 2.25, 2.5, 0.1, 0.22, 0.4, { color: '#6a3a24', fan: true, frame: cream, lamp: false });
  K.sign('f', 2.58, 2.5, 0.705, 0.86, 0.085, 'AYUNTAMIENTO', { bg: '#6a3a24', ink: '#ffe9b0', glow: true, d: 0.02 });
  if (level === 3) hallExtension(c, '#f6ecd8', copper);
}

/** Ampliación de cristal del nivel 3. */
function hallExtension(c, frame, top) {
  const { m, Q } = c;
  m.mass(0.7, 1.9, 4.2, 4.72, 0, 0.9);
  m.box(0.7, 1.9, 4.2, 4.72, 0, 0.9, Q.curtain({ z0: 0, fh: 0.45, cell: 0.15, tint: '#76c0e0', frame, band: 0.08, share: 0.85 }), { top });
  m.box(0.68, 1.93, 4.2, 4.75, 0.88, 0.94, m.mat(frame), { top: c.A.membrane('#a3abb4') });
  c.A.solar([1.1, 4.27, 0.97], [0, 0.2, 0], [-0.18, 0, 0.11], 2); c.A.solar([1.45, 4.27, 0.97], [0, 0.2, 0], [-0.18, 0, 0.11], 2); c.A.solar([1.8, 4.27, 0.97], [0, 0.2, 0], [-0.18, 0, 0.11], 2);
}

/** Moderno: dos barras blancas con lamas, atrio de cristal y la cámara municipal redonda, dorada. */
function hallModern(c) {
  const { m, A, K, Q, level, lit } = c;
  const white = A.concrete('#f1f4f6', 0.4, 0.38);
  const pure = m.mat('#f8fafb');
  const roof = A.membrane('#a3abb4');
  const k = level === 1 ? 2 : 3;
  const H = 0.06 + k * 0.38;
  for (const [l0, l1, key] of [[0.8, 1.96, 71], [3.04, 4.2, 73]]) {
    m.mass(0.6, 2.1, l0, l1, 0, H);
    m.box(0.6, 2.1, l0, l1, 0, H, white, { f: Q.curtain({ z0: 0.02, fh: 0.38, cell: 0.145, tint: '#7fbcdc', frame: '#e8eef3', band: 0.14, share: 0.75 }), l: Q.facade(white, { z0: 0.06, fh: 0.38, rows: k, a0: 0.66, a1: 2.04, n: 5, W: 0.18, H: 0.27, y: 0.05, cols: 1, bars: 0, frame: '#5d7288', trim: null, share: 0.7, drapes: false, key }), top: roof });
    m.group(() => { const n = round((l1 - l0) / 0.1); for (let i = 0; i <= n; i++) { const l = l0 + ((l1 - l0) * i) / n; m.box(2.12, 2.24, l - 0.013, l + 0.013, 0.36, H, pure); } });
    m.box(0.58, 2.28, l0 - 0.03, l1 + 0.03, H, H + 0.07, pure, { top: level > 1 ? Q.turf : roof }); m.box(2.08, 2.26, l0 - 0.02, l1 + 0.02, 0.33, 0.37, pure);
    if (level > 1) m.at([0, 0, H + 0.07], () => { A.tree(1.7, l0 + 0.3, 0.55, 'round'); A.tree(1.2, l1 - 0.3, 0.5, 'blossom'); A.bush(1.8, l1 - 0.26, 0.09, '#5ca548', { bloom: '#ffd23f', flowers: 9 }); A.bench(1.5, (l0 + l1) / 2, 'f'); }); else { K.hvac(1.1, (l0 + l1) / 2, H + 0.07, 2); K.skylight(1.5, 1.95, l0 + 0.3, l1 - 0.3, H + 0.07, 'l', 0.1); }
  }
  // atrio
  const Z = H + 0.12;
  m.mass(0.6, 2.3, 1.96, 3.04, 0, Z);
  m.box(0.6, 2.3, 1.96, 3.04, 0, Z, Q.curtain({ z0: 0, fh: 0.42, cell: 0.18, tint: '#8fd0e8', frame: '#f8fafb', band: 0, share: 1, hall: true })); m.box(0.56, 2.7, 1.92, 3.08, Z, Z + 0.06, pure, { top: roof });
  for (const l of [1.99, 3.01]) m.tube([2.62, l, 0], [2.62, l, Z], 0.026, 0.026, pure, 9);
  // cámara: cilindro dorado inclinado sobre el atrio
  const gold = m.mat('#d9a14a', (q) => { const g = fr(q.a / 0.07); if (g > 0.6) { q.r = ramp7(lit ? '#ffd98a' : '#7a5228'); if (lit) q.e = 5; else q.t = 1.6; } else q.s = g < 0.14 ? 1 : 0; }, { gloss: 0.5 });
  m.mass(0.9, 2.0, 1.96, 3.04, Z, Z + 0.56);
  m.tube([1.45, 2.5, Z + 0.06], [1.45, 2.5, Z + 0.56], 0.46, 0.54, gold, 36); m.tube([1.45, 2.5, Z + 0.54], [1.45, 2.5, Z + 0.6], 0.57, 0.57, pure, 36, true, roof);
  Q.dome(1.45, 2.5, Z + 0.6, 0.28, { drum: 0.05, wall: pure, top: m.mat('#8fc8e4', (q) => { if (lit) { q.r = ramp7('#f5c96a'); q.e = 5; } }, { gloss: 1 }), lantern: false, ribs: 12, win: false, rise: 0.6, spire: 0 });
  Q.entrance('f', 2.305, 2.5, 0.01, 0.46, 0.38, '#f8fafb');
  K.sign('f', 2.7, 2.5, Z - 0.06, 0.98, 0.11, 'AYUNTAMIENTO', { bg: '#2468c0', ink: '#ffffff', glow: true, d: 0.03 });
  K.clock('f', 2.302, 2.5, Z - 0.32, 0.12, '#f8fafb');
  if (level === 3) hallExtension(c, '#f8fafb', pure);
}

/** Ladrillo con hastiales escalonados, cubiertas de cobre y una torre con aguja. */
function hallBrick(c) {
  const { m, A, K, Q, level } = c;
  const brick = A.brick('#aa4f3a', '#dab498');
  const cream = m.mat('#f1e5cd');
  const copper = A.seam('#4f9a86', 0.07);
  const gold = m.mat('#d9a441', null, { gloss: 1 });
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, quoins: cream, win: { W: 0.16, H: 0.25, y: 0.07, trim: '#f1e5cd', arch: true, bars: 0 }, fh: 0.38 };
  const crow = (w, a, half, z, rise) => { const n = 5; for (let i = 0; i < n; i++) { const s = half * (1 - i / n); m.box(w - 0.1, w + 0.014, a - s, a + s, z + (rise * i) / n - 0.02, z + (rise * (i + 1)) / n, brick); m.box(w - 0.12, w + 0.03, a - s - 0.012, a + s + 0.012, z + (rise * (i + 1)) / n, z + (rise * (i + 1)) / n + 0.025, cream); } m.ball([w - 0.04, a, z + rise + 0.05], 0.03, gold, 6); };
  for (const [l0, l1, key] of [[0.8, 2.0, 81], [3.0, 4.2, 83]]) {
    const h = wing(c, [0.6, 2.06, l0, l1], k, brick, { ...q, key, nf: 4, nl: 5 });
    A.gable(0.6, 2.04, l0, l1, h + 0.01, 0.56, 'f', copper, brick, { e: 0.06, g: 0, edge: cream, ridge: '#3f7f6e' });
    const a = (l0 + l1) / 2; crow(2.06, a, 0.58, h + 0.02, 0.72); A.win('f', 2.075, a, h + 0.12, 0.2, 0.26, { cols: 2, frame: cream, arch: true });
    for (const f of [0.95, 1.55]) A.dormer('l', f, l1 - 0.1, h + 0.08, 0.2, 0.17, 0.26, copper, cream, { edge: cream });
    A.chimney(0.8, a - 0.2, h + 0.3, h + 0.74, 0.12, 0.2, brick, cream, 3, false);
  }
  const h = wing(c, [0.5, 1.9, 2.0, 3.0], k, brick, { ...q, key: 85, extra: 0.1, nf: 3, skipF: (i) => i === 1 });
  A.hip(0.5, 1.9, 2.0, 3.0, h + 0.01, 0.4, copper, { e: 0.05, edge: cream, ridge: '#3f7f6e' });
  // torre
  const [f0, f1, l0, l1] = [1.68, 2.26, 2.21, 2.79];
  const T = h + 0.86;
  A.block(f0, f1, l0, l1, 0, T, brick, { base: A.stone('#9a9282', 0.06), baseH: 0.1, quoins: cream });
  for (let r = 1; r < k; r++) { for (const a of [2.39, 2.61]) A.win('f', f1, a, 0.16 + r * 0.38, 0.12, 0.25, { cols: 1, frame: cream, arch: true }); }
  for (const z of [h, h + 0.5, T - 0.04]) m.box(f0 - 0.015, f1 + 0.025, l0 - 0.015, l1 + 0.025, z, z + 0.04, cream);
  K.clock('f', f1, 2.5, h + 0.27, 0.17, '#f1e5cd'); K.clock('l', l1, 1.97, h + 0.27, 0.17, '#f1e5cd');
  for (const a of [2.39, 2.61]) A.win('f', f1, a, h + 0.56, 0.1, 0.22, { cols: 1, frame: cream, arch: true }); for (const a of [1.86, 2.08]) A.win('l', l1, a, h + 0.56, 0.1, 0.22, { cols: 1, frame: cream, arch: true });
  for (const f of [f0 + 0.03, f1 - 0.03]) for (const l of [l0 + 0.03, l1 - 0.03]) { m.tube([f, l, T], [f, l, T + 0.14], 0.06, 0.06, cream, 8); m.tube([f, l, T + 0.14], [f, l, T + 0.36], 0.07, 0.006, copper, 8); }
  m.tube([1.97, 2.5, T], [1.97, 2.5, T + 0.16], 0.22, 0.22, cream, 8); m.tube([1.97, 2.5, T + 0.16], [1.97, 2.5, T + 0.94], 0.26, 0.012, copper, 8); m.tube([1.97, 2.5, T + 0.9], [1.97, 2.5, T + 1.14], 0.01, 0.004, gold, 5); m.ball([1.97, 2.5, T + 0.99], 0.024, gold, 6);
  // portal con arco y balcón
  A.door('f', f1 + 0.16, 2.5, 0.08, 0.24, 0.4, { color: '#1f4a3a', fan: true, frame: cream, lamp: false }); m.box(f1, f1 + 0.16, 2.26, 2.74, 0, 0.56, cream); A.steps(f1 + 0.16, 2.28, 2.72, 0.08, cream, 2, 0.07);
  m.box(f1, f1 + 0.24, 2.22, 2.78, 0.56, 0.6, cream); A.rail([f1 + 0.22, 2.23], [f1 + 0.22, 2.77], 0.6, 0.12, 'iron'); A.rail([f1, 2.77], [f1 + 0.22, 2.77], 0.6, 0.12, 'iron');
  K.sign('f', f1 + 0.24, 2.5, 0.475, 0.84, 0.08, 'AYUNTAMIENTO', { bg: '#1f4a3a', ink: '#ffe9b0', glow: true, d: 0.02 });
  void Q;
  if (level === 3) hallExtension(c, '#f1e5cd', copper);
}

// ---------------------------------------------------------------------------
// Radar sísmico
// ---------------------------------------------------------------------------

export function renderRadar(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderRadar({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 2, top: [[26, 30, 35], [17, 25, 25], [25, 30, 37]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, person, look } = c;
  if (kind !== 2) { fl(0.16, 1.74, 0.16, 1.84, kind === 0 ? c.gravel : tiles('#d6d0c4', 0.22, 0.22, { moss: 1 })); } else fl(1.3, 1.74, 0.86, 1.14, tiles('#cfc6b4', 0.14, 0.14, { bond: 0.5, moss: 1 }));
  [radarStation, radarSeismic, radarHill][kind](c);
  // cercado, con su puerta
  for (const [p, q] of [[[0.1, 0.1], [0.1, 1.9]], [[0.1, 1.9], [1.7, 1.9]], [[1.7, 1.9], [1.7, 1.26]], [[1.7, 0.76], [1.7, 0.1]]]) K.fence(p, q, 0.3);
  K.sign('f', 1.71, 1.5, 0.13, 0.3, 0.09, 'RADAR', { bg: '#1f4a7a', ink: '#ffffff', glow: true, d: 0.015 });
  if (lot === 1) { K.streetLamp(1.82, 0.5, 1.0, [1, 0]); K.streetLamp(1.82, 1.5, 1.0, [1, 0]); } else if (lot === 2) { A.bench(1.56, 0.46, 'l'); A.bush(1.52, 0.2, 0.1, '#5ca548', { bloom: '#ffd23f', flowers: 10 }); } else if (lot === 3) { const y = m.mat('#f2c230', (q) => { const [x, z] = [q.a - 0.4, q.b - 0.24]; if (abs(x) < 0.012 && z > -0.05 && z < 0.06) q.r = ramp7('#1d2433'); }); m.tube([1.8, 0.4, 0], [1.8, 0.4, 0.2], 0.01, 0.01, A.iron, 5); m.onWall('f', 1.8, () => m.poly([[0.28, 0.012, 0.16], [0.52, 0.012, 0.16], [0.4, 0.012, 0.37]], y, [[0.28, 0.16], [0.52, 0.16], [0.4, 0.37]], [0, 1, 0])); K.cone(1.8, 1.7); } else { A.bush(1.56, 0.24, 0.1); A.bush(1.58, 0.44, 0.08, '#5ca548', { bloom: '#ffffff', flowers: 9 }); }
  person(1.56, 1.02, { seed: 3, shirt: '#f6f8fa', pants: '#5d6b7a', carry: 'bag' });
  void look; void lit;
  c.door = [1.7, 1.0];
  return c.finish();
}

/** Radomo: esfera blanca de paneles sobre una torre. */
function radome({ m, lit }, f, l, z, r) {
  m.ball([f, l, z + r * 0.86], [r, r, r], m.mat('#e3eaf0', (q) => { const t = Math.atan2(q.l - l, q.f - f) / (2 * PI); const e = (q.z - z) / r; const row = floor(e * 3.2); q.s = ((q.l - l) * 0.75 - (q.f - f) * 0.6 + (e - 0.9) * r * 0.7) / r * 1.7; if (fr(e * 3.2) < 0.07 || fr(t * 9 + (row % 2) * 0.5) < 0.05) q.s = -1; }, { gloss: 0.3 }), 16, [0, PI * 0.86]);
  m.tube([f, l, z - 0.03], [f, l, z + 0.02], r * 0.72, r * 0.66, m.mat('#5d6b7a'), 18); if (lit) m.lamp([f + r, l + r, z], 0.8, 1.2);
}
function lattice({ m, A }, f, l, z0, z1, r, color) {
  const st = m.mat(color); const n = max(2, round((z1 - z0) / 0.24)); m.mass(f - r, f + r, l - r, l + r, z0, z1);
  m.group(() => { const P = (i, t) => { const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; const k = r * (1.15 - 0.25 * t); return [f + a * k, l + b * k, z0 + (z1 - z0) * t]; }; for (let i = 0; i < 4; i++) { m.tube(P(i, 0), P(i, 1), 0.016, 0.014, st, 5); for (let j = 0; j < n; j++) { m.tube(P(i, j / n), P(i + 1, (j + 1) / n), 0.007, 0.007, st, 3); m.tube(P(i + 1, j / n), P(i, (j + 1) / n), 0.007, 0.007, st, 3); m.tube(P(i, (j + 1) / n), P(i + 1, (j + 1) / n), 0.008, 0.008, st, 3); } } });
  void A;
}

/** Estación de antenas: caseta técnica, torre con radomo y parabólicas que crecen con el nivel. */
function radarStation(c) {
  const { m, A, K, Q, level, lit } = c;
  const con = A.concrete('#dfe3e7', 0.3, 0.4);
  const white = m.mat('#f4f7f9');
  const [f0, f1, l0, l1] = [0.3, 0.9, 0.9, 1.72];
  A.block(f0, f1, l0, l1, 0, 0.46, con, { base: A.stone('#8d95a0', 0.05), baseH: 0.05 }); m.box(f0 - 0.005, f1 + 0.01, l0 - 0.005, l1 + 0.01, 0.36, 0.42, m.mat('#2f6fd0')); A.flatRoof(f0, f1, l0, l1, 0.46, 0.06, con, A.membrane('#98a1ab'), white);
  A.win('f', f1, 1.48, 0.14, 0.26, 0.17, { cols: 2, frame: white }); A.win('l', l1, 0.6, 0.14, 0.3, 0.17, { cols: 2, frame: white }); A.door('f', f1, 1.12, 0.01, 0.16, 0.3, { color: '#2f6fd0', frame: white });
  // torre con radomo
  const H = [0.9, 1.1, 1.36][level - 1];
  lattice(c, 0.55, 0.5, 0, H, 0.2, '#e5532f'); m.box(0.29, 0.81, 0.24, 0.76, H, H + 0.03, A.metal('#aab4c0', 0.3)); A.rail([0.81, 0.24], [0.81, 0.76], H + 0.03, 0.1, 'wood', '#f2c230'); A.rail([0.29, 0.76], [0.81, 0.76], H + 0.03, 0.1, 'wood', '#f2c230');
  radome(c, 0.55, 0.5, H + 0.06, 0.23);
  Q.dish(1.28, 1.52, 0, [0.22, 0.26, 0.3][level - 1], 0.26, 0.75, 0.85);
  K.hvac(0.52, 1.1, 0.46, 1, 'l', 0.8); Q.mast(0.48, 1.52, 0.46, 0.5 + level * 0.1, 0.05);
  if (level > 1) { A.solar([1.44, 0.3, 0.05], [0, 0.17, 0], [-0.13, 0, 0.1], 3); A.solar([1.14, 0.3, 0.05], [0, 0.17, 0], [-0.13, 0, 0.1], 3); }
  if (level === 3) { Q.dish(0.74, 1.34, 0.52, 0.14, 0.14, 0.9, 0.7); m.box(1.02, 1.24, 1.0, 1.14, 0, 0.2, m.mat('#3f8f5f', (q) => { if (fr(q.b / 0.03) < 0.4) q.s = -0.7; })); }
  if (lit) m.lamp([1.2, 1.12, 0.3], 0.9, 1.8);
}

/** Observatorio sísmico: rotonda de piedra con cúpula de cobre y geófonos unidos por cables naranjas. */
function radarSeismic(c) {
  const { m, A, K, Q, level, lit } = c;
  const stone = A.stone('#d9ccb0', 0.09);
  const cream = m.mat('#f4ead6');
  const copper = A.seam('#5fa08c', 0.06);
  const [f, l, R] = [0.72, 0.84, 0.42];
  const H = [0.46, 0.84, 0.84][level - 1];
  const k = level === 1 ? 1 : 2;
  m.mass(f - R, f + R, l - R, l + R, 0, H);
  const fa = Q.facade(stone, { z0: 0.06, rows: k, fh: 0.38, a0: 0, a1: 2 * PI * R, n: 11, W: 0.12, H: 0.22, y: 0.07, cols: 1, arch: true, frame: '#f4ead6', trim: '#f4ead6', share: 0.7, drapes: false, key: 91 });
  m.tube([f, l, 0], [f, l, H], R, R, m.mat(stone.r, (p) => fa.fn(p), { pane: 2 }), 32);
  for (const z of k > 1 ? [0, 0.43, H - 0.03] : [0, H - 0.03]) m.tube([f, l, z], [f, l, z + 0.05], R + 0.03, R + 0.03, cream, 32);
  Q.dome(f, l, H + 0.02, R * 0.84, { drum: 0.1, wall: cream, top: copper, rise: 0.85, ribs: 14, win: false, spire: 0.2 });
  // entrada
  m.box(f + R - 0.06, f + R + 0.16, l - 0.14, l + 0.14, 0, 0.42, stone); A.gable(f + R - 0.06, f + R + 0.17, l - 0.14, l + 0.14, 0.42, 0.13, 'f', copper, cream, { e: 0.03, g: 0.02, edge: cream, gutter: false }); A.door('f', f + R + 0.16, l, 0.02, 0.15, 0.3, { color: '#7a3a24', frame: cream, lamp: false });
  // geófonos y cables
  const cable = m.mat('#f2702a'); const steel = A.metal('#c3ccd6', 0.7);
  const pts = [[1.44, 0.3], [1.46, 1.5], [0.9, 1.66], [0.36, 1.6]].slice(0, level + 1);
  pts.forEach(([a, b], i) => { m.path([[f + 0.3, l + 0.3, 0.012], [(a + f) / 2 + 0.1, (b + l) / 2 + 0.06, 0.012], [a - 0.04, b + 0.03, 0.012], [a, b, 0.012]], 0.011, cable, 5); m.tube([a, b, 0], [a, b, 0.03], 0.11, 0.1, A.stone('#aab0b6', 0.05), 14); for (let j = 0; j < 3; j++) { const t = (j / 3) * 2 * PI + 0.4; m.tube([a + cos(t) * 0.08, b + sin(t) * 0.08, 0.03], [a, b, 0.2], 0.007, 0.007, steel, 4); } m.tube([a, b, 0.09], [a, b, 0.2], 0.045, 0.045, m.mat('#f4f7f9'), 12); m.ball([a, b, 0.2], [0.045, 0.045, 0.035], m.mat(i % 2 ? '#2f6fd0' : '#f2c230', (q) => { if (lit) q.e = 4; }), 7, [0, PI / 2]); });
  if (level > 1) { Q.mast(0.3, 1.3, 0, 1.0, 0.07, '#e5532f'); A.solar([1.5, 1.66, 0.05], [0, 0.14, 0], [-0.12, 0, 0.1], 1); }
  if (level === 3) { m.mass(0.9, 1.3, 1.24, 1.56, 0, 0.4); m.box(0.86, 1.28, 1.24, 1.56, 0, 0.36, Q.curtain({ z0: 0, fh: 0.36, cell: 0.14, band: 0.1, share: 1, frame: '#f4ead6' }), { top: cream }); m.box(0.84, 1.3, 1.22, 1.58, 0.36, 0.4, cream, { top: Q.turf }); }
  void K;
  if (lit) m.lamp([1.4, 0.84, 0.25], 0.8, 1.8);
}

/** Refugio de montaña: cerro de rocas con la caseta de madera y la antena en lo alto. */
function radarHill(c) {
  const { m, A, K, Q, level, lit, seed } = c;
  const rock = (i) => m.mat(['#8f949c', '#a39a8c', '#7f868f'][i % 3], (q) => { const n = noise(q.f * 9 + i, q.l * 9 + q.z * 12, seed + 4); q.s = (n - 0.5) * 2.4; if (q.nz > 0.75 && noise(q.f * 6, q.l * 6, 9) > 0.45) { q.r = ramp7('#6fa04c'); q.s = (n - 0.5) * 1.4; } });
  const Z = 0.56;
  // plataforma facetada por capas
  const ring = (r, k, s) => Array.from({ length: 11 }, (_, i) => { const t = (i / 11) * 2 * PI; const w = r * (0.88 + 0.24 * hash(i, k, s)); return [0.78 + cos(t) * w, 0.96 + sin(t) * w * 1.06]; });
  const L = [[0.8, 0], [0.66, 0.16], [0.56, 0.38], [0.49, Z]].map(([r, z], k) => ring(r, k, 77).map(([f, l]) => [f, l, z]));
  m.mass(0.3, 1.26, 0.46, 1.5, 0, Z);
  m.group(() => { for (let k = 0; k < 3; k++) for (let i = 0; i < 11; i++) { const j = (i + 1) % 11; const q = rock(i + k); m.poly([L[k][i], L[k][j], L[k + 1][j]], q); m.poly([L[k][i], L[k + 1][j], L[k + 1][i]], q); } });
  m.poly(L[3], m.mat('#7fae56', (q) => { q.s = (hash(floor(q.f * 50), floor(q.l * 50), 4) - 0.5) * 1.8; }), null, [0, 0, 1]);
  for (const [f, l, r] of [[1.46, 0.5, 0.12], [1.34, 1.56, 0.14], [0.5, 1.7, 0.12], [1.52, 1.44, 0.08], [0.3, 0.36, 0.13]]) m.ball([f, l, r * 0.3], [r, r * 0.9, r * 0.75], rock(floor(f * 10)), 5);
  // escalones tallados
  const st = A.stone('#cfc8ba', 0.05); m.group(() => { for (let i = 0; i < 9; i++) m.box(1.5 - i * 0.055 - 0.06, 1.5 - i * 0.055, 0.88, 1.06, 0, (i + 1) * (Z / 9), st); m.box(1.0, 1.05, 0.88, 1.06, 0.3, Z + 0.005, st); });
  // caseta
  const wood = A.logs ? A.planks('#a8622f', 0.04) : A.planks('#a8622f', 0.04); const white = m.mat('#f4ead6');
  m.at([0, 0, Z], () => {
    A.block(0.42, 0.86, 0.74, 1.3, 0, 0.34, wood, { base: A.stone('#8d8a82', 0.05), baseH: 0.06 }); A.gable(0.42, 0.86, 0.74, 1.3, 0.34, 0.2, 'l', A.seam('#3f7f9a', 0.06), wood, { e: 0.06, g: 0.05, edge: white, ridge: '#2f6078' });
    A.door('f', 0.86, 0.98, 0.01, 0.14, 0.26, { color: '#2f6078', frame: white }); A.win('f', 0.86, 1.18, 0.1, 0.13, 0.14, { cols: 2, frame: white }); A.win('l', 1.3, 0.64, 0.1, 0.16, 0.14, { cols: 2, frame: white });
  });
  lattice(c, 0.6, 0.48, Z - 0.1, Z + [0.5, 0.7, 1.0][level - 1], 0.11, '#e5532f'); radome(c, 0.6, 0.48, Z + [0.52, 0.72, 1.02][level - 1], [0.17, 0.19, 0.22][level - 1]);
  if (level > 1) { Q.dish(0.62, 1.44, Z - 0.04, 0.14, 0.16, 0.9, 0.8); A.solar([1.5, 0.2, 0.05], [0, 0.15, 0], [-0.12, 0, 0.1], 2); }
  if (level === 3) { Q.mast(0.36, 1.44, Z - 0.1, 0.9, 0.05); Q.dish(1.46, 1.66, 0, 0.17, 0.2, 0.75, 0.85); }
  A.tree(0.3, 1.66, 0.62, 'pine'); if (level < 3) A.tree(1.5, 1.7, 0.6, 'pine'); A.tree(0.24, 0.9, 0.55, 'pine');
  void K;
  if (lit) m.lamp([1.1, 0.96, Z + 0.3], 0.9, 1.8);
}

// ---------------------------------------------------------------------------
// Dique
// ---------------------------------------------------------------------------

export function renderDike(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderDike({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 2, top: [[14, 14, 15], [15, 19, 22], [13, 15, 22]][kind][level - 1], walk: 0 });
  const { fl, look, snowAt } = c;
  const F = kind === 2 ? 1.6 : 1.46; // línea del agua
  // mar: crestas que llegan al muro, espuma al romper
  const sea = ['#1f5f86', '#2c7aa4', '#4496bb', '#6bb4cf', '#a9dbe6', '#f2fafd'].map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; });
  fl(F - 0.1, 2, 0, 2, (f, l, x, y) => {
    const d = f - F + 0.05; // distancia al muro
    const sway = noise(l * 3.2 + 3, f * 3 + 3, c.seed + 51) * 0.14;
    const w = fr((d + sway) * 7.5);
    const foam = noise(l * 15 + 5, f * 15, c.seed + 53);
    if (d < 0.07 + foam * 0.07) return foam > 0.45 ? sea[5] : sea[4];
    if (d < 0.24 && foam > 0.66) return sea[4];
    const k = d < 0.16 ? 2 : d < 0.34 ? 1 : 0;
    if (look.snow > 0.7 && foam > 0.7) return [226, 240, 248, 255];
    return sea[k + (w < 0.12 ? 2 : w < 0.24 ? 1 : 0)];
  });
  void snowAt;
  [dikeWall, dikeLock, dikeGreen][kind](c, F);
  c.door = [0.3, 1];
  return c.finish();
}

const LEVEL_H = [0.4, 0.5, 0.6];

/** Cubo rompeolas de hormigón, tirado de cualquier manera. */
function tetra({ m, A }, f, l, r, i) {
  const q = m.mat(i % 3 ? '#aab0b2' : '#b9b2a4', (p) => { if (p.z < 0.05) { p.r = ramp7('#5f7a62'); } p.s = (noise(p.f * 30, p.l * 30 + p.z * 30, 5) - 0.5) * 1.6; });
  m.turn([f, l, r * 0.25], i * 1.7, () => { m.ball([0, 0, 0], [r * 1.25, r, r * 0.95], q, 4); m.ball([r * 0.9, r * 0.8, -r * 0.2], [r * 0.6, r * 0.5, r * 0.5], q, 4); }, 1);
  void A;
}
/** Paseo de losas detrás del muro, con farolas, bancos y señales según la parcela. */
function promenade(c, f0, f1) {
  const { A, K, fl, tiles, lot, m, person } = c;
  fl(f0, f1, 0, 2, tiles('#d6cbb6', 0.2, 0.2, { bond: 0.5, moss: 1 }));
  A.hedge(f0 - 0.1, f0 - 0.02, 0.05, 0.84, 0.13); A.hedge(f0 - 0.1, f0 - 0.02, 1.16, 1.95, 0.13);
  const f = (f0 + f1) / 2;
  if (lot === 1) for (const l of [0.28, 1.72]) K.streetLamp(f, l, 0.95, [0, l < 1 ? 1 : -1]); else if (lot === 2) for (const l of [0.45, 1.55]) A.bench(f - 0.06, l, 'l'); else if (lot === 3) { for (const l of [0.5, 1.5]) { m.tube([f, l, 0], [f, l, 0.34], 0.01, 0.01, A.iron, 5); m.onWall('f', f, () => m.poly([[l - 0.11, 0.014, 0.2], [l + 0.11, 0.014, 0.2], [l, 0.014, 0.4]], m.mat('#f2c230', (q) => { if (abs(q.a - l) < 0.012 && q.b > 0.23 && q.b < 0.34) q.r = ramp7('#1d2433'); }), [[l - 0.11, 0.2], [l + 0.11, 0.2], [l, 0.4]], [0, 1, 0])); } } else for (const l of [0.4, 1.6]) A.pot(f, l, 1.3, '#8d95a0', '#f0506a');
  for (const [a, l, t] of [[0.34, 0.4, 'round'], [0.3, 1.66, 'tall'], [0.24, 1.0, 'blossom']]) A.tree(a, l, 0.85, t);
  person(f, 1.2, { seed: 5, shirt: '#3f78c9' }); person(f + 0.04, 0.82, { seed: 8, shirt: '#e8703a', back: true });
}
/** Hormigón marino: marca de la marea con verdín, regueros y juntas. */
function marine(c, H) {
  const con = c.A.concrete('#d3d7da', 0.5, 0.5);
  return c.m.mat(con.r, (q) => { con.fn(q); const l = q.a; const line = 0.1 + noise(l * 11, 4, 56) * 0.07; if (q.b < line) { q.r = ramp7(q.b < 0.06 ? '#4f6a52' : '#7f8f72'); q.s = (noise(l * 40, q.b * 40, 7) - 0.5) * 2; } else if (hash(floor(l * 26), 6, 57) < 0.2 && q.b < H - 0.05 - hash(floor(l * 26), 7, 3) * 0.2) q.s = (q.s || 0) - 0.6; });
}

/** Muro con visera curva contra el oleaje, contrafuertes y compuerta de acero. */
function dikeWall(c, F) {
  const { m, A, K, Q, level, lit, quiet } = c;
  const H = LEVEL_H[level - 1];
  const con = A.concrete('#d3d7da', 0.5, 0.5);
  const sea = marine(c, H);
  const pale = m.mat('#e8eaea');
  const [a, b] = [F - 0.3, F];
  promenade(c, a - 0.46, a);
  m.mass(a, b, 0, 2, 0, H);
  for (const [l0, l1] of [[0, 0.76], [1.24, 2]]) {
    m.box(a, b, l0, l1, 0, H, con, { f: sea, top: A.stone('#c9c6bc', 0.2) });
    m.poly([[b, l0, H - 0.14], [b, l1, H - 0.14], [b + 0.07, l1, H], [b + 0.07, l0, H]], sea, [[l0, H - 0.14], [l1, H - 0.14], [l1, H], [l0, H]], [1, 0, -0.3]); m.box(b - 0.02, b + 0.075, l0, l1, H, H + 0.045, pale);
    m.poly([[b, l1, H - 0.14], [b + 0.07, l1, H], [b, l1, H]], con, null, [0, 1, 0]);
    A.rail([a + 0.02, l0 + 0.01], [a + 0.02, l1 - 0.01], H, 0.13, 'wood', '#eef2f5');
  }
  for (const l of [0.2, 0.52, 1.48, 1.8]) m.group(() => { m.poly([[b, l - 0.04, 0], [b + 0.13, l - 0.04, 0], [b, l - 0.04, H - 0.14]], sea, null, [0, -1, 0]); m.poly([[b, l + 0.04, 0], [b + 0.13, l + 0.04, 0], [b, l + 0.04, H - 0.14]], con, null, [0, 1, 0]); m.poly([[b + 0.13, l - 0.04, 0], [b + 0.13, l + 0.04, 0], [b, l + 0.04, H - 0.14], [b, l - 0.04, H - 0.14]], sea, [[l, 0], [l + 0.08, 0], [l + 0.08, H], [l, H]], [1, 0, 0.3]); });
  // compuerta
  for (const l of [0.8, 1.2]) m.box(a - 0.03, b + 0.06, l - 0.05, l + 0.05, 0, H + 0.28, con, { f: sea, top: pale });
  const gate = m.mat('#3f86a8', (q) => { const r = fr(q.b / 0.085); q.s = r < 0.2 ? 0.9 : r < 0.34 ? -0.9 : 0; if (abs(fr((q.a - 0.85) / 0.1) - 0.5) < 0.05) q.s = 0.7; const n = noise(q.a * 26, q.b * 22, 60); if (n > 0.68 || (q.b < 0.14 && n > 0.45)) { q.r = ramp7('#a2603a'); } if (q.b < 0.05) q.r = ramp7('#dff0f5'); });
  m.box(b - 0.08, b - 0.02, 0.85, 1.15, 0, H + 0.02, gate);
  m.box(a - 0.03, b + 0.06, 0.75, 1.25, H + 0.28, H + 0.33, level > 2 ? m.mat('#f2c230', (q) => { if (fr((q.a + q.b) / 0.07) < 0.5) q.r = ramp7('#2b303c'); }) : m.mat('#f2c230'));
  for (const l of [0.92, 1.08]) { m.tube([b - 0.05, l, H], [b - 0.05, l, H + 0.42], 0.012, 0.012, A.metal('#c3ccd6', 0.8), 6); m.tube([b - 0.05, l, H + 0.36], [b - 0.05, l, H + 0.375], 0.05, 0.05, m.mat('#d9362c'), 12); }
  m.box(a + 0.02, b - 0.1, 0.84, 1.16, H - 0.02, H + 0.01, A.metal('#8b97a6', 0.3));
  for (let i = 0; i < 9; i++) { const l = 0.08 + i * 0.23; if (l > 0.68 && l < 1.32) continue; tetra(c, b + 0.2 + hash(i, 2, 59) * 0.1, l, 0.055 + hash(i, 3, 59) * 0.02, i); }
  if (level > 1) { // cabina de mando
    const z = H + 0.01; const wall = m.mat('#f2f6f8'); m.box(a + 0.03, b - 0.03, 1.36, 1.72, z, z + 0.12, wall); m.box(a + 0.03, b - 0.03, 1.36, 1.72, z + 0.12, z + 0.28, Q.curtain({ z0: z + 0.12, fh: 0.16, cell: 0.1, band: 0, share: 1, frame: '#f2f6f8' })); m.box(a - 0.01, b + 0.02, 1.32, 1.76, z + 0.28, z + 0.32, m.mat('#d9362c')); A.antenna(a + 0.1, 1.5, z + 0.32, 0.24);
    if (lit) m.lamp([b + 0.1, 1.54, z + 0.2], 0.9, 1.8);
  }
  if (level === 3) pumpHouse(c, 0.3, 0.62, 0.2, 0.62);
  m.ball([b - 0.05, 1.2, H + 0.36], 0.028, m.mat(quiet ? '#e0402f' : '#35c06a', (q) => { if (lit) q.e = 6; }), 6); void K;
}

/** Estación de bombeo de ladrillo con sus tubos. */
function pumpHouse(c, f0, f1, l0, l1) {
  const { m, A, lit } = c; const brick = A.brick('#b0553f', '#dabda2'); const white = m.mat('#f0e6d2');
  A.block(f0, f1, l0, l1, 0, 0.4, brick, { base: A.stone('#8f8878', 0.05), baseH: 0.05, quoins: white }); A.gable(f0, f1, l0, l1, 0.4, 0.2, 'f', A.shingles('#4f6078', 0.05, 0.06), brick, { e: 0.05, g: 0.04, edge: white });
  A.door('f', f1, (l0 + l1) / 2, 0.01, 0.15, 0.27, { color: '#2f6078', frame: white }); A.win('l', l1, (f0 + f1) / 2, 0.14, 0.13, 0.16, { cols: 2, frame: white, arch: true });
  for (const l of [l0 + 0.06, l1 - 0.06]) m.path([[f1, l, 0.1], [f1 + 0.16, l, 0.1], [f1 + 0.24, l, 0.02]], 0.03, m.mat('#3f86a8', null, { gloss: 0.5 }), 8);
  if (lit) m.lamp([f1 + 0.2, (l0 + l1) / 2, 0.25], 0.7, 1.6);
}

/** Esclusa: compuerta roja de sector entre dos pilares con su sala de máquinas. */
function dikeLock(c, F) {
  const { m, A, K, Q, level, lit } = c;
  const H = LEVEL_H[level - 1];
  const con = A.concrete('#d3d7da', 0.5, 0.5);
  const sea = marine(c, H);
  const pale = m.mat('#eef0f0');
  const [a, b] = [F - 0.34, F];
  promenade(c, a - 0.42, a);
  for (const [l0, l1] of [[0, 0.5], [1.5, 2]]) { m.mass(a, b, l0, l1, 0, H); m.box(a, b, l0, l1, 0, H, con, { f: sea, top: A.stone('#c9c6bc', 0.2) }); m.box(b - 0.03, b + 0.04, l0, l1, H - 0.03, H + 0.03, pale); A.rail([b - 0.01, l0 + 0.01], [b - 0.01, l1 - 0.01], H + 0.03, 0.12, 'wood', '#eef2f5'); }
  const P = H + [0.34, 0.42, 0.5][level - 1];
  for (const l of [0.58, 1.42]) { m.mass(a - 0.05, b + 0.16, l - 0.1, l + 0.1, 0, P); m.box(a - 0.05, b + 0.1, l - 0.1, l + 0.1, 0, P, con, { f: sea, top: pale }); m.tube([b + 0.1, l, 0], [b + 0.1, l, P], 0.1, 0.1, sea, 16); m.box(a - 0.06, b + 0.02, l - 0.115, l + 0.115, P - 0.06, P, pale); for (let i = 0; i < 4; i++) m.tube([b + 0.1, l, 0.12 + i * 0.085], [b + 0.1, l, 0.16 + i * 0.085], 0.103, 0.103, m.mat(i % 2 ? '#f2f4f4' : '#d9362c'), 16, false); }
  // compuerta de sector
  const red = m.mat('#d9432f', (q) => { const r = fr(q.b / 0.1); q.s = r < 0.16 ? 0.9 : r < 0.3 ? -0.9 : 0; if (abs(fr(q.a / 0.14) - 0.5) < 0.05) q.s = 0.7; if (noise(q.a * 24, q.b * 20, 61) > 0.72) q.r = ramp7('#9a5535'); });
  m.group(() => { const n = 7; for (let i = 0; i < n; i++) { const p = (t) => [b - 0.16 + cos(t) * 0.2, 0.03 + (sin(t) + 0.15) * (H * 0.86)]; const [u, v] = [p(-0.15 + (i / n) * 1.35), p(-0.15 + ((i + 1) / n) * 1.35)]; m.poly([[u[0], 0.68, u[1]], [u[0], 1.32, u[1]], [v[0], 1.32, v[1]], [v[0], 0.68, v[1]]], red, [[0.68, u[1]], [1.32, u[1]], [1.32, v[1]], [0.68, v[1]]]); } });
  for (const l of [0.78, 1.0, 1.22]) m.tube([b - 0.04, l, H * 0.8], [b - 0.04, l, P], 0.01, 0.01, A.metal('#c3ccd6', 0.8), 5);
  const spill = m.mat('#eaf6fa', (q) => { const n = noise(q.a * 34, q.b * 9, 5); if (n < 0.56) { q.r = ramp7('#6fb6d6'); q.s = n < 0.35 ? -0.9 : 0.2; } else q.s = n > 0.7 ? 0.5 : -0.5; }, { edge: 0, snow: 0 }); m.poly([[b + 0.05, 0.7, 0.07], [b + 0.05, 1.3, 0.07], [b + 0.2, 1.3, 0.004], [b + 0.2, 0.7, 0.004]], spill, [[0, 0], [0.6, 0], [0.6, 0.2], [0, 0.2]]);
  // sala de máquinas que cruza de pilar a pilar
  const wall = m.mat('#f2f6f8'); const z = P;
  m.mass(a, b, 0.5, 1.5, z, z + 0.3); m.box(a + 0.02, b - 0.02, 0.48, 1.52, z, z + 0.1, wall); m.box(a + 0.02, b - 0.02, 0.48, 1.52, z + 0.1, z + 0.26, Q.curtain({ z0: z + 0.1, fh: 0.16, cell: 0.13, band: 0, share: 1, frame: '#f2f6f8' })); const [r0, r1] = [0.44, 1.56];
  A.gable(a + 0.02, b - 0.02, r0 + 0.04, r1 - 0.04, z + 0.26, 0.13, 'l', A.seam('#2f6f9a', 0.08), wall, { e: 0.06, g: 0.03, edge: wall, gutter: false });
  K.sign('f', b - 0.02, 1.0, z + 0.005, 0.44, 0.09, 'ESCLUSA', { bg: '#2f6f9a', ink: '#ffffff', glow: true, d: 0.015 });
  if (level > 1) { for (const l of [0.58, 1.42]) { m.tube([b + 0.1, l, P], [b + 0.1, l, P + 0.2], 0.012, 0.012, A.iron, 5); m.ball([b + 0.1, l, P + 0.22], 0.03, m.mat(l < 1 ? '#35c06a' : '#e5382c', (q) => { if (lit) q.e = 6; }), 6); } }
  if (level === 3) pumpHouse(c, 0.24, 0.56, 0.2, 0.62);
  for (let i = 0; i < 4; i++) tetra(c, b + 0.2 + hash(i, 2, 62) * 0.1, [0.1, 0.34, 1.68, 1.9][i], 0.06, i);
  if (lit) m.lamp([b + 0.1, 1, z + 0.15], 1.2, 1.8);
}

/** Dique verde: talud de hierba y escollera, carril bici en la coronación y, al final, un molino que bombea. */
function dikeGreen(c, F) {
  const { m, A, K, Q, level, lit, lot, look, person, seed } = c;
  const H = LEVEL_H[level - 1];
  const [a0, a1, b0, b1] = [0.42, 0.9, 1.22, F + 0.08];
  const grass = m.mat('#7fb552', (q) => { const n = hash(floor(q.a * 46), floor(q.b * 46), 3); q.s = (n - 0.5) * 1.6; if (n > 0.975 && A.cover(0.3) > 0.5) q.r = ramp7(['#ffffff', '#ffd23f', '#f0506a'][floor(n * 1000) % 3]); });
  m.mass(a1, b0, 0, 2, 0, H);
  m.poly([[b1, 0, 0], [b1, 2, 0], [b0, 2, H], [b0, 0, H]], grass, [[0, 0], [2, 0], [2, 0.6], [0, 0.6]], [0.7, 0, 0.7]);
  m.poly([[a0, 0, 0], [a0, 2, 0], [a1, 2, H], [a1, 0, H]], grass, [[0, 0], [2, 0], [2, 0.6], [0, 0.6]], [-0.7, 0, 0.7]);
  const lane = m.mat('#b5543f', (q) => { const e = min(q.f - a1, b0 - q.f); if (e < 0.03) q.r = ramp7('#e6dcc6'); else if (abs(q.f - (a1 + b0) / 2) < 0.008 && fr(q.l * 5) < 0.5) q.r = ramp7('#f4f6f4'); else q.s = (hash(floor(q.f * 70), floor(q.l * 70), 2) - 0.5) * 0.9; });
  m.box(a1, b0, 0, 2, H - 0.02, H + 0.008, lane);
  m.poly([[a0, 2, 0], [b1, 2, 0], [b0, 2, H], [a1, 2, H]], m.mat('#8f6a45', (q) => { const n = noise(q.f * 14, q.z * 30, 4); q.s = (n - 0.5) * 2; if (q.z > H - 0.05) q.r = ramp7('#6fa04c'); else if (n > 0.72) q.r = ramp7('#a8a29a'); }), null, [0, 1, 0]);
  // escollera
  for (let r = 0; r < 3; r++) for (let i = 0; i < 17; i++) { const l = 0.05 + i * 0.118 + (r % 2) * 0.05 + (hash(i, r, seed + 55) - 0.5) * 0.03; if (l > 1.97) continue; const t = r * 0.17; const q = m.mat(['#a8a69e', '#8f9698', '#b5aa98', '#7f8a84'][floor(hash(i, r, 56) * 4)], (p) => { p.s = (noise(p.f * 30, p.l * 30, 5) - 0.5) * 1.6; if (p.z < 0.035) p.r = ramp7('#5f7a62'); }); m.ball([b1 - (b1 - b0) * t + 0.02, l, H * t + 0.012], [0.058, 0.062 + hash(i, r, 57) * 0.012, 0.048], q, 4); }
  // ciclistas y paseantes
  if (!c.quiet && look.snow < 0.6) m.at([0, 0, H], () => A.bike(1.02, 0.62, PI / 2, '#d9362c'));
  person(1.02, 0.62, { seed: 5, shirt: '#22a35a' }, H + 0.07); person(1.14, 1.4, { seed: 9, shirt: '#3f78c9' }, H);
  for (let i = 0; i < 3; i++) if (look.snow < 0.5) { const [f, l] = [[0.22, 0.5], [0.3, 1.2], [0.56, 1.66]][i]; const z = f > a0 ? ((f - a0) / (a1 - a0)) * H : 0; const wool = m.mat('#f7f4ea'); m.ball([f, l, z + 0.085], [0.045, 0.065, 0.042], wool, 6); m.ball([f, l + 0.075, z + 0.1], [0.022, 0.028, 0.024], m.mat('#3a3a42'), 5); for (const [x, y] of [[-0.02, -0.035], [0.02, -0.035], [-0.02, 0.035], [0.02, 0.035]]) m.tube([f + x, l + y, z], [f + x, l + y, z + 0.06], 0.007, 0.007, m.mat('#3a3a42'), 4); } // ovejas
  if (lot === 1) m.at([0, 0, H], () => { for (const l of [0.28, 1.72]) A.gardenLamp(0.94, l, 0.46); }); else if (lot === 2) m.at([0, 0, H], () => A.bench(0.95, 1.1, 'l')); else if (lot === 3) m.at([0, 0, H], () => { m.tube([0.94, 1.16, 0], [0.94, 1.16, 0.34], 0.01, 0.01, A.iron, 5); m.onWall('f', 0.945, () => { m.tube([1.16, 0, 0.35], [1.16, 0.012, 0.35], 0.07, 0.07, m.mat('#2f6fd0', null), 16); }); }); else A.bush(0.24, 0.9, 0.1, '#5ca548', { bloom: '#ffd23f', flowers: 10 });
  if (level === 2) { const w = m.mat('#eef2f5'); m.at([0, 0, 0], () => { m.box(0.1, 0.4, 1.56, 1.9, 0, 0.3, w); A.gable(0.1, 0.4, 1.56, 1.9, 0.3, 0.14, 'l', A.pantiles('#c95f3a'), w, { e: 0.04, g: 0.03, gutter: false }); A.door('f', 0.4, 1.72, 0.01, 0.13, 0.24, { color: '#2f8f5f' }); }); }
  if (level === 3) { // molino de bombeo
    const [f, l] = [0.36, 1.5]; const wall = A.brick('#b0553f', '#dabda2'); const white = m.mat('#f4ead6');
    m.mass(f - 0.24, f + 0.24, l - 0.24, l + 0.24, 0, 1.0);
    m.tube([f, l, 0], [f, l, 0.3], 0.27, 0.25, wall, 8); m.tube([f, l, 0.3], [f, l, 0.33], 0.34, 0.34, white, 8); m.tube([f, l, 0.33], [f, l, 1.0], 0.235, 0.15, A.shingles('#6f5a44', 0.05, 0.05), 8);
    A.win('f', f + 0.2, l, 0.5, 0.09, 0.13, { cols: 2, frame: white }); A.door('f', f + 0.25, l, 0.01, 0.13, 0.25, { color: '#2f8f5f', frame: white });
    m.ball([f, l, 1.0], [0.18, 0.18, 0.15], A.shingles('#4a4038', 0.05, 0.05), 9, [0, PI / 2]);
    const hub = [f + 0.25, l, 1.02]; m.tube([f, l, 1.02], hub, 0.02, 0.02, white, 7); m.ball(hub, 0.03, m.mat('#d9362c'), 6);
    for (let i = 0; i < 4; i++) { const t = (i / 4) * 2 * PI + 0.45; const e = [cos(t), sin(t)]; const p = [-e[1], e[0]]; const P = (r, s) => [hub[0] + 0.01, l + e[0] * r + p[0] * s, hub[2] + e[1] * r + p[1] * s]; m.tube(P(0, 0), P(0.56, 0), 0.01, 0.007, white, 5); m.poly([P(0.1, 0), P(0.56, 0), P(0.56, 0.12), P(0.1, 0.12)], m.mat('#f7f2e6', (q) => { if (fr(q.a / 0.05) < 0.25 || fr(q.b / 0.04) < 0.28) q.s = -1.4; }, { noShadow: 1 }), [[0, 0], [0.46, 0], [0.46, 0.12], [0, 0.12]], [1, 0, 0]); }
    if (lit) m.lamp([f + 0.4, l, 0.3], 0.8, 1.7);
  }
  void K; void Q;
}
