/**
 * TALLER: INTERFAZ, AVISOS E INSTRUMENTOS
 * Los botones y avisos son objetos que se tocan (madera, monedas, papel, campanas), no pitidos. Los instrumentos dan
 * una nota cada vez; la música (music.js) las junta.
 */

import { SR, blank, curve, smooth, noise, filter, shape, mix, sing, strike, tick, BODIES, loose, throat, water, grains, puff, pluck } from './dsp.js';

const ring = (out, at, f, t60, vel, r, body = 'brass', contact = 0.0006) => strike(out, at, loose(BODIES[body](f, t60), r, 0.004), { vel, contact, r });
const block = (out, at, f, vel, r, t60 = 0.07) => strike(out, at, loose(BODIES.wood(f, t60), r, 0.02), { vel, contact: 0.0014, r });

export const TOUCH = {
  click(r) { // una ficha de madera
    const out = blank(0.14);
    block(out, 0.002, r.in(760, 840), 1, r, 0.045);
    tick(out, 0.002, { f: 2600, dur: 0.006, vel: 0.2, r });
    return out;
  },
  open(r) { // se despliega un mapa
    const out = blank(0.42);
    grains(out, r, { from: 0.01, to: 0.24, rate: 420, lo: 1800, hi: 5200, len: [0.002, 0.008], vel: 0.4 });
    puff(out, 0.01, { dur: 0.26, a: 0.14, f: (t) => 1100 + 5200 * t, q: 0.8, vel: 0.5, r });
    block(out, 0.22, 620, 0.55, r);
    return out;
  },
  close(r) {
    const out = blank(0.36);
    puff(out, 0.01, { dur: 0.2, a: 0.04, f: (t) => 2300 - 6000 * t, q: 0.8, vel: 0.5, r });
    block(out, 0.13, 430, 0.8, r);
    return out;
  },
  error(r) { // dos toques sordos en madera hueca: «no»
    const out = blank(0.5);
    block(out, 0.004, 330, 1, r, 0.1);
    block(out, 0.15, 262, 1, r, 0.13);
    return out;
  },
  build(r) { // se posa la estructura: madera, tierra y un remate de herramienta
    const out = blank(0.8);
    const f = r.in(180, 215);
    strike(out, 0.004, loose(BODIES.drum(f, 0.16), r, 0.03), { vel: 1, contact: 0.003, r });
    block(out, 0.006, f * 2.3, 0.7, r, 0.09);
    grains(out, r, { from: 0.02, to: 0.3, rate: (t) => 500 * (0.32 - t) + 5, lo: 700, hi: 2400, len: [0.003, 0.01], vel: 0.6 });
    block(out, 0.19, r.in(560, 640), 0.55, r);
    ring(out, 0.2, r.in(1450, 1650), 0.28, 0.3, r, 'bar');
    return out;
  },
  demolish(r) { // cruje la madera, cae y ruedan los cascotes
    const out = blank(1.7);
    for (let i = 0; i < 5; i++) tick(out, 0.01 + i * r.in(0.02, 0.05), { f: r.in(900, 2200), dur: 0.02, vel: 0.7, r });
    puff(out, 0.13, { dur: 0.8, a: 0.012, f: (t) => 900 - 800 * t, q: 0.5, vel: 1.4, r });
    for (let i = 0; i < 5; i++) strike(out, 0.14 + i * r.in(0.05, 0.13), loose(BODIES.wood(r.in(190, 420), 0.1), r, 0.1), { vel: r.in(0.4, 1), contact: 0.001, r });
    grains(out, r, { from: 0.3, to: 1.55, rate: (t) => 170 * (1.6 - t) + 3, lo: 700, hi: 3000, len: [0.004, 0.015], vel: 1, q: 2.2 });
    return out;
  },
  collapse(r) { // cruje, cede de golpe y ruedan los cascotes entre el polvo
    const d = 3.4;
    const out = blank(d);
    for (let i = 0; i < 6; i++) tick(out, 0.01 + i * r.in(0.04, 0.07), { f: r.in(500, 1500), dur: 0.03, vel: 0.8, r });
    const e = curve([[0, 0], [0.32, 0.1], [0.5, 1], [1.1, 0.7], [2, 0.25], [d, 0]]);
    mix(out, shape(filter(noise(d, r, 'brown'), 'low', (t) => 260 + 900 * e(t), 0.6), e), 0, 1.7);
    for (let i = 0; i < 9; i++) strike(out, 0.42 + i * r.in(0.06, 0.13), loose(BODIES.drum(r.in(70, 190), 0.16), r, 0.1), { vel: r.in(0.5, 1), contact: 0.002, r });
    grains(out, r, { from: 0.45, to: d - 0.3, rate: (t) => 260 * e(t) + 4, lo: 400, hi: 2600, len: [0.005, 0.02], vel: 1.1, q: 2 });
    return out;
  },
  upgrade(r) { // tres barras que suben y brillan
    const out = blank(1.9);
    [523, 659, 988].forEach((f, i) => ring(out, 0.004 + i * 0.085, f, i === 2 ? 1.4 : 0.6, 0.7, r, 'bar', 0.0012));
    return out;
  },
  coin(r) { // monedas de verdad
    const out = blank(0.9);
    const f = r.in(3500, 4100);
    for (const [t, k, v] of [[0.004, 1, 0.7], [0.07, 1.17, 1], [0.12, 0.94, 0.45], [0.2, 1.08, 0.3]]) strike(out, t, loose([[f * k, 1, 0.35], [f * k * 1.53, 0.7, 0.28], [f * k * 2.31, 0.35, 0.16]], r, 0.01), { vel: v, contact: 0.0002, r });
    return out;
  },
  chime(r) {
    const out = blank(1.7);
    ring(out, 0.004, 784, 0.8, 0.7, r, 'bar', 0.0012);
    ring(out, 0.11, 1175, 1.4, 0.7, r, 'bar', 0.0012);
    return out;
  },
  mission(r) { // arpa y campana
    const out = blank(2.8);
    [523, 659, 784, 1047, 1319].forEach((f, i) => pluck(out, 0.004 + i * 0.065, f, { dur: 2, bright: 0.45, t60: 1.6, pos: 0.3, vel: 0.75, r }));
    ring(out, 0.34, 1047, 2, 0.4, r, 'bell', 0.0012);
    return out;
  },
  ufo(r) { // el zumbido de la nave: dos voces desafinadas que laten, con un silbido ondulante por encima
    const d = 3.6;
    const out = blank(d);
    const e = curve([[0, 0], [0.9, 0.9], [2.6, 1], [d, 0]]);
    const f = r.in(88, 98);
    for (const [k, v] of [[1, 0.8], [1.013, 0.7], [2.01, 0.25]]) mix(out, throat(d, r, { f: (t) => f * k * (1 + 0.02 * Math.sin(6.283 * 0.7 * t)), jitter: 0.002, breath: 0, soft: 0.6, amp: (t) => e(t) * (0.72 + 0.28 * Math.sin(6.283 * 5.5 * t)), formants: [[240, 1.4, 1], [620, 2, 0.5]] }), 0, v);
    mix(out, throat(d, r, { f: (t) => f * 7 * (1 + 0.09 * Math.sin(6.283 * 3.1 * t)), jitter: 0.001, breath: 0.03, soft: 0.9, amp: (t) => e(t) * (0.5 + 0.5 * Math.sin(6.283 * 0.55 * t)), formants: [[700, 3, 1]] }), 0, 0.22);
    return out;
  },
  beam(r) { // se enciende el rayo: un soplo que sube y un acorde de cristal que tiembla
    const d = 2.8;
    const out = blank(d);
    puff(out, 0.01, { dur: 1.6, a: 0.5, f: (t) => 420 + 2100 * t, q: 2.2, vel: 0.8, r });
    [392, 494, 587, 740, 988].forEach((f, i) => ring(out, 0.08 + i * 0.13, f * r.in(0.996, 1.004), 2, 0.5, r, 'cup', 0.004));
    for (let i = 0; i < out.length; i++) out[i] *= 0.75 + 0.25 * Math.sin((6.283 * 9 * i) / SR);
    return out;
  },
  missile(r) { // el golpe de salida y el motor que se aleja
    const d = 2.2;
    const out = blank(d);
    strike(out, 0.004, loose(BODIES.drum(72, 0.3), r, 0.03), { vel: 1.2, contact: 0.003, r });
    puff(out, 0.005, { dur: 0.3, a: 0.002, f: (t) => 1800 * Math.exp(-t * 8) + 300, q: 0.6, vel: 1.2, r });
    puff(out, 0.1, { dur: 1.9, a: 0.1, f: (t) => 2600 * Math.exp(-t * 1.1) + 300, q: 0.8, vel: 0.9, r });
    return out;
  },
  blast(r) { // explosión en el aire, con su cola de trueno
    const d = 2.8;
    const out = blank(d);
    puff(out, 0.003, { dur: 0.5, a: 0.001, f: (t) => 2400 * Math.exp(-t * 9) + 200, q: 0.5, vel: 1.7, r });
    strike(out, 0.004, loose(BODIES.drum(52, 0.6), r, 0.03), { vel: 1.6, contact: 0.004, r });
    const x = filter(noise(d, r, 'brown'), 'low', (t) => 700 * Math.exp(-t * 1.6) + 90, 0.7);
    const e = curve([[0, 0], [0.05, 1], [0.6, 0.55], [d, 0]]);
    for (let i = 0; i < x.length; i++) x[i] *= e(i / SR);
    mix(out, x, 0, 1.5);
    grains(out, r, { from: 0.35, to: 1.9, rate: (t) => 60 * (2 - t), lo: 900, hi: 3600, len: [0.004, 0.014], vel: 0.5, q: 2.2 });
    return out;
  },
  splash(r) { // la nave cae al mar
    const d = 2.8;
    const out = blank(d);
    strike(out, 0.004, loose(BODIES.drum(64, 0.4), r, 0.03), { vel: 1.1, contact: 0.005, r });
    const e = curve([[0, 0], [0.06, 1], [0.7, 0.5], [d, 0]]);
    mix(out, shape(filter(noise(d, r), 'low', (t) => 500 + 3600 * e(t), 0.5), e), 0, 1);
    return water(out, r, { from: 0.2, to: d - 0.4, rate: (t) => 260 * e(t), lo: 300, hi: 2200, vel: 0.8 });
  },
  siren(r) { // sirena de manivela, de las de protección civil: sube, aguanta y cae
    const d = 3.6;
    const out = blank(d);
    const hz = curve([[0, 160], [1, 470], [1.9, 500], [d, 210]]);
    const e = curve([[0, 0], [0.7, 0.8], [1.9, 1], [d, 0]]);
    mix(out, throat(d, r, { f: hz, jitter: 0.004, rough: 0.05, breath: 0.06, soft: 0.45, amp: e, formants: [[520, 1.2, 1], [1100, 1.4, 0.8], [2100, 2, 0.25]] }), 0, 0.8);
    return mix(out, throat(d, r, { f: (t) => hz(t) * 1.5, jitter: 0.004, breath: 0, soft: 0.5, amp: e, formants: [[800, 1.2, 1]] }), 0, 0.25);
  },
  roar(r) { // la criatura: garganta enorme, con un ronquido por debajo
    const d = r.in(1.9, 2.4);
    const out = blank(d);
    const f = r.in(62, 78);
    const open = curve([[0, 380], [d * 0.3, 820], [d * 0.7, 640], [d, 340]]);
    const e = curve([[0, 0], [d * 0.16, 0.8], [d * 0.4, 1], [d * 0.75, 0.6], [d, 0]]);
    const c = curve([[0, f * 0.9], [d * 0.3, f * 1.5], [d, f * 0.75]]);
    mix(out, throat(d, r, { f: (t) => c(t) * (1 + 0.05 * Math.sin(6.283 * 23 * t)), jitter: 0.06, rough: 0.8, breath: 0.5, soft: 0.15, amp: (t) => e(t) * (0.7 + 0.3 * Math.sin(6.283 * 23 * t)), formants: [[open, 2.5, 1.3], [(t) => open(t) * 2.1, 3, 0.8], [2600, 3, 0.3], [190, 1.5, 0.8]] }), 0, 1);
    return out;
  },
  salvo(r) { // el asalto, a media distancia: ráfagas secas y, a veces, un cañonazo
    const out = blank(2.2);
    const shot = (at, f, vel, dur) => {
      puff(out, at, { dur, a: 0.001, f: (t) => f * Math.exp(-t * 14) + 260, q: 0.6, vel, r });
      tick(out, at, { f: f * 1.5, dur: 0.004, vel: vel * 0.5, r });
    };
    for (let at = 0.01, n = 0; n < 3; n++, at += r.in(0.2, 0.36)) for (let i = 0; i < 3 + n % 2; i++, at += r.in(0.075, 0.095)) shot(at, r.in(1500, 2100), r.in(0.55, 0.9), 0.11);
    if (r.in(0, 1) < 0.55) {
      const at = r.in(0.3, 0.8);
      shot(at, 700, 1.6, 0.5);
      strike(out, at, loose(BODIES.drum(58, 0.45), r, 0.03), { vel: 1.4, contact: 0.004, r });
      grains(out, r, { from: at + 0.2, to: at + 1.1, rate: (t) => 90 * (at + 1.2 - t), lo: 500, hi: 2200, len: [0.004, 0.014], vel: 0.5, q: 2 });
    }
    return out;
  },
  earthquake(r) { // crujido de la tierra y la ciudad que tintinea
    const d = 3.6;
    const out = blank(d);
    const e = curve([[0, 0], [0.7, 0.7], [1.5, 1], [2.4, 0.7], [d, 0]]);
    const x = filter(noise(d, r, 'brown'), 'band', (t) => 170 + 90 * Math.sin(7 * t), 0.7);
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] *= e(t) * (0.6 + 0.4 * Math.sin(6.283 * 8.5 * t + 2 * Math.sin(5 * t))); }
    mix(out, x, 0, 2);
    grains(out, r, { from: 0.4, to: d - 0.4, rate: (t) => 130 * e(t), lo: 350, hi: 1500, len: [0.008, 0.03], vel: 1.1, q: 2 });
    for (let t = 0.5; t < d - 0.7; t += r.in(0.06, 0.2)) ring(out, t, r.in(1600, 3800), 0.12, 0.2 * e(t), r, 'cup');
    return out;
  },
  flood(r) { // una masa de agua que llega
    const d = 3.8;
    const out = blank(d);
    const e = curve([[0, 0], [1.6, 1], [2.4, 0.8], [d, 0]]);
    mix(out, shape(filter(noise(d, r), 'low', (t) => 500 + 2600 * e(t), 0.5), e), 0, 0.9);
    return water(out, r, { from: 0.5, to: d - 0.3, rate: (t) => 240 * e(t), lo: 260, hi: 1900, vel: 0.8 });
  },
  heat(r) { // ola de calor: zumban las chicharras
    const d = 3;
    const x = filter(noise(d, r, 'white'), 'band', 5400, 4);
    const e = curve([[0, 0], [0.8, 1], [2.2, 0.9], [d, 0]]);
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] *= e(t) * (0.3 + 0.7 * (1 - ((t * 24) % 1)) ** 1.5); }
    return x;
  },
};

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Instrumentos: (r, midi) → una nota. */
export const NOTES = {
  guitar(r, m) { // cuerda de nailon, con su caja
    const out = blank(2.6);
    pluck(out, 0.002, hz(m), { dur: 2.6, bright: 0.38, t60: 2.4 - (m - 50) * 0.025, pos: 0.22, r });
    mix(out, filter(out.slice(), 'band', 205, 1.5), 0, 0.55);
    return out;
  },
  harp(r, m) {
    const out = blank(3);
    return pluck(out, 0.002, hz(m), { dur: 3, bright: 0.3, t60: 2.8 - (m - 55) * 0.02, pos: 0.42, r });
  },
  ukulele(r, m) {
    const out = blank(1.3);
    pluck(out, 0.002, hz(m), { dur: 1.3, bright: 0.55, t60: 0.95, pos: 0.16, r });
    mix(out, filter(out.slice(), 'band', 420, 1.8), 0, 0.5);
    return out;
  },
  marimba(r, m) {
    const f = hz(m);
    const out = blank(1.5);
    strike(out, 0.002, loose(BODIES.marimba(f, 1.25 * (440 / f) ** 0.35), r, 0.002), { vel: 0.9, contact: 0.0016, r });
    puff(out, 0.001, { dur: 0.03, a: 0.002, f: 700, vel: 0.25, r });
    return out;
  },
  celesta(r, m) { // caja de música
    const f = hz(m);
    const out = blank(2.4);
    strike(out, 0.002, loose([[f, 1, 2], [f * 2.01, 0.16, 1.1], [f * 4.05, 0.22, 0.45], [f * 6.7, 0.07, 0.16]], r, 0.0015), { vel: 0.9, contact: 0.0006, r });
    return out;
  },
  piano(r, m) { // piano con fieltro: tres cuerdas casi iguales y el macillo blando
    const f = hz(m);
    const out = blank(3);
    const modes = [];
    for (let n = 1; n <= 9; n++) for (const d of [-0.0004, 0.0003]) modes.push([f * n * (1 + d) * Math.sqrt(1 + 0.0004 * n * n), 0.62 ** (n - 1) * (n % 7 ? 1 : 0.3) * 0.5, (3.4 * (262 / f) ** 0.4) / (1 + 0.32 * (n - 1))]);
    strike(out, 0.004, modes, { vel: 0.9, contact: 0.0028, r });
    puff(out, 0.002, { dur: 0.05, a: 0.004, f: 420, vel: 0.12, r });
    return out;
  },
  flute(r, m) {
    const f = hz(m);
    const d = 1.5;
    const out = blank(d);
    const e = curve([[0, 0], [0.07, 0.8], [0.25, 1], [d - 0.5, 0.8], [d, 0]]);
    const vib = (t) => Math.sin(6.283 * 5.1 * t) * smooth((t - 0.25) / 0.4);
    sing(out, 0, d, (t) => f * (1 + 0.005 * vib(t) - 0.012 * Math.exp(-t * 45)), (t) => e(t) * (1 + 0.1 * vib(t)), [[1, 1], [2, 0.28], [3, 0.12], [4, 0.04]]);
    return mix(out, shape(filter(noise(d, r, 'white'), 'band', f * 1.5, 1.6), (t) => e(t) * (1 + 3 * Math.exp(-t * 28))), 0, 0.05);
  },
  strings(r, m) { // sección de cuerda, suave: tres arcos algo desafinados
    const d = 4.4;
    const f = hz(m);
    const out = blank(d);
    const e = curve([[0, 0], [1.1, 1], [2.8, 0.9], [d, 0]]);
    for (const k of [0.9972, 1, 1.0031]) mix(out, throat(d, r, { f: (t) => f * k * (1 + 0.003 * Math.sin(6.283 * (4.8 + k) * t + k * 900)), jitter: 0.002, breath: 0.03, soft: 0.55, amp: e, formants: [[f * 1.1, 1, 1], [700, 1.4, 0.6], [1500, 1.6, 0.3]] }), 0, 0.4);
    return out;
  },
  bassPluck(r, m) { // contrabajo pellizcado
    const out = blank(1.6);
    pluck(out, 0.002, hz(m), { dur: 1.6, bright: 0.22, t60: 1.3, pos: 0.3, r });
    return mix(out, filter(out.slice(), 'low', 500, 0.8), 0, 0.6);
  },
  shaker(r) {
    const out = blank(0.13);
    grains(out, r, { from: 0.004, to: 0.1, rate: (t) => 1500 * Math.sin((Math.PI * t) / 0.1) + 20, lo: 4200, hi: 8500, len: [0.001, 0.004], vel: 0.7 });
    return out;
  },
  drum(r) { // timbal grave para el peligro
    const out = blank(1.1);
    strike(out, 0.002, loose(BODIES.drum(112, 0.8), r, 0.01), { vel: 1, contact: 0.004, r });
    puff(out, 0.002, { dur: 0.12, a: 0.004, f: 330, vel: 0.8, r });
    return out;
  },
  low(r, m) { // cuerdas graves en golpe seco
    const d = 0.42;
    return throat(d, r, { f: hz(m), jitter: 0.004, rough: 0.12, breath: 0.12, soft: 0.25, amp: curve([[0, 0], [0.02, 1], [0.16, 0.6], [d, 0]]), formants: [[260, 1.5, 1], [620, 1.8, 0.9], [1500, 2, 0.35]] });
  },
};
