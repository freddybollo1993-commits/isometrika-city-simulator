import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays, stillCamera, buildNearCenter } from './helpers/headless-city.js';
import { ALIENS } from '../js/game/aliens.js';

/** Ciudad de 40 días con dinero de sobra; las visitas, cuando la prueba quiera. */
function town(seed = 4) {
  const c = createCity({ seed, aliens: true });
  c.sim.aliens.enabled = false;
  runDays(c.sim, 40, (s) => autoPlayer(s, c.grid, c.center));
  c.sim.economy.ledger.balances.state = 50000;
  c.sim.aliens.enabled = true;
  return { ...c, aliens: c.sim.aliens };
}
/** Pone una visita en marcha para la noche de hoy. */
function visit(c, ship = 'saucer') {
  c.aliens.next = c.sim.day;
  c.aliens._arrive(c.sim.day, 0);
  c.aliens.visit.ship = ship;
  c.aliens.clock = c.sim.now;
  return c.aliens.visit;
}
/** Avanza hasta una hora del día `n` contando desde el de la visita y devuelve los avisos. */
function until(c, day, clock) {
  const events = [];
  while (c.sim.day < day) { events.push(...c.sim.advance(0.999)); c.sim.tick(stillCamera); events.push(...c.sim.events); }
  events.push(...c.sim.advance(clock));
  return events;
}
const lucky = (c, hit) => { c.aliens.odds = () => ({ total: hit ? 100 : -1, parts: [] }); };

test('la primera visita llega desde el día 45 y las siguientes cada 25 a 40 días', () => {
  const c = town();
  c.sim.tick(stillCamera);
  const { aliens, sim } = c;
  assert.ok(aliens.next >= 45 && aliens.next < 53, `primera: ${aliens.next}`);
  for (let i = 0; i < 200; i++) {
    aliens._schedule(100);
    assert.ok(aliens.next >= 125 && aliens.next <= 140);
  }
  sim.difficultyId = 'easy';
  for (let i = 0; i < 100; i++) { aliens._schedule(100); assert.ok(aliens.next >= 136, 'en Fácil, menos'); }
  sim.difficultyId = 'hard';
  for (let i = 0; i < 100; i++) { aliens._schedule(100); assert.ok(aliens.next <= 129, 'en Difícil, más'); }
});

test('una visita son dos noches: explora y, a la siguiente, se lleva de 1 a 4 vecinos que no trabajan', () => {
  const c = town();
  const { sim, aliens } = c;
  const v = visit(c);
  const d = sim.day;
  assert.equal(aliens.shipAt(d + 0.3), null, 'de día no hay nave');
  let events = until(c, d, 0.7);
  assert.ok(events.some((e) => e.alert && /Luces/.test(e.text)));
  assert.ok(aliens.shipAt());
  assert.equal(aliens.gone.length, 0);
  events = until(c, d + 1, 0.999);
  const want = aliens.crew();
  assert.ok(want >= 1 && want <= 4);
  assert.equal(aliens.gone.length, want);
  assert.equal(aliens.visit, null, 'se ha ido');
  assert.ok(aliens.next >= d + 2 + 25);
  const away = aliens.gone.map((g) => sim.citizens.citizens.get(g.id));
  sim.tick(stillCamera);
  assert.ok(away.every((p) => p.away && !p.currentJob));
  assert.ok(sim.happinessBreakdown.factors.some((f) => f.label === 'Vecinos abducidos' && f.value === -Math.min(8, want * 2)));
  assert.equal(aliens.tourism, 1.1);
  assert.equal(v.taken.length, want);
  until(c, d + 2 + 8, 0);
  assert.equal(aliens.gone.length, 0, 'a los ocho días ya han vuelto todos');
  assert.ok(away.every((p) => !p.away));
  until(c, d + 2 + 10, 0);
  assert.equal(aliens.tourism, 1, 'la marca deja de atraer');
});

test('con toque de queda se llevan a la mitad y las tiendas venden menos esa noche', () => {
  const c = town();
  const { sim, aliens } = c;
  aliens.crew = () => 4;
  visit(c);
  const d = sim.day;
  assert.ok(aliens.curfew(true).ok);
  until(c, d + 1, 0.7);
  assert.ok(aliens.curfewNow);
  assert.equal(aliens.curfew(false).ok, false, 'con la nave encima ya no se cambia');
  until(c, d + 1, 0.999);
  assert.equal(aliens.gone.length, 2);
  sim.tick(stillCamera);
  assert.equal(aliens.shops, ALIENS.CURFEW_SHOPS);
  sim.tick(stillCamera);
  assert.equal(aliens.shops, 1);
  assert.equal(aliens.ignored, 0);
});

test('la puntería sale de un 30 % y nunca pasa del 85 %', () => {
  const c = town();
  const { sim, aliens, grid } = c;
  visit(c);
  for (const row of grid.tiles) for (const t of row) if (t.building && /police|seismic/.test(t.building.id)) t.building.closed = t.building.construction = true;
  assert.equal(aliens.odds().total, 30);
  sim.crisis.prep.training = 1;
  assert.equal(aliens.odds().total, 45);
  aliens.studied = 1;
  assert.equal(aliens.odds().total, 55);
  for (const row of grid.tiles) for (const t of row) if (t.building) { delete t.building.closed; delete t.building.construction; }
  for (const id of ['service_police', 'service_seismic_radar']) if (!grid.rootsOf(id).length) { assert.ok(buildNearCenter(sim, grid, c.center, id)); const r = grid.rootsOf(id)[0]; delete grid.getTile(r.gx, r.gy).building.construction; }
  assert.equal(aliens.odds().total, 85);
});

test('derribarla cuesta 1.900 $, devuelve a los vecinos en el acto y deja 80 de ciencia o 1.600 $', () => {
  const c = town();
  const { sim, aliens } = c;
  visit(c);
  const d = sim.day;
  sim.region.priceIndex = 1;
  lucky(c, true);
  until(c, d + 1, 0.05);
  sim.region.priceIndex = 1;
  const before = sim.stateFunds;
  const r = aliens.intercept(false);
  assert.ok(r.ok, r.reason);
  assert.equal(before - sim.stateFunds, 1900);
  assert.equal(aliens.intercept(false).ok, false, 'un equipo cada vez');
  aliens.visit.team.eta = d + 1.95; // dispara cuando ya se han llevado a alguien
  until(c, d + 1, 0.94);
  assert.ok(aliens.gone.length > 0);
  const events = until(c, d + 2, 0.2);
  assert.ok(events.some((e) => /derribada/.test(e.text)), events.map((e) => e.text).join(' | '));
  assert.equal(aliens.gone.length, 0);
  assert.equal(aliens.visit, null);
  const rest = sim.remains.list.at(-1);
  sim.region.priceIndex = 1;
  const o = sim.remains.offers(rest);
  assert.deepEqual([o.study, o.sell, o.show], [80, 1600, 5]);
  sim.remains.use(rest.id, 'study');
  assert.equal(aliens.studied, 1);
});

test('si se espera a campo abierto, la nave no cae sobre ningún edificio', () => {
  for (const seed of [4, 9, 21]) {
    const c = town(seed);
    const { sim, aliens } = c;
    visit(c);
    lucky(c, true);
    const d = sim.day;
    until(c, d + 1, 0.3);
    assert.ok(aliens.intercept(true).ok);
    aliens.visit.team.eta = sim.now;
    const events = until(c, d + 2, 0.2);
    assert.ok(events.some((e) => /sin dañar ningún edificio/.test(e.text)), `${seed}: ${events.map((e) => e.text).join(' | ')}`);
  }
});

test('si cae sobre las casas, las daña', () => {
  const c = town();
  const { sim, aliens, grid } = c;
  visit(c);
  lucky(c, true);
  const d = sim.day;
  until(c, d + 1, 0.3);
  aliens.intercept(false);
  aliens.visit.team.eta = sim.now;
  until(c, d + 1, 0.57);
  aliens.visit.stops[0] = { ...aliens.visit.stops[0], ...(() => { const h = [...sim.citizens.residentialBuildings.values()][0]; return { x: h.x + 0.5, y: h.y + 0.5 }; })() };
  const sum = () => grid.tiles.flat().reduce((s, t) => s + (t.building && t.building.isRoot && t.building.id !== 'road' ? t.damage || 0 : 0), 0);
  const before = sum();
  const events = until(c, d + 1, 0.9);
  assert.ok(events.some((e) => /ha dañado/i.test(e.text)), events.map((e) => e.text).join(' | '));
  assert.ok(sum() > before);
});

test('un disparo fallado se pierde, se puede repetir y la siguiente visita se lleva uno más', () => {
  const c = town();
  const { sim, aliens } = c;
  visit(c);
  lucky(c, false);
  const d = sim.day;
  const calm = aliens.crew();
  until(c, d + 1, 0.3);
  aliens.intercept(false);
  aliens.visit.team.eta = sim.now;
  const events = until(c, d + 1, 0.7);
  assert.ok(events.some((e) => /fallado/.test(e.text)));
  assert.ok(aliens.intercept(false).ok, 'otro intento la misma noche');
  until(c, d + 2, 0.1);
  assert.equal(aliens.visit, null);
  assert.ok(aliens.angry);
  assert.equal(aliens.crew(), calm + 1);
  assert.equal(aliens.ignored, 0);
});

test('tras tres visitas sin respuesta vienen más a menudo, se llevan hasta 6 y algunos no vuelven', () => {
  const c = town();
  const { sim, aliens } = c;
  for (let i = 0; i < 3; i++) { visit(c); until(c, sim.day + 2, 0); }
  assert.ok(aliens.bold);
  for (let i = 0; i < 100; i++) { aliens._schedule(200); assert.ok(aliens.next >= 215 && aliens.next <= 220); }
  sim.population = 900;
  assert.equal(aliens.crew(), 6);
  const id = [...sim.citizens.citizens.keys()][0];
  const pop = sim.population = sim.citizens.citizens.size;
  aliens.gone = [{ id, x: 1, y: 1, back: sim.day, lost: true }];
  const events = aliens._returns(sim.day);
  assert.ok(events.some((e) => /no ha vuelto/.test(e.text)));
  assert.equal(sim.population, pop - 1);
  assert.ok(!sim.citizens.citizens.has(id));
  assert.ok(aliens.moods().some((m) => m.value === -ALIENS.LOST_MOOD));
});

test('el chatarrero no viene en las dos primeras visitas y roba coches', () => {
  const c = town();
  const { sim, aliens } = c;
  for (let i = 0; i < 60; i++) { aliens.visits = i % 2; aliens._arrive(50, 0); assert.equal(aliens.visit.ship, 'saucer'); }
  aliens.visit = null;
  const v = visit(c, 'scrap');
  sim.economy.ledger.balances.corporate = 9000;
  until(c, sim.day + 1, 0.97);
  assert.ok(v.cars >= 1);
});

test('el radar avisa tres días antes; sin él, la nave sorprende', () => {
  const c = town();
  const { sim, aliens, grid } = c;
  for (const r of grid.rootsOf('service_seismic_radar')) grid.getTile(r.gx, r.gy).building.construction = true;
  aliens.next = sim.day + 4;
  until(c, sim.day + 2, 0);
  assert.equal(aliens.visit, null);
  const c2 = town();
  Object.defineProperty(c2.aliens, 'radar', { get: () => true });
  c2.aliens.next = c2.sim.day + 4;
  const events = until(c2, c2.sim.day + 1, 0);
  assert.ok(c2.aliens.visit);
  assert.ok(events.some((e) => e.alert && /radar/.test(e.text) && /3 días/.test(e.text)));
});

test('no coincide con la gran criatura del mar', () => {
  const c = town();
  const { sim, aliens } = c;
  sim.disasters.reserved = (d) => d < 60;
  aliens.next = sim.day + 1;
  until(c, 61, 0);
  assert.ok(aliens.visit && aliens.visit.day >= 60);
});

test('los abducidos siguen fuera al guardar y cargar, también a media visita', () => {
  const c = town();
  const { sim, aliens } = c;
  visit(c);
  until(c, sim.day + 1, 0.93);
  assert.ok(aliens.gone.length);
  const data = JSON.parse(JSON.stringify(sim.serialize()));
  const c2 = createCity({ seed: 1, aliens: true });
  c2.sim.deserialize(data);
  assert.deepEqual(c2.sim.aliens.gone, aliens.gone);
  assert.ok(aliens.gone.every((g) => c2.sim.citizens.citizens.get(g.id).away));
  assert.ok(c2.sim.aliens.visit);
});

test('una partida sin visitas guardadas las empieza sin sobresaltos', () => {
  const c = town();
  const data = c.sim.serialize();
  delete data.aliens;
  data.day = 130;
  c.sim.deserialize(data);
  c.sim.tick(stillCamera);
  assert.ok(c.aliens.next >= 137);
  assert.equal(c.aliens.visit, null);
});
