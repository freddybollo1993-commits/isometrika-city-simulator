/**
 * SUELO EN ALTA DENSIDAD: césped con matas, flores y manchas suaves, sin ruido píxel a píxel.
 * Lo usan las parcelas en Ultra; está pensado para que el terreno del mapa use el mismo dibujo.
 */

import { hash01, mix } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { fineGround, FINE } from './fine-kit.js';

const WHITE = [244, 248, 251, 255];
const SNOW_SHADOW = [204, 219, 238, 255];
const PETALS = [[238, 238, 208, 255], [253, 224, 71, 255], [249, 168, 212, 255]];

export const FIELD_PETALS = [[216, 104, 88, 255], [238, 203, 98, 255], [180, 150, 214, 255], [244, 238, 222, 255]]; // amapola, colza, lavanda y margarita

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

/**
 * Ruido suave de zonas grandes (scale: casillas por celda). Recuerda la última celda: al recorrer píxeles
 * vecinos casi nunca cambia, así que cuesta mucho menos que smooth().
 */
function zoneField(scale, seed) {
  let cx = NaN;
  let cy = NaN;
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  return (u, v) => {
    const pu = u / scale;
    const pv = v / scale;
    const x = Math.floor(pu);
    const y = Math.floor(pv);
    if (x !== cx || y !== cy) {
      cx = x;
      cy = y;
      a = hash01(x, y, seed);
      b = hash01(x + 1, y, seed);
      c = hash01(x, y + 1, seed);
      d = hash01(x + 1, y + 1, seed);
    }
    const fx = (pu - x) * (pu - x) * (3 - 2 * (pu - x));
    const fy = (pv - y) * (pv - y) * (3 - 2 * (pv - y));
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
}

const patchBig = zoneField(1 / 2.6, 1);
const patchSmall = zoneField(1 / 7, 2);
const wildBig = zoneField(10, 41);
const wildSmall = zoneField(3.7, 42);
const bloomField = zoneField(6, 43);
const bareBig = zoneField(2.3, 44);
const bareSmall = zoneField(0.8, 45);

/** Repite el valor en los píxeles pegados: estos campos cambian tan despacio que no se nota. */
function coarse(field) {
  let u0 = NaN;
  let v0 = NaN;
  let last = 0;
  return (u, v) => {
    if (Math.abs(u - u0) + Math.abs(v - v0) < 0.07) return last;
    u0 = u;
    v0 = v;
    last = field(u, v);
    return last;
  };
}

/** Zonas del campo: de pradera seca (0) a bosque húmedo (1). La siguen el césped y los árboles sueltos. */
export const wildness = coarse((u, v) => wildBig(u, v) * 0.72 + wildSmall(u, v) * 0.28);
/** Campos de flores silvestres (por encima de 0,6). */
export const blooming = coarse(bloomField);
const bareness = coarse(bareBig);

const ZONES = 5; // pasos de color entre la pradera y el bosque

/** Color de fondo del césped (zonas del mapa y manchas suaves), igual a cualquier densidad. */
export function grassPatch(tones, u, v, seed = 0) {
  const patch = seed ? smooth(u * 2.6, v * 2.6, seed + 1) * 0.7 + smooth(u * 7, v * 7, seed + 2) * 0.3 : patchBig(u, v) * 0.7 + patchSmall(u, v) * 0.3;
  const w = wildness(u, v);
  const z = tones.zones[Math.max(0, Math.min(ZONES - 1, Math.floor((w - 0.25) * 10 + (patch - 0.5) * 1.6)))];
  if (tones.wild && w < 0.56) {
    // calvas de tierra en la pradera, con el borde comido por la hierba
    const big = bareness(u, v);
    const bare = big > 0.6 ? big * 0.65 + bareSmall(u, v) * 0.35 + (patch - 0.5) * 0.12 : 0;
    if (bare > 0.8) return { col: bare > 0.84 ? (patch > 0.6 ? tones.soil[2] : tones.soil[1]) : tones.soil[0], patch, w, bare: true };
  }
  return { col: patch < 0.36 ? z.low : patch > 0.66 ? z.high : z.mid, patch, w };
}

const DRY = [214, 196, 108, 255];
const DAMP = [38, 112, 92, 255];

/** @param {boolean} wild campo abierto: con calvas de tierra y campos de flores (las parcelas van cuidadas) */
export function grassTones(lawn, wild = false) {
  const t = toneRamp(lawn);
  const zones = [];
  for (let k = 0; k < ZONES; k++) {
    const mid = k < 2 ? mix(t[2], DRY, 0.2 - k * 0.1) : k === 2 ? t[2] : mix(t[2], DAMP, (k - 2) * 0.13);
    zones.push({ mid, low: mix(mid, t[1], 0.2), high: mix(mid, t[3], 0.3) });
  }
  const earth = mix([186, 150, 104, 255], t[2], 0.18);
  return { t, zones, wild, soil: [mix(earth, t[2], 0.45), earth, mix(earth, [226, 200, 156, 255], 0.35)] };
}

/** Terreno sin comprar: el mismo paisaje, apagado y azulado, como a la sombra de una nube. */
export function dimmed(r, g, b) {
  const grey = (r + g + b) / 3;
  return [(grey + (r - grey) * 0.72) * 0.6 + 16, (grey + (g - grey) * 0.72) * 0.6 + 24, (grey + (b - grey) * 0.72) * 0.6 + 38];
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
  if (base.bare) {
    // guijarros sueltos en la tierra
    if (h < 0.2 && py - cy * 7 === 3 && qx - cx * 11 > 3 && qx - cx * 11 < 6) col = h < 0.1 ? tones.soil[2] : [150, 142, 132, 255];
    return snowCover(look, u, v, patch, seed) || col;
  }
  const field = tones.wild && base.w < 0.56 && patch > 0.52 ? Math.max(0, blooming(u, v) - 0.6) * 1.4 * (1 - (look.tint || 0)) : 0; // campo de flores: se agosta en otoño
  const x = qx - cx * 11 - Math.floor(hash01(cx, cy, seed + 4) * 5);
  const y = py - cy * 7;
  if (h < (base.w > 0.58 ? 0.4 : 0.24)) {
    if ((y === 4 && x === 2) || (y === 5 && (x === 2 || x === 3)) || (y === 3 && x === 4) || (y === 4 && x === 4)) col = t[1];
    else if ((y === 3 && x === 2) || (y === 2 && x === 4)) col = t[3];
  } else if (h > (field ? 0.985 : 0.988) - field * 1.3 && look.cover > 0.4) {
    const d = Math.abs(x - 3) + Math.abs(y - 3);
    if (d === 0) return [232, 150, 40, 255];
    if (d === 1) return field && h < 0.985 ? FIELD_PETALS[Math.floor(hash01(Math.floor(u / 12), Math.floor(v / 12), 46) * FIELD_PETALS.length)] : PETALS[Math.floor(hash01(cx, cy, seed + 5) * PETALS.length)];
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
  const p = d.pad || 0;
  for (let y = Math.max(0, gy + p - 1); y <= Math.min(n - 1, gy + p + 1); y++) {
    for (let x = Math.max(0, gx + p - 1); x <= Math.min(n - 1, gx + p + 1); x++) if (d.types[y * n + x] !== 0) return false;
  }
  return true;
}

/**
 * Trozo de césped del mapa en densidad S. Su esquina superior izquierda va en el mundo en
 * ((cx − cy)·16 − CHUNK·16, (cx + cy)·8). Devuelve null si no tiene césped que pintar.
 */
export function paintGrassChunk(d, look, cx, cy, S) {
  const n = d.size;
  const p = d.pad || 0; // casillas de alrededor incluidas en los datos (outskirts.js)
  const ok = [];
  for (let j = 0; j < CHUNK; j++) {
    for (let i = 0; i < CHUNK; i++) ok.push(cx + i + p < n && cy + j + p < n && plainGrass(d, cx + i, cy + j));
  }
  if (!ok.includes(true)) return null;
  const w = CHUNK * 32 * S;
  const h = CHUNK * 16 * S;
  const data = new Uint8ClampedArray(w * h * 4);
  const lawn = (look.lawn || [127, 192, 130]).concat(255);
  const tones = grassTones(lawn, true);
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
      const i = (Math.floor(v) + p) * n + Math.floor(u) + p;
      if (d.locked[i]) {
        [r, g, b] = dimmed(r, g, b);
      }
      const o = (py * w + px) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  if (S >= FINE) fineGround(data, w, h, ox, oy, true); // hierba de verdad, que sigue en las parcelas
  return { w, h, data };
}
