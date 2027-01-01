/**
 * ENERGÍA: parque solar (3×3), central eléctrica (5×5), baterías de la red (2×2) y pararrayos (1×1).
 *   solar: mesas fijas · placas flotantes en una laguna · agrovoltaico con huerto y ovejas. Nivel 3: flores solares
 *     gigantes, loto flotante o turbinas de eje vertical.
 *   central: térmica con torres de refrigeración · presa hidroeléctrica · ciclo combinado de gas con esferas
 *   baterías: armarios con medidor de carga · contenedores de litio · tanques de flujo de dos colores
 *   pararrayos: mástil de cobre sobre pedestal · celosía roja y blanca · aguja de cristal
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { createCropKit } from './crop-kit.js';
import { hash01 } from './pixel-canvas.js';
import { PixelCanvas } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const UTILITY_LOT_DESIGNS = ['Sencillo', 'Con focos', 'Con jardín', 'Con señales'];

const { PI, cos, sin, abs, max, min, floor, hypot, round } = Math;
const fr = (v) => v - floor(v);
const levelOf = (o) => max(1, min(3, o.level || 1));

/** El detalle de cada parcela: nada, focos, jardín o señales, en los sitios libres que da cada diseño. */
export function dressLot(c, { floods = [], trees = [], flowers = [], signs = [] }) {
  const { A, Y, P, lot } = c;
  if (lot === 1) for (const q of floods) Y.flood(...q);
  if (lot === 2) { for (const [f, l, k, kind] of trees) if (kind === 'bush') A.bush(f, l, k, '#5ca548'); else A.tree(f, l, k, kind); for (const [f0, f1, l0, l1, a] of flowers) A.flowers(f0, f1, l0, l1, ['#ef4d5a', '#ffffff', '#ffd23f', '#8f6fe0'], a || 110); }
  if (lot === 3) for (const [f, l] of signs) { c.m.box(f - 0.02, f - 0.005, l - 0.01, l + 0.01, 0, 0.3, P.dark); P.danger(f, l, 0.18, 0.15); }
}

// ---------------------------------------------------------------------------
// Parque solar
// ---------------------------------------------------------------------------
/** Flor solar: doce pétalos de placas sobre un mástil que siguen al sol. */
function sunflower(c, f, l, h, r, core = '#f2b32c') {
  const { m, P, lit } = c;
  const cell = m.mat('#24468c', (q) => { const [x, y] = [fr(q.a / 0.05), fr(q.b / 0.05)]; q.t = (x < 0.14 || y < 0.14 ? 4.4 : fr((q.a + q.b) * 1.8 + q.f) < 0.3 ? 3.5 : 2.4) - (c.night ? 0.8 : 0); }, { snow: 0.5 });
  const back = m.mat('#c7ced8');
  m.tube([f, l, 0], [f, l, 0.05], 0.14, 0.12, c.A.concrete('#c3c6c6'), 12); m.tube([f, l, 0.05], [f - 0.04, l, h], 0.04, 0.03, m.mat('#eef2f4'), 9);
  const n = [0.4, 0.06, 0.92]; const k = hypot(...n); const z = n.map((v) => v / k); const x = [-z[1], z[0], 0]; const kx = hypot(...x); const X = x.map((v) => v / kx); const Yv = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]];
  m.at([f, l, h + 0.04], () => {
    const N = 12;
    for (let i = 0; i < N; i++) {
      const [a, b] = [((i + 0.06) / N) * 2 * PI, ((i + 0.94) / N) * 2 * PI]; const p = (t, d) => [cos(t) * d * r, sin(t) * d * r, d * d * 0.16 * r];
      const Q = [p(a, 0.24), p(b, 0.24), p(b, 0.92), p((a + b) / 2, 1.02), p(a, 0.92)];
      m.poly(Q, cell, Q.map((v) => [v[0] * cos((a + b) / 2) + v[1] * sin((a + b) / 2), -v[0] * sin((a + b) / 2) + v[1] * cos((a + b) / 2)]), [0, 0, 1]); m.poly(Q.map((v) => [v[0], v[1], v[2] - 0.035]), back, null, [0, 0, -1]);
      m.tube(p((a + b) / 2, 0.1), p((a + b) / 2, 0.98), 0.008, 0.005, back, 3, false);
    }
    m.ball([0, 0, 0.03], [r * 0.2, r * 0.2, 0.05], m.mat(core, (q) => { if (lit) q.e = 5; }, { gloss: 0.5 }), 9);
  }, X, Yv, z);
  void P;
}

export function renderSolar(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderSolar({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 3, top: [16, 18, 30][level - 1], walk: 0.22 });
  const C = createCropKit(c);
  const { m, A, K, Y, P, fl, lit, person, truck, tiles } = c;
  const white = m.mat('#f4f7f9');
  fl(2.14, 2.78, 0.14, 2.86, c.gravel); fl(2.7, 2.8, 1.9, 2.5, tiles('#b9c0c8', 0.2, 0.2));
  /** Mesa de placas de l0 a l1 con el borde bajo en f y a la altura z. */
  const table = (f, l0, l1, z, d = 0.17, rise = 0.11, rows = 2, legs = true) => {
    const n = max(1, round((l1 - l0) / 0.2)); const w = (l1 - l0) / n / 1.06;
    A.solar([f, l0, z], [0, w, 0], [-d, 0, rise], n, rows);
    const [fm, zm] = [f - d * rows * 0.53, z + rise * rows * 0.5];
    m.tube([fm, l0, zm - 0.03], [fm, l1, zm - 0.03], 0.012, 0.012, P.steel, 5);
    if (legs) for (let i = 0; i <= 2; i++) { const l = l0 + 0.05 + ((l1 - l0 - 0.1) * i) / 2; m.tube([fm, l, 0], [fm, l, zm - 0.03], 0.013, 0.013, P.steel, 5); m.tube([fm, l, zm * 0.5], [f - 0.03, l, z], 0.008, 0.008, P.steel, 4); }
  };
  const rows = [0.66, 1.16, 1.66, 2.1].slice(0, level > 1 ? 4 : 3);
  const B = [0.24, 1.32, 1.42, 2.56]; // dos mesas por fila
  if (kind === 0) {
    fl(0.2, 2.14, 0.2, 2.7, (f, l, x, y) => (noise(f * 6, l * 6, 3) > 0.7 ? c.gravel(f, l, x, y) : null));
    fl(0.3, 2.3, 1.34, 1.4, tiles('#a8b0ba', 0.12, 0.2, { k: 0.5 }));
    rows.forEach((f, i) => { if (level === 3 && i < 2) { table(f, B[2], B[3], 0.09); return; } table(f, B[0], B[1], 0.09); table(f, B[2], B[3], 0.09); });
    if (level === 3) { sunflower(c, 0.46, 1.02, 0.86, 0.38); sunflower(c, 1.14, 0.44, 0.74, 0.38); A.flowers(0.3, 1.3, 0.24, 1.3, ['#ffd23f', '#ffffff', '#f2a93a'], 60); }
  } else if (kind === 1) {
    const Pn = (k) => Array.from({ length: 32 }, (_, i) => { const t = (i / 32) * 2 * PI; const e = (v, p) => Math.sign(v) * abs(v) ** p; return [1.16 + e(cos(t), 0.62) * 0.98 * k + sin(t * 5) * 0.02, 1.46 + e(sin(t), 0.62) * 1.26 * k + cos(t * 4) * 0.02]; });
    m.slab(Pn(1.05), 0, 0.016, A.stone('#b9a982', 0.07)); m.slab(Pn(1), 0, 0.02, P.waterMat('#3f93bf'));
    const raft = (f, l0, l1) => { m.box(f - 0.34, f + 0.03, l0 - 0.02, l1 + 0.02, 0.02, 0.06, m.mat('#f1f5f9', (q) => { q.s = fr(q.b / 0.09) < 0.12 || fr(q.a / 0.09) < 0.12 ? -0.7 : 0.1; })); table(f, l0, l1, 0.09, 0.16, 0.07, 2, false); };
    [0.72, 1.2, 1.68, 2.06].slice(0, level > 1 ? 4 : 3).forEach((f, i) => { if (level === 3 && i < 2) { raft(f, 1.5, 2.5); return; } raft(f, 0.4, 1.3); raft(f, 1.5, 2.5); });
    m.box(0.4, 2.3, 1.36, 1.44, 0.03, 0.06, A.deck('#b98a5a'));
    if (level === 3) { m.tube([0.8, 0.84, 0.02], [0.8, 0.84, 0.06], 0.24, 0.24, m.mat('#f1f5f9'), 18); sunflower(c, 0.8, 0.84, 0.44, 0.48, '#f58ab0'); }
    for (const [f, l] of [[0.5, 1.32], [1.94, 0.3], [1.3, 2.64]]) { m.ball([f, l, 0.04], 0.035, m.mat('#f2812c'), 6); }
    for (const [f, l] of [[0.34, 0.34], [2.08, 0.24], [0.3, 2.5]]) for (let i = 0; i < 5; i++) m.tube([f + i * 0.02, l + (i % 2) * 0.03, 0], [f + i * 0.026, l + (i % 2) * 0.03, 0.18 + (i % 3) * 0.05], 0.007, 0.004, m.mat('#6fa04c'), 3, false);
  } else {
    fl(0.2, 2.14, 0.16, 2.72, c.lawnAt);
    C.field(0.3, 1.02, 0.24, 1.32, 'lettuce'); C.field(1.2, 2.1, 0.24, 1.32, 'cabbage');
    for (const f of [0.62, 1.2, 1.78]) { table(f, B[0], B[1], 0.38, 0.16, 0.08); if (level > 1 || f < 1.5) table(f, B[2], B[3], 0.38, 0.16, 0.08); }
    for (const [f, l, s] of [[0.96, 1.72, 4], [1.0, 2.3, 9], [1.94, 1.66, 13], [2.04, 2.2, 18], [1.5, 2.66, 22]].slice(0, level + 2)) C.animal(f, l, 'sheep', s, s % 2 === 0);
    if (level === 3) for (const [f, l, h] of [[0.2, 0.2, 1.5], [0.2, 2.78, 1.3]]) { // turbinas de eje vertical
      m.tube([f, l, 0], [f, l, h], 0.024, 0.016, white, 8); for (let b = 0; b < 3; b++) { const Q = []; for (let i = 0; i <= 8; i++) { const t = (b / 3) * 2 * PI + (i / 8) * 1.9; const r = 0.19 * (0.72 + 0.28 * sin((i / 8) * PI)); Q.push([f + cos(t) * r, l + sin(t) * r, h * (0.4 + 0.6 * (i / 8))]); } m.path(Q, 0.02, m.mat(b === 1 ? '#3fb07a' : '#f4f7f9', null, { gloss: 0.5 }), 6); for (const i of [1, 7]) m.tube([f, l, Q[i][2]], Q[i], 0.008, 0.008, white, 4); }
    }
  }
  // caseta del inversor, transformador y armarios
  const accent = ['#2f6fd0', '#2f9fb0', '#4f9a4c'][kind];
  m.mass(2.3, 2.66, 0.36, 0.96, 0, 0.36); m.box(2.3, 2.66, 0.36, 0.96, 0, 0.04, A.concrete('#b9bec0')); m.box(2.3, 2.66, 0.36, 0.96, 0.04, 0.36, m.mat('#f2f6f8', (q) => { if (q.b > 0.28) { q.r = ramp7(accent); return; } if (q.nx > 0.5) { const x = q.a - 0.36; if (x > 0.06 && x < 0.24 && q.b < 0.26) { q.r = ramp7('#8d99a6'); q.s = x < 0.075 || x > 0.225 || q.b > 0.245 ? -1 : 0.2; } else if (x > 0.32 && x < 0.54 && q.b > 0.1 && q.b < 0.24) { q.r = ramp7('#5b6675'); q.s = fr(q.b / 0.028) < 0.4 ? -1 : 0.6; } } })); m.box(2.27, 2.7, 0.33, 0.99, 0.36, 0.39, white); K.hvac(2.48, 0.66, 0.39, 2, 'l', 0.8);
  if (lit) { m.ball([2.68, 0.51, 0.32], 0.018, m.mat('#8dffb8', (q) => { q.e = 6; }), 5); m.lamp([2.76, 0.51, 0.3], 0.5, 1.8); }
  Y.transformer(2.46, 1.28, 0.9); for (const l of [1.56, 1.7]) m.box(2.34, 2.5, l - 0.055, l + 0.055, 0.02, 0.3, m.mat('#e6ebee', (q) => { if (q.nx > 0.5 && q.b > 0.2 && q.b < 0.26) { q.r = ramp7(lit ? '#5affa0' : '#3fae6a'); if (lit) q.e = 5; } }));
  truck(2.48, 2.66, 'van', '#f4f7f9', { axis: 'l', scale: 0.9 });
  c.gateF = 2.76; c.gaps = [[1.9, 2.5]];
  for (const [p, q] of [[[2.76, 0.08], [2.76, 2.92]], [[0.08, 2.92], [2.76, 2.92]]]) Y.yardFence(p, q, 0.28);
  if (o.closed) P.beam([2.76, 1.9, 0.14], [2.76, 2.5, 0.14], 0.02, 0.05, P.red);
  dressLot(c, { floods: [[2.62, 1.88, 1.0, -0.6, -0.2], [2.64, 0.2, 0.9, -0.6, 0.3]], trees: [[0.14, 1.36, 0.8, 'round'], [2.62, 0.2, 0.1, 'bush'], [0.14, 2.7, 0.7, 'round']], flowers: [[2.68, 2.74, 0.3, 1.8]], signs: [[2.79, 0.7], [2.79, 2.7]] });
  person(2.6, 2.2, { seed: 3, shirt: '#f0812c', hat: '#f6c62c', vest: true }); if (level > 1) person(2.24, 1.1, { seed: 9, shirt: '#3b6fb5', hat: '#eef2f7' });
  c.door = [2.7, 2.2];
  return c.finish(10);
}

// ---------------------------------------------------------------------------
// Central eléctrica
// ---------------------------------------------------------------------------
export function renderPowerPlant(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderPowerPlant({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 5, top: [[30, 36, 42], [46, 50, 54], [32, 36, 38]][kind][level - 1], walk: 0.28 });
  const { m, A, K, Y, P, fl, tiles, person, truck, lit, lot } = c;
  const slabs = tiles('#c3c9d0', 0.4, 0.4, { vary: 0.3, k: 0.85 });
  fl(0.1, 4.72, 0.1, 4.9, (f, l, x, y) => ((f < 0.24 || l < 0.22 || l > 4.78) && noise(f * 6, l * 6, 3) > 0.3 ? null : slabs(f, l, x, y)));
  const gate = [2.05, 2.95];
  fl(2.5, 4.72, gate[0], gate[1], c.asphalt); c.drive();

  [thermal, hydro, gasPlant][kind](c, level);
  substation(c, level);

  // oficina de control y aparcamiento de servicio, delante a la derecha
  if (kind !== 1) {
    const accent = ['#e07a2c', '', '#3fae6a'][kind]; const G = [3.3, 3.98, 0.36, 1.5];
    m.mass(...G, 0, 0.6); m.box(...G, 0, 0.56, m.mat('#f2f5f7'), { f: c.Q.curtain({ z0: 0, fh: 0.28, cell: 0.15, tint: '#6fb0d8', frame: '#ffffff', band: 0.07, share: 0.62 }), l: c.Q.curtain({ z0: 0, fh: 0.28, cell: 0.15, tint: '#6fb0d8', frame: '#ffffff', band: 0.07, share: 0.62 }) }); m.box(G[0] - 0.05, G[1] + 0.1, G[2] - 0.05, G[3] + 0.06, 0.56, 0.61, m.mat(accent), { top: c.Q.turf }); c.Q.entrance('f', G[1], 0.93, 0.01, 0.22, 0.32); K.hvac(3.56, 0.7, 0.61, 1); A.solar([3.84, 0.96, 0.63], [0, 0.11, 0], [-0.13, 0, 0.07], 4);
    A.hedge(4.3, 4.4, 0.3, 1.8, 0.13); A.flowers(4.04, 4.14, 0.4, 0.76, ['#ffffff', accent, '#ffd23f'], 110); A.flowers(4.04, 4.14, 1.1, 1.46, ['#ffffff', accent, '#ffd23f'], 110);
    K.sign('f', 4.5, 1.1, 0.06, 1.1, 0.16, kind ? 'ENERGIA' : 'CENTRAL', { bg: '#22304a', ink: '#ffe2a0', glow: true, d: 0.06 });
  }
  c.gateF = 4.66; c.gaps = [[gate[0] - 0.06, gate[1] + 0.06], ...(kind === 1 ? [[0.5, 1.56]] : [])];
  for (const [p, q] of [[[4.66, 0.1], [4.66, 4.9]], [[0.6, 4.9], [4.66, 4.9]]]) Y.yardFence(p, q);
  P.gatehouse(4.3, 3.16 - 0.02, ['#e07a2c', '#2f7fb0', '#3fae6a'][kind], 0.13); P.barrier(4.58, gate[0], gate[1]);
  dressLot(c, { floods: [[4.5, 4.74, 1.3, -0.5, -0.5], [4.5, 1.92, 1.3, -0.6, 0.1], [2.6, 4.74, 1.3, -0.3, -0.5]], trees: [[4.44, 1.84, 0.95, 'round'], [2.9, 4.72, 1, 'round'], [4.5, 4.72, 0.9, 'round'], [4.5, 3.4, 0.1, 'bush']], flowers: [[4.5, 4.62, 3.4, 4.6, 120]], signs: [[4.69, 3.6], [4.69, 4.4], [4.69, 1.8]] });
  void lot;
  truck(3.3, 2.28, 'van', '#f6c62c', { lights: lit }); if (level > 1 && kind !== 1) truck(2.66, 2.7, 'truck', '#eef2f7', { axis: 'f', scale: 0.9 });
  const vest = { vest: true, hat: '#f6c62c' };
  person(3.1, 2.84, { seed: 3, shirt: '#f0812c', ...vest }); person(4.1, 1.94, { seed: 7, shirt: '#3b6fb5', hat: '#eef2f7' }); if (level > 1) person(2.94, 3.06, { seed: 12, shirt: '#f0812c', ...vest });
  c.door = [3.0, 2.5];
  return c.finish(18);
}

/** Subestación delante a la izquierda: transformadores, pórticos, torres y cables. */
function substation(c, level) {
  const { m, A, K, P, fl, lit } = c;
  const [f0, f1, l0, l1] = [3.06, 4.44, 3.34, 4.78];
  fl(f0, f1, l0, l1, c.gravel);
  const g0 = P.busGate(3.24, 3.46, 4.06, 0.66); const g1 = P.busGate(3.24, 4.1, 4.7, 0.66);
  const unit = (f, l, k) => { // transformador grande con radiadores, depósito de aceite y bornas
    const grey = m.mat('#8fa0b2', null, { gloss: 0.3 });
    m.box(f - 0.2 * k, f + 0.2 * k, l - 0.24 * k, l + 0.24 * k, 0, 0.05, A.concrete('#b9bec0')); m.mass(f - 0.14 * k, f + 0.14 * k, l - 0.16 * k, l + 0.16 * k, 0, 0.4 * k);
    m.box(f - 0.13 * k, f + 0.13 * k, l - 0.15 * k, l + 0.15 * k, 0.05, 0.36 * k, grey);
    for (let i = 0; i < 6; i++) { const x = l - 0.13 * k + i * 0.052 * k; m.box(f + 0.13 * k, f + 0.18 * k, x - 0.014 * k, x + 0.014 * k, 0.08, 0.31 * k, grey); } for (let i = 0; i < 5; i++) { const x = f - 0.1 * k + i * 0.05 * k; m.box(x - 0.014 * k, x + 0.014 * k, l + 0.15 * k, l + 0.2 * k, 0.08, 0.31 * k, grey); }
    m.tube([f - 0.1 * k, l - 0.1 * k, 0.45 * k], [f - 0.1 * k, l + 0.1 * k, 0.45 * k], 0.045 * k, 0.045 * k, grey, 10); if (lit) m.ball([f + 0.15 * k, l, 0.35 * k], 0.014, P.red, 4);
    return [-0.1, 0, 0.1].map((d) => P.insulator(f + 0.04 * k, l + d * k, 0.36 * k, 0.13 * k, 0.018 * k));
  };
  const u0 = unit(3.74, 3.76, 1); const u1 = unit(3.74, 4.4, 1);
  for (let i = 0; i < 3; i++) { P.wire(g0[i], u0[i], 0.05); P.wire(g1[i], u1[i], 0.05); }
  if (level > 2) { const u2 = unit(4.18, 4.5, 0.8); for (let i = 0; i < 3; i++) P.wire(u1[i], u2[i], 0.03); }
  const e0 = P.pylon(4.2, 3.72, 1.5, 0.13, { axis: 'f', span: 0.3, arms: 2, beacon: true });
  const e1 = P.pylon(2.72, 4.5, 1.6, 0.13, { axis: 'f', span: 0.3, arms: 2, beacon: true });
  for (let a = 0; a < 2; a++) for (let s = 0; s < 2; s++) P.wire(e0[a][s], e1[a][s], 0.14);
  P.wire(e0[1][0], g0[1], 0.06); P.wire(e1[1][1], g1[1], 0.06);
  for (const [p, q] of [[[f1, l0], [f1, l1]], [[f0, l0], [f1, l0]], [[f0, l1], [f1, l1]]]) K.fence(p, q, 0.24); P.danger(f1 + 0.01, 4.06, 0.06, 0.14);
}

/** Nave de turbinas: catedral industrial de ventanales altos. */
function turbineHall(c, [f0, f1, l0, l1], H, { wall, glass, frame, trim, top, rise = 0.24 }) {
  const { m, A, Q } = c;
  m.mass(f0, f1, l0, l1, 0, H + rise * 0.6);
  const cu = Q.curtain({ z0: 0, fh: H / 5, cell: 0.07, tint: glass, frame, band: 0, share: 0.9, hall: true });
  const face = (a0, a1, n) => m.mat(wall.r, (q) => { const w = (a1 - a0) / n; const x = fr((q.a - a0) / w) * w; const hw = w * 0.32; const d = abs(x - w / 2); const z0 = 0.1; const zt = H * 0.74; const arc = q.b > zt ? hypot(d, q.b - zt) < hw : d < hw; if (q.b > z0 && arc) { if (d > hw - 0.016 || (q.b > zt && hypot(d, q.b - zt) > hw - 0.016)) { q.r = trim.r; q.s = 0; return; } q.r = cu.r; cu.fn(q); return; } wall.fn(q); }, { gloss: 0.2, pane: cu.pane });
  m.box(f0, f1, l0, l1, 0, H, wall, { f: face(l0, l1, max(2, round((l1 - l0) / 0.36))), l: face(f0, f1, max(2, round((f1 - f0) / 0.36))) });
  m.box(f0 - 0.014, f1 + 0.014, l0 - 0.014, l1 + 0.014, 0, 0.07, A.stone('#8f959c', 0.07)); m.box(f0 - 0.02, f1 + 0.02, l0 - 0.02, l1 + 0.02, H - 0.05, H, trim);
  A.gable(f0, f1, l0, l1, H, rise, 'l', top, wall, { edge: trim, e: 0.05, g: 0.04 });
}

// ---- térmica ----
function thermal(c, level) {
  const { m, A, K, P, Y, smoke, lit } = c;
  const brick = A.brick('#c0684a', '#e0bfa0'); const cream = m.mat('#f0e2c6');
  const H = [0.96, 1.04, 1.12][level - 1];
  turbineHall(c, [1.2, 2.3, 0.36, level > 1 ? 2.36 : 1.96], H, { wall: brick, glass: '#7fb4cc', frame: '#4f5b6b', trim: cream, top: A.seam('#6f7f90', 0.09) });
  const lm = level > 1 ? 1.36 : 1.16; for (let i = 0; i < 3; i++) K.vent(1.75, lm - 0.5 + i * 0.5, H + 0.2, 1.4);
  K.sign('f', 2.315, lm, H - 0.02 - 0.02, 0.9, 0.16, 'TERMICA', { bg: '#22304a', ink: '#ffb347', glow: true, d: 0.03 });
  // bloque de la caldera, con pasarelas, y la chimenea
  const bz = [1.5, 1.66, 1.82][level - 1]; const R = [0.4, 1.14, 0.5, 1.4];
  const clad = Y.cladding('#8fa0b4', { band: [bz - 0.3, bz - 0.14], bandColor: '#e07a2c', rib: 0.06 });
  m.mass(...R, 0, bz); m.box(...R, 0, bz, m.mat('#8fa0b4', (q) => { clad.fn(q); if (q.r === undefined) q.r = clad.r; for (const z of [0.5, 0.9]) if (abs(q.b - z - 0.1) < 0.05 && abs(fr(q.a / 0.16) - 0.5) < 0.34) { q.r = ramp7(lit ? '#f9dc8c' : '#6fa6cf'); if (lit) q.e = 4.6; else q.t = c.night ? 1.4 : 3; } })); A.flatRoof(...R, bz, 0.05, clad, A.membrane('#aab3bd'), cream); K.hvac(0.7, 0.8, bz, 2, 'l', 1.2); K.duct([[0.9, 1.1], [0.9, 1.34]], bz, 0.07);
  P.stack(0.62, 1.86, [2.0, 2.2, 2.4][level - 1], 0.13, 'striped', { decks: [0.5, 0.8] }); K.duct([[0.62, 1.4], [0.62, 1.74]], 0.4, 0.1);
  // torres de refrigeración
  const conc = A.concrete('#dcd8cc', 0.24, 0.2);
  const cool = (f, l, r, h) => {
    const n = c.S < 4 ? 8 : 14; const prof = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const d = (t - 0.74) / 0.74; return [0.16 + t * (h - 0.16), r * (0.6 + 0.4 * abs(d) ** 2.1)]; });
    const a = P.ang(f, l); m.mass(f - r * 0.7, f + r * 0.7, l - r * 0.7, l + r * 0.7, 0, h);
    for (let i = 0; i < 18; i++) { const [t, u] = [(i / 18) * 2 * PI, ((i + 1) / 18) * 2 * PI]; const e = (k, rr, z) => [f + cos(k) * rr, l + sin(k) * rr, z]; m.group(() => { m.tube(e(t, r * 1.04, 0), e((t + u) / 2, r, 0.17), 0.016, 0.014, conc, 4, false); m.tube(e(u, r * 1.04, 0), e((t + u) / 2, r, 0.17), 0.016, 0.014, conc, 4, false); }); }
    m.tube([f, l, 0], [f, l, 0.03], r * 1.14, r * 1.12, A.concrete('#b9bec0'), 26, true, m.mat('#3f7f9a', (q) => { q.t = 2.2; }));
    const skin = m.mat('#dcd8cc', (q) => { const x = a(q); q.s = fr(x * 40) < 0.14 ? -0.5 : 0; const k = noise(x * 60, q.z * 1.6, 7); if (k > 0.62) q.s -= 0.7; if (k > 0.72 && q.z > h * 0.5) q.s -= 0.6; if (q.z > h - 0.06 || q.z < 0.2) { q.s = 0.8; } if (c.o.wear >= 50 && noise(x * 30, q.z * 3, 9) > 0.66) q.r = ramp7('#a8765a'); });
    const top = prof[n][1]; P.rev(f, l, prof, skin, 30, m.mat('#8f9aa6', (q) => { const d = hypot(q.a, q.b) / top; if (d > 0.9) { q.r = ramp7('#dcd8cc'); q.s = 0.8; } else { const k = noise(q.a * 9, q.b * 9, 5); q.r = ramp7('#dfe6ec'); q.s = d > 0.74 ? -2.2 : k > 0.5 ? 0.6 : -0.6; } }, { snow: 0 }));
    smoke(f, l, h + 0.05, { s: 2.2 }); smoke(f + 0.1, l - 0.1, h + 0.1, { s: 1.8 }); if (lit) for (const t of [0.5, 1.2]) m.ball([f + cos(t) * top, l + sin(t) * top, h], 0.022, P.red, 5);
  };
  const T = [1.46, 1.64, 1.78][level - 1];
  cool(0.9, 3.0, 0.52, T); cool(1.0, 4.2, 0.52, T); if (level > 2) cool(2.16, 3.66, 0.46, T * 0.9);
  P.pipe([[2.3, 2.2, 0.14], [2.56, 2.2, 0.14]], 0.05, '#3f8fc4'); P.pipe([[1.66, level > 1 ? 2.36 : 1.96, 0.16], [1.66, 3.0, 0.16], [1.44, 3.0, 0.16]], 0.06, '#3f8fc4'); P.pipe([[1.9, level > 1 ? 2.36 : 1.96, 0.16], [1.9, 2.9, 0.16]], 0.05, '#e07a2c'); P.valve(1.66, 2.7, 0.2);
  // carbón y cinta
  P.heapOf(2.72, 0.66, 0.34, 0.36, 0.26, '#3a3f4a', 50); P.conveyor([2.6, 0.5, 0.12], [1.06, 0.3, 1.1], { color: '#e07a2c', cover: '#aab6c0' });
}

// ---- hidroeléctrica ----
function hydro(c, level) {
  const { m, A, K, P, Q, lit, night, look, smoke, S } = c;
  const H = [1.24, 1.42, 1.58][level - 1];
  const conc = A.concrete('#d3d2c8', 0.34, 0.24);
  const n = S < 4 ? 10 : 20; const [a, b] = [0.44, 4.5];
  const face = (l) => 1.36 + 0.34 * ((l - 2.47) / 2.03) ** 2; // arco: el centro retrocede hacia el embalse
  const Lp = (i) => a + ((b - a) * i) / n;
  m.mass(0.9, 1.5, a, b, 0, H);
  const gates = [0.86, 1.18, 1.5]; // aliviaderos
  const wall = m.mat('#d3d2c8', (q) => { conc.fn(q); const g = gates.findIndex((l) => abs(q.a - l) < 0.12); if (g >= 0 && q.b > 0.02 && q.b < H - 0.2) { const x = noise(q.a * 60, q.b * 5 + g, 6); q.r = ramp7('#bfe3f4'); q.s = 0; q.t = look.snow > 0.55 ? 3.7 : (night ? 2 : 3.6) + (x > 0.56 ? 1.6 : x < 0.36 ? -0.8 : 0); if (c.quiet) { q.r = ramp7('#8f9aa6'); q.t = undefined; q.s = -0.6; } return; } if (fr(q.a / 0.41) < 0.02) q.s -= 1; if (q.b > H - 0.06) q.s += 0.7; const w = noise(q.a * 8, q.b * 0.9, 11); if (w > 0.64 && q.b < H - 0.16) q.s -= 0.8; });
  m.group(() => { for (let i = 0; i < n; i++) { const [l0, l1] = [Lp(i), Lp(i + 1)]; const [f0, f1] = [face(l0), face(l1)]; m.poly([[f0 + 0.24, l0, 0], [f1 + 0.24, l1, 0], [f1, l1, H], [f0, l0, H]], wall, [[l0, 0], [l1, 0], [l1, H], [l0, H]]); m.poly([[f0 - 0.2, l0, H], [f0, l0, H], [f1, l1, H], [f1 - 0.2, l1, H]], m.mat('#aeb5bd', (q) => { if (abs(q.a) < 0.006) q.s = 1; }), [[-0.1, l0], [0.1, l0], [0.1, l1], [-0.1, l1]], [0, 0, 1]); } });
  for (let i = 0; i < n; i += 2) { const [l0, l1] = [Lp(i), Lp(min(n, i + 2))]; for (const d of [-0.005, -0.195]) A.rail([face(l0) + d, l0], [face(l1) + d, l1], H, 0.09, 'wood', '#f4f7f9'); }
  // embalse y laderas
  const W = [[0.05, a - 0.1], ...Array.from({ length: n + 1 }, (_, i) => [face(Lp(i)) - 0.19, Lp(i)]), [0.05, b + 0.1]];
  m.slab(W, H - 0.3, H - 0.1, P.waterMat('#2f7fb0', -0.3));
  const rk = m.mat('#a39c90', (q) => { const w = noise(q.a * 16, q.b * 7, 4) * 0.6 + noise(q.a * 34, q.b * 20, 5) * 0.4; q.s = w > 0.58 ? 0.8 : w < 0.4 ? -0.9 : 0; if (fr((q.b + 0.03 * sin(q.a * 9) + 0.03 * noise(q.a * 5, q.b, 8)) / 0.12) < 0.14) q.s -= 0.9; }, { edge: 0.8 });
  const hill = (l0, l1, steps) => steps.forEach(([ff, h0, h1, in0, in1]) => { const k = 7; const Pn = [[0.05, l0 + in0]]; for (let i = 0; i <= k; i++) Pn.push([ff + (hash(i, 3, ff * 10) - 0.5) * 0.16, l0 + in0 + ((l1 - in1 - l0 - in0) * i) / k]); Pn.push([0.05, l1 - in1]); m.slab(Pn, h0, h1, rk, Q.turf); });
  hill(4.34, 4.92, [[2.1, 0, 0.5, 0, 0], [1.8, 0.5, H * 0.8, 0.02, 0.04], [1.5, H * 0.8, H + 0.14, 0.04, 0.08]]); hill(0.06, 0.52, [[2.0, 0, 0.5, 0, 0], [1.72, 0.5, H * 0.8, 0.02, 0.02], [1.46, H * 0.8, H + 0.14, 0.02, 0.04]]);
  m.at([0, 0, H + 0.14], () => { for (const [f, l, k] of [[0.3, 4.6, 0.8], [0.7, 4.7, 0.7], [1.12, 4.62, 0.8], [0.3, 0.26, 0.8], [0.74, 0.3, 0.7], [1.14, 0.26, 0.75]]) A.tree(f, l, k, 'pine'); }); m.at([0, 0, 0.5], () => A.tree(1.94, 4.66, 0.7, 'pine'));
  // compuertas con su torre
  for (const l of gates) { const f = face(l); for (const s of [-0.15, 0.15]) m.box(f - 0.22, f + 0.03, l + s - 0.025, l + s + 0.025, H - 0.24, H + 0.3, conc); m.box(f - 0.03, f + 0.01, l - 0.125, l + 0.125, H - 0.2 + (c.quiet ? 0 : 0.1), H + 0.06, m.mat('#d9592c', (q) => { q.s = fr(q.b / 0.06) < 0.2 ? -0.9 : 0; })); m.box(f - 0.24, f + 0.05, l - 0.18, l + 0.18, H + 0.3, H + 0.35, m.mat('#f2b32c')); if (!c.quiet) smoke(f + 0.3, l, 0.1, { s: 0.7 }); }
  // espuma al pie de los aliviaderos
  if (!c.quiet && look.snow < 0.56) { const fm = m.mat('#eaf7ff', (q) => { q.s = noise(q.f * 40, q.l * 40, 3) > 0.55 ? 0.6 : -0.5; }, { edge: 0.2, snow: 0 }); for (let i = 0; i < 26; i++) m.ball([1.62 + hash(i, 1, 9) ** 2 * 0.5, 0.74 + hash(i, 2, 9) * 0.86, 0.03 + hash(i, 4, 9) * 0.03], 0.035 + hash(i, 3, 9) * 0.05 * (1 - hash(i, 1, 9) * 0.6), fm, 6); }
  // río encauzado hasta la calle
  const cold = look.snow > 0.55; void cold;
  m.slab([[1.5, 0.62], [4.62, 0.62], [4.62, 1.46], [1.5, 1.74]], 0, 0.02, m.mat('#3f93bf', (q) => { const nn = noise(q.f * 5, q.l * 26, 4); const foam = max(0, 0.5 - (q.f - 1.6) * 0.55); q.r = ramp7(look.snow > 0.55 ? '#a8cfe2' : '#3f93bf'); q.t = (night ? 1.3 : 2.7) + (nn > 0.7 - foam ? (night ? 1.2 : 2) : nn > 0.5 ? 0.6 : 0); }, { snow: 0 }));
  const bank = A.stone('#a8a395', 0.08); for (const [l0, l1, e] of [[0.54, 0.62, 0], [1.46, 1.54, 0.22]]) m.slab([[1.66, l0 + e], [4.62, l0], [4.62, l1], [1.66, l1 + e]], 0, 0.11, bank, m.mat('#d9d5c8')); m.box(4.56, 4.7, 0.5, 1.58, 0, 0.14, A.concrete('#c3c6c6')); A.rail([4.68, 0.5], [4.68, 1.58], 0.14, 0.14, 'wood', '#3f5b78');
  if (S >= 4) for (let i = 0; i < 9; i++) m.ball([2.2 + hash(i, 1, 4) * 2.2, 0.7 + hash(i, 2, 4) * 0.66, 0.02], [0.05, 0.04, 0.035], rk, 5);
  // casa de turbinas al pie, con sus tuberías forzadas
  const G = [1.98, 2.66, 1.96, 4.06]; const hh = 0.6;
  turbineHall(c, G, hh, { wall: A.concrete('#e6e2d4', 0.4, 0.2), glass: '#6fb4d0', frame: '#3f5b78', trim: m.mat('#2f7fb0'), top: A.seam('#3f8f9f', 0.09), rise: 0.16 });
  const np = level + 1; for (let i = 0; i < np; i++) { const l = 2.3 + (i * 1.46) / max(1, np - 1); const f = face(l); m.group(() => { m.tube([f + 0.1, l, H * 0.66], [2.06, l, 0.44], 0.1, 0.1, m.mat('#3f8fc4', (q) => { if (fr(q.b / 0.16) < 0.14) q.s = -0.8; }, { gloss: 0.5 }), 14); m.tube([f + 0.02, l, H * 0.69], [f + 0.12, l, H * 0.65], 0.14, 0.14, conc, 14); }); }
  K.sign('f', G[1] + 0.012, 3.0, hh - 0.06, 0.7, 0.17, 'PRESA', { bg: '#1f4f70', ink: '#dff6ff', glow: true, d: 0.03 });
  A.tree(3.0, 0.3, 0.9, 'round'); A.tree(3.8, 0.28, 1, 'round'); A.hedge(1.9, 4.5, 1.66 + 0.12, 1.84, 0.1); if (lit) m.lamp([2.9, 3, 0.5], 1, 2);
}

// ---- gas ----
function gasPlant(c, level) {
  const { m, A, K, P, Y, Q, lit } = c;
  const H = [0.84, 0.92, 1.0][level - 1]; const l1 = level > 1 ? 2.5 : 2.1;
  const green = m.mat('#3fae6a', null, { gloss: 0.3 }); const white = m.mat('#f4f7f9');
  // nave de turbinas acristalada con cubierta en onda
  const G = [1.1, 2.3, 0.4, l1]; m.mass(...G, 0, H);
  const glass = Q.curtain({ z0: 0, fh: H / 4, cell: 0.13, tint: '#5f9fb8', frame: '#f4f7f9', band: 0.03, share: 0.55, hall: true });
  const clad = Y.cladding('#eef3f4', { band: [H - 0.16, H - 0.06], bandColor: '#3fae6a', rib: 0.06 });
  m.box(...G, 0, H, clad, { f: glass, l: m.mat(glass.r, (q) => { if (q.b < H * 0.28) { q.r = clad.r; clad.fn(q); return; } glass.fn(q); }, { pane: glass.pane, gloss: 0.3 }) });
  P.barrel(G[0], G[1], G[2], G[3], H, 0.24, 'l', A.seam('#dfe7ea', 0.09), glass, green, 0.08); for (const l of [0.9, 1.4, 1.9]) K.vent(1.7, l, H + 0.2, 1.3);
  K.sign('f', 2.315, (G[2] + l1) / 2, 0.44, 0.8, 0.16, 'GAS', { bg: '#1f5a3a', ink: '#d6ffe4', glow: true, d: 0.03 });
  // calderas de recuperación con sus chimeneas
  for (let i = 0; i < (level > 2 ? 3 : 2); i++) { const l = 0.72 + i * 0.68; m.mass(0.34, 1.02, l - 0.24, l + 0.24, 0, 1.0); m.box(0.56, 1.1, l - 0.24, l + 0.24, 0, 1.0, Y.cladding('#9fb0be', { rib: 0.07, band: [0.8, 0.88], bandColor: '#3fae6a' })); m.box(0.53, 1.1, l - 0.27, l + 0.27, 1.0, 1.04, white); A.rail([0.56, l + 0.27], [1.1, l + 0.27], 1.04, 0.09, 'wood', '#f2c230'); P.stack(0.4, l, [1.7, 1.84, 2.0][level - 1], 0.11, 'steel', { decks: [0.64], color: '#dfe5ea', puff: { s: 0.8 } }); }
  // esferas de gas y puente de tuberías
  P.sphere(1.0, 3.3, 0.42, '#f4f7f9', '#3fae6a'); P.sphere(1.1, 4.34, 0.42, '#f4f7f9', '#3fae6a'); if (level > 1) P.sphere(2.16, 3.96, level > 2 ? 0.46 : 0.38, '#f4f7f9', '#f2b32c');
  for (const l of [3.3, 4.34]) m.box(0.5, 1.6, l - 0.5, l + 0.5, 0, 0.03, A.concrete('#b9bec0'));
  P.pipeRack([1.64, l1 + 0.02], [1.64, 4.6], 0.46, ['#f2b32c', '#f2b32c', '#3f8fc4', '#d9402f'], 0.03); P.pipe([[1.3, 3.3, 0.14], [1.64, 3.3, 0.14], [1.64, 3.3, 0.46]], 0.03, '#f2b32c'); P.valve(1.46, 3.3, 0.17); P.pipe([[2.3, 1.0, 0.16], [2.62, 1.0, 0.16], [2.62, 1.7, 0.16], [2.3, 1.7, 0.16]], 0.045, '#3f8fc4');
  for (const [f, l] of level > 1 ? [[2.66, 0.5], [2.98, 0.5]] : [[2.66, 0.5]]) P.bullet(f, l + 0.3, 0, 0.11, 0.7, '#f4f7f9', 'l', '#3fae6a');
  // antorcha
  m.tube([0.36, 4.7, 0], [0.36, 4.7, 1.9], 0.03, 0.022, P.steel, 7); for (const t of [0.4, 2.4, 4.4]) P.wire([0.36, 4.7, 1.5], [0.36 + cos(t) * 0.3, 4.66 + sin(t) * 0.2, 0.02], 0); if (!c.quiet) { m.ball([0.36, 4.7, 1.98], [0.05, 0.05, 0.1], m.mat('#ff9a2c', (q) => { q.t = 4; q.e = 6; }), 6); m.ball([0.36, 4.7, 2.03], [0.028, 0.028, 0.07], m.mat('#ffe07a', (q) => { q.t = 5; q.e = 6; }), 5); if (lit) m.lamp([0.36, 4.7, 1.9], 0.8, 2); }
}

// ---------------------------------------------------------------------------
// Baterías de la red
// ---------------------------------------------------------------------------
export function renderBattery(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderBattery({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 2, top: [[21, 21, 24], [14, 16, 26], [20, 24, 30]][kind][level - 1], walk: 0.2 });
  const { m, A, K, P, Y, fl, tiles, lit, person, quiet } = c;
  const accent = ['#22b563', '#2f8fe0', '#8a5ae0'][kind];
  fl(0.12, 1.8, 0.12, 1.88, tiles('#c9ced6', 0.24, 0.24, { vary: 0.3, k: 0.9 })); fl(1.3, 1.37, 0.2, 1.8, (f, l, x, y) => (c.snowAt(x, y, 0.6) ? null : fr(l / 0.1) < 0.2 ? [89, 97, 110, 255] : [150, 158, 170, 255]));
  const on = ramp7('#4dffa0'); const off = ramp7('#3a4452'); const day = ramp7('#36d07a');
  const gauge = (q, t, n = 6, full = 0.84) => { const k = floor(t * n); const e = fr(t * n); if (e < 0.18) { q.r = off; return; } if (quiet || (k + 0.5) / n > full) { q.r = off; q.s = -0.4; } else { q.r = lit ? on : day; q.s = 0.8; if (lit) q.e = 5.4; } };
  if (kind === 0) {
    const cab = (f, l, h, i) => {
      const [w, d] = [0.15, 0.14];
      m.mass(f - d, f + d, l - w, l + w, 0, h); m.box(f - d - 0.015, f + d + 0.015, l - w - 0.015, l + w + 0.015, 0, 0.05, m.mat('#5b6675'));
      m.box(f - d, f + d, l - w, l + w, 0.05, h, m.mat('#f2f6f8', (q) => { q.s = fr(q.a / 0.07) < 0.06 ? -0.5 : 0.1; if (q.b > h - 0.07) q.r = ramp7(accent); }), { f: m.mat('#f2f6f8', (q) => { const x = (q.a - l) / w; const z = (q.b - 0.05) / (h - 0.05); if (z > 0.89) { q.r = ramp7(accent); return; } if (abs(x) > 0.9 || z < 0.04) { q.s = -0.9; return; } if (x < -0.42 && x > -0.74 && z > 0.14 && z < 0.82) { gauge(q, (z - 0.14) / 0.68, 7, 0.7 + hash(i, 2, 5) * 0.3); return; } if (x > -0.28 && x < 0.76) { if (z < 0.34 && z > 0.1) { q.r = ramp7('#7b8796'); q.s = fr(q.b / 0.03) < 0.4 ? -1 : 0.5; } else if (z > 0.52 && z < 0.72) { const [u, v] = [(x - 0.24) / 0.3, (z - 0.62) / 0.1]; if (abs(u - v * 0.35) < 0.24 + (v > 0 ? -v : v) * 0.1 || (abs(v) < 0.16 && abs(u) < 0.6)) q.r = ramp7('#f2b32c'); } } }) });
      m.box(f - d - 0.012, f + d + 0.012, l - w - 0.012, l + w + 0.012, h, h + 0.022, m.mat('#dfe5ea')); K.hvac(f, l, h + 0.02, 1, 'l', 0.62);
    };
    const n = level + 2 > 4 ? 4 : level + 2; for (let i = 0; i < n; i++) { const l = 0.36 + i * 0.36; cab(0.42, l, 0.9, i); cab(0.94, l, 0.62, i + 5); }
    for (let i = 0; i < n; i++) P.pipe([[0.58, 0.36 + i * 0.36, 0.56], [0.8, 0.36 + i * 0.36, 0.56]], 0.018, accent, { flange: false });
    if (level > 2) { const [f, l] = [1.42, 0.36]; m.box(f - 0.05, f + 0.05, l - 0.13, l + 0.13, 0, 1.14, m.mat('#22304a'), { f: m.mat('#22304a', (q) => { const [x, z] = [(q.a - l) / 0.13, q.b]; if (abs(x) < 0.66 && z > 0.16 && z < 0.96) gauge(q, (z - 0.16) / 0.8, 8, 0.8); else if (abs(x) < 0.3 && z > 0.96 && z < 1.03) q.r = ramp7('#dfe5ea'); }) }); if (lit) m.lamp([f + 0.1, l, 0.6], 0.8, 2); }
  } else if (kind === 1) {
    const box = (f, z, col, L = 1.3) => { const [l0, l1] = [0.24, 0.24 + L]; const q0 = ramp7(col); m.mass(f - 0.2, f + 0.2, l0, l1, z, z + 0.44); for (const x of [l0 + 0.06, l1 - 0.06]) if (!z) m.box(f - 0.2, f + 0.2, x - 0.04, x + 0.04, 0, 0.05, A.concrete('#b9bec0'));
      const rib = (q) => { q.s = fr(q.a / 0.05) < 0.4 ? -0.7 : 0.3; }; m.box(f - 0.2, f + 0.2, l0, l1, z + 0.05, z + 0.46, m.mat(col, rib), { f: m.mat(q0, (q) => { const t = (q.a - l0) / L; const v = (q.b - z - 0.05) / 0.41; if (v < 0.06 || v > 0.94 || t < 0.015 || t > 0.985) { q.s = 0.9; return; } const k = fr(t * 4); if (v > 0.2 && v < 0.8 && t < 0.75 && k > 0.14 && k < 0.86) { q.r = ramp7('#39455a'); q.s = fr(q.b / 0.032) < 0.36 ? -1 : 0.6; return; } if (t > 0.8 && t < 0.95 && v > 0.3 && v < 0.7) { gauge(q, (t - 0.8) / 0.15, 5, 0.86); return; } rib(q); }), l: m.mat(q0, (q) => { const t = (q.a - f) / 0.2; const v = (q.b - z - 0.05) / 0.41; if (abs(t) > 0.94 || v < 0.06 || v > 0.94 || abs(t) < 0.03) { q.s = -0.9; return; } for (const x of [-0.5, 0.5]) { const d = hypot((t - x) / 0.3, (v - 0.5) / 0.26); if (d < 1) { q.r = ramp7('#2b3340'); q.s = d > 0.86 ? 2 : fr(Math.atan2(v - 0.5, t - x) * 0.8) < 0.4 ? 1 : -0.6; return; } } q.s = 0.1; }), top: m.mat(q0, (q) => { q.s = 0.5; }) });
      return z + 0.46; };
    const t = box(0.4, 0, '#2f6fd0'); const t2 = box(0.96, 0, '#3f8fe0'); const roof = (f, z) => { for (let i = 0; i < 3; i++) K.hvac(f, 0.5 + i * 0.4, z, 1, 'l', 0.9); };
    if (level > 1) roof(0.96, t2); if (level > 2) { roof(0.4, box(0.4, 0.46, '#f2f6f8')); } else roof(0.4, t);
    P.pipe([[0.62, 1.64, 0.3], [0.74, 1.64, 0.3]], 0.02, '#f2812c', { flange: false }); m.box(0.3, 1.1, 1.6, 1.7, 0, 0.34, m.mat('#e6ebee', (q) => { if (q.ny > 0.5) { const t = fr((q.a - 0.3) / 0.2); if (t < 0.07) q.s = -1; else if (q.b > 0.22 && q.b < 0.29 && t > 0.2 && t < 0.5) { q.r = ramp7(lit ? '#5affa0' : '#36d07a'); if (lit) q.e = 5; } else if (q.b > 0.05 && q.b < 0.16 && t > 0.24 && t < 0.86) { q.r = ramp7('#8d99a6'); q.s = fr(q.b / 0.03) < 0.4 ? -1 : 0.4; } } })); if (level > 2) { A.rail([0.62, 0.24], [0.62, 1.54], 0.46, 0.1, 'wood', '#f2c230'); P.ladder(0.62, 1.44, 0, 0.5); }
  } else {
    const cols = ['#f2962c', '#8a5ae0']; const H = [0.74, 0.9, 1.06][level - 1];
    const tank = (f, l, r, h, col) => { const a = P.ang(f, l); m.mass(f - r * 0.8, f + r * 0.8, l - r * 0.8, l + r * 0.8, 0, h); m.tube([f, l, 0], [f, l, 0.05], r * 1.12, r * 1.1, A.concrete('#b9bec0'), 20); const body = m.mat('#eef2f5', (q) => { const x = a(q); const t = (q.z - 0.05) / (h - 0.05); const d = abs(x - 0.1) * 2 * PI * r; if (d < 0.04 && t > 0.1 && t < 0.9) { if (d > 0.028) { q.r = ramp7('#5b6675'); return; } if (t < (quiet ? 0.2 : 0.74)) { q.r = ramp7(col); q.s = 1; if (lit) q.e = 5.4; } else { q.r = ramp7('#39455a'); } return; } if (t > 0.34 && t < 0.72) { q.r = ramp7(col); if (t < 0.36 || t > 0.7) q.s = 0.9; } else if (fr(q.z / 0.2) < 0.06) q.s = -0.7; }, { gloss: 0.6 }); m.tube([f, l, 0.05], [f, l, h], r, r, body, 22); m.ball([f, l, h], [r, r, r * 0.42], m.mat(col, (q) => { q.s = fr(a(q) * 10) < 0.08 ? -0.8 : 0; }, { gloss: 0.6 }), 10, [0, PI / 2]); m.tube([f, l, h + r * 0.38], [f, l, h + r * 0.5], 0.03, 0.03, P.dark, 8); P.ringRail(f, l, h + 0.01, r + 0.02, 0.07, '#f2c230', 0); };
    const T = [[0.44, 0.44, 0], [0.44, 1.32, 1], [0.96, 0.44, 0], [0.96, 1.32, 1], [0.44, 0.88, 0]]; T.slice(0, [2, 4, 4][level - 1]).forEach(([f, l, k], i) => tank(f, l, 0.22, i < 2 ? H : H * 0.8, cols[k]));
    const cf = [0.5, 0.7, 0.7][level - 1]; m.box(cf - 0.2, cf + 0.2, 0.74, 1.02, 0.04, 0.5, m.mat('#39455a', (q) => { q.s = fr(q.a / 0.035) < 0.4 ? -0.9 : 0.7; if (q.b > 0.4) { q.r = ramp7('#dfe5ea'); q.s = 0; } if (lit && q.nx > 0.5 && q.b < 0.38 && fr(q.a / 0.07) < 0.3) { q.r = ramp7('#7fe8ff'); q.e = 5; } }));
    for (const [l, k] of [[0.62, 0], [1.14, 1]]) P.pipe([[cf + 0.1, l + (k ? 0 : 0), 0.14], [cf + 0.1, k ? 1.0 : 0.76, 0.14]], 0.028, cols[k]); P.pipe([[1.24, 0.5, 0.1], [1.24, 1.3, 0.1]], 0.026, '#c3ced6');
    if (level > 2) { m.tube([0.7, 0.88, 0.5], [0.7, 0.88, 1.24], 0.1, 0.1, m.mat('#bfe6f4', (q) => { const t = (q.z - 0.5) / 0.74; const w = fr(P.ang(0.7, 0.88)(q) + t * 2); q.r = ramp7(w < 0.5 ? cols[0] : cols[1]); if (lit) q.e = 5; q.s = 0.5; }, { gloss: 0.9 }), 16); m.ball([0.7, 0.88, 1.24], [0.1, 0.1, 0.07], m.mat('#dfe5ea', null, { gloss: 0.8 }), 8, [0, PI / 2]); }
  }
  Y.transformer(1.52, 1.5, 0.72);
  c.gateF = 1.78; c.gaps = [[0.78, 1.22]]; for (const [p, q] of [[[1.78, 0.08], [1.78, 1.92]], [[0.08, 1.92], [1.78, 1.92]]]) Y.yardFence(p, q, 0.24);
  if (o.closed) P.beam([1.78, 0.78, 0.12], [1.78, 1.22, 0.12], 0.02, 0.04, P.red); if (lit) { m.lamp([1.5, 0.9, 0.6], 0.9, 1.6); }
  dressLot(c, { floods: [[1.66, 0.18, 0.9, -0.6, 0.3]], trees: [[1.66, 0.3, 0.1, 'bush'], [1.66, 0.52, 0.09, 'bush'], [1.64, 1.8, 0.09, 'bush']], flowers: [[1.7, 1.76, 0.2, 0.74]], signs: [[1.81, 0.44]] });
  person(1.62, 1.0, { seed: 4, shirt: '#f0812c', hat: '#f6c62c', vest: true });
  c.door = [1.7, 1.0];
  const r = c.finish(8);
  if (o.damage) { const k = (o.damage >= 2 ? 11 : 6) * S; scorch(r, c, [[1.0, 0.9, 0.4], [1.1, 0.9, 0.3], [0.96, 1.2, 0.5]][kind], k, k); }
  return r;
}

// ---------------------------------------------------------------------------
// Pararrayos
// ---------------------------------------------------------------------------
export function renderRod(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderRod({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 1, top: [34, 44, 54][level - 1], walk: 0 });
  const { m, A, P, fl, lit, tiles } = c;
  const mid = 0.46; const H = [1.74, 2.18, 2.62][level - 1];
  const copper = m.mat('#d07a42', null, { gloss: 0.8 }); const pat = m.mat('#6fc0a4', null, { gloss: 0.5 }); const brass = m.mat('#f0c050', null, { gloss: 0.9 });
  const pave = tiles('#cfcabd', 0.14, 0.14, { bond: 0.5, vary: 0.5 });
  fl(0.06, 0.88, 0.06, 0.88, (f, l, x, y) => (hypot(f - mid, l - mid) < 0.37 ? pave(f, l, x, y) : hypot(f - mid, l - mid) < 0.4 ? [150, 140, 120, 255] : null)); fl(0.82, 1, 0.38, 0.56, pave);
  const needle = (f, l, z, h, mt = copper, r = 0.016) => { m.tube([f, l, z], [f, l, z + h], r, 0.003, mt, 6, false); };
  const stakes = [[0.18, 0.2], [0.2, 0.78], [0.78, 0.2]];
  for (const [f, l] of stakes) { m.tube([f, l, 0], [f, l, 0.1], 0.014, 0.014, copper, 5); m.ball([f, l, 0.11], 0.018, brass, 5); m.path([[mid, mid, 0.06], [f + (mid - f) * 0.3, l + (mid - l) * 0.3, 0.02], [f, l, 0.05]], 0.008, copper, 4); }
  if (kind === 0) {
    const st = A.stone('#d9cfba', 0.08, '#b9ae98');
    m.tube([mid, mid, 0], [mid, mid, 0.08], 0.28, 0.28, st, 8); m.tube([mid, mid, 0.08], [mid, mid, 0.15], 0.22, 0.22, st, 8); m.tube([mid, mid, 0.15], [mid, mid, 0.42], 0.15, 0.12, st, 8); m.tube([mid, mid, 0.42], [mid, mid, 0.47], 0.17, 0.17, m.mat('#efe6d2'), 8);
    m.box(mid + 0.13, mid + 0.15, mid - 0.06, mid + 0.06, 0.2, 0.34, copper, { f: m.mat('#d07a42', (q) => { const [x, z] = [(q.a - mid) / 0.06, (q.b - 0.27) / 0.07]; if (abs(x) > 0.84 || abs(z) > 0.84) q.s = 1; else if (abs(x - z * 0.3) < 0.2 || (abs(z) < 0.16 && abs(x) < 0.55)) { q.r = brass.r; q.s = 1; } else q.s = -1; }) });
    const top = H - 0.34; P.rev(mid, mid, [[0.47, 0.06], [0.6, 0.048], [0.47 + (top - 0.47) * 0.5, 0.036], [top, 0.024]], m.mat('#e6ebf0', (q) => { const t = fr((q.z - 0.47) / 0.3); if (t < 0.18) { q.r = copper.r; q.s = t < 0.04 || t > 0.14 ? -0.6 : 0.5; } }, { gloss: 0.8 }), 12);
    m.ball([mid, mid, top + 0.03], 0.062, copper, 10); needle(mid, mid, top + 0.07, 0.28, brass, 0.02);
    const n = [0, 4, 8][level - 1]; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI + 0.4; const r = i % 2 && level > 2 ? 0.11 : 0.16; m.path([[mid, mid, top - 0.04], [mid + cos(t) * r * 0.7, mid + sin(t) * r * 0.7, top - 0.05], [mid + cos(t) * r, mid + sin(t) * r, top + 0.02]], 0.01, copper, 5); needle(mid + cos(t) * r, mid + sin(t) * r, top + 0.02, 0.15, brass, 0.011); }
    if (level > 2) { m.tube([mid, mid, top * 0.62], [mid, mid, top * 0.62 + 0.05], 0.1, 0.1, pat, 16); m.ball([mid, mid, top * 0.62 + 0.05], [0.1, 0.1, 0.05], pat, 8, [0, PI / 2]); }
    if (lit) { for (const t of [0.4, 2.0]) { m.ball([mid + cos(t) * 0.24, mid + sin(t) * 0.24, 0.1], 0.02, m.mat('#ffe9a8', (q) => { q.e = 6; }), 5); } m.lamp([mid + 0.2, mid + 0.12, 0.3], 0.6, 2.2); m.ball([mid, mid, top + 0.37], 0.026, P.red, 6); m.lamp([mid + 0.16, mid + 0.16, top - 0.1], 0.5, 2.2); }
  } else if (kind === 1) {
    const h = H - 0.24; const n = c.S < 4 ? 4 : 6; const R = (t) => 0.17 * (1 - t) + 0.035; const e = P.thin(0.012); const bands = [ramp7('#e0452f'), ramp7('#f4f7f9')]; const pm = m.mat('#e0452f', (q) => { q.r = bands[floor((q.z / h) * 5) % 2]; if (q.f + q.l < mid * 2 - 0.01) q.s = -1.7; }, { gloss: 0.3 });
    const p = (i, t) => { const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; return [mid + a * R(t), mid + b * R(t), 0.04 + (h - 0.04) * t]; };
    for (let i = 0; i < 4; i++) { const q = p(i, 0); m.box(q[0] - 0.045, q[0] + 0.045, q[1] - 0.045, q[1] + 0.045, 0, 0.06, A.concrete('#c3c6c6')); }
    m.group(() => { for (let j = 0; j < n; j++) { const [s, t] = [j / n, (j + 1) / n]; for (let i = 0; i < 4; i++) { m.tube(p(i, s), p(i, t), e * 1.25, e * 1.2, pm, 5, false); m.tube(p(i, s), p(i + 1, t), e * 0.6, e * 0.6, pm, 3, false); m.tube(p(i + 1, s), p(i, t), e * 0.6, e * 0.6, pm, 3, false); m.tube(p(i, t), p(i + 1, t), e * 0.7, e * 0.7, pm, 3, false); } } });
    P.ladder(mid + 0.05, mid, 0.1, h * 0.9, [1, 0]); m.tube([mid, mid, h], [mid, mid, h + 0.03], 0.09, 0.09, P.dark, 12); P.ringRail(mid, mid, h + 0.03, 0.1, 0.06, '#f4f7f9', 0); needle(mid, mid, h + 0.03, 0.21, copper, 0.018);
    if (level > 1) for (const s of [-1, 1]) { m.path([[mid, mid, h - 0.1], [mid, mid + s * 0.16, h - 0.08]], 0.011, P.steel, 4); needle(mid, mid + s * 0.16, h - 0.08, 0.18); } if (level > 2) { for (const s of [-1, 1]) { m.path([[mid, mid, h - 0.24], [mid + s * 0.18, mid, h - 0.22]], 0.011, P.steel, 4); needle(mid + s * 0.18, mid, h - 0.22, 0.18); } m.ball([mid, mid, h + 0.1], 0.05, pat, 8); }
    for (const [f, l] of stakes) P.wire([mid, mid, h * 0.72], [f, l, 0.05], 0.02, 0.005); if (lit) for (const z of [0.5, 0.98]) m.ball([mid + R(z) + 0.02, mid + R(z) + 0.02, h * z], 0.024, P.red, 5);
  } else {
    m.tube([mid, mid, 0], [mid, mid, 0.06], 0.28, 0.28, m.mat('#39455a'), 6); m.tube([mid, mid, 0.06], [mid, mid, 0.14], 0.22, 0.17, m.mat('#4a5a74', (q) => { if (lit && q.z > 0.09 && q.z < 0.12) { q.r = ramp7('#7fe8ff'); q.e = 6; } }), 6);
    const gem = (f, l, z, h, r, tilt = [0, 0]) => { const nn = 6; const P0 = (k, rr, zz) => { const t = (k / nn) * 2 * PI + 0.3; return [f + cos(t) * rr + tilt[0] * zz, l + sin(t) * rr + tilt[1] * zz, z + zz]; }; const cm = m.mat('#4fc3e6', (q) => { const k = fr(q.b * 3.2 + q.a * 1.4); q.s = k < 0.14 ? 1.5 : k > 0.7 ? -0.3 : 0.2; if (abs(q.a) < 0.1) q.s += 1; if (lit) { q.r = ramp7('#6fe6ff'); q.e = 4 + (k < 0.14 ? 2 : abs(q.a) < 0.1 ? 1 : 0); } }, { gloss: 1, edge: 1.2 }); const prof = [[0, r * 0.72], [h * 0.3, r], [h * 0.76, r * 0.66], [h, 0.004]]; for (let j = 1; j < prof.length; j++) for (let k = 0; k < nn; k++) m.poly([P0(k, prof[j - 1][1], prof[j - 1][0]), P0(k + 1, prof[j - 1][1], prof[j - 1][0]), P0(k + 1, prof[j][1], prof[j][0]), P0(k, prof[j][1], prof[j][0])], cm, [[-1, prof[j - 1][0]], [1, prof[j - 1][0]], [1, prof[j][0]], [-1, prof[j][0]]]); };
    gem(mid, mid, 0.12, H - 0.2, 0.125); const sm = [[0.16, 0.1, 0.5], [0.06, 0.19, 0.38], [-0.14, 0.14, 0.56], [0.17, -0.1, 0.42], [-0.04, -0.18, 0.46]].slice(0, level + 2); for (const [df, dl, h] of sm) gem(mid + df, mid + dl, 0.05, h * (0.8 + level * 0.14), 0.05, [df * 0.35, dl * 0.35]);
    for (const k of [0.34, 0.58, 0.76].slice(0, level)) { const z = 0.12 + (H - 0.2) * k; const r = k < 0.4 ? 0.14 : k < 0.6 ? 0.115 : 0.1; m.tube([mid, mid, z - 0.02], [mid, mid, z + 0.02], r, r, m.mat('#f0c050', null, { gloss: 0.9 }), 6); } needle(mid, mid, H - 0.14, 0.14, brass, 0.012);
    if (lit) { m.lamp([mid + 0.24, mid + 0.24, 0.5], 0.9, 2.4, 0.5); }
  }
  // armario con el contador de rayos
  m.box(0.3, 0.38, 0.84, 0.96, 0, 0.21, m.mat('#e6ebee'), { f: m.mat('#e6ebee', (q) => { if (abs(q.a - 0.9) < 0.034 && q.b > 0.12 && q.b < 0.17) { q.r = ramp7(lit ? '#5affa0' : '#3f5b4a'); if (lit) q.e = 6; } else if (abs(q.a - 0.9) > 0.05 || q.b < 0.03) q.s = -0.7; else if (q.b < 0.1 && q.b > 0.05 && abs(q.a - 0.9) < 0.02) q.r = ramp7('#f2c230'); }) }); m.box(0.285, 0.395, 0.825, 0.975, 0.21, 0.23, m.mat('#8d99a6'));
  dressLot(c, { floods: [[0.86, 0.12, 0.5, -0.5, 0.4]], trees: [[0.12, 0.5, 0.08, 'bush'], [0.5, 0.1, 0.08, 'bush'], [0.84, 0.2, 0.07, 'bush']], flowers: [[0.88, 0.95, 0.06, 0.34], [0.88, 0.95, 0.6, 0.94]], signs: [[0.92, 0.2]] });
  c.door = [0.9, 0.47];
  const r = c.finish(8);
  if ((o.damage || 0) >= 2) { const [x, y] = c.at(mid, mid, H * 0.56); snap(r, round(x * S), round(y * S), (c.lot + kind) % 2 ? 1 : -1, [2.3, 1.7, 2.7][kind]); scorch(r, c, [mid, mid, H * 0.5], 5 * S, 9 * S); }
  return r;
}

/** Vuelve a componer suelo y cuerpo tras tocar los píxeles. */
function recompose(r) { const comp = new PixelCanvas(r.W, r.H, r.ox, r.oy, r.S); comp.draw(r.ground); comp.draw(r.body); r.comp = comp; }

/** Parte el mástil por la altura `y`: lo de arriba queda colgando hacia un lado. */
function snap(r, x, y, side, turn) {
  const { pw, ph, data } = r.body;
  const top = [];
  for (let j = 0; j < y; j++) for (let i = 0; i < pw; i++) { const k = (j * pw + i) * 4; if (!data[k + 3]) continue; top.push([i - x, j - y, data.slice(k, k + 4)]); data[k + 3] = 0; }
  const [cs, sn] = [cos(turn), sin(turn) * side];
  const put = (i, j, px) => { if (i >= 0 && j >= 0 && i < pw && j < ph) data.set(px, (j * pw + i) * 4); };
  for (const [i, j, px] of top) { const [u, v] = [x + i * cs - j * sn, y + i * sn + j * cs]; put(round(u), round(v), px); put(round(u + 0.5), round(v), px); } // dos medios pasos, para no dejar huecos
  recompose(r);
}
/** Chamusca un óvalo alrededor de un punto: hollín en el centro, manchas en el borde y algún rescoldo. */
function scorch(r, c, [f, l, z], rx, ry) {
  const { pw, ph, data } = r.body; const [x, y] = c.at(f, l, z).map((v) => round(v * r.S));
  for (let j = max(0, floor(y - ry)); j < min(ph, y + ry); j++) for (let i = max(0, floor(x - rx)); i < min(pw, x + rx); i++) {
    const k = (j * pw + i) * 4; const d = hypot((i - x) / rx, (j - y) / ry) + (hash01(i >> 2, j >> 2, c.seed) - 0.5) * 0.5; if (!data[k + 3] || d > 1) continue;
    const a = d < 0.62 ? 0.72 : 0.42; [38, 34, 40].forEach((q, n) => { data[k + n] += (q - data[k + n]) * a; }); if (d < 0.5 && hash01(i >> 1, j >> 1, c.seed + 1) > 0.97) data.set([255, 138, 60, 255], k);
  }
  recompose(r);
}
