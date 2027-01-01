/**
 * PIEZAS DE DIORAMA (solo en densidad Ultra)
 * Gente, género, bicicleta, árbol y farola dibujados píxel real a píxel real, con contorno oscuro y
 * sombra de apoyo. Cada figura se pinta en una plantilla propia y se estampa con sus pies en un punto.
 */

import { hex, shade, mix } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { addLamp } from './night-glow.js';
import { INK, stencil, drawFigure } from './people-art.js';
import { stage, castActor } from './life-kit.js';
import { enlarge, cellsToPixels } from './enlarge.js';

export { stencil };

export function createDiorama(ground, body) {
  const S = body.S;
  const M = S >= 8 ? S / 4 : 1; // las plantillas están medidas para S = 4
  /** Estampa la plantilla con su centro inferior en el punto lógico (x, y). */
  const stamp = (src, x, y, mirror = false, k = 0) => {
    let g = src;
    if (S >= 8) { stampBig(src, x, y, mirror, k); return; }
    if (k && k !== 1) {
      g = stencil(Math.round(src.w * k), Math.round(src.h * k));
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) g.cells[j * g.w + i] = src.cells[Math.floor(j / k) * src.w + Math.floor(i / k)];
    }
    if (!src.plain) g.ink(); // `plain`: sin contorno (hierba y flores vistas de lejos)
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

  /** De muy cerca: la plantilla al doble. Con `k` (árboles y paisaje), a esa escala; sin él, a la que toca. */
  const stampBig = (src, x, y, mirror, k) => {
    if (!src.plain) src.ink();
    const big = enlarge(cellsToPixels(src), src.w, src.h);
    const [bw, bh] = [src.w * 2, src.h * 2];
    const r = (k || M) / 2;
    const [w, h] = [Math.round(bw * r), Math.round(bh * r)];
    const x0 = Math.round(x * S) - (w >> 1);
    const y0 = Math.round(y * S) - h + 2 * M;
    const draw = () => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const n = (Math.min(bh - 1, Math.floor(j / r)) * bw + Math.min(bw - 1, Math.floor(i / r))) * 4;
        if (big[n + 3]) body.setPhys(x0 + (mirror ? w - 1 - i : i), y0 + j, [big[n], big[n + 1], big[n + 2], big[n + 3]]);
      }
    };
    if (k) draw(); else body.finished(draw);
  };

  /** Oscurece el suelo en un óvalo (relación 2:1) bajo un objeto. */
  const shadow = (x, y, r, k = 0.3) => {
    const rx = r * M;
    const ry = rx / 2;
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue;
      const px = Math.round(x * S) + i;
      const py = Math.round(y * S + j);
      if (ground.isOpaquePhys(px, py)) ground.setPhys(px, py, mix(ground.getPhys(px, py), INK, k));
    }
  };

  /**
   * Persona de unos 27 píxeles. opts: shirt, pants, seed, hat, carry ('box' | 'bag'), child, step, back,
   * sit (sentada, con las rodillas hacia delante), apron (color del delantal), shade: false (sin sombra).
   */
  const person = (x, y, o = {}) => {
    if (stage.on) { castActor(body, x, y, o); return; } // vecino vivo: lo mueve city-life.js
    const g = drawFigure(o);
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

  /** Farola de tienda, con el brazo hacia la izquierda: está en la esquina derecha del lote. */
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
    stamp(g, x - 1.5, y, true);
    if (on) addLamp(body, x - 2.2, y - 14, 15);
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
