/**
 * AGUA: torre de agua (2×2) y planta depuradora (4×4).
 *   torre: depósito de acero sobre patas con olas pintadas · hongo de hormigón con mirador acristalado ·
 *     torreón de ladrillo con reloj y cubierta de pizarra
 *   planta: balsas circulares con sus puentes giratorios · digestores con forma de huevo y cúpulas ·
 *     pabellón de luz ultravioleta con canales encendidos. El río pasa por el fondo.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { dressLot, UTILITY_LOT_DESIGNS } from './energy-mesh.js';
import { shrink } from './wreck-art.js';

export { UTILITY_LOT_DESIGNS };
const { PI, cos, sin, abs, max, min, floor, hypot } = Math;
const fr = (v) => v - floor(v);
const levelOf = (o) => max(1, min(3, o.level || 1));

export function renderWaterTower(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderWaterTower({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 2, top: [[44, 50, 58], [36, 42, 52], [42, 48, 54]][kind][level - 1], walk: 0.2 });
  const { m, A, K, Q, P, Y, fl, tiles, lit, person, night } = c;
  const [f, l] = [0.86, 0.9];
  const white = m.mat('#f4f7f9');
  const pave = tiles('#cfc9ba', 0.17, 0.17, { bond: 0.5, vary: 0.5 });
  fl(0.1, 1.8, 0.1, 1.9, (a, b, x, y) => { const d = hypot(a - f, b - l); return d < 0.72 ? pave(a, b, x, y) : d < 0.76 ? [150, 142, 126, 255] : null; }); fl(1.4, 1.8, 0.76, 1.1, pave);
  const a = P.ang(f, l);
  if (kind === 0) {
    const [Z, h, r] = [[1.36, 0.46, 0.42], [1.5, 0.52, 0.46], [1.66, 0.6, 0.52]][level - 1];
    const leg = m.mat('#e6ebef', (q) => { if (q.f + q.l < f + l - 0.02) q.s = -1.5; }, { gloss: 0.4 }); const N = 6; const rl = (z) => r * 1.14 - (r * 0.3 * z) / Z; const p = (i, z) => { const t = (i / N) * 2 * PI + 0.26; return [f + cos(t) * rl(z), l + sin(t) * rl(z), z]; };
    m.mass(f - r * 0.8, f + r * 0.8, l - r * 0.8, l + r * 0.8, Z - 0.1, Z + h + 0.2); m.mass(f - 0.12, f + 0.12, l - 0.12, l + 0.12, 0, Z);
    for (let i = 0; i < N; i++) { const b = p(i, 0); m.tube(b, [b[0], b[1], 0.07], 0.055, 0.045, A.concrete('#b9bec0'), 8); m.tube(p(i, 0.05), p(i, Z + 0.06), 0.026, 0.022, leg, 7); }
    m.group(() => { const zs = [0.05, Z * 0.36, Z * 0.7, Z]; for (let j = 1; j < zs.length; j++) for (let i = 0; i < N; i++) { m.tube(p(i, zs[j]), p(i + 1, zs[j]), 0.011, 0.011, leg, 5, false); m.tube(p(i, zs[j - 1]), p(i + 1, zs[j]), 0.007, 0.007, P.steel, 4, false); m.tube(p(i + 1, zs[j - 1]), p(i, zs[j]), 0.007, 0.007, P.steel, 4, false); } });
    m.tube([f, l, 0], [f, l, Z], 0.07, 0.07, m.mat('#3f93cf', (q) => { if (fr(q.b / 0.3) < 0.05) q.s = -1; }, { gloss: 0.5 }), 12);
    const blue = ramp7('#2f86cf'); const sky = ramp7('#7cc4ee');
    const shell = m.mat('#f4f7f9', (q) => { const x = a(q); const t = (q.z - Z) / h; const w1 = 0.34 + 0.09 * sin(x * 2 * PI * 7); const w2 = 0.56 + 0.07 * sin(x * 2 * PI * 7 + 1.7); if (t > -0.04 && t < w1) q.r = blue; else if (t >= w1 && t < w2) q.r = sky; else if (fr(x * 12) < 0.02 || (t > 0.97 && t < 1.02)) q.s = -0.7; const d = abs(fr(x - 0.125 + 0.5) - 0.5) * 2 * PI * r; const y = (q.z - Z - h * 0.77) / 0.09; if (abs(y) < 1) { const hw = 0.055 * (y < -0.1 ? Math.sqrt(max(0, 1 - ((y + 0.35) / 0.65) ** 2)) : max(0, 1 - y) * 0.86); if (d < hw) { q.r = blue; q.s = 0.8; } } if (c.o.wear >= 50 && noise(x * 30, q.z * 4, 5) > 0.66) q.r = ramp7('#b0785a'); }, { gloss: 0.7 });
    P.rev(f, l, [[Z - 0.14, r * 0.3], [Z - 0.1, r * 0.62], [Z - 0.05, r * 0.86], [Z, r]], m.mat('#2f86cf', null, { gloss: 0.6 }), 28); m.tube([f, l, Z], [f, l, Z + h], r, r, shell, 30); P.ringRail(f, l, Z + 0.01, r + 0.07, 0.09, '#f4f7f9', 0.05);
    const roof = m.mat('#2f86cf', (q) => { const t = fr(a(q) * 16); q.s = t < 0.07 ? 0.9 : t < 0.14 ? -0.8 : 0; }, { gloss: 0.5 }); P.rev(f, l, [[Z + h, r * 1.05], [Z + h + 0.08, r * 0.86], [Z + h + 0.18, r * 0.5], [Z + h + 0.25, r * 0.14]], roof, 28, roof); m.tube([f, l, Z + h + 0.25], [f, l, Z + h + 0.32], 0.05, 0.05, white, 10); m.ball([f, l, Z + h + 0.35], 0.03, P.red, 6);
    P.ladder(f + r + 0.02, l, 0.1, Z + h, [1, 0]); if (lit) for (const t of [0.2, 1.4]) { m.lamp([f + cos(t) * (r + 0.22), l + sin(t) * (r + 0.22), Z + 0.12], 1, 3.4, 0); m.ball([f + cos(t) * (r + 0.07), l + sin(t) * (r + 0.07), Z + 0.02], 0.02, m.mat(K.GLOW, (q) => { q.e = 6; }), 5); }
  } else if (kind === 1) {
    const Z = [1.16, 1.36, 1.56][level - 1]; const r = [0.46, 0.52, 0.58][level - 1];
    const conc = m.mat('#ece6d8', (q) => { const t = fr(a(q) * 16); q.s = t < 0.1 ? -0.9 : t < 0.2 ? 0.5 : 0; if (noise(a(q) * 40, q.z * 2, 3) > 0.7) q.s -= 0.4; });
    m.mass(f - r * 0.8, f + r * 0.8, l - r * 0.8, l + r * 0.8, Z, Z + 0.4); m.mass(f - 0.16, f + 0.16, l - 0.16, l + 0.16, 0, Z);
    P.rev(f, l, [[0, 0.3], [0.05, 0.24], [0.2, 0.18], [Z * 0.5, 0.14], [Z * 0.74, 0.16], [Z * 0.88, 0.24], [Z * 0.96, r * 0.7], [Z, r]], conc, 28);
    for (let i = 0; i < 3; i++) m.box(f + 0.15, f + 0.19, l - 0.035, l + 0.035, 0.44 + i * 0.22, 0.56 + i * 0.22, m.mat('#4f86b8', (q) => { if (lit) { q.r = ramp7('#f9dc8c'); q.e = 5; } else q.t = night ? 1.4 : 3; }));
    const pane = m.mat('#4f9fd0', (q) => { const x = fr(a(q) * 24); const t = (q.z - Z) / 0.24; if (x < 0.1 || t < 0.08 || t > 0.92) { q.r = ramp7('#f4f7f9'); return; } if (lit) { q.r = ramp7(hash(floor(a(q) * 24), 3, 5) < 0.8 ? '#ffe09a' : '#3a5a86'); q.e = hash(floor(a(q) * 24), 3, 5) < 0.8 ? 5 : 0; } else { q.t = (night ? 1.2 : 2.4) + (fr(a(q) * 6 + t * 0.4) < 0.3 ? 1.7 : 0); } }, { gloss: 0.6 });
    m.tube([f, l, Z], [f, l, Z + 0.24], r, r * 1.03, pane, 32); const lid = m.mat('#ddd6c4', (q) => { const d = hypot(q.f - f, q.l - l) / r; q.s = fr(a(q) * 16) < 0.04 || abs(d - 0.66) < 0.02 ? -0.8 : d > 1.0 ? 0.8 : -0.1; }); m.tube([f, l, Z + 0.24], [f, l, Z + 0.3], r * 1.12, r * 1.12, m.mat('#3f9fc0'), 32); P.rev(f, l, [[Z + 0.3, r * 1.08], [Z + 0.38, r * 0.86], [Z + 0.44, r * 0.42], [Z + 0.46, 0.05]], lid, 28, lid); P.ringRail(f, l, Z + 0.3, r * 1.1, 0.08, '#dfe5ea', 0);
    m.tube([f, l, Z + 0.46], [f, l, Z + 0.56], 0.07, 0.06, white, 12); m.tube([f, l, Z + 0.56], [f, l, Z + 0.9], 0.014, 0.005, m.mat('#f4f7f9', (q) => { if (fr(q.b / 0.12) < 0.5) q.r = ramp7('#d9402f'); }), 6); m.ball([f, l, Z + 0.91], 0.02, P.red, 5); if (level > 1) Q.dish(f + 0.2, l + 0.06, Z + 0.42, 0.1); if (level > 2) for (let i = 0; i < 8; i++) { const t = (i / 8) * 2 * PI + 0.2; m.path([[f + cos(t) * 0.18, l + sin(t) * 0.18, 0.3], [f + cos(t) * 0.24, l + sin(t) * 0.24, Z * 0.7], [f + cos(t) * r * 0.98, l + sin(t) * r * 0.98, Z]], 0.014, m.mat('#3f9fc0', (q) => { if (lit) { q.r = ramp7('#7fe8ff'); q.e = 5; } }), 6); }
    A.door('f', f + 0.2, l, 0.05, 0.16, 0.3, { color: '#3f9fc0', frame: white }); if (lit) m.lamp([f + r + 0.16, l + 0.2, Z], 0.8, 2, 0.4);
  } else {
    const Z = [1.1, 1.3, 1.46][level - 1]; const r = 0.36; const R = [0.44, 0.47, 0.5][level - 1]; const h = [0.4, 0.44, 0.5][level - 1];
    const bk = ramp7('#b8553c'); const mort = ramp7('#dcb8a0'); const cream = ramp7('#f0e2c6'); const stoneR = ramp7('#a8a090');
    const nW = 8; const bricks = (q, rad) => { const y = q.z / 0.032; const x = a(q) * 2 * PI * rad / 0.07 + (floor(y) % 2) * 0.5; if (c.S >= 4 && (fr(y) < 0.16 || fr(x) < 0.08)) { q.r = mort; q.s = -0.5; } else { q.r = bk; const n = hash(floor(x), floor(y), 7); q.s = n > 0.8 ? 0.8 : n < 0.2 ? -0.8 : 0; } };
    const arch = (q, rad, n, z0, zh, w, on) => { const u = (fr(a(q) * n + 0.5) - 0.5) * ((2 * PI * rad) / n); const z = q.z - z0; const top = zh - w; const d = z > top ? hypot(u, z - top) : abs(u); if (z < -0.02 || z > zh + 0.03) return 0; if (d < w && z > 0) { if (d > w - 0.014 || abs(u) < 0.006 || abs(z - top) < 0.007) { q.r = ramp7('#f4efe4'); q.s = 0; } else if (on) { q.r = ramp7('#ffd98a'); q.e = 4.8; } else { q.r = ramp7('#4f86b8'); q.t = (night ? 1.2 : 2.4) + (fr((u + z) * 6) < 0.3 ? 1.4 : 0); } return 1; } if (d < w + 0.03) { q.r = cream; return 1; } return 0; };
    m.mass(f - r * 0.8, f + r * 0.8, l - r * 0.8, l + r * 0.8, 0, Z + h);
    const shaft = m.mat('#b8553c', (q) => { if (q.z < 0.12) { q.r = stoneR; q.s = fr(a(q) * 16) < 0.08 || fr(q.z / 0.06) < 0.16 ? -1 : 0; return; } bricks(q, r); const k = [[0.46, 0.24], [0.46 + 0.4, 0.24]].findIndex(([z0, zh]) => arch(q, r, 6, z0, zh, 0.055, lit && hash(floor(a(q) * 6 + 0.5), floor(z0 * 10), 3) < 0.6)); void k; for (const z of [0.8, Z - 0.1]) if (abs(q.z - z) < 0.016) { q.r = cream; q.s = 0; } });
    P.rev(f, l, [[0, r * 1.14], [0.12, r * 1.1], [0.13, r], [Z - 0.08, r * 0.95]], shaft, 30);
    const corb = m.mat('#f0e2c6', (q) => { const x = fr(a(q) * 26); if (x < 0.5) { q.r = bk; q.s = -1; } }); P.rev(f, l, [[Z - 0.08, r * 0.95], [Z, R]], corb, 30);
    m.tube([f, l, Z], [f, l, Z + h], R, R, m.mat('#b8553c', (q) => { const t = (q.z - Z) / h; if (t < 0.07 || t > 0.92) { q.r = cream; q.s = t > 0.92 && fr(a(q) * 40) < 0.5 ? -0.8 : 0.2; return; } bricks(q, R); arch(q, R, nW, Z + h * 0.16, h * 0.64, 0.08, lit); }), 32);
    const sl = A.shingles('#566579'); const roof = m.mat('#566579', (q) => { const y = (q.z - Z - h) / 0.045; const x = a(q) * 46 + (floor(y) % 2) * 0.5; q.s = fr(y) < 0.2 ? -0.9 : fr(x) < 0.12 ? -0.6 : hash(floor(x), floor(y), 5) > 0.7 ? 0.7 : 0; if (c.o.wear >= 80 && hash(floor(x), floor(y), 6) > 0.86) q.r = ramp7('#8a6a50'); }); void sl;
    const rh = [0.5, 0.58, 0.68][level - 1]; P.rev(f, l, [[Z + h, R * 1.14], [Z + h + 0.07, R * 0.96], [Z + h + rh, 0.02]], roof, 30); m.tube([f, l, Z + h + rh - 0.04], [f, l, Z + h + rh + 0.2], 0.012, 0.005, A.metal('#d9a441', 0.9), 6); m.ball([f, l, Z + h + rh + 0.03], 0.028, A.metal('#d9a441', 0.9), 7);
    for (const t of [0.1, 1.47]) { const [x, y] = [f + cos(t) * R * 0.66, l + sin(t) * R * 0.66]; m.turn([x, y, Z + h + 0.06], t, () => { m.box(-0.1, 0.1, -0.055, 0.055, 0, 0.14, m.mat('#f0e2c6'), { f: m.mat('#f0e2c6', (q) => { if (abs(q.a) < 0.036 && q.b > 0.03 && q.b < 0.12) { q.r = ramp7(lit ? '#ffd98a' : '#4f86b8'); if (lit) q.e = 5; } }) }); A.gable(-0.12, 0.1, -0.055, 0.055, 0.14, 0.06, 'f', A.shingles('#566579'), m.mat('#f0e2c6'), { e: 0.02, g: 0.02, gutter: false }); }); }
    if (level > 1) m.onWall('f', f + r * 0.99, () => { m.at([l, 0.012, 1.04 + (level - 2) * 0.1], () => { m.tube([0, 0, 0], [0, 0.03, 0], 0.125, 0.125, A.metal('#8a5a34', 0.4), 20, true, m.mat('#f8f4e8', (q) => { const d = hypot(q.a, q.b) / 0.125; if (d > 0.86) { q.r = ramp7('#d9a441'); return; } if (lit) { q.r = ramp7('#fff0c0'); q.e = 5; } const g = Math.atan2(q.a, q.b); const hand = (t, L, w) => { const [u, v] = [q.a * sin(t) + q.b * cos(t), q.a * cos(t) - q.b * sin(t)]; return u > -0.01 && u < L && abs(v) < w; }; if ((d > 0.64 && fr((g / (2 * PI)) * 12 + 0.07) < 0.14) || hand(0.7, 0.05, 0.011) || hand(5.3, 0.075, 0.008)) { q.r = ramp7('#2b2f3c'); q.s = -0.6; q.e = 0; } })); }); });
    A.door('f', f + r * 1.02, l, 0.02, 0.17, 0.3, { color: '#3f6f5a', frame: m.mat('#f0e2c6'), arch: true });
  }
  // caseta de bombas con tuberías y válvulas
  const col = ['#2f86cf', '#3f9fc0', '#7a4a38'][kind];
  const [bf, bl] = [1.36, 1.5]; m.mass(bf - 0.18, bf + 0.18, bl - 0.22, bl + 0.22, 0, 0.36); m.box(bf - 0.18, bf + 0.18, bl - 0.22, bl + 0.22, 0, 0.34, kind === 2 ? A.brick('#b8553c') : m.mat('#f2f5f7')); A.door('f', bf + 0.18, bl - 0.08, 0.01, 0.13, 0.26, { color: col, lamp: false }); A.win('f', bf + 0.18, bl + 0.11, 0.13, 0.12, 0.13, { lit: true, trim: 0.01 }); A.win('l', bl + 0.22, bf, 0.13, 0.14, 0.13, { lit: true, trim: 0.01 }); A.gable(bf - 0.18, bf + 0.18, bl - 0.22, bl + 0.22, 0.34, 0.12, 'l', kind === 2 ? A.shingles('#566579') : A.seam(col, 0.07), kind === 2 ? A.brick('#b8553c') : m.mat('#f2f5f7'), { e: 0.04, g: 0.03 });
  P.pipe([[1.0, 1.1, 0.1], [1.3, 1.1, 0.1], [1.3, 1.3, 0.1]], 0.036, '#2f86cf'); P.pipe([[1.48, 0.16, 0.08], [1.48, 0.7, 0.08], [1.1, 0.7, 0.08]], 0.032, '#2f86cf'); P.valve(1.18, 1.1, 0.13); P.valve(1.48, 0.44, 0.11);
  c.gateF = 1.78; c.gaps = [[0.74, 1.14]]; for (const [p, q] of [[[1.78, 0.08], [1.78, 1.92]], [[0.08, 1.92], [1.78, 1.92]]]) Y.yardFence(p, q, 0.24); if (o.closed) P.beam([1.78, 0.74, 0.12], [1.78, 1.14, 0.12], 0.02, 0.04, P.red);
  A.bush(0.2, 0.24, 0.12, '#5ca548'); A.bush(0.24, 1.76, 0.13, '#4f9a4c');
  dressLot(c, { floods: [[1.66, 0.22, 0.86, -0.6, 0.4], [1.66, 1.82, 0.86, -0.5, -0.5]], trees: [[1.6, 0.28, 0.62, 'round'], [0.3, 1.7, 0.7, 'round']], flowers: [[1.64, 1.74, 0.2, 0.68], [1.64, 1.74, 1.2, 1.84]], signs: [[1.81, 0.4], [1.81, 1.6]] });
  person(1.6, 0.94, { seed: 4, shirt: '#3b6fb5', hat: '#f6c62c', vest: true });
  c.door = [1.7, 0.94];
  return c.finish(24);
}

// ---------------------------------------------------------------------------
// Planta depuradora
// ---------------------------------------------------------------------------
export function renderWaterPlant(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderWaterPlant({ ...o, S: 2 }), S);
  const level = levelOf(o);
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 4, top: [[18, 20, 20], [22, 24, 26], [18, 22, 32]][kind][level - 1], walk: 0.26 });
  const { m, A, K, Q, P, Y, fl, tiles, lit, night, person, truck, look } = c;
  const slabs = tiles('#cbd1d4', 0.3, 0.3, { vary: 0.3, k: 0.9 });
  const white = m.mat('#f4f7f9');
  const accent = ['#2f8fc0', '#2fa89a', '#7a5ae0'][kind];
  const gate = [1.7, 2.3];
  fl(0.62, 3.66, 1.72, 2.24, slabs); fl(1.68, 1.94, 0.2, 3.8, slabs); fl(2.9, 3.74, gate[0], gate[1], c.asphalt);
  // río con su orilla de piedra
  const edge = (l) => 0.44 + 0.03 * sin(l * 3.1) + 0.02 * sin(l * 7);
  const n = 24; m.slab([[0, 0], ...Array.from({ length: n + 1 }, (_, i) => [edge((i / n) * 4) + 0.07, (i / n) * 4]), [0, 4]], 0, 0.018, A.stone('#a8a08c', 0.08)); m.slab([[0, 0], ...Array.from({ length: n + 1 }, (_, i) => [edge((i / n) * 4), (i / n) * 4]), [0, 4]], 0, 0.022, P.waterMat('#3f8fc4'));
  if (c.S >= 4) for (let i = 0; i < 22; i++) { const l = hash(i, 1, 6) * 3.9 + 0.05; m.ball([edge(l) + 0.04 + hash(i, 2, 6) * 0.05, l, 0.02], [0.03 + hash(i, 3, 6) * 0.03, 0.03, 0.025], m.mat('#9a9486'), 4); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const l = [0.3, 1.1, 2.5, 3.1, 3.8][i]; m.tube([edge(l) + 0.02 + j * 0.018, l + (j % 2) * 0.03, 0], [edge(l) + 0.02 + j * 0.024, l + (j % 2) * 0.03, 0.14 + (j % 3) * 0.05], 0.007, 0.004, m.mat('#6fa04c'), 3, false); }
  m.box(0.46, 0.62, 1.84, 2.12, 0, 0.2, A.concrete('#c3c6c6')); P.pipe([[1.0, 1.98, 0.1], [0.44, 1.98, 0.1]], 0.05, '#3f8fc4');

  c.slabs = slabs; c.accent = accent; c.white = white;
  /** Agua en tratamiento: remolinos de burbujas. */
  const brew = (tint, foam = 0) => { const [w, ice] = [ramp7(tint), ramp7('#b8d8e6')]; return m.mat(tint, (q) => { const k = noise(q.f * 26, q.l * 26, 5); q.r = look.snow > 0.55 && !foam ? ice : w; q.t = (night ? 2 : 3) + (k > 0.66 - foam ? (night ? 1 : 1.9) : k < 0.34 ? -0.6 : 0); }, { snow: 0 }); };
  /** Balsa circular con canal, puente giratorio y columna central. */
  c.basin = (f, l, r, tint, turn, h = 0.15) => {
    const conc = A.concrete('#d9dcd8', 0.24, 0.2); const w = ramp7('#d9dcd8'); const br = brew(tint); const d0 = ramp7('#5fb4c8');
    fl(f - r * 1.2, f + r * 1.2, l - r * 1.2, l + r * 1.2, (a, b, x, y) => (hypot(a - f, b - l) < r * 1.16 ? slabs(a, b, x, y) : null)); m.mass(f - r * 0.7, f + r * 0.7, l - r * 0.7, l + r * 0.7, 0, h);
    m.tube([f, l, 0], [f, l, h], r, r, conc, 36, true, m.mat('#d9dcd8', (q) => { const d = hypot(q.a, q.b) / r; if (d > 0.93) { q.r = w; q.s = 0.5; return; } if (d > 0.84) { q.r = d0; q.t = night ? 1.4 : d > 0.9 ? 1.8 : 3.2; return; } if (d > 0.79) { q.r = w; q.s = fr((Math.atan2(q.b, q.a) / (2 * PI)) * 60) < 0.4 ? -0.9 : 0.4; return; } const wv = fr(d * 6 - noise(q.a * 5, q.b * 5, 3) * 0.5); const arm = fr((Math.atan2(q.b, q.a) - turn) / (2 * PI)); q.r = ramp7(look.snow > 0.55 ? '#b8d8e6' : tint); q.t = (night ? 1.6 : 2.7) + (wv < 0.16 ? 1 : wv > 0.8 ? -0.5 : 0) + (arm > 0.86 && noise(q.a * 30, q.b * 30, 5) > 0.45 ? (night ? 0.8 : 1.6) : 0) - (d > 0.7 && q.a + q.b < 0 ? 0.9 : 0); void br; }, { snow: 0 }));
    P.ringRail(f, l, h, r * 1.0, 0.08, '#f2c230', 0); m.tube([f, l, h - 0.03], [f, l, h + 0.1], r * 0.14, r * 0.12, m.mat('#f2b32c'), 14); m.ball([f, l, h + 0.1], [r * 0.12, r * 0.12, 0.05], m.mat('#f2b32c'), 8, [0, PI / 2]);
    m.turn([f, l, h + 0.03], turn, () => { m.box(0, r, -0.03, 0.03, 0, 0.02, P.dark); for (const s of [-0.03, 0.03]) { m.tube([0.05, s, 0.09], [r, s, 0.09], 0.007, 0.007, m.mat('#f2c230'), 4, false); for (let x = 0.06; x < r; x += 0.09) m.tube([x, s, 0.02], [x, s, 0.09], 0.005, 0.005, m.mat('#f2c230'), 3, false); } m.box(r - 0.05, r + 0.03, -0.05, 0.05, 0, 0.07, m.mat('#3f8fc4')); });
  };
  /** Tanques rectangulares de aireación, con burbujas y pasarelas. */
  c.tanks = (f0, f1, l0, l1, a, b, tint, glow) => {
    const conc = A.concrete('#d9dcd8', 0.24, 0.2); const h = 0.16; const w = 0.035; const br = brew(tint, 0.16); const wr = ramp7('#d9dcd8'); const [df, dl] = [(f1 - f0) / a, (l1 - l0) / b]; m.mass(f0, f1, l0, l1, 0, h);
    m.box(f0, f1, l0, l1, 0, h, conc, { top: m.mat('#d9dcd8', (q) => { const [x, y] = [fr((q.a - f0) / df) * df, fr((q.b - l0) / dl) * dl]; const e = min(x, df - x, y, dl - y); if (e < w) { q.r = wr; q.s = e > w * 0.8 ? -0.8 : 0.5; return; } br.fn(q); q.r = ramp7(tint); if (e < w * 1.7) q.t -= 1.2; if (glow) { q.r = ramp7(glow); if (lit) { q.e = 4.4 + (q.t > 3 ? 1.4 : 0); q.t = undefined; } else if (!night) q.t += 0.4; } }, { snow: 0 }) });
    A.rail([f1 - 0.01, l0], [f1 - 0.01, l1], h, 0.08, 'wood', '#f2c230'); A.rail([f0, l1 - 0.01], [f1, l1 - 0.01], h, 0.08, 'wood', '#f2c230');
    for (let i = 1; i < b; i += 2) P.pipe([[f0 + 0.02, l0 + i * dl, h + 0.03], [f1 - 0.02, l0 + i * dl, h + 0.03]], 0.014, '#3f8fc4', { flange: false });
  };
  [roundBasins, eggs, ultraviolet][kind](c, level);

  // entrada, valla y seto
  c.gateF = 3.66; c.gaps = [[gate[0] - 0.05, gate[1] + 0.05]]; for (const [p, q] of [[[3.66, 0.08], [3.66, 3.92]], [[0.6, 3.92], [3.66, 3.92]]]) Y.yardFence(p, q, 0.28);
  A.hedge(3.5, 3.6, 0.2, 1.4, 0.12); A.hedge(3.5, 3.6, 2.6, 3.8, 0.12); P.barrier(3.6, gate[0], gate[1]);
  K.sign('f', 3.6, 1.0, 0.12, 0.7, 0.15, 'AGUAS', { bg: accent, ink: '#ffffff', glow: true, d: 0.05 });
  truck(3.2, 2.0, 'van', '#f4f7f9', { lights: lit });
  for (const [f, l, k] of [[0.74, 0.18, 0.9], [0.72, 3.8, 1], [3.4, 0.2, 0.8]]) A.tree(f, l, k, 'round');
  dressLot(c, { floods: [[3.42, 2.5, 1.1, -0.6, 0.2], [1.8, 0.14, 1.1, 0.2, 0.6], [3.4, 3.8, 1.1, -0.5, -0.5]], trees: [[3.36, 3.76, 0.85, 'blossom'], [1.8, 3.82, 0.9, 'round'], [1.8, 0.16, 0.9, 'blossom']], flowers: [[3.4, 3.48, 0.34, 1.4], [3.4, 3.48, 2.6, 3.6]], signs: [[3.69, 2.7], [3.69, 0.3], [2.0, 2.3]] });
  const vest = { vest: true, hat: '#f6c62c' }; person(1.8, 2.3, { seed: 3, shirt: '#3b6fb5', ...vest }); person(3.0, 1.66, { seed: 8, shirt: '#f4f7f9', hat: '#eef2f7' }); if (level > 1) person(1.82, 1.2, { seed: 12, shirt: '#f0812c', ...vest });
  void white;
  c.door = [3.1, 2.0];
  return c.finish(10);
}

/** Edificio de control de dos plantas con azotea verde y una gota de cristal. */
function control(c, f0, f1, l0, l1, drop = true) {
  const { m, A, K, Q, lit, accent } = c; const cu = Q.curtain({ z0: 0, fh: 0.36, cell: 0.14, tint: '#6fb4dc', frame: '#ffffff', band: 0.09, share: 0.6 }); m.mass(f0, f1, l0, l1, 0, 0.76); m.box(f0, f1, l0, l1, 0, 0.72, c.white, { f: cu, l: cu }); m.box(f0 - 0.05, f1 + 0.08, l0 - 0.05, l1 + 0.07, 0.72, 0.77, m.mat(accent), { top: Q.turf }); m.box(f0 - 0.02, f1 + 0.03, l0 - 0.02, l1 + 0.03, 0.35, 0.39, c.white); Q.entrance('f', f1, (l0 + l1) / 2, 0.01, 0.2, 0.3); A.solar([f1 - 0.06, l0 + 0.06, 0.79], [0, 0.11, 0], [-0.13, 0, 0.07], 3); K.hvac(f0 + 0.2, l1 - 0.2, 0.77, 1, 'l', 0.8);
  if (drop) { const [f, l, z] = [f1 - 0.2, l1 - 0.22, 0.78]; const dm = m.mat('#4fb4e8', (q) => { q.s = fr(q.a * 2 + q.b) < 0.2 ? 1.2 : 0; if (lit) q.e = 4.6; }, { gloss: 1 }); m.group(() => { m.ball([f, l, z + 0.12], 0.12, dm, 12); m.tube([f, l, z + 0.18], [f, l, z + 0.38], 0.104, 0.004, dm, 16, false); }); }
}
function roundBasins(c, level) {
  const { m, A, P, K } = c;
  c.basin(1.12, 0.92, 0.48, '#3fa39a', 0.6); c.basin(1.12, 3.02, 0.48, '#3fa39a', 1.1); if (level > 1) c.basin(2.52, 3.16, 0.52, '#3f9fc4', 2.2); if (level > 2) c.basin(2.98, 0.62, 0.32, '#3f9fc4', 0.3, 0.2);
  c.tanks(2.0, level > 2 ? 2.56 : 2.86, 0.3, 1.5, level > 2 ? 2 : 3, 4, '#8a9a5a'); control(c, 2.04, 2.56, level > 1 ? 2.3 : 2.5, level > 1 ? 2.62 + 0.0 : 3.5, level < 2);
  P.pipe([[1.12, 1.4, 0.08], [1.12, 1.76, 0.08]], 0.04, '#3f8fc4'); P.pipe([[1.12, 2.2, 0.08], [1.12, 2.56, 0.08]], 0.04, '#3f8fc4'); P.pipe([[1.6, 1.0, 0.08], [1.98, 1.0, 0.08]], 0.04, '#3fa88a'); P.pipe([[1.6, 2.9, 0.08], [1.78, 2.9, 0.08], [1.78, 2.3, 0.08]], 0.04, '#3f8fc4'); P.valve(1.12, 1.56, 0.11); P.valve(1.12, 2.4, 0.11);
  if (level < 2) { A.flowers(2.9, 3.3, 2.7, 3.6, ['#3f9fe0', '#ffffff', '#b79af0'], 60); A.bench(2.8, 3.1, 'l'); } void K; void m;
}
function eggs(c, level) {
  const { m, A, P, K, Q, lit } = c;
  const N = level + 1; const h = [1.1, 1.2, 1.3][level - 1]; const r = 0.38;
  const ls = Array.from({ length: N }, (_, i) => 0.62 + i * (N > 3 ? 0.88 : 1.0));
  const egg = (f, l) => { const k = c.S < 4 ? 8 : 16; const prof = Array.from({ length: k + 1 }, (_, i) => { const t = i / k; return [h * t, t < 0.02 ? r * 0.62 : t > 0.99 ? 0.07 : r * (0.62 + 0.38 * sin(min(1, t / 0.42) * PI * 0.5)) * (t > 0.42 ? Math.sqrt(max(0.03, 1 - ((t - 0.42) / 0.6) ** 2)) : 1)]; }); const a = P.ang(f, l); m.mass(f - r * 0.7, f + r * 0.7, l - r * 0.7, l + r * 0.7, 0, h * 0.9); m.tube([f, l, 0], [f, l, 0.06], r * 0.86, r * 0.84, A.concrete('#b9bec0'), 26); P.rev(f, l, prof, m.mat('#dbe3e8', (q) => { const row = floor(q.z / 0.13); const x = a(q) * 18 + (row % 2) * 0.5; q.s = fr(q.z / 0.13) < 0.08 || fr(x) < 0.05 ? -0.9 : hash(floor(x), row, 4) > 0.72 ? 0.5 : 0; if (q.z > h * 0.13 && q.z < h * 0.17) q.r = ramp7('#2fa89a'); if (c.o.wear >= 50 && hash(floor(x), row, 8) > 0.86) q.r = ramp7('#b58a6a'); }, { gloss: 0.9 }), 30, c.white); m.tube([f, l, h], [f, l, h + 0.1], 0.07, 0.06, m.mat('#2fa89a'), 12); };
  for (const l of ls) egg(1.14, l); const lE = ls[N - 1];
  m.box(1.1, 1.18, ls[0] - 0.16, lE + 0.16, h + 0.02, h + 0.045, P.dark); for (const f of [1.1, 1.18]) A.rail([f, ls[0] - 0.16], [f, lE + 0.16], h + 0.045, 0.09, 'wood', '#f2c230');
  // torre de escaleras
  const tl = N > 3 ? 1.94 - 0.44 + 0.0 : ls[0] + (ls[1] - ls[0]) / 2; const [tf] = [1.42]; m.mass(tf - 0.1, tf + 0.1, tl - 0.1, tl + 0.1, 0, h); m.box(tf - 0.1, tf + 0.1, tl - 0.1, tl + 0.1, 0, h + 0.2, Q.curtain({ z0: 0, fh: 0.22, cell: 0.1, tint: '#6fc4bc', frame: '#ffffff', band: 0.03, share: 0.62 })); m.box(tf - 0.12, tf + 0.12, tl - 0.12, tl + 0.12, h + 0.2, h + 0.23, m.mat('#2fa89a')); m.box(1.18, tf - 0.1, tl - 0.05, tl + 0.05, h + 0.02, h + 0.045, P.dark);
  for (const l of ls) P.pipe([[1.14 + r * 0.72, l + 0.06, 0.12], [1.66, l + 0.06, 0.12]], 0.03, '#2fa89a', { flange: false }); P.pipe([[1.66, ls[0], 0.12], [1.66, lE + 0.1, 0.12]], 0.036, '#2fa89a');
  // cúpulas de gas y de cubierta
  const dome = (f, l, rr, col) => { const a = P.ang(f, l); m.mass(f - rr * 0.7, f + rr * 0.7, l - rr * 0.7, l + rr * 0.7, 0, rr * 0.6); m.tube([f, l, 0], [f, l, 0.16], rr, rr, A.concrete('#d9dcd8', 0.24, 0.2), 32); m.ball([f, l, 0.16], [rr * 0.97, rr * 0.97, rr * 0.6], m.mat(col, (q) => { const t = fr(a(q) * 14); q.s = t < 0.06 ? -1 : t < 0.12 ? 0.8 : 0; if (lit && q.z < 0.2) { q.r = ramp7('#8dffe6'); q.e = 4.6; } }, { gloss: 0.5 }), 14, [0, PI / 2]); m.tube([f, l, 0.16 + rr * 0.58], [f, l, 0.2 + rr * 0.6], 0.05, 0.05, P.dark, 10); };
  dome(2.36, 0.72, 0.44, '#f4f7f9'); if (level > 1) dome(2.4, 1.36 + 0.0 + 1.9, 0.5, '#2fa89a'); if (level > 2) dome(3.06, 0.56, 0.26, '#2fa89a');
  if (level > 1) { c.tanks(2.0, 2.66, 1.24, 1.56, 3, 1, '#3f9fc4'); control(c, 2.06, 2.56, 2.32, 2.66, false); } else { c.tanks(2.0, 2.66, 1.24, 1.56, 3, 1, '#3f9fc4'); control(c, 2.1, 2.7, 2.5, 3.5); }
  if (level < 3) A.flowers(2.96, 3.3, 0.4, 1.3, ['#2fc4b0', '#ffffff', '#ffd23f'], 60); void K;
}
function ultraviolet(c, level) {
  const { m, A, K, P, Q, lit, smoke } = c;
  // pabellón de bóveda acristalada con las lámparas dentro
  const G = [0.72, 1.56, 0.3, level > 1 ? 1.64 : 1.34]; const vio = m.mat('#7a5ae0', null, { gloss: 0.4 });
  const gl = Q.curtain({ z0: 0, fh: 0.52, cell: 0.13, tint: '#7f7fe0', frame: '#f4f7f9', band: 0.05, share: 0.6, hall: true });
  const glow = m.mat(gl.r, (q) => { gl.fn(q); if (lit && q.b > 0.08 && fr(q.a / 0.13) > 0.16) { q.r = ramp7(fr(q.b / 0.13) < 0.5 ? '#a98aff' : '#7fd8ff'); q.e = 4.8; } }, { pane: gl.pane, gloss: 0.4 });
  m.mass(...G, 0, 0.56); m.box(...G, 0, 0.5, c.white, { f: glow, l: glow }); P.barrel(...G, 0.5, 0.34, 'l', A.seam('#e6ebf4', 0.09), glow, vio, 0.07); for (let i = 0; i < (level > 1 ? 3 : 2); i++) K.vent(1.14, 0.56 + i * 0.4, 0.8, 1.2); if (lit) m.lamp([1.8, 0.9, 0.4], 1, 1.8);
  // canales ultravioleta encendidos
  c.tanks(2.0, 2.9, 0.3, 1.5, 1, level > 1 ? 6 : 4, '#3f9fc4', '#8f7af0'); for (let i = 0; i < (level > 1 ? 6 : 4); i++) { const l = 0.3 + (i + 0.5) * (1.2 / (level > 1 ? 6 : 4)); m.box(2.16, 2.34, l - 0.06, l + 0.06, 0.14, 0.3, c.white, { f: m.mat('#f4f7f9', (q) => { if (abs(q.a - l) < 0.035 && q.b > 0.2) { q.r = ramp7(lit ? '#c8a8ff' : '#7a5ae0'); if (lit) q.e = 6; } }) }); }
  // filtros de membrana: haces de tubos blancos y azules
  const skid = (f, l) => { m.box(f - 0.26, f + 0.26, l - 0.13, l + 0.13, 0, 0.04, P.dark); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) m.tube([f - 0.24, l - 0.08 + i * 0.08, 0.1 + j * 0.085], [f + 0.24, l - 0.08 + i * 0.08, 0.1 + j * 0.085], 0.034, 0.034, j % 2 ? m.mat('#4f8fe0', null, { gloss: 0.6 }) : m.mat('#f4f7f9', null, { gloss: 0.6 }), 9); for (const s of [-0.2, 0.2]) for (const t of [-0.125, 0.125]) m.box(f + s - 0.012, f + s + 0.012, l + t - 0.01, l + t + 0.01, 0, 0.44, m.mat('#f2c230')); };
  for (let i = 0; i < level + 1; i++) skid(1.1, 2.56 + i * 0.36);
  // depósitos y control
  const tk = (f, l, h) => { const a = P.ang(f, l); m.mass(f - 0.14, f + 0.14, l - 0.14, l + 0.14, 0, h); m.tube([f, l, 0], [f, l, h], 0.19, 0.19, m.mat('#f4f7f9', (q) => { if (q.z > h * 0.62 && q.z < h * 0.8) q.r = ramp7('#7a5ae0'); else if (fr(a(q) * 10) < 0.04) q.s = -0.7; }, { gloss: 0.6 }), 20); m.ball([f, l, h], [0.19, 0.19, 0.1], m.mat('#dfe5ee', null, { gloss: 0.6 }), 9, [0, PI / 2]); };
  tk(2.14, 2.56, 0.62); tk(2.14, 3.0, 0.62); if (level > 1) tk(2.14, 3.44, 0.76); control(c, 2.64, 3.18, 2.56, 3.5);
  P.pipe([[1.66, 0.6, 0.1], [1.66, 3.4, 0.1]], 0.036, '#7a5ae0'); P.pipe([[1.4, 2.56, 0.1], [1.66, 2.56, 0.1]], 0.03, '#3f8fc4'); P.pipe([[1.66, 3.0, 0.1], [1.96, 3.0, 0.1]], 0.03, '#3f8fc4'); P.valve(1.66, 2.3, 0.14);
  if (level > 2) { // torre de ozono: columna de cristal con burbujas
    const [f, l, h] = [0.94, 1.98 + 0.14, 1.66]; const a = P.ang(f, l); m.mass(f - 0.14, f + 0.14, l - 0.14, l + 0.14, 0, h); m.tube([f, l, 0], [f, l, 0.14], 0.24, 0.22, A.concrete('#c3c6cc'), 22); m.tube([f, l, 0.14], [f, l, h], 0.17, 0.17, m.mat('#8fb4f4', (q) => { const k = hash(floor(a(q) * 26), floor(q.z / 0.034), 5); const [bx, bz] = [fr(a(q) * 26) - 0.5, fr(q.z / 0.034) - 0.5]; const b = k > 0.7 && hypot(bx, bz) < 0.2 + (k - 0.7); q.r = ramp7(b ? '#e6f4ff' : q.z > 1.1 ? '#a98aff' : '#7f9af4'); q.s = b ? 1 : 0; if (lit) q.e = b ? 6 : 4.4; }, { gloss: 1 }), 22); for (const z of [0.14, 0.64, 1.14, h]) m.tube([f, l, z - 0.03], [f, l, z + 0.03], 0.2, 0.2, c.white, 22); P.ringRail(f, l, h + 0.03, 0.2, 0.08, '#f2c230', 0); m.ball([f, l, h + 0.04], [0.15, 0.15, 0.1], vio, 9, [0, PI / 2]); smoke(f, l, h + 0.16, { s: 0.5 }); if (lit) m.lamp([f + 0.3, l + 0.2, 0.7], 0.9, 2.2);
  }
}
