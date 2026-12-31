/**
 * EL TIEMPO EN PIXEL ART: lluvia, nieve, niebla, rayos, tornado, paraguas, charcos y arcoíris.
 * Todo sale de cuentas, sin DOM: cada función devuelve un `Raster` (píxeles RGBA) que los dos motores
 * convierten en textura. Las láminas de lluvia, nieve y nubes casan por los cuatro lados: dos o tres láminas
 * que se deslizan hacen de miles de gotas sin gastar batería.
 */

import { PixelCanvas, hex, mix, hash01 } from './pixel-canvas.js';
import { drawScenery } from './scenery-art.js';

export class Raster {
  constructor(w, h, S = 1, ox = 0, oy = 0) {
    Object.assign(this, { w, h, S, ox, oy }); // (ox, oy): punto de apoyo, en píxeles reales
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /** Pinta un píxel mezclando su transparencia con lo que haya. */
  set(x, y, [r, g, b], a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const k = a / 255;
    const old = d[i + 3] / 255;
    const out = k + old * (1 - k);
    [r, g, b].forEach((c, n) => { d[i + n] = (c * k + d[i + n] * old * (1 - k)) / out; });
    d[i + 3] = out * 255;
  }

  /** Igual, pero lo que sale por un lado entra por el contrario. */
  wrap(x, y, c, a) {
    this.set(((x % this.w) + this.w) % this.w, ((y % this.h) + this.h) % this.h, c, a);
  }

  toCanvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return c;
  }
}

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
/** Trama ordenada: verdadero en una parte `k` (0–1) de los píxeles. */
const dither = (x, y, k) => k > (BAYER[y & 3][x & 3] + 0.5) / 16;

/** Escalón de tono: casi todo liso, con una costura fina de trama entre dos tonos. */
const step = (v, x, y, max) => { const i = Math.floor(v); const f = v - i; return Math.max(0, Math.min(max, i + (f > 0.78 || (f > 0.6 && (x + y) & 1) ? 1 : 0))); };

/** Ruido suave que se repite cada `px` × `py` celdas. */
function loopNoise(x, y, px, py, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const s = (v) => v * v * (3 - 2 * v);
  const [fx, fy] = [s(x - x0), s(y - y0)];
  const at = (i, j) => hash01((((x0 + i) % px) + px) % px, (((y0 + j) % py) + py) % py, seed);
  const a = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const b = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return a + (b - a) * fy;
}

// ---------------------------------------------------------------------------
// Láminas que casan
// ---------------------------------------------------------------------------

/** `lean`: píxeles que se desplaza la gota por cada píxel que cae · `wide`: grosor de la punta. */
export const RAIN = {
  far: { size: 192, drops: 90, len: [6, 9], lean: 0.2, alpha: 105, wide: 1, speed: 520 },
  near: { size: 256, drops: 52, len: [12, 18], lean: 0.25, alpha: 175, wide: 2, speed: 860 },
  storm: { size: 256, drops: 84, len: [18, 28], lean: 0.62, alpha: 185, wide: 2, speed: 1250 },
  squall: { size: 256, drops: 104, len: [13, 24], lean: 1.7, alpha: 175, wide: 2, speed: 940 }, // huracán: casi tumbada
};
export function rainSheet(kind) {
  const p = RAIN[kind];
  const r = new Raster(p.size, p.size);
  const [body, tail] = [hex('#e2f0fc'), hex('#a3c1de')];
  for (let k = 0; k < p.drops; k++) {
    const x = hash01(k, 1, 700) * p.size;
    const y = ((k + hash01(k, 2, 701)) / p.drops) * p.size;
    const len = p.len[0] + hash01(k, 3, 702) * (p.len[1] - p.len[0]);
    const strong = hash01(k, 4, 703) < 0.35 ? 0.65 : 1;
    const wide = hash01(k, 5, 704) < 0.55 ? p.wide : 1;
    for (let i = 0; i < len; i++) { // tres tramos lisos: cola fina, cuerpo y punta gruesa
      const t = i / len;
      const a = p.alpha * strong * (t < 0.3 ? 0.4 : t < 0.6 ? 0.7 : 1);
      for (let q = 0; q < (t < 0.6 ? 1 : wide); q++) r.wrap(Math.round(x + i * p.lean) + q, Math.round(y + i), t < 0.6 ? tail : body, a);
    }
  }
  return r;
}

export const SNOW_FALL = {
  far: { size: 192, flakes: 74, lean: 0.12, speed: 44 },
  near: { size: 256, flakes: 42, lean: 0.18, speed: 78 },
  drive: { size: 256, flakes: 150, lean: 1.9, speed: 300 },
  storm: { size: 256, flakes: 74, lean: 1.7, speed: 470 },
};
export function snowSheet(kind) {
  const p = SNOW_FALL[kind];
  const r = new Raster(p.size, p.size);
  const white = hex('#ffffff');
  const soft = hex('#c4dcf2');
  for (let k = 0; k < p.flakes; k++) {
    const x = Math.floor(hash01(k, 1, 720) * p.size);
    const y = Math.floor(((k + hash01(k, 2, 721)) / p.flakes) * p.size);
    const big = hash01(k, 3, 722);
    if (kind === 'drive') { // el fondo de la ventisca: copos sueltos arrastrados
      for (let i = 0; i < 2 + (big > 0.6 ? 1 : 0); i++) r.wrap(x + i, y + (i > 1 ? 1 : 0), big > 0.5 ? white : soft, 215);
    } else if (kind === 'storm') { // y delante, ráfagas de copos gruesos
      const len = 6 + Math.floor(big * 11);
      for (let i = 0; i < len; i++) for (let q = 0; q < (i > len * 0.5 ? 2 : 1); q++) r.wrap(x + i, y + q + Math.round(i / p.lean), i > len * 0.5 ? white : soft, i > len * 0.5 ? 245 : 150);
    } else if (kind === 'far' || big < 0.35) {
      for (const [dx, dy] of big > 0.5 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) r.wrap(x + dx, y + dy, dx + dy === 2 ? soft : white, 225);
    } else {
      r.wrap(x, y, white, 250);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) r.wrap(x + dx, y + dy, big > 0.7 ? white : soft, big > 0.7 ? 235 : 190);
      if (big > 0.85) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) r.wrap(x + dx, y + dy, soft, 150);
    }
  }
  return r;
}

/** Hojas, ramitas y papeles que se lleva el viento. */
export const LEAVES = { size: 320, lean: 5.2, speed: 78 };
export function leafSheet() {
  const n = LEAVES.size;
  const r = new Raster(n, n);
  const SHAPES = [['.ab', 'aab', 'bb.'], ['aab.', '.abb'], ['ab', 'ab'], ['aaa', 'aab', 'abb'], ['a..b', '.ab.']];
  const TONES = [['#7fae4a', '#4a7a35'], ['#d9923a', '#9a5a26'], ['#a5804e', '#6e5236'], ['#c4552f', '#80341f'], ['#5f9a45', '#39672f']];
  for (let k = 0; k < 26; k++) {
    const x = Math.floor(hash01(k, 1, 725) * n);
    const y = Math.floor(((k + hash01(k, 2, 726)) / 26) * n);
    const [a, b] = TONES[Math.floor(hash01(k, 3, 727) * 5)].map(hex);
    SHAPES[Math.floor(hash01(k, 4, 728) * 5)].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') r.wrap(x + i, y + j, ch === 'a' ? a : b, 255); }));
  }
  return r;
}

/** Bordes de la pantalla: 0 oscuros, para dar profundidad a la tormenta; 1 blancos, para la ventisca. */
export function vignette(white = 0) {
  const [w, h] = [96, 48];
  const r = new Raster(w, h);
  const c = hex(white ? '#eaf2fb' : '#0d1624');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(((x + 0.5) / w) * 2 - 1, (((y + 0.5) / h) * 2 - 1) * 0.92);
      const k = Math.max(0, Math.min(1, (d - 0.5) / 0.75));
      r.set(x, y, c, 255 * k * k * (3 - 2 * k));
    }
  }
  return r;
}

/** Bulto de nube: una bola grande y cuatro lóbulos arriba, con la luz a la izquierda. `put(x, y, tono)`. */
function heap(put, x0, y0, R, seed, max, base, flat = 1) {
  const balls = [[0, 0.2, 0.74], [-0.55, 0.34, 0.42], [0.56, 0.36, 0.4]];
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI * (0.04 + 0.18 * k + (hash01(k, seed, 745) - 0.5) * 0.14);
    balls.push([Math.cos(a) * 0.62, Math.sin(a) * 0.46 + 0.12, 0.26 + hash01(k, seed, 746) * 0.24]);
  }
  balls.sort((p, q) => p[1] - q[1]); // los de abajo, delante
  for (const [bx, by, br] of balls) {
    const [cx, cy, r] = [x0 + bx * R, y0 + by * R * flat, br * R];
    for (let y = Math.floor(cy - r * flat); y <= cy + r * flat; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const [dx, dy] = [(x + 0.5 - cx) / r, (y + 0.5 - cy) / (r * flat)];
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        // la luz es la de la bola entera, con algo de la del lóbulo: así el bulto queda blando
        const [gx, gy] = [(x - x0) / R, (y - y0) / (R * flat)];
        put(x, y, step(base - (dx * 0.42 + gx * 0.4) - (dy * 0.8 + gy * 1.25) + Math.sqrt(1 - d) * 0.3, x, y, max));
      }
    }
  }
}

/** Sombras de nubes sobre la ciudad (se multiplica): manchas grandes y redondas que casan por los cuatro lados. */
export function cloudShade() {
  const n = 192;
  const r = new Raster(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = loopNoise(x / 32, y / 24, 6, 8, 730) * 0.72 + loopNoise(x / 12, y / 9.6, 16, 20, 731) * 0.28;
      const k = Math.max(0, Math.min(1, (v - 0.46) / 0.1));
      if (k) r.set(x, y, hex('#4d5f8a'), 255 * k * k * (3 - 2 * k));
    }
  }
  return r;
}

/**
 * Cúmulo de tormenta del ojo del huracán. Muchos, en corro, forman la pared de nubes (weather-view.js, eyeRing).
 * `shade`: 0 el borde que mira al centro, con algo de luz · 1 y 2 más adentro de la tormenta, más oscuros · 3 su sombra.
 */
export function cloudPuff(v = 0, shade = 0) {
  const r = new Raster(150, 104, 1, 75, 56);
  const tone = ['#141c2b', '#212d42', '#33435d', '#4c5f7b', '#6f839d', '#9aabc0', '#c5d0dc'].map(hex);
  const put = shade === 3 ? (x, y) => { const i = (y * r.w + x) * 4; if (x >= 0 && y >= 0 && x < r.w && y < r.h && !r.data[i + 3]) r.set(x, y, hex('#0b1424'), 88); } : (x, y, i) => r.set(x, y, tone[i]);
  const base = [3.1, 2.1, 1.3, 1][shade];
  heap(put, 48 + v * 2, 60 - (v % 3) * 4, 38, v * 3 + 1, 6, base - 0.3, 0.82);
  heap(put, 98 - v * 2, 62 - (v % 2) * 5, 36, v * 3 + 2, 6, base - 0.3, 0.82);
  heap(put, 74, 58, 46, v * 3 + 3, 6, base, 0.8);
  return r;
}

/** Cortinas de agua pulverizada (huracán) o de nieve en polvo (ventisca) que cruzan casi tumbadas. */
export const SPRAY = { size: 256, lean: 3, speed: 330 };
export function spraySheet(white = 0) {
  const n = SPRAY.size;
  const r = new Raster(n, n);
  const [a, b] = (white ? ['#dfe9f6', '#ffffff'] : ['#a9bfd4', '#dbe8f3']).map(hex);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const across = (((x - SPRAY.lean * y) % n) + n) % n;
      const v = loopNoise(x / 64, across / 32, 4, 8, 732) * 0.6 + loopNoise(x / 32, across / 8, 8, 32, 733) * 0.4;
      const k = step((v - 0.5) * 11, x, y, 3); // tres densidades lisas
      if (k) r.set(x, y, k > 1 ? b : a, [0, 34, 62, 96][k]);
    }
  }
  return r;
}

/** Cresta de espuma: nace, rompe y se deshace (cuatro fotogramas). */
export function foamCrest(frame = 0) {
  const S = 2;
  const r = new Raster(30 * S, 12 * S, S, 15 * S, 8 * S);
  const [w, s] = ['#f4fbff', '#9fc6dd'].map(hex);
  const half = [7, 12, 14, 13][frame] * S;
  for (let x = -half; x <= half; x++) {
    const t = x / half;
    const y = Math.round((t * t * 5 - 3) * S);
    const thick = Math.round((1 - t * t) * [2, 4, 3, 2][frame] * S);
    for (let j = 0; j <= thick; j++) {
      if (frame === 3 && !dither(x + 64, j + y + 64, 0.45)) continue;
      if (frame === 2 && j > thick * 0.5 && !dither(x + 64, j + y + 64, 0.5)) continue;
      r.set(r.ox + x, r.oy + y + j, j < thick * 0.55 ? w : s, 235);
    }
  }
  return r;
}

/** Resplandor frío alrededor de donde cae el rayo. */
export function flare() {
  const r = new Raster(96, 64, 1, 48, 40);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) {
    const k = Math.max(0, 1 - Math.hypot((x + 0.5 - 48) / 48, (y + 0.5 - 40) / (y < 40 ? 40 : 24)));
    r.set(x, y, hex('#bfe2ff'), 190 * k * k);
  }
  return r;
}

/** Bocanada de niebla a ras de suelo: dos densidades lisas y el borde a trama. */
export function fogBank(v = 0) {
  const S = 2;
  const r = new Raster(120 * S, 34 * S, S, 60 * S, 24 * S);
  const [lo, hi] = [hex('#c9d9e8'), hex('#f3f8fd')];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const nx = (x / r.w) * 2 - 1;
      const ny = (y / r.h) * 2 - 1;
      const n = loopNoise(x / 26, y / 11, 64, 64, 750 + v) * 0.75 + loopNoise(x / 11, y / 6, 64, 64, 753 + v) * 0.25;
      const k = 1.15 - (nx * nx + ny * ny * 1.15) - (1 - n) * 0.8;
      if (k <= 0 || (k < 0.22 && !dither(x, y, k / 0.22))) continue;
      r.set(x, y, step(0.9 - ny * 0.8 + (n - 0.5) * 1.6, x, y, 1) ? hi : lo, k > 0.5 ? 200 : 135);
    }
  }
  return r;
}

// ---------------------------------------------------------------------------
// En el suelo
// ---------------------------------------------------------------------------

/** Salpicadura de una gota (tres fotogramas), vista en perspectiva. */
export function splash(frame) {
  const S = 4;
  const r = new Raster(7 * S, 5 * S, S, 14, 13);
  const c = hex('#e6f2fc');
  const ring = (rx, a, gap) => {
    for (let k = 0; k < 40; k++) {
      const t = (k / 40) * Math.PI * 2;
      if (gap && k % 10 < 4) continue;
      r.set(14 + Math.cos(t) * rx, 13 + Math.sin(t) * rx * 0.5, c, a);
    }
  };
  if (frame === 0) { r.set(14, 12, c, 255); r.set(14, 11, c, 220); r.set(13, 12, c, 190); r.set(15, 12, c, 190); r.set(14, 9, c, 160); }
  if (frame === 1) { ring(5, 200); r.set(14, 8, c, 210); r.set(14, 7, c, 150); }
  if (frame === 2) ring(8, 150, true);
  return r;
}

/** Charco sobre el asfalto: una mancha irregular que refleja el cielo. `frame` 0 quieto, 1 y 2 con ondas de gotas. */
export function puddle(v = 0, frame = 0) {
  const S = 4;
  const [w, h] = [[27, 12], [20, 9], [31, 13], [17, 9]][v % 4];
  const r = new Raster(w * S, h * S, S, (w * S) >> 1, (h * S) >> 1);
  const tones = ['#5a7590', '#7795b2', '#a3c3dd'].map(hex);
  const depth = (x, y) => {
    const [dx, dy] = [(x + 0.5) / r.w * 2 - 1, (y + 0.5) / r.h * 2 - 1];
    const n = loopNoise(x / 15, y / 8, 64, 64, 761 + v) * 0.7 + loopNoise(x / 6, y / 3.5, 64, 64, 765 + v) * 0.3;
    return 1 - Math.hypot(dx, dy) * 1.05 + (n - 0.5) * 1.25 - Math.max(0, Math.abs(dx) - 0.78) * 4 - Math.max(0, Math.abs(dy) - 0.72) * 4; // sin llegar al borde
  };
  const drops = [[0.38, 0.45], [0.6, 0.58], [0.5, 0.38]];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const d = depth(x, y);
      if (d <= 0.1) continue;
      if (d < 0.3) { r.set(x, y, hex('#1c2434'), d < 0.18 ? 45 : 85); continue; } // asfalto empapado
      const n = loopNoise(x / 22, y / 3, 32, 32, 769 + v); // el cielo, en vetas tumbadas
      let c = tones[step(0.25 + (n - 0.3) * 2.6, x, y, 2)];
      if (depth(x, y + 1) < 0.3) c = tones[2]; // la orilla de abajo brilla
      r.set(x, y, c, 185);
      if (!frame) continue;
      const [px, py] = drops[(v + frame) % 3];
      const q = Math.hypot(x - px * r.w, (y - py * r.h) * 2);
      if (Math.abs(q - (frame === 1 ? 4 : 9)) < 0.8) r.set(x, y, hex('#e4f0f9'), frame === 1 ? 220 : 130);
    }
  }
  return r;
}

/** Nieve amontonada contra el bordillo: un lomo irregular y mate. `way`: hacia dónde va la calle (1 baja a la derecha, 0 sube). */
export function drift(v = 0, way = 0) {
  const S = 4;
  const w = [28, 21, 33][v % 3];
  const h = [11, 9, 12][v % 3];
  const r = new Raster(w * S, (h + w / 2 + 2) * S, S, (w * S) >> 1, ((h * 0.68 + w / 4) * S) | 0);
  const tall = h * S;
  const lie = (x) => Math.round((way ? x : r.w - x) / 2); // acostado a lo largo de la calle, en 2:1
  const tones = ['#8ea6cb', '#aabfdd', '#c5d6eb', '#dce7f4', '#eef4fb'].map(hex);
  const ridge = (x) => { // alto del lomo en cada columna
    const t = (x / r.w) * 2 - 1;
    const n = loopNoise(x / 17, v * 3, 32, 32, 771) * 0.75 + loopNoise(x / 7, v * 3, 32, 32, 772) * 0.25;
    return Math.max(0, 1 - Math.abs(t) ** 2.4) * (0.32 + n * 0.75) * tall * 0.66;
  };
  for (let x = 0; x < r.w; x++) {
    const t = (x / r.w) * 2 - 1;
    const up = ridge(x);
    const floor = tall * 0.76 + lie(x);
    const low = Math.sqrt(Math.max(0, 1 - t * t)) * tall * (0.1 + 0.07 * loopNoise(x / 9, 5, 32, 32, 773 + v));
    if (up < 1) continue;
    for (let y = Math.round(floor + low); y < floor + low + 4 && x > r.w * 0.2; y++) r.set(x, y, hex('#5d7299'), 80);
    const slope = (ridge(x + 5) - ridge(x - 5)) / 10; // sube hacia la derecha: mira a la luz
    for (let y = Math.round(floor - up); y < floor + low; y++) {
      const p = (y - floor + up) / (up + low); // 0 cresta, 1 pie
      const n = loopNoise(x / 10, y / 5, 32, 32, 774 + v) - 0.5;
      r.set(x, y, tones[step(3.7 - p * 2.3 + slope * 1.6 + n * 1.3, x, y, 4)]);
    }
  }
  return r;
}

/** Casillas desde el centro del dibujo: a lo largo de la calle (o de gx) y a lo ancho. */
const tilesFrom = (r, S, way) => (x, y) => {
  const [dx, dy] = [(x + 0.5 - r.w / 2) / S / 16, (y + 0.5 - r.h / 2) / S / 8];
  const [u, v] = [(dx + dy) / 2, (dy - dx) / 2];
  return way ? [u, v] : [v, u];
};

/** Tramo de calle roto: el firme hundido con su pared de tierra, una tubería a la vista y losas partidas. `way` como en `drift`. */
export function crack(v = 0, way = 0) {
  const S = 4;
  const r = new Raster(46 * S, 24 * S, S, 23 * S, 12 * S);
  const at = tilesFrom(r, S, way);
  const [asphalt, side, wall, floor] = [['#3c424d', '#565d69'], ['#23262d'], ['#8a6a48', '#6b4f35', '#4e3826'], ['#2c211a', '#3a2c21']].map((l) => l.map(hex));
  // 1 en el fondo, 0 en el borde: un hueco alargado que no se sale del asfalto
  const hole = (x, y) => {
    const [l, w] = at(x, y);
    const n = loopNoise(x / 19, y / 11, 64, 64, 781 + v) - 0.5;
    return 1 - Math.pow(Math.pow(Math.abs(l / [0.72, 0.52, 0.62][v]), 2.4) + Math.pow(Math.abs(w / 0.33), 2.4), 1 / 2.4) + n * 0.42;
  };
  const DEEP = 13;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const d = hole(x, y);
      if (d > 0) {
        let k = 0; // cuánto baja la pared que se ve desde aquí
        while (k < DEEP && hole(x, y - k) > 0) k++;
        if (k < 3) r.set(x, y, side[0]);
        else if (k < DEEP) r.set(x, y, wall[k < 6 ? 0 : k < 9 ? 1 : 2]);
        else {
          const [l] = at(x, y);
          const pipe = Math.abs(l + 0.16 - v * 0.14) * 32; // cruza el hueco de lado a lado
          if (v !== 1 && pipe < 3.4) r.set(x, y, hex(pipe < 1 ? '#9fb3c4' : pipe < 2.3 ? '#6f8496' : '#41505e'));
          else r.set(x, y, floor[step(loopNoise(x / 14, y / 7, 64, 64, 787 + v) * 1.5, x, y, 1)]);
        }
      } else if (d > -0.1) r.set(x, y, hole(x, y - 1) > 0 ? hex('#8b93a0') : asphalt[1]); // canto partido, con luz abajo
      else if (d > -0.24) {
        const [l, w] = at(x, y);
        const seam = Math.abs(((l * 5 + w * 3 + v) % 1 + 1) % 1 - 0.5) < 0.08; // grietas que salen hacia fuera
        if (seam) r.set(x, y, side[0]);
      }
    }
  }
  for (let i = 0; i < 5; i++) { // cascotes con su sombra
    const [l, w] = [(hash01(i, v, 793) - 0.5) * 1.5, (i % 2 ? 1 : -1) * 0.4];
    const [gx, gy] = way ? [l, w] : [w, l];
    const [x, y] = [Math.round(r.w / 2 + (gx - gy) * 16 * S), Math.round(r.h / 2 + (gx + gy) * 8 * S)];
    for (let q = 0; q < 6; q++) for (let p = 0; p < 9; p++) if ((q > 0 || (p > 1 && p < 7)) && (q < 5 || p > 0)) r.set(x + p, y + q, q === 5 ? side[0] : hex(q < 2 ? '#9aa2ae' : p < 5 ? '#717986' : '#565d69'));
  }
  return r;
}

/** Valla de obra a rayas, atravesada en la calle, con sus pies, su sombra y su luz ámbar. */
export function barrier(way = 0) {
  const S = 4;
  const r = new Raster(19 * S, 20 * S, S, 38, 62);
  const s = way ? -1 : 1; // cruza la calle: al revés que ella
  const [red, white, post] = [['#a82a24', '#c9443a'], ['#aeb4bf', '#d3d7de'], ['#3b4150', '#565e70']].map((l) => l.map(hex));
  const base = (x) => 62 + Math.round(((x - 38) * s) / 2);
  for (let x = 8; x < 70; x++) for (let k = 0; k < 5; k++) r.set(x + 3, base(x) + k, hex('#12161f'), 105); // sombra en el suelo
  for (const x0 of [12, 58]) {
    for (let k = -5; k <= 7; k++) for (let q = 0; q < 3; q++) r.set(x0 + 1 + k, base(x0) + q - Math.round((k * s) / 2) + 1, post[q ? 0 : 1]); // pie
    for (let x = x0; x < x0 + 4; x++) for (let y = base(x) - 30; y <= base(x) + 1; y++) r.set(x, y, post[x - x0 < 1 ? 1 : 0]);
  }
  for (let x = 6; x < 68; x++) {
    for (const [up, tall] of [[30, 9], [16, 8]]) {
      for (let y = 0; y < tall; y++) {
        const tone = Math.floor((x + y) / 9) % 2 ? red : white;
        r.set(x, base(x) - up + y, y === tall - 1 ? hex('#2a2f3b') : tone[y < 3 ? 1 : 0]);
      }
    }
  }
  for (const x of [14, 60]) for (let y = 0; y < 6; y++) for (let k = -2; k <= 2; k++) if (Math.abs(k) + Math.abs(y - 3) < 5) r.set(x + k, base(x) - 36 + y, hex(y < 3 && k < 1 ? '#ffe6a3' : '#e08a0c'));
  return r;
}

/** Charca que deja una inundación en el campo: agua algo turbia, orilla de barro y alguna mata. `stage` 0 llena, 2 casi seca. */
export function pond(v = 0, stage = 0) {
  const S = 4;
  const r = new Raster(104 * S, 56 * S, S, 52 * S, 28 * S);
  const at = tilesFrom(r, S, v & 1);
  const size = [0.8, 0.62, 0.42][stage];
  const [mud, water] = [['#5d4a30', '#7a6340'], ['#3d6672', '#4f7f8a', '#6c9ba2', '#a3c6c6']].map((l) => l.map(hex));
  const depth = (x, y) => {
    const [l, w] = at(x, y);
    const n = loopNoise(x / 46, y / 25, 64, 64, 801 + v) * 0.75 + loopNoise(x / 17, y / 9, 64, 64, 804 + v) * 0.25;
    return 1 - Math.hypot(l / 1.5, w / 1.1) / size + (n - 0.5) * 0.7;
  };
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const d = depth(x, y);
      if (d <= 0) continue;
      if (d < 0.13) { if (d > 0.05 || dither(x, y, d / 0.05)) r.set(x, y, mud[d < 0.08 ? 1 : 0]); continue; }
      if (depth(x, y - 4) < 0.13) { r.set(x, y, water[0]); continue; } // la orilla de arriba se refleja oscura
      const n = loopNoise(x / 40, y / 4, 32, 32, 807 + v);
      const glint = n > 0.72 && d > 0.25;
      r.set(x, y, glint ? water[3] : water[step(0.55 + d * 1.1 + (n - 0.5) * 1.1, x, y, 2)]);
    }
  }
  for (let i = 0; i < 3; i++) { // unas matas y hierba inundada junto a la orilla
    const a = hash01(i, v, 811) * Math.PI * 2;
    let q = 1.6;
    while (q > 0 && depth(Math.round(r.w / 2 + Math.cos(a) * q * 90), Math.round(r.h / 2 + Math.sin(a) * q * 45)) < 0.1) q -= 0.05;
    const [x, y] = [Math.round(r.w / 2 + Math.cos(a) * q * 90), Math.round(r.h / 2 + Math.sin(a) * q * 45)];
    for (const [k, tall] of [[-5, 13], [-1, 20], [3, 16], [6, 10]]) for (let up = 0; up < tall; up++) { const lean = Math.round((up / tall) * k * 0.5); r.set(x + k + lean, y - up, hex(up > tall - 4 ? '#a9bf63' : '#5b7d3a')); r.set(x + k + 1 + lean, y - up, hex('#44632f')); }
  }
  return r;
}

export const UMBRELLAS = ['#d94b4b', '#2f6fc4', '#f0b93a', '#2f9e6e', '#7a53c0', '#3a4560', '#ea7fb0'];
/** Paraguas abierto visto desde arriba, como toda la ciudad; se apoya en la mano (ox, oy). */
export function umbrella(color = 0) {
  const S = 4;
  const r = new Raster(13 * S, 13 * S, S, 26, 44);
  const c = hex(UMBRELLAS[color % UMBRELLAS.length]);
  const dark = color % 7 === 2 ? hex('#7a3b12') : hex('#1b1740'); // el amarillo, con sombra ocre
  const sun = color % 7 === 5 ? hex('#8fb4e8') : hex('#fff4d8'); // el marino se aclara en azul acero
  const tones = [mix(c, dark, 0.48), mix(c, dark, 0.24), c, mix(c, sun, 0.3), mix(c, color % 7 === 5 ? sun : hex('#ffffff'), 0.55)];
  const [cx, cy, rx] = [26, 24, 24];
  const [up, down] = [18, 14]; // la cúpula, desde unos 35 grados
  const [ax, ay] = [cx, cy - 6]; // la punta
  for (let y = cy + 10; y <= 44; y++) { r.set(cx, y, hex('#5b6476')); r.set(cx + 1, y, hex('#aab4c4')); }
  // ocho gajos alrededor de la punta: cada uno, un tono según hacia dónde mira
  const LIGHT = [3, 4, 4, 3, 2, 1, 1, 2]; // desde la izquierda, en el sentido del reloj
  for (let y = cy - up; y <= cy + down; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      const [dx, dy] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / (y < cy ? up : down)];
      const turn = ((Math.atan2((y - ay) * 1.5, x + 0.5 - ax) + Math.PI) / (Math.PI / 4)) % 8;
      const f = turn - Math.floor(turn);
      const rim = 1 - Math.sin(f * Math.PI) * 0.09; // el borde se recoge entre varillas
      const d = Math.hypot(dx, dy);
      if (d > rim) continue;
      let i = LIGHT[Math.floor(turn) % 8];
      const out = Math.hypot((x - ax) / rx, (y - ay) / 18);
      if ((f < 0.06 || f > 0.94) && out > 0.14) i = Math.max(0, i - 1);
      if (d > rim - 0.1 && y > cy) i = Math.max(0, i - 1);
      r.set(x, y, tones[i]);
    }
  }
  for (let y = ay - 3; y <= ay; y++) r.set(ax, y, hex(y < ay - 1 ? '#dbe3ec' : '#8a93a5'));
  return r;
}

/** Ráfaga: trazo de viento que avanza y se riza al final (cuatro fotogramas). */
export function gust(frame) {
  const S = 2;
  const r = new Raster(64 * S, 22 * S, S, 32 * S, 13 * S);
  const c = hex('#f4f8fd');
  // cada trazo es una recta con su rizo; de ella solo se ve el tramo que toca en este fotograma
  const stroke = (x0, y0, len, R) => {
    const curl = R ? Math.round(R * 5) : 0;
    const total = len + curl;
    const [from, to] = [(frame * 0.24 - 0.12) * total, (frame * 0.24 + 0.42) * total];
    for (let i = Math.max(0, Math.floor(from)); i < Math.min(total, to); i++) {
      let [x, y] = [x0 + i, y0 + Math.sin(i / 17) * 1.4];
      if (i >= len) {
        const k = (i - len) / curl;
        const q = R * (1 - k * 0.45);
        x = x0 + len + Math.sin(k * 5) * q;
        y = y0 + Math.sin(len / 17) * 1.4 - R + Math.cos(k * 5) * q;
      }
      const p = (i - from) / (to - from);
      const a = 40 + 200 * Math.sin(Math.PI * Math.min(1, p * 0.75 + 0.05));
      r.set(Math.round(x), Math.round(y), c, a);
      if (p > 0.25) r.set(Math.round(x), Math.round(y) + 1, c, a * 0.45);
    }
  };
  stroke(6, 26, 84, 8);
  stroke(30, 35, 52, 0);
  stroke(2, 16, 40, 5);
  return r;
}

// ---------------------------------------------------------------------------
// Rayo
// ---------------------------------------------------------------------------

/** Un rayo con sus ramas; cae en (ox, oy). */
export function bolt(v = 0) {
  const S = 2;
  const r = new Raster(110 * S, 250 * S, S, 55 * S, 246 * S);
  const [core, near, far] = ['#ffffff', '#8fe0ff', '#5a62f0'].map(hex);
  const paths = [];
  const run = (x, y, tx, ty, wide, seed, depth) => {
    const pts = [[x, y]];
    const n = Math.max(3, Math.round((ty - y) / 17));
    for (let i = 1; i <= n; i++) {
      const p = i / n;
      const jag = i === n ? 0 : (hash01(i, seed, 780) - 0.5) * (depth ? 22 : 36);
      pts.push([x + (tx - x) * p + jag, y + (ty - y) * p + (hash01(i, seed, 781) - 0.5) * 8]);
      if (i < n * (depth ? 1 : 0.72) && i < n - 1 && depth < 2 && hash01(i, seed, 782) < (depth ? 0.14 : 0.34)) {
        const [bx, by] = pts[i];
        // las ramas se abren hacia fuera, sin cruzarse con el tronco
        const side = bx < x + (tx - x) * p ? -1 : 1;
        run(bx, by, bx + side * (28 + hash01(i, seed, 784) * 50), by + 40 + hash01(i, seed, 785) * 70, wide * 0.5, seed * 7 + i, depth + 1);
      }
    }
    paths.push({ pts, wide, depth });
  };
  run(r.ox + (hash01(v, 0, 786) - 0.5) * 120, 0, r.ox, r.oy, 1, v + 3, 0);
  const stroke = (pts, R, c, a, thin = 0.86) => { // las ramas se afinan hasta acabar en punta
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const len = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let k = 0; k < len; k++) {
        const [x, y] = [x0 + ((x1 - x0) * k) / len, y0 + ((y1 - y0) * k) / len];
        const q = R * (1 - ((i - 1 + k / len) / (pts.length - 1)) * thin);
        for (let dy = -Math.floor(q); dy <= q; dy++) for (let dx = -Math.floor(q); dx <= q; dx++) {
          if (dx * dx + dy * dy > q * q + 0.3) continue;
          const px = Math.round(x + dx);
          const py = Math.round(y + dy);
          const at = (py * r.w + px) * 4 + 3;
          if (r.data[at] < a) { r.data[at] = 0; r.set(px, py, c, a); }
        }
      }
    }
  };
  for (const { pts, depth } of paths) stroke(pts, [12, 4, 2][depth], far, [80, 60, 40][depth], depth ? 0.9 : 0.35);
  for (const { pts, depth } of paths) stroke(pts, [6, 2.4, 1.2][depth], near, 200, depth ? 0.86 : 0.4);
  for (const { pts, depth } of paths) stroke(pts, [3.4, 1.3, 0.7][depth], core, 255, depth ? 0.86 : 0.45);
  return r;
}

/** Chispazo donde cae el rayo (tres fotogramas). */
export function spark(frame) {
  const S = 2;
  const r = new Raster(48 * S, 32 * S, S, 24 * S, 22 * S);
  const [w, y, b] = ['#ffffff', '#9deaff', '#6f9dff'].map(hex);
  const R = [10, 18, 24][frame];
  // onda en el suelo, en óvalos lisos: disco, anillo grueso y anillo fino
  for (let j = -R; j <= R; j++) for (let i = -R * 2; i <= R * 2; i++) {
    const d = Math.hypot(i / 2, j) / R;
    if (d > 1) continue;
    const c = frame === 0 ? (d < 0.4 ? w : d < 0.58 ? y : null) : frame === 1 ? (d < 0.16 ? w : d < 0.24 ? y : d > 0.86 ? b : null) : d > 0.92 ? b : null;
    if (c && (c !== b || dither(i + 64, j + 64, frame === 1 ? 0.7 : 0.4))) r.set(r.ox + i, r.oy + j * 0.8, c, c === b ? 170 : 235);
  }
  for (let k = 0; k < 13; k++) {
    const a = -Math.PI * (0.06 + 0.88 * hash01(k, 1, 790));
    const L = R * (0.7 + hash01(k, 2, 791) * 0.9);
    const from = frame === 2 ? L * 0.7 : frame === 1 ? L * 0.35 : 0;
    for (let q = from; q < L; q++) r.set(r.ox + Math.cos(a) * q, r.oy + Math.sin(a) * q + (frame * q * q) / 260, q > L * 0.6 ? y : w, 255);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Tornado
// ---------------------------------------------------------------------------

export const TWISTER = { W: 176, H: 184, FRAMES: 8 };
const DEBRIS = [
  // tablón, teja, hoja, chapa y… una vaca
  ['aaaaaaab', 'bbbbbbb.'], ['.aa.', 'aaab', 'abbb'], ['.a.', 'aab', '.b.'], ['aaaa', 'abab', 'bbbb'], ['..wwkkw..', 'kwwwkwwwp', '.wkkwwww.', '.k..k.k..'],
];
const DEBRIS_TONES = [['#b98a56', '#7c5530'], ['#cf6a48', '#8f3d2a'], ['#8fb95a', '#557a35'], ['#c3ccd8', '#76839a'], ['#f4f1ea', '#b9b2a6']];

/** Embudo que gira: ocho fotogramas en bucle. Toca el suelo en (ox, oy). */
export function twister(frame = 0) {
  const S = 2;
  const { W, H, FRAMES } = TWISTER;
  const r = new Raster(W * S, H * S, S, (W * S) / 2, (H - 14) * S);
  const turn = (frame / FRAMES) * Math.PI * 2;
  const tones = ['#2b323d', '#424c59', '#606c7a', '#8590a0', '#b0bbc7', '#e0e7ed'].map(hex);
  const dust = ['#7d684b', '#9a8462', '#b7a27e', '#d8c8a6'].map(hex);
  // sombra en el suelo
  for (let y = -13 * S; y <= 13 * S; y++) for (let x = -40 * S; x <= 40 * S; x++) {
    const d = Math.hypot(x / (40 * S), y / (13 * S));
    if (d < 1) r.set(r.ox + x + 6 * S, r.oy + y, hex('#10151c'), d < 0.62 ? 120 : 70);
  }
  const top = r.oy - 22 * S; // alto del embudo en píxeles reales
  const axis = (t) => r.ox + Math.sin(t * 4.4 - turn) * 10 * t * (1 - t * 0.55) * S + Math.sin(t * 2.1) * 9 * S * t;
  const radius = (t) => (3.4 + 9 * t + 34 * t ** 2.6) * S;

  // piezas que dan vueltas: primero las de detrás
  const pieces = Array.from({ length: 15 }, (_, k) => {
    const t = 0.03 + hash01(k, 1, 800) * 0.5;
    const a = turn * (k % 3 === 0 ? 2 : 1) + hash01(k, 2, 801) * Math.PI * 2;
    const R = radius(t) * (1.25 + hash01(k, 3, 802) * 0.7) + 9 * S;
    return { k, x: axis(t) + Math.cos(a) * R, y: r.oy - t * top + Math.sin(a) * R * 0.32, front: Math.sin(a) > 0, flip: Math.cos(a) < 0 };
  });
  const drawPiece = (p) => {
    const cow = p.k === 4;
    const i = cow ? 4 : p.k % 4;
    const [a, b] = DEBRIS_TONES[i].map(hex);
    const art = DEBRIS[i];
    art.forEach((row, j) => [...row].forEach((ch, q) => {
      if (ch === '.') return;
      const x = Math.round(p.x) + (p.flip ? row.length - q : q);
      r.set(x, Math.round(p.y) + j, ch === 'a' || ch === 'w' ? a : ch === 'k' ? hex('#2b2a33') : ch === 'p' ? hex('#e9a3a0') : b);
    }));
  };
  const swirl = Array.from({ length: 15 }, (_, k) => {
    const t = 0.02 + ((k + frame / FRAMES) / 15) * 0.3; // en un bucle, cada bocanada ocupa el sitio de la siguiente
    const a = t * 34 + turn;
    const R = radius(t) * 1.15 + 5 * S * (1 - t);
    return { k: 60, x: axis(t) + Math.cos(a) * R, y: r.oy - t * top + Math.sin(a) * R * 0.3, q: (6.5 - t * 12) * S, z: Math.sin(a), a: 235 * (1 - t * 1.9) };
  });
  const puffs = (list) => list.forEach((p) => heap((x, y, i) => { if (dither(x, y, p.a / 140)) r.set(x, y, dust[i], 235); }, p.x, p.y, p.q, p.k, 3, 2 + p.z * 0.4, 0.75));
  puffs(swirl.filter((p) => p.z <= 0));
  pieces.filter((p) => !p.front).forEach(drawPiece);

  // el embudo: cilindro deformado con bandas en espiral que casan al dar la vuelta
  for (let y = r.oy - top; y <= r.oy; y++) {
    const t = (r.oy - y) / top;
    const cx = axis(t);
    const R = radius(t);
    for (let x = Math.max(0, Math.floor(cx - R * 1.2)); x < Math.min(r.w, cx + R * 1.2); x++) {
      const d = (x + 0.5 - cx) / R;
      const rag = (loopNoise(((Math.atan2(1, d * 2) + turn) / (Math.PI * 2)) * 16 + 32, t * 26, 16, 64, 810) - 0.5) * (0.34 + t * 0.2);
      if (Math.abs(d) > 1 + rag) continue;
      const a = Math.asin(Math.max(-1, Math.min(1, d))); // cara de delante: −π/2 a π/2
      const theta = ((a + turn + t * 7.5) / (Math.PI * 2)) % 1; // al girar, el dibujo sube en espiral
      const n = loopNoise(theta * 12, t * 13, 12, 64, 811) * 0.6 + loopNoise(theta * 24, t * 30, 24, 64, 812) * 0.4;
      const v = step(2.3 - d * 1.35 + (n - 0.5) * 4.6 - (d > 0.8 ? 0.6 : 0), x, y, 5);
      let c = tones[v];
      if (t < 0.24) c = mix(c, dust[Math.max(0, Math.min(3, v - 1))], (1 - t / 0.24) * 0.75); // abajo va cargado de tierra
      r.set(x, y, c, 250);
    }
  }

  puffs(swirl.filter((p) => p.z > 0));

  // la nube de la que cuelga: un corro de bultos que gira con él
  const pile = (p, R, ramp, base, a) => heap((x, y, i) => r.set(x, y, ramp[i], a), p.x, p.y, R, p.k, ramp.length - 1, base, 0.8);
  Array.from({ length: 20 }, (_, k) => {
    const a = turn + (k / 20) * Math.PI * 2 + hash01(k, 8, 807) * 0.2;
    const far = 0.55 + 0.45 * (k % 2) + hash01(k, 9, 808) * 0.1;
    return { k, x: axis(1) + Math.cos(a) * 58 * S * far, y: 25 * S + Math.sin(a) * 9 * S * far, R: (9.5 + hash01(k, 10, 809) * 4.5) * S, z: Math.sin(a) * far };
  }).sort((p, q) => p.z - q.z).forEach((p) => pile(p, p.R * 1.25, tones, 2 + p.z * 0.5, 255));

  // polvareda al pie: una falda de polvo a ras de suelo y bocanadas blandas que giran dentro
  for (let y = -11 * S; y <= 11 * S; y++) for (let x = -34 * S; x <= 34 * S; x++) {
    const d = Math.hypot(x / (34 * S), y / (11 * S)) + (loopNoise(((Math.atan2(y * 3, x) - turn) / (Math.PI * 2)) * 12 + 24, 0, 12, 4, 813) - 0.5) * 0.35;
    if (d < 1 && (d < 0.72 || dither(r.ox + x, y + 64, (1 - d) / 0.28))) r.set(r.ox + x, r.oy + y, dust[d < 0.6 ? 2 : 1], d < 0.72 ? 190 : 150);
  }
  Array.from({ length: 13 }, (_, k) => {
    const a = turn + (k / 13) * Math.PI * 2;
    const R = (k % 3 ? 13 + hash01(k, 5, 803) * 9 : 5) * S;
    return { k: k + 30, x: r.ox + Math.cos(a) * R, y: r.oy - 3 * S + Math.sin(a) * R * 0.34, q: (7 + hash01(k, 6, 804) * 4.5) * S, z: Math.sin(a) };
  }).sort((p, q) => p.z - q.z).forEach((p) => heap((x, y, i) => { if (y < p.y + p.q * 0.35 || dither(x, y, 0.5)) r.set(x, y, dust[i], 215); }, p.x, p.y, p.q * 0.92, p.k, 3, 2.1 + p.z * 0.3, 0.8));
  pieces.filter((p) => p.front).forEach(drawPiece);
  return r;
}

// ---------------------------------------------------------------------------
// Arcoíris
// ---------------------------------------------------------------------------

/** Media vuelta de colores que cruza toda la pantalla y se deshace hacia los pies. */
export function rainbow() {
  const w = 480;
  const h = 176;
  const r = new Raster(w, h);
  const bands = ['#ff6b6b', '#ff9f4a', '#ffe066', '#7ddc7a', '#57c4e5', '#5b7fe0', '#a07be0'].map(hex);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (1 - Math.hypot((x + 0.5 - w / 2) / (w / 2 + 14), (y - h) / (h - 4))) * 62;
      if (k < 0 || k >= 7) continue;
      const i = Math.floor(k);
      const c = k - i > 0.72 && (x + y) & 1 ? bands[Math.min(6, i + 1)] : bands[i];
      const foot = Math.ceil(Math.min(1, (h - y) / 130) * 8) / 8; // se apaga por escalones lisos, sin trama
      r.set(x, y, c, 215 * foot * (k < 0.7 || k > 6.3 ? 0.5 : 1));
    }
  }
  return r;
}

/** Restos de un naufragio en la arena, con su sombra. */
export function beachWreck(v = 0) {
  const pc = new PixelCanvas(40, 40, 20, 8, 4);
  drawScenery(pc, pc, 20, 32, 'wreck', 31 + v, v, { snow: 0, cover: 1, tint: 0 });
  const r = new Raster(pc.pw, pc.ph, 4, 80, 122);
  r.data.set(pc.data);
  return r;
}
