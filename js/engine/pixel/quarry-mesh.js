/**
 * CANTERA Y ASERRADERO (5×5)
 *   granito: ladera cortada en bancos, con perforadora, bloques, grúa derrick, machacadora y cintas
 *   aserradero: nave abierta con la sierra, pilas de troncos y tablones, balsa, horno cónico y grúa
 *   gravera: bancos de arena alrededor de una laguna turquesa con su draga, y criba con tres montones
 * La entrada de camiones es l 2,3 (parking-plan.js).
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { createCropKit } from './crop-kit.js';
import { shrink } from './wreck-art.js';

export const QUARRY_LOT_DESIGNS = ['Pinos', 'Báscula', 'Acopios', 'Combustible'];

const { PI, cos, sin, abs, max, min, floor, round, hypot } = Math;
const fr = (v) => v - floor(v);

export function renderQuarry(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderQuarry({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 5, top: [[40, 47, 56], [26, 26, 26], [32, 36, 38]][kind][level - 1], walk: 0.28 });
  c.C = createCropKit(c);
  const { m, A, K, P, Y, lot, fl, truck, person, snowAt } = c;
  const [d0, d1, d2] = [['#a7a39c', '#c0bcb4', '#8f8b86'], ['#a37c55', '#bd966a', '#85623f'], ['#d6b97e', '#e6cf9c', '#bb9c62']][kind];
  const dust = A && ((f, l, x, y) => { if (snowAt(x, y, 0.9)) return [244, 248, 252, 255]; const n = hash(x, y, 14); const k = noise(f * 7, l * 7, 6); const col = n < 0.12 ? d1 : n > 0.93 ? d2 : k > 0.66 ? d2 : d0; return rgb(col); });
  fl(0.05, 4.72, 0.05, 4.95, (f, l, x, y) => ((f < 0.2 || l < 0.2 || l > 4.84 || (kind === 1 && (f < 0.9 || l > 4.4))) && noise(f * 6, l * 6, 3) > 0.3 ? null : dust(f, l, x, y)));
  // rodadas de los camiones
  fl(1.9, 4.72, 2.04, 2.56, (f, l, x, y) => (abs(abs(l - 2.3) - 0.12) < 0.035 && !snowAt(x, y, 0.8) ? rgb(d2) : dust(f, l, x, y)));
  c.drive((f, l, x, y) => dust(f, l, x, y));
  c.dust = dust;

  [granite, sawmill, gravelPit][kind](c, level);

  // rincón de la parcela: f 3,5–4,6; l 0,2–1,7
  if (lot === 0) { fl(3.5, 4.66, 0.1, 1.74, (f, l, x, y) => (noise(f * 7, l * 7, 5) > 0.24 ? c.lawnAt(f, l, x, y) : null)); for (const [f, l, k] of [[3.72, 0.34, 1.1], [4.3, 0.4, 1.25], [3.96, 0.9, 1.0], [4.44, 1.14, 1.1], [3.74, 1.42, 0.9]]) A.tree(f, l, k, 'pine'); boulder(c, 4.2, 1.5, 0.12, d0); } else if (lot === 1) {
    fl(3.5, 4.66, 0.3, 1.5, c.asphalt); m.box(3.6, 4.4, 0.5, 0.96, 0, 0.03, A.metal('#8d99a6', 0.3), { top: m.mat('#8d99a6', (q) => { q.s = fr(q.a / 0.06) < 0.3 || abs(q.b - 0.73) < 0.02 ? -0.8 : 0.1; }) }); truck(4.0, 0.73, 'dumper', '#f2a52c', { load: kind === 1 ? 'empty' : 'gravel' });
    A.block(4.2, 4.56, 1.14, 1.56, 0, 0.42, A.boards('#eef2f4'), { base: m.mat('#5b6675'), baseH: 0.06 }); A.win('f', 4.56, 1.35, 0.16, 0.2, 0.17, { lit: true, trim: 0.012 }); A.win('l', 1.56, 4.38, 0.16, 0.18, 0.17, { lit: true, trim: 0.012 }); m.box(4.16, 4.62, 1.1, 1.6, 0.42, 0.455, A.metal('#3f8f63'));
  } else if (lot === 2) for (const [f, l, k, r] of kind === 1 ? [[3.86, 0.5, '#c79a62', 0.3], [4.3, 1.1, '#8a5a38', 0.28]] : [[3.84, 0.46, '#d9c08a', 0.3], [4.3, 0.84, '#9a9fa6', 0.26], [3.86, 1.24, '#b0705a', 0.26]]) P.heapOf(f, l, r, r, r * 0.74, k, 44); else {
    m.box(3.72, 4.4, 0.36, 0.84, 0, 0.05, A.concrete('#c3c6c6')); P.bullet(4.06, 0.6, 0.05, 0.16, 0.6, '#eef2f4', 'f', '#d9402f'); for (const l of [1.16]) { m.box(4.0, 4.14, l - 0.09, l + 0.09, 0, 0.36, m.mat('#d9402f', null, { gloss: 0.4 }), { f: m.mat('#d9402f', (q) => { if (q.b > 0.22 && q.b < 0.32 && abs(q.a - l) < 0.06) { q.r = ramp7('#dfe8ee'); if (c.lit) q.e = 5; } }) }); m.path([[4.08, l + 0.09, 0.28], [4.12, l + 0.15, 0.1], [4.12, l + 0.12, 0.02]], 0.008, P.dark, 4); } Y.drum(3.72, 1.1, '#3f7fd0'); Y.drum(3.72, 1.24, '#c8503f'); Y.drum(3.84, 1.18, '#3f7fd0');
  }
  // caseta de obra, entrada y focos
  const [hf, hl] = [4.18, 3.34];
  A.block(hf - 0.24, hf + 0.24, hl - 0.36, hl + 0.36, 0.05, 0.48, Y.cladding(['#3f7fd0', '#3f8f63', '#f0812c'][kind], { rib: 0.05 }), {}); m.box(hf - 0.28, hf + 0.28, hl - 0.4, hl + 0.4, 0.48, 0.515, m.mat('#eef2f4')); A.door('f', hf + 0.24, hl - 0.18, 0.06, 0.14, 0.32, { color: '#eef2f4', lamp: false }); A.win('f', hf + 0.24, hl + 0.14, 0.2, 0.2, 0.15, { lit: true, trim: 0.012 }); A.win('l', hl + 0.36, hf, 0.2, 0.2, 0.15, { lit: true, trim: 0.012 }); K.hvac(hf, hl + 0.14, 0.515, 1, 'l', 0.7);
  if (c.night && c.o.shut) { m.ball([hf + 0.27, hl - 0.18, 0.44], 0.022, m.mat(K.GLOW, (q) => { q.e = 6; }), 5); m.lamp([hf + 0.42, hl - 0.18, 0.4], 1.1, 2.6); m.ball([4.44, 1.73, 1.265], 0.035, m.mat(K.GLOW, (q) => { q.e = 6; }), 6); m.lamp([4.1, 2.2, 0.6], 1.7, 3); } // farol de la caseta del guarda
  P.barrier(4.6, 1.94, 2.7);
  c.gateF = 4.66; c.gaps = [[1.86, 2.76]];
  for (const [p, q] of [[[4.66, 0.08], [4.66, 4.92]], [[kind === 1 ? 0.1 : 2.4, 4.92], [4.66, 4.92]]]) Y.yardFence(p, q);
  P.danger(4.68, 1.5, 0.14, 0.13); Y.flood(4.5, 4.7, 1.25, -0.5, -0.5); Y.flood(4.5, 1.72, 1.25, -0.6, 0.2);
  const vest = { vest: true, hat: '#f6c62c' };
  person(3.3, 2.7, { seed: 3, shirt: '#f0812c', ...vest }); person(4.3, 2.84, { seed: 7, shirt: '#3b6fb5', ...vest }); if (level > 1) person(3.5, 3.6, { seed: 12, shirt: '#f0812c', hat: '#eef2f7', vest: true });
  c.door = [3.1, 2.3];
  return c.finish(20);
}
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]; };

/** Piedra suelta de caras planas. */
function boulder({ m }, f, l, r, color, z = 0) { m.ball([f, l, z + r * 0.4], [r, r * 0.86, r * 0.72], m.mat(color, (q) => { q.s = noise(q.a * 3, q.b * 4, 5) > 0.6 ? -0.9 : 0.2; }), 4); }

/**
 * Ladera en bancos alrededor del foso, en la esquina del fondo. Cada banco es una L de bordes rotos:
 * ocupa hasta `a` en f y hasta `b` en l, y se va encogiendo hacia arriba.
 */
function benches(c, { n, h, a, b, Fe, Le, face, top, crown, spoil, seed = 0 }) {
  const { m } = c;
  const tops = [];
  const zs = [0]; for (let i = 0; i < n; i++) zs.push(zs[i] + h * (1 + (hash(i, 2, seed + 11) - 0.5) * 0.46)); // ningún banco mide lo mismo
  for (let i = 0; i < n; i++) {
    const k = 1 - i / (n + 0.35);
    const [ai, bi] = [a * k, b * k];
    const [fe, le] = [Fe - i * 0.34, Le - i * 0.4];
    const jag = (j, s) => (hash(j, i, seed + s) - 0.5) * 0.13;
    const P = [[0.09, 0.09], [fe, 0.09]];
    const nf = max(2, round((fe - ai) / 0.3));
    for (let j = 0; j <= nf; j++) P.push([fe - ((fe - ai - 0.18) * j) / nf + jag(j, 1) * 0.5, bi + jag(j, 2)]);
    const nl = max(2, round((le - bi) / 0.3));
    for (let j = 0; j <= nl; j++) P.push([ai + jag(j, 3), bi + 0.18 + ((le - bi - 0.18) * j) / nl + jag(j, 4) * 0.5]);
    P.push([0.09, le]);
    m.slab(P, zs[i], zs[i + 1], face, i === n - 1 ? crown : top);
    m.mass(0.1, max(0.4, ai * 0.8), 0.1, max(0.4, bi * 0.8), 0, zs[i + 1]);
    tops.push({ a: ai, b: bi, fe, le, z: zs[i + 1] });
    // derrubios al pie del corte
    if (c.S >= 4) for (let j = 0; j < 16; j++) { const t = hash(j, i, seed + 7); const on = j % 2; const [f, l] = on ? [ai + 0.18 + t * (fe - ai - 0.3), bi + 0.07 + hash(j, i, 8) * 0.07] : [ai + 0.07 + hash(j, i, 9) * 0.07, bi + 0.2 + t * (le - bi - 0.3)]; boulder(c, f, l, 0.018 + hash(j, i, 10) * 0.03, face.r, zs[i]); }
    // taludes de escombro arrimados a la pared
    for (let j = 0; j < 2; j++) { const t = 0.25 + hash(j, i, seed + 21) * 0.55; const r = 0.15 + hash(j, i, seed + 22) * 0.08; m.at([0, 0, zs[i]], () => c.P.heapOf(j ? ai + 0.04 : ai + t * (fe - ai - 0.3), j ? bi + t * (le - bi - 0.4) : bi + 0.04, r, r, h * 0.62, spoil, 40)); }
  }
  return tops;
}
const rock = (c, colors, h, drill = true) => { const R = colors.map((q) => ramp7(q)); return c.m.mat(R[0], (q) => { const w = q.b + 0.03 * sin(q.a * 5) + 0.05 * noise(q.a * 3, q.b * 2, 4); q.r = R[floor(w / 0.085 + 40) % R.length]; const n = noise(q.a * 11, q.b * 15, 6); q.s = n > 0.66 ? 0.8 : n < 0.3 ? -0.9 : 0; if (drill && fr(q.a / 0.115) < 0.1) q.s -= 1; q.s -= 0.35; }, { edge: 0.8 }); };
const ledge = (c, color, track) => { const t = ramp7(track); return c.m.mat(color, (q) => { const n = hash(floor(q.a * 70), floor(q.b * 70), 4); q.s = n > 0.86 ? 0.8 : n < 0.14 ? -0.8 : 0; if (noise(q.a * 6, q.b * 6, 8) > 0.62) { q.r = t; } }, { edge: 0.7 }); };

// ---- granito ----
function granite(c, level) {
  const { m, A, K, P, Y, truck, person } = c;
  const gs = ['#9da3ac', '#8f959f', '#adb1b6', '#848b97'];
  const h = [0.34, 0.36, 0.38][level - 1];
  const n = level + 2;
  const B = benches(c, { n, h, a: [1.7, 1.96, 2.16][level - 1], b: [1.5, 1.6, 1.66][level - 1], Fe: 3.3, Le: [3.7, 4.2, 4.6][level - 1], face: rock(c, gs, h), top: ledge(c, '#bdbab2', '#a39e94'), crown: c.Q.turf, spoil: '#a4a29e', seed: 5 });
  const up = B[n - 1];
  for (let i = 0; i < 7; i++) { const t = (i + 0.4) / 7; const s = i % 2; const [f, l] = s ? [0.24, 0.24 + t * (up.le - 0.5)] : [0.3 + t * (up.fe - 0.6), 0.24]; m.at([0, 0, up.z], () => A.tree(f, l, 0.72 + hash(i, 3, 4) * 0.34, 'pine')); }
  // perforadora en un banco y volquete en el camino
  const b1 = B[min(1, n - 1)]; const b0 = B[0];
  truck(b0.a - 0.24, 2.3, 'excavator', '#f2b32c', { z: b0.z * 19.596, extra: 0.3 }); void b1;
  m.at([2.6, b0.b - 0.2, b0.z], () => { m.box(-0.13, 0.13, -0.07, 0.07, 0.04, 0.12, m.mat('#f2b32c')); for (const s of [-0.07, 0.07]) m.box(-0.13, 0.13, s - 0.02, s + 0.02, 0, 0.05, P.dark); m.box(-0.11, 0, -0.05, 0.05, 0.12, 0.2, m.mat('#f2b32c')); m.tube([0.1, 0, 0], [0.13, 0, 0.56], 0.016, 0.014, P.steel, 5); m.tube([0.15, 0, 0], [0.18, 0, 0.56], 0.007, 0.007, P.dark, 4); });
  person(2.9, b0.b - 0.22, { seed: 16, shirt: '#f0812c', hat: '#f6c62c', vest: true }, b0.z);
  // bloques de granito cortados y grúa derrick
  const gr = m.mat('#b9bec6', (q) => { const k = hash(floor(q.a * 70), floor(q.b * 70), 9); q.s = k > 0.84 ? 1 : k < 0.16 ? -1 : 0; if (q.nz < 0.5 && fr((q.nx > 0.5 ? q.a : q.f) / 0.05) < 0.1) q.s -= 0.8; });
  const Bk = [[2.9, 3.72, 0], [2.9, 4.0, 0], [3.24, 3.84, 0], [2.9, 3.86, 0.18], [2.56, 4.5, 0], [2.9, 4.5, 0], [3.3, 4.44, 0]];
  for (const [f, l, z] of Bk.slice(0, 4 + level)) { m.box(f - 0.15, f + 0.15, l - 0.12, l + 0.12, z + 0.014, z + 0.19, gr); if (!z) for (const s of [-0.08, 0.08]) m.box(f + s - 0.015, f + s + 0.015, l - 0.12, l + 0.12, 0, 0.016, A.wood('#8a5a34')); }
  const y = m.mat('#f2b32c', null, { gloss: 0.3 }); const [df, dl] = [3.3, 4.14]; const dh = 1.3;
  m.box(df - 0.1, df + 0.1, dl - 0.1, dl + 0.1, 0, 0.1, A.concrete('#c3c6c6')); m.tube([df, dl, 0.1], [df, dl, dh], 0.035, 0.026, y, 8); P.beam([df, dl, 0.24], [2.62, dl + 0.14, 1.12], 0.045, 0.045, y); P.wire([df, dl, dh], [2.62, dl + 0.14, 1.12], 0.01); P.wire([2.62, dl + 0.14, 1.12], [2.62, dl + 0.14, 0.66], 0); P.wire([df, dl, dh], [3.9, 4.7, 0.02], 0.01); P.wire([df, dl, dh], [3.9, 3.8, 0.02], 0.01);
  m.box(2.5, 2.74, dl + 0.05, dl + 0.24, 0.46, 0.62, gr); P.wire([2.62, dl + 0.14, 0.72], [2.5, dl + 0.05, 0.62], 0); P.wire([2.62, dl + 0.14, 0.72], [2.74, dl + 0.24, 0.62], 0);
  // machacadora con cintas y montones
  const [cf, cl] = [2.62, 2.96 - 0.16]; void K;
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) m.tube([cf + x, cl + z, 0], [cf + x * 0.9, cl + z * 0.9, 0.4], 0.022, 0.022, y, 5); m.box(cf - 0.2, cf + 0.2, cl - 0.2, cl + 0.2, 0.36, 0.56, m.mat('#f2b32c', (q) => { if (q.b > 0.42 && q.b < 0.48) q.r = ramp7('#2b303c'); })); m.tube([cf, cl, 0.56], [cf, cl, 0.78], 0.2, 0.34, Y.cladding('#d99a2c', { rib: 0.07 }), 4, true, m.mat('#8f959e', (q) => { q.s = noise(q.a * 30, q.b * 30, 4) > 0.5 ? 0.8 : -0.8; })); m.mass(cf - 0.2, cf + 0.2, cl - 0.2, cl + 0.2, 0.3, 0.7);
  P.conveyor([cf + 0.1, cl + 0.1, 0.3], [cf + 0.62, cl + 0.62, 0.62], { color: '#3f7fd0', load: '#9a9fa6' }); P.heapOf(cf + 0.72, cl + 0.72, 0.24, 0.24, 0.24, '#a3a8b0', 44);
  if (level > 2) { const T = [1.96 + 0.36, 2.9, 3.2, 3.44]; void T; const q = Y.cladding('#5b87b0', { band: [0.9, 1.0], bandColor: '#eef2f4' }); const V = [3.5, 3.9, 2.84, 3.0]; void V; const W = [3.6, 4.04, 3.96, 4.66]; m.mass(...W, 0, 1.04); m.box(...W, 0.36, 1.04, q); for (const f of [W[0] + 0.04, W[1] - 0.04]) for (const l of [W[2] + 0.05, W[3] - 0.05]) m.box(f - 0.03, f + 0.03, l - 0.03, l + 0.03, 0, 0.36, P.steel); A.gable(...W, 1.04, 0.14, 'l', A.seam('#eef2f4', 0.08), q, { e: 0.04, g: 0.04 }); }
  truck(3.5, 2.3, 'dumper', '#f2a52c', { load: 'gravel' }); if (level > 1) truck(1.0 + b0.a * 0 + 2.5 - 0.66, 2.3 - 0.44, 'excavator', '#f2b32c');
}

// ---- aserradero ----
function sawmill(c, level) {
  const { m, A, K, P, Y, truck, lit, night, smoke } = c;
  const bark = m.mat('#7a5236', (q) => { const n = noise(q.a * 34, q.b * 5, 4); q.s = n > 0.64 ? 0.7 : n < 0.34 ? -1 : 0; });
  const ring = (r) => m.mat('#e0b982', (q) => { const d = hypot(q.a, q.b) / r; if (d > 0.88) { q.r = bark.r; q.s = 0; } else q.s = fr(d * 3.2) < 0.3 ? -0.8 : 0.3; });
  const log = (f, l, z, L, r, along = 'f') => m.tube(along === 'f' ? [f - L / 2, l, z + r] : [f, l - L / 2, z + r], along === 'f' ? [f + L / 2, l, z + r] : [f, l + L / 2, z + r], r, r * 0.94, bark, 10, true, ring(r));
  const stackLogs = (f, l, L, n, r, along = 'f') => { for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { const d = (j - (n - i - 1) / 2) * r * 2.04; const k = r * (0.9 + hash(i, j, floor(f * 9)) * 0.14); log(along === 'f' ? f : f + d, along === 'f' ? l + d : l, i * r * 1.74, L * (0.94 + hash(j, i, 3) * 0.1), k, along); } };
  const plank = A.wood('#d9b27c');
  const boardsOf = (f, l, W, D, k) => { for (let j = 0; j < k; j++) { const z = j * 0.085; for (const s of [-0.4, 0, 0.4]) m.box(f + s * W - 0.012, f + s * W + 0.012, l - D / 2, l + D / 2, z, z + 0.02, A.wood('#9a6a3c')); m.box(f - W / 2, f + W / 2, l - D / 2, l + D / 2, z + 0.02, z + 0.08, m.mat('#dcb47c', (q) => { const t = q.nx > 0.5 ? q.a : q.nz > 0.5 ? q.b : q.b * 2; q.s = fr(t / 0.045) < 0.16 ? -1 : hash(floor(t / 0.045), j, 5) > 0.6 ? 0.5 : 0; })); } };
  // nave abierta con la sierra
  const B = [0.9, 2.4, 0.5, level > 1 ? 2.0 : 1.72];
  const H = 0.74;
  const green = A.seam('#4f7f5a', 0.1); const post = A.wood('#8a5a38');
  m.mass(...B, 0.7, 1.0);
  m.box(B[0], B[1], B[2], B[3], 0, 0.03, A.concrete('#b9b2a4')); m.box(B[0], B[0] + 0.04, B[2], B[3], 0.03, H, A.planks('#a0703d', 0.055)); m.box(B[0], B[1], B[2], B[2] + 0.04, 0.03, H, A.planks('#a0703d', 0.055));
  for (const f of [B[0] + 0.03, (B[0] + B[1]) / 2, B[1] - 0.03]) for (const l of [B[2] + 0.03, B[3] - 0.03]) { m.box(f - 0.026, f + 0.026, l - 0.026, l + 0.026, 0.03, H, post); if (l > 1) for (const s of [-1, 1]) m.tube([f, l, H - 0.2], [f + s * 0.16, l, H - 0.01], 0.013, 0.013, post, 4); }
  m.box(B[0], B[1], B[3] - 0.05, B[3], H - 0.01, H + 0.05, post); m.box(B[1] - 0.05, B[1], B[2], B[3], H - 0.01, H + 0.05, post);
  A.gable(...B, H + 0.04, 0.42, 'f', green, A.planks('#a0703d', 0.055), { edge: m.mat('#e6d3a8'), e: 0.1, g: 0.1 }); K.sign('f', B[1] + 0.1, (B[2] + B[3]) / 2, H + 0.02, 0.9, 0.14, 'ASERRADERO', { bg: '#4a3222', ink: '#ffe2a0', glow: true, d: 0.03 });
  const sl = (B[2] + B[3]) / 2 + 0.06; for (const s of [-0.09, 0.09]) m.box(1.1, 2.9, sl + s - 0.012, sl + s + 0.012, 0.1, 0.13, P.steel); for (let f = 1.1; f < 2.95; f += 0.3) m.box(f - 0.012, f + 0.012, sl - 0.1, sl + 0.1, 0, 0.1, P.dark); log(2.5, sl, 0.13, 0.66, 0.07); boardsOf(1.3, sl, 0.3, 0.16, 1);
  m.tube([1.86, sl - 0.1, 0.24], [1.86, sl - 0.09, 0.24], 0.19, 0.19, m.mat('#dfe6ec', null, { gloss: 1 }), 20, true, m.mat('#dfe6ec', (q) => { const d = hypot(q.a, q.b) / 0.19; q.s = d > 0.88 ? (fr(Math.atan2(q.a, q.b) * 4) < 0.5 ? -1.4 : 0.4) : d < 0.2 ? -1.6 : 0; }, { gloss: 1 })); m.box(1.7, 2.02, sl - 0.3, sl - 0.12, 0.03, 0.3, m.mat('#d9402f')); if (lit) for (const f of [1.3, 2.1]) m.lamp([f, sl, 0.6], 1, 2.4, 0.6);
  // horno cónico de serrín, oxidado
  const [cf, cl] = [0.84, level > 1 ? 2.66 : 2.5]; const ch = [1.0, 1.1, 1.24][level - 1];
  m.mass(cf - 0.26, cf + 0.26, cl - 0.26, cl + 0.26, 0, ch * 0.7); m.tube([cf, cl, 0], [cf, cl, ch], 0.4, 0.15, m.mat('#a8603c', (q) => { const n = noise(q.a * 6, q.b * 5, 3); q.s = fr(q.a / 0.16) < 0.07 || fr(q.b / 0.2) < 0.06 ? -1 : n > 0.62 ? 0.7 : n < 0.34 ? -0.6 : 0; if (q.b < 0.14 && n > 0.45) { q.r = ramp7('#7a4634'); } }, { gloss: 0.1 }), 22); m.ball([cf, cl, ch], [0.15, 0.15, 0.15], m.mat('#8a8f98', (q) => { q.s = fr(q.a * 3) < 0.3 || fr(q.b * 4) < 0.3 ? -1.3 : 0.3; if (lit) { q.r = ramp7('#ff9a3c'); q.e = 4.4; } }), 9, [0, PI / 2]); smoke(cf, cl, ch + 0.16);
  P.conveyor([1.5, B[3] - 0.1, 0.26], [cf + 0.2, cl - 0.14, ch * 0.66], { color: '#8d99a6', load: '#d9b27c', w: 0.1 });
  // pilas de troncos, tablones y balsa
  stackLogs(2.9, 3.5, 0.8, level > 1 ? 5 : 4, 0.062); stackLogs(2.9, 4.24, 0.8, level > 1 ? 5 : 4, 0.06); if (level > 1) stackLogs(3.72, 4.44, 0.6, 4, 0.056);
  boardsOf(2.94, 0.5, 0.56, 0.24, 3); boardsOf(2.94, 0.86, 0.56, 0.24, 4 - (level < 2 ? 1 : 0)); boardsOf(2.9, 1.66 + 0.1, 0.5, 0.22, 2); if (level > 1) boardsOf(3.36, 1.8 - 0.1, 0.3, 0.3, 4);
  const Pn = (k) => Array.from({ length: 22 }, (_, i) => { const t = (i / 22) * 2 * PI; const r = k * (1 + 0.1 * sin(t * 3)); return [1.2 + cos(t) * 0.72 * r, 4.0 + sin(t) * 0.7 * r]; });
  m.slab(Pn(1.1), 0, 0.02, A.stone('#9a8a70', 0.07)); m.slab(Pn(1), 0, 0.024, m.mat('#3f7f9a', (q) => { const k = noise(q.f * 6 + q.l * 3, q.l * 11, 4); q.t = night ? 1.3 + (k > 0.72 ? 1 : 0) : k > 0.75 ? 4.8 : k > 0.52 ? 3.2 : 2.4; if (c.look.snow > 0.55) { q.r = ramp7('#a8cfe2'); q.t = night ? 2 : 4.6; } }, { snow: 0 }));
  for (let i = 0; i < 9; i++) { const t = hash(i, 4, 7) * 6.28; const k = hash(i, 5, 7) * 0.6; m.turn([1.2 + cos(t) * 0.68 * k, 4.0 + sin(t) * 0.66 * k, 0], 0.5 + (hash(i, 6, 7) - 0.5) * 0.9, () => m.tube([-0.2, 0, 0.024], [0.2, 0, 0.024], 0.045, 0.042, bark, 9, true, ring(0.045))); }
  // grúa de troncos
  const y = m.mat('#f2b32c', null, { gloss: 0.3 }); const [gf, gl] = [2.16, 3.06 + 0.2]; m.tube([gf, gl, 0], [gf, gl, 0.5], 0.06, 0.05, y, 9); m.box(gf - 0.1, gf + 0.1, gl - 0.08, gl + 0.08, 0.5, 0.68, y, { f: m.mat('#9fd0e6', (q) => { q.t = night ? 1.4 : 3.6; }) }); P.beam([gf, gl + 0.06, 0.66], [gf + 0.34, gl + 0.34, 1.0], 0.05, 0.05, y); P.beam([gf + 0.34, gl + 0.34, 1.0], [gf + 0.66, gl + 0.62, 0.82], 0.04, 0.04, y); m.tube([gf + 0.66, gl + 0.62, 0.66], [gf + 0.66, gl + 0.62, 0.82], 0.012, 0.012, P.dark, 4); log(gf + 0.66, gl + 0.62, 0.52, 0.56, 0.05); for (const s of [-0.05, 0.05]) m.tube([gf + 0.66 + s, gl + 0.56, 0.55], [gf + 0.66, gl + 0.62, 0.68], 0.01, 0.01, P.dark, 4);
  if (level > 2) { const G = [0.44, 0.84, 0.5, 2.0]; void G; const D = [3.3, 4.0, 3.1 - 0.16 + 0.86, 3.96]; void D; A.solar([2.3, 0.7, H + 0.3], [0, 0.0001, 0], [0, 0, 0.0001], 1); m.mass(0.36, 0.9, 1.0, 1.9, 0, 0.6); const w = A.logs ? A.planks('#8a5a38', 0.05) : post; m.box(3.24, 3.74, 2.86, 3.14, 0, 0, w); P.stack(0.5, 1.2, 1.5, 0.08, 'striped', { decks: [0.5] }); m.box(0.36, 0.84, 0.94, 1.56, 0, 0.56, Y.cladding('#4f7f5a', { rib: 0.06 })); m.box(0.33, 0.87, 0.91, 1.59, 0.56, 0.6, m.mat('#e6d3a8')); }
  void plank;
  for (const [f, l, k] of [[0.3, 0.3, 1.2], [0.34, 0.86, 1], [0.3, 2.06, 1.15], [0.28, 3.1, 1.2], [0.4, 4.66, 1.1], [1.0, 0.24, 1.05], [1.8, 0.2, 1.2], [2.6, 0.2, 1], [2.1, 4.74, 1]]) A.tree(f, l, k, 'pine');
  truck(3.5, 2.3, 'logtruck', '#3f6fd0'); if (level > 1) Y.forklift(3.5, 1.5 - 0.1, '#3f8f63');
}

// ---- gravera ----
function gravelPit(c, level) {
  const { m, A, P, truck, lit, night, look } = c;
  const gs = ['#cba768', '#bd9657', '#d9ba7e', '#ae8749'];
  const h = [0.27, 0.28, 0.3][level - 1];
  const n = [3, 3, 4][level - 1];
  const B = benches(c, { n, h, a: [1.1, 1.24, 1.36][level - 1], b: [1.0, 1.1, 1.2][level - 1], Fe: 3.3, Le: [3.9, 4.3, 4.7][level - 1], face: rock(c, gs, h, false), top: ledge(c, '#e0c48c', '#cba869'), crown: c.Q.turf, spoil: '#c9a868', seed: 9 });
  const up = B[n - 1]; for (let i = 0; i < 6; i++) { const t = (i + 0.4) / 6; const [f, l] = i % 2 ? [0.24, 0.24 + t * (up.le - 0.5)] : [0.3 + t * (up.fe - 0.6), 0.22]; m.at([0, 0, up.z], () => A.tree(f, l, 0.66 + hash(i, 3, 4) * 0.3, i % 3 ? 'pine' : 'round')); }
  // laguna turquesa
  const r0 = [0.56, 0.62, 0.68][level - 1]; const [wf, wl] = [B[0].a + 0.2 + r0, B[0].b + 0.46 + r0 * 0.96];
  const Pn = (k) => Array.from({ length: 30 }, (_, i) => { const t = (i / 30) * 2 * PI; const r = r0 * k * (1 + 0.08 * sin(t * 3 + 2) + 0.05 * sin(t * 5)); return [wf + cos(t) * r, wl + sin(t) * r * 1.04]; });
  m.slab(Pn(1.14), 0, 0.016, m.mat('#94713f', (q) => { q.s = noise(q.a * 20, q.b * 20, 3) > 0.6 ? -0.7 : 0.1; })); m.slab(Pn(1), 0, 0.022, m.mat('#2f97a0', (q) => { const d = hypot(q.f - wf, q.l - wl) / r0; const k = noise(q.f * 6 + q.l * 3, q.l * 12, 4); q.t = night ? 1.4 + (k > 0.72 ? 1 : 0) : (d > 0.8 ? 4.3 : d > 0.55 ? 3.5 : 2.5) + (k > 0.74 ? 1.1 : k > 0.55 ? 0.4 : 0); if (look.snow > 0.55) { q.r = ramp7('#a8cfe2'); q.t = night ? 2 : 4.4 + (k > 0.7 ? 0.8 : 0); } }, { snow: 0 }));
  // draga flotante con su tubería
  m.turn([wf - 0.05, wl - 0.04, 0.02], 0.5, () => { for (const s of [-0.13, 0.13]) m.box(-0.26, 0.24, s - 0.05, s + 0.05, 0, 0.07, m.mat('#d9402f', null, { gloss: 0.4 })); m.box(-0.24, 0.2, -0.17, 0.17, 0.07, 0.09, P.dark); m.box(-0.2, 0.02, -0.11, 0.11, 0.09, 0.28, m.mat('#f4f7f9', (q) => { if (q.b > 0.16 && q.b < 0.24) { q.r = ramp7(lit ? '#f9dc8c' : '#6fa6cf'); if (lit) q.e = 4.8; else q.t = night ? 1.4 : 3; } })); m.box(-0.23, 0.05, -0.14, 0.14, 0.28, 0.31, m.mat('#d9402f')); for (const s of [-0.08, 0.08]) m.tube([0.14, s, 0.09], [0.22, 0, 0.46], 0.012, 0.012, m.mat('#f2b32c'), 5); m.tube([0.1, 0, 0.16], [0.46, 0, 0.0], 0.03, 0.03, m.mat('#f2b32c'), 7); P.wire([0.22, 0, 0.46], [0.42, 0, 0.04], 0); });
  for (let i = 0; i < 9; i++) { const t = (i + 1) / 10; const [f, l] = [wf + 0.2 + t * (r0 * 0.9), wl + 0.1 + t * (r0 * 0.34) + sin(t * 5) * 0.05]; m.ball([f, l, 0.05], [0.04, 0.04, 0.03], m.mat(i % 2 ? '#f2812c' : '#f4f1e6'), 5); }
  // criba con tres cintas y sus montones
  const [cf, cl] = [3.06, 3.5]; const y = m.mat('#3f7fd0', null, { gloss: 0.3 });
  for (const [x, z] of [[-0.2, -0.24], [0.2, -0.24], [-0.2, 0.24], [0.2, 0.24]]) m.tube([cf + x, cl + z, 0], [cf + x, cl + z, 0.92], 0.022, 0.022, y, 5); for (const z of [0.36, 0.62, 0.9]) m.box(cf - 0.24, cf + 0.24, cl - 0.28, cl + 0.28, z, z + 0.03, P.dark); m.box(cf - 0.19, cf + 0.19, cl - 0.22, cl + 0.22, 0.66, 0.88, m.mat('#f2b32c', (q) => { q.s = fr(q.b / 0.05) < 0.25 ? -0.9 : 0; })); m.tube([cf, cl, 0.93], [cf, cl, 1.1], 0.15, 0.25, m.mat('#f2b32c'), 4, true, m.mat('#c9ab72', (q) => { q.s = noise(q.a * 30, q.b * 30, 4) > 0.5 ? 0.6 : -0.7; })); m.mass(cf - 0.2, cf + 0.2, cl - 0.24, cl + 0.24, 0.3, 1); A.rail([cf + 0.24, cl - 0.28], [cf + 0.24, cl + 0.28], 0.93, 0.09, 'wood', '#f2c230'); A.rail([cf - 0.24, cl + 0.28], [cf + 0.24, cl + 0.28], 0.93, 0.09, 'wood', '#f2c230'); if (lit) m.lamp([cf + 0.3, cl + 0.3, 0.8], 1.2, 2);
  P.conveyor([wf + r0 * 0.96, wl + 0.5, 0.12], [cf - 0.1, cl - 0.06, 1.16], { color: '#3f7fd0', load: '#d9bd84' });
  const R = [0.28, 0.32, 0.36][level - 1];
  for (const [f, l, col, e] of [[3.0, 4.46, '#e2c68e', [cf, cl + 0.28]], [3.74, 4.3, '#9aa0a8', [cf + 0.24, cl + 0.2]], [2.16, 4.36, '#b87a5c', [cf - 0.2, cl + 0.28]]]) { P.heapOf(f, l, R, R, R * 0.82, col, 46); P.conveyor([e[0], e[1], 0.42], [f, l, R * 0.82 + 0.2], { color: '#3f7fd0', load: col, w: 0.1 }); }
  truck(3.5, 2.3, 'dumper', '#f0812c', { load: 'sand' }); truck(wf + 0.1, B[0].b + 0.14, 'excavator', '#f2b32c'); if (level > 1) truck(3.56, 1.56, 'dumper', '#f0812c', { load: 'empty' });
  boulder(c, 3.3, 0.5, 0.1, '#cfae72'); boulder(c, 3.44, 0.7, 0.07, '#c49f64');
}
