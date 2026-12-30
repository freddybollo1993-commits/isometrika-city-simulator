/**
 * CRIATURAS EN EL MAPA: de la simulación al movimiento
 *
 * La simulación mueve las criaturas una vez al día. Aquí se convierte cada una en un actor que camina de
 * verdad hasta ese sitio (a su paso, con las patas al ritmo de lo que avanza), se planta junto al edificio
 * que ataca, golpea, ruge, sale del mar y vuelve a él. Sin código de pantalla: cada motor pide la lista
 * de actores y dibuja la imagen que indican.
 */

import { CREATURES, ACTIONS, K } from './pixel/creature-model.js';

const KIND = { sea: 'sea', beast: 'bear', mutant: 'mutant', colossus: 'colossus', plague: 'plague' };
const PACE = 0.55; // casillas por segundo de una criatura de escala 1
const TURN = 0.2; // segundos por cada octavo de vuelta
const DEEP = 7; // casillas mar adentro donde queda del todo sumergida
const BODY = { sea: 1.7, bear: 1, mutant: 0.9, colossus: 0.8, plague: 0 }; // medio cuerpo, en casillas

/** Lo que hace junto a un edificio: [acción, segundos por ciclo, ciclos]. */
const SCRIPT = [['slam', 1.1, 2], ['idle', 2.4, 1], ['roar', 1.5, 1], ['idle', 2.4, 1]];
const SCRIPT_TIME = SCRIPT.reduce((s, [, t, n]) => s + t * n, 0);

/** Sitio donde se planta: al lado del edificio que ataca (no encima), en el hueco más libre y cercano. */
export function standBy(grid, x, y, body, from) {
  const tile = grid.getTile(Math.floor(x), Math.floor(y));
  const b = tile && tile.building;
  if (!b || b.id === 'road') return { x, y, face: null };
  const rx = b.isChild ? b.rootGx : Math.floor(x);
  const ry = b.isChild ? b.rootGy : Math.floor(y);
  const root = grid.getTile(rx, ry).building || b;
  const w = root.w || root.size || 1;
  const h = root.h || root.size || 1;
  const cx = rx + w / 2;
  const cy = ry + h / 2;
  let best = null;
  for (const [px, py] of [[cx, ry + h + body], [rx + w + body, cy], [rx - body, cy], [cx, ry - body]]) {
    let cost = Math.hypot(px - from.x, py - from.y) * 0.3;
    const r = Math.ceil(body);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const t = grid.getTile(Math.floor(px + dx), Math.floor(py + dy));
        if (!t || (t.building && t.building.id !== 'road')) cost += 1;
      }
    }
    if (!best || cost < best.cost) best = { x: px, y: py, cost };
  }
  return { x: best.x, y: best.y, face: { x: cx, y: cy } };
}

export class CreatureActors {
  constructor() {
    this.actors = new Map();
  }

  /**
   * Avanza `dt` segundos.
   * @param {{grid, threats, crisis, daySeconds:number}} world
   * @returns {object[]} actores visibles: { id, kind, x, y, heading, action, frame, scale, sub, alpha }
   */
  update(dt, world) {
    const { grid, threats, crisis } = world;
    const seen = new Set();
    const want = (id, kind, size, x, y, extra = {}) => {
      seen.add(id);
      let a = this.actors.get(id);
      if (!a) {
        const at = extra.from || { x, y };
        a = { id, kind, x: at.x, y: at.y, heading: extra.heading === undefined ? 1 : extra.heading, turn: 0, walked: 0, clock: 0, action: 'idle', frame: 0, alpha: 1, sub: 0, leaving: false };
        this.actors.set(id, a);
      }
      a.scale = CREATURES[kind].size[size];
      a.target = { x, y, stand: !!extra.stand };
      a.lurk = !!extra.lurk;
      a.leaving = false;
      a.calm = !!extra.calm;
    };

    if (crisis && crisis.point) {
      const { gx } = crisis.point;
      const shore = grid.shoreRow(gx);
      const c = crisis.creature;
      if (crisis.phase === 'signs' && crisis.stage >= 2) {
        // Avistamiento: nada de un lado a otro frente a la playa, con el lomo asomando
        const old = this.actors.get('crisis');
        const side = old && old.side ? old.side : 1;
        want('crisis', 'sea', crisis.size, gx + side * 7, shore + DEEP + 2, { from: { x: gx - 7, y: shore + DEEP + 2 }, lurk: true, heading: 0 });
        const a = this.actors.get('crisis');
        a.side = Math.abs(a.x - (gx + side * 7)) < 0.4 ? -side : side;
      } else if (c) {
        want('crisis', 'sea', crisis.size, c.x, c.y, { from: { x: gx + 0.5, y: shore + DEEP + 2 }, stand: true, heading: 6, calm: !!(crisis.response && crisis.response.id === 'quarantine') });
      }
    }
    for (const t of (threats && threats.active) || []) {
      const kind = KIND[t.type];
      if (!kind || (kind === 'plague' && t.health <= 0)) continue;
      const from = t.origin === 'sea' && t.daysFree < 1 ? { x: t.x, y: grid.shoreRow(Math.floor(t.x)) + 5 } : undefined;
      want(`t${t.id}`, kind, t.size, t.x, t.y, { from, stand: kind !== 'plague', calm: !!t.quarantine });
      // las pequeñas criaturas marinas son crías de la gran sombra
      if (kind === 'sea') this.actors.get(`t${t.id}`).scale *= 0.62;
    }

    const out = [];
    for (const [id, a] of this.actors) {
      if (!seen.has(id)) this._leave(a, grid, dt);
      if (a.alpha <= 0) {
        this.actors.delete(id);
        continue;
      }
      this._step(a, grid, dt, world.daySeconds || 10);
      out.push(a);
    }
    return out;
  }

  /** Ya no está en la simulación: la gran criatura vuelve al mar; las demás se desvanecen. */
  _leave(a, grid, dt) {
    a.lurk = false;
    if (a.id !== 'crisis') {
      a.alpha -= dt / 1.2;
      return;
    }
    a.leaving = true;
    const gx = Math.round(a.x);
    a.target = { x: a.x, y: grid.shoreRow(Math.max(0, Math.min(grid.size - 1, gx))) + DEEP + 3, stand: false };
    if (a.sub >= 1) a.alpha -= dt / 1.5;
  }

  _step(a, grid, dt, daySeconds) {
    const def = CREATURES[a.kind];
    let { x, y } = a.target;
    let face = null;
    if (a.target.stand) {
      // el sitio se elige al cambiar de objetivo; si no, dudaría entre dos huecos al acercarse
      const key = `${Math.floor(x)},${Math.floor(y)}`;
      if (a.spotKey !== key) {
        a.spotKey = key;
        a.spot = standBy(grid, x, y, BODY[a.kind] * a.scale, a);
      }
      ({ x, y, face } = a.spot);
    }
    const dx = x - a.x;
    const dy = y - a.y;
    const d = Math.hypot(dx, dy);
    let wish = a.heading;
    if (d > 0.08 && !def.still) {
      const speed = Math.max(PACE * (0.6 + a.scale * 0.4) * (a.leaving ? 1.6 : a.lurk ? 0.7 : 1), a.leaving || a.lurk ? 0 : d / (daySeconds * 0.8));
      wish = octant(dx, dy);
      const off = Math.abs(turnBy(a.heading, wish));
      if (off <= 1) { // se gira antes de echar a andar
        const go = Math.min(d, speed * dt);
        a.x += (dx / d) * go;
        a.y += (dy / d) * go;
        a.walked += go;
      }
      a.action = 'walk';
      a.clock = 0;
      const cycle = (def.stride * a.scale) / K;
      a.frame = Math.floor(((a.walked / cycle) % 1) * ACTIONS.walk);
    } else {
      if (def.still) { a.x = x; a.y = y; }
      a.clock += dt;
      let t = a.calm || a.lurk || def.still ? SCRIPT[0][1] * SCRIPT[0][2] + (a.clock % SCRIPT[1][1]) : a.clock % SCRIPT_TIME;
      for (const [action, secs, times] of SCRIPT) {
        if (t < secs * times) {
          a.action = action;
          a.frame = Math.floor(((t % secs) / secs) * ACTIONS[action]);
          break;
        }
        t -= secs * times;
      }
      const hit = face ? octant(face.x - a.x, face.y - a.y) : a.heading;
      // golpea de cara al edificio; para rugir y descansar se vuelve hacia quien mira
      wish = a.action === 'slam' ? hit : hit >= 4 ? (hit >= 6 ? 0 : 3) : hit;
      if (def.still) wish = 1;
    }
    if (wish !== a.heading) {
      a.turn += dt;
      if (a.turn >= TURN) {
        a.turn = 0;
        a.heading = (a.heading + Math.sign(turnBy(a.heading, wish)) + 8) % 8;
      }
    } else a.turn = 0;
    // profundidad: casillas mar adentro → cuánto cuerpo queda bajo el agua (en pasos, para reutilizar imágenes)
    const out = a.y - grid.shoreRow(Math.max(0, Math.min(grid.size - 1, Math.floor(a.x))));
    const sub = a.kind === 'sea' ? Math.max(0, Math.min(1, (out + 0.6) / DEEP)) : 0;
    a.sub = Math.round(sub * 6) / 6;
  }
}

/** Rumbo 0…7 más cercano a una dirección del suelo. */
export const octant = (dx, dy) => (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;

/** Octavos de vuelta (−4…4) para ir de un rumbo a otro por el lado corto. */
export function turnBy(from, to) {
  const d = (((to - from) % 8) + 8) % 8;
  return d > 4 ? d - 8 : d;
}

/**
 * Imagen que le toca a un actor, y las que vendrán enseguida (para tenerlas listas).
 * En el agua se usan menos fotogramas y menos detalle: la profundidad ya multiplica las imágenes.
 */
export function creatureJobs(a, night, S) {
  const wet = a.sub > 0;
  const q = wet ? Math.min(S, 2) : S;
  const n = ACTIONS[a.action];
  const skip = wet && a.action === 'walk' ? 3 : 1;
  const job = (f) => {
    const frame = Math.floor((f % n) / skip) * skip;
    const params = { kind: a.kind, heading: a.heading, action: a.action, frame, scale: +a.scale.toFixed(2), sub: a.sub, night, S: q };
    return { key: `k|${a.kind}|${a.heading}|${a.action}|${frame}|${params.scale}|${a.sub.toFixed(2)}|${night ? 1 : 0}|${q}`, params };
  };
  return [job(a.frame), job(a.frame + skip), job(a.frame + skip * 2)];
}
