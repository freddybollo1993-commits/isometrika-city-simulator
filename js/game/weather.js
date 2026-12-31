/**
 * EL TIEMPO DE CADA DÍA
 * Cada día amanece despejado, nublado, con lluvia, viento, nieve o niebla según la estación. Sale de la semilla
 * de la ciudad, así que el pronóstico siempre acierta y no hace falta guardarlo. Los fenómenos fuertes
 * (disasters.js) mandan sobre el tiempo del día mientras duran.
 */

import { Calendar, DAYS_PER_SEASON } from './calendar.js';

/**
 * Lo que cambia cada tiempo (1 = normal):
 *  solar: paneles · farm: cosechas · water: agua que se recoge · power / thirst: consumo de luz y de agua
 *  street: ventas al aire libre · shops: las demás ventas · tourism: visitantes
 */
export const WEATHERS = {
  clear: { icon: '☀️', name: 'Despejado' },
  cloudy: { icon: '☁️', name: 'Nublado', solar: 0.9 },
  fog: { icon: '🌫️', name: 'Niebla en la costa' }, // solo decorativa
  wind: { icon: '🍃', name: 'Viento', street: 0.9 },
  rain: { icon: '🌧️', name: 'Lluvia', solar: 0.75, farm: 1.3, water: 1.25, street: 0.8, tourism: 0.9 },
  snow: { icon: '🌨️', name: 'Nieve', solar: 0.75, power: 1.05, street: 0.85 },
  // con fenómeno fuerte
  storm: { icon: '⛈️', name: 'Tormenta eléctrica', solar: 0.4, farm: 1.1, water: 1.35, street: 0.5, shops: 0.9, tourism: 0.7 },
  heat: { icon: '🥵', name: 'Ola de calor', farm: 0.75, water: 0.9, power: 1.2, thirst: 1.35, street: 0.8 },
  hurricane: { icon: '🌀', name: 'Huracán', solar: 0.3, farm: 0.85, water: 1.35, street: 0.2, shops: 0.6, tourism: 0.3 },
  eye: { icon: '🌀', name: 'Ojo del huracán', solar: 0.5, farm: 0.85, water: 1.35, street: 0.2, shops: 0.6, tourism: 0.3 },
  flood: { icon: '🌊', name: 'Inundación', solar: 0.6, water: 1.2, street: 0.5, shops: 0.85, tourism: 0.7 },
  tornado: { icon: '🌪️', name: 'Tornado', solar: 0.5, street: 0.5, shops: 0.9, tourism: 0.8 },
  blizzard: { icon: '❄️', name: 'Ventisca', solar: 0.3, farm: 0.8, power: 1.35, street: 0.2, shops: 0.6, tourism: 0.3 },
};

const NORMAL = { solar: 1, farm: 1, water: 1, power: 1, thirst: 1, street: 1, shops: 1, tourism: 1 };

/** Efectos completos de un tiempo. */
export const effectsOf = (kind) => ({ ...NORMAL, ...WEATHERS[kind] });

/** Parte de los días de cada tiempo, por estación. */
const ODDS = {
  spring: { clear: 0.4, cloudy: 0.22, rain: 0.25, wind: 0.08, fog: 0.05 },
  summer: { clear: 0.7, cloudy: 0.14, rain: 0.08, wind: 0.05, fog: 0.03 },
  autumn: { clear: 0.38, cloudy: 0.22, rain: 0.22, wind: 0.13, fog: 0.05 },
  winter: { clear: 0.38, cloudy: 0.23, snow: 0.25, wind: 0.08, fog: 0.06 },
};
const FIRST_DAYS = 4; // la ciudad se funda con buen tiempo
export const FORECAST_DAYS = 3;
const RAINBOW_JOY = 3;

/** Azar fijo de 0 a 1 para una pareja de números enteros. */
export function chance(a, b) {
  let t = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 77, 0x85ebca6b)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export class WeatherSystem {
  constructor(sim) {
    this.sim = sim;
    this.enabled = true;
    this._year = new Map(); // día → tiempo, para no repetir la cuenta en cada fotograma
  }

  get seed() {
    return (this.sim.grid && this.sim.grid.worldSeed) || 0;
  }

  /** Tiempo que toca un día, sin contar los fenómenos fuertes. */
  plain(day) {
    if (!this.enabled || day <= FIRST_DAYS) return 'clear';
    if (this._seed !== this.seed) {
      this._seed = this.seed;
      this._year.clear();
    }
    let kind = this._year.get(day);
    if (!kind) {
      const { id } = Calendar.seasonForDay(day);
      // dos días seguidos comparten el azar la mitad de las veces: el tiempo va por rachas
      const run = chance(this.seed, day * 3 + 1) < 0.5 ? Math.floor(day / 2) * 2 : day;
      let r = chance(this.seed, run * 3);
      kind = 'clear';
      for (const [k, w] of Object.entries(ODDS[id])) {
        r -= w;
        if (r < 0) { kind = k; break; }
      }
      if (kind === 'snow' && day % 120 === 90) kind = 'cloudy';
      if (this._year.size > 400) this._year.clear();
      this._year.set(day, kind);
    }
    return kind;
  }

  /** Tiempo de un día, contando el fenómeno en curso y los anunciados. */
  kindOn(day) {
    const d = this.enabled && this.sim.disasters;
    return (d && d.weatherOn && d.weatherOn(day)) || this.plain(day);
  }

  /** Tiempo de ahora mismo (en el ojo del huracán cambia a mitad del día). */
  get now() {
    const d = this.enabled && this.sim.disasters;
    return (d && d.weatherAt && d.weatherAt(this.sim.now)) || this.kindOn(this.sim.day);
  }

  /** Efectos de hoy. El asfalto guarda el calor: cuanta más ciudad cubierta, más refrigeración. */
  effects(day = this.sim.day) {
    if (!this.enabled) return NORMAL;
    const kind = this.kindOn(day);
    const fx = effectsOf(kind);
    const d = this.sim.disasters;
    if (d && d.adjust) d.adjust(fx, kind);
    return fx;
  }

  /** Los próximos días: [{ day, kind, icon, name }]. */
  forecast(n = FORECAST_DAYS) {
    return Array.from({ length: n }, (_, i) => {
      const day = this.sim.day + 1 + i;
      const kind = this.kindOn(day);
      return { day, kind, icon: WEATHERS[kind].icon, name: WEATHERS[kind].name };
    });
  }

  /** Viento del día en casillas: { dx, dy } de largo 1 y `power` de 0 (calma) a 1 (huracán). */
  wind(day = this.sim.day) {
    const a = chance(this.seed, day * 5 + 2) * Math.PI * 2;
    const kind = this.kindOn(day);
    const power = { hurricane: 1, eye: 0.1, tornado: 0.75, blizzard: 0.85, storm: 0.6, wind: 0.55, heat: 0.4, rain: 0.3, flood: 0.3, snow: 0.2 }[kind] || 0.12;
    return { dx: Math.cos(a), dy: Math.sin(a), power };
  }

  /** ¿Sale hoy el arcoíris? La mañana despejada después de llover. */
  rainbow(day = this.sim.day) {
    if (!this.enabled || day <= FIRST_DAYS) return false;
    const wet = ['rain', 'storm', 'hurricane', 'flood'];
    return ['clear', 'cloudy'].includes(this.kindOn(day)) && wet.includes(this.kindOn(day - 1));
  }

  /** Lo que el tiempo suma o resta a la felicidad: [{ icon, label, value }]. */
  moods() {
    return this.rainbow() ? [{ icon: '🌈', label: 'Arcoíris', value: RAINBOW_JOY }] : [];
  }
}

export { DAYS_PER_SEASON };
