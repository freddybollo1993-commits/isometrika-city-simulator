/**
 * LA VIDA DE CADA EDIFICIO (solo visual, no se guarda)
 * Las personas de una parcela llegan aparte de su imagen (pixel/life-kit.js) y aquí actúan: la plantilla
 * trabaja con las herramientas de su oficio, los clientes compran en el mostrador y se van con su bolsa,
 * los visitantes llegan por la acera, entran por la puerta y salen, los vecinos se paran a conversar
 * y en las pistas se juega un partido. Qué gesto toca en cada momento lo deciden las reglas de behavior.js
 * (sitio, hora, tiempo, compañía…). Los peatones de la calle (traffic.js) entran como un visitante más y
 * vuelven a la acera al acabar. Si hay peligro cerca (dangers.js) corren a refugiarse, y si es su edificio el que se
 * rompe salen todos a la calle; las familias desalojadas se van con maletas y regresan cuando se arregla su casa.
 *
 * `LotLife` decide qué hace cada uno (sin DOM ni Pixi: se prueba en Node). `CityLife` lo dibuja, solo en
 * los edificios que se ven y de cerca. El movimiento va por segundos, igual en 60 que en 120 Hz.
 */

import { enlarge } from './pixel/enlarge.js';
import { ACTS, FIG, poseOf, figurePixels, emotePixels, ballPixels } from './pixel/people-art.js';
import { rank, hide, show, enter } from './depth.js';
import { NAV, nearMap } from './pixel/life-kit.js';
import { StreetLight } from './street-light.js';
import { partOf, weigh, choose, secsOf, meeting, stopBy, stayOf, carryOut } from './behavior.js';
import { walkerLook } from './pixel/vehicle-art.js';
import { damageTier } from './pixel/effects-art.js';

const WALK = 0.42; // casillas por segundo
const RUN = 0.95;
const STARE = ['lookup', 'lookup', 'point', 'photo', 'phone', 'watch'];
const HASTE = 0.55; // a paso ligero, con las maletas
const EXIT = 16; // segundos que tiene la gente para salir de un edificio que se rompe
const NEW_FIGURES = 5; // figuras nuevas por fotograma, para que no haya tirón al llegar a una zona llena
const STEPS = 40; // fotogramas de paso por casilla
const MAX_FIGURES = 1800; // guardadas (6 KB cada una): con tantos gestos, un tope bajo obligaba a redibujarlas sin parar
const NEW_LOTS = 2; // parcelas que estrenan gente (o imagen) por fotograma
const TURNS_AT = 40; // con más gente que esta a la vista, las parcelas se turnan para avanzar
const TURN_MS = 3.5; // ms por fotograma para hacer avanzar parcelas cuando se turnan: las demás esperan al siguiente
const LATE = 0.22; // s que puede esperar una parcela como mucho
const MAX_PEOPLE = 110; // a la vez en pantalla; si hay más, cada edificio cede los que le tocan

const SHIRTS = ['#d9542c', '#2f6fd0', '#e8a22c', '#c2447c', '#3f9a63', '#7c5cc4', '#e9e4d8', '#0f766e', '#8c2f39', '#475569'];
const PANTS = ['#2f4a7a', '#3b3f4c', '#6b5a44', '#274b45', '#59637a'];

const CREW = { shirts: ['#f07a1f', '#d3e04a'], hats: ['#f6c62c', '#f6c62c', '#f3f5f8'], vest: true };
const COATS = { shirts: ['#f4f7fb', '#e6edf5'], pants: ['#3b3f4c', '#59637a'] };
/**
 * Reparto de cada edificio.
 *   staff/crew: cuántos trabajan, con qué ropa y con qué gestos · guests: visitantes a la vez
 *   does: lo que hacen los visitantes · emote: lo que piensan · sit: gestos de quien está sentado
 */
const CAST = {
  quarry: { staff: 5, wear: CREW, work: ['shovel', 'hammer', 'clip', 'point', 'shovel'], haul: 0.15 },
  agro: { staff: 5, wear: CREW, work: ['shovel', 'sweep', 'clip', 'point'], haul: 0.5 },
  farm: { staff: 4, wear: { shirts: ['#c2574a', '#4f7fb5', '#c99a3f'], pants: ['#3f5f8f', '#6b5a44'], hats: ['#e2c079', '#d9b36a'] }, work: ['shovel', 'water', 'shovel', 'water'], haul: 0.35 },
  powerplant: { staff: 5, wear: CREW, work: ['clip', 'weld', 'point', 'hammer'], haul: 0.15 },
  waterplant: { staff: 4, wear: { shirts: ['#2f8fb0', '#f07a1f'], hats: ['#f3f5f8'], vest: true }, work: ['clip', 'sweep', 'point', 'hammer'], haul: 0.1 },
  watertower: { staff: 2, wear: CREW, work: ['clip', 'hammer'] },
  solar: { staff: 2, wear: CREW, work: ['clip', 'sweep', 'hammer'] },
  factory: { staff: 5, wear: { shirts: ['#3b6fb5', '#f07a1f'], hats: ['#f6c62c', '#3f8fd0'] }, work: ['hammer', 'weld', 'clip', 'point'], haul: 0.45 },
  components: { staff: 3, wear: { shirts: ['#6c70c8', '#475569'], hats: ['#facc15'] }, work: ['weld', 'hammer', 'clip'], haul: 0.4 },
  maintenance: { staff: 4, wear: CREW, work: ['weld', 'hammer', 'sweep', 'clip'], haul: 0.3 },
  logistics: { staff: 5, wear: { shirts: ['#f07a1f', '#2f6fd0'], hats: ['#2f4a7a'], vest: true }, work: ['clip', 'point', 'clip'], haul: 0.8 },
  site: { staff: 3, wear: CREW, work: ['hammer', 'shovel', 'weld', 'point', 'hammer'], haul: 0.35 },
  super: { guests: 5, staff: 1, wear: { shirts: ['#2f9e6a'], hats: ['#2f855a'] }, work: ['sweep', 'clip'], haul: 0.6, does: ['phone', 'idle'], bag: 0.85, emote: 'coin' },
  shop: { guests: 4, does: ['idle', 'phone'], bag: 0.8, emote: 'coin', sit: ['sitDrink', 'sitEat', 'sitPhone'] },
  market: { guests: 6, does: ['idle', 'phone'], bag: 0.9, emote: 'coin', sit: ['sitEat', 'sitDrink'] },
  stall: { guests: 3, does: ['idle', 'drink'], bag: 0.6, emote: 'coin', sit: ['sitEat', 'sitDrink', 'sitEat'] },
  boulevard: { guests: 4, does: ['phone', 'photo', 'idle'], bag: 0.2, emote: 'heart', sit: ['sitEat', 'sitDrink', 'sitEat', 'sitPhone'] },
  office: { guests: 5, dress: { shirts: ['#334155', '#475569', '#f1f5f9', '#8fb0d6'], pants: ['#1f2937', '#334155'], tie: '#c0392b', carry: 'case' }, does: ['phone', 'drink', 'phone'], emote: 'idea', sit: ['sitPhone', 'sitDrink'] },
  tech: { guests: 4, staff: 1, wear: COATS, work: ['clip', 'phone'], does: ['phone', 'drink', 'read'], emote: 'idea', sit: ['sitPhone', 'sitDrink'] },
  research: { guests: 3, staff: 3, wear: COATS, work: ['clip', 'read', 'clip', 'point'], does: ['read', 'phone'], emote: 'idea', sit: ['sitRead', 'sitPhone'] },
  radar: { staff: 1, wear: COATS, work: ['clip', 'phone', 'point'], sit: ['sitRead'] },
  hospital: { guests: 5, staff: 3, wear: { shirts: ['#3fb0ac', '#f4f7fb'], pants: ['#3fb0ac', '#e6edf5'] }, work: ['clip', 'phone', 'wave'], does: ['idle', 'phone'], emote: 'health', sit: ['sit', 'sitPhone'] },
  school: { guests: 6, kids: 0.8, dress: { shirts: ['#2f6fd0', '#f1f5f9', '#d9542c'], pack: '#d9542c' }, does: ['jump', 'wave', 'cheer', 'read'], emote: 'star', sit: ['sitRead', 'sit'] },
  university: { guests: 8, dress: { shirts: SHIRTS, pack: '#5b3a24' }, does: ['read', 'phone', 'photo', 'drink'], emote: 'idea', sit: ['sitRead', 'sitPhone', 'sitRead'] },
  police: { guests: 1, staff: 3, wear: { shirts: ['#2c4a86'], pants: ['#1f2f55'], hats: ['#1f2f55'] }, work: ['point', 'clip', 'phone', 'idle'], does: ['phone', 'point'], emote: 'star' },
  fire: { staff: 4, wear: { shirts: ['#c8372d', '#2b3242'], pants: ['#2b3242'], hats: ['#f6c62c', '#c8372d'] }, work: ['hose', 'stretch', 'clip', 'hose'], haul: 0.1 },
  cityhall: { guests: 7, dress: { shirts: ['#475569', '#8fb0d6', '#d9542c', '#e8a22c'], pants: PANTS }, does: ['photo', 'phone', 'read', 'wave'], emote: 'star', sit: ['sitRead', 'sitPhone'] },
  terminal: { guests: 7, does: ['phone', 'idle', 'read', 'wave'], bag: 0.3, emote: 'note', sit: ['sitPhone', 'sitRead'] },
  tower: { guests: 5, does: ['phone', 'water', 'idle'], emote: 'heart', sit: ['sitRead', 'sitDrink'] },
  social: { guests: 5, kids: 0.3, does: ['water', 'phone', 'sweep'], emote: 'heart', sit: ['sitRead', 'sitDrink'] },
  house: { guests: 3, kids: 0.25, does: ['water', 'sweep', 'phone', 'stretch'], emote: 'heart', sit: ['sitDrink', 'sitRead'] },
  plaza: { guests: 4, kids: 0.25, does: ['photo', 'phone', 'read'], emote: 'heart', sit: ['sitRead', 'sitPhone', 'sitDrink'] },
  grove: { guests: 4, kids: 0.3, does: ['stretch', 'read', 'photo', 'jump'], emote: 'note', sit: ['sitRead', 'sitPhone'] },
  zone: { guests: 6, kids: 0.35, does: ['stretch', 'jump', 'photo', 'phone', 'read'], emote: 'note', sit: ['sitRead', 'sitDrink', 'sitPhone'] },
  botanical: { guests: 7, staff: 2, wear: { shirts: ['#3f8f4f'], pants: ['#6b5a44'], hats: ['#e2c079'] }, work: ['water', 'shovel', 'water'], does: ['photo', 'read', 'photo'], emote: 'heart', sit: ['sitRead', 'sitDrink'] },
  dike: { guests: 1, does: ['photo', 'stretch', 'phone'], emote: 'note', sit: ['sitRead'] },
};
/** Sitios al aire libre: se llega y se va andando, no hay puerta por la que entrar. */
const OPEN = new Set(['grove', 'plaza', 'zone', 'quarry', 'solar', 'watertower', 'dike', 'site']);
/** Donde se puede uno quedar: su casa o su trabajo. */
const STAYS = new Set(['house', 'tower', 'social', 'office', 'tech', 'school', 'university', 'research']);
/** Fábricas y talleres: quien llega en coche viene a su turno. */
const PLANTS = new Set(['factory', 'logistics', 'components', 'maintenance', 'fire', 'police']);
/** Donde a veces se pone un músico. */
const STAGES = new Set(['plaza', 'boulevard', 'terminal', 'grove', 'cityhall']);
/** Los que no huyen cuando hay una criatura o un fuego cerca (de un tornado se esconde todo el mundo). */
const BRAVE = new Set(['police', 'fire']);
const HOMES = new Set(['house', 'tower', 'social']);
const PLAIN = { guests: 2, does: ['idle', 'phone'], emote: 'heart' };
export const castOf = (kind) => CAST[kind] || PLAIN;
export const CAST_KINDS = Object.keys(CAST);

const LOOKS = new Map(); // vecinos ya inventados de cada tipo de edificio: comparten imágenes
const CROWD = 14;
const TOWN = 34; // aspectos de la gente corriente, los mismos en toda la ciudad: con uno propio para cada tipo de edificio nunca se repetía una imagen
const KIDS = 10; // …y de los niños

/** Hacia dónde mira quien se mueve en (du, dv): de espaldas si se aleja, espejado si va a la izquierda. */
export function facing(du, dv) {
  if (Math.abs(du) >= Math.abs(dv)) return du >= 0 ? { back: false, mirror: false } : { back: true, mirror: true };
  return dv >= 0 ? { back: false, mirror: true } : { back: true, mirror: false };
}

export class LotLife {
  constructor(life, random = Math.random) {
    this.random = random;
    this.people = [];
    this.emotes = [];
    this.nextId = 1;
    this.adopt(life, true);
  }

  // --- parcela ---------------------------------------------------------------

  /** Toma los datos de una imagen nueva del edificio (otra estación, otra hora) sin cortar lo que hacían. */
  adopt(life, first = false) {
    this.life = life;
    this.cast = castOf(life.kind);
    this.nu = life.w * NAV;
    this.nv = life.h * NAV;
    this._regions();
    const old = this.people.filter((p) => !p.fixed);
    const oldFixed = this.people.filter((p) => p.fixed);
    this.people = [];
    life.actors.filter((a) => a.fixed).forEach((a, i) => this._addFixed(a, oldFixed[i]));
    this._pairs();
    // la plantilla y los visitantes que tocan ahora
    const thin = (life.night ? 0.5 : 1) * (life.snow > 0.3 ? 0.6 : 1);
    const none = !this.cells.length || life.shut; // fuera de horario no queda nadie
    this.goalStaff = none ? 0 : Math.ceil((life.staff || this.cast.staff || 0) * thin);
    this.goalGuests = none ? 0 : Math.ceil((this.cast.guests || 0) * thin);
    if (life.shut && !this.wasShut && !first && this.doors.length && !this.alarm) this.lockUp = true;
    this.wasShut = !!life.shut;
    this._court(first);
    if (first) {
      let spots = life.actors.filter((a) => !a.fixed && this._cell(a.u, a.v) >= 0);
      if (this.match) spots = spots.filter((a) => !this._inCourt(a.u, a.v));
      // gente ya en faena al aparecer: la que traía el dibujo y, si faltan, repartida por la parcela
      for (const kind of ['staff', 'guest']) {
        const goal = kind === 'staff' ? this.goalStaff : this.goalGuests;
        for (let i = 0; i < goal; i++) {
          const k = spots.findIndex((s) => (kind === 'staff') === !!s.o.hat);
          const s = k >= 0 ? spots.splice(k, 1)[0] : null;
          const c = s ? null : this._uv(this._any());
          const p = this._addFree(kind, s ? s.u : c[0], s ? s.v : c[1], s && s.o);
          this._act(p, this._gesture(p), 0.5 + this.random() * 5);
        }
      }
    } else {
      for (const p of old) {
        if (p.role === 'player') continue;
        const c = this._cell(p.u, p.v);
        if (c < 0 && p.state !== 'in') { const [u, v] = this._uv(this._nearest(p.u, p.v)); p.u = u; p.v = v; }
        p.path = null;
        p.mate = null;
        p.after = null;
        p.combo = 0;
        p.star = false;
        if (life.shut && !p.agent) p.done = p.quit = true;
        p.drift = null;
        p.alpha = 1;
        if (p.state !== 'in') this._act(p, 'idle', this.random());
        this.people.push(p);
      }
    }
  }

  /** La zona más grande por la que se puede caminar sin saltos. */
  _regions() {
    const { nu, nv } = this;
    let { nav } = this.life;
    if (this.life.bays && this.life.bays.length) { // en las plazas de aparcamiento no se para nadie
      nav = nav.slice();
      const [ru, rv] = this.life.front === 'u' ? [0.33, 0.13] : [0.13, 0.33];
      for (const [bu, bv] of this.life.bays) for (let c = 0; c < nav.length; c++) { const [u, v] = this._uv(c); if (Math.abs(u - bu) < ru && Math.abs(v - bv) < rv) nav[c] = 0; }
    }
    if (this._matchDay()) { // durante el partido, los demás rodean la pista
      nav = nav.slice();
      for (let c = 0; c < nav.length; c++) if (this._inCourt(...this._uv(c))) nav[c] = 0;
    }
    const mark = new Int16Array(nu * nv);
    let best = [];
    for (let s = 0; s < nav.length; s++) {
      if (!nav[s] || mark[s]) continue;
      const list = [s];
      mark[s] = 1;
      for (let q = 0; q < list.length; q++) {
        const i = list[q] % nu;
        const j = (list[q] - i) / nu;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [x, y] = [i + a, j + b];
          const n = y * nu + x;
          if (x < 0 || y < 0 || x >= nu || y >= nv || !nav[n] || mark[n]) continue;
          mark[n] = 1;
          list.push(n);
        }
      }
      if (list.length > best.length) best = list;
    }
    this.cells = best.length >= 4 ? best : [];
    this.open = new Uint8Array(nu * nv);
    for (const c of this.cells) this.open[c] = nav[c];
    // puestos de trabajo: junto a algo, y con ese algo delante
    this.posts = [];
    for (const c of this.cells) {
      const i = c % nu;
      const j = (c - i) / nu;
      for (const [a, b] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
        const [x, y] = [i + a, j + b];
        if (x < 0 || y < 0 || x >= nu || y >= nv || nav[y * nu + x]) continue;
        this.posts.push({ c, du: a, dv: b });
        break;
      }
    }
    // borde de la calle
    const front = this.life.front === 'u' ? (i) => i >= nu - 2 : (i, j) => j >= nv - 2;
    this.kerb = this.cells.filter((c) => front(c % nu, Math.floor(c / nu)));
    if (this.kerb.length < 4 && this.cells.length) { // sin acera propia: el borde más cercano a la calle
      const out = (c) => (this.life.front === 'u' ? c % nu : Math.floor(c / nu));
      const edge = Math.max(...this.cells.map(out));
      this.kerb = this.cells.filter((c) => out(c) >= edge - 1);
    }
    this.wall = new Map(this.posts.map((k) => [k.c, k]));
    this.edge = new Set(this.kerb);
    // puertas: la celda desde la que se llega y el umbral (puede haber escalones entre los dos)
    this.doors = [];
    for (const [u, v] of this.cells.length && !OPEN.has(this.life.kind) ? this.life.doors : []) {
      const c = this._nearest(u, v);
      const [a, b] = this._uv(c);
      if (Math.hypot(a - u, b - v) < 1) this.doors.push({ c, u, v });
    }
  }

  _uv(c) { const i = c % this.nu; return [(i + 0.5) / NAV, (Math.floor(c / this.nu) + 0.5) / NAV]; }

  _cell(u, v) {
    const i = Math.floor(u * NAV);
    const j = Math.floor(v * NAV);
    if (i < 0 || j < 0 || i >= this.nu || j >= this.nv) return -1;
    const c = j * this.nu + i;
    return this.open[c] ? c : -1;
  }

  _pick(list) { return list[Math.floor(this.random() * list.length)]; }
  _any() { return this._pick(this.cells); }

  _nearest(u, v) {
    let best = this.cells[0];
    let bd = 1e9;
    for (const c of this.cells) {
      const [a, b] = this._uv(c);
      const d = (a - u) ** 2 + (b - v) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Un sitio despejado, lejos de los demás. */
  _roomy(list) {
    let c = this._pick(list);
    for (let k = 0; k < 6; k++) {
      const cell = c.c === undefined ? c : c.c;
      const [u, v] = this._uv(cell);
      if (!this.people.some((p) => p.state !== 'in' && !p.fixed && Math.hypot((p.goal ? p.goal[0] : p.u) - u, (p.goal ? p.goal[1] : p.v) - v) < 0.3)) return c;
      c = this._pick(list);
    }
    return c;
  }

  /** Camino por celdas (anchura) y luego tirante, para andar en línea recta donde se puede. */
  route(from, to) {
    const { nu, nv, open } = this;
    if (from < 0 || to < 0) return null;
    if (from === to) return [this._uv(to)];
    const prev = new Int32Array(nu * nv).fill(-1);
    prev[from] = from;
    const list = [from];
    for (let q = 0; q < list.length && prev[to] < 0; q++) {
      const c = list[q];
      const i = c % nu;
      const j = (c - i) / nu;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [x, y] = [i + a, j + b];
        if (x < 0 || y < 0 || x >= nu || y >= nv) continue;
        const n = y * nu + x;
        if (!open[n] || prev[n] >= 0) continue;
        if (a && b && (!open[j * nu + x] || !open[y * nu + i])) continue;
        prev[n] = c;
        list.push(n);
      }
    }
    if (prev[to] < 0) return null;
    const cells = [to];
    while (cells[cells.length - 1] !== from) cells.push(prev[cells[cells.length - 1]]);
    cells.reverse();
    const path = [];
    let k = 0;
    while (k < cells.length - 1) {
      let n = cells.length - 1;
      while (n > k + 1 && !this._clear(cells[k], cells[n])) n--;
      path.push(this._uv(cells[n]));
      k = n;
    }
    return path;
  }

  _clear(a, b) {
    const [u0, v0] = this._uv(a);
    const [u1, v1] = this._uv(b);
    const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) * NAV * 6);
    for (let k = 1; k < n; k++) if (this._cell(u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n) < 0) return false;
    return true;
  }

  // --- reparto ---------------------------------------------------------------

  /** Un vecino del grupo de este tipo de edificio que no esté ya en la parcela. */
  _look(role) {
    const warm = this.life.snow > 0.3;
    const c = this.cast;
    const wear = role === 'staff' ? c.wear : c.dress;
    const child = role !== 'staff' && this.random() < (c.kids || 0);
    const common = role !== 'staff' && !wear;
    const key = `${common ? 'calle' : `${this.life.kind}|${role}`}|${warm ? 1 : 0}|${child ? 1 : 0}`;
    if (!LOOKS.has(key)) LOOKS.set(key, Array.from({ length: child ? KIDS : common ? TOWN : role === 'staff' ? CROWD / 2 : CROWD }, () => this._newLook(role, warm, child)));
    let list = LOOKS.get(key);
    if (c.elders === 0) list = list.filter((l) => !l.old);
    const free = list.filter((l) => !this.people.some((p) => p.face === l));
    return this._pick(free.length ? free : list);
  }

  _newLook(role, warm, child) {
    const r = this.random;
    const c = this.cast;
    const wear = (role === 'staff' ? c.wear : c.dress) || {};
    const look = {
      seed: Math.floor(r() * 240),
      shirt: this._pick(wear.shirts || SHIRTS),
      pants: this._pick(wear.pants || PANTS),
    };
    if (wear.hats) look.hat = this._pick(wear.hats);
    else if (r() < 0.1) look.hat = '#b9472f';
    if (wear.vest) look.vest = true;
    if (wear.tie && r() < 0.7) look.tie = wear.tie;
    if (wear.pack && r() < 0.6) look.pack = wear.pack;
    if (wear.carry && r() < 0.5) look.carry = wear.carry;
    if (child) look.child = true;
    else if (role !== 'staff' && r() < 0.12) look.old = true;
    if (warm) {
      look.warm = true;
      if (!look.hat && r() < 0.6) look.hat = '#c0392b';
    }
    return look;
  }

  _addFree(role, u, v, o = null) {
    const look = o ? { seed: o.seed || 0, shirt: o.shirt, pants: o.pants, hat: o.hat, child: o.child, vest: role === 'staff' && (this.cast.wear || {}).vest, warm: this.life.snow > 0.3 } : this._look(role);
    const p = { id: this.nextId++, role, u, v, look, face: look, dist: 0, back: false, mirror: false, alpha: 1, act: 'idle', clock: this.random() * 5, left: 0, state: 'act', path: null, mate: null };
    Object.assign(p, facing(this.random() - 0.35, this.random() - 0.35));
    this.people.push(p);
    return p;
  }

  _addFixed(a, old) {
    const o = a.o;
    const role = o.apron ? 'vendor' : o.sit ? 'sitter' : o.hat ? 'worker' : 'stander';
    const p = {
      id: this.nextId++, role, fixed: true, x: a.x, y: a.y, u: a.u, v: a.v, mask: a.mask,
      look: { ...o, warm: this.life.snow > 0.3, back: undefined, mirror: undefined, step: undefined }, back: !!o.back, mirror: !!o.mirror,
      flat: o.shade !== false, dist: 0, alpha: old ? old.alpha : 1, act: 'idle', clock: this.random() * 5, left: this.random() * 4, state: 'act', mate: null,
    };
    this.people.push(p);
    if (old && old.role === role) { p.act = old.act; p.clock = old.clock; p.left = old.left; } else p.act = this._gesture(p);
  }

  /** Quienes están sentados o parados juntos conversan entre ellos. */
  _pairs() {
    const f = this.people.filter((p) => p.fixed && p.role !== 'vendor');
    for (const p of f) {
      if (p.mate) continue;
      const q = f.find((o) => o !== p && !o.mate && Math.abs(o.x - p.x) < 9 && Math.abs(o.y - p.y) < 6);
      if (q) { p.mate = q; q.mate = p; }
    }
    // delante de cada mostrador, el sitio del cliente
    this.counters = [];
    for (const p of this.people) {
      if (p.role !== 'vendor' || !this.cells.length) continue;
      const [fu, fv] = this.life.front === 'u' ? [0.5, 0] : [0, 0.5];
      const c = this._nearest(p.u + fu, p.v + fv);
      const [u, v] = this._uv(c);
      if (Math.hypot(u - p.u, v - p.v) < 1) this.counters.push({ c, vendor: p, by: null });
    }
  }

  /** Dónde está, con quién, a qué hora y qué acaba de hacer: lo que miran las reglas de behavior.js. */
  _context(p) {
    const { life, cast } = this;
    const recent = p.recent || [];
    const near = (d) => this.people.some((q) => q !== p && q.state !== 'in' && q.alpha > 0.5 && Math.hypot(q.u - p.u, q.v - p.v) < d);
    let spot = 'open';
    if (!p.fixed) {
      const c = this._cell(p.u, p.v);
      const k = this.match && life.courts[0];
      if (k && p.u > k[0] - 0.6 && p.u < k[1] + 0.6 && p.v > k[2] - 0.6 && p.v < k[3] + 0.6) spot = 'court';
      else if (this.doors.some((d) => Math.hypot(d.u - p.u, d.v - p.v) < 0.4)) spot = 'door';
      else if (this.edge.has(c)) spot = 'kerb';
      else if (this.wall.has(c)) spot = 'wall';
    }
    const star = this.star && this.star !== p && this.star.star && Math.hypot(this.star.u - p.u, this.star.v - p.v) < 1.3;
    return {
      kind: life.kind, role: p.role, part: partOf(this.hour, life.night), spot, show: !!star && this.star.act === 'guitar',
      company: p.mate || near(p.role === 'vendor' ? 0.8 : 0.42) ? 1 : 0, child: !!p.look.child, old: !!p.look.old, snow: life.snow || 0, carry: p.look.carry,
      recent, last: recent[0], sit: p.role === 'sitter', work: life.work || cast.work || ['clip', 'point', 'hammer'], does: cast.does || PLAIN.does, sits: cast.sit || ['sit', 'sitRead', 'sitPhone'],
    };
  }

  _gesture(p) {
    const act = choose(weigh(this._context(p)), this.random);
    p.recent = [act, ...(p.recent || [])].slice(0, 3);
    return act;
  }

  /** Un compás en el sitio: otro gesto, a veces mirando a otro lado. */
  _beat(p) {
    const act = this._gesture(p);
    const post = this.wall.get(this._cell(p.u, p.v));
    if (post && (act === 'peek' || (p.role === 'staff' && (this.life.work || this.cast.work || []).includes(act)))) Object.assign(p, facing(post.du, post.dv));
    else if (!p.fixed && this.random() < 0.4) Object.assign(p, facing(this.random() - 0.35, this.random() - 0.35));
    this._act(p, act, secsOf(act, this.random));
    p.clock = 0;
    if (!p.fixed && this.random() < 0.12) this._say(p, p.role === 'staff' ? 'work' : this.cast.emote || 'heart');
  }

  /** Se queda un rato: varios gestos seguidos, cada uno con su motivo. */
  _linger(p, beats) {
    p.combo = beats - 1;
    this._beat(p);
  }

  _act(p, act, secs) {
    p.state = 'act';
    p.act = act;
    p.left = secs;
    p.path = null;
    p.goal = null;
    if (!p.fixed) p.clock = 0;
  }

  _say(p, kind, secs = 1.6) {
    if (this.emotes.length < 4 && !this.emotes.some((e) => e.p === p)) this.emotes.push({ p, kind, age: 0, life: secs });
  }

  /** Manda a alguien a una celda; `then` es lo que hará al llegar. */
  _go(p, cell, then, speed = WALK) {
    const from = this._cell(p.u, p.v);
    const path = this.route(from < 0 ? this._nearest(p.u, p.v) : from, cell);
    if (!path) return false;
    p.state = 'walk';
    p.act = speed > WALK * 1.4 ? 'run' : 'walk';
    p.path = path;
    p.goal = path[path.length - 1];
    p.speed = speed * (p.look.child ? 1.1 : 1);
    p.then = then;
    return true;
  }

  // --- alarma: hay un peligro cerca --------------------------------------------

  /** `kind`: de qué se huye ('creature', 'fire', 'tornado', 'fall'). */
  setAlarm(on, kind = 'creature') {
    if (this.out || on === !!this.alarm) return;
    this.alarm = on;
    this.alarmKind = kind;
    if (on) for (const p of this.people) if (p.role === 'player') Object.assign(p, { role: 'guest', left: 0 });
    this.adopt(this.life);
    if (on) for (const p of this.people) if (!p.fixed && p.state !== 'in') this._flee(p);
  }

  /** A correr: a la puerta más cercana o calle abajo. Policías y bomberos aguantan en su sitio. */
  _flee(p) {
    if (this.out) { this._runOut(p); return; }
    if (p.role === 'staff' && this.alarmKind !== 'tornado' && BRAVE.has(this.life.kind)) { this._act(p, this.random() < 0.6 ? 'point' : 'phone', 3); return; }
    if (this.random() < 0.5) this._say(p, 'alert');
    const door = this.doors.length && this.random() < (this.alarmKind === 'tornado' ? 1 : 0.7) ? this._pick(this.doors) : null;
    const ok = door ? this._go(p, door.c, () => this._through(p, door, 'door'), RUN)
      : this.kerb.length && this._go(p, this._pick(this.kerb), () => { p.state = 'fade'; p.act = 'run'; p.left = 0.4; }, RUN);
    if (!ok) { p.state = 'fade'; p.left = 0.4; }
  }

  /**
   * El edificio se rompe (o lo cierran): todos fuera. Los sentados se levantan y los de dentro salen por la puerta.
   * @param {{calm:boolean, family:boolean}} how `calm`: sin correr; `family`: los vecinos se llevan sus maletas
   */
  evacuate({ calm = false, family = false } = {}) {
    if (this.out) return;
    this.alarm = true;
    this.out = { calm, left: EXIT + (family ? 4 : 0) };
    this.lockUp = false;
    this.match = null;
    for (const p of this.people.slice()) {
      if (p.role === 'player') p.role = 'guest';
      if (!p.fixed || !this.cells.length) continue;
      p.gone = true;
      const q = this._addFree(p.role === 'vendor' || p.role === 'worker' ? 'staff' : 'guest', ...this._uv(this._nearest(p.u, p.v)));
      q.look = q.face = { ...p.look, sit: undefined };
    }
    this.people = this.people.filter((p) => !p.gone);
    let wait = 0.2;
    for (const p of this.people) {
      Object.assign(p, { mate: null, after: null, combo: 0, star: false, locker: false, quit: false, path: null, then: null });
      if (p.state === 'in') p.left = wait += 0.35;
      else { p.drift = null; this._act(p, 'idle', calm ? this.random() * 2 : this.random() * 0.35); }
    }
    if (!this.doors.length || !this.cells.length) return;
    const inside = this.people.filter((p) => p.state === 'in').length;
    for (let i = inside; i < (calm ? 2 : 4); i++) this._waiting(this._look('guest'), wait += 0.35);
    // la familia tarda un poco más: ha hecho las maletas
    if (family) this._family().forEach((look, i) => { this._waiting(look, 3 + i * 0.7).bags = true; });
  }

  /** Dos mayores y un niño, cada uno con su ropa y su maleta. */
  _family() {
    const k = Math.floor(this.random() * SHIRTS.length);
    return [0, 1, 2].map((i) => ({ ...this._look('guest'), shirt: SHIRTS[(k + i * 3) % SHIRTS.length], old: false, child: i === 2, fem: i === 1, tie: undefined, pack: undefined, carry: 'luggage', trunk: i }));
  }

  /** Alguien que está dentro y sale por la puerta al cabo de `secs`. */
  _waiting(look, secs) {
    const p = this._addFree('guest', ...this._uv(this._pick(this.doors).c));
    return Object.assign(p, { look, face: look, state: 'in', left: secs, alpha: 0 });
  }

  /** Hasta la acera y calle abajo; allí pasa a ser un peatón más, que sigue huyendo. */
  _runOut(p) {
    const calm = this.out.calm || p.bags;
    if (!calm && this.random() < 0.6) this._say(p, 'alert');
    const speed = p.bags ? HASTE : calm ? WALK : RUN;
    const vanish = () => { p.state = 'fade'; p.act = calm ? 'walk' : 'run'; p.left = 0.4; };
    const cell = this.kerb.length ? this._pick(this.kerb) : -1;
    if (cell < 0 || !this._go(p, cell, () => {
      if (!p.agent && this.join) p.agent = this.join(this, p, p.u, p.v, true);
      if (!p.agent) { vanish(); return; }
      if (!calm) Object.assign(p.agent, { scared: 3, run: true });
      if (!this._toStreet(p, speed)) this._release(p);
    }, speed)) { if (p.agent) this._release(p); else vanish(); return; }
    if (!calm && !p.look.carry && p.id % 3 === 0) p.act = 'panic';
  }

  /** ¿Ya no queda nadie por salir? */
  get deserted() { return this.out && (this.out.left <= 0 || !this.people.length); }

  /** Arreglada la casa, la familia vuelve con sus maletas. */
  homecoming() {
    if (!this.kerb.length || !this.doors.length) return;
    this.people = this.people.filter((p) => p.fixed);
    this.arrive = 5;
    this._family().forEach((look, i) => {
      const p = this._addFree('guest', ...this._uv(this._pick(this.kerb)));
      Object.assign(p, { look, face: look, alpha: 0, home: true });
      this._act(p, 'lookup', 0.6 + i * 0.7);
    });
  }

  /** De la acera a su puerta, y dentro. */
  _goHome(p) {
    p.home = false;
    const door = this._pick(this.doors);
    if (!this._go(p, door.c, () => { this._say(p, 'heart', 1.2); this._through(p, door, 'door'); }, HASTE)) p.gone = true;
    p.unpack = true;
  }

  // --- qué hace ahora --------------------------------------------------------

  _decide(p) {
    if (this.alarm) { this._flee(p); return; }
    if (this.sight && !p.fixed && !p.locker && this.random() < 0.8) { // hay algo que ver en el cielo
      this._act(p, this._pick(STARE), 1.6 + this.random() * 2);
      return;
    }
    const c = this.cast;
    if (p.home) { this._goHome(p); return; }
    if (p.locker) { this._lock(p); return; }
    if (p.agent && this._visitor(p)) return;
    const r = this.random();
    if (p.role === 'staff') {
      if (r < 0.74 && this.posts.length) {
        const post = this._roomy(this.posts);
        const haul = this.random() < (c.haul || 0);
        if (haul) p.look = { ...p.look, carry: 'box' };
        if (this._go(p, post.c, () => {
          Object.assign(p, facing(post.du, post.dv));
          p.look = { ...p.look, carry: undefined };
          this._linger(p, 2 + Math.floor(this.random() * 3));
        })) return;
      }
      if (r < 0.9 && this._meet(p)) return;
      if (r >= 0.9 && this._enter(p)) return;
      this._linger(p, 2);
      return;
    }
    if (p.done && (this._leave(p) || this._enter(p))) return;
    if (this._perform(p)) return;
    if (p.look.child && r < 0.4 && this._go(p, this._roomy(this.cells), () => this._linger(p, 2), RUN * 0.8)) return; // los niños corretean
    const free = this.counters.filter((k) => !k.by);
    if (free.length && r < 0.6 && this._buy(p, this._pick(free))) return;
    if (!free.length && c.bag && r < 0.45 && this._browse(p)) return;
    if (r < 0.62 && this._enter(p)) return;
    if (r < 0.7 && this._leave(p)) return;
    if (r < 0.84 && this._meet(p)) return;
    // un rincón: el escaparate o la pared, la acera, o el centro de la parcela
    const list = this.random() < 0.35 && this.posts.length ? this.posts : this.random() < 0.3 && this.kerb.length ? this.kerb : this.cells;
    const spot = this._roomy(list);
    if (this._go(p, spot.c === undefined ? spot : spot.c, () => {
      if (spot.c !== undefined) Object.assign(p, facing(spot.du, spot.dv));
      this._linger(p, 1 + Math.floor(this.random() * 3));
    })) return;
    this._act(p, 'idle', 2 + this.random() * 3);
  }

  /** Un músico callejero, de vez en cuando, donde se junta gente; los demás se paran a escucharle. */
  _perform(p) {
    if (!STAGES.has(this.life.kind) || this.life.snow > 0.3) return false;
    if (this.star && this.star.star && this.people.includes(this.star)) {
      const s = this.star;
      if (p === s || Math.hypot(s.u - p.u, s.v - p.v) < 1 || this.random() < 0.5) return false;
      const c = this._nearest(s.u + (this.random() - 0.2) * 0.9, s.v + (this.random() - 0.2) * 0.9);
      return this._go(p, c, () => { Object.assign(p, facing(s.u - p.u, s.v - p.v)); this._linger(p, 3); });
    }
    if (p.look.child || p.agent || p.look.carry || (this.encore || 0) > 0 || this.random() > 0.1) return false;
    return this._go(p, this._roomy(this.cells), () => {
      this.star = p;
      this.encore = 60; // un rato sin otro músico
      p.star = true;
      Object.assign(p, { back: false });
      this._act(p, 'guitar', 14 + this.random() * 8);
      p.after = () => { p.star = false; this._act(p, 'wave', 1.4); };
    });
  }

  // --- la calle: peatones que entran y salen ------------------------------------

  /** Un peatón entra en la parcela desde la acera. `mode`: 'in' (visita) o 'look' (está cerrado y se asoma). */
  visit(agent, look, u, v, mode = 'in') {
    const p = this._addFree('guest', u, v);
    Object.assign(p, { look, face: look, agent, mode, turns: 0, stay: stayOf(this.life.kind, this.random), fem: look.fem });
    agent.inside = this;
    this._decide(p);
    return p;
  }

  /** Alguien de dentro sale a por su coche: aparece en la puerta y va hasta donde está `agent`. */
  fetch(agent, look) {
    if (!this.doors.length) return null;
    const p = this._addFree('guest', ...this._uv(this._pick(this.doors).c));
    Object.assign(p, { look, face: look, agent, mode: 'in', turns: 3, done: true, state: 'in', left: 0.2, alpha: 0 });
    agent.inside = this;
    return p;
  }

  /** Lo primero que hace quien viene de la calle: a la puerta, o a mirar por el escaparate si está cerrado. */
  _visitor(p) {
    if (p.done) return this._leave(p) || this._release(p);
    p.turns++;
    if (p.mode === 'look') {
      p.done = true;
      const to = this.doors.length ? this._pick(this.doors).c : this.posts.length ? this._pick(this.posts).c : this._any();
      return this._go(p, to, () => {
        const post = this.wall.get(this._cell(p.u, p.v));
        if (post) Object.assign(p, facing(post.du, post.dv));
        this._act(p, 'peek', 2.4);
        p.after = () => { p.back = false; this._act(p, this.random() < 0.5 ? 'shrug' : 'watch', 1.2); };
      });
    }
    if (p.turns === 1 && this._enter(p)) return true;
    if (p.turns > 2) p.done = true;
    return false;
  }

  /** De vuelta a la acera, justo donde la dejó. */
  _toStreet(p, speed = WALK) {
    const a = p.agent;
    const [u, v] = [a.px - this.gx, a.py - this.gy];
    if (!this._go(p, this._nearest(u, v), () => this._release(p), speed)) return false;
    p.path.push([u, v]);
    return true;
  }

  /** El peatón vuelve a ser de la calle; aquí deja de estar. */
  _release(p) {
    const a = p.agent;
    p.agent = null;
    p.gone = true;
    if (a && a.inside === this) {
      a.inside = null;
      a.nextStop = 5 + this.random() * 4;
      if (p.look !== a.look) this.dress(a, p.look);
    }
    return true;
  }

  /** Pone a un peatón la ropa y la carga con las que sale (lo cambia CityLife por la suya). */
  dress(a, look) { a.look = look; }

  /** Al dejar de verse la parcela, los peatones que estaban dentro siguen su camino. */
  empty() {
    for (const p of this.people) if (p.agent) this._release(p);
    this.people = this.people.filter((p) => !p.gone);
  }

  /** Cierre: el último sale, echa la llave y se va. */
  _lock(p) {
    const door = this.doors[0];
    if (!door || p.locked) { p.locker = false; p.done = p.quit = true; if (!this._leave(p)) p.gone = true; return; }
    p.locked = true;
    const go = () => {
      Object.assign(p, facing(door.u - this._uv(door.c)[0] || (this.life.front === 'u' ? -1 : 0), door.v - this._uv(door.c)[1] || (this.life.front === 'u' ? 0 : -1)));
      this._act(p, 'lock', 2.4);
    };
    if (!this._go(p, door.c, go)) go();
  }

  /** Compra en el mostrador: paga, el vendedor le atiende y se marcha con su bolsa. */
  _buy(p, counter) {
    if (!this._go(p, counter.c, () => {
      const v = counter.vendor;
      Object.assign(p, facing(v.u - p.u, v.v - p.v));
      this._act(p, 'pay', 3.2);
      this._act(v, 'serve', 3.2);
      this._say(p, 'coin');
      p.after = () => {
        counter.by = null;
        p.done = true;
        p.look = { ...p.look, carry: 'bag' };
        this._act(v, 'wave', 1.4);
        this._act(p, 'idle', 0.4);
      };
    })) return false;
    counter.by = p;
    return true;
  }

  /** Sin nadie en el mostrador: escoge del género, paga y se lleva su bolsa. */
  _browse(p) {
    if (!this.posts.length || p.look.carry) return false;
    const post = this._roomy(this.posts);
    return this._go(p, post.c, () => {
      Object.assign(p, facing(post.du, post.dv));
      this._act(p, 'serve', 2.6);
      p.after = () => {
        this._act(p, 'pay', 1.8);
        this._say(p, 'coin');
        p.after = () => { p.look = { ...p.look, carry: 'bag' }; p.done = true; this._act(p, 'idle', 0.3); };
      };
    });
  }

  /** Entra por la puerta; al rato sale (los visitantes, con la compra o siendo otra persona). */
  _enter(p) {
    if (!this.doors.length) return false;
    // que nunca se queden todos dentro: siempre hay alguien a la vista
    if (!p.agent && !this.people.some((q) => q !== p && q.state !== 'in' && q.state !== 'door' && q.state !== 'fade')) return false;
    const door = this._pick(this.doors);
    return this._go(p, door.c, () => this._through(p, door, 'door'));
  }

  /** Cruza el umbral: sube hasta la puerta y desaparece ('door'), o aparece en ella y baja ('out'). */
  _through(p, door, state) {
    const [cu, cv] = this._uv(door.c);
    let [du, dv] = [door.u - cu, door.v - cv];
    const d = Math.hypot(du, dv);
    if (d < 0.12) [du, dv] = this.life.front === 'u' ? [-0.14, 0] : [0, -0.14];
    const len = Math.max(d, 0.14);
    p.state = state;
    p.act = 'walk';
    p.span = p.left = len / WALK + 0.15;
    const sign = state === 'door' ? 1 : -1;
    if (state === 'out') { p.u = cu + du; p.v = cv + dv; }
    p.drift = [(du * sign) / p.span, (dv * sign) / p.span];
    Object.assign(p, facing(du * sign, dv * sign));
  }

  _leave(p) {
    if (p.agent) return this._toStreet(p);
    if (!this.kerb.length) return false;
    // los visitantes salen a la calle y siguen andando por la acera
    if (p.role === 'guest' && this.join && this.random() < 0.75) {
      const [u, v] = this._uv(this._pick(this.kerb));
      p.agent = this.join(this, p, u, v);
      if (p.agent) return this._toStreet(p);
    }
    return this._go(p, this._pick(this.kerb), () => { p.state = 'fade'; p.act = 'walk'; p.left = 0.4; });
  }

  /** Se acerca a alguien que está libre y charlan un rato, por turnos. */
  _meet(p) {
    const list = this.people.filter((q) => q !== p && !q.fixed && q.role !== 'player' && q.state === 'act' && !q.mate && !q.after && !this.counters.some((k) => k.by === q));
    if (!list.length) return false;
    const q = this._pick(list);
    let spot = -1;
    for (const [a, b] of [[0.27, 0], [0, 0.27], [-0.27, 0], [0, -0.27]]) {
      const c = this._cell(q.u + a, q.v + b);
      if (c >= 0) { spot = c; break; }
    }
    if (spot < 0 || !this._go(p, spot, () => {
      Object.assign(p, facing(q.u - p.u, q.v - p.v));
      Object.assign(q, facing(p.u - q.u, p.v - q.v));
      // de frente se les ve hablar: como mucho uno queda de espaldas
      if (p.back && q.back) q.back = false;
      const scene = meeting({ role: p.role, child: p.look.child }, { role: q.role, child: q.look.child }, this._context(p), this.random);
      this._scene(p, q, scene.beats, 0);
    })) return false;
    p.mate = q;
    q.mate = p;
    q.left = 60; // espera a que llegue
    return true;
  }

  /** Representa un encuentro compás a compás: cada uno con su gesto. */
  _scene(p, q, beats, i) {
    if (i >= beats.length || p.mate !== q || q.mate !== p || q.state !== 'act') return;
    const [a, b, secs, say] = beats[i];
    const t = secs * (0.85 + this.random() * 0.4);
    this._act(p, a, t);
    this._act(q, b, t + 0.4);
    if (say) this._say(b === 'talk' ? q : p, say);
    p.after = () => this._scene(p, q, beats, i + 1);
  }

  _split(p) {
    if (p.mate && !p.fixed) { const q = p.mate; p.mate = null; q.mate = null; if (q.state === 'act') q.left = Math.min(q.left, 0.5 + this.random()); }
  }

  // --- partido ---------------------------------------------------------------

  _inCourt(u, v) { const k = this.life.courts[0]; return !!k && u > k[0] && u < k[1] && v > k[2] && v < k[3]; }

  _matchDay() { return !this.alarm && this.life.courts.length > 0 && !this.life.night && !(this.life.snow > 0.3); }

  _court(first) {
    const k = this.life.courts[0];
    if (!this._matchDay()) { this.match = null; return; }
    if (this.match && !first) { this.people.push(...this.match.team); this.match.k = k; return; }
    const [u0, u1, v0, v1, type] = k;
    const team = [];
    const kids = this.life.kind === 'school';
    for (let i = 0; i < ((u1 - u0) * (v1 - v0) > 1.4 ? 6 : 4); i++) {
      const p = this._addFree('player', u0 + 0.15 + this.random() * (u1 - u0 - 0.3), v0 + 0.15 + this.random() * (v1 - v0 - 0.3));
      p.look = { seed: i * 5 + 1, shirt: i % 2 ? '#dc3b32' : '#2f6fd0', pants: '#f1f5f9', child: kids, top: 'tee', bottom: 'shorts' };
      p.side = i % 2;
      team.push(p);
    }
    const [f, l] = [u1 - u0, v1 - v0];
    this.match = { k, type, team, owner: team[0], hold: 1, ball: { u: team[0].u, v: team[0].v, z: 0, fly: null }, goals: l > f ? [[(u0 + u1) / 2, v0 + 0.1], [(u0 + u1) / 2, v1 - 0.1]] : [[u0 + 0.1, (v0 + v1) / 2], [u1 - 0.1, (v0 + v1) / 2]] };
  }

  _play(dt) {
    const m = this.match;
    const [u0, u1, v0, v1] = m.k;
    const b = m.ball;
    const clampU = (u) => Math.max(u0 + 0.12, Math.min(u1 - 0.12, u));
    const clampV = (v) => Math.max(v0 + 0.12, Math.min(v1 - 0.12, v));
    for (const p of m.team) {
      p.clock += dt;
      if (p.left > 0) { p.left -= dt; continue; } // chuta o celebra
      p.think = (p.think || 0) - dt;
      if (p.think <= 0 || !p.target) {
        p.think = 0.8 + this.random() * 1.2;
        const g = m.goals[p.side];
        const near = p === m.owner ? g : [(b.u + g[0]) / 2, (b.v + g[1]) / 2];
        const spread = p === m.owner ? 0.3 : 0.9;
        p.target = [clampU(near[0] + (this.random() - 0.5) * spread * 1.4), clampV(near[1] + (this.random() - 0.5) * spread * 1.4)];
      }
      const du = p.target[0] - p.u;
      const dv = p.target[1] - p.v;
      const d = Math.hypot(du, dv);
      if (d < 0.05) { p.act = p === m.owner && m.type !== 'soccer' ? 'dribble' : 'idle'; continue; }
      const s = Math.min(d, RUN * (p === m.owner ? 0.8 : 0.65) * dt);
      p.u += (du / d) * s;
      p.v += (dv / d) * s;
      p.dist += s;
      p.act = 'run';
      Object.assign(p, facing(du, dv));
    }
    if (b.fly) {
      const f = b.fly;
      f.t += dt / f.secs;
      const t = Math.min(1, f.t);
      b.u = f.u + (f.to[0] - f.u) * t;
      b.v = f.v + (f.to[1] - f.v) * t;
      b.z = Math.sin(t * Math.PI) * f.high;
      if (t < 1) return;
      b.fly = null;
      if (f.goal) {
        const s = f.by;
        s.act = 'cheer'; s.left = 1.4; s.clock = 0; s.back = false;
        this._say(s, 'star');
        m.owner = this._pick(m.team.filter((p) => p.side !== s.side));
        m.hold = 2;
        b.fly = { u: b.u, v: b.v, to: [m.owner.u, m.owner.v], t: 0, secs: 0.9, high: 2 };
      } else m.hold = 0.7 + this.random() * 1.3;
      return;
    }
    const o = m.owner;
    const side = o.mirror ? -1 : 1;
    b.u += (o.u + 0.07 * side - b.u) * Math.min(1, dt * 12);
    b.v += (o.v - 0.07 * side + 0.03 - b.v) * Math.min(1, dt * 12);
    b.z = m.type === 'soccer' ? 0 : Math.abs(Math.sin(o.clock * 9)) * 4;
    m.hold -= dt;
    if (m.hold > 0) return;
    const g = m.goals[o.side];
    const shoot = Math.hypot(g[0] - o.u, g[1] - o.v) < 0.7 && this.random() < 0.7;
    const mates = m.team.filter((p) => p !== o && (p.side === o.side || this.random() < 0.25));
    const to = shoot ? g : (() => { m.owner = this._pick(mates.length ? mates : m.team); return [m.owner.u, m.owner.v]; })();
    Object.assign(o, facing(to[0] - o.u, to[1] - o.v));
    o.act = 'kick'; o.left = 0.35; o.clock = 0;
    const d = Math.hypot(to[0] - b.u, to[1] - b.v);
    b.fly = { u: b.u, v: b.v, to: to.slice(), t: 0, secs: 0.25 + d * 0.35, high: shoot && m.type !== 'soccer' ? 9 : 2 + d * 2, goal: shoot, by: o };
  }

  // --- avance ----------------------------------------------------------------

  /** @param {number} hour fracción del día (0–1), para la hora de abrir y de cerrar */
  update(dt, hour) {
    this.hour = hour;
    const { closes } = this.life;
    this.closing = closes !== undefined && hour >= closes - 0.03 && hour < closes; // último aviso: nadie más entra
    for (const e of this.emotes) e.age += dt;
    this.emotes = this.emotes.filter((e) => e.age < e.life && e.p.state !== 'in');
    if (this.match) this._play(dt);
    // los que faltan van llegando por la acera, o salen de la puerta si no hay calle a mano
    this.arrive = (this.arrive || 0) - dt;
    if (this.encore > 0) this.encore -= dt;
    if (this.out) this.out.left -= dt;
    if (this.arrive <= 0 && this.cells.length && !this.alarm) {
      this.arrive = 0.8 + this.random() * 1.8;
      if (this.lockUp) {
        this.lockUp = false;
        const p = this._addFree('staff', ...this._uv(this.doors[0].c));
        p.alpha = 0;
        p.locker = true;
        this._through(p, this.doors[0], 'out');
      }
      const count = (role) => this.people.filter((p) => p.role === role && !p.fixed).length;
      for (const [role, goal] of [['staff', this.goalStaff], ['guest', this.closing ? 0 : this.goalGuests]]) {
        const n = count(role);
        if (n < goal) {
          const street = this.kerb.length && (role === 'guest' || !this.doors.length);
          const p = this._addFree(role, ...this._uv(street ? this._pick(this.kerb) : this._any()));
          p.alpha = 0;
          if (street || !this.doors.length) this._decide(p);
          else this._through(p, this._pick(this.doors), 'out');
        } else if (n > goal) {
          const p = this.people.find((q) => q.role === role && !q.fixed && !q.agent && !q.locker && q.state === 'act' && !q.mate && !q.after);
          if (p) { p.done = p.quit = true; p.combo = 0; }
        }
      }
    }
    for (const p of this.people) {
      if (p.role === 'player') continue;
      this._step(p, dt);
    }
    if (this.people.some((p) => p.gone)) this.people = this.people.filter((p) => !p.gone);
  }

  _step(p, dt) {
    p.clock += dt;
    if (this.alarm && p.fixed) { p.alpha = Math.max(0, p.alpha - dt * 1.5); return; } // se levantan y se van
    if (p.state !== 'door' && p.state !== 'fade' && p.state !== 'in' && p.alpha < 1) p.alpha = Math.min(1, p.alpha + dt * 2.5);
    if (p.state === 'walk') {
      let s = p.speed * dt;
      while (s > 0 && p.path.length) {
        const [u, v] = p.path[0];
        const du = u - p.u;
        const dv = v - p.v;
        const d = Math.hypot(du, dv);
        if (d > 0.02) Object.assign(p, facing(du, dv));
        if (d <= s) { p.u = u; p.v = v; p.path.shift(); s -= d; p.dist += d; } else { p.u += (du / d) * s; p.v += (dv / d) * s; p.dist += s; s = 0; }
      }
      if (!p.path.length) { p.path = null; p.goal = null; const { then } = p; p.then = null; this._act(p, 'idle', 0.5); if (then) then(); }
      return;
    }
    p.left -= dt;
    if (p.drift) {
      p.u += p.drift[0] * dt;
      p.v += p.drift[1] * dt;
      p.dist += Math.hypot(p.drift[0], p.drift[1]) * dt;
    }
    if (p.state === 'out') {
      if (p.left > 0) return;
      p.drift = null;
      this._act(p, 'idle', 0.2);
      return;
    }
    if (p.state === 'door' || p.state === 'fade') {
      p.alpha = Math.max(0, Math.min(1, p.left / 0.35));
      if (p.left > 0) return;
      if (p.state === 'fade') { this._split(p); p.gone = true; return; }
      p.state = 'in';
      p.left = p.agent ? p.stay : 3 + this.random() * 9;
      p.drift = null;
      if (p.agent && this.settle && this.settle(p)) p.gone = true; // vive aquí: hoy ya no sale
      return;
    }
    if (p.state === 'in') {
      if (p.left > 0 || (this.alarm && !this.out)) return;
      if (!this.doors.length) { p.gone = true; return; }
      p.alpha = 0;
      if (this.out) { this._through(p, this._pick(this.doors), 'out'); return; }
      if (p.unpack) { p.unpack = false; p.look = p.face = this._look('guest'); }
      if (p.role === 'guest') {
        if (!p.agent && this.random() < 0.5) p.look = p.face = this._look('guest');
        const carry = p.agent ? carryOut(this.life.kind, this.random) : this.random() < (this.cast.bag || 0) ? 'bag' : undefined;
        if (carry) p.look = { ...p.look, carry };
        p.done = this.random() < 0.6 || !!p.agent || !!this.life.shut;
      }
      this._through(p, this._pick(this.doors), 'out');
      return;
    }
    // conversación: se turnan la palabra
    if (p.fixed && p.mate && p.mate.mate === p && (p.act === 'talk' || p.act === 'sitTalk') && p.clock > 2.2 + (p.id % 3) * 0.6) {
      const q = p.mate;
      const s = p.fixed && p.role === 'sitter';
      p.act = s ? 'sitListen' : 'listen';
      q.act = q.fixed && q.role === 'sitter' ? 'sitTalk' : 'talk';
      p.clock = 0;
      q.clock = 0;
      if (this.random() < 0.5) this._say(q, this.random() < 0.8 ? 'talk' : this.cast.emote || 'heart');
    }
    if (p.left > 0) return;
    if (p.after) { const { after } = p; p.after = null; after(); return; }
    if (p.fixed) {
      if (p.mate && p.mate.mate === p && !p.quiet && !p.mate.quiet && this.random() < 0.4) {
        const secs = 5 + this.random() * 4;
        const q = p.mate;
        this._act(p, p.role === 'sitter' ? 'sitTalk' : 'talk', secs);
        this._act(q, q.role === 'sitter' ? 'sitListen' : 'listen', secs);
        p.clock = q.clock = 0;
        p.quiet = q.quiet = 2; // tras la charla, cada uno a lo suyo un rato
      } else {
        if (p.quiet) p.quiet--;
        this._beat(p);
      }
      return;
    }
    if (p.combo > 0 && !p.quit) { p.combo--; this._beat(p); return; }
    this._split(p);
    if (p.quit && p.role === 'staff') { p.quit = false; if (this.doors.length || this.kerb.length) { if (this._leave(p)) return; } }
    this._decide(p);
  }

  /** Fotograma del gesto o del paso. */
  static frame(p) {
    if (p.act === 'walk' || p.act === 'run' || p.act === 'panic') return Math.floor(p.dist * STEPS * (p.act === 'walk' ? 1 : 0.75)) % ACTS.walk.n;
    const a = ACTS[p.act] || ACTS.idle;
    return Math.floor(p.clock * a.fps) % a.n;
  }

  /** Posición lógica respecto al vértice de la parcela. */
  static at(p) { return p.fixed ? [p.x, p.y] : [(p.u - p.v) * 16, (p.u + p.v) * 8]; }
}

// ---------------------------------------------------------------------------
// Dibujo con Pixi
// ---------------------------------------------------------------------------

const SHADE = 0xb9b4da; // a la sombra de un edificio
export const lookKey = (o) => [o.seed || 0, o.shirt, o.warm ? 1 : 0, o.old ? 1 : 0, o.top, o.pants, o.hat, o.apron, o.child ? 1 : 0, o.trunk ? o.carry + o.trunk : o.carry, o.vest ? 1 : 0, o.tie, o.pack, o.sit ? 1 : 0, o.fem === undefined ? '' : o.fem ? 1 : 0].join('.');

/** Reparte a los peatones por bloques de 4×4 casillas. Devuelve quién podría estar en un rectángulo (sin comprobarlo). */
function byPlace(agents) {
  const cells = new Map();
  for (const a of agents) {
    const k = (a.px >> 2) * 1024 + (a.py >> 2);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(a);
  }
  return (x, y, w, h) => {
    const out = [];
    for (let j = Math.floor(y) >> 2; j <= Math.floor(y + h) >> 2; j++) for (let i = Math.floor(x) >> 2; i <= Math.floor(x + w) >> 2; i++) {
      const c = cells.get(i * 1024 + j);
      if (c) out.push(...c);
    }
    return out;
  };
}

/** El mismo recorte en la figura al doble: cada píxel tapado de la pequeña quita cuatro. */
function hideBig(big, small, px) {
  const out = new Uint8ClampedArray(big);
  const W = FIG.W * 2;
  for (let j = 0, n = 3; j < FIG.H; j++) for (let i = 0; i < FIG.W; i++, n += 4) {
    if (small[n] || !px[n]) continue;
    const k = ((j * 2) * W + i * 2) * 4 + 3;
    out[k] = out[k + 4] = out[k + W * 4] = out[k + W * 4 + 4] = 0;
  }
  return out;
}

export class CityLife {
  constructor(layer, { Sprite, Texture, store }) {
    this.layer = layer;
    this.store = store; // láminas de imágenes (atlas.js)
    this.Sprite = Sprite;
    this.Texture = Texture;
    this.lots = new Map();
    this.figures = new Map(); // figura → { px, tex, used }
    this.owned = new WeakMap(); // persona → su sprite: mientras se la vea, no cambia de uno a otro
    this.free = []; // sprites que nadie usó en el fotograma anterior
    this.turn = 0;
    this.slots = []; // sprites de personas, cada uno con su lienzo para cuando algo le tapa
    this.spare = []; // los de `extras` sin usar
    this.extras = []; // bocadillos y pelotas
    this.icons = new Map();
    this.vacated = new Set(); // casas cuyos vecinos se fueron: al arreglarse, vuelven
    this.time = 0;
    this.shown = 0;
  }

  _figure(p, slot) {
    const f = poseOf(p.act, LotLife.frame(p));
    const code = f * 2 + (p.back ? 1 : 0);
    if (slot.look === p.look && slot.act === p.act && slot.code === code && slot.e && (slot.e.big || !this.big)) { slot.e.used = this.time; return slot.e; }
    if (p.keyLook !== p.look) { p.keyLook = p.look; p.key = lookKey(p.look); }
    const key = `${p.key}|${p.act}|${code}`;
    let e = this.figures.get(key);
    if (this.desk && this.desk.open && (!e || (this.big && !e.big))) {
      const big = !!this.big;
      this.desk.ask(`${key}|${big ? 2 : 1}`, 'figure', { look: p.look, back: p.back, act: p.act, f, big, night: !!(this.light && this.light.on) }, (m) => {
        const had = this.figures.get(key);
        const shown = { px: big ? m.big : m.px, tex: null, fit: m.fit, lights: m.lights };
        if (had) { if (big && !had.big) had.big = shown; } else this.figures.set(key, big ? { key, px: m.px, tex: null, used: this.time, big: shown } : { key, used: this.time, ...shown });
      });
      if (!e) return slot.who === p ? slot.e : null; // sigue un instante con la anterior
    }
    if (!e) {
      if (this.made >= (this.pace < 45 ? 2 : NEW_FIGURES)) return slot.who === p ? slot.e : null; // sigue un instante con la anterior
      this.made++;
      e = { key, px: figurePixels({ ...p.look, back: p.back }, p.act, f), tex: null, used: 0 };
      this.figures.set(key, e);
    }
    e.used = this.time;
    Object.assign(slot, { look: p.look, act: p.act, code, e });
    return e;
  }

  /** Las figuras que llevan un rato sin salir se sueltan. */
  _trim() {
    if (this.figures.size < MAX_FIGURES || this.time < (this.nextTrim || 0)) return;
    this.nextTrim = this.time + 2;
    const live = new Set(this.slots.map((s) => s.e)); // las que siguen puestas en un sprite no se tocan
    for (const [k, e] of this.figures) {
      if (this.time - e.used < 15 || live.has(e)) continue;
      for (const art of [e, e.big]) {
        if (!art) continue;
        if (art.tex) this.store.drop(art.tex);
        StreetLight.free(art, this.store);
      }
      this.figures.delete(k);
    }
  }

  /** ¿Qué píxeles de la figura quedan detrás de algo? Devuelve la figura recortada, o null si se ve entera. */
  _cut(p, px, X, Y, life) {
    const { W, H, FOOT } = FIG;
    p.hidden = false;
    if (p.fixed) {
      if (!p.mask) return null;
      const out = new Uint8ClampedArray(px);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = j * W + (p.mirror ? W - 1 - i : i);
        if (p.mask[k >> 3] & (1 << (k & 7))) out[(j * W + i) * 4 + 3] = 0;
      }
      return out;
    }
    if (!life.dep) return null;
    const lim = (p.u + p.v + 0.07) * life.depK;
    const x0 = Math.round((X + life.ox) * 4) - (W >> 1);
    const y0 = Math.round((Y + life.oy) * 4) - FOOT;
    const q = life.S / 4;
    if (!this._covered(life, x0 * q, y0 * q, (x0 + W) * q, (y0 + H) * q, lim)) return null;
    let out = null;
    let gone = 0;
    for (let j = 0; j < H; j++) {
      const y = Math.floor((y0 + j) * q);
      if (y < 0 || y >= life.ph) continue;
      for (let i = 0; i < W; i++) {
        const n = (j * W + i) * 4 + 3;
        if (!px[n]) continue;
        const x = Math.floor((x0 + (p.mirror ? W - 1 - i : i)) * q);
        if (x < 0 || x >= life.pw || life.dep[y * life.pw + x] <= lim) continue;
        if (!out) out = new Uint8ClampedArray(px);
        out[n] = 0;
        gone++;
      }
    }
    p.hidden = gone > 250; // casi todo tapado: tampoco se ve su bocadillo
    return out;
  }

  /** Descarte rápido por bloques de 8×8: ¿hay algo más cercano que `lim` en ese rectángulo? */
  _covered(life, x0, y0, x1, y1, lim) {
    const bw = Math.ceil(life.pw / 8);
    if (!life.near) life.near = nearMap(life); // sin trabajadores
    const [i1, j1] = [Math.min(life.pw - 1, x1) >> 3, Math.min(life.ph - 1, y1) >> 3];
    for (let j = Math.max(0, y0) >> 3; j <= j1; j++) for (let i = Math.max(0, x0) >> 3; i <= i1; i++) if (life.near[j * bw + i] > lim) return true;
    return false;
  }

  /** El sprite de una persona: el que ya tenía, o uno que nadie use. (Repartirlos por orden obligaba a rehacer
   *  las figuras de todos cada vez que alguien entraba o salía de la vista.) */
  _slot(p) {
    let slot = this.owned.get(p);
    if (slot && slot.owner === p) { slot.turn = this.turn; return slot; }
    do slot = this.free.pop(); while (slot && slot.turn === this.turn);
    if (!slot) {
      const s = new this.Sprite(this.Texture.EMPTY);
      s.anchor.set(0.5, FIG.FOOT / FIG.H);
      enter(this.layer, s);
      slot = { owner: null, turn: 0, light: {}, s, own: null, e: null, look: null, act: '', code: -1, shown: null, who: null, cut: {}, clear: true, X: 0, Y: 0, mirror: false, life: null };
      this.slots.push(slot);
    }
    slot.owner = p;
    slot.turn = this.turn;
    this.owned.set(p, slot);
    return slot;
  }

  /** Un sprite suelto (bocadillo o pelota); `scene`: la parcela que se lo queda hasta su próximo turno. */
  _extra(scene) {
    let x = scene && scene.before && scene.before.find((q) => q.turn !== this.turn); // los que ya tenía: no se apaga uno y se enciende otro
    if (!x) do x = this.spare.pop(); while (x && x.turn === this.turn);
    if (!x) {
      const s = new this.Sprite(this.Texture.EMPTY);
      s.anchor.set(0.5, 1);
      s.scale.set(0.25);
      enter(this.layer, s);
      x = { s, turn: 0 };
      this.extras.push(x);
    }
    x.turn = this.turn;
    if (scene) scene.extras.push(x);
    return x.s;
  }

  /** Parcela que no avanza en este fotograma: su gente se queda como estaba. Devuelve cuántas personas son. */
  _hold(scene, street) {
    scene.turn = this.turn;
    for (const slot of scene.slots) slot.turn = this.turn;
    for (const x of scene.extras) x.turn = this.turn;
    if (street && street.heads) for (const h of scene.heads) street.heads.push(h);
    return scene.slots.length;
  }

  _icon(key, make) {
    let t = this.icons.get(key);
    if (!t) {
      const { w, h, data } = make();
      t = this.store.add(data, w, h);
      this.icons.set(key, t);
    }
    return t;
  }

  /**
   * @param {number} dt segundos
   * @param {Map} objects edificios del motor: clave → { sprite, entry }
   * @param {{x0,x1,y0,y1}} view vista en coordenadas de mundo
   * @param {Array<{x,y,r,kind}>} threats peligros a la vista, en casillas (dangers.js)
   * @param {StreetLight} light luz de farolas y escaparates sobre cada persona, de noche
   * @param {{traffic, grid, hour:number, style:number}} street peatones de la acera, que entran y salen
   */
  update(dt, objects, view, on, threats = [], light = null, street = null) {
    this.light = light;
    this.street = street;
    let n = 0;
    let want = 0;
    let opened = 0;
    this.made = 0;
    this.turn++;
    // peatones que podrían entrar en algún sitio: se separan una vez, no en cada parcela
    this.passers = on && view && street && street.traffic ? byPlace(street.traffic.agents.filter((a) => a.kind === 'walker' && !a.inside && !a.dead && !a.run && !(a.nextStop > 0))) : null;
    // con mucha gente cada parcela avanza cada dos o tres fotogramas, repartidas: el paso va a saltos de un píxel y no se nota
    this.pace = (this.pace || 60) * 0.95 + (dt > 0 ? Math.min(120, (this.halved ? 2 : 1) / dt) : 60) * 0.05;
    const stride = (this.shown || 0) < TURNS_AT ? 1 : this.pace >= 45 && !this.halved ? 3 : 2;
    const share = this.want > MAX_PEOPLE ? MAX_PEOPLE / this.want : 1;
    this.last = this.time; // el fotograma anterior, dure lo que dure
    this.time += dt;
    if (on && view) {
      const from = performance.now();
      let rest = false; // se acabó el tiempo de este fotograma
      for (const [key, obj] of this._queueOf((street && street.shown) || objects, stride)) {
        const { entry, sprite } = obj;
        if (!entry || !sprite || sprite.renderable === false) continue;
        let life = entry.life || this._leaving(key, obj);
        if (!life) continue;
        const bx = sprite.x - entry.offX;
        const by = sprite.y - entry.offY;
        if (bx + life.w * 16 < view.x0 || bx - life.h * 16 > view.x1 || by + (life.w + life.h) * 8 < view.y0 || by - 24 > view.y1) continue;
        let lot = this.lots.get(key);
        if (!lot || lot.life.kind !== life.kind || lot.life.w !== life.w || (lot.out && entry.life)) {
          if (opened++ >= NEW_LOTS) continue;
          lot = this._newLot(life, key);
          if (this.vacated.delete(key)) lot.homecoming();
        } else if (lot.life !== life) {
          if (opened++ < NEW_LOTS) lot.adopt(life);
          else life = lot.life; // le toca en los siguientes fotogramas
        }
        lot.seen = this.time;
        lot.asleep = false;
        lot.due = (lot.due || 0) + dt;
        if (lot.phase === undefined) lot.phase = this.phases = ((this.phases || 0) + 1) % 6;
        if (stride > 1 && !rest) rest = performance.now() - from > (this.turnMs || TURN_MS);
        if (stride > 1 && lot.scene && lot.scene.turn === this.turn - 1 && lot.due < LATE && (rest || (this.turn + lot.phase) % stride)) {
          n += this._hold(lot.scene, street);
          want += lot.scene.want;
          continue;
        }
        const scene = { turn: this.turn, want: 0, slots: [], heads: [], extras: [], before: lot.scene && lot.scene.turn === this.turn - 1 ? lot.scene.extras : null };
        lot.scene = scene;
        const gu = (bx / 16 + by / 8) / 2 + life.w / 2;
        const gv = (by / 8 - bx / 16) / 2 + life.h / 2;
        const scare = threats.find((t) => !t.soft && Math.hypot(t.x - gu, t.y - gv) < t.r + life.w / 2);
        lot.setAlarm(!!scare, scare && scare.kind);
        lot.sight = !!(street && street.traffic && street.traffic.sights || []).some((t) => Math.hypot(t.x - gu, t.y - gv) < t.r);
        lot.gx = gu - life.w / 2;
        lot.gy = gv - life.h / 2;
        this._callIn(lot);
        for (let left = Math.min(lot.due, 0.3); left > 0; left -= 0.1) lot.update(Math.min(left, 0.1), street ? street.hour : undefined);
        lot.due = 0;
        const zMax = (life.w + life.h) || 1;
        const depth = (d) => sprite.zIndex + 0.1 + Math.max(0, Math.min(1, d / zMax)) * 2.8;
        const room = share < 1 ? Math.max(1, Math.round(lot.people.length * share)) : 1e9;
        let shown = 0;
        for (const p of lot.people) {
          if (p.state === 'in' || p.alpha <= 0) continue;
          const [lx, ly] = LotLife.at(p);
          const X = Math.round(lx * 4) / 4;
          const Y = Math.round(ly * 4) / 4;
          const wx = bx + X;
          const wy = by + Y;
          if (wx < view.x0 - 6 || wx > view.x1 + 6 || wy < view.y0 - 2 || wy > view.y1 + 12) continue;
          want++;
          scene.want++;
          if (shown++ >= room) continue;
          const z = depth(p.fixed ? (ly / 8) + (p.flat ? 0 : 0.6) : p.u + p.v);
          n++;
          const slot = this._slot(p);
          scene.slots.push(slot);
          this._person(slot, p, X, Y, wx, wy, life, sprite, z);
          if (street && street.heads && !p.flat && !p.fixed && !p.hidden) scene.heads.push({ x: wx, y: wy, z: z / 4, seed: p.id * 131 + 7, alpha: sprite.alpha * p.alpha, flip: p.id % 2 === 0 });
        }
        if (lot.match) {
          const { ball, type } = lot.match;
          const s = this._extra(scene);
          s.texture = this._icon('ball' + type, () => ballPixels(type));
          s.position.set(Math.round((bx + (ball.u - ball.v) * 16) * 4) / 4, Math.round((by + (ball.u + ball.v) * 8 - ball.z + 0.5) * 4) / 4);
          rank(s, depth(ball.u + ball.v + 0.05));
          show(s);
          s.alpha = sprite.alpha;
        }
        for (const e of lot.emotes) {
          if (e.p.hidden) continue;
          const [lx, ly] = LotLife.at(e.p);
          const s = this._extra(scene);
          const kind = e.kind === 'talk' ? 'talk' + (Math.floor(e.age * 4) % 3) : e.kind;
          s.texture = this._icon('e' + kind, () => emotePixels(kind));
          const rise = Math.min(1, e.age * 5);
          s.position.set(Math.round((bx + lx + 2) * 4) / 4, Math.round((by + ly - (e.p.look.child ? 5.8 : 7.2) - rise) * 4) / 4);
          rank(s, sprite.zIndex + 3);
          show(s);
          s.alpha = Math.min(1, e.age * 6, (e.life - e.age) * 4) * sprite.alpha;
        }
        if (street && street.heads) for (const h of scene.heads) street.heads.push(h);
      }
      // el sobresalto de los peatones que echan a correr
      for (const a of (street && street.traffic && street.traffic.agents) || []) {
        if (!(a.shout > 0) || a.inside || a.x < view.x0 || a.x > view.x1 || a.y < view.y0 || a.y > view.y1) continue;
        const s = this._extra();
        s.texture = this._icon('ealert', () => emotePixels('alert'));
        s.position.set(Math.round((a.x + 2) * 4) / 4, Math.round((a.y - 8.2) * 4) / 4);
        rank(s, (a.px + a.py) * 4 + 3);
        show(s);
        s.alpha = Math.min(1, a.shout * 4);
      }
      for (const lot of this.lots.values()) if (lot.seen !== this.time && !lot.asleep) { lot.empty(); lot.asleep = true; }
      if (this.lots.size > 60 && this.turn % 60 === 0) for (const [k, l] of this.lots) if (this.time - l.seen > 20 || !objects.has(k)) this.lots.delete(k);
      this._trim();
    }
    if (!on) for (const lot of this.lots.values()) lot.empty();
    this.shown = n;
    this.want = want;
    this.free.length = 0;
    for (const slot of this.slots) {
      if (slot.turn === this.turn) continue;
      hide(slot.s);
      StreetLight.off(slot.light);
      if (!slot.s.gone) this.free.push(slot); // (el que acaba de irse, cuando salga de la lista de dibujo)
    }
    this.spare.length = 0;
    for (const x of this.extras) {
      if (x.turn === this.turn) continue;
      hide(x.s);
      if (!x.s.gone) this.spare.push(x);
    }
  }

  /** Los edificios a la vista; cuando las parcelas se turnan, primero las que llevan más tiempo esperando. */
  _queueOf(shown, stride) {
    if (stride === 1) return shown;
    const due = (pair) => { const lot = this.lots.get(pair[0]); return lot ? lot.due || 0 : 0; };
    const list = this.line || (this.line = []);
    list.length = 0;
    for (const pair of shown) if (pair[1].entry && (pair[1].entry.life || pair[1].tier >= 1 || this.lots.has(pair[0]))) { pair.due = due(pair); list.push(pair); }
    return list.sort((a, b) => b.due - a.due);
  }

  /**
   * Un edificio que se ha quedado sin nadie en su imagen (daños, desalojo, cierre): si se estaba viendo, la gente
   * sale por su pie. Devuelve los datos de la parcela mientras queda alguien saliendo.
   */
  _leaving(key, obj) {
    const lot = this.lots.get(key);
    if (!lot && !(obj.tier >= 1)) return null;
    const [gx, gy] = key.slice(1).split(',').map(Number);
    const grid = this.street && this.street.grid;
    const tile = key[0] === 'b' && grid ? grid.getTile(gx, gy) : null;
    const b = tile && tile.building;
    if (b && b.evicted) this.vacated.add(key);
    if (!lot) return null;
    if (!lot.out) {
      if (!b || lot.seen < this.last) { lot.empty(); this.lots.delete(key); return null; }
      lot.seen = this.time;
      const tier = damageTier(b);
      lot.evacuate({ calm: tier < 2, family: !!b.evicted && tier < 4 && HOMES.has(lot.life.kind) });
    }
    if (lot.deserted || lot.seen < this.last - 2) { lot.empty(); this.lots.delete(key); return null; }
    return lot.life;
  }

  _newLot(life, key) {
    const old = this.lots.get(key);
    if (old) old.empty();
    const lot = new LotLife(life);
    lot.key = key;
    lot.join = (l, p, u, v, force) => {
      const s = this.street;
      return s && s.traffic && (force || !s.traffic.crowded) ? s.traffic.join(s.grid, l.gx + u, l.gy + v, p.look, lookKey(p.look), l) : null;
    };
    // si sobra gente por la calle, quien entra en su casa o en su trabajo ya no vuelve a salir
    lot.settle = (p) => {
      const s = this.street;
      if (p.agent.kind === 'rider') { // vino en coche: si vive o trabaja aquí, casi siempre se queda
        if (!(STAYS.has(life.kind) || PLANTS.has(life.kind)) || Math.random() < 0.3) return false;
        p.agent.dead = true;
        return true;
      }
      if (!s || !s.traffic || !s.traffic.crowded || !STAYS.has(life.kind)) return false;
      p.agent.dead = true;
      return true;
    };
    lot.dress = (a, look) => { a.look = look; a.lookKey = lookKey(look); };
    this.lots.set(key, lot);
    return lot;
  }

  /** Los que llegan en coche bajan y entran; a los que se van, alguien sale a buscarles el coche (parking.js). */
  _rides(lot) {
    const { parking } = this.street.traffic;
    for (const c of parking ? parking.waiting(String(lot.key).replace(/^[a-z]/, '')) : []) {
      const riders = parking.riders(c);
      for (const r of riders) {
        r.look = walkerLook(r.type, r.seed % 8, this.street.style);
        if (c.crew === 'arrive') lot.visit(r, r.look, r.px - lot.gx, r.py - lot.gy);
        else if (!lot.fetch(r, r.look)) r.dead = true;
      }
      parking.handOver(c, riders);
    }
  }

  /** Los peatones que pasan por delante deciden si entran (reglas de behavior.js). */
  _callIn(lot) {
    const s = this.street;
    if (s && s.traffic && !lot.alarm && lot.cells.length) this._rides(lot);
    if (!s || !s.traffic || lot.alarm || !lot.cells.length || lot.closing) return;
    const { life } = lot;
    if (!this.passers) return;
    for (const a of this.passers(lot.gx - 0.4, lot.gy - 0.4, life.w + 0.8, life.h + 0.8)) {
      if (a.inside || a.nextStop > 0 || a.passed === lot.key) continue;
      const u = a.px - lot.gx;
      const v = a.py - lot.gy;
      if (u < -0.4 || v < -0.4 || u > life.w + 0.4 || v > life.h + 0.4) continue;
      // a la altura de la entrada, no en cuanto asoma por la esquina
      const door = lot.doors[0] || { u: life.w / 2, v: life.h / 2 };
      const side = u < 0 || u > life.w;
      if (Math.abs(side ? v - door.v : u - door.u) > 0.35 && !OPEN.has(life.kind)) continue;
      a.passed = lot.key;
      if (lot.people.filter((p) => p.agent).length >= 3) continue;
      const c = lot._nearest(u, v);
      const [cu, cv] = lot._uv(c);
      if (Math.hypot(cu - u, cv - v) > 0.8) continue; // no hay paso desde esta acera
      const mode = stopBy(a, { kind: life.kind, night: !!life.night, shut: !!life.shut, part: partOf(s.hour, life.night) });
      if (!mode) continue;
      const look = a.look || walkerLook(a.type, a.seed % 8, s.style);
      a.look = look;
      a.lookKey = a.lookKey || lookKey(look);
      a.from = look;
      lot.visit(a, look, u, v, mode);
    }
  }

  _person(slot, p, X, Y, wx, wy, life, building, z) {
    const { s } = slot;
    const base = this._figure(p, slot);
    if (!base) { hide(s); StreetLight.off(slot.light); return; }
    if (this.big && !base.big && !(this.desk && this.desk.open)) base.big = { px: enlarge(base.px, FIG.W, FIG.H), tex: null };
    const e = (this.big && base.big) || base;
    const M = e === base ? 1 : 2; // de muy cerca, la figura al doble (enlarge.js)
    const [W, H] = [FIG.W * M, FIG.H * M];
    if (slot.shown !== e || slot.who !== p || slot.X !== X || slot.Y !== Y || slot.mirror !== p.mirror || slot.life !== life) {
      Object.assign(slot, { shown: e, who: p, X, Y, mirror: p.mirror, life });
      const small = this._cut(p, base.px, X, Y, life);
      const cut = small && M > 1 ? hideBig(e.px, small, base.px) : small;
      slot.cut.loose = cut && !p.hidden ? { px: cut, w: W, h: H } : null;
      slot.clear = !cut;
      if (cut) {
        if (slot.own && slot.own.width !== W) { s.texture = this.Texture.EMPTY; this.store.drop(slot.own); slot.own = null; }
        if (slot.own) this.store.write(slot.own, cut);
        else slot.own = this.store.add(cut, W, H, 'small', { fixed: true });
        s.texture = slot.own;
      } else {
        if (!e.tex) e.tex = e.fit ? this.store.fitted(e.fit, 'small') : this.store.add(e.px, W, H);
        s.texture = e.tex;
      }
      const c = p.fixed ? -1 : Math.floor(p.v * NAV) * life.w * NAV + Math.floor(p.u * NAV);
      s.tint = c >= 0 && life.nav[c] === 2 ? SHADE : 0xffffff;
    }
    show(s);
    s.scale.set((p.mirror ? -0.25 : 0.25) / M, 0.25 / M);
    s.position.set(wx, wy);
    s.alpha = p.alpha * building.alpha;
    rank(s, z);
    // la luz de cada uno se recalcula cada pocos fotogramas; entre medias le sigue
    const turnOf = this.pace < 45 ? 4 : 2;
    if (this.light && this.light.on && slot.lightOf === p && slot.lightArt === (slot.clear ? e : null) && ++slot.lightAge < turnOf) StreetLight.follow(slot.light, s, wx, wy);
    else if (this.light && (slot.clear || slot.cut.loose)) this.light.cast(s, slot.clear ? e : slot.cut, () => ({ data: e.px, w: W, h: H }), { x: wx, y: wy, z, size: p.look.child ? 0.7 : 1 }, slot.light), Object.assign(slot, { lightOf: p, lightArt: slot.clear ? e : null, lightAge: 0 });
    else StreetLight.off(slot.light);
  }
}
