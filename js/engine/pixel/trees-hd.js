/**
 * ÁRBOLES SUELTOS EN ALTA DENSIDAD (S ≥ 2)
 * Copas en racimos con volumen, contorno teñido y varias formas por especie. Se dibujan en píxeles
 * reales sobre plantillas (diorama-kit.js). Las medidas están pensadas para S = 4.
 */

import { hex, mix, shade, hash01 } from './pixel-canvas.js';
import { toneRamp, toneAt } from './hi-bit.js';
import { stencil, createDiorama } from './diorama-kit.js';

const SNOW = hex('#eef4fb');
const TRUNK = hex('#7a4f2c');
const AUTUMN = ['#d9b73a', '#d27a2a', '#b04a34'].map(hex);

function season(leaf, look, seed) {
  const own = hash01(seed, 1, 7); // cada árbol cambia a su ritmo
  const t = Math.max(0, Math.min(0.999, (look.tint || 0) * 1.35 - own * 0.35)) * 3;
  const stops = [leaf, ...AUTUMN];
  const i = Math.floor(t);
  return {
    leaf: mix(stops[i], stops[i + 1], t - i),
    keep: Math.max(0, Math.min(1, (look.cover === undefined ? 1 : look.cover) * 1.25 - own * 0.25)),
  };
}

/** Racimo de hojas: óvalo con volumen y hojitas en el borde. */
function clump(g, cx, cy, rx, ry, color, seed, light = 0) {
  const t = toneRamp(color);
  g.oval(cx, cy, rx, ry, t[Math.max(1, Math.min(3, 2 + light))]);
  for (let k = 0; k < rx * ry * 0.6; k++) {
    const a = hash01(seed, k, 11) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed, k, 12));
    const px = Math.round(cx + Math.cos(a) * d * (rx + 1));
    const py = Math.round(cy + Math.sin(a) * d * (ry + 1));
    const up = -(Math.cos(a) * 0.5 + Math.sin(a) * 0.85) * d;
    const tone = t[Math.max(0, Math.min(4, 2 + light + (up > 0.4 ? 2 : up > 0 ? 1 : up > -0.45 ? 0 : -1)))];
    g.rect(px, py, 2, 1, tone);
    g.set(px + 1, py + 1, tone);
  }
}

function snowOn(g, amount, seed) {
  if (!(amount > 0.05)) return;
  for (let x = 0; x < g.w; x++) {
    for (let y = 1; y < g.h; y++) {
      if (!g.cells[y * g.w + x] || g.cells[(y - 1) * g.w + x]) continue;
      if (hash01(x >> 1, y >> 1, seed + 5) < amount) { g.set(x, y, SNOW); g.set(x, y + 1, SNOW); }
    }
  }
}

const W = 56;
const H = 96;
const BASE = H - 3;

const trunkOf = (g, h, w = 6, color = TRUNK) => {
  g.block((W >> 1) - (w >> 1), BASE - h, w, h, color);
  g.rect((W >> 1) - (w >> 1) - 2, BASE - 2, w + 4, 2, shade(color, 0.8)); // raíces
};

/** Ramaje desnudo: cada rama se abre en otras dos más finas. */
function branches(g, x, y, angle, len, depth, color, seed) {
  if (depth <= 0 || len < 4) return;
  const x1 = Math.round(x + Math.cos(angle) * len);
  const y1 = Math.round(y - Math.sin(angle) * len);
  g.line(x, y, x1, y1, color, depth > 2 ? 2 : 1);
  for (const side of [-1, 1]) {
    const turn = 0.35 + hash01(seed, depth, side + 2) * 0.35;
    branches(g, x1, y1, angle + side * turn, len * 0.72, depth - 1, color, seed * 3 + side + 2);
  }
}

/** Frondoso: copa ancha, alta o en flor. */
function broad(g, look, seed, form) {
  const leaf = [hex('#3f9e55'), hex('#5cab45'), hex('#2f8a62')][seed % 3];
  const s = season(form === 'blossom' ? hex('#e79ac0') : leaf, look, seed);
  trunkOf(g, 34, 6);
  g.line(27, BASE - 26, 19, BASE - 40, TRUNK, 2);
  g.line(29, BASE - 30, 37, BASE - 43, TRUNK, 2);
  if (s.keep < 0.7) branches(g, 27, BASE - 33, Math.PI / 2, 17, 4, TRUNK, seed);
  const tall = form === 'tall';
  const cy = BASE - (tall ? 56 : 48);
  const parts = tall
    ? [[28, 14, 11, 12, -1], [28, 2, 14, 13, 0], [27, -12, 12, 11, 0], [28, -24, 8, 9, 1]]
    : [[28, 6, 17, 13, -1], [15, 2, 11, 10, -1], [41, 3, 11, 10, -1], [28, -8, 15, 12, 0], [17, -6, 10, 9, 0], [39, -7, 10, 9, 0], [25, -17, 9, 8, 1]];
  parts.forEach(([x, dy, rx, ry, l], n) => {
    if (hash01(seed, n, 13) >= s.keep) return; // ramas desnudas
    const wobble = Math.round(hash01(seed, n, 14) * 3) - 1;
    clump(g, x + wobble, cy + dy, rx, ry, s.leaf, seed + n * 17, l);
  });
}

/** Pino o abeto: pisos con faldón irregular; `slim` lo vuelve ciprés. */
function pine(g, look, seed, h, halfMax, slim = false) {
  const leaf = [hex('#2f6b45'), hex('#2b5f52'), hex('#3d7440')][seed % 3];
  const t = toneRamp(leaf);
  const cx = W >> 1;
  trunkOf(g, 16, 4, shade(TRUNK, 0.8));
  const tiers = slim ? 1 : 4;
  const top = BASE - h;
  const step = (h - 12) / tiers;
  for (let i = tiers - 1; i >= 0; i--) {
    const y0 = Math.round(top + i * step * 0.85);
    const y1 = Math.round(top + i * step * 0.85 + step * (slim ? 1 : 1.45));
    const half = slim ? halfMax : halfMax * (0.45 + (0.55 * (i + 1)) / tiers);
    for (let y = y0; y <= y1; y++) {
      const k = (y - y0) / (y1 - y0);
      const wide = slim ? half * Math.sin(Math.PI * (0.08 + k * 0.85)) : half * k + 1;
      for (let x = Math.ceil(cx - wide); x <= Math.floor(cx + wide); x++) {
        const n = (x - cx) / (wide || 1);
        const v = 2 - n * 1.3 - (k > 0.8 ? 1 : 0) + (hash01(x >> 1, y >> 1, seed + i) < 0.18 ? 1 : 0);
        g.set(x, y, toneAt(t, v, x, y));
      }
      if (y === y1 && !slim) for (let x = Math.ceil(cx - wide); x <= cx + wide; x += 3) g.rect(x, y + 1, 2, 1 + (x & 1), t[1]);
    }
  }
}

/** Abedul: tronco blanco con marcas y copa ligera. */
function birch(g, look, seed) {
  const s = season(hex('#86c25a'), look, seed);
  const bark = hex('#eef1f5');
  trunkOf(g, 50, 4, bark);
  for (let y = BASE - 46; y < BASE - 4; y += 6) g.rect(26 + ((y >> 1) & 1) * 2, y, 2, 1, hex('#3a4252'));
  g.line(28, BASE - 34, 36, BASE - 46, bark, 1);
  if (s.keep < 0.7) branches(g, 27, BASE - 49, Math.PI / 2, 13, 4, hex('#b9c0cc'), seed);
  [[28, 62, 11, 10], [19, 52, 9, 8], [37, 50, 9, 8], [28, 46, 8, 7], [30, 74, 8, 8]].forEach(([x, up, rx, ry], n) => {
    if (hash01(seed, n, 15) >= s.keep) return;
    clump(g, x, BASE - up, rx, ry, s.leaf, seed + n * 23, n === 4 ? 1 : 0);
  });
}

function bush(g, look, seed, x, y, r) {
  const s = season(hex('#4f9a45'), look, seed);
  clump(g, x, y - r + 2, r + 2, r - 1, s.leaf, seed + 3, -1);
  clump(g, x - 3, y - r - 1, r - 1, r - 2, s.leaf, seed + 4, 0);
  if (look.cover > 0.7 && seed % 2) for (let k = 0; k < 7; k++) g.rect(x - r + Math.floor(hash01(seed, k, 21) * r * 2), y - r - 3 + Math.floor(hash01(seed, k, 22) * r), 2, 2, hex(k % 2 ? '#f9a8d4' : '#fde047'));
}

/**
 * Dibuja el árbol suelto `kind` (0–5) con los pies en el punto lógico (x, y).
 * La semilla elige forma y tono, así que cada especie tiene varias caras.
 */
export function drawWildTree(ground, body, x, y, kind, seed, look, scale = 1) {
  const dio = createDiorama(ground, body);
  const S = body.S;
  const g = stencil(W, H);
  const v = Math.floor(seed / 977) % 3;
  if (kind === 0) broad(g, look, seed, ['round', 'tall', 'blossom'][v]);
  else if (kind === 1) pine(g, look, seed, v === 2 ? 74 : 84 - v * 10, v === 2 ? 9 : 19 - v * 2, v === 2);
  else if (kind === 2) birch(g, look, seed);
  else if (kind === 3) {
    // matorral: solo, en pareja o al pie de una piedra
    if (v === 1) {
      const rock = hex('#8d96a6');
      g.oval(17, BASE - 5, 9, 6, rock);
      g.oval(22, BASE - 3, 6, 4, shade(rock, 0.85));
    } else if (v === 2) bush(g, look, seed + 5, 18, BASE - 2, 7);
    bush(g, look, seed, 34 - (v === 0 ? 6 : 0), BASE, 10 + v);
  } else if (kind === 4) {
    pine(g, look, seed, 70 - v * 4, 17);
  } else {
    broad(g, look, seed, 'tall');
    bush(g, look, seed + 1, 41, BASE, 7);
  }
  snowOn(g, look.snow, seed);

  // sombra translúcida sobre el césped del mapa
  const rx = (kind === 3 ? 20 : 24) * (S / 4) * scale;
  for (let j = -rx / 2; j <= rx / 2; j++) {
    for (let i = -rx; i <= rx; i++) {
      if ((i / rx) ** 2 + (j / (rx / 2)) ** 2 > 1) continue;
      const px = Math.round(x * S + i + rx * 0.3);
      const py = Math.round(y * S + j);
      const under = ground.getPhys(px, py);
      // sobre el pavimento o el césped de la parcela se oscurece lo que hay; fuera, sombra translúcida
      // (donde ya cae la sombra de otro árbol no se suma)
      if (under[3] && under[3] < 255) continue;
      ground.setPhys(px, py, under[3] ? mix(under, [27, 32, 56, 255], 0.24) : [27, 32, 56, 62]);
    }
  }
  dio.stamp(g, x, y, false, (S / 4) * scale);
  if (kind === 4) {
    const second = stencil(W, H);
    pine(second, look, seed + 1, 52, 13);
    snowOn(second, look.snow, seed + 1);
    dio.stamp(second, x + 8, y + 3, false, S / 4);
  }
}
