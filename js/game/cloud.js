/**
 * PARTIDA EN LA NUBE
 * Sube la partida y el registro de actividad a la API (/api, ver server/api.js) si el jugador lo acepta.
 * La copia del dispositivo manda siempre: sin conexión se juega igual y se sube después. Si otro
 * dispositivo guardó algo distinto no se pisa nada: queda en «conflicto» hasta que el jugador elige.
 */

const STATE_KEY = 'isometrika_cloud_v1';
const SYNC_EVERY_MS = 3 * 60 * 1000;
const KEEPALIVE_MAX = 60000; // límite del navegador para terminar un envío con la página cerrada

// ---------------------------------------------------------------------------
// La partida viaja comprimida: de 50 KB a menos de 10
// ---------------------------------------------------------------------------

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function pack(text) {
  if (typeof CompressionStream === 'undefined') return `raw:${text}`;
  return `gz:${toBase64(await pipe(new TextEncoder().encode(text), new CompressionStream('gzip')))}`;
}

export async function unpack(data) {
  if (data.startsWith('raw:')) return data.slice(4);
  if (!data.startsWith('gz:')) throw new Error('Formato de partida desconocido');
  const bytes = Uint8Array.from(atob(data.slice(3)), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip')));
}

const MESSAGES = {
  codigo_desconocido: 'Ese código no existe.',
  sin_codigo: 'El código tiene 16 letras y números.',
  demasiados_jugadores: 'Hoy ya se han registrado demasiados jugadores. Prueba mañana.',
  sin_base_de_datos: 'La nube todavía no está disponible.',
};

export class CloudSync {
  /**
   * @param {object} game con storage, activity, simulation y adoptSave(texto)
   */
  constructor(game, { store = globalThis.localStorage, fetch: fetcher = (...a) => globalThis.fetch(...a), now = () => Date.now() } = {}) {
    this.game = game;
    this.store = store;
    this.fetch = fetcher;
    this.now = now;
    // choice: null = aún no se ha preguntado, true/false = lo que decidió el jugador
    this.state = { choice: null, code: null, number: null, name: '', rev: 0, stamp: null, syncedAt: 0, admin: false };
    try {
      Object.assign(this.state, JSON.parse(store.getItem(STATE_KEY) || '{}'));
    } catch (e) { /* estado ilegible: como si fuera nuevo */ }
    this.conflict = null; // resumen de la partida distinta que hay en la nube
    this.error = null;
    this.busy = null;
    this.lastTry = 0;
    this.lastDay = null;
    this.onChange = () => {};
    this._mark();
  }

  get enabled() {
    return this.state.choice === true && !!this.state.code;
  }

  _mark() {
    this.game.activity.recording = this.enabled;
  }

  _set(patch) {
    Object.assign(this.state, patch);
    try {
      this.store.setItem(STATE_KEY, JSON.stringify(this.state));
    } catch (e) { /* sin espacio: dura lo que la sesión */ }
    this._mark();
    this.onChange();
  }

  async _call(method, path, { body, code = this.state.code, keepalive = false } = {}) {
    let res;
    try {
      const headers = {};
      if (code) headers.Authorization = `Bearer ${code}`;
      if (body) headers['Content-Type'] = 'application/json';
      const text = body ? JSON.stringify(body) : undefined;
      res = await this.fetch(`/api/${path}`, { method, headers, body: text, cache: 'no-store', keepalive: keepalive && !!text && text.length < KEEPALIVE_MAX });
    } catch (e) {
      throw Object.assign(new Error('Sin conexión con la nube.'), { code: 'sin_conexion' });
    }
    // Un alojamiento sin API responde con una página: se trata como nube no disponible
    const data = await res.json().catch(() => ({ error: 'sin_base_de_datos' }));
    if (res.ok || (res.status === 409 && 'conflict' in data)) return data;
    throw Object.assign(new Error(MESSAGES[data.error] || 'La nube no responde. Se volverá a intentar.'), { code: data.error });
  }

  async available() {
    try {
      return (await this._call('GET', 'health', { code: null })).ok === true;
    } catch (e) {
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // Decisiones del jugador
  // -------------------------------------------------------------------------

  decline() {
    this._set({ choice: false });
    this.game.activity.clearQueue();
  }

  async enable() {
    if (!this.state.code) {
      const mobile = !!(globalThis.matchMedia && matchMedia('(pointer: coarse)').matches);
      const { code, number } = await this._call('POST', 'player', { code: null, body: { device: mobile ? 'movil' : 'ordenador', name: this.state.name } });
      this._set({ choice: true, code, number, rev: 0, stamp: null });
    } else {
      this._set({ choice: true });
      await this.check();
    }
    return this.sync();
  }

  /** Recupera al jugador en este dispositivo con el código que tiene en otro. */
  async link(code) {
    const me = await this._call('GET', 'me', { code });
    this.game.activity.clearQueue(); // lo pendiente era del jugador anterior
    this._set({ choice: true, code, number: me.number, name: me.name || '', admin: me.admin, rev: 0, stamp: null });
    this.conflict = me.save;
    this.onChange();
    return me;
  }

  /** Borra de la nube al jugador, sus partidas y su actividad. La partida del dispositivo se queda. */
  async erase() {
    await this._call('DELETE', 'me');
    this.conflict = null;
    this.game.activity.clearQueue();
    this._set({ choice: false, code: null, number: null, rev: 0, stamp: null, syncedAt: 0, admin: false });
  }

  rename(name) {
    this._set({ name: String(name).trim().slice(0, 20) });
    return this.enabled ? this.sync() : false;
  }

  /** Resuelve el conflicto: 'cloud' trae la partida de la nube, 'local' la sustituye por la de aquí. */
  async resolve(which) {
    if (this.busy) await this.busy;
    if (which === 'local') return this.sync({ force: true });
    const { rev, data } = await this._call('GET', 'save');
    const text = await unpack(data);
    this.game.adoptSave(text); // lanza un error si no es compatible, sin tocar la partida actual
    this.conflict = null;
    this.lastDay = this.game.simulation.day;
    this._set({ rev, stamp: null, syncedAt: this.now() });
    return true;
  }

  // -------------------------------------------------------------------------
  // Sincronización
  // -------------------------------------------------------------------------

  /** Una partida guardada por este mismo dispositivo cuya respuesta no llegó no es un conflicto. */
  _isOurs(meta) {
    return !!meta && !!this.state.stamp && meta.stamp === this.state.stamp;
  }

  /** Al abrir el juego: ¿hay en la nube algo que no salió de este dispositivo? */
  async check() {
    if (!this.enabled) return;
    try {
      const me = await this._call('GET', 'me');
      this.error = null;
      const same = !me.save || me.save.rev === this.state.rev || this._isOurs(me.save);
      this.conflict = same ? null : me.save;
      this._set({ number: me.number, admin: me.admin, name: this.state.name || me.name || '', ...(same ? { rev: me.save ? me.save.rev : 0 } : {}) });
    } catch (e) {
      this._fail(e);
    }
  }

  _fail(e) {
    this.error = e.message;
    if (e.code === 'codigo_desconocido') this._set({ choice: false, code: null, number: null, rev: 0, stamp: null, admin: false }); // se borró desde otro dispositivo
    this.onChange();
  }

  /** Tras cada autoguardado: sube si ha pasado un rato y la ciudad ha avanzado. */
  afterSave({ leaving = false } = {}) {
    if (!this.enabled || this.busy) return null;
    this.game.activity.save();
    if (this.lastDay === this.game.simulation.day) return null;
    if (!leaving && this.now() - this.lastTry < SYNC_EVERY_MS) return null;
    return this.sync({ keepalive: leaving });
  }

  /** Sube partida y actividad. Devuelve true si la partida quedó en la nube. */
  sync(options = {}) {
    if (!this.enabled) return Promise.resolve(false);
    if (this.busy) return this.busy;
    this.busy = this._sync(options).catch((e) => { this._fail(e); return false; }).finally(() => { this.busy = null; this.onChange(); });
    this.onChange();
    return this.busy;
  }

  async _sync({ force = false, keepalive = false, retry = true }) {
    this.lastTry = this.now();
    const { simulation: sim, activity, storage } = this.game;
    const day = sim.day;
    const batch = activity.pending(sim);
    const body = { name: this.state.name, base: this.state.rev, force, ...batch };
    if (force || !this.conflict) {
      const stamp = `${this.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      body.save = { cityId: activity.cityId, difficulty: sim.difficultyId, day, population: sim.population, stamp, data: await pack(storage.snapshot()) };
    }
    const previous = this.state.stamp;
    if (body.save) this._set({ stamp: body.save.stamp });
    const res = await this._call('POST', 'sync', { body, keepalive });
    activity.sent(batch);
    this.error = null;
    if (res.conflict) {
      if (previous && res.conflict.stamp === previous) {
        // La anterior sí llegó, aunque no se recibiera la respuesta: se continúa desde ella
        this._set({ rev: res.conflict.rev });
        if (retry) return this._sync({ keepalive, retry: false });
      }
      this.conflict = res.conflict;
      this._set({ stamp: previous, admin: res.admin });
      return false;
    }
    if (!res.rev) return false;
    this.conflict = null;
    this.lastDay = day;
    this._set({ rev: res.rev, syncedAt: this.now(), admin: res.admin });
    return true;
  }
}
