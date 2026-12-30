/**
 * PIEZAS DE DIORAMA (solo en densidad Ultra)
 * Gente, género, bicicleta, árbol y farola dibujados píxel real a píxel real, con contorno oscuro y
 * sombra de apoyo. Cada figura se pinta en una plantilla propia y se estampa con sus pies en un punto.
 */

import { hex, shade, mix, hash01 } from './pixel-canvas.js';
import { toneRamp, toneAt } from './hi-bit.js';

const INK = hex('#1b2030');
const SKIN = ['#f1c7a5', '#e0ac85', '#c68a62', '#8d5a3b'];
const HAIR = ['#2b2118', '#5b3a24', '#a0703f', '#d8b36a'];

/** Plantilla de w×h píxeles reales. */
export function stencil(w, h) {
  const cells = new Array(w * h).fill(null);
  const set = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < w && y < h) cells[y * w + x] = c;
  };
  const rect = (x, y, rw, rh, c) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) set(x + i, y + j, c); };
  /** Bloque con brillo a la izquierda, sombra fría a la derecha y base oscurecida. */
  const block = (x, y, rw, rh, c) => {
    const t = toneRamp(c);
    rect(x, y, rw, rh, c);
    rect(x, y, 1, rh, t[3]);
    if (rw > 2) rect(x + rw - Math.max(1, rw >> 2), y, Math.max(1, rw >> 2), rh, t[1]);
    if (rw > 3 && rh > 3) {
      rect(x + 1, y, rw >> 1, 1, t[3]);
      rect(x + 1, y + rh - 1, rw - 1, 1, t[1]);
      set(x, y, t[4]);
      set(x + rw - 1, y + rh - 1, t[0]);
    }
  };
  /** Óvalo con volumen: luz arriba a la izquierda. */
  const oval = (cx, cy, rx, ry, c) => {
    const t = toneRamp(c);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1.05) set(x, y, toneAt(t, 2 - dx * 0.9 - dy * 1.1, x, y));
      }
    }
  };
  const line = (x0, y0, x1, y1, c, t = 1) => {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c);
  };
  const ring = (cx, cy, r, c) => {
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      if (d <= r + 0.4 && d > r - 1.3) set(cx + x, cy + y, c);
    }
  };
  /**
   * Contorno teñido con el color que rodea (más suave por el lado de la luz) y antialiasing manual:
   * en cada escalón del contorno queda un píxel intermedio, que `stamp` mezcla con el fondo.
   */
  const aa = [];
  const ink = () => {
    const edge = [];
    const at = (i, j) => (i >= 0 && j >= 0 && i < w && j < h ? cells[j * w + i] : null);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cells[y * w + x]) continue;
      const lit = at(x + 1, y) || at(x, y + 1); // lo pintado queda abajo o a la derecha
      const near = lit || at(x - 1, y) || at(x, y - 1);
      if (near) edge.push([x, y, mix(INK, near, lit ? 0.3 : 0.14)]);
    }
    for (const [x, y, c] of edge) cells[y * w + x] = c;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cells[y * w + x]) continue;
      const hor = at(x - 1, y) || at(x + 1, y);
      const ver = at(x, y - 1) || at(x, y + 1);
      if (hor && ver) aa.push([x, y, mix(hor, ver, 0.5)]);
    }
  };
  return { w, h, cells, aa, set, rect, block, oval, line, ring, ink };
}

export function createDiorama(ground, body) {
  const S = body.S;
  /** Estampa la plantilla con su centro inferior en el punto lógico (x, y). */
  const stamp = (src, x, y, mirror = false, k = 1) => {
    let g = src;
    if (k !== 1) {
      g = stencil(Math.round(src.w * k), Math.round(src.h * k));
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) g.cells[j * g.w + i] = src.cells[Math.floor(j / k) * src.w + Math.floor(i / k)];
    }
    g.ink();
    const x0 = x * S - (g.w >> 1);
    const y0 = y * S - g.h + 2;
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
      const c = g.cells[j * g.w + i];
      if (c) body.setPhys(x0 + (mirror ? g.w - 1 - i : i), y0 + j, c);
    }
    // antialiasing: solo sobre algo ya pintado, para no cambiar la silueta del edificio
    for (const [i, j, c] of g.aa) {
      const px = x0 + (mirror ? g.w - 1 - i : i);
      const py = y0 + j;
      const under = body.isOpaquePhys(px, py) ? body.getPhys(px, py) : ground.isOpaquePhys(px, py) ? ground.getPhys(px, py) : null;
      if (under) body.setPhys(px, py, mix(under, c, 0.45));
    }
  };

  /** Oscurece el suelo en un óvalo (relación 2:1) bajo un objeto. */
  const shadow = (x, y, rx, k = 0.3) => {
    const ry = rx / 2;
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue;
      const px = x * S + i;
      const py = Math.round(y * S + j);
      if (ground.isOpaquePhys(px, py)) ground.setPhys(px, py, mix(ground.getPhys(px, py), INK, k));
    }
  };

  /**
   * Persona de unos 27 píxeles. opts: shirt, pants, seed, hat, carry ('box' | 'bag'), child, step, back,
   * sit (sentada, con las rodillas hacia delante), apron (color del delantal), shade: false (sin sombra).
   */
  const person = (x, y, o = {}) => {
    const seed = o.seed || 0;
    const g = stencil(20, 32);
    const skin = hex(SKIN[seed % SKIN.length]);
    const hair = hex(HAIR[(seed * 3 + 1) % HAIR.length]);
    const shirt = hex(o.shirt || '#e07a2f');
    const pants = hex(o.pants || '#2f4a7a');
    const cx = 10;
    const legH = o.child ? 6 : 10;
    const bodyH = o.child ? 7 : 9;
    const foot = 30;
    const hip = foot - legH;
    const chest = hip - bodyH;
    const step = o.step === false ? 0 : 1;
    // piernas
    if (o.sit) {
      g.block(cx - 4, hip - 1, 8, 4, pants);
      if (!o.back) g.block(cx, hip, 6, 4, shade(pants, 0.9));
      g.block(o.back ? cx - 2 : cx + 2, hip + 3, 4, legH - 5, shade(pants, 0.8));
      g.block(o.back ? cx - 2 : cx + 2, foot - 2, 5, 2, hex('#3a2a20'));
    } else {
      g.block(cx - 3, hip, 3, legH - step, pants);
      g.block(cx + 1, hip, 3, legH, shade(pants, 0.82));
      g.block(cx - 4, foot - 2 - step, 4, 2, hex('#3a2a20'));
      g.block(cx + 1, foot - 2, 4, 2, hex('#3a2a20'));
    }
    // tronco y brazos
    g.block(cx - 4, chest, 9, bodyH, shirt);
    g.rect(cx - 4, hip - 1, 9, 1, shade(shirt, 0.6));
    g.block(cx - 6, chest + 1, 2, bodyH - 2, shade(shirt, 0.9));
    g.block(cx + 5, chest + 1, 2, bodyH - 2, shade(shirt, 0.7));
    g.rect(cx - 6, chest + bodyH - 1, 2, 2, skin);
    g.rect(cx + 5, chest + bodyH - 1, 2, 2, skin);
    if (!o.back) g.rect(cx - 1, chest, 3, 2, shade(skin, 0.9));
    if (o.apron && !o.back) g.block(cx - 3, chest + 3, 7, bodyH, hex(o.apron));
    // cabeza
    const head = chest - 4;
    g.oval(cx, head, 3.6, 3.8, skin);
    if (o.back) g.oval(cx, head - 0.5, 3.9, 3.6, hair);
    else {
      g.oval(cx, head - 2.4, 3.9, 2, hair);
      g.rect(cx - 4, head - 2, 1, 4, hair);
      g.set(cx - 1, head + 0.4, INK);
      g.set(cx + 2, head + 0.4, INK);
      g.rect(cx, head + 2, 2, 1, shade(skin, 0.7));
    }
    if (o.hat) {
      const hat = hex(o.hat);
      g.block(cx - 3, head - 6, 7, 3, hat);
      g.rect(cx - 5, head - 3, 11, 1, shade(hat, 0.75));
    }
    if (o.carry === 'box') {
      g.block(cx - 6, chest + 4, 13, 6, hex('#b9843f'));
      g.rect(cx - 6, chest + 4, 13, 2, hex('#d9a45c'));
      for (let i = 0; i < 5; i++) g.rect(cx - 5 + i * 2.4, chest + 3, 2, 2, hex(i % 2 ? '#e2483b' : '#f59e2b'));
      g.rect(cx - 7, chest + 5, 2, 2, skin);
      g.rect(cx + 6, chest + 5, 2, 2, skin);
    } else if (o.carry === 'bag') {
      g.block(cx + 5, hip - 1, 5, 6, hex('#c99a55'));
      g.rect(cx + 6, hip - 2, 3, 1, hex('#7a5a30'));
    }
    if (o.shade !== false) shadow(x, y, 8);
    stamp(g, x, y, !!o.mirror);
  };

  const bicycle = (x, y, color = '#d9362c') => {
    const g = stencil(34, 24);
    const rp = hex(color);
    const tire = hex('#252a36');
    for (const [cx, cy] of [[8, 14], [25, 17]]) {
      g.ring(cx, cy, 6, tire);
      for (const [dx, dy] of [[4, 0], [0, 4], [3, 3], [3, -3]]) g.line(cx - dx, cy - dy, cx + dx, cy + dy, hex('#9aa6b8'));
      g.rect(cx, cy, 1, 1, tire);
    }
    for (const [x0, y0, x1, y1] of [[8, 14, 16, 16], [8, 14, 13, 7], [13, 7, 16, 16], [13, 7, 23, 8], [16, 16, 23, 8], [23, 8, 25, 17]]) g.line(x0, y0, x1, y1, rp);
    g.line(13, 7, 12, 4, rp);
    g.rect(10, 3, 5, 2, tire);
    g.line(23, 8, 21, 3, tire);
    g.line(21, 3, 25, 4, tire);
    g.rect(15, 16, 3, 2, hex('#cbd5e1'));
    shadow(x, y, 15, 0.25);
    stamp(g, x, y);
  };

  const lamp = (x, y, on) => {
    const g = stencil(22, 66);
    const pole = hex('#3b455a');
    g.block(2, 59, 7, 5, pole);
    g.block(4, 54, 4, 6, pole);
    g.block(4, 8, 3, 47, pole);
    g.line(5, 8, 8, 4, pole, 2);
    g.line(8, 4, 13, 3, pole, 2);
    g.block(11, 3, 9, 4, pole);
    g.rect(12, 7, 7, 2, hex(on ? '#fde68a' : '#dbe7f5'));
    shadow(x, y, 7);
    stamp(g, x + 1, y);
  };

  /** Pizarra de caballete. */
  const board = (x, y) => {
    const g = stencil(18, 24);
    g.line(3, 3, 1, 21, hex('#7a4f2c'), 2);
    g.line(14, 3, 16, 21, hex('#7a4f2c'), 2);
    g.block(2, 2, 14, 17, hex('#a06a38'));
    g.rect(4, 4, 10, 13, hex('#232a38'));
    g.rect(6, 5, 6, 2, hex('#facc15'));
    for (const [yy, len] of [[9, 8], [11, 6], [13, 7], [15, 4]]) for (let i = 0; i < len; i += 2) g.set(5 + i, yy, hex('#f8fafc'));
    shadow(x, y, 10);
    stamp(g, x, y);
  };

  /** Carretilla con cajas apiladas. */
  const handTruck = (x, y) => {
    const g = stencil(26, 34);
    const card = hex('#c08a48');
    g.line(5, 4, 9, 29, hex('#b91c1c'), 2);
    g.line(5, 4, 10, 2, hex('#b91c1c'), 2);
    for (const [bx, by, bw, bh] of [[8, 20, 14, 10], [9, 11, 12, 9], [11, 4, 9, 7]]) {
      g.block(bx, by, bw, bh, card);
      g.rect(bx, by, bw, 2, shade(card, 1.22));
      g.rect(bx + (bw >> 1) - 1, by, 2, bh, hex('#e7c58c'));
    }
    g.ring(8, 30, 3, hex('#252a36'));
    g.rect(9, 30, 14, 2, hex('#64748b'));
    shadow(x, y, 13);
    stamp(g, x, y);
  };

  /** Estatua de pie con toga, libro y brazo alzado. */
  const statue = (x, y, color = '#5f8f7c', snow = false) => {
    const g = stencil(24, 38);
    const c = hex(color);
    const t = toneRamp(c);
    g.block(7, 32, 11, 4, shade(c, 0.8));
    for (let j = 0; j < 20; j++) {
      const half = 3 + j * 0.16;
      for (let i = -Math.round(half); i <= Math.round(half); i++) g.set(12 + i, 13 + j, t[i < -half * 0.4 ? 3 : (i + j) % 4 === 0 ? 0 : i > half * 0.4 ? 1 : 2]);
    }
    g.line(16, 15, 20, 8, t[2], 2); // brazo alzado
    g.line(20, 8, 20, 4, t[3], 1);
    g.block(5, 18, 6, 5, shade(c, 1.12)); // libro
    g.rect(5, 20, 6, 1, t[0]);
    g.oval(12, 9, 3, 3.6, c);
    g.oval(12, 7, 3.2, 2, shade(c, 0.85));
    if (snow) { g.rect(9, 5, 7, 2, hex('#f1f6fb')); g.rect(6, 17, 5, 1, hex('#f1f6fb')); }
    stamp(g, x, y);
  };

  return { person, bicycle, lamp, board, handTruck, statue, shadow, stamp };
}
