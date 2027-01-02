/**
 * MAPA DE BARRIOS: el color de cada barrio sobre el suelo, bajo los edificios.
 * Los dos motores pintan lo mismo; los nombres van aparte (js/game/district-map.js).
 */

import { IsoMath } from './iso.js';
import { STATES, boundsOf } from '../game/districts.js';

/** Terreno comprado que ocupa un barrio: { x0, y0, x1, y1 }. */
export function groundOf(id, grid) {
  const b = boundsOf(id);
  const min = Math.floor((grid.size - grid.unlockedSize) / 2);
  const max = min + grid.unlockedSize;
  return { x0: Math.max(b.x0, min), y0: Math.max(b.y0, min), x1: Math.min(b.x1, max), y1: Math.min(b.y1, max) };
}

/** Rombos de los barrios [{ id, pts, color, selected }] en coordenadas del mundo; vacío con el mapa cerrado. */
export function districtMarks(game) {
  const view = game && game.ui && game.ui.districtMap;
  if (!view || !view.isOpen) return [];
  return game.simulation.districts.list.map((d) => {
    const { x0, y0, x1, y1 } = groundOf(d.id, game.grid);
    const corner = (x, y) => { const p = IsoMath.gridToIso(x, y); return [p.x, p.y]; };
    return { id: d.id, pts: [...corner(x0, y0), ...corner(x1, y0), ...corner(x1, y1), ...corner(x0, y1)], color: STATES[d.state].color, selected: d.id === view.selected };
  });
}
