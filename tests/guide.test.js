import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, buildNearCenter, runDays } from './helpers/headless-city.js';
import { Guide, GUIDE_STEPS } from '../js/game/guide.js';

globalThis.document = globalThis.document || { querySelector: () => null, querySelectorAll: () => [] };

function setup() {
  const { sim, grid, center } = createCity({ seed: 4 });
  const toasts = [];
  const game = {
    simulation: sim, grid, camera: { x: 0, y: 0, zoom: 1 }, ghostState: { active: false },
    ui: { isTitleOpen: () => false, catalog: { isOpen: false }, cityHub: { isOpen: false }, missionsHub: { isOpen: false }, showToast: (t) => toasts.push(t) },
  };
  return { game, sim, grid, center, toasts, guide: new Guide(game) };
}

test('la guía avanza sola al hacer cada paso y termina', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const { game, sim, grid, center, toasts, guide } = setup();
  guide.start();
  guide.check();
  assert.equal(guide.index, 0, 'espera a que el jugador mueva el mapa');
  assert.match(guide.diagnostic().label, /1\/7/);
  game.camera.x = 120;
  guide.check();
  assert.equal(guide.index, 1);
  assert.equal(guide.step().target, '#btn-toggle-carousel');
  game.ghostState.active = true;
  assert.equal(guide.step().target, '#btn-ghost-confirm');
  const shop = grid.rootsOf('commercial_store')[0];
  Object.assign(game.ghostState, { buildingId: 'residential_low', gx: shop.gx, gy: shop.gy });
  assert.match(guide.step().text, /no cabe/);
  game.ghostState.active = false;
  assert.ok(buildNearCenter(sim, grid, center, 'residential_low'));
  guide.check();
  assert.equal(GUIDE_STEPS[guide.index].id, 'jobs');
  assert.equal(guide.step().target, '[data-speed="2"]', 'aún no hay nadie: toca esperar');
  runDays(sim, 3);
  assert.match(guide.step().text, /Fábrica/);
  game.ui.catalog = { isOpen: true, tab: 'housing' };
  assert.equal(guide.step().target, '.bc-tab[data-id="industry"]');
  game.ui.catalog.tab = 'industry';
  assert.equal(guide.step().target, '.bc-card[data-id="industrial_mass"]');
  assert.ok(buildNearCenter(sim, grid, center, 'commercial_stall'));
  guide.check();
  assert.equal(GUIDE_STEPS[guide.index].id, 'jobs', 'un puesto no basta');
  assert.ok(buildNearCenter(sim, grid, center, 'industrial_mass'));
  sim.speed = 1;
  guide.check();
  assert.equal(GUIDE_STEPS[guide.index].id, 'time');
  sim.speed = 2;
  guide.check();
  game.ui.cityHub.isOpen = true;
  guide.check();
  game.ui.missionsHub.isOpen = true;
  guide.check();
  assert.equal(GUIDE_STEPS[guide.index].id, 'money');
  t.mock.timers.tick(13000);
  guide.check();
  assert.equal(guide.active, false);
  assert.equal(toasts.length, 1);
});

test('solo aparece la primera vez, y saltarla también cuenta', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { guide } = setup();
  guide.stop();
  guide.startIfNew();
  assert.equal(guide.active, false);
});
