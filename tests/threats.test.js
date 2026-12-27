import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays, buildNearCenter } from './helpers/headless-city.js';
import { THREAT_RULES, THREAT_TYPES, RESPONSE_TEAMS } from '../js/game/threats.js';
import { CONFIG } from '../js/game/config.js';

const stillCamera = new Proxy({}, { get: () => () => {} });
const cityTotal = (sim) => sim.economy.stateFunds + sim.economy.corporateFunds + sim.citizens.getTotalSavings();

/** Ciudad de 40 días con dinero de sobra para probar las respuestas. */
function town(seed = 4) {
  const c = createCity({ seed, threats: true });
  c.sim.threats.enabled = false; // sin apariciones al azar mientras se prepara
  runDays(c.sim, 40, (s) => autoPlayer(s, c.grid, c.center));
  c.sim.economy.ledger.balances.state = 50000;
  c.sim.threats.enabled = true;
  return c;
}

/** Coloca una criatura junto al edificio que hay más cerca del centro del pueblo. */
function spawnNearTown(sim, grid, center, type = 'beast', size = 1) {
  const near = sim.threats._nearestBuilding(center + 0.5, grid.town.roadRow + 4.5, 30);
  return sim.threats._spawn(type, THREAT_TYPES[type].origin, near.gx + 0.5, near.gy + 0.5, size);
}

const tickSafely = (sim) => {
  // Solo la criatura de la prueba: sin apariciones nuevas
  const risks = sim.threats.risks;
  sim.threats.risks = () => ({ labs: [], wild: 0, water: 0 });
  sim.tick(stillCamera);
  sim.threats.risks = risks;
};

test('el daño crece con el tamaño y con los días que la criatura sigue libre', () => {
  const { sim } = town();
  const small = sim.threats._spawn('beast', 'wild', 10.5, 10.5, 1);
  const big = sim.threats._spawn('colossus', 'lab', 12.5, 12.5, 3);
  assert.ok(sim.threats.dailyDamage(big) >= 3 * sim.threats.dailyDamage(small));
  const day0 = sim.threats.dailyDamage(small);
  small.daysFree = 10;
  assert.ok(sim.threats.dailyDamage(small) > day0 * 2);
});

test('una criatura libre daña edificios, crece y acaba derrumbando alguno', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  let damaged = 0;
  for (let i = 0; i < THREAT_RULES.GROW_EVERY_DAYS + 6 && sim.threats.find(t.id); i++) tickSafely(sim);
  assert.ok(t.size >= 2, `debía crecer (tamaño ${t.size})`);
  for (const row of grid.tiles) for (const tile of row) if (tile.building && tile.building.isRoot && tile.damage > 0) damaged++;
  assert.ok(damaged > 0, 'debía dañar edificios');
  for (let i = 0; i < 30 && sim.threats.find(t.id); i++) tickSafely(sim);
  const ruined = grid.tiles.flat().filter((tile) => tile.building && tile.building.ruined).length;
  assert.ok(ruined > 0, 'con el tiempo derrumba edificios');
});

test('un edificio derrumbado deja de funcionar y vuelve al repararlo', () => {
  const { sim, grid } = town();
  const { gx, gy } = grid.rootsOf('farm_organic')[0];
  const before = sim.foodCapacity;
  sim.policies.emergencyReliefFund.active = false; // sin reparación automática
  grid.damageTile(gx, gy, 100);
  tickSafely(sim);
  assert.equal(grid.tiles[gy][gx].building.ruined, true);
  sim.recalculateCapacities();
  assert.ok(sim.foodCapacity < before, 'la granja derrumbada no produce');
  grid.repairTile(gx, gy, 100);
  tickSafely(sim);
  assert.equal(grid.tiles[gy][gx].building.ruined, undefined);
});

test('la plaga se extiende si nadie actúa y la cuarentena la frena', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'plague', 1);
  tickSafely(sim);
  tickSafely(sim);
  const spread = t.contaminated.length;
  assert.ok(spread > 1, 'la plaga contamina casillas vecinas');
  const r = sim.threats.quarantine(t.id);
  assert.equal(r.ok, true);
  tickSafely(sim);
  tickSafely(sim);
  assert.equal(t.contaminated.length, spread, 'en cuarentena no se extiende');
  const locked = grid.tiles.flat().filter((tile) => tile.building && tile.building.lockdown).length;
  assert.ok(locked > 0, 'los edificios de la zona cierran');
});

test('el equipo adecuado neutraliza; uno inadecuado solo debilita y cuesta igual', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'mutant', 2);
  const wrong = sim.threats.sendTeam(t.id, 'bio');
  assert.equal(wrong.ok, true);
  assert.equal(wrong.right, false);
  assert.equal(t.health, 100 - THREAT_RULES.WRONG_TEAM_DAMAGE);
  const right = sim.threats.sendTeam(t.id, THREAT_TYPES.mutant.team);
  assert.equal(right.right, true);
  assert.equal(right.resolved, true);
  assert.equal(sim.threats.find(t.id), null);
  assert.ok(sim.threats.history[0].spent >= wrong.cost + right.cost - 1);
});

test('una plaga neutralizada sigue cerrando su zona hasta que se limpia', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'plague', 1);
  tickSafely(sim);
  sim.threats.sendTeam(t.id, 'bio');
  assert.equal(t.health, 0);
  assert.ok(sim.threats.find(t.id), 'sin limpiar sigue activa');
  const r = sim.threats.cleanup(t.id);
  assert.equal(r.ok, true);
  assert.equal(r.resolved, true);
  assert.equal(grid.tiles.flat().filter((tile) => tile.building && tile.building.lockdown).length, 0);
});

test('contener rápido da muestras para la investigación', () => {
  const { sim, grid, center } = town();
  const rp = sim.research.points;
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  sim.threats.sendTeam(t.id, 'armed');
  assert.equal(sim.research.points, rp + THREAT_RULES.QUICK_REWARD_RP);
});

test('sin respuesta, la región interviene y el Estado paga aunque se endeude', () => {
  const { sim, grid, center } = town();
  sim.economy.ledger.balances.state = 100;
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  for (let i = 0; i < THREAT_RULES.REGION_AFTER_DAYS + 2 && sim.threats.find(t.id); i++) tickSafely(sim);
  assert.equal(sim.threats.find(t.id), null);
  assert.equal(sim.threats.history[0].how, 'region');
  assert.ok(sim.economy.stateFunds < 0);
});

test('sin fondos no se puede pagar el plan de acción', () => {
  const { sim, grid, center } = town();
  sim.economy.ledger.balances.state = 10;
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  assert.equal(sim.threats.sendTeam(t.id, 'armed').ok, false);
  assert.equal(sim.threats.quarantine(t.id).ok, false);
  assert.equal(t.health, 100);
});

test('un servicio del ramo cerca abarata el equipo', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  const far = RESPONSE_TEAMS.armed.cost * sim.region.priceIndex;
  const police = grid.rootsOf('service_police')[0];
  if (police) {
    t.x = police.gx + 0.5;
    t.y = police.gy + 0.5;
    assert.ok(sim.threats.teamCost(t, 'armed') < far * 0.8);
  }
  t.x = 0.5;
  t.y = 0.5;
  assert.equal(sim.threats.teamCost(t, 'armed'), Math.round(far));
});

test('el riesgo de fuga sube con el nivel del Instituto y baja con la bioseguridad', () => {
  const { sim, grid, center } = town();
  sim.population = Math.max(sim.population, 200);
  grid.checkPopulationThreshold = () => ({ allowed: true });
  sim.economy.ledger.balances.state = 80000;
  assert.ok(buildNearCenter(sim, grid, center, 'service_research'), 'se construye el Instituto');
  const { gx, gy } = grid.rootsOf('service_research')[0];
  const b = grid.tiles[gy][gx].building;
  b.construction = null;
  b.wear = 0;
  sim.hasPowerOutage = false;
  const p1 = sim.threats.risks().labs[0].chance;
  b.level = 3;
  const p3 = sim.threats.risks().labs[0].chance;
  assert.ok(p3 > p1 * 5);
  sim.policies.biosafety.active = true;
  assert.ok(sim.threats.risks().labs[0].chance < p3 * 0.5);
});

test('las amenazas no aparecen durante la fundación', () => {
  const { sim } = createCity({ seed: 2, threats: true });
  sim.threats.risks = () => ({ labs: [], wild: 1, water: 1 });
  runDays(sim, THREAT_RULES.GRACE_DAYS - 2);
  assert.equal(sim.threats.active.length, 0);
});

test('con criaturas activas el dinero se sigue conservando en el libro contable', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'plague', 2);
  for (let i = 0; i < 12; i++) {
    const before = cityTotal(sim);
    if (i === 2) sim.threats.quarantine(t.id);
    if (i === 4) sim.threats.sendTeam(t.id, 'chem');
    tickSafely(sim);
    const d = sim.economy.ledger.lastDay;
    assert.ok(Math.abs(cityTotal(sim) - (before + d.externalIn - d.externalOut)) < 0.05, `día ${sim.day}`);
  }
});

test('las amenazas se guardan y se recuperan', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'plague', 2);
  tickSafely(sim);
  sim.threats.quarantine(t.id);
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const other = createCity({ seed: 4, threats: true }).sim;
  other.deserialize(data);
  const back = other.threats.find(t.id);
  assert.ok(back);
  assert.deepEqual(back.contaminated, t.contaminated);
  assert.deepEqual(back.quarantine, t.quarantine);
  assert.ok(CONFIG.POLICIES.biosafety && CONFIG.POLICIES.wildlifePatrol);
});

test('en partida normal aparecen criaturas de vez en cuando, no a diario', () => {
  const { sim, grid, center } = createCity({ seed: 9, threats: true });
  let spawns = 0;
  const spawn = sim.threats._spawn.bind(sim.threats);
  sim.threats._spawn = (...a) => { spawns++; return spawn(...a); };
  // El jugador automático manda el equipo adecuado en cuanto aparece una
  runDays(sim, 360, (s) => {
    autoPlayer(s, grid, center);
    for (const t of [...s.threats.active]) {
      if (t.health > 0) s.threats.sendTeam(t.id, THREAT_TYPES[t.type].team);
      if (t.contaminated.length) s.threats.cleanup(t.id);
    }
  });
  assert.ok(spawns >= 1 && spawns <= 25, `${spawns} apariciones en 360 días`);
});
