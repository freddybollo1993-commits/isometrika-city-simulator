import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays } from './helpers/headless-city.js';
import { CONFIG } from '../js/game/config.js';

// Antes de los frenos, una ciudad gestionada sin más acumulaba ~$290.000 en el Estado y ~$380.000 en la
// Empresa al día 480 (más de 100 días de gasto público guardados): el dinero dejaba de ser un reto.

test('una ciudad grande no atesora dinero sin límite (día 480)', () => {
  for (const seed of [5, 11]) {
    const { sim, grid, center } = createCity({ seed });
    const expenses = [];
    runDays(sim, 480, (s) => {
      autoPlayer(s, grid, center);
      if (s.day > 450) expenses.push(s.economy.stateBreakdown.expenses.total);
    });
    const eco = sim.economy;
    const avgExpense = expenses.reduce((a, b) => a + b, 0) / expenses.length;
    assert.ok(eco.stateFunds <= Math.max(CONFIG.ECONOMY.BRAKES.STATE_MIN_RESERVE * 1.5, avgExpense * 70),
      `semilla ${seed}: el Estado guarda ${Math.round(eco.stateFunds)} (${Math.round(eco.stateFunds / avgExpense)} días de gasto)`);
    assert.ok(eco.corporateFunds <= Math.max(eco.corporateReserve * 2, CONFIG.ECONOMY.BRAKES.CORPORATE_MIN_RESERVE * 2),
      `semilla ${seed}: la Empresa guarda ${Math.round(eco.corporateFunds)} con una reserva de ${eco.corporateReserve}`);
  }
});

test('los dividendos y el fondo regional solo salen del exceso sobre la reserva', () => {
  const { sim } = createCity({ seed: 3 });
  runDays(sim, 5);
  const eco = sim.economy;
  eco.corporateFunds = eco.corporateReserve + 10000;
  eco.ledger.balances.corporate = eco.corporateFunds;
  runDays(sim, 1);
  const div = eco.corporateBreakdown.dividends;
  // (el beneficio del propio día también cuenta como exceso, de ahí el margen)
  assert.ok(div > 0 && div <= 10000 * CONFIG.ECONOMY.BRAKES.DIVIDEND_SHARE * 1.5, `dividendos ${div}`);
  // Repartir no cuenta como pérdida del día
  assert.ok(eco.corporateBreakdown.netProfit > -div);

  // Sin exceso no se reparte nada
  const fresh = createCity({ seed: 3 }).sim;
  runDays(fresh, 5);
  assert.equal(fresh.economy.corporateBreakdown.dividends, 0);
  assert.equal(fresh.economy.stateBreakdown.regionalLevy, 0);
});

test('el mercado regional se satura: vender el doble no da el doble', () => {
  const { sim } = createCity({ seed: 3 });
  const B = CONFIG.ECONOMY.BRAKES;
  // Misma función que aplica la economía
  const sat = (v) => (v <= B.MARKET_FREE ? v : B.MARKET_FREE + B.MARKET_SATURATION * Math.log1p((v - B.MARKET_FREE) / B.MARKET_SATURATION));
  assert.equal(sat(500), 500, 'una ciudad pequeña vende a precio entero');
  assert.ok(sat(6000) < 2 * sat(3000) * 0.85);
  assert.ok(sim); // la ciudad se crea con los frenos activos sin errores
});

test('en Difícil la ciudad no se atasca en la fundación (el paro permite abrir negocios)', () => {
  for (const seed of [1, 7, 11]) {
    const { sim, grid, center } = createCity({ seed });
    sim.setStartingDifficulty('hard');
    runDays(sim, 240, (s) => autoPlayer(s, grid, center));
    assert.ok(sim.population > 40, `semilla ${seed}: Difícil se quedó en ${sim.population} habitantes`);
  }
});

test('la excepción por paro solo abre negocios privados con empleo, no servicios ni viviendas', () => {
  const { sim, grid } = createCity({ seed: 3 });
  sim.unemploymentRate = 40;
  const pop = 5;
  const store = grid.checkPopulationThreshold('industrial_mass', pop);
  assert.equal(store.allowed, true);
  assert.equal(store.jobRelief, true);
  assert.equal(grid.checkPopulationThreshold('service_hospital', pop).allowed, false);
  assert.equal(grid.checkPopulationThreshold('residential_high', pop).allowed, false);
  sim.unemploymentRate = 5;
  assert.equal(grid.checkPopulationThreshold('industrial_mass', pop).allowed, false);
});
