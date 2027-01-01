/**
 * OBRAS EN PIXEL ART
 *
 * Cualquier edificio en obras se dibuja a partir de su propio arte terminado (renderInner), en ocho
 * etapas que siguen el avance de la obra:
 *   0 excavación con la retroexcavadora y el camión · 1 cimentación (zapatas, ferralla y hormigonera) ·
 *   2–4 la estructura sube planta a planta, con puntales, encofrado y ladrillo · 5–6 la fachada real
 *   aparece de abajo arriba detrás del andamio · 7 remates: parcela terminada, medio andamio y contenedor.
 * La estructura se levanta donde irá el edificio (SITE_BOX) y depende de la familia: hormigón (pilares y
 * forjados, con grúa torre si es alto o grande), acero (pórticos de nave), madera (entramado de las
 * casas) o plano (parques, plazas, huertos y placas: el terreno se termina de atrás hacia delante).
 *
 * En el resto de la parcela: valla con carteles, casetas, acopios, máquinas y operarios; focos de noche,
 * lonas y nieve en invierno; sin operarios ni focos y con la puerta cerrada si la obra está parada.
 * Las piezas están en site-kit.js.
 */

import { PixelCanvas, hex, hash01, atDepth, stage as scene } from './pixel-canvas.js';
import { createLotKit, SNOW } from './lot-kit.js';
import { createSolidKit } from './solid-kit.js';
import { createSitePieces, FLOOR_H } from './site-kit.js';
import { smooth } from './ground-hd.js';
import { stampCar } from './car-model.js';

export const SITE_STAGES = 8;
export const siteStageOf = (progress) => Math.max(0, Math.min(SITE_STAGES - 1, Math.floor((progress || 0) * SITE_STAGES)));

/** Cómo se levanta cada edificio (el resto, con hormigón). */
export const SITE_FAMILY = {
  residential_tiny: 'timber', residential_low: 'timber', 
  industrial_mass: 'steel', industrial_agro: 'steel', commercial_distribution: 'steel', supply_components: 'steel',
  commercial_maintenance: 'steel', commercial_super: 'steel', commercial_market: 'steel', utility_power_plant: 'steel',
  utility_water_plant: 'steel', transit_bus_terminal: 'steel',
  commercial_stall: 'flat', deco_plaza: 'flat', deco_park: 'flat', deco_botanical: 'flat', deco_lamp: 'flat', recreation_zone: 'flat',
  farm_organic: 'flat', utility_power_solar: 'flat', utility_lightning_rod: 'flat', utility_battery: 'flat', supply_quarry: 'flat', service_barrier: 'flat',
};

/** Dónde queda el edificio principal dentro de su parcela [u0, u1, v0, v1], medido en su arte terminado. */
export const SITE_BOX = {
  residential_tiny: [0.13, 0.78, 0.13, 0.78], residential_low: [0.33, 1.4, 0.33, 1.4],
  residential_high: [0.5, 2.18, 0.6, 2.46], residential_social: [0.35, 3.1, 0.35, 3.74], commercial_store: [0.28, 1.28, 0.28, 1.44],
  commercial_gastronomy: [0.24, 1.3, 0.26, 1.84], commercial_super: [0.12, 1.6, 0.12, 2.5], commercial_tower: [0.42, 2.3, 0.52, 2.6],
  commercial_maintenance: [0.3, 1.6, 0.25, 1.7], commercial_distribution: [0.3, 2.55, 0.3, 3.3], industrial_mass: [0.45, 2.86, 0.34, 3.3],
  industrial_tech: [0.5, 1.94, 0.5, 2.2], industrial_agro: [0.45, 2.1, 0.4, 2.0], supply_components: [0.32, 1.82, 0.3, 1.9],
  service_police: [0.35, 1.6, 0.3, 1.8], service_fire: [0.3, 1.62, 0.25, 2.3], service_hospital: [0.4, 2.62, 0.4, 3.46],
  service_school: [0.3, 1.38, 0.25, 1.75], service_university: [0.5, 1.84, 1.3, 4.7], service_research: [0.45, 1.8, 0.45, 2.3],
  service_cityhall: [0.6, 2.1, 0.8, 4.2], utility_power_plant: [0.5, 2.3, 0.4, 2.36], transit_bus_terminal: [0.5, 1.8, 0.5, 2.5],
  commercial_market: [0.24, 1.76, 0.3, 2.24], utility_water_tower: [0.48, 1.24, 0.52, 1.28], service_seismic_radar: [0.3, 1.1, 0.4, 1.5],
};

const DIRT = '#a88a63';
const EARTH = '#8a6844';
const EMPTY = hex('#a88a63');

/**
 * @param {object} o  { inner (trabajo del edificio terminado), id, w, h, stage, family, S, season, night, seed, suspended }
 * @param {(job:object) => object} renderInner  dibuja el edificio terminado
 */
export function renderSite(o, renderInner) {
  const w = o.w || 1;
  const h = o.h || 1;
  const stage = Math.max(0, Math.min(SITE_STAGES - 1, o.stage || 0));
  const fam = o.family || 'concrete';
  const flat = fam === 'flat';
  const S = o.S || o.inner.params.S || 1;
  // hasta que asoma la fachada, del edificio terminado solo hacen falta las medidas: basta en pequeño
  const sketch = !flat && stage < 5 && S > 1;
  const fin = renderInner(sketch ? { ...o.inner, params: { ...o.inner.params, S: 1 } } : o.inner);
  const rich = S >= 4;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const night = !!o.night;
  const idle = !!o.suspended; // obra parada: sin operarios ni focos
  const seed = o.seed || 0;
  const alongU = ((o.inner.params || {}).rotation || 0) % 2 === 0; // la calle está en el lado u = w (o v = h)

  // --- el sitio del edificio y su altura, medida en el arte terminado ---
  const known = SITE_BOX[o.id];
  const m = Math.min(w, h) <= 1 ? 0.18 : Math.min(w, h) <= 2 ? 0.3 : 0.5;
  const foot = !known ? [m, w - m, m, h - m] : alongU ? known : [known[2], known[3], known[0], known[1]];
  const [u0, u1, v0, v1] = [foot[0], Math.min(w - 0.18, foot[1]), foot[2], Math.min(h - 0.18, foot[3])];
  const Hb = flat ? 8 : heightOver(fin, [u0, u1, v0, v1]);
  const floors = Math.max(1, Math.round(Hb / FLOOR_H));

  const crane = fam === 'concrete' && (Hb > 40 || w * h >= 16) && stage >= 2 && stage <= 6;
  const Hc = Math.max(floors * FLOOR_H, Hb) + 19; // altura de la grúa torre
  const [mu, mv] = [Math.max(0.24, u0 - 0.26), Math.max(0.24, v0 - 0.26)];
  const extra = crane ? Math.max(0, Math.ceil(Hc + 11 - fin.oy - (mu + mv) * 8)) : 0;
  const W = fin.W;
  const H = fin.H + extra;
  const { ox } = fin;
  const oy = fin.oy + extra;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  const kit = createLotKit({ ground, body, front: 'u', seed, look, night, suspended: idle });
  const sk = createSolidKit(kit, o, { body, ground, front: 'u', S, seed, look });
  const pieces = createSitePieces({ kit, sk, body, ground, S, seed, look, night, idle });
  const { worker, PILES } = pieces;
  const { tone } = sk;
  const e = 0.05; // la valla va casi en el borde

  // --- copiar el arte terminado (con el desplazamiento de la grúa) ---
  const dy = extra * S;
  const blit = (dst, src, keep, depth = 0) => {
    for (let y = 0; y < src.ph; y++) {
      for (let x = 0; x < src.pw; x++) {
        const i = (y * src.pw + x) * 4;
        if (!src.data[i + 3] || (keep && !keep(x, y + dy))) continue;
        const j = ((y + dy) * dst.pw + x) * 4;
        for (let q = 0; q < 4; q++) dst.data[j + q] = src.data[i + q];
        if (dst.geo) dst.geo[j + 3] = 0;
        if (dst.tick) {
          dst.tick[j >> 2] = scene.tick;
          dst.dep[j >> 2] = (src.dep && src.dep[i >> 2]) || depth;
        }
      }
    }
  };

  // --- reparto de la parcela: el camino de entrada, las máquinas grandes, las casetas y los acopios ---
  const taken = []; // [u0, u1, v0, v1] ya ocupado
  const margin = stage >= 2 && !flat ? 0.17 : 0.06; // lo que ocupa el andamio
  if (!flat) taken.push([u0 - 0.04, u1 + margin, v0 - 0.04, v1 + margin]);
  const gateAt = Math.max(0.5, Math.min((alongU ? h : w) - 0.5, Math.round((alongU ? v1 + h : u1 + w) - 0.6) / 2 + 0.25));
  const span = alongU ? h : w;
  const gates = Math.max(1, Math.round((span - 2 * e) / 0.5));
  const gateIdx = Math.max(0, Math.min(gates - 1, Math.floor(((gateAt - e) / (span - 2 * e)) * gates)));
  const gateMid = e + ((gateIdx + 0.5) / gates) * (span - 2 * e);
  const lane = alongU ? [Math.min(w - 0.35, u1 + margin), w, gateMid - 0.2, gateMid + 0.2] : [gateMid - 0.2, gateMid + 0.2, Math.min(h - 0.35, v1 + margin), h];
  const roomy = Math.min(w, h) >= 2;
  if (roomy) taken.push(lane);
  if (crane) taken.push([mu - 0.18, mu + 0.18, mv - 0.18, mv + 0.18]);
  const isFree = (a0, a1, b0, b1) => a0 >= 0.1 && b0 >= 0.1 && a1 <= w - 0.1 && b1 <= h - 0.1
    && !taken.some(([p0, p1, q0, q1]) => a0 < p1 && a1 > p0 && b0 < q1 && b1 > q0);
  /** Busca el mejor hueco para algo de medio tamaño (du, dv); `score` alto gana. Devuelve su centro. */
  const place = (du, dv, score, pad = 0.05) => {
    let best = null;
    let bs = -1e9;
    for (let a = 0.1 + du; a <= w - 0.1 - du + 1e-6; a += 0.08) for (let b = 0.1 + dv; b <= h - 0.1 - dv + 1e-6; b += 0.08) {
      if (!isFree(a - du, a + du, b - dv, b + dv)) continue;
      const s = score(a, b) + hash01(Math.round(a * 100), Math.round(b * 100), seed + 61) * 0.35;
      if (s > bs) { bs = s; best = [a, b]; }
    }
    if (best) taken.push([best[0] - du - pad, best[0] + du + pad, best[1] - dv - pad, best[1] + dv + pad]);
    return best;
  };
  const props = []; // delante o detrás de la estructura, según su profundidad
  const put = (u, v, draw) => props.push({ k: u + v, draw: () => atDepth(u + v, draw) });
  const car = (u, v, type, dir, color, load, z = 0) => stampCar(body, u, v, { type, dir, color, load, night, lights: false, snow: look.snow > 0.4 }, z);
  const shade = (u, v, a, b) => sk.contactBox(u - a, u + a, v - b, v + b, 0.42, 0.05);
  const side = (a, b) => Math.abs(a / w - b / h); // 1 en las esquinas laterales, 0 en el eje
  const near = (a, b) => -Math.hypot(Math.max(0, u0 - a, a - u1), Math.max(0, v0 - b, b - v1));
  const pit = stage === 0 && !flat;
  const D = pit ? Math.min(7, 3.5 + Math.min(u1 - u0, v1 - v0) * 1.6) : 0;

  const TRUCK = ['#e8edf3', '#2f6fd0', '#d9542c'][seed % 3];
  const machines = () => {
    if (!roomy || stage >= (flat ? 5 : 7)) return;
    const todo = (a, b) => (flat && depthOf(a, b) < flatDone + 0.12 ? -50 : 0); // no se aparca sobre lo ya acabado
    const spread = Math.min(w - u1, 9) > 0.8 || Math.min(h - v1, 9) > 0.8 || flat;
    const type = stage === 0 ? 'dumper' : stage <= 4 && fam !== 'steel' ? 'mixer' : stage <= 4 ? 'dropside' : null;
    if (spread && type && S >= 2) {
      const flip = (w - u1 > h - v1) !== flat; // paralelo a la franja más ancha
      const [du, dv] = flip ? [0.2, 0.42] : [0.42, 0.2];
      const c = place(du, dv, (a, b) => (a + b) * 0.6 + near(a, b) + todo(a, b));
      if (c && !todo(...c)) { shade(...c, du * 0.8, dv * 0.85); put(...c, () => car(...c, type, flip ? 1 : 0, TRUCK, stage === 0 ? 'sand' : undefined)); }
    }
    if (Math.max(w, h) >= 4 && S >= 2 && (stage <= 1 || flat)) { // segunda máquina en las obras grandes
      const c = place(0.42, 0.3, (a, b) => near(a, b) * 0.4 + hash01(Math.round(a * 4), Math.round(b * 4), seed + 3) + todo(a, b));
      if (c && !todo(...c)) { shade(...c, 0.24, 0.17); put(...c, () => car(...c, 'excavator', 2, '#eab308')); }
    }
  };
  const cabins = () => {
    if (!roomy || stage >= (flat ? 5 : 7)) return;
    const big = Math.min(w, h) >= 4;
    const onU = hash01(1, 1, seed + 62) < 0.5;
    const c = place(onU ? 0.33 : 0.16, onU ? 0.16 : 0.33, (a, b) => side(a, b) * 3 - (a + b) * 0.15);
    if (c) put(...c, () => pieces.hut(...c, onU ? 'u' : 'v', big));
    const t = place(0.09, 0.09, (a, b) => side(a, b) * 3 - (a + b) * 0.1);
    if (t) put(...t, () => pieces.toilet(...t));
  };
  const LISTS = {
    dig: ['heap', 'rebar', 'heap', 'boards', 'barrow', 'pipes', 'heap'],
    concrete: ['rebar', 'boards', 'bricks', 'sacks', 'heap', 'churn', 'blocks', 'reel', 'pipes'],
    steel: ['beams', 'blocks', 'sheets', 'reel', 'pipes', 'beams', 'sacks'],
    timber: ['lumber', 'boards', 'sacks', 'lumber', 'heap', 'churn'],
    skin: ['bricks', 'panes', 'skip', 'blocks', 'churn', 'paint', 'sacks', 'panes'],
    flat: ['heap', 'pavers', 'barrow', 'sacks', 'rolls', 'pavers', 'pipes', 'heap', 'saplings'],
  };
  const SIZE = { heap: [0.17, 0.17], skip: [0.22, 0.13], churn: [0.1, 0.1], reel: [0.11, 0.11], paint: [0.1, 0.09], barrow: [0.18, 0.07], sacks: [0.16, 0.18], saplings: [0.16, 0.1] };
  const piles = () => {
    if (stage >= 7) return;
    const list = flat ? LISTS.flat : stage <= 1 ? LISTS.dig : stage <= 4 ? LISTS[fam] : LISTS.skin;
    const area = w * h - (flat ? w * h * 0.35 : (u1 - u0) * (v1 - v0));
    const n = Math.min(12, Math.max(2, Math.round(area * (roomy ? 1.15 : 3.4))));
    for (let i = 0; i < n; i++) {
      let kind = list[(i + (stage % 2)) % list.length];
      if (!roomy && ['heap', 'skip', 'sacks'].includes(kind)) kind = 'bricks';
      if (look.snow > 0.3 && ['bricks', 'boards', 'sacks', 'lumber', 'panes'].includes(kind) && i % 2) kind = 'tarped';
      const [a, b] = SIZE[kind] || [0.19, 0.1];
      let ax = hash01(i, 3, seed + 63) < 0.5 ? 'u' : 'v';
      const score = (p, q) => near(p, q) * 0.8 + (p + q) * 0.12 + (flat ? hash01(Math.round(p * 3), Math.round(q * 3), seed + i) * 2 - (depthOf(p, q) < flatDone ? 9 : 0) : 0);
      let c = place(ax === 'u' ? a : b, ax === 'u' ? b : a, score, roomy ? 0.05 : 0.02);
      if (!c) { ax = ax === 'u' ? 'v' : 'u'; c = place(ax === 'u' ? a : b, ax === 'u' ? b : a, score, 0.02); }
      if (!c || (flat && depthOf(...c) < flatDone)) continue;
      drawPile(kind, c, ax, i);
    }
  };
  const drawPile = (kind, [u, v], ax, i) => {
    if (kind === 'heap') { const r = 0.15 + hash01(i, 9, seed) * 0.04; put(u, v, () => pieces.heap(u, v, r, 2.2 + r * 14, stage <= 1 ? EARTH : ['#dcbd7e', '#a4a9b0'][i % 2])); return; }
    if (kind === 'skip') { put(u, v, () => pieces.skip(u, v, ax)); return; }
    const alt = { beams: 'rebar', sheets: 'panes', pavers: 'blocks', rolls: 'pipes', saplings: 'saplings' }[kind] || kind;
    const k = kind === 'sheets' || kind === 'beams' || kind === 'pavers' || kind === 'saplings' || kind === 'rolls' ? kind : alt;
    put(u, v, () => (PILES[k] || PILES[alt] || PILES.bricks)(u, v, ax));
  };

  // --- obras planas: qué parte del terreno está terminada ---
  const flatDone = (stage + 0.5) / SITE_STAGES;
  const depthOf = (u, v) => (u + v) / (w + h);
  const uvAt = (x, y) => { const X = ((x + 0.5) / S - ox) / 16; const Y = ((y + 0.5) / S - oy) / 8; return [(X + Y) / 2, (Y - X) / 2]; };
  const wave = 0.35 / (w + h);
  /** Profundidad con el borde ondulado; lejos del límite `cut` no hace falta afinar. */
  const rough = (u, v, cut) => {
    const d = depthOf(u, v);
    return Math.abs(d - cut) > wave * 2.2 ? d : d + (smooth(u * 1.3, v * 1.3, seed + 71) - 0.5) * 2 * wave;
  };

  // --- suelo ---
  const inFoot = (u, v) => u > u0 && u < u1 && v > v0 && v < v1;
  if (pit) {
    ground.floor(0, w, 0, h, 0, () => tone('#6b4c30', 2, 0, 0));
    const strata = (lv) => (u, v, z, x, y) => {
      const d = -z + (rich ? (smooth(u * 5 + v * 5, 3, seed + 72) - 0.5) * 1.6 : 0);
      const n = rich && hash01(x >> 1, y >> 1, seed + 73) < 0.12 ? -0.7 : 0;
      return tone(d < 1.2 ? '#7a5638' : d < 3.6 ? '#a9804f' : '#8f7a63', lv + n, x, y);
    };
    ground.floor(u0, u1, v0, v1, -D, (u, v, z, x, y) => {
      if (kit.snowAt(x, y, 0.8)) return SNOW.light;
      const deep = u - u0 < 0.12 || v - v0 < 0.08; // sombra de los taludes
      const wet = smooth(u * 2 + 4, v * 2, seed + 74) > 0.66;
      return tone(wet ? '#7a6048' : '#99784f', (deep ? 1.1 : 2.1) + (rich ? (hash01(x >> 1, y >> 1, seed + 75) - 0.5) * 0.9 : 0), x, y);
    });
    ground.surface([[u0, v0, 0], [u1, v0, 0], [u1, v0, -D], [u0, v0, -D]], strata(2.6));
    ground.surface([[u0, v0, 0], [u0, v1, 0], [u0, v1, -D], [u0, v0, -D]], strata(1.6));
  }
  const soil = sk.gravel(DIRT, 1);
  ground.floor(0, w, 0, h, 0, (u, v, z, x, y) => {
    if (pit && inFoot(u, v)) return null;
    if (flat && depthOf(u, v) < flatDone - wave) return EMPTY; // lo tapará el terreno acabado
    if (pit) { const d = Math.max(u0 - u, u - u1, v0 - v, v - v1); if (d < 0.035) return tone('#6b4c30', 2, x, y); }
    return soil(u, v, z, x, y);
  });
  if (rich) {
    for (let i = 0; i < w * h * 0.8; i++) sk.stain(hash01(i, 1, seed + 76) * w, hash01(i, 2, seed + 76) * h, 0.16 + hash01(i, 3, seed + 76) * 0.22, i % 3 ? '#6f5232' : '#5f6470', 0.3);
    if (roomy) {
      const end = flat ? [w * 0.45, h * 0.5] : alongU ? [Math.max(u1 + 0.3, w * 0.5), v1 * 0.55] : [u1 * 0.55, Math.max(v1 + 0.3, h * 0.5)];
      const door = alongU ? [w, gateMid] : [gateMid, h];
      const turn = alongU ? [(w + u1) / 2, gateMid] : [gateMid, (h + v1) / 2];
      const back = alongU ? [Math.min(w - 0.3, u1 + 0.4), v0 + 0.1] : [u0 + 0.1, Math.min(h - 0.3, v1 + 0.4)];
      sk.tracks([[door, turn, end], [door, turn, back]], '#6b4a2c', 0.42, 0.2);
    }
  }
  if (flat) {
    // detrás ya está acabado; en el frente avanza una cama de arena con estacas y cuerda
    ground.floor(0, w, 0, h, 0, (u, v, z, x, y) => { const d = rough(u, v, flatDone) - flatDone; return d > 0 && d < 0.3 / (w + h) && !kit.snowAt(x, y, 0.8) ? tone('#dcbd7e', 2.6 + (rich ? (hash01(x >> 1, y, seed + 77) - 0.5) * 0.7 : 0), x, y) : null; });
    blit(ground, fin.ground, (x, y) => rough(...uvAt(x, y), flatDone) < flatDone);
  } else if (stage === 1) foundations();
  else if (stage === 6) blit(ground, fin.ground, (x, y) => { const [u, v] = uvAt(x, y); return rough(u, v, 0.62) < 0.62 && near(u, v) > -0.75; });
  else if (stage >= 7) blit(ground, fin.ground);

  /** Solera de limpieza con zanjas encofradas, zapatas armadas y sus esperas. */
  function foundations() {
    const G = 0.5;
    const nu = Math.max(1, Math.round((u1 - u0) / G));
    const nv = Math.max(1, Math.round((v1 - v0) / G));
    ground.floor(u0 - 0.05, u1 + 0.05, v0 - 0.05, v1 + 0.05, 0, (u, v, z, x, y) => {
      if (kit.snowAt(x, y, 0.8)) return SNOW.light;
      const edge = Math.min(u - u0, u1 - u, v - v0, v1 - v);
      if (edge < 0) return tone('#e0b04a', 2.4, x, y); // tablero del encofrado
      if (edge < 0.03) return hex('#5b3d22');
      const a = ((u - u0) / (u1 - u0)) * nu;
      const b = ((v - v0) / (v1 - v0)) * nv;
      const [p, q] = [Math.abs(a - Math.round(a)) * G, Math.abs(b - Math.round(b)) * G];
      const poured = depthOf(u, v) < depthOf(u0 + (u1 - u0) * 0.5, v0 + (v1 - v0) * 0.45); // por detrás ya está hormigonado
      if (poured) return tone('#a3a8b0', 2.4 + (rich ? (hash01(x >> 1, y >> 1, seed + 78) - 0.5) * 0.5 : 0) - (Math.min(p, q) < 0.012 ? 0.8 : 0), x, y);
      if (Math.min(p, q) < 0.05 || Math.max(p, q) < 0.13) return (u * 11 + 40) % 1 < (rich ? 0.2 : 0.3) || (v * 11 + 40) % 1 < (rich ? 0.2 : 0.3) ? hex('#8a4a2c') : tone('#6d5a49', 1.6, x, y);
      return (u * 9) % 1 < (rich ? 0.1 : 0.16) || (v * 9) % 1 < (rich ? 0.1 : 0.16) ? hex('#9a5a3a') : tone('#c3b7a4', 2.4, x, y);
    });
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const [a, b] = [u0 + 0.05 + ((u1 - u0 - 0.1) * i) / nu, v0 + 0.05 + ((v1 - v0 - 0.1) * j) / nv];
      put(a, b, () => {
        const tall = 4.5;
        for (const [p, q] of rich ? [[-0.035, -0.035], [0.035, -0.035], [-0.035, 0.035], [0.035, 0.035]] : [[0, 0]]) pieces.rod([a + p, b + q, 0], [a + p, b + q, tall], '#8a4a2c', 1);
        if (rich) for (const z of [1.2, 2.6, 4]) { pieces.rod([a - 0.035, b + 0.035, z], [a + 0.035, b + 0.035, z], '#6f3b25', 1); pieces.rod([a + 0.035, b - 0.035, z], [a + 0.035, b + 0.035, z], '#6f3b25', 1); }
      });
    }
  }

  // --- cierre trasero ---
  if (stage <= 6) {
    pieces.hoarding([e, e], [w - e, e]);
    pieces.hoarding([e, e], [e, h - e]);
  }

  // --- reparto y grupos por profundidad ---
  machines();
  cabins();
  piles();
  // operarios a pie: los que mueve city-life.js y, en la imagen fija, los mismos quietos
  const walls = taken.filter((t) => t !== lane); // una persona no estorba el paso
  const feet = Math.min(7, 1 + Math.round(Math.min(w, h) * 1.2));
  for (let i = 0; i < feet; i++) {
    const c = place(0.06, 0.05, (a, b) => (flat ? Math.abs(depthOf(a, b) - flatDone - 0.1) * -6 : near(a, b) * 0.5) + (a > u1 || b > v1 ? 1.5 : 0) + hash01(Math.round(a * 6), Math.round(b * 6), seed + 80 + i) * 1.6, 0.14);
    if (c) put(...c, () => worker(...c, 0, i));
  }
  const split = flat ? -1 : Math.max(u0 + v1, u1 + v0) - 0.02; // lo que queda por delante de la estructura
  const behind = (p) => !flat && (p.k < split && !(p.front));
  if (pit) {
    const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    const boom = u1 - u0 >= v1 - v0;
    put(cu, cv, () => {
      if (S >= 2) car(cu - (boom ? 0.14 : 0), cv - (boom ? 0 : 0.14), 'excavator', boom ? 0 : 1, '#eab308', undefined, -D);
      else {
        pieces.box(cu - 0.16, cu + 0.12, cv - 0.12, cv + 0.12, -D, 1.5 - D, '#2b313b');
        pieces.box(cu - 0.14, cu + 0.08, cv - 0.1, cv + 0.1, 1.5 - D, 5 - D, '#eab308');
        pieces.rod([cu + 0.08, cv, 4 - D], [cu + 0.3, cv, 9 - D], '#eab308');
        pieces.rod([cu + 0.3, cv, 9 - D], [cu + 0.46, cv, 2 - D], '#c99a06');
      }
    });
    if (roomy) {
      put(u1 - 0.2, v0 + 0.25, () => pieces.heap(u1 - 0.24, v0 + 0.24, 0.16, 4, EARTH));
      if (rich) {
        put(u0 + 0.2, v1 - 0.25, () => worker(u0 + 0.22, v1 - 0.3, -D, 1));
        put(u1 - 0.2, v1 - 0.25, () => worker(u1 - 0.3, v1 - 0.24, -D, 3));
      }
    }
  }
  if (stage === 1 && rich) put(u0 + (u1 - u0) * 0.62, v0 + (v1 - v0) * 0.7, () => worker(u0 + (u1 - u0) * 0.62, v0 + (v1 - v0) * 0.7, 0.01, 2));
  props.sort((a, b) => a.k - b.k);
  props.filter(behind).forEach((p) => p.draw());

  // --- estructura ---
  if (crane) pieces.mast(mu, mv, Hc);
  const box = [u0, u1, v0, v1];
  const step = stage - 1; // 1–3 mientras sube; desde la etapa 5 está entera
  let top = 0;
  if (stage >= 2 && stage <= 5 && !flat) {
    if (fam === 'concrete') {
      const up = Math.max(1, Math.min(floors, stage === 5 ? floors : Math.round((floors * step) / 3)));
      const same = stage === 2 && Math.round((floors * 2) / 3) <= up; // con pocas plantas, primero solo los pilares
      const brick = stage === 5 ? floors : Math.max(0, up - (floors > 3 ? 2 : 1));
      top = pieces.concreteFrame(box, up * FLOOR_H, { walls: brick, wip: stage <= 4, roof: stage === 5, open: same });
      if (same) top = 0;
      if (rich && top && stage <= 4 && u1 - u0 > 0.7) {
        pieces.box(u0 + 0.1, u0 + 0.36, v1 - 0.36, v1 - 0.2, top, top + 2.6, '#e0b04a', { side: (a, b, z) => (((z - top) / 0.55) % 1 < 0.4 ? -1.1 : 0) });
        worker(u0 + (u1 - u0) * 0.3, v0 + (v1 - v0) * 0.66, top, 1);
        worker(u0 + (u1 - u0) * 0.74, v0 + (v1 - v0) * 0.5, top, 2);
        if ((u1 - u0) * (v1 - v0) > 3) worker(u0 + (u1 - u0) * 0.55, v0 + (v1 - v0) * 0.85, top, 3);
      }
    } else if (fam === 'steel') {
      top = Hb;
      pieces.steelFrame(box, Hb, stage === 2 ? 0.45 : 1, { sheets: stage === 5 ? 1 : stage === 4 ? 0.6 : 0, plinth: stage >= 4 });
    } else {
      const rise = Math.max(4, Math.min(9, Hb * 0.32));
      top = Hb - rise;
      pieces.timberFrame(box, Math.max(7, top), rise, Math.min(3, stage - 1.5));
    }
  }

  // --- la fachada terminada aparece de abajo arriba ---
  // altura de un píxel sobre el borde delantero del edificio (NaN si no le corresponde)
  const over = (x, y) => {
    const X = ((x + 0.5) / S - ox) / 16;
    if (X < u0 - v1 - 0.06 || X > u1 - v0 + 0.06) return NaN;
    const edge = X < u1 - v1 ? 2 * (v1 + 0.03) + X : 2 * (u1 + 0.03) - X;
    return edge * 8 - ((y + 0.5) / S - oy);
  };
  if (stage >= 7) blit(body, fin.body);
  else if (stage >= 5 && !flat) {
    const reveal = stage === 5 ? Hb * 0.5 : 1e9;
    const keep = (x, y) => { const q = over(x, y); return q > -1 && q <= reveal; };
    // lo que ya no es estructura se quita antes, para que no asome por los huecos
    if (stage === 5) for (let y = 0; y < body.ph; y++) for (let x = 0; x < body.pw; x++) if (keep(x, y)) body.data[(y * body.pw + x) * 4 + 3] = 0;
    blit(body, fin.body, keep, u1 + v1);
  } else if (flat) plantFinished();

  /** Objetos de una obra plana: cada uno aparece entero cuando el terreno acabado llega a su pie. */
  function plantFinished() {
    const { data, pw, ph } = fin.body;
    const mark = new Int32Array(pw * ph);
    const stack = [];
    const done = [false];
    for (let s = 0; s < mark.length; s++) {
      if (mark[s] || !data[s * 4 + 3]) continue;
      const id = done.length;
      let low = 0;
      mark[s] = id;
      stack.push(s);
      while (stack.length) {
        const n = stack.pop();
        const x = n % pw;
        low = Math.max(low, (n - x) / pw);
        for (const [q, ok] of [[n - 1, x > 0], [n + 1, x < pw - 1], [n - pw, n >= pw], [n + pw, n < mark.length - pw]]) {
          if (!ok || mark[q] || !data[q * 4 + 3]) continue;
          mark[q] = id;
          stack.push(q);
        }
      }
      done.push(((low + 0.5) / S - fin.oy) / 8 / (w + h) < flatDone - 0.04);
    }
    blit(body, fin.body, (x, y) => done[mark[(y - dy) * pw + x]]);
  }

  // --- andamio ---
  const deck = (every) => (i, k, p, last) => { if ((i === 0 && k === 1) || ((i * 2 + k + seed) % every === 0 && !(last && i % 2))) worker(...p, i + k); };
  if (!flat) {
    const roof = fam === 'timber' ? Math.max(7, top) : fam === 'concrete' ? Math.max(top, stage >= 5 ? Hb : 0) : Hb;
    if (fam === 'concrete' && stage >= 3 && stage <= 4) pieces.scaffold('left', v1 + 0.05, u0 - 0.04, u1 + 0.06, Math.max(FLOOR_H, top - FLOOR_H), { net: 0.35, deck: deck(5) });
    if ((stage >= 5 && stage <= 6) || (fam === 'timber' && stage === 4)) {
      const net = fam === 'timber' ? 0 : stage === 5 ? 0.6 : 0.4;
      pieces.scaffold('left', v1 + 0.05, u0 - 0.04, u1 + 0.06, roof, { net, deck: deck(4) });
      if (fam !== 'timber' || stage === 5) pieces.scaffold('right', u1 + 0.05, v0 - 0.04, v1 + 0.06, roof, { net, deck: deck(5) });
    }
    if (stage === 7) pieces.scaffold('left', v1 + 0.05, u0 - 0.04, u0 + (u1 - u0) * 0.55, Math.max(6, Math.min(roof, Hb) * 0.6), { deck: deck(4) });
  }

  // --- delante de la estructura ---
  props.filter((p) => !behind(p)).forEach((p) => p.draw());
  if (stage === 7 && roomy) {
    const c = [[u1 + 0.35, v1 - 0.1], [u0 + 0.3, v1 + 0.45]][seed % 2];
    if (c[0] < w - 0.2 && c[1] < h - 0.2) { atDepth(c[0] + c[1], () => pieces.skip(...c, 'u')); walls.push([c[0] - 0.24, c[0] + 0.24, c[1] - 0.15, c[1] + 0.15]); }
  }
  if (stage <= 6 && (night || Math.min(w, h) >= 3)) {
    pieces.floodlight(0.16, h - 0.16, 16 + w * 3);
    pieces.floodlight(w - 0.16, 0.16, 16 + h * 3);
    if (night && !idle && roomy) kit.lightPool((u0 + u1) / 2, (v0 + v1) / 2, 14 + w * 4, 0.3);
  }
  if (crane) {
    const L = Math.max(1.1, Math.min(w - mu - 0.1, u1 - mu + 0.35));
    const hu = L * (0.42 + hash01(stage, 1, seed + 13) * 0.4);
    pieces.jib(mu, mv, Hc, L, hu, Math.min(Hc - 5, top + 13), stage % 2 ? 'bucket' : stage === 4 ? 'beam' : 'planks');
  }

  // --- cierre delantero, con su puerta a la calle ---
  if (stage <= 6) {
    const sign = (k) => (idle ? (k % 2 ? 4 : 0) : hash01(k, 4, seed + 64) < 0.4 ? 1 + ((k + seed) % 3) : 0);
    const run = (a, b, door, salt) => pieces.spans(a, b, (p, q, i) => atDepth((p[0] + p[1] + q[0] + q[1]) / 2 + 0.05, () => (door && i === gateIdx ? pieces.gate(p, q, !idle) : pieces.mesh(p, q, sign(i + salt)))));
    run([w - e, e], [w - e, h - e], alongU, 0);
    run([e, h - e], [w - e, h - e], !alongU, 11);
  }

  // por dónde se puede andar: lo que no ocupan ni la estructura ni las cosas
  if (scene.on) {
    scene.walk = (u, v) => u > 0.1 && v > 0.1 && u < w - 0.1 && v < h - 0.1 && !walls.some(([a0, a1, b0, b1]) => u > a0 && u < a1 && v > b0 && v < b1);
  }

  // cuadrilla de la etapa: cuántos van a pie y qué hacen
  const crew = {
    staff: feet,
    work: stage === 0 ? ['shovel', 'point', 'shovel', 'clip'] : stage === 1 ? ['shovel', 'hammer', 'weld', 'point']
      : flat ? ['shovel', 'hammer', 'sweep', 'clip', 'water'] : stage <= 4 ? ['hammer', 'weld', 'hammer', 'point', 'clip', 'shovel'] : ['hammer', 'clip', 'sweep', 'weld', 'point'],
  };

  const comp = new PixelCanvas(W, H, ox, oy, S);
  comp.draw(ground);
  comp.draw(body);
  return { ground, body, comp, ox, oy, W, H, S, emitters: [], wallH: fin.wallH, crew };
}

/** Altura del edificio terminado sobre su huella: lo que sobresale por encima de su borde trasero. */
function heightOver(fin, [u0, u1, v0, v1]) {
  const { body, S, ox, oy } = fin;
  const found = [];
  for (let k = 0; k <= 12; k++) {
    const X = u0 - v1 + ((u1 - v0 - u0 + v1) * (k + 3)) / 18;
    const px = Math.floor((ox + X * 16) * S);
    const u = Math.max(u0, v0 + X);
    const back = oy + (2 * u - X) * 8;
    for (let y = 0; y < body.ph; y++) if (body.data[(y * body.pw + px) * 4 + 3]) { found.push(back - y / S); break; }
  }
  found.sort((a, b) => a - b);
  return Math.max(7, found.length ? found[found.length >> 1] : 10);
}
