/**
 * BARRIOS
 * El mapa se reparte en barrios. Cada uno tiene una nota de 0 a 100 que se acerca despacio a lo que merece:
 * los servicios que la ciudad ya exige (si llegan y si dan abasto), el empleo de sus vecinos, el estado de sus
 * edificios y las fábricas cercanas. Algunas combinaciones de edificios dan un carácter propio al barrio.
 *
 * La nota decide el estado, y el estado las consecuencias: ventas, alquileres, mejoras de las casas, robos,
 * negocios que cierran y familias que se mudan. Un barrio pequeño puede decaer, pero no volverse marginal.
 * No usa Math.random: los sucesos salen del día y del barrio, así la partida es la misma al repetirla.
 */

import { CONFIG, levelDataOf } from './config.js';
import { SERVICE_DEMANDS, serviceOf } from './demands.js';

// Límites de los barrios: 3×3 en el terreno inicial y un anillo más en las ampliaciones
export const EDGES = [0, 16, 34, 54, 72, 88];
const NAMES = [
  ['La Ermita', 'Las Lomas', 'El Mirador', 'El Robledal', 'La Dehesa'],
  ['El Olivar', 'San Roque', 'La Colina', 'El Molino', 'La Cantera'],
  ['La Huerta', 'Las Flores', 'Centro', 'Los Pinos', 'La Estación'],
  ['Los Sauces', 'La Marina', 'El Puerto', 'La Ribera', 'El Faro'],
  ['La Bahía', 'El Arenal', 'La Ensenada', 'Las Dunas', 'El Cabo'],
]; // la costa corre por el sur

export const DISTRICT = {
  START: 60, // nota de un barrio nuevo
  UP: 1.2, // puntos que sube o baja como mucho en un día: de estable a marginal pasan más de 30
  DOWN: 1,
  BIG: 24, // plazas de vivienda a partir de las que un barrio puede volverse marginal...
  STILL_BIG: 12, // ...y por debajo de las que deja de contar como grande (sus casas encogen al decaer)
  SMALL_MIN: 28, // nota mínima de un barrio pequeño
  LACKING: 74, // nota máxima si falta algún servicio exigido
  NEAR: 8, // casillas a las que molesta una fábrica
  DIRTY: 8, // polución desde la que un edificio molesta a los vecinos
  ABANDON_DAYS: 30, // días marginal antes de poder quedar abandonado
  REOPEN: 0.12, // parte del precio que cuesta volver a abrir un edificio tapiado
};

/** Puntos que pesa cada servicio en la nota de un barrio. */
const WEIGHT = { security: 14, education: 12, leisure: 8, commerce: 8, health: 7, fire: 4, transport: 4 };
/** Qué construir cuando falta cada servicio. */
const REMEDY = {
  security: 'service_police', education: 'service_school', leisure: 'deco_park', commerce: 'commercial_store',
  health: 'service_hospital', fire: 'service_fire', transport: 'transit_bus_terminal',
};

/** Estados, del mejor al peor. `from`: nota desde la que se está en él. */
export const STATES = {
  prosper: { icon: '🌟', name: 'Próspero', color: '#22c55e', tone: 'pos', from: 80, sales: 1.06, rent: 1.08, growth: 1.25, mood: 6, text: 'Las casas mejoran antes y suben las ventas y los alquileres.' },
  stable: { icon: '🙂', name: 'Estable', color: '#38bdf8', tone: 'pos', from: 45, sales: 1, rent: 1, growth: 1, mood: 0, text: 'Funciona con normalidad.' },
  decline: { icon: '😕', name: 'En declive', color: '#facc15', tone: 'warn', from: 25, sales: 0.92, rent: 0.95, growth: 0.5, mood: -5, text: 'Se vende menos y las casas mejoran más despacio.' },
  marginal: { icon: '🚨', name: 'Marginal', color: '#f97316', tone: 'neg', from: 10, sales: 0.75, rent: 0.85, growth: 0, mood: -14, text: 'Hay robos, cierran negocios y nadie quiere mudarse aquí.' },
  abandoned: { icon: '🏚️', name: 'Abandonado', color: '#dc2626', tone: 'neg', from: -Infinity, sales: 0.5, rent: 0.7, growth: 0, mood: -20, text: 'Las familias se van y las casas vacías quedan tapiadas.' },
};
const ORDER = ['abandoned', 'marginal', 'decline', 'stable', 'prosper'];
const isClosed = (state) => state === 'marginal' || state === 'abandoned'; // nadie nuevo se muda

/** Combinaciones de edificios que dan carácter a un barrio. */
export const COMBOS = {
  family: { icon: '👨‍👩‍👧', name: 'Familiar', good: true, needs: 'Casas + escuela + parque', text: 'Los vecinos estudian más deprisa y las casas mejoran antes.', points: 8 },
  market: { icon: '🛍️', name: 'Comercial', good: true, needs: 'Casas + 3 tiendas + comisaría', text: 'Se vende un 8 % más y casi no hay robos.', points: 6 },
  grey: { icon: '🌫️', name: 'Gris', good: false, needs: 'Casas junto a una fábrica, sin parque', text: 'El aire enferma a los vecinos y los alquileres bajan un 10 %.', points: -12, build: 'deco_park' },
  slum: { icon: '🕳️', name: 'Sin amparo', good: false, needs: 'Muchas casas sin escuela ni policía', text: 'Crecen la delincuencia y el abandono.', points: -30, build: 'service_police' },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bandOf = (v) => { let i = 0; while (i < EDGES.length - 2 && v >= EDGES[i + 1]) i++; return i; };
export const districtId = (gx, gy) => `${bandOf(gx)}_${bandOf(gy)}`;
/** Número repetible entre 0 y 1 a partir del día y del barrio. */
const chance = (day, id, salt) => {
  let h = (day * 374761393 + salt * 668265263) | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** Casillas que ocupa un barrio: { x0, y0, x1, y1 }. */
export function boundsOf(id) {
  const [bx, by] = id.split('_').map(Number);
  return { x0: EDGES[bx], y0: EDGES[by], x1: EDGES[bx + 1], y1: EDGES[by + 1] };
}

/** Estado que toca a una nota: para mejorar hace falta pasar el límite con holgura (si no, bailaría). */
export function stateFor(score, previous = 'stable', days = 0) {
  let next = ORDER.find((s, i) => i === ORDER.length - 1 || score < STATES[ORDER[i + 1]].from);
  const was = ORDER.indexOf(previous);
  while (ORDER.indexOf(next) > was && score < STATES[next].from + 3) next = ORDER[ORDER.indexOf(next) - 1];
  if (next === 'abandoned' && previous !== 'abandoned' && !(previous === 'marginal' && days >= DISTRICT.ABANDON_DAYS)) next = 'marginal';
  return next;
}

export class DistrictSystem {
  constructor(sim) {
    this.sim = sim;
    this.map = new Map(); // id → barrio con viviendas
    this.needs = {}; // demandId → los vecinos ya lo piden
  }

  /** Barrios con viviendas, del peor al mejor. */
  get list() {
    return [...this.map.values()].sort((a, b) => a.score - b.score);
  }

  at(gx, gy) {
    return this.map.get(districtId(gx, gy)) || null;
  }

  // ---------- consecuencias que consultan los demás sistemas ----------

  salesFactor(gx, gy) {
    const d = this.at(gx, gy);
    return d ? STATES[d.state].sales * (d.combos.includes('market') ? 1.08 : 1) : 1;
  }

  rentFactor(gx, gy) {
    const d = this.at(gx, gy);
    return d ? STATES[d.state].rent * (d.combos.includes('grey') ? 0.9 : 1) : 1;
  }

  growthFactor(gx, gy) {
    const d = this.at(gx, gy);
    return d ? STATES[d.state].growth * (d.combos.includes('family') ? 1.15 : 1) : 1;
  }

  moodAt(gx, gy) {
    const d = this.at(gx, gy);
    return d ? STATES[d.state].mood + (d.combos.includes('grey') ? -6 : 0) : 0;
  }

  studyFactor(gx, gy) {
    const d = this.at(gx, gy);
    if (!d) return 1;
    return (isClosed(d.state) ? 0.5 : 1) * (d.combos.includes('family') ? 1.4 : 1);
  }

  /** Vecinos de una vivienda (el mapa no los guarda: al cargar se miran en el censo). */
  _folk(gx, gy) {
    const home = this.sim.citizens.residentialBuildings.get(`bldg_${gx}_${gy}`);
    return home ? home.residents : [];
  }

  /** Plazas que ofrece una vivienda: en un barrio marginal solo cuentan las que ya están ocupadas. */
  room(gx, gy, cap) {
    const d = this.at(gx, gy);
    return d && isClosed(d.state) ? Math.min(cap, this._folk(gx, gy).length) : cap;
  }

  /** Cuánto atrae una vivienda a quien llega: 2 próspero, 1 normal, 0 no se muda nadie. */
  appeal(gx, gy) {
    const d = this.at(gx, gy);
    if (!d) return 1;
    return isClosed(d.state) ? 0 : d.state === 'prosper' ? 2 : 1;
  }

  /** Parte de los vecinos que vive en barrios de cada estado. */
  shares() {
    const out = { prosper: 0, stable: 0, decline: 0, marginal: 0, abandoned: 0 };
    let total = 0;
    for (const d of this.map.values()) { out[d.state] += d.residents; total += d.residents; }
    if (total) for (const k of Object.keys(out)) out[k] /= total;
    return out;
  }

  /** Puntos de felicidad de la ciudad por cómo están sus barrios. */
  happiness() {
    const s = this.shares();
    return s.prosper * 3 - s.decline * 3 - s.marginal * 10 - s.abandoned * 12;
  }

  /** Puntos de seguridad que restan los barrios sin control. */
  insecurity() {
    const s = this.shares();
    return (s.marginal + s.abandoned) * 30 + s.decline * 6;
  }

  // ---------- el día ----------

  /** Reúne lo que hay en cada barrio. */
  _survey() {
    const { grid } = this.sim;
    const found = new Map();
    const dirty = [];
    const of = (gx, gy) => {
      const id = districtId(gx, gy);
      if (!found.has(id)) found.set(id, { id, homes: [], shops: [], buildings: 0, worn: 0, places: 0, residents: 0 });
      return found.get(id);
    };
    for (let gy = 0; gy < grid.size; gy++) {
      for (let gx = 0; gx < grid.size; gx++) {
        const tile = grid.tiles[gy][gx];
        const b = tile.building;
        if (!b || !b.isRoot || b.id === 'road' || b.construction) continue;
        const def = CONFIG.BUILDINGS[b.id];
        if (!def) continue;
        const ld = levelDataOf(b, def, b.level || 1);
        const cx = gx + ((b.w || b.size || def.size || 1) - 1) / 2;
        const cy = gy + ((b.h || b.size || def.size || 1) - 1) / 2;
        const d = of(gx, gy);
        const idle = b.suspended || b.closed || b.ruined;
        d.buildings++;
        if ((b.wear || 0) >= 60 || tile.damage >= 40 || b.closed || b.ruined) d.worn++;
        if ((ld.pollution || 0) >= DISTRICT.DIRTY && def.category !== 'residential' && !idle) dirty.push({ cx, cy });
        if (def.category === 'residential') {
          const folk = this._folk(gx, gy);
          const n = folk.length;
          d.homes.push({ b, def, gx, gy, cx, cy, n, folk });
          d.residents += n;
          if (!b.closed && !b.ruined) d.places += ld.capacity || def.capacity || 0;
        } else if ((serviceOf(b.id) || {}).demandId === 'commerce') d.shops.push({ b, def, gx, gy });
      }
    }
    for (const d of found.values()) {
      for (const h of d.homes) h.smoky = dirty.some((q) => Math.max(Math.abs(q.cx - h.cx), Math.abs(q.cy - h.cy)) <= DISTRICT.NEAR);
    }
    return found;
  }

  /** Nota que merece un barrio y por qué. */
  _judge(q, before) {
    const { sim } = this;
    const people = sim.citizens.citizens;
    const weigh = (h) => Math.max(1, h.n); // una casa vacía también cuenta
    const total = q.homes.reduce((s, h) => s + weigh(h), 0) || 1;
    const access = {};
    const reasons = [];
    let target = 52;
    let lacking = false;
    for (const s of sim.demands.status) {
      let a = 0;
      for (const h of q.homes) a += ((sim.demands.homeAccess.get(`${h.gx},${h.gy}`) || {})[s.id] || 0) * weigh(h);
      a = access[s.id] = a / total;
      const w = WEIGHT[s.id];
      const required = this.needs[s.id];
      const pts = required ? a * w * 0.6 - (1 - a) * w : a * w * 0.3;
      target += pts;
      if (required && a < 0.5) lacking = true;
      if (required && a < 0.8) {
        const far = s.providers > 0;
        reasons.push({ icon: s.icon, label: !far ? `No hay ${s.name.toLowerCase().replace(' y ', ' ni ')}` : a < 0.5 ? `Falta ${s.name.toLowerCase()} cerca` : `${s.name}: no da abasto`, value: pts, build: REMEDY[s.id] });
      } else if (a >= 0.8) reasons.push({ icon: s.icon, label: s.name, value: pts });
    }

    let idle = 0;
    let folk = 0;
    for (const h of q.homes) for (const id of h.folk) { const c = people.get(id); if (c) { folk++; if (!c.currentJob) idle++; } }
    if (folk) {
      const share = idle / folk;
      const pts = clamp(8 - share * 45, -22, 8);
      target += pts;
      reasons.push({ icon: '💼', label: share > 0.18 ? `${Math.round(share * 100)} % de sus vecinos sin empleo` : 'Empleo', value: pts, ...(share > 0.18 ? { jobs: true } : {}) });
    }
    if (q.worn) {
      const pts = -Math.min(15, (q.worn / q.buildings) * 30);
      target += pts;
      reasons.push({ icon: '🔧', label: `${q.worn} edificios deteriorados`, value: pts, upkeep: true });
    }

    const smoky = q.homes.reduce((s, h) => s + (h.smoky ? weigh(h) : 0), 0) / total;
    const big = q.places >= (before.big ? DISTRICT.STILL_BIG : DISTRICT.BIG);
    const open = q.shops.filter((s) => !s.b.shut && !s.b.closed && !s.b.suspended).length;
    const combos = [];
    if (access.education >= 0.8 && access.leisure >= 0.8) combos.push('family');
    if (open >= 3 && access.security >= 0.8) combos.push('market');
    if (smoky >= 0.4 && !(access.leisure >= 0.5)) combos.push('grey');
    if (big && this.needs.security && this.needs.education && access.security < 0.35 && access.education < 0.35) combos.push('slum');
    for (const id of combos) {
      const c = COMBOS[id];
      target += c.points;
      reasons.push({ icon: c.icon, label: c.good ? `Barrio ${c.name.toLowerCase()}` : c.needs, value: c.points, build: c.build });
    }
    if (smoky >= 0.4 && !combos.includes('grey')) {
      target -= 4;
      reasons.push({ icon: '🏭', label: 'Fábrica cerca', value: -4 });
    }
    if (lacking) target = Math.min(target, DISTRICT.LACKING);
    if (!big) target = Math.max(target, DISTRICT.SMALL_MIN);
    reasons.sort((a, b) => a.value - b.value);
    for (const r of reasons) r.value = Math.round(r.value);
    return { target: Math.round(clamp(target, 0, 100)), access, reasons, combos, big };
  }

  /** Juzga cada barrio con el reparto de servicios y empleos de hoy: la nota se moverá mañana. */
  assess(day) {
    // Lo que los vecinos ya pedían lo siguen pidiendo aunque se vayan algunos: si no, un barrio que se vacía
    // mejoraría solo. Se olvida cuando la ciudad se queda tan pequeña que ya no podría construirlo.
    for (const s of this.sim.demands.status) {
      if (s.required) this.needs[s.id] = true;
      else if (this.sim.population < s.threshold * 0.6) delete this.needs[s.id];
    }
    const survey = this._survey();
    for (const id of [...this.map.keys()]) if (!survey.has(id) || !survey.get(id).homes.length) this.map.delete(id);
    for (const q of survey.values()) {
      if (!q.homes.length) continue;
      const [bx, by] = q.id.split('_').map(Number);
      let d = this.map.get(q.id);
      if (!d) this.map.set(q.id, (d = { id: q.id, name: NAMES[by][bx], score: DISTRICT.START, state: 'stable', since: day, trend: 0, thefts: 0 }));
      Object.assign(d, this._judge(q, d), { homes: q.homes.length, shops: q.shops.length, residents: q.residents, places: q.places });
    }
  }

  /** Empieza un día en los barrios: se mueve la nota y se viven sus consecuencias. Devuelve los avisos. */
  update(day) {
    const events = [];
    const survey = this._survey();
    const live = [];
    for (const d of this.map.values()) {
      const q = survey.get(d.id);
      if (!q || !q.homes.length) continue;
      // unas casas nuevas aún sin vecinos no decaen; las que se vaciaron por abandono, sí siguen igual
      const down = q.residents || isClosed(d.state) ? DISTRICT.DOWN : 0;
      const step = clamp(d.target - d.score, -down, DISTRICT.UP);
      d.score = Math.round((d.score + step) * 10) / 10;
      d.trend = Math.abs(step) < 0.1 ? 0 : Math.sign(step);
      const next = stateFor(d.score, d.state, day - d.since);
      if (next !== d.state) {
        const better = ORDER.indexOf(next) > ORDER.indexOf(d.state);
        d.state = next;
        d.since = day;
        d.thefts = 0;
        events.push({ type: 'district', text: this._news(d, better), alert: !better && isClosed(next) });
      }
      live.push([d, q]);
    }
    for (const [d, q] of live) this._live(d, q, day);
    return events;
  }

  _news(d, better) {
    const s = STATES[d.state];
    if (better && d.state === 'marginal') return `${s.icon} ${d.name} deja de estar abandonado, pero sigue siendo marginal.`;
    if (better) return `${s.icon} ${d.name} mejora: ahora es un barrio ${s.name.toLowerCase()}.`;
    const why = d.reasons.find((r) => r.value < 0);
    const word = d.state === 'decline' ? 'entra en declive' : d.state === 'marginal' ? 'se ha vuelto marginal' : d.state === 'abandoned' ? 'queda abandonado' : 'deja de ser próspero';
    return `${s.icon} ${d.name} ${word}${why ? `. Lo que más pesa: ${why.label.charAt(0).toLowerCase()}${why.label.slice(1)}` : ''}.`;
  }

  /** Lo que pasa hoy en un barrio según su estado. */
  _live(d, q, day) {
    const { sim } = this;
    const closed = isClosed(d.state);
    if (closed || d.state === 'decline') this._rob(d, q, day);
    if (closed) {
      const care = 0.8 * sim.region.priceIndex * d.residents;
      sim.economy.ledger.transfer('state', 'external', care, 'Ayudas a barrios en apuros');
      const lasted = day - d.since;
      if (d.state === 'marginal') {
        if (lasted > 0 && lasted % 4 === 0) this._leave(q, 1 + Math.floor(d.residents * 0.04));
        if (lasted > 0 && lasted % 12 === 0) this._shutShop(q, Math.ceil(q.shops.length / 2));
      } else {
        if (day % 2 === 0) this._leave(q, 1 + Math.floor(d.residents * 0.08));
        if (day % 4 === 0) this._shutShop(q, q.shops.length);
        for (const h of q.homes) if (!h.b.boarded && !h.folk.length) h.b.boarded = h.b.evicted = true;
      }
    } else this._reopen(q);
  }

  /** Robos: la Empresa repone lo robado y a veces le toca a un vecino. */
  _rob(d, q, day) {
    const bad = isClosed(d.state);
    if (d.combos.includes('market') || chance(day, d.id, 1) >= (bad ? 0.3 : 0.07)) return;
    const { ledger } = this.sim.economy;
    const price = this.sim.region.priceIndex;
    d.thefts++;
    ledger.transfer('corporate', 'external', (20 + 8 * q.shops.length + d.residents * 0.6) * price * (bad ? 1 : 0.5), 'Robos en los barrios');
    const ids = q.homes.flatMap((h) => h.folk);
    const victim = this.sim.citizens.citizens.get(ids[Math.floor(chance(day, d.id, 2) * ids.length)]);
    // ya queda apuntado: el recuento de ahorros del día no debe tomarlo además por dinero de un emigrante
    if (victim) ledger.householdsTotal -= ledger.transfer(victim, 'external', Math.min(40, victim.savings * 0.2), 'Robos en los barrios');
  }

  /** Se marchan `n` vecinos, primero los más descontentos: a otro barrio si hay sitio y, si no, de la ciudad. */
  _leave(q, n) {
    const { citizens: m } = this.sim;
    const folk = q.homes.flatMap((h) => h.folk).map((id) => m.citizens.get(id)).filter(Boolean)
      .sort((a, b) => a.happiness - b.happiness || a.id - b.id).slice(0, n);
    for (const c of folk) {
      const old = m.residentialBuildings.get(c.homeBuildingId);
      if (old) { const i = old.residents.indexOf(c.id); if (i >= 0) old.residents.splice(i, 1); }
      const home = m._findAvailableHome();
      if (home) {
        c.homeBuildingId = home.id;
        home.residents.push(c.id);
      } else {
        m.citizens.delete(c.id);
        this.sim.population = Math.max(0, this.sim.population - 1);
      }
    }
  }

  /** Cierra un negocio más por la inseguridad, hasta `max`; nunca el último de la ciudad. */
  _shutShop(q, max) {
    const closed = q.shops.filter((s) => s.b.shuttered).length;
    const next = q.shops.find((s) => !s.b.shut && !s.b.closed);
    if (!next || closed >= max) return;
    const { grid } = this.sim;
    const open = Object.keys(SERVICE_DEMANDS.commerce.buildings)
      .reduce((n, id) => n + grid.rootsOf(id).filter((r) => { const b = grid.getTile(r.gx, r.gy).building; return !b.shut && !b.closed && !b.construction; }).length, 0);
    if (open > 1) next.b.shuttered = next.b.shut = true;
  }

  /** El barrio se recupera: cada día se vuelve a abrir un edificio, si su dueño puede pagarlo. */
  _reopen(q) {
    const { sim } = this;
    const { grid, economy } = sim;
    const one = [...q.shops.filter((s) => s.b.shuttered), ...q.homes.filter((h) => h.b.boarded)][0];
    if (!one) return;
    const owner = sim.getFundingType(one.def) === 'public' ? 'state' : 'corporate';
    const cost = one.def.cost * DISTRICT.REOPEN * sim.region.priceIndex;
    if (economy.ledger.balanceOf(owner) < cost) return;
    economy.ledger.transfer(owner, 'external', cost, 'Rehabilitación de barrios');
    delete one.b.shuttered;
    delete one.b.boarded;
    sim.repairs.settle(one.b, grid.getTile(one.gx, one.gy).damage || 0); // si además está dañado, espera al arreglo
  }

  /** Aviso del consejero sobre el peor barrio, si alguno va mal. */
  advice() {
    const d = this.list.find((x) => x.state !== 'prosper' && x.state !== 'stable') || this.list.find((x) => x.trend < 0 && x.target < STATES.stable.from);
    if (!d) return null;
    const why = d.reasons.find((r) => r.value < 0);
    return { district: d, why };
  }

  serialize() {
    return { needs: this.needs, list: [...this.map.values()].map((d) => ({ ...d, access: undefined })) };
  }

  deserialize(data) {
    this.needs = (data && data.needs) || {};
    this.map = new Map(((data && data.list) || []).map((d) => [d.id, { ...d, access: {}, reasons: d.reasons || [], combos: d.combos || [] }]));
  }
}
