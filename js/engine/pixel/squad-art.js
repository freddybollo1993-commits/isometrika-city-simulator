/**
 * ARTE DE LOS EQUIPOS DE RESPUESTA: soldados, brigadas y sus vehículos
 *
 * Reúne las figuras de people-art.js y los vehículos de car-model.js con los uniformes de cada equipo, el
 * rotor del helicóptero y su sombra. Todo se dibuja a densidad 4 y se reduce para los detalles más bajos.
 * Devuelve píxeles RGBA: cada motor los convierte en su textura.
 */

import { FIG, figurePixels } from './people-art.js';
import { renderCarModel } from './car-model.js';
import { walkerLook } from './vehicle-art.js';
import { isVisitArt, visitArt, spin } from './visit-art.js';
import { asThief, asPainter } from './hood-folk.js';

const FINE = 4;

/** Uniformes. El casco y los monos son del color que HATS (people-art.js) reconoce. */
export const UNIFORMS = {
  soldier: { shirt: '#6b7544', pants: '#4f5a35', hat: '#4d5a34', pack: '#3f482b', top: 'shirt', crop: true },
  hazmat: { shirt: '#f2c230', pants: '#d9a520', hat: '#facc15', pack: '#64748b', top: 'shirt' },
  hazmatB: { shirt: '#eef3f7', pants: '#cfd8e0', hat: '#facc15', pack: '#64748b', top: 'shirt' },
  lab: { shirt: '#eef2f6', pants: '#d5dde6', hat: '#f3f5f8', pack: '#2f9e8f', top: 'shirt' },
  chem: { shirt: '#f08a3c', pants: '#c9641f', hat: '#f6c62c', pack: '#475569', top: 'shirt' },
  fireman: { shirt: '#c8372d', pants: '#2b3242', hat: '#f6c62c', pack: '#475569', top: 'shirt' },
  police: { shirt: '#f2d64b', pants: '#2a3f74', hat: '#1f2f55', top: 'vest', vest: true },
  thief: { shirt: '#e8e6df', pants: '#2b3044', hat: '#c0392b', top: 'tee' }, // de tebeo; el resto, en hood-folk.js
  thiefpeek: { shirt: '#e8e6df', pants: '#2b3044', hat: '#c0392b', top: 'tee' }, // sin el saco todavía
  painter: { shirt: '#f0ead8', pants: '#4a8fd0', top: 'shirt' },
};

/** Vecinos: 'civ7' es uno cualquiera de la calle; 'dust2', uno cubierto de polvo; 'foil4', un abducido que ha vuelto; 'kid3', un niño. */
function lookOf(p) {
  if (UNIFORMS[p.look]) return { ...UNIFORMS[p.look], seed: p.seed || 0, fem: (p.seed || 0) % 3 === 2 && !p.look.startsWith('thief') };
  const n = Number(/\d+$/.exec(p.look)[0]);
  if (p.look.startsWith('kid')) return { ...walkerLook('child', n), pack: undefined };
  const o = walkerLook(['man', 'woman', 'woman', 'man', 'elder'][n % 5], n);
  if (p.look.startsWith('foil')) return { ...o, hat: '#c3d2de', carry: undefined, pack: undefined };
  return p.look.startsWith('dust') ? { ...o, shirt: '#f3efe6', pants: '#d6d0c4', old: true, carry: undefined } : o;
}

/** Un tramo de cinta policial de una casilla, entre dos postes, algo combada. (0, 0) es su centro, en el suelo. */
function tape(alongU) {
  const [w, h] = [76, 78];
  const [cx, cy] = [w / 2, 54];
  const data = new Uint8ClampedArray(w * h * 4);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) data.set([...c, 255], (y * w + x) * 4); };
  const dir = alongU ? 1 : -1; // baja hacia la derecha si corre por u
  for (const e of [-0.5, 0.5]) { // postes con su base
    const [x, y] = [Math.round(cx + e * 64), Math.round(cy + e * 32 * dir)];
    for (let j = -2; j <= 2; j++) for (let i = -4; i <= 4; i++) if ((i / 4.4) ** 2 + (j / 2.4) ** 2 <= 1) put(x + i, y + j, j > 0 ? [38, 44, 56] : [62, 70, 84]);
    for (let z = 1; z < 24; z++) { const o = Math.floor(z / 5) % 2; put(x - 1, y - z, o ? [240, 138, 60] : [246, 243, 234]); put(x, y - z, o ? [214, 106, 34] : [216, 211, 200]); put(x + 1, y - z, [48, 40, 52]); }
  }
  for (let i = -32; i <= 32; i++) {
    const k = i / 32;
    const y = Math.round(cy + (i / 2) * dir - 20 + (1 - k * k) * 3.5);
    for (let z = 0; z < 5; z++) {
      const red = (((i + z) % 12) + 12) % 12 < 6;
      put(cx + i, y + z, z === 4 ? (red ? [146, 30, 38] : [176, 172, 168]) : red ? [222, 58, 58] : [250, 248, 242]);
    }
  }
  return { data, w, h, ox: cx / FINE, oy: cy / FINE, S: FINE };
}

/** Rotor en marcha: cuatro palas borrosas y tramos de reflejo en el borde, sin disco cerrado. `f` de 0 a 3. */
function rotor(f) {
  const [rx, ry] = [44, 22];
  const [w, h] = [rx * 2 + 4, ry * 2 + 4];
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / rx;
      const dy = (y + 0.5 - h / 2) / ry;
      const d = Math.hypot(dx, dy);
      if (d > 1) continue;
      const turn = (((Math.atan2(dy, dx) / Math.PI) * 2 + f / 4) % 1 + 1) % 1; // en cruz: se repite cada cuarto de vuelta
      const c = d < 0.09 || Math.min(turn, 1 - turn) * d < 0.045 ? [52, 60, 68, 225] // pala
        : turn < 0.3 ? [74, 85, 92, 105] // su estela
          : d > 0.93 && turn > 0.62 && turn < 0.86 ? [215, 228, 236, 170] : null; // reflejo
      if (c) data.set(c, (y * w + x) * 4);
    }
  }
  return { data, w, h, ox: w / 2 / FINE, oy: h / 2 / FINE, S: FINE };
}

function shade() {
  const [rx, ry] = [30, 14];
  const [w, h] = [rx * 2, ry * 2];
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1) data.set([12, 18, 34, 84], (y * w + x) * 4);
  }
  return { data, w, h, ox: rx / FINE, oy: ry / FINE, S: FINE };
}

/** Reduce a densidad S: media de cada bloque; se queda con los que están cubiertos al menos a medias. */
export function shrink(art, S) {
  const n = art.S / S;
  if (n <= 1) return art;
  const w = Math.ceil(art.w / n);
  const h = Math.ceil(art.h / n);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const [px, py] = [x * n + i, y * n + j];
        if (px >= art.w || py >= art.h) continue;
        const k = (py * art.w + px) * 4;
        const a = art.data[k + 3];
        for (let c = 0; c < 3; c++) sum[c] += art.data[k + c] * a;
        sum[3] += a;
      }
      const a = sum[3] / (n * n);
      if (a < 24) continue;
      data.set([sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], a > 118 ? 255 : a], (y * w + x) * 4);
    }
  }
  return { data, w, h, ox: art.ox, oy: art.oy, S };
}

const cache = new Map();

/** Clave de la imagen de una pieza: { kind: 'man'|'car'|'rotor'|'shade'|'tape', … } o una de visit-art.js. */
export const squadKey = (p, night, S) => [p.kind, p.look || p.type || '', p.act || p.dir || 0, p.f || 0, p.seed || 0, p.back ? 1 : 0, p.kind === 'car' && night ? 1 : 0, p.turn || p.tiles || (p.air ? 1 : 0), S].join('|');

/** Píxeles de una pieza a densidad S: { data, w, h, ox, oy, S }, con (ox, oy) su apoyo en píxeles de mundo. */
export function squadArt(p, night, S) {
  const key = squadKey(p, night, S);
  let e = cache.get(key);
  if (e) return e;
  if (p.kind === 'man') {
    const o = { ...lookOf(p), back: !!p.back };
    e = { data: figurePixels(o, p.act, p.f || 0), w: FIG.W, h: FIG.H, ox: FIG.W / 2 / FINE, oy: FIG.FOOT / FINE, S: FINE };
    if (p.look.startsWith('thief')) e = asThief(e, p.look === 'thief', !!p.back);
    if (p.look === 'painter' && p.act === 'wave') e = asPainter(e, p.seed || 0);
    if (p.turn !== undefined) { // en el aire: sin sombra a los pies
      for (let i = 3; i < e.data.length; i += 4) if (e.data[i] < 255) e.data[i] = 0;
      e = spin(e, p.turn);
    }
  } else if (isVisitArt(p.kind)) e = visitArt(p);
  else if (p.kind === 'car') {
    const flying = p.type === 'heli' || !!p.air;
    const c = renderCarModel({ type: p.type, dir: p.dir || 0, color: p.color || '#6b7544', night: !!night, lights: !!night && !flying, S: FINE, scale: p.scale || 1, shadow: !flying });
    e = { data: c.canvas.data, w: c.canvas.pw, h: c.canvas.ph, ox: c.ox, oy: c.oy, S: FINE };
  } else if (p.kind === 'tape') e = tape(p.type === 'u');
  else e = p.kind === 'rotor' ? rotor(p.f || 0) : shade();
  e = shrink(e, S);
  if (cache.size > 500) cache.clear();
  cache.set(key, e);
  return e;
}

