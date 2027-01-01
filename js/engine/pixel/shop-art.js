/**
 * TIENDA DE BARRIO EN PIXEL ART (comercio pequeño, 2×2)
 *
 * Igual que las casas, se dibuja en dos capas del mismo tamaño y origen:
 *   - suelo:   pavimento con juntas, acera y bordillo, plazas de aparcamiento con sus rayas, zona de
 *              carga, jardineras, charcos de luz por la noche. Nunca se vuelve translúcido.
 *   - volumen: el local (fachada con escaparate, puerta, toldo a rayas, rótulo), azotea y los objetos
 *              del lote (género en la acera, mesas, bancos, bicis, farola, árboles, coches y furgoneta).
 *
 * Variación: 4 diseños (verdulería, panadería, floristería, kiosco) × 4 lotes (estacionamiento lateral,
 * terraza con mesas, carga y descarga, bicis y jardinera) × 3 niveles × 2 orientaciones, más estados
 * (de noche, desgastada, cerrada, sin servicio) y estación del año.
 *   Nivel 1: local de una planta · Nivel 2: más alto, con rótulo, terraza en la azotea y toldo lateral ·
 *   Nivel 3: dos plantas con balcón, rótulo sobre el tejado y más aparcamiento.
 */

import { PixelCanvas, hex, mix, shade, ramp, hash01, atDepth } from './pixel-canvas.js';
import { stampCar } from './car-model.js';
import { snowOnPixel } from './ground-hd.js';
import { drawWildTree } from './trees-hd.js';
import { parasolTop, foliage, trunk, parkedCar, slats } from './detail-kit.js';
import { textHit, textWidth } from './lot-kit.js';
import { createDiorama } from './diorama-kit.js';
import { createLotKit } from './lot-kit.js';
import { createDressing } from './dress-kit.js';
import { addLamp } from './night-glow.js';
import { toneRamp, toneAt, toneBand } from './hi-bit.js';
import { drive, inTheWay, noCar, paintDrive } from './parking-plan.js';

export const SHOP_LOT_DESIGNS = ['Estacionamiento lateral', 'Terraza con mesas', 'Carga y descarga', 'Bicis y jardinera'];
export const SHOP_KINDS = ['Verdulería', 'Panadería', 'Floristería', 'Kiosco'];

const WHITE = ramp('#f1f5f9');
const WOOD = ramp('#8a5a2b');
const PAVE = ramp('#cdd3dc');
const ASPHALT = ramp('#5b6574');
const SNOW = ramp('#eef4fb');
const STEEL = ramp('#94a3b8');
const BIN = ramp('#2f855a');
const SOIL = ramp('#7a5638');
const CAR_COLORS = ['#d04a40', '#4577c4', '#e8bc3c', '#e2e8f0', '#3a9080', '#8a93a3', '#46536a'];
const LEAF_STOPS = [hex('#3f9e55'), hex('#d9b73a'), hex('#d27a2a'), hex('#b04a34')];
const GOODS = [
  ['#ef4444', '#f97316', '#84cc16', '#facc15'], // verduras y frutas
  ['#c68642', '#e0a25a', '#a0622d', '#f1c27d'], // pan
  ['#f472b6', '#c084fc', '#facc15', '#fb7185'], // flores
  ['#38bdf8', '#f87171', '#facc15', '#e2e8f0'], // prensa y revistas
];

const SHOP_NAMES = ['FRUTAS', 'PAN', 'FLORES', 'KIOSCO'];

const lerpStops = (stops, t) => {
  const p = Math.max(0, Math.min(0.999, t)) * (stops.length - 1);
  const i = Math.floor(p);
  return mix(stops[i], stops[i + 1], p - i);
};

/**
 * @param {object} o
 * @param {number} o.kind       0–3 (verdulería, panadería, floristería, kiosco)
 * @param {string[]} o.walls    colores de tapa, cara izquierda y derecha
 * @param {string} o.accent     color del toldo y el rótulo
 * @param {number} o.lot        0–3 diseño del lote
 * @param {number} o.level      1–3
 * @param {number} o.rotation   la paridad decide qué cara mira a la calle
 * @param {boolean} o.night
 * @param {number} o.wear       desgaste 0–100
 * @param {boolean} o.closed
 * @param {boolean} o.suspended
 * @param {object} o.season     { snow, cover, tint, lawn }
 * @param {number} o.seed
 */
export function renderShop(o) {
  const w = 2;
  const level = o.level || 1;
  const tier2 = level >= 2;
  const tier3 = level >= 3;
  const wallH = [18, 22, 34][Math.min(level, 3) - 1];
  const night = !!o.night;
  const seed = o.seed || 0;
  const wear = o.wear || 0;
  const kind = (o.kind || 0) % 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const lotDesign = (o.lot || 0) % 4;
  const lawn = look.lawn.concat(255);
  const rampT = ramp(o.walls[0]);
  const rampL = ramp(o.walls[1]);
  const rampR = ramp(o.walls[2]);
  const accent = ramp(o.accent || '#f59e0b');
  const frontRamp = front === 'u' ? rampR : rampL;
  const sideRamp = front === 'u' ? rampL : rampR;
  const goods = GOODS[kind].map(hex);

  const W = 32 * w + 8;
  const H = 16 * w + wallH + 14 + 22 + 3;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const S = o.S || 1; // densidad de detalle: 1, 2 o 4 píxeles reales por píxel lógico
  const hd = S >= 2; // Alto
  const uhd = S >= 4; // Ultra
  const pt = 1 / S;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const emitters = [];
  const kit8 = S >= 8 ? createLotKit({ ground, body, front: (o.rotation || 0) % 2 === 0 ? 'u' : 'v', seed: o.seed || 0, look, night, suspended: o.suspended, closed: o.closed }) : null;

  // Geometría: el local ocupa el fondo de la parcela; delante queda el frontis y la acera; al lado, el aparcamiento
  const F0 = 0.05;
  const F1 = 1.05;
  const L0 = 0.05;
  const L1 = 1.42;
  const Wf = (L1 - L0) * 16;
  const uv = (f, l) => (front === 'u' ? [f, l] : [l, f]);
  const sv = (f, l, z) => { const [u, v] = uv(f, l); return [u, v, z]; };
  const lat = (a) => (front === 'u' ? L1 - a / 16 : L0 + a / 16); // lateral a `a` px del borde de la fachada
  const aF = (u, v) => (front === 'u' ? (L1 - v) * 16 : (u - L0) * 16);
  const aS = (u, v) => (front === 'u' ? (u - F0) * 16 : (v - F0) * 16);
  const sidewalkF = 1.74;

  const snowAt = (x, y, k = 1, s = 5) => snowOnPixel(x, y, look.snow * k, seed + s, S >= 4);
  const pave = (rp, joint, k = 0.85) => (u, v, z, x, y) => {
    let col = hash01(x, y, seed + 3) < 0.06 ? rp.light : rp.mid;
    if (joint && joint(u, v)) col = rp.dark;
    if (uhd && kind === 0) {
      // losas con tono propio y un canto iluminado junto a cada junta
      const t = toneRamp(rp.mid);
      const tile = hash01(Math.floor(u * 2), Math.floor(v * 2), seed + 4);
      col = joint && joint(u, v) ? t[1] : joint && (joint(u - 0.03, v) || joint(u, v - 0.03)) ? t[3] : tile < 0.3 ? mix(t[2], t[1], 0.18) : t[2];
    }
    if (snowAt(x, y, k)) col = !uhd && hash01(x, y, seed + 6) < 0.18 ? hex('#cfe3f3') : SNOW.light;
    return col;
  };
  const fl = (f0, f1, l0, l1, fn, g = ground) => {
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    g.floor(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), 0, fn);
  };
  const box = (f0, f1, l0, l1, z0, z1, rp, fns) => {
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    body.box(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), z0, z1, rp, fns);
  };
  const frontBox = (f0, f1, l0, l1, z0, z1, rp, fns) => {
    box(f0, f1, l0, l1, z0, z1, rp, front === 'u'
      ? { right: fns.front, left: fns.side, top: fns.top }
      : { left: fns.front, right: fns.side, top: fns.top });
  };
  const at = (f, l, z = 0) => { const [u, v] = uv(f, l); return body.project(u, v, z); };

  // -------------------------------------------------------------------------
  // SUELO
  // -------------------------------------------------------------------------

  ground.floor(0, w, 0, w, 0, pave(PAVE, (u, v) => (u * 2) % 1 < 0.06 || (v * 2) % 1 < 0.06));
  // Acera y bordillo en el borde que da a la calle
  fl(sidewalkF, w, 0, w, pave(PAVE, (u, v) => ((front === 'u' ? v : u) * 3) % 1 < 0.07, 0.9));
  fl(w - 0.05, w, 0, w, () => hex('#e9edf2'));
  paintDrive(fl, pave(ASPHALT, null, 0.55));

  // Pasos de peatones y bordes del local
  fl(F1, F1 + 0.04, L0, L1, () => PAVE.dark); // junta del frontis
  const lawnShade = (u, v, z, x, y) => {
    const n = hash01(x, y, seed);
    let col = n < 0.07 ? shade(lawn, 0.9) : lawn;
    if (look.tint > 0.55 && look.cover < 0.92 && hash01(x, y, seed + 9) < 0.05) col = lerpStops(LEAF_STOPS, 0.4 + hash01(x, y, seed + 2) * 0.6);
    if (snowAt(x, y, 1.04)) col = SNOW.light;
    return col;
  };

  // Plazas y zonas de carga
  const bay = (f0, f1) => {
    fl(f0, f1, 1.5, 1.95, pave(ASPHALT, null, 0.55));
  };
  const lineAt = (f) => fl(f, f + 0.03, 1.5, 1.95, (u, v, z, x, y) => (snowAt(x, y, 0.5) ? SNOW.light : WHITE.light));
  if (lotDesign === 0) {
    bay(0.35, 1.72);
    [0.35, 0.9, 1.45].forEach(lineAt);
  } else if (lotDesign === 1) {
    bay(0.35, 1.72);
    lineAt(0.35);
    lineAt(0.92);
  } else if (lotDesign === 2) {
    bay(0.2, 1.72);
    for (let f = 0.9; f < 1.7; f += 0.12) {
      fl(f, f + 0.05, 1.5, 1.95, (u, v, z, x, y) => (snowAt(x, y, 0.5) ? SNOW.light : hex('#eab308')));
    }
  } else if (!(uhd && kind === 0)) {
    fl(F1 + 0.08, 1.7, 0.05, 0.45, lawnShade);
    fl(F1 + 0.08, 1.7, 1.52, 1.92, lawnShade);
  }

  // -------------------------------------------------------------------------
  // OBJETOS DEL LOTE
  // -------------------------------------------------------------------------

  const props = [];
  const prop = (f, l, draw) => { const [u, v] = uv(f, l); props.push({ k: u + v, draw }); };

  const planter = (f, l, hs = 0.13) => box(f - hs, f + hs, l - hs, l + hs, 0, 3, WOOD, { top: () => SOIL.mid });
  const tree = (f, l, r) => inTheWay(f, l) || prop(f, l, () => {
    planter(f, l);
    const [x, y] = at(f, l, 3);
    if (S >= 4) { // de cerca, el mismo árbol del resto del mapa (con ramas desnudas y nieve en invierno)
      drawWildTree(ground, body, x, y, 0, (seed + Math.round(f * 97 + l * 53)) % 900, look, 0.72);
      return;
    }
    const th = hash01(Math.round(f * 10), Math.round(l * 10), seed + 21);
    const tt = Math.max(0, Math.min(1, look.tint * 1.35 - th * 0.35));
    const keepP = Math.max(0, Math.min(1, look.cover * 1.25 - th * 0.25));
    const keep = (px, py) => hash01(px, py, seed + 31) < keepP;
    const trunkH = 7;
    trunk(body, x, y, trunkH, WOOD);
    const cy = y - trunkH - r + 1;
    const rp = ramp(lerpStops(LEAF_STOPS, tt));
    foliage(body, x, cy, r, rp, keep, seed);
    foliage(body, x + Math.round(r * 0.55), cy + 1, Math.max(2, Math.round(r * 0.6)), rp, keep, seed + 1);
    if (keepP < 0.8) {
      body.line(x, y - trunkH, x - r, y - trunkH - r, WOOD.dark);
      body.line(x, y - trunkH, x + r - 1, y - trunkH - r + 1, WOOD.dark);
      body.line(x, y - trunkH, x, y - trunkH - r - 1, WOOD.dark);
    }
    if (look.snow > 0.05) {
      for (let dy = -r - 1; dy <= 0; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        if (body.isOpaque(x + dx, cy + dy) && hash01(x + dx, cy + dy, seed + 41) < look.snow * 0.85 && dy < 1) body.set(x + dx, cy + dy, SNOW.light);
      }
    }
  });

  const crate = (f, l, hs = 0.09, h = 3, withGoods = true) => prop(f, l, () => {
    box(f - hs, f + hs, l - hs, l + hs, 0, h, WOOD, {
      top: (u, v, z, x, y) => (snowAt(x, y, 0.9) ? SNOW.light : withGoods ? goods[Math.floor(hash01(x, y, seed + 15) * goods.length)] : WOOD.light),
    });
  });
  const buckets = (f, l) => prop(f, l, () => {
    for (let i = 0; i < 3; i++) {
      const [x, y] = at(f, l + (i - 1) * 0.16);
      body.rect(x - 1, y - 3, 3, 3, STEEL.mid);
      body.disk(x, y - 4, 2, ramp(GOODS[2][(i + seed) % 4]));
    }
  });
  const bench = (f, l) => prop(f, l, () => {
    box(f - 0.06, f + 0.06, l - 0.2, l + 0.2, 2, 3.5, WOOD);
    box(f - 0.08, f - 0.05, l - 0.2, l + 0.2, 3.5, 6.5, WOOD);
    box(f - 0.05, f + 0.05, l - 0.19, l - 0.15, 0, 2, STEEL);
    box(f - 0.05, f + 0.05, l + 0.15, l + 0.19, 0, 2, STEEL);
  });
  const sandwichBoard = (f, l) => prop(f, l, () => {
    const [x, y] = at(f, l);
    body.rect(x - 2, y - 6, 5, 6, ramp('#334155').mid);
    body.rect(x - 1, y - 5, 3, 3, hex('#e2e8f0'));
    body.set(x - 1, y - 5, accent.mid);
  });
  const bikeRack = (f, l) => inTheWay(f, l) || prop(f, l, () => {
    for (let i = 0; i < 3; i++) {
      const [x, y] = at(f, l + (i - 1) * 0.14);
      body.rect(x, y - 3, 1, 3, STEEL.mid);
      body.rect(x + 2, y - 3, 1, 3, STEEL.mid);
      body.rect(x, y - 4, 3, 1, STEEL.light);
    }
  });
  const bin = (f, l, rp = BIN) => prop(f, l, () => {
    box(f - 0.08, f + 0.08, l - 0.08, l + 0.08, 0, 6, rp);
    box(f - 0.09, f + 0.09, l - 0.09, l + 0.09, 6, 7, rp, { top: () => rp.light });
  });
  const car = (f, l, color) => noCar(f, l) || prop(f, l, () => {
    if (body.S >= 2) {
      parkedCar(body, ...uv(f, l), front === 'u' ? 'u' : 'v', color, { night: o.night, snow: look.snow > 0.4 });
      return;
    }
    const rp = ramp(color);
    box(f - 0.28, f + 0.28, l - 0.14, l + 0.14, 0, 3, rp);
    box(f - 0.14, f + 0.14, l - 0.11, l + 0.11, 3, 5, ramp('#9fc9e8'), { top: () => rp.light });
  });
  const van = (f, l) => prop(f, l, () => {
    if (body.S >= 2) {
      stampCar(body, ...uv(f, l), { type: 'van', dir: front === 'u' ? 0 : 1, color: '#eef2f7', night: o.night, lights: false, snow: look.snow > 0.4 });
      return;
    }
    box(f - 0.4, f + 0.4, l - 0.17, l + 0.17, 0, 6, WHITE);
    box(f + 0.2, f + 0.42, l - 0.15, l + 0.15, 1, 7, ramp('#cbd5e1'), { top: () => ramp('#9fc9e8').mid });
  });
  const table = (f, l, color) => prop(f, l, () => {
    const [x, y] = at(f, l);
    const own = Math.floor(hash01(Math.round(l * 100), seed, 45) * 9);
    const diner = (df, who) => { if (dio && busy) dio.person(...at(f + df, l), { sit: true, seed: own + who, ...(who ? { back: true, shirt: '#e8a22c' } : { shirt: '#2f6fd0', mirror: front === 'v' }) }); };
    const near = kit8 && kit8.near;
    if (near) near.sk.contact(f, l, 0.24, 0.26);
    if (near) near.stool(f - 0.16, l, 0, '#a9743f', -1);
    else box(f - 0.2, f - 0.12, l - 0.05, l + 0.05, 0, 2.5, WOOD);
    diner(-0.16, 0);
    if (near) near.roundTable(f, l);
    else {
      box(f - 0.025, f + 0.025, l - 0.025, l + 0.025, 0, 3, WOOD);
      box(f - 0.08, f + 0.08, l - 0.08, l + 0.08, 3, 4, WOOD);
    }
    if (near) near.stool(f + 0.16, l, 0, '#a9743f', 1);
    else box(f + 0.12, f + 0.2, l - 0.05, l + 0.05, 0, 2.5, WOOD);
    diner(0.16, 1);
    body.rect(x, y - 10, 1, 7, WHITE.dark);
    if (hd) parasolTop(body, (df, dl, z) => sv(f + df, l + dl, z), front, 11.5, 0.23, ramp(color), WHITE);
    else body.disk(x, y - 11, 4, ramp(color));
  });
  const newsStand = (f, l) => prop(f, l, () => {
    box(f - 0.1, f + 0.1, l - 0.16, l + 0.16, 0, 7, ramp('#475569'), {
      top: (u, v, z, x, y) => accent.mid,
      front: undefined,
    });
    const [x, y] = at(f, l, 7);
    for (let i = -3; i <= 3; i++) body.set(x + i, y - 1, goods[(i + 6) % goods.length]);
  });
  const pergola = (f, l0, l1) => {
    for (const l of [l0, l1]) {
      prop(f, l, () => {
        const [x, y] = at(f, l);
        body.rect(x, y - 12, 1, 12, WOOD.mid);
      });
    }
    prop(f + 0.01, (l0 + l1) / 2, () => {
      const [xa, ya] = at(f, l0);
      const [xb, yb] = at(f, l1);
      body.line(xa, ya - 12, xb, yb - 12, WOOD.light);
      body.line(xa, ya - 13, xb, yb - 13, WOOD.mid);
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const x = Math.round(xa + ((xb - xa) * i) / n);
        const y = Math.round(ya + ((yb - ya) * i) / n) - 12;
        body.set(x, y + 1, ramp('#4ba35d').mid);
        body.set(x, y + 2, GOODS[2][i % 4] ? hex(GOODS[2][i % 4]) : WHITE.mid);
      }
    });
  };
  const lamp = (f, l) => {
    prop(f, l, () => {
      const [x, y] = at(f, l);
      const on = night && !o.suspended && !o.vacant;
      body.rect(x, y - 14, 1, 14, ramp('#334155').mid);
      // el brazo, hacia la tienda
      body.line(x, y - 14, x - 2, y - 15, ramp('#334155').mid);
      body.rect(x - 4, y - 15, 3, 2, on ? hex('#fde68a') : hex('#e2e8f0'));
      if (on) {
        addLamp(body, x - 2.5, y - 14, 14);
        for (const [i, j] of [[-1, -14], [-5, -14], [-3, -16]]) body.set(x + i, y + j, hex('#fcd34d'));
      }
    });
    if (night && !o.suspended && !o.vacant) lightPool(f, l, 17, 0.4);
  };

  // Charco de luz cálida sobre el suelo (solo de noche)
  function lightPool(f, l, r, strength) {
    const [cx, cy] = ground.project(...uv(f, l), 0);
    ground.glow(cx, cy, r, [255, 214, 120, 255], strength);
  }

  // Diorama (Ultra): figuras y objetos dibujados píxel a píxel, con contorno y sombra
  const rich = uhd;
  if (rich) body.track();
  const dio = rich ? createDiorama(ground, body) : null;
  const busy = !o.closed && !o.suspended && !o.vacant && !(night && look.snow > 0.3);
  const piece = (f, l, draw) => inTheWay(f, l, 0) || prop(f, l, () => draw(...at(f, l)));
  /** Cajonera inclinada de fruta: patas, tablas, fruta redonda con brillo y aristas en tinta. */
  const fruitStand = (f, l, df, dl, palette) => prop(f, l, () => {
    const ink = hex('#3a2516');
    const [x, y] = at(f, l);
    dio.shadow(x, y + 1, 30, 0.22);
    const alongL = dl > df;
    const wt = toneRamp(WOOD.mid);
    const board = (base) => (u, v, z) => (z * 1.6 - Math.floor(z * 1.6) < 0.22 ? wt[base - 1] : Math.floor(z * 1.6) % 2 ? wt[base] : wt[base + 1]);
    const slat = { left: board(2), right: board(1) };
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(f + a * (df - 0.03) - 0.012, f + a * (df - 0.03) + 0.012, l + b * (dl - 0.03) - 0.012, l + b * (dl - 0.03) + 0.012, 0, 2, ramp('#5b3a1e'));
    box(f - df, f + df, l - dl, l + dl, 1.6, 4, WOOD, { ...slat, top: () => ink });
    // bandeja inclinada: la parte de atrás sube
    const back = 6.5;
    const lip = 4.2;
    const corners = alongL
      ? [sv(f - df + 0.015, l - dl + 0.015, lip), sv(f - df + 0.015, l + dl - 0.015, lip), sv(f + df - 0.015, l + dl - 0.015, back), sv(f + df - 0.015, l - dl + 0.015, back)]
      : [sv(f - df + 0.015, l - dl + 0.015, back), sv(f - df + 0.015, l + dl - 0.015, back), sv(f + df - 0.015, l + dl - 0.015, lip), sv(f + df - 0.015, l - dl + 0.015, lip)];
    if (alongL) { corners[0][2] = back; corners[1][2] = back; corners[2][2] = lip; corners[3][2] = lip; }
    body.surface(corners, (u, v, z, px, py) => {
      const row = Math.floor(py / 4);
      const sx = px + (row % 2) * 2;
      const cx = sx % 5;
      const cy = py % 4;
      const along = alongL === (front === 'u') ? v : u;
      const t = toneRamp(hex(palette[Math.floor((along + 3) * 3.6) % palette.length]));
      if (cy === 3 || cx === 4) return t[0];
      if ((cx === 0 || cx === 3) && (cy === 0 || cy === 2)) return mix(t[0], t[2], 0.55); // esquinas suavizadas
      if (cx === 1 && cy === 0) return t[4];
      return cx + cy <= 1 ? t[3] : cx + cy >= 4 ? t[1] : t[2];
    });
    for (let i = 0; i < 4; i++) {
      const [a, b] = [corners[i], corners[(i + 1) % 4]];
      const [x0, y0] = body.project(a[0], a[1], a[2]);
      const [x1, y1] = body.project(b[0], b[1], b[2]);
      body.line(x0, y0, x1, y1, ink);
    }
  });

  // Elementos comunes del lote
  const carColor = (k) => CAR_COLORS[Math.floor(hash01(seed, k, 3) * CAR_COLORS.length)];
  if (rich) {
    piece(1.72, 0.08, (x, y) => dio.lamp(x, y, night && !o.suspended && !o.vacant));
    if (night && !o.suspended && !o.vacant) lightPool(1.72, 0.08, 17, 0.4);
    piece(1.6, 1.12, (x, y) => dio.board(x, y));
  } else {
    lamp(1.7, 0.1);
    bin(F1 + 0.12, L1 + 0.04);
    sandwichBoard(F1 + 0.22, lat(10));
  }

  // Género o mobiliario propio del tipo de comercio, frente al escaparate
  const wc = lat(6.5);
  if (rich && kind === 0) {
    const fruit = ['#e2483b', '#f59e2b', '#8fc53a', '#e2483b', '#f4c430'];
    fruitStand(F1 + 0.19, lat(6), 0.13, 0.17, fruit);
    fruitStand(F1 + 0.19, lat(12.5), 0.13, 0.17, ['#8fc53a', '#e2483b', '#f59e2b']);
    if (lotDesign === 1 || lotDesign === 3) {
      fruitStand(0.38, L1 + 0.2, 0.19, 0.13, ['#e2483b', '#8fc53a', '#f4c430']);
      fruitStand(0.84, L1 + 0.2, 0.19, 0.13, ['#f59e2b', '#e2483b', '#8fc53a']);
    }
  } else if (kind === 0) {
    crate(F1 + 0.14, wc - 0.2); crate(F1 + 0.14, wc); crate(F1 + 0.14, wc + 0.2);
    if (tier2) { crate(F1 + 0.34, wc - 0.1); crate(F1 + 0.34, wc + 0.1); }
  } else if (kind === 1) {
    bench(F1 + 0.18, wc);
    crate(F1 + 0.14, lat(15.4), 0.09, 4);
    if (tier2) crate(F1 + 0.34, lat(15.4), 0.08, 3);
  } else if (kind === 2) {
    buckets(F1 + 0.14, wc + 0.1);
    pergola(F1 + 0.3, lat(0.5), lat(12.5));
    if (tier2) buckets(F1 + 0.5, wc - 0.1);
  } else {
    newsStand(F1 + 0.18, wc);
    bikeRack(F1 + 0.3, lat(15.4));
  }
  if (rich && busy) {
      piece(0.14, 1.78, (x, y) => dio.person(x, y, { seed: 1, shirt: '#d9542c', hat: '#c2410c', carry: 'box', step: false }));
      // en los lotes con vehículos el costado está ocupado
      if (lotDesign === 1 || lotDesign === 3) piece(1.18, 1.82, (x, y) => dio.person(x, y, { seed: 2, shirt: '#2f6fd0', carry: 'bag' }));
      piece(1.56, 0.56, (x, y) => dio.person(x, y, { seed: 0, shirt: '#e8a22c', pants: '#31405f', back: true }));
      piece(1.86, 0.38, (x, y) => dio.person(x, y, { seed: 3, shirt: '#c2447c', mirror: true }));
      piece(1.84, 0.98, (x, y) => dio.person(x, y, { seed: 5, shirt: '#3f9a63' }));
      piece(1.9, 1.14, (x, y) => dio.person(x, y, { seed: 6, shirt: '#dc4a4a', child: true }));
  }

  // Lotes
  const slotCar = (f, k) => car(f, 1.73, carColor(k));
  if (lotDesign === 0) {
    if (!drive.hidden) slotCar(0.625, 1); // en la ciudad no: quedaría encerrado tras la plaza de delante
    slotCar(1.175, 2);
  } else if (lotDesign === 1) {
    slotCar(0.65, 1);
    table(F1 + 0.35, 0.4, ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'][Math.floor(hash01(seed, 2, 2) * 4)]);
    table(F1 + 0.35, 0.95, ['#3b82f6', '#10b981', '#ef4444', '#f59e0b'][Math.floor(hash01(seed, 4, 2) * 4)]);
    if (tier2) bench(1.5, 1.45);
  } else if (lotDesign === 2) {
    van(0.9, 1.73);
    crate(0.3, 1.62, 0.1, 5, false);
    crate(0.3, 1.83, 0.1, 4, false);
  } else {
    if (rich) {
      piece(1.5, 0.3, (x, y) => dio.bicycle(x, y));
      piece(1.7, 1.7, (x, y) => drawWildTree(ground, body, x, y, 0, seed % 900, look, 0.8));
      piece(0.62, 1.86, (x, y) => dio.handTruck(x, y));
    } else {
      bikeRack(1.5, 0.75);
      bench(1.45, 0.35);
      tree(1.55, 1.2, 5);
      tree(0.6, 1.72, 5);
      if (tier2) bikeRack(1.45, 1.7);
    }
  }

  // -------------------------------------------------------------------------
  // VOLUMEN: paredes
  // -------------------------------------------------------------------------

  const doorA = [14.6, 18.6];
  const winA = [1.6, 12.6];
  const winZ = [3.5, 11.5];
  const glassDay = [hex('#a9d4f2'), hex('#7fb4dd')];
  const glassNightLit = [hex('#fde68a'), hex('#f5b94a')];
  const glassNightOff = [hex('#34456b'), hex('#2a3856')];
  const lit = !o.suspended && !o.vacant;
  const fasciaZ = tier2 ? [17, 21] : null;

  const wallTexture = (rp, a, z, x, y) => {
    const n = hash01(x, y, seed + 53);
    let col = n < 0.06 ? rp.light : n > 0.96 ? shade(rp.mid, 0.9) : rp.mid;
    if (rich) {
      const row = Math.floor(z / 1.6);
      const t = (a + (row % 2) * 1.6 + 32) / 3.2;
      const tone = hash01(Math.floor(t), row, seed + 54);
      const mortar = z / 1.6 - row < 0.18 || t - Math.floor(t) < 0.09;
      let k = mortar ? 1.1 : z / 1.6 - row > 0.78 ? 3 : tone < 0.2 ? 1.7 : tone > 0.85 ? 2.7 : 2;
      k -= Math.max(0, (z - (wallH - 6)) / 4.5); // sombra bajo el remate
      k -= Math.max(0, (4 - z) / 4); // y junto al suelo
      col = toneBand(toneRamp(rp.mid), k);
    }
    if (z < 2) col = rich ? toneRamp(rp.mid)[z > 1.4 ? 3 : 1] : rp.dark;
    if (z > wallH - 1.5) col = rp.light;
    if (wear >= 50 && hash01(Math.floor(a / 2), Math.floor(z / 2), seed + 61) < (wear >= 75 ? 0.1 : 0.05)) col = rp.shadow;
    return col;
  };
  const shutter = (a, z) => (Math.floor(z) % 2 === 0 ? STEEL.mid : STEEL.dark);

  const glassAt = (a, z, z0, z1, bright) => {
    // interior con mostrador y estantes (género del comercio) tras el cristal
    const lz = z - z0;
    const showInterior = night ? lit : true;
    if (lz < 1.5) return WOOD.mid;
    if (showInterior) {
      const rowH = hd ? 2 : 3;
      const itemH = hd ? 0.9 : 1;
      const q = hd ? 2 : 1;
      const row = Math.floor((lz - 1.5) / rowH);
      if ((lz - 1.5) % rowH < itemH && hash01(Math.floor(a * q), row, seed + 77) < 0.7) {
        return goods[Math.floor(hash01(Math.floor(a * q), row, seed + 78) * goods.length)];
      }
    }
    if (night) return lit ? (lz < (z1 - z0) / 2 ? glassNightLit[1] : glassNightLit[0]) : glassNightOff[lz < (z1 - z0) / 2 ? 1 : 0];
    if (rich) {
      // cielo reflejado: degradado y dos destellos en diagonal
      const d = (a + z * 1.3) % 11;
      return toneAt(toneRamp(glassDay[1]), 0.9 + (2.2 * lz) / (z1 - z0) + (d < 1.1 ? 2 : d > 2 && d < 2.5 ? 1 : 0), Math.floor(a * S), Math.floor(z * S));
    }
    if ((a + z) % 11 < 1) return hex('#ffffff');
    return lz < (z1 - z0) / 2 ? glassDay[1] : bright ? glassDay[0] : glassDay[0];
  };

  const frontShader = (u, v, z, x, y) => {
    const a = aF(u, v);
    // puerta
    if (z < 11 && a >= doorA[0] && a < doorA[1]) {
      if (o.closed) return shutter(a, z);
      if (z >= 10 || a < doorA[0] + 0.9 || a >= doorA[1] - 0.9) return WHITE.mid;
      if (z < 4) return STEEL.mid;
      return glassAt(a, z, 4, 10, true);
    }
    // escaparate
    if (a >= winA[0] && a < winA[1] && z >= winZ[0] && z < winZ[1]) {
      if (o.closed) return shutter(a, z);
      const ft = hd ? 0.55 : 0.9;
      const edge = a < winA[0] + ft || a >= winA[1] - ft || z < winZ[0] + ft || z >= winZ[1] - ft;
      if (edge) return WHITE.light;
      if (hd ? Math.abs(a - (winA[0] + 5.5)) < 0.75 * pt : Math.floor(a - winA[0]) === 5) return WHITE.mid; // travesaño
      return glassAt(a, z, winZ[0] + 0.9, winZ[1], false);
    }
    if (a >= winA[0] - 0.8 && a < winA[1] + 0.8 && z >= winZ[0] - 1 && z < winZ[0]) return WHITE.mid; // alféizar
    // rótulo (nivel 2+)
    if (fasciaZ && z >= fasciaZ[0] && z < fasciaZ[1] && a >= 0.5 && a < Wf - 0.5) {
      const border = z < fasciaZ[0] + 0.8 || z >= fasciaZ[1] - 0.8 || a < 1.3 || a >= Wf - 1.3;
      if (border) return accent.light;
      let text;
      if (uhd) {
        const name = SHOP_NAMES[kind];
        const cell = 0.45;
        text = textHit(name, a, fasciaZ[1] - 0.8 - 0.075 - z, Wf / 2 - textWidth(name, cell) / 2, cell);
      } else {
        text = a > 2.5 && a < Wf - 2.5 && hash01(Math.floor(a / 1.5), Math.floor(z - fasciaZ[0]), seed + 91) < 0.55;
      }
      if (text) return night && lit ? hex('#fff7d6') : WHITE.light;
      if (night && lit) return shade(accent.mid, 1.18);
      return rich ? toneAt(toneRamp(accent.mid), 0.6 + (z - fasciaZ[0]) * 0.35, x, y) : accent.dark;
    }
    // segunda planta (nivel 3): ventanas y puerta del balcón
    if (tier3 && z >= 24.5 && z < 31.5) {
      for (const [a0, a1] of [[2, 7], [12, 17]]) {
        if (a >= a0 && a < a1) {
          if (o.closed) return WOOD.dark;
          const edge = a < a0 + 0.9 || a >= a1 - 0.9 || z < 25.4 || z >= 30.6;
          if (edge) return WHITE.light;
          if (night) return lit && hash01(Math.floor(a0), 7, seed + 71) < 0.9 ? glassNightLit[z < 28 ? 1 : 0] : glassNightOff[0];
          return z < 28 ? glassDay[1] : glassDay[0];
        }
      }
    }
    const col = wallTexture(frontRamp, a, z, x, y);
    // sombra del toldo
    if (rich && z > 11.6 && z < 16 && a < 13.6 && a >= 0.2) return mix(col, hex('#2e2468'), z > 12.8 ? 0.32 : 0.16);
    return col;
  };

  const sideShader = (u, v, z, x, y) => {
    const a = aS(u, v);
    for (const floorZ of tier3 ? [5, 24.5] : [5]) {
      for (const [a0, a1] of [[1.8, 5], [6.8, 10]]) {
        if (a >= a0 && a < a1 && z >= floorZ && z < floorZ + (tier3 && floorZ > 10 ? 7 : 6)) {
          if (o.closed) return WOOD.dark;
          const edge = a < a0 + 0.9 || a >= a1 - 0.9 || z < floorZ + 0.9 || z >= floorZ + (floorZ > 10 ? 7 : 6) - 0.9;
          if (edge) return WHITE.light;
          if (night) return lit && hash01(Math.floor(a0), Math.floor(floorZ), seed + 72) < 0.8 ? glassNightLit[1] : glassNightOff[0];
          return z < floorZ + 3 ? glassDay[1] : glassDay[0];
        }
      }
    }
    // puerta de servicio
    if (a >= 11.2 && a < 13.4 && z < 9.5) {
      if (z >= 8.6 || a < 11.8 || a >= 12.8) return WHITE.mid;
      return STEEL.mid;
    }
    return wallTexture(sideRamp, a, z, x, y);
  };

  if (rich) {
    // canto de la losa, como una maqueta
    const slab = (side) => (u, v, z, x, y) => (z > -0.8 ? hex('#e9edf2') : hash01(x >> 2, y >> 2, seed + 93) < 0.3 ? shade(hex(side), 0.86) : hex(side));
    ground.surface([[0, w, -3], [w, w, -3], [w, w, 0], [0, w, 0]], slab('#8b93a3'));
    ground.surface([[w, w, -3], [w, 0, -3], [w, 0, 0], [w, w, 0]], slab('#6c7486'));
  }

  // Orden: objetos que quedan detrás del local, el local y los de delante
  const centerKey = (F0 + F1) / 2 + (L0 + L1) / 2;
  props.sort((p, q) => p.k - q.k);
  props.filter((p) => p.k < centerKey).forEach((p) => atDepth(p.k, p.draw));

  const roofTone = (u, v, z, x, y) => {
    let col = hash01(x, y, seed + 82) < 0.08 ? [184, 191, 202, 255] : [170, 178, 190, 255];
    if (rich) {
      const f = front === 'u' ? u : v;
      const l = front === 'u' ? v : u;
      const edge = Math.min(f - F0, l - L0); // sombra que dan los pretiles de atrás
      const t = toneRamp([176, 184, 196, 255]);
      col = edge < 0.11 ? t[1] : edge < 0.16 ? mix(t[1], t[2], 0.5) : hash01(x >> 2, y >> 2, seed + 82) < 0.05 ? t[3] : t[2];
    }
    if (rich ? hash01(x >> 3, y >> 2, seed + 7) < look.snow * 1.25 : snowAt(x, y, 1.15, 7)) col = SNOW.light;
    return col;
  };
  frontBox(F0, F1, L0, L1, 0, wallH, rampL, { front: frontShader, side: sideShader, top: roofTone });

  // Remate perimetral de la azotea (los lados de atrás antes, los de delante después)
  const rimFn = (rp) => ({ left: () => rp.light, right: () => rp.mid, top: () => rp.light });
  const rim = ramp(o.walls[0]);
  box(F0, F0 + 0.05, L0, L1, wallH, wallH + 2, rim, rimFn(rim));
  box(F0, F1, L0, L0 + 0.05, wallH, wallH + 2, rim, rimFn(rim));

  // Azotea: aparato de aire, chimenea de la panadería y terraza (nivel 2)
  const top8 = kit8 ? createDressing({ kit: kit8, body, ground, front, S, seed, look, night, lit }) : null; // de muy cerca, la azotea tiene sus máquinas
  if (tier2 && top8) top8.onRoof([top8.roof.chiller(F0 + 0.24, L0 + 0.28, wallH, 1), top8.roof.vent(F0 + 0.18, (L0 + L1) / 2 - 0.1, wallH, 3), top8.roof.hatch(F0 + 0.26, (L0 + L1) / 2 + 0.14, wallH)]);
  else if (tier2) box(F0 + 0.12, F0 + 0.34, L0 + 0.12, L0 + 0.4, wallH, wallH + 4, STEEL);
  if (top8 && !tier2) {
    const { roof, onRoof } = top8;
    onRoof([roof.chiller(F0 + 0.34, L0 + 0.36, wallH, 1), roof.skylight(F0 + 0.62, (L0 + L1) / 2 + 0.05, wallH, 0.12, 0.2), kind !== 1 && roof.vent(F0 + 0.25, L1 - 0.28, wallH, 3), roof.hatch(F1 - 0.25, L0 + 0.3, wallH)]);
  }
  if (kind === 1) {
    const cf = F0 + 0.3;
    const cl = L1 - 0.3;
    box(cf - 0.06, cf + 0.06, cl - 0.06, cl + 0.06, wallH, wallH + 8, ramp('#b5553a'), { top: () => ramp('#b5553a').dark });
    box(cf - 0.08, cf + 0.08, cl - 0.08, cl + 0.08, wallH + 8, wallH + 9.5, STEEL);
    const [sx, sy] = body.project(...uv(cf, cl), wallH + 9.5);
    emitters.push({ x: sx - ox, y: sy - oy });
  }
  if (tier2 && !tier3) {
    // terraza en la azotea: tarima, jardinera con arbusto y silla
    const deck = ramp('#d6b98c');
    const d = [[F0 + 0.45, L0 + 0.3], [F1 - 0.12, L0 + 0.3], [F1 - 0.12, L1 - 0.12], [F0 + 0.45, L1 - 0.12]];
    body.surface(d.map(([f, l]) => sv(f, l, wallH + 0.2)), (u, v, z, x, y) => (snowAt(x, y, 1.1, 7) ? SNOW.light : y % 3 === 0 ? deck.dark : deck.mid));
    if (top8) {
      const z = wallH + 0.2;
      top8.onRoof([top8.roof.planter(F0 + 0.55, L0 + 0.55, wallH, 0.06, 0.2), [F1 + L1, () => { const m = (F0 + 0.45 + F1 - 0.12) / 2; const n = L1 - 0.42; kit8.near.stool(m - 0.13, n, z, '#a9743f', -1); kit8.near.roundTable(m, n, z); kit8.near.stool(m + 0.13, n, z, '#a9743f', 1); }]]);
    } else {
      box(F0 + 0.5, F0 + 0.62, L0 + 0.35, L0 + 0.75, wallH + 0.2, wallH + 2.5, WOOD, { top: () => ramp('#4ba35d').mid });
      box(F1 - 0.3, F1 - 0.2, L1 - 0.4, L1 - 0.3, wallH + 0.2, wallH + 2.5, WHITE);
    }
  }

  box(F1 - 0.05, F1, L0, L1, wallH, wallH + 2, rim, rimFn(rim));
  box(F0, F1, L1 - 0.05, L1, wallH, wallH + 2, rim, rimFn(rim));

  // -------------------------------------------------------------------------
  // Toldo a rayas sobre el escaparate
  // -------------------------------------------------------------------------
  const awnZ = 16;
  const aw0 = lat(0.2);
  const aw1 = lat(13.4);
  const awnStripe = (u, v) => Math.floor((front === 'u' ? v : u) * 16 / 2.2) % 2 === 0;
  const awnOut = 0.22;
  if (o.shut) {
    // fuera de horario el toldo queda recogido en su cajón
    box(F1, F1 + 0.05, Math.min(aw0, aw1), Math.max(aw0, aw1), awnZ - 1.6, awnZ, accent);
  } else {
    body.surface([sv(F1, aw0, awnZ), sv(F1, aw1, awnZ), sv(F1 + awnOut, aw1, awnZ - 3.5), sv(F1 + awnOut, aw0, awnZ - 3.5)], (u, v, z, x, y) => {
      if (snowAt(x, y, 1.0, 11)) return SNOW.light;
      if (rich) {
        // lona combada: brillo arriba, sombra hacia el borde y pliegue entre rayas
        const s = (((front === 'u' ? v : u) * 16) / 2.2) % 1;
        const k = 2 + (z - (awnZ - 1.75)) * 0.75 - (s < 0.14 ? 0.8 : 0);
        return toneAt(toneRamp(awnStripe(u, v) ? accent.mid : WHITE.mid), k, x, y);
      }
      return awnStripe(u, v) ? accent.light : WHITE.light;
    });
    body.surface([sv(F1 + awnOut, aw0, awnZ - 3.5), sv(F1 + awnOut, aw1, awnZ - 3.5), sv(F1 + awnOut, aw1, awnZ - 5.5), sv(F1 + awnOut, aw0, awnZ - 5.5)], (u, v, z) => {
      if (hd) {
        const L = (front === 'u' ? v : u) * 16;
        const s = Math.abs((((L % 2.2) + 2.2) % 2.2) / 2.2 - 0.5) * 2;
        const cut = body.S >= 8 ? (1 - Math.sqrt(Math.max(0, 1 - s ** 2))) * 1.3 : (1 - s) * 1.1; // de cerca, ondas redondas
        if (z < awnZ - 5.5 + cut) return null;
      }
      if (rich) return toneRamp(awnStripe(u, v) ? accent.mid : WHITE.mid)[z > awnZ - 3.8 ? 3 : z < awnZ - 5 ? 0 : 1];
      return awnStripe(u, v) ? accent.mid : WHITE.mid;
    });
  }
  // Toldo lateral sobre la puerta de servicio (nivel 2+)
  // Balcón de la segunda planta (nivel 3)
  if (tier3) {
    const bf1 = F1 + 0.26;
    box(F1, bf1, L0 + 0.02, L1 - 0.02, 22, 23.2, ramp('#cbd5e1'));
    const rail = (u0, v0, u1, v1) => {
      const n = Math.max(2, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.1));
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const [x, y] = body.project(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n, 23.2);
        body.rect(x, y - 4, 1, 4, WHITE.mid);
        if (prev) body.line(prev[0], prev[1] - 4, x, y - 4, WHITE.light);
        prev = [x, y];
      }
    };
    const [pa, pb] = [uv(bf1, L0 + 0.02), uv(bf1, L1 - 0.02)];
    rail(pa[0], pa[1], pb[0], pb[1]);
    const [qa, qb] = [uv(F1, L1 - 0.02), uv(bf1, L1 - 0.02)];
    rail(qa[0], qa[1], qb[0], qb[1]);
    const [ra, rb] = [uv(F1, L0 + 0.02), uv(bf1, L0 + 0.02)];
    rail(ra[0], ra[1], rb[0], rb[1]);
    // rótulo sobre el tejado
    const sf0 = F1 - 0.2;
    const sl0 = L0 + 0.2;
    const sl1 = L1 - 0.2;
    box(sf0, sf0 + 0.03, sl0 + 0.05, sl0 + 0.09, wallH + 2, wallH + 5, STEEL);
    box(sf0, sf0 + 0.03, sl1 - 0.09, sl1 - 0.05, wallH + 2, wallH + 5, STEEL);
    const signShader = (u, v, z, x, y) => {
      const a = Math.abs((front === 'u' ? v : u) - lat(0)) * 16;
      const zz = z - (wallH + 5);
      if (zz < 0.8 || zz >= 5.2 || a < (L1 - sl1) * 16 + 0.8 || a >= (L1 - sl0) * 16 - 0.8 - 0.01 * 0) return accent.light;
      if (uhd) {
        const name = SHOP_NAMES[kind];
        const cell = 0.55;
        const mid = ((L1 - sl1) * 16 + (L1 - sl0) * 16) / 2;
        if (textHit(name, a, 5 - 0.8 - (3.4 - 5 * cell) / 2 - zz, mid - textWidth(name, cell) / 2, cell)) return night && lit ? hex('#fff7d6') : WHITE.light;
      } else if (hash01(Math.floor(a / 1.5), Math.floor(zz), seed + 92) < 0.55) return night && lit ? hex('#fff7d6') : WHITE.light;
      return night && lit ? shade(accent.mid, 1.18) : accent.dark;
    };
    box(sf0, sf0 + 0.04, sl0, sl1, wallH + 5, wallH + 10, accent, front === 'u' ? { right: signShader, left: () => accent.dark, top: () => accent.light } : { left: signShader, right: () => accent.dark, top: () => accent.light });
  }

  if (rich) {
    // aristas en tinta, aparato de aire en el costado y banderola en la esquina
    const ink = hex('#1b2a48');
    const edgeLine = (a, b) => {
      const [x0, y0] = at(a[0], a[1], a[2]);
      const [x1, y1] = at(b[0], b[1], b[2]);
      body.line(x0, y0, x1, y1, ink);
    };
    edgeLine([F1, L1, 0], [F1, L1, wallH + 2]);
    edgeLine([F1, L1, 0], [F0, L1, 0]);
    edgeLine([F1, L1, 0], [F1, L0, 0]);
    edgeLine([F1, L1, wallH + 2], [F0, L1, wallH + 2]);
    edgeLine([F1, L1, wallH + 2], [F1, L0, wallH + 2]);
    // jardineras con flores bajo las ventanas del costado
    for (const [a0, a1] of [[1.8, 5], [6.8, 10]]) {
      const [p, q] = [F0 + a0 / 16, F0 + a1 / 16];
      box(p, q, L1, L1 + 0.05, 3.4, 4.9, ramp('#8a5a2b'), {
        top: (u, v, z, x, y) => (hash01(x >> 1, y >> 1, seed + 94) < 0.4 ? goods[(x >> 2) % goods.length] : hex('#3f8a3a')),
      });
    }
    box(0.14, 0.34, L1, L1 + 0.07, wallH - 5.5, wallH - 2, ramp('#d5dce6'), {
      [front === 'u' ? 'left' : 'right']: (u, v, z) => (Math.floor(z * 2.4) % 2 ? STEEL.mid : hex('#eef2f7')),
    });
    box(F1 + 0.02, F1 + 0.2, L0 + 0.03, L0 + 0.06, 13, 19, ramp('#f8fafc'), {
      [front === 'u' ? 'left' : 'right']: (u, v, z) => (z < 13.7 || z > 18.3 ? accent.dark : (Math.floor(z * 1.5) % 2 && z > 14.5 && z < 17.5 ? accent.mid : hex('#f8fafc'))),
    });
  }

  props.filter((p) => p.k >= centerKey).forEach((p) => atDepth(p.k, p.draw));

  // sombra al pie del local
  if (rich) {
    const soft = (u, v, z, x, y) => {
      const c = ground.getPhys(x, y);
      return c[3] ? mix(c, hex('#1b2030'), 0.25) : null;
    };
    fl(F0, F1 + 0.1, L1, L1 + 0.1, soft);
    fl(F1, F1 + 0.08, L0, L1, soft);
  }

  // Luz del escaparate sobre la acera (de noche)
  if (night && lit && !o.closed) lightPool(F1 + 0.3, lat(7), 14, 0.3);

  // Cerrado: cinta de clausura sobre la fachada; sin servicio: se apaga el color
  if (o.closed && !o.shut) {
    const [x0, y0] = at(F1, lat(0.5), 8);
    const [x1, y1] = at(F1, lat(Wf - 0.5), 8);
    body.line(x0, y0, x1, y1, hex('#f2c230'));
    body.line(x0, y0 + 1, x1, y1 + 1, hex('#1f2937'));
  }
  if (o.suspended) {
    for (let i = 0; i < body.data.length; i += 4) {
      if (body.data[i + 3] === 0) continue;
      const g = (body.data[i] + body.data[i + 1] + body.data[i + 2]) / 3;
      for (let k = 0; k < 3; k++) body.data[i + k] = Math.round((body.data[i + k] * 0.45 + g * 0.55) * 0.82);
    }
  }
  body.outline(0.62);

  const comp = new PixelCanvas(W, H, ox, oy, S);
  comp.draw(ground);
  comp.draw(body);

  return { ground, body, comp, ox, oy, W, H, S, emitters, wallH };
}
