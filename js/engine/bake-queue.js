/**
 * REPARTO DE LOS DIBUJOS EN SEGUNDO PLANO
 * Con todos los trabajadores dibujando a la vez, una tablet tenía más de cinco de sus ocho núcleos ocupados: se
 * estorbaban entre ellos y el juego perdía una de cada tres imágenes. Mientras la cámara se mueve trabaja uno solo,
 * primero con lo que se ve desde el centro; al quedarse quieta entran más, que es cuando se miran los detalles y un
 * fotograma perdido no se nota. En los dos casos se suma otro si al aparato le sobra tiempo, y se quita si no llega.
 * No toca Pixi ni los trabajadores: solo decide cuántos y qué va antes.
 */

/** Orden de los encargos: se suma la distancia al centro (0–999). */
export const RANK = {
  NOW: 0, // no hay ninguna imagen que enseñar
  SEEN: 1000, // a la vista, con una de menos detalle o de otra hora
  FINE: 2000, // a la vista, a máximo detalle
  SOON: 3000, // la versión de noche (o de día) de lo que se ve
  AWAY: 4000, // fuera de la pantalla
};
const TTL = 1500; // ms sin que nadie lo vuelva a pedir: ya no hace falta
const TTL_AWAY = 9000; // …lo que se repasa de tarde en tarde
const LOST = 25; // ms: fotograma que llega tarde
const MANY = { moving: 4, still: 14 }; // los que se pueden perder por ventana antes de quitar un trabajador
const WINDOW = 1000; // ms que se observan antes de decidir
const CALM = 4; // ventanas seguidas sin perder fotogramas para sumar un trabajador
const HOLD = 20000; // ms sin volver a probar después de quitar uno; se dobla cada vez
const MAX_REST = 160; // ms de descanso entre dibujos, como mucho

export class BakeQueue {
  constructor(lanes = 1) {
    this.most = lanes; // trabajadores que hay
    const mode = (n, least) => ({ lanes: n, least, rest: 0, hold: HOLD, heldUntil: 0, calm: 0 });
    this.modes = { moving: mode(1, 1), still: mode(3, 2) }; // cada uno aprende lo suyo
    this.still = false;
    this.list = new Map(); // firma → { rank, make, at }
    this.lost = 0;
    this.from = 0;
  }

  get size() { return this.list.size; }

  get mode() { return this.still ? this.modes.still : this.modes.moving; }

  /** Trabajadores que pueden estar dibujando ahora. */
  get lanes() { return Math.min(this.most, this.mode.lanes); }

  /** ms de descanso entre dibujos. */
  get rest() { return this.mode.rest; }

  clear() { this.list.clear(); }

  /** Pide un dibujo, o renueva el pedido. `make()` prepara el encargo cuando le toca, o devuelve null si ya no vale. */
  want(sig, rank, make, now) {
    const w = this.list.get(sig);
    if (w) Object.assign(w, { rank, make, at: now });
    else this.list.set(sig, { rank, make, at: now });
  }

  /** El siguiente encargo, [firma, encargo], o null. `limit`: solo los más urgentes que ese orden. */
  next(now, limit = Infinity) {
    for (;;) {
      let best = null;
      let top = limit;
      for (const [sig, w] of this.list) {
        if (now - w.at > (w.rank >= RANK.SOON ? TTL_AWAY : TTL)) this.list.delete(sig);
        else if (w.rank < top) { best = sig; top = w.rank; }
      }
      if (best === null) return null;
      const { make } = this.list.get(best);
      this.list.delete(best);
      const job = make();
      if (job) return [best, job];
    }
  }

  /** Un fotograma de `dt` ms: ajusta cuántos trabajan según los que llegan tarde. `still`: la cámara está quieta. */
  watch(dt, now, still = false) {
    if (still !== this.still) { this.still = still; this.from = now; this.lost = 0; }
    if (dt > 500) { this.from = now; this.lost = 0; return; } // el juego estaba parado
    if (dt > LOST) this.lost++;
    if (now - this.from < WINDOW) return;
    const { lost } = this;
    this.from = now;
    this.lost = 0;
    if (!this.size) return; // sin nada que dibujar, lo que pase no es cosa suya
    const m = this.mode;
    const many = still ? MANY.still : MANY.moving;
    if (lost >= many) {
      m.calm = 0;
      if (this.lanes > m.least) {
        m.lanes = this.lanes - 1;
        m.heldUntil = now + m.hold;
        m.hold = Math.min(HOLD * 8, m.hold * 2);
      } else if (!still) m.rest = Math.min(MAX_REST, m.rest + 40);
      return;
    }
    if (lost > many / 4) { m.calm = 0; return; }
    if (++m.calm < CALM) return;
    m.calm = 0;
    if (m.rest) m.rest -= 40;
    else if (m.lanes < this.most && now >= m.heldUntil) m.lanes++;
  }
}
