/**
 * CRIATURAS EN EL MAPA: de la simulación al movimiento
 *
 * La simulación mueve las criaturas una vez al día. Aquí se convierte cada una en un actor que camina de
 * verdad hasta ese sitio (a su paso, con las patas al ritmo de lo que avanza), se planta junto al edificio
 * que ataca, golpea, ruge, sale del mar y vuelve a él. Sin código de pantalla: cada motor pide la lista
 * de actores y dibuja la imagen que indican.
 */

import { CREATURES, ACTIONS, K } from './pixel/creature-model.js';
import { SHIPS } from './pixel/ship-art.js';
import { ShipActor } from './ship-actor.js';

const KIND = { sea: 'sea', beast: 'bear', mutant: 'mutant', colossus: 'colossus', plague: 'plague' };
/** Dibujo que le toca a una amenaza: infectada (X), quimera o alfa (A). */
export function kindOf(t) {
  if (t.look === 'chimera') return 'chimera';
  const base = KIND[t.look || t.type];
  return base && base + (t.look ? 'X' : t.form === 3 ? 'A' : '');
}
/** Dibujo de los restos de una criatura. */
export const remainsKind = (kind) => (kind.startsWith('ufo_') ? `${kind.slice(4)}R` : kind === 'chimera' ? 'chimeraR' : `${KIND[kind] || 'bear'}R`);
const PACE = 0.55; // casillas por segundo de una criatura de escala 1
const TURN = 0.2; // segundos por cada octavo de vuelta
const DEEP = 7; // casillas mar adentro donde queda del todo sumergida
export const BODY = { sea: 1.7, bear: 1, mutant: 0.9, colossus: 0.8, plague: 0, chimera: 1.2 }; // medio cuerpo, en casillas
const girth = (kind) => (/R$/.test(kind) ? 0.9 : BODY[kind.replace(/[AX]$/, '')]);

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
    this.ship = new ShipActor(); // la nave de los visitantes, si la hay
  }

  /**
   * Avanza `dt` segundos.
   * @param {{grid, threats, crisis, aliens, now:number, daySeconds:number}} world
   * @returns {object[]} actores visibles: { id, kind, x, y, heading, action, frame, scale, sub, alpha }
   */
  update(dt, world) {
    const { grid, threats, crisis, remains } = world;
    const seen = new Set();
    const want = (id, kind, size, x, y, extra = {}) => {
      seen.add(id);
      let a = this.actors.get(id);
      if (!a) {
        const at = extra.from || { x, y };
        a = { id, kind, x: at.x, y: at.y, heading: extra.heading === undefined ? 1 : extra.heading, turn: 0, walked: 0, clock: 0, action: 'idle', frame: 0, alpha: 1, sub: 0, leaving: false };
        this.actors.set(id, a);
      }
      a.kind = kind; // puede evolucionar
      a.scale = SHIPS[kind] ? 1 : CREATURES[kind].size[size];
      a.target = { x, y, stand: !!extra.stand };
      a.lurk = !!extra.lurk;
      a.leaving = false;
      a.calm = !!extra.calm;
    };

    if (crisis && crisis.point) {
      const { gx } = crisis.point;
      const big = crisis.form === 3 ? 'seaA' : 'sea';
      const shore = grid.shoreRow(gx);
      const c = crisis.creature;
      if (crisis.phase === 'signs' && crisis.stage >= 2) {
        // Avistamiento: nada de un lado a otro frente a la playa, con el lomo asomando
        const old = this.actors.get('crisis');
        const side = old && old.side ? old.side : 1;
        want('crisis', big, crisis.size, gx + side * 7, shore + DEEP + 2, { from: { x: gx - 7, y: shore + DEEP + 2 }, lurk: true, heading: 0 });
        const a = this.actors.get('crisis');
        a.side = Math.abs(a.x - (gx + side * 7)) < 0.4 ? -side : side;
      } else if (c) {
        want('crisis', big, crisis.size, c.x, c.y, { from: { x: gx + 0.5, y: shore + DEEP + 2 }, stand: true, heading: 6, calm: !!(crisis.response && crisis.deployed !== false && crisis.response.id === 'quarantine') });
      }
    }
    for (const t of (threats && threats.active) || []) {
      const kind = kindOf(t);
      const pods = t.type === 'plague';
      if (!kind || (pods && t.health <= 0)) continue;
      const from = t.origin === 'sea' && t.daysFree < 1 ? { x: t.x, y: grid.shoreRow(Math.floor(t.x)) + 5 } : undefined;
      want(`t${t.id}`, kind, t.size, t.x, t.y, { from, stand: !pods, calm: !!t.quarantine });
      // las pequeñas criaturas marinas son crías de la gran sombra
      if (kind.startsWith('sea')) this.actors.get(`t${t.id}`).scale *= 0.62;
    }

    // Los restos no se ven hasta que la criatura vencida acaba de caer
    const alive = new Set(((threats && threats.active) || []).map((t) => `t${t.id}`));
    if (crisis && crisis.phase !== 'balance') alive.add('crisis');
    const falling = [...this.actors.values()].filter((q) => q.id[0] !== 'r' && !alive.has(q.id) && q.alpha > 0.35);
    for (const r of (remains && remains.list) || []) if (r.kind !== 'wreck' && !falling.some((q) => Math.hypot(q.x - r.x, q.y - r.y) < 3)) want(`r${r.id}`, remainsKind(r.kind), r.size, r.x, r.y, { stand: true });

    // La que acaba de neutralizar un equipo aguanta en pantalla hasta que termina el asalto (squads.js)
    for (const s of (threats && threats.strikes) || []) if (!s.done) seen.add(`t${s.threat}`);

    const out = [];
    for (const [id, a] of this.actors) {
      if (!seen.has(id)) this._leave(a, grid, dt, world);
      if (a.alpha <= 0) {
        this.actors.delete(id);
        continue;
      }
      this._step(a, grid, dt, world.daySeconds || 10);
      out.push(a);
    }
    const ship = this.ship.update(dt, world.aliens, world.now);
    if (ship) out.push(ship);
    return out;
  }

  /** Ya no está en la simulación: la que escapa se va andando (la grande, al mar); las vencidas se desvanecen. */
  _leave(a, grid, dt, { threats, crisis }) {
    a.lurk = false;
    if (((threats && threats.fled) || []).some((f) => `t${f.id}` === a.id)) {
      if (!a.leaving) { // sale corriendo por donde está más cerca el borde
        const [w, e, n] = [a.x - grid.unlockedMin, grid.unlockedMin + grid.unlockedSize - a.x, a.y - grid.unlockedMin];
        const m = Math.min(w, e, n);
        a.target = { x: m === w ? a.x - w - 8 : m === e ? a.x + e + 8 : a.x, y: m === n ? a.y - n - 8 : a.y, stand: false };
        a.gone = 0;
      }
      a.leaving = true;
      if ((a.gone += dt) > 7) a.alpha -= dt / 1.5;
      return;
    }
    const beaten = crisis && crisis.phase === 'balance' && crisis.result && !crisis.result.byRegion;
    if (a.id !== 'crisis' || beaten) {
      a.alpha -= dt / 1.2;
      return;
    }
    a.leaving = true;
    const gx = Math.round(a.x);
    a.target = { x: a.x, y: grid.shoreRow(Math.max(0, Math.min(grid.size - 1, gx))) + DEEP + 3, stand: false };
    if (a.sub >= 1) a.alpha -= dt / 1.5;
  }

  _step(a, grid, dt, daySeconds) {
    const def = CREATURES[a.kind] || SHIPS[a.kind];
    let { x, y } = a.target;
    let face = null;
    if (a.target.stand) {
      // el sitio se elige al cambiar de objetivo; si no, dudaría entre dos huecos al acercarse
      const key = `${Math.floor(x)},${Math.floor(y)}`;
      if (a.spotKey !== key) {
        a.spotKey = key;
        a.spot = standBy(grid, x, y, girth(a.kind) * a.scale, a);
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
    const sub = /^sea[AX]?$/.test(a.kind) ? Math.max(0, Math.min(1, (out + 0.6) / DEEP)) : 0;
    a.sub = Math.round(sub * 6) / 6;
    if (a.hurt > 0) a.hurt -= dt; // destello al recibir un cañonazo (squads.js)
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
  const ship = SHIPS[a.kind];
  if (ship) { // una nave, entera o derribada: pocos fotogramas, que se repiten
    const job = (kind, frame, beam) => ({ key: `k|${kind}|${frame}|${beam ? 1 : 0}|${night ? 1 : 0}|${S}`, params: { kind, frame, beam: !!beam, night, S } });
    const now = Math.floor(ship.still ? a.clock * 3 : a.frame);
    const list = Array.from({ length: ship.frames }, (_, i) => job(a.kind, (now + i) % ship.frames, a.beam));
    if (a.soon) for (let f = 0; f < SHIPS[a.soon].frames; f++) list.push(job(a.soon, f, false));
    return list;
  }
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
