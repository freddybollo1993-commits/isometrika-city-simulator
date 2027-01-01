/**
 * ACABADO HI-BIT: rampas de 5 tonos con desplazamiento de tono (sombras frías, luces cálidas)
 * y trama controlada, que solo aparece en la franja de transición entre dos tonos.
 */

import { mix, shade } from './pixel-canvas.js';

const COOL = [46, 36, 104, 255];
const WARM = [255, 222, 146, 255];

/** [sombra, oscuro, medio, claro, brillo] */
export function toneRamp(c) {
  return [
    mix(shade(c, 0.5), COOL, 0.34),
    mix(shade(c, 0.73), COOL, 0.16),
    c,
    mix(shade(c, 1.09), WARM, 0.2),
    mix(c, [255, 244, 210, 255], 0.54),
  ];
}

/** Franja limpia, sin trama: para superficies lisas (muros, suelo, tejado). */
export function toneBand(tones, v) {
  return tones[Math.max(0, Math.min(tones.length - 1, Math.round(v)))];
}

/** De muy cerca (S ≥ 8) la trama se ve como un damero: entre dos tonos se pone el intermedio. */
export const close = { on: false };

/** Tono continuo `v` (0–4) en el píxel real (x, y): damero solo a medio camino entre dos tonos. */
export function toneAt(tones, v, x, y) {
  const t = Math.max(0, Math.min(tones.length - 1, v));
  const i = Math.floor(t);
  const f = t - i;
  if (close.on) return f < 0.25 ? tones[i] : f < 0.75 ? mix(tones[i], tones[i + 1], 0.5) : tones[i + 1];
  const up = f > 0.66 || (f > 0.34 && ((x + y) & 1) === 0);
  return tones[up ? Math.min(tones.length - 1, i + 1) : i];
}
