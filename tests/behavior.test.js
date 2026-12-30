import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/game/config.js';
import { pixelJob, renderPixelJob, seasonState } from '../js/engine/pixel/pixel-buildings.js';
import { LotLife } from '../js/engine/city-life.js';
import { ACTS, EMOTES } from '../js/engine/pixel/people-art.js';
import { weigh, choose, meeting, partOf, stopBy, carryOut } from '../js/engine/behavior.js';
import { isShut, hoursText, clockText } from '../js/game/hours.js';
import { LightMap, sideOf, litPixels, beamsOf } from '../js/engine/street-light.js';
import { Traffic } from '../js/engine/traffic.js';

const rng = (seed = 7) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
const look = seasonState(45, 0.5).look;
const lifeOf = (id, time = 0.3) => {
  const def = CONFIG.BUILDINGS[id];
  const job = pixelJob({ id, gx: 3, gy: 4, size: def.size, level: 2, variant: 0, rotation: 0 }, def, time, look, 4);
  job.params.live = { w: def.size, h: def.size };
  return renderPixelJob(job);
};
const run = (lot, secs, hour, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 30) { lot.update(1 / 30, hour); each(lot); } };
const base = { kind: 'plaza', role: 'guest', part: 'day', spot: 'open', company: 0, snow: 0, recent: [], does: ['photo', 'phone'], work: ['hammer'], sits: ['sit'] };

test('reglas: el gesto depende del sitio, la hora, el tiempo y la compañía', () => {
  const top = (c) => Object.entries(weigh({ ...base, ...c })).sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(top({ kind: 'shop', spot: 'wall', does: [] }), 'peek');
  assert.equal(top({ snow: 0.8, does: [] }), 'shiver');
  assert.equal(top({ spot: 'court', does: [] }), 'clap');
  assert.equal(top({ role: 'staff', last: 'hammer', work: [] }), 'sweat');
  assert.ok(!weigh({ ...base, company: 0 }).laugh && weigh({ ...base, company: 1 }).laugh);
  assert.ok(weigh({ ...base, part: 'night' }).yawn && !weigh(base).yawn);
  assert.ok(weigh({ ...base, recent: ['photo'] }).photo < weigh(base).photo * 0.2, 'no se repite');
  assert.equal(partOf(0.05, false), 'morning');
  assert.equal(partOf(0.05, true), 'night');
});

test('reglas: todos los gestos y bocadillos existen', () => {
  const acts = new Set();
  const r = rng(3);
  for (const role of ['guest', 'staff', 'vendor', 'sitter']) for (const part of ['morning', 'day', 'dusk', 'night']) for (const spot of ['door', 'wall', 'kerb', 'court', 'open']) for (const kind of ['shop', 'plaza', 'terminal', 'hospital', 'house', 'office', 'boulevard']) {
    for (const extra of [{}, { child: true, company: 1 }, { old: true, snow: 0.6 }, { last: 'weld', carry: 'case', show: true }]) {
      const c = { ...base, role, part, spot, kind, sit: role === 'sitter', ...extra };
      Object.keys(weigh(c)).forEach((a) => acts.add(a));
      const m = meeting({ role }, { role: 'staff', child: extra.child }, c, r);
      m.beats.forEach(([a, b, s, say]) => { acts.add(a); acts.add(b); assert.ok(s > 0); if (say) assert.ok(EMOTES.includes(say) || say === 'talk', say); });
    }
  }
  for (const a of acts) assert.ok(ACTS[a], a);
  assert.ok(acts.size > 25, String(acts.size));
  assert.equal(choose({ a: 1 }, () => 0.99), 'a');
});

test('vida: cada persona encadena gestos distintos y nadie repite el mismo sin parar', () => {
  for (const id of ['commercial_store', 'deco_plaza', 'industrial_mass']) {
    const lot = new LotLife(lifeOf(id).life, rng(5));
    const seen = new Map();
    run(lot, 60, 0.3, () => lot.people.forEach((p) => { if (!seen.has(p.id)) seen.set(p.id, { n: 0, acts: new Set() }); const q = seen.get(p.id); q.n++; q.acts.add(p.act); }));
    const long = [...seen.values()].filter((q) => q.n > 1000);
    assert.ok(long.length && long.every((q) => q.acts.size >= 4), `${id}: ${long.map((q) => q.acts.size)}`);
  }
});

test('horarios: los comercios de día cierran de noche y los servicios no', () => {
  assert.ok(!isShut('commercial_store', 0.3) && isShut('commercial_store', 0.6) && isShut('commercial_store', 0.01));
  assert.ok(!isShut('commercial_store', 0.6, { variant: 3 }), 'el kiosco sigue abierto');
  assert.ok(!isShut('service_hospital', 0.9) && !isShut('residential_low', 0.9));
  assert.ok(!isShut('commercial_gastronomy', 0.7) && isShut('commercial_gastronomy', 0.97));
  assert.equal(hoursText('residential_low', 0.6), null);
  assert.ok(!hoursText('commercial_market', 0.6).open && hoursText('service_police', 0.6).open);
  assert.equal(clockText(0.5), '18:00');
});

test('horarios: al anochecer el último echa la llave, la tienda se vacía y nadie más entra', () => {
  const lot = new LotLife(lifeOf('commercial_store').life, rng(4));
  run(lot, 5, 0.3);
  lot.adopt(lifeOf('commercial_store', 0.55).life);
  const acts = new Set();
  run(lot, 45, 0.55, () => lot.people.forEach((p) => acts.add(p.act)));
  assert.ok(acts.has('lock'), [...acts].join());
  assert.equal(lot.people.length, 0);
});

const town = () => {
  const tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ building: null })));
  for (let x = 0; x < 20; x += 2) tiles[6][x].building = { id: 'road', isRoot: true, roadMask: x === 0 ? 2 : x === 18 ? 8 : 10 };
  return { size: 20, tiles, getTile: (x, y) => (tiles[y] && tiles[y][x]) || null };
};

test('calle: un peatón entra en el local, sale con su compra y sigue por la misma acera', () => {
  const lot = new LotLife(lifeOf('commercial_store').life, rng(6));
  [lot.gx, lot.gy] = [4, 4]; // la calle pasa por debajo (y = 6..8)
  const a = { kind: 'walker', type: 'man', px: 5, py: 6.16, inside: null };
  const p = lot.visit(a, { seed: 3, shirt: '#d9542c' }, 1, 2.16);
  assert.equal(a.inside, lot);
  let wasIn = false;
  run(lot, 60, 0.3, () => { wasIn = wasIn || p.state === 'in'; });
  assert.ok(wasIn, 'no llegó a entrar');
  assert.equal(a.inside, null);
  assert.ok(a.nextStop > 0 && !lot.people.includes(p));
});

test('calle: quien sale de un edificio aparece en la acera de al lado', () => {
  const grid = town();
  const t = new Traffic();
  t.goal = 5;
  const lot = {};
  const a = t.join(grid, 5, 5.9, { shirt: '#fff' }, 'k', lot);
  assert.ok(a && Math.abs(a.py - 6.16) < 0.05 && Math.abs(a.px - 5) < 0.2, JSON.stringify([a && a.px, a && a.py]));
  const was = a.px;
  t.update(grid, 0.5, 0);
  assert.equal(a.px, was); // dentro: no se mueve
  a.inside = null;
  t.update(grid, 0.5, 0);
  assert.notEqual(a.px, was);
  assert.equal(t.join(grid, 5, 1, {}, 'k', lot), null, 'sin calle al lado');
});

test('calle: no se entra donde está cerrado y los perros se quedan fuera', () => {
  const r = rng(8);
  const tries = (w, lot) => Array.from({ length: 400 }, () => stopBy(w, lot, r));
  assert.ok(tries({ type: 'man' }, { kind: 'shop', night: false, part: 'day' }).filter((m) => m === 'in').length > 60);
  const shut = tries({ type: 'man' }, { kind: 'shop', night: true, shut: true, part: 'night' });
  assert.ok(!shut.includes('in') && shut.includes('look'));
  assert.ok(!tries({ type: 'dog' }, { kind: 'shop', night: false, part: 'day' }).includes('in'));
  assert.ok(['bag', undefined].includes(carryOut('shop', r)));
});

test('luz: ilumina el lado de la farola, se apaga con la distancia y los faros solo alumbran delante', () => {
  const m = new LightMap();
  m.add({ x: 0, y: 0, power: 1, reach: 2.4, color: [255, 214, 140] });
  const right = m.at(-14, 0); // la farola queda a su derecha
  assert.ok(right && sideOf(right) === 'r' && right.level > 0.3);
  assert.equal(sideOf(m.at(14, 0)), 'l');
  assert.equal(sideOf(m.at(0, 8)), 'b');
  assert.equal(m.at(200, 0), null);
  const beams = beamsOf([{ kind: 'car', dir: 0, px: 0, py: 0 }]);
  assert.ok(m.at(1e4, 0, beams) === null);
  const far = new LightMap();
  const [ahead, behind] = [[1.5, 0], [-1.5, 0]].map(([u, v]) => far.at((u - v) * 16, (u + v) * 8, beams));
  assert.ok(ahead && !behind);
  const px = new Uint8ClampedArray(8 * 8 * 4).fill(255);
  const lit = litPixels(px, 8, 8, 'l');
  assert.ok(lit[3] > lit[7 * 4 + 3]);
});

test('luz: de noche los edificios apuntan dónde alumbran; de día no', () => {
  const out = lifeOf('residential_low', 0.7);
  assert.ok(out.glow && out.glow.lights.length > 0);
  out.glow.lights.forEach((l) => assert.ok(l.length === 7 && l.every(Number.isFinite)));
  assert.ok(!lifeOf('residential_low', 0.3).glow);
});
