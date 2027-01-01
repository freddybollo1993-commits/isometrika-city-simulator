/**
 * RESTAURANTES CON TERRAZA (3×3)
 *   café rosa con la taza gigante en la azotea · casa de tapas de ladrillo con soportal ·
 *   bistró verde con mansarda e invernadero · restaurante blanco y azul del mar, con su cúpula
 * Nivel 1: local y cuatro mesas. Nivel 2: más casa, terraza grande y pérgola. Nivel 3: otra planta con terraza arriba.
 * Cuatro jardines alrededor. En invierno se pliegan las sombrillas y salen las estufas.
 */

import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { shrink } from './wreck-art.js';

export const BOULEVARD_LOT_DESIGNS = ['Setos', 'Macetas', 'Toneles', 'Bicicletas'];

const F = 0.62; // planta baja
const UP = 0.5;

export function renderBoulevard(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderBoulevard({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 4;
  const c = openLot(o, { w: 3, top: [[26, 28, 38], [26, 30, 42], [26, 28, 40], [24, 32, 42]][kind][level - 1] });
  c.K = createShopKit(c);
  c.fl(0, 2.74, 0, 3, c.tiles(['#dccdb4', '#c98f6c', '#cfd0bd', '#e6ddca'][kind], [0.25, 0.14, 0.2, 0.3][kind], [0.25, 0.07, 0.2, 0.15][kind], { bond: kind === 1 || kind === 3 ? 0.5 : 0, moss: 1, vary: 0.6 }));
  c.door = [1.5, 1.2];
  [cafe, tapas, bistro, seaside][kind](c);
  terrace(c, kind);
  garden(c, kind);
  return c.finish();
}

/** Café: bajo acristalado de madera oscura, paredes rosas y una taza humeante encima. */
function cafe(c) {
  const { m, A, K, level, smoke, lit } = c;
  const wall = A.stucco('#f4a6c6');
  const cocoa = A.wood('#6b4030');
  const cream = m.mat('#f8ead6');
  const pink = ['#db5a92', '#fff2e2'];
  const B = K.chamfer(0.24, 1.3, 0.26, 1.84, 0.34);
  const H = F + 0.06;
  m.mass(0.24, 1.3, 0.26, 1.84, 0, H);
  m.slab(B, 0, 0.07, A.stone('#a89a8c', 0.05));
  m.slab(B, 0.07, F, wall);
  m.slab(K.grow(B, 0.02), F - 0.1, F, cocoa);
  K.shopfront('f', 1.3, 0.56, 0.12, 0.5, 0.37, { goods: 'cafe', frame: cocoa, sill: cream, transom: 0.74 });
  K.shopfront('f', 1.3, 1.18, 0.12, 0.5, 0.37, { goods: 'cakes', frame: cocoa, sill: cream, transom: 0.74 });
  K.shopfront('l', 1.84, 0.61, 0.12, 0.62, 0.37, { goods: 'cafe', frame: cocoa, sill: cream, cols: 3, transom: 0.74 });
  K.facing(1.13, 1.67, Math.PI / 4, () => {
    A.door('l', 0, 0, 0.07, 0.24, 0.42, { color: '#6b4030', glass: true, frame: cream, fan: true, lamp: false });
    m.box(-0.2, 0.2, 0, 0.14, 0, 0.035, A.stone('#a89a8c', 0.05));
    A.awning(-0.21, 0.21, F - 0.01, 0.2, pink, 0.1);
  });
  for (const a of [0.56, 1.18]) m.onWall('f', 1.3, () => A.awning(a - 0.28, a + 0.28, F - 0.06, 0.24, pink, 0.11));
  m.onWall('l', 1.84, () => A.awning(0.27, 0.95, F - 0.06, 0.18, pink, 0.1));
  K.cornice(B, H, cream, 0.9);
  const cup = (f, l, z, k) => { // taza sobre su plato
    const white = m.mat('#fff8ee', null, { gloss: 0.7 });
    m.tube([f, l, z], [f, l, z + 0.06 * k], 0.07 * k, 0.07 * k, cocoa, 10);
    m.tube([f, l, z + 0.06 * k], [f, l, z + 0.09 * k], 0.16 * k, 0.23 * k, white, 18);
    m.tube([f, l, z + 0.09 * k], [f, l, z + 0.16 * k], 0.07 * k, 0.15 * k, white, 18, false);
    const band = m.mat('#fff8ee', (q) => { if (q.b > 0.05 * k && q.b < 0.1 * k) q.r = m.mat('#db5a92').r; }, { gloss: 0.7 });
    m.tube([f, l, z + 0.16 * k], [f, l, z + 0.34 * k], 0.15 * k, 0.175 * k, band, 18, true, m.mat('#7a4a2c', (q) => { const d = Math.hypot(q.a, q.b) / k; if (d > 0.155) { q.r = white.r; return; } q.s = d < 0.05 ? 1.9 : Math.abs(d - 0.095) < 0.014 ? 1.2 : 0; }));
    m.path([[f, l + 0.15 * k, z + 0.29 * k], [f, l + 0.25 * k, z + 0.28 * k], [f, l + 0.25 * k, z + 0.2 * k], [f, l + 0.14 * k, z + 0.19 * k]], 0.022 * k, white, 7);
    smoke(f, l, z + 0.42 * k);
    if (lit) m.lamp([f + 0.2, l + 0.2, z + 0.3 * k], 0.7, 1.6);
  };
  if (level < 3) {
    K.roofOn(B, H, 0.1, wall, A.membrane('#a9a097'), cream);
    K.sign('f', 1.3, 0.87, H + 0.0, 0.56, 0.16, 'CAFE', { bg: '#6b4030', rim: '#f6d27a', ink: '#fff2e2', glow: true });
    cup(0.95, 1.46, H, level > 1 ? 1.2 : 1);
    K.hvac(0.5, 0.52, H, 2);
    K.skylight(0.72, 1.0, 0.72, 1.1, H);
    if (level > 1) { K.hut(0.3, 0.58, 0.9, 1.2, H, 0.34, wall, cocoa); K.vent(0.5, 1.5, H); }
  } else { // segunda planta retranqueada, con terraza y pérgola
    const Z = H + 0.02;
    K.roofOn(B, H, 0.02, wall, A.deck ? A.wood('#b98a5c') : cream, cream);
    A.block(0.24, 0.8, 0.26, 1.84, Z, Z + UP, wall, { base: cocoa, baseH: 0.05, corners: cream });
    K.shopfront('f', 0.8, 1.42, Z + 0.06, 0.6, 0.34, { goods: 'cafe', frame: cocoa, cols: 3 });
    A.door('f', 0.8, 0.96, Z, 0.17, 0.38, { color: '#6b4030', glass: true, frame: cream, lamp: false });
    A.win('f', 0.8, 0.52, Z + 0.15, 0.2, 0.25, { frame: cocoa, sill: cream, lintel: cream, flowers: ['#ffffff', '#f6c62c'] });
    A.win('l', 1.84, 0.52, Z + 0.15, 0.2, 0.25, { frame: cocoa, sill: cream, lintel: cream, flowers: ['#ffffff', '#f6c62c'] });
    K.cornice([[0.24, 0.26], [0.8, 0.26], [0.8, 1.84], [0.24, 1.84]], Z + UP, cream, 0.8);
    A.flatRoof(0.24, 0.8, 0.26, 1.84, Z + UP, 0.08, wall, A.membrane('#a9a097'), cream);
    for (const [p, q] of [[[1.28, 0.28], [1.28, 1.49]], [[1.28, 1.49], [0.95, 1.82]], [[0.95, 1.82], [0.8, 1.82]]]) A.rail(p, q, Z, 0.16, 'iron');
    K.pergola(0.84, 1.24, 0.3, 1.0, Z, Z + 0.42, A.wood('#a8713f'), { vine: 2, bloom: '#ffffff', bulbs: true });
    K.diner(1.05, 0.48, { z: Z, r: 0.06, d: 0.13, who: ['#3f7fd0'] });
    K.diner(1.05, 1.32, { z: Z, r: 0.06, d: 0.13, axis: 'f' });
    K.sign('f', 1.3, 0.87, H - 0.02, 0.56, 0.16, 'CAFE', { bg: '#6b4030', rim: '#f6d27a', ink: '#fff2e2', glow: true });
    cup(0.52, 1.4, Z + UP, 1.25);
    K.hvac(0.5, 0.5, Z + UP, 2);
  }
  c.door = [1.4, 1.9];
}

/** Tapas: casa de ladrillo con soportal de arcos, tejado de teja y toneles. */
function tapas(c) {
  const { m, A, K, level, lit, smoke } = c;
  const wall = A.brick('#b0503a');
  const stone = m.mat('#e2d2b0');
  const oak = A.wood('#5d3826');
  const top = A.pantiles('#c8683e');
  const [f0, f1, l0, l1] = [0.22, 1.1, 0.26, 1.86];
  const n = level > 2 ? 2 : 1;
  const H = F + (n - 1) * UP;
  A.block(f0, f1, l0, l1, 0, H, wall, { base: A.stone('#cdb994', 0.06), baseH: 0.1, quoins: stone, band: n > 1 ? [F + 0.02] : [] });
  // fondo del soportal
  K.shopfront('f', f1, 0.56, 0.14, 0.34, 0.3, { goods: 'cafe', frame: oak });
  A.door('f', f1, 1.06, 0.05, 0.22, 0.42, { color: '#5d3826', glass: true, frame: stone, lamp: false });
  K.shopfront('f', f1, 1.56, 0.14, 0.34, 0.3, { goods: 'bread', frame: oak });
  // soportal
  const p1 = 1.4;
  m.box(f1, p1 + 0.03, l0 - 0.02, l1 + 0.02, 0, 0.04, A.stone('#cdb994', 0.08));
  m.mass(f1, p1, l0, l1, F - 0.16, F - 0.04);
  K.arcade('f', p1, l0, l1, 0.04, F - 0.04, 3, wall, { w: 0.4, trim: stone, depth: 0.08 });
  K.arcade('l', l1, f1, p1, 0.04, F - 0.04, 1, wall, { w: 0.2, trim: stone, depth: 0.08 });
  A.shed(f1, p1 + 0.08, l0 - 0.05, l1 + 0.05, F + 0.09, 0.12, 'f', top, { edge: oak });
  for (const l of [0.53, 1.06, 1.6]) { const z = F - 0.2; m.tube([p1 - 0.12, l, z + 0.1], [p1 - 0.12, l, z + 0.05], 0.004, 0.004, A.iron, 3); m.box(p1 - 0.14, p1 - 0.1, l - 0.02, l + 0.02, z, z + 0.05, m.mat(lit ? K.GLOW : '#f6e2b0', (q) => { if (lit) q.e = 6; })); if (lit) m.lamp([p1 - 0.05, l, z], 0.7, 1.8); }
  // costado
  A.win('l', l1, 0.44, 0.2, 0.17, 0.28, { frame: oak, lintel: stone, sill: stone, arch: true, flowers: ['#e5462f', '#ffffff'] });
  A.win('l', l1, 0.82, 0.2, 0.17, 0.28, { frame: oak, lintel: stone, sill: stone, arch: true, flowers: ['#e5462f', '#ffd23f'] });
  if (n > 1) {
    const z = F + 0.14;
    for (const l of [0.5, 1.06, 1.62]) A.win('f', f1, l, z, 0.17, 0.3, { frame: oak, lintel: stone, sill: stone, shutters: '#3f6f4a' });
    for (const f of [0.44, 0.82]) A.win('l', l1, f, z + 0.02, 0.16, 0.28, { frame: oak, lintel: stone, sill: stone, shutters: '#3f6f4a' });
    // balcón corrido
    m.box(f1, f1 + 0.13, 0.86, 1.26, z - 0.05, z - 0.02, stone);
    for (const [p, q] of [[[f1 + 0.12, 0.87], [f1 + 0.12, 1.25]], [[f1, 1.25], [f1 + 0.12, 1.25]]]) A.rail(p, q, z - 0.02, 0.15, 'iron');
  }
  A.gable(f0, f1, l0, l1, H, 0.36, 'l', top, wall, { ridge: '#d9805a', edge: oak, e: 0.07, g: 0.06 });
  m.onWall('l', l1, () => { const g = m.mat('#4a2c20', null, { snow: 0 }); m.tube([0.66, 0, H + 0.13], [0.66, 0.012, H + 0.13], 0.065, 0.065, stone, 14); m.tube([0.66, 0.012, H + 0.13], [0.66, 0.016, H + 0.13], 0.046, 0.046, lit ? m.mat(K.GLOW, (q) => { q.e = 5; }) : g, 14); });
  A.chimney(0.44, 0.52, H + 0.1, H + 0.56, 0.12, 0.16, wall, stone, 2);
  if (level > 1) {
    A.dormer('f', 0.96, 0.62, H + 0.03, 0.22, 0.2, 0.3, top, wall, { ridge: '#d9805a', edge: oak, win: { frame: oak } });
    A.dormer('f', 0.96, 1.5, H + 0.03, 0.22, 0.2, 0.3, top, wall, { ridge: '#d9805a', edge: oak, win: { frame: oak } });
  }
  if (level > 2) { // mirador en la cumbrera
    const z = H + 0.28;
    m.box(0.5, 0.82, 0.9, 1.22, z, z + 0.14, wall);
    for (const [f, l] of [[0.52, 0.92], [0.52, 1.2], [0.8, 0.92], [0.8, 1.2]]) m.box(f - 0.018, f + 0.018, l - 0.018, l + 0.018, z + 0.14, z + 0.38, stone);
    m.ball([0.66, 1.06, z + 0.28], [0.045, 0.045, 0.05], m.mat('#e0b040', null, { gloss: 0.9 }), 8);
    A.hip(0.5, 0.82, 0.9, 1.22, z + 0.37, 0.16, top, { ridge: '#d9805a', edge: oak, e: 0.05, gutter: false });
  }
  // rótulo sobre el soportal
  K.sign('f', p1 - 0.05, 1.06, F + 0.03, 0.66, 0.17, 'TAPAS', { bg: '#3d2018', rim: '#e6b566', ink: '#ffe2a0', glow: true, d: 0.03 });
  K.barrel(1.56, 0.3, 0, 1.15); K.barrel(1.56, 1.84, 0, 1.15);
  K.stool(1.68, 0.38, 0, '#5d3826'); K.stool(1.68, 1.74, 0, '#5d3826');
  c.door = [1.56, 1.06];
}

/** Bistró: bajo de madera verde, mansarda de zinc y un jardín de invierno de hierro. */
function bistro(c) {
  const { m, A, K, level, lit } = c;
  const cream = A.stucco('#ece2c8');
  const green = m.mat('#2f6b4a', (q) => { const g = (q.a / 0.14) % 1; q.s = q.b < 0.14 && q.b > 0.06 && g > 0.14 && g < 0.86 ? -0.5 : 0; });
  const gold = '#f0cf7a';
  const stone = m.mat('#d8ccb0');
  const zinc = A.seam('#6f8394', 0.085);
  const [f0, f1, l0, l1] = [0.24, 1.24, 0.26, 1.5];
  const n = level > 2 ? 2 : 1;
  A.block(f0, f1, l0, l1, 0, F, green);
  m.box(f0 - 0.01, f1 + 0.01, l0 - 0.01, l1 + 0.01, 0, 0.05, stone);
  if (n > 1) { A.block(f0, f1, l0, l1, F, F + UP, cream, { quoins: stone }); }
  const H = F + (n - 1) * UP + 0.02;
  K.shopfront('f', f1, 0.52, 0.16, 0.36, 0.32, { goods: 'cafe', frame: green, sill: stone, transom: 0.72 });
  K.shopfront('f', f1, 1.24, 0.16, 0.36, 0.32, { goods: 'cafe', frame: green, sill: stone, transom: 0.72 });
  A.door('f', f1, 0.88, 0.05, 0.2, 0.42, { color: '#2f6b4a', glass: true, frame: green, fan: true, lamp: false });
  m.onWall('f', f1, () => { A.awning(0.3, 0.74, F - 0.11, 0.22, ['#2f6b4a', '#f6efdc'], 0.1); A.awning(1.02, 1.46, F - 0.11, 0.22, ['#2f6b4a', '#f6efdc'], 0.1); });
  K.sign('f', f1, 0.88, F - 0.105, 0.56, 0.12, 'FONDA', { bg: '#234f37', rim: gold, ink: '#ffeeb8', glow: true, d: 0.05 });
  const P4 = [[f0, l0], [f1, l0], [f1, l1], [f0, l1]];
  K.cornice(P4, F + 0.03, stone, 0.8);
  if (n > 1) {
    for (const l of [0.48, 0.88, 1.28]) { A.win('f', f1, l, F + 0.1, 0.16, 0.34, { frame: A.white, lintel: stone, sill: stone, shutters: '#2f6b4a' }); m.onWall('f', f1, () => { m.box(l - 0.11, l + 0.11, 0, 0.06, F + 0.065, F + 0.08, stone); }); A.rail([f1 + 0.055, l - 0.1], [f1 + 0.055, l + 0.1], F + 0.08, 0.11, 'iron'); }
    A.win('l', l1, 0.44, F + 0.14, 0.15, 0.28, { frame: A.white, lintel: stone, sill: stone, shutters: '#2f6b4a' });
    A.win('l', l1, 1.0, F + 0.14, 0.15, 0.28, { frame: A.white, lintel: stone, sill: stone, shutters: '#2f6b4a' });
    K.cornice(P4, H + 0.01, stone, 0.8);
  }
  // mansarda con buhardillas redondas
  const mh = level > 1 ? 0.44 : 0.34;
  K.mansard(f0, f1, l0, l1, H + 0.02, mh, 0.13, zinc, stone, A.membrane('#8b98a4'));
  const eye = (side, w, a) => { const z = H + 0.06; const bw = 0.2; if (side === 'f') { m.box(w - 0.14, w, a - bw / 2, a + bw / 2, z, z + 0.24, A.white); } else m.box(a - bw / 2, a + bw / 2, w - 0.14, w, z, z + 0.24, A.white); A.win(side, w, a, z + 0.03, 0.12, 0.2, { arch: true, trim: 0.012, sill: false, spill: false }); m.onWall(side, w, () => { m.tube([a, -0.14, z + 0.24], [a, 0.012, z + 0.24], 0.11, 0.11, zinc, 12); }); };
  for (const l of [0.48, 0.88, 1.28]) eye('f', f1, l);
  for (const f of [0.5, 0.94]) eye('l', l1, f);
  A.chimney(0.42, 0.42, H + 0.2, H + mh + 0.26, 0.11, 0.2, A.brick('#b0604a'), stone, 3);
  if (level > 1) { K.hvac(0.72, 1.14, H + mh + 0.02, 1); K.vent(0.56, 0.8, H + mh + 0.02); }
  if (level > 2) { for (const [p, q] of [[[1.08, 0.42], [1.08, 1.34]], [[0.4, 1.34], [1.08, 1.34]]]) A.rail(p, q, H + mh + 0.02, 0.1, 'iron'); }
  // jardín de invierno al costado
  const iron = m.mat('#2f6b4a', null, { gloss: 0.3 });
  const g1 = level > 1 ? 1.16 : 0.98;
  const [a, b] = [0.34, l1];
  const e = b + (level > 1 ? 0.62 : 0.48);
  const ze = 0.4;
  m.mass(a, g1, b, e, 0, 0.4);
  m.box(a, g1, b, e, 0, 0.05, stone, { top: m.mat('#cdbf9f', (q) => { q.s = (Math.floor(q.a / 0.09) + Math.floor(q.b / 0.09)) % 2 ? -0.9 : 0.5; }) });
  m.box(a, g1, e - 0.03, e, 0.05, 0.13, green); m.box(g1 - 0.03, g1, b, e, 0.05, 0.13, green);
  A.pot(0.5, b + 0.14, 1.2, '#e9e4d6', null, 0.05); A.leaves([0.52, e - 0.16, 0.32], [0.12, 0.12, 0.15], '#5caa4e', { n: 80, leaf: 0.034, evergreen: true });
  K.diner(0.8, (b + e) / 2, { z: 0.05, r: 0.07, d: 0.15, who: ['#c2447c'] });
  const gm = K.vault(a, g1, b, e, ze, 0.24, 'f', iron, { bay: 0.2, tint: 0.2 });
  K.glassWall('l', e, a, g1, 0.13, ze, iron, gm, 4, 1);
  K.glassWall('f', g1, b, e, 0.13, ze, iron, gm, 3, 1);
  if (lit) m.lamp([0.8, (b + e) / 2, 0.35], 1, 1.8);
  c.door = [1.42, 0.88];
}

/** Mar: cubos encalados en escalón, cúpula azul, buganvilla y velas de sombra. */
function seaside(c) {
  const { m, A, K, level, lit } = c;
  const lime = A.stucco('#f6f4ee');
  const blue = m.mat('#2f6fd0', null, { gloss: 0.4 });
  const azul = A.wood('#2f6fc4');
  const top = m.mat('#e9e4d8', (q) => { q.s = (q.a / 0.2) % 1 < 0.05 || (q.b / 0.2) % 1 < 0.05 ? -0.5 : 0.2; });
  const [f0, f1, l0, l1] = [0.24, 1.26, 0.26, 1.84];
  const H = F;
  A.block(f0, f1, l0, l1, 0, H, lime);
  m.box(f0, f1 + 0.012, l0, l1 + 0.012, 0, 0.1, m.mat('#3f7fd6'));
  K.shopfront('f', f1, 0.52, 0.15, 0.38, 0.32, { goods: 'fish', frame: azul, sill: azul });
  A.door('f', f1, 0.98, 0.02, 0.22, 0.44, { color: '#2f6fc4', frame: lime, glass: true, fan: true, lamp: false });
  K.shopfront('f', f1, 1.46, 0.15, 0.42, 0.32, { goods: 'cafe', frame: azul, sill: azul });
  A.win('l', l1, 0.48, 0.18, 0.18, 0.28, { frame: azul, shutters: '#2f6fc4', sill: azul, flowers: ['#e0407a', '#ff8ac0'] });
  A.win('l', l1, 0.94, 0.18, 0.18, 0.28, { frame: azul, shutters: '#2f6fc4', sill: azul, flowers: ['#e0407a', '#ff8ac0'] });
  A.flatRoof(f0, f1, l0, l1, H, 0.11, lime, top, lime, 0.05);
  K.sign('f', f1, 0.98, H - 0.01, 0.42, 0.15, 'MAR', { bg: '#1f4f9a', rim: '#ffffff', ink: '#ffffff', glow: true });
  const dome = (f, l, z, r) => {
    m.tube([f, l, z], [f, l, z + r * 0.5], r * 1.08, r * 1.08, lime, 20);
    for (let i = 0; i < 5; i++) { const t = -0.5 + i * 0.55; const q = [f + Math.cos(t) * r * 1.085, l + Math.sin(t) * r * 1.085]; K.facing(q[0], q[1], t, () => A.win('l', 0, 0, z + r * 0.1, r * 0.2, r * 0.3, { arch: true, trim: 0.008, sill: false, spill: false, cols: 1, rows: 1, frame: azul })); }
    m.tube([f, l, z + r * 0.5], [f, l, z + r * 0.58], r * 1.14, r * 1.14, lime, 20);
    m.ball([f, l, z + r * 0.56], [r * 1.02, r * 1.02, r], blue, 20, [0, 1.57]);
    m.tube([f, l, z + r * 1.52], [f, l, z + r * 1.72], r * 0.13, r * 0.1, lime, 8); m.ball([f, l, z + r * 1.78], r * 0.11, blue, 6);
  };
  const Z = H + 0.01;
  if (level === 1) { dome(0.66, 0.74, Z, 0.25); K.tank(0.5, 1.5, Z, 0.09, 0.13, '#e9e4d8'); } else {
    // segundo cubo, y en el nivel 3 un tercero con la cúpula
    const [a1, b1] = [0.84, 1.1];
    A.block(f0, a1, l0, b1, Z, Z + 0.46, lime);
    A.win('f', a1, 0.48, Z + 0.1, 0.16, 0.26, { frame: azul, shutters: '#2f6fc4', sill: azul });
    A.door('f', a1, 0.88, Z, 0.17, 0.36, { color: '#2f6fc4', frame: lime, glass: true, lamp: false });
    A.win('l', b1, 0.52, Z + 0.1, 0.16, 0.26, { frame: azul, arch: true, sill: azul });
    A.flatRoof(f0, a1, l0, b1, Z + 0.46, 0.08, lime, top, lime, 0.045);
    if (level > 2) {
      const z = Z + 0.47;
      A.block(f0, 0.74, l0, 0.82, z, z + 0.3, lime); A.win('f', 0.74, 0.54, z + 0.06, 0.13, 0.19, { frame: azul, arch: true, sill: azul }); A.win('l', 0.82, 0.5, z + 0.06, 0.13, 0.19, { frame: azul, arch: true, sill: azul });
      dome(0.49, 0.54, z + 0.3, 0.22);
    } else dome(0.54, 0.66, Z + 0.46, 0.25);
    // terraza de arriba con vela de sombra
    K.diner(1.06, 1.4, { z: Z, r: 0.065, d: 0.14, wood: '#3f7fd6', chair: '#3f7fd6', who: ['#f2a93a'] });
    K.diner(0.56, 1.5, { z: Z, r: 0.065, d: 0.14, axis: 'f', wood: '#3f7fd6', chair: '#3f7fd6' });
    for (const [f, l, h] of [[1.2, 1.78, 0.46], [0.3, 1.78, 0.62], [1.2, 1.16, 0.6]]) m.tube([f, l, Z], [f, l, Z + h], 0.011, 0.011, azul, 6);
    const sail = m.mat('#f6f0e0', (q) => { q.s = (q.f * 4 + q.l * 4) % 1 < 0.08 ? -0.5 : 0.1; });
    m.poly([[1.2, 1.78, Z + 0.45], [0.3, 1.78, Z + 0.61], [0.62, 1.1, Z + 0.46], [1.2, 1.16, Z + 0.59]], sail, null, [0, 0, 1]);
    A.pot(1.16, 1.76, 0.9, '#3f7fd6', '#e0407a', Z);
  }
  // escalera encalada al costado y buganvilla
  const k = 7;
  if (level > 1) for (let i = 0; i < k; i++) m.box(1.26 - (i + 1) * 0.11, 1.26 - i * 0.11, l1, l1 + 0.17, 0, ((i + 1) * H) / k, lime, { top: m.mat('#9fc2ee') });
  A.ivy('f', f1, l0, 0.34, 0.1, H + 0.06, 1.6, '#e0407a');
  A.leaves([f1 + 0.02, 0.48, H + 0.06], [0.06, 0.2, 0.08], '#4f9a4c', { n: 80, leaf: 0.024, bloom: '#e0407a', flowers: 60, keep: Math.max(0.5, A.cover(0.3)) });
  if (lit) m.lamp([0.9, 1.5, Z + 0.35], 0.8, 1.6);
  c.door = [1.42, 0.98];
}

/** Terraza delante del local: mesas puestas con sombrilla y guirnaldas de luces. */
function terrace(c, kind) {
  const { m, A, K, level, look, fl, tiles, person } = c;
  const sun = [['#db5a92', '#fff2e2'], ['#c8372d', '#f6e2b0'], ['#2f6b4a', '#f6efdc'], ['#3f7fd6', '#ffffff']][kind];
  const wood = ['#8a5a3c', '#7a4c2e', '#3f6f52', '#3f7fd6'][kind];
  const winter = look.snow > 0.4;
  const shirts = ['#3f7fd0', '#e8a22c', '#c2447c', '#3f9a63', '#7c5cc4', '#d9542c'];
  const at = [[1.86, 0.5], [2.3, 1.02], [1.86, 2.5], [2.36, 2.3], [2.36, 0.36], [1.86, 1.56], [2.36, 1.66]].slice(0, [4, 6, 7][level - 1]);
  if (level > 1) fl(1.62, 2.62, 0.16, 2.84, tiles(['#c99a72', '#a8704a', '#b98f62', '#d8c49c'][kind], 0.5, 0.075, { bond: 0.37, vary: 0.8 }));
  at.forEach(([f, l], i) => K.diner(f, l, { axis: i % 2 ? 'f' : 'l', wood, chair: wood, who: i % 3 === 2 ? [shirts[i % 6]] : [shirts[i % 6], shirts[(i + 2) % 6]], seed: i * 5 + kind, parasol: i % 3 === 1 && level > 1 ? null : sun }));
  if (winter) for (const [f, l] of [[2.06, 0.76], [2.1, 2.72], [2.1, 1.3]]) K.heater(f, l);
  if (level > 1) {
    const P = [[1.62, 0.14], [2.64, 0.14], [2.64, 1.5], [2.64, 2.86], [1.62, 2.86]];
    for (const [f, l] of P) { m.tube([f, l, 0], [f, l, 0.05], 0.03, 0.02, A.iron, 7); m.tube([f, l, 0.05], [f, l, 0.68], 0.01, 0.009, A.iron, 5); }
    for (let i = 0; i + 1 < P.length; i++) K.bulbs([...P[i], 0.67], [...P[i + 1], 0.67], 0.1);
  } else K.streetLamp(2.66, 2.9, 1, [-0.4, -1]);
  K.easel(1.64, c.door[1] + 0.26, 0.2);
  person(1.66, c.door[1] - 0.3, { seed: 14 + kind, shirt: '#f4f1e6', apron: ['#db5a92', '#3d2018', '#2f6b4a', '#1f4f9a'][kind], tray: true });
  person(2.84, 1.9, { seed: 9 + kind, shirt: '#3f6fae', carry: 'bag' });
}

/** Jardín del costado y remate de la acera, según la parcela. */
function garden(c, kind) {
  const { m, A, K, lot, level, fl, gravel, look, tiles } = c;
  const L = kind === 2 ? 2.34 : 2.1; // lo que deja libre el local
  const tree = ['blossom', 'olive', 'round', 'olive'][kind];
  const brick = ['#c99a8c', '#a8503a', '#8f9a86', '#f0ece2'][kind];
  const box = A.brick(brick);
  const cap = m.mat('#e2d8c4');
  const tub = (f, l, k) => { A.lowWall(f - 0.13, f + 0.13, l - 0.13, l + 0.13, 0.09, box, cap); A.tree(f, l, k, tree); };
  const edge = (fn) => { fn(2.66, 0.36, 0.9); fn(2.66, 2.1, 2.7); };
  fl(0.16, 1.5, L - 0.06, 2.9, lot === 0 ? (f, l, x, y) => gravel(f, l, x, y) : tiles('#c9bfae', 0.16, 0.16, { moss: 1 }));
  if (lot === 0) {
    tub(0.44, 2.66, 1.05);
    A.hedge(0.2, 1.46, 2.84, 2.94, 0.2); A.hedge(0.2, 0.3, L, 2.84, 0.2);
    A.bench(0.96, 2.62, 'l');
    edge((f, a, b) => A.hedge(f, f + 0.07, a, b, 0.14));
    A.flowers(0.7, 1.3, 2.74, 2.82, ['#f0506a', '#ffd23f', '#ffffff'], 90);
  } else if (lot === 1) {
    tub(0.5, 2.6, 0.95);
    for (const [f, l, k, b] of [[0.9, 2.8, 1.4, '#f0506a'], [1.14, 2.82, 1.1, '#ffd23f'], [1.36, 2.8, 1.5, null], [1.02, 2.58, 0.9, '#c084fc'], [0.26, 2.3, 1.2, '#ffffff']]) A.pot(f, l, k, kind === 3 ? '#3f7fd6' : '#bf5f38', b);
    edge((f, a, b) => { for (let l = a; l <= b; l += 0.18) A.pot(f, l, 0.95, ['#e9e4d6', '#bf5f38', '#5d3826', '#3f7fd6'][kind], ['#f0506a', '#ffffff', '#ffd23f'][Math.round(l * 9) % 3]); });
  } else if (lot === 2) {
    tub(0.42, 2.7, 0.9);
    for (const [f, l, z] of [[0.82, 2.78, 0], [0.96, 2.78, 0], [1.1, 2.78, 0], [0.89, 2.78, 0.15], [1.03, 2.78, 0.15]]) K.barrel(f, l, z, 1.05);
    K.barrel(0.84, 2.42, 0, 1.2); K.stool(0.84, 2.58, 0, '#5d3826'); K.stool(0.84, 2.26, 0, '#5d3826');
    K.chest(1.3, 2.76, 0, 'bread', 0.14); K.chest(1.3, 2.6, 0, 'greens', 0.14);
    edge((f, a, b) => K.planter(f, f + 0.08, a, b, 0.09, A.wood('#8a5a34'), { bloom: '#ffd23f' }));
  } else {
    tub(0.44, 2.66, 1);
    const paints = ['#d9362c', '#2f6fd0', '#f2a93a', '#3f9a63', '#e9e4d6'];
    for (let i = 0; i < 5; i++) { const f = 0.78 + i * 0.16; A.bike(f, 2.66, 0.12, paints[i]); m.path([[f - 0.07, 2.58, 0], [f - 0.07, 2.58, 0.13], [f - 0.07, 2.74, 0.13], [f - 0.07, 2.74, 0]], 0.007, A.metal('#9aa6b2'), 5); }
    edge((f, a, b) => K.planter(f, f + 0.08, a, b, 0.07, m.mat('#8f9aa6'), { color: '#6fa04c' }));
  }
  if (level > 1 && kind !== 2 && kind !== 3) { // pérgola con parra junto al local
    K.pergola(0.62, 1.44, L - 0.1, L + 0.34, 0, 0.5, A.wood(kind ? '#7a4c2e' : '#a8713f'), { vine: 2, bloom: kind ? null : '#f6c9dc', leaf: kind ? '#6f9a3f' : '#5d9a48', bulbs: true });
    if (lot !== 2) K.diner(1.06, L + 0.12, { r: 0.07, d: 0.15, axis: 'f', who: ['#3f9a63', '#e0577f'], seed: 31 });
  }
}
