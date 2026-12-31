// Quién paga lo que rompe el tiempo, cuánto tarda en arreglarse y qué huellas deja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays, stillCamera, seedRandom } from './helpers/headless-city.js';
import { CONFIG } from '../js/game/config.js';
import { REPAIR } from '../js/game/repairs.js';
import { rootsIn } from '../js/game/phenomena.js';
import { Traffic } from '../js/engine/traffic.js';
import { weatherArt } from '../js/engine/weather-view.js';

/** Un pueblo de 40 días, con dinero y sin más fenómenos que los de la prueba. */
function town({ seed = 4, state = 20000, corporate = 20000 } = {}) {
  const c = createCity({ seed, disasters: true });
  const quiet = () => { c.sim.disasters.plan = []; c.sim.disasters.planYear = Math.floor(c.sim.day / 120) + 1; };
  for (let i = 0; i < 40; i++) { quiet(); autoPlayer(c.sim, c.grid, c.center); c.sim.tick(stillCamera); }
  Object.assign(c.sim.economy.ledger.balances, { state, corporate });
  c.day = () => { quiet(); for (let f = 0; f < 10; f++) c.sim.disasters.advance(c.sim.day + f / 10); c.sim.tick(stillCamera); };
  c.public = () => rootsIn(c.grid).filter((r) => c.sim.getFundingType(r.def) === 'public');
  c.private = (cat) => rootsIn(c.grid).filter((r) => c.sim.getFundingType(r.def) !== 'public' && (!cat || r.def.category === cat));
  c.tile = (r) => c.grid.tiles[r.gy][r.gx];
  c.hit = (type, sev = 1, choice = null) => {
    seedRandom(99);
    c.sim.disasters._announce({ day: c.sim.day + 1, type, sev });
    if (choice) c.sim.disasters.choose(choice);
    c.day();
    for (let i = 0; i < 9 && c.sim.disasters.activeDisaster; i++) c.day();
  };
  return c;
}
const paid = (sim, from, word) => sim.economy.ledger.lastDay.entries.filter((q) => q.from === from && q.concept.includes(word)).reduce((s, q) => s + q.amount, 0);

test('el Estado paga lo público y las empresas lo privado', () => {
  const c = town();
  c.grid.damageTile(c.public()[0].gx, c.public()[0].gy, 40);
  c.day();
  assert.ok(paid(c.sim, 'state', 'edificios públicos') > 0);
  assert.equal(paid(c.sim, 'corporate', 'edificios privados'), 0);
  c.sim.repairs.urgent();
  const shop = c.private('commercial')[0] || c.private()[0];
  c.grid.damageTile(shop.gx, shop.gy, 40);
  c.day();
  assert.equal(paid(c.sim, 'state', 'edificios'), 0);
  assert.ok(paid(c.sim, 'corporate', 'edificios privados') > 0);
});

test('sin el Fondo de Contingencia nadie arregla lo público', () => {
  const c = town();
  c.sim.policies.emergencyReliefFund.active = false;
  const r = c.public()[0];
  c.grid.damageTile(r.gx, r.gy, 40);
  c.day(); c.day();
  assert.equal(c.tile(r).damage, 40);
});

test('sin dinero se repara gratis y más despacio, y nadie se endeuda por las obras', () => {
  const rich = town();
  const poor = town();
  const speed = (c, money) => {
    const r = c.private()[0];
    c.grid.damageTile(r.gx, r.gy, 60);
    c.sim.economy.ledger.balances.corporate = money;
    c.sim.repairs._work(c.sim.repairs.damaged().private, 'private');
    assert.ok(c.sim.economy.corporateFunds >= Math.min(money, 0));
    return 60 - c.tile(r).damage;
  };
  const [a, b] = [speed(rich, 9000), speed(poor, 50)];
  assert.ok(b > 0 && b < a, `${b} frente a ${a}`);
  assert.equal(poor.sim.economy.corporateFunds, 50);
});

test('una ruina hay que rehacerla entera', () => {
  const c = town();
  const r = c.private()[0];
  c.grid.damageTile(r.gx, r.gy, 100);
  c.day(); c.day();
  assert.ok(c.tile(r).damage < 100);
  assert.equal(c.tile(r).building.ruined, true, 'con las obras a medias sigue cerrada');
  for (let i = 0; i < 40 && c.tile(r).damage > 0; i++) c.day();
  c.day();
  assert.equal(c.tile(r).damage, 0);
  assert.equal(c.tile(r).building.ruined, undefined);
});

test('un negocio muy dañado cierra y despide hasta que se arregla', () => {
  const c = town();
  const r = c.private('commercial')[0];
  const e = { type: 'storm' };
  c.grid.damageTile(r.gx, r.gy, 60);
  c.sim.repairs.struck(c.tile(r), e);
  assert.equal(e.shut, 1);
  c.sim.threats._refreshFlags();
  c.day();
  assert.equal(c.tile(r).building.assignedWorkers, 0);
  for (let i = 0; i < 40 && c.tile(r).damage > 0; i++) c.day();
  c.day(); c.day();
  assert.ok(!c.tile(r).building.shut && !c.tile(r).building.lockdown);
});

test('los vecinos de una casa rota se van, no más de una cuarta parte de la ciudad, y se puede volver', () => {
  const c = town();
  const before = c.sim.population;
  const e = { type: 'tornado' };
  for (const r of c.private('residential')) { c.grid.damageTile(r.gx, r.gy, 60); c.sim.repairs.struck(c.tile(r), e); }
  assert.ok(e.gone > 0, 'alguien se va');
  assert.ok(e.gone <= before * REPAIR.FLEE);
  assert.equal(c.sim.population, before - e.gone);
  for (let i = 0; i < 60; i++) c.day();
  assert.ok(rootsIn(c.grid).every((r) => !r.b.evicted));
  assert.ok(c.sim.population >= before - e.gone);
});

test('avisar a los vecinos evita que se vayan con daños medianos', () => {
  const c = town();
  const r = c.private('residential')[0];
  c.grid.damageTile(r.gx, r.gy, 45);
  c.sim.repairs.struck(c.tile(r), { type: 'tornado', choice: 'shelter' });
  assert.ok(!c.tile(r).building.evicted);
});

test('las empresas se protegen si les sobra dinero, y sufren menos', () => {
  const harm = (corporate) => {
    const c = town({ corporate });
    const r = c.private()[0];
    const e = c.sim.disasters;
    e._announce({ day: c.sim.day + 1, type: 'hurricane', sev: 1 });
    const said = c.sim.repairs._guard();
    const w = e.warning.disaster;
    e.hurt(w, r.gx, r.gy, 40);
    return { damage: c.tile(r).damage, guard: w.guard, said };
  };
  const rich = harm(20000);
  const poor = harm(100);
  assert.ok(rich.guard > 0 && rich.said.length);
  assert.equal(poor.guard, 0);
  assert.ok(rich.damage < poor.damage, `${rich.damage} < ${poor.damage}`);
});

test('el seguro tarda diez días en cubrir y paga la mitad de los daños nuevos', () => {
  const late = town();
  late.sim.togglePolicy('disasterInsurance');
  late.day();
  late.hit('hurricane');
  assert.deepEqual(late.sim.repairs.report.paid, [0, 0], 'contratado a última hora no cubre');

  const c = town();
  c.sim.togglePolicy('disasterInsurance');
  for (let i = 0; i <= REPAIR.WAIT; i++) c.day();
  assert.ok(paid(c.sim, 'corporate', 'seguro') > 0, 'las empresas pagan su parte de la cuota');
  c.hit('hurricane');
  const { repair, paid: cover } = c.sim.repairs.report;
  assert.ok(cover[0] + cover[1] > 0);
  assert.ok(Math.abs(cover[1] - repair[1] / 2) <= 1, `${cover[1]} es la mitad de ${repair[1]}`);
});

test('el informe suma preparativos, reparaciones y lo que se deja de ganar', () => {
  const c = town();
  c.hit('hurricane', 1, 'boards');
  const r = c.sim.repairs.report;
  assert.equal(r.type, 'hurricane');
  assert.ok(r.over && r.hits > 0 && r.trees > 0);
  assert.ok(r.prep[0] > 0, 'el Estado pagó los sacos');
  assert.ok(r.repair[0] + r.repair[1] > 0);
  assert.ok(c.sim.repairs.loss(0) >= r.prep[0]);
  for (let i = 0; i < 70 && !r.done; i++) c.day();
  assert.ok(r.done - r.day >= 5, `se tarda en recuperar (${r.done - r.day} días)`);
});

test('obras urgentes y ayuda a las empresas', () => {
  const c = town();
  const [a, b] = [c.public()[0], c.private()[0]];
  c.grid.damageTile(a.gx, a.gy, 50);
  c.grid.damageTile(b.gx, b.gy, 50);
  const crews = c.sim.repairs.crews('private');
  const help = c.sim.repairs.help();
  assert.ok(help.success && c.sim.repairs.crews('private') === crews * 2);
  assert.equal(c.sim.repairs.help().success, false, 'solo una vez');
  const normal = c.sim.repairs.costOf(a.b, 50);
  const urgent = c.sim.repairs.urgent();
  assert.ok(urgent.success && Math.abs(urgent.cost - normal * REPAIR.URGENT) <= 1);
  assert.equal(c.tile(a).damage, 0);
  assert.equal(c.tile(b).damage, 50, 'lo privado no');
  c.sim.economy.ledger.balances.state = 0;
  c.grid.damageTile(a.gx, a.gy, 50);
  assert.equal(c.sim.repairs.urgent().success, false);
});

test('por una calle rota no pasa nadie, vende menos la tienda de al lado y se arregla', () => {
  const c = town();
  const [road] = c.grid.rootsOf('road');
  assert.ok(c.sim.repairs.breakRoad(road.gx, road.gy, 80));
  assert.ok(c.sim.repairs.brokenRoads().has(`${road.gx},${road.gy}`));
  const traffic = new Traffic();
  traffic._scan(c.grid);
  assert.ok(!traffic._roads.some((r) => r.gx === road.gx && r.gy === road.gy));
  const beside = [[-1, 0], [2, 0], [0, -1], [0, 2]].map(([dx, dy]) => [road.gx + dx, road.gy + dy]);
  assert.ok(beside.some(([x, y]) => c.sim.repairs.cutOff(x, y, 1)), 'la tienda de al lado queda cortada');
  for (let i = 0; i < 12; i++) c.day();
  assert.equal(c.sim.repairs.brokenRoads().size, 0);
  assert.ok(beside.every(([x, y]) => !c.sim.repairs.cutOff(x, y, 1)));
  assert.ok(!c.grid.tiles[road.gy][road.gx].building.ruined);
});

test('huellas en el campo: árboles caídos, charcas que riegan y nieve que se va', () => {
  const wind = town();
  wind.hit('hurricane');
  assert.ok(Object.values(wind.sim.disasters.scars).filter((s) => s.deco === 'log').length >= 5, 'el huracán tumba árboles');

  const flood = town();
  flood.hit('flood');
  const ponds = Object.entries(flood.sim.disasters.marks).filter(([, m]) => m.kind === 'pond');
  assert.ok(ponds.length >= 3);
  const [x, y] = ponds[0][0].split(',').map(Number);
  assert.ok(flood.sim.disasters.watered(x, y) > 1);
  for (let i = 0; i < 16; i++) flood.day();
  assert.equal(Object.keys(flood.sim.disasters.marks).length, 0, 'se secan');
  assert.equal(flood.sim.disasters.watered(x, y), 1);

  const snow = town();
  snow.hit('blizzard');
  assert.ok(Object.values(snow.sim.disasters.marks).some((m) => m.kind === 'snow'));
  assert.ok(Object.values(snow.sim.disasters.scars).some((s) => s.deco === 'log'), 'rompe árboles');
});

test('todo se guarda: seguro, informe, huellas y edificios cerrados', () => {
  const c = town();
  c.sim.togglePolicy('disasterInsurance');
  c.hit('flood', 1.2);
  const saved = JSON.parse(JSON.stringify({ sim: c.sim.serialize(), grid: c.grid.serialize() }));
  const n = createCity({ seed: 4, disasters: true });
  n.grid.deserialize(saved.grid);
  n.sim.deserialize(saved.sim);
  assert.deepEqual(n.sim.repairs.serialize(), c.sim.repairs.serialize());
  assert.deepEqual(n.sim.disasters.marks, c.sim.disasters.marks);
  assert.deepEqual([...n.sim.repairs.brokenRoads()], [...c.sim.repairs.brokenRoads()]);
  const shut = (g) => rootsIn(g).filter((r) => r.b.shut || r.b.evicted).length;
  assert.equal(shut(n.grid), shut(c.grid));
  delete saved.sim.repairs; // partida anterior a las reparaciones
  delete saved.sim.policies.disasterInsurance;
  const old = createCity({ seed: 4, disasters: true });
  old.sim.deserialize(saved.sim);
  assert.equal(old.sim.repairs.report, null);
  assert.ok(old.sim.policies.disasterInsurance);
  runDays(old.sim, 2);
});

test('hay dibujo para las calles rotas y sus vallas', () => {
  for (const key of ['crack|0|0', 'crack|1|1', 'crack|2|0', 'barrier|0', 'barrier|1', 'pond|0|0', 'pond|3|2']) {
    const r = weatherArt(key);
    assert.ok(r.w > 0 && r.data.some((v) => v), key);
  }
  assert.ok(CONFIG.POLICIES.disasterInsurance.costPerTick > 0);
});
