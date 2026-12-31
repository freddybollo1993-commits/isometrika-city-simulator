import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createCity } from './helpers/headless-city.js';
import { forge, RECIPES, NOTES, TOUCH } from '../js/audio/forge/recipes.js';
import { createMixer } from '../js/audio/mixer.js';
import { RECORDED } from '../js/audio/recordings.js';
import { Studio } from '../js/audio/studio.js';
import { Director, CUES, BEDS, dayMood, weigh } from '../js/audio/director.js';
import { Music, THEMES, vignette, midiOf } from '../js/audio/music.js';
import { listen, nowhere, closeness } from '../js/audio/scene.js';
import { AudioManager } from '../js/game/audio.js';
import { seasonLook, lookPhase, DAYS_PER_YEAR } from '../js/game/calendar.js';
import { IsoMath } from '../js/engine/iso.js';

/** Un contexto de audio de mentira que vigila lo que un navegador rechazaría. */
function fakeContext() {
  const param = () => {
    const ok = (v, t) => assert.ok(Number.isFinite(v) && Number.isFinite(t) && t >= 0, `valor ${v} en ${t}`);
    return { value: 0, setTargetAtTime: ok, cancelScheduledValues() {} };
  };
  const node = (extra = {}) => ({ connect(to) { assert.ok(to, 'conectado a nada'); }, ...extra });
  const ctx = {
    made: [], currentTime: 0, sampleRate: 8000, destination: node(),
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createConvolver: () => node(),
    createBuffer: (c, n, sr) => { const d = new Float32Array(n); return { length: n, sampleRate: sr, getChannelData: () => d }; },
    createBufferSource: () => {
      const s = node({ playbackRate: param(), start(t) { assert.ok(Number.isFinite(t)); s.from = t; s.to = t + s.buffer.length / s.buffer.sampleRate; }, stop() { s.to = ctx.currentTime; } });
      ctx.made.push(s);
      return s;
    },
  };
  return ctx;
}

/** Un estudio que entrega al momento una toma muda de `secs` segundos: aquí importa qué se elige, no cómo suena. */
const quickStudio = (ctx, secs = 2) => ({ get: (name, f) => f(ctx.createBuffer(1, secs * 8000, 8000)), ready: () => ctx.createBuffer(1, 8000, 8000) });

const place = (...kinds) => Object.fromEntries(kinds.map((k) => [k, { k: 0.7, x: 0, open: true }]));

/** Deja correr al director `secs` segundos en una escena y devuelve lo que ha elegido. */
function direct(scene, { secs = 200, day = 1, hour = 0.3 } = {}) {
  const ctx = fakeContext();
  const d = new Director(quickStudio(ctx), createMixer(ctx));
  const heard = [];
  const play = d._play.bind(d);
  d._play = (id, take, t, o) => { heard.push({ id, t }); play(id, take, t, o); };
  for (let t = 0; t < secs; t += 0.2) {
    ctx.currentTime = t;
    d.step(t, nowhere(typeof scene === 'function' ? scene(t) : scene), { day: day + Math.floor(t / 40), hour });
  }
  return { ctx, heard, d, ids: heard.map((h) => h.id) };
}

for (const [half, names] of [0, 1, 2].map((k) => [k + 1, Object.keys(RECIPES).filter((_, i) => i % 3 === k)])) {
  test(`taller ${half}/3: cada toma es finita, no satura, acaba en silencio y no se repite`, () => {
    for (const name of names) {
      const [a, b] = [forge(name, 1), forge(name, 2)];
      let [peak, sum] = [0, 0];
      for (const v of a) { assert.ok(Number.isFinite(v), `${name}: se rompe`); peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      assert.ok(peak > 0.05 && peak <= 0.95, `${name}: pico ${peak}`);
      assert.ok(sum > 0 && Math.abs(a[a.length - 1]) < 0.02, `${name}: corta con un chasquido`);
      assert.ok(a.length !== b.length || a.some((v, i) => v !== b[i]), `${name}: dos tomas iguales`);
    }
  });
}

test('cada grabación del catálogo está en su carpeta, y no sobra ninguna', () => {
  const files = readdirSync(new URL('../sounds/', import.meta.url)).filter((f) => f.endsWith('.aac')).sort();
  const wanted = Object.entries(RECORDED).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => `${name}-${i + 1}.aac`)).sort();
  assert.deepEqual(files, wanted);
  for (const name of Object.keys(RECORDED)) assert.ok(!RECIPES[name], `${name}: está grabado y además se fabrica`);
});

test('las grabaciones no repiten toma seguida, y sin red se quedan calladas sin romper nada', async () => {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(String(url).split('/').pop()); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const ctx = { ...fakeContext(), decodeAudioData: async () => ({ length: 8000, sampleRate: 8000 }) };
    const lib = new Studio(ctx, { worker: false }).library;
    const turns = [];
    for (let i = 0; i < 60; i++) { await lib.take('robin'); turns.push(lib.last.robin); }
    assert.ok(turns.every((k, i) => k >= 1 && k <= RECORDED.robin && k !== turns[i - 1]));
    assert.equal(new Set(turns).size, RECORDED.robin);
    assert.equal(asked.length, RECORDED.robin, 'cada archivo se baja una sola vez');
    globalThis.fetch = async () => { throw new Error('sin red'); };
    const s = new Studio(ctx, { worker: false });
    const got = await new Promise((done) => { s.get('surf', done); });
    assert.equal(got, null);
    assert.equal(s.jobs.size, 0);
    const d = new Director({ get: (name, f) => f(null) }, createMixer(ctx));
    for (let t = 0; t < 30; t += 0.2) d.step(t, nowhere({ sea: 0.9, green: 0.9 }), { day: 1, hour: 0.3 });
    assert.equal(ctx.made.length, 0);
  } finally { globalThis.fetch = real; }
});

test('todo lo que piden el director, los fondos y los botones existe, fabricado o grabado', () => {
  const there = (id) => RECIPES[id] || RECORDED[id];
  for (const [id, cue] of Object.entries(CUES)) {
    assert.ok(there(cue.take || id), id);
    for (const [who] of cue.then || []) assert.ok(CUES[who], `${id} → ${who}`);
  }
  for (const id of [...Object.keys(BEDS), 'schoolBell', 'shutter', 'tower', 'whistle', 'carillon', ...Object.keys(TOUCH)]) assert.ok(there(id), id);
});

test('el estudio guarda poco y sabe trabajar sin ayudante', () => {
  const ctx = fakeContext();
  const s = new Studio(ctx, { worker: false });
  assert.equal(s.ready('click'), null);
  s.tick();
  assert.ok(s.ready('click').length > 100);
  let got = 0;
  for (let i = 0; i < 6; i++) { s.get('click', () => got++); while (s.queue.length) s.tick(); }
  assert.equal(got, 6);
  assert.ok(s.takes.get('click').length <= 2);
});

test('director: cada estación, cada hora y cada sitio suenan a lo suyo', () => {
  const field = { green: 0.9, woods: 0.6, near: 0.6 };
  const mood = { ...dayMood(1, 'spring'), wind: 0.5 };
  const w = (over) => weigh(nowhere(over), mood);
  assert.ok(w({ ...field, season: 'spring' }).cuckoo && !w({ ...field, season: 'autumn' }).cuckoo);
  assert.ok(w({ ...field, season: 'summer', part: 'noon' }).cicada && !w({ ...field, season: 'winter', part: 'noon' }).cicada);
  const night = w({ ...field, part: 'night', dark: 1, season: 'autumn' });
  assert.ok(night.owl && !night.robin && !night.crow);
  assert.ok(w({ near: 0.8, places: place('cafe') }).coffee && !w({ near: 0.1, places: place('cafe') }).coffee, 'la cafetera, solo de cerca');
  assert.ok(!w({ near: 0.8, places: { cafe: { k: 0.7, x: 0, open: false } } }).coffee, 'cerrada no hace café');
  assert.ok(w({ near: 0.9, walkers: 5, snow: 0.9 }).snowSteps && !w({ near: 0.9, walkers: 5, snow: 0.9 }).steps);
  assert.ok(w({ sea: 0.8, part: 'noon' }).gull && !w({ ...field, part: 'noon' }).gull, 'gaviotas, solo en la costa');
  assert.ok(w({ near: 0.9, walkers: 5, green: 0.8, tint: 0.9, season: 'autumn' }).leafSteps, 'en otoño se pisan hojas');
  assert.ok(w({ places: place('works') }).nails && !w({ places: place('works'), part: 'night' }).nails, 'de noche no se martillea');
});

test('el primer año empieza sin nieve también en el sonido', () => {
  assert.equal(seasonLook(lookPhase(1, 0)).snow, 0);
  assert.ok(seasonLook(lookPhase(DAYS_PER_YEAR + 1, 0)).snow > 0.5, 'los demás, con el deshielo');
});

test('director: de cerca manda lo que se mira: la granja se oye más que el campo', () => {
  const mood = dayMood(3, 'spring');
  const share = (near, k) => {
    const w = weigh(nowhere({ near, green: 0.8, woods: 0.3, places: { farm: { k, x: 0, open: true } } }), mood);
    const all = Object.values(w).reduce((a, b) => a + b, 0);
    return ['hens', 'rooster', 'cowbell', 'tractor'].reduce((s, id) => s + (w[id] || 0), 0) / all;
  };
  assert.ok(share(0.75, 1) > 0.5, 'granja a pantalla llena: ' + share(0.75, 1));
  assert.ok(share(0.75, 1) > share(0.3, 0.3));
});

test('si el móvil deja el motor colgado, el siguiente toque lo cambia por otro', () => {
  const a = Object.create(AudioManager.prototype);
  let closed = 0;
  const studio = { close() { closed++; } };
  const ctx = { currentTime: 4, close: async () => { closed++; } };
  Object.assign(a, { muted: false, ctx, rebuilt: 0, studio, touches: studio });
  a._revive();
  a._beat.wall -= 2000;
  ctx.currentTime = 6;
  a._revive();
  assert.equal(a.ctx, ctx, 'el reloj avanza: se queda');
  a._beat.wall -= 2000;
  a._revive();
  assert.equal(a.ctx, null);
  assert.equal(closed, 3);
});

test('director: variado, sin repetirse y sin amontonarse', () => {
  for (const [scene, least] of [
    [{ green: 0.9, woods: 0.5, near: 0.6 }, 7],
    [{ built: 0.7, street: 0.4, walkers: 5, near: 0.8, green: 0.2, places: place('bakery', 'cafe', 'florist') }, 9],
    [{ built: 0.5, street: 0.3, near: 0.8, places: place('works') }, 5],
  ]) {
    const { heard, ids, ctx } = direct(scene);
    assert.ok(new Set(ids).size >= least, `solo ${new Set(ids).size} distintos: ${[...new Set(ids)]}`);
    assert.ok(heard.length > 15 && heard.length < 85, `${heard.length} en 200 s`);
    const twice = ids.filter((id, i) => i && id === ids[i - 1] && !(CUES[id]?.then || []).some(([who]) => who === id)).length;
    assert.ok(twice / ids.length < 0.12, `${twice} seguidos iguales`);
    for (let t = 5; t < 195; t += 1) assert.ok(ctx.made.filter((s) => s.from <= t && s.to > t).length <= 14, 'demasiado a la vez');
  }
});

test('director: dos días no se parecen, y cada estación trae su reparto', () => {
  const moods = Array.from({ length: 30 }, (_, i) => dayMood(i + 1, 'spring'));
  assert.ok(new Set(moods.map((m) => [...m.birds].sort().join())).size > 5);
  assert.ok(Math.max(...moods.map((m) => m.wind)) - Math.min(...moods.map((m) => m.wind)) > 0.3);
  assert.deepEqual(dayMood(4, 'summer'), dayMood(4, 'summer'), 'el mismo día suena igual al volver a cargarlo');
  const field = { green: 0.9, woods: 0.6, near: 0.6 };
  const of = (season, extra) => new Set(direct({ ...field, season, ...extra }, { secs: 400 }).ids);
  const [summer, winter] = [of('summer'), of('winter', { snow: 0.9, cover: 0 })];
  assert.ok([...summer].filter((id) => !winter.has(id)).length >= 3);
});

test('director: el colegio y el reloj dan su hora una vez, y al cargar otra partida no', () => {
  const ctx = fakeContext();
  const d = new Director(quickStudio(ctx), createMixer(ctx));
  let bells = 0;
  d._play = (id) => { if (id === 'schoolBell') bells++; };
  const c = nowhere({ built: 0.5, near: 0.6, places: place('school') });
  let t = 0;
  for (let h = 0.3; h < 0.45; h += 0.005) d.step(t += 0.2, c, { day: 1, hour: h });
  for (let i = 0; i < 10; i++) d.step(t += 0.2, c, { day: 1, hour: 0.45 });
  assert.equal(bells, 1);
  d.step(t += 0.2, c, { day: 1, hour: 0.02 }); // salto de más de cinco horas
  for (let i = 0; i < 10; i++) d.step(t += 0.2, c, { day: 1, hour: 0.02 });
  assert.equal(bells, 1);
});

test('director: el mar deja de sonar al apartar la vista', () => {
  const { ctx } = direct((t) => (t < 40 ? { sea: 0.9 } : { built: 0.3, near: 0.9 }), { secs: 70 });
  assert.ok(ctx.made.length > 5);
  const d = direct({ sea: 0.9 }, { secs: 20 }).d;
  d.stop();
  assert.deepEqual(d.beds, {});
});

test('música: compases cuadrados, notas en su registro y ninguna viñeta igual', () => {
  for (const [season, list] of Object.entries(THEMES)) {
    list.forEach((th, theme) => {
      const beats = th.tune.trim().split(/[\s|]+/).reduce((s, w) => s + Number(w.split(':')[1]), 0);
      assert.equal(beats, 8 * th.bar, th.name);
      assert.equal(th.chords.split(' ').length, 8, th.name);
      for (const part of ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night']) {
        const v = vignette(season, part, { theme });
        assert.ok(v.length > 6 && v.length < 42, `${th.name} ${part}: ${v.length} s`);
        for (const n of v.notes) {
          assert.ok(NOTES[n.id], n.id);
          assert.ok(n.t >= 0 && n.t <= v.length && n.midi >= 36 && n.midi <= 100, `${th.name}: ${n.id} ${n.midi} en ${n.t}`);
        }
      }
    });
  }
  assert.equal(midiOf('A4'), 69);
});

test('música: más silencio que notas, sin repetir melodía, y el peligro entra enseguida', () => {
  const run = (moodAt, secs) => {
    const ctx = fakeContext();
    const m = new Music(quickStudio(ctx), createMixer(ctx));
    const pieces = [];
    const pick = m._pick.bind(m);
    m._pick = (...a) => { const v = pick(...a); pieces.push(v); return v; };
    for (let t = 0; t < secs; t += 0.2) { ctx.currentTime = t; m.step(t, 0.7, { mood: moodAt(t), season: 'autumn', part: 'morning' }); }
    return { ctx, pieces };
  };
  const { pieces } = run(() => 'game', 1800);
  const sound = pieces.reduce((s, v) => s + v.length, 0);
  assert.ok(sound / 1800 > 0.25 && sound / 1800 < 0.62, `suena el ${Math.round(sound / 18)} %`);
  assert.ok(pieces.every((v, i) => !i || v.name !== pieces[i - 1].name));
  const { ctx } = run((t) => (t > 60 && t < 90 ? 'tense' : 'game'), 120);
  assert.ok(ctx.made.some((s) => s.from > 60 && s.from < 63), 'la tensión tarda');
});

test('se oye lo que se ve: el mar en la costa, los coches en la calle y cada edificio en su sitio', () => {
  const { grid } = createCity({ seed: 3 });
  for (const row of grid.tiles) for (const t of row) { t.terrain = t.gy < 20 ? 'water' : 'grass'; t.building = null; t.deco = null; }
  const [width, height] = [800, 400];
  const look = seasonLook(0.3);
  const at = (gx, gy, over = {}) => {
    const { zoom = 2, ...rest } = over;
    const p = IsoMath.gridToIso(gx, gy);
    return listen({ grid, camera: { zoom, x: width / 2 - p.x * zoom, y: height / 2 - p.y * zoom }, width, height, look, ...rest });
  };
  assert.ok(at(30, 8).sea > 0.6 && at(40, 60).sea === 0 && at(40, 60).green > 0.8);
  const car = { kind: 'car', type: 'moto', ...IsoMath.gridToIso(40, 60) };
  assert.equal(at(40, 60, { agents: [car] }).cars[0].type, 'moped');
  const held = at(40, 60, { agents: [{ ...car, held: true }] });
  assert.ok(held.cars.length === 0 && held.waiting === 1, 'parado en el semáforo no hace ruido');
  assert.equal(at(8, 78, { agents: [car] }).cars.length, 0, 'fuera de la pantalla no se oye');
  grid.tiles.flat().find((t) => t.gx === 40 && t.gy === 60).building = { id: 'service_school', category: 'service', gx: 40, gy: 60 };
  assert.ok(at(40, 60).places.school.k > at(44, 60).places.school.k, 'manda lo que está en el centro');
  assert.equal(at(8, 78).places.school, undefined);
  const acts = at(40, 60, { people: [{ act: 'guitar', kind: 'deco_plaza', ...IsoMath.gridToIso(40, 60) }] }).acts;
  assert.equal(acts.guitar.n, 1);
  assert.ok(closeness(0.5) === 0 && closeness(3) > 0.95);
});

test('sin Web Audio el juego funciona igual, y los avisos eligen su sonido', () => {
  const a = new AudioManager();
  a.ensureContext();
  for (const name of Object.getOwnPropertyNames(AudioManager.prototype).filter((n) => n.startsWith('play') && !['play', 'playToast', 'playThunder'].includes(n))) {
    a[name]();
    assert.ok(TOUCH[name.slice(4).toLowerCase()], name);
  }
  a.playThunder(3, 4); // el trueno no es un toque: suena según dónde cae el rayo
  a.update({}, 0.3);
  const heard = [];
  a.play = (n) => heard.push(n);
  for (const t of ['⚠️ Fondos insuficientes', '✅ Pagado: $50', '🎯 Misión cumplida: Pueblo.', '🏙️ ¡Bienvenido!']) a.playToast(t);
  assert.deepEqual(heard, ['error', 'coin', 'mission']);
});
