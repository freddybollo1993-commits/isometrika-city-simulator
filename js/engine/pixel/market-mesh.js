/**
 * MERCADOS (3×3) Y SUPERMERCADOS (4×4)
 *   mercados: lonja de ladrillo de tres naves · pabellón de hierro y cristal · mercado de madera azul
 *             nivel 1, puestos al aire libre; nivel 2, la nave; nivel 3, nave más alta con reloj y más puestos
 *   supermercados: nave de dientes de sierra · frente de ladrillo con torre · cubierta curva de madera y jardín
 */

import { SLOT, superSlots } from './parking-plan.js';
import { hash } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { hash01 } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const MARKET_LOT_DESIGNS = ['Plaza con fuente', 'Plaza arbolada', 'Carga y descarga', 'Terraza'];
export const SUPER_LOT_DESIGNS = ['Aparcamiento con setos', 'Isla arbolada', 'Parada de autobús', 'Centro de jardinería'];

const WARES = [
  [['fruit', '#e5462f', '#c8324f'], ['fruit', '#f4912e', '#f6c62c'], ['fruit', '#7fb83a', '#8a4fae']],
  [['greens', '#4f9f48', '#86bf45'], ['greens', '#7b4a9c', '#e5462f'], ['greens', '#f4912e', '#dfe7c2']],
  [['flowers', '#f0506a', '#ff9ac0'], ['flowers', '#ffd23f', '#ffffff'], ['flowers', '#c084fc', '#ff8a3c']],
  [['fish', '#a9c4d6', '#e9eef2'], ['fish', '#f0a08a', '#d8e6ee']],
  [['bread', '#d99a4e', '#efcf8f'], ['bread', '#c47f38', '#e6b566']],
];
const fr = (v) => v - Math.floor(v);

// ---------------------------------------------------------------------------
// MERCADO
// ---------------------------------------------------------------------------

export function renderMarket(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderMarket({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 3, top: [[16, 30, 46], [16, 30, 48], [16, 30, 46]][kind][level - 1] });
  const K = (c.K = createShopKit(c));
  const { m, A, lot, person, seed } = c;
  const colors = [[o.accent || '#ef4444', '#fff4de'], [o.accent2 || '#eab308', '#fff4de']];
  c.colors = colors;
  c.fl(0, 2.74, 0, 3, c.tiles(['#d3c4ae', '#c9cfc9', '#cfc8ba'][kind], 0.25, 0.25, { bond: kind === 2 ? 0.5 : 0, moss: 1, vary: 0.7 }));
  const ware = (i) => WARES[(i + seed) % 5];
  c.drive();
  c.door = [1.9, 1.27];
  if (level === 1) openAir(c, kind, ware);
  else {
    [brickHall, ironHall, barnHall][kind](c);
    K.booth(2.2, 0.56, colors[0], ware(0), { W: 0.66 });
    K.booth(2.2, 1.96, colors[1], ware(1), { W: 0.6 });
    if (level > 2 && lot !== 2) { K.booth(0.62, 2.62, colors[1], ware(2), { turn: Math.PI / 2, W: 0.5 }); K.booth(1.28, 2.62, colors[0], ware(4), { turn: Math.PI / 2, W: 0.5 }); }
    K.chest(1.98, 1.02, 0, 'greens', 0.13); K.chest(2.1, 1.0, 0, 'fruit', 0.13, ['#f4912e']);
    K.easel(2.0, 1.52, 0.2);
    person(1.98, 0.56, { seed: 11, shirt: '#f4f1e6', apron: '#3f7a52' }); person(1.98, 1.98, { seed: 12, shirt: '#3f6fae', apron: '#f4f1e6' });
  }
  marketLot(c, kind);
  person(2.52, 0.7, { seed: 4, shirt: '#e0577f', carry: 'bag', back: true });
  person(2.5, 1.3, { seed: 6, shirt: '#3f9a63', carry: 'bag' });
  person(2.56, 1.9, { seed: 15, shirt: '#e8a22c', back: true });
  return c.finish();
}

/** Nivel 1: seis puestos, el pórtico con el nombre y guirnaldas de un lado a otro. */
function openAir(c, kind, ware) {
  const { m, A, K, lot, colors, person } = c;
  const spots = [[0.5, 0.56], [0.5, 1.36], [1.24, 0.56], [1.24, 1.36], [1.98, 0.56], [1.98, 1.36]];
  spots.forEach(([f, l], i) => K.booth(f, l, colors[(i + (i >> 1)) % 2], ware(i), { W: 0.6 }));
  if (lot !== 2) { K.booth(0.5, 2.16, colors[0], ware(6), { W: 0.6 }); K.booth(1.24, 2.16, colors[1], ware(8), { W: 0.6 }); }
  const pm = [A.wood('#8a4f30'), A.metal('#2f6b55', 0.4), A.wood('#3b6fb6')][kind];
  for (const l of [0.72, 1.72]) { m.box(2.58, 2.64, l - 0.03, l + 0.03, 0, 0.72, pm); m.box(2.56, 2.66, l - 0.05, l + 0.05, 0, 0.08, A.stone('#b9b2a4')); m.ball([2.61, l, 0.76], 0.036, m.mat('#e0b040', null, { gloss: 0.8 }), 6); }
  K.sign('f', 2.6, 1.22, 0.55, 0.98, 0.17, 'MERCADO', { bg: ['#7a3322', '#22543f', '#274d85'][kind], rim: '#f2c14e', ink: '#fff4dc', glow: true, d: 0.035 });
  for (const f of [0.16, 0.9, 1.62]) { for (const l of [0.16, 2.0]) { m.tube([f, l, 0], [f, l, 0.78], 0.01, 0.009, A.iron, 5); } K.bulbs([f, 0.16, 0.77], [f, 2.0, 0.77], 0.12); }
  for (const [f, l, k] of [[0.52, 2.08, 11], [1.27, 2.1, 12], [2.14, 2.06, 13]]) person(f, l, { seed: k, shirt: '#f4f1e6', apron: '#3f7a52' });
  person(1.5, 2.22, { seed: 2, shirt: '#7c5cc4', carry: 'bag', back: true }); person(0.78, 2.24, { seed: 5, shirt: '#d9542c', back: true });
  K.chest(2.16, 0.98, 0, 'fruit', 0.13); K.chest(1.5, 0.18, 0, null, 0.13); K.chest(1.5, 0.18, 0.08, 'greens', 0.13);
}

/** Lonja de ladrillo: nave alta con gran arco y dos naves bajas con arquería. */
function brickHall(c) {
  const { m, A, K, level, lit } = c;
  const wall = A.brick('#b4523a');
  const stone = m.mat('#e0cfae');
  const slate = A.seam('#475769', 0.09);
  const frame = A.metal('#33475a', 0.3);
  const [f0, f1] = [0.24, 1.74];
  const [n0, n1] = [0.82, 1.72];
  const [l0, l1] = [0.3, 2.24];
  const ha = 0.56;
  const hn = level > 2 ? 1.08 : 0.84;
  const rise = 0.32;
  // naves laterales
  m.mass(f0, f1, l0, l1, 0, ha);
  m.box(f0, f1 - 0.07, l0 + 0.02, l1 - 0.07, 0, 0.02, m.mat('#b9a88c'));
  m.box(f0, f0 + 0.06, l0, l1, 0, ha, wall);
  m.box(f0, f1, l0, l0 + 0.05, 0, ha, wall);
  const plinth = A.stone('#a89a84', 0.06);
  K.arcade('l', l1, f0, f1, 0, ha, 4, wall, { w: 0.25, base: 0.12, trim: stone, depth: 0.07 });
  m.box(f0, f1 + 0.01, l1 - 0.02, l1 + 0.014, 0, 0.1, plinth);
  for (const [a, b] of [[l0, n0], [n1, l1]]) { K.arcade('f', f1, a, b, 0, ha, 1, wall, { w: 0.34, trim: stone, depth: 0.07 }); }
  // género y luz dentro de los arcos
  const back = m.mat('#8a5a3c', (q) => { const g = fr(q.a / 0.11); const z = fr(q.b / 0.13); const list = ['#e5462f', '#f4912e', '#7fb83a', '#f6c62c', '#8a4fae', '#d99a4e']; if (q.b < 0.4 && z > 0.2 && g > 0.08) { q.r = m.mat(list[Math.floor(hash(Math.floor(q.a / 0.11), Math.floor(q.b / 0.13), 5) * 6)]).r; q.s = 0.3; } if (lit) q.e = 3.6; else if (c.quiet || m.night) { q.r = m.mat('#2b2f3a').r; } }, { snow: 0 });
  m.box(f0 + 0.08, f1 - 0.2, l1 - 0.2, l1 - 0.17, 0, ha - 0.03, back);
  for (const [a, b] of [[l0, n0], [n1, l1]]) m.box(f1 - 0.24, f1 - 0.21, a + 0.04, b - 0.04, 0, ha - 0.03, back);
  A.shed(f0 - 0.04, f1 + 0.05, n1, l1 + 0.06, ha + 0.24, 0.2, 'l', slate, { edge: stone });
  A.slope([f0 - 0.04, l0 - 0.06, ha + 0.04], [f1 + 0.05, l0 - 0.06, ha + 0.04], [f1 + 0.05, n0, ha + 0.24], [f0 - 0.04, n0, ha + 0.24], slate, stone);
  m.onWall('f', f1, () => { m.poly([[n1, 0, ha - 0.02], [l1, 0, ha - 0.02], [l1, 0, ha + 0.03], [n1, 0, ha + 0.22]], wall, [[n1, ha], [l1, ha], [l1, ha], [n1, ha + 0.2]], [0, 1, 0]); m.poly([[l0, 0, ha - 0.02], [n0, 0, ha - 0.02], [n0, 0, ha + 0.22], [l0, 0, ha + 0.03]], wall, [[l0, ha], [n0, ha], [n0, ha + 0.2], [l0, ha]], [0, 1, 0]); });
  // nave central
  m.mass(f0, f1, n0, n1, 0, hn);
  m.box(f0, f1, n1 - 0.03, n1, ha, hn, wall); m.box(f0, f0 + 0.03, n0, n1, ha, hn, wall);
  const k = 6;
  for (let i = 0; i < k; i++) A.win('l', n1, f0 + ((i + 0.5) * (f1 - f0)) / k, ha + 0.27, 0.14, hn - ha - 0.31 + (level > 2 ? 0 : 0.06), { arch: level > 2, frame, trim: 0.012, sill: false, spill: false, lit: true });
  // fachada con el gran arco
  const F2 = f1 + 0.05;
  const mid = (n0 + n1) / 2;
  const r = 0.3;
  const zs = hn - 0.28;
  K.arcade('f', F2, n0 + 0.06, n1 - 0.06, 0, hn, 1, wall, { w: r * 2, spring: zs, trim: stone, depth: 0.06, top: false });
  for (const l of [n0 + 0.03, n1 - 0.03]) { m.box(f1 - 0.04, F2 + 0.03, l - 0.05, l + 0.05, 0, hn + 0.05, wall); m.box(f1 - 0.06, F2 + 0.05, l - 0.07, l + 0.07, hn + 0.05, hn + 0.09, stone); m.ball([F2 - 0.02, l, hn + 0.13], 0.045, stone, 8); m.box(f1 - 0.04, F2 + 0.042, l - 0.062, l + 0.062, 0, 0.12, plinth); }
  m.onWall('f', F2, () => m.poly([[n0 + 0.02, 0, hn], [n1 - 0.02, 0, hn], [mid, 0, hn + rise]], wall, [[n0, hn], [n1, hn], [mid, hn + rise]], [0, 1, 0]));
  // vidriera del arco y entrada
  const gm = m.mat('#8fc3e0', (q) => { const a = q.a - mid; const g = Math.min(fr((a + 2) / 0.1) * 0.1, fr(q.b / 0.11) * 0.11); if (g < Math.max(0.01, A.px)) { q.r = frame.r; q.s = 0.4; return; } if (lit) { q.r = K.GLOW; q.e = 5.2; } else if (m.night) { q.r = m.mat('#223049').r; q.t = 1.6; } else { const d = fr(a * 1.6 + q.b * 1.4); q.r = m.mat(d < 0.3 ? '#9fd0e8' : '#c98d45').r; q.t = d < 0.18 ? 5 : d < 0.3 ? 4 : 2.2 + (1 - Math.min(1, q.b - 0.4)) * 0.9; } }, { pane: 1, snow: 0, edge: 0.3 });
  m.onWall('f', f1 - 0.02, () => { const pts = [[mid - r, 0, 0.4], [mid + r, 0, 0.4]]; for (let i = 0; i <= 10; i++) { const t = (i / 10) * Math.PI; pts.push([mid + Math.cos(t) * r, 0, zs + Math.sin(t) * r]); } m.poly(pts, gm, pts.map((p) => [p[0], p[2]]), [0, 1, 0]); m.box(mid - r, mid + r, 0, 0.05, 0.385, 0.41, stone); });
  m.box(f1 - 0.2, f1 - 0.17, n0 + 0.1, n1 - 0.1, 0, 0.4, back);
  K.chest(f1 - 0.08, mid - 0.2, 0, 'fruit', 0.13, ['#e5462f']); K.chest(f1 - 0.08, mid + 0.2, 0, 'greens', 0.13, ['#86bf45']);
  if (lit) m.lamp([f1 + 0.12, mid, 0.3], 1.3, 1.7);
  A.gable(f0, f1 + 0.02, n0, n1, hn, rise, 'f', slate, wall, { ridge: '#6d8094', edge: stone, e: 0.05, g: 0.07 });
  K.sign('f', F2, mid, hn - 0.035, 0.6, 0.13, 'MERCADO', { bg: '#33475a', rim: '#e6c46a', ink: '#fff0c8', glow: true, d: 0.03 });
  const z = hn + rise + 0.04;
  if (level > 2) K.cupola(0.86, mid, z + 0.06, 0.14, 0.24, stone, A.scales('#4d6074', 0.04, 0.045), { clock: true, vane: true, base: slate });
  else K.cupola(0.9, mid, z + 0.04, 0.09, 0.12, stone, slate, { pitch: 1.1 });
  for (const [l, col] of [[(l0 + n0) / 2, 0], [(n1 + l1) / 2, 1]]) m.onWall('f', f1, () => A.awning(l - 0.24, l + 0.24, 0.47, 0.22, c.colors[col], 0.1));
}

/** Pabellón de hierro y cristal: bóveda central, naves de chapa y frente calado. */
function ironHall(c) {
  const { m, A, K, level, lit } = c;
  const iron = m.mat('#2f7a5c', null, { gloss: 0.3 });
  const brick = A.brick('#c98a6a', '#ecdcc8');
  const tin = A.seam('#8fb3a4', 0.09);
  const gold = m.mat('#e6c46a', null, { gloss: 0.8 });
  const [f0, f1] = [0.24, 1.76];
  const [l0, l1] = [0.3, 2.24];
  const [n0, n1] = [0.74, 1.8];
  const mid = (n0 + n1) / 2;
  const ha = 0.46;
  const zs = level > 2 ? 0.82 : 0.6;
  const r = (n1 - n0) / 2;
  m.mass(f0, f1, l0, l1, 0, ha); m.mass(f0, f1, n0, n1, 0, zs);
  m.box(f0, f1, l0, l1, 0, 0.014, m.mat('#d8ccb4', (q) => { q.s = (Math.floor(q.a / 0.12) + Math.floor(q.b / 0.12)) % 2 ? -0.8 : 0.4; }));
  m.box(f0, f0 + 0.03, l0, l1, 0, ha, brick);
  for (const q of [[f0, f1, l1 - 0.04, l1], [f0, f1, l0, l0 + 0.04], [f1 - 0.04, f1, l0, n0 + 0.1], [f1 - 0.04, f1, n1 - 0.1, l1]]) m.box(...q, 0, 0.13, brick);
  // puestos de dentro: se ven por el cristal
  const ware = [['fruit', '#e5462f', '#f4912e'], ['greens', '#86bf45', '#7b4a9c'], ['flowers', '#f0506a', '#ffd23f'], ['bread', '#d99a4e', '#efcf8f']];
  for (let i = 0; i < 4; i++) { const f = 0.42 + i * 0.35; K.stand(l1 - 0.3, f - 0.14, f + 0.14, [ware[i], ware[(i + 1) % 4]], 'l', 0.14, 1); }
  for (const l of [0.5, 2.02]) K.stand(f1 - 0.3, l - 0.16, l + 0.16, [ware[0], ware[1]], 'f', 0.14, 1);
  for (const l of [mid - 0.3, mid + 0.3]) K.stand(f1 - 0.34, l - 0.12, l + 0.12, [ware[2], ware[3]], 'f', 0.14, 1);
  // naves laterales de chapa sobre columnas
  const glass = m.mat('#a9d8dc', null, { snow: 0, noShadow: 1, glass: (k, dark) => { const d = fr((k.f + k.l + k.z * 1.4) * 1.9); if (lit) return [[255, 214, 120], 0.26]; if (dark) return [[70, 96, 140], 0.3]; return d < 0.16 ? [[244, 252, 255], 0.55] : [[150, 208, 214], 0.2]; } });
  K.glassWall('l', l1, f0, f1, 0.13, ha, iron, glass, 8, 2);
  for (const [a, b] of [[l0, n0], [n1, l1]]) K.glassWall('f', f1, a, b, 0.13, ha, iron, glass, 3, 2);
  A.shed(f0 - 0.04, f1 + 0.05, n1, l1 + 0.07, zs - 0.02 > 0.62 ? 0.64 : zs - 0.01, 0.15, 'l', tin, { edge: iron });
  { const z = zs - 0.02 > 0.62 ? 0.64 : zs - 0.01; A.slope([f0 - 0.04, l0 - 0.07, z - 0.15], [f1 + 0.05, l0 - 0.07, z - 0.15], [f1 + 0.05, n0, z], [f0 - 0.04, n0, z], tin, iron); }
  if (level > 2) K.glassWall('l', n1, f0, f1, 0.64, zs, iron, glass, 10, 1);
  // columnas y arcos del frente
  for (const l of [n0, n0 + 0.3, n1 - 0.3, n1]) { m.tube([f1, l, 0], [f1, l, 0.06], 0.035, 0.03, iron, 8); m.tube([f1, l, 0.06], [f1, l, zs], 0.016, 0.013, iron, 8); m.tube([f1, l, zs - 0.05], [f1, l, zs], 0.014, 0.034, gold, 8); }
  m.box(f1 - 0.02, f1 + 0.03, n0 - 0.02, n1 + 0.02, zs - 0.02, zs + 0.03, iron);
  m.group(() => { for (const [a, b] of [[n0, n0 + 0.3], [n0 + 0.3, n1 - 0.3], [n1 - 0.3, n1]]) { const q = (a + b) / 2; const w = (b - a) / 2; for (let i = 0; i < 8; i++) { const p = (t) => [f1, q - Math.cos(t * Math.PI) * w, zs - 0.16 + Math.sin(t * Math.PI) * 0.13]; m.tube(p(i / 8), p((i + 1) / 8), 0.008, 0.008, iron, 4, false); } } });
  K.vault(f0, f1, n0, n1, zs + 0.02, r * 0.86, 'f', iron, { bay: 0.19, tint: 0.24 });
  // abanico del tímpano con el nombre
  m.group(() => { for (let i = 1; i < 8; i++) { const t = (i / 8) * Math.PI; m.tube([f1 + 0.01, mid + Math.cos(t) * r * 0.42, zs + 0.03 + Math.sin(t) * r * 0.36], [f1 + 0.01, mid + Math.cos(t) * r * 0.97, zs + 0.02 + Math.sin(t) * r * 0.84], 0.006, 0.006, iron, 4, false); } for (let i = 0; i < 10; i++) { const p = (t) => [f1 + 0.01, mid + Math.cos(t * Math.PI) * r * 0.42, zs + 0.03 + Math.sin(t * Math.PI) * r * 0.36]; m.tube(p(i / 10), p((i + 1) / 10), 0.01, 0.01, gold, 4, false); } });
  K.sign('f', f1 + 0.03, mid, zs - 0.01, 0.72, 0.14, 'MERCADO', { bg: '#1f5a43', rim: '#e6c46a', ink: '#fff4d0', glow: true, d: 0.02 });
  if (lit) { m.lamp([f1 + 0.1, mid, 0.35], 1.4, 1.7); m.lamp([1, l1 + 0.1, 0.3], 1.2, 1.9); }
  const top = zs + r * 0.86;
  if (level > 2) { // linterna octogonal con reloj
    const f = 1.0;
    m.tube([f, mid, top - 0.04], [f, mid, top + 0.06], 0.24, 0.2, iron, 8);
    m.tube([f, mid, top + 0.06], [f, mid, top + 0.28], 0.15, 0.15, m.mat('#f2ead2'), 8);
    for (const t of [0, Math.PI / 2]) K.clock(t ? 'l' : 'f', t ? mid + 0.14 : f + 0.14, t ? f : mid, top + 0.17, 0.085);
    m.tube([f, mid, top + 0.28], [f, mid, top + 0.31], 0.19, 0.19, iron, 8);
    m.ball([f, mid, top + 0.31], [0.165, 0.165, 0.16], tin, 12, [0, 1.57]);
    m.ball([f, mid, top + 0.48], 0.02, gold, 6); m.tube([f, mid, top + 0.48], [f, mid, top + 0.64], 0.007, 0.003, gold, 4);
  }
}

/** Mercado de madera azul con cubierta quebrada de granero y grandes portones. */
function barnHall(c) {
  const { m, A, K, level, lit } = c;
  const wood = A.boards('#3f78c4', 0.055);
  const white = A.white;
  const top = A.shingles('#58616f', 0.05, 0.055);
  const stone = A.stone('#a8a296', 0.06);
  const [f0, f1] = [0.24, 1.76];
  const [l0, l1] = [0.34, 2.2];
  const mid = (l0 + l1) / 2;
  const H = level > 2 ? 0.66 : 0.54;
  const half = (l1 - l0) / 2;
  A.block(f0, f1, l0, l1, 0, H, wood, { base: stone, baseH: 0.1, corners: white });
  // cubierta: faldón tendido abajo y empinado… el perfil de un granero
  const [k1, z1, z2] = [0.56, H + (level > 2 ? 0.44 : 0.38), H + (level > 2 ? 0.66 : 0.56)];
  const e = 0.07;
  const xs = [half + e, half * k1, 0];
  const zs = [H - 0.04, z1, z2];
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const p = (f, j) => [f, mid + s * xs[j], zs[j] + 0.02]; A.slope(p(f0 - 0.06, i), p(f1 + 0.1, i), p(f1 + 0.1, i + 1), p(f0 - 0.06, i + 1), top, white, 0.032); }
  m.mass(f0, f1, mid - half * 0.8, mid + half * 0.8, H, z1);
  m.tube([f0 - 0.06, mid, z2 + 0.025], [f1 + 0.1, mid, z2 + 0.025], 0.02, 0.02, m.mat('#6f7a88'), 7);
  m.onWall('f', f1, () => { const pts = [[l0, 0, H - 0.02], [l1, 0, H - 0.02], [mid + xs[1], 0, z1], [mid, 0, z2], [mid - xs[1], 0, z1]]; m.poly(pts, wood, pts.map((p) => [p[0], p[2]]), [0, 1, 0]); });
  // portones blancos abiertos y el género dentro
  const dw = 0.34;
  K.shopfront('f', f1, mid, 0.02, dw * 2, 0.52, { goods: 'fruit', frame: white, cols: 1, back: '#c99a62' });
  for (const s of [-1, 1]) m.onWall('f', f1, () => { const [a, b] = s < 0 ? [mid - dw - 0.3, mid - dw - 0.01] : [mid + dw + 0.01, mid + dw + 0.3]; m.box(a, b, 0.01, 0.04, 0.02, 0.54, A.boards('#4f8ad6', 0.04)); m.group(() => { for (const [p, q] of [[[a, 0.05], [b, 0.05]], [[a, 0.51], [b, 0.51]], [[a, 0.05], [b, 0.51]], [[a, 0.51], [b, 0.05]], [[a + 0.01, 0.03], [a + 0.01, 0.53]], [[b - 0.01, 0.03], [b - 0.01, 0.53]]]) m.tube([p[0], 0.044, p[1]], [q[0], 0.044, q[1]], 0.011, 0.011, white, 4); }); });
  m.onWall('f', f1, () => m.box(mid - 0.72, mid + 0.72, 0.01, 0.05, 0.55, 0.57, A.iron));
  K.sign('f', f1 + 0.01, mid, H + (level > 2 ? 0.02 : 0.08), 0.74, 0.15, 'MERCADO', { bg: '#f4ead2', rim: '#274d85', ink: '#c8372d', glow: true });
  A.win('f', f1, mid, H + (level > 2 ? 0.27 : 0.27), 0.2, 0.2, { arch: true, trim: 0.02, spill: false });
  // costado: ventanas y puestos bajo marquesina
  for (let i = 0; i < 4; i++) { const f = 0.44 + i * 0.37; A.win('l', l1, f, 0.2, 0.2, 0.24, { cols: 3, flowers: i % 2 ? null : ['#ffffff', '#f0506a'] }); }
  m.onWall('l', l1, () => A.awning(0.3, 1.7, H - 0.07, 0.18, c.colors[1], 0.08));
  if (level > 2) { // buhardillas corridas y linterna
    for (const f of [0.56, 1.0, 1.44]) { const l = mid + half * 0.86; A.dormer('l', f, l, H + 0.06, 0.26, 0.2, 0.3, top, wood, { edge: white, ridge: '#6f7a88' }); }
    K.cupola(0.62, mid, z2 + 0.1, 0.14, 0.2, A.boards('#f4f1e6', 0.04), top, { vane: true, base: top });
  } else K.cupola(0.9, mid, z2 + 0.06, 0.1, 0.13, A.boards('#f4f1e6', 0.04), top, { vane: true });
  K.stand(f1 + 0.02, l0 + 0.02, l0 + 0.34, [['greens', '#86bf45'], ['fruit', '#e5462f']], 'f', 0.16);
  K.barrel(f1 + 0.1, l1 - 0.06, 0, 1.1);
  if (lit) m.lamp([f1 + 0.15, mid, 0.35], 1.2, 1.8);
}

function marketLot(c, kind) {
  const { m, A, K, lot, level, fl, tiles, asphalt, paint, truck, person, lit } = c;
  const tree = ['round', 'tall', 'round'][kind];
  const tub = (f, l, k) => { A.lowWall(f - 0.13, f + 0.13, l - 0.13, l + 0.13, 0.08, A.brick('#a9644c'), m.mat('#ddd2bd')); A.tree(f, l, k, tree); };
  if (lot === 0) {
    const [f, l, r] = [2.24, 2.58, 0.28];
    const stone = m.mat('#d9d3c6', (q) => { q.s = fr(Math.atan2(q.l - l, q.f - f) * 2.5) < 0.06 ? -0.8 : 0; });
    m.tube([f, l, 0], [f, l, 0.1], r, r, stone, 20);
    m.tube([f, l, 0.1], [f, l, 0.101], r * 0.86, r * 0.86, A.metal('#3f9fc0'), 20, true, m.mat(m.night ? '#4f86a0' : '#3f9fc0', (q) => { const d = Math.hypot(q.a, q.b) / r; q.s = Math.abs(fr(d * 4) - 0.5) < 0.14 ? 1.3 : 0; if (lit) q.e = 2.3 + Math.max(0, q.s); }, { snow: 0.3 }));
    m.tube([f, l, 0.1], [f, l, 0.3], 0.03, 0.022, stone, 8); m.tube([f, l, 0.28], [f, l, 0.32], 0.05, 0.13, stone, 14); m.tube([f, l, 0.32], [f, l, 0.42], 0.018, 0.012, stone, 7);
    if (!c.quiet && c.look.snow < 0.5) { const jet = m.mat('#dff3fb', null, { edge: 0, snow: 0, noShadow: 1 }); for (let i = 0; i < 7; i++) { const t = (i / 7) * 6.283; const p = (k) => [f + Math.cos(t) * 0.17 * k, l + Math.sin(t) * 0.17 * k, 0.36 + 0.1 * k - 0.36 * k * k]; for (let j = 0; j < 4; j++) m.tube(p(j / 4), p((j + 1) / 4), 0.006, 0.006, jet, 3, false); } }
    if (lit) m.lamp([f, l, 0.3], 0.8, 1.5);
    A.bench(2.62, 2.5, 'f');
    tub(0.34, 2.72, 0.95);
  } else if (lot === 1) {
    for (const [f, l, k] of [[2.3, 2.62, 1.05], [0.34, 2.72, 0.95], ...(level < 3 ? [[1.3, 2.72, 1]] : [])]) tub(f, l, k);
    A.bench(1.92, 2.6, 'l'); A.bench(2.62, 2.6, 'f'); A.pot(2.66, 0.2, 1.1, '#bf5f38', '#f0506a');
  } else if (lot === 2) {
    fl(level > 1 ? 0.2 : 0.3, 2.74, 2.28, 2.84, asphalt);
    for (let f = 0.5; f < 1.6; f += 0.16) fl(f, f + 0.05, 2.3, 2.34, paint('#f2c230'));
    if (level > 1) truck(2.3, 2.55, 'van', ['#c8503f', '#3f8f63', '#d9a05a'][kind]); else truck(1.5, 2.55, 'van', ['#c8503f', '#3f8f63', '#d9a05a'][kind]);
    for (const [f, l, n] of [[0.4, 2.56, 3], [0.76, 2.56, 2]]) K.pallet(f, l, (z) => { for (let i = 0; i < n; i++) K.chest(f + (i % 2 ? 0.07 : -0.07), l + (i > 1 ? 0 : i ? 0.06 : -0.06), z + (i > 1 ? 0.082 : 0), ['fruit', 'greens', null][i], 0.14); });
    K.sack(1.08, 2.42); K.sack(1.1, 2.54); K.sack(1.02, 2.5, 0.06);
  } else {
    const sun = [c.colors[0], c.colors[1]];
    fl(level > 2 ? 1.7 : 0.9, 2.66, 2.28, 2.94, tiles('#b98f62', 0.5, 0.075, { bond: 0.37, vary: 0.8 }));
    [[2.4, 2.62], [1.96, 2.62], ...(level < 3 ? [[1.3, 2.66]] : [])].forEach(([f, l], i) => K.diner(f, l, { who: [['#3f7fd0', '#e8a22c'], ['#c2447c'], ['#3f9a63', '#7c5cc4']][i], parasol: sun[i % 2], seed: i * 4, axis: i % 2 ? 'f' : 'l', d: 0.16 }));
    tub(0.34, 2.72, 0.95);
  }
  K.streetLamp(2.66, 0.1, 1, [0.1, 1]);
  A.bins(2.64, 2.12);
  person(2.86, 1.1, { seed: 21, shirt: '#2f6fd0', carry: 'bag' });
}

// ---------------------------------------------------------------------------
// SUPERMERCADO: la nave ocupa f 0,1–1,6; delante, acera, dos filas de plazas y el pasillo de coches.
// ---------------------------------------------------------------------------

export function renderSupermarket(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderSupermarket({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 4, top: [24, 28, 40][level - 1] });
  const K = (c.K = createShopKit(c));
  const { m, A, lot, fl, tiles, paint, front, lit, person, seed, night } = c;
  const L1 = [2.5, 2.8, 2.9][level - 1];
  const dl = (L1 - 0.1) * 0.42;
  const doorL = front === 'u' ? L1 - dl : 0.1 + dl;
  const accent = o.accent || '#0891b2';
  const W = 1.88; // fin de la acera de la tienda
  const P0 = lot === 3 ? 1.0 : 0.08;
  // suelos
  const asphalt = c.asphalt;
  fl(0.06, 3.74, P0, 3.94, asphalt);
  fl(0.06, W, 0, L1 + 0.06, tiles('#cfcabf', 0.2, 0.2, { vary: 0.5 }));
  const white = paint('#f2f4f6');
  const slots = superSlots(level, lot, front);
  for (const s of slots) for (const d of [-SLOT / 2, SLOT / 2]) fl(s.r ? 3.05 : 1.9, s.r ? 3.65 : 2.5, s.l + d - 0.011, s.l + d + 0.011, white);
  const near = slots.filter((s) => s.r === 0).sort((a, b) => Math.abs(a.l - doorL) - Math.abs(b.l - doorL)).slice(0, 2);
  for (const s of near) { fl(s.f - 0.17, s.f + 0.17, s.l - 0.13, s.l + 0.13, paint('#2f6fd0')); fl(s.f - 0.1, s.f + 0.02, s.l - 0.02, s.l + 0.02, white); fl(s.f + 0.02, s.f + 0.05, s.l - 0.07, s.l + 0.05, white); }
  for (let f = W + 0.03; f < 3.02; f += 0.11) fl(f, f + 0.055, doorL - 0.17, doorL + 0.17, white);
  for (const [l, d] of [[P0 + 0.62, 1], [3.3, -1]]) { fl(2.755, 2.795, l - 0.2, l + 0.2, white); for (let i = 0; i < 6; i++) { const k = 0.02 * i; fl(2.775 - 0.1 + k * 0.8, 2.775 + 0.1 - k * 0.8, l + d * (0.2 + k), l + d * (0.222 + k), white); } }
  c.drive();
  m.box(W - 0.03, W, 0.02, L1 + 0.06, 0, 0.022, m.mat('#dfe3e4'));
  // edificio
  const B = { c, K, m, A, level, kind, L1, doorL, accent, lit, F0: 0.12, F1: 1.6, L0: 0.12 };
  [sawtooth, brickStore, woodStore][kind](B);
  c.door = [1.74, doorL];
  // delante: carritos, bolardos, máquina de bebidas
  const side = doorL > L1 / 2 ? -1 : 1;
  const cart = doorL + side * 0.62;
  K.carts(1.74, cart - 0.18, level > 1 ? 7 : 5);
  const gm = m.mat('#9fd0e6', null, { noShadow: 1, glass: (k, dark) => (dark ? [[110, 140, 190], 0.2] : fr((k.f + k.l + k.z) * 2.4) < 0.25 ? [[240, 250, 254], 0.5] : [[150, 205, 226], 0.24]) });
  m.at([0, 0, 0], () => { const [a, b] = [cart - 0.26, cart + 0.4]; for (const l of [a, b]) for (const f of [1.66, 1.83]) m.tube([f, l, 0], [f, l, 0.3], 0.007, 0.007, A.iron, 4); A.slope([1.85, a - 0.02, 0.3], [1.85, b + 0.02, 0.3], [1.64, b + 0.02, 0.35], [1.64, a - 0.02, 0.35], gm, A.iron, 0.012); });
  for (const d of [-0.26, -0.09, 0.09, 0.26]) K.bollard(W - 0.06, doorL + d, 0.11, '#3b4658');
  const vend = doorL - side * 0.5;
  m.box(1.62, 1.72, vend - 0.06, vend + 0.06, 0, 0.27, m.mat(accent), { f: m.mat(accent, (q) => { const [x, y] = [q.a - vend, q.b]; if (x > -0.045 && x < 0.025 && y > 0.09 && y < 0.25) { q.r = m.mat(['#e5462f', '#f6c62c', '#3f9a55', '#f2f4f6'][Math.floor(hash(Math.floor(x / 0.016), Math.floor(y / 0.032), 3) * 4)]).r; q.s = fr(y / 0.032) < 0.25 ? -1.6 : 0.6; if (lit) q.e = 5; } }) });
  // muelle de carga en el costado
  const Y = L1 + 0.06;
  for (let l = Y + 0.05; l < 3.9; l += 0.15) fl(0.94, 0.98, l, l + 0.08, paint('#f2c230'));
  K.skip(1.32, Math.min(3.72, L1 + 0.34), '#3f7f56', 'f');
  if (level > 1) { c.truck(0.5, L1 + 0.62, 'truck', accent, { axis: 'l' }); K.pallet(1.06, Math.min(3.74, L1 + 0.34), (z) => { K.carton(1.0, L1 + 0.28, z, 0.13, 0.13, 0.11); K.carton(1.12, L1 + 0.4, z, 0.13, 0.13, 0.11, '#b98a54'); K.carton(1.06, L1 + 0.33, z + 0.11, 0.14, 0.14, 0.1); }); } else { K.pallet(0.5, L1 + 0.42, (z) => { K.carton(0.44, L1 + 0.36, z, 0.13, 0.13, 0.11); K.carton(0.56, L1 + 0.48, z, 0.13, 0.13, 0.11, '#b98a54'); }); K.pallet(0.86, L1 + 0.5); K.carton(0.5, 3.6, 0, 0.14, 0.14, 0.12); }
  // coches
  const occ = night ? 0.25 : 0.55;
  slots.forEach((s, i) => { if (hash01(seed, i, 61) < occ) c.car(s.f, s.l, c.carColors[Math.floor(hash01(seed, i, 3) * c.carColors.length)]); });
  superLot(B, { lot, P0, slots });
  person(1.78, doorL + 0.34, { seed: 3, shirt: '#e0577f', carry: 'bag' });
  person(2.7, doorL - 0.05, { seed: 8, shirt: '#3f7fd0', carry: 'bag' });
  person(1.0, L1 + 0.62, { seed: 12, shirt: '#f4f1e6', apron: accent });
  return c.finish();
}

/** Entrada acristalada, escaparate corrido y portón de carga: lo que llevan los tres. */
function storefront({ c, K, m, A, F1, L0, L1, doorL, accent, lit }, { z = 0.1, h = 0.46, frame, sill, dw = 0.5 }) {
  for (const [a, b] of [[L0 + 0.08, doorL - dw / 2 - 0.1], [doorL + dw / 2 + 0.1, L1 - 0.1]]) {
    const n = Math.max(1, Math.round((b - a) / 0.55));
    const w = (b - a) / n;
    for (let i = 0; i < n; i++) K.shopfront('f', F1, a + w * (i + 0.5), z, w - 0.07, h, { goods: ['cans', 'fruit', 'bread', 'greens'][i % 4], frame, sill, cols: 2, back: '#eee6d2' });
  }
  // puertas correderas
  m.onWall('f', F1, () => {
    const g = m.mat('#9fd0e8', (q) => { const x = Math.abs(q.a - doorL); if (c.quiet || (m.night && !lit)) { q.r = m.mat('#223049').r; q.t = 1.4; return; } if (x < 0.1) { if (lit) { q.r = K.GLOW; q.e = 5.6; } else { q.r = m.mat('#d8c8a0').r; q.t = q.b < 0.05 ? 3.6 : 2.4; } return; } const d = fr((q.a + q.b) * 2.2); if (lit) { q.r = K.GLOW; q.e = 4.6; } else q.t = d < 0.2 ? 5.2 : d < 0.34 ? 4.4 : 3.3; }, { pane: 1, snow: 0 });
    m.poly([[doorL - dw / 2, 0.004, 0.02], [doorL + dw / 2, 0.004, 0.02], [doorL + dw / 2, 0.004, 0.5], [doorL - dw / 2, 0.004, 0.5]], g, null, [0, 1, 0]);
    for (const x of [-dw / 2, -0.1, 0.1, dw / 2]) m.box(doorL + x - 0.009, doorL + x + 0.009, 0, 0.03, 0.02, 0.5, frame);
    m.box(doorL - dw / 2 - 0.02, doorL + dw / 2 + 0.02, 0, 0.05, 0.5, 0.53, frame);
    if (lit) m.lamp([doorL, 0.25, 0.3], 1.3, 1.5);
  });
  m.box(F1, F1 + 0.2, doorL - 0.2, doorL + 0.2, 0, 0.008, m.mat('#4a5568'));
  // portón del muelle
  K.roller('l', L1, 0.5, 0.52, 0.5, '#c3cbd3', { z: 0.12, open: 0.62, stripes: true });
  m.box(0.22, 0.78, L1, L1 + 0.1, 0, 0.12, A.concrete('#aab2ba')); for (const f of [0.28, 0.72]) m.box(f - 0.03, f + 0.03, L1 + 0.1, L1 + 0.125, 0.03, 0.11, m.mat('#2b303c'));
  A.door('l', L1, 1.0, 0, 0.17, 0.4, { color: '#5f7286', lamp: true });
  K.hvac(1.34, L1 + 0.14, 0, 1, 'f', 0.9);
}

/** Turquesa: nave clara con dientes de sierra, marquesina volada y tótem con reloj. */
function sawtooth(B) {
  const { c, K, m, A, level, F0, F1, L0, L1, doorL, accent, lit } = B;
  const wall = A.concrete('#e6e0d2', 0.5);
  const acc = m.mat(accent, null, { gloss: 0.3 });
  const slate = A.metal('#44535f', 0.3);
  const H = level > 1 ? 0.78 : 0.7;
  A.block(F0, F1, L0, L1, 0, H, wall, { base: A.stone('#8f98a0', 0.06), baseH: 0.08 });
  m.box(F0 - 0.01, F1 + 0.014, L0 - 0.01, L1 + 0.014, H - 0.08, H - 0.01, acc);
  storefront(B, { frame: slate });
  A.flatRoof(F0, F1, L0, L1, H, 0.06, wall, A.membrane('#9ba1a5'), slate);
  // dientes de sierra: cristal a la calle y faldón hacia atrás
  const n = level > 1 ? 3 : 2;
  const [a0, b0] = [0.26, 1.34];
  const roof = A.seam('#9fb2bd', 0.09);
  for (let i = 0; i < n; i++) {
    const s = (b0 - a0) / n;
    const [f0, f1] = [a0 + i * s, a0 + i * s + s * 0.92];
    const [l0, l1] = [0.3, L1 - 0.2];
    const h = 0.24;
    const g = m.mat('#8fc3e0', (q) => { const k = fr(q.a / 0.14) * 0.14; if (k < Math.max(0.012, A.px)) { q.r = slate.r; return; } if (lit) { q.r = K.GLOW; q.e = 5; } else if (m.night) { q.r = m.mat('#223049').r; q.t = 1.5; } else { const d = fr(q.a * 1.3 + q.b * 1.6); q.t = d < 0.2 ? 5.2 : d < 0.32 ? 4.4 : 3.2; } }, { pane: 1, snow: 0 });
    m.poly([[f1, l0, H], [f1, l1, H], [f1, l1, H + h], [f1, l0, H + h]], g, [[l0, 0], [l1, 0], [l1, h], [l0, h]], [1, 0, 0]);
    m.poly([[f0, l1, H], [f1, l1, H], [f1, l1, H + h]], wall, null, [0, 1, 0]);
    A.slope([f0, l0, H + 0.02], [f0, l1, H + 0.02], [f1 + 0.03, l1, H + h + 0.02], [f1 + 0.03, l0, H + h + 0.02], roof, slate, 0.025);
    if (level > 2) A.solar([f0 + 0.04, l0 + 0.14, H + 0.07], [0, 0.2, 0], [(f1 - f0) * 0.72, 0, h * 0.74], Math.floor((l1 - l0 - 0.3) / 0.212));
    m.mass(f0 + s * 0.4, f1, l0, l1, H, H + h * 0.8);
  }
  // marquesina
  const zm = 0.58;
  if (level > 1) { m.box(F1, F1 + 0.3, L0 - 0.04, L1 + 0.04, zm, zm + 0.045, slate, { f: acc }); m.mass(F1, F1 + 0.3, L0, L1, zm - 0.02, zm + 0.04); for (let l = L0 + 0.1; l < L1; l += 0.46) { m.tube([F1, l, zm + 0.17], [F1 + 0.26, l, zm + 0.05], 0.007, 0.007, slate, 4); if (lit) { m.box(F1 + 0.13, F1 + 0.17, l + 0.2, l + 0.24, zm - 0.008, zm, m.mat(K.GLOW, (q) => { q.e = 6; })); m.lamp([F1 + 0.15, l + 0.22, zm - 0.1], 0.9, 1.4); } } } else m.box(F1, F1 + 0.2, doorL - 0.42, doorL + 0.42, zm, zm + 0.04, slate, { f: acc });
  totem(B, { H, body: wall, trim: acc, base: A.brick('#c46a4c', '#e6cdbb'), text: 'SUPER', cap: slate });
}

/** Rojo: frente de ladrillo con pilastras, hastial en la entrada y torre del reloj. */
function brickStore(B) {
  const { c, K, m, A, level, F0, F1, L0, L1, doorL, accent, lit } = B;
  const wall = A.brick('#b9543f');
  const cream = m.mat('#efe3c8');
  const green = A.metal('#3a4a44', 0.3);
  const H = level > 1 ? 0.8 : 0.7;
  const top = A.seam('#6b4a44', 0.09);
  A.block(F0, F1, L0, L1, 0, H, wall, { base: A.stone('#b9a98c', 0.06), baseH: 0.08 });
  storefront(B, { frame: green, sill: cream, h: 0.42 });
  const n = Math.round((L1 - L0) / 0.62);
  for (let i = 0; i <= n; i++) { const l = L0 + ((L1 - L0) * i) / n; if (Math.abs(l - doorL) < 0.34) continue; m.box(F1, F1 + 0.025, l - 0.04, l + 0.04, 0, H, wall); m.box(F1, F1 + 0.034, l - 0.05, l + 0.05, H - 0.07, H - 0.04, cream); }
  const sq = [[F0, L0], [F1, L0], [F1, L1], [F0, L1]];
  K.cornice(sq, H + 0.02, cream, 0.9);
  A.flatRoof(F0, F1, L0, L1, H + 0.02, 0.08, wall, A.membrane('#8e8981'), cream);
  for (let i = 0; i < (level > 1 ? 3 : 2); i++) { const l = 0.5 + i * 0.66; if (Math.abs(l - doorL) > 0.3) K.skylight(0.36, 0.72, l - 0.22, l + 0.22, H + 0.02, 'l', 0.14); }
  K.hvac(1.14, 0.42, H + 0.02, 2, 'l', 1.1); K.duct([[1.14, 0.66], [1.14, 1.0], [0.9, 1.0]], H + 0.02); K.vent(0.3, 0.3, H + 0.02, 1.2);
  // toldos sobre los escaparates
  m.onWall('f', F1, () => { for (const [a, b] of [[L0 + 0.06, doorL - 0.38], [doorL + 0.38, L1 - 0.06]]) if (b - a > 0.25) A.awning(a, b, 0.6, 0.22, [accent, '#fff4e4'], 0.1); });
  // pórtico
  m.box(F1 - 0.2, F1 + 0.16, doorL - 0.36, doorL + 0.36, 0.56, H + 0.14, wall); m.mass(F1, F1 + 0.16, doorL - 0.36, doorL + 0.36, 0.56, H + 0.1);
  for (const s of [-1, 1]) { m.box(F1 + 0.08, F1 + 0.16, doorL + s * 0.32 - 0.04, doorL + s * 0.32 + 0.04, 0, 0.56, wall); m.box(F1 + 0.07, F1 + 0.17, doorL + s * 0.32 - 0.05, doorL + s * 0.32 + 0.05, 0, 0.08, cream); }
  A.gable(F1 - 0.3, F1 + 0.16, doorL - 0.36, doorL + 0.36, H + 0.14, 0.22, 'f', top, wall, { edge: cream, ridge: '#84605a', e: 0.05, g: 0.06 });
  K.sign('f', F1 + 0.16, doorL, 0.63, 0.62, 0.15, 'FRESCO', { bg: accent, rim: '#fff0d0', ink: '#ffffff', glow: true });
  if (level < 3) K.clock('f', F1 + 0.16, doorL, H + 0.2, 0.065);
  if (level > 2) { // torre con reloj junto a la entrada
    const l = doorL > L1 / 2 ? L1 - 0.24 : L1 - 0.24;
    const f = F1 - 0.2;
    A.block(f - 0.2, f + 0.22, l - 0.2, l + 0.2, 0, H + 0.62, wall, { quoins: cream });
    for (const [s, w, a] of [['f', f + 0.22, l], ['l', l + 0.2, f + 0.01]]) { K.clock(s, w, a, H + 0.42, 0.12); A.win(s, w, a, H + 0.04, 0.14, 0.2, { arch: true, lintel: cream, sill: cream, spill: false }); A.win(s, w, a, 0.2, 0.14, 0.3, { arch: true, lintel: cream, sill: cream }); }
    K.cornice([[f - 0.2, l - 0.2], [f + 0.22, l - 0.2], [f + 0.22, l + 0.2], [f - 0.2, l + 0.2]], H + 0.64, cream, 0.9);
    A.hip(f - 0.2, f + 0.22, l - 0.2, l + 0.2, H + 0.65, 0.34, A.scales('#6b4a44', 0.045, 0.05), { e: 0.06, edge: cream, ridge: '#84605a', gutter: false });
    m.ball([f + 0.01, l, H + 1.03], 0.025, m.mat('#e0b040', null, { gloss: 0.9 }), 6);
  }
}

/** Verde: cubierta curva de madera laminada, muro vegetal y lucernario en la cumbre. */
function woodStore(B) {
  const { c, K, m, A, level, F0, F1, L0, L1, doorL, accent, lit } = B;
  const wall = A.boards('#c99a62', 0.06);
  const stone = A.stone('#b3aea2', 0.07);
  const dark = A.metal('#3f4f46', 0.3);
  const H = level > 1 ? 0.62 : 0.56;
  const rise = level > 2 ? 0.42 : 0.3;
  A.block(F0, F1, L0, L1, 0, H, wall, { base: stone, baseH: 0.14 });
  storefront(B, { frame: dark, h: 0.4, z: 0.14 });
  // bóveda rebajada a lo largo de la fachada, con vigas a la vista
  const top = A.seam('#6f9a86', 0.1);
  const n = 12;
  const mid = (F0 + F1) / 2;
  const half = (F1 - F0) / 2 + 0.16;
  const p = (i) => { const t = -1 + (2 * i) / n; return [mid + t * half, H + 0.04 + (1 - t * t) * rise]; };
  const [a, b] = [L0 - 0.08, L1 + 0.08];
  m.group(() => { for (let i = 0; i < n; i++) { const [q, r] = [p(i), p(i + 1)]; const N = [q[1] - r[1], 0, r[0] - q[0]]; m.poly([[q[0], a, q[1]], [r[0], a, r[1]], [r[0], b, r[1]], [q[0], b, q[1]]], top, [[a, q[0]], [a, r[0]], [b, r[0]], [b, q[0]]], N); m.poly([[q[0], b, q[1]], [r[0], b, r[1]], [r[0], b, r[1] - 0.04], [q[0], b, q[1] - 0.04]], A.white, null, [0, 1, 0]); } });
  { const pts = [[F0, L1, H - 0.02]]; for (let i = 0; i <= n; i++) { const [f, z] = p(i); if (f > F0 && f < F1) pts.push([f, L1, z - 0.02]); } pts.push([F1, L1, H - 0.02]); m.poly(pts, wall, pts.map((q) => [q[0], q[2]]), [0, 1, 0]); }
  m.mass(F0 + 0.1, F1 - 0.1, L0, L1, H, H + rise * 0.7);
  const e = p(n);
  m.poly([[e[0], a, e[1] - 0.04], [e[0], b, e[1] - 0.04], [e[0], b, e[1]], [e[0], a, e[1]]], A.white, null, [1, 0, 0]);
  for (let l = L0 + 0.14; l < L1; l += 0.44) { m.tube([F1, l, H - 0.2], [e[0] - 0.02, l, e[1] - 0.05], 0.014, 0.014, A.wood('#a8713f'), 5); m.tube([F1, l, H - 0.02], [e[0] - 0.01, l, e[1] - 0.045], 0.012, 0.012, A.wood('#a8713f'), 5); }
  // lucernario de la cumbre y placas
  const z = H + 0.04 + rise;
  K.skylight(mid - 0.15, mid + 0.15, L0 + 0.16, L1 - (level > 2 ? 1.2 : 0.16), z - 0.02, 'l', 0.1);
  if (level > 1) { const q = p(8); const r = p(10); A.solar([r[0], L0 + 0.2, r[1] + 0.016], [0, 0.22, 0], [q[0] - r[0], 0, q[1] - r[1]], Math.floor((L1 - L0 - 0.4) / 0.234)); }
  // pórtico de entrada: marco de madera con planta
  m.box(F1, F1 + 0.3, doorL - 0.38, doorL + 0.38, 0.6, 0.66, A.wood('#a8713f'), { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 50), Math.floor(q.b * 50), 3) - 0.5) * 2; }) });
  for (const s of [-1, 1]) m.box(F1 + 0.22, F1 + 0.28, doorL + s * 0.34 - 0.03, doorL + s * 0.34 + 0.03, 0, 0.6, A.wood('#a8713f'));
  A.leaves([F1 + 0.16, doorL, 0.68], [0.14, 0.36, 0.05], '#5d9a48', { n: 130, leaf: 0.024, keep: Math.max(0.5, A.cover(0.3)), bloom: '#ffffff', flowers: 20 });
  K.sign('f', F1 + 0.3, doorL, 0.5, 0.5, 0.15, 'PLUS', { bg: accent, rim: '#fff4dc', ink: '#ffffff', glow: true, d: 0.02 });
  A.ivy('l', L1, 1.16, F1 - 0.04, 0.1, H, 2.2, '#ffffff');
  if (level > 2) { // linterna acristalada del café de arriba
    const gz = z + 0.02;
    const [f0, f1] = [mid - 0.3, mid + 0.42];
    const l = doorL > L1 / 2 ? [L1 - 1.1, L1 - 0.2] : [L1 - 1.1, L1 - 0.2];
    A.block(f0, f1, l[0], l[1], gz - 0.25, gz + 0.36, wall, { corners: A.white });
    K.shopfront('f', f1, (l[0] + l[1]) / 2, gz + 0.02, l[1] - l[0] - 0.12, 0.28, { goods: 'cafe', frame: dark, cols: 4 });
    K.shopfront('l', l[1], (f0 + f1) / 2, gz + 0.02, f1 - f0 - 0.12, 0.28, { goods: 'cafe', frame: dark, cols: 3 });
    m.box(f0 - 0.06, f1 + 0.12, l[0] - 0.06, l[1] + 0.08, gz + 0.36, gz + 0.4, A.white, { top: m.mat('#7fb05a', (q) => { q.s = (hash(Math.floor(q.a * 42), Math.floor(q.b * 42), 3) - 0.5) * 2.2; }) });
    for (const [x, y] of [[0.14, 0.2], [0.5, 0.3], [0.2, 0.68], [0.56, 0.72]]) A.leaves([f0 + x, l[0] + y, gz + 0.43], [0.1, 0.1, 0.05], '#5d9a48', { n: 40, leaf: 0.024, keep: A.cover(0.3) });
  }
}

/** Tótem de la esquina con reloj y rótulo. */
function totem(B, { H, body, trim, base, text, cap }) {
  const { K, m, A, level, F1, L1, doorL } = B;
  if (level < 2) { K.sign('f', F1, doorL, 0.64 + 0.0, 0.62, 0.16, text, { bg: B.accent, rim: '#ffffff', ink: '#ffffff', glow: true, d: 0.05 }); return; }
  const h = level > 2 ? H + 0.72 : H + 0.3;
  const f = F1 - 0.08;
  const l = L1 - 0.22;
  A.block(f - 0.2, f + 0.2, l - 0.2, l + 0.22, 0, h, body);
  m.box(f - 0.212, f + 0.212, l - 0.212, l + 0.232, 0, 0.3, base);
  m.box(f - 0.21, f + 0.21, l - 0.21, l + 0.23, h - 0.34, h - 0.3, trim); m.box(f - 0.23, f + 0.23, l - 0.23, l + 0.25, h, h + 0.05, cap, { top: A.membrane('#9ba1a5') });
  K.clock('f', f + 0.2, l + 0.01, h - 0.15, 0.1); K.clock('l', l + 0.22, f, h - 0.15, 0.1);
  if (level > 2) { A.win('f', f + 0.2, l + 0.01, H + 0.02, 0.22, 0.3, { cols: 3, frame: cap, trim: 0.014 }); A.win('l', l + 0.22, f, H + 0.02, 0.22, 0.3, { cols: 3, frame: cap, trim: 0.014 }); }
  K.sign('f', F1, doorL, 0.64, 0.84, 0.2, text, { bg: B.accent, rim: '#ffffff', ink: '#ffffff', glow: true, d: 0.05 });
}

function superLot({ c, K, m, A, level }, { lot, P0, slots }) {
  const { person, look } = c;
  const isle = (f0, f1, l0, l1, k = 1, kind = 'round') => {
    if (!c.free((f0 + f1) / 2, (l0 + l1) / 2, 0.3) || !c.free((f0 + f1) / 2, l1, 0.05)) return;
    m.box(f0, f1, l0, l1, 0, 0.03, m.mat('#d5d9da'), { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 60), Math.floor(q.b * 60), 3) - 0.5) * 1.6; }) }); const n = Math.max(1, Math.round((l1 - l0) / 0.75)); for (let i = 0; i < n; i++) A.tree((f0 + f1) / 2, l0 + ((i + 0.5) * (l1 - l0)) / n, k, kind); };
  const hedge = (l0, l1) => c.clear(3.67, 3.75, l0, l1, (a, b, d, e) => A.hedge(a, b, d, e, 0.15));
  K.streetLamp(2.6, P0 + 0.02, 1.15, [0.3, 1]);
  if (level > 1) K.streetLamp(2.6, 3.95, 1.15, [0.3, -1]);
  if (lot === 0) {
    hedge(P0 + 0.06, 1.62); hedge(2.58, 3.9);
    if (level < 2) { isle(3.15, 3.5, 0.2, 1.55, 1.05); isle(3.15, 3.5, 2.7, 3.85, 1.05); }
  } else if (lot === 1) {
    if (level > 1) isle(2.9, 3.03, 0.14, 1.62, 0.85, 'tall'); else { isle(3.1, 3.5, 0.2, 1.55, 1.15); isle(3.1, 3.5, 2.7, 3.85, 1.15, 'tall'); }
    c.clear(3.68, 3.75, 2.6, 3.8, (a, b, d, e) => K.planter(a, b, d, e, 0.07, m.mat('#8f9aa6'), { bloom: '#f0506a' }));
  } else if (lot === 2) {
    const q = A.metal('#3b4658', 0.3);
    const gm = m.mat('#9fd0e6', null, { noShadow: 1, glass: (k, dark) => (dark ? [[110, 140, 190], 0.25] : fr((k.l + k.z) * 2.6) < 0.25 ? [[240, 250, 254], 0.55] : [[150, 205, 226], 0.32]) });
    for (const l of [2.95, 3.6]) for (const f of [3.8, 3.95]) m.tube([f, l, 0], [f, l, 0.46], 0.009, 0.009, q, 5);
    m.poly([[3.8, 2.95, 0.05], [3.8, 3.6, 0.05], [3.8, 3.6, 0.44], [3.8, 2.95, 0.44]], gm, null, [1, 0, 0]);
    m.box(3.77, 3.98, 2.9, 3.65, 0.46, 0.49, q, { top: m.mat('#4f8f6a') }); A.bench(3.86, 3.28, 'f');
    m.tube([3.94, 3.8, 0], [3.94, 3.8, 0.52], 0.009, 0.009, q, 5); m.box(3.93, 3.95, 3.74, 3.86, 0.42, 0.54, m.mat('#2f6fd0'));
    if (c.lit) m.lamp([3.9, 3.28, 0.4], 1, 1.5);
    person(3.9, 3.1, { seed: 17, shirt: '#e8a22c' }); hedge(0.1, 1.6); if (level < 2) isle(3.15, 3.5, 0.2, 1.5, 1);
  } else {
    c.fl(1.88, 3.74, 0.06, 0.96, c.tiles('#c2906f', 0.14, 0.14, { bond: 0.5, moss: 1 }));
    K.fence([1.92, 0.96], [3.7, 0.96], 0.26, (f) => f > 2.6 && f < 2.95);
    K.pergola(1.94, 2.6, 0.14, 0.86, 0, 0.5, A.wood('#a8713f'), { vine: 1, bulbs: true });
    const bank = ['#f0506a', '#ffd23f', '#c084fc', '#ffffff', '#ff8a3c'];
    for (let i = 0; i < 3; i++) K.stand(2.0 + i * 0.2, 0.2, 0.8, [['flowers', bank[i]], ['flowers', bank[i + 1]], ['greens', '#4f9f48']], 'f', 0.14);
    for (let i = 0; i < 8; i++) A.pot(2.9 + (i % 4) * 0.2, 0.24 + Math.floor(i / 4) * 0.26, 1.2, ['#bf5f38', '#e9e4d6', '#5f8fae'][i % 3], i % 2 ? bank[i % 5] : null);
    A.tree(3.5, 0.7, 0.62, 'tall'); A.tree(3.1, 0.74, 0.5, 'blossom');
    K.sack(2.72, 0.2, 0, '#8a6a4a'); K.sack(2.72, 0.32, 0, '#8a6a4a');
    person(2.76, 0.62, { seed: 18, shirt: '#3f8f4f', hat: '#e2c079' });
    hedge(1.06, 1.62); hedge(2.58, 3.9);
    if (level < 2) isle(3.15, 3.5, 2.7, 3.85, 1);
  }
  person(3.86, 1.2, { seed: 22, shirt: '#7c5cc4' });
}
