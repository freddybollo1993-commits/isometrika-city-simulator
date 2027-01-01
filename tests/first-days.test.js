import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, buildNearCenter, runDays } from './helpers/headless-city.js';
import { jobsAdvice } from '../js/game/jobs.js';

test('sin tocar nada, el pueblo llena sus casas en dos semanas', () => {
  for (const seed of [1, 5, 9]) {
    const { sim } = createCity({ seed });
    runDays(sim, 14);
    assert.equal(sim.population, sim.housingCapacity, `semilla ${seed}`);
  }
});

test('poner solo casas acaba en paro, y el aviso lleva a un negocio que lo arregla', () => {
  const { sim, grid, center } = createCity({ seed: 5 });
  for (let n = 0; n < 4; n++) assert.ok(buildNearCenter(sim, grid, center, 'residential_low'));
  runDays(sim, 20);
  assert.ok(sim.unemploymentRate > 25);
  const before = sim.population;
  const diag = sim.getCityDiagnostics();
  assert.match(diag.text, /no tienen trabajo/);
  assert.equal(diag.showCard, jobsAdvice(sim).def.id);
  assert.ok(buildNearCenter(sim, grid, center, diag.showCard), 'se puede construir ya');
  const { gx, gy } = grid.rootsOf(diag.showCard)[0];
  const site = grid.getTile(gx, gy).building;
  site.construction = { start: sim.day, days: 3 };
  assert.ok(jobsAdvice(sim).pending.building > 0);
  assert.equal(sim.getCityDiagnostics().showCard, undefined, 'con la obra en marcha no pide otro');
  site.construction = null;
  runDays(sim, 15);
  assert.ok(sim.population >= before + 8, `${before} → ${sim.population}`);
});

test('con las casas llenas y paro, primero pide empleo y no más casas', () => {
  const { sim } = createCity({ seed: 5 });
  runDays(sim, 20);
  assert.ok(sim.population >= sim.housingCapacity && sim.unemploymentRate > 25);
  assert.match(sim.getCityDiagnostics().text, /trabajo/);
});
