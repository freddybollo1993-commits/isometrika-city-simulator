import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity, autoPlayer, runDays } from './helpers/headless-city.js';
import { Squads } from '../js/engine/squads.js';
import { squadArt, squadKey } from '../js/engine/pixel/squad-art.js';
import { CreatureActors, creatureJobs } from '../js/engine/creatures.js';
import { Dangers } from '../js/engine/dangers.js';
import { renderShip, SHIPS } from '../js/engine/pixel/ship-art.js';
import { alienCard, alienNews } from '../js/game/alien-card.js';
import { ALIENS } from '../js/game/aliens.js';
import { Collection, SHIP_NAMES } from '../js/game/collection.js';

const DAY = 40; // segundos

function town() {
  const c = createCity({ seed: 7, aliens: true });
  c.sim.aliens.enabled = false;
  runDays(c.sim, 50, (s) => autoPlayer(s, c.grid, c.center));
  c.sim.economy.ledger.balances.state = 50000;
  c.sim.aliens.enabled = true;
  return c;
}

/** Recorre una visita entera como lo hace el juego: reglas, actores y equipos, fotograma a fotograma. */
function watch({ ship = 'saucer', hit = null, curfew = false } = {}) {
  const { sim, grid } = town();
  const a = sim.aliens;
  const [squads, actors, dangers] = [new Squads(), new CreatureActors(), new Dangers()];
  a._arrive(sim.day, 3);
  a.visit.ship = ship;
  a.clock = sim.day;
  const start = sim.day;
  Object.defineProperty(sim, 'now', { configurable: true, get: () => at });
  let at = start + 0.5;
  const seen = { units: new Set(), art: new Map(), sounds: new Set(), kinds: new Set(), sights: 0, ships: [], jobs: new Map(), sky: 0 };
  if (curfew) a.curfew(true);
  if (hit !== null) {
    a.travel = () => ({ from: null, days: 0.6, place: 'x' });
    a.odds = () => ({ base: 0, parts: [], total: hit ? 101 : -1 });
  }
  let asked = false;
  for (const dt = 0.1; at < start + 2.5; at += dt / DAY) {
    a.arrivals();
    if (hit !== null && !asked && at > start + 1.1) { asked = true; assert.ok(a.intercept().ok); }
    const list = actors.update(dt, { grid, threats: sim.threats, crisis: sim.crisis, remains: sim.remains, aliens: a, now: at, daySeconds: DAY });
    for (const q of list.filter((v) => v.ship)) { seen.ships.push(q); for (const j of creatureJobs(q, true, 2)) seen.jobs.set(j.key, j.params); }
    for (const q of dangers.update(dt, { grid, sim, actors: actors.actors.values() })) seen.kinds.add(q.kind);
    if (dangers.sights.length) seen.sights++;
    const out = squads.update(dt, { grid, crisis: sim.crisis, threats: sim.threats, actors: actors.actors, dangers, aliens: a, now: at, night: at % 1 > 0.56, daySeconds: DAY });
    for (const u of out.units) {
      assert.ok(Number.isFinite(u.x) && Number.isFinite(u.y) && u.alpha >= 0 && u.alpha <= 1, `${u.id} ${u.x} ${u.y} ${u.alpha}`);
      seen.units.add(u.id.replace(/:.*(,|\d).*$/, ''));
      seen.art.set(squadKey(u.art, true, 4), u.art);
    }
    for (const d of out.dots) assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y));
    for (const s of out.sounds) { assert.ok(Number.isFinite(s.x)); seen.sounds.add(s.name); }
  }
  return { sim, a, seen };
}

for (const ship of Object.keys({ saucer: 1, scrap: 1 })) {
  test(`visita del ${ship}: sube gente por el rayo, queda la marca y todo se puede dibujar`, () => {
    const { a, seen } = watch({ ship });
    const kinds = new Set([...seen.art.values()].map((q) => q.kind));
    for (const k of ['umbra', 'pool', 'beam', 'mark']) assert.ok(kinds.has(k), k);
    assert.ok([...seen.art.values()].some((q) => q.act === 'float'), 'alguien flota');
    assert.equal([...seen.art.values()].some((q) => q.kind === 'car' && q.air), ship === 'scrap');
    assert.ok(seen.kinds.has('ufo') && seen.sights > 100 && seen.sounds.has('beam') && seen.sounds.has('ufo'));
    assert.ok(seen.ships.every((s) => Number.isFinite(s.lift) && s.lift >= 0));
    assert.ok(seen.jobs.size <= SHIPS[ship].frames * 2 + 4, 'pocas imágenes por nave');
    assert.ok(a.marks.length > 0);
    for (const art of seen.art.values()) { const e = squadArt(art, true, 2); assert.ok(e.w > 0 && e.data.some((v) => v), JSON.stringify(art)); }
  });
}

test('derribo: llega el camión, sale el misil, estalla y caen los restos', () => {
  const { sim, seen } = watch({ hit: true });
  const types = new Set([...seen.art.values()].map((q) => q.type));
  assert.ok(types.has('sam') && types.has('samup'));
  for (const s of ['missile', 'blast']) assert.ok(seen.sounds.has(s), s);
  assert.ok(seen.sounds.has('collapse') || seen.sounds.has('splash'));
  assert.ok(seen.kinds.has('fall'));
  assert.ok(seen.ships.some((s) => s.kind === 'saucerF'), 'cae inclinada y sin luces');
  assert.equal(sim.remains.list.length, 1);
});

test('fallo: el misil pasa de largo y la nave sigue', () => {
  const { sim, a, seen } = watch({ hit: false });
  assert.ok(seen.sounds.has('missile') && seen.sounds.has('blast') && !seen.sounds.has('collapse'));
  assert.equal(sim.remains.list.length, 0);
  assert.ok(a.angry);
});

test('partida que se abre con el misil en el aire o la nave cayendo: nada falla', () => {
  for (const state of ['shot', 'down']) {
    const { sim, grid } = town();
    const a = sim.aliens;
    a._arrive(sim.day - 1, 3);
    a.visit.night = 1;
    a._nightfall(2);
    const now = sim.day + 0.7;
    const s = a.visit.stops[0];
    a.visit.team = { from: null, sent: now - 0.5, eta: now - 0.01, wait: false, cost: 1900, spent: true };
    if (state === 'shot') a.visit.shot = { at: now, to: now + 0.03, hit: true, x: s.x, y: s.y, land: s };
    else a.visit.down = { x0: s.x, y0: s.y, x: s.x, y: s.y, from: now, at: now + 0.06 };
    const squads = new Squads();
    for (let i = 0; i < 20; i++) {
      const out = squads.update(0.05, { grid, crisis: sim.crisis, threats: sim.threats, actors: new Map(), aliens: a, now: now + i * 0.001, night: true, daySeconds: DAY });
      assert.ok(out.units.some((u) => u.id === 'sam'), state);
    }
  }
});

test('naves: cada una tiene su imagen entera y derribada', () => {
  for (const kind of Object.keys(SHIPS)) assert.ok(renderShip({ kind, frame: 0, night: false, S: 1 }).canvas.opaqueCount() > 400, kind);
});

test('ficha: en cada fase ofrece lo que toca y los porcentajes cuadran', () => {
  const { sim } = town();
  const a = sim.aliens;
  const pay = () => ({ note: '', off: '' });
  a._arrive(sim.day + 2, 0);
  assert.equal(a.status(), null, 'sin radar nadie sabe que viene');
  a.visit.warned = 3;
  const html = alienCard(a, pay);
  for (const s of ['data-act="curfew"', 'data-act="intercept"', 'data-act="intercept-open"', `${a.odds().total} %`]) assert.ok(html.includes(s), s);
  assert.match(alienNews(a.status()), /^llega en/);
  assert.ok(a.intercept(true).ok);
  assert.ok(alienCard(a, pay).includes('data-act="hold"') && !alienCard(a, pay).includes('data-act="intercept"'));
  assert.ok(a.odds().total <= ALIENS.ODDS.max);
});

test('colección: las naves se descubren al llegar y sus restos, al derribarlas', () => {
  const box = new Map();
  const col = new Collection({ getItem: (k) => box.get(k) || null, setItem: (k, v) => box.set(k, v) });
  const aliens = { visit: { ship: 'saucer', night: 0 } };
  col.record({ tiles: [] }, null, null, null, aliens);
  assert.ok(!col.hasCreature('saucer'), 'de camino aún no se la ha visto');
  aliens.visit.night = 1;
  col.record({ tiles: [] }, null, null, { list: [{ kind: 'ufo_scrap' }] }, aliens);
  assert.ok(col.hasCreature('saucer') && col.hasCreature('scrapR'));
  assert.deepEqual(Object.keys(SHIP_NAMES).sort(), Object.keys(SHIPS).filter((k) => !k.endsWith('F')).sort());
});

test('una ciudad de 200 días con visitas: salen las cuentas y nadie se queda fuera para siempre', () => {
  const { sim, grid, center } = createCity({ seed: 11, aliens: true });
  let most = 0;
  runDays(sim, 200, (s) => { autoPlayer(s, grid, center); most = Math.max(most, s.aliens.gone.length); });
  const a = sim.aliens;
  assert.ok(a.visits >= 2 && a.visits <= 10, `${a.visits} visitas`);
  assert.ok(most >= 1 && most <= 12, `${most} fuera a la vez`);
  assert.ok(a.gone.every((g) => g.back > sim.day));
  assert.equal([...sim.citizens.citizens.values()].filter((c) => c.away).length, a.gone.length);
  assert.ok(sim.population > 40, `población ${sim.population}`);
});
