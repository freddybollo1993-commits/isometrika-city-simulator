/**
 * PORTADA VIVA
 * Una isla con una ciudad de muestra detrás del menú de inicio, con el mismo arte del juego: edificios, coches
 * que circulan y, si en el reloj del jugador es de noche, las luces encendidas. Los dibujos se hacen en un
 * trabajador propio que se apaga al terminar y van apareciendo según llegan; con el menú cerrado no gasta nada.
 */

import { CONFIG } from '../game/config.js';
import { pixelJob, seasonState, wildTreeJob } from './pixel/pixel-buildings.js';
import { renderVehicle } from './pixel/vehicle-art.js';
import { nightGlow } from './pixel/night-glow.js';
import { ISLAND } from './pixel/title-art.js';

const FRAME_MS = 40;
const CALM_MS = 250; // durante la pantalla de carga: el teléfono está ocupado dibujando la ciudad
const NIGHT_TINT = 'rgb(84, 104, 182)'; // multiplica los colores de noche
const SEA = { day: ['#2f86bd', '#3b97cb', '#63b4dc'], night: ['#13284f', '#193260', '#2c4c82'] };

/** Ciudad de muestra: [edificio, u, v, nivel, diseño]. Los cruces y calles salen de ROADS. */
export const SHOWCASE = [
  ['commercial_tower', 0, 0, 3, 0],
  ['residential_high', 6, 0, 2, 0],
  ['deco_park', 10, 0, 1, 0],
  ['commercial_store', 10, 2, 1, 0],
  ['residential_low', 0, 6, 1, 1],
  ['residential_low', 2, 6, 1, 0],
  ['commercial_gastronomy', 0, 9, 2, 0],
  ['service_cityhall', 6, 6, 1, 0],
];
const CROSS = 4; // las dos avenidas se cruzan en las casillas 4 y 5
/** Calles de 2×2: [u, v, máscara de conexiones (norte 1, este 2, sur 4, oeste 8)]. */
export const ROADS = [[CROSS, CROSS, 15]];
for (let k = 0; k < ISLAND; k += 2) if (k !== CROSS) ROADS.push([k, CROSS, k ? 10 : 2], [CROSS, k, k ? 5 : 4]); // al fondo acaban en rotonda; delante, en los muelles
const TREES = [['palm', -0.9, 8.6], ['palm', -0.8, 2.4], ['palm', 12.4, 11.6], ['palm', 11.6, 12.4], ['oak', 5.6, -0.9], ['pine', -0.9, 0.4], ['pine', 1.8, -0.9], ['birch', 11.2, 7.2], ['oak', 11.2, 9.6], ['bush', 11.1, 8.4], ['birch', 1.2, 8.1], ['oak', 3.1, 9.4], ['bush', 3.1, 10.6], ['oak', 8.4, 11.2], ['bush', 9.7, 11.1], ['birch', 6.6, 11.2], ['parasol', 12.4, 8.6], ['boat', 2.4, 12.4], ['searock', 14.1, 9.9], ['searock', 0.9, 14.0], ['searock', -2.2, 7.2], ['buoy', 14.6, 3.2], ['rocks', 12.1, 2.2]];
const CARS = [['sedan', '#e24a3b', 'u', 1, 0.5], ['bus', '#2f9e6a', 'u', -1, 6], ['taxi', '#f5b81f', 'v', 1, 2.5], ['van', '#eef2f7', 'v', -1, 9], ['suv', '#3b6fd6', 'u', 1, 7]];

export class TitleScene {
  /** @param {HTMLCanvasElement} canvas @param {{now?:Date}} o */
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hour = o.hour;
    this.sprites = []; // { img, glow, x, y, depth }
    this.cars = new Map();
    this.island = null;
    this.S = 0;
    this.raf = 0;
    this.last = 0;
    this.onResize = () => this._layout();
  }

  start() {
    if (this.raf) return;
    window.addEventListener('resize', this.onResize);
    this.calm = false;
    this._layout();
    const loop = (t) => {
      this.raf = requestAnimationFrame(loop);
      if (t - this.last < (this.calm ? CALM_MS : FRAME_MS)) return;
      this.last = t;
      this.draw(t / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener('resize', this.onResize);
    this._endWorker();
  }

  /** Tamaño de píxel entero y sitio de la isla: a la derecha del menú si hay ancho; si no, arriba. */
  _layout() {
    const cw = this.canvas.clientWidth || window.innerWidth;
    const ch = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(cw * dpr);
    this.canvas.height = Math.round(ch * dpr);
    const wide = cw > ch;
    const room = wide ? [cw - Math.min(440, cw * 0.46), ch] : [cw, ch * 0.42];
    const fit = Math.min(room[0] / ((ISLAND + 1) * 32), room[1] / ((ISLAND + 1) * 16 + 70)) * dpr;
    this.k = fit < 1.4 ? 1 : fit < 2.9 ? 2 : fit < 5.8 ? 4 : 8; // píxeles de pantalla por píxel lógico
    const S = Math.min(4, this.k);
    this.cx = (wide ? cw - room[0] / 2 : cw / 2) * dpr;
    this.cy = (room[1] / 2) * dpr - (ISLAND * 8 - 26) * this.k;
    const h = this.hour === undefined ? new Date().getHours() : this.hour;
    const night = h >= 19 || h < 7;
    if (S === this.S && night === this.night) return;
    this.S = S;
    this.night = night;
    this._bake();
  }

  /** Encarga los dibujos, de atrás adelante. */
  _bake() {
    this._endWorker();
    this.sprites = [];
    this.cars.clear();
    this.island = null;
    const { S, night } = this;
    const day = night ? 0.9 : 0.35;
    const { look } = seasonState(45, 0.5); // siempre verano en la portada
    const jobs = [{ kind: 'island', params: { S, look, night } }];
    const place = (job, u, v, size, deco) => jobs.push({ ...job, u, v, depth: u + v + size, deco });
    for (const [u, v, mask] of ROADS) place(pixelJob({ id: 'road', gx: u, gy: v, size: 2, level: 1, variant: 0, rotation: 0, roadMask: mask, lit: true }, CONFIG.BUILDINGS.road, day, look, S), u, v, 2, 'road');
    for (const [id, u, v, level, variant] of SHOWCASE) {
      const def = CONFIG.BUILDINGS[id];
      place(pixelJob({ id, gx: u + 40, gy: v + 40, size: def.size, level, variant, rotation: 0, lot: 0, shut: false }, def, day, look, S), u, v, def.size);
    }
    for (const [name, u, v] of TREES) place(wildTreeJob(Math.round(u + 20), Math.round(v + 20), name, look, S), u, v, 1);
    try {
      this.worker = new Worker(new URL('./pixel/bake-worker.js', import.meta.url), { type: 'module' });
    } catch (err) {
      return; // sin trabajadores se queda el mar de fondo
    }
    let left = jobs.length;
    this.worker.onmessage = (e) => {
      const m = e.data;
      const job = jobs[m.id];
      if (!m.error) this._place(job, m);
      if (--left <= 0) this._endWorker();
    };
    this.worker.onerror = () => this._endWorker();
    jobs.forEach((job, id) => this.worker.postMessage({ id, kind: job.kind, params: job.params }));
  }

  _endWorker() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }

  _image(w, h, data) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
    if (this.night) {
      // el tinte de la noche solo donde hay dibujo
      const t = document.createElement('canvas');
      t.width = w;
      t.height = h;
      const tc = t.getContext('2d');
      tc.drawImage(c, 0, 0);
      tc.globalCompositeOperation = 'source-in';
      tc.fillStyle = NIGHT_TINT;
      tc.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(t, 0, 0);
    }
    return c;
  }

  _glow(g) {
    if (!g) return null;
    const c = document.createElement('canvas');
    c.width = g.w;
    c.height = g.h;
    c.getContext('2d').putImageData(new ImageData(g.data, g.w, g.h), 0, 0);
    return { img: c, m: g.margin };
  }

  _place(job, m) {
    if (m.island) {
      this.island = { img: this._image(m.island.w, m.island.h, m.island.buf), ox: m.island.originX, oy: m.island.originY };
      return;
    }
    const at = { x: (job.u - job.v) * 16 - m.ox, y: (job.u + job.v) * 8 - m.oy, glow: this._glow(m.glow), depth: job.depth, born: performance.now() };
    if (job.deco === 'road') {
      this.sprites.push({ ...at, img: this._image(m.ground.w, m.ground.h, m.ground.buf), depth: -1 }); // el asfalto, bajo todo
      this.sprites.push({ ...at, img: this._image(m.body.w, m.body.h, m.body.buf), glow: null });
    } else this.sprites.push({ ...at, img: this._image(m.comp.w, m.comp.h, m.comp.buf) });
    this.sprites.sort((a, b) => a.depth - b.depth);
  }

  _car(type, color, dir) {
    const key = `${type}${dir}`;
    if (!this.cars.has(key)) {
      const v = renderVehicle({ type, color, dir, night: this.night, snow: false, S: this.S });
      const { canvas } = v;
      this.cars.set(key, { img: this._image(canvas.pw, canvas.ph, canvas.data), ox: v.ox, oy: v.oy, glow: this._glow(this.night ? nightGlow([canvas]) : null) });
    }
    return this.cars.get(key);
  }

  _sea(t) {
    const { ctx, canvas, k } = this;
    const tones = this.night ? SEA.night : SEA.day;
    ctx.fillStyle = tones[0];
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // olas: trazos cortos que aparecen, se alargan y se apagan
    const cw = 46 * k;
    const ch = 15 * k;
    for (let j = 0; j * ch < canvas.height + ch; j++) {
      for (let i = 0; i * cw < canvas.width + cw; i++) {
        const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
        const life = (t * 0.22 + h * 7) % 1;
        if (life > 0.62) continue;
        const len = Math.round(3 + Math.sin((life / 0.62) * Math.PI) * 9) * k;
        ctx.fillStyle = tones[h < 0.7 ? 1 : 2];
        ctx.fillRect(Math.round((i + h * 0.9) * cw - len / 2), Math.round((j + ((h * 13) % 1)) * ch), len, k);
      }
    }
  }

  draw(t) {
    const { ctx, k, cx, cy } = this;
    ctx.imageSmoothingEnabled = false;
    this._sea(t);
    if (!this.island) return;
    const r = k / this.S;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.drawImage(this.island.img, -this.island.ox * r, -this.island.oy * r, this.island.img.width * r, this.island.img.height * r);
    const list = this.sprites.slice();
    // tráfico por las dos avenidas, cada uno por su carril
    for (const [type, color, axis, way, start] of CARS) {
      const p = ((start + way * t * 0.75) % ISLAND + ISLAND) % ISLAND;
      const lane = CROSS + 1 + (axis === 'u' ? way : -way) * 0.42;
      const [u, v] = axis === 'u' ? [p, lane] : [lane, p];
      const dir = axis === 'u' ? (way > 0 ? 0 : 2) : way > 0 ? 1 : 3;
      const c = this._car(type, color, dir);
      const alpha = Math.min(1, p / 0.7, (ISLAND - p) / 0.7);
      list.push({ img: c.img, glow: c.glow, x: (u - v) * 16 - c.ox, y: (u + v) * 8 - c.oy, depth: u + v + 1, alpha });
    }
    list.sort((a, b) => a.depth - b.depth);
    const now = performance.now();
    for (const s of list) {
      ctx.globalAlpha = s.alpha === undefined ? Math.min(1, (now - s.born) / 350) : s.alpha;
      ctx.drawImage(s.img, Math.round(s.x * k), Math.round(s.y * k), s.img.width * r, s.img.height * r);
    }
    if (this.night) {
      ctx.globalCompositeOperation = 'lighter';
      for (const s of list) {
        if (!s.glow) continue;
        ctx.globalAlpha = s.alpha === undefined ? 1 : s.alpha;
        ctx.drawImage(s.glow.img, Math.round((s.x - s.glow.m) * k), Math.round((s.y - s.glow.m) * k), s.glow.img.width * k, s.glow.img.height * k);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
