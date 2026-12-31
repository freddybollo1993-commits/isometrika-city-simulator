/**
 * LO QUE SE VE DEL TIEMPO
 * Traduce el tiempo de la simulación (weather.js y disasters.js) a cosas que dibujar. No sabe de Pixi ni de
 * Canvas: entrega láminas de pantalla, imágenes colocadas en el mundo y tintes, y cada motor los pinta.
 *
 *   sheets  láminas que se repiten por toda la pantalla: { key, x, y, scale, alpha, flip }
 *   clouds  sombras de nubes sobre la ciudad: { x, y, scale, alpha } (en coordenadas de mundo)
 *   sprites { key, x, y, scale, alpha, z, layer, flip }: (x, y) es el punto de apoyo en el mundo
 *           layer: 'ground' charcos · 'object' ordenados con los edificios · 'air' por encima · 'light' sobre la noche
 *   tint    color que se multiplica sobre la ciudad · veil  color encima · flash  destello de un rayo
 *   zone    casillas amenazadas; `zoneId` cambia cuando hay que volver a dibujarlas
 */

import { CONFIG } from '../game/config.js';
import { IsoMath } from './iso.js';
import { hash01 } from './pixel/pixel-canvas.js';
import * as art from './pixel/weather-art.js';

const NONE = { rain: 0, pour: 0, snow: 0, blizzard: 0, cloud: 0, gust: 0, dim: 0, fog: 0, heat: 0, wall: 0, wet: 0, drift: 0, edge: 0, leaves: 0, squall: 0 };

/** Cuánto hay de cada cosa con cada tiempo. `hue` es la luz del día: se multiplica sobre la ciudad con la fuerza de `dim`. */
const LOOK = {
  clear: {},
  cloudy: { cloud: 0.8, dim: 0.14, hue: 0x8291b5 },
  fog: { fog: 1, cloud: 0.3, dim: 0.3, hue: 0xb4c6d8 },
  wind: { gust: 0.6, cloud: 0.35, leaves: 0.55 },
  rain: { rain: 1, cloud: 0.6, dim: 0.52, wet: 1, hue: 0x7f90b8 },
  snow: { snow: 1, cloud: 0.4, dim: 0.3, drift: 0.5, hue: 0xa3b8dc },
  storm: { rain: 1, pour: 0.6, cloud: 0.9, dim: 0.95, gust: 0.35, wet: 1, edge: 0.65, leaves: 0.3, hue: 0x6575a6 },
  heat: { heat: 1, dim: 0.45, hue: 0xffd08a },
  hurricane: { rain: 0.5, squall: 1, cloud: 1, dim: 1, gust: 1, wet: 1, edge: 0.85, leaves: 0.6, hue: 0x5f7c94 },
  eye: { wall: 1, dim: 0.7, wet: 1, edge: 1, hue: 0xcfd3c4 },
  flood: { rain: 1, cloud: 0.6, dim: 0.6, wet: 1, hue: 0x7b90a8 },
  tornado: { rain: 0.25, cloud: 1, dim: 0.85, gust: 0.8, edge: 0.65, leaves: 1, hue: 0x8d9a78 },
  blizzard: { snow: 0.7, blizzard: 1, dim: 1, gust: 0.7, drift: 1, edge: 0.5, hue: 0x7192cf },
};
const SLOW = { wet: 0.12, drift: 0.12 }; // por segundo: los charcos y la nieve tardan en irse
const MAX_PUDDLES = 90;
const MAX_SPLASHES = 34;
const BOLT_S = 0.42;
const SPARK_S = 0.4;
const FPS = 12;

const rgb = (n) => [n >> 16, (n >> 8) & 255, n & 255];

/** Imagen de una clave («puddle|2|1»). */
export function weatherArt(key) {
  const [name, a, b] = key.split('|');
  return art[name](...[a, b].filter((v) => v !== undefined).map((v) => (/^\d+$/.test(v) ? +v : v)));
}
/** Estas se amplían suavizadas; las demás conservan el píxel. */
export const SMOOTH = new Set(['cloudShade', 'vignette', 'flare']);

const smooth = (from, to, v) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

export class WeatherView {
  constructor() {
    this.level = { ...NONE };
    this.hue = rgb(0x8291b5);
    this.time = 0;
    this.started = false;
    this.bolts = [];
    this.lastBolt = -1;
    this.spots = { at: -1, list: [] };
    this.gusts = [];
    this.out = { sheets: [], sprites: [], clouds: null, tint: 0, tintColor: 0x8291b5, veil: 0, veilColor: 0xf59e2e, flash: 0, zone: null, zoneId: 0, gust: 0, rainbow: 0, wall: 0 };
  }

  /**
   * @param {number} dt segundos de reloj (0 en pausa)
   * @param {{sim, grid, camera, width, height, hour:number, night:boolean, heads?:{x,y,z,seed}[]}} w
   */
  update(dt, w) {
    const { sim, camera } = w;
    const o = this.out;
    o.sheets.length = o.sprites.length = 0;
    o.flash = 0;
    if (!sim || !sim.weather) return o;
    this.time += dt;
    const d = sim.disasters;
    const goal = { ...NONE, ...LOOK[sim.weather.now] };
    const bow = sim.weather.rainbow() && !w.night && w.hour < 0.62;
    if (bow) Object.assign(goal, { wet: 0.9, dim: 0.35, hue: 0xffdcae }); // recién llovido: suelo mojado y luz dorada
    if (goal.hue) { const k = this.started ? Math.min(1, dt * 0.9) : 1; rgb(goal.hue).forEach((c, i) => { this.hue[i] += (c - this.hue[i]) * k; }); }
    const L = this.level;
    if (!sim.weather.enabled) goal.cloud = 0;
    for (const k of Object.keys(NONE)) {
      if (!this.started) { L[k] = goal[k]; continue; } // partida recién abierta: el tiempo ya está puesto
      const rate = (SLOW[k] && goal[k] < L[k] ? SLOW[k] : 0.55) * dt;
      L[k] = L[k] < goal[k] ? Math.min(goal[k], L[k] + rate) : Math.max(goal[k], L[k] - rate);
    }
    const wind = sim.weather.wind();
    const side = wind.dx - wind.dy; // hacia la derecha de la pantalla
    if (!this.blow || Math.abs(side) > 0.25) this.blow = side < 0 ? -1 : 1;
    o.gust = L.gust;

    const z = camera.zoom;
    const cx = camera.x + (camera.shakeOffsetX || 0);
    const cy = camera.y + (camera.shakeOffsetY || 0);
    const view = { x0: -cx / z, y0: -cy / z, x1: (w.width - cx) / z, y1: (w.height - cy) / z };
    this._sheets(L, cx, cy, z, w.night);

    o.clouds = L.cloud > 0.02 ? { x: this.time * (9 + L.gust * 34) * this.blow, y: this.time * 4, scale: 7, alpha: L.cloud * (0.34 + 0.2 * L.edge) * (w.night ? 0.4 : 1) } : null;
    o.tint = L.dim * (w.night ? 0.45 : 1);
    o.tintColor = (Math.round(this.hue[0]) << 16) | (Math.round(this.hue[1]) << 8) | Math.round(this.hue[2]);
    o.edge = L.edge * (w.night ? 0.6 : 1);
    o.edgeKey = L.blizzard > 0.3 ? 'vignette|1' : 'vignette|0';
    // calor: velo anaranjado que late · ventisca: bruma blanca que va y viene
    const white = L.blizzard > L.heat;
    o.veilColor = white ? 0xe6eef8 : 0xf59e2e;
    o.veil = (white ? L.blizzard * (0.05 + Math.sin(this.time * 1.7) * 0.04) : L.heat * (0.07 + Math.sin(this.time * 0.9) * 0.025)) * (w.night ? 0.4 : 1);
    o.wall = L.wall;
    o.rainbow = sim.weather.rainbow() && !w.night ? smooth(0.24, 0.3, w.hour) * (1 - smooth(0.52, 0.64, w.hour)) * 0.46 * (1 - L.rain) : 0;

    const near = z >= 1.1;
    if (L.wet > 0.03 || L.drift > 0.03) this._ground(w.grid, view, L, z);
    if (near && L.rain > 0.15) this._splashes(view, L);
    if (near && L.rain > 0.3 && L.squall < 0.3 && w.heads) this._umbrellas(w.heads, L); // con huracán no hay paraguas que valga
    if (L.squall + L.pour > 0.15) this._waves(w.grid, view, Math.min(1, L.squall + L.pour * 0.5));
    if (L.fog > 0.02) this._fog(w.grid, view, L);
    if (L.gust > 0.15) this._gusts(dt, view, L, z);
    if (d) {
      this._lightning(dt, d, view);
      this._twister(d, sim, z);
      this._remains(sim);
      this._marks(d, sim, view, z);
      this._zone(d);
    }
    this.started = true;
    return o;
  }

  _add(key, x, y, layer, z, alpha = 1, scale = 1, flip = false) {
    this.out.sprites.push({ key, x, y, layer, z, alpha, scale, flip });
  }

  _sheets(L, cx, cy, z, night) {
    const scale = z >= 1.7 ? 2 : 1;
    const dim = night ? 0.62 : 1;
    const put = (key, p, alpha, depth, more = 0) => {
      if (alpha < 0.02) return;
      const fall = this.time * p.speed * (scale === 2 ? 1.25 : 1);
      this.out.sheets.push({ key, scale: scale + more, alpha: alpha * dim, flip: this.blow < 0, x: cx * depth + this.blow * fall * p.lean, y: cy * depth + fall });
    };
    put('rainSheet|far', art.RAIN.far, L.rain * 0.9, 1);
    put('rainSheet|near', art.RAIN.near, L.rain * (1 - L.pour * 0.7) * (1 - L.squall), 1.12);
    put('rainSheet|storm', art.RAIN.storm, L.pour, 1.12);
    put('rainSheet|squall', art.RAIN.squall, L.squall, 1.12);
    put('spraySheet|0', art.SPRAY, L.squall * (0.75 + 0.25 * Math.sin(this.time * 1.3)), 1.05, 1);
    put('spraySheet|1', art.SPRAY, L.blizzard * (0.7 + 0.3 * Math.sin(this.time * 1.1)), 1.05, 1);
    put('snowSheet|far', art.SNOW_FALL.far, L.snow, 1);
    put('snowSheet|near', art.SNOW_FALL.near, L.snow * (1 - L.blizzard * 0.6), 1.12);
    put('snowSheet|drive', art.SNOW_FALL.drive, L.blizzard, 1.06);
    put('snowSheet|storm', art.SNOW_FALL.storm, L.blizzard, 1.15);
    put('leafSheet', art.LEAVES, L.leaves, 1.1, 1);
  }

  /** Charcos en las calles y nieve contra los bordillos: siempre en el mismo sitio. */
  _ground(grid, v, L, zoom) {
    if (zoom < 0.7) return;
    const s = this.spots;
    if (s.at < 0 || this.time - s.at > 0.4 || s.grid !== grid || s.x !== Math.round(v.x0 / 40) || s.y !== Math.round(v.y0 / 40)) {
      Object.assign(s, { at: this.time, grid, x: Math.round(v.x0 / 40), y: Math.round(v.y0 / 40), list: [] });
      const min = IsoMath.isoToGrid((v.x0 + v.x1) / 2, v.y0);
      const max = IsoMath.isoToGrid((v.x0 + v.x1) / 2, v.y1);
      const half = (v.x1 - v.x0) / 64 + 1;
      for (let gy = Math.max(0, Math.floor(min.gy - half)); gy <= Math.min(grid.size - 1, max.gy + half); gy++) {
        for (let gx = Math.max(0, Math.floor(min.gx - half)); gx <= Math.min(grid.size - 1, max.gx + half); gx++) {
          const t = grid.tiles[gy][gx];
          if (!t.building || t.building.id !== 'road' || t.flooded || t.building.construction) continue;
          const h = hash01(gx, gy, 71);
          if (h > 0.3 || s.list.length >= MAX_PUDDLES) continue;
          const p = IsoMath.gridToIso(gx + 0.5, gy + 0.5);
          if (p.x < v.x0 - 20 || p.x > v.x1 + 20 || p.y < v.y0 - 14 || p.y > v.y1 + 14) continue;
          s.list.push({ x: p.x, y: p.y, gx, gy, h, way: this._way(grid, gx, gy) });
        }
      }
    }
    const beat = Math.floor(this.time * 5);
    for (const p of s.list) {
      const v4 = Math.floor(p.h * 1000) % 4;
      const [dx, dy] = [(hash01(p.gx, p.gy, 72) - 0.5) * 7, (hash01(p.gx, p.gy, 73) - 0.5) * 3];
      if (L.wet > 0.03 && p.h < 0.17 * L.wet) {
        const wave = L.rain > 0.25 ? (beat + v4 * 2) % 3 : 0;
        this._add(`puddle|${v4}|${wave}`, p.x + dx, p.y + dy, 'ground', p.gx + p.gy, Math.min(1, L.wet * 1.3), 0.82);
      } else if (L.drift > 0.03 && p.h > 0.3 - 0.2 * L.drift) {
        if (p.way < 0) continue; // en los cruces no se amontona
        const far = v4 % 2 ? 1 : -1; // al borde de la calle, para dejar paso
        this._add(`drift|${v4 % 3}|${p.way}`, p.x + far * 7.5, p.y + (p.way ? -far : far) * 3.7 - 1, 'ground', p.gx + p.gy, Math.min(1, L.drift * 1.5), 0.5);
      }
    }
  }

  /** Hacia dónde va una calle recta: 1 baja a la derecha, 0 sube; −1 si es un cruce o una curva. */
  _way(grid, gx, gy) {
    const w = CONFIG.MAP.ROAD_WIDTH;
    const root = grid.getTile(Math.floor(gx / w) * w, Math.floor(gy / w) * w);
    const mask = (root && root.building && root.building.roadMask) || 0;
    return mask && !(mask & 5) ? 1 : mask && !(mask & 10) ? 0 : -1;
  }

  _splashes(v, L) {
    const n = Math.round(MAX_SPLASHES * Math.min(1, L.rain * 0.7 + (L.pour + L.squall) * 0.5));
    for (let i = 0; i < n; i++) {
      const life = 0.3;
      const t = this.time / life + i * 0.37;
      const turn = Math.floor(t);
      const x = v.x0 + hash01(i, turn, 81) * (v.x1 - v.x0);
      const y = v.y0 + hash01(i, turn, 82) * (v.y1 - v.y0);
      this._add(`splash|${Math.floor((t - turn) * 3)}`, x, y, 'air', 0, 0.75);
    }
  }

  /** Mar picado: crestas de espuma que avanzan hacia la costa. */
  _waves(grid, v, k) {
    for (let i = 0; i < 90; i++) {
      const t = this.time / 1.5 + i * 0.618;
      const turn = Math.floor(t);
      const [x, y] = [v.x0 + hash01(i, turn, 84) * (v.x1 - v.x0), v.y0 + hash01(i, turn, 85) * (v.y1 - v.y0)];
      const g = IsoMath.isoToGrid(x, y);
      const out = g.gy - grid.shoreRow(Math.max(0, Math.min(grid.size - 1, Math.floor(g.gx))));
      if (out < 1.5 || hash01(i, 0, 86) > k) continue;
      const age = t - turn;
      if (i < 34) { // rompen en la orilla
        const gx = Math.floor(g.gx);
        const p = IsoMath.gridToIso(g.gx, grid.shoreRow(Math.max(0, Math.min(grid.size - 1, gx))) + 0.9 - age * 0.7);
        this._add(`foamCrest|${Math.min(3, Math.floor(age * 4))}`, p.x, p.y, 'ground', 0, 0.95, 0.9 + hash01(i, turn, 87) * 0.5);
        continue;
      }
      this._add(`foamCrest|${Math.min(3, Math.floor(age * 4))}`, x + age * 9, y - age * 5, 'ground', 0, 0.85, 0.7 + hash01(i, turn, 87) * 0.7);
    }
  }

  _umbrellas(heads, L) {
    for (const p of heads) {
      const h = hash01(p.seed, 3, 91);
      if (h > Math.min(0.85, L.rain)) continue; // a alguno siempre se le olvida
      this._add(`umbrella|${Math.floor(h * 977) % 7}`, p.x + (p.flip ? -0.8 : 0.8), p.y - 3.4, 'object', p.z, p.alpha === undefined ? 1 : p.alpha, 0.48);
    }
  }

  /** Bancos de niebla que entran despacio desde el mar. */
  _fog(grid, v, L) {
    for (let i = 0; i < 64; i++) {
      const gx = ((i * 3.7 + this.time * 0.05 * (1 + (i % 3) * 0.4)) % (grid.size + 8)) - 4;
      const row = grid.shoreRow(Math.max(0, Math.min(grid.size - 1, Math.floor(gx))));
      const breath = Math.sin(this.time * 0.09 + i * 1.9);
      // espesa sobre el mar y la arena, y se deshace según entra en la ciudad
      const inland = 3 - ((i * 5) % 17) + breath * 1.4;
      const p = IsoMath.gridToIso(gx, row - inland);
      if (p.x < v.x0 - 130 || p.x > v.x1 + 130 || p.y < v.y0 - 60 || p.y > v.y1 + 60) continue;
      this._add(`fogBank|${i % 3}`, p.x, p.y, 'air', 1, L.fog * (inland > 1 ? 0.4 : inland > -1 ? 0.65 : 0.85) * (0.88 + 0.12 * Math.sin(this.time * 0.2 + i)), 1.3 + (i % 3) * 0.3, i % 2 === 0);
    }
  }

  _gusts(dt, v, L, zoom) {
    const want = Math.round(2 + L.gust * 5);
    if (this.gusts.length < want && dt > 0 && Math.random() < dt * want * 0.9) this.gusts.push({ x: Math.random(), y: Math.random(), age: 0, scale: 0.8 + Math.random() * 0.7 });
    this.gusts = this.gusts.filter((g) => (g.age += dt * (1.1 + L.gust * 0.8)) < 1);
    const size = Math.max(0.45, 1.5 / zoom);
    for (const g of this.gusts) {
      const x = v.x0 + g.x * (v.x1 - v.x0) + this.blow * g.age * 60 * size;
      this._add(`gust|${Math.min(3, Math.floor(g.age * 4))}`, x, v.y0 + g.y * (v.y1 - v.y0), 'air', 2, 0.35 + L.gust * 0.35, g.scale * size, this.blow < 0);
    }
  }

  _lightning(dt, d, v) {
    const list = d.bolts || [];
    const newest = list.length ? list[list.length - 1].id : 0;
    if (this.lastBolt < 0 || newest < this.lastBolt) this.lastBolt = newest; // partida recién cargada: nada que repetir
    for (const b of list) if (b.id > this.lastBolt) this.bolts.push({ ...b, age: 0 });
    this.lastBolt = newest;
    this.bolts = this.bolts.filter((b) => (b.age += dt) < BOLT_S + SPARK_S);
    for (const b of this.bolts) {
      const p = IsoMath.gridToIso(b.x + 0.5, b.y + 0.5);
      const y = p.y - (b.h || 0);
      const seen = p.x > v.x0 - 60 && p.x < v.x1 + 60 && y > v.y0 - 40 && y < v.y1 + 260;
      if (b.age < BOLT_S) {
        // tres latigazos: el primero, el más fuerte
        const beat = b.age < 0.13 ? 1 : b.age < 0.18 ? 0.15 : b.age < 0.28 ? 0.85 : b.age < 0.32 ? 0.1 : 0.5 * (1 - (b.age - 0.32) / 0.1);
        this._add(`bolt|${b.id % 4}`, p.x, y, 'light', 1, Math.min(1, beat * 1.2), 1, b.id % 3 === 0);
        if (seen) this._add('flare', p.x, y, 'light', 0, beat * 0.72, 4);
        this.out.flash = Math.max(this.out.flash, beat * 0.04);
      }
      if (b.age < SPARK_S + 0.1) this._add(`spark|${Math.min(2, Math.floor((b.age / (SPARK_S + 0.1)) * 3))}`, p.x, y, 'light', 2, 1, b.hit === 'rod' ? 0.6 : 0.9);
    }
  }

  _twister(d, sim, zoom) {
    const e = d.current;
    const t = d.tornado ? d.tornado() : null;
    if (!t) {
      // mientras dura el aviso se van preparando sus fotogramas, uno a uno
      if (e && e.type === 'tornado') this.out.sprites.push({ key: `twister|${Math.floor(this.time * 3) % art.TWISTER.FRAMES}`, warm: true });
      this.twist = null;
      return;
    }
    // la simulación lo mueve por casillas: aquí se desliza
    this.twist = this.twist && Math.hypot(this.twist.x - t.x, this.twist.y - t.y) < 6 ? { x: this.twist.x + (t.x - this.twist.x) * 0.2, y: this.twist.y + (t.y - this.twist.y) * 0.2 } : { x: t.x, y: t.y };
    const p = IsoMath.gridToIso(this.twist.x, this.twist.y);
    this._add(`twister|${Math.floor(this.time * FPS) % art.TWISTER.FRAMES}`, p.x, p.y, 'object', this.twist.x + this.twist.y - 0.8, Math.min(1, 0.5 + t.power * 0.6), 1.05 + t.power * 0.4);
  }

  /** Restos que el huracán deja en la playa (los de las criaturas los dibuja creatures.js). */
  _remains(sim) {
    for (const r of (sim.remains && sim.remains.list) || []) {
      if (r.kind !== 'wreck') continue;
      const p = IsoMath.gridToIso(r.x, r.y);
      this._add(`beachWreck|${r.id % 3}`, p.x, p.y, 'object', r.x + r.y - 0.8);
    }
  }

  /** Lo que queda después: charcas y nieve en el campo, y calles rotas con sus vallas. */
  _marks(d, sim, v, zoom) {
    if (zoom < 0.5) return;
    const seen = (p, m = 40) => p.x > v.x0 - m && p.x < v.x1 + m && p.y > v.y0 - m && p.y < v.y1 + m;
    for (const [key, m] of Object.entries(d.marks || {})) {
      const [x, y] = key.split(',').map(Number);
      const t = sim.grid.getTile(x, y);
      if (!t || t.building) continue;
      const h = hash01(x, y, 74);
      const p = IsoMath.gridToIso(x + 0.5, y + 0.5);
      if (!seen(p)) continue;
      const left = Math.min(1, (m.until - sim.now) / 5); // se va encogiendo
      if (m.kind === 'pond') this._add(`pond|${Math.floor(h * 4)}|${left > 0.99 ? 0 : left > 0.5 ? 1 : 2}`, p.x, p.y, 'ground', x + y, 1);
      else if (h < 0.34) this._add(`drift|${Math.floor(h * 90) % 3}|${Math.floor(h * 900) % 2}`, p.x + (hash01(x, y, 76) - 0.5) * 18, p.y + (hash01(x, y, 77) - 0.5) * 9, 'ground', x + y, 0.35 + 0.65 * left, 1.1);
    }
    if (!sim.repairs) return;
    const w = CONFIG.MAP.ROAD_WIDTH;
    for (const key of sim.repairs.brokenRoads()) {
      const [gx, gy] = key.split(',').map(Number);
      const p = IsoMath.gridToIso(gx + w / 2, gy + w / 2);
      if (!seen(p)) continue;
      const way = this._way(sim.grid, gx, gy);
      const lie = way < 0 ? 0 : way;
      this._add(`crack|${Math.floor(hash01(gx, gy, 75) * 3)}|${lie}`, p.x, p.y, 'ground', gx + gy, 1, 1);
      for (const k of [0.1, w - 0.1]) { // una valla a cada lado por donde sigue la calle
        const step = k < 1 ? -1 : w;
        const next = sim.grid.getTile(gx + (lie ? step : 0), gy + (lie ? 0 : step));
        if (!next || !next.building || next.building.id !== 'road') continue;
        const [bx, by] = lie ? [gx + k, gy + w / 2] : [gx + w / 2, gy + k];
        const q = IsoMath.gridToIso(bx, by);
        this._add(`barrier|${lie}`, q.x, q.y, 'object', bx + by - 0.4, 1, 0.62);
      }
    }
  }

  /** Casillas amenazadas mientras dura el aviso. */
  _zone(d) {
    const e = d.warning && d.warning.disaster;
    const zone = e && e.zone && e.zone.length ? e.zone : null;
    if (zone === this.out.zone) return;
    this.out.zone = zone;
    this.out.zoneType = e ? e.type : null;
    this.out.zoneId++;
  }
}

/** A qué altura de la pantalla empieza el arcoíris: por debajo de los avisos. */
export const BOW_TOP = 0.17;

/** Pared de nubes del ojo: un corro de cúmulos que gira despacio alrededor de la pantalla. `k` 0–1: cuánto se ha cerrado. */
export function eyeRing(k, width, height, time) {
  const scale = height > 760 ? 2 : 1;
  const out = [];
  const open = 1 + (1 - k) * 0.9;
  const [rx, ry] = [width * 0.42 * open, height * 0.41 * open];
  for (let row = 0; row < 5; row++) {
    const m = 1 + row * 0.19;
    const n = Math.max(12, Math.round((rx * m * 6.6) / (74 * scale)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5 + (hash01(i, row, 95) - 0.5) * 0.5) / n) * Math.PI * 2 + time * (0.05 - row * 0.006);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const q = m * (0.97 + hash01(i, row, 96) * 0.09) / Math.cbrt(Math.abs(c) ** 3 + Math.abs(s) ** 3);
      const [x, y] = [width / 2 + rx * q * c, height * 0.52 + ry * q * s];
      if (x < -80 * scale || x > width + 80 * scale || y < -60 * scale || y > height + 60 * scale) continue;
      out.push({ key: `cloudPuff|${(i * 5 + row) % 6}|${Math.min(2, row)}`, x: Math.round(x), y: Math.round(y), scale });
    }
  }
  out.sort((p, q) => p.y - q.y);
  const shade = out.filter((q) => q.key.endsWith('|0')).map((q) => ({ ...q, key: `${q.key.slice(0, -1)}3`, x: q.x + 10 * scale, y: q.y + 20 * scale }));
  return shade.concat(out); // debajo, la sombra que el corro echa sobre la ciudad
}

const ZONE_COLOR = { storm: 0xfacc15, hurricane: 0x38bdf8, flood: 0x38bdf8, tornado: 0xf97316, blizzard: 0xbfdbfe, heatwave: 0xf97316 };
/** Contorno y relleno de la zona amenazada: { color, fill: [rombo], edges: [[x0, y0, x1, y1]], arrows }. */
export function zoneShape(zone, type) {
  const has = new Set(zone.map(([x, y]) => `${x},${y}`));
  const fill = [];
  const edges = [];
  for (const [x, y] of zone) {
    const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([u, v]) => IsoMath.gridToIso(u, v));
    fill.push(c.flatMap((p) => [p.x, p.y]));
    [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]].forEach(([nx, ny], i) => {
      if (has.has(`${nx},${ny}`)) return;
      const [a, b] = [c[i], c[(i + 1) % 4]];
      edges.push([a.x, a.y, b.x, b.y]);
    });
  }
  return { color: ZONE_COLOR[type] || 0xef4444, fill, edges };
}
