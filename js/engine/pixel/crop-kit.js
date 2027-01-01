/**
 * EL CAMPO CON VOLUMEN
 * Cultivos que siguen el año (brotes, crecimiento, madurez, cosecha y barbecho), viñas, frutales con flor y fruta,
 * graneros de tejado quebrado, pacas, cercas de madera, molino de viento de bombeo y animales.
 * Lo usan la granja, el complejo agroindustrial y la huerta solar.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { hex, mix, shade, hash01 } from './pixel-canvas.js';
import { drawLivestock } from './livestock-art.js';

const { PI, cos, sin, max, min, abs, floor, round, hypot } = Math;
const fr = (v) => v - floor(v);
const clamp01 = (x) => max(0, min(1, x));
const SNOW = hex('#f4f8fc');
const known = new Map();
const hx = (s) => { let c = known.get(s); if (!c) { c = hex(s); known.set(s, c); } return c; };
const blend = (a, b, t) => { const [p, q] = [hx(a), hx(b)]; return [0, 1, 2].map((i) => round(p[i] + (q[i] - p[i]) * clamp01(t))); };

/** Estado de los cultivos según el momento del año (0 = final del invierno, 0,8 = primeras nieves). */
export function cropState(look) {
  const t = look.phase !== undefined ? look.phase : look.snow > 0.5 ? 0.9 : look.tint > 0.5 ? 0.72 : 0.35;
  const winter = t >= 0.8 || t < 0.06;
  return {
    t,
    winter,
    grow: winter ? 0 : clamp01((t - 0.06) / 0.36),
    ripe: winter ? 0 : clamp01((t - 0.45) / 0.2),
    harvest: winter ? 1 : clamp01((t - 0.64) / 0.14),
    blossom: t > 0.04 && t < 0.17,
    fruit: t > 0.4 && t < 0.7,
  };
}

const ROW = { lettuce: 0.2, cabbage: 0.22, carrot: 0.17, wheat: 0.1, pumpkin: 0.32, corn: 0.22, sunflower: 0.24 };
const STEP = { lettuce: 0.18, cabbage: 0.2, carrot: 0.07, wheat: 0.07, pumpkin: 0.28, corn: 0.16, sunflower: 0.14 };
/** Cuándo se recoge cada uno y cuánto dura la recogida. */
const REAP = { lettuce: [0.55, 0.14], cabbage: [0.66, 0.14], carrot: [0.6, 0.14], wheat: [0.64, 0.14], pumpkin: [0.72, 0.08], corn: [0.66, 0.14], sunflower: [0.62, 0.12] };

export function createCropKit(c) {
  const { m, A, K, look, seed, S, fl, ground, snowAt, night } = c;
  const { mat, box, tube, ball, poly, group } = m;
  const far = S < 4;
  const crop = cropState(look);
  const wear = c.o.wear || 0;
  const px = 1 / (22.6 * S);
  const dirt = (f, l, x, y) => { if (snowAt(x, y, 0.85)) return SNOW; const n = hash01(x, y, 14); const k = noise(f * 9, l * 9, 6); return n < 0.13 ? hx('#bfa27a') : n > 0.94 ? hx('#8c6f4c') : k > 0.66 ? hx('#9d7f5a') : hx('#a88a63'); };
  /** Camino de tierra con rodadas a lo largo de f, centrado en l. */
  const track = (mid) => (f, l, x, y) => { if (!snowAt(x, y, 0.8)) { const d = abs(abs(l - mid) - 0.1); if (d < 0.028) return hx('#8c6f4c'); if (abs(l - mid) < 0.05 && hash01(x, y, 15) < 0.45) return hx('#8fae62'); if (abs(l - mid) > 0.17 && hash01(x, y, 16) < (abs(l - mid) - 0.17) * 12) return null; } return dirt(f, l, x, y); };
  const gone = (type, q) => clamp01((crop.t - REAP[type][0]) / REAP[type][1]) > q;

  /** Sembrado de f0 a f1 y de l0 a l1, con los surcos a lo largo de l. */
  const field = (f0, f1, l0, l1, type) => {
    const rs = ROW[type];
    const ps = STEP[type];
    const g = crop.grow;
    const dry = crop.t > 0.3 && crop.t < 0.6;
    const canopy = { wheat: ['#5f9e3a', '#c99a34'], corn: ['#3f8a35', '#a8925a'], carrot: ['#3f7f2f', '#3f7f2f'], sunflower: ['#3f8a35', '#8a7a4a'] }[type];
    const cover = canopy && blend(canopy[0], canopy[1], crop.ripe).concat(255);
    const [s0, s1, s2] = dry ? ['#6f5138', '#8a6844', '#a07c54'] : ['#5f4331', '#7a5a3e', '#8f6c4a'];
    fl(f0, f1, l0, l1, (f, l, x, y) => {
      const r = fr((f - f0) / rs);
      const furrow = r < 0.36;
      if (look.snow > 0 && snowAt(x, y, furrow ? 0.75 : 1.08, 9)) return furrow ? hx('#cfdcea') : SNOW;
      if (canopy && !crop.winter) {
        const cut = gone(type, (f - f0) / (f1 - f0));
        const k = cut ? 0 : clamp01((g - 0.3) * 1.5) * (furrow ? 0.5 : 0.8);
        if (k > 0) return mix(furrow ? hx(s0) : hx(s1), shade(cover, furrow ? 0.66 : 0.8), k);
        if (cut && type !== 'carrot') return furrow ? hx('#a08a5a') : hash01(x, y, 17) < 0.3 ? hx('#dcc98e') : hx('#c4ae78');
      }
      const n = hash01(x, y, 13);
      return furrow ? (n < 0.12 ? hx(s1) : hx(s0)) : r > 0.84 || n < 0.14 ? hx(s2) : hx(s1);
    });
    if (crop.winter) return;
    for (let i = 0, f = f0 + rs * 0.68; f < f1 - 0.03; f += rs, i++) {
      if (gone(type, (f - f0) / (f1 - f0))) continue;
      if (g < 0.2) { // brotes: dos hojitas por mata, que se ven como una línea verde en cada surco
        for (let l = l0 + ps * 0.6; l < l1 - 0.03; l += ps) {
          if (hash01(round(f * 97), round(l * 97), 70) > 0.88) continue;
          const [a, b] = c.at(f, l);
          const [X, Y, r] = [round(a * S), round(b * S), max(1, round((0.4 + 1.6 * g + (ps > 0.12 ? 0.35 : 0)) * S))];
          for (let k = 0; k < r; k++) { ground.setPhys(X - 1 - k, Y - 1 - k, hx(k ? '#8fd45f' : '#5fa843')); ground.setPhys(X + k, Y - 1 - k, hx(k ? '#a9e276' : '#6dba4c')); if (r > 1) ground.setPhys(X + k, Y - k, hx('#5fa843')); }
          ground.setPhys(X, Y, hx('#4a8a38'));
        }
        continue;
      }
      row(type, f, l0 + 0.04, l1 - 0.04, g, i);
    }
  };
  const ragged = (col, h, edge, tip = null, cob = null) => { const t = tip && ramp7(tip); const b = cob && ramp7(cob); return mat(col, (q) => { const n = hash(floor(q.a / 0.022), floor(q.f * 40), 5); if (q.nz < 0.5 && q.b > h * (1 - edge * n)) return false; if (wear >= 50 && hash(floor(q.a / 0.3), floor(q.f * 9), 6) < (wear >= 75 ? 0.3 : 0.14)) return false; q.s = n > 0.7 ? 0.7 : n < 0.3 ? -0.8 : 0; if (q.nz < 0.5) q.s -= (1 - q.b / h) * 1.5; if (t && (q.nz > 0.5 || q.b > h * 0.72)) { q.r = t; q.s = n > 0.5 ? 0.5 : -0.4; } if (b && q.nz < 0.5 && hash(floor(q.a / 0.06), floor(q.b / 0.07), 8) > 0.86) { q.r = b; q.s = 0.4; } }, { holes: 1, edge: 0.35, snow: 0.3 }); };
  const row = (type, f, l0, l1, g, i) => {
    const wob = (k) => (hash(i, k, seed + 40) - 0.5) * 0.02;
    if (type === 'wheat') {
      const h = (0.05 + 0.17 * g) * (0.94 + hash(i, 2, 3) * 0.12);
      box(f - 0.032, f + 0.032, l0, l1, 0, h, ragged(blend('#5f9e3a', '#d6a93a', crop.ripe), h, 0.4, g > 0.6 ? blend('#8fc458', '#f1d27a', crop.ripe) : null));
    } else if (type === 'corn') {
      const h = (0.08 + 0.42 * g) * (0.95 + hash(i, 2, 3) * 0.1);
      const col = blend('#4f9a3a', '#c8ad6a', crop.ripe);
      const tip = g > 0.8 ? blend('#8fbf4f', '#e8c766', 0.3 + crop.ripe) : null;
      const leafy = ragged(col, h * 0.8, 0.45, null, crop.ripe > 0.1 ? '#facc15' : null);
      const ears = ragged(tip || col, h, 0.9);
      box(f - 0.05, f + 0.05, l0, l1, 0, h * 0.8, mat(leafy.r, (q) => { if (q.nz > 0.5) { const n = hash(floor(q.a / 0.03), floor(q.b / 0.03), 11); q.s = n > 0.6 ? 0.8 : n < 0.35 ? -1.2 : 0; return n > 0.9 ? false : undefined; } return leafy.fn(q); }, { holes: 1, edge: 0.3, snow: 0.3 }));
      for (let l = l0 + 0.03, k = 0; l < l1 - 0.02; l += far ? 0.12 : 0.055, k++) { const z = h * (0.9 + hash(i, k, 12) * 0.22); tube([f + wob(k), l, h * 0.72], [f + wob(k + 9), l + wob(k + 20), z], far ? 0.016 : 0.011, 0.004, ears.r === undefined ? ears : mat(tip || col, null, { edge: 0.3 }), 3, false); }
      if (!far) group(() => { for (let l = l0 + 0.05; l < l1; l += 0.11) { const a = hash(i, floor(l * 50), 9) * 6.28; const t = blend('#5fae42', '#d6bd78', crop.ripe); poly([[f, l - 0.01, h * 0.7], [f, l + 0.01, h * 0.7], [f + cos(a) * 0.07, l + sin(a) * 0.07, h * 1.02]], mat(t, null, { edge: 0.3 }), null, [0.5, 0.5, 0.7]); } });
    } else if (type === 'carrot') {
      const h = 0.03 + 0.09 * g;
      box(f - 0.035, f + 0.035, l0, l1, 0, h, ragged('#4a9238', h, 0.7, '#6fb84a'));
      if (crop.ripe > 0.2 && !far) for (let l = l0 + 0.05; l < l1; l += 0.13) ball([f + 0.045, l, 0.012], [0.015, 0.015, 0.02], mat('#f97316'), 4);
    } else if (type === 'sunflower') {
      const h = 0.1 + 0.42 * g;
      box(f - 0.03, f + 0.03, l0, l1, 0, h * 0.74, ragged(blend('#4f9a3a', '#9a8a4a', crop.ripe), h * 0.74, 0.5));
      if (g > 0.6) for (let l = l0 + 0.06, k = 0; l < l1; l += STEP.sunflower, k++) {
        const z = h * (0.86 + hash(i, k, 7) * 0.14);
        const r = 0.046;
        if (!far) tube([f, l, h * 0.5], [f, l, z], 0.006, 0.006, mat('#4f8a3a'), 3, false);
        tube([f - 0.006, l, z], [f + 0.012, l + 0.004, z + 0.004], r, r, mat('#f5c22c'), 10, true, mat('#f5c22c', (q) => { const d = hypot(q.a, q.b) / r; if (d < 0.45) { q.r = ramp7('#6b3f22'); q.s = d < 0.2 ? 0.5 : 0; } else q.s = fr(Math.atan2(q.a, q.b) * 2.4) < 0.3 ? -0.7 : crop.ripe > 0.7 ? -0.8 : 0.4; }, { edge: 0.5 }));
      }
    } else {
      const [r0, col] = type === 'lettuce' ? [0.03 + 0.045 * g, ['#8fd060', '#7cc45a', '#9a5a8a']] : type === 'cabbage' ? [0.03 + 0.055 * g, crop.ripe > 0.5 ? ['#7aa889', '#8fb89a', '#7aa889'] : ['#5e9e6e', '#6fae7c', '#5e9e6e']] : [0.04 + 0.05 * g, ['#4f9a45', '#5ca548', '#4f9a45']];
      for (let k = 0, l = l0 + STEP[type] * 0.5; l < l1 - 0.02; l += STEP[type], k++) {
        const n = hash(i, k, seed + 41);
        if (wear >= 50 && n < (wear >= 75 ? 0.25 : 0.12)) continue;
        const r = r0 * (0.85 + n * 0.3);
        const [a, b] = [f + wob(k), l + wob(k + 50)];
        const leaf = mat(col[type === 'lettuce' ? (i % 4 === 3 ? 2 : floor(n * 2)) : floor(n * 3)], (q) => { const t = fr(q.a / 0.55 + q.b * 0.3); q.s = t < 0.22 ? -1 : t > 0.7 ? 0.6 : 0; }, { edge: 0.6, snow: 0.3 });
        ball([a, b, r * 0.5], [r, r, r * 0.72], leaf, 5, [0, PI * 0.62]);
        if (type === 'pumpkin' && crop.ripe > 0.12 && n > 0.25) { const R = 0.032 + 0.034 * crop.ripe; ball([a + 0.05, b + 0.05, R * 0.72], [R, R, R * 0.76], mat(crop.ripe > 0.5 ? '#f2791c' : '#d9a53a', (q) => { q.s = fr(q.a * 1.6) < 0.25 ? -0.9 : 0.1; }, { gloss: 0.3 }), 6); tube([a + 0.05, b + 0.05, R * 1.4], [a + 0.054, b + 0.05, R * 1.4 + 0.02], 0.007, 0.005, mat('#5f7a3a'), 4); }
      }
    }
  };
  /** Viña en espaldera a lo largo de f. */
  const vines = (f0, f1, l0, l1, gap = 0.34) => {
    fl(f0, f1, l0, l1, (f, l, x, y) => { const d = abs(fr((l - l0) / gap) - 0.5); if (snowAt(x, y, 0.95, 9)) return d < 0.16 ? hx('#cfdcea') : SNOW; if (d < 0.17) { const n = hash01(x, y, 13); return n < 0.16 ? hx('#a07c54') : n > 0.9 ? hx('#5f4331') : hx('#86643f'); } return c.lawnAt(f, l, x, y); });
    const wood = A.wood('#7a5638');
    const green = A.leafTone('#5a9a3c', 0.5);
    for (let i = 0, l = l0 + gap / 2; l < l1; l += gap, i++) {
      const n = max(1, round((f1 - f0 - 0.2) / 0.62));
      for (let k = 0; k <= n; k++) tube([f0 + 0.1 + ((f1 - f0 - 0.2) * k) / n, l, 0], [f0 + 0.1 + ((f1 - f0 - 0.2) * k) / n, l, 0.3], 0.013, 0.012, wood, 5);
      for (const z of [0.14, 0.28]) tube([f0 + 0.1, l, z], [f1 - 0.1, l, z], max(0.004, px * 0.5), max(0.004, px * 0.5), A.iron, 3, false);
      if (!far) for (let f = f0 + 0.2; f < f1 - 0.1; f += 0.2) tube([f, l, 0], [f + 0.02, l, 0.13], 0.011, 0.008, mat('#5a4030'), 4, false);
      const keep = crop.winter ? 0 : (0.3 + 0.7 * crop.grow) * min(1, A.cover(0.4) + 0.1);
      if (keep < 0.08) { if (!far) for (let f = f0 + 0.16; f < f1 - 0.1; f += 0.07) tube([f, l, 0.13], [f + 0.03 * (hash(i, floor(f * 90), 4) - 0.5), l, 0.24 + hash(i, floor(f * 80), 5) * 0.08], 0.004, 0.003, mat('#6a4a34'), 3, false); continue; }
      const grape = crop.t > 0.42 && crop.t < 0.72;
      const leaf = mat(green, (q) => { const a = hash(floor(q.a / 0.03), floor(q.z / 0.028), 21 + i); if (a > keep || q.z < 0.1 + 0.05 * hash(floor(q.a / 0.06), i, 22) || q.z > 0.36 - 0.07 * hash(floor(q.a / 0.045), i, 23)) return false; if (grape && q.z < 0.2 && a < keep * 0.24) { q.r = ramp7(i % 3 === 2 ? '#b8c850' : '#6a2f8f'); q.s = fr(a * 40) > 0.5 ? 0.7 : -0.2; return; } q.s = a < 0.2 * keep ? -1 : a > 0.72 * keep ? 0.8 : 0; }, { holes: 1, edge: 0.35, snow: 0.4 });
      box(f0 + 0.1, f1 - 0.1, l - 0.045, l + 0.045, 0.1, 0.35, leaf);
    }
  };
  /** Frutal: con flor en primavera y fruta en verano. */
  const fruitTree = (f, l, k = 0.72, fruit = '#e5462f') => {
    A.tree(f, l, k, crop.blossom ? 'blossom' : 'round');
    if (crop.fruit && !far) for (let i = 0; i < 11; i++) { const t = hash(i, floor(f * 31), 51) * 2.2 - 0.3; const u = hash(i, floor(l * 31), 52); ball([f + cos(t) * 0.2 * k * 1.1, l + sin(t) * 0.2 * k * 1.1, (0.42 + u * 0.28) * k], 0.019, mat(fruit, null, { gloss: 0.5 }), 4); }
  };
  const orchard = (f0, f1, l0, l1, colors = ['#e5462f'], gap = 0.56) => { const [n, k] = [max(1, floor((f1 - f0) / gap)), max(1, floor((l1 - l0) / gap))]; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) fruitTree(f0 + ((i + 0.5) * (f1 - f0)) / n + (hash(i, j, 53) - 0.5) * 0.06, l0 + ((j + 0.5) * (l1 - l0)) / k + (hash(i, j, 54) - 0.5) * 0.06, 0.66 + hash(i, j, 55) * 0.12, colors[(i + j) % colors.length]); };
  /** Prado con franjas de siega. */
  const meadow = (f0, f1, l0, l1) => fl(f0, f1, l0, l1, (f, l, x, y) => { const g = c.lawnAt(f, l, x, y); return !look.snow && fr(l * 2.2) < 0.5 ? shade(g, 0.93) : g; });

  /** Cerca de madera de dos tablas entre los puntos dados ([f, l]). */
  const cerca = (pts, color = '#9a7048', skip = null) => { const w = A.wood(color); for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]]; const L = hypot(q[0] - p[0], q[1] - p[1]); const n = max(1, round(L / 0.3)); const e = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; for (let j = 0; j <= n; j++) { const [f, l] = e(j / n); if (skip && skip(f, l)) continue; box(f - 0.016, f + 0.016, l - 0.016, l + 0.016, 0, 0.24, w); if (j === n) continue; const [g, h] = e((j + 1) / n); if (skip && skip(g, h)) continue; group(() => { for (const z of [0.09, 0.18]) tube([f, l, z], [g, h, z], 0.0125, 0.0125, w, 4, false); }); } } };
  const bale = (f, l, z = 0, round2 = false, along = 'f') => { const hay = (k) => mat('#dcb95a', (q) => { const n = noise(q.a * 60, q.b * 60, 3); q.s = n > 0.66 ? -0.9 : n < 0.25 ? 0.7 : 0; if (k && fr(q.b / 0.09) < 0.1) q.s = -1.3; }); if (round2) { const r = 0.12; const d = along === 'f' ? [0.09, 0] : [0, 0.09]; tube([f - d[0], l - d[1], z + r], [f + d[0], l + d[1], z + r], r, r, hay(1), 16, true, mat('#e6c870', (q) => { q.s = fr(hypot(q.a, q.b) / 0.03 + Math.atan2(q.a, q.b) / (2 * PI)) < 0.35 ? -1 : 0.3; })); } else box(f - (along === 'f' ? 0.13 : 0.08), f + (along === 'f' ? 0.13 : 0.08), l - (along === 'f' ? 0.08 : 0.13), l + (along === 'f' ? 0.08 : 0.13), z, z + 0.13, mat('#dcb95a', (q) => { const n = noise((q.f + q.l) * 60, q.z * 60 + q.f * 20, 3); q.s = n > 0.66 ? -0.9 : n < 0.25 ? 0.7 : 0; if (q.nz < 0.5 && abs(fr(((along === 'f') === (q.nx > 0.5) ? q.l : q.f) / 0.1) - 0.5) < 0.05) q.s = -1.6; })); };

  /** Tejado quebrado de granero a lo largo de f o de l, con sus hastiales. */
  const gambrel = (f0, f1, l0, l1, z, h, along, top, wall, edge, e = 0.05) => {
    const swap = along === 'f' ? (a, b, k) => [a, b, k] : (a, b, k) => [b, a, k];
    const [a0, a1, b0, b1] = along === 'f' ? [f0, f1, l0, l1] : [l0, l1, f0, f1];
    const W = b1 - b0;
    const P = [[b0 - 0.05, z - 0.07], [b0 + W * 0.2, z + h * 0.66], [(b0 + b1) / 2, z + h], [b1 - W * 0.2, z + h * 0.66], [b1 + 0.05, z - 0.07]];
    const G = [[b0, z - 0.002], [b1, z - 0.002], [b1 - W * 0.2, z + h * 0.66 - 0.015], [(b0 + b1) / 2, z + h - 0.015], [b0 + W * 0.2, z + h * 0.66 - 0.015]];
    for (const s of [1, -1]) poly(G.map(([b, k]) => swap(s > 0 ? a1 : a0, b, k)), wall, G, swap(s, 0, 0));
    for (let i = 0; i < 4; i++) { const [lo, hi] = i < 2 ? [P[i], P[i + 1]] : [P[i + 1], P[i]]; A.slope(swap(a0 - e, lo[0], lo[1] + 0.02), swap(a1 + e, lo[0], lo[1] + 0.02), swap(a1 + e, hi[0], hi[1] + 0.02), swap(a0 - e, hi[0], hi[1] + 0.02), top, edge, 0.024); }
    tube(swap(a0 - e, (b0 + b1) / 2, z + h + 0.022), swap(a1 + e, (b0 + b1) / 2, z + h + 0.022), 0.016, 0.016, mat(top.r, null), 6);
    return z + h;
  };
  /** Granero completo: portón con aspas a la calle, pajar, respiradero y veleta. */
  const barn = (f0, f1, l0, l1, H, h, { color = '#b3352c', trim = '#f4efe4', roof = '#8d99a6', along = 'f', door = true, open = false, cupola = 1 } = {}) => {
    const wall = A.planks(color, 0.055);
    const tm = mat(trim);
    const top = A.seam(roof, 0.09);
    m.mass(f0, f1, l0, l1, 0, H + h * 0.5);
    A.block(f0, f1, l0, l1, 0, H, wall, { base: A.stone('#a39a8c', 0.06), baseH: 0.07, corners: tm });
    gambrel(f0, f1, l0, l1, H, h, along, top, wall, tm);
    const mid = (l0 + l1) / 2;
    if (door && along === 'f') m.onWall('f', f1, () => {
      const [w, k] = [min(0.3, (l1 - l0) * 0.26), min(0.5, H * 0.94)];
      if (open) { box(mid - w, mid + w, 0, 0.008, 0.01, k, mat('#3a2a22', (q) => { q.s = q.b < 0.1 ? 0.8 : 0; if (c.lit) { q.r = ramp7('#d99a4a'); q.e = 2.6 + (1 - q.b / k) * 1.8; } })); for (const s of [-1, 1]) box(mid + s * w * 1.5 - w * 0.5, mid + s * w * 1.5 + w * 0.5, 0.01, 0.03, 0.02, k, A.planks(color, 0.04)); } else for (const s of [-1, 1]) { const [a, b] = s < 0 ? [mid - w, mid - 0.004] : [mid + 0.004, mid + w]; box(a, b, 0, 0.014, 0.02, k, A.planks(color, 0.04)); group(() => { for (const [x0, x1, z0, z1] of [[a, b, 0.02, 0.05], [a, b, k - 0.03, k], [a, a + 0.026, 0.02, k], [b - 0.026, b, 0.02, k]]) box(x0, x1, 0.014, 0.024, z0, z1, tm); tube([a + 0.01, 0.02, 0.04], [b - 0.01, 0.02, k - 0.02], 0.011, 0.011, tm, 4, false); tube([b - 0.01, 0.02, 0.04], [a + 0.01, 0.02, k - 0.02], 0.011, 0.011, tm, 4, false); }); }
      box(mid - w * 2.05, mid + w * 2.05, 0, 0.03, k + 0.005, k + 0.03, A.iron);
      const y = H + h * 0.24; // puerta del pajar con su viga
      box(mid - 0.085, mid + 0.085, 0, 0.014, y, y + 0.2, mat('#4a3428', (q) => { if (abs(abs(q.a - mid) - 0.07) < 0.015 || q.b > y + 0.18 || q.b < y + 0.018) q.r = ramp7(trim); else if (q.b < y + 0.1 + 0.02 * sin(q.a * 90)) { q.r = ramp7('#dcb95a'); q.s = noise(q.a * 60, q.b * 60, 3) > 0.5 ? -0.5 : 0.3; } }));
      box(mid - 0.012, mid + 0.012, 0, 0.13, H + h * 0.86, H + h * 0.86 + 0.026, A.wood('#6a4a34')); tube([mid, 0.11, H + h * 0.86], [mid, 0.11, y + 0.24], 0.004, 0.004, A.iron, 3);
    });
    for (let i = 0; i < cupola; i++) K.cupola(f0 + ((f1 - f0) * (i + 0.5)) / cupola, mid, H + h - 0.01, 0.1, 0.15, wall, top);
    return H + h;
  };
  /** Molino de bombeo: torre de celosía con rueda de palas y cola. */
  const windpump = (f, l, h = 1.1, r = 0.2) => {
    const g = A.metal('#aeb9c4', 0.5);
    const P = (i, t) => { const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; const k = 0.15 * (1 - t * 0.82); return [f + a * k, l + b * k, h * t]; };
    group(() => { for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { tube(P(i, j / 5), P(i, (j + 1) / 5), 0.01, 0.009, g, 4, false); if (!far) { tube(P(i, j / 5), P(i + 1, (j + 1) / 5), 0.005, 0.005, g, 3, false); tube(P(i, (j + 1) / 5), P(i + 1, (j + 1) / 5), 0.006, 0.006, g, 3, false); } } });
    tube([f - 0.02, l, h + 0.03], [f + 0.07, l, h + 0.03], 0.024, 0.02, g, 7);
    const wheel = mat('#dfe6ec', (q) => { const d = hypot(q.a, q.b) / r; const t = fr((Math.atan2(q.b, q.a) / (2 * PI)) * 14); if (d > 0.93 || abs(d - 0.34) < 0.06) { q.r = g.r; return; } if (d < 0.34) { if (d > 0.12 && t > 0.14) return false; q.r = ramp7('#d9402f'); return; } if (t < 0.3) return false; q.s = t < 0.55 ? -0.6 : 0.5; }, { holes: 1, edge: 0.4, snow: 0 });
    tube([f + 0.07, l, h + 0.03], [f + 0.078, l, h + 0.03], r, r, wheel, 24, true);
    tube([f, l, h + 0.03], [f - 0.2, l, h + 0.03], 0.006, 0.006, g, 4); poly([[f - 0.12, l, h + 0.035], [f - 0.3, l, h - 0.05], [f - 0.3, l, h + 0.13]], mat('#d9402f'), null, [0, 1, 0]);
    tube([f, l, 0], [f, l, h], 0.005, 0.005, A.iron, 3);
  };
  /** Vaca u oveja, que pasta en (f, l). */
  const animal = (f, l, kind, s, left = false, scale = 0.9) => { if (!c.o.suspended || s % 2) c.sprite(f, l, (x, y) => drawLivestock(ground, c.body, x, y, { kind, seed: s, left, scale }), 0.25); };
  /** Espantapájaros. */
  const scarecrow = (f, l) => { const w = A.wood('#8a5a34'); tube([f, l, 0], [f, l, 0.42], 0.011, 0.011, w, 5); tube([f, l - 0.14, 0.31], [f, l + 0.14, 0.31], 0.01, 0.01, w, 5); box(f - 0.03, f + 0.03, l - 0.055, l + 0.055, 0.18, 0.34, mat('#c8503f', (q) => { if (fr(q.a / 0.03) < 0.3 || fr(q.b / 0.03) < 0.3) q.s = -0.8; })); ball([f, l, 0.39], 0.04, mat('#e6cf96'), 6); tube([f, l, 0.41], [f, l, 0.42], 0.075, 0.075, mat('#c79a4a'), 10); tube([f, l, 0.42], [f, l, 0.48], 0.045, 0.02, mat('#c79a4a'), 9); };
  void night;
  return { crop, dirt, track, field, vines, fruitTree, orchard, meadow, cerca, bale, gambrel, barn, windpump, animal, scarecrow };
}
