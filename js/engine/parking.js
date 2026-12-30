/**
 * APARCAMIENTOS VIVOS (solo visual, no se guarda)
 *
 * Los coches de la calle entran en las parcelas que tienen plazas, aparcan, sus ocupantes bajan y hacen vida en el
 * edificio (city-life.js) y, al volver, sacan el coche y se reincorporan al carril. Dónde están las plazas y por dónde
 * se entra lo dice parking-plan.js; qué edificio da a qué carril, road-access.js.
 *
 * Un coche pasa por: 'in' (entrando) → 'parked' → 'out' (saliendo). Mientras está aparcado, `crew` cuenta quién va:
 * 'arrive' (van a bajar), 'visit' (andan por la parcela), 'away' (dentro o en otra parte), 'call' (alguien viene a por
 * él) y 'aboard' (listos para irse). Si la parcela no se ve de cerca nadie dibuja a la gente y basta con el reloj.
 */

import { IsoMath } from './iso.js';
import { dirOf } from './pixel/vehicle-art.js';
import { wayIn } from './pixel/parking-plan.js';
import { RUN_UP } from './road-access.js';
import { isShut, isDark } from '../game/hours.js';

const LANE = 0.3; // el mismo carril que usa traffic.js
const MAX_PARKED = 220;
const FITS = new Set(['compact', 'sedan', 'hatch', 'suv', 'taxi', 'pickup']);
const IN_SPEED = 1.0; // casillas por segundo dentro de la parcela
const BACK_SPEED = 0.6;
const PATIENCE = 5; // lo que espera, como mucho, a que se despeje la acera o el carril
const STREET_SIDE = 0.22; // centro de la acera de la calle, desde el borde de la parcela
const SECOND = 1 / 40; // un segundo, en parte del día

/**
 * Ocupación de día y de noche, cuánto se quedan (segundos, con días de 40) y cuántos bajan de cada coche.
 * Nadie se queda más de una jornada: así se nota quién trabaja de día y quién duerme en casa.
 */
const HOME = [0.35, 0.9, 14, 28, 2];
const SHOP = [0.6, 0.3, 5, 12, 2];
const WORK = [0.75, 0.15, 16, 28, 1];
const CARE = [0.6, 0.4, 8, 18, 2];
const USE = {
  residential_low: HOME, residential_tiny: HOME, residential_high: HOME, residential_social: HOME,
  commercial_store: SHOP, commercial_super: SHOP,
  service_hospital: CARE, service_police: CARE, transit_bus_terminal: CARE, service_fire: [0.8, 0.5, 20, 40, 1], service_university: [0.8, 0.1, 12, 24, 2],
};
const useOf = (id) => USE[id] || WORK;

/** Línea con las esquinas redondeadas, en puntos seguidos: [{ x, y, s }], con s la distancia recorrida. */
export function smoothPath(points, radius = 0.3) {
  const pts = points.filter((p, i) => i === 0 || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 1e-6);
  const raw = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(radius, la / 2, lc / 2);
    const p = [b[0] + ((a[0] - b[0]) * r) / la, b[1] + ((a[1] - b[1]) * r) / la];
    const q = [b[0] + ((c[0] - b[0]) * r) / lc, b[1] + ((c[1] - b[1]) * r) / lc];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      raw.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]);
    }
  }
  raw.push(pts[pts.length - 1]);
  const out = [];
  let s = 0;
  raw.forEach(([x, y], i) => {
    if (i) { const d = Math.hypot(x - out[out.length - 1].x, y - out[out.length - 1].y); if (d < 1e-6) return; s += d; }
    out.push({ x, y, s });
  });
  return out;
}

/** Punto y sentido a la distancia `s` de una línea. */
export function alongPath(path, s) {
  let i = 1;
  while (i < path.length - 1 && path[i].s < s) i++;
  const [a, b] = [path[i - 1], path[i]];
  const t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  return { x: a.x + dx * t, y: a.y + dy * t, dx: Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, dy: Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0 };
}

/** Tramo y fracción que corresponden a una coordenada del carril (traffic.js cuenta desde el centro del tramo). */
function onRoad(lane, shift) {
  const o = lane.along + shift;
  const back = o < 0 ? 1 : o >= 2 ? -1 : 0;
  return { gx: lane.gx - lane.dx * 2 * back, gy: lane.gy - lane.dy * 2 * back, t: o / 2 + back };
}

export class Parking {
  /** @param {(type: string) => object} create coche nuevo del tráfico, con su color y su velocidad */
  constructor(create, random = Math.random) {
    this.create = () => create([...FITS][Math.floor(random() * FITS.size)]);
    this.random = random;
    this.lots = new Map();
    this.cars = [];
    this.gates = new Map(); // «gx,gy,dx,dy» → entradas de ese carril
    this.time = 0;
  }

  // --- parcelas --------------------------------------------------------------

  /** Pone al día las parcelas con plazas; las que no han cambiado conservan sus coches. */
  sync(lots, hour) {
    const spots = [...lots.values()].reduce((n, l) => n + l.plan.bays.length, 0);
    this.fill = Math.min(1, MAX_PARKED / Math.max(1, spots * 0.7));
    const old = this.lots;
    this.lots = new Map();
    this.gates.clear();
    const keep = new Set();
    for (const [key, l] of lots) {
      const { b } = l;
      const sig = [b.id, l.mode, l.closed, b.rotation || 0, b.level || 1, b.variant, l.plan.bays.length, b.construction ? 1 : 0].join('|');
      const was = old.get(key);
      let lot;
      if (was && was.sig === sig) { lot = Object.assign(was, { b }); } else {
        lot = { ...l, sig, use: useOf(b.id), next: this.random() * 2, busy: null };
        lot.bays = l.plan.bays.map((bay) => this._bay(lot, bay)).filter(Boolean);
        if (!b.construction) this._settle(lot, hour);
      }
      if (!lot.bays.length) continue;
      this.lots.set(key, lot);
      keep.add(lot);
      for (const bay of lot.bays) {
        const { lane } = bay;
        const at = onRoad(lane, -RUN_UP);
        const k = `${at.gx},${at.gy},${lane.dx},${lane.dy}`;
        if (!this.gates.has(k)) this.gates.set(k, []);
        const list = this.gates.get(k);
        let gate = list.find((g) => g.lot === lot && Math.abs(g.t - at.t) < 0.01);
        if (!gate) list.push(gate = { lot, t: at.t, bays: [] });
        gate.bays.push(bay);
      }
    }
    this.cars = this.cars.filter((c) => keep.has(c.lot));
  }

  /** Recorridos de una plaza en casillas del mapa: de entrada y de salida. */
  _bay(lot, bay) {
    const lane = lot.lane(bay);
    if (!lane) return null;
    const uv = ([f, l]) => (lot.front === 'u' ? [lot.gx + f, lot.gy + l] : [lot.gx + l, lot.gy + f]);
    const { dx, dy } = lane;
    const s = dx + dy;
    const street = (c) => (dx ? [c, lane.gy + 1 + dx * LANE] : [lane.gx + 1 - dy * LANE, c]);
    const world = wayIn(lot.plan, bay, lot.mode).map(uv);
    const enter = smoothPath([street(lane.c - s * RUN_UP), street(lane.c), ...world]);
    const n = world.length - 1;
    let leave;
    if (n < 2) leave = { back: enter.slice().reverse().map((p) => ({ x: p.x, y: p.y, s: enter[enter.length - 1].s - p.s })), join: onRoad(lane, -RUN_UP) };
    else {
      // marcha atrás hasta el pasillo, con la cola hacia el fondo, y luego de frente a la calle
      const [end, corner, before] = [world[n], world[n - 1], world[n - 2]];
      const len = Math.hypot(corner[0] - before[0], corner[1] - before[1]) || 1;
      const turn = [corner[0] + ((corner[0] - before[0]) / len) * 0.32, corner[1] + ((corner[1] - before[1]) / len) * 0.32];
      leave = {
        back: smoothPath([end, corner, turn], 0.26),
        ahead: smoothPath([turn, ...world.slice(0, n - 1).reverse(), street(lane.c), street(lane.c + s * RUN_UP)]),
        join: onRoad(lane, RUN_UP),
      };
    }
    // por dónde cruza la acera de la calle, y dónde bajan los ocupantes (tras el coche, del lado del pasillo)
    const [ex, ey] = world[0];
    const nose = alongPath(enter, enter[enter.length - 1].s);
    return { ...bay, lane, enter, leave, edge: [ex, ey], step: [nose.x - nose.dx * 0.44, nose.y - nose.dy * 0.44], at: [nose.x, nose.y], nose, car: null };
  }

  /** Cuántas plazas deberían estar ocupadas a esta hora. */
  _goal(lot, hour) {
    const { b, use } = lot;
    if (b.closed || b.suspended || b.construction || (b.health !== undefined && b.health < 40)) return 0;
    if (this._closing(lot, hour)) return 0;
    return lot.bays.length * use[isDark(hour) ? 1 : 0] * this.fill;
  }

  /** ¿Está cerrado o a punto de cerrar? Cuantos más coches quedan, antes empiezan a irse. */
  _closing(lot, hour) {
    const cars = lot.bays.filter((b) => b.car).length;
    return isShut(lot.b.id, hour, lot.b) || isShut(lot.b.id, (hour + (2 + cars * 0.6) * SECOND) % 1, lot.b);
  }

  /** Los que ya estaban cuando aparece la parcela. */
  _settle(lot, hour) {
    const goal = this._goal(lot, hour);
    const free = lot.bays.slice().sort(() => this.random() - 0.5);
    for (const bay of free.slice(0, Math.round(goal + this.random() - 0.5))) {
      const car = this.make(lot, bay);
      if (bay.sink) car.inside = 'garaje';
      Object.assign(car, { state: 'parked', crew: 'away', until: this.time + 4 + this.random() * lot.use[3] });
      this._put(car, { x: bay.at[0], y: bay.at[1], dx: bay.nose.dx, dy: bay.nose.dy });
      this.cars.push(car);
    }
  }

  make(lot, bay, from = null) {
    const a = from || this.create();
    bay.car = a;
    return Object.assign(a, { lot, bay, inside: null, s: 0, wait: 0, born: this.time });
  }

  // --- entrar ------------------------------------------------------------------

  /** Un coche de la calle acaba de pasar de t0 a t1: ¿entra aquí? Si sí, deja de ser del tráfico. */
  invite(a, t0, t1, hour) {
    if (!FITS.has(a.type) || a.nextStop > 0) return false;
    const list = this.gates.get(`${a.gx},${a.gy},${a.dx},${a.dy}`);
    if (!list) return false;
    for (const g of list) {
      if (!(t0 < g.t && t1 >= g.t)) continue;
      if ((g.t < 0.35 && (a.pdx !== a.dx || a.pdy !== a.dy)) || (g.t > 0.65 && (a.ndx !== a.dx || a.ndy !== a.dy))) continue; // viene de una curva
      const { lot } = g;
      if (lot.busy || lot.bays.some((b) => b.car && b.car.state === 'out')) continue; // primero salen
      const free = g.bays.filter((b) => !b.car);
      const goal = this._goal(lot, hour);
      const used = lot.bays.filter((b) => b.car).length;
      if (!free.length || goal <= 0 || this.random() > (used < goal ? 0.9 : 0.1)) continue;
      // de las libres, la del fondo del pasillo o cualquiera
      const bay = free[Math.floor(this.random() * free.length)];
      this.make(lot, bay, a);
      Object.assign(a, { state: 'in', speedNow: a.speed * 2 });
      lot.busy = a;
      this.cars.push(a);
      return true;
    }
    return false;
  }

  // --- avance --------------------------------------------------------------------

  /**
   * @param {object} street { hour, walkers, cars, crowded } peatones y coches de la calle
   * @returns {Array} coches que vuelven al tráfico en este fotograma
   */
  update(dt, street) {
    this.time += dt;
    const back = [];
    for (const lot of this.lots.values()) this._manage(lot, dt, street);
    for (const c of this.cars) {
      if (c.state === 'in') this._drive(c, dt, street);
      else if (c.state === 'out') { if (this._pull(c, dt, street)) back.push(c); }
      else this._wait(c);
    }
    if (back.length) this.cars = this.cars.filter((c) => !back.includes(c));
    return back;
  }

  /** Quién se va: los que ya han hecho lo suyo y, si sobra gente para la hora que es, alguno más. */
  _manage(lot, dt, street) {
    lot.next -= dt;
    if (lot.next > 0) return;
    const closing = this._closing(lot, street.hour);
    lot.next = closing ? 0.3 : 0.8 + this.random() * 1.4;
    const cars = lot.bays.map((b) => b.car).filter((c) => c && c.state === 'parked');
    const goal = this._goal(lot, street.hour);
    const idle = cars.filter((c) => c.crew === 'away');
    const over = cars.length > goal + 0.5;
    const c = idle.find((q) => q.until <= this.time) || (over && idle.length && (closing || this.random() < 0.35) ? idle[0] : null);
    if (!c) return;
    if (street.full && !over) { c.until = this.time + 6 + this.random() * 8; return; }
    // recambio: si hay menos coches de los que tocan a esta hora, casi todos se quedan un rato más
    if (!over && this.random() < (cars.length < goal * 0.5 ? 1 : cars.length < goal * 0.8 ? 0.9 : 0.3)) { c.until = this.time + 8 + this.random() * lot.use[2]; return; }
    c.crew = 'call';
    c.since = this.time;
  }

  /** Aparcado: baja la gente, se espera y se sube. Si nadie dibuja la parcela, lo decide el reloj. */
  _wait(c) {
    const { lot } = c;
    if (c.crew === 'arrive' && this.time - c.since > 1.5) this._away(c);
    else if (c.crew === 'visit') {
      const left = c.riders.filter((r) => !r.dead && r.inside);
      if (!left.length || this.time - c.since > 110) {
        for (const r of left) r.dead = true;
        if (c.riders.every((r) => r.dead) && !c.leaving) this._away(c); // se quedan: es su casa o su trabajo
        else { c.crew = 'aboard'; c.since = this.time; }
        c.riders = [];
      }
    } else if (c.crew === 'call' && this.time - c.since > 1.5) { c.crew = 'aboard'; c.since = this.time; }
    if (c.crew === 'aboard' && this.time - c.since > 0.6 && !lot.busy) {
      Object.assign(c, { state: 'out', s: 0, wait: 0, phase: 'back', path: c.bay.leave.back, clear: false });
      lot.busy = c;
    }
  }

  _away(c) {
    const [, , a, b] = c.lot.use;
    Object.assign(c, { crew: 'away', leaving: false, until: this.time + a + this.random() * (b - a) });
  }

  /** ¿Hay alguien en la acera justo donde se cruza? */
  _walkerAt(bay, street) {
    const { lane } = bay;
    const x = bay.edge[0] + lane.dy * STREET_SIDE;
    const y = bay.edge[1] - lane.dx * STREET_SIDE;
    return street.walkers.some((w) => !w.inside && Math.abs(w.px - x) < (lane.dx ? 0.42 : 0.3) && Math.abs(w.py - y) < (lane.dx ? 0.3 : 0.42));
  }

  /** ¿Está libre el carril para incorporarse? Mira hacia atrás más que hacia delante. */
  _gap(bay, street) {
    const { lane } = bay;
    const [x, y] = lane.dx ? [lane.c, lane.gy + 1 + lane.dx * LANE] : [lane.gx + 1 - lane.dy * LANE, lane.c];
    return !street.cars.some((a) => {
      const d = (a.px - x) * lane.dx + (a.py - y) * lane.dy;
      const side = Math.abs((a.px - x) * lane.dy) + Math.abs((a.py - y) * lane.dx);
      return side < 0.3 && d > -1.7 && d < 1.1;
    });
  }

  _hold(c, dt, busy) {
    if (!busy || c.wait > PATIENCE) return false;
    c.wait += dt;
    c.speedNow = 0;
    return true;
  }

  _drive(c, dt, street) {
    const { bay } = c;
    const path = bay.enter;
    const total = path[path.length - 1].s;
    // frena antes de cruzar la acera si pasa alguien
    if (c.s > 0.25 && c.s < 0.55 && this._hold(c, dt, this._walkerAt(bay, street))) return;
    const left = total - c.s;
    const want = Math.max(0.16, Math.min(IN_SPEED, left * 1.8));
    c.speedNow += (want - c.speedNow) * Math.min(1, dt * 5);
    c.s = Math.min(total, c.s + c.speedNow * dt);
    this._put(c, alongPath(path, c.s), bay.sink ? Math.min(1, left / 0.55) : 1);
    if (c.lot.busy === c && c.s > 1.5 && bay.path.length > 2) c.lot.busy = null; // ya está dentro: puede entrar otro
    if (left > 0.004) return;
    if (c.lot.busy === c) c.lot.busy = null;
    Object.assign(c, { state: 'parked', crew: 'arrive', since: this.time, riders: [], leaving: false });
    this._put(c, { ...bay.nose, x: bay.at[0], y: bay.at[1] });
    if (bay.sink) { c.inside = 'garaje'; this._away(c); }
  }

  /** Sale de la plaza. Devuelve true cuando ya circula por el carril. */
  _pull(c, dt, street) {
    const { bay } = c;
    const { leave } = bay;
    c.inside = null;
    const total = c.path[c.path.length - 1].s;
    const reverse = c.phase === 'back';
    // antes de asomarse a la calle: que no pase nadie por la acera ni venga un coche
    const stop = leave.ahead ? (reverse ? Infinity : Math.max(0, total - 1.35)) : Math.max(0, total - 1.5);
    if (!c.clear && c.s >= stop) {
      if (this._hold(c, dt, this._walkerAt(bay, street) || !this._gap(bay, street))) return false;
      c.clear = true;
    }
    // en el pasillo, en fila: detrás del que sale antes. En cuanto uno enfila la salida puede empezar el siguiente
    if (!reverse && c.lot.bays.some(({ car: o }) => {
      if (!o || o === c || o.state !== 'out' || o.phase !== 'ahead') return false;
      const here = alongPath(c.path, c.s);
      const [x, y] = [o.px - c.px, o.py - c.py];
      const d = x * here.dx + y * here.dy;
      return d > 0 && d < 0.72 && o.path[o.path.length - 1].s - o.s < c.path[c.path.length - 1].s - c.s // si van de cara, pasa el que está más cerca de la calle
        && Math.abs(x * here.dy) + Math.abs(y * here.dx) < 0.3;
    })) { c.speedNow = 0; return false; }
    if (!reverse && c.s > 0.8 && c.lot.busy === c) c.lot.busy = null;
    const want = reverse ? BACK_SPEED : IN_SPEED;
    c.speedNow = (c.speedNow || 0) + (want - (c.speedNow || 0)) * Math.min(1, dt * 4);
    c.s = Math.min(total, c.s + c.speedNow * dt);
    const p = alongPath(c.path, c.s);
    this._put(c, reverse ? { ...p, dx: -p.dx, dy: -p.dy } : p, bay.sink && reverse ? Math.min(1, c.s / 0.55) : 1);
    if (c.s < total) return false;
    if (reverse && leave.ahead) { Object.assign(c, { phase: 'ahead', path: leave.ahead, s: 0, speedNow: 0, wait: 0 }); return false; }
    // al carril, en el tramo y a la altura que toca
    if (c.lot.busy === c) c.lot.busy = null;
    bay.car = null;
    const { lane } = bay;
    Object.assign(c, { ...leave.join, dx: lane.dx, dy: lane.dy, pdx: lane.dx, pdy: lane.dy, ndx: lane.dx, ndy: lane.dy, z: undefined, alpha: 1, state: null, lot: null, bay: null, riders: null, nextStop: 9 + this.random() * 8 });
    return true;
  }

  /** Coloca el coche y calcula su orden de dibujo: dentro de la parcela va por delante del edificio. */
  _put(c, p, alpha = 1) {
    const { lot } = c;
    c.px = p.x;
    c.py = p.y;
    const iso = IsoMath.gridToIso(p.x, p.y);
    c.x = iso.x;
    c.y = iso.y;
    c.alpha = alpha;
    if (p.dx || p.dy) c.dir = dirOf(p.dx, p.dy);
    const [u, v] = [p.x - lot.gx, p.y - lot.gy];
    const n = lot.size;
    c.z = u >= 0 && v >= 0 && u <= n && v <= n ? (lot.gx + lot.gy + n - 1) * 4 + 0.1 + Math.min(1, (u + v) / (2 * n)) * 2.8 : undefined;
  }

  // --- ocupantes: los mueve city-life.js ---------------------------------------------

  /** Coches de una parcela cuya gente tiene que bajar ('arrive') o a los que alguien viene a buscar ('call'). */
  waiting(key) {
    const lot = this.lots.get(key);
    return lot ? lot.bays.map((b) => b.car).filter((c) => c && c.state === 'parked' && !c.bay.sink && (c.crew === 'arrive' || c.crew === 'call')) : [];
  }

  /** Los ocupantes de un coche, junto a él: `n` como mucho. */
  riders(c, n = c.lot.use[4]) {
    const [px, py] = c.bay.step;
    const count = Math.min(n, 1 + Math.floor(this.random() * n));
    return Array.from({ length: count }, (_, i) => ({ kind: 'rider', type: this.random() < 0.12 ? 'elder' : i && this.random() < 0.45 ? 'child' : 'man', px: px + i * 0.06, py: py - i * 0.06, seed: Math.floor(this.random() * 1000), inside: null, dead: false }));
  }

  /** La gente ya está en la parcela; el coche espera a que vuelvan (o a que se queden). */
  handOver(c, riders) {
    Object.assign(c, { riders, leaving: c.crew === 'call', crew: 'visit', since: this.time });
  }
}
