import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer } from './helpers/headless-city.js';
import { openLocalD1 } from '../scripts/local-d1.js';
import { handle } from '../server/api.js';
import { CloudSync, pack, unpack } from '../js/game/cloud.js';
import { ActivityLog } from '../js/game/activity.js';
import { StorageManager } from '../js/game/storage.js';
import { cityStruggle, playerProfile, suggestedLevel, FEELS } from '../js/game/player-profile.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
globalThis.localStorage = memory();
const still = new Proxy({}, { get: () => () => {} });

/** Un dispositivo: juego sin pantalla conectado a la API de verdad con una base de datos en memoria. */
function device(db, { seed = 1 } = {}) {
  const store = memory();
  const net = { online: true, loseReply: false, calls: 0 };
  const game = { activity: new ActivityLog(store) };
  const start = () => {
    const { sim, grid, center } = createCity({ seed });
    game.simulation = sim;
    game.center = center;
    game.storage = new StorageManager(sim, grid, sim.research, sim.economy);
    game.storage.activity = game.activity;
  };
  start();
  game.adoptSave = (raw) => {
    const data = JSON.parse(raw);
    start();
    game.simulation.deserialize(data.simulation);
    game.activity.deserialize(data.activity);
  };
  const clock = { t: 1e12 };
  const cloud = new CloudSync(game, {
    store,
    now: () => clock.t,
    fetch: async (path, init) => {
      net.calls++;
      if (!net.online) throw new TypeError('sin red');
      const { keepalive, cache, ...rest } = init;
      const res = await handle(new Request(`http://localhost${path}`, rest), { DB: db });
      if (net.loseReply) { net.loseReply = false; throw new TypeError('cortado'); }
      return res;
    },
  });
  const play = (days) => {
    for (let i = 0; i < days; i++) {
      autoPlayer(game.simulation, game.simulation.grid, game.center);
      game.simulation.tick(still);
      game.activity.day(game.simulation, 10);
    }
  };
  return { game, cloud, net, clock, play };
}
const rows = async (db, sql) => (await db.prepare(sql).all()).results;
const api = (db, method, path, { code, body } = {}) => handle(new Request(`http://localhost/api/${path}`, {
  method, headers: code ? { Authorization: `Bearer ${code}` } : {}, body: body ? JSON.stringify(body) : undefined,
}), { DB: db });

test('la partida comprimida vuelve idéntica y ocupa mucho menos', async () => {
  const { game, play } = device(openLocalD1());
  play(20);
  const text = game.storage.snapshot() + 'ñ🏙️';
  const packed = await pack(text);
  assert.equal(await unpack(packed), text);
  assert.ok(packed.length < text.length / 2);
});

test('sin permiso del jugador no se envía ni se anota nada', async () => {
  const { game, cloud, net, play } = device(openLocalD1());
  play(12);
  cloud.afterSave();
  await cloud.sync();
  assert.equal(net.calls, 0);
  assert.equal(game.activity.queue.days.length, 0);
});

test('la partida, la ciudad y su actividad llegan a la base de datos', async () => {
  const db = openLocalD1();
  const a = device(db);
  await a.cloud.enable();
  a.play(20);
  assert.equal(await a.cloud.sync(), true);
  const [save] = await rows(db, 'SELECT * FROM saves');
  assert.equal(save.day, a.game.simulation.day);
  assert.equal(save.rev, 2);
  assert.equal(JSON.parse(await unpack(save.data)).simulation.day, a.game.simulation.day);
  const [city] = await rows(db, 'SELECT * FROM cities');
  assert.equal(city.difficulty, 'normal');
  assert.equal(JSON.parse(city.stats).days, 20);
  assert.equal(JSON.parse(city.stats).seconds, 200);
  assert.ok((await rows(db, 'SELECT * FROM city_days')).length >= 4);
  assert.equal(a.game.activity.queue.days.length, 0, 'lo enviado sale de la cola');
  const [player] = await rows(db, 'SELECT * FROM players');
  assert.ok(!JSON.stringify(player).includes(a.cloud.state.code), 'el código nunca se guarda en claro');
});

test('otro dispositivo sigue la partida con el código, sin pisar nada sin preguntar', async () => {
  const db = openLocalD1();
  const a = device(db);
  a.play(15);
  await a.cloud.enable();
  const b = device(db, { seed: 2 });
  b.play(3);
  await b.cloud.link(a.cloud.state.code.toLowerCase().replaceAll('-', ' '));
  assert.equal(b.cloud.conflict.day, 16);
  await b.cloud.sync();
  assert.equal((await rows(db, 'SELECT day FROM saves'))[0].day, 16, 'con el conflicto abierto no se sube la partida');
  await b.cloud.resolve('cloud');
  assert.equal(b.game.simulation.day, 16);
  assert.equal(b.game.activity.cityId, a.game.activity.cityId, 'es la misma ciudad en el registro');
  b.play(2);
  assert.equal(await b.cloud.sync(), true);

  // El primero vuelve con su partida antigua: se le avisa y, si elige la suya, sustituye a la otra
  a.play(1);
  assert.equal(await a.cloud.sync(), false);
  assert.equal(a.cloud.conflict.day, 18);
  assert.equal(await a.cloud.resolve('local'), true);
  assert.equal((await rows(db, 'SELECT day FROM saves'))[0].day, 17);
  assert.equal(a.cloud.conflict, null);
});

test('sin conexión no se pierde nada y una respuesta cortada no parece un conflicto', async () => {
  const db = openLocalD1();
  const a = device(db);
  await a.cloud.enable();
  a.net.online = false;
  a.play(10);
  assert.equal(await a.cloud.sync(), false);
  assert.ok(a.cloud.error);
  assert.ok(a.game.activity.queue.days.length > 0);
  a.net.online = true;
  a.net.loseReply = true;
  assert.equal(await a.cloud.sync(), false); // llegó al servidor, pero el juego no lo supo
  a.play(1);
  assert.equal(await a.cloud.sync(), true);
  assert.equal(a.cloud.conflict, null);
  assert.equal(a.game.activity.queue.days.length, 0);
  const b = a.cloud;
  a.net.loseReply = true;
  a.play(1);
  await b.sync();
  await b.check(); // al reabrir el juego
  assert.equal(b.conflict, null);
});

test('el autoguardado sube como mucho cada tres minutos y solo si la ciudad avanza', async () => {
  const a = device(openLocalD1());
  await a.cloud.enable();
  const calls = a.net.calls;
  a.play(1);
  assert.equal(a.cloud.afterSave(), null);
  a.clock.t += 4 * 60000;
  await a.cloud.afterSave();
  assert.equal(a.net.calls, calls + 1);
  a.clock.t += 4 * 60000;
  assert.equal(a.cloud.afterSave(), null, 'en pausa no gasta envíos');
  a.play(1);
  await a.cloud.afterSave({ leaving: true });
  assert.equal(a.net.calls, calls + 2, 'al salir del juego sube sin esperar');
});

test('nadie escribe en la ciudad de otro ni entra sin código, y los datos se acotan', async () => {
  const db = openLocalD1();
  const a = device(db);
  a.play(10);
  await a.cloud.enable();
  const id = a.game.activity.cityId;
  const { code } = await (await api(db, 'POST', 'player', { body: {} })).json();
  const before = await rows(db, 'SELECT * FROM city_days');
  const res = await api(db, 'POST', 'sync', { code, body: { cities: [{ id, day: 999 }], days: [{ cityId: id, day: 5, population: 9999 }], events: [{ cityId: id, type: 'crisis', at: 1 }] } });
  assert.equal(res.status, 200);
  assert.equal((await rows(db, 'SELECT day FROM cities'))[0].day, a.game.simulation.day);
  assert.deepEqual(await rows(db, 'SELECT * FROM city_days'), before);
  assert.equal((await rows(db, "SELECT * FROM events WHERE type = 'crisis'")).length, 0);

  assert.equal((await api(db, 'GET', 'me')).status, 401);
  assert.equal((await api(db, 'GET', 'save', { code: 'AAAA-AAAA-AAAA-AAAA' })).status, 401);
  assert.equal((await api(db, 'GET', 'admin/players', { code })).status, 403);
  assert.equal((await api(db, 'POST', 'sync', { code, body: { cities: [{ id: "x'; DROP" }] } })).status, 400);
  assert.equal((await api(db, 'POST', 'sync', { code, body: { relleno: 'x'.repeat(1_000_001) } })).status, 413);
  await api(db, 'POST', 'sync', { code, body: { name: `${'<b>'.repeat(20)}`, cities: [{ id: 'ciudad-rara', difficulty: 'dios', day: 'NaN', happiness: 900, stats: { days: '9', ['x'.repeat(50)]: 1, peak: 1e99 } }] } });
  const [odd] = await rows(db, "SELECT * FROM cities WHERE id = 'ciudad-rara'");
  assert.equal(odd.difficulty, 'normal');
  assert.equal(odd.happiness, 100);
  assert.equal((await handle(new Request('http://localhost/api/health'), {})).status, 503);
});

test('el panel es solo del administrador y borrar los datos no deja rastro', async () => {
  const db = openLocalD1();
  const a = device(db);
  await a.cloud.enable();
  a.play(30);
  await a.cloud.rename('Alcalde');
  db.exec('UPDATE players SET admin = 1');
  const { code, number } = a.cloud.state;
  const data = await (await api(db, 'GET', 'admin/players', { code })).json();
  assert.equal(data.players[0].name, 'Alcalde');
  assert.equal(data.players[0].cities[0].stats.days, 30);
  assert.ok(playerProfile(data.players[0]).score >= 0);
  const detail = await (await api(db, 'GET', `admin/player?id=${number}`, { code })).json();
  assert.ok(detail.cities[0].days.length >= 6);
  assert.ok(detail.cities[0].events.length > 0);
  await a.cloud.erase();
  for (const t of ['players', 'saves', 'cities', 'city_days', 'events']) assert.equal((await rows(db, `SELECT COUNT(*) AS n FROM ${t}`))[0].n, 0, t);
  assert.equal(a.cloud.enabled, false);
});

test('el índice separa a quien va sobrado de quien se atasca', () => {
  const city = (stats, population = 100) => ({ population, difficulty: 'normal', stats: { days: 60, peak: 100, ...stats } });
  assert.equal(cityStruggle(city({ days: 3 })).feel, FEELS.unknown);
  assert.equal(cityStruggle(city({ broke: 2, lack: 10 })).feel, FEELS.easy);
  assert.equal(cityStruggle(city({ broke: 15, unhappy: 20, overdue: 20, crisis: 'overwhelmed' })).feel, FEELS.balanced);
  assert.equal(cityStruggle(city({ broke: 45, unhappy: 40, shrunk: 40, crisis: 'overwhelmed' }, 30)).feel, FEELS.stuck);
  const ghost = cityStruggle(city({ peak: 12, unhappy: 20, jobless: 40, shrunk: 30, crisis: 'overwhelmed' }, 0));
  assert.ok(ghost.score >= 60, 'una ciudad que se queda vacía no puede contar como equilibrada');
  assert.equal(cityStruggle({ ...city({ broke: 6, unhappy: 6, crisis: 'overwhelmed', shrunk: 10, overdue: 15 }), stateFunds: 5000 }).feel, FEELS.balanced);
  assert.notEqual(cityStruggle({ ...city({ broke: 15, unhappy: 20, overdue: 20, crisis: 'overwhelmed' }), stateFunds: -18000 }).feel, FEELS.balanced, 'recién arruinado');
  assert.notEqual(cityStruggle(city({ peak: 12 }, 12)).feel, FEELS.easy, 'sin crecer no se va sobrado');
  assert.equal(suggestedLevel('normal', FEELS.easy), 'hard');
  assert.equal(suggestedLevel('easy', FEELS.stuck), 'easy');
  assert.equal(suggestedLevel('hard', FEELS.stuck), 'normal');
});

test('fundar otra ciudad conserva el registro de la anterior', async () => {
  const db = openLocalD1();
  const a = device(db);
  await a.cloud.enable();
  a.play(9);
  a.game.activity.closeCity(a.game.simulation);
  a.game.activity.newCity();
  a.play(1);
  await a.cloud.sync();
  const cities = await rows(db, 'SELECT id, stats FROM cities ORDER BY rowid');
  assert.deepEqual(cities.map((c) => JSON.parse(c.stats).days), [9, 1]);
});

test('el informe de un tester llega entero a la base de datos', async () => {
  const db = openLocalD1();
  const a = device(db);
  await a.cloud.enable();
  a.play(5);
  const words = 'No puedo reabrir la tienda. '.repeat(15).trim();
  a.game.activity.report(a.game.simulation, words);
  assert.equal(await a.cloud.sync(), true);
  const [e] = await rows(db, "SELECT * FROM events WHERE type = 'informe'");
  assert.equal(e.detail, words);
  assert.equal(e.day, a.game.simulation.day);
});
