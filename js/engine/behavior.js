/**
 * QUÉ HACE CADA PERSONA Y POR QUÉ (solo visual)
 * Reglas para los vecinos de los edificios (city-life.js) y los peatones de la calle: cada una mira dónde está,
 * con quién, a qué hora, con qué tiempo, qué edad tiene, qué lleva y qué acaba de hacer, y propone gestos con un
 * peso. Se suman todas las que se cumplen, se rebaja lo que ya hizo hace poco y se elige al azar entre el resto.
 *
 * Contexto `c`: { kind, role, part ('morning'|'day'|'dusk'|'night'), spot ('door'|'wall'|'kerb'|'court'|'open'),
 *   company (nadie: 0), show (hay música cerca), child, old, snow, carry, last, sit, work, does }
 */

export const partOf = (hour, night) => (night ? 'night' : hour === undefined || hour === null ? 'day' : hour < 0.13 ? 'morning' : hour >= 0.42 ? 'dusk' : 'day');

const GREEN = new Set(['plaza', 'grove', 'zone', 'botanical', 'dike', 'university']);
const HARD = new Set(['hammer', 'shovel', 'weld', 'hose']);
const SHOPS = new Set(['shop', 'market', 'stall', 'super']);
const HOMES = new Set(['house', 'tower', 'social']);
const DESKS = new Set(['office', 'tech', 'research', 'cityhall']);

/** [condición, { gesto: peso }]. De pie. */
const STANDING = [
  // después de un esfuerzo toca un respiro
  [(c) => HARD.has(c.last), { sweat: 5, drink: 2.5, watch: 0.6 }],
  // la hora
  [(c) => c.part === 'morning', { yawn: 1.4, drink: 1.6, stretch: 1 }],
  [(c) => c.part === 'morning' && SHOPS.has(c.kind), { sweep: 1.5 }],
  [(c) => c.part === 'dusk' && c.role !== 'staff', { watch: 1.4, phone: 0.8 }],
  [(c) => c.part === 'night', { yawn: 1.8, phone: 1.2, watch: 0.6 }],
  // el tiempo
  [(c) => c.snow > 0.3, { shiver: 3.2, drink: 1 }],
  [(c) => c.snow < 0.1 && c.part === 'day' && GREEN.has(c.kind), { photo: 1.2, lookup: 1, eat: 1, stretch: 0.8 }],
  // el sitio
  [(c) => c.spot === 'door' && c.role !== 'staff', { watch: 1.4, phone: 1 }],
  [(c) => c.spot === 'wall' && SHOPS.has(c.kind) && c.role !== 'staff', { peek: 3.5, point: 0.8 }],
  [(c) => c.spot === 'wall' && !SHOPS.has(c.kind) && c.role !== 'staff', { lookup: 0.8, read: 0.8 }],
  [(c) => c.spot === 'kerb', { watch: 1.6, wave: 0.8, phone: 0.8 }],
  [(c) => c.spot === 'court', { clap: 3.5, cheer: 2.5, point: 0.8 }],
  [(c) => c.show, { clap: 6, cheer: 2, photo: 2, laugh: 1 }], // alguien toca la guitarra cerca
  [(c) => c.kind === 'terminal', { watch: 3, phone: 1.5, lookup: 0.8 }],
  [(c) => c.kind === 'hospital' && c.role !== 'staff', { watch: 1.4, shrug: 0.6 }],
  [(c) => DESKS.has(c.kind) && c.role !== 'staff', { phone: 1.5, watch: 1.2, drink: 1 }],
  [(c) => c.kind === 'boulevard' || c.kind === 'stall', { eat: 2.4, laugh: 0.8 }],
  [(c) => HOMES.has(c.kind) && c.part !== 'night', { water: 1.2, sweep: 0.8 }],
  // la edad
  [(c) => c.child, { jump: 2.6, wave: 1.2, cheer: 1.2, eat: 1.2, lookup: 1 }],
  [(c) => c.old, { read: 1.5, shrug: 0.6, stoop: 0.8 }],
  // la compañía
  [(c) => c.company > 0, { point: 1.6, laugh: 1.8, talk: 1.6, shrug: 1 }],
  [(c) => c.company === 0, { phone: 1.2, stoop: 0.5 }],
  // las manos ocupadas
  [(c) => c.carry === 'bag', { peek: 0.4, phone: 0.8 }],
  [(c) => c.carry === 'case', { watch: 1.6, phone: 1.2 }],
];

/** Quien trabaja: lo suyo primero, con pausas propias del oficio. */
const WORKING = [
  [(c) => HARD.has(c.last), { sweat: 4, drink: 1.4 }],
  [(c) => c.part === 'morning', { yawn: 0.7, drink: 1 }],
  [(c) => c.part === 'night', { yawn: 1.2, drink: 0.8 }],
  [(c) => c.snow > 0.3, { shiver: 1.6 }],
  [(c) => c.company > 0, { point: 1, talk: 0.8 }],
  [() => true, { idle: 0.3, watch: 0.3 }],
];

const SITTING = [
  [(c) => c.company > 0, { sitTalk: 1.4, sitListen: 0.8, sitLaugh: 1.6, sitPhone: 0.7 }],
  [(c) => c.company === 0, { sitPhone: 1.8, sitRead: 1.4 }],
  [(c) => c.part === 'night' || c.part === 'morning', { sitYawn: 1.6, sitDrink: 1.4 }],
  [(c) => c.old, { sitRead: 1.6 }],
  [() => true, { sit: 0.8 }],
];

const SERVING = [
  [() => true, { idle: 1, serve: 1.4, clip: 0.7 }],
  [(c) => c.company === 0, { sweep: 1, phone: 0.8, wave: 0.8 }],
  [(c) => c.part === 'morning', { yawn: 0.8, drink: 0.8 }],
  [(c) => c.part === 'night', { yawn: 1 }],
  [(c) => c.snow > 0.3, { shiver: 1 }],
];

/** Pesos de todos los gestos posibles en un contexto. */
export function weigh(c) {
  const out = {};
  const add = (list, k = 1) => { for (const [act, w] of Object.entries(list)) out[act] = (out[act] || 0) + w * k; };
  const rules = c.role === 'vendor' ? SERVING : c.sit ? SITTING : c.role === 'staff' || c.role === 'worker' ? WORKING : STANDING;
  // lo propio del edificio (el oficio pesa más que nada)
  const own = rules === WORKING ? c.work : rules === SITTING ? c.sits : rules === STANDING ? c.does : null;
  for (const act of own || []) add({ [act]: rules === WORKING ? 2.6 : 1.2 });
  for (const [when, acts] of rules) if (when(c)) add(acts);
  for (const [i, act] of (c.recent || []).entries()) if (out[act]) out[act] *= i === 0 ? 0.02 : 0.35; // no repetirse
  return out;
}

export function choose(weights, random = Math.random) {
  const list = Object.entries(weights);
  let r = random() * list.reduce((s, [, w]) => s + w, 0);
  for (const [act, w] of list) if ((r -= w) < 0) return act;
  return list.length ? list[list.length - 1][0] : 'idle';
}

/** Gestos que se hacen una vez y ya: [segundos]. El resto dura lo que diga quien los usa. */
const ONCE = { yawn: 1.7, sweat: 1.3, watch: 1.2, stoop: 1.5, lock: 2.4, peek: 2.4, wave: 1.3, shrug: 1.2, lookup: 2.4, laugh: 1.8, sitYawn: 1.7, sitLaugh: 2, jump: 1.6, cheer: 1.4, point: 1.8, photo: 2.6, serve: 2.4 };
export const secsOf = (act, random = Math.random) => (ONCE[act] || 2.4 + random() * 2.8) * (0.9 + random() * 0.25);

/**
 * Encuentros: quién hace qué, compás a compás. Cada compás es [gesto de p, gesto de q, segundos, bocadillo].
 * p es quien se acerca.
 */
const MEETINGS = [
  { name: 'saludo', if: () => true, w: 1.5, beats: [['wave', 'wave', 1.1], ['talk', 'listen', 2.6, 'talk'], ['listen', 'talk', 2.4, 'talk'], ['laugh', 'laugh', 1.5]] },
  { name: 'charla', if: (p, q) => !p.child && !q.child, w: 2, beats: [['talk', 'listen', 2.8, 'talk'], ['listen', 'talk', 2.6, 'talk'], ['talk', 'listen', 2.2, 'talk'], ['wave', 'wave', 1]] },
  { name: 'pregunta', if: (p, q) => q.role === 'staff' && p.role !== 'staff', w: 6, beats: [['talk', 'listen', 1.8, 'talk'], ['listen', 'point', 2.2], ['lookup', 'talk', 1.6, 'talk'], ['wave', 'idle', 1]] },
  { name: 'obra', if: (p, q) => q.role === 'staff' && p.role === 'staff', w: 5, beats: [['point', 'listen', 2, 'work'], ['clip', 'talk', 2.4], ['talk', 'point', 1.8], ['idle', 'idle', 0.4]] },
  { name: 'pausa', if: (p, q) => q.role === 'staff' && p.role === 'staff', w: 2, beats: [['drink', 'sweat', 1.6], ['talk', 'drink', 2.4, 'talk'], ['laugh', 'laugh', 1.6]] },
  { name: 'niños', if: (p, q) => p.child && q.child, w: 9, beats: [['jump', 'jump', 1.6], ['cheer', 'laugh', 1.4, 'star'], ['laugh', 'jump', 1.6], ['wave', 'cheer', 1.2]] },
  { name: 'familia', if: (p, q) => !!p.child !== !!q.child, w: 6, beats: [['point', 'lookup', 1.8], ['jump', 'laugh', 1.8, 'heart'], ['talk', 'stoop', 1.6]], swap: (p) => !p.child },
  { name: 'foto', if: (p, q, c) => GREEN.has(c.kind) && c.part !== 'night' && !p.child, w: 2.5, beats: [['photo', 'wave', 2.4], ['photo', 'cheer', 1.6, 'heart'], ['laugh', 'laugh', 1.4]] },
  { name: 'despedida', if: (p, q, c) => c.part === 'night' || c.part === 'dusk', w: 2.5, beats: [['talk', 'yawn', 2, 'talk'], ['watch', 'talk', 1.6], ['wave', 'wave', 1.3]] },
  { name: 'frío', if: (p, q, c) => c.snow > 0.3, w: 5, beats: [['shiver', 'talk', 1.8, 'talk'], ['talk', 'shiver', 1.8], ['wave', 'wave', 1]] },
];

/** Elige un encuentro para dos personas; devuelve { name, beats } con los gestos ya repartidos. */
export function meeting(p, q, c, random = Math.random) {
  const fit = MEETINGS.filter((m) => m.if(p, q, c));
  let r = random() * fit.reduce((s, m) => s + m.w, 0);
  const m = fit.find((x) => (r -= x.w) < 0) || fit[0];
  const swap = m.swap && m.swap(p, q);
  return { name: m.name, beats: m.beats.map(([a, b, secs, say]) => (swap ? [b, a, secs, say] : [a, b, secs, say])) };
}

/**
 * Peatones que entran al pasar por delante: probabilidad según el sitio y la hora, y cuánto se quedan dentro.
 *   [de día, de noche, segundos mínimos, segundos máximos]
 */
const VISITS = {
  shop: [0.34, 0.3, 2.5, 6], stall: [0.3, 0.2, 2, 4], market: [0.36, 0, 3, 6], super: [0.36, 0.3, 4, 9], boulevard: [0.28, 0.45, 5, 11],
  office: [0.2, 0.08, 6, 14], tech: [0.14, 0.05, 6, 14], research: [0.08, 0.03, 6, 12], cityhall: [0.2, 0, 5, 11], hospital: [0.16, 0.12, 6, 13],
  school: [0.12, 0, 8, 16], university: [0.2, 0.08, 7, 15], police: [0.05, 0.05, 4, 9], terminal: [0.3, 0.2, 3, 7],
  tower: [0.14, 0.3, 8, 20], social: [0.14, 0.3, 8, 20], house: [0.1, 0.24, 8, 20],
  plaza: [0.3, 0.12, 4, 8], grove: [0.26, 0.05, 4, 8], zone: [0.26, 0.06, 4, 8], botanical: [0.24, 0, 5, 10], dike: [0.08, 0, 3, 6],
};

/**
 * ¿Entra este peatón al pasar? 'in' (entra), 'look' (está cerrado: se asoma y sigue) o null (pasa de largo).
 * @param {{type:string, look?:object}} walker
 * @param {{kind:string, night:boolean, shut:boolean, part:string}} lot
 */
export function stopBy(walker, lot, random = Math.random) {
  const v = VISITS[lot.kind];
  if (!v) return null;
  if (lot.shut) return random() < 0.16 ? 'look' : null;
  let k = lot.night ? v[1] : v[0];
  const child = walker.type === 'child';
  if (child) k *= ['school', 'plaza', 'grove', 'zone', 'stall'].includes(lot.kind) ? 2 : ['office', 'tech', 'police'].includes(lot.kind) ? 0 : 0.8;
  if (walker.type === 'elder') k *= ['plaza', 'hospital', 'grove', 'cityhall'].includes(lot.kind) ? 1.6 : 1;
  if (walker.type === 'dog') k = 0; // con el perro se sigue paseando
  if (lot.part === 'dusk' && HOMES.has(lot.kind)) k *= 1.7; // vuelta a casa
  if (lot.part === 'morning' && (DESKS.has(lot.kind) || lot.kind === 'school')) k *= 1.8; // a trabajar y a clase
  return random() < k ? 'in' : null;
}

/** Segundos que pasa dentro quien entra. */
export function stayOf(kind, random = Math.random) {
  const v = VISITS[kind] || [0, 0, 3, 9];
  return v[2] + random() * (v[3] - v[2]);
}

/** Con qué sale en la mano, según de dónde salga. */
export function carryOut(kind, random = Math.random) {
  if (SHOPS.has(kind)) return random() < 0.8 ? 'bag' : undefined;
  if (kind === 'office' || kind === 'tech') return random() < 0.4 ? 'case' : undefined;
  return kind === 'boulevard' && random() < 0.25 ? 'bag' : undefined;
}
