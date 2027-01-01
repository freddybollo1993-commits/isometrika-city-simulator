/**
 * FÁBRICA DE CONTRATACIÓN MASIVA (5×5)
 *   ocre: textil de ladrillo con cubierta de sierra, chimeneas y torre del reloj
 *   gris: planta automatizada, nave clara de bóvedas, silos de acero, puente acristalado y almacén vertical
 *   roja: fundición con nave alta de lucernario encendido, alto horno, estufas y grúa de chatarra
 * Nivel 1: nave corta · Nivel 2: nave larga y segunda chimenea · Nivel 3: torre del reloj, almacén automático u horno doble.
 * Las plazas y la entrada de camiones salen de parking-plan.js (plazas en f 3,55; pasillo en f 4; entrada en l 2,35).
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit } from './facade-kit.js';
import { createYardKit } from './depot-mesh.js';
import { createPlantKit } from './plant-kit.js';
import { hash01 } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const FACTORY_LOT_DESIGNS = ['Césped', 'Contenedores', 'Aparcamiento grande', 'Depósitos'];

const { PI, cos, sin, abs, floor } = Math;
const fr = (v) => v - floor(v);

/** Parcela industrial con todos sus juegos de piezas. */
export function openPlant(o, q) {
  const c = openLot(o, q);
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  c.Y = createYardKit(c);
  c.P = createPlantKit(c);
  return c;
}

export function renderFactory(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderFactory({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 5, top: [[34, 40, 40], [30, 34, 34], [34, 40, 46]][kind][level - 1], walk: 0.28 });
  const { m, A, K, Y, P, lot, fl, tiles, paint, person, truck, car, seed, night } = c;
  const yard = tiles(['#c9bfae', '#bcc4cb', '#aaa9ab'][kind], 0.4, 0.4, { vary: 0.35, k: 0.9 });
  fl(0.05, 4.72, 0.05, 4.95, yard);
  // aparcamiento y patio de camiones
  const L = lot === 2 ? 1.94 : 1.5;
  fl(3.2, 4.3, 0.16, 2.9, c.asphalt);
  c.drive();
  const white = paint('#f2f4f6');
  for (let l = 0.3; l < L + 0.1; l += 0.32) fl(3.27, 3.86, l - 0.009, l + 0.009, white);
  fl(3.27, 3.285, 0.3, L + 0.08, white);
  const zebra = paint('#f2c230');
  for (let f = 3.0; f < 3.2; f += 0.07) fl(f, f + 0.025, 1.98, 2.84, zebra);
  for (let l = 0.46, i = 0; l < L; l += 0.32, i++) if (hash01(seed, i, 68) < (night ? 0.3 : 0.85)) car(3.55, l, c.carColors[floor(hash01(seed, i, 69) * 7)]);

  [brickMill, robotPlant, foundry][kind](c, level);

  // lo que cambia con la parcela
  if (lot === 0) {
    fl(4.28, 4.68, 0.14, 1.72, (f, l, x, y) => c.lawnAt(f, l, x, y));
    A.hedge(4.56, 4.64, 0.16, 1.7, 0.14); A.tree(4.42, 0.4, 1.0, 'round'); A.tree(4.42, 1.36, 0.9, 'tall'); A.flowers(4.34, 4.52, 0.66, 1.1, ['#f2a93a', '#ffffff', '#f0506a'], 100);
  } else if (lot === 1) {
    for (const [f, l, z, i] of [[4.46, 0.5, 0, 0], [4.46, 0.5, 0.31, 1], [4.46, 1.2, 0, 2]]) Y.container(f, l, z, ['#d9622f', '#2f6fc4', '#3f8f63', '#c8403a'][(i + seed) % 4], 'l');
  } else if (lot === 2) {
    for (const l of [0.4, 1.3]) { m.box(4.4, 4.6, l - 0.16, l + 0.16, 0, 0.06, m.mat('#d5d9da'), { top: m.mat('#7a5336') }); A.bush(4.5, l, 0.11, '#4f9a4c'); }
    K.streetLamp(4.42, 0.85, 1.05, [-1, 0]); for (const l of [1.86, 1.94]) K.cone(4.5, l);
  } else {
    for (let i = 0; i < 3; i++) P.silo(4.46, 0.36 + i * 0.44, 0.17, 0.42, { color: ['#dfe5ea', '#cfd8dc', '#dfe5ea'][i], band: ['#d9402f', '#2f6fd0', '#3f9a63'][i], rise: 0.07, ladder: false });
    P.pipe([[4.64, 0.36, 0.1], [4.64, 1.5, 0.1]], 0.02, '#f2b32c');
  }
  // entrada: garita, barrera, valla y focos
  P.gatehouse(4.44, 3.08, ['#a8553c', '#2f6fd0', '#b3352c'][kind]);
  P.barrier(4.6, 1.9, 2.82);
  c.gateF = 4.66; c.gaps = [[1.84, 2.9]];
  for (const [p, q] of [[[0.1, 0.08], [4.66, 0.08]], [[0.1, 0.08], [0.1, 4.92]], [[0.1, 4.92], [4.66, 4.92]], [[4.66, 0.08], [4.66, 4.92]]]) Y.yardFence(p, q);
  Y.flood(4.52, 4.76, 1.2, -0.5, -0.5); Y.flood(0.2, 4.8, 1.2, 0.5, -0.4); K.streetLamp(4.54, 1.78, 1.05, [-1, 0]);
  const vest = { vest: true, hat: '#f6c62c' };
  person(3.16, 2.5, { seed: 3, shirt: '#3b6fb5', ...vest }); person(4.0, 2.84, { seed: 6, shirt: '#f0812c', ...vest }); person(4.3, 2.0, { seed: 9, shirt: '#3b6fb5', hat: '#eef2f7' });
  if (level > 1) { person(3.06, 1.7, { seed: 13, shirt: '#8a5a3c', ...vest }); person(3.94, 4.72, { seed: 17, shirt: '#2f8f86', hat: '#eef2f7' }); }
  c.door = [3.1, 2.4];
  return c.finish();
}

/** Muelles de carga en la pared de la calle: persiana, topes, luz y número. */
function docks(c, f, ls, H, color) {
  const { m, K, lit } = c;
  ls.forEach((l, i) => {
    K.roller('f', f, l, 0.34, H, color, { z: 0.02, open: i % 2 ? 0 : 0.55, frame: m.mat('#2f3540') });
    for (const s of [-1, 1]) m.box(f, f + 0.06, l + s * 0.215 - 0.02, l + s * 0.215 + 0.02, 0, 0.16, m.mat('#f2c230', (q) => { if (fr(q.b / 0.05 + q.a * 8) < 0.5) q.r = ramp7('#1d2433'); }));
    if (lit) m.lamp([f + 0.2, l, H + 0.05], 0.9, 1.6);
  });
}

// ---- 0 · textil de ladrillo ----
function brickMill(c, level) {
  const { m, A, K, Q, Y, P, truck, lit } = c;
  const brick = A.brick('#cf9648', '#ecdcb8');
  const trim = m.mat('#f3e6c8');
  const [f0, f1, l0] = [0.45, 2.86, 0.34];
  const l1 = level > 1 ? 3.3 : 2.66;
  const n = level > 1 ? 5 : 4;
  const H = 0.74;
  const wl = (l1 - l0) / n;
  const slate = A.seam('#9a5a3c', 0.12);
  // pared de la calle: un ventanal por diente, y los muelles delante de la entrada
  const dock = [1.98 + 0.18, 2.62];
  const front = Q.facade(brick, { z0: 0.1, fh: 0.64, rows: 1, a0: l0, a1: l1, n: n * 2, W: wl * 0.33, H: 0.42, y: 0.08, cols: 3, bars: 0.5, arch: true, frame: '#5b4634', trim: '#f3e6c8', drapes: false, share: 0.85, office: true, skip: (k) => { const l = l0 + (k + 0.5) * (wl / 2); return dock.some((d) => abs(d - l) < 0.34); } });
  const sideW = Q.facade(brick, { z0: 0.1, fh: 0.64, rows: 1, a0: f0, a1: f1, n: 8, W: 0.17, H: 0.42, y: 0.08, cols: 2, bars: 0.5, arch: true, frame: '#5b4634', trim: '#f3e6c8', drapes: false, share: 0.8, office: true });
  m.mass(f0, f1, l0, l1, 0, H + 0.2);
  m.box(f0, f1, l0, l1, 0, H, brick, { f: front, l: sideW });
  m.box(f0 - 0.014, f1 + 0.014, l0 - 0.014, l1 + 0.014, 0, 0.08, A.stone('#b9a892', 0.06));
  for (let i = 0; i <= n; i++) { const l = l0 + i * wl; m.box(f1, f1 + 0.03, l - 0.03, l + 0.03, 0.08, H + 0.02, brick); m.box(f1, f1 + 0.042, l - 0.042, l + 0.042, H + 0.02, H + 0.05, trim); }
  for (let i = 0; i <= 8; i++) { const f = f0 + (i * (f1 - f0)) / 8; m.box(f - 0.025, f + 0.025, l1, l1 + 0.025, 0.08, H - 0.02, brick); }
  m.box(f0 - 0.02, f1 + 0.03, l0 - 0.02, l1 + 0.03, H - 0.015, H + 0.018, trim);
  P.saw(f0, f1, l0, l1, H + 0.018, n, 0.34, slate, brick, P.sawGlass(0.1, 0.31, '#5b4634'));
  for (let i = 0; i < n; i++) { const l = l0 + (i + 0.62) * wl; m.tube([f1 - 0.005, l, H + 0.13], [f1 + 0.012, l, H + 0.13], 0.062, 0.062, trim, 14); m.tube([f1, l, H + 0.13], [f1 + 0.016, l, H + 0.13], 0.045, 0.045, m.mat('#8fc3e0', (q) => { if (lit) { q.r = ramp7('#fbdc8c'); q.e = 4.8; } else q.t = c.night ? 1.4 : 3.6; }), 12); if (i % 2 === 0) K.vent(1.1 + i * 0.2, l0 + (i + 0.35) * wl, H + 0.12, 1.3); }
  docks(c, f1, dock, 0.46, '#7a4630');
  m.onWall('f', f1, () => A.awning(1.9, 2.9, 0.6, 0.22, ['#7a4630', '#f3e6c8'], 0.08));
  K.sign('f', f1 + 0.03, l0 + wl * 1.0, H - 0.17, 0.7, 0.13, 'TEXTIL', { bg: '#5a3420', ink: '#ffe2a0', glow: true, d: 0.03 });
  // casa de calderas con chimeneas
  const B = [0.42, 1.36, l1 + 0.24, l1 + 1.18];
  const boil = Q.facade(brick, { z0: 0.04, fh: 0.5, rows: 1, a0: B[2], a1: B[3], n: 3, W: 0.17, H: 0.3, y: 0.08, cols: 2, arch: true, frame: '#5b4634', trim: '#f3e6c8', drapes: false, share: 1 });
  const boilL = Q.facade(brick, { z0: 0.04, fh: 0.5, rows: 1, a0: B[0], a1: B[1], n: 3, W: 0.17, H: 0.3, y: 0.08, cols: 2, arch: true, frame: '#5b4634', trim: '#f3e6c8', drapes: false, share: 1 });
  m.mass(...B, 0, 0.6); m.box(...B, 0, 0.52, brick, { f: boil, l: boilL }); m.box(B[0] - 0.02, B[1] + 0.02, B[2] - 0.02, B[3] + 0.02, 0.5, 0.53, trim);
  A.gable(...B, 0.52, 0.26, 'f', slate, brick, { edge: trim, e: 0.05, g: 0.04 });
  P.stack(0.74, B[2] + 0.18, 2.3, 0.15, 'brick', { color: '#b8643c' });
  if (level > 1) P.stack(0.74, B[3] - 0.16, 1.9, 0.13, 'brick', { color: '#b8643c' });
  P.pipe([[1.1, B[2] + 0.5, 0.72], [1.1, B[2] + 0.5, 0.95], [1.1, l1 - 0.3, 0.95]], 0.04, '#9aa6b2');
  // montón de carbón y depósito elevado
  P.heapOf(1.86, B[3] - 0.34, 0.3, 0.24, 0.24, '#3c3f4a', 60);
  K.tank(2.52, l1 + 0.36, 0.5, 0.17, 0.3, '#9a6236'); for (const [x, y] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) m.tube([2.52 + x, l1 + 0.36 + y, 0], [2.52 + x * 0.8, l1 + 0.36 + y * 0.8, 0.52], 0.014, 0.014, A.iron, 5); m.box(2.34, 2.7, l1 + 0.18, l1 + 0.54, 0.5, 0.52, A.wood('#8a5a34'));
  // oficinas con frontón, y la torre del reloj en el nivel 3
  const G = [3.28, 4.16, 3.5, 4.66];
  const of = (a0, a1, k) => Q.facade(brick, { z0: 0.06, fh: 0.36, rows: 2, a0, a1, n: k, W: 0.14, H: 0.22, y: 0.08, cols: 2, frame: '#ffffff', trim: '#f3e6c8', share: 0.7, arch: false, skip: (i, r) => r === 0 && a0 > 3.4 && i === 2 });
  m.mass(...G, 0, 0.8); m.box(...G, 0, 0.78, brick, { f: of(G[2], G[3], 5), l: of(G[0], G[1], 4) });
  m.box(G[0] - 0.014, G[1] + 0.014, G[2] - 0.014, G[3] + 0.014, 0, 0.06, A.stone('#b9a892', 0.06)); m.box(G[0] - 0.018, G[1] + 0.02, G[2] - 0.018, G[3] + 0.02, 0.4, 0.43, trim);
  A.hip(...G, 0.78, 0.3, A.shingles('#6a5548'), { edge: trim, e: 0.07 });
  A.door('f', G[1], G[2] + 2.5 * 0.232, 0.03, 0.17, 0.33, { color: '#6b3a22', frame: trim, glass: true }); A.steps(G[1], G[2] + 0.44, G[2] + 0.72, 0.06, A.stone('#cfc2ac', 0.05), 2);
  if (level > 2) {
    const [a, b] = [3.06, 3.3]; const T = [a - 0.2, a + 0.2, b - 0.02, b + 0.38];
    m.mass(...T, 0, 1.8); A.block(...T, 0, 1.56, brick, { base: A.stone('#b9a892', 0.06), baseH: 0.1, quoins: trim, band: [0.8, 1.2] });
    for (const z of [0.34, 0.9]) { A.win('f', T[1], (T[2] + T[3]) / 2, z, 0.12, 0.3, { cols: 2, trim: 0.014, arch: true }); A.win('l', T[3], a, z, 0.12, 0.3, { cols: 2, trim: 0.014, arch: true }); }
    K.clock('f', T[1] + 0.005, (T[2] + T[3]) / 2, 1.38, 0.125); K.clock('l', T[3] + 0.005, a, 1.38, 0.125);
    K.cornice([[T[0], T[2]], [T[1], T[2]], [T[1], T[3]], [T[0], T[3]]], 1.57, trim);
    A.hip(...T, 1.58, 0.42, A.seam('#5fa08c', 0.06), { edge: trim, e: 0.05, gutter: false }); m.tube([a, b + 0.18, 2.0], [a, b + 0.18, 2.2], 0.008, 0.004, A.metal('#e3b34a', 0.9), 5);
  } else Q.flag(4.34, 4.72, 1.1, ['#cf9648', '#f7f8f6', '#a8553c']);
  // balas de algodón, rollos de tela y camiones
  for (let i = 0; i < 4; i++) { const [f, l] = [3.06, 0.34 + 0]; void f; void l; }
  for (const [f, l, z] of [[2.1, l1 + 0.34, 0], [1.84, l1 + 0.34, 0], [1.97, l1 + 0.34, 0.18]]) m.box(f - 0.11, f + 0.11, l - 0.13, l + 0.13, z, z + 0.17, m.mat('#efe8d8', (q) => { q.s = fr(q.b / 0.055) < 0.18 || fr((q.nx > 0.5 ? q.a : q.f) / 0.09) < 0.14 ? -1 : noise(q.a * 40, q.b * 40, 2) > 0.66 ? 0.4 : 0; }));
  truck(3.42, 2.16, 'truck', '#a8553c'); if (level > 1) truck(3.42, 2.6, 'truck', '#eef2f7');
  Y.forklift(3.08, 1.74);
  void sin;
}

// ---- 1 · planta automatizada ----
function robotPlant(c, level) {
  const { m, A, K, Q, Y, P, truck, lit, smoke } = c;
  const blue = m.mat('#2f6fd0', null, { gloss: 0.3 });
  const white = m.mat('#f4f7f9');
  const clad = Y.cladding('#dfe5ea', { band: [0.62, 0.72], bandColor: '#2f6fd0', rib: 0.06 });
  const [f0, f1, l0] = [0.45, 2.8, 0.34];
  const l1 = level > 1 ? 3.34 : 2.54;
  const n = level > 1 ? 4 : 3;
  const H = 0.82;
  const wl = (l1 - l0) / n;
  m.mass(f0, f1, l0, l1, 0, H + 0.2);
  const hall = Q.curtain({ z0: 0.06, fh: 0.5, cell: 0.13, tint: '#7fc0ea', frame: '#f4f7f9', band: 0.1, share: 0.95, hall: true });
  m.box(f0, f1, l0, l1, 0, H, clad);
  m.box(f0 - 0.012, f1 + 0.014, l0 - 0.012, l1 + 0.014, 0, 0.07, A.concrete('#9aa2aa'));
  // cubierta de bóvedas con lucernarios
  const roof = m.mat('#cfd8df', (q) => { q.s = fr(q.a / 0.07) < 0.16 ? -0.8 : 0.1; if (c.o.wear >= 50 && noise(q.f * 6, q.l * 6, 4) > 0.68) q.r = ramp7('#a8765a'); }, { gloss: 0.35 });
  const glow = P.sawGlass(0.1, 0.2, '#8d99a6');
  for (let i = 0; i < n; i++) {
    const [a, b] = [l0 + i * wl, l0 + (i + 1) * wl];
    const arch = m.mat('#9cc8e4', (q) => { const d = Math.hypot((q.a - (a + b) / 2) / (wl / 2), (q.b - H) / 0.3); if (d > 0.84) { q.r = white.r; return; } glow.fn(q); }, { pane: 1 });
    P.barrel(f0, f1, a + 0.02, b - 0.02, H, 0.3, 'f', roof, arch, blue, 0.06);
    for (const f of [0.95, 1.65, 2.3]) { m.box(f - 0.16, f + 0.16, (a + b) / 2 - 0.09, (a + b) / 2 + 0.09, H + 0.27, H + 0.335, white, { top: m.mat('#8fc3e0', (q) => { if (fr(q.a / 0.08) < 0.14) { q.r = ramp7('#eef2f5'); return; } if (lit) { q.r = ramp7('#f2b652'); q.e = 4.4; } else q.t = c.night ? 1.4 : fr((q.a + q.b) * 2.4) < 0.25 ? 5 : 3.4; }, { snow: 0.5 }) }); }
    if (i) m.box(f0, f1 + 0.05, a - 0.025, a + 0.025, H - 0.02, H + 0.03, A.metal('#8d99a6', 0.3));
  }
  // vestíbulo de cristal donde se ve la cadena de montaje
  const V = [f1, f1 + 0.24, l0 + 0.12, 1.82];
  m.mass(...V, 0, 0.58); m.box(...V, 0.02, 0.56, hall, { top: white }); m.box(V[0], V[1] + 0.05, V[2] - 0.04, V[3] + 0.04, 0.56, 0.6, blue);
  K.sign('f', V[1] + 0.05, (V[2] + V[3]) / 2, 0.6, 0.86, 0.17, 'ROBOTICA', { bg: '#1f4a9a', ink: '#ffffff', glow: true, d: 0.03 });
  docks(c, f1, level > 1 ? [2.18, 2.62, 3.04] : [2.18], 0.46, '#2f6fd0');
  m.box(f1, f1 + 0.3, 1.94, l1 - 0.06, 0.56, 0.6, blue);
  // brazos robot en la plataforma de pruebas
  const robot = (f, l, a, col = '#f2812c') => m.turn([f, l, 0], a, () => { const r = m.mat(col, null, { gloss: 0.5 }); const k = P.dark; m.tube([0, 0, 0], [0, 0, 0.06], 0.07, 0.06, k, 12); m.tube([0, 0, 0.06], [0, 0, 0.14], 0.045, 0.045, r, 10); m.ball([0, 0, 0.16], 0.045, k, 6); m.tube([0, 0, 0.16], [0.07, 0, 0.38], 0.034, 0.028, r, 8); m.ball([0.07, 0, 0.38], 0.038, k, 6); m.tube([0.07, 0, 0.38], [0.28, 0, 0.34], 0.027, 0.02, r, 8); m.ball([0.28, 0, 0.34], 0.024, k, 5); m.tube([0.28, 0, 0.34], [0.29, 0, 0.24], 0.014, 0.012, k, 6); for (const s of [-0.022, 0.022]) m.box(0.28, 0.3, s - 0.006, s + 0.006, 0.19, 0.24, k); });
  // silos de acero y chimeneas
  const back = l1 + 0.34;
  for (let i = 0; i < (level > 1 ? 3 : 2); i++) P.silo(0.66 + i * 0.5, back + 0.14, 0.2, 0.96, { z: 0.24, hopper: 0.16, legs: true, color: '#dbe2e8', band: '#2f6fd0', rise: 0.1 });
  P.stack(0.62, back + 0.66, 1.5, 0.075, 'steel', { decks: [0.6], puff: { s: 0.8 } }); if (level > 1) P.stack(0.94, back + 0.66, 1.3, 0.075, 'steel', { decks: [0.55] });
  P.pipe([[0.66, back + 0.14, 0.14], [0.66, back - 0.14, 0.14], [0.66, l1, 0.14]], 0.03, '#f2b32c'); P.pipe([[0.62, back + 0.66, 0.2], [0.62, back + 0.4, 0.2], [0.44, back - 0.1, 0.2], [0.44, l1, 0.2]], 0.045, '#c3ccd5');
  smoke(1.6, l0 + 0.5, H + 0.4, { s: 0.5 });
  // oficinas: caja de cristal sobre pilares, unida por un puente
  const G = [3.3, 4.14, 3.46, 4.7];
  const gz = 0.34;
  for (const [f, l] of [[G[0] + 0.08, G[2] + 0.08], [G[1] - 0.08, G[2] + 0.08], [G[0] + 0.08, G[3] - 0.08], [G[1] - 0.08, G[3] - 0.08]]) m.tube([f, l, 0], [f, l, gz], 0.03, 0.03, white, 9);
  m.box(G[0] + 0.14, G[1] - 0.2, G[2] + 0.2, G[3] - 0.16, 0, gz, Q.curtain({ z0: 0, fh: 0.34, cell: 0.13, tint: '#8fc8ea', share: 1, hall: true })); Q.entrance('f', G[1] - 0.2, 4.06, 0.01, 0.26, 0.28);
  m.mass(...G, 0, gz + 0.74); m.box(...G, gz, gz + 0.06, white); m.box(...G, gz + 0.06, gz + 0.72, Q.curtain({ z0: gz + 0.06, fh: 0.33, cell: 0.12, tint: '#5b9fe0', band: 0.14, share: 0.7 }));
  m.box(G[0] - 0.02, G[1] + 0.03, G[2] - 0.02, G[3] + 0.03, gz + 0.72, gz + 0.77, white, { top: A.membrane('#aab3bc') });
  if (level > 2) { A.solar([4.06, 3.56, gz + 0.8], [0, 0.17, 0], [-0.13, 0, 0.1], 6); A.solar([3.74, 3.56, gz + 0.8], [0, 0.17, 0], [-0.13, 0, 0.1], 6); } else { K.hvac(3.54, 3.74, gz + 0.77, 2); m.box(3.72, 4.04, 4.0, 4.58, gz + 0.77, gz + 0.8, A.deck('#b98a5c')); A.parasol && A.bush(3.9, 4.5, 0.07); }
  const bz = gz + 0.1; m.box(f1 - 0.02, G[0] + 0.02, 3.5 - (level > 1 ? 0.5 : 0), 3.72 - (level > 1 ? 0.5 : 0), bz, bz + 0.03, white);
  if (level > 1) { m.box(f1, 3.5, 3.0, 3.2, bz + 0.03, bz + 0.3, Q.curtain({ z0: bz + 0.03, fh: 0.27, cell: 0.1, tint: '#8fc8ea', share: 1, band: 0.05 })); m.box(f1, 3.52, 2.98, 3.22, bz + 0.3, bz + 0.33, blue); m.box(3.3, 3.5, 3.2, G[2], bz + 0.03, bz + 0.3, Q.curtain({ z0: bz + 0.03, fh: 0.27, cell: 0.1, tint: '#8fc8ea', share: 1, band: 0.05 })); m.box(3.28, 3.52, 3.2, G[2] + 0.02, bz + 0.3, bz + 0.33, blue); }
  // almacén automático vertical (nivel 3) o cinta exterior
  if (level > 2) {
    const T = [1.96, 2.76, l1 + 0.2, l1 + 1.36];
    const face = m.mat('#4f93dc', (q) => { const r = floor(q.b / 0.15); const k = floor(q.a / 0.15); const n2 = hash(k, r, 33); q.r = ramp7(['#2a5cb0', '#3f7fd0', '#5f9fe2', '#8fc4ee', '#dbeaf6'][Math.min(4, floor((q.b / 1.9) * 4 + n2 * 1.3))]); if (fr(q.b / 0.15) < 0.07 || fr(q.a / 0.15) < 0.06) q.s = -0.7; }, { gloss: 0.3 });
    m.mass(...T, 0, 1.66); m.box(...T, 0, 1.64, face, { top: A.membrane('#c3ccd4') }); m.box(T[0] - 0.015, T[1] + 0.015, T[2] - 0.015, T[3] + 0.015, 1.62, 1.67, white, { top: A.membrane('#c3ccd4') });
    Q.icon('f', T[1], l1 + 0.78, 1.16, 0.34, 'atom', { ink: '#ffffff' });
    m.box(T[1], T[1] + 0.025, T[2] + 0.06, T[2] + 0.2, 0.05, 1.56, m.mat('#f6fbff', (q) => { if (lit) { q.r = ramp7('#7fe0ff'); q.e = 5.4; } }));
    K.hvac(2.2, l1 + 0.6, 1.64, 2); K.hvac(2.2, l1 + 1.06, 1.64, 1);
  } else {
    P.conveyor([1.96, l1 + 0.02, 0.3], [1.96, l1 + 1.3, 0.14], { color: '#2f6fd0', w: 0.17 });
    for (let i = 0; i < 4; i++) { const t = 0.14 + i * 0.24; m.box(1.9, 2.02, l1 + t * 1.28 - 0.06, l1 + t * 1.28 + 0.06, 0.305 - t * 0.16, 0.305 - t * 0.16 + 0.1, m.mat(['#c79458', '#d9402f', '#c79458', '#f2b32c'][i])); }
    robot(2.3, l1 + 0.66, -2.2);
  }
  robot(3.16, 3.2 - (level > 1 ? 2.96 : 0) + (level > 1 ? 0.1 : 0), 0.5, '#f2b32c');
  truck(3.42, 2.18, 'truck', '#2f6fd0'); if (level > 1) truck(3.42, 2.64, 'truck', '#eef2f7');
  for (const l of [4.84]) K.pallet(3.0, l - 0.2, (z) => m.box(2.88, 3.12, l - 0.32, l - 0.08, z, z + 0.16, m.mat('#8fb4d8')));
}

// ---- 2 · fundición ----
function foundry(c, level) {
  const { m, A, K, Q, Y, P, truck, lit, quiet, night } = c;
  const redC = Y.cladding('#b3352c', { rib: 0.07 });
  const darkS = A.metal('#4a4f5b', 0.3);
  const roof = A.seam('#4b4f5c', 0.1);
  const cream = m.mat('#e8dcc8');
  const hot = ['#8a2a1a', '#c8401c', '#ee6a1e', '#ff9a2e', '#ffc24a', '#ffe48a', '#fff6cf'];
  const lava = (k = 1) => m.mat(hot, (q) => { const n = noise(q.f * 14, q.l * 14 + q.z * 9, 6); q.t = quiet ? 0.2 : 3.2 + n * 2.4 * k; if (!quiet && night) { q.e = 4 + n * 2; } if (quiet) q.r = ramp7('#4a3c3c'); }, { snow: 0 });
  const [f0, f1, l0] = [0.45, 2.8, 0.34];
  const l1 = level > 1 ? 3.1 : 2.5;
  const H = 0.9;
  // nave en tres cuerpos: lados bajos y centro alto con lucernario
  const lm = [l0 + (l1 - l0) * 0.3, l0 + (l1 - l0) * 0.7];
  m.mass(f0, f1, l0, l1, 0, H); m.mass(f0, f1, lm[0], lm[1], H, H + 0.6);
  const grid = P.sawGlass(0.09, 0.36, '#3a3f4b');
  const wallF = m.mat(redC.r, (q) => { if (q.b > 0.46 && q.b < 0.74 && abs(fr((q.a - l0) / 0.4) - 0.5) < 0.38) { grid.fn(q); return; } redC.fn(q); }, { pane: 1, gloss: 0.15 });
  m.box(f0, f1, l0, l1, 0, H, wallF);
  m.box(f0 - 0.014, f1 + 0.016, l0 - 0.014, l1 + 0.016, 0, 0.16, A.brick('#8a5a4a', '#b9a292'));
  A.slope([f0 - 0.04, l1 + 0.06, H - 0.02], [f1 + 0.04, l1 + 0.06, H - 0.02], [f1 + 0.04, lm[1], H + 0.26], [f0 - 0.04, lm[1], H + 0.26], roof, cream);
  A.slope([f0 - 0.04, l0 - 0.06, H - 0.02], [f1 + 0.04, l0 - 0.06, H - 0.02], [f1 + 0.04, lm[0], H + 0.26], [f0 - 0.04, lm[0], H + 0.26], roof, cream);
  for (const f of [f0, f1]) m.poly([[f, l0, H - 0.002], [f, l1, H - 0.002], [f, lm[1], H + 0.25], [f, lm[0], H + 0.25]], redC, [[l0, H], [l1, H], [lm[1], H + 0.25], [lm[0], H + 0.25]], [f === f1 ? 1 : -1, 0, 0]);
  const mon = m.mat('#3a3f4b', (q) => { const x = fr(q.a / 0.16); if (x < 0.14 || q.b < H + 0.29 || q.b > H + 0.5) { q.r = darkS.r; q.s = x < 0.14 ? 0.3 : 0; return; } q.r = ramp7(hot); const n = hash(floor(q.a / 0.16), 3, 88); if (quiet) { q.r = ramp7('#22304a'); q.t = 1.3 + n * 0.4; } else if (night) q.e = 4.4 + n * 1.4; else { q.r = ramp7(n > 0.55 ? '#f2a84a' : '#8fb4cc'); q.t = 2.4 + n * 2; } }, { pane: 1 });
  m.box(f0, f1, lm[0], lm[1], H + 0.2, H + 0.56, mon);
  A.gable(f0, f1, lm[0], lm[1], H + 0.56, 0.22, 'f', roof, redC, { edge: cream, e: 0.05, g: 0.05, ridge: '#3a3f4b' });
  for (const f of [0.9, 1.65, 2.35]) { const l = (lm[0] + lm[1]) / 2; m.box(f - 0.15, f + 0.15, l - 0.08, l + 0.08, H + 0.74, H + 0.86, darkS); A.gable(f - 0.16, f + 0.16, l - 0.1, l + 0.1, H + 0.86, 0.06, 'f', roof, darkS, { gutter: false, e: 0.03, g: 0.02, edge: cream }); }
  // portalón abierto con la colada a la vista
  const pl = 2.36;
  m.box(f1, f1 + 0.05, pl - 0.36, pl + 0.36, 0, 0.72, darkS);
  const mouth = m.mat('#3a2320', (q) => { const z = q.b; const x = abs(q.a - pl) / 0.3; if (quiet) { q.t = 0.8; return; } const g = 1 - Math.hypot(x, (z - 0.12) / 0.5); q.r = ramp7(hot); q.t = Math.max(0.2, 0.6 + g * 5 + noise(q.a * 24, z * 24, 5) * 1.2); if (night) q.e = Math.max(1.5, 2 + g * 4); }, { snow: 0 });
  m.box(f1 + 0.02, f1 + 0.056, pl - 0.3, pl + 0.3, 0.01, 0.64, mouth);
  for (const s of [-1, 1]) m.box(f1 + 0.05, f1 + 0.075, pl + s * 0.33 - 0.03, pl + s * 0.33 + 0.03, 0, 0.7, m.mat('#f2c230', (q) => { if (fr(q.b / 0.12 + q.a * 4) < 0.5) q.r = ramp7('#1d2433'); }));
  if (!quiet) { m.lamp([f1 + 0.24, pl, 0.26], 1.2, 2.6, 0.7); }
  K.sign('f', f1 + 0.02, 1.16, 0.77, 0.9, 0.14, 'FUNDICION', { bg: '#2f333d', ink: '#ffb04a', glow: true, d: 0.03 });
  K.roller('f', f1, 0.72, 0.4, 0.44, '#4a4f5b', { z: 0.02, open: 0 });
  // alto horno con su montacargas
  const furnace = (f, l, k) => {
    const z = (v) => v * k;
    m.mass(f - 0.24, f + 0.24, l - 0.24, l + 0.24, 0, z(1.7));
    m.tube([f, l, 0], [f, l, z(0.22)], 0.3, 0.28, A.brick('#7a5248', '#a08a80'), 18);
    const shell = m.mat('#8d4a3c', (q) => { if (fr(q.b / 0.17) < 0.1) q.s = -1; else if (noise(q.a * 7, q.b * 5, 3) > 0.64) q.s = -0.5; }, { gloss: 0.25 });
    m.tube([f, l, z(0.22)], [f, l, z(0.5)], 0.2, 0.26, shell, 18); m.tube([f, l, z(0.5)], [f, l, z(1.24)], 0.26, 0.15, shell, 18); m.tube([f, l, z(1.24)], [f, l, z(1.42)], 0.17, 0.12, darkS, 14);
    m.tube([f, l, z(0.34)], [f, l, z(0.34) + 0.035], 0.33, 0.33, m.mat('#c9793a', null, { gloss: 0.4 }), 20); // anillo de soplado
    for (let i = 0; i < 9; i++) { const t = (i / 9) * 2 * PI; m.tube([f + cos(t) * 0.33, l + sin(t) * 0.33, z(0.34)], [f + cos(t) * 0.21, l + sin(t) * 0.21, z(0.26)], 0.014, 0.014, darkS, 5); if (i < 5) m.ball([f + cos(t) * 0.235, l + sin(t) * 0.235, z(0.28)], 0.022, lava(), 5); }
    for (const t of [0.62, 0.92, 1.24]) P.ringRail(f, l, z(t), 0.33 - t * 0.08, 0.08);
    for (const s of [0.5, 2.6]) P.pipe([[f + cos(s) * 0.1, l + sin(s) * 0.1, z(1.4)], [f + cos(s) * 0.12, l + sin(s) * 0.12, z(1.62)], [f, l, z(1.72)]], 0.03, '#9a8a80', { flange: false });
    m.tube([f, l, z(1.68)], [f, l, z(1.82)], 0.045, 0.04, darkS, 8);
    if (!quiet) { m.lamp([f + 0.34, l + 0.1, 0.24], 0.9, 2.2, 0.6); }
    return z(1.82);
  };
  const fb = [0.82, l1 + 0.62];
  const top = furnace(fb[0], fb[1], level > 2 ? 1.16 : 1);
  c.smoke(fb[0], fb[1], top + 0.05, {});
  P.conveyor([2.0, fb[1] + 0.06, 0.1], [fb[0] + 0.1, fb[1] + 0.03, top * 0.78], { color: '#8d99a6', load: '#5b4a48', w: 0.12 });
  // estufas de aire caliente
  const st = level > 1 ? 3 : 2;
  for (let i = 0; i < st; i++) { const [f, l] = [0.56 + i * 0.34, l1 + 1.34]; m.mass(f - 0.12, f + 0.12, l - 0.12, l + 0.12, 0, 0.9); m.tube([f, l, 0], [f, l, 0.84], 0.135, 0.135, m.mat('#a3685a', (q) => { if (fr(q.b / 0.2) < 0.08) q.s = -1; }, { gloss: 0.35 }), 16); m.ball([f, l, 0.84], [0.135, 0.135, 0.12], m.mat('#a3685a', null, { gloss: 0.35 }), 9, [0, PI / 2]); P.ladder(f + 0.14, l, 0.05, 0.84); }
  P.pipe([[0.56, l1 + 1.34, 0.98], [0.56, l1 + 1.34, 1.06], [0.56 + (st - 1) * 0.34, l1 + 1.34, 1.06], [0.56 + (st - 1) * 0.34, l1 + 1.34, 0.98]], 0.035, '#8d4a3c', { flange: false });
  P.pipe([[0.56, l1 + 1.24, 0.34], [0.56, fb[1] + 0.3, 0.36]], 0.04, '#c9793a');
  // chimenea rayada
  P.stack(0.56, l1 + 0.2, 1.9, 0.095, 'striped', { decks: [0.48] }); if (level > 2) P.stack(0.92, l1 + 0.16, 1.66, 0.085, 'striped', { decks: [0.5], puff: { s: 0.8 } });
  // parque de chatarra con grúa de imán
  const [gf0, gf1] = [1.56, 2.86];
  const gl = l1 + 0.96;
  for (const [f, l, a, b, h, col] of [[1.84, gl + 0.3, 0.24, 0.24, 0.2, '#8a6a5c'], [2.5, gl + 0.28, 0.26, 0.24, 0.17, '#7d8591']]) { P.heapOf(f, l, a, b, h, col, 24); for (let i = 0; i < 12; i++) { const t = hash(i, floor(f * 9), 4) * 6.28; const k = hash(i, 2, 5) * 0.8; m.turn([f + cos(t) * a * k, l + sin(t) * b * k, h * (1 - k * k) * 0.9], t, () => m.box(-0.045, 0.045, -0.014, 0.014, 0, 0.02, m.mat(['#a8765a', '#9aa6b2', '#c8503f', '#5f8fae'][i % 4], null, { gloss: 0.4 }))); } }
  if (level > 1) { const y = m.mat('#f2b32c', null, { gloss: 0.25 }); for (const f of [gf0, gf1]) { for (const d of [-0.16, 0.16]) m.tube([f, gl + 0.26 + d, 0], [f, gl + 0.26 + d * 0.3, 0.98], 0.022, 0.02, y, 6); m.box(f - 0.03, f + 0.03, gl + 0.06, gl + 0.46, 0.02, 0.06, y); } for (const d of [-0.05, 0.05]) m.box(gf0 - 0.1, gf1 + 0.1, gl + 0.26 + d - 0.018, gl + 0.26 + d + 0.018, 0.98, 1.07, y); const gx = 2.16; m.box(gx - 0.09, gx + 0.09, gl + 0.17, gl + 0.35, 1.07, 1.15, darkS); m.tube([gx, gl + 0.26, 0.56], [gx, gl + 0.26, 0.98], 0.006, 0.006, A.iron, 4); m.tube([gx, gl + 0.26, 0.5], [gx, gl + 0.26, 0.56], 0.13, 0.11, m.mat('#4a4f5b', (q) => { if (q.b < 0.02) q.r = ramp7('#d9402f'); }), 16); for (let i = 0; i < 6; i++) m.box(gx - 0.1 + i * 0.03, gx - 0.07 + i * 0.03, gl + 0.2 + (i % 3) * 0.04, gl + 0.24 + (i % 3) * 0.04, 0.43 + (i % 2) * 0.03, 0.5, m.mat('#9aa6b2')); }
  // oficinas de ladrillo
  const G = [3.3, 4.12, 3.5, 4.66];
  const br = A.brick('#a84a38', '#d8c2b0');
  const of = (a0, a1, k) => Q.facade(br, { z0: 0.05, fh: 0.36, rows: 2, a0, a1, n: k, W: 0.17, H: 0.2, y: 0.09, cols: 2, frame: '#3a3f4b', trim: '#e8dcc8', share: 0.7, office: true, skip: (i, r) => r === 0 && a0 > 3.4 && i === 1 });
  m.mass(...G, 0, 0.78); m.box(...G, 0, 0.76, br, { f: of(G[2], G[3], 4), l: of(G[0], G[1], 3) }); A.flatRoof(...G, 0.76, 0.06, br, A.membrane('#8d939c'), cream); K.hvac(3.56, 3.84, 0.76, 2); A.antenna(3.5, 4.44, 0.76, 0.36);
  A.door('f', G[1], G[2] + 1.5 * 0.29, 0.02, 0.17, 0.33, { color: '#3a3f4b', frame: cream, glass: true });
  // cuchara de colada sobre vía
  const steel = A.metal('#8d99a6', 0.6);
  for (const d of [-0.07, 0.07]) m.box(f1 + 0.06, 3.24, 1.78 + d - 0.008, 1.78 + d + 0.008, 0, 0.016, steel);
  m.box(3.0, 3.22, 1.66, 1.9, 0.05, 0.09, darkS); for (const [x, y] of [[3.05, -0.09], [3.17, -0.09], [3.05, 0.09], [3.17, 0.09]]) m.tube([x, 1.78 + y - 0.012, 0.035], [x, 1.78 + y + 0.012, 0.035], 0.032, 0.032, P.dark, 8); m.tube([3.11, 1.78, 0.09], [3.11, 1.78, 0.28], 0.075, 0.1, m.mat('#6a5a5c', null, { gloss: 0.2 }), 14, true, lava(0.6));
  if (!quiet) m.lamp([3.11, 1.9, 0.34], 0.7, 2.2, 0.5);
  truck(3.5, 2.56, 'dumper', '#f2a52c', { load: 'gravel' });
  for (const [f, l] of [[3.04, 0.4], [3.04, 0.66]]) { for (let i = 0; i < 3; i++) m.box(f - 0.12, f + 0.12, l - 0.1 + i * 0.07, l - 0.05 + i * 0.07, 0, 0.05, steel); for (let i = 0; i < 2; i++) m.box(f - 0.1, f + 0.1, l - 0.065 + i * 0.07, l - 0.015 + i * 0.07, 0.05, 0.1, steel); }
}
