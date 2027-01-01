/**
 * TRANSPARENCIA AL CONSTRUIR
 * En la vista isométrica un edificio tapa el suelo que queda detrás de él. Mientras se está colocando
 * una obra, los edificios que tapan justo esa zona se vuelven translúcidos para ver dónde cae; al
 * fijarla (o cancelarla) vuelven a verse normales. El resto del tiempo todos son opacos.
 *
 * Es lógica pura sobre la cuadrícula; cada motor de dibujo aplica el resultado a sus imágenes
 * (alfa de sprite en GPU, globalAlpha en Canvas 2D) suavizándolo en el tiempo.
 */

import { CONFIG, buildingHeight } from '../game/config.js';
import { Preferences } from '../game/preferences.js';

/** La transparencia se puede apagar desde Ajustes (por defecto, encendida). */
export function occlusionEnabled() {
  return Preferences.get('xray') !== false;
}

export const FADE = {
  ALPHA: 0.36, // opacidad de un edificio que tapa la obra
  MIN_HEIGHT: 20, // lo más bajo (px) apenas esconde suelo: se queda como está
  SPEED: 0.18, // suavizado por fotograma
};

/**
 * Zona de la obra que se está colocando, en casillas, o null si no hay ninguna: el área marcada o la
 * huella del fantasma. Tras fijar una obra el fantasma sigue en su sitio por si se quiere poner otra:
 * hasta que se mueva (`settled`) no cuenta.
 */
export function placementTarget(gs) {
  if (!gs || !gs.active || !gs.buildingId) return null;
  const r = (gs.plan && (gs.plan.rect || gs.plan.line)) || gs.area;
  if (r) {
    return { gx: Math.min(r.gx0, r.gx1), gy: Math.min(r.gy0, r.gy1), w: Math.abs(r.gx1 - r.gx0) + 1, h: Math.abs(r.gy1 - r.gy0) + 1 };
  }
  if (gs.settled) return null;
  const s = (CONFIG.BUILDINGS[gs.buildingId] || {}).size || 1;
  return { gx: gs.gx, gy: gs.gy, w: s, h: s };
}

/**
 * ¿El edificio `b` tapa el suelo en (u, v)? La mirada sube desde ese punto hacia la cámara avanzando
 * lo mismo en los dos ejes: queda tapado si cruza la huella antes de superar la altura del edificio.
 */
export function hidesGround(b, u, v) {
  const from = Math.max(b.gx - u, b.gy - v, 0);
  const to = Math.min(b.gx + b.w - u, b.gy + b.h - v, b.height / CONFIG.CANVAS.TILE_HEIGHT);
  return to - from > 0.01;
}

/** ¿Se dibuja la silueta de la obra? Recién fijada no: aparece otra vez al mover la siguiente. */
export const showsGhost = (gs) => placementTarget(gs) !== null;

/** Claves de los edificios que tapan alguna casilla de la zona `target`. */
export function computeFades(buildings, target) {
  const fade = new Set();
  if (!target) return fade;
  const { gx, gy, w, h } = target;
  for (const b of buildings) {
    if (b.height < FADE.MIN_HEIGHT) continue;
    search:
    for (let y = gy; y < gy + h; y++) {
      for (let x = gx; x < gx + w; x++) {
        if (hidesGround(b, x + 0.5, y + 0.5)) {
          fade.add(b.key);
          break search;
        }
      }
    }
  }
  return fade;
}

/**
 * Puntos del suelo de la obra, en píxeles lógicos: cuatro por casilla (uno en las zonas grandes). Con ellos el motor GPU
 * comprueba qué dibujos tapan de verdad la obra, sin fiarse de la altura calculada.
 */
export function zonePoints({ gx, gy, w, h }) {
  const at = w * h > 36 ? [0.5] : [0.25, 0.75];
  const { TILE_WIDTH: tw, TILE_HEIGHT: th } = CONFIG.CANVAS;
  const out = [];
  for (let y = gy; y < gy + h; y++) {
    for (let x = gx; x < gx + w; x++) for (const dv of at) for (const du of at) out.push([(x + du - y - dv) * (tw / 2), (x + du + y + dv) * (th / 2)]);
  }
  return out;
}

/** ¿Puede tapar la zona algo que ocupa desde (gx, gy) w × h casillas? Solo si no queda detrás de ella. */
export const inFrontOf = (t, gx, gy, w, h) => gx + w > t.gx && gy + h > t.gy;

/** Parte del suelo de la obra que puede quedar tapada sin que estorbe. */
export const HIDDEN_SHARE = 0.01;

/** Edificios que deben verse translúcidos ahora mismo (vacío si no se está colocando nada). */
export function placementFades(grid, ghostState) {
  const target = occlusionEnabled() ? placementTarget(ghostState) : null;
  if (!target) return new Set();
  const buildings = [];
  for (let gy = 0; gy < grid.size; gy++) {
    for (let gx = 0; gx < grid.size; gx++) {
      const b = grid.tiles[gy][gx].building;
      if (!b || !b.isRoot || b.id === 'road') continue;
      const def = CONFIG.BUILDINGS[b.id];
      if (!def) continue;
      const size = b.size || def.size || 1;
      buildings.push({ key: `b${gx},${gy}`, gx, gy, w: b.w || size, h: b.h || size, height: buildingHeight(def, b.level || 1) });
    }
  }
  return computeFades(buildings, target);
}
