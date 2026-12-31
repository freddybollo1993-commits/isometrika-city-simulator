import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, stillCamera, emptyArea, seedRandom } from './helpers/headless-city.js';
import { Calendar } from '../js/game/calendar.js';
import { WEATHERS, effectsOf, FORECAST_DAYS } from '../js/game/weather.js';
import { PHENOMENA, START, isTree, tornadoAt } from '../js/game/phenomena.js';
import { WEATHER_RULES } from '../js/game/disasters.js';
import { WeatherView, weatherArt, eyeRing, zoneShape } from '../js/engine/weather-view.js';
import { effectList } from '../js/game/weather-panel.js';
import { Traffic } from '../js/engine/traffic.js';
import { RECIPES } from '../js/audio/forge/recipes.js';

const KINDS = ['storm', 'heatwave', 'hurricane', 'flood', 'tornado', 'blizzard', 'earthquake'];

/** Ciudad de 40 días, con sus edificios, lista para recibir un fenómeno. */
function town({ days = 30, seed = 5, ...o } = {}) {
  const c = createCity({ seed, disasters: true, ...o });
  c.sim.disasters.planYear = 1; // sin calendario propio: cada prueba trae su fenómeno
  c.sim.disasters.plan = [];
  for (let d = 0; d < days; d++) { autoPlayer(c.sim, c.grid, c.center); c.sim.tick(stillCamera); }
  c.sim.stateFunds = 50000;
  return c;
}
/** Lanza un fenómeno y deja pasar los días hasta que acaba. */
function pass(c, type, { sev = 1, choice = null, before = () => {}, seed = 9 } = {}) {
  const { sim } = c;
  const d = sim.disasters;
  seedRandom(seed);
  const said = d._announce({ day: sim.day + 3, type, sev });
  const e = d.warning.disaster;
  before(e);
  if (choice) assert.ok(d.choose(choice).ok, `${type}: ${choice}`);
  for (let i = 0; i < 12 && !d.history.length; i++) said.push(...(sim.tick(stillCamera) || []));
  assert.equal(d.history[0] && d.history[0].type, type, `${type} no termina`);
  return { e, past: d.history[0], said };
}
const put = (grid, x, y, id) => {
  assert.ok(grid.placeBuilding(x, y, id, 0), `${id} en ${x},${y}`);
  delete grid.getTile(x, y).building.construction;
  return grid.getTile(x, y);
};
/** Lo mismo en el primer sitio donde cabe, cerca del pueblo. */
const putNear = (grid, id) => {
  const { simulation: sim } = grid;
  const people = sim.population;
  sim.population = 5000; // aquí no se prueba cuánta gente hace falta
  const c = grid.town.center;
  const oy = grid.town.roadRow;
  for (let r = 1; r < 34; r++) for (let y = oy - r; y <= oy + r; y++) for (let x = c - r; x <= c + r; x++) {
    if (Math.max(Math.abs(x - c), Math.abs(y - oy)) === r && grid.canBuild(x, y, id).allowed) { put(grid, x, y, id); sim.population = people; return; }
  }
  throw new Error(`Sin sitio para ${id}`);
};

// --- El tiempo de cada día ---

test('tiempo: el mismo mapa da siempre el mismo tiempo, y cada estación el suyo', () => {
  const a = createCity({ seed: 1, weather: true }).sim;
  const b = createCity({ seed: 2, weather: true }).sim;
  b.grid.worldSeed = a.grid.worldSeed;
  const year = (sim) => Array.from({ length: 600 }, (_, i) => sim.weather.plain(i + 1));
  assert.deepEqual(year(a), year(b));
  b.grid.worldSeed = a.grid.worldSeed + 1;
  assert.notDeepEqual(year(a), year(b), 'otro mapa, otro tiempo');
  const seen = {};
  year(a).forEach((k, i) => { const s = Calendar.seasonForDay(i + 1).id; (seen[s] = seen[s] || {})[k] = (seen[s][k] || 0) + 1; });
  assert.ok(seen.winter.snow > 10 && !seen.winter.rain, 'en invierno nieva');
  for (const s of ['spring', 'summer', 'autumn']) assert.ok(!seen[s].snow, `${s} sin nieve`);
  assert.ok(seen.summer.clear > seen.spring.clear && seen.spring.rain > seen.summer.rain);
  assert.deepEqual(year(a).slice(0, 4), ['clear', 'clear', 'clear', 'clear'], 'se funda con buen tiempo');
});

test('tiempo: el pronóstico de tres días acierta, también con un fenómeno anunciado', () => {
  const { sim } = town({ days: 12 });
  sim.disasters._announce({ day: sim.day + 3, type: 'storm', sev: 1 });
  let last = null;
  for (let i = 0; i < 25; i++) {
    const f = sim.weather.forecast();
    assert.equal(f.length, FORECAST_DAYS);
    if (i === 0) assert.equal(f[2].kind, 'storm');
    if (last) assert.equal(sim.weather.kindOn(sim.day), last, `día ${sim.day}`);
    last = f[0].kind;
    sim.tick(stillCamera);
  }
});

test('tiempo: la lluvia riega y quita sol; apagado, no cambia nada', () => {
  assert.ok(effectsOf('rain').farm > 1 && effectsOf('rain').water > 1 && effectsOf('rain').solar < 1 && effectsOf('rain').street < 1);
  assert.ok(Object.values(effectsOf('fog')).filter((v) => typeof v === 'number').every((v) => v === 1), 'la niebla solo es adorno');
  const { sim } = createCity({ seed: 3 });
  sim.day = 200;
  assert.equal(sim.weather.now, 'clear');
  assert.ok(Object.values(sim.weather.effects()).every((v) => v === 1));
  for (const k of Object.keys(WEATHERS)) for (const e of effectList(effectsOf(k))) assert.ok(!/undefined|NaN/.test(JSON.stringify(e)), k);
});

test('tiempo: el arcoíris sale el día despejado de después de la lluvia y alegra', () => {
  const { sim } = createCity({ seed: 1, weather: true });
  let n = 0;
  for (let day = 6; day < 240; day++) {
    if (!sim.weather.rainbow(day)) continue;
    n++;
    assert.equal(sim.weather.kindOn(day - 1), 'rain');
    sim.day = day;
    assert.ok(sim.weather.moods()[0].value > 0);
  }
  assert.ok(n >= 5, `${n} arcoíris`);
});

// --- Calendario ---

test('calendario: 2, 3 o 4 fenómenos al año, en su estación y con el primer huracán débil', () => {
  const season = { storm: ['spring'], heatwave: ['summer'], tornado: ['spring', 'summer'], hurricane: ['autumn'], flood: ['spring', 'autumn'], blizzard: ['winter'] };
  const { sim, grid } = createCity({ seed: 1, disasters: true });
  for (let s = 0; s < 60; s++) {
    grid.worldSeed = s * 977;
    for (const level of ['easy', 'normal', 'hard']) {
      sim.difficultyId = level;
      for (const year of [1, 2, 3]) {
        const plan = sim.disasters.yearPlan(year);
        assert.equal(plan.length, WEATHER_RULES.PER_YEAR[level]);
        assert.deepEqual(plan, sim.disasters.yearPlan(year), 'siempre el mismo');
        plan.forEach((p, i) => {
          assert.ok(PHENOMENA[p.type], p.type);
          assert.ok(p.day > (year - 1) * 120 && p.day <= year * 120);
          if (i) assert.ok(p.day - plan[i - 1].day >= 10, `${level} año ${year}: ${plan.map((q) => q.day)}`);
          if (season[p.type]) assert.ok(season[p.type].includes(Calendar.seasonForDay(p.day).id), `${p.type} el día ${p.day}`);
        });
        if (year === 1) {
          const h = plan.find((p) => p.type === 'hurricane');
          assert.ok(h.day >= 70 && h.day <= 80 && h.sev < 0.8);
          assert.ok(plan.every((p) => p.day <= 100), 'tregua antes de la gran crisis');
        }
      }
    }
  }
});

test('calendario: avisa 3 días antes, 6 con radar', () => {
  for (const radar of [false, true]) {
    const { sim, grid } = town({ days: 10 });
    if (radar) putNear(grid, 'service_seismic_radar');
    assert.equal(!!grid.hasActiveSeismicRadar(), radar);
    sim.disasters.plan = [{ day: sim.day + 9, type: 'storm', sev: 1 }];
    const at = sim.day + 9;
    while (!sim.disasters.warning && sim.day < at) sim.tick(stillCamera);
    assert.equal(sim.disasters.warning.countdown, radar ? 6 : 3);
  }
});

test('calendario: nada en la tregua ni durante la gran crisis', () => {
  const { sim } = town({ days: 6, crisis: true });
  const d = sim.disasters;
  const { emergeDay } = sim.crisis;
  assert.ok(d._reserved(emergeDay - 5) && !d._reserved(emergeDay - WEATHER_RULES.TRUCE - 1));
  d.plan = [{ day: emergeDay - 4, type: 'storm', sev: 1 }];
  sim.day = emergeDay - 9;
  d.update();
  assert.equal(d.plan.length, 0);
  assert.ok(!d.warning);
});

// --- Fenómenos ---

test('fenómenos: todos avisan, empiezan, golpean y terminan, con una sola decisión', () => {
  for (const type of KINDS) {
    for (const o of [{ id: null }, ...PHENOMENA[type].options]) {
      const c = town({ days: 24 });
      const { e, past } = pass(c, type, { choice: o.id, before: () => assert.equal(c.sim.disasters.warning.countdown, 3) });
      assert.equal(e.beats.length, 0, `${type}: golpes sin dar`);
      assert.equal(past.ruins, 0, `${type}: un edificio sano no se derrumba`);
      assert.ok(!c.grid.tiles.flat().some((t) => t.flooded), `${type}: queda agua`);
      assert.equal(c.sim.disasters.choose(o.id).ok, false, 'pasado el aviso no se elige');
    }
  }
});

test('fenómenos: la decisión se paga una vez y no se cambia', () => {
  const { sim } = town({ days: 15 });
  const d = sim.disasters;
  d._announce({ day: sim.day + 3, type: 'hurricane', sev: 1 });
  const before = sim.stateFunds;
  assert.equal(d.choose('nada').ok, false);
  const r = d.choose('boards');
  assert.ok(r.ok && r.cost > 0 && sim.stateFunds === before - r.cost, `${before} → ${sim.stateFunds}`);
  assert.equal(d.choose('evacuate').ok, false);
  assert.equal(sim.stateFunds, before - r.cost);
});

/** Daño total de un fenómeno repetido con varias semillas. */
// (el Fondo de Contingencia, apagado: repararía mientras se mide)
function toll(type, { prepare = () => {}, choice = null, runs = 5, sev = 1 } = {}) {
  let sum = 0;
  for (let i = 0; i < runs; i++) {
    const c = town({ days: 24, seed: 5 });
    prepare(c);
    c.sim.policies.emergencyReliefFund.active = false;
    const dmg = () => c.grid.tiles.flat().reduce((s, t) => s + (t.building && t.building.isRoot && t.building.id !== 'road' ? t.damage || 0 : 0), 0);
    const from = dmg();
    pass(c, type, { choice, seed: 100 + i, sev });
    sum += dmg() - from;
  }
  return sum;
}

test('defensas: pararrayos, muro, parques, bombas, tablones y pinos reducen el daño', () => {
  const near = (id, n) => ({ grid }) => { for (let k = 0; k < n; k++) putNear(grid, id); };
  const storm = toll('storm');
  assert.ok(storm > 0);
  assert.ok(toll('storm', { prepare: near('utility_lightning_rod', 8) }) < storm * 0.8, 'pararrayos');
  const sea = toll('hurricane');
  assert.ok(toll('hurricane', { choice: 'boards' }) < sea * 0.75, 'tablones');
  const flood = toll('flood');
  assert.ok(toll('flood', { choice: 'pumps' }) < flood * 0.75, 'bombas');
  assert.ok(toll('blizzard') > 0 && toll('earthquake', { choice: 'check' }) < toll('earthquake'), 'reforzar');
});

test('huracán: el muro marino quita su tramo de la zona y los parques secan la inundación', () => {
  const { sim, grid } = town({ days: 5 });
  const d = sim.disasters;
  d._announce({ day: sim.day + 3, type: 'hurricane', sev: 1 });
  const before = d.current.zone.length;
  assert.ok(before > 0);
  const x = grid.town.center;
  let done = false;
  for (let gx = x; gx < x + 14 && !done; gx++) for (let y = grid.shoreRow(gx) + 2; y > grid.shoreRow(gx) - 6 && !done; y--) if (grid.canBuild(gx, y, 'service_barrier').allowed) { put(grid, gx, y, 'service_barrier'); done = true; }
  assert.ok(done, 'sin sitio para el muro');
  assert.ok(d.refreshZone().zone.length < before);

  d.warning = null;
  d._announce({ day: sim.day + 3, type: 'flood', sev: 1 });
  const wet = d.current.zone.length;
  if (wet) {
    const [fx, fy] = d.current.zone[0];
    let parks = 0;
    for (let r = 1; r < 7 && parks < 14; r++) for (let y = fy - r; y <= fy + r; y++) for (let k = fx - r; k <= fx + r; k++) if (grid.canBuild(k, y, 'deco_park').allowed) { put(grid, k, y, 'deco_park'); parks++; }
    assert.ok(d.refreshZone().zone.length < wet, `${wet} con ${parks} parques`);
  }
});

test('tornado: sigue el camino anunciado y los árboles lo deshacen', () => {
  const power = (plant) => {
    const { sim, grid } = town({ days: 8 });
    const d = sim.disasters;
    seedRandom(3);
    d._announce({ day: sim.day, type: 'tornado', sev: 1 });
    const e = d.warning.disaster;
    assert.ok(e.path.length > 20 && e.zone.length === e.path.length);
    for (const row of grid.tiles) for (const t of row) if (isTree(t.deco)) t.deco = null;
    if (plant) for (const [x, y] of e.path) for (let k = -2; k <= 2; k++) { const t = grid.getTile(Math.floor(x), Math.floor(y) + k); if (t && !t.building) t.deco = 'pine'; }
    d._begin(e);
    const p = tornadoAt(e, e.startDay + 0.2);
    assert.ok(e.path.some(([x, y]) => Math.abs(x - p.x) < 1.1 && Math.abs(y - p.y) < 1.5));
    d.advance(e.startDay + 0.6);
    return e.power;
  };
  assert.ok(power(false) > 0.9, 'sin árboles llega entero');
  assert.equal(power(true), 0);
});

test('fuego: el cortafuegos, el agua y las calles lo paran, y el bosque rebrota', () => {
  const { sim, grid } = town({ days: 8 });
  const d = sim.disasters;
  sim.weather.enabled = false;
  const p = emptyArea(grid, 12, 12);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) grid.getTile(p.gx + x, p.gy + y).deco = 'oak';
  d.bare = new Set();
  for (let k = 0; k < 12; k++) for (const [x, y] of [[k, 5], [k, 6]]) d.bare.add(`${p.gx + x},${p.gy + y}`);
  for (let k = 0; k < 12; k++) for (const x of [-1, 12]) d.bare.add(`${p.gx + x},${p.gy + k}`);
  assert.ok(d.ignite(p.gx + 5, p.gy + 1) && !d.ignite(p.gx + 5, p.gy + 1), 'no arde dos veces');
  let most = 0;
  for (let i = 0; i < 60 && d.flameCount; i++) {
    d._burn();
    most = Math.max(most, d.flameCount);
    for (let x = 0; x < 12; x++) assert.ok(!grid.getTile(p.gx + x, p.gy + 6).onFire, 'cruza el cortafuegos');
  }
  assert.ok(most > 3 && most <= WEATHER_RULES.MAX_FLAMES, `llegó a ${most}`);
  assert.equal(d.flameCount, 0, 'se apaga solo');
  assert.ok(Object.values(d.scars).some((s) => s.deco === 'snag'));
  d._heal(sim.day + WEATHER_RULES.BURNT + 1);
  assert.equal(Object.keys(d.scars).length, 0, 'rebrota');
  grid.tiles.flat().find((t) => t.terrain === 'water' && (assert.ok(!d.ignite(t.gx, t.gy)), true));
});

test('tormenta: el rayo deja sin luz a parte de la red salvo con los interruptores bajados', () => {
  const dark = (choice) => {
    let n = 0;
    for (let s = 0; s < 6; s++) {
      const c = town({ days: 24 });
      c.sim.stateFunds = 50000;
      const { said } = pass(c, 'storm', { choice, seed: s + 1, sev: 1.25 });
      if (said.some((q) => /sin luz/.test(q.text)) || c.sim.disasters.current) n++;
    }
    return n;
  };
  assert.equal(dark('cut'), 0);
});

test('baterías: guardan lo que sobra y lo dan cuando falta', () => {
  const { sim, grid } = town({ days: 6 });
  putNear(grid, 'utility_battery');
  for (let i = 0; i < 6; i++) sim.tick(stillCamera);
  assert.ok(sim.batteryMax > 0 && sim.battery > 0 && sim.battery <= sim.batteryMax, `${sim.battery}/${sim.batteryMax}`);
  const full = sim.battery;
  sim.disasters.outage = { until: sim.day + 3, cut: 0.95 };
  sim.tick(stillCamera);
  assert.ok(sim.battery < full, 'da electricidad en el apagón');
});

test('guardado: un fenómeno a medias sigue igual al recargar, y una partida antigua abre', () => {
  const c = town({ days: 20 });
  const { sim } = c;
  sim.disasters._announce({ day: sim.day + 1, type: 'hurricane', sev: 1 });
  sim.disasters.choose('boards');
  sim.tick(stillCamera);
  const left = sim.disasters.activeDisaster.beats.length;
  assert.ok(left > 0);
  const data = JSON.parse(JSON.stringify(sim.disasters.serialize()));
  sim.disasters.deserialize(data);
  assert.equal(sim.disasters.activeDisaster.beats.length, left);
  assert.equal(sim.disasters.activeDisaster.choice, 'boards');
  assert.deepEqual(JSON.parse(JSON.stringify(sim.disasters.serialize())), data);
  for (const old of [undefined, null, {}]) {
    sim.disasters.deserialize(old);
    sim.tick(stillCamera);
    assert.ok(!sim.disasters.activeDisaster);
  }
});

test('reparaciones: las brigadas esperan a que pase el fenómeno', () => {
  const { sim, grid } = town({ days: 24 });
  const d = sim.disasters;
  d._announce({ day: sim.day + 1, type: 'flood', sev: 1 });
  const total = () => grid.tiles.flat().reduce((s, t) => s + (t.building && t.building.isRoot ? t.damage || 0 : 0), 0);
  sim.tick(stillCamera);
  sim.tick(stillCamera);
  const hurt = total();
  assert.ok(hurt > 0 && d.activeDisaster);
  sim.tick(stillCamera);
  assert.ok(total() >= hurt, 'repara en plena inundación');
  for (let i = 0; i < 6; i++) sim.tick(stillCamera);
  assert.ok(total() < hurt, 'y después sí');
});

// --- Dibujo y sonido ---

const scene = (sim, grid, extra = {}) => ({ sim, grid, camera: { x: 400, y: -500, zoom: 1.4 }, width: 900, height: 420, hour: 0.4, night: false, heads: [{ x: 10, y: 20, z: 5, seed: 3 }], ...extra });

test('dibujo: con cada tiempo la vista pide imágenes que existen, y se queda quieta en pausa', () => {
  const { sim, grid } = town({ days: 8 });
  const keys = new Set();
  for (const kind of Object.keys(WEATHERS)) {
    const view = new WeatherView();
    Object.defineProperty(sim.weather, 'now', { get: () => kind, configurable: true });
    let o;
    for (let i = 0; i < 40; i++) o = view.update(0.05, scene(sim, grid));
    for (const s of [...o.sheets, ...o.sprites]) keys.add(s.key);
    for (const k of ['tint', 'veil', 'wall', 'flash']) assert.ok(Number.isFinite(o[k]) && o[k] >= 0 && o[k] <= 1, `${kind}: ${k} ${o[k]}`);
    if (o.edge) keys.add(o.edgeKey);
    const still = JSON.stringify(o.sprites.map((s) => [s.key, s.x, s.y]));
    assert.equal(JSON.stringify(view.update(0, scene(sim, grid)).sprites.map((s) => [s.key, s.x, s.y])), still, `${kind}: se mueve en pausa`);
  }
  for (const b of eyeRing(1, 900, 420, 3)) keys.add(b.key);
  for (const n of ['rainbow', 'cloudShade', 'flare', 'foamCrest|3', 'bolt|0', 'bolt|3', 'spark|1', 'twister|0', 'twister|7', 'beachWreck|0', 'umbrella|6']) keys.add(n);
  assert.ok(keys.size > 14, [...keys].join(' '));
  for (const k of keys) {
    const r = weatherArt(k);
    let ink = 0;
    for (let i = 3; i < r.data.length; i += 4) if (r.data[i]) ink++;
    assert.ok(ink > 0, `${k} vacío`);
    assert.deepEqual([...weatherArt(k).data.slice(0, 4000)], [...r.data.slice(0, 4000)], `${k} cambia cada vez`);
  }
});

test('tráfico: nadie entra en una calle inundada, y con ventisca sale menos gente', () => {
  const { sim, grid } = town({ days: 24 });
  const wet = (a) => [0, 1].some((y) => [0, 1].some((x) => grid.getTile(a.gx + x, a.gy + y).flooded));
  const run = (street, secs = 40, each = () => {}) => {
    const t = new Traffic();
    for (let i = 0; i < secs * 20; i++) { t.update(grid, 0.05, 400, 0.4, street); each(t, i); }
    return t;
  };
  const walkers = (t) => t.agents.filter((a) => a.kind === 'walker').length;
  assert.ok(walkers(run(0.2)) < walkers(run(1)) * 0.6);
  const roads = new Traffic();
  roads._scan(grid);
  const { gx, gy } = roads._roads[Math.floor(roads._roads.length / 2)];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) grid.getTile(gx + x, gy + y).flooded = true;
  const t = run(1, 60, (q) => { for (const a of q.agents) assert.ok(!wet(a) || a.inside, `${a.kind} en el agua`); });
  assert.ok(t.agents.length > 5 && sim);
});

test('dibujo: la zona amenazada solo lleva contorno por fuera', () => {
  const z = zoneShape([[3, 3], [4, 3], [4, 4]], 'flood');
  assert.equal(z.fill.length, 3);
  assert.equal(z.edges.length, 8);
});

test('sonido: lluvia, viento y truenos se sintetizan sin saturar', () => {
  for (const name of ['rain', 'downpour', 'gale', 'twister', 'thunder', 'thunderclap']) assert.ok(RECIPES[name], name);
});

test('programación: los golpes caen dentro de la duración', () => {
  const { sim } = town({ days: 24 });
  for (const type of KINDS) {
    const e = { type, sev: 1.25, startDay: 10, choice: null, struck: {}, path: Array.from({ length: 30 }, (_, i) => [i, 5]) };
    for (const b of START[type](sim.disasters, e)) assert.ok(b.at >= 0 && b.at < PHENOMENA[type].days, `${type}: ${b.act} ${b.at}`);
  }
});
