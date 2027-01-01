/**
 * LUCES DE LA NOCHE
 * De noche la ciudad entera se oscurece (skyTint) y encima se suman estos halos. No hay que decir dónde están
 * las luces: se buscan en el dibujo los colores de ventana encendida o faro, se agrupan y cada grupo reparte
 * un resplandor corto. Las farolas se apuntan solas al dibujarse (addLamp) y echan un charco de luz en el suelo.
 * El halo va a un píxel por píxel lógico, en escalones, para que siga siendo pixel art.
 */

const LIT = new Set(['#fde68a', '#f5b94a', '#f5c96a', '#fff0a8', '#ffe9a8', '#fff6c2', '#fffbe0', '#ffe08a', '#ffdf8a', '#fff1bd', '#ffd23f', '#ff6b6b', '#7db4ff', '#8dffb8', '#9ff3ff', '#ff8a7a']
  .map((c) => parseInt(c.slice(1), 16)));

const isLit = (data, i) => data[i + 3] === 255 && data[i] >= 120 && LIT.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);

/**
 * No todo el mundo sigue despierto: apaga una parte de las ventanas encendidas del dibujo. Los cristales de una
 * misma ventana se apagan juntos; faroles y pilotos sueltos se dejan.
 * @param {(n:number)=>number} rand azar fijo por ventana, 0–1
 */
export function sleepWindows({ data, pw, ph, S }, share, rand) {
  const w = Math.ceil(pw / S);
  const h = Math.ceil(ph / S);
  const cells = new Uint8Array(w * h);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (isLit(data, (y * pw + x) * 4)) cells[Math.floor(y / S) * w + Math.floor(x / S)] = 1;
  let n = 0;
  for (let start = 0; start < cells.length; start++) {
    if (cells[start] !== 1) continue;
    const pane = [start];
    cells[start] = 2;
    for (let k = 0; k < pane.length; k++) {
      const cx = pane[k] % w;
      const cy = Math.floor(pane[k] / w);
      // un listón de un píxel no separa dos cristales
      for (let j = Math.max(0, cy - 2); j <= Math.min(h - 1, cy + 2); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(w - 1, cx + 1); i++) {
        if (cells[j * w + i] === 1) { cells[j * w + i] = 2; pane.push(j * w + i); }
      }
    }
    if (pane.length < 5 || rand(n++) >= share) continue;
    for (const c of pane) {
      const [x0, y0] = [(c % w) * S, Math.floor(c / w) * S];
      for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) {
        const i = (y * pw + x) * 4;
        if (!isLit(data, i)) continue;
        const k = (data[i] + data[i + 1] + data[i + 2]) / 765; // conserva los reflejos del cristal
        data[i] = 30 + 26 * k; data[i + 1] = 42 + 34 * k; data[i + 2] = 72 + 46 * k;
      }
    }
  }
}

const CELL = 4; // píxeles lógicos por grupo de luces
export const GLOW_MARGIN = 30; // lo que el halo puede salirse del dibujo
const STEPS = 8;
const MAX = 0.52; // brillo máximo que suma
const POOL = [24, 12]; // semiejes del charco de una farola: un círculo en el suelo, visto en isométrica

/** Apunta una farola encendida: (x, y) es la luminaria y `drop` lo que cuelga sobre el suelo. */
export function addLamp(pc, x, y, drop) {
  if (!pc.lamps) pc.lamps = [];
  pc.lamps.push([x, y, drop]);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const WARM = [1, 0.86, 0.5];
/** Haz de los faros o reflejo de los pilotos en la calzada (car-model.js, groundLight). */
const isBeam = (data, i) => data[i + 3] > 0 && data[i] === 255 && ((data[i + 1] === 240 && data[i + 2] === 186) || (data[i + 1] === 70 && data[i + 2] === 70));

/**
 * @param {{data:Uint8ClampedArray, pw:number, ph:number, S:number, lamps?:number[][]}[]} layers dibujos con el mismo origen
 * @returns {{w:number, h:number, margin:number, data:Uint8ClampedArray}|null} halo a densidad 1, para sumar
 */
export function nightGlow(layers) {
  const isLamp = (layer, n) => layer.lights && layer.lights[n] === 1; // luz propia apuntada por mesh-kit.js
  if (!layers[0]) return null;
  const { pw, ph, S } = layers[0];
  const cols = Math.ceil(pw / S / CELL);
  const rows = Math.ceil(ph / S / CELL);
  const sum = new Float32Array(cols * rows * 6); // píxeles, x, y, r, g, b
  let found = 0;
  for (const layer of layers) {
    const { data } = layer;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = (y * pw + x) * 4;
        if (data[i + 3] < 255) { if (isBeam(data, i)) found++; continue; }
        if (layer.lights ? !isLamp(layer, i >> 2) : data[i] < 120 || !LIT.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])) continue;
        const c = (Math.floor(y / S / CELL) * cols + Math.floor(x / S / CELL)) * 6;
        sum[c]++;
        sum[c + 1] += x / S;
        sum[c + 2] += y / S;
        sum[c + 3] += data[i];
        sum[c + 4] += data[i + 1];
        sum[c + 5] += data[i + 2];
        found++;
      }
    }
  }
  if (!found && !layers.some((l) => l.lamps)) return null;

  const M = GLOW_MARGIN;
  const w = Math.ceil(pw / S) + M * 2;
  const h = Math.ceil(ph / S) + M * 2;
  const light = new Float32Array(w * h * 3);
  const area = S * S;
  const add = (o, k, color) => {
    light[o] += k * color[0];
    light[o + 1] += k * color[1] * 0.74; // el resplandor es más anaranjado que el cristal
    light[o + 2] += k * color[2] * 0.42;
  };
  /** Mancha elíptica con el centro más claro. */
  const blob = (cx, cy, rx, ry, power, color) => {
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(h - 1, cy + ry); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(w - 1, cx + rx); x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        if (d < 1) add((y * w + x) * 3, power * (1 - d) ** 1.35, color);
      }
    }
  };
  for (const { lamps } of layers) {
    for (const [x, y, drop] of lamps || []) {
      blob(x + M, y + M + drop, ...POOL, 0.46, WARM);
      blob(x + M, y + M, 7, 6, 0.4, WARM);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const c = (r * cols + q) * 6;
      const n = sum[c];
      if (n < area * 0.4) continue; // un píxel suelto no alumbra
      const size = n / area; // píxeles lógicos encendidos del grupo
      const R = 6 + Math.sqrt(size);
      blob(sum[c + 1] / n + M, sum[c + 2] / n + M + 2, R, R * 0.8, 0.05 + size * 0.009, [sum[c + 3] / n / 255, sum[c + 4] / n / 255, sum[c + 5] / n / 255]);
    }
  }
  // lo encendido recupera su color por encima de la oscuridad
  for (const layer of layers) {
    const { data } = layer;
    for (let y = 0; y < ph; y += 1) {
      for (let x = 0; x < pw; x += 1) {
        const i = (y * pw + x) * 4;
        const o = ((Math.floor(y / S) + M) * w + Math.floor(x / S) + M) * 3;
        if (data[i + 3] < 255) {
          if (isBeam(data, i)) for (let k = 0; k < 3; k++) light[o + k] += (data[i + k] / 255) * (data[i + 3] / 255) * (0.8 / area);
          continue;
        }
        if (layer.lights ? !isLamp(layer, i >> 2) : data[i] < 120 || !LIT.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])) continue;
        for (let k = 0; k < 3; k++) light[o + k] += (data[i + k] / 255) * (0.5 / area);
      }
    }
  }

  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      const top = Math.max(light[o], light[o + 1], light[o + 2]);
      if (top <= 0.004) continue;
      const soft = MAX * (1 - Math.exp(-top / MAX)); // muchas ventanas juntas no queman la imagen
      const step = Math.floor((soft / MAX) * STEPS + 0.3 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 26) / STEPS;
      if (step <= 0) continue;
      const i = (y * w + x) * 4;
      data[i] = (light[o] / top) * 255;
      data[i + 1] = (light[o + 1] / top) * 255;
      data[i + 2] = (light[o + 2] / top) * 255;
      data[i + 3] = step * MAX * 255; // al sumar cuenta color × alfa
    }
  }
  return { w, h, margin: M, data, lights: groundLights(layers[0], layers) };
}

/**
 * Qué trozo de suelo alumbra cada luz del dibujo, para la gente que pasa (street-light.js): las farolas y las
 * ventanas y escaparates a pie de calle. Lista de [x, y, potencia, alcance en casillas, r, g, b] desde el vértice.
 */
function groundLights(body, layers) {
  const { ox, oy, S, pw, ph, data, dep, lights } = body;
  const out = [];
  for (const { lamps } of layers) for (const [x, y, drop] of lamps || []) out.push([x - ox, y + drop - oy, 0.95, 2.4, 255, 214, 140]);
  if (!dep) return out;
  const bins = new Map();
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const n = y * pw + x;
    const i = n * 4;
    if (data[i + 3] < 255 || !(dep[n] > 0) || (lights ? !lights[n] : data[i] < 120 || !LIT.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]))) continue;
    const gy = oy + dep[n] * 8;
    const z = gy - y / S;
    if (z < 0 || z > 13) continue; // los pisos altos no llegan a la acera
    const k = Math.floor(x / S / 12) * 64 + Math.floor(dep[n] * 1.4);
    const b = bins.get(k) || [0, 0, 0, 0, 0, 0];
    b[0]++; b[1] += x / S; b[2] += gy; b[3] += data[i]; b[4] += data[i + 1]; b[5] += data[i + 2];
    bins.set(k, b);
  }
  const area = S * S;
  const strong = [...bins.values()].filter((b) => b[0] / area > 5).sort((a, b) => b[0] - a[0]).slice(0, 12);
  for (const [n, x, y, r, g, b] of strong) {
    const size = n / area;
    out.push([x / n - ox, y / n - oy + 2, Math.min(0.85, 0.3 + size / 90), Math.min(2.6, 1.3 + size / 50), r / n, g / n, b / n]);
  }
  return out;
}
