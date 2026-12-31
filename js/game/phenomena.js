/**
 * LOS FENÓMENOS FUERTES, UNO A UNO
 * Cada uno tiene su época, su zona del mapa, su defensa y una sola decisión del alcalde. Aquí está qué casillas
 * amenaza (`zone`, que se recalcula mientras dura el aviso: una defensa nueva la encoge a la vista), qué
 * golpes da y a qué hora (`start` los programa) y qué hace cada golpe (ACTS). El calendario, los avisos y el
 * reloj los lleva disasters.js.
 */

import { CONFIG } from './config.js';

const SCALE = (CONFIG.MAP && CONFIG.MAP.SCALE) || 1;
const TREES = new Set(['oak', 'pine', 'birch', 'pines', 'young', 'palm', 'bush']);
const PARKS = new Set(['deco_park', 'deco_plaza', 'deco_botanical', 'recreation_zone']);
export const isTree = (deco) => TREES.has(deco);

const rnd = (a, b) => a + Math.random() * (b - a);

/** `cost`: lo paga el Estado, a precios del día 1. Las de coste 0 se pagan de otra forma, y lo dice el texto. */
export const PHENOMENA = {
  storm: {
    icon: '⛈️', name: 'Tormenta eléctrica', days: 1, where: 'Edificios altos y bosque', defense: 'Pararrayos y Bomberos', build: 'utility_lightning_rod',
    text: 'Los rayos buscan los edificios altos y el bosque: provocan incendios y apagones.',
    options: [
      { id: 'guard', icon: '🚒', name: 'Bomberos de guardia', cost: 600, detail: 'Apagan antes los fuegos en toda la ciudad' },
      { id: 'cut', icon: '🔌', name: 'Bajar los interruptores', cost: 0, detail: 'Sin apagones, pero las tiendas venden menos ese día' },
    ],
  },
  heatwave: {
    icon: '🥵', name: 'Ola de calor', days: 4, where: 'Bosque cercano a la ciudad', defense: 'Bomberos y claros sin árboles', build: 'service_fire',
    text: 'El bosque arde y el viento empuja el fuego. Más consumo de luz y de agua, sobre todo con mucho asfalto.',
    options: [
      { id: 'firebreak', icon: '🪓', name: 'Abrir un cortafuegos', cost: 900, detail: 'Tala una franja alrededor de los edificios: el fuego no la cruza' },
      { id: 'shelter', icon: '🧊', name: 'Refugios frescos', cost: 600, detail: 'El calor no baja la felicidad y se gasta menos luz' },
    ],
  },
  hurricane: {
    icon: '🌀', name: 'Huracán', days: 3, where: 'Costa y edificios altos', defense: 'Muro Marino', build: 'service_barrier',
    text: 'Entra por el mar: marejada y viento, unas horas de calma en el ojo y otra vez viento.',
    options: [
      { id: 'boards', icon: '📦', name: 'Sacos y tablones', cost: 1200, detail: 'La mitad de daño en los edificios' },
      { id: 'evacuate', icon: '🚌', name: 'Evacuar la costa', cost: 700, detail: 'Los vecinos no pasan miedo: no baja la felicidad' },
    ],
  },
  flood: {
    icon: '🌊', name: 'Inundación', days: 3, where: 'Barrios con mucho asfalto', defense: 'Parques que absorben el agua', build: 'deco_park',
    text: 'El agua se queda donde todo es asfalto: corta las calles y daña los edificios.',
    options: [
      { id: 'pumps', icon: '🚰', name: 'Bombas de agua', cost: 900, detail: 'Se seca en un día y hace la mitad de daño' },
      { id: 'close', icon: '🚧', name: 'Cerrar los bajos', cost: 0, detail: 'Un tercio menos de daño, pero las tiendas venden menos' },
    ],
  },
  tornado: {
    icon: '🌪️', name: 'Tornado', days: 1, where: 'Campo abierto', defense: 'Hileras de árboles y parques', build: 'deco_park',
    text: 'Cruza el mapa por el camino marcado y destroza lo que pisa. Los árboles lo frenan.',
    options: [
      { id: 'trees', icon: '🌲', name: 'Plantar una barrera', cost: 900, detail: 'Dos hileras de pinos en su camino: lo debilitan antes de llegar' },
      { id: 'shelter', icon: '📣', name: 'Avisar a los vecinos', cost: 400, detail: 'Todos a cubierto: no baja la felicidad' },
    ],
  },
  blizzard: {
    icon: '❄️', name: 'Ventisca', days: 2, where: 'Todo, peor en campo abierto', defense: 'Baterías y Bomberos', build: 'utility_battery',
    text: 'La nieve corta las calles, dispara el consumo de luz y castiga a los edificios aislados.',
    options: [
      { id: 'plow', icon: '🚜', name: 'Quitanieves', cost: 900, detail: 'Las calles siguen abiertas y las tiendas venden casi igual' },
      { id: 'save', icon: '🧣', name: 'Ahorrar luz', cost: 0, detail: 'Sube menos el consumo, pero se pasa frío: baja la felicidad' },
    ],
  },
  earthquake: {
    icon: '🌋', name: 'Terremoto', days: 1, where: 'Toda la ciudad', defense: 'Radar y sensores sísmicos', build: 'service_seismic_radar',
    text: 'Una sacudida que daña edificios por toda la ciudad.',
    options: [
      { id: 'check', icon: '👷', name: 'Reforzar edificios', cost: 1000, detail: 'Un 40 % menos de daño' },
    ],
  },
};

// ---------------------------------------------------------------------------
// Lo que hay en el mapa
// ---------------------------------------------------------------------------

const inside = (g, x, y) => x >= g.unlockedMin && y >= g.unlockedMin && x < g.unlockedMin + g.unlockedSize && y < g.unlockedMin + g.unlockedSize;

/** Edificios de la ciudad (sin calles): { gx, gy, b, def, size, x, y, h }. */
export function rootsIn(g) {
  const out = [];
  for (let gy = 0; gy < g.size; gy++) {
    for (let gx = 0; gx < g.size; gx++) {
      const b = g.tiles[gy][gx].building;
      const def = b && b.isRoot && b.id !== 'road' && CONFIG.BUILDINGS[b.id];
      if (!def) continue;
      const size = b.size || def.size || 1;
      const floors = def.floors ? def.floors[Math.min(b.level || 1, def.floors.length) - 1] * (def.floorPx || 12) : (def.height || 20);
      out.push({ gx, gy, b, def, size, x: gx + size / 2, y: gy + size / 2, h: floors });
    }
  }
  return out;
}

/** Suma por ventanas: total de `value(tile)` en el cuadrado de radio r de cada casilla. */
function density(g, value, r) {
  const n = g.size;
  const acc = Array.from({ length: n + 1 }, () => new Float32Array(n + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) acc[y + 1][x + 1] = value(g.tiles[y][x], x, y) + acc[y][x + 1] + acc[y + 1][x] - acc[y][x];
  return (x, y) => {
    const [x0, x1, y0, y1] = [Math.max(0, x - r), Math.min(n, x + r + 1), Math.max(0, y - r), Math.min(n, y + r + 1)];
    return (acc[y1][x1] - acc[y0][x1] - acc[y1][x0] + acc[y0][x0]) / ((x1 - x0) * (y1 - y0));
  };
}

const rootId = (g, t) => (t.building ? (t.building.isChild ? (g.getTile(t.building.rootGx, t.building.rootGy).building || {}).id : t.building.id) : null);

/** Parte de la ciudad cubierta de asfalto y edificios, de 0 a 1. */
export function pavedShare(g) {
  let paved = 0;
  let land = 0;
  for (let y = g.unlockedMin; y < g.unlockedMin + g.unlockedSize; y++) {
    for (let x = g.unlockedMin; x < g.unlockedMin + g.unlockedSize; x++) {
      const t = g.tiles[y][x];
      if (t.terrain === 'water') continue;
      land++;
      if (t.building && !PARKS.has(rootId(g, t))) paved++;
    }
  }
  return land ? paved / land : 0;
}

/** Columnas de costa que cubre cada Muro Marino. */
function walls(g) {
  return g.rootsOf('service_barrier').map(({ gx, gy }) => {
    const b = g.tiles[gy][gx].building;
    const def = CONFIG.BUILDINGS.service_barrier;
    const lv = def.levels[b.level || 1] || {};
    return b.construction || b.ruined ? null : { x: gx + 1, half: 1 + ((lv.defense || 1) + 1) * SCALE };
  }).filter(Boolean);
}
const behindWall = (list, x) => list.some((w) => Math.abs(x - w.x) <= w.half);

/** ¿Lo cubre un edificio de este tipo que esté funcionando? */
function covered(g, id, x, y) {
  const def = CONFIG.BUILDINGS[id];
  return g.rootsOf(id).find(({ gx, gy }) => {
    const b = g.tiles[gy][gx].building;
    if (b.construction || b.ruined || b.closed || b.suspended) return false;
    const lv = def.levels[b.level || 1] || {};
    return Math.abs(gx - x) + Math.abs(gy - y) <= (lv.radius || def.radius || 0);
  }) || null;
}

/** Bomberos cerca (los de guardia cubren toda la ciudad). */
export const firemen = (g, x, y) => !!covered(g, 'service_fire', x, y);

// ---------------------------------------------------------------------------
// Zonas amenazadas
// ---------------------------------------------------------------------------

/** Casillas a las que llega la marejada. */
function surge(sys, e) {
  const g = sys.grid;
  const reach = sys.tech('smart_levees') ? 1 : e.sev > 1.2 ? 3 : e.sev < 0.7 ? 1 : 2;
  const shield = walls(g);
  const out = [];
  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) {
      const d = g.coastDistance(x, y);
      if (d > 0 && d <= reach && inside(g, x, y) && !behindWall(shield, x)) out.push([x, y]);
    }
  }
  return out;
}

/** Barrios donde el agua no tiene por dónde irse. */
function lowlands(sys, e) {
  const g = sys.grid;
  const soak = density(g, (t) => {
    if (t.terrain === 'water') return -0.5;
    const id = rootId(g, t);
    if (!id) return isTree(t.deco) ? -1 : -0.35;
    return PARKS.has(id) ? -2.2 : id === 'farm_organic' ? -0.3 : 1;
  }, 3 * SCALE);
  const list = [];
  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) {
      const t = g.tiles[y][x];
      if (t.terrain === 'water' || !inside(g, x, y)) continue;
      const v = soak(x, y);
      if (v > 0.18) list.push([x, y, v]);
    }
  }
  const max = Math.round(85 * e.sev * (sys.tech('smart_levees') ? 0.5 : 1));
  if (list.length <= max) return list.map(([x, y]) => [x, y]);
  // el agua se junta: los charcos crecen desde las casillas peores
  const best = new Map(list.map((q) => [`${q[0]},${q[1]}`, q[2]]));
  const heap = [list.reduce((a, b) => (b[2] > a[2] ? b : a))];
  const seen = new Set([`${heap[0][0]},${heap[0][1]}`]);
  const out = [];
  while (out.length < max && heap.length) {
    let k = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][2] > heap[k][2]) k = i;
    const [x, y] = heap.splice(k, 1)[0];
    out.push([x, y]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${x + dx},${y + dy}`;
      if (seen.has(key) || !best.has(key)) continue;
      seen.add(key);
      heap.push([x + dx, y + dy, best.get(key)]);
    }
  }
  return out;
}

/** Lo que busca el rayo: edificios altos sin pararrayos, con su peso. */
function exposed(sys) {
  return rootsIn(sys.grid).map((r) => ({ ...r, w: Math.pow(r.h / 20, 1.5), rod: covered(sys.grid, 'utility_lightning_rod', r.gx, r.gy) }));
}

/** Edificios aislados, los que más castiga la ventisca. */
function lonely(sys) {
  const g = sys.grid;
  const built = density(g, (t) => (t.building && rootId(g, t) !== 'road' ? 1 : isTree(t.deco) ? 0.6 : 0), 2 * SCALE);
  return rootsIn(g).map((r) => ({ ...r, open: 1 - Math.min(1, built(r.gx, r.gy) * 1.6) })).filter((r) => !firemen(g, r.gx, r.gy))
    .sort((a, b) => b.open - a.open).filter((r, i) => r.open > 0.35 || (i < 5 && r.open > 0.1)); // los más aislados de la ciudad
}

/** Camino del tornado: entra por un lado, cruza y sale por el otro. Prefiere campo abierto, pero siempre roza la ciudad. */
export function trackOf(sys, e) {
  const g = sys.grid;
  const a = g.unlockedMin;
  const z = a + g.unlockedSize - 1;
  const paths = [];
  for (let k = 0; k < 30; k++) {
    const east = Math.random() < 0.5;
    const low = Math.min(z, g.shoreRow(Math.round((a + z) / 2)) - 5);
    const y0 = rnd(a + 4, low);
    const y1 = rnd(a + 4, low);
    const swing = rnd(2, 5);
    const turn = rnd(0, 6.28);
    const pts = [];
    let hits = 0;
    const seen = new Set();
    for (let i = 0; i <= z - a; i++) {
      const p = i / (z - a);
      const x = east ? a + i : z - i;
      const y = y0 + (y1 - y0) * p + Math.sin(turn + p * 7) * swing * Math.sin(p * Math.PI);
      pts.push([x + 0.5, Math.round(y * 10) / 10]);
      for (let dy = -1; dy <= 1; dy++) {
        const t = g.getTile(x, Math.floor(y) + dy);
        const id = t && rootId(g, t);
        if (id && id !== 'road') {
          const key = t.building.isChild ? `${t.building.rootGx},${t.building.rootGy}` : `${t.gx},${t.gy}`;
          if (!seen.has(key)) { seen.add(key); hits++; }
        }
      }
    }
    paths.push({ pts, hits });
  }
  const want = Math.max(2, Math.round(4 * e.sev));
  return paths.sort((p, q) => Math.abs(p.hits - want) - Math.abs(q.hits - want))[0].pts;
}

export const ZONES = {
  storm: (sys) => exposed(sys).filter((r) => !r.rod && r.h >= 26).sort((a, b) => b.w - a.w).slice(0, 12).flatMap(footprint),
  hurricane: surge,
  flood: lowlands,
  tornado: (sys, e) => e.path.map(([x, y]) => [Math.floor(x), Math.floor(y)]),
  blizzard: (sys) => lonely(sys).flatMap(footprint),
};

function footprint(r) {
  const out = [];
  for (let y = 0; y < r.size; y++) for (let x = 0; x < r.size; x++) out.push([r.gx + x, r.gy + y]);
  return out;
}

function weighted(list, w) {
  let k = Math.random() * list.reduce((s, q) => s + w(q), 0);
  for (const q of list) { k -= w(q); if (k <= 0) return q; }
  return list[list.length - 1];
}

/** Casillas con árbol, con su peso; `n` caen al suelo. */
function topple(sys, n, weight) {
  const g = sys.grid;
  const list = [];
  for (let y = g.unlockedMin; y < g.unlockedMin + g.unlockedSize; y++) {
    for (let x = g.unlockedMin; x < g.unlockedMin + g.unlockedSize; x++) {
      const t = g.getTile(x, y);
      if (t && !t.building && isTree(t.deco)) list.push({ x, y, w: weight(x, y) });
    }
  }
  for (let i = 0; i < n && list.length; i++) {
    const q = weighted(list, (r) => r.w);
    sys.fell(q.x, q.y);
    list.splice(list.indexOf(q), 1);
  }
}

/** Corros de casillas de campo cerca de la ciudad: `spots` corros de radio 1–2. */
function patches(sys, spots, kind, from, to) {
  const g = sys.grid;
  const roots = rootsIn(g);
  if (!roots.length) return;
  let left = spots;
  for (let k = 0; k < spots * 60 && left > 0; k++) {
    const r = roots[Math.floor(Math.random() * roots.length)];
    const [cx, cy] = [Math.round(r.x + rnd(-7, 7)), Math.round(r.y + rnd(-7, 7))];
    const t = g.getTile(cx, cy);
    if (!t || t.building || t.terrain !== 'grass' || !inside(g, cx, cy) || isTree(t.deco)) continue;
    if (kind === 'pond') { // una charca entera, donde quepa
      let free = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = g.getTile(cx + dx, cy + dy); if (!q || q.building || q.terrain !== 'grass' || isTree(q.deco)) free = false; }
      if (!free || Object.keys(sys.marks).some((q) => { const [x, y] = q.split(',').map(Number); return Math.hypot(x - cx, y - cy) < 4; })) continue;
      left--;
      sys.mark(cx, cy, kind, sys.sim.day + Math.round(rnd(from, to)));
      continue;
    }
    left--;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy) <= 1 || Math.random() < 0.3) sys.mark(cx + dx, cy + dy, kind, sys.sim.day + Math.round(rnd(from, to)));
  }
}

// ---------------------------------------------------------------------------
// Comienzo: programa los golpes. `at` va en días desde el comienzo
// ---------------------------------------------------------------------------

const spread = (n, from, to, make) => Array.from({ length: n }, (_, i) => ({ at: from + ((i + rnd(0.15, 0.85)) / n) * (to - from), ...make(i) }));

export const START = {
  storm: (sys, e) => spread(Math.round(7 * e.sev) + 2, 0.04, 0.94, () => ({ act: 'bolt' })),
  heatwave: (sys, e) => [{ at: 0.12, act: 'ignite' }, ...(e.sev >= 0.8 ? [{ at: 1.1, act: 'ignite' }] : []), ...(e.sev > 1.1 ? [{ at: 2.1, act: 'ignite' }] : [])],
  hurricane: (sys, e) => {
    const n = Math.max(2, Math.round(Math.min(11, rootsIn(sys.grid).length * 0.12) * e.sev));
    return [
      { at: 0.1, act: 'surge' },
      ...spread(n, 0.15, 0.95, () => ({ act: 'gust' })),
      { at: 1.0, act: 'eye' },
      { at: 1.5, act: 'back' },
      ...spread(Math.ceil(n / 2), 1.55, 2.5, () => ({ act: 'gust' })),
      { at: 2.6, act: 'ebb' },
    ];
  },
  flood: (sys, e) => [{ at: 0.1, act: 'rise' }, { at: e.choice === 'pumps' ? 1 : 2.6, act: 'ebb' }],
  tornado: (sys, e) => e.path.map((_, i) => ({ at: 0.06 + (i / e.path.length) * 0.44, act: 'step', i })),
  blizzard: (sys, e) => [...spread(Math.max(3, Math.round(6 * e.sev)), 0.1, 1.8, () => ({ act: 'freeze' })), { at: 1.85, act: 'pile' }],
  earthquake: () => [{ at: 0.1, act: 'quake' }],
};

/** Dónde está el tornado (con decimales), o null si aún no ha entrado o ya se ha deshecho. */
export function tornadoAt(e, now) {
  if (!e || e.type !== 'tornado' || !e.path || !(e.power > 0)) return null;
  const k = ((now - e.startDay - 0.06) / 0.44) * e.path.length;
  if (k < -0.5 || k >= e.path.length) return null;
  const i = Math.max(0, Math.floor(k));
  const [a, b] = [e.path[i], e.path[Math.min(e.path.length - 1, i + 1)]];
  const f = Math.max(0, Math.min(1, k - i));
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, power: e.power };
}

// ---------------------------------------------------------------------------
// Golpes. Devuelven los avisos para el alcalde (o nada)
// ---------------------------------------------------------------------------

const say = (text) => [{ type: 'weather', text }];

export const ACTS = {
  bolt(sys, e) {
    const g = sys.grid;
    const { threats } = sys.sim;
    // El coloso es de metal: el rayo lo busca y lo carga
    const metal = threats && threats.active.find((t) => t.health > 0 && (t.type === 'colossus' || (t.mix && t.mix.includes('colossus'))));
    if (metal && !e.charged) {
      e.charged = true;
      sys.flash(metal.x, metal.y, 'charge');
      metal.charged = sys.sim.day + 3;
      return say(`⚡ Un rayo ha cargado a ${metal.icon} ${metal.name}: hará más daño durante 3 días.`);
    }
    const list = exposed(sys);
    const total = list.reduce((s, r) => s + r.w, 0);
    const trees = [];
    for (let i = 0; i < 40 && trees.length < 6; i++) {
      const x = g.unlockedMin + Math.floor(Math.random() * g.unlockedSize);
      const y = g.unlockedMin + Math.floor(Math.random() * g.unlockedSize);
      const t = g.getTile(x, y);
      if (t && !t.building && isTree(t.deco)) trees.push([x, y]);
    }
    if (!list.length || (trees.length && Math.random() < 0.35)) {
      const [x, y] = trees[0] || [g.unlockedMin + Math.floor(Math.random() * g.unlockedSize), g.unlockedMin + Math.floor(Math.random() * g.unlockedSize / 2)];
      sys.flash(x + 0.5, y + 0.5, 'tree');
      sys.ignite(x, y);
      return [];
    }
    const r = weighted(list, (q) => q.w / total);
    if (r.rod) { // el pararrayos se lo lleva
      sys.flash(r.rod.gx + 0.5, r.rod.gy + 0.5, 'rod');
      e.saved = (e.saved || 0) + 1;
      return [];
    }
    sys.flash(r.x, r.y, 'hit', r.h);
    sys.hurt(e, r.gx, r.gy, rnd(25, 45), { cause: 'fire' });
    if (Math.random() < 0.55) sys.ignite(r.gx, r.gy);
    const plant = r.def.utilityType === 'power';
    if (e.choice !== 'cut' && !e.dark && (plant || Math.random() < 0.3)) {
      e.dark = true;
      sys.outage = { until: sys.sim.day + 1, cut: plant ? 0.45 : 0.3 };
      return say(`⚡ Un rayo ha caído en ${r.def.name} y ha dejado media ciudad sin luz hasta mañana.`);
    }
    return [];
  },

  ignite(sys, e) {
    const g = sys.grid;
    const wind = sys.sim.weather.wind(sys.sim.day);
    // Prende en el bosque que tiene la ciudad a favor del viento
    let best = null;
    const roots = rootsIn(g);
    for (let k = 0; k < 160; k++) {
      const x = g.unlockedMin + Math.floor(Math.random() * g.unlockedSize);
      const y = g.unlockedMin + Math.floor(Math.random() * g.unlockedSize);
      const t = g.getTile(x, y);
      if (!t || t.building || t.onFire || !isTree(t.deco)) continue;
      let score = 0;
      for (const r of roots) {
        const [dx, dy] = [r.x - x, r.y - y];
        const d = Math.hypot(dx, dy) || 1;
        if (d < 11 && d > 2.5) score += (0.4 + (dx * wind.dx + dy * wind.dy) / d) / d;
      }
      if (!best || score > best.score) best = { x, y, score };
    }
    if (!best) return [];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) { // un foco, no una chispa
      const t = g.getTile(best.x + dx, best.y + dy);
      if (t && !t.building) sys.ignite(best.x + dx, best.y + dy);
    }
    e.fires = (e.fires || 0) + 1;
    return say(`🔥 Arde el bosque y el viento empuja el fuego hacia ${heading(wind)}.`);
  },

  surge(sys, e) {
    const list = surge(sys, e);
    sys.flood(e, list, () => rnd(18, 34) * (e.choice === 'boards' ? 0.5 : 1));
    if (sys.audio && sys.audio.playFlood) sys.audio.playFlood();
    return say(list.length ? '🌀 El huracán ha llegado: el mar entra por la costa sin muro.' : '🌀 El huracán ha llegado: el Muro Marino aguanta la marejada.');
  },

  gust(sys, e) {
    const g = sys.grid;
    const shield = walls(g);
    const list = rootsIn(g).filter((r) => !e.struck[`${r.gx},${r.gy}`]);
    if (!list.length) return [];
    const near = (r) => Math.max(1, g.coastDistance(Math.min(g.size - 1, Math.round(r.x)), Math.min(g.size - 1, Math.round(r.y))));
    const r = weighted(list, (q) => (near(q) <= 6 ? 3 : 1) * (0.5 + q.h / 40));
    const safe = near(r) <= 6 && behindWall(shield, r.x) ? 0.45 : 1;
    sys.hurt(e, r.gx, r.gy, rnd(28, 48) * safe * (e.choice === 'boards' ? 0.5 : 1), {});
    if (Math.random() < 0.3) { // una rama o un cartel se lleva un trozo de la calle de delante
      const near = g.rootsOf('road').filter((q) => Math.hypot(q.gx - r.x, q.gy - r.y) < r.size + 3);
      if (near.length) { const q = near[Math.floor(Math.random() * near.length)]; sys.sim.repairs.breakRoad(q.gx, q.gy, rnd(45, 80), e); }
    }
    topple(sys, 3, (x, y) => (g.coastDistance(x, y) <= 9 ? 6 : 1));
    return [];
  },

  eye: () => say('🌀 Calma: es el ojo del huracán. A mediodía vuelve el viento, desde el otro lado.'),
  back: () => say('🌀 El ojo ha pasado: vuelve el viento.'),

  rise(sys, e) {
    const k = (e.choice === 'pumps' ? 0.5 : e.choice === 'close' ? 0.67 : 1);
    const list = lowlands(sys, e);
    sys.flood(e, list, () => rnd(22, 40) * k);
    patches(sys, Math.round(8 * e.sev), 'pond', 8, 14); // en el campo quedan charcas que se secan solas
    if (sys.audio && sys.audio.playFlood) sys.audio.playFlood();
    return say(list.length ? '🌊 El agua cubre los barrios con más asfalto: sus calles quedan cortadas.' : '🌧️ Llueve a mares, pero los parques absorben el agua.');
  },

  ebb(sys) {
    sys.drain();
    return say('🌤️ El agua se ha retirado.');
  },

  step(sys, e, { i }) {
    if (!(e.power > 0)) return [];
    const g = sys.grid;
    const [px, py] = e.path[i];
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const events = [];
    if (i === 0) {
      events.push(...say('🌪️ El tornado ha tocado tierra.'));
      if (sys.audio && sys.audio.playSiren) sys.audio.playSiren();
    }
    let brake = 0;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = g.getTile(cx + dx, cy + dy);
        if (!t) continue;
        const d = Math.hypot(dx, cy + dy + 0.5 - py);
        const id = rootId(g, t);
        if (dx === 0 && d <= 2.2 && (isTree(t.deco) || PARKS.has(id))) brake += 0.035;
        if (d <= 1.7 && isTree(t.deco) && Math.random() < 0.6) sys.fell(cx + dx, cy + dy);
        if (id === 'road' && dx === 0 && d <= 1.2 && Math.random() < 0.2) sys.sim.repairs.breakRoad(cx + dx, cy + dy, rnd(55, 90), e);
        if (!id || id === 'road') continue;
        if (d <= 1.6) sys.hurt(e, cx + dx, cy + dy, rnd(55, 85) * e.power, { collapse: true });
        else if (d <= 2.4) sys.hurt(e, cx + dx, cy + dy, rnd(12, 26) * e.power, {});
      }
    }
    e.power -= brake;
    if (e.power < 0.3 * e.sev) {
      e.power = 0;
      events.push(...say('🌲 Los árboles han frenado el tornado: se ha deshecho.'));
    } else if (i === e.path.length - 1) events.push(...say('🌪️ El tornado se ha alejado de la ciudad.'));
    return events;
  },

  freeze(sys, e) {
    topple(sys, 2, () => 1);
    const list = lonely(sys).filter((r) => !e.struck[`${r.gx},${r.gy}`]);
    if (!list.length) return [];
    const r = weighted(list, (q) => q.open);
    sys.hurt(e, r.gx, r.gy, rnd(16, 32), {});
    return [];
  },

  /** La nieve queda amontonada en el campo unos días. */
  pile(sys, e) {
    patches(sys, Math.round(9 * e.sev), 'snow', 4, 7);
    return [];
  },

  quake(sys, e) {
    const g = sys.grid;
    const k = (sys.tech('seismic_sensors') ? 0.6 : 1) * (e.choice === 'check' ? 0.6 : 1);
    for (const r of rootsIn(g)) {
      const radar = covered(g, 'service_seismic_radar', r.gx, r.gy);
      if (Math.random() < (radar ? 0.1 : 0.2)) sys.hurt(e, r.gx, r.gy, rnd(15, 50) * k * (radar ? 0.5 : 1), {});
    }
    for (const { gx, gy } of g.rootsOf('road')) if (Math.random() < 0.04 * k * e.sev) sys.sim.repairs.breakRoad(gx, gy, rnd(55, 90), e);
    sys.shake(18 * e.sev);
    if (sys.audio && sys.audio.playEarthquake) sys.audio.playEarthquake();
    return say('🌋 ¡Terremoto! Revisa los edificios dañados.');
  },
};

/** Hacia dónde sopla, tal como se ve en pantalla (el norte del mapa es arriba). */
export function heading({ dx, dy }) {
  const a = Math.atan2(dx + dy, dx - dy); // en pantalla: x a la derecha, y hacia abajo
  return ['el este', 'el sureste', 'el sur', 'el suroeste', 'el oeste', 'el noroeste', 'el norte', 'el noreste'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
