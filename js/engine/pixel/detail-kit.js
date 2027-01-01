/**
 * PIEZAS DE CERCA
 * Detalle fino de lo que se repite en muchos edificios (follaje, troncos, coches aparcados, farolas y
 * bancos). Solo actúa en densidad Alta y Ultra (S ≥ 2): en Estándar cada pieza se dibuja como antes.
 * Las medidas de `dot` van en píxeles reales respecto a un punto lógico.
 */

import { hex, ramp, shade, hash01 } from './pixel-canvas.js';
import { stampCar, parkedModel } from './car-model.js';
import { addLamp } from './night-glow.js';
import { streetLampHD, classicLampHD } from './props-hd.js';

const TIRE = hex('#1f2329');
const HUB = hex('#cbd5e1');
const GLASS = hex('#a9d2ee');
const GLASS_LOW = hex('#6f9cc9');
const GLASS_NIGHT = hex('#33415a');
const SHINE = hex('#e8f6ff');

/** Rectángulo de píxeles reales con esquina en (x, y) lógicos más (dx, dy) reales. */
function dot(pc, x, y, dx, dy, w, h, c) {
  const S = pc.S;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pc.setPhys(x * S + dx + i, y * S + dy + j, c);
}

const rawDot = dot; // streetLamp lo refleja para mirar a la izquierda

/** Copa de árbol: el disco de siempre y, de cerca, racimos de hojas con luces y huecos. */
export function foliage(pc, cx, cy, r, rp, keep = null, seed = 0) {
  pc.disk(cx, cy, r, rp, keep);
  const S = pc.S;
  if (S < 2 || S >= 8) return; // de muy cerca las hojas las pone fine-kit.js
  const unit = S >> 1;
  const lim = r * r + r * 0.5;
  for (let py = (cy - r) * S; py < (cy + r + 1) * S; py++) {
    for (let px = (cx - r) * S; px < (cx + r + 1) * S; px++) {
      const dx = (px + 0.5) / S - (cx + 0.5);
      const dy = (py + 0.5) / S - (cy + 0.5);
      if (dx * dx + dy * dy > lim * 0.86 || !pc.isOpaquePhys(px, py) || (keep && !keep(px, py))) continue;
      const t = (-0.6 * dx - 0.8 * dy) / (r || 1);
      const ux = Math.floor(px / unit);
      const uy = Math.floor(py / unit);
      // hojas en forma de teja: borde claro arriba y sombra debajo de cada racimo
      const row = uy >> 1;
      const cell = hash01((ux + (row & 1)) >> 1, row, seed + 61);
      if (cell < 0.34 && !(uy & 1)) pc.setPhys(px, py, t > 0 ? rp.light : rp.mid);
      else if (cell > 0.7 && (uy & 1)) pc.setPhys(px, py, t > 0 ? rp.dark : rp.shadow);
    }
  }
}

/** Tronco de `h` píxeles lógicos con corteza, raíces y una rama. */
export function trunk(pc, x, y, h, wood) {
  pc.rect(x - 1, y - h, 2, h, wood.mid);
  const S = pc.S;
  if (S < 2) return;
  const u = S >> 1;
  for (let k = 0; k < h * S; k += u) {
    dot(pc, x - 1, y - h, 0, k, u, u, wood.light);
    dot(pc, x - 1, y - h, 2 * S - u, k, u, u, wood.dark);
    if (hash01(x, k, 63) < 0.35) dot(pc, x - 1, y - h, S, k, u, u * 2, wood.shadow);
  }
  dot(pc, x - 1, y, -u, -u, u, u, wood.dark);
  dot(pc, x + 1, y, 0, -u, u, u, wood.shadow);
}

/**
 * Coche aparcado con ruedas, lunas, faros y pilotos. (u, v) es su centro y el eje largo va por `axis`.
 * `body` es el lienzo; `night` apaga las lunas y enciende los faros.
 */
export function parkedCar(body, u, v, axis, color, { night = false, snow = false } = {}) {
  stampCar(body, u, v, { type: parkedModel(u, v, color), dir: axis === 'u' ? 0 : 1, color, night, lights: false, snow });
}

/** Farola de brazo: pie, poste con brillo, brazo curvo y luminaria. (x, y) es su apoyo; `dir` −1, brazo a la izquierda. */
export function streetLamp(pc, x, y, h, on, dir = 1) {
  const S = pc.S;
  if (on) addLamp(pc, x + 0.5 + dir * 3.5, y - h, h + 1);
  if (S >= 8) { streetLampHD(pc, x, y, h, on, dir); return; }
  const dot = (c, px, py, dx, dy, w, k, col) => rawDot(c, px, py, dir > 0 ? dx : S - dx - w, dy, w, k, col);
  const u = S >> 1;
  const pole = ramp('#3b4a5e');
  dot(pc, x, y, -S, -S, 3 * S, S, pole.dark); // zócalo
  dot(pc, x, y, -u, -2 * S, 2 * S, S, pole.mid);
  dot(pc, x, y, 0, -h * S, S, h * S, pole.mid);
  dot(pc, x, y, 0, -h * S, u, h * S, pole.light);
  dot(pc, x, y, S - u, -h * S, u, h * S, pole.dark);
  dot(pc, x, y, -u, -Math.floor(h / 2) * S, 2 * S, u, pole.dark); // collarín
  // brazo en dos tramos
  dot(pc, x, y, S, -h * S - u, u * 2, S, pole.mid);
  dot(pc, x, y, S + u * 2, -h * S - S, S, u * 2, pole.mid);
  // luminaria
  dot(pc, x, y, 2 * S, -(h + 1) * S, 3 * S + u, S, pole.dark);
  dot(pc, x, y, 2 * S + u, -(h + 1) * S, 2 * S, u, pole.light);
  dot(pc, x, y, 2 * S + u, -h * S, 3 * S - u, S, on ? hex('#fde68a') : hex('#dbe4ee'));
  dot(pc, x, y, 3 * S, -h * S, u, u, on ? hex('#ffffff') : SHINE);
  if (on) for (const [dx, dy] of [[S, -h], [6 * S, -h], [3 * S + u, -h + 1]]) dot(pc, x, y, dx, dy * S, u, u, hex('#fcd34d'));
}

/** Farol clásico de parque, con vidrios emplomados y remate. */
export function classicLamp(pc, x, y, h, on) {
  const S = pc.S;
  const u = S >> 1;
  const iron = ramp('#263241');
  if (on) addLamp(pc, x + 0.5, y - h - 1, h + 1);
  if (S >= 8) { classicLampHD(pc, x, y, h, on); return; }
  dot(pc, x, y, -S - u, -S, 4 * S, S, iron.dark);
  dot(pc, x, y, -S, -2 * S, 3 * S, S, iron.mid);
  dot(pc, x, y, -u, -3 * S, 2 * S, S, iron.mid);
  dot(pc, x, y, 0, -h * S, S, h * S, iron.mid);
  dot(pc, x, y, 0, -h * S, u, h * S, iron.light);
  for (const k of [0.35, 0.8]) dot(pc, x, y, -u, -Math.round(h * k) * S, 2 * S, u, iron.light);
  dot(pc, x, y, -S, -h * S, 3 * S, u, iron.dark);
  // farol: tres vidrios entre montantes
  dot(pc, x, y, -S, -(h + 3) * S, 3 * S, 3 * S, on ? hex('#fde68a') : hex('#cbd5e1'));
  dot(pc, x, y, -S, -(h + 3) * S, u, 3 * S, iron.mid);
  dot(pc, x, y, u, -(h + 3) * S, u, 3 * S, iron.dark);
  dot(pc, x, y, 2 * S - u, -(h + 3) * S, u, 3 * S, iron.mid);
  dot(pc, x, y, -u, -(h + 3) * S + u, u, u, on ? hex('#ffffff') : SHINE);
  dot(pc, x, y, -S - u, -(h + 4) * S, 4 * S, S, iron.dark);
  dot(pc, x, y, -u, -(h + 4) * S - u, 2 * S, u, iron.light);
  dot(pc, x, y, 0, -(h + 5) * S, S, S, iron.mid);
  if (on) for (const dx of [-2 * S, 2 * S + u]) dot(pc, x, y, dx, -(h + 2) * S, u * 2, u * 2, hex('#fef3c7'));
}

/** Tablones de un asiento o respaldo: sombreado para la tapa o las caras de la madera. */
export const slats = (wood, gap) => (u, v, z) => {
  const t = (gap === 'z' ? z / 1.1 : (u + v) / 0.028);
  const f = t - Math.floor(t);
  return f < 0.22 ? shade(wood.dark, 0.85) : f > 0.8 ? wood.light : wood.mid;
};

/**
 * Lona de una sombrilla de cuatro paños a gajos, con faldón. `p(df, dl, z)` da el punto (u, v, z)
 * a partir de la separación al mástil; `z` es la altura del pico y `hs` media anchura.
 */
export function parasolTop(body, p, front, z, hs, c0, c1 = c0, snowAt = () => false) {
  const low = z - 2.2;
  const uAxis = front === 'u';
  const apex = p(0, 0, z);
  const c = [p(-hs, -hs, low), p(-hs, hs, low), p(hs, hs, low), p(hs, -hs, low)];
  const [pu, pv] = apex;
  const panel = (a, b, tone, alongU) => body.surface([a, b, apex], (u, v, zz, x, y) => {
    if (snowAt(x, y, 1, 11)) return [238, 244, 251, 255];
    const w = Math.max(0.02, Math.max(Math.abs(u - pu), Math.abs(v - pv))); // gajos que convergen en el pico
    const k = ((alongU ? u - pu : v - pv) / w + 1) * 2;
    return (Math.floor(k) % 2 ? c1 : c0)[tone];
  });
  // paños del fondo y después los que miran al espectador
  panel(c[0], c[1], 'dark', !uAxis);
  panel(c[0], c[3], 'dark', uAxis);
  panel(c[1], c[2], uAxis ? 'light' : 'mid', uAxis);
  panel(c[2], c[3], uAxis ? 'mid' : 'light', !uAxis);
  const skirt = (a, b, tone) => body.surface([a, b, [b[0], b[1], low - 0.9], [a[0], a[1], low - 0.9]], (u, v) => (Math.floor((u + v) * 16 / 1.5) % 2 ? c1 : c0)[tone]);
  skirt(c[1], c[2], uAxis ? 'mid' : 'dark');
  skirt(c[2], c[3], uAxis ? 'dark' : 'mid');
}

/** Guirnalda de bombillas que cuelga entre dos puntos (píxeles lógicos): cable fino y bombillas redondas. */
export function bulbString(pc, xa, ya, xb, yb, on) {
  const { S } = pc;
  const len = Math.hypot(xb - xa, yb - ya);
  const n = Math.max(8, Math.round(len * S));
  const point = (t) => [Math.round((xa + (xb - xa) * t) * S) + (S >> 1), Math.round((ya + (yb - ya) * t + 16 * t * (1 - t)) * S) + (S >> 1)];
  for (let i = 0; i <= n; i++) pc.setPhys(...point(i / n), hex('#475569'));
  const bulbs = Math.round(len / 4);
  const glass = hex(on ? '#fde68a' : '#fef9c3');
  for (let b = 1; b < bulbs; b++) {
    const [x, y] = point(b / bulbs);
    pc.setPhys(x, y + 1, hex('#1f2937')); // casquillo
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      if (S > 2 && (i === 0 || i === S - 1) && (j === 0 || j === S - 1)) continue; // redondeada
      pc.setPhys(x + i - (S >> 1), y + j + (S > 1 ? 2 : 0), S > 2 && i === 1 && j === 1 ? hex('#ffffff') : glass);
    }
  }
}
