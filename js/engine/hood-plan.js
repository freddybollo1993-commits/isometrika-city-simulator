/**
 * QUÉ SE VE EN LOS SOLARES DE CADA BARRIO
 * Reparte piezas (pixel/hood-lots.js) por las casillas libres junto a las calles y las casas. Siempre salen las mismas
 * para las mismas casillas; al construir en una, su pieza desaparece. Solo decora: ni ocupa ni estorba, y no se guarda.
 */

import { hash01 } from './pixel/pixel-canvas.js';
import { boundsOf } from '../game/districts.js';

const MOST = 9; // piezas sueltas por barrio, como mucho

/** Lo que se pone en un barrio: `run` tres casillas seguidas de muro, `loose` piezas sueltas, `share` parte de lo libre que ocupan. */
const THEMES = {
  abandoned: { run: [['ruin', 0], ['ruin', 1], ['plain', 0]], loose: ['dead', 'brush', 'car', 'brush', 'dump', 'brush'], share: 0.4 },
  marginal: { run: [['graffiti', 0], ['graffiti', 1], ['graffiti', 2]], loose: ['car', 'dump', 'fire', 'brush', 'sofa', 'brush'], share: 0.34 },
  decline: { run: [['tagwall', 0], ['plain', 0], ['tagwall', 1]], loose: ['brush', 'dump', 'brush', 'brush'], share: 0.18 },
  recover: { run: [['mural0', 0], ['mural1', 0], ['mural3', 0]], loose: ['flowers', 'brush', 'picnic'], share: 0.14 },
  family: { run: [['mural0', 0], ['mural1', 0], ['mural2', 0]], loose: ['slide', 'swing', 'picnic', 'stand', 'flowers', 'picnic'], share: 0.26 },
  market: { run: null, loose: ['terrace', 'terrace', 'terrace', 'flowers', 'terrace'], share: 0.26 },
  prosper: { run: [['mural0', 0], ['mural1', 0], ['mural2', 0]], loose: ['flowers', 'picnic', 'terrace', 'flowers', 'slide'], share: 0.2 },
};

/** Ambiente de un barrio en sus solares, o null si no se nota nada. */
export function themeOf(d) {
  if (d.trend > 0 && d.score < 60) return 'recover';
  if (d.state === 'abandoned' || d.state === 'marginal' || d.state === 'decline') return d.state;
  if (d.combos.includes('market')) return 'market';
  if (d.combos.includes('family')) return 'family';
  return d.state === 'prosper' ? 'prosper' : null;
}

/** Casillas libres de un barrio pegadas a una calle o a un edificio: { x, y, rank }, con `rank` mayor si un edificio la tapa. */
function freeTiles(grid, id) {
  const { x0, y0, x1, y1 } = boundsOf(id);
  const at = (x, y) => (grid.tiles[y] ? grid.tiles[y][x] : null);
  const open = (t) => !!t && !t.building && !t.deco && t.terrain !== 'water' && !t.flooded && !t.onFire && !t.locked;
  const out = [];
  for (let gy = y0; gy < y1 && gy < grid.size; gy++) for (let gx = x0; gx < x1 && gx < grid.size; gx++) {
    if (!open(at(gx, gy))) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => { const t = at(gx + i, gy + j); return t && t.building; })) {
      const hidden = [[1, 1], [1, 0], [0, 1], [2, 2], [2, 1], [1, 2]].some(([i, j]) => { const t = at(gx + i, gy + j); return t && t.building && t.building.id !== 'road'; });
      out.push({ x: gx, y: gy, rank: hash01(gx, gy, 71) + (hidden ? 1 : 0) });
    }
  }
  return out;
}

export class HoodPlan {
  constructor() {
    this.spots = new Map(); // "gx,gy" → { piece, v, gx, gy }
    this.themes = new Map(); // barrio → ambiente
    this.stamp = '';
  }

  /** Se rehace cada día y cuando un barrio cambia de ambiente. Devuelve si ha cambiado. */
  update(sim, grid) {
    if (!sim || !sim.districts) return false;
    const list = [...sim.districts.map.values()];
    const stamp = `${sim.day}|${list.map((d) => `${d.id}${themeOf(d)}`).join()}`;
    if (this.stamp === stamp && this.grid === grid) return false;
    this.stamp = stamp;
    this.grid = grid;
    this.spots.clear();
    this.themes.clear();
    for (const d of list) {
      const name = themeOf(d);
      if (!name) continue;
      this.themes.set(d.id, name);
      this._fill(grid, d.id, THEMES[name]);
    }
    return true;
  }

  _fill(grid, id, theme) {
    const free = freeTiles(grid, id).sort((a, b) => a.rank - b.rank);
    const open = new Set(free.map(({ x, y }) => `${x},${y}`));
    const put = (gx, gy, piece, v) => { this.spots.set(`${gx},${gy}`, { piece, v, gx, gy }); open.delete(`${gx},${gy}`); };
    const run = theme.run && free.find(({ x, y }) => open.has(`${x + 1},${y}`) && open.has(`${x + 2},${y}`));
    if (run) theme.run.forEach(([piece, v], i) => put(run.x + i, run.y, piece, v));
    const most = Math.min(MOST, Math.ceil(free.length * theme.share));
    let n = 0;
    for (const { x, y } of free) {
      if (n >= most) break;
      if (!open.has(`${x},${y}`)) continue;
      put(x, y, theme.loose[n % theme.loose.length], Math.floor(hash01(x, y, 72) * 4));
      n++;
    }
  }

  /** Pieza de una casilla, si sigue libre. */
  at(gx, gy, tile) {
    if (tile.building || tile.deco || tile.flooded || tile.onFire) return null;
    return this.spots.get(`${gx},${gy}`) || null;
  }
}
