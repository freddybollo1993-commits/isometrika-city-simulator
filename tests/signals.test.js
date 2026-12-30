import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity } from './helpers/headless-city.js';
import { Grid } from '../js/game/grid.js';
import { Traffic } from '../js/engine/traffic.js';
import { clock, CYCLE, lightOf, redLeft, polesOf, hasSignals } from '../js/engine/signals.js';

test('semáforos: nunca hay paso para las dos calles a la vez y las dos lo tienen en cada ciclo', () => {
  const seen = { u: new Set(), v: new Set() };
  for (let t = 0; t < CYCLE; t += 0.05) {
    clock.time = t;
    const [u, v] = [lightOf(12, 20, 'u'), lightOf(12, 20, 'v')];
    assert.ok(u === 'red' || v === 'red', `${t}: ${u} y ${v}`);
    for (const axis of ['u', 'v']) {
      const l = lightOf(12, 20, axis);
      seen[axis].add(l);
      assert.equal(redLeft(12, 20, axis) > 0, l === 'red');
    }
  }
  for (const axis of ['u', 'v']) assert.deepEqual([...seen[axis]].sort(), ['amber', 'green', 'red']);
});

test('semáforos: un poste por calle que llega, y solo en cruces de tres o cuatro', () => {
  assert.equal(polesOf(15).length, 4);
  assert.deepEqual(polesOf(14).map((p) => p.axis).sort(), ['u', 'u', 'v']);
  for (const mask of [0, 1, 5, 6, 10, 12]) assert.ok(!hasSignals(mask) && !polesOf(mask).length);
});

test('tráfico: nadie pasa la línea en rojo, los peatones cruzan con los coches parados y todos acaban pasando', () => {
  const { grid } = createCity({ seed: 3 });
  for (const row of grid.tiles) for (const t of row) { t.terrain = 'grass'; t.building = null; t.deco = null; t.locked = false; }
  grid.canBuild = () => ({ allowed: true });
  for (const y of [10, 20, 30]) for (let x = 10; x <= 34; x += 2) grid.placeBuilding(x, y, 'road');
  for (const x of [10, 22, 34]) for (let y = 12; y <= 28; y += 2) if (y !== 20) grid.placeBuilding(x, y, 'road');
  const traffic = new Traffic();
  const last = new Map();
  let crossed = 0;
  let walked = 0;
  let still = 0;
  for (let i = 0; i < 150 * 30; i++) {
    for (const a of traffic.agents) last.set(a, { t: a.t, gx: a.gx, gy: a.gy, dx: a.dx, dy: a.dy, crossing: a.crossing });
    const lights = new Map();
    traffic.update(grid, 1 / 30, 200, 0.3);
    for (const a of traffic.agents) {
      const b = last.get(a);
      if (!b) continue;
      if (a.kind === 'car') {
        still = Math.max(still, a.stuck || 0);
        if (b.gx !== a.gx || b.gy !== a.gy || b.t >= 0.4 || a.t < 0.4) continue; // ya con la línea a la espalda
        const j = traffic.junctions.find((q) => q.gx === a.gx + a.dx * 2 && q.gy === a.gy + a.dy * 2);
        if (!j) continue;
        crossed++;
        lights.set(a, lightOf(j.gx, j.gy, a.dx ? 'u' : 'v'));
        // la línea se pisa un instante antes: en rojo solo puede estar recién cambiado
        assert.ok(lights.get(a) !== 'red' || redLeft(j.gx, j.gy, a.dx ? 'u' : 'v') > CYCLE / 2, `${a.type} en rojo`);
      } else if (a.crossing && !b.crossing) {
        const arm = traffic._armAt(grid, a.px, a.py);
        walked++;
        assert.ok(redLeft(arm.gx, arm.gy, arm.axis) > 0, 'peatón cruza con los coches en verde');
      }
    }
  }
  assert.ok(crossed > 100 && walked > 30, `coches ${crossed}, peatones ${walked}`);
  assert.ok(still < 8, `atasco de ${still} s`);
});

test('peatones: doblan por la esquina y nadie se queda parado en medio de la calzada', () => {
  const { grid } = createCity({ seed: 3 });
  for (const row of grid.tiles) for (const t of row) { t.terrain = 'grass'; t.building = null; t.deco = null; t.locked = false; }
  grid.canBuild = () => ({ allowed: true });
  for (let k = 10; k <= 30; k += 2) { grid.placeBuilding(k, 20, 'road'); if (k !== 20) grid.placeBuilding(20, k, 'road'); }
  const traffic = new Traffic();
  const before = new Map();
  let turns = 0;
  for (let i = 0; i < 120 * 30; i++) {
    traffic.update(grid, 1 / 30, 200, 0.3);
    for (const a of traffic.agents) {
      if (a.kind === 'car') continue;
      const [x, y] = [a.px - 21, a.py - 21];
      if (Math.abs(x) < 1 && Math.abs(y) < 1) {
        turns++;
        assert.ok(Math.abs(x) >= 0.6 || Math.abs(y) >= 0.6, `ataja por el cruce en ${x.toFixed(2)}, ${y.toFixed(2)}`);
        if (a.waiting) assert.ok(Math.abs(x) >= 0.6 && Math.abs(y) >= 0.6, `espera en la calzada en ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
      const was = before.get(a);
      if (was) assert.ok(Math.hypot(a.px - was[0], a.py - was[1]) < 0.12, 'salto');
      before.set(a, [a.px, a.py]);
    }
  }
  assert.ok(turns > 500);
});

test('semáforos: quien llega a la esquina con la cola hecha se queda en su sitio, sin saltar de tramo', () => {
  const grid = new Grid(16);
  grid.isUnlocked = () => true;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { grid.getTile(x, y).terrain = 'grass'; grid.getTile(x, y).locked = false; }
  for (let x = 0; x < 16; x += 2) grid.placeBuilding(x, 6, 'road', 0, null, {});
  for (let y = 0; y < 14; y += 2) if (y !== 6) grid.placeBuilding(6, y, 'road', 0, null, {});
  const traffic = new Traffic();
  const walker = (o) => ({ kind: 'walker', type: 'man', dx: 1, dy: 0, ndx: 1, ndy: 0, pdx: 0, pdy: 1, side: 1, speed: 0.22, walk: 0, frame: 0, seed: 1, ...o });
  // el primero espera ya en la esquina; el segundo cambia de tramo en este mismo fotograma
  const first = walker({ gx: 6, gy: 6, t: 0.02, waiting: true, seed: 2 });
  const second = walker({ gx: 6, gy: 4, dx: 0, dy: 1, t: 0.9999, seed: 3 });
  for (const a of [first, second]) traffic._place(a, 2, 1);
  traffic.agents = [first, second];
  const from = [second.px, second.py];
  traffic.update(grid, 1 / 30, 0);
  assert.ok(second.waiting, 'debe esperar detrás del primero');
  assert.ok(Math.hypot(second.px - from[0], second.py - from[1]) < 0.05, `saltó a ${second.px}, ${second.py}`);
});
