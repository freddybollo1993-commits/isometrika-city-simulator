/**
 * TALLER DE SONIDO: HERRAMIENTAS
 * Con lo que se fabrica cada sonido, muestra a muestra y sin archivos: ruido, filtros, cuerdas pulsadas, metales y
 * maderas golpeados, gargantas de animales y burbujas de agua. Todo depende de una semilla: con otra, sale otra toma
 * del mismo sonido. No toca Web Audio, así que funciona igual en un trabajador, en la página y en las pruebas.
 */

export const SR = 32000; // muestras por segundo: de sobra para el altavoz de un teléfono
const TAU = Math.PI * 2;

/** Azar repetible. `r()` da 0–1; `r.in(a, b)` un número entre dos; `r.int(a, b)` un entero; `r.pick(lista)`. */
export function rng(seed) {
  let s = (seed * 2654435761 + 1) >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.in = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  return r;
}

export const blank = (secs) => new Float32Array(Math.max(1, Math.ceil(secs * SR)));
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** Curva por puntos [[segundo, valor], …]: devuelve una función del tiempo. */
export function curve(points) {
  let i = 0;
  return (t) => {
    if (t < points[i][0]) i = 0;
    while (i < points.length - 2 && t >= points[i + 1][0]) i++;
    const [t0, v0] = points[i];
    const [t1, v1] = points[i + 1];
    if (t <= t0) return v0;
    if (t >= t1) return v1;
    return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0));
  };
}

const val = (x, t) => (typeof x === 'function' ? x(t) : x);

/** Ruido: 'white', 'pink' (como el viento o la calle) o 'brown' (un rumor grave). */
export function noise(secs, r, color = 'pink') {
  const out = blank(secs);
  let [a, b, c] = [0, 0, 0];
  for (let i = 0; i < out.length; i++) {
    const w = r() * 2 - 1;
    if (color === 'white') { out[i] = w; continue; }
    if (color === 'brown') { a = a * 0.995 + w * 0.08; out[i] = a; continue; }
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    out[i] = (a + b + c + w * 0.1848) * 0.25;
  }
  return out;
}

/** Filtro de estado variable, en el sitio. `f` (hercios) y `q` pueden cambiar con el tiempo. type: low, high, band. */
export function filter(x, type, f, q = 0.7) {
  let [ic1, ic2, a1, a2, a3, k] = [0, 0, 0, 0, 0, 0];
  const moving = typeof f === 'function' || typeof q === 'function';
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || (moving && i % 16 === 0)) {
      const t = i / SR;
      const g = Math.tan(Math.PI * Math.min(0.46, Math.max(10, val(f, t)) / SR));
      k = 1 / val(q, t);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    }
    const v3 = x[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    x[i] = type === 'low' ? v2 : type === 'band' ? v1 * k : x[i] - k * v1 - v2;
  }
  return x;
}

/** Multiplica por una curva de volumen: puntos o función del tiempo. */
export function shape(x, env) {
  const f = typeof env === 'function' ? env : curve(env);
  for (let i = 0; i < x.length; i++) x[i] *= f(i / SR);
  return x;
}

/** Suma `src` dentro de `out` a partir del segundo `at`. */
export function mix(out, src, at = 0, gain = 1) {
  const i0 = Math.round(at * SR);
  const n = Math.min(src.length, out.length - i0);
  for (let i = Math.max(0, -i0); i < n; i++) out[i0 + i] += src[i] * gain;
  return out;
}

/** Oscilador suave: `f(t)` en hercios, `amp(t)`, y los armónicos [[múltiplo, volumen], …]. */
export function sing(out, at, dur, f, amp, partials = [[1, 1]]) {
  const i0 = Math.round(at * SR);
  const n = Math.min(Math.round(dur * SR), out.length - i0);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (TAU * val(f, t)) / SR;
    const a = val(amp, t);
    let s = 0;
    for (const [m, g] of partials) s += Math.sin(ph * m) * g;
    out[i0 + i] += s * a;
  }
  return out;
}

/**
 * Golpe sobre algo que vibra: cada modo es [hercios, volumen, segundos que tarda en apagarse]. El golpe no es un
 * impulso perfecto: es un roce de unos milisegundos, distinto cada vez, que excita el cuerpo (por eso dos toques
 * seguidos no son iguales). `contact` es lo que dura: con un mazo blando los agudos no llegan a sonar. Cada modo va
 * doble, casi al unísono, como en los objetos de verdad, que nunca son simétricos.
 */
export function strike(out, at, modes, { vel = 1, contact = 0.0006, r = Math.random, dirt = 0.5 } = {}) {
  const i0 = Math.max(0, Math.round(at * SR));
  const soft = Math.max(3, Math.round(contact * SR * 1.6));
  const len = soft + Math.round(SR * 0.006);
  const hit = new Float32Array(len);
  let lp = 0;
  const k = Math.min(1, 6 / soft);
  for (let i = 0; i < len; i++) {
    const push = i < soft ? Math.sin((Math.PI * i) / soft) / soft : 0;
    lp += k * ((r() * 2 - 1) * Math.exp((-3 * i) / len) - lp);
    hit[i] = push + (dirt * lp) / Math.sqrt(len) / 4;
  }
  for (const [f, a, t60] of modes) {
    if (f > SR * 0.45) continue;
    const amp = (a * vel) / (1 + (f * contact * 1.6) ** 2);
    if (amp < 0.0004) continue;
    const split = f > 300 && t60 > 0.1 ? 0.0004 + 0.0018 * r() : 0;
    for (const side of split ? [-1, 1] : [0]) {
      const n = Math.min(out.length - i0, Math.round(t60 * SR * 1.1) + len);
      const w = (TAU * f * (1 + side * split)) / SR;
      const d = 10 ** (-3 / (t60 * (1 + side * 0.12) * SR));
      const c = 2 * d * Math.cos(w);
      const g = amp * (split ? 0.5 + side * 0.12 : 1);
      let [y1, y2] = [0, 0];
      for (let i = 0; i < n; i++) {
        const y = (i < len ? hit[i] : 0) + c * y1 - d * d * y2;
        y2 = y1;
        y1 = y;
        out[i0 + i] += y * Math.sin(w) * g * 6;
      }
    }
  }
  return out;
}

/** El chasquido de un toque: ruido cortísimo alrededor de un tono. */
export function tick(out, at, { f = 2500, q = 1.2, dur = 0.012, vel = 1, r }) {
  const x = noise(dur * 3, r, 'white');
  filter(x, 'band', f, q);
  const n = dur * SR;
  for (let i = 0; i < x.length; i++) x[i] *= Math.exp((-4 * i) / n) * Math.min(1, i / 6);
  return mix(out, x, at, vel);
}

/** Familias de cuerpos que se golpean: proporción de cada modo respecto al más grave. */
export const BODIES = {
  bell: (f, t) => [[f * 0.5, 0.5, t], [f, 1, t * 0.8], [f * 1.19, 0.7, t * 0.62], [f * 1.5, 0.35, t * 0.5], [f * 2, 0.6, t * 0.42], [f * 2.52, 0.25, t * 0.3], [f * 3.01, 0.2, t * 0.24], [f * 4.1, 0.13, t * 0.16]],
  brass: (f, t) => [[f, 1, t], [f * 2.32, 0.6, t * 0.7], [f * 4.25, 0.4, t * 0.45], [f * 6.63, 0.25, t * 0.28]], // campanilla
  bar: (f, t) => [[f, 1, t], [f * 2.756, 0.4, t * 0.4], [f * 5.404, 0.18, t * 0.2], [f * 8.93, 0.08, t * 0.1]], // barra de metal
  marimba: (f, t) => [[f, 1, t], [f * 3.98, 0.22, t * 0.22], [f * 9.9, 0.07, t * 0.07]],
  wood: (f, t) => [[f, 1, t], [f * 1.62, 0.6, t * 0.7], [f * 2.41, 0.42, t * 0.5], [f * 3.7, 0.25, t * 0.32], [f * 5.6, 0.12, t * 0.2]],
  cup: (f, t) => [[f, 1, t], [f * 1.58, 0.75, t * 0.75], [f * 2.24, 0.5, t * 0.6], [f * 2.92, 0.4, t * 0.45], [f * 4.2, 0.2, t * 0.3]],
  sheet: (f, t) => [[f, 0.8, t], [f * 1.31, 1, t * 0.8], [f * 1.87, 0.8, t * 0.75], [f * 2.63, 0.7, t * 0.6], [f * 3.32, 0.6, t * 0.5], [f * 4.71, 0.45, t * 0.4], [f * 6.13, 0.3, t * 0.3], [f * 8.4, 0.2, t * 0.2]], // chapa
  drum: (f, t) => [[f, 1, t], [f * 1.59, 0.5, t * 0.6], [f * 2.14, 0.35, t * 0.45], [f * 2.65, 0.2, t * 0.35]],
};
/** Desafina un poco cada modo, para que no haya dos objetos iguales. */
export const loose = (modes, r, k = 0.02) => modes.map(([f, a, t]) => [f * r.in(1 - k, 1 + k), a * r.in(0.75, 1.25), t * r.in(0.85, 1.15)]);

/** Cuerda pulsada (Karplus-Strong): `bright` 0–1 es la púa, `t60` lo que tarda en apagarse, `pos` dónde se pulsa. */
export function pluck(out, at, f, { dur = 2, bright = 0.5, t60 = 2, pos = 0.18, vel = 1, r }) {
  const i0 = Math.round(at * SR);
  const period = SR / f - 0.5; // el promedio de abajo retrasa media muestra
  const N = Math.floor(period);
  const frac = period - N;
  const line = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp += (0.12 + 0.85 * bright) * (r() * 2 - 1 - lp); line[i] = lp; }
  const p = Math.max(1, Math.floor(N * pos));
  const ex = line.map((v, i) => v - line[(i - p + N) % N]);
  let mean = 0;
  for (const v of ex) mean += v;
  mean /= N;
  let pk = 1e-6;
  for (let i = 0; i < N; i++) { line[i] = ex[i] - mean; pk = Math.max(pk, Math.abs(line[i])); }
  const g = 10 ** (-3 / (t60 * f));
  const n = Math.min(out.length - i0, Math.round(dur * SR));
  let [j, last, ap] = [0, 0, 0];
  const k = (1 - frac) / (1 + frac);
  let apx = 0;
  for (let i = 0; i < n; i++) {
    const y = line[j];
    out[i0 + i] += (y / pk) * vel * Math.min(1, i / 20);
    const avg = 0.5 * (y + last) * g;
    last = y;
    ap = k * avg + apx - k * ap; // afina las fracciones de muestra
    apx = avg;
    line[j] = ap;
    if (++j === N) j = 0;
  }
  return out;
}

/**
 * Garganta: un zumbido rico en armónicos (`f` en hercios, con temblor `jitter` y aspereza `rough`) y soplo `breath`,
 * que pasa por resonancias [[hercios, q, volumen], …]; las resonancias pueden moverse con el tiempo.
 */
export function throat(secs, r, { f, formants, amp, jitter = 0.01, rough = 0, breath = 0.1, soft = 0 }) {
  const src = blank(secs);
  let [ph, wob, lp] = [r(), 0, 0];
  let amps = 1;
  for (let i = 0; i < src.length; i++) {
    const t = i / SR;
    wob += 0.004 * (r() * 2 - 1 - wob);
    const hz = val(f, t) * (1 + wob * jitter * 12);
    const dp = hz / SR;
    ph += dp;
    if (ph >= 1) { ph -= 1; amps = (1 - rough * r()) * (0.92 + 0.16 * r()); wob += jitter * 0.06 * (r() * 2 - 1); }
    let s = 2 * ph - 1;
    if (ph < dp) { const x = ph / dp; s -= x + x - x * x - 1; } else if (ph > 1 - dp) { const x = (ph - 1) / dp; s -= x * x + x + x + 1; }
    lp += (1 - soft) * (s * amps - lp);
    src[i] = lp + breath * (r() * 2 - 1) * (0.35 + 0.65 * (1 - ph)); // el soplo sale a golpes, con la garganta
  }
  const out = blank(secs);
  for (const [hz, q, g] of formants) mix(out, filter(src.slice(), 'band', hz, q), 0, g);
  return shape(out, amp);
}

/** Una burbuja: el sonido elemental del agua. Sube de tono según llega a la superficie. */
export function bubble(out, at, f, { vel = 1, rise = 1.5, r = Math.random }) {
  const i0 = Math.round(at * SR);
  const d = 0.13 * f + 0.0072 * f ** 1.5; // cuánto se apaga: las pequeñas, antes
  const n = Math.min(out.length - i0, Math.round((SR * 6) / d));
  let ph = r() * 0.5;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (TAU * f * (1 + rise * d * 0.12 * t)) / SR;
    out[i0 + i] += Math.sin(ph) * Math.exp(-d * t) * vel * Math.min(1, i / 12);
  }
  return out;
}

/** Agua que corre: muchas burbujas de tamaños mezclados. `rate(t)` cuántas por segundo. */
export function water(out, r, { from = 0, to, rate = 60, lo = 500, hi = 3200, vel = 0.3 }) {
  for (let t = from; t < to; t += -Math.log(1 - r()) / Math.max(1, val(rate, t))) {
    const f = lo * (hi / lo) ** (r() ** 0.8);
    bubble(out, t, f, { vel: vel * r() ** 2 * (lo / f) ** 0.3, rise: r.in(0, 2.5), r });
  }
  return out;
}

/**
 * Roces: hojas, grava, nieve pisada, tela. Muchos granos blandos que se pisan unos a otros; con pocos y secos sonaría a
 * radio mal sintonizada. `rate(t)` por segundo, tono entre `lo` y `hi`, `len` lo que dura cada uno.
 */
export function grains(out, r, { from = 0, to, rate = 200, lo = 2000, hi = 7000, len = [0.0015, 0.006], vel = 0.4, q = 1.5 }) {
  const bed = blank(to - from + 0.08);
  for (let t = 0; t < to - from; t += -Math.log(1 - r()) / Math.max(1, val(rate, from + t) * 1.5)) {
    const i0 = Math.round(t * SR);
    const n = Math.min(bed.length - i0, Math.round(r.in(...len) * 2.6 * SR) + 24);
    const f = r.in(lo, hi) * 0.8;
    const w = (TAU * f) / SR;
    const damp = Math.max(0.55, Math.min(0.985, 1 - w / (2 * q)));
    const c = 2 * damp * Math.cos(w);
    const g = vel * (0.12 + 0.88 * r() ** 2.6);
    let [y1, y2] = [0, 0];
    for (let i = 0; i < n; i++) {
      const y = (r() * 2 - 1) * (1 - damp) * 2.4 + c * y1 - damp * damp * y2;
      y2 = y1;
      y1 = y;
      const e = i / n;
      bed[i0 + i] += y * g * Math.sin(Math.PI * Math.sqrt(e)) * (1 - e * 0.4);
    }
  }
  filter(bed, 'low', Math.min(6500, hi * 1.1), 0.5); // el aire redondea lo más áspero
  return mix(out, bed, from);
}

/** Ruido que se hincha y se va: soplidos, frenos de aire, telas. */
export function puff(out, at, { dur = 0.4, a = 0.05, f = 1500, q = 0.8, type = 'band', color = 'pink', vel = 0.5, r }) {
  const x = filter(noise(dur, r, color), type, f, q);
  const n = x.length;
  const up = Math.max(1, a * SR);
  for (let i = 0; i < n; i++) x[i] *= i < up ? smooth(i / up) : (1 - (i - up) / (n - up)) ** 2;
  return mix(out, x, at, vel);
}

/** Deja el sonido listo: sin graves inútiles, sin chasquidos en los bordes y con un volumen parejo entre todos. */
export function finish(x, { low = 90, fade = 0.02, level = 0.2 } = {}) {
  filter(x, 'high', low, 0.7);
  const out = Math.min(x.length >> 1, Math.round(fade * SR));
  for (let i = 0; i < 40; i++) x[i] *= i / 40;
  for (let i = 0; i < out; i++) x[x.length - 1 - i] *= i / out;
  const w = Math.round(0.05 * SR);
  let [sum, top, peak] = [0, 1e-9, 1e-9];
  for (let i = 0; i < x.length; i++) {
    sum += x[i] * x[i] - (i >= w ? x[i - w] ** 2 : 0);
    top = Math.max(top, sum);
    peak = Math.max(peak, Math.abs(x[i]));
  }
  const g = Math.min(level / Math.sqrt(top / w), 0.92 / peak);
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
