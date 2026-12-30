/**
 * PLANO DE ACCESOS Y APARCAMIENTOS
 *
 * Una sola verdad para tres sitios: el dibujo de cada edificio (qué plazas hay, por dónde se entra y qué no
 * puede estorbar en el paso), la calle (dónde se rebaja el bordillo) y el tráfico (por dónde entra cada coche).
 *
 * Medidas en casillas de parcela (f, l): f avanza hacia la calle y l a lo largo de la fachada. Una plaza dice
 * dónde queda el coche y por qué puntos pasa desde la puerta (`via`); sin ellos se entra recto. `gates` son las
 * entradas de servicio (camiones, ambulancias, bomberos): se rebaja el bordillo, pero no aparca nadie.
 *
 * `access` dice por dónde llega la calle: 'f' de frente; 'a' o 'b' por el costado (l = 0 o l = w), recorriendo
 * la acera delantera como carril de entrada; 'n' sin calle al lado: no hay coches. Sin decir nada (galería y
 * portada) se dibuja de frente y con los coches puestos.
 */

const HALF = 0.24; // media anchura de una entrada de coches
export const SLOT = 0.375; // ancho de una plaza del supermercado
const CAR = 0.17; // media anchura que barre un coche al pasar
export const STRIP = 0.18; // centro del carril de entrada lateral, desde el borde de la calle

const row = (f, l0, step, n, end) => Array.from({ length: n }, (_, i) => ({ f, l: l0 + i * step })).filter((b) => b.l < end);
/** Plazas a las que se llega por un pasillo paralelo a la calle, en f = aisle, entrando por l = gate. */
const byAisle = (bays, aisle, gate) => bays.map((b) => ({ ...b, via: Math.abs(b.l - gate) < 0.03 ? [] : [[aisle, gate], [aisle, b.l]], gate }));

/** Plazas del supermercado: las usa también su dibujo. `r` es la fila (0 junto a la tienda). */
export function superSlots(level, lot, front) {
  const L1 = [2.5, 2.8, 2.9][level - 1];
  const door = ((L1 - 0.1) * 16 * 0.42) / 16;
  const doorL = front === 'u' ? L1 - door : 0.1 + door;
  const l0 = lot === 3 ? 1.0 : 0.08;
  const slots = [];
  (level >= 2 ? [[1.9, 2.5], [3.05, 3.65]] : [[1.9, 2.5]]).forEach(([a, b], r) => {
    for (let l = l0 + 0.07; l + SLOT <= 3.9; l += SLOT) {
      if (r === 0 && Math.abs(l + SLOT / 2 - doorL) < 0.3) continue; // paso de peatones frente a la puerta
      if (r === 1 && l < 2.5 && l + SLOT > 1.7) continue; // la entrada de coches
      slots.push({ f: (a + b) / 2, l: l + SLOT / 2, r });
    }
  });
  return slots;
}

/** @returns {{bays: Array<{f,l,via?,gate?,sink?}>, gates?: Array<[number, number]>, from?: number}|null} */
const PLANS = {
  residential_low: ({ lot, garage }) => (garage ? { bays: [{ f: 1.7, l: 1.65 }] } : lot === 1 ? { bays: [{ f: 1.05, l: 1.71 }] } : null),
  residential_tiny: ({ lot }) => (lot === 1 ? { bays: [{ f: 0.6, l: 0.8 }] } : null),
  residential_high: ({ lot }) => (lot === 1 ? { bays: row(3.3, 3.14, 0.38, 2, 4) } : null),
  residential_social: ({ parkingYard }) => (parkingYard ? { bays: byAisle(row(2, 1.64, 0.38, 5, 3.6), 2.9, 1.72), from: 3.6 } : null),
  commercial_store: ({ lot }) => (lot === 0 ? { bays: [{ f: 1.175, l: 1.73 }] } : lot === 1 ? { bays: [{ f: 0.65, l: 1.73 }] } : lot === 2 ? { bays: [], gates: [[1.73, HALF]] } : null),
  commercial_super: ({ level, lot, front }) => ({ bays: byAisle(superSlots(level, lot, front), 2.775, 2.1), gates: [[2.1, 0.4]] }),
  commercial_market: ({ lot, level }) => (lot === 2 && level >= 2 ? { bays: [], gates: [[2.55, HALF]] } : null),
  // la torre aparca bajo tierra: por la rampa se baja y se desaparece
  commercial_tower: () => ({ bays: [0, 1, 2, 3].map(() => ({ f: 2.1, l: 3.35, sink: 1 })) }),
  commercial_maintenance: ({ lot }) => ({ bays: lot === 1 ? row(2.35, 0.45, 0.4, 2, 3) : [], gates: [[2.35, 0.38]] }),
  commercial_distribution: ({ lot, level, variant }) => {
    const l0 = (level >= 2 ? 3.6 : 3.2) + 0.31;
    const staff = byAisle(row(3.28, l0, 0.32, 4, 4.25), 3.86, 4.15);
    const extra = lot === 2 && variant !== 1 ? byAisle(row(4.24, 2.75, 0.32, 3, 3.5), 3.8, 4.15) : [];
    return { bays: [...staff, ...extra], gates: [[1.6, 0.55], [4.3, 0.42]] };
  },
  industrial_mass: ({ lot }) => ({ bays: byAisle(row(3.55, 0.46, 0.32, 6, lot === 2 ? 1.9 : 1.45), 4.0, 2.1), gates: [[2.35, 0.48]] }),
  industrial_tech: ({ lot }) => ({ bays: row(3.27, (lot === 3 ? 2 : 2.75) + 0.21, 0.32, 6, 3.8) }),
  industrial_agro: () => ({ bays: [], gates: [[2.6, 0.48]] }),
  supply_quarry: () => ({ bays: [], gates: [[2.3, 0.36]] }),
  supply_components: ({ lot, level, variant }) => ({
    bays: lot === 1 ? row(2.35, 0.41, 0.42, 2, 3) : [],
    gates: level >= 2 && variant === 0 ? [[1.6, HALF], [2.35, HALF]] : [[2.35, HALF]],
  }),
  service_police: ({ lot }) => ({ bays: lot === 1 ? row(2.36, 0.31, 0.38, 2, 3) : [], gates: [[2.4, 0.42]] }),
  service_fire: ({ lot, level }) => ({ bays: lot === 1 ? [{ f: 2.25, l: 2.65 }] : [], gates: [level >= 2 ? [1.12, 0.8] : [0.94, 0.56]] }),
  service_hospital: ({ lot }) => ({
    bays: [...byAisle([3.59, 3.97, 4.35].map((f) => ({ f, l: 4.76 })), 0, 4.2).map((b) => ({ ...b, via: [[b.f, 4.2]] })), ...(lot === 1 ? row(3.65, 2.04, 0.38, 4, 3.3) : [])],
    gates: [[1.35, 0.34], [4.1, 0.42]],
  }),
  service_research: ({ lot }) => ({ bays: row(3.05, (lot === 1 ? 2.25 : 2.85) + 0.19, 0.38, 4, 3.7) }),
  service_university: ({ lot }) => (lot === 1 ? { bays: row(4.98, 0.39, 0.38, 3, 6), from: 5.6 } : null),
  transit_bus_terminal: ({ lot }) => ({ bays: lot === 3 ? row(2.36, 0.31, 0.38, 4, 1.7) : [], gates: [[2.72, 0.32]] }),
};
export const hasPlan = (id) => id in PLANS;

const cache = new Map();
/**
 * Plano de un edificio. `o`: { id, w, variant, lot, level, front, garage, parkingYard }.
 * Devuelve { w, bays: [{f, l, gate, path}], gates: [[l0, l1]] } o null si no tiene entrada de vehículos.
 */
export function parkingPlan(o) {
  if (!PLANS[o.id]) return null;
  const key = [o.id, o.w, o.variant || 0, o.lot || 0, o.level || 1, o.front, o.garage ? 1 : 0, o.parkingYard ? 1 : 0].join('|');
  if (cache.has(key)) return cache.get(key);
  const raw = PLANS[o.id]({ ...o, lot: (o.lot || 0) % 4, level: Math.min(o.level || 1, 3), variant: o.variant || 0 });
  let plan = null;
  if (raw) {
    const bays = raw.bays.map((b, i) => {
      const gate = b.gate !== undefined ? b.gate : b.l;
      return { i, f: b.f, l: b.l, gate, sink: !!b.sink, path: [[o.w, gate], ...(b.via || []), [b.f, b.l]] };
    });
    // las entradas que se tocan son una sola
    const spans = [...bays.map((b) => [b.gate - HALF, b.gate + HALF]), ...(raw.gates || []).map(([c, h]) => [c - h, c + h])].sort((a, b) => a[0] - b[0]);
    const gates = [];
    for (const [a, b] of spans) {
      const last = gates[gates.length - 1];
      if (last && a <= last[1] + 0.06) last[1] = Math.max(last[1], b); else gates.push([Math.max(0.04, a), b]);
    }
    for (const g of gates) g[1] = Math.min(o.w - 0.04, g[1]);
    plan = { w: o.w, bays, gates, from: raw.from || o.w - 0.36 };
  }
  cache.set(key, plan);
  return plan;
}

/** Recorrido completo de un coche hasta su plaza, desde el borde de la parcela por el que entra. */
export function wayIn(plan, bay, side) {
  if (side !== 'a' && side !== 'b') return bay.path;
  const f = plan.w - STRIP;
  return [[f, side === 'a' ? 0 : plan.w], [f, bay.gate], ...bay.path.slice(1)];
}

const toSegment = (f, l, [fa, la], [fb, lb]) => {
  const [df, dl] = [fb - fa, lb - la];
  const t = Math.max(0, Math.min(1, ((f - fa) * df + (l - la) * dl) / (df * df + dl * dl || 1)));
  return Math.hypot(f - fa - df * t, l - la - dl * t);
};

/** El acceso del edificio que se está dibujando (lo abre renderPixelJob y lo consultan los juegos de herramientas). */
export const drive = { plan: null, mode: '', gates: [], lanes: [], hidden: false };

/** Deja listo el acceso de un edificio; devuelve la función que restaura el anterior. */
export function openDrive(plan, access) {
  const before = { ...drive };
  const side = access ? access[0] : '';
  const shut = access && side === 'f' ? +access.slice(2) || 0 : 0; // entradas que no dan a la calle, en bits
  const gates = plan ? plan.gates.filter((g, i) => !(shut & (1 << i))) : [];
  Object.assign(drive, { plan, mode: side || 'f', hidden: !!access, lanes: [], gates });
  if (plan && side !== 'n') {
    for (const b of plan.bays) if (gates.some(([a, z]) => b.gate > a && b.gate < z)) drive.lanes.push(wayIn(plan, b, side));
    for (const [a, b] of gates) for (let l = a + 0.12; l < b; l += 0.24) drive.lanes.push([[plan.w, l], [plan.from, l]]);
  }
  return () => Object.assign(drive, before);
}

/** ¿Estorbaría un objeto de radio r puesto en (f, l) el paso de los coches? */
export const inTheWay = (f, l, r = 0.06) => drive.lanes.some((lane) => lane.some((p, i) => i > 0 && toSegment(f, l, lane[i - 1], p) < CAR + r));

/** ¿Es una plaza que ocupan coches de verdad (o que nadie puede alcanzar)? Entonces no se dibuja el coche. */
export const noCar = (f, l) => drive.hidden && !!drive.plan && (drive.mode === 'n' || drive.plan.bays.some((b) => Math.abs(b.f - f) < 0.12 && Math.abs(b.l - l) < 0.12));

/** Asfalto de las entradas sobre la acera de la parcela. `fl` es el suelo del edificio; `asphalt(f, l, x, y)`, su color. */
export function paintDrive(fl, asphalt) {
  const { plan, mode } = drive;
  if (!plan || mode === 'n') return;
  if (mode === 'f') for (const [a, b] of drive.gates) fl(plan.from, plan.w, a, b, asphalt);
  else {
    const reach = plan.bays.length ? plan.bays.map((b) => b.gate) : plan.gates.map(([a, b]) => (a + b) / 2);
    const [a, b] = mode === 'a' ? [0, Math.max(...reach) + HALF] : [Math.min(...reach) - HALF, plan.w];
    fl(plan.w - 0.36, plan.w, a, b, asphalt);
    if (plan.from < plan.w - 0.36) for (const g of plan.gates) fl(plan.from, plan.w - 0.36, g[0], g[1], asphalt);
  }
}

/** Un seto o una valla partidos por las entradas: tramos [a, b] que quedan, a lo largo de l (o de f). */
export function clearRuns(f0, f1, l0, l1, r = 0.02) {
  const alongL = l1 - l0 >= f1 - f0;
  const [a, b] = alongL ? [l0, l1] : [f0, f1];
  const mid = alongL ? (f0 + f1) / 2 : (l0 + l1) / 2;
  if (!drive.lanes.length) return [[f0, f1, l0, l1]];
  const n = Math.max(1, Math.ceil((b - a) / 0.05));
  const runs = [];
  let from = null;
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n;
    const free = !(alongL ? inTheWay(mid, t, r) : inTheWay(t, mid, r));
    if (free && from === null) from = t;
    if ((!free || i === n) && from !== null) {
      const to = free ? t : t - (b - a) / n;
      if (to - from > 0.08 || (from === a && to === b)) runs.push(alongL ? [f0, f1, from, to] : [from, to, l0, l1]);
      from = null;
    }
  }
  return runs;
}
