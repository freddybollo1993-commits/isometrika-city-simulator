/**
 * UNIVERSIDAD METROPOLITANA EN PIXEL ART (6×6)
 *
 * Suelo (patio central con céspedes y caminos en cruz, campo de fútbol, acera) y volumen (edificio
 * principal con pórtico de columnas y frontón, pabellón central de piedra con cúpula, biblioteca,
 * facultad de cristal, fuente, árboles, bancos, farolas y estudiantes de día).
 *
 * Variación: 3 universidades × 4 lotes (arboleda, aparcamiento, estatua, anfiteatro) × 3 niveles.
 *   0. Clásica de ladrillo y piedra con cúpula. 1. Campus de ladrillo con reloj en el frontón.
 *   2. Moderna con biblioteca de cristal y cubiertas verdes.
 *   Nivel 1: edificio principal y patio · Nivel 2: una planta más, biblioteca y campo de fútbol ·
 *   Nivel 3: facultad de cristal, placas solares y más estudiantes.
 */

import { PixelCanvas, hex, shade, ramp, hash01 } from './pixel-canvas.js';
import { createLotKit, WHITE, PAVE, SNOW, STEEL, CAR_COLORS } from './lot-kit.js';
import { createCivicKit } from './civic-kit.js';
import { createGardenKit } from './garden-kit.js';
import { createParkKit } from './park-kit.js';

export const UNIVERSITY_LOT_DESIGNS = ['Arboleda', 'Aparcamiento', 'Estatua', 'Anfiteatro'];

export function renderUniversity(o) {
  const w = 6;
  const level = Math.min(o.level || 1, 3);
  const tier2 = level >= 2;
  const tier3 = level >= 3;
  const seed = o.seed || 0;
  const kind = (o.kind || 0) % 3;
  const lotDesign = (o.lot || 0) % 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';

  const W = 32 * w + 8;
  const H = 16 * w + 34 + 30;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const S = o.S || 1;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const emitters = [];
  const kit = createLotKit({ ground, body, front, seed, look, night: !!o.night, suspended: o.suspended });
  const { at, snowAt, pave, lawnShade, fl, box, lightPool, prop } = kit;
  const ck = createCivicKit(kit, o, { body, ground, front, S, seed, look });
  const { on, lOf, fOf, sk } = ck;
  const gk = createGardenKit(kit, o, { body, ground, front, S, seed, look }, sk);
  const pk = createParkKit(kit, o, { body, ground, front, S, seed, look });
  const stone = ramp('#e7e0d0');
  const brick = ramp('#a35a43');

  // -------------------------------------------------------------------------
  // SUELO
  // -------------------------------------------------------------------------

  ground.floor(0, w, 0, w, 0, lawnShade);
  const path = sk.slabs('#ddd5c4', 5, 0.95);
  fl(1.9, 5.72, 2.78, 3.22, path); // eje principal del pórtico a la calle
  fl(3.75, 4.15, 1.4, 4.6, path); // paseo transversal
  fl(1.9, 2.35, 1.2, 4.8, path); // explanada delante del edificio
  fl(2.35, 5.6, 1.35, 1.5, path);
  fl(2.35, 5.6, 4.5, 4.65, path);
  if (tier2) ck.court(2.6, 5.5, 4.78, 5.8, 'soccer');
  if (lotDesign === 1) ck.parking(4.3, 5.66, 0.2, 1.3, true);
  if (lotDesign === 3) {
    // anfiteatro al aire libre: gradas de piedra en semicírculo que miran a la calle, con público
    const [af, al] = [3.45, 2.1];
    kit.blocked.push([af - 0.3, al, 0.6]);
    fl(af - 0.05, af + 0.24, al - 0.4, al + 0.4, sk.slabs('#cbbfa8', 6, 1));
    prop(af - 0.55, al, () => {
      for (let i = 0; i < 4; i++) {
        const [r0, r1] = [0.62 - i * 0.12, 0.5 - i * 0.12];
        const h = 5 - i * 1.25;
        gk.extrude(af - r0, af, al - r0, al + r0, 0, h, (f, l) => { const d = Math.hypot(f - af, l - al); return f < af && d < r0 && d >= r1 - 0.005; },
          (v, z, x, y) => sk.tone('#cfc7b8', v - (z < 0.5 ? 0.6 : 0), x, y),
          (f, l, x, y) => (snowAt(x, y, 0.9) ? SNOW.light : sk.tone('#d8d0c0', Math.hypot(f - af, l - al) > r0 - 0.03 ? 1.8 : 3, x, y)));
      }
      if (o.night || o.suspended || o.closed || look.snow > 0.5) return;
      const shirts = ['#d9453a', '#3f78c9', '#e8a22c', '#3f9e6a', '#8a5ac2', '#e9e4d8'];
      for (let i = 0; i < 3; i++) for (let k = 0; k < 6 - i; k++) {
        if (hash01(i, k, seed + 78) < 0.35) continue;
        const a = Math.PI * (0.62 + (0.76 * (k + 0.5)) / (6 - i));
        const [x, y] = sk.P(af + Math.cos(a) * (0.56 - i * 0.12), al + Math.sin(a) * (0.56 - i * 0.12), 5 - i * 1.25);
        const n = Math.floor(hash01(i, k, seed + 79) * 6);
        sk.wire([x, y - 0.4], [x, y - 1.8], sk.tone(shirts[n], 2.2, 0, 0), 7);
        sk.wire([x, y - 2.9], [x, y - 2.9], hex(['#e8b48a', '#c98a5e', '#8a5a3a'][n % 3]), 6);
        sk.wire([x - 0.4, y - 3.7], [x + 0.4, y - 3.7], hex(['#3b2618', '#6b4427', '#1f1a1a'][(n + k) % 3]), 3);
      }
    });
  }
  // setos que marcan los paseos y arriates a los lados del pórtico
  if (S >= 2) {
    for (const [a, b] of [[2.42, 3.4], [4.5, 5.45]]) for (const l of [2.68, 3.32]) for (let f = a; f < b - 0.1; f += 0.4) kit.hedge(f, Math.min(b, f + 0.38), l - 0.05, l + 0.05, 2);
    for (const [a, b] of [[1.5, 2.45], [3.55, 4.5]]) pk.flowerBed(1.97, 2.12, a, b, kind === 1 ? '#e8a22c' : '#d9453a', true);
  }
  if (lotDesign === 2) {
    fl(3.45, 4.45, 2.5, 3.5, (u, v, z, x, y) => { const d = Math.hypot(fOf(u, v) - 3.95, lOf(u, v) - 3.0); return d > 0.48 ? null : d > 0.43 || d < 0.2 ? path(u, v, z, x, y) : snowAt(x, y, 0.9) ? SNOW.light : gk.bloom('#e8a22c', x, y); });
  } else ck.fountain(3.95, 3.0, 0.38);
  fl(5.72, w, 0, w, pave(PAVE, (u, v) => (lOf(u, v) * 3) % 1 < 0.07, 0.9));
  fl(w - 0.05, w, 0, w, () => hex('#e9edf2'));
  kit.apron();

  // -------------------------------------------------------------------------
  // EDIFICIOS
  // -------------------------------------------------------------------------

  const floorH = 5.5;
  const floors = tier2 ? 3 : 2;
  const base = (over) => ({
    floorH, wall: brick, tex: 'brick', win: 'tall', pitch: 5, frame: ramp('#f5f1e8'), cornice: stone,
    roofColor: ramp('#6b7280'), feats: [], bands: [], ...over,
  });
  const Hm = base({ key: 1, F0: 0.5, F1: 1.9, L0: 1.3, L1: 4.7, h: floors * floorH, green: kind === 2 });
  const Pv = kind === 0 ? base({ key: 2, F0: 0.45, F1: 1.95, L0: 2.45, L1: 3.55, h: Hm.h + 2.5, wall: stone, tex: 'stone', cornice: ramp('#f5f1e8') }) : null;
  const glassB = (over) => base({ win: 'curtain', pitch: 3, wall: ramp('#dbeafe'), tex: 'panel', frame: ramp('#e2e8f0'), cornice: ramp('#f8fafc'), roofColor: ramp('#cbd2da'), ...over });
  const lib = kind === 2
    ? glassB({ key: 3, F0: 2.05, F1: 3.35, L0: 0.3, L1: 1.25, h: 13 })
    : tier2 ? base({ key: 3, F0: 2.3, F1: 3.6, L0: 0.3, L1: 1.2, h: 2 * floorH }) : null;
  const fac = tier3 ? glassB({ key: 4, F0: 0.4, F1: 2.1, L0: 0.25, L1: 1.15, h: 3 * floorH + 1 }) : null;
  if (tier3) {
    if (kind !== 0) Hm.solar = [Hm.F0 + 0.15, Hm.F1 - 0.15, Hm.L0 + 0.15, 2.4];
    if (fac) fac.solar = [fac.F0 + 0.12, fac.F1 - 0.12, fac.L0 + 0.12, fac.L1 - 0.12];
    if (lib && kind !== 2) lib.green = true;
  }

  if (fac) prop((fac.F0 + fac.F1) / 2, (fac.L0 + fac.L1) / 2, () => ck.block(fac));
  // el edificio principal es largo: se ancla en su esquina del fondo para que todo lo que tiene
  // delante (biblioteca, pórtico, árboles) se dibuje después
  prop(Hm.F0 + 0.2, Hm.L0 + 0.2, () => {
    ck.block(Hm);
    ck.hvac(0.8, 4.3, Hm.h, 0.14);
    if (!Hm.solar && !Hm.green) ck.topping((r) => [r.chiller(0.85, 1.75, Hm.h, 2), r.skylight(1.4, 1.85, Hm.h, 0.14, 0.26), r.skylight(1.35, 4.05, Hm.h, 0.14, 0.26), r.vent(0.72, 2.25, Hm.h, 3), r.hatch(0.8, 3.85, Hm.h)]);
    if (Pv) {
      ck.block(Pv);
      ck.dome(1.2, 3.0, Pv.h, 11, ramp('#efe6d2'), stone, 4.5);
    }
  });
  // hiedra sobre los muros de ladrillo
  if (kind !== 2) prop(Hm.F0 + 0.21, Hm.L0 + 0.21, () => {
    sk.ivy(Hm.F1, Hm.L0, kind === 0 ? 2.45 : 2.6, Hm.h, 'front', 0.62, 1);
    sk.ivy(Hm.F1, kind === 0 ? 3.55 : 3.4, Hm.L1, Hm.h, 'front', 0.6, 2);
    sk.ivy(Hm.L1, Hm.F0, Hm.F1, Hm.h, 'side', 0.7, 3);
  });
  if (lib) prop((lib.F0 + lib.F1) / 2, (lib.L0 + lib.L1) / 2, () => { ck.block(lib); if (kind !== 2) sk.ivy(lib.F1, lib.L0, lib.L1, lib.h, 'front', 0.5, 4); });
  // pórtico con columnas y frontón (con reloj en el campus de ladrillo)
  ck.portico(kind === 0 ? Pv.F1 : Hm.F1, 2.6, 3.4, 0.42, Hm.h - 3, stone, kind === 0 ? 4 : 4, kind === 1);
  if (on) lightPool(2.3, 3.0, 16, 0.4);

  // -------------------------------------------------------------------------
  // PATIO
  // -------------------------------------------------------------------------

  // árboles junto a los caminos y en los céspedes
  const trees = [[2.6, 1.7], [2.6, 4.3], [5.3, 1.7], [5.3, 4.3]];
  if (lotDesign === 0) trees.push([3.1, 2.2], [3.1, 3.8], [4.8, 2.2], [4.8, 3.8], [4.5, 0.6], [5.2, 0.9]);
  if (!lib) trees.push([2.7, 0.6], [3.4, 0.9]);
  trees.forEach(([f, l], i) => kit.tree(f, l, i % 2 ? 4 : 5, false));
  for (const [f, l] of [[3.6, 2.5], [3.6, 3.5], [4.3, 2.5], [4.3, 3.5]]) kit.bench(f, l);
  for (const [f, l] of [[2.5, 2.7], [2.5, 3.3], [5.5, 2.7], [5.5, 3.3], [3.95, 1.55], [3.95, 4.45]]) kit.lamp(f, l, 14);
  if (tier2) { ck.goal(2.62, 5.29); ck.goal(5.48, 5.29); }
  if (lotDesign === 1) {
    for (let i = 0; i < 3; i++) {
      const l = 0.39 + i * 0.38;
      if (hash01(seed, i, 73) < (o.night ? 0.3 : 0.75)) kit.car(4.98, l, CAR_COLORS[Math.floor(hash01(seed, i, 74) * CAR_COLORS.length)]);
    }
  }
  if (lotDesign === 2) {
    // estatua del fundador en el cruce de caminos
    pk.statue(3.95, 3.0, true);
  }
  // bicicletas y estudiantes
  kit.bikeRack(2.28, 1.5);
  kit.bikeRack(2.28, 4.4);
  // mantas de pícnic en el césped
  if (!o.night && look.snow < 0.3 && !o.suspended && !o.closed) {
    const rugs = [[4.75, 2.05, '#d9453a'], [3.05, 3.85, '#3f78c9']];
    if (!tier2) rugs.push([4.7, 5.2, '#e8a22c'], [3.4, 5.1, '#8a5ac2']);
    for (const [f, l, col] of rugs) {
      if (lotDesign === 0 && f < 4) continue;
      fl(f - 0.17, f + 0.17, l - 0.14, l + 0.14, (u, v, z, x, y) => {
        const [a, b] = [Math.floor((fOf(u, v) - f + 0.17) * 24) % 2, Math.floor((lOf(u, v) - l + 0.14) * 24) % 2];
        return a && b ? hex('#fbf6ea') : a || b ? sk.tone(col, 3.2, x, y) : sk.tone(col, 2.1, x, y);
      });
      kit.blocked.push([f, l, 0.12]);
      kit.customer(f - 0.06, l + 0.2, { shirt: '#f2f0ea' });
      kit.customer(f + 0.12, l - 0.2, { shirt: '#5a8f6a' });
    }
  }
  ck.people(2.4, 5.5, 2.75, 3.25, tier3 ? 8 : 5, 1);
  ck.people(3.7, 4.2, 1.4, 4.6, tier3 ? 7 : 4, 2);
  if (tier2) ck.people(2.7, 5.4, 4.85, 5.7, 6, 3);

  kit.drawProps(() => true);
  void shade; void WHITE; void STEEL;
  return ck.finish(W, H, ox, oy, emitters, Pv ? Pv.h + 12 : Hm.h);
}
