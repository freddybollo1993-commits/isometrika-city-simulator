/**
 * ACABADO MÁXIMO (S ≥ 8: 256×128 píxeles por casilla)
 * Último paso de cada dibujo cuando se mira de muy cerca. No cambia el diseño: con el punto 3D que el lienzo
 * apuntó para cada píxel, le da materia.
 *   - las piezas dibujadas a pincel (gente, objetos, copas) pierden el escalón de píxel gordo;
 *   - aristas que recogen luz, juntas con relieve y sombra de contacto donde un volumen toca a otro;
 *   - veta en la madera, poros y manchas en los muros, musgo en los tejados, visillos tras los cristales;
 *   - hojas sueltas en las copas; briznas, grietas, grava y hojarasca en el suelo.
 * Los tonos van en escalones limpios y las marcas tienen forma (trazo, hoja, guijarro): nada de ruido suelto.
 */

import { hash01 } from './pixel-canvas.js';

export const FINE = 8; // densidad desde la que actúa
const MADE = 20; // pieza que ya trae su volumen: no se retoca

const COOL = [43, 37, 102];
const WARM = [255, 236, 190];
const LEFT = 1;
const RIGHT = 2;
const TOP = 3;
const SLOPE = 4;

/** Ruido suave en [0, 1): manchas grandes. */
function soft(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let f = x - i;
  let g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  const a = hash01(i, j, seed);
  const b = hash01(i, j + 1, seed);
  return (a + (hash01(i + 1, j, seed) - a) * f) * (1 - g) + (b + (hash01(i + 1, j + 1, seed) - b) * f) * g;
}

/** Mezcla el píxel `i` (índice de byte) con `c` en proporción k. */
function put(d, i, c, k) {
  d[i] += (c[0] - d[i]) * k;
  d[i + 1] += (c[1] - d[i + 1]) * k;
  d[i + 2] += (c[2] - d[i + 2]) * k;
}

const isGreen = (r, g, b) => g > r + 10 && g > b + 6 && g > 44;
const isWood = (r, g, b) => r > g + 16 && g > b + 8 && r < 190 && r - b > 34;

// ---------------------------------------------------------------------------
// Piezas a pincel: contornos sin escalones
// ---------------------------------------------------------------------------

/** Redondea las esquinas de los bloques de b×b píxeles (regla de Scale2x), de bloque gordo a fino. */
function smoothBlocks(body, kinds) {
  const { data, pw, ph, geo, tick, dep } = body;
  const px = new Uint32Array(data.buffer, data.byteOffset, pw * ph);
  for (const b of [8, 4, 2]) {
    const half = b >> 1;
    const old = px.slice();
    const oldKind = kinds.slice();
    const cols = Math.floor(pw / b);
    const rows = Math.floor(ph / b);
    // cada bloque: su color si es liso y a pincel; 1 si es fondo (cara plana, vacío o bloque con dibujo dentro)
    const key = new Uint32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const at = y * b * pw + x * b;
        const c = old[at];
        let flat = !oldKind[at] && c >>> 24 === 255;
        for (let j = 0; flat && j < b; j++) for (let i = 0; i < b; i++) if (old[at + j * pw + i] !== c || oldKind[at + j * pw + i]) { flat = false; break; }
        key[y * cols + x] = flat ? c : 1;
      }
    }
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const n = y * cols + x;
        const up = key[n - cols];
        const dn = key[n + cols];
        const lf = key[n - 1];
        const rt = key[n + 1];
        if (up === dn || lf === rt) continue;
        const me = key[n];
        for (let q = 0; q < 4; q++) {
          const top = q < 2;
          const left = !(q & 1);
          const v = top ? up : dn;
          const h = left ? lf : rt;
          if (v !== h || v === me) continue;
          if (me === 1 && v === 1) continue;
          // el fondo que entra se copia del bloque vecino
          const from = left ? -b : b;
          for (let j = 0; j < half; j++) {
            for (let i = 0; i < half; i++) {
              const to = (y * b + (top ? 0 : half) + j) * pw + x * b + (left ? 0 : half) + i;
              const src = to + from;
              if (me === 1 && oldKind[to] && tick && dep && dep[src] < dep[to]) continue;
              px[to] = old[src];
              kinds[to] = oldKind[src];
              if (geo) for (let k = 0; k < 4; k++) geo[to * 4 + k] = geo[src * 4 + k];
              if (tick) { tick[to] = tick[src]; dep[to] = dep[src]; }
            }
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Hojas
// ---------------------------------------------------------------------------

/** Objetos pintados a pincel: canto con luz a la izquierda y arriba, sombra al otro lado; los postes, redondos. */
function solids(body, kinds) {
  const { data, pw, ph } = body;
  const px = new Uint32Array(data.slice().buffer);
  const free = (n) => !kinds[n] && px[n] >>> 24 === 255;
  // vecino de tono parecido: la pieza ya trae su degradado
  const kin = (n, c) => px[n] !== c && !kinds[n] && px[n] >>> 24 === 255
    && Math.abs((px[n] & 255) - (c & 255)) + Math.abs(((px[n] >> 8) & 255) - ((c >> 8) & 255)) + Math.abs(((px[n] >> 16) & 255) - ((c >> 16) & 255)) < 74;
  for (let y = 1; y < ph - 1; y++) {
    for (let x = 0; x < pw;) {
      const a = y * pw + x;
      const c = px[a];
      if (!free(a)) { x++; continue; }
      const x0 = x;
      while (x < pw && px[y * pw + x] === c && !kinds[y * pw + x]) x++;
      const w = x - x0;
      if (kin(a - 1, c) || kin(a + w, c)) continue;
      const g = data[a * 4 + 1];
      const leafy = isGreen(c & 255, (c >> 8) & 255, (c >> 16) & 255);
      for (let q = 0; q < w; q++) {
        const n = a + q;
        const i = n * 4;
        if (w >= 5 && w <= 20 && !leafy) {
          const t = q / (w - 1);
          if (t < 0.22) put(data, i, WARM, 0.26);
          else if (t > 0.88) put(data, i, COOL, 0.3);
          else if (t > 0.66) put(data, i, COOL, 0.15);
        } else if (w > 20) {
          if (q < 2) put(data, i, WARM, 0.3);
          else if (q > w - 3) put(data, i, COOL, 0.26);
        }
        if (w < 4 || (leafy && g > 60 && w < 12)) continue;
        if (kin(n - pw, c) || kin(n + pw, c)) continue;
        if (px[n - pw] !== c && px[n + pw] === c) put(data, i, WARM, 0.3);
        else if (px[n + pw] !== c && px[n - pw] === c) put(data, i, COOL, 0.24);
      }
    }
  }
}

/** Copas y setos: cada mancha verde grande se cubre de hojas con su luz, que asoman por el borde. */
function leafUp(body, kinds, seed) {
  const { data, pw, ph, tick, dep, geo } = body;
  const src = data.slice();
  const mark = new Uint8Array(pw * ph); // 1 candidato, 2 copa
  for (let n = 0; n < mark.length; n++) if (!kinds[n] && src[n * 4 + 3] === 255 && isGreen(src[n * 4], src[n * 4 + 1], src[n * 4 + 2])) mark[n] = 1;
  const queue = new Int32Array(pw * ph);
  for (let n = 0; n < mark.length; n++) {
    if (mark[n] !== 1) continue;
    let head = 0;
    let tail = 0;
    let x0 = pw;
    let x1 = 0;
    queue[tail++] = n;
    mark[n] = 3;
    while (head < tail) {
      const m = queue[head++];
      const x = m % pw;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (x > 0 && mark[m - 1] === 1) { mark[m - 1] = 3; queue[tail++] = m - 1; }
      if (x < pw - 1 && mark[m + 1] === 1) { mark[m + 1] = 3; queue[tail++] = m + 1; }
      if (m >= pw && mark[m - pw] === 1) { mark[m - pw] = 3; queue[tail++] = m - pw; }
      if (m + pw < mark.length && mark[m + pw] === 1) { mark[m + pw] = 3; queue[tail++] = m + pw; }
    }
    const big = tail > 420 && x1 - x0 > 24; // una camisa verde no es una copa
    for (let q = 0; q < tail; q++) mark[queue[q]] = big ? 2 : 4;
  }
  const CW = 4;
  const CH = 3;
  for (let j = 1; j * CH < ph - 4; j++) {
    for (let i = 1; i * CW < pw - 5; i++) {
      const h = hash01(i, j, seed + 211);
      const cx = i * CW + Math.floor(h * 4);
      const cy = j * CH + Math.floor(hash01(i, j, seed + 212) * 3);
      const n = cy * pw + cx;
      if (mark[n] !== 2) continue;
      const o = n * 4;
      const t = hash01(i, j, seed + 213);
      // hoja: 5×3 inclinada a un lado u otro, con nervio claro y punta oscura
      const lean = t < 0.5 ? 1 : -1;
      const tone = hash01(i >> 1, j >> 1, seed + 214);
      const hollow = soft(cx / 11, cy / 8, seed + 215); // huecos entre racimos
      const k = hollow > 0.68 ? -0.36 : tone < 0.24 ? -0.24 : tone > 0.72 ? 0.2 : 0;
      for (let dx = -2; dx <= 2; dx++) {
        const mid = Math.round((-dx * lean) / 2);
        const thick = Math.abs(dx) === 2 ? 0 : 1;
        for (let dy = 0; dy <= thick; dy++) {
          const x = cx + dx;
          const y = cy + mid + dy;
          if (x < 0 || y < 0 || x >= pw || y >= ph) continue;
          const m = y * pw + x;
          if (mark[m] !== 2 && (mark[m] === 4 || (kinds[m] && dep && dep[m] > dep[n]))) continue;
          const q = m * 4;
          data[q] = src[o];
          data[q + 1] = src[o + 1];
          data[q + 2] = src[o + 2];
          data[q + 3] = 255;
          if (k < 0) put(data, q, COOL, -k + (dy ? 0.1 : 0));
          else if (dy === 0) put(data, q, WARM, k + 0.1);
          else put(data, q, COOL, 0.13);
          kinds[m] = 0;
          if (geo) geo[q + 3] = 0;
          if (tick && mark[m] !== 2) { tick[m] = tick[n]; dep[m] = dep[n]; }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Volumen: aristas, juntas y sombra de contacto
// ---------------------------------------------------------------------------

/** Lo que cambia la profundidad (u + v) al moverse un píxel en pantalla sobre cada tipo de cara. */
const stepX = (k, S) => (k === LEFT ? 1 : k === RIGHT ? -1 : 0) / (16 * S);
const stepY = (k, S) => (k === TOP || k === SLOPE ? 1 : 0) / (8 * S);

const NEAR = [[0, 4], [0, 9], [0, 17], [-5, 2], [5, 2], [-11, 5], [11, 5], [-7, -3], [7, -3]];

function volume(body, kinds, depth, night) {
  const { data, pw, ph, S } = body;
  const src = data.slice();
  const lum = (i) => src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11;
  const cool = night ? 0.7 : 1;
  for (let y = 2; y < ph - 2; y++) {
    for (let x = 2; x < pw - 2; x++) {
      const n = y * pw + x;
      const k = kinds[n] % 10;
      if (!k) continue;
      const i = n * 4;
      const d = depth[n];
      const sx = stepX(k, S);
      const sy = stepY(k, S);
      // sombra de contacto: algo más cercano tapa el cielo alrededor
      let shut = 0;
      for (let q = 0; q < NEAR.length; q++) {
        const X = x + NEAR[q][0];
        const Y = y + NEAR[q][1];
        if (X < 0 || Y < 0 || X >= pw || Y >= ph) continue;
        const m = Y * pw + X;
        if (!kinds[m]) continue;
        const over = depth[m] - d - NEAR[q][0] * sx - NEAR[q][1] * sy;
        if (over > 0.025 && over < 0.7) shut++;
      }
      if (k === SLOPE) shut = 0;
      if (shut > 1) put(data, i, COOL, (shut > 5 ? 0.3 : shut > 3 ? 0.2 : 0.1) * cool);
      // aristas: dónde se acaba la cara
      const up = n - pw;
      const open = src[up * 4 + 3] === 0 || (kinds[up] && d - sy - depth[up] > 0.045);
      const bend = kinds[n + 1] % 10 !== k && kinds[n + 1] && Math.abs(depth[n + 1] - d) < 0.05 && k === LEFT;
      if (open || bend) { put(data, i, WARM, night ? 0.16 : k === RIGHT ? 0.24 : 0.42); continue; }
      const low = n + pw;
      if (src[low * 4 + 3] === 0 || (kinds[low] && depth[low] - d - sy > 0.045)) { put(data, i, COOL, 0.26); continue; }
      // juntas: el borde de cada pieza coge luz arriba y la pierde abajo
      if (kinds[up] % 10 !== k || kinds[low] % 10 !== k) continue;
      const L = lum(i);
      const above = L - lum(up * 4);
      const below = L - lum(low * 4);
      if (above > 9 && above < 110) put(data, i, WARM, night ? 0.1 : 0.27);
      else if (below > 9 && below < 110) put(data, i, COOL, 0.16);
    }
  }
}

// ---------------------------------------------------------------------------
// Materia de muros, tejados y azoteas
// ---------------------------------------------------------------------------

const MOSS = [86, 120, 62];

/** ¿Está en medio de una superficie lisa? */
const plain = (d, i, pw) => Math.abs(d[i] - d[i + 20]) + Math.abs(d[i] - d[i - 20]) + Math.abs(d[i] - d[i + pw * 20]) + Math.abs(d[i] - d[i - pw * 20]) < 14;

/** Motas sueltas de un píxel en muros y cubiertas: se funden con lo que tienen alrededor. */
function calm(body, kinds) {
  const { data, pw, ph } = body;
  const src = data.slice();
  const L = (i) => src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11;
  const ring = [-4, 4, -pw * 4, pw * 4, -8, 8, -pw * 8, pw * 8];
  for (let y = 2; y < ph - 2; y++) {
    for (let x = 2; x < pw - 2; x++) {
      const n = y * pw + x;
      if (!kinds[n] || kinds[n] > 10) continue;
      const i = n * 4;
      const me = L(i);
      let over = 0;
      let under = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let m = 0;
      for (const q of ring) {
        const d = me - L(i + q);
        if (d > 3) over++; else if (d < -3) under++; else continue;
        r += src[i + q]; g += src[i + q + 1]; b += src[i + q + 2]; m++;
      }
      if (over >= 5 || under >= 5) put(data, i, [r / m, g / m, b / m], 0.62);
    }
  }
}

function matter(body, kinds, panes, seed, night) {
  const { data, geo, pw, ph, S } = body;
  const src = data.slice();
  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const n = y * pw + x;
      const big = kinds[n];
      const k = big % 10;
      if (!k || (panes && panes[n])) continue;
      const i = n * 4;
      const [r, g, b] = [src[i], src[i + 1], src[i + 2]];
      const u = geo[i];
      const v = geo[i + 1];
      const z = geo[i + 2];
      if (k === LEFT || k === RIGHT) {
        const a = (k === LEFT ? u : v) * 16 * S; // píxeles a lo largo del muro
        const h = z * S;
        if (isWood(r, g, b)) {
          // veta: hilos largos que se abren alrededor de algún nudo
          const wave = soft(a / 60, h / 9, seed + 231) * 9;
          const line = Math.floor(h / 2 + wave);
          const t = hash01(line, Math.floor(a / 26 + hash01(line, 3, seed) * 9), seed + 232);
          if (t < 0.2) put(data, i, COOL, 0.1);
          else if (t > 0.88) put(data, i, WARM, 0.08);
          continue;
        }
        if (big > 10) continue;
        // muro: desconchones cortos en horizontal y manchas grandes que bajan
        const row = Math.floor(h / 2);
        const cell = Math.floor(a / 7 + hash01(row, 1, seed + 233) * 7);
        const t = hash01(cell, row, seed + 234);
        if (Math.min(r, g, b) < 205 && plain(src, i, pw)) {
          if (t < 0.03) put(data, i, COOL, 0.1);
          else if (t > 0.978) put(data, i, WARM, 0.13);
        }
        const stain = soft(a / 34, h / 120, seed + 235) * 0.7 + soft(a / 9, h / 60, seed + 236) * 0.3;
        if (stain > 0.69) put(data, i, COOL, stain > 0.77 ? 0.1 : 0.055);
        else if (stain < 0.27 && !night) put(data, i, WARM, 0.07);
      } else if (k === SLOPE) {
        // tejado: piezas quemadas por el sol, otras húmedas y musgo en corros
        const t = soft(u * 9, v * 9, seed + 237);
        if (t < 0.2) put(data, i, COOL, 0.07);
        if (t > 0.8 && r > b + 20 && r < 206 && hash01(x >> 1, y >> 1, seed + 239) < (t - 0.76) * 5) put(data, i, MOSS, 0.55);
      } else if (big < 10 && isGreen(r, g, b)) {
        // cubierta ajardinada: briznas cortas
        const t = hash01(x, (y + Math.floor(hash01(x, 3, seed + 242) * 4)) >> 2, seed + 243);
        if (t < 0.24) put(data, i, COOL, 0.2);
        else if (t > 0.8) put(data, i, WARM, 0.2);
      } else if (big < 10 && z > 3 && Math.abs(r - g) < 26 && Math.abs(g - b) < 34) {
        // azotea: cercos de agua seca y gravilla
        const pool = soft(u * 2.3, v * 2.3, seed + 240);
        const edge = Math.abs(pool - 0.66);
        if (edge < 0.012) put(data, i, COOL, 0.14);
        else if (pool > 0.66) put(data, i, COOL, 0.06);
        const t = hash01(x >> 1, y, seed + 241);
        if (t < 0.012) put(data, i, COOL, 0.14);
        else if (t > 0.992) put(data, i, WARM, 0.18);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Detrás de los cristales
// ---------------------------------------------------------------------------

const CLOTH = [[240, 232, 214], [214, 120, 96], [120, 158, 178], [226, 190, 108], [158, 178, 130], [206, 168, 188]];

/** Cada ventana enseña algo: visillos, estor a media altura, una planta o una lámpara. */
function windows(body, kinds, panes, seed, night) {
  const { data, geo, pw, ph, S } = body;
  const seen = new Uint8Array(pw * ph);
  const stack = [];
  let id = 0;
  for (let s = 0; s < seen.length; s++) {
    if (!panes[s] || seen[s]) continue;
    const k = kinds[s] % 10;
    const axis = k === LEFT ? 0 : 1;
    let a0 = Infinity;
    let a1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    const list = [];
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const n = stack.pop();
      list.push(n);
      const a = geo[n * 4 + axis] * 16;
      const z = geo[n * 4 + 2];
      if (a < a0) a0 = a;
      if (a > a1) a1 = a;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
      for (const m of [n - 1, n + 1, n - pw, n + pw]) if (m >= 0 && m < seen.length && panes[m] && !seen[m] && kinds[m] % 10 === k) { seen[m] = 1; stack.push(m); }
    }
    const W = a1 - a0;
    const H = z1 - z0;
    id++;
    if (W < 1.2 || H < 2.2 || W > 60) continue;
    // las tiras largas de oficina van por tramos
    const bays = W > 9 ? Math.max(1, Math.round(W / 6)) : 1;
    for (const n of list) {
      const i = n * 4;
      const t = ((geo[i + axis] * 16 - a0) / (W + 0.001)) * bays;
      const bay = Math.floor(t);
      const f = t - bay;
      const q = (geo[i + 2] - z0) / H; // 0 abajo, 1 arriba
      const pick = hash01(id, bay, seed + 251);
      const cloth = CLOTH[Math.floor(hash01(id, 7, seed + 252) * CLOTH.length)];
      const dim = k === RIGHT ? 0.82 : 1;
      const cover = (c, a, f2 = 1) => put(data, i, [c[0] * f2 * dim, c[1] * f2 * dim, c[2] * f2 * dim], a);
      if (pick < 0.3) {
        // cortinas recogidas a los lados, con pliegues
        const side = Math.min(f, 1 - f);
        const open = 0.17 + 0.1 * (q > 0.5 ? q - 0.5 : 0.5 - q);
        if (side < open) cover(cloth, night ? 0.5 : 0.62, Math.floor(side * W * S * 0.3) % 2 ? 0.84 : 1);
      } else if (pick < 0.46) {
        const fall = 0.35 + hash01(id, bay, seed + 253) * 0.35; // estor
        if (q > 1 - fall) cover([236, 228, 208], night ? 0.4 : 0.62, Math.floor((geo[i + 2] - z0) * S) % 6 === 0 ? 0.8 : 1);
        else if (q > 1 - fall - 0.5 / H) cover([120, 110, 104], 0.5);
      } else if (pick < 0.58 && H > 3) {
        // planta en el alféizar
        const x = (f - 0.5) * (W / bays);
        const y = q * H;
        if (y < 0.9 && Math.abs(x) < 0.55) cover([176, 92, 58], 0.8);
        else if (y < 2.4 && Math.abs(x) < 0.95 - Math.abs(y - 1.6) * 0.5 && hash01(Math.floor(x * 3), Math.floor(y * 3), id) < 0.75) cover([62, 122, 66], 0.75, hash01(Math.floor(x * 3), Math.floor(y * 3), 5) < 0.5 ? 1.2 : 0.9);
      } else if (pick < 0.68 && H > 3) {
        // lámpara encendida al fondo
        const x = (f - 0.5) * (W / bays);
        const y = q * H;
        const shadeW = 0.45 + (H * 0.62 - y) * 0.35;
        if (y > H * 0.42 && y < H * 0.62 && Math.abs(x) < shadeW) cover([255, 226, 150], 0.7);
        else if (y <= H * 0.42 && Math.abs(x) < 0.14) cover([70, 62, 74], 0.6);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Suelo
// ---------------------------------------------------------------------------

const GRASS = 1;
const ASPHALT = 2;
const PAVED = 3;
const DIRT = 4;

const classify = (r, g, b) => {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  if (hi > 236 && lo > 220) return 0; // nieve y pintura
  if (g >= r + 5 && g > b + 8) return GRASS;
  if (hi - lo < 34) return hi < 128 ? ASPHALT : lo > 118 ? PAVED : 0;
  if (r > g + 10 && g > b + 8 && r < 215) return DIRT;
  return 0;
};

/**
 * Da materia a un suelo ya pintado. (wx, wy) es la posición en píxeles del mundo de su esquina, para que
 * las briznas de una parcela sigan en la de al lado.
 * @param {boolean} wild  trozo de campo: la hierba crece más alta
 */
export function fineGround(data, w, h, wx, wy, wild = false) {
  const src = data.slice();
  const kind = new Uint8Array(w * h);
  for (let n = 0; n < kind.length; n++) if (src[n * 4 + 3] === 255) kind[n] = classify(src[n * 4], src[n * 4 + 1], src[n * 4 + 2]);
  const lum = (i) => src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11;
  // motas claras u oscuras del dibujo base dentro del asfalto: también son asfalto
  for (let n = w * 3 + 3; n < kind.length - w * 3 - 3; n++) {
    if (kind[n] !== ASPHALT && src[n * 4 + 3] === 255 && kind[n - 3] === ASPHALT && kind[n + 3] === ASPHALT && kind[n - w * 3] === ASPHALT && kind[n + w * 3] === ASPHALT) kind[n] = ASPHALT;
  }

  // asfalto, aceras y tierra
  for (let y = 1; y < h - 1; y++) {
    const Y = y + wy;
    for (let x = 1; x < w - 1; x++) {
      const n = y * w + x;
      const k = kind[n];
      if (k < 2) continue;
      const X = x + wx;
      const i = n * 4;
      const up = kind[n - w] === k ? lum(i) - lum(i - w * 4) : 0;
      const dn = kind[n + w] === k ? lum(i) - lum(i + w * 4) : 0;
      if (up > 9 && up < 90) put(data, i, WARM, 0.24);
      else if (dn > 9 && dn < 90) put(data, i, COOL, 0.13);
      const u = (X / 2 + Y) / 64;
      const v = (Y - X / 2) / 64;
      if (k === ASPHALT) {
        // el grano del dibujo base se queda en un susurro; manda el árido agrupado en manchas
        let m = -1;
        for (const q of [i - 12, i + 12, i - w * 12, i + w * 12]) if (q > 0 && q < src.length && kind[q >> 2] === k && (m < 0 || lum(q) < lum(m))) m = q;
        if (m > 0 && lum(i) - lum(m) > 5) put(data, i, [src[m], src[m + 1], src[m + 2]], 0.7);
        const worn = soft(u * 0.9, v * 0.9, 262);
        const t = hash01(X >> 1, Y, 261);
        const grit = soft(u * 13, v * 13, 272);
        if (t < 0.04) put(data, i, COOL, 0.13);
        else if (grit > 0.62 && t > 0.82) put(data, i, [206, 208, 214], 0.11);
        if (worn > 0.74) put(data, i, COOL, 0.1);
        const crack = soft(u * 1.7 + soft(u * 6, v * 6, 263) * 0.3, v * 1.7, 264);
        if (Math.abs(crack - 0.5) < 0.0065 && soft(u * 0.8, v * 0.8, 265) > 0.52) put(data, i, COOL, 0.45);
      } else if (k === PAVED) {
        const worn = soft(u * 1.3, v * 1.3, 266);
        if (worn > 0.66) put(data, i, COOL, worn > 0.76 ? 0.1 : 0.05);
        const t = hash01(X >> 1, Y, 267);
        if (t < 0.014) put(data, i, COOL, 0.16);
        else if (t > 0.988) put(data, i, WARM, 0.3);
        const crack = soft(u * 2.6 + soft(u * 9, v * 9, 268) * 0.25, v * 2.6, 269);
        if (Math.abs(crack - 0.5) < 0.008 && soft(u * 1.1, v * 1.1, 270) > 0.68) put(data, i, COOL, 0.34);
      } else {
        const t = soft(u * 14, v * 14, 271);
        if (t > 0.72) put(data, i, WARM, 0.12);
        else if (t < 0.26) put(data, i, COOL, 0.12);
      }
    }
  }

  // guijarros, hojas caídas y hierba en las juntas
  const spot = (x, y, c, k) => {
    if (x < 0 || y < 0 || x >= w || y >= h || src[(y * w + x) * 4 + 3] < 255) return;
    put(data, (y * w + x) * 4, c, k);
  };
  const at = (X, Y) => { const x = X - wx; const y = Y - wy; return x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? -1 : y * w + x; };
  const G = 11;
  for (let J = Math.floor(wy / G); J * G < wy + h; J++) {
    for (let I = Math.floor(wx / G); I * G < wx + w; I++) {
      const t = hash01(I, J, 281);
      const n = at(I * G + Math.floor(hash01(I, J, 282) * G), J * G + Math.floor(hash01(I, J, 283) * G));
      if (n < 0) continue;
      const x = n % w;
      const y = (n - x) / w;
      if (kind[n] === DIRT && t < 0.5) {
        for (let q = 0; q < 3; q++) { spot(x + q, y, [226, 208, 176], 0.6); spot(x + q, y + 1, [150, 126, 100], 0.5); spot(x + q, y + 2, COOL, 0.4); }
      } else if (kind[n] === PAVED && t < 0.02) {
        const c = t < 0.008 ? [206, 122, 52] : t < 0.014 ? [190, 158, 62] : [122, 142, 70];
        spot(x, y, c, 0.9); spot(x + 1, y, c, 0.9); spot(x + 2, y, c, 0.9); spot(x + 1, y - 1, c, 0.9); spot(x + 1, y + 1, COOL, 0.3); spot(x + 2, y + 1, COOL, 0.3);
      }
    }
  }
  const CX = 3;
  const CY = 3;
  // hierba: briznas de atrás adelante, cada una con el tono del césped donde nace
  for (let J = Math.floor(wy / CY); J * CY < wy + h + 8; J++) {
    for (let I = Math.floor(wx / CX) - 1; I * CX < wx + w; I++) {
      const a = hash01(I, J, 291);
      const X = I * CX + Math.floor(a * CX);
      const Y = J * CY + Math.floor(hash01(I, J, 292) * CY);
      const n = at(X, Y);
      if (n < 0) continue;
      const weed = kind[n] === PAVED && lum(n * 4 - w * 4) - lum(n * 4) > 14 && hash01(I, J, 293) < 0.05;
      if (kind[n] !== GRASS && !weed) continue;
      const o = n * 4;
      const clump = soft(X / 34, Y / 17, 294);
      const t = hash01(I, J, 295);
      if (t > (clump > 0.55 ? 0.86 : 0.5)) continue; // calvas entre matas
      const tall = weed ? 4 : 2 + Math.floor(t * 4) + (clump > 0.62 ? 2 : 0) + (wild && clump > 0.7 ? 1 : 0);
      const lean = hash01(I, J, 296) < 0.5 ? -1 : 1;
      const x = n % w;
      const y = (n - x) / w;
      const c = weed ? [96, 138, 66] : [src[o], src[o + 1], src[o + 2]];
      const tone = hash01(I, J, 297);
      for (let q = 0; q < tall; q++) {
        const px = x + (q > tall * 0.55 ? lean : 0);
        const py = y - q;
        if (px < 0 || py < 0 || px >= w) break;
        const m = py * w + px;
        if (src[m * 4 + 3] < 255) break;
        if (kind[m] !== GRASS && q > 3) break;
        const e = m * 4;
        data[e] = c[0];
        data[e + 1] = c[1];
        data[e + 2] = c[2];
        const f = q / (tall - 1);
        if (f < 0.34) put(data, e, [24, 66, 62], 0.3);
        else if (f > 0.7) put(data, e, [240, 246, 170], tone > 0.6 ? 0.34 : 0.18);
        else if (tone < 0.3) put(data, e, [24, 76, 60], 0.13);
      }
    }
  }
}

// ---------------------------------------------------------------------------

/** Recuadro [x, y, ancho, alto] de lo pintado en una imagen RGBA (una vacía da 1×1). */
export function contentBox(data, w, h) {
  const px = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const rowHas = (y) => { for (let i = y * w; i < (y + 1) * w; i++) if (px[i] !== 0) return true; return false; };
  let y0 = 0;
  while (y0 < h && !rowHas(y0)) y0++;
  if (y0 === h) return [0, 0, 1, 1];
  let y1 = h - 1;
  while (!rowHas(y1)) y1--;
  let x0 = w;
  let x1 = 0;
  for (let y = y0; y <= y1; y++) {
    const r = y * w;
    for (let x = 0; x < x0; x++) if (px[r + x] !== 0) x0 = x;
    for (let x = w - 1; x > x1; x--) if (px[r + x] !== 0) x1 = x;
  }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * @param {object} out     lo que devuelve renderPixelJob antes de las personas vivas
 * @param {object} p       parámetros del dibujo
 * @param {object} saved   { geo, dep, panes } del volumen, apuntados antes del paso de luz
 */
export function refine(out, p, { geo, panes }) {
  const { body, ground, S } = out;
  if (S < FINE) return out;
  const seed = (p.seed || 0) % 9973;
  const night = !!p.night;
  const wx = Math.round(((p.gx || 0) - (p.gy || 0)) * 16 * S - out.ox * S);
  const wy = Math.round(((p.gx || 0) + (p.gy || 0)) * 8 * S - out.oy * S);
  fineGround(ground.data, ground.pw, ground.ph, wx, wy);
  if (geo) {
    const had = body.geo;
    body.geo = geo;
    const kinds = new Uint8Array(body.pw * body.ph);
    for (let n = 0; n < kinds.length; n++) if (body.data[n * 4 + 3]) kinds[n] = body.done && body.done[n] ? (body.done[n] === 2 ? 0 : MADE) : geo[n * 4 + 3];
    smoothBlocks(body, kinds);
    const depth = new Float32Array(kinds.length);
    for (let n = 0; n < depth.length; n++) depth[n] = kinds[n] === MADE ? NaN : kinds[n] ? geo[n * 4] + geo[n * 4 + 1] : 0;
    if (panes) windows(body, kinds, panes, seed, night);
    calm(body, kinds);
    matter(body, kinds, panes, seed, night);
    volume(body, kinds, depth, night);
    solids(body, kinds);
    leafUp(body, kinds, seed);
    contact(ground, body, kinds, depth);
    body.geo = had;
  }
  if (out.comp) {
    out.comp.data.fill(0);
    out.comp.draw(ground);
    out.comp.draw(body);
  }
  return out;
}

/** El pie de cada volumen oscurece el suelo que toca. */
function contact(ground, body, kinds, depth) {
  const { data, pw, ph, S, oy } = ground;
  for (let y = 0; y < ph - 1; y++) {
    const d = ((y + 0.5) / S - oy) / 8;
    for (let x = 12; x < pw - 12; x++) {
      const n = y * pw + x;
      if (data[n * 4 + 3] < 255 || body.data[n * 4 + 3]) continue;
      let shut = 0;
      for (let q = 0; q < NEAR.length; q++) {
        const Y = y + (q < 3 ? -NEAR[q][1] : NEAR[q][1]);
        if (Y < 0 || Y >= ph) continue;
        const m = Y * pw + x + NEAR[q][0];
        if (!kinds[m]) continue;
        const gap = Math.abs(depth[m] - d);
        if (gap < 0.16) shut++;
      }
      if (shut) put(data, n * 4, COOL, shut > 3 ? 0.3 : shut > 1 ? 0.2 : 0.1);
    }
  }
}
