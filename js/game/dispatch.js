/**
 * SALIDA DE LOS EQUIPOS: de dónde vienen y cuánto tardan.
 * Cada equipo sale del edificio de su ramo más cercano que esté en servicio y va por carretera. Si la ciudad
 * no tiene ese edificio, viene de la región, por el borde del mapa, y tarda más. Los tiempos van en días.
 */

import { CONFIG } from './config.js';

export const DISPATCH = {
  BASE: { assault: 'service_police', quarantine: 'service_police', cleanup: 'service_fire', armed: 'service_police', chem: 'service_fire', bio: 'service_hospital' },
  NEAR: 0.5, // sale de al lado
  FAR: 1, // ...o de la otra punta de la ciudad
  FAR_AT: 50, // casillas a las que se tarda lo máximo
  REGION: 2,
  TRAINED: 0.5, // con los equipos entrenados
  REFUND: 0.5, // parte que se recupera si la criatura huye antes de que lleguen
};

const SHORT = { service_police: 'la Comisaría', service_fire: 'los Bomberos', service_hospital: 'el Hospital' };

/** Edificio del ramo, en servicio, más cercano a un punto. */
export function nearestBase(grid, id, at) {
  let best = null;
  for (const { gx, gy } of grid.rootsOf(id)) {
    const tile = grid.getTile(gx, gy);
    const b = tile && tile.building;
    if (!b || b.construction || b.ruined || b.lockdown || (tile.damage || 0) >= 100) continue;
    const half = (b.size || 1) / 2;
    const d = Math.hypot(gx + half - at.x, gy + half - at.y);
    if (!best || d < best.d) best = { gx, gy, d };
  }
  return best;
}

/**
 * Cómo iría un equipo hasta un punto.
 * @returns {{from: {gx,gy}|null, days: number, place: string}} `from` null: viene de la región
 */
export function dispatch(sim, team, at) {
  const D = DISPATCH;
  const id = D.BASE[team];
  const base = nearestBase(sim.grid, id, at);
  const trained = sim.crisis && sim.crisis.prep.training ? D.TRAINED : 1;
  const time = base ? D.NEAR + (D.FAR - D.NEAR) * Math.min(1, base.d / D.FAR_AT) : D.REGION;
  return { from: base && { gx: base.gx, gy: base.gy }, days: time * trained, place: base ? SHORT[id] : 'la región' };
}

/** Lo que falta edificio propio para no depender de la región, para los paneles. */
export const baseName = (team) => CONFIG.BUILDINGS[DISPATCH.BASE[team]].name;

/** Un plazo en palabras: «14 h», «1 día y 4 h». */
export function span(time) {
  const h = Math.max(1, Math.round(time * 24));
  const d = Math.floor(h / 24);
  const rest = h % 24;
  return [d && (d === 1 ? '1 día' : `${d} días`), rest && `${rest} h`].filter(Boolean).join(' y ');
}
