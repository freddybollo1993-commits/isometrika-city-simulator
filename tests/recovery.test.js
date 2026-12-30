import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, runDays } from './helpers/headless-city.js';
import { RECOVERY } from '../js/game/recovery.js';
import { money, moneyShort } from '../js/game/format.js';

const total = (sim) => sim.economy.stateFunds + sim.economy.corporateFunds + sim.citizens.getTotalSavings();

/** Ciudad con el Estado hundido el tiempo suficiente para que la región ofrezca el rescate. */
function broke({ state = -9000 } = {}) {
  const city = createCity({ seed: 5 });
  runDays(city.sim, 3);
  city.sim.economy.ledger.balances.state = state;
  runDays(city.sim, RECOVERY.AFTER_DAYS);
  return city;
}

test('la intervención de la región deja al Estado con una deuda pequeña y asume el resto', () => {
  const { sim } = createCity({ seed: 5 });
  sim.economy.ledger.balances.state = 500;
  assert.equal(sim.economy.chargeRegion(18000, 'x'), 2500);
  assert.equal(sim.economy.stateFunds, -2000);
  assert.equal(sim.economy.chargeRegion(18000, 'x'), 0, 'ya en el límite no cobra más');
  sim.economy.ledger.balances.state = 30000;
  assert.equal(sim.economy.chargeRegion(18000, 'x'), 18000, 'quien puede pagarlo lo paga entero');
});

test('una ciudad en quiebra recibe la oferta a los pocos días, una sola vez', () => {
  const { sim } = createCity({ seed: 5 });
  runDays(sim, 3);
  assert.equal(sim.recovery.available, false);
  assert.equal(sim.recovery.accept().ok, false);
  const { sim: poor } = broke();
  assert.equal(poor.recovery.available, true);
  assert.equal(poor.recovery.attention, 'broke');
  assert.equal(poor.getCityDiagnostics().action, 'recovery');
  poor.recovery.attention = null;
  runDays(poor, 3);
  assert.equal(poor.recovery.attention, null, 'no insiste cada día');
});

test('el rescate salda la deuda, da plazos nuevos y se devuelve con parte de los ingresos', () => {
  const { sim } = broke();
  sim.economy.ledger.balances.corporate = -500;
  const price = sim.region.priceIndex;
  sim.demands.state.security = { since: -40 };
  assert.equal(sim.recovery.accept().ok, true);
  assert.equal(Math.round(sim.economy.stateFunds), Math.round(RECOVERY.STATE_LEAVES * price));
  assert.equal(Math.round(sim.economy.corporateFunds), Math.round(RECOVERY.CORP_LEAVES * price));
  assert.equal(sim.demands.overdueCount, 0);
  assert.equal(sim.recovery.available, false);

  // El día siguiente devuelve una parte y el dinero sigue cuadrando con el Exterior
  const before = total(sim);
  sim.tick({ triggerShake() {} });
  const day = sim.economy.ledger.lastDay;
  const paid = day.entries.find((e) => e.concept === 'Devolución del rescate regional');
  assert.ok(paid && Math.abs(paid.amount - sim.lastIncome * RECOVERY.SHARE) < 0.02);
  const injected = day.entries.filter((e) => e.concept === 'Rescate regional').reduce((s, e) => s + e.amount, 0);
  assert.ok(Math.abs(total(sim) - before - (day.externalIn - injected) + day.externalOut) < 0.05);

  // Y no hay otro hasta pasado el plazo
  sim.economy.ledger.balances.state = -9000;
  runDays(sim, RECOVERY.AFTER_DAYS + 2);
  assert.equal(sim.recovery.available, false);
});

test('una ciudad que pierde a todos sus vecinos avisa, y la recién fundada no', () => {
  const { sim } = createCity({ seed: 5 });
  assert.equal(sim.recovery.abandoned, false);
  assert.equal(sim.getCityDiagnostics().label, 'Ciudad fundada');
  runDays(sim, 3);
  for (let i = 0; i < RECOVERY.EMPTY_DAYS; i++) {
    sim.population = 0;
    sim.recovery.update(sim.day + i);
  }
  assert.equal(sim.recovery.attention, 'empty');
  assert.equal(sim.getCityDiagnostics().label, 'Ciudad vacía');
});

test('el estado del rescate se guarda, y las partidas anteriores cargan sin él', () => {
  const { sim } = broke();
  sim.recovery.accept();
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const { sim: other } = createCity({ seed: 5 });
  other.deserialize(data);
  assert.deepEqual(other.recovery.serialize(), sim.recovery.serialize());
  delete data.recovery;
  other.deserialize(data);
  assert.equal(other.recovery.available, false);
});

test('el dinero negativo lleva el signo delante y la barra superior lo abrevia', () => {
  assert.equal(money(-12), '−$12');
  assert.equal(money(0), '$0');
  assert.equal(moneyShort(-250400), '−$250k');
  assert.equal(moneyShort(1234567), '$1.23M');
  assert.equal(moneyShort(4500), money(4500));
});

test('el consejero avisa del mantenimiento antes que del apagón que provoca', () => {
  const { sim, grid } = createCity({ seed: 5 });
  runDays(sim, 3);
  assert.equal(sim.maintenance.summary().failing, 0);
  let b = null;
  for (const row of grid.tiles) for (const t of row) if (!b && t.building && t.building.isRoot && t.building.id !== 'road') b = t.building;
  sim.happiness = 80;
  b.lastServiceDay = sim.day - 60;
  assert.equal(sim.getCityDiagnostics().label, 'Mantenimiento vencido');
  b.closed = { day: sim.day, kind: 'temporary', reason: 'x' };
  sim.hasPowerOutage = true;
  assert.equal(sim.getCityDiagnostics().label, 'Falta mantenimiento');
  assert.equal(sim.getCityDiagnostics().action, 'maintenance');
});

test('un edificio clausurado con poco desgaste se puede reabrir pagando', () => {
  const { sim, grid } = createCity({ seed: 5 });
  runDays(sim, 3);
  let at = null;
  for (let gy = 0; gy < grid.size; gy++) for (let gx = 0; gx < grid.size; gx++) {
    const b = grid.tiles[gy][gx].building;
    if (!at && b && b.isRoot && b.id === 'residential_low') at = { gx, gy, b };
  }
  at.b.wear = 11;
  assert.equal(sim.maintenance.corrective(at.gx, at.gy).ok, false, 'abierto y sano no hay nada que reparar');
  at.b.closed = { day: sim.day, kind: 'temporary', reason: 'Preventivo vencido' };
  const before = sim.economy.corporateFunds;
  const res = sim.maintenance.corrective(at.gx, at.gy);
  assert.equal(res.ok, true);
  assert.equal(res.reopened, true);
  assert.ok(before - sim.economy.corporateFunds > 0);
  assert.equal(at.b.closed, null);
  at.b.closed = { day: sim.day, kind: 'permanent', reason: 'x' };
  assert.equal(sim.maintenance.corrective(at.gx, at.gy).ok, false);
});
