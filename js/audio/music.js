/**
 * MÚSICA
 * Viñetas cortas con mucho silencio entre medias: la ciudad se tiene que oír. Cada estación tiene sus melodías (propias,
 * escritas para el juego), su compás y sus instrumentos, y la hora cambia el arreglo: al amanecer, casi un solo
 * instrumento; a mediodía, el grupo entero; de noche, despacio y lejos.
 */

import { hz as _hz } from './forge/play.js';

export const hz = _hz;
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** «F#5» → 78 */
export const midiOf = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (Number(m[3]) + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
/** «F#5:3 E5:1 -:2» → [{ at, len, midi }], en corcheas. */
const tune = (s) => { let at = 0; return s.trim().split(/[\s|]+/).map((w) => { const [n, l] = w.split(':'); const note = { at, len: Number(l), midi: n === '-' ? null : midiOf(n) }; at += note.len; return note; }).filter((n) => n.midi !== null); };

const CHORD = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 10], maj: [0, 4, 11], sus: [0, 5, 7] };
/** «Bm», «Bb», «Cmaj» → { root: nota grave, notes: acorde en el registro medio } */
export function chordOf(name) {
  const [, n, acc, q] = /^([A-G])([#b]?)(.*)$/.exec(name);
  let root = STEP[n] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 36;
  if (root < 40) root += 12;
  const notes = CHORD[q].map((i) => { let m = root + 12 + i; while (m < 55) m += 12; while (m > 67) m -= 12; return m; }).sort((a, b) => a - b);
  return { root, notes };
}

/** Melodías: `bar` corcheas por compás, `eighth` segundos por corchea, acordes por compás («/» parte el compás en dos). */
export const THEMES = {
  spring: [
    { name: 'Brotes', bar: 6, eighth: 0.27, chords: 'D A Bm G D E7 G/A D', tune: 'F#5:3 E5:1 D5:2 | E5:4 A4:2 | D5:3 C#5:1 B4:2 | D5:4 -:2 | F#5:3 G#5:1 A5:2 | G#5:2 E5:4 | G5:2 F#5:2 E5:2 | D5:6' },
    { name: 'Ventanas abiertas', bar: 8, eighth: 0.235, chords: 'G D Em C G Bm C/D G', tune: 'D5:2 G5:3 A5:1 B5:2 | A5:4 F#5:2 D5:2 | E5:2 G5:2 B5:3 A5:1 | G5:6 -:2 | D5:2 G5:3 A5:1 B5:2 | D6:3 B5:1 F#5:4 | E5:2 G5:2 F#5:2 A5:2 | G5:8' },
    { name: 'Bicicletas', bar: 6, eighth: 0.22, chords: 'A D A E F#m D E A', tune: 'C#5:2 E5:1 A5:3 | F#5:2 E5:1 D5:3 | C#5:1 D5:1 E5:1 C#5:3 | B4:5 -:1 | A4:2 C#5:1 F#5:3 | F#5:2 G#5:1 A5:3 | B5:2 A5:1 G#5:3 | A5:6' },
  ],
  summer: [
    { name: 'Siesta', bar: 8, eighth: 0.3, swing: 0.16, chords: 'C Bb F C Am Bb F/G C', tune: '-:1 G4:1 C5:2 E5:1 D5:2 C5:1 | D5:3 Bb4:1 F4:4 | -:1 A4:1 C5:2 F5:1 E5:2 C5:1 | E5:3 D5:1 C5:4 | -:1 E5:1 A5:2 G5:1 E5:2 C5:1 | D5:3 F5:1 D5:4 | C5:2 A4:2 B4:2 D5:2 | C5:8' },
    { name: 'Paseo marítimo', bar: 8, eighth: 0.285, swing: 0.1, chords: 'F Dm Bb C F Dm Gm/C F', tune: 'A4:2 C5:1 F5:2 E5:1 F5:2 | D5:3 C5:1 A4:4 | Bb4:2 D5:1 G5:2 F5:1 D5:2 | E5:3 D5:1 C5:4 | A5:2 G5:1 F5:2 C5:1 D5:2 | F5:3 D5:1 A4:4 | Bb4:2 D5:2 E5:2 G5:2 | F5:8' },
    { name: 'Helado', bar: 6, eighth: 0.28, chords: 'Bb Eb F Bb Gm Eb F Bb', tune: 'D5:2 F5:1 Bb5:2 A5:1 | G5:3 Eb5:3 | F5:1 Eb5:1 D5:1 C5:3 | D5:5 -:1 | Bb4:2 D5:1 G5:2 F5:1 | Eb5:2 G5:1 Bb5:3 | A5:2 G5:1 F5:2 C5:1 | Bb4:6' },
  ],
  autumn: [
    { name: 'Hojas en la acera', bar: 6, eighth: 0.34, chords: 'Em A Em D G D A Em', tune: 'B4:3 E5:2 F#5:1 | G5:2 F#5:1 E5:3 | B4:3 G5:2 E5:1 | F#5:5 -:1 | G5:3 B5:2 A5:1 | F#5:3 D5:3 | E5:2 C#5:1 A4:3 | E5:6' },
    { name: 'Luz baja', bar: 8, eighth: 0.31, chords: 'Dm G Dm C F C G Dm', tune: 'A4:3 D5:1 E5:2 F5:2 | G5:3 F5:1 D5:4 | F5:3 E5:1 D5:2 A4:2 | C5:6 -:2 | A5:3 G5:1 F5:2 C5:2 | E5:4 G5:4 | F5:2 D5:2 B4:2 D5:2 | D5:8' },
    { name: 'Castañas', bar: 6, eighth: 0.3, chords: 'Am D Am G C G D Am', tune: 'E5:2 D5:1 C5:3 | D5:2 F#5:1 A5:3 | G5:2 E5:1 C5:2 A4:1 | B4:5 -:1 | C5:2 E5:1 G5:3 | B5:2 A5:1 G5:3 | F#5:2 D5:1 E5:2 F#5:1 | A4:6' },
  ],
  winter: [
    { name: 'Primera nevada', bar: 6, eighth: 0.36, chords: 'Am F C G Am Em F/G Am', tune: 'E5:4 C5:2 | A4:4 C5:2 | G5:3 F5:1 E5:2 | D5:6 | E5:4 A5:2 | G5:3 E5:1 B4:2 | C5:2 A4:2 B4:2 | A4:6' },
    { name: 'Ventana empañada', bar: 8, eighth: 0.38, chords: 'C Em F C Am Em F G', tune: 'G5:4 C6:4 | B5:3 G5:1 E5:4 | A5:4 F5:2 A5:2 | G5:8 | E5:4 A5:4 | G5:3 B5:1 E5:4 | F5:2 A5:2 C6:2 A5:2 | G5:8' },
    { name: 'Farolas', bar: 6, eighth: 0.33, chords: 'Dm Bb F C Dm Gm Bb/C Dm', tune: 'F5:3 E5:1 D5:2 | F5:4 D5:2 | A5:3 G5:1 F5:2 | G5:4 E5:2 | F5:2 A5:2 D6:2 | Bb5:4 G5:2 | F5:2 D5:2 E5:2 | D5:6' },
  ],
};

/** Quién toca en cada estación y a cada hora. lead: la melodía · comp: el acompañamiento (arp, rasg o pad) · slow: tempo. */
const BAND = {
  spring: {
    dawn: { lead: 'harp', pad: 'strings', slow: 1.2, bars: 4 },
    morning: { lead: 'flute', comp: 'guitar', style: 'arp', bass: 'bassPluck' },
    noon: { lead: 'guitar', echo: 'flute', comp: 'ukulele', style: 'rasg', bass: 'bassPluck', shaker: true },
    dusk: { lead: 'guitar', comp: 'harp', style: 'arp', pad: 'strings', slow: 1.12 },
    night: { lead: 'harp', pad: 'strings', slow: 1.35, down: 12 },
  },
  summer: {
    dawn: { lead: 'ukulele', slow: 1.15, bars: 4, comp: 'guitar', style: 'pad' },
    morning: { lead: 'marimba', comp: 'ukulele', style: 'arp', bass: 'bassPluck' },
    noon: { lead: 'guitar', echo: 'marimba', comp: 'ukulele', style: 'arp', bass: 'bassPluck', shaker: true },
    dusk: { lead: 'guitar', comp: 'harp', style: 'arp', pad: 'strings', bass: 'bassPluck', slow: 1.15 },
    night: { lead: 'guitar', comp: 'harp', style: 'pad', pad: 'strings', slow: 1.3 },
  },
  autumn: {
    dawn: { lead: 'piano', slow: 1.15, bars: 4 },
    morning: { lead: 'piano', comp: 'guitar', style: 'arp', bass: 'bassPluck' },
    noon: { lead: 'guitar', comp: 'piano', style: 'arp', pad: 'strings', bass: 'bassPluck', slow: 1.1 },
    dusk: { lead: 'piano', comp: 'guitar', style: 'arp', bass: 'bassPluck', slow: 1.1 },
    night: { lead: 'piano', pad: 'strings', slow: 1.3, down: 12 },
  },
  winter: {
    dawn: { lead: 'celesta', slow: 1.15, bars: 4 },
    morning: { lead: 'celesta', comp: 'harp', style: 'arp', pad: 'strings' },
    noon: { lead: 'harp', echo: 'celesta', comp: 'piano', style: 'arp', bass: 'bassPluck' },
    dusk: { lead: 'piano', comp: 'harp', style: 'arp', pad: 'strings', slow: 1.08 },
    night: { lead: 'celesta', pad: 'strings', slow: 1.3 },
  },
};
export const bandOf = (season, part) => BAND[season][part === 'afternoon' ? 'noon' : part] || BAND[season].morning;

const VOL = { harp: 0.42, flute: 0.21, guitar: 0.36, ukulele: 0.27, marimba: 0.36, piano: 0.42, celesta: 0.34, strings: 0.2, bassPluck: 0.4, shaker: 0.05, drum: 0.6, low: 0.32 };
/** Lo que se retrasa cada mano, en segundos: la cuerda pulsada es la que más canta si va clavada. */
const HAND = { guitar: 0.055, ukulele: 0.05, harp: 0.04 };
const PAN = { flute: 0.25, guitar: -0.3, harp: 0.3, ukulele: -0.35, marimba: 0.35, celesta: 0.2, piano: -0.12, shaker: 0.45 };

/**
 * Monta una viñeta. Devuelve { notes: [{ t, id: instrumento, midi, vel }], length }, en segundos.
 * Cambia cada vez: a veces la melodía se adorna, el acompañamiento entra más tarde o lo repite otro instrumento.
 */
export function vignette(season, part, { theme = 0, random = Math.random } = {}) {
  const th = THEMES[season][theme % THEMES[season].length];
  const band = bandOf(season, part);
  const e = th.eighth * (band.slow || 1);
  const half = th.bar / 2;
  const chords = th.chords.split(' ').flatMap((c, b) => c.split('/').map((name, i, all) => ({ at: b * th.bar + i * half, len: all.length > 1 ? half : th.bar, ...chordOf(name) })));
  const bars = band.bars || 8;
  const from = band.bars && random() < 0.5 ? 4 : 0; // la primera mitad o la que cierra
  const [t0, t1] = [from * th.bar, (from + bars) * th.bar];
  const late = random() < 0.4 ? 2 * th.bar : 0; // el acompañamiento entra después
  const swing = (at) => (at % 2 >= 1 ? (th.swing || 0) : 0);
  // nadie toca como un metrónomo: cada frase de cuatro compases crece, se recoge y se demora al acabar
  const phrase = 4 * th.bar;
  const breath = (at) => 0.78 + 0.32 * Math.sin((Math.PI * (at % phrase)) / phrase);
  const linger = (at) => { const q = at % phrase; return Math.floor((at - t0) / phrase) * 0.9 + 0.9 * Math.max(0, (q - phrase + th.bar) / th.bar) ** 2; };
  const some = () => [[0, 1, 2, 1, 2, 1, 0, 1], [0, 2, 1, 2, 0, 2, 1, 2], [2, 1, 0, 1, 2, 1, 0, 1], [0, 1, 2, 2, 1, 0, 1, 2]][Math.floor(random() * 4)];
  const pattern = [some(), some()]; // cada mitad se acompaña a su manera
  const notes = [];
  const add = (at, id, midi, vel) => { if (at >= t0 && at < t1) notes.push({ t: Math.max(0, (at - t0 + swing(at) + linger(at)) * e + random() * (HAND[id] || 0.028)), id, midi, vel: vel * breath(at) * (0.8 + random() * 0.34) }); };

  const line = tune(th.tune);
  line.forEach((n, i) => {
    const vel = n.at % th.bar === 0 ? 1 : 0.8;
    const m = n.midi - (band.down || 0);
    add(n.at, band.lead, m, vel);
    const next = line[i + 1];
    if (n.len >= 3 && next && random() < 0.22) add(n.at + n.len - 1, band.lead, Math.round((m + next.midi - (band.down || 0)) / 2), 0.45); // nota de paso
    if (band.echo && n.at >= 4 * th.bar && n.len >= 2) add(n.at, band.echo, n.midi + (band.echo === 'celesta' ? 12 : 0), 0.45); // la segunda vuelta, a dúo
  });
  for (const c of chords) {
    if (band.pad) for (const m of c.notes) add(c.at, band.pad, m, 0.8);
    if (band.bass) { add(c.at, band.bass, c.root, 0.9); if (c.len >= 6 && random() < 0.7) add(c.at + half, band.bass, c.root + 7 > 52 ? c.root - 5 : c.root + 7, 0.55); }
    if (!band.comp || c.at < t0 + late) continue;
    if (band.style === 'pad') { [c.root + 12, ...c.notes].forEach((m, i) => add(c.at + i * 0.12, band.comp, m, 0.55)); continue; }
    if (band.style === 'rasg') { // rasgueo ligero a contratiempo
      for (let q = 0; q < c.len; q += 2) if (q || random() < 0.6) c.notes.forEach((m, i) => add(c.at + q + (q % 4 ? 0 : 0) + i * 0.05, band.comp, m, q % 4 ? 0.5 : 0.36));
      continue;
    }
    const order = pattern[Math.floor(c.at / phrase) % 2];
    for (let q = 0; q < c.len; q++) if (q === 0 || random() < 0.68) add(c.at + q, band.comp, c.notes[order[q % order.length]], q ? 0.36 : 0.52);
  }
  if (band.shaker) for (let q = t0 + late; q < t1; q++) add(q, 'shaker', 60, q % 2 ? 0.6 : 1);
  notes.sort((a, b) => a.t - b.t);
  return { name: th.name, notes, length: (bars * th.bar + (bars / 4) * 0.9) * e };
}

/** El peligro: timbales y cuerdas graves en un pulso que no para. */
export function alarm(random = Math.random) {
  const e = 0.26;
  const notes = [];
  const roots = random() < 0.5 ? [45, 46, 45, 40] : [45, 41, 38, 40];
  roots.forEach((root, b) => {
    for (let q = 0; q < 8; q++) notes.push({ t: (b * 8 + q) * e, id: 'low', midi: q % 4 === 3 ? root + 7 : root, vel: q % 4 ? 0.6 : 1 });
    for (const q of [0, 3, 6]) notes.push({ t: (b * 8 + q) * e, id: 'drum', midi: 60, vel: q ? 0.6 : 1 });
    for (const m of [root + 12, root + 15]) notes.push({ t: b * 8 * e, id: 'strings', midi: m, vel: 0.9 });
  });
  return { name: 'Alarma', notes: notes.sort((a, b) => a.t - b.t), length: 32 * e };
}

const ROOT = 3; // una toma cada tres semitonos; el resto, cambiando un pelo la velocidad
const takeOf = (n) => (n.id === 'shaker' || n.id === 'drum' ? { name: `${n.id}:60`, rate: 1 } : (() => { const m = Math.round(n.midi / ROOT) * ROOT; return { name: `${n.id}:${m}`, rate: 2 ** ((n.midi - m) / 12) }; })());

const REST = { game: [16, 34], title: [5, 9], tense: [0.1, 0.6] };

export class Music {
  constructor(studio, mixer, random = Math.random) {
    Object.assign(this, { studio, mixer, random });
    this.reset();
  }

  reset() {
    this.queue = [];
    this.until = 0; // cuándo empieza la próxima viñeta
    this.busy = 0; // cuándo acaba la que suena
    this.piece = null; // la que se está preparando
    this.mood = null;
    this.last = {};
    this.played = 0;
    this.live = [];
  }

  /** mood: 'title', 'game' o 'tense'. */
  step(now, ahead, { mood = 'game', season = 'spring', part = 'morning' }) {
    if (this.until === 0) this.until = now + (mood === 'game' ? 4 + this.random() * 6 : 0.4);
    if (this.mood && mood !== this.mood) { // el peligro no espera; y al irse de la portada, tampoco
      this.queue = [];
      this.piece = null;
      for (const q of this.live) if (q.end > now) q.gain.gain.setTargetAtTime(0, now, 0.25);
      this.until = this.busy = now + (mood === 'tense' ? 0.3 : mood === 'title' ? 1 : 5);
    }
    this.mood = mood;
    this.live = this.live.filter((q) => q.end > now);

    if (!this.piece && now > this.until - 3.5) this.piece = mood === 'tense' ? alarm(this.random) : this._pick(season, part, mood);
    if (this.piece && now > this.until - ahead) {
      // empieza cuando están todas las notas fabricadas; si una falta mucho, no se la espera
      const missing = this.piece.notes.filter((n) => !this.studio.ready(takeOf(n).name)).length;
      if (!missing || now > this.until + 5) {
        const start = Math.max(this.until, now + 0.1);
        for (const n of this.piece.notes) this.queue.push({ ...n, at: start + n.t });
        const [a, b] = REST[mood];
        this.busy = start + this.piece.length;
        this.until = this.busy + a + (b - a) * this.random();
        this.piece = null;
        this.played++;
      }
    } else if (this.piece && !this.piece.asked) {
      this.piece.asked = true;
      for (const n of this.piece.notes) this.studio.ready(takeOf(n).name);
    }
    while (this.queue.length && this.queue[0].at < now + ahead) {
      const n = this.queue.shift();
      if (n.at < now - 0.15) continue; // el juego se atascó: mejor saltarla
      const { name, rate } = takeOf(n);
      const buffer = this.studio.ready(name);
      if (!buffer) continue;
      const node = this.mixer.play('music', buffer, Math.max(n.at, now + 0.005), { x: PAN[n.id] || 0, vol: VOL[n.id] * n.vel, rate, far: 0.26, room: 0.62 });
      this.live.push({ gain: node.gain, end: n.at + buffer.length / buffer.sampleRate });
    }
  }

  /** La siguiente: nunca la misma melodía dos veces seguidas en una estación. */
  _pick(season, part, mood) {
    const n = THEMES[season].length;
    const last = this.last[season];
    const theme = last === undefined ? Math.floor(this.random() * n) : (last + 1 + Math.floor(this.random() * (n - 1))) % n;
    this.last[season] = theme;
    return vignette(season, mood === 'title' ? 'morning' : part, { theme, random: this.random });
  }
}
