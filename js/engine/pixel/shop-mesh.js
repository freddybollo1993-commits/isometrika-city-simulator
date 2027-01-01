/**
 * TIENDAS DE BARRIO (2×2) Y PUESTOS DE COMIDA (1×1)
 *   tiendas: verdulería azul de esquina ochavada · panadería con horno de leña · floristería rosa con invernadero ·
 *            librería verde con torreón de pizarra
 *   puestos: camión de tacos · yatái de fideos · parrilla de ladrillo · caseta de fruta y zumos
 * Crecen con el nivel y llevan una de cuatro parcelas alrededor. Piezas en arch-kit.js y shop-kit.js.
 */

import { drive, inTheWay } from './parking-plan.js';
import { hash, noise } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { shrink } from './wreck-art.js';

export const SHOP_LOT_DESIGNS = ['Estacionamiento lateral', 'Terraza con mesas', 'Carga y descarga', 'Bicis y jardinera'];
export const SHOP_KINDS = ['Verdulería', 'Panadería', 'Floristería', 'Librería'];
export const STALL_LOT_DESIGNS = ['Con papelera', 'Con árbol', 'Más taburetes', 'Con cajas'];

const fr = (v) => v - Math.floor(v);
const P = 0.06; // zócalo
const F = 0.58; // planta baja de un comercio
const UP = 0.5; // plantas de viviendas

// ---------------------------------------------------------------------------
// TIENDAS. La acera empieza en f = 1,74; el costado libre, en l = 1,48.
// ---------------------------------------------------------------------------

export function renderShop(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderShop({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 4;
  const c = openLot(o, { w: 2, top: [[30, 38, 46], [34, 44, 48], [26, 34, 42], [34, 52, 62]][kind][level - 1] });
  c.kind = kind;
  c.K = createShopKit(c);
  c.fl(0, 1.74, 0, 2, c.tiles(['#c9ced6', '#d3c8b4', '#d8cdc6', '#c4c8cc'][kind], 0.2, 0.2, { bond: kind === 1 ? 0.5 : 0, moss: 1 }));
  [grocer, bakery, florist, bookshop][kind](c);
  c.drive();
  shopLot(c);
  return c.finish();
}

/** Verdulería azul: ladrillo pintado, esquina ochavada, toldos corridos y cajones en la calle. */
function grocer({ m, A, K, level, door, person }) {
  const wall = A.brick('#4f8fd8', '#7fb0e6');
  const cream = m.mat('#efe6d2', (c) => { c.s = noise(c.a * 40, c.b * 40, 3) > 0.76 ? -0.35 : 0; });
  const navy = A.wood('#2c4a78');
  const B = K.chamfer(0.28, 1.28, 0.28, 1.44, 0.3);
  const n = level >= 2 ? 1 : 0;
  const H = F + 0.04 + n * UP + (level > 2 ? 0.04 : 0);
  m.mass(0.28, 1.28, 0.28, 1.44, 0, H);
  m.slab(B, 0, P, A.stone('#8f98a3', 0.06));
  m.slab(B, P, F, navy);
  m.slab(K.grow(B, 0.02), F - 0.02, F + 0.03, cream);
  if (n) m.slab(B, F + 0.03, H, wall);
  const amber = ['#f2a93a', '#fff4dc'];
  // planta baja: escaparates a las dos calles y puerta en el chaflán
  K.shopfront('f', 1.28, 0.7, 0.14, 0.68, 0.34, { goods: 'fruit', frame: cream, sill: true });
  K.shopfront('l', 1.44, 0.64, 0.14, 0.52, 0.34, { goods: 'greens', frame: cream, sill: true });
  m.onWall('f', 1.28, () => A.awning(0.3, 1.12, F - 0.02, 0.26, amber, 0.13));
  m.onWall('l', 1.44, () => A.awning(0.32, 0.96, F - 0.02, 0.2, amber, 0.11));
  K.facing(1.13, 1.29, Math.PI / 4, () => {
    A.door('l', 0, 0, P, 0.2, 0.4, { color: '#c8503f', glass: true, frame: cream, lamp: false });
    A.awning(-0.19, 0.19, F - 0.02, 0.2, amber, 0.11);
    if (n) { A.win('l', 0, 0, F + 0.14, 0.18, 0.27, { frame: A.white, lintel: cream, sill: cream, flowers: ['#f0506a', '#ffd23f', '#ffffff'] }); }
  });
  K.sign('f', 1.28, 0.7, F + 0.005, 0.64, 0.13, 'FRUTAS', { bg: '#24406c', rim: '#f2c14e', ink: '#fff4dc', glow: true, d: 0.05 });
  if (n) {
    for (const l of [0.48, 0.86]) A.win('f', 1.28, l, F + 0.17, 0.15, 0.27, { frame: A.white, lintel: cream, sill: cream });
    for (const f of [0.44, 0.82]) A.win('l', 1.44, f, F + 0.17, 0.15, 0.27, { frame: A.white, lintel: cream, sill: cream, flowers: f < 0.6 ? ['#ffd23f', '#ff9a3c'] : null });
  }
  if (level > 1) K.cornice(B, H + 0.03, cream);
  K.roofOn(B, H, 0.09, n ? wall : cream, A.membrane('#9299a0'), cream);
  if (level > 2) { // frontón del chaflán
    K.facing(1.13, 1.29, Math.PI / 4, () => { m.box(-0.2, 0.2, -0.04, 0.02, H + 0.1, H + 0.2, cream); m.tube([0, -0.04, H + 0.2], [0, 0.02, H + 0.2], 0.13, 0.13, cream, 16); m.tube([0, 0.02, H + 0.2], [0, 0.028, H + 0.2], 0.085, 0.085, m.mat('#4f9f48', (q) => { const d = Math.hypot(q.a, q.b); if (d < 0.05) { q.r = m.mat('#e5462f').r; q.s = (q.a - q.b) * -9; } }), 16); });
    // huerto de azotea bajo una pérgola
    const wm = A.wood('#a8713f');
    for (const [f, l] of [[0.66, 0.42], [0.66, 0.98], [1.12, 0.42], [1.12, 0.98]]) m.box(f - 0.012, f + 0.012, l - 0.012, l + 0.012, H, H + 0.36, wm);
    for (let l = 0.38; l < 1.03; l += 0.08) m.box(0.62, 1.16, l - 0.007, l + 0.007, H + 0.36, H + 0.38, wm);
    A.leaves([0.86, 0.7, H + 0.4], [0.2, 0.24, 0.045], '#5d9a48', { n: 110, leaf: 0.024, keep: A.cover(0.4) });
    for (const l of [0.5, 0.72, 0.94]) K.planter(1.04, 1.16, l - 0.09, l + 0.09, 0.001, wm);
    m.at([0, 0, H], () => { for (const l of [0.5, 0.8]) K.planter(1.0, 1.12, l - 0.12, l + 0.12, 0.07, wm, { color: '#6fb04a', bloom: '#e5462f' }); });
    K.tank(0.46, 1.16, H, 0.11, 0.18);
  }
  if (level > 1) { K.hut(0.34, 0.6, 0.34, 0.66, H, 0.25, cream, navy); K.hvac(0.5, 0.86, H, 1); if (level < 3) { K.vent(0.94, 0.5, H); A.antenna(0.42, 1.2, H); K.skylight(0.72, 1.0, 0.7, 1.1, H); } } else { K.hvac(0.56, 0.56, H, 2); K.skylight(0.72, 1.0, 0.76, 1.14, H); K.vent(0.42, 1.14, H); }
  A.downpipe(0.3, 1.455, 0, H);
  // cajones en la calle
  K.stand(1.3, 0.34, 1.04, [['fruit', '#e5462f', '#c8324f'], ['fruit', '#f4912e', '#f6c62c'], ['greens', '#7fb83a', '#4f9f48']], 'f', 0.17, level > 1 ? 2 : 1);
  if (level > 1) K.stand(1.46, 0.36, 0.84, [['greens', '#7b4a9c'], ['greens', '#86bf45']], 'l', 0.15);
  K.chest(1.58, 1.18, 0, 'fruit', 0.13, ['#f4912e']);
  K.chest(1.5, 1.32, 0, 'greens', 0.13, ['#dfe7c2']);
  K.easel(1.58, 0.22, 0.3);
  door[0] = 1.5; door[1] = 1.46;
  person(1.16, 1.44, { seed: 11, shirt: '#f4f1e6', apron: '#3f7a52', shade: false });
  person(1.72, 0.7, { seed: 4, shirt: '#e0577f', carry: 'bag', back: true });
  person(1.66, 1.02, { seed: 8, shirt: '#2f9a78', child: true });
}

/** Panadería: casa de estuco amarillo con tejado muy inclinado, mirador de pan y horno de leña en el costado. */
function bakery({ m, A, K, level, door, person, smoke, night, quiet }) {
  const wall = A.stucco('#f4cf6e', true);
  const stone = A.stone('#d8c6a0', 0.06);
  const oak = A.wood('#6e4730');
  const top = A.pantiles('#c2603a');
  const red = A.brick('#b0523a');
  const Z = P + F + (level > 1 ? 0.06 : -0.02);
  const rise = level > 1 ? 0.62 : 0.42;
  const [f0, f1, l0, l1] = [0.3, 1.16, 0.28, 1.18];
  A.block(f0, f1, l0, l1, 0, Z, wall, { base: stone, baseH: 0.12, quoins: m.mat('#e6d8b8') });
  A.gable(f0, f1, l0, l1, Z, rise, 'f', top, wall, { ridge: '#d4754a', edge: oak, e: 0.1, g: 0.09 });
  // entramado del hastial
  m.onWall('f', f1, () => m.group(() => { const mid = (l0 + l1) / 2; m.box(l0, l1, 0, 0.014, Z - 0.02, Z + 0.015, oak); for (const a of [mid - 0.2, mid, mid + 0.2]) m.box(a - 0.012, a + 0.012, 0, 0.012, Z, Z + rise - Math.abs(a - mid) * (rise / ((l1 - l0) / 2)) - 0.02, oak); }));
  if (level > 1) A.win('f', f1 + 0.012, 0.73, Z + 0.1, 0.16, 0.24, { frame: oak, lintel: oak, sill: oak, flowers: ['#f0506a', '#ffffff'], trim: 0.016 });
  // mirador con pan
  m.box(f1, f1 + 0.13, 0.36, 0.86, 0.1, 0.16, oak);
  m.box(f1, f1 + 0.12, 0.37, 0.85, 0.16, 0.52, m.mat('#3a2a20'));
  K.shopfront('f', f1 + 0.12, 0.61, 0.17, 0.46, 0.34, { goods: 'bread', frame: oak, cols: 3, back: '#f0c98a' });
  K.shopfront('l', 0.85, f1 + 0.06, 0.17, 0.09, 0.34, { goods: 'bread', frame: oak, cols: 1, back: '#f0c98a' });
  A.shed(f1 - 0.01, f1 + 0.17, 0.33, 0.89, 0.66, 0.13, 'f', top, { edge: oak });
  A.door('f', f1, 1.02, P, 0.18, 0.42, { color: '#7a4a2c', frame: stone, glass: true, lamp: false });
  A.steps(f1, 0.9, 1.14, P, stone, 2, 0.06);
  K.sign('f', f1, 0.61, 0.685, 0.32, 0.09, 'PAN', { bg: '#6e4730', rim: '#e6b566', ink: '#fff0c8', glow: true });
  K.blade('f', f1, 1.15, 0.5, 'bread', '#fff0d0');
  // costado: ventana y horno con su chimenea
  A.win('l', l1, 1.0, 0.24, 0.14, 0.24, { frame: oak, lintel: oak, sill: oak, shutters: null });
  const [a, b] = [0.36, 0.84];
  m.mass(a, b, l1, l1 + 0.24, 0, 0.4);
  m.box(a, b, l1, l1 + 0.24, 0, 0.36, red);
  m.box(a - 0.015, b + 0.015, l1, l1 + 0.255, 0.16, 0.185, stone);
  A.slope([b, l1 + 0.24, 0.36], [a, l1 + 0.24, 0.36], [0.5, l1 + 0.1, 0.62], [0.7, l1 + 0.1, 0.62], red, red, 0.01);
  A.slope([b, l1, 0.36], [b, l1 + 0.24, 0.36], [0.7, l1 + 0.1, 0.62], [0.7, l1, 0.62], red, red, 0.01);
  const tall = Z + rise + (level > 1 ? 0.2 : 0.1);
  m.tube([0.6, l1 + 0.08, 0.4], [0.6, l1 + 0.05, tall], 0.13, 0.085, red, 12);
  for (const z of [tall - 0.12, tall - 0.02]) m.tube([0.6, l1 + 0.05, z], [0.6, l1 + 0.05, z + 0.03], 0.105, 0.105, stone, 12);
  smoke(0.6, l1 + 0.05, tall + 0.06);
  m.onWall('l', l1 + 0.24, () => { // boca del horno
    const fire = m.mat('#3a2018', (q) => { const d = Math.hypot(q.a - 0.6, (q.b - 0.2) * 1.1); if (!quiet && d < 0.075) { q.r = K.GLOW; q.e = 5.4 - d * 22 + (noise(q.a * 60, q.b * 60, 3) - 0.5) * 1.6; } }, { edge: 0.5, snow: 0 });
    const pts = [[0.5, 0.004, 0.19], [0.7, 0.004, 0.19]]; for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; pts.push([0.6 + Math.cos(t) * 0.1, 0.004, 0.22 + Math.sin(t) * 0.09]); }
    m.poly(pts, fire, pts.map((q) => [q[0], q[2]]), [0, 1, 0]);
    if (!quiet) m.lamp([0.6, 0.12, 0.22], 0.7, 2);
  });
  // leñera
  for (let i = 0; i < 9; i++) { const [x, z] = [0.93 + (i % 3) * 0.055 + (Math.floor(i / 3) % 2) * 0.02, 0.03 + Math.floor(i / 3) * 0.048]; m.tube([x, l1 + 0.02, z], [x, l1 + 0.22, z], 0.026, 0.026, A.wood('#8a6240'), 7, true, m.mat('#d9b27c')); }
  if (level > 1) { A.dormer('l', 0.92, 1.14, Z + 0.04, 0.24, 0.2, 0.3, top, wall, { ridge: '#d4754a', edge: oak, win: { frame: oak } }); }
  if (level > 2) { // obrador detrás con lucernario y mesas de degustación
    A.chimney(0.5, 0.42, Z + 0.1, Z + 0.62, 0.11, 0.11, red, stone, 1, false);
    A.dormer('l', 0.5, 1.14, Z + 0.04, 0.2, 0.18, 0.3, top, wall, { ridge: '#d4754a', edge: oak, win: { frame: oak } });
    K.diner(1.52, 0.28, { r: 0.07, d: 0.15, axis: 'f', who: ['#3f7fd0'], parasol: ['#f4cf6e', '#fff7e6'], pr: 0.19 });
    A.gardenLamp(1.66, 1.2, 0.46);
  } else A.bench(1.42, 0.6, 'l', '#8a5a34');
  A.pot(1.32, 1.2, 1, '#bf5f38', '#f0506a');
  A.pot(1.32, 0.9, 0.8, '#bf5f38', '#ffd23f');
  K.easel(1.56, 0.84, 0.2);
  K.sack(1.24, 0.3, 0, '#e6dcc4', 0.9);
  A.bike(1.3, 1.36, 0.1, '#3f8f5a');
  door[0] = 1.44; door[1] = 1.02;
  person(1.68, 0.62, { seed: 3, shirt: '#7c5cc4', carry: 'bag' });
}

/** Floristería: casita rosa y, a la calle, un invernadero de hierro blanco lleno de plantas. */
function florist({ m, A, K, level, door, person }) {
  const wall = A.stucco('#f29bc0');
  const trim = A.white;
  const iron = m.mat('#3f8f72', null, { gloss: 0.3 });
  const top = A.scales('#a34a72', 0.046, 0.05);
  const n = level > 2 ? 2 : 1;
  const H = P + F + (n - 1) * UP;
  const stone = m.mat('#e8ddd0');
  // casa al fondo
  A.block(0.28, 0.8, 0.28, 1.44, 0, H, wall, { base: stone, corners: trim, band: n > 1 ? [P + F] : [] });
  A.gable(0.28, 0.8, 0.28, 1.44, H, 0.3, 'l', top, wall, { ridge: '#c0668e', e: 0.05, g: 0.05 });
  A.win('l', 1.44, 0.54, 0.24, 0.15, 0.26, { shutters: '#3f8f72', flowers: ['#ffffff', '#ffd23f'] });
  if (n > 1) { A.win('l', 1.44, 0.54, P + F + 0.15, 0.15, 0.26, { shutters: '#3f8f72', flowers: ['#ffffff', '#c084fc'] }); for (const l of [0.5, 0.86, 1.22]) A.win('f', 0.8, l, P + F + 0.15, 0.14, 0.26, { shutters: l === 0.86 ? null : '#3f8f72' }); }
  A.win('l', 1.45, 0.54, H + 0.06, 0.09, 0.13, { arch: true, trim: 0.014, spill: false });
  // invernadero
  const [g0, g1] = level > 1 ? [0.34, 1.0] : [0.4, 0.94];
  const f1 = level > 1 ? 1.36 : 1.22;
  const zb = 0.1;
  const ze = level > 1 ? 0.42 : 0.36;
  const r = (g1 - g0) / 2;
  m.mass(0.8, f1, g0, g1, 0, ze);
  for (const q of [[0.8, f1, g0, g0 + 0.03], [0.8, f1, g1 - 0.03, g1], [f1 - 0.03, f1, g0, g0 + r - 0.11], [f1 - 0.03, f1, g0 + r + 0.11, g1]]) m.box(...q, 0, zb, A.brick('#c77a86', '#ecd8d4'));
  m.box(0.8, f1 - 0.02, g0 + 0.02, g1 - 0.02, 0, 0.012, m.mat('#d9c9b6'));
  const bank = ['#f0506a', '#ffd23f', '#c084fc', '#ffffff', '#ff9ac0', '#ff8a3c'];
  for (let i = 0; i < (level > 1 ? 3 : 2); i++) for (const s of [0, 1]) { // bancadas de plantas
    const f = 0.9 + i * 0.16;
    const l = s ? g1 - 0.11 : g0 + 0.11;
    A.pot(f, l, 1, '#bf5f38', bank[(i * 2 + s) % 6], 0.06);
    if (i % 2 === 0) A.leaves([f + 0.05, l, 0.34], [0.07, 0.07, 0.1], '#5caa4e', { n: 40, leaf: 0.03, evergreen: true });
  }
  m.ball([0.96, (g0 + g1) / 2, 0.4], [0.05, 0.05, 0.05], m.mat('#8a5a34'), 5); A.leaves([0.96, (g0 + g1) / 2, 0.44], [0.1, 0.1, 0.07], '#6fb04a', { n: 50, leaf: 0.03, evergreen: true });
  const gm = K.vault(0.8, f1, g0, g1, ze, r * 0.95, 'f', iron, { bay: 0.18 });
  K.glassWall('l', g1, 0.8, f1, zb, ze, iron, gm, level > 1 ? 4 : 3);
  K.glassWall('f', f1, g0, g0 + r - 0.1, zb, ze, iron, gm, 2);
  K.glassWall('f', f1, g0 + r + 0.1, g1, zb, ze, iron, gm, 2);
  A.door('f', f1, g0 + r, 0.012, 0.18, ze - 0.03, { color: '#3f8f72', glass: true, frame: iron, lamp: false });
  if (!m.night || !A.dead) m.lamp([1.05, (g0 + g1) / 2, 0.3], 0.8, 2);
  // tienda: puerta de la casa y toldo
  K.shopfront('f', 0.8, 1.22, 0.16, 0.3, 0.3, { goods: 'flowers', frame: trim, sill: true, cols: 2, back: '#f7d8e4' });
  m.onWall('f', 0.8, () => A.awning(1.04, 1.42, P + F - 0.04, 0.2, ['#3f8f72', '#ffffff'], 0.1));
  K.sign('f', 0.8, 1.22, P + F - 0.02, 0.36, 0.09, 'FLORES', { bg: '#2f6b55', rim: '#f6d7e4', ink: '#fff4f8', glow: true });
  // escalera de flores en la acera
  const wm = A.wood('#9a6a40');
  const step = (f, a, b, k) => { for (let i = 0; i < k; i++) { m.box(f + i * 0.1, f + i * 0.1 + 0.09, a, b, 0, 0.05 + (k - 1 - i) * 0.07, wm); const N = Math.round((b - a) / 0.1); for (let j = 0; j < N; j++) A.pot(f + i * 0.1 + 0.045, a + ((j + 0.5) * (b - a)) / N, 0.72, ['#bf5f38', '#e9e4d6', '#5f8fae'][(i + j) % 3], bank[(i * 3 + j * 2) % 6], 0.05 + (k - 1 - i) * 0.07); } };
  step(0.96, 1.08, 1.42, level > 1 ? 3 : 2);
  if (level > 1) { step(1.42, 0.24, 0.52, 2); K.chest(1.5, 0.86, 0, 'flowers', 0.13, ['#f0506a', '#ffffff']); K.chest(1.58, 1.0, 0, 'flowers', 0.13, ['#ffd23f', '#ff8a3c']); }
  if (level > 2) { A.chimney(0.42, 0.4, H + 0.08, H + 0.46, 0.1, 0.1, A.brick('#c77a86'), stone, 1); A.ivy('f', 0.8, 0.3, 0.52, P + F, H, 1.4, '#ffffff'); A.gardenLamp(1.66, 1.18, 0.46); K.stand(1.5, 1.18, 1.44, [['flowers', '#ff9ac0'], ['flowers', '#c084fc']], 'f', 0.13); } else A.ivy('l', 1.44, 0.3, 0.42, 0.05, P + F, 1.4, '#ffffff');
  A.pot(1.3, 1.16, 1.3, '#e9e4d6', null); K.easel(1.62, 0.74, 0.2);
  m.tube([1.44, 1.1, 0], [1.44, 1.1, 0.06], 0.03, 0.034, A.metal('#8fb0c4'), 9); // regadera
  door[0] = f1 + 0.1; door[1] = g0 + r;
  person(1.3, 1.34, { seed: 5, shirt: '#f4f1e6', apron: '#3f8f72' });
  person(1.64, 0.5, { seed: 7, shirt: '#e8a22c', carry: 'bag', back: true });
}

/** Librería: ladrillo burdeos sobre un frente verde, tejado de pizarra y torreón con aguja en la esquina. */
function bookshop({ m, A, K, level, door, person }) {
  const wall = A.brick('#9a4a3c');
  const green = m.mat('#3f8a5c', (c) => { const g = fr(c.a / 0.16); c.s = c.b < 0.13 && c.b > 0.05 && g > 0.14 && g < 0.86 ? -0.5 : 0; });
  const stone = m.mat('#d9c9a6');
  const slate = A.shingles('#4d5a6b', 0.044, 0.052, 0.9);
  const B = K.chamfer(0.28, 1.24, 0.3, 1.42, 0.3);
  const n = level - 1;
  const H = F + 0.05 + n * UP;
  m.mass(0.28, 1.24, 0.3, 1.42, 0, H);
  m.slab(B, 0, 0.05, stone);
  m.slab(B, 0.05, F, green);
  m.slab(K.grow(B, 0.03), F - 0.005, F + 0.045, stone);
  if (n) m.slab(B, F + 0.045, H, wall);
  const wd = { frame: A.white, lintel: stone, sill: stone };
  // escaparates en arco llenos de libros
  for (const l of level > 1 ? [0.5, 0.88] : [0.5, 0.88]) K.shopfront('f', 1.24, l, 0.15, 0.27, 0.32, { goods: 'books', frame: green, cols: 2, back: '#d9b27c', sill: stone });
  K.shopfront('l', 1.42, 0.6, 0.15, 0.48, 0.32, { goods: 'books', frame: green, cols: 3, back: '#d9b27c', sill: stone });
  for (const l of [0.31, 0.69, 1.07]) m.box(1.24, 1.262, l - 0.022, l + 0.022, 0.05, F, green);
  for (const f of [0.31, 0.89]) m.box(f - 0.022, f + 0.022, 1.42, 1.442, 0.05, F, green);
  K.sign('f', 1.24, 0.69, F - 0.1, 0.66, 0.1, 'LIBROS', { bg: '#2a5f40', rim: '#e6c46a', ink: '#ffe9a8', glow: true, d: 0.045 });
  K.facing(1.09, 1.27, Math.PI / 4, () => {
    A.door('l', 0, 0, 0.05, 0.19, 0.38, { color: '#6f3a28', glass: true, fan: true, frame: green, lamp: false });
    m.box(-0.14, 0.14, 0, 0.1, 0, 0.03, stone);
  });
  for (let i = 0; i < n; i++) {
    const z = F + 0.16 + i * UP;
    for (const l of [0.5, 0.86]) A.win('f', 1.24, l, z, 0.14, 0.27, { ...wd, flowers: i === 0 ? ['#ffffff', '#ffd23f'] : null });
    for (const f of [0.46, 0.8]) A.win('l', 1.42, f, z, 0.14, 0.27, wd);
  }
  // tejado: dos cuerpos en cruz con la esquina libre para el torreón
  K.cornice(B, H + 0.01, stone, 0.8);
  const rz = H + 0.02;
  const rise = level > 1 ? 0.36 : 0.3;
  A.hip(0.28, 1.2, 0.3, 1.38, rz, rise, slate, { ridge: '#6a7788', e: 0.03, cut: level > 2 ? undefined : 0.72, cap: A.membrane('#7f8a96'), edge: stone });
  A.dormer('f', 1.16, 0.56, rz + 0.01, 0.2, 0.19, 0.3, slate, A.white, { ridge: '#6a7788' });
  if (level > 1) A.dormer('l', 0.56, 1.34, rz + 0.01, 0.2, 0.19, 0.3, slate, A.white, { ridge: '#6a7788' });
  A.chimney(0.4, 0.44, rz + 0.08, rz + rise + 0.07, 0.1, 0.14, wall, stone, 2);
  // torreón octogonal sobre el chaflán
  if (level > 1) {
    const [cf, cl, r] = [1.07, 1.25, 0.2];
    const oct = (k) => Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * 2 * Math.PI + Math.PI / 8; return [cf + Math.cos(t) * k, cl + Math.sin(t) * k]; });
    const z0 = F + 0.1;
    const z1 = H + (level > 2 ? 0.3 : 0.24);
    const cone = (a, b, ra, rb, mt) => { const [p, q] = [oct(ra), oct(rb)]; m.group(() => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; A.slope([...p[i], a], [...p[j], a], [...q[j], b], [...q[i], b], mt, stone, 0.004); } }); };
    cone(z0 - 0.06, z0 + 0.06, r * 0.5, r, stone);
    m.slab(oct(r), z0 + 0.05, z1, green);
    m.mass(cf - r, cf + r, cl - r, cl + r, z0, z1);
    for (let i = 0; i < n + 1; i++) {
      const z = z0 + 0.12 + i * UP * 0.96;
      if (z + 0.25 > z1 + 0.02) continue;
      for (const t of [0, 1, 2]) { const a = (t * Math.PI) / 4; K.facing(cf + Math.cos(a) * r * 0.925, cl + Math.sin(a) * r * 0.925, a, () => A.win('l', 0, 0, z, 0.1, 0.27, { frame: A.white, trim: 0, sill: false, cols: 1, curtain: null, lit: true, spill: t === 1 })); }
      m.slab(oct(r + 0.018), z + 0.3, z + 0.335, stone);
    }
    m.slab(oct(r + 0.035), z1 - 0.02, z1 + 0.02, stone);
    const tip = z1 + (level > 2 ? 0.66 : 0.44);
    const fish = A.scales('#3d4a5c', 0.04, 0.045);
    cone(z1 + 0.02, z1 + 0.12, r + 0.045, r * 0.72, fish);
    cone(z1 + 0.12, tip, r * 0.72, 0.008, fish);
    const gold = m.mat('#e0b040', null, { gloss: 0.9 });
    m.ball([cf, cl, tip + 0.01], 0.018, gold, 5); m.tube([cf, cl, tip], [cf, cl, tip + 0.13], 0.005, 0.003, gold, 4);
    if (level > 2) { m.box(cf - 0.06, cf + 0.06, cl - 0.003, cl + 0.003, tip + 0.075, tip + 0.084, gold); m.poly([[cf + 0.05, cl, tip + 0.05], [cf + 0.1, cl, tip + 0.08], [cf + 0.05, cl, tip + 0.11]], gold); }
  }
  // puesto de libros usados
  const wm = A.wood('#8a5a34');
  if (level > 1) {
    m.box(1.4, 1.6, 0.34, 0.86, 0, 0.1, wm); K.crate(1.4, 0.47, 0.1, 0.24, 0.19, 'books'); K.crate(1.4, 0.73, 0.1, 0.24, 0.19, 'books');
    for (const [f, l] of [[1.4, 0.35], [1.6, 0.35], [1.4, 0.85], [1.6, 0.85]]) m.box(f - 0.009, f + 0.009, l - 0.009, l + 0.009, 0, f < 1.5 ? 0.46 : 0.4, wm);
    m.at([1.36, 0, 0], () => m.onWall('f', 0, () => A.awning(0.3, 0.9, 0.47, 0.28, ['#3f8a5c', '#f4ead2'], 0.07)));
  } else { K.chest(1.44, 0.44, 0, null, 0.14); K.crate(1.37, 0.72, 0, 0.26, 0.17, 'books'); }
  K.easel(1.6, 1.04, 0.2);
  A.pot(1.36, 1.0, 1.1, '#3a4656', null); A.pot(1.02, 1.56, 1.1, '#3a4656', null);
  if (level > 2) { A.gardenLamp(1.64, 1.28, 0.5); A.ivy('l', 1.42, 0.3, 0.4, 0.05, H, 1.2); }
  door[0] = 1.44; door[1] = 1.46;
  person(1.68, 0.6, { seed: 2, shirt: '#3f6fae', back: true });
  person(1.52, 1.3, { seed: 9, shirt: '#8c2f39', carry: 'bag' });
}

/** Costado de la tienda y remates de la acera. */
function shopLot(c) {
  const { m, A, K, lot, level, kind, fl, tiles, asphalt, paint, car, carColor, truck, person, look, lit } = c;
  const free = (f, l, r = 0.02) => !inTheWay(f, l, r);
  if (lot === 0 || lot === 1) {
    fl(0.3, 1.74, 1.5, 1.96, asphalt);
    for (const l of [1.5, 1.95]) fl(lot ? 0.3 : 0.85, lot ? 1.0 : 1.5, l, l + 0.014, paint('#f2f4f6'));
    for (const [a, b] of [[1.475, 1.5], [1.965, 1.99]]) m.box(0.3, 1.72, a, b, 0, 0.022, m.mat('#d5d9da'));
    car(lot ? 0.65 : 1.175, 1.73, carColor);
    A.bins(0.4, 1.56);
    if (lot === 0) { K.skip(0.62, 1.72, '#3f7f56', 'l'); }
    if (lot === 1 && level > 0) { for (const l of [0.3]) K.planter(1.62, 1.7, l - 0.18, l + 0.1, 0.08, A.wood('#9a6a40'), { bloom: '#f0506a' }); }
  } else if (lot === 2) {
    fl(0.3, 1.74, 1.5, 1.96, asphalt);
    for (let f = 0.5; f < 1.4; f += 0.14) fl(f, f + 0.05, 1.52, 1.94, paint('#f2c230'));
    truck(0.9, 1.73, 'van', '#eef2f7');
    K.pallet(0.42, 1.72, (z) => { K.carton(0.38, 1.66, z, 0.12, 0.12, 0.1); K.carton(0.46, 1.79, z, 0.13, 0.13, 0.09, '#b98a54'); K.carton(0.4, 1.7, z + 0.1, 0.1, 0.1, 0.08); });
    K.carton(1.42, 1.54, 0, 0.1, 0.1, 0.09);
  } else {
    fl(0.28, 1.7, 1.48, 1.98, tiles('#b9a58c', 0.09, 0.14, { bond: 0.5, moss: 1 }));
    A.tree(0.56, 1.74, 0.95, ['round', 'olive', 'blossom', 'tall'][kind]);
    A.lowWall(0.42, 0.7, 1.6, 1.88, 0.07, A.brick('#a9644c'), m.mat('#d8cdb8'));
    A.bench(0.92, 1.66, 'l');
    for (const f of [1.14, 1.3, 1.46]) { if (free(f, 1.74)) A.bike(f, 1.74, 0.15, ['#d9362c', '#2f6fd0', '#f2a93a'][Math.round(f * 7) % 3]); }
    for (const f of [1.1, 1.26, 1.42, 1.58]) m.path([[f, 1.66, 0], [f, 1.66, 0.13], [f, 1.82, 0.13], [f, 1.82, 0]], 0.007, A.metal('#9aa6b2'), 5);
  }
  if (free(1.92, 0.12)) K.streetLamp(1.86, 0.1, 1.0, [0.2, 1]);
  if (drive.mode !== 'a' && drive.mode !== 'b') A.bins(1.64, 0.06);
  person(1.9, 1.3, { seed: 6 + kind, shirt: ['#c2447c', '#2f6fd0', '#3f9a63', '#e8a22c'][kind] });
}

// ---------------------------------------------------------------------------
// PUESTOS (1×1). La acera empieza en f = 0,74.
// ---------------------------------------------------------------------------

export function renderStall(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderStall({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 4;
  const c = openLot(o, { w: 1, top: [20, 22, 27][level - 1] });
  c.kind = kind;
  c.K = createShopKit(c);
  c.fl(0, 0.74, 0, 1, c.tiles(['#d8c3a0', '#b9b4ac', '#c9a78c', '#cfd3c0'][kind], 0.125, 0.125, { bond: kind % 2 ? 0.5 : 0, moss: 1 }));
  [tacos, ramen, grill, juice][kind](c);
  stallLot(c);
  return c.finish(9);
}

/** Rueda de carro con radios, mirando al costado. */
const wheel = (m, A, f, l, r, color = '#2b303c') => { m.tube([f, l, r], [f, l + 0.025, r], r, r, m.mat(color), 12, true, m.mat('#c9d0d8', (q) => { const d = Math.hypot(q.a, q.b) / r; if (d > 0.68) { q.r = m.mat(color).r; } else q.s = fr((Math.atan2(q.b, q.a) / 6.283) * 6) < 0.3 ? 0.6 : -0.7; })); };

/** Tacos: del carrito con sombrilla al remolque plateado y naranja con su barra. */
function tacos({ m, A, K, level, door, person, smoke, lit }) {
  const orange = m.mat('#f0812c', null, { gloss: 0.5 });
  const green = ['#2f9a4c', '#fff4dc'];
  const steel = A.metal('#cfd8e0', 0.9);
  if (level === 1) {
    m.box(0.3, 0.56, 0.26, 0.74, 0.09, 0.26, orange, { top: steel, f: m.mat('#f0812c', (q) => { const k = fr(q.a / 0.06); if (q.b > 0.12 && q.b < 0.2 && Math.abs(k - 0.5) < (q.b - 0.12) * 5) q.r = m.mat('#2f9a4c').r; }) });
    m.mass(0.3, 0.56, 0.26, 0.74, 0, 0.3);
    m.box(0.56, 0.62, 0.28, 0.72, 0.235, 0.25, A.wood('#b07a45'));
    for (const l of [0.27, 0.72]) wheel(m, A, 0.43, l, 0.075);
    for (const [l, k] of [[0.36, '#e5462f'], [0.46, '#4f9f48'], [0.56, '#f6c62c']]) m.tube([0.4, l, 0.26], [0.4, l, 0.3], 0.03, 0.036, steel, 9, true, K.heap('fruit', 0.012, [k]));
    A.parasol(0.4, 0.5, ['#f0812c', '#2f9a4c'], 0.62, 0.33);
  } else {
    const [f0, f1, l0, l1] = [0.22, 0.56, 0.12, 0.88];
    const Z = 0.58;
    m.mass(f0, f1, l0, l1, 0, Z);
    const skin = m.mat('#d8e0e6', (q) => { if (q.b < 0.24) { q.r = orange.r; } const g = fr(q.a / 0.19); q.s = g < 0.05 ? -0.8 : 0; if (Math.abs(q.b - 0.24) < 0.012) { q.r = m.mat('#2f9a4c').r; q.s = 0; } }, { gloss: 0.6 });
    m.box(f0, f1, l0, l1, 0.09, Z - 0.05, skin);
    m.slab([[f0 - 0.01, l0 - 0.01], [f1 + 0.01, l0 - 0.01], [f1 + 0.01, l1 + 0.01], [f0 - 0.01, l1 + 0.01]], Z - 0.05, Z, orange, m.mat('#eef2f5'));
    for (const l of [0.14, 0.845]) for (const f of [0.3, 0.46]) wheel(m, A, f, l, 0.055);
    // ventanilla y barra
    K.shopfront('f', f1, 0.5, 0.25, 0.5, 0.22, { goods: 'cafe', frame: steel, cols: 1, thin: 0.01, back: '#f0c98a' });
    m.box(f1, f1 + 0.1, 0.22, 0.78, 0.225, 0.242, A.wood('#b07a45'));
    m.onWall('f', f1, () => A.awning(0.2, 0.8, Z - 0.02, 0.2, green, 0.06));
    A.win('l', l1, 0.38, 0.3, 0.14, 0.14, { frame: steel, trim: 0, sill: false, rows: 1 });
    for (let i = 0; i < 3; i++) K.stool(0.7, 0.3 + i * 0.2, 0, '#2f9a4c');
    K.vent(0.32, 0.3, Z, 0.9);
    if (level > 2) {
      K.sign('f', 0.44, 0.52, Z + 0.02, 0.56, 0.14, 'TACOS', { bg: '#2f7a3f', rim: '#ffd23f', ink: '#fff4dc', glow: true, d: 0.03 });
      // cactus gigante
      const cm = m.mat('#3f9a55', (q) => { q.s = fr(q.a / 0.022) < 0.3 ? -0.9 : 0.2; });
      m.tube([0.34, 0.84, Z], [0.34, 0.84, Z + 0.25], 0.042, 0.042, cm, 9); m.ball([0.34, 0.84, Z + 0.25], 0.042, cm, 6);
      m.path([[0.34, 0.84, Z + 0.1], [0.34, 0.93, Z + 0.1], [0.34, 0.93, Z + 0.19]], 0.022, cm, 7); m.ball([0.34, 0.93, Z + 0.19], 0.022, cm, 4);
      K.bulbs([0.72, 0.06, 0.6], [0.72, 0.94, 0.6], 0.06, ['#f0506a', '#ffd23f', '#2f9a4c', '#3f8fd0']);
      for (const l of [0.06, 0.94]) m.tube([0.72, l, 0], [0.72, l, 0.62], 0.009, 0.009, A.iron, 5);
    }
  }
  smoke(0.36, 0.4, level > 1 ? 0.78 : 0.42);
  door[0] = 0.74; door[1] = 0.5;
  person(0.27, 0.5, { seed: 11, shirt: '#f4f1e6', apron: '#f0812c', hat: '#e6d08a', shade: false }, level > 1 ? 0.1 : 0);
  person(0.84, 0.36, { seed: 4, shirt: '#7c5cc4', back: true });
  if (level > 1) person(0.82, 0.7, { seed: 7, shirt: '#2f6fd0', carry: 'bag' });
}

/** Fideos: yatái de madera con tejado de teja curva, cortinillas rojas y farolillos. */
function ramen({ m, A, K, level, door, person, smoke, lit }) {
  const wood = A.wood('#8a4f30');
  const dark = A.wood('#5d3322');
  const top = A.pantiles('#4f5a68', 0.05, 0.07);
  const [f0, f1, l0, l1] = level > 1 ? [0.2, 0.56, 0.14, 0.86] : [0.28, 0.56, 0.24, 0.76];
  const Z = level > 1 ? 0.56 : 0.5;
  m.mass(f0, f1, l0, l1, 0, Z);
  m.box(f0, f1, l0, l1, level > 1 ? 0 : 0.07, 0.2, A.planks('#a8643c', 0.04), { top: A.wood('#c79a62') });
  if (level === 1) for (const l of [l0 - 0.02, l1 - 0.005]) wheel(m, A, 0.42, l, 0.085, '#5d3322');
  m.box(f1, f1 + 0.1, l0 - 0.01, l1 + 0.01, 0.2, 0.216, A.wood('#c98f55'));
  if (level > 1) m.box(f0, f0 + 0.03, l0, l1, 0.2, Z, A.planks('#8a4f30', 0.05));
  for (const [f, l] of [[f0 + 0.02, l0 + 0.02], [f0 + 0.02, l1 - 0.02], [f1 - 0.02, l0 + 0.02], [f1 - 0.02, l1 - 0.02]]) m.box(f - 0.014, f + 0.014, l - 0.014, l + 0.014, 0.2, Z, dark);
  // ollas, cuencos y estante
  const pot = A.metal('#c7cfd7', 0.9);
  for (const [l, r] of [[l0 + 0.14, 0.055], [l0 + 0.28, 0.045]]) { m.tube([f0 + 0.15, l, 0.2], [f0 + 0.15, l, 0.28], r, r, pot, 10, true, m.mat('#d9a05a')); smoke(f0 + 0.15, l, 0.4); }
  for (let i = 0; i < 4; i++) m.tube([f1 + 0.05, l0 + 0.12 + i * 0.15, 0.216], [f1 + 0.05, l0 + 0.12 + i * 0.15, 0.24], 0.016, 0.03, m.mat(i % 2 ? '#c8372d' : '#f4f1e6'), 8, true, m.mat('#e0b060'));
  if (level > 1) { m.box(f0 + 0.03, f0 + 0.1, l0 + 0.03, l1 - 0.03, 0.38, 0.39, wood); for (let i = 0; i < 9; i++) m.tube([f0 + 0.07, l0 + 0.08 + i * 0.068, 0.39], [f0 + 0.07, l0 + 0.08 + i * 0.068, 0.44], 0.014, 0.012, m.mat(['#3f7f52', '#f4f1e6', '#c8372d'][i % 3]), 6); }
  // tejado curvo: dos faldones por lado, más tendido abajo
  const mid = (f0 + f1) / 2 + 0.03;
  const e = 0.13;
  const roof = (z, k = 1) => {
    const ridge = z + 0.2 * k;
    const [a0, a1] = [l0 - 0.09 * k, l1 + 0.09 * k];
    for (const s of [-1, 1]) {
      const w = (f1 - f0) / 2 + e;
      const A1 = mid + s * w * k;
      const A2 = mid + s * w * 0.5 * k;
      A.slope([A1, a0, z + 0.02], [A1, a1, z + 0.02], [A2, a1, z + 0.075 * k], [A2, a0, z + 0.075 * k], top, dark, 0.022);
      A.slope([A2, a0, z + 0.075 * k], [A2, a1, z + 0.075 * k], [mid, a1, ridge], [mid, a0, ridge], top, dark, 0.022);
    }
    m.tube([mid, a0 - 0.01, ridge + 0.01], [mid, a1 + 0.01, ridge + 0.01], 0.022, 0.022, m.mat('#39424e'), 7);
    for (const l of [a0 - 0.01, a1 + 0.01]) m.ball([mid, l, ridge + 0.03], 0.028, m.mat('#39424e'), 5);
    m.poly([[mid - (f1 - f0) / 2, a1 - 0.07, z], [mid + (f1 - f0) / 2, a1 - 0.07, z], [mid, a1 - 0.07, ridge - 0.02]], wood, null, [0, 1, 0]);
  };
  roof(Z);
  if (level > 2) { m.box(mid - 0.1, mid + 0.1, 0.27, 0.73, Z + 0.14, Z + 0.36, wood); K.sign('f', mid + 0.1, 0.5, Z + 0.19, 0.42, 0.15, 'RAMEN', { bg: '#f4ead2', rim: '#5d3322', ink: '#b02a22', glow: true, d: 0.02 }); const z = Z + 0.36; for (const s of [-1, 1]) A.slope([mid + s * 0.17, 0.24, z], [mid + s * 0.17, 0.76, z], [mid, 0.76, z + 0.1], [mid, 0.24, z + 0.1], top, dark, 0.02); m.tube([mid, 0.23, z + 0.105], [mid, 0.77, z + 0.105], 0.018, 0.018, m.mat('#39424e'), 6); }
  // cortinillas
  const red = m.mat('#c8372d', (q) => { if (Math.hypot(fr((q.a - l0) / 0.145) - 0.5, (q.b - (Z - 0.09)) / 0.145) < 0.24) { q.r = m.mat('#fff4e0').r; } if (lit) q.e = 3.2; });
  m.onWall('f', f1 + 0.03, () => { const n = Math.round((l1 - l0) / 0.145); for (let i = 0; i < n; i++) { const a = l0 + 0.005 + i * 0.145; m.box(a, a + 0.136, 0, 0.006, Z - 0.16, Z - 0.02, red); } });
  // farolillos
  const lantern = (f, l, z, k = 1) => { m.ball([f, l, z], [0.034 * k, 0.034 * k, 0.046 * k], m.mat('#dc3a2c', (q) => { q.s = fr(q.z / 0.014) < 0.3 ? -0.8 : 0.3; if (lit) q.e = 4.6 + (fr(q.z / 0.014) < 0.3 ? -1 : 0.4); }, { snow: 0 }), 7); for (const d of [-0.046, 0.036]) m.tube([f, l, z + d * k], [f, l, z + (d + 0.01) * k], 0.016 * k, 0.016 * k, m.mat('#2b2320'), 6); if (lit) m.lamp([f, l, z], 0.6, 2); };
  for (const l of level > 1 ? [l0 - 0.03, l1 + 0.03] : [l1 + 0.03]) lantern(f1 + 0.11, l, Z - 0.1, 1.15);
  if (level > 2) { for (const l of [0.34, 0.5, 0.66]) lantern(f1 + 0.13, l, Z - 0.03, 0.7); }
  for (let i = 0; i < (level > 1 ? 4 : 2); i++) K.stool(0.73, l0 + 0.12 + i * 0.16, 0, '#c8372d', 0.11);
  door[0] = 0.78; door[1] = 0.5;
  person(f0 + 0.24, 0.56, { seed: 1, shirt: '#2b3350', apron: '#f4f1e6', hat: '#f4f1e6', shade: false });
  person(0.74, l0 + 0.14, { seed: 6, shirt: '#3f9a63', sit: true, back: true, shade: false });
  if (level > 1) person(0.74, l0 + 0.46, { seed: 3, shirt: '#e8a22c', sit: true, back: true, shade: false });
}

/** Parrilla: horno de ladrillo con chimenea bajo un tejadillo de chapa. */
function grill({ m, A, K, level, door, person, smoke, quiet, lit }) {
  const brick = A.brick('#a8503a');
  const wood = A.wood('#7a4c2e');
  const tin = A.seam('#9aa7b3', 0.07);
  const cap = m.mat('#cdbfa6');
  const big = level > 1;
  const [l0, l1] = big ? [0.14, 0.86] : [0.24, 0.72];
  // parrilla
  m.mass(0.2, 0.5, l0, l1, 0, 0.5);
  m.box(0.2, 0.44, l0, l0 + 0.34, 0, 0.2, brick);
  m.box(0.2, 0.25, l0, l0 + 0.34, 0.2, 0.34, brick);
  const coal = m.mat('#4a2a22', (q) => { const n = hash(Math.floor(q.f / 0.018), Math.floor(q.l / 0.018), 3); if (!quiet && n > 0.35) { q.r = K.GLOW; if (m.night) q.e = 3 + n * 2.4; else q.t = 0.6 + n * 2.4; } }, { snow: 0 });
  m.box(0.25, 0.44, l0 + 0.02, l0 + 0.32, 0.2, 0.212, coal);
  for (let l = l0 + 0.03; l < l0 + 0.33; l += 0.022) m.tube([0.25, l, 0.24], [0.45, l, 0.24], 0.0035, 0.0035, A.iron, 3, false);
  for (let i = 0; i < 5; i++) { const [f, l] = [0.31 + (i % 2) * 0.07, l0 + 0.06 + i * 0.05]; m.ball([f, l, 0.252], [0.03, 0.02, 0.012], m.mat(i % 3 ? '#8a4428' : '#c2603a', (q) => { q.s = fr(q.f / 0.014) < 0.3 ? -1.1 : 0.2; }), 5); }
  if (!quiet) m.lamp([0.36, l0 + 0.17, 0.3], 0.55, 1.9);
  const tall = big ? 0.86 : 0.68;
  A.slope([0.44, l0, 0.44], [0.44, l0 + 0.34, 0.44], [0.3, l0 + 0.24, 0.62], [0.3, l0 + 0.1, 0.62], brick, brick, 0.02);
  A.slope([0.44, l0 + 0.34, 0.44], [0.2, l0 + 0.34, 0.44], [0.2, l0 + 0.24, 0.62], [0.3, l0 + 0.24, 0.62], brick, brick, 0.02);
  for (const l of [l0 + 0.015, l0 + 0.325]) m.box(0.41, 0.44, l - 0.015, l + 0.015, 0.2, 0.43, A.iron);
  m.box(0.2, 0.3, l0 + 0.1, l0 + 0.24, 0.58, tall, brick); m.box(0.185, 0.315, l0 + 0.085, l0 + 0.255, tall, tall + 0.03, cap);
  smoke(0.25, l0 + 0.17, tall + 0.08); smoke(0.36, l0 + 0.2, 0.34);
  // mostrador
  m.box(0.42, 0.52, l0 + 0.4, l1, 0, 0.2, A.planks('#8f5836', 0.045)); m.box(0.4, 0.56, l0 + 0.37, l1 + 0.02, 0.2, 0.22, A.wood('#c2894f'));
  for (let i = 0; i < 3; i++) m.ball([0.48, l0 + 0.43 + i * 0.08, 0.232], [0.028, 0.022, 0.014], m.mat(['#a8502c', '#d9a05a', '#8a3a24'][i]), 5);
  if (big) {
    for (const [f, l, z] of [[0.58, l0, 0.5], [0.58, l1, 0.5], [0.16, l1, 0.62]]) m.box(f - 0.014, f + 0.014, l - 0.014, l + 0.014, 0, z, wood);
    A.slope([0.68, l0 + 0.3, 0.47], [0.68, l1 + 0.07, 0.47], [0.12, l1 + 0.07, 0.66], [0.12, l0 + 0.3, 0.66], tin, wood, 0.02);
    m.box(0.57, 0.6, l0, l1 + 0.05, 0.48, 0.505, wood);
    for (let i = 0; i < 3; i++) { const l = l0 + 0.46 + i * 0.1; m.tube([0.5, l, 0.5], [0.5, l, 0.44], 0.003, 0.003, A.iron, 3); m.ball([0.5, l, 0.4], [0.022, 0.022, 0.045], m.mat(i % 2 ? '#a8402c' : '#c2603a'), 5); }
    for (let i = 0; i < 3; i++) K.stool(0.7, l0 + 0.14 + i * 0.22, 0, '#7a4c2e');
  } else A.parasol(0.5, 0.66, ['#c8372d', '#fff4e0'], 0.52, 0.24);
  if (level > 2) { K.sign('f', 0.6, 0.5, 0.52, 0.56, 0.13, 'ASADO', { bg: '#5d2a1e', rim: '#e0b060', ink: '#ffdf9a', glow: true, d: 0.025 }); K.bulbs([0.64, l0 - 0.02, 0.5], [0.64, l1 + 0.05, 0.5], 0.05); K.barrel(0.5, 0.94, 0, 0.9); } 
  if (!big) for (let i = 0; i < 4; i++) m.tube([0.5 + (i % 2) * 0.05, 0.06, 0.025 + Math.floor(i / 2) * 0.045], [0.5 + (i % 2) * 0.05, 0.2, 0.025 + Math.floor(i / 2) * 0.045], 0.024, 0.024, A.wood('#8a6240'), 7, true, m.mat('#d9b27c'));
  door[0] = 0.72; door[1] = 0.6;
  person(0.28, l0 + 0.5, { seed: 5, shirt: '#f4f1e6', apron: '#a8402c', shade: false });
  person(0.84, 0.3, { seed: 2, shirt: '#3f7fd0', back: true });
  if (big) person(0.82, 0.66, { seed: 8, shirt: '#d9542c', carry: 'bag' });
}

/** Fruta y zumos: caseta redonda de madera blanca con toldo amarillo y una naranja gigante encima. */
function juice({ m, A, K, level, door, person, lit, smoke }) {
  const white = A.planks('#f4f1e6', 0.05);
  const yellow = ['#f7c62f', '#ffffff'];
  const wood = A.wood('#a8713f');
  if (level === 1) {
    m.mass(0.3, 0.6, 0.2, 0.8, 0, 0.3);
    K.stand(0.3, 0.2, 0.8, [['fruit', '#e5462f', '#c8324f'], ['fruit', '#f4912e', '#f6c62c'], ['fruit', '#7fb83a', '#8a4fae']], 'f', 0.16, 2);
    for (const [f, l, z] of [[0.28, 0.2, 0.6], [0.28, 0.8, 0.6], [0.62, 0.2, 0.5], [0.62, 0.8, 0.5]]) m.box(f - 0.011, f + 0.011, l - 0.011, l + 0.011, 0, z, wood);
    m.onWall('f', 0.26, () => A.awning(0.14, 0.86, 0.62, 0.42, yellow, 0.14));
  } else {
    const [cf, cl, r] = [0.37, 0.48, 0.29];
    const oct = (k, z = null) => Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * 2 * Math.PI + Math.PI / 8; const p = [cf + Math.cos(t) * k, cl + Math.sin(t) * k]; return z === null ? p : [...p, z]; });
    m.mass(cf - r, cf + r, cl - r, cl + r, 0, 0.55);
    m.slab(oct(r), 0, 0.2, white, A.wood('#c79a62'));
    m.slab(oct(r + 0.05), 0.2, 0.22, A.wood('#c2894f'));
    m.slab(oct(r * 0.55), 0.22, 0.52, m.mat('#f7d98a', null, { indoor: lit ? 1 : 0 }));
    for (const [f, l] of oct(r - 0.02)) m.box(f - 0.011, f + 0.011, l - 0.011, l + 0.011, 0.22, 0.52, wood);
    const [a, b, t] = [oct(r + 0.13, 0.47), oct(0.1, 0.66), oct(r + 0.13, 0.435)];
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; const q = m.mat(yellow[i % 2]); m.group(() => { m.poly([a[i], a[j], b[j], b[i]], q); m.poly([t[i], t[j], a[j], a[i]], q); }); }
    if (lit) m.lamp([cf + 0.2, cl + 0.2, 0.36], 0.7, 2);
    // fruta en la barra, exprimidor y vasos
    const show = ['#f4912e', '#e5462f', '#7fb83a', '#f6c62c', '#8a4fae'];
    for (let i = 0; i < 5; i++) { const q = -0.5 + i * 0.62; const [f, l] = [cf + Math.cos(q) * r * 0.93, cl + Math.sin(q) * r * 0.93]; m.tube([f, l, 0.22], [f, l, 0.245], 0.03, 0.042, A.wood('#b07a45'), 8); for (let k = 0; k < 4; k++) m.ball([f + Math.cos(k * 1.6) * 0.018, l + Math.sin(k * 1.6) * 0.018, 0.258 + (k === 3 ? 0.02 : 0)], 0.019, m.mat(show[i], null, { edge: 0.5, gloss: 0.4 }), 5); }
    // naranja gigante
    const z = 0.66; const R = level > 2 ? 0.15 : 0.11;
    m.ball([cf, cl, z + R * 0.85], R, m.mat('#f58a24', (q) => { q.s = noise(q.f * 80, q.z * 80 + q.l * 60, 3) > 0.72 ? -0.5 : 0.1; if (lit) q.e = 2.6; }, { gloss: 0.6 }), 12);
    m.tube([cf, cl, z + R * 1.8], [cf, cl + 0.01, z + R * 1.8 + 0.04], 0.008, 0.006, wood, 5); A.leaves([cf + 0.03, cl + 0.04, z + R * 1.8 + 0.02], [0.05, 0.05, 0.02], '#4f9f48', { n: 14, leaf: 0.03, evergreen: true });
    K.stand(0.6, 0.1, 0.32, [['fruit', '#e5462f']], 'f', 0.12); K.chest(0.64, 0.82, 0, 'fruit', 0.12, ['#f4912e']);
    if (level > 2) { K.sign('f', cf + r, cl, 0.06, 0.26, 0.1, 'FRUTA', { bg: '#3f8f4a', rim: '#ffffff', ink: '#fff4b0', glow: true, d: 0.012 }); K.chest(0.64, 0.82, 0.075, 'greens', 0.11, ['#7fb83a']); for (const l of [0.05, 0.95]) m.tube([0.7, l, 0], [0.7, l, 0.56], 0.009, 0.009, A.white, 5); K.bulbs([0.7, 0.05, 0.56], [0.7, 0.95, 0.56], 0.07); }
    for (let i = 0; i < 2; i++) K.stool(0.72, 0.42 + i * 0.16, 0, '#f4912e', 0.11);
  }
  door[0] = 0.72; door[1] = 0.5;
  person(level > 1 ? 0.34 : 0.22, 0.5, { seed: 3, shirt: '#3f9a63', apron: '#f7c62f', shade: false }, level > 1 ? 0.06 : 0);
  person(0.84, 0.42, { seed: 9, shirt: '#e0577f', back: true });
}

function stallLot({ m, A, K, lot, level, kind, person }) {
  if (lot === 0) { A.bins(0.68, 0.04); A.pot(0.12, 0.92, 1, '#bf5f38', '#f0506a'); } else if (lot === 1) { A.tree(0.14, 0.88, 0.62, kind === 1 ? 'blossom' : 'tall'); A.pot(0.68, 0.06, 0.9, '#3a4656', null); } else if (lot === 2) { A.table(0.5, 0.93, 0.055); K.stool(0.62, 0.93, 0, '#3f7fa0', 0.1); K.stool(0.38, 0.93, 0, '#3f7fa0', 0.1); } else { K.chest(0.2, 0.92, 0, kind === 3 ? 'fruit' : 'greens', 0.12); K.chest(0.34, 0.93, 0, null, 0.12); K.chest(0.27, 0.92, 0.075, null, 0.11); }
  K.easel(0.7, kind === 2 ? 0.05 : 0.95, 0.35);
}
