/**
 * ALMACÉN DE DIBUJOS
 * Guarda en el aparato (IndexedDB) los dibujos que ya han hecho los trabajadores, para que volver a la misma
 * ciudad no obligue a dibujarla otra vez entera. Cada dibujo se reconoce por la versión del arte (ART_BUILD) y por todo
 * lo que lo decide (params): si algo cambia, su huella es otra y se dibuja de nuevo; al publicar dibujos nuevos, los
 * anteriores se borran. Si el navegador no deja guardar, o tarda, el juego dibuja como siempre.
 */

const DB = 'isometrica-dibujos';
const PATIENCE = 1500; // ms que se espera a una lectura antes de dibujar sin más
const MOST_BYTES = 160 * 1048576; // comprimidos; al pasarse se van los que llevan más tiempo sin usarse
const TIDY_AFTER = 45000; // la limpieza espera a que la ciudad esté cargada
const NOTE_EVERY = 4000;

// ---- huella de un encargo: 64 bits sobre su contenido ----

const word = new DataView(new ArrayBuffer(8));
/** Huella de cualquier mezcla de objetos, listas, números, textos y matrices de bytes. El orden de las claves no cuenta. */
export function fingerprint(value) {
  let a = 0x9e3779b9 | 0;
  let b = 0x85ebca6b | 0;
  const mix = (n) => {
    a = Math.imul(a ^ n, 0x01000193) ^ (a >>> 15);
    b = Math.imul(b ^ n ^ (b >>> 13), 0x5bd1e995) + 0x6d2b79f5 | 0;
  };
  const text = (s) => { mix(s.length); for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); };
  const walk = (v) => {
    if (v === undefined) mix(1);
    else if (v === null) mix(2);
    else if (v === true) mix(3);
    else if (v === false) mix(4);
    else if (typeof v === 'number') { mix(5); word.setFloat64(0, v); mix(word.getInt32(0)); mix(word.getInt32(4)); }
    else if (typeof v === 'string') { mix(6); text(v); }
    else if (ArrayBuffer.isView(v)) { mix(7); text(v.constructor.name); mix(v.length); for (let i = 0; i < v.length; i++) if (Number.isInteger(v[i])) mix(v[i]); else walk(v[i]); }
    else if (Array.isArray(v)) { mix(8); mix(v.length); v.forEach(walk); }
    else if (v instanceof Map || v instanceof Set) { mix(9); walk([...v]); }
    else if (typeof v === 'object') { mix(10); for (const k of Object.keys(v).sort()) if (v[k] !== undefined) { text(k); walk(v[k]); } mix(11); }
    else throw new TypeError('no se puede reconocer: ' + typeof v);
  };
  walk(value);
  mix(a ^ b);
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
}

// ---- un mensaje con sus búferes ↔ un solo bloque ----

const VIEWS = { Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };

/** Separa los búferes del mensaje: { shape, parts }. Copia los bytes, porque los originales se entregan al motor. */
export function pack(msg) {
  const parts = [];
  const seen = new Map();
  let size = 0;
  const keep = (buf) => {
    if (!seen.has(buf)) { seen.set(buf, [size, buf.byteLength]); parts.push(buf); size += buf.byteLength; }
    return seen.get(buf);
  };
  const walk = (v) => {
    if (v instanceof ArrayBuffer) return { $b: keep(v) };
    if (ArrayBuffer.isView(v)) return { $b: keep(v.buffer), $v: [v.constructor.name, v.byteOffset, v.length] };
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const shape = walk(msg);
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { bytes.set(new Uint8Array(p), at); at += p.byteLength; }
  return { shape, bytes };
}

/** Rehace el mensaje: { msg, moved }, con la lista de búferes que se pueden transferir. */
export function unpack(shape, buffer) {
  const made = new Map();
  const part = ([at, size]) => {
    if (!made.has(at + ':' + size)) made.set(at + ':' + size, buffer.slice(at, at + size));
    return made.get(at + ':' + size);
  };
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    if (v.$b) { const b = part(v.$b); return v.$v ? new VIEWS[v.$v[0]](b, v.$v[1], v.$v[2]) : b; }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return { msg: walk(shape), moved: [...made.values()] };
}

const through = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
/** Cierra ya la operación: si no, un trabajador que se pone a dibujar tendría el almacén cerrado para los demás. */
const commit = (t) => { if (t.commit) t.commit(); };
const done = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const late = (ms) => new Promise((_, no) => { setTimeout(() => no(new Error('tarda demasiado')), ms); });

/** @param {string} build versión del arte: cada una tiene sus dibujos */
export class BakeStore {
  constructor(build) {
    this.build = build;
    this.used = new Map(); // dibujos usados, que se anotan de vez en cuando
    this.slips = 0;
    this.off = typeof indexedDB === 'undefined' || typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined';
    if (!this.off) setTimeout(() => this.tidy().catch(() => {}), TIDY_AFTER);
  }

  key(kind, params, trim) { return `${this.build}/${fingerprint([kind, params, !!trim])}`; }

  _open() {
    if (!this.opening) {
      this.opening = new Promise((ok, no) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore('art'); req.result.createObjectStore('uses'); };
        req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); ok(req.result); };
        req.onerror = () => no(req.error);
        req.onblocked = () => no(new Error('ocupado'));
      });
    }
    return this.opening;
  }

  /** El dibujo guardado, o null. Nunca falla: a la tercera avería deja de intentarlo. */
  async get(key) {
    if (this.off) return null;
    try {
      const read = async () => {
        const db = await this._open();
        const t = db.transaction('art');
        const req = t.objectStore('art').get(key);
        commit(t);
        const hit = await done(req);
        if (hit) this._use(key, hit.data.byteLength);
        return hit && unpack(hit.shape, await through(hit.data, new DecompressionStream('deflate-raw')));
      };
      return (await Promise.race([read(), late(PATIENCE)])) || null;
    } catch {
      if (++this.slips >= 3) this.off = true;
      return null;
    }
  }

  /** Guarda un dibujo ya empaquetado (pack). */
  async put(key, { shape, bytes }) {
    if (this.off) return;
    try {
      const data = await through(bytes, new CompressionStream('deflate-raw'));
      const db = await this._open();
      const t = db.transaction(['art', 'uses'], 'readwrite');
      t.objectStore('art').put({ shape, data }, key);
      t.objectStore('uses').put({ at: Date.now(), size: data.byteLength }, key);
      commit(t);
      await new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error); });
    } catch { this.off = true; } // sin sitio: se sigue dibujando
  }

  _use(key, size) {
    this.used.set(key, { at: Date.now(), size });
    if (!this.noting) this.noting = setTimeout(() => { this.noting = 0; this._note().catch(() => {}); }, NOTE_EVERY);
  }

  async _note() {
    const list = [...this.used];
    this.used.clear();
    const t = (await this._open()).transaction('uses', 'readwrite');
    for (const [key, use] of list) t.objectStore('uses').put(use, key);
    commit(t);
  }

  /** Borra los dibujos de otras versiones y, si ocupan demasiado, los que llevan más tiempo sin usarse. */
  async tidy(most = MOST_BYTES) {
    if (this.off) return 0;
    const db = await this._open();
    const t = db.transaction(['art', 'uses'], 'readwrite');
    const uses = t.objectStore('uses');
    const [keys, list] = await Promise.all([done(uses.getAllKeys()), done(uses.getAll())]);
    const gone = doomed(keys.map((key, i) => ({ key, ...list[i] })), this.build, most);
    for (const key of gone) { t.objectStore('art').delete(key); uses.delete(key); }
    commit(t);
    return gone.length;
  }
}

/** Qué sobra: lo de otras versiones y, de lo demás, lo más antiguo hasta bajar a las cuatro quintas partes del tope. */
export function doomed(items, build, most) {
  const own = items.filter((i) => i.key.startsWith(`${build}/`));
  const gone = items.filter((i) => !i.key.startsWith(`${build}/`)).map((i) => i.key);
  let size = own.reduce((s, i) => s + i.size, 0);
  if (size <= most) return gone;
  for (const i of own.sort((x, y) => x.at - y.at)) {
    if (size <= most * 0.8) break;
    size -= i.size;
    gone.push(i.key);
  }
  return gone;
}
