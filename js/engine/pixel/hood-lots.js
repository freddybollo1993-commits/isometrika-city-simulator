/**
 * SOLARES DE LOS BARRIOS: lo que aparece en las casillas libres junto a las casas
 * En un barrio que decae, muros pintados, coches desguazados y trastos; en uno cuidado, juegos, mesas y flores; en uno
 * comercial, terrazas; y en uno que remonta, un mural a medio pintar. Son solo decorado: se construye encima sin más.
 * Qué pieza toca en cada casilla lo decide hood-plan.js.
 */

import { PixelCanvas, hex, mix } from './pixel-canvas.js';
import { noise } from './hood-kit.js';
import { nightGlow, addLamp } from './night-glow.js';
import { shrink } from './wreck-art.js';
import { wither } from './hood-art.js';
import * as P from './hood-props.js';

const { flats } = P;
const SNOW = hex('#eef4fb');
const [W, H, OX, OY] = [64, 78, 32, 50];

/** Cada solar: c.put(pieza, u, v, opciones) coloca por orden de profundidad; c.ground pinta el suelo. */
const LOTS = {
  // ---- barrio que decae ----
  brush: (c, v) => { c.dirt(v); c.weeds(4, v); flats.litter(c.ground, 0.1, 0.5, v + 2, 0.8, 0.4); },
  tagwall: (c, v) => { c.dirt(v); c.put(P.wall(c.S, v % 2 ? 'tags2' : 'tags'), 0, 0.3); c.weeds(3, v, 0.55); },
  plain: (c, v) => { c.dirt(v); c.put(P.wall(c.S, 'clean', { tin: true, base: '#8b97a0' }), 0, 0.3); c.weeds(2, v, 0.6); },
  graffiti: (c, v) => { c.dirt(v); flats.litter(c.ground, 0, 0.6, v + 2, 1, 0.35); c.put(P.wall(c.S, ['krak', 'zas', 'ola'][v % 3]), 0, 0.3); c.weeds(2, v, 0.6); if (v === 1) c.put(P.bags(c.S, true), 0.75, 0.62); },
  ruin: (c, v) => { c.dirt(v); c.put(P.wall(c.S, v % 2 ? 'krak2' : 'zas2', { broke: 3 }), 0, 0.3); c.weeds(5, v, 0.5); },
  car: (c, v) => { c.dirt(v); flats.stain(c.ground, 0.1, 0.2, v); c.put(P.wreckCar(c.S), 0.5, 0.5); c.weeds(3, v, 0.72); },
  sofa: (c, v) => { c.dirt(v); flats.litter(c.ground, 0, 0.55, v + 3, 1, 0.4); c.put(P.sofa(c.S), 0.42, 0.4, { shade: 6 }); c.put(P.tires(c.S), 0.68, 0.8, { flip: v % 2 === 1, shade: 4 }); c.weeds(2, v, 0.2); },
  dump: (c, v) => { c.dirt(v); flats.litter(c.ground, 0, 0.4, v + 5, 1, 0.55); c.put(P.bags(c.S), 0.4, 0.45, { shade: 5 }); c.put(P.bags(c.S, true), 0.72, 0.5, { shade: 3 }); c.put(P.spilled(c.S), 0.4, 0.82, { shade: 5 }); c.weeds(2, v, 0.15); },
  fire: (c, v) => {
    c.dirt(v);
    flats.stain(c.ground, 0.1, 0.15, v);
    c.put(P.barrel(c.S), 0.5, 0.45);
    c.put(P.flames(c.S), 0.5, 0.45, { z: 4.6, bias: 0.05 });
    c.light(0.5, 0.45, 7);
    c.emitters.push({ x: 0, y: -4 });
    c.put(P.tires(c.S), 0.75, 0.85, { shade: 4 });
    c.weeds(2, v, 0.1);
  },
  dead: (c, v) => { c.dirt(v); c.put(P.deadTree(c.S, v % 2 ? 5 : 2), 0.5, 0.5); c.weeds(5, v, 0.2); },
  // ---- barrio que remonta ----
  mural0: (c) => { c.put(P.wall(c.S, 'mural0', { base: '#e9e0cc' }), 0, 0.3); c.weeds(1, 1, 0.75, false); },
  mural1: (c) => { c.put(P.wall(c.S, 'mural1', { base: '#e9e0cc' }), 0, 0.3); },
  mural2: (c) => { c.put(P.wall(c.S, 'mural2', { base: '#e9e0cc' }), 0, 0.3); c.weeds(1, 2, 0.75, false); },
  mural3: (c) => { c.put(P.wall(c.S, 'clean', { base: '#dcd3bf' }), 0, 0.3); c.put(P.ladder(c.S), 0.72, 0.48); c.put(P.buckets(c.S), 0.35, 0.62, { shade: 3 }); },
  // ---- barrio cuidado ----
  slide: (c) => { flats.sand(c.ground); c.put(P.slide(c.S), 0.42, 0.4, { shade: 5 }); c.fences(); },
  swing: (c) => { flats.sand(c.ground); c.put(P.swing(c.S), 0.5, 0.5, { shade: 6 }); c.fences(); },
  picnic: (c, v) => { P.footShade(c.ground, OX + 0.5, OY + 9, 6); c.put(P.picnic(c.S), 0.24, 0.3); c.weeds(1, v, 0.88, false); },
  flowers: (c, v) => { c.weeds(5, v, 0.1, false); c.put(P.bed(c.S, v), -0.1, 0.9); },
  stand: (c) => { flats.pave(c.ground); c.put(P.stand(c.S), 0.5, 0.45, { shade: 6 }); },
  terrace: (c, v) => { flats.pave(c.ground); c.put(P.parasol(c.S, ['red', 'blue', 'yellow', 'green'][v % 4]), 0.5, 0.5, { shade: 6 }); if (c.night) c.light(0.5, 0.5, 8); },
};
export const LOT_KINDS = Object.keys(LOTS);

/**
 * Dibuja un solar de una casilla.
 * @param {{piece:string, v:number, S:number, night:boolean, season:object}} o
 */
export function renderHoodLot(o) {
  const S = o.S || 1;
  if (S < 2) {
    const near = renderHoodLot({ ...o, S: 2 });
    return { ...shrink(near, S), emitters: near.emitters, glow: near.glow };
  }
  const body = new PixelCanvas(W, H, OX, OY, S);
  const ground = new PixelCanvas(W, H, OX, OY, S);
  const items = [];
  const snow = (o.season && o.season.snow) || 0;
  const c = {
    S, body, ground, night: !!o.night, emitters: [],
    put: (e, u, v, { z = 0, bias = 0, flip = false, shade = 0 } = {}) => {
      const [x, y] = [OX + (u - v) * 16, OY + (u + v) * 8];
      if (shade && !o.night) P.footShade(ground, x, y, shade);
      items.push({ k: u + v + bias, draw: () => P.stampProp(body, e, x, y - z, { flip }) });
    },
    dirt: (v) => flats.dirt(ground, v + 2),
    weeds: (n, v, from = 0.1, dry = true) => {
      for (let i = 0; i < n; i++) c.put(P.weeds(S, (v * 3 + i) % 8, dry), ((i * 0.37 + v * 0.21) % 0.9) + 0.05, from + ((i * 0.53 + v * 0.11) % 1) * (0.95 - from), { shade: 2.6 });
    },
    fences: () => { c.put(P.fence(S, 'u'), 0, 0, { bias: -1 }); c.put(P.fence(S, 'v'), 0, 0, { bias: -1 }); },
    light: (u, v, z) => { if (o.night) addLamp(body, OX + (u - v) * 16, OY + (u + v) * 8 - z, z); },
  };
  LOTS[o.piece](c, o.v || 0);
  items.sort((a, b) => a.k - b.k).forEach((i) => i.draw());
  for (const pc of [ground, body]) {
    const d = pc.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const n = i / 4;
      const [x, y] = [(n % pc.pw) / S, Math.floor(n / pc.pw) / S];
      // nieve: cubre el suelo y se posa en lo de encima
      const lies = pc === ground ? noise(x / 5, y / 2.5, 9) < snow * 1.25 : snow > 0.3 && y > 0 && !d[i - pc.pw * 4 * Math.max(1, S >> 1) + 3];
      if (lies) { const q = mix([d[i], d[i + 1], d[i + 2]], SNOW, pc === ground ? 1 : 0.8); d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; }
    }
  }
  const comp = new PixelCanvas(W, H, OX, OY, S);
  comp.draw(ground);
  comp.draw(body);
  return { ground, body, comp, ox: OX, oy: OY, W, H, S, emitters: c.emitters, wallH: 12, glow: o.night ? nightGlow([body, ground]) : null };
}

// ---------------------------------------------------------------------------
// Calles
// ---------------------------------------------------------------------------

/** Cuánto se seca el verde de la calle en cada grado, y cuánto se ensucia su suelo. */
const DRY = { 1: 0.3, 2: 0.6, m: 0.85, a: 1 };

/** Desgaste del firme que se ve en una calle de ese barrio, como poco. */
export const streetWear = (hood, wear) => Math.max(wear || 0, hood === 'a' || hood === 'm' ? 75 : hood === '2' ? 50 : 0);

/**
 * Aceras de un tramo según su barrio: basura, parada, parterres y guirnaldas.
 * @param {object} c parcela (lot-mesh.js)
 * @param {object[]} sides lados sin calle: { name, back }
 * @param {(u:number, v:number, r:number) => boolean} clearAt libre de entradas de coches y de puentes
 */
export function dressStreet(c, { hood, lot, S, sides, straight, clearAt, night, snow }) {
  const at = (s, t, k) => (s.name === 'N' ? [t, k] : s.name === 'W' ? [k, t] : s.name === 'S' ? [t, 2 - k] : [2 - k, t]);
  const alongU = (s) => s.name === 'N' || s.name === 'S';
  const put = (e, s, t, k, { r = 0.1, z = 0, flip = false, lights = false, extra, shade = 0 } = {}) => {
    const [u, v] = at(s, t, k);
    if (r && !clearAt(u, v, r)) return false;
    if (shade && !night) P.footShade(c.ground, c.ground.ox + (u - v) * 16, c.ground.oy + (u + v) * 8, shade);
    c.sprite(u, v, (x, y) => P.stampProp(c.body, e, x, y - z, { flip, lights }), extra);
    return true;
  };
  const litter = (s, t, seed) => {
    const [u, v] = at(s, t, s.back ? 0.05 : 0.35);
    if (snow > 0.5 || !clearAt(u, v, 0)) return;
    if (alongU(s)) flats.litter(c.ground, u, v, seed, 0.9, 0.3); else flats.litter(c.ground, u, v, seed, 0.3, 0.9);
  };
  const stop = (s, state) => {
    for (const t of [0.35, 0.7, 0.12]) {
      if (![0, 0.25, 0.5, 0.75, 1].every((q) => clearAt(...at(s, t + q, 0.1), 0.05))) continue;
      put(P.busStop(S, alongU(s) ? 'u' : 'v', state), s, t, 0.03, { r: 0, extra: 0.3 });
      return true;
    }
    return false;
  };
  const string = (s, kind) => {
    const k = 0.08;
    for (const t of [0.2, 1.8]) put(P.pole(S, 14), s, t, k, { r: 0 });
    put(P.garland(S, kind, night), s, 0.2, k, { r: 0, z: 13.5, flip: !alongU(s), lights: true, extra: 1.6 });
  };
  sides.forEach((s, i) => {
    const n = (lot + i * 2) % 4;
    const back = s.back && straight;
    if (hood === 'p' || hood === 'q' || hood === 'k') {
      if (back && lot === 1 && hood !== 'q') stop(s, 'new');
      if (straight && !s.back && n % 2 === 0 && hood !== 'k') put(P.bed(S, lot + 1), s, 0.5, 0.16, { r: 0.3, flip: !alongU(s) });
      if (hood === 'k' && straight) string(s, s.back ? 'flags' : 'bulbs');
      else if (back && lot % 2 === 0) string(s, 'flags');
      return;
    }
    const old = back && lot === 1 && hood !== '1' && stop(s, hood === '2' ? 'old' : 'broken');
    if (hood === '1') { if (n === 2) litter(s, 0.5, lot); return; }
    if (n !== 2 || hood === 'm') litter(s, n * 0.3 + 0.1, lot * 3 + i);
    if (!old && hood !== 'a') {
      if (n === 0) put(P.bags(S), s, 0.8, 0.13, { shade: 5 });
      if (n === 2) put(P.spilled(S), s, 1.25, 0.14, { flip: !alongU(s), shade: 5 });
      if (n === 3 || hood === 'm') put(P.bags(S, true), s, 1.6, 0.12, { shade: 3 });
    }
    const tufts = hood === 'a' ? 6 : hood === 'm' ? 3 : 1;
    for (let q = 0; q < tufts; q++) put(P.weeds(S, (lot + q + i * 2) % 8, true), s, 0.15 + ((q * 0.61 + n * 0.23) % 1.7), q % 2 ? 0.05 : 0.36, { r: 0.04, shade: 2.6 });
  });
}

/** Farola rota en el sitio de una sana. */
export const snapLamp = (c, u, v) => c.sprite(u, v, (x, y) => P.stampProp(c.body, P.brokenLamp(c.S), x, y));
/** Árbol seco en su alcorque. */
export const killTree = (c, u, v, lot) => c.sprite(u, v, (x, y) => P.stampProp(c.body, P.deadTree(c.S, lot % 2 ? 5 : 2, 34), x, y));

/** Último paso de una calle: verde seco y suelo sucio. */
export function soilStreet(out, hood, lot) {
  const dry = DRY[hood] || 0;
  if (!dry) return out;
  const { body, ground, comp } = out;
  for (const { data, pw, S } of [body, ground]) {
    for (let o = 0; o < data.length; o += 4) {
      if (!data[o + 3]) continue;
      wither(data, o, dry);
      if (data !== ground.data) continue;
      const n = o / 4;
      const t = Math.min(0.45, (Math.floor((noise((n % pw) / S / 7.5 + lot * 3, Math.floor(n / pw) / S / 3.75, 7) - 0.38) * 12) / 12) * dry * 0.9);
      if (t > 0) { data[o] += (78 - data[o]) * t; data[o + 1] += (72 - data[o + 1]) * t; data[o + 2] += (66 - data[o + 2]) * t; }
    }
  }
  comp.data.fill(0);
  comp.draw(ground);
  comp.draw(body);
  return out;
}
