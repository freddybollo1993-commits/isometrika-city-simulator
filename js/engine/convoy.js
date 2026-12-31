/**
 * CAMINO DE LOS EQUIPOS: del edificio del que salen (o del borde del mapa) hasta la criatura, por la calle.
 * Los tramos de carretera ocupan 2×2 casillas y guardan sus conexiones en `roadMask` (N 1, E 2, S 4, O 8).
 */

import { CONFIG } from '../game/config.js';
import { dirOf } from './pixel/vehicle-art.js';

const W = CONFIG.MAP.ROAD_WIDTH;
const SIDES = [[1, 0, -W], [2, W, 0], [4, 0, W], [8, -W, 0]];
const LANE = 0.35; // distancia al centro de la calzada, por la derecha

/**
 * @param {{gx,gy}|null} from edificio de salida; null: entra por el borde del mapa
 * @param {{x,y}} to destino
 * @returns {{pts: {x,y}[], len: number}}
 */
export function roadPath(grid, from, to) {
  const roads = grid.rootsOf('road');
  const center = (r) => ({ x: r.gx + W / 2, y: r.gy + W / 2 });
  const nearest = (list, p) => list.reduce((best, r) => {
    const c = center(r);
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    return !best || d < best.d ? { r, d } : best;
  }, null);
  const goal = nearest(roads, to);
  const b = from && grid.getTile(from.gx, from.gy) && grid.getTile(from.gx, from.gy).building;
  const door = from && { x: from.gx + ((b && b.size) || 1) / 2, y: from.gy + ((b && b.size) || 1) / 2 };
  const min = grid.unlockedMin;
  const max = min + grid.unlockedSize;
  const out = (p) => Math.min(p.x - min, max - p.x, p.y - min);
  if (!goal) {
    const start = door || { x: to.x < (min + max) / 2 ? min : max, y: to.y };
    return measure([start, to]);
  }
  // Se recorre la red desde el destino: cada tramo apunta al siguiente
  const next = new Map([[`${goal.r.gx},${goal.r.gy}`, null]]);
  const queue = [goal.r];
  for (let i = 0; i < queue.length; i++) {
    const r = queue[i];
    const tile = grid.getTile(r.gx, r.gy);
    const mask = (tile && tile.building && tile.building.roadMask) || 0;
    for (const [bit, dx, dy] of SIDES) {
      const key = `${r.gx + dx},${r.gy + dy}`;
      if (!(mask & bit) || next.has(key)) continue;
      next.set(key, r);
      queue.push({ gx: r.gx + dx, gy: r.gy + dy });
    }
  }
  let at = door ? nearest(queue, door).r : queue.reduce((x, y) => (out(center(y)) < out(center(x)) ? y : x));
  const pts = [];
  if (door) pts.push(door);
  else { // desde fuera del mapa, por el lado más cercano
    const c = center(at);
    const side = [[c.x - min, min - 4, c.y], [max - c.x, max + 4, c.y], [c.y - min, c.x, min - 4]].sort((p, q) => p[0] - q[0])[0];
    pts.push({ x: side[1], y: side[2] });
  }
  while (at) {
    pts.push(center(at));
    at = next.get(`${at.gx},${at.gy}`);
  }
  pts.push(to);
  return measure(pts);
}

/** Quita diagonales (primero un eje y luego el otro) y mide. */
function measure(raw) {
  const pts = [raw[0]];
  for (const p of raw.slice(1)) {
    const a = pts.at(-1);
    if (Math.abs(p.x - a.x) > 0.01 && Math.abs(p.y - a.y) > 0.01) pts.push({ x: p.x, y: a.y });
    pts.push(p);
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return { pts, len };
}

/** Sitio y sentido a `d` casillas de la salida, por el carril derecho: { x, y, dir }. */
export function along(path, d) {
  let left = Math.max(0, Math.min(path.len, d));
  for (let i = 1; i < path.pts.length; i++) {
    const [a, b] = [path.pts[i - 1], path.pts[i]];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 0.01) continue;
    if (left > l && i < path.pts.length - 1) { left -= l; continue; }
    const [ux, uy] = [(b.x - a.x) / l, (b.y - a.y) / l];
    const k = Math.min(l, left);
    return { x: a.x + ux * k - uy * LANE, y: a.y + uy * k + ux * LANE, dir: dirOf(Math.round(ux), Math.round(uy)) };
  }
  const p = path.pts.at(-1);
  return { x: p.x, y: p.y, dir: 0 };
}
