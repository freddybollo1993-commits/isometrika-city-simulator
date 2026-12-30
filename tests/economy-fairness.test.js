import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, growCity, runDays } from './helpers/headless-city.js';
import { CONFIG } from '../js/game/config.js';

const T = CONFIG.ECONOMY.TRANSFERS;

test('traspasos: con tope, comisión y espera; las dos cajas ya no son una sola', () => {
  const { sim } = createCity();
  const eco = sim.economy;
  runDays(sim, 3);
  const [state, corp] = [eco.stateFunds, eco.corporateFunds];
  const q = eco.transferQuote('donation');
  assert.ok(q.amount >= T.MIN && q.amount <= Math.max(T.MIN, corp * T.SHARE + 50));
  assert.equal(eco.transferFunds('donation').success, true);
  assert.equal(Math.round(eco.stateFunds - state), q.gets, 'llega lo anunciado');
  assert.equal(Math.round(corp - eco.corporateFunds), q.amount, 'sale con la comisión');
  assert.equal(eco.transferFunds('donation').success, false, 'no se puede repetir el mismo día');
  assert.equal(eco.transferFunds('bailout').success, false, 'ni devolverlo');
  runDays(sim, T.COOLDOWN);
  assert.equal(eco.transferQuote('donation').wait, 0);
});

test('traspasos: sin fondos no se mueve nada', () => {
  const { sim } = createCity();
  const eco = sim.economy;
  eco.ledger.transfer('corporate', 'external', eco.corporateFunds - 100, 'prueba');
  const state = eco.stateFunds;
  assert.equal(eco.transferFunds('donation').success, false);
  assert.equal(eco.stateFunds, state);
  assert.equal(Math.round(eco.corporateFunds), 100);
});

test('ampliar el mapa a medias: cada caja pone la mitad', () => {
  const { sim, grid } = createCity();
  const eco = sim.economy;
  eco.ledger.transfer('external', 'state', 50000, 'prueba');
  eco.ledger.transfer('external', 'corporate', 50000, 'prueba');
  const cost = sim.expansionCost();
  const [state, corp, size] = [eco.stateFunds, eco.corporateFunds, grid.unlockedSize];
  assert.equal(sim.buyExpansion(true).ok, true);
  assert.equal(Math.round(state - eco.stateFunds + corp - eco.corporateFunds), cost);
  assert.ok(Math.abs((state - eco.stateFunds) - (corp - eco.corporateFunds)) <= 1);
  assert.ok(grid.unlockedSize > size);
});

test('patrocinar la ciencia: da puntos, cada vez cuesta más y se guarda', () => {
  const { sim } = createCity();
  sim.economy.ledger.transfer('external', 'corporate', 50000, 'prueba');
  const [cost, points] = [sim.sponsorCost(), sim.research.points];
  assert.equal(sim.sponsorScience().ok, true);
  assert.equal(sim.research.points, points + CONFIG.ECONOMY.SPONSOR.POINTS);
  const next = sim.sponsorCost();
  assert.ok(next > cost);
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const other = createCity();
  other.sim.deserialize(data);
  assert.equal(other.sim.sponsored, 1);
});

test('una partida cargada enseña los mismos datos que al guardarla, sin esperar un día', () => {
  const { sim, grid, center } = createCity();
  runDays(sim, 40, (s) => growCity(s, grid, center, s.day));
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const other = createCity().sim;
  other.deserialize(data);
  assert.ok(sim.happinessBreakdown.factors.length > 0);
  for (const k of ['happinessBreakdown', 'securityBreakdown', 'netCashflow', 'unemploymentRate']) assert.deepEqual(other[k], sim[k], k);
});
