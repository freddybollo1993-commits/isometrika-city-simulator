import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays } from './helpers/headless-city.js';
import { pixelJob, pixelKey, plainTwin, renderPixelJob, hoodLotJob, hoodLotKey } from '../js/engine/pixel/pixel-buildings.js';
import { LOT_KINDS } from '../js/engine/pixel/hood-lots.js';
import { HOOD, gradeOf, hoodOf, markHood } from '../js/engine/hood-look.js';
import { HoodPlan, themeOf } from '../js/engine/hood-plan.js';
import { HoodLife } from '../js/engine/hood-life.js';
import { squadArt } from '../js/engine/pixel/squad-art.js';
import { CONFIG } from '../js/game/config.js';
import { seasonLook } from '../js/game/calendar.js';

const SUMMER = { ...seasonLook(0.3), snow: 0 };
const district = (over) => ({ id: '2_2', score: 66, state: 'stable', combos: [], trend: 0, ...over });
const bad = { score: 14, state: 'marginal' };
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;
const draw = (id, hood, { hour = 0.4, S = 2, ...over } = {}) => {
  const def = CONFIG.BUILDINGS[id];
  const n = id === 'road' ? 2 : def.size || 1;
  return renderPixelJob(pixelJob({ id, gx: 3, gy: 4, size: n, w: n, h: n, level: 1, variant: 0, rotation: 0, roadMask: 10, lot: 1, [HOOD]: hood, ...over }, def, hour, SUMMER, S));
};

/** Ciudad con todos sus barrios en el estado que se pida. */
function town(state) {
  const c = createCity({ seed: 7 });
  runDays(c.sim, 60, (s) => autoPlayer(s, c.grid, c.center));
  for (const d of c.sim.districts.map.values()) Object.assign(d, { trend: 0, combos: [] }, state);
  const plan = new HoodPlan();
  plan.update(c.sim, c.grid);
  return { ...c, plan };
}

test('barrios: el aspecto cambia poco a poco, unas casillas antes que otras', () => {
  const grades = (d) => new Set(Array.from({ length: 21 }, (_, i) => gradeOf(d, i / 20)));
  assert.deepEqual([...grades(district({ score: 60 }))], [''], 'un barrio normal no cambia');
  const some = grades(district({ score: 33, state: 'decline' }));
  assert.ok(some.has('1') && some.has('2'), 'al entrar en declive conviven fachadas de varios grados');
  assert.ok(grades(district(bad)).has('m'));
  assert.ok(grades(district({ score: 3, state: 'abandoned' })).has('a'));
  assert.deepEqual([...grades(district({ score: 98, state: 'prosper' }))], ['p']);
});

test('barrios: el aspecto entra en la firma del dibujo y no llega al guardado', () => {
  const { sim, grid } = town(bad);
  const tile = grid.tiles.flat().find((t) => t.building && t.building.isRoot && t.building.id.startsWith('residential') && !t.building.construction);
  const b = tile.building;
  const def = CONFIG.BUILDINGS[b.id];
  const before = pixelKey(b, 'x', 2);
  const saved = JSON.stringify(grid.serialize());
  assert.ok(markHood(sim, b, def, tile.gx, tile.gy));
  assert.notEqual(pixelKey(b, 'x', 2), before);
  assert.equal(JSON.stringify(grid.serialize()), saved);
  const twin = plainTwin({ id: 'residential_low', gx: 3, gy: 4, size: 1, [HOOD]: 'm' }, CONFIG.BUILDINGS.residential_low, 3, 4);
  assert.ok(!twin[HOOD], 'los edificios lejanos comparten dibujo');
});

test('barrios: solo cambian viviendas, comercios y calles', () => {
  const { sim } = town(bad);
  const look = (id) => hoodOf(sim, { id }, CONFIG.BUILDINGS[id], 44, 44);
  for (const id of ['residential_low', 'commercial_store', 'road']) assert.ok(look(id), id);
  for (const id of ['service_police', 'service_school', 'industrial_mass']) assert.equal(look(id), '', id);
});

test('barrios: cada grado se dibuja distinto en casas, tiendas y calles', () => {
  for (const id of ['residential_low', 'commercial_store', 'road']) {
    const list = ['', 'p', '2', 'm', 'a'].map((h) => draw(id, h).comp);
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!same(a, b), id)));
  }
});

test('barrios: de noche, las ventanas tapiadas no dan luz', () => {
  const lit = (h) => { const g = draw('residential_low', h, { hour: 0.8 }).glow; let n = 0; if (g) for (let i = 3; i < g.data.length; i += 4) n += g.data[i]; return n; };
  assert.ok(lit('') > 0);
  assert.ok(lit('a') < lit('') * 0.5);
});

test('solares: todas las piezas se dibujan, caben en su lienzo y tienen firma propia', () => {
  const keys = new Set();
  for (const piece of LOT_KINDS) for (const night of [false, true]) {
    const out = renderPixelJob(hoodLotJob({ piece, v: 1 }, SUMMER, 2, night));
    keys.add(hoodLotKey({ piece, v: 1 }, 'x', 2, night));
    const { data, pw, ph } = out.comp;
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
    assert.ok(n > 60, piece);
    for (let x = 0; x < pw; x++) assert.equal(data[x * 4 + 3] + data[((ph - 1) * pw + x) * 4 + 3], 0, `${piece} se sale`);
  }
  assert.equal(keys.size, LOT_KINDS.length * 2);
  assert.ok(renderPixelJob(hoodLotJob({ piece: 'fire', v: 0 }, SUMMER, 1, true)).glow, 'la hoguera alumbra');
});

test('solares: las piezas solo van en casillas libres, siempre las mismas, y se quitan al construir', () => {
  const { sim, grid, plan } = town(bad);
  assert.ok(plan.spots.size >= 5);
  for (const s of plan.spots.values()) {
    const t = grid.tiles[s.gy][s.gx];
    assert.ok(!t.building && !t.deco && t.terrain !== 'water' && !t.locked);
    assert.ok(LOT_KINDS.includes(s.piece));
  }
  const again = new HoodPlan();
  again.update(sim, grid);
  assert.deepEqual([...again.spots], [...plan.spots]);
  assert.equal(plan.update(sim, grid), false, 'el mismo día no se rehace');
  const s = [...plan.spots.values()][0];
  assert.ok(plan.at(s.gx, s.gy, grid.tiles[s.gy][s.gx]));
  assert.equal(plan.at(s.gx, s.gy, { ...grid.tiles[s.gy][s.gx], building: { id: 'road' } }), null);
});

test('solares: el ambiente sale del estado del barrio y de su carácter', () => {
  const of = (o) => themeOf(district(o));
  assert.equal(of({}), null);
  assert.equal(of(bad), 'marginal');
  assert.equal(of({ ...bad, trend: 1 }), 'recover');
  assert.equal(of({ combos: ['market'] }), 'market');
  assert.equal(of({ combos: ['family'] }), 'family');
  assert.equal(of({ score: 95, state: 'prosper' }), 'prosper');
});

/** Un minuto de vida en los solares: qué figuras salen y por dónde andan. */
function watch(state, world = {}) {
  const { sim, grid, plan } = town(state);
  const life = new HoodLife(() => 0.37);
  const seen = new Map();
  let most = 0;
  for (let i = 0; i < 1200; i++) {
    const out = { units: [] };
    life.update(0.05, { grid, plan, districts: sim.districts, night: false, bad: false, ...world }, out);
    assert.equal(new Set(out.units.map((u) => u.id)).size, out.units.length);
    most = Math.max(most, out.units.length);
    for (const u of out.units) {
      assert.ok(u.alpha >= 0 && u.alpha <= 1);
      seen.set(u.art.look.replace(/\d+$/, ''), [...(seen.get(u.art.look.replace(/\d+$/, '')) || []), [u.x, u.y]]);
    }
  }
  return { seen, most, grid };
}

test('vida: en un barrio marginal corre un ladrón por las aceras; con barrio comercial, no', () => {
  const { seen, grid } = watch(bad);
  const path = seen.get('thief');
  assert.ok(path && seen.has('thiefpeek'), 'se asoma y luego corre');
  for (const [x, y] of path) assert.equal(grid.getTile(Math.floor(x), Math.floor(y)).building.id, 'road');
  assert.ok(!watch({ ...bad, combos: ['market'] }).seen.has('thief'));
  assert.ok(!watch({}).seen.has('thief'), 'en un barrio normal tampoco');
});

test('vida: niños de día en los barrios familiares y vecinos pintando al remontar', () => {
  const family = watch({ combos: ['family'] });
  assert.ok(family.seen.has('kid'));
  assert.ok(family.most <= 18);
  assert.ok(!watch({ combos: ['family'] }, { night: true }).seen.has('kid'), 'de noche, en casa');
  assert.ok(watch({ score: 35, state: 'decline', trend: 1 }).seen.has('painter'));
  assert.equal(watch({ combos: ['family'] }, { bad: true }).most, 0, 'con mal tiempo no sale nadie');
});

test('vida: si el barrio cambia de ambiente, cada solar cambia de gente sin fallar', () => {
  const { sim, grid, plan } = town({ combos: ['family'] });
  const life = new HoodLife();
  const moods = [{ combos: ['family'] }, { combos: ['market'] }, { score: 35, state: 'decline', trend: 1 }, bad, { score: 95, state: 'prosper' }];
  for (let round = 0; round < 3; round++) for (const mood of moods) {
    for (const d of sim.districts.map.values()) Object.assign(d, { score: 66, state: 'stable', trend: 0, combos: [] }, mood);
    plan.update(sim, grid);
    for (let i = 0; i < 200; i++) life.update(0.05, { grid, plan, districts: sim.districts, night: false, bad: false }, { units: [] });
  }
  assert.ok(plan.spots.size > 0);
});

test('vida: el ladrón lleva saco y antifaz en todas sus posturas', () => {
  for (const S of [1, 2, 4]) for (const back of [false, true]) for (let f = 0; f < 6; f++) {
    const [a, b] = ['thief', 'thiefpeek'].map((look) => squadArt({ kind: 'man', look, act: 'run6', f, seed: 2, back }, false, S));
    assert.equal(a.data.length, a.w * a.h * 4);
    assert.ok(!same(a, b), 'con saco y sin él');
  }
});

test('barrios: la calle del límite queda a medio camino entre los dos barrios', () => {
  const { sim, grid } = town({ score: 66 });
  const [d] = [...sim.districts.map.values()].sort((a, b) => b.homes - a.homes);
  Object.assign(d, bad);
  const own = { at: (x) => (x < 48 ? d : null) };
  const looks = (x) => new Set(Array.from({ length: 30 }, (_, y) => hoodOf({ districts: own }, { id: 'road' }, CONFIG.BUILDINGS.road, x, y)));
  assert.ok(looks(40).has('m') && !looks(40).has(''));
  assert.ok(looks(46).has('2') || looks(46).has('1'));
  assert.ok(!looks(49).has('m'));
  assert.deepEqual([...looks(56)], ['']);
  assert.ok(grid);
});

test('vecinos: lo que un edificio con volumen tiene delante los tapa', () => {
  const def = CONFIG.BUILDINGS.commercial_gastronomy;
  const n = def.size || 1;
  const job = pixelJob({ id: def.id, gx: 4, gy: 4, size: n, w: n, h: n, level: 1, rotation: 0, variant: 0, lot: 0 }, def, 0.4, SUMMER, 4);
  job.params.live = { w: n, h: n };
  const { life } = renderPixelJob(job);
  assert.ok(life.actors.some((a) => a.mask), 'quien está bajo un toldo o una sombrilla queda detrás');
});
