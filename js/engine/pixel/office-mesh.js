/**
 * TORRES DE OFICINAS (4×4)
 *   CIELO: cristal con aletas blancas y esquina facetada · PIEDRA: rascacielos de piedra y bronce, escalonado ·
 *   ECO: bandejas de madera con jardines en cada planta
 * Nivel 1, siete plantas sobre el vestíbulo; nivel 2, retranqueo con jardín; nivel 3, tres tramos y aguja.
 * Delante, plaza con cuatro diseños; al costado, la rampa al aparcamiento (parking-plan.js).
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { hex, shade } from './pixel-canvas.js';
import { shrink } from './wreck-art.js';

export const OFFICE_LOT_DESIGNS = ['Plaza con escultura', 'Estanque', 'Jardín', 'Aparcamiento'];

const FH = 0.32; // altura de una planta
const ZP = 0.66; // vestíbulo
const fr = (v) => v - Math.floor(v);

export function renderOffice(o) {
  const S = o.S || 1;
  if (S < 2) return shrink(renderOffice({ ...o, S: 2 }), S);
  const level = Math.max(1, Math.min(3, o.level || 1));
  const kind = (o.kind || 0) % 3;
  const c = openLot(o, { w: 4, top: [[64, 80, 120], [58, 78, 123], [60, 86, 108]][kind][level - 1] });
  const K = (c.K = createShopKit(c));
  const { fl, tiles, asphalt, paint, snowAt } = c;
  // plaza, carril de acceso y rampa que baja al aparcamiento
  fl(0, 3.36, 0, 4, tiles(['#cfd3da', '#c9c2b6', '#cfc8b6'][kind], [0.33, 0.25, 0.4][kind], [0.33, 0.5, 0.1][kind], { bond: kind ? 0.5 : 0, moss: 1, vary: 0.5 }));
  fl(3.36, 3.74, 0.05, 3.95, asphalt);
  c.drive();
  for (const l of [0.5, 1.2, 1.9, 2.6]) fl(3.54, 3.56, l, l + 0.3, paint('#f2f4f6'));
  fl(1.5, 3.36, 3.05, 3.65, (f, l, x, y) => {
    const t = (3.36 - f) / 1.86;
    if (snowAt(x, y, 0.5 * (1 - t))) return hex('#f4f8fc');
    const k = Math.abs(l - 3.35) < 0.014 && fr(f * 3) < 0.5 && t < 0.8 ? hex('#f2c230') : hex('#626c7c');
    return shade(k, 1 - t * 0.62 - (l < 3.05 + t * 0.2 ? 0.18 : 0));
  });
  garage(c, kind);
  [glassTower, decoTower, gardenTower][kind](c);
  plaza(c, kind);
  c.door = [2.6, 1.6];
  return c.finish();
}

/** Boca del garaje, con su cartel, la barrera y la cubierta ajardinada. */
function garage({ m, A, o, lit, free }, kind) {
  const wall = [A.concrete('#b9c0c9'), A.stone('#5f646e', 0.07), A.concrete('#cfcabb')][kind];
  for (const l of [3.0, 3.65]) m.box(1.4, 3.3, l, l + 0.05, 0, 0.12, wall, { top: m.mat('#d9dee4') });
  if (kind === 0) { // marquesina de cristal y acero
    const steel = A.metal('#dfe6ec', 0.4);
    const gm = m.mat('#a9d8ea', null, { snow: 0.4, noShadow: 1, glass: (q, dark) => (lit ? [[255, 220, 140], 0.4] : dark ? [[80, 108, 156], 0.45] : fr((q.f + q.l) * 2.4) < 0.24 ? [[246, 252, 255], 0.75] : [[150, 206, 230], 0.55]) });
    for (const f of [0.95, 1.2, 1.48]) m.box(f, f + 0.02, 3.0, 3.7, 0.42, 0.46, steel);
    for (const l of [3.0, 3.34, 3.68]) m.box(0.95, 1.56, l, l + 0.02, 0.44, 0.48, steel);
    m.poly([[0.95, 3.0, 0.485], [1.56, 3.0, 0.485], [1.56, 3.7, 0.485], [0.95, 3.7, 0.485]], gm, null, [0, 0, 1]);
  } else if (kind === 1) { // pórtico de piedra oscura con filete de latón
    const brass = m.mat('#d9a441', null, { gloss: 0.9 });
    m.box(0.95, 1.5, 3.0, 3.7, 0.42, 0.56, wall, { top: A.membrane('#7c8088') });
    m.box(0.93, 1.53, 2.98, 3.72, 0.43, 0.455, brass); m.box(0.93, 1.53, 2.98, 3.72, 0.55, 0.58, brass, { top: A.membrane('#7c8088') });
  } else { // pérgola con enredadera
    const wood = A.wood('#a9743f');
    m.box(0.95, 1.5, 3.0, 3.7, 0.42, 0.46, wood);
    for (let i = 0; i < 6; i++) m.box(0.92, 1.58, 3.02 + i * 0.13, 3.05 + i * 0.13, 0.46, 0.5, wood);
    for (const [f, l] of [[1.1, 3.2], [1.3, 3.5], [1.16, 3.6]]) A.leaves([f, l, 0.53], [0.17, 0.13, 0.05], '#5d9a48', { n: 50, leaf: 0.024, keep: A.cover(0.4), bloom: '#c084fc', flowers: 8 });
  }
  m.box(0.95, 1.5, 3.65, 3.7, 0, 0.42, wall); m.box(0.95, 1.5, 3.0, 3.05, 0, 0.42, wall);
  m.mass(0.95, 1.5, 3, 3.7, 0, 0.5);
  m.box(0.95, 1.0, 3.05, 3.65, 0, 0.42, m.mat('#1c212c', (q) => { if (lit) { q.r = ramp7('#8a6a3c'); q.e = 2.4; } }, { snow: 0 }));
  m.box(1.5, 1.52, 3.06, 3.64, 0.36, 0.42, m.mat('#f2c230', (q) => { if (fr((q.a + q.b) / 0.08) < 0.45) q.r = ramp7('#2f3540'); }));
  // cartel de la P
  const P = ['110', '101', '110', '100', '100'];
  const mid = 2.93;
  m.tube([1.5, mid, 0], [1.5, mid, 0.5], 0.012, 0.012, A.iron, 5);
  m.box(1.49, 1.515, mid - 0.09, mid + 0.09, 0.5, 0.72, m.mat('#2f6fd0', (q) => { const r = Math.floor((0.7 - q.b) / 0.036); const k = Math.floor((o.rotation % 2 ? q.a - mid + 0.054 : mid + 0.054 - q.a) / 0.036); if (P[r] && P[r][k] === '1') q.r = ramp7('#ffffff'); if (lit) q.e = 4.6; }, { snow: 0 }));
  // barrera
  m.box(3.22, 3.28, 2.98, 3.04, 0, 0.2, m.mat('#f2c230'));
  const bar = m.mat('#ffffff', (q) => { if (fr(q.b / 0.09) < 0.5) q.r = ramp7('#d9362c'); });
  if (o.closed) m.tube([3.25, 3.02, 0.17], [3.25, 3.64, 0.17], 0.011, 0.011, bar, 5); else m.tube([3.25, 3.02, 0.17], [3.25, 3.12, 0.74], 0.011, 0.011, bar, 5);
}

/** Cristal de fachada: cielo y nubes reflejados de día; de noche, oficinas encendidas al azar. */
function curtain({ m, A, lit, quiet, night, seed, level }, { z0, cell = 0.12, tint = '#6fb0e0', frame = '#e8eef5', rows = 1, band = 0.16, share = 0.42, bronze = false, hall = false }) {
  const [glassR, frameR, dark] = [ramp7(tint), ramp7(frame), ramp7(bronze ? '#3b3226' : '#22314d')];
  const inside = ramp7('#b58f62');
  const t = Math.max(0.011, A.px * 0.9);
  const warm = [ramp7('#f5c96a'), ramp7('#fbdc8c'), ramp7('#f0b45c'), ramp7('#a9c6dc')];
  return m.mat(tint, (q) => {
    const z = q.b - z0;
    const row = Math.floor(z / FH);
    const y = z / FH - row;
    const k = Math.floor(q.a / cell);
    const x = q.a - k * cell;
    if (y * FH < t * 1.1 || x < t || (rows > 1 && Math.abs(y - 0.62) * FH < t * 0.5)) { q.r = frameR; q.s = night ? 0 : 0.2; return; }
    if (y < band) { q.r = glassR; if (night) { q.r = dark; q.t = 1.4; } else q.t = 1.7; return; } // antepecho
    const on = hash(k, row, seed + Math.floor(q.f * 0 + q.nx * 3 + 5)) < share;
    if (night) {
      if (lit && on) { const h = hash(k, row, 91); q.r = warm[Math.floor(h * 4)]; const blind = h > 0.75 && y > 0.6; q.e = (blind ? 3 : 3.9 + y * 1.3) - (hash(k, row, 95) < 0.3 ? 1.3 : 0); if (y < 0.5 && hash(k, row, 92) < 0.4 && Math.abs(x / cell - 0.5) < 0.22) { q.e = 2; } return; }
      q.r = dark; q.t = 1.2 + (fr(q.a * 0.8 + q.b * 0.9) < 0.14 ? 1.3 : 0); return;
    }
    if (quiet) { q.r = dark; q.t = 1.8 + (fr(q.a + q.b) < 0.16 ? 1.2 : 0); return; }
    // el cielo reflejado: más claro arriba, con nubes y el sol en diagonal
    const cloud = noise(q.a * 1.5 + q.b * 0.5, q.b * 1.25, 77);
    const sun = fr((q.a * 0.55 + q.b * 0.62) * 0.9);
    if (hall && sun > 0.42) { const w = Math.floor(q.a / 0.07); q.r = q.b > 0.5 ? glassR : inside; q.t = q.b > 0.5 ? 1.8 : q.b < 0.13 ? 1 + (w % 3 ? 0 : 0.8) : 1.7 + (hash(w, Math.floor(q.b / 0.16), 94) < 0.35 ? 0.9 : 0) + (q.b > 0.4 ? 1.1 : 0); return; } // vestíbulo cálido tras el cristal
    q.r = glassR;
    q.t = (q.nx > 0.9 ? 2 : 2.7) + y * 0.7 + Math.min(1, q.b / 6) * 0.9 + (cloud > 0.58 ? 1.3 : cloud > 0.5 ? 0.6 : 0) + (sun < 0.07 ? 1.6 : sun < 0.1 ? 0.8 : 0) - (hash(k, row, 93) < 0.12 ? 0.9 : 0);
  }, { pane: 1, gloss: 0.2, snow: 0 });
}

/** Vestíbulo de dos alturas con columnas, puerta giratoria, marquesina y el nombre de la torre. */
function lobby(c, { f0, f1, l0, l1, wall, frame, glass, name, sign, canopy }) {
  const { m, A, K, lit } = c;
  m.mass(f0, f1, l0, l1, 0, ZP);
  const g = curtain(c, { z0: -0.02, cell: 0.2, tint: glass, frame, band: 0, share: 1, rows: 1, hall: true });
  m.box(f0, f1, l0, l1, 0, ZP, g, { top: A.membrane('#979ca3') });
  m.box(f0 - 0.02, f1 + 0.02, l0 - 0.02, l1 + 0.02, 0, 0.05, A.stone('#8d95a0', 0.05));
  m.group(() => { m.box(f0 - 0.03, f1 + 0.03, l0 - 0.03, l1 + 0.03, ZP - 0.08, ZP + 0.03, wall); });
  const n = Math.round((l1 - l0) / 0.47);
  for (let i = 0; i <= n; i++) { const l = l0 + 0.04 + ((l1 - l0 - 0.08) * i) / n; if (Math.abs(l - 1.6) > 0.3) m.box(f1 - 0.02, f1 + 0.04, l - 0.035, l + 0.035, 0, ZP - 0.06, wall); }
  const k = Math.round((f1 - f0) / 0.47);
  for (let i = 0; i <= k; i++) { const f = f0 + 0.04 + ((f1 - f0 - 0.08) * i) / k; m.box(f - 0.035, f + 0.035, l1 - 0.02, l1 + 0.04, 0, ZP - 0.06, wall); }
  // puerta giratoria bajo la marquesina
  const d = 1.6;
  m.tube([f1 + 0.02, d, 0.01], [f1 + 0.02, d, 0.42], 0.15, 0.15, m.mat('#9fd0e8', (q) => { const a = fr(q.a / 0.07); if (a < 0.16 || q.b < 0.03 || q.b > 0.4) { q.r = ramp7(frame); return; } if (lit) { q.r = K.GLOW; q.e = 5.4; } else if (m.night) { q.r = ramp7('#22314d'); q.t = 1.5; } else q.t = a < 0.4 ? 5 : 3.4; }, { pane: 1, snow: 0 }), 14, true, A.metal(frame));
  m.box(f1, f1 + 0.34, d - 0.42, d + 0.42, 0.45, 0.49, canopy);
  for (const s of [-0.38, 0.38]) m.tube([f1 + 0.3, d + s, 0.49], [f1, d + s, 0.64], 0.006, 0.006, A.iron, 4);
  if (lit) { for (const s of [-0.25, 0, 0.25]) { m.box(f1 + 0.15, f1 + 0.19, d + s - 0.02, d + s + 0.02, 0.442, 0.45, m.mat(K.GLOW, (q) => { q.e = 6; })); } m.lamp([f1 + 0.2, d, 0.3], 1.4, 1.4); m.lamp([f1 + 0.1, l0 + 0.4, 0.3], 1.2, 2); m.lamp([f0 + 0.9, l1 + 0.12, 0.3], 1.3, 2); }
  m.box(f1, f1 + 0.5, d - 0.2, d + 0.2, 0, 0.008, m.mat(sign.bg));
  K.sign('f', f1 + 0.03, d, 0.52, name.length * 0.15, 0.17, name, { ...sign, glow: true, d: 0.04 });
}

/** Azotea técnica: casetón, climatización, antenas y góndola de limpieza. */
function rooftop({ m, A, K, night }, f0, f1, l0, l1, z, { wall, big = true, crane = false }) {
  const [W, L] = [f1 - f0, l1 - l0];
  K.hut(f0 + W * 0.12, f0 + W * 0.52, l0 + L * 0.12, l0 + L * 0.5, z, 0.24, wall, A.metal('#8b96a3', 0.2));
  K.hvac(f0 + W * 0.34, l0 + L * 0.76, z, big ? 3 : 2, 'l', 1);
  if (big) K.hvac(f0 + W * 0.76, l0 + L * 0.3, z, 2, 'l', 0.9);
  A.dish(f0 + W * 0.7, l0 + L * 0.62, z); A.antenna(f0 + W * 0.2, l0 + L * 0.2, z + 0.26, 0.3);
  if (crane && !night) { const q = A.metal('#f2a93a', 0.3); const f = f1 - 0.16; const l = l1 - 0.5; m.box(f - 0.07, f + 0.07, l - 0.08, l + 0.08, z + 0.03, z + 0.14, q); m.tube([f, l, z + 0.14], [f1 + 0.1, l, z + 0.3], 0.014, 0.01, q, 5); m.tube([f1 + 0.1, l, z + 0.3], [f1 + 0.1, l, z - 0.5], 0.003, 0.003, A.iron, 3); m.box(f1 + 0.04, f1 + 0.13, l - 0.15, l + 0.15, z - 0.58, z - 0.5, m.mat('#e9edf1')); }
}

/** Retranqueo con seto y árboles alrededor del tramo siguiente. */
function skyGarden({ m, A }, f0, f1, l0, l1, z, inner, trees = true) {
  const [b, d] = [inner[1], inner[3]];
  const keep = Math.max(0.55, A.cover(0.3));
  const wm = A.wood('#a8713f');
  for (const q of [[b + 0.08, f1 - 0.07, l0 + 0.1, l1 - 0.07], [f0 + 0.1, f1 - 0.07, d + 0.08, l1 - 0.07]]) if (q[1] - q[0] > 0.05 && q[3] - q[2] > 0.05) m.box(...q, z, z + 0.01, A.deck ? A.wood('#b98a5c') : wm);
  for (let l = l0 + 0.2; l < l1 - 0.1; l += 0.24) A.leaves([f1 - 0.1, l, z + 0.08], [0.055, 0.13, 0.07], '#4f9a4c', { n: 46, leaf: 0.024, keep });
  for (let f = f0 + 0.2; f < f1 - 0.1; f += 0.24) A.leaves([f, l1 - 0.1, z + 0.08], [0.13, 0.055, 0.07], '#4f9a4c', { n: 46, leaf: 0.024, keep });
  if (trees) m.at([0, 0, z], () => { A.tree((b + f1) / 2, (d + l1) / 2, 0.55, 'round'); A.tree((b + f1) / 2, l0 + 0.34, 0.5, 'round'); });
}

const spireLight = ({ m, lit, night }, p) => { m.ball(p, 0.022, m.mat('#e5462f', (q) => { if (night && lit) q.e = 6; }), 6); };

/** CIELO: prisma de cristal de esquina cortada con aletas blancas y corona abierta. */
function glassTower(c) {
  const { m, A, K, level } = c;
  const white = m.mat('#eef2f6', null, { gloss: 0.3 });
  lobby(c, { f0: 0.3, f1: 2.45, l0: 0.4, l1: 2.75, wall: white, frame: '#eef2f6', glass: '#6fb0e0', name: 'CIELO', sign: { bg: '#0b6ea8', rim: '#eef2f6', ink: '#ffffff' }, canopy: white });
  const plan = [[[0.42, 2.3, 0.52, 2.6, 7]], [[0.42, 2.3, 0.52, 2.6, 6], [0.5, 1.98, 0.6, 2.26, 4]], [[0.42, 2.3, 0.52, 2.6, 6], [0.5, 2.02, 0.6, 2.3, 5], [0.62, 1.76, 0.72, 2.02, 4]]][level - 1];
  let z = ZP + 0.03;
  plan.forEach(([f0, f1, l0, l1, n], i) => {
    const k = [0.42, 0.34, 0.26][i];
    const P = K.chamfer(f0, f1, l0, l1, k);
    const z1 = z + n * FH;
    m.mass(f0, f1, l0, l1, z, z1);
    const g = curtain(c, { z0: z, cell: 0.13 });
    m.slab(P, z, z1, g, A.membrane('#979ca3'));
    for (let j = 0; j <= n; j++) m.slab(K.grow(P, j === n ? 0.03 : 0.012), z + j * FH - 0.016, z + j * FH + (j === n ? 0.05 : 0.012), white, j === n ? A.membrane('#979ca3') : white);
    // aletas verticales en las tres caras que se ven
    m.group(() => {
      const fin = (f, l) => m.box(f - 0.009, f + 0.009, l - 0.009, l + 0.009, z, z1 + 0.05, white);
      const a = Math.round((l1 - k - l0) / 0.26); for (let j = 0; j <= a; j++) fin(f1 + 0.014, l0 + ((l1 - k - l0) * j) / a);
      const b = Math.round((f1 - k - f0) / 0.26); for (let j = 0; j <= b; j++) fin(f0 + ((f1 - k - f0) * j) / b, l1 + 0.014);
      const d = Math.round((k * 1.414) / 0.2); for (let j = 1; j < d; j++) fin(f1 - (k * j) / d + 0.01, l1 - k + (k * j) / d + 0.01);
    });
    K.roofOn(P, z1, 0.07, white, A.membrane('#979ca3'), white, 0.03);
    const next = plan[i + 1];
    if (next) skyGarden(c, f0, f1, l0, l1, z1 + 0.01, next);
    z = z1;
  });
  const [f0, f1, l0, l1] = plan[plan.length - 1];
  const [fm, lm] = [(f0 + f1) / 2, (l0 + l1) / 2];
  if (level < 3) { rooftop(c, f0, f1, l0, l1, z + 0.01, { wall: white, big: level < 2, crane: true }); return; }
  // corona: pantallas de cristal escalonadas y aguja
  const gm = m.mat('#9fd4ee', null, { snow: 0, noShadow: 1, glass: (k, dark) => (c.lit ? [[255, 226, 150], 0.5] : dark ? [[90, 120, 170], 0.4] : fr((k.f + k.l + k.z) * 1.6) < 0.2 ? [[246, 252, 255], 0.7] : [[140, 200, 232], 0.46]) });
  K.glassWall('f', f1 - 0.02, l0, l1 - 0.26, z, z + 0.34, white, gm, 6, 2); K.glassWall('l', l1 - 0.02, f0, f1 - 0.26, z, z + 0.34, white, gm, 5, 2);
  K.hvac(f0 + 0.24, l0 + 0.3, z + 0.01, 2);
  m.tube([fm, lm, z], [fm, lm, z + 0.3], 0.16, 0.13, white, 12); m.tube([fm, lm, z + 0.3], [fm, lm, z + 0.7], 0.05, 0.035, white, 10); m.tube([fm, lm, z + 0.7], [fm, lm, z + 1.4], 0.022, 0.006, white, 8);
  for (const q of [0.45, 0.6]) m.tube([fm, lm, z + q], [fm, lm, z + q + 0.02], 0.075, 0.075, white, 12);
  if (c.lit) m.lamp([fm, lm, z + 0.3], 0.8, 1.4);
  spireLight(c, [fm, lm, z + 1.4]);
}

/** PIEDRA: pilastras de piedra clara, antepechos de bronce y coronación en escalones dorados. */
function decoTower(c) {
  const { m, A, K, level, lit } = c;
  const stone = m.mat('#c9bfae', (q) => { const r = Math.floor(q.b / 0.11); const e = fr(q.b / 0.11) * 0.11; q.s = e < A.px ? -0.6 : (hash(r, Math.floor(q.a / 0.16 + (r & 1) * 0.5), 5) - 0.5) * 0.5; });
  const graph = m.mat('#5a606c');
  const gold = m.mat('#d9a441', null, { gloss: 0.9 });
  const crown = m.mat('#d9a441', (q) => { if (lit) q.e = 3.9; }, { gloss: 0.9 }); // bañada en luz de noche
  lobby(c, { f0: 0.3, f1: 2.45, l0: 0.4, l1: 2.75, wall: graph, frame: '#b98a45', glass: '#8fa9b8', name: 'PIEDRA', sign: { bg: '#3b3f49', rim: '#d9a441', ink: '#ffe2a0' }, canopy: gold });
  const plan = [[[0.42, 2.3, 0.52, 2.6, 5], [0.56, 2.1, 0.66, 2.4, 2]], [[0.42, 2.3, 0.52, 2.6, 5], [0.58, 2.04, 0.68, 2.34, 3], [0.74, 1.8, 0.84, 2.1, 2]], [[0.42, 2.3, 0.52, 2.6, 5], [0.56, 2.06, 0.66, 2.36, 5], [0.72, 1.82, 0.82, 2.12, 3], [0.88, 1.6, 0.98, 1.9, 2]]][level - 1];
  let z = ZP + 0.03;
  plan.forEach(([f0, f1, l0, l1, n], i) => {
    const z1 = z + n * FH;
    m.mass(f0, f1, l0, l1, z, z1);
    const step = 0.235;
    const bay = (a0, a1) => { const k = Math.max(2, Math.round((a1 - a0) / step)); return [k, (a1 - a0) / k]; };
    const face = (a0, a1) => {
      const [k, w] = bay(a0, a1);
      const spandrel = ramp7('#a8742f');
      const panes = curtain(c, { z0: z, cell: w / 2, tint: '#7f9db3', frame: '#8a6a3c', share: 0.4, bronze: true });
      return m.mat('#7f9db3', (q) => { const y = fr((q.b - z) / FH); if (y < 0.3) { const x = fr((q.a - a0) / w * 3) - 0.5; q.r = spandrel; q.s = Math.abs(x) + Math.abs(y / 0.3 - 0.5) < 0.42 ? 1 : -0.4; return undefined; } const a = q.a; q.a = a - a0; const r = panes.fn(q); q.a = a; return r; }, { pane: 1, snow: 0 });
    };
    m.box(f0, f1, l0, l1, z, z1, stone, { f: face(l0, l1), l: face(f0, f1), top: A.membrane('#8d8f94') });
    m.group(() => {
      const [a, wa] = bay(l0, l1); for (let j = 0; j <= a; j++) { const l = l0 + wa * j; const e = j === 0 || j === a; m.box(f1 - 0.01, f1 + (e ? 0.05 : 0.032), l - (e ? 0.06 : 0.034), l + (e ? 0.06 : 0.034), z, z1 + (e ? 0.06 : 0.1), stone); }
      const [b, wb] = bay(f0, f1); for (let j = 0; j <= b; j++) { const f = f0 + wb * j; const e = j === 0 || j === b; m.box(f - (e ? 0.06 : 0.034), f + (e ? 0.06 : 0.034), l1 - 0.01, l1 + (e ? 0.05 : 0.032), z, z1 + (e ? 0.06 : 0.1), stone); }
    });
    m.box(f0, f1 + 0.02, l0, l1 + 0.02, z1 - 0.035, z1, gold, { top: A.membrane('#8d8f94') });
    A.flatRoof(f0, f1, l0, l1, z1, 0.06, stone, A.membrane('#8d8f94'), stone, 0.03);
    if (lit) { m.lamp([f1 + 0.1, (l0 + l1) / 2, z1 + 0.1], 0.9, 1); m.lamp([(f0 + f1) / 2, l1 + 0.1, z1 + 0.1], 0.9, 1); }
    z = z1;
  });
  // coronación
  const [f0, f1, l0, l1] = plan[plan.length - 1];
  const [fm, lm] = [(f0 + f1) / 2, (l0 + l1) / 2];
  const s0 = Math.min(f1 - f0, l1 - l0) / 2;
  if (level === 1) { rooftop(c, f0, f1, l0, l1, z + 0.01, { wall: stone, crane: true }); return; }
  let q = s0 * 0.78;
  for (let i = 0; i < (level > 2 ? 3 : 2); i++) { const h = 0.17; m.box(fm - q, fm + q, lm - q, lm + q, z, z + h, stone); m.box(fm - q - 0.012, fm + q + 0.012, lm - q - 0.012, lm + q + 0.012, z + h - 0.03, z + h, gold); m.group(() => { for (let j = -2; j <= 2; j++) { const a = (j / 2.6) * q; m.box(fm + q, fm + q + 0.02, lm + a - 0.014, lm + a + 0.014, z, z + h + 0.03, crown); m.box(fm + a - 0.014, fm + a + 0.014, lm + q, lm + q + 0.02, z, z + h + 0.03, crown); } }); z += h; q *= 0.72; }
  const top = A.seam('#4f8f86', 0.06);
  A.hip(fm - q, fm + q, lm - q, lm + q, z, level > 2 ? 0.55 : 0.34, top, { e: 0.03, edge: gold, ridge: '#d9a441', gutter: false });
  const zt = z + (level > 2 ? 0.55 : 0.34) + 0.02;
  m.tube([fm, lm, zt - 0.06], [fm, lm, zt + (level > 2 ? 0.55 : 0.28)], 0.022, 0.005, gold, 7); m.ball([fm, lm, zt], 0.036, gold, 8);
  spireLight(c, [fm, lm, zt + (level > 2 ? 0.55 : 0.28)]);
  if (lit) m.lamp([fm + 0.3, lm + 0.3, z + 0.1], 1, 2.2);
}

/** ECO: bandejas que se desplazan en cada planta, con madera, barandilla de cristal y mucho verde. */
function gardenTower(c) {
  const { m, A, K, level, lit, look } = c;
  const wood = A.wood('#b9824c');
  const slabM = m.mat('#f2efe6');
  const keep = Math.max(0.5, A.cover(0.3));
  lobby(c, { f0: 0.3, f1: 2.45, l0: 0.4, l1: 2.75, wall: wood, frame: '#3f6f52', glass: '#8fcfb4', name: 'ECO', sign: { bg: '#1f6f4a', rim: '#f2efe6', ink: '#ffffff' }, canopy: wood });
  const n = [7, 10, 14][level - 1];
  const greens = ['#4f9a4c', '#5c9f48', '#478f4c', '#78aa4a'];
  const z0 = ZP + 0.03;
  let last = null;
  for (let i = 0; i < n; i++) {
    const z = z0 + i * FH;
    const t = i / n;
    const shrinkBy = level > 1 ? Math.max(0, t - 0.5) * (level > 2 ? 0.95 : 0.7) : 0;
    const d = [0, 0.09, 0.03, 0.12][i % 4];
    const g = [0.08, 0, 0.12, 0.04][i % 4];
    const [f0, f1, l0, l1] = [0.48 + shrinkBy * 0.2, 2.2 - shrinkBy, 0.56 + shrinkBy * 0.2, 2.5 - shrinkBy];
    m.mass(f0, f1, l0, l1, z, z + FH);
    const glass = curtain(c, { z0: z, cell: 0.15, tint: '#6fbf9a', frame: '#3f6f52', band: 0, share: 0.38 });
    m.box(f0, f1, l0, l1, z, z + FH, glass);
    // pilares de madera a la vista
    m.group(() => { for (let l = l0 + 0.02; l <= l1; l += (l1 - l0 - 0.04) / 4) m.box(f1, f1 + 0.02, l - 0.018, l + 0.018, z, z + FH, wood); for (let f = f0 + 0.02; f <= f1; f += (f1 - f0 - 0.04) / 4) m.box(f - 0.018, f + 0.018, l1, l1 + 0.02, z, z + FH, wood); });
    const [F, L] = [f1 + 0.07 + d, l1 + 0.07 + g];
    m.box(f0 - 0.03, F, l0 - 0.03, L, z - 0.025, z + 0.02, slabM, { top: A.wood('#c79a62') });
    // jardineras en el borde: matas que cuelgan
    const row = (along, a0, a1, w) => { const k = Math.max(2, Math.round((a1 - a0) / 0.3)); for (let j = 0; j < k; j++) { const r = hash(j, i, along ? 41 : 42); if (r < 0.36) continue; const a = a0 + ((j + 0.5) * (a1 - a0)) / k; const p = along ? [w, a, z + 0.055] : [a, w, z + 0.055]; const q = 0.13; A.leaves(p, along ? [0.035, q, 0.05 + r * 0.03] : [q, 0.035, 0.05 + r * 0.03], greens[Math.floor(r * 40) % 4], { n: 30, leaf: 0.026, keep, bloom: r > 0.8 ? ['#f0506a', '#ffd23f', '#ffffff'][j % 3] : null, flowers: r > 0.8 ? 8 : 0 }); } };
    row(true, l0, L - 0.03, F - 0.03); row(false, f0, F - 0.08, L - 0.03);
    if (d > 0.08 && i % 4 === 3) m.at([0, 0, z + 0.02], () => A.tree(F - 0.08, l0 + 0.3 + (i % 3) * 0.5, 0.34, 'round'));
    if (g > 0.1) m.at([0, 0, z + 0.02], () => A.tree(f0 + 0.3 + (i % 3) * 0.45, L - 0.09, 0.34, 'round'));
    last = [f0, F, l0, L, z + FH];
  }
  const [f0, f1, l0, l1, z] = last;
  m.box(f0 - 0.03, f1, l0 - 0.03, l1, z - 0.02, z + 0.04, slabM, { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 48), Math.floor(q.b * 48), 3) - 0.5) * 2; }) });
  A.rail([f1 - 0.03, l0], [f1 - 0.03, l1 - 0.03], z + 0.04, 0.12, 'glass'); A.rail([f0, l1 - 0.03], [f1 - 0.03, l1 - 0.03], z + 0.04, 0.12, 'glass');
  const [W, L] = [f1 - f0, l1 - l0];
  m.at([0, 0, z + 0.04], () => { A.tree(f0 + W * 0.74, l0 + L * 0.28, 0.7, 'round'); A.tree(f0 + W * 0.3, l0 + L * 0.78, 0.62, 'blossom'); if (level < 3) A.tree(f0 + W * 0.76, l0 + L * 0.78, 0.5, 'tall'); });
  K.hut(f0 + 0.1, f0 + W * 0.45, l0 + 0.1, l0 + L * 0.42, z + 0.04, 0.24, wood, A.seam('#7f9a8c', 0.08));
  if (level > 1) { // aerogenerador de eje vertical
    const [f, l] = [f0 + W * 0.24, l0 + L * 0.24];
    const q = m.mat('#eef2f4', null, { gloss: 0.3 });
    m.tube([f, l, z + 0.28], [f, l, z + 0.84], 0.014, 0.01, q, 6);
    m.group(() => { for (let b = 0; b < 3; b++) for (let j = 0; j < 8; j++) { const p = (t) => { const a = b * 2.094 + t * 2.1; return [f + Math.cos(a) * 0.11, l + Math.sin(a) * 0.11, z + 0.42 + t * 0.38]; }; const [u, v] = [p(j / 8), p((j + 1) / 8)]; m.tube(u, v, 0.014, 0.014, q, 4, false); } for (const t of [0.42, 0.8]) m.tube([f, l, z + t], [f, l, z + t + 0.01], 0.11, 0.11, q, 9); });
    spireLight(c, [f, l, z + 0.86]);
  }
  if (lit) m.lamp([f0 + W * 0.6, l0 + L * 0.6, z + 0.3], 1, 1.5);
}

function plaza(c, kind) {
  const { m, A, K, lot, lit, person, look, free } = c;
  const stone = A.stone('#c3c8cf', 0.06);
  const cap = m.mat('#e4e8ec');
  const tub = (f, l, k, kindOf = 'round') => { A.lowWall(f - 0.15, f + 0.15, l - 0.15, l + 0.15, 0.09, stone, cap); A.tree(f, l, k, kindOf); };
  const trees = ['round', 'pine', 'blossom'][kind];
  for (let l = 0.3; l <= 2.75; l += 0.3) if (free(3.3, l)) K.bollard(3.3, l, 0.12, '#3b4658');
  if (lot === 0) { // escultura sobre pedestal
    const [f, l] = [2.92, 1.0];
    m.tube([f, l, 0], [f, l, 0.05], 0.24, 0.23, stone, 18); m.box(f - 0.09, f + 0.09, l - 0.09, l + 0.09, 0.05, 0.15, m.mat('#3b4658'));
    const art = m.mat(['#e5462f', '#d9a441', '#3f9a72'][kind], null, { gloss: 0.9 });
    if (kind === 0) m.path(Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * 2 * Math.PI; return [f + Math.sin(t) * 0.07, l + Math.sin(t) * 0.16, 0.36 - Math.cos(t) * 0.18]; }), 0.034, art, 8);
    else if (kind === 1) { for (let i = 0; i < 3; i++) m.tube([f, l, 0.3 + i * 0.12], [f + 0.02, l, 0.32 + i * 0.12], 0.14 - i * 0.03, 0.14 - i * 0.03, art, 16); m.tube([f, l, 0.15], [f, l, 0.62], 0.012, 0.008, art, 6); m.ball([f, l, 0.66], 0.045, art, 10); } else for (let i = 0; i < 5; i++) { const t = -0.9 + i * 0.45; m.path([[f, l, 0.15], [f + 0.03, l + t * 0.08, 0.36], [f, l + t * 0.2, 0.52 + 0.05 * Math.cos(t)]], 0.018, art, 6); m.ball([f, l + t * 0.2, 0.54 + 0.05 * Math.cos(t)], [0.035, 0.03, 0.055], art, 7); }
    if (lit) m.lamp([f + 0.1, l + 0.1, 0.2], 0.8, 1.2);
    tub(2.9, 0.34, 0.85, trees); tub(2.9, 2.5, 0.85, trees); A.bench(2.94, 1.62, 'f'); A.bench(2.94, 2.02, 'f');
  } else if (lot === 1) { // lámina de agua con chorros
    const [f0, f1, l0, l1] = [2.66, 3.12, 0.55, 1.95];
    for (const q of [[f0, f1, l0, l0 + 0.05], [f0, f1, l1 - 0.05, l1], [f0, f0 + 0.05, l0, l1], [f1 - 0.05, f1, l0, l1]]) m.box(...q, 0, 0.07, stone);
    if (look.snow > 0.6) m.box(f0 + 0.05, f1 - 0.05, l0 + 0.05, l1 - 0.05, 0, 0.045, m.mat('#d6e8f4')); else A.water(f0 + 0.05, f1 - 0.05, l0 + 0.05, l1 - 0.05, 0.045, true);
    if (look.snow < 0.6 && !c.quiet) { const jet = m.mat('#e6f5fc', (q) => { if (lit) q.e = 4.6; }, { edge: 0, snow: 0, noShadow: 1 }); for (const l of [0.8, 1.02, 1.25, 1.48, 1.7]) { m.tube([2.89, l, 0.04], [2.89, l, 0.3], 0.008, 0.005, jet, 4, false); for (const d of [-1, 1]) m.path([[2.89, l, 0.3], [2.89 + d * 0.03, l, 0.31], [2.89 + d * 0.06, l, 0.22], [2.89 + d * 0.07, l, 0.05]], 0.005, jet, 3); } }
    if (lit) m.lamp([2.89, 1.25, 0.2], 1.2, 1.5);
    tub(2.9, 2.5, 0.9, trees); tub(0.5, 2.98 - 0.16, 0.01);
    A.bench(3.2, 2.16, 'f');
  } else if (lot === 2) { // jardín
    for (const [l0, l1] of [[0.14, 1.28], [1.86, 2.76]]) { m.box(2.62, 3.2, l0, l1, 0, 0.05, stone, { top: m.mat('#6fa04c', (q) => { q.s = (hash(Math.floor(q.a * 60), Math.floor(q.b * 60), 3) - 0.5) * 1.5; }) }); A.hedge(3.12, 3.2, l0 + 0.02, l1 - 0.02, 0.16); }
    m.at([0, 0, 0.05], () => { A.tree(2.84, 0.4, 0.95, trees); A.tree(2.86, 1.0, 0.8, 'blossom'); A.tree(2.84, 2.3, 0.95, trees); A.flowers(2.98, 3.1, 0.2, 1.2, ['#f0506a', '#ffd23f', '#ffffff'], 90); A.flowers(2.98, 3.1, 1.92, 2.7, ['#c084fc', '#ffffff', '#ffd23f'], 90); });
    A.bench(2.72, 1.42, 'l');
  } else { // bicis y coche eléctrico cargando
    for (let i = 0; i < 6; i++) { const l = 0.36 + i * 0.15; A.bike(2.94, l, 1.5, ['#d9362c', '#2f6fd0', '#f2a93a', '#3f9a63', '#e9e4d6', '#7c5cc4'][i]); }
    m.box(2.74, 3.16, 0.26, 1.22, 0.42, 0.44, A.metal('#3b4658'), { top: m.mat('#8fa8b8') }); for (const [f, l] of [[2.76, 0.28], [2.76, 1.2], [3.14, 0.28], [3.14, 1.2]]) m.tube([f, l, 0], [f, l, 0.42], 0.01, 0.01, A.iron, 5);
    tub(2.9, 2.5, 0.85, trees); A.bench(2.94, 1.95, 'f');
    m.box(3.18, 3.24, 1.5, 1.56, 0, 0.26, m.mat('#eef2f4'), { f: m.mat('#3f9a63') });
  }
  // lateral del podio y farolas
  A.hedge(0.3, 2.3, 2.84, 2.92, 0.14);
  K.streetLamp(3.2, 2.84, 1.1, [1, 0.1]); K.streetLamp(3.2, 0.1, 1.1, [1, 0.1]);
  const suit = ['#334155', '#475569', '#f1f5f9'];
  person(2.72, 1.44, { seed: 3, shirt: suit[0], carry: 'case', tie: '#c0392b' }); person(3.06, 1.78, { seed: 7, shirt: suit[2], carry: 'case', back: true }); person(2.6, 2.2, { seed: 9, shirt: '#8fb0d6' }); person(3.88, 2.2, { seed: 12, shirt: suit[1], carry: 'case' });
}
