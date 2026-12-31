import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../js/game/grid.js';
import { CreatureActors } from '../js/engine/creatures.js';
import { Squads, spotsAround, STRIKE_TIME } from '../js/engine/squads.js';
import { cordonRadius, threatPieces } from '../js/engine/pixel/threat-art.js';
import { squadArt, shrink, UNIFORMS } from '../js/engine/pixel/squad-art.js';

const field = () => {
  const g = new Grid(88);
  for (const row of g.tiles) for (const t of row) { t.deco = null; t.building = null; }
  g.tiles[45][44].building = { id: 'residential_low', size: 1, isRoot: true, isChild: false, rootGx: 44, rootGy: 45 };
  return g;
};
const crisisWith = (id) => ({
  phase: 'active', stage: 4, size: 2, point: { gx: 44, gy: 59 }, prep: { wall: 0 }, response: id && { id, start: 1, days: 3 },
  creature: { x: 44.5, y: 45.5, arrived: true }, _nearestBuilding: () => ({ gx: 44, gy: 45 }),
});

/** Avanza la escena y junta lo que se ha visto. */
function play(world, actors, squads, secs) {
  const all = { units: new Set(), acts: new Set(), shots: 0, water: 0, bangs: 0, last: null };
  for (let i = 0; i < secs * 30; i++) {
    actors.update(1 / 30, { ...world, daySeconds: 40 });
    const out = squads.update(1 / 30, { ...world, actors: actors.actors });
    for (const u of out.units) all.units.add(u.art.type || u.art.look || u.art.kind);
    for (const u of out.units) if (u.art.act) all.acts.add(u.art.act);
    all.shots += out.dots.filter((d) => d.glow).length;
    all.water += out.dots.filter((d) => d.color === 0x69c8e8).length;
    for (const d of out.dots) assert.ok(Number.isInteger(d.x * 2) && Number.isInteger(d.y * 2) && d.w > 0 && d.h > 0, 'píxeles en su rejilla');
    all.hose = Math.max(all.hose || 0, out.floor.length);
    if (out.bang) all.bangs++;
    all.last = out;
  }
  return all;
}

test('equipos: ocupan sitios libres, separados y fuera de edificios y agua', () => {
  const grid = field();
  const spots = spotsAround(grid, 44.5, 45.5, 1.5, 5, 9, 0.95);
  assert.equal(spots.length, 9);
  for (const s of spots) assert.ok(!grid.getTile(Math.floor(s.x), Math.floor(s.y)).building);
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 0.95)));
});

test('el asalto se ve: soldados, blindados, helicóptero, disparos y ruido; al acabar se marchan', () => {
  const [grid, actors, squads] = [field(), new CreatureActors(), new Squads()];
  const world = { grid, threats: { active: [], strikes: [] }, crisis: crisisWith('assault') };
  actors.update(0, { ...world, daySeconds: 40 });
  Object.assign(actors.actors.get('crisis'), { x: 44.5, y: 48 });
  const seen = play(world, actors, squads, 15);
  for (const k of ['soldier', 'apc', 'heli', 'rotor', 'shade']) assert.ok(seen.units.has(k), k);
  assert.ok(seen.shots > 60 && seen.bangs > 5);
  assert.ok(seen.acts.has('aim1') || seen.acts.has('aim2'), 'levantan el arma hacia la criatura');
  world.crisis = { ...world.crisis, phase: 'balance', creature: null, response: null };
  assert.ok(play(world, actors, squads, 1).units.has('soldier'), 'celebran');
  assert.equal(play(world, actors, squads, 8).last.units.length, 0, 'y se van');
});

test('mientras la criatura sigue lejos, el equipo espera sin disparar', () => {
  const [grid, actors, squads] = [field(), new CreatureActors(), new Squads()];
  const world = { grid, threats: { active: [], strikes: [] }, crisis: crisisWith('assault') };
  world.crisis.creature.arrived = false;
  const seen = play(world, actors, squads, 4);
  assert.ok(seen.units.has('soldier'));
  assert.equal(seen.bangs, 0);
});

test('limpieza y cuarentena tienen su propio equipo, y sin plan no hay nadie', () => {
  const run = (id) => {
    const [grid, actors, squads] = [field(), new CreatureActors(), new Squads()];
    const world = { grid, threats: { active: [], strikes: [] }, crisis: crisisWith(id) };
    actors.update(0, { ...world, daySeconds: 40 });
    Object.assign(actors.actors.get('crisis'), { x: 44.5, y: 48 });
    return play(world, actors, squads, 12);
  };
  const wash = run('cleanup');
  assert.ok(wash.units.has('hazmat') && wash.units.has('hazmatB') && wash.units.has('tanker') && wash.water > 500);
  assert.ok(wash.hose > 50, 'mangueras hasta el camión');
  const cordon = run('quarantine');
  assert.ok(cordon.units.has('police') && cordon.water + cordon.shots === 0);
  assert.equal(run(null).units.size, 0);
});

test('un equipo enviado contra una criatura menor se ve, y ella aguanta hasta que terminan', () => {
  const [grid, actors, squads] = [field(), new CreatureActors(), new Squads()];
  const beast = { id: 7, type: 'beast', size: 1, x: 44.5, y: 45.5, origin: 'wild', daysFree: 2, health: 100, contaminated: [] };
  const world = { grid, threats: { active: [beast], strikes: [] }, crisis: null };
  play(world, actors, squads, 6);
  world.threats = { active: [], strikes: [{ id: 1, threat: 7, team: 'armed', right: true, x: 44.5, y: 45.5, size: 1 }] };
  const seen = play(world, actors, squads, 8);
  assert.ok(seen.units.has('soldier') && seen.bangs > 0);
  assert.ok(actors.actors.has('t7'), 'sigue en pie durante el asalto');
  play(world, actors, squads, STRIKE_TIME);
  assert.ok(world.threats.strikes[0].done && !actors.actors.has('t7'));
});

test('la policía vigila desde fuera del cerco, que se cierra con esquinas y no pisa la calle', () => {
  const [grid, actors, squads] = [field(), new CreatureActors(), new Squads()];
  for (let x = 0; x < 88; x++) grid.tiles[40][x].building = { id: 'road', size: 1, isRoot: true };
  const crisis = crisisWith('quarantine');
  const world = { grid, threats: { active: [], strikes: [] }, crisis };
  const seen = play(world, actors, squads, 12);
  const r = cordonRadius(crisis.size);
  for (const u of seen.last.units) assert.ok(Math.max(Math.abs(u.x - 44.5), Math.abs(u.y - 45.5)) > r + 0.5, u.id);
  const pieces = threatPieces({ active: [], sim: { crisis }, grid });
  assert.ok(pieces.some((p) => p.kind === 'corner') && pieces.length > 20);
  for (const p of pieces.filter((q) => q.kind !== 'dike')) assert.ok(!grid.getTile(p.x, p.y).building);
});

test('arte de los equipos: todo se dibuja a cualquier detalle', () => {
  const pieces = [...Object.keys(UNIFORMS).map((look) => ({ kind: 'man', look, act: 'aim1', f: 1 })), { kind: 'rotor', f: 1 }, { kind: 'shade' },
    ...['apc', 'heli', 'tanker', 'police', 'ambulance'].map((type) => ({ kind: 'car', type, dir: 1 }))];
  for (const p of pieces) for (const S of [1, 2, 4]) {
    const a = squadArt(p, false, S);
    let n = 0;
    for (let i = 3; i < a.data.length; i += 4) if (a.data[i]) n++;
    assert.ok(n > 8 * S, `${p.type || p.look || p.kind} a ${S}`);
    assert.equal(a.S, S);
  }
  const one = shrink({ data: new Uint8ClampedArray(16 * 4).fill(200), w: 4, h: 4, ox: 1, oy: 1, S: 4 }, 1);
  assert.deepEqual([one.w, one.h, one.data[0], one.data[3]], [1, 1, 200, 255]);
});

test('convoy: sale del edificio, va por la calle y llega a la hora justa', async () => {
  const { roadPath, along } = await import('../js/engine/convoy.js');
  const { createCity } = await import('./helpers/headless-city.js');
  const { grid } = createCity({ seed: 4 });
  const { roadRow, center } = grid.town;
  const to = { x: center + 3, y: roadRow + 6 };
  const path = roadPath(grid, null, to);
  assert.deepEqual([path.pts.at(-1).x, path.pts.at(-1).y], [to.x, to.y]);
  assert.ok(path.pts[0].x < grid.unlockedMin || path.pts[0].x > grid.unlockedMin + grid.unlockedSize || path.pts[0].y < grid.unlockedMin, 'viene de fuera del mapa');
  let onRoad = 0;
  let last = null;
  for (let d = 0; d <= path.len; d += 0.5) {
    const p = along(path, d);
    const tile = grid.getTile(Math.floor(p.x), Math.floor(p.y));
    if (tile && tile.building && tile.building.id === 'road') onRoad++;
    if (last) assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < 1.6, 'sin saltos');
    last = p;
  }
  assert.ok(onRoad > 4, `pisa la calle (${onRoad})`);
  const house = grid.rootsOf('house_lot')[0] || { gx: center, gy: roadRow - 3 };
  const own = roadPath(grid, house, to);
  assert.ok(Math.hypot(own.pts[0].x - house.gx, own.pts[0].y - house.gy) < 4 && own.len > 0);
});

test('convoy: aparece antes de la hora, y al llegar entra el equipo desde donde estaba', async () => {
  const { createCity } = await import('./helpers/headless-city.js');
  const { grid } = createCity({ seed: 4 });
  const { roadRow, center } = grid.town;
  const t = { id: 1, type: 'beast', size: 1, x: center + 3, y: roadRow + 6, health: 100, missions: [{ id: 7, team: 'armed', sent: 1, eta: 3, from: null }] };
  const threats = { active: [t], strikes: [] };
  const squads = new Squads();
  const step = (now) => squads.update(0.05, { grid, crisis: null, threats, actors: new Map(), now, daySeconds: 40 });
  assert.equal(step(1).units.length, 0, 'aún está lejos');
  const near = step(2.95).units;
  assert.ok(near.length >= 1 && near.every((u) => u.id.startsWith('m7:go')));
  t.missions = [];
  threats.strikes = [{ id: 1, mission: 7, threat: 1, team: 'armed', right: true, x: t.x, y: t.y, type: 'beast', size: 1 }];
  const [car] = step(3).units.filter((u) => u.art.kind === 'car');
  assert.ok(Math.hypot(car.x - near[0].x, car.y - near[0].y) < 3, 'no se teletransporta');
  assert.equal(squads.convoys.size, 0);
});
