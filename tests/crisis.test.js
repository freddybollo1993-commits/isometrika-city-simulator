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
    for (const e of sim.events) if (e.type === 'crisis' && !e.text.startsWith('🏚️')) seen.push([sim.day, e.text]);
  }
  return seen;
}

test('los avisos salen en sus días, la criatura el 120 y la crisis termina sola', () => {
  const { sim } = createCity({ crisis: true });
  const seen = until(sim, 160);
  const emerge = CRISIS.emerge.day;
  const days = [...new Set(seen.filter(([, x]) => !x.startsWith('🧬')).map(([d]) => d))];
  assert.deepEqual(days, [...CRISIS.stages.map((s) => s.day), emerge, emerge + CRISIS.activeDays]);
  assert.equal(sim.crisis.phase, 'balance');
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
  sim.disasters.plan = [{ day: sim.day + 4, type: 'storm', sev: 1 }];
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
  let locked = 0;
  while (sim.crisis.phase !== 'balance') {
    sim.tick(stillCamera);
    locked = Math.max(locked, sim.crisis.lockedRoots().size);
  }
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

test('el asalto se puede ordenar con el Tesoro vacío y se nota cada día', () => {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 118, (s) => autoPlayer(s, grid, center));
  until(sim, CRISIS.emerge.day);
  sim.economy.ledger.balances.state = 300;
  const r = sim.crisis.respond('assault');
  assert.ok(r.ok && r.advance > 0);
  assert.equal(sim.crisis.strength, 100);
  const seen = until(sim, CRISIS.emerge.day + 2);
  assert.ok(seen.some(([, text]) => text.includes('Asalto')), 'hay parte del día');
  assert.ok(sim.crisis.creature.arrived && sim.crisis.strength < 100);
  until(sim, CRISIS.emerge.day + CRISIS.responses.assault.days + 3);
  assert.equal(sim.crisis.phase, 'balance');
  assert.equal(sim.crisis.result.byRegion, false);
});

test('el plan no gasta sus días mientras la criatura viene de camino', () => {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 118, (s) => autoPlayer(s, grid, center));
  until(sim, CRISIS.emerge.day);
  sim.crisis.creature.y += 30; // muy lejos
  sim.crisis.respond('assault');
  until(sim, CRISIS.emerge.day + 3);
  assert.equal(sim.crisis.phase, 'active');
  assert.equal(sim.crisis.strength, 100);
  until(sim, CRISIS.emerge.day + 12);
  assert.equal(sim.crisis.phase, 'balance');
});

test('si la región la echa al mar vuelve con menos aviso, más dura, y cada vez antes; vencida, no vuelve', () => {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 118, (s) => autoPlayer(s, grid, center));
  sim.crisis.size = 1;
  const c = sim.crisis;
  const gaps = [];
  const forms = [];
  for (let i = 0; i < 4; i++) {
    while (c.phase !== 'balance') sim.tick(stillCamera);
    assert.equal(c.result.byRegion, true);
    gaps.push(c.returnDay - sim.day);
    forms.push(c.form);
    if (i === 0) {
      const copy = new CrisisSystem(sim);
      copy.deserialize(JSON.parse(JSON.stringify(c.serialize())));
      assert.deepEqual(copy.next(), c.next());
    }
    const { returnDay } = c;
    while (c.phase !== 'active') sim.tick(stillCamera);
    assert.equal(sim.day, returnDay);
  }
  assert.deepEqual(gaps, [40, 25, 20, 20]);
  assert.deepEqual(forms, [2, 3, 3, 3]);
  assert.equal(c.rage, CRISIS.maxRage);
  assert.equal(c.size, 3);
  assert.ok(c.respond('assault').ok);
  while (c.phase !== 'balance') sim.tick(stillCamera);
  assert.equal(c.returnDay, null);
  assert.equal(c.next(), null);
  assert.equal(sim.remains.list.length, 1);
});

test('desde la alerta final se puede desplegar el equipo, que espera ya en su sitio', () => {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 108, (s) => autoPlayer(s, grid, center));
  assert.equal(sim.crisis.respond('assault').ok, false, 'antes de la alerta no');
  until(sim, 111);
  assert.ok(sim.crisis.respond('assault').ok);
  assert.ok(!sim.crisis.deployed);
  until(sim, CRISIS.emerge.day);
  assert.ok(sim.crisis.deployed && sim.crisis.strength === 100);
  until(sim, CRISIS.emerge.day + 1);
  assert.ok(sim.crisis.creature.arrived && sim.crisis.strength < 100);
});

test('mientras el equipo viene de camino la criatura hace el daño de siempre', () => {
  const { sim, grid, center } = createCity({ crisis: true });
  runDays(sim, 118, (s) => autoPlayer(s, grid, center));
  until(sim, CRISIS.emerge.day);
  const free = sim.crisis.dailyDamage();
  const { trip } = sim.crisis.respond('quarantine');
  assert.ok(trip.days >= 0.5);
  assert.equal(sim.crisis.dailyDamage(), free);
  const [e] = sim.advance(trip.days);
  assert.match(e.text, /ya está en su sitio/);
  assert.ok(sim.crisis.dailyDamage() < free);
  assert.equal(sim.advance(trip.days).length, 0, 'se avisa una vez');
});

test('sin respuesta, cuanto mayor es la criatura más derriba, y ninguna se va de vacío', () => {
  const ruins = [1, 2, 3].map((size) => play(null, [], size).result.ruins);
  assert.ok(ruins[0] >= 2 && ruins[2] > ruins[0], ruins.join());
});

test('la cuarentena cierra edificios mientras dura y el balance sobrevive al guardado', () => {
  const { sim, locked, result } = play('quarantine', [], 2);
  assert.ok(locked > 0);
  assert.equal(sim.crisis.lockedRoots().size, 0);
  const copy = new CrisisSystem(sim);
  copy.deserialize(JSON.parse(JSON.stringify(sim.crisis.serialize())));
  assert.deepEqual(copy.result, result);
});
