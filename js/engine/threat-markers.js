/**
 * SEÑALES DE LAS AMENAZAS que no son una pieza del mapa: el tramo de costa por el que saldrá la gran
 * criatura. Las criaturas van en creatures.js y las vallas, los diques y el lodo en pixel/threat-art.js.
 */

import { IsoMath } from './iso.js';

/** Rombo del tramo marcado { pts, alpha } en coordenadas del mundo, o null. */
export function landingZone(crisis, tick) {
  if (!crisis || crisis.phase !== 'signs' || !crisis.point || !crisis.knowsPoint) return null;
  const { gx, gy } = crisis.point;
  const corner = (x, y) => { const p = IsoMath.gridToIso(x, y); return [p.x, p.y]; };
  return {
    pts: [...corner(gx - 3, gy - 1), ...corner(gx + 4, gy - 1), ...corner(gx + 4, gy + 1), ...corner(gx - 3, gy + 1)],
    alpha: 0.3 + 0.15 * Math.sin(tick * 3),
  };
}
