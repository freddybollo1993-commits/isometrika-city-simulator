/**
 * SEMÁFOROS (solo visual, no se guarda)
 *
 * Todo cruce de tres o cuatro calles tiene semáforos. Las dos calles se turnan: verde, ámbar y un instante de rojo
 * para todos, que deja vaciar el cruce. El estado sale del reloj y de la posición del cruce, así que el tráfico
 * (que lo obedece) y los dos motores (que encienden las luces) lo calculan igual sin pasarse nada.
 */

export const GREEN = 6; // segundos
export const AMBER = 1.2;
export const ALL_RED = 1;
const HALF = GREEN + AMBER + ALL_RED;
export const CYCLE = HALF * 2;

/** Reloj de los semáforos: lo hace avanzar el tráfico. */
export const clock = { time: 0 };

export const exitsOf = (mask) => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
export const hasSignals = (mask) => mask > 0 && exitsOf(mask) >= 3;

/** Momento del ciclo de un cruce: cada uno lleva su desfase, para que no cambien todos a la vez. */
const phase = (gx, gy) => (((clock.time + (((gx * 5 + gy * 3) >> 1) % 8) * (CYCLE / 8)) % CYCLE) + CYCLE) % CYCLE;

/** Luz de una calle del cruce: axis 'u' (la que corre a lo largo de u) o 'v'. Devuelve 'green' | 'amber' | 'red'. */
export function lightOf(gx, gy, axis) {
  const t = (phase(gx, gy) + (axis === 'u' ? 0 : HALF)) % CYCLE;
  return t < GREEN ? 'green' : t < GREEN + AMBER ? 'amber' : 'red';
}

/** Segundos que esa calle seguirá en rojo (0 si no lo está): lo que tiene un peatón para cruzarla. */
export function redLeft(gx, gy, axis) {
  const t = (phase(gx, gy) + (axis === 'u' ? 0 : HALF)) % CYCLE;
  return t < GREEN + AMBER ? 0 : CYCLE - t;
}

const ARM = 0.4;
/**
 * Postes de un cruce: uno por calle que llega, en la acera derecha y a la altura de la línea de detención, con
 * un brazo que cuelga la luz sobre su carril: así se ve de un vistazo a qué calle manda cada una.
 * [{ u, v, axis, arm: [du, dv] }] en casillas desde el vértice del tramo.
 */
export function polesOf(mask) {
  if (!hasSignals(mask)) return [];
  const poles = [];
  if (mask & 8) poles.push({ u: 0.04, v: 1.68, axis: 'u', arm: [0, -ARM] }); // llegan por −u
  if (mask & 2) poles.push({ u: 1.96, v: 0.32, axis: 'u', arm: [0, ARM] });
  if (mask & 1) poles.push({ u: 0.32, v: 0.04, axis: 'v', arm: [ARM, 0] }); // llegan por −v
  if (mask & 4) poles.push({ u: 1.68, v: 1.96, axis: 'v', arm: [-ARM, 0] });
  return poles;
}

/** Pie de un poste, en píxeles lógicos desde el vértice del tramo; `depth` lo ordena con coches y peatones. */
export const footOf = (pole) => ({ x: Math.round((pole.u - pole.v) * 16), y: Math.round((pole.u + pole.v) * 8), depth: pole.u + pole.v });

export const LIGHTS = { red: '#ff4d4d', amber: '#ffc233', green: '#3fe07a' };
const OFF = { red: '#5b2121', amber: '#5a4a1a', green: '#1d3b26' };
const HEIGHT = 18; // del brazo sobre la acera
/** Punta del brazo respecto al pie, en píxeles lógicos. */
const tip = ([du, dv]) => [Math.round((du - dv) * 16), Math.round((du + dv) * 8) - HEIGHT];

/**
 * Dibuja un poste con su luz encendida. `box(x, y, w, h, color)` pinta un rectángulo en píxeles lógicos desde el pie.
 * De cerca las lentes son redondas y llevan visera; de lejos, la encendida ocupa todo el ancho para que se lea.
 */
export function drawPost(box, light, near, arm) {
  const [hx, hy] = tip(arm);
  if (!near) box(0, -HEIGHT, 1, HEIGHT, '#3b4554');
  else { // báculo con su luz y su sombra, zócalo, collarines, pulsador y semáforo de peatones
    box(0, -HEIGHT, 0.875, HEIGHT, '#2f3846');
    box(0.125, -HEIGHT, 0.5, HEIGHT, '#566273');
    box(0.125, -HEIGHT, 0.25, HEIGHT, '#8d98a8');
    for (const [y, w, c] of [[-0.25, 2, '#232a35'], [-0.75, 1.75, '#39424f'], [-1.25, 1.5, '#4a5566'], [-HEIGHT - 0.25, 1.25, '#232a35'], [-4, 1.25, '#232a35']]) box(0.4375 - w / 2, y, w, y < -4 || y === -4 ? 0.25 : 0.5, c);
    box(-0.125, -3.5, 1.125, 1.25, '#1f2937'); box(0, -3.375, 0.875, 0.75, '#f2c230'); box(0.3125, -3.125, 0.25, 0.25, '#1f2937'); // pulsador
    box(-0.375, -8.5, 1.625, 2.875, '#1b2430'); box(-0.25, -8.375, 1.375, 1.25, '#3a1c22'); box(-0.25, -6.999, 1.375, 1.25, '#16332a');
    const walk = light === 'green' ? ['#3fe07a', -6.875] : ['#ff5a4d', -8.25]; // los peatones cruzan la otra calle a la vez que pasan estos coches
    box(0.3125, walk[1], 0.25, 0.25, walk[0]); box(0.1875, walk[1] + 0.25, 0.5, 0.375, walk[0]); box(0.1875, walk[1] + 0.625, 0.125, 0.375, walk[0]); box(0.5625, walk[1] + 0.625, 0.125, 0.375, walk[0]);
  }
  const n = Math.abs(hx) * (near || 1);
  for (let k = 0; k <= n; k++) box((hx * k) / n, -HEIGHT + ((hy + HEIGHT) * k) / n, near ? 0.25 : 1, near ? 0.875 : 1, '#39424f');
  if (near) for (let k = 0; k <= n; k++) { const [x, y] = [(hx * k) / n, -HEIGHT + ((hy + HEIGHT) * k) / n]; box(x, y + 0.125, 0.25, 0.25, '#8d98a8'); if (k < n * 0.42) box(x, y + 2.2 - (k / n) * 5, 0.25, 0.375, '#4a5566'); } // canto claro y tornapunta
  const y0 = hy;
  if (near) { // pantalla de contraste con filo blanco y el canto de la caja
    box(hx - 1.5, y0 - 0.5, 4, 7.5, '#0f1722');
    box(hx - 1.5, y0 - 0.5, 4, 0.125, '#dfe6ee'); box(hx - 1.5, y0 + 6.875, 4, 0.125, '#dfe6ee');
    box(hx - 1.5, y0 - 0.5, 0.125, 7.5, '#dfe6ee'); box(hx + 2.375, y0 - 0.5, 0.125, 7.5, '#dfe6ee');
  }
  box(hx - 1, y0, 3, 6.5, '#1f2937');
  if (near) { box(hx - 1, y0, 3, 0.25, '#4b5768'); box(hx - 1, y0, 0.25, 6.5, '#39465a'); }
  Object.keys(OFF).forEach((l, k) => {
    const on = l === light;
    const color = on ? LIGHTS[l] : OFF[l];
    if (!near) { box(on ? hx - 1 : hx, y0 + k * 2, on ? 3 : 1, 2, color); return; }
    const top = y0 + 0.25 + k * 2; // disco de 7 × 7 píxeles reales
    if (on) box(hx - 0.75, top, 2.5, 1.75, mixed[l]); // resplandor dentro de la caja
    if (near > 4) { // de muy cerca, lente redonda con su brillo
      for (let y = 0; y < 14; y++) { const r = Math.sqrt(49 - (y - 6.5) ** 2); box(hx + 0.5 - r / 8, top + y / 8, r / 4, 0.125, y < 3 && !on ? '#8a95a6' : color); }
      if (on) box(hx + 0.125, top + 0.375, 0.5, 0.375, '#ffffff');
      box(hx - 0.625, top - 0.125, 2.25, 0.25, '#0b1220');
      return;
    }
    for (const [y, x, w] of [[0, 2, 3], [1, 1, 5], [2, 0, 7], [3, 0, 7], [4, 0, 7], [5, 1, 5], [6, 2, 3]]) box(hx - 0.375 + x / 4, top + y / 4, w / 4, 0.25, color);
    if (on) box(hx + 0.125, top + 0.5, 0.5, 0.5, '#ffffff');
    box(hx - 0.625, top, 2.25, 0.25, '#0b1220'); // visera
  });
}
const mixed = { red: '#7d2f37', amber: '#7d6532', green: '#2b6f4b' };

const POST = { w: 23, h: 32, ox: 11, oy: 28 }; // lienzo, en píxeles lógicos
const posts = {};
/** Poste con brazo y luz como imagen: { canvas, ox, oy, w, h }, a S píxeles reales por píxel lógico. */
export function signalPost(light, S, arm) {
  const key = `${light}${S}${arm}`;
  if (posts[key]) return posts[key];
  const canvas = document.createElement('canvas');
  canvas.width = POST.w * S;
  canvas.height = POST.h * S;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  drawPost((x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round((x + POST.ox) * S), Math.round((y + POST.oy) * S), Math.round(w * S), Math.round(h * S)); }, light, S >= 4 ? S : 0, arm);
  posts[key] = { key, canvas, ...POST };
  return posts[key];
}

/** Centro de la luz encendida respecto al pie, para su halo. */
export function glowAt(light, arm) {
  const [hx, hy] = tip(arm);
  return { x: hx + 0.5, y: hy + 1.1 + Object.keys(OFF).indexOf(light) * 2 };
}

const LINE = { w: 30, h: 18, ox: 15, oy: 9 }; // lienzo, en píxeles lógicos, centrado en el carril
const lines = {};
/**
 * Línea de detención iluminada: la franja del carril y un reflejo hacia los coches que esperan, del color de la luz.
 * En vista isométrica una luz alta parece caer sobre la otra calle; el suelo no engaña.
 * Devuelve { key, canvas, ox, oy, w, h }; el punto de anclaje es `lineOf(pole)`.
 */
export function signalLine(light, S, arm) {
  const key = `l${light}${S}${arm}`;
  if (lines[key]) return lines[key];
  const canvas = document.createElement('canvas');
  canvas.width = LINE.w * S;
  canvas.height = LINE.h * S;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const image = g.createImageData(canvas.width, canvas.height); // de una vez: punto a punto se notaba el parón
  const [r, gr, b] = [1, 3, 5].map((i) => parseInt(LIGHTS[light].slice(i, i + 2), 16));
  const [ax, ay] = arm.map(Math.sign);
  const [bx, by] = [ay, -ax]; // hacia atrás, por donde llegan los coches
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const [px, py] = [((x + 0.5) / S - LINE.ox) / 16, ((y + 0.5) / S - LINE.oy) / 8];
      const [u, v] = [(py + px) / 2, (py - px) / 2];
      const across = u * ax + v * ay;
      const back = u * bx + v * by;
      if (Math.abs(across) > 0.26 || back < -0.045 || back > 0.5) continue;
      image.data.set([r, gr, b, Math.round(255 * (back < 0.045 ? 0.95 : 0.34 * (1 - (back - 0.045) / 0.455)))], (y * canvas.width + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  lines[key] = { key, canvas, ...LINE };
  return lines[key];
}
/** Centro de la línea de detención de un poste, en píxeles lógicos desde el vértice del tramo. */
export function lineOf({ axis, arm: [du, dv] }) {
  const [u, v] = axis === 'u' ? [dv < 0 ? 0.06 : 1.94, dv < 0 ? 1.32 : 0.68] : [du > 0 ? 0.68 : 1.32, du > 0 ? 0.06 : 1.94];
  return { u, v, x: Math.round((u - v) * 16), y: Math.round((u + v) * 8), depth: u + v };
}
/** ¿Pisa la línea algún coche? Entonces no brilla: el halo se pintaría encima de él. */
export const covered = (cars, gx, gy, { u, v }) => (cars || []).some((a) => a.kind === 'car' && Math.abs(a.px - gx - u) + Math.abs(a.py - gy - v) < 0.7);

const halos = {};
/** Halo nocturno de una luz: un lienzo de 14 × 14 píxeles lógicos. */
export function signalGlow(light) {
  if (halos[light]) return halos[light];
  const c = document.createElement('canvas');
  c.width = c.height = 14;
  const g = c.getContext('2d', { willReadFrequently: true });
  const n = parseInt(LIGHTS[light].slice(1), 16);
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      const f = Math.max(0, 1 - Math.hypot(x - 6.5, y - 6.5) / 7);
      g.fillStyle = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${(f * f * 0.7).toFixed(3)})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  halos[light] = c;
  return c;
}
