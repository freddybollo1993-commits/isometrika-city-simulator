/**
 * RETRATOS DE EDIFICIOS PARA LA INTERFAZ
 * Miniaturas con el mismo arte que se ve en la ciudad (catálogo, ficha, barra de construcción, inspección).
 * Se dibujan de una en una en un trabajador propio, que se apaga al terminar, y se guardan mientras dure la
 * partida; hasta que llegan se ve el icono de siempre. Un edificio pendiente se pide una sola vez.
 *
 * Uso: `portraitTag(id, { icon })` dentro del HTML y `fillPortraits(raíz)` al insertarlo, o
 * `setPortrait(elemento, id, icono)` en un elemento que ya existe.
 */

import { CONFIG } from '../game/config.js';
import { generateLayout } from '../game/recreation-zone.js';
import { PIXEL_ART_IDS, pixelJob, renderPixelJob, seasonState } from './pixel/pixel-buildings.js';

const DAY = 0.35;
const LOOK_DAY = 45; // pleno verano: el césped y los árboles lucen más
const IDLE_MS = 8000; // sin encargos, el trabajador se apaga
const ZONE_SAMPLE = 6; // casillas por lado de la zona recreativa de muestra
const MAX_CACHE = 80;

const cache = new Map(); // clave → { canvas, x, y, w, h } (recorte con dibujo)
const waiting = new Map(); // clave → funciones que esperan el retrato
const queue = [];
let worker = null;
let busy = null;
let sleep = 0;

export const hasPortrait = (id) => PIXEL_ART_IDS.has(id) && !!CONFIG.BUILDINGS[id];

/** Opciones de un edificio de la ciudad, para retratarlo tal y como es (nivel, diseño y giro). */
export const portraitOf = (b) => ({ level: b.level || 1, variant: b.variant || 0, rotation: b.rotation || 0 });

const keyOf = (id, o) => [id, o.level || 1, o.variant || 0, o.rotation || 0].join(':');

/** Trabajo de dibujo del retrato: más denso cuanto más pequeña es la parcela. */
export function portraitJob(id, o = {}) {
  const def = CONFIG.BUILDINGS[id];
  const size = def.size || 1;
  const b = { id, gx: 0, gy: 0, size, lot: 0, level: o.level || 1, variant: o.variant || 0, rotation: o.rotation || 0 };
  if (id === 'road') Object.assign(b, { roadMask: 15, lit: true }); // un cruce se reconoce mejor que un tramo suelto
  if (id === 'recreation_zone') {
    Object.assign(b, { w: ZONE_SAMPLE, h: ZONE_SAMPLE, zone: { w: ZONE_SAMPLE, h: ZONE_SAMPLE, seed: 7, elements: generateLayout(ZONE_SAMPLE, ZONE_SAMPLE, 7, 0) } });
  }
  return pixelJob(b, def, DAY, seasonState(LOOK_DAY, 0.5).look, (b.w || size) >= 4 ? 2 : 4);
}

/** Recorta el margen transparente de una imagen RGBA. */
export function trim(data, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 128) continue; // las sombras sueltas no cuentan
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function done(key, w, h, data) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, { canvas, ...trim(data, w, h) });
  settle(key);
}

function settle(key) {
  const calls = waiting.get(key) || [];
  waiting.delete(key);
  const p = cache.get(key);
  if (p) calls.forEach((fn) => fn(p));
}

function startWorker() {
  if (worker === false || typeof Worker === 'undefined') return false;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./pixel/bake-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const job = busy;
      busy = null;
      if (job && e.data.comp) done(job.key, e.data.comp.w, e.data.comp.h, new Uint8ClampedArray(e.data.comp.buf));
      else if (job) waiting.delete(job.key); // no se pudo dibujar: se queda el icono
      next();
    };
    worker.onerror = () => { // sin trabajadores: se dibuja aquí, de uno en uno
      if (worker) worker.terminate();
      worker = false;
      if (busy) queue.unshift(busy);
      busy = null;
      next();
    };
  } catch (err) {
    worker = false;
  }
  return worker;
}

function next() {
  if (busy) return;
  const job = queue.pop(); // lo último que se pide es lo que se está mirando
  clearTimeout(sleep);
  if (!job) {
    sleep = setTimeout(() => {
      if (worker && !busy) {
        worker.terminate();
        worker = null;
      }
    }, IDLE_MS);
    return;
  }
  busy = job;
  const w = startWorker();
  const art = portraitJob(job.id, job.o);
  if (w) {
    w.postMessage({ id: 1, kind: art.kind, params: art.params });
    return;
  }
  setTimeout(() => {
    busy = null;
    try {
      const { comp } = renderPixelJob(art);
      done(job.key, comp.pw, comp.ph, comp.data);
    } catch (err) {
      waiting.delete(job.key);
    }
    next();
  }, 30);
}

/** Llama a `fn` con el retrato: enseguida si ya está dibujado; si no, cuando llegue. */
export function withPortrait(id, o, fn) {
  const key = keyOf(id, o);
  if (cache.has(key)) return fn(cache.get(key));
  const calls = waiting.get(key);
  if (calls) calls.push(fn);
  else {
    waiting.set(key, [fn]);
    queue.push({ key, id, o });
  }
  return next();
}

/** Pinta el retrato encajado abajo y centrado; ampliado siempre un número entero de veces. */
export function paintPortrait(canvas, p) {
  const box = Math.min(canvas.width / p.w, canvas.height / p.h);
  const k = box >= 1 ? Math.floor(box) : box;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = k < 1;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(p.canvas, p.x, p.y, p.w, p.h, Math.round((canvas.width - p.w * k) / 2), Math.round((canvas.height - p.h * k) / 2), Math.round(p.w * k), Math.round(p.h * k));
}

/** Hueco para un retrato: muestra el icono hasta que el dibujo está listo. */
export function portraitTag(id, icon, o = {}) {
  if (!hasPortrait(id)) return icon;
  return `<span class="portrait" data-portrait="${id}" data-level="${o.level || 1}" data-variant="${o.variant || 0}" data-rotation="${o.rotation || 0}">${icon}</span>`;
}

/** Dibuja los huecos de `root`, del primero al último. */
export function fillPortraits(root) {
  const slots = [...root.querySelectorAll('[data-portrait]')].filter((el) => !el.classList.contains('ready')).reverse();
  for (const el of slots) {
    const { portrait: id, level, variant, rotation } = el.dataset;
    withPortrait(id, { level: +level, variant: +variant, rotation: +rotation }, (p) => {
      if (!el.isConnected || el.dataset.portrait !== id) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((el.clientWidth || 48) * dpr);
      canvas.height = Math.round((el.clientHeight || 40) * dpr);
      paintPortrait(canvas, p);
      el.replaceChildren(canvas);
      el.classList.add('ready');
    });
  }
}

/** Pone en `el` el retrato de un edificio (o el icono, si no tiene dibujo propio). Repetirlo no cuesta nada. */
export function setPortrait(el, id, icon) {
  if (!el || el.dataset.shows === id) return;
  el.dataset.shows = id;
  el.innerHTML = portraitTag(id, icon);
  fillPortraits(el);
}

/** Vuelve a un icono normal. */
export function setIcon(el, icon) {
  if (!el) return;
  delete el.dataset.shows;
  el.textContent = icon;
}
