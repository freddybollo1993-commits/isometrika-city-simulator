/**
 * ALREDEDORES DEL MAPA
 * Más allá del borde el campo y la costa siguen: una franja de terreno que no se puede comprar, con sus
 * árboles cerca del límite, que se pierde en la niebla. Solo es decorado: la simulación no la conoce.
 */

import { hash01 } from './pixel-canvas.js';
import { landscapeAt } from './landscape.js';

export const OUTER = 40; // casillas de franja a cada lado
export const OUTER_TREES = 14; // hasta aquí hay árboles, cada vez más sueltos
export const OUTER_HD = 20; // hasta aquí el césped gana detalle al acercarse
export const MIST = [134, 154, 170]; // la niebla del fondo: también el color del lienzo donde no hay terreno
export const MIST_HEX = `#${MIST.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

const SAND_ROWS = 2;

/** Terreno de una casilla de fuera del mapa: la misma línea de costa, prolongada. */
function terrainAt(grid, gx, gy) {
  const inland = grid.shoreRow(gx) - gy;
  return inland <= 0 ? 'water' : inland <= SAND_ROWS ? 'sand' : 'grass';
}

const CODE = { grass: 0, sand: 1, water: 2 };

/**
 * Los datos del terreno (terrain-art.js) ampliados con la franja: `pad` casillas más por lado, todas sin comprar.
 * @returns {object|null} null si la cuadrícula no tiene costa que prolongar
 */
export function widen(grid, d, pad = OUTER) {
  if (typeof grid.shoreRow !== 'function') return null;
  const n = d.size + pad * 2;
  const wide = { size: n, pad, ox: pad, oy: pad, map: d.size, scale: 2, types: new Uint8Array(n * n), locked: new Uint8Array(n * n).fill(1), variation: new Uint8Array(n * n).fill(1) };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [gx, gy, i] = [x - pad, y - pad, y * n + x];
      if (gx >= 0 && gy >= 0 && gx < d.size && gy < d.size) {
        const j = gy * d.size + gx;
        wide.types[i] = d.types[j];
        wide.locked[i] = d.locked[j];
        wide.variation[i] = d.variation[j];
      } else wide.types[i] = CODE[terrainAt(grid, gx, gy)];
    }
  }
  wide.open = !d.locked[0]; // con todo el mapa comprado el mar sigue igual a los dos lados del límite
  wide.coast = [-COAST + 1, d.size - 1].map((gx) => cut(wide, gx, grid.shoreRow(gx < 0 ? 0 : d.size) - COAST / 2));
  return wide;
}

const COAST = 22; // casillas por lado de cada tramo de costa de al lado del mapa

/** Un cuadro de los alrededores para pintarlo a densidad completa: de cerca, la orilla no cambia de tamaño de píxel. */
function cut(wide, gx, gy) {
  const n = COAST;
  const part = { size: n, pad: wide.pad, ox: -gx, oy: -gy, map: wide.map, scale: 1, open: wide.open };
  for (const k of ['types', 'locked', 'variation']) {
    part[k] = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) part[k][y * n + x] = wide[k][(y + gy + wide.pad) * wide.size + x + gx + wide.pad];
  }
  return part;
}

/** Matas y árboles sueltos pegados al límite, para que no sea una raya; por delante solo matas, que no tapan. */
function border(gx, gy) {
  const k = hash01(gx, gy, 63);
  return (gx < 0 || gy < 0) && k < 0.6 ? (k < 0.3 ? 'oak' : 'birch') : 'bush';
}

/** Casilla de fuera con algo que dibujar (árbol, roca…), o null. Cuanto más lejos del mapa, más claro el bosque. */
export function outsideTile(grid, gx, gy) {
  const n = grid.size;
  const far = Math.max(-gx, -gy, gx - n + 1, gy - n + 1);
  if (far <= 0 || far > OUTER_TREES || typeof grid.shoreRow !== 'function') return null;
  if (hash01(gx, gy, 61) < (far - 4) / (OUTER_TREES - 2)) return null;
  const terrain = terrainAt(grid, gx, gy);
  const deco = landscapeAt(gx, gy, terrain, { size: n, sea: grid.shoreRow(gx) - gy, seed: grid.worldSeed || 0 })
    || (terrain === 'grass' && far <= 3 && hash01(gx, gy, 62) < 0.3 ? border(gx, gy) : null);
  return deco ? { gx, gy, terrain, deco, locked: true, building: null } : null;
}
