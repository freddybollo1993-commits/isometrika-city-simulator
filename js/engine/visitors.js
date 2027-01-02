/**
 * LAS VISITAS EN EL MAPA (solo visual, no se guarda)
 *
 * Todo lo que rodea a la nave: su sombra, el rayo y quien sube por él, el camión antiaéreo y su misil, la caída, la
 * marca del suelo con sus curiosos y los abducidos que vuelven mareados con su gorro de papel de aluminio. La nave la
 * mueve ship-actor.js y las reglas están en game/aliens.js.
 *
 * Entrega piezas como las de squads.js, que las dibuja junto a los demás equipos. De noche, las que llevan `light`
 * van en la capa de luces, y las que llevan `lit` se ven además iluminadas por el rayo.
 */

import { ACTS } from './pixel/people-art.js';
import { SHIPS } from './pixel/ship-art.js';
import { RINGS, REACH, beamTop } from './pixel/visit-art.js';
import { altitude } from './ship-actor.js';
import { roadPath, along } from './convoy.js';
import { spotsAround, blast, CELL } from './squads.js';
import { free, toKerb } from './rescue.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const iso = (x, y) => ({ x: (x - y) * 16, y: (x + y) * 8 });
const snap = (v) => Math.round(v / CELL) * CELL;

const RISE = [0.16, 0.82]; // de la parada, cuándo despega el primero y cuándo ha subido el último
const CRUISE = 1.9; // casillas por segundo del camión; si llega justo, corre hasta RUSH
const RUSH = 6;
const SET_UP = 0.9; // segundos en levantar los tubos
const RUN = 1.7;
const WALK = 0.5;
const PARTY = 3.5;
const FADE = 1.2;
const HUM = 3.2; // segundos entre dos zumbidos de la nave
const MARKS = 2; // marcas con curiosos a la vez
const CROWD = 8;
const GASP = [6, 1.3]; // cada cuántos segundos se asombra alguien y cuánto dura
const BACK = 6; // abducidos recién vueltos a la vista
const GAWK = ['point', 'photo', 'watch', 'phone', 'shrug', 'talk', 'lookup'];
const ALERT = ['point', 'lookup', 'listen', 'clip'];
const SMOKE = [0xd8dce0, 0xb9c0c8, 0x9aa3ad];
const SOOT = [0xff8a3c, 0x4a4d55, 0x5c6068, 0x7d828b];
const SMOULDER = [0x2b2d38, 0x3a3d49, 0x4a4e5c, 0x686c7a];
const DUST = [0xd8c7a4, 0xb8a684, 0x9a8a6e];
const SPRAY = [0xffffff, 0xd6f0fa, 0x8fd0ea];
const FLAME = [0xffffff, 0xfff7b2, 0xffc24a, 0xff8a3c];
const CARS = ['sedan', 'hatch', 'wagon', 'pickup'];
const PAINT = ['#d9542c', '#2f6fd0', '#e8a22c', '#3f9a63', '#e9e4d8'];

/** Alguien que sale de un sitio, llega a otro y se queda allí gesticulando. */
class Extra {
  constructor(spot, look, from, wait, acts, i, pace = RUN) {
    Object.assign(this, spot, { look, x0: from.x, y0: from.y, wait, acts, pace, seed: (i * 7 + 3) % 12, f: i * 3, beat: 0, act: acts[i % acts.length], clock: 0 });
  }

  /** `at`: hacia dónde mira · `joy`: gesto de todos a la vez */
  step(dt, at, joy, random) {
    this.clock += dt;
    const t0 = this.clock - this.wait;
    if (t0 < 0) return null;
    const [dx, dy] = [this.x - this.x0, this.y - this.y0];
    const far = Math.hypot(dx, dy) || 0.01;
    const t = Math.min(1, (t0 * this.pace) / far);
    if (t >= 1 && (this.beat -= dt) <= 0) {
      this.beat = 2 + random() * 3;
      this.act = this.acts[Math.floor(random() * this.acts.length)];
    }
    const act = t < 1 ? (this.pace > 1 ? 'run' : 'walk') : joy || this.act;
    this.f += dt * ACTS[act].fps;
    const [x, y] = [this.x0 + dx * t, this.y0 + dy * t];
    const look = t < 1 ? [dx, dy] : [at.x - x, at.y - y];
    return { art: { kind: 'man', look: this.look, act, f: Math.floor(this.f) % ACTS[act].n, seed: this.seed, back: look[0] + look[1] < -0.3 && !joy }, x, y, flip: look[0] - look[1] < 0, alpha: clamp(t0 * 2, 0, 1) };
  }
}

/** ¿Se ve lo que esté en (x, y)? Nada construido en las casillas que lo taparían; `wide`, para un vehículo. */
function inSight(grid, x, y, wide = false) {
  for (let k = 1; k <= 3; k++) for (const [i, j] of [[k, k], [k, k - 1], [k - 1, k], ...(wide ? [[k + 1, k - 1], [k - 1, k + 1]] : [])]) {
    const t = grid.getTile(x + i, y + j);
    if (t && t.building && t.building.id !== 'road') return false;
  }
  return true;
}

/** Gente en corro alrededor de (x, y), en las aceras y a la vista (si no hay sitio a la vista, donde quepan). */
function ring(grid, at, from, to, count, gap = 0.5) {
  const out = [];
  const around = (ok) => spotsAround(grid, at.x, at.y, from, to, count * 2, 0.7, false, [], ok);
  const clear = around((x, y) => inSight(grid, x, y));
  for (const s of clear.length >= Math.min(3, count) ? clear : [...clear, ...around(null)]) {
    const k = toKerb(grid, s);
    if (out.length < count && free(grid, k.x, k.y) && Math.hypot(k.x - at.x, k.y - at.y) >= from - 0.3 && out.every((o) => Math.hypot(o.x - k.x, o.y - k.y) >= gap)) out.push({ x: k.x, y: k.y });
  }
  return out;
}

/** El corro pegado al borde de una marca: en las aceras o la hierba, nunca en mitad de la calzada. */
function rim(grid, at, count) {
  const list = [];
  for (const r of [1.15, 1.45, 1.8, 2.2, 2.7]) for (let i = 0; i < 20; i++) {
    const a = ((i + (r * 10) % 1) / 20) * Math.PI * 2;
    const k = toKerb(grid, { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r });
    const d = Math.hypot(k.x - at.x, k.y - at.y);
    if (d > 1.05 && d < 3 && free(grid, k.x, k.y)) list.push({ x: k.x, y: k.y, cost: d + (inSight(grid, Math.floor(k.x), Math.floor(k.y)) ? 0 : 3) });
  }
  const out = [];
  for (const s of list.sort((p, q) => p.cost - q.cost)) if (out.length < count && out.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 0.34)) out.push(s);
  return out;
}

/** Qué hay en las 3×3 casillas de una marca (visit-art.js). */
function soilAt(grid, x, y) {
  let out = '';
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const t = grid.getTile(Math.floor(x) + i, Math.floor(y) + j);
    out += !t || t.terrain === 'water' || (t.building && t.building.id !== 'road') ? '.' : t.building ? 'r' : t.terrain === 'sand' ? 's' : 'g';
  }
  return out;
}

export class Visitors {
  constructor(random = Math.random) {
    this.random = random;
    this.clock = 0;
    this.team = null; // camión y soldados
    this.missile = null;
    this.fall = null; // última caída que se ha visto
    this.crowds = new Map(); // marca → curiosos
    this.home = new Map(); // abducido que ha vuelto → cómo anda
    this.trail = 0;
  }

  /**
   * @param {{grid, aliens, now:number, daySeconds:number, night:boolean, bad:boolean, dangers}} world
   * @param {object} out  units, dots, floor, puffs, sounds de squads.js
   */
  update(dt, world, out) {
    const { aliens, grid } = world;
    if (!aliens) return;
    if (grid !== this.grid) Object.assign(this, { grid, team: null, missile: null, fall: null, crowds: new Map(), home: new Map() });
    this.clock += dt;
    const s = aliens.shipAt(world.now);
    if (s) this._ship(s, aliens.visit, world, dt, out);
    this._hum(s, out);
    this._defence(s, aliens, world, dt, out);
    this._crash(aliens.visit, grid, out);
    this._marks(aliens.marks, world, dt, out);
    this._returned(aliens.back, world, dt, out);
  }

  /** Lo que suena: el zumbido mientras anda cerca y el arranque del rayo. */
  _hum(s, out) {
    const on = !!s && !s.falling && s.lift < 0.7;
    if (on && this.clock > (this.humAt || 0)) {
      this.humAt = this.clock + HUM;
      out.sounds.push({ name: 'ufo', ...iso(s.x, s.y) });
    }
    const beam = on && s.night === 2 && s.beam > 0;
    if (beam && !this.beaming) out.sounds.push({ name: 'beam', ...iso(s.x, s.y) });
    this.beaming = beam;
  }

  // --- la nave ----------------------------------------------------------------

  _ship(s, visit, { night }, dt, out) {
    const lift = altitude(s);
    const p = iso(s.x, s.y);
    out.units.push({ id: 'ufo:umbra', art: { kind: 'umbra', type: s.ship }, x: s.x, y: s.y, alpha: clamp(1 - s.lift * 2.5, 0, 1) * (night ? 0.75 : 1), ground: true });
    if (s.falling) { // cae soltando humo
      for (this.trail += dt * 34; this.trail >= 1; this.trail--) out.puffs.push({ x: p.x + (this.random() - 0.5) * 16, y: p.y - lift - 6 - this.random() * 8, vx: (this.random() - 0.5) * 6, vy: -10 - this.random() * 8, r: 2 + this.random() * 2.4, life: 0.7 + this.random() * 0.7, ramp: SOOT, glow: this.random() < 0.3 });
      return;
    }
    if (s.leaving) { // líneas de velocidad por detrás
      const back = iso(-s.dx, -s.dy);
      const n = Math.hypot(back.x, back.y) || 1;
      for (let i = 0; i < 7; i++) {
        const k = (this.clock * 3 + i * 0.37) % 1;
        const [x, y] = [p.x + (back.x / n) * (20 + k * 46) + (i - 3) * 5.5, p.y - lift - 4 + (back.y / n) * (20 + k * 46) + ((i * 5) % 7) - 3];
        const len = (1 - k) * 9;
        for (let d = 0; d < len; d += CELL) out.dots.push({ x: snap(x + (back.x / n) * d), y: snap(y + (back.y / n) * d), w: CELL, h: CELL, color: i % 2 ? 0xdff3ff : 0x9fd6ef, alpha: 1, glow: true });
      }
      return;
    }
    if (s.beam <= 0) return;
    const type = s.ship;
    const power = s.beam * (night ? 1 : 0.8);
    if (s.night === 1) { // solo explora: un foco que barre el suelo
      const a = this.clock * 0.9;
      const [x, y] = [s.x + Math.cos(a) * 0.5, s.y + Math.sin(a) * 0.5];
      out.units.push({ id: 'ufo:pool', art: { kind: 'pool', type }, x, y, alpha: power * 0.6, ground: true, light: true });
      return;
    }
    out.units.push({ id: 'ufo:pool', art: { kind: 'pool', type }, x: s.x, y: s.y, alpha: power, ground: true, light: true });
    out.units.push({ id: 'ufo:beam', art: { kind: 'beam', type, f: Math.floor(this.clock * 11) % RINGS }, x: s.x, y: s.y, alpha: power, light: true });
    // motas que suben
    const H = beamTop(type);
    const mote = type === 'scrap' ? 0xfff0b8 : 0xd8fffb;
    for (let i = 0; i < 20; i++) {
      const k = (this.clock * (0.5 + (i % 5) * 0.07) + i * 0.618) % 1;
      const r = 6 + (REACH - 6) * (1 - k);
      const big = i % 5 === 0 ? CELL * 2 : CELL;
      if (s.beam > 0.6) out.dots.push({ x: snap(p.x + Math.sin(i * 12.9) * r * 0.9), y: snap(p.y - k * H + Math.cos(i * 7.7) * r * 0.25), w: big, h: big, color: mote, alpha: 1, glow: true });
    }
    this._lifted(s, visit.stops[s.stop], visit, out);
  }

  /** Los que suben por el rayo, uno tras otro, y el coche que se lleva el chatarrero. */
  _lifted(s, stop, visit, out) {
    const total = (stop.n || 0) + (stop.cars || 0);
    const up = SHIPS[s.ship].alt - SHIPS[s.ship].lens - 9;
    for (let i = 0; i < total; i++) {
      const span = (RISE[1] - RISE[0]) / (1 + (total - 1) * 0.45);
      const k = (s.hold - RISE[0] - span * 0.45 * i) / span;
      if (k >= 1) continue;
      const seed = (Math.floor(stop.x) * 7 + Math.floor(stop.y) * 3 + i * 5) % 16;
      const off = total > 1 ? [Math.cos(i * 2.1) * 0.32, Math.sin(i * 2.1) * 0.32] : [0, 0];
      const q = clamp(k, 0, 1);
      const [x, y] = [s.x + off[0] * (1 - q), s.y + off[1] * (1 - q)];
      const lift = ease(q) * up;
      if (i >= (stop.n || 0)) {
        const dir = k <= 0 ? 0 : Math.floor(k * 7) % 4; // gira mientras sube
        out.units.push({ id: 'ufo:car', art: { kind: 'car', type: CARS[seed % 4], dir, color: PAINT[seed % 5], air: k > 0 }, x, y, lift: lift + (k > 0 ? Math.sin(this.clock * 9) * 0.6 : 0), alpha: clamp((1 - k) * 8, 0, 1), lit: 0.5 });
        continue;
      }
      const f = Math.floor(this.clock * ACTS.float.fps + i * 3) % ACTS.float.n;
      const turn = k <= 0 ? 0 : (Math.round((this.clock * (i % 2 ? -50 : 42) + i * 70) / 15) * 15 % 360 + 360) % 360 || 360;
      const art = k <= 0 ? { kind: 'man', look: `civ${seed}`, act: 'lookup', f: 3, seed } : { kind: 'man', look: `civ${seed}`, act: 'float', f, seed, turn };
      out.units.push({ id: `ufo:p${i}`, art, x, y, lift: k <= 0 ? 0 : lift + 4.5, flip: i % 2 === 1, alpha: clamp((1 - k) * 10, 0, 1), lit: 0.55 });
    }
  }

  // --- la defensa ---------------------------------------------------------------

  _defence(s, aliens, world, dt, out) {
    const { visit } = aliens;
    const { now, daySeconds, grid, dangers } = world;
    const order = visit && visit.team;
    let { team } = this;
    if (order && (!team || team.over !== null)) team = this.team = { order, path: null, at: null, d: 0, set: 0, men: [], over: null, joy: false, goal: null };
    if (!team) { if (dangers) dangers.posts = []; this._shoot(s, null, world, dt, out); return; }
    if (!order && team.over === null) { team.over = 0; team.joy = !!this.fall || aliens.downed > (this.downs ?? 0); }
    this.downs = aliens.downed;
    if (team.over !== null) team.over += dt;
    const alpha = team.over === null ? 1 : clamp(1 - (team.over - PARTY) / FADE, 0, 1);
    if (alpha <= 0) { this.team = null; if (dangers) dangers.posts = []; return; }

    // a dónde va: a una calle cerca de las paradas de esta noche; si cambian, recoge y se mueve
    const focus = aliens.focus();
    const moved = () => Math.hypot(team.goal.x - focus.x, team.goal.y - focus.y) > 1;
    if (team.over === null && (!team.path || (!visit.shot && !visit.down && moved()))) {
      team.goal = { x: focus.x, y: focus.y };
      const street = (x, y) => { const t = grid.getTile(x, y); return !!t.building; };
      const near = (ok) => spotsAround(grid, focus.x, focus.y, 3, 9, 1, 1, true, [], ok)[0];
      const spot = near((x, y) => street(x, y) && inSight(grid, x, y, true)) || near(street); // donde no lo tape una casa
      const from = team.at ? { gx: Math.floor(team.at.x), gy: Math.floor(team.at.y) } : order.from;
      Object.assign(team, { path: roadPath(grid, from, spot || focus), d: 0, set: 0, men: [] });
      const secs = (now - order.sent) * daySeconds;
      if (!team.at) team.d = clamp(team.path.len - Math.max(0, order.eta - now) * daySeconds * CRUISE, 0, team.path.len) * (secs > 0.5 ? 1 : 0); // partida cargada: ya iba de camino
    }
    const left = team.path.len - team.d;
    if (left > 0.01) {
      const time = Math.max(0.3, (order ? order.eta - now : 0) * daySeconds);
      // espera en la base hasta que toca salir, y llega a su hora
      if (left / CRUISE >= time - 0.1 || team.d > 0) team.d = Math.min(team.path.len, team.d + clamp(left / time, CRUISE, RUSH) * dt);
    } else team.set += dt;
    const p = along(team.path, team.d);
    team.at = p;
    const ready = team.set > SET_UP;
    if (team.d > 0 || left <= 0.01) out.units.push({ id: 'sam', art: { kind: 'car', type: ready ? 'samup' : 'sam', dir: p.dir, color: '#6b7544' }, x: p.x, y: p.y, alpha: Math.min(alpha, team.d * 2 || 1), lit: 0.45 });
    if ((team.d > 0 || left <= 0.01) && this.clock % 0.8 < 0.45) { // baliza ámbar sobre la cabina
      const q = iso(p.x, p.y);
      const fwd = [[1, 0.5], [-1, 0.5], [-1, -0.5], [1, -0.5]][p.dir || 0];
      const [x, y] = [snap(q.x + fwd[0] * 5), snap(q.y + fwd[1] * 5 - 8)];
      out.dots.push({ x: x - CELL * 2, y: y - CELL, w: CELL * 5, h: CELL * 3, color: 0xffb020, alpha, glow: true }, { x: x - CELL, y: y - CELL, w: CELL * 3, h: CELL * 2, color: 0xfff0b0, alpha, glow: true });
    }
    if (left <= 0.01 && !team.men.length && team.over === null) {
      team.men = ring(grid, p, 1.1, 3.2, 4).map((q, i) => new Extra(q, 'soldier', p, 0.3 + i * 0.35, ALERT, i));
    }
    const look = s || this.fall || { x: p.x + 1, y: p.y + 1 };
    team.men.forEach((m, i) => {
      const u = m.step(dt, look, team.over === null ? null : team.joy ? 'cheer' : 'shrug', this.random);
      if (u) out.units.push({ ...u, id: `sam:m${i}`, alpha: Math.min(u.alpha, alpha), lit: 0.35 }); // los focos del camión
    });
    if (dangers) dangers.posts = left <= 0.01 ? [{ x: p.x, y: p.y, w: 0, h: 0, r: 0, kind: 'post', soft: true, fall: { cut: [`${Math.floor(p.x / 2) * 2},${Math.floor(p.y / 2) * 2}`] } }] : [];
    this._shoot(s, { ...p, up: ready }, world, dt, out);
  }

  /** El misil: sale de los tubos, sube en curva y alcanza la nave o pasa de largo. */
  _shoot(s, base, { now, aliens }, dt, out) {
    const shot = aliens.visit && aliens.visit.shot;
    if (shot && s && (!this.missile || this.missile.shot !== shot)) {
      const from = base || { x: s.x + 5, y: s.y + 4, dir: 0 };
      const p = iso(from.x, from.y);
      const fwd = [[1, 0.5], [-1, 0.5], [-1, -0.5], [1, -0.5]][from.dir || 0];
      this.missile = { shot, from: { x: p.x + fwd[0] * 0.5, y: p.y + fwd[1] - 13 }, fwd, at: null, free: null };
      for (let i = 0; i < 12; i++) out.puffs.push({ x: p.x - fwd[0] * 5 + (this.random() - 0.5) * 7, y: p.y - fwd[1] * 5 - 2, vx: -fwd[0] * (4 + this.random() * 12), vy: -2 - this.random() * 5, r: 1.8 + this.random() * 2, life: 0.9 + this.random() * 0.8, ramp: SMOKE });
      out.puffs.push({ ...this.missile.from, vx: 0, vy: 0, r: 6, life: 0.28, ramp: FLAME, glow: true }); // fogonazo
      out.sounds.push({ name: 'missile', ...p });
    }
    const m = this.missile;
    if (!m) return;
    const old = m.at;
    if (shot === m.shot && s) {
      const k = clamp((now - shot.at) / (shot.to - shot.at), 0, 1);
      const q = iso(s.x, s.y);
      const to = { x: q.x, y: q.y - altitude(s) - 3 };
      const mid = { x: m.from.x + m.fwd[0] * 20, y: Math.min(m.from.y, to.y) - 26 };
      const e = k * k * 0.6 + k * 0.4; // acelera
      m.at = { x: (1 - e) ** 2 * m.from.x + 2 * e * (1 - e) * mid.x + e * e * to.x, y: (1 - e) ** 2 * m.from.y + 2 * e * (1 - e) * mid.y + e * e * to.y };
      if (old && dt > 0 && Math.hypot(m.at.x - old.x, m.at.y - old.y) > 0.01) m.v = { x: (m.at.x - old.x) / dt, y: (m.at.y - old.y) / dt };
      m.to = to;
    } else if (aliens.visit && aliens.visit.down) {
      blast(m.to.x, m.to.y, 1.5, out.puffs);
      out.sounds.push({ name: 'blast', ...m.to });
      this.missile = null;
      return;
    } else { // ha fallado: sigue de largo y estalla lejos
      m.free = (m.free || 0) + dt;
      if (m.free > 0.55 || !m.at || !m.v) {
        if (m.at) { blast(m.at.x, m.at.y, 0.7, out.puffs); out.sounds.push({ name: 'blast', ...m.at }); }
        this.missile = null;
        return;
      }
      const v = Math.hypot(m.v.x, m.v.y) || 1;
      const go = clamp(v, 90, 240);
      m.at = { x: m.at.x + (m.v.x / v) * go * dt, y: m.at.y + (m.v.y / v) * go * dt };
    }
    // cuerpo con su borde oscuro, llama y estela
    const v = m.v || { x: m.fwd[0], y: -1 };
    const n = Math.hypot(v.x, v.y) || 1;
    const body = (from, to, size, color) => { for (let d = from; d < to; d += CELL) { const w = size(d); out.dots.push({ x: snap(m.at.x + (v.x / n) * d - w / 2), y: snap(m.at.y + (v.y / n) * d - w / 2), w, h: w, color: color(d), alpha: 1, glow: true }); } };
    body(-3.5, 5, () => CELL * 5, () => 0x1a2034);
    body(-9, -3, (d) => CELL * (d < -6 ? 2 : 3), (d) => (d < -7 ? 0xff7b29 : d < -5 ? 0xffb347 : 0xfff4c2));
    body(-3, 4.5, () => CELL * 3, (d) => (d > 2.5 ? 0xd6453a : d < -2 ? 0x9aa3ad : 0xf6f2e6));
    if (old) for (let d = Math.hypot(m.at.x - old.x, m.at.y - old.y); d > 0; d -= 2.4) out.puffs.push({ x: m.at.x - (v.x / n) * (6 + d), y: m.at.y - (v.y / n) * (6 + d), vx: 0, vy: -1.5, r: 1.2 + this.random() * 0.8, life: 0.7 + this.random() * 0.5, ramp: SMOKE });
  }

  /** Toca el suelo: fuego, polvo y cascotes, o una columna de agua si cae al mar. */
  _crash(visit, grid, out) {
    if (visit && visit.down) { this.fall = { x: visit.down.x, y: visit.down.y }; return; }
    if (!this.fall) return;
    const { x, y } = this.fall;
    this.fall = null;
    const p = iso(x, y);
    const t = grid.getTile(Math.floor(x), Math.floor(y));
    const wet = t && t.terrain === 'water';
    out.sounds.push({ name: wet ? 'splash' : 'collapse', ...p });
    const ramp = wet ? SPRAY : DUST;
    if (!wet) for (let i = 0; i < 16; i++) out.puffs.push({ x: p.x + (this.random() - 0.5) * 30, y: p.y - 3 - this.random() * 8, vx: 2 + this.random() * 5, vy: -9 - this.random() * 12, r: 2.6 + this.random() * 2.6, life: 1.6 + this.random() * 1.6, ramp: SMOULDER }); // humo negro que tarda en irse
    if (!wet) for (const [dx, dy, k] of [[0, -4, 1.9], [-11, -1, 1.1], [12, 1, 1.2]]) blast(p.x + dx, p.y + dy, k, out.puffs);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      out.puffs.push({ x: p.x + Math.cos(a) * 12, y: p.y + Math.sin(a) * 6, vx: Math.cos(a) * (18 + this.random() * 20), vy: Math.sin(a) * 9 - (wet ? 26 : 5) * this.random() - 2, r: 2.4 + this.random() * 2.6, life: 0.9 + this.random() * 0.9, ramp: !wet && i % 6 === 0 ? FLAME : ramp, glow: !wet && i % 6 === 0 });
    }
  }

  // --- el día después -------------------------------------------------------------

  _marks(marks, { grid, night, bad }, dt, out) {
    const live = new Set();
    for (const m of marks) out.units.push({ id: `mark:${m.x},${m.y}`, art: { kind: 'mark', type: m.ship, tiles: soilAt(grid, m.x, m.y) }, x: m.x, y: m.y, alpha: 1, ground: true });
    for (const m of marks.slice(-MARKS)) {
      const key = `${m.x},${m.y}`;
      live.add(key);
      const out_ = night || bad;
      let c = this.crowds.get(key);
      if (!c) {
        if (out_) continue;
        const seed = Math.floor(m.x * 3 + m.y * 5);
        const spots = rim(grid, m, CROWD);
        c = { alpha: 1, people: spots.map((q, i) => {
          const d = Math.hypot(q.x - m.x, q.y - m.y) || 1;
          return new Extra(q, `civ${(seed + i * 5) % 16}`, { x: q.x + ((q.x - m.x) / d) * 1.2, y: q.y + ((q.y - m.y) / d) * 1.2 }, 0.5 + i * 0.8, GAWK, i + 9, WALK);
        }) };
        this.crowds.set(key, c);
      }
      c.alpha = clamp(c.alpha + (out_ ? -dt : dt), 0, 1);
      if (c.alpha <= 0) { this.crowds.delete(key); continue; }
      c.people.forEach((e, i) => {
        const u = e.step(dt, m, null, this.random);
        if (!u) return;
        out.units.push({ ...u, id: `mark:${key}:${i}`, alpha: Math.min(u.alpha, c.alpha) });
        if (i % 2 || (this.clock + i * 1.7) % GASP[0] > GASP[1] || c.alpha < 1) return;
        const p = iso(u.x, u.y); // «!» sobre la cabeza
        const [x, y] = [snap(p.x), snap(p.y - 12.5)];
        out.dots.push({ x: x - CELL, y: y - CELL, w: CELL * 3, h: CELL * 7, color: 0x2a2f3d, alpha: 1 }, { x, y, w: CELL, h: CELL * 3, color: 0xffd24a, alpha: 1 }, { x, y: y + CELL * 4, w: CELL, h: CELL, color: 0xffd24a, alpha: 1 });
      });
    }
    for (const key of this.crowds.keys()) if (!live.has(key)) this.crowds.delete(key);
  }

  /** Dan vueltas mareados, con estrellas sobre el gorro. */
  _returned(back, { grid }, dt, out) {
    const live = new Set();
    back.slice(-BACK).forEach((b, i) => {
      const key = `${b.x},${b.y},${b.day},${i}`;
      live.add(key);
      let h = this.home.get(key);
      if (!h) {
        const spots = ring(grid, b, 0.9, 3.4, BACK, 0.4);
        const at = spots[i % Math.max(1, spots.length)] || b;
        h = { x: at.x, y: at.y, x0: at.x, y0: at.y, seed: (i * 5 + Math.floor(b.x)) % 16, f: i * 2, turn: 0, goal: null, rest: 1 + i * 0.4, flip: false, back: false, seen: inSight(grid, Math.floor(at.x), Math.floor(at.y)) };
        this.home.set(key, h);
      }
      if (h.goal) {
        const [dx, dy] = [h.goal.x - h.x, h.goal.y - h.y];
        const d = Math.hypot(dx, dy);
        if (d < 0.03) { h.goal = null; h.rest = 2 + this.random() * 3; h.back = false; } else {
          const go = Math.min(d, WALK * 0.7 * dt) / d;
          h.x += dx * go;
          h.y += dy * go;
          h.flip = dx - dy < 0;
          h.back = dx + dy < -0.02;
        }
      } else if ((h.rest -= dt) <= 0) { // unos pasos en zigzag, sin alejarse
        const g = { x: h.x0 + (this.random() - 0.5) * 0.7, y: h.y0 + (this.random() - 0.5) * 0.7 };
        h.goal = free(grid, g.x, g.y) ? g : { x: h.x0, y: h.y0 };
      }
      const act = h.goal ? 'walk' : 'dizzy';
      h.f += dt * ACTS[act].fps * (h.goal ? 0.6 : 1);
      out.units.push({ id: `foil:${key}`, art: { kind: 'man', look: `foil${h.seed}`, act, f: Math.floor(h.f) % ACTS[act].n, seed: h.seed, back: h.back }, x: h.x, y: h.y, flip: h.flip, alpha: 1 });
      if (!h.seen) return; // tras una casa, las estrellas asomarían sobre el tejado
      const p = iso(h.x, h.y);
      for (let k = 0; k < 3; k++) { // estrellas en órbita; por detrás de la cabeza no se ven
        const a = this.clock * 4 + (k * Math.PI * 2) / 3;
        if (Math.sin(a) < -0.35) continue;
        const [x, y] = [snap(p.x + Math.cos(a) * 3.2), snap(p.y - 8.2 + Math.sin(a) * 1.1)];
        const color = k % 2 ? 0xfff6c8 : 0xffd24a;
        out.dots.push({ x: x - CELL, y, w: CELL * 3, h: CELL, color, alpha: 1 }, { x, y: y - CELL, w: CELL, h: CELL * 3, color, alpha: 1 });
      }
    });
    for (const key of this.home.keys()) if (!live.has(key)) this.home.delete(key);
  }
}
