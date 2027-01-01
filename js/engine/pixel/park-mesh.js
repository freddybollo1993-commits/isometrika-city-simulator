/**
 * ZONAS VERDES CON VOLUMEN: plaza (2×2), parque (2×2), jardín botánico (5×5), farola (1×1), zona recreativa de
 * tamaño libre (4×4 a 16×16). Los árboles sueltos del mapa usan las mismas piezas (nature-mesh.js).
 *
 * Las composiciones se dibujan en cualquier punto de la parcela: la zona recreativa usa las mismas para los elementos
 * que reparte el juego (recreation-zone.js decide qué va dónde, y de ahí salen su coste y sus efectos).
 *
 * 3 diseños × 4 parcelas × 3 niveles, con estaciones (cerezos, otoño, nieve, estanques helados) y noche.
 */

import { hex, mix, hash01 } from './pixel-canvas.js';
import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createFacadeKit } from './facade-kit.js';
import { toneRamp } from './hi-bit.js';
import { shrink } from './wreck-art.js';

export const PARK_LOT_DESIGNS = ['Clásico', 'Florido', 'Arbolado', 'Equipado'];

const { PI, cos, sin, abs, floor, hypot, max, min, atan2, round } = Math;
const fr = (v) => v - floor(v);
const SNOW = hex('#f4f8fc');
const WATER = ['#174f66', '#226c84', '#358ca2', '#55adbd', '#7cc6d0', '#aee0e6', '#ffffff'];

// ---------------------------------------------------------------------------
// Juego de piezas del parque
// ---------------------------------------------------------------------------

/** Curva suave por unos puntos [f, l]. */
function curve(P, k = 8) {
  const out = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b, c, d] = [P[max(0, i - 1)], P[i], P[i + 1], P[min(P.length - 1, i + 2)]];
    for (let j = 0; j < k; j++) {
      const t = j / k;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
    }
  }
  out.push(P[P.length - 1]);
  return out;
}
/** Distancia de (f, l) a una línea quebrada. */
function near(P, f, l) {
  let best = 1e9;
  for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]];
    const [x, y] = [b[0] - a[0], b[1] - a[1]];
    const t = max(0, min(1, ((f - a[0]) * x + (l - a[1]) * y) / (x * x + y * y || 1)));
    best = min(best, hypot(f - a[0] - x * t, l - a[1] - y * t));
  }
  return best;
}

/** La misma medida tomada en una rejilla y suavizada: las curvas largas no se recorren en cada píxel. */
function field(fn, [f0, f1, l0, l1], step = 0.045) {
  const n = Math.ceil((l1 - l0) / step) + 3;
  const k = Math.ceil((f1 - f0) / step) + 3;
  const T = new Float32Array(n * k).fill(NaN);
  const at = (i, j) => { const q = i * n + j; if (Number.isNaN(T[q])) T[q] = fn(f0 + i * step, l0 + j * step); return T[q]; };
  return (f, l) => {
    const a = max(0, (f - f0) / step);
    const b = max(0, (l - l0) / step);
    const i = min(k - 2, floor(a));
    const j = min(n - 2, floor(b));
    const [u, v] = [a - i, b - j];
    return (at(i, j) * (1 - v) + at(i, j + 1) * v) * (1 - u) + (at(i + 1, j) * (1 - v) + at(i + 1, j + 1) * v) * u;
  };
}

export function createGreens(c) {
  const { m, A, o, night, look, seed, S, snowAt } = c;
  const { mat, box, tube, ball, poly, slab, group, at, turn, path } = m;
  const K = c.K;
  const Q = c.Q;
  const far = S < 4;
  const fine = S >= 8;
  const px = 1 / (16 * S);
  const light = night && !o.suspended; // el alumbrado no cierra
  const frozen = look.snow > 0.6;
  const wear = o.wear || 0;
  const stone = A.stone('#c9c3b5', 0.06);
  const pale = mat('#ddd7ca', (q) => { q.s = noise(q.f * 40, q.l * 40 + q.z * 30, 3) > 0.7 ? -0.6 : 0.1; });
  const iron = A.metal('#2f3a48', 0.5);
  const gold = mat('#d9a441', null, { gloss: 0.9 });
  const R = (i, s = 0) => hash(i, s, seed + 900);

  // ---- suelos (funciones de color; f, l en medidas del dibujo) ----
  const worn = (x, y, col) => (wear >= 50 && hash(x >> 1, y, seed + 49) < (wear >= 75 ? 0.09 : 0.045) ? hex('#78716c') : col);
  const paving = (color, a = 0.16, b = 0.16, bond = 0) => { const t = c.tiles(color, a, b, { bond, vary: 0.45, moss: 1 }); return (f, l, x, y) => worn(x, y, t(f, l, x, y)); };
  /** Adoquín en círculos alrededor de (f0, l0). `bands`: [radio, color] de fuera adentro. */
  const rings = (f0, l0, bands, step = 0.085) => { const T = bands.map(([r, col]) => [r, toneRamp(hex(col))]); return (f, l, x, y) => {
    const [a, b] = [f - f0, l - l0];
    const d = hypot(a, b);
    let t = null;
    for (const [r, q] of T) if (d <= r) t = q;
    if (!t) return null;
    if (snowAt(x, y, 0.8)) return SNOW;
    const k = floor(d / step);
    const n = max(4, round((2 * PI * (k + 0.5) * step) / (step * 1.5)));
    const g = (atan2(b, a) / (2 * PI) + 0.5) * n + (k % 2) * 0.5;
    const joint = fr(d / step) * step < px * 1.05 || (fr(g) / n) * 2 * PI * d < px * 1.05;
    const h = hash(k, floor(g), 7);
    return worn(x, y, joint ? t[1] : h < 0.28 ? mix(t[2], t[1], 0.4) : h > 0.78 ? t[3] : t[2]);
  }; };
  const sandy = (color = '#dcc9a2', s = 4) => { const t = toneRamp(hex(color)); return (f, l, x, y) => { if (snowAt(x, y, 0.8)) return SNOW; const n = hash(floor(f * 64), floor(l * 64), s); return worn(x, y, n < 0.07 ? mix(t[2], t[1], 0.75) : n > 0.9 ? t[4] : n > 0.72 ? t[3] : noise(f * 5, l * 5, s) > 0.6 ? t[3] : t[2]); }; };
  /** Sendero a lo largo de una curva, con bordillo de piedra. */
  const trail = (g, P, w, shader, edge = '#a59e8e') => { const pts = P.length > 12 ? P : curve(P); const [f0, f1, l0, l1] = [min(...pts.map((p) => p[0])) - w, max(...pts.map((p) => p[0])) + w, min(...pts.map((p) => p[1])) - w, max(...pts.map((p) => p[1])) + w]; const t = edge && toneRamp(hex(edge)); const B = [max(g.b[0], f0), min(g.b[1], f1), max(g.b[2], l0), min(g.b[3], l1)]; const way = field((f, l) => near(pts, f, l), B); g.fl(...B, (f, l, x, y) => { const d = way(f, l) - w / 2 - (noise(f * 7, l * 7, 5) - 0.5) * (edge ? 0 : 0.06); if (d > 0) return null; if (edge && d > -0.028) return snowAt(x, y, 0.8) ? SNOW : t[hash(floor((f + l) * 22), floor((f - l) * 22), 3) < 0.3 ? 1 : 3]; return shader(f, l, x, y); }); };
  /** Suelo de caucho de colores en manchas. */
  const rubber = (spots, base = '#e07b3f') => { const T = [base, ...spots.map((q) => q[3])].map((q) => toneRamp(hex(q))); return (f, l, x, y) => { if (snowAt(x, y, 0.85)) return SNOW; let i = 0; spots.forEach(([a, b, r], k) => { if (hypot(f - a, l - b) < r) i = k + 1; }); const n = hash(x, y, 9); return worn(x, y, n < 0.06 ? T[i][1] : n > 0.93 ? T[i][4] : T[i][2]); }; };

  // ---- agua ----
  const waterM = (cf, cl, r) => mat(frozen ? '#c6dff0' : WATER, (q) => {
    const d = hypot(q.a - cf, q.b - cl) / r; // en medidas del dibujo, no de la parcela
    if (frozen) { const g = abs(noise(q.f * 7, q.l * 7, 12) - 0.5); q.s = g < 0.025 ? 1.4 : noise(q.f * 3, q.l * 3, 4) > 0.55 ? -0.5 : 0.1; return; }
    const w = abs(noise(q.f * 12, q.l * 12, 41) - 0.5) + abs(noise(q.f * 20 + 5, q.l * 20, 42) - 0.5) * 0.6;
    q.s = (w < 0.035 ? 1.6 : w < 0.075 ? 0.5 : w > 0.42 ? -0.5 : 0) - 1.5 + max(0, d - 0.55) * 1.9;
    if (light) q.e = 0;
  }, { edge: 0.4, snow: 0 });
  /** Estanque de orilla irregular con piedras, juncos, nenúfares y patos. `q`: lilies, reeds, ducks, koi, sides. */
  const pond = (cf, cl, rf, rl, q = {}) => {
    const n = far ? 16 : 26;
    const key = q.key || 1;
    const shape = (i, k) => { const t = (i / n) * 2 * PI; const w = k * (1 + 0.1 * sin(t * 2 + key) + 0.07 * sin(t * 3 + key * 2)); return [cf + cos(t) * rf * w, cl + sin(t) * rl * w]; };
    const P = Array.from({ length: n }, (_, i) => shape(i, 1));
    slab(Array.from({ length: n }, (_, i) => shape(i, 1.1)), 0, 0.01, mat('#7f8a5a'), mat('#8f8a6a', (p) => { p.s = noise(p.f * 24, p.l * 24, 3) > 0.55 ? -0.9 : 0.2; }));
    slab(P, 0.01, 0.014, mat('#6b6a58'), waterM(cf, cl, (rf + rl) / 2));
    const rim = q.rim || ['#a9a79c', '#918f88', '#bdb8aa'];
    for (let i = 0; i < n; i++) if (q.formal || R(i, key) > (q.stones === undefined ? 0.35 : q.stones)) { const [f, l] = shape(i, 1.06); const r = 0.032 + R(i, key + 1) * 0.03; rock(f, l, r, rim[i % 3], i + key); }
    if (!frozen) {
      for (let i = 0; i < (q.lilies || 0); i++) { const t = R(i, key + 2) * 6.28; const d = 0.25 + R(i, key + 3) * 0.5; const [f, l] = [cf + cos(t) * rf * d, cl + sin(t) * rl * d]; const r = 0.035 + R(i, key + 4) * 0.02; const gp = mat('#5f9a4f', (p) => { p.s = hypot(p.a, p.b) > r * 0.85 ? 0.7 : 0; }); tube([f, l, 0.014], [f, l, 0.019], r, r, gp, 9); if (i % 2 === 0) { ball([f, l, 0.03], [0.018, 0.018, 0.014], mat(i % 4 ? '#f7d6e6' : '#f48fb1'), 5); ball([f, l, 0.042], 0.007, mat('#ffd23f'), 4); } }
      for (let i = 0; i < (q.ducks || 0); i++) { const t = R(i, key + 5) * 6.28; duck(cf + cos(t) * rf * 0.45, cl + sin(t) * rl * 0.45, t + 1.2, i % 2 ? '#f4f1e6' : '#8a6a48', 0.014); }
      for (let i = 0; i < (q.koi || 0); i++) { const t = R(i, key + 6) * 6.28; const d = 0.25 + R(i, key + 7) * 0.45; turn([cf + cos(t) * rf * d, cl + sin(t) * rl * d, 0.015], t * 2, () => { const k = mat(['#f2702a', '#f7f3ea', '#e5462f'][i % 3], (p) => { if (i % 3 === 1 && noise(p.a * 60, p.b * 30, i) > 0.5) p.r = ramp7('#e5462f'); }, { snow: 0, noShadow: 1, edge: 0.3 }); ball([0, 0, 0], [0.045, 0.015, 0.004], k, 5); poly([[-0.04, 0, 0.003], [-0.066, 0.016, 0.003], [-0.066, -0.016, 0.003]], k, null, [0, 0, 1]); }); }
    }
    for (let i = 0; i < (q.reeds || 0); i++) { const t = (q.reedAt || 3.6) + (i - q.reeds / 2) * 0.16; const [f, l] = [cf + cos(t) * rf * (0.95 + R(i, key) * 0.14), cl + sin(t) * rl * (0.95 + R(i, key) * 0.14)]; reed(f, l, i); }
  };
  const reed = (f, l, i = 0) => group(() => { const gm = mat(A.leafTone('#6f9a48', 0.3), (q) => { q.s = q.a; }, { edge: 0.4 }); for (let j = 0; j < (far ? 3 : 6); j++) { const t = R(j, i) * 6.28; const h = 0.11 + R(j, i + 9) * 0.1; const s = R(j, i + 3) - 0.6; const d = 0.02; poly([[f + cos(t) * d - 0.007, l + sin(t) * d + 0.007, 0.01], [f + cos(t) * d + 0.007, l + sin(t) * d - 0.007, 0.01], [f + cos(t) * d * 2.6, l + sin(t) * d * 2.6, h]], gm, [[s, 0], [s, 0], [s, 0]], [0.5, 0.5, 0.6]); } if (i % 2 === 0) { tube([f, l, 0], [f, l, 0.2], 0.004, 0.004, gm, 4); tube([f, l, 0.17], [f, l, 0.215], 0.01, 0.01, mat('#7a4a2c'), 6); } });
  const rock = (f, l, r, color = '#a3a19a', k = 1, z = 0) => { const t = mat(color, (q) => { q.s = (noise(q.f * 26, q.l * 26 + q.z * 22, k) - 0.5) * 1.7; if (q.nz > 0.75 && noise(q.f * 14, q.l * 14, 31) > 0.6) q.r = ramp7('#7f9a5c'); }, { edge: 0.9 }); ball([f, l, z + r * 0.3], [r * (0.9 + hash(k, 1, 5) * 0.35), r * (0.85 + hash(k, 2, 5) * 0.35), r * (0.6 + hash(k, 3, 5) * 0.35)], t, 5); };
  const duck = (f, l, a, color, z = 0) => turn([f, l, z], a, () => { const b = mat(color); ball([0, 0, 0.014], [0.034, 0.021, 0.018], b, 5); ball([0.028, 0, 0.044], 0.014, mat(color === '#f4f1e6' ? '#f4f1e6' : '#2f7a5a'), 5); tube([0.022, 0, 0.02], [0.027, 0, 0.042], 0.009, 0.008, b, 5); ball([0.045, 0, 0.042], [0.01, 0.006, 0.004], mat('#f2a02c'), 3); });
  const pigeon = (f, l, a, i = 0) => turn([f, l, 0], a, () => { const b = mat(['#8f98a8', '#b7bcc6', '#6f7888'][i % 3]); ball([0, 0, 0.02], [0.022, 0.012, 0.012], b, 4); ball([0.018, 0, 0.034], 0.008, mat('#5f6f8a'), 4); });

  // ---- mobiliario ----
  const seat = (f, l, a = 0, color = '#9a6236') => turn([f, l, 0], a, () => A.bench(0, 0, 'l', color));
  /** Farola fernandina: columna de hierro con uno o dos faroles. */
  const lamp = (f, l, h = 0.72, arms = 1) => {
    tube([f, l, 0], [f, l, 0.035], 0.048, 0.042, iron, 8); tube([f, l, 0.035], [f, l, 0.13], 0.03, 0.018, iron, 8); tube([f, l, 0.13], [f, l, 0.145], 0.028, 0.028, gold, 8);
    tube([f, l, 0.145], [f, l, h], 0.013, 0.01, iron, 7); tube([f, l, h * 0.6], [f, l, h * 0.6 + 0.012], 0.019, 0.019, iron, 7);
    const head = (a, b, z) => { const gm = mat(light ? '#ffd77a' : '#eef3ee', (q) => { if (light) q.e = 6; else q.s = fr(q.a * 30) < 0.25 ? -0.6 : 0.4; }); tube([a, b, z - 0.02], [a, b, z], 0.01, 0.026, iron, 6); tube([a, b, z], [a, b, z + 0.075], 0.026, 0.04, gm, 6); tube([a, b, z + 0.075], [a, b, z + 0.083], 0.05, 0.048, iron, 6); tube([a, b, z + 0.083], [a, b, z + 0.12], 0.044, 0.008, iron, 6); ball([a, b, z + 0.125], 0.01, gold, 4); };
    if (arms === 1) head(f, l, h); else { for (const s of [-1, 1]) { path([[f, l, h - 0.08], [f, l + s * 0.06, h - 0.1], [f, l + s * 0.12, h - 0.05], [f, l + s * 0.12, h - 0.02]], 0.007, iron, 4); head(f, l + s * 0.12, h); } tube([f, l, h], [f, l, h + 0.05], 0.01, 0.004, gold, 5); }
    if (light) { m.lamp([f, l, h + 0.03], 1.15, 1.7, 0.3, h); m.lamp([f, l, 0.3], 0.7, 1.2, 0.5); }
  };
  const bin = (f, l) => { const q = mat('#3f5a4a', (p) => { p.s = fr(p.a / 0.018) < 0.35 ? -0.8 : 0.2; }); tube([f, l, 0.012], [f, l, 0.1], 0.026, 0.031, q, 9); tube([f, l, 0.1], [f, l, 0.112], 0.036, 0.036, iron, 9); };
  const picnic = (f, l, a = 0) => turn([f, l, 0], a, () => { const w = A.wood('#b07a46'); for (let i = 0; i < 4; i++) box(-0.085 + i * 0.044, -0.046 + i * 0.044, -0.17, 0.17, 0.145, 0.158, w); for (const s of [-1, 1]) { box(s * 0.17 - 0.03, s * 0.17 + 0.03, -0.17, 0.17, 0.08, 0.092, w); for (const y of [-0.12, 0.12]) tube([s * 0.15, y, 0], [s * 0.04, y, 0.145], 0.009, 0.009, w, 4); } for (const y of [-0.12, 0.12]) box(-0.19, 0.19, y - 0.009, y + 0.009, 0.068, 0.082, w); });
  /** Macizo de flores de cualquier forma: `test(f, l)` da null fuera o 0–1 a lo ancho para elegir color. */
  const blooms = (g, [f0, f1, l0, l1], test, colors, { dense = 1, z = 0, h = 0.045, out = null } = {}) => {
    const earth = c.soil;
    g.fl(f0, f1, l0, l1, (f, l, x, y) => ((out ? out(f, l) : test(f, l) === null) ? null : snowAt(x, y, 0.9) ? SNOW : earth(f, l, x, y)));
    const step = (fine ? 0.036 : far ? 0.1 : 0.056) / dense;
    const live = A.cover(0.3);
    const green = mat(A.leafTone('#4f9a44', 0.5), (q) => { q.s = q.a; }, { edge: 0.35 });
    const w = far ? 0.034 : 0.017;
    let i = 0;
    for (let f = f0 + step / 2; f < f1; f += step) for (let l = l0 + step / 2; l < l1; l += step, i++) {
      const p = [f + (R(i, 1) - 0.5) * step, l + (R(i, 2) - 0.5) * step];
      const t = test(...p);
      if (t === null) continue;
      const top = z + h * (0.8 + R(i, 3) * 0.6);
      const s = R(i, 4) * 1.4 - 0.9;
      poly([[p[0] - w, p[1] + w, z + 0.004], [p[0], p[1], top], [p[0] + w, p[1] - w, z + 0.004]], green, [[s, 0], [s, 0], [s, 0]], [0.3, 0.3, 0.9]);
      if (R(i, 5) < 0.62 * live) ball([p[0], p[1], top + 0.005], far ? 0.026 : 0.0155, mat(colors[min(colors.length - 1, floor(t * colors.length))], null, { edge: 0.4 }), 3);
    }
  };
  const ringBed = (g, f, l, r0, r1, colors, q = {}) => blooms(g, [f - r1, f + r1, l - r1, l + r1], (a, b) => { const d = hypot(a - f, b - l); if (d < r0 || d > r1) return null; if (q.gaps && abs(fr((atan2(b - l, a - f) / (2 * PI)) * q.gaps + 0.5 + (q.turn || 0)) - 0.5) < (q.gap || 0.1)) return null; return q.slices ? fr((atan2(b - l, a - f) / (2 * PI) + 0.5) * q.slices) : (d - r0) / (r1 - r0 + 1e-6); }, colors, q);
  /** Setos recortados: bola, cono, espiral o pisos. */
  const topiary = (f, l, kind = 'cone', k = 1) => {
    const gm = mat('#3f8a4a', (q) => { const n = noise(q.f * 50, q.l * 50 + q.z * 40, 3); q.s = n > 0.66 ? 0.6 : n < 0.34 ? -0.9 : 0; }, { edge: 0.7 });
    const bark = A.wood('#7a5030');
    if (kind === 'ball') { tube([f, l, 0], [f, l, 0.16 * k], 0.012, 0.012, bark, 5); ball([f, l, 0.24 * k], 0.095 * k, gm, 8); } else if (kind === 'tiers') { tube([f, l, 0], [f, l, 0.34 * k], 0.01, 0.01, bark, 5); for (const [z, r] of [[0.1, 0.09], [0.24, 0.068], [0.35, 0.045]]) ball([f, l, z * k], [r * k, r * k, r * 0.72 * k], gm, 7); } else if (kind === 'spiral') { for (let i = 0; i < 26; i++) { const t = i * 0.72; const r = 0.085 * (1 - i / 28) * k; ball([f + cos(t) * r * 0.55, l + sin(t) * r * 0.55, (0.05 + i * 0.0145) * k], [r * 0.72 + 0.012, r * 0.72 + 0.012, 0.03 * k], gm, 5); } } else { tube([f, l, 0.02], [f, l, 0.42 * k], 0.1 * k, 0.006, gm, 12); }
  };
  const urn = (f, l, colors, k = 1) => { tube([f, l, 0], [f, l, 0.03 * k], 0.05 * k, 0.045 * k, stone, 8); tube([f, l, 0.03 * k], [f, l, 0.07 * k], 0.018 * k, 0.022 * k, stone, 8); tube([f, l, 0.07 * k], [f, l, 0.14 * k], 0.03 * k, 0.064 * k, stone, 10); tube([f, l, 0.14 * k], [f, l, 0.155 * k], 0.07 * k, 0.07 * k, stone, 10); A.leaves([f, l, 0.19 * k], [0.065 * k, 0.065 * k, 0.05 * k], '#4f9a4c', { n: 36, leaf: 0.018, keep: max(0.5, A.cover(0.3)), bloom: colors, flowers: 12 }); };
  /** Jardinera redonda de piedra con árbol o flores; su borde hace de asiento. */
  const roundBed = (g, f, l, r, colors, tree = null, h = 0.085) => { tube([f, l, 0], [f, l, h], r, r, stone, 18); tube([f, l, h], [f, l, h + 0.014], r * 1.06, r * 1.06, pale, 18, true, pale); tube([f, l, h + 0.01], [f, l, h + 0.02], r * 0.86, r * 0.86, mat('#6b4630'), 16); const n = round(r * (fine ? 190 : far ? 40 : 100)); const green = mat(A.leafTone('#4f9a44', 0.5), (q) => { q.s = q.a; }, { edge: 0.35 }); const live = A.cover(0.3); for (let i = 0; i < n * 2; i++) { const t = i * 2.4; const d = Math.sqrt((i + 0.5) / (n * 2)) * r * 0.82; const p = [f + cos(t) * d, l + sin(t) * d]; const s = R(i, 14) * 1.4 - 0.9; const z = h + 0.055 + R(i, 15) * 0.02; const w = far ? 0.03 : 0.016; poly([[p[0] - w, p[1] + w, h + 0.018], [p[0], p[1], z], [p[0] + w, p[1] - w, h + 0.018]], green, [[s, 0], [s, 0], [s, 0]], [0.3, 0.3, 0.9]); if (R(i, 16) < 0.6 * live) ball([p[0], p[1], z + 0.004], far ? 0.024 : 0.0145, mat(colors[i % colors.length], null, { edge: 0.4 }), 3); } if (tree) at([0, 0, h], () => A.tree(f, l, tree[1] || 0.85, tree[0])); };
  /** Seto en planta cualquiera (f0, f1, l0, l1). */
  const hedge = (f0, f1, l0, l1, h = 0.14, col) => A.hedge(f0, f1, l0, l1, h, col, true); // boj y tejo: no cambian de color

  // ---- construcciones ----
  /** Templete de música: ocho columnas, barandilla, tejado acampanado y guirnalda de luces. */
  const bandstand = (f, l, r, q = {}) => {
    const roof = q.roof || A.scales('#3f8a80', 0.045, 0.05);
    const white = A.white;
    const P = (i, k) => { const t = ((i + 0.5) / 8) * 2 * PI; return [f + cos(t) * r * k, l + sin(t) * r * k]; };
    const oct = (k) => Array.from({ length: 8 }, (_, i) => P(i, k));
    slab(oct(1.14), 0, 0.045, stone); slab(oct(1.02), 0.045, 0.09, stone, A.deck('#b58552', 0.045));
    for (let i = 0; i < 8; i++) {
      const [a, b] = [P(i, 0.95), P(i + 1, 0.95)];
      tube([...a, 0.09], [...a, 0.52], 0.014, 0.012, white, 7); tube([...a, 0.09], [...a, 0.12], 0.022, 0.02, white, 7); tube([...a, 0.5], [...a, 0.53], 0.018, 0.026, white, 7);
      path([[...a, 0.46], [a[0] + (b[0] - a[0]) * 0.2, a[1] + (b[1] - a[1]) * 0.2, 0.515]], 0.007, white, 4); path([[...b, 0.46], [b[0] + (a[0] - b[0]) * 0.2, b[1] + (a[1] - b[1]) * 0.2, 0.515]], 0.007, white, 4);
      const mid = ((i + 1) / 8) * 2 * PI;
      if (!(cos(mid) > 0.9)) { for (const z of [0.12, 0.2]) tube([...a, z], [...b, z], 0.006, 0.006, white, 4); if (!far) for (let j = 1; j < 6; j++) { const e = [a[0] + ((b[0] - a[0]) * j) / 6, a[1] + ((b[1] - a[1]) * j) / 6]; tube([...e, 0.1], [...e, 0.2], 0.0035, 0.0035, white, 3); } }
    }
    for (let i = 0; i < 3; i++) box(f + r * 0.98 + i * 0.045, f + r * 1.06 + (i + 1) * 0.045, l - 0.12, l + 0.12, 0, 0.085 - i * 0.028, stone);
    const prof = [[1.16, 0.53], [0.86, 0.6], [0.52, 0.69], [0.26, 0.82], [0.05, 0.93]];
    slab(oct(1.1), 0.515, 0.535, white);
    group(() => { for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < 8; i++) { const [a, b] = [prof[j], prof[j + 1]]; const t = ((i + 1) / 8) * 2 * PI; const w = (k) => r * k * 0.383; poly([[...P(i, a[0]), a[1]], [...P(i + 1, a[0]), a[1]], [...P(i + 1, b[0]), b[1]], [...P(i, b[0]), b[1]]], roof, [[-w(a[0]), a[0] * -r], [w(a[0]), a[0] * -r], [w(b[0]), b[0] * -r], [-w(b[0]), b[0] * -r]], [cos(t) * (b[1] - a[1]), sin(t) * (b[1] - a[1]), (a[0] - b[0]) * r]); } });
    for (let i = 0; i < 8; i++) path(prof.map(([k, z]) => [...P(i, k), z + 0.004]), 0.008, white, 4);
    ball([f, l, 0.945], 0.024, gold, 6); tube([f, l, 0.95], [f, l, 1.05], 0.005, 0.003, gold, 4);
    for (let i = 0; i < 8; i++) { const [a, b] = [P(i, 1.12), P(i + 1, 1.12)]; for (let j = 0; j < (far ? 1 : 3); j++) { const k = (j + 0.5) / 3; ball([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.5 - sin(k * PI) * 0.02], 0.01, mat(light ? '#ffd77a' : '#f6efd8', (p) => { if (light) p.e = 6; }), 4); } }
    if (light) { m.lamp([f, l, 0.42], 1.1, 2.2); m.lamp([f + r + 0.2, l, 0.4], 0.8, 1.2); }
  };
  /** Puente de arco a lo largo de f (o de l). */
  const bridge = (f, l, L, W, { along = 'f', color = '#c8402f', rise = 0.16, deck = '#a9713f' } = {}) => at([f, l, 0], () => {
    const n = far ? 8 : 14;
    const z = (t) => 0.03 + rise * (1 - (2 * t - 1) ** 2);
    const wood = A.wood(deck);
    const red = mat(color, null, { gloss: 0.3 });
    const X = (t) => -L / 2 + L * t;
    for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n]; const N = [-(z(b) - z(a)), 0, X(b) - X(a)]; group(() => { poly([[X(a), -W / 2, z(a)], [X(b), -W / 2, z(b)], [X(b), W / 2, z(b)], [X(a), W / 2, z(a)]], mat(deck, (q) => { q.s = (hash(i, 3, 5) - 0.5) * 1.2; }), null, N); for (const s of [-1, 1]) poly([[X(a), (s * W) / 2, z(a) - 0.035], [X(b), (s * W) / 2, z(b) - 0.035], [X(b), (s * W) / 2, z(b) + 0.006], [X(a), (s * W) / 2, z(a) + 0.006]], red, null, [0, s, 0]); }); }
    for (const s of [-1, 1]) {
      const y = (s * W) / 2;
      for (const h of [0.07, 0.13]) path(Array.from({ length: n + 1 }, (_, i) => [X(i / n), y, z(i / n) + h]), 0.008, red, 4);
      const k = far ? 4 : 6;
      for (let i = 0; i <= k; i++) { const t = i / k; tube([X(t), y, z(t) - 0.02], [X(t), y, z(t) + 0.15], 0.011, 0.011, red, 5); if (i === 0 || i === k) ball([X(t), y, z(t) + 0.165], 0.016, gold, 5); }
    }
    void wood;
  }, along === 'f' ? [1, 0, 0] : [0, 1, 0], along === 'f' ? [0, 1, 0] : [1, 0, 0]);
  /** Tejado oriental de esquinas levantadas sobre una planta de medio lado a × b. */
  const pagoda = (f, l, a, b, z, h, top, edge, keep = 0.06) => {
    const prof = [[1, 0], [0.72, 0.16], [0.46, 0.4], [0.24, 0.72], [keep, 1]];
    const lift = (k, t) => (k > 0.9 ? 0.055 : k > 0.7 ? 0.014 : 0) * abs(t) ** 3;
    const T = [-1, -0.5, 0, 0.5, 1];
    const p = (sf, sl, k, t, e) => [f + (sf ? sf * a * k : t * a * k), l + (sl ? sl * b * k : t * b * k), z + e * h + lift(k, t)];
    group(() => { for (const [sf, sl] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < 4; i++) { const [q0, q1] = [prof[j], prof[j + 1]]; const wide = sf ? b : a; const deep = sf ? a : b; poly([p(sf, sl, q0[0], T[i], q0[1]), p(sf, sl, q0[0], T[i + 1], q0[1]), p(sf, sl, q1[0], T[i + 1], q1[1]), p(sf, sl, q1[0], T[i], q1[1])], top, [[T[i] * wide * q0[0], -q0[0] * deep], [T[i + 1] * wide * q0[0], -q0[0] * deep], [T[i + 1] * wide * q1[0], -q1[0] * deep], [T[i] * wide * q1[0], -q1[0] * deep]], [sf * (q1[1] - q0[1]) * h, sl * (q1[1] - q0[1]) * h, (q0[0] - q1[0]) * deep]); } });
    for (const [sf, sl] of [[1, 0], [0, 1]]) path(T.map((t) => { const q = p(sf, sl, 1, t, 0); return [q[0], q[1], q[2] - 0.006]; }), 0.013, edge, 4);
    for (const [x, y] of [[1, 1], [1, -1], [-1, 1]]) path(prof.map(([k, e]) => [f + x * a * k, l + y * b * k, z + e * h + lift(k, 1) + 0.004]), 0.011, edge, 4);
    return z + h;
  };
  /** Cristal pintado de invernadero: nervios blancos, verde de dentro y reflejos. */
  const greenGlass = (cell, rows, frame = '#eef3f0') => { const [fm, leaf, gl, warm] = [ramp7(frame), ramp7('#3f8a52'), ramp7('#a6d6dc'), ramp7('#ffd98a')]; const t = max(0.009, (1 / (22.6 * S)) * 1.05); return mat(gl, (q) => {
    q.g = 0;
    const x = fr(q.a / cell) * cell;
    const y = fr(q.b / rows) * rows;
    if (x < t || y < t * 0.8) { q.r = fm; q.s = 0.3; return; }
    q.g = 1;
    const plant = noise(q.a * 7, q.b * 6, 51) + noise(q.a * 19, q.b * 17, 52) * 0.5;
    if (light) { const deep = noise(q.a * 3 + floor(q.b / rows) * 2.3, floor(q.a / cell) * 1.7, 53); q.r = plant > 0.8 ? leaf : warm; q.e = plant > 0.8 ? (plant > 0.95 ? 1.2 : 2.1) : deep > 0.6 ? 5 : deep > 0.42 ? 4.2 : 3.3; return; } // de noche las plantas quedan a contraluz
    if (plant > 0.84) { q.r = leaf; q.s = -0.5 + (noise(q.a * 40, q.b * 40, 6) > 0.6 ? 0.9 : 0); }
    if (night) { q.r = Q.DARK; q.s = 0; return; }
    if (plant < 0.7 && fr((q.a + q.b * 0.9) * 1.7) < 0.1) { q.r = gl; q.s = 0.7; }
  }, { pane: 2, gloss: 0.25, snow: 0.35 }); };

  return { stone, pale, iron, gold, light, frozen, far, fine, px, R, paving, rings, sandy, trail, rubber, waterM, pond, reed, rock, duck, pigeon, seat, lamp, bin, picnic, blooms, ringBed, topiary, urn, roundBed, hedge, bandstand, bridge, pagoda, greenGlass, wear };
}

// ---------------------------------------------------------------------------
// Parcela
// ---------------------------------------------------------------------------

function open(o, w, d, top, bare = false) {
  const c = openLot(o, { w, d, top, walk: 0, bare });
  c.K = createShopKit(c);
  c.Q = createFacadeKit(c);
  c.G = createGreens(c);
  c.d = d;
  if (bare) return c;
  const wear = o.wear || 0;
  const [dry, dry2] = [hex('#b8a868'), hex('#a89a5a')];
  if (wear >= 50) c.fl(0, w, 0, d, (f, l, x, y) => (!c.snowAt(x, y, 1) && noise(f * 5, l * 5, c.seed + 47) > (wear >= 75 ? 0.6 : 0.7) && hash(x, y, 48) < 0.75 ? (hash(x >> 1, y >> 1, 3) < 0.3 ? dry2 : dry) : null));
  const curb = (f, l, x, y) => (c.snowAt(x, y, 0.8) ? SNOW : fr((f + l) * 2.5) < 0.06 ? hex('#9a948a') : hex('#d2ccc1'));
  for (const q of [[0, 0.04, 0, d], [w - 0.04, w, 0, d], [0, w, 0, 0.04], [0, w, d - 0.04, d]]) c.fl(...q, curb);
  return c;
}

/** Un trozo de la parcela con su propia esquina: mismo dibujo en una plaza suelta o dentro de una zona. */
function plotAt(c, F0, L0, size, draw) {
  const g = {
    b: [0, size, 0, size],
    fl: (f0, f1, l0, l1, fn) => c.fl(F0 + f0, F0 + f1, L0 + l0, L0 + l1, (f, l, x, y) => fn(f - F0, l - L0, x, y)),
    person: (f, l, q, z) => c.person(F0 + f, L0 + l, q, z),
  };
  c.m.at([F0, L0, 0], () => draw(g));
}

const COATS = ['#d94f46', '#3b6fb5', '#8a5fb0', '#3f9a63', '#e0a13a', '#c95f8a', '#2f8f86'];
const PALETTES = [['#ef4d5a', '#ffd23f', '#f7f5ee'], ['#f472b6', '#f7f5ee', '#a78bfa'], ['#f2a93a', '#e5533d', '#ffd23f'], ['#7c5cc4', '#f7f5ee', '#f29b38']];

/** Gente del parque en puntos dados. */
const crowd = (c, g, list, n) => list.slice(0, n).forEach(([f, l], i) => g.person(f, l, { seed: c.seed + i * 11 + 5, shirt: COATS[(c.seed + i * 3) % 7], bag: i % 3 === 0 }));

// ---------------------------------------------------------------------------
// Plaza de 2×2
// ---------------------------------------------------------------------------

/** 0 fuente en rosetón · 1 monumento entre parterres · 2 templete de música. */
export function drawPlaza(c, F0, L0, kind, level, lot = 0) {
  const { A, Q, G, K } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  const cols = PALETTES[(lot + kind) % 4];
  plotAt(c, F0, L0, 2, (g) => {
    if (kind === 0) {
      g.fl(0.05, 1.95, 0.05, 1.95, G.paving('#d8cfbd', 0.13, 0.13));
      const edge = G.paving('#b5735a', 0.07, 0.12, 0.5);
      for (const q of [[0.05, 1.95, 0.05, 0.13], [0.05, 1.95, 1.87, 1.95], [0.05, 0.13, 0.13, 1.87], [1.87, 1.95, 0.13, 1.87]]) g.fl(...q, edge);
      const star = G.rings(1, 1, [[0.86, '#a8654e'], [0.8, '#e2d9c8'], [0.68, '#c98d70'], [0.6, '#e2d9c8']]);
      g.fl(0.13, 1.87, 0.13, 1.87, star);
      const r = t3 ? 0.44 : 0.38;
      Q.fountain(1, 1, r, t2 ? 2 : 2);
      if (t3) for (let i = 0; i < 4; i++) { const t = PI / 4 + (i * PI) / 2; G.urn(1 + cos(t) * 0.6, 1 + sin(t) * 0.6, cols, 1); }
      const trees = lot === 2 || t3 ? ['round', 'blossom', 'round', 'blossom'] : t2 ? [null, 'round', 'round', null] : [null, null, null, null];
      [[0.34, 0.34], [0.34, 1.66], [1.66, 0.34], [1.66, 1.66]].forEach(([a, b], i) => (i === 3 && trees[i] && !t3 ? G.roundBed(g, a, b, 0.19, cols) : G.roundBed(g, a, b, t2 || lot === 1 ? 0.2 : 0.17, cols, trees[i] && [trees[i], i === 3 ? 0.68 : 0.8])));
      G.seat(0.22, 1, 0); G.seat(1, 0.22, PI / 2); if (t2 || lot === 3) { G.seat(1, 1.78, -PI / 2); G.seat(1.74, 1.0, PI); }
      G.lamp(0.2, 0.68, 0.74, t3 ? 2 : 1); G.lamp(1.8, 1.34, 0.74, t3 ? 2 : 1); if (t2) { G.lamp(0.68, 1.82, 0.74); G.lamp(1.34, 0.2, 0.74); }
      G.bin(0.2, 1.24); if (!c.quiet) [[1.55, 0.86], [1.5, 1.0], [1.6, 1.1], [0.86, 1.56], [0.96, 1.6]].forEach(([a, b], i) => G.pigeon(a, b, i * 1.7, i));
      if (lot === 3) K.booth(0.72, 1.72, ['#d9402f', '#f7f5ee'], ['flowers'], { W: 0.3, D: 0.22, turn: PI });
      crowd(c, g, [[1.42, 0.66], [0.62, 1.46], [1.62, 1.28], [0.54, 0.7], [1.3, 1.62]], level);
    } else if (kind === 1) {
      const walk = G.paving('#d3cab8', 0.14, 0.14);
      const ring = G.rings(1, 1, [[0.62, '#a59e8e'], [0.58, '#d9cfbc'], [0.4, '#b98168']]);
      g.fl(0.04, 1.96, 0.04, 1.96, (f, l, x, y) => { const q = ring(f, l, x, y); if (q) return q; const a = min(abs(f - 1), abs(l - 1)); return a < 0.17 ? walk(f, l, x, y) : a < 0.195 ? hex('#8f897c') : null; });
      const st = G.stone;
      c.m.box(0.72, 1.28, 0.72, 1.28, 0, 0.045, st, { top: G.pale }); c.m.box(0.79, 1.21, 0.79, 1.21, 0.045, 0.09, st, { top: G.pale });
      if (t3) { c.m.box(0.86, 1.14, 0.86, 1.14, 0.09, 0.3, st); c.m.box(0.84, 1.16, 0.84, 1.16, 0.3, 0.33, G.pale); c.m.tube([1, 1, 0.33], [1, 1, 0.94], 0.06, 0.05, c.m.mat('#ddd7ca', (q) => { q.s = fr(q.a / 0.026) < 0.35 ? -0.9 : 0.2; }), 14); c.m.box(0.925, 1.075, 0.925, 1.075, 0.94, 0.98, G.pale); c.m.at([0, 0, 0.72], () => Q.statue(1, 1, 0.88)); } else Q.statue(1, 1, t2 ? 1.25 : 1.05, lot === 3 ? c.m.mat('#c9a24a', null, { gloss: 0.9 }) : null, 0.09);
      if (c.G.light) c.m.lamp([1.4, 1.1, 0.25], 0.8, 1.6);
      G.ringBed(g, 1, 1, 0.42, 0.53, cols, { gaps: 4, gap: 0.14, slices: 12 });
      const beds = [[0.44, 0.44], [0.44, 1.56], [1.56, 0.44], [1.56, 1.56]];
      beds.forEach(([a, b], i) => {
        const s = 0.27;
        for (const q of [[a - s, a + s, b - s, b - s + 0.055], [a - s, a + s, b + s - 0.055, b + s], [a - s, a - s + 0.055, b - s + 0.055, b + s - 0.055], [a + s - 0.055, a + s, b - s + 0.055, b + s - 0.055]]) G.hedge(...q, 0.085);
        if (t2 || lot === 1 || i % 3 === 0) { G.blooms(g, [a - 0.2, a + 0.2, b - 0.2, b + 0.2], (f, l) => { const d = abs(f - a) + abs(l - b); return d > 0.25 ? null : d / 0.26; }, [cols[i % 3], cols[(i + 1) % 3]]); G.topiary(a, b, t3 ? 'spiral' : 'cone', 0.8); } else A.tree(a, b, 0.82, 'round');
      });
      if (lot === 2) for (const [a, b] of [[0.13, 0.8], [0.13, 1.2], [0.8, 0.13], [1.2, 0.13]]) A.tree(a, b, 0.7, 'cypress');
      G.seat(0.34, 0.9, PI / 2); G.seat(0.9, 0.34, 0); if (t2) { G.seat(1.66, 1.12, -PI / 2); G.seat(1.12, 1.66, PI); }
      G.lamp(0.78, 0.28, 0.72); G.lamp(1.22, 1.74, 0.72, t3 ? 2 : 1); if (t2) { G.lamp(0.28, 1.22, 0.72); G.lamp(1.74, 0.78, 0.72); } // fuera del eje de la estatua
      crowd(c, g, [[1.66, 0.95], [0.95, 1.6], [0.5, 1.0], [1.4, 1.02], [1.02, 0.5]], level);
    } else {
      const grit = G.sandy('#dcc9a2');
      const ring = G.rings(1, 1, [[0.74, '#a8654e'], [0.68, '#d9cfbc']]);
      g.fl(0.04, 1.96, 0.04, 1.96, (f, l, x, y) => { const d = hypot(f - 1, l - 1); if (d < 0.74) return ring(f, l, x, y); const arm = f > 1 && abs(l - 1) < 0.2; return d < 0.9 || arm ? grit(f, l, x, y) : d < 0.93 ? hex('#a59e8e') : null; });
      G.bandstand(1, 1, t3 ? 0.44 : 0.38, { roof: lot === 1 ? A.scales('#a8543c', 0.045, 0.05) : lot === 3 ? A.scales('#3f5f9a', 0.045, 0.05) : undefined });
      [[0.2, 0.2], [0.2, 1.8], [1.8, 0.2], [1.8, 1.8]].forEach(([a, b], i) => {
        const [sa, sb] = [a < 1 ? -1 : 1, b < 1 ? -1 : 1];
        if (t2 || lot === 1 || i % 2 === 0) G.blooms(g, [a < 1 ? 0.07 : 1.3, a < 1 ? 0.7 : 1.93, b < 1 ? 0.07 : 1.3, b < 1 ? 0.7 : 1.93], (f, l) => { const d = hypot(f - 1, l - 1); return d < 0.97 || d > 1.13 || abs(f - 1) < 0.34 || abs(l - 1) < 0.34 ? null : (d - 0.97) / 0.161; }, cols);
        if (i === 3) A.bush(a + 0.02, b + 0.02, 0.1, '#5ca548', { bloom: cols[0], flowers: 12 }); else if (t2 || lot === 2 || i === 0) A.tree(a - sa * 0.02, b - sb * 0.02, 0.84, i === 1 ? 'blossom' : 'round'); else A.bush(a, b, 0.12);
      });
      if (t2 || lot === 2) { G.hedge(0.07, 0.14, 0.45, 1.55, 0.14); G.hedge(0.45, 1.55, 0.07, 0.14, 0.14); }
      for (const t of t2 ? [PI * 0.8, PI * 1.2, PI * 1.5, PI * 0.5] : [PI, PI * 1.5]) G.seat(1 + cos(t) * 0.82, 1 + sin(t) * 0.82, t + PI);
      G.lamp(0.3, 1.0, 0.74); G.lamp(1.86, 1.24, 0.74); if (t2) { G.lamp(1.0, 0.24, 0.74); G.lamp(1.86, 0.76, 0.74); }
      if (t3) { K.bulbs([1.38, 1.38, 0.55], [1.86, 1.24, 0.72], 0.06); K.bulbs([1.38, 0.62, 0.55], [1.86, 0.76, 0.72], 0.06); }
      crowd(c, g, [[1.66, 0.9], [1.72, 1.1], [0.9, 1.72], [1.2, 1.76], [1.74, 1.36]], level);
      if (t3 && !c.quiet) { g.person(0.95, 1.0, { seed: 7, shirt: '#2b3342', hat: '#2b3342' }, 0.09); g.person(1.12, 0.88, { seed: 12, shirt: '#2b3342' }, 0.09); }
    }
  });
}

// ---------------------------------------------------------------------------
// Parque de 2×2
// ---------------------------------------------------------------------------

/** 0 bosque con sendero · 1 estanque con sauce y embarcadero · 2 juegos infantiles. */
export function drawGrove(c, F0, L0, kind, level, lot = 0) {
  const { A, Q, G, K, m, look } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  const cols = PALETTES[(lot + kind + 1) % 4];
  const summer = look.cover > 0.5 && look.snow < 0.3;
  plotAt(c, F0, L0, 2, (g) => {
    if (kind === 0) {
      G.trail(g, [[2.1, 1.3], [1.5, 1.16], [1.05, 0.84], [0.7, 0.5], [-0.1, 0.42]], 0.2, G.sandy('#c9a877'), null);
      const trees = [[0.22, 1.5, 'pine', 1.0], [0.62, 1.74, 'round', 0.95], [0.72, 1.18, 'pine', 0.86], [1.22, 0.28, 'birch', 0.95], [0.2, 0.14, 'pine', 0.94], [1.72, 0.42, 'round', 0.9]];
      if (t2 || lot === 2) trees.push([1.14, 1.6, 'birch', 0.92], [0.26, 0.9, 'pine', 0.78]);
      if (t3) trees.push([0.74, 0.14, 'round', 0.84], [1.66, 1.76, 'tall', 0.74]);
      trees.forEach(([a, b, k, s]) => A.tree(a, b, s, k));
      for (const [a, b, r] of [[1.52, 0.72, 0.07], [0.52, 1.44, 0.08], [0.98, 1.3, 0.06], [1.84, 0.78, 0.06], [0.5, 0.2, 0.07]]) A.bush(a, b, r, '#5c9a48');
      G.rock(1.42, 1.5, 0.09, '#a3a19a', 3); G.rock(1.52, 1.56, 0.055, '#918f88', 5);
      // tronco caído con setas
      m.turn([1.5, 1.72, 0], 0.5, () => { m.tube([-0.2, 0, 0.04], [0.16, 0, 0.045], 0.042, 0.038, m.mat('#7b5235', (q) => { q.s = noise(q.a * 50, q.b * 12, 4) > 0.6 ? -0.8 : 0.1; if (q.nz > 0.7 && noise(q.f * 16, q.l * 16, 3) > 0.5) q.r = ramp7('#6f9a48'); }), 8, true, m.mat('#d9b27a', (q) => { q.s = fr(hypot(q.a, q.b) / 0.013) < 0.4 ? -1 : 0; })); });
      for (const [a, b] of [[1.62, 1.84], [1.4, 1.78], [0.84, 1.66]]) { m.tube([a, b, 0], [a, b, 0.035], 0.007, 0.006, m.mat('#f4ead6'), 5); m.ball([a, b, 0.034], [0.02, 0.02, 0.016], m.mat('#d9402f', (q) => { if (hash(floor(q.a * 3), floor(q.b * 5), 2) > 0.75) q.r = ramp7('#ffffff'); }), 6, [0, PI / 2]); }
      if (summer) G.blooms(g, [0.9, 1.9, 0.1, 1.95], (f, l) => (noise(f * 4, l * 4, 61) > 0.66 && near([[2.1, 1.3], [1.5, 1.16], [1.05, 0.84], [0.7, 0.5]], f, l) > 0.17 && c.G.R(floor(f * 30) * 50 + floor(l * 30), 3) > 0.55 ? c.G.R(floor(f * 50), floor(l * 50)) : null), lot === 1 ? cols : ['#f7f5ee', '#ffd23f', '#a78bfa'], { h: 0.04 });
      if (lot === 1) G.blooms(g, [1.62, 1.92, 1.0, 1.9], (f, l) => (hypot((f - 1.78) / 0.13, (l - 1.62) / 0.2) < 1 ? fr(l * 5) : null), cols);
      G.seat(1.28, 0.74, 0.5); if (t2) G.picnic(1.72, 0.14 + 0.94, 0.4); G.bin(1.06, 0.58);
      // panel con el plano y las aves del parque
      m.turn([1.84, 1.5, 0], 0.15, () => { const w = A.wood('#8a5a34'); for (const y of [-0.09, 0.09]) m.box(-0.01, 0.01, y - 0.01, y + 0.01, 0, 0.24, w); m.box(-0.012, 0.012, -0.11, 0.11, 0.1, 0.23, w, { f: m.mat('#f0e6cc', (q) => { const [x, z] = [q.a, q.b - 0.165]; if (noise(x * 30, z * 30, 3) > 0.55) q.r = ramp7('#6fa851'); else if (abs(z + x * 0.3) < 0.008) q.r = ramp7('#c98f4f'); }) }); m.box(-0.04, 0.05, -0.13, 0.13, 0.235, 0.25, w); });
      if (t2 || lot === 3) { G.lamp(1.68, 1.36, 0.7); G.lamp(0.86, 0.5, 0.7); }
      if (t3) { deer(c, 1.06, 1.06, 2.4); deer(c, 1.24, 1.22, 1.2, 0.68); }
      crowd(c, g, [[1.76, 1.26], [1.2, 0.95], [0.56, 0.44], [1.45, 1.12]], level);
    } else if (kind === 1) {
      const loop = curve([[2.1, 0.24], [1.7, 0.3], [1.58, 0.9], [1.66, 1.5], [1.9, 1.74], [2.1, 1.76]]);
      G.trail(g, loop, 0.19, G.sandy('#dcc9a2'));
      G.pond(0.86, 0.98, 0.56, 0.6, { lilies: t2 ? 9 : 6, ducks: 3, reeds: 7, reedAt: 3.5, key: 2, stones: 0.25 });
      A.tree(0.3, 1.62, 1.12, 'willow'); A.tree(0.26, 0.3, 0.98, 'pine'); if (t2 || lot === 2) { A.tree(0.18, 0.84, 0.86, 'birch'); A.tree(1.3, 0.16, 0.8, 'blossom'); }
      if (t3) A.tree(0.9, 1.84, 0.8, 'round');
      // embarcadero y barca
      if (t2) { const w = A.deck('#b58552', 0.04); m.box(1.02, 1.56, 0.9, 1.06, 0.05, 0.066, w); for (const a of [1.06, 1.22]) for (const b of [0.91, 1.05]) m.tube([a, b, 0], [a, b, 0.12], 0.011, 0.011, A.wood('#7a5030'), 5); rowboat(c, 0.98, 1.24, 0.3); }
      if (t3 || lot === 3) G.bridge(0.6, 0.92, 0.5, 0.16, { along: 'l', color: '#8a5a34', rise: 0.12 }); 
      G.seat(1.44, 1.3, PI); G.seat(1.84, 1.0, PI); G.bin(1.82, 1.24); G.lamp(1.44, 0.56, 0.72); if (t2) G.lamp(1.46, 1.62, 0.72);
      A.bush(1.84, 0.58, 0.1, '#5c9a48', { bloom: cols[0], flowers: 14 }); A.bush(1.3, 1.8, 0.11, '#4f9a4c'); A.bush(1.84, 1.92 - 0.02, 0.08, '#6fa851');
      if (lot === 1 || t3) G.blooms(g, [1.74, 1.95, 0.44, 1.56], (f, l) => (abs(f - 1.9 + 0.03 * sin(l * 9)) < 0.045 && abs(l - 1) > 0.2 ? fr(l * 4) : null), cols);
      G.rock(0.2, 1.28, 0.07, '#a3a19a', 8);
      crowd(c, g, [[1.58, 0.72], [1.64, 1.42], [1.82, 0.32], [1.5, 1.05]], level);
    } else {
      const base = ['#e07b3f', '#3f9fc4', '#5fae5a', '#d9a03f'][lot];
      const soft = G.rubber([[0.55, 0.55, 0.36, '#f2c230'], [0.62, 1.42, 0.34, '#3f8fc4'], [1.42, 0.62, 0.3, '#6fbf5a'], [1.0, 1.0, 0.12, '#f7f3ea'], [1.36, 1.3, 0.26, '#e5533d']], base);
      g.fl(0.2, 1.72, 0.16, 1.84, (f, l, x, y) => { const d = max(abs(f - 0.96) - 0.5, abs(l - 1) - 0.58); const r = hypot(max(0, abs(f - 0.96) - 0.5), max(0, abs(l - 1) - 0.58)); void d; return r > 0.26 ? null : r > 0.235 ? hex('#f4efe2') : soft(f, l, x, y); });
      const walk = G.paving('#d3cab8', 0.14, 0.14); g.fl(1.74, 1.96, 0.04, 1.96, walk);
      Q.playTower(0.56, 0.52, 0); Q.swings(0.48, 1.38, 2); Q.seesaw(1.34, 0.62, 0.7);
      springHorse(c, 1.36, 1.1, 0.4, '#d9402f'); springHorse(c, 1.48, 1.28, -0.2, '#2f6fd0');
      if (t2 || lot === 3) carousel(c, 0.98, 1.0, 0.2);
      // arenero
      const wd = A.wood('#b07a46'); for (const q of [[1.16, 1.5, 1.5, 1.53], [1.16, 1.5, 1.79, 1.82], [1.16, 1.19, 1.53, 1.79], [1.47, 1.5, 1.53, 1.79]]) m.box(...q, 0, 0.045, wd); m.box(1.19, 1.47, 1.53, 1.79, 0, 0.02, m.mat('#ecd59c', (q) => { q.s = (noise(q.f * 24, q.l * 24, 3) - 0.5) * 2; })); m.tube([1.3, 1.64, 0.02], [1.3, 1.64, 0.07], 0.035, 0.022, m.mat('#e2c684'), 8); m.tube([1.38, 1.7, 0.02], [1.38, 1.7, 0.05], 0.014, 0.018, m.mat('#d9402f'), 7);
      if (t3) climbingNet(c, 0.34, 1.0);
      for (const [a, b, k, s] of [[0.12, 0.14, 'round', 0.86], [0.12, 1.86, 'blossom', 0.86], [1.86, 0.1, 'round', 0.66]]) A.tree(a, b, s, k);
      if (t3) K.booth(1.84, 0.34, ['#f48fb1', '#fff7ec'], ['fruit'], { W: 0.28, D: 0.2 });
      G.seat(1.82, 1.02, PI); G.seat(1.82, 1.5, PI); if (t2) G.picnic(1.84, 0.68, 0); G.bin(1.8, 1.26);
      if (t2) { G.lamp(0.1, 1.0, 0.74); } G.lamp(1.86, 1.78, 0.74);
      if (lot === 1) G.blooms(g, [0.05, 0.17, 0.3, 1.7], (f, l) => (abs(l - 1) < 0.12 ? null : fr(l * 3)), cols); else G.hedge(0.05, 0.12, 0.34, 1.66, 0.14);
      if (!c.quiet) { g.person(1.2, 0.9, { seed: 21, shirt: '#ffd23f', child: true }); g.person(1.06, 1.36, { seed: 25, shirt: '#3fa6e0', child: true }); }
      crowd(c, g, [[1.68, 0.5], [1.66, 1.3], [1.7, 1.7]], level);
    }
  });
}

function deer({ m }, f, l, a, k = 0.9) { m.turn([f, l, 0], a, () => { const b = m.mat('#b07a4a', (q) => { q.s = hash(floor(q.a * 4), floor(q.b * 6), 3) > 0.86 && q.nz > 0 ? 1.6 : 0; }); const d = m.mat('#8a5c38'); m.ball([0, 0, 0.15], [0.08, 0.036, 0.04], b, 7); for (const [x, y] of [[-0.055, -0.02], [-0.055, 0.02], [0.05, -0.02], [0.05, 0.02]]) m.tube([x, y, 0.14], [x, y, 0], 0.011, 0.007, d, 5); m.tube([0.06, 0, 0.165], [0.1, 0, 0.245], 0.02, 0.014, b, 6); m.ball([0.118, 0, 0.255], [0.032, 0.016, 0.017], b, 6); m.ball([-0.082, 0, 0.165], 0.012, m.mat('#f4ead6'), 4); for (const s of [-1, 1]) { m.tube([0.1, s * 0.008, 0.268], [0.085, s * 0.035, 0.325], 0.004, 0.003, d, 4); m.tube([0.092, s * 0.022, 0.3], [0.11, s * 0.036, 0.32], 0.003, 0.002, d, 3); } }, k); }
export function rowboat({ m, A, G }, f, l, a, k = 1) { if (G.frozen) return; m.turn([f, l, 0.01], a, () => { const w = m.mat('#c8503a', null, { gloss: 0.3 }); const P = [[-0.2, 0.05], [-0.1, 0.075], [0.06, 0.07], [0.2, 0]]; const H = 0.07; m.group(() => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [p, q] = [P[i], P[i + 1]]; m.poly([[p[0], s * p[1] * 0.7, 0], [q[0], s * q[1] * 0.7, i === 2 ? 0.03 : 0], [q[0], s * q[1], H + (i === 2 ? 0.025 : 0)], [p[0], s * p[1], H]], w, null, [0.1, s, 0]); m.tube([p[0], s * p[1], H], [q[0], s * q[1], H + (i === 2 ? 0.025 : 0)], 0.008, 0.008, m.mat('#f4ead6'), 4); } }); m.slab([[-0.19, -0.045], [0.06, -0.055], [0.16, 0], [0.06, 0.055], [-0.19, 0.045]], 0.01, 0.02, A.wood('#b07a46')); for (const x of [-0.1, 0.03]) m.box(x - 0.016, x + 0.016, -0.066, 0.066, 0.045, 0.055, A.wood('#d9a05a')); m.tube([-0.02, 0.07, 0.07], [0.12, 0.2, 0.02], 0.005, 0.005, A.wood('#d9a05a'), 4); }, k); }
function springHorse({ m }, f, l, a, color) { m.turn([f, l, 0], a, () => { const s = m.mat('#8f98a8', (q) => { q.s = fr(q.b / 0.016) < 0.5 ? -1.2 : 0.4; }, { gloss: 0.5 }); m.tube([0, 0, 0], [0, 0, 0.07], 0.018, 0.018, s, 7); const b = m.mat(color, null, { gloss: 0.4 }); m.ball([0, 0, 0.1], [0.062, 0.022, 0.028], b, 6); m.tube([0.04, 0, 0.11], [0.06, 0, 0.165], 0.016, 0.014, b, 6); m.ball([0.075, 0, 0.168], [0.026, 0.014, 0.014], b, 5); m.tube([0.052, -0.034, 0.145], [0.052, 0.034, 0.145], 0.005, 0.005, m.mat('#f2c230'), 4); }); }
function carousel({ m, A }, f, l, r) { const col = ['#e5462f', '#f2c230', '#2f8fd0', '#5fae5a']; m.tube([f, l, 0], [f, l, 0.05], r, r, m.mat('#e5462f', (q) => { q.r = ramp7(col[floor((q.a / (2 * PI * r)) * 8) % 4]); }), 20, true, m.mat('#e5462f', (q) => { q.r = ramp7(col[floor(fr(atan2(q.b, q.a) / (2 * PI) + 1) * 8) % 4]); })); m.tube([f, l, 0.05], [f, l, 0.2], 0.014, 0.014, A.metal('#dfe6ec', 0.8), 7); m.tube([f, l, 0.2], [f, l, 0.212], 0.05, 0.05, m.mat('#f2c230'), 10); for (let i = 0; i < 4; i++) { const t = (i * PI) / 2 + 0.4; m.path([[f + cos(t) * 0.05, l + sin(t) * 0.05, 0.16], [f + cos(t) * r * 0.9, l + sin(t) * r * 0.9, 0.16], [f + cos(t) * r * 0.9, l + sin(t) * r * 0.9, 0.05]], 0.007, A.metal('#dfe6ec', 0.8), 4); } }
function climbingNet({ m, A }, f, l) { const t = A.metal('#2f6fd0', 0.5); m.tube([f, l, 0], [f, l, 0.56], 0.014, 0.011, t, 6); m.ball([f, l, 0.57], 0.02, m.mat('#f2c230'), 5); const rope = m.mat('#d9402f', null, { edge: 0.4 }); const P = (i, k) => { const a = (i / 6) * 2 * PI + 0.3; return [f + cos(a) * 0.2 * k, l + sin(a) * 0.2 * k, 0.55 * (1 - k)]; }; for (let i = 0; i < 6; i++) { m.tube(P(i, 1), P(i, 0), 0.0045, 0.0045, rope, 3); for (const k of [0.25, 0.45, 0.65, 0.85]) m.tube(P(i, k), P(i + 1, k), 0.004, 0.004, rope, 3); } }

// ---------------------------------------------------------------------------
// Jardín botánico de 5×5
// ---------------------------------------------------------------------------

/** 0 palmeral de hierro y cristal · 1 jardín francés · 2 jardín japonés. */
export function drawBotanical(c, F0, L0, kind, level, lot = 0) {
  plotAt(c, F0, L0, 5, (g) => {
    const { G } = c;
    const ring = (gaps, h = 0.2) => { for (const [a, b] of [[0.1, 2.5 - gaps], [2.5 + gaps, 4.9]]) { G.hedge(0.08, 0.2, a, b, h); G.hedge(4.8, 4.92, a, b, h); G.hedge(a === 0.1 ? 0.2 : a, b === 4.9 ? 4.8 : b, 0.08, 0.2, h); G.hedge(a === 0.1 ? 0.2 : a, b === 4.9 ? 4.8 : b, 4.8, 4.92, h); } };
    [palmHouse, frenchGarden, japanGarden][kind](c, g, level, lot, ring);
  });
}

function palmHouse(c, g, level, lot, ring) {
  const { m, A, G, Q, K, look } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  ring(0.34);
  const walk = G.sandy('#dcc9a2');
  const mid = [3.0, 2.5];
  const paths = [[[5.1, 2.5], [3.8, 2.5], mid], [mid, [2.5, 2.5], [1.9, 2.0], [1.86, 1.6]], [mid, [3.0, 3.6], [2.5, 4.2], [2.5, 5.1]], [mid, [3.05, 1.4], [2.7, 0.7], [2.5, -0.1]]].map((p) => curve(p));
  const stoneE = toneRamp(hex('#a59e8e'));
  const way = field((f, l) => { let d = hypot(f - mid[0], l - mid[1]) - 0.98; for (const p of paths) d = min(d, near(p, f, l) - 0.19); return d; }, [0, 5, 0, 5]);
  g.fl(0.04, 4.96, 0.04, 4.96, (f, l, x, y) => { const d = way(f, l); if (d > 0) return null; return d > -0.035 ? (c.snowAt(x, y, 0.8) ? SNOW : stoneE[hash(floor((f + l) * 20), floor((f - l) * 20), 3) < 0.3 ? 1 : 3]) : walk(f, l, x, y); });
  // estanque redondo de nenúfares gigantes con surtidor
  G.pond(mid[0], mid[1], 0.62, 0.62, { lilies: 14, koi: 4, formal: true, key: 4, rim: ['#cfc8b8', '#c2bbab', '#dad3c4'] });
  if (!G.frozen && !c.quiet) { const jet = m.mat('#eaf6fc', null, { edge: 0, snow: 0, noShadow: 1 }); m.tube([mid[0], mid[1], 0], [mid[0], mid[1], 0.34], 0.012, 0.006, jet, 5); for (let i = 0; i < 9; i++) { const t = (i / 9) * 2 * PI; m.path([[mid[0], mid[1], 0.34], [mid[0] + cos(t) * 0.09, mid[1] + sin(t) * 0.09, 0.3], [mid[0] + cos(t) * 0.17, mid[1] + sin(t) * 0.17, 0.03]], 0.005, jet, 3); } }
  // palmeral
  const [cf, cl] = [1.0, 1.6];
  const k = t3 ? 1.16 : t2 ? 1.02 : 0.9;
  const arm = t3 ? 1.06 : t2 ? 0.94 : 0.74;
  const glassM = G.greenGlass(0.1, 0.17);
  const white = A.white;
  const base = A.stone('#cfc4ae', 0.06);
  const [W, r0, h0] = [0.36 * k, 0.45 * k, 0.32 * k];
  m.mass(cf - W, cf + W, cl - arm, cl + arm, 0, h0);
  m.box(cf - W - 0.02, cf + W + 0.02, cl - arm - 0.02, cl + arm + 0.02, 0, 0.09, base);
  m.box(cf - W, cf + W, cl - arm, cl + arm, 0.09, h0, glassM);
  m.box(cf - W - 0.02, cf + W + 0.02, cl - arm - 0.02, cl + arm + 0.02, h0, h0 + 0.03, white);
  const n = G.far ? 6 : 12;
  const P = (i) => { const t = (i / n) * PI; return [cf + cos(t) * W, h0 + 0.03 + sin(t) * W * 0.82, [cos(t), 0, sin(t)], t * W]; };
  m.group(() => { for (let i = 0; i < n; i++) { const [p, q] = [P(i), P(i + 1)]; m.poly([[p[0], cl - arm, p[1]], [p[0], cl + arm, p[1]], [q[0], cl + arm, q[1]], [q[0], cl - arm, q[1]]], glassM, [[cl - arm, p[3]], [cl + arm, p[3]], [cl + arm, q[3]], [cl - arm, q[3]]], [p[2], p[2], q[2], q[2]]); } m.poly(Array.from({ length: n + 1 }, (_, i) => [P(i)[0], cl + arm, P(i)[1]]), glassM, Array.from({ length: n + 1 }, (_, i) => [P(i)[0], P(i)[1]]), [0, 1, 0]); });
  for (let j = 0; j <= 8; j++) { const l = cl - arm + (j * arm) / 4; m.path(Array.from({ length: n + 1 }, (_, i) => [cf + (P(i)[0] - cf) * 1.015, l, P(i)[1] + 0.006]), j % 8 ? 0.008 : 0.014, white, 4); }
  m.tube([cf, cl - arm - 0.02, h0 + 0.045 + W * 0.82], [cf, cl + arm + 0.02, h0 + 0.045 + W * 0.82], 0.014, 0.014, white, 5);
  // rotonda central
  m.mass(cf - r0, cf + r0, cl - r0, cl + r0, 0, 1.1 * k);
  const z1 = 0.62 * k;
  m.tube([cf, cl, 0], [cf, cl, 0.1], r0 + 0.03, r0 + 0.03, base, 28);
  m.tube([cf, cl, 0.1], [cf, cl, z1], r0, r0, glassM, 28);
  m.tube([cf, cl, z1], [cf, cl, z1 + 0.04], r0 + 0.03, r0 + 0.03, white, 28);
  const dome = G.greenGlass(PI / 14, PI / 12); // en la cúpula, nervios por ángulo
  m.ball([cf, cl, z1 + 0.03], [r0, r0, r0 * 0.86], dome, G.far ? 7 : 14, [0, PI / 2]);
  for (let i = 0; i < 14; i++) { const t = (i / 14) * 2 * PI; m.tube([cf + cos(t) * (r0 + 0.006), cl + sin(t) * (r0 + 0.006), 0.1], [cf + cos(t) * (r0 + 0.006), cl + sin(t) * (r0 + 0.006), z1], 0.011, 0.011, white, 4); m.path(Array.from({ length: 7 }, (_, j) => { const u = (j / 6) * 1.45; return [cf + cos(t) * r0 * cos(u) * 1.01, cl + sin(t) * r0 * cos(u) * 1.01, z1 + 0.035 + sin(u) * r0 * 0.86]; }), 0.009, white, 4); }
  const zt = z1 + 0.02 + r0 * 0.86;
  m.tube([cf, cl, zt - 0.02], [cf, cl, zt + 0.03], r0 * 0.3, r0 * 0.3, white, 14); m.tube([cf, cl, zt + 0.03], [cf, cl, zt + 0.15], r0 * 0.24, r0 * 0.24, glassM, 14); m.tube([cf, cl, zt + 0.15], [cf, cl, zt + 0.17], r0 * 0.3, r0 * 0.3, white, 14); m.tube([cf, cl, zt + 0.17], [cf, cl, zt + 0.3], r0 * 0.27, 0.01, A.seam('#4f8f86', 0.05), 14); m.ball([cf, cl, zt + 0.31], 0.018, G.gold, 5); m.tube([cf, cl, zt + 0.31], [cf, cl, zt + 0.42], 0.005, 0.003, G.gold, 4);
  // pórtico
  const pf = cf + r0;
  m.box(pf - 0.06, pf + 0.14, cl - 0.14, cl + 0.14, 0, 0.42 * k, white, { f: glassM }); A.gable(pf - 0.1, pf + 0.14, cl - 0.14, cl + 0.14, 0.42 * k, 0.11, 'f', A.seam('#4f8f86', 0.05), white, { e: 0.03, g: 0.03, edge: white, gutter: false });
  A.door('f', pf + 0.14, cl, 0.02, 0.15, 0.3, { color: '#2f6a58', glass: true, frame: white, lamp: false });
  if (G.light) { m.lamp([cf + 0.8, cl + 0.3, 0.3], 1.2, 2); m.lamp([cf + 0.6, cl + 1.1, 0.3], 1, 1.6); }
  // palmeras y helechos alrededor
  if (t2) { palm(c, 0.5, 2.96, 1.05); palm(c, 1.72, 0.5, 0.95); } palm(c, 0.42, 0.46, 0.9);
  for (const [a, b] of [[1.56, 0.96], [1.6, 2.3], [1.36, 2.72], [0.9, 2.96], [1.62, 1.2]]) fern(c, a, b, 1.1);
  for (const s of [-1, 1]) G.urn(pf + 0.22, cl + s * 0.24, ['#f472b6', '#f7f5ee'], 1.05);
  // parterres curvos en franjas
  const sets = lot === 1 ? [['#f2b134', '#f7f5ee', '#e8578a'], ['#e8578a', '#a78bfa', '#f7f5ee', '#f2b134']] : [['#7c5cc4', '#f29b38', '#e0453a'], ['#e0453a', '#f2b134', '#f7f5ee', '#7c5cc4', '#e8578a']];
  const beds = [[curve([[4.62, 1.9], [4.55, 1.1], [3.9, 0.5], [3.1, 0.42]]), 0.34, sets[1]], [curve([[3.9, 1.76], [4.05, 1.3], [3.66, 0.98]]), 0.26, sets[0]]];
  if (t2 || lot === 1) beds.push([curve([[4.62, 3.1], [4.5, 3.7]]), 0.26, sets[0]]);
  for (const [P2, w, cs] of beds) { const fs = P2.map((p) => p[0]); const ls = P2.map((p) => p[1]); const B = [min(...fs) - w, max(...fs) + w, min(...ls) - w, max(...ls) + w]; const far2 = field((f, l) => near(P2, f, l), B); G.blooms(g, B, (f, l) => { const d = near(P2, f, l); if (d > w / 2) return null; const q = P2.reduce((a, p, i) => (hypot(p[0] - f, p[1] - l) < a[0] ? [hypot(p[0] - f, p[1] - l), i] : a), [9, 0])[1]; const a = P2[max(0, q - 1)]; const b = P2[min(P2.length - 1, q + 1)]; const side = (b[0] - a[0]) * (l - P2[q][1]) - (b[1] - a[1]) * (f - P2[q][0]); return min(0.999, max(0, 0.5 + (side > 0 ? d : -d) / w)); }, cs, { out: (f, l) => far2(f, l) > w / 2 }); }
  // jardín seco o pradera
  if (t2) dryGarden(c, g, 4.0, 4.05, 0.72); else { A.tree(3.9, 4.0, 1.05, 'round'); G.picnic(4.3, 3.66, 0.5); A.bush(4.4, 4.3, 0.12); A.bush(3.4, 4.4, 0.11, '#5ca548', { bloom: '#f472b6', flowers: 14 }); }
  for (const [a, b, t, s] of [[0.5, 3.7, 'pine', 1.1], [0.9, 4.36, 'blossom', 1.0], [1.5, 3.72, 'willow', 1.15], [1.8, 4.5, 'round', 0.95]]) A.tree(a, b, s, t); if (t2) { A.tree(1.0, 3.3, 0.9, 'blossom'); A.tree(0.42, 4.5, 1, 'birch'); }
  if (lot === 2) for (const [a, b] of [[4.5, 2.1], [4.5, 2.9], [3.95, 2.1], [3.95, 2.9]]) G.topiary(a, b, 'spiral', 1.1);
  roseArch(c, 4.84, 2.5, 0.27); if (t3 || lot === 3) roseArch(c, 4.1, 2.5, 0.25);
  G.seat(2.2, 2.9, -0.4); G.seat(2.9, 3.62, -PI / 2); G.seat(3.5, 1.72, 0.7 + PI); G.lamp(2.06, 2.3, 0.78, 2); G.lamp(3.96, 2.24, 0.78); G.lamp(2.9, 4.1, 0.78); if (t2) G.lamp(2.92, 0.86, 0.78, 2);
  void look; void Q; void K;
  crowd(c, g, [[4.5, 2.5], [3.9, 2.42], [2.2, 2.36], [2.98, 3.5], [2.6, 4.3], [3.0, 1.3], [2.0, 1.85]], 2 + level);
}

export function palm({ m, A, G }, f, l, k = 1) { m.turn([f, l, 0], f * 7 + l, () => { const bark = m.mat('#9a7850', (q) => { q.s = fr(q.b / 0.035) < 0.3 ? -1.2 : 0.2; }); const P = [[0, 0, 0], [0.02, 0.01, 0.25], [0.06, 0.02, 0.5], [0.12, 0.03, 0.74]]; for (let i = 0; i < 3; i++) m.tube(P[i], P[i + 1], 0.036 - i * 0.006, 0.031 - i * 0.005, bark, 8); const gm = m.mat('#4f9a4a', (q) => { q.s = q.a + (q.b > 0.45 && q.b < 0.55 ? 0.8 : 0); }, { edge: 0.45 }); const n = G.far ? 7 : 11; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI + 0.3; const up = i % 2 ? 0.1 : 0.03; const w = 0.045; const pt = (s) => [0.12 + cos(t) * 0.34 * s, 0.03 + sin(t) * 0.34 * s, 0.75 + up * sin(s * PI) * 1.4 - s * s * (0.2 - up * 0.5)]; const e = [-sin(t) * w, cos(t) * w]; m.group(() => { for (let j = 0; j < 5; j++) { const [s0, s1] = [j / 5, (j + 1) / 5]; const [p, q] = [pt(s0), pt(s1)]; const [a, b] = [sin(s0 * PI * 0.85 + 0.35), sin(s1 * PI * 0.85 + 0.35)]; const tn = (i % 3) * 0.5 - 0.5 - (j % 2) * 0.35; for (const s of [-1, 1]) m.poly([p, q, [q[0] + s * e[0] * b, q[1] + s * e[1] * b, q[2] - 0.022], [p[0] + s * e[0] * a, p[1] + s * e[1] * a, p[2] - 0.022]], gm, [[tn + s * 0.25, 0], [tn + s * 0.25, 1], [tn + s * 0.25, 1], [tn + s * 0.25, 0]], [s * e[0] * 5, s * e[1] * 5, 1]); } }); } void A; }, k); }
function fern({ m, G }, f, l, k = 1) { const gm = m.mat('#5fa04e', (q) => { q.s = q.a; }, { edge: 0.4 }); m.group(() => { const n = G.far ? 6 : 12; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283 + f; const r = 0.13 * k * (0.8 + hash(i, 4, 3) * 0.4); const e = [-sin(t) * 0.02, cos(t) * 0.02]; const mid = [f + cos(t) * r * 0.55, l + sin(t) * r * 0.55, 0.11 * k]; const s = hash(i, 5, 3) * 1.6 - 0.9; m.poly([[f, l, 0.01], [mid[0] + e[0], mid[1] + e[1], mid[2]], [f + cos(t) * r, l + sin(t) * r, 0.05], [mid[0] - e[0], mid[1] - e[1], mid[2]]], gm, [[s, 0], [s, 0], [s, 0], [s, 0]], [cos(t) * 0.4, sin(t) * 0.4, 1]); } }); }
function roseArch({ m, A, G }, f, l, w) { const P = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * PI; return [l + cos(t) * w, 0.36 + sin(t) * w * 0.9]; }); for (const d of [-0.07, 0.07]) { for (const s of [-1, 1]) m.tube([f + d, l + s * w, 0], [f + d, l + s * w, 0.37], 0.008, 0.008, A.white, 4); m.path(P.map(([b, z]) => [f + d, b, z]), 0.008, A.white, 4); } const keep = max(0.45, A.cover(0.3)); for (const [b, z] of [...[0.08, 0.2, 0.31].flatMap((q) => [[l - w, q], [l + w, q]]), ...P]) A.leaves([f, b, z], [0.085, 0.05, 0.06], '#4f9a4c', { n: G.far ? 20 : 34, leaf: 0.019, keep, bloom: ['#f0506a', '#f9a8d4', '#f7f5ee'], flowers: 8 }); }
/** Jardín de piedras, cactus y agaves. */
function dryGarden(c, g, cf, cl, r) {
  const { m, G } = c;
  const t = toneRamp(hex('#e0bd8c'));
  g.fl(cf - r, cf + r, cl - r, cl + r, (f, l, x, y) => { const d = hypot(f - cf, l - cl) + (noise(f * 5, l * 5, 77) - 0.5) * 0.14; if (d > r * 0.93) return null; if (c.snowAt(x, y, 0.9)) return SNOW; if (d > r * 0.88) return hex('#b39b7c'); const w = fr((f * 0.8 + l + 0.04 * sin((f - l) * 9)) * 9); return hash(x, y, 4) < 0.06 ? t[1] : w < 0.3 ? t[3] : w > 0.8 ? t[1] : t[2]; });
  const cactus = (f, l, h, col = '#4f8f5a') => { const q = m.mat(col, (p) => { p.s = fr(p.a / 0.026) < 0.35 ? -1 : 0.25; }); const R = h * 0.13; m.tube([f, l, 0], [f, l, h], R, R * 0.95, q, 10); m.ball([f, l, h], [R * 0.95, R * 0.95, R * 0.9], q, 6, [0, PI / 2]); for (const [s, z, e] of [[1, 0.42, 0.34], [-1, 0.56, 0.26]]) { const y = l + s * h * 0.28; m.tube([f, l, h * z], [f, y, h * z], R * 0.62, R * 0.62, q, 7); m.tube([f, y, h * z], [f, y, h * (z + e)], R * 0.64, R * 0.6, q, 8); m.ball([f, y, h * (z + e)], R * 0.6, q, 5, [0, PI / 2]); } m.ball([f, l, h + R * 0.85], 0.014, m.mat('#f472b6'), 4); };
  cactus(cf - 0.3, cl - 0.24, 0.46); cactus(cf + 0.02, cl + 0.3, 0.38, '#5f9a4a'); cactus(cf + 0.3, cl - 0.2, 0.3);
  for (const [a, b, q] of [[-0.3, 0.16, 0.15], [-0.18, 0.28, 0.1], [0.08, -0.36, 0.13], [0.36, 0.2, 0.09]]) G.rock(cf + a, cl + b, q, '#c09a72', floor(q * 90));
  const agave = (f, l, k, col = '#7fae8a') => { const q = m.mat(col, (p) => { p.s = p.a; }, { edge: 0.6 }); m.group(() => { for (let i = 0; i < 13; i++) { const a = i * 2.4; const d = 0.1 * k * (0.6 + (i / 13) * 0.5); const e = [-sin(a) * 0.018 * k, cos(a) * 0.018 * k]; const z = 0.13 * k * (1.15 - (i / 13) * 0.8); const s = (i % 3) * 0.5 - 0.5; m.poly([[f - e[0], l - e[1], 0.01], [f + e[0], l + e[1], 0.01], [f + cos(a) * d, l + sin(a) * d, z]], q, [[s, 0], [s, 0], [s, 0]], [cos(a) * 0.5, sin(a) * 0.5, 0.9]); } }); };
  agave(cf + 0.2, cl + 0.06, 1); agave(cf - 0.08, cl - 0.06, 0.8); agave(cf + 0.34, cl + 0.42, 0.9, '#9ab87a'); agave(cf + 0.46, cl - 0.02, 0.8);
  for (const [a, b] of [[-0.44, 0.04], [0.16, -0.16], [0.2, 0.36]]) { const q = m.mat('#6fa04e', (p) => { p.s = fr(p.a * 2.4) < 0.3 ? -1 : 0.2; }); m.ball([cf + a, cl + b, 0.035], [0.05, 0.05, 0.045], q, 7); m.ball([cf + a, cl + b, 0.08], 0.011, m.mat('#ffd23f'), 4); }
}

function frenchGarden(c, g, level, lot, ring) {
  const { m, A, G, Q } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  const walk = G.sandy('#e0cfaa');
  g.fl(0.04, 4.96, 0.04, 4.96, walk);
  ring(0.36, 0.24);
  const cols = [['#e0453a', '#f7f5ee'], ['#f2b134', '#e5533d'], ['#7c5cc4', '#f9a8d4'], ['#e8578a', '#f7f5ee']];
  const swap = lot === 1 ? 1 : lot === 3 ? 2 : 0;
  const [cf, cl] = [2.75, 2.5];
  // cuatro parterres bordados
  const size = [1.34, 1.5];
  [[1.9, 1.34], [1.9, 3.66], [3.78, 1.34], [3.78, 3.66]].forEach(([a, b], i) => {
    const [x, y] = [size[0] / 2 - 0.02, size[1] / 2];
    const lawn = (f, l, px, py) => c.lawnAt(f, l, px, py);
    g.fl(a - x, a + x, b - y, b + y, lawn);
    for (const q of [[a - x, a + x, b - y, b - y + 0.07], [a - x, a + x, b + y - 0.07, b + y], [a - x, a - x + 0.07, b - y + 0.07, b + y - 0.07], [a + x - 0.07, a + x, b - y + 0.07, b + y - 0.07]]) G.hedge(...q, 0.1);
    const cs = cols[(i + swap) % 4];
    // volutas: cuatro pétalos y un anillo central
    G.blooms(g, [a - x + 0.1, a + x - 0.1, b - y + 0.1, b + y - 0.1], (f, l) => {
      const [u, v] = [(f - a) / (x - 0.1), (l - b) / (y - 0.1)];
      const d = hypot(u, v); const t = atan2(v, u);
      const petal = 0.62 + 0.3 * cos(4 * t + PI);
      if (d > 0.3 && d < 0.4) return 0.9;
      if (d > 0.48 && d < petal) return d > petal - 0.14 ? 0.9 : 0.1;
      return null;
    }, cs, { dense: 0.95 });
    G.topiary(a, b, t2 ? 'spiral' : 'cone', t2 ? 1.3 : 1.05);
    for (const s of [-1, 1]) for (const e of [-1, 1]) G.topiary(a + s * (x - 0.17), b + e * (y - 0.17), t2 ? 'ball' : 'cone', t2 ? 0.78 : 0.6);
  });
  g.fl(cf - 0.9, cf + 0.9, cl - 0.9, cl + 0.9, G.rings(cf, cl, [[0.78, '#b9a98a'], [0.73, '#e6ddca'], [0.6, '#c9b894'], [0.55, '#e6ddca']]));
  Q.fountain(cf, cl, t2 ? 0.5 : 0.42);
  if (t2) for (const [a, b] of [[2.14, 1.94], [3.4, 3.06], [2.14, 3.06], [3.4, 1.94]].slice(0, t3 ? 4 : 2)) Q.statue(a, b, 0.72, m.mat('#e6e0d2', (q) => { q.s = noise(q.f * 40, q.z * 40, 3) > 0.6 ? -0.6 : 0.3; }));
  // orangerie o pérgola al fondo
  if (t2) {
    const [l0, l1, f1, H] = [t3 ? 0.45 : 1.2, t3 ? 4.55 : 3.8, 0.84, 0.6];
    const wall = A.stone('#e6d8b8', 0.15, '#f0e6cf'); const cream = m.mat('#f6eedb');
    A.block(0.3, f1, l0, l1, 0, H, wall, { base: A.stone('#a89c84', 0.06), baseH: 0.06 });
    const n = t3 ? 13 : 9; const mid = (n - 1) / 2;
    m.box(0.31, f1 + 0.004, l0 + 0.04, l1 - 0.04, 0.06, H, wall, { f: Q.facade(wall, { z0: 0.04, fh: H - 0.04, rows: 1, a0: l0 + 0.04, a1: l1 - 0.04, n, W: 0.19, H: 0.4, y: 0.07, arch: true, frame: '#f6eedb', share: 1, bars: 0.5, drapes: false }) });
    m.box(0.36, f1 - 0.06, l0 + 0.01, l1 + 0.004, 0.06, H, wall, { l: Q.facade(wall, { z0: 0.04, fh: H - 0.04, rows: 1, a0: 0.36, a1: f1 - 0.06, n: 2, W: 0.16, H: 0.4, y: 0.07, arch: true, frame: '#f6eedb', share: 1, bars: 0.5, drapes: false, key: 3 }) });
    for (let i = 0; i <= n; i++) { const l = l0 + 0.04 + ((l1 - l0 - 0.08) * i) / n; m.box(f1, f1 + 0.03, l - 0.026, l + 0.026, 0.06, H - 0.03, cream); }
    c.K.cornice([[0.3, l0], [f1, l0], [f1, l1], [0.3, l1]], H - 0.04, cream, 1); A.hip(0.3, f1, l0, l1, H + 0.03, 0.2, A.shingles('#5f6f86', 0.045, 0.055), { e: 0.05, edge: cream, ridge: '#3f4d62' });
    const am = (l0 + l1) / 2; m.box(0.34, f1 + 0.08, am - 0.3, am + 0.3, 0, H + 0.12, wall); A.gable(0.5, f1 + 0.08, am - 0.3, am + 0.3, H + 0.12, 0.15, 'f', A.shingles('#5f6f86', 0.045, 0.055), cream, { e: 0.04, g: 0.03, edge: cream, gutter: false }); A.door('f', f1 + 0.08, am, 0.03, 0.24, 0.46, { color: '#4f7f8a', glass: true, frame: cream, fan: true, lamp: false });
    for (let i = 0; i < n; i++) if (abs(i - mid) > 1) { const l = l0 + 0.04 + ((l1 - l0 - 0.08) * (i + 0.5)) / n; m.box(f1 + 0.1, f1 + 0.2, l - 0.05, l + 0.05, 0, 0.09, A.white); m.at([0, 0, 0.09], () => A.tree(f1 + 0.15, l, 0.36, i % 2 ? 'olive' : 'round')); }
    if (G.light) for (let l = l0 + 0.4; l < l1; l += 0.9) m.lamp([f1 + 0.3, l, 0.3], 0.8, 1.7);
  } else { for (const l of [0.9, 1.6, 3.4, 4.1]) A.tree(0.62, l, 0.95, 'cypress'); c.K.pergola(0.44, 0.86, 2.0, 3.0, 0, 0.46, A.white, { vine: 3, bloom: '#c084fc' }); G.seat(0.58, 2.5, 0); }
  if (lot === 2) for (const b of [1.0, 1.9, 3.1, 4.0]) A.tree(4.64, b, 0.86, 'cypress');
  for (const s of [-1, 1]) { G.urn(4.6, cl + s * 0.3, cols[swap], 1.25); G.seat(2.86, cl + s * 1.5, 0); G.seat(2.64, cl + s * 1.9, PI); }
  for (const [a, b] of [[2.1, 2.06], [3.44, 2.94], [2.1, 2.94], [3.44, 2.06]].slice(0, t2 ? 4 : 2)) G.lamp(a + (a > 3 ? 0.16 : -0.16), b, 0.8, 2);
  crowd(c, g, [[3.9, 2.4], [4.4, 2.58], [2.72, 1.0], [2.8, 3.9], [1.1, 2.5], [3.5, 2.3], [2.76, 4.4]], 2 + level);
}

function japanGarden(c, g, level, lot, ring) {
  const { m, A, G } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  const walk = G.sandy('#dccdb0');
  const loop = curve([[5.1, 2.5], [4.2, 2.45], [3.95, 1.5], [2.9, 0.62], [1.5, 0.72], [0.72, 1.7], [0.9, 2.9], [1.9, 3.9], [3.2, 4.0], [3.95, 3.3], [4.2, 2.45]], 8);
  for (const [a, b] of [[1.5, 0.74], [3.5, 3.86]]) G.trail(g, curve([[2.72, a], [2.74 + (b - 2.5) * 0.06, (a + b) / 2], [2.8, b]], 7), 0.26, walk, '#8f9296'); // accesos del puente
  G.trail(g, loop, 0.28, walk, '#8f9296');
  // cerca de bambú
  const bam = m.mat('#b9a05a', (q) => { q.s = fr(q.b / 0.07) < 0.14 ? -1.2 : (hash(floor(q.a / 0.03), 1, 4) - 0.5) * 1.2 + (fr(q.a / 0.03) < 0.25 ? -0.9 : 0.1); });
  const cap = A.wood('#5d4030');
  for (const q of [[0.1, 0.14, 0.1, 4.9], [0.14, 4.9, 0.1, 0.14], [0.14, 4.9, 4.86, 4.9]]) { m.box(...q, 0, 0.24, bam); m.box(q[0] - 0.014, q[1] + 0.014, q[2] - 0.014, q[3] + 0.014, 0.24, 0.262, cap); }
  for (const [a, b] of [[0.1, 1.96], [3.04, 4.9]]) { m.box(4.84, 4.88, a, b, 0, 0.16, bam); m.box(4.826, 4.894, a - 0.014, b + 0.014, 0.16, 0.18, cap); }
  // portón con tejadillo (torii de madera roja)
  const red = m.mat('#c8402f', null, { gloss: 0.3 }); const dark = m.mat('#2f3340');
  for (const l of [2.1, 2.9]) { m.tube([4.86, l, 0], [4.86, l, 0.06], 0.046, 0.042, dark, 9); m.tube([4.86, l, 0.06], [4.86, l, 0.72], 0.034, 0.03, red, 9); }
  m.box(4.84, 4.88, 1.96, 3.04, 0.56, 0.605, red); m.box(4.845, 4.875, 2.46, 2.54, 0.6, 0.72, red); m.group(() => { for (let i = 0; i < 10; i++) { const [a, b] = [-1 + i * 0.2, -0.8 + i * 0.2]; const z = (t) => 0.72 + 0.06 * t ** 4; for (const [mm, lo, hi, w] of [[red, 0, 0.045, 0.028], [dark, 0.045, 0.075, 0.044]]) { m.poly([[4.86 + w, 2.5 + a * 0.66, z(a) + lo], [4.86 + w, 2.5 + b * 0.66, z(b) + lo], [4.86 + w, 2.5 + b * 0.66, z(b) + hi], [4.86 + w, 2.5 + a * 0.66, z(a) + hi]], mm, null, [1, 0, 0]); if (mm === dark) m.poly([[4.86 - w, 2.5 + a * 0.66, z(a) + hi], [4.86 + w, 2.5 + a * 0.66, z(a) + hi], [4.86 + w, 2.5 + b * 0.66, z(b) + hi], [4.86 - w, 2.5 + b * 0.66, z(b) + hi]], mm, null, [0, 0, 1]); } } });
  // estanque de carpas con isla y puente rojo
  G.pond(2.45, 2.3, 1.14, 1.08, { lilies: 9, koi: 9, reeds: 8, reedAt: 4.2, key: 3, stones: 0.1, rim: ['#8f9296', '#7f838a', '#a3a29a'] });
  m.slab(Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * 2 * PI; return [1.9 + cos(t) * 0.26 * (1 + 0.1 * sin(t * 3)), 1.9 + sin(t) * 0.24]; }), 0.01, 0.05, m.mat('#7f838a'), m.mat(A.leafTone('#7fae55', 0.6), (q) => { q.s = (noise(q.f * 24, q.l * 24, 3) - 0.5) * 1.8; }));
  m.at([0, 0, 0.05], () => { bonsai(c, 1.88, 1.86, 1); G.rock(2.06, 1.98, 0.06, '#8f9296', 4); }); lantern(c, 2.02, 1.74, 0.8, 0.05);
  G.bridge(2.72, 2.5, 1.9, 0.26, { along: 'l', rise: 0.3, deck: '#b0603f' });
  for (const [a, b, r] of [[1.2, 1.3, 0.14], [1.1, 1.52, 0.09], [3.5, 1.5, 0.12], [1.42, 3.2, 0.13], [1.3, 3.02, 0.08], [3.44, 3.1, 0.13], [3.58, 2.92, 0.08]]) G.rock(a, b, r, '#8f9296', floor(a * 20 + b));
  lantern(c, 1.1, 1.06, 1.1); lantern(c, 3.62, 3.3, 1.1); if (t2) { lantern(c, 4.5, 1.96, 1); lantern(c, 4.5, 3.04, 1); }
  // pasaderas
  for (let i = 0; i < 7; i++) { const [a, b] = [3.5 - i * 0.05, 3.5 + i * 0.16]; if (i < 4) m.tube([a - 0.1, b, 0], [a - 0.1, b, 0.014], 0.075, 0.07, m.mat('#9a9c9c', (q) => { q.s = noise(q.f * 30, q.l * 30, 2) > 0.6 ? -0.6 : 0.2; }), 9); }
  // arces y cerezos
  for (const [a, b, t, k] of [[0.5, 0.5, 'blossom', 1.15], [0.48, 4.4, 'blossom', 1.15], [4.4, 0.55, 'maple', 1.0], [0.44, 2.5, 'pine', 1.0], [2.2, 0.36, 'maple', 0.92], [1.2, 4.5, 'pine', 1.05]]) (t === 'maple' ? maple(c, a, b, k) : A.tree(a, b, k, t));
  if (t2) { A.tree(3.3, 0.44, 1.0, 'blossom'); maple(c, 4.5, 4.4, 0.9); } else A.tree(4.4, 4.2, 1.0, 'blossom');
  for (const [a, b, r] of [[0.9, 0.9, 0.12], [3.4, 1.1, 0.1], [4.45, 1.5, 0.12], [1.5, 4.3, 0.12], [0.5, 1.3, 0.13], [4.45, 3.5, 0.11], [1.3, 2.9, 0.1]]) A.bush(a, b, r, '#4f8f4a', lot === 1 ? { bloom: ['#f472b6', '#e5533d'], flowers: 16 } : {});
  // caña de bambú alta
  for (let i = 0; i < 9; i++) { const [a, b] = [0.3 + hash(i, 1, 4) * 0.3, 3.2 + hash(i, 2, 4) * 0.6]; const h = 0.8 + hash(i, 3, 4) * 0.3; m.tube([a, b, 0], [a + 0.03, b + 0.02, h], 0.012, 0.008, m.mat('#8fae4f', (q) => { q.s = fr(q.b / 0.09) < 0.12 ? -1.4 : 0.3; }), 5); for (let j = 0; j < 3; j++) A.leaves([a + 0.03, b + 0.02, h * (0.66 + j * 0.15)], [0.075, 0.075, 0.05], '#7fae4a', { n: 24, leaf: 0.024, evergreen: true }); }
  if (t2) teaHouse(c, 1.02, 3.98 - 0.2, 0.46);
  if (t3 || lot === 3) { // jardín zen
    const [zf, zl] = [3.96, 4.02 - 0.02]; const t = toneRamp(hex('#e9e2d2')); const rocks = [[3.76, 3.82], [4.14, 4.2], [3.84, 4.34]];
    g.fl(zf - 0.5, zf + 0.5, zl - 0.48, zl + 0.56, (f, l, x, y) => { if (max(abs(f - zf) - 0.47, abs(l - zl - 0.04) - 0.49) > 0) return hex('#8a6a4a'); if (c.snowAt(x, y, 0.9)) return SNOW; let d = 9; for (const [a, b] of rocks) d = min(d, hypot(f - a, l - b)); const w = d < 0.24 ? fr(d / 0.04) : fr(l / 0.04); return w < 0.35 ? t[1] : w > 0.75 ? t[4] : t[3]; });
    rocks.forEach(([a, b], i) => G.rock(a, b, 0.1 - i * 0.015, '#7f838a', i + 11));
  } else if (!t2) { G.picnic(4.3, 3.8, 0.3); }
  if (lot === 2) { A.tree(3.9, 0.36, 0.9, 'pine'); A.tree(2.9, 4.5, 0.95, 'blossom'); }
  G.seat(3.5, 1.05, PI * 1.25); G.seat(1.2, 2.3, 0); if (G.light && !t2) m.lamp([4.5, 2.5, 0.5], 1, 1.4);
  void ring;
  crowd(c, g, [[4.5, 2.46], [3.9, 1.5], [1.4, 0.76], [3.0, 4.02], [0.84, 2.6], [4.1, 3.0], [2.4, 4.0]], level);
}

/** Arce japonés: copa baja y ancha de rojo encendido. */
function maple({ m, A, look }, f, l, k) { m.turn([f, l, 0], f * 5, () => { const bark = m.mat('#6b4a38', (q) => { q.s = noise(q.a * 50, q.b * 12, 4) > 0.6 ? -0.7 : 0.1; }); m.tube([0, 0, 0], [0.02, 0, 0.16], 0.036, 0.026, bark, 7); const keep = A.cover(0.5); for (let i = 0; i < 6; i++) { const t = i * 2.4; const r = i ? 0.17 : 0; const p = [cos(t) * r, sin(t) * r, 0.34 + (i % 3) * 0.06 + (i ? 0 : 0.12)]; m.tube([0.02, 0, 0.14], p, 0.015, 0.006, bark, 5); if (keep > 0.1) A.leaves(p, [0.15, 0.15, 0.075], ['#c8402f', '#d9562f', '#b5322f'][i % 3], { n: 70, leaf: 0.021, keep, evergreen: true }); } void look; }, k); }
function bonsai({ m, A }, f, l, k) { const bark = m.mat('#7b5235', (q) => { q.s = noise(q.a * 50, q.b * 12, 4) > 0.6 ? -0.8 : 0.1; }); m.path([[f, l, 0], [f + 0.05, l + 0.02, 0.13 * k], [f - 0.02, l + 0.05, 0.25 * k], [f + 0.03, l, 0.38 * k]], 0.02, bark, 6); for (const [a, b, z, r] of [[0.13, 0.02, 0.2, 0.1], [-0.1, 0.08, 0.3, 0.1], [0.04, -0.04, 0.42, 0.12], [0.08, 0.13, 0.33, 0.08]]) { m.tube([f, l, (z - 0.06) * k], [f + a, l + b, z * k], 0.009, 0.005, bark, 4); A.leaves([f + a, l + b, z * k], [r, r, 0.045], '#2f7a4a', { n: 46, leaf: 0.018, evergreen: true }); } }
/** Farol de piedra. */
function lantern({ m, G }, f, l, k = 1, z = 0) { const s = m.mat('#a9aaa4', (q) => { q.s = noise(q.f * 30, q.l * 30 + q.z * 26, 5) > 0.62 ? -0.8 : 0.1; if (q.nz > 0.6 && noise(q.f * 20, q.l * 20, 8) > 0.66) q.r = ramp7('#7f9a5c'); }); m.turn([f, l, z], 0, () => { m.box(-0.055, 0.055, -0.055, 0.055, 0, 0.03, s); m.tube([0, 0, 0.03], [0, 0, 0.15], 0.022, 0.02, s, 8); m.box(-0.05, 0.05, -0.05, 0.05, 0.15, 0.175, s); m.box(-0.034, 0.034, -0.034, 0.034, 0.175, 0.235, s, { side: m.mat('#a9aaa4', (q) => { const x = fr(q.a * 100) ; void x; if (q.b > 0.19 && q.b < 0.222 && abs(q.nx ? q.a : q.a) < 0.018) { if (G.light) { q.r = ramp7('#ffd77a'); q.e = 6; } else q.s = -2.6; } }) }); m.tube([0, 0, 0.235], [0, 0, 0.285], 0.085, 0.02, s, 4); m.ball([0, 0, 0.3], 0.017, s, 5); if (G.light) m.lamp([0.05, 0.05, 0.22], 0.8, 1.6); }, k); }
/** Casa de té: tarima, paneles de papel y doble tejado de esquinas levantadas. */
function teaHouse(c, f, l, s) {
  const { m, A, G } = c;
  const wood = A.wood('#7a4f33');
  const paper = m.mat('#f2e8d0', (q) => { const [x, z] = [fr(q.a / 0.19), q.b - 0.1]; if (x < 0.07 || z < 0.02 || z > 0.36) { q.r = ramp7('#5d3a26'); return; } if (z < 0.1) { q.r = ramp7('#8a5a34'); q.s = fr(x * 6) < 0.2 ? -0.8 : 0; return; } const grid = fr(x * 3.2) < 0.13 || fr(z / 0.062) < 0.14; if (G.light && !c.quiet) { q.r = ramp7(grid ? '#8a5a34' : '#ffe2a0'); q.e = grid ? 2.4 : 5.2; return; } if (grid) { q.r = ramp7('#a87a4e'); q.s = 0.2; } });
  m.mass(f - s, f + s, l - s, l + s, 0, 0.6);
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(f + a * (s - 0.04) - 0.02, f + a * (s - 0.04) + 0.02, l + b * (s - 0.04) - 0.02, l + b * (s - 0.04) + 0.02, 0, 0.5, wood);
  m.box(f - s, f + s, l - s, l + s, 0.06, 0.1, wood, { top: A.deck('#b58552', 0.045) });
  const k = s - 0.12;
  m.box(f - k, f + k, l - k, l + k, 0.1, 0.5, paper);
  for (let i = 0; i < 2; i++) m.box(f + s + i * 0.05, f + s + 0.06 + i * 0.05, l - 0.12, l + 0.12, 0, 0.06 - i * 0.03, A.stone('#9a9c9c', 0.06));
  const tile = A.pantiles('#4f6a78', 0.05, 0.07); const edge = m.mat('#3a4a5c');
  const z = G.pagoda(f, l, s + 0.1, s + 0.1, 0.5, 0.2, tile, edge, 0.5);
  m.box(f - k * 0.62, f + k * 0.62, l - k * 0.62, l + k * 0.62, z - 0.04, z + 0.1, paper.r === undefined ? wood : m.mat('#f2e8d0', (q) => { const x = fr(q.a / 0.07); if (x < 0.16) q.r = ramp7('#5d3a26'); else if (G.light && !c.quiet) { q.r = ramp7('#ffe2a0'); q.e = 5; } }));
  const t = G.pagoda(f, l, s * 0.72, s * 0.72, z + 0.1, 0.26, tile, edge, 0.05);
  m.ball([f, l, t + 0.02], 0.026, G.gold, 6); m.tube([f, l, t + 0.03], [f, l, t + 0.14], 0.007, 0.003, G.gold, 4);
  for (const b of [-1, 1]) { const q = m.mat('#d9402f', (p) => { p.s = fr(p.b / 0.014) < 0.3 ? -0.7 : 0; if (G.light) p.e = 5.4; }); m.tube([f + s + 0.06, l + b * (s - 0.02), 0.5], [f + s + 0.06, l + b * (s - 0.02), 0.44], 0.003, 0.003, edge, 3); m.ball([f + s + 0.06, l + b * (s - 0.02), 0.4], [0.032, 0.032, 0.042], q, 6); }
  if (G.light) m.lamp([f + s + 0.25, l + 0.2, 0.35], 1.1, 2);
}

// ---------------------------------------------------------------------------
// Farola de 1×1
// ---------------------------------------------------------------------------

/** 0 farola clásica en su jardinera · 1 poste solar inteligente · 2 poste de señales con reloj. */
function drawLampTile(c, kind, level, lot) {
  const { m, A, G, K } = c;
  const [t2, t3] = [level >= 2, level >= 3];
  const cols = PALETTES[lot];
  plotAt(c, 0, 0, 1, (g) => {
    g.fl(0.06, 0.94, 0.06, 0.94, G.paving(['#d8cfbd', '#c9d2da', '#d3c4ae'][kind], 0.125, 0.125));
    g.fl(0.06, 0.94, 0.06, 0.94, G.rings(0.5, 0.5, [[0.38, ['#a8654e', '#8f9cab', '#9a8468'][kind]], [0.33, ['#e2d9c8', '#dde4ea', '#e6dcc8'][kind]]]));
    if (kind === 0) {
      G.roundBed(g, 0.5, 0.5, 0.19, cols); G.lamp(0.5, 0.5, 1.02, t2 ? 2 : 1);
      if (t3) for (const s of [-1, 1]) { m.tube([0.5, 0.5, 0.66], [0.5, 0.5 + s * 0.15, 0.66], 0.005, 0.005, G.iron, 4); m.box(0.494, 0.506, 0.5 + Math.min(s * 0.03, s * 0.14), 0.5 + Math.max(s * 0.03, s * 0.14), 0.42, 0.655, m.mat(['#c8402f', '#2f6fd0', '#3f8f5a', '#7c5cc4'][lot], (q) => { const z = (q.b - 0.42) / 0.235; if (abs(z - 0.62) < 0.13 && hypot(fr(q.a / 0.11) - 0.5, (z - 0.62) * 2.1) < 0.24) q.r = ramp7('#ffe2a0'); if (z < 0.08) q.r = ramp7('#d9a441'); })); }
    } else if (kind === 1) {
      const w = m.mat('#eef2f6', null, { gloss: 0.6 }); const d = A.metal('#3b4658', 0.5);
      m.tube([0.5, 0.5, 0], [0.5, 0.5, 0.05], 0.06, 0.05, d, 10); m.tube([0.5, 0.5, 0.05], [0.5, 0.5, 0.3], 0.036, 0.034, w, 12); m.tube([0.5, 0.5, 0.3], [0.5, 0.5, 0.94], 0.02, 0.014, w, 10);
      m.tube([0.5, 0.5, 0.27], [0.5, 0.5, 0.29], 0.039, 0.039, m.mat('#3fd0c8', (q) => { q.e = G.light ? 6 : 4.4; }), 12);
      for (const s of t2 ? [1, -1] : [1]) { m.path([[0.5, 0.5, 0.9], [0.5 + s * 0.06, 0.5, 0.985], [0.5 + s * 0.15, 0.5, 1.02], [0.5 + s * 0.25, 0.5, 1.02]], 0.011, w, 6); m.box(0.5 + s * 0.25 - 0.09, 0.5 + s * 0.25 + 0.05, 0.465, 0.535, 1.005, 1.02, m.mat(G.light ? '#e8f6ff' : '#dbe6ee', (q) => { if (G.light) q.e = 6; })); m.box(0.5 + s * 0.25 - 0.1, 0.5 + s * 0.25 + 0.06, 0.458, 0.542, 1.02, 1.036, d); if (G.light) { m.lamp([0.5 + s * 0.2, 0.5, 0.98], 1.1, 1.8, 0.3, 0.98); m.lamp([0.5 + s * 0.2, 0.5, 0.25], 0.7, 1.4, 0.6); } }
      m.tube([0.5, 0.5, 0.94], [0.5, 0.5, 1.12], 0.01, 0.01, w, 6); A.solar([0.62, 0.38, 1.09], [0, 0.12, 0], [-0.2, 0, 0.12], 2, 1);
      if (t2) m.box(0.536, 0.55, 0.455, 0.545, 0.36, 0.56, d, { f: m.mat('#16324f', (q) => { const [x, z] = [q.a - 0.5, q.b - 0.36]; if (abs(x) < 0.036 && z > 0.015 && z < 0.185) { q.r = ramp7(z > 0.12 ? '#3fa6e0' : hash(floor(x / 0.014), floor(z / 0.022), 3) > 0.5 ? '#9fe0f0' : '#1e4f7a'); q.e = G.light ? 5.4 : 4.2; } }) });
      if (t3) { K.fence && 0; m.turn([0.74, 0.74, 0], 0, () => { m.box(-0.03, 0.03, -0.035, 0.035, 0, 0.2, m.mat('#3f9a63')); }); A.bike(0.74, 0.56, 0, '#3f9a63'); }
      G.hedge(0.1, 0.17, 0.2, 0.8, 0.11); G.blooms(g, [0.18, 0.25, 0.2, 0.8], (f, l) => fr(l * 4), cols);
    } else {
      const p = A.metal('#3b4658', 0.5);
      G.roundBed(g, 0.5, 0.5, 0.15, cols, null, 0.07);
      m.tube([0.5, 0.5, 0], [0.5, 0.5, 0.94], 0.017, 0.014, p, 8); m.tube([0.5, 0.5, 0.2], [0.5, 0.5, 0.22], 0.026, 0.026, G.gold, 8);
      const arrows = [['#2f8f5a', 1, 'l'], ['#2f6fd0', -1, 'l'], ['#e0903a', 1, 'f'], ['#a8453a', 1, 'l']].slice(0, 1 + level);
      arrows.forEach(([col, s, side], i) => { const z = 0.78 - i * 0.1; const am = m.mat(col, (q) => { const x = abs(side === 'l' ? q.l - 0.5 : q.f - 0.5); const y = q.z - z; if (abs(y - 0.035) < 0.009 && x > 0.05 && x < 0.19 && hash(floor(x / 0.012), i, 3) > 0.22) q.r = ramp7('#ffffff'); else if (y < 0.007 || y > 0.063) q.r = ramp7('#ffffff'); }); const P = [[0, 0], [0.22 * s, 0], [0.27 * s, 0.035], [0.22 * s, 0.07], [0, 0.07]]; if (side === 'l') m.poly(P.map(([a, b]) => [0.522, 0.5 + a, z + b]), am, null, [1, 0, 0]); else m.poly(P.map(([a, b]) => [0.5 + a, 0.522, z + b]), am, null, [0, 1, 0]); });
      if (t3) { K.clock('f', 0.515, 0.5, 1.0, 0.085, '#3b4658'); m.tube([0.48, 0.5, 1.0], [0.515, 0.5, 1.0], 0.09, 0.09, p, 16); m.ball([0.5, 0.5, 1.1], 0.016, G.gold, 5); } else m.ball([0.5, 0.5, 0.96], 0.024, G.gold, 6);
      // plano del barrio
      m.turn([0.78, 0.3, 0], 0, () => { for (const y of [-0.08, 0.08]) m.box(-0.008, 0.008, y - 0.008, y + 0.008, 0, 0.34, p); m.box(-0.014, 0.014, -0.1, 0.1, 0.12, 0.34, p, { f: m.mat('#eef0e4', (q) => { const [x, z] = [q.a, q.b - 0.23]; if (abs(x) > 0.09 || abs(z) > 0.1) { q.r = ramp7('#3b4658'); return; } if (G.light) q.e = 5; const road = fr(x / 0.045) < 0.22 || fr((z + 0.5) / 0.05) < 0.2; q.r = ramp7(road ? '#c9ced4' : ['#9fc47a', '#e8b87a', '#9fc4e0', '#eef0e4'][floor(hash(floor(x / 0.045), floor((z + 0.5) / 0.05), 7) * 4)]); if (hypot(x - 0.02, z) < 0.012) q.r = ramp7('#e5382c'); }) }); });
      if (G.light) { m.lamp([1, 0.35, 0.25], 0.6, 1.8); }
      if (t2) { m.box(0.47, 0.53, 0.47, 0.53, 0.88, 0.935, m.mat(G.light ? '#ffd77a' : '#eef3ee', (q) => { if (G.light) q.e = 6; })); if (G.light) m.lamp([0.5, 0.5, 0.9], 1.1, 1.8, 0.3, 0.9); }
    }
    if (t2 || lot === 1) { G.urn(0.17, 0.84, cols, 1); if (kind !== 2) G.urn(0.84, 0.17, cols, 1); }
    if (t3 || lot === 2) { G.seat(kind === 1 ? 0.33 : 0.16, 0.5, 0); } if (lot === 3) G.bin(0.84, 0.84); if (lot === 2 && kind !== 1) A.bush(0.16, 0.16, 0.08);
    crowd(c, g, [[0.8, 0.66]], t2 ? 1 : 0);
  });
}

// ---------------------------------------------------------------------------
// Renderizadores
// ---------------------------------------------------------------------------

function finish(c, o, wallH, door) {
  if (o.closed) { // cinta de cierre a lo largo de la calle
    const f = c.w - 0.07;
    const n = max(2, round(c.d / 0.5));
    const tape = c.m.mat('#f7f5ee', (q) => { if (fr(q.a / 0.09 + q.b / 0.06) < 0.5) q.r = ramp7('#e5382c'); }, { noShadow: 1 });
    for (let i = 0; i <= n; i++) { const l = 0.07 + ((c.d - 0.14) * i) / n; c.m.tube([f, l, 0], [f, l, 0.24], 0.01, 0.01, c.A.metal('#5b6675', 0.3), 5); c.m.tube([f, l, 0], [f, l, 0.014], 0.035, 0.035, c.m.mat('#3b4252'), 7); if (i < n) { const b = 0.07 + ((c.d - 0.14) * (i + 1)) / n; c.m.poly([[f, l, 0.17], [f, b, 0.17], [f, b, 0.21], [f, l, 0.21]], tape, [[l, 0.17], [b, 0.17], [b, 0.21], [l, 0.21]], [1, 0, 0]); } }
  }
  if (door) c.door = door;
  return c.finish(wallH);
}
const small = (render) => (o) => { const S = o.S || 1; return S < 2 ? shrink(render({ ...o, S: 2 }), S) : render(o); };
const args = (o) => [(o.kind || 0) % 3, max(1, min(o.level || 1, 3)), (o.lot || 0) % 4];

export const renderPlaza = small((o) => { const c = open(o, 2, 2, 30); drawPlaza(c, 0, 0, ...args(o)); return finish(c, o, 14, [1.8, 1]); });
export const renderGrove = small((o) => { const c = open(o, 2, 2, 30); drawGrove(c, 0, 0, ...args(o)); return finish(c, o, 16, [1.84, [1.26, 1.7, 0.9][(o.kind || 0) % 3]]); });
export const renderBotanical = small((o) => { const c = open(o, 5, 5, 30); drawBotanical(c, 0, 0, ...args(o)); return finish(c, o, 14, [4.7, 2.5]); });
export const renderLampTile = small((o) => { const c = open(o, 1, 1, 26); drawLampTile(c, ...args(o)); return finish(c, o, 18, [0.86, 0.6]); });

/**
 * Zona recreativa: los elementos que repartió el juego (senderos, árboles, farolas, plazas, arboledas y jardín
 * botánico) con las composiciones de arriba, y setos, bancos y flores en los claros junto al sendero.
 * @param {object} o  parámetros comunes + { w, h, elements, zseed }
 */
export const renderZone = small((o) => {
  const [wU, wV] = [o.w || 4, o.h || 4];
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const c = open(o, ...(front === 'u' ? [wU, wV] : [wV, wU]), 30);
  const { A, G } = c;
  const zseed = o.zseed || 0;
  const shader = [G.paving('#d3cab8', 0.14, 0.14), G.sandy('#dcc9a2'), G.sandy('#c9a877')][zseed % 3];
  const edge = toneRamp(hex('#a59e8e'));
  const FL = (x, y) => (front === 'u' ? [x, y] : [y, x]);
  const els = o.elements || [];
  const way = new Set(els.filter((e) => e.t === 'path').map((e) => FL(e.x, e.y).join()));
  const has = (f, l) => way.has(`${f},${l}`);
  for (const q of way) {
    const [f, l] = q.split(',').map(Number);
    const open4 = [!has(f - 1, l), !has(f + 1, l), !has(f, l - 1), !has(f, l + 1)];
    c.fl(f, f + 1, l, l + 1, (a, b, x, y) => { const d = min(open4[0] ? a - f : 1, open4[1] ? f + 1 - a : 1, open4[2] ? b - l : 1, open4[3] ? l + 1 - b : 1); if (d < 0.1) return null; return d < 0.135 ? (c.snowAt(x, y, 0.8) ? SNOW : edge[hash(floor((a + b) * 18), 2, 3) < 0.3 ? 1 : 3]) : shader(a, b, x, y); });
  }
  const KINDS = ['round', 'pine', 'birch', 'tall', 'blossom', 'willow'];
  const cols = PALETTES[zseed % 4];
  const plot = { fl: c.fl };
  for (const e of els) {
    const [f, l] = FL(e.x, e.y);
    const v = (e.v || 0) + floor(hash01(e.x, e.y, zseed) * 6);
    if (e.t === 'tree') {
      A.tree(f + 0.5, l + 0.5, 0.95 + hash01(e.x, e.y, zseed + 1) * 0.2, KINDS[v % 6]);
      if (v % 3 === 0) A.bush(f + 0.8, l + 0.72, 0.09, '#5c9a48', { bloom: cols[v % 3], flowers: 10 }); else if (v % 3 === 1) G.rock(f + 0.22, l + 0.78, 0.07, '#a3a19a', v);
    } else if (e.t === 'lamp') {
      G.lamp(f + 0.5, l + 0.5, 0.82, 2);
      G.ringBed(plot, f + 0.5, l + 0.5, 0.06, 0.2, cols, { slices: 6 });
      if (has(f + 1, l)) G.seat(f + 0.84, l + 0.5, 0); else if (has(f, l + 1)) G.seat(f + 0.5, l + 0.84, PI / 2);
    } else if (e.t === 'plaza') drawPlaza(c, f, l, (e.x + e.y + zseed) % 3, 2, zseed % 4);
    else if (e.t === 'park') drawGrove(c, f, l, (e.x * 3 + e.y + zseed) % 3, 2, zseed % 4);
    else if (e.t === 'botanical') drawBotanical(c, f, l, zseed % 3, 2, zseed % 4);
  }
  return finish(c, o, 16);
});
