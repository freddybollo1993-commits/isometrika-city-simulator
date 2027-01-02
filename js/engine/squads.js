/**
 * EQUIPOS DE RESPUESTA EN EL MAPA
 *
 * Cuando el alcalde ordena un plan, aquí se ve: llegan los vehículos, bajan los equipos, rodean a la criatura
 * y actúan (disparan, riegan o acordonan) hasta que el plan termina; entonces celebran y se marchan.
 * La simulación no sabe nada de esto. Sin código de pantalla: cada motor pide las piezas y una lista de
 * rectángulos de píxel (`dots`: trazadoras, chorros, chispas y humo), y los dibuja a su manera.
 */

import { dirOf } from './pixel/vehicle-art.js';
import { ACTS, muzzle } from './pixel/people-art.js';
import { cordonRadius } from './pixel/threat-art.js';
import { standBy, BODY as GIRTH } from './creatures.js';
import { roadPath, along } from './convoy.js';
import { Rescue } from './rescue.js';
import { Visitors } from './visitors.js';
import { HoodLife } from './hood-life.js';

const TEAM = {
  assault: { look: 'soldier', act: 'aim', men: 9, cars: ['apc', 'apc'], color: '#7d8a52', heli: true, fire: 'gun' },
  cleanup: { look: 'hazmat', other: 'hazmatB', act: 'spray', men: 7, cars: ['tanker', 'tanker'], color: '#e8a22c', fire: 'water' },
  quarantine: { look: 'police', act: null, men: 6, cars: ['police', 'police'], color: '#1e3a8a', fire: null },
  armed: { look: 'soldier', act: 'aim', men: 5, cars: ['apc'], color: '#7d8a52', fire: 'gun' },
  bio: { look: 'lab', act: 'spray', men: 4, cars: ['ambulance'], color: '#f3f6fa', fire: 'water' },
  chem: { look: 'chem', act: 'spray', men: 4, cars: ['tanker'], color: '#f08a3c', fire: 'water' },
};
const CALM = ['point', 'clip', 'phone', 'listen'];
const BODY = 1.5; // hueco que ocupa una criatura de escala 1, en casillas
const DRIVE = 2.4; // segundos que tarda en aparcar un vehículo
const CRUISE = 1.9; // casillas por segundo del convoy por la calle
const GAP = 1.9; // casillas entre dos vehículos del convoy
const RUN = 1.7; // casillas por segundo de quien baja del vehículo
const PARTY = 3; // segundos de celebración antes de irse
const FADE = 1.2;
export const STRIKE_TIME = 12; // lo que dura en pantalla el equipo enviado contra una criatura menor

const iso = (x, y) => ({ x: (x - y) * 16, y: (x + y) * 8 });
const ease = (t) => 1 - (1 - t) ** 3;

// --- efectos en píxeles -----------------------------------------------------
export const CELL = 0.5; // lado de un píxel de efecto, en píxeles de mundo
const snap = (v) => Math.round(v / CELL) * CELL;
const MAX_PUFFS = 120;
const SMOKE = [0xd8dce0, 0xb9c0c8, 0x9aa3ad];
const SOOT = [0x5c6068, 0x7d828b, 0x9aa3ad, 0xb9c0c8];
const PLUME = [0xff8a3c, 0x7a5a4c, 0x4a4d55, 0x5c6068, 0x7d828b];
const BLAST = [0xfff7b2, 0xffc24a, 0xff8a3c, 0x7d7f87, 0x5c6068];
const FOAM = [0xffffff, 0xe3f1f8, 0xb8d4e3];
const CORE = [0xffffff, 0xfff7b2, 0xffd45a, 0xff9e2c, 0xe0561c, 0x7a3a2c, 0x4a4d55];
const RING = [0xfff7b2, 0xffc24a, 0xff8a3c];
const SPARK = [0xfff7b2, 0xff9e2c];

/** Línea de píxeles por los puntos dados, juntando los que van seguidos en un solo rectángulo. */
function pixelLine(points, thick, color, glow, out, alpha = 1) {
  let run = null;
  const close = () => { if (run) out.push({ x: run.x, y: run.y, w: run.w, h: run.h, color, alpha, glow }); };
  for (const p of points) {
    if (!p) { close(); run = null; continue; }
    const [x, y] = [snap(p.x), snap(p.y)];
    if (run && y === run.y && x >= run.x && x <= run.x + run.w && run.h === thick) run.w = Math.max(run.w, x - run.x + thick);
    else if (run && y === run.y && x < run.x && x >= run.x - CELL && run.h === thick) { run.w += run.x - x; run.x = x; } else if (run && x === run.x && run.w === thick && y < run.y && y >= run.y - CELL) { run.h += run.y - y; run.y = y; } else if (run && x === run.x && run.w === thick && y >= run.y && y <= run.y + run.h) run.h = Math.max(run.h, y - run.y + thick);
    else { close(); run = { x, y, w: thick, h: thick }; }
  }
  close();
}

const SHAPES = new Map();
/** Tramos de un racimo de humo: radio en celdas, variante y huecos. Se calculan una vez y se reutilizan. */
function puffShape(cells, v, holes) {
  const key = (cells * 4 + v) * 8 + holes;
  if (SHAPES.has(key)) return SHAPES.get(key);
  const list = [];
  const r = cells * CELL;
  const lumps = [[0, 0, 0.78], [-0.5, 0.18, 0.52], [0.5, 0.1, 0.56], [(v - 1.5) * 0.24, -0.45, 0.5]];
  const R = Math.ceil((r * 1.15) / CELL) * CELL;
  for (let y = -R; y < R; y += CELL) {
    let run = null;
    for (let x = -R; x <= R; x += CELL) {
      let tone = -1;
      let best = Infinity;
      for (const [lx, ly, lr] of lumps) {
        const [dx, dy] = [(x + CELL / 2) / r - lx, (y + CELL / 2) / r - ly];
        const d = Math.hypot(dx, dy) / lr;
        if (d > 1 || d >= best) continue;
        best = d;
        const lit = -(dx * 0.7 + dy) / lr; // luz arriba a la izquierda
        tone = lit > 0.42 ? 2 : lit < -0.4 ? 0 : 1;
      }
      if (((Math.round(x / CELL) * 7 + Math.round(y / CELL) * 13 + 700) % 10) < holes) tone = -1;
      if (run && run.tone === tone) { run.w += CELL; continue; }
      if (run) list.push(run);
      run = tone < 0 ? null : { x, y, w: CELL, tone };
    }
    if (run) list.push(run);
  }
  SHAPES.set(key, list);
  return list;
}

/**
 * Bocanada de píxeles duros: racimo de tres bultos con sombra abajo a la derecha, tono medio y luz arriba a la
 * izquierda. Al envejecer recorre su rampa y se deshace por agujeros, sin difuminarse. Con `ring`, un aro que se abre.
 */
function drawPuff(q, out) {
  const k = q.age / q.life;
  const [cx, cy] = [snap(q.x), snap(q.y)];
  const glow = q.glow && k < 0.5;
  const put = (x, y, w, color) => out.push({ x: cx + x, y: cy + y, w, h: CELL, color, alpha: 1, glow });
  if (q.ring) {
    const R = q.r * (0.35 + 0.65 * Math.sqrt(k));
    const color = q.ramp[Math.min(q.ramp.length - 1, Math.floor(k * q.ramp.length))];
    for (let y = -snap(R * 0.7); y <= R * 0.7; y += CELL) {
      const w = snap(R * Math.sqrt(Math.max(0, 1 - (y / (R * 0.7)) ** 2)));
      const inner = snap((R - 0.8) * Math.sqrt(Math.max(0, 1 - (y / ((R - 0.8) * 0.7)) ** 2)));
      if (w <= inner) continue;
      if (inner <= 0) put(-w, y, w * 2, color);
      else { put(-w, y, w - inner, color); put(inner, y, w - inner, color); }
    }
    return;
  }
  const r = q.r * (k < 0.25 ? 0.6 + k * 1.6 : 1 - (k - 0.25) * 0.5);
  const n = q.ramp.length - 1;
  const tone = Math.min(n, Math.floor(k * (n + 1)));
  const tones = [q.ramp[Math.min(n, tone + 1)], q.ramp[tone], q.ramp[Math.max(0, tone - 1)]];
  if (r < 1) { put(-CELL, -CELL, CELL * 2, tones[2]); put(-CELL, 0, CELL * 2, tones[1]); return; }
  if (q.v === undefined) q.v = Math.floor(Math.random() * 4);
  const holes = k > 0.88 ? 6 : k > 0.76 ? 3 : k > 0.65 ? 1 : 0;
  for (const s of puffShape(Math.round(r / CELL), q.v, holes)) put(s.x, s.y, s.w, tones[s.tone]);
}

/** Manguera por el suelo, en curva, desde los pies hasta el camión más cercano. */
function hoseLine(p, cars, turn) {
  const ends = cars.map((c) => iso(c.x - [0.42, 0, -0.42, 0][c.dir], c.y - [0, 0.42, 0, -0.42][c.dir])); // sale de la trasera, donde va la cisterna
  const end = ends.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
  const from = { x: p.x - turn * 1.2, y: p.y };
  const mid = { x: from.x - turn * 12, y: Math.max(from.y, end.y) + 9 }; // sale hacia atrás y da un rodeo
  const pts = [];
  const n = Math.ceil((Math.hypot(end.x - from.x, end.y - from.y) + 24) / CELL);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const q = 1 - k;
    pts.push({ x: q * q * from.x + 2 * q * k * mid.x + k * k * end.x, y: q * q * from.y + 2 * q * k * mid.y + k * k * end.y });
  }
  const out = [];
  pixelLine(pts.map((q) => ({ x: q.x, y: q.y + CELL })), CELL, 0x2b3138, false, out);
  pixelLine(pts, CELL, 0x66717c, false, out);
  return out;
}

/** Inclinación (0, 1 o 2) con la que se apunta de `from` a `to`, en pantalla. */
const tiltOf = (from, to) => {
  const a = Math.atan2(from.y - to.y, Math.abs(to.x - from.x));
  return a < 0.32 ? 0 : a < 0.9 ? 1 : 2;
};
/** Explosión: núcleo claro, anillo de fuego que se abre y humo oscuro que sube. `k`: tamaño. */
export function blast(x, y, k, puffs) {
  puffs.push({ x, y, vx: 0, vy: 0, r: 12 * k, life: 0.34, ramp: RING, glow: true, ring: true });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + Math.random();
    puffs.push({ x: x + Math.cos(a) * 2 * k, y: y + Math.sin(a) * 1.4 * k, vx: Math.cos(a) * 24 * k, vy: Math.sin(a) * 15 * k - 6, r: (1.3 + Math.random()) * k, life: 0.35 + Math.random() * 0.3, ramp: BLAST, glow: true });
  }
  puffs.push({ x, y, vx: 0, vy: -3, r: 5 * k, life: 0.6, ramp: CORE, glow: true });
  for (let i = 0; i < 4; i++) puffs.push({ x: x + (Math.random() - 0.5) * 6 * k, y: y - 1, vx: 1 + Math.random() * 4, vy: -11 - Math.random() * 8, r: (2 + Math.random() * 1.4) * k, life: 1 + Math.random() * 0.8, ramp: PLUME });
}

/** Distancia de un punto al tramo a–b. */
const offLine = (p, a, b) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
};

/** Casillas libres alrededor de (cx, cy), de la mejor a la peor, separadas entre sí al menos `gap`. */
export function spotsAround(grid, cx, cy, from, to, count, gap, road = false, taken = [], ok = null) {
  const list = [];
  for (let y = Math.floor(cy - to); y <= cy + to; y++) {
    for (let x = Math.floor(cx - to); x <= cx + to; x++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const d = Math.hypot(px - cx, py - cy);
      if (d < from || d > to) continue;
      const t = grid.getTile(x, y);
      if (!t || t.terrain === 'water') continue;
      const street = !!t.building && t.building.id === 'road';
      if ((t.building && !street) || (ok && !ok(x, y))) continue;
      // cerca, por delante de la criatura y sin árboles encima ni delante; los vehículos, en la calle
      const hidden = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]].some(([i, j]) => { const q = grid.getTile(x + i, y + j); return q && q.deco; });
      list.push({ x: px, y: py, cost: (d - from) * 0.5 - ((px - cx) + (py - cy)) * 0.24 + (t.deco ? 1.2 : 0) + (hidden ? 1.6 : 0) + (road && !street ? 0.8 : 0) });
    }
  }
  // de uno en uno: el mejor sitio, contando que estar cerca de otro lo empeora (así rodean en vez de amontonarse)
  const out = [];
  while (out.length < count) {
    let best = null;
    for (const s of list) {
      let cost = s.cost;
      for (const q of [...taken, ...out]) {
        const d = Math.hypot(q.x - s.x, q.y - s.y);
        cost += d < gap ? Infinity : 1.2 / d;
      }
      if (cost < Infinity && (!best || cost < best.cost)) best = { s, cost };
    }
    if (!best) break;
    out.push(best.s);
  }
  return out;
}

class Squad {
  constructor(plan) {
    this.plan = plan;
    this.def = TEAM[plan];
    this.clock = 0;
    this.over = null; // segundos desde que acabó
    this.men = [];
    this.cars = [];
    this.alpha = 1;
    this.beat = 0;
  }

  /** `ring`: radio del cerco de la cuarentena; el equipo se queda fuera, repartido. `ends`: por dónde llega cada vehículo. */
  deploy(grid, at, scale, ring, ends = null) {
    this.at = { x: at.x, y: at.y };
    this.clock = 0;
    const { def } = this;
    const r = ring ? ring + 1 : BODY * scale + 0.7;
    const outside = ring ? (x, y) => Math.max(Math.abs(x + 0.5 - at.x), Math.abs(y + 0.5 - at.y)) >= ring + 0.9 : null;
    const parked = spotsAround(grid, at.x, at.y, r + 1, r + 5, def.cars.length, ring ? 6 : 3, true, [], outside);
    this.cars = parked.map((s, i) => {
      const [dx, dy] = [at.x - s.x, at.y - s.y];
      const dir = Math.abs(dx) > Math.abs(dy) ? dirOf(Math.sign(dx), 0) : dirOf(0, Math.sign(dy) || 1);
      const back = [[-1, 0], [0, -1], [1, 0], [0, 1]][dir];
      const from = ends && ends[i] ? ends[i] : { x: s.x + back[0] * 5, y: s.y + back[1] * 5 };
      return { ...s, type: def.cars[i], dir, x0: from.x, y0: from.y, next: 1 + i * 1.3 };
    });
    // nadie se pone delante del cañón ni dispara o riega por encima de un vehículo
    const clear = def.fire ? (x, y) => parked.every((c) => offLine({ x: x + 0.5, y: y + 0.5 }, c, at) > 0.8 && offLine(c, { x: x + 0.5, y: y + 0.5 }, at) > 0.8) : outside;
    const spots = spotsAround(grid, at.x, at.y, r, r + 3, def.men, ring ? 2.4 : 1.1, false, parked, clear);
    this.men = spots.map((s, i) => {
      const car = this.cars[i % Math.max(1, this.cars.length)] || s;
      return { ...s, seed: (i * 7 + 3) % 12, x0: car.x, y0: car.y, wait: DRIVE + 0.15 * i, next: (i * 0.37) % 1.4, burst: 0, f: i, look: (i % 2 && def.other) || def.look, calm: CALM[i % CALM.length] };
    });
  }

  step(dt, target, out) {
    const { def } = this;
    this.clock += dt;
    if (this.over !== null) this.over += dt;
    this.alpha = this.over === null ? 1 : Math.max(0, 1 - Math.max(0, this.over - PARTY) / FADE);
    const goal = target && target.alpha > 0.5 ? target : null;
    const near = goal && Math.hypot(goal.x - this.at.x, goal.y - this.at.y) < 5;
    const active = this.over === null && near && !this.hold;
    const aim = goal && { ...iso(goal.x, goal.y), goal };
    const body = goal ? goal.scale : 1;
    const hit = (spread = 1) => ({ x: aim.x + (Math.random() - 0.5) * 22 * body * spread, y: aim.y - 8 * body - Math.random() * 14 * body });

    for (const c of this.cars) {
      const t = Math.min(1, this.clock / DRIVE);
      // en escuadra: primero un eje y luego el otro, girando
      const [dx, dy] = [c.x - c.x0, c.y - c.y0];
      const [lx, ly] = [Math.abs(dx), Math.abs(dy)];
      const d = ease(t) * (lx + ly);
      const yFirst = c.dir % 2 === 0; // acaba mirando a la criatura
      const kx = Math.max(0, Math.min(1, (yFirst ? d - ly : d) / (lx || 1)));
      const ky = Math.max(0, Math.min(1, (yFirst ? d : d - lx) / (ly || 1)));
      const x = c.x0 + dx * (lx ? kx : 1);
      const y = c.y0 + dy * (ly ? ky : 1);
      const onY = yFirst ? d < ly : d > lx;
      const dir = t >= 1 || lx + ly < 0.05 ? c.dir : onY ? dirOf(0, Math.sign(dy) || 1) : dirOf(Math.sign(dx) || 1, 0);
      out.units.push({ id: `car${c.type}${this.cars.indexOf(c)}`, art: { kind: 'car', type: c.type, dir, color: def.color }, x, y, alpha: this.alpha });
      if (!active || t < 1 || def.fire !== 'gun') continue;
      if ((c.next -= dt) > 0) continue;
      c.next = 1.3 + Math.random() * 0.9;
      // cañonazo: fogonazo en la boca, impacto y humo
      const p = iso(x, y);
      const mouth = { x: p.x + [6.5, -6.5, -6.5, 6.5][c.dir], y: p.y + [-4, -4, -10.5, -10.5][c.dir] };
      const end = hit(0.8);
      out.shots.push({ from: mouth, to: end, len: 7, thick: 1, speed: 300, shell: goal, size: 1 });
      const aside = Math.sign(end.x - mouth.x) || 1;
      out.puffs.push({ x: mouth.x + aside, y: mouth.y - 0.5, vx: 0, vy: -2, r: 3, life: 0.28, ramp: SPARK, glow: true });
      for (let i = 0; i < 6; i++) out.puffs.push({ x: mouth.x + (Math.random() - 0.5) * 4, y: mouth.y - 0.5, vx: aside * Math.random() * 9 - 2, vy: -4 - Math.random() * 6, r: 1.5 + Math.random() * 1.2, life: 0.8 + Math.random() * 0.7, ramp: SMOKE });
      out.bang = p;
    }

    if (active && def.fire === 'gun' && this.clock > DRIVE + 2) {
      // el caparazón castigado no deja de humear
      if ((this.wisp = (this.wisp || 0) - dt) <= 0) {
        this.wisp = 0.1;
        const at = hit(0.8);
        out.puffs.push({ x: at.x, y: at.y - 2 * body, vx: 2 + Math.random() * 3, vy: -9 - Math.random() * 5, r: 1.8 + Math.random() * 1.8, life: 1.1 + Math.random() * 0.9, ramp: SOOT });
      }
    }

    for (const m of this.men) {
      const far = Math.hypot(m.x - m.x0, m.y - m.y0) || 0.01;
      const t = Math.min(1, Math.max(0, ((this.clock - m.wait) * RUN) / far));
      if (this.clock < m.wait) continue;
      const x = m.x0 + (m.x - m.x0) * t;
      const y = m.y0 + (m.y - m.y0) * t;
      const look = t < 1 ? { x: m.x - m.x0, y: m.y - m.y0 } : { x: (goal || this.at).x - x, y: (goal || this.at).y - y };
      const side = look.x - look.y; // a la derecha de la pantalla
      const back = look.x + look.y < -0.4;
      let act = t < 1 ? 'run' : this.over !== null ? 'cheer' : active && def.act ? def.act : def.act ? 'listen' : m.calm;
      const p = iso(x, y);
      const armed = act === 'aim' || act === 'spray';
      const mark = armed && { x: aim.x, y: aim.y - 14 * body };
      const tilt = armed ? tiltOf({ x: p.x, y: p.y - 4 }, mark) : 0;
      if (armed) act += tilt;
      m.f += dt * ACTS[act].fps;
      let f = Math.floor(m.f) % ACTS[act].n;
      const turn = side < 0 ? -1 : 1;
      if (armed && def.act === 'aim') {
        // ráfagas cortas, cada uno a su ritmo
        if (m.burst > 0) {
          m.burst -= dt;
          if ((m.gap = (m.gap || 0) - dt) <= 0) {
            m.gap = 0.09;
            const tip = muzzle(tilt, 14);
            out.shots.push({ from: { x: p.x + turn * tip.x, y: p.y + tip.y }, to: hit(), len: 6, thick: 2 * CELL, speed: 300 });
            out.bang = out.bang || p;
          }
        } else if ((m.next -= dt) <= 0) {
          m.next = 0.25 + Math.random() * 0.6;
          m.burst = 0.35 + Math.random() * 0.35;
        }
        f = m.burst > 0 ? Math.floor(m.f) % 2 : 2 + (Math.floor(m.f / 6) % 2);
      } else if (armed) {
        // chorro en arco, con salpicaduras donde cae
        const tip = muzzle(tilt, 7);
        const from = { x: p.x + turn * tip.x, y: p.y + tip.y };
        m.aim = m.aim || { x: ((m.f * 5) % 7 - 3) * 5 * body, y: -8 * body - (m.seed % 4) * 4 * body }; // cada uno riega su parte
        const end = { x: aim.x + m.aim.x + Math.sin(this.clock * 2 + m.seed) * 2, y: aim.y + m.aim.y };
        const rise = 8 + tilt * 3; // sube por encima del blanco y cae sobre él
        if (!m.hose && this.cars.length) m.hose = hoseLine(p, this.cars, turn);
        if (m.hose) out.floor.push(...m.hose);
        const n = Math.ceil(Math.hypot(end.x - from.x, end.y - from.y) / CELL) + 8;
        const core = [];
        const rim = [];
        for (let i = 0; i <= n; i++) {
          const k = i / n;
          const flow = i - Math.floor(this.clock * 110) + m.seed * 5; // lo que avanza el agua
          // los que riegan de frente abren el arco hacia su lado, para que no parezca una recta
          const at = { x: from.x + (end.x - from.x) * k - turn * Math.sin(k * Math.PI) * tilt * 3.5, y: from.y + (end.y - from.y) * k - Math.sin(k * Math.PI) * rise };
          // se va rompiendo en gotas según se aleja
          const gap = k > 0.4 && ((flow % 13) + 13) % 13 < (k - 0.35) * 15;
          core.push(gap ? null : at);
          rim.push(gap && ((flow % 13) + 13) % 13 > 1 ? null : { x: at.x, y: at.y + CELL });
          if (k > 0.3 && ((flow % 9) + 9) % 9 === 0) out.dots.push({ x: snap(at.x + ((i * 7) % 5) * (0.4 + k) - 1), y: snap(at.y + 1 + ((i * 3) % 4) * k), w: CELL, h: CELL, color: 0xb8e6f5, alpha: 1 });
        }
        pixelLine(rim, CELL, 0x69c8e8, false, out.dots);
        pixelLine(core, CELL, 0xe8fbff, false, out.dots);
        if (Math.random() < dt * 5) out.puffs.push({ x: end.x, y: end.y, vx: (Math.random() - 0.5) * 16, vy: -6 - Math.random() * 6, r: 0.8 + Math.random() * 0.8, life: 0.35 + Math.random() * 0.35, ramp: FOAM });
      }
      out.units.push({ id: `m${m.x},${m.y}`, art: { kind: 'man', look: m.look, act, f, seed: m.seed, back }, x, y, flip: side < 0, alpha: this.alpha });
    }

    if (def.heli) this._heli(dt, active, aim, hit, out);
  }

  /** Va y viene por el costado izquierdo de la criatura, sobre terreno libre, y dispara cuando la tiene de cara. */
  _heli(dt, active, aim, hit, out) {
    const half = 6; // segundos por pasada
    const t = Math.max(0, this.clock - 1.5);
    const k = t / half;
    const way = Math.floor(k) % 2;
    const u = way ? 1 - (k % 1) : k % 1;
    const s = (0.5 - Math.cos(u * Math.PI) / 2) * 2 - 1; // frena en los extremos
    const gone = this.over === null ? 0 : Math.max(0, this.over - 1) * 5;
    const come = 16 * (1 - ease(Math.min(1, t / 3.5))); // llega volando desde fuera
    const x = this.at.x + 0.6 + s * 1.4 + (way ? -gone : gone) - come;
    const y = this.at.y + 3.2;
    const lift = 48 + Math.sin(this.clock * 1.8) * 1.6 + gone * 3;
    const alpha = Math.min(1, t * 2) * this.alpha;
    if (alpha <= 0) return;
    out.units.push({ id: 'shade', art: { kind: 'shade' }, x, y, alpha, ground: true });
    out.units.push({ id: 'heli', art: { kind: 'car', type: 'heli', dir: way ? 2 : 0, color: '#5b6872', scale: 1.25 }, x, y, lift, alpha, sky: 1 });
    out.units.push({ id: 'rotor', art: { kind: 'rotor', f: Math.floor(this.clock * 22) % 4 }, x, y, lift: lift + 9.6, alpha, sky: 2 });
    if (!active || come > 1) return;
    if ((this.rocket = (this.rocket === undefined ? 1 : this.rocket) - dt) <= 0) {
      // cohete, con su estela
      this.rocket = 1.7 + Math.random() * 0.8;
      const q = iso(x, y);
      out.shots.push({ from: { x: q.x + (way ? -4 : 4), y: q.y - lift + 2 }, to: hit(0.9), len: 4, thick: 1.5, speed: 130, trail: true, shell: aim.goal, size: 1.15 });
    }
    this.beat -= dt;
    if (this.beat < 0) this.beat = 1.6 + Math.random();
    if (this.beat > 0.9) return;
    if ((this.gap = (this.gap || 0) - dt) > 0) return;
    this.gap = 0.09;
    const p = iso(x, y);
    out.shots.push({ from: { x: p.x + (way ? -7 : 7), y: p.y - lift }, to: hit(), len: 7, thick: 2 * CELL, speed: 300 });
    out.bang = out.bang || p;
  }
}

export class Squads {
  constructor() {
    this.squads = new Map();
    this.shots = []; // trazadoras en vuelo
    this.puffs = []; // humo, chispas y espuma
    this.rescue = new Rescue(); // policía, bomberos y curiosos tras un derrumbe
    this.visitors = new Visitors(); // la nave, su rayo, el camión antiaéreo y lo que dejan detrás
    this.hoodLife = new HoodLife(); // quién anda por los solares de cada barrio
    this.convoys = new Map(); // equipos de camino: { path, plan, at, ends }
  }

  /**
   * Avanza `dt` segundos.
   * @param {{grid, crisis, threats, actors: Map}} world `actors`: criaturas en pantalla (creatures.js)
   * @returns {{units: object[], dots: object[], floor: object[], bang: object|null, sounds: object[]}}
   *   `dots` y `floor` (lo que va pegado al suelo): { x, y, w, h, color, alpha, glow }
   */
  update(dt, { grid, crisis, threats, actors, now = 0, daySeconds = 40, dangers = null, bad = false, aliens = null, night = false, hood = null }) {
    const out = { units: [], dots: [], floor: [], puffs: [], shots: [], bang: null, sounds: [] };
    const live = new Set();
    const coming = new Set();
    /** Convoy por la calle hasta que da la hora de llegada. */
    const drive = (id, plan, from, eta, at) => {
      coming.add(id);
      let c = this.convoys.get(id);
      if (!c || c.plan !== plan || Math.hypot(c.at.x - at.x, c.at.y - at.y) > 4) {
        const [spot] = spotsAround(grid, at.x, at.y, 3.5, 8, 1, 1, true);
        c = { plan, at: { x: at.x, y: at.y }, path: roadPath(grid, from, spot || at), ends: [] };
        this.convoys.set(id, c);
      }
      const left = Math.max(0, eta - now) * daySeconds; // segundos que faltan
      const { cars, color } = TEAM[plan];
      cars.forEach((type, i) => {
        const d = c.path.len - left * CRUISE - i * GAP;
        c.ends[i] = along(c.path, d);
        if (d <= 0) return;
        out.units.push({ id: `${id}:go${i}`, art: { kind: 'car', type, dir: c.ends[i].dir, color }, x: c.ends[i].x, y: c.ends[i].y, alpha: Math.min(1, d) });
      });
    };
    const run = (id, plan, actor, at, scale, ring = 0, trip = id) => {
      live.add(id);
      let q = this.squads.get(id);
      if (q && (q.plan !== plan || Math.hypot(q.at.x - at.x, q.at.y - at.y) > 2.5)) q = null; // otro plan u otro barrio: se despliega de nuevo
      if (!q) {
        q = new Squad(plan);
        const c = this.convoys.get(trip);
        q.deploy(grid, at, scale, ring, c && c.plan === plan ? c.ends : null);
        this.convoys.delete(trip);
        this.squads.set(id, q);
      }
      q.actor = actor;
      return q;
    };
    const plan = crisis && (crisis.phase === 'active' || crisis.phase === 'signs') && crisis.response;
    if (plan && crisis.deployed === false) {
      if (this.goalDay !== Math.floor(now)) { this.goalDay = Math.floor(now); this.goal = crisis._nearestBuilding(); }
      const b = this.goal;
      drive('crisis', plan.id, plan.from, plan.eta, crisis.creature && crisis.creature.arrived ? crisis.creature : b ? { x: b.gx + 0.5, y: b.gy + 0.5 } : crisis.point);
    } else if (plan) {
      const a = actors.get('crisis');
      const c = crisis.creature || { x: crisis.point.gx + 0.5, y: crisis.point.gy + 0.5, arrived: false };
      if (a) {
        // si aún viene de camino, se la espera junto al edificio al que se dirige
        const old = this.squads.get('crisis');
        let at = c.arrived ? a.spot : old && old.over === null && old.plan === crisis.response.id ? old.at : null;
        if (!at) {
          const b = crisis._nearestBuilding();
          at = b ? standBy(grid, b.gx + 0.5, b.gy + 0.5, GIRTH.sea * a.scale, a) : c;
        }
        // la cuarentena rodea el cerco (threat-art.js), no a la criatura
        const cordon = crisis.response.id === 'quarantine';
        if (cordon) at = { x: Math.floor(c.x) + 0.5, y: Math.floor(c.y) + 0.5 };
        run('crisis', crisis.response.id, a, at, a.scale, cordon ? cordonRadius(crisis.size) : 0).hold = crisis.phase !== 'active' || !c.arrived;
      }
    }
    for (const t of (threats && threats.active) || []) for (const m of t.missions || []) drive(`m${m.id}`, m.team, m.from, m.eta, t);
    for (const s of (threats && threats.strikes) || []) {
      if (s.done) continue;
      const a = actors.get(`t${s.threat}`);
      const q = run(`s${s.id}`, s.team, a, a ? (a.spot || a) : s, a ? a.scale : 0.8, 0, `m${s.mission}`);
      if (q.clock > STRIKE_TIME) s.done = true;
    }
    for (const id of this.convoys.keys()) if (!coming.has(id)) this.convoys.delete(id);
    for (const [id, q] of this.squads) {
      if (!live.has(id) && q.over === null) q.over = 0;
      if (q.alpha <= 0 && q.over !== null) { this.squads.delete(id); continue; }
      const from = out.units.length;
      q.step(dt, q.actor, out);
      for (let i = from; i < out.units.length; i++) out.units[i].id = `${id}:${out.units[i].id}`;
    }
    this.visitors.update(dt, { grid, aliens, now, daySeconds, night, bad, dangers }, out);
    if (hood) this.hoodLife.update(dt, { grid, night, bad, ...hood }, out);
    this._fly(dt, out);
    if (dangers) out.units.push(...this.rescue.update(dt, { grid, falls: dangers.falls, list: dangers.list, bad }));
    return out;
  }

  /** Mueve trazadoras y bocanadas y las deja en `out.dots`. */
  _fly(dt, out) {
    this.shots.push(...out.shots.map((s) => ({ ...s, far: Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) || 1, gone: s.len })));
    this.shots = this.shots.filter((s) => {
      const at = (d) => ({ x: s.from.x + ((s.to.x - s.from.x) * d) / s.far, y: s.from.y + ((s.to.y - s.from.y) * d) / s.far });
      if (s.gone >= s.far) {
        // da en el caparazón
        const { x, y } = s.to;
        if (s.shell) {
          s.shell.hurt = 0.12;
          blast(x, y, s.size, out.puffs);
        } else out.puffs.push({ x, y, vx: 0, vy: -3, r: 0.9, life: 0.13, ramp: SPARK, glow: true });
        return false;
      }
      const line = (d0, d1, color) => {
        const pts = [];
        for (let d = Math.max(0, d0); d <= Math.min(s.far, d1); d += CELL / 2) pts.push(at(d));
        pixelLine(pts, s.thick, color, true, out.dots);
      };
      line(s.gone - s.len, s.gone - s.len * 0.55, 0xff9e2c);
      line(s.gone - s.len * 0.55, s.gone, 0xfff7b2);
      if (s.trail) { const q = at(s.gone - s.len); out.puffs.push({ ...q, vx: 0, vy: -2, r: 1 + Math.random() * 0.6, life: 0.5 + Math.random() * 0.4, ramp: SMOKE }); }
      s.gone += s.speed * dt;
      return true;
    });
    this.puffs = [...this.puffs, ...out.puffs.map((q) => ({ ...q, age: 0 }))].slice(-MAX_PUFFS).filter((q) => {
      q.age += dt;
      if (q.age >= q.life) return false;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      drawPuff(q, out.dots);
      return true;
    });
  }
}
