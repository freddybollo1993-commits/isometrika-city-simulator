/**
 * BLOQUES DE PISOS (4×4)
 * Torre de departamentos: hormigón con balcones en damero y jardín en la azotea · ladrillo con miradores, escalera de
 * incendios y depósitos de agua · cristal de plantas onduladas con helipuerto · arena con torreón, galerías y toldos.
 * De 5 plantas a 8 y a 11. Alrededor, jardín con piscina y cuatro diseños de patio.
 *
 * Vivienda social: bloque en L hacia un patio. Terracota con galería de arcos y tejado de teja (juegos) · gris con
 * escalera de colores (aparcamiento) · verde de madera y plantas (huerto). De 4 plantas a 7 y a 10.
 */

import { hash, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit, FLOOR } from './facade-kit.js';
import { shrink } from './wreck-art.js';

export const TOWER_LOT_DESIGNS = ['Plaza', 'Aparcamiento', 'Jardín', 'Bicicletas'];
export const SOCIAL_LOT_DESIGNS = ['Árboles', 'Bancos', 'Bicicletas', 'Reciclaje'];

const fr = (v) => v - Math.floor(v);
const { floor, sin, cos, min, max, PI, round } = Math;

// ---------------------------------------------------------------------------
// Torre de departamentos
// ---------------------------------------------------------------------------

const G0 = 0.44; // planta baja

export function renderTower(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderTower({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 4;
  const c = openLot(o, { w: 4, top: [[36, 56, 78], [44, 62, 84], [28, 50, 72], [40, 60, 84]][kind][level - 1] });
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  c.floors = [5, 8, 11][level - 1];
  const { fl, tiles } = c;
  const paving = tiles(['#d8cfc0', '#cdbfae', '#d5dae0', '#e3d2ae'][kind], [0.3, 0.16, 0.36, 0.22][kind], [0.3, 0.32, 0.36, 0.22][kind], { bond: [0, 0.5, 0, 0.5][kind], moss: 1, vary: 0.5 });
  fl(2.3, 3.74, 0.3, 2.86, paving);
  fl(0.3, 2.3, 2.66, 2.98, paving);
  fl(0.5, 1.72, 2.98, 3.74, tiles('#e0d6c2', 0.14, 0.14, { vary: 0.4 })); // solárium de la piscina
  if (c.lot === 1) { fl(2.86, 3.74, 2.92, 3.8, c.asphalt); c.drive(); for (const l of [2.95, 3.33, 3.71]) fl(3.02, 3.62, l - 0.008, l + 0.008, c.paint('#f2f4f6')); } else fl(2.1, 3.74, 3.28, 3.5, tiles('#cfc6b4', 0.2, 0.11, { bond: 0.5, moss: 1 }));
  [concreteTower, brickTower, waveTower, sandTower][kind](c);
  towerYard(c, kind);
  c.door = [2.5, 1.6];
  return c.finish();
}

/** HORMIGÓN: retícula clara, balcones en damero con madera coral y un jardín con pérgola arriba. */
function concreteTower(c) {
  const { m, A, K, Q, level, floors, lit } = c;
  const [f0, f1, l0, l1] = [0.5, 2.18, 0.6, 2.46];
  const wall = A.concrete('#e0d8ca', 0.31, FLOOR);
  const frame = m.mat('#f3eee4');
  const coral = A.planks('#d9714e', 0.03);
  const teak = A.planks('#a86a3e', 0.03);
  const n = 4;
  const body = (a, b, l, d, z0, k, off = 0) => {
    const z1 = z0 + k * FLOOR;
    m.mass(a, b, l, d, z0, z1);
    const q = { z0, rows: k, W: 0.27, H: 0.22, y: 0.06, cols: 3, bars: 0, frame: '#4f5b69', trim: null, sill: '#f3eee4', share: 0.5 };
    const nl = max(2, round((b - a) / 0.42));
    const nf = max(2, round((d - l) / 0.465));
    const has = (i, r, s) => (i + r + off + s) % 2 === 0;
    m.box(a, b, l, d, z0, z1, wall, { f: Q.facade(wall, { ...q, a0: l, a1: d, n: nf, tall: (i, r) => has(i, r, 0), key: 1 }), l: Q.facade(wall, { ...q, a0: a, a1: b, n: nl, tall: (i, r) => has(i, r, 1), key: 2 }), top: A.membrane('#9a958b') });
    m.group(() => { // pilastras y cantos de forjado
      for (let i = 0; i <= nf; i++) { const y = l + ((d - l) * i) / nf; m.box(b - 0.01, b + 0.045, y - 0.03, y + 0.03, z0, z1 + 0.06, frame); }
      for (let i = 0; i <= nl; i++) { const x = a + ((b - a) * i) / nl; m.box(x - 0.03, x + 0.03, d - 0.01, d + 0.045, z0, z1 + 0.06, frame); }
      for (let r = 0; r <= k; r++) m.box(a, b + 0.03, l, d + 0.03, z0 + r * FLOOR - 0.03, z0 + r * FLOOR + (r < k ? 0.014 : -0.002), frame);
    });
    for (let r = 0; r < k; r++) {
      const z = z0 + r * FLOOR + 0.012;
      for (let i = 0; i < nf; i++) if (has(i, r, 0)) Q.balcony('f', b + 0.02, l + ((d - l) * (i + 0.5)) / nf, z, (d - l) / nf - 0.07, 0.17, { slab: frame, rail: (i + r) % 3 ? coral : teak, i: r * 7 + i });
      for (let i = 0; i < nl; i++) if (has(i, r, 1)) Q.balcony('l', d + 0.02, a + ((b - a) * (i + 0.5)) / nl, z, (b - a) / nl - 0.07, 0.17, { slab: frame, rail: (i + r) % 3 ? coral : teak, i: r * 11 + i + 3 });
    }
    return z1;
  };
  void n;
  ground(c, { f0: 0.44, f1: 2.24, l0: 0.54, l1: 2.52, wall: frame, tint: '#7fb0c9', frame: '#4f5b69', canopy: teak, name: 'MIRADOR', sign: { bg: '#3d4754', ink: '#ffffff', rim: '#f3eee4' } });
  const low = level < 3 ? floors - 1 : 8;
  let z = body(f0, f1, l0, l1, G0, low);
  let top = [f0, f1, l0, l1];
  if (level === 3) {
    A.flatRoof(f0, f1 + 0.04, l0, l1 + 0.04, z, 0.08, frame, A.wood('#b98a5c'), frame);
    for (const [f, l, k] of [[f1 - 0.14, l0 + 0.3, 0.55], [f1 - 0.14, l1 - 0.2, 0.6], [f0 + 0.4, l1 - 0.14, 0.55]]) m.at([0, 0, z], () => { A.pot(f, l, 1.3, '#d9714e'); A.tree(f, l, k, 'round'); });
    top = [f0 + 0.1, f1 - 0.34, l0 + 0.1, l1 - 0.36];
    z = body(...top, z, 2, 1);
  }
  const [a, b, l, d] = top;
  roofGarden(c, a, b, l, d, z, frame, '#a86a3e');
  if (lit) m.lamp([(a + b) / 2, (l + d) / 2, z + 0.25], 1.1, 1.6);
}

/** Jardín de azotea: césped, tarima con pérgola, jardineras, mesa y árboles en maceta. */
function roofGarden(c, a, b, l, d, z, wall, woodC) {
  const { m, A, K, Q, far } = c;
  void far;
  A.flatRoof(a, b + 0.04, l, d + 0.04, z, 0.1, wall, Q.turf, wall);
  const [W, L] = [b - a, d - l];
  const at = (f, y) => [a + W * f, l + L * y];
  m.box(a + W * 0.34, a + W * 0.94, l + L * 0.08, l + L * 0.5, z, z + 0.02, A.deck(woodC, 0.04));
  K.hut(a + 0.06, a + W * 0.3, l + 0.06, l + L * 0.34, z, 0.28, wall, A.metal('#8b96a3', 0.2));
  const wood = A.wood(woodC);
  const [p0, p1, q0, q1] = [a + W * 0.46, a + W * 0.9, l + L * 0.12, l + L * 0.46];
  for (const f of [p0, p1]) for (const y of [q0, q1]) m.box(f - 0.014, f + 0.014, y - 0.014, y + 0.014, z + 0.02, z + 0.36, wood);
  for (const y of [q0, q1]) m.box(p0 - 0.04, p1 + 0.04, y - 0.014, y + 0.014, z + 0.35, z + 0.38, wood);
  for (let f = p0; f <= p1 + 0.001; f += (p1 - p0) / 6) m.box(f - 0.01, f + 0.01, q0 - 0.05, q1 + 0.05, z + 0.38, z + 0.405, wood);
  A.leaves([p0 + 0.05, q1, z + 0.42], [0.12, 0.13, 0.05], '#5d9a48', { n: 50, leaf: 0.024, keep: A.cover(0.4), bloom: '#c084fc', flowers: 9 });
  m.at([0, 0, z + 0.02], () => { const [f, y] = at(0.66, 0.29); A.table(f, y, 0.07); A.chair(f - 0.11, y, 0); A.chair(f + 0.11, y, PI); });
  m.at([0, 0, z], () => {
    const [f, y] = at(0.2, 0.78); A.tree(f, y, 0.62, 'round'); const [g, h] = at(0.82, 0.8); A.tree(g, h, 0.55, 'blossom');
    const [u, v] = at(0.44, 0.62); m.box(u, u + W * 0.44, v, v + 0.07, 0, 0.07, wood); A.leaves([u + W * 0.22, v + 0.035, 0.09], [W * 0.2, 0.04, 0.04], '#4f9a4c', { n: 46, leaf: 0.022, keep: max(0.5, A.cover(0.3)), bloom: ['#f0506a', '#ffd23f'], flowers: 9 });
    A.bench(a + W * 0.55, l + L * 0.86, 'f');
  });
  if (c.lit) c.K.bulbs([p0, q1 + 0.05, z + 0.37], [p1, q1 + 0.05, z + 0.37], 0.05);
}

/** Planta baja: vestíbulo acristalado con su marquesina, rótulo y luces. */
function ground(c, { f0, f1, l0, l1, wall, tint, frame, canopy, name, sign, d = 1.5 }) {
  const { m, A, K, Q, lit } = c;
  m.mass(f0, f1, l0, l1, 0, G0);
  m.box(f0, f1, l0, l1, 0, G0, Q.curtain({ z0: 0, fh: G0, cell: 0.19, tint, frame, band: 0.1, share: 0.9, hall: true }), { top: A.membrane('#9a958b') });
  m.box(f0 - 0.015, f1 + 0.015, l0 - 0.015, l1 + 0.015, 0, 0.05, A.stone('#8d95a0', 0.05));
  m.box(f0 - 0.02, f1 + 0.03, l0 - 0.02, l1 + 0.03, G0 - 0.05, G0 + 0.012, wall);
  const k = round((l1 - l0) / 0.48);
  m.group(() => { for (let i = 0; i <= k; i++) { const l = l0 + 0.03 + ((l1 - l0 - 0.06) * i) / k; if (Math.abs(l - d) > 0.22) m.box(f1 - 0.01, f1 + 0.03, l - 0.035, l + 0.035, 0, G0, wall); } const g = round((f1 - f0) / 0.45); for (let i = 0; i <= g; i++) { const f = f0 + 0.03 + ((f1 - f0 - 0.06) * i) / g; m.box(f - 0.035, f + 0.035, l1 - 0.01, l1 + 0.03, 0, G0, wall); } });
  Q.entrance('f', f1 + 0.01, d, 0.01, 0.34, 0.33, frame);
  Q.canopy(f1, d - 0.36, d + 0.36, 0.32, 0.37, canopy);
  K.sign('f', f1 + 0.28, d, 0.405, name.length * 0.085, 0.1, name, { ...sign, glow: true, d: 0.03 });
  for (const s of [-0.3, 0.3]) A.pot(f1 + 0.12, d + s, 1.3, '#4a5260', '#f0506a');
  if (lit) m.lamp([(f0 + f1) / 2, l1 + 0.14, 0.25], 1.1, 1.5);
}

/** LADRILLO: base de piedra, miradores de cobre, escalera de incendios y depósitos de agua en la azotea. */
function brickTower(c) {
  const { m, A, K, Q, level, floors, lit } = c;
  const brick = A.brick('#b4533a', '#d9b79c');
  const stone = A.stone('#e3dac6', 0.09);
  const cream = m.mat('#eee4cf');
  const copper = A.seam('#5f9e8a', 0.05);
  const plan = [[[0.5, 2.2, 0.6, 2.5, floors - 1]], [[0.5, 2.2, 0.6, 2.5, 5], [0.56, 1.92, 0.66, 2.2, 2]], [[0.5, 2.2, 0.6, 2.5, 6], [0.56, 1.94, 0.66, 2.24, 2], [0.62, 1.68, 0.72, 1.98, 2]]][level - 1];
  // planta baja de piedra con escaparates y el toldo verde que llega a la acera
  const [g0, g1, h0, h1] = [0.46, 2.25, 0.56, 2.55];
  m.mass(g0, g1, h0, h1, 0, G0);
  m.box(g0, g1, h0, h1, 0, G0, stone, { top: A.membrane('#8a8580') });
  m.box(g0 - 0.015, g1 + 0.02, h0 - 0.015, h1 + 0.02, 0, 0.055, A.stone('#8f8878', 0.055));
  K.cornice([[g0, h0], [g1, h0], [g1, h1], [g0, h1]], G0 - 0.03, cream, 0.5);
  for (const [l, g] of [[0.9, 'books'], [2.16, 'cafe']]) K.shopfront('f', g1, l, 0.055, 0.46, 0.27, { goods: g, frame: m.mat('#2f4f45'), cols: 3 });
  for (const f of [0.78, 1.32, 1.86]) K.shopfront('l', h1, f, 0.055, 0.38, 0.27, { goods: f > 1.5 ? 'cafe' : 'office', frame: m.mat('#2f4f45'), cols: 3 });
  A.door('f', g1, 1.53, 0.01, 0.2, 0.32, { color: '#5a3320', glass: true, frame: m.mat('#d9a441', null, { gloss: 0.8 }), fan: false, lintel: cream });
  const green = m.mat('#2f6b4c', (q) => { if (fr(q.a / 0.2) < 0.08) q.r = ramp7('#e9d9a8'); });
  m.group(() => { const [y0, y1, f2] = [1.36, 1.7, 3.2]; m.poly([[g1, y0, 0.44], [f2, y0, 0.44], [f2, (y0 + y1) / 2, 0.52], [g1, (y0 + y1) / 2, 0.52]], green); m.poly([[g1, y1, 0.44], [f2, y1, 0.44], [f2, (y0 + y1) / 2, 0.52], [g1, (y0 + y1) / 2, 0.52]], green); m.poly([[f2, y0, 0.44], [f2, y1, 0.44], [f2, (y0 + y1) / 2, 0.52]], green, null, [1, 0, 0]); m.box(g1, f2, y1, y1 + 0.004, 0.395, 0.44, green); m.box(f2, f2 + 0.004, y0, y1, 0.395, 0.44, green); m.box(g1, f2, y0 - 0.004, y0, 0.395, 0.44, green); });
  for (const l of [1.38, 1.68]) for (const f of [3.17, 2.72]) m.tube([f, l, 0], [f, l, 0.44], 0.009, 0.009, m.mat('#d9a441', null, { gloss: 0.9 }), 5);
  m.box(g1, 3.24, 1.45, 1.61, 0, 0.008, m.mat('#a3313a'));
  if (lit) { m.lamp([2.6, 1.53, 0.3], 0.9, 2.2); m.lamp([g1 + 0.2, 0.9, 0.2], 0.7, 1.6); m.lamp([g1 + 0.2, 2.16, 0.2], 0.7, 1.6); m.lamp([1.3, h1 + 0.2, 0.2], 1, 1.5); }

  let z = G0;
  plan.forEach(([f0, f1, l0, l1, n], i) => {
    const z1 = z + n * FLOOR + 0.05;
    m.mass(f0, f1, l0, l1, z, z1);
    const nl = [5, 4, 3][i];
    const nf = [4, 4, 3][i];
    const q = { z0: z, rows: n, W: 0.145, H: 0.2, y: 0.075, frame: '#f4eee0', trim: null, sill: '#eee4cf', share: 0.5, bars: 0.5 };
    const bay = (k) => i === 0 && (k === 1 || k === nl - 2); // huecos que tapan los miradores
    m.box(f0, f1, l0, l1, z, z1, brick, { f: Q.facade(brick, { ...q, a0: l0 + 0.05, a1: l1 - 0.05, n: nl, skip: bay, key: 3 + i }), l: Q.facade(brick, { ...q, a0: f0 + 0.05, a1: f1 - 0.05, n: nf, key: 6 + i }), top: A.membrane('#8a8580') });
    // dinteles de piedra y esquinas
    m.group(() => { for (let r = 0; r < n; r++) { const zz = z + r * FLOOR + 0.285; const wf = (l1 - l0 - 0.1) / nl; for (let k = 0; k < nl; k++) if (!bay(k)) m.box(f1, f1 + 0.012, l0 + 0.05 + wf * (k + 0.5) - 0.1, l0 + 0.05 + wf * (k + 0.5) + 0.1, zz, zz + 0.036, cream); const wl = (f1 - f0 - 0.1) / nf; for (let k = 0; k < nf; k++) m.box(f0 + 0.05 + wl * (k + 0.5) - 0.1, f0 + 0.05 + wl * (k + 0.5) + 0.1, l1, l1 + 0.012, zz, zz + 0.036, cream); } });
    for (let zz = z + 0.02, j = 0; zz < z1 - 0.1; zz += 0.085, j++) { const e = j % 2 ? 0.1 : 0.06; m.box(f1 - e, f1 + 0.014, l1 - (0.16 - e), l1 + 0.014, zz, zz + 0.07, cream); m.box(f1 - 0.02, f1 + 0.014, l0 - 0.01, l0 + e, zz, zz + 0.07, cream); m.box(f0 - 0.01, f0 + e, l1 - 0.02, l1 + 0.014, zz, zz + 0.07, cream); }
    if (i === 0) {
      const wf = (l1 - l0 - 0.1) / nl;
      for (const k of [1, nl - 2]) bayWindow(c, f1, l0 + 0.05 + wf * (k + 0.5), 0.33, 0.13, z + 0.03, n - 1, cream, copper);
      fireEscape(c, l1, f0 + 0.5, f0 + 1.22, z, n);
    }
    K.cornice([[f0, l0], [f1, l0], [f1, l1], [f0, l1]], z1 - 0.07, cream, i ? 0.8 : 1.1);
    A.flatRoof(f0, f1, l0, l1, z1 + 0.02, 0.09, brick, A.membrane('#8a8580'), cream);
    const next = plan[i + 1];
    if (next) m.at([0, 0, z1 + 0.02], () => { A.tree(f1 - 0.14, l1 - 0.14, 0.45, 'round'); A.pot(f1 - 0.12, l0 + 0.3, 1.3, '#bf5f38', '#f0506a'); A.pot(f0 + 0.35, l1 - 0.12, 1.3, '#bf5f38', '#ffd23f'); A.pot(f0 + 0.8, l1 - 0.12, 1.1, '#bf5f38'); A.hedge(f1 - 0.16, f1 - 0.08, l0 + 0.5, l1 - 0.5, 0.12); });
    z = z1 + 0.02;
  });
  const [f0, f1, l0, l1] = plan[plan.length - 1];
  const [W, L] = [f1 - f0, l1 - l0];
  K.hut(f0 + 0.08, f0 + W * 0.4, l0 + 0.08, l0 + L * 0.36, z, 0.26, brick, cream);
  waterTank(c, f0 + W * 0.68, l0 + L * 0.34, z, 0.2, level > 1 ? 0.3 : 0.2);
  if (level < 3) { waterTank(c, f0 + W * 0.3, l0 + L * 0.74, z, 0.15, 0.14); K.hvac(f0 + W * 0.76, l0 + L * 0.78, z, 2, 'l', 0.85); } else { K.hvac(f0 + W * 0.3, l0 + L * 0.74, z, 1, 'l', 0.9); }
  A.antenna(f0 + 0.16, l0 + 0.16, z + 0.3, 0.3);
}

/** Depósito de madera con aros, tejado cónico y patas de acero. */
function waterTank({ m, A, K }, f, l, z, r, h) {
  const steel = A.metal('#4a5260', 0.3);
  const P = (t, k, zz) => [f + cos(t) * r * k, l + sin(t) * r * k, zz];
  m.group(() => { for (let i = 0; i < 4; i++) { const [t, u] = [0.78 + (i * PI) / 2, 0.78 + ((i + 1) * PI) / 2]; m.tube(P(t, 0.95, z), P(t, 0.8, z + h), 0.014, 0.014, steel, 5); m.tube(P(t, 0.93, z + 0.03), P(u, 0.82, z + h - 0.03), 0.006, 0.006, steel, 3); m.tube(P(u, 0.93, z + 0.03), P(t, 0.82, z + h - 0.03), 0.006, 0.006, steel, 3); } });
  m.tube([f, l, z + h], [f, l, z + h + 0.03], r * 1.02, r * 1.02, steel, 16);
  const H = r * 1.75;
  m.tube([f, l, z + h + 0.03], [f, l, z + h + 0.03 + H], r, r * 0.94, A.planks('#a8703f', 0.034), 18, false);
  for (const t of [0.12, 0.4, 0.68, 0.94]) m.tube([f, l, z + h + 0.03 + H * t], [f, l, z + h + 0.045 + H * t], r * 1.015, r * 1.01, steel, 18, false);
  m.tube([f, l, z + h + 0.03 + H], [f, l, z + h + 0.03 + H + r * 0.75], r * 1.1, 0.012, A.shingles('#5f5a58', 0.04, 0.05), 18);
  m.tube([f + r * 0.9, l + r * 0.5, z], [f + r * 0.9, l + r * 0.5, z + h + H], 0.006, 0.006, steel, 4);
  void K;
}

/** Mirador que sube por la fachada, con su tejadillo de cobre. */
function bayWindow({ m, A, Q }, w, a, W, D, z, n, cream, copper) {
  const P = [[w, a - W / 2], [w + D, a - W / 2 + 0.08], [w + D, a + W / 2 - 0.08], [w, a + W / 2]];
  const z1 = z + n * FLOOR;
  const side = Math.hypot(D, 0.08);
  const front = W - 0.16;
  const total = side * 2 + front;
  const glass = m.mat('#eee4cf', (q) => {
    q.g = 0;
    const r = floor((q.b - z) / FLOOR);
    const y = q.b - z - r * FLOOR;
    if (y < 0.075 || y > 0.3) { q.s = y < 0.012 || (y > 0.06 && y < 0.075) ? 0.9 : y > 0.02 && y < 0.055 && y > 0.3 ? -0.8 : 0; return; }
    const s = q.a < side ? [q.a, side, 0] : q.a < side + front ? [q.a - side, front, 1] : q.a < total ? [q.a - side - front, side, 2] : [0, 1, 3];
    const t = Q.line(0.014);
    if (s[0] < t || s[1] - s[0] < t || y < 0.075 + t * 0.7 || y > 0.3 - t || Math.abs(y - 0.215) < t * 0.4 || (s[2] === 1 && Math.abs(s[0] - s[1] / 2) < t * 0.4)) { q.s = 0.3; return; }
    Q.glassAt(q, s[0], y - 0.075, s[1], 0.225, 40 + floor(a * 9), r, { share: 0.55 });
  }, { pane: 2 });
  m.slab([...P].reverse().reverse(), z, z1, glass, copper);
  m.slab(P.map(([f, l]) => [f + (f > w ? 0.015 : 0), l + (l > a ? 0.012 : -0.012)]), z - 0.05, z, cream);
  m.slab(P.map(([f, l]) => [f + (f > w ? 0.022 : 0), l + (l > a ? 0.018 : -0.018)]), z1, z1 + 0.03, cream, copper);
  const pk = [w, a, z1 + 0.14];
  m.group(() => { const R = P.map(([f, l]) => [f + (f > w ? 0.022 : 0), l + (l > a ? 0.018 : -0.018), z1 + 0.03]); for (let i = 0; i < 3; i++) m.poly([R[i], R[i + 1], pk], copper); });
  void A;
}

/** Escalera de incendios en zigzag por el costado. */
function fireEscape({ m, A, Q, look }, w, f0, f1, z0, n) {
  const iron = A.metal('#3c4350', 0.3);
  const D = 0.17;
  const grate = m.mat('#4a5260', (q) => { q.s = fr(q.a / 0.03) < 0.4 ? -1 : 0.3; }, { snow: 0.5 });
  m.onWall('l', w, () => {
    for (let r = 0; r < n; r++) {
      const z = z0 + r * FLOOR + 0.02;
      m.box(f0, f1, 0.01, D, z, z + 0.014, grate);
      const rm = Q.ironwork(z, 0.13, '#3c4350', 0.05);
      m.poly([[f0, D, z], [f1, D, z], [f1, D, z + 0.13], [f0, D, z + 0.13]], rm, [[f0, z], [f1, z], [f1, z + 0.13], [f0, z + 0.13]], [0, 1, 0]);
      for (const f of [f0, f1]) m.poly([[f, 0.01, z], [f, D, z], [f, D, z + 0.13], [f, 0.01, z + 0.13]], rm, [[0, z], [D, z], [D, z + 0.13], [0, z + 0.13]], [f === f0 ? -1 : 1, 0, 0]);
      for (const f of [f0 + 0.04, f1 - 0.04]) m.tube([f, 0.005, z - 0.09], [f, D - 0.02, z], 0.006, 0.006, iron, 4);
      if (r < n - 1) { // tramo de peldaños al siguiente descansillo
        const [a, b] = r % 2 ? [f1 - 0.1, f0 + 0.18] : [f0 + 0.1, f1 - 0.18];
        for (const y of [0.075, 0.145]) m.tube([a, y, z + 0.014], [b, y, z + FLOOR], 0.008, 0.008, iron, 4);
        m.group(() => { for (let i = 1; i < 8; i++) { const t = i / 8; const x = a + (b - a) * t; m.box(x - 0.018, x + 0.018, 0.075, 0.145, z + 0.014 + FLOOR * t - 0.004, z + 0.014 + FLOOR * t + 0.004, iron); } });
      }
      if (hash(r, 5, 71) < 0.5 && look.snow < 0.5) A.pot(f0 + 0.07 + hash(r, 6, 71) * 0.3, 0.12, 0.9, '#bf5f38', ['#f0506a', '#ffd23f'][r % 2], z + 0.014);
    }
    m.tube([f0 + 0.12, D, z0 + 0.02], [f0 + 0.12, D, z0 - 0.2], 0.006, 0.006, iron, 4); m.tube([f0 + 0.2, D, z0 + 0.02], [f0 + 0.2, D, z0 - 0.2], 0.006, 0.006, iron, 4); for (let i = 0; i < 5; i++) m.tube([f0 + 0.12, D, z0 - 0.02 - i * 0.04], [f0 + 0.2, D, z0 - 0.02 - i * 0.04], 0.004, 0.004, iron, 3);
  });
}

/** CRISTAL: plantas de borde ondulado que giran al subir, barandillas de vidrio y helipuerto. */
function waveTower(c) {
  const { m, A, K, Q, level, floors, lit, far } = c;
  const white = m.mat('#f2f5f8', null, { gloss: 0.3 });
  const [fm, lm] = [1.36, 1.56];
  const N = far ? 32 : 56;
  /** Contorno de una planta: rectángulo muy redondeado con ondas que avanzan con la altura. */
  const outline = (rf, rl, wave, phase) => Array.from({ length: N }, (_, i) => {
    const t = (i / N) * 2 * PI;
    const [x, y] = [cos(t), sin(t)];
    const k = 1 / (Math.abs(x) ** 4 + Math.abs(y) ** 4) ** 0.25;
    const w = 1 + wave * sin(t * 4 + phase);
    return [fm + x * k * rf * w, lm + y * k * rl * w];
  });
  const plan = level < 3 ? [[0.8, 0.88, floors - 1]] : [[0.8, 0.88, 7], [0.6, 0.66, 3]];
  // planta baja retranqueada con pilares
  const base = outline(0.74, 0.82, 0, 0);
  m.mass(fm - 0.74, fm + 0.74, lm - 0.82, lm + 0.82, 0, G0);
  m.slab(base, 0, G0, Q.curtain({ z0: 0, fh: G0, cell: 0.16, tint: '#6fb8dc', frame: '#f2f5f8', band: 0.1, share: 0.9, hall: true }), white);
  m.slab(outline(0.76, 0.84, 0, 0), 0, 0.045, A.stone('#8d95a0', 0.05));
  for (let i = 0; i < 9; i++) { const t = -0.75 + i * 0.37; const k = 1 / (Math.abs(cos(t)) ** 4 + Math.abs(sin(t)) ** 4) ** 0.25; m.tube([fm + cos(t) * k * 0.8, lm + sin(t) * k * 0.88, 0], [fm + cos(t) * k * 0.8, lm + sin(t) * k * 0.88, G0], 0.03, 0.03, white, 9); }
  Q.entrance('f', fm + 0.76, 1.5, 0.01, 0.38, 0.33, '#f2f5f8');
  const canopyP = Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * 2 * PI; return [fm + 1.02 + cos(t) * 0.26, 1.5 + sin(t) * 0.4]; });
  m.slab(canopyP, 0.37, 0.405, white);
  for (const l of [1.26, 1.74]) m.tube([fm + 1.18, l, 0], [fm + 1.18, l, 0.37], 0.014, 0.014, white, 7);
  K.sign('f', fm + 1.22, 1.5, 0.405, 0.42, 0.1, 'OLAS', { bg: '#0b6ea8', ink: '#ffffff', glow: true, d: 0.03 });
  if (lit) { m.lamp([fm + 1.1, 1.5, 0.25], 1, 2.2); m.lamp([fm, lm + 1, 0.25], 1.1, 1.6); }
  let z = G0;
  let r = 0;
  plan.forEach(([rf, rl, n], i) => {
    m.mass(fm - rf, fm + rf, lm - rl, lm + rl, z, z + n * FLOOR);
    for (let j = 0; j < n; j++, r++) {
      const zz = z + j * FLOOR;
      const ph = r * 0.62;
      const P = outline(rf * 1.05, rl * 1.05, 0.085, ph);
      m.slab(outline(rf * 0.86, rl * 0.86, 0, 0), zz, zz + FLOOR, Q.curtain({ z0: zz, cell: 0.13, tint: '#66b3e2', frame: '#dfe9f2', band: 0, share: 0.5, drapes: true }), white);
      m.slab(P, zz - 0.02, zz + 0.022, white, A.wood('#c79a6b'));
      // barandilla de vidrio por el lado que se ve
      const R = outline(rf * 1.045, rl * 1.045, 0.085, ph);
      m.group(() => { for (let k = 0; k < N; k++) { const [p, q] = [R[k], R[(k + 1) % N]]; const nx = (p[0] + q[0]) / 2 - fm + (p[1] + q[1]) / 2 - lm; if (nx < -0.25) continue; m.poly([[...p, zz + 0.022], [...q, zz + 0.022], [...q, zz + 0.135], [...p, zz + 0.135]], Q.pane, [[k * 0.1, 0], [k * 0.1 + 0.1, 0], [k * 0.1 + 0.1, 0.11], [k * 0.1, 0.11]], [(p[0] + q[0]) / 2 - fm, (p[1] + q[1]) / 2 - lm, 0]); m.tube([...p, zz + 0.137], [...q, zz + 0.137], 0.006, 0.006, white, 4, false); } });
      if (!far) for (let k = 0; k < 7; k++) { // jardineras y toldos de los vecinos
        const v = hash(r, k, 73);
        if (v > 0.55) continue;
        const t = -0.55 + k * 0.45 + v * 0.3;
        const s = 1 / (Math.abs(cos(t)) ** 4 + Math.abs(sin(t)) ** 4) ** 0.25 * (1 + 0.085 * sin(t * 4 + ph));
        A.leaves([fm + cos(t) * s * rf * 1.0, lm + sin(t) * s * rl * 1.0, zz + 0.1], [0.085, 0.085, 0.075], ['#4f9a4c', '#5ca548', '#78aa4a'][k % 3], { n: 40, leaf: 0.022, keep: max(0.5, A.cover(0.3)), bloom: v < 0.2 ? ['#f0506a', '#ffd23f'][k % 2] : null, flowers: 5 });
      }
    }
    z += n * FLOOR;
    const P = outline(rf * 1.05, rl * 1.05, 0.03, r * 0.5);
    m.slab(P, z - 0.02, z + 0.03, white, i < plan.length - 1 ? A.wood('#c79a6b') : A.membrane('#a9b0b8'));
    if (i < plan.length - 1) { // terraza con piscina y palmeras
      Q.pool(fm + 0.66, fm + 0.78, lm - 0.4, lm + 0.3, z + 0.03); Q.lounger(fm + 0.3, lm + 0.78, 1.5, '#3fa6c4', z + 0.03); Q.lounger(fm + 0.05, lm + 0.78, 1.5, '#e8703a', z + 0.03);
      m.at([0, 0, z + 0.03], () => { A.tree(fm + 0.62, lm + 0.66, 0.5, 'round'); A.parasol(fm + 0.18, lm + 0.76, ['#3fa6c4', '#faf5ea'], 0.26, 0.13); });
    }
  });
  const [rf, rl] = plan[plan.length - 1];
  m.slab(outline(rf * 0.62, rl * 0.62, 0, 0), z + 0.03, z + 0.24, Q.curtain({ z0: z + 0.03, fh: 0.21, cell: 0.11, tint: '#66b3e2', frame: '#f2f5f8', band: 0, share: 0.9 }), white);
  const zt = Q.helipad(fm, lm, z + 0.24, rf * 0.84, 0.06, '#4f6b86');
  if (level === 3 && lit === c.night) Q.helicopter(fm, lm, zt, '#1f6fb0', 0.5);
}

/** ARENA: estuco cálido, torreón en la esquina, balcones de forja, toldos y galería de arcos bajo la teja. */
function sandTower(c) {
  const { m, A, K, Q, level, floors, lit } = c;
  const wall = A.stucco('#ecc98c');
  const stone = A.stone('#dcc39a', 0.1);
  const cream = m.mat('#f7ecd6');
  const tile = A.pantiles('#c8603a');
  const [f0, f1, l0, l1] = [0.5, 2.1, 0.6, 2.4];
  const n = floors - 1;
  const [g0, g1, h0, h1] = [f0 - 0.04, f1 + 0.05, l0 - 0.04, l1 + 0.05];
  m.mass(g0, g1, h0, h1, 0, G0);
  m.box(g0, g1, h0, h1, 0, G0, stone, { top: cream });
  m.box(g0 - 0.015, g1 + 0.015, h0 - 0.015, h1 + 0.015, 0, 0.05, A.stone('#a89470', 0.05));
  m.box(g0 - 0.02, g1 + 0.025, h0 - 0.02, h1 + 0.025, G0 - 0.035, G0 + 0.01, cream);
  // locales con toldo rojo
  for (const [l, g] of [[0.88, 'flowers'], [1.98, 'bread']]) { K.shopfront('f', g1, l, 0.05, 0.42, 0.25, { goods: g === 'bread' ? 'cafe' : 'goods', frame: m.mat('#7a4a2c'), cols: 3 }); m.onWall('f', g1, () => A.awning(l - 0.25, l + 0.25, 0.37, 0.18, ['#d9453a', '#fbf3e2'], 0.08)); }
  for (const f of [0.78, 1.3, 1.8]) { K.shopfront('l', h1, f, 0.05, 0.38, 0.25, { goods: f > 1.5 ? 'cafe' : f > 1 ? 'books' : 'goods', frame: m.mat('#7a4a2c'), cols: 3 }); m.onWall('l', h1, () => A.awning(f - 0.22, f + 0.22, 0.37, 0.18, ['#d9453a', '#fbf3e2'], 0.08)); }
  A.door('f', g1, 1.43, 0.01, 0.2, 0.3, { color: '#7a4a2c', glass: true, frame: cream, lintel: cream });
  for (const s of [-0.19, 0.19]) A.pot(g1 + 0.1, 1.43 + s, 1.2, '#bf5f38', '#f0506a');
  m.onWall('f', g1, () => { m.box(1.24, 1.62, 0, 0.1, 0.365, 0.39, cream); });
  const z0 = G0;
  const top = z0 + n * FLOOR;
  m.mass(f0, f1, l0, l1, z0, top);
  const has = (i, r) => (i + r) % 2 === 0;
  const q = { z0, rows: n, W: 0.15, H: 0.2, y: 0.075, frame: '#f7ecd6', trim: '#f7ecd6', shutters: '#4f8f86', share: 0.5 };
  const arcade = (k, r) => r === n - 1; // la última planta es la galería
  m.box(f0, f1, l0, l1, z0, top, wall, { f: Q.facade(wall, { ...q, a0: l0 + 0.04, a1: l1 - 0.28, n: 3, skip: arcade, tall: has, key: 11 }), l: Q.facade(wall, { ...q, a0: f0 + 0.04, a1: f1 - 0.28, n: 3, skip: arcade, tall: (i, r) => !has(i, r), key: 12 }), top: cream });
  const [wf, wl] = [(l1 - l0 - 0.32) / 3, (f1 - f0 - 0.32) / 3];
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < 3; i++) {
    const z = z0 + r * FLOOR + 0.014;
    if (has(i, r)) Q.balcony('f', f1, l0 + 0.04 + wf * (i + 0.5), z, 0.34, 0.14, { slab: cream, kind: 'iron', i: r * 5 + i, live: 0.9 });
    else Q.balcony('l', l1, f0 + 0.04 + wl * (i + 0.5), z, 0.32, 0.14, { slab: cream, kind: 'iron', i: r * 9 + i + 40, live: 0.9 });
  }
  for (const r of [3, 7]) if (r < n - 1) m.box(f0 - 0.01, f1 + 0.025, l0 - 0.01, l1 + 0.025, z0 + r * FLOOR - 0.03, z0 + r * FLOOR, cream);
  // galería de arcos en lo alto
  const za = top - FLOOR;
  m.box(f0 - 0.01, f1 + 0.035, l0 - 0.01, l1 + 0.035, za - 0.03, za + 0.012, cream);
  const dark = lit ? '#f5c96a' : '#6a4a34';
  const open = (a0, a1, k) => m.mat('#f7ecd6', (p) => { const w = (a1 - a0) / k; const x = fr((p.a - a0) / w) * w - w / 2; const z = p.b - za; const R = w * 0.36; const inside = z > 0.1 && Math.abs(x) < R && (z < 0.19 || Math.hypot(x, z - 0.19) < R); if (inside) { p.r = ramp7(dark); if (lit) p.e = 4.6; else p.t = 1 + z * 4; } else if (z <= 0.1) { p.s = fr(x / 0.035) < 0.35 ? -0.9 : 0.2; if (z > 0.085 || z < 0.02) p.s = 0.7; } else p.s = Math.abs(x) > w * 0.44 ? 0.5 : 0; });
  m.box(f0 + 0.01, f1 + 0.012, l0 + 0.01, l1 + 0.012, za, top, cream, { f: open(l0, l1 - 0.2, 6), l: open(f0, f1 - 0.2, 5), top: cream });
  // torreón redondo en la esquina
  const [tf, tl, R] = [f1 - 0.08, l1 - 0.08, 0.27];
  const zt = top + 0.3;
  const round2 = Q.facade(wall, { z0: z0, a0: 0, a1: 2 * PI * R, n: 9, rows: n, W: 0.1, H: 0.2, y: 0.075, cols: 1, frame: '#f7ecd6', share: 0.6, arch: true, key: 14 });
  m.tube([tf, tl, 0], [tf, tl, G0], R + 0.03, R + 0.03, stone, 24);
  m.tube([tf, tl, 0], [tf, tl, zt], R, R, m.mat(wall.r, (p) => { p.b += 0; round2.fn(p); }, { pane: 2 }), 24);
  for (const z of [G0 - 0.02, ...[3, 7].filter((r) => r < n - 1).map((r) => z0 + r * FLOOR - 0.03), za - 0.02, zt - 0.03]) m.tube([tf, tl, z], [tf, tl, z + 0.035], R + 0.03, R + 0.03, cream, 24);
  const arches = Q.facade(cream, { z0: zt - 0.3, a0: 0, a1: 2 * PI * (R + 0.006), n: 9, rows: 1, fh: 0.3, W: 0.12, H: 0.18, y: 0.06, cols: 1, bars: 0, arch: true, frame: '#f7ecd6', share: 1, key: 15, drapes: false });
  m.tube([tf, tl, zt - 0.27], [tf, tl, zt], R + 0.006, R + 0.006, m.mat(cream.r, (p) => { const b = p.b; p.b = b + zt - 0.27; arches.fn(p); p.b = b; }, { pane: 2 }), 24, false);
  m.tube([tf, tl, zt], [tf, tl, zt + 0.36], R + 0.06, 0.012, A.scales('#c8603a', 0.05, 0.055), 24);
  m.tube([tf, tl, zt + 0.34], [tf, tl, zt + 0.56], 0.014, 0.004, m.mat('#d9a441', null, { gloss: 0.9 }), 6); m.ball([tf, tl, zt + 0.4], 0.026, m.mat('#d9a441', null, { gloss: 0.9 }), 6);
  // tejado de teja con patio y antena
  A.hip(f0, f1, l0, l1, top + 0.01, 0.42, tile, { e: 0.09, cut: 0.52, cap: A.membrane('#c9b48c'), edge: cream, ridge: '#a84e2e' });
  const zr = top + 0.01 + 0.02 + 0.42 * 0.52;
  const [fm, lm] = [(f0 + f1) / 2, (l0 + l1) / 2];
  m.mass(fm - 0.3, fm + 0.3, lm - 0.3, lm + 0.3, top, zr);
  K.hut(fm - 0.32, fm + 0.02, lm - 0.3, lm + 0.02, zr, 0.22, wall, tile);
  Q.mast(fm + 0.14, lm - 0.16, zr, [0.5, 0.7, 0.9][level - 1], 0.06, '#d9534a');
  A.dish(fm + 0.2, lm + 0.2, zr); K.vent(fm - 0.1, lm + 0.26, zr); A.chimney(fm - 0.28, lm + 0.24, zr - 0.05, zr + 0.16, 0.12, 0.16, wall, cream, 2, false);
  if (lit) m.lamp([tf + 0.3, tl + 0.3, zt - 0.1], 0.9, 1.6);
}

/** Jardín de la comunidad: piscina, setos, y lo propio de cada parcela. */
function towerYard(c, kind) {
  const { m, A, K, Q, lot, lit, person, free } = c;
  const cap = m.mat('#e4e8ec');
  const stone = A.stone(['#c3c8cf', '#b9a996', '#c3c8cf', '#d9c19a'][kind], 0.06);
  const bather = kind === 0 || kind === 2;
  if (kind === 1) { // huerto y pérgola de la comunidad
    for (const [f, l] of [[0.66, 3.2], [0.66, 3.52], [1.04, 3.2], [1.04, 3.52]]) { m.box(f - 0.15, f + 0.15, l - 0.11, l + 0.11, 0, 0.08, A.wood('#8f5a34'), { top: m.mat('#5f4128') }); const i = round(f * 10 + l * 10) % 4; A.leaves([f, l, 0.12], [0.12, 0.08, 0.06], ['#4f9a45', '#9ac05a', '#5ca548', '#3f8a6a'][i], { n: 60, leaf: 0.022, keep: A.cover(0.4), bloom: ['#e5463c', '#f2a93a', '#c084fc', '#ffffff'][i], flowers: 9 }); }
    K.pergola(1.34, 1.68, 3.06, 3.66, 0, 0.42, A.wood('#a9743f')); A.bench(1.5, 3.36, 'l');
  } else if (kind === 3) { // terraza de café
    [[0.76, 3.2], [1.2, 3.2], [0.76, 3.58], [1.2, 3.58], [1.58, 3.4]].forEach(([f, l], i) => K.diner(f, l, { axis: i % 2 ? 'f' : 'l', wood: '#a9743f', chair: '#a9743f', who: i % 2 ? [] : [['#3f78c9', '#e8703a', '#3f9a63'][i >> 1]], seed: i * 5 + 2, parasol: i === 4 ? null : ['#d9453a', '#faf5ea'] }));
  }
  if (bather) Q.pool(0.68, 1.42, 3.16, 3.52, 0, { beds: [[0.6, 3.62, 1.57], [0.84, 3.66, 1.57], [1.56, 3.28, 3.14]], shade: [0.72, 3.66], colors: [['#e8703a', '#faf5ea'], ['#2f6b4c', '#faf5ea'], ['#3fa6c4', '#faf5ea'], ['#d9453a', '#faf5ea']][kind] });
  // setos del contorno, con su puerta
  A.hedge(0.1, 0.19, 0.16, 3.86, 0.2); A.hedge(0.24, lot === 1 ? 2.7 : 3.62, 3.79, 3.88, 0.2); A.hedge(1.78, 1.86, 3.0, 3.4, 0.2); A.hedge(0.24, 3.6, 0.1, 0.18, 0.2);
  A.hedge(0.5, 2.16, 2.66, 2.74, 0.13);
  const t = ['round', 'round', 'pine', 'cypress'][kind];
  A.tree(0.38, 2.94, 1.05, kind === 3 ? 'olive' : 'round'); A.tree(0.32, 0.42, 1, t);
  if (lot !== 1) {
    A.tree(2.2, 3.06, 0.95, 'blossom'); A.flowers(2.44, 3.3, 3.06, 3.2, [['#f0506a', '#ffffff', '#ffd23f'], ['#ffd23f', '#f2894a', '#ffffff'], ['#c084fc', '#ffffff', '#7fb0f0'], ['#f0506a', '#f9a8d4', '#ffffff']][kind], 90);
    A.tree(2.3, 3.66, 1.05, t); A.bench(2.8, 3.66, 'f'); A.tree(3.34, 3.66, 0.9, 'round');
  }
  for (const [f, l] of [[3.5, 0.42], [3.5, 2.56]]) if (free(f, l)) { A.lowWall(f - 0.16, f + 0.16, l - 0.16, l + 0.16, 0.09, stone, cap); A.tree(f, l, 0.9, t === 'pine' ? 'pine' : t); }
  if (lot === 0) { Q.fountain(3.1, 0.86, 0.24, 1); A.bench(3.1, 2.3, 'l'); } else if (lot === 1) {
    for (let i = 0; i < 2; i++) if (hash(c.seed, i, 80) < 0.7) c.car(3.3, 3.14 + i * 0.38, c.carColors[floor(hash(c.seed, i, 81) * c.carColors.length)]);
    Q.charger(2.94, 3.33); A.bench(3.1, 0.8, 'l');
  } else if (lot === 2) {
    for (const [l0, l1] of [[0.46, 1.12], [1.9, 2.4]]) { m.box(2.86, 3.22, l0, l1, 0, 0.06, stone, { top: Q.turf }); m.at([0, 0, 0.06], () => { A.flowers(3.08, 3.2, l0 + 0.03, l1 - 0.03, ['#f0506a', '#ffd23f', '#ffffff'], 90); A.bush(2.97, l0 + 0.14, 0.1); A.bush(2.97, l1 - 0.14, 0.1, '#5ca548', { bloom: '#f9a8d4', flowers: 12 }); }); }
  } else {
    for (let i = 0; i < 6; i++) A.bike(3.04, 0.5 + i * 0.12, 1.5, ['#d9362c', '#2f6fd0', '#f2a93a', '#3f9a63', '#e9e4d6', '#7c5cc4'][i]);
    m.box(2.86, 3.24, 0.4, 1.2, 0.4, 0.42, A.metal('#3b4658'), { top: Q.turf }); for (const [f, l] of [[2.88, 0.42], [2.88, 1.18], [3.22, 0.42], [3.22, 1.18]]) m.tube([f, l, 0], [f, l, 0.4], 0.01, 0.01, A.iron, 5);
    A.bench(3.1, 2.2, 'l');
  }
  A.gardenLamp(3.3, 1.24, 0.5); A.gardenLamp(3.3, 1.86, 0.5); A.gardenLamp(1.72, 2.86, 0.46); if (lot !== 1) A.gardenLamp(2.9, 3.24, 0.46);
  person(2.86, 1.66, { seed: 3, shirt: '#e8703a', carry: 'bag' }); person(3.3, 2.08, { seed: 8, shirt: '#3f78c9' }); person(3.05, 1.2, { seed: 12, shirt: '#f4f4f0', back: true }); if (bather && !lit && c.look.snow < 0.3) person(1.5, 3.66, { seed: 15, shirt: '#3fa6c4' });
}

// ---------------------------------------------------------------------------
// Vivienda social
// ---------------------------------------------------------------------------

export function renderSocial(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderSocial({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 4, top: [[32, 52, 72], [30, 48, 68], [30, 50, 70]][kind][level - 1] });
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  c.floors = [4, 7, 10][level - 1];
  const { fl, tiles } = c;
  const path = tiles(['#dccbb2', '#cfd3da', '#cfc8b6'][kind], 0.2, 0.2, { bond: kind === 1 ? 0 : 0.5, moss: 1 });
  fl(1.35, 1.72, 1.3, 3.74, path);
  fl(1.35, 3.74, 1.35, 1.66, path);
  if (kind === 1) { fl(1.74, 3.74, 1.46, 3.74, c.asphalt); c.drive(); for (let i = 0; i < 6; i++) { const l = 1.45 + i * 0.38; if (l < 3.5) fl(1.76, 2.34, l - 0.008, l + 0.008, c.paint('#f2f4f6')); } } else fl(1.72, 3.74, 2.5, 2.7, path);
  socialBlock(c, kind);
  socialYard(c, kind);
  c.door = [1.5, 2.3];
  return c.finish();
}

const SOCIAL = [
  { name: 'SOL', frame: '#f8eedb', rails: ['#f8eedb', '#f2c879'], share: 0.55 },
  { name: 'PRISMA', frame: '#3f4b5a', rails: ['#f2c230', '#3f8fd8', '#f2803a', '#e5463c', '#4fae7a'], share: 0.55 },
  { name: 'BOSQUE', frame: '#f4f1e6', rails: ['#b9824c', '#a8703f'], share: 0.55 },
];

function socialBlock(c, kind) {
  const { m, A, K, Q, level, floors, lit } = c;
  const st = SOCIAL[kind];
  const wall = [A.stucco('#e08a5e'), A.concrete('#d3d9e0', 0.38, FLOOR), A.stucco('#8fbf7f')][kind];
  const wall2 = [A.stucco('#f2c08a'), A.concrete('#aab4c0', 0.38, FLOOR), A.planks('#b9824c', 0.036)][kind];
  const trim = m.mat(st.frame === '#3f4b5a' ? '#f2f4f6' : st.frame);
  const roofM = A.membrane(['#b08a6a', '#8b93a0', '#9aa88a'][kind]);
  const lowB = floors - [0, 1, 2][level - 1];
  const [hA, hB] = [floors * FLOOR + 0.06, lowB * FLOOR + 0.06];
  const AA = [0.35, 1.35, 0.35, 3.74, hA];
  const BB = [1.35, 3.1, 0.35, 1.3, hB];
  const win = { z0: 0.04, W: 0.15, H: 0.19, y: 0.085, frame: st.frame, trim: kind === 1 ? '#f2f4f6' : st.frame, share: st.share };
  // --- cuerpos ---
  const nA = 6; const spanA = [1.42, 3.7]; const wa = (spanA[1] - spanA[0]) / nA;
  const nB = 4; const spanB = [1.42, 3.06]; const wb = (spanB[1] - spanB[0]) / nB;
  const stairA = 3; // hueco de la escalera y el portal
  const stairB = 2;
  const tallA = (k) => k !== stairA; const tallB = (k) => k !== stairB;
  m.mass(AA[0], AA[1], AA[2], AA[3], 0, hA); m.mass(BB[0], BB[1], BB[2], BB[3], 0, hB);
  const end = (n, a0, a1, key) => ({ ...win, a0, a1, n, rows: floors, key });
  m.box(AA[0], AA[1], AA[2], AA[3], 0, hA, wall, { f: Q.facade(wall, { ...win, a0: spanA[0], a1: spanA[1], n: nA, rows: floors, W: 0.24, cols: 3, tall: (k, r) => r > 0 && tallA(k), skip: (k) => k === stairA, key: 21 }), l: Q.facade(wall, { ...end(3, 0.4, 1.3, 22), shutters: kind === 0 ? '#4f8f86' : null }), top: roofM });
  m.box(BB[0], BB[1], BB[2], BB[3], 0, hB, wall, { l: Q.facade(wall, { ...win, a0: spanB[0], a1: spanB[1], n: nB, rows: lowB, W: 0.24, cols: 3, tall: (k, r) => r > 0 && tallB(k), skip: (k) => k === stairB, key: 23 }), f: Q.facade(wall, { ...end(3, 0.38, 1.27, 24), rows: lowB, shutters: kind === 0 ? '#4f8f86' : null }), top: roofM });
  m.box(AA[0] - 0.012, AA[1] + 0.014, AA[2], AA[3] + 0.014, 0, 0.06, A.stone('#8f8a82', 0.06)); m.box(BB[0], BB[1] + 0.014, BB[2] - 0.01, BB[3] + 0.014, 0, 0.06, A.stone('#8f8a82', 0.06));
  // testeros de otro color, con mural en la cara de la calle
  if (kind !== 1) for (let r = 1; r < lowB; r++) m.box(BB[1], BB[1] + 0.012, BB[2], BB[3], r * FLOOR + 0.028, r * FLOOR + 0.05, trim);
  for (let r = 1; r < floors; r++) m.box(AA[0], AA[1], AA[3], AA[3] + 0.012, r * FLOOR + 0.028, r * FLOOR + 0.05, kind === 1 ? wall2 : trim);
  // --- cajas de escalera: torre acristalada que asoma ---
  const stair = (side, w, a, W, h, key) => {
    const face = kind === 1
      ? m.mat('#f2c230', (q) => { q.g = 0; const r = floor((q.b - 0.4) / (FLOOR / 2)); const cs = ['#f2c230', '#f2803a', '#e5463c', '#7c5cc4', '#3f8fd8', '#4fae7a']; if (q.b < 0.4) { q.r = ramp7('#f2f4f6'); return; } q.r = ramp7(cs[r % 6]); if (fr((q.b - 0.4) / (FLOOR / 2)) < 0.1) { q.r = ramp7('#f2f4f6'); return; } q.g = 1; if (lit) q.e = 4.6; else if (c.night) q.t = 1.4; else q.t = fr((q.a + q.b) * 2.6) < 0.2 ? 5 : 3.4; }, { pane: 2, gloss: 0.3 })
      : Q.facade(wall2, { z0: 0.42, a0: a - W / 2, a1: a + W / 2, n: 1, rows: 99, fh: FLOOR, W: 0.13, H: 0.22, y: 0.06, cols: 1, bars: 0.5, frame: st.frame, arch: kind === 0, share: 0.9, drapes: false, key });
    m.onWall(side, w, () => { m.box(a - W / 2, a + W / 2, 0, 0.1, 0, h, wall2, { l: face, top: roofM }); m.box(a - W / 2 - 0.02, a + W / 2 + 0.02, 0, 0.13, h, h + 0.04, trim); });
    A.door(side, w + 0.1, a, 0.01, 0.17, 0.3, { color: ['#8a4a2c', '#2f6fd0', '#7a5030'][kind], glass: true, frame: trim, lamp: false });
    m.onWall(side, w + 0.1, () => { m.box(a - 0.2, a + 0.2, 0, 0.2, 0.38, 0.405, trim); for (const s of [-0.15, 0.15]) A.pot(a + s, 0.08, 0.9, '#bf5f38', '#f0506a'); });
    if (lit) m.lamp(side === 'f' ? [w + 0.3, a, 0.25] : [a, w + 0.3, 0.25], 0.9, 2);
  };
  stair('f', AA[1], spanA[0] + wa * (stairA + 0.5), wa * 0.92, hA + 0.14, 25);
  stair('l', BB[3], spanB[0] + wb * (stairB + 0.5), wb * 0.92, hB + 0.14, 26);
  // --- balcones ---
  const rails = st.rails.map((q) => (kind === 2 ? A.planks(q, 0.03) : m.mat(q)));
  for (let r = 1; r < floors; r++) {
    const z = 0.04 + r * FLOOR + 0.012;
    for (let k = 0; k < nA; k++) if (k !== stairA) Q.balcony('f', AA[1], spanA[0] + wa * (k + 0.5), z, wa * 0.84, 0.15, { slab: trim, rail: rails[(k * 2 + r * 3) % rails.length], kind: kind === 0 && (k + r) % 3 === 0 ? 'iron' : 'solid', i: r * 13 + k, live: kind === 2 ? 0.5 : 0.8 });
    if (r < lowB) for (let k = 0; k < nB; k++) if (k !== stairB) Q.balcony('l', BB[3], spanB[0] + wb * (k + 0.5), z, wb * 0.84, 0.15, { slab: trim, rail: rails[(k * 3 + r * 2 + 1) % rails.length], kind: kind === 0 && (k + r) % 3 === 0 ? 'iron' : 'solid', i: r * 17 + k + 60, live: kind === 2 ? 0.5 : 0.8 });
  }
  // --- planta baja ---
  if (kind === 0) { // porche de arcos en los dos lados del patio
    const arch = m.mat('#f8eedb');
    for (const [a0, a1, side, w] of [[1.44, 2.5, 'f', AA[1]], [2.98, 3.72, 'f', AA[1]], [1.5, 2.2, 'l', BB[3]], [2.68, 3.08, 'l', BB[3]]]) if (a1 - a0 > 0.3) { const k = round((a1 - a0) / 0.27); const g = (a1 - a0) / k; m.onWall(side, w, () => { const y = 0.19; m.group(() => { for (let i = 0; i <= k; i++) m.box(a0 + i * g - 0.02, a0 + i * g + 0.02, y - 0.03, y, 0, 0.2, arch); const pane = m.mat('#f8eedb', (q) => { const x = fr((q.a - a0) / g) * g - g / 2; return Math.hypot(x, q.b - 0.2) < g / 2 - 0.02 && q.b >= 0.19 ? false : undefined; }, { holes: 1 }); m.poly([[a0 - 0.02, y, 0.2], [a1 + 0.02, y, 0.2], [a1 + 0.02, y, 0.36], [a0 - 0.02, y, 0.36]], pane, [[a0 - 0.02, 0.2], [a1 + 0.02, 0.2], [a1 + 0.02, 0.36], [a0 - 0.02, 0.36]], [0, 1, 0]); m.box(a0 - 0.02, a1 + 0.02, 0, y, 0.34, 0.36, arch, { top: A.pantiles('#c8603a') }); }); }); }
  } else if (kind === 2) { // jardines de planta baja
    A.hedge(1.5, 1.56, 1.5, 2.44, 0.11); A.hedge(1.5, 1.56, 3.0, 3.7, 0.11);
  }
  // --- cubiertas ---
  if (kind === 0) {
    const tile = A.pantiles('#c05a36');
    A.gable(BB[0] - 0.4, BB[1], BB[2], BB[3], hB, 0.34, 'f', tile, wall, { e: 0.08, g: 0.06, edge: trim, ridge: '#a04a2c' });
    A.gable(AA[0], AA[1], AA[2], AA[3], hA, 0.36, 'l', tile, wall, { e: 0.08, g: 0.06, edge: trim, ridge: '#a04a2c' });
    for (const l of [0.9, 2.1, 3.3]) A.chimney(0.85 - 0.16, l, hA + 0.2, hA + 0.52, 0.11, 0.17, wall, trim, 2, true);
    for (const l of [1.5, 2.7]) A.dormer('f', 1.18, l, hA + 0.06, 0.24, 0.2, 0.3, tile, wall, { edge: trim, ridge: '#a04a2c' });
    if (level === 3) { A.solar([2.75, 1.34, hB + 0.1], [-0.17, 0, 0], [0, -0.24, 0.17], 6); }
    A.antenna(0.85, 2.7, hA + 0.36, 0.26); A.dish(1.1, 3.5, hA + 0.14);
  } else {
    A.flatRoof(BB[0] - 0.03, BB[1], BB[2], BB[3], hB, 0.1, wall, kind === 2 ? Q.turf : roofM, trim);
    A.flatRoof(AA[0], AA[1], AA[2], AA[3], hA, 0.1, wall, roofM, trim);
    K.hut(0.5, 0.82, 2.84, 3.2, hA, 0.24, wall2, trim);
    if (kind === 1) {
      K.hvac(0.72, 0.8, hA, 2); K.hvac(0.75, 3.48, hA, 1); K.vent(1.1, 1.9, hA); K.vent(1.1, 2.4, hA); A.antenna(0.62, 3.0, hA + 0.26, 0.3); A.dish(1.1, 0.7, hA);
      // pista y tendederos en la azotea de la otra ala
      if (level > 1) { m.box(1.5, 2.95, 0.46, 1.2, hB + 0.005, hB + 0.012, m.mat('#3f86b8', (q) => { const [x, y] = [q.f - 2.22, q.l - 0.83]; const t = 0.016; if (Math.abs(x) < t / 2 || Math.abs(Math.hypot(x, y) - 0.14) < t / 2 || Math.abs(Math.abs(x) - 0.68) < t / 2 || Math.abs(Math.abs(y) - 0.34) < t / 2) q.r = ramp7('#f4f6f4'); else if (Math.abs(x) > 0.44 && Math.abs(y) < 0.15) q.r = ramp7('#e5703a'); })); m.at([0, 0, hB], () => { Q.hoop(1.54, 0.83, 1, 'f'); Q.hoop(2.9, 0.83, -1, 'f'); }); m.at([0, 0, hB], () => { K.fence([1.46, 1.25], [3.0, 1.25], 0.24); K.fence([3.0, 0.42], [3.0, 1.25], 0.24); m.ball([2.36, 0.7, 0.045], 0.03, m.mat('#e8702c'), 5); }); } else { K.hvac(2.6, 0.8, hB, 2); K.skylight(1.7, 2.1, 0.6, 1.1, hB, 'l', 0.1); }
      if (level === 3) Q.solarField(0.45, 1.25, 1.1, 2.7, hA);
    } else {
      m.at([0, 0, hB], () => { A.tree(2.8, 0.6, 0.62, 'round'); A.tree(1.8, 0.66, 0.55, 'blossom'); A.tree(2.3, 1.06, 0.5, 'round'); A.bush(2.6, 1.02, 0.09, '#5ca548', { bloom: '#ffd23f', flowers: 10 }); A.bush(1.6, 1.06, 0.1); A.bench(2.3, 0.7, 'f'); m.box(2.0, 2.1, 0.45, 1.2, 0, 0.006, A.wood('#b98a5c')); });
      if (level > 1) Q.solarField(0.45, 1.25, 0.5, 2.6, hA); else { for (const l of [0.8, 1.5, 2.2]) m.at([0, 0, hA], () => { m.box(0.5, 1.2, l - 0.14, l + 0.14, 0, 0.08, A.wood('#a8703f'), { top: Q.turf }); A.leaves([0.85, l, 0.1], [0.3, 0.1, 0.05], '#5ca548', { n: 70, leaf: 0.024, keep: max(0.4, A.cover(0.4)), bloom: ['#e5463c', '#ffd23f'], flowers: 12 }); }); }
      // enredaderas por las paredes
      A.ivy('l', AA[3], 0.4, 1.3, 0, hA * 0.8, 0.55); A.ivy('f', BB[1], 0.38, 1.27, 0, hB * 0.75, 0.55);
      K.tank(1.05, 3.5, hA, 0.12, 0.2, '#a9743f');
    }
  }
  // mural y nombre en el testero de la calle
  if (kind === 1) { const P = ['#f2c230', '#3f8fd8', '#f2803a', '#e5463c', '#4fae7a', '#f2f4f6']; m.onWall('f', BB[1], () => { const w = 0.17; m.box(0.37, 0.37 + w, 0, 0.014, 0.06, hB - 0.02, m.mat('#f2f4f6', (q) => { const r = floor(q.b / 0.17); const x = (q.a - 0.37) / w; const y = fr(q.b / 0.17); q.r = ramp7(P[floor(hash(r, 3, 77) * 6)]); if (hash(r, 4, 77) < 0.5 ? x + y > 1 : x > y) q.r = ramp7(P[floor(hash(r, 5, 77) * 6)]); })); }); }
  K.sign('f', BB[1] + 0.012, kind === 1 ? 0.92 : 0.82, 0.3, st.name.length * 0.1, 0.12, st.name, { bg: ['#a04a2c', '#2f3a48', '#3f6b3a'][kind], ink: '#ffffff', rim: '#f8eedb', glow: true, d: 0.03 });
  if (lit) { m.lamp([BB[1] + 0.2, 0.8, 0.3], 0.9, 1.6); m.lamp([1.8, 1.8, 0.4], 1.3, 1.6); }
}

function socialYard(c, kind) {
  const { m, A, K, Q, lot, lit, look, person, seed, fl } = c;
  if (kind === 0) { // juegos sobre suelo blando
    const soft = c.paint('#e0793f', 0.9);
    const soft2 = c.paint('#3f9fb0', 0.9);
    fl(1.95, 3.5, 1.74, 2.46, (f, l, x, y) => { const d = min(f - 1.95, 3.5 - f, l - 1.74, 2.46 - l); const e = Math.hypot(Math.max(0, 0.16 - (min(f - 1.95, 3.5 - f))), Math.max(0, 0.16 - min(l - 1.74, 2.46 - l))); if (e > 0.16) return null; return (d < 0.05 || Math.hypot(f - 2.3, l - 2.1) < 0.2 ? soft2 : soft)(f, l, x, y); });
    Q.playTower(2.24, 2.08, 0); Q.swings(3.18, 2.1, 2); Q.seesaw(2.8, 2.28, 1.2);
    A.tree(2.2, 3.2, 1.1, 'round'); A.tree(3.2, 3.3, 1, 'olive'); A.bench(2.66, 2.86, 'f'); A.flowers(1.9, 2.5, 3.52, 3.68, ['#f0506a', '#ffd23f', '#ffffff'], 90);
    person(2.66, 2.32, { seed: 21, shirt: '#ffd23f' }); person(2.98, 2.74, { seed: 22, shirt: '#3f78c9' });
  } else if (kind === 1) {
    for (let i = 0; i < 5; i++) { const l = 1.64 + i * 0.38; if (l < 3.6 && hash(seed, i, 82) < (c.night ? 0.8 : 0.55)) c.car(2.0, l, c.carColors[floor(hash(seed, i, 83) * c.carColors.length)]); }
    for (const l of [1.96, 2.9]) { m.box(3.3, 3.62, l, l + 0.66, 0, 0.07, A.concrete('#c3c9d1'), { top: Q.turf }); m.at([0, 0, 0.07], () => A.tree(3.46, l + 0.34, 0.95, l < 2.5 ? 'round' : 'blossom')); }
    Q.charger(1.68, 1.83); K.fence([1.8, 3.78], [3.6, 3.78], 0.22);
  } else { // huerto vecinal con invernadero
    const wood = A.wood('#8f5a34');
    const crops = [['#4f9a45', '#e5463c'], ['#78aa4a', '#f2a93a'], ['#5ca548', '#7c5cc4'], ['#9ac05a', '#ffffff']];
    for (let i = 0; i < 4; i++) { const f = 1.95 + (i % 2) * 0.5; const l = 2.88 + floor(i / 2) * 0.44; m.box(f, f + 0.4, l, l + 0.3, 0, 0.08, wood, { top: m.mat('#5f4128', (q) => { q.s = fr(q.l / 0.075) < 0.3 ? -1 : 0.2; }) }); if (A.cover(0.4) > 0.25) for (let k = 0; k < 3; k++) A.leaves([f + 0.2, l + 0.06 + k * 0.09, 0.11], [0.17, 0.034, 0.05], crops[i][0], { n: 46, leaf: 0.02, keep: A.cover(0.4), bloom: crops[i][1], flowers: 7 }); }
    const gm = Q.pane; const [a, b, l, d] = [3.02, 3.5, 2.9, 3.5]; const w = m.mat('#eef2ee');
    for (const f of [a, b]) for (const y of [l, (l + d) / 2, d]) m.box(f - 0.01, f + 0.01, y - 0.01, y + 0.01, 0, 0.3, w); for (const y of [l, (l + d) / 2, d]) { m.tube([a, y, 0.3], [(a + b) / 2, y, 0.46], 0.009, 0.009, w, 4); m.tube([b, y, 0.3], [(a + b) / 2, y, 0.46], 0.009, 0.009, w, 4); }
    for (const f of [a, b]) m.tube([f, l, 0.3], [f, d, 0.3], 0.01, 0.01, w, 4); m.tube([(a + b) / 2, l, 0.46], [(a + b) / 2, d, 0.46], 0.01, 0.01, w, 4);
    for (const y of [3.05, 3.2, 3.35]) A.leaves([3.24, y, 0.12], [0.15, 0.05, 0.1], '#5ca548', { n: 40, leaf: 0.024, bloom: ['#e5463c', '#f2a93a'], flowers: 8 });
    m.poly([[b, l, 0], [b, d, 0], [b, d, 0.3], [b, l, 0.3]], gm, null, [1, 0, 0]); m.poly([[a, d, 0], [b, d, 0], [b, d, 0.3], [(a + b) / 2, d, 0.46], [a, d, 0.3]], gm, null, [0, 1, 0]); m.poly([[b, l, 0.3], [b, d, 0.3], [(a + b) / 2, d, 0.46], [(a + b) / 2, l, 0.46]], gm); m.poly([[a, l, 0.3], [a, d, 0.3], [(a + b) / 2, d, 0.46], [(a + b) / 2, l, 0.46]], gm);
    if (lit) m.lamp([3.26, 3.2, 0.2], 0.7, 1.6);
    A.tree(2.3, 2.08, 1.15, 'round'); A.tree(3.2, 2.1, 1, 'blossom'); K.barrel(1.84, 2.82); person(2.4, 2.78, { seed: 31, shirt: '#3f9a63', carry: 'bag' });
  }
  // lo propio de cada parcela
  A.tree(0.2, 3.86, 0.7, 'tall');
  if (kind !== 1) A.hedge(1.8, 3.62, 3.8, 3.88, 0.17);
  if (lot === 0) { if (kind !== 1) { A.tree(3.44, 1.86, 0.85, 'round'); } A.tree(3.48, 0.34, 0.95, 'round'); A.bush(3.4, 0.7, 0.1); } else if (lot === 1) { A.bench(3.46, 0.56, 'l'); A.bench(3.46, 1.02, 'l'); A.tree(3.36, 0.2, 0.8, 'round'); } else if (lot === 2) { for (let i = 0; i < 6; i++) A.bike(3.42, 0.3 + i * 0.14, 1.5, ['#d9362c', '#2f6fd0', '#f2a93a', '#3f9a63', '#e9e4d6', '#7c5cc4'][i]); } else for (const [l, q] of [[0.36, '#3f9a63'], [0.66, '#2f6fd0'], [0.96, '#f2c230']]) { m.box(3.3, 3.52, l - 0.11, l + 0.11, 0.02, 0.2, m.mat(q)); m.ball([3.41, l, 0.2], [0.11, 0.11, 0.07], m.mat(q), 7, [0, PI / 2]); m.box(3.52, 3.526, l - 0.05, l + 0.05, 0.15, 0.18, A.iron); }
  A.gardenLamp(1.78, 1.56, 0.5); A.gardenLamp(1.78, 2.6, 0.5); if (kind !== 1) A.gardenLamp(3.5, 2.6, 0.5);
  person(1.62, 2.0, { seed: 4, shirt: '#e8703a', carry: 'bag' }); person(2.6, 1.52, { seed: 9, shirt: '#8fb0d6' }); person(3.5, 1.5, { seed: 14, shirt: '#f4f4f0', back: true });
  void look;
}
