/**
 * REPARACIONES: quién paga lo que se rompe y cuánto tarda en volver.
 * El Estado repara lo público y las calles (con el Fondo de Contingencia); las empresas, sus tiendas, fábricas,
 * granjas y viviendas. Cada sector tiene unas pocas cuadrillas, así que un barrio tarda días o semanas en
 * recuperarse. También lleva las consecuencias: comercios cerrados, vecinos que se van, el seguro y el informe
 * de lo que ha perdido cada sector.
 */

import { CONFIG } from './config.js';
import { Ledger } from './ledger.js';

export const REPAIR = {
  PRICE: 0.4, // rehacer un edificio entero cuesta esta parte de lo que costó construirlo
  LEVEL: 0.35, // y esto más por cada nivel
  CREW: 10, // puntos de daño que arregla una cuadrilla al día
  PER: 20, // una cuadrilla más por cada tantos edificios del sector
  ROAD_CREW: 30,
  ROADS_PER: 60,
  BROKEN: 30, // con este daño, por una calle no se pasa
  KEEP: 250, // dinero que nadie gasta en obras, para llegar a fin de mes
  POOR: 0.35, // sin dinero, se arregla con voluntarios: a este ritmo y gratis
  URGENT: 1.5, // las obras urgentes cuestan más
  CLOSE: 40, // un negocio así de dañado cierra...
  OPEN: 15, // ...hasta que baja de aquí
  LEAVE: 35, // con este daño, una casa se queda vacía...
  CALM: 55, // ...o con este, si se avisó a los vecinos
  BACK: 15,
  FLEE: 0.25, // parte de la ciudad que puede irse, como mucho, por un fenómeno
  GUARD: 12, // $ por edificio que pagan las empresas para protegerse
  GUARD_CUT: 0.65, // parte del daño que pasa
  GUARD_SPARE: 3, // solo si tienen este múltiplo de lo que cuesta
  WAIT: 10, // días que tarda el seguro en empezar a cubrir
  COVER: 0.5,
  SHOP_ROAD: 0.7, // ventas de una tienda con la calle rota delante
  REPORT_DAYS: 12, // días que se cuentan las pérdidas desde que empieza
};

const OWN = { public: 'state', private: 'corporate' };
// Dinero que no es de la actividad normal: no sirve para medir lo que se deja de ganar
const EXTRA = /adelanto|rescate|seguro|catástrofe|restos|traspaso|premio|misión|recompensa|donación|crisis|equipo|construcción|repara|preparativos|terreno|patrocinio|revisión|sanción|respuesta|criatura/i;
const key = (gx, gy) => `${gx},${gy}`;
const sideOf = (funding) => (funding === 'public' ? 'public' : 'private');

export class RepairSystem {
  constructor(sim) {
    this.sim = sim;
    this.reset();
  }

  reset() {
    this.insuredSince = null; // día en que se contrató el seguro
    this.aid = false; // el Estado ayuda a las empresas con las obras en marcha
    this.incomes = []; // ganancias de los últimos días tranquilos: [Estado, empresas]
    this.report = null; // lo que perdió cada sector en el último fenómeno
  }

  get price() {
    return ((this.sim.region && this.sim.region.priceIndex) || 1) * this.sim.difficulty.repair;
  }

  /** Coste de arreglar `points` puntos de daño de un edificio. */
  costOf(b, points) {
    const def = CONFIG.BUILDINGS[b.id];
    return (points / 100) * def.cost * (1 + REPAIR.LEVEL * ((b.level || 1) - 1)) * REPAIR.PRICE * this.price;
  }

  /** Todo lo dañado: { public, private, roads }, cada uno [{ gx, gy, tile, b, def }]. */
  damaged() {
    const out = { public: [], private: [], roads: [] };
    for (const row of this.sim.grid.tiles) {
      for (const tile of row) {
        const b = tile.building;
        if (!b || !b.isRoot || !(tile.damage > 0)) continue;
        const def = CONFIG.BUILDINGS[b.id];
        if (!def) continue;
        if (tile.damage >= 100 && b.id !== 'road') b.ruined = true; // antes de que nadie lo toque: hay que rehacerlo entero
        (b.id === 'road' ? out.roads : out[sideOf(this.sim.getFundingType(def))]).push({ gx: tile.gx, gy: tile.gy, tile, b, def });
      }
    }
    return out;
  }

  /** Lo que falta por arreglar: { public: { count, cost }, private: {…}, roads: {…} }. */
  pending() {
    const list = this.damaged();
    const sum = (l) => ({ count: l.length, cost: Math.round(l.reduce((s, q) => s + this.costOf(q.b, q.tile.damage), 0)) });
    return { public: sum(list.public), private: sum(list.private), roads: sum(list.roads) };
  }

  crews(side) {
    let n = 0;
    let firms = 0;
    for (const row of this.sim.grid.tiles) {
      for (const { building: b } of row) {
        if (!b || !b.isRoot) continue;
        const def = CONFIG.BUILDINGS[b.id];
        if (!def || (b.id === 'road') !== (side === 'roads')) continue;
        if (side === 'roads' || sideOf(this.sim.getFundingType(def)) === side) n++;
        if (b.id === 'commercial_maintenance' && !b.closed && !b.construction && !b.ruined && !b.lockdown) firms++;
      }
    }
    if (side === 'roads') return 1 + Math.floor(n / REPAIR.ROADS_PER);
    return (1 + Math.floor(n / REPAIR.PER) + firms) * (side === 'private' && this.aid ? 2 : 1);
  }

  /** Una jornada de trabajo de un sector. */
  _work(list, side) {
    if (!list.length) return;
    const { grid, economy: eco } = this.sim;
    const from = side === 'private' ? 'corporate' : 'state';
    const crew = side === 'roads' ? REPAIR.ROAD_CREW : REPAIR.CREW;
    const word = side === 'roads' ? 'Reparación de calles' : side === 'public' ? 'Reparación de edificios públicos' : 'Reparación de edificios privados';
    // primero lo que da luz y agua, después lo que está a punto de terminarse
    const rank = ({ def, tile }) => (def.category === 'utility' ? -200 : 0) + tile.damage;
    list.sort((a, b) => rank(a) - rank(b));
    let left = this.crews(side) * crew;
    for (const q of list) {
      if (left <= 0) break;
      let points = Math.min(left, crew, q.tile.damage);
      left -= points;
      const cost = this.costOf(q.b, points);
      if (eco.ledger.balances[from] - cost > REPAIR.KEEP * this.price) eco.ledger.transfer(from, 'external', cost, word);
      else points *= REPAIR.POOR;
      grid.repairTile(q.gx, q.gy, points);
      this.settle(q.b, q.tile.damage);
    }
  }

  /** Qué edificios vuelven a abrir según lo que les queda de daño. */
  settle(b, damage) {
    if (b.shut && !b.shuttered && damage < REPAIR.OPEN) delete b.shut; // los tapiados por su barrio los reabre districts.js
    if (b.evicted && !b.boarded && damage < REPAIR.BACK) delete b.evicted;
  }

  /** Un fenómeno ha golpeado un edificio: cierra el negocio o se van los vecinos. */
  struck(tile, e) {
    const b = tile.building;
    const def = CONFIG.BUILDINGS[b.id];
    const { sim } = this;
    if (!def || b.id === 'road') return;
    if (def.category === 'residential') {
      const calm = e.choice === 'shelter' || e.choice === 'evacuate';
      if (b.evicted || tile.damage < (calm ? REPAIR.CALM : REPAIR.LEAVE)) return;
      const gone = b.residents ? b.residents.length : 0;
      if (e.folk === undefined) e.folk = sim.population;
      if ((e.gone || 0) + gone > e.folk * REPAIR.FLEE) return; // los demás aguantan en casa
      b.evicted = true;
      e.gone = (e.gone || 0) + gone;
      sim.population = Math.max(Math.min(sim.housingCapacity, 8), sim.population - gone);
    } else if (sideOf(sim.getFundingType(def)) === 'private' && tile.damage >= REPAIR.CLOSE && !b.shut) {
      b.shut = true;
      e.shut = (e.shut || 0) + 1;
    }
  }

  /** Negocios cerrados por daños: sin ventas y sin empleados hasta que se arreglen. */
  lockedRoots(into) {
    for (const row of this.sim.grid.tiles) for (const t of row) if (t.building && t.building.shut) into.add(key(t.gx, t.gy));
    return into;
  }

  /** ¿Tiene esta tienda la calle rota delante? */
  cutOff(gx, gy, size) {
    const g = this.sim.grid;
    const w = CONFIG.MAP.ROAD_WIDTH;
    if (!this.brokenRoads().size) return false;
    let roads = 0;
    let broken = 0;
    for (let y = gy - 1; y <= gy + size; y++) {
      for (let x = gx - 1; x <= gx + size; x++) {
        if (x >= gx && x < gx + size && y >= gy && y < gy + size) continue;
        const t = g.getTile(x, y);
        const b = t && t.building;
        if (!b || b.id !== 'road') continue;
        roads++;
        if (this._broken.has(key(Math.floor(x / w) * w, Math.floor(y / w) * w))) broken++;
      }
    }
    return broken > 0 && broken * 2 >= roads;
  }

  /** Tramos por los que no se pasa: 'gx,gy' de su esquina. Se repasa una vez al día y al romperse otro. */
  brokenRoads() {
    if (this._broken && this._brokenAt === this.sim.day) return this._broken;
    this._brokenAt = this.sim.day;
    this._broken = new Set();
    for (const row of this.sim.grid.tiles) for (const t of row) if (t.damage >= REPAIR.BROKEN && t.building && t.building.isRoot && t.building.id === 'road') this._broken.add(key(t.gx, t.gy));
    return this._broken;
  }

  /** Rompe un tramo de calle. */
  breakRoad(gx, gy, amount, e = null) {
    const g = this.sim.grid;
    let t = g.getTile(gx, gy);
    if (!t || !t.building || t.building.id !== 'road') return false;
    if (t.building.isChild) t = g.getTile(t.building.rootGx, t.building.rootGy);
    if (!t || !t.building || t.damage > 0) return false;
    g.damageTile(t.gx, t.gy, amount);
    this._brokenAt = -1;
    g.redraw = g.accessStale = true;
    if (e) e.roads = (e.roads || 0) + 1;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Seguro y preparativos de las empresas
  // ---------------------------------------------------------------------------

  /** ¿Cubre ya el seguro? */
  get insured() {
    return this.insuredSince !== null && this.sim.day - this.insuredSince >= REPAIR.WAIT;
  }

  get insuranceOn() {
    const p = this.sim.policies.disasterInsurance;
    return !!(p && p.active);
  }

  /** La víspera, las empresas protegen lo suyo si les sobra dinero. */
  _guard() {
    const { warning } = this.sim.disasters;
    const e = warning && warning.disaster;
    if (!e || warning.countdown > 1 || e.guard !== undefined) return [];
    let n = 0;
    for (const row of this.sim.grid.tiles) for (const { building: b } of row) if (b && b.isRoot && b.id !== 'road' && CONFIG.BUILDINGS[b.id] && sideOf(this.sim.getFundingType(CONFIG.BUILDINGS[b.id])) === 'private') n++;
    const cost = Math.round(n * REPAIR.GUARD * this.price);
    const { ledger } = this.sim.economy;
    e.guard = 0;
    if (!n) return [];
    if (ledger.balances.corporate < cost * REPAIR.GUARD_SPARE) return [{ type: 'weather', text: '💼 Las empresas no tienen dinero para proteger sus edificios.' }];
    e.guard = ledger.transfer('corporate', 'external', cost, 'Preparativos de las empresas ante una catástrofe');
    return [{ type: 'weather', text: `💼 Las empresas protegen sus edificios: sufrirán un tercio menos de daño.` }];
  }

  // ---------------------------------------------------------------------------
  // Informe de pérdidas
  // ---------------------------------------------------------------------------

  /** Lo que ganó ayer cada sector con su actividad normal, gastos descontados: [Estado, empresas]. */
  _yesterday() {
    const last = this.sim.economy.ledger.lastDay;
    if (!last) return null;
    return ['state', 'corporate'].map((who) => Ledger.sum(last.entries, (q) => q.to === who && !EXTRA.test(q.concept)) - Ledger.sum(last.entries, (q) => q.from === who && !EXTRA.test(q.concept)));
  }

  begin(e) {
    const n = this.incomes.length;
    this.report = {
      name: e.name, icon: e.icon, type: e.type, day: e.startDay, over: false, usual: n ? [0, 1].map((k) => this.incomes.reduce((s, q) => s + q[k], 0) / n) : null,
      lost: [0, 0], prep: [Math.round(e.paid || 0), Math.round(e.guard || 0)], repair: [0, 0], paid: [0, 0], hits: 0, ruins: 0, roads: 0, trees: 0, gone: 0, shut: 0,
    };
  }

  /** Cierra el fenómeno: cuánto cuesta arreglarlo y lo que paga el seguro. */
  finish(e) {
    const r = this.report;
    if (!r || r.day !== e.startDay) return [];
    const p = this.pending();
    r.over = true;
    r.repair = [p.public.cost + p.roads.cost, p.private.cost];
    Object.assign(r, { hits: e.hits, ruins: e.ruins, roads: e.roads || 0, trees: e.trees || 0, gone: e.gone || 0, shut: e.shut || 0 });
    if (!e.insured) return [];
    const { ledger } = this.sim.economy;
    r.paid = ['state', 'corporate'].map((to, k) => ledger.transfer('external', to, Math.max(0, r.repair[k] - (e.before || [0, 0])[k]) * REPAIR.COVER, 'Indemnización del seguro'));
    const total = Math.round(r.paid[0] + r.paid[1]);
    return total ? [{ type: 'weather', text: `🧾 El seguro paga $${total.toLocaleString('es-ES')} por los daños.` }] : [];
  }

  /** Pérdidas de un sector (0 Estado, 1 empresas), descontado el seguro. */
  loss(k) {
    const r = this.report;
    return r ? Math.max(0, Math.round(Math.max(0, r.lost[k]) + r.prep[k] + r.repair[k] - r.paid[k])) : 0;
  }

  /** Cada día, después de contar la economía. */
  update() {
    const { sim } = this;
    const d = sim.disasters;
    const events = [];

    // El seguro se paga a medias; hay que llevarlo unos días para que cubra
    if (this.insuranceOn) {
      if (this.insuredSince === null) this.insuredSince = sim.day;
      sim.economy.ledger.transfer('corporate', 'external', CONFIG.POLICIES.disasterInsurance.costPerTick * ((sim.region && sim.region.priceIndex) || 1), 'Cuota del seguro contra catástrofes');
    } else this.insuredSince = null;

    const income = this._yesterday();
    const r = this.report;
    const counting = r && sim.day - r.day <= REPAIR.REPORT_DAYS && sim.day > r.day + 1;
    if (income && counting && r.usual) [0, 1].forEach((k) => { r.lost[k] += r.usual[k] - income[k]; });
    else if (income && !d.activeDisaster && !counting) { this.incomes.push(income); if (this.incomes.length > 6) this.incomes.shift(); }

    events.push(...this._guard());
    // Con la criatura en la ciudad, o en pleno fenómeno, las cuadrillas no salen
    if (sim.crisis.isActive || d.activeDisaster) return events;
    const list = this.damaged();
    const fund = sim.policies.emergencyReliefFund;
    if (fund && fund.active) { this._work(list.public, 'public'); this._work(list.roads, 'roads'); }
    this._work(list.private, 'private');
    if (list.roads.length) this._brokenAt = -1;
    if (!list.private.some((q) => q.tile.damage > 0)) this.aid = false;
    if (r && r.over && !r.done && ![...list.public, ...list.private, ...list.roads].some((q) => q.tile.damage > 0)) {
      r.done = sim.day;
      events.push({ type: 'weather', text: `🎉 La ciudad se ha recuperado de ${r.name.toLowerCase()} en ${sim.day - r.day} días.` });
    }
    return events;
  }

  // ---------------------------------------------------------------------------
  // Decisiones del alcalde
  // ---------------------------------------------------------------------------

  /** Obras urgentes en todo lo público: al momento, pero más caras. */
  urgent() {
    const list = this.damaged();
    const all = [...list.public, ...list.roads];
    if (!all.length) return { success: false, reason: 'No hay nada público dañado' };
    const cost = this.urgentCost();
    if (!(this.sim.economy.ledger.transfer('state', 'external', cost, 'Reparaciones urgentes', { requireFunds: true }) > 0)) return { success: false, reason: `Fondos insuficientes. Se requieren $${cost}` };
    for (const q of all) { this.sim.grid.repairTile(q.gx, q.gy, 100); delete q.b.ruined; this.settle(q.b, 0); }
    this._brokenAt = -1;
    if (this.sim.audio && this.sim.audio.playBuild) this.sim.audio.playBuild();
    return { success: true, count: all.length, cost };
  }

  urgentCost() {
    const p = this.pending();
    return Math.max(1, Math.round((p.public.cost + p.roads.cost) * REPAIR.URGENT));
  }

  /** El Estado paga la mitad de las obras privadas y las cuadrillas trabajan el doble. */
  help() {
    if (this.aid) return { success: false, reason: 'Las empresas ya tienen la ayuda' };
    const p = this.pending();
    if (!p.private.count) return { success: false, reason: 'Las empresas no tienen daños' };
    const cost = this.helpCost();
    if (!(this.sim.economy.ledger.transfer('state', 'corporate', cost, 'Ayuda a las empresas por catástrofe', { requireFunds: true }) > 0)) return { success: false, reason: `Fondos insuficientes. Se requieren $${cost}` };
    this.aid = true;
    return { success: true, cost };
  }

  helpCost() {
    return Math.max(1, Math.round(this.pending().private.cost / 2));
  }

  serialize() {
    const { insuredSince, aid, incomes, report } = this;
    return JSON.parse(JSON.stringify({ insuredSince, aid, incomes, report }));
  }

  deserialize(data) {
    this.reset();
    this._brokenAt = -1;
    if (data) for (const k of ['insuredSince', 'aid', 'incomes', 'report']) if (data[k] !== undefined) this[k] = data[k];
  }
}
