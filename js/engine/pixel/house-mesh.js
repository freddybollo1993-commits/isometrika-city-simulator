/**
 * CASAS Y CASITAS
 *
 * Cada diseño es una casa de verdad, con su planta, sus cuerpos y su tejado (arch-kit.js), y crece con el nivel:
 *   casas (2×2):    granja con porche · ladrillo con mirador y buhardillas · mediterránea con arcos y patio ·
 *                   moderna con voladizo · refugio de piedra y troncos · victoriana con torreón
 *   casitas (1×1):  seis casas estrechas, de dos plantas a tres con buhardilla
 * Alrededor, cuatro parcelas (HOUSE_LOT_DESIGNS) en el jardín del costado y en el de delante. Dos capas: suelo, que
 * siempre se ve, y volumen, que se desvanece cuando tapa a otro edificio.
 */

import { inTheWay } from './parking-plan.js';
import { hash, noise } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { shrink } from './wreck-art.js';

export const HOUSE_LOT_DESIGNS = ['Jardín con cerca', 'Entrada de coches', 'Patio', 'Huerto'];

const fr = (v) => v - Math.floor(v);

/**
 * @param {object} o
 * @param {number} o.w          1 (casita) o 2 (casa)
 * @param {object} o.design     entrada de DESIGNS (walls, roof, name…)
 * @param {number} o.lot        0–3 diseño de la parcela
 * @param {number} o.level      1–3
 * @param {number} o.rotation   la paridad decide qué cara mira a la calle
 * @param {boolean} o.night, o.closed, o.suspended, o.vacant
 * @param {number} o.wear       desgaste 0–100
 * @param {object} o.season     estación de seasonLook
 * @param {number} o.seed
 */
export function renderHouse(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderHouse({ ...o, S: 2 }), S); // de muy lejos, el mismo dibujo reducido
  const big = o.w >= 2;
  const level = Math.max(1, Math.min(3, o.level || 1));
  const c = openLot(o, { w: o.w, top: big ? [34, 46, 62][level - 1] : [34, 44, 52][level - 1] });
  Object.assign(c, { key: styleOf(o.design, big), big, door: [big ? 1.4 : 0.74, big ? 0.62 : 0.46], walls: o.design.walls, roof: o.design.roof });
  (big ? HOUSES : COTTAGES)[c.key](c);
  c.drive();
  (big ? lots : smallLots)(c);
  return c.finish();
}

/** Qué casa es cada diseño de config.js. */
function styleOf(design, big) {
  const n = ((design && design.name) || '').toLowerCase();
  if (big) return n.includes('ladrillo') ? 'brick' : n.includes('blanca') ? 'villa' : n.includes('moderna') ? 'modern' : n.includes('piedra') ? 'chalet' : n.includes('turquesa') ? 'victorian' : 'farm';
  return n.includes('madera') ? 'timber' : n.includes('azul') ? 'blue' : n.includes('moderna') ? 'modern' : n.includes('rosa') ? 'pink' : n.includes('verde') ? 'green' : 'cabin';
}

const F = 0.56; // altura de una planta
const P = 0.07; // zócalo

// ---------------------------------------------------------------------------
// CASAS (2×2). La acera empieza en f = 1,74; el jardín del costado, en l = 1,46.
// ---------------------------------------------------------------------------

const HOUSES = {
  /** Granja amarilla: dos cuerpos cruzados y porche a la calle. */
  farm({ m, A, level, walls, roof, fl, tiles, person, door }) {
    const wall = A.boards('#f0c23c');
    const top = A.shingles('#b85f35');
    const base = A.stone('#a3a59e', 0.05);
    const n = level >= 2 ? 2 : 1;
    const H = P + n * F;
    const trim = { base, corners: A.white, band: n > 1 ? [P + F] : [] };
    A.block(0.32, 0.98, 0.28, 1.1, 0, H, wall, trim);
    A.block(0.32, 1.2, 0.92, 1.42, 0, H, wall, trim);
    A.gable(0.32, 0.98, 0.28, 1.1, H, 0.36, 'l', top, wall, { ridge: '#c9744a', g: 0.05 });
    A.gable(0.32, 1.2, 0.92, 1.42, H, 0.4, 'f', top, wall, { ridge: '#c9744a', g: 0.07 });
    // cuerpo de delante
    for (let i = 0; i < n; i++) {
      const z = P + 0.15 + i * F;
      if (i === 0) { A.win('f', 1.2, 1.085, z, 0.13, 0.27); A.win('f', 1.2, 1.27, z, 0.13, 0.27); } else A.win('f', 1.2, 1.17, z, 0.2, 0.27, { flowers: ['#f0506a', '#ff8fb0', '#ffffff'], shutters: level > 2 ? '#3f7a72' : null });
      A.win('l', 1.42, 0.52, z, 0.15, 0.27, { flowers: i && level > 1 ? ['#ffd23f', '#ff9a3c', '#ffffff'] : null });
      A.win('l', 1.42, 0.98, z, 0.15, 0.27);
    }
    A.win('f', 1.2, 1.17, H + 0.06, 0.09, 0.13, { trim: 0.016, rows: 1, arch: true, spill: false });
    A.win('l', 1.42, 0.76, H - F + 0.18, 0.1, 0.22, { curtain: null });
    // porche
    const [f1, l0, l1] = [1.34, 0.26, 0.92];
    m.box(0.98, f1, l0, l1, 0, P, A.wood('#8a5a34'), { top: A.deck('#b98352') });
    A.steps(f1, 0.5, 0.74, P, A.deck('#a9744a'), 2, 0.05);
    A.shed(0.98, f1 + 0.05, l0 - 0.04, l1, P + 0.54, 0.13, 'f', top);
    for (const l of [l0 + 0.03, 0.48, 0.76, l1 - 0.03]) A.post(f1 - 0.03, l, P, P + 0.42, 0.017, null, true);
    m.box(f1 - 0.045, f1 - 0.015, l0, l1, P + 0.405, P + 0.43, A.white);
    A.rail([f1 - 0.03, l0 + 0.03], [f1 - 0.03, 0.48], P);
    A.rail([f1 - 0.03, 0.76], [f1 - 0.03, l1], P);
    A.rail([1.0, l0 + 0.03], [f1 - 0.03, l0 + 0.03], P);
    A.door('f', 0.98, 0.62, P, 0.16, 0.38, { color: '#7c2f22', glass: true });
    A.win('f', 0.98, 0.4, P + 0.13, 0.12, 0.25);
    A.chair(1.14, 0.83, 0.2, '#8f5a30', P);
    A.pot(1.24, 0.34, 0.8, '#bf5f38', '#f0506a', P);
    if (n > 1) { A.win('f', 0.98, 0.42, P + 0.15 + F, 0.14, 0.27); A.win('f', 0.98, 0.72, P + 0.15 + F, 0.14, 0.27); }
    A.chimney(0.62, 0.5, H + 0.1, H + 0.68, 0.13, 0.17, A.brick('#a94e38'), null, 2);
    A.downpipe(1.215, 0.905, 0, H - 0.02);
    if (level > 2) {
      A.dormer('f', 0.93, 0.6, H + 0.04, 0.24, 0.2, 0.3, top, wall, { ridge: '#c9744a' });
      // veleta y mirador de la esquina
      const z = H + 0.42;
      m.tube([0.65, 1.0, z], [0.65, 1.0, z + 0.2], 0.005, 0.004, A.iron, 5);
      m.box(0.58, 0.74, 0.996, 1.004, z + 0.13, z + 0.145, A.iron);
      m.poly([[0.72, 1.0, z + 0.1], [0.78, 1.0, z + 0.137], [0.72, 1.0, z + 0.175]], A.iron);
      m.box(1.2, 1.35, 0.96, 1.4, 0, P, A.wood('#8a5a34'), { top: A.deck('#b98352') });
      A.shed(1.2, 1.4, 0.92, 1.45, P + 0.5, 0.09, 'f', top);
      for (const l of [0.95, 1.4]) A.post(1.34, l, P, P + 0.42, 0.017, null, true);
      A.rail([1.34, 0.95], [1.34, 1.4], P);
    }
    door[1] = 0.62;
    door[0] = 1.5;
    fl(1.44, 1.74, 0.5, 0.74, tiles('#cabfa8', 0.1, 0.12, { bond: 0.5, moss: 1 }));
    person(1.2, 0.56, { seed: 11, shirt: '#3f7a72', shade: false, sit: false });
  },

  /** Casa de ladrillo: hastial con mirador de dos pisos, cantería, pizarra y chimeneas altas. */
  brick({ m, A, level, fl, tiles, door }) {
    const wall = A.brick('#b24a37');
    const stone = m.mat('#cdc2aa', (c) => { c.s = noise(c.a * 40, c.b * 40, 3) > 0.74 ? -0.4 : 0; });
    const top = A.shingles('#56616f', 0.046, 0.055, 0.9);
    const n = level;
    const F = [0.56, 0.54, 0.47][level - 1]; // tres plantas sin parecer una torre
    const H = P + 0.05 + n * F;
    const trim = { base: stone, baseH: P + 0.05, quoins: stone, band: Array.from({ length: n - 1 }, (_, i) => P + 0.05 + (i + 1) * F) };
    const B = P + 0.05;
    A.block(0.3, 1.04, 0.28, 1.42, 0, H, wall, trim);
    A.block(0.3, 1.22, 0.92, 1.44, 0, H, wall, trim);
    A.gable(0.3, 1.04, 0.28, 1.42, H, 0.46, 'l', top, wall, { ridge: '#6b7684', g: 0 });
    A.gable(0.3, 1.22, 0.92, 1.44, H, 0.4, 'f', top, wall, { ridge: '#6b7684', g: 0 });
    // remates de piedra sobre los hastiales
    const cope = (dir, a0, a1, where, rise) => { const c = (a0 + a1) / 2; for (const s of [-1, 1]) { const e = (a1 - a0) / 2 + 0.03; const q = dir === 'f' ? [[where, c + s * e, H - 0.01], [where, c, H + rise + 0.05]] : [[c + s * e, where, H - 0.01], [c, where, H + rise + 0.05]]; m.tube(q[0], q[1], 0.03, 0.03, stone, 4); m.box(...(dir === 'f' ? [where - 0.04, where + 0.03, c + s * e - 0.035, c + s * e + 0.035] : [c + s * e - 0.035, c + s * e + 0.035, where - 0.04, where + 0.03]), H - 0.06, H + 0.03, stone); } };
    cope('f', 0.92, 1.44, 1.22, 0.4);
    cope('l', 0.3, 1.04, 1.43, 0.46);
    const wl = { lintel: stone, sill: stone, frame: A.white };
    // mirador poligonal
    const bays = Math.min(2, n);
    const c = 1.18;
    const hw = 0.17;
    const Pn = [[1.22, c - hw], [1.33, c - hw * 0.58], [1.33, c + hw * 0.58], [1.22, c + hw]];
    m.slab(Pn, 0, B + 0.1, stone);
    m.slab(Pn.map(([f, l]) => [f - (f > 1.3 ? 0.012 : 0), c + (l - c) * 0.94]), B + 0.1, B + bays * F - 0.06, stone);
    for (let i = 0; i < bays; i++) {
      const z = B + 0.13 + i * F;
      A.win('f', 1.318, c, z, hw * 0.96, F - 0.25, { trim: 0, sill: false, cols: 2, curtain: '#f4ead2' });
      const a = Math.atan2(hw * 0.42 * 0.94, -0.1);
      m.at([1.27, c + hw * 0.745, 0], () => { const h = F - 0.25; const q = A.paneOf(0.085, h, { lit: true, curtain: '#f4ead2' }); m.poly([[-0.042, 0.004, z], [0.042, 0.004, z], [0.042, 0.004, z + h], [-0.042, 0.004, z + h]], q, [[0, 0], [0.085, 0], [0.085, h], [0, h]], [0, 1, 0]); }, [Math.cos(a), Math.sin(a), 0], [Math.sin(a), -Math.cos(a), 0]);
      if (i) m.slab(Pn.map(([f, l]) => [f + (f > 1.3 ? 0.012 : 0), c + (l - c) * 1.06]), B + i * F - 0.03, B + i * F + 0.02, stone);
    }
    const zb = B + bays * F - 0.06;
    m.slab(Pn.map(([f, l]) => [f + (f > 1.3 ? 0.02 : 0), c + (l - c) * 1.1]), zb, zb + 0.03, stone);
    const apex = [[1.22, c - 0.06, zb + 0.14], [1.22, c + 0.06, zb + 0.14]];
    const E = Pn.map(([f, l]) => [f + (f > 1.3 ? 0.02 : 0), c + (l - c) * 1.1, zb + 0.03]);
    const lead = A.seam('#5f7a78', 0.05);
    m.poly([E[0], E[1], apex[0]], lead); m.poly([E[1], E[2], apex[1], apex[0]], lead); m.poly([E[2], E[3], apex[1]], lead);
    if (n > bays) A.win('f', 1.22, c, B + 0.15 + 2 * F, 0.17, 0.28, wl);
    A.win('f', 1.22, c, H + 0.05, 0.1, 0.16, { ...wl, arch: true, spill: false });
    for (let i = 0; i < n; i++) {
      const z = B + 0.14 + i * F;
      A.win('l', 1.44, 0.5, z, 0.14, 0.28, wl);
      A.win('l', 1.44, 0.98, z, 0.14, 0.28, { ...wl, flowers: i === 1 ? ['#f0506a', '#ffffff'] : null });
      if (i) { A.win('f', 1.04, 0.44, z, 0.13, 0.28, wl); A.win('f', 1.04, 0.74, z, 0.13, 0.28, wl); } else A.win('f', 1.04, 0.4, z, 0.13, 0.28, wl);
    }
    A.win('l', 1.43, 0.67, H + 0.1, 0.1, 0.16, { ...wl, arch: true, spill: false });
    // portal con escalinata y forja
    A.door('f', 1.04, 0.7, B, 0.16, 0.36, { color: '#2f5f4c', fan: true, frame: stone });
    m.box(1.04, 1.2, 0.58, 0.82, 0, B, stone);
    A.steps(1.2, 0.58, 0.82, B, stone, 3, 0.055);
    for (const l of [0.59, 0.81]) { A.rail([1.06, l], [1.2, l], B, 0.14, 'iron'); m.tube([1.2, l, B + 0.14], [1.37, l, 0.13], 0.006, 0.006, A.iron, 5); m.tube([1.37, l, 0], [1.37, l, 0.14], 0.007, 0.007, A.iron, 5); }
    if (level > 1) A.dormer('f', 0.98, 0.58, H + 0.04, level > 2 ? 0.27 : 0.2, 0.2, 0.3, top, m.mat('#eeede6'), { ridge: '#6b7684' });
    A.chimney(0.67, 0.33, H + 0.1, H + 0.74, 0.2, 0.11, wall, stone, 3);
    if (level > 2) A.chimney(0.67, 1.37, H + 0.2, H + 0.74, 0.2, 0.11, wall, stone, 3);
    if (level > 1) A.ivy('l', 1.44, 1.06, 1.24, 0.02, B + F * 1.5, 1);
    A.downpipe(1.06, 0.905, 0, H);
    door[0] = 1.5; door[1] = 0.7;
    fl(1.36, 1.74, 0.56, 0.84, tiles('#c9c6bd', 0.14, 0.14, {}));
    A.hedge(1.4, 1.47, 0.9, 1.44, 0.13);
    if (level > 1) A.hedge(1.4, 1.47, 0.2, 0.5, 0.13);
  },

  /** Villa blanca mediterránea: cuerpo alto, galería de arcos y patio con fuente. */
  villa({ m, A, level, fl, tiles, door, night, lot }) {
    const wall = A.stucco('#f6efe0', true);
    const top = A.pantiles('#cf6b41');
    const stone = m.mat('#dcc6a0');
    const woodM = A.wood('#8a5a34');
    const n = level;
    const H = P + n * F;
    const blue = '#3f8fa0';
    const cfg = { frame: m.mat('#7d4f2c'), trim: false, sill: stone, shutters: blue };
    A.block(0.28, 0.98, 0.8, 1.44, 0, H, wall);
    if (level > 2) A.hip(0.28, 0.98, 0.8, 1.44, H, 0.26, top, { ridge: '#d98258', edge: woodM, e: 0.08 });
    else A.gable(0.28, 0.98, 0.8, 1.44, H, 0.24, 'l', top, wall, { ridge: '#d98258', edge: woodM, e: 0.08, g: 0.05 });
    // ala baja con galería
    const hw = P + F * 0.94;
    A.block(0.28, 0.84, 0.24, 0.8, 0, hw, wall);
    A.gable(0.28, 1.08, 0.24, 0.8, hw, 0.22, 'f', top, wall, { ridge: '#d98258', edge: woodM, e: 0.05, g: 0.03 });
    const arches = [0.35, 0.52, 0.69];
    const [r, zs] = [0.068, P + 0.24];
    const open = (c) => { for (const a of arches) { const x = c.a - a; if (Math.abs(x) < r && (c.b < zs || x * x + (c.b - zs) ** 2 < r * r) && c.b > 0.04) return false; } return wall.fn(c); };
    const arcade = m.mat('#f6efe0', open, { holes: 1 });
    m.onWall('f', 1.08, () => {
      m.poly([[0.24, 0, 0], [0.8, 0, 0], [0.8, 0, hw], [0.24, 0, hw]], arcade, [[0.24, 0], [0.8, 0], [0.8, hw], [0.24, hw]], [0, 1, 0]);
      m.group(() => { for (const a of arches) for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI; const u = ((i + 1) / 12) * Math.PI; const q = (k, y) => [a + Math.cos(k) * r, y, zs + Math.sin(k) * r]; m.poly([q(t, 0), q(u, 0), q(u, -0.06), q(t, -0.06)], wall); m.poly([q(t, 0.012), q(u, 0.012), [a + Math.cos(u) * (r + 0.02), 0.012, zs + Math.sin(u) * (r + 0.02)], [a + Math.cos(t) * (r + 0.02), 0.012, zs + Math.sin(t) * (r + 0.02)]], stone, null, [0, 1, 0]); } });
      for (const a of arches) for (const s of [-1, 1]) m.poly([[a + s * r, 0, 0.04], [a + s * r, -0.06, 0.04], [a + s * r, -0.06, zs], [a + s * r, 0, zs]], wall);
      for (const a of [0.267, 0.435, 0.605, 0.775]) { m.box(a - 0.022, a + 0.022, -0.02, 0.016, zs - 0.02, zs + 0.004, stone); }
    });
    m.box(0.84, 1.08, 0.24, 0.8, 0, 0.04, stone, { top: m.mat('#c9744a', (c) => { const e = Math.min(fr(c.f / 0.07) * 0.07, fr(c.l / 0.07) * 0.07); c.s = e < A.px ? -1 : (hash(Math.floor(c.f / 0.07), Math.floor(c.l / 0.07), 4) - 0.5); }) });
    A.win('f', 0.84, 0.4, 0.2, 0.12, 0.22, { ...cfg, shutters: null });
    A.door('f', 0.84, 0.62, 0.04, 0.14, 0.38, { color: '#7d4f2c', frame: woodM, lamp: true });
    // cuerpo alto
    for (let i = 0; i < n; i++) {
      const z = P + 0.17 + i * F;
      A.win('l', 1.44, 0.48, z, 0.12, 0.24, cfg);
      A.win('l', 1.44, 0.82, z, 0.12, 0.24, { ...cfg, flowers: i === 0 && level > 1 ? ['#f0506a', '#ffffff'] : null });
      if (i === 1) { // balcón de forja
        A.door('f', 0.98, 1.12, P + F + 0.02, 0.18, 0.4, { color: blue, glass: true, frame: woodM, lamp: false });
        m.box(0.98, 1.14, 0.96, 1.28, P + F - 0.03, P + F + 0.01, stone);
        for (const l of [1.0, 1.24]) m.box(0.98, 1.1, l - 0.012, l + 0.012, P + F - 0.08, P + F - 0.03, woodM);
        A.rail([1.13, 0.97], [1.13, 1.27], P + F, 0.15, 'iron');
        A.rail([0.99, 1.27], [1.13, 1.27], P + F, 0.15, 'iron');
        A.rail([0.99, 0.97], [1.13, 0.97], P + F, 0.15, 'iron');
        A.pot(1.08, 1.02, 0.7, '#bf5f38', '#f0506a', P + F + 0.01);
        m.onWall('f', 0.98, () => A.awning(0.96, 1.28, P + F + 0.55, 0.15, ['#e9dfc8', '#c9744a'], 0.08));
      } else A.win('f', 0.98, 1.12, z, 0.14, 0.26, i ? { ...cfg, arch: true, shutters: null, trim: 0.018, lintel: stone } : cfg);
    }
    A.chimney(0.45, 0.95, H, H + 0.42, 0.11, 0.11, wall, m.mat('#cf6b41'), 0);
    // patio de baldosas con murete y cancela
    fl(1.08, 1.7, 0.2, 1.46, tiles('#d98a5f', 0.1, 0.1, { vary: 0.8 }));
    const cap = m.mat('#cf6b41');
    for (const [a, b] of [[0.18, 0.5], [0.76, 1.48]]) A.lowWall(1.64, 1.69, a, b, 0.17, wall, cap);
    if (lot !== 1) A.lowWall(1.0, 1.69, 1.44, 1.49, 0.17, wall, cap);
    for (const l of [0.49, 0.77]) { m.box(1.625, 1.705, l - 0.04, l + 0.04, 0, 0.25, wall); m.box(1.615, 1.715, l - 0.05, l + 0.05, 0.25, 0.275, cap); m.ball([1.665, l, 0.3], 0.028, stone, 5); }
    A.ivy('f', 1.69, 0.9, 1.4, 0.03, 0.2, 1.2, '#d6478f');
    A.ivy('f', 0.98, 0.82, 0.98, 0.05, P + F * Math.min(1.5, n), 1.6, '#d6478f');
    if (level > 1) { // fuente
      const [f, l] = [1.36, 1.1];
      const t = m.mat('#e3d5b8');
      m.tube([f, l, 0], [f, l, 0.06], 0.15, 0.15, t, 16);
      m.tube([f, l, 0.0605], [f, l, 0.062], 0.125, 0.125, m.mat('#35a8c6', (c) => { c.s = Math.sin(Math.hypot(c.f - f, c.l - l) * 130) > 0.6 ? 1.3 : 0; }, { snow: 0 }), 16);
      m.tube([f, l, 0.05], [f, l, 0.16], 0.022, 0.016, t, 8);
      m.tube([f, l, 0.15], [f, l, 0.17], 0.04, 0.065, t, 12);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; m.path([[f, l, 0.2], [f + Math.cos(a) * 0.045, l + Math.sin(a) * 0.045, 0.19], [f + Math.cos(a) * 0.07, l + Math.sin(a) * 0.07, 0.08]], 0.005, m.mat('#d8f2fa', null, { edge: 0, noShadow: 1 }), 4); }
    } else A.pot(1.4, 1.1, 1.3, '#cf6b41', '#f0506a');
    A.pot(1.16, 0.3, 1, '#cf6b41', '#ffd23f');
    A.pot(1.16, 0.88, 1.1, '#3f8fa0', '#f0506a');
    A.tree(1.5, 0.3, 0.85, 'olive');
    if (level > 2) {
      for (const l of [0.95, 1.4]) { m.tube([1.56, l, 0], [1.56, l, 0.5], 0.012, 0.012, woodM, 5); }
      m.box(1.54, 1.58, 0.9, 1.45, 0.5, 0.525, woodM);
      for (let l = 0.93; l < 1.45; l += 0.075) m.box(1.0, 1.62, l - 0.008, l + 0.008, 0.525, 0.545, woodM);
      A.leaves([1.3, 1.25, 0.57], [0.3, 0.2, 0.05], '#5d9a48', { n: 130, leaf: 0.026, keep: A.cover(0.4) });
    }
    door[0] = 1.5; door[1] = 0.62;
    fl(1.69, 1.74, 0.53, 0.73, tiles('#d98a5f', 0.1, 0.1, {}));
  },

  /** Casa moderna: caja blanca en voladizo sobre un zócalo de pizarra, mucho cristal y terraza. */
  modern({ m, A, level, fl, tiles, gravel, door, lot }) {
    const white = m.mat('#f2f1ec', (c) => { const g = Math.min(fr(c.a / 0.42) * 0.42, 9); if (g < A.px) c.s = -0.5; else if (noise(c.a * 4, c.b * 5, 6) > 0.72) c.s = -0.25; });
    const slate = A.stone('#55606e', 0.045);
    const cedar = A.planks('#b87a45', 0.03);
    const roofM = A.membrane('#b9bfc4');
    const dark = m.mat('#2f3742', null, { gloss: 0.4 });
    const glass = { frame: dark, trim: false, sill: false, curtain: null, thin: 0.009 };
    const deckM = A.deck('#b98a5a');
    const up = level > 1;
    const Z = P + 0.5;
    if (!up) {
      A.block(0.3, 1.16, 0.3, 1.42, 0, Z, white);
      A.flatRoof(0.24, 1.26, 0.26, 1.46, Z, 0.07, white, roofM, dark);
      m.box(1.16, 1.162, 0.3, 0.56, 0.02, Z - 0.03, cedar);
      A.win('f', 1.16, 1.1, 0.07, 0.56, 0.41, { ...glass, cols: 3, rows: 1 });
      A.win('l', 1.42, 0.98, 0.07, 0.32, 0.41, { ...glass, cols: 2, rows: 1 });
      A.win('l', 1.42, 0.5, 0.26, 0.26, 0.18, { ...glass, rows: 1 });
      for (const l of [0.72]) A.door('f', 1.16, l, 0.04, 0.15, 0.4, { color: '#c0622c', frame: dark, lamp: true });
      m.box(1.24, 1.26, 0.27, 0.29, 0, Z, dark);
      m.box(0.66, 0.9, 0.62, 0.86, Z, Z + 0.06, dark, { top: m.mat('#9fcbe8', (c) => { c.t = fr((c.a + c.b) * 5) < 0.3 ? 5 : 3.6; }) });
    } else {
      A.block(0.34, 1.02, 0.42, 1.4, 0, Z, slate);
      A.win('f', 1.02, 1.1, 0.05, 0.5, 0.43, { ...glass, cols: 3, rows: 1 });
      A.win('l', 1.4, 0.84, 0.05, 0.28, 0.43, { ...glass, cols: 2, rows: 1 });
      A.win('l', 1.4, 0.48, 0.36, 0.18, 0.1, { ...glass, rows: 1 });
      A.door('f', 1.02, 0.64, 0.03, 0.16, 0.41, { color: '#c0622c', frame: dark });
      // caja de arriba, volada hacia la calle
      const z1 = Z + 0.5;
      A.block(0.28, 1.34, 0.2, 1.3, Z, z1, white);
      m.box(0.28, 1.34, 0.2, 1.3, Z - 0.012, Z, A.planks('#b87a45', 0.05));
      A.flatRoof(0.28, 1.34, 0.2, 1.3, z1, 0.08, white, roofM, dark);
      A.win('f', 1.34, 0.94, Z + 0.08, 0.54, 0.34, { ...glass, cols: 3, rows: 1, blind: 0.25 });
      A.win('f', 1.34, 0.42, Z + 0.08, 0.2, 0.34, { ...glass, cols: 1, rows: 1 });
      m.onWall('l', 1.3, () => { for (let a = 0.86; a < 1.22; a += 0.032) m.box(a, a + 0.014, 0, 0.03, Z + 0.06, z1 - 0.05, cedar); });
      A.win('l', 1.3, 1.04, Z + 0.08, 0.32, 0.34, { ...glass, cols: 2, rows: 1 });
      A.win('l', 1.3, 0.56, Z + 0.17, 0.3, 0.18, { ...glass, rows: 1 });
      for (const l of [0.24]) m.tube([1.28, l, 0], [1.28, l, Z], 0.014, 0.014, dark, 7);
      if (A.dead === false) { m.lamp([1.15, 0.9, Z - 0.05], 0.7, 1.3); }
      // terraza sobre el zócalo del costado
      if (level > 2) {
        const z2 = z1;
        m.box(0.62, 1.31, 0.24, 1.27, z2, z2 + 0.02, deckM);
        A.block(0.32, 0.64, 0.24, 0.8, z2, z2 + 0.36, white);
        A.win('f', 0.64, 0.53, z2 + 0.04, 0.42, 0.28, { ...glass, cols: 2, rows: 1 });
        A.flatRoof(0.3, 0.78, 0.22, 0.86, z2 + 0.36, 0.04, white, roofM, dark);
        A.rail([1.32, 0.23], [1.32, 1.28], z2 + 0.08, 0.1, 'glass');
        A.rail([0.3, 1.28], [1.32, 1.28], z2 + 0.08, 0.1, 'glass');
        for (const [f, l] of [[0.7, 0.96], [0.7, 1.24], [1.2, 0.96], [1.2, 1.24]]) m.box(f - 0.011, f + 0.011, l - 0.011, l + 0.011, z2, z2 + 0.33, A.wood('#9a6236'));
        for (let f = 0.68; f < 1.24; f += 0.05) m.box(f, f + 0.014, 0.93, 1.27, z2 + 0.33, z2 + 0.35, A.wood('#a86c3c'));
        A.table(0.95, 1.1, 0.07, '#a9743f', z2 + 0.02); A.chair(0.84, 1.1, 0, '#e9e4d6', z2 + 0.02); A.chair(1.07, 1.1, 3.14, '#e9e4d6', z2 + 0.02);
        A.pot(1.22, 0.34, 1, '#e9e4d6', null, z2 + 0.02); A.pot(1.22, 0.52, 1.2, '#e9e4d6', null, z2 + 0.02);
        A.solar([0.7, 0.29, z2 + 0.375], [0, 0.15, 0], [-0.3, 0, 0.03], 3);
      } else A.solar([1.0, 0.45, z1 + 0.03], [0, 0.16, 0], [-0.2, 0, 0.12], 4);
    }
    // jardín seco y pasarela de losas grandes
    fl(1.02, 1.72, 0.2, 1.46, gravel);
    for (let i = 0; i < 4; i++) m.box(1.2 + i * 0.135, 1.32 + i * 0.135, 0.53, 0.77, 0, 0.018, m.mat('#d4d7d8'));
    for (const [f, l, k] of [[1.5, 0.95, 0.09], [1.58, 1.1, 0.07], [1.42, 1.2, 0.08], [1.52, 1.36, 0.1]]) A.leaves([f, l, k * 0.6], [k, k, k * 1.25], '#8fae6a', { n: 50, leaf: 0.03, keep: 1, evergreen: true });
    for (const [f, l, k] of [[1.6, 0.92, 0.05], [1.36, 1.32, 0.06], [1.62, 0.36, 0.045]]) m.ball([f, l, k * 0.4], [k, k * 0.8, k * 0.7], m.mat('#aab0b2'), 5);
    A.tree(1.5, 0.24, 0.8, 'tall');
    if (level > 2 && lot !== 1) { // piscina en el jardín del costado
      fl(0.5, 1.62, 1.44, 1.98, tiles('#dfe2e2', 0.14, 0.14, {}));
      const rim = m.mat('#e2ddd0', (c) => { c.s = fr((c.f + c.l) / 0.1) < 0.1 ? -0.9 : 0; });
      for (const q of [[0.64, 1.48, 1.53, 1.575], [0.64, 1.48, 1.845, 1.89], [0.64, 0.69, 1.53, 1.89], [1.43, 1.48, 1.53, 1.89]]) m.box(...q, 0, 0.035, rim);
      const wet = m.mat('#4a8b9c', (c) => { c.s = fr(c.a / 0.035) < 0.16 || fr(c.b / 0.012) < 0.2 ? 0.8 : 0; if (m.night && !A.dead) c.e = 3; }, { snow: 0 });
      m.poly([[0.69, 1.575, 0], [1.43, 1.575, 0], [1.43, 1.575, 0.03], [0.69, 1.575, 0.03]], wet, [[0, 0], [0.74, 0], [0.74, 0.03], [0, 0.03]], [0, 1, 0]);
      m.poly([[0.69, 1.575, 0], [0.69, 1.845, 0], [0.69, 1.845, 0.03], [0.69, 1.575, 0.03]], wet, [[0, 0], [0.27, 0], [0.27, 0.03], [0, 0.03]], [1, 0, 0]);
      A.water(0.69, 1.43, 1.575, 1.845, 0.006, true);
      for (const l of [1.66, 1.72]) m.tube([1.5, l, 0.03], [1.42, l, 0.06], 0.005, 0.005, m.mat('#dfe6ea', null, { gloss: 1 }), 5);
      if (A.dead === false) { m.lamp([0.9, 1.7, 0.06], 0.35, 0.9); m.lamp([1.25, 1.7, 0.06], 0.35, 0.9); }
    }
    door[0] = 1.45; door[1] = 0.65;
  },

  /** Refugio de montaña: piedra abajo, troncos arriba, tejado muy empinado y una gran chimenea. */
  chalet({ m, A, level, fl, tiles, asphalt, door, seed, car, carColor, roof }) {
    const rock = A.stone('#9a958b', 0.075);
    const log = A.logs('#a0693c');
    const top = A.shingles('#6d4a3a', 0.055, 0.06, 0.74);
    const beam = A.wood('#7a4c2a');
    const H0 = P + 0.5;
    const H = level > 1 ? H0 + (level > 2 ? 0.5 : 0.26) : H0;
    const [f0, f1, l0, l1] = [0.3, 1.12, 0.28, 1.38];
    A.block(f0, f1, l0, l1, 0, H0, rock);
    if (H > H0) A.block(f0 - 0.01, f1 + 0.01, l0 - 0.01, l1 + 0.01, H0, H, log);
    const rise = 0.78;
    A.gable(f0, f1, l0, l1, H, rise, 'f', top, log, { e: 0.15, g: 0.19, ridge: '#7d5745', edge: beam, gutter: false });
    // extremos de los troncos y vigas bajo el alero
    for (let z = H0 + 0.035; z < H; z += 0.07) for (const [f, l, a] of [[f1 + 0.01, l1 - 0.03, 'f'], [f1 - 0.03, l1 + 0.01, 'l']]) m.tube([f - (a === 'f' ? 0.02 : 0), l - (a === 'l' ? 0.02 : 0), z], [f + (a === 'f' ? 0.05 : 0), l + (a === 'l' ? 0.05 : 0), z], 0.03, 0.03, log, 8, true, m.mat('#d9ab72', (c) => { c.s = Math.sin(Math.hypot(c.a, c.b) * 420) > 0.3 ? -0.5 : 0.2; }));
    const mid = (l0 + l1) / 2;
    const k = rise / ((l1 - l0) / 2);
    for (const s of [-1, 1]) { m.tube([f1 + 0.17, mid + s * 0.66, H - 0.12], [f1 + 0.17, mid, H + rise - 0.03], 0.02, 0.02, beam, 5); m.box(f1, f1 + 0.17, mid + s * 0.3 - 0.016, mid + s * 0.3 + 0.016, H + rise - 0.3 * k - 0.06, H + rise - 0.3 * k - 0.02, beam); }
    m.tube([f1 + 0.17, mid - 0.24, H + rise - 0.35], [f1 + 0.17, mid + 0.24, H + rise - 0.35], 0.016, 0.016, beam, 5);
    m.tube([f1 + 0.17, mid, H + rise - 0.35], [f1 + 0.17, mid, H + rise - 0.05], 0.014, 0.014, beam, 5);
    const wl = { frame: beam, lintel: beam, sill: beam, curtain: '#c2473d' };
    const wr = { frame: m.mat('#e8ddc6'), lintel: m.mat('#c9c1b0'), sill: m.mat('#c9c1b0'), curtain: '#c2473d' };
    A.win('f', f1, 0.48, P + 0.12, 0.16, 0.24, wr);
    A.win('f', f1, 1.17, P + 0.12, 0.18, 0.24, { ...wr, flowers: level > 1 ? ['#f0506a', '#ffffff'] : null });
    A.door('f', f1, 0.84, P, 0.18, 0.38, { color: '#5d3a22', frame: beam, glass: true });
    // balcón y ventanas del hastial
    if (level > 1) {
      const zb = H0 + 0.02;
      m.box(f1, f1 + 0.2, l0 + 0.06, l1 - 0.06, zb - 0.04, zb, beam, { top: A.deck('#9a6a40') });
      for (const l of [l0 + 0.14, mid, l1 - 0.14]) m.tube([f1, l, zb - 0.16], [f1 + 0.17, l, zb - 0.04], 0.013, 0.013, beam, 5);
      const bal = (p, q) => A.rail(p, q, zb, 0.15, 'wood', '#9a6236');
      bal([f1 + 0.19, l0 + 0.07], [f1 + 0.19, l1 - 0.07]); bal([f1 + 0.01, l1 - 0.07], [f1 + 0.19, l1 - 0.07]); bal([f1 + 0.01, l0 + 0.07], [f1 + 0.19, l0 + 0.07]);
      A.door('f', f1 + 0.01, mid, zb, 0.2, 0.36, { color: '#7d4f2c', glass: true, frame: beam, lamp: false });
      A.win('f', f1 + 0.01, 0.5, zb + 0.1, 0.14, 0.2, wl);
      A.win('f', f1 + 0.01, 1.16, zb + 0.1, 0.14, 0.2, wl);
      for (const l of [0.42, 1.25]) A.pot(f1 + 0.13, l, 0.7, '#bf5f38', '#f0506a', zb);
      if (level > 2) { A.win('f', f1, mid, H + 0.16, 0.24, 0.24, { ...wl, cols: 3 }); A.win('l', l1 + 0.01, 0.9, H0 + 0.14, 0.15, 0.22, wl); A.win('l', l1 + 0.01, 0.62, H0 + 0.14, 0.15, 0.22, wl); }
    } else A.win('f', f1, mid, H + 0.1, 0.2, 0.22, wl);
    m.box(f1, f1 + 0.26, 0.68, 1.0, 0, P, rock);
    A.steps(f1 + 0.26, 0.7, 0.98, P, rock, 2, 0.06);
    if (level < 2) { A.shed(f1, f1 + 0.24, 0.66, 1.02, P + 0.5, 0.08, 'f', top, { edge: beam, gutter: false }); for (const l of [0.69, 0.99]) m.tube([f1 + 0.22, l, P], [f1 + 0.22, l, P + 0.42], 0.014, 0.014, beam, 6); }
    // chimenea que se estrecha, pegada al costado
    const cz = H + rise * 0.84;
    const [cf, cl] = [0.52, l1 + 0.07];
    for (const [a, z0, z1, d] of [[0.18, 0, 0.36, 0.15], [0.145, 0.36, H * 0.8, 0.125], [0.11, H * 0.8, cz, 0.105]]) m.box(cf - a, cf + a, cl - d, cl + d, z0, z1, A.stone('#a7a198', 0.06));
    m.box(cf - 0.135, cf + 0.135, cl - 0.13, cl + 0.13, cz, cz + 0.035, m.mat('#8b867c'));
    for (const s of [-0.045, 0.045]) m.tube([cf + s, cl, cz + 0.03], [cf + s, cl, cz + 0.1], 0.026, 0.022, m.mat('#8f4f36'), 8);
    A.smoke.push([cf, cl, cz + 0.12]);
    if (level > 1) { // garaje de piedra
      const [g0, g1, h] = [0.72, 1.34, 0.46];
      A.block(g0, g1, l1, 1.9, 0, h, rock);
      A.gable(g0, g1, l1 - 0.02, 1.9, h, 0.24, 'f', top, log, { e: 0.05, g: 0.06, ridge: '#7d5745', edge: beam, gutter: false });
      m.onWall('f', g1, () => { m.box(1.46, 1.84, 0, 0.012, 0, 0.36, m.mat('#a9774a', (c) => { const q = fr((c.a - 1.46) / 0.095); const t = fr(c.b / 0.12); c.s = q < 0.07 || t < 0.07 ? -1.2 : t > 0.9 ? 0.5 : 0; if (c.b > 0.25 && q > 0.16 && q < 0.9 && t > 0.2 && t < 0.86) { c.r = A.GLOW; if (m.night && !A.dead) c.e = 4.5; else { c.t = 2.2; c.r = m.mat('#4579a6').r; } } })); m.box(1.43, 1.46, 0, 0.022, 0, 0.39, beam); m.box(1.84, 1.87, 0, 0.022, 0, 0.39, beam); m.box(1.42, 1.88, 0, 0.026, 0.36, 0.395, beam); A.wallLamp(1.65, 0.46); });
      A.win('l', 1.9, 1.02, 0.16, 0.15, 0.17, wl);
      fl(g1, 1.74, 1.43, 1.88, asphalt);
      car(1.7, 1.65, carColor);
    } else { // leñera
      for (let j = 0; j < 4; j++) for (let i = 0; i < 9 - j; i++) m.tube([0.82 + i * 0.036 + j * 0.018, l1 + 0.01, 0.02 + j * 0.031], [0.82 + i * 0.036 + j * 0.018, l1 + 0.13, 0.02 + j * 0.031], 0.017, 0.017, beam, 6, true, m.mat('#dcb07a'));
    }
    A.win('l', l1, 0.96, P + 0.13, 0.15, 0.22, level > 1 ? { ...wr, lit: false, spill: false } : wr);
    A.tree(1.5, 0.22, 0.95, 'pine');
    A.bush(1.28, 0.44, 0.07, '#4a8a4a'); A.bush(1.26, 1.2, 0.07, '#5d9a48');
    for (const [f, l, q] of [[1.4, 0.55, 0.05], [1.46, 1.16, 0.06], [1.56, 1.28, 0.035]]) m.ball([f, l, q * 0.35], [q, q * 0.85, q * 0.65], m.mat('#a5a196'), 5);
    door[0] = 1.5; door[1] = 0.84;
    A.pavers([[1.48, 0.8, 0.055], [1.56, 0.88, 0.06], [1.65, 0.8, 0.058], [1.7, 0.9, 0.045]], '#aaa69a');
  },

  /** Victoriana turquesa: torreón con aguja, escamas de pez, calados y galería. */
  victorian({ m, A, level, fl, tiles, door }) {
    const wall = A.boards('#58b8ac', 0.034, 2);
    const fish = A.scales('#3f9c93');
    const top = A.shingles('#46556b', 0.046, 0.055, 2);
    const ivory = A.white;
    const wine = m.mat('#8e3a52');
    const base = A.brick('#9a5646');
    const n = level > 2 ? 3 : 2;
    const fh = level > 1 ? F : F * 0.92;
    const N = level > 1 ? 2 : 1;
    const H = P + N * fh;
    const trim = { base, corners: ivory, band: N > 1 ? [P + fh] : [] };
    A.block(0.3, 1.0, 0.28, 1.4, 0, H, wall, trim);
    A.gable(0.3, 1.0, 0.28, 1.4, H, 0.5, 'l', top, fish, { ridge: '#5d6d85', g: 0.07, deco: ivory });
    // ala con hastial a la calle
    A.block(0.3, 1.14, 0.28, 0.74, 0, H, wall, trim);
    A.gable(0.3, 1.14, 0.28, 0.74, H, 0.42, 'f', top, fish, { ridge: '#5d6d85', g: 0.07, deco: ivory });
    m.onWall('f', 1.14, () => { m.box(0.3, 0.72, 0, 0.02, H - 0.01, H + 0.02, ivory); });
    const wv = { shutters: null, lintel: null, curtain: '#f4ead2' };
    for (let i = 0; i < N; i++) {
      const z = P + 0.14 + i * fh;
      A.win('f', 1.14, 0.43, z, 0.1, 0.3, wv); A.win('f', 1.14, 0.59, z, 0.1, 0.3, wv);
      A.win('l', 1.4, 0.44, z, 0.12, 0.3, wv); A.win('l', 1.4, 0.72, z, 0.12, 0.3, wv);
      if (i) A.win('f', 1.0, 0.87, z, 0.11, 0.28, wv);
    }
    A.win('f', 1.14, 0.51, H + 0.08, 0.1, 0.15, { arch: true, trim: 0.016, tint: '#c0567a', spill: false });
    A.win('l', 1.4, 0.65, H + 0.12, 0.12, 0.18, { arch: true, trim: 0.018, spill: false });
    // torreón de ocho caras en la esquina
    const [tf, tl, tr] = [1.0, 1.2, 0.21];
    const floors = level > 1 ? n : 0; // la pequeña aún no lo tiene
    const TH = P + floors * fh + (level > 1 ? 0.14 : 0);
    const oct = (r, c = 1) => Array.from({ length: 8 }, (_, i) => { const t = (i + 0.5) * (Math.PI / 4); return [tf + Math.cos(t) * r * c, tl + Math.sin(t) * r * c]; });
    if (level > 1) m.mass(tf - tr, tf + tr, tl - tr, tl + tr, 0, TH);
    if (level > 1) m.slab(oct(tr + 0.012), 0, P, base);
    for (let i = 0; i < floors; i++) { const z = P + i * fh; const z1 = i === floors - 1 ? TH : z + fh; m.slab(oct(tr), z, z1, i === floors - 1 && level > 1 ? fish : wall); m.slab(oct(tr + 0.02), z1 - 0.045, z1, ivory); if (i) m.slab(oct(tr + 0.014), z, z + 0.025, ivory); }
    for (let i = 0; i < floors; i++) for (const q of [0, 1, 2]) { // tres caras a la vista
      const t = q * (Math.PI / 4);
      const d = tr * Math.cos(Math.PI / 8);
      const z = P + 0.14 + i * fh + (i === floors - 1 && level > 1 ? 0.02 : 0);
      m.at([tf + Math.cos(t) * d, tl + Math.sin(t) * d, 0], () => A.win('l', 0, 0, z, 0.088, 0.29, { trim: 0.016, curtain: '#f4ead2', lit: true, spill: q === 1, tint: null }), [Math.sin(t), -Math.cos(t), 0], [Math.cos(t), Math.sin(t), 0]);
    }
    const spire = level > 1 ? (level > 2 ? 0.86 : 0.72) : 0.34;
    const cone = A.scales('#46556b', 0.05, 0.05);
    if (level > 1) m.group(() => { const E = oct(tr + 0.07); for (let i = 0; i < 8; i++) { const [p, q] = [E[i], E[(i + 1) % 8]]; const e = Math.hypot(p[0] - q[0], p[1] - q[1]); const g = oct(tr * 0.62); const [p2, q2] = [g[i], g[(i + 1) % 8]]; const k = TH + spire * 0.24; m.poly([[...p, TH], [...q, TH], [...q2, k], [...p2, k]], cone, [[i, 0], [i + e, 0], [i + e * 0.8, 0.16], [i + e * 0.2, 0.16]], [Math.cos((i + 1) * Math.PI / 4), Math.sin((i + 1) * Math.PI / 4), 0.8]); m.poly([[...p2, k], [...q2, k], [tf, tl, TH + spire]], cone, [[i, 0.16], [i + e * 0.6, 0.16], [i + e * 0.3, spire]], [Math.cos((i + 1) * Math.PI / 4), Math.sin((i + 1) * Math.PI / 4), 0.24]); } });
    if (level > 1) m.tube([tf, tl, TH + spire - 0.03], [tf, tl, TH + spire + 0.16], 0.008, 0.003, m.mat('#d9a83a', null, { gloss: 1 }), 6);
    if (level > 1) m.ball([tf, tl, TH + spire + 0.03], 0.02, m.mat('#d9a83a', null, { gloss: 1 }), 5);
    // galería
    const [g1, gl0, gl1] = [1.34, 0.74, 1.46];
    const deckM = A.deck('#b9a58a');
    m.box(1.0, g1, gl0, gl1, 0, P, A.planks('#e9e6dc', 0.03), { top: deckM });
    m.onWall('f', g1, () => { for (let a = gl0; a < gl1 - 0.02; a += 0.035) { m.tube([a, 0.004, 0.005], [a + 0.05, 0.004, P - 0.01], 0.003, 0.003, m.mat('#7d8796', null, { edge: 0 }), 4, false); } });
    A.steps(g1, 0.78, 0.98, P, deckM, 2, 0.05);
    A.shed(0.98, g1 + 0.05, gl0 - 0.02, gl1 + 0.05, P + 0.54, 0.13, 'f', top, {});
    for (const l of [gl0 + 0.02, 0.99, 1.2, gl1 - 0.02]) { A.post(g1 - 0.03, l, P, P + 0.42, 0.017, null, true); for (const s of [-1, 1]) m.tube([g1 - 0.03, l, P + 0.33], [g1 - 0.03, l + s * 0.06, P + 0.41], 0.007, 0.007, ivory, 5); }
    m.box(g1 - 0.045, g1 - 0.015, gl0, gl1, P + 0.405, P + 0.43, ivory);
    for (let l = gl0 + 0.04; l < gl1; l += 0.032) m.box(g1 - 0.034, g1 - 0.026, l, l + 0.008, P + 0.375, P + 0.405, ivory);
    A.rail([g1 - 0.03, 0.99], [g1 - 0.03, gl1 - 0.02], P);
    A.rail([1.02, gl1 - 0.02], [g1 - 0.03, gl1 - 0.02], P);
    if (level < 2) { A.win('f', 1.0, 1.1, P + 0.14, 0.12, 0.26, wv); A.win('f', 1.0, 1.28, P + 0.14, 0.12, 0.26, wv); A.dormer('f', 0.92, 1.12, H + 0.04, 0.2, 0.18, 0.3, top, fish, { ridge: '#5d6d85' }); }
    A.door('f', 1.0, 0.88, P, 0.15, 0.38, { color: '#8e3a52', glass: true, fan: false, lamp: false });
    if (A.dead === false && m.night) m.lamp([1.2, 0.95, P + 0.38], 0.6, 1.6);
    if (level > 1) {
      A.chimney(0.52, 0.5, H + 0.2, H + 0.86, 0.11, 0.14, A.brick('#a04a3c'), null, 2);
      if (level > 2) { // crestería
        for (let l = 0.3; l < 0.98; l += 0.05) { m.tube([0.65, l, H + 0.53], [0.65, l, H + 0.6], 0.004, 0.002, A.iron, 4); m.tube([0.65, l, H + 0.56], [0.65, l + 0.05, H + 0.56], 0.003, 0.003, A.iron, 4); }
        A.dormer('l', 0.5, 1.33, H + 0.05, 0.2, 0.18, 0.2, top, fish, { ridge: '#5d6d85' });
      }
    }
    A.flowers(1.2, 1.3, 0.3, 0.7, ['#d6478f', '#ffffff', '#f2a6c4']);
    A.bush(1.42, 1.22, 0.08, '#4f9a4c', { bloom: '#e0577f', flowers: 16 }); A.bush(1.42, 1.38, 0.07, '#4f9a4c', { bloom: '#e0577f', flowers: 12 }); A.bush(1.42, 1.07, 0.065, '#4f9a4c', { bloom: '#ffffff', flowers: 12 });
    door[0] = 1.52; door[1] = 0.88;
    fl(1.42, 1.74, 0.78, 0.98, tiles('#c9a08e', 0.07, 0.1, { bond: 0.5, vary: 0.8 }));
  },
};

/** Parcelas de las casas: el jardín de delante (f 1,46–1,7) y el del costado (l 1,46–1,97). */
function lots({ A, m, lot, level, key, fl, tiles, asphalt, soil, gravel, door, seed, person, car, carColor, sprite, dio, look, quiet }) {
  const walled = key === 'villa';
  const garage = key === 'chalet' && level > 1;
  const pool = key === 'modern' && level > 2;
  const free = (f, l) => !inTheWay(f, l, 0);
  if (!walled && key !== 'modern') { // valla de delante con la puerta frente al camino
    const gate = (f, l) => Math.abs(l - door[1]) < 0.13 || !free(f, l);
    const color = key === 'chalet' ? '#9a6a40' : key === 'brick' ? null : null;
    if (key === 'brick') { for (const [a, b] of [[0.06, door[1] - 0.15], [door[1] + 0.15, lot === 1 ? 1.46 : 1.95]]) { A.lowWall(1.65, 1.7, a, b, 0.07, A.brick('#a94e38'), m.mat('#d8cdb8')); A.rail([1.675, a + 0.02], [1.675, b - 0.02], 0.09, 0.14, 'iron'); } for (const l of [door[1] - 0.15, door[1] + 0.15]) { m.box(1.635, 1.715, l - 0.035, l + 0.035, 0, 0.27, A.brick('#a94e38')); m.box(1.625, 1.725, l - 0.045, l + 0.045, 0.27, 0.295, m.mat('#d8cdb8')); } } else {
      A.picket([1.68, 0.06], [1.68, 1.95], 0.17, color, gate);
      if (lot !== 1 && !garage) A.picket([0.3, 1.95], [1.68, 1.95], 0.17, color);
    }
  }
  if (garage) {
    A.mailbox(1.6, 1.3);
    if (level > 2) A.gardenLamp(1.58, 0.62);
    person(1.9, 0.4, { seed: 2 + (seed % 5), shirt: '#2f6fd0', carry: 'bag' });
    A.bush(0.34, 1.62, 0.1, '#4f9a4c');
    return;
  }
  if (lot === 0 && !pool) { // jardín
    A.tree(0.55, 1.72, 1.05, key === 'villa' ? 'cypress' : key === 'farm' ? 'round' : 'blossom');
    if (key === 'villa') A.tree(0.85, 1.74, 0.9, 'cypress');
    A.flowers(0.95, 1.5, 1.8, 1.9, ['#ef4d5a', '#ffffff', '#ffd23f', '#c084fc']);
    A.bench(1.2, 1.64, 'l');
    A.bush(1.45, 1.66, 0.08, '#5ca548', { bloom: '#f9a8d4', flowers: 14 });
    if (!walled) A.mailbox(1.58, door[1] + 0.24);
  } else if (lot === 1) { // entrada de coches
    fl(0.34, 1.74, 1.5, 1.94, asphalt);
    for (const [a, b] of [[1.47, 1.5], [1.94, 1.97]]) m.box(0.34, 1.7, a, b, 0, 0.025, m.mat('#d5d9da', (c) => { c.s = fr(c.f / 0.2) < 0.03 ? -1.6 : 0; }));
    car(1.05, 1.71, carColor);
    A.bins(0.42, 1.58);
    m.tube([0.3, 1.72, 0], [0.3, 1.72, 0.5], 0.012, 0.012, m.mat('#7d8796'), 6); // canasta
    m.box(0.29, 0.305, 1.6, 1.84, 0.46, 0.64, m.mat('#f2f4f6', (c) => { if (Math.abs(c.l - 1.72) < 0.05 && Math.abs(c.z - 0.53) < 0.045 && (Math.abs(c.l - 1.72) > 0.038 || Math.abs(c.z - 0.53) > 0.034)) c.r = m.mat('#d33a36').r; }));
    for (let i = 0; i < 10; i++) { const t = (i / 10) * 6.283; const u = ((i + 1) / 10) * 6.283; m.tube([0.35 + Math.cos(t) * 0.04, 1.72 + Math.sin(t) * 0.04, 0.48], [0.35 + Math.cos(u) * 0.04, 1.72 + Math.sin(u) * 0.04, 0.48], 0.006, 0.006, m.mat('#e2622f'), 4); }
    if (!walled) A.mailbox(1.58, door[1] + 0.24);
  } else if (lot === 2 && !pool) { // patio
    fl(0.5, 1.5, 1.47, 1.93, tiles(key === 'villa' ? '#d98a5f' : '#c6bda9', 0.13, 0.13, { bond: 0.5, moss: 1 }));
    if (key === 'brick' || key === 'victorian') { // rosaleda con estanque en vez de sombrilla
      const st = m.mat('#c8bda6');
      m.tube([0.98, 1.7, 0], [0.98, 1.7, 0.05], 0.13, 0.13, st, 16);
      m.tube([0.98, 1.7, 0.0505], [0.98, 1.7, 0.052], 0.105, 0.105, m.mat('#55adbd', (c) => { c.s = noise(c.f * 40, c.l * 40, 3) > 0.7 ? 1.4 : 0; }, { snow: 0 }), 16);
      m.tube([0.98, 1.7, 0.05], [0.98, 1.7, 0.2], 0.02, 0.014, st, 8); m.tube([0.98, 1.7, 0.2], [0.98, 1.7, 0.225], 0.03, 0.06, st, 12); m.ball([0.98, 1.7, 0.25], 0.022, st, 5);
      for (const [f, l, q] of [[0.7, 1.58, 0], [0.7, 1.84, 1], [1.27, 1.58, 1], [1.27, 1.84, 0]]) A.bush(f, l, 0.075, '#4f9a4c', { bloom: q ? '#e0577f' : '#ffffff', flowers: 16 });
      A.bench(0.52, 1.71, 'f');
      A.tree(0.34, 1.74, 0.85, key === 'brick' ? 'round' : 'blossom');
      A.pot(1.44, 1.6, 1, '#bf5f38', '#f0506a');
      A.gardenLamp(1.42, 1.86, 0.5);
    } else {
    A.table(0.98, 1.7, 0.1);
    A.parasol(0.98, 1.7, [['#ef4d5a', '#ffffff'], ['#f2a33c', '#ffffff'], ['#3f7fd0', '#ffffff'], ['#2f9a78', '#ffffff']][seed % 4]);
    for (const [f, l, a] of [[0.84, 1.7, 0], [1.12, 1.7, 3.14], [0.98, 1.84, -1.57]]) A.chair(f, l, a);
    const iron = A.iron; // parrilla
    m.tube([0.6, 1.66, 0.11], [0.6, 1.66, 0.16], 0.03, 0.055, iron, 10); m.ball([0.6, 1.66, 0.165], [0.055, 0.055, 0.04], m.mat('#c0392f', null, { gloss: 0.6 }), 6, [0, 1.57]); for (const a of [0.5, 2.6, 4.7]) m.tube([0.6 + Math.cos(a) * 0.045, 1.66 + Math.sin(a) * 0.045, 0], [0.6, 1.66, 0.12], 0.005, 0.005, iron, 4);
    for (const [f, l] of [[0.55, 1.86], [1.42, 1.86], [1.42, 1.56]]) A.pot(f, l, 1, '#bf5f38', ['#f0506a', '#ffd23f', '#f9a8d4'][(seed + Math.round(f * 9)) % 3]);
    A.tree(0.36, 1.74, 0.8, 'round');
    }
    if (!quiet) person(1.26, 1.7, { seed: 6, shirt: '#e8a22c', child: true });
  } else if (lot === 3 && !pool) { // huerto
    const plank = A.wood('#9a6a40');
    const live = A.cover(0.3);
    [[0.62, 0.92], [1.0, 1.3], [1.36, 1.6]].forEach(([a, b], k) => {
      for (const q of [[a, b, 1.52, 1.535], [a, b, 1.885, 1.9], [a, a + 0.015, 1.52, 1.9], [b - 0.015, b, 1.52, 1.9]]) m.box(...q, 0, 0.055, plank);
      m.box(a + 0.015, b - 0.015, 1.535, 1.885, 0, 0.045, m.mat('#6b4630', (c) => { c.s = fr(c.l / 0.06) < 0.3 ? -0.8 : 0.1; }));
      if (live > 0.35) for (let f = a + 0.06; f < b - 0.02; f += 0.075) for (let l = 1.57; l < 1.88; l += 0.065) {
        if (k === 0) { A.leaves([f, l, 0.065], [0.032, 0.032, 0.024], '#8cc054', { n: 16, leaf: 0.02 }); } else if (k === 1) { m.tube([f, l, 0.04], [f, l, 0.2], 0.003, 0.003, plank, 3, false); A.leaves([f, l, 0.12], [0.026, 0.026, 0.06], '#4f9a44', { n: 18, leaf: 0.018 }); m.ball([f + 0.022, l + 0.014, 0.1], 0.012, m.mat('#e2442f'), 4); } else A.leaves([f, l, 0.07], [0.03, 0.03, 0.03], '#5da34a', { n: 14, leaf: 0.018, bloom: '#f2a33c', flowers: 2 });
      }
    });
    // cobertizo
    A.block(0.26, 0.5, 1.56, 1.88, 0, 0.36, A.planks('#8fae9a', 0.045));
    A.gable(0.26, 0.5, 1.56, 1.88, 0.36, 0.12, 'l', A.shingles('#6d5a4c'), A.planks('#8fae9a', 0.045), { e: 0.03, g: 0.03, gutter: false });
    A.door('f', 0.5, 1.72, 0, 0.13, 0.28, { color: '#6f4a2c', lamp: false });
    if (!quiet) person(1.33, 1.5, { seed: 9, shirt: '#8a9a3c', hat: '#d9b45a' });
  }
  if (key === 'farm') { A.flowers(1.36, 1.44, 0.96, 1.42, ['#ef4d5a', '#ffd23f', '#f9a8d4', '#ffffff']); A.bush(1.46, 0.28, 0.09, '#5ca548'); }
  if (key === 'farm' && lot !== 1) A.bike(1.52, 1.2, 0.15);
  if (level > 2) A.gardenLamp(1.58, door[1] - 0.24);
  person(1.88, door[1] - 0.36, { seed: 2 + (seed % 5), shirt: '#2f6fd0', carry: 'bag' });
  person(1.84, 1.5, { seed: 4 + (seed % 3), shirt: '#d9542c', mirror: true });
}

// ---------------------------------------------------------------------------
// CASITAS (1×1): estrechas y altas. La acera empieza en f = 0,74.
// ---------------------------------------------------------------------------

const G = 0.45; // altura de sus plantas

function cottage(c, q) {
  const { m, A, level, fl, tiles, door } = c;
  const [f0, f1, l0, l1] = [0.1, 0.6, 0.12, 0.76];
  const n = Math.min(3, level + 1);
  const H = 0.05 + n * G;
  A.block(f0, f1, l0, l1, 0, H, q.wall, { base: q.base, baseH: 0.05, corners: q.corners, quoins: q.quoins, band: q.band === false ? [] : Array.from({ length: n - 1 }, (_, i) => 0.05 + (i + 1) * G) });
  q.top(H, n, { f0, f1, l0, l1 });
  const mid = (l0 + l1) / 2;
  for (let i = 0; i < n; i++) {
    const z = 0.05 + 0.11 + i * G;
    if (i) for (const l of [l0 + 0.16, l1 - 0.16]) A.win('f', f1, l, z, 0.12, 0.23, { ...q.win, flowers: i === 1 && level > 1 ? q.flowers : null }); else A.win('f', f1, l0 + 0.14, z, 0.12, 0.22, q.win);
    A.win('l', l1, 0.35, z, 0.13, 0.23, { ...q.win, flowers: i === 1 ? q.flowers : null });
  }
  const dl = l1 - 0.2;
  A.door('f', f1, dl, 0.05, 0.14, 0.33, { color: q.door, frame: q.frame, glass: level > 1, lamp: 'l' });
  A.steps(f1, dl - 0.1, dl + 0.1, 0.05, m.mat('#c9c6bd'), 2, 0.04);
  if (q.canopy) { A.shed(f1, f1 + 0.13, dl - 0.13, dl + 0.13, 0.52, 0.05, 'f', q.canopy, { gutter: false }); }
  door[0] = 0.72; door[1] = dl;
  fl(0.6, 0.74, dl - 0.09, dl + 0.09, tiles('#c9c0ae', 0.07, 0.09, { bond: 0.5 }));
}

const COTTAGES = {
  cabin(c) {
    const { A, m, level } = c;
    const top = A.shingles('#c8503f');
    cottage(c, { wall: A.boards('#f3c544'), base: A.stone('#a3a59e', 0.05), corners: A.white, door: '#3f7a72', flowers: ['#f0506a', '#ffffff'], win: { shutters: '#3f7a72' }, canopy: top,
      top: (H, n, b) => { A.hip(b.f0, b.f1, b.l0, b.l1, H, 0.3, top, { ridge: '#d96a55', e: 0.06 }); A.chimney(0.22, 0.28, H + 0.08, H + 0.42, 0.1, 0.1, A.brick('#a94e38'), null, 1); if (level > 2) A.dormer('f', 0.6, 0.44, H + 0.02, 0.19, 0.17, 0.2, top, A.boards('#f3c544'), {}); } });
  },
  timber(c) {
    const { A, m, level } = c;
    const top = A.shingles('#7b3f2c', 0.046, 0.06, 0.76);
    const beam = A.wood('#6f4426');
    const wall = A.stucco('#f0e2c6');
    cottage(c, { wall, base: A.stone('#9a958b', 0.05), band: false, door: '#6f4426', frame: beam, flowers: ['#f0506a', '#ffd23f'], win: { frame: beam, sill: beam, lintel: beam, trim: 0.014 }, canopy: top,
      top: (H, n, b) => {
        A.gable(b.f0, b.f1, b.l0, b.l1, H, 0.46, 'f', top, wall, { e: 0.08, g: 0.1, edge: beam, ridge: '#8f5240', gutter: false });
        // entramado de vigas
        const bar = (side, w, p, q) => m.onWall(side, w, () => m.group(() => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); const [nx, nz] = [(-(q[1] - p[1]) / d) * 0.013, ((q[0] - p[0]) / d) * 0.013]; m.poly([[p[0] - nx, 0.008, p[1] - nz], [q[0] - nx, 0.008, q[1] - nz], [q[0] + nx, 0.008, q[1] + nz], [p[0] + nx, 0.008, p[1] + nz]], beam, [[0, 0], [d, 0], [d, 0.026], [0, 0.026]], [0, 1, 0]); }));
        for (let i = 1; i <= n; i++) { const z = 0.05 + i * G; const [z0, z1] = [z - G + 0.03, z - 0.015]; for (const [s, w, a, e] of [['f', b.f1, b.l0, b.l1], ['l', b.l1, b.f0, b.f1]]) { bar(s, w, [a, z - 0.012], [e, z - 0.012]); if (i > 1) { bar(s, w, [a + 0.013, z0], [a + 0.013, z1]); bar(s, w, [e - 0.013, z0], [e - 0.013, z1]); bar(s, w, [a + 0.02, z0], [a + (e - a) * 0.14, z1]); bar(s, w, [e - 0.02, z0], [e - (e - a) * 0.14, z1]); if (s === 'f') bar(s, w, [(a + e) / 2, z0], [(a + e) / 2, z1]); } } }
        bar('f', b.f1, [0.44, H], [0.44, H + 0.44]); bar('f', b.f1, [0.28, H], [0.44, H + 0.2]); bar('f', b.f1, [0.6, H], [0.44, H + 0.2]);
        if (level > 1) A.win('f', b.f1, 0.44, H + 0.05, 0.11, 0.17, { frame: beam, trim: 0.014, lintel: beam, sill: beam, spill: false });
        A.chimney(0.2, 0.62, H + 0.1, H + 0.58, 0.1, 0.1, A.stone('#9a958b', 0.05), null, 1);
      } });
  },
  blue(c) {
    const { A, m, level } = c;
    const top = A.shingles('#3d5a92');
    const wall = A.boards('#8ec1ea', 0.034, 4);
    cottage(c, { wall, base: A.brick('#a86a52'), corners: A.white, door: '#d9b23c', flowers: ['#ffffff', '#ffd23f', '#f9a8d4'], win: { shutters: '#35568f' }, canopy: top,
      top: (H, n, b) => { A.gable(b.f0, b.f1, b.l0, b.l1, H, 0.34, 'l', top, wall, { ridge: '#5474b0' }); A.dormer('f', 0.56, 0.44, H + 0.01, 0.2, 0.18, 0.2, top, wall, {}); if (level > 1) A.chimney(0.35, 0.2, H + 0.16, H + 0.52, 0.11, 0.09, A.brick('#a86a52'), null, 2); } });
  },
  modern(c) {
    const { A, m, level, fl, gravel, door } = c;
    const dark = m.mat('#2f3742', null, { gloss: 0.4 });
    const white = m.mat('#eceef0', (k) => { k.s = fr(k.a / 0.3) * 0.3 < A.px ? -0.5 : 0; });
    const cedar = A.planks('#b87a45', 0.03);
    const glass = { frame: dark, trim: false, sill: false, curtain: null, thin: 0.008, rows: 1 };
    const n = Math.min(3, level + 1);
    const box = [[0.12, 0.56, 0.14, 0.74], [0.1, 0.66, 0.12, 0.66], [0.12, 0.5, 0.22, 0.74]];
    for (let i = 0; i < n; i++) {
      const [a, b, p, q] = box[i];
      const z = i * 0.47;
      A.block(a, b, p, q, z, z + 0.47, i === 1 ? white : i ? cedar : A.concrete('#8f99a5'));
      m.box(a - 0.008, b + 0.008, p - 0.008, q + 0.008, z + 0.45, z + 0.472, dark);
      if (i) A.win('f', b, (p + q) / 2, z + 0.06, 0.34, 0.33, { ...glass, cols: 2 }); else { A.win('f', b, 0.3, 0.05, 0.2, 0.36, { ...glass, cols: 2 }); A.door('f', b, 0.58, 0.02, 0.14, 0.36, { color: '#c0622c', frame: dark }); }
      A.win('l', q, (a + b) / 2, z + 0.1, 0.22, 0.26, { ...glass, cols: 2 });
      if (i === 1 && n > 2) { A.rail([b - 0.01, p], [b - 0.01, q], z + 0.47, 0.11, 'glass'); }
    }
    const [a, b, p, q] = box[n - 1];
    const Z = n * 0.47;
    A.flatRoof(a, b, p, q, Z, 0.05, white, A.membrane('#b9bfc4'), dark, 0.025);
    A.solar([b - 0.1, p + 0.08, Z + 0.02], [0, 0.13, 0], [-0.17, 0, 0.1], 3);
    m.box(a + 0.05, a + 0.13, q - 0.16, q - 0.08, Z, Z + 0.08, m.mat('#cfd5da'));
    fl(0.56, 0.74, 0.06, 0.94, gravel);
    A.leaves([0.66, 0.14, 0.06], [0.05, 0.05, 0.09], '#8fae6a', { n: 30, leaf: 0.028, evergreen: true });
    door[0] = 0.72; door[1] = 0.58;
  },
  pink(c) {
    const { A, m, level } = c;
    const top = A.scales('#8c3a5c', 0.05, 0.05);
    const wall = A.boards('#f2a3c6', 0.034, 6);
    const fish = A.scales('#dd7fab', 0.04, 0.045);
    cottage(c, { wall, base: A.brick('#8f5a5a'), corners: A.white, door: '#7c2f52', flowers: ['#ffffff', '#c084fc'], win: {}, canopy: top,
      top: (H, n, b) => { A.gable(b.f0, b.f1, b.l0, b.l1, H, 0.52, 'f', top, fish, { ridge: '#a8527a', deco: A.white, e: 0.05, g: 0.07 }); A.win('f', b.f1, 0.44, H + 0.1, 0.13, 0.2, { arch: true, trim: 0.018, spill: false }); A.chimney(0.22, 0.24, H + 0.16, H + 0.66, 0.09, 0.09, A.brick('#8f5a5a'), null, 1); if (level > 2) A.dormer('l', 0.3, 0.72, H + 0.1, 0.17, 0.16, 0.16, top, wall, {}); } });
  },
  green(c) {
    const { A, m, level } = c;
    const top = A.pantiles('#c8704a', 0.05, 0.08);
    const wall = A.stucco('#a9d6a4');
    const stone = m.mat('#eee6d2');
    cottage(c, { wall, base: stone, quoins: stone, door: '#2f6b4a', flowers: ['#f0506a', '#ffd23f', '#ffffff'], win: { shutters: '#2f7a52', lintel: stone, sill: stone }, canopy: top,
      top: (H, n, b) => { A.gable(b.f0, b.f1, b.l0, b.l1, H, 0.28, 'l', top, wall, { ridge: '#d98258' }); A.chimney(0.22, 0.6, H + 0.06, H + 0.38, 0.1, 0.1, wall, m.mat('#c8704a'), 1); if (level > 1) A.ivy('l', b.l1, 0.1, 0.24, 0.05, G * 2, 1.2, '#f2a33c'); } });
  },
};

function smallLots({ A, m, lot, level, fl, asphalt, soil, door, car, carColor, seed, person, key }) {
  const free = (f, l) => !inTheWay(f, l, 0);
  if (lot === 0) { A.hedge(0.64, 0.7, 0.05, door[1] - 0.14, 0.1); A.bush(0.5, 0.89, 0.07, '#5ca548', { bloom: '#f9a8d4', flowers: 12 }); A.tree(0.22, 0.89, 0.62, 'tall'); } else if (lot === 1) {
    fl(0.2, 0.74, 0.78, 0.98, asphalt);
    car(0.6, 0.8, carColor);
  } else if (lot === 2) { A.pot(0.67, 0.14, 0.9, '#bf5f38', '#f0506a'); A.pot(0.67, 0.32, 0.9, '#3f7fa0', '#ffd23f'); A.bench(0.45, 0.88, 'f'); A.pot(0.18, 0.89, 1, '#bf5f38', '#f9a8d4'); } else {
    A.flowers(0.63, 0.7, 0.05, door[1] - 0.13, ['#ef4d5a', '#ffd23f', '#f9a8d4']);
    A.flowers(0.12, 0.6, 0.83, 0.93, ['#c084fc', '#ffffff', '#ffd23f']);
  }
  if (key === 'blue' && lot !== 1) A.picket([0.72, 0.03], [0.72, 0.97], 0.13, null, (f, l) => Math.abs(l - door[1]) < 0.12 || !free(f, l));
  if (level > 2) A.gardenLamp(0.69, 0.92, 0.42);
}
