/**
 * ACCESOS DE VEHÍCULOS: cada edificio, de cara a su calle
 *
 * Decide hacia qué calle mira cada edificio, por dónde le entran los coches y en qué tramos se rebaja el bordillo.
 * Solo toca el aspecto: la fachada se dibuja hacia +u (rotación par) o hacia +v (impar), así que un edificio con
 * la calle a su espalda recibe los coches por el costado. Si el jugador lo gira a mano (`turned`), se respeta.
 *
 *   building.access  'f' de frente · 'a'/'b' por el costado de l = 0 o l = w · 'n' sin calle a la que salir;
 *                    detrás, las entradas que no dan a la calle («f:2» es la número 1 cerrada, en bits)
 *   road.cuts        rebajes del bordillo del tramo (road-art.js, readCuts)
 * Ninguno se guarda en la partida: se recalculan al cargarla y cuando cambia la calle.
 */

import { CONFIG } from '../game/config.js';
import { planOf } from './pixel/pixel-buildings.js';
import { STRIP } from './pixel/parking-plan.js';

const FIXED = new Set(['road', 'recreation_zone', 'service_barrier']);
const RUN_UP = 0.42; // por dónde empieza a girar el coche, en casillas antes de la entrada
const CURVE = 0.7; // parte del tramo, junto a su centro, en la que se traza la curva de un cruce
const W = CONFIG.MAP.ROAD_WIDTH;

function roadAt(grid, x, y) {
  const t = grid.getTile(x, y);
  const b = t && t.building;
  if (!b || b.id !== 'road') return null;
  const gx = Math.floor(x / W) * W;
  const gy = Math.floor(y / W) * W;
  const root = grid.getTile(gx, gy).building;
  return root && root.isRoot ? { gx, gy, mask: root.roadMask || 0 } : null;
}

/**
 * ¿Se puede entrar desde la calle por la coordenada `c` (a lo largo de ella)? `side`: lado del solar que da a la
 * calle (0 = −v, 1 = +u, 2 = +v, 3 = −u). Devuelve el carril pegado al solar: { gx, gy, dx, dy, c } o null.
 */
export function laneFor(grid, x, y, side, c) {
  const seg = roadAt(grid, x, y);
  if (!seg) return null;
  // se circula por la derecha: el carril pegado al solar es el que lo deja a mano derecha
  const [dx, dy, ahead, behind] = [[1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2], [0, -1, 1, 4]][side];
  const s = dx + dy;
  const along = (c - (dx ? seg.gx : seg.gy) - W / 2) * s; // respecto al centro del tramo, en el sentido de la marcha
  if (!(seg.mask & behind) || (!(seg.mask & ahead) && along > -CURVE + 0.1)) return null;
  return { gx: seg.gx, gy: seg.gy, dx, dy, along, c };
}

/** Los tres lados por los que un edificio puede recibir coches, según su rotación. */
function sidesOf(b, size) {
  const { gx, gy } = b;
  const strip = size - STRIP;
  return (b.rotation || 0) % 2 === 0 ? {
    f: { side: 1, at: (l) => [gx + size, Math.floor(gy + l), gy + l] },
    a: { side: 0, at: () => [gx + size - 1, gy - 1, gx + strip] },
    b: { side: 2, at: () => [gx + size - 1, gy + size, gx + strip] },
  } : {
    f: { side: 2, at: (l) => [Math.floor(gx + l), gy + size, gx + l] },
    a: { side: 3, at: () => [gx - 1, gy + size - 1, gy + strip] },
    b: { side: 1, at: () => [gx + size, gy + size - 1, gy + strip] },
  };
}

/** Por dónde le llegan los coches a un edificio: { mode, closed, lanes: Map(entrada → carril), front } o null si no lleva. */
export function accessOf(grid, b, def) {
  const size = b.size || def.size || 1;
  const plan = planOf(b, def);
  const sides = sidesOf(b, size);
  let front = 0;
  for (let i = 0; i < size; i++) if (roadAt(grid, ...sides.f.at(i + 0.5))) front++;
  if (!plan) return { plan: null, mode: '', closed: 0, front, beside: ['a', 'b'].find((key) => roadAt(grid, ...sides[key].at(0))) };
  const lane = (key, l) => { const [x, y, c] = sides[key].at(l); return laneFor(grid, x, y, sides[key].side, c); };
  // de frente: cada entrada por su sitio
  let closed = 0;
  let open = 0;
  plan.gates.forEach(([a, z], i) => {
    const mine = plan.bays.filter((q) => q.gate > a && q.gate < z);
    const ok = mine.length ? mine.some((q) => lane('f', q.gate)) : !!roadAt(grid, ...sides.f.at((a + z) / 2));
    if (ok) open++; else closed |= 1 << i;
  });
  if (open) return { plan, mode: 'f', closed, front, lane: (bay) => lane('f', bay.gate), side: sides.f.side };
  for (const key of ['a', 'b']) {
    const way = lane(key, 0);
    if (way) return { plan, mode: key, closed: 0, front, lane: () => way, side: sides[key].side };
  }
  return { plan, mode: 'n', closed: 0, front };
}

/** Lo bien que le queda una rotación: la calle delante, y si lleva coches, que puedan entrar. */
function score(grid, b, def, rotation) {
  const a = accessOf(grid, { ...b, rotation }, def);
  return (a.front ? 2 : 0) + (a.mode === 'f' ? 2 : a.mode === 'a' || a.mode === 'b' ? 1 : 0);
}

/** La rotación (0 o 1) con la que el edificio mira a la calle; si las dos valen igual, la que ya tenía. */
export function facingRoad(grid, b, def) {
  const now = (b.rotation || 0) % 2;
  if (FIXED.has(def.id)) return b.rotation || 0;
  return score(grid, b, def, 1 - now) > score(grid, b, def, now) ? 1 - now : now;
}

const eighth = (x) => Math.round(x * 8) / 8;

/**
 * Repasa todos los edificios: los orienta, les pone su acceso y rebaja los bordillos. Solo escribe lo que cambia,
 * para no volver a dibujar nada sin motivo.
 * @returns {Map<string, object>} aparcamientos a los que se puede llegar: «gx,gy» → { b, def, plan, access, … }
 */
export function refreshAccess(grid) {
  const lots = new Map();
  const cuts = new Map();
  const cut = (x, y, side, a, z) => {
    for (let c = Math.floor(a / W) * W; c < z; c += W) { // una entrada puede caer entre dos tramos
      const alongU = side === 0 || side === 2;
      const seg = roadAt(grid, alongU ? c : x, alongU ? y : c);
      if (!seg) continue;
      const [p, q] = [eighth(Math.max(a, c) - c), eighth(Math.min(z, c + W) - c)];
      if (q - p < 0.1) continue;
      const key = `${seg.gx},${seg.gy}`;
      if (!cuts.has(key)) cuts.set(key, []);
      cuts.get(key).push(`${(side + 2) % 4}:${p}_${q}`); // el lado del tramo que da al solar
    }
  };
  const roads = [];
  for (let gy = 0; gy < grid.size; gy++) {
    for (let gx = 0; gx < grid.size; gx++) {
      const b = grid.tiles[gy][gx].building;
      if (!b || !b.isRoot) continue;
      if (b.id === 'road') { roads.push(b); continue; }
      const def = CONFIG.BUILDINGS[b.id];
      if (!def || FIXED.has(b.id)) continue;
      if (!b.turned) {
        const r = facingRoad(grid, b, def);
        if (r !== (b.rotation || 0)) b.rotation = r;
      }
      const way = accessOf(grid, b, def);
      if (b.id === 'farm_organic') { // sin plazas, pero su camino de tierra busca la calle
        const track = way.front ? 'f' : way.beside || 'n';
        if (b.access !== track) b.access = track;
      }
      if (!way.plan) continue;
      const access = way.mode + (way.closed ? `:${way.closed}` : '');
      if (b.access !== access) b.access = access;
      if (way.mode === 'n') continue;
      const size = b.size || def.size || 1;
      const front = (b.rotation || 0) % 2 === 0;
      const [x, y] = way.mode === 'f' ? (front ? [gx + size, gy] : [gx, gy + size]) : way.mode === 'a' ? (front ? [gx, gy - 1] : [gx - 1, gy]) : (front ? [gx, gy + size] : [gx + size, gy]);
      const base = front ? gy : gx;
      if (way.mode === 'f') way.plan.gates.forEach(([a, z], i) => { if (!(way.closed & (1 << i))) cut(x, y, way.side, base + a, base + z); });
      else { const o = (front ? gx : gy) + size; cut(x, y, way.side, o - 0.38, o); }
      if (way.plan.bays.length) lots.set(`${gx},${gy}`, { ...way, key: `${gx},${gy}`, b, def, gx, gy, size, front: front ? 'u' : 'v' });
    }
  }
  for (const r of roads) {
    const text = (cuts.get(`${r.gx},${r.gy}`) || []).sort().join(';');
    if ((r.cuts || '') !== text) r.cuts = text;
  }
  return lots;
}

export { RUN_UP };
