import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays, buildNearCenter } from './helpers/headless-city.js';
import { THREAT_RULES, THREAT_TYPES, RESPONSE_TEAMS, teamsFor } from '../js/game/threats.js';
import { DISPATCH } from '../js/game/dispatch.js';
import { REMAINS } from '../js/game/remains.js';
import { CONFIG } from '../js/game/config.js';
import { EMERGENCY_LOAN } from '../js/game/economy.js';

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
  sim.threats.risks = () => ({ labs: [], wild: 0, sea: 0 });
  sim.tick(stillCamera);
  sim.threats.risks = risks;
};

/** Hace llegar a los equipos que van de camino y devuelve los avisos. */
const land = (sim) => {
  const events = sim.advance(3);
  sim.advance(0);
  return events;
};
const staying = (sim) => { sim.threats._flees = () => false; };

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
  staying(sim);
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
  sim.recalculateCapacities(); // la misma cuenta que después, sin contar cuántos peones hay hoy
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
  assert.equal(t.health, 100, 'todavía no ha llegado');
  assert.equal(sim.threats.sendTeam(t.id, 'bio').ok, false, 'no se manda dos veces el mismo');
  land(sim);
  assert.equal(t.health, 100 - THREAT_RULES.WRONG_TEAM_DAMAGE);
  const right = sim.threats.sendTeam(t.id, THREAT_TYPES.mutant.team);
  assert.equal(right.ok, true);
  assert.match(land(sim)[0].text, /contenida/);
  assert.equal(sim.threats.find(t.id), null);
  assert.ok(sim.threats.history[0].spent >= wrong.cost + right.cost - 1);
});

test('una plaga neutralizada sigue cerrando su zona hasta que se limpia', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'plague', 1);
  tickSafely(sim);
  sim.threats.sendTeam(t.id, 'bio');
  land(sim);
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
  land(sim);
  assert.equal(sim.research.points, rp + THREAT_RULES.QUICK_REWARD_RP);
});

test('sin respuesta, la región interviene y el Estado paga aunque se endeude', () => {
  const { sim, grid, center } = town();
  sim.economy.ledger.balances.state = 100;
  staying(sim);
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  for (let i = 0; i < THREAT_RULES.REGION_AFTER_DAYS + 2 && sim.threats.find(t.id); i++) tickSafely(sim);
  assert.equal(sim.threats.find(t.id), null);
  assert.equal(sim.threats.history[0].how, 'region');
  assert.ok(sim.economy.stateFunds < 0);
});

test('sin fondos, la región adelanta el plan y se devuelve a plazos, sin crear dinero', () => {
  const { sim, grid, center } = town();
  tickSafely(sim); // cierra en el libro lo que se pagó preparando la ciudad
  sim.economy.ledger.balances.state = 10;
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  const r = sim.threats.sendTeam(t.id, 'armed');
  assert.equal(r.ok, true);
  assert.equal(sim.economy.stateFunds, 10, 'lo que había sigue en el Tesoro');
  const owed = sim.economy.regionLoan.left;
  assert.ok(Math.abs(owed - r.cost * (1 + EMERGENCY_LOAN.FEE)) < 1);
  sim.economy.ledger.balances.state = 9000;
  const before = cityTotal(sim);
  tickSafely(sim);
  assert.ok(sim.economy.regionLoan.left < owed);
  const d = sim.economy.ledger.lastDay;
  assert.ok(Math.abs(cityTotal(sim) - (before + d.externalIn - d.externalOut)) < 0.05);
  const copy = createCity({ seed: 4 }).sim;
  copy.economy.deserialize(JSON.parse(JSON.stringify(sim.economy.serialize())));
  assert.deepEqual(copy.economy.regionLoan, sim.economy.regionLoan);
  for (let i = 0; i < EMERGENCY_LOAN.DAYS; i++) sim.economy.repayRegion();
  assert.equal(sim.economy.regionLoan, null, 'devuelto');
});

test('con el Tesoro en negativo no se cobra el plazo del adelanto', () => {
  const { sim } = town();
  sim.economy.ledger.balances.state = -50;
  sim.economy.regionLoan = { left: 500, daily: 20 };
  sim.economy.repayRegion();
  assert.equal(sim.economy.stateFunds, -50);
  assert.equal(sim.economy.regionLoan.left, 500);
});

test('la criatura deja atrás lo que ya ha derrumbado y va a por el siguiente', () => {
  const { sim, grid, center } = town();
  staying(sim);
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  const first = sim.threats._nearestBuilding(t.x, t.y, 30);
  grid.damageTile(first.gx, first.gy, 100);
  assert.notDeepEqual(sim.threats._nearestBuilding(t.x, t.y, 30), first);
  for (let i = 0; i < 15 && sim.threats.find(t.id); i++) tickSafely(sim);
  assert.ok(sim.threats.ruinsCaused(t) >= 3, `${sim.threats.ruinsCaused(t)} derrumbes`);
});

test('sin fondos y con el adelanto agotado no se puede pagar el plan de acción', () => {
  const { sim, grid, center } = town();
  sim.economy.ledger.balances.state = 10;
  sim.economy.regionLoan = { left: EMERGENCY_LOAN.MAX * 2, daily: 1 };
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  assert.equal(sim.threats.sendTeam(t.id, 'armed').ok, false);
  assert.equal(sim.threats.quarantine(t.id).ok, false);
  assert.equal(t.health, 100);
});

/** Pone un edificio de servicio terminado en la primera parcela libre. */
function addService(sim, grid, center, id) {
  grid.checkPopulationThreshold = () => ({ allowed: true });
  if (!grid.rootsOf(id).length) assert.ok(buildNearCenter(sim, grid, center, id), id);
  const { gx, gy } = grid.rootsOf(id)[0];
  grid.tiles[gy][gx].building.construction = null;
  return grid.rootsOf(id)[0];
}

test('el equipo sale del edificio de su ramo; si no lo hay o está en ruinas, de la región y tarda más', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  grid.rootsOf('service_police').forEach(({ gx, gy }) => grid.removeBuilding && grid.removeBuilding(gx, gy));
  const far = sim.threats.travel(t, 'armed');
  if (!grid.rootsOf('service_police').length) assert.deepEqual([far.from, far.days], [null, DISPATCH.REGION]);
  const at = addService(sim, grid, center, 'service_police');
  const near = sim.threats.travel(t, 'armed');
  assert.deepEqual(near.from, { gx: at.gx, gy: at.gy });
  assert.ok(near.days >= DISPATCH.NEAR && near.days <= DISPATCH.FAR);
  sim.crisis.prep.training = 1;
  assert.equal(sim.threats.travel(t, 'armed').days, near.days / 2, 'entrenados llegan en la mitad');
  sim.crisis.prep.training = 0;
  for (const { gx, gy } of grid.rootsOf('service_police')) grid.damageTile(gx, gy, 100);
  assert.equal(sim.threats.travel(t, 'armed').from, null, 'una comisaría en ruinas no manda a nadie');
});

test('el equipo actúa a su hora, en mitad del día o al cerrarlo', () => {
  const { sim, grid, center } = town();
  staying(sim);
  addService(sim, grid, center, 'service_police');
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  sim.advance(0.2);
  const { trip } = sim.threats.sendTeam(t.id, 'armed');
  assert.equal(sim.advance(0.3).length, 0);
  assert.ok(sim.threats.find(t.id));
  if (trip.days < 0.75) assert.equal(sim.advance(0.99).length, 1);
  else { sim.advance(0); tickSafely(sim); tickSafely(sim); }
  assert.equal(sim.threats.find(t.id), null);
});

test('si nadie llega a tiempo huye, y vuelve con aviso, evolucionada y más agresiva', () => {
  const { sim, grid, center } = town();
  const t = spawnNearTown(sim, grid, center, 'mutant', 1);
  assert.equal(sim.threats.fleeChance(t), 0, 'los primeros días no huye');
  t.daysFree = THREAT_RULES.FLEE_FROM;
  const soon = sim.threats.fleeChance(t);
  t.daysFree += 4;
  assert.ok(sim.threats.fleeChance(t) > soon && soon > 0);
  t.quarantine = { gx: 1, gy: 1, radius: 2 };
  assert.equal(sim.threats.fleeChance(t), 0, 'la cuarentena la retiene');
  t.quarantine = null;
  const { cost } = sim.threats.sendTeam(t.id, 'chem');
  const funds = sim.economy.stateFunds;
  const calm = sim.threats.dailyDamage({ ...t, daysFree: 0 });
  sim.threats._flee(t, sim.day);
  assert.ok(Math.abs(sim.economy.stateFunds - funds - cost * DISPATCH.REFUND) < 1, 'recupera parte del equipo');
  assert.equal(sim.threats.find(t.id), null);
  const [f] = sim.threats.fled;
  assert.ok(f.back - sim.day >= THREAT_RULES.BACK_MIN && f.back - sim.day <= THREAT_RULES.BACK_MAX);
  const seen = [];
  while (sim.threats.fled.length) { tickSafely(sim); seen.push(...sim.events.map((e) => e.text)); assert.ok(sim.day <= f.back + 1); }
  assert.ok(seen.some((x) => x.includes('Huellas')) && seen.some((x) => x.includes('ha vuelto')));
  const back = sim.threats.active[0];
  assert.deepEqual([back.form, back.size, back.escapes], [2, 2, 1]);
  assert.ok(sim.threats.dailyDamage({ ...back, daysFree: 0, size: 1 }) > calm * 1.2);
  assert.ok(sim.threats.rage({ escapes: 9 }) <= THREAT_RULES.MAX_RAGE);
});

test('evoluciona si lleva mucho suelta y con derrumbes; la alfa rompe la cuarentena', () => {
  const { sim, grid, center } = town();
  staying(sim);
  const t = spawnNearTown(sim, grid, center, 'beast', 1);
  t.daysFree = THREAT_RULES.EVOLVE_DAYS;
  assert.equal(sim.threats._harden(t).length, 0, 'sin derrumbes no');
  t.ruins = THREAT_RULES.EVOLVE_RUINS;
  assert.equal(sim.threats._harden(t).length, 1);
  assert.equal(t.form, 2);
  assert.equal(sim.threats._harden(t).length, 0, 'una vez por salida');
  t.form = 3;
  sim.threats.quarantine(t.id);
  for (let i = 0; i < THREAT_RULES.ALPHA_BREAKS; i++) sim.threats._harden(t);
  assert.equal(t.quarantine, null);
});

test('dos criaturas sueltas se buscan y se cruzan; el híbrido pide dos equipos y deja el doble', () => {
  const { sim, grid, center } = town();
  staying(sim);
  const a = spawnNearTown(sim, grid, center, 'mutant', 1);
  const b = sim.threats._spawn('beast', 'wild', a.x + 14, a.y, 1);
  const seen = [];
  for (let i = 0; i < 14 && sim.threats.active.length > 1; i++) { tickSafely(sim); seen.push(...sim.events.map((e) => e.text)); }
  assert.ok(seen.some((x) => x.includes('se están buscando')) && seen.some((x) => x.includes('se han juntado')), 'avisa antes');
  const [h] = sim.threats.active;
  assert.equal(h.type, 'hybrid');
  assert.deepEqual([...h.teams].sort(), ['armed', 'chem']);
  assert.ok(h.size > Math.max(1, Math.min(a.size, b.size) - 1));
  sim.threats.sendTeam(h.id, 'chem');
  land(sim);
  assert.equal(h.health, 50);
  sim.threats.sendTeam(h.id, 'chem');
  land(sim);
  assert.ok(h.health > 0, 'repetir equipo no basta');
  sim.threats.sendTeam(h.id, 'armed');
  land(sim);
  assert.equal(sim.threats.find(h.id), null);
  assert.ok(sim.remains.list[0].units >= 2 * h.size, 'el doble de restos');
});

test('atacar o cercar a una impide el cruce, y en Fácil no hay cruces ni evolución', () => {
  const { sim, grid, center } = town();
  staying(sim);
  const a = spawnNearTown(sim, grid, center, 'mutant', 1);
  const b = sim.threats._spawn('beast', 'wild', a.x + 1, a.y, 1);
  assert.match(sim.threats._cross()[0].text, /se han juntado/);
  sim.threats.quarantine(a.id);
  assert.equal(sim.threats._cross().length, 0);
  a.quarantine = null;
  sim.difficultyId = 'easy';
  a.together = 5;
  b.together = 5;
  assert.equal(sim.threats._cross().length, 0);
  Object.assign(a, { daysFree: 50, ruins: 50 });
  assert.equal(sim.threats._harden(a).length, 0);
});

test('los restos se estudian, se venden o se exponen, y sin decidir se estropean', () => {
  const { sim } = town();
  const leave = () => sim.remains.leave({ kind: 'beast', name: 'Oso', icon: '🐻', x: 5, y: 5, size: 2, units: 4 });
  const rp = sim.research.points;
  assert.ok(sim.remains.use(leave().id, 'study').ok);
  assert.equal(sim.research.points, rp + 4 * REMAINS.RP);
  const before = sim.economy.stateFunds;
  const sold = sim.remains.use(leave().id, 'sell');
  assert.ok(Math.abs(sim.economy.stateFunds - before - sold.gain) < 0.01 && sold.gain > 0);
  sim.remains.use(leave().id, 'show');
  assert.equal(sim.remains.happiness(), 2);
  for (let i = 0; i < 9; i++) sim.remains.use(leave().id, 'show');
  assert.equal(sim.remains.happiness(), REMAINS.MAX_JOY);
  assert.ok(sim.remains.list.length, 'con el cupo lleno no se malgastan');
  const copy = createCity({ seed: 4 }).sim;
  copy.deserialize(JSON.parse(JSON.stringify(sim.serialize())));
  assert.deepEqual(copy.remains.serialize(), sim.remains.serialize());
  const day = sim.day;
  while (sim.remains.list.length) { sim.remains.update(++sim.day); assert.ok(sim.day <= day + REMAINS.KEEP); }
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
  sim.threats.risks = () => ({ labs: [], wild: 1, sea: 1 });
  runDays(sim, THREAT_RULES.GRACE_DAYS - 2);
  assert.equal(sim.threats.active.length, 0);
});

test('con criaturas activas el dinero se sigue conservando en el libro contable', () => {
  const { sim, grid, center } = town();
  tickSafely(sim); // cierra en el libro lo que se pagó preparando la ciudad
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
  sim.threats.sendTeam(t.id, 'chem');
  sim.threats.fled.push({ type: 'beast', name: 'Oso', icon: '🐻', size: 2, form: 2, escapes: 1, origin: 'wild', back: 90, warned: false });
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const other = createCity({ seed: 4, threats: true }).sim;
  other.deserialize(data);
  const back = other.threats.find(t.id);
  assert.ok(back);
  assert.deepEqual(back.contaminated, t.contaminated);
  assert.deepEqual(back.quarantine, t.quarantine);
  assert.deepEqual(back.missions, t.missions);
  assert.deepEqual(other.threats.fled, sim.threats.fled);
  delete data.threats.fled;
  data.threats.active.forEach((q) => ['form', 'escapes', 'missions'].forEach((k) => delete q[k]));
  other.deserialize(data); // una partida anterior a estas reglas
  assert.deepEqual([other.threats.active[0].form, other.threats.active[0].missions, other.threats.fled], [1, [], []]);
  tickSafely(other);
  assert.ok(CONFIG.POLICIES.biosafety && CONFIG.POLICIES.wildlifePatrol);
});

test('en partida normal aparecen criaturas de vez en cuando, no a diario', () => {
  const counts = [9, 1, 4].map((seed) => {
    const { sim, grid, center } = createCity({ seed, threats: true });
    let spawns = 0;
    const spawn = sim.threats._spawn.bind(sim.threats);
    sim.threats._spawn = (...a) => { spawns++; return spawn(...a); };
    // El jugador automático manda el equipo adecuado en cuanto aparece una
    runDays(sim, 360, (s) => {
      autoPlayer(s, grid, center);
      for (const t of [...s.threats.active]) {
        if (t.health > 0) for (const id of teamsFor(t)) if (!t.teamsTried.includes(id)) s.threats.sendTeam(t.id, id);
        if (t.contaminated.length) s.threats.cleanup(t.id);
      }
    });
    return spawns;
  });
  // en una ciudad pequeña puede pasar un año sin ninguna
  assert.ok(counts.reduce((x, n) => x + n, 0) >= 3 && Math.max(...counts) <= 25, `${counts} apariciones en 360 días`);
});
