/**
 * SUELO EN ALTA DENSIDAD: césped con matas, flores y manchas suaves, sin ruido píxel a píxel.
 * Lo usan las parcelas en Ultra; está pensado para que el terreno del mapa use el mismo dibujo.
 */

import { hash01, mix } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';

const WHITE = [244, 248, 251, 255];
const SNOW_SHADOW = [204, 219, 238, 255];
const PETALS = [[255, 251, 235, 255], [253, 224, 71, 255], [249, 168, 212, 255]];

/**
 * ¿Hay nieve cuajada en este píxel? De cerca va a manchas de borde irregular: suelta, píxel a píxel,
 * parecería ruido.
 */
export function snowOnPixel(x, y, snow, seed, rich) {
  if (!(snow > 0.02)) return false;
  const n = hash01(x, y, seed);
  return (rich ? 0.5 + (smooth(x / 26, y / 13, seed) - 0.5) * 1.5 + (n - 0.5) * 0.14 : n) < snow;
}

/** Ruido suave en [0, 1) sobre coordenadas en casillas. */
export function smooth(u, v, seed) {
  const x = Math.floor(u);
  const y = Math.floor(v);
  const fx = (u - x) * (u - x) * (3 - 2 * (u - x));
  const fy = (v - y) * (v - y) * (3 - 2 * (v - y));
  const a = hash01(x, y, seed) * (1 - fx) + hash01(x + 1, y, seed) * fx;
  const b = hash01(x, y + 1, seed) * (1 - fx) + hash01(x + 1, y + 1, seed) * fx;
  return a * (1 - fy) + b * fy;
}

/** Color de fondo del césped (manchas suaves), igual a cualquier densidad. */
export function grassPatch(tones, u, v, seed = 0) {
  const patch = smooth(u * 2.6, v * 2.6, seed + 1) * 0.7 + smooth(u * 7, v * 7, seed + 2) * 0.3;
  const col = patch < 0.36 ? tones.low : patch > 0.66 ? tones.high : tones.t[2];
  return { col, patch };
}

export function grassTones(lawn) {
  const t = toneRamp(lawn);
  return { t, low: mix(t[2], t[1], 0.2), high: mix(t[2], t[3], 0.3) };
}

/** Manto de nieve sobre (u, v): null si ahí asoma el césped. */
export function snowCover(look, u, v, patch, seed = 0) {
  if (!(look.snow > 0.05) || smooth(u * 3.4, v * 3.4, seed + 6) >= look.snow * 1.15) return null;
  return patch < 0.45 ? SNOW_SHADOW : WHITE;
}

/**
 * @param {number[]} lawn color del césped de la estación
 * @param {{snow:number, cover:number}} look
 * @param {number} u  posición en casillas (manchas)
 * @param {number} v
 * @param {number} px píxel real (matas y flores)
 * @param {number} py
 */
export function grassAt(lawn, look, u, v, px, py, seed = 0, tones = grassTones(lawn)) {
  const { t } = tones;
  const base = grassPatch(tones, u, v, seed);
  const { patch } = base;
  let col = base.col;
  // matas: tres briznas en forma de V dentro de una celda de 9×7
  const cy = Math.floor(py / 7);
  const qx = px + Math.floor(hash01(cy, 0, seed + 7) * 11); // filas desplazadas: sin cuadrícula a la vista
  const cx = Math.floor(qx / 11);
  const h = hash01(cx, cy, seed + 3);
  const x = qx - cx * 11 - Math.floor(hash01(cx, cy, seed + 4) * 5);
  const y = py - cy * 7;
  if (h < 0.24) {
    if ((y === 4 && x === 2) || (y === 5 && (x === 2 || x === 3)) || (y === 3 && x === 4) || (y === 4 && x === 4)) col = t[1];
    else if ((y === 3 && x === 2) || (y === 2 && x === 4)) col = t[3];
  } else if (h > 0.975 && look.cover > 0.4) {
    const d = Math.abs(x - 3) + Math.abs(y - 3);
    if (d === 0) return [232, 150, 40, 255];
    if (d === 1) return PETALS[Math.floor(hash01(cx, cy, seed + 5) * PETALS.length)];
    if (y === 5 && x === 3) col = t[0];
  }
  // nieve en mantos: el césped asoma en claros, no en puntos sueltos
  return snowCover(look, u, v, patch, seed) || col;
}

// Casilla del mapa de la parcela que se está dibujando: su césped continúa el del terreno
export const plot = { gx: 0, gy: 0 };

export const CHUNK = 4; // casillas por lado de cada trozo del mapa

/** ¿Casilla de césped sin agua ni arena alrededor? (las orillas las dibuja el terreno base). */
function plainGrass(d, gx, gy) {
  const n = d.size;
  for (let y = Math.max(0, gy - 1); y <= Math.min(n - 1, gy + 1); y++) {
    for (let x = Math.max(0, gx - 1); x <= Math.min(n - 1, gx + 1); x++) if (d.types[y * n + x] !== 0) return false;
  }
  return true;
}

/**
 * Trozo de césped del mapa en densidad S. Su esquina superior izquierda va en el mundo en
 * ((cx − cy)·16 − CHUNK·16, (cx + cy)·8). Devuelve null si no tiene césped que pintar.
 */
export function paintGrassChunk(d, look, cx, cy, S) {
  const n = d.size;
  const ok = [];
  for (let j = 0; j < CHUNK; j++) {
    for (let i = 0; i < CHUNK; i++) ok.push(cx + i < n && cy + j < n && plainGrass(d, cx + i, cy + j));
  }
  if (!ok.includes(true)) return null;
  const w = CHUNK * 32 * S;
  const h = CHUNK * 16 * S;
  const data = new Uint8ClampedArray(w * h * 4);
  const lawn = (look.lawn || [127, 192, 130]).concat(255);
  const tones = grassTones(lawn);
  const ox = ((cx - cy) * 16 - CHUNK * 16) * S;
  const oy = (cx + cy) * 8 * S;
  for (let py = 0; py < h; py++) {
    const wy = (py + 0.5) / S;
    for (let px = 0; px < w; px++) {
      const wx = (px + 0.5) / S - CHUNK * 16;
      const lu = (wx / 16 + wy / 8) / 2;
      const lv = (wy / 8 - wx / 16) / 2;
      if (lu < 0 || lv < 0 || lu >= CHUNK || lv >= CHUNK || !ok[Math.floor(lv) * CHUNK + Math.floor(lu)]) continue;
      const u = cx + lu;
      const v = cy + lv;
      let col = grassAt(lawn, look, u, v, ox + px, oy + py, 0, tones);
      let [r, g, b] = col;
      const fu = u - Math.floor(u);
      const fv = v - Math.floor(v);
      if (fu < 0.02 || fv < 0.02) { r *= 0.97; g *= 0.97; b *= 0.97; } // rejilla apenas insinuada
      const i = Math.floor(v) * n + Math.floor(u);
      if (d.locked[i]) {
        const gr = (r + g + b) / 3;
        r = gr + (51 - gr) * 0.42; g = gr + (65 - gr) * 0.42; b = gr + (85 - gr) * 0.42;
      }
      const o = (py * w + px) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  return { w, h, data };
}
