/**
 * LA PARCELA DE UN EDIFICIO CON VOLUMEN
 * Lo común a todas las familias hechas con mesh-kit.js: las dos capas (suelo, que siempre se ve, y volumen, que se
 * desvanece cuando tapa a otro edificio), los pavimentos, la acera, las personas y los coches mezclados con el
 * volumen, la entrada de vehículos y el resultado que esperan los dos motores.
 *
 * Coordenadas de parcela en casillas: f avanza hacia la calle y l a lo largo de la fachada.
 */

import { PixelCanvas, hex, mix, shade, hash01, stage } from './pixel-canvas.js';
import { parkedCar } from './detail-kit.js';
import { stampCar } from './car-model.js';
import { createDiorama } from './diorama-kit.js';
import { toneRamp } from './hi-bit.js';
import { grassAt, grassTones, snowOnPixel } from './ground-hd.js';
import { clearRuns, inTheWay, noCar, paintDrive } from './parking-plan.js';
import { createMesh, hash, noise, ZK } from './mesh-kit.js';
import { createArch } from './arch-kit.js';

const CAR_COLORS = ['#d04a40', '#4577c4', '#e8bc3c', '#e2e8f0', '#3a9080', '#8a93a3', '#46536a'];
const SNOW = hex('#f4f8fc');
const fr = (v) => v - Math.floor(v);

/**
 * @param {object} o   parámetros del edificio (pixelJob), con S ≥ 2
 * @param {number} w   lado de la parcela en casillas
 * @param {number} top altura del lienzo por encima de la esquina del fondo, en píxeles lógicos
 * @param {number} walk ancho de la acera de delante
 * @param {number} d    lado a lo largo de la calle, si no es cuadrada (zonas recreativas)
 * @param {boolean} bare sin suelo propio (árboles sueltos del mapa, calles)
 * @param {number} margin, bottom  aire del lienzo a los lados y por debajo
 */
export function openLot(o, { w, top, walk = 0.26, d = w, bare = false, margin = 4, bottom = 3 }) {
  const S = o.S || 1;
  const level = Math.max(1, Math.min(3, o.level || 1));
  const night = !!o.night;
  const seed = o.seed || 0;
  const look = o.season || { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const lot = (o.lot || 0) % 4;
  const front = (o.rotation || 0) % 2 === 0 ? 'u' : 'v';
  const uv = (f, l) => (front === 'u' ? [f, l] : [l, f]);

  const [wU, wV] = uv(w, d);
  const W = 16 * (w + d) + margin * 2;
  const H = 8 * (w + d) + top + bottom;
  const ox = 16 * wV + margin;
  const oy = top;
  const ground = new PixelCanvas(W, H, ox, oy, S);
  const body = new PixelCanvas(W, H, ox, oy, S);
  body.trackLife();
  const dio = createDiorama(ground, body);

  // ---- suelo ----
  const lawn = look.lawn.concat(255);
  const snowAt = (x, y, k = 1, s = 5) => snowOnPixel(x, y, look.snow * k, seed + s, true);
  const fl = (f0, f1, l0, l1, fn) => {
    const [a, b] = uv(f0, l0);
    const [e, g] = uv(f1, l1);
    ground.floor(Math.min(a, e), Math.max(a, e), Math.min(b, g), Math.max(b, g), 0, (u, v, z, x, y) => (front === 'u' ? fn(u, v, x, y) : fn(v, u, x, y)));
  };
  const [gx, gy] = [o.gx || 0, o.gy || 0];
  const tones = grassTones(lawn); // una vez por parcela, no en cada píxel
  if (!bare) ground.floor(0, wU, 0, wV, 0, (u, v, z, x, y) => grassAt(lawn, look, u + gx, v + gy, x + ((gx - gy) * 16 - ox) * S, y + ((gx + gy) * 8 - oy) * S, 0, tones));
  const px = 1 / (16 * S);
  /** Losas de a × b con su junta, su canto claro y su propio tono. */
  const tiles = (color, a, b, { bond = 0, vary = 0.5, k = 0.8, moss = 0 } = {}) => {
    const t = toneRamp(hex(color));
    return (f, l, x, y) => {
      if (snowAt(x, y, k)) return SNOW;
      const row = Math.floor(l / b);
      const q = f / a + row * bond;
      const [e, g] = [(q - Math.floor(q)) * a, l - row * b];
      if (e < px || g < px) return moss && noise(f * 9, l * 9, 3) > 0.5 ? hex('#7f9a5c') : t[1];
      const n = hash(Math.floor(q), row, 7);
      const c = e < px * 2 || g < px * 2 ? t[3] : n < 0.25 ? mix(t[2], t[1], vary) : n > 0.8 ? mix(t[2], t[3], vary) : t[2];
      return noise(f * 30, l * 30, 5) > 0.78 ? mix(c, t[1], 0.35) : c;
    };
  };
  const asphalt = (f, l, x, y) => {
    if (snowAt(x, y, 0.75)) return SNOW;
    const c = hex('#626c7c');
    const n = hash01(x, y, 5);
    const crack = Math.abs(l - 1.72 - 0.05 * Math.sin(f * 11) - 0.012 * Math.sin(f * 47)) < px * 0.6 && f > w * 0.45;
    return crack ? shade(c, 0.66) : n > 0.93 ? shade(c, 1.18) : n < 0.07 ? shade(c, 0.84) : noise(f * 7, l * 7, 3) > 0.62 ? shade(c, 0.94) : c;
  };
  const gravel = (f, l, x, y) => { if (snowAt(x, y, 0.8)) return SNOW; const t = toneRamp(hex('#d9cfba')); const n = hash(Math.floor(f * 62), Math.floor(l * 62), 4); return n < 0.2 ? t[1] : n > 0.78 ? t[4] : n > 0.55 ? t[3] : t[2]; };
  const soil = (f, l, x, y) => { if (snowAt(x, y, 0.9)) return SNOW; const t = toneRamp(hex('#7a5336')); const q = fr(l / 0.07); return q < 0.25 ? t[1] : q > 0.6 && noise(f * 30, l * 30, 2) > 0.4 ? t[3] : t[2]; };
  /** Raya o figura pintada en el suelo, algo gastada. */
  const paint = (color, k = 0.5) => { const c = hex(color); const worn = hex('#626c7c'); return (f, l, x, y) => (snowAt(x, y, k) ? SNOW : noise(f * 23, l * 23, 8) > 0.74 ? mix(c, worn, 0.45) : c); };
  const walkF = w - walk;
  if (walk) fl(walkF, w, 0, d, tiles('#cfd6dd', 0.25, 0.25, { vary: 0.35 }));
  if (walk) fl(w - 0.045, w, 0, d, (f, l) => (fr(l * 2) < px * 2 ? hex('#93a0b0') : hex('#eef2f6')));

  // ---- volumen ----
  const m = createMesh({ body, ground, front, S, night, look, seed, bare: bare === true, survey: stage.survey });
  const A = createArch(m, { ...o, look });
  const people = [];
  const emitters = [];
  const quiet = !!(o.closed || o.suspended || o.vacant);
  const alone = quiet || S < 4; // de lejos las personas taparían la casa
  const at = (f, l, z = 0) => body.project(...uv(f, l), z * ZK);
  const c = {
    m, A, o, w, S, level, lot, seed, look, night, fl, tiles, asphalt, gravel, soil, paint, snowAt, dio, body, ground, front, uv, at, quiet, walkF,
    /** Césped de la ciudad, para devolverlo a una parte ya pavimentada. */
    lawnAt: (f, l, x, y) => { const [u, v] = uv(f, l); return grassAt(lawn, look, u + gx, v + gy, x + ((gx - gy) * 16 - ox) * S, y + ((gx + gy) * 8 - oy) * S, 0, tones); },
    lit: night && !quiet,
    door: [w - 0.26, d / 2],
    /** Persona en la parcela (las de la acera y el jardín pasean solas en el juego). `z`: a qué altura pisa. */
    person: (f, l, q = {}, z = 0) => { if (!alone) people.push([f, l, () => dio.person(...at(f, l, z), q), z ? 0.3 : undefined]); },
    sprite: (f, l, draw, extra) => people.push([f, l, () => draw(...at(f, l)), extra]),
    car: (f, l, color, axis = 'f') => { if (!noCar(f, l)) people.push([f, l, () => parkedCar(body, ...uv(f, l), axis === 'f' ? front : front === 'u' ? 'v' : 'u', color, { night, snow: look.snow > 0.4 }), 0.3]); },
    /** Furgoneta, camión… con el morro hacia la calle o (axis 'l') hacia +l. */
    truck: (f, l, type, color, { axis = 'f', scale = 1, lights = false, extra = 0.4, load, z = 0 } = {}) => people.push([f, l, () => stampCar(body, ...uv(f, l), { type, load, dir: (axis === 'f') === (front === 'u') ? 0 : 1, color, night, lights, snow: look.snow > 0.4, scale }, z), extra]),
    /** Humo o vapor que sale de (f, l, z). */
    smoke: (f, l, z, q = {}) => { if (!quiet) { const [x, y] = at(f, l, z); emitters.push({ x: x - ox, y: y - oy, ...q }); } },
    carColor: CAR_COLORS[Math.floor(hash01(seed, 7, 3) * CAR_COLORS.length)],
    carColors: CAR_COLORS,
    /** ¿Queda libre de coches ese punto? */
    free: (f, l, r = 0.04) => !inTheWay(f, l, r),
    /** Dibuja un seto, una valla… solo en los tramos que no cortan una entrada de coches. */
    clear: (f0, f1, l0, l1, draw) => clearRuns(f0, f1, l0, l1).forEach((q) => draw(...q)),
    drive: (ground2 = asphalt) => paintDrive((f0, f1, l0, l1, fn) => fl(f0, f1, l0, l1, fn), (f, l, x, y) => ground2(f, l, x, y)),
  };
  /** Dibuja todo y devuelve lo que esperan los motores. */
  c.finish = (wallH = top - 12) => {
    stage.doors.push(uv(...c.door));
    const res = m.render();
    people.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([f, l, draw, extra]) => m.stamp(f, l, draw, extra));
    if (o.suspended) {
      for (let i = 0; i < body.data.length; i += 4) {
        if (body.data[i + 3] === 0) continue;
        const g = (body.data[i] + body.data[i + 1] + body.data[i + 2]) / 3;
        for (let k = 0; k < 3; k++) body.data[i + k] = Math.round((body.data[i + k] * 0.45 + g * 0.55) * 0.82);
      }
    }
    const comp = new PixelCanvas(W, H, ox, oy, S);
    comp.draw(ground);
    comp.draw(body);
    if (!quiet) A.smoke.forEach(([f, l, z]) => { const [u, v] = uv(f, l); emitters.push({ x: (u - v) * 16, y: (u + v) * 8 - z * ZK }); });
    return { ground, body, comp, ox, oy, W, H, S, emitters, wallH, mesh: true, shade: res.shade, glints: res.glints };
  };
  return c;
}
