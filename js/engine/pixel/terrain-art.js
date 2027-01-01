/**
 * TERRENO EN PIXEL ART
 *
 * Pinta el suelo de todo el mapa píxel a píxel (sin rejilla marcada): césped con su estación (matas,
 * florecillas en primavera, hojas caídas en otoño, nieve en invierno), arena con ondas y conchas,
 * orilla irregular entre césped y arena, mar más claro junto a la orilla y más oscuro mar adentro
 * con espuma donde rompe (no se hiela) y el terreno sin comprar apagado.
 *
 * Es lógica pura: recibe los tipos de cada casilla en arrays planos (aptos para enviarse a un
 * trabajador) y devuelve un búfer RGBA del tamaño del mapa en coordenadas de mundo (la casilla 0,0
 * tiene su vértice superior en x = W / 2, y = 1). Recorre el mapa casilla a casilla, con los
 * vecinos y el ruido precalculados, para que un mapa de 88×88 se pinte en unos 150 ms.
 */

import { hash01 } from './pixel-canvas.js';
import { widen, MIST, OUTER_HD } from './outskirts.js';
import { grassTones, grassPatch, snowCover, blooming, dimmed, smooth, FIELD_PETALS } from './ground-hd.js';

export const TERRAIN_TYPES = { grass: 0, sand: 1, water: 2 };

/** Datos compactos del terreno a partir de la cuadrícula (para el trabajador). */
export function terrainData(grid) {
  const n = grid.size;
  const types = new Uint8Array(n * n);
  const locked = new Uint8Array(n * n);
  const variation = new Uint8Array(n * n);
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const t = grid.tiles[gy][gx];
      const i = gy * n + gx;
      types[i] = TERRAIN_TYPES[t.terrain] || 0;
      locked[i] = t.locked ? 1 : 0;
      variation[i] = t.variation || 0;
    }
  }
  const d = { size: n, types, locked, variation };
  d.wide = widen(grid, d); // el mapa con la franja de alrededor
  return d;
}

/** El mapa y, si se conocen, las piezas de sus alrededores (`around`), de debajo arriba. */
export function paintMap(d, look) {
  const img = paintTerrain(d, look);
  img.around = d.wide ? [d.wide, ...d.wide.coast].map((part) => paintTerrain(part, look)) : [];
  return img;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((k) => (k + 0.5) / 16);

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/**
 * @param {{size:number, types:Uint8Array, locked:Uint8Array, variation:Uint8Array}} d
 * @param {{snow:number, cover:number, tint:number, lawn:number[], phase?:number}} look
 * @param {number} seed
 * @returns {{ w:number, h:number, data:Uint8ClampedArray, originX:number }}
 *   Con `d.pad` pinta solo lo de fuera del mapa, perdiéndose en la niebla; `x`, `y` y `scale` dicen cómo
 *   colocarlo en el mundo.
 */
export function paintTerrain(d, look, seed = 0) {
  const n = d.size;
  const pad = d.pad || 0;
  const ox = d.ox || 0; // casillas que hay antes de la (0, 0) del mapa
  const oy = d.oy || 0;
  const K = 1 / (d.scale || 1); // píxeles por píxel de mundo
  const W = n * 32 * K;
  const H = n * 16 * K + 4;
  const originX = W / 2;
  const data = new Uint8ClampedArray(W * H * 4);
  const t = look.phase !== undefined ? look.phase : 0.35;
  const snow = look.snow || 0;
  const tint = look.tint || 0;
  const spring = t > 0.06 && t < 0.42;
  const lawn = look.lawn || [127, 192, 130];
  const types = d.types;

  // distancia de cada casilla de agua a la tierra más cercana (para la profundidad)
  const depth = new Uint8Array(n * n).fill(255);
  const queue = new Int32Array(n * n);
  let qh = 0;
  let qt = 0;
  for (let i = 0; i < n * n; i++) if (types[i] !== 2) { depth[i] = 0; queue[qt++] = i; }
  while (qh < qt) {
    const i = queue[qh++];
    const gx = i % n;
    const gy = (i - gx) / n;
    const nd = depth[i] + 1;
    if (gx > 0 && depth[i - 1] > nd) { depth[i - 1] = nd; queue[qt++] = i - 1; }
    if (gx < n - 1 && depth[i + 1] > nd) { depth[i + 1] = nd; queue[qt++] = i + 1; }
    if (gy > 0 && depth[i - n] > nd) { depth[i - n] = nd; queue[qt++] = i - n; }
    if (gy < n - 1 && depth[i + n] > nd) { depth[i + n] = nd; queue[qt++] = i + n; }
  }

  // ruido de baja frecuencia en una rejilla de 1/6 de casilla (bordes irregulares y manchas)
  const NR = 6;
  const nn = n * NR + 1;
  const noise = new Float32Array(nn * nn);
  for (let y = 0; y < nn; y++) {
    for (let x = 0; x < nn; x++) noise[y * nn + x] = hash01((x >> 1) - ox * 3, (y >> 1) - oy * 3, seed + 7) * 0.6 + hash01(x - ox * NR, y - oy * NR, seed + 8) * 0.4;
  }

  const [sr, sg, sb] = rgb('#e8d8b0');
  const [sdr, sdg, sdb] = rgb('#d6c196');
  const SH = rgb('#7cc3e0');
  const DP = rgb('#2f659c');
  const [fr, fg, fb] = rgb('#eef6fb');
  const [wr, wg, wb] = rgb('#f4f8fb');
  const [whr, whg, whb] = rgb('#dde7f0');
  const [lr, lg, lb] = lawn;
  const [tr, tg, tb] = [lr * 0.78, lg * 0.82, lb * 0.76];
  const [hr, hg, hb] = [Math.min(255, lr * 1.08), Math.min(255, lg * 1.06), Math.min(255, lb * 1.05)];

  // azar por píxel desde una tabla (mucho más barato que un hash por píxel)
  const RT = new Float32Array(65536);
  for (let k = 0; k < 65536; k++) RT[k] = hash01(k, 77, seed + 11);
  const rnd = (x, y, s) => RT[(Math.imul(x, 7919) + Math.imul(y, 104729) + s * 40503) & 65535];

  const tones = grassTones([lr, lg, lb, 255], true);
  const autumn = [tr, tg, tb];

  // Orillas: en vez de seguir el borde de cada casilla (en escalera), el tipo de cada píxel sale de
  // dos campos continuos interpolados entre los centros de las casillas: la profundidad del agua
  // (0 en tierra) y «no es césped». Los bordes rectos quedan en el borde de la casilla y las
  // esquinas se redondean, así la costa y sus playas dibujan curvas.
  const N9d = new Float32Array(9);
  const N9s = new Float32Array(9);

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const far = pad ? Math.max(ox - gx, oy - gy, gx - ox - d.map + 1, gy - oy - d.map + 1) : 0;
      if (far < 0) continue; // lo tapa el mapa
      const i = gy * n + gx;
      const ty0 = types[i];
      let same = true;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let x = gx + dx;
          let y = gy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) { x = gx; y = gy; } // fuera del mapa: como la propia casilla
          const j = y * n + x;
          const q = (dy + 1) * 3 + dx + 1;
          N9d[q] = Math.min(depth[j], 8);
          N9s[q] = types[j] !== 0 ? 1 : 0;
          if (types[j] !== ty0) same = false;
        }
      }
      const tileVar = (d.variation[i] - 1) * 0.015;
      const isLocked = d.locked[i] === 1;
      const edgeU = gx > 0 && d.locked[i - 1] === 0;
      const edgeV = gy > 0 && d.locked[i - n] === 0;
      // rectángulo de píxeles de la casilla: vértice superior en ((gx−gy)·16, (gx+gy)·8)
      const cx = originX + (gx - gy) * 16 * K;
      const cy = 1 + (gx + gy) * 8 * K;
      const tall = 16 * K;
      for (let py = cy; py < cy + tall; py++) {
        if (py < 0 || py >= H) continue;
        const wy = (py - 1 + 0.5) / K;
        const k0 = py - cy;
        const hw = (k0 < tall / 2 ? 2 * (k0 + 0.5) : 2 * (tall - 0.5 - k0)) + 1;
        for (let px = Math.floor(cx - hw); px < Math.ceil(cx + hw); px++) {
          const wx = (px - originX + 0.5) / K;
          const u = (wx / 16 + wy / 8) / 2;
          const v = (wy / 8 - wx / 16) / 2;
          if (Math.floor(u) !== gx || Math.floor(v) !== gy) continue;
          const fu = u - gx;
          const fv = v - gy;
          const nz = noise[Math.floor(v * NR) * nn + Math.floor(u * NR)];
          let ty = ty0;
          let shore = 9;
          if (!same || ty0 === 2) {
            // cuadrante del píxel: interpola entre la casilla y las tres vecinas de ese lado
            const qa = fu < 0.5 ? 0 : 1;
            const qb = fv < 0.5 ? 0 : 1;
            const fa = fu + 0.5 - qa;
            const fb = fv + 0.5 - qb;
            const q = qb * 3 + qa;
            const D = (N9d[q] * (1 - fa) + N9d[q + 1] * fa) * (1 - fb) + (N9d[q + 3] * (1 - fa) + N9d[q + 4] * fa) * fb;
            const G = (N9s[q] * (1 - fa) + N9s[q + 1] * fa) * (1 - fb) + (N9s[q + 3] * (1 - fa) + N9s[q + 4] * fa) * fb;
            shore = D - 0.5 - (nz - 0.5) * 0.12; // distancia (en casillas) desde la orilla hacia el agua
            ty = shore > 0 ? 2 : G > 0.5 + (nz - 0.5) * 0.36 ? 1 : 0;
          }
          const h = rnd(px, py, 0);
          let r;
          let g;
          let b;
          if (ty === 2) {
            // el fondo baja por franjas, no en degradado
            const deep = Math.min(1, shore / 3.5) * 6 + (nz - 0.5) * 0.7;
            const k = Math.max(0, Math.min(6, Math.floor(deep + 0.5))) / 6;
            r = SH[0] + (DP[0] - SH[0]) * k; g = SH[1] + (DP[1] - SH[1]) * k; b = SH[2] + (DP[2] - SH[2]) * k;
            if (shore < 0.07 + nz * 0.08) { r = fr; g = fg; b = fb; } // rompiente y ondas cortas
            else if (shore < 0.16 + nz * 0.08 && h < 0.4) { r = (r + fr) / 2; g = (g + fg) / 2; b = (b + fb) / 2; }
            else if (Math.abs(shore - 0.55 - (nz - 0.5) * 0.3) < 0.05 && h < 0.7) { r = (r + fr) / 2; g = (g + fg) / 2; b = (b + fb) / 2; } // segunda ola
            else if (py % 5 === 0 && rnd(px >> 2, py, 3) < 0.16 - k * 0.06) { r += (fr - r) * 0.25 * K; g += (fg - g) * 0.25 * K; b += (fb - b) * 0.25 * K; }
          } else if (ty === 1) {
            const ripple = Math.sin((u * 1.3 + v * 0.7) * 14 + nz * 5) > 0.82;
            r = ripple ? sdr : sr; g = ripple ? sdg : sg; b = ripple ? sdb : sb;
            if (shore > -0.17 - nz * 0.1) { r = shore > -0.07 ? 176 : 198; g = shore > -0.07 ? 152 : 174; b = shore > -0.07 ? 116 : 132; } // arena mojada
            if (h < 0.0025) { r = 245; g = 208; b = 197; } // conchas
            else if (h > 0.985) { r += (255 - r) * 0.25; g += (255 - g) * 0.25; b += (255 - b) * 0.25; }
            if (snow > 0.05 && rnd(px >> 1, py >> 1, 1) < snow * 0.95) {
              if (h < 0.15) { r = whr; g = whg; b = whb; } else { r = wr; g = wg; b = wb; }
            }
          } else {
            // césped: base de la estación con manchas, matas, flores u hojas
            // las mismas manchas suaves que el césped en alta densidad, con matas escasas
            const base = grassPatch(tones, u - ox, v - oy);
            r = base.col[0]; g = base.col[1]; b = base.col[2];
            const tuft = h < (base.bare ? 0 : base.w > 0.58 ? 0.03 : 0.012);
            if (tuft) { r = autumn[0]; g = autumn[1]; b = autumn[2]; }
            const field = !base.bare && base.w < 0.56 && base.patch > 0.52 && look.cover > 0.4 ? (blooming(u - ox, v - oy) - 0.58) * (1 - tint) : 0;
            if (field > 0 && h > 1 - field * 0.2) {
              const petal = FIELD_PETALS[Math.floor(hash01(Math.floor((u - ox) / 12), Math.floor((v - oy) / 12), 46) * FIELD_PETALS.length)];
              r += (petal[0] - r) * 0.7; g += (petal[1] - g) * 0.7; b += (petal[2] - b) * 0.7;
            } else if (spring && h > 0.9985) {
              if ((px + py) % 2) { r = 236; g = 238; b = 200; } else { r = 240; g = 216; b = 96; }
            }
            if (tint > 0.3 && h > 1 - tint * 0.02) {
              if (px % 3) { r = 217; g = 119; b = 6; } else { r = 180; g = 83; b = 9; }
            }
            const white = snowCover(look, u - ox, v - oy, base.patch);
            if (white) { r = white[0]; g = white[1]; b = white[2]; }
          }
          // rejilla apenas insinuada en tierra firme, para orientar al construir
          if (ty !== 2 && (fu < 0.02 || fv < 0.02)) { r *= 0.97; g *= 0.97; b *= 0.97; }
          if (isLocked) {
            const dim = dimmed(r, g, b); // sin desestructurar: se ejecuta en cada píxel
            const away = ty === 2 && pad && d.open ? Math.max(0, Math.min(1, Math.max(ox - u, oy - v, u - ox - d.map, v - oy - d.map) / 16)) : 1;
            r += (dim[0] - r) * away; g += (dim[1] - g) * away; b += (dim[2] - b) * away;
            if ((ty !== 2 || !d.open) && ((fu < 0.03 && edgeU) || (fv < 0.03 && edgeV))) { r += (255 - r) * 0.3; g += (255 - g) * 0.3; b += (255 - b) * 0.3; }
          }
          if (far > OUTER_HD) {
            // bancos de niebla: cada vez más densos, en escalones de trama y con el borde ondulado
            const out = Math.hypot(Math.max(0, ox - u, u - ox - d.map), Math.max(0, oy - v, v - oy - d.map)); // esquinas redondas
            const wave = smooth(u / 11, v / 11, 93); // entra y sale varias casillas: que no se vea el rombo
            const bank = smooth(u / 5, v / 5, 91) * 0.6 + smooth(u / 1.8, v / 1.8, 92) * 0.4;
            const f = (out - OUTER_HD) / (pad - OUTER_HD - 1);
            const k = Math.max(0, Math.min(1, Math.floor((f * 2.2 - 1.1 + ((bank - 0.5) * 0.7 + (wave - 0.5) * 1.5) * Math.max(0, 1 - f)) * 7 + BAYER[(py & 3) * 4 + (px & 3)]) / 7));
            r += (MIST[0] - r) * k; g += (MIST[1] - g) * k; b += (MIST[2] - b) * k;
          }
          const o = (py * W + px) * 4;
          data[o] = r;
          data[o + 1] = g;
          data[o + 2] = b;
          data[o + 3] = 255;
        }
      }
    }
  }
  const scale = 1 / K;
  return { w: W, h: H, data, originX, scale, x: (oy - ox) * 16 - originX * scale, y: -(ox + oy) * 8 - scale };
}

/**
 * Destellos del agua en 4 fotogramas: cada reflejo nace como una raya corta, se alarga, avanza con la
 * corriente y se apaga. Son los mismos puntos en todos, así se ven moverse en vez de parpadear.
 */
export function waterGlints(seed = 0) {
  const w = 32;
  const h = 18;
  const points = [];
  for (let k = 0; k < 60 && points.length < 2; k++) {
    const x = 6 + Math.floor(hash01(k, 0, seed + 15) * 20);
    const y = 3 + Math.floor(hash01(k, 3, seed + 15) * 12);
    if (Math.abs(x - 16) / 16 + Math.abs(y - 9) / 8 > 0.6) continue; // lejos del borde de la casilla (la orilla)
    points.push([x, y]);
  }
  // [desplazamiento, semilargo, opacidad] de cada fotograma
  const frames = [[-1, 1, 90], [0, 2, 150], [1, 3, 130], [2, 1, 70]].map(([shift, half, alpha]) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (const [x, y] of points) {
      for (let dx = -half; dx <= half; dx++) {
        const o = (y * w + x + shift + dx) * 4;
        data[o] = 206; data[o + 1] = 234; data[o + 2] = 250;
        data[o + 3] = Math.abs(dx) < half ? alpha : Math.round(alpha * 0.6);
      }
    }
    return data;
  });
  return { w, h, frames };
}

/** Fotograma del destello de una casilla (−1: sin brillo). La onda recorre el mar en diagonal. */
export function glintFrame(tick, gx, gy) {
  if (hash01(gx, gy, 27) > 0.45) return -1; // solo brillan algunas casillas, sin formar filas
  const p = tick * 0.3 - (gx + gy) * 0.11 + ((gx * 7 + gy * 13) % 5) * 0.2;
  const phase = p - Math.floor(p);
  return phase < 0.6 ? Math.floor(phase / 0.15) : -1;
}
