/**
 * CÓMO SE VE EL BARRIO EN CADA EDIFICIO Y CADA CALLE
 * Del estado de un barrio sale el aspecto de lo que hay en él. Cada casilla tiene su propio aguante (fijo, según dónde
 * está), así que el cambio llega poco a poco: unas fachadas cada día y no el barrio entero de golpe. No se guarda en la
 * partida: se deduce. Los dibujos están en pixel/hood-art.js (fachadas) y pixel/hood-lots.js (calles y solares).
 */

import { hash01 } from './pixel/pixel-canvas.js';

/** Dónde lleva un edificio su aspecto. Al ser un símbolo no pasa al guardado. */
export const HOOD = Symbol('hood');

const PLAIN = 66; // nota de donde no hay barrio: aspecto normal
const EDGE = [[3, 0], [-3, 0], [0, 3], [0, -3]];
const SPREAD = 12; // puntos de nota entre la primera fachada que cambia y la última

/**
 * Grado de una casilla: 'p' adornado, 'q' algún adorno, '' normal, '1' descuidado, '2' en declive, 'm' marginal, 'a' abandonado.
 * @param {{score:number, state:string, combos:string[]}} d barrio (districts.js)
 * @param {number} k aguante de la casilla, 0–1
 */
export function gradeOf(d, k) {
  const hold = d.score + k * SPREAD;
  if (d.state === 'abandoned' && hold < 18) return 'a';
  if ((d.state === 'abandoned' || d.state === 'marginal') && hold < 28) return 'm';
  if (hold < 40) return '2';
  if (hold < 52) return '1';
  if (d.score - (1 - k) * SPREAD >= 74) return 'p';
  return k > 0.5 && (d.combos.includes('family') || d.combos.includes('market')) ? 'q' : '';
}

const SHOPS = new Set(['commercial_store', 'commercial_super', 'commercial_market', 'commercial_gastronomy']);
const wears = (b, def) => def.category === 'residential' || SHOPS.has(b.id);

/** Barrio de una calle: cerca del límite, su nota se acerca a la del barrio de al lado para que no cambie de golpe. */
function blended(districts, own, gx, gy) {
  const near = EDGE.map(([i, j]) => districts.at(gx + i, gy + j)).concat(own);
  const d = own || near.find(Boolean);
  if (!d || near.every((q) => q === own)) return own;
  return { ...d, score: near.reduce((n, q) => n + (q ? q.score : PLAIN), 0) / near.length, combos: own ? own.combos : [], state: own ? d.state : 'stable' };
}

/** Aspecto de un edificio o una calle según su barrio; '' si el barrio no le cambia nada. */
export function hoodOf(sim, b, def, gx, gy) {
  const road = b.id === 'road';
  if (!sim || !sim.districts || b.construction || !(road || wears(b, def))) return '';
  let d = sim.districts.at(gx, gy);
  if (road) d = blended(sim.districts, d, gx, gy);
  if (!d) return '';
  const grade = gradeOf(d, hash01(gx, gy, 61));
  const bad = grade === 'm' || grade === 'a';
  if (road) {
    // las guirnaldas y los parterres van con el carácter del barrio; la basura, con su estado
    if (grade && grade !== 'p' && grade !== 'q') return grade;
    return d.combos.includes('market') ? 'k' : grade;
  }
  const smog = !bad && d.combos.includes('grey') ? 'g' : '';
  const shut = b.shuttered || b.boarded ? 'x' : '';
  const look = smog && (grade === 'p' || grade === 'q') ? '' : grade;
  if (shut && !bad) return `2x${smog}`; // un local cerrado por el barrio no luce como nuevo aunque este ya remonte
  return `${look || smog}${look ? smog : ''}${shut}`;
}

/** Apunta su aspecto en el propio edificio, donde lo leen la firma y el dibujo. */
export function markHood(sim, b, def, gx, gy) {
  const h = hoodOf(sim, b, def, gx, gy);
  if ((b[HOOD] || '') !== h) b[HOOD] = h;
  return h;
}
