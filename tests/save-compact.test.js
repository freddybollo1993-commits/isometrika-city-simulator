import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays } from './helpers/headless-city.js';
import { StorageManager } from '../js/game/storage.js';
import { Grid } from '../js/game/grid.js';

const store = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (full) throw new Error('QuotaExceededError');
    store.set(k, String(v));
  },
  removeItem: (k) => store.delete(k),
};

const manager = (c) => new StorageManager(c.sim, c.grid, c.sim.research, c.sim.economy);

/** Lo que debe sobrevivir a guardar y cargar, casilla por casilla. */
const mapOf = (grid) => grid.tiles.flat().map((t) => {
  if (!t.building) return [t.gx, t.gy, t.damage || 0, !!t.onFire, !!t.flooded];
  const { residents, supplyChainStatus, serviceLoad, roadMask, bridgeMask, ...b } = t.building;
  return [t.gx, t.gy, t.damage || 0, !!t.onFire, !!t.flooded, JSON.parse(JSON.stringify(b))];
});

function grownCity() {
  const city = createCity({ seed: 6 });
  runDays(city.sim, 200, (s) => autoPlayer(s, city.grid, city.center));
  return city;
}

test('el guardado compacto reconstruye el mapa entero, con sus edificios grandes y daños', () => {
  const a = grownCity();
  // Una casilla secundaria dañada o inundada debe conservar su estado
  const child = a.grid.tiles.flat().find((t) => t.building && t.building.isChild);
  child.damage = 30;
  child.flooded = true;

  const data = JSON.parse(JSON.stringify(a.grid.serialize()));
  const children = data.tiles.filter((t) => t.building && t.building.isChild);
  assert.equal(children.length, 1, 'solo se guarda la casilla secundaria con estado propio');

  const b = new Grid();
  b.deserialize(data);
  assert.deepEqual(mapOf(b), mapOf(a.grid));
});

test('al cargar, cada vivienda del mapa tiene ya sus inquilinos', () => {
  const a = grownCity();
  manager(a).save();
  const b = createCity({ seed: 6 });
  assert.equal(manager(b).load(), true);
  const count = (c) => c.grid.tiles.flat().reduce((n, t) => n + (t.building?.isRoot ? (t.building.residents?.length || 0) : 0), 0);
  assert.ok(count(a) > 0);
  assert.equal(count(b), count(a));
});

test('si no hay espacio, se avisa, se conserva la partida anterior y se puede exportar la actual', () => {
  const a = createCity({ seed: 6 });
  const storage = manager(a);
  assert.equal(storage.save(), true);
  const previous = store.get('isometrika_city_save_v1');
  const failures = [];
  storage.onFailCallback = (n) => failures.push(n);

  full = true;
  a.sim.day = 40;
  assert.equal(storage.save(), false);
  assert.equal(storage.save(), false);
  assert.deepEqual(failures, [1, 2]);
  assert.equal(store.get('isometrika_city_save_v1'), previous);
  assert.equal(JSON.parse(storage.snapshot()).simulation.day, 40);

  full = false;
  assert.equal(storage.save(), true);
  assert.equal(storage.failedSaves, 0);
});
