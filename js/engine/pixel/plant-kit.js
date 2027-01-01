/**
 * PIEZAS DE PLANTA INDUSTRIAL
 * Lo que comparten fábricas, silos, centrales y depuradoras: chimeneas, silos, tuberías con bridas, cintas
 * transportadoras, naves de sierra y de bóveda, torres eléctricas con sus cables, garita con barrera y cultivos.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';

const { PI, cos, sin, hypot, max, min, abs, floor, round } = Math;
const fr = (v) => v - floor(v);

export function createPlantKit(c) {
  const { m, A, K, Y, lit, night, quiet, S, o } = c;
  const { mat, box, tube, ball, path, group, poly, at, slab } = m;
  const far = S < 4;
  const px = 1 / (22.6 * S);
  const thin = (r) => max(r, px * 0.55);
  const steel = A.metal('#aeb9c4', 0.5);
  const dark = A.metal('#3f4957', 0.3);
  const red = mat('#ff5a46', (q) => { if (lit) q.e = 6; });

  /** Dibuja con el eje x a lo largo de p → q; `draw` recibe el largo. Sirve para cintas y vigas inclinadas. */
  const along = (p, q, draw) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const L = hypot(...d);
    const x = d.map((v) => v / L);
    const k = hypot(x[0], x[1]) || 1;
    const y = [-x[1] / k, x[0] / k, 0];
    at(p, () => draw(L), x, y, [-x[2] * y[1], x[2] * y[0], x[0] * y[1] - x[1] * y[0]]);
  };
  const beam = (p, q, w, h, material) => along(p, q, (L) => box(0, L, -w / 2, w / 2, -h / 2, h / 2, material));

  /** Escalera de gato con su jaula, por fuera de (f, l); `dir`: hacia dónde sale. */
  const ladder = (f, l, z0, z1, dir = [1, 0]) => {
    if (far) return;
    const [a, b] = [-dir[1] * 0.032, dir[0] * 0.032];
    group(() => {
      for (const s of [-1, 1]) tube([f + a * s, l + b * s, z0], [f + a * s, l + b * s, z1 + 0.06], 0.006, 0.006, dark, 4, false);
      for (let z = z0 + 0.05; z < z1; z += 0.06) tube([f - a, l - b, z], [f + a, l + b, z], 0.004, 0.004, dark, 3, false);
      for (let z = z0 + 0.36; z < z1; z += 0.16) path([[f - a, l - b, z], [f - a + dir[0] * 0.07, l - b + dir[1] * 0.07, z], [f + a + dir[0] * 0.07, l + b + dir[1] * 0.07, z], [f + a, l + b, z]], 0.004, dark, 3);
    });
  };
  /** Anillo de barandilla alrededor de un depósito. */
  const ringRail = (f, l, z, r, h = 0.09, color = '#f2c230', floorW = 0.05) => {
    const q = mat(color);
    if (floorW) tube([f, l, z - 0.018], [f, l, z], r, r, dark, 18);
    if (far) return;
    const n = max(8, round(r * 46));
    const p = (i, k) => [f + cos((i / n) * 2 * PI) * (r - 0.01), l + sin((i / n) * 2 * PI) * (r - 0.01), z + k];
    group(() => { for (let i = 0; i < n; i++) { tube(p(i, 0), p(i, h), 0.005, 0.005, q, 3, false); tube(p(i, h), p(i + 1, h), 0.0065, 0.0065, q, 4, false); tube(p(i, h * 0.5), p(i + 1, h * 0.5), 0.004, 0.004, q, 3, false); } });
  };

  /** Chimenea. kind: 'brick' (con basamento y corona), 'striped' (roja y blanca) o 'steel'. */
  const stack = (f, l, h, r, kind = 'brick', q = {}) => {
    const z0 = q.z || 0;
    const r1 = r * (kind === 'brick' ? 0.68 : kind === 'striped' ? 0.72 : 1);
    const at2 = (z) => r + (r1 - r) * ((z - z0) / h);
    let wall;
    if (kind === 'brick') { const b = A.brick(q.color || '#a8553c', '#cdb59c'); wall = mat(b.r, (k) => { b.fn(k); const t = k.b / h; if ((t > 0.8 && t < 0.86) || (t > 0.9 && t < 0.93)) { k.r = ramp7('#ead9b8'); } if (t > 0.965) { k.s -= 1.6; } }); } else if (kind === 'striped') wall = mat('#eef0f1', (k) => { const t = k.b / h; if (t > 0.5 && fr((t - 0.5) / 0.2) < 0.5) k.r = ramp7('#d9402f'); if (t > 0.97) k.s -= 1.4; if (fr(k.b / 0.12) < 0.06) k.s -= 0.7; }, { gloss: 0.1 });
    else wall = mat(q.color || '#c3ccd5', (k) => { if (fr(k.b / 0.2) < 0.06) k.s -= 1; if (k.b / h > 0.95) k.s -= 1.2; }, { gloss: 0.6 });
    m.mass(f - r, f + r, l - r, l + r, z0, z0 + h);
    if (kind === 'brick') { box(f - r * 1.45, f + r * 1.45, l - r * 1.45, l + r * 1.45, z0, z0 + 0.22, A.brick(q.color || '#a8553c', '#cdb59c')); box(f - r * 1.6, f + r * 1.6, l - r * 1.6, l + r * 1.6, z0 + 0.22, z0 + 0.25, mat('#ead9b8')); }
    const hole = mat('#2a2c36', (k) => { const d = hypot(k.a, k.b) / r1; if (d > 0.74) { k.r = wall.r; k.s = 0.5; } else k.s = d < 0.5 ? -1 : 0; }, { snow: 0 });
    tube([f, l, z0], [f, l, z0 + h], r, r1, wall, 18, true, hole);
    if (kind === 'brick') { tube([f, l, z0 + h - 0.13], [f, l, z0 + h - 0.06], r1 * 1.02, r1 * 1.22, mat('#ead9b8'), 18, false); tube([f, l, z0 + h - 0.06], [f, l, z0 + h + 0.005], r1 * 1.22, r1 * 1.22, wall, 18, true, hole); } else tube([f, l, z0 + h - 0.05], [f, l, z0 + h + 0.004], r1 * 1.1, r1 * 1.1, dark, 18, true, hole);
    if (kind !== 'brick') for (const t of q.decks || [0.55]) { ringRail(f, l, z0 + h * t, at2(z0 + h * t) + 0.055, 0.08); ladder(f + at2(z0 + h * t) + 0.012, l, z0 + 0.02, z0 + h * t, [1, 0]); }
    if (q.beacon !== false && h > 1.2) for (const a of [0.3, 1.9]) { const z = z0 + h * 0.95; ball([f + cos(a) * r1 * 1.2, l + sin(a) * r1 * 1.2, z], 0.018, red, 5); }
    if (q.smoke !== false) c.smoke(f, l, z0 + h + 0.03, q.puff || {});
  };

  /** Silo de chapa nervada con tejado cónico. `band`: color de la franja. */
  const silo = (f, l, r, h, q = {}) => {
    const z0 = q.z || 0;
    const [body, band] = [ramp7(q.color || '#d3dae0'), q.band && ramp7(q.band)];
    m.mass(f - r * 0.9, f + r * 0.9, l - r * 0.9, l + r * 0.9, z0, z0 + h);
    const wall = mat(body, (k) => { const g = fr(k.b / 0.05); k.s = g < 0.22 ? -0.75 : g > 0.75 ? 0.35 : 0; if (fr(k.a / 0.28) < 0.03) k.s -= 0.9; if (band && k.b > h * 0.7 && k.b < h * 0.83) { k.r = band; } if (c.o.wear >= 50 && noise(k.a * 6, k.b * 2.5, c.seed) > 0.68) { k.r = ramp7('#a8765a'); } }, { gloss: 0.35 });
    if (q.legs) for (const t of [0.5, 1.6, 2.7, 3.6, 4.6, 5.7]) tube([f + cos(t) * r * 0.86, l + sin(t) * r * 0.86, 0], [f + cos(t) * r * 0.86, l + sin(t) * r * 0.86, z0 + 0.06], 0.014, 0.014, steel, 5);
    else tube([f, l, 0], [f, l, 0.05], r * 1.08, r * 1.06, A.concrete('#c3c6c6'), 20);
    if (q.hopper) tube([f, l, z0 - q.hopper], [f, l, z0], r * 0.16, r, wall, 18, true);
    tube([f, l, z0], [f, l, z0 + h], r, r, wall, 22);
    const roof = mat(q.roof || '#bcc6cf', (k) => { const t = fr((k.a / (2 * PI * r)) * 14); k.s = t < 0.1 ? 0.9 : t < 0.2 ? -0.9 : 0; }, { gloss: 0.4 });
    const rise = q.rise || r * 0.55;
    tube([f, l, z0 + h], [f, l, z0 + h + rise], r * 1.05, r * 0.14, roof, 22);
    tube([f, l, z0 + h + rise], [f, l, z0 + h + rise + 0.05], r * 0.17, r * 0.17, dark, 10);
    if (q.ladder !== false) ladder(f + r + 0.01, l, 0.06, z0 + h, [1, 0]);
    return z0 + h + rise + 0.05;
  };

  /** Tubería con codos y bridas. */
  const pipe = (pts, r, color = '#3f8fc4', q = {}) => {
    const pm = mat(color, null, { gloss: 0.45 });
    const fm = mat(color, (k) => { k.s = -0.6; });
    group(() => pts.forEach((p, i) => {
      if (i && i < pts.length - 1) ball(p, r * 1.06, pm, 6);
      if (!i) return;
      const o = pts[i - 1];
      tube(o, p, r, r, pm, 9, true);
    }));
    if (q.flange === false || far) return;
    for (let i = 1; i < pts.length; i++) { const [o, p] = [pts[i - 1], pts[i]]; const L = hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); const n = round(L / (q.every || 0.42)); for (let j = 1; j <= n; j++) { const t = (j - 0.5) / n; const e = (r * 0.28) / L; const e0 = o.map((v, k) => v + (p[k] - v) * (t - e)); const e1 = o.map((v, k) => v + (p[k] - v) * (t + e)); tube(e0, e1, r * 1.4, r * 1.4, fm, 9); } }
  };
  /** Válvula con volante sobre una tubería. */
  const valve = (f, l, z, color = '#d9402f') => { tube([f, l, z], [f, l, z + 0.08], 0.012, 0.01, dark, 6); tube([f, l, z + 0.08], [f, l, z + 0.092], 0.042, 0.042, mat(color), 12, true, mat(color, (k) => { const d = hypot(k.a, k.b) / 0.042; if (d < 0.66 && d > 0.2 && abs(k.a) > 0.006 && abs(k.b) > 0.006) k.s = -2.4; })); };
  /** Puente de tuberías: pórticos con varios tubos de colores, de p a q ([f, l]). */
  const pipeRack = (p, q, h, colors, r = 0.026) => {
    const L = hypot(q[0] - p[0], q[1] - p[1]);
    const [x, y] = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    const W = colors.length * r * 2.7 + 0.03;
    const n = max(1, round(L / 0.6));
    for (let i = 0; i <= n; i++) { const [f, l] = [p[0] + x * (L * i) / n, p[1] + y * (L * i) / n]; for (const s of [-1, 1]) tube([f - y * W * 0.5 * s, l + x * W * 0.5 * s, 0], [f - y * W * 0.5 * s, l + x * W * 0.5 * s, h], 0.013, 0.013, steel, 5); beam([f - y * W * 0.56, l + x * W * 0.56, h], [f + y * W * 0.56, l - x * W * 0.56, h], 0.03, 0.03, steel); }
    colors.forEach((col, i) => { const d = (i - (colors.length - 1) / 2) * r * 2.7; pipe([[p[0] - y * d, p[1] + x * d, h + 0.015 + r], [q[0] - y * d, q[1] + x * d, h + 0.015 + r]], r, col, { every: 0.6 }); });
  };
  /** Depósito horizontal sobre cunas. */
  const bullet = (f, l, z, r, L, color = '#eef2f4', dir = 'f', band = null) => {
    const b = band && ramp7(band);
    const q = mat(color, (k) => { if (b && k.b > L * 0.44 && k.b < L * 0.56) k.r = b; }, { gloss: 0.45 });
    const d = dir === 'f' ? [1, 0] : [0, 1];
    const e = (t) => [f + d[0] * t, l + d[1] * t, z + r + 0.07];
    for (const t of [-L * 0.3, L * 0.3]) { const [a, g] = e(t); box(a - (d[0] ? 0.03 : r * 0.8), a + (d[0] ? 0.03 : r * 0.8), g - (d[1] ? 0.03 : r * 0.8), g + (d[1] ? 0.03 : r * 0.8), z, z + 0.07 + r * 0.5, A.concrete('#b9bec0')); }
    group(() => { tube(e(-L / 2), e(L / 2), r, r, q, 16, false); ball(e(L / 2), dir === 'f' ? [r * 0.4, r, r] : [r, r * 0.4, r], mat(color, null, { gloss: 0.45 }), 9); ball(e(-L / 2), dir === 'f' ? [r * 0.4, r, r] : [r, r * 0.4, r], mat(color), 9); });
    tube([e(0)[0], e(0)[1], z + r * 2 + 0.06], [e(0)[0], e(0)[1], z + r * 2 + 0.11], 0.03, 0.03, dark, 8);
  };
  /** Esfera de gas sobre patas, con ecuador y escalera. */
  const sphere = (f, l, r, color = '#eef2f4', band = '#2f6fd0') => {
    const z = r + 0.16;
    m.mass(f - r * 0.7, f + r * 0.7, l - r * 0.7, l + r * 0.7, 0, z + r);
    const b = ramp7(band);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * 2 * PI + 0.2; tube([f + cos(t) * r * 0.92, l + sin(t) * r * 0.92, 0], [f + cos(t) * r * 0.92, l + sin(t) * r * 0.92, z], 0.017, 0.015, steel, 5); if (!far) { const u = t + PI / 4; tube([f + cos(t) * r * 0.92, l + sin(t) * r * 0.92, 0.03], [f + cos(u) * r * 0.92, l + sin(u) * r * 0.92, z * 0.72], 0.006, 0.006, steel, 3); } }
    ball([f, l, z], r, mat(color, (k) => { const e = k.z - z; if (abs(e) < r * 0.13) k.r = b; else if (fr(k.a / 0.5) < 0.035) k.s -= 0.8; }, { gloss: 0.5 }), 16);
    ringRail(f, l, z + r + 0.005, r * 0.34, 0.07);
    return z + r;
  };

  /** Nave de dientes de sierra: n dientes a lo largo de l, con el cristal mirando a +l. */
  const saw = (f0, f1, l0, l1, z, n, h, top, wall, glass) => {
    const w = (l1 - l0) / n;
    const edge = mat('#e6ddca');
    const steelW = mat('#dfe5ea');
    for (let i = 0; i < n; i++) {
      const [a, b] = [l0 + i * w, l0 + (i + 1) * w];
      A.slope([f0 - 0.03, a, z], [f1 + 0.03, a, z], [f1 + 0.03, b - 0.02, z + h], [f0 - 0.03, b - 0.02, z + h], top, edge, 0.02);
      poly([[f1, a, z], [f1, b - 0.02, z], [f1, b - 0.02, z + h - 0.006]], wall, [[a, z], [b - 0.02, z], [b - 0.02, z + h]], [1, 0, 0]);
      poly([[f0, a, z], [f0, b - 0.02, z], [f0, b - 0.02, z + h - 0.006]], wall, null, [-1, 0, 0]);
      poly([[f0, b - 0.02, z], [f1, b - 0.02, z], [f1, b - 0.02, z + h], [f0, b - 0.02, z + h]], glass, [[0, 0], [f1 - f0, 0], [f1 - f0, h], [0, h]], [0, 1, 0]);
      group(() => { box(f0 - 0.03, f1 + 0.03, b - 0.03, b - 0.005, z + h - 0.012, z + h + 0.014, steelW); box(f0, f1, b - 0.022, b - 0.008, z, z + 0.03, steelW); });
    }
  };
  /** Cristal de lucernario de fábrica: cuadrícula de hierro, cálido de noche. */
  const sawGlass = (cell = 0.09, h = 0.3, frame = '#4f5b6b') => { const [fR, sky, warm, off] = [ramp7(frame), ramp7('#8fc3e0'), ramp7('#f2b652'), ramp7('#22304a')]; const t = max(0.008, px * 0.95); return mat('#8fc3e0', (q) => { const [x, z] = [fr(q.a / cell) * cell, fr(q.b / (h / 2)) * (h / 2)]; if (x < t || z < t) { q.r = fR; q.s = 0; return; } const n = hash(floor(q.a / cell), floor(q.b / (h / 2)), 71); if (night) { if (lit) { q.r = warm; q.e = 3.7 + n * 1.5; } else { q.r = off; q.t = 1.3 + n * 0.5; } return; } if (quiet && n > 0.86) { q.r = off; q.t = 1.5; return; } q.r = sky; const d = fr((q.a + q.b * 1.1) * 0.75); q.t = d < 0.12 ? 5.3 : d < 0.2 ? 4.5 : 2.9 + n * 0.9; }, { pane: 1, edge: 0.6, snow: 0 }); };
  /** Cubierta de bóveda de chapa de f0 a f1 (o de l0 a l1), con su tímpano. */
  const barrel = (f0, f1, l0, l1, z, r, dir, top, wall, edge = A.white, e = 0.05) => {
    const swap = dir === 'f' ? (a, b, h) => [a, b, h] : (a, b, h) => [b, a, h];
    const [a0, a1, b0, b1] = dir === 'f' ? [f0 - e, f1 + e, l0, l1] : [l0 - e, l1 + e, f0, f1];
    const n = far ? 7 : 14;
    const mid = (b0 + b1) / 2;
    const w = (b1 - b0) / 2 + 0.03;
    const P = (i) => { const t = (i / n) * PI; return [mid - cos(t) * w, z + sin(t) * r, [-cos(t) / w, sin(t) / r]]; };
    let run = 0;
    group(() => { for (let i = 0; i < n; i++) { const [p, q] = [P(i), P(i + 1)]; const L = hypot(q[0] - p[0], q[1] - p[1]); const N = (v) => swap(0, v[2][0], v[2][1]); poly([swap(a0, p[0], p[1]), swap(a1, p[0], p[1]), swap(a1, q[0], q[1]), swap(a0, q[0], q[1])], top, [[a0, run], [a1, run], [a1, run + L], [a0, run + L]], [N(p), N(p), N(q), N(q)]); run += L; } });
    for (const s of [1, -1]) { const a = s > 0 ? a1 - e : a0 + e; const Q = Array.from({ length: n + 1 }, (_, i) => P(i)); poly(Q.map((p) => swap(a, p[0], p[1] - 0.008)), wall, Q.map((p) => [p[0], p[1]]), swap(s, 0, 0)); if (s > 0) group(() => { for (let i = 0; i < n; i++) { const [p, q] = [P(i), P(i + 1)]; tube(swap(a1, p[0], p[1]), swap(a1, q[0], q[1]), 0.014, 0.014, edge, 5, false); } }); }
  };

  /** Cinta transportadora de p a q, con patas; `cover`: capota curva de chapa; `load`: color del material. */
  const conveyor = (p, q, q2 = {}) => {
    const w = q2.w || 0.13;
    const col = mat(q2.color || '#f2b32c', null, { gloss: 0.2 });
    const L = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const n = max(1, round(L / 0.5));
    for (let i = 0; i <= n; i++) { const t = i / n; const e = p.map((v, k) => v + (q[k] - v) * t); if (e[2] < 0.1 || (q2.legs === false)) continue; const k = hypot(q[0] - p[0], q[1] - p[1]) || 1; const [a, b] = [(-(q[1] - p[1]) / k) * w * 0.5, ((q[0] - p[0]) / k) * w * 0.5]; group(() => { for (const s of [-1, 1]) tube([e[0] + a * s * 1.3, e[1] + b * s * 1.3, q2.base || 0], [e[0] + a * s, e[1] + b * s, e[2] - 0.03], 0.011, 0.011, steel, 4); if (!far && e[2] > 0.4) tube([e[0] + a * 1.2, e[1] + b * 1.2, e[2] * 0.3], [e[0] - a * 1.1, e[1] - b * 1.1, e[2] * 0.75], 0.006, 0.006, steel, 3); }); }
    along(p, q, (len) => {
      box(0, len, -w / 2, w / 2, -0.035, 0.005, mat('#333b48', (k) => { k.s = fr(k.a / 0.05) < 0.2 ? 0.7 : 0; }), { side: mat(q2.color || '#f2b32c', (k) => { k.s = fr(k.a / 0.1) < 0.14 ? -1 : 0; }) });
      for (const s of [-1, 1]) box(0, len, s * w * 0.5 - 0.006, s * w * 0.5 + 0.006, 0, 0.025, col);
      if (q2.cover) { const cm = A.metal(q2.cover, 0.3); group(() => { for (let i = 0; i < 6; i++) { const [a, b] = [(i / 6) * PI, ((i + 1) / 6) * PI]; poly([[0, cos(a) * w * 0.6, sin(a) * w * 0.55], [len, cos(a) * w * 0.6, sin(a) * w * 0.55], [len, cos(b) * w * 0.6, sin(b) * w * 0.55], [0, cos(b) * w * 0.6, sin(b) * w * 0.55]], mat(cm.r, (k) => { if (fr(k.a / 0.2) < 0.08) k.s -= 0.9; }, { gloss: 0.3 }), [[0, 0], [len, 0], [len, 0.1], [0, 0.1]], [[0, cos(a), sin(a)], [0, cos(a), sin(a)], [0, cos(b), sin(b)], [0, cos(b), sin(b)]]); } }); } else if (q2.load) for (let x = 0.06, i = 0; x < len - 0.04; x += 0.055, i++) { const r = 0.02 + hash(i, 3, 81) * 0.016; ball([x, (hash(i, 4, 82) - 0.5) * w * 0.4, 0.012], [r * 1.3, r * 1.3, r], mat(q2.load), 4); }
    });
    tube([p[0], p[1], p[2] - 0.016], [p[0] + 0.001, p[1], p[2] - 0.015], 0.02, 0.02, dark, 6);
  };

  // ---- electricidad ----
  /** Torre de celosía de base 2r con n crucetas. Devuelve los puntos de donde cuelgan los cables: [brazo][lado]. */
  const pylon = (f, l, h, r = 0.15, q = {}) => {
    const pm = mat(q.color || '#8d99a8', null, { gloss: 0.3 });
    const arms = q.arms || 2;
    const axis = q.axis || 'f'; // hacia dónde salen los brazos
    const P = (i, t) => { const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; const k = r * (t < 0.6 ? 1 - t * 1.2 : 0.28 - (t - 0.6) * 0.3); return [f + a * k, l + b * k, h * t]; };
    m.mass(f - r * 0.6, f + r * 0.6, l - r * 0.6, l + r * 0.6, 0, h * 0.8);
    const n = far ? 4 : max(5, round(h / 0.2));
    const e = thin(0.009);
    group(() => { for (let j = 0; j < n; j++) { const [s, t] = [j / n, (j + 1) / n]; for (let i = 0; i < 4; i++) { tube(P(i, s), P(i, t), e * 1.3, e * 1.2, pm, 4, false); tube(P(i, s), P(i + 1, t), e * 0.62, e * 0.62, pm, 3, false); tube(P(i + 1, s), P(i, t), e * 0.62, e * 0.62, pm, 3, false); tube(P(i, t), P(i + 1, t), e * 0.62, e * 0.62, pm, 3, false); } } });
    for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(f + s[0] * r - 0.03, f + s[0] * r + 0.03, l + s[1] * r - 0.03, l + s[1] * r + 0.03, 0, 0.05, A.concrete('#c3c6c6'));
    const ends = [];
    for (let j = 0; j < arms; j++) {
      const z = h * (0.97 - j * 0.15);
      const W = (q.span || 0.34) * (j === 0 ? 0.78 : 1);
      const tip = (s, d = 0) => (axis === 'f' ? [f + s * W, l, z + d] : [f, l + s * W, z + d]);
      group(() => { for (const s of [-1, 1]) { tube([f, l, z + 0.06], tip(s), e, e, pm, 4); tube([f, l, z - 0.05], tip(s), e, e, pm, 4); } });
      ends.push([-1, 1].map((s) => { const p = tip(s); tube([p[0], p[1], z - 0.1], [p[0], p[1], z], 0.016, 0.016, mat('#6fb8a6', (k) => { k.s = fr(k.b / 0.025) < 0.5 ? -0.9 : 0.6; }, { gloss: 0.7 }), 7); return [p[0], p[1], z - 0.1]; }));
    }
    if (q.beacon) ball([f, l, h + 0.03], 0.022, red, 5);
    return ends;
  };
  /** Cable colgado de p a q. */
  const wire = (p, q, sag = 0.12, r = 0.0055) => { const n = far ? 5 : 9; const wm = mat('#39404f', null, { edge: 0, noShadow: 1 }); group(() => { let o = p; for (let i = 1; i <= n; i++) { const t = i / n; const e = p.map((v, k) => v + (q[k] - v) * t); e[2] -= sag * 4 * t * (1 - t); tube(o, e, thin(r), thin(r), wm, 3, false); o = e; } }); };
  /** Aislador de porcelana de pie. */
  const insulator = (f, l, z, h = 0.14, r = 0.02, color = '#9a5a3c') => { tube([f, l, z], [f, l, z + h], r, r * 0.8, mat(color, (k) => { k.s = fr(k.b / 0.03) < 0.5 ? -0.9 : 0.7; }, { gloss: 0.7 }), 8); tube([f, l, z + h], [f, l, z + h + 0.02], r * 0.5, r * 0.5, steel, 6); return [f, l, z + h + 0.02]; };
  /** Pórtico de subestación a lo largo de l, con tres aisladores. Devuelve sus bornes. */
  const busGate = (f, l0, l1, h) => { for (const l of [l0, l1]) { const g = mat('#9aa6b4', null, { gloss: 0.3 }); for (const d of [-0.035, 0.035]) tube([f + d, l, 0], [f + d * 0.6, l, h], thin(0.01), thin(0.01), g, 4); if (!far) for (let z = 0.08; z < h - 0.05; z += 0.14) { tube([f - 0.035, l, z], [f + 0.035, l, z + 0.1], 0.005, 0.005, g, 3); } } beam([f, l0 - 0.04, h], [f, l1 + 0.04, h], 0.05, 0.035, mat('#9aa6b4')); return [0.2, 0.5, 0.8].map((t) => { const l = l0 + (l1 - l0) * t; tube([f, l, h - 0.1], [f, l, h], 0.015, 0.015, mat('#6fb8a6', (k) => { k.s = fr(k.b / 0.025) < 0.5 ? -0.9 : 0.6; }, { gloss: 0.7 }), 7); return [f, l, h - 0.11]; }); };
  /** Señal triangular de peligro eléctrico, mirando a la calle. */
  const danger = (f, l, z = 0.16, s = 0.11) => m.onWall('f', f, () => { const y = mat('#f2c230', (q) => { const [x, t] = [(q.a - l) / s, (q.b - z) / s]; if (t < 0.07 || abs(x) > 0.5 - t * 0.56 - 0.06 || t > 0.82) { q.r = ramp7('#1d2433'); return; } const b = 0.02 + (t > 0.42 ? (t - 0.42) * 0.5 : -(0.42 - t) * 0.35); if (abs(x - b * (t > 0.42 ? 0.6 : 0.5)) < 0.06 && t > 0.14 && t < 0.68) q.r = ramp7('#1d2433'); }); poly([[l - s / 2, 0.012, z], [l + s / 2, 0.012, z], [l, 0.012, z + s * 0.9]], y, [[l - s / 2, z], [l + s / 2, z], [l, z + s * 0.9]], [0, 1, 0]); });

  // ---- entrada ----
  /** Garita de control con su tejadillo. */
  const gatehouse = (f, l, color, k = 0.15) => { const am = mat(color, null, { gloss: 0.2 }); A.block(f - k, f + k, l - k, l + k, 0, 0.44, A.concrete('#e6e9ea'), { base: am, baseH: 0.12 }); A.win('f', f + k, l, 0.16, k * 1.35, 0.2, { cols: 2, trim: 0.012, lit: true }); A.win('l', l + k, f, 0.16, k * 1.35, 0.2, { cols: 2, trim: 0.012, lit: true }); box(f - k - 0.05, f + k + 0.06, l - k - 0.05, l + k + 0.05, 0.44, 0.485, am); };
  /** Barrera de l0 a l1: levantada si la planta está abierta. */
  const barrier = (f, l0, l1) => { const bar = mat('#ffffff', (q) => { if (fr(q.b / 0.14) < 0.5) q.r = ramp7('#d9362c'); }); box(f - 0.04, f + 0.04, l0 - 0.05, l0 + 0.03, 0, 0.2, mat('#f2c230')); if (c.o.closed) tube([f, l0, 0.17], [f, l1, 0.17], 0.012, 0.012, bar, 5); else tube([f, l0, 0.17], [f, l0 + 0.16, 0.17 + (l1 - l0) * 0.72], 0.012, 0.012, bar, 5); };
  /** Montón de material a granel, de color y grano propios. */
  const heapOf = (f, l, a, b, h, color, grain = 46) => { const t = ramp7(color); const hm = mat(t, (q) => { const n = noise(q.f * grain, q.l * grain + q.z * 30, 3); q.s = n > 0.66 ? -0.7 : n < 0.22 ? 0.6 : 0; }, { edge: 0.6 }); const P = [[0, 1], [0.26, 0.8], [0.66, 0.4], [0.92, 0.13], [1, 0.02]]; const nn = far ? 10 : 18; const wob = (i) => 1 + (hash(i % nn, 4, floor(f * 31 + l * 17)) - 0.5) * 0.14; const V = (i, j) => { const k = ((i % nn) / nn) * 2 * PI; return [f + cos(k) * a * P[j][1] * wob(i), l + sin(k) * b * P[j][1] * wob(i), h * P[j][0]]; }; const N = (i) => { const k = (i / nn) * 2 * PI; return [cos(k) / a, sin(k) / b, 1.1 / h]; }; group(() => { for (let j = 1; j < P.length; j++) for (let i = 0; i < nn; i++) poly([V(i, j - 1), V(i + 1, j - 1), V(i + 1, j), V(i, j)], hm, null, [N(i), N(i + 1), N(i + 1), N(i)]); }); void ball; if (!far) for (let i = 0; i < 14; i++) { const t2 = hash(i, 5, 83) * 2 * PI; const k = 0.96 + hash(i, 6, 84) * 0.18; const r = 0.012 + hash(i, 7, 85) * 0.014; ball([f + cos(t2) * a * k, l + sin(t2) * b * k, r * 0.5], r, mat(color), 4); } };

  /** Cuerpo de revolución: `prof` es una lista de [altura, radio]. En el material, q.z es la altura y `ang(q)` el giro. */
  const rev = (f, l, prof, material, n = 24, cap = null) => group(() => { for (let i = 1; i < prof.length; i++) tube([f, l, prof[i - 1][0]], [f, l, prof[i][0] + 1e-4], prof[i - 1][1], prof[i][1], material, n, i === prof.length - 1 && !!cap, cap || material); });
  /** Vuelta alrededor del eje (0 a 1), para rayas y ventanas de un cuerpo de revolución. */
  const ang = (f, l) => (q) => fr(Math.atan2(q.l - l, q.f - f) / (2 * PI) + 1);
  /** Agua quieta: tono por brillo de ondas, hielo con la nieve. `tint` en pleno día. */
  const waterMat = (tint = '#3f8fb0', deep = 0) => { const [w, ice] = [ramp7(tint), ramp7('#a8cfe2')]; const cold = (o.season ? o.season.snow : 0) > 0.55; return mat(tint, (q) => { const n = noise(q.f * 11 + q.l * 5, q.l * 24, 4) * 0.7 + noise(q.f * 4, q.l * 7, 9) * 0.3; q.r = cold ? ice : w; q.t = (night ? 1.3 : cold ? 4.3 : 2.6 - deep) + (n > 0.67 ? (night ? 1.1 : 1.8) : n > 0.52 ? 0.6 : 0); }, { snow: 0 }); };

  return { rev, ang, waterMat, along, beam, ladder, ringRail, stack, silo, pipe, valve, pipeRack, bullet, sphere, saw, sawGlass, barrel, conveyor, pylon, wire, insulator, busGate, danger, gatehouse, barrier, heapOf, steel, dark, red, thin };
}
