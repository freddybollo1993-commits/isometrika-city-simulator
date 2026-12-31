/**
 * EL DIRECTOR
 * Decide qué suena, igual que behavior.js decide qué hace cada vecino: cada sonido mira la estación, la parte del día,
 * lo que hay en el centro de la pantalla, el zoom y lo que ya ha sonado, y propone un peso. Se elige al azar entre
 * todos, y lo reciente apenas cuenta. Cada día trae además su carácter (viento, pájaros, algo especial), así que dos
 * mañanas de primavera no suenan igual.
 */

import { rng } from './forge/dsp.js';

const LIGHT = { dawn: 1, morning: 1, noon: 1, afternoon: 1, dusk: 0.7 };
const EARLY = { dawn: 1.6, morning: 1 };
const NIGHT = { dusk: 0.4, night: 1 };
const WARM = { spring: 1, summer: 1, autumn: 0.4 };

const at = (kind, open) => (c) => { const p = c.places[kind]; return p && (!open || p.open) ? p : null; };
const birds = (c) => ({ k: Math.max(c.green * 0.7, c.woods) * (1 - 0.5 * c.snow), x: null });
const wood = (c) => ({ k: c.woods, x: null });
const sea = (c) => ({ k: c.sea, x: c.seaX });
const act = (name, kinds) => (c) => { const a = c.acts[name]; return a && (!kinds || kinds.includes(a.kind)) ? { k: 1, x: a.x } : null; };
const country = (c) => ({ k: c.green * (1 - c.built) * (1 - 0.6 * c.near), x: null });

/**
 * Catálogo. from: de dónde sale ({ k: cuánto, x: lado }) · w: ganas · vol: volumen · s y p: en qué estaciones y partes
 * del día (sin poner, todas) · near: zoom mínimo y máximo · rest: segundos hasta repetirse · far: si suena lejos ·
 * then: lo que puede contestarle.
 */
export const CUES = {
  // --- pájaros: cada estación tiene los suyos ---
  robin: { fam: 'bird', from: birds, w: 1.4, vol: 0.27, far: 0.15, s: { spring: 1.4, summer: 0.6, autumn: 1, winter: 0.7 }, p: { ...EARLY, noon: 0.5, afternoon: 0.6, dusk: 1.4 }, rest: 12, then: [['robin', 3.4, 0.45]] },
  crow: { fam: 'bird', from: (c) => ({ k: Math.max(c.green * 0.8, 0.2), x: null }), w: 1, vol: 0.27, far: 0.45, s: { spring: 0.3, autumn: 1.2, winter: 1.4 }, p: { dawn: 1, morning: 1, noon: 0.7, afternoon: 1, dusk: 1.3 }, rest: 20, then: [['crow', 2.4, 0.4]] },
  gull: { fam: 'gull', from: sea, w: 1.4, vol: 0.22, far: 0.45, s: { spring: 1, summer: 1.2, autumn: 0.8, winter: 0.6 }, p: LIGHT, rest: 9, then: [['gull', 1.9, 0.4]] },
  owl: { fam: 'nightbird', from: (c) => ({ k: Math.max(c.woods, c.green * 0.4), x: null }), w: 1.3, vol: 0.28, far: 0.45, s: { spring: 0.9, summer: 0.6, autumn: 1.2, winter: 1.2 }, p: NIGHT, rest: 26 },
  cuckoo: { fam: 'bird', from: wood, w: 0.9, vol: 0.45, far: 0.55, s: { spring: 1 }, p: { ...EARLY, noon: 0.7, afternoon: 0.6 }, rest: 34 },
  dove: { fam: 'bird', from: (c) => ({ k: Math.max(c.built * 0.8, c.woods * 0.7), x: null }), w: 0.9, vol: 0.45, s: { spring: 0.8, summer: 1.2, autumn: 0.4 }, p: { dawn: 1, morning: 1, noon: 0.8, afternoon: 0.8 }, rest: 24 },
  woodpecker: { fam: 'bird', from: wood, w: 0.9, vol: 0.45, far: 0.35, s: { spring: 1, autumn: 0.8, winter: 0.8 }, p: { dawn: 0.6, morning: 1, noon: 0.7, afternoon: 0.7 }, rest: 26, then: [['woodpecker', 2.4, 0.4]] },

  // --- animales e insectos ---
  dog: { fam: 'dog', from: (c) => c.places.house || c.places.park || c.places.farm || c.places.tower || null, w: 0.7, vol: 0.24, far: 0.3, rest: 28, then: [['dog', 2.6, 0.35]] },
  rooster: { fam: 'farm', from: at('farm'), w: 1.1, vol: 0.3, far: 0.15, p: { dawn: 5, morning: 1 }, rest: 15, then: [['rooster', 3.2, 0.3]] },
  hens: { fam: 'farm', from: at('farm'), w: 2, vol: 0.34, p: LIGHT, near: [0.25, 1], rest: 10 },
  cicada: { fam: 'insect', from: (c) => ({ k: Math.max(c.woods, c.green * 0.6), x: null }), w: 1.5, vol: 0.1, far: 0.7, s: { summer: 1 }, p: { morning: 0.4, noon: 1.6, afternoon: 1.4 }, rest: 14 },
  cricket: { fam: 'insect', from: (c) => ({ k: c.green * (1 - c.snow), x: null }), w: 1, vol: 0.2, s: { spring: 0.7, summer: 1.2, autumn: 0.6 }, p: NIGHT, near: [0.3, 1], rest: 12 },
  bee: { fam: 'insect', from: (c) => c.places.garden || c.places.florist || c.places.farm || (c.green > 0.5 ? { k: c.green * 0.5, x: null } : null), w: 0.9, vol: 0.2, s: { spring: 1.2, summer: 0.8 }, p: { morning: 1, noon: 1, afternoon: 0.7 }, near: [0.45, 1], rest: 20 },
  frogs: { fam: 'frog', from: (c) => c.places.pond || c.places.garden || c.places.farm || null, w: 1.6, vol: 0.32, s: { spring: 1.4, summer: 0.9 }, p: { dusk: 1, night: 1.4 }, rest: 12 },
  cowbell: { fam: 'farm', from: at('farm'), w: 1.1, vol: 0.32, p: { ...LIGHT, night: 0.3 }, rest: 10 },
  tractor: { fam: 'engine', from: at('farm', true), w: 0.8, vol: 0.32, far: 0.4, s: { spring: 1.2, summer: 0.7, autumn: 1.3 }, p: { morning: 1, afternoon: 1 }, rest: 34 },

  // --- comercios ---
  shopBell: { fam: 'door', from: (c) => c.places.bakery || c.places.florist || c.places.fruit || c.places.cafe || null, open: true, w: 1.2, vol: 0.3, p: LIGHT, near: [0.35, 1], rest: 14 },
  coffee: { fam: 'cafe', from: at('cafe', true), w: 1.8, vol: 0.3, near: [0.3, 1], rest: 9 },
  plates: { fam: 'cafe', from: at('cafe', true), w: 1.3, vol: 0.28, p: { noon: 1.6, afternoon: 0.8, dusk: 1.3, night: 1 }, near: [0.3, 1], rest: 12 },
  oven: { fam: 'shop', from: at('bakery', true), w: 1.8, vol: 0.32, near: [0.3, 1], rest: 15 },
  shears: { fam: 'shop', from: at('florist', true), w: 1.8, vol: 0.28, near: [0.35, 1], rest: 14 },
  crate: { fam: 'shop', from: (c) => c.places.market || c.places.fruit || null, open: true, w: 1.5, vol: 0.36, p: { dawn: 1.4, morning: 1.4, noon: 0.8, afternoon: 0.8 }, near: [0.25, 1], rest: 10 },
  till: { fam: 'shop', from: (c) => c.places.market || c.places.kiosk || c.places.super || c.places.fruit || null, open: true, w: 0.9, vol: 0.28, near: [0.35, 1], rest: 18 },
  sizzle: { fam: 'shop', from: at('stall', true), w: 1.8, vol: 0.28, near: [0.3, 1], rest: 11 },

  // --- trabajo ---
  keys: { fam: 'desk', from: at('office', true), w: 1.5, vol: 0.24, near: [0.4, 1], rest: 11 },
  phone: { fam: 'desk', from: at('office', true), w: 0.8, vol: 0.24, near: [0.35, 1], rest: 28 },
  machine: { take: 'hum', fam: 'factory', from: at('factory'), w: 2.2, vol: 0.3, rest: 7 },
  whistle: { fam: 'factory', from: at('factory'), w: 0.3, vol: 0.36, far: 0.3, p: LIGHT, rest: 60 },
  anvil: { fam: 'workshop', from: at('workshop', true), w: 1.6, vol: 0.34, rest: 11 },
  ratchet: { fam: 'workshop', from: at('workshop', true), w: 1.2, vol: 0.28, near: [0.35, 1], rest: 13 },
  pick: { fam: 'quarry', from: at('quarry', true), w: 2, vol: 0.38, rest: 8 },
  sawmill: { fam: 'quarry', from: at('quarry', true), w: 1.2, vol: 0.32, rest: 18 },
  reversing: { fam: 'dock', from: at('logistics'), w: 1.2, vol: 0.18, rest: 20 },
  shutter: { fam: 'dock', from: at('logistics'), w: 1, vol: 0.32, rest: 22 },
  relay: { fam: 'lab', from: at('lab'), w: 1.2, vol: 0.22, near: [0.3, 1], rest: 14 },
  data: { fam: 'lab', from: at('lab'), w: 1.1, vol: 0.22, near: [0.3, 1], rest: 13 },
  hum: { fam: 'power', from: at('power'), w: 1.8, vol: 0.26, near: [0.2, 1], rest: 6 },
  tank: { fam: 'water', from: (c) => c.places.tank || c.places.waterworks || null, w: 1.8, vol: 0.32, near: [0.2, 1], rest: 10 },

  // --- barrio y servicios ---
  ball: { fam: 'play', from: (c) => c.places.school || c.places.courts || c.places.playground || null, w: 1.7, vol: 0.38, p: { morning: 1, noon: 1.2, afternoon: 1.4, dusk: 0.6 }, near: [0.25, 1], rest: 9 },
  tennis: { fam: 'play', from: at('courts'), w: 1.6, vol: 0.34, p: LIGHT, near: [0.25, 1], rest: 12 },
  hose: { fam: 'fire', from: at('fire'), w: 1.3, vol: 0.28, p: LIGHT, near: [0.25, 1], rest: 18 },
  fireBell: { fam: 'fire', from: at('fire'), w: 0.5, vol: 0.26, rest: 50 },
  carillon: { fam: 'bells', from: at('university'), w: 0.6, vol: 0.32, p: LIGHT, rest: 40 },
  bamboo: { fam: 'garden', from: at('garden'), w: 1.6, vol: 0.3, near: [0.25, 1], rest: 14 },
  drops: { fam: 'garden', from: (c) => c.places.garden || (c.snow > 0.05 && c.snow < 0.7 ? { k: 0.6, x: null } : null), w: 1, vol: 0.28, near: [0.3, 1], rest: 14 },
  doorbell: { fam: 'home', from: (c) => c.places.house || c.places.tower || null, w: 0.7, vol: 0.28, p: { morning: 1, noon: 0.8, afternoon: 1.2, dusk: 1 }, near: [0.4, 1], rest: 30 },
  chimes: { fam: 'home', from: at('house'), w: 0.9, vol: 0.17, wind: true, p: LIGHT, near: [0.35, 1], rest: 20 },
  mower: { fam: 'engine', from: (c) => c.places.house || c.places.park || null, w: 0.8, vol: 0.24, far: 0.45, s: { spring: 0.8, summer: 1.2 }, p: { morning: 1, noon: 0.7, afternoon: 1 }, rest: 45 },
  broom: { fam: 'sweep', from: (c) => c.places.house || c.places.bakery || c.places.fruit || null, w: 0.8, vol: 0.24, s: { spring: 0.7, summer: 0.6, autumn: 1.6 }, p: EARLY, near: [0.4, 1], rest: 20 },

  // --- la calle ---
  steps: { fam: 'steps', from: (c) => ({ k: Math.min(1, c.walkers / 4) * (c.snow < 0.35 && c.tint * c.green < 0.2 ? 1 : 0), x: null }), w: 1.1, vol: 0.26, near: [0.5, 1], rest: 9 },
  leafSteps: { fam: 'steps', from: (c) => ({ k: Math.min(1, c.walkers / 3) * (c.snow < 0.35 && c.tint * c.green >= 0.2 ? 1 : 0), x: null }), w: 2, vol: 0.28, near: [0.4, 1], rest: 9 },
  snowSteps: { fam: 'steps', from: (c) => ({ k: Math.min(1, c.walkers / 3) * (c.snow >= 0.35 ? 1 : 0), x: null }), w: 1.6, vol: 0.2, near: [0.4, 1], rest: 9 },
  crossing: { fam: 'signal', from: (c) => ({ k: c.waiting ? 1 : 0, x: null }), w: 0.8, vol: 0.14, near: [0.4, 1], rest: 18 },
  horn: { fam: 'signal', from: (c) => ({ k: c.waiting > 1 ? 1 : 0, x: null }), w: 0.4, vol: 0.22, far: 0.35, p: LIGHT, rest: 45 },
  carDoor: { fam: 'door', from: (c) => ({ k: c.street * c.built, x: null }), w: 0.6, vol: 0.3, near: [0.4, 1], rest: 22 },
  bus: { fam: 'engine', from: at('terminal'), w: 2, vol: 0.38, rest: 10 },

  // --- de lejos ---
  train: { fam: 'horizon', from: country, w: 0.7, vol: 0.34, far: 0.7, rest: 90, treat: true },
  plane: { fam: 'horizon', from: () => ({ k: 0.4, x: null }), w: 0.4, vol: 0.26, far: 0.5, rest: 90 },

  // --- lo que hace la gente que se ve ---
  guitar: { fam: 'busker', from: act('guitar'), w: 30, vol: 0.3, rest: 7.5, seen: true },
  sweeping: { take: 'broom', fam: 'sweep', from: act('sweep'), w: 2.4, vol: 0.28, rest: 7, seen: true },
  digging: { take: 'shovel', fam: 'works', from: act('shovel'), w: 2.6, vol: 0.34, rest: 7, seen: true },
  welding: { take: 'weld', fam: 'works', from: act('weld'), w: 2.6, vol: 0.26, rest: 7, seen: true },
  hammering: { take: 'anvil', fam: 'workshop', from: act('hammer', ['factory', 'components', 'maintenance', 'powerplant', 'solar', 'watertower', 'waterplant']), w: 2.4, vol: 0.32, rest: 8, seen: true },
  sipping: { take: 'coffee', fam: 'cafe', from: act('sitDrink'), w: 1.6, vol: 0.26, rest: 9, seen: true },
  eating: { take: 'plates', fam: 'cafe', from: act('sitEat'), w: 1.6, vol: 0.26, rest: 9, seen: true },
  watering: { take: 'drops', fam: 'garden', from: act('water'), w: 1.4, vol: 0.3, rest: 10, seen: true },

  // --- obras ---
  nails: { fam: 'works', from: at('works'), w: 2.4, vol: 0.38, p: LIGHT, rest: 6 },
  drill: { fam: 'works', from: at('works'), w: 0.7, vol: 0.13, p: LIGHT, rest: 16 },
  planks: { fam: 'works', from: at('works'), w: 1.3, vol: 0.38, p: LIGHT, rest: 10 },

  // --- algo especial, no todos los días ---
  iceCream: { fam: 'treat', from: (c) => ({ k: c.built, x: null }), w: 3, vol: 0.26, far: 0.3, s: { summer: 1 }, p: { noon: 1, afternoon: 1.5 }, rest: 60, treat: true },
  fireworks: { fam: 'treat', from: (c) => ({ k: c.built, x: null }), w: 3, vol: 0.4, far: 0.55, s: { summer: 1, winter: 0.7 }, p: { night: 1 }, rest: 12, treat: true },
};

/** Lo que pasa a su hora: [hora, sonido, dónde, veces, segundos entre ellas]. */
const CLOCK = [
  [0.03, 'schoolBell', 'school'], [0.38, 'schoolBell', 'school'],
  [0.02, 'shutter', 'bakery'], [0.022, 'shutter', 'fruit'], [0.024, 'shutter', 'florist'], [0.026, 'shutter', 'market'], [0.5, 'shutter', 'fruit'], [0.502, 'shutter', 'bakery'], [0.504, 'shutter', 'florist'], [0.506, 'shutter', 'market'],
  [0.25, 'tower', 'cityhall', 3, 1.9], [0.5, 'tower', 'cityhall', 2, 1.9], [0.75, 'tower', 'cityhall', 1],
  [0.5, 'whistle', 'factory'], [0.3, 'carillon', 'university'],
];
const VOL = { schoolBell: 0.24, shutter: 0.3, tower: 0.42, whistle: 0.34, carillon: 0.3 };

const OUTDOORS = new Set(['bird', 'nightbird', 'gull', 'insect', 'play', 'treat', 'busker', 'sweep']);
const BIRD_IDS = Object.keys(CUES).filter((id) => CUES[id].fam === 'bird');
const TREATS = Object.keys(CUES).filter((id) => CUES[id].treat);

/** El carácter de un día: cuánto viento hace, qué pájaros andan por aquí y si toca algo especial. */
export function dayMood(day, season) {
  const r = rng(day * 31 + 7);
  const [calm, wild] = { spring: [0.25, 0.8], summer: [0.1, 0.6], autumn: [0.4, 1], winter: [0.3, 1] }[season] || [0.3, 0.8];
  const list = BIRD_IDS.filter((id) => CUES[id].s[season]);
  const here = new Set();
  while (here.size < Math.min(3, list.length)) here.add(r.pick(list));
  const treats = TREATS.filter((id) => !CUES[id].s || CUES[id].s[season]);
  return { wind: r.in(calm, wild), birds: here, treat: r() < 0.4 ? r.pick(treats) : null, busy: r.in(0.8, 1.25) };
}

/** Peso de cada sonido en la escena `c`, sin contar lo que ya ha sonado. */
export function weigh(c, mood) {
  const out = {};
  for (const [id, cue] of Object.entries(CUES)) {
    const s = cue.s ? cue.s[c.season] || 0 : 1;
    const p = cue.p ? cue.p[c.part] || 0 : 1;
    if (!s || !p) continue;
    if (cue.near && (c.near < cue.near[0] || c.near > cue.near[1])) continue;
    const place = cue.from(c);
    if (!place || place.k < 0.04 || (cue.open && place.open === false)) continue;
    let w = cue.w * s * p * Math.sqrt(place.k);
    if (cue.fam === 'bird') w *= mood.birds.has(id) ? 1.5 : 0.25;
    if (OUTDOORS.has(cue.fam)) w *= Math.max(0, 1 - 1.3 * Math.max(c.rain, c.gale)); // con mal tiempo, a cubierto
    if (place.open !== undefined) w *= 1 + 1.8 * place.k * c.near; // de cerca, manda el sitio que se mira
    if (cue.treat) w *= mood.treat === id ? 1 : 0;
    if (cue.wind) w *= mood.wind > 0.5 ? 1.6 : 0.2;
    if (cue.fam === 'home' || cue.fam === 'cafe') w *= 0.6 + 0.6 * c.near;
    if (w > 0) out[id] = w;
  }
  return out;
}

export function choose(weights, random = Math.random) {
  const list = Object.entries(weights);
  let r = random() * list.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of list) if ((r -= w) < 0) return id;
  return list.length ? list[list.length - 1][0] : null;
}

/** Fondos: cuánto suena cada uno. Se encadenan tomas largas distintas; con el aire en calma dejan huecos. */
export const BEDS = {
  breezeLeaves: { vol: 0.14, gap: [0, 5], k: (c, m) => c.green * c.cover * (1 - c.tint) * (0.35 + 0.65 * m.wind) },
  dryLeaves: { vol: 0.13, gap: [0.5, 6], k: (c, m) => Math.max(c.green, c.street * 0.6) * c.tint * (0.4 + 0.6 * m.wind) },
  bareWind: { vol: 0.12, gap: [0, 5], k: (c, m) => Math.max(c.snow, 1 - c.cover) * (0.35 + 0.65 * m.wind) },
  highWind: { vol: 0.24, gap: [0, 3], k: (c, m) => Math.max(0, 0.75 - c.near) * (0.5 + 0.5 * m.wind) },
  surf: { vol: 0.17, gap: [-1.6, 0.8], x: 'seaX', k: (c, m) => c.sea * (0.45 + 0.55 * m.wind) },
  lapping: { vol: 0.17, gap: [-0.8, 0.5], x: 'seaX', k: (c, m) => c.sea * (1 - m.wind) * c.near },
  fountain: { vol: 0.22, gap: [-1.3, -1], place: 'fountain', k: (c) => (c.places.fountain && c.snow < 0.6 ? c.places.fountain.k * (0.3 + 0.7 * c.near) : 0) },
  brook: { vol: 0.2, gap: [-1, 1], place: 'garden', k: (c) => { const p = c.places.garden || c.places.waterworks || c.places.pond; return p && c.snow < 0.6 ? p.k * (0.3 + 0.7 * c.near) : 0; } },
  crickets: { vol: 0.14, gap: [-1.5, 1], k: (c) => c.green * c.dark * (1 - Math.min(1, c.snow * 3)) * ({ spring: 0.6, summer: 1, autumn: 0.5 }[c.season] || 0) },
  rain: { vol: 0.2, gap: [-1.8, -1.3], k: (c) => Math.min(1, c.rain * 2) * (c.rain > 0.7 ? 0.45 : 1) * (0.6 + 0.4 * c.near) },
  downpour: { vol: 0.26, gap: [-1.8, -1.3], k: (c) => Math.max(0, c.rain - 0.6) * 2.5 * (0.65 + 0.35 * c.near) },
  gale: { vol: 0.3, gap: [-2.4, -0.4], k: (c) => c.gale },
  twister: { vol: 0.42, gap: [-1.6, -1.2], at: 'twister', k: (c) => (c.twister ? c.twister.k : 0) },
  town: { vol: 0.2, gap: [-2, 1], k: (c) => Math.max(c.built, c.street) * (0.9 - 0.45 * c.near) * (1 - 0.45 * c.dark) },
};

const CAR_VOL = { car: 0.34, truck: 0.36, moped: 0.24, bus: 0.34, bike: 0.2 };

export class Director {
  /** `studio` da las tomas; `mixer` las toca. */
  constructor(studio, mixer, random = Math.random) {
    Object.assign(this, { studio, mixer, random });
    this.reset();
  }

  reset() {
    this.next = 0; // cuándo toca el próximo sonido suelto
    this.recent = [];
    this.free = {}; // cuándo puede repetirse cada uno
    this.rung = {}; // lo mismo, para lo que va por reloj
    this.count = {};
    this.beds = {};
    this.nextCar = 0;
    this.later = []; // respuestas y campanadas pendientes
    this.log = [];
  }

  in(a, b) { return a + (b - a) * this.random(); }

  /** Pide una toma y la toca en `t` o en cuanto esté; si tarda demasiado, ya no viene a cuento. */
  _play(id, take, t, o) {
    this.studio.get(take, (buffer) => {
      if (!buffer) return;
      const now = this.mixer.ctx.currentTime;
      if (now > t + 2.5) return;
      this.mixer.play('ambient', buffer, Math.max(t, now + 0.02), o);
    });
    this.log.push({ t, id, x: o.x, far: o.far });
    if (this.log.length > 60) this.log.shift();
  }

  _cue(id, t, c, place, more = {}) {
    const cue = CUES[id] || { fam: id, vol: VOL[id], rest: 5 };
    const x = place && place.x !== null && place.x !== undefined ? place.x * 0.75 + this.in(-0.12, 0.12) : this.in(-0.8, 0.8);
    const far = Math.min(0.92, (cue.far || 0) + 0.45 * (1 - c.near) * (cue.far ? 0.5 : 1) + (more.far || 0));
    const focus = place && place.open !== undefined ? 1 + 0.4 * place.k * c.near : 1;
    this._play(id, cue.take || id, t, { x, far, vol: cue.vol * focus * this.in(0.75, 1.05) * (more.vol || 1), rate: this.in(0.97, 1.03), room: 0.32 });
    this.free[id] = t + cue.rest * this.in(0.8, 1.4);
    this.count[id] = (this.count[id] || 0) + 1;
    this.recent.unshift(id);
    if (this.recent.length > 8) this.recent.pop();
  }

  /** Los pesos de ahora mismo, descontando lo que se acaba de oír. */
  options(now, c, mood) {
    const w = weigh(c, mood);
    const fam = this.recent.length ? CUES[this.recent[0]] && CUES[this.recent[0]].fam : null;
    for (const id of Object.keys(w)) {
      if ((this.free[id] || 0) > now) { delete w[id]; continue; }
      const i = this.recent.indexOf(id);
      if (i >= 0) w[id] *= i < 3 ? 0.06 : 0.35;
      if (!CUES[id].seen) {
        if (CUES[id].fam === fam) w[id] *= 0.45;
        w[id] /= 1 + 0.12 * (this.count[id] || 0); // lo que menos ha salido, antes
      }
    }
    return w;
  }

  /** Programa lo que suena desde `now`. `c` es la escena (scene.js), `day` el día de partida y `hour` su hora. */
  step(now, c, { day = 1, hour = 0.3 } = {}) {
    if (this.day !== day || this.season !== c.season) {
      Object.assign(this, { day, season: c.season, mood: dayMood(day, c.season) });
      for (const id of Object.keys(this.count)) this.count[id] *= 0.8;
    }
    this._beds(now, c);
    this._clock(now, c, hour);
    this._traffic(now, c);
    for (const l of this.later.filter((q) => q.t < now + 0.5)) this._cue(l.id, l.t, c, l.place, l);
    this.later = this.later.filter((q) => q.t >= now + 0.5);

    if (this.next === 0) this.next = now + this.in(0.4, 1.4);
    if (now < this.next) return;
    const w = this.options(now, c, this.mood);
    const id = choose(w, this.random);
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    // cuanto más hay que oír, más seguido; de noche y con nieve, despacio; y de vez en cuando, un respiro
    let gap = this.in(1.7, 4.2) * (1.55 - 0.75 * Math.min(1, total / 9)) * (1 + 0.6 * c.dark + 0.4 * c.snow) / this.mood.busy;
    if (this.random() < 0.12) gap += this.in(3, 6);
    this.next = now + gap;
    if (!id) return;
    const place = CUES[id].from(c);
    this._cue(id, now + 0.05, c, place);
    for (const [who, after, p] of CUES[id].then || []) {
      if (this.random() < p) this.later.push({ id: who, t: now + after * this.in(0.85, 1.3), place: null, far: 0.22, vol: 0.8 });
    }
  }

  _clock(now, c, hour) {
    const last = this.hour;
    this.hour = hour;
    if (last === undefined) return;
    const passed = hour >= last ? hour - last : hour + 1 - last;
    if (passed <= 0 || passed > 0.2) return; // se cargó otra partida o se saltó el tiempo
    for (const [h, id, kind, times = 1, step = 0] of CLOCK) {
      if ((((h - last) % 1) + 1) % 1 >= passed) continue;
      const p = c.places[kind];
      if (!p || p.k < 0.1) continue;
      if (this.rung[id] > now || (id === 'shutter' && (c.near < 0.35 || this.random() < 0.5))) continue; // en una calle de tiendas, con oír una basta
      this.rung[id] = now + 6;
      for (let i = 0; i < times; i++) this.later.push({ id, t: now + 0.1 + i * step + this.in(0, 0.3), place: p });
      this.next = Math.max(this.next, now + 1.5);
    }
  }

  /** Los coches que se ven: suena el que pasa por el centro, con su motor. */
  _traffic(now, c) {
    if (now < this.nextCar || !c.cars.length) return;
    const list = c.cars.filter((v) => v.off < 0.75 && !(v.agent.heard > now)).sort((a, b) => a.off - b.off);
    const v = list[0];
    if (!v) return;
    v.agent.heard = now + 12;
    // de lejos no se distingue un coche de otro: para eso está el rumor de la ciudad
    const k = Math.max(0, (c.near - 0.22) / 0.78) * (1 - 0.5 * v.off);
    this.nextCar = now + this.in(3, 7) * (1.6 - 0.6 * c.near) * (1 + 0.5 * c.dark);
    if (k < 0.08) return;
    const take = v.type === 'bus' ? 'truck' : v.type;
    if (v.type === 'bike' && this.random() < 0.5) return;
    this._play(v.type, take, now + 0.02, { x: v.x * 0.8, far: 0.12 + 0.5 * (1 - c.near), vol: CAR_VOL[v.type] * (0.35 + 0.65 * k) * this.in(0.8, 1), rate: this.in(0.94, 1.06), room: 0.2 });
  }

  _beds(now, c) {
    for (const [id, bed] of Object.entries(BEDS)) {
      const k = bed.k(c, this.mood);
      const b = this.beds[id] || (this.beds[id] = { until: 0, on: [], asked: false });
      b.on = b.on.filter((q) => q.end > now);
      const x = bed.at ? (c[bed.at] ? c[bed.at].x * 0.8 : 0) : bed.x ? c[bed.x] * 0.6 : bed.place && c.places[bed.place] ? c.places[bed.place].x * 0.6 : 0;
      if (Math.abs(k - (b.k ?? -1)) > 0.02) { // al mover la cámara, el fondo la sigue
        b.k = k;
        for (const q of b.on) q.gain.gain.setTargetAtTime(q.base * k, now, 0.5);
      }
      if (k < 0.05 || b.asked || now < b.until - 1) continue;
      b.asked = true;
      this.studio.get(id, (buffer) => {
        b.asked = false;
        const t0 = this.mixer.ctx.currentTime;
        if (!buffer) { b.until = t0 + 20; return; } // sin red: se intentará luego
        const t = Math.max(b.until, t0 + 0.02);
        const base = bed.vol * this.in(0.7, 1);
        const rate = this.in(0.92, 1.06);
        const node = this.mixer.play('ambient', buffer, t, { x: x + this.in(-0.3, 0.3), vol: base * b.k, rate, room: 0.16 });
        const secs = buffer.length / buffer.sampleRate / rate;
        b.on.push({ gain: node.gain, source: node.source, base, end: t + secs });
        const [g0, g1] = bed.gap;
        b.until = t + secs + (g0 < 0 ? this.in(g0, g1) : this.in(g0, g1) * (1.3 - this.mood.wind));
      });
    }
  }

  /** Corta los fondos (sin ambiente o con el juego callado). */
  stop() {
    for (const b of Object.values(this.beds)) for (const q of b.on) { try { q.source.stop(); } catch { /* ya había acabado */ } }
    this.reset();
    this.hour = undefined;
  }
}
