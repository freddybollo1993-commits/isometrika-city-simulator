/**
 * ENSEÑANZA Y CIENCIA
 *   Escuela (3×3): amarilla con reloj y campana · de ladrillo con atrio de cristal · técnica de bloques y aletas de color.
 *   Universidad (6×6): clásica con cúpula · campus de ladrillo con torre del reloj · moderna de cubiertas verdes.
 *   Investigación (4×4): laboratorio de cristal · observatorio con telescopio · cúpula geodésica.
 */

import { hash, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit, FLOOR } from './facade-kit.js';
import { shrink } from './wreck-art.js';

export const SCHOOL_LOT_DESIGNS = ['Jardín', 'Huerto escolar', 'Juegos', 'Bicicletas'];
export const UNIVERSITY_LOT_DESIGNS = ['Arboleda', 'Aparcamiento', 'Estatua', 'Anfiteatro'];
export const RESEARCH_LOT_DESIGNS = ['Estanque', 'Aparcamiento eléctrico', 'Escultura de ADN', 'Huerto experimental'];

const fr = (v) => v - Math.floor(v);
const { floor, abs, sin, cos, min, max, PI, round, hypot } = Math;

function open(o, q) {
  const c = openLot(o, q);
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  c.grass = (f0, f1, l0, l1) => c.fl(f0, f1, l0, l1, (f, l, x, y) => (c.snowAt(x, y, 1) ? [244, 248, 252, 255] : hash(x, y, 5) < 0.2 ? [110, 172, 84, 255] : hash(x, y, 6) < 0.2 ? [146, 202, 110, 255] : [128, 190, 96, 255]));
  return c;
}
const level3 = (o) => max(1, min(3, o.level || 1));
const BIKES = ['#d9362c', '#2f6fd0', '#f2a93a', '#3f9a63', '#e9e4d6', '#7c5cc4'];

/** Cuerpo con zócalo, esquinas, ventanas en las dos caras de la calle y cornisa. Devuelve su altura. */
export function wing(c, [f0, f1, l0, l1], k, wall, q) {
  const { m, A, K, Q } = c;
  const FH = q.fh || 0.36;
  const zb = q.zb == null ? 0.08 : q.zb;
  const h = zb + k * FH + (q.extra || 0);
  const nf = q.nf || max(2, round((l1 - l0) / 0.3));
  const nl = q.nl || max(2, round((f1 - f0) / 0.3));
  const win = { fh: FH, W: 0.15, H: 0.21, y: 0.085, share: 0.65, frame: '#f8efdd', bars: 0.5, drapes: false, ...q.win };
  A.block(f0, f1, l0, l1, 0, h, wall, { base: q.base || A.stone('#8f8878', 0.055), baseH: zb, quoins: q.quoins });
  m.box(f0 + 0.08, f1 + 0.004, l0 + 0.08, l1 - 0.08, zb, h - 0.004, wall, { f: Q.facade(wall, { ...win, z0: zb, rows: k, a0: l0 + 0.08, a1: l1 - 0.08, n: nf, key: q.key || 1, skip: q.skipF }) });
  m.box(f0 + 0.08, f1 - 0.08, l0 + 0.08, l1 + 0.004, zb, h - 0.004, wall, { l: Q.facade(wall, { ...win, z0: zb, rows: k, a0: f0 + 0.08, a1: f1 - 0.08, n: nl, key: (q.key || 1) + 50, skip: q.skipL }) });
  if (q.trim) {
    m.group(() => { for (let r = 1; r < k; r++) m.box(f0 - 0.006, f1 + 0.018, l0 - 0.006, l1 + 0.018, zb + r * FH - 0.014, zb + r * FH + 0.014, q.trim); });
    if (q.cornice !== 0) K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], h - 0.05, q.trim, q.cornice || 0.8);
  }
  return h;
}

// ---------------------------------------------------------------------------
// Escuela
// ---------------------------------------------------------------------------

export function renderSchool(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderSchool({ ...o, S: 2 }), S);
  const level = level3(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 3, top: [[26, 33, 33], [20, 28, 28], [19, 24, 26]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, night, person, look } = c;
  fl(1.3, 2.74, 0.84, 1.3, tiles(['#e0c9a6', '#d3b8a0', '#cfd6dd'][kind], 0.16, 0.2, { bond: 0.5, moss: 1 }));
  fl(2.28, 2.74, 0, 1.3, c.asphalt);
  fl(1.3, 1.72, 1.3, 2.96, tiles(['#e0c9a6', '#d3b8a0', '#cfd6dd'][kind], 0.16, 0.2, { bond: 0.5, moss: 1 }));
  Q.court(1.74, 2.64, 1.62, 2.86, 'basket');
  [schoolYellow, schoolBrick, schoolTech][kind](c);
  Q.hoop(2.19, 1.64, 1, 'l'); Q.hoop(2.19, 2.84, -1, 'l');
  K.fence([0.2, 2.93], [2.7, 2.93], 0.34);
  A.hedge(0.1, 0.18, 0.12, 2.9, 0.18);
  Q.flag(1.84, 1.42, 1.05, ['#2f6fd0', '#f2c230', '#2f6fd0']);
  if (!night) c.truck(2.47, 0.55, 'schoolbus', '#facc15', { axis: 'l', scale: 0.82 });
  K.streetLamp(2.68, 1.42, 1.05, [0.2, 1]); K.streetLamp(1.64, 2.82, 1.05, [1, 0]); A.gardenLamp(2.2, 1.24, 0.46);
  // parcela junto a la entrada
  if (lot === 0) { A.tree(1.86, 0.34, 0.95, 'round'); A.flowers(1.6, 2.14, 0.6, 0.74, ['#f0506a', '#ffd23f', '#ffffff', '#c084fc'], 90); A.bench(2.1, 0.3, 'l'); } else if (lot === 1) {
    for (const [f, col, fl2] of [[1.66, '#4f9a45', '#e5463c'], [1.94, '#78aa4a', '#f2a93a']]) { m.box(f - 0.11, f + 0.11, 0.14, 0.74, 0, 0.07, A.wood('#8f5a34'), { top: m.mat('#5f4128') }); for (let i = 0; i < 4; i++) A.leaves([f, 0.22 + i * 0.145, 0.1], [0.085, 0.05, 0.05], col, { n: 34, leaf: 0.02, keep: A.cover(0.4), bloom: fl2, flowers: 7 }); }
    m.tube([2.16, 0.24, 0], [2.16, 0.24, 0.42], 0.01, 0.01, A.wood('#8f5a34'), 5); m.tube([2.16, 0.14, 0.3], [2.16, 0.34, 0.3], 0.008, 0.008, A.wood('#8f5a34'), 4); m.box(2.13, 2.19, 0.19, 0.29, 0.18, 0.33, m.mat('#d9534a', (q) => { if (fr(q.b / 0.05) < 0.4) q.r = ramp7('#f2e6d0'); })); m.ball([2.16, 0.24, 0.38], 0.035, m.mat('#e8c58a'), 6); m.tube([2.16, 0.24, 0.4], [2.16, 0.24, 0.47], 0.06, 0.012, m.mat('#c99a3f'), 8);
  } else if (lot === 2) { fl(1.5, 2.2, 0.1, 0.8, c.paint('#e0793f', 0.9)); Q.playTower(1.72, 0.36, 0); Q.seesaw(2.0, 0.68, 0.3); } else { for (let i = 0; i < 5; i++) A.bike(1.96, 0.2 + i * 0.12, 1.5, BIKES[i]); for (const [f, l] of [[1.76, 0.12], [1.76, 0.76], [2.16, 0.12], [2.16, 0.76]]) m.tube([f, l, 0], [f, l, 0.38], 0.01, 0.01, A.iron, 5); m.box(1.72, 2.2, 0.08, 0.8, 0.38, 0.405, A.seam('#3f86b8', 0.08)); }
  person(2.05, 1.06, { seed: 3, shirt: '#3f78c9', back: true }); person(2.24, 1.9, { seed: 5, shirt: '#e5463c' }); person(1.98, 2.3, { seed: 8, shirt: '#f2c230' }); person(2.4, 2.56, { seed: 11, shirt: '#3f9a63' }); person(1.62, 1.44, { seed: 13, shirt: '#8a5fd0', carry: 'bag' });
  if (look.snow < 0.5 && !night) m.ball([2.16, 2.12, 0.16], 0.03, m.mat('#f2702a'), 7);
  void lit;
  c.door = [1.7, 1.05];
  return c.finish();
}

/** Estuco amarillo, teja, torre central con reloj y campana. */
function schoolYellow(c) {
  const { m, A, K, Q, level, lit } = c;
  const wall = A.stucco('#f2c65a');
  const cream = m.mat('#fbf1dc');
  const tile = A.pantiles('#c95f3a');
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, quoins: cream, win: { frame: '#fbf1dc', shutters: '#3f86a8', trim: '#fbf1dc', W: 0.14 }, key: 3 };
  const h = wing(c, [0.3, 1.36, 0.25, 1.75], k, wall, { ...q, nf: 5, skipF: (i) => i === 2 });
  A.hip(0.3, 1.36, 0.25, 1.75, h + 0.01, 0.4, tile, { e: 0.07, edge: cream, ridge: '#a84e2e' });
  const kw = level === 1 ? 1 : 2;
  const hw = wing(c, [0.3, 1.26, 1.75, 2.66], kw, wall, { ...q, key: 7, nf: 3, nl: 3 });
  A.gable(0.3, 1.26, 1.75, 2.66, hw + 0.01, 0.32, 'l', tile, wall, { e: 0.07, g: 0.06, edge: cream, ridge: '#a84e2e' });
  // torre
  const [f0, f1, l0, l1] = [1.1, 1.56, 0.74, 1.28];
  const T = h + 0.5;
  A.block(f0, f1, l0, l1, 0, T, wall, { base: A.stone('#8f8878', 0.055), baseH: 0.08, quoins: cream });
  for (let r = 1; r < k; r++) A.win('f', f1, 1.01, 0.08 + r * 0.36 + 0.08, 0.2, 0.22, { cols: 2, frame: cream, arch: true });
  m.box(f0 - 0.01, f1 + 0.02, l0 - 0.01, l1 + 0.02, h, h + 0.035, cream);
  K.clock('f', f1, 1.01, h + 0.25, 0.15, '#fbf1dc'); K.clock('l', l1, 1.33, h + 0.25, 0.13, '#fbf1dc');
  K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], T - 0.03, cream, 0.8);
  for (const f of [f0 + 0.05, f1 - 0.05]) for (const l of [l0 + 0.07, l1 - 0.07]) m.box(f - 0.03, f + 0.03, l - 0.03, l + 0.03, T, T + 0.26, cream);
  const g = m.mat('#d9a441', null, { gloss: 1 }); m.tube([1.33, 1.01, T + 0.06], [1.33, 1.01, T + 0.19], 0.08, 0.045, g, 12); m.ball([1.33, 1.01, T + 0.19], 0.045, g, 6);
  m.box(f0 - 0.01, f1 + 0.01, l0, l1, T + 0.26, T + 0.29, cream); A.hip(f0, f1, l0, l1, T + 0.29, 0.3, tile, { e: 0.05, edge: cream, ridge: '#a84e2e', gutter: false });
  // entrada
  A.door('f', f1, 1.01, 0.05, 0.24, 0.32, { color: '#3f6f8a', glass: true, frame: cream, fan: true, lamp: false }); A.steps(f1, 0.84, 1.18, 0.05, cream, 2, 0.06);
  K.sign('f', f1, 1.01, 0.42, 0.46, 0.085, 'ESCUELA', { bg: '#3f6f8a', ink: '#ffffff', glow: true, d: 0.02 });
  for (const l of [0.5, 1.52]) { A.hedge(1.44, 1.52, l - 0.18, l + 0.18, 0.1); }
  if (level === 3) { // escalera de cristal y paneles
    m.mass(0.66, 1.0, 2.66, 2.88, 0, 0.9); m.box(0.5, 1.06, 2.66, 2.86, 0, hw + 0.06, Q.curtain({ z0: 0, fh: 0.38, cell: 0.14, frame: '#fbf1dc', share: 0.9 }), { top: cream }); m.box(0.48, 1.08, 2.66, 2.88, hw + 0.05, hw + 0.09, cream);
    A.solar([1.22, 1.86, hw + 0.06], [0, 0.17, 0], [-0.19, 0, 0.127], 4, 2);
  }
  if (lit) m.lamp([1.8, 1.01, 0.3], 0.9, 2);
}

/** Ladrillo y grandes ventanales, atrio de cristal a dos aguas y azoteas con jardín. */
function schoolBrick(c) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#b0553f', '#dabda2');
  const cream = m.mat('#f0e6d2');
  const white = m.mat('#eef2f4');
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, win: { W: 0.24, H: 0.23, y: 0.07, cols: 3, bars: 0.66, frame: '#f4f0e6' }, quoins: null };
  const h = wing(c, [0.3, 1.4, 0.25, 0.8], k, brick, { ...q, nf: 1, nl: 3, key: 11 });
  const h2 = wing(c, [0.3, 1.4, 1.3, 1.9], k, brick, { ...q, nf: 1, nl: 3, key: 13 });
  const green = level > 1 ? Q.turf : A.membrane('#8f979f');
  A.flatRoof(0.3, 1.4, 0.25, 0.8, h, 0.08, brick, green, cream); A.flatRoof(0.3, 1.4, 1.3, 1.9, h2, 0.08, brick, green, cream);
  // atrio
  const gm = Q.curtain({ z0: 0, fh: 0.4, cell: 0.13, tint: '#7fc0de', frame: '#f4f7f9', band: 0, share: 1, hall: true });
  const z = h - 0.1;
  m.mass(0.3, 1.52, 0.8, 1.3, 0, z);
  m.box(0.3, 1.5, 0.8, 1.3, 0, z, gm);
  const pk = z + 0.34;
  m.poly([[1.5, 0.8, z], [1.5, 1.3, z], [1.5, 1.05, pk]], gm, [[0.8, z], [1.3, z], [1.05, pk]], [1, 0, 0]);
  const rg = m.mat('#8fc8e4', (p) => { if (fr(p.a / 0.2) < 0.07 || fr(p.b / 0.18) < 0.07) { p.r = ramp7('#c4d6e4'); return; } if (lit) { p.r = ramp7('#f5c96a'); p.e = 4.8; } else p.t = c.night ? 1.4 : fr((p.a + p.b) * 1.6) < 0.25 ? 5 : 3.3; }, { pane: 1 });
  A.slope([0.3, 1.34, z - 0.02], [1.58, 1.34, z - 0.02], [1.58, 1.05, pk], [0.3, 1.05, pk], rg, white, 0.02); A.slope([0.3, 0.76, z - 0.02], [1.58, 0.76, z - 0.02], [1.58, 1.05, pk], [0.3, 1.05, pk], rg, white, 0.02);
  m.tube([0.3, 1.05, pk + 0.01], [1.6, 1.05, pk + 0.01], 0.018, 0.018, white, 6);
  Q.entrance('f', 1.502, 1.05, 0.01, 0.34, 0.33, '#f4f7f9'); m.box(1.5, 1.76, 0.8, 1.3, 0.37, 0.4, white); K.sign('f', 1.76, 1.05, 0.4, 0.48, 0.1, 'COLEGIO', { bg: '#b0442f', ink: '#ffffff', glow: true, d: 0.03 });
  for (const l of [0.83, 1.27]) m.tube([1.72, l, 0], [1.72, l, 0.37], 0.012, 0.012, white, 6);
  // taller con cubierta verde
  const hw = wing(c, [0.3, 1.2, 1.9, 2.68], level === 1 ? 1 : 2, brick, { ...q, nf: 2, nl: 2, key: 15 });
  A.flatRoof(0.3, 1.2, 1.9, 2.68, hw, 0.08, brick, level === 1 ? A.membrane('#8f979f') : Q.turf, cream);
  const garden = (zz, pts) => m.at([0, 0, zz], () => pts.forEach(([f, l, t]) => (t === 'b' ? A.bush(f, l, 0.1, '#5ca548', { bloom: '#ffd23f', flowers: 10 }) : t === 's' ? A.bench(f, l, 'f') : A.tree(f, l, 0.5, t))));
  if (level > 1) { garden(h, [[0.6, 0.5, 'round'], [1.1, 0.54, 'b']]); garden(h2, [[1.12, 1.6, 'blossom'], [0.66, 1.66, 'b']]); garden(hw, [[0.95, 2.4, 'round'], [0.6, 2.2, 's']]); } else { K.hvac(0.7, 0.52, h, 2, 'f', 0.8); K.hvac(0.7, 1.6, h2, 2, 'f', 0.8); K.skylight(0.5, 1.0, 2.1, 2.5, hw, 'f', 0.12); }
  if (level === 3) { m.box(0.5, 1.02, 2.68, 2.88, 0, hw + 0.1, Q.curtain({ z0: 0, fh: 0.38, cell: 0.13, frame: '#f4f7f9', share: 0.9 }), { top: white }); A.solar([0.6, 1.36, h2 + 0.03], [0, 0.2, 0], [-0.13, 0, 0.085], 2); A.solar([0.9, 1.36, h2 + 0.03], [0, 0.2, 0], [-0.13, 0, 0.085], 2); }
  for (const l of [0.5, 1.62]) A.hedge(1.46, 1.54, l - 0.2, l + 0.2, 0.1);
  if (lit) m.lamp([1.95, 1.05, 0.25], 0.9, 2);
}

/** Bloques desplazados, banda azul y aletas de colores; taller con dientes de sierra. */
function schoolTech(c) {
  const { m, A, K, Q, level, lit } = c;
  const con = A.concrete('#dfe4e9', 0.36, FLOOR);
  const white = m.mat('#f4f7f9');
  const blue = m.mat('#2468c0', null, { gloss: 0.4 });
  const COLORS = ['#2f8fe0', '#f2c230', '#f2803a', '#38b48a', '#e5463c'];
  const k = level === 1 ? 2 : 3;
  const roof = A.membrane('#98a1ab');
  for (let r = 0; r < k; r++) { // plantas corridas, una a cada lado
    const d = r % 2 ? 0.14 : 0;
    const [f0, f1, l0, l1] = [0.3, 1.34 + d, 0.25 + (r === 2 ? 0.3 : 0), 1.72 + (r % 2 ? 0.16 : 0)];
    const z = r * 0.38;
    m.mass(f0, f1, l0, l1, z, z + 0.38);
    m.box(f0, f1, l0, l1, z, z + 0.38, r === 1 ? blue : con, { f: Q.curtain({ z0: z, fh: 0.38, cell: 0.14, tint: '#79b8dc', frame: '#e8eef3', band: 0.22, share: 0.7 }), l: Q.curtain({ z0: z, fh: 0.38, cell: 0.14, tint: '#79b8dc', frame: '#e8eef3', band: 0.22, share: 0.7 }), top: r < k - 1 ? Q.turf : roof });
    m.box(f0 - 0.01, f1 + 0.03, l0 - 0.01, l1 + 0.03, z + 0.345, z + 0.4, r === 1 ? blue : white, { top: r < k - 1 && r > 0 ? Q.turf : r === k - 1 ? roof : white });
    if (r) m.box(f0, f1 + 0.02, l0, l1 + 0.02, z - 0.02, z + 0.02, white);
    m.group(() => { const n = round((l1 - l0) / 0.14); for (let i = 1; i < n; i++) if (r > 0) { const l = l0 + ((l1 - l0) * i) / n; m.box(f1, f1 + 0.06, l - 0.01, l + 0.01, z + 0.02, z + 0.345, m.mat(COLORS[(i * 2 + r) % 5])); } const g = round((f1 - f0) / 0.14); for (let i = 1; i < g; i++) if (r > 0) { const f = f0 + ((f1 - f0) * i) / g; m.box(f - 0.01, f + 0.01, l1, l1 + 0.06, z + 0.02, z + 0.345, m.mat(COLORS[(i * 2 + r + 1) % 5])); } });
  }
  const h = k * 0.38 + 0.02;
  Q.entrance('f', 1.345, 1.05, 0.01, 0.36, 0.33, '#e8eef3');
  m.box(1.46, 1.72, 0.78, 1.32, 0.38, 0.415, blue); for (const l of [0.82, 1.28]) m.tube([1.68, l, 0], [1.68, l, 0.38], 0.013, 0.013, white, 6);
  K.sign('f', 1.72, 1.05, 0.415, 0.48, 0.1, 'TECNICA', { bg: '#2468c0', ink: '#ffffff', glow: true, d: 0.03 });
  Q.icon('f', 1.36 + (k > 2 ? 0 : 0.14), 0.52, h + 0.16, 0.26, 'atom', { bg: '#2468c0', ink: '#ffffff', ink2: '#f2c230' });
  Q.solarField(0.42, 1.2, 0.95, 1.6, h); if (level > 1) { K.hvac(0.5, 0.74, h, 1); } else K.hvac(0.55, 0.5, h, 2);
  // taller: dientes de sierra
  const hw = level === 1 ? 0.5 : 0.72;
  const [a, b, l0, l1] = [0.3, 1.24, 1.9, 2.66];
  m.mass(a, b, l0, l1, 0, hw + 0.1);
  const side = A.cladding || A.concrete('#8fa0b2', 0.2, 0.4);
  m.box(a, b, l0, l1, 0, hw, side, { f: m.mat('#8fa0b2', (q) => { q.s = fr(q.a / 0.05) < 0.3 ? -0.7 : 0.1; if (q.b > hw - 0.09) q.r = ramp7('#2468c0'); }), l: Q.curtain({ z0: 0.08, fh: hw - 0.1, cell: 0.17, tint: '#79b8dc', frame: '#5d6b7a', band: 0.2, share: 0.7 }) });
  K.roller('f', b, 2.3, 0.42, 0.36, '#f2c230', { z: 0.01 });
  const n = 3; const s = (l1 - l0) / n;
  const gl = m.mat('#8fc8e4', (q) => { if (fr(q.a / 0.15) < 0.1) { q.r = ramp7('#f4f7f9'); return; } if (lit) { q.r = ramp7('#f5c96a'); q.e = 5; } else q.t = c.night ? 1.4 : fr((q.a + q.b) * 2) < 0.3 ? 5 : 3.2; }, { pane: 1 });
  const metal = A.seam('#7c8a9a', 0.1);
  for (let i = 0; i < n; i++) { const [p, r] = [l0 + i * s, l0 + (i + 1) * s]; m.poly([[a, r, hw], [b, r, hw], [b, r, hw + 0.2], [a, r, hw + 0.2]], gl, null, [0, 1, 0]); m.poly([[a, p, hw], [b, p, hw], [b, r, hw + 0.2], [a, r, hw + 0.2]], metal); m.poly([[b, p, hw], [b, r, hw], [b, r, hw + 0.2]], m.mat('#8fa0b2'), null, [1, 0, 0]); m.box(a - 0.02, b + 0.02, r - 0.02, r + 0.02, hw + 0.19, hw + 0.215, white); }
  if (level === 3) { m.box(0.52, 0.86, 1.88, 2.16, hw, h + 0.1, Q.curtain({ z0: 0, fh: 0.38, cell: 0.14, share: 0.9 }), { top: white }); const d = Q.dome(0.62, 0.6, h, 0.2, { drum: 0.08, wall: white, top: A.metal('#c3d0dc', 0.5), lantern: false, win: false, spire: 0, ribs: 8 }); void d; }
  if (lit) m.lamp([1.9, 1.05, 0.25], 0.9, 2);
}

// ---------------------------------------------------------------------------
// Universidad
// ---------------------------------------------------------------------------

export function renderUniversity(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderUniversity({ ...o, S: 2 }), S);
  const level = level3(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 6, top: [[14, 21, 24], [19, 26, 28], [8, 9, 12]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, person } = c;
  const path = tiles(['#dccfb6', '#d3b79c', '#d3dae1'][kind], 0.18, 0.18, { bond: kind === 2 ? 0 : 0.5, moss: 1 });
  fl(1.9, 5.74, 2.78, 3.22, path);
  fl(2.02, 2.34, 0.5, 4.8, path);
  fl(3.8, 4.1, 0.3, 4.84, path);
  fl(3.3, 4.6, 2.35, 3.65, (f, l, x, y) => (hypot(f - 3.95, l - 3) < 0.64 ? path(f, l, x, y) : null));
  [uniClassic, uniBrick, uniModern][kind](c);

  // campo de fútbol
  if (level > 1) { Q.court(2.66, 5.5, 4.82, 5.78, 'soccer'); Q.goal(2.72, 5.3, 1); Q.goal(5.44, 5.3, -1); for (const [f, l] of [[2.7, 4.74], [5.46, 4.74]]) K.streetLamp(f, l, 1.3, [0, 1]); K.fence([2.6, 5.88], [5.56, 5.88], 0.26); } else { for (const [f, l, t] of [[2.8, 5.2, 'round'], [3.4, 5.5, 'tall'], [4.5, 5.3, 'round'], [5.2, 5.5, 'blossom']]) A.tree(f, l, 1.1, t); A.bench(4.9, 4.94, 'f'); }
  // eje: fuente y alineación de árboles
  Q.fountain(3.95, 3.0, 0.36, 2);
  const tk = ['tall', 'round', 'round'][kind];
  for (const f of [2.66, 3.12, 4.78, 5.28]) for (const l of [2.56, 3.44]) if (f !== 4.78 || l < 3) A.tree(f, l, f < 3.5 ? 0.85 : 0.95, tk);
  for (const f of [4.55, 5.05, 5.5]) for (const l of [2.72, 3.28]) A.gardenLamp(f, l, 0.46);
  for (const [f, l] of [[3.95, 2.42], [3.95, 3.58]]) A.bench(f, l, 'f');
  for (const [l0, l1] of [[2.44, 2.7], [3.3, 3.56]]) A.flowers(4.4, 4.52, l0, l1, ['#f0506a', '#ffd23f', '#ffffff'], 90);
  for (const [f, l, t] of [[2.9, 3.98, 'round'], [3.4, 4.4, 'blossom'], [4.5, 4.36, 'round'], [5.3, 4.3, 'tall']]) A.tree(f, l, 1.1, t);
  Q.flag(2.5, 3.9, 1.2, [['#8a2433', '#f2e3c0', '#8a2433'], ['#1f5f46', '#f2c230', '#1f5f46'], ['#2468c0', '#f4f7f9', '#38b48a']][kind]);
  if (level < 2) { A.tree(2.8, 0.7, 1.15, 'round'); A.tree(3.3, 1.3, 1, 'blossom'); A.bench(3.0, 1.0, 'f'); }
  A.hedge(0.16, 0.26, 0.2, 5.8, 0.18); c.clear(2.5, 5.6, 0.12, 0.2, (a, b) => A.hedge(a, b, 0.12, 0.2, 0.18));
  A.tree(0.6, 5.3, 1.2, 'round'); A.tree(1.3, 5.5, 1.05, 'tall');
  // parcela delantera
  if (lot === 0) { for (const [f, l, t] of [[4.7, 0.6, 'round'], [5.3, 1.0, 'blossom'], [4.7, 1.5, 'tall'], [5.3, 1.9, 'round'], [4.6, 2.1, 'round']]) A.tree(f, l, 1.1, t); A.bench(5.0, 1.3, 'l'); } else if (lot === 1) {
    fl(4.62, 5.74, 0.3, 1.5, c.asphalt); for (const l of [0.58, 0.2 + 0.38 * 2, 0.58 + 0.38 * 2, 1.34 + 0.0]) fl(4.68, 5.28, l - 0.008, l + 0.008, c.paint('#f2f4f6'));
    c.drive(); for (let i = 0; i < 3; i++) if (hash(c.seed, i, 91) < (c.night ? 0.3 : 0.8)) c.car(4.98, 0.39 + i * 0.38, c.carColors[floor(hash(c.seed, i, 92) * c.carColors.length)]); A.tree(5.2, 1.9, 1, 'round'); A.hedge(4.66, 5.6, 1.56, 1.64, 0.12);
  } else if (lot === 2) { const r = tiles('#cfc6b4', 0.14, 0.14, { moss: 1 }); fl(4.5, 5.6, 0.6, 1.9, (f, l, x, y) => (hypot((f - 5.05) / 0.5, (l - 1.25) / 0.6) < 1 ? r(f, l, x, y) : null)); Q.statue(5.05, 1.25, 1.5); for (let i = 0; i < 6; i++) { const t = (i / 6) * 2 * PI + 0.5; A.bush(5.05 + cos(t) * 0.42, 1.25 + sin(t) * 0.5, 0.09, i % 2 ? '#5ca548' : '#3f8a4c', i % 2 ? { bloom: '#f0506a', flowers: 10 } : {}); } } else { // anfiteatro de gradas
    const st = A.stone('#d3c9b6', 0.08); const [cf, cl] = [5.2, 1.3]; for (let r = 0; r < 4; r++) { const R = 0.42 + r * 0.14; const n = 12; m.group(() => { for (let i = 0; i < n; i++) { const [t, u] = [PI * (0.62 + (i / n) * 0.76), PI * (0.62 + ((i + 1) / n) * 0.76)]; const P = (q, k) => [cf + cos(q) * k, cl + sin(q) * k]; m.slab([P(u, R), P(t, R), P(t, R + 0.15), P(u, R + 0.15)], 0, 0.06 + r * 0.065, st); } }); } m.tube([cf, cl, 0], [cf, cl, 0.05], 0.3, 0.3, A.deck('#b98a5c', 0.05), 22); person(5.2, 1.3, { seed: 41, shirt: '#8a2433' }); }
  const kids = ['#3f78c9', '#e8703a', '#f4f4f0', '#3f9a63', '#8a5fd0', '#d9362c'];
  [[2.5, 3.0], [3.1, 2.94], [4.8, 3.06], [3.96, 2.2], [3.96, 3.9], [5.2, 2.94], [2.2, 4.1], [2.2, 1.7]].forEach(([f, l], i) => person(f, l, { seed: 30 + i, shirt: kids[i % 6], carry: i % 3 ? undefined : 'bag', back: i % 2 === 0 }));
  if (lit) m.lamp([3.95, 3, 0.4], 1.6, 1.4);
  c.door = [2.3, 3.0];
  return c.finish();
}

/** Clásica: piedra clara y pizarra, gran pórtico y cúpula de cobre; biblioteca y facultad. */
function uniClassic(c) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#b3604a', '#dcc0a6');
  const stone = A.stone('#e2d6bd', 0.1);
  const cream = m.mat('#f3e9d4');
  const slate = A.shingles('#56657c', 0.05, 0.06);
  const copper = A.seam('#5fa08c', 0.07);
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, quoins: cream, win: { arch: true, bars: 0, W: 0.14, H: 0.23 } };
  for (const [l0, l1, key] of [[1.3, 2.5, 21], [3.5, 4.7, 23]]) { const h = wing(c, [0.5, 1.74, l0, l1], k, brick, { ...q, key }); A.hip(0.5, 1.74, l0, l1, h + 0.01, 0.42, slate, { e: 0.07, edge: cream, ridge: '#3f4d62' }); for (const l of [l0 + 0.32, l1 - 0.32]) A.dormer('f', 1.62, l, h + 0.06, 0.2, 0.17, 0.26, slate, cream, { edge: cream }); A.chimney(1.0, (l0 + l1) / 2, h + 0.3, h + 0.64, 0.13, 0.2, brick, cream, 2, false); }
  const h = wing(c, [0.46, 1.84, 2.5, 3.5], k, stone, { ...q, extra: 0.14, key: 25, skipF: (i, r) => r < 2 && i > 0 && i < 2, nf: 3 });
  A.flatRoof(0.46, 1.84, 2.5, 3.5, h, 0.08, stone, A.membrane('#8a8f96'), cream);
  m.box(0.72, 1.58, 2.57, 3.43, h, h + 0.12, stone, { top: cream }); m.mass(0.8, 1.5, 2.65, 3.35, h, h + 0.6);
  Q.dome(1.15, 3.0, h + 0.12, 0.38, { drum: 0.26, wall: cream, top: copper, rise: 1.0, ribs: 16, spire: 0.3 });
  Q.portico(1.84, 2.54, 3.46, 0.36, 0.1, 0.62, 6, cream, slate, { rise: 0.24, r: 0.04 });
  A.door('f', 1.85, 3.0, 0.1, 0.24, 0.4, { color: '#5a2a24', fan: true, frame: cream, lamp: false });
  K.sign('f', 2.2, 3.0, 0.725, 0.86, 0.085, 'UNIVERSIDAD', { bg: '#8a2433', ink: '#ffe9b0', glow: true, d: 0.02 });
  Q.icon('f', 2.235, 3.0, 0.915, 0.14, 'book', { ink: '#8a2433', ink2: '#d9a441', d: 0.01 });
  if (level > 1) { const hl = wing(c, [2.44, 3.6, 0.34, 1.2], 2, stone, { ...q, key: 27, win: { ...q.win, W: 0.17, H: 0.27, y: 0.05 } }); A.hip(2.44, 3.6, 0.34, 1.2, hl + 0.01, 0.34, slate, { e: 0.07, edge: cream, ridge: '#3f4d62' }); A.door('l', 1.2, 3.02, 0.03, 0.18, 0.32, { color: '#5a2a24', frame: cream, fan: true, lamp: false }); K.sign('l', 1.204, 3.02, 0.4, 0.66, 0.08, 'BIBLIOTECA', { bg: '#8a2433', ink: '#ffe9b0', d: 0.02, glow: true }); }
  if (level === 3) { const hf = wing(c, [0.5, 2.0, 0.34, 1.16], 3, brick, { ...q, key: 29 }); A.hip(0.5, 2.0, 0.34, 1.16, hf + 0.01, 0.34, slate, { e: 0.07, edge: cream, ridge: '#3f4d62' }); m.box(0.9, 1.3, 1.14, 1.32, 0.42, 0.72, Q.curtain({ z0: 0.42, fh: 0.3, cell: 0.12, share: 1, frame: '#f3e9d4' }), { top: copper }); }
  if (lit) m.lamp([2.4, 3, 0.4], 1.2, 2);
}

/** Campus de ladrillo: hastiales escalonados, arcos y una gran torre del reloj. */
function uniBrick(c) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#a3493a', '#d6ae92');
  const cream = m.mat('#efe3cb');
  const slate = A.shingles('#4f6a5f', 0.05, 0.06);
  const copper = A.seam('#4f9a86', 0.06);
  const k = level === 1 ? 2 : 3;
  const q = { trim: cream, win: { W: 0.16, H: 0.23, y: 0.07, frame: '#f4ead4', trim: '#efe3cb', arch: true, bars: 0 } };
  const crow = (w, a, half, z, rise) => { const n = 4; for (let i = 0; i < n; i++) { const s = half * (1 - i / n); m.box(w - 0.1, w + 0.014, a - s, a + s, z + (rise * i) / n - 0.02, z + (rise * (i + 1)) / n, brick); m.box(w - 0.12, w + 0.03, a - s - 0.012, a + s + 0.012, z + (rise * (i + 1)) / n, z + (rise * (i + 1)) / n + 0.025, cream); } };
  // nave larga y tres hastiales a la calle
  const h = wing(c, [0.5, 1.6, 1.3, 4.7], k, brick, { ...q, key: 31, nf: 11 });
  A.gable(0.5, 1.6, 1.3, 4.7, h + 0.01, 0.5, 'l', slate, brick, { e: 0.06, g: 0.03, edge: cream, ridge: '#3a5248' });
  for (const [l, key] of [[1.72, 33], [4.28, 35]]) { const g = wing(c, [1.3, 1.92, l - 0.4, l + 0.4], k, brick, { ...q, key, nf: 2, nl: 2, cornice: 0 }); A.gable(1.06, 1.9, l - 0.4, l + 0.4, g, 0.5, 'f', slate, brick, { e: 0.03, g: 0, edge: cream, ridge: '#3a5248' }); crow(1.92, l, 0.42, g, 0.6); A.win('f', 1.935, l, g + 0.06, 0.18, 0.24, { cols: 2, frame: cream, arch: true }); }
  for (const l of [2.24, 3.76]) A.dormer('f', 1.5, l, h + 0.06, 0.22, 0.18, 0.28, slate, cream, { edge: cream });
  for (const l of [2.3, 3.7]) A.chimney(0.85, l, h + 0.26, h + 0.76, 0.12, 0.24, brick, cream, 3, false);
  // torre del reloj
  const [f0, f1, l0, l1] = [1.34, 1.98, 2.68, 3.32];
  const T = h + 0.98;
  A.block(f0, f1, l0, l1, 0, T, brick, { base: A.stone('#8f8878', 0.055), baseH: 0.1, quoins: cream });
  for (let r = 1; r < k; r++) { for (const a of [2.88, 3.12]) A.win('f', f1, a, 0.1 + r * 0.38, 0.13, 0.24, { cols: 1, frame: cream, arch: true }); A.win('l', l1, 1.8, 0.1 + r * 0.38, 0.13, 0.24, { cols: 1, frame: cream, arch: true }); }
  for (const z of [h + 0.02, h + 0.5, T - 0.03]) m.box(f0 - 0.015, f1 + 0.025, l0 - 0.015, l1 + 0.025, z, z + 0.035, cream);
  for (const [s, w, a] of [['f', f1, 3.0], ['l', l1, 1.66]]) K.clock(s, w, a, h + 0.28, 0.17, '#efe3cb');
  const bell = (side, w, a) => m.onWall(side, w, () => { for (const s of [-0.13, 0.13]) { const im = m.mat(lit ? '#f5c96a' : '#3a3038', (p) => { if (lit) p.e = 4.4; else p.t = 0.8 + fr(p.b / 0.05) * 1.4; if (fr(p.b / 0.05) < 0.35 && !lit) { p.r = ramp7('#8a6a50'); p.t = 2; } const d = hypot(p.a - a - s, max(0, p.b - h - 0.8)); if (d > 0.07) return false; return undefined; }, { holes: 1 }); m.poly([[a + s - 0.07, 0.008, h + 0.58], [a + s + 0.07, 0.008, h + 0.58], [a + s + 0.07, 0.008, h + 0.88], [a + s - 0.07, 0.008, h + 0.88]], im, [[a + s - 0.07, h + 0.58], [a + s + 0.07, h + 0.58], [a + s + 0.07, h + 0.88], [a + s - 0.07, h + 0.88]], [0, 1, 0]); } });
  bell('f', f1, 3.0); bell('l', l1, 1.66);
  for (const f of [f0 + 0.03, f1 - 0.03]) for (const l of [l0 + 0.03, l1 - 0.03]) { m.box(f - 0.05, f + 0.05, l - 0.05, l + 0.05, T, T + 0.16, cream); m.tube([f, l, T + 0.16], [f, l, T + 0.34], 0.05, 0.006, copper, 6); }
  A.hip(f0 + 0.04, f1 - 0.04, l0 + 0.04, l1 - 0.04, T + 0.02, 0.7, copper, { e: 0.02, edge: cream, ridge: '#3f7f6e', gutter: false });
  m.tube([1.66, 3, T + 0.7], [1.66, 3, T + 0.95], 0.01, 0.004, m.mat('#d9a441', null, { gloss: 1 }), 5);
  // portal
  m.box(f1, f1 + 0.14, 2.78, 3.22, 0, 0.56, cream); A.door('f', f1 + 0.14, 3, 0.05, 0.24, 0.38, { color: '#1f4a3a', fan: true, frame: cream, lamp: false }); A.steps(f1 + 0.14, 2.82, 3.18, 0.05, cream, 2, 0.07); A.gable(f1, f1 + 0.15, 2.78, 3.22, 0.56, 0.16, 'f', copper, cream, { e: 0.03, g: 0.02, edge: cream, gutter: false });
  K.sign('f', f1 + 0.14, 3, 0.46, 0.43, 0.07, 'CAMPUS', { bg: '#1f5f46', ink: '#ffe9b0', glow: true, d: 0.02 });
  if (level > 1) { const hl = wing(c, [2.44, 3.6, 0.34, 1.2], 2, brick, { ...q, key: 37, win: { ...q.win, W: 0.18, H: 0.27, y: 0.05 } }); A.gable(2.44, 3.6, 0.34, 1.2, hl + 0.01, 0.4, 'f', slate, brick, { e: 0.06, g: 0.04, edge: cream, ridge: '#3a5248' }); A.door('l', 1.2, 3.02, 0.03, 0.18, 0.32, { color: '#1f4a3a', frame: cream, fan: true, lamp: false }); K.sign('l', 1.204, 3.02, 0.4, 0.66, 0.08, 'BIBLIOTECA', { bg: '#1f5f46', ink: '#ffe9b0', d: 0.02, glow: true }); A.win('f', 3.6, 0.77, hl + 0.06, 0.16, 0.18, { cols: 2, frame: cream, arch: true }); }
  if (level === 3) { const hf = wing(c, [0.5, 1.9, 0.34, 1.12], 3, brick, { ...q, key: 39 }); A.gable(0.5, 1.9, 0.34, 1.12, hf + 0.01, 0.4, 'f', slate, brick, { e: 0.06, g: 0, edge: cream, ridge: '#3a5248' }); crow(1.9, 0.73, 0.4, hf, 0.5); A.solar([1.5, 1.14, hf + 0.05], [-0.17, 0, 0], [0, -0.19, 0.19], 5, 1); }
  if (lit) m.lamp([2.4, 3, 0.35], 1.2, 2);
}

/** Moderna: barras de cristal y madera bajo praderas inclinadas, con un auditorio redondo en medio. */
function uniModern(c) {
  const { m, A, K, Q, level, lit } = c;
  const white = m.mat('#f2f6f8', null, { gloss: 0.3 });
  const wood = A.wood('#c08a55');
  const k = level === 1 ? 2 : 3;
  const H = k * 0.38;
  const bar = (l0, l1, h, f0 = 0.5, f1 = 1.8, flip = 1) => {
    const [za, zb] = flip > 0 ? [h * 0.55, h + 0.12] : [h + 0.12, h * 0.55];
    m.mass(f0, f1, l0, l1, 0, h);
    const cur = Q.curtain({ z0: 0, fh: 0.38, cell: 0.16, tint: '#76c0e0', frame: '#eef3f6', band: 0.16, share: 0.7 });
    m.poly([[f1, l0, 0], [f1, l1, 0], [f1, l1, zb], [f1, l0, zb]], cur, [[l0, 0], [l1, 0], [l1, zb], [l0, zb]], [1, 0, 0]);
    m.poly([[f0, l1, 0], [f1, l1, 0], [f1, l1, zb], [f0, l1, za]], cur, [[f0, 0], [f1, 0], [f1, zb], [f0, za]], [0, 1, 0]);
    // pradera inclinada con su canto blanco
    const e = 0.1; const sl = (zb - za) / (f1 - f0); const z = (f) => za + sl * (f - f0);
    const P = [[f0 - 0.02, l0 - e], [f1 + 0.24, l0 - e], [f1 + 0.24, l1 + e], [f0 - 0.02, l1 + e]];
    m.poly(P.map(([f, l]) => [f, l, z(f) + 0.06]), Q.turf, P.map(([f, l]) => [f, l]), [-sl, 0, 1]);
    m.group(() => { const t = 0.08; m.poly([[P[1][0], P[1][1], z(P[1][0]) + 0.07], [P[2][0], P[2][1], z(P[1][0]) + 0.07], [P[2][0], P[2][1], z(P[1][0]) - t + 0.05], [P[1][0], P[1][1], z(P[1][0]) - t + 0.05]], white, null, [1, 0, 0]); m.poly([[P[3][0], P[3][1], z(f0) + 0.07], [P[2][0], P[2][1], z(P[2][0]) + 0.07], [P[2][0], P[2][1], z(P[2][0]) - t + 0.05], [P[3][0], P[3][1], z(f0) - t + 0.05]], white, null, [0, 1, 0]); m.poly([[P[0][0], P[0][1], z(f0) + 0.05 - t], [P[1][0], P[1][1], z(P[1][0]) + 0.05 - t], [P[2][0], P[2][1], z(P[2][0]) + 0.05 - t], [P[3][0], P[3][1], z(f0) + 0.05 - t]], white, null, [0, 0, -1]); });
    m.group(() => { const n = round((l1 - l0) / 0.16); for (let i = 0; i <= n; i++) { const l = l0 + ((l1 - l0) * i) / n; m.box(f1 + 0.02, f1 + 0.09, l - 0.011, l + 0.011, 0.38, zb + sl * 0.1, wood); } });
    for (const l of [l0 + 0.04, l1 - 0.04]) m.tube([f1 + 0.19, l, 0], [f1 + 0.19, l, z(f1 + 0.19)], 0.016, 0.016, white, 7);
    m.at([0, 0, 0], () => { for (const [a, b] of [[0.3, 0.3], [0.7, 0.7]]) { const [f, l] = [f0 + (f1 - f0) * a, l0 + (l1 - l0) * b]; m.at([0, 0, z(f) + 0.05], () => A.bush(f, l, 0.1, '#4f9a4c', { bloom: ['#f9a8d4', '#ffd23f'][a > 0.5 ? 1 : 0], flowers: 10 })); } });
    if (level === 3) { const n = floor((l1 - l0 - 0.3) / 0.2); A.solar([f0 + 0.95, l0 + 0.15, z(f0 + 0.95) + 0.09], [0, 0.2, 0], [-0.2, 0, -0.2 * sl], n, 2); }
  };
  bar(1.3, 2.44, H); bar(3.56, 4.7, H);
  // auditorio
  const R = 0.66; const [cf, cl] = [1.42, 3.0]; const h = H + 0.06;
  m.mass(cf - R, cf + R, cl - R, cl + R, 0, h);
  m.tube([cf, cl, 0], [cf, cl, 0.44], R - 0.06, R - 0.06, Q.curtain({ z0: 0, fh: 0.44, cell: 0.19, tint: '#76c0e0', frame: '#eef3f6', band: 0, share: 1, hall: true }), 32);
  const fins = m.mat('#c08a55', (q) => { const g = fr(q.a / 0.075); if (g > 0.55) { q.r = ramp7(lit ? '#f0b85a' : '#54463c'); if (lit) q.e = 4.4; else q.t = 1.2; } else q.s = g < 0.12 ? 1 : 0; });
  m.tube([cf, cl, 0.44], [cf, cl, h], R, R, fins, 36); m.tube([cf, cl, 0.42], [cf, cl, 0.47], R + 0.03, R + 0.03, white, 36); m.tube([cf, cl, h], [cf, cl, h + 0.06], R + 0.05, R + 0.05, white, 36, true, Q.turf);
  const d = Q.dome(cf, cl, h + 0.06, 0.26, { drum: 0.06, wall: white, top: m.mat('#8fc8e4', (q) => { if (lit) { q.r = ramp7('#f5c96a'); q.e = 4.8; } }, { gloss: 1 }), lantern: false, ribs: 12, win: false, spire: 0, rise: 0.6 }); void d;
  Q.entrance('f', cf + R - 0.055, 3.0, 0.01, 0.4, 0.36, '#eef3f6'); m.box(cf + R - 0.1, cf + R + 0.3, 2.68, 3.32, 0.42, 0.455, white); for (const l of [2.72, 3.28]) m.tube([cf + R + 0.25, l, 0], [cf + R + 0.25, l, 0.42], 0.014, 0.014, white, 7);
  K.sign('f', cf + R + 0.3, 3.0, 0.455, 0.62, 0.11, 'CAMPUS', { bg: '#2468c0', ink: '#ffffff', glow: true, d: 0.03 });
  if (level > 1) { // mediateca: cubo de cristal sobre base de madera
    m.mass(2.44, 3.6, 0.34, 1.2, 0, 0.84); m.box(2.5, 3.5, 0.4, 1.1, 0, 0.36, A.planks('#c08a55', 0.05), { l: Q.curtain({ z0: 0, fh: 0.36, cell: 0.16, share: 1, band: 0, frame: '#eef3f6' }) }); m.box(2.44, 3.62, 0.34, 1.22, 0.36, 0.86, Q.curtain({ z0: 0.36, fh: 0.25, cell: 0.13, tint: '#76c0e0', frame: '#eef3f6', share: 0.8, band: 0.12 })); A.flatRoof(2.42, 3.64, 0.32, 1.24, 0.86, 0.06, white, Q.turf, white); m.at([0, 0, 0.87], () => { A.tree(3.2, 0.7, 0.5, 'round'); A.bush(2.8, 0.9, 0.1, '#5ca548', { bloom: '#ffffff', flowers: 9 }); }); K.sign('l', 1.22, 3.02, 0.4, 0.8, 0.1, 'MEDIATECA', { bg: '#2468c0', ink: '#ffffff', glow: true, d: 0.03 });
  }
  if (level === 3) bar(0.34, 1.12, 0.9, 0.5, 1.8);
  if (lit) m.lamp([2.5, 3, 0.35], 1.2, 2);
}

// ---------------------------------------------------------------------------
// Centro de investigación
// ---------------------------------------------------------------------------

export function renderResearch(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderResearch({ ...o, S: 2 }), S);
  const level = level3(o);
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 4, top: [[19, 28, 29], [18, 25, 25], [8, 9, 20]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, night, look, person, free } = c;
  const pave = tiles(['#d3dae1', '#d9d3c6', '#d6dcd6'][kind], 0.26, 0.26, { moss: 1, vary: 0.4 });
  fl(0.3, 3.74, 1.5, 2.1, pave); fl(1.9, 2.36, 0.3, 3.7, pave);
  const p0 = lot === 1 ? 2.25 : 2.85;
  fl(2.72, 3.74, p0, 3.76, c.asphalt); c.drive();
  for (let l = p0; l < 3.78; l += 0.38) fl(2.78, 3.34, l - 0.008, l + 0.008, c.paint('#f2f4f6'));
  [labGlass, labObservatory, labGeodesic][kind](c);
  // coches eléctricos
  for (let i = 0; i < 4; i++) { const l = p0 + 0.19 + i * 0.38; if (l < 3.7 && hash(c.seed, i, 95) < (night ? 0.25 : 0.65)) c.car(3.05, l, c.carColors[floor(hash(c.seed, i, 96) * c.carColors.length)]); if (l < 3.7 && (lot === 1 || i % 2 === 0)) Q.charger(2.66, l); }
  if (level > 1) {
    greenhouse(c, 0.5, 1.5, 2.66, 3.4);
    Q.dish(2.28, 3.24, 0, 0.3, 0.34, 0.75, 0.9);
  } else { A.tree(0.9, 3.0, 1.15, 'round'); A.tree(1.6, 3.4, 1, 'pine'); A.tree(0.6, 3.6, 0.95, 'pine'); A.bush(1.3, 2.8, 0.12); }
  // parcela: centro del jardín delantero (el acelerador de nivel 3 lo rodea)
  const [cf, cl] = [3.0, 0.92];
  if (level === 3) { // anillo del acelerador
    const R = 0.62; const n = 40; const shell = m.mat('#c9d4de', (q) => { const t = Math.atan2(q.l - cl, q.f - cf); const g = fr((t / (2 * PI)) * 20); if (g < 0.16) q.r = ramp7('#4f7fb0'); else if (g < 0.24) q.s = -1; if (lit && g < 0.16) q.e = 5; }, { gloss: 0.6 });
    m.path(Array.from({ length: n + 1 }, (_, i) => [cf + cos((i / n) * 2 * PI) * R, cl + sin((i / n) * 2 * PI) * R, 0.13]), 0.052, shell, 9);
    for (let i = 0; i < 10; i++) { const t = (i / 10) * 2 * PI; m.box(cf + cos(t) * R - 0.03, cf + cos(t) * R + 0.03, cl + sin(t) * R - 0.03, cl + sin(t) * R + 0.03, 0, 0.1, m.mat('#5d6b7a')); }
    m.box(2.3, 2.5, 0.74, 1.1, 0, 0.3, m.mat('#f2f6f8'), { top: m.mat('#2468c0') }); if (lit) m.lamp([cf, cl, 0.3], 1.8, 1.4);
    turbine(c, 0.24, 3.72, 1.9);
  } else { A.hedge(2.42, 3.62, 0.12, 0.2, 0.15); A.tree(2.44, 0.5, 0.95, kind === 1 ? 'pine' : 'round'); A.tree(3.5, 0.44, 0.9, 'round'); }
  if (lot === 0) { const P = Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * 2 * PI; const k = 1 + 0.12 * sin(t * 2 + 1); return [cf + cos(t) * 0.36 * k, cl + sin(t) * 0.36 * k]; }); const st = A.stone('#b9b2a6', 0.05); P.forEach(([f, l], i) => m.ball([f, l, 0.012], [0.05 + hash(i, 1, 4) * 0.03, 0.05, 0.04], st, 5)); m.slab(P, 0.004, 0.016, m.mat(['#174f66', '#226c84', '#358ca2', '#55adbd', '#7cc6d0', '#aee0e6', '#ffffff'], (q) => { const w = fr(hypot(q.f - 2.9, q.l - 0.8) * 9 + 0.4 * sin(q.f * 20)); q.s = w < 0.12 ? 0.9 : -0.9; if (look.snow > 0.6) { q.r = ramp7('#d6e8f4'); q.s = 0; } }, { snow: 0, edge: 0.4 })); if (look.snow < 0.6) for (const [f, l] of [[2.9, 0.84], [3.1, 1.02]]) m.tube([f, l, 0.016], [f, l, 0.024], 0.045, 0.045, m.mat('#4f9a5c'), 9); } else if (lot === 1) { A.bush(cf, cl, 0.14); A.bush(cf + 0.2, cl + 0.16, 0.11, '#5ca548', { bloom: '#ffffff', flowers: 12 }); A.bush(cf - 0.2, cl + 0.14, 0.1, '#5ca548', { bloom: '#f9a8d4', flowers: 12 }); } else if (lot === 2) { // ADN
    m.tube([cf, cl, 0], [cf, cl, 0.08], 0.26, 0.24, A.stone('#c3c8cf', 0.06), 20); const a = m.mat('#2f8fe0', (q) => { if (lit) q.e = 4; }, { gloss: 0.8 }); const b = m.mat('#f2803a', (q) => { if (lit) q.e = 4; }, { gloss: 0.8 }); const H = 0.95; const at = (t, s) => [cf + cos(t * 9 + s) * 0.14, cl + sin(t * 9 + s) * 0.14, 0.08 + t * H]; for (const [s, q] of [[0, a], [PI, b]]) m.path(Array.from({ length: 30 }, (_, i) => at(i / 29, s)), 0.02, q, 6); for (let i = 1; i < 14; i++) m.tube(at(i / 14, 0), at(i / 14, PI), 0.01, 0.01, m.mat('#f2f6f8'), 5); if (lit) m.lamp([cf, cl, 0.5], 1.1, 1.8);
  } else { for (let i = 0; i < 4; i++) { const [f, l] = [cf - 0.17 + (i % 2) * 0.34, cl - 0.17 + floor(i / 2) * 0.34]; m.box(f - 0.13, f + 0.13, l - 0.13, l + 0.13, 0, 0.07, A.wood('#8f5a34'), { top: m.mat('#5f4128') }); A.leaves([f, l, 0.11], [0.11, 0.11, 0.06], ['#4f9a45', '#9ac05a', '#5ca548', '#3f8a6a'][i], { n: 60, leaf: 0.022, keep: A.cover(0.4), bloom: ['#e5463c', '#f2a93a', '#c084fc', '#ffffff'][i], flowers: 9 }); m.tube([f + 0.1, l + 0.1, 0], [f + 0.1, l + 0.1, 0.2], 0.006, 0.006, m.mat('#2f8fe0'), 4); } }
  A.bench(3.56, 1.44, 'l'); for (const [f, l] of [[2.5, 1.5], [3.3, 1.5], [2.5, 2.14], [3.3, 2.14]]) if (free(f, l)) A.gardenLamp(f, l, 0.5);
  const coat = { shirt: '#f6f8fa', pants: '#5d6b7a' };
  person(2.3, 1.8, { ...coat, seed: 3 }); person(3.0, 1.72, { ...coat, seed: 6, carry: 'bag' }); person(3.44, 1.94, { seed: 9, shirt: '#3f78c9' }); person(2.1, 2.7, { ...coat, seed: 12 });
  c.door = [2.1, 1.8];
  return c.finish();
}

function turbine({ m, A }, f, l, h) {
  const w = m.mat('#f2f6f8', null, { gloss: 0.3 });
  m.tube([f, l, 0], [f, l, h], 0.04, 0.02, w, 9); m.tube([f - 0.06, l, h + 0.01], [f + 0.08, l, h + 0.01], 0.03, 0.026, w, 8); m.ball([f + 0.1, l, h + 0.01], 0.032, w, 6);
  for (let i = 0; i < 3; i++) { const t = (i / 3) * 2 * PI + 0.5; const e = [cos(t), sin(t)]; const p = [-e[1], e[0]]; const P = (r, s) => [f + 0.1, l + e[0] * r + p[0] * s, h + 0.01 + e[1] * r + p[1] * s]; m.poly([P(0.02, -0.014), P(0.12, -0.035), P(0.52, -0.006), P(0.52, 0.006), P(0.1, 0.018), P(0.02, 0.014)], w, null, [1, 0, 0.1]); }
  void A;
}

/** Invernadero de cristal a dos aguas con bancales. */
function greenhouse(c, f0, f1, l0, l1) {
  const { m, A, Q, lit } = c;
  const w = m.mat('#eef2f2'); const [h, r] = [0.3, 0.24]; const mid = (l0 + l1) / 2;
  for (let i = 0; i < 3; i++) { const l = l0 + 0.13 + i * 0.24; m.box(f0 + 0.08, f1 - 0.08, l - 0.07, l + 0.07, 0, 0.09, A.wood('#a8703f'), { top: m.mat('#5f4128') }); for (let k = 0; k < 4; k++) A.leaves([f0 + 0.2 + (k * (f1 - f0 - 0.4)) / 3, l, 0.15], [0.1, 0.06, 0.07], ['#4f9a45', '#78aa4a', '#5ca548'][i], { n: 40, leaf: 0.022, evergreen: true, bloom: ['#e5463c', '#f2a93a', '#c084fc'][i], flowers: 7 }); }
  const n = 5; m.group(() => { for (let i = 0; i <= n; i++) { const f = f0 + ((f1 - f0) * i) / n; for (const l of [l0, l1]) { m.box(f - 0.01, f + 0.01, l - 0.01, l + 0.01, 0, h, w); m.tube([f, l, h], [f, mid, h + r], 0.008, 0.008, w, 4); } } for (const l of [l0, l1]) m.tube([f0, l, h], [f1, l, h], 0.01, 0.01, w, 4); m.tube([f0, mid, h + r], [f1, mid, h + r], 0.012, 0.012, w, 5); });
  const g = Q.pane; m.poly([[f0, l1, 0], [f1, l1, 0], [f1, l1, h], [f0, l1, h]], g, null, [0, 1, 0]); m.poly([[f1, l0, 0], [f1, l1, 0], [f1, l1, h], [f1, mid, h + r], [f1, l0, h]], g, null, [1, 0, 0]); m.poly([[f0, l1, h], [f1, l1, h], [f1, mid, h + r], [f0, mid, h + r]], g, null, [0, 0.5, 0.8]); m.poly([[f0, l0, h], [f1, l0, h], [f1, mid, h + r], [f0, mid, h + r]], g, null, [0, -0.5, 0.8]);
  m.mass(f0, f1, l0, l1, 0, h);
  if (lit) m.lamp([(f0 + f1) / 2, mid, 0.25], 1.1, 2.2);
}

/** Laboratorio de cristal: dos cuerpos cruzados, tubo de instalaciones, cúpulas y antenas. */
function labGlass(c) {
  const { m, A, K, Q, level, lit } = c;
  const white = m.mat('#f2f6f9', null, { gloss: 0.3 });
  const roof = A.membrane('#a3abb4');
  const k = level === 1 ? 2 : 3;
  const H = 0.44 + (k - 1) * 0.37;
  const [f0, f1, l0, l1] = [0.45, 1.74, 0.45, 2.4];
  m.mass(f0, f1, l0, l1, 0, H);
  m.box(f0 + 0.06, f1 - 0.1, l0 + 0.06, l1 - 0.1, 0, 0.44, Q.curtain({ z0: 0, fh: 0.44, cell: 0.17, tint: '#86c8e2', frame: '#f2f6f9', band: 0, share: 1, hall: true }));
  m.box(f0, f1, l0, l1, 0.44, H, Q.curtain({ z0: 0.44, fh: 0.37, cell: 0.145, tint: '#62b2e4', frame: '#dce8f0', band: 0.18, share: 0.7 }), { top: roof });
  for (let r = 0; r <= k - 1; r++) m.box(f0 - 0.01, f1 + 0.05, l0 - 0.01, l1 + 0.05, 0.44 + r * 0.37 - 0.03, 0.44 + r * 0.37 + 0.015, white, { top: r === k - 1 ? roof : white });
  for (const l of [0.5, 1.15, 2.34]) m.tube([f1 - 0.03, l, 0], [f1 - 0.03, l, 0.42], 0.03, 0.03, white, 9); for (const f of [0.6, 1.1]) m.tube([f, l1 - 0.03, 0], [f, l1 - 0.03, 0.42], 0.03, 0.03, white, 9);
  A.flatRoof(f0, f1 + 0.04, l0, l1 + 0.04, H, 0.07, white, roof, white);
  // torre de ascensor naranja
  const or = m.mat('#f2803a', (q) => { if (fr(q.b / 0.37) < 0.03) q.s = -0.8; }); m.box(f1 - 0.2, f1 + 0.14, 2.06, 2.34, 0, H + 0.34, or, { top: white, f: m.mat('#f2803a', (q) => { const d = abs(q.a - 2.2); if (d < 0.05 && q.b > 0.1 && q.b < H + 0.22) { if (lit) { q.r = ramp7('#ffe2a0'); q.e = 5; } else { q.r = ramp7('#7fb6d8'); q.t = c.night ? 1.4 : 3.6; } } else if (fr(q.b / 0.37) < 0.03) q.s = -0.8; }) });
  Q.icon('l', 2.34, f1 - 0.03, H + 0.16, 0.24, 'atom', { ink: '#ffffff', ink2: '#ffe2a0' });
  Q.entrance('f', f1 - 0.095, 1.68, 0.01, 0.4, 0.36, '#f2f6f9'); m.box(f1 - 0.1, f1 + 0.3, 1.42, 1.94, 0.38, 0.415, white); K.sign('f', f1 + 0.3, 1.68, 0.415, 0.5, 0.11, 'CIENCIA', { bg: '#2468c0', ink: '#ffffff', glow: true, d: 0.03 });
  // azotea
  const dm = { drum: 0.08, wall: white, top: A.metal('#cfdbe6', 0.6), lantern: false, win: false, spire: 0.14, ribs: 12 };
  Q.dome(0.82, 0.86, H, 0.25, dm); if (level > 1) Q.dome(1.38, 0.82, H, 0.17, { ...dm, spire: 0 }); Q.mast(0.7, 1.9, H, 0.62 + level * 0.08, 0.06, '#f2803a'); K.hvac(1.24, 1.5, H, 2); if (level === 3) Q.dish(1.3, 1.1, H, 0.17, 0.2); else A.dish(1.3, 1.15, H);
  for (const [l, a] of [[1.34, 0], [1.44, 0]]) m.path([[0.5, l, H + 0.05], [0.9, l, H + 0.05], [0.9, l + 0.5, H + 0.05]], 0.022, A.metal('#aab6c2', 0.6), 6), void a;
  if (lit) m.lamp([2.2, 1.68, 0.25], 1, 2.2);
}

/** Observatorio: zócalo blanco y gran cúpula giratoria abierta, con el telescopio asomado. */
function labObservatory(c) {
  const { m, A, K, Q, level, lit, o } = c;
  const wall = A.stucco('#f1ece1');
  const white = m.mat('#fbf8f0');
  const steel = A.metal('#c9d4df', 0.7);
  const k = level === 1 ? 1 : 2;
  const q = { trim: white, win: { frame: '#3d5a86', W: 0.22, H: 0.18, y: 0.1, cols: 3, bars: 0 }, base: A.stone('#9aa3ae', 0.06) };
  const h = wing(c, [0.45, 1.8, 0.45, 2.3], k, wall, { ...q, key: 41, nf: 5, skipF: (i, r) => r === 0 && i === 3 });
  A.flatRoof(0.45, 1.8, 0.45, 2.3, h, 0.07, wall, A.membrane('#a3a9ae'), white);
  const [f, l, R, D] = [1.1, 1.14, 0.56, 0.38];
  m.mass(f - R, f + R, l - R, l + R, h, h + D + R);
  m.tube([f, l, h], [f, l, h + D], R, R, m.mat('#f1ece1', (p) => { const x = fr((p.a / (2 * PI * R)) * 14); const t = p.b / D; if (t > 0.3 && t < 0.72 && abs(x - 0.5) < 0.3) { if (lit) { p.r = ramp7('#f5c96a'); p.e = 5; } else { p.r = ramp7('#6fa6cf'); p.t = c.night ? 1.2 : 3 + (x < 0.45 ? 1 : 0); } } else p.s = t > 0.9 || t < 0.1 ? 0.7 : 0; }), 32);
  m.tube([f, l, h + D - 0.02], [f, l, h + D + 0.04], R + 0.04, R + 0.04, m.mat('#3d5a86'), 32);
  // cúpula abierta hacia el espectador
  const open = !(o.closed || o.suspended);
  const dir = PI / 4;
  const inSlit = (p) => { const a = Math.atan2(p.l - l, p.f - f) - dir; const r = hypot(p.f - f, p.l - l); return abs(sin(a)) * r < 0.13 && cos(a) * r > -0.1; };
  m.ball([f, l, h + D + 0.03], [R, R, R], m.mat('#dfe7ee', (p) => { if (open && inSlit(p)) return false; const g = fr((Math.atan2(p.l - l, p.f - f) / (2 * PI)) * 20); p.s = g < 0.08 ? -0.9 : g < 0.16 ? 0.5 : 0; if (fr((p.z - h) / 0.16) < 0.06) p.s -= 0.7; }, { gloss: 0.5, holes: 1 }), 18, [0, PI / 2]);
  if (open) {
    m.ball([f, l, h + D + 0.02], [R * 0.9, R * 0.9, R * 0.9], m.mat('#4a5a78', (p) => { p.t = 1.2 + max(0, p.z - h - D) * 1.6; if (lit) { p.r = ramp7('#a34a3a'); p.e = 2.4; } }), 14, [0, PI / 2]);
    const u = [cos(dir) * 0.5, sin(dir) * 0.5, 0.866]; const P = (t) => [f + u[0] * t, l + u[1] * t, h + D + 0.1 + u[2] * t];
    m.tube(P(0.16), P(0.82), 0.085, 0.085, m.mat('#f2f6f8', (p) => { if (p.b > 0.56 || (p.b > 0.2 && p.b < 0.25)) p.r = ramp7('#2f6fd0'); }, { gloss: 0.5 }), 14); m.tube(P(0.82), P(0.85), 0.098, 0.098, m.mat('#39404f'), 14, true, m.mat('#1d2a44', (p) => { const d = hypot(p.a, p.b); p.t = d < 0.05 ? 3 : 1; }, { gloss: 1 }));
    // raíles de la compuerta
    for (const s of [-0.15, 0.15]) m.path(Array.from({ length: 9 }, (_, i) => { const t = 0.05 + (i / 8) * 1.5; const r = Math.sqrt(max(0, R * R - s * s)) + 0.012; return [f + cos(dir) * r * cos(t) - sin(dir) * s, l + sin(dir) * r * cos(t) + cos(dir) * s, h + D + 0.03 + r * sin(t)]; }), 0.018, steel, 5);
  }
  A.door('f', 1.804, 1.74, 0.02, 0.22, 0.32, { color: '#3d5a86', glass: true, frame: white, lamp: false }); m.box(1.8, 2.04, 1.5, 1.98, 0.38, 0.415, white); K.sign('f', 2.04, 1.74, 0.415, 0.48, 0.1, 'ASTROS', { bg: '#1f2f5f', ink: '#ffe2a0', glow: true, d: 0.03 });
  // segundo cúpula pequeña y escalera de caracol
  if (level > 1) { Q.dome(0.78, 1.98, h, 0.2, { drum: 0.14, wall: white, top: A.metal('#cfdbe6', 0.6), lantern: false, win: false, spire: 0, ribs: 12 }); }
  if (level === 3) { m.mass(0.45, 1.3, 2.3, 2.56, 0, 0.6); Q.mast(1.56, 2.1, h, 0.66, 0.06, '#3d5a86'); Q.dish(1.52, 0.66, h, 0.17, 0.18); } else A.dish(1.6, 2.12, h);
  if (lit) m.lamp([2.1, 1.74, 0.25], 1, 2);
}

/** Cúpula geodésica: triángulos de vidrio sobre una falda verde, con módulos blancos alrededor. */
function labGeodesic(c) {
  const { m, A, K, Q, level, lit, night } = c;
  const white = m.mat('#f2f6f8', null, { gloss: 0.3 });
  const [f, l, R] = [1.16, 1.3, [0.78, 0.84, 0.84][level - 1]];
  m.mass(f - R * 0.8, f + R * 0.8, l - R * 0.8, l + R * 0.8, 0, R);
  m.tube([f, l, 0], [f, l, 0.12], R + 0.1, R + 0.03, A.stone('#c3c8cf', 0.06), 36, true, Q.turf);
  const rows = 7;
  const g = m.mat('#8fc8dc', (p) => {
    const t = Math.atan2(p.l - l, p.f - f) / (2 * PI) + 0.5;
    const el = Math.asin(min(1, max(0, (p.z - 0.12) / R))) / (PI / 2);
    const row = min(rows - 1, floor(el * rows));
    const y = el * rows - row;
    const n = max(5, round(22 * cos(((row + 0.5) / rows) * (PI / 2))));
    const x = t * n + (row % 2) * 0.5;
    const ix = floor(x); const u = x - ix;
    const up = abs(u - 0.5) < (1 - y) / 2; // triángulo derecho o invertido
    const d = up ? min((1 - y) / 2 - abs(u - 0.5), y * 0.6) : min(abs(u - 0.5) - (1 - y) / 2, (1 - y) * 0.6);
    p.g = 0;
    if (d < 0.055) { p.r = ramp7('#e9eff3'); p.s = 0.4 + ((p.l - l) * 0.75 - (p.f - f) * 0.6) / R * 1.5; return; }
    const id = hash(ix % n, row * 2 + (up ? 1 : 0), 17);
    p.g = 1;
    if (id < 0.07 && !lit) { p.r = ramp7('#f2b23a'); p.s = 0.3; p.g = 0; return; }
    if (lit && id > 0.34) { p.r = ramp7(id > 0.8 ? '#ffe2a0' : '#f0b85a'); p.e = 3.4 + id * 1.8; return; }
    p.r = ramp7(p.z < 0.12 + R * 0.34 && id > 0.35 ? '#5f9f6a' : '#6fb6d8');
    p.t = night ? 0.9 + id : max(0.8, 2.6 + id * 1.7 + ((p.l - l) * 0.75 - (p.f - f) * 0.6) / R * 1.5);
  }, { pane: 2, gloss: 0.7, edge: 0.6 });
  m.ball([f, l, 0.12], [R, R, R], g, 20, [0, PI / 2]);
  // vestíbulo abovedado hacia la calle
  const V = { f0: f + R * 0.72, f1: f + R + 0.34, w: 0.28 };
  m.mass(V.f0, V.f1, 1.52, 2.08, 0, 0.4);
  m.box(V.f0 - 0.1, V.f1, 1.52, 2.08, 0, 0.42, white, { l: Q.curtain({ z0: 0, fh: 0.42, cell: 0.14, band: 0.1, share: 0.9, frame: '#f4f7f9' }) }); m.box(V.f0 - 0.1, V.f1 + 0.04, 1.49, 2.11, 0.42, 0.47, white, { top: Q.turf });
  Q.entrance('f', V.f1 + 0.002, 1.8, 0.01, 0.38, 0.34, '#f4f7f9'); K.sign('f', V.f1 + 0.04, 1.8, 0.47, 0.54, 0.11, 'BIOSFERA', { bg: '#2f8f5f', ink: '#ffffff', glow: true, d: 0.03 });
  // módulos redondos
  const pod = (pf, pl, r, h) => { m.mass(pf - r, pf + r, pl - r, pl + r, 0, h); m.tube([pf, pl, 0], [pf, pl, h], r, r, Q.curtain({ z0: 0, fh: h, cell: 0.13, tint: '#76c0e0', frame: '#f4f7f9', band: 0.2, share: 0.8 }), 20); m.tube([pf, pl, h], [pf, pl, h + 0.05], r + 0.03, r + 0.03, white, 20, true, Q.turf); };
  pod(0.62, 2.36, 0.24, 0.44); if (level > 1) { pod(1.16, 2.44, 0.2, 0.6); m.box(0.8, 1.0, 2.34, 2.46, 0.18, 0.36, Q.curtain({ z0: 0.18, fh: 0.18, cell: 0.1, band: 0, share: 1 }), { top: white }); }
  if (level === 3) { pod(2.0, 0.66, 0.22, 0.8); Q.mast(0.62, 2.36, 0.5, 0.7, 0.05, '#2f8f5f'); } else A.dish(0.62, 2.36, 0.5);
  A.solar([0.36, 0.3, 0.05], [0, 0.17, 0], [-0.12, 0, 0.1], 4);
  if (lit) m.lamp([V.f1 + 0.25, 1.8, 0.25], 1, 2.2);
}
