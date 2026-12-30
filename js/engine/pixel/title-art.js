/**
 * ISLA DE LA PORTADA
 * El suelo de la ciudad de muestra que se ve detrás del menú de inicio (title-scene.js): césped, playa,
 * escalón de tierra y la espuma y el agua clara que lo rodean. El mar abierto queda transparente.
 */

import { hash01, hex } from './pixel-canvas.js';
import { grassAt, grassTones } from './ground-hd.js';

export const ISLAND = 12; // casillas por lado de la ciudad (la isla sobresale un poco)
const REACH = 3.2; // hasta dónde llega el agua clara, desde el borde
const SAND = [[222, 199, 146, 255], [236, 217, 168, 255], [246, 232, 192, 255]];
const CLIFF = [[150, 112, 74, 255], [112, 80, 58, 255]];
// agua por franjas, de la orilla hacia fuera (la noche la tiñe después title-scene.js)
const WATER = { day: ['#7ed3e4', '#5bb9d9', '#43a1cd'], night: ['#4f8fb8', '#3a6f9c', '#28507a'] };
const FOAM = { day: [240, 252, 255, 255], night: [138, 172, 214, 255] };
const PLANK = [[176, 126, 78, 255], [150, 104, 64, 255], [98, 66, 46, 255]];
const PIER = 2.9; // largo de los muelles en que acaban las avenidas
const ROAD = [4, 6]; // casillas que ocupa cada avenida

/** Distancia al borde de la isla: negativa en tierra. */
function edge(u, v) {
  const a = Math.abs(u - ISLAND / 2) / (ISLAND / 2 + 1.35);
  const b = Math.abs(v - ISLAND / 2) / (ISLAND / 2 + 1.35);
  const d = (a ** 7 + b ** 7) ** (1 / 7) - 1;
  const w = Math.atan2(v - ISLAND / 2, u - ISLAND / 2);
  return d * (ISLAND / 2) + Math.sin(w * 5 + 1) * 0.16 + Math.sin(w * 11) * 0.09 + Math.sin(w * 23 + 2) * 0.05;
}

/** Muelle de tablones al final de una avenida: `a` a lo largo, `b` a lo ancho. */
function pier(a, b, n) {
  const [b0, b1] = [ROAD[0] + 0.45, ROAD[1] - 0.45];
  if (a < ISLAND || a > ISLAND + PIER || b < b0 || b > b1) return null;
  if (b < b0 + 0.07 || b > b1 - 0.07 || a > ISLAND + PIER - 0.07) return PLANK[2];
  const t = (a * 5) % 1;
  return t < 0.14 ? PLANK[2] : PLANK[n < 0.4 ? 1 : 0];
}

/** @returns {{w,h,originX,originY,data}} píxeles reales; el origen es la esquina (0, 0) de la ciudad */
export function paintIsland({ S, look, night = false }) {
  const water = (night ? WATER.night : WATER.day).map(hex);
  const foam = night ? FOAM.night : FOAM.day;
  const M = REACH + 1.4;
  const w = Math.ceil((ISLAND + 2 * M) * 32 * S);
  const h = Math.ceil((ISLAND + 2 * M) * 16 * S) + 8 * S;
  const originX = w / 2;
  const originY = M * 16 * S;
  const data = new Uint8ClampedArray(w * h * 4);
  const tones = grassTones(look.lawn, true);
  const block = Math.max(1, S >> 1); // el agua y la arena, en píxeles más gruesos
  const at = (px, py) => {
    const a = (px + 0.5 - originX) / (16 * S);
    const b = (py + 0.5 - originY) / (8 * S);
    return [(b + a) / 2, (b - a) / 2];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = at(x, y);
      const e = edge(u, v);
      if (e > REACH && Math.max(u, v) > ISLAND + PIER + 0.5) continue;
      const bx = Math.floor(x / block);
      const by = Math.floor(y / block);
      const n = hash01(bx, by, 5);
      let c = null;
      let alpha = 255;
      const beach = 0.62 + Math.sin(Math.atan2(v - 6, u - 6) * 3 + 0.6) * 0.26; // la playa se ensancha y se estrecha
      const dock = pier(u, v, n) || pier(v, u, n);
      if (dock) c = dock;
      else if (e < -beach + (n - 0.5) * 0.12) c = look.snow > 0.5 ? [238, 244, 251, 255] : grassAt(look.lawn, look, u + 40, v + 40, x, y, 0, tones);
      else if (e < 0) c = look.snow > 0.5 && e < -0.3 ? [228, 236, 246, 255] : SAND[e > -0.12 ? 0 : n < 0.12 ? 0 : n > 0.9 ? 2 : 1];
      else {
        // escalón: la tierra que asoma bajo la playa por los lados que miran a la cámara
        const [ut, vt] = at(x, y - 3 * S);
        if (pier(ut, vt, 1) || pier(vt, ut, 1)) c = CLIFF[1]; // pilotes y sombra bajo el muelle
        else if (edge(ut, vt) < 0) c = CLIFF[u - v > 0 ? 1 : 0];
        else if (e > REACH) continue;
        else {
          const ring = Math.abs(e - 0.34 - Math.sin((u - v) * 3) * 0.05);
          if (ring < 0.07 || (Math.abs(e - 0.9 - Math.sin((u + v) * 2.3) * 0.12) < 0.045 && hash01(bx >> 3, by >> 2, 9) < 0.6)) c = foam;
          else {
            const t = e + Math.sin(u * 2.1 + v * 1.3) * 0.13 + Math.sin(u * 0.9 - v * 2.4) * 0.16;
            if (t > REACH - 0.4) continue;
            c = water[t < 0.75 ? 0 : t < 1.7 ? 1 : 2];
            alpha = night ? 255 : t < 1.7 ? 230 : 150; // el tinte de la noche aclararía lo translúcido
          }
        }
      }
      const i = (y * w + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = alpha;
    }
  }
  return { w, h, originX, originY, data };
}
