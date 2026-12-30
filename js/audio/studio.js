/**
 * ESTUDIO
 * Pide las tomas al taller (forge/), las guarda un rato y las tira cuando ocupan demasiado. Un sonido del ambiente casi
 * siempre se fabrica de nuevo para la ocasión: no hay dos pasos ni dos golpes iguales. Las notas de los instrumentos
 * y los botones sí se guardan. Animales, hojas y olas son grabaciones (recordings.js).
 */

import { Library } from './recordings.js';
import { forge } from './forge/recipes.js';
import { SR } from './forge/dsp.js';

const MAX = 5.5e6; // muestras guardadas (unos 22 MB)
const KEEP = 2; // tomas de cada sonido del ambiente
const FRESH = 0.7; // de cada diez veces, siete se estrena toma

export class Studio {
  constructor(ctx, { worker = true, random = Math.random } = {}) {
    this.ctx = ctx;
    this.random = random;
    this.library = new Library(ctx, random);
    this.takes = new Map(); // nombre → [{ buffer, used }]
    this.waiting = new Map(); // nombre → [función]
    this.jobs = new Map();
    this.queue = []; // sin trabajador, lo que falta por fabricar
    this.size = 0;
    this.id = 0;
    this.seed = Math.floor(random() * 1e6);
    if (worker && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./forge/worker.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e) => this._done(e.data.id, e.data.pcm);
        this.worker.onerror = () => this._alone();
      } catch { this.worker = null; }
    }
  }

  /** El trabajador falló: se fabrica aquí, de una en una (ver tick). */
  _alone() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
    this.queue.push(...[...this.jobs].filter(([, name]) => !this.library.has(name)));
  }

  _order(name) {
    const id = ++this.id;
    this.jobs.set(id, name);
    if (this.library.has(name)) {
      this.library.take(name).then((buffer) => this._store(id, buffer), () => this._store(id, null)); // sin red, se queda callado
      return;
    }
    if (this.worker) this.worker.postMessage({ id, name, seed: this.seed++ });
    else this.queue.push([id, name]);
  }

  _done(id, pcm) {
    if (!pcm) { this._store(id, null); return; }
    const buffer = this.ctx.createBuffer(1, pcm.length, SR);
    buffer.getChannelData(0).set(pcm);
    this._store(id, buffer);
  }

  /** Guarda la toma y avisa a quien la esperaba (con null, si no pudo ser). */
  _store(id, buffer) {
    const name = this.jobs.get(id);
    this.jobs.delete(id);
    const call = this.waiting.get(name) || [];
    this.waiting.delete(name);
    if (!buffer) { for (const f of call) f(null); return; }
    const take = { buffer, used: ++this.id };
    const list = this.takes.get(name) || [];
    list.push(take);
    this.size += buffer.length;
    while (list.length > KEEP) this.size -= list.shift().buffer.length;
    this.takes.set(name, list);
    this._trim();
    for (const f of call) f(buffer);
  }

  /** Fuera lo que lleva más tiempo sin sonar. Lo que está sonando sigue: su nodo lo conserva. */
  _trim() {
    while (this.size > MAX) {
      let old = null;
      for (const [name, list] of this.takes) if (!old || list[0].used < old.list[0].used) old = { name, list };
      this.size -= old.list.shift().buffer.length;
      if (!old.list.length) this.takes.delete(old.name);
    }
  }

  /** Sin trabajador, fabrica una toma por vuelta. */
  tick() {
    const job = this.queue.shift();
    if (!job) return;
    let pcm = null;
    try { pcm = forge(job[1], this.seed++); } catch (e) { console.warn('Sonido', job[1], e); }
    this._done(job[0], pcm);
  }

  /** Una toma ya hecha, o null (y la encarga). */
  ready(name) {
    const list = this.takes.get(name);
    if (!list) { if (!this._asked(name)) this._order(name); return null; }
    const take = list[Math.floor(this.random() * list.length)];
    take.used = ++this.id;
    return take.buffer;
  }

  /** Llama a `f` con una toma del ambiente, casi siempre recién hecha; con null si no se consigue. */
  get(name, f) {
    const list = this.takes.get(name);
    if (list && this.random() > FRESH) { f(this.ready(name)); return; }
    if (!this.waiting.has(name)) this.waiting.set(name, []);
    this.waiting.get(name).push(f);
    this._order(name);
  }

  _asked(name) { for (const n of this.jobs.values()) if (n === name) return true; return false; }

  close() { if (this.worker) this.worker.terminate(); this.worker = null; }
}
