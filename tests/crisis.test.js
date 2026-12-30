import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, runDays, autoPlayer } from './helpers/headless-city.js';
import { CrisisSystem } from '../js/game/crisis.js';
import { CRISIS } from '../js/game/crisis-config.js';

const stillCamera = new Proxy({}, { get: () => () => {} });

/** Avanza hasta un día y devuelve los avisos de la crisis con el día en que salieron. */
function until(sim, day) {
  const seen = [];
  while (sim.day < day) {
    sim.tick(stillCamera);
    for (const e of sim.events) if (e.type === 'crisis') seen.push([sim.day, e.text]);
  }
  return seen;
}

test('los avisos salen en sus días, la criatura el 120 y la crisis termina sola', () => {
  const { sim } = createCity({ crisis: true });
  const seen = until(sim, 160);
  const emerge = CRISIS.emerge.day;
  assert.deepEqual([...new Set(seen.map(([d]) => d))], [...CRISIS.stages.map((s) => s.day), emerge, emerge + CRISIS.activeDays]);
  assert.equal(sim.crisis.phase, 'balance');
  assert.equal(sim.crisis.next(), null);
});

test('tamaño y punto de salida se sortean una vez, en la playa, y sobreviven al guardado', () => {
  const { sim, grid } = createCity({ crisis: true });
  until(sim, 29);
  assert.equal(sim.crisis.point, null);
  until(sim, 30);
  const { size, point } = sim.crisis;
  assert.ok(size >= 1 && size <= 3);
  assert.ok(grid.isUnlocked(point.gx, point.gy));
  assert.equal(grid.coastDistance(point.gx, point.gy), 1);

  until(sim, 75);
  const copy = new CrisisSystem(sim);
  copy.deserialize(JSON.parse(JSON.stringify(sim.serialize())).crisis);
  assert.deepEqual(copy.serialize(), sim.crisis.serialize());
  assert.deepEqual([copy.size, copy.point, copy.next().id], [size, point, 'tremors']);
});

test('una ciudad avanzada sin crisis guardada recibe el calendario completo desde hoy', () => {
  const { sim } = createCity({ crisis: true });
  sim.day = 300;
  sim.crisis.deserialize(undefined);
  const [first] = until(sim, 301);
  assert.equal(first[0], 301);
  assert.equal(sim.crisis.next().day - 301, CRISIS.stages[1].day - CRISIS.stages[0].day);
  assert.equal(sim.crisis.dayOf(CRISIS.emerge.day) - 301, CRISIS.emerge.day - CRISIS.stages[0].day);
});

test('cargar una partida sin crisis borra la que había en memoria', () => {
  const { sim } = createCity({ crisis: true });
  until(sim, 60);
  const data = sim.serialize();
  delete data.crisis;
  sim.deserialize(data);
  assert.equal(sim.crisis.phase, 'calm');
  assert.equal(sim.crisis.point, null);
});

test('durante la crisis no aparecen otras amenazas ni empiezan catástrofes', () => {
  const { sim } = createCity({ crisis: true, threats: true, disasters: true });
  until(sim, CRISIS.emerge.day);
  assert.ok(sim.crisis.isActive);
  sim.threats.active = [];
  sim.threats._trySpawn = () => assert.fail('no debe aparecer otra amenaza');
  sim.disasters.warning = null;
  sim.disasters.activeDisaster = null;
  sim.disasters.pressure = 99.9;
  runDays(sim, CRISIS.activeDays - 1);
  assert.equal(sim.disasters.warning, null);
  assert.equal(sim.disasters.activeDisaster, null);
});

test('los preparativos se pagan del Tesoro, tienen tope y solo valen antes de la salida', () => {
  const { sim } = createCity({ crisis: true });
  assert.equal(sim.crisis.prepare('wall').ok, false, 'en calma no hay nada que preparar');
  until(sim, 30);
  sim.economy.ledger.balances.state = 20000;
  for (let i = 0; i < 3; i++) assert.ok(sim.crisis.prepare('wall').ok);
  assert.equal(sim.crisis.prepare('wall').ok, false);
  assert.ok(sim.economy.stateFunds < 20000 - 4000);
  assert.ok(!sim.crisis.knowsPoint);
  assert.ok(sim.crisis.prepare('station').ok);
  assert.ok(sim.crisis.knowsPoint && sim.crisis.knowsSize);
  until(sim, CRISIS.emerge.day);
  assert.equal(sim.crisis.prepare('training').ok, false);
});

/** Juega la crisis entera con un plan y devuelve el balance. */
function play(response, preps = [], size = 3) {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 118, (s) => autoPlayer(s, grid, center));
  sim.crisis.size = size;
  sim.economy.ledger.balances.state = 20000;
  for (const id of preps) assert.ok(sim.crisis.prepare(id).ok, id);
  until(sim, CRISIS.emerge.day);
  if (response) assert.ok(sim.crisis.respond(response).ok);
  const locked = sim.crisis.lockedRoots().size;
  while (sim.crisis.phase !== 'balance') sim.tick(stillCamera);
  return { sim, locked, result: sim.crisis.result };
}

test('sin respuesta hay derrumbes, interviene la región y no hay premio', () => {
  const { result } = play(null);
  assert.equal(result.byRegion, true);
  assert.equal(result.rating, 'overwhelmed');
  assert.ok(result.ruins > 0, 'debe derrumbar algo');
  assert.equal(result.grant, 0);
});

test('cada respuesta hace menos destrozo que no hacer nada, y prepararse ayuda', () => {
  const nothing = play(null).result;
  for (const id of Object.keys(CRISIS.responses)) {
    const bare = play(id).result;
    const ready = play(id, ['wall', 'wall', 'wall', 'training']).result;
    assert.equal(bare.byRegion, false);
    assert.ok(bare.ruins + bare.damaged < nothing.ruins + nothing.damaged, id);
    assert.ok(ready.ruins + ready.damaged <= bare.ruins + bare.damaged, `${id} preparado`);
    assert.ok(ready.shielded > 0);
  }
});

test('la cuarentena cierra edificios mientras dura y el balance sobrevive al guardado', () => {
  const { sim, locked, result } = play('quarantine', [], 2);
  assert.ok(locked > 0);
  assert.equal(sim.crisis.lockedRoots().size, 0);
  const copy = new CrisisSystem(sim);
  copy.deserialize(JSON.parse(JSON.stringify(sim.crisis.serialize())));
  assert.deepEqual(copy.result, result);
});
