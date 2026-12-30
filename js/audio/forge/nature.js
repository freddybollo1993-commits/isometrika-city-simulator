/**
 * TALLER: ANIMALES, VIENTO, HOJAS Y AGUA
 * Cada receta recibe el azar `r` y devuelve una toma. Los pájaros imitan especies de verdad (el dibujo del canto, no
 * un pitido cualquiera), y el viento suena por lo que mueve: hojas tiernas, hojas secas, ramas peladas o nieve.
 */

import { blank, curve, smooth, noise, filter, shape, mix, sing, strike, tick, BODIES, loose, throat, bubble, water, puff } from './dsp.js';

const hump = (dur, a = 0.2, b = 0.5) => (t) => smooth(t / (dur * a)) * (1 - smooth((t - dur * (1 - b)) / (dur * b)));
/** Una sílaba silbada: `pts` es el dibujo del tono en fracciones de su duración. */
const whistle = (r, out, at, dur, pts, vel, { a = 0.15, b = 0.4, over = 0.08, wob = 0, rate = 30 } = {}) => {
  const f = curve(pts.map(([t, hz]) => [t * dur, hz]));
  const e = hump(dur, a, b);
  let [drift, puffed] = [0, 1]; // un pico no es un silbato: el tono tiembla y el aire sale a tirones
  sing(out, at, dur, (t) => { drift += 0.02 * (r() - 0.5 - drift); return f(t) * (1 + drift * 0.12 + wob * Math.sin(6.283 * rate * t)); }, (t) => { puffed += 0.01 * (r() * 1.6 - 0.8 + 1 - puffed); return e(t) * vel * puffed; }, [[1, 1], [2, over * 1.5], [3, over * 0.6]]);
  const air = shape(filter(noise(dur, r, 'white'), 'band', f, 5), (t) => e(t) * vel);
  mix(out, air, at, 0.16);
};

export const BIRDS = {
  cuckoo(r) { // cuco: tercera menor que baja, siempre a compás
    const out = blank(3.8);
    const f = r.in(640, 690);
    const n = r.int(2, 3);
    for (let i = 0; i < n; i++) {
      const t = 0.05 + i * 1.22;
      whistle(r, out, t, 0.2, [[0, f * 0.97], [0.25, f], [1, f * 0.985]], 1, { over: 0.06, a: 0.18, b: 0.35 });
      whistle(r, out, t + 0.32, 0.32, [[0, f * 0.83], [0.2, f * 0.815], [1, f * 0.8]], 0.85, { over: 0.06, a: 0.12, b: 0.5 });
    }
    return out;
  },
  dove(r) { // tórtola turca: «cu-cúuu-cu»
    const out = blank(3.4);
    const f = r.in(455, 510);
    for (let i = 0, n = r.int(2, 3); i < n; i++) {
      const t = 0.05 + i * 1.12;
      for (const [at, d, k, v] of [[0, 0.17, 0.94, 0.55], [0.23, 0.42, 1.06, 1], [0.74, 0.2, 0.9, 0.5]]) {
        whistle(r, out, t + at, d, [[0, f * k * 0.9], [0.3, f * k], [0.7, f * k * 0.985], [1, f * k * 0.88]], v, { over: 0.16, a: 0.25, b: 0.45, wob: 0.012, rate: 26 });
      }
    }
    return out;
  },
  woodpecker(r) { // pájaro carpintero: redoble que se apaga, en un tronco hueco
    const out = blank(1.5);
    const f = r.in(780, 1150);
    const body = loose(BODIES.wood(f, 0.06), r, 0.05);
    const n = r.int(12, 18);
    for (let i = 0, t = 0.02; i < n; i++) {
      strike(out, t, body, { vel: (0.6 + 0.4 * Math.sin((Math.PI * (i + 3)) / (n + 3))) * r.in(0.85, 1), contact: 0.0004, r });
      tick(out, t, { f: 2600, vel: 0.35, r });
      t += 0.052 - i * 0.0009;
    }
    return out;
  },
};

export const ANIMALS = {
  bee(r) { // una abeja que pasa cerca
    const d = r.in(1.8, 2.8);
    const f = r.in(205, 245);
    const e = hump(d, 0.45, 0.5);
    return throat(d, r, { f: (t) => f * (1.05 - 0.1 * smooth(t / d)) * (1 + 0.02 * Math.sin(6.283 * 3.1 * t)), jitter: 0.03, rough: 0.25, breath: 0.06, soft: 0.35, amp: (t) => e(t) * (0.8 + 0.2 * Math.sin(6.283 * 5 * t)), formants: [[f * 2, 1.5, 1], [1200, 2, 0.7], [2600, 2, 0.4]] });
  },
  frogs(r) { // ranas en una charca: cada una con su ritmo
    const out = blank(4);
    for (let b = 0, n = r.int(2, 3); b < n; b++) {
      const f0 = r.in(34, 48);
      const [f1, v] = [r.in(780, 1150), r.in(0.4, 1)];
      const d = r.in(0.24, 0.34);
      for (let t = r.in(0, 0.7); t < 3.5; t += d + r.in(0.32, 0.8)) mix(out, throat(d, r, { f: curve([[0, f0], [d, f0 * 1.7]]), jitter: 0.02, breath: 0.03, amp: hump(d, 0.3, 0.25), formants: [[f1, 6, 1], [f1 * 2.35, 7, 0.6]] }), t, v);
    }
    return out;
  },
};

/** Ráfaga: `peak` en qué parte llega a lo más y cómo vuelve; con temblores, que el viento nunca sube liso. */
const gust = (r, d) => {
  const e = curve([[0, 0], [d * 0.2, r.in(0.25, 0.5)], [d * r.in(0.35, 0.45), 1], [d * 0.62, r.in(0.45, 0.75)], [d * 0.8, r.in(0.3, 0.6)], [d, 0]]);
  const [a, b, p] = [r.in(0.5, 0.9), r.in(1.7, 2.6), r.in(0, 6)];
  return (t) => e(t) * (0.8 + 0.13 * Math.sin(6.283 * a * t + p) + 0.07 * Math.sin(6.283 * b * t));
};
const air = (r, d, e, lo, hi, vel) => { // el aire en sí: dos resonancias anchas que se abren con la fuerza
  const out = blank(d);
  for (const [k, g] of [[1, 1], [2.1, 0.5]]) mix(out, shape(filter(noise(d, r), 'band', (t) => (lo + (hi - lo) * e(t)) * k, 1.1), e), 0, g * vel);
  return out;
};

export const WEATHER = {
  highWind(r) { // el aire de arriba, con el mapa entero a la vista
    const d = r.in(7, 10);
    const e = gust(r, d);
    return air(r, d, e, 200, 480, 1);
  },
  town(r) { // el rumor de una ciudad a lo lejos: tráfico que sube y baja, sin nada que se distinga
    const d = r.in(8, 10);
    const [a, b, p] = [r.in(0.13, 0.22), r.in(0.31, 0.47), r.in(0, 6)];
    const e = curve([[0, 0], [2, 1], [d - 2, 1], [d, 0]]);
    const out = shape(filter(noise(d, r), 'low', (t) => 520 + 230 * Math.sin(6.283 * a * t + p), 0.5), (t) => e(t) * (0.7 + 0.3 * Math.sin(6.283 * b * t)));
    for (let i = 0; i < 3; i++) puff(out, r.in(0.5, d - 3.2), { dur: r.in(2, 3), a: 1.1, f: r.in(500, 800), q: 1.1, vel: r.in(0.3, 0.6), r });
    return out;
  },
  drops(r) { // deshielo o riego: gotas sueltas con eco de charco
    const out = blank(3.4);
    for (let t = 0.05; t < 2.9; t += r.in(0.25, 0.75)) { const f = r.in(700, 1700); bubble(out, t, f, { vel: r.in(0.4, 1), rise: r.in(1, 3), r }); if (r() < 0.4) bubble(out, t + 0.05, f * 1.4, { vel: 0.3, r }); }
    return out;
  },
  fountain(r) { // la fuente de una plaza: chorro y salpicaduras
    const d = 8;
    const out = shape(filter(filter(noise(d, r), 'high', 500, 0.6), 'low', 3800, 0.6), [[0, 0], [1.2, 1], [d - 1.2, 1], [d, 0]]);
    for (let i = 0; i < out.length; i++) out[i] *= 0.2;
    const e = curve([[0, 0], [1.2, 1], [d - 1.2, 1], [d, 0]]);
    return water(out, r, { from: 0.1, to: d - 0.15, rate: (t) => 230 * e(t) + 1, lo: 480, hi: 3000, vel: 0.5 });
  },
  brook(r) { // agua que corre por un canal: huertos y jardín botánico
    const d = 7;
    const out = blank(d);
    const e = curve([[0, 0], [1, 1], [d - 1, 1], [d, 0]]);
    water(out, r, { from: 0.1, to: d - 0.15, rate: (t) => 75 * e(t) + 1, lo: 330, hi: 1500, vel: 0.6 });
    return mix(out, shape(filter(noise(d, r), 'band', 900, 0.6), e), 0, 0.05);
  },
};
