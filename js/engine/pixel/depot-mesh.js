/**
 * EMPRESA DE MANTENIMIENTO (3×3) Y CENTRO DE DISTRIBUCIÓN (5×5)
 *   mantenimiento: taller de chapa con portones naranjas · cuadrilla eléctrica con transformadores y bobinas ·
 *                  fontanería y obras, de ladrillo, con tubos y miniexcavadora
 *   distribución: almacén azul de contenedores · mensajería naranja con furgonetas y cinta · cadena de frío verde
 * El patio, las plazas y las entradas salen de parking-plan.js.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { hash01, hex } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const MAINTENANCE_LOT_DESIGNS = ['Materiales', 'Aparcamiento', 'Jardín', 'Contenedor'];
export const LOGISTICS_LOT_DESIGNS = ['Contenedores', 'Remolques en espera', 'Aparcamiento grande', 'Zona verde'];

const fr = (v) => v - Math.floor(v);

/** Piezas de patio industrial. */
export function createYardKit(c) {
  const { m, A, K, lit, quiet } = c;
  const { mat, box, tube, ball, path, group } = m;
  /** Chapa ondulada vertical; `band`: franja de color entre dos alturas. */
  const cladding = (color, { band = null, bandColor = '#ffffff', rib = 0.05, axis = 'a' } = {}) => {
    const b = ramp7(bandColor);
    return mat(color, (q) => { const g = fr(q[axis] / rib); q.s = g < 0.2 ? -0.7 : g > 0.72 ? 0.35 : 0; if (band && q.b > band[0] && q.b < band[1]) q.r = b; if (c.o.wear >= 50 && noise(q.a * 5, q.b * 7, c.seed + 9) > (c.o.wear >= 75 ? 0.58 : 0.7)) { q.r = ramp7('#9a6a4a'); q.s -= 0.4; } }, { gloss: 0.15 });
  };
  /** Contenedor de mercancías. */
  const container = (f, l, z, color, along = 'f', L = 0.62) => {
    const [a, b] = along === 'f' ? [L / 2, 0.15] : [0.15, L / 2];
    const side = mat(color, (q) => { const g = fr(q.a / 0.036); q.s = q.b - z < 0.02 || q.b - z > 0.285 ? 0.4 : g < 0.4 ? -0.8 : 0.2; });
    const door = mat(color, (q) => { const mid = along === 'f' ? l : f; const x = Math.abs(q.a - mid); q.s = x < 0.006 || x > 0.14 ? -0.8 : 0; if (Math.abs(x - 0.05) < 0.007 || Math.abs(x - 0.1) < 0.007) { q.r = ramp7('#c9d2da'); } });
    box(f - a, f + a, l - b, l + b, z + 0.01, z + 0.305, side, along === 'f' ? { f: door, l: side } : { f: side, l: door });
    for (const x of [-1, 1]) for (const y of [-1, 1]) box(f + x * a - 0.012, f + x * a + 0.012, l + y * b - 0.012, l + y * b + 0.012, z, z + 0.312, mat(color));
  };
  /** Bobina de cable tumbada sobre el canto. */
  const reel = (f, l, r, color = '#2f3a4a', w = 0.16) => { const wm = A.wood('#b9854f'); tube([f, l - w / 2, r], [f, l + w / 2, r], r * 0.66, r * 0.66, mat(color, (q) => { q.s = fr(q.b / 0.018) < 0.35 ? -0.9 : 0.4; }), 14); for (const s of [-1, 1]) { tube([f, l + (s * w) / 2, r], [f, l + s * (w / 2 + 0.022), r], r, r, wm, 16, true, mat('#c79a62', (q) => { const d = Math.hypot(q.a, q.b) / r; if (d < 0.16) q.s = -2.2; else q.s = fr(q.a / 0.045) < 0.14 ? -0.9 : d > 0.9 ? -0.5 : 0.2; })); } };
  /** Transformador con radiadores y aisladores. */
  const transformer = (f, l, k = 1) => {
    const g = mat('#8fa0ae', (q) => { q.s = fr(q.a / 0.03) < 0.35 ? -0.9 : 0.2; });
    box(f - 0.16 * k, f + 0.16 * k, l - 0.12 * k, l + 0.12 * k, 0, 0.04, A.concrete('#c3c6c8'));
    box(f - 0.11 * k, f + 0.11 * k, l - 0.085 * k, l + 0.085 * k, 0.04, 0.27 * k, mat('#9fb0bd'));
    box(f + 0.11 * k, f + 0.15 * k, l - 0.07 * k, l + 0.07 * k, 0.07, 0.24 * k, g); box(f - 0.09 * k, f + 0.09 * k, l + 0.085 * k, l + 0.12 * k, 0.07, 0.24 * k, g);
    for (const d of [-0.065, 0, 0.065]) { for (let i = 0; i < 4; i++) tube([f + d * k, l, (0.27 + i * 0.026) * k], [f + d * k, l, (0.288 + i * 0.026) * k], 0.02 * k, 0.014 * k, mat('#8a4a34', null, { gloss: 0.8 }), 8); tube([f + d * k, l, 0.374 * k], [f + d * k, l, 0.4 * k], 0.006, 0.006, A.metal('#d8dfe6'), 5); }
    tube([f - 0.06 * k, l - 0.05 * k, 0.33 * k], [f + 0.06 * k, l - 0.05 * k, 0.33 * k], 0.03 * k, 0.03 * k, mat('#9fb0bd'), 9);
    box(f + 0.151 * k, f + 0.154 * k, l - 0.03, l + 0.03, 0.12, 0.18, mat('#f2c230', (q) => { if (Math.abs(q.a - l) < 0.01 && q.b > 0.13 && q.b < 0.17) q.r = ramp7('#2b303c'); }));
  };
  /** Pila de tubos a lo largo de l (o de f), con n en la base. */
  const pipes = (f, l, L, n, r, color, along = 'l') => { const q = mat(color, null, { gloss: 0.3 }); const hole = mat('#2b303c', (p) => { const d = Math.hypot(p.a, p.b) / r; if (d > 0.72) { p.r = q.r; p.s = 0.8; } else p.s = -0.5 + (p.a - p.b) * 20; }); for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { const x = (j - (n - i - 1) / 2) * r * 2.02; const z = r + i * r * 1.76; const [a, b] = along === 'l' ? [[f + x, l - L / 2, z], [f + x, l + L / 2, z]] : [[f - L / 2, l + x, z], [f + L / 2, l + x, z]]; tube(a, b, r, r, q, 10, true, hole); } };
  const drum = (f, l, color, z = 0) => { const q = mat(color, (p) => { q.k = 0; p.s = Math.abs(p.b - 0.05) < 0.006 || Math.abs(p.b - 0.1) < 0.006 ? 1 : 0; }, { gloss: 0.4 }); tube([f, l, z], [f, l, z + 0.15], 0.05, 0.05, q, 12); tube([f + 0.02, l + 0.02, z + 0.15], [f + 0.02, l + 0.02, z + 0.158], 0.01, 0.01, A.metal('#d8dfe6'), 6); };
  /** Carretilla elevadora que mira a +l. */
  const forklift = (f, l, color = '#f2b32c') => { const q = mat(color, null, { gloss: 0.4 }); const k = A.metal('#2f3540', 0.3); box(f - 0.07, f + 0.07, l - 0.15, l + 0.04, 0.035, 0.12, q); box(f - 0.07, f + 0.07, l - 0.17, l - 0.11, 0.04, 0.17, q); for (const [x, y] of [[-0.06, -0.1], [0.06, -0.1], [-0.06, 0.04], [0.06, 0.04]]) tube([f + x - 0.014, l + y, 0.035], [f + x + 0.014, l + y, 0.035], 0.035, 0.035, k, 9); for (const [x, y] of [[-0.06, -0.12], [0.06, -0.12], [-0.06, 0.03], [0.06, 0.03]]) tube([f + x, l + y, 0.12], [f + x, l + y * 0.9, 0.32], 0.006, 0.006, k, 4); box(f - 0.07, f + 0.07, l - 0.12, l + 0.04, 0.315, 0.33, k); for (const x of [-0.045, 0.045]) { tube([f + x, l + 0.08, 0.01], [f + x, l + 0.08, 0.4], 0.008, 0.008, k, 4); box(f + x - 0.01, f + x + 0.01, l + 0.08, l + 0.21, 0.05, 0.06, A.metal('#c3cbd3')); } box(f - 0.03, f + 0.03, l - 0.09, l - 0.03, 0.12, 0.2, k); K.carton(f, l + 0.15, 0.06, 0.12, 0.11, 0.1); };
  /** Miniexcavadora. */
  const excavator = (f, l, color = '#f2a52c') => { const q = mat(color, null, { gloss: 0.4 }); const k = mat('#2f3540'); for (const d of [-0.085, 0.085]) { box(f - 0.13, f + 0.13, l + d - 0.03, l + d + 0.03, 0.005, 0.07, mat('#2f3540', (p) => { p.s = fr(p.a / 0.026) < 0.35 ? 1 : 0; })); for (const x of [-0.13, 0.13]) tube([f + x, l + d - 0.03, 0.038], [f + x, l + d + 0.03, 0.038], 0.034, 0.034, k, 8); } tube([f, l, 0.07], [f, l, 0.09], 0.07, 0.07, k, 10); box(f - 0.13, f + 0.07, l - 0.09, l + 0.09, 0.09, 0.17, q); box(f - 0.12, f - 0.02, l - 0.085, l + 0.085, 0.17, 0.22, q); const gm = mat('#9fd0e6', null, { noShadow: 1, glass: () => [[150, 205, 226], 0.5] }); box(f - 0.02, f + 0.07, l + 0.0, l + 0.088, 0.17, 0.33, gm); box(f - 0.03, f + 0.08, l - 0.006, l + 0.094, 0.33, 0.345, q); for (const [x, y] of [[-0.02, 0.0], [0.07, 0.0], [-0.02, 0.088], [0.07, 0.088]]) tube([f + x, l + y, 0.17], [f + x, l + y, 0.33], 0.006, 0.006, k, 4); path([[f + 0.07, l - 0.045, 0.14], [f + 0.2, l - 0.045, 0.4], [f + 0.33, l - 0.045, 0.3]], 0.02, q, 5); tube([f + 0.33, l - 0.045, 0.3], [f + 0.31, l - 0.045, 0.11], 0.017, 0.014, q, 5); tube([f + 0.11, l - 0.045, 0.16], [f + 0.2, l - 0.045, 0.33], 0.009, 0.009, A.metal('#d8dfe6'), 5); box(f + 0.25, f + 0.34, l - 0.095, l + 0.005, 0.03, 0.12, k); };
  /** Estantería de palés. */
  const rack = (f, l0, l1, levels = 2) => { const q = mat('#2f6fd0'); const o = mat('#f0812c'); const n = Math.max(1, Math.round((l1 - l0) / 0.34)); for (let i = 0; i <= n; i++) { const l = l0 + ((l1 - l0) * i) / n; for (const x of [-0.1, 0.1]) box(f + x - 0.009, f + x + 0.009, l - 0.009, l + 0.009, 0, levels * 0.22 + 0.06, q); } for (let j = 0; j < levels; j++) { const z = 0.02 + j * 0.22; for (const x of [-0.1, 0.1]) box(f + x - 0.008, f + x + 0.008, l0, l1, z + 0.0, z + 0.022, o); box(f - 0.1, f + 0.1, l0, l1, z + 0.02, z + 0.028, A.wood('#b58a55')); for (let i = 0; i < n * 2; i++) { const r = hash(i, j, 61); if (r < 0.2) continue; K.carton(f + 0.01, l0 + ((i + 0.5) * (l1 - l0)) / (n * 2), z + 0.028, 0.15, 0.13, 0.08 + r * 0.07, ['#c79458', '#b98a54', '#d9b27c', '#9fb0bd'][Math.floor(r * 40) % 4]); } } };
  /** Silueta de farol giratorio naranja. */
  const beacon = (f, l, z) => { tube([f, l, z], [f, l, z + 0.04], 0.016, 0.014, mat('#f2702a', (q) => { if (lit) q.e = 6; }), 7); if (lit) m.lamp([f, l, z], 0.6, 1.6); };
  /** Foco de patio en mástil. */
  const flood = (f, l, h, df, dl) => { const pm = A.metal('#6b7686', 0.4); tube([f, l, 0], [f, l, 0.06], 0.04, 0.03, pm, 7); tube([f, l, 0.06], [f, l, h], 0.016, 0.011, pm, 6); for (const s of [-0.05, 0.05]) { const [x, y] = [f + (dl ? s : 0), l + (df ? s : 0)]; box(x - 0.03, x + 0.03, y - 0.03, y + 0.03, h, h + 0.05, mat('#4a5568'), {}); box(x + df * 0.03 - 0.022, x + df * 0.03 + 0.022, y + dl * 0.03 - 0.022, y + dl * 0.03 + 0.022, h - 0.008, h + 0.03, mat(lit ? K.GLOW : '#e8eef4', (q) => { if (lit) q.e = 6; })); } if (lit) m.lamp([f + df * 0.5, l + dl * 0.5, h * 0.5], 1.9, 1.4); };
  /** Valla del patio, partida en las entradas de coches. */
  const yardFence = (p, q, h = 0.32) => K.fence(p, q, h, (f, l) => !c.free(f, l, 0.02) || (c.gaps || []).some(([a, b]) => Math.abs(f - c.gateF) < 0.1 && l > a && l < b));
  return { cladding, container, reel, transformer, pipes, drum, forklift, excavator, rack, beacon, flood, yardFence };
}

// ---------------------------------------------------------------------------
// MANTENIMIENTO: taller f 0,3–1,6 · l 0,25–1,7, con los portones al patio; oficina delante desde el nivel 2.
// ---------------------------------------------------------------------------

export function renderMaintenance(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderMaintenance({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 3, top: [26, 28, 32][level - 1] });
  const K = (c.K = createShopKit(c));
  const Y = (c.Y = createYardKit(c));
  const { m, A, lot, fl, tiles, asphalt, paint, person, truck, lit, smoke, look, snowAt } = c;
  const col = ['#f0812c', '#f2c230', '#c8503f'][kind];
  // patio de hormigón; en obras públicas, con barro
  const floor = tiles(['#bfc3c6', '#c3c8cc', '#bdb4a6'][kind], 0.5, 0.5, { vary: 0.3, k: 0.95 });
  fl(0.05, 2.74, 0.05, 2.95, (f, l, x, y) => {
    if (kind === 2 && l > 1.72 && f < 2.0 && !snowAt(x, y, 0.9)) { const n = noise(f * 4, l * 4, 64); if (n > 0.52) { const t = noise(f * 30, l * 30, 6); return hex(t > 0.7 ? '#6f5138' : n > 0.62 ? '#86654a' : '#9a7a5c'); } }
    if (noise(f * 6 + 3, l * 6, 65) > 0.74 && !snowAt(x, y, 0.9)) return hex('#8f959b');
    return floor(f, l, x, y);
  });
  c.drive(floor);
  for (const l of [2.0, 2.7]) fl(1.72, 2.72, l, l + 0.016, paint('#f2c230'));
  c.gateF = 2.7; c.gaps = [[1.98, 2.72]];
  // nave
  const [f0, f1, l0, l1] = [0.3, 1.6, 0.25, 1.7];
  const H = 0.68;
  const wall = kind === 2 ? A.brick('#a9583f') : Y.cladding(['#aeb6be', '#7f93a8'][kind], { band: [0.52, 0.6], bandColor: col });
  const trim = m.mat(col);
  const white = A.white;
  A.block(f0, f1, l0, l1, 0, H, wall, { base: A.concrete('#9aa2aa'), baseH: 0.07, corners: kind === 2 ? null : trim, quoins: kind === 2 ? m.mat('#d8ccb4') : null });
  const doors = [[0.64, 0.5, 0.62], [1.26, 0.5, 0]];
  doors.forEach(([f, W, open]) => K.roller('l', l1, f, W, 0.5, ['#f0812c', '#5f7286', '#8d99a6'][kind], { open, stripes: true, frame: kind === 2 ? m.mat('#d8ccb4') : m.mat('#4a5568') }));
  for (const [f] of doors) { m.box(f - 0.04, f + 0.04, l1, l1 + 0.08, 0.585, 0.6, A.iron); if (lit) m.lamp([f, l1 + 0.12, 0.55], 1, 1.6); }
  if (kind === 2) {
    A.flatRoof(f0, f1, l0, l1, H, 0.1, wall, A.membrane('#898a86'), m.mat('#d8ccb4'));
    K.skylight(0.46, 0.84, 0.5, 1.4, H, 'l', 0.14); K.hvac(1.24, 0.6, H, 2); K.vent(1.2, 1.3, H, 1.2);
    K.tank(0.5 + 0.9, 1.5, H, 0.1, 0.16, '#5f8fae');
  } else if (kind === 1) { // bóveda de chapa
    const top = A.seam('#6f8499', 0.1); const n = 10; const mid = (f0 + f1) / 2; const half = (f1 - f0) / 2 + 0.07; const rise = 0.34;
    const p = (i) => { const t = -1 + (2 * i) / n; return [mid + t * half, H + 0.02 + (1 - t * t) * rise]; };
    m.group(() => { for (let i = 0; i < n; i++) { const [q, r] = [p(i), p(i + 1)]; m.poly([[q[0], l0 - 0.06, q[1]], [r[0], l0 - 0.06, r[1]], [r[0], l1 + 0.07, r[1]], [q[0], l1 + 0.07, q[1]]], top, [[l0, q[0]], [l0, r[0]], [l1, r[0]], [l1, q[0]]], [q[1] - r[1], 0, r[0] - q[0]]); m.poly([[q[0], l1 + 0.07, q[1]], [r[0], l1 + 0.07, r[1]], [r[0], l1 + 0.07, r[1] - 0.035], [q[0], l1 + 0.07, q[1] - 0.035]], trim, null, [0, 1, 0]); } });
    const pts = [[f0, l1, H - 0.02]]; for (let i = 0; i <= n; i++) { const [f, z] = p(i); if (f > f0 && f < f1) pts.push([f, l1, z - 0.01]); } pts.push([f1, l1, H - 0.02]); m.poly(pts, wall, pts.map((q) => [q[0], q[2]]), [0, 1, 0]);
    m.mass(f0 + 0.15, f1 - 0.15, l0, l1, H, H + rise * 0.7);
    for (const l of [0.6, 1.0, 1.4]) K.vent(mid, l, H + rise + 0.01, 1);
    K.sign('l', l1, mid, H + 0.02, 0.44, 0.15, 'LUZ', { bg: '#22406c', rim: '#f2c230', ink: '#ffe27a', glow: true });
  } else { // dos aguas con linterna de ventilación
    const top = A.seam('#c3cad1', 0.1); const mid = (f0 + f1) / 2;
    A.gable(f0, f1, l0, l1, H, 0.34, 'l', top, wall, { edge: trim, ridge: '#dfe4e8', e: 0.07, g: 0.07 });
    m.box(mid - 0.1, mid + 0.1, 0.5, 1.45, H + 0.24, H + 0.44, Y.cladding('#dfe4e8')); A.gable(mid - 0.1, mid + 0.1, 0.5, 1.45, H + 0.44, 0.07, 'l', top, white, { edge: trim, e: 0.04, g: 0.03, gutter: false });
    m.onWall('l', l1, () => { const r = 0.11; m.tube([mid, 0, H + 0.13], [mid, 0.02, H + 0.13], r, r, m.mat('#22406c'), 16); for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.283; m.tube([mid + Math.cos(t) * 0.055, 0.03, H + 0.13 + Math.sin(t) * 0.055], [mid + Math.cos(t) * 0.085, 0.03, H + 0.13 + Math.sin(t) * 0.085], 0.014, 0.011, m.mat('#ffe2b0', (q) => { if (lit) q.e = 5; }), 5); } m.tube([mid, 0.02, H + 0.13], [mid, 0.036, H + 0.13], 0.058, 0.058, m.mat('#ffe2b0', (q) => { if (Math.hypot(q.a, q.b) < 0.026) { q.r = ramp7('#22406c'); return; } if (lit) q.e = 5; }), 14); });
  }
  if (level > 2) { // placas en el faldón que mira a la calle
    if (kind === 2) A.solar([1.5, 0.36, H + 0.04], [0, 0.2, 0], [-0.24, 0, 0.12], 5); else if (kind === 0) A.solar([1.52, 0.42, H + 0.1], [0, 0.2, 0], [-0.34, 0, 0.19], 5); else for (let i = 0; i < 2; i++) { const z = (f) => H + 0.05 + (1 - ((f - 0.95) / 0.72) ** 2) * 0.34; const [a, b] = [1.5 - i * 0.2, 1.32 - i * 0.2]; A.solar([a, 0.42, z(a)], [0, 0.2, 0], [b - a, 0, z(b) - z(a)], 5); }
  }
  A.win('f', f1, 1.42, 0.26, 0.26, 0.2, { cols: 3, frame: m.mat('#4a5568'), sill: true });
  if (level < 2) { A.door('f', f1, 1.1, 0.02, 0.17, 0.42, { color: '#5f7286' }); A.win('f', f1, 0.56, 0.26, 0.5, 0.2, { cols: 4, frame: m.mat('#4a5568'), sill: true }); m.onWall('f', f1, () => A.awning(0.98, 1.22, 0.54, 0.14, [col, '#ffffff'], 0.05)); } else {
    // oficina de dos plantas
    const [a, b, d, e] = [1.6, 2.15, 0.25, 1.08];
    const tall = level > 2 && kind === 0; // solo la general sube a tres plantas
    const HO = tall ? 1.44 : 0.98;
    const w2 = kind === 2 ? A.brick('#b96a4c') : A.concrete(['#eceae2', '#d6dde4'][kind]);
    A.block(a, b, d, e, 0, HO, w2, { base: A.concrete('#9aa2aa'), baseH: 0.07, corners: kind === 2 ? null : white, quoins: kind === 2 ? m.mat('#d8ccb4') : null, band: [0.53] });
    for (const z of tall ? [0.5, 0.96] : [0.5]) m.box(a, b + 0.016, d, e + 0.016, z, z + 0.06, trim);
    A.door('f', b, 0.66, 0.02, 0.19, 0.42, { color: col, glass: true, frame: white });
    for (const l of [0.41, 0.92]) A.win('f', b, l, 0.18, 0.2, 0.24, { cols: 2, frame: white, curtain: null, blind: 0.3 });
    const desk = { frame: white, curtain: null, blind: 0.34 };
    for (const z of tall ? [0.64, 1.11] : [0.66]) for (const l of [0.41, 0.66, 0.92]) A.win('f', b, l, z, 0.18, 0.22, { cols: 2, ...desk });
    for (const z of tall ? [0.18, 0.64, 1.11] : [0.18, 0.66]) A.win('l', e, 1.88, z, 0.34, 0.23, { cols: 3, ...desk });
    A.flatRoof(a, b, d, e, HO, 0.07, w2, A.membrane('#92979c'), trim);
    if (level > 2 && kind === 1) { // torre de comunicaciones de celosía
      const [f, l, h] = [1.86, 0.62, 0.95]; const q = A.metal('#c8503f', 0.3); const w = A.metal('#e9edf1', 0.3); const r = (t) => 0.13 * (1 - t * 0.72);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i < 5; i++) { const [t, u] = [i / 5, (i + 1) / 5]; const k = i % 2 ? w : q; m.tube([f + x * r(t), l + y * r(t), HO + t * h], [f + x * r(u), l + y * r(u), HO + u * h], 0.011, 0.01, k, 4); m.tube([f + x * r(t), l + y * r(t), HO + t * h], [f - y * r(u), l + x * r(u), HO + u * h], 0.006, 0.006, k, 4); }
      for (const [z, d] of [[0.5, 0.1], [0.74, 0.075]]) { m.ball([f + 0.09, l + 0.06, HO + z], [0.03, d, d], m.mat('#eef2f4'), 8); }
      m.tube([f, l, HO + h], [f, l, HO + h + 0.2], 0.01, 0.006, w, 5); Y.beacon(f, l, HO + h + 0.18); K.hvac(1.76, 0.96, HO, 1, 'l', 0.8);
    } else if (level > 2 && kind === 2) { // depósito de pruebas y bombas
      K.tank(1.84, 0.52, HO, 0.15, 0.3, '#5f8fae'); K.duct([[1.84, 0.7], [1.84, 0.96], [2.06, 0.96]], HO); K.hvac(2.0, 0.84, HO, 1, 'l', 0.8);
    } else if (level > 2) { // plataforma del dron de inspección
      const [f, l, z] = [1.88, 0.58, HO + 0.12];
      for (const [x, y] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) m.tube([f + x, l + y, HO], [f + x, l + y, z], 0.012, 0.012, A.iron, 5);
      m.tube([f, l, z], [f, l, z + 0.025], 0.2, 0.2, m.mat(col), 18, true, m.mat('#46505f', (q) => { const r = Math.hypot(q.a, q.b); if (Math.abs(r - 0.165) < 0.011 || (Math.abs(q.a) < 0.07 && Math.abs(q.b) < 0.014) || (Math.abs(Math.abs(q.a) - 0.06) < 0.014 && Math.abs(q.b) < 0.08)) q.r = ramp7('#d6d2c6'); }));
      const k = m.mat('#eef2f4', null, { gloss: 0.5 });
      m.ball([f, l, z + 0.1], [0.05, 0.05, 0.028], k, 8); for (const [x, y] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]) { m.tube([f, l, z + 0.1], [f + x, l + y, z + 0.115], 0.008, 0.006, A.iron, 4); m.tube([f + x, l + y, z + 0.13], [f + x, l + y, z + 0.134], 0.05, 0.05, m.mat('#c3cbd3'), 10); } for (const s of [-0.04, 0.04]) m.tube([f - 0.05, l + s, z + 0.03], [f + 0.05, l + s, z + 0.03], 0.005, 0.005, A.iron, 4);
      A.antenna(1.7, 0.98, HO, 0.34);
    } else { K.hvac(1.84, 0.46, HO, 1); A.antenna(1.72, 0.94, HO, 0.34); A.dish(1.98, 0.9, HO); }
    m.onWall('f', b, () => A.awning(0.52, 0.8, 0.5, 0.14, [col, '#ffffff'], 0.05));
  }
  // patio de cada empresa
  [generalYard, powerYard, pipeYard][kind](c, level);
  // vehículos
  const V = [['van', '#f0812c'], ['pickup', '#eef2f7'], ['dropside', '#f2a52c']][kind];
  truck(2.05, 2.25, V[0], V[1]);
  if (level > 1) truck(2.0, 2.66, ['pickup', 'truck', 'tanker'][kind], ['#f0812c', '#eef2f7', '#4f8fc4'][kind], { scale: kind === 1 ? 0.9 : 1 });
  if (level > 2) { // cargadores de las furgonetas eléctricas
    for (const l of [2.02, 2.44]) { m.box(1.58, 1.66, l - 0.04, l + 0.04, 0, 0.26, m.mat('#eef2f4'), { f: m.mat('#3f9a63', (q) => { if (lit && q.b > 0.16) q.e = 5; }) }); }
  }
  maintenanceLot(c, kind, level);
  for (const q of [[[0.1, 0.08], [0.1, 2.92]], [[0.1, 2.92], [2.7, 2.92]], [[2.7, level > 1 && lot === 1 ? 1.25 : 1.6], [2.7, 2.92]]]) Y.yardFence(q[0], q[1]);
  Y.flood(0.2, 1.84, 1.05, 0.5, 0.6);
  Y.beacon(f1 - 0.1, l1 + 0.02, 0.62);
  c.door = [level > 1 ? 2.28 : 1.74, level > 1 ? 0.66 : 1.1];
  person(1.1, 2.1, { seed: 3, shirt: col, hat: '#f6c62c', vest: true }); person(1.72, 1.9, { seed: 7, shirt: '#3b6fb5', hat: '#f6c62c' });
  if (level > 1) person(2.4, 1.72, { seed: 12, shirt: '#f4f1e6', hat: '#eef2f7' });
  if (!c.quiet && kind === 0) smoke(0.44, 0.5, H + 0.5);
  return c.finish();
}

function generalYard({ K, Y, m, A }, level) {
  Y.rack(0.28, 1.86, 2.5, level > 1 ? 2 : 1);
  K.pallet(0.62, 2.7, (z) => { m.box(0.5, 0.74, 2.58, 2.82, z, z + 0.14, A.brick('#b9644a')); });
  if (level > 1) { K.pallet(0.98, 2.7, (z) => { for (let i = 0; i < 3; i++) K.sack(0.9 + i * 0.08, 2.64, z, '#cfd6dc'); K.sack(0.96, 2.76, z, '#cfd6dc'); K.sack(0.95, 2.7, z + 0.07, '#cfd6dc'); }); Y.forklift(0.86, 2.2); }
  for (const [f, l] of [[1.36, 2.84], [1.5, 2.84], [1.64, 2.84]]) K.cone(f, l);
  Y.drum(0.24, 2.72, '#3f7fd0'); Y.drum(0.36, 2.76, '#c8503f');
}
function powerYard({ K, Y, m, A, lit }, level) {
  Y.transformer(0.42, 2.06, 1.1); if (level > 1) Y.transformer(0.42, 2.5, 1.1);
  m.box(0.22, 0.66, 1.86, level > 1 ? 2.74 : 2.3, 0, 0.012, A.concrete('#d3d6d8'));
  Y.reel(0.92, 2.72, 0.13); Y.reel(1.24, 2.74, 0.1, '#c8503f', 0.12); if (level > 1) Y.reel(0.86, 2.36, 0.15, '#3f8f63');
  // poste con cruceta y aisladores
  const w = A.wood('#7a5638'); const [f, l] = [0.24, 2.84];
  m.tube([f, l, 0], [f, l, 1.1], 0.022, 0.016, w, 8); m.box(f - 0.02, f + 0.02, l - 0.24, l + 0.05, 0.98, 1.01, w); for (const d of [-0.22, -0.1, 0.03]) { m.tube([f, l + d, 1.01], [f, l + d, 1.05], 0.014, 0.01, m.mat('#8fd0c0', null, { gloss: 0.9 }), 6); }
  m.path([[f, l - 0.22, 1.05], [0.34, 2.5, 0.8], [0.42, 2.12, 0.46]], 0.005, A.iron, 3); m.path([[f, l - 0.1, 1.05], [0.36, 2.6, 0.84], [0.5, 2.1, 0.46]], 0.005, A.iron, 3);
  // farolas de repuesto tumbadas
  for (let i = 0; i < 3; i++) m.tube([1.0 + i * 0.05, 2.86, 0.02], [1.72 + i * 0.05, 2.86, 0.02], 0.014, 0.01, A.metal('#aab4be'), 5);
}
function pipeYard({ K, Y, m, A }, level) {
  Y.pipes(0.38, 2.36, 0.7, 3, 0.055, '#8fa8b8'); Y.pipes(0.84, 2.78, 0.5, 2, 0.06, '#c8623f', 'f');
  if (level > 1) { Y.pipes(0.86, 2.36, 0.5, 2, 0.09, '#b7bcbf'); Y.excavator(1.26, 2.72); } else Y.excavator(1.1, 2.3);
  for (const [f, l, k] of [[0.24, 1.84, '#3f7fd0'], [0.36, 1.84, '#3f7fd0'], [0.3, 1.94, '#f2a52c']]) Y.drum(f, l, k);
  // montón de arena
  m.ball([0.34, 2.82, 0], [0.16, 0.1, 0.13], m.mat('#d9bd84', (q) => { q.s = noise(q.f * 40, q.l * 40, 3) > 0.6 ? -0.5 : 0.1; }), 9, [0, 1.57]);
}

function maintenanceLot(c, kind, level) {
  const { m, A, K, Y, lot, fl, asphalt, paint, car, carColors, seed, free, look } = c;
  const z0 = level > 1 ? 2.22 : 1.74;
  const n = level > 1 ? 2.3 : 2.1;
  if (lot === 0) {
    for (const [f, l] of level > 1 ? [[2.44, 1.34]] : [[2.0, 0.4], [2.4, 0.5]]) K.pallet(f, l, (z) => m.box(f - 0.12, f + 0.12, l - 0.12, l + 0.12, z, z + 0.15, kind === 1 ? A.wood('#c79a62') : A.brick('#b9644a')));
    for (let i = 0; i < 3; i++) m.box(z0 + 0.14 + i * 0.07, z0 + 0.19 + i * 0.07, 0.3, 0.95, 0, 0.05, A.wood('#c79a62'));
    for (let i = 0; i < 2; i++) m.box(z0 + 0.17 + i * 0.07, z0 + 0.22 + i * 0.07, 0.3, 0.95, 0.05, 0.1, A.wood('#b98a5c'));
    K.cone(2.56, 0.2); K.cone(2.58, 1.06);
  } else if (lot === 1) {
    fl(z0 - 0.02, 2.74, 0.12, 1.5, asphalt);
    for (const l of [0.25, 0.65, 1.05, 1.45]) fl(z0 + 0.03, 2.66, l - 0.01, l + 0.01, paint('#f2f4f6'));
    car(2.35, 0.45, carColors[seed % 7]); car(2.35, 0.85, carColors[(seed + 3) % 7]);
  } else if (lot === 2) {
    m.box(z0 + 0.04, 2.64, 0.14, 1.5, 0, 0.03, m.mat('#d5d9da'), { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 60), Math.floor(q.b * 60), 3) - 0.5) * 1.5; }) });
    A.hedge(2.54, 2.62, 0.16, 1.48, 0.16); A.tree(n + 0.08, 0.36, 0.95, 'round'); A.tree(n + 0.06, 1.24, 0.8, 'tall'); A.flowers(z0 + 0.1, 2.48, 0.62, 1.0, ['#f2a93a', '#ffffff', '#f0506a'], 90);
  } else {
    Y.container(n + 0.06, 0.7, 0, ['#3f6fae', '#3f8f63', '#c8503f'][kind], 'l', 0.8); if (level < 2) Y.container(n + 0.06, 0.66, 0.31, ['#f0812c', '#f2c230', '#8d99a6'][kind], 'l', 0.7);
    K.skip(n + 0.04, 1.34, '#3f7f56', 'l');
  }
  if (look.snow > 0.3) { m.ball([1.5, 2.8, 0], [0.12, 0.09, 0.1], m.mat('#eaf2fa', null, { snow: 0 }), 8, [0, 1.57]); }
  if (free(2.86, 0.14)) K.streetLamp(2.66, 0.08, 1, [0.1, 1]);
}

// ---------------------------------------------------------------------------
// DISTRIBUCIÓN: nave f 0,3–2,55 con los muelles a la calle; oficinas al costado; patio de camiones delante.
// ---------------------------------------------------------------------------

export function renderLogistics(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderLogistics({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 5, top: [22, 24, 34][level - 1], walk: 0.28 });
  const K = (c.K = createShopKit(c));
  const Y = (c.Y = createYardKit(c));
  const { m, A, lot, fl, tiles, paint, person, truck, car, lit, seed, night, free, smoke } = c;
  const accent = o.accent || '#2563eb';
  const [F0, F1, L0] = [0.3, 2.55, 0.3];
  const L1 = level > 1 ? 3.6 : 3.2;
  const docks = level > 1 ? 8 : 4;
  const H = [0.84, 0.92, 0.98][level - 1];
  // suelos
  fl(0.05, 4.72, 0.05, 4.95, c.asphalt);
  fl(F0 - 0.1, F1 + 0.1, L0 - 0.1, L1 + 1.26, tiles('#b9bec3', 0.4, 0.4, { vary: 0.3, k: 0.9 }));
  c.drive();
  const white = paint('#f2f4f6');
  for (let l = L0 + 0.1; l < L1; l += 0.4) fl(3.35, 4.3, l, l + 0.018, white);
  for (let i = 0; L1 + 0.15 + i * 0.32 < 4.6; i++) fl(3.0, 3.55, L1 + 0.15 + i * 0.32, L1 + 0.166 + i * 0.32, white);
  for (const l of [1.3, 1.9]) { fl(4.5, 4.86, l - 0.012, l + 0.012, paint('#f2c230')); }
  // nave
  const acc = m.mat(accent, null, { gloss: 0.2 });
  const wall = Y.cladding(['#dfe5ea', '#eef0f0', '#eaf1ee'][kind], { band: [H - 0.2, H - 0.06], bandColor: accent, rib: kind === 2 ? 0.14 : 0.055 });
  A.block(F0, F1, L0, L1, 0, H, wall, { base: A.concrete('#9aa2aa'), baseH: 0.09, corners: m.mat('#f4f6f7') });
  const doorL = (i) => L0 + 0.25 + (i + 0.5) * ((L1 - L0 - 0.5) / docks);
  const dw = level > 1 ? 0.27 : 0.34;
  const busy = new Set(level > 2 ? [1, 4] : level > 1 ? [0, 2, 3, 5] : [0, 2]);
  const dark = m.mat('#2f3540');
  for (let i = 0; i < docks; i++) {
    const l = doorL(i);
    K.roller('f', F1, l, dw, 0.4, accent, { z: 0.1, open: !busy.has(i) && i % 3 === 1 ? 0.6 : 0, frame: dark });
    m.box(F1, F1 + 0.07, l - dw / 2 - 0.035, l - dw / 2, 0.08, 0.52, dark); m.box(F1, F1 + 0.07, l + dw / 2, l + dw / 2 + 0.035, 0.08, 0.52, dark); m.box(F1, F1 + 0.07, l - dw / 2 - 0.035, l + dw / 2 + 0.035, 0.5, 0.55, dark);
    for (const s of [-1, 1]) m.box(F1, F1 + 0.05, l + s * dw * 0.34 - 0.022, l + s * dw * 0.34 + 0.022, 0.02, 0.1, m.mat('#f2c230'));
    K.sign('f', F1 + 0.0, l, 0.575, 0.1, 0.08, 'ABCDEFGI'[i], { bg: accent, rim: '#ffffff', ink: '#ffffff', glow: true, d: 0.02 });
    if (lit) { m.box(F1 + 0.03, F1 + 0.07, l + dw / 2 + 0.04, l + dw / 2 + 0.06, 0.4, 0.44, m.mat(i % 2 ? '#3f9a55' : '#e5462f', (q) => { q.e = 6; })); m.lamp([F1 + 0.18, l, 0.5], 0.85, 1.4); }
  }
  m.box(F1, F1 + 0.3, L0 + 0.14, L1 - 0.1, H - 0.27, H - 0.235, m.mat('#4a5568'), { f: acc }); // visera corrida
  m.mass(F1, F1 + 0.28, L0 + 0.2, L1 - 0.15, H - 0.26, H - 0.24);
  const top = A.membrane('#969ba0');
  const gray = A.metal('#8b96a3', 0.2);
  if (kind !== 1 || level > 2) A.flatRoof(F0, F1, L0, L1, H, 0.06, wall, top, m.mat('#f4f6f7'));
  if (level > 2) highBay(c, { F0, F1, L0, L1, H, accent, kind }); else if (kind === 1) {
    vaultRoof(c, { F0, F1, L0, L1, H, accent, wall, gray, acc });
  } else {
    const n = level > 1 ? 4 : 3;
    for (let i = 0; i < n; i++) { const l = L0 + 0.5 + (i * (L1 - L0 - 1)) / (n - 1); K.skylight(1.36, 2.3, l - 0.14, l + 0.14, H, 'f', 0.12); }
    if (kind === 2) for (let i = 0; i < 4; i++) K.hvac(0.66, L0 + 0.5 + i * 0.66, H, 3, 'f', 1.25); else { K.hvac(0.62, L0 + 1.0, H, 3); K.hvac(0.62, L1 - 0.6, H, 3); K.duct([[0.62, L0 + 1.4], [0.62, L1 - 1.0]], H); K.hut(0.44, 0.8, L0 + 0.16, L0 + 0.52, H, 0.28, wall, gray); }
    for (const l of [0.7, 1, 1.3]) K.vent(1.08, l, H, 1.1);
  }
  office(c, { L1, accent, name: ['CARGA', 'ENVIOS', 'FRIO'][kind] });
  // camiones en los muelles
  for (const i of busy) {
    if (kind === 1 && i % 2 === 1) truck(F1 + 0.36, doorL(i), 'van', '#eef2f7', { scale: 0.92 });
    else truck(F1 + 0.54, doorL(i), 'truck', accent);
  }
  // patio
  const cols = ['#d9622f', '#2f6fc4', '#c8403a', '#2f8f86', kind ? '#d9a441' : '#8a94a3'];
  const box = (f, l, z, i, along) => Y.container(f, l, z, cols[(i + seed) % 5], along);
  if (kind !== 1) { if (level > 1 || lot === 0) { box(0.62, L1 + 0.36 + (level > 1 ? 0 : 0.2), 0, 0); box(0.62, L1 + 0.36 + (level > 1 ? 0 : 0.2), 0.31, 2); box(0.62, 4.5, 0, 1); box(1.26, 4.5 + 0, 0, 3); if (level > 1) { box(0.62, 4.5, 0.31, 4); } } } else { // cinta de clasificación
    const steel = A.metal('#8d99a6', 0.4);
    const belt = (a, b, d, e, z) => { m.box(a, b, d, e, z, z + 0.03, m.mat('#3b4252', (q) => { q.s = fr((b - a > e - d ? q.f : q.l) / 0.045) < 0.25 ? 0.9 : 0; })); const n = Math.round(Math.max(b - a, e - d) / 0.4); for (let i = 0; i <= n; i++) { const [f, l] = b - a > e - d ? [a + ((b - a) * i) / n, (d + e) / 2] : [(a + b) / 2, d + ((e - d) * i) / n]; for (const s of [-0.05, 0.05]) m.tube([f + (b - a > e - d ? 0 : s), l + (b - a > e - d ? s : 0), 0], [f + (b - a > e - d ? 0 : s), l + (b - a > e - d ? s : 0), z], 0.008, 0.008, steel, 4); } };
    belt(0.4, 1.3, L1 + 0.3, L1 + 0.44, 0.2); belt(0.4, 0.54, L1 + 0.44, 4.72, 0.2);
    for (let i = 0; i < 9; i++) { const t = i / 9; const [f, l] = t < 0.5 ? [1.2 - t * 1.5, L1 + 0.37] : [0.47, L1 + 0.5 + (t - 0.5) * 1.5]; K.carton(f, l, 0.23, 0.09, 0.09, 0.06 + (i % 3) * 0.02, ['#c79458', '#d9b27c', '#f0812c'][i % 3]); }
    if (level > 1) { A.shed(0.34, 1.34, L1 + 0.16, L1 + 0.62, 0.66, 0.08, 'l', A.seam('#c3cad1', 0.1), { edge: acc }); for (const f of [0.38, 1.3]) m.tube([f, L1 + 0.58, 0], [f, L1 + 0.58, 0.58], 0.011, 0.011, steel, 5); }
    Y.rack(0.9, 4.1, 4.74, 2);
  }
  if (kind === 0) { // grúa pórtico sobre los contenedores
    const y = m.mat('#f2b32c', (q) => { q.s = 0; }, { gloss: 0.3 });
    const [a, b, f, h] = [L1 + 0.14, 4.84, 0.94, 0.98];
    for (const l of [a, b]) { for (const d of [-0.2, 0.2]) { m.tube([f + d, l, 0.06], [f + d * 0.3, l, h], 0.02, 0.018, y, 5); m.tube([f + d, l - 0.02, 0.035], [f + d, l + 0.02, 0.035], 0.035, 0.035, m.mat('#2b303c'), 8); } m.box(f - 0.24, f + 0.24, l - 0.02, l + 0.02, 0.05, 0.09, y); }
    for (const d of [-0.06, 0.06]) m.box(f + d - 0.018, f + d + 0.018, a - 0.12, b + 0.06, h, h + 0.08, y);
    const t = a + (b - a) * 0.42; m.box(f - 0.1, f + 0.1, t - 0.1, t + 0.1, h + 0.08, h + 0.17, m.mat('#3b4658')); for (const s of [-0.05, 0.05]) m.tube([f, t + s, h + 0.05], [f, t + s, 0.76], 0.004, 0.004, A.iron, 3); m.box(f - 0.2, f + 0.2, t - 0.07, t + 0.07, 0.72, 0.76, y);
  }
  if (kind === 2) for (let i = 0; i < 2; i++) { const [f, l] = [1.22, L1 + 0.32 + i * 0.38]; m.tube([f, l, 0.06], [f, l, 1.12], 0.16, 0.16, m.mat('#cfd8dc', (q) => { if (q.b > 0.72 && q.b < 0.82) q.r = acc.r; }, { gloss: 0.5 }), 16); m.ball([f, l, 1.12], [0.16, 0.16, 0.08], m.mat('#cfd8dc', null, { gloss: 0.5 }), 12, [0, 1.57]); for (const t of [0.7, 2.3, 3.9, 5.4]) m.tube([f + Math.cos(t) * 0.13, l + Math.sin(t) * 0.13, 0], [f + Math.cos(t) * 0.13, l + Math.sin(t) * 0.13, 0.08], 0.01, 0.01, A.iron, 4); if (!c.quiet && i === 0) smoke(f, l, 1.26); } else if (kind === 0 && level > 1) Y.rack(1.28, L1 + 0.2, 4.2, 2);
  K.skip(2.72, 4.74, '#3f7f56', 'f');
  for (const [f, l, k] of [[2.9, 0.16, '#3f7fd0'], [3.02, 0.16, '#3f7fd0'], [3.14, 0.16, '#c8503f']]) Y.drum(f, l, k);
  for (const [f, l] of [[2.84, 0.5], ...(level > 1 ? [] : [[2.86, 3.0]])]) K.pallet(f, l, (z) => { K.carton(f - 0.06, l - 0.06, z, 0.12, 0.12, 0.1); K.carton(f + 0.07, l + 0.05, z, 0.12, 0.13, 0.1, '#b98a54'); K.carton(f, l, z + 0.1, 0.13, 0.13, 0.1); });
  if (!c.quiet) Y.forklift(3.0, L1 - 0.24 - (level > 1 ? 0 : 0.5));
  // coches del personal
  for (let l = L1 + 0.31, i = 0; l < 4.25; l += 0.32, i++) if (hash01(seed, i, 68) < (night ? 0.3 : 0.8)) car(3.28, l, c.carColors[Math.floor(hash01(seed, i, 69) * 7)]);
  if (kind === 1) { truck(3.95, 2.7, 'van', '#f0812c', { scale: 0.92 }); truck(3.95, 3.05, 'van', '#eef2f7', { scale: 0.92 }); }
  if (level > 2) for (const l of [3.3, 3.62]) m.box(3.38, 3.45, l - 0.035, l + 0.035, 0, 0.3, m.mat('#eef2f4'), { f: m.mat('#3f9a63', (q) => { if (lit && q.b > 0.18) q.e = 5; }) });
  logisticsLot(c, { kind, level, accent, box });
  // garita, barreras, valla y focos
  const [gf, gl] = [4.34, 2.42];
  A.block(gf - 0.15, gf + 0.15, gl - 0.15, gl + 0.15, 0, 0.44, A.concrete('#e6e9ea'), { base: acc, baseH: 0.12 });
  A.win('f', gf + 0.15, gl, 0.16, 0.2, 0.2, { cols: 2, trim: 0.012, lit: true }); A.win('l', gl + 0.15, gf, 0.16, 0.2, 0.2, { cols: 2, trim: 0.012, lit: true });
  m.box(gf - 0.2, gf + 0.2, gl - 0.2, gl + 0.2, 0.44, 0.48, acc);
  const bar = m.mat('#ffffff', (q) => { if (fr(q.b / 0.14) < 0.5) q.r = ramp7('#d9362c'); });
  for (const [a, b] of [[1.02, 2.18], [3.87, 4.84]]) { m.box(4.52, 4.6, a - 0.05, a + 0.03, 0, 0.2, m.mat('#f2c230')); if (o.closed) m.tube([4.56, a, 0.17], [4.56, b, 0.17], 0.012, 0.012, bar, 5); else m.tube([4.56, a, 0.17], [4.56, a + 0.16, 0.9], 0.012, 0.012, bar, 5); }
  c.gateF = 4.62; c.gaps = [[1.0, 2.2], [3.85, 4.88]];
  for (const [p, q] of [[[0.1, 0.08], [4.62, 0.08]], [[0.1, 0.08], [0.1, 4.92]], [[0.1, 4.92], [4.62, 4.92]], [[4.62, 0.08], [4.62, 4.92]]]) Y.yardFence(p, q);
  Y.flood(4.46, 0.9, 1.3, -0.8, 0.4); Y.flood(4.46, 3.74, 1.3, -0.8, -0.2); Y.flood(0.2, 4.78, 1.2, 0.5, -0.4);
  c.door = [2.7, L1 + 0.65];
  const vest = { vest: true, hat: '#2f4a7a' };
  person(2.8, 2.0 + (level > 1 ? 0.1 : 0), { seed: 3, shirt: '#f0812c', ...vest }); person(3.6, 0.6, { seed: 5, shirt: '#2f6fd0', ...vest }); person(4.0, 2.2, { seed: 9, shirt: '#f0812c', ...vest }); person(1.6, L1 + 0.1 + 1.2, { seed: 13, shirt: '#2f6fd0', ...vest });
  return c.finish();
}

/** Oficinas de dos plantas pegadas a la nave. */
function office({ m, A, K, lit }, { L1, accent, name }) {
  const [a, b, d, e] = [1.55, 2.5, L1 + 0.12, L1 + 1.12];
  const H = 0.94;
  const white = A.concrete('#f0f1ef');
  const acc = m.mat(accent, null, { gloss: 0.2 });
  const frame = A.metal('#4a5568', 0.2);
  A.block(a, b, d, e, 0, H, white, { base: A.stone('#8f98a3', 0.05), baseH: 0.06 });
  K.shopfront('f', b, (d + e) / 2, 0.56, e - d - 0.14, 0.28, { goods: 'office', frame, cols: 5, thin: 0.01, back: '#d8dfe4' });
  K.shopfront('l', e, (a + b) / 2, 0.56, b - a - 0.14, 0.28, { goods: 'office', frame, cols: 5, thin: 0.01, back: '#d8dfe4' });
  K.shopfront('l', e, (a + b) / 2, 0.12, b - a - 0.14, 0.28, { goods: 'office', frame, cols: 5, thin: 0.01, back: '#d8dfe4' });
  K.shopfront('f', b, d + 0.24, 0.1, 0.3, 0.32, { goods: 'office', frame, cols: 2, thin: 0.01, back: '#d8dfe4' });
  const mid = (d + e) / 2 + 0.1;
  A.door('f', b, mid, 0.02, 0.24, 0.42, { color: '#4a5568', glass: true, frame, lamp: false });
  m.box(b, b + 0.24, mid - 0.26, mid + 0.26, 0.47, 0.51, acc);
  for (const s of [-0.22, 0.22]) m.tube([b + 0.2, mid + s, 0], [b + 0.2, mid + s, 0.47], 0.01, 0.01, frame, 5);
  if (lit) m.lamp([b + 0.14, mid, 0.34], 1, 1.5);
  m.box(a, b + 0.015, d, e + 0.015, 0.455, 0.51, acc);
  A.flatRoof(a, b, d, e, H, 0.07, white, A.membrane('#9ba0a5'), acc);
  K.hvac(a + 0.3, d + 0.3, H, 2); A.antenna(a + 0.2, e - 0.2, H, 0.36);
  K.sign('f', b - 0.04, (d + e) / 2, H + 0.05, name.length * 0.13 + 0.06, 0.17, name, { bg: accent, rim: '#ffffff', ink: '#ffffff', glow: true, d: 0.03 });
  A.pot(b + 0.08, mid + 0.34, 1.1, '#3a4656', null); A.pot(b + 0.08, mid - 0.34, 1.1, '#3a4656', null);
}

/** Mensajería: tres bóvedas de chapa a lo ancho, con la caja gigante de la marca encima. */
function vaultRoof(c, { F0, F1, L0, L1, H, accent, wall, gray, acc }) {
  const { m, A, K, lit } = c;
  const n = 3; const W = (L1 - L0) / n; const seam = A.seam('#aab4bd', 0.12);
  for (let i = 0; i < n; i++) {
    const [a, b] = [L0 + i * W, L0 + (i + 1) * W]; const mid = (a + b) / 2; const k = 10; const rise = 0.34;
    const p = (j) => { const t = -1 + (2 * j) / k; return [mid + (t * (W + 0.02)) / 2, H + (1 - t * t) * rise]; };
    m.group(() => { for (let j = 0; j < k; j++) { const [q, r] = [p(j), p(j + 1)]; m.poly([[F0 - 0.04, q[0], q[1]], [F1 + 0.07, q[0], q[1]], [F1 + 0.07, r[0], r[1]], [F0 - 0.04, r[0], r[1]]], seam, [[F0, q[0]], [F1, q[0]], [F1, r[0]], [F0, r[0]]], [0, q[1] - r[1], r[0] - q[0]]); m.poly([[F1 + 0.07, q[0], q[1]], [F1 + 0.07, r[0], r[1]], [F1 + 0.07, r[0], r[1] - 0.05], [F1 + 0.07, q[0], q[1] - 0.05]], acc, null, [1, 0, 0]); } });
    const pts = [[F1, a, H - 0.02]]; for (let j = 0; j <= k; j++) pts.push([F1, p(j)[0], p(j)[1] - 0.01]); pts.push([F1, b, H - 0.02]); m.poly(pts, wall, pts.map((q) => [q[1], q[2] - 0.4]), [1, 0, 0]);
    m.mass(F0, F1, a + 0.12, b - 0.12, H, H + rise * 0.7);
    A.win('f', F1, mid, H + 0.03, 0.4, 0.17, { cols: 4, rows: 1, trim: 0.012, sill: false, spill: false, frame: gray });
    K.skylight(F0 + (F1 - F0) * 0.18, F0 + (F1 - F0) * 0.78, mid - 0.11, mid + 0.11, H + rise - 0.02, 'f', 0.05);
  }
  { const [f, l, z] = [F1 - 0.5, L1 - 0.5, H + 0.28]; // la caja gigante del tejado
    m.tube([f, l, H + 0.1], [f, l, z + 0.06], 0.05, 0.05, gray, 8);
    for (const d of [-0.12, 0.12]) m.box(f - 0.18, f + 0.18, l + d - 0.02, l + d + 0.02, H + 0.14, z + 0.06, gray); m.box(f - 0.16, f + 0.16, l - 0.18, l + 0.18, z + 0.06, z + 0.34, m.mat('#c98d4c', (q) => { const mid2 = q.nx > 0.5 || q.nz > 0.5 ? l : f; const x = (q.nz > 0.5 ? q.l : q.a) - mid2; if (Math.abs(x) < 0.03) { q.r = ramp7('#e6c88f'); q.s = 0.2; } else if (q.nz < 0.5 && x > 0.05 && x < 0.14 && q.b > z + 0.1 && q.b < z + 0.2) { q.r = ramp7(Math.abs(q.b - z - 0.15) < 0.012 ? '#4a5568' : '#f4f1e6'); } if (lit) q.e = 2.8; }));
    if (lit) m.lamp([f + 0.3, l + 0.3, z + 0.2], 0.8, 1.4); }
}

/** Nivel 3: almacén automático de estanterías altas, acristalado, con cubierta solar. */
function highBay(c, { F0, F1, L0, L1, H, accent, kind }) {
  const { m, A, K, Y, lit } = c;
  const [f0, f1, l0, l1] = [F0 + 0.1, F1 - 0.62, L0 + 0.1, L1 - 0.1];
  const Z = H + [0.56, 0.4, 0.72][kind];
  const gray = A.metal('#8b96a3', 0.2);
  const acc = m.mat(accent, null, { gloss: 0.2 });
  const wall = Y.cladding('#eef1f2', { band: [Z - 0.12, Z - 0.02], bandColor: accent });
  if (kind === 2) { // cámara de frío: bloque ciego aislado, con su copo y los condensadores en fila
    A.block(f0, f1, l0, l1, H, Z, Y.cladding('#e3eaed', { band: [H + 0.04, H + 0.12], bandColor: accent }), { corners: acc });
    A.flatRoof(f0, f1, l0, l1, Z, 0.05, wall, A.membrane('#969ba0'), acc);
    const ice = m.mat('#2f8fd0', (q) => { if (lit) q.e = 4; }, { snow: 0 });
    for (const [s, w, x] of [['f', f1, (l0 + l1) / 2], ['l', l1, (f0 + f1) / 2]]) m.onWall(s, w, () => { // copo de seis brazos
      const z = H + 0.42; const at = (a, r) => [x + Math.cos(a) * r, 0.014, z + Math.sin(a) * r];
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; m.tube([x, 0.014, z], at(a, 0.2), 0.016, 0.016, ice, 4); for (const d of [-0.42, 0.42]) m.tube(at(a, 0.11), at(a + d, 0.19), 0.012, 0.012, ice, 4); }
    });
    for (let i = 0; i < 3; i++) for (const f of [f0 + 0.38, f0 + 1.1]) K.hvac(f, l0 + 0.5 + i * ((l1 - l0 - 1) / 2), Z, 2, 'f', 1.2);
    for (const l of [l0 + 0.3, l0 + 0.42, l0 + 0.54]) { m.tube([f1 + 0.04, l, H + 0.04], [f1 + 0.04, l, Z + 0.1], 0.022, 0.022, gray, 6); m.tube([f1 + 0.04, l, Z + 0.1], [f1 - 0.3, l, Z + 0.1], 0.022, 0.022, gray, 6); }
    for (let i = 0; i < 4; i++) K.skylight(f1 + 0.14, F1 - 0.1, L0 + 0.44 + i * 0.78, L0 + 0.8 + i * 0.78, H, 'f', 0.1);
    if (lit) m.lamp([f1 + 0.15, (l0 + l1) / 2, H + 0.4], 1, 1.6);
    return;
  }
  const stock = m.mat('#c79458', (q) => {
    const [x, y] = [fr(q.a / 0.13), fr((q.b - H) / 0.15)];
    if (x < 0.08 || y < 0.12) { q.r = ramp7('#e0622c'); q.s = 0.2; if (lit) q.e = 3; return; }
    const r = hash(Math.floor(q.a / 0.13), Math.floor((q.b - H) / 0.15), 71);
    if (r < 0.16 || y > 0.55 + r * 0.45) { q.r = ramp7('#3b4658'); q.s = -0.6; if (lit) { q.r = K.GLOW; q.e = 3.6; } return; }
    q.r = ramp7(['#c79458', '#d9b27c', '#5f8fc4', '#b98a54', '#6fae86'][Math.floor(r * 60) % 5]); if (lit) q.e = 3.8; else if (fr((q.a + q.b) * 1.1) < 0.1) { q.r = ramp7('#dff0fa'); q.t = 5; }
  }, { pane: 1, snow: 0 });
  A.block(f0, f1, l0, l1, H, Z, wall, { corners: acc });
  for (const [s, w, a, b] of [['f', f1, l0, l1], ['l', l1, f0, f1]]) m.onWall(s, w, () => { m.box(a + 0.07, b - 0.07, 0, 0.006, H + 0.06, Z - 0.16, stock, {}); const n = Math.round((b - a - 0.14) / 0.39); for (let i = 0; i <= n; i++) { const x = a + 0.07 + ((b - a - 0.14) * i) / n; m.box(x - 0.01, x + 0.01, 0, 0.022, H + 0.04, Z - 0.14, m.mat('#f4f6f7')); } });
  if (kind === 1) vaultRoof(c, { F0: f0, F1: f1, L0: l0, L1: l1, H: Z, accent, wall, gray, acc }); else A.flatRoof(f0, f1, l0, l1, Z, 0.05, wall, A.membrane('#969ba0'), acc);
  if (kind === 0) for (let i = 0; i < 4; i++) { const f = f0 + 0.42 + i * 0.3; A.solar([f, l0 + 0.16, Z + 0.03], [0, 0.24, 0], [-0.2, 0, 0.1], Math.floor((l1 - l0 - 0.9) / 0.254)); }
  if (kind === 0) K.hvac(f0 + 0.5, l1 - 0.36, Z, 2, 'f', 1.1); if (kind === 0) K.hut(f0 + 0.9, f0 + 1.24, l1 - 0.56, l1 - 0.16, Z, 0.24, wall, A.metal('#8b96a3', 0.2));
  for (let i = 0; i < 4; i++) K.skylight(f1 + 0.14, F1 - 0.1, L0 + 0.44 + i * 0.78, L0 + 0.8 + i * 0.78, H, 'f', 0.1);
  if (lit) { m.lamp([f1 + 0.15, (l0 + l1) / 2, H + 0.25], 1.6, 1.4); m.lamp([(f0 + f1) / 2, l1 + 0.15, H + 0.25], 1.2, 1.4); }
}

function logisticsLot(c, { kind, level, accent, box }) {
  const { m, A, K, Y, lot, truck, car, carColors, seed } = c;
  const bed = (f0, f1, l0, l1) => m.box(f0, f1, l0, l1, 0, 0.04, m.mat('#d5d9da'), { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 60), Math.floor(q.b * 60), 3) - 0.5) * 1.5; }) });
  if (lot === 0) { // contenedores apilados junto a la valla
    box(3.9, 0.3, 0, 1); box(3.9, 0.3, 0.31, 3); box(3.24, 0.36 + 0.02, 0, 4); if (level > 1) { box(3.9, 0.64, 0, 2); }
  } else if (lot === 1) { // remolques en espera
    for (const [l, k] of [[0.42, '#eef2f4'], [0.82, '#dfe6ea']]) { const q = m.mat(k, (p) => { if (p.b > 0.34 && p.b < 0.42) p.r = ramp7(accent); p.s = fr(p.a / 0.1) < 0.08 ? -0.5 : 0; }); m.box(3.44, 4.2, l - 0.16, l + 0.16, 0.1, 0.52, q, { top: m.mat('#f4f6f7') }); m.box(3.46, 4.18, l - 0.12, l + 0.12, 0.07, 0.1, m.mat('#3b4252')); for (const f of [3.56, 3.7]) for (const s of [-0.14, 0.1]) m.tube([f, l + s, 0.05], [f, l + s + 0.04, 0.05], 0.05, 0.05, m.mat('#2b303c'), 10, true, m.mat('#aab4be')); for (const s of [-0.1, 0.1]) m.tube([4.04, l + s, 0], [4.04, l + s, 0.1], 0.01, 0.01, A.iron, 4); }
  } else if (lot === 2) {
    if (kind !== 1) { for (let i = 0; i < 3; i++) car(4.24, 2.75 + i * 0.32, carColors[Math.floor(hash01(seed, i, 70) * 7)]); }
    bed(4.3, 4.54, 0.2, 0.84); A.tree(4.42, 0.5, 0.95, 'round');
  } else { // zona verde
    bed(3.3, 4.54, 0.16, 0.86); A.tree(3.6, 0.46, 1.1, 'round'); A.tree(4.24, 0.5, 1.15, 'pine'); A.tree(3.94, 0.66, 0.8, 'blossom'); A.hedge(4.44, 4.52, 0.2, 0.84, 0.14);
    c.clear(4.44, 4.52, 2.66, 3.66, (a, b, d, e) => A.hedge(a, b, d, e, 0.14)); A.flowers(3.4, 4.3, 0.74, 0.84, ['#f0506a', '#ffd23f', '#ffffff'], 90);
  }
  if (lot !== 3) c.clear(4.46, 4.54, 2.7, 3.64, (a, b, d, e) => K.planter(a, b, d, e, 0.06, m.mat('#8f9aa6')));
}
