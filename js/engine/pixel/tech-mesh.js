/**
 * COMPLEJO TECNOLÓGICO (4×4) Y TALLER DE COMPONENTES (3×3)
 *   laboratorio blanco: pabellones de cantos redondos con cubierta verde y atrio de cristal
 *   laboratorio azul: cubos de cristal girados y nave de servidores con sus líneas de luz
 *   laboratorio violeta: cúpula geodésica con jardín, torre hexagonal y hélice de ADN
 *   electrónica: fachada con pistas de circuito · mecanizado: nave de cristal con grúa amarilla ·
 *   baterías y motores: celdas gigantes, bobina de cobre y pista de pruebas
 * Aparcamientos y entradas salen de parking-plan.js.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openPlant } from './factory-mesh.js';
import { hash01 } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const TECH_LOT_DESIGNS = ['Estanque', 'Jardín geométrico', 'Terraza', 'Aparcamiento eléctrico'];
export const COMPONENTS_LOT_DESIGNS = ['Palés', 'Aparcamiento', 'Jardín', 'Contenedor'];

const { PI, cos, sin, abs, floor, hypot, max, min } = Math;
const fr = (v) => v - floor(v);

/** Rectángulo con las cuatro esquinas redondas de radio r. */
const rounded = (f0, f1, l0, l1, r, n = 6) => {
  const P = [];
  for (const [f, l, a] of [[f0 + r, l0 + r, PI], [f1 - r, l0 + r, PI * 1.5], [f1 - r, l1 - r, 0], [f0 + r, l1 - r, PI / 2]]) for (let i = 0; i <= n; i++) { const t = a + (i / n) * (PI / 2); P.push([f + cos(t) * r, l + sin(t) * r]); }
  return P;
};
const ngon = (f, l, r, n, a = 0) => Array.from({ length: n }, (_, i) => [f + cos(a + (i / n) * 2 * PI) * r, l + sin(a + (i / n) * 2 * PI) * r]);

export function renderTech(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderTech({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 4, top: [[16, 18, 42], [18, 20, 52], [22, 26, 46]][kind][level - 1], walk: 0.26 });
  const { m, A, K, Q, lot, fl, tiles, paint, person, car, seed, night, lit } = c;
  // aparcamiento junto a la calle
  const p0 = lot === 3 ? 2 : 2.75;
  const nb = lot === 3 ? 5 : 3;
  fl(2.92, 3.74, p0 - 0.02, 3.86, c.asphalt);
  c.drive();
  const white = paint('#f2f4f6');
  for (let i = 0; i <= nb; i++) fl(2.97, 3.6, p0 + 0.05 + i * 0.32 - 0.009, p0 + 0.05 + i * 0.32 + 0.009, white);
  for (let i = 0; i < nb; i++) {
    const l = p0 + 0.21 + i * 0.32;
    if (lot === 3) { fl(3.0, 3.56, l - 0.14, l + 0.14, paint('#3f9a63', 0.6)); Q.charger(2.93, l); }
    if (hash01(seed, i, 68) < (night ? 0.35 : 0.85)) car(3.27, l, c.carColors[floor(hash01(seed, i, 69) * 7)]);
  }
  // paseo de la acera a la puerta
  const stoneT = tiles(['#dfe3e6', '#c3cbd8', '#ddd5e2'][kind], 0.16, 0.16, { bond: 0.5, vary: 0.3 });
  fl(2.3, 3.74, 1.5, 1.86, stoneT); fl(2.24, 2.6, 0.3, 3.7, stoneT);
  if (lit) for (let f = 2.74; f < 3.7; f += 0.3) for (const l of [1.47, 1.89]) { m.tube([f, l, 0], [f, l, 0.07], 0.016, 0.016, m.mat(['#bff4e4', '#8fe0ff', '#e0b8ff'][kind], (q) => { q.e = 6; }), 6); m.lamp([f, l, 0.08], 0.5, 1.3, 0.5); } else for (let f = 2.74; f < 3.7; f += 0.3) for (const l of [1.47, 1.89]) m.tube([f, l, 0], [f, l, 0.07], 0.016, 0.016, m.mat('#eef2f5'), 6);

  [whiteLab, blueLab, violetLab][kind](c, level);

  // jardín de delante
  const R1 = lot === 3 ? 1.94 : 2.66;
  if (lot === 0) { // estanque con pasarela
    const P = (k) => Array.from({ length: 22 }, (_, i) => { const t = (i / 22) * 2 * PI; const r = k * (1 + 0.14 * sin(t * 3 + seed)); return [3.16 + cos(t) * 0.42 * r, 0.76 + sin(t) * 0.56 * r]; });
    m.slab(P(1.1), 0, 0.022, A.stone('#c9cdd2', 0.06)); m.slab(P(1), 0, 0.026, m.mat('#3f8fae', (q) => { const n = noise(q.f * 7 + q.l * 3, q.l * 11, 4); q.t = night ? 1.4 + (n > 0.7 ? 1 : 0) : n > 0.74 ? 5 : n > 0.52 ? 3.4 : 2.5; q.r = ramp7('#3f93b4'); }, { snow: 0.5 }));
    for (let i = 0; i < 9; i++) { const t = hash(i, 3, seed) * 6.28; const k = 0.3 + hash(i, 4, seed) * 0.55; m.tube([3.16 + cos(t) * 0.42 * k, 0.76 + sin(t) * 0.56 * k, 0.027], [3.16 + cos(t) * 0.42 * k, 0.76 + sin(t) * 0.56 * k, 0.032], 0.04, 0.04, m.mat('#4f9a4c'), 9); if (i % 3 === 0) m.ball([3.16 + cos(t) * 0.42 * k, 0.76 + sin(t) * 0.56 * k, 0.045], [0.02, 0.02, 0.016], m.mat('#f9a8d4'), 5); }
    m.box(2.66, 3.66, 0.94, 1.08, 0.05, 0.07, A.deck('#b98a5c')); A.rail([2.66, 1.08], [3.66, 1.08], 0.07, 0.13, 'glass'); A.bush(2.72, 0.3, 0.12, '#5ca548'); A.tree(3.6, 0.2, 0.9, 'round');
  } else if (lot === 1) { // parterres en cuadros
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const [f, l] = [2.78 + i * 0.46, 0.22 + j * 0.62]; A.hedge(f, f + 0.36, l, l + 0.07, 0.11); A.hedge(f, f + 0.36, l + 0.43, l + 0.5, 0.11); A.flowers(f + 0.03, f + 0.33, l + 0.1, l + 0.4, [['#f0506a', '#ffffff'], ['#8f6fe0', '#f9a8d4'], ['#ffd23f', '#ffffff'], ['#3f8fe0', '#ffffff']][i * 2 + j], 130); }
    for (const [f, l] of [[2.74, 1.34], [3.62, 1.34]]) A.tree(f, l, 0.7, 'cypress');
  } else if (lot === 2) { // terraza con sombrillas
    m.box(2.7, 3.62, 0.22, 1.3, 0, 0.03, A.deck('#b98a5c'));
    for (const [f, l, k] of [[2.94, 0.5, 0], [3.4, 0.5, 1], [2.94, 1.02, 2], [3.4, 1.02, 3]]) m.at([0, 0, 0.03], () => K.diner(f, l, { axis: k % 2 ? 'f' : 'l', parasol: k % 3 === 2 ? null : [['#2fa88f', '#f4f7f9'], ['#2f6fd0', '#f4f7f9'], ['#8f5fd0', '#f4f7f9']][kind], who: c.quiet || night ? [] : [['#d94f3f', '#3b6fb5'], ['#2f8f86'], [], ['#8f5fd0', '#f2a93a']][k], seed: seed + k }));
    K.bulbs([2.7, 0.22, 0.5], [2.7, 1.3, 0.5], 0.08); A.bush(2.66, 0.14, 0.1, '#5ca548');
  } else { A.tree(3.3, 0.5, 1.05, 'round'); A.tree(2.86, 1.14, 0.85, 'tall'); A.flowers(3.2, 3.6, 0.9, 1.3, ['#f2a93a', '#ffffff', '#3f8fe0'], 110); A.bench(3.5, 0.72, 'l'); }
  if (lot !== 3) { A.tree(2.66, 2.74, 0.85, 'tall'); A.flowers(3.3, 3.62, 2.06, 2.56, ['#ffffff', ['#7fd8c0', '#3f8fe0', '#c89af0'][kind]], 110); A.bike(2.86, 2.16, 0, '#d94f3f'); A.bike(2.86, 2.28, 0, '#2f6fd0'); }
  void R1;
  // rótulo de la entrada y farolas
  m.box(3.52, 3.6, 1.0 + (lot === 3 ? 0.4 : 0.34), 1.42 + 0.0, 0, 0.02, A.concrete('#c3c9cf'));
  K.streetLamp(3.64, 2.0, 1.0, [0, -1]);
  const coat = { shirt: '#f6f8fa', pants: '#5d6b7a' };
  person(2.9, 1.62, { seed: 3, ...coat }); person(3.3, 1.76, { seed: 7, shirt: ['#2fa88f', '#2f6fd0', '#8f5fd0'][kind], carry: 'bag' });
  if (level > 1) { person(2.44, 2.5, { seed: 11, ...coat }); person(2.46, 0.66, { seed: 15, ...coat }); }
  c.door = [2.4, 1.68];
  return c.finish();
}

// ---- laboratorio blanco ----
function whiteLab(c, level) {
  const { m, A, K, Q, lit } = c;
  const white = m.mat('#f2f5f6');
  const teal = m.mat('#2fa88f', (q) => { if (lit) { q.r = ramp7('#8ff0d8'); q.e = 5; } });
  /** Cuerpo redondeado: cintas blancas y cristal en `n` plantas. */
  const pill = (f0, f1, l0, l1, r, n, z0 = 0, share = 0.55) => {
    const P = rounded(f0, f1, l0, l1, r);
    const fh = 0.36;
    m.mass(f0 + 0.1, f1 - 0.1, l0 + 0.1, l1 - 0.1, z0, z0 + n * fh);
    for (let i = 0; i < n; i++) {
      const z = z0 + i * fh;
      m.slab(P, z + 0.1, z + fh, Q.curtain({ z0: z + 0.1, fh: 0.26, cell: 0.13, tint: '#7fc8d8', frame: '#f2f5f6', band: 0.06, share, drapes: false }));
      m.slab(K.grow(P, 0.035), z, z + 0.105, m.mat('#f2f5f6', (q) => { if (q.b > z + 0.085 && lit && q.nz < 0.5) { q.r = ramp7('#c9fff0'); q.e = 3.6; } }));
    }
    const zt = z0 + n * fh;
    m.slab(K.grow(P, 0.045), zt, zt + 0.07, white, white);
    m.slab(K.grow(P, -0.05), zt + 0.05, zt + 0.076, Q.turf, Q.turf);
    return zt + 0.076;
  };
  const z1 = pill(0.5, 1.94, 0.4, 2.14, 0.34, 2);
  // atrio redondo con costillas
  const [f, l, r] = [1.94, 1.68, 0.4];
  const n = 20;
  m.mass(f - 0.3, f + 0.3, l - 0.3, l + 0.3, 0, 0.9);
  m.tube([f, l, 0], [f, l, 0.9], r, r, Q.curtain({ z0: 0, fh: 0.45, cell: (2 * PI * r) / n, tint: '#9fe0e4', frame: '#ffffff', band: 0.05, share: 1, hall: true }), n * 2);
  m.tube([f, l, 0.9], [f, l, 0.95], r + 0.05, r + 0.05, white, 30); m.ball([f, l, 0.95], [r * 0.94, r * 0.94, 0.2], m.mat('#9fe0e4', (q) => { const t = fr((Math.atan2(q.l - l, q.f - f) / (2 * PI)) * 16); if (t < 0.1 || fr((q.z - 0.95) / 0.075) < 0.16) { q.r = white.r; return; } if (lit) { q.r = ramp7('#f7dc96'); q.e = 4.6; } else q.t = c.night ? 1.4 : 2.6 + q.nz * 2.2; }, { snow: 0.4, gloss: 0.5 }), 12, [0, PI / 2]);
  K.facing(f + r, l, 0, () => { m.box(-0.18, 0.18, -0.02, 0.16, 0.38, 0.42, white); m.box(-0.13, 0.13, -0.02, 0.014, 0.01, 0.37, m.mat('#9fe0e4', (q) => { if (abs(q.a) < 0.01 || abs(q.a) > 0.118 || q.b > 0.355) { q.r = white.r; return; } if (lit) { q.r = ramp7('#fbe7b0'); q.e = 5; } else q.t = c.night ? 1.4 : fr((q.a + q.b) * 4) < 0.3 ? 4.6 : 2.6; })); });
  K.sign('f', 2.36, l, 0.47, 0.42, 0.15, 'LAB', { bg: '#1f7f72', ink: '#ffffff', glow: true, d: 0.03 });
  // azotea: placas, hierba con senda y huerto
  A.solar([1.62, 0.6, z1 + 0.02], [0, 0.17, 0], [-0.13, 0, 0.1], 4); A.solar([1.3, 0.6, z1 + 0.02], [0, 0.17, 0], [-0.13, 0, 0.1], 4); K.vent(0.86, 0.72, z1, 1.3); K.vent(0.86, 0.9, z1, 1.3); A.bush(0.9, 1.6, 0.08, '#5ca548'); m.at([0, 0, z1], () => { A.bush(1.1, 1.84, 0.1, '#4f9a4c', { bloom: '#ffffff', flowers: 8 }); A.bench(1.4, 1.62, 'l'); });
  if (level > 1) { // segundo pabellón y pasarela
    const z2 = pill(0.62, 1.8, 2.46, 3.66, 0.34, level > 2 ? 2 : 2, 0, 0.6);
    m.box(1.06, 1.34, 2.1, 2.5, 0.4, 0.7, Q.curtain({ z0: 0.4, fh: 0.3, cell: 0.1, tint: '#9fe0e4', frame: '#ffffff', band: 0.05, share: 1 })); for (const z of [0.38, 0.7]) m.box(1.03, 1.37, 2.08, 2.52, z, z + 0.035, white);
    m.at([0, 0, z2], () => { for (const [a, b, s] of [[1.0, 2.84, 0.13], [1.34, 2.96, 0.1]]) { m.tube([a, b, 0], [a, b, 0.05], s, s, white, 16); m.ball([a, b, 0.05], [s * 0.9, s * 0.9, s * 0.8], m.mat('#9fe0e4', (q) => { if (lit) { q.r = ramp7('#bff4e4'); q.e = 4.6; } else q.t = 2.4 + q.nz * 2.6; }, { gloss: 0.6 }), 9, [0, PI / 2]); } K.hvac(0.98, 3.3, 0, 2); });
    m.box(1.79, 1.815, 2.9, 3.2, 0.02, 0.34, teal);
  } else { A.tree(1.1, 2.7, 1.1, 'round'); A.tree(1.5, 3.3, 0.95, 'tall'); A.hedge(1.9, 1.98, 2.4, 3.6, 0.14); Q.dish(0.8, 3.3, 0, 0.17, 0.2, 0.7, 0.8); }
  if (level > 2) { // torre redonda de investigación
    const z3 = pill(0.62, 1.42, 0.56, 1.36, 0.3, 4, z1 - 0.03, 0.62);
    m.tube([1.02, 0.96, z3], [1.02, 0.96, z3 + 0.06], 0.26, 0.26, white, 22); Q.dish(1.02, 0.96, z3 + 0.06, 0.16, 0.12, 0.7, 0.8); A.antenna(0.8, 1.16, z3, 0.4);
    if (lit) m.lamp([1.6, 1.3, 1.6], 0.9, 1.2);
  }
  K.streetLamp(2.56, 0.3, 1.0, [1, 0]);
}

// ---- laboratorio azul ----
function blueLab(c, level) {
  const { m, A, K, Q, Y, lit } = c;
  const frame = m.mat('#dce8f6');
  const led = m.mat('#6fd8ff', (q) => { if (lit) q.e = 6; else q.t = c.night ? 1.6 : 4; }, { edge: 0 });
  const navy = m.mat('#24345c', (q) => { q.s = fr(q.a / 0.07) < 0.16 ? -0.8 : 0.1; if (c.o.wear >= 50 && noise(q.a * 6, q.b * 6, 4) > 0.68) q.s -= 0.8; }, { gloss: 0.25 });
  /** Cubo de cristal con marcos claros y una línea de luz en la base. */
  const cube = (f, l, s, z, h, a = 0, tint = '#3f7fdc', share = 0.6) => m.turn([f, l, 0], a, () => {
    m.mass(-s * 0.9, s * 0.9, -s * 0.9, s * 0.9, z, z + h);
    m.box(-s, s, -s, s, z + 0.05, z + h - 0.04, Q.curtain({ z0: z + 0.05, fh: (h - 0.09) / max(1, Math.round(h / 0.36)), cell: 0.13, tint, frame: '#9fc4ee', band: 0.1, share }));
    m.box(-s - 0.025, s + 0.025, -s - 0.025, s + 0.025, z + h - 0.045, z + h, frame, { top: A.membrane('#8fa0b8') });
    m.box(-s - 0.02, s + 0.02, -s - 0.02, s + 0.02, z + 0.0, z + 0.05, frame); m.box(-s - 0.026, s + 0.026, -s - 0.026, s + 0.026, z + 0.02, z + 0.035, led);
  });
  // tres cubos apilados
  cube(1.42, 1.22, 0.72, 0, 0.74);
  cube(1.3, 1.1, 0.56, 0.74, 0.4, 0.28, '#5b9ff0', 0.8);
  m.box(2.13, 2.3, 1.42, 1.94, 0.42, 0.46, frame); Q.entrance('f', 2.142, 1.68, 0.01, 0.34, 0.38, '#dce8f6');
  K.sign('f', 2.3, 1.68, 0.46, 0.46, 0.15, 'NEXO', { bg: '#142a5c', ink: '#7fe0ff', glow: true, d: 0.03 });
  if (level === 1) { K.hvac(1.06, 1.0, 1.14, 1); A.antenna(1.5, 1.2, 1.14, 0.3); }
  // nave de servidores
  const [l0, l1] = [2.24, level > 1 ? 3.66 : 3.2];
  const D = [0.5, 2.0, l0, l1];
  m.mass(...D, 0, 0.6); m.box(...D, 0, 0.58, navy); for (const z of [0.14, 0.3, 0.46]) m.box(D[0] - 0.004, D[1] + 0.006, D[2] - 0.004, D[3] + 0.006, z, z + 0.018, m.mat('#6fd8ff', (q) => { const n = fr(q.a / 0.34 + z * 3); if (n > 0.78) { q.r = navy.r; return; } if (lit) q.e = 5.6; else q.t = c.night ? 1.6 : 3.8; }, { edge: 0 }));
  A.flatRoof(...D, 0.58, 0.05, navy, A.membrane('#7f8ca6'), frame);
  const nh = level > 1 ? 4 : 3;
  for (let i = 0; i < nh; i++) { K.hvac(0.86, l0 + 0.24 + i * 0.33, 0.58, 2, 'f', 1.2); K.hvac(1.5, l0 + 0.24 + i * 0.33, 0.58, 2, 'f', 1.2); }
  m.onWall('f', D[1], () => { for (let i = 0; i < nh; i++) { const a = l0 + 0.2 + i * 0.33; m.box(a - 0.07, a + 0.07, 0, 0.012, 0.04, 0.42, m.mat('#101a33', (q) => { const r = floor(q.b / 0.045); const k = floor((q.a - a) / 0.02); const n = hash(k + i * 9, r, 17); if (fr(q.b / 0.045) > 0.4 && n > 0.6) { q.r = ramp7(n > 0.9 ? '#ffb04a' : n > 0.78 ? '#6ff0a8' : '#6fd8ff'); if (lit) q.e = 5.4; else q.t = 3; } })); } });
  // aljibe de agua fría y tuberías
  for (let i = 0; i < 2; i++) { m.tube([0.66 + i * 0.36, 0.3, 0], [0.66 + i * 0.36, 0.3, 0.5], 0.14, 0.14, m.mat('#dfe9f4', (q) => { if (q.b > 0.36 && q.b < 0.42) q.r = ramp7('#2f6fd0'); }, { gloss: 0.4 }), 14); m.ball([0.66 + i * 0.36, 0.3, 0.5], [0.14, 0.14, 0.05], m.mat('#dfe9f4', null, { gloss: 0.4 }), 8, [0, PI / 2]); }
  if (level > 1) { // pasarela y cubo flotante
    for (const [f, l] of [[1.1, 2.5], [1.1, 3.3], [1.8, 2.5], [1.8, 3.3]]) m.tube([f, l, 0.6], [f, l, 0.92], 0.022, 0.022, frame, 6);
    cube(1.46, 2.92, 0.5, 0.9, 0.42, -0.2, '#5b9ff0', 0.75);
    K.hvac(1.34, 2.94, 1.32, 1); A.antenna(1.66, 3.16, 1.32, 0.3);
  }
  if (level > 2) { // torre de cubos girados
    let z = 1.14;
    [[1.28, 1.06, 0.46, 0.38, -0.16], [1.3, 1.1, 0.4, 0.38, 0.34], [1.26, 1.08, 0.34, 0.38, -0.1], [1.28, 1.08, 0.27, 0.38, 0.4]].forEach(([f, l, s, h, a], i) => { cube(f, l, s, z, h, a, ['#3f7fdc', '#5b9ff0', '#3f7fdc', '#7fb8f8'][i], 0.8); z += h; });
    Q.mast(1.28, 1.08, z, 0.5, 0.05, '#2f6fd0');
  }
  void Y;
  K.streetLamp(2.56, 0.3, 1.0, [1, 0]);
}

// ---- laboratorio violeta ----
function violetLab(c, level) {
  const { m, A, K, Q, lit, night, quiet } = c;
  const white = m.mat('#f3eefa');
  const steel = A.metal('#cdbfe6', 0.5);
  // torre hexagonal facetada
  const [f, l] = [1.24, 1.16];
  const fl2 = [3, 4, 6][level - 1];
  const fh = 0.36;
  m.mass(f - 0.5, f + 0.5, l - 0.5, l + 0.5, 0, fl2 * fh);
  for (let i = 0; i < fl2; i++) {
    const r = 0.68 - (i > 2 ? (i - 2) * 0.05 : 0);
    const P = ngon(f, l, r, 6, PI / 6);
    m.slab(P, i * fh + 0.05, (i + 1) * fh, Q.curtain({ z0: i * fh + 0.05, fh: fh - 0.05, cell: r / 5, tint: i % 2 ? '#a88af0' : '#9574e6', frame: '#e6daf8', band: 0.08, share: 0.62 }));
    m.slab(K.grow(P, 0.035), i * fh, i * fh + 0.055, m.mat('#f3eefa', (q) => { if (lit && q.b < i * fh + 0.03 && q.nz < 0.5) { q.r = ramp7('#e6b8ff'); q.e = 5; } }));
    if (i === fl2 - 1) { m.slab(K.grow(P, 0.045), (i + 1) * fh, (i + 1) * fh + 0.06, white, A.membrane('#a79fb8')); }
  }
  const zt = fl2 * fh + 0.06;
  m.tube([f, l, zt], [f, l, zt + 0.1], 0.3, 0.28, white, 18); m.ball([f, l, zt + 0.1], [0.24, 0.24, 0.2], m.mat('#c3a8f8', (q) => { const t = fr((Math.atan2(q.l - l, q.f - f) / (2 * PI)) * 10); if (t < 0.1) { q.r = white.r; return; } if (lit) { q.r = ramp7('#e6b8ff'); q.e = 4.8; } else q.t = night ? 1.5 : 2.4 + q.nz * 2.4; }, { gloss: 0.6, snow: 0.4 }), 10, [0, PI / 2]);
  A.antenna(f - 0.3, l + 0.24, zt, 0.36);
  // entrada
  const D = [1.7, 2.16, 1.3, 2.06];
  m.mass(...D, 0, 0.5); m.box(...D, 0, 0.44, Q.curtain({ z0: 0, fh: 0.44, cell: 0.13, tint: '#8a6fe0', frame: '#ffffff', band: 0.06, share: 1, hall: true })); m.box(D[0] - 0.02, D[1] + 0.16, D[2] - 0.05, D[3] + 0.05, 0.44, 0.49, white); for (const a of [1.34, 2.02]) m.tube([2.28, a, 0], [2.28, a, 0.44], 0.014, 0.014, steel, 6);
  Q.entrance('f', D[1], 1.68, 0.01, 0.3, 0.36, '#f3eefa'); K.sign('f', 2.32, 1.68, 0.49, 0.6, 0.15, 'GENOMA', { bg: '#5a34a8', ink: '#ffe0ff', glow: true, d: 0.03 });
  // cúpula geodésica con jardín dentro
  const [gf, gl, r] = [1.3, 2.86, level > 1 ? 0.72 : 0.56];
  m.mass(gf - r * 0.7, gf + r * 0.7, gl - r * 0.7, gl + r * 0.7, 0, r * 0.9);
  m.tube([gf, gl, 0], [gf, gl, 0.08], r * 1.04, r * 1.04, A.concrete('#d9d2e2', 0.2, 0.2), 30);
  m.tube([gf, gl, 0.08], [gf, gl, 0.085], r, r, Q.turf, 30);
  A.tree(gf - 0.1, gl - 0.1, 0.95 * (r / 0.72), 'palm'); A.bush(gf + 0.3 * r, gl + 0.24 * r, 0.15, '#4f9a4c', { bloom: '#f9a8d4', flowers: 14 }); A.bush(gf + 0.38 * r, gl - 0.34 * r, 0.12, '#63a24c', { bloom: '#ffffff', flowers: 10 }); A.bush(gf - 0.1, gl + 0.5 * r, 0.14, '#3f8549');
  const gm = m.mat('#c3a8f8', null, { snow: 0, noShadow: 1, glass: (k, dark) => { const d = fr((k.f + k.l + k.z * 1.4) * 1.5); if (lit) return [[230, 184, 255], 0.22]; if (dark) return [[90, 84, 150], 0.25]; return d < 0.14 ? [[250, 244, 255], 0.4] : d < 0.2 ? [[232, 218, 252], 0.26] : [[186, 164, 240], 0.14]; } });
  m.ball([gf, gl, 0.08], [r, r, r * 0.92], gm, 12, [0, PI / 2]);
  const ring = (t, a) => [gf + sin(t) * cos(a) * r, gl + sin(t) * sin(a) * r, 0.08 + cos(t) * r * 0.92];
  m.group(() => { const N = 10; const rows = 5; for (let i = 0; i < rows; i++) for (let j = 0; j < N; j++) { const [t0, t1] = [((i + 0.001) / rows) * (PI / 2), ((i + 1) / rows) * (PI / 2)]; const a = ((j + (i % 2) * 0.5) / N) * 2 * PI; const s = PI / N; const p = ring(t1, a); const e = 0.009; const o0 = ring(t0, a + s * (i % 2 ? 1 : 1)); const o1 = ring(t0, a - s); m.tube(p, o0, e, e, white, 4, false); m.tube(p, o1, e, e, white, 4, false); m.tube(p, ring(t1, a + 2 * s), e, e, white, 4, false); } });
  if (lit) m.lamp([gf, gl, 0.4], 1.1, 2, 0.5);
  // hélice de ADN
  const [hf, hl] = [2.42, 0.62];
  const hh = [0.9, 1.1, 1.3][level - 1];
  m.tube([hf, hl, 0], [hf, hl, 0.07], 0.2, 0.18, A.concrete('#d9d2e2', 0.2, 0.2), 18);
  const strand = (s) => (t) => [hf + cos(t * 9 + s) * 0.12, hl + sin(t * 9 + s) * 0.12, 0.07 + t * hh];
  const [p, q] = [strand(0), strand(PI)];
  const col = [m.mat('#8f5fe0', (k) => { if (lit) { k.r = ramp7('#c89aff'); k.e = 5; } }, { gloss: 0.6 }), m.mat('#ef5fa8', (k) => { if (lit) { k.r = ramp7('#ff9ad0'); k.e = 5; } }, { gloss: 0.6 })];
  const N = 22;
  [p, q].forEach((s, i) => m.group(() => { for (let k = 0; k < N; k++) m.tube(s(k / N), s((k + 1) / N), 0.022, 0.022, col[i], 6, false); }));
  for (let k = 1; k < 13; k++) { const t = k / 13; m.tube(p(t), q(t), 0.008, 0.008, m.mat(['#ffd23f', '#3fc8b0', '#f4f7f9'][k % 3]), 4, false); }
  if (level > 1) { m.box(1.18, 1.42, 1.72, 2.2, 0.38, 0.64, Q.curtain({ z0: 0.38, fh: 0.26, cell: 0.1, tint: '#b9a0f4', frame: '#ffffff', band: 0.05, share: 1 })); m.box(1.16, 1.44, 1.7, 2.22, 0.64, 0.67, white); }
  if (level > 2) { Q.helipad(f, l, zt + 0.16, 0.36, 0.14, '#6a5a8c'); } else if (!quiet) void 0;
  K.hvac(0.56, 2.0, 0, 1); K.streetLamp(2.56, 0.26, 1.0, [1, 0]);
}

// ---------------------------------------------------------------------------
// COMPONENTES: nave al fondo (f 0,3–1,8; l 0,3–2) y patio de carga en l 2–2,9, frente a la entrada.
// ---------------------------------------------------------------------------

export function renderComponents(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderComponents({ ...o, S: 2 }), S);
  const level = max(1, min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openPlant(o, { w: 3, top: [[16, 22, 26], [26, 30, 32], [16, 22, 30]][kind][level - 1], walk: 0.26 });
  const { m, A, K, Y, lot, fl, tiles, asphalt, paint, person, truck, car, carColors, seed } = c;
  fl(0.06, 2.74, 0.06, 2.94, tiles(['#bfc3d6', '#bcc4cb', '#c9cfcd'][kind], 0.3, 0.3, { vary: 0.3, k: 0.9 }));
  fl(1.95, 2.74, 1.98, 2.72, asphalt);
  c.drive();
  const zebra = paint('#f2c230'); for (const l of [1.98, 2.7]) fl(0.9, 2.74, l - 0.01, l + 0.01, zebra);
  [electronics, machining, batteries][kind](c, level);
  // parcela: franja de delante, l 0,1–1,5
  if (lot === 0) {
    for (const [f, l, i] of [[2.3, 0.34, 0], [2.3, 0.78, 1], [2.56, 0.56, 2]]) K.pallet(f, l, (z) => m.box(f - 0.12, f + 0.12, l - 0.12, l + 0.12, z, z + [0.2, 0.12, 0.16][i], m.mat(['#c79458', '#8fb4d8', '#d9b27c'][i], (q) => { q.s = fr((q.nx > 0.5 ? q.a : q.f) / 0.12) < 0.08 || fr(q.b / 0.07) < 0.1 ? -0.9 : 0; })));
    Y.drum(2.6, 0.18, '#3f7fd0'); Y.drum(2.6, 0.3, '#c8503f');
  } else if (lot === 1) {
    fl(2.02, 2.74, 0.16, 1.1, asphalt); for (const l of [0.2, 0.62, 1.04]) fl(2.06, 2.68, l - 0.01, l + 0.01, paint('#f2f4f6'));
    car(2.35, 0.41, carColors[seed % 7]); car(2.35, 0.83, carColors[(seed + 3) % 7]);
  } else if (lot === 2) {
    fl(2.04, 2.7, 0.12, 1.34, (f, l, x, y) => c.lawnAt(f, l, x, y));
    A.hedge(2.6, 2.68, 0.14, 1.32, 0.15); A.tree(2.32, 0.34, 0.95, 'blossom'); A.flowers(2.16, 2.5, 0.6, 1.0, ['#f2a93a', '#ffffff', '#f0506a'], 110); A.bush(2.3, 1.2, 0.11, '#5ca548', { bloom: '#ffffff', flowers: 10 });
  } else { Y.container(2.36, 0.62, 0, ['#5a5ec0', '#f0812c', '#2f9a7a'][kind], 'l', 0.84); Y.container(2.36, 0.56, 0.31, ['#8fb4d8', '#4f7fae', '#eef2f4'][kind], 'l', 0.66); K.skip(2.34, 1.26, '#3f7f56', 'l'); }
  c.gateF = 2.68; c.gaps = [[2.02, 2.7]];
  for (const [p, q] of [[[0.1, 0.08], [0.1, 2.92]], [[0.1, 2.92], [2.68, 2.92]], [[2.68, 2.72], [2.68, 2.92]]]) Y.yardFence(p, q);
  Y.flood(0.18, 2.8, 1.1, 0.5, -0.4); K.streetLamp(2.62, 0.08, 1.0, [0.1, 1]);
  const col = ['#5a5ec0', '#f0812c', '#2f9a7a'][kind];
  truck(2.1, 2.34, 'van', ['#eef2f7', '#f0812c', '#2f9a7a'][kind], { scale: 0.94 });
  person(1.96, 1.94, { seed: 3, shirt: col, hat: '#eef2f7', vest: true }); person(1.3, 2.3, { seed: 8, shirt: '#3b6fb5', hat: '#f6c62c' });
  if (level > 1) person(2.3, 1.6, { seed: 12, shirt: '#f6f8fa', carry: 'bag' });
  c.door = [2.0, 1.2];
  return c.finish();
}

/** Electrónica: caja índigo con pistas de circuito que se encienden, lucernarios y sala limpia. */
function electronics(c, level) {
  const { m, A, K, Q, P, Y, lit, night } = c;
  const white = m.mat('#eceefb');
  const gold = [ramp7('#b59f52'), ramp7('#6fb8c4')];
  const base = ramp7('#5256b4');
  /** Muro de placa base: pistas doradas en ángulo, nodos y chips. */
  const board = m.mat(base, (q) => {
    const g = 0.105;
    const [i, j] = [floor(q.a / g), floor(q.b / g)];
    const [x, z] = [fr(q.a / g) - 0.5, fr(q.b / g) - 0.5];
    const n = hash(i, j, 21);
    const w = max(0.06, 0.95 / (22.6 * c.S) / g);
    let on = false;
    if (hash(floor(i / 3), floor(j / 2), 22) < 0.5) { /* paño liso: las pistas van en buses */ } else if (n < 0.44) on = abs(z) < w; else if (n < 0.54) on = abs(x) < w; else if (n < 0.68) on = (x < 0 && abs(z) < w) || (z > 0 && abs(x) < w) || hypot(x, z) < 0.18; else if (n < 0.76) { if (max(abs(x), abs(z)) < 0.34) { q.r = ramp7('#23264f'); q.s = max(abs(x), abs(z)) > 0.28 ? 1 : 0; return; } on = abs(z) < w; }
    if (!on) { q.s = fr(q.a / 0.42) < 0.03 ? -0.8 : noise(q.a * 8, q.b * 8, 3) > 0.7 ? -0.25 : 0; if (c.o.wear >= 50 && noise(q.a * 5, q.b * 7, 9) > 0.66) q.s -= 0.9; return; }
    q.r = gold[n * 97 % 1 > 0.8 ? 1 : 0]; q.s = -0.3; if (lit) q.e = 4.6 + (n * 53 % 1) * 1.4; else if (night) q.t = 1.8;
  }, { gloss: 0.2 });
  const [f0, f1, l0, l1] = [0.32, 1.82, 0.3, 1.9];
  const H = level > 1 ? 0.96 : 0.72;
  m.mass(f0, f1, l0, l1, 0, H); m.box(f0, f1, l0, l1, 0, H, board); m.box(f0 - 0.012, f1 + 0.014, l0 - 0.012, l1 + 0.014, 0, 0.06, A.concrete('#9a9fb8'));
  m.box(f0 - 0.016, f1 + 0.02, l0 - 0.016, l1 + 0.02, H - 0.04, H + 0.02, white);
  // esquina de cristal con la tienda y oficinas
  m.box(f1 - 0.5, f1 + 0.07, l0 + 0.06, l0 + 0.84, 0.03, 0.6, Q.curtain({ z0: 0.03, fh: 0.57, cell: 0.13, tint: '#8fb0f0', frame: '#eceefb', band: 0.05, share: 1, hall: true })); m.box(f1 - 0.52, f1 + 0.16, l0 + 0.02, l0 + 0.88, 0.6, 0.64, white);
  Q.entrance('f', f1 + 0.07, l0 + 0.45, 0.02, 0.24, 0.36, '#eceefb');
  K.sign('f', f1 + 0.16, l0 + 0.45, 0.64, 0.66, 0.15, 'CHIPS', { bg: '#2b2e78', ink: '#7ff0c8', glow: true, d: 0.03 });
  K.roller('f', f1, 1.36, 0.36, 0.44, '#8d92d8', { z: 0.02, open: 0.4, frame: white }); if (lit) m.lamp([f1 + 0.2, 1.36, 0.5], 0.8, 1.7);
  const slots = Q.facade(m.mat('#5256b4'), { z0: 0.1, fh: 0.5, rows: 1, a0: 0.4, a1: 1.7, n: 3, W: 0.3, H: 0.12, y: 0.3, cols: 3, bars: 0, frame: '#eceefb', share: 1, drapes: false, office: true });
  m.box(0.4, 1.7, l1, l1 + 0.02, 0.3, 0.52, m.mat('#5256b4', (q) => slots.fn(q), { pane: 2 }));
  // cubierta: sierra de lucernarios (nivel 1) o sala limpia
  if (level > 1) {
    A.flatRoof(f0, f1, l0, l1, H, 0.05, board, A.membrane('#9a9fb8'), white);
    for (let i = 0; i < 3; i++) K.skylight(0.56, 1.1, 0.48 + i * 0.44, 0.78 + i * 0.44, H, 'f', 0.1);
    K.hvac(1.44, 0.72, H, 2); K.hvac(1.44, 1.42, H, 2); K.duct([[1.44, 0.98], [1.44, 1.16]], H);
  } else { P.saw(f0, f1, l0, l1, H + 0.02, 3, 0.2, A.seam('#8d92d8', 0.1), board, P.sawGlass(0.1, 0.19, '#eceefb')); }
  if (level > 2) { // sala limpia elevada
    const T = [0.42, 1.2, 0.42, 1.78]; m.mass(...T, H, H + 0.5); m.box(...T, H + 0.06, H + 0.42, Q.curtain({ z0: H + 0.06, fh: 0.36, cell: 0.12, tint: '#6f8fe8', frame: '#ffffff', band: 0.06, share: 1, hall: true })); m.box(T[0] - 0.03, T[1] + 0.05, T[2] - 0.03, T[3] + 0.05, H + 0.42, H + 0.47, white, { top: A.membrane('#b9bdd4') }); for (let i = 0; i < 3; i++) K.hvac(0.78, 0.68 + i * 0.4, H + 0.47, 1); Q.dish(1.5, 1.66, H, 0.12, 0.12);
  } else A.antenna(0.46, 1.74, H + (level > 1 ? 0 : 0.16), 0.4);
  // patio: nitrógeno, bobinas y estantería
  for (let i = 0; i < (level > 1 ? 3 : 2); i++) { const f = 0.42 + i * 0.3; m.tube([f, 2.3, 0.06], [f, 2.3, 0.84], 0.11, 0.11, m.mat('#eef0fb', (q) => { if (q.b > 0.52 && q.b < 0.6) q.r = base; }, { gloss: 0.5 }), 14); m.ball([f, 2.3, 0.84], [0.11, 0.11, 0.07], m.mat('#eef0fb', null, { gloss: 0.5 }), 8, [0, PI / 2]); for (const t of [0.8, 2.4, 4, 5.5]) m.tube([f + cos(t) * 0.09, 2.3 + sin(t) * 0.09, 0], [f + cos(t) * 0.09, 2.3 + sin(t) * 0.09, 0.1], 0.01, 0.01, A.iron, 4); }
  P.pipe([[0.42, 2.18, 0.14], [0.42, 1.96, 0.14], [0.42, 1.92, 0.5]], 0.02, '#e3c04a'); Y.reel(0.34, 2.74, 0.11, '#e3c04a', 0.13); Y.reel(0.66, 2.74, 0.09, '#5a5ec0', 0.12); Y.rack(1.02, 2.12 + 0.44, 2.86, 2);
  if (level > 1) Y.forklift(1.48, 2.6);
}

/** Mecanizado: nave de ladrillo y cristal con chimeneas de acero, y grúa pórtico amarilla sobre el patio. */
function machining(c, level) {
  const { m, A, K, Q, P, Y, lit } = c;
  const steelB = A.brick('#8fa0b2', '#d5dce2');
  const white = m.mat('#e9eef2');
  const orange = m.mat('#f0812c', null, { gloss: 0.3 });
  const [f0, f1, l0, l1] = [0.32, 1.84, 0.3, 1.92];
  const H = 0.72;
  const big = Q.facade(steelB, { z0: 0.08, fh: 0.6, rows: 1, a0: l0, a1: l1, n: 4, W: 0.26, H: 0.44, y: 0.06, cols: 4, bars: 0.5, frame: '#3f4b5a', trim: '#e9eef2', drapes: false, share: 0.95, office: true, skip: (k) => k === 2 || k === 3 });
  const side = Q.facade(steelB, { z0: 0.08, fh: 0.6, rows: 1, a0: f0, a1: f1, n: 4, W: 0.26, H: 0.44, y: 0.06, cols: 4, bars: 0.5, frame: '#3f4b5a', trim: '#e9eef2', drapes: false, share: 0.9, office: true });
  m.mass(f0, f1, l0, l1, 0, H + 0.2); m.box(f0, f1, l0, l1, 0, H, steelB, { f: big, l: side }); m.box(f0 - 0.014, f1 + 0.016, l0 - 0.014, l1 + 0.016, 0, 0.07, A.stone('#8d98a4', 0.05)); m.box(f0 - 0.014, f1 + 0.018, l0 - 0.014, l1 + 0.018, H - 0.03, H + 0.01, white);
  // dos naves de cubierta de cristal y chapa
  const mid = (l0 + l1) / 2;
  const roof = m.mat('#8fa4b6', (q) => { const g = fr(q.b / 0.46); if (g > 0.3 && g < 0.84) { const x = fr(q.a / 0.11); if (x < 0.13) { q.r = white.r; return; } if (lit) { q.r = ramp7('#f2b652'); q.e = 4; } else { q.r = ramp7('#8fc3e0'); q.t = c.night ? 1.4 : fr((q.a + q.b) * 1.6) < 0.16 ? 5.2 : 3.3; } return; } q.s = fr(q.a / 0.055) < 0.2 ? -0.8 : 0.1; }, { pane: 1, gloss: 0.2, snow: 0.8 });
  const gw = m.mat(steelB.r, (q) => { const x = (q.a - l0) % (mid - l0) - (mid - l0) / 2; const z = q.b - H; if (hypot(x, z - 0.1) < 0.085) { q.r = ramp7(lit ? '#fbdc8c' : '#8fc3e0'); if (lit) q.e = 4.8; else q.t = c.night ? 1.4 : 3.4; return; } if (hypot(x, z - 0.1) < 0.11) { q.r = white.r; return; } steelB.fn(q); });
  for (const [a, b] of [[l0, mid], [mid, l1]]) A.gable(f0, f1, a, b, H, 0.3, 'f', roof, gw, { e: 0.035, g: 0.05, edge: white, ridge: '#5b6675' });
  K.roller('f', f1, 1.46, 0.5, 0.5, '#f0812c', { z: 0.02, open: 0.7, frame: A.metal('#3f4b5a') }); if (lit) m.lamp([f1 + 0.25, 1.46, 0.4], 0.9, 2);
  m.box(f1, f1 + 0.2, 1.14, 1.78, 0.58, 0.61, orange);
  K.sign('f', f1 + 0.02, 0.72, 0.58, 0.72, 0.13, 'TORNOS', { bg: '#2f3a48', ink: '#ffb04a', glow: true, d: 0.03 });
  // chimeneas de acero y engranaje
  P.stack(0.56, 0.62, 0.72, 0.06, 'steel', { z: H + 0.16, decks: [], beacon: false, puff: { s: 0.5 } }); if (level > 1) P.stack(0.56, 1.02, 0.62, 0.05, 'steel', { z: H + 0.16, decks: [], beacon: false, smoke: false });
  const gear = (f, l, r, t, w, col) => { const q = m.mat(col, null, { gloss: 0.6 }); const N = 12; const Pts = []; for (let i = 0; i < N * 4; i++) { const a = (i / (N * 4)) * 2 * PI; const k = i % 4 < 2 ? 1 : 0.82; Pts.push([cos(a) * r * k, sin(a) * r * k]); } m.at([f, l, r + t], () => m.slab(Pts, 0, w, q, m.mat(col, (k) => { const d = hypot(k.a, k.b) / r; if (d < 0.22) { k.r = ramp7('#2f3a48'); k.s = 0; } else if (d > 0.36 && d < 0.66 && fr((Math.atan2(k.b, k.a) / (2 * PI)) * 5) > 0.22) k.s = -1.3; }, { gloss: 0.6 })), [0, 1, 0], [0, 0, 1], [1, 0, 0]); };
  m.box(1.98, 2.06, 1.56, 1.9, 0, 0.05, A.concrete('#c3c9cd')); gear(2.0, 1.73, 0.17, 0.04, 0.045, '#c3ccd5');
  // grúa pórtico
  const y = m.mat('#f2b32c', null, { gloss: 0.3 });
  const [g0, g1, hh] = [2.06, 2.84, 0.94];
  const gf = 0.74;
  for (const l of [g0, g1]) { for (const d of [-0.22, 0.22]) { m.tube([gf + d, l, 0.05], [gf + d * 0.3, l, hh], 0.022, 0.02, y, 6); m.tube([gf + d, l - 0.018, 0.035], [gf + d, l + 0.018, 0.035], 0.033, 0.033, P.dark, 8); } m.box(gf - 0.25, gf + 0.25, l - 0.02, l + 0.02, 0.05, 0.085, y); m.box(0.3, 1.5, l - 0.012, l + 0.012, 0, 0.016, A.metal('#8d99a6', 0.5)); }
  for (const d of [-0.06, 0.06]) m.box(gf + d - 0.018, gf + d + 0.018, g0 - 0.08, g1 + 0.06, hh, hh + 0.085, y); const t = 2.42; m.box(gf - 0.1, gf + 0.1, t - 0.09, t + 0.09, hh + 0.085, hh + 0.17, P.dark); for (const s of [-0.05, 0.05]) m.tube([gf, t + s, 0.5], [gf, t + s, hh], 0.0045, 0.0045, A.iron, 3); m.box(gf - 0.24, gf + 0.24, t - 0.05, t + 0.05, 0.42, 0.5, A.metal('#aeb9c4', 0.7));
  // acero en barras, planchas y virutas
  Y.pipes(0.5, 2.5, 0.6, 4, 0.032, '#9fb0bd'); Y.pipes(1.0, 2.5, 0.6, 3, 0.04, '#c9793a'); for (let i = 0; i < 4; i++) m.box(1.3 - i * 0.008, 1.56 + i * 0.006, 2.2, 2.66, i * 0.022, i * 0.022 + 0.018, A.metal(i % 2 ? '#aeb9c4' : '#8d99a6', 0.6));
  if (level > 1) { // oficina alta adosada
    const T = [1.3, 1.84, 0.3, 1.0]; m.mass(...T, H, H + 0.44); m.box(...T, H + 0.01, H + 0.44, steelB, { f: Q.curtain({ z0: H + 0.04, fh: 0.38, cell: 0.12, tint: '#8fc3e0', frame: '#e9eef2', band: 0.08, share: 0.9 }), l: Q.curtain({ z0: H + 0.04, fh: 0.38, cell: 0.12, tint: '#8fc3e0', frame: '#e9eef2', band: 0.08, share: 0.9 }) }); m.box(T[0] - 0.02, T[1] + 0.05, T[2] - 0.02, T[3] + 0.03, H + 0.44, H + 0.48, white, { top: A.membrane('#98a4b0') }); K.hvac(1.56, 0.6, H + 0.48, 1);
  }
  if (level > 2) { A.solar([1.78, 0.36, H + 0.52], [0, 0.15, 0], [-0.1, 0, 0.08], 1); Y.excavator && Y.forklift(1.62, 2.28, '#f0812c'); const T = [0.3, 1.1, 2.0, 2.0]; void T; gear(f1 + 0.03, 0.72, 0.13, H + 0.06, 0.03, '#f0812c'); Q.mast(0.42, 1.74, H + 0.02, 0.8, 0.05, '#f0812c'); }
}

/** Baterías y motores: sala blanca con franja verde, celdas gigantes, bobina de cobre y pista de pruebas. */
function batteries(c, level) {
  const { m, A, K, Q, P, Y, lit, night } = c;
  const white = m.mat('#eef3f2');
  const green = '#2f9a7a';
  const clad = Y.cladding('#e6eceb', { band: [0.5, 0.58], bandColor: green, rib: 0.1 });
  const Pn = rounded(0.32, 1.78, 0.3, 1.86, 0.2);
  const H = level > 1 ? 0.92 : 0.66;
  m.mass(0.4, 1.7, 0.38, 1.78, 0, H); m.slab(Pn, 0, H, clad, A.membrane('#aab7b4')); m.slab(K.grow(Pn, 0.012), 0, 0.06, A.concrete('#98a4a2'));
  m.slab(K.grow(Pn, 0.025), H - 0.02, H + 0.05, white, white); m.slab(K.grow(Pn, -0.05), H + 0.03, H + 0.056, A.membrane('#aab7b4'));
  // banda de ventanas de la sala de montaje
  m.slab(K.grow(Pn, 0.01), 0.18, 0.44, Q.curtain({ z0: 0.18, fh: 0.26, cell: 0.13, tint: '#8fd0c8', frame: '#eef3f2', band: 0.04, share: 0.85 }));
  if (level > 1) m.slab(K.grow(Pn, 0.01), 0.64, 0.84, Q.curtain({ z0: 0.64, fh: 0.2, cell: 0.13, tint: '#8fd0c8', frame: '#eef3f2', band: 0.04, share: 0.7 }));
  m.box(1.7, 1.94, 0.56, 1.16, 0, 0.44, Q.curtain({ z0: 0, fh: 0.44, cell: 0.13, tint: '#8fd0c8', frame: '#ffffff', band: 0.05, share: 1, hall: true })); m.box(1.68, 2.04, 0.5, 1.22, 0.44, 0.485, m.mat(green)); Q.entrance('f', 1.94, 0.86, 0.01, 0.24, 0.35, '#eef3f2'); K.sign('f', 2.04, 0.86, 0.485, 0.62, 0.14, 'VOLTIO', { bg: '#1f5f4c', ink: '#a8ffd8', glow: true, d: 0.03 });
  K.roller('f', 1.78, 1.46, 0.34, 0.42, green, { z: 0.02, open: 0.3, frame: white });
  // celdas gigantes: el nivel de carga sube con el nivel del taller
  const cells = level > 1 ? 3 : 2;
  const cell = (f, l, r, h, fill) => { m.mass(f - r, f + r, l - r, l + r, 0, h); m.tube([f, l, 0], [f, l, 0.05], r * 1.12, r * 1.1, A.concrete('#b9c2c0'), 18); m.tube([f, l, 0.05], [f, l, h], r, r, m.mat('#eef3f2', (q) => { const t = q.b / (h - 0.05); if (t < 0.08 || t > 0.93) { q.r = ramp7('#3a4a4c'); return; } const a = fr(q.a / 0.16); const row = fr(t / 0.145); if (t > 0.14 && t < 0.88 && row > 0.16 && a > 0.14) { const on = t < fill; q.r = ramp7(on ? '#3fc88a' : '#9fb0ae'); if (on && lit) { q.e = 5.2; } else if (night) q.t = 1.8; else q.s = on ? 0.3 : 0; } }, { gloss: 0.3 }), 20); m.tube([f, l, h], [f, l, h + 0.06], r * 0.42, r * 0.38, A.metal('#aeb9c4', 0.8), 12); };
  for (let i = 0; i < cells; i++) cell(0.46 + i * 0.36, 2.3, 0.15, [0.9, 1.06, 1.3][min(level - 1, 2)], [0.9, 0.62, 0.78][i]);
  P.pipe([[0.46, 2.12, 0.1], [0.46 + (cells - 1) * 0.36, 2.12, 0.1], [0.46 + (cells - 1) * 0.36, 1.88, 0.1]], 0.02, '#f2a52c');
  // bobina de cobre: el estátor de un motor como escultura
  const [f, l] = [1.5, 2.56];
  m.at([f, l, 0.27], () => { m.tube([0, -0.1, 0], [0, 0.1, 0], 0.2, 0.2, m.mat('#4a5560', (q) => { q.s = fr(q.a / 0.06) < 0.3 ? -0.9 : 0.2; }, { gloss: 0.4 }), 22, true, m.mat('#c9743a', (q) => { const d = hypot(q.a, q.b) / 0.2; if (d > 0.92) { q.r = ramp7('#4a5560'); return; } if (d < 0.3) { q.r = ramp7('#aeb9c4'); q.s = d < 0.12 ? -1.6 : 0.4; return; } const t = fr((Math.atan2(q.b, q.a) / (2 * PI)) * 12); q.s = t < 0.16 ? -2 : fr(d / 0.09) < 0.3 ? -0.7 : 0.6; }, { gloss: 0.7 })); m.tube([0, 0.1, 0], [0, 0.17, 0], 0.03, 0.03, A.metal('#c3ccd5', 0.9), 10); });
  m.box(f - 0.16, f + 0.16, l - 0.1, l + 0.1, 0, 0.1, A.concrete('#b9c2c0'));
  for (const [a, b] of [[0.3, 2.74], [0.56, 2.74], [0.82, 2.74]]) m.box(a - 0.1, a + 0.1, b - 0.08, b + 0.08, 0, 0.2, m.mat('#f2a52c', (q) => { if (q.b > 0.16) q.r = ramp7('#2f3a3c'); else if (fr(q.b / 0.05) < 0.2) q.s = -0.8; }));
  // azotea
  const z = H + 0.056;
  if (level > 2) { const T = rounded(0.5, 1.2, 0.5, 1.64, 0.16); m.mass(0.56, 1.14, 0.56, 1.58, z, z + 0.42); m.slab(T, z, z + 0.4, Q.curtain({ z0: z, fh: 0.4, cell: 0.12, tint: '#8fd0c8', frame: '#ffffff', band: 0.1, share: 0.9 })); m.slab(K.grow(T, 0.03), z + 0.4, z + 0.46, white, Q.turf); A.solar([1.66, 0.5, z], [0, 0.17, 0], [-0.13, 0, 0.1], 6); m.at([0, 0, z + 0.46], () => { K.vent(0.7, 0.8, 0, 1.2); A.bush(0.9, 1.3, 0.09, '#5ca548'); }); } else { A.solar([1.5, 0.5, z], [0, 0.17, 0], [-0.13, 0, 0.1], 6); A.solar([1.16, 0.5, z], [0, 0.17, 0], [-0.13, 0, 0.1], 6); K.hvac(0.66, 0.8, z, 2); K.vent(0.66, 1.4, z, 1.3); }
  Q.charger(2.3, 1.94);
}
