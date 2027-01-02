/**
 * NAVES EN PIXEL ART: el platillo y el chatarrero, volando y derribados
 *
 * Se modelan igual que las criaturas (creature-model.js): volúmenes vistos con la cámara del juego, con el mismo sol
 * y las mismas rampas de cinco tonos. Además llevan cristal (la cúpula), luces que no se oscurecen de noche y un
 * tinte desde abajo cuando el rayo está encendido. Unidades del cuerpo: 22,63 por casilla.
 */

import { PixelCanvas, hex, mix, shade, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';
import { smooth } from './ground-hd.js';
import { SUN } from './car-model.js';
import { K, ell, cap, box, blend, renderCreature } from './creature-model.js';

const KZ = 1.1547;
const TAU = Math.PI * 2;
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const HALF = norm(SUN.map((x, i) => x + [0.612, 0.612, 0.5][i]));
const SHINE = [242, 251, 255];
const INK = [20, 24, 46];
const T = (c) => toneRamp(hex(c));
const wave = (t) => Math.sin(t * TAU);
const polar = (r, t) => [Math.cos(t) * r, Math.sin(t) * r];

// --- formas -----------------------------------------------------------------
const held = (f, ball) => Object.assign(f, { ball });
/** Esfera que encierra una lista de formas. */
function around(list, k = 0) {
  const m = [0, 1, 2].map((i) => list.reduce((s, g) => s + g.ball[i], 0) / list.length);
  return [...m, Math.max(...list.map((g) => Math.hypot(g.ball[0] - m[0], g.ball[1] - m[1], g.ball[2] - m[2]) + g.ball[3])) + k];
}
const join = (k, list) => held(blend(k, list), around(list, k));
const all = (list) => join(0, list);
const part = (id, f) => ({ id, f, ball: f.ball });
/** Cilindro vertical (radio, media altura) y tumbado a lo largo de A. */
const cyl = (x0, y0, z0, r, h, e = 0.5) => held((a, c, z) => {
  const x = Math.hypot(a - x0, c - y0) - r + e;
  const w = Math.abs(z - z0) - h + e;
  return Math.hypot(Math.max(x, 0), Math.max(w, 0)) + Math.min(0, Math.max(x, w)) - e;
}, [x0, y0, z0, Math.hypot(r, h)]);
const pipe = (x0, y0, z0, r, h, e = 0.6) => held((a, c, z) => {
  const x = Math.hypot(z - z0, c - y0) - r + e;
  const w = Math.abs(a - x0) - h + e;
  return Math.hypot(Math.max(x, 0), Math.max(w, 0)) + Math.min(0, Math.max(x, w)) - e;
}, [x0, y0, z0, Math.hypot(r, h)]);
const tor = (x0, y0, z0, r, t) => held((a, c, z) => Math.hypot(Math.hypot(a - x0, c - y0) - r, z - z0) - t, [x0, y0, z0, r + t]);

// ---------------------------------------------------------------------------
// PLATILLO: disco pulido de gajos, aletas y cúpula descentrada con su piloto
// ---------------------------------------------------------------------------

const DISC = {
  cold: T('#8298b8'), steel: T('#b4c3d2'), low: T('#7d93ad'), dark: T('#4d5e78'), coral: T('#ff6b4a'), cream: T('#f0e6c8'), skin: T('#a8d868'), soot: T('#2b3144'),
  lights: ['#ff6b4a', '#ffd24a', '#5dff9b', '#4fd8ff'].map(hex), lens: hex('#d8fffb'), eye: hex('#ffc24a'), visor: hex('#232c48'), tip: hex('#ffe27a'),
};
const LAMPS = 16;

/** `f`: 0…1 del ciclo de luces · `dead`: derribado, sin piloto y con la cúpula rota. */
function saucer(f = 0, dead = false) {
  const P = DISC;
  const D = [-3, -4]; // centro de la cúpula
  const lamps = Array.from({ length: LAMPS }, (_, i) => { const [a, c] = polar(36.3, ((i + 0.5) / LAMPS) * TAU); return ell(a, c, 16, 2, 2, 1.7); });
  const fins = [0, 1, 2].flatMap((i) => {
    const t = ((i + 0.5) / 3) * TAU;
    const [p, q] = [polar(17, t), polar(25, t)];
    return [cap([p[0], p[1], 11], [q[0], q[1], 1.5], 2.2, 1.6), ell(q[0], q[1], 1.2, 3.6, 3.6, 1.5)];
  });
  const nod = wave(f) * 0.6;
  const parts = [
    part('hull', join(3, [ell(0, 0, 16, 38, 38, 5.4), ell(0, 0, 19, 26, 26, 8.4)])),
    part('belly', join(2, [ell(0, 0, 12, 22, 22, 6), cyl(0, 0, 7, 9, 2.6, 1)])),
    part('lens', ell(0, 0, 4.6, 6.4, 6.4, 2)),
    part('fin', all(fins)),
    part('ring', tor(D[0], D[1], 26, 14.6, 1.9)),
    part('lamp', all(lamps)),
    part('desk', join(1, [box(D[0] + 7, D[1], 28.5, 2.4, 6.5, 2.6, 1)])),
  ];
  if (!dead) {
    parts.push(
      part('suit', join(1.5, [ell(D[0] - 1, D[1], 29, 4, 4.6, 5)])),
      part('head', join(2, [ell(D[0] - 0.5, D[1] + nod, 36.5, 5.2, 6.4, 4.8)])),
      part('stalk', all([-1, 1].flatMap((s) => [cap([D[0] - 1, D[1] + nod + s * 2, 40], [D[0] - 1, D[1] + nod + s * 4, 43.2], 0.65), ell(D[0] - 1, D[1] + nod + s * 4.2, 43.8, 1.3, 1.3, 1.3)]))),
    );
  } else parts.push(part('seat', join(1, [box(D[0] - 3, D[1], 29, 1.6, 4, 4, 1), box(D[0], D[1], 27, 3.6, 4, 1.2, 0.8)])));
  const spark = (t, px, py) => dead && hash01(px >> 1, py >> 1, 40 + Math.round(f * 4)) < 0.06;
  return {
    W: 92, H: 84, OY: 56, top: 48, parts,
    material: (t, id, a, c, z) => {
      const r = Math.hypot(a, c);
      const th = (Math.atan2(c, a) / TAU + 1) % 1;
      if (id === 'lamp') {
        const i = Math.floor(th * LAMPS);
        const col = P.lights[i % 4];
        if (dead) return i % 7 === 2 && f < 0.5 ? t.lamp(mix(col, [255, 255, 255], 0.3), 0.6) : shade(col, 0.34); // una que parpadea
        return (i + Math.round(f * 4)) % 4 ? t.lamp(t.n[2] > 0.5 ? mix(col, [255, 255, 255], 0.55) : col) : shade(col, 0.45);
      }
      if (id === 'lens') return dead ? t.tone(P.dark, 1) : t.lamp(P.lens, 2);
      if (id === 'head') {
        const d = D[1] + nod;
        if (a > D[0] + 1 && Math.abs(c - d) < 4.9 && Math.abs(z - 36.7) < 2.3) return Math.hypot(c - d - 2, z - 36.9) < 1.7 || Math.hypot(c - d + 2.3, z - 36.6) < 1.1 ? t.lamp(P.eye, 0.3) : P.visor;
        return t.tone(P.skin, 0.7);
      }
      if (id === 'stalk') return z > 42.4 ? P.tip : t.tone(P.skin);
      if (id === 'suit') return t.tone(P.cream, 0.4, 0.3);
      if (id === 'seat') return t.tone(P.coral, 0.3, -0.4);
      if (id === 'desk') return z > 30.4 ? (spark(t, t.px, t.py) ? t.lamp(P.tip, 0.5) : dead ? P.visor : hash01(Math.floor(a), Math.floor(c), 3) < 0.5 ? P.lights[2] : P.lights[3]) : t.tone(P.dark);
      if (id === 'ring') return t.tone(P.coral, 1);
      if (id === 'fin') return z < 2.6 ? t.tone(P.coral, 1) : t.tone(P.low, 1);
      if (id === 'belly') return Math.abs(r - 15) < 0.8 ? t.tone(P.dark, 0, -1) : t.tone(P.dark, 0.6);
      if (dead) { // hollín alrededor del impacto y un boquete con los cables al aire
        const hit = Math.hypot(a - 20, c - 15, (z - 20) * 0.6) + smooth(a * 0.3 + 30, c * 0.3 + 30, 4) * 7;
        if (hit < 9) return spark(t, t.px, t.py) ? t.lamp(P.tip, 0.8) : hit > 7.4 ? t.tone(P.coral, 0, -0.6) : t.tone(P.soot, 0, -0.6);
        if (hit < 15 || smooth(a * 0.16 + 60, c * 0.16 + 60, 9) > 0.66) return t.tone(P.soot, 0.3, 0.4);
      }
      const g = (th * LAMPS) % 1;
      const seam = (Math.min(g, 1 - g) * r * TAU) / LAMPS;
      if ((r < 35 && r > 15 && seam < 0.28) || Math.abs(r - 31.5) < 0.35) return t.tone(P.dark, 0, 0.3);
      if (r > 31.5 && z > 16) return t.tone(P.low, 1, -0.2);
      if (Math.abs(r - 29.3) < 0.5 && Math.abs(g - 0.5) < 0.05) return t.tone(P.dark, 0, 0.2);
      // gajos alternos y un reflejo ancho: metal pulido
      const sheen = Math.abs(((th * 2 + 0.07) % 1) - 0.5) < 0.06 ? 0.9 : 0;
      return t.tone(t.night ? P.cold : P.steel, 1, (Math.floor(th * LAMPS) % 2 ? 0.22 : -0.22) + sheen);
    },
    glass: [part('dome', ell(D[0], D[1], 26, 14, 14, 20.5))],
    glassPaint: (t, a, c, z) => {
      const v = Math.max(0, t.view);
      if (z < 26.5) return null;
      if (dead) { // solo queda el borde, en picos
        const spike = 29 + Math.abs(((Math.atan2(c - D[1], a - D[0]) * 3.2 + 20) % 2) - 1) * 7;
        if (z > spike) return null;
        if (z > spike - 1.2) return [hex('#dffcff'), 0.9];
      }
      if (v < 0.3) return [hex('#dffcff'), 0.85];
      if (v < 0.5) return [hex('#8fe8f2'), 0.5];
      if (!dead && Math.hypot((a - D[0] + 2) * 0.9, c - D[1] - 8, (z - 39) * 1.1) < 3.4) return [[255, 255, 255], 0.85];
      return [hex('#5fd0e6'), 0.2];
    },
  };
}

// ---------------------------------------------------------------------------
// CHATARRERO: contenedor remendado, cabina-farol, chimeneas, turbinas y pinza
// ---------------------------------------------------------------------------

const JUNK = {
  plates: ['#c76832', '#5b7690', '#6d8aa3', '#4f8f96', '#a85a34', '#9db0c0'].map(T), iron: T('#4e5a70'), dark: T('#2f3646'), brass: T('#d9a760'), red: T('#c94a35'), bot: T('#7f9aa6'), warn: T('#efb81f'), soot: T('#2b2c36'),
  amber: hex('#ffc24a'), warm: hex('#fff0b8'), fan: hex('#8fe8f2'), ember: hex('#ff6b4a'),
};
const PICK = [1, 2, 1, 3, 2, 5, 1, 0]; // qué chapa toca en cada remiendo

function scrap(f = 0, dead = false) {
  const P = JUNK;
  const Z = 36;
  const rob = Math.max(0, wave(f + 0.1)) * 0.6;
  const grab = dead ? 0 : 0.5 + wave(f) * 0.5;
  const arm = [cap([2, 0, Z - 8], [7, -3, Z - 17], 2), cap([7, -3, Z - 17], [0, 0, Z - 25], 1.7)];
  const claw = [0, 1, 2].flatMap((i) => {
    const t = (i / 3) * TAU + 0.5;
    const o = 5.5 - grab * 3;
    const [p, q] = [polar(o, t), polar(o * 0.45, t)];
    return [cap([0, 0, Z - 26], [p[0], p[1], Z - 29.5], 1.3, 1.1), cap([p[0], p[1], Z - 29.5], [q[0], q[1], Z - 34], 1.1, 0.5)];
  });
  const fans = dead ? [[-22, -27], [22, -26]] : [[-20, 22], [-22, -27], [22, -26]]; // la turbina de delante, arrancada
  const parts = [
    part('hull', join(1.5, [box(0, 0, Z, 24, 15, 8.5, 2.5), box(-7, 0, Z + 9, 13, 11, 4, 2)])),
    part('keel', join(2, [box(0, 0, Z - 8, 15, 10, 3, 1.5), cyl(0, 0, Z - 11, 7, 2)])),
    part('tank', all([pipe(-1, -20, Z + 1, 7.5, 14, 2)])),
    part('band', all([-10, -1, 8].map((a) => pipe(a, -20, Z + 1, 8, 1.1, 0.3)))),
    part('cab', join(1, [box(25, 7, Z + 5, 6.5, 7, 6.5, 2)])),
    part('roof', join(1, [box(25, 7, Z + 12.4, 7.8, 8.2, 1.3, 0.8), cyl(25, 7, Z + 14.5, 2.4, 1.6)])),
    part('pipe', all(dead ? [cap([-15, 5, Z + 10], [-15, 5, Z + 16], 2.6), cap([-8, -5, Z + 10], [-8, -5, Z + 19], 2)] : [cap([-15, 5, Z + 10], [-15, 5, Z + 24], 2.6), cap([-15, 5, Z + 24], [-19, 7, Z + 28], 2.6), cap([-8, -5, Z + 10], [-8, -5, Z + 19], 2)])),
    part('fan', all(fans.map(([a, c]) => tor(a, c, Z - 4, 7.4, 2.4)))),
    part('blade', all(fans.map(([a, c]) => ell(a, c, Z - 4.4, 6.2, 6.2, 0.9)))),
    part('strut', all(fans.map(([a, c]) => cap([a, c * 0.6, Z - 3], [a, c * 0.8, Z - 4], 1.5)))),
    part('spot', all([ell(14, 11, Z - 9, 2.6, 2.6, 2.2), ell(14, -11, Z - 9, 2.6, 2.6, 2.2)])),
    part('hatch', cyl(6, 7, Z + 9, 4.6, 1.2)),
  ];
  if (!dead) {
    parts.push(
      part('dish', join(0.5, [cap([5, -7, Z + 8], [5, -7, Z + 17], 0.8), ell(5.6, -6.4, Z + 19.5, 5, 5, 2.2)])),
      part('arm', all(arm)),
      part('claw', all(claw)),
      part('bot', join(0.4, [box(6, 7, Z + 14 + rob, 3, 3.2, 2.9, 0.8), cap([6, 7, Z + 9], [6, 7, Z + 12], 1.6), cap([6, 10, Z + 11], [9, 13, Z + 15 + rob], 0.9)])),
      part('wire', all([cap([6, 7, Z + 17 + rob], [6, 7, Z + 20 + rob], 0.4), ell(6, 7, Z + 20.4 + rob, 1, 1, 1)])),
    );
  }
  return {
    W: 104, H: 104, OY: 72, top: 74, parts,
    material: (t, id, a, c, z) => {
      const { n, px, py } = t;
      const rust = hash01(px >> 1, py >> 1, 12) < 0.07 ? -0.7 : 0;
      const vein = smooth(a * 0.3 + 40, c * 0.3 + z * 0.3 + 40, 8);
      if (id === 'spot') return dead ? t.tone(P.dark) : t.lamp(n[2] < 0.2 ? P.warm : P.amber, 1.2);
      if (id === 'claw' || id === 'band') return t.tone(P.brass, 1);
      if (id === 'arm') return Math.abs(((z * 0.5) % 2) - 1) < 0.25 ? t.tone(P.dark) : t.tone(P.iron, 1);
      if (id === 'wire') return z > Z + 19 ? t.lamp(P.ember, 0.4) : t.tone(P.dark);
      if (id === 'bot') {
        const d = Math.hypot(c - 7, z - Z - 14.3 - rob);
        return n[0] > 0.6 && d < 1.9 ? (d < 1 ? P.warm : t.lamp(P.amber, 0.5)) : t.tone(P.bot, 0.8, rust);
      }
      if (id === 'cab') {
        const s = Math.abs(n[0]) > 0.6 ? c - 7 : a - 25;
        if (Math.abs(n[2]) < 0.5 && Math.abs(z - Z - 5.5) < 4 && Math.abs(s) < 5.2) {
          if (Math.abs(s) < 0.45) return t.tone(P.dark);
          if (dead) return Math.abs((s + z * 0.7 + 60) % 5 - 2.5) < 0.35 ? hex('#c8d6e0') : hex('#232a3a'); // cristal apagado y rajado
          return t.lamp(z > Z + 7 ? hex('#ffe9a0') : P.amber, 0.6);
        }
        return t.tone(P.red, 0.6, rust);
      }
      if (id === 'roof') return t.tone(P.dark, 0.8);
      if (id === 'tank') return vein > 0.74 ? t.tone(P.plates[4], 0, rust) : t.tone(P.plates[3], 1, rust);
      if (id === 'pipe') return z > Z + 21 || vein > 0.6 ? t.tone(P.plates[0], 0.5) : t.tone(P.iron, 1, rust);
      if (id === 'dish') return Math.hypot(a - 5.6, c + 6.4) < 1.4 && z > Z + 19 ? P.amber : t.tone(P.plates[5], 0.6);
      if (id === 'fan') return Math.floor((Math.atan2(c - (c > 0 ? 22 : a > 0 ? -26 : -27), a - (a > 0 ? 22 : c > 0 ? -20 : -22)) * 8) / TAU + 8) % 2 ? t.tone(P.warn, 0.5) : t.tone(P.dark);
      if (id === 'blade') return dead ? t.tone(P.dark, 0.5) : t.lamp(P.fan, 0.35);
      if (id === 'strut' || id === 'keel') return t.tone(P.iron, 0.6, rust);
      if (id === 'hatch') return t.tone(P.dark);
      if (dead) { // costado reventado
        const hit = Math.hypot(a - 10, c - 15, z - Z) + smooth(a * 0.4 + 20, z * 0.4 + 20, 4) * 6;
        if (hit < 8) return hash01(px >> 1, py >> 1, 40 + Math.round(f * 4)) < 0.07 ? t.lamp(P.amber, 0.7) : t.tone(P.soot, 0, -0.5);
        if (hit < 12) return t.tone(P.soot, 0.2, 0.5);
      }
      // chapas remendadas, con su junta y sus remaches
      const side = Math.abs(n[2]) > 0.6 ? 0 : Math.abs(n[0]) > Math.abs(n[1]) ? 1 : 2;
      const w = (side === 0 ? c : z) + 60;
      const row = Math.floor(w / 7.5);
      const u = (side === 1 ? c : a) + row * 4.3 + side * 3 + 60;
      const col = Math.floor(u / 10.5);
      const [du, dw] = [u - col * 10.5, w - row * 7.5];
      if (du < 0.4 || dw < 0.35) return t.tone(P.dark, 0, 0.5);
      if (Math.hypot(Math.min(du, 10.5 - du) - 1.4, Math.min(dw, 7.5 - dw) - 1.3) < 0.42) return t.tone(P.brass, 1, 0.4);
      return vein > 0.74 ? t.tone(P.plates[4], 0, -0.3 + rust) : t.tone(P.plates[PICK[Math.floor(hash01(col, row, 21 + side) * 8)]], 0.6, rust);
    },
  };
}

// ---------------------------------------------------------------------------
// DERRIBADAS: la misma nave, tumbada y hundida en su cráter
// ---------------------------------------------------------------------------

const DIRT = { earth: T('#7a5d42'), burnt: T('#3a3236') };

/** Cráter: borde levantado, fondo quemado y un surco por donde llegó arrastrándose. */
function crater(R, seed) {
  const edge = (a, c) => { const t = Math.atan2(c, a); return R * (0.86 + smooth(Math.cos(t) * 2.2 + 9, Math.sin(t) * 2.2 + 9, seed) * 0.3); };
  const height = (a, c) => { const k = Math.hypot(a, c) / edge(a, c); return k > 1 ? 0 : 5.2 * Math.exp(-(((k - 0.78) / 0.13) ** 2)) * (0.6 + smooth(a * 0.18 + 20, c * 0.18 + 20, seed + 2) * 0.8) + 0.8; };
  return held((a, c, z) => Math.max((z - height(a, c)) * 0.62, Math.hypot(a, c) - edge(a, c)), [0, 0, 0, R * 1.2]);
}

/** Inclina un modelo: lo gira en planta (`yaw`), lo vuelca hacia C (`roll`) alrededor de `pivot` y lo baja `down`. */
function tipped(model, { pivot, yaw, roll, down = 0, size }) {
  const [cy, sy, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
  const into = (a, c, z) => {
    const x = a * cy + c * sy;
    const y = -a * sy + c * cy;
    const w = z + down - pivot;
    return [x, y * cr + w * sr, -y * sr + w * cr + pivot];
  };
  const far = (b) => { // dónde queda la esfera de una pieza
    const w = b[2] - pivot;
    const y = b[1] * cr - w * sr;
    return [b[0] * cy - y * sy, b[0] * sy + y * cy, b[1] * sr + w * cr + pivot - down, b[3]];
  };
  const tip = (p) => part(p.id, held((a, c, z) => p.f(...into(a, c, z)), far(p.ball)));
  return {
    ...model,
    ...size,
    parts: model.parts.map(tip),
    material: (t, id, a, c, z) => model.material(t, id, ...into(a, c, z)),
    glass: model.glass && model.glass.map(tip),
    glassPaint: model.glassPaint && ((t, a, c, z) => model.glassPaint(t, ...into(a, c, z))),
  };
}

/** La misma nave, tumbada y hundida en su cráter. */
function fallen(model, { R, seed, bits, ...pose }) {
  const ship = tipped(model, pose);
  const own = new Set(['floor', 'bit']);
  return {
    ...ship,
    parts: [part('floor', crater(R, seed)), part('bit', all(bits.map(([a, c, r, h]) => box(a, c, h * 0.6, r, r * 0.7, h, 0.3)))), ...ship.parts],
    material: (t, id, a, c, z) => {
      if (!own.has(id)) return ship.material(t, id, a, c, z);
      if (id === 'bit') return t.tone(model.bits[Math.floor(hash01(Math.round(a / 9), Math.round(c / 9), 5) * model.bits.length)], 0.8);
      const k = Math.hypot(a, c) / R + smooth(a * 0.3 + 40, c * 0.3 + 40, seed + 4) * 0.3;
      const grit = hash01(t.px >> 1, t.py >> 1, 2);
      return t.tone(k < 0.94 ? DIRT.burnt : DIRT.earth, 0, grit < 0.14 ? -0.8 : grit > 0.93 ? 0.8 : 0);
    },
  };
}

const withBits = (model, bits) => ({ ...model, bits });
const wrecks = {
  saucerR: (f) => fallen(withBits(saucer(f, true), [DISC.steel, DISC.coral, DISC.low]), { pivot: 16, yaw: 0.5, roll: 0.42, down: 5, R: 44, seed: 3, bits: [[42, 8, 2.6, 1.2], [30, 31, 2, 1.6], [-8, 41, 2.8, 1], [38, -22, 1.8, 1.2]], size: { W: 108, H: 82, OY: 52, top: 56 } }),
  scrapR: (f) => fallen(withBits(scrap(f, true), [...JUNK.plates.slice(0, 4), JUNK.red]), { pivot: 30, yaw: 0.35, roll: 0.3, down: 26, R: 43, seed: 6, bits: [[40, 14, 3.4, 1.2], [24, 33, 2.6, 2], [-4, 40, 3.6, 1.1], [-26, 31, 2.4, 1.8], [37, -20, 2.2, 2.2]], size: { W: 112, H: 92, OY: 60, top: 62 } }),
};

// cayendo: sin luces, rota y vencida hacia un lado
const falling = {
  saucerF: (f) => tipped(saucer(f, true), { pivot: 16, yaw: 0.2, roll: 0.34 + 0.05 * Math.sin(f * TAU), size: { W: 96, H: 96, OY: 64, top: 60 } }),
  scrapF: (f) => tipped(scrap(f, true), { pivot: 30, yaw: 0.15, roll: 0.26 + 0.05 * Math.sin(f * TAU), size: { W: 116, H: 124, OY: 84, top: 84 } }),
};

/** heading: rumbo fijo con el que se dibuja · alt: altura de vuelo en píxeles de mundo · lens: de dónde sale el rayo */
export const SHIPS = {
  saucer: { build: saucer, heading: 1, scale: 0.82, glow: hex('#3ef2e6'), alt: 56, lens: -3, frames: 4 },
  scrap: { build: scrap, heading: 0, scale: 1, glow: hex('#ffc24a'), alt: 51, lens: -15, frames: 4 },
  saucerF: { build: falling.saucerF, heading: 1, scale: 0.82, frames: 2 },
  scrapF: { build: falling.scrapF, heading: 0, scale: 1, frames: 2 },
  saucerR: { build: wrecks.saucerR, heading: 0, scale: 0.82, frames: 2, still: true },
  scrapR: { build: wrecks.scrapR, heading: 0, scale: 0.9, frames: 2, still: true },
};

// ---------------------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------------------

const BLOCK = 4;

/**
 * Imagen de una nave. Devuelve lo mismo que renderCreature.
 * @param {{kind:string, frame:number, beam?:boolean, night?:boolean, S:number}} o
 */
export function renderShip({ kind, frame = 0, beam = false, night = false, S }) {
  const def = SHIPS[kind];
  return renderSolid(def.build(frame / def.frames), def, { beam, night, S });
}

/**
 * Pinta un modelo de piezas macizas: { parts, material, glass?, glassPaint?, W, H, OY, top }.
 * @param {{heading?:number, scale?:number, glow?:number[], still?:boolean}} def `still`: posado en el suelo
 */
export function renderSolid(g, def, { beam = false, night = false, S }) {
  const sc = def.scale || 1;
  const W = Math.ceil((g.W * sc) / 2) * 2;
  const H = Math.ceil(g.H * sc);
  const OX = W / 2;
  const OY = Math.round(g.OY * sc);
  const pc = new PixelCanvas(W, H, OX, OY, S);
  const { pw, ph } = pc;
  const ang = ((def.heading || 0) * Math.PI) / 4;
  const [ca, sa] = [Math.cos(ang), Math.sin(ang)];
  const turned = (v) => [v[0] * ca + v[1] * sa, -v[0] * sa + v[1] * ca, v[2]];
  const sun = turned(SUN);
  const half = turned(HALF);
  const eye = turned([0.612, 0.612, 0.5]);
  const at = (X, Y, z) => {
    const u = ((X / 16 + (Y + z) / 8) / 2) * (K / sc);
    const v = (((Y + z) / 8 - X / 16) / 2) * (K / sc);
    return [u * ca + v * sa, -u * sa + v * ca, (z * KZ) / sc];
  };
  const top = (g.top / KZ) * sc;
  const from0 = at(0, 0, 0);
  const ray = norm(at(0, 0, 1).map((x, i) => x - from0[i]));
  const wide = ((BLOCK * 1.45) / S / 1.41 / sc) * 1.45;
  let hitId = null;
  const near = (set, a, c, z) => {
    let best = Infinity;
    for (const p of set) {
      const b = p.ball;
      const far = Math.sqrt((a - b[0]) ** 2 + (c - b[1]) ** 2 + (z - b[2]) ** 2) - b[3];
      if (far >= best) continue;
      const d = far > 4 ? far : p.f(a, c, z);
      if (d < best) { best = d; hitId = p; }
    }
    return best;
  };
  const lamps = []; // [px, py, color, fuerza]
  const lampAt = new Set();
  const glowing = def.glow && beam ? def.glow : null;
  const t = {
    night, n: null, px: 0, py: 0, view: 0, lit: 0, spec: 0,
    /** Tono de una rampa según la luz que le da, con trama solo en el paso de un tono a otro. */
    tone: (tones, gloss = 0, extra = 0) => {
      const raw = 0.62 + t.n[2] * 0.3 + t.lit * 2.7 + extra + (hash01(t.px >> 1, t.py >> 1, 31) - 0.5) * 0.22;
      const fr = raw - Math.floor(raw);
      const v = Math.floor(raw) + (fr > 0.72 || (fr > 0.5 && (t.px + t.py) % 2) ? 1 : 0);
      let col = tones[Math.max(0, Math.min(4, v))];
      if (t.lit > 0.4 && t.spec * gloss > 0.8) col = mix(col, SHINE, 0.55);
      if (glowing && t.n[2] < 0.05) col = mix(col, glowing, t.n[2] < -0.45 ? 0.5 : 0.28);
      return col;
    },
    lamp: (col, k = 1) => { lamps.push([t.px, t.py, col, k]); lampAt.add(t.py * pw + t.px); return col; },
  };
  /** Recorre el lienzo con unas piezas; `paint` pinta cada punto tocado que no quede detrás de `front`. */
  const pass = (parts, paint, front = null) => {
    const depth = new Float32Array(pw * ph).fill(-1e9);
    const low = def.still ? -0.5 : 0;
    for (let by = 0; by < ph; by += BLOCK) {
      for (let bx = 0; bx < pw; bx += BLOCK) {
        const [X, Y] = [(bx + BLOCK / 2) / S - OX, (by + BLOCK / 2) / S - OY];
        const from = at(X, Y, 0);
        const set = parts.filter(({ ball: b }) => { // las que puede tocar el haz de este bloque
          const [x, y, w] = [b[0] - from[0], b[1] - from[1], b[2] - from[2]];
          const k = x * ray[0] + y * ray[1] + w * ray[2];
          return x * x + y * y + w * w - k * k < (b[3] + wide + 0.5) ** 2;
        });
        if (!set.length) continue;
        let first = top;
        while (first > low) {
          const d = near(set, ...at(X, Y, first)) - wide;
          if (d < 0.3) break;
          first -= d * 0.39 * sc;
        }
        if (first <= low) continue;
        for (let py = by; py < Math.min(ph, by + BLOCK); py++) for (let px = bx; px < Math.min(pw, bx + BLOCK); px++) point(px, py, set, first, low, depth, paint, front);
      }
    }
    return depth;
  };
  function point(px, py, set, first, low, depth, paint, front) {
    const [X, Y] = [(px + 0.5) / S - OX, (py + 0.5) / S - OY];
    let z = first;
    let hit = null;
    for (let i = 0; i < 90 && z > low; i++) {
      const p = at(X, Y, z);
      const d = near(set, ...p);
      if (d < 0.06) { hit = p; break; }
      z -= Math.max(0.05, d * 0.39) * sc;
    }
    if (!hit || (front && front[py * pw + px] > z)) return;
    depth[py * pw + px] = z;
    const [a, c, h] = hit;
    near(set, a, c, h);
    const { id, f } = hitId;
    const e = 0.15;
    const q1 = f(a + e, c - e, h - e); const q2 = f(a - e, c - e, h + e); const q3 = f(a - e, c + e, h - e); const q4 = f(a + e, c + e, h + e);
    const n = norm([q1 - q2 - q3 + q4, q3 + q4 - q1 - q2, q2 + q4 - q1 - q3]);
    const dot = (v) => Math.max(0, n[0] * v[0] + n[1] * v[1] + n[2] * v[2]);
    Object.assign(t, { n, px, py, view: n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2], spec: night ? 0 : dot(half) ** 6, lit: dot(sun) });
    if (front === null && t.lit > 0.1) { // sombra de unas piezas sobre otras
      for (let i = 0, k = 0.9; i < 14 && k < 40; i++) {
        const d = near(g.parts, a + n[0] * 0.5 + sun[0] * k, c + n[1] * 0.5 + sun[1] * k, h + n[2] * 0.5 + sun[2] * k);
        if (d < 0.2) { t.lit *= 0.25; break; }
        k += Math.max(0.7, d);
      }
    }
    if (night) t.lit *= 0.8;
    paint(px, py, id, a, c, h);
  }

  const depth = pass(g.parts, (px, py, id, a, c, z) => pc.setPhys(px, py, g.material(t, id, a, c, z)));
  // contorno: por fuera y entre piezas a distinta profundidad
  const dark = [];
  const rim = [];
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (depth[i] < -1e8 || lampAt.has(i)) continue;
      const side = [x > 0 ? depth[i - 1] : -1e9, x < pw - 1 ? depth[i + 1] : -1e9, y > 0 ? depth[i - pw] : -1e9, y < ph - 1 ? depth[i + pw] : -1e9];
      if (side.some((w) => w < -1e8)) rim.push([x, y]);
      else if (side.some((w) => w - depth[i] > 3.2 * sc)) dark.push([x, y]);
    }
  }
  for (const [x, y] of dark) pc.setPhys(x, y, shade(pc.getPhys(x, y), 0.62));
  for (const [x, y] of rim) pc.setPhys(x, y, mix(shade(pc.getPhys(x, y), 0.42), INK, 0.4));
  if (g.glass) {
    pass(g.glass, (px, py, id, a, c, z) => {
      const q = g.glassPaint(t, a, c, z);
      if (!q) return;
      const under = pc.getPhys(px, py);
      pc.setPhys(px, py, under[3] ? mix(under, q[0], q[1]) : [q[0][0], q[0][1], q[0][2], Math.round(q[1] * 255)]);
    }, depth);
  }
  return { canvas: pc, ox: OX, oy: OY, W, H, S, glow: night ? shine(pc, lamps, def.still ? 0.6 : 1) : null };
}

/** Halo de las luces: se suma por encima de la oscuridad, en bandas y a un píxel por píxel lógico. */
function shine(pc, lamps, power) {
  if (!lamps.length) return null;
  const { S } = pc;
  const M = 10;
  const w = Math.ceil(pc.pw / S) + M * 2;
  const h = Math.ceil(pc.ph / S) + M * 2;
  const sum = new Float32Array(w * h * 3);
  for (const [px, py, col, k] of lamps) {
    const o = ((Math.floor(py / S) + M) * w + Math.floor(px / S) + M) * 3;
    for (let i = 0; i < 3; i++) sum[o + i] += (col[i] * k) / (S * S);
  }
  const out = new Float32Array(w * h * 3);
  const R = 7;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      if (!(sum[o] + sum[o + 1] + sum[o + 2])) continue;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const d = Math.hypot(i, j) / R;
        if (d >= 1 || x + i < 0 || x + i >= w || y + j < 0 || y + j >= h) continue;
        const q = ((y + j) * w + x + i) * 3;
        const f = (1 - d) ** 2 * (d ? 0.16 : 0.5);
        for (let m = 0; m < 3; m++) out[q + m] += sum[o + m] * f;
      }
    }
  }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const peak = Math.max(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]);
    if (peak < 4) continue;
    const band = (Math.floor((Math.min(peak, 150) / 150) * 7 + (((i % w) + Math.floor(i / w)) % 2 ? 0.75 : 0.25)) / 7) * 150 * power; // por escalones, con trama entre uno y otro
    for (let m = 0; m < 3; m++) data[i * 4 + m] = (out[i * 3 + m] / peak) * band;
    data[i * 4 + 3] = band > 2 ? 255 : 0;
  }
  return { data, w, h, margin: M };
}

/** Lo que se mueve por el mapa con imagen propia: criaturas y naves. */
export const renderActor = (o) => (SHIPS[o.kind] ? renderShip(o) : renderCreature(o));
