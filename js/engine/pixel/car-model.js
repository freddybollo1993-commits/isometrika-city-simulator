/**
 * VEHÍCULOS CON CARROCERÍA MODELADA (S ≥ 2)
 *
 * Cada vehículo es un pequeño volumen con perfil propio (capó, parabrisas, techo, maletero), flancos
 * curvos y pasos de rueda. Para cada píxel se busca qué punto de la carrocería se ve desde la cámara y
 * se pinta según su material y la inclinación de la chapa respecto al sol, con pocos tonos: así las
 * curvas, las lunas inclinadas y los brillos salen bien en los cuatro sentidos sin dibujarlos aparte.
 *
 * Medidas en píxeles de mundo: 1 casilla = 22,63 a lo largo del suelo; en altura, 1 = 0,866 de pantalla.
 * A: a lo largo (positivo hacia el morro) · C: de lado (positivo, el flanco visible) · Z: altura.
 */

import { PixelCanvas, hex, mix, shade, hash01 } from './pixel-canvas.js';
import { toneRamp } from './hi-bit.js';

const K = 22.63;
const KZ = 1.1547;
/** Como Math.hypot, que es varias veces más lento y aquí se llama millones de veces. */
const hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
const norm = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); };
export const SUN = norm([-0.3, 0.55, 0.78]); // hacia el sol, en (u, v, altura)
const VIEW = [0.612, 0.612, 0.5];
const HALF = norm(SUN.map((x, i) => x + VIEW[i]));

const TIRE = hex('#1b1f26');
const TIRE_LIT = hex('#343b46');
const RIM = hex('#c9d2dd');
const CHROME = toneRamp(hex('#c3ccd8'));
const PLASTIC = toneRamp(hex('#343a45'));
const GLASS_LOW = hex('#1d2b40');
const GLASS_MID = hex('#3f618a');
const GLASS_SKY = hex('#9ccbec');
const SHINE = hex('#f2fbff');
const SNOW = toneRamp(hex('#e6eef7'));

/**
 * Modelos: HL y HW, media longitud y anchura; belt, altura de la cintura; prof, perfil [posición −1…1, altura];
 * wheels, ejes; r, radio de rueda; posts, montantes; doors, juntas; extras, volúmenes añadidos.
 */
export const MODELS = {
  sedan: { HL: 6.9, HW: 2.85, belt: 3.75, r: 1.4, prof: [[-1, 3.2], [-0.94, 3.8], [-0.64, 4], [-0.38, 5.75], [-0.1, 6.1], [0.12, 6], [0.46, 4], [0.86, 3.5], [1, 2.8]], posts: [-0.13], doors: [-0.42, -0.13, 0.24] },
  hatch: { HL: 6.1, HW: 2.8, belt: 3.75, r: 1.4, prof: [[-1, 3.5], [-0.96, 4.1], [-0.8, 5.6], [-0.55, 6.15], [0.08, 6.1], [0.46, 4], [0.86, 3.5], [1, 2.8]], posts: [-0.2], doors: [-0.52, -0.2, 0.22] },
  compact: { HL: 5.3, HW: 2.75, belt: 3.9, r: 1.35, prof: [[-1, 3.3], [-0.94, 4.4], [-0.72, 6], [-0.35, 6.5], [0.1, 6.4], [0.42, 4.2], [0.82, 3.8], [1, 2.7]], posts: [-0.32], doors: [-0.32, 0.26], roof: '#f4f6f8', round: true },
  suv: { HL: 6.7, HW: 3.05, belt: 4.6, r: 1.7, prof: [[-1, 4.2], [-0.97, 5], [-0.86, 7], [-0.55, 7.4], [0.08, 7.3], [0.38, 5], [0.88, 4.5], [1, 3.6]], posts: [-0.5, -0.13], doors: [-0.45, -0.13, 0.24], clad: true, rails: true },
  sport: { HL: 7, HW: 3, belt: 3.25, r: 1.5, prof: [[-1, 3.3], [-0.92, 3.7], [-0.58, 4], [-0.24, 5.05], [0.02, 5], [0.42, 3.45], [0.84, 2.75], [1, 1.9]], posts: [-0.24], doors: [-0.24, 0.26], spoiler: true, stripe: true },
  classic: { HL: 6.8, HW: 2.85, belt: 4, r: 1.5, prof: [[-1, 2.4], [-0.86, 3.8], [-0.56, 4.3], [-0.4, 5.7], [-0.14, 6.25], [0.1, 6.1], [0.32, 4.4], [0.82, 4.1], [1, 3]], posts: [-0.12], doors: [-0.12, 0.28], chrome: true, roof: '#f6efdf', whitewall: true, round: true },
  wagon: { HL: 7, HW: 2.85, belt: 3.8, r: 1.4, prof: [[-1, 3.4], [-0.96, 4.1], [-0.84, 5.8], [-0.6, 6.05], [0.12, 6], [0.46, 4], [0.86, 3.5], [1, 2.8]], posts: [-0.5, -0.13], doors: [-0.42, -0.13, 0.24], rails: true, luggage: true },
  van: { HL: 8, HW: 3, belt: 4.9, r: 1.5, prof: [[-1, 7.6], [-0.97, 8.4], [0.36, 8.5], [0.5, 8], [0.74, 5.1], [0.93, 4.5], [1, 3.2]], posts: [], doors: [-0.3, 0.24, 0.6], cargo: 0.26, clad: true },
  pickup: { HL: 7.1, HW: 2.95, belt: 4.3, r: 1.65, prof: [[-1, 4], [-0.08, 4], [-0.06, 5.9], [0.06, 6.7], [0.24, 6.6], [0.5, 4.5], [0.9, 4.1], [1, 3.2]], posts: [], doors: [-0.06, 0.32], bed: true, clad: true },
};
MODELS.taxi = { ...MODELS.sedan, sign: true };
MODELS.police = { ...MODELS.sedan, bar: true, livery: 'police' };
MODELS.ambulance = { ...MODELS.van, bar: true, livery: 'ambulance' };
MODELS.truck = { box: true, HL: 9.6, HW: 3.15, wheels: [0.68, -0.42, -0.72], r: 1.6 };
MODELS.dropside = { ...MODELS.truck, open: true };
MODELS.grain = { ...MODELS.truck, open: true, load: '#e4c76b' };
MODELS.tanker = { ...MODELS.truck, tank: true };
MODELS.garbage = { box: true, HL: 9.6, HW: 3.15, wheels: [0.68, -0.36, -0.68], r: 1.6, garbage: true };
MODELS.bus = { coach: true, HL: 11.7, HW: 3.35, wheels: [0.62, -0.58], r: 1.65, top: 11.55 };
MODELS.schoolbus = { coach: true, HL: 10.6, HW: 3.1, wheels: [0.62, -0.58], r: 1.6, top: 9.2, nose: 0.68 };
MODELS.firetruck = { coach: true, HL: 11.2, HW: 3.3, wheels: [0.62, -0.4, -0.66], r: 1.7, top: 9.4, fire: true };

// Maquinaria del campo y de la cantera: piezas propias en `machineSolids`
MODELS.tractor = { machine: 'tractor', span: [-5, 5.7, 3], HL: 6, HW: 3.6, wheels: [], r: 1, top: 9 };
MODELS.tractortrailer = { ...MODELS.tractor, span: [-15.2, 5.7, 2.8], HL: 15.5, trailer: true };
MODELS.combine = { machine: 'combine', span: [-8, 4, 3.4], HL: 9.4, HW: 7.4, wheels: [], r: 1, top: 9 };
MODELS.dumper = { machine: 'dumper', HL: 8, HW: 4, wheels: [], r: 1, top: 7 };
MODELS.mixer = { machine: 'mixer', span: [-8.6, 8.8, 3], HL: 9.4, HW: 3.4, wheels: [], r: 1, top: 8 };
MODELS.logtruck = { machine: 'logs', HL: 9, HW: 3.4, wheels: [], r: 1, top: 7 };
MODELS.excavator = { machine: 'excavator', span: [-5.2, 4, 3.8], HL: 15, HW: 4.6, wheels: [], r: 1, top: 7 };
MODELS.apc = { machine: 'apc', HL: 7.8, HW: 3.5, wheels: [], r: 1, top: 9 };
MODELS.sam = { machine: 'sam', HL: 9, HW: 3.5, wheels: [], r: 1, top: 11 };
MODELS.samup = { ...MODELS.sam, up: true, top: 17 }; // con los tubos apuntando al cielo
// Dos ruedas: la moto sale en tres modelos y la bici en dos, según el color; el conductor va aparte
MODELS.moto = { machine: 'moto', variants: 3, fine: true, span: [-3.3, 3.5, 0.7], HL: 4.2, HW: 1.7, wheels: [], r: 1, top: 6 };
MODELS.bike = { machine: 'bike', variants: 2, fine: true, span: [-3.2, 3.2, 0.4], HL: 4, HW: 1.5, wheels: [], r: 1, top: 6 };
MODELS.heli = { machine: 'heli', HL: 12.6, HW: 3.4, wheels: [], r: 1, top: 9 };

const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)); return Math.max(a, b) + (h * h) / (4 * k); };
const roundBox = (A, C, Z, a0, a1, hw, z0, z1, k = 0.5) => smax(smax(Math.max(a0 - A, A - a1), Math.abs(C) - hw, k), Math.max(z0 - Z, Z - z1), k);

function profileAt(prof, t) {
  if (t <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) {
    if (t <= prof[i][0]) {
      const [x0, y0] = prof[i - 1];
      const [x1, y1] = prof[i];
      return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
    }
  }
  return prof[prof.length - 1][1];
}

const tube = (p, q, r) => (A, C, Z) => {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const w = [A - p[0], C - p[1], Z - p[2]];
  const t = Math.max(0, Math.min(1, (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) - r;
};

/**
 * Piezas de una máquina: { f, tone, gloss?, look? }. `tone` es un color o 'paint' (el de la carrocería);
 * `look(A, C, Z, n, h)` puede devolver un color propio o un número (más claro u oscuro).
 */
function machineSolids(m, o) {
  const list = [];
  const add = (tone, f, look = null, gloss = 0.9) => list.push({ id: 'part', f, tone, look, gloss });
  const slab = (tone, a0, a1, hw, z0, z1, k = 0.4, look = null) => add(tone, (A, C, Z) => roundBox(A, C, Z, a0, a1, hw, z0, z1, k), look);
  /** Pareja de ruedas en A = a, a `c` del centro y de ancho `w`; tacos en la banda y llanta de color. */
  const wheels = (a, c, r, w, rim = '#facc15') => add('#2a2f38', (A, C, Z) => Math.max(hypot(A - a, Z - r) - r, Math.abs(Math.abs(C) - c) - w / 2), (A, C, Z, n) => {
    const d = hypot(A - a, Z - r);
    const ang = Math.atan2(Z - r, A - a);
    if (Math.abs(n[1]) < 0.6) return ((ang * r * 1.1 + Math.abs(C)) % 1.3 + 1.3) % 1.3 < 0.55 ? -0.9 : 0.5;
    if (d < r * 0.16) return hex('#4b5563');
    if (d < r * 0.56) return shade(hex(rim), Z > r ? 1.05 : 0.8);
    return d > r * 0.86 && (ang * 5 % 1 + 1) % 1 < 0.4 ? -0.8 : 0;
  }, 0);
  /** Cabina acristalada con montantes y techo. */
  const cabin = (a0, a1, hw, z0, z1, tone = 'paint') => {
    add('#1f2733', (A, C, Z) => roundBox(A, C, Z, a0, a1, hw, z0, z1, 0.3), (A, C, Z, n, h) => {
      const along = Math.abs(n[1]) > 0.6 ? Math.min(A - a0, a1 - A) : hw - Math.abs(C);
      return along < 0.45 || Z < z0 + 0.6 ? null : h.night && h.lights ? hex('#ffe08a') : h.glass((Z - z0) / (z1 - z0), Math.abs(n[1]) > 0.6 ? A : C);
    });
    slab(tone, a0 - 0.4, a1 + 0.4, hw + 0.3, z1, z1 + 0.8, 0.35);
  };
  const lamp = (a, c, z) => add('#fff6cf', (A, C, Z) => hypot(A - a, Math.abs(C) - c, Z - z) - 0.5, (A, C, Z, n, h) => (h.lights ? hex('#fffbe0') : null));
  const cargo = {
    hay: ['#dcb850', (A, C, Z, n, h) => (h.grain < 0.2 ? -0.9 : h.grain > 0.85 ? 0.7 : Math.abs(((A + 40) % 2.6) - 1.3) < 0.12 ? -1.2 : 0)],
    crates: ['#b27b45', (A, C, Z, n, h) => (n[2] > 0.6 ? hex(['#dc2626', '#f59e0b', '#65a30d', '#ef4444'][Math.floor(h.grain * 4)]) : ((Z * 1.1) % 1 + 1) % 1 < 0.25 ? -1 : 0)],
    gravel: ['#a8adb4', (A, C, Z, n, h) => (h.grain < 0.25 ? -0.9 : h.grain > 0.8 ? 0.8 : 0)],
    sand: ['#dcbd7e', (A, C, Z, n, h) => (h.grain < 0.2 ? -0.5 : 0)],
  };
  /** Rueda fina: neumático, llanta y radios entre los que se ve el suelo. */
  const spoked = (a, r, w, rim, spokes) => {
    add('#1d2026', (A, C, Z) => hypot(hypot(A - a, Z - r) - r + w, C) - w, (A, C, Z) => (hypot(A - a, Z - r) < r - w * 1.45 ? hex(rim) : null), 0);
    add('#aab4c0', (A, C, Z) => Math.max(hypot(A - a, Z - r) - r * 0.16, Math.abs(C) - w * 1.3), null, 1);
    for (let i = 0; i < spokes; i++) { const t = (i / spokes) * Math.PI + 0.3; const [x, y] = [Math.cos(t) * (r - w), Math.sin(t) * (r - w)]; add('#c9d2dd', tube([a - x, 0, r - y], [a + x, 0, r + y], spokes > 3 ? 0.055 : 0.12), null, 0); }
  };
  /** Conductor: cadera, hombros, manos y pies; casco con visera en la moto. */
  const rider = ({ hip, neck, hand, feet, knee, visor, pack }) => {
    for (const c of [-1, 1]) {
      const f = feet[c < 0 ? 0 : 1];
      const k = knee[c < 0 ? 0 : 1];
      add('trousers', tube([hip[0], c * 0.32, hip[1]], [k[0], c * 0.62, k[1]], 0.36), null, 0);
      add('trousers', tube([k[0], c * 0.62, k[1]], [f[0], c * 0.6, f[1]], 0.27), null, 0);
      add('#23262d', tube([f[0] - 0.15, c * 0.62, f[1] - 0.1], [f[0] + 0.5, c * 0.64, f[1] - 0.16], 0.25), null, 0);
      const e = [(neck[0] + hand[0]) / 2 - 0.1, (neck[1] + hand[1]) / 2 - 0.5];
      add('coat', tube([neck[0] - 0.1, c * 0.6, neck[1] - 0.35], [e[0], c * 0.95, e[1]], 0.28), null, 0);
      add('coat', tube([e[0], c * 0.95, e[1]], [hand[0], c * hand[2], hand[1]], 0.23), null, 0);
      add(visor ? '#23262d' : 'skin', (A, C, Z) => hypot(A - hand[0], C - c * hand[2], Z - hand[1]) - 0.28, null, 0);
    }
    add('coat', (A, C, Z) => { const p = tube([hip[0], 0, hip[1] + 0.25], [neck[0], 0, neck[1] - 0.45], 0.62); return p(A, C * 0.78, Z) * 0.85; }, (A, C, Z, n) => (Math.abs(C) < 0.1 && n[0] > 0.4 ? -1 : Math.abs((Z - hip[1]) / (neck[1] - hip[1]) - 0.55) < 0.07 && visor ? hex('#e8edf2') : null), 0.3);
    add('skin', tube([neck[0], 0, neck[1] - 0.4], [neck[0] + 0.15, 0, neck[1] + 0.4], 0.27), null, 0);
    const [ha, hz] = [neck[0] + 0.28, neck[1] + 0.85];
    add(visor ? 'helmet' : 'skin', (A, C, Z) => hypot((A - ha) / 1.08, C, Z - hz) - 0.8, visor
      ? (A, C, Z, n, h) => (A - ha > 0.32 && Math.abs(Z - hz - 0.02) < 0.34 ? (h.night ? hex('#22304a') : Z - hz > 0.14 ? hex('#9ccbec') : hex('#20304a')) : Math.abs(C) < 0.16 ? hex('#f4f6f8') : null)
      : (A, C, Z, n) => (A - ha > 0.45 && Math.abs(Math.abs(C) - 0.3) < 0.13 && Math.abs(Z - hz) < 0.14 ? hex('#2a1c18') : A - ha < -0.1 && Z < hz + 0.3 ? hex('#4a2f20') : null), visor ? 1 : 0);
    if (!visor) add('helmet', (A, C, Z) => Math.max(hypot((A - ha + 0.05) / 1.22, C, Z - hz - 0.12) - 0.86, hz + 0.2 - Z), (A, C) => (((C + 9.18) % 0.46) < 0.16 ? -1.7 : null), 0.9);
    if (pack) add(pack, (A, C, Z) => { const t = (Z - hip[1]) / (neck[1] - hip[1]); return roundBox(A - (neck[0] - hip[0]) * t, C, Z, hip[0] - 1.25, hip[0] - 0.55, 0.6, hip[1] + 0.9, neck[1] - 0.25, 0.3); }, (A, C, Z) => (Math.abs(Z - hip[1] - 1.55) < 0.07 ? -1.4 : null), 0);
  };
  if (m.machine === 'moto') {
    const v = o.variant || 0;
    if (v === 1) { // escúter con baúl de reparto
      for (const a of [-2.1, 2.2]) { spoked(a, 1.05, 0.36, '#c9d2dd', 3); add('#8f99a6', (A, C, Z) => Math.max(hypot(A - a, Z - 1.05) - 0.68, Math.abs(C) - 0.1)); }
      add('paint', (A, C, Z) => roundBox(A, C, Z, -2.9, -0.4, 0.72 - Math.max(0, A + 1) * 0.1, 1.5, 3.1, 0.6), (A, C, Z, n) => (A < -2.55 && Z > 2 && Z < 2.6 ? hex('#e02b2b') : Math.abs(n[1]) > 0.6 && Math.abs(Z - 2.1) < 0.08 ? CHROME[3] : null));
      slab('#31363f', -1, 1.6, 0.66, 0.9, 1.3, 0.15);
      add('paint', (A, C, Z) => roundBox(A - (4.2 - Z) * 0.16, C, Z, 1.2, 1.75, 0.95, 1, 4.3, 0.35), (A, C, Z, n) => (n[0] > 0.4 && Math.abs(C) < 0.16 && Z > 1.6 && Z < 2.6 ? hex('#1f2430') : null));
      add('paint', (A, C, Z) => Math.max(hypot(A - 2.2, Z - 1.05) - 1.38, 1.25 - Z, Math.abs(C) - 0.45));
      slab('#23262d', -2.5, -0.5, 0.6, 3.1, 3.5, 0.3);
      add('#cfd6df', tube([1.5, 0, 4.2], [1.2, 0, 4.9], 0.16)); add('#23262d', tube([1.1, -1.1, 4.95], [1.1, 1.1, 4.95], 0.13), null, 0);
      lamp(1.75, 0, 4.1);
      add('#8fc7e8', (A, C, Z) => roundBox(A + (Z - 5) * 0.35, C, Z, 1.55, 1.68, 0.7, 4.5, 6, 0.15), (A, C, Z) => (Math.abs(C) > 0.58 ? hex('#e6f4fb') : null));
      add('#e8edf2', (A, C, Z) => roundBox(A, C, Z, -3.5, -1.95, 0.95, 3.4, 5.1, 0.25), (A, C, Z, n) => (Math.abs(Z - 4.65) < 0.07 ? -1.6 : Math.abs(n[1]) > 0.6 && hypot(A + 2.7, Z - 4.05) < 0.36 ? hex('#e0392b') : null));
      rider({ hip: [-1, 3.55], neck: [-0.65, 6], hand: [0.95, 4.95, 0.9], feet: [[0.9, 1.5], [0.9, 1.5]], knee: [[0.85, 3.15], [0.85, 3.15]], visor: true });
    } else {
      const sport = v === 2;
      for (const a of [-2.15, 2.35]) { spoked(a, 1.3, 0.34, sport ? '#3b424d' : '#c9d2dd', 3); add('#8f99a6', (A, C, Z) => Math.max(Math.abs(hypot(A - a, Z - 1.3) - 0.5) - 0.12, Math.abs(C) - 0.2)); }
      for (const c of [-0.32, 0.32]) add('#d9c27a', tube([2.35, c, 1.3], [1.45, c, 4.1], 0.13));
      add('#8f99a6', (A, C, Z) => roundBox(A, C, Z, -0.7, 1, 0.55, 1, 2.5, 0.25), (A, C, Z) => (((Z * 4) % 1) < 0.42 ? -1.5 : 0.3)); // motor con aletas
      add('#2a2f38', tube([-2.15, 0.3, 1.3], [-0.3, 0.3, 1.8], 0.2), null, 0);
      add('#cfd6df', tube([0.7, 0.55, 1.15], [-0.9, 0.62, 0.95], 0.17)); add('#aeb8c4', tube([-0.9, 0.66, 1], [-2.9, 0.72, 1.7], 0.28), (A) => (A < -2.75 ? hex('#1b1f26') : null));
      add('paint', (A, C, Z) => (hypot((A - 0.55 - (Z - 3.1) * 0.3) / 1.2, C / 0.66, (Z - 3.1) / 0.72) - 1) * 0.6, (A, C, Z, n) => (Math.abs(n[1]) > 0.55 && Math.abs(Z - 3.1 - (A - 0.5) * 0.15) < 0.1 ? hex('#f4f6f8') : null), 1);
      add('#23262d', (A, C, Z) => roundBox(A, C, Z - Math.max(0, -1.3 - A) * 0.45, -2.2, -0.35, 0.48, 2.75, 3.2, 0.25), null, 0);
      add('paint', tube([-1.4, 0, 3], [-2.8, 0, 3.85], 0.34)); add('#ff4038', (A, C, Z) => hypot(A + 3.1, C, Z - 3.95) - 0.25, (A, C, Z, n, h) => (h.lights ? hex('#ff6a60') : null));
      add('paint', (A, C, Z) => Math.max(Math.abs(hypot(A - 2.35, Z - 1.3) - 1.5) - 0.09, Math.abs(C) - 0.3, 1.9 - Z - (A - 2.35) * 0.4));
      add('#23262d', tube([1.2, -1.05, 4.35], [1.45, 1.05, 4.35], 0.13), null, 0); for (const c of [-1, 1]) add('#aeb8c4', (A, C, Z) => hypot(A - 1.6, (C - c * 1.15) * 0.8, Z - 4.85) - 0.22);
      if (sport) { add('paint', (A, C, Z) => smax(hypot((A - 1.9) / 1.35, C / 0.62, (Z - 3.45) / 0.85) * 0.8 - 0.8, 0, 0.01) * 0.7, (A, C, Z, n) => (n[0] > 0.3 && Z > 3.7 ? hex('#20304a') : null)); add('paint', (A, C, Z) => roundBox(A, C, Z - A * 0.25, 0.1, 1.7, 0.62, 1.1, 2.9, 0.3), (A, C, Z, n) => (Math.abs(n[1]) > 0.6 && Math.abs(Z - 2.2 - A * 0.5) < 0.16 ? hex('#f4f6f8') : null)); } else add('#dfe5ec', (A, C, Z) => hypot(A - 1.75, C, Z - 3.75) - 0.44, (A, C, Z, n, h) => (A > 1.95 ? (h.lights ? hex('#fffbe0') : hex('#ffffff')) : null));
      rider(sport ? { hip: [-1.2, 3.55], neck: [0.35, 5.5], hand: [1.3, 4.4, 0.85], feet: [[-0.9, 1.65], [-0.9, 1.65]], knee: [[0.45, 2.95], [0.45, 2.95]], visor: true } : { hip: [-1, 3.55], neck: [-0.35, 5.95], hand: [1.3, 4.45, 0.9], feet: [[0.1, 1.45], [0.1, 1.45]], knee: [[0.65, 2.95], [0.65, 2.95]], visor: true, pack: '#3b4250' });
    }
  } else if (m.machine === 'bike') {
    const v = o.variant || 0;
    for (const a of [-1.95, 1.95]) spoked(a, 1.35, 0.14, '#9aa5b4', 5);
    const t = (p, q, r = 0.13, tone = 'paint') => add(tone, tube([p[0], p[2] || 0, p[1]], [q[0], q[2] || 0, q[1]], r));
    const [bb, seat, head, rear, fork] = [[-0.25, 1.15], [-0.8, 3.1], [1.25, 3.05], [-1.95, 1.35], [1.95, 1.35]];
    t(bb, seat); t(bb, [1.35, 2.7]); t([-0.72, 2.85], head); t(bb, rear, 0.09); t([-0.72, 2.85], rear, 0.08); t([1.2, 3.35], fork, 0.1, '#c9d2dd');
    add('#aab4c0', (A, C, Z) => Math.max(Math.abs(hypot(A - bb[0], Z - bb[1]) - 0.36) - 0.07, Math.abs(C - 0.15) - 0.06));
    t([-0.25, 1.15, 0.2], [0.3, 0.75, 0.3], 0.07, '#4b5563'); t([-0.25, 1.15, -0.2], [-0.8, 1.55, -0.3], 0.07, '#4b5563');
    add('#23262d', (A, C, Z) => (hypot((A + 0.95) / 0.62, C / (0.34 - Math.max(0, A + 0.9) * 0.2), (Z - 3.35) / 0.16) - 1) * 0.15, null, 0);
    t([1.2, 3.35], [1.1, 3.95], 0.09, '#c9d2dd'); add('#23262d', tube([1.15, -0.85, 4], [1.15, 0.85, 4], 0.1), null, 0);
    for (const a of [-1.95, 1.95]) add('paint', (A, C, Z) => Math.max(Math.abs(hypot(A - a, Z - 1.35) - 1.52) - 0.06, Math.abs(C) - 0.17, 1.7 - Z + (a < 0 ? 0 : 0.2)));
    add('#ff4038', (A, C, Z) => hypot(A + 2.35, C, Z - 3) - 0.17, (A, C, Z, n, h) => (h.lights ? hex('#ff6a60') : null)); lamp(1.6, 0, 3.55);
    if (v === 1) { add('#b98a52', (A, C, Z) => smax(roundBox(A, C, Z, 1.55, 2.75, 0.62, 3, 4.05, 0.15), -Math.max(1.72 - A, A - 2.58, Math.abs(C) - 0.46, 3.3 - Z), 0.05), (A, C, Z) => ((Math.floor(A * 4 + C * 4) + Math.floor(Z * 4)) % 2 ? -0.9 : 0.3), 0); for (const [a, c, col] of [[1.95, -0.2, '#e5533d'], [2.3, 0.2, '#6fae4a']]) add(col, (A, C, Z) => hypot(A - a, C - c, Z - 4) - 0.28, null, 0); }
    rider({ hip: [-0.85, 3.6], neck: [0.05, 5.7], hand: [1.05, 4.1, 0.75], feet: [[-0.8, 1.7], [0.2, 0.95]], knee: [[0.5, 3.1], [0.5, 2.55]], visor: false, pack: v === 1 ? null : '#d9a441' });
  } else if (m.machine === 'tractor') {
    wheels(-2.6, 2.7, 2.7, 1.5);
    wheels(3.9, 2.4, 1.6, 1.1);
    slab('#3b4250', -4, 5, 1.2, 1.6, 3, 0.2);
    slab('paint', 0, 5.7, 1.5, 2.6, 5.4, 0.7, (A, C, Z, n) => {
      if (n[0] > 0.6) return Math.abs(C) < 0.9 && Z > 3 && Z < 4.6 ? (Math.round(Z * 3) % 2 ? hex('#1f2430') : hex('#4b5563')) : null;
      return Math.abs(n[1]) > 0.6 && A > 1 && A < 4.4 && Z < 4.4 && ((A % 0.9) + 0.9) % 0.9 < 0.4 ? -1.6 : null;
    });
    for (const c of [-1, 1]) add('paint', (A, C, Z) => Math.max(roundBox(A, C - c * 2.7, Z, -5, 0.2, 0.85, 4.4, 6, 0.3), 2.95 - hypot(A + 2.6, Z - 2.7)));
    cabin(-4, -0.3, 1.7, 4.8, 9);
    add('#4b5563', tube([2.6, 0.7, 5], [2.6, 0.7, 8], 0.32), null, 0);
    lamp(5.6, 1, 4.6);
    if (m.trailer) {
      const kind = o.load || 'hay';
      add('#3b4250', tube([-4, 0, 2.2], [-7, 0, 2.2], 0.35), null, 0);
      wheels(-11.6, 2.9, 1.5, 1, '#cbd5e1');
      slab('#8a5a2b', -15.2, -6.8, 3, 2.4, 3.6, 0.15, (A, C, Z, n) => (((A + 40) % 1.4) < 0.25 ? -1 : null));
      const [tone, look] = cargo[kind === 'grain' ? 'sand' : kind];
      if (kind === 'grain') {
        // caja metálica con el grano colmado
        add('paint', (A, C, Z) => smax(roundBox(A, C, Z, -15.2, -6.8, 2.7, 3.4, 6.2, 0.2), -Math.max(-14.8 - A, A + 7.2, Math.abs(C) - 2.3, 5 - Z), 0.1), (A, C, Z, n) => (Math.abs(n[1]) > 0.6 && ((A + 40) % 1.7) < 0.3 ? -1 : null));
        add(tone, (A, C, Z) => Math.max(hypot((A + 11) / 1.6, C, (Z - 4.4) * 1.1) - 2.9, Math.abs(C) - 2.35, Math.abs(A + 11) - 3.9, 4.6 - Z) * 0.75, look, 0);
      } else if (kind === 'hay') for (const [a, z] of [[-12.9, 5], [-9.1, 5], [-11, 7.8]]) slab(tone, a - 1.8, a + 1.8, 2.7, z - 1.4, z + 1.4, 0.4, look);
      else for (const [a, z] of [[-13.4, 4.8], [-10.9, 4.8], [-8.4, 4.8], [-12.1, 7]]) slab(tone, a - 1.15, a + 1.15, 2.5, z - 1.2, z + 1, 0.15, look);
    }
  } else if (m.machine === 'combine') {
    wheels(2.4, 3.6, 2.7, 1.8);
    wheels(-5.4, 3, 1.6, 1.1);
    slab('paint', -8, 3.6, 3.2, 2.4, 7.4, 0.9, (A, C, Z, n) => {
      if (Math.abs(n[1]) > 0.6) {
        if (Math.abs(Z - 5) < 0.3) return hex('#fef3c7');
        if (A < -3.4 && A > -6.8 && Z > 5.6 && Z < 6.8) return Math.round(A * 2.4) % 2 ? hex('#1f2430') : -0.6;
        return Math.abs(A + 2.4) < 0.12 || Math.abs(A - 0.6) < 0.12 ? -1.2 : null;
      }
      return null;
    });
    slab('#e4c76b', -5.6, -0.8, 2.5, 7.2, 8, 0.5, (A, C, Z, n, h) => (h.grain < 0.3 ? -0.8 : h.grain > 0.85 ? 0.6 : null));
    cabin(1, 4.4, 2, 6, 9.6);
    add('#cbd5e1', tube([-1, 3, 8.2], [-6.6, 4.4, 9.4], 0.5));
    slab('#3b4250', 3.4, 6.2, 1.6, 1.6, 4, 0.3);
    slab('#eab308', 5.6, 7, 7.2, 0.7, 3.2, 0.2, (A, C, Z, n) => (n[2] > 0.6 || Math.abs(((C + 40) % 2) - 1) < 0.85 ? null : -1.2));
    add('#eab308', (A, C, Z) => Math.max(Math.abs(hypot(A - 7.7, Z - 2.7) - 1.35) - 0.3, Math.abs(C) - 7), (A, C) => (((C + 40) % 1.5) < 0.4 ? hex('#5b6472') : null)); // molinete
  } else if (m.machine === 'apc') {
    // blindado de ocho ruedas: casco con proa inclinada, torreta y cañón
    for (const a of [5.1, 1.8, -1.8, -5.1]) wheels(a, 2.9, 1.5, 1.1, '#5b6472');
    add('paint', (A, C, Z) => smax(roundBox(A, C, Z, -7.6, 7.6, 3.4, 1.9, 5.8, 0.5), (A - 7.6) * 0.5 + (Z - 3.4) * 0.8, 0.4), (A, C, Z, n, h) => {
      if (Math.abs(n[1]) > 0.6) {
        if (Math.abs(Z - 3.9) < 0.14) return -1.2;
        if (A < -0.6 && A > -3.4 && Z > 4.2 && Z < 5.2) return Math.abs(A + 2) < 0.15 ? -1.2 : -0.5; // portón
        if (A > 3.4 && A < 4.6 && Z > 4.5 && Z < 5.1) return hex('#1f2733'); // mirilla
      }
      if (n[0] > 0.3 && Math.abs(C) > 0.5 && Math.abs(C) < 2.1 && Z > 4.4 && Z < 5.1) return h.night && h.lights ? hex('#ffe08a') : hex('#1f2733');
      return Math.sin(A * 0.9 + C * 0.5) + Math.sin(Z * 1.3 - A * 0.5 + 2) > 1.05 ? shade(hex('#5d683a'), n[2] > 0.6 ? 1.15 : 0.9) : null; // camuflaje
    }, 0.4);
    slab('paint', -2.8, 1.8, 1.8, 5.6, 7.6, 0.7, (A, C, Z, n) => (n[2] > 0.6 && hypot(A + 1.4, C) < 0.75 ? -1.2 : null));
    add('#333a28', tube([1.4, 0, 6.8], [7.4, 0, 7.3], 0.38), null, 0);
    add('#333a28', tube([6.7, 0, 7.24], [7.5, 0, 7.3], 0.6), null, 0);
    add('#6b7280', tube([-2.4, -1.2, 7.4], [-2.9, -1.2, 9], 0.16), null, 0);
    lamp(7.2, 2.6, 3.2);
  } else if (m.machine === 'sam') {
    // camión antiaéreo: cabina blindada, mesa giratoria con cuatro tubos y un radar plano tras la cabina
    for (const a of [5.9, -3.4, -6.6]) wheels(a, 2.8, 1.65, 1.2, '#5b6472');
    slab('#3b4250', -8.8, 8, 1.9, 1.8, 3.4, 0.2);
    slab('paint', 3.6, 8.8, 3.3, 1.9, 5.2, 0.7, (A, C, Z, n) => (n[0] > 0.6 && Math.abs(C) < 1.7 && Z > 2.5 && Z < 4.3 ? (Math.round(Z * 3) % 2 ? hex('#1f2430') : hex('#6b7280')) : null));
    cabin(4, 7.8, 2.8, 5.2, 8);
    slab('paint', -8.8, 2.6, 3.3, 3.2, 4.3, 0.3, (A, C, Z, n) => (Math.abs(n[1]) > 0.6 && ((A + C + Z + 60) % 1.8) < 0.9 && Z < 3.9 ? hex('#f0b323') : null)); // franja de peligro
    for (const c of [-1, 1]) if (m.up) for (const a of [-8, 1.4]) add('#4b5563', tube([a, c * 3, 3.4], [a, c * 4.2, 0.5], 0.4), null, 0); // gatos de apoyo
    add('#4b5563', (A, C, Z) => Math.max(hypot(A + 3.4, C) - 2.1, Math.abs(Z - 4.9) - 0.7), null, 0.5);
    const t = m.up ? 0.85 : 0.1; // inclinación de los tubos
    const [ca, sa] = [Math.cos(t), Math.sin(t)];
    const at = (a, c, z) => [-6.6 + a * ca - z * sa, c, 6 + a * sa + z * ca];
    for (const c of [-1, 1]) add('#4b5563', tube([-4, c * 1.5, 5.2], at(5, c * 1.5, 0), 0.42), null, 0.4);
    for (const c of [-1.35, 1.35]) for (const z of [0.7, 3]) add('paint', (A, C, Z) => {
      const [x, w] = [A + 6.6, Z - 6];
      const [l, h] = [x * ca + w * sa, -x * sa + w * ca];
      return smax(smax(Math.max(-1.6 - l, l - 8.6), Math.abs(C - c) - 1.15, 0.3), Math.abs(h - z) - 1.05, 0.3);
    }, (A, C, Z) => {
      const l = (A + 6.6) * ca + (Z - 6) * sa;
      const h = -(A + 6.6) * sa + (Z - 6) * ca;
      if (l > 8.35) { const d = hypot(C - c, h - z); return d < 0.42 ? hex('#f6f2e6') : d < 0.85 ? hex('#d6453a') : hex('#1f2430'); } // la ojiva asoma por la boca
      if (Math.abs(l - 7.4) < 0.3) return hex('#f0b323');
      return Math.abs(((l + 20) % 2.4) - 1.2) < 0.12 ? -1 : null;
    });
    add('#6b7280', tube([2.9, 1.9, 4.2], [2.9, 1.9, 8.6], 0.3), null, 0);
    add('#aeb9c4', (A, C, Z) => smax(smax(Math.abs(A - 2.9) - 0.35, Math.abs(C - 1.4) - 1.7, 0.2), Math.abs(Z - 9.4) - 1.2, 0.2), (A, C, Z, n) => (Math.abs(n[0]) > 0.6 && (((C + 20) % 0.9) < 0.18 || ((Z + 20) % 0.9) < 0.18) ? -1.1 : null), 1);
    lamp(8.7, 2.4, 3.4);
  } else if (m.machine === 'heli') {
    // cabina acristalada, cola con su deriva, patines y mástil; el rotor va aparte (squad-art.js)
    add('paint', (A, C, Z) => (hypot((A - 0.6) / 5.4, C / 2.3, (Z - 4.6) / 2.4) - 1) * 2, (A, C, Z, n, h) => {
      if (A > 2.2 && Z > 4) return Math.abs(C) < 0.16 || Math.abs(A - 3.2) < 0.14 ? hex('#1f2733') : h.glass((Z - 4) / 2.6, A);
      if (Math.abs(n[1]) > 0.5 && A > -1.6 && A < 1.4 && Z > 3.2 && Z < 5.8) return A < -1.35 || A > 1.15 || Z > 5.55 ? -1.1 : hex('#262c33'); // portón abierto
      return n[2] < -0.2 ? -0.6 : null;
    });
    add('paint', tube([-3.4, 0, 5.2], [-11.4, 0, 6.2], 0.78), (A) => (Math.abs(A + 8.6) < 0.4 ? hex('#f2c230') : null));
    slab('paint', -12.3, -10.8, 0.3, 5.8, 9, 0.2);
    slab('paint', -10.6, -9.4, 2, 6, 6.4, 0.1);
    slab('#3b4250', -1.6, 1.8, 1.1, 6.6, 7.7, 0.4);
    add('#2b313b', tube([0.2, 0, 7.4], [0.2, 0, 8.6], 0.35), null, 0);
    for (const c of [-1, 1]) {
      add('#2b313b', tube([-3, c * 2.1, 1], [3.8, c * 2.1, 1], 0.28), null, 0);
      for (const a of [-1.4, 2]) add('#2b313b', tube([a, c * 2.1, 1], [a, c * 1.2, 2.8], 0.2), null, 0);
      add('#4b5563', tube([-0.6, c * 2.7, 3.4], [2, c * 2.7, 3.4], 0.55), (A) => (A > 1.7 ? hex('#1f2430') : null), 0); // lanzacohetes
    }
  } else if (m.machine === 'dumper') {
    wheels(4.4, 2.9, 2.1, 1.6, '#e5e7eb');
    wheels(-3.8, 2.9, 2.1, 1.8, '#e5e7eb');
    slab('#3b4250', -6.4, 7, 1.7, 2, 3.4, 0.2);
    slab('paint', 2.4, 7.7, 3.4, 3, 5, 0.6, (A, C, Z, n) => (n[0] > 0.6 && Math.abs(C) < 1.7 && Z < 4.6 ? (Math.round(Z * 3) % 2 ? hex('#1f2430') : hex('#6b7280')) : null));
    cabin(2.8, 6, 1.7, 4.8, 8);
    // caja con la trasera levantada y visera sobre la cabina
    add('paint', (A, C, Z) => smax(smax(roundBox(A, C, Z, -8, 2.2, 3.8, 3.4, 7.6, 0.3), (4.1 - Z) * 0.8 - (A + 8) * 0.24 + 0.6, 0.2), -Math.max(-7.6 - A, A - 1.8, Math.abs(C) - 3.4, 6.2 - Z), 0.1),
      (A, C, Z, n) => (Math.abs(n[1]) > 0.6 && ((A + 40) % 2.2) < 0.4 ? -1 : n[2] > 0.6 && Z < 7 ? hex('#4b5563') : null));
    if (o.load !== 'empty') { const [tone, look] = cargo[o.load || 'gravel']; add(tone, (A, C, Z) => Math.max(hypot((A + 2.9) / 1.5, C, (Z - 5.4) * 1.1) - 3.1, Math.abs(C) - 3.3, 5.5 - Z) * 0.8, look, 0); }
    lamp(7.6, 2.5, 4.2);
  } else if (m.machine === 'logs') {
    wheels(6, 2.6, 1.6, 1.1, '#e5e7eb');
    wheels(-3.4, 2.6, 1.6, 1.1, '#e5e7eb');
    wheels(-6.6, 2.6, 1.6, 1.1, '#e5e7eb');
    slab('#3b4250', -8.6, 8, 1.8, 1.7, 3, 0.2);
    slab('paint', 4, 8.8, 3, 1.8, 5, 0.7, (A, C, Z, n) => (n[0] > 0.6 && Math.abs(C) < 1.6 && Z > 2.4 && Z < 4.2 ? (Math.round(Z * 3) % 2 ? hex('#1f2430') : hex('#6b7280')) : null));
    cabin(4.3, 7.8, 2.5, 5, 8);
    for (const [c, z] of [[-2, 4.2], [0, 4.2], [2, 4.2], [-1, 5.9], [1, 5.9], [0, 7.6]]) add('#8a5a2b', (A, C, Z) => Math.max(hypot(C - c, Z - z) - 1, Math.abs(A + 2.7) - 6), (A, C, Z, n, h) => {
      if (Math.abs(n[0]) > 0.6) { const d = hypot(C - c, Z - z); return hex(d > 0.8 ? '#7a4f25' : d > 0.45 ? '#e3c48f' : '#c99a5b'); }
      return h.grain < 0.24 ? -1 : null;
    }, 0);
    for (const a of [-7.6, 2.4]) add('#4b5563', (A, C, Z) => Math.max(Math.abs(A - a) - 0.3, Math.abs(Math.abs(C) - 3) - 0.25, Z - 6.4, 2 - Z), null, 0);
    lamp(8.7, 2.2, 3.4);
  } else if (m.machine === 'mixer') {
    // hormigonera: cuba inclinada con su espiral, tolva atrás y canaleta de vertido
    for (const a of [6, -3.6, -6.6]) wheels(a, 2.6, 1.6, 1.1, '#e5e7eb');
    slab('#3b4250', -8.6, 8, 1.8, 1.7, 3, 0.2);
    slab('paint', 4, 8.8, 3, 1.8, 5, 0.7, (A, C, Z, n) => (n[0] > 0.6 && Math.abs(C) < 1.6 && Z > 2.4 && Z < 4.2 ? (Math.round(Z * 3) % 2 ? hex('#1f2430') : hex('#6b7280')) : null));
    cabin(4.3, 7.8, 2.5, 5, 8);
    const [q0, q1] = [[3.4, 5.2], [-7.4, 7.4]];
    const len = hypot(q1[0] - q0[0], q1[1] - q0[1]);
    const [da, dz] = [(q1[0] - q0[0]) / len, (q1[1] - q0[1]) / len];
    const along = (A, Z) => (A - q0[0]) * da + (Z - q0[1]) * dz;
    add('#eef1f5', (A, C, Z) => {
      const t = along(A, Z);
      const k = t / len;
      const r = k < 0.42 ? 2 + 1.3 * Math.sin((Math.max(0, k) / 0.42) * Math.PI / 2) : 3.3 - 1.9 * ((k - 0.42) / 0.58) ** 1.5;
      return Math.max(hypot(C, (A - q0[0]) * -dz + (Z - q0[1]) * da) - r, -t, t - len) * 0.8;
    }, (A, C, Z) => {
      const ang = Math.atan2(C, (A - q0[0]) * -dz + (Z - q0[1]) * da) / (Math.PI * 2);
      return (((along(A, Z) / 4.4 + ang) % 1) + 1) % 1 < 0.3 ? hex('#f07a1f') : null;
    });
    slab('#6b7280', -8.4, -6.4, 1.3, 7.6, 9.2, 0.3);
    add('#94a3b8', tube([-7.6, 0, 5.6], [-9, 1.2, 2.6], 0.6), null, 0);
    for (const c of [-1, 1]) add('#3b4250', tube([-6, c * 1.8, 2.8], [-6.4, c * 1.1, 6], 0.35), null, 0);
    lamp(8.7, 2.2, 3.4);
  } else if (m.machine === 'excavator') {
    for (const c of [-1, 1]) add('#2b313b', (A, C, Z) => Math.max(hypot(Math.max(0, Math.abs(A) - 4), Z - 1.5) - 1.5, Math.abs(C - c * 3) - 1.1), (A, C, Z, n) => {
      if (Math.abs(n[1]) > 0.6) { const d = hypot((((A + 41.1) % 2.2) - 1.1), Z - 1.5); return d < 0.75 ? hex('#6b7280') : Math.abs(Z - 1.5) > 1.1 ? 0.8 : null; }
      return ((A + 40) % 1) < 0.4 ? -1 : 0.6;
    }, 0);
    slab('#3b4250', -2, 2, 2, 2.4, 3.4, 0.2);
    slab('paint', -5.2, 3, 3.4, 3.4, 6.6, 0.6, (A, C, Z, n) => (A < -2 && Math.abs(n[1]) > 0.6 && Z > 4.2 && Z < 5.8 ? (Math.round(A * 2.4) % 2 ? hex('#1f2430') : -0.5) : A < -4.6 && Z < 4.6 ? ((C + Z + 40) % 1.6 < 0.8 ? hex('#1f2430') : null) : null));
    cabin(-0.8, 3, 1.4, 6, 9.6);
    add('paint', tube([2.4, 1.6, 6], [6.6, 1.6, 11], 0.95));
    add('paint', tube([6.6, 1.6, 11], [9.6, 1.6, 11.2], 0.9));
    add('paint', tube([9.4, 1.6, 11.4], [12.4, 1.6, 5], 0.75));
    add('#cbd5e1', tube([4, 1.6, 6.2], [7.6, 1.6, 10], 0.36));
    add('#4b5563', (A, C, Z) => Math.max(roundBox(A, C - 1.6, Z, 10.4, 14, 1.8, 2.4, 5.4, 0.4), (A - 13.6) * 0.6 + (Z - 4) * 0.7), (A, C, Z) => (Z < 3 && ((C + 40) % 1.2) < 0.5 ? hex('#e5e7eb') : null));
  }
  return { list, wheels: [] };
}

/** Volúmenes del vehículo: cada uno con su función de distancia aproximada y su nombre de material. */
function solidsOf(m, o) {
  if (m.machine) return machineSolids(m, o);
  const axles = m.wheels || [0.63, -0.62];
  const wheels = axles.map((t) => t * m.HL);
  const { HL, HW, r } = m;
  const arch = (A, C, Z, f, depth = 1.1) => {
    if (Math.abs(C) < HW - depth) return f;
    let d = Infinity;
    for (const w of wheels) d = Math.min(d, hypot(A - w, Z - r) - r - 0.38);
    return Math.max(f, -d);
  };
  const list = [{
    id: 'wheel',
    f: (A, C, Z) => {
      let d = Infinity;
      for (const w of wheels) d = Math.min(d, hypot(A - w, Z - r) - r);
      return Math.max(d, Math.abs(C) - HW + 0.1, HW - 1.25 - Math.abs(C));
    },
  }];
  if (m.box) {
    // camión: bastidor, caja y cabina con morro inclinado
    const split = 0.36 * HL;
    list.push({ id: 'chassis', f: (A, C, Z) => arch(A, C, Z, roundBox(A, C, Z, -HL + 0.2, HL - 0.6, HW - 0.35, 1.1, 2.3, 0.2)) });
    if (m.garbage) {
      list.push({ id: 'cargo', f: (A, C, Z) => arch(A, C, Z, smax(roundBox(A, C, Z, -HL + 1.2, split, HW, 2, 9.6, 1.6), (-A - HL * 0.62) * 0.8 + (Z - 7.2) * 0.6, 0.5)) });
      list.push({ id: 'hopper', f: (A, C, Z) => roundBox(A, C, Z, -HL, -HL + 2.6, HW - 0.15, 1.7, 5.4, 0.5) });
    } else if (m.open) {
      const deep = m.load ? 5.6 : 2.9;
      list.push({ id: 'cargo', f: (A, C, Z) => Math.max(roundBox(A, C, Z, -HL, split, HW, 2.2, m.load ? 6.6 : 4.1, 0.2), -Math.max(-HL + 0.3 - A, A - split + 0.3, Math.abs(C) - HW + 0.3, deep - Z)) });
    } else if (m.tank) {
      list.push({ id: 'cargo', f: (A, C, Z) => smax(hypot(C, (Z - 5.3) * 0.95) - HW + 0.1, Math.max(-HL - A, A - split), 0.8) });
    } else list.push({ id: 'cargo', f: (A, C, Z) => roundBox(A, C, Z, -HL, split, HW, 2.3, 11.2, 0.4) });
    list.push({ id: 'cab', f: (A, C, Z) => arch(A, C, Z, smax(roundBox(A, C, Z, split + 0.5, HL, HW - 0.1, 1.2, 8, 0.9), (A - HL) + (Z - 4.6) * 0.3, 0.4)) });
    if (!m.garbage && !m.open && !m.tank) list.push({ id: 'cab', f: (A, C, Z) => Math.max(roundBox(A, C, Z, split + 0.6, HL - 1.2, HW - 0.5, 7.5, 10.2, 0.5), (A - split - 0.6) * 0.62 + (Z - 10.2) * 0.78) });
  } else if (m.coach) {
    const front = m.nose ? m.nose * HL : HL;
    list.push({ id: 'coach', f: (A, C, Z) => arch(A, C, Z, smax(roundBox(A, C, Z, -HL, front, HW, 1, m.top, 0.9), m.nose ? -9 : (A - HL) + (Z - 5) * 0.12, 0.4)) });
    if (m.nose) list.push({ id: 'nose', f: (A, C, Z) => arch(A, C, Z, roundBox(A, C, Z, front - 1, HL, HW - 0.25, 1, 5 - Math.max(0, A - front) * 0.14, 0.9)) });
    if (m.fire) {
      list.push({ id: 'ladder', f: (A, C, Z) => roundBox(A, C, Z, -HL + 0.4, HL * 0.42, 1.25, m.top, m.top + 0.9, 0.1) });
      list.push({ id: 'bar', f: (A, C, Z) => roundBox(A, C, Z, HL * 0.62, HL * 0.76, HW - 0.9, m.top - 0.2, m.top + 1, 0.3) });
    } else if (!m.nose) {
      for (const a of [-0.62, 0.22]) list.push({ id: 'unit', f: (A, C, Z) => roundBox(A, C, Z, a * HL, (a + 0.3) * HL, 1.7, m.top - 0.3, m.top + 0.75, 0.4) });
    }
  } else {
    const nose = m.round ? 0.85 : 0.5;
    const body = (A, C, Z) => {
      const t = Math.abs(A) / HL;
      const n = Math.max(0, (t - 0.7) / 0.3);
      let w = HW - nose * n * n;
      if (Z > m.belt) w -= (Z - m.belt) * (m.cargo ? 0.08 : 0.3);
      else w -= Math.max(0, 1.6 - Z) * 0.22;
      const end = HL - Math.max(0, Math.abs(Z - 2.2) - 0.7) * 0.28;
      let f = smax(smax((Z - profileAt(m.prof, A / HL)) * 0.8, Math.abs(C) - w, 0.55), Math.abs(A) - end, 0.6);
      f = Math.max(f, 0.85 - Z);
      if (m.bed) f = Math.max(f, -Math.max(-HL * 0.93 - A, A + HL * 0.1, Math.abs(C) - HW + 0.5, 2.5 - Z));
      return arch(A, C, Z, f);
    };
    list.push({ id: 'body', f: body });
    list.push({ id: 'mirror', f: (A, C, Z) => roundBox(A, Math.abs(C) - HW - 0.25, Z, 0.27 * HL, 0.27 * HL + 0.6, 0.4, m.belt, m.belt + 0.75, 0.2) });
    const roof = Math.max(...m.prof.map((p) => p[1]));
    if (m.rails) list.push({ id: 'rail', f: (A, C, Z) => roundBox(A, Math.abs(C) - HW + 1.15, Z, -0.7 * HL, 0.02 * HL, 0.14, roof - 0.1, roof + 0.42, 0.05) });
    if (m.luggage) {
      list.push({ id: 'case1', f: (A, C, Z) => roundBox(A, C - 0.5, Z, -0.62 * HL, -0.3 * HL, 0.95, roof + 0.2, roof + 1.7, 0.3) });
      list.push({ id: 'case2', f: (A, C, Z) => roundBox(A, C + 0.1, Z, -0.26 * HL, -0.02 * HL, 1.3, roof + 0.2, roof + 1.2, 0.3) });
    }
    if (m.spoiler) list.push({ id: 'spoiler', f: (A, C, Z) => Math.min(roundBox(A, C, Z, -HL + 0.1, -HL + 1.3, HW - 0.3, 4.75, 5.15, 0.1), roundBox(A, Math.abs(C) - HW + 1, Z, -HL + 0.4, -HL + 0.9, 0.15, 3.4, 4.9, 0.05)) });
    if (m.sign) list.push({ id: 'sign', f: (A, C, Z) => roundBox(A, C, Z, -0.6, 0.6, 1.3, roof - 0.1, roof + 1.35, 0.3) });
    if (m.bar) {
      const at = m.cargo ? 0.3 * HL : 0;
      list.push({ id: 'bar', f: (A, C, Z) => roundBox(A, C, Z, at - 0.55, at + 0.55, HW - 1, roof - 0.1, roof + 1, 0.3) });
    }
  }
  return { list, wheels };
}

/** Ropa de quien va en moto o en bici, distinta según el color del vehículo. */
const riderWear = (k) => {
  const of = (list, d) => toneRamp(hex(list[Math.floor(k / d) % list.length]));
  return { coat: of(['#2f6fb5', '#e07a2f', '#3a9a68', '#c8402f', '#7c5cc4', '#3b4252'], 7), trousers: of(['#39465e', '#5b4a3c', '#2b3240', '#6b7280'], 11), helmet: of(['#e5b52f', '#d9402f', '#eef2f6', '#2f8f86', '#23283a'], 13), skin: of(['#e3b08a', '#c68a62', '#8d5a3b'], 5) };
};

/** Pinta el punto (A, C, Z) de normal n: devuelve el color ya sombreado. */
function material(ctx, id, A, C, Z, n, lit, spec, px, py) {
  const { m, paint, roofPaint, night, snow, wheels } = ctx;
  const { HL, HW, r } = m;
  const t = A / HL;
  const side = Math.abs(n[1]) > 0.6;
  const up = n[2] > 0.62;
  const ends = Math.abs(n[0]) > 0.55 && !up;
  const front = A > 0;
  /** Chapa: medio tono de paso entre cada dos de la rampa y brillo especular. */
  const metal = (tones, gloss = 1, extra = 0) => {
    const v = Math.round((0.95 + lit * 2.45 + extra) * 2) / 2;
    const i = Math.max(0, Math.min(4, Math.floor(v)));
    const col = v % 1 ? mix(tones[i], tones[Math.min(4, i + 1)], 0.5) : tones[i];
    return spec * gloss > 0.93 ? mix(col, SHINE, 0.72) : spec * gloss > 0.84 ? mix(col, SHINE, 0.3) : col;
  };
  const snowy = snow && up && hash01(px >> 1, py >> 1, 3) < 0.9;
  const glass = (k, slant = A) => {
    // cielo reflejado arriba, interior oscuro abajo y dos destellos en diagonal
    if (night) return mix(GLASS_LOW, GLASS_MID, k * 0.4);
    const d = (((slant * 0.9 + Z) % 4.6) + 4.6) % 4.6;
    if (d < 0.5) return mix(GLASS_SKY, SHINE, 0.75);
    if (d > 0.95 && d < 1.2) return GLASS_SKY;
    return k > 0.66 ? GLASS_SKY : k > 0.3 ? mix(GLASS_MID, GLASS_SKY, 0.35) : k > 0.1 ? GLASS_MID : GLASS_LOW;
  };
  /** Interior que se ve por la ventanilla o el parabrisas: volante, asientos y conductor. */
  const seated = (x, z) => {
    const q = hypot(x, (z - 1.15) * 0.95);
    if (q < 0.5) return z > 1.25 || x < -0.28 ? hex(['#2b1d17', '#7a4f2a', '#3d3a40', '#b98a4e'][(ctx.hue >> 2) % 4]) : hex(['#e3b08a', '#c68a62', '#8d5a3b'][ctx.hue % 3]);
    return z < 0.62 && Math.abs(x) < 0.78 ? hex(['#c8553d', '#3f6f9f', '#5f8f5a', '#e0c48a', '#7f5f9f'][(ctx.hue >> 1) % 5]) : null;
  };
  const headlight = () => (ctx.lights ? hex('#fffbe0') : spec > 0.6 || Z > 3.1 ? hex('#ffffff') : hex('#dcecf8'));
  const tail = () => (ctx.lights ? hex('#ff5f57') : hex('#c81e1e'));

  if (id === 'part') {
    const { solid } = ctx;
    const h = { night, lights: ctx.lights, glass, grain: hash01(px, py, 6) };
    const own = solid.look ? solid.look(A, C, Z, n, h) : null;
    if (Array.isArray(own)) return own;
    if (snowy && Z > 4) return SNOW[Math.round(2 + lit)];
    return metal(solid.tone === 'paint' ? paint : ctx.wear[solid.tone] || toneRamp(hex(solid.tone)), solid.gloss, own || 0);
  }
  if (id === 'wheel') {
    if (!side) return Z > r * 1.5 ? TIRE_LIT : TIRE;
    let d = Infinity;
    let ang = 0;
    for (const w of wheels) { const q = hypot(A - w, Z - r); if (q < d) { d = q; ang = Math.atan2(Z - r, A - w); } }
    if (d > r * 0.8) return Z > r && lit > 0.3 ? TIRE_LIT : TIRE;
    if (m.whitewall && d > r * 0.6) return hex('#eef0ee');
    if (d < r * 0.2) return shade(RIM, 0.7);
    if (d > r * 0.7) return Z > r ? shade(RIM, 1.08) : shade(RIM, 0.62); // aro de la llanta
    // radios según el modelo, con el disco de freno detrás
    const k = Math.cos(ang * (m.HL > 9 ? 8 : m.stripe ? 10 : 5) + (m.clad ? 0.6 : 0));
    if (m.HL > 9) return k > 0.72 && d > r * 0.44 ? hex('#3b424d') : d < r * 0.4 ? shade(RIM, 0.82) : RIM;
    return k > 0.1 ? (Z > r - 0.1 ? RIM : shade(RIM, 0.78)) : d > r * 0.32 && d < r * 0.55 ? hex('#77818f') : hex('#2b313b');
  }
  if (id === 'chassis') return metal(PLASTIC, 0);
  if (id === 'rail') return metal(CHROME);
  if (id === 'case1') return metal(toneRamp(hex(Math.abs(Z - 7) < 0.14 ? '#4a2d16' : '#a5622d')), 0);
  if (id === 'case2') return metal(toneRamp(hex('#2f7d74')), 0);
  if (id === 'mirror' || id === 'spoiler') return metal(paint);
  if (id === 'sign') return ends && Math.abs(C) < 0.8 && Z > 6.6 && Z < 7 ? hex('#1f2937') : night ? hex('#fff6c2') : metal(toneRamp(hex('#fde68a')));
  if (id === 'bar') return Math.abs(C) < 0.3 ? hex('#e5e7eb') : C > 0 ? (night ? hex('#ff6b6b') : metal(toneRamp(hex('#dc2626')))) : night ? hex('#7db4ff') : metal(toneRamp(hex('#2563eb')));
  if (id === 'ladder') return snowy ? SNOW[3] : (Math.abs(C) > 0.85 || ((A % 1.1) + 1.1) % 1.1 < 0.35) ? metal(CHROME, 0) : hex('#475569');
  if (id === 'unit') return snowy ? SNOW[3] : side && ((A % 0.6) + 0.6) % 0.6 < 0.25 ? hex('#64748b') : metal(toneRamp(hex('#dbe2ea')), 0);

  const box0 = toneRamp(hex('#eef2f6'));
  if (id === 'cargo' || id === 'hopper') {
    if (snowy) return SNOW[Math.round(2 + lit)];
    if (!m.open && !m.tank && !m.garbage) { // pilotos de gálibo, perfiles y bandas reflectantes
      if (side && Z > 2.55 && Z < 2.95) return Math.floor((A + 40) / 0.9) % 2 ? hex('#e02b2b') : hex('#fbf3d0');
      if (side && Z > 10.5 && Z < 10.95 && ((A + 40.3) % 2.9) < 0.42) return ctx.lights ? hex('#ffc14d') : hex('#f29b2e');
      if (side && (A < -HL + 0.42 || A > 0.36 * HL - 0.42)) return metal(CHROME, 0.4, -0.3);
      if (up && (Math.abs(C) > HW - 0.42 || A < -HL + 0.45 || A > 0.36 * HL - 0.45)) return metal(CHROME, 0.3, -0.2);
      if (up) { const e = ((A + 40) % 1.5) / 1.5; return metal(toneRamp(hex('#e9edf1')), 0, e < 0.1 ? -1.1 : e < 0.18 ? 0.2 : hash01(Math.floor(A * 2.2), Math.floor(C * 1.4), 8) > 0.86 ? -0.5 : 0); }
      if (side) { const d = hypot(A - 2, Z - 6.7); if (d < 1.15) return d > 0.85 ? metal(paint) : Math.abs(A - 2) < 0.14 || Math.abs(Z - 6.95) < 0.12 ? metal(box0) : d < 0.66 ? metal(paint, 0, 0.6) : metal(box0); }
    }
    if (m.open) {
      const inside = Math.abs(C) < HW - 0.2 && A > -HL + 0.2 && A < 0.36 * HL - 0.2;
      if (inside && m.load && Z < 5.9) return metal(toneRamp(hex(m.load)), 0, hash01(px, py, 5) < 0.25 ? -0.8 : 0.2);
      if (inside && Z < 3.2) return ((C % 0.9) + 0.9) % 0.9 < 0.18 ? hex('#4a3420') : hex('#8a6238');
      if (side && ((A % 1.9) + 1.9) % 1.9 < 0.18) return metal(m.load ? CHROME : paint, 0, -1);
      return ends && !front && Z < 3.1 && Math.abs(C) > HW - 0.9 ? tail() : metal(m.load ? CHROME : paint, 0.6);
    }
    if (m.tank) return ((A % 3.6) + 3.6) % 3.6 < 0.24 ? metal(CHROME, 0, -0.9) : Math.abs(Z - 5) < 0.5 && side ? metal(paint, 0.6) : metal(CHROME);
    const box = m.garbage ? paint : toneRamp(hex('#eef2f6'));
    if (id === 'hopper') return ends && Z > 2.4 && Z < 4.6 && Math.abs(C) < HW - 0.7 ? hex('#1f2937') : Z < 2.2 ? (((A + C) % 1.2) + 1.2) % 1.2 < 0.6 ? hex('#facc15') : hex('#1f2937') : metal(box);
    if (side) {
      if (m.garbage) {
        if (((A % 1.7) + 1.7) % 1.7 < 0.28) return metal(box, 0, -0.7);
        const d = hypot(A + 1.6, Z - 5.8);
        return d < 1.5 && d > 0.85 ? hex('#eafff1') : metal(box, 0.8);
      }
      // rótulo: franja del color de la empresa y paquete
      if (Z < 2.9 || Z > 10.7) return metal(box, 0, -0.8);
      const sl = A + (Z - 6) * 0.5;
      if (sl > -4 && sl < 0.2) return metal(paint);
      if (sl > 0.7 && sl < 1.3) return metal(paint);
      return ((A % 2.4) + 2.4) % 2.4 < 0.16 ? metal(box, 0, -0.5) : metal(box);
    }
    if (ends && !front) {
      if (Z < 3.4 && Math.abs(C) > HW - 0.9) return tail();
      return Math.abs(C) < 0.13 || (Math.abs(Math.abs(C) - 0.6) < 0.12 && Z > 4 && Z < 9) ? metal(CHROME, 0, -0.6) : metal(box, 0);
    }
    return ((A % 2.4) + 2.4) % 2.4 < 0.2 ? metal(box, 0, -0.4) : metal(box, 0.6);
  }
  if (id === 'cab') {
    if (snowy) return SNOW[Math.round(2 + lit)];
    const cab = m.garbage ? toneRamp(hex('#eef2f6')) : paint;
    if (ends && front) {
      if (Z > 4.7 && Z < 7.3 && Math.abs(C) < HW - 0.55) return glass((Z - 4.7) / 2.6, C);
      if (Z > 2 && Z < 3.1 && Math.abs(C) > HW - 1.2) return headlight();
      if (Z > 2.9 && Z < 4.2 && Math.abs(C) < 1.6) return Math.round(Z * 3) % 2 ? hex('#1f2430') : metal(CHROME, 0);
      if (Z < 1.9) return metal(PLASTIC);
    }
    if (side && Z > 4.8 && Z < 7.1 && A > 0.55 * HL && A < HL - 0.5 - (Z - 4.8) * 0.32) return glass((Z - 4.8) / 2.3);
    if (side && Z < 7.2 && (Math.abs(A - 0.52 * HL) < 0.1 || Math.abs(A - 0.9 * HL) < 0.1)) return metal(cab, 0, -1);
    if (side && Z > 4 && Z < 4.3 && A > 0.55 * HL && A < 0.62 * HL) return metal(CHROME);
    return metal(cab);
  }
  if (id === 'coach' || id === 'nose') {
    if (snowy) return SNOW[Math.round(2 + lit)];
    const white = toneRamp(hex('#f1f5f8'));
    const z0 = m.fire ? 4.7 : 4.9;
    const z1 = m.top - 1.5;
    const stops = m.fire ? [] : m.nose ? [0.56] : [0.48, -0.1];
    if (id === 'nose') {
      if (ends && front) {
        if (Z > 2.2 && Z < 3.5 && Math.abs(C) > HW - 1.2) return headlight();
        if (Z > 2.2 && Z < 4 && Math.abs(C) < 1.5) return Math.round(Z * 3) % 2 ? hex('#1f2430') : metal(CHROME, 0);
      }
      return Z < 1.8 ? metal(PLASTIC) : metal(paint);
    }
    if (side) {
      for (const s of stops) {
        const d = Math.abs(t - s) * HL;
        if (d < 1.05 && Z > 1.5 && Z < z1 + 0.2) return d < 0.1 || d > 0.92 ? hex('#1f2733') : night ? hex('#ffe9a8') : glass((Z - 2) / (z1 - 2));
      }
      if (m.fire) {
        if (t > 0.5) {
          if (Z > z0 && Z < z1 && t < 0.93 && Math.abs(t - 0.7) > 0.02) return glass((Z - z0) / (z1 - z0));
          if (Math.abs(t - 0.7) < 0.012 || Math.abs(t - 0.5) < 0.014) return metal(paint, 0, -1);
        } else if (Z > 2.6 && Z < m.top - 1 && t > -0.96) {
          const cell = (((A + 40) % 2.9) + 2.9) % 2.9; // persianas de los armarios de material
          return cell < 0.25 ? metal(paint, 0, -0.8) : Math.round(Z * 2.4) % 2 ? metal(CHROME, 0) : metal(CHROME, 0, -0.8);
        }
        if (Z > 1.9 && Z < 2.5) return hex('#fef08a');
        return metal(paint);
      }
      if (Z > z0 && Z < z1 && t > -0.95 && t < (m.nose ? 0.64 : 0.94)) {
        const cell = (((A + 40) % 2.35) + 2.35) % 2.35;
        if (cell < 0.28) return hex('#1f2733');
        if (night) return Z > z1 - 1.2 ? hex('#fff1bd') : hex('#ffdf8a');
        // pasajeros tras el cristal
        const seat = Math.floor((A + 40) / 2.35);
        if (hash01(seat, 4, 9) < 0.55) {
          const q = hypot(cell - 1.35, Z - z0 - 1.35);
          if (q < 0.55) return hex(['#8d5a3b', '#e0ac85', '#c68a62'][seat % 3]);
          if (Math.abs(cell - 1.35) < 0.7 && Z < z0 + 0.8) return hex(['#475569', '#7c3aed', '#0f766e', '#b45309'][seat % 4]);
        }
        return glass((Z - z0) / (z1 - z0));
      }
      if (m.nose) return Math.abs(Z - 3.4) < 0.18 || Math.abs(Z - 4.3) < 0.14 ? hex('#1f2430') : Z < 1.6 ? metal(PLASTIC) : metal(paint);
      if (Math.abs(Z - 4.4) < 0.2) return hex('#facc15');
      if (Z < 1.5) return metal(PLASTIC);
      if (Z < 4.4) { // faldón: registros, pilotos laterales y cartel
        if (A < -1.6 && A > -5.6 && Z > 2 && Z < 4) return Math.abs(Z - 3) > 0.86 || A > -1.75 || A < -5.45 ? hex('#e8edf2') : A < -4.4 ? hex('#ffd23f') : Math.abs(Z - 3.25) < 0.2 && ((A + 40) % 0.7) < 0.48 ? hex('#ffffff') : Math.abs(Z - 2.6) < 0.13 && A < -2.4 ? hex('#ffe3a3') : hex('#e5533d');
        if (Math.abs(Z - 1.9) < 0.16 && ((A + 40) % 3) < 0.4) return hex('#f29b2e');
        return metal(paint, 1, ((A + 40) % 2.35) < 0.13 && Z < 3.9 ? -1 : 0);
      }
      if (Z > z1 + 0.25 && Z < m.top - 0.55 && t > 0.24 && t < 0.42) return ((A * 3 + 30) % 2) < 1.3 ? hex('#ffb020') : hex('#1c1f26'); // letrero del costado
      return metal(white);
    }
    if (ends) {
      if (front) {
        if (!m.fire && !m.nose && Z > m.top - 1.45 && Z < m.top - 0.5 && Math.abs(C) < HW - 0.9) return ((C * 3 + 30) % 2 < 1.3 ? (night ? hex('#ffd23f') : hex('#ffb020')) : hex('#1c1f26')); // letrero de destino
        if (Z > (m.nose ? 5.3 : 4.2) && Z < m.top - 1.7 && Math.abs(C) < HW - 0.45) return Math.abs(C) < 0.1 ? hex('#1f2733') : night && !m.fire ? mix(glass((Z - 4.2) / (m.top - 5.9), C), hex('#ffdf8a'), 0.3) : glass((Z - 4.2) / (m.top - 5.9), C);
        if (Z > 2 && Z < 3.1 && Math.abs(C) > HW - 1.2) return headlight();
        if (m.fire && Z > 2.9 && Z < 3.9 && Math.abs(C) < 1.7) return metal(CHROME, 0, Math.round(Z * 3) % 2 ? -1.4 : 0);
        return Z < 1.7 ? metal(PLASTIC) : metal(m.fire || m.nose || Z < 4.2 ? paint : white);
      }
      if (Z > 5.4 && Z < m.top - 1.6 && Math.abs(C) < HW - 0.8) return glass((Z - 5.4) / 3, C);
      if (Z > 2.2 && Z < 3.9 && Math.abs(C) > HW - 0.8) return tail();
      if (m.fire && Z < 3.6) return (((C + Z) % 1.6) + 1.6) % 1.6 < 0.8 ? hex('#fef08a') : metal(paint, 0);
      return Z < 1.7 ? metal(PLASTIC) : metal(m.fire || m.nose || Z < 4.4 ? paint : white);
    }
    if (!m.fire) { // techo: juntas, canalones y trampillas
      const e = ((A + 40) % 3.2) / 3.2;
      const cap = m.nose ? white : toneRamp(hex('#e6ebf0'));
      if (Math.abs(Math.abs(C) - HW + 0.7) < 0.12) return metal(cap, 0, -1.2);
      if (e < 0.05) return metal(cap, 0, -1);
      if (e < 0.09) return metal(cap, 0, 0.2);
      for (const a of m.nose ? [-0.66, 0.02] : [-0.84, 0.72]) { const [x, y] = [Math.abs(A - a * HL), Math.abs(C)]; if (x < 1 && y < 1) return x > 0.82 || y > 0.82 ? hex('#8f99a6') : x < 0.4 && y < 0.4 ? hex('#aeb8c4') : hex('#cfd7df'); }
      return metal(cap, 0.3, hash01(Math.floor(A * 1.6), Math.floor(C * 1.2), 8) > 0.84 ? -0.5 : 0);
    }
    return metal(paint, 0.8, ((A % 3.2) + 3.2) % 3.2 < 0.2 ? -0.5 : 0);
  }

  // ---- turismos, furgonetas y rancheras ----
  const top = profileAt(m.prof, t);
  const roofZ = Math.max(...m.prof.map((p) => p[1]));
  const cabin = Z > m.belt + 0.15;
  if (m.bed && t < -0.1 && Math.abs(C) < HW - 0.42 && Z < 3.9 && t > -0.94) {
    // caja de carga: tablones y sacos
    if (Z > 2.7) return shade(paint[1], 0.8);
    return snow ? SNOW[2] : ((C % 0.8) + 0.8) % 0.8 < 0.18 ? hex('#1f242d') : hex('#3d4450');
  }
  if (snowy && (Z > roofZ - 0.8 || !cabin) && hash01(px >> 2, py >> 2, 7) < 0.86) return SNOW[Math.round(2 + lit)];
  const w = HW - Math.max(0, Z - m.belt) * (m.cargo ? 0.08 : 0.3);
  const skin = m.roof && cabin ? roofPaint : m.livery === 'police' && t < 0.3 && t > -0.45 ? toneRamp(hex('#f3f6fa')) : paint;
  if (cabin && !side) {
    // parabrisas y luneta: tramo inclinado del perfil, con montantes a los lados
    const slope = Math.abs(profileAt(m.prof, t + 0.03) - profileAt(m.prof, t - 0.03)) / (0.06 * HL);
    if (slope > 0.42 && Z < roofZ - 0.35 && Math.abs(C) < w - 0.42 && !(m.cargo && !front)) {
      if (front && !night) {
        const k = (Z - m.belt) / (roofZ - m.belt);
        if (k < 0.16) return hex('#232a35');
        // limpiaparabrisas y siluetas de los asientos
        for (const c of [-0.95, 0.75]) if (k < 0.56 && Math.abs(C - c - (k - 0.16) * 2.1) < 0.075) return hex('#1b2230');
        if (k < 0.62 && hypot(C - 1.05, (Z - m.belt - 0.75) * 0.9) < 0.42) return hex('#33486a');
      } else if (!front && !m.cargo && !night && ((Z * 2.4) % 1) < 0.16) return mix(GLASS_MID, hex('#b5654a'), 0.35); // luneta térmica
      return glass((Z - m.belt) / (roofZ - m.belt), C);
    }
    if (m.cargo && !front && Z > 5.4 && Z < 7.3 && Math.abs(C) < w - 0.5 && Math.abs(C) > 0.18) return glass((Z - 5.4) / 1.9, C);
  }
  if (cabin && side) {
    const from = m.cargo !== undefined ? m.cargo : -1;
    if (t > from && Z > m.belt + 0.35 && top - Z > 0.62 && Z < roofZ - 0.55) {
      if (!m.posts.some((p) => Math.abs(t - p) * HL < 0.2)) {
        // conductor al volante y reposacabezas de los asientos
        if (!night) {
          const who = seated(A - 0.02 * HL, Z - m.belt - 0.15);
          if (who) return who;
          if (Math.abs(A + 0.13 * HL) < 0.3 && Z < m.belt + 1.5) return hex('#1b2536');
          if (!m.cargo && Math.abs(A + 0.42 * HL) < 0.34 && Z < m.belt + 1.25) return hex('#1b2536');
        }
        return glass((Z - m.belt - 0.3) / (roofZ - m.belt - 0.9));
      }
      return hex('#1b2230');
    }
  }
  if (m.livery === 'ambulance' && side && t < 0.24) {
    if (Math.abs(Z - 4) < 0.45) return hex('#dc2626');
    const cx = A + 0.36 * HL;
    if ((Math.abs(cx) < 0.32 && Math.abs(Z - 6.2) < 1) || (Math.abs(cx) < 1 && Math.abs(Z - 6.2) < 0.34)) return hex('#dc2626');
  }
  if (ends || Math.abs(t) > 0.9) {
    if (front) {
      const hz = m.prof[m.prof.length - 1][1];
      if (m.round ? hypot(Math.abs(C) - HW + 1.05, (Z - hz + 0.35) * 1.1) < 0.6 : Z > hz - 1 && Z < hz - 0.15 && Math.abs(C) > HW - 1.55) {
        if (ctx.lights || m.round) return headlight();
        const e = Math.abs(C) - HW + 1.55; // óptica: marco oscuro, dos proyectores e intermitente
        if (e < 0.14 || Z < hz - 0.9) return hex('#3b4350');
        if (e > 1.22) return hex('#f2a33a');
        return hypot((e % 0.56) - 0.28, Z - hz + 0.56) < 0.2 ? hex('#ffffff') : hex('#b9d3e6');
      }
      if (Math.abs(C) < 0.3 && Math.abs(Z - hz + 0.62) < 0.24) return metal(CHROME, 1, 0.8); // insignia
      if (Z > hz - 1.05 && Z < hz - 0.25 && Math.abs(C) < HW - 1.75) return m.chrome || m.clad ? (Math.round(Z * 4) % 2 ? hex('#1f2430') : metal(CHROME, 0)) : hex('#1d222c');
      if (Z < 1.75) return Math.abs(C) < 0.75 && Z > 1.15 ? (Math.abs(Z - 1.45) < 0.13 && ((C * 4.2 + 40) % 1) < 0.62 && Math.abs(C) < 0.6 ? hex('#2b3340') : hex('#f8fafc')) : Math.abs(C) > HW - 1.35 && Math.abs(C) < HW - 0.75 && Math.abs(Z - 1.38) < 0.24 ? hex('#dfe9f0') : Math.abs(Z - 1.1) < 0.12 && Math.abs(C) < 1.9 ? hex('#1d222c') : m.chrome ? metal(CHROME) : m.clad ? metal(PLASTIC) : metal(paint, 0, -0.8);
    } else {
      const bz = Math.min(m.belt, m.cargo ? 4.6 : m.prof[0][1]);
      if (Z > bz - 1.05 && Z < bz - 0.1 && Math.abs(C) > HW - (m.cargo ? 0.75 : 1.4)) return Z > bz - 0.4 && Math.abs(C) < HW - 1 ? hex('#ffe3a3') : tail();
      if (Math.abs(C) < 0.8 && Z > 1.75 && Z < 2.5) return Math.abs(Z - 2.12) < 0.15 && ((C * 4.2 + 40) % 1) < 0.62 && Math.abs(C) < 0.62 ? hex('#2b3340') : hex('#f8fafc');
      if (!m.cargo && Math.abs(Z - bz + 0.1) < 0.1 && Math.abs(C) < HW - 1.2) return metal(skin, 0, -1.1); // tapa del maletero
      if (Math.abs(C) < 0.26 && Math.abs(Z - bz + 0.55) < 0.2) return metal(CHROME, 1, 0.8);
      if (Z < 1.65) return Math.abs(C - 1.5) < 0.3 && Z < 1.3 ? hex('#9aa5b4') : m.chrome ? metal(CHROME) : m.clad ? metal(PLASTIC) : metal(paint, 0, -0.8);
    }
  }
  if (side) {
    if (m.clad) {
      let d = Infinity;
      for (const q of wheels) d = Math.min(d, hypot(A - q, Z - r));
      if (d < r + 0.85 || Z < 1.75) return metal(PLASTIC);
    }
    if (Z < 1.35) return metal(PLASTIC, 0);
    if (t > 0.84 && t < 0.9 && Math.abs(Z - m.belt + 1.35) < 0.2) return hex('#f2a33a'); // intermitente lateral
    if (t < -0.72 && t > -0.8 && Math.abs(Z - m.belt + 0.75) < 0.36) return metal(skin, 0, Math.abs(Z - m.belt + 0.75) > 0.24 || t < -0.785 || t > -0.735 ? -0.9 : 0); // tapa del depósito
    if (m.chrome && Math.abs(Z - 2.9) < 0.14) return metal(CHROME);
    if (m.doors.some((d) => Math.abs(t - d) * HL < 0.09) && Z < (m.cargo ? 7.8 : m.belt + 0.2)) return metal(skin, 0, -1.1);
    if (Z > m.belt - 0.75 && Z < m.belt - 0.45 && m.doors.slice(0, -1).some((d) => A - d * HL > 0.25 && A - d * HL < 1)) return metal(CHROME);
    if (m.sign && Z > 2.5 && Z < 3.2 && Math.abs(t) < 0.62) return (Math.floor(A / 0.45) + Math.floor(Z / 0.35)) % 2 ? hex('#1f2430') : hex('#fffbe8');
    if (m.livery === 'police' && Math.abs(Z - 3) < 0.22) return hex('#facc15');
    // nervio del costado: filo de luz y sombra debajo
    if (Z > m.belt - 0.35 && Z < m.belt) return metal(skin, 1, 0.8);
    if (Z < 1.75) return metal(skin, 0, -1);
    if (Z < 2.4) return metal(skin, 0, -0.5);
    if (Math.abs(Z - 2.55) < 0.1) return metal(skin, 0.6, 0.5); // pliegue bajo de la puerta
    if (ctx.decal && Z > 2.6) { const k = A + (Z - 4) * 0.7; if (k > -4.6 && k < -3.7) return metal(ctx.decal); if (k > -3.3 && k < -2.9) return metal(ctx.decal); if (t < 0.2 && hypot(A + 0.6, Z - 5.9) < 0.95) return hypot(A + 0.6, Z - 5.9) > 0.62 || Math.abs(Z - 5.9) < 0.14 ? metal(ctx.decal) : metal(skin); }
    return metal(skin, 0.95);
  }
  if (up) {
    if (m.stripe && Math.abs(Math.abs(C) - 0.55) < 0.28 && !cabin) return hex('#f8fafc');
    if (m.stripe && Math.abs(Math.abs(C) - 0.55) < 0.28) return hex('#f8fafc');
    if (!cabin && Math.abs(Math.abs(C) - (HW - 0.85)) < 0.1 && !m.cargo) return metal(skin, 0, -0.9); // junta del capó
    if (!cabin && !m.cargo && front && !m.stripe && Math.abs(Math.abs(C) - 0.95) < 0.09) return metal(skin, 1, 0.5); // nervios del capó
    if (!cabin && !m.cargo && m.chrome && front && Math.abs(C) < 0.09) return metal(CHROME);
    if (cabin && m.cargo) { const e = ((A + 40) % 1.7) / 1.7; if (e < 0.09) return metal(skin, 0, -0.9); if (e < 0.16) return metal(skin, 0, 0.3); if (Math.abs(Math.abs(C) - w + 0.5) < 0.09) return metal(skin, 0, -0.8); if (!m.livery && t > -0.3 && t < -0.06 && Math.abs(C) < 0.8) return Math.abs(C) > 0.66 || t > -0.075 || t < -0.285 ? hex('#8f99a6') : hex('#c5ced8'); }
    if (cabin && !m.cargo && Math.abs(Math.abs(C) - w + 0.42) < 0.08) return metal(skin, 0, -0.8); // canalón del techo
    if (cabin && !m.cargo && !m.roof && !m.sign && Math.abs(C) < 1.05 && t > -0.16 && t < 0.04 && Math.abs(Z - roofZ) < 0.6 && m.HL > 6.5) return hex('#26344a'); // techo solar
  }
  return metal(skin);
}

const W = 40;
const H = 32;
const OX = 20;
const OY = 22;
const cache = new Map();
const SHAPE_BYTES = 16 * 1048576; // lo que pueden ocupar las formas guardadas
const shapes = new Map(); // 'tipo|sentido|…' → volumen ya calculado, a falta de pintura y luz

/**
 * Volumen de un vehículo visto desde la cámara: qué pieza toca cada píxel, dónde y hacia dónde mira. Es lo que más
 * cuesta y no depende del color, de la hora ni de la nieve, así que los del mismo modelo lo comparten.
 */
function shapeOf(m, o, S, sc, at, pw, ph) {
  const key = [o.type, o.dir, sc, S, o.load || '', o.variant || 0].join('|');
  const old = shapes.get(key);
  if (old) {
    shapes.delete(key); // al final de la lista: recién usada
    shapes.set(key, old);
    return old;
  }
  const { list, wheels } = solidsOf(m, o);
  const topZ = (14 / KZ) * sc;
  const forms = list.map((q) => q.f);
  let who = 0; // pieza más cercana del último `near`
  const near = (A, C, Z) => {
    let best = Infinity;
    for (let i = 0; i < forms.length; i++) { const d = forms[i](A, C, Z); if (d < best) { best = d; who = i; } }
    return best;
  };
  const reach = m.HL + 0.8;
  const steps = m.fine ? 140 : 60; // entre radios y tubos finos se avanza a pasos cortos
  const side = m.HW + 0.8;
  const spots = [];
  const geo = [];
  const solids = [];
  for (let py = 0; py < ph; py++) {
    for (let px = 0; px < pw; px++) {
      const X = (px + 0.5) / S - OX;
      const Y = (py + 0.5) / S - OY;
      // rayos que no llegan a cruzar la caja que lo contiene (con margen): la mayoría de los píxeles
      const [a0, c0] = at(X, Y, 0);
      const [a1, c1] = at(X, Y, topZ);
      if (Math.min(a0, a1) > reach + 0.5 || Math.max(a0, a1) < -reach - 0.5 || Math.min(c0, c1) > side + 0.5 || Math.max(c0, c1) < -side - 0.5) continue;
      let z = topZ;
      let hit = null;
      for (let i = 0; i < steps && z > 0; i++) {
        const p = at(X, Y, z);
        // fuera de la caja que lo contiene se avanza sin evaluar la forma
        const far = Math.max(Math.abs(p[0]) - reach, Math.abs(p[1]) - m.HW - 0.8);
        if (far > 0.4) { z -= Math.max(0.12, far / 1.5) * sc; continue; }
        const d = near(p[0], p[1], p[2]);
        if (d < 0.05) { hit = p; break; }
        z -= Math.max(0.05, d * 0.32) * sc;
      }
      if (!hit) continue;
      const [A, C, Z] = hit;
      const solid = list[who];
      const e = 0.12;
      const n = norm([
        solid.f(A + e, C, Z) - solid.f(A - e, C, Z),
        solid.f(A, C + e, Z) - solid.f(A, C - e, Z),
        solid.f(A, C, Z + e) - solid.f(A, C, Z - e),
      ]);
      spots.push(py * pw + px);
      geo.push(A, C, Z, n[0], n[1], n[2]);
      solids.push(solid);
    }
  }
  const shape = { wheels, spots: Uint32Array.from(spots), geo: Float64Array.from(geo), solids };
  if (S >= 4) shapes.set(key, shape); // los de lejos son muchos y cuestan poco
  let bytes = 0;
  for (const q of shapes.values()) bytes += q.geo.byteLength;
  for (const [k, q] of shapes) { if (bytes <= SHAPE_BYTES) break; bytes -= q.geo.byteLength; shapes.delete(k); }
  return shape;
}

/**
 * Imagen de un vehículo modelado.
 * @param {{type:string, dir:number, color:string, night?:boolean, lights?:boolean, snow?:boolean, S:number, shadow?:boolean, scale?:number}} o
 */
export function renderCarModel(o) {
  const m = MODELS[o.type];
  const S = o.S;
  const sc = o.scale || 1;
  const lights = !!(o.lights === undefined ? o.night : o.lights);
  const key = [o.type, o.dir, o.color, sc, lights ? 1 : 0, o.night ? 1 : 0, o.snow ? 1 : 0, S, o.shadow === false ? 0 : 1, o.load || ''].join('|');
  if (cache.has(key)) return cache.get(key);
  const pc = new PixelCanvas(W, H, OX, OY, S);
  const alongU = o.dir % 2 === 0;
  const s = o.dir < 2 ? 1 : -1;
  const ctx = { m, wheels: null, paint: toneRamp(hex(o.color)), roofPaint: m.roof ? toneRamp(hex(m.roof)) : null, night: !!o.night, lights, snow: !!o.snow, wear: {}, hue: ((parseInt(String(o.color).slice(1), 16) || 0) >> 3) + o.type.length * 3, decal: o.type === 'van' ? toneRamp(hex('#2f8fc4')) : null };
  // punto (A, C, Z) que proyecta en (X, Y) a la altura de pantalla z
  const at = (X, Y, z) => {
    const u = ((X / 16 + (Y + z) / 8) / 2) * (K / sc);
    const v = (((Y + z) / 8 - X / 16) / 2) * (K / sc);
    return alongU ? [s * u, v, (z * KZ) / sc] : [s * v, u, (z * KZ) / sc];
  };
  const tint = parseInt(String(o.color).slice(1), 16) || 0;
  if (m.variants) ctx.wear = riderWear(tint);
  const { wheels, spots, geo, solids } = shapeOf(m, m.variants ? { ...o, variant: tint % m.variants } : o, S, sc, at, pc.pw, pc.ph);
  ctx.wheels = wheels;
  for (let k = 0; k < spots.length; k++) {
    const g = k * 6;
    const n = [geo[g + 3], geo[g + 4], geo[g + 5]];
    const nu = alongU ? s * n[0] : n[1];
    const nv = alongU ? n[1] : s * n[0];
    const lit = Math.max(0, nu * SUN[0] + nv * SUN[1] + n[2] * SUN[2]) * (ctx.night ? 0.75 : 1);
    const spec = ctx.night ? 0 : Math.max(0, nu * HALF[0] + nv * HALF[1] + n[2] * HALF[2]) ** 5;
    const solid = solids[k];
    ctx.solid = solid;
    const px = spots[k] % pc.pw;
    const py = (spots[k] - px) / pc.pw;
    pc.setPhys(px, py, material(ctx, solid.id, geo[g], geo[g + 1], geo[g + 2], n, lit, spec, px, py));
  }
  pc.outline(0.5);
  if (o.shadow !== false) groundLight(pc, m, at, ctx.lights);
  const out = { canvas: pc, ox: OX, oy: OY, W, H, S };
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

/** Sombra proyectada en la calzada y, de noche, el haz de los faros y el resplandor de los pilotos. */
function groundLight(pc, m, at, night) {
  const S = pc.S;
  // lo que ocupa de verdad: el remolque va detrás y el brazo de la excavadora no pisa el suelo
  const [back, HL, HW] = m.span || [-m.HL, m.HL, m.HW];
  for (let py = 0; py < pc.ph; py++) {
    for (let px = 0; px < pc.pw; px++) {
      if (pc.isOpaquePhys(px, py)) continue;
      const X = (px + 0.5) / S - OX;
      const Y = (py + 0.5) / S - OY;
      const [A, C] = at(X, Y, 0);
      const inside = (a, c, g) => Math.max(back - a - g, a - HL - g, Math.abs(c) - HW - g) < 0;
      if (night) {
        const d = A - HL;
        const spread = HW * 0.75 + d * 0.28;
        if (d > 0 && d < 15 && Math.abs(C) < spread) {
          const k = (1 - d / 15) * (Math.abs(Math.abs(C) - HW * 0.6) < 1.1 ? 1 : 0.65);
          pc.setPhys(px, py, [255, 240, 186, Math.round(154 * k / 22) * 22]);
          continue;
        }
        if (A < back && A > back - 3.4 && Math.abs(C) < HW) { pc.setPhys(px, py, [255, 70, 70, A > back - 1.8 ? 110 : 60]); continue; }
      }
      if (inside(A, C, 0.25)) { pc.setPhys(px, py, [14, 18, 40, 120]); continue; }
      if (night) continue;
      // el sol está a la izquierda: la sombra cae hacia la derecha de la pantalla
      for (let h = 1; h <= 3; h++) {
        const [a, c] = at(X - h * 0.85, Y + h * 0.08, 0);
        if (inside(a, c, 0)) { pc.setPhys(px, py, [14, 18, 40, 84]); break; }
      }
    }
  }
}

/** Estampa un vehículo en el lienzo de un edificio, con el centro en (u, v) y el suelo a la altura z. */
export function stampCar(body, u, v, o, z = 0) {
  const img = renderCarModel({ ...o, S: body.S, shadow: false });
  const [x, y] = body.project(u, v, z);
  const { canvas } = img;
  const dx = (x - OX) * body.S;
  const dy = (y - OY) * body.S;
  body.finished(() => {
    for (let py = 0; py < canvas.ph; py++) {
      for (let px = 0; px < canvas.pw; px++) {
        const c = canvas.getPhys(px, py);
        if (c[3]) body.setPhys(px + dx, py + dy, c);
      }
    }
  });
  const m = MODELS[o.type];
  const sc = o.scale || 1;
  const [back, nose, half] = (m.span || [0.3 - m.HL, m.HL - 0.3, m.HW - 0.1]).map((q) => (q / K) * sc);
  const [a0, a1] = o.dir < 2 ? [back, nose] : [-nose, -back];
  const top = z + (m.top || (m.box ? 9 : 4.8)) * sc;
  if (body.casters) body.casters.push(o.dir % 2 === 0 ? [u + a0, u + a1, v - half, v + half, z, top] : [u - half, u + half, v + a0, v + a1, z, top]);
}

const PARKED = ['sedan', 'hatch', 'compact', 'suv', 'wagon', 'sport', 'classic', 'pickup', 'sedan', 'hatch'];

/** Modelo de un coche aparcado: siempre el mismo para el mismo sitio y color. */
export const parkedModel = (u, v, color) => PARKED[Math.floor(hash01(Math.round(u * 37), Math.round(v * 53), parseInt(String(color).slice(1), 16) & 1023) * PARKED.length)];
