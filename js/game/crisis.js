/**
 * LA GRAN CRISIS: CALENDARIO, PREPARATIVOS, CRIATURA Y BALANCE
 * Fases: en calma → indicios → activa → balance. Sin código de pantalla.
 * Si la región tiene que echarla al mar, tras el balance vuelve a haber indicios: regresa antes y más dura.
 * El tamaño y el punto de salida se sortean una sola vez (al primer indicio) y se guardan.
 * Todo lo que cuesta dinero lo paga el Estado y pasa por el libro contable.
 */

import { CRISIS } from './crisis-config.js';
import { CONFIG } from './config.js';
import { dispatch, span } from './dispatch.js';

const keyOf = (gx, gy) => `${gx},${gy}`;
const clone = (v) => (v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)));

export class CrisisSystem {
  constructor(sim) {
    this.sim = sim;
    this.enabled = true;
    this.reset();
  }

  reset() {
    this.phase = 'calm'; // 'calm' | 'signs' | 'active' | 'balance'
    this.stage = 0; // avisos ya dados
    this.offset = null; // días que se retrasa el calendario (partidas empezadas sin crisis)
    this.size = 0; // 1..3
    this.point = null; // { gx, gy } en la playa
    this.activeSince = null;
    this.prep = { wall: 0, station: 0, training: 0 };
    this.creature = null; // { x, y, arrived }
    this.response = null; // { id, start, days, sent, eta, from }: `eta` es cuándo llega el equipo
    this.escapes = 0; // veces que ha vuelto al mar sin ser vencida
    this.form = 1; // 1 joven, 2 adulta, 3 alfa
    this.evolved = false; // ya ha cambiado de forma en esta salida
    this.returnDay = null; // día en que vuelve a salir
    this._resetStats();
    this.result = null; // balance final
    this.attention = false; // la interfaz debe abrir el panel
  }

  _resetStats() {
    this.stats = { prepSpent: 0, responseSpent: 0, lostIncome: 0, baseIncome: 0, hit: {}, shielded: {}, prevented: 0 };
  }

  /** Daño de más por las veces que ha escapado. */
  get rage() {
    return Math.min(CRISIS.maxRage, this.escapes * CRISIS.rage);
  }

  get canEvolve() {
    return !this.sim.difficulty || this.sim.difficulty.mutations !== false;
  }

  /** Tamaño y forma en palabras: «mediana», «enorme y alfa». */
  get sizeText() {
    return `${CRISIS.sizes[this.size] || ''}${this.form > 1 ? ` y ${CRISIS.forms[this.form]}` : ''}`;
  }

  /** ¿Está ya el equipo en su sitio? (las partidas anteriores no guardaban la hora de llegada) */
  get deployed() {
    return !!this.response && (this.response.eta === undefined || this.sim.now >= this.response.eta);
  }

  /** Días que faltan para que llegue el equipo. */
  get eta() {
    return this.response && !this.deployed ? this.response.eta - this.sim.now : 0;
  }

  get isActive() {
    return this.phase === 'active';
  }

  get grid() {
    return this.sim.grid;
  }

  // ---------------------------------------------------------------------------
  // Calendario
  // ---------------------------------------------------------------------------

  /** Día de la partida en que toca un momento del calendario. */
  dayOf(configDay) {
    return configDay + (this.offset || 0);
  }

  /** Avisos de esta salida, con su día. En un regreso faltan los dos primeros: ya se la conoce. */
  get stages() {
    if (!this.escapes) return CRISIS.stages.map((s) => ({ ...s, day: this.dayOf(s.day) }));
    return [null, null, ...CRISIS.comeback.stages.map((s) => ({ ...s, day: this.returnDay - s.before }))];
  }

  get emergeDay() {
    return this.escapes ? this.returnDay : this.dayOf(CRISIS.emerge.day);
  }

  /** Siguiente momento del calendario: { id, day, title } o null si la crisis ya terminó. */
  next() {
    if (this.phase === 'balance' && this.returnDay === null) return null;
    if (this.phase === 'active') {
      const day = this.response ? this.response.start + this.response.days : this.activeSince + CRISIS.activeDays;
      return { id: 'over', day, title: 'Fin de la crisis' };
    }
    const stage = this.stages[this.stage];
    if (stage) return { id: stage.id, day: stage.day, title: stage.title };
    return { id: 'emerge', day: this.emergeDay, title: (this.escapes ? CRISIS.comeback : CRISIS).emerge.title };
  }

  /** ¿Se sabe ya por dónde saldrá? ¿Y lo grande que es? */
  get knowsPoint() {
    return !!this.point && (this.prep.station > 0 || this.stage >= 2);
  }

  get knowsSize() {
    return !!this.point && (this.prep.station > 0 || this.stage >= 3);
  }

  /** Avanza un día. Devuelve los avisos para la interfaz. */
  update(day) {
    if (!this.enabled || (this.phase === 'balance' && this.returnDay === null)) return [];
    // Una ciudad que ya pasó la fecha del primer indicio recibe el calendario desde hoy, con todos sus plazos
    if (this.offset === null) this.offset = Math.max(0, day - CRISIS.stages[0].day);
    if (this.phase === 'active') return this._activeDay(day);

    const next = this.next();
    if (day < next.day) return [];
    if (next.id === 'emerge') return this._emerge(day);

    const stage = this.stages[this.stage];
    if (this.phase !== 'signs') {
      this._draw();
      this.attention = true;
      if (this.escapes) { // otra vez en marcha: los diques de la otra playa ya no sirven
        this._resetStats();
        this.prep.wall = 0;
      }
    }
    this.phase = 'signs';
    this.stage++;
    if (stage.id === 'alert') this._siren();
    return [this._event(stage)];
  }

  _event(entry) {
    const text = entry.text.replace('{size}', this.sizeText);
    return { type: 'crisis', text: `${entry.icon} ${entry.title}: ${text}` };
  }

  _siren() {
    if (this.sim.audio && this.sim.audio.playSiren) this.sim.audio.playSiren();
  }

  /** Sortea el tamaño (una sola vez) y el tramo de playa por el que saldrá. */
  _draw() {
    const g = this.grid;
    const roll = Math.random();
    if (!this.escapes) this.size = roll < 0.3 ? 1 : roll < 0.8 ? 2 : 3;
    // Dentro del terreno de partida, sin pegarse a sus esquinas
    const margin = 6;
    const gx = g.unlockedMin + margin + Math.floor(Math.random() * (g.unlockedSize - margin * 2));
    this.point = { gx, gy: g.shoreRow(gx) - 1 };
  }

  // ---------------------------------------------------------------------------
  // Preparativos
  // ---------------------------------------------------------------------------

  _priceMult() {
    const price = (this.sim.region && this.sim.region.priceIndex) || 1;
    const difficulty = (this.sim.difficulty && this.sim.difficulty.upkeep) || 1;
    return price * difficulty;
  }

  prepCost(id) {
    return Math.round(CRISIS.preparations[id].cost * this._priceMult());
  }

  prepare(id) {
    const def = CRISIS.preparations[id];
    if (!def) return { ok: false, reason: 'Preparativo desconocido' };
    if (this.phase !== 'signs') return { ok: false, reason: 'Ya no es momento de prepararse' };
    if (this.prep[id] >= def.max) return { ok: false, reason: 'Ya está al máximo' };
    const cost = this.prepCost(id);
    const paid = this.sim.economy.ledger.transfer('state', 'external', cost, `Crisis: ${def.name.toLowerCase()}`, { requireFunds: true });
    if (!paid) return { ok: false, reason: `Faltan fondos del Estado: cuesta $${cost.toLocaleString()}` };
    this.prep[id]++;
    this.stats.prepSpent += paid;
    return { ok: true, cost };
  }

  // ---------------------------------------------------------------------------
  // La criatura y las respuestas
  // ---------------------------------------------------------------------------

  _emerge(day) {
    this.phase = 'active';
    this.activeSince = day;
    this.creature = { x: this.point.gx + 0.5, y: this.point.gy + 0.5, arrived: false };
    this.stats.baseIncome = this.sim.lastIncome || 0;
    this.attention = true;
    if (this.response) this.response.start = day; // desplegado de antemano
    this.evolved = false;
    this._siren();
    return [this._event((this.escapes ? CRISIS.comeback : CRISIS).emerge)];
  }

  responseCost(id) {
    const def = CRISIS.responses[id];
    const discount = this.prep.training ? 1 - CRISIS.preparations.training.discount : 1;
    return Math.round(def.cost * discount * this._priceMult());
  }

  responseDaily(id) {
    const discount = this.prep.training ? 1 - CRISIS.preparations.training.discount : 1;
    return Math.round(CRISIS.responses[id].daily * discount * this._priceMult());
  }

  responseDays(id) {
    const def = CRISIS.responses[id];
    const time = this.prep.training ? def.trainedDays : def.days;
    return id === 'quarantine' && this.form === 3 ? Math.round(time * CRISIS.alphaQuarantine) : time;
  }

  /** ¿Se puede mandar ya un equipo? Desde la alerta final, aunque la criatura no haya salido. */
  get canRespond() {
    return this.phase === 'active' || (this.phase === 'signs' && this.stage >= this.stages.length);
  }

  /** De dónde saldría el equipo y cuánto tardaría: { from, days, place }. */
  travel(id) {
    const at = this.creature || (this.point ? { x: this.point.gx + 0.5, y: this.point.gy + 0.5 } : { x: 0, y: 0 });
    return dispatch(this.sim, id, at);
  }

  /** Avisa cuando el equipo en camino llega a su sitio. */
  arrivals() {
    const r = this.response;
    if (!r || r.eta === undefined || r.told || !this.deployed) return [];
    r.told = true;
    const def = CRISIS.responses[r.id];
    this.sim.threats._refreshFlags(); // la cuarentena cierra edificios al llegar
    return [{ type: 'crisis', text: `${def.icon} ${def.name}: el equipo ya está en su sitio.` }];
  }

  /**
   * Elige (o cambia, pagando la nueva) la respuesta a la criatura. Si el Tesoro no llega, la región adelanta
   * lo que falta: una ciudad sin dinero también puede defenderse.
   */
  respond(id) {
    const def = CRISIS.responses[id];
    if (!def) return { ok: false, reason: 'Respuesta desconocida' };
    if (!this.canRespond) return { ok: false, reason: 'La criatura no está en la ciudad' };
    if (this.response && this.response.id === id) return { ok: false, reason: 'Ese plan ya está en marcha' };
    const cost = this.responseCost(id);
    const { advance } = this.sim.economy.emergencyQuote(cost);
    const paid = this.sim.economy.payEmergency(cost, `Crisis: ${def.name.toLowerCase()}`);
    if (!paid) return { ok: false, reason: `Cuesta $${cost.toLocaleString()} y la región ya no adelanta más dinero` };
    this.stats.responseSpent += paid;
    const trip = this.travel(id);
    this.response = { id, start: this.sim.day, days: this.responseDays(id), sent: this.sim.now, eta: this.sim.now + trip.days, from: trip.from };
    this.sim.threats._refreshFlags(); // si había una cuarentena, se levanta
    return { ok: true, cost, advance: Math.max(0, advance), trip };
  }

  /** Fuerza que le queda a la criatura, en %: baja cada día que el plan está en marcha. */
  get strength() {
    if (!this.response) return 100;
    return Math.round(100 * Math.max(0, Math.min(1, 1 - (this.sim.day - this.response.start) / this.response.days)));
  }

  /** El edificio más cercano que sigue en pie: cuando lo derrumba, pasa al siguiente. */
  _nearestBuilding() {
    const g = this.grid;
    const c = this.creature || { x: this.point.gx + 0.5, y: this.point.gy + 0.5 };
    let best = null;
    let bestD = Infinity;
    for (let gy = 0; gy < g.size; gy++) {
      for (let gx = 0; gx < g.size; gx++) {
        const tile = g.tiles[gy][gx];
        const b = tile.building;
        if (!b || !b.isRoot || b.id === 'road' || (tile.damage || 0) >= 100) continue;
        const d = Math.abs(gx + 0.5 - c.x) + Math.abs(gy + 0.5 - c.y);
        if (d < bestD) {
          bestD = d;
          best = { gx, gy };
        }
      }
    }
    return best;
  }

  _move(speed) {
    const c = this.creature;
    const target = this._nearestBuilding();
    if (!target) {
      c.arrived = true; // no queda nada en pie: el plan sigue su curso donde esté
      return;
    }
    const dx = target.gx + 0.5 - c.x;
    const dy = target.gy + 0.5 - c.y;
    const d = Math.hypot(dx, dy);
    const reach = CRISIS.creature.reach[this.size];
    if (d <= reach) c.arrived = true;
    // Aunque ya haya un plan en marcha, llega a la ciudad: es allí donde se le hace frente
    if (d < 0.5 || (c.arrived && speed <= 0)) return;
    const step = Math.min(1, (c.arrived ? speed : CRISIS.creature.approachSpeed) / d);
    c.x += dx * step;
    c.y += dy * step;
    if (d * (1 - step) <= reach) c.arrived = true;
  }

  /** Raíces de los edificios (sin carreteras) a `radius` casillas de la criatura. */
  _rootsNear(radius, into = new Map()) {
    const g = this.grid;
    const cx = Math.floor(this.creature.x);
    const cy = Math.floor(this.creature.y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > radius) continue;
        const tile = g.getTile(cx + dx, cy + dy);
        if (!tile || !tile.building || tile.building.id === 'road') continue;
        const rx = tile.building.isChild ? tile.building.rootGx : cx + dx;
        const ry = tile.building.isChild ? tile.building.rootGy : cy + dy;
        into.set(keyOf(rx, ry), { gx: rx, gy: ry });
      }
    }
    return into;
  }

  /** Parte del daño que detienen los diques en un edificio. */
  _wallShield(gx, gy) {
    const wall = CRISIS.preparations.wall;
    if (!this.prep.wall || Math.abs(gx - this.point.gx) + Math.abs(gy - this.point.gy) > wall.radius + this.size * 4) return 0;
    return this.prep.wall * wall.reduction;
  }

  /** Daño de hoy, antes de los diques, según la respuesta en marcha. */
  dailyDamage() {
    const difficulty = (this.sim.difficulty && this.sim.difficulty.disasters) || 1;
    const response = this.deployed ? CRISIS.responses[this.response.id].damage : 1;
    return CRISIS.creature.damage[this.size] * difficulty * response * (1 + this.rage);
  }

  _damage() {
    const base = this.dailyDamage();
    const stats = this.stats;
    const target = this._nearestBuilding();
    const focus = target && keyOf(target.gx, target.gy);
    const fallen = [];
    for (const [key, { gx, gy }] of this._rootsNear(CRISIS.creature.reach[this.size])) {
      const shield = this._wallShield(gx, gy);
      const before = this.grid.getTile(gx, gy).damage || 0;
      this.grid.damageTile(gx, gy, Math.round(base * (key === focus ? CRISIS.creature.focus : 1) * (1 - shield)));
      const after = this.grid.getTile(gx, gy).damage || 0;
      stats.hit[key] = Math.max(stats.hit[key] || 0, after);
      if (before < 100 && after >= 100) fallen.push(this.grid.getTile(gx, gy).building.id);
      if (shield > 0 && before < 100) {
        stats.prevented += Math.round(base * shield);
        stats.shielded[key] = 1;
      }
    }
    return fallen;
  }

  /** Parte del día: lo que ha caído y cómo va el plan. */
  _report(day, fallen, plan = true) {
    const out = [];
    if (fallen.length) {
      const total = Object.values(this.stats.hit).filter((d) => d >= 100).length;
      const def = CONFIG.BUILDINGS[fallen[0]];
      const what = fallen.length > 1 ? `${fallen.length} edificios` : (def && def.name) || 'un edificio';
      out.push({ type: 'crisis', text: `🏚️ La criatura ha derrumbado ${what} (${total} en total).` });
    }
    if (plan && this.response) {
      const def = CRISIS.responses[this.response.id];
      out.push({ type: 'crisis', text: `${def.icon} ${def.name}, día ${day - this.response.start} de ${this.response.days}: a la criatura le queda un ${this.strength} % de fuerza.` });
    }
    return out;
  }

  /** Demasiado tiempo suelta y con la ciudad a sus pies: sube una forma (una vez por salida). */
  _evolve(day) {
    const E = CRISIS.evolve;
    const ruins = Object.values(this.stats.hit).filter((d) => d >= 100).length;
    if (this.evolved || !this.canEvolve || this.form >= 3 || day - this.activeSince < E.days || ruins < E.ruins) return [];
    this.evolved = true;
    this._grow();
    return [{ type: 'crisis', text: `🧬 ¡La criatura ha evolucionado! Ahora es ${this.sizeText}.` }];
  }

  _grow() {
    if (this.form < 3) this.form++;
    this.size = Math.min(3, this.size + 1);
  }

  _activeDay(day) {
    const response = this.response && CRISIS.responses[this.response.id];
    const here = this.deployed;
    const events = this.arrivals();
    // Ingresos que se dejan de ganar respecto al día en que salió la criatura
    this.stats.lostIncome += Math.max(0, this.stats.baseIncome - (this.sim.lastIncome || 0));
    this._move(CRISIS.creature.speed * (here ? response.speed : 1));
    // El plan empieza a contar cuando están los dos: el equipo en su sitio y la criatura en la ciudad
    const waiting = !!response && !(here && this.creature.arrived);
    if (waiting) this.response.start = day;
    const fallen = this._damage();
    if (waiting) {
      events.push(...this._report(day, fallen, false));
      events.push({ type: 'crisis', text: here ? `${response.icon} El equipo está desplegado y espera a la criatura.` : `${response.icon} El equipo viene de camino: llega en ${span(this.eta)}.` });
    } else events.push(...this._report(day, fallen));
    if (!here) events.push(...this._evolve(day));
    if (response && response.daily && !waiting) {
      // La cuarentena se paga cada día aunque el Estado se endeude
      this.stats.responseSpent += this.sim.economy.ledger.transfer(
        'state', 'external', this.responseDaily(this.response.id), 'Crisis: cuarentena (personal y vallado)');
    }
    if (day < this.next().day) return events;
    return this._finish(day, !this.response);
  }

  // ---------------------------------------------------------------------------
  // Balance
  // ---------------------------------------------------------------------------

  _finish(day, byRegion) {
    const events = [];
    if (byRegion) {
      const cost = Math.round(CRISIS.region.cost * this._priceMult());
      // La región actúa sin preguntar: el Estado paga aunque se endeude (hasta un límite)
      const paid = this.sim.economy.chargeRegion(cost, 'Crisis: intervención regional');
      this.stats.responseSpent += paid;
      events.push({ type: 'crisis', text: `🚁 La región ha empujado a la criatura al mar: el Estado paga $${Math.round(paid).toLocaleString()}${paid < cost - 1 ? ' y la región asume el resto' : ''}. Volverá.` });
    }
    const left = byRegion ? null : this.sim.remains.leave({
      kind: 'sea', name: CRISIS.name, icon: '🦑', x: this.creature.x, y: this.creature.y, size: this.size,
      units: CRISIS.samples * this.size * CRISIS.responses[this.response.id].remains * (this.form === 3 ? 1.5 : 1),
    });

    let total = 0;
    for (let gy = 0; gy < this.grid.size; gy++) {
      for (let gx = 0; gx < this.grid.size; gx++) {
        const b = this.grid.tiles[gy][gx].building;
        if (b && b.isRoot && b.id !== 'road') total++;
      }
    }
    const hits = Object.values(this.stats.hit);
    const ruins = hits.filter((d) => d >= 100).length;
    const damaged = hits.filter((d) => d >= CRISIS.damagedFrom && d < 100).length;

    const R = CRISIS.ratings;
    const fits = (r) => ruins <= r.maxRuins && damaged <= r.maxDamaged;
    const rating = byRegion ? 'overwhelmed' : fits(R.safe) ? 'safe' : fits(R.damaged) ? 'damaged' : 'overwhelmed';
    const grant = R[rating].grant;
    const rp = R[rating].rp;
    if (grant) this.sim.economy.ledger.transfer('external', 'state', grant, 'Subvención regional por la crisis');
    if (rp && this.sim.research) this.sim.research.addPoints(rp);

    this.result = {
      day,
      rating,
      byRegion,
      response: this.response && this.response.id,
      intact: Math.max(0, total - ruins - damaged),
      damaged,
      ruins,
      prepSpent: Math.round(this.stats.prepSpent),
      responseSpent: Math.round(this.stats.responseSpent),
      lostIncome: Math.round(this.stats.lostIncome),
      prevented: this.stats.prevented,
      shielded: Object.keys(this.stats.shielded).length,
      grant,
      rp,
      samples: left ? left.units : 0,
      returnDay: null,
    };
    this.returnDay = null;
    if (byRegion) { // vencida no: vuelve antes, más grande y más agresiva
      const { gaps } = CRISIS.comeback;
      this.escapes++;
      this.returnDay = day + gaps[Math.min(gaps.length, this.escapes) - 1];
      this.result.returnDay = this.returnDay;
      if (this.canEvolve && !this.evolved) this._grow();
      this.stage = 2;
    }
    this.phase = 'balance';
    this.creature = null;
    this.response = null;
    this.attention = true;
    events.push({ type: 'crisis', text: `🌅 Fin de la crisis: ${R[rating].icon} ${R[rating].name}.` });
    return events;
  }

  /** Edificios que la cuarentena mantiene cerrados. */
  lockedRoots(into = new Set()) {
    if (this.phase !== 'active' || !this.deployed || this.response.id !== 'quarantine') return into;
    const radius = CRISIS.creature.reach[this.size] + CRISIS.creature.quarantineMargin;
    for (const key of this._rootsNear(radius).keys()) into.add(key);
    return into;
  }

  // ---------------------------------------------------------------------------
  // Guardado
  // ---------------------------------------------------------------------------

  serialize() {
    return clone({
      id: CRISIS.id,
      phase: this.phase,
      stage: this.stage,
      offset: this.offset,
      size: this.size,
      point: this.point,
      activeSince: this.activeSince,
      prep: this.prep,
      creature: this.creature,
      response: this.response,
      stats: this.stats,
      result: this.result,
      escapes: this.escapes,
      form: this.form,
      evolved: this.evolved,
      returnDay: this.returnDay,
    });
  }

  deserialize(data) {
    this.reset();
    if (!data || data.id !== CRISIS.id) return;
    const d = clone(data);
    for (const k of ['phase', 'stage', 'offset', 'size', 'point', 'activeSince', 'creature', 'response', 'result', 'escapes', 'form', 'evolved', 'returnDay']) {
      if (d[k] !== undefined) this[k] = d[k];
    }
    this.prep = { ...this.prep, ...d.prep };
    this.stats = { ...this.stats, ...d.stats };
    // Partida guardada con la primera versión del calendario, a mitad de la crisis
    if (this.phase === 'active' && !this.creature) this.creature = { x: this.point.gx + 0.5, y: this.point.gy + 0.5, arrived: false };
  }
}
