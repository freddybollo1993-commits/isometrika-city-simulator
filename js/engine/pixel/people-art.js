/**
 * PERSONAS EN PIXEL ART (Ultra)
 * Una figura de unos 27 píxeles, de frente o de espaldas, con sus gestos fotograma a fotograma:
 * caminar, conversar, trabajar con herramientas, comer, leer, jugar… `drawFigure` pinta la plantilla;
 * la usan los dibujos fijos (diorama-kit.js) y los vecinos vivos de cada edificio (city-life.js).
 */

import { hex, shade, mix, hash01 } from './pixel-canvas.js';
import { toneRamp, toneAt } from './hi-bit.js';

export const INK = hex('#1b2030');
const SKIN = ['#f3cdab', '#e6b48c', '#d19a6c', '#b07748', '#8a5636', '#643c28'];
const HAIR = ['#2b211c', '#5a3622', '#8a5a30', '#d6ac5c', '#a4482a', '#3a2a3c', '#6b4a34'];
const GREY = ['#c9ced6', '#e4e6ea', '#9aa1ac'];

/** Plantilla de una figura: ancho, alto y fila en la que apoyan los pies. */
export const FIG = { W: 36, H: 44, FOOT: 42 };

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
   * en cada escalón del contorno queda un píxel intermedio, que se mezcla con el fondo.
   */
  const aa = [];
  const ink = () => {
    const edge = [];
    const at = (i, j) => (i >= 0 && j >= 0 && i < w && j < h ? cells[j * w + i] : null);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cells[y * w + x]) continue;
      const lit = at(x + 1, y) || at(x, y + 1); // lo pintado queda abajo o a la derecha
      const near = lit || at(x - 1, y) || at(x, y - 1);
      if (near) edge.push([x, y, mix(INK, near, (lit ? 0.3 : 0.14) + (g.soft || 0))]);
    }
    for (const [x, y, c] of edge) cells[y * w + x] = c;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cells[y * w + x]) continue;
      const hor = at(x - 1, y) || at(x + 1, y);
      const ver = at(x, y - 1) || at(x, y + 1);
      if (hor && ver) aa.push([x, y, mix(hor, ver, 0.5)]);
    }
  };
  const g = { w, h, cells, aa, set, rect, block, oval, line, ring, ink };
  return g;
}

// ---------------------------------------------------------------------------
// Gestos. Cada uno: n fotogramas, fps, y `at(f)` con lo que cambia respecto a estar de pie:
//   dy sube el cuerpo · sink respira · crouch se agacha · legs [[desplazamiento, alzada] lejana, cercana]
//   L/R la mano izquierda y derecha, desde el centro del pecho · head [dx, dy] · blink · mouth
//   item(g, p) lo que lleva en las manos (p: cx, chest, hip, foot)
// ---------------------------------------------------------------------------

const C = {
  steel: hex('#cbd5e1'), dark: hex('#334155'), wood: hex('#9a6a3a'), spark: hex('#fff3b0'), fire: hex('#ffb02e'),
  paper: hex('#f8fafc'), water: hex('#7cc7f2'), screen: hex('#a5f3fc'), red: hex('#dc3b32'), green: hex('#2f9e6a'),
  cup: hex('#f8fafc'), food: hex('#e2a04a'), book: hex('#3b6fc4'), dirt: hex('#8a6642'), box: hex('#b9843f'), boxTop: hex('#d9a45c'), pink: hex('#f2a0b8'),
};
const pick = (f, list) => list[f % list.length];
/** Paso en la fase t (0–1): un pie apoya y va hacia atrás mientras el otro avanza en el aire. */
const walking = (t, k = 1) => {
  const a = t * Math.PI * 2;
  const s = Math.cos(a) * 3.3 * k;
  const up = (q) => Math.round(Math.max(0, -Math.sin(q)) * 2.4 * k);
  const swing = Math.round(s * 0.6); // cada brazo acompaña a la pierna contraria
  return {
    legs: [[Math.round(-s), up(a + Math.PI)], [Math.round(s), up(a)]],
    bob: Math.abs(Math.sin(a)) > 0.6 ? 1 : 0,
    L: [-6 - swing, (k > 1 ? 5 : 8) - (swing < -1 ? 1 : 0)],
    R: [5 + swing, (k > 1 ? 5 : 8) - (swing > 1 ? 1 : 0)],
    behind: swing < 0, // el brazo lejano, cuando va hacia atrás, queda tras el cuerpo
  };
};
const scared = { L: [-6, -7], R: [6, -7], head: [1, 1], mouth: true, behind: false }; // manos a la cabeza: los brazos en alto son de fiesta
const tool = (g, x0, y0, x1, y1, c = C.wood) => g.line(x0, y0, x1, y1, c, 2);

/**
 * Posturas que se repiten dentro de un gesto: para cada paso (en base 36), el primero que se dibuja igual. Sin esto cada
 * repetición era otra imagen que dibujar y subir a la GPU. Lo comprueba tests/figures.test.js.
 */
const SAME = {
  idle: '00004540888454',
  talk: '01230567',
  listen: '0020206766',
  wave: '0121',
  jump: '01234360',
  phone: '01010161',
  photo: '0000000700',
  read: '000005000900',
  drink: '0000006660',
  clip: '01230167',
  point: '01010167',
  serve: '0101016767',
  pay: '01030565',
  stretch: '010010678876',
  dribble: '01234361',
  peek: '00220066',
  lock: '0101454789',
  watch: '011315',
  yawn: '00233367',
  eat: '0023400234',
  guitar: '01230567',
  clap: '0103',
  laugh: '012321',
  shrug: '010044',
  stoop: '01222210',
  lookup: '00234566',
  sitLaugh: '012321',
  sitYawn: '00233367',
  sit: '000045077754',
  sitTalk: '01230567',
  sitListen: '0020206766',
  sitRead: '000005000900',
  sitPhone: '01010161',
  sitEat: '000345000345',
  sitDrink: '0000006660',
  aim0: '0122',
  aim1: '0122',
  aim2: '0122',
};
const SAME_AS = Object.fromEntries(Object.entries(SAME).map(([act, list]) => [act, [...list].map((c) => parseInt(c, 36))]));
/** El paso que hay que dibujar de verdad. */
export const poseOf = (act, f) => (SAME_AS[act] ? SAME_AS[act][f] : f);

export const ACTS = {
  stand: { n: 1, fps: 1, at: () => ({}) },
  idle: {
    n: 14, fps: 3, at: (f) => ({ sink: f % 7 > 3 ? 1 : 0, head: [f > 7 && f < 11 ? 1 : 0, 0], blink: f === 5 || f === 12 }),
  },
  walk: { n: 8, fps: 14, at: (f) => walking(f / 8) },
  walk6: { n: 6, fps: 11, at: (f) => walking(f / 6) }, // el paso de los peatones de la calle
  run: { n: 8, fps: 18, at: (f) => ({ ...walking(f / 8, 1.45), dy: pick(f, [0, -1, -2, -1]) }) },
  run6: { n: 6, fps: 16, at: (f) => ({ ...walking(f / 6, 1.45), dy: pick(f, [0, -1, -2]) }) }, // peatones que huyen
  panic: { n: 8, fps: 18, at: (f) => ({ ...walking(f / 8, 1.45), ...scared, dy: pick(f, [0, -1, -2, -1]) }) },
  panic6: { n: 6, fps: 16, at: (f) => ({ ...walking(f / 6, 1.45), ...scared, dy: pick(f, [0, -1, -2]) }) },
  talk: {
    n: 8, fps: 5, at: (f) => ({ R: pick(f, [[8, 4], [9, 2], [9, 1], [9, 2], [8, 4], [7, 5], [8, 3], [8, 5]]), L: f > 4 ? [-8, 4] : null, mouth: f % 2 === 0, head: [0, f === 3 ? 1 : 0] }),
  },
  listen: { n: 10, fps: 4, at: (f) => ({ head: [0, f === 2 || f === 4 ? 1 : 0], blink: f === 7, sink: f > 5 ? 1 : 0 }) },
  wave: { n: 4, fps: 7, at: (f) => ({ R: [pick(f, [8, 9, 10, 9]), -7], mouth: true }) },
  cheer: { n: 6, fps: 9, at: (f) => ({ dy: -pick(f, [0, 2, 4, 5, 3, 1]), L: [-8, -7], R: [8, -7], mouth: true }) },
  jump: { n: 8, fps: 10, at: (f) => ({ dy: -pick(f, [0, 0, 2, 4, 5, 4, 2, 0]), crouch: pick(f, [1, 2, 0, 0, 0, 0, 0, 1]), L: [-8, f > 1 && f < 6 ? -2 : 5], R: [8, f > 1 && f < 6 ? -2 : 5] }) },
  phone: {
    n: 8, fps: 3, at: (f) => ({ R: [3, 4], L: [-2, 5 + (f % 2)], head: [0, 1], blink: f === 6, item: (g, p) => { g.block(p.cx, p.chest + 2, 3, 4, C.dark); g.rect(p.cx, p.chest + 3, 2, 2, C.screen); } }),
  },
  photo: {
    n: 10, fps: 4, at: (f) => ({ L: [-3, -2], R: [4, -2], item: (g, p) => { g.block(p.cx - 3, p.chest - 5, 7, 4, C.dark); g.rect(p.cx, p.chest - 4, 2, 2, f === 7 ? C.paper : C.screen); if (f === 7) g.rect(p.cx + 3, p.chest - 7, 2, 2, C.spark); } }),
  },
  read: { n: 12, fps: 2, at: (f) => ({ L: [-3, 5], R: [4, 5], head: [0, 1], blink: f === 9, item: (g, p) => { g.block(p.cx - 3, p.chest + 3, 7, 4, C.book); g.rect(p.cx - 2, p.chest + 3, 5, 2, C.paper); if (f === 5) g.line(p.cx, p.chest + 3, p.cx + 2, p.chest + 1, C.paper); } }) },
  drink: {
    n: 10, fps: 4, at: (f) => { const up = f > 5 && f < 9; return { R: up ? [4, -3] : [6, 3], item: (g, p) => { g.block(p.cx + (up ? 3 : 6), p.chest + (up ? -5 : 1), 3, 4, C.cup); g.rect(p.cx + (up ? 3 : 6), p.chest + (up ? -4 : 2), 3, 1, C.wood); } }; },
  },
  clip: {
    n: 8, fps: 5, at: (f) => ({ L: [-3, 6], R: [2 + pick(f, [0, 1, 2, 1, 0, 1, 2, 3]), 4 + (f > 5 ? -2 : 0)], head: [0, f > 5 ? 0 : 1], item: (g, p) => { g.block(p.cx - 4, p.chest + 2, 7, 6, C.wood); g.rect(p.cx - 3, p.chest + 3, 5, 4, C.paper); g.rect(p.cx - 2, p.chest + 4, 1 + (f % 4), 1, C.dark); } }),
  },
  point: { n: 8, fps: 4, at: (f) => ({ R: f < 6 ? [12, 1 - (f % 2)] : [8, 4], mouth: f % 2 === 1, L: [-6, 6] }) },
  hammer: {
    n: 6, fps: 9, at: (f) => {
      const [hx, hy, tx, ty] = pick(f, [[7, -5, 5, -12], [8, -4, 8, -12], [9, 1, 15, -3], [9, 5, 16, 6], [9, 5, 16, 5], [8, 0, 12, -7]]);
      return {
        R: [hx, hy], L: [6, hy + 3], crouch: f === 3 || f === 4 ? 1 : 0,
        item: (g, p) => {
          tool(g, p.cx + hx, p.chest + hy, p.cx + tx, p.chest + ty);
          g.block(p.cx + tx - 2, p.chest + ty - 2, 5, 4, C.steel);
          if (f === 3) for (const [a, b] of [[18, 3], [17, 9], [13, 10], [19, 7]]) g.set(p.cx + a - 2, p.chest + b, C.spark);
        },
      };
    },
  },
  shovel: {
    n: 8, fps: 6, at: (f) => {
      const [x, y, load] = pick(f, [[10, 15, 0], [11, 16, 0], [11, 15, 1], [12, 11, 1], [12, 6, 1], [13, 4, 0], [12, 8, 0], [11, 12, 0]]);
      return {
        R: [7, y > 12 ? 7 : 3], L: [1, 4], crouch: y > 13 ? 2 : 0,
        item: (g, p) => {
          tool(g, p.cx - 1, p.chest + 3, p.cx + x, p.chest + y - 2);
          g.block(p.cx + x - 1, p.chest + y - 2, 4, 4, C.steel);
          if (load) g.oval(p.cx + x + 1, p.chest + y - 3, 2.4, 1.8, C.dirt);
          if (f === 5) for (const [a, b] of [[3, -3], [5, -1], [4, 2]]) g.set(p.cx + x + a - 2, p.chest + y + b, C.dirt);
        },
      };
    },
  },
  sweep: {
    n: 8, fps: 6, at: (f) => {
      const x = pick(f, [4, 7, 10, 12, 11, 8, 5, 3]);
      return { R: [6, 4], L: [2, 6], item: (g, p) => { tool(g, p.cx + 4, p.chest, p.cx + x, p.foot - 3); g.block(p.cx + x - 3, p.foot - 4, 7, 3, C.food); if (f === 3) { g.set(p.cx + x + 5, p.foot - 2, C.dirt); g.set(p.cx + x + 4, p.foot - 4, C.dirt); } } };
    },
  },
  weld: {
    n: 6, fps: 12, at: (f) => ({
      crouch: 3, R: [8, 6], L: [6, 7], mask: true,
      item: (g, p) => {
        tool(g, p.cx + 8, p.chest + 6, p.cx + 11, p.chest + 9, C.dark);
        g.rect(p.cx + 11, p.chest + 9, 2, 2, f % 2 ? C.paper : C.spark);
        for (let k = 0; k < 5; k++) { const a = (f * 7 + k * 13) % 11; g.set(p.cx + 9 + (a % 7), p.chest + 7 + ((a * 3) % 8), k % 2 ? C.fire : C.spark); }
      },
    }),
  },
  water: {
    n: 6, fps: 7, at: (f) => ({
      R: [8, 4], L: [4, 6],
      item: (g, p) => {
        g.block(p.cx + 7, p.chest + 4, 6, 5, C.green);
        g.line(p.cx + 12, p.chest + 6, p.cx + 15, p.chest + 4, C.green);
        for (let k = 0; k < 6; k++) { const t = (f + k * 1.7) % 6; g.set(p.cx + 15 + t * 0.4, p.chest + 5 + t * 2.4, C.water); }
      },
    }),
  },
  hose: {
    n: 6, fps: 12, at: (f) => ({
      R: [9, 5], L: [7, 6], crouch: 1,
      item: (g, p) => {
        g.line(p.cx - 6, p.foot - 1, p.cx + 6, p.chest + 7, C.red, 2);
        g.block(p.cx + 9, p.chest + 4, 4, 3, C.dark);
        for (let k = 0; k < 9; k++) { const t = ((f / 6 + k / 9) % 1) * 1; g.rect(p.cx + 11 + t * 6, p.chest + 4 - Math.sin(t * 3) * 5 + t * 8, 1, 2, k % 2 ? C.water : C.paper); }
      },
    }),
  },
  serve: {
    n: 10, fps: 5, at: (f) => ({ L: [-4, 5 - (f % 2)], R: f > 5 ? [9, 3] : [4, 5 - ((f + 1) % 2)], mouth: f === 6 || f === 8, item: (g, p) => { if (f > 5) g.block(p.cx + 8, p.chest, 5, 5, C.food); else g.rect(p.cx - 1, p.chest + 6, 4, 2, C.food); } }),
  },
  pay: { n: 8, fps: 4, at: (f) => ({ R: f < 5 ? [9, 3] : [6, 5], head: [0, f === 3 ? 1 : 0], mouth: f === 1 || f === 6, item: (g, p) => { if (f < 5) g.rect(p.cx + 9, p.chest + 1, 3, 2, C.green); } }) },
  stretch: { n: 12, fps: 5, at: (f) => (f < 6 ? { L: [-6, -8], R: [6, -8], dy: f % 3 === 1 ? -1 : 0 } : { L: [-11, 3], R: [11, 3], crouch: pick(f, [0, 2, 4, 4, 2, 0]) }) },
  dribble: {
    n: 8, fps: 12, at: (f) => { const h = pick(f, [0, 3, 7, 10, 12, 10, 6, 3]); return { R: [8, 3 + (h > 8 ? 2 : 0)], crouch: 1, item: (g, p) => g.oval(p.cx + 10, p.chest + 7 + h * 0.85, 2.6, 2.6, hex('#e8772e')) }; },
  },
  kick: { n: 4, fps: 10, at: (f) => ({ legs: [[-1, 0], pick(f, [[-3, 2], [1, 1], [6, 3], [3, 1]])], L: [-9, 3], R: [8, 4] }) },
  // gestos con motivo (behavior.js decide cuándo)
  peek: { n: 8, fps: 4, at: (f) => (f < 6 ? { R: [5, -4], L: [-6, 5], head: [f % 4 < 2 ? 1 : 0, 1], crouch: 1 } : { R: [7, 4], L: [-7, 5], head: [0, 0] }) }, // se asoma con la mano de visera
  lock: { n: 10, fps: 5, at: (f) => (f < 7 ? { R: [9 + (f % 2), 2 + (f > 3 ? 1 : 0)], L: [6, 4], head: [1, 1], item: (g, p) => { g.rect(p.cx + 11, p.chest + 2, 2, 1, C.spark); if (f % 2) g.set(p.cx + 13, p.chest + 3, C.spark); } } : { R: [8, -2 + (f - 7) * 4], L: [-6, 5], head: [0, f === 7 ? -1 : 0] }) },
  watch: { n: 6, fps: 5, at: (f) => ({ L: [-1, f < 1 ? 5 : 2], R: [3, f < 1 ? 5 : 3], head: [0, f > 0 && f < 5 ? 1 : 0], blink: f === 3, item: f > 0 ? (g, p) => { g.rect(p.cx, p.chest + 2, 2, 2, C.dark); g.set(p.cx, p.chest + 2, C.screen); } : undefined }) },
  yawn: { n: 8, fps: 4, at: (f) => ({ sink: f < 2 ? 1 : 0, dy: f > 2 && f < 6 ? -1 : 0, mouth: f > 1 && f < 6, blink: f > 1 && f < 7, R: f > 1 && f < 6 ? [3, -3] : [7, 5], L: f > 2 && f < 6 ? [-8, -5] : [-7, 5], head: [0, f > 1 && f < 6 ? -1 : 0] }) },
  sweat: { n: 7, fps: 5, at: (f) => ({ R: f > 0 && f < 5 ? [f % 2 ? 4 : 2, -5] : [7, 4], L: [-7, 6], sink: f > 4 ? 1 : 0, blink: f > 0 && f < 5, item: f > 2 ? (g, p) => { g.set(p.cx + 6, p.chest - 4 + (f - 3) * 2, C.water); g.set(p.cx + 8, p.chest - 6 + (f - 3) * 3, C.water); } : undefined }) },
  shiver: { n: 6, fps: 9, at: (f) => ({ crouch: 1, L: [-2 + (f % 2), 4], R: [2 - (f % 2), 4], head: [f % 2, 0], blink: f === 4, item: f > 1 ? (g, p) => { g.set(p.cx + 6 + f, p.chest - 5, C.paper); g.set(p.cx + 7 + f, p.chest - 6, C.paper); if (f > 3) g.set(p.cx + 5 + f, p.chest - 7, C.paper); } : undefined }) },
  eat: { n: 10, fps: 4, at: (f) => { const up = f % 5 > 1 && f % 5 < 4; return { R: up ? [4, -2] : [6, 2], L: [-7, 5], mouth: f % 5 === 4 || f % 5 === 3, item: (g, p) => { const [x, y] = [p.cx + (up ? 4 : 7), p.chest + (up ? -6 : -2)]; g.oval(x + 1, y, 1.9, 1.7, C.pink); g.rect(x, y + 2, 3, 1, C.food); g.set(x + 1, y + 3, C.food); } }; } }, // un helado
  guitar: { n: 8, fps: 8, at: (f) => ({ L: [-7, 0], R: [4, 5 + pick(f, [0, 1, 2, 1, 0, 2, 1, 2])], head: [f % 4 < 2 ? 1 : 0, 0], mouth: f % 4 === 1, sink: f % 4 === 3 ? 1 : 0, item: (g, p) => { g.line(p.cx - 9, p.chest, p.cx, p.chest + 5, C.dark, 2); g.oval(p.cx + 2, p.chest + 6, 4, 3.2, C.wood); g.rect(p.cx + 1, p.chest + 5, 2, 2, C.dark); g.line(p.cx - 3, p.chest + 3, p.cx + 3, p.chest + 6, C.boxTop); g.rect(p.cx - 10, p.chest - 1, 2, 3, C.box); } }) },
  clap: { n: 4, fps: 8, at: (f) => ({ L: [f % 2 ? 0 : -4, 2], R: [f % 2 ? 2 : 6, 2], mouth: true, dy: f === 1 ? -1 : 0 }) },
  laugh: { n: 6, fps: 8, at: (f) => ({ mouth: true, blink: f % 3 !== 0, sink: f % 2, L: [-3, 6], R: [4, 6], head: [0, f % 2 ? -1 : 0] }) },
  shrug: { n: 6, fps: 5, at: (f) => (f < 4 ? { L: [-10, 2], R: [10, 2], sink: -1, head: [1, 0], mouth: f === 1 } : { L: [-7, 5], R: [7, 5] }) },
  stoop: { n: 8, fps: 5, at: (f) => ({ crouch: pick(f, [1, 3, 4, 4, 4, 4, 3, 1]), L: [1, 9], R: [6, 9], head: [1, 1] }) }, // se ata el zapato o recoge algo
  lookup: { n: 8, fps: 3, at: (f) => ({ head: [f > 3 ? 1 : 0, -1], R: f > 1 && f < 6 ? [10, -5] : [7, 5], L: [-7, 5], mouth: f === 3 || f === 4 }) },
  float: { n: 8, fps: 7, at: (f) => ({ L: [-9, pick(f, [-4, -6, -7, -6, -3, 0, 1, -1])], R: [9, pick(f, [0, 1, -1, -4, -6, -7, -6, -3])], legs: [pick(f, [[-3, 0], [-4, 1], [-3, 2], [-1, 1], [1, 0], [2, 0], [1, 1], [-1, 1]]), pick(f, [[2, 2], [1, 1], [-1, 0], [0, 0], [2, 0], [4, 1], [5, 2], [4, 2]])], head: [0, -1], mouth: f % 4 < 3 }) }, // sin suelo bajo los pies
  dizzy: { n: 12, fps: 6, at: (f) => ({ head: [pick(f, [-1, -1, 0, 1, 1, 1, 1, 0, -1, -1, 0, 0]), f % 6 === 2 ? 1 : 0], L: [-8, pick(f, [2, 1, 2, 3, 4, 4, 3, 2, 1, 1, 2, 3])], R: f > 7 ? [3, -4] : [8, pick(f, [4, 4, 3, 2, 1, 1, 2, 3])], sink: f % 6 > 3 ? 1 : 0, blink: f % 6 < 2, mouth: f === 4 || f === 9 }) },
  // sentados
  sitLaugh: { n: 6, fps: 8, sit: true, at: (f) => ({ ...ACTS.laugh.at(f) }) },
  sitYawn: { n: 8, fps: 4, sit: true, at: (f) => ({ ...ACTS.yawn.at(f), dy: 0 }) },
  sit: { n: 12, fps: 3, sit: true, at: (f) => ({ sink: f % 6 > 3 ? 1 : 0, head: [f > 6 && f < 10 ? 1 : 0, 0], blink: f === 4 || f === 11 }) },
  sitTalk: { n: 8, fps: 5, sit: true, at: (f) => ({ ...ACTS.talk.at(f) }) },
  sitListen: { n: 10, fps: 4, sit: true, at: (f) => ({ ...ACTS.listen.at(f) }) },
  sitRead: { n: 12, fps: 2, sit: true, at: (f) => ({ ...ACTS.read.at(f) }) },
  sitPhone: { n: 8, fps: 3, sit: true, at: (f) => ({ ...ACTS.phone.at(f) }) },
  sitEat: {
    n: 12, fps: 5, sit: true, at: (f) => { const up = f % 6 > 2 && f % 6 < 5; return { R: up ? [3, -3] : [6, 5], mouth: f % 6 === 5 || f % 6 === 3, item: (g, p) => g.rect(p.cx + (up ? 2 : 6), p.chest + (up ? -4 : 3), 3, 2, C.food) }; },
  },
  sitDrink: { n: 10, fps: 4, sit: true, at: (f) => ({ ...ACTS.drink.at(f) }) },
};

/** Inclinación del fusil o la lanza, en grados: de frente, en diagonal y casi en vertical. */
export const TILTS = [0, 36, 66];
/** Punta del arma o de la lanza, en píxeles de mundo desde los pies (mirando a la derecha). */
export const muzzle = (tilt, len) => {
  const a = (TILTS[tilt] * Math.PI) / 180;
  return { x: (4 + Math.cos(a) * len) / 4, y: (-16 - Math.sin(a) * len) / 4 };
};
/** Punto a `d` píxeles de la mano, siguiendo la inclinación. */
const along = (tilt, d) => {
  const a = (TILTS[tilt] * Math.PI) / 180;
  return [4 + Math.cos(a) * d, 2 - Math.sin(a) * d];
};
TILTS.forEach((_, tilt) => {
  // fusil: 0 y 1, disparando; 2 y 3, apuntando
  ACTS[`aim${tilt}`] = {
    n: 4, fps: 14, at: (f) => {
      const kick = f === 0 ? -1 : 0;
      const q = (d) => { const [x, y] = along(tilt, d + kick); return [x, y]; };
      return {
        R: q(1).map(Math.round), L: q(6).map(Math.round), crouch: 1,
        item: (g, p) => {
          const bar = (a, b, c, t) => g.line(p.cx + q(a)[0], p.chest + q(a)[1], p.cx + q(b)[0], p.chest + q(b)[1], c, t);
          bar(-4, 0, C.wood, 2);
          bar(0, 6, C.dark, 2);
          bar(1, 5, hex('#64748b'), 1);
          bar(6, 12, C.dark, 1);
          const [mx, my] = q(3);
          g.rect(p.cx + mx, p.chest + my + 2, 2, 3, C.dark);
          if (f > 1) return;
          const [x, y] = q(14);
          g.rect(p.cx + x - 1, p.chest + y - 1, 3, 3, C.spark);
          for (const [i, j] of f ? [[2, 0], [0, -2]] : [[2, 1], [1, -2], [-2, 0]]) g.set(p.cx + x + i, p.chest + y + j, C.fire);
        },
      };
    },
  };
  // lanza de agua; el resto de la manguera, hasta el camión, lo traza squads.js en el suelo
  ACTS[`spray${tilt}`] = {
    n: 2, fps: 6, at: (f) => {
      const q = (d) => along(tilt, d);
      return {
        R: q(0).map(Math.round), L: q(4).map(Math.round), crouch: 1, dy: 0,
        item: (g, p) => {
          const hose = hex('#3d454c');
          g.line(p.cx - 5, p.foot, p.cx + q(-2)[0], p.chest + q(-2)[1] + 2, hose, 1);
          g.line(p.cx + q(-1)[0], p.chest + q(-1)[1], p.cx + q(5)[0], p.chest + q(5)[1], C.dark, 2);
          g.rect(p.cx + q(6)[0], p.chest + q(6)[1], 2, 2, f ? hex('#e8c25a') : hex('#d8b04a'));
        },
      };
    },
  };
});

/** Lista de tonos de piel y pelo; la semilla de cada persona decide además cara, peinado y ropa. */
const pickOf = (seed) => (k, n) => Math.floor(hash01(seed, k, 5) * n) % n;

/** Cara vista en tres cuartos. l luz, s piel, d sombra. Columna 4 = centro. */
const FACE = ['..lsss...', '.lllsss..', '.lllssss.', '.llssssd.', '.llssssd.', '.llssssd.', '.slssssd.', '..ssssd..', '...sdd...'];

/**
 * Peinados. h pelo, H brillo, k sombra. Cada uno: fila en la que empieza (respecto a la cara) y sus filas,
 * centradas en la columna 4.
 */
const CUTS = {
  short: [-1, ['..hhhhh..', '.hHHHhhk.', 'hHHHhhhhk', 'hHhhhhhhk', 'hhk.hk.hk', 'hk.....kk', '.k.......']],
  side: [-1, ['...hhhh..', '.hhHHHhh.', 'hHHHHhhhk', 'hHHhhhkkk', 'hhhk...kk', 'hk......k', 'k........']],
  quiff: [-2, ['....hhhh.', '..hhHHHhh', '.hHHHHhhk', 'hHHHhhhk.', 'hHhkk..k.', 'hk.....k.', 'hk.......']],
  buzz: [0, ['..hHhh...', '.hHhhhhk.', '.hhhhhhk.', '.hk....k.', '.k.......']],
  curly: [-2, ['..hHhHh..', '.hHhHhkh.', 'hHhHhkhhk', 'hhHhkhhkh', 'hHhkhhkhk', 'hhk.k..hk', 'hk......k', '.k.......']],
  bald: [3, ['hk......k', 'hk......k', '.k.......']],
  long: [-1, ['..hhhhh..', '.hHHHhhk.', 'hHHHhhhhk', 'hHHhhhhhk', 'hHhk.khhk', 'hHh....hk', 'hHh....hk', 'hhh....hk', 'hhhk..khk', 'hhhk...hk', '.hhk...k.', '.hk......']],
  bob: [-1, ['..hhhhh..', '.hHHHhhk.', 'hHHHHhhhk', 'hHHhhhhhk', 'hHhhkhkhk', 'hHh....hk', 'hhh....hk', 'hhk....kk', '.hk...kk.']],
  bun: [-4, ['...hHh...', '..hHhhk..', '...hkk...', '..hhhhh..', '.hHHHhhk.', 'hHHhhhhhk', 'hHhhk..hk', 'hhk.....k', 'hk.......']],
  pony: [-1, ['..hhhhh..', '.hHHHhhk.', 'hHHHhhhhk', 'hHhhhkkhk', 'hhhk....k', 'hk.......']],
  waves: [-1, ['..hhhhh..', '.hHHhHhk.', 'hHHhHhhhk', 'hHhHhhkhk', 'hhHk.k.hk', 'hHh....kh', 'hhH....hk', 'hHhk...kh', 'hhHk..khk', '.hhh...k.', '.hHhk....', '..hk.....']],
  afro: [-3, ['...hhhhh...', '.hhHhHhhhh.', 'hHhHHhHhhhk', 'hhHhHhhhhkk', 'hHhhhhhkhhk', 'hhhkhkhhkhk', 'hhk......hk', 'hhk......kk', '.hk......k.', '..k........']],
};
const MEN = ['short', 'side', 'quiff', 'buzz', 'curly', 'short', 'side', 'bald', 'afro'];
const WOMEN = ['long', 'bob', 'pony', 'waves', 'bun', 'long', 'afro', 'pony'];
const KIDS = [['short', 'side', 'curly', 'quiff', 'afro'], ['bob', 'pony', 'long', 'waves', 'pony']];
const NAPE = ['..hhhhh..', '.hHHHhhk.', 'hHHHhhhhk', 'hHHhhhhhk', 'hHhhhhhhk', 'hhhhhhhkk', 'hhhhhhhkk', '.hhhhhkk.', '...sdd...'];

/** Qué sombrero es cada color de los repartos: casco, paja, gorra de plato, gorro de lana o visera. */
const FOIL = ['#4d5866', '#6e7b8b', '#93a4b5', '#b8c7d9', '#f4f8ff'].map(hex);
const HATS = { '#4d5a34': 'helmet', '#f6c62c': 'helmet', '#f3f5f8': 'helmet', '#facc15': 'helmet', '#3f8fd0': 'helmet', '#c8372d': 'helmet', '#e2c079': 'straw', '#d9b36a': 'straw', '#1f2f55': 'plate', '#c0392b': 'wool', '#c3d2de': 'foil' };
const HAT_ART = {
  // 1–4 rampa, b banda, * insignia
  helmet: [-3, ['...3443...', '..344322..', '.34432221.', '.34332221.', '1333222211', '.......111']],
  straw: [-3, ['....333....', '...34322...', '...33221...', '...bbbbb...', '34433322211', '..1111111..']],
  plate: [-2, ['.334432221.', '33332222111', '..bb*bbbb..', '..11111111.', '......bbbb.']],
  wool: [-3, ['....44....', '..334432..', '.33432221.', '.34343212.', '.b3b3b2b1.', '..........']],
  foil: [-4, ['.....4421', '....432..', '..34321..', '..432321.', '.34231321', '.2111111.']], // papel de aluminio arrugado
  cap: [-2, ['..33432..', '.3443221.', '33432221.', '333222211..', '.....11111.']],
};

/**
 * Pinta una persona en su plantilla, en tres cuartos (o de espaldas).
 * @param {object} o shirt, pants, seed, hat, carry ('box' | 'bag' | 'case' | 'luggage'), child, step, back, sit, apron,
 *   vest, tie, pack, old, fem, warm (abrigo y bufanda), top y bottom (prendas concretas),
 *   hold (mano en alto, para el paraguas)
 */
export function drawFigure(o = {}, act = 'stand', f = 0, width = FIG.W) {
  const def = ACTS[act] || ACTS.stand;
  const p = def.at(((f % def.n) + def.n) % def.n);
  if (o.hold) Object.assign(p, { R: [5, 3], behind: false }); // sujeta algo en alto
  const sit = o.sit || def.sit;
  const R = pickOf(o.seed || 0);
  const g = stencil(width, FIG.H);
  g.soft = 0.16; // contorno más teñido que el de los objetos
  const fem = o.fem !== undefined ? o.fem : R(1, 2) === 1;
  const skin = toneRamp(hex(SKIN[R(2, SKIN.length)]));
  const hair = toneRamp(hex(o.old ? GREY[R(3, GREY.length)] : HAIR[R(3, HAIR.length)]));
  const cloth = toneRamp(hex(o.shirt || '#e07a2f'));
  const pants = toneRamp(hex(o.pants || '#2f4a7a'));
  const far = pants.map((c) => shade(c, 0.76)); // pierna lejana
  const hatKind = o.hat ? HATS[o.hat] || 'cap' : null;
  const work = !!o.vest || !!o.apron || ['helmet', 'straw', 'plate'].includes(hatKind);
  const farmer = hatKind === 'straw' && !o.apron;
  const top = o.top ? o.top : o.warm ? 'coat' : o.tie ? 'suit' : o.vest ? 'vest' : farmer ? 'bib' : o.apron ? 'shirt' : work ? 'shirt'
    : (fem ? ['tee', 'shirt', 'jacket', 'dress', 'stripes', 'tee', 'dress'] : ['tee', 'shirt', 'jacket', 'hoodie', 'stripes', 'tee', 'hoodie'])[R(4, 7)];
  const bottom = o.bottom ? o.bottom : o.warm || work || o.tie || sit ? 'pants' : top === 'dress' ? 'dress' : fem ? ['pants', 'pants', 'skirt', 'shorts'][R(5, 4)] : ['pants', 'pants', 'pants', 'shorts'][R(5, 4)];
  const bare = !o.warm && !work && (top === 'tee' || top === 'stripes' || top === 'dress');
  const sleeve = o.vest && !o.warm ? toneRamp(hex('#4a5672')) : cloth;
  const shoes = toneRamp(hex(work ? '#4a3526' : ['#e9edf2', '#3a2a20', '#8c3b2e', '#2b3242', '#d9dde4'][R(6, 5)]));

  const cx = width >> 1;
  const legH = o.child ? 6 : 10;
  const bodyH = o.child ? 7 : 9;
  const foot = FIG.FOOT + (p.dy || 0);
  const crouch = sit ? 0 : p.crouch || 0;
  const hip = foot - legH + crouch - (p.bob || 0);
  const chest = hip - bodyH + (p.sink || 0);
  const at = { cx, chest, hip, foot, bodyH };
  const boxed = o.carry === 'box' && !sit;

  // --- piernas: cadera, rodilla y tobillo -----------------------------------
  const shoe = (x, y, t) => {
    g.rect(x, y, 3, 1, t[3]);
    g.set(x + 2, y, t[2]);
    g.rect(x, y + 1, 4, 1, t[1]);
    g.set(x + 3, y + 1, t[2]);
  };
  const leg = (x, off, lift, t) => {
    const iso = Math.round(off * 0.34) * (o.back ? -1 : 1); // el pie de delante cae más abajo en la pantalla
    const ankle = foot - 2 - lift + iso;
    const n = Math.max(1, ankle - hip);
    const mid = n * 0.52;
    const bend = (lift ? 1.6 : off > 1 ? 0.8 : 0) + (crouch ? crouch * 0.55 : 0);
    const cut = bottom === 'pants' ? n + 1 : bottom === 'shorts' ? mid + 0.5 : 0;
    for (let j = 0; j < n; j++) {
      const q = j < mid ? j / mid : (n - j) / (n - mid);
      const xx = Math.round(x + (off * j) / n + bend * q);
      const c = j < cut ? t : t === far ? skin.map((s) => shade(s, 0.82)) : skin;
      g.set(xx, hip + j, c[3]);
      g.set(xx + 1, hip + j, c[2]);
      g.set(xx + 2, hip + j, c[1]);
      if (j === Math.round(mid) && t !== far && j < cut) g.set(xx + 1, hip + j, c[3]); // brillo de la rodilla
      if (j === Math.floor(cut) - 1 && bottom === 'shorts') g.rect(xx, hip + j, 3, 1, c[1]);
      if (j === n - 1 && j < cut) g.rect(xx, hip + j, 3, 1, c[1]);
    }
    shoe(Math.round(x + off), ankle, t === far ? shoes.map((c) => shade(c, 0.75)) : shoes);
  };
  if (sit) {
    const y = hip - 1;
    if (o.back) {
      g.rect(cx - 4, y, 9, 4, pants[1]);
      g.rect(cx - 4, y, 7, 2, pants[2]);
      leg(cx - 2, 0, 0, far);
      g.rect(cx - 4, y, 9, 4, pants[1]);
      g.rect(cx - 4, y, 7, 2, pants[2]);
    } else {
      for (let j = 0; j < legH - 4; j++) g.rect(cx + 5, hip + 1 + j, 2, 1, far[2]); // pierna lejana
      g.rect(cx + 5, foot - 3, 4, 1, shade(shoes[2], 0.75));
      g.rect(cx - 4, y, 9, 3, pants[2]);
      g.rect(cx - 1, hip, 7, 3, pants[2]);
      g.rect(cx - 2, y, 8, 1, pants[3]);
      g.rect(cx - 3, hip + 2, 8, 1, pants[1]);
      for (let j = 0; j < legH - 5; j++) { g.set(cx + 2, hip + 3 + j, pants[3]); g.set(cx + 3, hip + 3 + j, pants[2]); g.set(cx + 4, hip + 3 + j, pants[1]); }
      shoe(cx + 2, foot - 2, shoes);
    }
  } else {
    const [a, b] = p.legs || [[0, 0], [0, 0]];
    leg(cx + 1, a[0], a[1] + (!p.legs && o.step !== false && !o.back ? 1 : 0), far);
    leg(cx - 3, b[0], b[1], pants);
    if (bottom === 'skirt' || bottom === 'dress') {
      const t = bottom === 'dress' ? cloth : pants;
      const n = o.child ? 3 : bottom === 'dress' ? 6 : 5;
      const sway = Math.round((b[0] || 0) * 0.3);
      for (let j = 0; j < n; j++) {
        const w = 4 + (j > 1 ? 1 : 0);
        const dx = j > 2 ? sway : 0;
        for (let i = -w; i <= w; i++) g.set(cx + i + dx, hip + j, t[i < -w + 1 ? 3 : i > w - 2 ? 1 : (i + 9 + (j > 2 ? sway : 0)) % 4 === 0 ? 1 : 2]);
      }
      g.rect(cx - 5 + sway, hip + n - 1, 11, 1, t[1]);
    }
  }

  // --- tronco ----------------------------------------------------------------
  const rows = hip - chest;
  const torso = () => {
    for (let j = 0; j < rows; j++) {
      const waist = j >= rows - 4 && j < rows - 1;
      const w0 = j === 0 ? 3 : waist && fem ? 3 : 4;
      const w1 = j === 0 ? 3 : waist ? 3 : 4;
      for (let i = -w0; i <= w1; i++) {
        let v = i <= -w0 + 1 ? 3 : i >= w1 - 1 ? 1 : 2;
        if (i === w1 && j > 1) v = 0;
        if (j === 1 && i < 1) v = Math.min(4, v + 1);
        if (waist && i === -1 && j % 2) v = 1; // pliegues
        g.set(cx + i, chest + j, cloth[v]);
      }
    }
    const row = (y, x0, x1, c) => { for (let i = x0; i <= x1; i++) if (g.cells[(chest + y) * width + cx + i]) g.set(cx + i, chest + y, c); };
    if (top === 'stripes') for (let j = 2; j < rows - 1; j += 2) row(j, -3, 3, j % 4 === 0 ? cloth[4] : hex('#f4f1e8'));
    if (top === 'coat') {
      for (let j = 0; j < 4 && !sit; j++) for (let i = -4; i <= 4; i++) g.set(cx + i, hip + j, cloth[i < -2 ? 3 : i > 2 ? 0 : 2]);
      if (!o.back) for (let j = 2; j < rows + 3; j++) g.set(cx + 1, chest + j, j % 3 ? cloth[1] : cloth[4]);
    } else if (top !== 'dress') {
      row(rows - 1, -4, 4, work ? hex('#3a2a20') : pants[1]);
      if (!o.back && (work || top === 'shirt')) g.set(cx + 1, hip - 1, hex('#e8c25a')); // hebilla
    }
    if (o.vest) {
      const lime = hex('#f4f7a0');
      for (let j = 0; j < rows - 1; j++) { g.set(cx - 3, chest + j, lime); g.set(cx + 2, chest + j, lime); }
      row(rows - 4, -4, 4, hex('#e9eef5'));
      if (!o.back) for (let j = 1; j < rows - 1; j++) g.set(cx, chest + j, cloth[1]);
    }
    if (farmer) {
      for (let j = 0; j < rows; j++) { g.set(cx - 2, chest + j, pants[3]); g.set(cx + 2, chest + j, pants[1]); }
      for (let j = 3; j < rows; j++) for (let i = -2; i <= 2; i++) g.set(cx + i, chest + j, pants[i < 0 ? 3 : i > 1 ? 1 : 2]);
      if (!o.back) { g.set(cx - 2, chest + 3, hex('#e8c25a')); g.set(cx + 2, chest + 3, hex('#e8c25a')); g.rect(cx - 1, chest + 5, 3, 1, pants[1]); }
    }
    if (o.back) {
      if (top === 'hoodie') { g.rect(cx - 2, chest, 5, 2, cloth[1]); g.rect(cx - 1, chest + 2, 3, 1, cloth[1]); }
      return;
    }
    if (top === 'jacket') {
      const inner = toneRamp(hex(['#f1f0ea', '#e9d9a8', '#3b4458'][R(7, 3)]));
      for (let j = 0; j < rows - 1; j++) { g.set(cx, chest + j, inner[3]); g.set(cx + 1, chest + j, inner[2]); if (j < 3) g.set(cx - 1, chest + j, inner[3]); g.set(cx + 2, chest + j, cloth[0]); if (j >= 3) g.set(cx - 1, chest + j, cloth[1]); }
    } else if (top === 'suit') {
      for (let j = 0; j < 5; j++) for (let i = -1; i <= 1; i++) if (Math.abs(i) <= 2 - (j >> 1)) g.set(cx + i + 1, chest + j, hex('#f4f6fa'));
      g.rect(cx + 1, chest, 1, 5, hex(o.tie));
      g.set(cx + 1, chest + 4, shade(hex(o.tie), 0.7));
      for (let j = 5; j < rows - 1; j++) g.set(cx + 1, chest + j, cloth[0]);
    } else if (top === 'shirt') {
      g.set(cx - 1, chest, cloth[4]);
      g.set(cx + 3, chest, cloth[4]);
      for (let j = 2; j < rows - 1; j++) g.set(cx + 1, chest + j, j % 2 ? cloth[1] : cloth[4]);
    } else if (top === 'hoodie') {
      g.rect(cx - 2, chest, 6, 1, cloth[1]);
      g.set(cx, chest + 1, hex('#f4f1e8'));
      g.set(cx + 2, chest + 2, hex('#f4f1e8'));
      g.rect(cx - 1, chest + rows - 4, 4, 1, cloth[1]);
      g.rect(cx - 2, chest + rows - 3, 6, 1, cloth[1]);
    } else if (top === 'dress') {
      g.rect(cx - 3, hip - 2, 7, 1, cloth[0]);
    } else if (top === 'tee' && R(8, 3) === 0) {
      g.rect(cx - 1, chest + 3, 3, 2, cloth[4]); // dibujo de la camiseta
      g.set(cx + 1, chest + 4, cloth[1]);
    }
    if (top !== 'coat') { g.rect(cx, chest, 2, 1, skin[1]); if (bare || top === 'shirt') g.set(cx, chest + 1, skin[2]); }
    if (o.apron) {
      const t = toneRamp(hex(o.apron));
      g.set(cx - 2, chest + 1, t[2]);
      g.set(cx + 3, chest + 1, t[1]);
      const low = sit ? rows : rows + (o.child ? 2 : 4);
      for (let j = 3; j < low; j++) for (let i = -3; i <= 3; i++) g.set(cx + i, chest + j, t[i < -1 ? 3 : i > 1 ? 1 : 2]);
      g.rect(cx - 3, hip - 2, 7, 1, t[1]);
      g.rect(cx - 1, hip, 3, 1, t[0]);
    }
  };

  // --- brazos: hombro, codo y mano -------------------------------------------
  const arm = (side, to) => {
    const t = side < 0 ? sleeve : sleeve.map((c) => shade(c, 0.86));
    const sk = side < 0 ? skin : skin.map((c) => shade(c, 0.9));
    const k = o.child ? 0.8 : 1;
    const hang = !to || boxed;
    const sx = side < 0 ? cx - 6 : cx + 5;
    const sy = chest + 1;
    const hx = hang ? sx : cx + Math.round(to[0] * k);
    const hy = hang ? chest + bodyH - 1 : chest + Math.round(to[1] * k);
    const slack = hang || p.behind !== undefined ? 0.4 : Math.max(0, bodyH - Math.hypot(hx - sx, hy - sy)) * 0.3;
    const ex = (sx + hx) / 2 + side * slack;
    const ey = (sy + hy) / 2 + slack * 0.8;
    const mine = new Set();
    const put = (x, y, c) => { mine.add(y * width + x); g.set(x, y, c); };
    const n = Math.max(2, Math.round(Math.max(Math.abs(hx - sx), Math.abs(hy - sy), 5)));
    for (let i = 0; i <= n; i++) {
      const q = i / n;
      const [ax, ay, bx, by, r] = q < 0.5 ? [sx, sy, ex, ey, q * 2] : [ex, ey, hx, hy, q * 2 - 1];
      const x = Math.round(ax + (bx - ax) * r);
      const y = Math.round(ay + (by - ay) * r);
      const c = bare && q > 0.42 ? sk : t;
      const flat = Math.abs(bx - ax) > Math.abs(by - ay);
      put(x, y, c[3]);
      if (flat) put(x, y + 1, c[1]); else put(x + 1, y, c[1]);
      if (!flat && i === 0) put(x + 1, y, c[2]);
    }
    put(hx, hy, sk[3]);
    put(hx + 1, hy, sk[2]);
    put(hx, hy + 1, sk[2]);
    put(hx + 1, hy + 1, sk[1]);
    // sombra del brazo sobre el cuerpo
    for (const c of mine) for (const d of [1, width]) if (!mine.has(c + d) && g.cells[c + d]) g.cells[c + d] = shade(g.cells[c + d], 0.78);
  };
  const item = () => { if (p.item && !boxed) p.item(g, at); };
  const behind = o.back && (p.L || p.R || p.item);
  if (behind) { item(); arm(1, p.R); arm(-1, p.L); } // de espaldas, lo que tiene en las manos queda detrás del cuerpo
  if (!behind && p.behind) arm(1, p.R);
  torso();
  if (!behind) { if (!p.behind) arm(1, p.R); arm(-1, p.L); }
  if (o.pack && o.back) {
    const t = toneRamp(hex(o.pack));
    g.block(cx - 3, chest + 1, 7, 7, t[2]);
    g.rect(cx - 2, chest + 3, 5, 1, t[0]);
    g.rect(cx - 1, chest + 5, 3, 2, t[1]);
    g.set(cx, chest + 5, hex('#e8c25a'));
  } else if (o.pack) { g.rect(cx - 3, chest, 1, 5, toneRamp(hex(o.pack))[1]); g.rect(cx + 3, chest, 1, 5, toneRamp(hex(o.pack))[0]); }

  // --- cabeza ----------------------------------------------------------------
  const [hdx, hdy] = p.head || [0, 0];
  const hx = cx;
  const y0 = chest - 9 + hdy; // primera fila de la cara
  const stamp = (list, start, tones, from = -99) => list.forEach((line, r) => {
    if (start + r < from) return;
    const x0 = hx - ((line.length - 1) >> 1);
    [...line].forEach((ch, i) => { if (tones[ch]) g.set(x0 + i, y0 + start + r, tones[ch]); });
  });
  const hairTone = { h: hair[2], H: hair[3], k: hair[1], s: skin[2], d: skin[1] };
  const cuts = o.child ? KIDS[fem ? 1 : 0] : fem ? WOMEN : MEN;
  const cutName = o.crop ? 'buzz' : cuts[R(9, cuts.length)];
  const [start, cut] = CUTS[cutName];
  const under = hatKind ? 2 : -99; // con sombrero solo asoma el pelo de los lados
  if (o.back) {
    if (cutName === 'bald') { stamp(FACE.slice(0, 8), 0, { l: skin[3], s: skin[2], d: skin[1] }); stamp(['hhhhhhhhk', '.hhhhhkk.'], 5, hairTone); } else {
      if (cutName === 'afro' || cutName === 'bun') stamp(cut.map((l) => l.replace(/(?<=[hHk]+)\.+(?=[hHk])/g, (m) => 'h'.repeat(m.length))), start, hairTone, under);
      if (o.crop) { // rapado: solo asoma la nuca bajo el casco
        const steel = toneRamp(hex(o.hat || '#4d5a34'));
        stamp(['332222111', '322222111', '.2221111.'], 3, { 1: steel[0], 2: steel[1], 3: steel[2] });
        stamp(['..lsssd..', '..lsssd..'], 6, { l: skin[3], s: skin[2], d: skin[1] });
      }
      else stamp(cutName === 'buzz' ? NAPE.map((l) => l.replace(/H/g, 'h')) : NAPE, 0, hairTone, under);
      stamp(['..hhhhh..'], -1, hairTone, under);
      if (['long', 'waves'].includes(cutName)) stamp(['hhHhhhhkk', 'hhHhhhkhk', '.hHhhhkk.', '..hhhkk..'], 7, hairTone);
      if (cutName === 'pony') stamp(['...dkd...', '...hHk...', '..hHhhk..', '..hHhhk..', '...hhk...', '...hk....'], 3, { ...hairTone, d: hex('#d9542c') });
    }
  } else {
    if (cutName === 'pony') stamp(['kh.......', 'hHk......', 'hHk......', 'hhk......', '.hk......'].map((l) => l + '......'), 3, hairTone);
    stamp(FACE, 0, { l: skin[3], s: skin[2], d: skin[1] });
    const eye = p.blink ? null : INK;
    const fx = hx + hdx;
    for (const x of [fx - 1, fx + 2]) {
      if (eye) { g.set(x, y0 + 4, eye); g.set(x, y0 + 5, mix(eye, skin[2], 0.12)); } else g.set(x, y0 + 5, skin[0]);
    }
    if (fem && eye) { g.set(fx - 2, y0 + 4, mix(INK, skin[1], 0.45)); g.set(fx + 3, y0 + 4, mix(INK, skin[1], 0.45)); } // pestañas
    g.set(fx + 1, y0 + 5, skin[1]); // nariz
    g.set(hx - 2, y0 + 6, mix(skin[2], hex('#e0584a'), 0.3)); // mejillas
    g.set(hx + 3, y0 + 6, mix(skin[1], hex('#e0584a'), 0.3));
    if (p.mouth) g.rect(fx, y0 + 7, 2, 1, hex('#7a2f2a'));
    else g.rect(fx, y0 + 7, 2, 1, fem ? hex('#b8483f') : skin[0]);
    if (!fem && !o.child && R(10, 4) === 0) { // barba
      stamp(['.k.....k.', '.hh...hk.', '..hhhhk..'], 6, hairTone);
      g.rect(fx, y0 + 7, 2, 1, p.mouth ? hex('#7a2f2a') : hair[1]);
    }
    if (!o.child && (o.old || R(11, 6) === 0)) { // gafas
      const rim = hex('#2b3242');
      g.rect(fx - 2, y0 + 4, 6, 1, rim);
      for (const x of [fx - 2, fx, fx + 3]) g.set(x, y0 + 5, mix(rim, skin[2], 0.35));
    }
    stamp(cut, start, hairTone, under);
    if (p.mask) { g.block(hx - 3, y0 + 2, 8, 7, C.dark); g.rect(hx - 1, y0 + 4, 5, 2, C.screen); g.set(hx, y0 + 4, C.paper); }
  }
  if (hatKind) {
    const t = hatKind === 'foil' ? FOIL : toneRamp(hex(o.hat));
    const [from, art] = HAT_ART[hatKind];
    const flip = o.back ? art.map((l) => (hatKind === 'cap' || hatKind === 'helmet' ? l.replace(/1+(\.*)$/, (m) => '.'.repeat(m.length)) : hatKind === 'plate' && /^\.+b/.test(l) && !l.includes('*') ? '' : l.replace('*', 'b'))) : art;
    stamp(flip, from + 1, { 1: t[1], 2: t[2], 3: t[3], 4: t[4], b: hatKind === 'wool' ? t[0] : hatKind === 'plate' ? hex('#10182e') : hex('#7a4a2a'), '*': hex('#f6c62c') });
  }
  if (o.warm) { // bufanda
    const t = toneRamp(hex(['#ef4444', '#f59e0b', '#22a35a', '#e11d48', '#f1f0ea'][R(12, 5)]));
    g.rect(cx - 3, chest - 1, 7, 2, t[2]);
    g.rect(cx - 3, chest - 1, 3, 1, t[3]);
    g.rect(cx + 2, chest, 2, 1, t[1]);
    if (!o.back) { g.rect(cx - 2, chest + 1, 2, 4, t[2]); g.rect(cx - 2, chest + 4, 2, 1, t[1]); }
  }
  if (!o.back) item();

  // --- lo que lleva consigo --------------------------------------------------
  if (o.carry === 'box' && !o.back) {
    g.block(cx - 6, chest + 4, 13, 6, C.box);
    g.rect(cx - 6, chest + 4, 13, 2, C.boxTop);
    g.rect(cx, chest + 4, 2, 6, hex('#e6c08a')); // cinta
    g.rect(cx - 4, chest + 7, 3, 2, hex('#8a5f2c'));
    g.rect(cx - 7, chest + 6, 2, 2, skin[3]);
    g.rect(cx + 6, chest + 6, 2, 2, skin[1]);
  } else if (o.carry === 'box') {
    g.block(cx - 7, chest + 4, 2, 5, C.box); // de espaldas la caja asoma a los lados
    g.block(cx + 6, chest + 4, 2, 5, C.box);
  } else if (o.carry === 'bag') {
    const t = toneRamp(hex(['#c99a55', '#e9e4d8', '#c2447c', '#3f9a63'][R(13, 4)]));
    g.rect(cx + 6, hip - 1, 1, 2, t[0]);
    g.rect(cx + 8, hip - 1, 1, 2, t[0]);
    g.rect(cx + 5, hip + 1, 5, 6, t[2]);
    g.rect(cx + 5, hip + 1, 1, 6, t[3]);
    g.rect(cx + 9, hip + 1, 1, 6, t[1]);
    g.rect(cx + 6, hip + 3, 3, 2, t[4]);
    if (R(13, 4) === 0) { g.set(cx + 6, hip, hex('#3f9a63')); g.set(cx + 8, hip, hex('#e2483b')); }
  } else if (o.carry === 'case') {
    g.block(cx + 4, hip, 7, 5, hex('#5b3a24'));
    g.rect(cx + 6, hip - 1, 3, 1, hex('#2b1b10'));
    g.rect(cx + 4, hip + 2, 7, 1, hex('#3a2415'));
    g.set(cx + 7, hip + 2, hex('#e8c25a'));
  } else if (o.carry === 'luggage') { // maleta grande, con correas y cantoneras
    const t = toneRamp(hex(['#f0b429', '#e23d3d', '#23b5d3', '#f0702c'][o.trunk === undefined ? R(14, 4) : o.trunk]));
    const [x, y] = [cx + 6, foot - 10];
    g.rect(x + 2, y - 3, 5, 1, t[0]);
    g.rect(x + 2, y - 2, 1, 2, t[0]);
    g.rect(x + 6, y - 2, 1, 2, t[0]);
    g.rect(x, y, 9, 9, t[2]);
    g.rect(x, y, 9, 1, t[3]);
    g.rect(x, y, 1, 9, t[3]);
    g.rect(x + 8, y, 1, 9, t[1]);
    g.rect(x, y + 8, 9, 1, t[1]);
    for (const k of [2, 6]) { g.rect(x + k, y, 1, 9, hex('#f0dcae')); g.set(x + k, y + 4, hex('#7a5a2a')); }
    g.rect(x + 1, y + 9, 2, 1, hex('#1f2530'));
    g.rect(x + 6, y + 9, 2, 1, hex('#1f2530'));
  }
  return g;
}

/** Píxeles RGBA de una figura, con contorno, suavizado y su sombra en el suelo. */
export function figurePixels(o, act, f) {
  const g = drawFigure(o, act, f);
  g.ink();
  const { W, H, FOOT } = FIG;
  const data = new Uint8ClampedArray(W * H * 4);
  const cx = W >> 1;
  const rx = o.child ? 6 : 8;
  for (let j = -4; j <= 1; j++) for (let i = -rx; i <= rx; i++) {
    if ((i / rx) ** 2 + (j / (rx / 2)) ** 2 <= 1) data.set([INK[0], INK[1], INK[2], 76], ((FOOT + j) * W + cx + i) * 4);
  }
  for (const [x, y, c] of g.aa) data.set([c[0], c[1], c[2], 115], (y * W + x) * 4);
  for (let i = 0; i < g.cells.length; i++) if (g.cells[i]) data.set([g.cells[i][0], g.cells[i][1], g.cells[i][2], 255], i * 4);
  return data;
}

// ---------------------------------------------------------------------------
// Bocadillos y pelota
// ---------------------------------------------------------------------------

const ICONS = {
  talk0: ['.......', '.......', '.......', 'k.....', '.......'],
  talk1: ['.......', '.......', '.......', 'k..k...', '.......'],
  talk2: ['.......', '.......', '.......', 'k..k..k', '.......'],
  coin: ['..yyy..', '.yyoyy.', '.yoyyy.', '.yyoyy.', '..yyy..'],
  heart: ['.rr.rr.', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  note: ['...bbb.', '...b.b.', '...b.b.', '.bbb.bb', '.bb..bb'],
  idea: ['..yyy..', '.yyyyy.', '..yyy..', '..kkk..', '...k...'],
  work: ['.g...g.', '.ggggg.', '...g...', '...g...', '...g...'],
  health: ['...g...', '...g...', '.ggggg.', '...g...', '...g...'],
  alert: ['..rrr..', '..rrr..', '...r...', '.......', '...r...'],
  star: ['...o...', '.ooooo.', '..ooo..', '.oo.oo.', '.o...o.'],
};
const INKS = { k: '#334155', y: '#f6c62c', o: '#e8962a', r: '#ef4458', b: '#3b6fc4', g: '#2f9e6a' };
export const EMOTES = Object.keys(ICONS);

/** Bocadillo blanco con su dibujo dentro (13×12 píxeles reales, el pico abajo). */
export function emotePixels(kind) {
  const W = 13;
  const H = 12;
  const data = new Uint8ClampedArray(W * H * 4);
  const put = (x, y, c) => data.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
  const alarm = kind === 'alert'; // en rojo entero, que se vea en el móvil
  const edge = hex(alarm ? '#6b1220' : '#475569');
  const paper = hex(alarm ? '#e5303f' : '#ffffff');
  for (let y = 0; y < 9; y++) for (let x = 0; x < W; x++) {
    const cut = (x === 0 || x === W - 1) && (y === 0 || y === 8);
    if (cut) continue;
    put(x, y, x === 0 || x === W - 1 || y === 0 || y === 8 ? edge : paper);
  }
  put(5, 8, paper); put(6, 8, paper);
  put(4, 9, edge); put(5, 9, paper); put(6, 9, edge);
  put(5, 10, edge);
  ICONS[kind].forEach((row, y) => [...row].forEach((ch, x) => { if (INKS[ch]) put(x + 3, y + 2, hex(alarm ? '#ffffff' : INKS[ch])); }));
  return { w: W, h: H, data };
}

/** Pelota de 7 píxeles: de fútbol o de baloncesto. */
export function ballPixels(kind) {
  const g = stencil(9, 9);
  g.oval(4, 4, 3, 3, hex(kind === 'soccer' ? '#f4f6fa' : '#e8772e'));
  if (kind === 'soccer') for (const [x, y] of [[4, 4], [2, 3], [6, 3], [5, 6]]) g.set(x, y, hex('#334155'));
  else { g.rect(1, 4, 7, 1, hex('#8a3f14')); g.rect(4, 1, 1, 7, hex('#8a3f14')); }
  g.ink();
  const data = new Uint8ClampedArray(81 * 4);
  g.cells.forEach((c, i) => { if (c) data.set([c[0], c[1], c[2], 255], i * 4); });
  return { w: 9, h: 9, data };
}
