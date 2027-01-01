/**
 * LO QUE CRECE Y LO QUE HAY SUELTO EN EL MAPA, CON VOLUMEN
 * Árboles, matas, palmeras, rocas, troncos, barcas, sombrillas, boyas, juncos, charcas y naufragios: una casilla sin
 * suelo propio (el terreno ya está pintado debajo), con su sombra. Comparten piezas con parques y jardines.
 * Tres formas por especie y las cuatro estaciones.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createGreens, palm, rowboat } from './park-mesh.js';
import { WILD_KINDS } from './landscape.js';
import { shrink } from './wreck-art.js';

const { PI, cos, sin, abs, floor, hypot } = Math;
const fr = (v) => v - floor(v);
const C = 0.5; // centro de la casilla

const DRAW = {
  oak({ A }, v) { A.tree(C, C, [1.06, 0.96, 1][v], ['round', 'tall', 'blossom'][v]); },
  pine({ A }, v) { A.tree(C, C, [1.1, 0.92, 1][v], v === 2 ? 'cypress' : 'pine'); },
  birch({ A }, v) { A.tree(C, C, [1.05, 0.95, 1.12][v], 'birch'); },
  bush({ A, G }, v) {
    A.bush(C, C, [0.17, 0.15, 0.19][v], ['#4f9a4c', '#5ca548', '#3f8f58'][v], v === 1 ? { bloom: ['#f472b6', '#f7f5ee'], flowers: 18 } : {});
    if (v) { G.rock(C + 0.1, C - 0.2, 0.085, '#a3a19a', v); A.bush(C - 0.16, C + 0.17, 0.1, '#6fa851'); } else G.rock(C + 0.16, C + 0.12, 0.05, '#918f88', 3);
  },
  pines({ A }, v) { A.tree(0.32, 0.58, 0.98, 'pine'); A.tree(0.74, 0.44, [0.66, 0.74, 0.58][v], 'pine'); },
  young({ A }, v) { A.tree(0.46, 0.46, 0.74, ['round', 'tall', 'birch'][v]); A.bush(0.72, 0.66, 0.09, '#6fa851', v === 1 ? { bloom: ['#ffd23f', '#f7f5ee'], flowers: 12 } : {}); },
  palm(c, v) { palm(c, C - 0.05, C, [1.14, 1, 1.06][v]); if (v === 2) palm(c, C + 0.18, C - 0.12, 0.7); c.G.reed(C + 0.1, C + 0.12, 1); },
  log(c, v) { log(c, v, false); },
  driftwood(c, v) { log(c, v, true); },
  rocks({ G }, v) { boulders(G, v, ['#a3a19a', '#918f88', '#b3ab9c'][v]); if (v !== 1) G.reed(0.3, 0.72, 2); },
  searock(c, v) { boulders(c.G, v, '#9a9488'); foam(c, 0.34); },
  flowers(c, v) {
    const cols = [['#e0453a', '#ffd23f'], ['#7c5cc4', '#f7f5ee', '#f472b6'], ['#f7f5ee', '#ffd23f', '#f2a93a']][v];
    c.G.patch((f, l) => { const d = hypot(f - C, l - C) + (noise(f * 7, l * 7, v + 3) - 0.5) * 0.24; return d > 0.3 ? null : hash(floor(f * 40), floor(l * 40), v); }, cols);
  },
  stump(c, v) { const { m, G } = c; const w = bark(c, '#7b5235'); m.tube([C, C, 0], [C, C, 0.15], 0.13, 0.1, w, 12, true, rings(c)); for (let i = 0; i < 5; i++) { const t = i * 1.26 + v; m.tube([C + cos(t) * 0.08, C + sin(t) * 0.08, 0.05], [C + cos(t) * 0.2, C + sin(t) * 0.2, 0], 0.034, 0.012, w, 6); } shroom(c, C + 0.2, C + 0.08, 1); shroom(c, C + 0.15, C + 0.19, 0.75); if (v === 1) G.reed(0.3, 0.6, 1); if (v === 2) m.tube([C - 0.02, C, 0.15], [C - 0.02, C, 0.2], 0.02, 0.012, w, 5); },
  boat(c, v) { const a = [-0.5, 0.3, 2.1][v]; c.m.at([0, 0, 0.01], () => rowboat({ ...c, G: {} }, C, C, a, 1.7)); c.G.rock(0.24, 0.76, 0.04, '#b3ab9c', 2); },
  parasol(c, v) {
    const { m, A } = c; const col = ['#e0453a', '#2f8fd0', '#f2b134'][v];
    m.tube([C - 0.1, C - 0.06, 0], [C - 0.1, C - 0.06, 0.6], 0.011, 0.011, A.white, 5);
    const P = (i, r, z) => { const t = (i / 10) * 2 * PI; return [C - 0.1 + cos(t) * r, C - 0.06 + sin(t) * r, z]; };
    m.group(() => { for (let i = 0; i < 10; i++) { const q = m.mat(i % 2 ? '#f7f3ea' : col); const t = ((i + 0.5) / 10) * 2 * PI; for (const [r0, z0, r1, z1] of [[0.28, 0.48, 0.16, 0.58], [0.16, 0.58, 0.01, 0.62]]) m.poly([P(i, r0, z0), P(i + 1, r0, z0), P(i + 1, r1, z1), P(i, r1, z1)], q, null, [cos(t) * 0.5, sin(t) * 0.5, 0.8]); m.poly([P(i, 0.28, 0.48), P(i + 1, 0.28, 0.48), P(i + 1, 0.285, 0.445), P(i, 0.285, 0.445)], q, null, [cos(t), sin(t), 0]); } });
    m.ball([C - 0.1, C - 0.06, 0.63], 0.014, A.white, 4);
    m.turn([C + 0.16, C + 0.1, 0], 0.4, () => { m.box(-0.2, 0.2, -0.085, 0.085, 0, 0.012, m.mat(col, (q) => { if (fr(q.f * 9 + q.l * 4) < 0.5) q.r = ramp7('#f7f3ea'); })); m.ball([-0.15, 0, 0.03], [0.04, 0.065, 0.022], m.mat('#f7f3ea'), 5); });
    m.ball([0.8, 0.34, 0.045], 0.045, m.mat('#f7f3ea', (q) => { if (fr(q.a * 3) < 0.5) q.r = ramp7(['#2f8fd0', '#f2b134', '#e0453a'][v]); }), 7);
  },
  buoy(c, v) { const { m } = c; const col = ['#e0392b', '#2f9a5a', '#f2b134'][v]; const q = m.mat(col, (p) => { if (p.b > 0.14 && p.b < 0.2) p.r = ramp7('#f7f5ee'); }, { gloss: 0.5 }); m.tube([C, C, 0], [C, C, 0.06], 0.13, 0.14, q, 14); m.tube([C, C, 0.06], [C, C, 0.3], 0.11, 0.035, q, 12); m.tube([C, C, 0.3], [C, C, 0.38], 0.014, 0.014, c.A.metal('#3b4658', 0.5), 5); m.ball([C, C, 0.4], 0.028, m.mat(c.night ? '#ffe27a' : '#f7e3a0', (p) => { if (c.night) p.e = 6; }), 5); if (c.night) m.lamp([C, C, 0.4], 0.6, 1.4); foam(c, 0.2); },
  reeds({ G }, v) { for (let i = 0; i < 24; i++) { const t = i * 2.4 + v; const d = 0.04 + Math.sqrt(i / 24) * 0.3; G.reed(C + cos(t) * d, C + sin(t) * d, i); } },
  pond({ G }, v) { G.pond(C, C, 0.34, 0.38, { lilies: 4 + v, ducks: v === 1 ? 2 : 0, reeds: 4, reedAt: 3.6 + v * 0.8, key: v + 2, stones: 0.3 }); },
  snag(c, v) { const { m } = c; const w = bark(c, '#8a7a68'); const P = [[C, C, 0], [C + 0.03, C - 0.01, 0.3], [C + 0.01, C + 0.03, 0.56], [C + 0.05, C + 0.02, 0.74]]; for (let i = 0; i < 3; i++) m.tube(P[i], P[i + 1], 0.06 - i * 0.017, 0.043 - i * 0.015, w, 7); for (const [z, a, r] of [[0.28, 0.6, 0.2], [0.42, 3.4, 0.17], [0.55, 1.9 + v, 0.15], [0.62, 5, 0.11]]) { const e = [C + cos(a) * r, C + sin(a) * r, z + 0.13]; m.tube([C + 0.02, C, z], e, 0.017, 0.008, w, 5); m.tube([C + cos(a) * r * 0.6, C + sin(a) * r * 0.6, z + 0.08], [e[0] - sin(a) * 0.06, e[1] + cos(a) * 0.06, z + 0.16], 0.008, 0.003, w, 4); } for (let i = 0; i < 4; i++) { const t = i * 1.6 + v; m.tube([C, C, 0.05], [C + cos(t) * 0.14, C + sin(t) * 0.14, 0], 0.03, 0.009, w, 5); } if (v === 1) bird(c, C + 0.05, C + 0.02, 0.75); },
  wreck(c, v) {
    const { m } = c; const w = m.mat('#7a6552', (q) => { q.s = fr(q.b / 0.045) < 0.22 ? -1.4 : noise(q.a * 12, q.b * 40, 4) > 0.6 ? -0.6 : 0.2; }); const rib = bark(c, '#6b5848');
    m.turn([C, C, -0.02], [0.45, -0.5, 2.1][v], () => {
      for (let i = 0; i < 7; i++) { const x = -0.36 + i * 0.115; const k = 1 - abs(i - 2.6) * 0.13; for (const s of [-1, 1]) m.path([[x, 0, 0.01], [x, s * 0.13 * k, 0.03], [x + 0.01, s * 0.21 * k, 0.13], [x + 0.02, s * 0.2 * k, 0.16 + k * 0.13 * (s < 0 || i < 4 ? 1 : 0.3)]], 0.015, rib, 5); }
      m.group(() => { for (let i = 0; i < 5; i++) { const x = -0.36 + i * 0.115; const a = 1 - abs(i - 2.6) * 0.13; const b = 1 - abs(i - 1.6) * 0.13; m.poly([[x, -0.13 * a, 0.03], [x + 0.115, -0.13 * b, 0.03], [x + 0.125, -0.21 * b, 0.16], [x + 0.01, -0.21 * a, 0.16]], w, null, [0, 1, 0.6]); if (i < 3) m.poly([[x, 0.13 * a, 0.03], [x + 0.115, 0.13 * b, 0.03], [x + 0.125, 0.215 * b, 0.12], [x + 0.01, 0.215 * a, 0.12]], w, null, [0, 1, 0.1]); } });
      m.tube([-0.42, 0, 0.02], [0.4, 0, 0.02], 0.022, 0.018, rib, 6); m.tube([0.36, 0, 0.02], [0.47, 0, 0.3], 0.022, 0.014, rib, 6); m.tube([-0.05, 0, 0.02], [-0.12, 0.05, 0.56], 0.02, 0.012, rib, 6); m.tube([-0.2, -0.13, 0.42], [-0.02, 0.2, 0.44], 0.01, 0.008, rib, 5);
    });
    c.G.rock(0.84, 0.3, 0.06, '#a3a19a', 4);
  },
};

const bark = ({ m }, color) => m.mat(color, (q) => { q.s = noise(q.a * 50, q.b * 12, 4) > 0.6 ? -0.9 : fr(q.a / 0.02) < 0.3 ? -0.3 : 0.2; if (q.nz > 0.75 && noise(q.f * 16, q.l * 16, 3) > 0.62) q.r = ramp7('#6f9a48'); });
const rings = ({ m }) => m.mat('#d9b27a', (q) => { q.s = fr(hypot(q.a, q.b) / 0.02) < 0.35 ? -0.9 : 0.2; });
function shroom({ m }, f, l, k = 1) { m.tube([f, l, 0], [f, l, 0.05 * k], 0.012 * k, 0.01 * k, m.mat('#f4ead6'), 6); m.ball([f, l, 0.048 * k], [0.036 * k, 0.036 * k, 0.028 * k], m.mat('#d9402f', (q) => { if (hash(floor(q.a * 3), floor(q.b * 5), 2) > 0.7) q.r = ramp7('#ffffff'); }), 7, [0, PI / 2]); }
function bird({ m }, f, l, z) { const b = m.mat('#3b4252'); m.ball([f, l, z + 0.03], [0.034, 0.02, 0.022], b, 5); m.ball([f + 0.03, l, z + 0.055], 0.014, b, 4); m.tube([f + 0.04, l, z + 0.055], [f + 0.062, l, z + 0.05], 0.005, 0.002, m.mat('#f2a02c'), 3); }
function log(c, v, sea) { const { m, G } = c; const w = sea ? m.mat('#cfc0a4', (q) => { q.s = fr(q.a / 0.02) < 0.35 ? -0.7 : 0.2; }) : bark(c, '#7b5235'); m.turn([C, C, 0], [-0.6, 0.25, 2][v], () => { m.tube([-0.3, 0, 0.06], [0.28, 0.01, 0.055], sea ? 0.046 : 0.066, sea ? 0.03 : 0.055, w, 10, true, rings(c)); m.tube([-0.05, 0, 0.08], [0.06, 0.11, 0.2], 0.02, 0.008, w, 6); m.tube([0.14, 0, 0.08], [0.2, -0.12, 0.13], 0.016, 0.006, w, 5); if (!sea) { shroom(c, -0.16, 0.1, 0.9); shroom(c, -0.24, 0.13, 0.65); } }); if (!sea && v !== 1) G.reed(0.74, 0.62, 2); if (sea) G.rock(0.72, 0.66, 0.035, '#b3ab9c', 3); }
function boulders(G, v, color) { for (const [a, b, r] of [[[0.46, 0.5, 0.2], [0.68, 0.64, 0.11], [0.3, 0.7, 0.08]], [[0.5, 0.42, 0.17], [0.56, 0.68, 0.14], [0.3, 0.4, 0.07]], [[0.42, 0.44, 0.15], [0.62, 0.56, 0.17], [0.38, 0.74, 0.1], [0.78, 0.36, 0.06]]][v]) G.rock(a, b, r, color, floor(a * 50 + v)); }
/** Espuma del mar alrededor de lo que asoma. */
function foam(c, r) { c.fl(0, 1, 0, 1, (f, l) => { const d = hypot(f - C, l - C) + (noise(f * 9, l * 9, 7) - 0.5) * 0.16; if (d > r + 0.12) return null; const n = noise(f * 22, l * 22, 9); return d > r + 0.05 ? (n > 0.62 ? [226, 244, 250, 150] : null) : n > 0.4 ? [236, 249, 253, 215] : [150, 205, 222, 110]; }); }

/**
 * Elemento suelto del mapa.
 * @param {{S?:number, kind:number, season?:object, seed?:number, night?:boolean}} o  kind: orden de WILD_KINDS
 */
export function renderWildTree(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderWildTree({ ...o, S: 2 }), S);
  const name = WILD_KINDS[(o.kind || 0) % WILD_KINDS.length];
  const v = floor((o.seed || 0) / 977) % 3;
  const c = openLot({ ...o, rotation: 0 }, { w: 1, top: 26, walk: 0, bare: true, margin: 14, bottom: 9 });
  c.G = createGreens(c);
  c.G.patch = (test, cols) => c.G.blooms({ fl: () => {} }, [0.1, 0.9, 0.1, 0.9], test, cols, { h: 0.1, dense: 1.2 });
  DRAW[name](c, v);
  return c.finish(18);
}
