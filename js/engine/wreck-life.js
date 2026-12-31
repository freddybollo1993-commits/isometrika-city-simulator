/**
 * MOVIMIENTO DE LOS EDIFICIOS DAÑADOS
 * - Cuando un edificio empeora de grado, tiembla y suelta polvo.
 * - El que está a punto de caer (grado 3) cruje cada pocos segundos y le caen cascotes.
 * - Al quedar en ruinas se hunde: su imagen anterior baja tras una nube de polvo y debajo quedan los escombros.
 * No decide nada del juego: solo mira qué grado de daño tiene cada edificio dibujado.
 */

export const FALL = 95; // fotogramas (de 60 Hz) que tarda en hundirse
export const JOLT = 26;
const DUST = [0xd8c8a8, 0xb5a488, 0x8d7f6b, 0xf0e4c8, 0xc6b595];

/** Cuándo cruje un edificio inestable: 0 quieto, 1 en pleno temblor. `t` en fotogramas. */
export function creak(t, seed) {
  const every = 330 + (seed % 7) * 45;
  const k = (t + seed * 97) % every;
  return k < JOLT ? 1 - k / JOLT : 0;
}

/** Cuánto ha bajado (0–1) y cuánto se ve el edificio que se hunde. */
export function sink(age) {
  const k = Math.min(1, age / FALL);
  return { down: k * k, alpha: k < 0.75 ? 1 : (1 - k) * 4 };
}

export class WreckLife {
  /**
   * @param {{spawn:Function, ghost:Function, fell:Function}} on  spawn(x, y, vx, vy, tamaño, alfa, color) una
   *   partícula; ghost(obj, entry) → { move(bajada 0–1, dx, alfa), end() }; fell(x, y) aviso de derrumbe
   */
  constructor(on, random = Math.random) {
    this.on = on;
    this.random = random;
    this.time = 0;
    this.falls = [];
    this.unstable = new Map(); // clave → objeto dibujado
  }

  /**
   * Un edificio dibujado (ya colocado) tiene el grado `tier`. `old` es la imagen que tenía antes.
   * @returns {'fall'|'hit'|null}
   */
  see(key, obj, tier, old, w, visible) {
    const before = obj.tier;
    obj.tier = tier;
    obj.homeX = obj.sprite.x;
    if (tier === 3) { obj.seed = obj.seed || Math.floor(this.random() * 1000); obj.w = w; this.unstable.set(key, obj); } else this.unstable.delete(key);
    if (before === undefined || tier <= before || !visible) return null;
    obj.w = w;
    if (tier < 4) {
      obj.jolt = JOLT;
      this._cloud(obj, 6 + w * 3, 0.6);
      return 'hit';
    }
    this.falls.push({ obj, w, age: 0, ghost: this.on.ghost(obj, old) });
    this.on.fell(this._foot(obj)[0], this._foot(obj)[1]);
    return 'fall';
  }

  /** Centro del pie del edificio en el mundo. */
  _foot(obj) {
    return [obj.footX, obj.footY];
  }

  _cloud(obj, n, force) {
    const r = this.random;
    const [x, y] = this._foot(obj);
    const w = obj.w || 2;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = (0.35 + r() * 0.65) * w * 11;
      this.on.spawn(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 - r() * 10 * force, Math.cos(a) * 0.5 * force, Math.sin(a) * 0.2 * force - 0.3 * force, 4 + r() * 6 * force, 0.5 + r() * 0.35, DUST[Math.floor(r() * DUST.length)]);
    }
  }

  /** Avanza `step` fotogramas de 60 Hz. */
  update(step) {
    this.time += step;
    const r = this.random;
    for (const [key, obj] of this.unstable) {
      if (obj.sprite.destroyed) { this.unstable.delete(key); continue; }
      const k = creak(this.time, obj.seed);
      if (k > 0) {
        obj.shaking = true;
        obj.sprite.x = obj.homeX + (Math.floor(this.time / 3) % 2 ? 0.5 : -0.5) * (k > 0.4 ? 1 : 0.5);
        const w = obj.w || 2;
        if (r() < 0.35 * step) { // cascotes y polvo que se desprenden
          const dx = (r() - 0.5) * w * 18;
          this.on.spawn(obj.footX + dx, obj.footY - 8 - r() * w * 7, (r() - 0.5) * 0.3, 0.5 + r() * 0.5, r() < 0.5 ? 1.4 : 4, 0.65, DUST[Math.floor(r() * 3)]);
        }
      } else if (obj.shaking) { obj.sprite.x = obj.homeX; obj.shaking = false; }
    }
    for (const f of this.falls) {
      f.age += step;
      const { down, alpha } = sink(f.age);
      f.ghost.move(down, Math.floor(f.age / 2) % 2 ? 0.75 : -0.75, alpha);
      if (r() < (0.9 - 0.5 * (f.age / FALL)) * step) this._cloud({ footX: f.obj.footX, footY: f.obj.footY, w: f.w }, 2 + Math.ceil(f.w / 2), 1.2);
    }
    this.falls = this.falls.filter((f) => { if (f.age < FALL) return true; f.ghost.end(); return false; });
  }

  /** Sacudida de los que acaban de recibir un golpe. */
  jolt(objects, step) {
    for (const obj of objects) {
      if (!(obj.jolt > 0)) continue;
      obj.jolt -= step;
      obj.sprite.x = obj.homeX + (obj.jolt > 0 ? (Math.floor(obj.jolt / 2) % 2 ? 1 : -1) * (obj.jolt / JOLT) : 0);
    }
  }
}
