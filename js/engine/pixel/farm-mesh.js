/**
 * GRANJA AGRÍCOLA Y HUERTOS RURALES (6×6)
 *   huerta: granero rojo, casa blanca con porche, túneles, trigo, hortalizas, girasoles y calabazas
 *   frutales y viñedo: bodega de piedra con torre y patio, viñas en espaldera, frutales y cipreses
 *   ganadería mixta: gran establo de cubierta curva, silos azules, prados con vacas y ovejas, y maíz
 * Nivel 1: casa, granero y campos · Nivel 2: silos, segundo tractor y más establo · Nivel 3: invernadero de cristal,
 * bodega con terraza o planta de biogás. El camino central (l 2,95) sale a la calle; si la calle queda al costado,
 * dobla hacia ella (`access`), y sin calle acaba en la valla.
 */

import { noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { createCropKit, cropState } from './crop-kit.js';
import { shrink } from './wreck-art.js';

export { cropState };
export const FARM_LOT_DESIGNS = ['Estanque', 'Colmenas', 'Molino', 'Puesto de venta'];

const { PI, cos, sin, abs, max, min, floor } = Math;
const fr = (v) => v - floor(v);

export function renderFarm(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderFarm({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const way = (o.access || 'f')[0]; // la calle: 'f' delante, 'a' o 'b' al costado, 'n' en ninguna parte
  if (o.shut) o = { ...o, home: 1, closed: false }; // de noche la granja descansa, pero la casa está habitada
  const c = openPlant(o, { w: 6, top: [[20, 20, 20], [22, 22, 24], [24, 24, 24]][kind][level - 1], walk: way === 'f' ? 0.28 : 0 });
  const C = (c.C = createCropKit(c));
  const { m, A, K, fl, lot, quiet, look, person, night } = c;
  // caminos
  fl(0.2, 2.3, 0.2, 5.8, (f, l, x, y) => (noise(f * 5, l * 5, 8) + (f > 2.05 ? (f - 2.05) * 2.4 : 0) + (f < 0.34 || l < 0.34 || l > 5.66 ? 0.3 : 0) > 0.82 ? null : C.dirt(f, l, x, y)));
  fl(2.1, way === 'f' ? 5.72 : 5.84, 2.72, 3.18, C.track(2.95));
  if (way === 'f') fl(5.72, 6, 2.72, 3.18, C.track(2.95));
  else if (way !== 'n') { const [a, b] = way === 'a' ? [0, 3.18] : [2.72, 6]; const t = C.track(5.82); fl(5.6, 5.99, a, b, (f, l, x, y) => t(l, f, x, y)); }

  [vegetables, vineyard, cattle][kind](c, level);

  // esquina de la parcela: f 4,6–5,6; l 0,15–1,25
  if (lot === 0) { // estanque con patos y embarcadero
    const P = (k) => Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * 2 * PI; const r = k * (1 + 0.1 * sin(t * 3 + 1)); return [5.1 + cos(t) * 0.42 * r, 0.72 + sin(t) * 0.48 * r]; });
    m.slab(P(1.12), 0, 0.02, A.stone('#a89a80', 0.06)); m.slab(P(1), 0, 0.024, m.mat('#4a8fb0', (q) => { const n = noise(q.f * 7 + q.l * 3, q.l * 12, 4); q.t = look.snow > 0.55 ? 4.6 + (n > 0.7 ? 0.8 : 0) : night ? 1.4 + (n > 0.72 ? 1 : 0) : n > 0.76 ? 5 : n > 0.54 ? 3.4 : 2.5; if (look.snow > 0.55) q.r = ramp7('#a8cfe2'); }, { snow: 0 }));
    for (const [f, l] of [[4.72, 0.5], [4.7, 0.62], [5.0, 1.18], [5.12, 1.2], [5.46, 0.9]]) for (let i = 0; i < 4; i++) m.tube([f + i * 0.02, l + (i % 2) * 0.03, 0], [f + i * 0.026, l + (i % 2) * 0.03, 0.18 + (i % 3) * 0.05], 0.006, 0.004, m.mat('#6fa04c'), 3, false);
    m.box(5.0, 5.14, 0.9, 1.34, 0.05, 0.07, A.deck('#9a7048')); for (const [f, l] of [[5.02, 0.94], [5.12, 0.94]]) m.tube([f, l, 0], [f, l, 0.13], 0.012, 0.012, A.wood('#6a4a34'), 5);
    if (look.snow < 0.55) for (const [f, l, k] of [[5.16, 0.56, '#f4f1e6'], [5.26, 0.64, '#f4f1e6'], [4.94, 0.6, '#8a6a4a']]) { m.ball([f, l, 0.035], [0.04, 0.028, 0.024], m.mat(k), 5); m.ball([f + 0.034, l, 0.066], 0.017, m.mat(k === '#f4f1e6' ? k : '#2f6b4a'), 5); m.box(f + 0.046, f + 0.062, l - 0.006, l + 0.006, 0.06, 0.066, m.mat('#f2a52c')); }
  } else if (lot === 1) { // colmenas entre flores
    A.flowers(4.66, 5.54, 0.2, 1.2, ['#b79af0', '#ffffff', '#ffd23f', '#f9a8d4'], 120);
    for (const [f, l, k, n] of [[4.84, 0.4, '#f4f1e6', 3], [4.84, 0.72, '#ffd98a', 2], [4.84, 1.04, '#bfe0ea', 3], [5.24, 0.56, '#f4f1e6', 2], [5.24, 0.9, '#f9c0b0', 3]]) { for (let i = 0; i < n; i++) m.box(f - 0.08, f + 0.08, l - 0.08, l + 0.08, 0.05 + i * 0.1, 0.143 + i * 0.1, m.mat(k, (q) => { if (i === 0 && q.nx > 0.5 && abs(q.a - l) < 0.035 && q.b < 0.075) { q.r = ramp7('#2b2030'); } })); m.box(f - 0.094, f + 0.094, l - 0.094, l + 0.094, 0.05 + n * 0.1, 0.07 + n * 0.1, A.metal('#aeb9c4', 0.4)); for (const s of [-0.06, 0.06]) m.box(f - 0.07, f + 0.07, l + s - 0.012, l + s + 0.012, 0, 0.05, A.wood('#7a5638')); }
    person(5.3, 1.24, { seed: 21, shirt: '#f6f8fa', pants: '#f6f8fa', hat: '#f4f1e6' });
  } else if (lot === 2) { // molino de viento con su abrevadero
    C.windpump(5.0, 0.62, 1.25, 0.24); m.tube([5.32, 0.94, 0], [5.32, 0.94, 0.16], 0.18, 0.18, A.planks('#8a5a34', 0.04), 16, true, m.mat('#4a8fb0', (q) => { const d = Math.hypot(q.a, q.b) / 0.18; if (d > 0.86) { q.r = ramp7('#8a5a34'); q.s = 0.6; } else q.t = night ? 1.4 : 2.6 + noise(q.f * 20, q.l * 20, 4) * 2; }, { snow: 0.5 })); m.tube([5.02, 0.66, 0.12], [5.22, 0.86, 0.17], 0.012, 0.012, A.iron, 5); A.bush(4.76, 0.3, 0.12, '#5ca548'); A.bush(5.5, 0.4, 0.1, '#63a24c');
  } else { // puesto de venta a pie de calle
    fl(4.9, 5.7, 0.2, 1.24, C.dirt); K.booth(5.2, 0.7, [['#d9402f', '#6a2f8f', '#3f8f63'][kind], '#f4efe4'], [['fruit', 'greens', 'fruit'], ['fruit', 'bread', 'fruit'], ['cans', 'greens', 'bread']][kind], { W: 0.72 }); K.crate(5.5, 0.28, 0, 0.16, 0.16, 'fruit'); K.crate(5.5, 1.16, 0, 0.16, 0.16, 'greens'); K.easel(5.6, 0.52); person(4.98, 0.72, { seed: 22, shirt: '#d9402f', hat: '#e6cf96' });
  }
  // cerca del frente y árboles de los bordes
  const gate = way === 'f' ? (f, l) => l > 2.66 && l < 3.24 : way === 'n' ? null : () => false;
  if (way === 'f' || way === 'n') C.cerca([[5.68, 0.1], [5.68, 5.9]], ['#f4efe4', '#9a7048', '#9a7048'][kind], gate); else C.cerca([[5.56, 0.1], [5.56, 5.9]], ['#f4efe4', '#9a7048', '#9a7048'][kind], (f, l) => l > 2.66 && l < 3.24);
  C.cerca([[0.12, 5.9], [way === 'b' ? 5.56 : 5.68, 5.9]], ['#f4efe4', '#9a7048', '#9a7048'][kind]);
  const wind = ['tall', 'cypress', 'tall'][kind];
  for (const [f, l] of [[0.22, 0.24], [0.24, 2.2], [1.1, 0.14], [1.9, 0.14], [2.9, 0.12], [3.7, 0.12]]) A.tree(f, l, 0.95, wind);
  if (way === 'f') for (const s of [2.6, 3.3]) { m.box(5.6, 5.72, s - 0.06, s + 0.06, 0, 0.34, A.stone('#b9ab92', 0.07)); m.box(5.58, 5.74, s - 0.08, s + 0.08, 0.34, 0.37, m.mat('#e6dcc4')); if (c.lit) { m.ball([5.66, s, 0.41], 0.035, m.mat(K.GLOW, (q) => { q.e = 6; }), 6); m.lamp([5.72, s, 0.4], 0.8, 1.8); } else m.ball([5.66, s, 0.41], 0.035, m.mat('#e8eef4'), 6); }
  const hay = { hat: '#e6cf96' };
  person(2.2, 2.64, { seed: 3, shirt: '#c8503f', ...hay }); person(1.86, 3.3, { seed: 8, shirt: '#3b6fb5', ...hay }); if (!C.crop.winter) { person(3.3, 1.2, { seed: 11, shirt: '#3f8f63', ...hay }); person(4.3, 4.5, { seed: 14, shirt: '#f2a93a', ...hay }); }
  if (c.look.snow > 0.55 && c.S >= 4) { const w = m.mat('#eef4fa', null, { snow: 0 }); m.ball([2.3, 3.6, 0.08], 0.1, w, 8); m.ball([2.3, 3.6, 0.23], 0.07, w, 8); m.ball([2.3, 3.6, 0.33], 0.048, w, 7); m.tube([2.34, 3.61, 0.33], [2.39, 3.62, 0.33], 0.009, 0.003, m.mat('#f2812c'), 4); }
  void quiet; void fr;
  c.door = [2.1, 2.95];
  return c.finish(12);
}

/** Casa de labranza con porche a la calle. */
function farmhouse(c, f0, f1, l0, l1, { wall, roof, trim = '#ffffff', door = '#3f7f6a', stone = '#b9ab92', H = 0.74, rise = 0.34 }) {
  const { m, A, Q, K } = c;
  const tm = m.mat(trim);
  const fa = (a0, a1, n, skip) => Q.facade(wall, { z0: 0.06, fh: 0.36, rows: 2, a0, a1, n, W: 0.13, H: 0.2, y: 0.08, cols: 2, frame: trim, trim, share: 0.7, skip });
  m.mass(f0, f1, l0, l1, 0, H + rise * 0.5); m.box(f0, f1, l0, l1, 0, H, wall, { f: fa(l0, l1, 4, (k, r) => r === 0 && k === 1), l: fa(f0, f1, 3) });
  m.box(f0 - 0.014, f1 + 0.014, l0 - 0.014, l1 + 0.014, 0, 0.06, A.stone(stone, 0.06));
  A.gable(f0, f1, l0, l1, H, rise, 'l', roof, wall, { edge: tm, e: 0.07, g: 0.06 }); A.win('l', l1, (f0 + f1) / 2, H + 0.06, 0.1, 0.13, { trim: 0.014 });
  A.chimney(f0 + (f1 - f0) * 0.36, l0 + 0.2, H + rise * 0.5, H + rise + 0.2, 0.12, 0.14, A.brick('#a8553c'));
  const d = l0 + ((l1 - l0) * 1.5) / 4; A.door('f', f1, d, 0.07, 0.16, 0.34, { color: door, frame: tm });
  const P = f1 + 0.24; m.box(f1, P, l0 + 0.04, l1 - 0.04, 0, 0.06, A.deck('#a87c50')); for (let i = 0; i < 5; i++) { const l = l0 + 0.08 + (i * (l1 - l0 - 0.16)) / 4; A.post(P - 0.03, l, 0.06, 0.4, 0.014, trim); } A.shed(f1, P + 0.04, l0, l1, 0.5, 0.09, 'f', roof, { edge: tm });
  A.rail([P - 0.03, l0 + 0.08], [P - 0.03, d - 0.14], 0.06, 0.13, 'wood', trim); A.rail([P - 0.03, d + 0.16], [P - 0.03, l1 - 0.08], 0.06, 0.13, 'wood', trim); A.steps(P, d - 0.1, d + 0.12, 0.06, A.stone(stone, 0.05), 2);
  A.flowers(P + 0.03, P + 0.13, l0 + 0.06, d - 0.16, ['#ef4d5a', '#ffffff', '#ffd23f'], 130); A.flowers(P + 0.03, P + 0.13, d + 0.2, l1 - 0.06, ['#8f6fe0', '#f9a8d4', '#ffffff'], 130);
  if (c.lit) m.lamp([P - 0.1, d, 0.34], 0.8, 2); void K;
}

/** Túnel de plástico con sus arcos, abierto por la cabecera. */
function tunnel(c, f0, f1, l, r) {
  const { m, A, lit, night } = c;
  const skin = m.mat('#eaf2f0', (q) => { if (fr(q.a / 0.2) < 0.09) { q.r = ramp7('#a8b8b4'); return; } if (lit) { q.r = ramp7('#f4e6b0'); q.e = 2.9; } else q.s = noise(q.a * 6, q.b * 9, 3) > 0.66 ? -0.5 : 0.1; if (c.o.wear >= 50 && noise(q.a * 5, q.b * 7, 9) > 0.68) q.r = ramp7('#8fae72'); }, { gloss: 0.4 });
  const face = m.mat('#cfe2d4', (q) => { const x = abs(q.a - l) / r; if (x < 0.34 && q.b < r * 0.8) { q.r = ramp7('#4f8a4a'); q.t = night ? 1.2 : 1.8 + noise(q.a * 40, q.b * 40, 4) * 2.4; return; } if (x < 0.4 && q.b < r * 0.86) q.r = ramp7('#a8b8b4'); });
  c.P.barrel(f0, f1, l - r, l + r, 0, r * 0.95, 'f', skin, face, A.metal('#a8b8b4', 0.4), 0.01);
}

// ---- huerta ----
function vegetables(c, level) {
  const { m, A, K, Q, P, Y, C, truck, lit } = c;
  // granero rojo, silo y casa blanca
  const l1 = level > 1 ? 1.94 : 1.66;
  C.barn(0.42, level > 1 ? 1.78 : 1.5, 0.5, l1, 0.6, 0.56, { open: !c.quiet, cupola: level > 1 ? 2 : 1 });
  P.silo(0.86, l1 + 0.3, 0.24, 1.08, { color: '#d3dae0', band: '#b3352c', rise: 0.16 }); if (level > 1) P.silo(1.38, l1 + 0.3, 0.2, 0.86, { color: '#d3dae0', rise: 0.14 });
  farmhouse(c, 0.5, 1.36, 3.46, 4.62, { wall: A.boards('#f4f1e6'), roof: A.shingles('#5f7f8a'), door: '#b3352c' });
  A.tree(0.62, 5.1, 1.15, 'round'); A.tree(1.9, 4.96, 0.95, 'round'); A.bench(1.86, 4.5, 'l'); K.easel && A.mailbox && A.mailbox(2.1, 3.34);
  if (level > 1) { const w = A.planks('#c9a86a', 0.05); m.box(0.44, 1.16, 5.0, 5.56, 0, 0.36, w); A.gable(0.44, 1.16, 5.0, 5.56, 0.36, 0.2, 'f', A.shingles('#7a5a44'), w, { e: 0.05, g: 0.05 }); A.door('f', 1.16, 5.28, 0.01, 0.16, 0.28, { color: '#7a4630', lamp: false }); if (c.S >= 4) for (let i = 0; i < 5; i++) { const [f, l] = [1.4 + (i % 3) * 0.16, 5.06 + i * 0.1]; m.ball([f, l, 0.045], [0.034, 0.026, 0.03], m.mat(['#f4f1e6', '#b9643c', '#f4f1e6'][i % 3]), 5); m.ball([f + 0.026, l, 0.082], 0.014, m.mat(['#f4f1e6', '#b9643c', '#f4f1e6'][i % 3]), 4); m.ball([f + 0.028, l, 0.098], [0.008, 0.005, 0.008], m.mat('#d9402f'), 3); } }
  // campos
  C.field(2.44, 3.3, 1.5, 2.6, 'lettuce'); C.field(3.48, 4.46, 0.34, 1.36, 'carrot'); C.field(3.48, 4.46, 1.5, 2.6, 'cabbage');
  tunnel(c, 2.44, 3.34, 0.52, 0.18); tunnel(c, 2.44, 3.34, 0.96, 0.18);
  C.field(2.44, 3.72, 3.34, 5.7, 'wheat'); C.field(3.9, 4.3, 3.34, 5.7, 'sunflower'); C.field(4.5, 5.44, 3.34, 5.7, 'pumpkin');
  C.scarecrow(4.4, 5.0);
  if (level < 3) C.field(4.66, 5.46, 1.42, 2.6, 'lettuce'); else {
    // invernadero hidropónico de cristal con cámara fría
    const G = [4.6, 5.48, 1.42, 2.56]; const fr2 = A.metal('#f4f7f6', 0.3);
    m.mass(...G, 0, 0.42); m.box(...G, 0, 0.06, A.concrete('#c9cdc9'));
    for (let i = 0; i < 4; i++) for (const z of [0.1, 0.24]) { m.box(4.68, 5.4, 1.54 + i * 0.27, 1.64 + i * 0.27, z, z + 0.03, m.mat('#eef2f4')); m.box(4.7, 5.38, 1.55 + i * 0.27, 1.63 + i * 0.27, z + 0.03, z + 0.09, m.mat('#5fae42', (q) => { const n = noise(q.a * 50, q.b * 50, i + 3); q.s = n > 0.6 ? 0.9 : n < 0.35 ? -1 : 0; })); }
    if (lit) m.lamp([5.0, 2.0, 0.4], 1, 2.4, 0.6);
    K.vault(G[0], G[1], G[2], (G[2] + G[3]) / 2, 0.36, 0.22, 'f', fr2); K.vault(G[0], G[1], (G[2] + G[3]) / 2, G[3], 0.36, 0.22, 'f', fr2);
    const gm = m.mat('#a9d8dc', null, { snow: 0, noShadow: 1, glass: (k, dark) => { const d = fr((k.f + k.l + k.z * 1.4) * 1.9); if (lit) return [[255, 224, 140], 0.28]; if (dark) return [[70, 96, 140], 0.3]; return d < 0.16 ? [[244, 252, 255], 0.5] : [[150, 208, 214], 0.2]; } });
    m.poly([[G[1], G[2], 0.06], [G[1], G[3], 0.06], [G[1], G[3], 0.36], [G[1], G[2], 0.36]], gm, null, [1, 0, 0]); m.poly([[G[0], G[3], 0.06], [G[1], G[3], 0.06], [G[1], G[3], 0.36], [G[0], G[3], 0.36]], gm, null, [0, 1, 0]);
    for (let i = 0; i <= 6; i++) { const l = G[2] + (i * (G[3] - G[2])) / 6; m.tube([G[1], l, 0.06], [G[1], l, 0.36], 0.008, 0.008, fr2, 4); } for (let i = 0; i <= 4; i++) { const f = G[0] + (i * (G[1] - G[0])) / 4; m.tube([f, G[3], 0.06], [f, G[3], 0.36], 0.008, 0.008, fr2, 4); } m.tube([G[1], G[2], 0.36], [G[1], G[3], 0.36], 0.012, 0.012, fr2, 5); m.tube([G[0], G[3], 0.36], [G[1], G[3], 0.36], 0.012, 0.012, fr2, 5);
    Q.solarField(1.92, 2.2, 5.0, 5.66, 0);
  }
  truck(1.96, 1.3, 'tractor', '#3f8f3a', { axis: 'f' }); if (level > 1) truck(3.5, 2.95, 'tractortrailer', '#d9402f', { load: 'grain', scale: 0.92 }); if (C.crop.harvest > 0 && !C.crop.winter && !c.quiet) truck(2.9, 4.5, 'combine', '#dc2626', { axis: 'f' });
  for (const [f, l, z] of [[1.96, 0.56, 0], [1.96, 0.78, 0], [1.96, 0.67, 0.13]]) C.bale(f, l, z); K.crate(2.16, 2.3, 0, 0.16, 0.16, 'greens'); K.crate(2.16, 2.12, 0, 0.16, 0.16, 'fruit'); void Y;
}

// ---- frutales y viñedo ----
function vineyard(c, level) {
  const { m, A, K, Q, C, truck, lit } = c;
  const st = A.stone('#dcc9a2', 0.085, '#c2ab82');
  const tile = A.pantiles('#c8683c');
  const cream = m.mat('#f3e6c8');
  const wood = A.wood('#6b4430');
  // bodega en L con torre
  const B = [0.46, 1.5, 0.5, level > 1 ? 2.3 : 1.9];
  const fa = (a0, a1, n, skip) => Q.facade(st, { z0: 0.06, fh: 0.36, rows: 2, a0, a1, n, W: 0.12, H: 0.19, y: 0.09, cols: 2, arch: true, frame: '#6b4430', trim: '#f3e6c8', shutters: '#4f7f6a', share: 0.7, skip });
  m.mass(...B, 0, 0.8); m.box(...B, 0, 0.76, st, { f: fa(B[2], B[3], level > 1 ? 5 : 4, (k, r) => r === 0 && (k === 1 || k === 2)), l: fa(B[0], B[1], 3) }); m.box(B[0] - 0.014, B[1] + 0.014, B[2] - 0.014, B[3] + 0.014, 0, 0.07, A.stone('#a8987a', 0.06));
  A.gable(...B, 0.76, 0.34, 'l', tile, st, { edge: cream, e: 0.08, g: 0.06 });
  const mid = B[2] + ((B[3] - B[2]) * 2) / (level > 1 ? 5 : 4);
  A.door('f', B[1], mid, 0.02, 0.34, 0.36, { color: '#6b4430', frame: cream, fan: true }); m.onWall('f', B[1], () => A.awning(mid - 0.34, mid + 0.34, 0.64, 0.16, ['#7a2f4a', '#f3e6c8'], 0.07));
  const T = [0.62, 1.12, B[3] - 0.04, B[3] + 0.46];
  const TH = [1.24, 1.4, 1.56][level - 1];
  A.block(...T, 0, TH, st, { base: A.stone('#a8987a', 0.06), baseH: 0.08, quoins: cream, band: [TH - 0.36] });
  for (const z of [0.34, 0.72]) { A.win('f', T[1], (T[2] + T[3]) / 2, z, 0.1, 0.2, { arch: true, trim: 0.014 }); A.win('l', T[3], (T[0] + T[1]) / 2, z, 0.1, 0.2, { arch: true, trim: 0.014 }); }
  for (const d of [-0.11, 0.11]) { A.win('f', T[1], (T[2] + T[3]) / 2 + d, TH - 0.28, 0.1, 0.2, { arch: true, trim: 0.012, lit: true }); A.win('l', T[3], (T[0] + T[1]) / 2 + d, TH - 0.28, 0.1, 0.2, { arch: true, trim: 0.012, lit: true }); }
  A.hip(...T, TH, 0.24, tile, { edge: cream, e: 0.07 });
  // ala de prensas y patio con pérgola
  const W = [0.46, 1.3, 3.42, 4.5];
  m.mass(...W, 0, 0.5); m.box(...W, 0, 0.48, st, { f: Q.facade(st, { z0: 0.02, fh: 0.44, rows: 1, a0: W[2], a1: W[3], n: 3, W: 0.24, H: 0.34, y: 0, cols: 2, arch: true, frame: '#6b4430', trim: '#f3e6c8', share: 1, drapes: false }), l: Q.facade(st, { z0: 0.06, fh: 0.4, rows: 1, a0: W[0], a1: W[1], n: 3, W: 0.12, H: 0.18, y: 0.1, arch: true, frame: '#6b4430', trim: '#f3e6c8', share: 0.8 }) });
  A.gable(...W, 0.48, 0.26, 'l', tile, st, { edge: cream, e: 0.08, g: 0.06 });
  K.pergola(1.36, 1.96, 3.5, 4.4, 0, 0.5, A.wood('#8a5a3c')); for (const [f, l, s] of [[1.66, 3.74, 1], [1.66, 4.16, 2]]) K.diner(f, l, { axis: 'l', wood: '#8a5a3c', who: c.quiet || c.night ? [] : ['#c8503f', '#3b6fb5'], seed: s });
  const keg = (f, l, z = 0) => { m.tube([f - 0.1, l, z + 0.08], [f, l, z + 0.08], 0.064, 0.08, A.planks('#9a6236', 0.03), 12); m.tube([f, l, z + 0.08], [f + 0.1, l, z + 0.08], 0.08, 0.064, A.planks('#9a6236', 0.03), 12, true, m.mat('#b57a48', (q) => { q.s = fr(q.a / 0.03) < 0.2 ? -0.8 : 0; })); for (const d of [-0.07, 0.07]) m.tube([f + d - 0.006, l, z + 0.08], [f + d + 0.006, l, z + 0.08], 0.077, 0.077, A.iron, 12); };
  for (const [l, z] of [[0.62, 0], [0.8, 0], [0.98, 0], [0.71, 0.14], [0.89, 0.14]]) keg(1.84, l, z);
  A.tree(0.6, 5.0, 1.0, 'olive'); A.tree(1.3, 5.3, 1.05, 'olive'); for (const l of [3.28, 2.62]) for (const f of [2.5, 3.3, 4.1, 4.9]) A.tree(f, l, 0.72, 'cypress');
  // frutales y viñas
  C.meadow(2.34, 4.5, 0.26, 2.5); C.orchard(2.36, 4.5, 0.36, 2.46, ['#e5462f', '#f2a52c', '#e5462f']);
  for (const [f, l] of [[4.62, 2.0], [4.62, 2.18]]) K.crate(f, l, 0, 0.16, 0.16, 'fruit');
  C.vines(level > 2 ? 2.9 : 2.3, 5.5, 3.42, 5.76);
  if (level < 3) C.meadow(4.56, 5.5, 1.36, 2.52); else {
    // bodega nueva de bóveda con terraza de cata
    const G = [1.56, 2.72, 4.66, 5.66]; m.mass(...G, 0, 0.5);
    const cor = m.mat('#a8643c', (q) => { q.s = fr(q.a / 0.16) < 0.06 ? -1 : noise(q.a * 8, q.b * 8, 3) > 0.64 ? -0.4 : 0; }, { gloss: 0.15 });
    const face = Q.curtain({ z0: 0, fh: 0.5, cell: 0.14, tint: '#8fb8b0', frame: '#6b4430', band: 0.05, share: 1, hall: true });
    c.P.barrel(G[0], G[1], G[2], G[3], 0.02, 0.58, 'f', cor, face, cream, 0.08); Q.entrance('f', G[1], 5.16, 0.01, 0.26, 0.36, '#6b4430'); K.sign('f', G[1] + 0.02, 5.16, 0.4, 0.44, 0.11, 'BODEGA', { bg: '#5a2038', ink: '#ffe2a0', glow: true, d: 0.02 });
    C.field(4.56, 5.5, 1.4, 2.5, 'sunflower');
  }
  if (level > 1) { for (let i = 0; i < 2; i++) { const [f, l] = [0.66 + i * 0.4, 2.98]; m.tube([f, l, 0.1], [f, l, 0.86], 0.16, 0.16, A.metal('#cfd8de', 0.8), 16); m.tube([f, l, 0.86], [f, l, 0.96], 0.16, 0.03, A.metal('#cfd8de', 0.8), 16); for (const t of [0.8, 2.4, 4, 5.5]) m.tube([f + cos(t) * 0.13, l + sin(t) * 0.13, 0], [f + cos(t) * 0.13, l + sin(t) * 0.13, 0.12], 0.012, 0.012, A.iron, 4); } }
  truck(2.0, 1.56, 'tractor', '#2f6fd0'); if (level > 1) truck(3.7, 2.95, 'tractortrailer', '#2f6fd0', { load: 'hay', scale: 0.92 });
  if (lit) m.lamp([1.66, 3.94, 0.4], 1, 2); void wood;
}

// ---- ganadería mixta ----
function cattle(c, level) {
  const { m, A, K, Q, P, C, truck, lit } = c;
  const plank = A.planks('#8a5a38', 0.06);
  const cream = m.mat('#efe3cc');
  const green = A.seam('#4f7f6a', 0.1);
  // gran establo de cubierta curva, abierto al corral
  const B = [0.42, 1.72, 0.48, level > 1 ? 2.3 : 1.86];
  m.mass(...B, 0, 0.5); m.mass(B[0], B[1], B[2] + 0.3, B[3] - 0.3, 0.5, 1.0);
  A.block(...B, 0, 0.44, plank, { base: A.stone('#a39a8c', 0.06), baseH: 0.12, corners: cream });
  const arch = m.mat(plank.r, (q) => { const d = Math.hypot((q.a - (B[2] + B[3]) / 2) / ((B[3] - B[2]) / 2), (q.b - 0.44) / 0.7); if (d > 0.9) { q.r = cream.r; return; } plank.fn(q); });
  P.barrel(...B, 0.44, 0.7, 'f', green, arch, cream, 0.07);
  const bm = (B[2] + B[3]) / 2;
  m.onWall('f', B[1], () => { m.box(bm - 0.24, bm + 0.24, 0, 0.01, 0.01, 0.46, m.mat('#33261f', (q) => { if (lit) { q.r = ramp7('#d99a4a'); q.e = 2.4 + (1 - q.b / 0.46) * 2; } else if (q.b < 0.09) { q.r = ramp7('#dcb95a'); q.s = -1; } })); for (const s of [-1, 1]) m.box(bm + s * 0.37 - 0.12, bm + s * 0.37 + 0.12, 0.01, 0.03, 0.02, 0.46, A.planks('#6a4430', 0.04)); m.box(bm - 0.52, bm + 0.52, 0, 0.034, 0.465, 0.49, A.iron); m.box(bm - 0.1, bm + 0.1, 0, 0.014, 0.66, 0.9, m.mat('#4a3428', (q) => { if (abs(abs(q.a - bm) - 0.085) < 0.015 || q.b > 0.88) q.r = cream.r; else if (q.b < 0.77) { q.r = ramp7('#dcb95a'); q.s = noise(q.a * 60, q.b * 60, 3) > 0.5 ? -0.5 : 0.3; } })); });
  for (const f of [0.74, 1.08, 1.42]) { K.vent(f, bm, 1.13, 1.5); A.win('l', B[3], f, 0.17, 0.16, 0.16, { cols: 2, trim: 0.014, frame: cream }); }
  // silos azules y casa de piedra
  P.silo(0.72, B[3] + 0.32, 0.22, 1.24, { color: '#3f6fb0', band: '#eef2f4', roof: '#eef2f4', rise: 0.14 }); if (level > 1) P.silo(1.24, B[3] + 0.34, 0.19, 0.98, { color: '#3f6fb0', band: '#eef2f4', roof: '#eef2f4', rise: 0.12 });
  farmhouse(c, 0.5, 1.34, 3.56, 4.66, { wall: A.stone('#c9b89a', 0.08), roof: A.shingles('#8a4a38'), door: '#3f6fb0', stone: '#8f8270' });
  A.tree(0.66, 5.2, 1.15, 'round'); A.tree(1.84, 5.1, 0.95, 'round');
  // prados con ganado
  C.meadow(2.36, 4.5, 0.24, 2.58);
  C.cerca([[2.34, 0.22], [2.34, 2.6], [4.52, 2.6], [4.52, 0.22]], '#9a7048', (f, l) => f < 2.36 && l > 1.2 && l < 1.64); C.cerca([[3.44, 0.22], [3.44, 2.6]], '#9a7048');
  const cows = [[2.66, 0.7, 2], [2.82, 1.5, 7], [3.14, 1.1, 12], [2.7, 2.24, 17], [3.16, 2.1, 23]].slice(0, 3 + level);
  cows.forEach(([f, l, s], i) => C.animal(f, l, 'cow', s, i % 2 === 1)); [[3.7, 0.6, 4], [3.92, 1.12, 9], [4.24, 0.9, 13], [3.74, 1.7, 18], [4.2, 2.0, 26], [3.96, 2.3, 31]].slice(0, 3 + level).forEach(([f, l, s], i) => C.animal(f, l, 'sheep', s, i % 2 === 0));
  const trough = (f, l, col) => { m.box(f - 0.07, f + 0.07, l - 0.2, l + 0.2, 0.03, 0.13, A.planks('#8a5a34', 0.04), { top: m.mat(col, (q) => { if (abs(q.a - f) > 0.05 || abs(q.b - l) > 0.18) { q.r = ramp7('#8a5a34'); q.s = 0.5; } else q.s = noise(q.a * 50, q.b * 50, 3) > 0.6 ? 0.9 : 0; }) }); }; trough(2.5, 1.86, '#dcb95a'); trough(3.6, 2.4, '#4a8fb0');
  for (const [f, l, a] of [[4.7, 1.56, 'f'], [4.7, 1.82, 'f'], [4.98, 1.66, 'l']]) C.bale(f, l, 0, true, a);
  // maíz y, en el nivel 3, biogás
  C.field(level > 2 ? 3.1 : 2.4, 5.46, 3.36, 5.7, 'corn');
  if (level > 2) {
    for (const [f, l] of [[2.56, 3.86], [2.56, 4.86]]) { m.mass(f - 0.34, f + 0.34, l - 0.34, l + 0.34, 0, 0.4); m.tube([f, l, 0], [f, l, 0.3], 0.44, 0.44, m.mat('#c3cbc4', (q) => { if (q.b > 0.25) q.r = ramp7('#3f8f5a'); else q.s = fr(q.a / 0.16) < 0.08 ? -0.9 : 0; }), 26); m.ball([f, l, 0.3], [0.43, 0.43, 0.27], m.mat('#4f9a62', (q) => { const t = fr((Math.atan2(q.l - l, q.f - f) / (2 * PI)) * 14); q.s = t < 0.08 ? -1 : 0; if (lit && q.z < 0.33) { q.r = ramp7('#a8f0b0'); q.e = 4; } }, { gloss: 0.35 }), 12, [0, PI / 2]); }
    P.pipe([[2.56, 4.3, 0.2], [2.56, 4.42, 0.2]], 0.03, '#f2b32c', { flange: false }); P.pipe([[2.2, 3.7, 0.12], [1.9, 3.7, 0.12], [1.9, 3.4, 0.12]], 0.022, '#f2b32c'); m.box(1.96, 2.18, 5.3, 5.66, 0, 0.3, m.mat('#3f8f5a', (q) => { q.s = fr(q.b / 0.03) < 0.35 ? -0.8 : 0.1; })); P.stack(2.06, 5.24, 0.7, 0.03, 'steel', { decks: [], beacon: false, puff: { s: 0.4 } });
  } else C.meadow(4.56, 5.5, 1.4, 2.56);
  if (level > 1) { Q.solarField(4.86, 5.4, 2.0, 2.56, 0); truck(3.9, 2.95, 'tractortrailer', '#f2a52c', { load: 'hay', scale: 0.92 }); }
  truck(2.02, 1.86, 'tractor', '#d9402f'); if (C.crop.harvest > 0 && !C.crop.winter && !c.quiet) truck(level > 2 ? 3.5 : 2.9, 4.5, 'combine', '#dc2626');
  for (const [f, l] of [[2.0, 0.4], [2.0, 0.58]]) { m.tube([f, l, 0], [f, l, 0.15], 0.05, 0.055, A.metal('#cfd8de', 0.8), 10); m.tube([f, l, 0.15], [f, l, 0.19], 0.03, 0.03, A.metal('#aeb9c4', 0.8), 8); }
}
