/**
 * TRÁFICO ANIMADO (solo visual, no se guarda)
 * Coches por el carril derecho de las carreteras de 2×2 y peatones por las aceras. Avanzan de un
 * tramo al siguiente siguiendo las conexiones de cada tramo (roadMask) y giran al azar en los
 * cruces. La cantidad crece con la red de carreteras y la población. Cada agente lleva su tipo de
 * vehículo o de peatón, su sentido de marcha y su paso, que los motores dibujan en pixel art
 * (pixel/vehicle-art.js).
 */

import { CONFIG } from '../game/config.js';
import { IsoMath } from './iso.js';
import { VEHICLES, WALKERS, WALK_FRAMES, pick, dirOf } from './pixel/vehicle-art.js';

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

export class Traffic {
  constructor() {
    this.agents = [];
    this._roads = [];
    this._scanAt = 0;
  }

  /** Lista de tramos (se repasa cada segundo; las carreteras cambian poco). */
  _scan(grid) {
    this._roads = [];
    for (let gy = 0; gy < grid.size; gy += CONFIG.MAP.ROAD_WIDTH) {
      for (let gx = 0; gx < grid.size; gx += CONFIG.MAP.ROAD_WIDTH) {
        const b = grid.tiles[gy][gx].building;
        if (b && b.isRoot && b.id === 'road' && b.roadMask) this._roads.push({ gx, gy, mask: b.roadMask });
      }
    }
  }

  _spawn(kind, grid) {
    const r = this._roads[Math.floor(Math.random() * this._roads.length)];
    const options = DIRS.filter((d) => r.mask & d.bit);
    const d = options[Math.floor(Math.random() * options.length)];
    const type = kind === 'car' ? pick(VEHICLES, Math.random()) : pick(WALKERS, Math.random());
    const w = CONFIG.MAP.ROAD_WIDTH;
    const ahead = this._mask(grid, r.gx + d.dx * w, r.gy + d.dy * w);
    const next = ahead < 0 ? d : choose(ahead, d.dx, d.dy);
    this.agents.push({
      kind, type, gx: r.gx, gy: r.gy, dx: d.dx, dy: d.dy, t: Math.random(),
      pdx: d.dx, pdy: d.dy, ndx: next.dx, ndy: next.dy, // tramo anterior y siguiente (para las curvas)
      side: Math.random() < 0.5 ? 1 : -1, // acera izquierda o derecha (peatones)
      color: kind === 'car' ? VEHICLES[type].color || CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)] : null,
      seed: Math.floor(Math.random() * 1000), // ropa y complementos del peatón
      speed: kind === 'car' ? CAR_SPEED * (VEHICLES[type].speed || 1) : WALK_SPEED * (type === 'elder' ? 0.7 : type === 'child' ? 1.1 : 1),
      walk: Math.random() * 4, frame: 0, dir: 0, px: 0, py: 0, x: 0, y: 0,
    });
  }

  _mask(grid, gx, gy) {
    const t = grid.getTile(gx, gy);
    const b = t && t.building;
    return b && b.isRoot && b.id === 'road' ? (b.roadMask || 0) : -1;
  }

  /** Avanza la animación `dt` segundos y calcula la posición en pantalla de cada agente. */
  update(grid, dt, population = 0) {
    this._scanAt -= dt;
    if (this._scanAt <= 0) {
      this._scan(grid);
      this._scanAt = 1;
    }
    const n = this._roads.length;
    const cars = n < 2 ? 0 : Math.min(45, Math.round(n / 3));
    const walkers = n < 2 || population <= 0 ? 0 : Math.min(35, Math.round(n / 4), Math.ceil(population / 4));
    const count = (kind) => this.agents.filter((a) => a.kind === kind).length;
    if (count('car') < cars) this._spawn('car', grid);
    if (count('walker') < walkers) this._spawn('walker', grid);

    const w = CONFIG.MAP.ROAD_WIDTH;
    const half = w / 2;
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      const turningNow = (a.t > 1 - TURN_R && (a.ndx !== a.dx || a.ndy !== a.dy))
        || (a.t < TURN_R && (a.pdx !== a.dx || a.pdy !== a.dy));
      a.t += dt * a.speed * (a.kind === 'car' && turningNow ? TURN_SLOW : 1);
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
        const next = ahead < 0 ? d : choose(ahead, d.dx, d.dy);
        a.ndx = next.dx;
        a.ndy = next.dy;
      }
      if (a.dead || this._mask(grid, a.gx, a.gy) < 0) {
        this.agents.splice(i, 1);
        continue;
      }
      // Centro del tramo + avance hacia el siguiente + carril, con curva al salir o acercarse a un cruce
      const lane = a.kind === 'car' ? CAR_LANE : SIDEWALK * a.side;
      const cur = { dx: a.dx, dy: a.dy };
      let px = a.gx + half + a.dx * w * a.t + -a.dy * lane;
      let py = a.gy + half + a.dy * w * a.t + a.dx * lane;
      let heading = cur;
      if (a.t < TURN_R) {
        const prev = { dx: a.pdx, dy: a.pdy };
        ({ x: px, y: py } = turnPoint(a.gx + half, a.gy + half, prev, cur, lane, 0.5 + a.t / (2 * TURN_R), w));
      } else if (a.t > 1 - TURN_R) {
        const next = { dx: a.ndx, dy: a.ndy };
        const u = (a.t - (1 - TURN_R)) / (2 * TURN_R);
        ({ x: px, y: py } = turnPoint(a.gx + half + a.dx * w, a.gy + half + a.dy * w, cur, next, lane, u, w));
        if (u >= 0.5) heading = next;
      }
      const iso = IsoMath.gridToIso(px, py);
      a.x = iso.x;
      a.y = iso.y;
      a.px = px; // posición en casillas: los motores ordenan por px + py con los edificios
      a.py = py;
      a.dir = dirOf(heading.dx, heading.dy);
      if (a.kind !== 'car') {
        a.walk += dt * 10 * a.speed / WALK_SPEED;
        a.frame = Math.floor(a.walk) % WALK_FRAMES;
      }
    }
    if (this.agents.length > cars + walkers + 10) this.agents.length = cars + walkers;
  }
}
