/**
 * CARRETERAS EN PIXEL ART
 *
 * Tramo de 2×2 casillas que se une a los tramos vecinos (roadMask: 1 = −v, 2 = +u, 4 = +v, 8 = −u):
 * suelto (placita), sin salida (glorieta de giro), recta, curva con el bordillo redondeado, cruce en T
 * y cruce de cuatro con pasos de cebra, líneas de detención y semáforos. La calzada se define con una
 * función de distancia (unión de brazos con esquinas redondeadas), así que bordillo, cuneta, líneas de
 * borde y nieve apartada siguen la curva exacta en cada densidad. Acera y carriles coinciden con los
 * de traffic.js (peatones por la acera, coches por el carril derecho).
 *
 * Sobre el agua (bridgeMask: casillas del tramo y las vecinas por delante que son agua) el tramo es un
 * puente: barandillas en los lados libres, canto del tablero, pilas que bajan al río y su sombra.
 *
 * Estados: estaciones (nieve apartada contra el bordillo, aguanieve y pisadas; hojas en las cunetas),
 * noche (farolas con su charco de luz y semáforos encendidos), desgaste (grietas, parches, pintura
 * gastada y baches) y cerrada por inspección (vallas y conos).
 */

import { hex, shade, mix, ramp, hash01 } from './pixel-canvas.js';
import { smooth } from './ground-hd.js';
import { PAVE, ASPHALT, SNOW, LEAF_STOPS, lerpStops } from './lot-kit.js';
import { polesOf, drawPost } from '../signals.js';
import { noise, ramp7 } from './mesh-kit.js';
import { openLot } from './lot-mesh.js';
import { createShopKit } from './shop-kit.js';
import { createGreens } from './park-mesh.js';
import { shrink } from './wreck-art.js';
import { dressStreet, streetWear, snapLamp, killTree, soilStreet } from './hood-lots.js';

const TOP = 26; // farolas y semáforos
const BOT = 14; // canto y pilas de los puentes
const SW = 0.2; // ancho de la acera (fracción del tramo, el mismo que usa el tráfico)

const ASPH = ramp('#4f5663');
const CURB = hex('#e4e8ee');
const YELLOW = hex('#f0c23b');
const PAINT = hex('#e9eef4');
const DECK = ramp('#a3acb8');
const SNOW_SHADE = hex('#c9d9ea');
const SLUSH = hex('#8f9aa8');
const WATER_SHADOW = [20, 45, 80, 90];
const GRANITE = ramp('#b9bec6');
const STUDS = ramp('#d8b25c');

/** Distancia con signo a un rectángulo de esquinas redondeadas (negativa dentro). */
function sdBox(a, b, a0, a1, b0, b1, r) {
  const qx = Math.abs(a - (a0 + a1) / 2) - ((a1 - a0) / 2 - r);
  const qy = Math.abs(b - (b0 + b1) / 2) - ((b1 - b0) / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

const frac = (t) => t - Math.floor(t);

/**
 * Forma de la calzada según las conexiones: función de distancia `sdf(a, b)` (a, b en fracción del
 * tramo) y eje central `center(a, b, u, v)` → [distancia, recorrido en casillas] o null.
 */
export function roadShape(mask) {
  const N = !!(mask & 1);
  const E = !!(mask & 2);
  const So = !!(mask & 4);
  const Wd = !!(mask & 8);
  const exits = N + E + So + Wd;
  const straight = mask === 5 || mask === 10;
  const corner = exits === 2 && !straight;
  const r = corner ? 0.24 : 0.14;
  const dead = exits === 1;
  const parts = [];
  if (E || Wd) parts.push([Wd ? -0.6 : dead ? 0.5 : SW, E ? 1.6 : dead ? 0.5 : 1 - SW, SW, 1 - SW]);
  if (N || So) parts.push([SW, 1 - SW, N ? -0.6 : dead ? 0.5 : SW, So ? 1.6 : dead ? 0.5 : 1 - SW]);
  if (!exits) parts.push([SW, 1 - SW, SW, 1 - SW]);
  const R = 0.37; // glorieta de giro de las calles sin salida
  const sdf = (a, b) => {
    let d = dead ? Math.hypot(a - 0.5, b - 0.5) - R : 9;
    for (const [a0, a1, b0, b1] of parts) d = Math.min(d, sdBox(a, b, a0, a1, b0, b1, r));
    return d;
  };
  const C = 0.65; // centro del arco del eje en las curvas
  const center = (a, b, u, v) => {
    if (!exits || exits >= 3) return null;
    if (corner) {
      const fa = E ? a : 1 - a;
      const fb = So ? b : 1 - b;
      if (fa >= C && fb >= C) return Math.abs(b - 0.5) < Math.abs(a - 0.5) ? [Math.abs(b - 0.5), u] : [Math.abs(a - 0.5), v];
      if (fa >= C) return [Math.abs(b - 0.5), u];
      if (fb >= C) return [Math.abs(a - 0.5), v];
      return [Math.abs(Math.hypot(fa - C, fb - C) - (C - 0.5)), Math.atan2(C - fb, C - fa) * (C - 0.5) * 2];
    }
    if (dead) {
      const out = E ? a - 0.5 : Wd ? 0.5 - a : So ? b - 0.5 : 0.5 - b;
      if (out < R + 0.05) return null;
      return E || Wd ? [Math.abs(b - 0.5), u] : [Math.abs(a - 0.5), v];
    }
    return mask === 10 ? [Math.abs(b - 0.5), u] : [Math.abs(a - 0.5), v];
  };
  return { N, E, S: So, W: Wd, exits, straight, corner, dead, sdf, center };
}

/**
 * Entradas de coches: «lado:desde-hasta» separadas por «;», con el lado 0 = −v, 1 = +u, 2 = +v, 3 = −u y las
 * medidas en casillas del tramo (0–2) a lo largo de ese lado.
 */
export const readCuts = (text) => (text ? text.split(';').map((c) => { const [s, r] = c.split(':'); const [a, b] = r.split('_'); return [+s, +a, +b]; }) : []);

const hypotOf = (a, b) => Math.sqrt(a * a + b * b);

/** ¿Es tablero de puente la casilla (i, j) del tramo (o la vecina por delante, i o j = 2)? */
const deckAt = (bridge, i, j) => {
  if (i < 2 && j < 2) return !!(bridge & (1 << (j * 2 + i)));
  if (i === 2 && j < 2) return !!(bridge & (16 << j));
  if (j === 2 && i < 2) return !!(bridge & (64 << i));
  return false;
};

/**
 * @param {{S?:number, mask?:number, bridge?:number, lot?:number, night?:boolean, wear?:number,
 *   closed?:boolean, season?:object, seed?:number}} o
 */
export function renderRoad(o) {
  const S = o.S || 1;
  // de lejos se reduce el dibujo de cerca; el suelo recupera su rombo exacto y opaco para que los tramos casen sin juntas
  if (S < 2) {
    const near = renderRoad({ ...o, S: 2 });
    const out = shrink(near, S);
    const { ground, body } = out;
    if (!o.bridge) ground.data.fill(0); // (en los puentes se conservan el tablero y las pilas)
    ground.floor(0, 2, 0, 2, 0, (u, v, z, x, y) => {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const q = ((y * 2 + (k >> 1)) * near.ground.pw + x * 2 + (k & 1)) * 4;
        if (near.ground.data[q + 3] < 255) continue;
        r += near.ground.data[q]; g += near.ground.data[q + 1]; b += near.ground.data[q + 2]; a++;
      }
      return a ? [Math.round(r / a), Math.round(g / a), Math.round(b / a), 255] : ASPH.mid;
    });
    const comp = new ground.constructor(out.W, out.H, out.ox, out.oy, S);
    comp.draw(ground);
    comp.draw(body);
    if (o.night) body.lamps = near.body.lamps;
    return { ...out, comp };
  }
  const mask = (o.mask || 0) & 15;
  const bridge = o.bridge || 0;
  const lot = (o.lot || 0) % 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const seed = o.seed || 0;
  const c0 = openLot({ ...o, S, rotation: 0, season: look, suspended: false, damage: 0, burnt: false }, { w: 2, top: TOP, walk: 0, bare: true, margin: 8, bottom: BOT });
  const { ground, body, snowAt } = c0;
  const pave = c0.tiles('#cfd6dd', 0.25, 0.25, { vary: 0.35, k: 0 });
  const sh = roadShape(mask);
  const wear = streetWear(o.hood, o.wear); // en un barrio que decae, el firme también
  const worn = wear >= 75 ? 2 : wear >= 50 ? 1 : 0;
  const fade = worn === 2 ? 0.55 : worn === 1 ? 0.3 : 0;
  const snow = look.snow || 0;
  const leaves = look.tint > 0.4 ? look.tint * (1 - look.cover * 0.5) * 0.3 : 0;
  const cuts = readCuts(o.cuts);
  /** ¿Cae el punto en el rebaje de una entrada? `grow` la abre un poco en el bordillo. */
  const inCut = (u, v, grow = 0) => cuts.some(([s, a, b]) => {
    const [along, deep] = s === 0 ? [u, v] : s === 1 ? [v, 2 - u] : s === 2 ? [u, 2 - v] : [v, u];
    return deep < 0.52 && along > a - grow && along < b + grow;
  });
  const LW = S >= 2 ? 0.026 : 0.034; // grosor de las marcas (≈ 1 píxel lógico)
  const J = S >= 2 ? 0.05 : 0.08; // juntas de la acera
  const h = (k) => hash01(lot * 7 + k, mask * 3 + bridge, seed + 61);

  // --- detalles fijos del tramo (en fracción del tramo) ---
  const manholes = [];
  if (sh.E || sh.W) manholes.push([0.28 + h(1) * 0.44, h(2) < 0.5 ? 0.36 : 0.64]);
  if (sh.N || sh.S) manholes.push([h(3) < 0.5 ? 0.36 : 0.64, 0.28 + h(4) * 0.44]);
  if (!sh.exits) manholes.push([0.5, 0.5]);
  const manhole = manholes[lot % manholes.length];
  const grates = []; // rejillas junto al bordillo de los lados libres
  if (!sh.N && (sh.E || sh.W)) grates.push([0.3 + h(5) * 0.4, SW + 0.035, true]);
  if (!sh.S && (sh.E || sh.W)) grates.push([0.3 + h(6) * 0.4, 1 - SW - 0.035, true]);
  if (!sh.W && (sh.N || sh.S)) grates.push([SW + 0.035, 0.3 + h(7) * 0.4, false]);
  if (!sh.E && (sh.N || sh.S)) grates.push([1 - SW - 0.035, 0.3 + h(8) * 0.4, false]);
  // desgaste: parches de asfalto nuevo y baches (en casillas del tramo)
  const patches = [];
  const holes = [];
  for (let k = 0; k < (worn ? 2 + worn : 0); k++) {
    const pa = 0.25 + hash01(k, lot, seed + 71) * 0.5;
    const pb = 0.25 + hash01(k, lot, seed + 72) * 0.5;
    if (sh.sdf(pa, pb) < -0.08) patches.push([pa * 2 - 0.12, pa * 2 + 0.12 + hash01(k, 1, seed + 73) * 0.15, pb * 2 - 0.1, pb * 2 + 0.1]);
  }
  for (let k = 0; k < (worn === 2 ? 4 : 0); k++) {
    const pa = 0.25 + hash01(k, lot, seed + 74) * 0.5;
    const pb = 0.25 + hash01(k, lot, seed + 75) * 0.5;
    if (sh.sdf(pa, pb) < -0.08) holes.push([pa * 2, pb * 2, 0.07 + hash01(k, 2, seed + 76) * 0.06]);
  }

  // --- puente: sombra, pilas y canto del tablero (antes que el suelo, que tapa lo que queda debajo) ---
  if (bridge & 15) {
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        if (!deckAt(bridge, i, j)) continue;
        if (!deckAt(bridge, i + 1, j)) {
          ground.floor(i + 1, i + 1.4, j, j + 1, 0, () => WATER_SHADOW);
          ground.box(i + 0.86, i + 0.98, j + 0.4, j + 0.6, -11, -3, DECK);
          ground.floor(i + 0.98, i + 1.04, j + 0.38, j + 0.62, -11, () => hex('#dff1fa'));
          ground.surface([[i + 1, j, 0], [i + 1, j + 1, 0], [i + 1, j + 1, -3], [i + 1, j, -3]], (u, v, z) => (z > -0.8 ? DECK.mid : DECK.dark));
        }
        if (!deckAt(bridge, i, j + 1)) {
          ground.floor(i, i + 1, j + 1, j + 1.4, 0, () => WATER_SHADOW);
          ground.box(i + 0.4, i + 0.6, j + 0.86, j + 0.98, -11, -3, DECK);
          ground.floor(i + 0.38, i + 0.62, j + 0.98, j + 1.04, -11, () => hex('#dff1fa'));
          ground.surface([[i, j + 1, 0], [i + 1, j + 1, 0], [i + 1, j + 1, -3], [i, j + 1, -3]], (u, v, z) => (z > -0.8 ? DECK.light : DECK.mid));
        }
      }
    }
  }

  // --- suelo: acera, bordillo, calzada y marcas ---
  const leafAt = (x, y) => lerpStops(LEAF_STOPS, 0.35 + hash01(x, y, seed + 81) * 0.65);
  ground.floor(0, 2, 0, 2, 0, (u, v, z, x, y) => {
    const a = u / 2;
    const b = v / 2;
    const d = sh.sdf(a, b);
    const n = hash01(x, y, seed + 1);
    // entrada de coches: el bordillo baja y la acera se asfalta
    if (cuts.length && d >= -0.004 && inCut(u, v, Math.max(0, 0.1 - d * 0.8))) {
      if (snowAt(x, y, 0.6)) return SNOW.light;
      if (d < 0.02) return shade(CURB, 0.72);
      return n < 0.06 ? ASPHALT.light : ASPHALT.mid;
    }
    // acera de losas (con pisadas en la nieve y hojas junto al bordillo)
    if (d >= 0.035) {
      let col;
      if (S < 2) { col = n < 0.07 ? PAVE.light : PAVE.mid; if (frac(u * 2) < J || frac(v * 2) < J) col = PAVE.dark; } else {
        col = pave(u, v, x, y);
        // banda de granito junto al bordillo y botones de aviso ante los pasos de cebra
        if (d < 0.075) { const q = frac((u + v) * 2.5); col = d > 0.068 ? GRANITE.dark : q < 0.05 ? GRANITE.dark : hash01(Math.floor((u + v) * 2.5), 3, seed) < 0.35 ? shade(GRANITE.mid, 0.95) : GRANITE.mid; }
        if (sh.exits >= 3 && d < 0.1 && d > 0.04) {
          const near = (on, e, w) => on && e > 0.81 && e < 0.97 && w;
          const corner = (Math.min(a, 1 - a) < SW + 0.02 && Math.min(b, 1 - b) < SW + 0.02);
          if (corner && (near(sh.E, a, b < SW || b > 1 - SW) || near(sh.W, 1 - a, b < SW || b > 1 - SW) || near(sh.S, b, a < SW || a > 1 - SW) || near(sh.N, 1 - b, a < SW || a > 1 - SW))) col = frac(u * 16) < 0.45 && frac(v * 16) < 0.45 ? STUDS.light : STUDS.mid;
        }
      }
      if (leaves && d < 0.12 && hash01(x, y, seed + 5) < leaves * 0.4) col = leafAt(x, y);
      if (leaves && S >= 2) { // montones que arrastra el viento
        const heap = noise(u * 5, v * 5, seed + 61) + (d < 0.14 ? 0.1 : 0) - 0.9 + leaves * 0.35;
        if (heap > 0 && hash01(x, y >> 1, seed + 62) < 0.35 + heap * 5) col = leafAt(x >> 1, y);
      }
      if (snowAt(x, y, 1.05)) {
        // de cerca, ondulaciones suaves en lugar de grano
        const soft = S >= 4 ? smooth(x / 14, y / 7, seed + 16) : 0;
        col = S >= 4 ? (soft > 0.66 ? mix(SNOW.light, SNOW_SHADE, 0.55) : SNOW.light) : n < 0.15 ? SNOW_SHADE : SNOW.light;
        if (snow > 0.3 && Math.abs(d - 0.1) < LW && frac((u + v) * 4) < 0.18) col = hex('#aebfd2'); // pisadas
      }
      return col;
    }
    if (d >= 0) { // bordillo: piezas de granito con el canto en sombra
      if (snowAt(x, y, 1.1)) return SNOW.light;
      if (S < 2) return CURB;
      const c = sh.center(a, b, u, v);
      return d < 0.007 ? shade(CURB, 0.62) : d > 0.03 ? shade(CURB, 0.86) : frac((c ? c[1] : u + v) * 2) < 0.03 ? shade(CURB, 0.78) : CURB;
    }
    let col = n < 0.08 ? ASPH.light : n > 0.97 ? ASPH.dark : ASPH.mid;
    // en Ultra el grano va en motas suaves y escasas, no píxel a píxel
    const axis = sh.center(a, b, u, v);
    if (S >= 2) {
      const grain = hash01(x, y, seed + 2);
      col = grain < 0.09 ? mix(ASPH.mid, ASPH.light, 0.42) : grain > 0.94 ? shade(ASPH.mid, 0.9) : ASPH.mid;
      if (noise(u * 5 + lot * 9, v * 5, seed + 8) > 0.64) col = shade(col, 0.96);
      if (axis) { // rodadas más oscuras y goteo de aceite en medio del carril
        const q = Math.abs(axis[0] - 0.15);
        if (Math.abs(q - 0.05) < 0.02) col = shade(col, 0.93);
        else if (q < 0.014 && noise(u * 16, v * 16, seed + 21) > 0.5) col = shade(col, 0.88);
      } else if (sh.exits >= 3 && hypotOf(a - 0.5, b - 0.5) < 0.2 && noise(u * 9, v * 9, seed + 22) > 0.6) col = shade(col, 0.93);
    }
    if (d > -0.03) col = S >= 2 ? (d > -0.005 ? shade(ASPH.mid, 0.7) : shade(col, 0.87)) : ASPH.dark; // cuneta
    for (const [u0, u1, v0, v1] of patches) {
      if (u > u0 && u < u1 && v > v0 && v < v1) col = u - u0 < 0.03 || v - v0 < 0.03 ? shade(ASPH.mid, 0.82) : n < 0.1 ? ASPH.mid : shade(ASPH.mid, 0.88);
    }
    // marcas: borde blanco, eje amarillo discontinuo, cebra y líneas de detención
    const paint = hash01(x, y, seed + 9) >= fade + (S >= 2 && noise(u * 14, v * 14, seed + 31) > 0.7 ? 0.08 + fade * 0.6 : 0);
    if (paint && d > -0.06 && d < -0.06 + LW) col = PAINT;
    if (paint && axis && axis[0] < LW / 2 && frac(axis[1] * 2) < 0.52) col = YELLOW;
    if (sh.exits >= 3) {
      const zebra = (along, across, lo) => along > lo && along < lo + 0.12 && across > SW + 0.02 && across < 1 - SW - 0.02;
      const stripeU = frac(v * 5) < 0.5;
      const stripeV = frac(u * 5) < 0.5;
      if (paint && ((sh.E && zebra(a, b, 0.83) && stripeU) || (sh.W && zebra(1 - a, b, 0.83) && stripeU)
        || (sh.S && zebra(b, a, 0.83) && stripeV) || (sh.N && zebra(1 - b, a, 0.83) && stripeV))) col = PAINT;
      // línea de detención en el carril que llega (el derecho del sentido de la marcha)
      const stop = (along, lane) => along > 0.95 && along < 0.99 && lane;
      if (paint && ((sh.E && stop(a, b > SW && b < 0.5)) || (sh.W && stop(1 - a, b > 0.5 && b < 1 - SW))
        || (sh.S && stop(b, a > 0.5 && a < 1 - SW)) || (sh.N && stop(1 - b, a > SW && a < 0.5)))) col = PAINT;
    }
    // tapa de alcantarilla y rejillas
    if (manhole) {
      const r = Math.hypot(u - manhole[0] * 2, v - manhole[1] * 2);
      if (r < 0.105) col = r > 0.095 ? hex('#3a3f47') : r > 0.08 ? hex('#7d8591') : r < 0.02 ? hex('#3a3f47') : (Math.floor(u * 34) + Math.floor(v * 34)) % 2 ? hex('#565d68') : hex('#6b7380');
    }
    for (const [ga, gb, alongU] of grates) {
      const along = alongU ? a - ga : b - gb;
      const across = alongU ? b - gb : a - ga;
      if (Math.abs(along) < 0.04 && Math.abs(across) < 0.018) col = frac((alongU ? u : v) * 30) < 0.5 ? hex('#2b3038') : hex('#6b7380');
    }
    for (const [hu, hv, hr] of holes) {
      const r = Math.hypot(u - hu, (v - hv) * 1.2);
      if (r < hr) col = r > hr - 0.025 && u + v < hu + hv ? hex('#7b8390') : hex('#2b2f36');
    }
    // invierno: asfalto mojado, aguanieve y nieve apartada contra el bordillo
    if (snow > 0.05) {
      col = shade(col, 1 - 0.12 * snow);
      const near = S >= 4;
      if (near) { // roderas de aguanieve con el borde deshecho
        const s = smooth(x / 22, y / 11, seed + 12);
        if (axis) { // limpio por donde ruedan los coches; la aguanieve queda entre roderas y junto al eje
          const q = Math.abs(Math.abs(axis[0] - 0.15) - 0.05);
          const depth = q - 0.034 + (s - 0.5) * 0.05;
          if (depth > 0.004 && snow > 0.2) col = depth > 0.012 ? (hash01(x >> 1, y >> 1, seed + 18) < 0.05 ? SNOW_SHADE : SLUSH) : mix(col, SLUSH, 0.5);
        } else if (s > 0.74 - snow * 0.12) col = s > 0.81 - snow * 0.12 ? SLUSH : mix(col, SLUSH, 0.5);
      } else if (hash01(x >> 2, y >> 2, seed + 12) < snow * 0.16 && n < 0.6) col = SLUSH;
      const bank = 0.05 + 0.06 * snow + ((near ? smooth(x / 9, y / 5, seed + 14) : hash01(x >> 1, y >> 1, seed + 14)) - 0.5) * (near ? 0.06 : 0.03);
      if (d > -bank && snowAt(x, y, 1.3, 15)) col = d < -bank + 0.02 ? SNOW_SHADE : SNOW.light;
    }
    // otoño: hojas en la cuneta
    if (leaves && d > -0.07 && hash01(x, y, seed + 6) < leaves) col = leafAt(x, y);
    return col;
  });

  // grietas del desgaste (sobre el suelo ya pintado)
  for (let k = 0; k < worn * 3; k++) {
    let u = 0.4 + hash01(k, lot, seed + 91) * 1.2;
    let v = 0.4 + hash01(k, lot, seed + 92) * 1.2;
    if (sh.sdf(u / 2, v / 2) > -0.05) continue;
    for (let s = 0; s < 4; s++) {
      const nu = u + (hash01(k, s, seed + 93) - 0.5) * 0.3;
      const nv = v + (hash01(k, s, seed + 94) - 0.5) * 0.3;
      if (sh.sdf(nu / 2, nv / 2) > -0.03) break;
      const [x0, y0] = ground.project(u, v);
      const [x1, y1] = ground.project(nu, nv);
      ground.line(x0, y0, x1, y1, shade(ASPH.mid, 0.6));
      u = nu;
      v = nv;
    }
  }

  return soilStreet(furnish(o, c0, { sh, mask, lot, S, seed, bridge, inCut, worn }), o.hood, lot);
}

/** Mobiliario de la calle: farolas, árboles en su alcorque, bancos, buzones, bocas de riego, barandillas y vallas. */
function furnish(o, c, { sh, mask, lot, S, seed, bridge, inCut }) {
  const { m, A, fl, snowAt } = c;
  const K = createShopKit(c);
  c.K = K;
  const G = createGreens(c);
  const { box, tube, ball, mat, path, turn } = m;
  const steel = A.metal('#3b4658', 0.5);
  const flip = lot % 2 === 1;
  const hood = o.hood || ''; // lo que se nota del barrio (hood-look.js)
  const onDeck = (u, v) => !!(bridge & 15) && deckAt(bridge, Math.min(1, Math.floor(u)), Math.min(1, Math.floor(v)));
  const clearAt = (u, v, r) => !inCut(u, v, r) && !inCut(u - r, v, 0) && !inCut(u + r, v, 0) && !inCut(u, v - r, 0) && !inCut(u, v + r, 0);

  // ---- piezas ----
  const pit = (u, v, kind) => { // árbol en su alcorque, con reja de hierro
    if (o.closed) return;
    fl(u - 0.1, u + 0.1, v - 0.085, v + 0.085, (f, l, x, y) => { if (snowAt(x, y, 0.8)) return SNOW.light; const e = Math.max(Math.abs(f - u) / 0.1, Math.abs(l - v) / 0.085); return e > 0.86 ? hex('#8a919c') : hypotOf(f - u, l - v) < 0.035 ? hex('#5d4230') : frac(Math.max(Math.abs(f - u), Math.abs(l - v)) * 34) < 0.5 ? hex('#3b424d') : hex('#6d5038'); });
    if (hood === 'a') killTree(c, u, v, lot); else A.tree(u, v, 0.66, kind);
  };
  const hydrant = (u, v) => { const r = mat('#d93a2b', null, { gloss: 0.4 }); tube([u, v, 0], [u, v, 0.016], 0.03, 0.03, r, 8); tube([u, v, 0.016], [u, v, 0.1], 0.02, 0.02, r, 8); ball([u, v, 0.102], [0.024, 0.024, 0.02], r, 6, [0, Math.PI / 2]); tube([u, v, 0.12], [u, v, 0.135], 0.008, 0.008, mat('#f2c230'), 5); tube([u - 0.034, v, 0.07], [u + 0.034, v, 0.07], 0.01, 0.01, r, 6); tube([u, v, 0.06], [u, v + 0.034, 0.06], 0.013, 0.013, mat('#f2c230'), 7); };
  const mailbox = (u, v, a) => turn([u, v, 0], a, () => { const q = mat('#f2b52f', null, { gloss: 0.4 }); tube([0, 0, 0], [0, 0, 0.19], 0.04, 0.04, q, 12); tube([0, 0, 0.03], [0, 0, 0.045], 0.043, 0.043, mat('#2f5f9a'), 12); tube([0, 0, 0.19], [0, 0, 0.2], 0.047, 0.047, q, 12); ball([0, 0, 0.2], [0.044, 0.044, 0.024], q, 7, [0, Math.PI / 2]); box(0.036, 0.046, -0.022, 0.022, 0.145, 0.158, mat('#22303f')); });
  const rack = (u, v, a) => turn([u, v, 0], a, () => { for (const y of [-0.13, 0, 0.13]) path([[-0.05, y, 0], [-0.05, y, 0.09], [0, y, 0.12], [0.05, y, 0.09], [0.05, y, 0]], 0.008, A.metal('#c3ccd8', 0.8), 5); if (!o.closed) { A.bike(0, 0.04, 0, ['#2f8fd0', '#d9402f', '#3f9a63', '#e0a13a'][(seed + lot) % 4]); } });
  const news = (u, v, a) => turn([u, v, 0], a, () => { for (const [y, col] of [[-0.05, '#d9402f'], [0.05, '#2f6fd0']]) { const q = mat(col, null, { gloss: 0.4 }); box(-0.035, 0.035, y - 0.043, y + 0.043, 0.03, 0.17, q, { f: mat(col, (p) => { if (p.b > 0.085 && p.b < 0.155 && Math.abs(p.a - y) < 0.032) p.r = ramp7(p.b > 0.135 ? '#39465e' : '#eef2f6'); }) }); box(-0.02, 0.02, y - 0.01, y + 0.01, 0, 0.03, steel); } });
  const meter = (u, v) => { tube([u, v, 0], [u, v, 0.17], 0.008, 0.008, steel, 5); box(u - 0.02, u + 0.02, v - 0.022, v + 0.022, 0.17, 0.235, A.metal('#5b6675', 0.6), { f: mat('#5b6675', (p) => { if (p.b > 0.2) p.r = ramp7('#bfe3ee'); }) }); };
  const sign = (u, v, a, kind) => turn([u, v, 0], a, () => { tube([0, 0, 0], [0, 0, 0.56], 0.008, 0.008, A.metal('#aeb8c4', 0.7), 5); const z = 0.5; if (kind === 'stop') { const P = Array.from({ length: 8 }, (_, i) => { const t = ((i + 0.5) / 8) * 2 * Math.PI; return [0.012, Math.cos(t) * 0.066, z + Math.sin(t) * 0.066]; }); m.poly(P, mat('#d9302b', (p) => { const r = hypotOf(p.a, p.b - z); if (r > 0.053 || (Math.abs(p.b - z) < 0.012 && Math.abs(p.a) < 0.04)) p.r = ramp7('#ffffff'); }), P.map((p) => [p[1], p[2]]), [1, 0, 0]); } else box(0.008, 0.014, -0.05, 0.05, z - 0.05, z + 0.05, mat('#2563c0'), { f: mat('#2563c0', (p) => { const [x, y] = [-p.a, p.b - z]; if (Math.max(Math.abs(x), Math.abs(y)) > 0.042 || (Math.abs(x + 0.014) < 0.008 && Math.abs(y) < 0.028) || (hypotOf(x - 0.002, y - 0.011) < 0.021 && hypotOf(x - 0.002, y - 0.011) > 0.009 && x > -0.01)) p.r = ramp7('#ffffff'); }) }); });
  const bench = (u, v, a) => turn([u, v, 0], a, () => A.bench(0, 0, 'l', '#9a6236'));
  const box2 = (u, v) => { K.planter(u - 0.13, u + 0.13, v - 0.045, v + 0.045, 0.08, A.concrete('#b9b4a8'), {}); };
  const snapped = (hood === 'a' && lot !== 3) || (hood === 'm' && lot % 2 === 0); // farolas que nadie arregla
  const lampAt = (u, v, dir) => (snapped ? snapLamp(c, u, v) : K.streetLamp(u, v, 0.94, dir, true));

  // ---- reparto por lados libres (peatones por el medio de la acera: todo va pegado al bordillo) ----
  // lado: [fijo en u o en v, valor, giro hacia la calzada, sentido del brazo de la farola]
  const sides = [];
  if (!sh.N) sides.push({ name: 'N', at: (t) => [t, 0.31], turn: Math.PI / 2, arm: [0, 1], back: true });
  if (!sh.W) sides.push({ name: 'W', at: (t) => [0.31, t], turn: 0, arm: [1, 0], back: true });
  if (!sh.S) sides.push({ name: 'S', at: (t) => [t, 1.69], turn: -Math.PI / 2, arm: [0, -1], back: false });
  if (!sh.E) sides.push({ name: 'E', at: (t) => [1.69, t], turn: Math.PI, arm: [-1, 0], back: false });
  const place = (side, t, r, draw) => {
    for (const q of [t, t + 0.2, t - 0.2, t + 0.36, t - 0.36]) {
      const [u, v] = side.at(q);
      if (q < 0.12 || q > 1.88 || onDeck(u, v) || !clearAt(u, v, r)) continue;
      if (Math.min(...[[0, 0], [2, 0], [0, 2], [2, 2]].map(([a, b]) => hypotOf(u - a, v - b))) < 0.3) continue;
      draw(u, v, side.turn);
      return;
    }
  };
  const lampOn = (side, t) => { // la farola va también en los puentes
    for (const q of [t, t + 0.3, t - 0.3, t + 0.5]) { const [u, v] = side.at(q); if (q > 0.1 && q < 1.9 && clearAt(u, v, 0.05)) { lampAt(u, v, side.arm); return; } }
  };
  const KIND = ['round', 'tall', 'blossom', 'round'][(lot + seed) % 4];
  const sets = {
    back: [
      (s) => { place(s, 1.0, 0.12, (u, v) => pit(u, v, KIND)); place(s, 1.62, 0.05, hydrant); place(s, 0.42, 0.14, bench); },
      (s) => { lampOn(s, 1.2); place(s, 0.56, 0.14, bench); place(s, 0.88, 0.05, (u, v) => G.bin(u, v)); place(s, 1.7, 0.06, (u, v, a) => sign(u, v, a, 'park')); },
      (s) => { place(s, 0.48, 0.12, (u, v) => pit(u, v, KIND)); place(s, 1.5, 0.12, (u, v) => pit(u, v, KIND)); place(s, 1.0, 0.05, meter); },
      (s) => { lampOn(s, 1.2); place(s, 0.6, 0.12, (u, v) => pit(u, v, KIND)); place(s, 1.62, 0.1, news); },
    ],
    near: [
      (s) => { lampOn(s, 0.8); place(s, 1.3, 0.16, (u, v, a) => turn([u, v, 0], a - Math.PI / 2, () => box2(0, 0))); place(s, 1.66, 0.05, (u, v) => G.bin(u, v)); },
      (s) => { place(s, 0.5, 0.06, mailbox); place(s, 1.4, 0.16, (u, v, a) => turn([u, v, 0], a - Math.PI / 2, () => box2(0, 0))); },
      (s) => { lampOn(s, 0.8); place(s, 1.4, 0.2, rack); },
      (s) => { place(s, 0.55, 0.14, bench); place(s, 1.5, 0.05, hydrant); place(s, 0.9, 0.05, meter); },
    ],
  };
  if (sh.straight && lot === 1 && ['p', 'k', '2', 'm', 'a'].includes(hood)) sets.back[1] = (s) => lampOn(s, 1.78); // esa acera es de la parada
  const lone = (s, t) => { lampOn(s, t); };
  if (!sh.exits) { // placita: un corro de bolardos y jardineras
    lone(sides[0], 0.3);
    place(sides[1], 1.0, 0.14, bench); place(sides[2], 1.0, 0.12, (u, v, a) => turn([u, v, 0], a - Math.PI / 2, () => box2(0, 0))); place(sides[0], 1.3, 0.12, (u, v) => pit(u, v, KIND)); place(sides[3], 1.0, 0.05, (u, v) => G.bin(u, v));
  } else if (sh.straight) for (const s of sides) sets[s.back ? 'back' : 'near'][lot](s);
  else if (sh.dead) {
    const end = sides.find((s) => s.name === (sh.E ? 'W' : sh.W ? 'E' : sh.S ? 'N' : 'S'));
    const [u, v] = end.at(1); const k = end.back ? -0.14 : 0.14; // el fondo de la glorieta llega casi al borde
    if (clearAt(u, v, 0.05)) lampAt(...(end.name === 'W' || end.name === 'E' ? [u + k, v] : [u, v + k]), end.arm);
    for (const [a, b] of [[0.2, 0.2], [1.8, 0.2], [0.2, 1.8], [1.8, 1.8]]) if (!onDeck(a, b) && clearAt(a, b, 0.1) && a + b < 2.4) pit(a, b, a + b < 1 ? KIND : 'round');
  } else if (sh.corner) {
    const [cu, cv] = [sh.E ? 0.25 : 1.75, sh.S ? 0.235 : 1.765];
    if (clearAt(cu, cv, 0.05)) lampAt(cu, cv, [sh.E ? 0.7 : -0.7, sh.S ? 0.7 : -0.7]);
    sides.forEach((s, i) => { const t = (s.name === 'N' || s.name === 'S') === true ? (sh.E ? 1.3 : 0.7) : (sh.S ? 1.3 : 0.7); if (s.back) place(s, t, 0.12, (u, v) => (lot % 2 === i % 2 ? pit(u, v, KIND) : bench(u, v, s.turn))); else place(s, t, 0.05, i % 2 ? hydrant : (u, v) => G.bin(u, v)); });
  } else if (sh.exits === 3) { const s = sides[0]; lone(s, 1); if (s.back) { place(s, 0.6, 0.12, (u, v) => pit(u, v, KIND)); place(s, 1.45, 0.14, bench); } else { place(s, 0.6, 0.06, mailbox); place(s, 1.45, 0.05, (u, v) => G.bin(u, v)); } }

  if (hood && !o.closed) {
    const safe = (u, v, r) => !onDeck(u, v) && clearAt(u, v, r);
    dressStreet(c, { hood, lot, S, sides, straight: sh.straight, clearAt: safe, night: o.night, snow: (o.season && o.season.snow) || 0 });
  }

  if (sh.exits >= 3) {
    if (o.night) for (const [a, b] of [[0.5, 0.5], [1.5, 1.5], [1, 1]]) m.lamp([a, b, 0.6], 1, 1.6, 0.5); // alumbrado del cruce
    // en la ciudad los semáforos los ponen los motores (signals.js), para ordenarlos con los coches;
    // aquí solo se dibujan en la portada y el catálogo, que no se mueven
    if (o.lit) polesOf(mask).forEach((pole) => {
      const light = (pole.axis === 'u') === flip ? 'green' : 'red';
      c.sprite(pole.u, pole.v, (x, y) => drawPost((bx, by, w, h, col) => {
        const [x0, y0] = [Math.round((x + bx) * S), Math.round((y + by) * S)];
        for (let j = 0; j < Math.round(h * S); j++) for (let i = 0; i < Math.round(w * S); i++) c.body.setPhys(x0 + i, y0 + j, hex(col));
      }, light, S >= 4 ? S : 0, pole.arm));
    });
  }

  // ---- barandillas del puente en los lados libres: murete, barrotes y pasamanos ----
  const railing = (u0, v0, u1, v1) => {
    const e = 0.022;
    const stone = A.stone('#b4bac2', 0.06);
    box(u0 - (u0 === u1 ? e : 0), u1 + (u0 === u1 ? e : 0), v0 - (v0 === v1 ? e : 0), v1 + (v0 === v1 ? e : 0), 0, 0.045, stone);
    for (let k = 0; k <= 8; k++) { const t = k / 8; const [a, b] = [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t]; const post = k % 4 === 0; tube([a, b, 0.045], [a, b, post ? 0.2 : 0.17], post ? 0.014 : 0.005, post ? 0.014 : 0.005, steel, post ? 6 : 4); if (post) ball([a, b, 0.21], 0.018, steel, 5); }
    for (const z of [0.085, 0.175]) tube([u0, v0, z], [u1, v1, z], 0.009, 0.009, steel, 5);
  };
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    if (!deckAt(bridge, i, j)) continue;
    if (j === 0 && !sh.N) railing(i, 0.04, i + 1, 0.04);
    if (j === 1 && !sh.S) railing(i, 1.96, i + 1, 1.96);
    if (i === 0 && !sh.W) railing(0.04, j, 0.04, j + 1);
    if (i === 1 && !sh.E) railing(1.96, j, 1.96, j + 1);
  }

  // ---- cerrada por inspección: vallas en las entradas, conos y señal ----
  if (o.closed) {
    const board = mat('#f8fafc', (q) => { if (frac(q.a / 0.16 + q.b / 0.1) < 0.5) q.r = ramp7('#e5382c'); });
    const barrier = (u0, v0, u1, v1) => {
      for (const t of [0.06, 0.5, 0.94]) { const [a, b] = [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t]; box(a - (u0 === u1 ? 0.05 : 0.02), a + (u0 === u1 ? 0.05 : 0.02), b - (v0 === v1 ? 0.05 : 0.02), b + (v0 === v1 ? 0.05 : 0.02), 0, 0.02, mat('#3b4252')); tube([a, b, 0.02], [a, b, 0.22], 0.01, 0.01, steel, 5); if (t !== 0.5) { ball([a, b, 0.235], 0.02, mat('#f29b2e', (q) => { q.e = c.night ? 6 : 0; }), 5); if (c.night) m.lamp([a, b, 0.24], 0.5, 1.6); } }
      const k = 0.008;
      box(u0 - (u0 === u1 ? k : 0), u1 + (u0 === u1 ? k : 0), v0 - (v0 === v1 ? k : 0), v1 + (v0 === v1 ? k : 0), 0.13, 0.2, board);
      box(u0 - (u0 === u1 ? k : 0), u1 + (u0 === u1 ? k : 0), v0 - (v0 === v1 ? k : 0), v1 + (v0 === v1 ? k : 0), 0.05, 0.09, board);
    };
    if (sh.E) barrier(1.8, 0.5, 1.8, 1.5);
    if (sh.W) barrier(0.2, 0.5, 0.2, 1.5);
    if (sh.S) barrier(0.5, 1.8, 1.5, 1.8);
    if (sh.N) barrier(0.5, 0.2, 1.5, 0.2);
    for (const [a, b] of [[0.8, 0.85], [1.1, 1.15], [1.25, 0.8], [0.72, 1.2]]) K.cone(a, b);
  }
  return c.finish(4);
}
