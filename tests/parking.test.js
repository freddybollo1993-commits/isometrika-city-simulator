import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity } from './helpers/headless-city.js';
import { CONFIG } from '../js/game/config.js';
import { Traffic } from '../js/engine/traffic.js';
import { LotLife } from '../js/engine/city-life.js';
import { refreshAccess } from '../js/engine/road-access.js';
import { readCuts } from '../js/engine/pixel/road-art.js';
import { parkingPlan, wayIn, hasPlan } from '../js/engine/pixel/parking-plan.js';
import { smoothPath, alongPath } from '../js/engine/parking.js';
import { cutByLot } from '../js/engine/lot-cut.js';
import { renderAgent } from '../js/engine/pixel/vehicle-art.js';
import { pixelJob, renderPixelJob, seasonState, planOf } from '../js/engine/pixel/pixel-buildings.js';

/** Solar llano con una calle a lo largo de u (y = 20) o de v (x = 20) y una rotonda de manzana para dar vueltas. */
function town() {
  const { grid } = createCity({ seed: 3 });
  for (const row of grid.tiles) for (const t of row) if (t.terrain !== 'water') { t.building = null; t.deco = null; t.locked = false; }
  grid.canBuild = () => ({ allowed: true });
  const put = (gx, gy, id, extra = {}, rotation = 0) => {
    assert.ok(grid.placeBuilding(gx, gy, id, rotation, null, extra), `${id} en ${gx},${gy}`);
    return grid.getTile(gx, gy).building;
  };
  for (let x = 14; x <= 26; x += 2) { put(x, 14, 'road'); put(x, 26, 'road'); }
  for (let y = 16; y <= 24; y += 2) { put(14, y, 'road'); put(26, y, 'road'); }
  return { grid, put };
}
const EVERY = Object.keys(CONFIG.BUILDINGS).filter(hasPlan);

test('accesos: el edificio mira a su calle; con la calle al costado o a la espalda, entra por donde puede', () => {
  const { grid, put } = town();
  const right = put(22, 20, 'commercial_super'); // calle en +u
  const below = put(18, 22, 'commercial_super'); // calle en +v
  const above = put(18, 16, 'commercial_super'); // calle en −v: por el costado
  const alone = put(30, 30, 'commercial_super'); // sin calle
  refreshAccess(grid);
  assert.deepEqual([right.rotation % 2, right.access], [0, 'f']);
  assert.deepEqual([below.rotation % 2, below.access], [1, 'f']);
  assert.deepEqual([above.rotation % 2, above.access], [0, 'a']);
  assert.equal(alone.access, 'n');
});

test('accesos: lo que el jugador gira a mano se respeta y no se guarda nada de más', () => {
  const { grid, put } = town();
  put(22, 20, 'commercial_super');
  refreshAccess(grid);
  grid.rotateBuilding(22, 20);
  refreshAccess(grid);
  const b = grid.getTile(22, 20).building;
  assert.equal(b.rotation, 1);
  const saved = JSON.stringify(grid.serialize());
  assert.ok(!saved.includes('"access"') && !saved.includes('"cuts"') && saved.includes('"turned":true'));
});

test('accesos: el bordillo se rebaja delante de cada entrada, y vuelve al demoler', () => {
  const { grid, put } = town();
  put(22, 20, 'commercial_super');
  refreshAccess(grid);
  const roads = () => [20, 22].map((y) => grid.getTile(26, y).building.cuts || '').join('|');
  assert.notEqual(roads(), '|');
  for (const y of [20, 22]) for (const c of readCuts(grid.getTile(26, y).building.cuts || '')) assert.ok(c);
  assert.ok(/(^|\|)3:/.test(roads()), 'por el lado −u de la calle: ' + roads());
  grid.demolish(22, 20);
  refreshAccess(grid);
  assert.equal(roads(), '|');
});

test('plano: ninguna plaza se sale de la parcela ni pisa a otra, y el recorrido llega a ella', () => {
  for (const id of EVERY) {
    const def = CONFIG.BUILDINGS[id];
    for (let lot = 0; lot < 4; lot++) for (let variant = 0; variant < 4; variant++) for (let level = 1; level <= 3; level++) for (const rotation of [0, 1]) {
      const plan = planOf({ id, gx: 0, gy: 0, size: def.size, lot, variant, level, rotation }, def);
      if (!plan) continue;
      const bays = plan.bays.filter((b) => !b.sink);
      const name = `${id} lote ${lot} v${variant} n${level}`;
      bays.forEach((b, i) => {
        assert.ok(b.l > 0.12 && b.l < plan.w - 0.12 && b.f > 0 && b.f < plan.w - 0.2, `${name}: ${b.f},${b.l}`);
        assert.ok(plan.gates.some(([a, z]) => b.gate > a && b.gate < z), `${name}: sin entrada`);
        for (const c of bays.slice(i + 1)) assert.ok(Math.abs(b.f - c.f) > 0.5 || Math.abs(b.l - c.l) > 0.26 || (Math.abs(b.l - c.l) > 0.5 || Math.abs(b.f - c.f) > 0.26), `${name}: se pisan`);
        for (const side of ['f', 'a', 'b']) assert.deepEqual(wayIn(plan, b, side).at(-1), [b.f, b.l]);
      });
    }
  }
});

test('trazado: la línea suavizada es continua y su punto final es la plaza', () => {
  const path = smoothPath([[0, 0], [2, 0], [2, 1], [3, 1]]);
  for (let i = 1; i < path.length; i++) assert.ok(path[i].s > path[i - 1].s);
  const end = alongPath(path, path.at(-1).s);
  assert.deepEqual([end.x, end.y, end.dx, end.dy], [3, 1, 1, 0]);
  assert.equal(parkingPlan({ id: 'deco_plaza', w: 3 }), null);
});

test('coches: entran desde la calle, aparcan, se marchan y nadie da saltos ni se queda atascado', () => {
  const { grid, put } = town();
  put(22, 22, 'commercial_super', { lot: 1 });
  put(16, 22, 'commercial_super', { lot: 1 });
  put(21, 16, 'service_hospital', { lot: 1 });
  const traffic = new Traffic();
  const { parking } = traffic;
  let entered = 0;
  const invite = parking.invite.bind(parking);
  parking.invite = (...a) => { const ok = invite(...a); entered += ok ? 1 : 0; return ok; };
  const last = new Map();
  const states = new Map();
  let left = 0;
  for (let i = 0; i < 160 * 30; i++) {
    traffic.update(grid, 1 / 30, 60, 0.3);
    for (const a of traffic.vehicles) {
      if (a.kind !== 'car') continue;
      const l = last.get(a);
      if (l) assert.ok(Math.hypot(a.px - l[0], a.py - l[1]) < 0.15, `salto de ${a.type} ${a.state}`);
      last.set(a, [a.px, a.py]);
      const s = states.get(a);
      if (s && s.state === 'out' && !a.state) left++;
      const same = s && s.state === a.state;
      states.set(a, { state: a.state, t: same ? s.t + 1 / 30 : 0 });
      if (a.state === 'in' || a.state === 'out') assert.ok(states.get(a).t < 30, `${a.type} atascado (${a.state})`);
    }
  }
  assert.ok(entered >= 5, `entraron ${entered}`);
  assert.ok(left >= 5, `se fueron ${left}`);
  const spots = [...parking.lots.values()].reduce((n, l) => n + l.bays.length, 0);
  assert.ok(parking.cars.length > 0 && parking.cars.length <= spots);
  for (const l of parking.lots.values()) for (const b of l.bays) if (b.car) assert.ok(parking.cars.includes(b.car));
});

test('coches: al cerrar el comercio, el aparcamiento se vacía', () => {
  const { grid, put } = town();
  put(22, 20, 'commercial_store', { lot: 1 });
  const traffic = new Traffic();
  for (let i = 0; i < 20 * 30; i++) traffic.update(grid, 1 / 30, 0, 0.3);
  for (let i = 0; i < 60 * 30; i++) traffic.update(grid, 1 / 30, 0, 0.7);
  assert.equal(traffic.parking.cars.length, 0);
});

test('ocupantes: bajan del coche, entran, vuelven y el coche se va con ellos', () => {
  const { grid, put } = town();
  const b = put(22, 20, 'commercial_super', { lot: 1 });
  const traffic = new Traffic();
  traffic.update(grid, 1 / 30, 0, 0.3);
  const { parking } = traffic;
  const def = CONFIG.BUILDINGS[b.id];
  const job = pixelJob(b, def, 0.3, seasonState(45, 0.5).look, 4);
  job.params.live = { w: def.size, h: def.size };
  const lot = new LotLife(renderPixelJob(job).life);
  Object.assign(lot, { gx: 22, gy: 20 });
  assert.ok(lot.life.bays.length > 4);
  const car = parking.cars[0];
  Object.assign(car, { crew: 'arrive', since: parking.time });
  const [wait] = parking.waiting('22,20');
  assert.equal(wait, car);
  const riders = parking.riders(car, 1);
  riders.forEach((r) => { r.look = {}; lot.visit(r, r.look, r.px - 22, r.py - 20); });
  parking.handOver(car, riders);
  let inside = false;
  let t = 0;
  for (; t < 100 && car.state === 'parked'; t += 1 / 30) {
    traffic.update(grid, 1 / 30, 0, 0.3);
    lot.update(1 / 30, 0.3);
    if (lot.people.some((p) => p.agent === riders[0] && p.state === 'in')) inside = true;
  }
  assert.ok(inside, 'entra en el edificio');
  assert.equal(car.state, 'out');
  assert.ok(!lot.people.some((p) => p.agent === riders[0]), 'ya no queda nadie en la parcela');
  assert.ok(t > 3, 'no se va antes de tiempo');
});

test('aparcamiento: un coche queda detrás de los contenedores que tiene delante, y entero donde nada le tapa', () => {
  const def = CONFIG.BUILDINGS.industrial_mass;
  const job = pixelJob({ id: def.id, size: 5, w: 5, h: 5, level: 1, rotation: 0, variant: 0, access: 'f' }, def, 0.4, seasonState(200).look, 4, { gx: 0, gy: 0 });
  Object.assign(job.params, { lot: 1, live: { w: 5, h: 5 } });
  const { life } = renderPixelJob(job);
  const seen = (px) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) n++; return n; };
  const look = (u, v, dir) => {
    const o = renderAgent({ kind: 'car', type: 'taxi', color: '#f2c230', dir, state: 'parked' }, false, seasonState(200).look, 4);
    const e = { px: { data: o.canvas.data, w: o.canvas.pw, h: o.canvas.ph }, ox: o.ox, oy: o.oy, S: o.S };
    const cut = cutByLot(e, { X: (u - v) * 16, Y: (u + v) * 8, dir }, life);
    return cut ? seen(cut) / seen(e.px.data) : 1;
  };
  assert.ok(look(4, 0.7, 1) < 0.75, 'en el pasillo, tras los contenedores: ' + look(4, 0.7, 1));
  assert.ok(look(4.95, 2.35, 2) > 0.97, 'en la puerta se ve entero: ' + look(4.95, 2.35, 2));
});
