/**
 * HORARIOS DE LA CIUDAD
 * El día del juego empieza a las 6:00. En primavera y otoño hay tanta luz como noche; en verano oscurece más
 * tarde y en invierno antes (y amanece con el día ya empezado). Los horarios van por reloj, no por el sol: los
 * locales que solo trabajan de día cierran a las 18:00, otros aguantan hasta tarde y los servicios no cierran nunca.
 * Es la cara visible de la ciudad (persianas, luces, clientela): no cambia los ingresos ni el empleo.
 */

import { seasonPhase } from './calendar.js';

const NOON = 0.25; // mediodía: a las 12:00
const SWING = 0.1; // lo que se alarga (verano) o acorta (invierno) la luz respecto a medio día: 4 de cada 40 segundos

/** Horas de sol de un día del calendario, en fracción del día: { dawn, dusk }. El amanecer puede caer antes de las 6:00. */
export function sunOf(day) {
  const light = 0.5 + SWING * Math.cos(2 * Math.PI * (seasonPhase(day, 0.5) - 0.375)); // lo más, a mitad del verano
  return { dawn: NOON - light / 2, dusk: NOON + light / 2, light };
}

/** El sol de hoy: lo ajusta el juego al empezar cada día. Sin partida, un día de equinoccio. */
export const sun = { dawn: 0, dusk: 0.5, light: 0.5, day: 0 };
export function followSun(day) {
  if (sun.day !== day) Object.assign(sun, sunOf(day), { day });
  return sun;
}

const LIGHTS_OFF = 0.02; // al amanecer, lo que tarda la ciudad en apagar las luces
const CLEARS = 0.05; // y el cielo en aclararse del todo

/** ¿Es de noche a esta hora? (0 es «sin hora»: se dibuja de día) */
export function isDark(p) {
  if (!(p > 0)) return false;
  return p >= sun.dusk ? p < 1 + sun.dawn + LIGHTS_OFF : p < sun.dawn + LIGHTS_OFF;
}

/** Lo oscuro que está el cielo, de 0 (de día) a 1 (noche cerrada). */
export function darkness(p) {
  const clear = Math.max(0, Math.min(1, (p - (p >= sun.dusk ? 1 : 0) - sun.dawn) / CLEARS));
  return Math.min(1 - clear, p >= sun.dusk ? (p - sun.dusk) / 0.08 : 1);
}

const EVENING = 0.5; // las 18:00: cierran los que solo trabajan de día
const OPENING = 0.02; // y las 6:30: abren

/** Hora de cierre de cada edificio, en fracción del día. Los que no están aquí abren las 24 horas. */
const CLOSES = {
  // solo de día
  commercial_store: EVENING, commercial_stall: EVENING, commercial_market: EVENING, commercial_maintenance: EVENING,
  supply_components: EVENING, supply_quarry: EVENING, farm_organic: EVENING,
  service_school: EVENING, service_cityhall: EVENING, deco_botanical: EVENING,
  // de día y a última hora
  commercial_super: 0.7, commercial_tower: 0.66, industrial_tech: 0.74, service_university: 0.68, service_research: 0.76,
  // hasta la madrugada
  commercial_gastronomy: 0.9,
};
const KIOSK = 3; // el kiosco (diseño 3 de la tienda) vende hasta tarde
const HOMES = /^residential_|^recreation_zone$|^deco_|^road$|^utility_|^transit_/;

/** Hora de cierre (fracción del día) o undefined si no cierra. */
export const closing = (id, variant) => (id === 'commercial_store' && variant === KIOSK ? 0.72 : CLOSES[id]);

/** ¿Está de noche con la persiana echada? `gx, gy` reparten el cierre: no apagan todos a la vez. */
export function isShut(id, dayProgress, { variant = 0, gx = 0, gy = 0 } = {}) {
  const close = closing(id, variant);
  if (close === undefined || !(dayProgress > 0)) return false;
  if (dayProgress < OPENING) return true;
  if (close === EVENING) return dayProgress >= EVENING;
  return dayProgress >= close + (((gx * 7 + gy * 13) % 5) - 2) * 0.012;
}

/** Hora de reloj (0–24) de una fracción del día. */
export const hourOf = (dayProgress) => (6 + 24 * (dayProgress || 0)) % 24;

/** «18:00» de una fracción del día, en cuartos de hora. */
export function clockText(dayProgress) {
  const q = Math.floor(hourOf(dayProgress) * 4 + 1e-6);
  return `${Math.floor(q / 4) % 24}:${String((q % 4) * 15).padStart(2, '0')}`;
}

/** Cartel de horario para la ficha del edificio, o null si no tiene (casas, parques, redes). */
export function hoursText(id, dayProgress, at = {}) {
  const close = closing(id, at.variant);
  if (close === undefined) return HOMES.test(id) ? null : { open: true, text: 'Abierto las 24 horas' };
  const hour = `${Math.round(hourOf(close)) % 24}:00`;
  return isShut(id, dayProgress, at) ? { open: false, text: 'Cerrado: abre a las 6:00' } : { open: true, text: `Abierto hasta las ${hour}` };
}
