/**
 * PELIGROS QUE LA GENTE VE (solo visual, no se guarda)
 * Junta en una lista lo que asusta en la calle: criaturas, fuego, tornados y edificios que se caen. La usan los
 * peatones (traffic.js) y la gente de las parcelas (city-life.js) para huir, y el rescate (rescue.js) para saber
 * dónde se ha derrumbado algo. No cambia nada de la partida.
 *
 * Cada peligro: { x, y, r, kind, soft }, en casillas. De los `soft` no se huye: solo se evita pasar por delante.
 */

import { damageTier } from './pixel/effects-art.js';
import { tornadoAt } from '../game/phenomena.js';

export const SCARE = 5; // casillas a las que se huye de una criatura
const TWISTER = 7;
const FLAMES = 2.4;
const PANIC = 7; // segundos que dura el susto de un derrumbe
const ABDUCT = 4; // y del rayo de una nave
const SCAN = 0.5; // segundos entre dos repasos de la ciudad
const MAX_FALLS = 6;

/** Medida de un edificio: [ancho, fondo]. */
export const sizeOf = (b) => [b.w || b.size || 1, b.h || b.size || 1];

export class Dangers {
  constructor() {
    this.list = [];
    this.sights = []; // lo que la gente se para a mirar: { x, y, r, cars }, con `cars` el alcance al que frenan los coches
    this.posts = []; // vehículos parados en mitad de la calle (visitors.js)
    this.falls = []; // derrumbes recientes: { id, gx, gy, w, h, x, y, age, cut }; `cut`: calles que corta el rescate
    this.known = new Map(); // casilla → { b, tier }: para saber qué acaba de caer
    this.still = [];
    this.next = 0;
    this.scans = 0;
    this.nextId = 1;
  }

  /**
   * @param {number} dt segundos
   * @param {{grid, sim, actors}} world `actors`: criaturas en pantalla (creatures.js)
   */
  update(dt, { grid, sim, actors = [] }) {
    if (grid !== this.grid) { // otra ciudad
      this.grid = grid;
      this.known.clear();
      this.falls = [];
      this.next = 0;
    }
    for (const f of this.falls) f.age += dt;
    this.falls = this.falls.filter((f) => f.age < 90 && f.b.ruined !== false && grid.getTile(f.gx, f.gy).building === f.b);
    if ((this.next -= dt) <= 0) { this.next = SCAN; this._scan(grid, sim); }
    const list = [...this.still, ...this.posts];
    for (const a of actors) if (a.alpha > 0.35 && !/^(saucer|scrap)/.test(a.kind)) list.push({ x: a.x, y: a.y, r: SCARE, kind: 'creature' });
    const t = sim && sim.disasters && tornadoAt(sim.disasters.activeDisaster, sim.now);
    if (t) list.push({ x: t.x, y: t.y, r: TWISTER, kind: 'tornado' });
    for (const f of this.falls) if (f.age < PANIC) list.push({ x: f.x, y: f.y, r: Math.max(f.w, f.h) / 2 + 2.6, kind: 'fall' });
    this._visit(sim && sim.aliens, sim && sim.now, list);
    this.list = list;
    return list;
  }

  /** La nave: la noche que explora se la mira; la del rayo, quien está debajo corre y los de lejos miran. */
  _visit(aliens, now, list) {
    this.sights = [];
    const s = aliens && aliens.shipAt(now);
    if (!s || s.lift > 0.6) return;
    if (s.falling) { list.push({ x: s.x, y: s.y, r: 6, kind: 'fall' }); return; }
    if (s.night === 2 && !s.leaving) list.push({ x: s.x, y: s.y, r: ABDUCT, kind: 'ufo' });
    this.sights.push({ x: s.x, y: s.y, r: s.night === 2 ? 13 : 9, cars: s.night === 2 || s.leaving ? 0 : 4.5 });
  }

  /** Lo que cambia despacio: fuego, edificios a punto de caer y los que acaban de hacerlo. */
  _scan(grid, sim) {
    const { known } = this;
    const turn = ++this.scans;
    this.still = [];
    for (const row of grid.tiles) {
      for (const tile of row) {
        const b = tile.building;
        if (!b || !b.isRoot || b.id === 'road' || b.construction) continue;
        const tier = damageTier(b);
        const key = `${tile.gx},${tile.gy}`;
        const was = known.get(key);
        const [w, h] = sizeOf(b);
        const at = { x: tile.gx + w / 2, y: tile.gy + h / 2 };
        if (tier === 4 && was && was.b === b && was.tier < 4 && this.falls.length < MAX_FALLS) this.falls.push({ id: this.nextId++, b, gx: tile.gx, gy: tile.gy, w, h, ...at, age: 0 });
        if (tier || !was || was.b !== b) known.set(key, { b, tier, turn });
        else { was.tier = 0; was.turn = turn; }
        if (tier === 3) this.still.push({ ...at, w, h, r: 0, kind: 'shaky', soft: true });
      }
    }
    for (const [key, e] of known) if (e.turn !== turn) known.delete(key); // demolido
    for (const f of this.falls) this.still.push({ x: f.x, y: f.y, w: f.w, h: f.h, r: 0, kind: 'rubble', soft: true, fall: f });
    const flames = (sim && sim.disasters && sim.disasters.flames) || {};
    const near = new Set(); // un peligro por cada par de casillas: un incendio grande no son cien
    for (const key of Object.keys(flames)) {
      const [x, y] = key.split(',').map(Number);
      const cell = `${x >> 1},${y >> 1}`;
      if (near.has(cell)) continue;
      near.add(cell);
      this.still.push({ x: x + 0.5, y: y + 0.5, r: FLAMES, kind: 'fire' });
    }
  }
}

/** El peligro del que toca huir en (x, y), o null. `more` ensancha su alcance. */
export function dangerAt(list, x, y, more = 0) {
  let best = null;
  let bd = Infinity;
  for (const d of list) {
    if (d.soft) continue;
    const k = Math.hypot(d.x - x, d.y - y) - d.r - more;
    if (k < 0 && k < bd) { bd = k; best = d; }
  }
  return best;
}

/** ¿Pasa (x, y) pegado a un edificio que puede caer? Devuelve ese edificio o null. */
export function besideShaky(list, x, y, gap = 0.6) {
  for (const d of list) if (d.soft && Math.abs(x - d.x) < d.w / 2 + gap && Math.abs(y - d.y) < d.h / 2 + gap) return d;
  return null;
}
