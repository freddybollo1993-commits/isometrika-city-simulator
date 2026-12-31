/**
 * PAISAJE DEL MAPA
 * Decide qué crece o qué hay suelto en cada casilla sin construir: bosques cerrados, linderos con matorral,
 * praderas con flores, juncos junto a la playa, palmeras y barcas en la arena, rocas y boyas en el mar.
 * Sigue las mismas zonas que pinta el césped (ground-hd.js), así los árboles caen donde el suelo es de bosque.
 * El resultado depende solo de la casilla y de la semilla de la ciudad: al recargar, el paisaje es el mismo.
 */

import { hash01 } from './pixel-canvas.js';
import { wildness, blooming, smooth } from './ground-hd.js';

/** Dibujos sueltos del mapa; el orden es el número de especie de trees-hd.js. */
export const WILD_KINDS = ['oak', 'pine', 'birch', 'bush', 'pines', 'young', 'palm', 'log', 'rocks', 'flowers', 'stump', 'boat', 'parasol', 'searock', 'buoy', 'reeds', 'pond', 'driftwood', 'snag', 'wreck'];

/** Los que mece la brisa (las boyas, el oleaje). */
const SWAY = new Set(['oak', 'pine', 'birch', 'pines', 'young', 'palm', 'flowers', 'reeds', 'buoy']);
export const sways = (kind) => SWAY.has(WILD_KINDS[kind]);

const TOWN_CLEAR = 15; // casillas alrededor del centro con el bosque aclarado, para que se vea el pueblo

/** Elige de una lista [especie, peso]. */
function pick(list, h) {
  let k = h * list.reduce((n, [, w]) => n + w, 0);
  for (const [name, w] of list) { k -= w; if (k <= 0) return name; }
  return list[0][0];
}

const CONIFERS = [['pine', 6], ['pines', 4], ['bush', 1], ['log', 0.5], ['stump', 0.4]];
const BROADLEAF = [['oak', 6], ['birch', 3], ['young', 2], ['bush', 1.5], ['log', 0.4], ['stump', 0.4]];
const FRINGE = [['bush', 4], ['young', 3], ['birch', 2], ['rocks', 1.5], ['stump', 0.5], ['flowers', 1.5]];
const MEADOW = [['oak', 3], ['flowers', 3], ['rocks', 1.6], ['bush', 2], ['young', 1], ['pond', 0.5]];
const GROVE = [['oak', 5], ['birch', 3], ['young', 2], ['bush', 3], ['stump', 0.3]];
const BEACH = [['palm', 5], ['driftwood', 1.6], ['rocks', 1.2], ['parasol', 1.4], ['boat', 0.8]];

/**
 * @param {number} gx
 * @param {number} gy
 * @param {string} terrain 'grass' | 'sand' | 'water'
 * @param {{size:number, sea:number, seed?:number}} o  sea: filas hasta la orilla (negativo: mar adentro)
 * @returns {string|null} especie suelta de la casilla
 */
export function landscapeAt(gx, gy, terrain, { size, sea, seed = 0 }) {
  const salt = (seed % 9973) + 51;
  const h = hash01(gx, gy, salt);
  const which = hash01(gx, gy, salt + 1);
  if (terrain === 'water') {
    if (sea <= 0 && sea > -5) return h < 0.018 ? 'searock' : null;
    return sea > -9 && h < 0.004 ? 'buoy' : null;
  }
  if (terrain === 'sand') return h < 0.13 ? pick(BEACH, which) : null;
  const town = Math.hypot(gx - size / 2, gy - size / 2) < TOWN_CLEAR ? 0.3 : 1;
  if (sea <= 3 && h < 0.1) return which < 0.6 ? 'reeds' : which < 0.8 ? 'bush' : 'rocks';
  const w = wildness(gx + 0.5, gy + 0.5);
  const grove = smooth(gx / 2.6, gy / 2.6, salt + 3); // corros: los árboles se juntan y dejan claros
  if (w > 0.6) return h < (grove > 0.5 ? 0.62 : 0.14) * town ? pick(hash01(gx >> 4, gy >> 4, salt + 2) < 0.5 ? CONIFERS : BROADLEAF, which) : null;
  if (w > 0.52) return h < 0.13 * town ? pick(FRINGE, which) : null;
  if (blooming(gx + 0.5, gy + 0.5) > 0.62 && h < 0.09) return which < 0.8 ? 'flowers' : 'bush';
  if (grove > 0.8) return h < 0.4 * town ? pick(GROVE, which) : null; // bosquecillo suelto en la pradera
  return h < 0.016 ? pick(MEADOW, which) : null;
}
