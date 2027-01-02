import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/game/config.js';
import { Grid } from '../js/game/grid.js';
import { Traffic } from '../js/engine/traffic.js';
import { Dangers, dangerAt, besideShaky } from '../js/engine/dangers.js';
import { Rescue, tapeAround, rubbleSpots } from '../js/engine/rescue.js';
import { LotLife } from '../js/engine/city-life.js';
import { squadArt } from '../js/engine/pixel/squad-art.js';
import { ACTS, FIG, figurePixels } from '../js/engine/pixel/people-art.js';
import { pixelJob, pixelKey, renderPixelJob, seasonState } from '../js/engine/pixel/pixel-buildings.js';

const rng = (seed = 7) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
const summer = seasonState(45, 0.5).look;

/** Llano con una calle recta por y = 40 y los edificios que se pidan. */
function town() {
  const grid = new Grid(88);
  for (const row of grid.tiles) for (const t of row) { t.deco = null; t.building = null; t.terrain = 'grass'; }
  const put = (gx, gy, id, extra = {}) => {
    const size = id === 'road' ? 2 : CONFIG.BUILDINGS[id].size;
    const b = { id, size, isRoot: true, isChild: false, rootGx: gx, rootGy: gy, level: 1, rotation: 0, health: 100, ...extra };
    for (let y = gy; y < gy + size; y++) for (let x = gx; x < gx + size; x++) grid.tiles[y][x].building = x === gx && y === gy ? b : { id, isRoot: false, isChild: true, rootGx: gx, rootGy: gy };
    return b;
  };
  for (let x = 20; x < 64; x += 2) put(x, 40, 'road', { roadMask: (x > 20 ? 8 : 0) | (x < 62 ? 2 : 0) });
  return { grid, put };
}
const sim = (extra = {}) => ({ now: 5, disasters: { activeDisaster: null, flames: {}, ...extra } });
const life = (id, extra = {}) => {
  const def = CONFIG.BUILDINGS[id];
  const job = pixelJob({ id, gx: 3, gy: 4, size: def.size, level: 2, variant: 0, rotation: 0, ...extra }, def, 0.35, summer, 4);
  job.params.live = { w: def.size, h: def.size };
  return renderPixelJob(job).life;
};
const run = (lot, secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 30) { lot.update(1 / 30); each(lot); } };

test('peligros: criaturas, fuego, edificios que tiemblan y derrumbes; cargar una partida no cuenta como derrumbe', () => {
  const { grid, put } = town();
  const b = put(30, 42, 'residential_low');
  const old = put(40, 42, 'residential_low', { health: 0 });
  const d = new Dangers();
  d.update(0.6, { grid, sim: sim({ flames: { '50,43': 1, '51,43': 2 } }), actors: [{ x: 10, y: 10, alpha: 1 }, { x: 60, y: 60, alpha: 0.1 }] });
  assert.equal(d.falls.length, 0, 'ya estaba en ruinas');
  assert.deepEqual(d.list.map((q) => q.kind).sort(), ['creature', 'fire']);
  assert.ok(dangerAt(d.list, 12, 12) && !dangerAt(d.list, 20, 20));
  b.health = 30;
  d.update(0.6, { grid, sim: sim() });
  assert.ok(besideShaky(d.list, 31, 41.8) && !besideShaky(d.list, 31, 40.1), 'solo se evita su acera');
  assert.ok(!dangerAt(d.list, 31, 41.8), 'de un edificio que tiembla no se huye');
  b.health = 0;
  d.update(0.6, { grid, sim: sim() });
  assert.equal(d.falls.length, 1);
  assert.equal(dangerAt(d.list, 31, 41).kind, 'fall');
  for (let i = 0; i < 20; i++) d.update(0.5, { grid, sim: sim() });
  assert.equal(dangerAt(d.list, 31, 41), null, 'el susto pasa');
  assert.equal(d.falls.length, 1);
  assert.ok(old);
  put(30, 42, 'residential_low', { health: 0 }); // otra partida con ese edificio ya caído
  d.update(0.6, { grid, sim: sim() });
  assert.equal(d.falls.length, 0);
});

test('peatones: dan media vuelta sin saltos y se alejan corriendo del peligro', () => {
  const { grid } = town();
  for (const [dx, x] of [[1, 34], [-1, 46]]) for (const side of [1, -1]) {
    const t = new Traffic();
    t._scan(grid);
    const a = { kind: 'walker', type: 'man', gx: x, gy: 40, dx, dy: 0, t: 0.4, pdx: dx, pdy: 0, ndx: dx, ndy: 0, side, seed: 6, speed: 0.22, walk: 0, frame: 0, px: 0, py: 0 };
    t.agents = [a];
    t._place(a, 2, 1);
    const danger = { x: 41, y: 41, r: 7, kind: 'creature' };
    t.dangers = [danger];
    const from = Math.abs(a.px - 41);
    const row = a.py;
    let last = a.px;
    let ran = false;
    for (let i = 0; i < 30 * 6; i++) {
      t.update(grid, 1 / 30, 0, 0.3);
      if (!t.agents.includes(a)) break;
      assert.ok(Math.abs(a.px - last) < 0.12, `salto de ${last} a ${a.px}`);
      assert.ok(Math.abs(a.py - row) < 0.01, 'sigue en su acera');
      last = a.px;
      ran = ran || a.run;
    }
    assert.ok(ran && Math.abs(a.px - 41) > from + 0.8, `${from} → ${Math.abs(a.px - 41)}`);
    t.dangers = [];
    for (let i = 0; i < 90; i++) t.update(grid, 1 / 30, 0, 0.3);
    assert.ok(!a.run, 'cuando pasa, vuelve a su paso');
  }
});

test('desalojo: los de dentro salen corriendo a la calle y la familia se va con maletas', () => {
  for (const id of ['residential_low', 'residential_high', 'commercial_gastronomy', 'service_school', 'office_corporate'].filter((i) => CONFIG.BUILDINGS[i])) {
    const home = id.startsWith('residential');
    const lot = new LotLife(life(id), rng(4));
    let street = 0;
    lot.join = () => { street++; return null; };
    run(lot, 3);
    lot.evacuate({ family: home });
    const acts = new Set();
    let bags = 0;
    run(lot, 14, () => { for (const p of lot.people) if (p.state !== 'in' && p.alpha > 0.5) { acts.add(p.act); bags += p.look.carry === 'luggage'; assert.ok(ACTS[p.act]); } });
    assert.ok(acts.has('run') || acts.has('panic'), `${id}: ${[...acts]}`);
    assert.ok(!home || bags > 0, `${id}: sin maletas`);
    assert.ok(street >= 3, `${id}: salen ${street}`);
    run(lot, 8);
    assert.ok(lot.deserted, `${id}: quedan ${lot.people.map((p) => p.state)}`);
  }
});

test('vuelta a casa: la familia llega por la acera con maletas y entra', () => {
  const lot = new LotLife(life('residential_low'), rng(4));
  lot.homecoming();
  assert.equal(lot.people.filter((p) => p.look.carry === 'luggage').length, 3);
  let inside = 0;
  run(lot, 9, () => { inside = Math.max(inside, lot.people.filter((p) => p.state === 'in' && p.look.carry === 'luggage').length); });
  assert.ok(inside >= 1);
  run(lot, 25);
  assert.ok(!lot.people.some((p) => p.look.carry === 'luggage'), 'deshacen las maletas');
});

test('edificios vacíos: sin gente ni luces, y con otra imagen', () => {
  const b = { id: 'residential_low', gx: 3, gy: 4, level: 2, variant: 0, rotation: 0, health: 80 };
  assert.ok(life(b.id, { health: 80 }));
  assert.ok(!life(b.id, { health: 80, evicted: true }));
  assert.ok(!life('service_school', { lockdown: true }));
  assert.notEqual(pixelKey(b, 'x', 4), pixelKey({ ...b, evicted: true }, 'x', 4));
  const lit = (extra) => {
    const out = renderPixelJob(pixelJob({ ...b, health: 100, ...extra }, CONFIG.BUILDINGS[b.id], 0.9, summer, 4));
    let n = 0;
    const { data, lights } = out.body;
    if (lights) return lights.reduce((a, q) => a + q, 0); // los edificios con volumen apuntan sus luces
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0xf5 && data[i + 1] === 0xc9 && data[i + 2] === 0x6a) n++;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0xfd && data[i + 1] === 0xe6 && data[i + 2] === 0x8a) n++;
    return n;
  };
  assert.ok(lit({}) > 20 && lit({ evicted: true }) < lit({}) * 0.4, `${lit({ evicted: true })} / ${lit({})}`);
});

test('rescate: cinta, policía, bomberos, curiosos y alguien a salvo; sin parques de bomberos ayudan los vecinos', () => {
  for (const staffed of [true, false]) {
    const { grid, put } = town();
    const b = put(40, 42, 'residential_low', { health: 0 });
    if (staffed) { put(24, 42, 'service_police'); put(56, 42, 'service_fire'); }
    const size = CONFIG.BUILDINGS.residential_low.size;
    const fall = { id: 1, b, gx: 40, gy: 42, w: size, h: size, x: 40 + size / 2, y: 42 + size / 2, age: 0 };
    const rescue = new Rescue(rng(3));
    const looks = new Set();
    const acts = new Set();
    let tape = 0;
    let closed = 0;
    const traffic = new Traffic();
    traffic.dangers = [{ soft: true, fall, x: fall.x, y: fall.y, w: size, h: size }];
    for (let i = 0; i < 30 * 60; i++) {
      fall.age += 1 / 30;
      const units = rescue.update(1 / 30, { grid, falls: [fall] });
      if (i % 30 === 0) { traffic._scan(grid); closed = Math.max(closed, traffic._wet.size); }
      if (fall.age < 6.9) assert.equal(units.length, 0);
      assert.equal(new Set(units.map((u) => u.id)).size, units.length);
      for (const u of units) {
        assert.ok(Number.isFinite(u.x + u.y) && u.alpha >= 0 && u.alpha <= 1);
        if (u.art.kind === 'man') { looks.add(u.art.look.replace(/\d+/, '')); acts.add(u.art.act); assert.ok(ACTS[u.art.act]); }
        if (u.art.kind === 'car') looks.add(u.art.type);
        if (u.art.kind === 'tape') tape++;
      }
      if (i % 200 === 0) for (const u of units) assert.ok(squadArt(u.art, false, 4).data.some((v) => v));
    }
    assert.equal(rescue.update(0.1, { grid, falls: [fall] }).length, 0, 'se marchan');
    assert.equal(looks.has('fireman') && looks.has('police') && looks.has('firetruck') && tape > 0, staffed, [...looks].join());
    assert.ok(staffed ? closed > 0 : closed === 0, `calles cortadas: ${closed}`);
    traffic._scan(grid);
    assert.equal(traffic._wet.size, 0, 'la calle se vuelve a abrir');
    assert.ok(looks.has('civ') && looks.has('dust') && acts.has('shovel') && acts.has('cheer') && acts.has('clap'), [...acts].join());
  }
});

test('rescate: nadie se acerca con una criatura al lado, y la cinta y los que buscan no pisan otros edificios', () => {
  const { grid, put } = town();
  const b = put(40, 42, 'residential_low', { health: 0 });
  const size = b.size;
  put(40 + size, 42, 'residential_low');
  const f = { id: 1, b, gx: 40, gy: 42, w: size, h: size, x: 40 + size / 2, y: 42 + size / 2, age: 20 };
  assert.equal(new Rescue().update(0.1, { grid, falls: [f], list: [{ x: 41, y: 44, r: 5 }] }).length, 0);
  assert.ok(new Rescue().update(3, { grid, falls: [f] }).length > 0);
  for (const s of [...tapeAround(grid, f), ...rubbleSpots(grid, f, 5)]) assert.ok(s.x < 40 + size + 0.1, 'el lado del vecino queda libre');
});

test('la maleta se ve y no se sale de la figura', () => {
  const o = { shirt: '#d9542c', pants: '#2f4a7a', seed: 3 };
  for (const child of [false, true]) {
    const plain = figurePixels({ ...o, child }, 'walk', 2);
    const bag = figurePixels({ ...o, child, carry: 'luggage' }, 'walk', 2);
    let n = 0;
    for (let i = 3; i < bag.length; i += 4) if (bag[i] === 255 && plain[i] !== 255) n++;
    assert.ok(n > 40, `${n} píxeles`);
    for (let y = 0; y < FIG.H; y++) assert.ok(bag[(y * FIG.W) * 4 + 3] !== 255 && bag[(y * FIG.W + FIG.W - 1) * 4 + 3] !== 255);
  }
});

test('una nave a la vista: la gente se para a mirar, los coches frenan y al irse todo sigue', () => {
  const { grid } = town();
  const t = new Traffic();
  const go = (secs) => { for (let i = 0; i < secs * 30; i++) t.update(grid, 1 / 30, 400); };
  go(25);
  const all = () => t.agents.filter((a) => a.px !== undefined && !a.inside);
  const walkers = () => all().filter((a) => a.kind === 'walker');
  assert.ok(walkers().length > 2, `${t.agents.length} en la calle`);
  assert.ok(walkers().every((a) => !a.gaze));
  t.sights = [{ x: 42, y: 41, r: 40, cars: 40 }];
  go(3);
  assert.ok(walkers().filter((a) => a.gaze).length >= walkers().length * 0.4, 'la mayoría mira');
  const cars = all().filter((a) => a.kind === 'car').map((a) => [a, a.px, a.py]);
  go(1);
  assert.ok(cars.every(([a, x, y]) => Math.hypot(a.px - x, a.py - y) < 0.05), 'coches parados');
  t.sights = [];
  go(2);
  assert.ok(walkers().every((a) => !a.gaze));
});
