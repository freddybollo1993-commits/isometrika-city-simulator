import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, buildNearCenter, autoPlayer, maintainCity, emptyArea, stillCamera } from './helpers/headless-city.js';
import { stateFor, districtId, STATES, DISTRICT } from '../js/game/districts.js';

/** Crece solo con casas, negocios y suministros: sin escuela, policía ni parques. */
function housesOnly(sim, grid, center) {
  if (sim.day % 3) return;
  maintainCity(sim, grid);
  const wants = [];
  if (sim.foodCapacity < sim.population * 1.2) wants.push('farm_organic');
  if (sim.powerDemand > sim.powerSupply * 0.85) wants.push('utility_power_solar');
  if (sim.waterDemand > sim.waterSupply * 0.85) wants.push('utility_water_tower');
  if (sim.population >= sim.housingCapacity - 2) wants.push('residential_low', 'residential_low');
  if (sim.unemploymentRate > 8) wants.push('commercial_store', 'industrial_mass', 'commercial_gastronomy');
  for (const id of wants) buildNearCenter(sim, grid, center, id);
}

function neglected(days, seed = 2) {
  const city = createCity({ seed });
  const seen = [];
  for (let i = 0; i < days; i++) {
    housesOnly(city.sim, city.grid, city.center);
    city.sim.tick(stillCamera);
    seen.push(...city.sim.events.filter((e) => e.type === 'district').map((e) => ({ day: city.sim.day, text: e.text })));
  }
  return { ...city, seen };
}

test('el estado sale de la nota, con holgura para mejorar y tiempo antes de quedar abandonado', () => {
  assert.equal(stateFor(90, 'stable'), 'prosper');
  assert.equal(stateFor(81, 'stable'), 'stable', 'para subir hace falta pasar el límite con holgura');
  assert.equal(stateFor(81, 'prosper'), 'prosper');
  assert.equal(stateFor(24, 'decline'), 'marginal');
  assert.equal(stateFor(26, 'marginal'), 'marginal');
  assert.equal(stateFor(29, 'marginal'), 'decline');
  assert.equal(stateFor(0, 'marginal', 5), 'marginal', 'primero pasa semanas siendo marginal');
  assert.equal(stateFor(0, 'marginal', DISTRICT.ABANDON_DAYS), 'abandoned');
});

test('muchas casas sin escuela ni policía: el barrio cae poco a poco, hay robos y se va la gente', () => {
  const { sim, seen } = neglected(85);
  const fall = (word) => seen.find((e) => e.text.includes(word));
  assert.ok(fall('declive'), 'avisa de que entra en declive');
  assert.ok(fall('marginal'), 'y de que se vuelve marginal');
  assert.ok(fall('marginal').day - fall('declive').day >= 12, 'hay tiempo para reaccionar entre un aviso y otro');
  const d = sim.districts.list[0];
  assert.ok(d.combos.includes('slum'));
  assert.ok(d.thefts > 0, 'hay robos');
  assert.equal(sim.districts.appeal(44, 44), 0, 'nadie nuevo se muda');
  assert.ok(sim.securityBreakdown.factors.some((f) => f.label === 'Barrios sin control'));
  // el censo se hace antes de que lleguen o se marchen los del día
  assert.equal(sim.citizens.citizens.size, sim.population - sim.migration.change, 'el censo cuadra con la población');
});

test('un barrio abandonado no mejora solo; con servicios y empleo se recupera y reabre', () => {
  const { sim, grid, center } = neglected(150);
  const worst = sim.districts.list[0];
  assert.equal(worst.state, 'abandoned');
  const shut = () => grid.tiles.flat().filter((t) => t.building && (t.building.boarded || t.building.shuttered)).length;
  assert.ok(shut() > 0, 'quedan edificios tapiados');
  for (let i = 0; i < 20; i++) sim.tick(stillCamera);
  assert.equal(sim.districts.list[0].state, 'abandoned', 'sin arreglar nada sigue igual');

  sim.economy.stateFunds = sim.economy.corporateFunds = 60000;
  for (let i = 0; i < 110; i++) {
    autoPlayer(sim, grid, center); // un alcalde que atiende lo que piden
    sim.tick(stillCamera);
  }
  const now = sim.districts.map.get(worst.id);
  assert.ok(now.score > STATES.decline.from, `se recupera (${now.score})`);
  assert.ok(['decline', 'stable', 'prosper'].includes(now.state), now.state);
  assert.equal(shut(), 0, 'todo ha vuelto a abrir');
});

test('un barrio próspero vende y alquila algo más; uno marginal, bastante menos', () => {
  const { sim } = createCity();
  for (let i = 0; i < 3; i++) sim.tick(stillCamera);
  const d = sim.districts.list[0];
  const { x, y } = [...sim.citizens.residentialBuildings.values()].find((h) => districtId(h.x, h.y) === d.id);
  d.combos = [];
  const at = (state) => { d.state = state; return [sim.districts.salesFactor(x, y), sim.districts.rentFactor(x, y), sim.districts.growthFactor(x, y)]; };
  assert.deepEqual(at('stable'), [1, 1, 1]);
  assert.ok(at('prosper').every((v) => v > 1 && v <= 1.25));
  assert.ok(at('marginal').every((v) => v < 0.9));
  assert.ok(at('abandoned')[0] < 0.6);
});

test('un barrio pequeño puede decaer, pero no volverse marginal', () => {
  const { sim, grid } = createCity();
  const o = emptyArea(grid, 4, 4);
  for (let i = 0; i < 2; i++) sim.tick(stillCamera);
  grid.placeBuilding(o.gx, o.gy, 'residential_low', 0);
  sim.demands.threshold = () => 0; // la ciudad ya lo exige todo
  for (let i = 0; i < 3; i++) sim.tick(stillCamera);
  for (const d of sim.districts.list) if (!d.big) assert.ok(d.target >= DISTRICT.SMALL_MIN);
});

test('los barrios se guardan y la partida sigue igual al cargarla', () => {
  const { sim, grid } = neglected(70);
  const saved = JSON.parse(JSON.stringify({ sim: sim.serialize(), grid: grid.serialize() }));
  const other = createCity({ seed: 99 });
  other.grid.deserialize(saved.grid);
  other.sim.deserialize(saved.sim);
  const look = (s) => s.districts.list.map((d) => [d.id, d.score, d.state, d.target, d.combos, d.since, d.thefts]);
  assert.deepEqual(look(other.sim), look(sim));
  other.sim.recalculateCapacities();
  sim.recalculateCapacities();
  assert.equal(other.sim.housingCapacity, sim.housingCapacity, 'las plazas no cambian al cargar');
  // sin barrios guardados (partidas anteriores) se empieza de cero sin fallar
  delete saved.sim.districts;
  other.sim.deserialize(saved.sim);
  assert.equal(other.sim.districts.list.length, 0);
  other.sim.tick(stillCamera);
  assert.ok(other.sim.districts.list.length > 0);
});

test('unas casas nuevas sin vecinos no hacen decaer el barrio', () => {
  const { sim, grid } = createCity();
  for (let i = 0; i < 3; i++) sim.tick(stillCamera);
  const d = sim.districts.list[0];
  for (const h of sim.citizens.residentialBuildings.values()) h.residents.length = 0;
  Object.assign(d, { score: 50, state: 'stable', target: 5 });
  sim.districts.update(sim.day + 1);
  assert.equal(d.score, 50);
  Object.assign(d, { score: 15, state: 'marginal', since: sim.day });
  sim.districts.update(sim.day + 2);
  assert.ok(d.score < 15, 'si se vació por marginal, sigue cayendo');
});
