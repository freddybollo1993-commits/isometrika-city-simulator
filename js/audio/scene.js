/**
 * LO QUE SE TIENE DELANTE
 * Mira el centro de la pantalla y dice qué hay (mar, bosque, calle, cada tipo de edificio), cuánto pesa, a qué lado
 * queda y a qué distancia. De cerca manda el edificio que se mira; de lejos, el paisaje entero.
 */

import { IsoMath } from '../engine/iso.js';
import { sun, darkness, isShut } from '../game/hours.js';
import { variantAt, CONFIG } from '../game/config.js';

const [COLS, ROWS] = [13, 9];
const unit = (x) => Math.max(0, Math.min(1, x));

/** 0 con el mapa entero a la vista, 1 con el zoom al máximo. */
export const closeness = (zoom) => unit((Math.log2(zoom) + 1) / 2.6);

/** Parte del día según el sol de hoy: en invierno amanece más tarde y en verano se alarga la tarde. */
export function partOfDay(p) {
  const q = (((p - sun.dawn) % 1) + 1) % 1;
  if (q < 0.09) return 'dawn';
  if (q < sun.light * 0.42) return 'morning';
  if (q < sun.light * 0.66) return 'noon';
  if (q < sun.light - 0.05) return 'afternoon';
  return q < sun.light + 0.07 ? 'dusk' : 'night';
}

// a qué suena cada edificio; los que tienen varios diseños, según el que haya tocado
const KIND = {
  residential_low: 'house', residential_tiny: 'house', residential_high: 'tower', residential_social: 'tower',
  commercial_store: ['fruit', 'bakery', 'florist', 'kiosk'], commercial_stall: ['stall', 'stall', 'stall', 'fruit'],
  commercial_gastronomy: 'cafe', commercial_market: 'market', commercial_super: 'super', commercial_tower: 'office',
  commercial_maintenance: 'workshop', commercial_distribution: 'logistics', farm_organic: 'farm',
  industrial_mass: 'factory', industrial_tech: 'lab', industrial_agro: 'factory', supply_quarry: 'quarry', supply_components: 'workshop',
  service_police: 'police', service_fire: 'fire', service_hospital: 'hospital', service_school: 'school', service_university: 'university',
  service_seismic_radar: 'lab', service_research: 'lab', service_cityhall: 'cityhall', transit_bus_terminal: 'terminal',
  utility_power_solar: 'power', utility_power_plant: 'power', utility_battery: 'power', utility_lightning_rod: 'lab', utility_water_tower: 'tank', utility_water_plant: 'waterworks',
  deco_plaza: ['fountain', 'square', 'square'], deco_park: ['park', 'pond', 'playground'], deco_botanical: 'garden', recreation_zone: 'courts',
};
const GREEN = new Set(['park', 'pond', 'playground', 'garden', 'farm', 'courts']);
const TREES = new Set(['oak', 'pine', 'birch', 'pines', 'young', 'palm']);
const VEHICLE = { truck: 'truck', garbage: 'truck', bus: 'bus', moto: 'moped', bike: 'bike' };

export function soundKind(b) {
  const k = KIND[b.id];
  if (!Array.isArray(k)) return k;
  const v = b.variant !== undefined ? b.variant : variantAt(CONFIG.BUILDINGS[b.id], b.gx || 0, b.gy || 0);
  return k[v % k.length];
}

/** Lo que se oye de cada tiempo: [lluvia, viento]. */
const SKY = { rain: [0.5, 0.1], wind: [0, 0.55], storm: [0.85, 0.35], hurricane: [1, 1], eye: [0, 0.12], flood: [0.8, 0.2], tornado: [0.25, 0.7], blizzard: [0, 0.85], snow: [0, 0.15] };

/** A qué lado y a qué distancia (en pantallas) queda una casilla. */
export function bearing({ camera, width, height }, gx, gy) {
  const p = IsoMath.gridToIso(gx, gy);
  const [sx, sy] = [(p.x * camera.zoom + camera.x) / width, (p.y * camera.zoom + camera.y) / height];
  return { x: Math.max(-1, Math.min(1, sx * 2 - 1)), off: Math.hypot(sx - 0.5, sy - 0.5) };
}

/** Vacío: la portada y las pruebas parten de aquí. */
export const nowhere = (over = {}) => ({ near: 0.5, dark: 0, part: 'morning', season: 'spring', snow: 0, cover: 1, tint: 0, rain: 0, gale: 0, twister: null, places: {}, sea: 0, seaX: 0, green: 0, woods: 0, built: 0, street: 0, cars: [], waiting: 0, acts: {}, walkers: 0, ...over });

/**
 * @param {object} p grid, camera { x, y, zoom }, width y height de la pantalla, agents (coches y peatones), people
 *   (vecinos dibujados: { act, x, y, kind } en coordenadas de mundo), hour (0–1), look (aspecto de la estación), season,
 *   sky (el tiempo que hace), twister (el tornado: { x, y } en casillas)
 */
export function listen({ grid, camera, width, height, agents = [], people = [], hour = 0.3, look = { snow: 0, cover: 1, tint: 0 }, season = 'spring', sky = 'clear', twister = null }) {
  const { zoom } = camera;
  const near = closeness(zoom);
  const focus = 2 + 7 * near; // cuánto manda el centro de la pantalla
  const places = {};
  const sum = { all: 0, sea: 0, seaX: 0, green: 0, woods: 0, built: 0, street: 0 };
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const [sx, sy] = [(i + 0.5) / COLS, (j + 0.5) / ROWS];
      const w = Math.exp(-focus * ((sx - 0.5) ** 2 + (sy - 0.5) ** 2) * 1.6);
      const { gx, gy } = IsoMath.isoToGrid((sx * width - camera.x) / zoom, (sy * height - camera.y) / zoom);
      const tile = grid.getTile(gx, gy);
      if (!tile) continue;
      const side = sx * 2 - 1;
      sum.all += w;
      if (tile.terrain === 'water') { sum.sea += w; sum.seaX += side * w; continue; }
      let b = tile.building;
      if (b && b.isChild) b = grid.getTile(b.rootGx, b.rootGy)?.building || b;
      if (!b || b.category === 'nature') {
        sum.green += w;
        if (TREES.has(tile.deco)) sum.woods += w;
        if (tile.deco === 'pond' || tile.deco === 'reeds') add('pond', w * 0.6, side);
        continue;
      }
      if (b.id === 'road') { sum.street += w; continue; }
      if (b.construction) { add('works', w, side); sum.built += w; continue; }
      const kind = soundKind(b);
      if (!kind) continue;
      if (GREEN.has(kind)) { sum.green += w; if (kind !== 'courts' && kind !== 'farm') sum.woods += w * 0.6; } else sum.built += w;
      if (!b.closed && !b.suspended) add(kind, w, side, isShut(b.id, hour));
    }
  }
  function add(kind, w, side, shut) {
    const p = places[kind] || (places[kind] = { k: 0, x: 0, open: 0 });
    p.k += w;
    p.x += side * w;
    if (!shut) p.open += w;
  }
  const all = sum.all || 1;
  for (const p of Object.values(places)) { p.x /= p.k; p.open = p.open / p.k > 0.4; p.k = unit((p.k / all) * (2.2 + 1.8 * near)); }

  const cars = [];
  let [waiting, walkers] = [0, 0];
  for (const a of agents) {
    const [x, y] = [(a.x * zoom + camera.x) / width, (a.y * zoom + camera.y) / height];
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    if (a.kind !== 'car') { walkers++; continue; }
    if (a.held) { waiting++; continue; }
    if (a.state === 'parked') continue;
    cars.push({ agent: a, type: VEHICLE[a.type] || 'car', x: x * 2 - 1, off: Math.hypot(x - 0.5, y - 0.5) * 2 });
  }
  const acts = {};
  for (const p of people) {
    const [x, y] = [(p.x * zoom + camera.x) / width, (p.y * zoom + camera.y) / height];
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    const off = Math.hypot(x - 0.5, y - 0.5);
    const seen = acts[p.act];
    if (!seen || off < seen.off) acts[p.act] = { n: (seen ? seen.n : 0) + 1, x: x * 2 - 1, off, kind: p.kind };
    else seen.n++;
  }
  const [rain, gale] = SKY[sky] || [0, 0];
  const way = twister && bearing({ camera, width, height }, twister.x, twister.y);
  return {
    near,
    rain,
    gale,
    twister: way ? { k: unit(1.15 - 0.55 * way.off) * (0.6 + 0.4 * near), x: way.x } : null,
    dark: darkness(hour),
    part: partOfDay(hour),
    season,
    snow: unit(look.snow),
    cover: unit(look.cover),
    tint: unit(look.tint || 0),
    places,
    sea: unit((sum.sea / all) * 1.25),
    seaX: sum.sea ? sum.seaX / sum.sea : 0,
    green: unit((sum.green / all) * 1.25),
    woods: unit((sum.woods / all) * 3),
    built: unit((sum.built / all) * 1.4),
    street: unit((sum.street / all) * 3),
    cars,
    waiting,
    walkers,
    acts,
  };
}
