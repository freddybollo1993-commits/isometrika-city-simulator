/**
 * MESA DE MEZCLAS
 * Cuatro grupos (música, ambiente, efectos y avisos) y un mismo patio con eco para todos: lo lejano suena más apagado y
 * con más eco, que es como el oído mide la distancia. Al final, un limitador para que nada sature.
 */

import { rng } from './forge/dsp.js';

export const LEVELS = { music: 0.5, ambient: 1.05, fx: 0.6, alert: 0.8 };

/** El eco de una calle: unos rebotes sueltos y una cola que se oscurece. */
function yard(ctx) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * 1.5);
  const buffer = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const r = rng(11 + c);
    const x = buffer.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      lp += (0.55 * Math.exp(-t * 2.4) + 0.05) * (r() * 2 - 1 - lp);
      x[i] = lp * Math.exp(-t * 4.6) * Math.min(1, t * 40) * 0.6;
    }
    for (let k = 0; k < 7; k++) x[Math.floor(sr * r.in(0.011, 0.085))] += r.in(0.2, 0.5) * (r() < 0.5 ? -1 : 1);
  }
  return buffer;
}

export function createMixer(ctx) {
  const master = ctx.createGain();
  master.gain.value = 3; // pensado para el altavoz de un teléfono; de los picos se ocupa el limitador
  const low = ctx.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 95; // lo que un teléfono no puede dar
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.knee.value = 8;
  limit.ratio.value = 10;
  limit.attack.value = 0.004;
  limit.release.value = 0.2;
  master.connect(low);
  low.connect(limit);
  limit.connect(ctx.destination);

  const echo = ctx.createConvolver();
  echo.buffer = yard(ctx);
  echo.connect(master);

  const bus = {};
  const wet = {};
  const ducks = {};
  for (const [id, level] of Object.entries(LEVELS)) {
    // cada grupo lleva dos caminos con el mismo volumen: el directo y el del eco
    bus[id] = ctx.createGain();
    bus[id].gain.value = level;
    wet[id] = ctx.createGain();
    wet[id].gain.value = level;
    ducks[id] = [ctx.createGain(), ctx.createGain()];
    bus[id].connect(ducks[id][0]);
    ducks[id][0].connect(master);
    wet[id].connect(ducks[id][1]);
    ducks[id][1].connect(echo);
  }

  return {
    ctx,
    master,
    out: limit,
    bus,
    wet,
    /** Volumen de un grupo, de 0 a 1, sin saltos. */
    level(id, k, t = ctx.currentTime) {
      for (const g of [bus[id], wet[id]]) g.gain.setTargetAtTime(LEVELS[id] * k, t, 0.15);
    },
    /** Aparta la música y el ambiente mientras suena un aviso. */
    duck(t, dur) {
      for (const [id, k] of [['music', 0.35], ['ambient', 0.4]]) {
        for (const { gain } of ducks[id]) {
          gain.cancelScheduledValues(t);
          gain.setTargetAtTime(k, t, 0.05);
          gain.setTargetAtTime(1, t + dur, 0.5);
        }
      }
    },
    /**
     * Toca una toma. x: izquierda −1, derecha 1 · far: 0 delante, 1 en el horizonte · vol, rate, room (cuánto eco).
     * Devuelve { source, gain } por si hay que seguirle el volumen.
     */
    play(id, buffer, t, { x = 0, far = 0, vol = 1, rate = 1, room = 0.25 } = {}) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = vol * (1 - 0.62 * far);
      let last = source;
      if (far > 0.05) { // el aire se come los agudos
        const air = ctx.createBiquadFilter();
        air.type = 'lowpass';
        air.Q.value = 0.4;
        air.frequency.value = 900 + 12000 * (1 - far) ** 2.2;
        last.connect(air);
        last = air;
      }
      last.connect(gain);
      if (x && ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.85, Math.min(0.85, x));
        gain.connect(pan);
        pan.connect(bus[id]);
      } else gain.connect(bus[id]);
      const send = ctx.createGain();
      send.gain.value = room + 0.55 * far;
      gain.connect(send);
      send.connect(wet[id]);
      source.start(t);
      return { source, gain };
    },
  };
}
