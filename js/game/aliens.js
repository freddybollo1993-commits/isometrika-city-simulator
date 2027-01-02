/**
 * VISITANTES: platillos que exploran una noche y se llevan vecinos la siguiente.
 * Cada visita dura dos noches. El alcalde puede decretar el toque de queda, intentar derribar la nave o no hacer
 * nada. Los abducidos vuelven a los pocos días; si la ciudad nunca responde, las visitas van a más.
 * Sin código de pantalla: `shipAt` dice dónde está la nave en cada momento y el motor la dibuja ahí.
 * Las distancias van en casillas, los plazos en días y el dinero, a precios del día 1.
 */

import { CONFIG } from './config.js';
import { nearestBase, span } from './dispatch.js';

export const ALIENS = {
  FIRST: 45, // día de la primera visita...
  SPREAD: 8, // ...con este margen
  GAP: [25, 40], // días entre visitas
  GAP_BOLD: [15, 20], // si nadie responde
  MIN_POP: 20, // antes no hay a quién llevarse
  RADAR: 3, // días de aviso con radar
  NIGHT: [0.56, 0.98], // de qué hora a qué hora anda la nave por el cielo, en fracción del día
  COST: 1900, // cada intento de derribo
  ODDS: { base: 30, police: 15, radar: 20, training: 15, studied: 10, max: 85 },
  POLICE_AT: 30, // casillas a las que una comisaría queda cerca
  TRAVEL: [0.5, 0.9, 1], // el equipo: desde al lado, desde la otra punta y desde la región
  TRAINED: 0.5,
  RELOAD: 0.05, // otro intento esa noche, con el equipo ya en su sitio
  FLIGHT: 0.035, // vuelo del misil
  FALL: 0.06, // caída de la nave
  PER: 100, // un vecino por cada tantos habitantes...
  MAX: 4, // ...con este tope
  MAX_BOLD: 6,
  AWAY: [4, 8], // días que pasan fuera
  LOST: 0.2, // los que no vuelven cuando van a más
  MOOD: 2, // felicidad que resta cada abducido...
  MAX_MOOD: 8,
  LOST_MOOD: 4,
  LOST_DAYS: 10,
  MARK_DAYS: 10, // la marca del suelo atrae turistas
  TOURISM: 1.1,
  CURFEW_SHOPS: 0.8, // ventas de la noche con toque de queda
  IGNORED: 3, // visitas seguidas sin respuesta hasta que van a más
  RARE: 0.2, // veces que viene el chatarrero (nunca en las dos primeras visitas)
  RARE_BOLD: 0.5,
  CAR: 150, // valor de un coche robado
  UNITS: 10, // muestras que deja la nave
  CRASH: 2.6, // alcance del golpe
  OPEN: 2.9, // sin edificios a esta distancia es campo abierto
};

export const SHIPS = {
  saucer: { name: 'Platillo', icon: '🛸', down: 'Platillo derribado' },
  scrap: { name: 'Chatarrero', icon: '🛸', down: 'Chatarrero derribado' },
};

const IN = 0.1; // de la noche: baja del cielo...
const OUT = 0.88; // ...y desde aquí se marcha hacia el mar
const MOVE = 0.38; // parte de cada parada que se va en el viaje
const BEAM = [0.08, 0.94]; // del tiempo quieta, con el rayo encendido
const TAKE = 0.84; // y cuándo se cierra la escotilla
const TICK = 0.01; // paso al recorrer la noche

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const between = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const people = (n) => (n === 1 ? 'un vecino' : `${n} vecinos`);
const keep = (v) => JSON.parse(JSON.stringify(v));
const FIELDS = ['next', 'visit', 'gone', 'back', 'marks', 'ignored', 'angry', 'studied', 'visits', 'downed', 'slowDay', 'lostAt', 'clock'];

export class AlienSystem {
  constructor(sim) {
    this.sim = sim;
    this.enabled = true;
    this.reset();
  }

  reset() {
    this.next = null; // día de la próxima visita
    this.visit = null; // { day, ship, night, stops, exit, curfew, team, shot, down, taken, cars, warned, tries }
    this.gone = []; // { id, x, y, back, lost }: vecinos que están fuera
    this.back = []; // { x, y, day }: los que acaban de volver
    this.marks = []; // { x, y, until, ship }
    this.ignored = 0; // visitas seguidas sin respuesta
    this.angry = false; // el último intento de derribo falló
    this.studied = 0; // naves estudiadas
    this.visits = 0;
    this.downed = 0;
    this.slowDay = 0; // día que nota las ventas perdidas por el toque de queda
    this.lostAt = null; // día en que se supo que alguien no volvía
    this.clock = null; // hasta qué momento se ha recorrido
  }

  get bold() {
    return this.ignored >= ALIENS.IGNORED;
  }

  get radar() {
    return !!nearestBase(this.sim.grid, 'service_seismic_radar', this._middle());
  }

  // ---------------------------------------------------------------------------
  // Calendario
  // ---------------------------------------------------------------------------

  /** Hacia dónde mira todo el mundo: la parada del centro de la ruta o, sin ella, el centro del pueblo. */
  focus() {
    const stops = this.visit && this.visit.stops;
    return stops && stops.length ? stops[Math.floor((stops.length - 1) / 2)] : this._middle();
  }

  _middle() {
    const g = this.sim.grid;
    if (this.visit && this.visit.stops) return this.visit.stops[0];
    return { x: (g.town && g.town.center) || g.size / 2, y: (g.town && g.town.roadRow) || g.size / 2 };
  }

  _schedule(day) {
    const gap = between(this.bold ? ALIENS.GAP_BOLD : ALIENS.GAP);
    const factor = (this.sim.difficulty && this.sim.difficulty.disasters) || 1;
    this.next = day + Math.round(gap / factor);
  }

  /** ¿Hay otra cosa grande esos días? La criatura del mar y los fenómenos fuertes no comparten noche con la nave. */
  _busy(from, to) {
    const { disasters, crisis } = this.sim;
    if (disasters && (disasters.activeDisaster || disasters.warning)) return true;
    if (crisis && crisis.isActive) return true;
    if (!disasters || !disasters.reserved) return false;
    for (let d = from; d <= to; d++) if (disasters.reserved(d)) return true;
    return false;
  }

  /** Un día más, antes del censo. Devuelve los avisos. */
  update(day) {
    if (!this.enabled) return [];
    const events = this._run(day);
    this.gone = this.gone.filter((g) => this.sim.citizens.citizens.has(g.id)); // su casa ya no está
    this.marks = this.marks.filter((m) => m.until > day);
    this.back = this.back.filter((b) => b.day + 2 > day);
    events.push(...this._returns(day));
    if (this.next === null) { // ciudad nueva o partida anterior a las visitas
      const first = ALIENS.FIRST + Math.floor(Math.random() * ALIENS.SPREAD);
      this.next = day <= ALIENS.FIRST ? first : day + 6 + Math.floor(Math.random() * ALIENS.SPREAD);
    }
    if (this.visit) return events;
    const left = this.next - day;
    if (left > ALIENS.RADAR) return events;
    if (this.sim.population < ALIENS.MIN_POP || this._busy(day, this.next + 2)) { this.next = Math.max(this.next, day) + 1; return events; }
    if (left > 0 && !this.radar) return events; // sin radar nadie se entera hasta que llega
    this._arrive(this.next, left);
    if (left > 0) events.push({ type: 'threat', alert: true, text: `📡 El radar sigue un objeto sin identificar: llegará en ${left === 1 ? '1 día' : `${left} días`}. Toca la alerta para prepararte.` });
    return events;
  }

  _arrive(day, warned) {
    this.visits++;
    const rare = this.visits > 2 && Math.random() < (this.bold ? ALIENS.RARE_BOLD : ALIENS.RARE);
    this.visit = { day, ship: rare ? 'scrap' : 'saucer', night: 0, stops: null, exit: null, curfew: false, team: null, shot: null, down: null, taken: [], cars: 0, warned, tries: 0 };
  }

  // ---------------------------------------------------------------------------
  // La nave
  // ---------------------------------------------------------------------------

  /** Cuándo empieza y acaba cada una de las dos noches: [inicio, fin]. */
  nightOf(n) {
    const [a, b] = ALIENS.NIGHT;
    return [this.visit.day + n - 1 + a, this.visit.day + n - 1 + b];
  }

  /**
   * Dónde está la nave, o null si no anda por aquí.
   * @returns {{ship, night, p, x, y, lift, dx, dy, beam, hold, stop, leaving, falling}|null} `lift`: 0 a su altura de
   *  trabajo, 1 perdida en el cielo · `beam`: 0…1 · `hold`: lo que lleva de la parada, 0…1 (−1, de viaje)
   */
  shipAt(now = this.sim.now) {
    const v = this.visit;
    if (!v) return null;
    if (v.down) {
      const { down } = v;
      const k = clamp((now - down.from) / (down.at - down.from), 0, 1);
      return { ship: v.ship, night: v.night, p: 1, x: down.x0 + (down.x - down.x0) * k, y: down.y0 + (down.y - down.y0) * k, lift: 0, dx: down.x - down.x0, dy: down.y - down.y0, beam: 0, hold: -1, stop: -1, leaving: false, falling: k };
    }
    if (!v.stops) return null;
    const [a, b] = this.nightOf(v.night);
    if (now < a || now >= b) return null;
    return this._shipIn((now - a) / (b - a));
  }

  _shipIn(p) {
    const v = this.visit;
    const { stops, exit } = v;
    const base = { ship: v.ship, night: v.night, p, lift: 0, dx: 0, dy: 0, beam: 0, hold: -1, stop: 0, leaving: false, falling: 0 };
    if (p < IN) return { ...base, x: stops[0].x, y: stops[0].y, lift: 1 - ease(p / IN) };
    if (p >= OUT) {
      const s = stops.at(-1);
      const k = (p - OUT) / (1 - OUT);
      const [dx, dy] = [exit.x - s.x, exit.y - s.y];
      return { ...base, x: s.x + dx * k * k, y: s.y + dy * k * k, dx, dy, lift: k ** 4 * 0.35, stop: stops.length - 1, leaving: true };
    }
    const slot = (OUT - IN) / stops.length;
    const i = Math.min(stops.length - 1, Math.floor((p - IN) / slot));
    const k = (p - IN - i * slot) / slot;
    const s = stops[i];
    if (i && k < MOVE) {
      const from = stops[i - 1];
      const t = ease(k / MOVE);
      return { ...base, x: from.x + (s.x - from.x) * t, y: from.y + (s.y - from.y) * t, dx: s.x - from.x, dy: s.y - from.y, stop: i };
    }
    const hold = i ? (k - MOVE) / (1 - MOVE) : k;
    const beam = clamp(Math.min(hold - BEAM[0], BEAM[1] - hold) / 0.06, 0, 1);
    return { ...base, x: s.x, y: s.y, hold, beam, stop: i };
  }

  /** ¿Campo abierto? Ni casas ni comercios cerca; los parques, las calles y el mar no cuentan. */
  openAt(x, y, r = ALIENS.OPEN) {
    return !this._rootsNear(x, y, r).some((q) => !q.park);
  }

  /** Edificios a menos de `r` casillas: { gx, gy, d, park }. */
  _rootsNear(x, y, r) {
    const g = this.sim.grid;
    const seen = new Map();
    for (let gy = Math.floor(y - r); gy <= y + r; gy++) {
      for (let gx = Math.floor(x - r); gx <= x + r; gx++) {
        const t = g.getTile(gx, gy);
        const b = t && t.building;
        if (!b || b.id === 'road') continue;
        const d = Math.hypot(gx + 0.5 - x, gy + 0.5 - y);
        if (d > r) continue;
        const [rx, ry] = b.isChild ? [b.rootGx, b.rootGy] : [gx, gy];
        const key = `${rx},${ry}`;
        const was = seen.get(key);
        if (was) was.d = Math.min(was.d, d);
        else seen.set(key, { gx: rx, gy: ry, d, park: /^(deco_|recreation_zone)/.test(b.id) });
      }
    }
    return [...seen.values()];
  }

  /** Paradas de la noche: junto a casas habitadas, cada una cerca de la anterior. */
  _plan(count) {
    const { citizens, grid } = this.sim;
    const homes = [...citizens.residentialBuildings.values()].filter((h) => h.residents.length > 0);
    const list = [];
    while (list.length < count && homes.length) {
      const last = list.at(-1);
      const far = (h) => (last ? Math.hypot(h.x - last.x, h.y - last.y) : 0);
      const pick = homes.filter((h) => !last || (far(h) > 4 && far(h) < 22));
      const from = pick.length ? pick : last ? [] : homes;
      if (!from.length) break;
      const h = from[Math.floor(Math.random() * from.length)];
      homes.splice(homes.indexOf(h), 1);
      list.push({ ...this._landing(grid, h), home: h.id });
    }
    return list;
  }

  /** El claro más a mano de una casa: donde cabe el rayo. */
  _landing(grid, h) {
    let best = null;
    const free = (x, y) => { const t = grid.getTile(x, y); return !!t && t.terrain !== 'water' && (!t.building || t.building.id === 'road'); };
    for (let y = h.y - 4; y <= h.y + 5; y++) {
      for (let x = h.x - 4; x <= h.x + 5; x++) {
        if (!free(x, y)) continue;
        let room = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (free(x + i, y + j)) room++;
        const clear = [[2, 2], [3, 3], [2, 3], [3, 2]].every(([i, j]) => { const t = grid.getTile(x + i, y + j); return !t || !t.building || t.building.id === 'road'; }); // que ninguna casa tape la escena
        const score = room + (clear ? 2.5 : 0) - Math.hypot(x - h.x - 0.5, y - h.y - 0.5) * 0.8;
        if (!best || score > best.score) best = { x: x + 0.5, y: y + 0.5, score };
      }
    }
    return best ? { x: best.x, y: best.y } : { x: h.x + 0.5, y: h.y + 0.5 };
  }

  /** Empieza una de las dos noches. */
  _nightfall(n) {
    const v = this.visit;
    v.night = n;
    const count = n === 2 ? this._toTake() : 3;
    v.stops = this._plan(n === 2 ? Math.min(this.bold ? 4 : 3, Math.max(1, count)) : 3);
    if (!v.stops.length) { this._leave(); return []; }
    const last = v.stops.at(-1);
    v.exit = { x: last.x, y: this.sim.grid.shoreRow(Math.round(last.x)) + 12 };
    if (n === 1) return [{ type: 'threat', alert: true, text: '🛸 ¡Luces en el cielo! Una nave explora la ciudad. Mañana por la noche volverá a por vecinos.' }];
    v.stops.forEach((s, i) => { s.n = Math.floor(count / v.stops.length) + (i < count % v.stops.length ? 1 : 0); });
    if (v.ship === 'scrap') for (const s of v.stops) s.cars = 1;
    return [{ type: 'threat', alert: true, text: v.curfew ? '🛸 La nave ha vuelto. Con el toque de queda hay poca gente en la calle.' : '🛸 ¡La nave ha vuelto y busca vecinos!' }];
  }

  /** Cuántos vecinos se llevaría esta visita. */
  crew() {
    const n = clamp(Math.ceil(this.sim.population / ALIENS.PER), 1, ALIENS.MAX) + (this.angry ? 1 : 0) + (this.bold ? 2 : 0);
    return Math.min(n, this.bold ? ALIENS.MAX_BOLD : ALIENS.MAX + 1);
  }

  _toTake() {
    const n = this.crew();
    return this.visit.curfew ? Math.floor(n / 2) + (n % 2 && Math.random() < 0.5 ? 1 : 0) : n;
  }

  // ---------------------------------------------------------------------------
  // La noche, momento a momento
  // ---------------------------------------------------------------------------

  /** Lo que ha pasado desde la última vez: se llama en cada fotograma y al empezar el día. */
  arrivals() {
    return this.enabled ? this._run(this.sim.now) : [];
  }

  _run(now) {
    const events = [];
    let t = this.clock === null || this.clock > now ? now : this.clock;
    while (this.visit && t < now) {
      t = Math.min(now, t + TICK);
      events.push(...this._moment(t));
    }
    this.clock = now;
    return events;
  }

  _moment(t) {
    const v = this.visit;
    if (v.down) return t >= v.down.at ? this._crash() : [];
    if (v.shot && t >= v.shot.to) return this._outcome(v.shot);
    if (v.night === 2 && !v.shot && t >= this.nightOf(2)[1]) return this._leave();
    if (v.night < 2 && t >= this.nightOf(v.night + 1)[0]) return this._nightfall(v.night + 1);
    const events = [];
    const ship = this.shipAt(t);
    if (!ship) return events;
    if (v.night === 2) events.push(...this._take(ship));
    if (v.team && !v.team.spent && t >= v.team.eta && ship.p > IN) this._fire(ship, t);
    return events;
  }

  /** Cada parada que se cierra: los vecinos ya están dentro. */
  _take(ship) {
    const v = this.visit;
    const events = [];
    v.stops.forEach((s, i) => {
      if (s.done || !(ship.stop > i || (ship.stop === i && (ship.hold >= TAKE || ship.leaving)))) return;
      s.done = true;
      const { citizens } = this.sim;
      const near = [...citizens.residentialBuildings.values()].sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
      const ids = near.flatMap((h) => h.residents).filter((id) => citizens.citizens.has(id) && !citizens.citizens.get(id).away).slice(0, s.n);
      for (const id of ids) {
        citizens.citizens.get(id).away = true;
        v.taken.push(id);
        this.gone.push({ id, x: s.x, y: s.y, back: v.day + 2 + between(ALIENS.AWAY), lost: this.bold && Math.random() < ALIENS.LOST });
      }
      let stolen = 0;
      if (s.cars) {
        const price = (this.sim.region && this.sim.region.priceIndex) || 1;
        stolen = this.sim.economy.ledger.transfer('corporate', 'external', Math.round(ALIENS.CAR * price), 'Coches robados por el chatarrero', { requireFunds: true }) > 0 ? 1 : 0;
        v.cars += stolen;
      }
      this.marks.push({ x: s.x, y: s.y, until: v.day + 2 + ALIENS.MARK_DAYS, ship: v.ship });
      if (ids.length || stolen) events.push({ type: 'threat', text: `👽 La nave se ha llevado a ${[ids.length && people(ids.length), stolen && 'un coche'].filter(Boolean).join(' y ')}.` });
    });
    return events;
  }

  /** La nave se va sin que nadie la pare. */
  _leave() {
    const v = this.visit;
    const day = v.day + 2;
    if (v.curfew) this.slowDay = day;
    if (v.curfew || v.tries) this.ignored = 0;
    else this.ignored++;
    this.angry = v.tries > 0;
    if (v.team && !v.team.spent) this._refund(v.team); // no llegó a disparar
    this.visit = null;
    this._schedule(day);
    const n = v.taken.length;
    const bold = this.ignored === ALIENS.IGNORED ? ' Ya son tres visitas sin respuesta: a partir de ahora vendrán más a menudo.' : '';
    return [{ type: 'threat', alert: bold !== '', text: n ? `🛸 La nave se ha ido con ${people(n)}. Volverán en unos días.${bold}` : `🛸 La nave se ha ido con las manos vacías.${bold}` }];
  }

  // ---------------------------------------------------------------------------
  // La respuesta del alcalde
  // ---------------------------------------------------------------------------

  /** Toque de queda para la segunda noche. Se puede retirar hasta que empieza. */
  curfew(on = true) {
    const v = this.visit;
    if (!v) return { ok: false, reason: 'No hay ninguna nave a la vista' };
    if (v.night === 2) return { ok: false, reason: 'Ya es tarde: la nave está encima' };
    v.curfew = on;
    return { ok: true, on };
  }

  /** ¿Están las calles cerradas ahora mismo? */
  get curfewNow() {
    const v = this.visit;
    return !!v && v.curfew && v.night === 2 && !v.down;
  }

  cost() {
    return Math.round(ALIENS.COST * ((this.sim.region && this.sim.region.priceIndex) || 1));
  }

  /** Puntería del próximo disparo: { total, parts: [{ label, value, on }] }. */
  odds() {
    const O = ALIENS.ODDS;
    const base = nearestBase(this.sim.grid, 'service_police', this._middle());
    const parts = [
      { label: 'Comisaría cerca', value: O.police, on: !!base && base.d <= ALIENS.POLICE_AT },
      { label: 'Radar', value: O.radar, on: this.radar },
      { label: 'Equipos entrenados', value: O.training, on: !!(this.sim.crisis && this.sim.crisis.prep.training) },
      { label: 'Nave estudiada', value: O.studied, on: this.studied > 0 },
    ];
    return { base: O.base, parts, total: Math.min(O.max, O.base + parts.reduce((s, q) => s + (q.on ? q.value : 0), 0)) };
  }

  /** De dónde sale el equipo y cuánto tarda. */
  travel() {
    const v = this.visit;
    if (v && v.team) return { from: v.team.from, days: ALIENS.RELOAD, place: 'su puesto' };
    const base = nearestBase(this.sim.grid, 'service_police', this._middle());
    const trained = this.sim.crisis && this.sim.crisis.prep.training ? ALIENS.TRAINED : 1;
    const [near, far, region] = ALIENS.TRAVEL;
    return { from: base && { gx: base.gx, gy: base.gy }, days: (base ? near + (far - near) * Math.min(1, base.d / 50) : region) * trained, place: base ? 'la Comisaría' : 'la región' };
  }

  /** Lo que tarda el equipo, en palabras. */
  tripText() {
    return span(this.travel().days);
  }

  /** ¿Se puede mandar (otro) equipo? Devuelve el motivo si no. */
  blocked() {
    const v = this.visit;
    if (!v) return 'No hay ninguna nave a la vista';
    if (v.down) return 'La nave ya está cayendo';
    if (v.shot) return 'Disparando…';
    if (v.team && !v.team.spent) return 'El equipo ya está avisado';
    if (this.sim.now + this.travel().days >= this.nightOf(2)[1] - 0.03) return 'El equipo no llegaría a tiempo';
    return null;
  }

  /** Manda al equipo antiaéreo. `wait`: aguanta el disparo hasta que la nave pase por un parque, un campo o el mar. */
  intercept(wait = false) {
    const reason = this.blocked();
    if (reason) return { ok: false, reason };
    const cost = this.cost();
    if (!(this.sim.economy.payEmergency(cost, 'Equipo antiaéreo') > 0)) return { ok: false, reason: 'El Tesoro no llega y la región no adelanta más' };
    const trip = this.travel();
    const { now } = this.sim;
    this.visit.team = { from: trip.from, sent: this.visit.team ? this.visit.team.sent : now, eta: now + trip.days, wait, cost, spent: false };
    return { ok: true, cost, trip };
  }

  /** Cambia la orden mientras no haya disparado. */
  hold(wait) {
    const t = this.visit && this.visit.team;
    if (!t || t.spent) return { ok: false, reason: 'El equipo ya ha disparado' };
    t.wait = wait;
    return { ok: true };
  }

  _refund(team) {
    this.sim.economy.ledger.transfer('external', 'state', team.cost, 'Equipo antiaéreo sin usar');
  }

  /** Donde caería si la alcanzan ahora: un poco más allá, en la dirección que lleva. */
  _fallFrom(ship) {
    const d = Math.hypot(ship.dx, ship.dy);
    const k = d > 0.1 ? 1.2 / d : 0;
    return { x: ship.x + ship.dx * k, y: ship.y + ship.dy * k };
  }

  _fire(ship, t) {
    const v = this.visit;
    const land = this._fallFrom(ship);
    if (v.team.wait && !this.openAt(land.x, land.y)) return;
    v.team.spent = true;
    v.tries++;
    v.shot = { at: t, to: t + ALIENS.FLIGHT, hit: Math.random() * 100 < this.odds().total, x: ship.x, y: ship.y, land };
  }

  _outcome(shot) {
    const v = this.visit;
    v.shot = null;
    if (!shot.hit) return [{ type: 'threat', alert: true, text: '💨 ¡El misil ha fallado! La nave sigue ahí y la próxima visita será más dura.' }];
    v.down = { x0: shot.x, y0: shot.y, ...shot.land, from: shot.to, at: shot.to + ALIENS.FALL };
    return [{ type: 'threat', alert: true, text: '💥 ¡Impacto! La nave cae.' }];
  }

  /** La nave toca el suelo: daña lo que tiene debajo, devuelve a los vecinos y deja sus restos. */
  _crash() {
    const v = this.visit;
    const { grid, remains } = this.sim;
    const { x, y } = v.down;
    let hit = 0;
    for (const r of this._rootsNear(x, y, ALIENS.CRASH)) {
      grid.damageTile(r.gx, r.gy, Math.round(clamp(80 - r.d * 24, 15, 70) * (r.park ? 0.4 : 1)));
      if (!r.park) hit++;
    }
    const n = this.gone.length;
    for (const g of this.gone) this._home(g, x, y);
    this.gone = [];
    const beach = grid.shoreRow(Math.round(x)) - 1.5; // si cae al mar, la marea deja los restos en la playa
    remains.leave({ kind: `ufo_${v.ship}`, name: SHIPS[v.ship].name, title: SHIPS[v.ship].down, icon: SHIPS[v.ship].icon, x, y: Math.min(y, beach), units: ALIENS.UNITS, size: 1 });
    if (v.curfew) this.slowDay = Math.floor(v.down.at) + 1;
    this.downed++;
    this.ignored = 0;
    this.angry = false;
    this.visit = null;
    this._schedule(Math.floor(v.down.at) + 1);
    const text = [hit ? `ha dañado ${hit === 1 ? 'un edificio' : `${hit} edificios`}` : 'ha caído sin dañar ningún edificio', n && `${people(n)} ${n === 1 ? 'vuelve' : 'vuelven'} a casa`].filter(Boolean).join(' y ');
    return [{ type: 'threat', alert: true, text: `🛸 ¡Nave derribada! ${text[0].toUpperCase()}${text.slice(1)}. Decide qué hacer con los restos.` }];
  }

  // ---------------------------------------------------------------------------
  // Los abducidos
  // ---------------------------------------------------------------------------

  _home(g, x = g.x, y = g.y) {
    const c = this.sim.citizens.citizens.get(g.id);
    if (!c) return false;
    c.away = false;
    this.back.push({ x, y, day: this.sim.day });
    return true;
  }

  _returns(day) {
    const due = this.gone.filter((g) => g.back <= day);
    if (!due.length) return [];
    this.gone = this.gone.filter((g) => g.back > day);
    const safe = due.filter((g) => !g.lost && this._home(g)).length;
    let lost = 0;
    for (const g of due) {
      if (!g.lost || !this.sim.citizens.remove(g.id)) continue;
      this.sim.population = Math.max(0, this.sim.population - 1);
      lost++;
    }
    const events = [];
    if (safe) events.push({ type: 'threat', text: `👽 ${safe === 1 ? 'Un vecino abducido ha vuelto' : `${safe} vecinos abducidos han vuelto`} a casa, con gorro de papel de aluminio.` });
    if (lost) {
      this.lostAt = day;
      events.push({ type: 'threat', alert: true, text: `👽 ${lost === 1 ? 'Un vecino abducido no ha vuelto' : `${lost} vecinos abducidos no han vuelto`}.` });
    }
    return events;
  }

  /** Marca a quien está fuera: la partida guardada solo recuerda sus números. */
  sync() {
    const { citizens } = this.sim.citizens;
    this.gone = this.gone.filter((g) => citizens.has(g.id));
    for (const g of this.gone) citizens.get(g.id).away = true;
  }

  /** Felicidad: [{ icon, label, value }]. */
  moods() {
    const out = [];
    if (this.gone.length) out.push({ icon: '👽', label: 'Vecinos abducidos', value: -Math.min(ALIENS.MAX_MOOD, this.gone.length * ALIENS.MOOD) });
    if (this.lostAt !== null && this.sim.day < this.lostAt + ALIENS.LOST_DAYS) out.push({ icon: '🕯️', label: 'Vecinos que no volvieron', value: -ALIENS.LOST_MOOD });
    return out;
  }

  /** Turistas que vienen a ver la marca del suelo. */
  get tourism() {
    return this.marks.length ? ALIENS.TOURISM : 1;
  }

  /** Ventas del día: la noche de toque de queda se cuenta al cerrar la caja. */
  get shops() {
    return this.slowDay === this.sim.day ? ALIENS.CURFEW_SHOPS : 1;
  }

  /** Resumen para los avisos y el panel, o null si no hay visita o nadie sabe aún que viene. */
  status() {
    const v = this.visit;
    if (!v || (!v.warned && !v.night)) return null;
    const { now } = this.sim;
    const ship = this.shipAt(now);
    const [a1] = this.nightOf(1);
    const [a2] = this.nightOf(2);
    const phase = v.down ? 'falling' : ship ? (v.night === 1 ? 'explore' : 'abduct') : now < a1 ? 'coming' : 'between';
    return {
      phase, ship, name: SHIPS[v.ship].name, take: this.crew(),
      wait: phase === 'coming' ? span(a1 - now) : phase === 'between' ? span(a2 - now) : '',
      over: ship && !v.down ? (this.openAt(ship.x, ship.y) ? 'open' : 'homes') : null,
      team: v.team && { ...v.team, ready: now >= v.team.eta, left: v.team.eta > now ? span(v.team.eta - now) : '' },
    };
  }

  serialize() {
    return keep(Object.fromEntries(FIELDS.map((k) => [k, this[k]])));
  }

  deserialize(data) {
    this.reset();
    if (data) for (const k of FIELDS) if (data[k] !== undefined) this[k] = keep(data[k]);
    // al cargar, el día vuelve a empezar: lo que estaba en el aire se resuelve enseguida
    const v = this.visit;
    if (v && v.down) Object.assign(v.down, { from: this.sim.day, at: this.sim.day + ALIENS.FALL });
    if (v && v.shot) Object.assign(v.shot, { at: this.sim.day, to: this.sim.day });
    this.sync();
  }
}

/** Nombre del edificio que avisa, para el panel. */
export const RADAR_NAME = CONFIG.BUILDINGS.service_seismic_radar.name;
