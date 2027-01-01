/**
 * COMPLEJO AGROINDUSTRIAL (5×5)
 *   molino de grano: fábrica de harina de ladrillo claro, batería de silos con galería y torre elevadora
 *   lácteos: nave blanca con manchas de vaca, depósitos de acero, botella gigante y torre de secado
 *   empacadora: almacén rojo de tejado quebrado con una naranja en lo alto, cinta de fruta, invernadero y frutales
 * Sin plazas de aparcamiento; los camiones entran por l 2,6 (parking-plan.js).
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { createCropKit } from './crop-kit.js';
import { shrink } from './wreck-art.js';

export const AGRO_LOT_DESIGNS = ['Patio de grava', 'Báscula y camiones', 'Pacas de heno', 'Huerto'];

const { PI, cos, sin, abs, max, min, floor, hypot } = Math;
const fr = (v) => v - floor(v);

export function renderAgro(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderAgro({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 5, top: [[30, 32, 36], [18, 20, 34], [22, 26, 30]][kind][level - 1], walk: 0.28 });
  const C = (c.C = createCropKit(c));
  const { m, A, K, Y, P, lot, fl, tiles, person, truck, seed } = c;
  const fine = (f, l, x, y) => { if (c.snowAt(x, y, 0.8)) return [244, 248, 252, 255]; const rut = Math.min(abs(abs(l - 2.44) - 0.12), abs(abs(l - 2.86) - 0.12)) < 0.03 && f > 1.9; const n = hash(x, y, 14); const k = noise(f * 6, l * 6, 9); return rut ? [184, 165, 133, 255] : n < 0.05 ? [184, 165, 133, 255] : n > 0.96 ? [226, 214, 188, 255] : k > 0.62 ? [199, 182, 151, 255] : [212, 197, 169, 255]; };
  const yard = [fine, tiles('#c6ced4', 0.4, 0.4, { vary: 0.3, k: 0.9 }), C.dirt][kind];
  fl(0.05, 4.72, 0.05, 4.95, (f, l, x, y) => (kind !== 1 && (f < 0.24 || l < 0.2 || l > 4.8) && noise(f * 6, l * 6, 3) > 0.35 ? null : yard(f, l, x, y)));
  fl(2.9, 4.72, 2.1, 3.1, kind === 1 ? c.asphalt : yard);
  c.drive(kind === 1 ? c.asphalt : undefined);

  [grainMill, dairy, packer][kind](c, level);

  // rincón de la parcela: f 3,5–4,6; l 0,2–1,9
  if (lot === 0) {
    fl(3.5, 4.6, 0.2, 1.86, c.gravel); for (const [f, l, k] of [[3.86, 0.5, '#d9c7a0'], [4.24, 0.9, '#aab0b4']]) P.heapOf(f, l, 0.28, 0.26, 0.2, k, 40); Y.excavator(4.2, 1.5); K.cone(3.7, 1.3); K.cone(3.7, 1.5);
  } else if (lot === 1) {
    fl(3.5, 4.6, 0.2, 1.9, c.asphalt); m.box(3.66, 4.36, 0.4, 0.84, 0, 0.03, A.metal('#8d99a6', 0.3), { top: m.mat('#8d99a6', (q) => { q.s = fr(q.a / 0.06) < 0.3 || abs(q.b - 0.62) < 0.02 ? -0.8 : 0.1; }) });
    truck(4.0, 0.62, 'truck', ['#3f8f63', '#2f6fd0', '#f0812c'][kind], { scale: 0.9 }); truck(4.0, 1.4, kind === 1 ? 'tanker' : 'grain', ['#d9402f', '#eef2f7', '#3f8f63'][kind], { scale: 0.9 });
    A.block(4.42, 4.6, 0.9, 1.16, 0, 0.4, A.boards('#eef2f4'), { base: m.mat('#5b6675'), baseH: 0.06 }); A.win('f', 4.6, 1.03, 0.16, 0.16, 0.16, { lit: true, trim: 0.01 }); m.box(4.38, 4.64, 0.86, 1.2, 0.4, 0.43, A.metal('#3f8f63'));
  } else if (lot === 2) {
    fl(3.5, 4.6, 0.2, 1.9, (f, l, x, y) => c.lawnAt(f, l, x, y));
    for (const [f, l, z] of [[3.8, 0.4, 0], [3.8, 0.66, 0], [3.8, 0.92, 0], [3.8, 0.53, 0.21], [3.8, 0.79, 0.21]]) C.bale(f, l, z, true); for (const [f, l, a] of [[4.3, 0.6, 'f'], [4.2, 1.5, 'l'], [3.8, 1.56, 'f']]) C.bale(f, l, 0, true, a); C.bale(4.34, 1.1); C.bale(4.34, 1.28); C.bale(4.34, 1.19, 0.13);
  } else {
    C.field(3.5, 4.5, 0.24, 0.92, 'lettuce'); C.field(3.5, 4.5, 1.06, 1.84, kind === 0 ? 'wheat' : 'pumpkin'); C.scarecrow(4.0, 0.98);
  }
  const fence = (pts) => (kind === 1 ? pts.slice(1).forEach((q, i) => Y.yardFence(pts[i], q)) : C.cerca(pts, kind === 2 ? '#f4efe4' : '#9a7048'));
  c.gateF = 4.66; c.gaps = [[2.06, 3.14]];
  fence([[4.66, 2.06], [4.66, 0.1], [0.1, 0.1]]); fence([[0.1, 0.1], [0.1, 4.9], [4.66, 4.9], [4.66, 3.14]]);
  K.streetLamp(4.56, 2.0, 1.05, [-1, 0]); K.streetLamp(4.56, 3.24, 1.05, [-1, 0]);
  const hat = ['#f4f1e6', '#eef2f7', '#e6cf96'][kind];
  person(3.0, 2.2, { seed: 3, shirt: ['#f4f1e6', '#f6f8fa', '#3f8f63'][kind], hat }); person(3.4, 3.3, { seed: 8, shirt: ['#3b6fb5', '#2f6fd0', '#f2a93a'][kind], hat }); if (level > 1) person(2.9, 3.9, { seed: 12, shirt: '#c8503f', hat });
  void seed; c.door = [2.9, 2.0];
  return c.finish();
}

// ---- molino de grano ----
function grainMill(c, level) {
  const { m, A, K, Q, P, Y, truck, lit, smoke } = c;
  const brick = A.brick('#dcc08a', '#f0e4c8');
  const cream = m.mat('#f6ecd4');
  const oak = '#6b4a34';
  // fábrica de harina: tres plantas y mansarda
  const B = [0.45, 1.75, 0.4, 1.6];
  const H = 1.14;
  const fa = (a0, a1, n, skip) => Q.facade(brick, { z0: 0.06, fh: 0.36, rows: 3, a0, a1, n, W: 0.14, H: 0.22, y: 0.07, cols: 2, arch: true, frame: oak, trim: '#f6ecd4', share: 0.75, drapes: false, skip });
  m.mass(...B, 0, H + 0.3); m.box(...B, 0, H, brick, { f: fa(B[2], B[3], 5, (k, r) => r === 0 && k > 1 && k < 4), l: fa(B[0], B[1], 5) }); m.box(B[0] - 0.014, B[1] + 0.014, B[2] - 0.014, B[3] + 0.014, 0, 0.07, A.stone('#b0a286', 0.06));
  for (const [x, y] of [[B[1], B[3]], [B[1], B[2]], [B[0], B[3]]]) m.box(x - 0.03, x + 0.014, y - 0.03, y + 0.014, 0.07, H, cream);
  K.cornice([[B[0], B[2]], [B[1], B[2]], [B[1], B[3]], [B[0], B[3]]], H, cream);
  A.hip(...B, H + 0.02, 0.5, A.shingles('#5f6f80'), { edge: cream, e: 0.06, cut: 0.72, cap: A.membrane('#98a1ab') });
  for (const l of [0.72, 1.28]) A.dormer('f', B[1] - 0.05, l, H + 0.08, 0.2, 0.2, 0.3, A.shingles('#5f6f80'), cream); A.dormer('l', 1.1, B[3] - 0.05, H + 0.08, 0.2, 0.2, 0.3, A.shingles('#5f6f80'), cream);
  A.door('f', B[1], 1.0, 0.04, 0.3, 0.3, { color: oak, frame: cream }); m.onWall('f', B[1], () => A.awning(0.74, 1.26, 0.5, 0.2, ['#8a5a34', '#f6ecd4'], 0.07));
  K.sign('f', B[1] + 0.012, 1.0, 0.77, 0.84, 0.13, 'MOLINO', { bg: '#5a3a24', ink: '#ffe2a0', glow: true, d: 0.03 });
  // batería de silos con su galería
  const n = [2, 3, 4][level - 1];
  const h = [1.12, 1.24, 1.36][level - 1];
  const ls = Array.from({ length: n }, (_, i) => 2.24 + i * 0.68);
  for (const f of [0.72, 1.4]) ls.forEach((l, i) => P.silo(f, l, 0.31, h, { color: '#d5dbe0', band: i === n - 1 && f > 1 ? '#d9a441' : null, rise: 0.18, ladder: f > 1 }));
  const zg = h + 0.27;
  const gal = Y.cladding('#aab6c0', { rib: 0.05 });
  const lEnd = ls[n - 1] + 0.16;
  m.box(0.94, 1.18, 1.78, lEnd, zg, zg + 0.24, m.mat(gal.r, (q) => { const x = fr(q.a / 0.3); if (q.b > zg + 0.08 && q.b < zg + 0.18 && x > 0.3 && x < 0.7) { q.r = ramp7(lit ? '#f9dc8c' : '#6fa6cf'); if (lit) q.e = 4.6; else q.t = c.night ? 1.4 : 3; return; } gal.fn(q); })); A.gable(0.94, 1.18, 1.78, lEnd, zg + 0.24, 0.08, 'l', A.seam('#8d99a6', 0.08), gal, { e: 0.03, g: 0.03, gutter: false });
  for (const l of ls) for (const f of [0.72, 1.4]) { const e = f < 1 ? 0.96 : 1.16; m.tube([e, l, zg + 0.04], [f, l, h + 0.2], 0.03, 0.03, P.steel, 6); }
  // torre elevadora
  const T = [0.84, 1.28, 1.62, 1.96]; const tz = zg + 0.56;
  m.mass(...T, 0, tz); m.box(...T, 0, tz, m.mat('#aab6c0', (q) => { gal.fn(q); q.r = gal.r; if (q.b > tz - 0.34 && q.b < tz - 0.2 && abs(fr(q.a / 0.14) - 0.5) < 0.34) { q.r = ramp7(lit ? '#f9dc8c' : '#6fa6cf'); if (lit) q.e = 4.6; else q.t = c.night ? 1.4 : 3; } }));
  A.gable(...T, tz, 0.16, 'f', A.seam('#b3553c', 0.08), gal, { e: 0.04, g: 0.04, gutter: false }); m.ball([1.28, 1.79, tz + 0.22], 0.02, P.red, 5);
  P.pipe([[1.28, 1.72, tz - 0.3], [1.6, 1.62, H + 0.44]], 0.035, '#aab6c0', { flange: false });
  // nave de ensacado, grano y sacos
  const G = [2.2, 3.1, 3.66, 4.66];
  const w = A.planks('#b98a5c', 0.055);
  m.mass(...G, 0, 0.5); A.block(...G, 0, 0.46, w, { base: A.stone('#b0a286', 0.06), baseH: 0.08, corners: cream }); A.gable(...G, 0.46, 0.28, 'f', A.seam('#b3553c', 0.1), w, { edge: cream, e: 0.06, g: 0.06 }); K.roller('f', G[1], 4.16, 0.36, 0.38, '#6f8f5f', { z: 0.02, open: 0.6, frame: cream }); for (const f of [2.46, 2.84]) A.win('l', G[3], f, 0.16, 0.16, 0.17, { trim: 0.014 });
  const pile = (f, l, k) => K.pallet(f, l, (z) => { for (let j = 0; j < k; j++) for (const [x, y] of [[-0.07, -0.06], [0.07, -0.06], [-0.07, 0.07], [0.07, 0.07]]) K.sack(f + x, l + y, z + j * 0.07, j % 2 ? '#e6d6b0' : '#d9c49a'); }); pile(3.36, 3.82, 2); pile(3.36, 4.3, 3); pile(3.72, 4.5, 2);
  P.heapOf(2.36, 1.0, 0.36, 0.34, 0.26, '#e0b24a', 60); P.conveyor([2.44, 1.18, 0.1], [1.34, 1.78, 0.62], { color: '#3f8f63', load: '#e0b24a' });
  truck(3.6, 2.44, 'grain', '#d9402f', { scale: 0.94 }); if (level > 1) truck(3.0, 2.86, 'tractortrailer', '#3f8f3a', { load: 'grain', scale: 0.92 });
  if (level > 2) { m.box(2.1, 2.74, 1.5, 1.96, 0, 0.5, brick, { f: fa(1.5, 1.96, 2), l: fa(2.1, 2.74, 2) }); A.hip(2.1, 2.74, 1.5, 1.96, 0.5, 0.2, A.shingles('#5f6f80'), { edge: cream, e: 0.05 }); }
  smoke(1.06, 1.79, tz + 0.2, { s: 0.5 });
}

// ---- lácteos ----
function dairy(c, level) {
  const { m, A, K, Q, P, Y, truck, lit } = c;
  const white = m.mat('#f6f9fb');
  const blue = m.mat('#2f7fd0', null, { gloss: 0.3 });
  const clad = Y.cladding('#eef3f6', { band: [0.66, 0.74], bandColor: '#2f7fd0', rib: 0.12 });
  const [f0, f1, l0] = [0.45, 2.5, 0.38];
  const l1 = level > 1 ? 3.3 : 2.6;
  const H = 0.84;
  // manchas de vaca en la nave
  const spots = m.mat('#f6f9fb', (q) => { const n = noise(q.a * 5.2, q.b * 5.6 + 5, 31) * 0.8 + noise(q.a * 11, q.b * 11, 32) * 0.2; if (n > 0.53) { q.r = ramp7('#39404f'); q.s = 0.4; } else q.s = fr(q.a / 0.4) < 0.025 ? -0.7 : 0.1; if (q.b < 0.07) { q.r = ramp7('#9aa6b2'); } });
  m.mass(f0, f1, l0, l1, 0, H); m.box(f0, f1, l0, l1, 0, H, clad, { f: m.mat(spots.r, (q) => { if (q.a > 1.52) { clad.fn(q); if (q.r === spots.r) q.r = clad.r; return; } spots.fn(q); }) });
  A.flatRoof(f0, f1, l0, l1, H, 0.07, clad, A.membrane('#c3ccd4'), blue);
  const ds = level > 1 ? [1.86, 2.34, 2.82] : [1.86, 2.34];
  ds.forEach((l, i) => { K.roller('f', f1, l, 0.32, 0.44, '#2f7fd0', { z: 0.06, open: i === 1 ? 0.5 : 0, frame: white }); if (lit) m.lamp([f1 + 0.2, l, 0.5], 0.8, 1.6); }); m.box(f1, f1 + 0.24, 1.6, l1 - 0.1, 0.56, 0.6, blue);
  K.sign('f', f1 + 0.02, 0.96, 0.9, 0.9, 0.2, 'LACTEOS', { bg: '#1f5fae', ink: '#ffffff', glow: true, d: 0.04 });
  // frío en la azotea
  const nr = level > 1 ? 4 : 3; for (let i = 0; i < nr; i++) K.hvac(0.78, l0 + 0.42 + i * 0.66, H, 2, 'f', 1.5); K.duct([[1.5, l0 + 0.4], [1.5, l1 - 0.4]], H, 0.08); for (let i = 0; i < 3; i++) K.skylight(1.74, 2.28, l0 + 0.34 + i * 0.66, l0 + 0.62 + i * 0.66, H, 'f', 0.1);
  // depósitos de acero con pasarela
  const inox = (f, l, r, h) => { const q = m.mat('#d5dfe6', (k) => { if (fr(k.b / 0.26) < 0.045) k.s -= 0.9; }, { gloss: 0.8 }); m.mass(f - r * 0.8, f + r * 0.8, l - r * 0.8, l + r * 0.8, 0, h); for (const t of [0.5, 1.6, 2.6, 3.7, 4.7, 5.8]) m.tube([f + cos(t) * r * 0.86, l + sin(t) * r * 0.86, 0], [f + cos(t) * r * 0.86, l + sin(t) * r * 0.86, 0.16], 0.014, 0.014, P.steel, 5); m.tube([f, l, 0.06], [f, l, 0.16], r * 0.24, r, q, 18); m.tube([f, l, 0.16], [f, l, h], r, r, q, 20); m.ball([f, l, h], [r, r, r * 0.4], m.mat('#d5dfe6', null, { gloss: 0.8 }), 9, [0, PI / 2]); m.tube([f, l, h + r * 0.36], [f, l, h + r * 0.5], 0.03, 0.03, P.dark, 8); };
  const tl = l1 + 0.44;
  const nt = level > 1 ? 3 : 2;
  for (let i = 0; i < nt; i++) { inox(0.72 + i * 0.52, tl, 0.21, 1.2); if (level > 1) inox(0.72 + i * 0.52, tl + 0.54, 0.21, 1.0); }
  const pe = 0.72 + (nt - 1) * 0.52; m.box(0.56, pe + 0.24, tl - 0.045, tl + 0.045, 1.33, 1.35, P.dark); A.rail([0.56, tl + 0.045], [pe + 0.24, tl + 0.045], 1.35, 0.1, 'wood', '#f2c230'); P.ladder(pe + 0.24, tl, 0.02, 1.35);
  P.pipe([[0.56, tl - 0.3, 0.3], [pe + 0.1, tl - 0.3, 0.3], [pe + 0.1, l1, 0.3]], 0.026, '#c3ced6'); P.valve(1.0, tl - 0.3, 0.32, '#2f7fd0');
  // marquesina de descarga con cisterna
  const M = [2.78, 3.9, 2.12, 2.66]; for (const f of [2.86, 3.82]) for (const l of [2.06, 2.72]) { if (c.free(f, l, 0) || true) m.tube([f, l, 0], [f, l, 0.86], 0.022, 0.022, white, 7); } m.box(M[0] - 0.06, M[1] + 0.06, M[2] - 0.12, M[3] + 0.12, 0.86, 0.94, white, { f: blue, l: blue, top: m.mat('#d3dce4', (q) => { q.s = fr(q.a / 0.2) < 0.05 || fr(q.b / 0.3) < 0.04 ? -0.9 : 0; }) }); if (lit) m.lamp([3.4, 2.4, 0.7], 1.2, 2.2, 0.6);
  truck(3.36, 2.39, 'tanker', '#2f7fd0', { scale: 0.96 }); if (level > 1) truck(3.3, 2.92, 'van', '#eef2f7');
  // botella de leche gigante
  const [bf, bl] = [4.08, 3.9]; const k = 1;
  m.mass(bf - 0.14, bf + 0.14, bl - 0.14, bl + 0.14, 0, 0.9); m.tube([bf, bl, 0], [bf, bl, 0.06], 0.28, 0.27, A.concrete('#c3c9cd', 0.2, 0.2), 20);
  const glass = m.mat('#f4f8fa', (q) => { if (q.b > 0.16 && q.b < 0.44 && q.nx + q.ny > 0) { const a = q.a - 0.27; if (q.b < 0.19 || q.b > 0.41) { q.r = ramp7('#2f7fd0'); return; } const n = noise(q.a * 9, q.b * 9, 31); if (n > 0.6) { q.r = ramp7('#39404f'); } void a; } if (lit && q.b < 0.3) q.e = 2.2; }, { gloss: 0.8 });
  m.tube([bf, bl, 0.06], [bf, bl, 0.62], 0.19, 0.19, glass, 22); m.tube([bf, bl, 0.62], [bf, bl, 0.84], 0.19, 0.085, m.mat('#e6eff4', null, { gloss: 0.9 }), 22); if (lit) for (const t of [0.2, 1.3]) { m.ball([bf + cos(t) * 0.3, bl + sin(t) * 0.3, 0.05], 0.022, m.mat(K.GLOW, (q) => { q.e = 6; }), 5); m.lamp([bf + cos(t) * 0.34, bl + sin(t) * 0.34, 0.2], 0.9, 1.5); } m.tube([bf, bl, 0.84], [bf, bl, 0.98], 0.085, 0.085, m.mat('#e6eff4', null, { gloss: 0.9 }), 16); m.tube([bf, bl, 0.98], [bf, bl, 1.05], 0.1, 0.1, blue, 16); void k;
  // oficinas y cántaras
  const G = [3.0, 3.66, 3.72, 4.62]; m.mass(...G, 0, 0.42); m.box(...G, 0, 0.4, white, { f: Q.curtain({ z0: 0, fh: 0.4, cell: 0.14, tint: '#6fb0e8', frame: '#ffffff', band: 0.1, share: 0.9 }), l: Q.curtain({ z0: 0, fh: 0.4, cell: 0.14, tint: '#6fb0e8', frame: '#ffffff', band: 0.1, share: 0.9 }) }); m.box(G[0] - 0.05, G[1] + 0.07, G[2] - 0.05, G[3] + 0.05, 0.4, 0.45, blue, { top: Q.turf }); Q.entrance('f', G[1], 4.0, 0.01, 0.2, 0.32);
  for (let i = 0; i < 6; i++) { const [f, l] = [3.9 + (i % 2) * 0.13, 4.44 + floor(i / 2) * 0.13]; m.tube([f, l, 0], [f, l, 0.15], 0.05, 0.055, A.metal('#cfd8de', 0.8), 10); m.tube([f, l, 0.15], [f, l, 0.19], 0.03, 0.032, A.metal('#aeb9c4', 0.8), 8); }
  // tarimas con cajas de leche
  for (const [f, l, k] of [[2.86, 3.36, 2], [2.5, 3.7 + (level > 1 ? 0.9 : 0), 3], [2.5, 4.0 + (level > 1 ? 0.6 : 0), 2]]) K.pallet(f, l, (z) => { for (let j = 0; j < k; j++) m.box(f - 0.13, f + 0.13, l - 0.11, l + 0.11, z + j * 0.1, z + j * 0.1 + 0.09, m.mat(j % 2 ? '#eef3f6' : '#2f7fd0', (q) => { q.s = fr(q.a / 0.065) < 0.15 ? -0.8 : 0; })); });
  if (level < 2) { for (const l of [4.1, 4.5]) truck(1.0, l, 'van', '#eef2f7'); Y.reel && P.pipe([[1.76, 3.4, 0.03], [1.76, 4.7, 0.03]], 0.03, '#c3ced6'); }
  A.flowers(3.72, 3.84, 3.76, 4.34, ['#3f8fe0', '#ffffff'], 110);
  if (level > 2) { // torre de secado de leche en polvo
    const T = [1.72, 2.36, 2.44, 3.14]; const Tz = 1.9; m.mass(...T, H, Tz); m.box(...T, H, Tz, m.mat('#eef3f6', (q) => { q.s = fr(q.a / 0.16) < 0.06 || fr(q.b / 0.3) < 0.04 ? -0.7 : 0.1; if (q.b > 1.62 && q.b < 1.74) q.r = blue.r; if (abs(q.a - (q.nx > 0.5 ? 2.79 : 2.04)) < 0.06 && q.b > H + 0.1 && q.b < 1.56 && fr((q.b - H) / 0.2) > 0.2) { q.r = ramp7(lit ? '#f9dc8c' : '#6fa6cf'); if (lit) q.e = 4.7; else q.t = c.night ? 1.4 : 3.2; } })); m.box(T[0] - 0.02, T[1] + 0.02, T[2] - 0.02, T[3] + 0.02, Tz, Tz + 0.05, blue, { top: A.membrane('#c3ccd4') }); P.stack(1.92, 2.64, 0.34, 0.05, 'steel', { z: Tz, decks: [], beacon: false }); K.hvac(2.1, 2.92, Tz + 0.05, 1); m.ball([2.3, 3.08, Tz + 0.1], 0.02, P.red, 5);
  }
}

// ---- empacadora de fruta ----
function packer(c, level) {
  const { m, A, K, Q, P, C, truck, lit } = c;
  const cream = m.mat('#f4efe4');
  const B = [0.46, level > 1 ? 2.3 : 1.9, 0.42, 2.0];
  C.barn(...B, 0.74, 0.62, { color: '#b9372c', roof: '#6f7b8a', open: !c.quiet, cupola: level > 1 ? 2 : 1 });
  for (let i = 0; i < 4; i++) A.win('l', B[3], B[0] + 0.24 + i * ((B[1] - B[0] - 0.4) / 3.2), 0.24, 0.17, 0.24, { trim: 0.016, cols: 2 });
  K.sign('f', B[1] + 0.012, 1.21, 0.62, 0.9, 0.13, 'FRUTAS', { bg: '#2f5a3a', ink: '#ffe2a0', glow: true, d: 0.03 });
  // la naranja del tejado del cobertizo
  const fruit = (f, l, z, r) => { m.ball([f, l, z + r], r, m.mat('#f58a1f', (q) => { q.s = noise(q.a * 30, q.b * 30, 3) > 0.72 ? -0.6 : 0; }, { gloss: 0.5 }), 16); if (lit) for (const t of [0.2, 1.3]) { m.ball([f + cos(t) * r * 1.2, l + sin(t) * r * 1.2, 0.04], 0.022, m.mat(K.GLOW, (q) => { q.e = 6; }), 5); m.lamp([f + cos(t) * r * 1.4, l + sin(t) * r * 1.4, 0.12], 0.8, 2.6); } m.tube([f, l, z + r * 1.96], [f + 0.02, l, z + r * 2.3], 0.02, 0.014, m.mat('#6b4a2c'), 6); for (const [a, s] of [[0.6, 1], [2.2, 0.8]]) m.poly([[f, l, z + r * 2.04], [f + cos(a) * r * 0.5 - sin(a) * r * 0.24 * s, l + sin(a) * r * 0.5 + cos(a) * r * 0.24 * s, z + r * 2.3], [f + cos(a) * r, l + sin(a) * r, z + r * 2.1], [f + cos(a) * r * 0.5 + sin(a) * r * 0.24 * s, l + sin(a) * r * 0.5 - cos(a) * r * 0.24 * s, z + r * 2.14]], m.mat('#4f9a3c')); };
  // cobertizo abierto de selección con la cinta de fruta
  const G = [2.02, 3.2, 3.2, 4.66];
  for (const f of [G[0] + 0.04, G[1] - 0.04]) for (let i = 0; i < 4; i++) { const l = G[2] + 0.04 + (i * (G[3] - G[2] - 0.08)) / 3; m.box(f - 0.02, f + 0.02, l - 0.02, l + 0.02, 0, 0.56, cream); }
  m.mass(...G, 0.5, 0.62); m.box(G[0] - 0.05, G[1] + 0.08, G[2] - 0.06, G[3] + 0.06, 0.56, 0.6, cream); A.gable(G[0] - 0.02, G[1] + 0.04, G[2], G[3], 0.6, 0.22, 'l', A.seam('#5f9a6a', 0.1), A.planks('#b9372c', 0.05), { edge: cream, e: 0.07, g: 0.05 });
  const belt = (f, l, n, cols) => { m.box(f - 0.08, f + 0.08, l, l + n, 0.16, 0.19, m.mat('#3b4252', (q) => { q.s = fr(q.b / 0.045) < 0.25 ? 0.8 : 0; })); for (const s of [-0.085, 0.085]) m.box(f + s - 0.008, f + s + 0.008, l, l + n, 0.15, 0.22, A.metal('#3f8f63')); for (let i = 0; i <= 3; i++) for (const s of [-0.07, 0.07]) m.tube([f + s, l + (n * i) / 3, 0], [f + s, l + (n * i) / 3, 0.16], 0.009, 0.009, P.steel, 4); if (c.S >= 4) for (let x = l + 0.03, i = 0; x < l + n; x += 0.05, i++) m.ball([f + (hash(i, 3, 5) - 0.5) * 0.09, x, 0.212], 0.024, m.mat(cols[i % cols.length], null, { gloss: 0.5 }), 4); };
  belt(2.42, 3.3, 1.24, ['#f2812c', '#f2a52c', '#f2812c']); belt(2.86, 3.3, 1.24, ['#d9402f', '#d9402f', '#8fbf3f']); if (lit) for (const l of [3.5, 4.3]) m.lamp([2.7, l, 0.5], 1, 2.4, 0.6);
  for (const [f, l, k] of [[3.34, 3.4, 'fruit'], [3.34, 3.58, 'greens'], [3.34, 3.76, 'fruit'], [3.34, 4.3, 'fruit'], [3.34, 4.48, 'fruit'], [3.54, 4.4, 'greens']]) K.crate(f, l, 0, 0.16, 0.16, k); K.pallet(3.84, 3.6, (z) => { for (let j = 0; j < 3; j++) m.box(3.72, 3.96, 3.48, 3.72, z + j * 0.1, z + j * 0.1 + 0.085, A.planks('#c79a62', 0.03)); K.crate(3.84, 3.6, z + 0.3, 0.22, 0.22, 'fruit'); });
  // invernadero y frutales
  K.vault(0.5, 1.72, 2.4, 3.16, 0.14, 0.42, 'f', A.metal('#eef2f4', 0.3)); m.box(0.5, 1.72, 2.4, 3.16, 0, 0.03, A.concrete('#c3c9c4')); for (const l of [2.54, 2.78, 3.02]) { m.box(0.58, 1.64, l - 0.06, l + 0.06, 0.03, 0.1, A.planks('#8a5a34', 0.04)); m.box(0.6, 1.62, l - 0.05, l + 0.05, 0.1, 0.2, m.mat('#4f9a3c', (q) => { const n = noise(q.a * 40, q.b * 40, 7); q.s = n > 0.6 ? 0.8 : n < 0.34 ? -1 : 0; if (n > 0.74) q.r = ramp7('#d9402f'); })); } if (lit) m.lamp([1.1, 2.78, 0.4], 1, 2.2, 0.5);
  C.meadow(0.3, 1.84, 3.3, 4.8); C.orchard(0.34, 1.84, 3.36, 4.74, ['#f2812c', '#e5462f'], 0.5);
  if (level > 2) { // torre de zumo con su pajita
    const [f, l] = [2.74, 2.72 + 0.0]; void f; void l;
    const [tf, tl] = [2.66, 0.86]; m.mass(tf - 0.2, tf + 0.2, tl - 0.2, tl + 0.2, 0, 1.3); m.tube([tf, tl, 0], [tf, tl, 0.05], 0.4, 0.4, A.stone('#9aa09c', 0.07), 8); m.tube([tf, tl, 0.05], [tf, tl, 0.11], 0.32, 0.3, A.concrete('#d3d8d3', 0.2, 0.2), 8);
    m.tube([tf, tl, 0.11], [tf, tl, 1.24], 0.22, 0.3, m.mat('#f59a2c', (q) => { if (q.b > 0.96) { q.r = ramp7('#dff0f4'); q.s = 0.4; } else if (q.b > 0.9) { q.r = ramp7('#ffd98a'); } else { const n = noise(q.a * 9, q.b * 9, 6); q.s = n > 0.66 ? 0.8 : 0; if (lit) { q.e = 2.6 + q.b * 1.2; } } if (fr(q.a / 0.3) < 0.05) q.s += 1.2; }, { gloss: 0.9 }), 24, true, m.mat('#ffc766', (q) => { const d = hypot(q.a, q.b) / 0.3; if (d > 0.9) q.r = ramp7('#dff0f4'); }));
    m.tube([tf - 0.06, tl - 0.08, 1.16], [tf - 0.12, tl - 0.16, 1.7], 0.03, 0.03, m.mat('#f4f7f9', (q) => { if (fr(q.b / 0.1 + q.a * 3) < 0.5) q.r = ramp7('#d9402f'); }), 9); m.at([tf + 0.14, tl + 0.2, 1.24], () => { m.tube([-0.012, 0, 0], [0.012, 0, 0], 0.17, 0.17, m.mat('#f58a1f'), 20, true, m.mat('#ffb54a', (q) => { const d = hypot(q.a, q.b) / 0.17; const t = fr((Math.atan2(q.b, q.a) / (2 * PI)) * 9); if (d > 0.9) q.r = ramp7('#f58a1f'); else if (d > 0.8 || t < 0.14) q.r = ramp7('#fff0c8'); if (lit) q.e = 4; })); });
  }
  fruit(3.9 + 0.26, 4.36, 0, level > 1 ? 0.34 : 0.26);
  truck(3.5, 2.4, 'truck', '#f0812c', { scale: 0.95 }); if (level > 1) truck(3.5, 2.84, 'truck', '#3f8f63', { scale: 0.95 }); truck(2.64, 2.26, 'tractor', '#3f8f3a');
  void Q;
}
