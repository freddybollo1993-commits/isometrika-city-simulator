/**
 * LUZ, TEXTURA Y REFLEJOS (Ultra)
 *
 * Mientras se dibuja un edificio, el lienzo apunta a qué punto (u, v, z) y a qué cara pertenece cada
 * píxel (PixelCanvas.track). Al terminar, este paso ilumina el conjunto con el mismo sol que los coches:
 *   - textura en los muros lisos (sillares con tono propio, juntas y chorreones) y en azoteas;
 *   - cristales con el cielo reflejado, dintel en sombra, alféizar iluminado y destellos en diagonal;
 *   - luz rasante cálida en la cara soleada y fría en la otra;
 *   - sombras proyectadas de cada volumen sobre suelo, muros y tejados.
 * Solo cambia colores de píxeles ya pintados: la silueta no se mueve.
 */

import { hash01, mix, hex, stage } from './pixel-canvas.js';
import { SUN } from './car-model.js';

const COOL = hex('#2b2566');
const WARM = hex('#ffe9b8');
const SKY = hex('#e4f5ff');
const DEEP = hex('#285a92');
const SHINE = hex('#ffffff');
const LINTEL = hex('#1c2f4e');

// rayo hacia el sol en coordenadas de casilla: por cada píxel de altura, cuánto se mueve en u y en v
const RISE = SUN[2] / 1.1547;
const DU = SUN[0] / 22.63 / RISE;
const DV = SUN[1] / 22.63 / RISE;

const LEFT = 1; // cara v = constante, la soleada
const RIGHT = 2; // cara u = constante, en penumbra
const TOP = 3;

/** ¿Es cristal de día? (azules claros de las ventanas; los azules intensos son pintura) */
const isBlue = (r, g, b) => r >= 78 && b > 140 && g > r + 14 && b > g + 8 && b - r > 36 && b - r < 122;

/** Cristales de noche: encendidos y apagados (tonos de los kits de edificios). */
/** Oscurecido de los muros cortina en la cara derecha, la de sombra. */
export const SHADED = 0.78;

const NIGHT_PANES = new Set(['#fde68a', '#f5b94a', '#f5c96a', '#34456b', '#2a3856', '#334155', '#1e293b'].map((c) => parseInt(c.slice(1), 16)));

/**
 * Máscara de cristales de un edificio recién dibujado, antes de iluminarlo (1 por píxel real). Con la
 * geometría apuntada solo cuentan las paredes grandes; sin ella, todo píxel con color de ventana. Las
 * tiras de poca altura no son ventanas, sino cornisas y remates pintados de azul.
 */
export function paneMask(body, night = false) {
  const { data, geo, pw, ph, S } = body;
  const out = new Uint8Array(pw * ph);
  for (let n = 0; n < out.length; n++) {
    const i = n * 4;
    if (data[i + 3] < 255) continue;
    if (geo && geo[i + 3] !== LEFT && geo[i + 3] !== RIGHT) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (night ? NIGHT_PANES.has((r << 16) | (g << 8) | b) : isBlue(r, g, b)) out[n] = 1;
  }
  for (let x = 0; x < pw; x++) {
    for (let y = 0; y < ph; y++) {
      if (!out[y * pw + x]) continue;
      const y0 = y;
      while (y < ph && out[y * pw + x]) y++;
      if (y - y0 < 2 * S) for (let q = y0; q < y; q++) out[q * pw + x] = 0;
    }
  }
  return out;
}

export function relight(out, p = {}) {
  const { body, ground, S } = out;
  if (!body.geo) return out;
  const night = !!p.night;
  const seed = (p.seed || 0) % 9973;
  const { pw, ph, data, geo } = body;
  const src = data.slice();
  const put = (i, c, k) => {
    for (let q = 0; q < 3; q++) data[i + q] += (c[q] - data[i + q]) * k;
  };
  const same = (i, j) => src[i] === src[j] && src[i + 1] === src[j + 1] && src[i + 2] === src[j + 2] && src[j + 3] > 0;
  // cristales de otro tono (bronce, verde): los declara cada edificio en body.panes
  const tinted = new Set();
  for (const c of body.panes || []) for (const f of [1, SHADED, 0.88]) tinted.add((Math.round(c[0] * f) << 16) | (Math.round(c[1] * f) << 8) | Math.round(c[2] * f));
  const isPane = (r, g, b) => isBlue(r, g, b) || (tinted.size > 0 && tinted.has((r << 16) | (g << 8) | b));
  const glints = []; // puntos donde la ventana puede destellar (ambient-life.js)
  let height = 1;
  for (const c of body.casters) height = Math.max(height, c[5]);

  // ---- 1. textura y luz rasante ----
  for (let y = 2; y < ph - 2; y++) {
    for (let x = 2; x < pw - 2; x++) {
      const n = y * pw + x;
      const kind = geo[n * 4 + 3];
      if (!kind || kind > 10) continue;
      const i = n * 4;
      const u = geo[i];
      const v = geo[i + 1];
      const z = geo[i + 2];
      const pane = !night && isPane(src[i], src[i + 1], src[i + 2]);
      if (kind === TOP) {
        const flat = same(i, i - 8) && same(i, i + 8) && same(i, i - pw * 8) && same(i, i + pw * 8);
        if (flat && !pane && z > 4) {
          const k = hash01(Math.floor(u * 3), Math.floor(v * 3), seed + 31);
          if ((u * 48) % 16 < 0.4 || (v * 48) % 16 < 0.4) put(i, COOL, 0.1);
          else if (k < 0.3) put(i, COOL, 0.03);
          else if (k > 0.75) put(i, WARM, 0.05);
        }
        continue;
      }
      if (kind !== LEFT && kind !== RIGHT) continue;
      if (pane) continue;
      const a = (kind === LEFT ? u : v) * 16;
      const flat = same(i, i - 8) && same(i, i + 8) && same(i, i - pw * 8) && same(i, i + pw * 8);
      if (flat) {
        // sillares: hiladas de 3 px a rompejuntas, cada pieza con su tono
        const row = Math.floor(z / 3);
        const off = a + (row % 2 ? 3.5 : 0);
        const block = Math.floor(off / 7);
        const joint = z - row * 3 < 0.26 || off - block * 7 < 0.26;
        const k = hash01(block, row, seed + 41);
        if (joint) put(i, COOL, 0.13);
        else if (z - row * 3 > 2.74) put(i, WARM, 0.2);
        else if (k < 0.22) put(i, COOL, 0.07);
        else if (k > 0.8) put(i, WARM, 0.14);
        else if (hash01(x, y, seed + 42) < 0.035) put(i, COOL, 0.1);
      }
      // luz rasante en franjas diagonales limpias
      const slant = z / height + a * (kind === LEFT ? -0.006 : 0.006);
      const band = Math.max(0, Math.min(3, Math.floor(slant * 4)));
      if (kind === LEFT) { if (band && !night) put(i, WARM, band * 0.04); } else put(i, COOL, (3 - band) * 0.055 + 0.03);
    }
  }

  // ---- 2. cristales: en una pared, cada columna de pantalla recorre la ventana de arriba abajo ----
  if (!night) {
    for (let x = 0; x < pw; x++) {
      for (let y = 0; y < ph; y++) {
        let i = (y * pw + x) * 4;
        const small = geo[i + 3] > 10;
        const kind = geo[i + 3] % 10;
        if ((kind !== LEFT && kind !== RIGHT) || !isPane(src[i], src[i + 1], src[i + 2])) continue;
        const y0 = y;
        while (y < ph && geo[(y * pw + x) * 4 + 3] % 10 === kind && isPane(src[(y * pw + x) * 4], src[(y * pw + x) * 4 + 1], src[(y * pw + x) * 4 + 2])) y++;
        const len = y - y0;
        if (len < 5) continue;
        const sunny = kind === LEFT;
        for (let q = y0; q < y; q++) {
          i = (q * pw + x) * 4;
          const t = (q - y0) / len;
          const a = (sunny ? geo[i] : geo[i + 1]) * 16;
          const z = geo[i + 2];
          if (small) { if (t < 0.5) put(i, SKY, sunny ? 0.5 : 0.25); continue; } // barandillas y piezas menudas
          if (q - y0 < 2) { put(i, LINTEL, 0.42); continue; }
          if (t < 0.4) put(i, SKY, sunny ? 0.32 : 0.18);
          else if (t < 0.55) put(i, SKY, sunny ? 0.16 : 0);
          else if (t > 0.8) put(i, DEEP, sunny ? 0.42 : 0.58);
          else put(i, DEEP, sunny ? 0.24 : 0.4);
          // gran reflejo del cielo que cruza la fachada y destellos finos en algunas ventanas
          const d = a + z * 0.8;
          const wide = (((d - 6) % 38) + 38) % 38;
          if (len > 9 && wide < 8) put(i, SKY, sunny ? 0.3 : 0.08);
          if (len < 9) continue;
          const cell = Math.floor(d / 13);
          const r = d - cell * 13 - hash01(cell, 5, seed + 51) * 5;
          if (hash01(cell, Math.floor(z / 9), seed + 52) < (sunny ? 0.34 : 0.1)) {
            if (r > 2 && r < 3.7) {
              put(i, SHINE, sunny ? 0.85 : 0.5);
              if (sunny && q === y0 + (len >> 2) && hash01(x, y, seed + 53) < 0.1 && glints.length < 12) glints.push({ x: (x + 0.5) / S - out.ox, y: (q + 0.5) / S - out.oy });
            }
            else if (r > 4.4 && r < 5) put(i, SHINE, sunny ? 0.6 : 0.32);
          }
        }
        // alféizar iluminado bajo el cristal
        for (let q = y; q < Math.min(ph, y + 2); q++) {
          i = (q * pw + x) * 4;
          if (geo[i + 3] % 10 === kind) put(i, sunny ? WARM : COOL, sunny ? 0.4 : 0.18);
        }
      }
    }
  }

  // ---- 3. sombras proyectadas ----
  if (!night) {
    const shadowed = castShadows(body, body.casters, (n) => {
      const kind = geo[n * 4 + 3] % 10;
      if (!kind || kind === RIGHT) return null;
      return [geo[n * 4], geo[n * 4 + 1] + (kind === LEFT ? 0.03 : 0), geo[n * 4 + 2] + (kind === LEFT ? 0 : 0.4)];
    });
    for (let n = 0; n < shadowed.length; n++) if (shadowed[n]) put(n * 4, COOL, geo[n * 4 + 3] % 10 === LEFT ? 0.36 : 0.3);
    const { data: gd, ox, oy } = ground;
    const onFloor = castShadows(ground, body.casters, (n) => {
      if (gd[n * 4 + 3] < 255) return null;
      const X = ((n % pw) + 0.5) / S - ox;
      const Y = (Math.floor(n / pw) + 0.5) / S - oy;
      return [(X / 16 + Y / 8) / 2, (Y / 8 - X / 16) / 2, 0.05];
    });
    if (stage.on) out.shade = onFloor;
    for (let n = 0; n < onFloor.length; n++) {
      if (!onFloor[n]) continue;
      for (let q = 0; q < 3; q++) gd[n * 4 + q] += (COOL[q] - gd[n * 4 + q]) * 0.36;
    }
  }
  body.geo = null;
  out.glints = glints;
  if (out.comp) {
    out.comp.draw(ground);
    out.comp.draw(body);
  }
  return out;
}

/** Marca los píxeles de `pc` cuyo rayo hacia el sol choca con algún volumen [u0, u1, v0, v1, z0, z1]. */
function castShadows(pc, casters, pointAt) {
  const { pw, ph, S, ox, oy } = pc;
  const hit = new Uint8Array(pw * ph);
  for (const [u0, u1, v0, v1, z0, z1, round] of casters) {
    if (z1 - z0 < 0.8) continue;
    // caja en pantalla que ocupa la sombra: el volumen y su proyección hasta el suelo
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const u of [u0, u1]) for (const v of [v0, v1]) for (const [z, down] of [[z0, 0], [z1, 0], [z0, z0], [z1, z1]]) {
      const pu = u - DU * down;
      const pv = v - DV * down;
      const X = ox + (pu - pv) * 16;
      const Y = oy + (pu + pv) * 8 - (z - down);
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const ax = Math.max(0, Math.floor(x0 * S));
    const bx = Math.min(pw, Math.ceil(x1 * S));
    const ay = Math.max(0, Math.floor(y0 * S));
    const by = Math.min(ph, Math.ceil(y1 * S));
    for (let y = ay; y < by; y++) {
      for (let x = ax; x < bx; x++) {
        const n = y * pw + x;
        if (hit[n]) continue;
        const q = pointAt(n);
        if (!q || q[2] >= z1) continue;
        // tramo del rayo dentro del volumen (t = altura ganada)
        let lo = Math.max(0.05, z0 - q[2]);
        let hi = z1 - q[2];
        if (round) {
          // cuerpo redondo: corte del rayo con el círculo de la planta
          const [a, b] = [q[0] - (u0 + u1) / 2, q[1] - (v0 + v1) / 2];
          const [qa, qb, qc] = [DU * DU + DV * DV, a * DU + b * DV, a * a + b * b - ((u1 - u0) / 2) ** 2];
          const disc = qb * qb - qa * qc;
          if (disc > 0 && Math.min(hi, (-qb + Math.sqrt(disc)) / qa) - Math.max(lo, (-qb - Math.sqrt(disc)) / qa) > 0.15) hit[n] = 1;
          continue;
        }
        const ta = (u0 - q[0]) / DU;
        const tb = (u1 - q[0]) / DU;
        lo = Math.max(lo, Math.min(ta, tb));
        hi = Math.min(hi, Math.max(ta, tb));
        const tc = (v0 - q[1]) / DV;
        const td = (v1 - q[1]) / DV;
        lo = Math.max(lo, Math.min(tc, td));
        hi = Math.min(hi, Math.max(tc, td));
        if (hi - lo > 0.15) hit[n] = 1;
      }
    }
  }
  return hit;
}
