/**
 * ARTE DE LAS VISITAS: el rayo de cada nave, la luz que deja en el suelo, su sombra y la marca que queda después
 *
 * Luces por bandas planas con trama 2×2 (sin degradados lisos), a densidad 2. Cada pieza devuelve
 * { data, w, h, ox, oy, S } con (ox, oy) el centro de la luz en el suelo, en píxeles de mundo.
 */

import { hex, hash01 } from './pixel-canvas.js';
import { SHIPS } from './ship-art.js';

const S = 2;
const BAYER = [[0, 2], [3, 1]];
const TAU = Math.PI * 2;
const mod1 = (v) => ((v % 1) + 1) % 1;
const mixed = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const WHITE = [255, 255, 255];
export const RINGS = 6; // fotogramas de los aros del rayo
const MOUTH = 6.5; // radio del rayo al salir de la nave y al llegar al suelo
export const REACH = 23;
export const beamTop = (type) => SHIPS[type].alt - SHIPS[type].lens;

/** Lienzo de w×h píxeles de mundo; `fn(x, y)`, con (0, 0) en (ox, oy), devuelve [color, alfa] o null. */
function paint(w, h, ox, oy, fn, steps = 12) {
  const [pw, ph] = [Math.round(w * S), Math.round(h * S)];
  const data = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const q = fn((x + 0.5) / S - ox, (y + 0.5) / S - oy);
      if (!q) continue;
      const a = steps ? Math.floor(Math.min(1, q[1]) * steps + (BAYER[y & 1][x & 1] + 0.5) / 4) / steps : q[1];
      if (a > 0) data.set([q[0][0], q[0][1], q[0][2], a * 255], (y * pw + x) * 4);
    }
  }
  return { data, w: pw, h: ph, ox, oy, S };
}

/** El rayo, desde la nave hasta el suelo. El del platillo es un cono con aros; el del chatarrero, una red de galones. */
function beam(type, f) {
  const H = beamTop(type);
  const c = SHIPS[type].glow;
  const hot = mixed(c, WHITE, 0.5);
  const net = type === 'scrap';
  const R = net ? REACH * 1.15 : REACH;
  const wide = (y) => MOUTH + (R - MOUTH) * Math.min(1, (y + H) / H);
  const n = net ? 9 : 4;
  return paint(R * 2 + 4, H + R / 2 + 2, R + 2, H, (x, y) => {
    const q = Math.min(1, (y + H) / H);
    const r = y < 0 ? wide(y) : net ? R - 2 * y : Math.sqrt(Math.max(0, R * R - 4 * y * y));
    const a = Math.abs(x) / r;
    if (!(r > 0 && a < 1)) return null;
    const fade = 0.5 + Math.min(1, q / 0.22) * 0.5; // arriba se afina, para no tapar el casco
    for (let i = 0; i < n; i++) { // los aros suben hacia la nave
      const k = mod1((i - f / RINGS) / n);
      const y0 = -H + k * H;
      const r0 = wide(y0);
      if (Math.abs(x) > r0) continue;
      const line = net ? y0 + (r0 - Math.abs(x)) / 2 : y0 + Math.sqrt(r0 * r0 - x * x) / 2;
      if (y >= line && y < line + (net ? 0.9 : 1)) return [net ? mixed(c, WHITE, 0.6) : hot, (0.42 + k * 0.34) * fade];
    }
    if (net) return [c, ((x < 0 ? 0.42 : 0.3) + (a > 0.95 ? 0.25 : 0)) * fade];
    return [c, (a < 0.45 ? 0.4 : a > 0.94 ? 0.5 : 0.23) * fade + (1 - q) * 0.1];
  });
}

/** Luz en el suelo: el corro (o la red) bajo el rayo y su resplandor alrededor. */
function pool(type) {
  const c = SHIPS[type].glow;
  const net = type === 'scrap';
  const F = 60;
  return paint(F * 2, F, F, F / 2, (x, y) => {
    const d = Math.hypot(x, y * 2);
    const glow = d < F ? (1 - d / F) ** 2 * 0.5 : 0;
    let k = 0;
    if (net) {
      const u = Math.abs(x) + Math.abs(y * 2);
      const E = REACH * 1.15;
      if (u < E) {
        const p = Math.abs(mod1((x + y * 2) / 5.5) - 0.5);
        const q = Math.abs(mod1((x - y * 2) / 5.5) - 0.5);
        k = u > E - 1.3 ? 0.95 : p < 0.07 || q < 0.07 ? 0.7 : 0.28;
      }
    } else if (d < REACH) k = d > REACH - 1.3 ? 0.9 : d < REACH * 0.55 ? 0.6 : 0.36;
    return k || glow ? [c, Math.max(k, glow)] : null;
  });
}

/** Sombra de la nave en el suelo. */
function umbra(type) {
  const r = type === 'scrap' ? 29 : 33;
  return paint(r * 2, r, r, r / 2, (x, y) => { const d = Math.hypot(x, y * 2) / r; return d < 1 ? [[14, 18, 42], d > 0.86 ? 0.24 : 0.46] : null; });
}

const GRASS = { edge: hex('#2f6b3a'), ring: hex('#e9e29a'), flat: hex('#d3d27c'), stand: hex('#7fae55') };
const SAND = { edge: hex('#a8814f'), ring: hex('#fff1c9'), flat: hex('#c9a36a'), stand: hex('#ecd6a2') };
const ROAD = { char: hex('#10131c'), edge: hex('#a9c6cf'), ring: hex('#8fb4c0'), spark: hex('#cfe9f0'), burnt: hex('#151b2c') };

/**
 * La marca: en la hierba, tallos tumbados en espiral (o en rejilla); en la arena, surcos; en el asfalto, un aro vitrificado.
 * `tiles`: lo que hay en las 3×3 casillas de alrededor, por filas: 'g' hierba, 's' arena, 'r' calle, otra cosa no se pinta.
 */
function mark(type, tiles) {
  const R = 21;
  const net = type === 'scrap';
  return paint(R * 2, R, R, R / 2, (x, y) => {
    const d = net ? Math.abs(x) + Math.abs(y * 2) : Math.hypot(x, y * 2);
    if (d > R) return null;
    const u = Math.floor((x / 16 + y / 8) / 2 + 0.5);
    const v = Math.floor((y / 8 - x / 16) / 2 + 0.5);
    const soil = tiles[(v + 1) * 3 + u + 1];
    const k = d / R;
    if (soil === 'g' || soil === 's') {
      const C = soil === 's' ? SAND : GRASS;
      if (k > 0.92) return [C.edge, 0.75];
      if (Math.abs(k - 0.32) < 0.05 || Math.abs(k - 0.68) < 0.05) return [C.ring, 0.9];
      const arm = net ? mod1((x + y * 2) / 6) : mod1((Math.atan2(y * 2, x) / TAU) * 5 + d / 4.3);
      return [arm < 0.5 ? C.flat : C.stand, 0.78];
    }
    if (soil !== 'r') return null;
    const n = hash01(Math.floor(x * S), Math.floor(y * S), 7);
    if (k > 0.94) return n < 0.25 ? null : [ROAD.edge, 0.7];
    if (k > 0.83) return [ROAD.char, 0.9]; // aro chamuscado, sin huecos
    if (k > 0.8 || Math.abs(k - 0.52) < 0.03) return [ROAD.ring, 0.75];
    if (Math.abs(k - 0.58) < 0.035) return [ROAD.char, 0.85];
    return n < 0.1 ? [n < 0.03 ? ROAD.spark : ROAD.ring, 0.55] : [ROAD.burnt, 0.55 - k * 0.3];
  }, 0);
}

const KINDS = { beam: (p) => beam(p.type, p.f || 0), pool: (p) => pool(p.type), umbra: (p) => umbra(p.type), mark: (p) => mark(p.type, p.tiles) };
export const isVisitArt = (kind) => !!KINDS[kind];
export const visitArt = (p) => KINDS[p.kind](p);

/** Gira una figura RGBA sin perder el píxel duro: se amplía por bordes, se gira y se vuelve a su tamaño. */
export function spin(art, deg) {
  const grow = (s) => {
    const d = new Uint32Array(s.w * s.h * 4);
    const at = (x, y) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? 0 : s.d[y * s.w + x]);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const [p, a, b, c, e] = [at(x, y), at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)];
      const o = y * 2 * s.w * 2 + x * 2;
      d[o] = c === a && c !== e && a !== b ? a : p;
      d[o + 1] = a === b && a !== c && b !== e ? b : p;
      d[o + s.w * 2] = e === c && e !== b && c !== a ? c : p;
      d[o + s.w * 2 + 1] = b === e && b !== a && e !== c ? e : p;
    }
    return { d, w: s.w * 2, h: s.h * 2 };
  };
  const big = grow(grow({ d: new Uint32Array(art.data.buffer, art.data.byteOffset, art.w * art.h), w: art.w, h: art.h }));
  const n = Math.ceil(Math.hypot(art.w, art.h) / 2) * 2;
  const out = new Uint32Array(n * n);
  const t = (-deg * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const mid = art.h * 0.55; // gira sobre la cintura
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [a, b] = [x + 0.5 - n / 2, y + 0.5 - n / 2];
    const u = a * c - b * s + art.w / 2;
    const v = a * s + b * c + mid;
    if (u >= 0 && v >= 0 && u < art.w && v < art.h) out[y * n + x] = big.d[Math.floor(v * 4) * big.w + Math.floor(u * 4)];
  }
  return { data: new Uint8ClampedArray(out.buffer), w: n, h: n, ox: n / 2 / art.S, oy: n / 2 / art.S, S: art.S };
}
