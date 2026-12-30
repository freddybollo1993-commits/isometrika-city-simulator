/**
 * CATÁLOGO DEL TALLER
 * Todas las recetas por su nombre. `forge(nombre, semilla)` fabrica una toma lista para sonar; los instrumentos se
 * piden con su nota: «guitar:60».
 */

import { rng, finish } from './dsp.js';
import { BIRDS, ANIMALS, WEATHER } from './nature.js';
import { STREET, PLACES, WORKS } from './city.js';
import { TOUCH, NOTES } from './play.js';

export const RECIPES = { ...BIRDS, ...ANIMALS, ...WEATHER, ...STREET, ...PLACES, ...WORKS, ...TOUCH };
export { NOTES, TOUCH };

const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export function forge(name, seed) {
  const [id, midi] = name.split(':');
  const r = rng(seed * 7919 + hash(name));
  if (midi !== undefined) return finish(NOTES[id](r, Number(midi)), { low: 60, fade: 0.06 });
  return finish(RECIPES[id](r), { low: id in WEATHER ? 120 : 90, fade: id in WEATHER ? 0.3 : 0.03 });
}
