/**
 * VEHÍCULOS Y PEATONES EN PIXEL ART
 *
 * Figuras pequeñas del tráfico (traffic.js). Los vehículos se construyen con volúmenes en el espacio
 * del juego, así que salen en los cuatro sentidos de marcha sin dibujarlos aparte: utilitario,
 * berlina, compacto, todoterreno, taxi, furgoneta, ranchera, autobús eléctrico, camión de reparto,
 * camión de basura, moto y bici. De noche llevan faros con su haz sobre la calzada y pilotos rojos; en
 * invierno, nieve en el techo.
 *
 * Los peatones se dibujan en pantalla a media resolución de píxel (en Estándar se reducen a la mitad)
 * con tres pasos de marcha, de frente o de espaldas según el sentido: hombre, mujer con bolso, niño,
 * persona mayor con bastón y paseador con perro. Abrigo, bufanda y gorro en invierno; paraguas a
 * algunos en otoño.
 *
 * El origen de cada figura es su punto de apoyo en el suelo (la posición que calcula traffic.js).
 */

import { PixelCanvas, hex, shade, ramp, hash01 } from './pixel-canvas.js';
import { drawFigure, FIG } from './people-art.js';
import { enlarge } from './enlarge.js';
import { toneRamp } from './hi-bit.js';
import { renderCarModel, MODELS } from './car-model.js';

// sentido de marcha: 0 = +u (abajo a la derecha), 1 = +v (abajo a la izquierda), 2 = −u, 3 = −v
export const dirOf = (dx, dy) => (dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3);

/** Tipos de vehículo con su peso en el tráfico, su color fijo (si lo tiene) y su velocidad relativa. */
export const VEHICLES = {
  compact: { w: 18 }, sedan: { w: 20 }, hatch: { w: 16 }, suv: { w: 12 },
  taxi: { w: 6, color: '#facc15' }, van: { w: 7, color: '#f1f5f9' }, pickup: { w: 5 },
  truck: { w: 4, color: '#9ca3af', speed: 0.85 }, bus: { w: 4, color: '#1e3a5f', speed: 0.75 },
  garbage: { w: 2, color: '#2f855a', speed: 0.7 }, moto: { w: 3, speed: 1.1 }, bike: { w: 3, speed: 0.5 },
};
export const WALKERS = { man: 30, woman: 30, child: 12, elder: 12, dog: 16 };

/** Elección ponderada estable a partir de un número en [0, 1). */
export function pick(weights, r) {
  const list = Object.entries(weights).map(([k, v]) => [k, typeof v === 'number' ? v : v.w]);
  let t = r * list.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of list) { if ((t -= w) < 0) return k; }
  return list[list.length - 1][0];
}

const TIRE = hex('#1f2329');
const GLASS = hex('#9fc9e8');
const GLASS_DARK = hex('#3c4a5c');
const LIGHT_ON = hex('#fff3b0');
const LIGHT_OFF = hex('#e8edf2');
const TAIL = hex('#b91c1c');
const TAIL_ON = hex('#ff5a5a');
const SNOW = hex('#f4f8fb');

/** Variantes de carrocería: el mismo tipo y color dan siempre el mismo modelo. */
const VARIANTS = { sedan: ['sedan', 'classic', 'wagon', 'sedan'], hatch: ['hatch', 'sport', 'hatch'] };
const modelFor = (type, color) => {
  const list = VARIANTS[type];
  return list ? list[Math.floor(hash01(parseInt(String(color).slice(1), 16) & 4095, 7, 11) * list.length)] : type;
};

const VW = 40; // lienzo de un vehículo (lógico) y su origen
const VH = 32;
const VOX = 20;
const VOY = 22;

/**
 * Vehículo de tipo `type` en el sentido `dir`.
 * @param {{type:string, dir:number, color?:string, night?:boolean, snow?:boolean, S?:number, seed?:number}} o
 */
export function renderVehicle(o) {
  const S = o.S || 1;
  const type = VEHICLES[o.type] ? o.type : 'sedan';
  if (S >= 2 && MODELS[type]) {
    const color = o.color || VEHICLES[type].color || '#3b82f6';
    return renderCarModel({ type: modelFor(type, color), dir: o.dir, color, night: !!o.night, lights: o.lights, snow: !!o.snow, S });
  }
  const pc = new PixelCanvas(VW, VH, VOX, VOY, S);
  const axis = o.dir % 2 === 0 ? 'u' : 'v';
  const s = o.dir < 2 ? 1 : -1; // el frente apunta a +u/+v (1) o a −u/−v (−1)
  const night = !!o.night;
  const snow = !!o.snow;
  const rp = ramp(o.color || VEHICLES[type].color || '#3b82f6');

  // local (a: a lo largo, positivo hacia el frente; c: de lado) → (u, v)
  const range = (a0, a1, c0, c1) => {
    const [p, q] = [s * a0, s * a1].sort((x, y) => x - y);
    return axis === 'u' ? [p, q, c0, c1] : [c0, c1, p, q];
  };
  const local = (u, v) => (axis === 'u' ? [u * s, v] : [v * s, u]);
  const floor = (a0, a1, c0, c1, col) => {
    const [u0, u1, v0, v1] = range(a0, a1, c0, c1);
    pc.floor(u0, u1, v0, v1, 0, () => col);
  };
  /** Caja con sombreado por cara: `end(a, c, z, front)` para la cara del frente o de atrás y `side(a, c, z)`. */
  const part = (a0, a1, c0, c1, z0, z1, f) => {
    const [u0, u1, v0, v1] = range(a0, a1, c0, c1);
    const wrap = (fn) => (u, v, z, x, y) => { const [a, c] = local(u, v); return fn(a, c, z, x, y); };
    const end = wrap((a, c, z, x, y) => (f.end ? f.end(a, c, z, s > 0, x, y) : rp.dark));
    const side = wrap((a, c, z, x, y) => (f.side ? f.side(a, c, z, x, y) : rp.mid));
    const top = wrap((a, c, z, x, y) => (f.top ? f.top(a, c, z, x, y) : snow && hash01(x, y, 3) < 0.85 ? SNOW : rp.light));
    pc.box(u0, u1, v0, v1, z0, z1, rp, axis === 'u' ? { right: end, left: side, top } : { left: end, right: side, top });
  };
  const wheels = (L, Wd, at = [0.33, -0.33], r = 0.055) => {
    for (const k of at) for (const c of [-Wd / 2 + 0.01, Wd / 2 - 0.035]) part(k * L - r, k * L + r, c, c + 0.025, 0, 1.8, { end: () => TIRE, side: () => TIRE, top: () => TIRE });
  };
  // ---- Detalles de cerca (Alto y Ultra): láminas pegadas a la carrocería que solo pintan lo suyo ----
  const hd = S >= 2;
  const none = () => null;
  const HUB = hex('#cbd5e1');
  /** Pinta `side(a, z)` sobre el costado visible, apenas por fuera de un cuerpo de ancho Wd. */
  const decal = (a0, a1, Wd, z0, z1, side) => part(a0, a1, -Wd / 2 - 0.003, Wd / 2 + 0.003, z0, z1, { end: none, top: none, side: (a, c, z) => side(a, z) });
  /** Ruedas redondas con llanta, tapacubos y paso de rueda. */
  const rims = (L, Wd, at = [0.33, -0.33], R = 1.9) => {
    if (!hd) return;
    for (const k of at) {
      decal(k * L - 0.085, k * L + 0.085, Wd, 0, R * 2 + 0.6, (a, z) => {
        const d = Math.hypot((a - k * L) * 30, z - R * 0.8);
        return d < 0.6 ? TIRE : d < 1.15 ? HUB : d < R ? TIRE : d < R + 0.55 && z > 1 ? shade(rp.dark, 0.65) : null;
      });
    }
  };
  /** Espejos, faros con brillo y tubo de escape. */
  const trim = (L, Wd, mirrorA, z) => {
    if (!hd) return;
    // solo el espejo del lado visible: el del otro lado queda tapado por la carrocería
    part(mirrorA - 0.014, mirrorA + 0.01, Wd / 2 + 0.006, Wd / 2 + 0.024, z, z + 0.9, { end: () => rp.dark, side: () => rp.mid, top: () => rp.light });
    if (s < 0) part(-L / 2 - 0.025, -L / 2, -Wd / 2 + 0.035, -Wd / 2 + 0.06, 1, 1.8, { end: () => hex('#64748b'), side: () => hex('#94a3b8'), top: () => HUB });
  };

  // sombra de contacto y, de noche, el haz de los faros sobre la calzada
  const shadowAndBeam = (L, Wd) => {
    floor(-L / 2 - 0.02, L / 2 + 0.06, -Wd / 2 - 0.02, Wd / 2 + 0.06, [10, 20, 40, 60]);
    if (night) {
      floor(L / 2, L / 2 + 0.4, -Wd / 2, Wd / 2, [255, 236, 170, 70]);
      floor(L / 2 + 0.06, L / 2 + 0.28, -Wd / 2 + 0.04, Wd / 2 - 0.04, [255, 240, 190, 60]);
      floor(-L / 2 - 0.1, -L / 2, -Wd / 2, Wd / 2, [255, 70, 70, 50]);
    }
  };
  // frente y trasera de un coche: faros/pilotos en las esquinas, rejilla y matrícula
  const carEnd = (Wd, zb) => (a, c, z, front) => {
    const edge = Math.abs(c) > Wd / 2 - 0.045;
    if (edge && z > zb - 1) return front ? (night ? LIGHT_ON : hex('#fde68a')) : night ? TAIL_ON : TAIL;
    if (!front && Math.abs(c) < 0.03 && z < 2.2) return hex('#f8fafc'); // matrícula
    if (front && Math.abs(c) < 0.04 && z > zb - 1.2 && z < zb - 0.3) return shade(rp.dark, 0.6); // rejilla
    return rp.dark;
  };
  // cabina: lunas en el frente, atrás y en los lados, con montantes del color de la carrocería
  const cabin = (a0, a1, Wd, zb, zc, pillar = true) => part(a0, a1, -Wd / 2 + 0.02, Wd / 2 - 0.02, zb, zc, {
    end: (a, c, z, front) => (z > zb + 0.4 && z < zc - 0.4 && Math.abs(c) < Wd / 2 - 0.05 ? (front ? GLASS : GLASS_DARK) : rp.dark),
    side: (a, c, z) => {
      if (z < zb + 0.5 || z > zc - 0.5 || a < a0 + 0.025 || a > a1 - 0.025) return rp.mid;
      if (pillar && Math.abs(a - (a0 + a1) / 2) < 0.012) return rp.mid;
      return z > (zb + zc) / 2 ? GLASS : shade(GLASS, 0.85);
    },
  });

  if (type === 'moto' || type === 'bike') {
    const moto = type === 'moto';
    const L = moto ? 0.3 : 0.26;
    shadowAndBeam(L, 0.08);
    const frame = moto ? ramp(o.color || '#dc2626') : ramp('#22c55e');
    const solid = (rp2) => ({ end: () => rp2.dark, side: () => rp2.mid, top: () => rp2.light });
    const tire = { end: () => TIRE, side: () => TIRE, top: () => TIRE };
    part(L / 2 - 0.08, L / 2, -0.012, 0.012, 0, moto ? 2.6 : 2.4, tire);
    part(-L / 2, -L / 2 + 0.08, -0.012, 0.012, 0, moto ? 2.6 : 2.4, tire);
    if (moto) part(-0.09, 0.1, -0.03, 0.03, 1.2, 3, solid(frame)); // depósito y asiento
    else part(-L / 2 + 0.05, L / 2 - 0.05, -0.008, 0.008, 1.6, 2.4, solid(frame)); // cuadro
    const jacket = ramp(moto ? '#1f2937' : '#f97316');
    const helmet = ramp(moto ? '#111827' : '#16a34a');
    part(-0.07, -0.01, -0.03, 0.03, 2.8, 4.6, solid(jacket));
    part(-0.03, 0.03, -0.03, 0.03, 4.4, 5.6, solid(jacket)); // hombros inclinados hacia el manillar
    if (!hd) part(-0.02, 0.04, -0.024, 0.024, 5.6, 7, solid(helmet));
    else {
      // casco redondo con brillo y visera mirando al frente
      const [u, , v] = range(0.01, 0.01, 0, 0);
      const [hx, hy] = pc.project(u, v, 6.5);
      pc.disk(hx, hy, 1, helmet);
      pc.rect(hx - 1, hy + 2, 3, 1, jacket.dark); // cuello
      for (const k of [L / 2 - 0.045, -L / 2 + 0.045]) {
        part(k - 0.065, k + 0.065, -0.015, 0.015, 0, 4, { end: none, top: none, side: (a, c, z) => {
          const dx = (a - k) * 30;
          const d = Math.hypot(dx, z - 1.7);
          if (d > 1.95) return null;
          if (d > 1.25) return TIRE;
          return d < 0.35 || Math.abs(dx) < 0.16 || Math.abs(z - 1.7) < 0.16 ? HUB : hex('#475569');
        } });
      }
      part(L / 2 - 0.07, L / 2 - 0.05, -0.05, 0.05, 3.6, 4, { end: () => TIRE, side: () => TIRE, top: () => hex('#64748b') });
      const front = axis === 'u' ? s : -s; // lado de la pantalla hacia el que mira
      // moto: visera estrecha; bici: la cara al aire
      if (s > 0) {
        const tall = moto ? (S * 3) >> 2 : S;
        for (let j = 0; j < tall; j++) for (let i = 0; i < S; i++) pc.setPhys(hx * S + (front > 0 ? S / 2 + i : S / 2 - 1 - i), hy * S + (moto ? 0 : S >> 1) + j, !moto ? hex('#e0ac85') : j < S / 4 ? hex('#e8f6ff') : GLASS);
      }
      for (let i = 0; i < S / 2; i++) pc.setPhys(hx * S + i, (hy - 1) * S + S / 2, hex('#e2e8f0'));
    }
    if (night && type === 'moto') floor(L / 2 - 0.02, L / 2 + 0.01, -0.01, 0.01, LIGHT_ON);
    return { canvas: pc, ox: VOX, oy: VOY, W: VW, H: VH, S };
  }

  if (type === 'bus') {
    const L = 1.04;
    const Wd = 0.3;
    shadowAndBeam(L, Wd);
    wheels(L, Wd, [0.32, -0.3], 0.07);
    const white = ramp('#eef2f6');
    const doors = [0.3, -0.06];
    part(-L / 2, L / 2, -Wd / 2, Wd / 2, 0.8, 10, {
      side: (a, c, z) => {
        if (doors.some((d) => Math.abs(a - d) < 0.035) && z > 1.4 && z < 8.6) return Math.abs(a - doors.find((d) => Math.abs(a - d) < 0.035)) < 0.004 ? rp.dark : night ? hex('#fde68a') : GLASS_DARK;
        if (z > 5 && z < 8.6) {
          if (frac((a + 0.5) / 0.12) < 0.12) return white.mid;
          return night ? hex('#fde68a') : z > 7 ? GLASS : shade(GLASS, 0.85);
        }
        return z < 4.6 ? rp.mid : white.mid;
      },
      end: (a, c, z, front) => {
        if (front) {
          if (z > 9 && Math.abs(c) < Wd / 2 - 0.05) return night ? hex('#facc15') : hex('#84cc16'); // letrero de destino
          if (z > 4 && z < 8.8 && Math.abs(c) < Wd / 2 - 0.03) return night ? hex('#fde68a') : GLASS;
          if (Math.abs(c) > Wd / 2 - 0.06 && z > 1.8 && z < 3) return night ? LIGHT_ON : LIGHT_OFF;
          return z < 4 ? rp.dark : white.dark;
        }
        if (z > 5.5 && z < 8.5 && Math.abs(c) < Wd / 2 - 0.05) return GLASS_DARK;
        if (Math.abs(c) > Wd / 2 - 0.06 && z > 2 && z < 3.6) return night ? TAIL_ON : TAIL;
        return z < 4.6 ? rp.dark : white.dark;
      },
      top: (a, c, z, x, y) => (snow && hash01(x, y, 3) < 0.85 ? SNOW : white.light),
    });
    if (hd) {
      decal(-L / 2 + 0.02, L / 2 - 0.02, Wd, 4.2, 4.8, (a) => (doors.some((d) => Math.abs(a - d) < 0.037) ? null : hex('#facc15')));
      decal(-L / 2 + 0.03, L / 2 - 0.1, Wd, 5.2, 8.4, (a, z) => {
        if (doors.some((d) => Math.abs(a - d) < 0.05)) return null;
        const seat = Math.floor((a + 0.5) / 0.12);
        const x = (((a + 0.5) / 0.12) % 1) - 0.6;
        if (hash01(seat, 4, 9) > 0.62) return null;
        if (Math.hypot(x * 3.6, z - 6.9) < 0.75) return hex(['#8d5a3b', '#e0ac85', '#2b2118'][seat % 3]);
        return Math.abs(x) < 0.3 && z < 6.3 ? hex(['#334155', '#7c3aed', '#0f766e', '#b91c1c'][seat % 4]) : null;
      });
      rims(L, Wd, [0.32, -0.3], 2.5);
      trim(L, Wd, L / 2 - 0.02, 6.4);
      for (const a of [-0.34, 0.18]) part(a, a + 0.14, -0.07, 0.07, 10, 10.6, { end: () => white.dark, side: (p, c, z) => (frac(p / 0.028) < 0.5 ? white.dark : hex('#64748b')), top: () => (snow ? SNOW : white.mid) });
    }
    // equipos del techo
    part(-0.2, 0.05, -0.08, 0.08, 10, 11, { end: () => white.dark, side: () => white.mid, top: () => (snow ? SNOW : white.light) });
    return { canvas: pc, ox: VOX, oy: VOY, W: VW, H: VH, S };
  }

  if (type === 'truck' || type === 'garbage') {
    const L = 0.82;
    const Wd = 0.28;
    shadowAndBeam(L, Wd);
    wheels(L, Wd, [0.3, -0.18, -0.32], 0.06);
    const cab = type === 'truck' ? ramp('#9ca3af') : rp;
    const cargo = type === 'truck' ? ramp('#f1f5f9') : rp;
    const drawCargo = () => part(-L / 2, L / 2 - 0.24, -Wd / 2, Wd / 2, 1.2, type === 'truck' ? 10 : 8.5, {
      side: (a, c, z) => {
        if (z < 2) return hex('#3b3f46');
        if (type === 'garbage') return frac((a + 1) / 0.1) < 0.12 ? cargo.dark : cargo.mid;
        return cargo.mid;
      },
      end: (a, c, z, front) => (z < 2 ? hex('#3b3f46') : !front && type === 'garbage' && z < 6 ? hex('#22543d') : cargo.dark),
      top: (a, c, z, x, y) => (snow && hash01(x, y, 3) < 0.85 ? SNOW : cargo.light),
    });
    const drawCab = () => part(L / 2 - 0.22, L / 2, -Wd / 2, Wd / 2, 1, 7.2, {
      side: (a, c, z) => (z > 4.4 && z < 6.6 && a > L / 2 - 0.13 ? GLASS : cab.mid),
      end: (a, c, z, front) => {
        if (!front) return cab.dark;
        if (z > 4.2 && z < 6.8 && Math.abs(c) < Wd / 2 - 0.04) return GLASS;
        if (Math.abs(c) > Wd / 2 - 0.06 && z > 1.6 && z < 2.8) return night ? LIGHT_ON : LIGHT_OFF;
        if (Math.abs(c) < 0.08 && z > 2 && z < 3.6) return hex('#2a2f37');
        return cab.dark;
      },
      top: (a, c, z, x, y) => (snow && hash01(x, y, 3) < 0.85 ? SNOW : cab.light),
    });
    // la parte más alejada primero: si va hacia arriba de la pantalla, la cabina queda detrás de la caja
    if (s > 0) { drawCargo(); drawCab(); } else { drawCab(); drawCargo(); }
    if (hd) {
      const top = type === 'truck' ? 10 : 8.5;
      decal(-L / 2 + 0.01, L / 2 - 0.25, Wd, 2.2, top - 0.3, (a, z) => {
        if (frac((a + 1) / 0.1) < 0.07) return cargo.dark;
        if (z > top - 1) return cargo.light;
        return type === 'truck' && z > 5 && z < 6.4 ? hex(a > -0.2 ? '#2563eb' : '#93c5fd') : null;
      });
      decal(L / 2 - 0.22, L / 2 - 0.02, Wd, 2, 4.2, (a, z) => (Math.abs(a - (L / 2 - 0.16)) < 0.006 ? cab.dark : a > L / 2 - 0.14 && a < L / 2 - 0.11 && z > 3.3 && z < 3.8 ? HUB : null));
      rims(L, Wd, [0.3, -0.18, -0.32], 2.3);
      trim(L, Wd, L / 2 - 0.03, 4.8);
      part(L / 2 - 0.235, L / 2 - 0.21, -Wd / 2, -Wd / 2 + 0.03, 6, type === 'truck' ? 12 : 10.5, { end: () => hex('#475569'), side: () => hex('#94a3b8'), top: () => TIRE });
    }
    return { canvas: pc, ox: VOX, oy: VOY, W: VW, H: VH, S };
  }

  // turismos y furgonetas
  const D = {
    compact: { L: 0.4, Wd: 0.22, zb: 3.2, cab: [-0.15, 0.07], zc: 5.6 },
    sedan: { L: 0.52, Wd: 0.24, zb: 3.1, cab: [-0.12, 0.09], zc: 5.5 },
    hatch: { L: 0.46, Wd: 0.23, zb: 3.2, cab: [-0.2, 0.07], zc: 5.8 },
    suv: { L: 0.52, Wd: 0.26, zb: 3.9, cab: [-0.22, 0.1], zc: 7 },
    taxi: { L: 0.52, Wd: 0.24, zb: 3.1, cab: [-0.12, 0.09], zc: 5.5 },
    van: { L: 0.56, Wd: 0.26, zb: 3.3, cab: [-0.28, 0.17], zc: 8.4 },
    pickup: { L: 0.56, Wd: 0.25, zb: 3.6, cab: [-0.02, 0.16], zc: 6.4 },
  }[type];
  const { L, Wd, zb, zc } = D;
  shadowAndBeam(L, Wd);
  wheels(L, Wd);
  part(-L / 2, L / 2, -Wd / 2, Wd / 2, 1, zb, {
    end: carEnd(Wd, zb),
    side: (a, c, z) => (z < 1.6 ? rp.dark : Math.abs(a - (D.cab[0] + D.cab[1]) / 2) < 0.006 && type !== 'van' ? rp.dark : rp.mid),
    top: type === 'pickup'
      ? (a, c, z, x, y) => (a < -0.02 && a > -L / 2 + 0.03 && Math.abs(c) < Wd / 2 - 0.03 ? (snow ? SNOW : hex('#3b3f46')) : snow && hash01(x, y, 3) < 0.85 ? SNOW : rp.light)
      : undefined,
  });
  if (type === 'van') {
    // caja alta: lunas solo en la cabina del conductor
    part(D.cab[0], D.cab[1], -Wd / 2 + 0.01, Wd / 2 - 0.01, zb, zc, {
      end: (a, c, z, front) => (front && z > zb + 0.6 && z < zc - 0.8 && Math.abs(c) < Wd / 2 - 0.04 ? GLASS : rp.dark),
      side: (a, c, z) => (a > D.cab[1] - 0.1 && z > zb + 1.4 && z < zc - 0.9 ? GLASS : rp.mid),
    });
  } else {
    cabin(D.cab[0], D.cab[1], Wd, zb, zc, type !== 'compact');
  }
  if (hd) {
    const [c0, c1] = D.cab;
    const mid = (c0 + c1) / 2;
    decal(-L / 2 + 0.02, L / 2 - 0.02, Wd, 1.7, zb, (a, z) => {
      if (z > zb - 0.35) return rp.light;
      if (type !== 'van' && (Math.abs(a - c1) < 0.006 || Math.abs(a - c0) < 0.006)) return rp.dark;
      if (z > zb - 1.1 && z < zb - 0.65 && (Math.abs(a - mid - 0.035) < 0.018 || Math.abs(a - c0 - 0.035) < 0.018)) return HUB;
      return type === 'taxi' && z < 2.3 && frac(a / 0.05) < 0.5 ? TIRE : null;
    });
    // conductor y reflejo en la luna delantera lateral
    const head = c1 - 0.065;
    decal(mid, c1 - 0.022, Wd - (type === 'van' ? 0.02 : 0.04), zb + 0.5, zc - 0.55, (a, z) => {
      if (type === 'van' && z < zb + 1.4) return null;
      const h = Math.hypot((a - head) * 34, z - (zc - 1.45));
      if (h < 0.72) return z > zc - 1.2 ? hex('#3b2a1d') : hex('#e0ac85');
      if (Math.abs(a - head) < 0.035 && z < zc - 2) return hex('#334155');
      return !night && Math.abs(a - (c1 - 0.035) + (z - zb) * 0.008) < 0.006 ? hex('#e8f6ff') : null;
    });
    rims(L, Wd);
    trim(L, Wd, c1 + 0.01, zb);
  }
  if (type === 'taxi') part(-0.03, 0.03, -0.04, 0.04, zc, zc + 1.4, { end: () => hex('#1f2937'), side: () => hex('#fde047'), top: () => hex('#fef08a') });
  return { canvas: pc, ox: VOX, oy: VOY, W: VW, H: VH, S };
}

const frac = (t) => t - Math.floor(t);

// ---------------------------------------------------------------------------
// Peatones
// ---------------------------------------------------------------------------

const SKIN = ['#f1c7a5', '#e0ac85', '#c68a62', '#8d5a3b', '#f5d6bd'];
const HAIR = ['#2b2118', '#5b3a24', '#a0703f', '#d8b36a', '#1f1f1f', '#8b8b8b'];
const JACKET = ['#334155', '#2563eb', '#16a34a', '#dc2626', '#7c3aed', '#0f766e', '#ea580c', '#64748b'];
const PANTS = ['#1e293b', '#334155', '#1e3a8a', '#44403c'];
const COAT = ['#14532d', '#1e3a8a', '#7f1d1d', '#3f3f46', '#78350f'];
const SCARF = ['#ef4444', '#f59e0b', '#22c55e', '#e11d48'];

/** De cerca, el peatón es la misma figura detallada que la gente de los edificios. */
/** Aspecto de un peatón (el mismo en la calle y dentro de una parcela). */
export function walkerLook(type, seed = 0, style = 0) {
  const pick1 = (list, k) => list[Math.floor(hash01(seed, k, 5) * list.length) % list.length];
  const look = {
    seed: Math.floor(hash01(seed, type.length, 17) * 60), shirt: pick1(style === 1 ? COAT : TOPS, 3), pants: pick1(PANTS, 4), warm: style === 1,
    child: type === 'child', old: type === 'elder',
  };
  if (type === 'man') look.fem = false;
  if (type === 'woman') look.fem = true;
  if (type === 'woman' && style !== 2 && seed % 2) look.carry = 'bag';
  if (type === 'child') look.pack = '#d9542c';
  if (style === 1 && seed % 2) look.hat = '#c0392b';
  return look;
}

/** El peatón de muy cerca: la misma figura al doble. */
function walkerMax(o, S) {
  const v = walkerHD(o, S / 2);
  const pc = new PixelCanvas(v.W, v.H, v.ox, v.oy, S);
  pc.data.set(enlarge(v.canvas.data, v.canvas.pw, v.canvas.ph));
  return { ...v, canvas: pc, S };
}

function walkerHD({ type, seed = 0, frame = 0, dir, style: wear = 0, look: own, run = 0, gaze = null }, S) {
  const style = run && wear === 2 ? 0 : wear; // al huir se cierra el paraguas
  const [W, H, OX, OY] = [18, 14, 9, 12];
  const pc = new PixelCanvas(W, H, OX, OY, S);
  const back = !(dir === 0 || dir === 1 || dir === undefined);
  const mirror = dir === 1 || dir === 2;
  const pick1 = (list, k) => list[Math.floor(hash01(seed, k, 5) * list.length) % list.length];
  const look = { ...(own || walkerLook(type, seed, style)), back, hold: style === 2 };
  const f = frame % WALK_FRAMES;
  const w = W * S;
  const g = gaze ? drawFigure({ ...look, hold: false }, gaze, frame, w) : drawFigure(look, run === 2 ? 'panic6' : run ? 'run6' : 'walk6', f, w);
  const cx = w >> 1;
  const foot = FIG.FOOT;
  if (type === 'elder') { // bastón
    g.line(cx + 9, foot - 13, cx + 9 + (f % 3 === 0 ? 1 : 0), foot - 1, hex('#7a4a2a'));
    g.rect(cx + 7, foot - 14, 3, 1, hex('#5b3520'));
  }
  if (type === 'dog') dogOn(g, cx + 14, foot + (back ? -6 : 1), f, seed);
  if (style === 2) { // paraguas
    const t = toneRamp(hex(pick1(['#d9542c', '#2f6fd0', '#e8a22c', '#334155', '#c2447c'], 9)));
    g.line(cx + 6, 4, cx + 6, foot - (look.child ? 12 : 17), hex('#5b6472'));
    for (let y = 0; y < 7; y++) {
      const r = Math.round(Math.sqrt(1 - ((7 - y) / 8) ** 2) * 12);
      for (let x = -r; x <= r; x++) g.set(cx + 1 + x, 3 + y, t[(x + 20) % 6 === 0 ? 1 : x < -r * 0.3 ? 3 : x > r * 0.45 ? 1 : 2]);
    }
    for (let x = -11; x <= 11; x += 4) g.rect(cx + x, 10, 2, 1, t[1]);
    g.rect(cx + 1, 2, 1, 1, t[4]);
  }
  g.ink();
  const x0 = 0;
  const y0 = OY * S - foot;
  const rx = type === 'child' ? 6 : 8;
  for (let j = -4; j <= 1; j++) for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / (rx / 2)) ** 2 <= 1) pc.setPhys(cx + i, OY * S + j, [10, 20, 40, 70]);
  const at = (i) => (mirror ? w - 1 - i : i);
  for (const [i, j, c] of g.aa) if (pc.getPhys(at(i), y0 + j)[3] === 0) pc.setPhys(x0 + at(i), y0 + j, [c[0], c[1], c[2], 115]);
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const c = g.cells[j * g.w + i];
    if (c) pc.setPhys(x0 + at(i), y0 + j, c);
  }
  return { canvas: pc, ox: OX, oy: OY, W, H, S };
}

/** Perro con correa, trotando al lado. */
function dogOn(g, x, y, f, seed) {
  const t = toneRamp(hex(['#b07a45', '#e9e2d2', '#4a3a30', '#d8a860'][seed % 4]));
  const s = [2, 1, 0, -2, -1, 0][f];
  for (const [lx, off, c] of [[-4, -s, t[1]], [3, s, t[1]], [-5, s, t[2]], [2, -s, t[2]]]) {
    g.rect(x + lx, y - 5, 2, 2, c);
    g.rect(x + lx + Math.sign(off), y - 3, 2, 2, c);
  }
  g.rect(x - 5, y - 9, 10, 4, t[2]);
  g.rect(x - 5, y - 9, 9, 1, t[3]);
  g.rect(x - 4, y - 6, 9, 1, t[1]);
  g.line(x - 6, y - 10, x - 7, y - 12 - (f % 2), t[2]); // cola
  g.oval(x + 6, y - 11, 2.8, 2.8, t[2]);
  g.rect(x + 8, y - 11, 3, 2, t[3]);
  g.rect(x + 10, y - 11, 1, 1, hex('#1b2030'));
  g.rect(x + 4, y - 14, 2, 4, t[1]); // oreja
  g.set(x + 7, y - 12, hex('#1b2030'));
  g.rect(x + 3, y - 9, 2, 2, hex('#dc3b32')); // collar
  g.line(x + 2, y - 10, x - 7, y - 15, hex('#dc3b32'));
}

const TOPS = ['#d9542c', '#2f6fd0', '#e8a22c', '#c2447c', '#3f9a63', '#7c5cc4', '#e9e4d8', '#0f766e', '#8c2f39', '#475569'];

/** Fotogramas del ciclo de marcha y avance del pie cercano en cada uno (el lejano va al revés). */
export const WALK_FRAMES = 6;
const STRIDE = [2, 1, 0, -2, -1, 0];

/**
 * Peatón de tipo `type` (man, woman, child, elder, dog) en el sentido `dir`, paso `frame` (0–5).
 * `style`: 0 normal, 1 de invierno (abrigo, bufanda y gorro), 2 con paraguas.
 */
export function renderWalker(o) {
  const S = o.S || 1;
  const type = WALKERS[o.type] ? o.type : 'man';
  if (S >= 8) return walkerMax({ ...o, type }, S);
  if (S >= 4) return walkerHD({ ...o, type }, S);
  if (o.gaze) o = { ...o, frame: 0 }; // de lejos, parado
  const seed = o.seed || 0;
  const frame = (o.frame || 0) % WALK_FRAMES;
  const style = o.style || 0;
  const front = o.dir === 0 || o.dir === 1; // de frente al bajar por la pantalla
  const mirror = o.dir === 1 || o.dir === 2; // mirando a la izquierda
  const W = 14;
  const H = 14;
  const OX = 7;
  const OY = 12;
  const pc = new PixelCanvas(W, H, OX, OY, S);
  const C = (list, k) => hex(list[Math.floor(hash01(seed, k, 5) * list.length) % list.length]);
  const skin = C(SKIN, 1);
  const hair = type === 'elder' ? hex('#d1d5db') : C(HAIR, 2);
  const top = style === 1 ? C(COAT, 3) : C(JACKET, 3);
  const pants = C(PANTS, 4);
  const shoe = hex('#1f2937');

  // figura en medios píxeles: x de −12 a 11, y hacia arriba desde los pies (0)
  const g = new Map();
  const put = (x, y, c) => g.set(`${mirror ? -1 - x : x},${y}`, c);
  const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c); };
  const child = type === 'child';
  const k = child ? 0.75 : 1;
  const legH = Math.round(5 * k);
  const bodyH = Math.round(5 * k);
  const lean = type === 'elder' ? 1 : 0; // la persona mayor camina algo encorvada
  // piernas según el paso: apoyo, cruce (el cuerpo sube) y apoyo con la otra pierna
  const stride = STRIDE[frame];
  const bob = stride === 0 ? 1 : 0;
  const leg = (hip, off, lift, c) => {
    for (let y = lift; y < legH + bob; y++) put(hip + (y < lift + 2 ? off : y < 4 ? Math.trunc(off / 2) : 0), y, c);
    put(hip + off, lift, shoe);
  };
  leg(0, -stride, frame === 2 ? 1 : 0, shade(pants, 0.7)); // pierna lejana
  leg(-1, stride, frame === 5 ? 1 : 0, pants);
  // tronco y brazos (con abrigo largo en invierno)
  const y0 = legH + bob;
  const coat = style === 1 && !child ? 2 : 0;
  const tw = child ? 3 : 4;
  const tx = child ? -2 : -2;
  rect(tx + lean, y0 - coat, tw, bodyH + coat, top);
  rect(tx + lean + tw - 1, y0 - coat, 1, bodyH + coat, shade(top, 0.82)); // lado en sombra
  // los brazos se balancean al contrario que las piernas
  const back = stride < 0 ? 1 : 0;
  const fwd = stride > 0 ? 1 : 0;
  rect(tx + lean - 1, y0 + 1 + back, 1, bodyH - 1, shade(top, 0.9));
  rect(tx + lean + tw, y0 + 1 + fwd, 1, bodyH - 1, shade(top, 0.75));
  put(tx + lean - 1 - back, y0 + back, skin);
  put(tx + lean + tw + fwd, y0 + fwd, skin);
  // cabeza: de frente se ve la cara; de espaldas, el pelo
  const hy = y0 + bodyH;
  const hx = (child ? -2 : -2) + lean + (child ? 0 : 0);
  if (style === 1) rect(tx + lean, hy - 1, tw, 1, C(SCARF, 6)); // bufanda
  rect(hx, hy, 3, 3, front ? skin : hair);
  if (front) {
    put(hx + 2, hy + 1, hex('#1f2937')); // ojo hacia donde camina
    rect(hx, hy + 2, 3, 1, hair);
    put(hx, hy + 1, hair);
    if (type === 'woman') rect(hx - 1, hy - 1, 1, 3, hair);
  } else {
    put(hx + 1, hy, skin); // nuca
    if (type === 'woman') rect(hx, hy - 2, 3, 2, hair);
  }
  if (style === 1) rect(hx, hy + 2, 3, 2, C(SCARF, 7)); // gorro
  else rect(hx, hy + 3, 3, 1, hair);
  // complementos
  if (type === 'woman' && style !== 2) { rect(tx + tw + 1, y0, 2, 2, hex('#92400e')); put(tx + tw, y0 + 2, hex('#92400e')); }
  if (type === 'elder') { rect(tx + tw + 2, 0, 1, y0 + 2, hex('#78350f')); }
  if (type === 'dog') {
    const dog = hex('#b07a45');
    const df = frame % 2;
    rect(4, 2, 5, 2, dog);
    rect(8, 3, 2, 2, dog);
    put(9, 4, hex('#7c4f27'));
    put(4, 1 - 0, dog); put(8, 1 - 0, dog);
    if (df) { put(5, 1, dog); put(7, 1, dog); }
    put(3, 4, dog); // cola
    put(tx + tw + 1, y0 + 1, hex('#ef4444'));
    put(tx + tw + 2, y0 + 1, hex('#ef4444'));
    for (let x = tx + tw + 3; x < 8; x++) put(x, Math.max(4, y0 + 1 - (x - tx - tw - 2)), hex('#ef4444')); // correa
  }
  if (style === 2) {
    // paraguas: varilla desde la mano y cúpula sobre la cabeza
    const ux = tx + tw;
    rect(ux, y0 + 1, 1, bodyH + 4, hex('#374151'));
    const cy = hy + 4;
    rect(-5, cy, 9, 1, hex('#475569'));
    rect(-4, cy + 1, 7, 1, hex('#64748b'));
    rect(-2, cy + 2, 3, 1, hex('#94a3b8'));
  }

  // sombra en el suelo
  for (let x = -3; x <= 2; x++) if (!g.has(`${x},0`)) g.set(`${x},-1`, [10, 20, 40, 60]);

  // a píxeles reales: en Alto y Ultra cada medio píxel; en Estándar, por mayoría en bloques de 2×2
  if (S >= 2) {
    const b = S / 2;
    for (const [key, c] of g) {
      const [x, y] = key.split(',').map(Number);
      const px = OX * S + x * b;
      const py = OY * S - (y + 1) * b;
      for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) pc.setPhys(px + i, py + j, c);
    }
    if (S >= 4) {
      // rect de medios píxeles (x espejado si mira a la izquierda) en píxeles reales
      const fine = (x, y, dx, dy, w, h, c) => {
        const gx = mirror ? -1 - x : x;
        const px = OX * S + gx * b + (mirror ? b - dx - w : dx);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pc.setPhys(px + i, OY * S - (y + 1) * b + dy + j, c);
      };
      // volumen: canto claro a la izquierda, sombra a la derecha y abajo
      const edge = [];
      for (let py = 0; py < pc.ph; py++) {
        for (let px = 0; px < pc.pw; px++) {
          const c = pc.getPhys(px, py);
          if (c[3] !== 255) continue;
          const solid = (x, y) => pc.getPhys(x, y)[3] === 255;
          if (!solid(px + 1, py) || !solid(px, py + 1)) edge.push([px, py, shade(c, 0.68)]);
          else if (!solid(px - 1, py) || !solid(px, py - 1)) edge.push([px, py, shade(c, 1.22)]);
        }
      }
      for (const [px, py, c] of edge) pc.setPhys(px, py, c);
      const cx = tx + lean;
      if (front) {
        fine(hx + 2, hy + 1, 0, 0, b, b, skin);
        fine(hx + 1, hy + 1, 0, 0, 1, b, hex('#1f2937'));
        fine(hx + 2, hy + 1, 0, 0, 1, b, hex('#1f2937'));
        fine(hx + 1, hy + 1, 0, -1, b, 1, shade(skin, 0.7)); // cejas
        fine(hx + 1, hy, 0, 0, b, 1, shade(skin, 0.72)); // boca
        fine(cx + 1, y0 + bodyH - 1, 0, 0, b, 1, shade(top, 1.35)); // cuello
        for (let k = 0; k < bodyH - 2; k++) fine(cx + 1, y0 + 1 + k, 0, 0, 1, 1, shade(top, 1.4)); // botones
      } else {
        for (let k = 0; k < 3; k++) fine(hx + k, hy + 2, 0, k % 2, 1, 1, shade(hair, 1.3)); // mechones
        if (type !== 'woman' && style !== 2) { // mochila
          for (let k = 1; k < bodyH - 1; k++) fine(cx + 1, y0 + k, 0, 0, b, b, hex(k === 2 ? '#d97706' : '#92400e'));
        }
      }
      for (let k = 0; k < tw; k++) fine(cx + k, y0, 0, 0, b, 1, hex('#111827')); // cinturón
      fine(stride, frame === 2 ? 1 : 0, 0, 0, b, 1, hex('#94a3b8')); // brillo de los zapatos
      fine(-1 - stride, frame === 5 ? 1 : 0, 0, 0, b, 1, hex('#94a3b8'));
    }
  } else {
    const cells = new Map();
    for (const [key, c] of g) {
      const [x, y] = key.split(',').map(Number);
      const ck = `${Math.floor(x / 2)},${Math.floor(y / 2)}`;
      if (!cells.has(ck)) cells.set(ck, []);
      cells.get(ck).push(c);
    }
    for (const [ck, cs] of cells) {
      const solid = cs.filter((c) => c.length < 4 || c[3] === 255);
      if (!solid.length) continue; // solo sombra: fuera
      const [x, y] = ck.split(',').map(Number);
      pc.setPhys(OX + x, OY - y - 1, solid[0]);
    }
  }
  return { canvas: pc, ox: OX, oy: OY, W, H, S };
}

// ---------------------------------------------------------------------------
// Lo común a los dos motores
// ---------------------------------------------------------------------------

/** Clave de la imagen de un agente del tráfico (las figuras iguales comparten imagen). */
export function agentKey(a, night, look, S) {
  if (a.kind === 'car') return `v|${a.type}|${a.color}|${a.dir}|${night ? (a.state === 'parked' ? 2 : 1) : 0}|${look.snow > 0.4 ? 1 : 0}|${S}`;
  return `w|${a.type}|${a.seed % 8}|${a.dir}|${a.frame}|${walkerStyle(a, look)}|${S}${a.lookKey ? `|${a.lookKey}` : ''}${a.run ? `|r${runOf(a)}` : ''}${a.gaze ? `|${a.gaze}` : ''}`;
}

/** 0 camina, 1 corre, 2 corre con los brazos en alto (con las manos ocupadas, no). */
const runOf = (a) => (!a.run ? 0 : a.arms && !(a.look && a.look.carry) ? 2 : 1);

export const walkerStyle = (a, look) => (look.snow > 0.3 ? 1 : look.tint > 0.5 && a.seed % 3 === 0 ? 2 : 0);

/** Lo que necesita renderVehicle para dibujar un coche del tráfico. */
export const vehicleParams = (a, night, look, S) => ({ type: a.type, dir: a.dir, color: a.color, night, lights: night && a.state !== 'parked', snow: look.snow > 0.4, S });

/** Dibuja un agente del tráfico. */
export function renderAgent(a, night, look, S) {
  if (a.kind === 'car') return renderVehicle(vehicleParams(a, night, look, S));
  return renderWalker(walkerParams(a, look, S));
}

/** Lo que necesita renderWalker para dibujar un peatón del tráfico. */
export const walkerParams = (a, look, S) => ({ type: a.type, seed: a.seed % 8, dir: a.dir, frame: a.frame, style: walkerStyle(a, look), look: a.look, run: runOf(a), gaze: a.gaze || null, S });
