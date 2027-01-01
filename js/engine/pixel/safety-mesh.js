/**
 * SEGURIDAD Y SALUD
 *   Comisaría (3×3): moderna de paneles blancos y azul · clásica de piedra con pórtico y farolas azules · de barrio, ladrillo.
 *   Bomberos (3×3): parque de ladrillo con portones de arco y torre · moderno de cristal y amarillo · hormigón con franja roja.
 *   Hospital (5×5): moderno en blanco y verde · histórico de ladrillo con cúpula · de cristal, curvo.
 * Las entradas de patrullas, autobombas y ambulancias son las de parking-plan.js.
 */

import { hash, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit, FLOOR } from './facade-kit.js';
import { shrink } from './wreck-art.js';

export const POLICE_LOT_DESIGNS = ['Jardín', 'Aparcamiento', 'Plaza', 'Garita'];
export const FIRE_LOT_DESIGNS = ['Jardín', 'Aparcamiento', 'Plaza con campana', 'Maniobras'];
export const HOSPITAL_LOT_DESIGNS = ['Jardín', 'Aparcamiento', 'Estanque', 'Pérgola'];

const fr = (v) => v - Math.floor(v);
const { floor, abs, sin, cos, min, max, PI, round } = Math;

function open(o, q) {
  const c = openLot(o, q);
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  return c;
}
const slots = (c, n, draw) => { for (let i = 0; i < n; i++) draw(i, hash(c.seed, i, 68), c.carColors[floor(hash(c.seed, i, 67) * c.carColors.length)]); };

// ---------------------------------------------------------------------------
// Comisaría
// ---------------------------------------------------------------------------

const NAVY = '#1e4fb0';

export function renderPolice(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderPolice({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 3, top: [[19, 26, 26], [24, 34, 36], [23, 30, 31]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, free, person } = c;
  fl(0, 2.74, 0, 3, tiles(['#d3d9e0', '#cfc7b8', '#d3c8ba'][kind], [0.3, 0.24, 0.16][kind], [0.3, 0.24, 0.32][kind], { bond: kind === 2 ? 0.5 : 0, moss: 1, vary: 0.45 }));
  const back = level === 3 ? 1.28 : 0.55;
  fl(back, 2.74, 1.96, 2.86, c.asphalt);
  for (let f = 2.66; f > back + 0.05; f -= 0.38) fl(f - 0.008, f + 0.008, 2.05, 2.8, c.paint('#f2f4f6'));
  if (lot === 0) { fl(2.14, 2.66, 0.12, 0.72, (f, l, x, y) => c.tiles('#8fbf6a', 9, 9)(f, l, x, y)); }
  if (lot === 1) { fl(2.04, 2.74, 0.1, 0.9, c.asphalt); for (const l of [0.12, 0.5, 0.88]) fl(2.06, 2.66, l - 0.007, l + 0.007, c.paint('#f2f4f6')); }
  c.drive();
  [policeModern, policeClassic, policeBrick][kind](c);

  // --- patio de patrullas ---
  const cars = level + 1;
  for (let i = 0; i < cars; i++) {
    const f = 2.47 - i * 0.38;
    if (f < back + 0.15) break;
    if (c.night && !lit && i) continue;
    c.truck(f, 2.43, 'police', '#1e3a8a', { axis: 'l', lights: lit, scale: 0.95 });
    if (level === 3) Q.charger(f, 2.9);
  }
  if (level < 3) { // perrera con su valla
    const wood = A.boards('#3f6fb0', 0.05);
    m.box(0.16, 0.42, 2.2, 2.46, 0, 0.17, wood, { f: m.mat('#3f6fb0', (q) => { if (abs(q.a - 2.33) < 0.05 && q.b < 0.12) { q.r = ramp7('#1d2433'); q.t = 1; } }) });
    A.gable(0.16, 0.42, 2.2, 2.46, 0.17, 0.1, 'f', A.shingles('#8a4a3a'), wood, { e: 0.03, g: 0.03, gutter: false });
    K.fence([0.5, 2.04], [0.5, 2.86], 0.28); K.fence([0.08, 2.86], [0.5, 2.86], 0.28);
    K.skip(0.24, 2.68, '#1e4fb0');
  }
  A.hedge(0.6, 2.62, 2.9, 2.97, 0.17);
  // barrera
  m.box(2.64, 2.7, 1.88, 1.94, 0, 0.2, m.mat(NAVY));
  const bar = m.mat('#ffffff', (q) => { if (fr(q.b / 0.09) < 0.5) q.r = ramp7('#d9362c'); });
  if (o.closed) m.tube([2.67, 1.92, 0.17], [2.67, 2.8, 0.17], 0.011, 0.011, bar, 5); else m.tube([2.67, 1.92, 0.17], [2.67, 2.3, 0.62], 0.011, 0.011, bar, 5);

  // --- delante ---
  Q.flag(1.98, 0.2, 1.05, ['#2f6fd0', '#f7f8f6', '#2f6fd0']);
  const stone = A.stone('#b9c0c9', 0.06);
  const cap = m.mat('#e4e8ec');
  if (lot === 0) { A.hedge(2.12, 2.66, 0.08, 0.14, 0.14); A.hedge(2.6, 2.66, 0.14, 0.72, 0.14); A.tree(2.36, 0.42, 1, 'round'); A.flowers(2.2, 2.56, 0.58, 0.7, ['#3f78c9', '#ffffff', '#ffd23f'], 90); A.bench(2.36, 1.52, 'l'); } else if (lot === 1) {
    slots(c, 2, (i, h, color) => { if (h < (c.night ? 0.3 : 0.8)) c.car(2.36, 0.31 + i * 0.38, color); }); A.lowWall(2.36, 2.62, 1.34, 1.72, 0.08, stone, cap); m.at([0, 0, 0.08], () => { A.bush(2.49, 1.44, 0.09); A.bush(2.49, 1.62, 0.09, '#5ca548', { bloom: '#ffffff', flowers: 10 }); });
  } else if (lot === 2) { Q.fountain(2.34, 0.5, 0.24, 1); A.bench(2.34, 1.58, 'l'); } else {
    const w = m.mat('#eef2f6'); m.box(2.24, 2.48, 1.52, 1.76, 0, 0.13, w); m.box(2.24, 2.48, 1.52, 1.76, 0.13, 0.33, Q.curtain({ z0: 0.13, fh: 0.2, cell: 0.12, band: 0, share: 1, frame: '#eef2f6' })); m.box(2.2, 2.52, 1.48, 1.8, 0.33, 0.37, m.mat(NAVY)); if (lit) m.lamp([2.6, 1.64, 0.2], 0.7, 1.6);
    for (const l of [0.25, 0.45, 0.65]) K.bollard(2.6, l, 0.14, '#1e4fb0');
  }
  if (free(2.58, 1.2)) for (const l of [0.8, 1.34]) K.bollard(2.62, l, 0.13, '#3b4658');
  K.streetLamp(2.66, 0.06, 1.05, [1, 0.1]); K.streetLamp(2.56, 1.84, 1.05, [0.1, 1]);
  const cop = { shirt: '#1e3a8a', pants: '#1f2a44' };
  person(2.05, 0.86, { ...cop, seed: 3 }); person(1.5, 2.14, { ...cop, seed: 6 }); person(2.3, 1.18, { seed: 9, shirt: '#e8a22c', carry: 'bag' });
  c.door = [1.95, 1.05];
  return c.finish();
}

const shieldGlow = ({ m, lit }, f, l, z) => { if (lit) m.lamp([f, l, z], 0.9, 1.6); };

/** Moderna: volumen blanco en voladizo, franja azul, ventanas corridas y pilar con el escudo. */
function policeModern(c) {
  const { m, A, K, Q, level, lit } = c;
  const white = A.concrete('#eef2f6', 0.34, FLOOR);
  const pure = m.mat('#f6f8fa');
  const blue = m.mat(NAVY, null, { gloss: 0.5 });
  const roof = A.membrane('#9aa3ae');
  const [f0, f1, l0, l1] = [0.35, 1.72, 0.3, 1.8];
  const n = level === 1 ? 1 : 2;
  m.mass(f0, f1, l0, l1, 0, 0.42 + n * FLOOR);
  m.box(f0 + 0.05, f1 - 0.1, l0 + 0.05, l1 - 0.1, 0, 0.42, Q.curtain({ z0: 0, fh: 0.42, cell: 0.16, tint: '#7fb6d8', frame: '#3d5a86', band: 0.08, share: 0.95, hall: true }));
  m.box(f0 + 0.04, f1 - 0.085, l0 + 0.04, l1 - 0.085, 0, 0.05, A.stone('#7d8794', 0.05));
  for (const l of [0.4, 1.68]) m.box(f1 - 0.07, f1 - 0.02, l - 0.03, l + 0.03, 0, 0.42, pure); for (const f of [0.5, 1.1]) m.box(f - 0.03, f + 0.03, l1 - 0.07, l1 - 0.02, 0, 0.42, pure);
  Q.entrance('f', f1 - 0.09, 1.05, 0.01, 0.36, 0.33, '#3d5a86');
  const q = { z0: 0.46, H: 0.16, y: 0.11, cols: 2, bars: 0, frame: '#3d5a86', trim: null, sill: '#ffffff', share: 0.7, drapes: false, office: true };
  const z1 = 0.42 + n * FLOOR + 0.03;
  m.box(f0, f1, l0, l1, 0.42, z1, white, { f: Q.facade(white, { ...q, a0: l0 + 0.08, a1: l1 - 0.08, n: 6, rows: n, W: 0.216 }), l: Q.facade(white, { ...q, a0: f0 + 0.08, a1: f1 - 0.08, n: 6, rows: n, W: 0.195 }), top: roof });
  m.group(() => { for (let i = 0; i < n; i++) m.box(f0, f1 + 0.02, l0, l1 + 0.02, 0.42 + i * FLOOR, 0.42 + i * FLOOR + 0.075, blue); });
  A.flatRoof(f0 - 0.01, f1 + 0.02, l0 - 0.01, l1 + 0.02, z1, 0.08, pure, roof, pure);
  // pilar azul con el escudo
  const [p0, p1] = [1.38, 1.66];
  m.box(f1 - 0.12, f1 + 0.12, p0, p1, 0, z1 + 0.34, blue, { top: pure }); m.box(f1 + 0.1, f1 + 0.125, p0 - 0.01, p1 + 0.01, z1 + 0.3, z1 + 0.35, pure);
  Q.icon('f', f1 + 0.12, (p0 + p1) / 2, z1 + 0.14, 0.24, 'shield', { ink: '#ffffff', ink2: '#f2c230' });
  Q.icon('l', p1, f1, z1 + 0.14, 0.2, 'shield', { ink: '#ffffff', ink2: '#f2c230' });
  K.sign('f', f1 + 0.02, 0.84, 0.44, 0.78, 0.15, 'POLICIA', { bg: NAVY, ink: '#ffffff', glow: true, d: 0.03 });
  shieldGlow(c, f1 + 0.3, 1.5, z1);
  m.box(f1 - 0.05, f1 + 0.2, 0.8, 1.3, 0.385, 0.42, pure);
  if (level === 3) { // ala de cristal y helipuerto
    m.mass(0.35, 1.18, 1.8, 2.5, 0, 0.84);
    m.box(0.35, 1.18, 1.8, 2.5, 0, 0.84, Q.curtain({ cell: 0.14, fh: 0.42, tint: '#6fb0e0', frame: '#eef2f6', share: 0.7 }), { top: roof }); A.flatRoof(0.34, 1.2, 1.8, 2.52, 0.84, 0.06, pure, roof, pure); Q.solarField(0.46, 1.1, 1.9, 2.42, 0.85);
    const zt = Q.helipad(1.06, 0.96, z1, 0.5, 0.14, '#4f5f78'); if (lit || !c.night) Q.helicopter(1.06, 0.96, zt, NAVY, 0.4);
  } else { K.hut(0.45, 0.78, 0.4, 0.76, z1, 0.24, white, blue); K.hvac(0.62, 1.16, z1, 2); Q.mast(0.62, 1.62, z1, 0.62, 0.06, '#1e4fb0'); K.skylight(1.0, 1.3, 0.5, 1.0, z1, 'l', 0.08); A.dish(1.1, 1.3, z1); }
}

/** Clásica: piedra almohadillada, pórtico de columnas, reloj, mansarda de pizarra y farolas azules. */
function policeClassic(c) {
  const { m, A, K, Q, level, lit } = c;
  const stone = A.stone('#cabda4', 0.1);
  const cream = m.mat('#ece2cd');
  const slate = A.shingles('#56657c', 0.05, 0.06);
  const gold = m.mat('#d9a441', null, { gloss: 0.9 });
  const [f0, f1, l0, l1] = [0.35, 1.5, 0.3, 1.8];
  const n = level === 1 ? 2 : 3;
  const H = 0.1 + n * 0.36;
  A.block(f0, f1, l0, l1, 0, H, stone, { base: A.stone('#8f8878', 0.06), baseH: 0.1, quoins: cream });
  const q = { z0: 0.1, fh: 0.36, rows: n, W: 0.13, H: 0.22, y: 0.07, frame: '#f4ead6', share: 0.65, arch: true, bars: 0, drapes: false };
  m.box(f0 + 0.01, f1 + 0.004, l0 + 0.1, l1 - 0.1, 0.1, H, stone, { f: Q.facade(stone, { ...q, a0: l0 + 0.1, a1: l1 - 0.1, n: 5, skip: (k, r) => r === 0 && k > 0 && k < 4 }) });
  m.box(f0 + 0.1, f1 - 0.1, l0 + 0.01, l1 + 0.004, 0.1, H, stone, { l: Q.facade(stone, { ...q, a0: f0 + 0.1, a1: f1 - 0.1, n: 4, key: 2 }) });
  m.box(f0 - 0.01, f1 + 0.02, l0 - 0.01, l1 + 0.02, 0.1 + 0.36 - 0.02, 0.1 + 0.36 + 0.02, cream);
  K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], H - 0.05, cream, 0.9);
  K.mansard(f0, f1, l0, l1, H + 0.02, 0.3, 0.14, slate, cream, A.membrane('#8a8f96'));
  for (const l of [0.62, 1.48]) A.dormer('f', f1 - 0.02, l, H + 0.05, 0.19, 0.17, 0.2, slate, cream, { edge: cream });
  for (const f of [0.68, 1.16]) A.dormer('l', f, l1 - 0.02, H + 0.05, 0.19, 0.17, 0.2, slate, cream, { edge: cream });
  const Z = H + 0.32;
  // pórtico
  Q.portico(f1, 0.66, 1.44, 0.3, 0.1, 0.46, 4, cream, A.seam('#5f6f86', 0.07), { rise: 0.2 });
  A.door('f', f1, 1.05, 0.1, 0.2, 0.32, { color: '#1e3a6a', fan: true, frame: cream, lamp: false });
  K.sign('f', f1 + 0.3, 1.05, 0.565, 0.66, 0.085, 'POLICIA', { bg: '#1e3a6a', ink: '#ffe2a0', glow: true, d: 0.02 });
  Q.icon('f', f1 + 0.335, 1.05, 0.735, 0.13, 'shield', { ink: NAVY, ink2: '#f2c230' });
  for (const l of [0.56, 1.54]) { m.tube([f1 + 0.3, l, 0], [f1 + 0.3, l, 0.4], 0.016, 0.01, A.iron, 6); m.ball([f1 + 0.3, l, 0.45], 0.05, m.mat('#4f8ff0', (p) => { if (lit) p.e = 5.6; }, { gloss: 0.6 }), 7); if (lit) m.lamp([f1 + 0.34, l, 0.45], 0.7, 1.7); }
  // reloj en su frontón, sobre la cornisa
  m.box(f1 - 0.1, f1 + 0.05, 0.86, 1.24, H, H + 0.34, stone); A.gable(f1 - 0.1, f1 + 0.05, 0.86, 1.24, H + 0.34, 0.12, 'f', A.seam('#5f6f86', 0.07), cream, { e: 0.03, g: 0.02, edge: cream, gutter: false });
  K.clock('f', f1 + 0.05, 1.05, H + 0.19, 0.11);
  if (level === 3) { m.box(0.68, 1.16, 0.81, 1.29, Z - 0.02, Z + 0.1, cream); const t = Q.dome(0.92, 1.05, Z + 0.1, 0.22, { drum: 0.22, wall: cream, top: A.seam('#4f8f9a', 0.06), rise: 1.1, ribs: 10, spire: 0.24 }); void t; } else { K.hut(0.55, 0.85, 0.5, 0.82, Z, 0.2, stone, cream); K.hvac(0.72, 1.4, Z, 1); A.dish(1.15, 0.6, Z); if (level === 2) Q.mast(0.62, 1.2, Z, 0.5, 0.05); }
  if (level === 3) { m.mass(0.35, 1.18, 1.8, 2.5, 0, 0.82); A.block(0.35, 1.18, 1.8, 2.5, 0, 0.82, stone, { base: A.stone('#8f8878', 0.06), baseH: 0.1, quoins: cream }); m.box(0.4, 1.184, 1.86, 2.44, 0.1, 0.82, stone, { f: Q.facade(stone, { ...q, a0: 1.86, a1: 2.44, n: 2, rows: 2, key: 3 }) }); m.box(0.42, 1.12, 1.86, 2.504, 0.1, 0.82, stone, { l: Q.facade(stone, { ...q, a0: 0.42, a1: 1.12, n: 3, rows: 2, key: 4 }) }); K.cornice([[0.35, 1.8], [1.18, 1.8], [1.18, 2.5], [0.35, 2.5]], 0.78, cream, 0.7); A.hip(0.35, 1.18, 1.8, 2.5, 0.84, 0.28, slate, { e: 0.06, edge: cream, ridge: '#3f4d62' }); }
  A.hedge(f1 + 0.06, f1 + 0.13, 0.3, 0.5, 0.12); A.hedge(f1 + 0.06, f1 + 0.13, 1.6, 1.8, 0.12);
  void gold;
}

/** De barrio: ladrillo con bandas claras, toldos azules, tejado de pizarra y torreón en la esquina. */
function policeBrick(c) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#ab5340', '#d8b9a0');
  const cream = m.mat('#efe6d3');
  const slate = A.shingles('#4f6078', 0.05, 0.06);
  const [f0, f1, l0, l1] = [0.35, 1.6, 0.3, 1.78];
  const n = level === 1 ? 2 : 3;
  const H = 0.08 + n * FLOOR + 0.03;
  A.block(f0, f1, l0, l1, 0, H, brick, { base: A.stone('#8f8878', 0.055), baseH: 0.08, quoins: cream });
  const q = { z0: 0.08, rows: n, W: 0.14, H: 0.19, y: 0.085, frame: '#f4ead6', share: 0.65, drapes: false, bars: 0.5 };
  m.box(f0 + 0.01, f1 + 0.004, l0 + 0.1, l1 - 0.1, 0.08, H, brick, { f: Q.facade(brick, { ...q, a0: l0 + 0.1, a1: l1 - 0.1, n: 5, skip: (k, r) => r === 0 && k === 2 }) });
  m.box(f0 + 0.1, f1 - 0.1, l0 + 0.01, l1 + 0.004, 0.08, H, brick, { l: Q.facade(brick, { ...q, a0: f0 + 0.1, a1: f1 - 0.1, n: 4, key: 2 }) });
  m.group(() => { for (let r = 1; r < n; r++) m.box(f0 - 0.01, f1 + 0.018, l0 - 0.01, l1 + 0.018, 0.08 + r * FLOOR - 0.012, 0.08 + r * FLOOR + 0.018, cream); });
  for (const k of [0, 1, 3, 4]) m.onWall('f', f1, () => { const a = l0 + 0.1 + ((l1 - l0 - 0.2) * (k + 0.5)) / 5; A.awning(a - 0.1, a + 0.1, 0.38, 0.11, ['#2f5fc0', '#f4f6f8'], 0.06); });
  K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], H - 0.05, cream, 0.8);
  // entrada con frontón escalonado
  const a = 1.04;
  m.box(f1, f1 + 0.16, a - 0.24, a + 0.24, 0, 0.56, brick, { top: cream }); m.box(f1 - 0.02, f1 + 0.18, a - 0.26, a + 0.26, 0.54, 0.6, cream);
  A.door('f', f1 + 0.16, a, 0.05, 0.2, 0.33, { color: '#1e3a6a', glass: true, frame: cream, lamp: false }); A.steps(f1 + 0.16, a - 0.17, a + 0.17, 0.05, cream, 2, 0.06);
  K.sign('f', f1 + 0.16, a, 0.44, 0.56, 0.115, 'POLICIA', { bg: '#1e3a6a', ink: '#ffffff', glow: true, d: 0.02 });
  for (const s of [-0.19, 0.19]) { m.onWall('f', f1 + 0.16, () => { m.ball([a + s, 0.045, 0.34], [0.032, 0.032, 0.042], m.mat('#4f8ff0', (p) => { if (lit) p.e = 5.6; }, { gloss: 0.6 }), 6); m.box(a + s - 0.012, a + s + 0.012, 0, 0.04, 0.38, 0.395, A.iron); }); if (lit) m.lamp([f1 + 0.26, a + s, 0.34], 0.6, 1.6); }
  Q.icon('f', f1 + 0.004, a, 0.08 + FLOOR * 1.56, 0.24, 'shield', { ink: NAVY, ink2: '#f2c230', d: 0.02 });
  const back = A.hip(f0, f1, l0, l1, H + 0.01, 0.42, slate, { e: 0.08, edge: cream, ridge: '#3a485c' }); void back;
  A.chimney(0.62, 0.66, H + 0.1, H + 0.5, 0.13, 0.13, brick, cream, 2, true);
  A.dormer('f', f1 - 0.12, a, H + 0.08, 0.24, 0.17, 0.3, slate, cream, { edge: cream });
  if (level < 3) { Q.mast(0.95, 1.3, H + 0.34, 0.42, 0.05, '#1e4fb0'); return; }
  // torreón con cristalera de vigilancia y luz azul; ala con cocheras
  const [tf, tl, R] = [f1 - 0.06, l1 - 0.04, 0.25];
  const zt = H + 0.36;
  const fa = Q.facade(brick, { z0: 0.08, rows: n, a0: 0, a1: 2 * PI * R, n: 8, W: 0.1, H: 0.2, y: 0.08, cols: 1, arch: true, frame: '#f4ead6', share: 0.7, key: 5 });
  m.tube([tf, tl, 0], [tf, tl, zt], R, R, m.mat(brick.r, (p) => fa.fn(p), { pane: 2 }), 24);
  for (const z of [0, H - 0.05, zt - 0.3, zt - 0.02]) m.tube([tf, tl, z], [tf, tl, z + 0.04], R + 0.025, R + 0.025, cream, 24);
  m.tube([tf, tl, zt - 0.26], [tf, tl, zt - 0.02], R + 0.008, R + 0.008, Q.curtain({ z0: 0, fh: 0.24, cell: 0.13, band: 0, share: 1, frame: '#f4ead6' }), 24, false);
  m.tube([tf, tl, zt + 0.02], [tf, tl, zt + 0.4], R + 0.06, 0.012, A.scales('#4f6078', 0.05, 0.055), 24);
  m.ball([tf, tl, zt + 0.44], 0.045, m.mat('#4f8ff0', (p) => { if (lit) p.e = 6; }, { gloss: 0.8 }), 7); if (lit) m.lamp([tf + 0.2, tl + 0.2, zt + 0.3], 0.9, 1.5);
  A.block(0.35, 1.16, 1.78, 2.5, 0, 0.5, brick, { base: A.stone('#8f8878', 0.055), baseH: 0.06, quoins: cream }); A.flatRoof(0.34, 1.18, 1.78, 2.52, 0.5, 0.07, brick, A.membrane('#8a8f96'), cream); K.roller('f', 1.16, 2.14, 0.46, 0.34, NAVY, { z: 0.01 }); Q.solarField(0.46, 1.08, 1.88, 2.4, 0.51);
}

// ---------------------------------------------------------------------------
// Bomberos
// ---------------------------------------------------------------------------

const RED = '#d22f26';

export function renderFire(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderFire({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 3, top: [[29, 31, 33], [20, 20, 27], [18, 22, 24]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, person, night } = c;
  fl(0, 2.74, 0, 3, A && tiles('#cdd2d8', 0.38, 0.38, { vary: 0.35, moss: 1 }));
  const bays = level >= 2 ? [0.575, 1.125, 1.675] : [0.64, 1.24];
  const bw = level >= 2 ? 0.43 : 0.46;
  fl(1.66, 2.74, bays[0] - 0.3, bays[bays.length - 1] + 0.3, tiles('#aab1ba', 0.5, 0.55, { vary: 0.3 }));
  c.drive();
  const yellow = c.paint('#f2c230', 0.6);
  for (const b of bays) for (const s of [-bw / 2 - 0.02, bw / 2 + 0.02]) fl(1.66, 2.72, b + s - 0.012, b + s + 0.012, yellow);
  fl(2.66, 2.72, bays[0] - 0.24, bays[bays.length - 1] + 0.24, (f, l, x, y) => (fr((f + l) * 8) < 0.5 ? yellow(f, l, x, y) : c.paint('#39404f')(f, l, x, y)));
  const engines = level;
  const B = { bays, bw, engines, l1: 2.3, H: [0.62, 0.66, 0.66][kind] };
  if (lot === 0) fl(0.84, 2.7, 2.38, 2.92, (f, l, x, y) => (c.snowAt(x, y, 1) ? [244, 248, 252, 255] : null));
  if (lot === 1) { fl(1.2, 2.74, 2.42, 2.9, c.asphalt); }
  [fireBrick, fireModern, fireConcrete][kind](c, B);

  // autobombas en la explanada (de noche duermen dentro)
  if (!night) for (let i = 0; i < engines; i++) c.truck(2.2, bays[i], 'firetruck', RED, { scale: i === 1 ? 0.84 : 0.78, lights: false });
  // sirena y luces
  if (lit) for (const b of bays) m.lamp([1.85, b, 0.35], 0.8, 1.8);
  hydrant(c, 2.62, 2.34);
  K.streetLamp(2.66, 0.08, 1.05, [1, 0.1]); K.streetLamp(2.66, 2.92, 1.05, [1, -0.1]);
  hoseRack(c, 1.02, 2.56);
  if (lot === 0) { A.tree(2.28, 2.66, 1, 'round'); A.bench(1.84, 2.66, 'l'); A.flowers(1.3, 1.62, 2.5, 2.84, ['#e5463c', '#ffd23f', '#ffffff'], 90); } else if (lot === 1) slots(c, 1, (i, h, color) => { if (h < (night ? 0.4 : 0.85)) c.car(2.25, 2.65, color); }); else if (lot === 2) { // campana antigua
    const st = A.stone('#b9b2a6', 0.06); m.box(2.18, 2.5, 2.46, 2.78, 0, 0.07, st); m.box(2.24, 2.44, 2.52, 2.72, 0.07, 0.16, st); const w = A.wood('#7a4a2c'); for (const l of [2.53, 2.71]) m.box(2.32, 2.36, l - 0.015, l + 0.015, 0.16, 0.48, w); m.box(2.31, 2.37, 2.49, 2.75, 0.48, 0.51, w); const g = m.mat('#d9a441', null, { gloss: 1 }); m.tube([2.34, 2.62, 0.27], [2.34, 2.62, 0.3], 0.085, 0.07, g, 14); m.tube([2.34, 2.62, 0.3], [2.34, 2.62, 0.42], 0.065, 0.04, g, 14); m.ball([2.34, 2.62, 0.42], 0.04, g, 7); A.bush(1.8, 2.62, 0.11); A.bush(1.56, 2.68, 0.09, '#5ca548', { bloom: '#f0506a', flowers: 10 });
  } else { // maniobras: neumáticos, conos y coche de prácticas
    const tire = m.mat('#2c313c', (q) => { q.s = fr(q.b / 0.014) < 0.4 ? -0.6 : 0.2; }); for (const [f, l, n] of [[2.42, 2.52, 4], [2.44, 2.72, 3], [2.28, 2.62, 2]]) for (let i = 0; i < n; i++) m.tube([f, l, i * 0.045], [f, l, i * 0.045 + 0.042], 0.075, 0.075, tire, 12, true, m.mat('#2c313c', (q) => { const d = Math.hypot(q.a, q.b); q.s = d < 0.04 ? -2 : 0.3; }));
    c.truck(1.66, 2.64, 'sedan', '#8b8578', { axis: 'l', scale: 0.9 }); for (const [f, l] of [[2.0, 2.44], [2.0, 2.84], [1.34, 2.44]]) K.cone(f, l);
  }
  if (level === 3) for (const l of [2.44, 2.56]) Q.charger(0.86, l);
  const crew = { shirt: '#d9a21b', pants: '#3a3f4a' };
  person(1.84, 2.14, { ...crew, seed: 4 }); person(2.56, 2.1, { ...crew, seed: 7 }); if (level > 1) person(1.3, 2.84, { ...crew, seed: 9 });
  c.door = [1.85, 2.1];
  return c.finish();
}

/** Boca de riego. */
function hydrant({ m }, f, l) {
  const r = m.mat('#e5382c', null, { gloss: 0.6 });
  m.tube([f, l, 0], [f, l, 0.02], 0.04, 0.036, r, 9); m.tube([f, l, 0.02], [f, l, 0.13], 0.024, 0.024, r, 9); m.ball([f, l, 0.13], [0.03, 0.03, 0.03], r, 6, [0, PI / 2]); m.tube([f, l, 0.155], [f, l, 0.172], 0.009, 0.009, r, 5);
  for (const [a, b] of [[0.04, 0], [0, 0.04]]) m.tube([f - a, l - b, 0.085], [f + a, l + b, 0.085], 0.012, 0.012, m.mat('#f2c230'), 6);
}
/** Mangueras secándose y devanadera. */
function hoseRack({ m, A }, f, l) {
  const st = A.metal('#4a5260', 0.4);
  for (const d of [-0.13, 0.13]) m.tube([f, l + d, 0], [f, l + d, 0.3], 0.01, 0.01, st, 5); m.tube([f, l - 0.14, 0.3], [f, l + 0.14, 0.3], 0.01, 0.01, st, 5);
  for (let i = 0; i < 5; i++) { const y = l - 0.1 + i * 0.05; m.path([[f + 0.02, y, 0.07 + (i % 2) * 0.03], [f + 0.018, y, 0.3], [f, y, 0.315], [f - 0.018, y, 0.3], [f - 0.02, y, 0.1]], 0.011, m.mat(i % 2 ? '#e9e4d6' : '#e0c060'), 5); }
}

/** Portón de autobomba. `arch`: medio punto; abierto si la autobomba está fuera. */
function bayDoor(c, w, a, W, H, color, trim, { arch = false, out = false } = {}) {
  const { m, lit, night, o, A } = c;
  m.onWall('f', w, () => {
    const [a0, a1] = [a - W / 2, a + W / 2];
    const inside = (q) => { q.r = ramp7(lit || !night ? '#8f8a80' : '#2a3242'); const s = fr((q.a - a0) / 0.13); if (lit) { q.r = ramp7('#f0c878'); q.e = 3.4 + q.b * 3; } else q.t = night ? 1 : 0.6 + q.b * 1.2 + (s < 0.1 ? 0.6 : 0); if (q.b < 0.16 && q.b > 0.05 && fr((q.a - a0) / 0.09) < 0.6) { q.r = ramp7(['#d9a21b', '#d22f26'][floor((q.a - a0) / 0.09) % 2]); if (!lit) q.t = 1.6; } };
    const door = m.mat(color, (q) => {
      q.g = 0;
      const x = (q.a - a0) / W;
      if (arch) { const r = W / 2; const zc = H - r * 0.5; if (q.b > zc && ((q.a - a) / r) ** 2 + ((q.b - zc) / (r * 0.5)) ** 2 > 1) return false; }
      if (o.closed || !out ? false : q.b < H - 0.075) { inside(q); return undefined; }
      const [u, v] = [fr(x * 4), q.b / H];
      const k = fr(v * 5);
      if (min(u, 1 - u) * W / 4 < 0.007 || k < 0.07) { q.s = -1.2; return undefined; }
      if (v > 0.6 && v < 0.8) { q.g = 1; if (lit) { q.r = ramp7('#f5c96a'); q.e = 5; } else { q.r = ramp7('#6fa6cf'); q.t = night ? 1 : fr((q.a + q.b) * 5) < 0.3 ? 4.8 : 2.6; } return undefined; }
      q.s = k > 0.9 ? 0.6 : 0;
      return undefined;
    }, { holes: 1, pane: 2, snow: 0 });
    m.poly([[a0, 0.006, 0], [a1, 0.006, 0], [a1, 0.006, H], [a0, 0.006, H]], door, [[a0, 0], [a1, 0], [a1, H], [a0, H]], [0, 1, 0]);
    const b = 0.03;
    if (!arch) { m.group(() => { m.box(a0 - b, a0, 0, 0.03, 0, H + b, trim); m.box(a1, a1 + b, 0, 0.03, 0, H + b, trim); m.box(a0 - b, a1 + b, 0, 0.03, H, H + b, trim); }); return; }
    const r = W / 2; const zc = H - r * 0.5;
    m.group(() => { m.box(a0 - b, a0, 0, 0.03, 0, zc, trim); m.box(a1, a1 + b, 0, 0.03, 0, zc, trim); });
    const n = 11; for (let i = 0; i < n; i++) { const [t, u] = [(i / n) * PI, ((i + 1) / n) * PI]; const P = (q, k) => [a + cos(q) * (r + k), 0.03, zc + sin(q) * (r * 0.5 + k)]; m.poly([P(t, 0), P(t, 0.06), P(u, 0.06), P(u, 0)], i % 2 ? trim : m.mat('#d8c9a8'), null, [0, 1, 0]); }
  });
  void A;
}

const siren = (c, f, l, z) => { const { m, A, lit } = c; m.tube([f, l, z], [f, l, z + 0.24], 0.016, 0.012, A.metal('#aab4c0', 0.4), 6); const r = m.mat('#e5382c', (q) => { if (lit) q.e = 5.4; }, { gloss: 0.6 }); for (let i = 0; i < 4; i++) { const t = (i * PI) / 2 + 0.5; m.tube([f, l, z + 0.25], [f + cos(t) * 0.1, l + sin(t) * 0.1, z + 0.25], 0.012, 0.045, r, 8); } m.ball([f, l, z + 0.3], 0.03, r, 6); if (lit) m.lamp([f + 0.2, l + 0.1, z + 0.2], 0.8, 1.3); };

/** Ladrillo rojo, portones de arco, rótulo de piedra y torre con campana y tejado de cobre. */
function fireBrick(c, { bays, bw, engines, l1, H }) {
  const { m, A, K, Q, level, lit } = c;
  const brick = A.brick('#a8402f', '#d8b098');
  const cream = m.mat('#efe4ce');
  const slate = A.shingles('#4f5a6a', 0.05, 0.06);
  const copper = A.seam('#5f9e8a', 0.05);
  const [f0, f1, l0] = [0.3, 1.62, 0.25];
  const up = level === 3 ? 2 : 1;
  const Z = H + up * 0.34;
  A.block(f0, f1, l0, l1, 0, Z, brick, { base: A.stone('#8f8878', 0.055), baseH: 0.07, quoins: cream });
  for (let i = 0; i < bays.length; i++) bayDoor(c, f1 + 0.002, bays[i], bw, 0.5, RED, cream, { arch: true, out: i < engines && !c.night });
  const q = { z0: H, rows: up, W: 0.13, H: 0.2, y: 0.07, frame: '#f4ead6', share: 0.7, arch: true, bars: 0, drapes: false };
  m.box(f0 + 0.1, f1 + 0.004, l0 + 0.1, l1 - 0.1, H, Z - 0.01, brick, { f: Q.facade(brick, { ...q, a0: l0 + 0.1, a1: l1 - 0.1, n: 7 }) });
  m.box(f0 + 0.1, f1 - 0.1, l0 + 0.1, l1 + 0.004, 0.08, Z - 0.01, brick, { l: Q.facade(brick, { ...q, z0: Z - up * 0.34 - 0.36, rows: up + 1, a0: f0 + 0.1, a1: f1 - 0.1, n: 5, key: 2 }) });
  m.box(f0 - 0.01, f1 + 0.025, l0 - 0.01, l1 + 0.025, H - 0.02, H + 0.02, cream);
  if (level === 1) A.door('f', f1, 1.82, 0.01, 0.17, 0.33, { color: '#7a2a20', glass: true, frame: cream }); else A.door('f', f1, 2.08, 0.01, 0.16, 0.33, { color: '#7a2a20', glass: true, frame: cream });
  K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], Z - 0.05, cream, 0.9);
  // frontón escalonado con el rótulo
  const a = 1.16;
  for (const [w, h] of [[0.52, 0.16], [0.38, 0.27], [0.22, 0.36]]) { m.box(f1 - 0.08, f1 + 0.02, a - w, a + w, Z, Z + h, brick); m.box(f1 - 0.1, f1 + 0.035, a - w - 0.015, a + w + 0.015, Z + h, Z + h + 0.025, cream); }
  K.sign('f', f1 + 0.025, a, Z + 0.025, 0.8, 0.12, 'BOMBEROS', { bg: '#7a1f18', ink: '#ffe2a0', rim: '#efe4ce', glow: true, d: 0.02 });
  Q.icon('f', f1 + 0.025, a, Z + 0.255, 0.16, 'flame', { ink: '#f2803a', ink2: '#ffe27a', d: 0.01 });
  A.hip(f0, f1 - 0.1, l0, l1, Z + 0.02, 0.36, slate, { e: 0.05, edge: cream, ridge: '#3a4454' });
  if (level === 3) A.solar([1.36, 0.62, Z + 0.16], [0, 0.2, 0], [-0.17, 0, 0.095], 6, 2); else for (const l of [0.7, 1.8]) A.dormer('f', f1 - 0.2, l, Z + 0.05, 0.2, 0.15, 0.25, slate, cream, { edge: cream });
  A.chimney(0.6, 1.9, Z + 0.1, Z + 0.46, 0.13, 0.13, brick, cream, 2, true);
  // torre de secado
  const [a0, a1, b0, b1] = [0.3, 0.76, 2.36, 2.82];
  const T = 1.5 + level * 0.12;
  A.block(a0, a1, b0, b1, 0, T, brick, { base: A.stone('#8f8878', 0.055), baseH: 0.08, quoins: cream });
  const w = { z0: 0.1, fh: 0.38, W: 0.1, H: 0.22, y: 0.08, cols: 1, frame: '#f4ead6', arch: true, share: 0.7, rows: 3, drapes: false };
  m.box(a0 + 0.1, a1 + 0.004, b0 + 0.1, b1 - 0.1, 0.1, T - 0.34, brick, { f: Q.facade(brick, { ...w, a0: b0 + 0.1, a1: b1 - 0.1, n: 1, key: 6 }) }); m.box(a0 + 0.1, a1 - 0.1, b0 + 0.1, b1 + 0.004, 0.1, T - 0.34, brick, { l: Q.facade(brick, { ...w, a0: a0 + 0.1, a1: a1 - 0.1, n: 1, key: 7 }) });
  K.cornice([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], T - 0.04, cream, 0.7);
  for (const f of [a0 + 0.04, a1 - 0.04]) for (const l of [b0 + 0.04, b1 - 0.04]) m.box(f - 0.035, f + 0.035, l - 0.035, l + 0.035, T, T + 0.32, brick);
  const g = m.mat('#d9a441', null, { gloss: 1 }); m.tube([0.53, 2.59, T + 0.08], [0.53, 2.59, T + 0.22], 0.085, 0.045, g, 12); m.ball([0.53, 2.59, T + 0.22], 0.045, g, 6);
  m.box(a0 - 0.02, a1 + 0.02, b0 - 0.02, b1 + 0.02, T + 0.32, T + 0.36, cream); A.hip(a0, a1, b0, b1, T + 0.36, 0.4, copper, { e: 0.05, edge: cream, ridge: '#4b8674', gutter: false });
  m.tube([0.53, 2.59, T + 0.76], [0.53, 2.59, T + 0.98], 0.009, 0.004, g, 5);
  for (let i = 0; i < 3; i++) m.onWall('l', b1, () => m.box(0.42 + i * 0.09, 0.455 + i * 0.09, 0, 0.02, T - 0.62, T - 0.02, m.mat(i % 2 ? '#e0c060' : '#f2efe6'))); // mangueras al sol
  if (lit) m.lamp([0.8, 2.86, T + 0.15], 0.8, 1.5);
}

/** Cristal y paneles, portones amarillos, cubierta inclinada y torre de celosía. */
function fireModern(c, { bays, bw, engines, l1, H }) {
  const { m, A, K, Q, level, lit } = c;
  const panel = A.cladding ? A.cladding('#eef2f5') : A.concrete('#eef2f5', 0.28, 0.5);
  const red = m.mat(RED, null, { gloss: 0.5 });
  const white = m.mat('#f4f6f8');
  const steel = A.metal('#9aa6b4', 0.4);
  const [f0, f1, l0] = [0.3, 1.62, 0.25];
  const Z = H + (level === 3 ? 0.34 : 0);
  m.mass(f0, f1, l0, l1, 0, Z);
  m.box(f0, f1, l0, l1, 0, Z, panel, { l: Q.curtain({ z0: 0, fh: Z / (level === 3 ? 3 : 2), cell: 0.165, tint: '#7fb6d8', frame: '#f4f6f8', share: 0.7 }), top: A.membrane('#98a1ab') });
  m.box(f1, f1 + 0.004, l0 + 0.03, l1 - 0.03, 0.56, Z, panel, { f: Q.curtain({ z0: 0.56, fh: max(0.1, Z - 0.56), cell: 0.165, band: 0, tint: '#7fb6d8', frame: '#f4f6f8', share: 0.9 }) });
  for (let i = 0; i < bays.length; i++) bayDoor(c, f1 + 0.006, bays[i], bw, 0.5, '#f2c230', white, { out: i < engines && !c.night });
  A.door('f', f1 + 0.004, level === 1 ? 1.84 : 2.1, 0.01, 0.17, 0.34, { color: '#39404f', glass: true, frame: white, lamp: false });
  // cubierta roja que vuela hacia la calle y se levanta
  const zr = Z + 0.02;
  const top = A.seam(RED, 0.11);
  const P = [[f0 - 0.08, zr + 0.02], [f1 + 0.34, zr + 0.34]];
  const edge = [l0 - 0.08, l1 + 0.1];
  m.poly([[P[0][0], edge[0], P[0][1]], [P[1][0], edge[0], P[1][1]], [P[1][0], edge[1], P[1][1]], [P[0][0], edge[1], P[0][1]]], top, [[0, 0], [1.9, 0], [1.9, 2.2], [0, 2.2]].map(([u, v]) => [v, u]), [-0.16, 0, 0.98]);
  m.group(() => { m.poly([[P[1][0], edge[0], P[1][1]], [P[1][0], edge[1], P[1][1]], [P[1][0], edge[1], P[1][1] - 0.07], [P[1][0], edge[0], P[1][1] - 0.07]], white, null, [1, 0, 0]); m.poly([[P[0][0], edge[1], P[0][1]], [P[1][0], edge[1], P[1][1]], [P[1][0], edge[1], P[1][1] - 0.07], [P[0][0], edge[1], P[0][1] - 0.07]], white, null, [0, 1, 0]); m.poly([[P[0][0], edge[0], P[0][1] - 0.07], [P[1][0], edge[0], P[1][1] - 0.07], [P[1][0], edge[1], P[1][1] - 0.07], [P[0][0], edge[1], P[0][1] - 0.07]], white, null, [0, 0, -1]); });
  const gable = Q.curtain({ z0: Z, fh: 0.4, cell: 0.165, band: 0, tint: '#7fb6d8', frame: '#f4f6f8', share: 1 });
  m.poly([[f0, l1 - 0.01, Z], [f1, l1 - 0.01, Z], [f1, l1 - 0.01, zr + 0.24], [f0, l1 - 0.01, zr - 0.02]], gable, [[f0, Z], [f1, Z], [f1, Z + 0.26], [f0, Z]], [0, 1, 0]);
  m.poly([[f1 - 0.005, l0, Z], [f1 - 0.005, l1, Z], [f1 - 0.005, l1, zr + 0.24], [f1 - 0.005, l0, zr + 0.24]], gable, [[l0, Z], [l1, Z], [l1, Z + 0.26], [l0, Z + 0.26]], [1, 0, 0]);
  for (const l of [l0 + 0.02, l1 + 0.02]) m.tube([f1 + 0.28, l, zr + 0.24], [f1, l, 0.56], 0.013, 0.013, steel, 6);
  K.sign('f', f1 + 0.02, (bays[0] + bays[bays.length - 1]) / 2, 0.555, 0.92, 0.12, 'BOMBEROS', { bg: RED, ink: '#ffffff', glow: true, d: 0.03 });
  if (level === 3) A.solar([1.3, 0.5, zr + 0.275], [0, 0.2, 0], [-0.2, 0, -0.034], 8, 3); else for (const l of [0.7, 1.4]) m.at([0, 0, 0], () => { const z = (f) => P[0][1] + ((f - P[0][0]) / (P[1][0] - P[0][0])) * 0.32; m.poly([[0.6, l, z(0.6) + 0.02], [1.3, l, z(1.3) + 0.02], [1.3, l + 0.3, z(1.3) + 0.02], [0.6, l + 0.3, z(0.6) + 0.02]], m.mat('#8fc4dc', (q) => { if (lit) { q.r = ramp7('#f5c96a'); q.e = 4.6; } else q.t = c.night ? 1.4 : fr((q.a + q.b) * 2) < 0.3 ? 5 : 3.4; if (fr(q.f / 0.18) < 0.08) { q.r = ramp7('#f4f6f8'); q.e = 0; q.t = 4; } }, { pane: 1 }), null, [-0.16, 0, 0.98]); });
  // torre de prácticas de acero, con plataformas y escalera
  trainingTower(c, 0.53, 2.6, 0.22, 3 + (level > 1 ? 1 : 0), '#d22f26');
  siren(c, 0.45, 0.4, Z + 0.06);
}

function trainingTower({ m, A, Q, lit }, f, l, r, n, color) {
  const st = m.mat(color);
  const h = 0.4;
  m.mass(f - r, f + r, l - r, l + r, 0, n * h);
  const grate = m.mat('#8b97a6', (q) => { q.s = fr(q.a / 0.05) < 0.3 ? -0.8 : 0.2; }, { snow: 0.6 });
  m.group(() => { for (const x of [-r, r]) for (const y of [-r, r]) m.box(f + x - 0.014, f + x + 0.014, l + y - 0.014, l + y + 0.014, 0, n * h + 0.16, st); });
  for (let i = 1; i <= n; i++) {
    const z = i * h;
    m.box(f - r, f + r, l - r, l + r, z - 0.02, z, grate);
    A.rail([f + r, l - r], [f + r, l + r], z, 0.12, 'wood', '#f2c230'); A.rail([f - r, l + r], [f + r, l + r], z, 0.12, 'wood', '#f2c230');
  }
  for (let i = 0; i < n; i++) { const [a, b] = i % 2 ? [-1, 1] : [1, -1]; for (const y of [-0.05, 0.05]) m.tube([f + a * r * 0.7, l + 0.06 + y, i * h], [f + b * r * 0.7, l + 0.06 + y, (i + 1) * h], 0.008, 0.008, A.iron, 4); m.group(() => { for (let k = 1; k < 9; k++) { const t = k / 9; const x = f + r * 0.7 * (a + (b - a) * t); m.box(x - 0.015, x + 0.015, l + 0.01, l + 0.11, (i + t) * h - 0.004, (i + t) * h + 0.004, grate); } }); m.tube([f + r, l - r, i * h], [f + r, l + r, (i + 1) * h], 0.006, 0.006, st, 3); m.tube([f - r, l + r, (i + 1) * h], [f + r, l + r, i * h], 0.006, 0.006, st, 3); }
  m.ball([f + r, l + r, n * h + 0.18], 0.02, m.mat('#e5382c', (q) => { if (lit) q.e = 6; }), 5);
  void Q;
}

/** Hormigón visto con una gran franja roja que sube por la torre de ejercicios. */
function fireConcrete(c, { bays, bw, engines, l1, H }) {
  const { m, A, K, Q, level } = c;
  const con = A.concrete('#cfd3d8', 0.34, 0.33);
  const red = m.mat(RED, (q) => { if (fr(q.b / 0.33) < 0.03) q.s = -0.8; });
  const dark = m.mat('#39404f');
  const pale = m.mat('#eef0f2');
  const [f0, f1, l0] = [0.3, 1.62, 0.25];
  const Z = H + (level === 3 ? 0.36 : 0.06);
  m.mass(f0, f1, l0, l1, 0, Z);
  m.box(f0, f1, l0, l1, 0, Z, con, { l: Q.facade(con, { z0: 0.28, rows: level === 3 ? 2 : 1, fh: 0.36, a0: f0 + 0.1, a1: f1 - 0.1, n: 4, W: 0.25, H: 0.16, y: 0.08, cols: 3, bars: 0, frame: '#39404f', trim: null, sill: '#eef0f2', share: 0.7, drapes: false }), top: A.membrane('#8f979f') });
  for (let i = 0; i < bays.length; i++) bayDoor(c, f1 + 0.002, bays[i], bw, 0.5, RED, dark, { out: i < engines && !c.night });
  // costillas entre portones y visera
  const edges = [bays[0] - bw / 2 - 0.08, ...bays.slice(1).map((b, i) => (b + bays[i]) / 2), bays[bays.length - 1] + bw / 2 + 0.08];
  for (const l of edges) m.poly([[f1, l - 0.03, 0], [f1 + 0.12, l - 0.03, 0], [f1 + 0.24, l - 0.03, 0.58], [f1, l - 0.03, 0.58]], con, null, [0, -1, 0]);
  m.group(() => { for (const l of edges) m.box(f1, f1 + 0.1, l - 0.03, l + 0.03, 0, 0.58, con); });
  m.box(f1 - 0.02, f1 + 0.24, edges[0] - 0.05, edges[edges.length - 1] + 0.05, 0.58, 0.64, con, { f: red });
  m.box(f0 - 0.008, f1 + 0.01, l0 - 0.008, l1 + 0.01, Z - 0.17, Z - 0.04, red);
  if (level === 3) m.box(f1, f1 + 0.006, l0 + 0.1, l1 - 0.1, 0.66, 0.84, con, { f: Q.curtain({ z0: 0.66, fh: 0.18, cell: 0.15, band: 0, share: 0.9, frame: '#39404f' }) });
  A.door('f', f1 + 0.002, level === 1 ? 1.84 : 2.12, 0.01, 0.17, 0.34, { color: '#39404f', glass: true, frame: pale, lamp: false });
  A.flatRoof(f0, f1, l0, l1, Z, 0.08, con, A.membrane('#8f979f'), pale);
  m.box(f1 - 0.1, f1 + 0.03, 0.66, 1.66, Z + 0.02, Z + 0.2, red, { top: pale }); K.sign('f', f1 + 0.03, 1.16, Z + 0.045, 0.92, 0.13, 'BOMBEROS', { bg: RED, ink: '#ffffff', glow: true, d: 0.015 });
  if (level === 3) Q.solarField(0.42, 1.3, 0.4, 1.7, Z); else { for (const l of [0.5, 1.1]) K.skylight(0.6, 1.2, l, l + 0.36, Z, 'f', 0.1); K.vent(0.5, 1.72, Z); }
  K.hvac(0.66, 2.02, Z, 2, 'l', 0.9); siren(c, 1.3, 1.95, Z);
  // torre: caja de hormigón con huecos de prácticas y banda roja
  const [a0, a1, b0, b1] = [0.3, 0.78, 2.36, 2.84];
  const n = level > 1 ? 4 : 3;
  const T = n * 0.42 + 0.1;
  m.mass(a0, a1, b0, b1, 0, T);
  const hole = (e0) => m.mat('#cfd3d8', (q) => { con.fn(q); const r = floor(q.b / 0.42); const [x, z] = [q.a - e0 - 0.24, q.b - r * 0.42]; if (r >= n) return; if (abs(x) < 0.1 && z > 0.1 && z < 0.33) { if (abs(x) > 0.082 || z > 0.312 || z < 0.118) { q.r = ramp7('#39404f'); q.s = 0; } else { q.r = ramp7('#39404f'); q.t = c.night ? 0.6 : 0.5 + z; q.s = 0; if (z < 0.2 && hash(r, 1, 31) < 0.5) { q.r = ramp7('#8f5a2c'); q.t = 1.6; } } } else if (z > 0.33 && z < 0.4 && abs(x) < 0.08 + hash(r, 2, 31) * 0.04) q.s -= 1.2; });
  m.box(a0, a1, b0, b1, 0, T, con, { f: hole(b0), l: hole(a0) });
  m.box(a1 - 0.11, a1 + 0.012, b1 - 0.11, b1 + 0.012, 0, T + 0.16, red);
  A.flatRoof(a0, a1, b0, b1, T, 0.1, con, A.membrane('#8f979f'), pale);
  // escalera exterior de rescate
  const st = A.metal('#f2c230', 0.4); for (const l of [b0 + 0.06, b0 + 0.13]) m.tube([a1 + 0.03, l, 0], [a1 + 0.03, l, T + 0.16], 0.007, 0.007, st, 4); m.group(() => { for (let z = 0.06; z < T + 0.1; z += 0.07) m.tube([a1 + 0.03, b0 + 0.06, z], [a1 + 0.03, b0 + 0.13, z], 0.005, 0.005, st, 3); });

}

// ---------------------------------------------------------------------------
// Hospital
// ---------------------------------------------------------------------------

const GREEN = '#1f9a5a';

export function renderHospital(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderHospital({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = open(o, { w: 5, top: [[37, 45, 53], [34, 42, 48], [37, 45, 53]][kind][level - 1] });
  const { m, A, K, Q, fl, tiles, lot, lit, night, look, person } = c;
  fl(0, 4.74, 0, 5, tiles(['#d6dbe1', '#d2c8b8', '#d3dae2'][kind], 0.3, 0.3, { bond: kind === 1 ? 0.5 : 0, moss: 1, vary: 0.4 }));
  fl(2.02, 4.74, 1.02, 1.68, c.asphalt); // llegada de pacientes
  fl(1.5, 4.74, 3.56, 4.58, c.asphalt); // patio de ambulancias
  fl(3.3, 4.62, 4.58, 4.94, c.asphalt);
  c.drive();
  const white = c.paint('#f2f4f6');
  for (const f of [3.4, 3.78, 4.16, 4.54]) fl(f - 0.008, f + 0.008, 4.58, 4.94, white);
  for (const f of [1.55, 2.1, 2.65]) fl(f - 0.01, f + 0.01, 3.58, 4.3, c.paint('#e5463c'));
  for (const f of [2.9, 3.5, 4.1]) fl(f, f + 0.24, 1.34, 1.36, white);
  const grass = (f0, f1, l0, l1) => fl(f0, f1, l0, l1, (f, l, x, y) => (c.snowAt(x, y, 1) ? [244, 248, 252, 255] : hash(x, y, 5) < 0.2 ? [110, 172, 84, 255] : hash(x, y, 6) < 0.2 ? [146, 202, 110, 255] : [128, 190, 96, 255]));
  grass(2.3, 4.62, 0.24, 0.86);
  if (lot === 1) { fl(2.8, 4.74, 1.84, 3.42, c.asphalt); for (let i = 0; i < 5; i++) fl(3.36, 3.96, 1.85 + i * 0.38 - 0.008, 1.85 + i * 0.38 + 0.008, white); } else grass(2.9, 4.62, 1.86, 3.38);
  c.hall = [hospitalModern, hospitalOld, hospitalGlass][kind];
  c.hall(c);

  // ambulancias, visitas y guardia
  for (let i = 0; i < (level === 3 ? 3 : 2); i++) { c.truck([1.82, 2.38, 3.2][i], i < 2 ? 3.95 : 3.84, 'ambulance', '#f3f6fa', { axis: 'l', lights: lit, scale: 0.98 }); if (level === 3 && i < 2) Q.charger([1.56, 2.11][i], 4.42); }
  slots(c, 3, (i, h, color) => { if (h < (night ? 0.3 : 0.65)) c.car(3.59 + i * 0.38, 4.76, color, 'l'); });
  if (lot === 1) slots({ ...c, seed: c.seed + 5 }, 4, (i, h, color) => { const l = 2.04 + i * 0.38; if (l < 3.3 && h < (night ? 0.3 : 0.7)) c.car(3.65, l, color); });
  // jardines
  A.hedge(2.3, 4.6, 0.17, 0.25, 0.16);
  const tk = ['round', 'round', 'tall'][kind];
  A.tree(2.6, 0.54, 1.05, tk); A.tree(3.45, 0.54, 1, kind === 1 ? 'blossom' : tk); A.tree(4.3, 0.54, 1.05, tk);
  A.flowers(2.84, 3.2, 0.44, 0.66, ['#f0506a', '#ffffff', '#f9a8d4'], 90); A.flowers(3.7, 4.06, 0.44, 0.66, ['#ffd23f', '#ffffff', '#7fb0f0'], 90);
  if (lot !== 1) {
    A.hedge(2.92, 4.6, 1.86, 1.92, 0.12); A.hedge(2.92, 4.6, 3.32, 3.38, 0.12);
    if (lot === 0) { A.tree(3.2, 2.5, 1.2, 'round'); A.tree(4.1, 2.9, 1.05, 'blossom'); A.bench(3.7, 2.1, 'f'); A.bench(3.7, 3.1, 'f'); A.flowers(3.5, 3.96, 2.46, 2.76, ['#f0506a', '#ffd23f', '#ffffff', '#c084fc'], 90); m.at([0, 0, 0], () => Q.statue(4.34, 2.3, 0.9)); } else if (lot === 2) { // estanque
      const P = Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * 2 * PI; const k = 1 + 0.12 * sin(t * 2 + 1) + 0.07 * sin(t * 3); return [3.72 + cos(t) * 0.58 * k, 2.62 + sin(t) * 0.5 * k]; });
      const st = A.stone('#b9b2a6', 0.05); P.forEach(([f, l], i) => m.ball([f, l, 0.015], [0.06 + hash(i, 1, 4) * 0.03, 0.055 + hash(i, 2, 4) * 0.02, 0.045], st, 5));
      const wat = m.mat(['#174f66', '#226c84', '#358ca2', '#55adbd', '#7cc6d0', '#aee0e6', '#ffffff'], (q) => { const w = fr(Math.hypot(q.f - 3.6, q.l - 2.5) * 8 + 0.4 * sin(q.f * 20)); q.s = w < 0.12 ? 0.9 : -0.9; if (look.snow > 0.6) { q.r = ramp7('#d6e8f4'); q.s = 0; } }, { snow: 0, edge: 0.4 }); m.slab(P, 0.004, 0.018, wat);
      if (look.snow < 0.6) for (const [f, l, r] of [[3.5, 2.5, 0.05], [3.6, 2.9, 0.045], [4.0, 2.7, 0.05], [3.92, 2.4, 0.04]]) { m.tube([f, l, 0.018], [f, l, 0.026], r, r, m.mat('#4f9a5c'), 9); m.ball([f, l, 0.035], [0.018, 0.018, 0.014], m.mat('#f9a8d4'), 4); }
      A.tree(4.36, 3.1, 1, 'round'); A.bench(3.02, 2.3, 'l'); A.bush(3.1, 3.1, 0.12); A.bush(4.42, 2.2, 0.11, '#5ca548', { bloom: '#f9a8d4', flowers: 12 });
    } else { K.pergola(3.24, 4.04, 2.2, 3.04, 0, 0.5, A.wood('#b9824c'), {}); A.bench(3.44, 2.62, 'l'); A.bench(3.84, 2.62, 'l'); A.tree(4.36, 2.1, 1, 'round'); A.tree(4.36, 3.1, 0.95, 'blossom'); }
  }
  for (const [f, l] of [[4.6, 0.94], [4.6, 1.78], [4.6, 3.48], [2.9, 0.94]]) K.streetLamp(f, l, 1.1, [0.2, l < 1.4 ? 1 : -1]);
  const coat = { shirt: '#f6f8fa', pants: '#8fc4b4' };
  person(2.36, 1.86, { ...coat, seed: 3 }); person(1.66, 3.72, { ...coat, seed: 5 }); person(2.5, 0.92, { seed: 7, shirt: '#e8a22c' }); person(3.3, 1.78, { seed: 11, shirt: '#3f78c9', carry: 'bag' }); if (lot !== 1) person(3.96, 2.24, { ...coat, seed: 13 });
  c.door = [2.3, 1.35];
  return c.finish();
}

/** Urgencias: portones de ambulancia en el costado, franja roja y rótulo. `W`: cara (l). */
function emergency(c, W, trim) {
  const { m, A, K, Q, lit } = c;
  for (const f of [1.78, 2.33]) {
    Q.entrance('l', W, f, 0.01, 0.4, 0.38, trim);
  }
  m.onWall('l', W, () => { m.box(1.5, 2.62, 0, 0.3, 0.44, 0.5, m.mat('#e5463c')); m.box(1.5, 2.62, 0, 0.31, 0.5, 0.515, m.mat('#f6f8fa')); });
  for (const f of [1.52, 2.6]) m.tube([f, W + 0.27, 0], [f, W + 0.27, 0.44], 0.014, 0.014, A.metal('#dfe6ec', 0.5), 6);
  K.sign('l', W + 0.3, 2.06, 0.515, 0.96, 0.13, 'URGENCIAS', { bg: '#d22f26', ink: '#ffffff', glow: true, d: 0.02 });
  if (lit) m.lamp([2.06, W + 0.4, 0.3], 1.3, 2.2);
}
/** Marquesina de llegada sobre el carril. */
function arrival(c, f, mat, post) {
  const { m, A, lit, K } = c;
  m.box(f, f + 0.62, 0.86, 1.84, 0.5, 0.55, mat); for (const l of [0.94, 1.76]) m.tube([f + 0.54, l, 0], [f + 0.54, l, 0.5], 0.02, 0.02, post, 8);
  if (lit) { for (const l of [1.1, 1.35, 1.6]) m.box(f + 0.28, f + 0.34, l - 0.03, l + 0.03, 0.49, 0.5, m.mat(K.GLOW, (q) => { q.e = 6; })); m.lamp([f + 0.4, 1.35, 0.35], 1.4, 2.2); }
  void A;
}

/** Moderno: torre blanca de ventanas corridas con cruz verde, urgencias bajas y helipuerto. */
function hospitalModern(c) {
  const { m, A, K, Q, level, lit, night } = c;
  const white = A.concrete('#f1f4f6', 0.4, FLOOR);
  const pure = m.mat('#f8fafb');
  const green = m.mat(GREEN, null, { gloss: 0.4 });
  const roof = A.membrane('#a3abb4');
  const n = 4 + level;
  const [f0, f1, l0, l1] = [0.4, 1.96, 0.4, 2.26];
  const H = 0.1 + n * FLOOR;
  const rib = { H: 0.17, y: 0.1, cols: 2, bars: 0, frame: '#6f8a9c', trim: null, sill: '#ffffff', share: 0.6, drapes: true };
  m.mass(f0, f1, l0, l1, 0, H);
  m.box(f0, f1, l0, l1, 0, H, white, { f: Q.facade(white, { ...rib, z0: 0.1, rows: n, a0: l0 + 0.36, a1: l1, n: 7, W: 0.214, skip: (k, r) => r === 0 && k > 0 && k < 5 }), l: Q.facade(white, { ...rib, z0: 0.1, rows: n, a0: f0, a1: f1, n: 7, W: 0.2226, key: 2 }), top: roof });
  m.group(() => { for (let r = 1; r <= n; r++) m.box(f0, f1 + 0.03, l0, l1 + 0.03, 0.1 + r * FLOOR - 0.03, 0.1 + r * FLOOR + (r < n ? 0.005 : -0.002), r % 2 ? green : pure); });
  // caja vertical verde con la cruz
  m.box(f1 - 0.3, f1 + 0.1, l0 - 0.04, l0 + 0.34, 0, H + 0.34, m.mat('#2f9a5c', (q) => { const r = fr(q.z / 0.34); q.s = r < 0.05 ? -1.5 : r < 0.1 ? 0.9 : 0; }), { top: pure });
  Q.icon('f', f1 + 0.1, l0 + 0.15, H + 0.12, 0.3, 'cross', { ink: '#ffffff' });
  Q.icon('l', l1 + 0.03, f0 + 0.34, H - 0.2, 0.34, 'cross', { bg: '#ffffff', ink: '#1fae62' });
  Q.entrance('f', f1 + 0.004, 1.35, 0.01, 0.56, 0.37, '#dfe8ee'); arrival(c, f1, pure, A.metal('#dfe6ec', 0.5));
  K.sign('f', f1 + 0.62, 1.35, 0.55, 0.92, 0.14, 'HOSPITAL', { bg: GREEN, ink: '#ffffff', glow: true, d: 0.03 });
  A.flatRoof(f0, f1 + 0.03, l0, l1 + 0.03, H, 0.08, pure, roof, pure);
  const zt = Q.helipad(1.22, 1.4, H, 0.55, 0.16, '#4f6f66'); if (level === 3 && (lit || !night)) Q.helicopter(1.22, 1.4, zt, '#e5463c', 0.5);
  K.hvac(0.6, 2.0, H, 2); K.hut(0.46, 0.76, 0.48, 0.78, H, 0.24, white, pure);
  // urgencias
  const E = { f0: 0.4, f1: 2.66, l0: 2.26, l1: 3.48, h: 2 * FLOOR + 0.08 };
  m.mass(E.f0, E.f1, E.l0, E.l1, 0, E.h);
  m.box(E.f0, E.f1, E.l0, E.l1, 0, E.h, white, { f: Q.facade(white, { ...rib, z0: 0.06, rows: 2, a0: E.l0 + 0.06, a1: E.l1 - 0.06, n: 5, W: 0.22, key: 3 }), l: Q.facade(white, { ...rib, z0: 0.06, rows: 2, a0: E.f0, a1: E.f1, n: 10, W: 0.226, key: 4, skip: (k, r) => r === 0 && k > 3 }), top: roof });
  m.box(E.f0, E.f1 + 0.025, E.l0, E.l1 + 0.025, E.h - 0.1, E.h - 0.002, green);
  A.flatRoof(E.f0, E.f1 + 0.025, E.l0, E.l1 + 0.025, E.h, 0.07, pure, roof, pure);
  emergency(c, E.l1, '#dfe8ee');
  if (level === 3) Q.solarField(0.6, 2.5, 2.5, 3.3, E.h); else { m.box(1.5, 2.5, 2.42, 3.3, E.h + 0.004, E.h + 0.02, Q.turf); m.at([0, 0, E.h], () => { A.tree(2.3, 2.66, 0.5, 'round'); A.bush(1.7, 3.1, 0.09); A.bench(2.1, 3.06, 'f'); }); for (const l of [2.44, 2.94]) K.skylight(0.56, 1.3, l, l + 0.34, E.h, 'f', 0.1); }
  if (level > 1) { // segunda ala
    const W = { f0: 0.4, f1: 1.4, l0: 3.6, l1: 4.72, h: 3 * FLOOR + 0.06 };
    m.mass(W.f0, W.f1, W.l0 - 0.12, W.l1, 0, W.h); m.box(W.f0, W.f1, W.l0 - 0.12, W.l1, 0, W.h, white, { f: Q.facade(white, { ...rib, z0: 0.06, rows: 3, a0: W.l0, a1: W.l1, n: 5, W: 0.224, key: 5 }), l: Q.facade(white, { ...rib, z0: 0.06, rows: 3, a0: W.f0, a1: W.f1, n: 4, W: 0.25, key: 6 }), top: roof }); m.group(() => { for (let r = 1; r <= 3; r++) m.box(W.f0, W.f1 + 0.025, W.l0 - 0.12, W.l1 + 0.025, 0.06 + r * FLOOR - 0.03, 0.06 + r * FLOOR - 0.002, r % 2 ? green : pure); }); A.flatRoof(W.f0, W.f1 + 0.025, W.l0 - 0.12, W.l1 + 0.025, W.h, 0.07, pure, level === 3 ? Q.turf : roof, pure); if (level === 3) m.at([0, 0, W.h], () => { A.tree(1.1, 4.4, 0.55, 'round'); A.tree(0.7, 3.9, 0.5, 'blossom'); }); else K.hvac(0.8, 4.1, W.h, 3);
  }
}

/** Histórico: ladrillo y piedra, pórtico, cúpula de cobre y alas con tejado de pizarra. */
function hospitalOld(c) {
  const { m, A, K, Q, level, lit, night } = c;
  const brick = A.brick('#b0604a', '#dabfa6');
  const cream = m.mat('#f1e7d3');
  const slate = A.shingles('#56657c', 0.05, 0.06);
  const copper = A.seam('#5fa08c', 0.06);
  const n = 2 + level; // alas del cuerpo principal; el centro sube una planta más
  const FH = 0.36;
  const base = A.stone('#9a9282', 0.06);
  const win = { fh: FH, W: 0.13, H: 0.22, y: 0.08, frame: '#f8efdd', arch: true, bars: 0, share: 0.6 };
  const wing = (f0, f1, l0, l1, k, nf, nl, key, skip) => {
    const h = 0.1 + k * FH;
    A.block(f0, f1, l0, l1, 0, h, brick, { base, baseH: 0.1, quoins: cream });
    m.box(f0 + 0.08, f1 + 0.004, l0 + 0.1, l1 - 0.1, 0.1, h, brick, { f: Q.facade(brick, { ...win, z0: 0.1, rows: k, a0: l0 + 0.1, a1: l1 - 0.1, n: nf, key, skip: skip && skip.f }) });
    m.box(f0 + 0.1, f1 - 0.1, l0 + 0.08, l1 + 0.004, 0.1, h, brick, { l: Q.facade(brick, { ...win, z0: 0.1, rows: k, a0: f0 + 0.1, a1: f1 - 0.1, n: nl, key: key + 1, skip: skip && skip.l }) });
    m.group(() => { for (let r = 1; r < k; r++) m.box(f0 - 0.008, f1 + 0.018, l0 - 0.008, l1 + 0.018, 0.1 + r * FH - 0.012, 0.1 + r * FH + 0.018, cream); });
    K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], h - 0.05, cream, 0.9);
    return h;
  };
  // cuerpo principal
  const h = wing(0.4, 1.86, 0.4, 2.26, n, 6, 5, 2, { f: (k, r) => r === 0 && k > 1 && k < 4 });
  A.hip(0.4, 1.86, 0.4, 2.26, h + 0.02, 0.5, slate, { e: 0.07, cut: 0.52, cap: A.membrane('#8a8f96'), edge: cream, ridge: '#3f4d62' });
  for (const l of [0.74, 1.94]) A.dormer('f', 1.78, l, h + 0.06, 0.2, 0.17, 0.26, slate, cream, { edge: cream });
  for (const f of [0.8, 1.4]) A.dormer('l', f, 2.18, h + 0.06, 0.2, 0.17, 0.26, slate, cream, { edge: cream });
  const zc = h + 0.3;
  m.box(0.78, 1.44, 1.0, 1.66, zc - 0.1, zc + 0.08, cream); m.mass(0.78, 1.44, 1.0, 1.66, h, zc + 0.5);
  Q.dome(1.11, 1.33, zc + 0.08, 0.3, { drum: 0.24, wall: cream, top: copper, rise: 1.05, ribs: 12, spire: 0.26 });
  // pórtico de llegada
  Q.portico(1.86, 0.92, 1.76, 0.36, 0.06, 0.5, 4, cream, copper, { rise: 0.22 });
  Q.entrance('f', 1.866, 1.34, 0.06, 0.4, 0.38, '#f8efdd');
  Q.icon('f', 2.255, 1.34, 0.755, 0.14, 'cross', { ink: '#1fae62', d: 0.01 });
  K.sign('f', 2.22, 1.34, 0.565, 0.74, 0.09, 'HOSPITAL', { bg: '#2f5f4a', ink: '#ffffff', glow: true, d: 0.02 });
  // urgencias con vidrieras y patio
  const E = wing(0.4, 2.62, 2.34, 3.44, 2, 4, 8, 4, { l: (k, r) => r === 0 && k > 3 });
  A.gable(0.4, 2.62, 2.34, 3.44, E + 0.02, 0.4, 'f', slate, brick, { e: 0.07, g: 0.05, edge: cream, ridge: '#3f4d62' });
  K.clock('f', 2.63, 2.89, E + 0.16, 0.09); emergency(c, 3.444, '#f8efdd');
  for (const f of [0.8, 1.5, 2.2]) A.dormer('l', f, 3.3, E + 0.06, 0.2, 0.16, 0.26, slate, cream, { edge: cream });
  A.chimney(1.1, 2.72, E + 0.3, E + 0.66, 0.13, 0.2, brick, cream, 2, true);
  if (level > 1) { const W = wing(0.4, 1.36, 3.5, 4.72, 3, 4, 3, 6); A.hip(0.4, 1.36, 3.5, 4.72, W + 0.02, 0.4, slate, { e: 0.07, edge: cream, ridge: '#3f4d62' }); A.chimney(0.7, 4.2, W + 0.16, W + 0.56, 0.13, 0.13, brick, cream, 2, true); }
  if (level === 3) { const zt = Q.helipad(2.0, 2.89, E + 0.36, 0.44, 0.1, '#4f6f66'); for (const [f, l] of [[1.7, 2.6], [2.3, 2.6], [1.7, 3.18], [2.3, 3.18]]) m.box(f - 0.025, f + 0.025, l - 0.025, l + 0.025, E, E + 0.46, cream); if (lit || !night) Q.helicopter(2.0, 2.89, zt, '#e5463c', 0.5); }
}

/** De cristal: torre curva de vidrio azul entre aletas blancas, atrio y urgencias con cubierta verde. */
function hospitalGlass(c) {
  const { m, A, K, Q, level, lit, night } = c;
  const white = m.mat('#f2f6f9', null, { gloss: 0.3 });
  const roof = A.membrane('#a3abb4');
  const n = 4 + level;
  const H = 0.46 + (n - 1) * FLOOR;
  const [f0, f1, l0, l1] = [0.4, 1.98, 0.4, 2.26];
  const round2 = (a, b, l, d, r, off = 0) => { // rectángulo con las esquinas de la calle muy redondas
    const P = [[a - off, l - off]];
    const arc = (cf, cl, t0) => { for (let i = 0; i <= 8; i++) { const t = t0 + (i / 8) * (PI / 2); P.push([cf + sin(t) * (r + off), cl - cos(t) * (r + off)]); } };
    arc(b - r, l + r, 0); arc(b - r, d - r, PI / 2); P.push([a - off, d + off]);
    return P;
  };
  m.mass(f0, f1, l0, l1, 0, H);
  m.slab(round2(f0, f1, l0, l1, 0.5), 0, 0.46, Q.curtain({ z0: 0, fh: 0.46, cell: 0.18, tint: '#7fc4e4', frame: '#f2f6f9', band: 0.08, share: 1, hall: true }), white);
  m.slab(round2(f0, f1, l0, l1, 0.5), 0.46, H, Q.curtain({ z0: 0.46, cell: 0.14, tint: '#62b4e6', frame: '#cfe2ef', band: 0.2, share: 0.55, drapes: true }), roof);
  for (let r = 0; r < n; r++) m.slab(round2(f0, f1, l0, l1, 0.5, r === n - 1 ? 0.06 : 0.045), 0.46 + r * FLOOR - 0.025, 0.46 + r * FLOOR + (r === n - 1 ? 0.06 : 0.02), white, r === n - 1 ? roof : white);
  // vela blanca con la cruz
  const sail = m.mat('#f8fafb', (q) => { if (fr(q.b / FLOOR) < 0.03) q.s = -0.6; }); m.box(f0 + 0.3, f0 + 0.38, l1 - 0.3, l1 + 0.1, 0, H + 0.5, sail); m.box(f0 + 0.3, f0 + 0.98, l1 + 0.1, l1 + 0.16, 0, H + 0.5, sail);
  Q.icon('l', l1 + 0.16, f0 + 0.64, H + 0.22, 0.34, 'cross', { ink: '#1f8fe0' });
  Q.icon('f', f1 + 0.045, 1.35, H - 0.2, 0.34, 'cross', { bg: '#ffffff', ink: '#1f8fe0' });
  Q.entrance('f', f1 + 0.005, 1.35, 0.01, 0.56, 0.38, '#f2f6f9'); arrival(c, f1, white, A.metal('#dfe6ec', 0.5));
  K.sign('f', f1 + 0.62, 1.35, 0.55, 0.92, 0.14, 'HOSPITAL', { bg: '#1f6fb8', ink: '#ffffff', glow: true, d: 0.03 });
  const zt = Q.helipad(1.2, 1.3, H + 0.06, 0.56, 0.16, '#3f6f9a'); if (level === 3 && (lit || !night)) Q.helicopter(1.2, 1.3, zt, '#1f8fe0', 0.5);
  // urgencias: bandeja baja con jardín encima
  const E = 2 * FLOOR + 0.06;
  m.mass(0.4, 2.66, 2.26, 3.48, 0, E);
  m.slab(round2(0.4, 2.66, 2.3, 3.48, 0.34), 0, E, Q.curtain({ z0: 0, fh: E / 2, cell: 0.16, tint: '#7fc4e4', frame: '#f2f6f9', band: 0.14, share: 0.8 }), white);
  for (const z of [E / 2, E]) m.slab(round2(0.4, 2.66, 2.3, 3.48, 0.34, 0.05), z - 0.03, z + (z === E ? 0.05 : 0.02), white, z === E ? Q.turf : white);
  m.at([0, 0, E + 0.05], () => { if (level === 3) { A.tree(2.3, 2.6, 0.6, 'round'); A.tree(1.5, 2.56, 0.5, 'blossom'); } else { A.tree(2.2, 2.66, 0.6, 'round'); A.tree(1.3, 2.9, 0.55, 'tall'); A.bush(1.8, 3.1, 0.1, '#5ca548', { bloom: '#ffffff', flowers: 12 }); } A.bench(1.9, 2.8, 'f'); });
  if (level === 3) Q.solarField(0.55, 1.3, 2.5, 3.3, E + 0.05); else K.skylight(0.56, 1.1, 2.6, 3.2, E + 0.05, 'f', 0.14);
  emergency(c, 3.482, '#f2f6f9');
  if (level > 1) { const W = 3 * FLOOR + 0.06; m.mass(0.4, 1.4, 3.56, 4.72, 0, W); m.slab(round2(0.4, 1.4, 3.56, 4.72, 0.3), 0, W, Q.curtain({ z0: 0, fh: W / 3, cell: 0.145, tint: '#62b4e6', frame: '#cfe2ef', band: 0.18, share: 0.6, drapes: true }), white); for (let r = 1; r <= 3; r++) m.slab(round2(0.4, 1.4, 3.56, 4.72, 0.3, 0.04), (r * W) / 3 - 0.025, (r * W) / 3 + (r === 3 ? 0.05 : 0.02), white, r === 3 ? (level === 3 ? Q.turf : roof) : white); if (level === 3) m.at([0, 0, W + 0.05], () => { A.tree(1.05, 4.3, 0.55, 'round'); A.tree(0.7, 3.9, 0.5, 'blossom'); }); else K.hvac(0.8, 4.1, W + 0.05, 3); m.box(0.5, 1.2, 3.44, 3.6, 0.36, 0.66, Q.curtain({ z0: 0.36, fh: 0.3, cell: 0.12, frame: '#f2f6f9', share: 1 }), { top: white }); }
}
