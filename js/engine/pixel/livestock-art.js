/**
 * GANADO: vacas y ovejas en alta densidad
 * Se modelan con óvalos iluminados desde arriba, de pie o pastando, a 4 píxeles reales por píxel de mundo; con menos
 * detalle se toma uno de cada dos. El origen es el suelo, entre las patas.
 */

import { hex, shade, mix, hash01 } from './pixel-canvas.js';

const INK = hex('#2a2230');
const BLACK = hex('#2f2f3a');
const CREAM = hex('#f4efe4');
const BROWN = hex('#9a6238');
const PINK = hex('#e9a7a0');
const HORN = hex('#d9cba6');
const WOOL = hex('#f3eee2');
const FACE = hex('#4a4350');

/** Parte del animal: óvalo { x, y, rx, ry, col } con la `y` hacia arriba. `coat` cambia el color punto a punto. */
const oval = (x, y, rx, ry, col, coat = null) => ({ x, y, rx, ry, col, coat });

function cow(seed, grazing) {
  const brown = hash01(seed, 1, 5) < 0.35;
  const base = brown ? BROWN : CREAM;
  const [a, b] = [hash01(seed, 2, 5) * 8 - 9, hash01(seed, 3, 5) * 7 + 2];
  // manchas grandes en el lomo; las pardas llevan la barriga clara
  const coat = (x, y) => {
    if (brown) return y < 10.5 ? mix(base, CREAM, 0.45) : base;
    const spot = ((x - a) / 5) ** 2 + ((y - 17) / 5) ** 2 < 1 || ((x - b) / 4) ** 2 + ((y - 13.5) / 4.5) ** 2 < 1;
    return spot ? BLACK : base;
  };
  const head = brown ? BROWN : hash01(seed, 4, 5) < 0.6 ? BLACK : CREAM;
  const [hx, hy] = grazing ? [18, 4.5] : [18, 21];
  return {
    legs: [[-9, -1], [7, -1], [-6, 0], [10, 0]].map(([x, near]) => ({ x, w: 3, h: 10, col: near ? shade(base, 0.72) : shade(base, 0.95) })),
    hoof: INK,
    parts: [
      oval(-4, 9, 3, 2.4, PINK),
      oval(0, 15, 13, 6.6, base, coat),
      oval(-10, 16, 4, 5, base, coat),
      ...(grazing ? [oval(13.5, 13, 4, 5, base, coat), oval(16, 8.5, 3, 4.5, head)] : [oval(13, 18.5, 4.2, 4.4, base, coat)]),
      oval(hx, hy, 4.4, 3.4, head),
      oval(hx + 3.6, hy - 1.2, 2.3, 2.1, PINK),
      oval(hx - 4.2, hy + 1.8, 2.2, 1.3, shade(head, 0.8)),
      oval(hx - 1.6, hy + 4, 1, 1.5, HORN),
    ],
    marks: [[hx + 1, hy + 0.8, head === CREAM ? INK : CREAM], [hx + 4.6, hy - 1.2, shade(PINK, 0.6)]],
    tail: { x: -14, y0: 19, y1: 8, col: shade(base, 0.8), tip: INK },
    width: 15,
  };
}

function sheep(seed, grazing) {
  const wool = (x, y) => (hash01(Math.floor(x / 2) + 40, Math.floor(y / 2) + 40, seed) < 0.3 ? shade(WOOL, 0.9) : WOOL);
  const [hx, hy] = grazing ? [12, 4] : [12, 13.5];
  return {
    legs: [[-6, -1], [4, -1], [-3, 0], [7, 0]].map(([x, near]) => ({ x, w: 2, h: 7, col: near ? shade(FACE, 0.75) : FACE })),
    hoof: INK,
    parts: [
      oval(-6, 10.5, 5, 5, WOOL, wool), oval(5, 10.5, 5, 5, WOOL, wool), oval(0, 11.5, 7, 6, WOOL, wool),
      ...(grazing ? [oval(9.5, 8, 3.2, 4, WOOL, wool)] : []),
      oval(hx, hy, 3.4, 2.8, FACE),
      oval(hx - 1.6, hy + 2.4, 2.6, 1.8, WOOL, wool),
      oval(hx - 3, hy + 0.6, 1.7, 1, shade(FACE, 0.8)),
    ],
    marks: [[hx + 1, hy + 0.6, CREAM]],
    tail: null,
    width: 11,
  };
}

/**
 * Dibuja un animal en (x, y), en píxeles de mundo. `o`: kind ('cow' | 'sheep'), seed, left (mira a la izquierda), scale.
 */
export function drawLivestock(ground, body, x, y, { kind = 'cow', seed = 0, left = false, scale = 0.9 } = {}) {
  const m = (kind === 'cow' ? cow : sheep)(seed, hash01(seed, 9, 5) < 0.55);
  const S = body.S;
  const k = (S / 4) * scale;
  const [X, Y] = [Math.round(x * S), Math.round(y * S)];
  const R = m.width + 9;
  // sombra en la hierba
  const [rx, ry] = [m.width * 1.1 * k, m.width * 0.36 * k];
  for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
    if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue;
    const under = ground.getPhys(X + i, Y + j);
    if (under[3] === 255) ground.setPhys(X + i, Y + j, mix(under, [27, 32, 56, 255], 0.24));
  }
  const colorAt = (px, py) => {
    let col = null;
    for (const l of m.legs) if (px >= l.x - l.w / 2 && px < l.x + l.w / 2 && py >= 0 && py < l.h) col = py < 2 ? m.hoof : l.col;
    if (m.tail && px >= m.tail.x && px < m.tail.x + 1.5 && py > m.tail.y1 - 2.5 && py < m.tail.y0) col = py < m.tail.y1 ? m.tail.tip : m.tail.col;
    for (const p of m.parts) {
      const [nx, ny] = [(px - p.x) / p.rx, (py - p.y) / p.ry];
      if (nx * nx + ny * ny > 1) continue;
      const c = p.coat ? p.coat(px, py) : p.col;
      const t = ny * 0.85 - nx * (left ? -0.35 : 0.35);
      col = t > 0.45 ? shade(c, 1.08) : t > -0.35 ? c : shade(c, t > -0.75 ? 0.84 : 0.7);
    }
    for (const [mx, my, c] of m.marks) if (Math.abs(px - mx) < 0.8 && Math.abs(py - my) < 0.8) col = c;
    return col;
  };
  for (let j = 0; j < 30 * k; j++) for (let i = Math.floor(-R * k); i <= R * k; i++) {
    const col = colorAt(((left ? -i : i) + 0.01) / k, (j + 0.5) / k);
    if (col) body.setPhys(X + i, Y - j, col);
  }
}
