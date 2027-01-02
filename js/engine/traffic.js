/**
 * TRÁFICO ANIMADO (solo visual, no se guarda)
 * Coches por el carril derecho de las carreteras de 2×2 y peatones por las aceras. Avanzan de un
 * tramo al siguiente siguiendo las conexiones de cada tramo (roadMask) y giran al azar en los
 * cruces. La cantidad crece con la red de carreteras y la población. Cada agente lleva su tipo de
 * vehículo o de peatón, su sentido de marcha y su paso, que los motores dibujan en pixel art
 * (pixel/vehicle-art.js). Los coches que pasan ante una parcela con sitio pueden entrar a aparcar (parking.js);
 * mientras tanto no cuentan como tráfico. Los peatones dan media vuelta y corren si ven un peligro (dangers.js). Con mal tiempo sale menos gente, y nadie entra en una calle inundada. En los cruces, coches y peatones respetan los semáforos (signals.js).
 */

import { CONFIG } from '../game/config.js';
import { IsoMath } from './iso.js';
import { REPAIR } from '../game/repairs.js';
import { refreshAccess } from './road-access.js';
import { Parking } from './parking.js';
import { clock, hasSignals, lightOf, redLeft } from './signals.js';
import { VEHICLES, WALKERS, WALK_FRAMES, pick, dirOf } from './pixel/vehicle-art.js';
import { dangerAt, besideShaky } from './dangers.js';
import { ACTS } from './pixel/people-art.js';

const DIRS = [
  { bit: 1, dx: 0, dy: -1 },
  { bit: 2, dx: 1, dy: 0 },
  { bit: 4, dx: 0, dy: 1 },
  { bit: 8, dx: -1, dy: 0 },
];
const CAR_COLORS = ['#ef4444', '#3b82f6', '#d1d5db', '#f8fafc', '#475569', '#166534', '#1e3a8a', '#9f1239', '#f97316'];
const CAR_SPEED = 0.9; // tramos por segundo
const WALK_SPEED = 0.22;
const CAR_LANE = 0.3; // desplazamiento del carril desde el centro del tramo (en casillas): mitad del carril derecho
const SIDEWALK = 0.84; // desplazamiento de la acera
const TURN_R = 0.35; // parte del tramo, a cada lado del cruce, en la que se traza la curva
const TURN_SLOW = 0.65; // los coches frenan al girar
const KEEP = 0.78; // distancia (en casillas) a la que un coche se queda del de delante
const LINE = 0.325; // dónde se detiene un coche, en parte del tramo: con el morro en la línea, antes de la cebra
const KERB = 0.6; // del centro del tramo al bordillo, en casillas
const HURRY = 1.35; // en la cebra se camina más deprisa
const FLEE = 2.3; // veces más deprisa que se corre al huir
const AFRAID = 2.5; // segundos que se sigue corriendo cuando el peligro ya queda lejos
const GAZE = ['lookup', 'point', 'photo', 'lookup', 'phone', 'watch']; // gestos de quien se para a mirar
const FED_UP = 7; // segundos parado tras los que deja de esperar: nadie se queda atascado para siempre

/** Sentido de salida de un tramo: seguir o girar; dar la vuelta solo si no hay otra salida. */
function choose(mask, dx, dy) {
  let options = DIRS.filter((d) => (mask & d.bit) && !(d.dx === -dx && d.dy === -dy));
  if (!options.length) options = DIRS.filter((d) => d.dx === -dx && d.dy === -dy);
  return options[Math.floor(Math.random() * options.length)];
}

/**
 * Punto de la curva al pasar de la marcha `a` a la `b` en el cruce (cx, cy); u va de 0 (antes)
 * a 1 (después). `lane` es la distancia al centro, a la derecha del sentido de marcha.
 */
export function turnPoint(cx, cy, a, b, lane, u, w = CONFIG.MAP.ROAD_WIDTH) {
  const r = w * TURN_R;
  const la = { x: -a.dy * lane, y: a.dx * lane };
  const lb = { x: -b.dy * lane, y: b.dx * lane };
  const p0 = { x: cx - a.dx * r + la.x, y: cy - a.dy * r + la.y };
  const p2 = { x: cx + b.dx * r + lb.x, y: cy + b.dy * r + lb.y };
  const same = a.dx === b.dx && a.dy === b.dy;
  const uturn = a.dx === -b.dx && a.dy === -b.dy;
  const p1 = same ? { x: cx + la.x, y: cy + la.y }
    : uturn ? { x: cx + a.dx * r, y: cy + a.dy * r }
      : { x: cx + la.x + lb.x, y: cy + la.y + lb.y }; // donde se cruzan los dos carriles
  const v = 1 - u;
  return {
    x: v * v * p0.x + 2 * v * u * p1.x + u * u * p2.x,
    y: v * v * p0.y + 2 * v * u * p1.y + u * u * p2.y,
  };
}

/**
 * Lo mismo para quien va por la acera: dobla en la esquina, sin atajar por la calzada. Por fuera cruza una cebra,
 * llega a la esquina y cruza la otra. `rate` iguala su paso al de la acera recta, porque el recorrido no mide lo mismo.
 */
function footTurn(cx, cy, a, b, lane, u, w) {
  if (a.dx === b.dx && a.dy === b.dy) return { ...turnPoint(cx, cy, a, b, lane, u, w), rate: 1 };
  if (a.dx === -b.dx && a.dy === -b.dy) return { ...turnPoint(cx, cy, a, b, lane, u, w), rate: 1 };
  const r = w * TURN_R;
  const corner = { x: cx + (-a.dy - b.dy) * lane, y: cy + (a.dx + b.dx) * lane };
  const side = r + (corner.x - cx) * a.dx + (corner.y - cy) * a.dy; // de donde empieza la curva a la esquina
  const [d, k] = u < 0.5 ? [a, (2 * u - 1) * side] : [b, (2 * u - 1) * side];
  return { x: corner.x + d.dx * k, y: corner.y + d.dy * k, rate: Math.min(6, r / Math.max(0.05, Math.abs(side))) };
}

/** Reparte los coches por bloques de 4×4 casillas; devuelve los que quedan a menos de un bloque de uno dado. */
const SLOW = 0.045; // s por fotograma: por debajo de 22 fps se calcula en todos
const LEAP = 12; // px lógicos: más lejos no ha andado, ha cambiado de sitio
function nearby(cars) {
  const cells = new Map();
  for (const c of cars) {
    const k = (c.px >> 2) * 1024 + (c.py >> 2);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(c);
  }
  return ({ px, py }) => {
    const out = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = cells.get(((px >> 2) + i) * 1024 + (py >> 2) + j);
      if (c) out.push(...c);
    }
    return out;
  };
}

export class Traffic {
  constructor() {
    this.agents = [];
    this.dangers = []; // lo que asusta ahora mismo (dangers.js)
    this.sights = []; // y lo que hace pararse a mirar
    this._roads = [];
    this._wet = new Set(); // tramos inundados
    this._scanAt = 0;
    this.parking = new Parking((type) => this._newCar(type));
    this._all = [];
    this._crossing = [];
    this._queue = [];
    this.junctions = []; // cruces con semáforo
  }

  /** Todo lo que se dibuja: calle y aparcamientos. */
  get vehicles() {
    const list = this._all;
    list.length = 0;
    for (const a of this.agents) list.push(a);
    for (const c of this.parking.cars) list.push(c);
    return list;
  }

  /** Lista de tramos (se repasa cada segundo; las carreteras cambian poco). */
  _scan(grid) {
    this._roads = [];
    this._wet.clear();
    const w = CONFIG.MAP.ROAD_WIDTH;
    const cut = new Set(this.dangers.flatMap((d) => (d.fall && d.fall.cut) || [])); // las que ocupan los bomberos
    const roads = [];
    for (let gy = 0; gy < grid.size; gy += w) {
      for (let gx = 0; gx < grid.size; gx += w) {
        const b = grid.tiles[gy][gx].building;
        if (!b || !b.isRoot || b.id !== 'road' || !b.roadMask) continue;
        let wet = grid.tiles[gy][gx].damage >= REPAIR.BROKEN || cut.has(`${gx},${gy}`); // una calle rota también está cortada
        for (let y = gy; y < gy + w; y++) for (let x = gx; x < gx + w; x++) wet = wet || grid.tiles[y][x].flooded;
        if (wet) this._wet.add(`${gx},${gy}`);
        else roads.push({ gx, gy });
      }
    }
    for (const r of roads) { const mask = this._mask(grid, r.gx, r.gy); if (mask) this._roads.push({ ...r, mask }); }
    this.junctions = this._roads.filter((r) => hasSignals(r.mask));
  }

  /** Un coche con su tipo y su color, sin sitio todavía. */
  _newCar(type = pick(VEHICLES, Math.random())) {
    return {
      kind: 'car', type, color: VEHICLES[type].color || CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], seed: Math.floor(Math.random() * 1000),
      speed: CAR_SPEED * (VEHICLES[type].speed || 1), side: 1, walk: 0, frame: 0, dir: 0, px: 0, py: 0, x: 0, y: 0, t: 0,
    };
  }

  _spawn(kind, grid) {
    let r = this._roads[Math.floor(Math.random() * this._roads.length)];
    // nadie aparece paseando junto a un peligro
    for (let k = 0; k < 4 && this.dangers.length && dangerAt(this.dangers, r.gx + 1, r.gy + 1, 2); k++) r = this._roads[Math.floor(Math.random() * this._roads.length)];
    const options = DIRS.filter((d) => r.mask & d.bit);
    const d = options[Math.floor(Math.random() * options.length)];
    const car = kind === 'car' ? this._newCar() : null;
    const type = car ? car.type : pick(WALKERS, Math.random());
    const w = CONFIG.MAP.ROAD_WIDTH;
    const ahead = this._mask(grid, r.gx + d.dx * w, r.gy + d.dy * w);
    const next = ahead < 0 ? d : choose(ahead, d.dx, d.dy);
    this.agents.push({
      kind, type, gx: r.gx, gy: r.gy, dx: d.dx, dy: d.dy, t: Math.random(),
      pdx: d.dx, pdy: d.dy, ndx: next.dx, ndy: next.dy, // tramo anterior y siguiente (para las curvas)
      side: Math.random() < 0.5 ? 1 : -1, // acera izquierda o derecha (peatones)
      color: car ? car.color : null,
      seed: Math.floor(Math.random() * 1000), // ropa y complementos del peatón
      speed: car ? car.speed : WALK_SPEED * (type === 'elder' ? 0.7 : type === 'child' ? 1.1 : 1),
      walk: Math.random() * 4, frame: 0, dir: 0, px: 0, py: 0, x: 0, y: 0,
    });
  }

  /** Peatones de más: los que entran en una casa ya no vuelven a salir. */
  get crowded() { return this.agents.filter((a) => a.kind === 'walker').length > (this.goal || 0); }

  /**
   * Alguien sale de un edificio a la calle: busca la acera más cercana a (u, v), en casillas, y lo pone a caminar.
   * Devuelve el peatón (aún dentro: `inside` lo tiene parado hasta que llegue) o null si no hay calle al lado.
   */
  join(grid, u, v, look, lookKey, inside) {
    if (this.agents.filter((a) => a.kind === 'walker').length >= (this.goal || 0) * 1.5 + 12) return null;
    const w = CONFIG.MAP.ROAD_WIDTH;
    let best = null;
    for (const [du, dv] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
      const gx = Math.floor((u + du) / w) * w;
      const gy = Math.floor((v + dv) / w) * w;
      const mask = this._mask(grid, gx, gy);
      if (mask < 0) continue;
      const cx = u - gx - w / 2;
      const cy = v - gy - w / 2;
      for (const d of DIRS) {
        if (!(mask & d.bit)) continue;
        const t = (cx * d.dx + cy * d.dy) / w;
        const off = -cx * d.dy + cy * d.dx; // a la derecha del sentido de marcha, positivo
        if (t < 0 || t > 0.6 || Math.abs(off) < 0.5) continue;
        if (!best || Math.random() < 0.5) best = { gx, gy, d, t, side: Math.sign(off) };
      }
    }
    if (!best) return null;
    const { d } = best;
    const type = look.child ? 'child' : look.old ? 'elder' : 'man';
    const a = {
      kind: 'walker', type, gx: best.gx, gy: best.gy, dx: d.dx, dy: d.dy, t: best.t, pdx: d.dx, pdy: d.dy, ndx: d.dx, ndy: d.dy, side: best.side,
      color: null, seed: Math.floor(Math.random() * 1000), look, lookKey, speed: WALK_SPEED * (look.old ? 0.7 : look.child ? 1.1 : 1),
      walk: 0, frame: 0, dir: 0, px: 0, py: 0, x: 0, y: 0, inside, nextStop: 6,
    };
    this._place(a, w, w / 2);
    this.agents.push(a);
    return a;
  }

  /** Salidas de un tramo (−1 si no hay calle). Las que dan a una calle inundada están cortadas. */
  _mask(grid, gx, gy) {
    const t = grid.getTile(gx, gy);
    const b = t && t.building;
    if (!b || !b.isRoot || b.id !== 'road') return -1;
    let mask = b.roadMask || 0;
    if (this._wet.size) {
      const w = CONFIG.MAP.ROAD_WIDTH;
      for (const d of DIRS) if (this._wet.has(`${gx + d.dx * w},${gy + d.dy * w}`)) mask &= ~d.bit;
    }
    return mask;
  }

  /** Media vuelta en el sitio, por la misma acera. */
  _turnBack(grid, a) {
    const w = CONFIG.MAP.ROAD_WIDTH;
    const [gx, gy] = [a.gx + a.dx * w, a.gy + a.dy * w];
    const mask = this._mask(grid, gx, gy);
    if (mask < 0 || !DIRS.some((d) => (mask & d.bit) && d.dx === -a.dx && d.dy === -a.dy)) return false;
    Object.assign(a, { gx, gy, dx: -a.dx, dy: -a.dy, t: 1 - a.t, side: -a.side, pdx: -a.ndx, pdy: -a.ndy, ndx: -a.pdx, ndy: -a.pdy });
    return true;
  }

  /** El susto de un peatón: mira si hay un peligro cerca, da media vuelta si iba hacia él y corre. */
  _fear(a, dt, grid) {
    if (a.shout > 0) a.shout -= dt;
    if (a.turned > 0) a.turned -= dt;
    const d = this.dangers.length ? dangerAt(this.dangers, a.px, a.py) : null;
    if (d) {
      if (!(a.scared > 0)) {
        a.arms = a.seed % 3 === 0; // unos corren con los brazos en alto
        if (a.seed % 2 === 0) a.shout = 1.8;
      }
      a.scared = AFRAID;
      a.fear = d;
    } else if (a.scared > 0) {
      a.scared -= dt;
      if (a.scared <= 0) { a.fear = null; a.turned = 0; }
    }
    a.run = a.scared > 0;
    if (a.turned > 0) return;
    const from = d || (a.run ? null : besideShaky(this.dangers, a.px, a.py));
    if (from && (from.x - a.px) * a.dx + (from.y - a.py) * a.dy > 0.05 && this._turnBack(grid, a)) a.turned = d ? 1.2 : 5;
  }

  /** ¿Se queda mirando algo? Cada cual con su gesto; uno de cada cuatro pasa de largo. */
  _gaze(a, dt) {
    const on = !a.run && !a.crossing && a.seed % 4 !== 3 && this.sights.some((s) => Math.hypot(s.x - a.px, s.y - a.py) < s.r);
    if (!on) {
      if (a.gaze) { a.gaze = null; a.frame = 0; }
      return false;
    }
    if (!a.gaze) { a.gaze = a.look && a.look.carry ? 'lookup' : GAZE[a.seed % GAZE.length]; a.gazing = a.seed % 8; }
    if (a.type === 'dog') { a.frame = 0; return true; } // espera quieto
    a.gazing += dt * ACTS[a.gaze].fps;
    a.frame = Math.floor(a.gazing) % ACTS[a.gaze].n;
    return true;
  }

  /** En un cruce: la salida que más aleja del peligro. */
  _away(mask, a, d) {
    const back = DIRS.filter((o) => (mask & o.bit) && !(o.dx === -a.dx && o.dy === -a.dy));
    const list = back.length ? back : DIRS.filter((o) => mask & o.bit);
    return list.reduce((best, o) => {
      const k = (a.px - d.x) * o.dx + (a.py - d.y) * o.dy;
      return !best || k > best.k ? { ...o, k } : best;
    }, null) || choose(mask, a.dx, a.dy);
  }

  /**
   * Un fotograma de tráfico. Con `alternate`, los coches y peatones se calculan uno sí y uno no, y entre medias se
   * dibujan a mitad de camino: el movimiento sigue siendo continuo y cuesta la mitad.
   */
  frame(grid, dt, population, hour, outing) {
    this._owed = (this._owed || 0) + dt;
    this.computed = false;
    if (this._halfway) {
      this._halfway = false;
      for (const list of [this.agents, this.parking.cars]) for (const a of list) if (a.tx !== undefined) { a.x = a.tx; a.y = a.ty; }
      if (dt < SLOW && !grid.accessStale) return;
    }
    const owed = Math.min(0.1, this._owed);
    this._owed = 0;
    const turn = this._turn = (this._turn || 0) + 1;
    for (const list of [this.agents, this.parking.cars]) for (const a of list) { a.fx = a.x; a.fy = a.y; a.fturn = turn; }
    this.update(grid, owed, population, hour, outing);
    this._halfway = this.computed = dt < SLOW;
    for (const list of [this.agents, this.parking.cars]) for (const a of list) {
      a.tx = a.x;
      a.ty = a.y;
      if (a.fturn !== turn || !this._halfway || a.inside || Math.abs(a.fx - a.x) + Math.abs(a.fy - a.y) > LEAP) continue;
      a.x = (a.fx + a.x) / 2;
      a.y = (a.fy + a.y) / 2;
    }
  }

  /** Avanza la animación `dt` segundos y calcula la posición en pantalla de cada agente. `outing` (0–1): cuánta gente deja salir el tiempo. */
  update(grid, dt, population = 0, hour = 0.3, outing = 1) {
    this._scanAt -= dt;
    if (this._scanAt <= 0 || grid.accessStale) {
      this._scan(grid);
      this._scanAt = 1;
      // las entradas de coches, solo cuando algo cambia (y cada 30 s por si acaso): repasar todo el mapa daba un tirón
      if (grid.accessStale || !this._access || this._accessOf !== grid || --this._accessIn <= 0) {
        this._access = refreshAccess(grid);
        this._accessOf = grid;
        this._accessIn = 30;
        this._syncIn = 0;
      }
      grid.accessStale = false;
      if (!(this._syncIn-- > 0)) { // obras acabadas, cierres o mejoras: se notan a los pocos segundos
        this.parking.sync(this._access, hour);
        this._syncIn = 3;
      }
    }
    clock.time += dt;
    const n = this._roads.length;
    const cars = n < 2 ? 0 : Math.round(Math.min(45, n / 3) * (0.3 + 0.7 * outing));
    const walkers = n < 2 || population <= 0 ? 0 : Math.ceil(Math.min(60, Math.round(n * 0.9), population / 4) * outing);
    this.goal = walkers;
    const count = (kind) => this.agents.filter((a) => a.kind === kind).length;
    // los coches que faltan salen, si pueden, de los aparcamientos
    const onRoad = count('car');
    if (onRoad < cars && (!this.parking.cars.length || onRoad < cars * 0.6 || Math.random() < dt * 0.25)) this._spawn('car', grid);
    // la mitad larga aparece por la calle; el resto sale de las casas y los locales (city-life.js) o llega poco a poco
    const on = count('walker');
    if (on < walkers * 0.6 || (on < walkers && Math.random() < dt * 0.4)) this._spawn('walker', grid);

    const w = CONFIG.MAP.ROAD_WIDTH;
    const half = w / 2;
    const lane = nearby(this.agents.filter((a) => a.kind === 'car')); // cada coche mira solo a los de alrededor
    const busy = this.parking.cars.filter((c) => c.state !== 'parked'); // los que entran o salen también cortan el paso
    this._crossing = this.agents.filter((a) => a.crossing && !a.inside);
    this._queue = this.agents.filter((a) => a.waiting && !a.inside); // esperan en la acera a que se ponga en verde
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (a.inside && !a.dead) { // está dentro de un edificio (city-life.js); si nadie lo reclama, vuelve a la acera
        a.insideFor = (a.insideFor || 0) + dt;
        if (a.insideFor < 90) continue;
        a.inside = null;
      }
      a.insideFor = 0;
      if (a.nextStop > 0) a.nextStop -= dt;
      if (a.kind === 'walker' && (this.dangers.length || a.scared > 0 || a.shout > 0)) this._fear(a, dt, grid);
      if (a.kind === 'walker' && (this.sights.length || a.gaze) && a.px !== undefined && this._gaze(a, dt)) continue;
      const turningNow = (a.t > 1 - TURN_R && (a.ndx !== a.dx || a.ndy !== a.dy))
        || (a.t < TURN_R && (a.pdx !== a.dx || a.pdy !== a.dy));
      const before = a.t;
      const { gx, gy, dx, dy, pdx, pdy, ndx, ndy } = a;
      a.t += dt * a.speed * (a.kind === 'car' ? (turningNow ? TURN_SLOW : 1) * this._pace(a, lane(a), busy, dt, grid) : (a.rate || 1) * (a.run ? FLEE : a.crossing ? HURRY : 1));
      if (a.kind === 'car' && this.parking.invite(a, before, a.t, hour)) { this.agents.splice(i, 1); continue; }
      while (a.t >= 1) {
        a.t -= 1;
        a.gx += a.dx * w;
        a.gy += a.dy * w;
        const mask = this._mask(grid, a.gx, a.gy);
        if (mask < 0) { a.dead = true; break; }
        // En el tramo nuevo: tomar el sentido ya elegido (si sigue abierto) y elegir el siguiente
        const d = DIRS.find((o) => o.dx === a.ndx && o.dy === a.ndy && (mask & o.bit)) || choose(mask, a.dx, a.dy);
        a.pdx = a.dx;
        a.pdy = a.dy;
        a.dx = d.dx;
        a.dy = d.dy;
        const ahead = this._mask(grid, a.gx + d.dx * w, a.gy + d.dy * w);
        // quien huye, y los coches que se acercan a un peligro, tiran por la calle que más aleja
        const risk = !this.dangers.length ? null : a.kind === 'car' ? dangerAt(this.dangers, a.px, a.py, 6) : a.fear;
        const next = ahead < 0 ? d : risk ? this._away(ahead, a, risk) : choose(ahead, d.dx, d.dy);
        a.ndx = next.dx;
        a.ndy = next.dy;
      }
      if (a.dead || this._mask(grid, a.gx, a.gy) < 0) {
        this.agents.splice(i, 1);
        continue;
      }
      const [x0, y0] = [a.px, a.py];
      this._place(a, w, half);
      if (a.kind !== 'car') {
        a.waiting = !this._mayWalk(grid, a, x0, y0) && !a.run; // huyendo no se espera al semáforo
        if (a.waiting) {
          Object.assign(a, { t: before, gx, gy, dx, dy, pdx, pdy, ndx, ndy }); // también el tramo, si cambió en este paso
          this._place(a, w, half);
          a.frame = 0;
          continue;
        }
        a.walk += dt * 10 * a.speed / WALK_SPEED * (a.run ? 1.6 : 1);
        a.frame = Math.floor(a.walk) % WALK_FRAMES;
      }
    }
    if (this.agents.length > cars + walkers * 1.6 + 36) this.agents.length = Math.round(cars + walkers * 1.6);
    const street = { hour, walkers: this.agents.filter((a) => a.kind === 'walker'), cars: this.agents.filter((a) => a.kind === 'car'), full: onRoad > cars + 6 };
    for (const c of this.parking.update(dt, street)) {
      if (this._mask(grid, c.gx, c.gy) < 0) continue; // quitaron la calle mientras salía
      const ahead = this._mask(grid, c.gx + c.dx * w, c.gy + c.dy * w);
      const bit = DIRS.find((d) => d.dx === c.dx && d.dy === c.dy).bit;
      if (ahead >= 0 && !(ahead & bit)) { const next = choose(ahead, c.dx, c.dy); c.ndx = next.dx; c.ndy = next.dy; }
      this._place(c, w, half);
      this.agents.push(c);
    }
  }

  /** Lado de un cruce con semáforo en el que está un punto: sobre qué calle ('u' o 'v'), o null si pisa acera. */
  _armAt(grid, x, y) {
    const w = CONFIG.MAP.ROAD_WIDTH;
    const gx = Math.floor(x / w) * w;
    const gy = Math.floor(y / w) * w;
    const mask = this._mask(grid, gx, gy);
    if (!hasSignals(mask)) return null;
    const [rx, ry] = [x - gx - w / 2, y - gy - w / 2];
    const onV = Math.abs(rx) < KERB && Math.abs(ry) >= KERB && mask & (ry < 0 ? 1 : 4); // cruza la calle que corre por v
    const onU = Math.abs(ry) < KERB && Math.abs(rx) >= KERB && mask & (rx < 0 ? 8 : 2);
    return onV ? { gx, gy, axis: 'v' } : onU ? { gx, gy, axis: 'u' } : null;
  }

  /** ¿Puede dar este paso el peatón que viene de (x0, y0)? Solo baja a la calzada si le da tiempo a cruzarla. */
  _mayWalk(grid, a, x0, y0) {
    const arm = this._armAt(grid, a.px, a.py);
    const was = a.crossing;
    a.crossing = !!arm;
    if (arm && !was && Math.hypot(a.px - x0, a.py - y0) < 0.3) {
      const need = (KERB * 2) / (a.speed * HURRY * CONFIG.MAP.ROAD_WIDTH);
      if (redLeft(arm.gx, arm.gy, arm.axis) < need + 0.3) { a.crossing = false; return false; }
    }
    // en fila detrás de quien ya espera, sin subirse encima
    return !!arm || !this._queue.some((o) => o !== a && o.dx === a.dx && o.dy === a.dy && o.side === a.side
      && Math.hypot(o.px - a.px, o.py - a.py) < 0.2 && ((o.px - a.px) * a.dx + (o.py - a.py) * a.dy > 0.02 || (a.waiting && o.seed < a.seed && Math.hypot(o.px - a.px, o.py - a.py) <= 0.02)));
  }

  /** Cruce al que llega un coche: { gx, gy, mask } o null si lo que viene es un tramo normal. */
  _junction(grid, a) {
    if (a.t >= 0.5) return null;
    const w = CONFIG.MAP.ROAD_WIDTH;
    const [gx, gy] = [a.gx + a.dx * w, a.gy + a.dy * w];
    const mask = this._mask(grid, gx, gy);
    return hasSignals(mask) ? { gx, gy, mask } : null;
  }

  /** Ritmo de un coche (0–1): se para tras el que va delante, en rojo, ante quien cruza y en los cruces ocupados. */
  _pace(a, cars, busy, dt, grid) {
    if (this.sights.some((s) => s.cars && Math.hypot(s.x - a.px, s.y - a.py) < s.cars)) { a.held = true; return 0; } // el conductor también mira
    let gap = 9;
    let leader = null;
    const near = (o, d) => { if (d < gap) { gap = d; leader = o; } };
    const [dx, dy] = [a.dx, a.dy];
    const turns = a.t > 0.2 && (a.ndx !== dx || a.ndy !== dy); // va a doblar: también mira la cola de la calle a la que sale
    const look = (o, same) => {
      if (o === a) return;
      const [x, y] = [o.px - a.px, o.py - a.py];
      const d = x * dx + y * dy;
      if (same && (o.dx !== dx || o.dy !== dy)) {
        if (!turns || o.dx !== a.ndx || o.dy !== a.ndy) return;
        const e = x * a.ndx + y * a.ndy;
        if (d > -0.05 && e >= 0 && d + e > 0.05 && d + e < 1.3 && d < 1.2) near(o, d + e);
        return;
      }
      // si dos se juntan al salir de un cruce, pasa primero el de número más bajo
      if ((d > 0.05 || (d > -0.05 && a.seed > o.seed)) && d < 1.3 && Math.abs(x * dy) + Math.abs(y * dx) < (same ? 0.15 : 0.32)) near(o, d);
    };
    for (const o of cars) look(o, true);
    for (const o of busy) look(o, false);
    let k = Math.max(0, Math.min(1, (gap - KEEP) / 0.4));
    // peatones en la cebra: se les deja pasar, también a los que aún se acercan al carril
    if (this._crossing.some((o) => {
      const [x, y] = [o.px - a.px, o.py - a.py];
      const d = x * dx + y * dy;
      const side = y * dx - x * dy;
      const coming = side * (o.dy * dx - o.dx * dy) < 0;
      return d > 0.25 && d < 0.95 && Math.abs(side) < (coming ? 0.7 : 0.3);
    })) k = 0;
    a.held = !!(leader && leader.held && k < 0.05); // en la cola de un semáforo se espera lo que haga falta
    const j = this._junction(grid, a);
    const line = (LINE - a.t) * CONFIG.MAP.ROAD_WIDTH; // casillas hasta la línea de detención
    if (j && line > -0.05 && line < 1.4) {
      const light = lightOf(j.gx, j.gy, dx ? 'u' : 'v');
      if (light === 'red' || (light === 'amber' && line > 0.5)) {
        k = Math.min(k, Math.max(0, line) / 0.4);
        a.held = k < 0.05 || a.held;
        a.stuck = 0;
        return k;
      }
      if (line < 0.12 && this._boxed(a, j, cars, light)) k = 0;
    }
    if (a.held) { a.stuck = 0; return k; }
    a.stuck = k < 0.05 ? (a.stuck || 0) + dt : Math.max(0, (a.stuck || 0) - dt * 3);
    return a.stuck > FED_UP ? 0.5 : k;
  }

  /** En verde, pero sin sitio: alguien cruza por medio o la calle de salida está llena. No se bloquea el cruce. */
  _boxed(a, j, cars, light) {
    const [cx, cy] = [j.gx + CONFIG.MAP.ROAD_WIDTH / 2, j.gy + CONFIG.MAP.ROAD_WIDTH / 2];
    const left = (o) => o.ndx === o.dy && o.ndy === -o.dx; // girará a la izquierda, por delante de quien viene de frente
    return cars.some((o) => {
      if (o === a) return false;
      const [x, y] = [o.px - cx, o.py - cy];
      if (o.dx === a.ndx && o.dy === a.ndy && (o.held || o.stuck > 0.5)) { // parado justo a la salida
        const e = x * a.ndx + y * a.ndy;
        if (e > 0.1 && e < 1.75 && Math.abs(x * a.ndy) + Math.abs(y * a.ndx) < 0.5) return true;
      }
      // a la izquierda se cede a quien viene de frente; en ámbar se termina el giro, así nadie espera para siempre
      if (light === 'green' && left(a) && o.dx === -a.dx && o.dy === -a.dy && !left(o) && !o.held && o.t < 0.5 && Math.abs(x * a.dy) + Math.abs(y * a.dx) < 0.5) {
        const far = x * a.dx + y * a.dy;
        if (far > 0.3 && far < 1.7) return true;
      }
      if ((o.dx === a.dx && o.dy === a.dy) || Math.abs(x) > 0.8 || Math.abs(y) > 0.8) return false;
      if (o.dx === -a.dx && o.dy === -a.dy) return o.t > 0.5 && (left(a) || left(o));
      return true;
    });
  }

  /** Posición del agente: centro del tramo + avance hacia el siguiente + carril, con curva cerca de los cruces. */
  _place(a, w, half) {
    const lane = a.kind === 'car' ? CAR_LANE : SIDEWALK * a.side;
    const cur = { dx: a.dx, dy: a.dy };
    let px = a.gx + half + a.dx * w * a.t + -a.dy * lane;
    let py = a.gy + half + a.dy * w * a.t + a.dx * lane;
    let heading = cur;
    const turn = a.kind === 'car' ? turnPoint : footTurn;
    a.rate = 1;
    if (a.t < TURN_R) {
      const prev = { dx: a.pdx, dy: a.pdy };
      ({ x: px, y: py, rate: a.rate } = turn(a.gx + half, a.gy + half, prev, cur, lane, 0.5 + a.t / (2 * TURN_R), w));
    } else if (a.t > 1 - TURN_R) {
      const next = { dx: a.ndx, dy: a.ndy };
      const u = (a.t - (1 - TURN_R)) / (2 * TURN_R);
      ({ x: px, y: py, rate: a.rate } = turn(a.gx + half + a.dx * w, a.gy + half + a.dy * w, cur, next, lane, u, w));
      if (u >= 0.5) heading = next;
    }
    const iso = IsoMath.gridToIso(px, py);
    a.x = iso.x;
    a.y = iso.y;
    a.px = px; // posición en casillas: los motores ordenan por px + py con los edificios
    a.py = py;
    a.dir = dirOf(heading.dx, heading.dy);
  }
}
