/**
 * TORRES RESIDENCIALES EN PIXEL ART (4×4): torre de departamentos y vivienda social.
 *
 * Torre de departamentos (4 diseños, los mismos que ya tenía el juego): hormigón con pilastras y
 * jardín en la azotea, ladrillo con depósito de agua, cristal con bandas y helipuerto, arenisca con
 * antena y locales con toldo. De 5 plantas a 8 y a 11; en el nivel 3, ático de cristal con terraza.
 *
 * Vivienda social (3 diseños): bloque en L con balcones (plantas, ropa tendida, paneles de color)
 * hacia un patio con juegos infantiles, aparcamiento o huerto vecinal. De 4 plantas a 7 y a 10;
 * en el nivel 3, placas solares y cubiertas ajardinadas.
 *
 * Variación: diseños × 4 lotes × 3 niveles, con ventanas que se encienden una a una de noche,
 * nieve en cubiertas y balcones, y estados (cerrado, sin servicio, desgaste).
 */

import { PixelCanvas, hex, mix, shade, ramp, hash01 } from './pixel-canvas.js';
import { createLotKit, WHITE, PAVE, SNOW, STEEL, WOOD, CAR_COLORS } from './lot-kit.js';
import { createCivicKit } from './civic-kit.js';
import { createParkKit } from './park-kit.js';

export const TOWER_LOT_DESIGNS = ['Plaza', 'Aparcamiento', 'Jardín', 'Bicicletas'];
export const SOCIAL_LOT_DESIGNS = ['Árboles', 'Bancos', 'Bicicletas', 'Reciclaje'];

const TOWER_STYLES = [
  { wall: '#dccdb4', tex: 'concrete', win: 'tall', pitch: 4, frame: '#51606e', cornice: '#efe6d6', crown: 'garden', pilasters: '#efe4d0' },
  { wall: '#b4533a', tex: 'brick', win: 'punched', pitch: 4, frame: '#f5f1e8', cornice: '#e7e0d0', crown: 'tank' },
  { wall: '#9cc9e8', tex: 'panel', win: 'band', pitch: 3, frame: '#e2e8f0', cornice: '#f1f5f9', crown: 'helipad', bandWall: '#dbeafe' },
  { wall: '#e8c48a', tex: 'stone', win: 'punched', pitch: 4, frame: '#f5f1e8', cornice: '#f5ecd7', crown: 'antenna', awning: '#dc2626' },
];
const SOCIAL_STYLES = [
  { wall: '#d97a52', roof: '#9a3412', balcony: ['#f5f1e8'], yard: 'play' },
  { wall: '#b8c0ca', roof: '#475569', balcony: ['#facc15', '#60a5fa', '#f97316', '#ef4444'], yard: 'parking' },
  { wall: '#6fa86a', roof: '#3f6f3a', balcony: ['#e5e7eb'], yard: 'garden' },
];

function setup(o, top) {
  const w = 4;
  const S = o.S || 1;
  const W = 32 * w + 8;
  const H = 16 * w + top + 6;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const seed = o.seed || 0;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const kit = createLotKit({ ground, body, front, seed, look, night: !!o.night, suspended: o.suspended });
  const ck = createCivicKit(kit, o, { body, ground, front, S, seed, look });
  const pk = createParkKit(kit, o, { body, ground, front, S, seed, look });
  return { w, S, W, H, ox, oy, front, look, seed, ground, body, kit, ck, pk };
}

// ---------------------------------------------------------------------------
// Torre de departamentos
// ---------------------------------------------------------------------------

/** Piscina con borde de piedra, escalerilla, sombrilla y tumbonas. */
function pool(c, f0, f1, l0, l1) {
  const { kit, ck, pk, body } = c;
  const { fl, prop, box, snowAt } = kit;
  const { sk } = ck;
  const ice = c.look.snow > 0.55;
  fl(f0 - 0.2, f1 + 0.24, l0 - 0.12, l1 + 0.12, sk.slabs('#e0d6c2', 6, 0.95));
  kit.blocked.push([(f0 + f1) / 2, (l0 + l1) / 2, Math.max(f1 - f0, l1 - l0) / 2 + 0.05]);
  fl(f0, f1, l0, l1, (u, v, z, x, y) => {
    const [f, l] = [ck.fOf(u, v), ck.lOf(u, v)];
    const e = Math.min(f - f0, f1 - f, l - l0, l1 - l);
    if (e < 0.03) return snowAt(x, y, 0.8) ? SNOW.light : sk.tone('#f3ede0', 3, x, y);
    if (ice) return hash01(x >> 2, y, c.seed + 52) < 0.06 ? hex('#bfd7ea') : hex('#dbeafe');
    if (Math.min(f - f0, l - l0) < 0.075) return sk.tone('#5fa8c4', (f * 30) % 1 < 0.2 || (l * 30) % 1 < 0.2 ? 1.4 : 2.4, x, y); // pared alicatada
    const w = Math.sin(f * 34 + Math.sin(l * 22) * 1.6) + Math.sin(l * 30 + f * 9);
    return w > 1.25 ? hex('#b8f0f7') : w > 0.7 ? hex('#6fd3e6') : e > 0.18 ? hex('#3fb0d2') : hex('#52bfdc');
  });
  prop(f1 + 0.02, l1 - 0.1, () => { for (const d of [0, 0.07]) { const P = (z, k) => sk.P(f1 + k, l1 - 0.18 + d, z); sk.wire(P(0, 0.04), P(2, 0.04), hex('#c3ccd6'), 1); sk.wire(P(2, 0.04), P(1.6, -0.03), hex('#eef2f6'), 1); } });
  if (c.look.snow > 0.3) return;
  const cloth = ['#e8703a', '#2f8fb0', '#d9453a', '#3f9e6a'][c.seed % 4];
  const [pf, pl] = [f0 - 0.1, (l0 + l1) / 2];
  for (const d of [-0.2, 0.2]) prop(pf, pl + d, () => {
    box(pf - 0.1, pf + 0.08, pl + d - 0.05, pl + d + 0.05, 0.8, 1.3, ramp('#f5f1e8'));
    box(pf - 0.14, pf - 0.1, pl + d - 0.05, pl + d + 0.05, 1, 3, ramp('#f5f1e8'));
  });
  prop(pf + 0.01, pl + 0.01, () => {
    const [x, y] = sk.P(pf, pl);
    sk.wire([x, y], [x, y - 7], hex('#e9e4d8'), 2);
    sk.revolve(pf, pl, 5.6, [[0, 0.24], [0.6, 0.22], [2.6, 0.03]], (q) => sk.tone(Math.floor(((q.ang + Math.PI) * 5) / Math.PI) % 2 ? cloth : '#faf5ea', q.v, q.px, q.py));
  });
  void pk; void body;
}

/** Seto a tramos cortos para que se ordene bien con lo que tiene cerca. */
function hedgeRun(kit, f0, f1, l0, l1, h = 2.6) {
  const alongL = l1 - l0 > f1 - f0;
  const [a, b] = alongL ? [l0, l1] : [f0, f1];
  for (let q = a; q < b - 0.08; q += 0.4) {
    const e = Math.min(b, q + 0.38);
    if (alongL) kit.hedge(f0, f1, q, e, h);
    else kit.hedge(q, e, l0, l1, h);
  }
}

export function renderTower(o) {
  const level = Math.min(o.level || 1, 3);
  const tier3 = level >= 3;
  const floors = level >= 3 ? 11 : level >= 2 ? 8 : 5;
  const floorH = 5;
  const c = setup(o, floors * floorH + 30);
  const { kit, ck, pk, body } = c;
  const { at, snowAt, pave, fl, box, lightPool, prop } = kit;
  const { on, lOf, fOf, roofTop, sk } = ck;
  const { gk } = pk;
  const rich = c.S >= 4;
  const kind = (o.kind || 0) % 4;
  const lot = (o.lot || 0) % 4;
  const st = TOWER_STYLES[kind];

  // suelo: plaza de acceso, céspedes y acera
  c.ground.floor(0, 4, 0, 4, 0, kit.lawnShade);
  const plaza = sk.slabs('#d6d0c4', 3.4, 0.95);
  fl(0.7, 3.72, 0.75, 2.85, plaza);
  if (lot === 1) ck.parking(2.9, 3.68, 2.95, 3.9, true);
  else {
    // jardín de vecinos: sendero de lajas, parterre curvo y bancos
    const trail = sk.curve([[1.95, 2.85], [2.1, 3.3], [2.7, 3.5], [3.3, 3.35], [3.72, 3.3]], 8);
    fl(1.8, 3.72, 2.85, 3.9, (u, v, z, x, y) => {
      if (sk.near(trail, fOf(u, v), lOf(u, v)) > 0.13) return null;
      if (snowAt(x, y, 0.9)) return SNOW.light;
      const [a, b] = [Math.floor(fOf(u, v) * 9 + (Math.floor(lOf(u, v) * 9) % 2) * 0.5), Math.floor(lOf(u, v) * 9)];
      const joint = (fOf(u, v) * 9 + (b % 2) * 0.5) % 1 < 0.14 || (lOf(u, v) * 9) % 1 < 0.14;
      return joint ? sk.tone('#7f9a5a', 1.6, x, y) : sk.tone('#bdb6a6', 2 + hash01(a, b, c.seed + 88) * 1.4, x, y);
    });
    gk.curvedBed([[2.55, 3.12], [2.95, 3.08], [3.3, 3.02]], 0.11, lot === 2 ? ['#e8578a', '#f8fafc', '#e8578a'] : lot === 3 ? ['#8a5ac2', '#f8fafc', '#8a5ac2'] : ['#d9453a', '#e8a22c', '#f8fafc']);
    if (lot === 2) gk.curvedBed([[2.5, 3.72], [3.0, 3.76], [3.45, 3.68]], 0.1, ['#e8a22c', '#d9453a', '#8a5ac2']);
  }
  pool(c, 0.75, 1.5, 3.12, 3.62);
  hedgeRun(kit, 0.12, lot === 1 ? 2.8 : 3.6, 3.86, 3.95);
  hedgeRun(kit, 0.12, 0.2, 2.95, 3.84);
  hedgeRun(kit, 1.78, 1.86, 3.05, 3.84);
  hedgeRun(kit, 2.75, 3.6, 0.3, 0.38);
  hedgeRun(kit, 0.12, 0.2, 0.2, 2.6);
  fl(3.72, 4, 0, 4, pave(PAVE, (u, v) => (lOf(u, v) * 3) % 1 < 0.07, 0.9));
  fl(3.95, 4, 0, 4, () => hex('#e9edf2'));
  kit.apron();

  const T = {
    key: 1, F0: 0.95, F1: 2.55, L0: 1.0, L1: 2.6, h: floors * floorH, floorH,
    wall: ramp(st.wall), tex: st.tex, win: st.win, pitch: st.pitch, frame: ramp(st.frame), cornice: ramp(st.cornice),
    roofColor: ramp('#9ca3af'), feats: [], bands: [], groundFloor: false,
  };
  if (st.crown === 'helipad') T.pad = [1.75, 1.8, 0.5, false];
  // zócalo oscuro con escaparates en los que se ve el interior iluminado
  const shopFront = (p, z, dk) => {
    const v = dk ? 1.2 : 2.2;
    if (z < 0.9 || z > floorH - 0.8 || (p * 16) % 6 < 0.7) return sk.tone('#47525f', z > floorH - 0.35 ? v + 1.2 : v, 0, 0);
    if (z > floorH - 1.5) return sk.tone('#5f7f96', v + 0.6, 0, 0);
    const n = hash01(Math.floor(p * 40), Math.floor(z * 1.4), c.seed + 98);
    if (!ck.lit) return sk.tone('#46586a', v, 0, 0);
    const warm = mix(hex('#c9a05e'), hex('#f0cf8c'), (z - 0.9) / 3);
    const inside = z < 2.4 && n < 0.45 ? mix(warm, hex(['#6b4427', '#a5553a', '#4f6f5a'][Math.floor(n * 7) % 3]), 0.7) : warm;
    const glare = ((p * 16 + z * 0.8) % 9) < 1.2;
    return o.night ? mix(inside, hex('#ffe9ad'), 0.5) : mix(inside, hex(glare ? '#d7ecf5' : '#6f98b0'), glare ? 0.6 : dk ? 0.42 : 0.3);
  };
  // planta baja: vestíbulo acristalado a la calle y, en la de arenisca, locales con toldo en el lateral
  T.feats.push({ face: 'front', p0: 1.55, p1: 2.05, z0: 0, z1: 4.2, draw: ck.gdoor(ramp(st.frame)) });
  T.feats.push({
    face: 'front', p0: T.L0, p1: T.L1, z0: 0, z1: floorH, draw: (p, z, dk) => {
      // resto de la planta baja: escaparate de vidrio sobre zócalo
      return shopFront(p, z, dk);
    },
  });
  T.feats.push({
    face: 'side', p0: T.F0, p1: T.F1, z0: 0, z1: floorH, draw: (p, z, dk) => {
      return shopFront(p, z, dk);
    },
  });
  if (st.win === 'band') T.bands.push(...Array.from({ length: floors }, (_, k) => [k * floorH, k * floorH + 1.2, hex(st.bandWall)]));

  prop(1.75, 1.8, () => {
    ck.block(T);
    // pilastras verticales de la torre de hormigón
    if (st.pilasters) {
      const pl = ramp(st.pilasters);
      for (let l = T.L0 + 0.2; l < T.L1 - 0.05; l += 0.4) box(T.F1, T.F1 + 0.05, l - 0.03, l + 0.03, floorH, T.h, pl, { top: roofTop(pl) });
      for (let f = T.F0 + 0.2; f < T.F1 - 0.05; f += 0.4) box(f - 0.03, f + 0.03, T.L1, T.L1 + 0.05, floorH, T.h, pl, { top: roofTop(pl) });
    }
    /** Vida en el balcón: macetas que cuelgan, toldo o ropa tendida según el vecino. */
    const dressBalcony = (face, p, z, i) => {
      const n = hash01(i, 5, c.seed + 85);
      const P = (q, out, h) => (face === 'front' ? sk.P(T.F1 + out, p + 0.28 * q, z + h) : sk.P(p + 0.28 * q, T.L1 + out, z + h));
      const v = face === 'front' === (c.front === 'u') ? 1.4 : 2.5;
      if (n < 0.5 && c.look.snow < 0.6) {
        const leaf = c.look.cover > 0.35 ? '#4b9146' : '#8a7a4a';
        for (const q of n < 0.22 ? [0.15, 0.4, 0.65, 0.88] : [0.2, 0.82]) {
          for (let k = 0; k < 9; k++) {
            const [a, b] = [hash01(i, k, seedB + Math.round(q * 9)), hash01(k, i, seedB + 3)];
            const [x, y] = P(q, 0.1, 2.5);
            const pt = [x + (a - 0.5) * 2.6, y - 1 + (b - 0.35) * (n < 0.22 ? 3.4 : 2.2)];
            sk.wire(pt, pt, k === 8 && c.look.cover > 0.35 ? hex(['#e8578a', '#e8a22c', '#d9453a'][i % 3]) : sk.tone(leaf, v - 0.8 + a * 2, 0, 0), 3);
          }
        }
      } else if (n > 0.86 && ck.lit && !o.night) {
        sk.wire(P(0.04, 0.12, 3.4), P(0.96, 0.12, 3.4), hex('#d7dde4'), 1);
        ['#e8578a', '#5f9fd9', '#e8b93a', '#f4f4f0'].forEach((col, k) => { const [x, y] = P(0.16 + k * 0.22, 0.12, 3.3); sk.wire([x, y], [x, y + 1.5], sk.tone(col, v + 0.6, 0, 0), 4); });
      } else if (n > 0.62 && n < 0.76) {
        const col = ['#d9704a', '#4f9a8f', '#d9a33a'][i % 3];
        const pts = face === 'front' ? [kit.sv(T.F1, p - 0.02, z + 5), kit.sv(T.F1, p + 0.3, z + 5), kit.sv(T.F1 + 0.13, p + 0.3, z + 3.7), kit.sv(T.F1 + 0.13, p - 0.02, z + 3.7)] : [kit.sv(p - 0.02, T.L1, z + 5), kit.sv(p + 0.3, T.L1, z + 5), kit.sv(p + 0.3, T.L1 + 0.13, z + 3.7), kit.sv(p - 0.02, T.L1 + 0.13, z + 3.7)];
        body.surface(pts, (u, vv, zz, x, y) => sk.tone(Math.floor((face === 'front' ? lOf(u, vv) : fOf(u, vv)) * 26) % 2 ? '#f7f0e2' : col, v + 0.7, x, y));
      }
    };
    const seedB = c.seed + 86;
    // balcones alternos con barandilla de vidrio en la torre de hormigón
    if (st.pilasters) {
      const slab = ramp('#f1f5f9');
      const glass = ramp('#8ec3e6');
      for (let k = 1; k < floors; k++) {
        const z = k * floorH;
        for (let n = k % 2; n < 3; n += 2) {
          const l = T.L0 + 0.26 + n * 0.4;
          box(T.F1, T.F1 + 0.14, l, l + 0.28, z, z + 0.7, slab, { top: roofTop(slab) });
          box(T.F1 + 0.12, T.F1 + 0.14, l, l + 0.28, z + 0.7, z + 2.2, glass, { top: () => slab.light });
          const f = T.F0 + 0.26 + n * 0.4;
          box(f, f + 0.28, T.L1, T.L1 + 0.14, z, z + 0.7, slab, { top: roofTop(slab) });
          box(f, f + 0.28, T.L1 + 0.12, T.L1 + 0.14, z + 0.7, z + 2.2, glass, { top: () => slab.light });
          if (rich) { dressBalcony('front', l, z, k * 7 + n); dressBalcony('side', f, z, k * 11 + n + 3); }
        }
      }
    } else if (rich && kind !== 2) {
      // balcones de forja en las torres de ladrillo y arenisca
      const slab = ramp(st.cornice);
      for (let k = 1; k < floors; k++) for (let n = (k + 1) % 2; n < 3; n += 2) {
        const z = k * floorH;
        const l = T.L0 + 0.16 + n * 0.46;
        const f = T.F0 + 0.16 + n * 0.46;
        const rail = (P) => { for (let i = 0; i <= 8; i++) sk.wire(P(i / 8, 0.7), P(i / 8, 2.4), hex('#2f3640'), 1); sk.wire(P(0, 2.4), P(1, 2.4), hex('#4a5563'), 2); };
        box(T.F1, T.F1 + 0.13, l, l + 0.28, z, z + 0.7, slab, { top: roofTop(slab) });
        dressBalcony('front', l, z, k * 7 + n);
        rail((q, h) => sk.P(T.F1 + 0.125, l + 0.28 * q, z + h));
        box(f, f + 0.28, T.L1, T.L1 + 0.13, z, z + 0.7, slab, { top: roofTop(slab) });
        dressBalcony('side', f, z, k * 11 + n + 3);
        rail((q, h) => sk.P(f + 0.28 * q, T.L1 + 0.125, z + h));
      }
    }
    // marquesina del vestíbulo, de listones sobre postes de acero
    for (const l of [1.45, 2.15]) box(T.F1 + 0.36, T.F1 + 0.4, l - 0.02, l + 0.02, 0, 4.4, ramp('#47525f'));
    box(T.F1, T.F1 + 0.42, 1.42, 2.18, 4.4, 5.2, ramp('#47525f'), {
      top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : Math.min(fOf(u, v) - T.F1, T.F1 + 0.42 - fOf(u, v), lOf(u, v) - 1.42, 2.18 - lOf(u, v)) < 0.03 ? sk.tone('#47525f', 2.8, x, y) : sk.tone('#a9743f', (lOf(u, v) * 14) % 1 < 0.14 ? 0.8 : 2.8, x, y)),
    });
    for (const [a, b] of [[1.05, 1.36], [2.24, 2.55]]) box(T.F1 + 0.04, T.F1 + 0.18, a, b, 0, 1.8, ramp('#cfc8b8'), { top: (u, v, z, x, y) => (snowAt(x, y, 1) ? SNOW.light : gk.boxwood(2.6, x, y)) });
    if (st.awning) {
      for (let f = T.F0 + 0.15; f < T.F1 - 0.2; f += 0.5) {
        box(f, f + 0.4, T.L1, T.L1 + 0.15, 3.6, 4.4, ramp(st.awning), {
          left: (u, v) => (Math.floor(fOf(u, v) * 16) % 2 ? WHITE.light : ramp(st.awning).mid),
          right: (u, v) => (Math.floor(fOf(u, v) * 16) % 2 ? WHITE.mid : ramp(st.awning).dark),
          top: roofTop(ramp(st.awning)),
        });
      }
    }
    // remate de la azotea según el diseño
    const z = T.h;
    if (tier3 && st.crown !== 'helipad') {
      // ático de cristal con terraza
      const P = { key: 2, F0: 1.05, F1: 1.85, L0: 1.1, L1: 2.0, z0: z, h: z + 5, floorH: 5, wall: ramp('#dbeafe'), tex: 'panel', win: 'curtain', pitch: 3, frame: ramp('#e2e8f0'), cornice: ramp('#f8fafc'), roofColor: ramp('#cbd2da'), feats: [] };
      ck.block(P);
      for (const [f, l] of [[2.3, 1.3], [2.3, 2.3], [2.0, 2.4]]) pk.planter(f, l, 0.1, 0.1, 1);
    }
    if (st.crown === 'garden') {
      if (!tier3) {
        // jardín de azotea: césped, tarima, jardineras de madera y pérgola con mesa
        const lawn = ramp('#6fae5a');
        const deck = ramp('#b98a5a');
        const deckTop = (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : sk.tone('#b98a5a', (fOf(u, v) * 14) % 1 < 0.14 ? 1.2 : 2.8, x, y));
        box(1.5, 2.45, 1.1, 2.45, z, z + 0.5, lawn, { top: (u, v, zz, x, y) => { const l = lOf(u, v); return l > 1.68 && l < 1.86 ? deckTop(u, v, zz, x, y) : kit.lawnShade(u, v, zz, x, y); } });
        box(1.55, 2.0, 1.12, 1.66, z + 0.5, z + 0.8, deck, { top: deckTop });
        for (const [f, l] of [[1.1, 1.15], [1.1, 1.55]]) ck.hvac(f, l, z, 0.11);
        const [ax, ay] = at(1.15, 1.9, z);
        body.rect(ax, ay - 9, 1, 9, STEEL.dark);
        body.rect(ax - 2, ay - 9, 5, 1, STEEL.mid);
        body.rect(ax - 1, ay - 7, 3, 1, STEEL.mid);
      }
      if (kit.near) ck.topping((r) => [r.hut(1.25, 2.25, z, st.cornice)]);
      else box(1.05, 1.45, 2.05, 2.45, z, z + 4, ramp(st.cornice), { top: roofTop(ramp(st.cornice)) });
      if (!tier3) {
        const bed = (f0, f1, l0, l1, green) => box(f0, f1, l0, l1, z + 0.5, z + 2.3, ramp('#8a5a34'), {
          top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : Math.min(fOf(u, v) - f0, f1 - fOf(u, v), lOf(u, v) - l0, l1 - lOf(u, v)) < 0.02 ? sk.tone('#8a5a34', 3, x, y) : green ? gk.boxwood(2.5, x, y) : gk.bloom(['#e8578a', '#f8fafc', '#e8a22c', '#d9453a'][Math.floor((fOf(u, v) + lOf(u, v)) * 7) % 4], x, y)),
        });
        bed(1.52, 2.02, 1.95, 2.07);
        // pérgola
        box(1.72, 1.84, 1.32, 1.46, z + 0.8, z + 2.4, ramp('#efe9dc'));
        for (const [f, l] of [[1.58, 1.16], [1.58, 1.62], [1.97, 1.16], [1.97, 1.62]]) box(f - 0.015, f + 0.015, l - 0.015, l + 0.015, z + 0.8, z + 6.4, ramp('#8a5a34'));
        for (let f = 1.55; f < 2.02; f += 0.075) box(f, f + 0.025, 1.1, 1.68, z + 6.4, z + 7, ramp('#8a5a34'), { top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : hash01(x >> 2, y >> 2, c.seed + 91) < c.look.cover * 0.5 ? gk.boxwood(2.6, x, y) : sk.tone('#a9743f', 2.9, x, y)) });
        bed(2.08, 2.2, 1.14, 1.62, true);
        bed(2.3, 2.42, 1.14, 1.64);
        bed(2.3, 2.42, 1.9, 2.42);
        for (const [f, l] of [[1.62, 2.32], [2.16, 2.34], [2.12, 1.98]]) gk.clipped(f, l, z + 0.5, [[0, 0.06], [1.4, 0.085], [2.8, 0.06], [3.6, 0.02]], '#4b8f3f', false);
      }
    } else if (st.crown === 'tank') {
      // depósito de agua de madera con aros sobre castillete
      const [wf, wl] = tier3 ? [2.2, 1.35] : [1.4, 1.4];
      sk.lattice(wf, wl, z, 5, 0.15, 0.15, '#6b7684', 5, 3);
      sk.vat(wf, wl, z + 5, 0.21, 7, '#9a7048', { cap: 'cone', ribs: 'boards', roof: '#5f5a55', capH: 3.4 });
      const [x, y] = at(wf, wl, z + 15);
      body.rect(x, y - 1, 1, 2, ramp('#57534e').dark);
      sk.turbine(1.35, 2.3, z, 0.08);
      ck.hvac(2.15, 2.2, z, 0.14);
    } else if (st.crown === 'antenna') {
      ck.hvac(2.1, 2.1, z, 0.15);
      ck.radioMast(1.3, 1.35, z, 10);
      const [x, y] = at(1.6, 1.2, z);
      body.disk(x - 2, y - 5, 2, ramp('#f1f5f9'));
    } else {
      ck.hvac(1.2, 2.35, z, 0.12);
    }
    if (on) {
      const [x, y] = at(T.F1, T.L1, T.h);
      body.set(x, y - 1, hex('#ef4444'));
    }
  });
  if (on) lightPool(2.8, 1.8, 16, 0.4);

  // patio
  for (const [f, l] of [[0.5, 0.5], [3.3, 0.62], [0.42, 3.7], [3.3, 2.62], [1.4, 0.5]]) kit.tree(f, l, 4, false);
  if (lot !== 1) { kit.tree(2.2, 3.7, 5, false); pk.bench(3.1, 3.66, false); pk.lamp(2.35, 3.05, 9); }
  for (const f of [1.1, 1.75, 2.4]) gk.shrub(f, 2.72, 0.07, 3.6);
  if (lot === 0 || lot === 2) { pk.bench(3.2, 1.0); pk.bench(3.2, 2.5); }
  if (lot === 1) {
    for (let i = 0; i < 2; i++) if (hash01(c.seed, i, 80) < 0.7) kit.car(3.3, 3.14 + i * 0.38, CAR_COLORS[Math.floor(hash01(c.seed, i, 81) * CAR_COLORS.length)]);
  }
  if (lot === 3) { kit.bikeRack(3.1, 1.0); kit.bikeRack(3.1, 2.6); }
  kit.lamp(3.62, 0.85, 14);
  kit.lamp(3.62, 2.75, 14);
  ck.people(2.7, 3.6, 1.2, 2.4, 3, 1);

  kit.drawProps(() => true);
  void shade; void WOOD; void snowAt;
  return ck.finish(c.W, c.H, c.ox, c.oy, [], T.h + 8);
}

// ---------------------------------------------------------------------------
// Vivienda social: bloque en L con balcones hacia el patio
// ---------------------------------------------------------------------------

export function renderSocial(o) {
  const level = Math.min(o.level || 1, 3);
  const tier3 = level >= 3;
  const floors = level >= 3 ? 10 : level >= 2 ? 7 : 4;
  const floorH = 5;
  const c = setup(o, floors * floorH + 22);
  const { kit, ck, pk, body } = c;
  const { at, snowAt, pave, fl, box, lightPool, prop } = kit;
  const { on, lit, lOf, fOf, roofTop } = ck;
  const kind = (o.kind || 0) % 3;
  const lot = (o.lot || 0) % 4;
  const st = SOCIAL_STYLES[kind];
  const night = !!o.night;

  c.ground.floor(0, 4, 0, 4, 0, kit.lawnShade);
  const tiles = pave(ramp('#d6d0c4'), (u, v) => (fOf(u, v) * 4) % 1 < 0.04 || (lOf(u, v) * 4) % 1 < 0.04, 0.95);
  // patio interior
  const Y = [1.45, 3.65, 1.45, 3.75];
  if (st.yard === 'parking') {
    ck.parking(Y[0], Y[1], Y[2], Y[3], true);
  } else {
    fl(Y[0], Y[1], Y[2], Y[3], kit.lawnShade);
    fl(Y[0], Y[0] + 0.3, Y[2], Y[3], tiles); // acera junto a los portales
    fl(Y[0], Y[1], Y[2], Y[2] + 0.3, tiles);
  }
  fl(3.72, 4, 0, 4, pave(PAVE, (u, v) => (lOf(u, v) * 3) % 1 < 0.07, 0.9));
  fl(3.95, 4, 0, 4, () => hex('#e9edf2'));
  kit.apron();

  const wall = ramp(st.wall);
  const base = (over) => ({
    floorH, wall, tex: 'panel', win: 'punched', pitch: 5, frame: ramp('#f5f1e8'), cornice: ramp('#e5e7eb'),
    roofColor: ramp(st.roof), feats: [], bands: [], ...over,
  });
  const A = base({ key: 1, F0: 0.35, F1: 1.35, L0: 0.35, L1: 3.75, h: floors * floorH });
  const B = base({ key: 2, F0: 1.35, F1: 3.1, L0: 0.35, L1: 1.35, h: floors * floorH });
  if (tier3) {
    A.solar = [0.45, 1.25, 0.45, 2.2];
    B.green = true;
  }
  // portales en planta baja
  A.feats.push({ face: 'front', p0: 2.2, p1: 2.45, z0: 0, z1: 4, draw: ck.gdoor(ramp('#7c5a3a')) });
  B.feats.push({ face: 'side', p0: 2.1, p1: 2.35, z0: 0, z1: 4, draw: ck.gdoor(ramp('#7c5a3a')) });

  /** Balcón con barandilla de color, macetas y algo de ropa tendida. */
  const balcony = (face, p, z, i) => {
    const col = ramp(st.balcony[i % st.balcony.length]);
    const slab = ramp('#e5e7eb');
    const n = hash01(i, Math.round(z), c.seed + 85);
    if (face === 'front') {
      const F = A.F1;
      box(F, F + 0.13, p - 0.16, p + 0.16, z, z + 0.4, slab, { top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : slab.light) });
      box(F + 0.11, F + 0.13, p - 0.16, p + 0.16, z + 0.4, z + 2.2, col, { top: roofTop(col) });
      if (n < 0.45) { const [x, y] = at(F + 0.12, p - 0.08, z + 2.2); body.rect(x, y - 1, 2, 1, hex('#4f9a45')); }
      else if (n < 0.65 && lit) { const [x, y] = at(F + 0.12, p + 0.05, z + 3.2); body.rect(x, y, 1, 2, hex(['#f472b6', '#60a5fa', '#facc15'][i % 3])); }
    } else {
      const L = B.L1;
      box(p - 0.16, p + 0.16, L, L + 0.13, z, z + 0.4, slab, { top: (u, v, zz, x, y) => (snowAt(x, y, 1) ? SNOW.light : slab.light) });
      box(p - 0.16, p + 0.16, L + 0.11, L + 0.13, z + 0.4, z + 2.2, col, { top: roofTop(col) });
      if (n < 0.45) { const [x, y] = at(p - 0.08, L + 0.12, z + 2.2); body.rect(x, y - 1, 2, 1, hex('#4f9a45')); }
    }
  };
  // el ala del fondo se dibuja primero; la lateral, delante
  prop(0.6, 0.6, () => {
    ck.block(A);
    ck.hvac(0.8, 3.3, A.h, 0.13);
    if (!tier3) ck.topping((r) => [r.hut(0.82, 1.55, A.h, '#d9cbb8'), r.skylight(0.85, 2.5, A.h, 0.14, 0.24), r.vent(0.55, 2.05, A.h, 3.5), r.vent(0.55, 2.95, A.h, 3.5), r.hatch(1.1, 2.92, A.h), r.dish(0.6, 0.65, A.h, 2.2)]);
    let i = 0;
    for (let k = 1; k < floors; k++) for (let l = 1.65; l < 3.6; l += 0.55) balcony('front', l, k * floorH + 0.3, i++);
  });
  prop(1.5, 0.9, () => {
    ck.block(B);
    let i = 0;
    for (let k = 1; k < floors; k++) for (let f = 1.75; f < 3.0; f += 0.55) balcony('side', f, k * floorH + 0.3, i++ + 7);
    // chimeneas de ventilación (con vaho en invierno)
    const [x, y] = at(2.6, 0.7, B.h);
    if (kit.near && !tier3) ck.topping((r) => [r.hut(1.7, 0.72, B.h, '#d9cbb8'), r.chiller(2.3, 0.95, B.h, 1), r.vent(2.6, 0.7, B.h, 3), r.hatch(2.82, 1.05, B.h)]);
    else body.rect(x, y - 3, 1, 3, STEEL.mid);
  });

  // patio según el diseño
  if (st.yard === 'play') {
    fl(2.2, 3.2, 2.0, 3.3, pk.softGround);
    pk.swings(2.6, 2.4);
    pk.slide(2.55, 2.95);
    pk.bench(2.0, 2.0);
  } else if (st.yard === 'parking') {
    for (let i = 0; i < 5; i++) {
      const l = Y[2] + 0.19 + i * 0.38;
      if (l > Y[3] - 0.15) break;
      if (hash01(c.seed, i, 82) < (night ? 0.8 : 0.5)) kit.car(2.0, l, CAR_COLORS[Math.floor(hash01(c.seed, i, 83) * CAR_COLORS.length)]);
    }
  } else {
    // huerto vecinal en bancales
    for (let i = 0; i < 3; i++) {
      const f0 = 2.0 + i * 0.4;
      fl(f0, f0 + 0.28, 2.0, 3.4, (u, v, z, x, y) => {
        if (snowAt(x, y, 1)) return SNOW.light;
        if (c.look.cover > 0.4 && (lOf(u, v) * 8) % 1 < 0.6 && hash01(x, y, c.seed + 86) < 0.75) return hash01(x, y, c.seed + 87) < 0.15 ? hex('#ef4444') : hex('#4f9a45');
        return hex('#6b4f33');
      });
      prop(f0 + 0.14, 2.7, () => box(f0, f0 + 0.28, 2.0, 3.4, 0, 0.8, WOOD, { top: () => null }));
    }
  }
  for (const [f, l] of [[3.45, 0.4], [3.4, 3.7], [0.25, 3.85]]) kit.tree(f, l, 4, false);
  if (lot === 1) { pk.bench(3.3, 2.0); pk.bench(3.3, 2.8); }
  if (lot === 2) kit.bikeRack(1.7, 3.45);
  if (lot === 3) {
    for (const [l, col] of [[2.0, '#16a34a'], [2.3, '#2563eb'], [2.6, '#facc15']]) {
      prop(3.45, l, () => box(3.35, 3.55, l - 0.1, l + 0.1, 0, 4, ramp(col), { top: roofTop(ramp(col)) }));
    }
  }
  kit.lamp(3.62, 1.2, 14);
  kit.lamp(3.62, 3.0, 14);
  ck.people(1.6, 3.4, 1.6, 3.5, 4, 2);
  if (on) { lightPool(1.6, 2.3, 12, 0.35); lightPool(2.2, 1.6, 12, 0.35); }

  kit.drawProps(() => true);
  // vaho de la ventilación en invierno
  const emitters = [];
  if (c.look.snow > 0.3 && lit) {
    const [x, y] = at(2.6, 0.7, B.h + 3);
    emitters.push({ x: x - c.ox, y: y - c.oy });
  }
  void shade;
  return ck.finish(c.W, c.H, c.ox, c.oy, emitters, A.h + 4);
}
