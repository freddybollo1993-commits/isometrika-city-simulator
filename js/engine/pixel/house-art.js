/**
 * CASITAS Y CASAS EN PIXEL ART (pieza piloto del pase artístico)
 *
 * Cada vivienda se dibuja en DOS capas del mismo tamaño y origen:
 *   - suelo:   césped, acera con bordillo, camino, entrada de coches, patio, huerto y sombras.
 *              Nunca se vuelve translúcido: el terreno de la parcela se ve siempre.
 *   - volumen: paredes con su textura, ventanas, puerta, tejado, chimenea, porche y los objetos del
 *              lote (árboles, cerca, coche aparcado, mobiliario). Es lo que se desvanece cuando tapa
 *              a otro edificio.
 *
 * Variación: 6 diseños de edificio (DESIGNS) × 4 diseños de lote × 3 niveles (pisos) × 2 orientaciones,
 * más los estados (de noche, desgastado, clausurado, sin servicio) y la estación del año (nieve,
 * hojas y césped graduales según seasonLook).
 */

import { PixelCanvas, hex, mix, shade, ramp, hash01, stage, atDepth } from './pixel-canvas.js';
import { drawWildTree } from './trees-hd.js';
import { foliage, trunk, parkedCar, parasolTop } from './detail-kit.js';
import { createDiorama } from './diorama-kit.js';
import { toneRamp } from './hi-bit.js';
import { createPropsHD, NEAR_S } from './props-hd.js';
import { grassAt, snowOnPixel } from './ground-hd.js';
import { inTheWay, noCar, paintDrive } from './parking-plan.js';

export const HOUSE_LOT_DESIGNS = ['Jardín con cerca', 'Entrada de coches', 'Patio', 'Huerto'];

const WHITE = ramp('#f1f5f9');
const WOOD = ramp('#8a5a2b');
const BRICK = ramp('#b5553a');
const STONE = ramp('#c9c2b4');
const SIDEWALK = ramp('#cfd8e3');
const ASPHALT = ramp('#5b6574');
const SOIL = ramp('#7a5638');
const SNOW = ramp('#eef4fb');
const CAR_COLORS = ['#d04a40', '#4577c4', '#e8bc3c', '#e2e8f0', '#3a9080', '#8a93a3', '#46536a'];
const LEAF_STOPS = [hex('#3f9e55'), hex('#d9b73a'), hex('#d27a2a'), hex('#b04a34')]; // verde → amarillo → naranja → rojo

const lerpStops = (stops, t) => {
  const p = Math.max(0, Math.min(0.999, t)) * (stops.length - 1);
  const i = Math.floor(p);
  return mix(stops[i], stops[i + 1], p - i);
};

/** Textura de pared según el nombre del diseño. */
function textureOf(design) {
  const n = (design && design.name ? design.name : '').toLowerCase();
  if (n.includes('ladrillo')) return 'brick';
  if (n.includes('piedra')) return 'stone';
  if (n.includes('madera') || n.includes('cabaña') || n.includes('campo')) return 'siding';
  return 'stucco';
}

/**
 * @param {object} o
 * @param {number} o.w          1 (casita) o 2 (casa)
 * @param {object} o.design     entrada de DESIGNS (walls, roof, shape, extra, name)
 * @param {number} o.lot        0–3 diseño del lote
 * @param {number} o.floors     pisos (según el nivel)
 * @param {number} o.floorPx    altura de cada piso en píxeles
 * @param {number} o.level      1–3
 * @param {number} o.rotation   la paridad decide qué cara mira a la calle
 * @param {boolean} o.night
 * @param {number} o.wear       desgaste 0–100
 * @param {boolean} o.closed    clausurada
 * @param {boolean} o.suspended sin servicio (modo ahorro)
 * @param {boolean} o.vacant    sin vecinos (daños o cuarentena): a oscuras y sin gente
 * @param {object} o.season     { snow, cover, tint, lawn:[r,g,b] } de seasonLook
 * @param {number} o.seed       semilla del ejemplar (ruido de píxel y detalles)
 */
export function renderHouse(o) {
  const w = o.w;
  const big = w >= 2;
  const design = o.design;
  const floors = o.floors;
  const fp = o.floorPx;
  const level = o.level || 1;
  const rotation = o.rotation || 0;
  const night = !!o.night;
  const seed = o.seed || 0;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const wear = o.wear || 0;
  const wallH = floors * fp;
  const shape = design.shape || 'hip';
  const peak = { hip: big ? 8 : 5, steep: big ? 12 : 8, gable: big ? 8 : 5, flat: 0 }[shape];

  // Lienzos: mismo tamaño y origen (vértice superior de la huella)
  const W = 32 * w + 8;
  const H = 16 * w + wallH + peak + 20 + 3;
  const ox = W / 2;
  const oy = H - 16 * w - 3;
  const S = o.S || 1; // densidad de detalle: 1, 2 o 4 píxeles reales por píxel lógico
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const emitters = [];
  // Ultra en parcelas de 2×2: acabado Hi-Bit y vida (gente, árbol y objetos)
  const rich = S >= 4;
  if (rich) body.track();
  const dio = rich ? createDiorama(ground, body) : null;

  // Geometría: la casa ocupa el centro de la parcela, el resto es jardín
  const A0 = big ? 0.3 : 0.12;
  const A1 = big ? 1.4 : 0.78;
  const c = (A0 + A1) / 2;
  const front = rotation % 2 === 0 ? 'u' : 'v'; // 'u': la cara derecha mira a la calle; 'v': la izquierda
  const uv = (f, l) => (front === 'u' ? [f, l] : [l, f]);
  const frontSide = front === 'u' ? 'R' : 'L';
  const lawn = look.lawn.concat(255);

  // Colores
  const rampL = ramp(design.walls[1]);
  const rampR = ramp(design.walls[2]);
  const roofRamp = ramp(design.roof);
  const texture = textureOf(design);
  const widthPx = (A1 - A0) * 16;
  const lat = (a) => (front === 'u' ? A1 - a / 16 : A0 + a / 16); // coordenada lateral a `a` px del borde de la fachada
  // Escala de niveles: 1 sencilla · 2 cuidada (detalles de fachada y del diseño) · 3 de lujo
  const tier2 = level >= 2;
  const tier3 = level >= 3;
  const hasGarage = big && design.annex === 'garage' && tier2;
  const flat = shape === 'flat';
  const shutterCol = roofRamp.mid;
  const shutters = !flat && texture !== 'siding' && tier2;
  const lintels = (texture === 'brick' || texture === 'stone') && tier2;
  const frameCol = flat ? hex('#3b4a5e') : WHITE.light;
  // Densidad de detalle: en Alto (S ≥ 2) y Ultra (S ≥ 4) las texturas pasan a líneas de 1 píxel real
  const hd = S >= 2;
  const uhd = S >= 4;
  const pt = 1 / S;
  const CURTAINS = ['#e2e8f0', '#fca5a5', '#fde68a', '#bae6fd'];

  // -------------------------------------------------------------------------
  // SUELO
  // -------------------------------------------------------------------------

  const snowAt = (x, y, k = 1, s = 5) => snowOnPixel(x, y, look.snow * k, seed + s, S >= 4);
  const lawnShade = (u, v, z, x, y) => {
    if (rich) {
      const gx = o.gx || 0;
      const gy = o.gy || 0;
      return grassAt(lawn, look, u + gx, v + gy, x + ((gx - gy) * 16 - ox) * S, y + ((gx + gy) * 8 - oy) * S);
    }
    const n = hash01(x, y, seed);
    let col = n < 0.07 ? shade(lawn, 0.9) : n > 0.95 ? shade(lawn, 1.08) : lawn;
    if (hd) {
      if (hash01(x, y >> 1, seed + 4) < 0.14) col = shade(lawn, 0.86);
      else if (hash01(x >> 1, y, seed + 8) < 0.06) col = shade(lawn, 1.12);
      if (uhd && look.cover > 0.4 && hash01(x, y, seed + 12) < 0.004) col = hex(['#ffffff', '#fde047', '#f9a8d4'][Math.floor(hash01(x, y, seed + 13) * 3)]);
    }
    // hojas caídas en el césped durante el otoño
    if (look.tint > 0.55 && look.cover < 0.92 && hash01(x, y, seed + 9) < 0.05) col = lerpStops(LEAF_STOPS, 0.4 + hash01(x, y, seed + 2) * 0.6);
    if (snowAt(x, y, 1.04)) col = hash01(x, y, seed + 6) < 0.25 ? SNOW.mid : SNOW.light;
    return col;
  };
  const paved = (rp, joint) => (u, v, z, x, y) => {
    let col = hash01(x, y, seed + 3) < 0.05 ? rp.light : rp.mid;
    if (joint && joint(u, v)) col = rp.dark;
    if (rich && rp !== ASPHALT) {
      // losas con tono propio y canto iluminado junto a la junta
      const t = toneRamp(rp.mid);
      col = joint && joint(u, v) ? t[1] : joint && (joint(u - 0.03, v) || joint(u, v - 0.03)) ? t[3] : hash01(Math.floor(u * 4), Math.floor(v * 4), seed + 4) < 0.3 ? mix(t[2], t[1], 0.2) : t[2];
    }
    if (snowAt(x, y, 0.8)) col = SNOW.light;
    return col;
  };
  const dim = (f) => (u, v, z, x, y) => shade(ground.getPhys(x, y), f); // sombras sobre lo ya dibujado

  ground.floor(0, w, 0, w, 0, lawnShade);

  // Acera con bordillo en el borde que da a la calle
  const sidewalkF = w - 0.26;
  {
    const [u0, v0] = uv(sidewalkF, 0);
    const [u1, v1] = uv(w, w);
    ground.floor(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), 0,
      paved(SIDEWALK, (u, v) => ((front === 'u' ? v : u) * 2) % 1 < 0.07));
    const [cu0, cv0] = uv(w - 0.05, 0);
    ground.floor(Math.min(cu0, u1), Math.max(cu0, u1), Math.min(cv0, v1), Math.max(cv0, v1), 0, () => SIDEWALK.light);
  }

  // Camino desde la puerta hasta la acera
  {
    const [u0, v0] = uv(A1, c - 0.11);
    const [u1, v1] = uv(sidewalkF, c + 0.11);
    ground.floor(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), 0,
      paved(STONE, (u, v) => (((front === 'u' ? u : v)) * 4) % 1 < 0.1));
  }

  // Sombras: la luz viene de arriba a la izquierda, así que caen hacia +u
  ground.floor(A1, A1 + (big ? 0.3 : 0.18), A0 + 0.1, A1 + 0.06, 0, dim(0.82));

  // Objetos del lote (volumen): se ordenan en profundidad respecto a la casa
  const props = [];
  const prop = (f, l, draw) => {
    const [u, v] = uv(f, l);
    props.push({ k: u + v, draw });
  };
  const at = (f, l, z = 0) => {
    const [u, v] = uv(f, l);
    return body.project(u, v, z);
  };
  const box = (f0, f1, l0, l1, z0, z1, rp, fns) => {
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    body.box(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), z0, z1, rp, fns);
  };

  const near = S >= NEAR_S ? createPropsHD({ box, uv, snowAt }, { body, ground, front, S, seed, look }) : null; // objetos de muy cerca

  const tree = (f, l, r) => {
    if (inTheWay(f, l)) return;
    prop(f, l, () => {
      if (rich) {
        drawWildTree(ground, body, ...at(f, l), 0, (seed + Math.round(f * 97 + l * 53)) % 900, look, 0.72);
        return;
      }
      const [x, y] = at(f, l);
      const th = hash01(Math.round(f * 10), Math.round(l * 10), seed + 21); // umbral propio de cada árbol
      const tt = Math.max(0, Math.min(1, look.tint * 1.35 - th * 0.35));
      const keepP = Math.max(0, Math.min(1, look.cover * 1.25 - th * 0.25));
      const keep = (px, py) => hash01(px, py, seed + 31) < keepP;
      const trunkH = big ? 6 : 4;
      trunk(body, x, y, trunkH, WOOD);
      body.set(x - 1, y - 1, WOOD.dark);
      const cy = y - trunkH - r + 1;
      const rp = ramp(lerpStops(LEAF_STOPS, tt));
      foliage(body, x, cy, r, rp, keep, seed);
      foliage(body, x + Math.round(r * 0.55), cy + 1, Math.max(2, Math.round(r * 0.6)), rp, keep, seed + 1);
      if (keepP < 0.8) {
        // ramas desnudas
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
  };

  const bush = (f, l, r = 2, color = '#4ba35d') => {
    if (inTheWay(f, l)) return;
    prop(f, l, () => {
      const [x, y] = at(f, l);
      const tt = Math.max(0, Math.min(1, look.tint * 1.2));
      body.disk(x, y - r + 1, r, ramp(lerpStops([hex(color), LEAF_STOPS[1], LEAF_STOPS[2], LEAF_STOPS[3]], tt)), (px, py) => hash01(px, py, seed + 33) < Math.max(0.35, look.cover));
    });
  };

  const fence = (f0, l0, f1, l1, gap) => {
    const dist = Math.hypot(f1 - f0, l1 - l0);
    const n = Math.max(1, Math.round(dist / 0.25));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = f0 + ((f1 - f0) * i) / n;
      const l = l0 + ((l1 - l0) * i) / n;
      if (gap && Math.abs(l - gap[0]) < gap[1] && Math.abs(f - gap[2]) < 0.4) continue;
      if (inTheWay(f, l, 0)) continue; // la valla se abre en la entrada de coches
      pts.push([f, l]);
    }
    pts.forEach(([f, l], i) => {
      prop(f, l, () => {
        if (near) {
          const to = pts[i + 1];
          if (to && Math.hypot(to[0] - f, to[1] - l) < 0.4) near.fence(f, l, to[0], to[1]);
          if (i % 3 === 0 || !to) near.post(f, l);
          return;
        }
        const [x, y] = at(f, l);
        body.rect(x, y - 5, 1, 5, WHITE.mid);
        body.set(x, y - 6, WHITE.light);
        const next = pts[i + 1];
        if (next && Math.hypot(next[0] - f, next[1] - l) < 0.4) {
          const [x2, y2] = at(next[0], next[1]);
          body.line(x, y - 4, x2, y2 - 4, WHITE.light);
          body.line(x, y - 2, x2, y2 - 2, WHITE.mid);
        }
      });
    });
  };

  const mailbox = (f, l) => inTheWay(f, l, 0) || prop(f, l, () => {
    if (near) { near.mailbox(f, l); return; }
    const [x, y] = at(f, l);
    body.rect(x, y - 5, 1, 5, WOOD.dark);
    body.rect(x - 1, y - 8, 4, 3, ramp('#e11d48').mid);
    body.set(x - 1, y - 8, ramp('#e11d48').light);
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

  const parasol = (f, l, color) => prop(f, l, () => {
    const [x, y] = at(f, l);
    if (near) near.sk.contact(f, l, 0.24, 0.26);
    body.rect(x, y - 10, 1, near ? 6 : 10, WHITE.dark); // de muy cerca, el pie sale de la mesa
    if (S >= 2) parasolTop(body, (df, dl, z) => [...uv(f + df, l + dl), z], front, 12, 0.23, ramp(color), WHITE);
    else body.disk(x, y - 11, 4, ramp(color));
  });

  const pot = (f, l) => prop(f, l, () => {
    if (near) { near.pot(f, l); return; }
    const [x, y] = at(f, l);
    body.rect(x - 1, y - 2, 3, 2, ramp('#c2410c').mid);
    body.disk(x, y - 3, 2, ramp('#4ba35d'));
  });

  const flowerBed = (f0, f1, l0, l1) => {
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    ground.floor(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), 0, (u, v, z, x, y) => {
      if (snowAt(x, y, 0.9)) return SNOW.light;
      const n = hash01(x, y, seed + 13);
      if (n < 0.16 && look.cover > 0.4) return ['#ef4444', '#f9a8d4', '#facc15', '#c084fc'][Math.floor(hash01(x, y, seed + 14) * 4)];
      return SOIL.mid;
    });
  };

  // Parterres de flores a ambos lados de la puerta (diseños con flores o lote con jardín)
  if (tier2 && (design.extra === 'flowers' || o.lot % 4 === 0)) {
    const gap = big ? 0.17 : 0.12;
    const d = big ? 0.12 : 0.1;
    flowerBed(A1, A1 + d, A0 + 0.06, c - gap);
    flowerBed(A1, A1 + d, c + gap, A1 - 0.06);
  }
  // La casa estrecha, de muy cerca: escalón y una maceta a cada lado de la puerta
  if (near && !big) {
    const wide = (A1 - A0) / 2 - 0.1;
    prop(A1 + 0.01, c, () => box(A1, A1 + 0.07, c - 0.1, c + 0.1, 0, 0.7, STONE));
    [-1, 1].forEach((s) => prop(A1 + 0.07, c + s * wide, () => near.pot(A1 + 0.07, c + s * wide, s < 0 ? '#b9562f' : '#8a9bb5', 1.1)));
  }
  // Entrada del garaje (sobre la acera la pinta paintDrive)
  if (hasGarage) {
    const [gu0, gv0] = uv(A1, A1 + 0.03);
    const [gu1, gv1] = uv(w - 0.35, A1 + 0.47);
    ground.floor(Math.min(gu0, gu1), Math.max(gu0, gu1), Math.min(gv0, gv1), Math.max(gv0, gv1), 0, paved(ASPHALT, () => false));
  }

  paintDrive((f0, f1, l0, l1, fn) => {
    const [ua, va] = uv(f0, l0);
    const [ub, vb] = uv(f1, l1);
    ground.floor(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), 0, fn);
  }, paved(ASPHALT, () => false));

  if (hasGarage && o.lot % 4 !== 1) car(A1 + 0.3, A1 + 0.25, CAR_COLORS[Math.floor(hash01(seed, 7, 3) * CAR_COLORS.length)]);

  // Diseños de lote
  const lotDesign = o.lot % 4;
  if (big) {
    if (lotDesign === 0) {
      // Jardín con cerca
      fence(w - 0.34, 0.1, w - 0.34, w - 0.1, [c, 0.17, w - 0.34]);
      fence(A1 + 0.02, 0.1, w - 0.34, 0.1);
      fence(A1 + 0.02, w - 0.1, w - 0.34, w - 0.1);
      tree(w - 0.78, 0.38, 5);
      bush(w - 0.6, w - 0.38, 2);
      mailbox(w - 0.42, c - 0.3);
    } else if (lotDesign === 1) {
      // Entrada de coches con coche aparcado
      const carCol = CAR_COLORS[Math.floor(hash01(seed, 7, 3) * CAR_COLORS.length)];
      if (hasGarage) {
        car(A1 + 0.3, A1 + 0.25, carCol);
        mailbox(w - 0.4, c - 0.3);
      } else {
        const [u0, v0] = uv(A0 + 0.2, 1.5);
        const [u1, v1] = uv(w - 0.35, 1.92);
        ground.floor(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), 0,
          paved(ASPHALT, (u, v) => false));
        car(1.05, 1.71, carCol);
        mailbox(w - 0.4, 1.5);
      }
      tree(w - 0.8, 0.42, 5);
      for (let l = 0.3; l < 1.3; l += 0.3) bush(A1 + 0.1, l, 2);
    } else if (lotDesign === 2) {
      // Patio con mesa y sombrilla
      const [u0, v0] = uv(A1, A0 - 0.05);
      const [u1, v1] = uv(A1 + 0.62, A1 + 0.12);
      ground.floor(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), 0,
        paved(STONE, (u, v) => (((u * 4) % 1) < 0.1) || (((v * 4) % 1) < 0.1)));
      if (near) prop(A1 + 0.32, c, () => near.roundTable(A1 + 0.32, c));
      else box(A1 + 0.22, A1 + 0.42, c - 0.1, c + 0.1, 0, 3, WOOD);
      parasol(A1 + 0.32, c, ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'][Math.floor(hash01(seed, 2, 2) * 4)]);
      if (near) [-0.25, 0.25].forEach((d) => prop(A1 + 0.54, c + d, () => near.stool(A1 + 0.54, c + d, 0, '#a9743f', 1)));
      else {
        box(A1 + 0.5, A1 + 0.58, c - 0.3, c - 0.2, 0, 2, WOOD);
        box(A1 + 0.5, A1 + 0.58, c + 0.2, c + 0.3, 0, 2, WOOD);
      }
      pot(A1 + 0.1, A0 + 0.05);
      pot(A1 + 0.1, A1 - 0.05);
      tree(w - 0.5, w - 0.4, 4);
      fence(w - 0.34, 0.1, w - 0.34, w - 0.1, [c, 0.17, w - 0.34]);
    } else {
      // Huerto con cobertizo
      for (let i = 0; i < 6; i++) {
        const l0 = 0.14 + i * 0.28;
        if (Math.abs(l0 + 0.12 - c) < 0.2) continue;
        const [ua, va] = uv(A1 + 0.1, l0);
        const [ub, vb] = uv(w - 0.42, l0 + 0.2);
        ground.floor(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), 0, (u, v, z, x, y) => {
          if (snowAt(x, y, 0.9)) return SNOW.light;
          return look.cover > 0.4 && hash01(x, y, seed + 17) < 0.3 ? ramp('#5cb85c').mid : SOIL.mid;
        });
      }
      box(w - 0.78, w - 0.42, 0.12, 0.46, 0, 8, ramp('#a98a64'), { top: () => roofRamp.mid });
      tree(A0 + 0.1, 0.18, 4);
      fence(w - 0.34, 0.1, w - 0.34, w - 0.1, [c, 0.17, w - 0.34]);
    }
  } else {
    // Casita (1×1): lotes mínimos
    if (lotDesign === 0) {
      bush(w - 0.5, 0.2, 2);
      mailbox(w - 0.36, 0.14);
    } else if (lotDesign === 1) {
      const [u0, v0] = uv(A0 + 0.1, 0.62);
      const [u1, v1] = uv(w - 0.35, 0.98);
      ground.floor(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1), 0, paved(ASPHALT, () => false));
      car(0.6, 0.8, CAR_COLORS[Math.floor(hash01(seed, 7, 3) * CAR_COLORS.length)]);
    } else if (lotDesign === 2) {
      pot(A1 + 0.08, A0);
      pot(A1 + 0.08, A1 - 0.1);
      box(A1 + 0.04, A1 + 0.12, c - 0.14, c + 0.14, 0, 2, WOOD);
    } else {
      const [ua, va] = uv(A1 + 0.04, 0.1);
      const [ub, vb] = uv(w - 0.3, 0.45);
      ground.floor(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), 0, (u, v, z, x, y) => (snowAt(x, y, 0.9) ? SNOW.light : SOIL.mid));
      bush(w - 0.45, 0.78, 2);
    }
  }

  // Vida en la acera y el jardín
  if (rich && big && !o.closed && !o.suspended && !o.vacant) {
    const person = (f, l, opts) => prop(f, l, () => dio.person(...at(f, l), opts));
    person(w - 0.12, c - 0.5, { seed: 2 + (seed % 5), shirt: '#2f6fd0', carry: 'bag' });
    person(w - 0.16, c + 0.55, { seed: 4 + (seed % 3), shirt: '#d9542c', mirror: true });
    person(A1 + 0.22, c + 0.3, { seed: 6, shirt: '#e8a22c', child: true });
    if (lotDesign !== 1) prop(A1 + 0.16, A0 + 0.16, () => dio.bicycle(...at(A1 + 0.16, A0 + 0.16), '#2f6fd0'));
  }

  // -------------------------------------------------------------------------
  // VOLUMEN: paredes
  // -------------------------------------------------------------------------

  // Nivel 3: setos recortados a ambos lados del camino y farola en la entrada
  if (tier3) {
    const hd = big ? 0.12 : 0.09;
    const hf0 = A1 + (big ? 0.15 : 0.12);
    const hg = big ? 0.2 : 0.15;
    const hedge = (l0, l1) => prop(hf0 + hd / 2, (l0 + l1) / 2, () => {
      const tt = Math.max(0, Math.min(1, look.tint * 1.2));
      const rp = ramp(lerpStops([hex('#3f8f4f'), LEAF_STOPS[1], LEAF_STOPS[2], LEAF_STOPS[3]], tt));
      box(hf0, hf0 + hd, l0, l1, 0, 3, rp, {
        top: (u, v, z, x, y) => (snowAt(x, y, 1.1) ? SNOW.light : hash01(x, y, seed + 34) < 0.2 ? rp.light : rp.mid),
      });
    });
    hedge(A0 + 0.04, c - hg);
    hedge(c + hg, A1 - 0.04);
    const lf = w - 0.3;
    const ll = c + (big ? 0.3 : 0.2);
    prop(lf, ll, () => {
      const [x, y] = at(lf, ll);
      const on = night && !o.suspended && !o.vacant;
      body.rect(x, y - 8, 1, 8, ramp('#334155').mid);
      body.rect(x - 1, y - 10, 3, 2, on ? hex('#fde68a') : hex('#e2e8f0'));
      if (on) {
        body.set(x - 2, y - 9, hex('#fcd34d'));
        body.set(x + 2, y - 9, hex('#fcd34d'));
        body.set(x, y - 11, hex('#fcd34d'));
      }
    });
  }

  // Ventanas y puerta como rectángulos (a: píxeles a lo largo de la cara, z: altura)
  const winH = flat ? Math.max(6, Math.round(fp * 0.72)) : Math.max(5, Math.round(fp * 0.5));
  const winW = flat ? (big ? 6 : 5) : big ? 5 : 4;
  const doorH = Math.min(wallH, big ? 9 : 8);
  const wins = { L: [], R: [] };
  const door = { a0: widthPx / 2 - 2.5, a1: widthPx / 2 + 2.5, z1: doorH };
  for (const side of ['L', 'R']) {
    const isFront = side === frontSide;
    for (let f = 0; f < floors; f++) {
      const z0 = f * fp + (flat ? 3 : Math.round(fp * 0.32));
      let centers;
      if (isFront) centers = f === 0 ? (big ? [widthPx * 0.2, widthPx * 0.8] : []) : (big ? [widthPx * 0.28, widthPx * 0.72] : [widthPx * 0.5]);
      else centers = big ? [widthPx * 0.3, widthPx * 0.7] : [widthPx * 0.5];
      if (isFront && f === 0 && !big && floors === 1) centers = [];
      if (isFront && f === 0 && design.bay && big && tier2) centers = [widthPx * 0.8]; // el saliente ocupa la otra ventana
      for (const cx of centers) wins[side].push({ a0: cx - winW / 2, a1: cx + winW / 2, z0, z1: z0 + winH });
    }
  }
  const woodDoor = ramp('#5b3417');
  const glassDay = [hex('#a9d4f2'), hex('#7fb4dd')];
  const glassNight = (lit) => (lit ? [hex('#fde68a'), hex('#f5b94a')] : [hex('#34456b'), hex('#2a3856')]);

  const wallTexture = (rp, a, z, x, y) => {
    let col = rp.mid;
    if (hd && texture === 'siding') {
      const m = z - Math.floor(z / 3) * 3;
      col = m < pt ? shade(rp.mid, 0.78) : m < 2 * pt ? shade(rp.mid, 1.07) : uhd && hash01(Math.floor(a * S), Math.floor(z / 3), seed + 54) < 0.1 ? shade(rp.mid, 0.95) : rp.mid;
    } else if (hd && texture === 'brick') {
      const bh = 1.5;
      const bl = 3;
      const row = Math.floor(z / bh);
      const ax = a + (row % 2 ? bl / 2 : 0);
      const bi = Math.floor(ax / bl);
      const m = z - row * bh;
      if (m < pt || ax - bi * bl < pt) col = rp.light;
      else {
        col = shade(rp.mid, 0.9 + hash01(bi, row, seed + 51) * 0.2);
        if (m < 2 * pt) col = shade(col, 1.1);
      }
    } else if (hd && texture === 'stone') {
      const row = Math.floor(z / 4);
      const ax = a + (row % 2 ? 2.5 : 0);
      const bi = Math.floor(ax / 5);
      const m = z - row * 4;
      if (m < pt || ax - bi * 5 < pt) col = rp.dark;
      else {
        const n = hash01(bi, row, seed + 52);
        col = n < 0.33 ? rp.mid : n < 0.66 ? rp.light : shade(rp.mid, 0.9);
        if (m < 2 * pt || ax - bi * 5 < 2 * pt) col = shade(col, 1.1);
        else if (m > 4 - 2 * pt) col = shade(col, 0.88);
      }
    } else if (texture === 'siding') {
      if (Math.floor(z) % 3 === 0) col = shade(rp.mid, 0.88);
    } else if (texture === 'brick') {
      const row = Math.floor(z / 2);
      const off = row % 2 ? 2 : 0;
      if (Math.floor(z) % 2 === 0 || (Math.floor(a) + off) % 4 === 0) col = rp.light;
      else if (hash01(Math.floor((a + off) / 4), row, seed + 51) < 0.2) col = shade(rp.mid, 0.9);
    } else if (texture === 'stone') {
      const bx = Math.floor(a / 5);
      const bz = Math.floor(z / 4);
      const n = hash01(bx, bz, seed + 52);
      col = n < 0.33 ? rp.mid : n < 0.66 ? rp.light : shade(rp.mid, 0.9);
      if (Math.floor(a) % 5 === 0 || Math.floor(z) % 4 === 0) col = rp.dark;
    } else {
      const n = hash01(x, y, seed + 53);
      col = n < 0.06 ? rp.light : n > 0.96 ? shade(rp.mid, 0.9) : rp.mid;
    }
    if (rich) {
      const t = toneRamp(rp.mid);
      if (texture === 'brick') {
        const row = Math.floor(z / 1.6);
        const b = (a + (row % 2) * 1.6 + 32) / 3.2;
        const n = hash01(Math.floor(b), row, seed + 54);
        col = z / 1.6 - row < 0.18 || b - Math.floor(b) < 0.09 ? t[3] : z / 1.6 - row > 0.75 ? mix(t[2], t[3], 0.4) : n < 0.25 ? mix(t[2], t[1], 0.6) : t[2];
      } else if (texture === 'siding') {
        const m = z / 2.4 - Math.floor(z / 2.4);
        col = m < 0.16 ? t[1] : m > 0.82 ? t[3] : t[2];
      } else if (texture === 'stucco') {
        col = hash01(Math.floor(a * 1.4), Math.floor(z * 1.4), seed + 53) < 0.07 ? t[3] : t[2];
      }
      if (z < 2) return t[z > 1.4 ? 3 : 1];
      if (z > wallH - 1) return t[4];
      if (z > wallH - 3.5) col = mix(col, t[0], z > wallH - 2.2 ? 0.55 : 0.28); // sombra del alero
      else if (z < 3.5) col = mix(col, t[0], 0.25);
      return col;
    }
    if (z < 2) col = rp.dark; // zócalo
    if (hd && z > wallH - 1 - 2 * pt && z <= wallH - 1) col = shade(rp.mid, 0.8); // sombra bajo la cornisa
    if (z > wallH - 1) col = rp.light; // cornisa
    // desgaste: grietas y manchas
    if (wear >= 50 && hash01(Math.floor(a / 2), Math.floor(z / 2), seed + 61) < (wear >= 75 ? 0.1 : 0.05)) col = rp.shadow;
    return col;
  };

  const wallShader = (side) => (u, v, z, x, y) => {
    const rp = side === 'L' ? rampL : rampR;
    const a = side === 'L' ? (u - A0) * 16 : (A1 - v) * 16;
    const isFront = side === frontSide;
    // Puerta
    if (isFront && a >= door.a0 && a < door.a1 && z < door.z1) {
      if (o.closed) return Math.floor(a + z) % 3 === 0 ? woodDoor.shadow : WOOD.mid; // tablones
      if (z >= door.z1 - 1 || a < door.a0 + 1 || a >= door.a1 - 1) return WHITE.mid; // marco
      if (Math.abs(a - (door.a1 - 1.5)) < 0.6 && Math.abs(z - doorH / 2) < 0.8) return hex('#f0c84a'); // pomo
      return z % 4 < 1 ? woodDoor.shadow : woodDoor.mid;
    }
    // Ventanas
    for (const wn of wins[side]) {
      if (a >= wn.a0 && a < wn.a1 && z >= wn.z0 && z < wn.z1) {
        if (o.closed) return Math.floor(a + z) % 4 < 2 ? WOOD.mid : WOOD.dark; // cegada con tablas
        const ft = hd ? 0.55 : 1;
        const edge = a < wn.a0 + ft || a >= wn.a1 - ft || z < wn.z0 + ft || z >= wn.z1 - ft;
        if (edge) return frameCol;
        const midA = (wn.a0 + wn.a1) / 2;
        const mull = flat ? Math.floor(a - wn.a0) % 3 === 0
          : hd ? Math.abs(a - midA) < 0.75 * pt || (winH >= 6 && Math.abs(z - (wn.z0 + wn.z1) / 2) < 0.75 * pt)
            : Math.abs(a - midA) < 0.5 && winW >= 5;
        if (mull) return flat ? frameCol : WHITE.mid; // travesaño
        const lit = !o.suspended && !o.vacant && hash01(Math.floor(wn.a0), Math.floor(wn.z0), seed + 71) < (tier3 ? 0.95 : tier2 ? 0.75 : 0.5);
        const g = night ? glassNight(lit) : glassDay;
        let gc = z < (wn.z0 + wn.z1) / 2 ? g[1] : g[0];
        if (rich) {
          const t = toneRamp(g[1]);
          const k = (z - wn.z0) / (wn.z1 - wn.z0);
          gc = t[k > 0.66 ? 3 : k > 0.33 ? 2 : 1];
        }
        if (!hd) {
          if (!night && !rich && a < wn.a0 + 2 && z >= wn.z1 - 2) return hex('#ffffff'); // reflejo
          return gc;
        }
        if (uhd && z > wn.z0 + (wn.z1 - wn.z0) * 0.35 && (a < wn.a0 + ft + 0.9 || a >= wn.a1 - ft - 0.9)) {
          return hex(CURTAINS[Math.floor(hash01(Math.floor(wn.a0), Math.floor(wn.z0), seed + 74) * CURTAINS.length)]);
        }
        if (!night && !rich && ((a - wn.a0) + (z - wn.z0)) % 4 < 1) gc = mix(gc, [255, 255, 255, 255], 0.55); // reflejo en diagonal
        if (z >= wn.z1 - ft - pt || a < wn.a0 + ft + pt) gc = shade(gc, 0.8); // sombra interior
        return gc;
      }
      // alféizar y jardinera con flores
      if (tier2 && design.extra === 'flowers' && a >= wn.a0 - 0.5 && a < wn.a1 + 0.5 && z >= wn.z0 - 2 && z < wn.z0) {
        return z < wn.z0 - 1 ? ramp('#4ba35d').dark : ['#ef4444', '#f9a8d4', '#facc15'][Math.floor(a) % 3];
      }
      if (!o.closed && !flat && tier2) {
        if (a >= wn.a0 - 1 && a < wn.a1 + 1 && z >= wn.z0 - 1 && z < wn.z0) return WHITE.mid; // alféizar
        if (lintels && a >= wn.a0 - 1 && a < wn.a1 + 1 && z >= wn.z1 && z < wn.z1 + 1) return rp.light; // dintel
        if (shutters && z >= wn.z0 && z < wn.z1 && ((a >= wn.a0 - 1.3 && a < wn.a0) || (a >= wn.a1 && a < wn.a1 + 1.3))) return shutterCol; // postigos
      }
    }
    // Cinta de clausura
    if (o.closed && isFront && z >= wallH * 0.45 && z < wallH * 0.45 + 3 && Math.floor(a + z) % 6 < 3) return hex('#f2c230');
    return wallTexture(rp, a, z, x, y);
  };

  // El orden de pintura del volumen: objetos que quedan detrás de la casa, la casa y los de delante
  const centerKey = c * 2;
  props.sort((p, q) => p.k - q.k);
  if (stage.on) stage.doors.push(uv(A1 + 0.14, c));
  props.filter((p) => p.k < centerKey).forEach((p) => atDepth(p.k, p.draw));

  // Paredes: cara izquierda (v = A1) y derecha (u = A1)
  body.surface([[A0, A1, 0], [A1, A1, 0], [A1, A1, wallH], [A0, A1, wallH]], wallShader('L'));
  body.surface([[A1, A1, 0], [A1, A0, 0], [A1, A0, wallH], [A1, A1, wallH]], wallShader('R'));

  // Prisma pegado a la fachada: la cara que mira a la calle y la lateral reciben su propio sombreado
  const frontBox = (f0, f1, l0, l1, z0, z1, rp, fns) => {
    box(f0, f1, l0, l1, z0, z1, rp, front === 'u'
      ? { right: fns.front, left: fns.side, top: fns.top }
      : { left: fns.front, right: fns.side, top: fns.top });
  };
  const sideRamp = front === 'u' ? rampL : rampR;

  if (design.bay && big && tier2) {
    const lc = lat(3.7);
    const hw = 0.15;
    const bz0 = 3;
    const bz1 = bz0 + winH + 1;
    const glassBay = (u, v, z, x, y) => {
      if (o.closed) return Math.floor(Math.abs((front === 'u' ? v : u) * 16) + z) % 4 < 2 ? WOOD.mid : WOOD.dark;
      const a = Math.abs((front === 'u' ? v : u) - lc) * 16;
      if (a > hw * 16 - 0.9 || z < bz0 + 1 || z >= bz1 - 1) return WHITE.light;
      if (a < 0.5) return WHITE.mid;
      const lit = !o.suspended && !o.vacant && hash01(Math.round(lc * 50), 3, seed + 72) < 0.75;
      const g = night ? glassNight(lit) : glassDay;
      return z < (bz0 + bz1) / 2 ? g[1] : g[0];
    };
    const baySide = (u, v, z, x, y) => wallTexture(sideRamp, (front === 'u' ? u : v) * 16, z, x, y);
    frontBox(A1, A1 + 0.17, lc - hw - 0.02, lc + hw + 0.02, 1.5, bz0, WHITE, {});
    frontBox(A1, A1 + 0.14, lc - hw, lc + hw, bz0, bz1, rampL, { front: glassBay, side: baySide, top: () => roofRamp.mid });
    frontBox(A1, A1 + 0.17, lc - hw - 0.03, lc + hw + 0.03, bz1, bz1 + 1.5, roofRamp, {});
  }

  // -------------------------------------------------------------------------
  // VOLUMEN: tejado
  // -------------------------------------------------------------------------

  const e = 0.07; // alero
  const E0 = A0 - e;
  const E1 = A1 + e;
  const zw = wallH;
  const roofColor = (kind) => (u, v, z, x, y) => {
    const base = roofRamp[kind];
    let col;
    let line;
    if (rich) {
      // tejas redondeadas: sombra bajo cada una, brillo arriba y tono propio
      const t = toneRamp(base);
      const row = Math.floor(y / 6);
      const xo = x + (row % 2) * 6;
      const tx = ((xo % 12) + 12) % 12;
      const ty = y - row * 6;
      const curve = tx < 2 || tx > 9 ? 4 : 5;
      line = ty >= curve;
      const n = hash01(Math.floor(xo / 12), row, seed + 83);
      col = line ? t[0] : tx === 0 ? t[1] : ty === 0 ? t[1] : ty === 1 && tx > 2 && tx < 7 ? t[3] : n < 0.22 ? mix(t[2], t[1], 0.6) : n > 0.86 ? mix(t[2], t[3], 0.6) : t[2];
    } else if (hd) {
      const rh = 1.6 * S;
      const row = Math.floor(y / rh);
      const m = y - row * rh;
      const tw = 3 * S;
      const xo = (row % 2) * (tw / 2);
      const tx = (x + xo) % tw;
      line = m < 1;
      col = line ? shade(base, 0.8) : tx < 1 ? shade(base, 0.9) : m < 2 ? shade(base, 1.06) : base;
      if (uhd) col = shade(col, 0.94 + hash01(Math.floor((x + xo) / tw), row, seed + 83) * 0.12);
    } else {
      line = y % 3 === 0;
      col = line ? shade(base, 0.82) : ((x + Math.floor(y / 3) * 2) % 5 === 0 ? shade(base, 0.93) : base);
    }
    if (wear >= 50 && hash01(x, y, seed + 81) < (wear >= 75 ? 0.07 : 0.03)) col = roofRamp.shadow;
    if (rich) {
      // nieve por tejas enteras, no píxel a píxel
      const row = Math.floor(y / 6);
      if (hash01(Math.floor((x + (row % 2) * 6) / 12), row, seed + 7) < look.snow * 1.15) col = line ? SNOW.mid : SNOW.light;
    } else if (snowAt(x, y, 1.15, 7)) col = line ? SNOW.mid : SNOW.light;
    return col;
  };
  const roofZ = (u, v) => {
    if (shape === 'flat') return zw;
    if (shape === 'gable') {
      const d = front === 'u' ? Math.abs(v - c) : Math.abs(u - c);
      return zw + peak * Math.max(0, 1 - d / (E1 - c));
    }
    const k = Math.min((u - E0) / (c - E0), (E1 - u) / (E1 - c), (v - E0) / (c - E0), (E1 - v) / (E1 - c));
    return zw + peak * Math.max(0, Math.min(1, k));
  };

  if (shape === 'flat') {
    body.floor(E0, E1, E0, E1, zw, (u, v, z, x, y) => {
      let col = hash01(x, y, seed + 82) < 0.08 ? [214, 219, 226, 255] : [196, 202, 211, 255];
      if (snowAt(x, y, 1.15, 7)) col = SNOW.light;
      return col;
    });
    const railing = (u0, v0, u1, v1) => {
      const n = Math.max(2, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.12));
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const [x, y] = body.project(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n, zw);
        body.rect(x, y - 4, 1, 4, WHITE.mid);
        body.set(x, y - 5, WHITE.light);
        if (prev) body.line(prev[0], prev[1] - 4, x, y - 4, WHITE.light);
        prev = [x, y];
      }
    };
    if (design.extra === 'terrace' && tier2) {
      const deckRp = ramp('#d6b98c');
      body.floor(E0 + 0.08, E1 - 0.08, E0 + 0.08, E1 - 0.08, zw, (u, v, z, x, y) => (snowAt(x, y, 1.1, 7) ? SNOW.light : y % 3 === 0 ? deckRp.dark : deckRp.mid));
      railing(E0, E0, E0, E1);
      railing(E0, E0, E1, E0);
      if (big && tier3) {
        // pabellón de acceso a la azotea en el rincón de atrás
        const p0 = E0 + 0.14;
        const p1 = E0 + 0.5;
        const ph = 9;
        body.box(p0, p1, p0, p1, zw, zw + ph, rampL, {
          left: (u, v, z, x, y) => {
            const a = (u - p0) * 16;
            if (a >= 1.8 && a < 4.2 && z - zw < 6.5) return woodDoor.mid;
            return wallTexture(rampL, a, z - zw + 4, x, y);
          },
          right: (u, v, z, x, y) => {
            const a = (p1 - v) * 16;
            if (a >= 1.5 && a < 4.3 && z - zw >= 3 && z - zw < 6.5) return night ? glassNight(true)[0] : glassDay[0];
            return wallTexture(rampR, a, z - zw + 4, x, y);
          },
          top: roofColor('light'),
        });
        body.box(p0 - 0.03, p1 + 0.03, p0 - 0.03, p1 + 0.03, zw + ph, zw + ph + 1.5, roofRamp);
      }
      railing(E1, E0, E1, E1);
      railing(E0, E1, E1, E1);
    } else {
      // parapeto
      const rim = ramp(design.walls[0]);
      body.box(E0, E1, E0, E0 + 0.06, zw, zw + 3, rim);
      body.box(E0, E0 + 0.06, E0, E1, zw, zw + 3, rim);
      body.box(E0, E1, E1 - 0.06, E1, zw, zw + 3, rim);
      body.box(E1 - 0.06, E1, E0, E1, zw, zw + 3, rim);
    }
  } else if (shape === 'gable') {
    const gableTri = (verts, side) => body.surface(verts, (u, v, z, x, y) => {
      const a = side === 'L' ? (u - A0) * 16 : (A1 - v) * 16;
      // ventanita redonda en el hastial
      const cx = widthPx / 2;
      if (Math.hypot(a - cx, z - (zw + peak * 0.38)) < 1.6) return WHITE.light;
      return wallTexture(side === 'L' ? rampL : rampR, a, z, x, y);
    });
    if (front === 'u') {
      gableTri([[A1, A0, zw], [A1, A1, zw], [A1, c, zw + peak]], 'R');
      body.surface([[E0, E0, zw], [E1, E0, zw], [E1, c, zw + peak], [E0, c, zw + peak]], roofColor('mid'));
      body.surface([[E0, E1, zw], [E1, E1, zw], [E1, c, zw + peak], [E0, c, zw + peak]], roofColor('light'));
    } else {
      gableTri([[A0, A1, zw], [A1, A1, zw], [c, A1, zw + peak]], 'L');
      body.surface([[E0, E0, zw], [E0, E1, zw], [c, E1, zw + peak], [c, E0, zw + peak]], roofColor('mid'));
      body.surface([[E1, E0, zw], [E1, E1, zw], [c, E1, zw + peak], [c, E0, zw + peak]], roofColor('dark'));
    }
  } else {
    const apex = [c, c, zw + peak];
    body.surface([[E0, E0, zw], [E0, E1, zw], apex], roofColor('mid'));
    body.surface([[E0, E0, zw], [E1, E0, zw], apex], roofColor('mid'));
    body.surface([[E0, E1, zw], [E1, E1, zw], apex], roofColor('light'));
    body.surface([[E1, E0, zw], [E1, E1, zw], apex], roofColor('dark'));
  }

  // Detalles del diseño sobre el tejado
  if (design.extra === 'chimney' && shape !== 'flat' && tier2) {
    const cu = A0 + (A1 - A0) * 0.24;
    const cv = A0 + (A1 - A0) * 0.3;
    const s = big ? 0.07 : 0.05;
    const base = roofZ(cu, cv) - 1;
    body.box(cu - s, cu + s, cv - s, cv + s, base, base + (big ? 9 : 6), BRICK, { top: () => BRICK.dark });
    body.box(cu - s - 0.02, cu + s + 0.02, cv - s - 0.02, cv + s + 0.02, base + (big ? 9 : 6), base + (big ? 10.5 : 7.5), STONE);
    const [sx, sy] = body.project(cu, cv, base + (big ? 9 : 6));
    emitters.push({ x: sx - ox, y: sy - oy });
  }
  if (design.extra === 'terrace' && shape === 'flat' && tier2) {
    const [px, py] = body.project(c, c, zw + 1);
    body.rect(px - 1, py - 7, 1, 7, WHITE.dark);
    body.disk(px, py - 8, 4, ramp(['#f97316', '#ef4444', '#3b82f6'][Math.floor(hash01(seed, 4, 4) * 3)]));
    const [qx, qy] = body.project(c - 0.28, c + 0.2, zw + 1);
    body.disk(qx, qy - 2, 2, ramp('#4ba35d'));
  }
  if (design.extra === 'porch' && big && !tier2) {
    // alero sencillo y postes sobre la puerta
    const [ua, va] = uv(A1, c - 0.19);
    const [ub, vb] = uv(A1 + 0.26, c + 0.19);
    const zr = doorH + 1;
    body.box(Math.min(ua, ub), Math.max(ua, ub), Math.min(va, vb), Math.max(va, vb), zr, zr + 1, roofRamp);
    for (const l of [c - 0.17, c + 0.17]) {
      const [pu, pv] = uv(A1 + 0.24, l);
      const [x, y] = body.project(pu, pv, 0);
      body.rect(x, y - zr, 1, zr, WHITE.mid);
    }
  }
  if (design.extra === 'porch' && big && tier2) {
    // porche con tarima, escalones, barandilla, alero y postes
    const depth = 0.3;
    const half = 0.3;
    const zRoof = 12;
    const fb = A1 + depth;
    box(A1, fb, c - half, c + half, 0, 1.5, WOOD, { top: (u, v, z, x, y) => (x % 3 === 0 ? WOOD.mid : WOOD.light) });
    box(fb, fb + 0.1, c - 0.1, c + 0.1, 0, 0.8, STONE);
    box(A1, fb, c - half, c + half, zRoof, zRoof + 1, roofRamp);
    const rail = (l0, l1) => {
      const n = Math.max(2, Math.round(Math.abs(l1 - l0) / 0.09));
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const [x, y] = at(fb - 0.03, l0 + ((l1 - l0) * i) / n, 1.5);
        body.rect(x, y - 3, 1, 3, WHITE.mid);
        if (prev) body.line(prev[0], prev[1] - 3, x, y - 3, WHITE.light);
        prev = [x, y];
      }
    };
    rail(c - half + 0.03, c - 0.1);
    rail(c + 0.1, c + half - 0.03);
    for (const l of [c - half + 0.03, c + half - 0.03]) {
      const [x, y] = at(fb - 0.03, l, 0);
      body.rect(x, y - zRoof, 1, zRoof, WHITE.mid);
      body.set(x, y - zRoof, WHITE.light);
    }
    for (const l of [c - 0.2, c + 0.2]) {
      const [x, y] = at(A1 + 0.12, l, 1.5);
      body.rect(x - 1, y - 2, 3, 2, ramp('#c2410c').mid);
      body.disk(x, y - 3, 2, ramp('#4ba35d'));
    }
  }
  // Nivel 3: paneles solares en el faldón que mira a la calle (o en la azotea)
  if (level >= 3) {
    const sol = ramp('#1e3a8a');
    if (shape === 'flat') {
      body.box(c - 0.2, c + 0.1, c - 0.15, c + 0.15, zw + 1, zw + 3, sol, { top: () => sol.light });
    } else {
      const pv = [];
      const sOff = design.dormer && big ? 0.14 : 0; // los paneles dejan sitio a la buhardilla
      const u0 = front === 'u' ? (sOff ? c + 0.1 : E0 + 0.25) : c + 0.1;
      const u1 = front === 'u' ? E1 - 0.25 : E1 - 0.12;
      const v0 = front === 'u' ? c + 0.12 : (sOff ? c + 0.1 : E0 + 0.25);
      const v1 = front === 'u' ? E1 - 0.12 : E1 - 0.25;
      pv.push([u0, v0], [u1, v0], [u1, v1], [u0, v1]);
      if (shape !== 'gable') {
        const hu = 0.15;
        // en el tejado a cuatro aguas los paneles caben en el faldón central
        const cu = front === 'u' ? c + sOff : c + 0.42;
        const cv = front === 'u' ? c + 0.42 : c;
        pv.length = 0;
        pv.push([cu - hu, cv - 0.1], [cu + hu, cv - 0.1], [cu + hu, cv + 0.1], [cu - hu, cv + 0.1]);
        if (front === 'v') pv.length = 0, pv.push([cu - 0.1, cv - hu], [cu + 0.1, cv - hu], [cu + 0.1, cv + hu], [cu - 0.1, cv + hu]);
      }
      body.surface(pv.map(([u, v]) => [u, v, roofZ(u, v) + 0.6]), (u, v, z, x, y) => (((x + y) % 4 === 0) || (y % 3 === 0) ? sol.light : sol.mid));
    }
  }

  // Garaje adosado a un lado, a menor altura, con puerta seccional
  if (hasGarage) {
    const gz = Math.min(wallH, 9);
    const doorRp = ramp('#d8dee8');
    const garageFront = (u, v, z, x, y) => {
      const a = ((front === 'u' ? v : u) - A1) * 16;
      if (a >= 1 && a < 7 && z < 7) {
        if (o.closed) return Math.floor(a + z) % 3 === 0 ? woodDoor.shadow : WOOD.mid;
        if (z >= 6 || a < 1.8 || a >= 6.2) return WHITE.dark;
        return Math.floor(z) % 2 === 0 ? doorRp.mid : doorRp.light;
      }
      return wallTexture(front === 'u' ? rampR : rampL, a, z, x, y);
    };
    const garageSide = (u, v, z, x, y) => {
      const a = ((front === 'u' ? u : v) - (A0 + 0.25)) * 16;
      if (a >= 5 && a < 9 && z >= 3 && z < 7) {
        const g = night ? glassNight(!o.suspended && !o.vacant) : glassDay;
        return a < 5.9 || z < 3.9 || z >= 6.1 ? WHITE.light : (z < 5 ? g[1] : g[0]);
      }
      return wallTexture(sideRamp, a, z, x, y);
    };
    frontBox(A0 + 0.25, A1, A1, A1 + 0.5, 0, gz, rampL, { front: garageFront, side: garageSide, top: roofColor('light') });
  }

  // Buhardilla en el faldón que mira a la calle
  if (design.dormer && big && !flat && tier3) {
    const sl = shape === 'gable' && front === 'v';
    const du = sl ? c + 0.5 * (E1 - c) : c - 0.22;
    const dv = sl ? c - 0.22 : c + 0.5 * (E1 - c);
    const hs = 0.11;
    const dh = 6;
    const base = Math.min(roofZ(du - hs, dv - hs), roofZ(du + hs, dv - hs), roofZ(du - hs, dv + hs), roofZ(du + hs, dv + hs)) - 0.5;
    const dormerGlass = (dark) => (u, v, z, x, y) => {
      const a = ((sl ? v : u) - ((sl ? dv : du) - hs)) * 16;
      if (a < 0.8 || a >= 2.9 || z < base + 1.3 || z >= base + dh - 0.8) return WHITE.light;
      const lit = !o.suspended && !o.vacant && hash01(Math.round(du * 50), 5, seed + 73) < 0.75;
      const g = night ? glassNight(lit) : glassDay;
      const col = z < base + dh / 2 ? g[1] : g[0];
      return dark ? shade(col, 0.85) : col;
    };
    body.box(du - hs, du + hs, dv - hs, dv + hs, base, base + dh, rampL, { left: dormerGlass(false), right: dormerGlass(true), top: roofColor('light') });
    body.box(du - hs - 0.03, du + hs + 0.03, dv - hs - 0.03, dv + hs + 0.03, base + dh, base + dh + 1.5, roofRamp);
  }

  if (rich) {
    const edge = (a, b) => {
      if (near) { // zócalo y bajante finos, pegados al muro
        const p = ([u, v, z]) => [body.ox + (u - v) * 16, body.oy + (u + v) * 8 - z];
        near.stroke(...p(a), ...p(b), '#4a5266', 3);
        return;
      }
      const [x0, y0] = body.project(...a);
      const [x1, y1] = body.project(...b);
      body.line(x0, y0, x1, y1, hex('#22283a'));
    };
    edge([A1, A1, 0], [A1, A1, wallH]);
    edge([A1, A1, 0], [A0, A1, 0]);
    edge([A1, A1, 0], [A1, A0, 0]);
  }

  props.filter((p) => p.k >= centerKey).forEach((p) => atDepth(p.k, p.draw));

  // Estados globales del volumen
  if (o.suspended) {
    for (let i = 0; i < body.data.length; i += 4) {
      if (body.data[i + 3] === 0) continue;
      const g = (body.data[i] + body.data[i + 1] + body.data[i + 2]) / 3;
      for (let k = 0; k < 3; k++) body.data[i + k] = Math.round((body.data[i + k] * 0.45 + g * 0.55) * 0.82);
    }
  }
  body.outline(0.62);

  // Composición (útil para la vista previa y las pruebas)
  const comp = new PixelCanvas(W, H, ox, oy, S);
  comp.draw(ground);
  comp.draw(body);

  return { ground, body, comp, ox, oy, W, H, S, emitters, wallH };
}
