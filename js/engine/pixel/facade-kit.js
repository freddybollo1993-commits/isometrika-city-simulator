/**
 * FACHADAS Y PIEZAS DE LOS EDIFICIOS GRANDES
 * Bloques de pisos y servicios públicos: paredes con sus ventanas dibujadas píxel a píxel (marco, alféizar con sombra,
 * cortinas, cielo reflejado y cuartos encendidos uno a uno), balcones con vida, helipuertos, cúpulas, pórticos,
 * banderas, piscinas, juegos y pistas. Se apoya en mesh-kit.js, arch-kit.js y shop-kit.js.
 */

import { stage } from './pixel-canvas.js';
import { hash, noise, ramp7 } from './mesh-kit.js';

const { floor, abs, min, max, sin, cos, sqrt, hypot, PI, atan2 } = Math;
const fr = (v) => v - floor(v);
/** Altura de una planta de viviendas. */
export const FLOOR = 0.34;

export function createFacadeKit(c) {
  const { m, A, K, o, S, night, lit, quiet, look, seed } = c;
  const { box, tube, ball, poly, mat, onWall, group, at, turn, slab } = m;
  const { px } = A;
  const far = S < 4;
  const line = (v) => max(v, px * 0.95);
  const DARK = ramp7('#22304a');
  const SKY = ramp7('#6fa6cf');
  const WARM = [ramp7('#f5c96a'), ramp7('#fbdc8c'), ramp7('#f0b45c'), ramp7('#f7d79a')];
  const DRAPES = ['#f08a84', '#cfe4f0', '#f4ead2', '#e9c46a', '#9ec7a4', '#d8b4e2', '#f4ead2', '#eef2f4'].map((q) => ramp7(q));
  const BLIND = ramp7('#e9e4d6');
  const ROOM = [ramp7('#a8764a'), ramp7('#7f8fa0'), ramp7('#b58f62')];

  const watch = night && !!o.shut; // fuera de horario quedan encendidas unas pocas ventanas (guardia, limpieza, la casa del granjero)
  const on = lit || watch;
  const few = lit ? 1 : o.home || 0.2;
  /** Cristal de una ventana de w × h con su vida; (x, z) desde su esquina. Devuelve sin marco. */
  const glassAt = (q, x, z, w, h, k, row, { share = 0.5, drapes = true, tint = SKY, key = 0, office = false } = {}) => {
    const n = hash(k, row, seed + 61 + key);
    const d = min(x, w - x);
    const t = z / h;
    const cloth = drapes && hash(k, row, 62 + key) < 0.55 && d < w * (0.2 + 0.1 * abs(t - 0.4));
    const shadeDown = hash(k, row, 63 + key) > 0.8 && t > 0.35 + hash(k, row, 64) * 0.3;
    q.g = 1;
    if (night) {
      if (!on || n > share * few) { q.r = DARK; q.t = 1.1 + (fr((q.a + q.b * 0.8) * 4) < 0.2 ? 1.1 : 0) + (t > 0.7 ? 0.5 : 0); return; }
      if (cloth) { q.r = DRAPES[floor(hash(k, row, 65) * 8)]; q.e = 4.1 + (fr(d * 60) > 0.5 ? 0.5 : 0); return; }
      if (shadeDown) { q.r = BLIND; q.e = fr(q.b / 0.022) < 0.35 ? 3.6 : 4.5; return; }
      q.r = office ? ramp7('#f3e3b0') : WARM[floor(hash(k, row, 66) * 4)];
      q.e = 4.3 + t * 1.1 - (t < 0.34 && hash(floor(x / 0.035), row * 9 + k, 67) < 0.5 ? 1.7 : 0);
      return;
    }
    if (cloth) { q.r = DRAPES[floor(hash(k, row, 65) * 8)]; q.t = 3.5 + (fr(d * 60) > 0.5 ? 0.6 : 0) - (t > 0.88 ? 1 : 0); return; }
    if (shadeDown) { q.r = BLIND; q.t = fr(q.b / 0.022) < 0.35 ? 2.7 : 4; return; }
    if (t > 1 - line(0.022) / h) { q.r = tint; q.t = 1.1; return; } // la sombra del dintel
    const sun = fr((q.a * 0.9 + q.b * 0.75) * 2.3 + hash(k, row, 68));
    if (sun < 0.13) { q.r = tint; q.t = 5; return; }
    if (sun < 0.2) { q.r = tint; q.t = 4; return; }
    if (t < 0.4 && hash(floor(x / 0.03), row * 9 + k, 67) < 0.55) { q.r = ROOM[floor(hash(k, row, 69) * 3)]; q.t = 1.5 + t * 2; return; } // muebles al fondo
    q.r = tint;
    q.t = 1.7 + t * 1.3 + (noise(q.a * 2.2, q.b * 2, 77) > 0.55 ? 0.7 : 0);
  };

  /**
   * Pared con ventanas en retícula de n huecos entre a0 y a1. `q`: z0, fh (alto de planta), rows (plantas), W × H de
   * la ventana, y (antepecho), frame, trim (recerco, null para ninguno), sill, cols, bars, arch, shutters, share
   * (parte encendida), skip(k, fila) → sin ventana, tall(k, fila) → puerta de balcón, drapes, tint.
   */
  const facade = (wall, q0) => {
    const { z0 = 0, fh = FLOOR, a0, a1, n, rows = 99, W = 0.14, H = 0.19, y = 0.08, cols = 2, bars = 0.62, arch = false, skip = null, tall = null, off = 0 } = q0;
    const w = (a1 - a0) / n;
    const frameR = ramp7(q0.frame || '#f4f1e8');
    const trimR = q0.trim === null ? null : ramp7(q0.trim || q0.frame || '#f4f1e8');
    const sillR = q0.sill === null ? null : ramp7(q0.sill || q0.trim || q0.frame || '#f4f1e8');
    const shutR = q0.shutters ? ramp7(q0.shutters) : null;
    const opts = { ...q0, tint: q0.tint ? ramp7(q0.tint) : SKY };
    const [tf, tt] = [line(0.011), line(0.014) * 1.3];
    const base = (q) => { if (wall.fn) wall.fn(q); };
    return mat(wall.r, (q) => {
      q.g = 0;
      const row = floor((q.b - z0) / fh);
      const k = floor((q.a - a0) / w);
      if (row < 0 || row >= rows || k < 0 || k >= n || (skip && skip(k, row))) { base(q); return; }
      const big = tall && tall(k, row);
      const [hh, yy] = big ? [H + y - 0.012, 0.012] : [H, y];
      const x = q.a - a0 - k * w - (w - W) / 2;
      const z = q.b - z0 - row * fh - yy;
      let top = hh;
      let side = max(-x, x - W);
      if (arch && z > hh - W / 2) { const e = hypot(x - W / 2, z - (hh - W / 2)) - W / 2; side = e; top = 9; }
      if (side <= 0 && z >= 0 && z <= top) {
        const edge = min(-side, z, arch ? 9 : top - z);
        const mid = cols > 1 ? abs(fr((x / W) * cols + 0.5) - 0.5) * (W / cols) : 9;
        if (edge < tf || (mid < tf * 0.55 && cols > 1) || (bars && abs(z - hh * bars) < tf * 0.5)) { q.r = frameR; q.s = (arch ? 0 : z > hh - tf ? -0.9 : 0.1); return; }
        glassAt(q, x, z, W, hh, k, row + off, opts);
        return;
      }
      if (sillR && !big && z < 0 && z > -line(0.024) && x > -0.024 && x < W + 0.024) { q.r = sillR; q.s = 0.9; return; }
      if (trimR && side < tt && z > -0.004 && z < top + (arch ? 9 : tt * 1.25)) { q.r = trimR; q.s = arch ? 0.5 : z > top ? 0.9 : 0.35; return; }
      if (shutR && z > -0.004 && z < hh + 0.006 && side > tt && side < tt + W * 0.44) { q.r = shutR; q.s = fr(z / 0.024) < 0.35 ? -1 : 0.3; return; }
      base(q);
      if (sillR && !big && z <= -line(0.024) && z > -line(0.024) - line(0.018) && x > -0.02 && x < W + 0.03) q.s -= 1.1; // sombra del alféizar
    }, { pane: 2, gloss: wall.gloss });
  };

  /** Muro cortina: cristal con montantes, antepechos y cielo reflejado. `hall`: se ve el interior cálido. */
  const curtain = ({ z0 = 0, fh = FLOOR, cell = 0.14, tint = '#6fb0e0', frame = '#e8eef5', band = 0.16, share = 0.45, hall = false, drapes = false, rows = 1 }) => {
    const [glassR, frameR, inside] = [ramp7(tint), ramp7(frame), ramp7('#b58f62')];
    const t = line(0.011);
    return mat(tint, (q) => {
      q.g = 0;
      const row = floor((q.b - z0) / fh);
      const z = q.b - z0 - row * fh;
      const k = floor(q.a / cell);
      const x = q.a - k * cell;
      if (z < t * 1.1 || x < t || (rows > 1 && abs(z - fh * 0.64) < t * 0.5)) { q.r = frameR; q.s = night ? 0 : 0.2; return; }
      q.g = 1;
      if (z < band * fh) { q.r = night ? DARK : glassR; q.t = night ? 1.3 : 1.7; return; }
      const y = z / fh;
      if (night) {
        if (on && hash(k, row, seed + floor(q.nx * 3 + 5)) < share * few) {
          const h = hash(k, row, 91);
          q.r = drapes && h > 0.7 ? DRAPES[floor(hash(k, row, 65) * 8)] : WARM[floor(h * 4)];
          q.e = 3.9 + y * 1.3 - hash(k, row, 95) * 1.5 - (y < 0.45 && hash(floor(x / 0.035), row * 7 + k, 92) < 0.4 ? 1.5 : 0);
          return;
        }
        q.r = DARK; q.t = 1.2 + (fr(q.a * 0.8 + q.b * 0.9) < 0.14 ? 1.3 : 0); return;
      }
      if (quiet) { q.r = DARK; q.t = 1.9 + (fr(q.a + q.b) < 0.16 ? 1.2 : 0); return; }
      const cloud = noise(q.a * 1.5 + q.b * 0.5, q.b * 1.25, 77);
      const sun = fr((q.a * 0.55 + q.b * 0.62) * 0.9);
      if (hall && sun > 0.42) { const g = floor(q.a / 0.07); q.r = y > 0.75 ? glassR : inside; q.t = y > 0.75 ? 1.8 : y < 0.2 ? 1 + (g % 3 ? 0 : 0.8) : 1.7 + (hash(g, floor(q.b / 0.16), 94) < 0.35 ? 0.9 : 0) + (y > 0.6 ? 1.1 : 0); return; }
      if (drapes && hash(k, row, 62) < 0.3 && min(x, cell - x) < cell * 0.3) { q.r = DRAPES[hash(k, row, 65) < 0.8 ? 7 : floor(hash(k, row, 96) * 8)]; q.t = 3.6 + (fr(x * 60) > 0.5 ? 0.5 : 0); return; }
      q.r = glassR;
      q.t = (q.nx > 0.9 ? 2 : 2.7) + y * 0.7 + min(1, q.b / 5) * 0.9 + (cloud > 0.58 ? 1.3 : cloud > 0.5 ? 0.6 : 0) + (sun < 0.07 ? 1.6 : sun < 0.1 ? 0.8 : 0) - (hash(k, row, 93) < 0.12 ? 0.9 : 0);
    }, { pane: 2, gloss: 0.2, snow: 0 });
  };

  /** Reja de barrotes de z a z + h. */
  const ironwork = (z, h, color = '#39404f', step = 0.032) => {
    const [g, t] = [max(step, px * 2.4), max(0.007, px * 0.9)];
    return mat(color, (q) => (q.b > z + h - t * 1.5 || (q.b > z + 0.012 && q.b < z + 0.012 + t) || fr(q.a / g) * g < t ? undefined : false), { holes: 1, edge: 0.3, noShadow: 1 });
  };
  const pane = mat('#a9d8ea', null, { noShadow: 1, snow: 0, glass: (q, dark) => (dark ? [[86, 112, 160], 0.34] : fr((q.a + q.b) * 2.6) < 0.24 ? [[240, 250, 254], 0.62] : [[158, 210, 230], 0.42]) });

  /** Lo que tiene cada vecino en su balcón, dentro de onWall: matas, ropa, silla o sombrilla. */
  const dress = (a0, a1, D, z, h, i, live = 0.75) => {
    const n = hash(i, 3, seed + 85);
    if (n > live || look.snow > 0.6) return;
    const keep = max(0.5, A.cover(0.3));
    const colors = [['#f0506a', '#ffffff'], ['#ffd23f', '#f2894a'], ['#c084fc', '#ffffff'], ['#f9a8d4', '#f0506a']][i % 4];
    if (n < 0.34) { const k = far ? 2 : 3; for (let j = 0; j < k; j++) { const a = a0 + ((j + 0.5) * (a1 - a0)) / k; A.leaves([a, D + 0.006, z + h * 0.92], [(a1 - a0) / k * 0.62, 0.032, 0.042], ['#4f9a4c', '#5ca548', '#6fa84a'][(i + j) % 3], { n: 26, leaf: 0.02, keep, bloom: colors, flowers: 5 }); } return; }
    if (n < 0.46) { A.pot(a0 + 0.05, D * 0.5, 1.1, ['#bf5f38', '#e9e4d6', '#3f78c9'][i % 3], null, z); A.leaves([a1 - 0.05, D * 0.5, z + 0.15], [0.05, 0.045, 0.09], '#478f4c', { n: 30, leaf: 0.022, keep }); return; }
    if (n < 0.6 && !night) { // ropa tendida
      const L = a1 - a0;
      tube([a0, D * 0.6, z + h + 0.06], [a1, D * 0.6, z + h + 0.06], 0.003, 0.003, A.iron, 3);
      const cs = ['#f4f4f0', '#e8578a', '#5f9fd9', '#e8b93a', '#7cc08a', '#f4f4f0'];
      for (let j = 0; j < 4; j++) { const a = a0 + L * (0.14 + j * 0.21); const w = L * 0.075; const d = 0.07 + hash(i, j, 86) * 0.05; poly([[a - w, D * 0.6, z + h + 0.06 - d], [a + w, D * 0.6, z + h + 0.06 - d], [a + w, D * 0.6, z + h + 0.06], [a - w, D * 0.6, z + h + 0.06]], mat(cs[(i + j * 2) % 6], null, { noShadow: 1, snow: 0 }), null, [0, 1, 0]); }
      return;
    }
    if (n < 0.68) { const cm = mat(['#e8703a', '#2f8fb0', '#e9c46a', '#3f9e6a'][i % 4], (q) => { if (fr(q.a / 0.06) < 0.5) q.r = ramp7('#faf5ea'); }); group(() => { poly([[a0, D + 0.05, z + h + 0.05], [a1, D + 0.05, z + h + 0.05], [a1, 0.01, z + h + 0.13], [a0, 0.01, z + h + 0.13]], cm); poly([[a0, D + 0.05, z + h + 0.05], [a1, D + 0.05, z + h + 0.05], [a1, D + 0.05, z + h + 0.02], [a0, D + 0.05, z + h + 0.02]], cm, null, [0, 1, 0]); }); return; }
    A.chair((a0 + a1) / 2, D * 0.5, 1.2, ['#a9743f', '#e9e4d6', '#3f78c9'][i % 3], z + 0.012);
  };

  /** Balcón en una pared. `q`: slab (material), kind 'solid' | 'iron' | 'glass' | 'wood', color, h, i (vecino), live. */
  const balcony = (side, w, a, z, W, D, q = {}) => onWall(side, w, () => {
    const [a0, a1] = [a - W / 2, a + W / 2];
    const h = q.h || 0.14;
    const sm = q.slab || A.white;
    box(a0 - 0.006, a1 + 0.006, 0, D + 0.006, z - 0.024, z + 0.01, sm);
    if (q.kind === 'iron' || q.kind === 'glass') {
      const rm = q.kind === 'iron' ? ironwork(z, h, q.color) : pane;
      const faces = [[[a0, D], [a1, D], [0, 1, 0]], [[a0, 0], [a0, D], [-1, 0, 0]], [[a1, 0], [a1, D], [1, 0, 0]]];
      for (const [p, r, N] of faces) { const L = hypot(r[0] - p[0], r[1] - p[1]); poly([[...p, z], [...r, z], [...r, z + h], [...p, z + h]], rm, [[0, z], [L, z], [L, z + h], [0, z + h]], N); }
      if (q.kind === 'glass') { const t = A.metal(q.color || '#dfe6ec', 0.4); for (const [p, r] of faces) tube([...p, z + h], [...r, z + h], 0.007, 0.007, t, 4); }
    } else {
      const bm = q.rail || mat(q.color || '#f4f1e8');
      group(() => { box(a0, a1, D - 0.016, D, z + 0.01, z + h, bm); box(a0, a0 + 0.016, 0, D, z + 0.01, z + h, bm); box(a1 - 0.016, a1, 0, D, z + 0.01, z + h, bm); });
    }
    if (q.i !== undefined) dress(a0 + 0.02, a1 - 0.02, D, z + 0.01, h, q.i, q.live);
  });

  // ---- azoteas ----
  /** Filas de placas solares inclinadas hacia la calle. */
  const solarField = (f0, f1, l0, l1, z) => { const n = max(1, floor((l1 - l0) / 0.17)); const w = (l1 - l0) / n / 1.06; for (let f = f0 + 0.17; f <= f1 + 0.001; f += 0.25) { A.solar([f, l0, z + 0.03], [0, w, 0], [-0.13, 0, 0.085], n); for (let i = 0; i <= n; i += 2) tube([f - 0.13, l0 + ((l1 - l0) * i) / n, z], [f - 0.13, l0 + ((l1 - l0) * i) / n, z + 0.1], 0.006, 0.006, A.iron, 4); } };
  /** Helipuerto redondo sobre pilares, con su red, la H y las balizas. */
  const helipad = (f, l, z, r = 0.5, h = 0.1, color = '#57616f') => {
    const steel = A.metal('#c9d1da', 0.3);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * 2 * PI + 0.2; tube([f + cos(t) * r * 0.78, l + sin(t) * r * 0.78, z], [f + cos(t) * r * 0.86, l + sin(t) * r * 0.86, z + h], 0.013, 0.013, steel, 5); }
    const [yr, wr] = [ramp7('#f2c230'), ramp7('#f7f8f6')];
    const turnH = c.front === 'u' ? 1 : -1;
    const top = mat(color, (q) => {
      const [x, y] = [q.f - f, q.l - l];
      const d = hypot(x, y) / r;
      const [a, b] = [(x - y) * 0.7071 * turnH, (x + y) * 0.7071];
      if (d > 0.74 && d < 0.83) q.r = yr; else if (d > 0.95) q.r = wr;
      else if ((abs(abs(a) - 0.2 * r) < 0.06 * r && abs(b) < 0.38 * r) || (abs(b) < 0.06 * r && abs(a) < 0.2 * r)) { q.r = wr; q.s = 0.4; } else q.s = noise(q.f * 22, q.l * 22, 5) > 0.72 ? -0.4 : 0;
      if (lit && q.r !== top.r) q.e = 3.9;
    }, { snow: 0.45 });
    const ring = (t) => [f + cos(t) * r, l + sin(t) * r];
    slab(Array.from({ length: 28 }, (_, i) => ring((i / 28) * 2 * PI)), z + h, z + h + 0.035, steel, top);
    const net = mat('#8fa0b2', (q) => (fr(q.a / max(0.03, px * 2.4)) < 0.35 || fr(q.b / max(0.03, px * 2.4)) < 0.35 ? undefined : false), { holes: 1, edge: 0, noShadow: 1 });
    group(() => { for (let i = 0; i < 28; i++) { const [p, q] = [(i / 28) * 2 * PI, ((i + 1) / 28) * 2 * PI]; const e = (t, k) => [f + cos(t) * r * k, l + sin(t) * r * k, z + h + (k > 1.01 ? 0.03 : 0.01)]; poly([e(p, 1), e(q, 1), e(q, 1.1), e(p, 1.1)], net, [[i * 0.06, 0], [i * 0.06 + 0.06, 0], [i * 0.06 + 0.06, 0.06], [i * 0.06, 0.06]], [0, 0, 1]); } });
    for (let i = 0; i < 8; i++) { const [a, b] = ring((i / 8) * 2 * PI + 0.2); ball([a, b, z + h + 0.045], 0.016, mat(i % 2 ? '#3fdc8a' : '#f2c230', (q) => { if (lit) q.e = 6; }), 4); }
    return z + h + 0.035;
  };
  /** Helicóptero posado, con el morro hacia la calle. */
  const helicopter = (f, l, z, color = '#d9362c', a = 0.5) => turn([f, l, z], a, () => {
    const body = mat(color, (q) => { if (q.nz < 0.1 && abs(q.nz) < 0.35) q.r = ramp7('#f6f7f4'); }, { gloss: 0.6 });
    const glass = mat('#3f6f96', (q) => { q.t = night ? 1.6 : 2 + max(0, q.nz) * 2.6 + (q.nx > 0.5 ? 1 : 0); }, { snow: 0 });
    const dark = A.metal('#39404f', 0.4);
    for (const s of [-0.085, 0.085]) { tube([-0.15, s, 0.014], [0.17, s, 0.014], 0.009, 0.009, dark, 5); for (const x of [-0.07, 0.08]) tube([x, s, 0.014], [x, s * 0.5, 0.08], 0.006, 0.006, dark, 4); }
    ball([0, 0, 0.14], [0.19, 0.095, 0.085], body, 9); ball([0.1, 0, 0.15], [0.115, 0.083, 0.072], glass, 8);
    tube([-0.13, 0, 0.16], [-0.42, 0, 0.19], 0.04, 0.014, body, 7);
    box(-0.45, -0.38, -0.006, 0.006, 0.17, 0.29, mat(color)); box(-0.42, -0.37, -0.06, 0.06, 0.19, 0.2, mat(color));
    tube([0, 0, 0.22], [0, 0, 0.265], 0.018, 0.012, dark, 6);
    for (let i = 0; i < 4; i++) { const t = (i / 4) * 2 * PI + 0.35; const [x, y] = [cos(t), sin(t)]; poly([[x * 0.02 - y * 0.011, y * 0.02 + x * 0.011, 0.265], [x * 0.02 + y * 0.011, y * 0.02 - x * 0.011, 0.265], [x * 0.36 + y * 0.011, y * 0.36 - x * 0.011, 0.258], [x * 0.36 - y * 0.011, y * 0.36 + x * 0.011, 0.258]], dark, null, [0, 0, 1]); }
    ball([-0.42, 0, 0.3], 0.012, mat('#ff5a4a', (q) => { if (lit) q.e = 6; }), 4);
  });
  const dish = (f, l, z, r = 0.14, h = 0.16, a = 0.7, tilt = 0.75) => { // parabólica grande orientada
    const steel = A.metal('#aab4c0', 0.4);
    tube([f, l, z], [f, l, z + h], r * 0.22, r * 0.14, steel, 8);
    const d = [cos(a) * cos(tilt), sin(a) * cos(tilt), sin(tilt)];
    const [x, y] = [[-sin(a), cos(a), 0], [-cos(a) * sin(tilt), -sin(a) * sin(tilt), cos(tilt)]];
    at([f, l, z + h + r * 0.3], () => {
      const wm = mat('#eef2f6', (q) => { const n = fr(atan2(q.a, q.b) / (PI / 8)); const e = ((q.l - l) * 0.9 - (q.f - f) * 0.45 - (q.z - z - h) * 0.2) / r; q.s = (n < 0.06 ? -1 : -0.3) - 1.9 * e - (hypot(q.a, q.b) > r * 0.94 ? 1.4 : 0); }, { gloss: 0.2, snow: 0.3 });
      const ring = (t, k) => [cos(t) * r * k, sin(t) * r * k, r * 0.34 * k * k];
      const N = 20;
      group(() => { for (const [k0, k1] of [[0.001, 0.4], [0.4, 0.72], [0.72, 1]]) for (let i = 0; i < N; i++) { const [p, q] = [(i / N) * 2 * PI, ((i + 1) / N) * 2 * PI]; const nn = (t, k) => [-cos(t) * k * 0.62, -sin(t) * k * 0.62, 1]; poly([ring(p, k0), ring(q, k0), ring(q, k1), ring(p, k1)], wm, [[cos(p) * k0, sin(p) * k0], [cos(q) * k0, sin(q) * k0], [cos(q) * k1, sin(q) * k1], [cos(p) * k1, sin(p) * k1]], [nn(p, k0), nn(q, k0), nn(q, k1), nn(p, k1)]); } });
      for (let i = 0; i < 3; i++) { const t = (i / 3) * 2 * PI + 0.5; tube(ring(t, 0.95), [0, 0, r * 0.95], 0.005, 0.005, steel, 4); }
      ball([0, 0, r * 0.95], r * 0.09, mat('#e5462f', (q) => { if (lit) q.e = 5.6; }), 5);
    }, x, y, d);
  };
  /** Mástil de celosía con balizas rojas. */
  const mast = (f, l, z, h, r = 0.07, color = '#d9534a') => {
    const q = mat(color, (k) => { if (fr((k.z - z) / 0.36) < 0.5) k.r = ramp7('#f4f5f2'); });
    const at2 = (i, t) => { const a = (i / 3) * 2 * PI + 0.4; const k = r * (1 - t * 0.75); return [f + cos(a) * k, l + sin(a) * k, z + h * t]; };
    group(() => { const n = max(3, Math.round(h / 0.13)); for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) { tube(at2(i, j / n), at2(i, (j + 1) / n), 0.008, 0.008, q, 4, false); tube(at2(i, j / n), at2((i + 1) % 3, (j + 1) / n), 0.005, 0.005, q, 3, false); } });
    tube([f, l, z + h], [f, l, z + h + 0.16], 0.006, 0.004, A.iron, 4);
    for (const t of [0.55, 1]) ball([f, l, z + h * t + (t === 1 ? 0.17 : 0)], 0.018, mat('#e5462f', (k) => { if (lit) k.e = 6; }), 5);
  };

  // ---- piezas nobles ----
  const column = (f, l, z0, z1, r, material) => group(() => {
    box(f - r * 1.45, f + r * 1.45, l - r * 1.45, l + r * 1.45, z0, z0 + r * 0.9, material);
    const shaft = mat(material.r, (q) => { const g = fr((q.a / (2 * PI * r)) * 12); q.s = g < 0.3 ? -0.8 : 0.2; });
    tube([f, l, z0 + r * 0.9], [f, l, z1 - r * 1.2], r, r * 0.84, shaft, 12, false);
    tube([f, l, z1 - r * 1.4], [f, l, z1 - r * 0.7], r * 0.86, r * 1.35, material, 12, false);
    box(f - r * 1.5, f + r * 1.5, l - r * 1.5, l + r * 1.5, z1 - r * 0.7, z1, material);
  });
  /** Pórtico de columnas con frontón, saliendo de la pared en f0. */
  const portico = (f0, l0, l1, d, zb, H, n, material, top, q = {}) => {
    const z1 = zb + H;
    box(f0, f0 + d, l0, l1, 0, zb, material);
    const sn = max(2, Math.round(zb / 0.05));
    A.steps(f0 + d, l0 + 0.03, l1 - 0.03, zb, material, sn, 0.06);
    for (let i = 0; i < n; i++) column(f0 + d - 0.06, l0 + 0.07 + ((l1 - l0 - 0.14) * i) / (n - 1), zb, z1, q.r || 0.042, material);
    box(f0, f0 + d, l0, l1, z1, z1 + 0.1, material); box(f0, f0 + d + 0.02, l0 - 0.02, l1 + 0.02, z1 + 0.085, z1 + 0.115, material);
    A.gable(f0, f0 + d, l0, l1, z1 + 0.115, q.rise || (l1 - l0) * 0.24, 'f', top, q.tympanum || material, { e: 0.03, g: 0.03, edge: material, gutter: false });
    if (lit) { m.lamp([f0 + d * 0.6, (l0 + l1) / 2, zb + H * 0.6], 1, 2.4); m.lamp([f0 + d + 0.25, (l0 + l1) / 2, 0.25], 0.9, 1.4); }
  };
  /** Cúpula con nervios sobre tambor de ventanas, linterna y remate. */
  const dome = (f, l, z, r, { drum = 0.2, wall, top, rise = 1, lantern = true, ribs = 16, win = true, spire = 0.16 } = {}) => {
    const n = ribs;
    const dm = mat(wall.r, (q) => { q.g = 0; const x = fr((q.a / (2 * PI * r)) * n); const t = (q.b) / drum; if (win && t > 0.16 && t < 0.84 && abs(x - 0.5) < 0.26) { q.g = 1; if (abs(x - 0.5) > 0.2 || t > 0.78) { q.g = 0; q.s = 0.9; } else if (lit) { q.r = WARM[1]; q.e = 5; } else { q.r = night ? DARK : SKY; q.t = night ? 1.3 : t > 0.5 ? 3.6 : 2.2; } } else q.s = t < 0.08 || t > 0.9 ? 0.8 : 0; }, { pane: 2 });
    tube([f, l, z], [f, l, z + drum], r, r, dm, 24, false); tube([f, l, z + drum], [f, l, z + drum + 0.035], r * 1.07, r * 1.07, wall, 24);
    const cap = mat(top.r, (q) => { const g = fr((atan2(q.l - l, q.f - f) / (2 * PI)) * n); q.s = (g < 0.1 ? 0.9 : g < 0.22 ? -0.8 : 0) + (noise(q.f * 30, q.z * 16, 3) > 0.7 ? -0.35 : 0); if (fr((q.z - z) / 0.075) < 0.12) q.s -= 0.4; }, { gloss: 0.4 });
    ball([f, l, z + drum + 0.03], [r, r, r * rise], cap, 12, [0, PI / 2]);
    let t = z + drum + 0.03 + r * rise;
    if (lantern) { const k = r * 0.2; tube([f, l, t - 0.02], [f, l, t + k * 1.5], k, k, mat(wall.r, (q) => { if (fr((q.a / (2 * PI * k)) * 8) < 0.5 && q.b > 0.03) { if (lit) { q.r = WARM[1]; q.e = 5.4; } else q.s = -2; } }), 12); tube([f, l, t + k * 1.5], [f, l, t + k * 1.7], k * 1.25, k * 1.25, wall, 12); ball([f, l, t + k * 1.7], [k * 1.1, k * 1.1, k * 1.1], cap, 6, [0, PI / 2]); t += k * 2.7; }
    if (spire) { tube([f, l, t - 0.01], [f, l, t + spire], 0.009, 0.004, mat('#d9a441', null, { gloss: 0.9 }), 5); ball([f, l, t + spire * 0.35], 0.018, mat('#d9a441', null, { gloss: 0.9 }), 5); }
    if (lit) m.lamp([f + r * 1.2, l + r * 1.2, z + drum], r * 2.4, 1.3);
    return t + spire;
  };
  /** Bandera al viento en su mástil; franjas de arriba abajo. */
  const flag = (f, l, h = 1.1, stripes = ['#2f6fd0', '#f7f8f6', '#2f6fd0'], z = 0, k = 1) => {
    tube([f, l, z], [f, l, z + 0.03], 0.045, 0.04, A.stone('#c3c8cf', 0.05), 9); tube([f, l, z], [f, l, z + h], 0.012, 0.008, A.metal('#dfe5ea', 0.6), 6); ball([f, l, z + h + 0.01], 0.018, mat('#d9a441', null, { gloss: 0.9 }), 5);
    if (c.quiet && !o.vacant && o.closed) return; // cerrado: bandera recogida
    const H = 0.19 * k;
    const fm = mat(stripes[0], (q) => { const i = min(stripes.length - 1, floor(((q.b) / H) * stripes.length)); q.r = ramp7(stripes[stripes.length - 1 - i]); q.s = sin(q.a * 30 / k) * 0.8; }, { noShadow: 1, snow: 0 });
    const P = (t) => [f + sin(t * 5) * 0.022 * k + 0.02 * t, l - 0.01 - t * 0.3 * k, -0.02 * t * t];
    const N = 8;
    group(() => { for (let i = 0; i < N; i++) { const [p, q] = [P(i / N), P((i + 1) / N)]; const zt = z + h - 0.02; const a = [(i / N) * 0.3 * k, ((i + 1) / N) * 0.3 * k]; poly([[p[0], p[1], zt - H + p[2]], [q[0], q[1], zt - H + q[2]], [q[0], q[1], zt + q[2]], [p[0], p[1], zt + p[2]]], fm, [[a[0], 0], [a[1], 0], [a[1], H], [a[0], H]], [1, 0.2, 0.1]); } });
  };
  /** Figura de bronce sobre pedestal. */
  const statue = (f, l, k = 1, material = null, z = 0) => at([f, l, z], () => {
    const st = A.stone('#c9c4b6', 0.06);
    const bz = material || mat('#6f9484', (q) => { q.s = noise(q.f * 40, q.z * 40, 3) > 0.6 ? -0.6 : 0.2; }, { gloss: 0.5 });
    box(-0.14, 0.14, -0.14, 0.14, 0, 0.05, st); box(-0.1, 0.1, -0.1, 0.1, 0.05, 0.24, st); box(-0.12, 0.12, -0.12, 0.12, 0.24, 0.27, st); box(0.1, 0.104, -0.06, 0.06, 0.11, 0.18, mat('#d9a441', null, { gloss: 0.8 }));
    group(() => { for (const s of [-0.025, 0.025]) tube([s * 0.5, s, 0.27], [0, s * 0.7, 0.42], 0.022, 0.026, bz, 6); tube([0, 0, 0.41], [0, 0, 0.56], 0.055, 0.05, bz, 8); ball([0.004, 0, 0.625], [0.036, 0.034, 0.042], bz, 7); tube([0, 0.05, 0.545], [0.11, 0.1, 0.62], 0.018, 0.012, bz, 5); tube([0, -0.05, 0.545], [0.03, -0.075, 0.42], 0.018, 0.014, bz, 5); tube([-0.03, 0, 0.54], [-0.06, 0, 0.29], 0.05, 0.075, bz, 7); });
  }, [k, 0, 0], [0, k, 0], [0, 0, k]);

  /** Fuente redonda de dos platos. */
  const fountain = (f, l, r = 0.36, tiers = 2) => {
    const st = A.stone('#d3cbbb', 0.06);
    const ice = look.snow > 0.6;
    const wm = mat(['#174f66', '#226c84', '#358ca2', '#55adbd', '#7cc6d0', '#aee0e6', '#ffffff'], null, { snow: 0, edge: 0.4 });
    const wet = (cx) => mat(ice ? '#d6e8f4' : '#358ca2', (q) => { if (ice) return; q.r = wm.r; const d = hypot(q.a - f, q.b - l); const w = fr(d * 11 - noise(q.f * 9, q.l * 9, 3) * 0.8); q.s = w < 0.16 ? 1.6 : w < 0.3 ? 0.4 : -0.6; if (lit) q.e = 3 + (w < 0.16 ? 1.6 : 0); void cx; }, { snow: 0, edge: 0.4 });
    const bowl = (z, h, rr) => { const N = 22; const P = (t, k, zz) => [f + cos(t) * rr * k, l + sin(t) * rr * k, zz]; tube([f, l, z], [f, l, z + h], rr * (z ? 0.55 : 1), rr, st, N, false); group(() => { for (let i = 0; i < N; i++) { const [p, q] = [(i / N) * 2 * PI, ((i + 1) / N) * 2 * PI]; poly([P(p, 1, z + h), P(q, 1, z + h), P(q, 0.86, z + h), P(p, 0.86, z + h)], st, null, [0, 0, 1]); } }); slab(Array.from({ length: N }, (_, i) => P((i / N) * 2 * PI, 0.87, 0).slice(0, 2)), z + h - 0.03, z + h - 0.022, wet()); };
    bowl(0, 0.1, r);
    tube([f, l, 0.06], [f, l, 0.3], 0.045, 0.03, st, 9); bowl(0.24, 0.05, r * 0.5);
    if (tiers > 1) { tube([f, l, 0.28], [f, l, 0.44], 0.028, 0.02, st, 8); bowl(0.4, 0.035, r * 0.26); }
    if (!ice && !quiet) { const jet = mat('#eaf6fc', (q) => { if (lit) q.e = 4.8; }, { edge: 0, snow: 0, noShadow: 1 }); const z = tiers > 1 ? 0.44 : 0.3; tube([f, l, z], [f, l, z + 0.16], 0.01, 0.006, jet, 5); for (let i = 0; i < 10; i++) { const t = (i / 10) * 2 * PI; const d = (a) => [f + cos(t) * r * a, l + sin(t) * r * a]; m.path([[...d(0.48), 0.28], [...d(0.56), 0.27], [...d(0.63), 0.19], [...d(0.66), 0.08]], 0.006, jet, 4); if (i % 2) m.path([[f, l, z + 0.16], [...d(0.1), z + 0.15], [...d(0.17), z + 0.02]], 0.005, jet, 3); } }
    if (lit) m.lamp([f, l, 0.3], r * 3.2, 1.6);
  };
  /** Piscina con su borde, escalerilla, tumbonas y sombrilla. */
  const pool = (f0, f1, l0, l1, z = 0, q = {}) => {
    const st = mat('#eee6d6', (k) => { const g = fr((k.f + k.l) / 0.12); k.s = g < 0.1 ? -0.8 : 0; });
    for (const b of [[f0 - 0.05, f1 + 0.05, l0 - 0.05, l0], [f0 - 0.05, f1 + 0.05, l1, l1 + 0.05], [f0 - 0.05, f0, l0, l1], [f1, f1 + 0.05, l0, l1]]) box(...b, z, z + 0.03, st);
    if (look.snow > 0.6) { box(f0, f1, l0, l1, z, z + 0.02, mat('#7fa6c4', null)); return; }
    A.water(f0, f1, l0, l1, z + 0.016, true);
    if (lit) m.lamp([(f0 + f1) / 2, (l0 + l1) / 2, z + 0.12], 0.9, 1.3);
    const steel = A.metal('#dfe6ec', 0.9);
    for (const s of [0, 0.06]) m.path([[f0 + 0.1 + s, l1 - 0.02, z + 0.01], [f0 + 0.1 + s, l1 - 0.01, z + 0.12], [f0 + 0.1 + s, l1 + 0.05, z + 0.12], [f0 + 0.1 + s, l1 + 0.06, z + 0.03]], 0.006, steel, 4);
    (q.beds || []).forEach(([f, l, a], i) => lounger(f, l, a, ['#e8703a', '#3fa6c4', '#f2c230'][i % 3], z));
    if (q.shade) at([0, 0, z], () => A.parasol(q.shade[0], q.shade[1], q.colors || ['#e8703a', '#faf5ea'], 0.34, 0.19));
  };
  const lounger = (f, l, a = 0, color = '#3fa6c4', z = 0) => turn([f, l, z], a, () => { const w = A.wood('#c79a62'); box(-0.12, 0.08, -0.042, 0.042, 0.04, 0.055, w); for (const [x, y] of [[-0.11, -0.036], [-0.11, 0.036], [0.07, -0.036], [0.07, 0.036]]) box(x - 0.006, x + 0.006, y - 0.006, y + 0.006, 0, 0.04, w); const cm = mat(color, (q) => { if (fr(q.a / 0.03) < 0.3) q.r = ramp7('#faf5ea'); }); box(-0.02, 0.08, -0.036, 0.036, 0.055, 0.068, cm); poly([[-0.02, -0.036, 0.06], [-0.02, 0.036, 0.06], [-0.13, 0.036, 0.13], [-0.13, -0.036, 0.13]], cm, null, [0.6, 0, 1]); });

  // ---- juegos y pistas ----
  const swings = (f, l, n = 2) => {
    const red = A.metal('#e5462f', 0.5);
    const L = n * 0.17;
    for (const s of [-L / 2 - 0.05, L / 2 + 0.05]) for (const d of [-0.09, 0.09]) tube([f + d, l + s, 0], [f, l + s, 0.4], 0.011, 0.011, red, 5);
    tube([f, l - L / 2 - 0.05, 0.4], [f, l + L / 2 + 0.05, 0.4], 0.012, 0.012, red, 6);
    for (let i = 0; i < n; i++) { const y = l - L / 2 + (i + 0.5) * 0.17; const sw = [0.05, -0.03, 0.02][i % 3]; for (const d of [-0.032, 0.032]) tube([f, y + d, 0.4], [f + sw, y + d, 0.12], 0.003, 0.003, A.iron, 3); box(f + sw - 0.024, f + sw + 0.024, y - 0.038, y + 0.038, 0.11, 0.122, mat('#2f6fd0')); }
  };
  /** Torre de juegos con tejadillo, tobogán y escalera. */
  const playTower = (f, l, a = 0) => turn([f, l, 0], a, () => {
    const w = A.wood('#d9a05a');
    const red = mat('#e5462f');
    for (const [x, y] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) box(x - 0.014, x + 0.014, y - 0.014, y + 0.014, 0, 0.52, w);
    box(-0.115, 0.115, -0.115, 0.115, 0.24, 0.26, w);
    for (const y of [-0.1, 0.1]) box(-0.1, 0.1, y - 0.006, y + 0.006, 0.28, 0.36, mat('#f2c230', (q) => { if (hypot(fr(q.a / 0.066) - 0.5, (q.b - 0.32) / 0.066) < 0.25) q.s = -2.5; }));
    A.hip(-0.11, 0.11, -0.11, 0.11, 0.5, 0.16, mat('#2f8f7a', (q) => { if (fr(q.a / 0.05) < 0.2) q.s = -0.8; }), { e: 0.03, edge: red, gutter: false, ridge: false });
    const sm = mat('#3fa6e0', null, { gloss: 0.9 });
    group(() => { const P = [[0.11, 0.25], [0.2, 0.19], [0.32, 0.08], [0.42, 0.035], [0.48, 0.032]]; for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]]; poly([[p[0], -0.05, p[1]], [q[0], -0.05, q[1]], [q[0], 0.05, q[1]], [p[0], 0.05, p[1]]], sm); for (const y of [-0.05, 0.05]) tube([p[0], y, p[1] + 0.02], [q[0], y, q[1] + 0.02], 0.014, 0.014, sm, 5); } });
    for (const y of [-0.045, 0.045]) tube([-0.24, y, 0], [-0.11, y, 0.27], 0.009, 0.009, red, 5); for (let i = 1; i < 6; i++) tube([-0.24 + i * 0.022, -0.045, i * 0.045], [-0.24 + i * 0.022, 0.045, i * 0.045], 0.007, 0.007, red, 4);
  });
  const seesaw = (f, l, a = 0) => turn([f, l, 0], a, () => { tube([0, 0, 0], [0, 0, 0.08], 0.03, 0.014, mat('#2f6fd0'), 6); tube([-0.22, 0, 0.04], [0.22, 0, 0.13], 0.014, 0.014, mat('#f2c230'), 5); for (const s of [-1, 1]) tube([s * 0.17, -0.03, 0.085 + s * 0.035 + 0.03], [s * 0.17, 0.03, 0.085 + s * 0.035 + 0.03], 0.006, 0.006, A.iron, 4); });
  /** Canasta de baloncesto; `d`: hacia dónde mira a lo largo de l (o de f con axis 'f'). */
  const hoop = (f, l, d = 1, axis = 'l') => at([f, l, 0], () => {
    const st = A.metal('#4a5568', 0.4);
    tube([0, 0, 0], [0, 0, 0.46], 0.016, 0.014, st, 6); tube([0, 0, 0.45], [0, 0.1, 0.55], 0.012, 0.01, st, 5);
    box(-0.12, 0.12, 0.1, 0.112, 0.47, 0.64, mat('#f4f6f8', (q) => { const [x, z] = [abs(q.a), q.b - 0.47]; if (x > 0.105 || z < 0.014 || z > 0.156 || (x > 0.032 && x < 0.046 && z > 0.02 && z < 0.085) || (x < 0.046 && z > 0.075 && z < 0.088)) q.r = ramp7('#e5462f'); }));
    const om = mat('#f2702a'); group(() => { for (let i = 0; i < 10; i++) { const [p, q] = [(i / 10) * 2 * PI, ((i + 1) / 10) * 2 * PI]; tube([cos(p) * 0.042, 0.16 + sin(p) * 0.042, 0.495], [cos(q) * 0.042, 0.16 + sin(q) * 0.042, 0.495], 0.006, 0.006, om, 4); } });
    tube([0, 0.16, 0.42], [0, 0.16, 0.495], 0.024, 0.042, mat('#f7f8f6', (q) => (fr((q.a + q.b) / 0.03) < 0.35 || fr((q.a - q.b) / 0.03) < 0.35 ? undefined : false), { holes: 1, edge: 0, noShadow: 1 }), 10, false);
  }, axis === 'l' ? [1, 0, 0] : [0, 1, 0], axis === 'l' ? [0, d, 0] : [d, 0, 0]);
  const goal = (f, l, d = 1, W = 0.42) => { // portería a lo largo de l que mira a d·f
    const w = A.white; const h = 0.2; const net = mat('#eef2f4', (q) => { const g = max(0.032, px * 2.4); return fr(q.a / g) < 0.28 || fr(q.b / g) < 0.28 ? undefined : false; }, { holes: 1, edge: 0, noShadow: 1, snow: 0 });
    for (const s of [-W / 2, W / 2]) { tube([f, l + s, 0], [f, l + s, h], 0.01, 0.01, w, 5); tube([f, l + s, h], [f - d * 0.12, l + s, 0], 0.005, 0.005, w, 4); } tube([f, l - W / 2, h], [f, l + W / 2, h], 0.01, 0.01, w, 5);
    poly([[f, l - W / 2, h], [f, l + W / 2, h], [f - d * 0.12, l + W / 2, 0], [f - d * 0.12, l - W / 2, 0]], net, [[0, 0], [W, 0], [W, 0.23], [0, 0.23]], [d, 0, 1]);
  };
  /** Pinta una pista con sus líneas. kind: 'basket' | 'soccer' (a lo largo de l o de f). */
  const court = (f0, f1, l0, l1, kind) => {
    if (stage.on) { const [a, b] = [c.uv(f0, l0), c.uv(f1, l1)]; stage.courts.push([min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), kind]); } // donde juegan el partido
    const long = l1 - l0 > f1 - f0;
    const [La, Lb] = long ? [l1 - l0, f1 - f0] : [f1 - f0, l1 - l0];
    const soccer = kind === 'soccer';
    const [pa, pb] = soccer ? [null, null] : [c.paint('#c8603c', 0.6), c.paint('#3f86b8', 0.6)];
    const white = c.paint('#f4f6f4', 0.6);
    const grass = [[104, 168, 74, 255], [92, 154, 66, 255]];
    c.fl(f0, f1, l0, l1, (f, l, x, y) => {
      const [a, b] = long ? [l - l0, f - f0] : [f - f0, l - l0];
      const e = min(a, b, La - a, Lb - b);
      const t = max(0.012, px);
      const g = min(a, La - a);
      const mid = hypot(a - La / 2, b - Lb / 2);
      const inBox = g < (soccer ? 0.28 : 0.3) && abs(b - Lb / 2) < (soccer ? 0.3 : 0.13);
      const on = (v) => abs(v) < t * 0.6;
      if (on(e - 0.05) || (e > 0.05 && (on(a - La / 2) || on(mid - (soccer ? 0.2 : 0.13)) || (g < (soccer ? 0.28 : 0.3) + t / 2 && on(abs(b - Lb / 2) - (soccer ? 0.3 : 0.13))) || (abs(b - Lb / 2) < (soccer ? 0.3 : 0.13) && on(g - (soccer ? 0.28 : 0.3))) || (!soccer && on(hypot(g - 0.3, b - Lb / 2) - 0.13) && g > 0.3)))) return white(f, l, x, y);
      if (soccer) { if (c.snowAt(x, y, 0.9)) return [244, 248, 252, 255]; const q = grass[floor(a / 0.2) & 1]; const n = hash(x, y, 9); return n > 0.86 ? q.map((v, i) => (i < 3 ? v * 1.1 : v)) : n < 0.1 ? q.map((v, i) => (i < 3 ? v * 0.9 : v)) : q; }
      return (e < 0.05 || inBox || mid < 0.13 ? pb : pa)(f, l, x, y);
    });
  };
  /** Punto de carga de coche eléctrico. */
  const charger = (f, l) => { box(f - 0.028, f + 0.028, l - 0.035, l + 0.035, 0, 0.24, mat('#eef2f4'), { f: mat('#3f9a63', (q) => { const z = q.b; if (z > 0.15 && z < 0.21) { q.r = ramp7('#7fe0ff'); if (lit) q.e = 5; else q.t = 4; } }) }); m.path([[f + 0.03, l + 0.02, 0.14], [f + 0.06, l + 0.05, 0.05], [f + 0.1, l + 0.04, 0.03]], 0.006, A.iron, 4); };

  /** Escudo o símbolo en la pared: 'cross', 'shield', 'flame', 'star', 'book', 'atom'. */
  const ICONS = {
    cross: (x, y) => ((abs(x) < 0.3 && abs(y) < 0.86) || (abs(y) < 0.3 && abs(x) < 0.86) ? 1 : 0),
    shield: (x, y) => { const w = y > -0.1 ? 0.78 : 0.78 * sqrt(max(0, 1 - ((y + 0.1) / 0.85) ** 2)); if (abs(x) > w || y > 0.86 || y < -0.95) return 0; const a = atan2(x, y - 0.1); const r = hypot(x, y - 0.1); return r < 0.24 + 0.2 * abs(cos(a * 2.5)) ? 2 : abs(x) > w - 0.14 || y > 0.72 ? 2 : 1; },
    flame: (x, y) => { const t = (y + 0.9) / 1.8; if (t < 0 || t > 1) return 0; const w = 0.72 * sqrt(max(0, sin(PI * t ** 0.62))) * (1 - t * 0.45); const sway = 0.16 * sin(t * 5); return abs(x - sway) < w * 0.45 && t < 0.55 ? 2 : abs(x - sway) < w ? 1 : 0; },
    star: (x, y) => { const a = atan2(x, y); const r = hypot(x, y); const k = abs(fr((a / (2 * PI)) * 5 + 0.5) - 0.5) * 2; return r < 0.9 - 0.52 * (1 - k) ** 0.75 ? 1 : 0; },
    book: (x, y) => (abs(x) < 0.88 && y > -0.62 + 0.14 * abs(sin(abs(x) * 3)) && y < 0.42 + 0.22 * abs(sin(abs(x) * 3)) ? (abs(x) < 0.06 || (fr(y * 3.3) < 0.3 && abs(x) > 0.2 && abs(x) < 0.72) ? 2 : 1) : 0),
    atom: (x, y) => { if (hypot(x, y) < 0.18) return 2; for (let i = 0; i < 3; i++) { const t = (i * PI) / 3; const [a, b] = [x * cos(t) + y * sin(t), -x * sin(t) + y * cos(t)]; if (abs(hypot(a / 0.92, b / 0.36) - 1) < 0.16) return 1; } return 0; },
  };
  const icon = (side, w, a, z, s, kind, { bg = null, ink = '#ffffff', ink2 = '#f2c230', round = false, d = 0.025, glow = true } = {}) => onWall(side, w, () => {
    const [i1, i2] = [ramp7(ink), ramp7(ink2)];
    const flip = (side === 'f') === (c.front === 'u') ? -1 : 1;
    const im = mat(bg || ink, (q) => { const [x, y] = [((q.a - a) / (s / 2)) * flip, (q.b - z) / (s / 2)]; if (round && hypot(x, y) > 1) return false; const v = ICONS[kind](x * 1.12, y * 1.12); if (!v) { if (!bg) return false; if (round && hypot(x, y) > 0.9) q.r = i1; } else q.r = v === 2 ? i2 : i1; if (v) q.s = 0.5; if (lit && glow) q.e = v ? 5.6 : 3.6; return undefined; }, { holes: 1, snow: 0 , noShadow: bg ? 0 : 1 });
    const side2 = mat(bg || ink);
    if (bg && !round) box(a - s / 2, a + s / 2, 0, d, z - s / 2, z + s / 2, side2, { l: im }); else for (let i = 0; i < (bg ? 2 : 1); i++) poly([[a - s / 2, d * (1 - i * 0.5), z - s / 2], [a + s / 2, d * (1 - i * 0.5), z - s / 2], [a + s / 2, d * (1 - i * 0.5), z + s / 2], [a - s / 2, d * (1 - i * 0.5), z + s / 2]], im, [[a - s / 2, z - s / 2], [a + s / 2, z - s / 2], [a + s / 2, z + s / 2], [a - s / 2, z + s / 2]], [0, 1, 0]);
  });

  /** Casetón con césped para azoteas y tejados verdes. */
  const turf = mat('#6fa04c', (q) => { const n = hash(floor(q.a * 52), floor(q.b * 52), 3); q.s = (n - 0.5) * 1.8; if (n > 0.975 && A.cover(0.3) > 0.5) q.r = ramp7(['#f0506a', '#ffd23f', '#ffffff'][floor(n * 1000) % 3]); });
  /** Marquesina de chapa fina con tirantes. */
  const canopy = (f, l0, l1, d, z, material, t = 0.035) => { box(f, f + d, l0, l1, z, z + t, material); for (const l of [l0 + 0.05, l1 - 0.05]) tube([f + d - 0.05, l, z + t], [f, l, z + t + 0.16], 0.006, 0.006, A.iron, 4); if (lit) { for (let l = l0 + 0.1; l < l1 - 0.05; l += 0.18) box(f + d * 0.45, f + d * 0.45 + 0.04, l - 0.02, l + 0.02, z - 0.008, z, mat(K.GLOW, (q) => { q.e = 6; })); m.lamp([f + d * 0.6, (l0 + l1) / 2, z - 0.12], 1.1, 2); } };
  /** Puertas automáticas de cristal. */
  const entrance = (side, w, a, z, W, H, frame = '#e8eef5') => { onWall(side, w, () => { const n = 4; const t = line(0.011); const [fm, gl] = [ramp7(frame), ramp7('#8fc4dc')]; if (o.closed) { box(a - W / 2, a + W / 2, 0, 0.02, z, z + H, A.planks('#8a5f36', H / 5)); return; } box(a - W / 2, a + W / 2, 0, 0.02, z, z + H, mat(frame, (q) => { q.g = 0; const x = q.a - a + W / 2; const k = fr((x / W) * n) * (W / n); const y = q.b - z; if (k < t || W / n - k < t * 0.4 || y > H - t * 1.5 || y < t || (y > H * 0.76 && y < H * 0.76 + t)) { q.r = fm; return; } q.g = 1; if (lit) { q.r = WARM[1]; q.e = 5.3 - (y < H * 0.3 && hash(floor(x / 0.05), 1, 5) < 0.4 ? 1.5 : 0); } else if (night || quiet) { q.r = DARK; q.t = 1.6; } else { q.r = gl; q.t = fr((x + y * 0.8) * 3.4) < 0.22 ? 5 : 2.4 + y / H; } }, { pane: 2, snow: 0 })); }); if (lit) m.lamp(side === 'f' ? [w + 0.2, a, 0.25] : [a, w + 0.2, 0.25], 0.95, 2.2); };

  return { FLOOR, facade, curtain, glassAt, ironwork, pane, dress, balcony, solarField, helipad, helicopter, dish, mast, column, portico, dome, flag, statue, fountain, pool, lounger, swings, playTower, seesaw, hoop, goal, court, charger, icon, turf, canopy, entrance, DARK, WARM, SKY, line, far };
}
