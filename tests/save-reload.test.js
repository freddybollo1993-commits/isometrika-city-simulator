import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays, seedRandom } from './helpers/headless-city.js';
import { StorageManager } from '../js/game/storage.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const stillCamera = new Proxy({}, { get: () => () => {} });

const snapshot = (sim) => {
  const list = [...sim.citizens.citizens.values()];
  return {
    citizens: list.length,
    savings: Math.round(sim.citizens.getTotalSavings() * 100) / 100,
    superior: list.filter((c) => c.educationLevel === 2).length,
    broke: list.filter((c) => c.savings < 0.5).length,
    housed: [...sim.citizens.residentialBuildings.values()].reduce((s, h) => s + h.residents.length, 0),
  };
};

test('se guardan todos los vecinos, no solo los 301 primeros', async () => {
  const { CitizenManager, Citizen } = await import('../js/game/citizens.js');
  const m = new CitizenManager(null);
  for (let i = 1; i <= 450; i++) {
    const c = new Citizen(i, 'bldg_0_0', i % 3);
    c.savings = i;
    m.citizens.set(i, c);
  }
  const back = new CitizenManager(null);
  back.deserialize(JSON.parse(JSON.stringify(m.serialize())));
  assert.equal(back.citizens.size, 450);
  assert.equal(back.getTotalSavings(), m.getTotalSavings());
});

test('guardar y recargar conserva a todos los vecinos, sus ahorros y su vivienda', () => {
  const a = createCity({ seed: 5 });
  runDays(a.sim, 330, (s) => autoPlayer(s, a.grid, a.center));
  assert.ok(a.sim.citizens.citizens.size > 100, 'la prueba necesita una ciudad poblada');
  // Un vecino arruinado debe seguir arruinado tras cargar
  [...a.sim.citizens.citizens.values()][0].savings = 0;
  new StorageManager(a.sim, a.grid, a.sim.research, a.sim.economy).save();

  const b = createCity({ seed: 5 });
  assert.equal(new StorageManager(b.sim, b.grid, b.sim.research, b.sim.economy).load(), true);
  assert.deepEqual(snapshot(b.sim), snapshot(a.sim));

  // Y el día siguiente transcurre igual que si no se hubiera recargado (mismo azar para ambas)
  seedRandom(99);
  a.sim.tick(stillCamera);
  seedRandom(99);
  b.sim.tick(stillCamera);
  assert.deepEqual(snapshot(b.sim), snapshot(a.sim));
  assert.equal(Math.round(b.sim.happiness), Math.round(a.sim.happiness));
});

test('las partidas antiguas (vecinos guardados como objetos) siguen cargando', () => {
  const { sim } = createCity({ seed: 3 });
  const data = sim.citizens.serialize();
  data.citizens = data.citizens.map(([id, homeId, edu, savings, happiness]) => ({ id, homeId, edu, savings, happiness }));
  const other = createCity({ seed: 3 }).sim;
  other.citizens.deserialize(data);
  assert.equal(other.citizens.citizens.size, sim.citizens.citizens.size);
  assert.equal(Math.round(other.citizens.getTotalSavings()), Math.round(sim.citizens.getTotalSavings()));
});
