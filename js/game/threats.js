/**
 * AMENAZAS: CRIATURAS QUE ESCAPAN O ENTRAN EN LA CIUDAD
 *
 * Origen:
 *  - 'lab'   Fuga del Instituto de Ciencias: cuanto mayor su nivel, más grave la criatura.
 *  - 'wild'  Fauna salvaje que entra por el borde del terreno comprado (zonas sin población).
 *  - 'sea'   Criatura que sale del mar hacia las casas de la costa.
 *
 * Mientras una amenaza sigue libre, cada día:
 *  - avanza hacia los edificios (o, si es una plaga, contamina las casillas vecinas),
 *  - daña los edificios de su alrededor según su TAMAÑO y los DÍAS que lleva libre
 *    (al 100 % de daño el edificio se derrumba y queda fuera de servicio hasta repararlo),
 *  - crece de tamaño cada pocos días.
 * El tiempo no se detiene: el jugador recibe una alerta y decide el plan de acción, que paga el Estado
 * (todo pasa por el libro contable): cuarentena, limpieza y equipos de asalto adecuados a la criatura.
 * Si se descontrola, la región interviene a un precio muy alto.
 */

import { CONFIG } from './config.js';
import { days } from './format.js';

const SCALE = (CONFIG.MAP && CONFIG.MAP.SCALE) || 1;

export const THREAT_RULES = {
  GRACE_DAYS: 25, // la fundación no sufre amenazas
  MAX_ACTIVE: 2,
  LAB_BASE: 0.006, // probabilidad diaria por Instituto de nivel 1 (× nivel²)
  WILD_BASE: 0.004, // probabilidad diaria de fauna en el borde (crece con la población)
  SEA_BASE: 0.003, // probabilidad diaria de una criatura marina (si hay costa habitada)
  MAX_DAILY_CHANCE: 0.04,
  GROW_EVERY_DAYS: 6, // una amenaza libre crece un tamaño cada estos días (máx. 3)
  DAMAGE_BASE: 4, // daño diario por tamaño
  DAMAGE_PER_DAY: 0.15, // +15 % de daño por cada día libre
  REACH: 1, // alcance del daño en casillas antiguas por tamaño
  PLAGUE_SPREAD: 3, // casillas que contamina una plaga al día por tamaño
  REGION_AFTER_DAYS: 16, // si sigue libre tanto tiempo, interviene la región
  REGION_MAX_RUINS: 8, // ...o si ha derrumbado tantos edificios
  REGION_MAX_CONTAMINATION: 180, // ...o si la plaga cubre tantas casillas
  REGION_COST: 6000, // por tamaño, a precios de hoy
  QUARANTINE_SETUP: 450, // por tamaño
  QUARANTINE_DAILY: 70, // por tamaño
  CLEANUP_PER_TILE: 22,
  WRONG_TEAM_DAMAGE: 35, // un equipo inadecuado solo debilita
  SERVICE_DISCOUNT: 0.25, // descuento si hay un servicio del ramo cerca
  QUICK_DAYS: 4, // contenida en estos días: muestras para la investigación
  QUICK_REWARD_RP: 15, // por tamaño
};

/** Equipos de respuesta: cada uno sirve para una naturaleza de criatura. */
export const RESPONSE_TEAMS = {
  bio: { id: 'bio', icon: '🧬', name: 'Equipo biológico', cost: 1300, nearService: 'service_hospital' },
  chem: { id: 'chem', icon: '⚗️', name: 'Equipo químico', cost: 1500, nearService: 'service_fire' },
  armed: { id: 'armed', icon: '🛡️', name: 'Equipo de asalto', cost: 1700, nearService: 'service_police' },
};

/** Tipos de criatura. `nature` es la pista que lee el jugador; `team` el equipo que la neutraliza. */
export const THREAT_TYPES = {
  plague: { id: 'plague', icon: '🦠', name: 'Plaga de laboratorio', origin: 'lab', nature: 'biológica', team: 'bio', behavior: 'spread' },
  mutant: { id: 'mutant', icon: '🧪', name: 'Mutante', origin: 'lab', nature: 'química', team: 'chem', behavior: 'roam' },
  colossus: { id: 'colossus', icon: '🤖', name: 'Coloso fuera de control', origin: 'lab', nature: 'blindada', team: 'armed', behavior: 'roam' },
  beast: { id: 'beast', icon: '🐻', name: 'Fauna salvaje', origin: 'wild', nature: 'animal', team: 'armed', behavior: 'roam' },
  sea: { id: 'sea', icon: '🦑', name: 'Criatura marina', origin: 'sea', nature: 'biológica', team: 'bio', behavior: 'roam' },
};

const SIZE_NAMES = ['', 'pequeña', 'mediana', 'grande'];

const keyOf = (gx, gy) => `${gx},${gy}`;

export class ThreatSystem {
  constructor(sim) {
    this.sim = sim;
    this.enabled = true;
    this.active = [];
    this.nextId = 1;
    this.history = [];
  }

  get grid() {
    return this.sim.grid;
  }

  _priceIndex() {
    return (this.sim.region && this.sim.region.priceIndex) || 1;
  }

  _policyOn(id) {
    return !!(this.sim.policies && this.sim.policies[id] && this.sim.policies[id].active);
  }

  // ---------------------------------------------------------------------------
  // Ciclo diario
  // ---------------------------------------------------------------------------

  /** Avanza un día. Devuelve los avisos para la interfaz. */
  update(day) {
    const events = [];
    if (!this.enabled) {
      this._refreshFlags(); // los derrumbes por otros desastres también cuentan
      return events;
    }
    const crisisOn = !!(this.sim.crisis && this.sim.crisis.isActive); // durante la gran crisis no aparecen otras
    if (!crisisOn && day >= THREAT_RULES.GRACE_DAYS && this.active.length < THREAT_RULES.MAX_ACTIVE) {
      const t = this._trySpawn(day);
      if (t) {
        events.push({ type: 'threat', text: `🚨 ${t.icon} ${t.name} (${SIZE_NAMES[t.size]}) ${this._originText(t)}. Toca la alerta para actuar.` });
        if (this.sim.audio && this.sim.audio.playSiren) this.sim.audio.playSiren();
      }
    }

    for (const t of [...this.active]) {
      if (t.health > 0) this._advance(t);
      this._applyDamage(t);
      if (t.quarantine) {
        this.sim.economy.ledger.transfer('state', 'external',
          THREAT_RULES.QUARANTINE_DAILY * t.size * this._priceIndex(), 'Cuarentena (personal y vallado)');
      }
      t.daysFree++;
      if (t.health > 0 && !t.quarantine && t.size < 3 && t.daysFree % THREAT_RULES.GROW_EVERY_DAYS === 0) {
        t.size++;
        events.push({ type: 'threat', text: `⚠️ ${t.icon} ${t.name} crece: ahora es ${SIZE_NAMES[t.size]}.` });
      }
      const ev = this._checkRegionalIntervention(t);
      if (ev) events.push(ev);
    }
    this._refreshFlags();
    return events;
  }

  _originText(t) {
    if (t.origin === 'lab') return 'se ha escapado del Instituto de Ciencias';
    if (t.origin === 'sea') return 'ha salido del mar';
    return 'ha entrado desde las zonas sin población';
  }

  // ---------------------------------------------------------------------------
  // Aparición
  // ---------------------------------------------------------------------------

  /** Probabilidades diarias por origen (también se muestran en la interfaz como riesgo). */
  risks() {
    const sim = this.sim;
    const mult = (sim.difficulty && sim.difficulty.disasters) || 1;
    const R = THREAT_RULES;
    const labs = [];
    for (const { gx, gy } of this.grid.rootsOf('service_research')) {
      const b = this.grid.tiles[gy][gx].building;
      if (!b || b.construction) continue;
      const level = b.level || 1;
      let p = R.LAB_BASE * level * level * (1 + (b.wear || 0) / 50);
      if (sim.hasPowerOutage) p *= 1.5;
      if (this._policyOn('biosafety')) p *= 0.3;
      labs.push({ gx, gy, level, chance: Math.min(R.MAX_DAILY_CHANCE, p * mult) });
    }
    let wild = R.WILD_BASE * (1 + (sim.population || 0) / 150);
    if (this._policyOn('wildlifePatrol')) wild *= 0.35;
    let sea = this._coastalBuildings() > 0 ? R.SEA_BASE * (1 + (sim.population || 0) / 300) : 0;
    if (this._policyOn('wildlifePatrol')) sea *= 0.5;
    return {
      labs,
      wild: Math.min(R.MAX_DAILY_CHANCE, wild * mult),
      sea: Math.min(R.MAX_DAILY_CHANCE, sea * mult),
    };
  }

  _trySpawn(day) {
    const r = this.risks();
    for (const lab of r.labs) {
      if (Math.random() < lab.chance) return this._spawn(this._labType(lab.level), 'lab', lab.gx + 0.5, lab.gy + 0.5, Math.min(3, lab.level), day);
    }
    if (Math.random() < r.wild) {
      const p = this._edgeTile();
      if (p) return this._spawn('beast', 'wild', p.gx + 0.5, p.gy + 0.5, (this.sim.population > 300 && Math.random() < 0.3) ? 2 : 1, day);
    }
    if (Math.random() < r.sea) {
      const p = this._coastTile();
      if (p) return this._spawn('sea', 'sea', p.gx + 0.5, p.gy + 0.5, Math.random() < 0.3 ? 2 : 1, day);
    }
    return null;
  }

  _labType(level) {
    const roll = Math.random();
    if (level >= 3) return roll < 0.5 ? 'colossus' : roll < 0.8 ? 'mutant' : 'plague';
    if (level === 2) return roll < 0.7 ? 'mutant' : 'plague';
    return 'plague';
  }

  /** Crea una amenaza (también la usan las pruebas y la consola de depuración). */
  _spawn(typeId, origin, x, y, size, day = this.sim.day) {
    const type = THREAT_TYPES[typeId];
    const t = {
      id: this.nextId++,
      type: typeId,
      icon: type.icon,
      name: type.name,
      origin,
      size: Math.max(1, Math.min(3, size)),
      x,
      y,
      startDay: day,
      daysFree: 0,
      health: 100,
      quarantine: null, // { gx, gy, radius } mientras dure
      contaminated: [],
      teamsTried: [],
      spent: 0,
    };
    if (type.behavior === 'spread') t.contaminated.push(keyOf(Math.floor(x), Math.floor(y)));
    this.active.push(t);
    return t;
  }

  _edgeTile() {
    const g = this.grid;
    const min = g.unlockedMin;
    const max = min + g.unlockedSize - 1;
    for (let tries = 0; tries < 40; tries++) {
      const side = Math.floor(Math.random() * 4);
      const k = min + Math.floor(Math.random() * g.unlockedSize);
      const [gx, gy] = side === 0 ? [k, min] : side === 1 ? [k, max] : side === 2 ? [min, k] : [max, k];
      const tile = g.getTile(gx, gy);
      if (tile && tile.terrain !== 'water') return { gx, gy };
    }
    return null;
  }

  _coastalBuildings() {
    const g = this.grid;
    let n = 0;
    for (let gy = 0; gy < g.size; gy++) {
      for (let gx = 0; gx < g.size; gx++) {
        const b = g.tiles[gy][gx].building;
        if (b && b.isRoot && b.id !== 'road' && g.coastDistance(gx, gy) > 0 && g.coastDistance(gx, gy) <= 3) n++;
      }
    }
    return n;
  }

  _coastTile() {
    const g = this.grid;
    const options = [];
    for (let gy = 0; gy < g.size; gy++) {
      for (let gx = 0; gx < g.size; gx++) {
        const b = g.tiles[gy][gx].building;
        if (b && b.isRoot && b.id !== 'road' && g.coastDistance(gx, gy) > 0 && g.coastDistance(gx, gy) <= 3) options.push({ gx, gy });
      }
    }
    if (!options.length) return null;
    return options[Math.floor(Math.random() * options.length)];
  }

  // ---------------------------------------------------------------------------
  // Avance, daño y escalada
  // ---------------------------------------------------------------------------

  _advance(t) {
    if (t.quarantine) return; // la cuarentena la retiene en su zona
    const type = THREAT_TYPES[t.type];
    if (type.behavior === 'spread') {
      this._spread(t);
      return;
    }
    // Se mueve hacia el edificio más cercano (sin carreteras), unas casillas al día
    const target = this._nearestBuilding(t.x, t.y, 24 * SCALE);
    const step = (1 + t.size) * SCALE * 0.5;
    if (target) {
      const dx = target.gx + 0.5 - t.x;
      const dy = target.gy + 0.5 - t.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.5) {
        const k = Math.min(1, step / d);
        t.x += dx * k;
        t.y += dy * k;
      }
    } else {
      t.x += (Math.random() - 0.5) * step * 2;
      t.y += (Math.random() - 0.5) * step * 2;
    }
    const max = this.grid.size - 1;
    t.x = Math.max(0, Math.min(max + 0.99, t.x));
    t.y = Math.max(0, Math.min(max + 0.99, t.y));
  }

  _nearestBuilding(x, y, radius) {
    const g = this.grid;
    let best = null;
    let bestD = Infinity;
    const x0 = Math.max(0, Math.floor(x - radius));
    const x1 = Math.min(g.size - 1, Math.ceil(x + radius));
    const y0 = Math.max(0, Math.floor(y - radius));
    const y1 = Math.min(g.size - 1, Math.ceil(y + radius));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const b = g.tiles[gy][gx].building;
        if (!b || !b.isRoot || b.id === 'road') continue;
        const d = Math.abs(gx + 0.5 - x) + Math.abs(gy + 0.5 - y);
        if (d < bestD) {
          bestD = d;
          best = { gx, gy };
        }
      }
    }
    return best;
  }

  _spread(t) {
    const g = this.grid;
    const set = new Set(t.contaminated);
    const frontier = [...set];
    let added = 0;
    const want = THREAT_RULES.PLAGUE_SPREAD * t.size;
    // Las casillas nuevas salen de vecinas al azar de la zona contaminada
    for (let tries = 0; tries < want * 8 && added < want && frontier.length; tries++) {
      const [sx, sy] = frontier[Math.floor(Math.random() * frontier.length)].split(',').map(Number);
      const nx = sx + Math.floor(Math.random() * 3) - 1;
      const ny = sy + Math.floor(Math.random() * 3) - 1;
      const tile = g.getTile(nx, ny);
      if (!tile || tile.terrain === 'water') continue;
      const k = keyOf(nx, ny);
      if (set.has(k)) continue;
      set.add(k);
      frontier.push(k);
      added++;
    }
    t.contaminated = [...set];
    // El foco de la plaga es el centro de su zona (para la cámara y el dibujo)
    let sx = 0;
    let sy = 0;
    for (const k of t.contaminated) {
      const [x, y] = k.split(',').map(Number);
      sx += x;
      sy += y;
    }
    t.x = sx / t.contaminated.length + 0.5;
    t.y = sy / t.contaminated.length + 0.5;
  }

  /** Edificios (casillas raíz) que la amenaza alcanza hoy. */
  affectedRoots(t) {
    const g = this.grid;
    const roots = new Map();
    const addTile = (gx, gy) => {
      const tile = g.getTile(gx, gy);
      if (!tile || !tile.building || tile.building.id === 'road') return;
      const rx = tile.building.isChild ? tile.building.rootGx : gx;
      const ry = tile.building.isChild ? tile.building.rootGy : gy;
      roots.set(keyOf(rx, ry), { gx: rx, gy: ry });
    };
    if (t.health > 0) {
      const reach = Math.max(1, Math.round(t.size * THREAT_RULES.REACH * SCALE));
      const cx = Math.floor(t.x);
      const cy = Math.floor(t.y);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          if (Math.abs(dx) + Math.abs(dy) <= reach) addTile(cx + dx, cy + dy);
        }
      }
    }
    for (const k of t.contaminated) {
      const [x, y] = k.split(',').map(Number);
      addTile(x, y);
    }
    return [...roots.values()];
  }

  /** Daño diario: crece con el tamaño y con los días libre; la cuarentena lo reduce a la mitad. */
  dailyDamage(t) {
    const R = THREAT_RULES;
    const base = R.DAMAGE_BASE * t.size * (1 + t.daysFree * R.DAMAGE_PER_DAY);
    return t.quarantine ? base * 0.5 : base;
  }

  _applyDamage(t) {
    const dmg = this.dailyDamage(t);
    for (const { gx, gy } of this.affectedRoots(t)) {
      // Una plaga ya sin foco solo mantiene cerrados los edificios contaminados
      if (t.health <= 0) continue;
      this.grid.damageTile(gx, gy, Math.round(dmg));
    }
  }

  ruinsCaused(t) {
    let n = 0;
    for (const { gx, gy } of this.affectedRoots(t)) if ((this.grid.getTile(gx, gy).damage || 0) >= 100) n++;
    return n;
  }

  _checkRegionalIntervention(t) {
    const R = THREAT_RULES;
    if (t.health <= 0 && !t.contaminated.length) return this._resolve(t, 'contained');
    const outOfControl = t.daysFree >= R.REGION_AFTER_DAYS
      || this.ruinsCaused(t) >= R.REGION_MAX_RUINS
      || t.contaminated.length >= R.REGION_MAX_CONTAMINATION;
    if (!outOfControl) return null;
    // La región actúa sin preguntar: el Estado paga aunque se endeude (hasta un límite)
    const cost = R.REGION_COST * t.size * this._priceIndex();
    const paid = this.sim.economy.chargeRegion(cost, 'Intervención regional de emergencia');
    t.spent += paid;
    return this._resolve(t, 'region', paid);
  }

  _resolve(t, how, paid = 0) {
    this.active = this.active.filter((x) => x !== t);
    const quick = how === 'contained' && t.daysFree <= THREAT_RULES.QUICK_DAYS;
    const rp = quick ? THREAT_RULES.QUICK_REWARD_RP * t.size : 0;
    if (rp && this.sim.research) this.sim.research.addPoints(rp);
    this.history.unshift({ name: t.name, icon: t.icon, day: this.sim.day, how, days: t.daysFree, spent: Math.round(t.spent) });
    if (this.history.length > 15) this.history.pop();
    this._refreshFlags();
    if (how === 'region') {
      return { type: 'threat', text: `🚁 La región ha intervenido contra ${t.icon} ${t.name}: el Estado paga $${Math.round(paid).toLocaleString()}.` };
    }
    return { type: 'threat', text: `✅ ${t.icon} ${t.name} contenida en ${days(t.daysFree)}${rp ? `: las muestras dan +${rp} puntos de ciencia` : ''}.` };
  }

  /**
   * Marca los edificios fuera de servicio:
   *  - b.ruined   derrumbado (daño 100 %): no funciona ni alberga a nadie hasta repararlo
   *  - b.lockdown dentro de una cuarentena o de una zona contaminada: cerrado mientras dure
   */
  /** Edificios (sin carreteras) que una amenaza mantiene cerrados: su cuarentena y su zona contaminada. */
  lockedRoots(t, into = new Set()) {
    const g = this.grid;
    const add = (x, y) => {
      const tile = g.getTile(x, y);
      if (!tile || !tile.building || tile.building.id === 'road') return;
      const rx = tile.building.isChild ? tile.building.rootGx : x;
      const ry = tile.building.isChild ? tile.building.rootGy : y;
      into.add(keyOf(rx, ry));
    };
    if (t.quarantine) {
      const { gx, gy, radius } = t.quarantine;
      for (let y = gy - radius; y <= gy + radius; y++) {
        for (let x = gx - radius; x <= gx + radius; x++) add(x, y);
      }
    }
    for (const k of t.contaminated) {
      const [x, y] = k.split(',').map(Number);
      add(x, y);
    }
    return into;
  }

  _refreshFlags() {
    const g = this.grid;
    const locked = new Set();
    for (const t of this.active) this.lockedRoots(t, locked);
    if (this.sim.crisis) this.sim.crisis.lockedRoots(locked); // cuarentena de la gran crisis
    for (let gy = 0; gy < g.size; gy++) {
      for (let gx = 0; gx < g.size; gx++) {
        const tile = g.tiles[gy][gx];
        const b = tile.building;
        if (!b || !b.isRoot) continue;
        if (b.id !== 'road' && (tile.damage || 0) >= 100) b.ruined = true;
        else delete b.ruined;
        if (b.id !== 'road' && locked.has(keyOf(gx, gy))) b.lockdown = true;
        else delete b.lockdown;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Plan de acción del alcalde (todo lo paga el Estado)
  // ---------------------------------------------------------------------------

  find(id) {
    return this.active.find((t) => t.id === id) || null;
  }

  _pay(t, amount, concept) {
    const paid = this.sim.economy.ledger.transfer('state', 'external', amount, concept, { requireFunds: true });
    if (paid > 0) t.spent += paid;
    return paid > 0;
  }

  quarantineCost(t) {
    return Math.round(THREAT_RULES.QUARANTINE_SETUP * t.size * this._priceIndex());
  }

  quarantineDailyCost(t) {
    return Math.round(THREAT_RULES.QUARANTINE_DAILY * t.size * this._priceIndex());
  }

  /** Cerca la zona: la criatura deja de avanzar y la plaga de extenderse; los edificios de dentro cierran. */
  quarantine(id) {
    const t = this.find(id);
    if (!t) return { ok: false, reason: 'La amenaza ya no está activa' };
    if (t.quarantine) return { ok: false, reason: 'La zona ya está en cuarentena' };
    const cost = this.quarantineCost(t);
    if (!this._pay(t, cost, 'Cuarentena (instalación del vallado)')) return { ok: false, reason: `Faltan fondos del Estado: cuesta $${cost.toLocaleString()}` };
    let radius = Math.round((t.size + 1) * SCALE);
    if (t.contaminated.length) {
      for (const k of t.contaminated) {
        const [x, y] = k.split(',').map(Number);
        radius = Math.max(radius, Math.abs(x - Math.floor(t.x)) + 1, Math.abs(y - Math.floor(t.y)) + 1);
      }
    }
    t.quarantine = { gx: Math.floor(t.x), gy: Math.floor(t.y), radius };
    this._refreshFlags();
    return { ok: true, cost };
  }

  cleanupCost(t) {
    return Math.round(THREAT_RULES.CLEANUP_PER_TILE * t.contaminated.length * this._priceIndex());
  }

  /** Descontamina la zona de una plaga. Si el foco sigue vivo, volverá a contaminar. */
  cleanup(id) {
    const t = this.find(id);
    if (!t) return { ok: false, reason: 'La amenaza ya no está activa' };
    if (!t.contaminated.length) return { ok: false, reason: 'No hay casillas contaminadas' };
    const cost = this.cleanupCost(t);
    if (!this._pay(t, cost, 'Equipo de limpieza y descontaminación')) return { ok: false, reason: `Faltan fondos del Estado: cuesta $${cost.toLocaleString()}` };
    // Con el foco vivo queda la casilla de origen
    t.contaminated = t.health > 0 ? [keyOf(Math.floor(t.x), Math.floor(t.y))] : [];
    const ev = t.health <= 0 ? this._resolve(t, 'contained') : null;
    this._refreshFlags();
    return { ok: true, cost, resolved: !!ev, event: ev };
  }

  _nearService(t, serviceId) {
    if (!serviceId) return false;
    const def = CONFIG.BUILDINGS[serviceId];
    const radius = ((def && def.radius) || 7) * SCALE;
    return this.grid.rootsOf(serviceId).some(({ gx, gy }) => Math.abs(gx - t.x) + Math.abs(gy - t.y) <= radius);
  }

  teamCost(t, teamId) {
    const team = RESPONSE_TEAMS[teamId];
    if (!team) return null;
    const discount = this._nearService(t, team.nearService) ? 1 - THREAT_RULES.SERVICE_DISCOUNT : 1;
    return Math.round(team.cost * t.size * discount * this._priceIndex());
  }

  /** Envía un equipo. El adecuado neutraliza la criatura; otro solo la debilita. */
  sendTeam(id, teamId) {
    const t = this.find(id);
    if (!t) return { ok: false, reason: 'La amenaza ya no está activa' };
    if (t.health <= 0) return { ok: false, reason: 'La criatura ya está neutralizada: falta limpiar la zona' };
    const team = RESPONSE_TEAMS[teamId];
    if (!team) return { ok: false, reason: 'Equipo desconocido' };
    const cost = this.teamCost(t, teamId);
    if (!this._pay(t, cost, `${team.name} contra criaturas`)) return { ok: false, reason: `Faltan fondos del Estado: cuesta $${cost.toLocaleString()}` };
    t.teamsTried.push(teamId);
    const right = THREAT_TYPES[t.type].team === teamId;
    t.health = Math.max(0, t.health - (right ? 100 : THREAT_RULES.WRONG_TEAM_DAMAGE));
    let ev = null;
    if (t.health <= 0 && !t.contaminated.length) ev = this._resolve(t, 'contained');
    else if (t.health <= 0) this._refreshFlags();
    return { ok: true, cost, right, neutralized: t.health <= 0, resolved: !!ev, event: ev };
  }

  // ---------------------------------------------------------------------------
  // Efectos en la ciudad y guardado
  // ---------------------------------------------------------------------------

  /** Felicidad que resta el miedo a las criaturas libres. */
  happinessPenalty() {
    let p = 0;
    for (const t of this.active) {
      if (t.health > 0) p += 3 * t.size;
      p += Math.min(6, t.contaminated.length / 15);
    }
    return Math.min(20, p);
  }

  /** Resumen legible para la interfaz. */
  describe(t) {
    const type = THREAT_TYPES[t.type];
    return {
      ...t,
      sizeName: SIZE_NAMES[t.size],
      nature: type.nature,
      originText: this._originText(t),
      // Neutralizada ya no daña (solo su zona sigue cerrada hasta limpiarla)
      dailyDamage: t.health > 0 ? Math.round(this.dailyDamage(t)) : 0,
      buildingsHit: this.affectedRoots(t).length,
      buildingsClosed: this.lockedRoots(t).size,
      ruins: this.ruinsCaused(t),
      daysToRegion: Math.max(0, THREAT_RULES.REGION_AFTER_DAYS - t.daysFree),
      regionCost: Math.round(THREAT_RULES.REGION_COST * t.size * this._priceIndex()),
    };
  }

  serialize() {
    return {
      nextId: this.nextId,
      active: this.active.map((t) => ({ ...t, contaminated: [...t.contaminated], teamsTried: [...t.teamsTried] })),
      history: this.history.slice(0, 15),
    };
  }

  deserialize(data) {
    if (!data) return;
    this.nextId = data.nextId || 1;
    this.active = Array.isArray(data.active)
      ? data.active.filter((t) => THREAT_TYPES[t.type]).map((t) => ({ contaminated: [], teamsTried: [], spent: 0, ...t }))
      : [];
    this.history = Array.isArray(data.history) ? data.history : [];
  }
}
