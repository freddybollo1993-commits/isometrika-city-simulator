/**
 * GRABACIONES
 * Lo que la síntesis no sabe imitar (gargantas de animales, hojas, olas) son grabaciones de verdad, recortadas de
 * BigSoundBank.com, de Joseph Sardin (CC0; origen de cada una en sounds/CREDITOS.md). Cada nombre tiene varias tomas,
 * sounds/<nombre>-<n>.aac, que se piden solo cuando hacen falta.
 */

export const RECORDED = {
  robin: 7, crow: 4, gull: 6, owl: 7,
  dog: 11, rooster: 5, hens: 3,
  cricket: 5, crickets: 5, cicada: 5,
  surf: 5, lapping: 4,
  breezeLeaves: 5, dryLeaves: 3, bareWind: 3, leafSteps: 4,
};

export class Library {
  constructor(ctx, random = Math.random) {
    this.ctx = ctx;
    this.random = random;
    this.files = new Map(); // los archivos ya bajados, sin descomprimir: ocupan poco
    this.last = {};
  }

  has(name) { return name in RECORDED; }

  /** Una toma al azar, nunca la misma que la vez anterior. Falla si no hay red ni copia guardada. */
  async take(name) {
    const n = RECORDED[name];
    const last = this.last[name];
    const k = last === undefined ? 1 + Math.floor(this.random() * n) : 1 + ((last + Math.floor(this.random() * (n - 1))) % n);
    this.last[name] = k;
    const id = `${name}-${k}`;
    if (!this.files.has(id)) {
      const res = await fetch(new URL(`../../sounds/${id}.aac`, import.meta.url), { cache: 'force-cache' });
      if (!res.ok) throw new Error(`${id}: ${res.status}`);
      this.files.set(id, await res.arrayBuffer());
    }
    return this.ctx.decodeAudioData(this.files.get(id).slice(0)); // descomprimir vacía el original
  }
}
