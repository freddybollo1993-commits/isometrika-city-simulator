import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, seedRandom } from './helpers/headless-city.js';
import { StorageManager } from '../js/game/storage.js';

const still = new Proxy({}, { get: () => () => {} });

/** Una ciudad de 30 días y luego 8 más, calculados con `day`. */
function grow(day) {
  seedRandom(11);
  const { sim, grid, center } = createCity();
  for (let i = 0; i < 30; i++) { autoPlayer(sim, grid, center); sim.tick(still); }
  for (let i = 0; i < 8; i++) day(sim);
  const { ledger } = sim.economy;
  return { text: JSON.stringify(sim.serialize()), state: sim.economy.stateFunds, savings: sim.citizens.getTotalSavings(), day: sim.day, happy: sim.happiness, ledger: !!ledger };
}

test('el día calculado por tramos da exactamente lo mismo que de una vez', () => {
  let parts = 0;
  const whole = grow((sim) => sim.tick(still));
  const split = grow((sim) => {
    assert.equal(sim.beginDay(), true);
    while (!sim.stepDay(0)) parts++;
  });
  assert.ok(parts > 8 * 10, `se reparte de verdad: ${parts} tramos`);
  assert.equal(split.day, whole.day);
  assert.equal(split.text, whole.text);
  assert.deepEqual(split, whole);
});

test('nunca queda un día a medias: al guardar o al empezar el siguiente se completa', () => {
  seedRandom(5);
  const { sim, grid, center } = createCity();
  for (let i = 0; i < 12; i++) { autoPlayer(sim, grid, center); sim.tick(still); }
  const { day } = sim;
  sim.beginDay();
  sim.stepDay(0);
  assert.ok(sim.dayRun, 'a medias');
  const store = new StorageManager(sim, grid, sim.research, sim.economy);
  store.simulation = sim; store.grid = grid;
  store.snapshot();
  assert.equal(sim.dayRun, null);
  assert.equal(sim.day, day + 1);
  sim.beginDay();
  sim.beginDay();
  assert.equal(sim.day, day + 3, 'el anterior se cerró antes de empezar otro');
  sim.finishDay();
  sim.isPaused = true;
  assert.equal(sim.beginDay(), false, 'en pausa no empieza ninguno');
});

test('un fallo a mitad del día no lo deja atascado', () => {
  const { sim } = createCity();
  sim.beginDay();
  sim.repairs.update = () => { throw new Error('x'); };
  assert.throws(() => sim.finishDay(), /x/);
  assert.equal(sim.dayRun, null);
  assert.equal(sim.stepDay(1), true);
});
