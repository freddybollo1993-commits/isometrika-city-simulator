/**
 * RESTOS: lo que deja una criatura vencida.
 * Se quedan en el mapa hasta que el alcalde decide: estudiarlos (ciencia), venderlos (dinero para el Estado)
 * o exponerlos (felicidad durante un tiempo). Si nadie decide, se estropean.
 */

export const REMAINS = {
  KEEP: 20, // días hasta que se estropean
  WARN: 4,
  RP: 8, // puntos de ciencia por muestra
  PRICE: 160, // $ por muestra, a precios del día 1
  JOY: 0.5, // felicidad por muestra...
  MAX_JOY: 6, // ...con este tope sumando todas las exposiciones
  SHOW: 40, // días que dura una exposición
};

/** ¿Son los restos de una nave derribada? (aliens.js) */
export const isShip = (r) => String(r.kind).startsWith('ufo_');

export class RemainsSystem {
  constructor(sim) {
    this.sim = sim;
    this.reset();
  }

  reset() {
    this.list = []; // { id, kind, name, title, icon, x, y, units, size, day }
    this.shows = []; // { name, icon, joy, until }
    this.nextId = 1;
  }

  find(id) {
    return this.list.find((r) => r.id === id) || null;
  }

  /** «Restos de Mutante alfa» o, si no son de una criatura, su propio título. */
  titleOf(r) {
    return r.title || `Restos de ${r.name}`;
  }

  leave({ kind, name, title, icon, x, y, units, size }) {
    const r = { id: this.nextId++, kind, name, title, icon, x, y, size, units: Math.max(1, Math.round(units)), day: this.sim.day };
    this.list.push(r);
    return r;
  }

  /** Lo que daría cada destino. */
  offers(r) {
    const price = (this.sim.region && this.sim.region.priceIndex) || 1;
    return {
      study: r.units * REMAINS.RP,
      sell: Math.round(r.units * REMAINS.PRICE * price),
      show: Math.max(1, Math.round(Math.min(REMAINS.MAX_JOY - this.happiness(), r.units * REMAINS.JOY))),
    };
  }

  daysLeft(r) {
    return Math.max(0, r.day + REMAINS.KEEP - this.sim.day);
  }

  use(id, how) {
    const r = this.find(id);
    if (!r) return { ok: false, reason: 'Esos restos ya no están' };
    const gain = this.offers(r)[how];
    if (gain === undefined) return { ok: false, reason: 'Destino desconocido' };
    if (how === 'show' && this.happiness() >= REMAINS.MAX_JOY) return { ok: false, reason: 'Ya hay exposiciones de sobra: espera a que termine una' };
    if (how === 'study') {
      this.sim.research.addPoints(gain);
      if (isShip(r)) this.sim.aliens.studied++; // se apunta mejor a la siguiente
    }
    if (how === 'sell') this.sim.economy.ledger.transfer('external', 'state', gain, isShip(r) ? 'Venta de tecnología extraterrestre' : r.title ? 'Venta de restos del temporal' : 'Venta de restos de criaturas');
    if (how === 'show') this.shows.push({ name: r.name, icon: r.icon, joy: gain, until: this.sim.day + REMAINS.SHOW });
    this.list = this.list.filter((x) => x !== r);
    return { ok: true, how, gain };
  }

  /** Felicidad que suman las exposiciones abiertas. */
  happiness() {
    return Math.min(REMAINS.MAX_JOY, this.shows.reduce((s, q) => s + q.joy, 0));
  }

  update(day) {
    const events = [];
    this.shows = this.shows.filter((s) => s.until > day);
    for (const r of [...this.list]) {
      const left = this.daysLeft(r);
      if (left === REMAINS.WARN) events.push({ type: 'threat', text: `${r.title ? r.icon : '🦴'} ${this.titleOf(r)}: se estropean en ${left} días. Decide qué hacer con ellos.` });
      if (left > 0) continue;
      this.list = this.list.filter((x) => x !== r);
      events.push({ type: 'threat', text: `${r.title ? r.icon : '🦴'} ${this.titleOf(r)}: se han estropeado.` });
    }
    return events;
  }

  serialize() {
    return JSON.parse(JSON.stringify({ list: this.list, shows: this.shows, nextId: this.nextId }));
  }

  deserialize(data) {
    this.reset();
    if (!data) return;
    this.list = Array.isArray(data.list) ? data.list : [];
    this.shows = Array.isArray(data.shows) ? data.shows : [];
    this.nextId = data.nextId || 1;
  }
}
