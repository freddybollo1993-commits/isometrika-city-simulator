/**
 * FENÓMENOS FUERTES: CALENDARIO, AVISOS Y RELOJ
 * Cada año trae unos pocos (2 en fácil, 3 en normal, 4 en difícil), según la estación, y siempre avisan: 3 días
 * antes, o 6 con un Radar. Durante el aviso el alcalde ve la zona amenazada, puede construir defensas y tomar
 * una decisión. Después el fenómeno da sus golpes a su hora, dentro del día, sin parar el tiempo.
 * El primer huracán llega suave, antes de la gran crisis hay una tregua y durante ella no empieza nada.
 * Qué hace cada fenómeno: phenomena.js. El fuego y las calles inundadas también se llevan aquí.
 */


import { CONFIG } from './config.js';
import { REPAIR } from './repairs.js';
import { DAYS_PER_YEAR } from './calendar.js';
import { chance } from './weather.js';
import { PHENOMENA, ZONES, START, ACTS, trackOf, tornadoAt, pavedShare, isTree, firemen, rootsIn } from './phenomena.js';

export const WEATHER_RULES = {
  PER_YEAR: { easy: 2, normal: 3, hard: 4 },
  WARN: 3,
  WARN_RADAR: 6,
  TRUCE: 15, // días de calma antes de la gran crisis...
  AFTER: 8, // ...y después
  CAP: 88, // un golpe no derrumba un edificio que estaba bien
  WEAK: 45, // con este daño previo sí puede caer
  SHAKEN: 8, // días que dura el susto
  BURNT: 45, // días que tarda en rebrotar el bosque quemado
  CUT: 40,
  MAX_FLAMES: 70,
  SOAKED: 1.15, // cosecha de una granja con charcas cerca
};

const DAY_KIND = { storm: 'storm', heatwave: 'heat', hurricane: 'hurricane', flood: 'flood', tornado: 'tornado', blizzard: 'blizzard' };
const LEVELS = { easy: 0.8, normal: 1, hard: 1.25 };

// Qué puede tocar en cada estación a partir del segundo año: [tipo, peso, primer día y último día de la estación]
const MENU = [
  [['storm', 3, 6, 24], ['flood', 3, 6, 24], ['tornado', 1.5, 18, 26], ['earthquake', 1, 6, 24]],
  [['heatwave', 3, 5, 22], ['tornado', 3, 6, 24], ['earthquake', 0.7, 6, 24]],
  [['hurricane', 4, 8, 22], ['flood', 2, 6, 22], ['earthquake', 0.7, 6, 24]],
  [['blizzard', 4, 12, 26], ['earthquake', 0.7, 6, 24]],
];

const among = (e, ...list) => list.includes(e.type);

export class DisasterSystem {
  constructor() {
    this.sim = null; // lo pone la simulación
    this.reset();
  }

  reset() {
    this.plan = []; // { day, type, sev } de este año
    this.planYear = 0;
    this.warning = null; // { countdown, disaster }
    this.activeDisaster = null;
    this.history = []; // { name, type, icon, day, days, hits, ruins, saved }
    this.moods = []; // { icon, label, value, until }
    this.marks = {}; // huellas en el campo: 'x,y' → { kind: 'pond' | 'snow', until }
    this.scars = {}; // casillas del bosque cambiadas: 'x,y' → { deco, until }
    this.flames = {}; // 'x,y' → cuartos de día que lleva ardiendo
    this.burnAt = 0;
    this.outage = null; // { until, cut }: un rayo en la red
    this.bolts = []; // rayos recién caídos, para dibujarlos (no se guarda)
    this.boltId = 0;
  }

  get grid() { return this.sim.grid; }

  get audio() { return this.sim.audio; }

  get flameCount() { return Object.keys(this.flames).length; }

  tech(id) {
    const { research } = this.sim;
    return !!(research && research.isUnlocked && research.isUnlocked(id));
  }

  get level() {
    return this.sim.difficultyId || 'normal';
  }

  // ---------------------------------------------------------------------------
  // Calendario
  // ---------------------------------------------------------------------------

  /** Los fenómenos de un año, siempre los mismos para la misma ciudad. */
  yearPlan(year) {
    const seed = (this.grid.worldSeed || 0) + year * 101;
    const n = WEATHER_RULES.PER_YEAR[this.level] || 3;
    const r = (k) => chance(seed, k);
    const sev = LEVELS[this.level] || 1;
    const start = (year - 1) * DAYS_PER_YEAR;
    const on = (from, to, k) => start + from + Math.floor(r(k) * (to - from + 1));
    if (year === 1) {
      const spring = { day: on(19, 26, 1), type: 'storm', sev: sev * 0.8 };
      const summer = { day: on(40, 52, 2), type: r(3) < 0.6 ? 'heatwave' : 'tornado', sev: sev * 0.9 };
      const autumn = { day: on(70, 80, 4), type: 'hurricane', sev: sev * 0.6 };
      const list = n === 2 ? [r(5) < 0.5 ? spring : summer, autumn] : [spring, summer, autumn];
      if (n > 3) list.push({ day: on(95, 100, 6), type: 'blizzard', sev: sev * 0.8 });
      return list;
    }
    const seasons = [0, 1, 2, 3].sort((a, b) => r(20 + a) - r(20 + b)).slice(0, n).sort();
    const used = new Set();
    const list = seasons.map((s) => {
      const menu = MENU[s].filter((m) => !used.has(m[0])); // nada se repite en el mismo año
      let k = r(30 + s) * menu.reduce((t, m) => t + m[1], 0);
      const [type, , from, to] = menu.find((m) => (k -= m[1]) <= 0) || menu[0];
      used.add(type);
      return { day: on(s * 30 + from, s * 30 + to, 40 + s), type, sev: sev * (0.9 + r(50 + s) * 0.3) };
    });
    for (let i = 1; i < list.length; i++) list[i].day = Math.max(list[i].day, list[i - 1].day + 12);
    return list;
  }

  reserved(day) {
    return this._reserved(day);
  }

  /** ¿Es de la gran crisis ese día, o de la tregua de antes y después? */
  _reserved(day) {
    const { crisis } = this.sim;
    if (!crisis || !crisis.enabled) return false;
    if (crisis.isActive) return true;
    if (this.overAt && day < this.overAt + WEATHER_RULES.AFTER) return true;
    const next = crisis.next();
    return !!next && day > crisis.emergeDay - WEATHER_RULES.TRUCE && day < crisis.emergeDay + 1;
  }

  /** Un día más: cierra lo de ayer, avisa y empieza lo que toque. Devuelve los avisos. */
  update() {
    const { day } = this.sim;
    const events = this._run(day);
    const e = this.activeDisaster;
    if (e) {
      e.remainingTicks = e.startDay + e.duration - day;
      if (e.remainingTicks <= 0) events.push(...this._finish(e));
    }
    this._heal(day);
    if (this.sim.crisis && this.sim.crisis.isActive) this.overAt = day;

    if (this.warning) {
      this.warning.countdown = this.warning.disaster.startDay - day;
      if (this.warning.countdown > 0) this.refreshZone();
      else events.push(...this._begin(this.warning.disaster));
      return events;
    }
    if (this.activeDisaster) return events;

    const year = Math.floor((day - 1) / DAYS_PER_YEAR) + 1;
    if (this.planYear !== year) {
      this.planYear = year;
      this.plan = this.yearPlan(year).filter((q) => q.day > day + WEATHER_RULES.WARN);
    }
    // Lo que caería en la gran crisis o en su tregua no llega
    this.plan = this.plan.filter((q) => q.day > day && !this._reserved(q.day));
    const next = this.plan[0];
    const lead = this.grid.hasActiveSeismicRadar() ? WEATHER_RULES.WARN_RADAR : WEATHER_RULES.WARN;
    if (next && next.day - day <= lead && this.sim.tileCount >= 5) events.push(...this._announce(this.plan.shift()));
    return events;
  }

  /** Anuncia un fenómeno (también lo usan las pruebas). */
  _announce({ day, type, sev }) {
    const info = PHENOMENA[type];
    const strength = sev * (this.tech('geoengineering_dome') && type !== 'earthquake' ? 0.5 : 1);
    const e = {
      type, icon: info.icon, name: info.name, sev: strength, duration: info.days, remainingTicks: info.days, startDay: day,
      choice: null, struck: {}, hits: 0, ruins: 0, beats: [], zone: [], insured: this.sim.repairs.insured,
    };
    if (type === 'earthquake') e.name = `Terremoto de ${(5 + strength * 1.3).toFixed(1).replace('.', ',')}`;
    if (type === 'heatwave') e.name = `Ola de calor (${Math.round(37 + strength * 5)} °C)`;
    if (type === 'hurricane' && sev < 0.8) e.name = 'Huracán débil';
    if (type === 'tornado') {
      e.path = trackOf(this, e);
      e.power = Math.min(1.2, strength);
    }
    const left = day - this.sim.day;
    this.warning = { countdown: left, disaster: e };
    this.refreshZone();
    if (this.audio && this.audio.playSiren) this.audio.playSiren();
    return [{ type: 'weather', alert: true, text: `${info.icon} ${e.name} en ${left === 1 ? '1 día' : `${left} días`}. Toca el aviso para prepararte.` }];
  }

  /** Vuelve a mirar qué amenaza: una defensa recién construida encoge la zona. */
  refreshZone() {
    const e = this.warning ? this.warning.disaster : this.activeDisaster;
    if (e) e.zone = ZONES[e.type] ? ZONES[e.type](this, e) : [];
    return e;
  }

  _begin(e) {
    this.warning = null;
    this.activeDisaster = e;
    e.paved = pavedShare(this.grid);
    const { repairs } = this.sim;
    const had = repairs.pending(); // lo que ya estaba roto no es cosa del seguro
    e.before = [had.public.cost + had.roads.cost, had.private.cost];
    repairs.begin(e);
    if (among(e, 'flood', 'hurricane')) this.moods.push({ icon: '🤝', label: 'Los vecinos se ayudan', value: 8, until: e.startDay + e.duration + 5 });
    e.beats = START[e.type](this, e).map((b) => ({ ...b, at: e.startDay + b.at })).sort((a, b) => a.at - b.at);
    return [{ type: 'weather', alert: true, text: `${e.icon} ${e.name}: ${PHENOMENA[e.type].text}` }];
  }

  _finish(e) {
    this.activeDisaster = null;
    const { sim } = this;
    const { type } = e;
    this.history.unshift({ name: e.name, type, icon: e.icon, day: e.startDay, days: e.duration, hits: e.hits, ruins: e.ruins, saved: e.saved || 0 });
    if (this.history.length > 15) this.history.pop();
    this.drain();
    const calm = e.choice === 'shelter' || e.choice === 'evacuate';
    if (!calm && ['hurricane', 'tornado', 'earthquake', 'flood'].includes(type) && e.hits > 0) {
      this.moods.push({ icon: e.icon, label: `Susto por ${{ hurricane: 'el huracán', tornado: 'el tornado', earthquake: 'el terremoto', flood: 'la inundación' }[type]}`, value: -Math.min(6, 2 + Math.round(e.hits / 3)), until: sim.day + WEATHER_RULES.SHAKEN });
    }
    const events = [{ type: 'weather', text: `${e.icon} ${e.name}: ha pasado. ${e.hits ? `${e.hits} ${e.hits === 1 ? 'edificio dañado' : 'edificios dañados'}${e.ruins ? `, ${e.ruins} en ruinas` : ''}. Mira el informe tocando el día.` : 'Sin daños en la ciudad.'}` }];
    events.push(...sim.repairs.finish(e));
    if (type === 'hurricane') events.push(...this._wreckage(e));
    return events;
  }

  /** El huracán deja restos en la playa y, a veces, algo vivo. */
  _wreckage(e) {
    const { sim, grid: g } = this;
    const events = [];
    const spots = [];
    for (let x = g.unlockedMin + 4; x < g.unlockedMin + g.unlockedSize - 4; x++) {
      const y = g.shoreRow(x) - 1;
      if (y < g.unlockedMin + g.unlockedSize && g.getTile(x, y) && !g.getTile(x, y).building) spots.push([x, y]);
    }
    if (spots.length && sim.remains) {
      const [x, y] = spots[Math.floor(Math.random() * spots.length)];
      sim.remains.leave({ kind: 'wreck', name: 'el temporal', title: 'Restos en la playa', icon: '⚓', x: x + 0.5, y: y + 0.5, size: 2, units: 2 + Math.round(e.sev * 3) });
      events.push({ type: 'weather', text: '⚓ El mar ha dejado restos en la playa: puedes venderlos, estudiarlos o exponerlos.' });
    }
    const { threats } = sim;
    if (threats && threats.enabled && e.sev >= 0.75 && threats.active.length < 2 && sim.day >= 25 && Math.random() < 0.4) {
      const p = threats._coastTile();
      if (p) {
        const t = threats._spawn('sea', 'sea', p.gx + 0.5, p.gy + 0.5, 1);
        events.push({ type: 'threat', text: `🚨 ${t.icon} El huracán ha arrastrado una ${t.name.toLowerCase()} hasta la costa. Toca la alerta para actuar.` });
      }
    }
    return events;
  }

  // ---------------------------------------------------------------------------
  // La decisión del alcalde: una por fenómeno
  // ---------------------------------------------------------------------------

  get current() {
    return this.warning ? this.warning.disaster : this.activeDisaster;
  }

  optionCost(o) {
    return Math.round(o.cost * ((this.sim.region && this.sim.region.priceIndex) || 1));
  }

  choose(id) {
    const e = this.current;
    if (!e || !this.warning) return { ok: false, reason: 'Ya no hay tiempo de prepararse' };
    if (e.choice) return { ok: false, reason: 'Ya has tomado una decisión' };
    const o = PHENOMENA[e.type].options.find((q) => q.id === id);
    if (!o) return { ok: false, reason: 'Opción desconocida' };
    const cost = this.optionCost(o);
    if (cost > 0 && !(this.sim.economy.payEmergency(cost, `Preparativos: ${o.name.toLowerCase()}`) > 0)) return { ok: false, reason: 'El Tesoro no llega y la región no adelanta más' };
    e.choice = id;
    e.paid = cost;
    if (id === 'firebreak') this._firebreak();
    if (id === 'trees') this._windbreak(e);
    return { ok: true, option: o, cost };
  }

  /** Tala los árboles que rodean los edificios. */
  _firebreak() {
    const g = this.grid;
    const until = this.sim.day + WEATHER_RULES.CUT;
    this.bare = new Set();
    for (const r of rootsIn(g)) {
      for (let y = r.gy - 3; y < r.gy + r.size + 3; y++) {
        for (let x = r.gx - 3; x < r.gx + r.size + 3; x++) {
          const t = g.getTile(x, y);
          if (!t || t.building || t.terrain === 'water') continue;
          this.bare.add(`${x},${y}`);
          if (isTree(t.deco)) this.scar(x, y, 'stump', until);
        }
      }
    }
  }

  /** Dos hileras de pinos atravesadas en el camino del tornado, antes de los primeros edificios. */
  _windbreak(e) {
    const g = this.grid;
    const first = e.path.findIndex(([x, y]) => [-1, 0, 1].some((k) => {
      const t = g.getTile(Math.floor(x), Math.floor(y) + k);
      return t && t.building && t.building.id !== 'road';
    }));
    const end = first < 0 ? Math.floor(e.path.length / 2) : first;
    let rows = 0;
    for (let i = Math.max(2, end - 1); i >= 1 && rows < 4; i--) {
      const [x, y] = e.path[i];
      let planted = 0;
      for (let k = -4; k <= 4; k++) {
        const t = g.getTile(Math.floor(x), Math.floor(y) + k);
        if (!t || t.building || t.terrain !== 'grass') continue;
        this.scar(t.gx, t.gy, 'pine', 1e9);
        planted++;
      }
      if (planted) rows++;
    }
  }

  // ---------------------------------------------------------------------------
  // El reloj dentro del día
  // ---------------------------------------------------------------------------

  /** Da los golpes cuya hora ha llegado. Lo llama cada fotograma y, al cerrar el día, la simulación. */
  advance(now = this.sim.now) {
    return this._run(now);
  }

  _run(now) {
    const events = [];
    const e = this.activeDisaster;
    while (e && e.beats.length && e.beats[0].at <= now) {
      const beat = e.beats.shift();
      events.push(...(ACTS[beat.act](this, e, beat) || []));
    }
    if (Object.keys(this.flames).length) {
      if (!this.burnAt) this.burnAt = now + 0.25;
      for (let k = 0; this.burnAt <= now && k < 8; k++) {
        this._burn();
        this.burnAt += 0.25;
      }
      if (!Object.keys(this.flames).length) {
        this.burnAt = 0;
        events.push({ type: 'weather', text: '🚒 El fuego se ha apagado.' });
      }
    }
    return events;
  }

  /** Daña un edificio una sola vez por fenómeno. Un edificio sano aguanta en pie; uno ya tocado puede caer. */
  hurt(e, gx, gy, amount, { cause = null, collapse = false } = {}) {
    const g = this.grid;
    let t = g.getTile(gx, gy);
    if (!t || !t.building || t.building.id === 'road') return;
    if (t.building.isChild) t = g.getTile(t.building.rootGx, t.building.rootGy);
    if (!t || !t.building || t.building.id === 'road') return;
    const key = `${t.gx},${t.gy}`;
    const before = t.damage || 0;
    const cap = collapse || before >= WEATHER_RULES.WEAK ? 100 : WEATHER_RULES.CAP;
    // varios golpes del mismo fenómeno no se suman: cuenta el mayor
    const own = CONFIG.BUILDINGS[t.building.id];
    const guard = e.guard > 0 && own && this.sim.getFundingType(own) !== 'public' ? REPAIR.GUARD_CUT : 1; // las empresas protegieron lo suyo
    const total = Math.round(amount * guard * Math.sqrt(e.sev || 1));
    const dmg = Math.min(total - (e.struck[key] || 0), cap - before);
    if (dmg <= 0) return;
    if (e.struck[key] === undefined) e.hits++;
    e.struck[key] = total;
    g.damageTile(t.gx, t.gy, dmg, cause);
    if (before < 100 && t.damage >= 100) {
      e.ruins++;
      t.building.ruined = true;
    }
    this.sim.repairs.struck(t, e);
  }

  flash(x, y, hit, h = 0) {
    this.bolts.push({ id: ++this.boltId, x, y, hit, h });
    if (this.bolts.length > 12) this.bolts.shift();
    if (this.audio && this.audio.playThunder) this.audio.playThunder(x, y);
  }

  shake(n) {
    const game = globalThis.window && globalThis.window.gameInstance;
    if (game && game.camera && game.camera.triggerShake) game.camera.triggerShake(n);
  }

  // ---------------------------------------------------------------------------
  // Agua
  // ---------------------------------------------------------------------------

  flood(e, list, damage) {
    const g = this.grid;
    for (const [x, y] of list) {
      const t = g.getTile(x, y);
      if (!t || t.terrain === 'water') continue;
      t.flooded = true;
      this.douse(x, y);
      if (t.building && t.building.id === 'road') { // el agua se lleva el firme de algunos tramos
        const w = CONFIG.MAP.ROAD_WIDTH;
        if (x % w === 0 && y % w === 0 && chance(e.startDay + 7, x * 97 + y) < 0.4 * Math.min(1.5, e.sev)) this.sim.repairs.breakRoad(x, y, 55 + chance(e.startDay, y * 97 + x) * 35, e);
        continue;
      }
      if (!t.building) continue;
      const root = t.building.isChild ? `${t.building.rootGx},${t.building.rootGy}` : `${x},${y}`;
      if (chance(e.startDay, parseInt(root.replace(',', '0'), 10)) < 0.6) this.hurt(e, x, y, damage(), {}); // algunos están en alto
    }
  }

  drain() {
    for (const row of this.grid.tiles) for (const t of row) if (t.flooded) t.flooded = false;
  }

  /** Edificios cerrados por el agua que los rodea. */
  lockedRoots(into) {
    const e = this.activeDisaster;
    if (!e || (e.type !== 'flood' && e.type !== 'hurricane')) return into;
    for (const row of this.grid.tiles) {
      for (const t of row) {
        if (!t.flooded || !t.building || t.building.id === 'road') continue;
        into.add(t.building.isChild ? `${t.building.rootGx},${t.building.rootGy}` : `${t.gx},${t.gy}`);
      }
    }
    return into;
  }

  // ---------------------------------------------------------------------------
  // Fuego: avanza cada cuarto de día por los árboles y los edificios, empujado por el viento
  // ---------------------------------------------------------------------------

  ignite(x, y) {
    const t = this.grid.getTile(x, y);
    if (!t || t.flooded || t.onFire || t.terrain === 'water' || Object.keys(this.flames).length >= WEATHER_RULES.MAX_FLAMES) return false;
    if (t.building && (t.building.id === 'road' || (t.damage || 0) >= 100)) return false;
    t.onFire = true;
    this.flames[`${x},${y}`] = 0;
    return true;
  }

  douse(x, y) {
    const t = this.grid.getTile(x, y);
    if (t) t.onFire = false;
    delete this.flames[`${x},${y}`];
  }

  _burn() {
    const g = this.grid;
    const { weather } = this.sim;
    const kind = weather.now;
    const wet = ['rain', 'storm', 'hurricane', 'flood', 'snow', 'blizzard'].includes(kind);
    const dry = kind === 'heat' ? 1.35 : wet ? 0.12 : 0.8;
    const slow = this.tech('clean_cooling_grid') ? 0.5 : 1;
    const wind = weather.wind();
    const guard = this.current && this.current.choice === 'guard';
    const e = this.activeDisaster || { type: 'fire', sev: 1, struck: {}, hits: 0, ruins: 0 };
    for (const [key, age] of Object.entries(this.flames)) {
      const [x, y] = key.split(',').map(Number);
      const t = g.getTile(x, y);
      if (!t || !t.onFire) { delete this.flames[key]; continue; } // reparado o inundado
      const help = guard || firemen(g, x, y);
      if (Math.random() < (help ? 0.5 : 0) + (wet ? 0.45 : 0) + (t.building ? 0.06 : 0)) { this.douse(x, y); if (!t.building && isTree(t.deco)) this.scar(x, y, 'snag', this.sim.day + WEATHER_RULES.BURNT); continue; }
      this.flames[key] = age + 1;
      if (t.building) {
        const r = t.building.isChild ? g.getTile(t.building.rootGx, t.building.rootGy) : t;
        const before = r.damage || 0;
        g.damageTile(x, y, Math.min(9, Math.max(0, WEATHER_RULES.CAP + (before >= WEATHER_RULES.CAP ? 12 : 0) - before)), 'fire');
        if (!e.struck[`${r.gx},${r.gy}`]) { e.struck[`${r.gx},${r.gy}`] = 1; e.hits++; }
        this.sim.repairs.struck(r, e);
        if (age >= 7) this.douse(x, y);
      } else if (age >= (isTree(t.deco) ? 2 : 0)) {
        this.douse(x, y);
        if (isTree(t.deco)) this.scar(x, y, 'snag', this.sim.day + WEATHER_RULES.BURNT);
      }
      // Salta a las casillas vecinas: más a favor del viento. Calles, agua y suelo limpio lo paran
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const n = g.getTile(x + dx, y + dy);
          if (!n || n.onFire || n.terrain === 'water' || (this.bare && this.bare.has(`${x + dx},${y + dy}`))) continue;
          const fuel = n.building ? (n.building.id === 'road' ? 0 : 0.12) : isTree(n.deco) ? 0.42 : n.deco === 'snag' || n.deco === 'stump' ? 0 : 0.17;
          if (!fuel) continue;
          const along = (dx * wind.dx + dy * wind.dy) / Math.hypot(dx, dy);
          if (Math.random() < fuel * dry * slow * Math.max(0.15, 1 + along * (0.5 + wind.power))) {
            const root = n.building && n.building.isChild ? g.getTile(n.building.rootGx, n.building.rootGy) : n;
            this.ignite(root.gx, root.gy);
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Bosque: lo quemado, lo talado y lo plantado
  // ---------------------------------------------------------------------------

  scar(x, y, deco, until) {
    const t = this.grid.getTile(x, y);
    if (!t || t.building) return;
    if ((deco === 'log' || deco === 'snag') && this.activeDisaster) this.activeDisaster.trees = (this.activeDisaster.trees || 0) + 1;
    this.scars[`${x},${y}`] = { deco, until };
    t.deco = deco;
  }

  /** Una huella en una casilla de campo: una charca o nieve amontonada. */
  mark(x, y, kind, until) {
    const t = this.grid.getTile(x, y);
    if (t && !t.building && t.terrain === 'grass') this.marks[`${x},${y}`] = { kind, until };
  }

  /** Cosecha extra de una granja con charcas a menos de seis casillas. */
  watered(gx, gy) {
    for (const [key, m] of Object.entries(this.marks)) {
      if (m.kind !== 'pond') continue;
      const [x, y] = key.split(',').map(Number);
      if (Math.abs(x - gx) <= 6 && Math.abs(y - gy) <= 6) return WEATHER_RULES.SOAKED;
    }
    return 1;
  }

  /** Un árbol arrancado por el viento. */
  fell(x, y) {
    const t = this.grid.getTile(x, y);
    if (t && !t.building && isTree(t.deco)) this.scar(x, y, 'log', this.sim.day + WEATHER_RULES.BURNT);
  }

  _heal(day) {
    for (const [key, m] of Object.entries(this.marks)) if (m.until <= day) delete this.marks[key];
    for (const [key, s] of Object.entries(this.scars)) {
      if (s.until > day) continue;
      delete this.scars[key];
      const [x, y] = key.split(',').map(Number);
      this.grid.redecorate(x, y);
    }
    if (this.bare && !this.activeDisaster && !this.warning) this.bare = null;
    if (this.outage && this.outage.until <= day) this.outage = null;
    this.moods = this.moods.filter((m) => m.until > day);
  }

  // ---------------------------------------------------------------------------
  // Lo que cambia en la ciudad
  // ---------------------------------------------------------------------------

  /** Tiempo que impone un fenómeno ese día (o null). */
  weatherOn(day) {
    for (const e of [this.activeDisaster, this.warning && this.warning.disaster]) {
      if (e && day >= e.startDay && day < e.startDay + e.duration) return DAY_KIND[e.type] || null;
    }
    const past = this.history.find((h) => day >= h.day && day < h.day + h.days);
    return past ? DAY_KIND[past.type] || null : null;
  }

  /** Tiempo a una hora concreta: el ojo del huracán y la calma después del tornado. */
  weatherAt(now) {
    const e = this.activeDisaster;
    if (!e) return null;
    const t = now - e.startDay;
    if (e.type === 'hurricane') return t >= 1 && t < 1.5 ? 'eye' : t >= 2.6 ? 'cloudy' : 'hurricane';
    if (e.type === 'tornado' && t > 0.62) return 'cloudy';
    return null;
  }

  /** Retoca los efectos del tiempo según la ciudad, la decisión y la ciencia. */
  adjust(fx, kind) {
    const e = this.current;
    if (!e || DAY_KIND[e.type] !== kind) return;
    if (kind === 'heat') {
      fx.power += (e.paved === undefined ? pavedShare(this.grid) : e.paved) * 0.3; // el asfalto guarda el calor
      if (this.tech('clean_cooling_grid')) fx.power = 1 + (fx.power - 1) * 0.4;
      if (e.choice === 'shelter') fx.power = 1 + (fx.power - 1) * 0.7;
    }
    if (e.choice === 'cut' || e.choice === 'close') fx.shops *= 0.75;
    if (e.choice === 'plow') { fx.street = 0.7; fx.shops = 0.95; }
    if (e.choice === 'save') fx.power = 1.12;
    if (this.tech('geoengineering_dome')) for (const k of Object.keys(fx)) if (typeof fx[k] === 'number') fx[k] = 1 + (fx[k] - 1) * 0.5;
  }

  /** Parte de la electricidad que llega (un rayo en la red la recorta). */
  get netShare() {
    return this.outage ? 1 - this.outage.cut : 1;
  }

  /** Felicidad: [{ icon, label, value }]. */
  happiness() {
    const e = this.activeDisaster;
    const out = this.moods.map(({ icon, label, value }) => ({ icon, label, value }));
    if (e && e.type === 'heatwave' && e.choice !== 'shelter') out.push({ icon: '🥵', label: 'Calor sofocante', value: -5 });
    if (e && e.type === 'blizzard') out.push({ icon: '❄️', label: 'Ventisca', value: e.choice === 'save' ? -7 : -3 });
    const n = Object.keys(this.flames).length;
    if (n) out.push({ icon: '🔥', label: 'Incendios', value: -Math.min(6, 1 + n / 4) });
    return out;
  }

  tornado(now = this.sim.now) {
    return tornadoAt(this.activeDisaster, now);
  }

  // ---------------------------------------------------------------------------
  // Guardado
  // ---------------------------------------------------------------------------

  serialize() {
    const { plan, planYear, warning, activeDisaster, history, moods, scars, marks, flames, burnAt, outage, overAt } = this;
    return JSON.parse(JSON.stringify({ plan, planYear, warning, activeDisaster, history, moods, scars, marks, flames, burnAt, outage, overAt, bare: this.bare ? [...this.bare] : null }));
  }

  deserialize(data) {
    this.reset();
    this.bare = null;
    this.overAt = undefined;
    if (data) {
      for (const k of ['plan', 'planYear', 'warning', 'activeDisaster', 'history', 'moods', 'scars', 'marks', 'flames', 'burnAt', 'outage', 'overAt']) if (data[k] !== undefined && data[k] !== null) this[k] = data[k];
      if (data.bare) this.bare = new Set(data.bare);
    }
    this.restore();
  }

  /** Deja el mapa como estaba: árboles quemados o plantados, y fuegos sin dueño de partidas antiguas. */
  restore() {
    if (!this.sim) return;
    const g = this.grid;
    for (const [key, s] of Object.entries(this.scars)) {
      const [x, y] = key.split(',').map(Number);
      const t = g.getTile(x, y);
      if (t && !t.building) t.deco = s.deco;
    }
    for (const row of g.tiles) {
      for (const t of row) {
        if (t.onFire && this.flames[`${t.gx},${t.gy}`] === undefined) this.flames[`${t.gx},${t.gy}`] = 3;
        if (t.flooded && !this.activeDisaster) t.flooded = false;
      }
    }
  }
}

export const strongKinds = DAY_KIND;
