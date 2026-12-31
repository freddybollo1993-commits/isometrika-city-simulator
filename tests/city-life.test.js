import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/game/config.js';
import { PIXEL_ART_IDS, pixelJob, renderPixelJob, seasonState } from '../js/engine/pixel/pixel-buildings.js';
import { LotLife, castOf, facing, CAST_KINDS } from '../js/engine/city-life.js';
import { ACTS, FIG, figurePixels, emotePixels, ballPixels, EMOTES } from '../js/engine/pixel/people-art.js';

const rng = (seed = 7) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
const summer = seasonState(45, 0.5).look;
const render = (id, { live = true, time = 0.35, look = summer, ...extra } = {}) => {
  const def = CONFIG.BUILDINGS[id];
  const job = pixelJob({ id, gx: 3, gy: 4, size: def.size, level: 2, variant: 0, rotation: 0, ...extra }, def, time, look, 4);
  if (live) job.params.live = { w: def.size, h: def.size };
  return renderPixelJob(job);
};
const run = (lot, secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 30) { lot.update(1 / 30); each(lot); } };
/** Pisa una celda transitable, o la roza al salir de donde estaba parado. */
const onFloor = (lot, p) => [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]].some(([a, b]) => lot._cell(p.u + a, p.v + b) >= 0);
const IDS = Object.keys(CONFIG.BUILDINGS).filter((id) => PIXEL_ART_IDS.has(id) && !['road', 'recreation_zone', 'deco_lamp', 'utility_lightning_rod', 'utility_battery'].includes(id));

test('vida: en cada edificio hay gente que se mueve o cambia de gesto, sin salirse de lo transitable', () => {
  for (const id of IDS) {
    const { life } = render(id);
    assert.ok(life, `${id} sin datos de vida`);
    assert.ok(CAST_KINDS.includes(life.kind), `${id}: falta el reparto de «${life.kind}»`);
    const lot = new LotLife(life, rng(id.length));
    assert.ok(lot.people.length > 0, `${id} sin nadie`);
    const frames = new Set();
    let walked = 0;
    let empty = 0;
    let ticks = 0;
    run(lot, 40, () => {
      ticks++;
      let shown = 0;
      for (const p of lot.people) {
        assert.ok(ACTS[p.act], `${id}: gesto ${p.act}`);
        assert.ok(p.alpha >= 0 && p.alpha <= 1 && Number.isFinite(p.u + p.v), `${id}: ${p.act}`);
        if (p.state !== 'in' && p.alpha > 0) shown++;
        frames.add(`${p.id}${p.act}${LotLife.frame(p)}`);
        if (p.state === 'walk') { walked++; assert.ok(onFloor(lot, p), `${id}: camina fuera de sitio (${p.u.toFixed(2)}, ${p.v.toFixed(2)})`); }
      }
      if (!shown) empty++;
    });
    assert.ok(frames.size > 20, `${id}: solo ${frames.size} poses`);
    assert.ok(walked > 0, `${id}: nadie camina`);
    assert.ok(empty < ticks * 0.25, `${id}: vacío el ${Math.round((empty / ticks) * 100)} % del tiempo`);
  }
});

test('vida: sin pedirla, el dibujo sigue llevando a las personas pintadas', () => {
  const still = render('commercial_gastronomy', { live: false });
  const live = render('commercial_gastronomy');
  assert.ok(!still.life);
  const count = (c) => c.data.reduce((n, _, i) => (i % 4 === 3 && c.data[i] ? n + 1 : n), 0);
  assert.ok(still.comp.pw === live.comp.pw && count(still.body) > count(live.body));
  assert.ok(live.life.actors.some((a) => a.fixed && a.o.sit));
});

test('vida: cerrado o arrasado no hay nadie; de noche hay menos gente', () => {
  assert.ok(!render('service_school', { closed: true }).life);
  assert.ok(!render('service_school', { suspended: true }).life);
  assert.ok(!render('service_school', { health: 10 }).life);
  const day = new LotLife(render('service_cityhall').life, rng());
  const night = new LotLife(render('service_cityhall', { time: 0.9 }).life, rng());
  assert.ok(night.goalGuests < day.goalGuests);
});

test('vida: en una obra trabajan los albañiles', () => {
  const { life } = render('residential_low', { construction: { startDay: 0, days: 10 } });
  assert.equal(life.kind, 'site');
  const lot = new LotLife(life, rng());
  const acts = new Set();
  run(lot, 60, () => lot.people.forEach((p) => acts.add(p.act)));
  assert.ok(['hammer', 'weld', 'shovel'].some((a) => acts.has(a)), [...acts].join());
});

test('vida: los clientes pagan y se marchan con su bolsa, y se juega el partido', () => {
  const shop = new LotLife(render('commercial_market').life, rng(3));
  let paid = 0;
  let bags = 0;
  run(shop, 90, () => { paid += shop.emotes.some((e) => e.kind === 'coin'); bags += shop.people.some((p) => p.look.carry === 'bag'); });
  assert.ok(paid && bags, `pagos ${paid}, bolsas ${bags}`);
  const uni = new LotLife(render('service_university').life, rng(3));
  assert.ok(uni.match && uni.match.team.length >= 4);
  const acts = new Set();
  const [u0, u1, v0, v1] = uni.match.k;
  run(uni, 60, () => uni.match.team.forEach((p) => {
    acts.add(p.act);
    assert.ok(p.u >= u0 && p.u <= u1 && p.v >= v0 && p.v <= v1);
  }));
  assert.ok(acts.has('run') && acts.has('kick') && acts.has('cheer'), [...acts].join());
});

test('vida: huyen de una criatura y vuelven cuando pasa el peligro', () => {
  const lot = new LotLife(render('service_university').life, rng(5));
  const shown = () => lot.people.filter((p) => p.state !== 'in' && p.alpha > 0).length;
  const before = shown();
  lot.setAlarm(true);
  assert.equal(lot.match, null);
  run(lot, 1);
  assert.ok(lot.people.some((p) => p.act === 'run'));
  run(lot, 20);
  assert.equal(shown(), 0);
  lot.setAlarm(false);
  run(lot, 30);
  assert.ok(lot.match && shown() > before / 2, `${shown()} de ${before}`);
});

test('vida: al cambiar la imagen del edificio, cada uno sigue donde estaba', () => {
  const lot = new LotLife(render('service_cityhall').life, rng(9));
  run(lot, 10);
  const was = new Map(lot.people.filter((p) => !p.fixed && p.state !== 'in').map((p) => [p.id, [p.u, p.v]]));
  lot.adopt(render('service_cityhall', { time: 0.9 }).life);
  let kept = 0;
  for (const p of lot.people) if (was.has(p.id)) { kept++; assert.ok(Math.hypot(p.u - was.get(p.id)[0], p.v - was.get(p.id)[1]) < 0.6); }
  assert.ok(kept > 0);
});

test('vida: se camina igual de rápido a 30, 60 o 120 fotogramas por segundo', () => {
  const { life } = render('farm_organic');
  const far = (fps) => {
    const lot = new LotLife(life, rng(2));
    const p = lot.people.find((q) => !q.fixed);
    lot.people = [p];
    Object.assign(p, { u: lot._uv(lot.cells[0])[0], v: lot._uv(lot.cells[0])[1], dist: 0, mate: null });
    assert.ok(lot._go(p, lot.cells[lot.cells.length - 1], null));
    for (let i = 0; i < fps * 2; i++) lot._step(p, 1 / fps);
    return p.dist;
  };
  const d = far(60);
  assert.ok(d > 0.7 && Math.abs(far(30) - d) < 0.02 && Math.abs(far(120) - d) < 0.02);
});

test('figuras: todos los gestos se dibujan y los repartos usan gestos que existen', () => {
  for (const [name, a] of Object.entries(ACTS)) for (let f = 0; f < a.n; f++) for (const back of [false, true]) {
    const px = figurePixels({ seed: 1, back, child: f % 2 === 1 }, name, f);
    assert.equal(px.length, FIG.W * FIG.H * 4);
    assert.ok(px.some((v, i) => i % 4 === 3 && v === 255), `${name} ${f}`);
  }
  for (const k of CAST_KINDS) {
    const c = castOf(k);
    for (const act of [...(c.work || []), ...(c.does || []), ...(c.sit || [])]) assert.ok(ACTS[act], `${k}: ${act}`);
    if (c.emote) assert.ok(EMOTES.includes(c.emote));
  }
  EMOTES.forEach((e) => assert.ok(emotePixels(e).data.length));
  assert.ok(ballPixels('soccer').data.length);
  assert.deepEqual(facing(1, 0), { back: false, mirror: false });
  assert.deepEqual(facing(-1, 0), { back: true, mirror: true });
});
