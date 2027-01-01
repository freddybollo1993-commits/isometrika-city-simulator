/**
 * FIGURAS EN SEGUNDO PLANO
 * Cada gesto, paso y ropa es una imagen nueva, y de noche lleva además su copia iluminada: con la calle llena, dibujarlas
 * en el hilo principal se llevaba una cuarta parte del fotograma. Aquí las pinta un trabajador propio (bake-worker.js);
 * mientras llegan, cada persona sigue con la figura anterior. Sin él, las dibuja quien pregunta.
 */

const IN_FLIGHT = 48; // encargos a la vez: de los demás se vuelve a preguntar en el siguiente fotograma
const PER_FRAME = 10; // figuras que se colocan por fotograma
const HUNG = 6000; // ms sin respuesta: se deja de usar

export class FigureDesk {
  /** @param {() => Worker} spawn crea el trabajador */
  constructor(spawn) {
    this.jobs = new Map(); // clave → { then, t }
    this.ids = new Map();
    this.done = [];
    this.id = 0;
    this.heard = 0;
    try {
      this.worker = spawn();
      this.worker.onmessage = (e) => this._take(e.data);
      this.worker.onerror = () => this.close();
    } catch (e) {
      this.worker = null;
    }
  }

  get open() { return !!this.worker; }

  /** Encarga una imagen (una sola vez por clave). `then(msg)` se llama desde `deliver`. */
  ask(key, kind, params, then) {
    if (!this.worker || this.jobs.has(key) || this.jobs.size >= IN_FLIGHT) return;
    const id = ++this.id;
    this.jobs.set(key, { then, t: performance.now() });
    this.ids.set(id, key);
    this.worker.postMessage({ id, kind, params });
  }

  _take(msg) {
    this.heard = performance.now();
    if (msg.error) { this.close(); return; }
    this.done.push(msg);
  }

  /** Una vez por fotograma: entrega lo que ha llegado. */
  deliver() {
    for (let n = 0; n < PER_FRAME && this.done.length; n++) {
      const msg = this.done.shift();
      const key = this.ids.get(msg.id);
      const job = this.jobs.get(key);
      this.ids.delete(msg.id);
      this.jobs.delete(key);
      if (job) job.then(msg);
    }
    if (!this.worker || !this.jobs.size || this.done.length) return;
    const { t } = this.jobs.values().next().value;
    if (performance.now() - Math.max(t, this.heard) > HUNG) this.close();
  }

  close() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
    this.jobs.clear();
    this.ids.clear();
    this.done.length = 0;
  }
}
