/**
 * QUIÉN ANDA POR LOS SOLARES DE CADA BARRIO (solo visual, no se guarda)
 *
 * Niños en los juegos, mesas ocupadas en las terrazas, vecinos que pintan el mural de un barrio que remonta y, en los
 * marginales, un ladrón de tebeo que viene de fuera a ver qué pilla. Las piezas las reparte hood-plan.js.
 * Entrega figuras como las de squads.js, que las dibuja junto a los demás equipos.
 */

import { ACTS } from './pixel/people-art.js';
import { boundsOf } from '../game/districts.js';

const MOST = 18; // figuras a la vez
const RUN = 1.7; // casillas por segundo
const PLAY = 1.3;
const KERB = 0.84; // del eje de la calle a la acera
const PEEK = [2.2, 3.4]; // segundos mirando si viene alguien
const AWAY = [7, 15]; // segundos entre dos apariciones del ladrón
const FADE = 0.5; // casillas en las que aparece y desaparece

/** Reparto de cada pieza. Los sitios están por delante de ella: su suma manda en la profundidad. */
const CAST = {
  slide: { kids: 2, at: [[0.3, 0.9], [0.92, 0.5], [0.8, 0.9]], acts: ['jump', 'cheer', 'laugh', 'wave'] },
  swing: { kids: 2, at: [[0.15, 0.95], [0.95, 0.2], [0.9, 0.9]], acts: ['clap', 'jump', 'laugh', 'cheer'] },
  picnic: { folk: 2, at: [[0.25, 0.95], [0.85, 0.6]], acts: ['eat', 'talk', 'laugh', 'drink', 'listen'] },
  stand: { folk: 1, kids: 1, at: [[0.3, 1], [0.95, 0.5]], acts: ['drink', 'talk', 'clap', 'cheer'] },
  terrace: { folk: 2, at: [[0.15, 0.95], [0.97, 0.2]], acts: ['drink', 'talk', 'laugh', 'listen', 'eat', 'phone'], late: true },
  mural0: { painters: 1, at: [[0.45, 0.66]] },
  mural1: { painters: 1, at: [[0.6, 0.66]] },
  mural3: { painters: 1, at: [[0.2, 0.86]] },
};

const between = ([a, b], random) => a + (b - a) * random();

export class HoodLife {
  constructor(random = Math.random) {
    this.random = random;
    this.cast = new Map(); // casilla y pieza → figuras
    this.thieves = new Map(); // barrio → ladrón
  }

  /**
   * @param {{grid, plan: HoodPlan, districts, night:boolean, bad:boolean, seen:(x:number,y:number)=>boolean}} world
   * @param {object} out  units de squads.js
   */
  update(dt, { grid, plan, districts, night, bad, seen = () => true }, out) {
    if (!plan || !districts || plan.grid !== grid) return;
    if (grid !== this.grid) { this.grid = grid; this.cast.clear(); this.thieves.clear(); }
    const room = () => this.count < MOST;
    this.count = 0;
    const live = new Set();
    for (const [id, theme] of plan.themes) {
      const d = districts.map.get(id);
      if (!d || (theme !== 'marginal' && theme !== 'abandoned') || d.combos.includes('market') || bad || !room()) continue;
      live.add(id);
      this._thief(dt, id, theme, grid, seen, out);
    }
    for (const id of this.thieves.keys()) if (!live.has(id)) this.thieves.delete(id);
    const shown = new Set();
    for (const [tile, s] of plan.spots) {
      const key = `${tile}:${s.piece}`; // si cambia la pieza, cambia su gente
      const c = CAST[s.piece];
      const t = c && grid.tiles[s.gy] && grid.tiles[s.gy][s.gx];
      if (!t || bad || (night && !c.late) || !plan.at(s.gx, s.gy, t) || !seen(s.gx + 0.5, s.gy + 0.5)) continue;
      const theme = plan.themes.get(districts.at(s.gx, s.gy) ? districts.at(s.gx, s.gy).id : -1);
      if (c.painters && theme !== 'recover') continue;
      if (!room()) break;
      shown.add(key);
      this._scene(dt, key, s, c, out);
    }
    for (const key of this.cast.keys()) if (!shown.has(key)) this.cast.delete(key);
  }

  _push(out, unit) {
    this.count++;
    out.units.push(unit);
  }

  _scene(dt, key, s, c, out) {
    let list = this.cast.get(key);
    if (!list) {
      const seed = s.gx * 7 + s.gy * 13;
      list = [];
      const add = (kind) => { const at = c.at[list.length % c.at.length]; list.push({ kind, x: at[0], y: at[1], look: kind === 'painter' ? 'painter' : `${kind}${(seed + list.length * 3) % 20}`, seed: (seed + list.length * 5) % 12, f: list.length * 3, beat: 0, act: 'idle', to: null }); };
      for (let i = 0; i < (c.painters || 0); i++) add('painter');
      for (let i = 0; i < (c.folk || 0); i++) add('civ');
      for (let i = 0; i < (c.kids || 0); i++) add('kid');
      this.cast.set(key, list);
    }
    list.forEach((p, i) => {
      if (p.to) { // un niño que cambia de sitio
        const [dx, dy] = [p.to[0] - p.x, p.to[1] - p.y];
        const far = Math.hypot(dx, dy);
        const step = Math.min(far, dt * PLAY);
        if (far < 0.02) p.to = null;
        else { p.x += (dx / far) * step; p.y += (dy / far) * step; p.act = 'run'; p.flip = dx - dy < 0; }
      } else if ((p.beat -= dt) <= 0) {
        p.beat = 2 + this.random() * 3;
        if (p.kind === 'painter') p.act = this.random() < 0.8 ? 'wave' : 'stretch';
        else {
          p.act = c.acts[Math.floor(this.random() * c.acts.length)];
          p.flip = p.x > p.y;
          if (p.kind === 'kid' && this.random() < 0.6) {
            const spot = c.at[Math.floor(this.random() * c.at.length)];
            if (!list.some((q) => Math.hypot((q.to || [q.x])[0] - spot[0], (q.to || [0, q.y])[1] - spot[1]) < 0.3)) p.to = spot;
          }
        }
      }
      p.f += dt * ACTS[p.act].fps;
      const paints = p.kind === 'painter';
      this._push(out, {
        id: `hood${key}:${i}`, x: s.gx + p.x, y: s.gy + p.y, alpha: 1, flip: !paints && !!p.flip,
        art: { kind: 'man', look: p.look, act: p.act, f: Math.floor(p.f) % ACTS[p.act].n, seed: p.seed, back: paints },
      });
    });
  }

  /** Tramos rectos de acera de un barrio, de tres calles o más y a la vista: { x, y, dx, dy, len }. */
  _runs(grid, id, seen) {
    const { x0, y0, x1, y1 } = boundsOf(id);
    const root = (x, y) => { const t = grid.tiles[y] && grid.tiles[y][x]; return !!(t && t.building && t.building.id === 'road' && t.building.isRoot && !t.building.construction && !t.flooded); };
    const out = [];
    for (let gy = y0; gy < Math.min(y1, grid.size); gy++) for (let gx = x0; gx < Math.min(x1, grid.size); gx++) {
      if (!root(gx, gy)) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const [px, py] = [gx - dx * 2, gy - dy * 2];
        if (px >= x0 && py >= y0 && root(px, py)) continue; // ya cuenta desde el principio del tramo
        let n = 1;
        while (n < 6 && root(gx + dx * 2 * n, gy + dy * 2 * n)) n++;
        if (n < 3) continue;
        for (const side of [-KERB, KERB]) {
          const r = { x: gx + (dx ? 0.2 : 1 + side), y: gy + (dy ? 0.2 : 1 + side), dx, dy, len: n * 2 - 0.4 };
          if (seen(r.x + (dx * r.len) / 2, r.y + (dy * r.len) / 2)) out.push(r);
        }
      }
    }
    return out;
  }

  /** El ladrón: se asoma, mira a los lados y sale corriendo con el saco. */
  _thief(dt, id, theme, grid, seen, out) {
    let q = this.thieves.get(id);
    if (!q) this.thieves.set(id, (q = { wait: 1 + this.random() * 3, run: null }));
    if (!q.run) {
      if ((q.wait -= dt) > 0) return;
      const runs = this._runs(grid, id, seen);
      q.wait = between(AWAY, this.random);
      if (!runs.length) return;
      const r = runs[Math.floor(this.random() * runs.length)];
      const way = this.random() < 0.5 ? 1 : -1;
      const from = way > 0 ? r : { ...r, x: r.x + r.dx * r.len, y: r.y + r.dy * r.len };
      Object.assign(q, { run: from, way, len: r.len, d: 0, peek: between(PEEK, this.random), f: 0, seed: Math.floor(this.random() * 6), stop: r.len * (0.35 + this.random() * 0.3) });
    }
    const act = q.peek > 0 ? 'peek' : 'run6';
    q.f += dt * ACTS[act].fps;
    if (q.peek > 0) q.peek -= dt;
    else {
      q.d += dt * RUN;
      if (q.stop && q.d >= q.stop) { q.stop = 0; q.peek = 1.1; } // se para a comprobar que nadie le sigue
      if (q.d >= q.len) { q.run = null; return; }
    }
    const [dx, dy] = [q.run.dx * q.way, q.run.dy * q.way];
    const near = Math.min(q.d + (act === 'peek' && q.d === 0 ? Math.min(FADE, q.f / 6) : 0), q.len - q.d);
    this._push(out, {
      id: `thief${id}`, x: q.run.x + dx * q.d, y: q.run.y + dy * q.d, alpha: Math.max(0, Math.min(1, (near + 0.06) / FADE)), flip: dx - dy < 0,
      art: { kind: 'man', look: q.d > 0 ? 'thief' : 'thiefpeek', act, f: Math.floor(q.f) % ACTS[act].n, seed: q.seed, back: act !== 'peek' && dx + dy < 0 },
    });
  }
}
