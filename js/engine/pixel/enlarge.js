/**
 * FIGURAS AL DOBLE (S ≥ 8)
 * La gente, los árboles y los objetos pintados sobre plantilla miden un número fijo de píxeles. De muy cerca se
 * pasan al doble sin escalones: las diagonales se redondean (regla de Scale2x), el contorno vuelve a tener un
 * solo píxel, entre dos tonos vecinos aparece uno intermedio y el borde de la luz recibe un filo claro.
 */

const SUN = [255, 240, 205];
const DUSK = [44, 40, 96];

/** @param {Uint8ClampedArray} px RGBA de w×h; devuelve RGBA de 2w×2h */
export function enlarge(px, w, h) {
  const src = new Uint32Array(px.buffer, px.byteOffset, w * h);
  const W = w * 2;
  const H = h * 2;
  const big = new Uint32Array(W * H);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = y * w + x;
      const c = src[n];
      const up = y ? src[n - w] : 0;
      const dn = y < h - 1 ? src[n + w] : 0;
      const lf = x ? src[n - 1] : 0;
      const rt = x < w - 1 ? src[n + 1] : 0;
      const o = y * 2 * W + x * 2;
      const turn = up !== dn && lf !== rt;
      big[o] = turn && lf === up ? up : c;
      big[o + 1] = turn && up === rt ? rt : c;
      big[o + W] = turn && lf === dn ? dn : c;
      big[o + W + 1] = turn && dn === rt ? rt : c;
    }
  }
  // con dos filas vacías alrededor no hay que mirar si se sale: esto se hace miles de veces por segundo y sin crear listas
  const P = W + 4;
  const pad = new Uint32Array(P * (H + 4));
  for (let y = 0; y < H; y++) pad.set(big.subarray(y * W, (y + 1) * W), (y + 2) * P + 2);
  const out = big.slice();
  const d = new Uint8ClampedArray(out.buffer);
  const s = new Uint8ClampedArray(big.buffer);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = y * W + x;
      const own = big[n];
      if (own >>> 24 !== 255) continue;
      const k = (y + 2) * P + x + 2;
      if (pad[k - 1] >>> 24 !== 255 || pad[k + 1] >>> 24 !== 255 || pad[k - P] >>> 24 !== 255 || pad[k + P] >>> 24 !== 255) continue; // el contorno
      const i = n * 4;
      // segunda fila desde fuera: del contorno doble solo se queda la primera
      let inner = -1;
      if (pad[k - 2] >>> 24 === 0) inner = n + 1;
      if (pad[k + 2] >>> 24 === 0) inner = n - 1;
      if (pad[k - 2 * P] >>> 24 === 0) inner = n + W;
      if (pad[k + 2 * P] >>> 24 === 0) inner = n - W;
      if (inner >= 0) {
        const sunny = pad[k - 2] >>> 24 === 0 || pad[k - 2 * P] >>> 24 === 0;
        const rim = sunny ? SUN : DUSK;
        const mix = sunny ? 0.16 : 0.1;
        for (let q = 0; q < 3; q++) {
          d[i + q] += (s[inner * 4 + q] - d[i + q]) * 0.72;
          d[i + q] += (rim[q] - d[i + q]) * mix;
        }
        continue;
      }
      // tono intermedio en la frontera de dos tonos del mismo color
      for (let side = 0; side < 2; side++) {
        const c = side ? pad[k + P] : pad[k + 1];
        if (c === own) continue;
        const r = c & 255;
        const g = (c >>> 8) & 255;
        const b = (c >>> 16) & 255;
        const gap = Math.abs(r - s[i]) + Math.abs(g - s[i + 1]) + Math.abs(b - s[i + 2]);
        if (gap < 12 || gap > 190) continue;
        d[i] += (r - d[i]) * 0.38;
        d[i + 1] += (g - d[i + 1]) * 0.38;
        d[i + 2] += (b - d[i + 2]) * 0.38;
        break;
      }
    }
  }
  return d;
}

/** Una plantilla (people-art.js) como RGBA. */
export function cellsToPixels(g) {
  const d = new Uint8ClampedArray(g.w * g.h * 4);
  for (let i = 0; i < g.cells.length; i++) {
    const c = g.cells[i];
    if (!c) continue;
    d[i * 4] = c[0];
    d[i * 4 + 1] = c[1];
    d[i * 4 + 2] = c[2];
    d[i * 4 + 3] = c.length > 3 ? c[3] : 255;
  }
  return d;
}
