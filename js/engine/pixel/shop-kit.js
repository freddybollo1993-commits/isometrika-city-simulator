/**
 * PIEZAS DE COMERCIO CON VOLUMEN (sobre mesh-kit.js y arch-kit.js)
 * Escaparates con su género detrás del cristal, rótulos con letras, persianas, cajones de fruta, puestos,
 * guirnaldas de bombillas, farolas, vallas y la maquinaria de las azoteas. Mismas medidas que arch-kit.js:
 * casillas, con una persona de 0,34; `side` es la pared ('f' mira a la calle, 'l' al costado) y `w` dónde está.
 */

import { hash, noise, ramp7 } from './mesh-kit.js';
import { FONT, textWidth } from './lot-kit.js';

const fr = (v) => v - Math.floor(v);
const { sin, cos, PI, min, max, abs, floor, hypot, round } = Math;

const GLOW = ramp7(['#8a4a1c', '#b8692a', '#dd933c', '#f5b94a', '#fbd06a', '#fde68a', '#fff6c2']);
const SKY = ramp7(['#1d3350', '#2c5278', '#4579a6', '#6fa6cf', '#9fcbe8', '#cfe8f7', '#ffffff']);
const DARK = ramp7(['#101725', '#182234', '#223049', '#2d3f5e', '#3d5478', '#56719a', '#7f9cc2']);
/** Género: colores de cada clase de mercancía. */
export const GOODS = {
  fruit: ['#e5462f', '#f4912e', '#f6c62c', '#7fb83a', '#c8324f', '#8a4fae'],
  greens: ['#4f9f48', '#86bf45', '#e5462f', '#7b4a9c', '#f4912e', '#dfe7c2'],
  bread: ['#d99a4e', '#c47f38', '#e6b566', '#b56c2c', '#efcf8f'],
  cakes: ['#f6c3d2', '#fff2dc', '#9a5a34', '#f4912e', '#e05a72'],
  flowers: ['#f0506a', '#ff9ac0', '#ffd23f', '#c084fc', '#ffffff', '#ff8a3c'],
  books: ['#c2473d', '#3f6fae', '#e0b040', '#4c8a5a', '#e8dcc4', '#7b4a8c', '#2f4a5f'],
  fish: ['#a9c4d6', '#d8e6ee', '#f0a08a', '#7f9fb8', '#e9eef2'],
  cans: ['#e5462f', '#2f7fd0', '#f6c62c', '#3f9a55', '#f2f4f6', '#f4912e'],
};
const ROUND = new Set(['fruit', 'greens', 'flowers', 'cakes']);

export function createShopKit(c) {
  const { m, A, night, lit, seed, S, look } = c;
  const { mat, box, poly, tube, ball, path, at, turn, onWall, group, lamp } = m;
  const { px, iron } = A;
  const far = S < 4;
  const fine = S >= 8;
  const ramps = (list) => list.map((q) => ramp7(q));
  let serial = 0;
  const R = (k, s = 0) => hash(k, s, seed + 700);

  /** Material de género a granel visto en un plano: piezas redondas de tamaño r apiladas. */
  const heap = (kind, r = 0.022, pick = null) => {
    const list = ramps(pick || GOODS[kind]);
    const key = ++serial;
    return mat('#c98a3c', (q) => {
      const row = floor(q.b / (r * 1.7));
      const x = q.a / (r * 2) + (row & 1) * 0.5;
      const k = floor(x);
      const [dx, dy] = [(fr(x) - 0.5) * 2, (fr(q.b / (r * 1.7)) - 0.5) * 2];
      const d = hypot(dx, dy);
      q.r = list[pick && pick.length === 1 ? 0 : floor(hash(k, row, key) * list.length)];
      q.s = d > 1.02 ? -1.9 : (dy - dx) * 0.55 + (d < 0.35 ? 0.5 : 0) + (hash(k, row, 5) - 0.5) * 0.5;
    }, { edge: 0.5, snow: 0.4 });
  };

  // ---- escaparate ----
  /** Lo que se ve por un escaparate de w × h: estantes con género, mostrador y lámparas. */
  const display = (w, h, kind = 'goods', q = {}) => {
    const key = ++serial;
    const list = ramps(GOODS[kind] || GOODS.cans);
    const [back, board, dark, plant] = ramps([q.back || '#e2c08c', '#8a5a34', '#5d3a26', '#4c9a4a']);
    const rows = max(2, round(h / 0.105));
    const sh = h / rows;
    const round2 = ROUND.has(kind);
    const on = lit;
    return mat('#6fa6cf', (p) => {
      const { a, b } = p;
      const set = (r, v) => { p.r = r; if (on) p.e = v + 1.4; else p.t = night ? max(0, v - 2) : v; };
      if (night && !on) { p.r = DARK; p.t = 1 + (fr((a + b * 0.8) * 5) < 0.2 ? 1 : 0); return; }
      const d = fr((a * 0.85 + b * 0.8) * (w > 0.9 ? 1 : w > 0.4 ? 1.7 : 2.6) + R(key, 5));
      if (!on && ((d > 0.22 && d < 0.27) || (d > 0.33 && d < 0.35))) { p.r = SKY; p.t = b > h * 0.5 ? 4.6 : 4; return; }
      if (kind === 'cafe') { // barra, lámparas colgadas y gente al fondo
        const k = fr((a + 0.06) / 0.17) - 0.5;
        if (b > h * 0.72 && abs(k) * 0.17 < 0.006) { set(dark, 2); return; }
        if (b < h * 0.72 && b > h * 0.56 && abs(k) * 0.17 < 0.014 + (h * 0.72 - b) * 0.45) { p.r = GLOW; if (on) p.e = 6; else p.t = 4.8; return; }
        if (b < h * 0.3) { const e = fr(a / 0.07); set(board, b > h * 0.27 ? 4 : e < 0.12 ? 1.2 : 2.3); return; }
        const n = floor((a + R(key, 2) * 0.1) / 0.21);
        const x = a - (n + 0.5) * 0.21 + R(key, 2) * 0.1;
        if (hash(n, key, 3) < 0.55) { const t = b - h * 0.3; if (hypot(x, t - 0.115) < 0.03) { set(ramp7(['#e9b48a', '#a8714a', '#f3c49c'][n & 1 ? 0 : 2]), 3.2); return; } if (t < 0.09 && abs(x) < 0.042) { set(list[floor(hash(n, 4, key) * list.length)], 2.8); return; } }
        if (b > h * 0.5 && b < h * 0.56) { set(dark, 2.2); return; }
        if (b > h * 0.56 && b < h * 0.66 && fr(a / 0.03) > 0.3) { set(list[floor(hash(floor(a / 0.03), 8, key) * list.length)], 3); return; }
        set(back, fr(a / 0.09) < 0.1 ? 1.7 : 2.3); return;
      }
      if (kind === 'office') { // mesas con pantallas, persianas y luz de techo
        const n = floor(a / 0.2);
        const x = a - (n + 0.5) * 0.2;
        const r2 = hash(n, key, 3);
        if (b > h * 0.9) { p.r = GLOW; if (on) p.e = 6; else p.t = 4; return; }
        if (r2 < 0.3 && b > h * 0.45) { set(ramp7('#dfe6ea'), fr(b / 0.022) < 0.3 ? 2.4 : 3.6); return; }
        if (b < h * 0.3) { set(ramp7('#8f7a62'), b > h * 0.26 ? 4 : abs(x) < 0.07 ? 1.6 : 2.3); return; }
        if (abs(x - 0.02) < 0.04 && b < h * 0.3 + 0.06) { set(ramp7('#3f8fd0'), abs(x - 0.02) > 0.031 ? 1 : 4.2); return; }
        if (r2 > 0.55 && hypot(x + 0.055, b - h * 0.3 - 0.07) < 0.024) { set(ramp7(r2 > 0.8 ? '#a8714a' : '#e9b48a'), 3.2); return; }
        if (r2 > 0.55 && abs(x + 0.055) < 0.035 && b < h * 0.3 + 0.05) { set(list[floor(r2 * 30) % list.length], 2.8); return; }
        set(ramp7('#c9d3da'), fr(a / 0.4) < 0.03 ? 1.6 : 2.5); return;
      }
      const row = floor(b / sh);
      const z = b - row * sh;
      const e = lineOf(0.012);
      if (z < e) { set(board, 3.4); return; }
      if (z > sh - e * 0.9) { set(dark, 1.4); return; }
      const t = (z - e) / (sh - e * 2);
      const iw = round2 ? sh * 0.55 : kind === 'books' ? 0.018 : kind === 'bread' ? 0.075 : 0.034;
      const x = a / iw + hash(row, 6, key) * 3;
      const n = floor(x);
      const u = fr(x) - 0.5;
      const r = list[floor(hash(n, row, key) * list.length)];
      if (round2) {
        const top = t > 0.55;
        const u2 = top ? fr(x + 0.5) - 0.5 : u;
        const d2 = hypot(u2 * 2, ((t - (top ? 0.72 : 0.28)) / 0.34));
        if (d2 < 1) { set(top ? list[floor(hash(floor(x + 0.5), row + 9, key) * list.length)] : r, 3.3 + (t - u2) * 0.8 - (d2 > 0.75 ? 0.8 : 0)); return; }
        if (kind === 'flowers') { set(plant, 2 + hash(floor(a / 0.012), floor(b / 0.012), key) * 1.6); return; }
      } else if (kind === 'bread') { if (hypot(u * 2.2, (t - 0.34) / 0.38) < 1) { set(r, 3 + (t - 0.2) * 1.8 - (abs(fr(u * 4) - 0.5) < 0.1 ? 0.9 : 0)); return; } } else {
        const th = 0.55 + hash(n, row, 8) * 0.35;
        if (t < th && abs(u) < 0.44) { set(r, kind === 'books' ? 2.9 + (abs(t - 0.5) < 0.06 ? 1 : 0) : t > th * 0.3 && t < th * 0.65 ? 4.3 : 2.9); return; }
      }
      set(back, on ? 2.9 : 2.2);
    }, { pane: 1, edge: 0.3, snow: 0 });
  };
  const lineOf = (v) => max(v, px * 0.95);

  /** Escaparate en una pared, de a − W/2 a a + W/2. `q`: frame, sill (material del zócalo), cols, goods, transom. */
  const shopfront = (side, w, a, z, W, H, q = {}) => onWall(side, w, () => {
    const fm = q.frame || A.white;
    const [a0, a1, z1] = [a - W / 2, a + W / 2, z + H];
    if (c.o.closed) { roll(a0, a1, z, z1, q.shutter || '#9aa5b1'); return; }
    const g = display(W, H, q.goods, q);
    poly([[a0, 0.003, z], [a1, 0.003, z], [a1, 0.003, z1], [a0, 0.003, z1]], g, [[0, 0], [W, 0], [W, H], [0, H]], [0, 1, 0]);
    const t = q.thin || 0.014;
    group(() => { box(a0 - t, a0 + t * 0.4, 0, 0.022, z - t, z1 + t, fm); box(a1 - t * 0.4, a1 + t, 0, 0.022, z - t, z1 + t, fm); box(a0, a1, 0, 0.022, z1 - t * 0.4, z1 + t, fm); box(a0, a1, 0, 0.022, z - t, z + t * 0.4, fm); });
    const cols = q.cols || max(1, round(W / 0.24));
    for (let i = 1; i < cols; i++) { const x = a0 + (W * i) / cols; box(x - t * 0.4, x + t * 0.4, 0, 0.018, z, z1, fm); }
    if (q.transom) box(a0, a1, 0, 0.018, z + H * q.transom - t * 0.4, z + H * q.transom + t * 0.4, fm);
    if (q.sill) box(a0 - 0.03, a1 + 0.03, 0, 0.06, z - 0.032, z - 0.008, q.sill === true ? fm : q.sill);
    if (lit) for (let x = a0 + 0.12; x < a1; x += 0.3) lamp([x, 0.16, z + H * 0.3], 0.62, 1.7);
  });
  /** Persiana metálica bajada, dentro de onWall. */
  const roll = (a0, a1, z0, z1, color = '#9aa5b1') => {
    const h = 0.03;
    box(a0, a1, 0, 0.012, z0, z1, mat(color, (q) => { const g = fr(q.b / h); q.s = g < 0.2 ? -1.1 : g > 0.75 ? 0.5 : 0; }));
    box(a0 - 0.012, a1 + 0.012, 0, 0.04, z1 - 0.045, z1 + 0.01, mat(color));
  };
  const roller = (side, w, a, W, H, color = '#9aa5b1', q = {}) => onWall(side, w, () => {
    const [a0, a1] = [a - W / 2, a + W / 2];
    const z = q.z || 0;
    const fm = q.frame || mat('#4a5568');
    const open = q.open && !c.quiet ? q.open : 0;
    if (open) { // a medio subir: se ve el interior
      const on = lit;
      poly([[a0, 0.003, z], [a1, 0.003, z], [a1, 0.003, z + H], [a0, 0.003, z + H]], mat('#3a4250', (p) => { const t = p.b / H; const k = floor(p.a / 0.11); const g = fr(p.a / 0.11); if (t < 0.5 && hash(k, 3, seed) < 0.7 && g > 0.1) { p.r = ramp7(hash(k, 5, seed) < 0.5 ? '#b98a54' : '#6d7f95'); if (on) p.e = 4; else p.t = t > 0.42 ? 3.6 : 2.2; } else if (on) p.e = 3.4; else p.t = 1 + (fr(p.b / 0.13) < 0.08 ? 1.6 : 0); if (on) p.r = p.r === ramp7('#3a4250') ? ramp7('#a58a5c') : p.r; }, { edge: 0.3, snow: 0 }), [[0, 0], [W, 0], [W, H], [0, H]], [0, 1, 0]);
      roll(a0, a1, z + H * open, z + H, color);
      if (on) lamp([a, 0.2, z + H * 0.4], 0.8, 1.9);
    } else roll(a0, a1, z, z + H, color);
    const t = 0.026;
    box(a0 - t, a0, 0, 0.034, z, z + H + t, fm); box(a1, a1 + t, 0, 0.034, z, z + H + t, fm); box(a0 - t, a1 + t, 0, 0.05, z + H, z + H + t * 1.4, fm);
    if (q.stripes) for (const x of [a0 - t, a1]) box(x, x + t, 0.034, 0.037, z, z + H * 0.35, mat('#f2c230', (p) => { if (fr((p.a + p.b) / 0.07) < 0.45) p.r = ramp7('#2f3540'); }));
  });

  // ---- rótulos ----
  const flip = (side) => (side === 'f') === (c.front === 'u'); // hacia dónde se lee en esa cara
  const textMat = (side, text, a0, a1, z0, z1, { bg, ink = '#ffffff', glow = false, rim = null }) => {
    const [W, H] = [a1 - a0, z1 - z0];
    const cell = min((H * 0.62) / 5, (W * 0.86) / (textWidth(text, 1)));
    const tw = textWidth(text, cell);
    const ir = ramp7(ink);
    const rr = rim && ramp7(rim);
    const back = flip(side);
    return mat(bg, (q) => {
      const x = back ? a1 - q.a : q.a - a0;
      const y = z1 - q.b;
      const e = min(x, W - x, y, H - y);
      if (rr !== null && e < lineOf(0.011)) { q.r = rr; return; }
      const [i, j] = [(x - (W - tw) / 2) / cell, (y - (H - cell * 5) / 2) / cell];
      const n = floor(i / 4);
      const g = i >= 0 && j >= 0 && j < 5 && n < text.length && FONT[text[n]];
      const k = floor(i) - n * 4;
      if (g && k < 3 && g[floor(j) * 3 + k] === '1') { q.r = ir; if (glow && lit) q.e = 6; else if (!night) q.t = 5; } else if (glow && lit) q.e = 3;
    }, { edge: 0.7, snow: 0 });
  };
  /** Rótulo sobre la pared. `q`: bg, ink, rim, glow (encendido de noche), d (grosor). */
  const sign = (side, w, a, z0, W, H, text, q = {}) => {
    const d = q.d || 0.035;
    onWall(side, w, () => {
      const g = textMat(side, text, a - W / 2, a + W / 2, z0, z0 + H, { bg: '#7c2d12', ...q });
      box(a - W / 2, a + W / 2, 0, d, z0, z0 + H, mat(q.rim || q.bg || '#7c2d12'), { l: g, side: mat(q.rim || q.bg || '#7c2d12') });
      if (q.glow && lit) lamp([a, 0.2, z0], 0.6, 1.5);
    });
  };
  /** Banderola perpendicular a la pared con un dibujo: 'bread', 'book', 'flower', 'basket', 'cup', 'fish', 'plus'. */
  const blade = (side, w, a, z, icon, bg = '#f4ead2', k = 1) => onWall(side, w, () => {
    const [W, H] = [0.15 * k, 0.15 * k];
    tube([a, 0, z + H + 0.02], [a, 0.03 + W + 0.02, z + H + 0.02], 0.007, 0.007, iron, 5);
    for (const y of [0.05, 0.01 + W]) tube([a, y, z + H], [a, y, z + H + 0.02], 0.004, 0.004, iron, 4);
    const [ink, rim] = ramps(['#5d3a26', '#7a4a2c']);
    const g = mat(bg, (q) => {
      const x = (q.a - 0.03) / W - 0.5;
      const y = (q.b - z) / H - 0.5;
      if (max(abs(x), abs(y)) > 0.43) { q.r = rim; return; }
      if (lit) q.e = 4.6;
      const on2 = icon === 'bread' ? hypot(x * 2.6, y * 4.2) < 1 : icon === 'book' ? abs(y) < 0.2 && abs(x) < 0.3 && abs(x) > 0.025 : icon === 'flower' ? hypot(x, y) < 0.13 + 0.13 * abs(cos(Math.atan2(y, x) * 2.5)) : icon === 'basket' ? (y < 0.02 && y > -0.24 && abs(x) < 0.3 - (0.02 - y) * 0.35) || abs(hypot(x, y - 0.02) - 0.22) < 0.035 : icon === 'cup' ? (abs(x + 0.03) < 0.18 && y < 0.1 && y > -0.2) || (abs(hypot(x - 0.17, y + 0.04) - 0.09) < 0.03) : icon === 'fish' ? hypot((x + 0.05) * 3.2, y * 6) < 1 || (x > 0.18 && x < 0.34 && abs(y) < (x - 0.16) * 0.9) : abs(x) < 0.09 && abs(y) < 0.28 || abs(y) < 0.09 && abs(x) < 0.28;
      if (on2) { q.r = icon === 'plus' ? ramp7('#2f9a5a') : icon === 'bread' ? ramp7('#d99a4e') : icon === 'flower' ? ramp7('#e05a86') : ink; if (!lit) q.s -= 0.2; }
    }, { snow: 0 });
    box(a - 0.008, a + 0.008, 0.03, 0.03 + W, z, z + H, mat('#7a4a2c'));
    poly([[a + 0.009, 0.03, z], [a + 0.009, 0.03 + W, z], [a + 0.009, 0.03 + W, z + H], [a + 0.009, 0.03, z + H]], g, [[0.03, z], [0.03 + W, z], [0.03 + W, z + H], [0.03, z + H]], [1, 0, 0]);
  });

  // ---- género en la calle ----
  /** Cajón inclinado lleno, con la parte baja hacia +f ('f') o +l ('l'). */
  const crate = (f, l, z, W, D, kind, dir = 'f', rise = 0.07, pick = null) => at([f, l, z], () => {
    const wm = A.wood('#b07a45');
    const [h0, h1] = [0.05, 0.05 + rise];
    const t = 0.01;
    poly([[D, -W / 2, 0], [D, W / 2, 0], [D, W / 2, h0], [D, -W / 2, h0]], wm, null, [1, 0, 0]);
    poly([[0, W / 2, 0], [D, W / 2, 0], [D, W / 2, h0], [0, W / 2, h1]], wm, null, [0, 1, 0]);
    poly([[0, -W / 2, h1], [D, -W / 2, h0], [D, W / 2, h0], [0, W / 2, h1]], wm, null, [rise, 0, D]);
    poly([[t, -W / 2 + t, h1 + 0.008], [D - t, -W / 2 + t, h0 + 0.008], [D - t, W / 2 - t, h0 + 0.008], [t, W / 2 - t, h1 + 0.008]], heap(kind, 0.019, pick), [[0, D], [0, 0], [W, 0], [W, D]], [rise, 0, D]);
    if (!far) { const g = ramps(pick || GOODS[kind]); for (let i = 0; i < (fine ? 10 : 5); i++) { const [x, y] = [0.03 + R(i, serial) * (D - 0.06), (R(i, serial + 1) - 0.5) * (W - 0.05)]; ball([x, y, h1 - (rise * x) / D + 0.014], 0.018, mat(g[floor(R(i, serial + 2) * g.length)], null, { edge: 0.5 }), 4); } }
  }, dir === 'f' ? [1, 0, 0] : [0, 1, 0], dir === 'f' ? [0, 1, 0] : [1, 0, 0]);
  /** Expositor de madera con varios cajones, de l0 a l1 (o de f0 a f1 con dir 'l'), pegado a (f, l). */
  const stand = (f, l0, l1, kinds, dir = 'f', D = 0.17, tiers = 1) => {
    const n = kinds.length;
    const W = (l1 - l0) / n;
    const wm = A.wood('#8a5a34');
    for (let t = 0; t < tiers; t++) {
      const z = 0.07 + (tiers - 1 - t) * 0.085;
      const q = f + t * D * 0.86;
      if (dir === 'f') box(q + 0.01, q + D - 0.01, l0, l1, 0, z, wm); else box(l0, l1, q + 0.01, q + D - 0.01, 0, z, wm);
      kinds.forEach((k, i) => { const [name, ...pick] = [].concat(k); const mid = l0 + W * (i + 0.5); crate(...(dir === 'f' ? [q, mid] : [mid, q]), z, W - 0.012, D, name, dir, 0.06, pick.length ? [pick[t % pick.length]] : null); });
    }
  };
  /** Caja de madera suelta. */
  const chest = (f, l, z = 0, kind = null, s = 0.13, pick = null) => {
    const h = s * 0.62;
    const wm = mat('#b9834c', (q) => { const g = fr((q.b - z) / (h / 3)); q.s = g < 0.16 ? -1.5 : 0.1; });
    box(f - s / 2, f + s / 2, l - s / 2, l + s / 2, z, z + h, wm, { top: kind ? heap(kind, 0.019, pick) : A.wood('#c79a62') });
    if (kind && !far) { const g = ramps(pick || GOODS[kind]); for (let i = 0; i < 6; i++) ball([f + (R(i, serial) - 0.5) * s * 0.75, l + (R(i, serial + 3) - 0.5) * s * 0.75, z + h + 0.006], 0.019, mat(g[floor(R(i, serial + 2) * g.length)], null, { edge: 0.5 }), 4); }
  };
  const carton = (f, l, z, a, b, h, color = '#c79458') => box(f - a / 2, f + a / 2, l - b / 2, l + b / 2, z, z + h, mat(color, (q) => { if (q.nz > 0.5 ? abs(q.l - l) < 0.011 : false) q.s = 0.9; }));
  const pallet = (f, l, load = null, s = 0.3) => {
    const wm = A.wood('#b58a55');
    for (let i = 0; i < 5; i++) box(f - s / 2 + (i * s) / 5, f - s / 2 + (i * s) / 5 + s * 0.15, l - s / 2, l + s / 2, 0.03, 0.042, wm);
    for (const d of [-0.42, 0, 0.42]) box(f - s / 2, f + s / 2, l + d * s - 0.015, l + d * s + 0.015, 0, 0.03, wm);
    if (load) load(0.042);
  };
  const sack = (f, l, z = 0, color = '#d9c49a', k = 1) => { ball([f, l, z + 0.055 * k], [0.05 * k, 0.045 * k, 0.06 * k], mat(color, (q) => { q.s = noise(q.f * 50, q.l * 50, 4) > 0.7 ? -0.5 : 0; }), 6); ball([f, l, z + 0.118 * k], [0.018 * k, 0.018 * k, 0.016 * k], mat(color), 4); };
  const barrel = (f, l, z = 0, k = 1, color = '#9a6236') => { const w = A.planks(color, 0.03); const hoop = A.metal('#4a5262'); tube([f, l, z], [f, l, z + 0.075 * k], 0.05 * k, 0.062 * k, w, 12); tube([f, l, z + 0.075 * k], [f, l, z + 0.15 * k], 0.062 * k, 0.05 * k, w, 12, true, A.wood('#b58a55')); for (const q of [0.03, 0.11]) tube([f, l, z + q * k], [f, l, z + (q + 0.012) * k], 0.061 * k, 0.062 * k, hoop, 12, false); };
  /** Pizarra de caballete. */
  const easel = (f, l, a = 0) => turn([f, l, 0], a, () => {
    const wm = A.wood('#8a5a34');
    const bm = mat('#2a3330', (q) => { const r = floor((q.b - 0.04) / 0.024); const g = fr((q.b - 0.04) / 0.024); q.s = -0.4; if (q.b > 0.15 && q.b < 0.17 && abs(q.a) < 0.03) q.r = ramp7('#f6c62c'); else if (r >= 0 && r < 4 && g > 0.35 && g < 0.7 && abs(q.a) < 0.022 + 0.02 * hash(r, 2, seed) && fr(q.a * 70) > 0.3) { q.r = ramp7('#f4f1e6'); q.s = 0.4; } });
    poly([[0.045, -0.055, 0.015], [0.045, 0.055, 0.015], [0.005, 0.055, 0.19], [0.005, -0.055, 0.19]], bm, [[-0.055, 0.015], [0.055, 0.015], [0.055, 0.19], [-0.055, 0.19]], [0.175, 0, 0.04]);
    for (const s of [-0.06, 0.06]) { tube([0.048, s, 0], [0.004, s, 0.2], 0.007, 0.007, wm, 4); tube([-0.045, s, 0], [0.004, s, 0.2], 0.007, 0.007, wm, 4); }
    tube([0.004, -0.06, 0.198], [0.004, 0.06, 0.198], 0.008, 0.008, wm, 4);
  });
  const stool = (f, l, z = 0, color = '#c2473d', h = 0.12) => { tube([f, l, z], [f, l, z + h], 0.008, 0.008, iron, 5); tube([f, l, z], [f, l, z + 0.01], 0.034, 0.03, iron, 8); tube([f, l, z + h], [f, l, z + h + 0.02], 0.036, 0.036, mat(color), 9); };
  /** Mesa puesta con sus sillas; `who`: colores de camisa de quien está sentado. */
  const diner = (f, l, q = {}) => {
    const z = q.z || 0;
    A.table(f, l, q.r || 0.085, q.wood || '#a9743f', z);
    ball([f + 0.02, l - 0.02, z + 0.155], [0.014, 0.014, 0.012], A.white, 4);
    ball([f - 0.03, l + 0.025, z + 0.155], [0.014, 0.014, 0.012], A.white, 4);
    const d = q.d || 0.17;
    const list = q.axis === 'f' ? [[d, 0, PI], [-d, 0, 0]] : [[0, d, -PI / 2], [0, -d, PI / 2]];
    list.forEach(([a, b, t], i) => { A.chair(f + a, l + b, t, q.chair || '#a9743f', z); if (q.who && q.who[i]) c.person(f + a, l + b, { seed: i * 3 + 1 + (q.seed || 0), shirt: q.who[i], sit: true, mirror: i === 1, shade: false }, z + 0.02); });
    if (q.parasol && !(look.snow > 0.3)) A.parasol(f, l, q.parasol, 0.4, q.pr || 0.23); else if (q.parasol) { tube([f, l, 0], [f, l, 0.44], 0.007, 0.007, A.white, 5); tube([f, l, 0.2], [f, l, 0.44], 0.035, 0.008, mat(q.parasol[0]), 7); }
    if (lit) lamp([f, l, z + 0.2], 0.4, 1.2);
  };

  // ---- luces de calle ----
  /** Guirnalda de bombillas de p a q ([f, l, z]) que cae `sag` en el centro. */
  const bulbs = (p, q, sag = 0.08, colors = null) => {
    const L = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const n = max(3, round(L / 0.1));
    const on = lit;
    const P = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t)];
    const wire = mat('#2f3540', null, { edge: 0, noShadow: 1 });
    group(() => { for (let i = 0; i < n; i++) tube(P(i / n), P((i + 1) / n), 0.0035, 0.0035, wire, 3, false); });
    for (let i = 1; i < n; i++) { const b = P(i / n); ball([b[0], b[1], b[2] - 0.016], 0.0135, mat(on ? GLOW : colors ? colors[i % colors.length] : '#fbe7a8', (k) => { if (on) k.e = 6; }, { edge: 0.4, noShadow: 1, snow: 0 }), 4); if (on && i % 3 === 1) lamp([b[0], b[1], b[2] - 0.05], 0.55, 1.1); }
  };
  /** Reloj redondo en una pared. */
  const clock = (side, w, a, z, r, rim = '#3b4658') => onWall(side, w, () => {
    tube([a, 0, z], [a, 0.02, z], r * 1.14, r * 1.14, mat(rim), 18);
    tube([a, 0.02, z], [a, 0.026, z], r, r, mat(lit ? '#f2dca8' : '#ece3cc', (q) => {
      const d = hypot(q.a, q.b) / r;
      const t = Math.atan2(q.b, q.a);
      if (lit) q.e = 4.7 - d * 0.5;
      const hand = (ang, len, w2) => { const x = q.a * cos(ang) + q.b * sin(ang); const y = -q.a * sin(ang) + q.b * cos(ang); return x > -0.1 * r && x < len * r && abs(y) < max(w2 * r, px * 0.6); };
      if (hand(0.52, 0.74, 0.06) || hand(2.2, 0.5, 0.085) || (d > 0.74 && abs(fr((t / (2 * PI)) * 12 + 0.5) - 0.5) < 0.09)) { q.r = ramp7('#2b3340'); q.s = -1; if (lit) q.e = 0.6; }
    }, { snow: 0 }), 18);
    if (lit) lamp([a, 0.12, z], 0.5, 1.4);
  });
  /** Puesto de mercado: postes, tablero con cajones y toldo a dos aguas. `kinds`: género de los cajones. */
  const booth = (f, l, [c0, c1], kinds, q = {}) => turn([f, l, 0], q.turn || 0, () => {
    const W = q.W || 0.56;
    const D = q.D || 0.34;
    const wm = A.wood('#a8713f');
    const [h0, h1] = [0.44, 0.58];
    for (const x of [-D / 2, D / 2]) for (const y of [-W / 2, W / 2]) tube([x, y, 0], [x, y, h0 + 0.02], 0.009, 0.009, wm, 5);
    if (!c.quiet) {
      box(-D / 2 + 0.04, D / 2 - 0.02, -W / 2 + 0.02, W / 2 - 0.02, 0, 0.1, mat(c0, (k) => { k.s = fr(k.b * 0 + (k.f + k.l) / 0.05) < 0.2 ? -0.6 : 0; }));
      const n = kinds.length;
      kinds.forEach((k, i) => { const [name, ...pick] = [].concat(k); for (let r = 0; r < 2; r++) crate(-D / 2 + 0.04 + r * 0.14, -W / 2 + 0.02 + ((i + 0.5) * (W - 0.04)) / n, 0.1 + (1 - r) * 0.05, (W - 0.05) / n, 0.14, name, 'f', 0.05, pick.length ? [pick[r % pick.length]] : null); });
    } else box(-D / 2 + 0.04, D / 2 - 0.02, -W / 2 + 0.02, W / 2 - 0.02, 0, 0.2, mat('#8fa0ae', (k) => { k.s = noise(k.f * 20, k.l * 20, 4) > 0.6 ? -0.7 : 0.1; }));
    const e = 0.05;
    const strip = (i) => mat(i % 2 ? c1 : c0);
    const n = round((W + e * 2) / 0.07);
    for (let i = 0; i < n; i++) {
      const [a, b] = [-W / 2 - e + (i * (W + e * 2)) / n, -W / 2 - e + ((i + 1) * (W + e * 2)) / n];
      const s = strip(i);
      group(() => { for (const d of [-1, 1]) { const x = d * (D / 2 + 0.07); poly([[x, a, h0], [x, b, h0], [0, b, h1], [0, a, h1]], s); poly([[x, a, h0 - 0.05], [x, b, h0 - 0.05], [x, b, h0], [x, a, h0]], s); poly([[x, a, h0], [x, b, h0], [0, b, h1], [0, a, h1]].map(([p, r, z]) => [p * 0.98, r, z - 0.006]).reverse(), s); } });
    }
    for (const y of [-W / 2 - e, W / 2 + e]) poly([[-D / 2 - 0.07, y, h0], [D / 2 + 0.07, y, h0], [0, y, h1]], mat(c0));
    if (lit) { ball([0.1, 0, h0 - 0.03], 0.018, mat(GLOW, (k) => { k.e = 6; }), 5); lamp([0.16, 0, h0 - 0.08], 0.9, 1.7); }
  });
  /** Carritos de la compra encajados en fila a lo largo de l. */
  const carts = (f, l, n = 5) => { const q = A.metal('#b9c4cf', 0.7); for (let i = 0; i < n; i++) { const y = l + i * 0.055; const wire = mat('#aab6c2', (k) => (far || fr((k.b + k.a) / 0.018) < 0.42 ? undefined : false), { holes: 1, edge: 0.2, noShadow: 1, snow: 0 }); box(f - 0.045, f + 0.045, y, y + 0.1, 0.06, 0.13, wire); tube([f - 0.045, y, 0.15], [f + 0.045, y, 0.15], 0.006, 0.006, mat('#d9362c'), 4); for (const s of [-0.04, 0.04]) { tube([f + s, y, 0.14], [f + s, y + 0.09, 0.05], 0.004, 0.004, q, 3, false); tube([f + s, y + 0.08, 0.012], [f + s, y + 0.092, 0.012], 0.011, 0.011, iron, 5); } } };
  /** Linterna de cubierta con ventanas, tejadillo y remate; con reloj si `clockR`. */
  const cupola = (f, l, z, s, h, wall, top, q = {}) => {
    box(f - s * 1.15, f + s * 1.15, l - s * 1.15, l + s * 1.15, z - 0.12, z, q.base || wall);
    box(f - s, f + s, l - s, l + s, z, z + h, wall);
    for (const [side, w, a] of [['f', f + s, l], ['l', l + s, f]]) if (q.clock) clock(side, w, a, z + h * 0.5, s * 0.62); else A.win(side, w, a, z + h * 0.14, s * 1.1, h * 0.7, { arch: true, trim: 0.01, sill: false, spill: false, frame: q.frame });
    box(f - s * 1.16, f + s * 1.16, l - s * 1.16, l + s * 1.16, z + h, z + h + 0.03, q.cap || A.white);
    A.hip(f - s, f + s, l - s, l + s, z + h + 0.02, s * (q.pitch || 1.5), top, { e: 0.035, gutter: false, ridge: q.ridge });
    const t = z + h + 0.04 + s * (q.pitch || 1.5);
    const gold = mat('#e0b040', null, { gloss: 0.9 });
    ball([f, l, t], 0.02, gold, 6); tube([f, l, t], [f, l, t + 0.15], 0.006, 0.003, gold, 4);
    if (q.vane) { box(f - 0.07, f + 0.07, l - 0.003, l + 0.003, t + 0.08, t + 0.09, gold); ball([f + 0.01, l, t + 0.13], [0.04, 0.012, 0.022], gold, 5); }
  };
  /** Farola de calle con brazo hacia +f (o hacia `dir`). */
  const streetLamp = (f, l, h = 1.02, dir = [1, 0], halo = false) => {
    const lit = night && !c.o.suspended && !c.o.vacant; // el alumbrado sigue encendido fuera de horario
    const pm = A.metal('#3b4658', 0.5);
    tube([f, l, 0], [f, l, 0.07], 0.036, 0.022, pm, 8);
    tube([f, l, 0.07], [f, l, h], 0.014, 0.01, pm, 7);
    tube([f, l, 0.36], [f, l, 0.375], 0.019, 0.019, pm, 7);
    const e = [f + dir[0] * 0.14, l + dir[1] * 0.14];
    path([[f, l, h], [f + dir[0] * 0.03, l + dir[1] * 0.03, h + 0.045], [e[0], e[1], h + 0.055]], 0.008, pm, 5);
    box(e[0] - 0.03, e[0] + 0.03, e[1] - 0.03, e[1] + 0.03, h + 0.046, h + 0.062, pm);
    box(e[0] - 0.034, e[0] + 0.034, e[1] - 0.034, e[1] + 0.034, h + 0.008, h + 0.046, mat(lit ? GLOW : '#e8eef4', (q) => { if (lit) q.e = 6; }));
    if (lit) { lamp([e[0], e[1], halo ? h + 0.02 : h - 0.1], 1.25, 1.5, 0.3, halo ? h : 0); lamp([e[0], e[1], 0.25], 0.9, 1.6, 0.6); }
  };

  // ---- azoteas ----
  const fan = (f, l, z, r) => { tube([f, l, z], [f, l, z + 0.012], r, r, mat('#5a6474'), 14, true, mat('#3a4250', (q) => { const d = hypot(q.a, q.b) / r; q.s = d > 0.86 ? 1.6 : d < 0.2 ? 1.8 : fr((Math.atan2(q.b, q.a) / (2 * PI)) * 5 + d * 0.3) < 0.5 ? 0.9 : -0.6; }, { snow: 0.5 })); };
  /** Equipo de climatización con n ventiladores, a lo largo de l (o de f). */
  const hvac = (f, l, z, n = 1, along = 'l', k = 1) => {
    const s = 0.2 * k;
    const [A0, B0] = along === 'l' ? [s, s * n * 1.05] : [s * n * 1.05, s];
    box(f - A0 / 2, f + A0 / 2, l - B0 / 2, l + B0 / 2, z + 0.02, z + 0.02 + 0.15 * k, mat('#cfd6dc', (q) => { if (q.nz > 0.5) return; const g = fr(q.b / 0.02); q.s = g < 0.35 ? -1 : 0.1; }, { gloss: 0.2 }), { top: mat('#dce2e6') });
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(f + x * A0 * 0.42 - 0.01, f + x * A0 * 0.42 + 0.01, l + y * B0 * 0.44 - 0.01, l + y * B0 * 0.44 + 0.01, z, z + 0.02, iron);
    for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * s * 1.05; fan(f + (along === 'l' ? 0 : d), l + (along === 'l' ? d : 0), z + 0.02 + 0.15 * k, s * 0.4); }
  };
  const vent = (f, l, z, k = 1) => { const q = A.metal('#c3cbd3', 0.6); tube([f, l, z], [f, l, z + 0.1 * k], 0.024 * k, 0.024 * k, q, 9); tube([f, l, z + 0.1 * k], [f, l, z + 0.15 * k], 0.05 * k, 0.012 * k, q, 10); tube([f, l, z + 0.092 * k], [f, l, z + 0.102 * k], 0.05 * k, 0.05 * k, q, 10); };
  /** Conducto por la azotea, por puntos [f, l]. */
  const duct = (pts, z, s = 0.06) => { const dm = mat('#b9c2ca', (q) => { q.s = fr((q.f + q.l) / 0.16) < 0.09 ? -0.9 : 0; }, { gloss: 0.3 }); for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]]; box(min(p[0], q[0]) - s / 2, max(p[0], q[0]) + s / 2, min(p[1], q[1]) - s / 2, max(p[1], q[1]) + s / 2, z + 0.03, z + 0.03 + s, dm); } };
  /** Lucernario a dos aguas: marco y cristal, de noche encendido. */
  const skylight = (f0, f1, l0, l1, z, along = 'l', h = 0.1) => {
    const fm = A.metal('#dfe5ea', 0.3);
    box(f0, f1, l0, l1, z, z + 0.04, fm);
    const gm = mat('#8fc3e0', (q) => { const g = fr(q.a / 0.12) * 0.12; if (g < lineOf(0.01)) { q.r = ramp7(night ? '#4a5568' : '#eef2f5'); return; } if (lit) { q.r = ramp7('#e6a648'); q.e = 4.6 - 2 * min(1, max(0, (q.z - z - 0.04) / h)); } else if (night) { q.r = DARK; q.t = 1.6; } else { q.r = SKY; const d = fr((q.a + q.b * 0.8) * 2.6); q.t = d < 0.16 ? 5.2 : d < 0.3 ? 4.4 : 3.5; } }, { pane: 1, edge: 0.5, snow: 0.6 });
    if (along === 'l') { const c0 = (f0 + f1) / 2; A.slope([f1, l0, z + 0.04], [f1, l1, z + 0.04], [c0, l1, z + 0.04 + h], [c0, l0, z + 0.04 + h], gm, fm, 0.012); A.slope([f0, l0, z + 0.04], [f0, l1, z + 0.04], [c0, l1, z + 0.04 + h], [c0, l0, z + 0.04 + h], gm, fm, 0.012); poly([[f0, l1, z + 0.04], [f1, l1, z + 0.04], [c0, l1, z + 0.04 + h]], fm, null, [0, 1, 0]); } else { const c0 = (l0 + l1) / 2; A.slope([f0, l1, z + 0.04], [f1, l1, z + 0.04], [f1, c0, z + 0.04 + h], [f0, c0, z + 0.04 + h], gm, fm, 0.012); A.slope([f0, l0, z + 0.04], [f1, l0, z + 0.04], [f1, c0, z + 0.04 + h], [f0, c0, z + 0.04 + h], gm, fm, 0.012); poly([[f1, l0, z + 0.04], [f1, l1, z + 0.04], [f1, c0, z + 0.04 + h]], fm, null, [1, 0, 0]); }
  };
  /** Casetón de la escalera, con su puerta a +f. */
  const hut = (f0, f1, l0, l1, z, h, wall, cap = null) => { box(f0, f1, l0, l1, z, z + h, wall); box(f0 - 0.02, f1 + 0.03, l0 - 0.02, l1 + 0.02, z + h, z + h + 0.025, cap || A.white); A.door('f', f1, (l0 + l1) / 2, z + 0.01, min(0.14, (l1 - l0) * 0.6), h * 0.78, { color: '#5f7286', lamp: false }); };
  /** Depósito de agua con patas. */
  const tank = (f, l, z, r = 0.11, h = 0.2, color = '#a9743f') => { for (const t of [0.8, 2.4, 3.9, 5.5]) tube([f + cos(t) * r * 0.8, l + sin(t) * r * 0.8, z], [f + cos(t) * r * 0.8, l + sin(t) * r * 0.8, z + 0.1], 0.009, 0.009, iron, 4); tube([f, l, z + 0.1], [f, l, z + 0.1 + h], r, r * 0.95, A.planks(color, 0.035), 14); for (const k of [0.25, 0.75]) tube([f, l, z + 0.1 + h * k], [f, l, z + 0.1 + h * k + 0.01], r * 1.02, r * 1.02, iron, 14, false); tube([f, l, z + 0.1 + h], [f, l, z + 0.16 + h], r * 1.1, 0.01, A.shingles('#5b6675'), 14); };

  // ---- plantas de esquina ochavada ----
  /** Planta rectangular con la esquina de la calle cortada c casillas. */
  const chamfer = (f0, f1, l0, l1, k) => [[f0, l0], [f1, l0], [f1, l1 - k], [f1 - k, l1], [f0, l1]];
  /** El mismo contorno (en orden f → l) ensanchado d. */
  const grow = (P, d) => P.map((p, i) => {
    const a = P[(i + P.length - 1) % P.length];
    const b = P[(i + 1) % P.length];
    const n = (q, r) => { const L = hypot(r[0] - q[0], r[1] - q[1]) || 1; return [(r[1] - q[1]) / L, (q[0] - r[0]) / L]; };
    const [u, v] = [n(a, p), n(p, b)];
    const k = d / max(0.3, 1 + u[0] * v[0] + u[1] * v[1]);
    return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
  });
  /** Dibuja en una pared girada que pasa por (f, l) y mira hacia el ángulo t (0 = calle, 90° = costado): usar side 'l' y w = 0. */
  const facing = (f, l, t, draw) => at([f, l, 0], draw, [sin(t), -cos(t), 0], [cos(t), sin(t), 0]);
  /** Azotea con peto sobre cualquier contorno. */
  const roofOn = (P, z, h, wall, top, cap = A.white, t = 0.035) => {
    m.slab(P, z - 0.02, z + 0.004, wall, top);
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length];
      const L = hypot(q[0] - p[0], q[1] - p[1]);
      const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      at([p[0], p[1], 0], () => { box(0, L, 0, t, z, z + h, wall); group(() => box(-0.012, L + 0.012, -0.012, t + 0.008, z + h, z + h + 0.022, cap)); }, [u[0], u[1], 0], [-u[1], u[0], 0]);
    });
  };
  /** Cornisa volada con ménsulas alrededor de un contorno. */
  const cornice = (P, z, material, k = 1) => {
    m.slab(grow(P, 0.018 * k), z - 0.055 * k, z - 0.03 * k, material);
    m.slab(grow(P, 0.05 * k), z - 0.012 * k, z + 0.02 * k, material);
    if (!far) P.forEach((p, i) => {
      const q = P[(i + 1) % P.length];
      const L = hypot(q[0] - p[0], q[1] - p[1]);
      const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      if (u[1] - u[0] < -0.01) return; // las caras de atrás no se ven
      const n = round(L / (0.07 * k));
      at([p[0], p[1], 0], () => group(() => { for (let j = 0; j < n; j++) { const a = ((j + 0.5) / n) * L; box(a - 0.012, a + 0.012, -0.036 * k, 0, z - 0.036 * k, z - 0.012 * k, material); } }), [u[0], u[1], 0], [-u[1], u[0], 0]);
    });
  };
  /** Bóveda de hierro y cristal de f0 a f1 (o de l0 a l1 con along 'l'). `z`: arranque; `r`: flecha. */
  const vault = (f0, f1, l0, l1, z, r, along, frame, q = {}) => {
    const swap = along === 'f' ? (a, b, h) => [a, b, h] : (a, b, h) => [b, a, h]; // a: a lo largo; b: a lo ancho
    const [a0, a1, b0, b1] = along === 'f' ? [f0, f1, l0, l1] : [l0, l1, f0, f1];
    const mid = (b0 + b1) / 2;
    const w2 = (b1 - b0) / 2;
    const n = far ? 6 : 10;
    const P = (t) => [mid - cos(t * PI) * w2, z + sin(t * PI) * r];
    const gm = mat('#a9d8dc', null, { snow: 0, noShadow: 1, glass: (k, dark) => { const d = fr((k.f + k.l + k.z * 1.4) * 1.9); if (lit) return [[255, 214, 120], 0.3]; if (dark) return [[70, 96, 140], 0.3]; return d < 0.16 ? [[244, 252, 255], 0.6] : d < 0.22 ? [[214, 240, 246], 0.4] : [[150, 208, 214], q.tint || 0.26]; } });
    const bays = max(1, round((a1 - a0) / (q.bay || 0.22)));
    for (let i = 0; i < n; i++) {
      const [p, s] = [P(i / n), P((i + 1) / n)];
      const N = swap(0, p[1] - s[1], 0);
      poly([swap(a0, p[0], p[1]), swap(a1, p[0], p[1]), swap(a1, s[0], s[1]), swap(a0, s[0], s[1])], gm, null, swap(0, -(s[1] - p[1]), 0).map((v, j) => (j === 2 ? s[0] - p[0] : v)));
      if (N && i % 2 === 0) tube(swap(a0, p[0], p[1]), swap(a1, p[0], p[1]), 0.006, 0.006, frame, 4, false);
    }
    for (let j = 0; j <= bays; j++) { const a = a0 + ((a1 - a0) * j) / bays; group(() => { for (let i = 0; i < n; i++) { const [p, s] = [P(i / n), P((i + 1) / n)]; tube(swap(a, p[0], p[1]), swap(a, s[0], s[1]), j === 0 || j === bays ? 0.014 : 0.009, j === 0 || j === bays ? 0.014 : 0.009, frame, 5, false); } }); }
    tube(swap(a0 - 0.02, mid, z + r + 0.01), swap(a1 + 0.02, mid, z + r + 0.01), 0.014, 0.014, frame, 6);
    if (!far && q.crest !== false) group(() => { for (let a = a0 + 0.03; a < a1; a += 0.055) tube(swap(a, mid, z + r + 0.01), swap(a, mid, z + r + 0.05), 0.006, 0.002, frame, 4, false); });
    if (q.front !== false) { // tímpano acristalado
      const pts = Array.from({ length: n + 1 }, (_, i) => P(i / n));
      poly(pts.map((p) => swap(a1, p[0], p[1])), gm, null, swap(1, 0, 0));
      for (const t of [0.25, 0.5, 0.75]) { const p = P(t); tube(swap(a1, p[0], z), swap(a1, p[0], p[1]), 0.008, 0.008, frame, 4, false); }
      tube(swap(a1, b0, z), swap(a1, b1, z), 0.012, 0.012, frame, 5);
    }
    return gm;
  };
  /**
   * Arquería en una pared, de a0 a a1: n huecos en arco de medio punto con su rosca. `q`: w (ancho del hueco),
   * base (altura del antepecho), spring (arranque del arco), trim, depth (grosor del muro), back (qué se ve detrás).
   */
  const arcade = (side, w, a0, a1, z0, z1, n, wall, q = {}) => {
    const W = (a1 - a0) / n;
    const r = (q.w || W * 0.68) / 2;
    const zb = z0 + (q.base || 0);
    const zs = q.spring || z1 - r - 0.07;
    const k = (q.rise || r) / r; // arco rebajado si k < 1
    const inside = (a, z) => { const x = abs(fr((a - a0) / W) - 0.5) * W; return z > zb && (z < zs ? x < r : hypot(x, (z - zs) / k) < r); };
    const fn = wall.fn;
    const holes = { ...wall, holes: 1, fn: (c2) => (inside(c2.a, c2.b) ? false : fn ? fn(c2) : undefined) };
    const t = q.depth || 0.06;
    const trim = q.trim === undefined ? A.white : q.trim;
    onWall(side, w, () => {
      poly([[a0, 0, z0], [a1, 0, z0], [a1, 0, z1], [a0, 0, z1]], holes, [[a0, z0], [a1, z0], [a1, z1], [a0, z1]], [0, 1, 0]);
      if (q.top !== false) poly([[a0, 0, z1], [a1, 0, z1], [a1, -t, z1], [a0, -t, z1]], wall, null, [0, 0, 1]);
      for (let i = 0; i < n; i++) {
        const mid = a0 + (i + 0.5) * W;
        const s = 8;
        const at2 = (j) => { const u = (j / s) * PI; return [mid + cos(u) * r, zs + sin(u) * r * k]; };
        // intradós: el grosor del muro
        poly([[mid - r, 0, zb], [mid - r, -t, zb], [mid - r, -t, zs], [mid - r, 0, zs]], wall, null, [1, 0, 0]);
        for (let j = 0; j < s; j++) { const [p, e] = [at2(j), at2(j + 1)]; poly([[p[0], 0, p[1]], [e[0], 0, e[1]], [e[0], -t, e[1]], [p[0], -t, p[1]]], wall, null, [mid - (p[0] + e[0]) / 2, 0, zs - (p[1] + e[1]) / 2]); }
        if (trim) group(() => { for (let j = 0; j < s; j++) { const [p, e] = [at2(j), at2(j + 1)]; tube([p[0], 0.004, p[1]], [e[0], 0.004, e[1]], 0.014, 0.014, trim, 5, false); } for (const d of [-1, 1]) tube([mid + d * r, 0.004, zb], [mid + d * r, 0.004, zs], 0.011, 0.011, trim, 5, false); });
        if (trim && !far) box(mid - 0.018, mid + 0.018, 0, 0.022, zs + r * k - 0.012, zs + r * k + 0.034, trim);
      }
    });
  };
  /** Cubierta de mansarda: faldón casi vertical de alto h que se mete d, y encima una azotea. */
  const mansard = (f0, f1, l0, l1, z, h, d, top, edge, cap) => {
    const [a, b, e, g] = [f0 - 0.03, f1 + 0.03, l0 - 0.03, l1 + 0.03];
    const T = [[b - d, e + d, z + h], [b - d, g - d, z + h], [a + d, g - d, z + h], [a + d, e + d, z + h]];
    A.slope([b, e, z], [b, g, z], T[1], T[0], top, edge, 0.03);
    A.slope([a, g, z], [b, g, z], T[1], T[2], top, edge, 0.03);
    A.slope([a, e, z], [a, g, z], T[2], T[3], top, edge, 0.03);
    A.slope([a, e, z], [b, e, z], T[0], T[3], top, edge, 0.03);
    box(a + d, b - d, e + d, g - d, z + h - 0.03, z + h + 0.004, edge, { top: cap });
    group(() => { box(b - d - 0.02, b - d + 0.02, e + d - 0.02, g - d + 0.02, z + h - 0.01, z + h + 0.03, edge); box(a + d, b - d, g - d - 0.02, g - d + 0.02, z + h - 0.01, z + h + 0.03, edge); });
  };
  /** Pérgola de vigas sobre postes, de z0 a z1, con enredadera. */
  const pergola = (f0, f1, l0, l1, z0, z1, wood, q = {}) => {
    for (const f of [f0 + 0.02, f1 - 0.02]) for (const l of [l0 + 0.02, l1 - 0.02]) box(f - 0.014, f + 0.014, l - 0.014, l + 0.014, z0, z1, wood);
    for (const f of [f0 + 0.02, f1 - 0.02]) box(f - 0.01, f + 0.01, l0 - 0.05, l1 + 0.05, z1, z1 + 0.028, wood);
    const n = round((l1 - l0) / 0.085);
    for (let i = 0; i <= n; i++) { const l = l0 + 0.02 + ((l1 - l0 - 0.04) * i) / n; box(f0 - 0.05, f1 + 0.05, l - 0.007, l + 0.007, z1 + 0.028, z1 + 0.05, wood); }
    const keep = A.cover(0.4);
    if (q.vine) for (let i = 0; i < q.vine; i++) A.leaves([f0 + (f1 - f0) * (0.2 + 0.6 * R(i, 31)), l0 + (l1 - l0) * ((i + 0.5) / q.vine), z1 + 0.06], [(f1 - f0) * 0.38, (l1 - l0) * 0.32 / q.vine * 1.9, 0.05], q.leaf || '#5d9a48', { n: 90, leaf: 0.026, keep, bloom: q.bloom, flowers: q.bloom ? 22 : 0 });
    if (q.bulbs) for (const l of [l0 + 0.03, l1 - 0.03]) bulbs([f0 + 0.02, l, z1 - 0.01], [f1 - 0.02, l, z1 - 0.01], 0.04);
  };
  /** Olla o plato con patas: estufa de terraza (en invierno). */
  const heater = (f, l) => { const q = A.metal('#c3cbd3', 0.6); tube([f, l, 0], [f, l, 0.05], 0.035, 0.03, q, 9); tube([f, l, 0.05], [f, l, 0.4], 0.008, 0.008, q, 5); tube([f, l, 0.4], [f, l, 0.45], 0.022, 0.03, mat(lit ? GLOW : '#e8743a', (c2) => { if (lit) c2.e = 5.6; }), 9); tube([f, l, 0.45], [f, l, 0.48], 0.065, 0.015, q, 10); if (lit) lamp([f, l, 0.36], 0.7, 1.9); };
  /** Paño acristalado con montantes en una pared. */
  const glassWall = (side, w, a0, a1, z0, z1, frame, gm, n = 4, rows = 2) => onWall(side, w, () => {
    poly([[a0, 0, z0], [a1, 0, z0], [a1, 0, z1], [a0, 0, z1]], gm, null, [0, 1, 0]);
    for (let i = 0; i <= n; i++) { const x = a0 + ((a1 - a0) * i) / n; const t = i === 0 || i === n ? 0.012 : 0.007; box(x - t, x + t, -0.01, 0.012, z0, z1, frame); }
    for (let i = 0; i <= rows; i++) { const z = z0 + ((z1 - z0) * i) / rows; const t = i === 0 || i === rows ? 0.012 : 0.006; box(a0, a1, -0.01, 0.01, z - t, z + t, frame); }
  });

  // ---- cierres y orden ----
  /** Valla metálica de p a q, con postes. `skip(f, l)`: por ahí no pasa. */
  const fence = (p, q, h = 0.3, skip = null) => {
    const L = hypot(q[0] - p[0], q[1] - p[1]);
    const n = max(1, round(L / 0.42));
    const P = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const alongL = abs(q[1] - p[1]) > abs(q[0] - p[0]);
    const g = 0.052;
    const wire = mat('#8c97a5', (k) => { const a = alongL ? k.l : k.f; const t = max(px * 0.8, 0.005); return fr((a + k.z) / g) * g < t || fr((a - k.z) / g) * g < t ? undefined : false; }, { holes: 1, edge: 0, noShadow: 1, snow: 0 });
    const pm = A.metal('#7b8796', 0.4);
    const cut = (t) => skip && skip(...P(t));
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n];
      if (cut((a + b) / 2)) continue;
      if (!far) poly([[...P(a), 0.02], [...P(b), 0.02], [...P(b), h], [...P(a), h]], wire, null, alongL ? [1, 0, 0] : [0, 1, 0]);
      for (const z of [0.03, h]) tube([...P(a), z], [...P(b), z], 0.005, 0.005, pm, 4, false);
      for (const t of [a, b]) tube([...P(t), 0], [...P(t), h + 0.03], 0.011, 0.011, pm, 5);
    }
  };
  const bollard = (f, l, h = 0.13, color = '#4a5568') => { tube([f, l, 0], [f, l, h], 0.018, 0.016, mat(color, (q) => { if (q.b > h * 0.68 && q.b < h * 0.86) { q.r = ramp7('#f4f1e6'); q.s = 0.3; } }), 8); ball([f, l, h], [0.016, 0.016, 0.01], mat(color), 4, [0, 1.57]); };
  /** Jardinera de obra o madera con plantas. */
  const planter = (f0, f1, l0, l1, h, material, q = {}) => {
    box(f0, f1, l0, l1, 0, h, material, { top: mat('#5d4330') });
    const [W, L] = [f1 - f0, l1 - l0];
    const n = max(1, round(max(W, L) / (q.step || 0.13)));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const [f, l] = W > L ? [f0 + W * t, (l0 + l1) / 2] : [(f0 + f1) / 2, l0 + L * t]; const r = min(W, L) * 0.62; A.leaves([f, l, h + r * 0.45], [r, r, r * 0.8], q.color || '#4f9a4c', { n: 44, leaf: 0.02, keep: max(0.5, A.cover(0.3)), bloom: q.bloom, flowers: q.bloom ? 12 : 0 }); }
  };
  /** Contenedor de basura con ruedas. */
  const skip = (f, l, color = '#3f7f56', along = 'l') => { const [a, b] = along === 'l' ? [0.1, 0.16] : [0.16, 0.1]; box(f - a, f + a, l - b, l + b, 0.03, 0.2, mat(color, (q) => { q.s = fr((q.a) / 0.06) < 0.2 ? -0.7 : 0; })); box(f - a - 0.012, f + a + 0.012, l - b - 0.012, l + b + 0.012, 0.2, 0.225, mat(color)); for (const s of [-1, 1]) tube([f + a * 0.8, l + s * b * 0.7, 0.018], [f + a * 0.8 + 0.015, l + s * b * 0.7, 0.018], 0.018, 0.018, iron, 6); };
  const cone = (f, l) => { box(f - 0.032, f + 0.032, l - 0.032, l + 0.032, 0, 0.01, mat('#d9571f')); tube([f, l, 0.01], [f, l, 0.11], 0.024, 0.005, mat('#f2702a', (q) => { if (q.b > 0.04 && q.b < 0.065) q.r = ramp7('#f7f5ee'); }), 9); };

  return { heap, display, shopfront, roll, roller, sign, blade, crate, stand, chest, carton, pallet, sack, barrel, easel, stool, diner, bulbs, clock, booth, carts, cupola, streetLamp, fan, chamfer, grow, facing, roofOn, cornice, vault, glassWall, arcade, mansard, pergola, heater, hvac, vent, duct, skylight, hut, tank, fence, bollard, planter, skip, cone, GLOW };
}
