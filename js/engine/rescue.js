/**
 * TRAS UN DERRUMBE (solo visual, no se guarda)
 * Cuando pasa el susto llegan los que ayudan: la policía acordona con cinta, los bomberos buscan entre los cascotes
 * hasta que sacan a alguien, y unos vecinos miran desde lejos. Cada equipo sale de su edificio si la ciudad lo tiene
 * en servicio; sin bomberos, son los propios vecinos quienes apartan escombros.
 *
 * Entrega piezas como las de squads.js, que las dibuja junto a los demás equipos.
 */

import { ACTS } from './pixel/people-art.js';
import { spotsAround } from './squads.js';
import { roadPath, along } from './convoy.js';
import { nearestBase } from '../game/dispatch.js';
import { dangerAt } from './dangers.js';

const CALM_DOWN = 7; // segundos hasta que se atreven a acercarse
const GIVE_UP = 70; // si el peligro no se va, no viene nadie
const DRIVE = 8; // segundos de viaje, como mucho, a la vista
const SPEED = 3.2; // casillas por segundo
const WALK = 0.5;
const FOUND = 26; // segundos de búsqueda hasta dar con alguien
const END = 40;
const FADE = 1.2;
const MAX_SCENES = 2;
const KERB = 0.4; // del borde de la parcela al bordillo

const DIG = ['shovel', 'point', 'shovel', 'hammer', 'shovel'];
const GAWK = ['watch', 'point', 'photo', 'phone', 'shrug', 'listen'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** ¿Se puede poner alguien en esta casilla? */
export const free = (grid, x, y) => {
  const t = grid.getTile(Math.floor(x), Math.floor(y));
  return !!t && t.terrain !== 'water' && !t.flooded && (!t.building || t.building.id === 'road');
};

/** Tramos de cinta que rodean la parcela, sin los que caerían sobre otro edificio: { x, y, alongU }. */
export function tapeAround(grid, { gx, gy, w, h }) {
  const out = [];
  for (let i = 0; i < w; i++) for (const [y, side] of [[gy - KERB, -1], [gy + h + KERB, 1]]) if (free(grid, gx + i + 0.5, side < 0 ? gy - 0.5 : gy + h + 0.5)) out.push({ x: gx + i + 0.5, y, alongU: true });
  for (let j = 0; j < h; j++) for (const [x, side] of [[gx - KERB, -1], [gx + w + KERB, 1]]) if (free(grid, side < 0 ? gx - 0.5 : gx + w + 0.5, gy + j + 0.5)) out.push({ x, y: gy + j + 0.5, alongU: false });
  return out;
}

/** Sitios al pie de los escombros, delante primero: { x, y, du, dv } con la parcela en dirección (du, dv). */
export function rubbleSpots(grid, { gx, gy, w, h }, count) {
  const list = [];
  const steps = (n) => Array.from({ length: n * 2 }, (_, i) => (i + 0.5) / 2);
  for (const k of steps(w)) {
    if (free(grid, gx + k, gy + h + 0.5)) list.push({ x: gx + k, y: gy + h + 0.12, du: 0, dv: -1, cost: 0 });
    if (free(grid, gx + k, gy - 0.5)) list.push({ x: gx + k, y: gy - 0.12, du: 0, dv: 1, cost: 3 });
  }
  for (const k of steps(h)) {
    if (free(grid, gx + w + 0.5, gy + k)) list.push({ x: gx + w + 0.12, y: gy + k, du: -1, dv: 0, cost: 0 });
    if (free(grid, gx - 0.5, gy + k)) list.push({ x: gx - 0.12, y: gy + k, du: 1, dv: 0, cost: 3 });
  }
  const out = [];
  while (out.length < count && list.length) {
    // el más despejado de los de delante
    const score = (s) => s.cost + out.reduce((n, o) => n + 0.8 / Math.max(0.1, Math.hypot(o.x - s.x, o.y - s.y)), 0);
    const best = list.reduce((a, b) => (score(b) < score(a) ? b : a));
    list.splice(list.indexOf(best), 1);
    if (out.every((o) => Math.hypot(o.x - best.x, o.y - best.y) > 0.4)) out.push(best);
  }
  return out;
}

/** Lleva un sitio de la calzada a la acera de su tramo. */
export const toKerb = (grid, s) => {
  const [x, y] = [Math.floor(s.x), Math.floor(s.y)];
  let t = grid.getTile(x, y);
  if (!t || !t.building || t.building.id !== 'road') return s;
  if (t.building.isChild) t = grid.getTile(t.building.rootGx, t.building.rootGy);
  if (!t) return s;
  return { x: t.gx + 1 + (s.x < t.gx + 1 ? -0.84 : 0.84), y: t.gy + 1 + (s.y < t.gy + 1 ? -0.84 : 0.84) };
};

class Scene {
  constructor(fall, grid, random) {
    this.fall = fall;
    this.random = random;
    this.clock = 0;
    this.tape = tapeAround(grid, fall);
    const at = { x: fall.x, y: fall.y };
    const half = Math.max(fall.w, fall.h) / 2;
    const police = nearestBase(grid, 'service_police', at);
    const fire = nearestBase(grid, 'service_fire', at);
    this.cars = [];
    const park = spotsAround(grid, at.x, at.y, half + 0.8, half + 5, 2, 2, true, [], (x, y) => { const t = grid.getTile(x, y); return !!t.building; });
    for (const [base, type, color] of [[fire, 'firetruck', '#c8372d'], [police, 'police', '#1e3a8a']]) {
      const spot = park[this.cars.length];
      if (!base || !spot) continue;
      const path = roadPath(grid, base, spot);
      this.cars.push({ type, color, path, start: Math.max(0, path.len - DRIVE * SPEED) });
    }
    // mientras trabajan, el tráfico da la vuelta antes de llegar a sus vehículos
    fall.cut = this.cars.map((c) => { const e = c.path.pts.at(-1); return `${Math.floor(e.x / 2) * 2},${Math.floor(e.y / 2) * 2}`; });
    const truck = this.cars.find((c) => c.type === 'firetruck');
    const patrol = this.cars.find((c) => c.type === 'police');
    const arrive = (c) => (c ? (c.path.len - c.start) / SPEED + 0.4 : 2);
    this.taped = patrol ? arrive(patrol) + 1.5 : Infinity;
    this.found = FOUND;
    // quién busca: bomberos o, si no hay, vecinos
    const spots = rubbleSpots(grid, fall, 5);
    const crew = truck ? 4 : 3;
    this.men = spots.slice(0, crew).map((s, i) => this._man(s, truck ? 'fireman' : `civ${i * 3}`, truck ? this._end(truck) : { x: s.x - s.du * 2.2, y: s.y - s.dv * 2.2 }, arrive(truck) + i * 0.3, DIG, i));
    // dos agentes en la cinta, uno a cada lado, de cara a los curiosos
    if (patrol) {
      const posts = this.tape.slice().sort((a, b) => (b.x + b.y) - (a.x + a.y));
      for (const [i, p] of [posts[0], posts[Math.floor(posts.length / 2)]].entries()) {
        if (!p) continue;
        const out = p.alongU ? { du: 0, dv: Math.sign(p.y - fall.y) } : { du: Math.sign(p.x - fall.x), dv: 0 };
        this.men.push(this._man({ x: p.x + out.du * 0.22, y: p.y + out.dv * 0.22, ...out }, 'police', this._end(patrol), arrive(patrol) + i * 0.5, ['point', 'idle', 'phone', 'point'], i + 5));
      }
    }
    // curiosos en las aceras de alrededor, a distancia
    const seen = [];
    for (const s of spotsAround(grid, at.x, at.y, half + 2.2, half + 5.5, 10, 0.9)) {
      const k = toKerb(grid, s);
      if (seen.length < 6 && free(grid, k.x, k.y) && Math.hypot(k.x - at.x, k.y - at.y) > half + 1.6 && seen.every((o) => Math.hypot(o.x - k.x, o.y - k.y) > 0.3)) seen.push(k);
    }
    this.crowd = seen.map((s, i) => {
      const d = Math.hypot(s.x - at.x, s.y - at.y);
      const [du, dv] = [(at.x - s.x) / d, (at.y - s.y) / d];
      return this._man({ ...s, du, dv }, `civ${(i * 5 + fall.id * 3) % 16}`, { x: s.x - du * 1.1, y: s.y - dv * 1.1 }, 2 + i * 0.9, GAWK, i + 9);
    });
    // sale por delante, junto al bombero más a la vista y con hueco al lado
    const door = this.men.slice(0, crew).filter((m) => m.look !== 'police').sort((a, b) => Math.hypot(a.x - fall.gx - fall.w, a.y - fall.gy - fall.h) - Math.hypot(b.x - fall.gx - fall.w, b.y - fall.gy - fall.h))[0];
    this.saved = door && { x: door.x + Math.abs(door.dv) * 0.3, y: door.y + Math.abs(door.du) * 0.3, du: door.du, dv: door.dv, to: truck ? this._end(truck) : { x: door.x - door.du * 2.5, y: door.y - door.dv * 2.5 }, look: `dust${fall.id % 6}`, f: 0 };
  }

  _end(car) { return along(car.path, car.path.len); }

  _man(spot, look, from, wait, acts, i) {
    return { ...spot, look, x0: from.x, y0: from.y, wait, acts, seed: (i * 7 + 3) % 12, f: i * 3, beat: 0, act: acts[i % acts.length] };
  }

  /** @returns {boolean} si la escena sigue */
  step(dt, units, bad) {
    this.clock += dt;
    const { clock } = this;
    const alpha = clamp(1 - (clock - END) / FADE, 0, 1);
    if (alpha <= 0) { this.fall.cut = null; return false; }
    const id = `r${this.fall.id}`;
    this.cars.forEach((c, i) => {
      const p = along(c.path, c.start + clock * SPEED);
      units.push({ id: `${id}:c${i}`, art: { kind: 'car', type: c.type, dir: p.dir, color: c.color }, x: p.x, y: p.y, alpha: Math.min(alpha, clock * 2) });
    });
    if (clock > this.taped) this.tape.slice(0, Math.ceil((clock - this.taped) * 5)).forEach((t, i) => units.push({ id: `${id}:t${i}`, art: { kind: 'tape', type: t.alongU ? 'u' : 'v' }, x: t.x, y: t.y, alpha }));
    const party = clock > this.found && clock < this.found + 3.5;
    for (const [list, tag] of [[this.men, 'm'], [bad ? [] : this.crowd, 'g']]) list.forEach((m, i) => this._stand(m, `${id}:${tag}${i}`, dt, units, alpha, party ? (tag === 'g' || i % 2 ? 'clap' : 'cheer') : null, tag === 'g'));
    if (this.saved && clock > this.found) this._rescued(`${id}:s`, dt, units, alpha);
    return true;
  }

  _stand(m, id, dt, units, alpha, joy, fade) {
    const t0 = this.clock - m.wait;
    if (t0 < 0) return;
    const [dx, dy] = [m.x - m.x0, m.y - m.y0];
    const far = Math.hypot(dx, dy) || 0.01;
    const t = Math.min(1, (t0 * (fade ? WALK : 1.6)) / far);
    if (t >= 1 && (m.beat -= dt) <= 0) {
      m.beat = 2 + this.random() * 3;
      m.act = m.acts[Math.floor(this.random() * m.acts.length)];
      m.f = 0;
    }
    const act = t < 1 ? (fade ? 'walk' : 'run') : joy || m.act;
    if (joy && !m.joy) m.f = m.seed; // cada cual a su compás
    m.joy = joy;
    m.f += dt * ACTS[act].fps;
    const look = t < 1 ? [dx, dy] : [m.du, m.dv];
    units.push({
      id, art: { kind: 'man', look: m.look, act, f: Math.floor(m.f) % ACTS[act].n, seed: m.seed, back: look[0] + look[1] < -0.3 && !joy },
      x: m.x0 + dx * t, y: m.y0 + dy * t, flip: look[0] - look[1] < 0, alpha: Math.min(alpha, fade ? t0 * 2 : 1),
    });
  }

  /** Sale de los cascotes cubierto de polvo, saluda y se va andando con los bomberos. */
  _rescued(id, dt, units, alpha) {
    const s = this.saved;
    const t0 = this.clock - this.found;
    const [dx, dy] = [s.to.x - s.x, s.to.y - s.y];
    const far = Math.hypot(dx, dy) || 0.01;
    const t = clamp(((t0 - 3.5) * WALK) / far, 0, 1);
    const act = t0 < 3.5 ? 'wave' : t < 1 ? 'walk' : 'drink';
    s.f += dt * ACTS[act].fps;
    // un paso por delante de quien le ha sacado
    units.push({ id, art: { kind: 'man', look: s.look, act, f: Math.floor(s.f) % ACTS[act].n, seed: 0, back: act === 'walk' && dx + dy < -0.3 }, x: s.x - s.du * 0.2 + dx * t, y: s.y - s.dv * 0.2 + dy * t, flip: dx - dy < 0, alpha: Math.min(alpha, t0 * 2) });
  }
}

export class Rescue {
  constructor(random = Math.random) {
    this.random = random;
    this.scenes = new Map(); // derrumbe → escena, o null si no toca
  }

  /**
   * @param {object} world falls y list: los de Dangers · bad: hace tan mal tiempo que nadie sale a mirar
   * @returns {object[]} piezas, como las de squads.js
   */
  update(dt, { grid, falls = [], list = [], bad = false }) {
    const units = [];
    const ids = new Set(falls.map((f) => f.id));
    for (const id of this.scenes.keys()) if (!ids.has(id)) this.scenes.delete(id);
    for (const f of falls) {
      let s = this.scenes.get(f.id);
      if (s === undefined) {
        if (f.age < CALM_DOWN) continue;
        if (f.age > GIVE_UP) { this.scenes.set(f.id, null); continue; }
        if ([...this.scenes.values()].filter(Boolean).length >= MAX_SCENES || dangerAt(list, f.x, f.y, 2)) continue;
        s = new Scene(f, grid, this.random);
        this.scenes.set(f.id, s);
      }
      if (s && !s.step(dt, units, bad)) this.scenes.set(f.id, null);
    }
    return units;
  }
}
