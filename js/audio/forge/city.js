/**
 * TALLER: LA CIUDAD
 * El sonido propio de cada sitio (la campanilla de la tienda, el martillo de la obra, el silbato del guardia…), la
 * calle y sus vehículos. Son señales, no voces: las voces fabricadas suenan falsas.
 */

import { blank, curve, smooth, noise, filter, shape, mix, sing, strike, tick, BODIES, loose, throat, water, grains, puff, pluck } from './dsp.js';

const ring = (out, at, f, t60, vel, r, body = 'brass', contact = 0.0004) => strike(out, at, loose(BODIES[body](f, t60), r, 0.006), { vel, contact, r });
const knock = (out, at, f, vel, r, t60 = 0.09) => { strike(out, at, loose(BODIES.wood(f, t60), r, 0.04), { vel, contact: 0.0012, r }); tick(out, at, { f: f * 3.2, vel: 0.25 * vel, r }); };
const clank = (out, at, f, vel, r, t60 = 0.35) => { strike(out, at, loose(BODIES.sheet(f, t60), r, 0.05), { vel: vel * 0.5, contact: 0.0003, r }); tick(out, at, { f: 3500, vel: 0.3 * vel, r }); };
const step = (out, at, vel, r) => { puff(out, at, { dur: 0.05, a: 0.004, f: r.in(320, 480), q: 1, vel: 0.7 * vel, r }); tick(out, at + 0.012, { f: r.in(1600, 2400), q: 1, dur: 0.012, vel: 0.35 * vel, r }); };

export const STREET = {
  car(r) { // un coche que pasa: sobre todo ruedas, con el motor detrás; baja de tono al alejarse
    const d = r.in(2.4, 3.6);
    const out = blank(d);
    const mid = d * r.in(0.42, 0.5);
    const near = (t) => 1 / (1 + ((t - mid) / 0.42) ** 2);
    const edge = (t) => smooth(t / 0.4) * smooth((d - t) / 0.6);
    const tyre = r.in(620, 1000);
    mix(out, shape(filter(noise(d, r), 'band', (t) => tyre * (1.12 - 0.24 * smooth((t - mid) / 0.8 + 0.5)) * (0.8 + 0.5 * near(t)), 0.75), (t) => edge(t) * (0.1 + 0.9 * near(t))), 0, 1);
    mix(out, shape(filter(noise(d, r, 'white'), 'high', 3000, 0.6), (t) => edge(t) * near(t) ** 2), 0, 0.05);
    const f = r.in(62, 88);
    mix(out, throat(d, r, { f: (t) => f * (1.06 - 0.12 * smooth((t - mid) / 0.7 + 0.5)), jitter: 0.015, rough: 0.2, breath: 0, soft: 0.6, amp: (t) => edge(t) * near(t) ** 0.7, formants: [[190, 1.4, 1], [420, 1.6, 0.6], [900, 2, 0.18]] }), 0, 0.5);
    return out;
  },
  truck(r) { // camión: más lento, con el traqueteo del diésel
    const d = r.in(3.6, 4.8);
    const out = blank(d);
    const mid = d * 0.48;
    const near = (t) => 1 / (1 + ((t - mid) / 0.75) ** 2);
    const edge = (t) => smooth(t / 0.6) * smooth((d - t) / 0.8);
    mix(out, shape(filter(noise(d, r), 'band', (t) => 480 * (0.8 + 0.4 * near(t)), 0.6), (t) => edge(t) * near(t)), 0, 0.8);
    const f = r.in(27, 34);
    mix(out, throat(d, r, { f: (t) => f * (1.05 - 0.1 * smooth((t - mid) / 1 + 0.5)), jitter: 0.02, rough: 0.35, breath: 0.12, soft: 0.2, amp: (t) => edge(t) * (0.15 + 0.85 * near(t)), formants: [[170, 1.5, 1.2], [360, 2, 0.9], [780, 2.5, 0.5], [1500, 3, 0.22]] }), 0, 0.9);
    return out;
  },
  moped(r) { // una moto pequeña que pasa: explosiones, no zumbido
    const d = r.in(2.4, 3.4);
    const mid = d * 0.42;
    const near = (t) => 1 / (1 + ((t - mid) / 0.42) ** 2);
    const f = r.in(66, 84);
    const rev = curve([[0, 0.8], [d * 0.38, 1.08], [d * 0.55, 1], [d * 0.6, 0.8], [d, 1.05]]);
    const e = (t) => smooth(t / 0.4) * smooth((d - t) / 0.7) * (0.08 + 0.92 * near(t));
    const out = throat(d, r, { f: (t) => f * rev(t) * (1.07 - 0.14 * smooth((t - mid) / 0.6 + 0.5)), jitter: 0.08, rough: 0.75, breath: 0.5, soft: 0.25, amp: e, formants: [[240, 1.4, 1], [560, 1.6, 0.9], [1250, 1.8, 0.5], [2400, 2, 0.15]] });
    return mix(out, shape(filter(noise(d, r), 'band', 850, 0.7), e), 0, 0.5);
  },
  bus(r) { // el autobús frena, suelta aire y abre la puerta
    const out = blank(3.4);
    const f = r.in(30, 36);
    mix(out, throat(2, r, { f: curve([[0, f * 1.4], [1.3, f], [2, f]]), jitter: 0.02, rough: 0.3, breath: 0.1, soft: 0.25, amp: curve([[0, 0], [0.4, 1], [1.3, 0.55], [2, 0]]), formants: [[180, 1.5, 1], [400, 2, 0.7], [820, 2, 0.3]] }), 0, 0.7);
    puff(out, 1.35, { dur: 0.75, a: 0.015, f: (t) => 4200 - 2600 * t, q: 0.6, color: 'white', vel: 0.55, r });
    puff(out, 2.25, { dur: 0.6, a: 0.12, f: 1100, q: 0.8, vel: 0.45, r });
    knock(out, 2.72, 210, 0.7, r);
    return out;
  },
  horn(r) { // un toque de claxon, educado: uno corto, o dos
    const out = blank(1);
    const f = r.pick([392, 415, 440]);
    for (let i = 0, t = 0.02, n = r.int(1, 2); i < n; i++) {
      const d = i === n - 1 ? r.in(0.16, 0.3) : 0.1;
      const e = curve([[0, 0], [0.015, 1], [d - 0.03, 0.9], [d, 0]]);
      for (const k of [1, 1.255]) mix(out, throat(d, r, { f: f * k, jitter: 0.002, soft: 0.2, breath: 0.01, amp: e, formants: [[900, 1.6, 1], [2100, 2.5, 0.9], [3300, 3, 0.35]] }), t, 0.6);
      t += d + 0.09;
    }
    return out;
  },
  bike(r) { // el timbre de una bicicleta
    const out = blank(1.7);
    const f = r.in(2250, 2750);
    for (let b = 0, t = 0.02, n = r.int(1, 2); b < n; b++, t += 0.42) for (let i = 0; i < 6; i++) ring(out, t + i * 0.043, f * (i % 2 ? 1.013 : 1), 0.6, i % 2 ? 0.55 : 0.9, r);
    return out;
  },
  crossing(r) { // el semáforo para ciegos
    const out = blank(2.4);
    const f = r.in(1850, 2050);
    for (let i = 0; i < 6; i++) sing(out, 0.03 + i * 0.38, 0.085, (t) => f * (1 - t * 1.6), (t) => Math.sin((Math.PI * t) / 0.085) ** 0.7, [[1, 1], [2, 0.12], [3, 0.1]]);
    return out;
  },
  steps(r) { // alguien pasa andando
    const out = blank(3);
    const gap = r.in(0.46, 0.6);
    for (let i = 0, n = r.int(4, 5); i < n; i++) step(out, 0.03 + i * gap * r.in(0.98, 1.02), (i % 2 ? 0.8 : 1) * Math.sin((Math.PI * (i + 1)) / (n + 1)), r);
    return out;
  },
  snowSteps(r) { // pasos en la nieve: crujen
    const out = blank(3.4);
    const gap = r.in(0.56, 0.7);
    for (let i = 0; i < 5; i++) {
      const t = 0.05 + i * gap;
      const v = Math.sin((Math.PI * (i + 1)) / 6);
      grains(out, r, { from: t, to: t + 0.2, rate: (q) => 900 * Math.sin((Math.PI * (q - t)) / 0.2) + 5, lo: 600, hi: 2100, len: [0.004, 0.012], vel: 0.6 * v, q: 0.9 });
      puff(out, t, { dur: 0.24, a: 0.1, f: 560, q: 0.7, vel: 0.55 * v, r });
    }
    return out;
  },
  carDoor(r) { // alguien baja del coche y cierra; pita el mando
    const out = blank(1.6);
    tick(out, 0.02, { f: 1800, vel: 0.4, r });
    puff(out, 0.42, { dur: 0.16, a: 0.003, f: 210, q: 0.8, vel: 1.5, r });
    clank(out, 0.42, 310, 0.35, r, 0.1);
    for (const t of [0.95, 1.08]) sing(out, t, 0.05, 2500, (q) => Math.sin((Math.PI * q) / 0.05) * 0.16, [[1, 1], [2, 0.2]]);
    return out;
  },
  train(r) { // un tren lejano que cruza el campo
    const d = 6.5;
    const out = blank(d);
    const e = hill(d);
    for (let t = 1.2; t < d - 0.4; t += 0.62) for (const q of [0, 0.13]) { clank(out, t + q, 420, 0.5 * e(t), r, 0.08); puff(out, t + q, { dur: 0.1, a: 0.006, f: 300, vel: 0.7 * e(t), r }); }
    return mix(out, shape(filter(noise(d, r), 'band', 420, 0.6), e), 0, 0.3);
  },
  plane(r) { // un avión muy alto
    const d = 9;
    const x = noise(d, r, 'brown');
    filter(x, 'low', curve([[0, 900], [d * 0.5, 700], [d, 260]]), 0.8);
    return shape(x, hill(d));
  },
};
function hill(d) { return (t) => Math.sin(Math.PI * Math.min(1, Math.max(0, t / d))) ** 1.3; }

export const PLACES = {
  shopBell(r) { // la campanilla de la puerta: salta varias veces y se queda temblando
    const out = blank(1.7);
    const f = r.in(2100, 2700);
    for (let i = 0, t = 0.02, n = r.int(4, 7); i < n; i++) { ring(out, t, f * (i % 2 ? 1.31 : 1), 0.7, (1 - i / (n + 2)) * r.in(0.6, 1), r); t += r.in(0.05, 0.12); }
    return out;
  },
  coffee(r) { // cucharilla y taza en la terraza
    const out = blank(2.2);
    const f = r.in(1750, 2300);
    if (r() < 0.6) { const w = r.in(0.13, 0.17); for (let i = 0, n = r.int(4, 7); i < n; i++) ring(out, 0.03 + i * w, f * r.in(0.98, 1.05), 0.13, r.in(0.3, 0.6), r, 'cup'); }
    const t = r.in(1.1, 1.3);
    ring(out, t, f * 0.72, 0.16, 1, r, 'cup', 0.0008);
    ring(out, t + 0.035, f * 1.6, 0.12, 0.5, r, 'cup');
    return out;
  },
  plates(r) { // platos y cubiertos
    const out = blank(1.8);
    for (let t = 0.03, i = 0, n = r.int(3, 6); i < n; i++) { ring(out, t, r.in(1300, 3200), r.in(0.1, 0.22), r.in(0.3, 1), r, 'cup'); t += r.in(0.08, 0.36); }
    return out;
  },
  shears(r) { // la florista: tijeras y pulverizador
    const out = blank(1.8);
    for (let i = 0, n = r.int(2, 3); i < n; i++) { const t = 0.03 + i * 0.27; puff(out, t, { dur: 0.09, a: 0.05, f: 5200, q: 1.5, color: 'white', vel: 0.35, r }); ring(out, t + 0.085, 3900, 0.05, 0.6, r, 'sheet'); }
    for (const t of [1.05, 1.36]) puff(out, t, { dur: 0.2, a: 0.03, f: 6200, q: 0.6, color: 'white', vel: 0.4, r });
    return out;
  },
  crate(r) { // cajas de madera: fruta y mercado
    const out = blank(1.4);
    const f = r.in(230, 330);
    knock(out, 0.03, f, 1, r, 0.12);
    knock(out, 0.1, f * 1.4, 0.45, r);
    if (r() < 0.7) { knock(out, r.in(0.5, 0.7), f * 0.9, 0.8, r, 0.12); }
    grains(out, r, { from: 0.12, to: 0.45, rate: 60, lo: 700, hi: 2200, len: [0.004, 0.012], vel: 0.3 });
    return out;
  },
  oven(r) { // «¡tin!»: pan recién hecho
    const out = blank(1.8);
    ring(out, 0.02, r.in(1950, 2150), 1.5, 1, r, 'bar', 0.0003);
    clank(out, 1.05, 260, 0.6, r, 0.14);
    return out;
  },
  till(r) { // caja registradora
    const out = blank(1.7);
    for (let i = 0; i < 3; i++) tick(out, 0.02 + i * 0.075, { f: 1900, vel: 0.7, r });
    ring(out, 0.3, r.in(2250, 2450), 0.9, 0.9, r, 'bar', 0.0003);
    puff(out, 0.34, { dur: 0.22, a: 0.12, f: 700, vel: 0.5, r });
    for (let i = 0; i < 5; i++) ring(out, 0.62 + i * r.in(0.03, 0.06), r.in(3400, 5200), 0.12, r.in(0.15, 0.4), r, 'cup');
    return out;
  },
  sizzle(r) { // la plancha del puesto
    const d = r.in(2.2, 3.2);
    const out = blank(d);
    const e = curve([[0, 0], [0.08, 1], [0.7, 0.55], [d, 0]]);
    mix(out, shape(filter(noise(d, r, 'white'), 'high', 3600, 0.6), e), 0, 0.09);
    grains(out, r, { from: 0.02, to: d - 0.1, rate: (t) => 380 * e(t) + 5, lo: 2600, hi: 8000, len: [0.0008, 0.004], vel: 0.9 });
    for (const t of [r.in(0.6, 0.9), r.in(1.2, 1.7)]) ring(out, t, r.in(1500, 1900), 0.12, 0.35, r, 'sheet');
    return out;
  },
  keys(r) { // teclas de oficina
    const out = blank(2);
    for (let t = 0.03; t < 1.75; t += r() < 0.14 ? r.in(0.22, 0.4) : r.in(0.07, 0.15)) { const v = r.in(0.5, 1); tick(out, t, { f: r.in(1700, 3100), q: 1.4, dur: 0.012, vel: v, r }); puff(out, t, { dur: 0.03, a: 0.002, f: 420, vel: 0.35 * v, r }); }
    return out;
  },
  phone(r) { // un teléfono de los de antes, dos veces
    const out = blank(2.4);
    const f = r.in(1350, 1550);
    for (const at of [0.02, 1.15]) for (let i = 0; i < 13; i++) ring(out, at + i * 0.045, f * (i % 2 ? 1.24 : 1), 0.35, i % 2 ? 0.5 : 0.7, r);
    return out;
  },
  whistle(r) { // sirena de vapor del cambio de turno
    const d = r.in(1.6, 2.1);
    const out = blank(d + 0.1);
    const e = curve([[0, 0], [0.18, 1], [d - 0.35, 0.95], [d, 0]]);
    const bend = curve([[0, 0.88], [0.2, 1], [d - 0.3, 1], [d, 0.86]]);
    for (const [f, g] of [[440, 1], [554, 0.8], [659, 0.7]]) sing(out, 0.02, d, (t) => f * bend(t) * (1 + 0.003 * Math.sin(38 * t)), (t) => e(t) * g * 0.4, [[1, 1], [2, 0.3], [3, 0.16]]);
    return mix(out, shape(filter(noise(d, r, 'white'), 'band', 1500, 0.7), e), 0.02, 0.22);
  },
  anvil(r) { // taller: martillo sobre hierro
    const out = blank(2.6);
    const f = r.in(820, 1150);
    const gap = r.in(0.42, 0.55);
    for (let i = 0, n = r.int(3, 4); i < n; i++) { const t = 0.03 + i * gap; ring(out, t, f, 0.75, r.in(0.8, 1), r, 'bar', 0.0002); tick(out, t, { f: 3800, vel: 0.5, r }); ring(out, t + 0.13, f * 1.02, 0.3, 0.22, r, 'bar', 0.0002); }
    return out;
  },
  ratchet(r) { // llave de carraca
    const out = blank(1.8);
    for (const at of [0.03, 0.85]) { let t = at; for (let i = 0; i < 12; i++) { const v = r.in(0.5, 1); tick(out, t, { f: r.in(2500, 3400), q: 1.3, dur: 0.01, vel: 0.7 * v, r }); strike(out, t, loose(BODIES.bar(1700, 0.035), r, 0.03), { vel: 0.5 * v, r }); t += 0.036 + 0.02 * r() + 0.0016 * i; } }
    return out;
  },
  pick(r) { // cantera: pico, piedra y grava que rueda
    const out = blank(2.4);
    for (const t of [0.03, r.in(0.8, 0.95)]) {
      strike(out, t, loose([[1500, 0.6, 0.06], [2300, 0.5, 0.05], [3700, 0.4, 0.04], [620, 0.5, 0.05]], r, 0.08), { vel: 1, contact: 0.0002, r });
      tick(out, t, { f: 3000, vel: 0.9, r });
      grains(out, r, { from: t + 0.07, to: t + 0.65, rate: (q) => 110 * (1 - (q - t) / 0.7) + 4, lo: 900, hi: 3400, len: [0.004, 0.014], vel: 1, q: 2.5 });
    }
    return out;
  },
  sawmill(r) { // sierra circular que entra en un tronco, y el tronco que cae
    const d = r.in(2, 2.6);
    const out = blank(d + 0.9);
    const f = r.in(560, 640);
    const load = curve([[0, 1], [0.45, 1.02], [0.7, 0.8], [d - 0.5, 0.76], [d - 0.3, 1], [d, 0.98]]);
    const e = curve([[0, 0], [0.4, 0.4], [0.75, 1], [d - 0.5, 0.95], [d - 0.3, 0.4], [d, 0]]);
    mix(out, throat(d, r, { f: (t) => f * load(t), jitter: 0.02, rough: 0.45, breath: 0.5, soft: 0.1, amp: e, formants: [[1250, 1.6, 1], [2500, 2, 0.8], [4300, 2, 0.4]] }), 0.02, 0.8);
    knock(out, d + 0.12, 165, 1.3, r, 0.16);
    knock(out, d + 0.33, 190, 0.6, r, 0.12);
    return out;
  },
  reversing(r) { // carretilla marcha atrás y persiana del muelle
    const out = blank(3.4);
    const f = r.in(1080, 1220);
    for (let i = 0, n = r.int(3, 4); i < n; i++) sing(out, 0.03 + i * 0.7, 0.3, f, (t) => Math.min(1, t * 200) * Math.min(1, (0.3 - t) * 200) * 0.7, [[1, 1], [2, 0.12], [3, 0.2]]);
    return out;
  },
  shutter(r) { // persiana metálica que sube o baja, y golpea al final
    const d = r.in(0.9, 1.2);
    const out = blank(d + 0.5);
    for (let t = 0.02, i = 0; t < d; i++) { clank(out, t, r.in(680, 920), 0.55 * (0.5 + t / d / 2), r, 0.05); t += 0.052 - 0.022 * (t / d); }
    puff(out, 0.02, { dur: d, a: 0.3, f: 1500, q: 0.6, vel: 0.4, r });
    clank(out, d + 0.03, 240, 1.3, r, 0.24);
    return out;
  },
  relay(r) { // laboratorio: relés y un zumbido limpio
    const out = blank(2);
    const e = curve([[0, 0], [0.3, 1], [1.5, 0.9], [2, 0]]);
    sing(out, 0, 2, 220, (t) => e(t) * 0.12, [[1, 1], [2, 0.6], [3, 0.35], [5, 0.12]]);
    for (const t of [0.05, r.in(0.5, 0.7), r.in(0.8, 1.4)]) { tick(out, t, { f: 2800, q: 2, vel: 1, r }); ring(out, t, 1800, 0.05, 0.4, r, 'bar'); }
    return out;
  },
  data(r) { // pantallas que contestan, en tono bajo y sin chirriar
    const out = blank(1.2);
    const f = r.pick([784, 880, 988]);
    for (let i = 0, n = r.int(3, 5); i < n; i++) ring(out, 0.02 + i * 0.09, f * r.pick([1, 1.25, 1.5]), 0.16, 0.6, r, 'marimba');
    return out;
  },
  cowbell(r) { // cencerro
    const out = blank(2.4);
    const f = r.in(540, 690);
    for (let i = 0, t = 0.03, n = r.int(3, 6); i < n; i++) { strike(out, t, loose([[f, 1, 0.45], [f * 1.51, 0.8, 0.35], [f * 2.4, 0.45, 0.2], [f * 3.6, 0.3, 0.12]], r, 0.01), { vel: r.in(0.4, 1), contact: 0.0005, r }); t += r.in(0.16, 0.5); }
    return out;
  },
  tractor(r) { // tractor al fondo del huerto
    const d = r.in(4, 5.5);
    const f = r.in(17, 21);
    return throat(d, r, { f: (t) => f * (1 + 0.12 * Math.sin(1.3 * t)), jitter: 0.04, rough: 0.4, breath: 0.05, soft: 0.3, amp: (t) => hill(d)(t), formants: [[230, 2.5, 1.2], [520, 3, 0.8], [1100, 3, 0.35]] });
  },
  schoolBell(r) { // el timbre del recreo
    const out = blank(2);
    const f = r.in(980, 1120);
    for (let i = 0; i < 24; i++) ring(out, 0.02 + i * 0.052, f * (i % 2 ? 1.004 : 1), 0.3, r.in(0.45, 0.6), r);
    return out;
  },
  ball(r) { // balón que bota: patio y pista
    const out = blank(2.2);
    const f = r.in(165, 215);
    if (r() < 0.6) { for (let i = 0, t = 0.03, n = r.int(3, 6); i < n; i++) { bounce(out, t, f, r.in(0.8, 1), r); t += r.in(0.36, 0.44); } } else { for (let t = 0.03, gap = 0.55, v = 1; gap > 0.07; gap *= 0.74, v *= 0.78) { bounce(out, t, f, v, r); t += gap; } }
    return out;
  },
  tennis(r) { // raqueta, bote, raqueta
    const out = blank(3);
    for (let i = 0, t = 0.03, n = r.int(3, 4); i < n; i++) { strike(out, t, loose([[520, 1, 0.06], [980, 0.5, 0.04], [1900, 0.2, 0.03]], r, 0.05), { vel: i % 2 ? 0.7 : 1, contact: 0.001, r }); tick(out, t, { f: 1400, vel: 0.4, r }); bounce(out, t + 0.42, 330, 0.3, r); t += r.in(0.72, 0.85); }
    return out;
  },
  carillon(r) { // la universidad da la hora: una frase de cuatro campanas
    const out = blank(5);
    const f = 523;
    const tune = r.pick([[1.25, 1, 1.122, 0.749], [1, 1.122, 1.25, 1], [1.25, 1.122, 1, 0.749], [0.749, 1.122, 1.25, 1]]);
    tune.forEach((k, i) => ring(out, 0.03 + i * 0.62, f * k, 2.4, 0.8, r, 'bell', 0.0008));
    return out;
  },
  tower(r) { // la campana grande del ayuntamiento
    const out = blank(4.2);
    ring(out, 0.03, r.in(300, 312), 4, 1, r, 'bell', 0.001);
    return out;
  },
  fireBell(r) { // la campana del parque de bomberos
    const out = blank(2.6);
    const f = r.in(760, 860);
    for (let i = 0; i < 7; i++) ring(out, 0.02 + i * 0.17, f, 1.1, i % 2 ? 0.65 : 0.9, r);
    return out;
  },
  hose(r) { // baldean el garaje
    const d = r.in(2.2, 3);
    const out = blank(d);
    const e = curve([[0, 0], [0.25, 1], [d - 0.4, 0.9], [d, 0]]);
    mix(out, shape(filter(noise(d, r, 'white'), 'band', 3000, 0.5), e), 0, 0.3);
    return water(out, r, { from: 0.2, to: d - 0.2, rate: 90, lo: 600, hi: 2600, vel: 0.4 });
  },
  bamboo(r) { // carillón de bambú del jardín
    const out = blank(3.4);
    const f = r.in(560, 680);
    for (let i = 0, t = 0.03, n = r.int(5, 9); i < n; i++) { strike(out, t, loose([[f * r.pick([1, 1.125, 1.26, 1.5, 1.68]), 1, 0.11], [f * 2.9, 0.3, 0.05]], r, 0.01), { vel: r.in(0.35, 1), contact: 0.001, r }); t += r.in(0.06, 0.55); }
    return out;
  },
  chimes(r) { // carillón de viento en un porche
    const out = blank(4);
    const f = r.in(1080, 1250);
    for (let i = 0, t = 0.03, n = r.int(5, 9); i < n; i++) { ring(out, t, f * r.pick([1, 1.122, 1.335, 1.498, 1.682]), 1.8, r.in(0.25, 0.8), r, 'bar', 0.0006); t += r.in(0.08, 0.5); }
    return out;
  },
  hum(r) { // transformadores: un zumbido cálido y un relé
    const out = blank(3);
    const e = curve([[0, 0], [0.6, 1], [2.3, 1], [3, 0]]);
    sing(out, 0, 3, 100, (t) => e(t) * 0.3 * (1 + 0.1 * Math.sin(9 * t)), [[1, 0.4], [2, 1], [3, 0.4], [4, 0.5], [6, 0.25], [8, 0.12]]);
    tick(out, 0.9, { f: 2200, q: 1.6, dur: 0.02, vel: 0.8, r });
    return out;
  },
  tank(r) { // torre de agua: una gota en un depósito enorme
    const out = blank(2.8);
    for (const t of [0.05, r.in(0.9, 1.3)]) { const f = r.in(620, 900); for (let i = 0; i < 6; i++) strike(out, t + i * 0.11 + i * i * 0.007, [[f, 1, 0.12], [f * 1.52, 0.4, 0.08], [240, 0.5, 0.25]], { vel: 0.62 ** i, contact: 0.0015, r }); }
    return out;
  },
  doorbell(r) { // «din-don»
    const out = blank(2.4);
    const f = r.pick([622, 659, 698]);
    ring(out, 0.03, f * 1.26, 1.3, 0.8, r, 'bar', 0.0012);
    ring(out, 0.5, f, 1.7, 0.9, r, 'bar', 0.0012);
    return out;
  },
  broom(r) { // alguien barre la puerta
    const out = blank(3);
    const gap = r.in(0.6, 0.75);
    for (let i = 0; i < 4; i++) { const t = 0.04 + i * gap; grains(out, r, { from: t, to: t + 0.32, rate: (q) => 900 * Math.sin((Math.PI * (q - t)) / 0.32) + 5, lo: 1900, hi: 5200, len: [0.002, 0.008], vel: 0.8 }); puff(out, t, { dur: 0.34, a: 0.14, f: 2400, q: 0.7, color: 'white', vel: 0.16, r }); }
    return out;
  },
  mower(r) { // el cortacésped de un vecino, a lo lejos
    const d = r.in(5, 7);
    const f = r.in(48, 56);
    const load = curve([[0, 0.7], [0.6, 1], [d * 0.45, 0.93], [d * 0.6, 1.02], [d - 0.6, 1], [d, 0.8]]);
    return throat(d, r, { f: (t) => f * load(t), jitter: 0.03, rough: 0.35, breath: 0.35, soft: 0.2, amp: curve([[0, 0], [0.8, 1], [d - 1.2, 0.9], [d, 0]]), formants: [[260, 2, 1], [620, 2, 0.7], [1700, 2, 0.35]] });
  },
  iceCream(r) { // el carrito de los helados: una caja de música que pasa (melodía propia)
    const out = blank(6.4);
    const tune = r.pick([[0, 4, 7, 4, 9, 7, 4, null, 2, 5, 9, 5, 7, null, 0], [7, 4, 0, 4, 7, 7, 9, null, 7, 5, 2, 5, 4, null, 0]]);
    tune.forEach((n, i) => { if (n !== null) ring(out, 0.05 + i * 0.29, 1047 * 2 ** (n / 12), 0.7, 0.35 + 0.65 * Math.sin((Math.PI * (i + 2)) / 18), r, 'bar', 0.0005); });
    return out;
  },
  guitar(r) { // el músico de la plaza: un par de compases
    const out = blank(7);
    const chords = r.pick([[[45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 55, 59, 67]], [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [50, 57, 62, 65, 69], [43, 55, 59, 62, 67]]]);
    const order = r.pick([[0, 2, 3, 4, 3, 2], [0, 3, 2, 4, 2, 3], [0, 1, 2, 3, 4, 3]]);
    const beat = r.in(0.21, 0.26);
    chords.forEach((c, b) => order.forEach((s, i) => pluck(out, 0.03 + (b * 6 + i) * beat + r.in(0, 0.012), 440 * 2 ** ((c[s] - 69) / 12), { dur: 1.5, bright: r.in(0.35, 0.5), t60: 1.8, pos: 0.2, vel: (i ? 0.55 : 0.85) * r.in(0.85, 1), r })));
    mix(out, filter(out.slice(), 'band', 210, 1.6), 0, 0.7); // la caja de la guitarra
    return out;
  },
  fireworks(r) { // cohetes lejanos: noche de fiesta
    const out = blank(5);
    for (let i = 0, t = 0.1, n = r.int(2, 4); i < n; i++) {
      sing(out, t, 0.7, (q) => 900 + 900 * q, (q) => 0.05 * Math.sin((Math.PI * q) / 0.7), [[1, 1], [2.02, 0.3]]);
      puff(out, t + 0.75, { dur: 0.9, a: 0.004, f: 260, q: 0.6, vel: 2, r });
      grains(out, r, { from: t + 0.95, to: t + 1.9, rate: (q) => 140 * (t + 1.95 - q) + 2, lo: 1500, hi: 5500, len: [0.002, 0.007], vel: 0.8 });
      t += r.in(0.6, 1.2);
    }
    return out;
  },
};
function bounce(out, t, f, vel, r) { strike(out, t, loose(BODIES.drum(f, 0.11), r, 0.02), { vel, contact: 0.002, r }); strike(out, t, [[f * 5.1, 0.12, 0.12]], { vel, contact: 0.0005, r }); puff(out, t, { dur: 0.04, a: 0.002, f: 900, vel: 0.35 * vel, r }); }

export const WORKS = {
  nails(r) { // clavar un clavo: cada golpe suena más agudo, y vuelta a empezar
    const out = blank(2.8);
    let t = 0.03;
    for (let c = 0; c < 2; c++) {
      const f = r.in(420, 560);
      for (let i = 0, n = r.int(3, 4); i < n; i++) { knock(out, t, f * (1 + i * 0.09), 0.9 + 0.1 * i, r, 0.07); ring(out, t, 2300 * (1 + i * 0.12), 0.08, 0.35, r, 'bar', 0.0002); t += r.in(0.24, 0.29); }
      t += r.in(0.3, 0.45);
    }
    return out;
  },
  drill(r) { // taladro: engranajes que raspan y se frenan al entrar
    const d = r.in(1.2, 1.9);
    const f = r.in(105, 130);
    const load = curve([[0, 0.4], [0.18, 1.1], [0.4, 0.92], [d - 0.3, 0.88], [d - 0.2, 1.12], [d, 0.4]]);
    return throat(d, r, { f: (t) => f * load(t), jitter: 0.08, rough: 0.8, breath: 1.1, soft: 0.25, amp: curve([[0, 0], [0.06, 0.8], [d - 0.2, 1], [d, 0]]), formants: [[640, 2, 1], [1500, 2, 0.9], [3100, 2, 0.5]] });
  },
  planks(r) { // descargan tablones
    const out = blank(1.8);
    const f = r.in(260, 340);
    for (let i = 0, t = 0.03, n = r.int(3, 5); i < n; i++) { knock(out, t, f * r.in(0.85, 1.2), r.in(0.6, 1), r, 0.13); t += r.in(0.06, 0.3); }
    return out;
  },
  shovel(r) { // pala en la grava
    const out = blank(2.8);
    for (let i = 0; i < 2; i++) {
      const t = 0.04 + i * 1.3;
      grains(out, r, { from: t, to: t + 0.32, rate: 420, lo: 1500, hi: 4300, len: [0.003, 0.01], vel: 0.9, q: 1.6 });
      ring(out, t + 0.02, 1650, 0.12, 0.18, r, 'sheet');
      grains(out, r, { from: t + 0.62, to: t + 1, rate: (q) => 420 * (t + 1.02 - q) + 4, lo: 800, hi: 2700, len: [0.004, 0.012], vel: 0.9, q: 1.5 });
    }
    return out;
  },
  weld(r) { // soldadura: chisporroteo eléctrico
    const d = r.in(1.3, 2.1);
    const out = blank(d);
    const e = curve([[0, 0], [0.03, 1], [d - 0.1, 0.85], [d, 0]]);
    grains(out, r, { from: 0.01, to: d - 0.05, rate: (t) => 520 * (0.6 + 0.4 * Math.sin(31 * t)), lo: 2400, hi: 7500, len: [0.001, 0.005], vel: 0.9 });
    return mix(out, throat(d, r, { f: 100, rough: 0.6, breath: 0.4, amp: e, formants: [[900, 1.4, 1], [3200, 1.6, 0.9]] }), 0, 0.25);
  },
};
