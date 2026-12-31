import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCreature, CREATURES, ACTIONS } from '../js/engine/pixel/creature-model.js';
import { CreatureActors, creatureJobs, octant, standBy, turnBy } from '../js/engine/creatures.js';
import { threatPieces, threatPiece } from '../js/engine/pixel/threat-art.js';
import { skyTint } from '../js/engine/pixel/pixel-buildings.js';
import { Collection } from '../js/game/collection.js';
import { Grid } from '../js/game/grid.js';

const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;
const pose = (over) => renderCreature({ kind: 'sea', heading: 1, action: 'idle', frame: 0, scale: 0.5, S: 1, ...over }).canvas;
const emptyGrid = () => {
  const g = new Grid(88);
  for (const row of g.tiles) for (const t of row) { t.deco = null; t.building = null; }
  return g;
};
const crisisAt = (over = {}) => ({ phase: 'active', stage: 4, size: 2, point: { gx: 44, gy: 59 }, creature: null, prep: { wall: 0 }, response: null, ...over });

test('criaturas: todas las acciones se dibujan, caben en su lienzo y son deterministas', () => {
  for (const kind of Object.keys(CREATURES)) {
    for (const action of Object.keys(ACTIONS)) {
      const c = pose({ kind, action, frame: 3 });
      assert.ok(c.opaqueCount() > 150, `${kind} ${action} se ve`);
      for (let x = 0; x < c.pw; x++) assert.ok(!c.isOpaquePhys(x, 0) && !c.isOpaquePhys(x, c.ph - 1), `${kind} ${action} no se corta arriba ni abajo`);
      for (let y = 0; y < c.ph; y++) assert.ok(!c.isOpaquePhys(0, y) && !c.isOpaquePhys(c.pw - 1, y), `${kind} ${action} no se corta a los lados`);
    }
    assert.ok(same(pose({ kind }), pose({ kind })), 'determinista');
  }
});

test('criaturas: cambian con el rumbo, el paso, la noche y el agua', () => {
  const base = pose();
  assert.ok(!same(base, pose({ heading: 5 })));
  assert.ok(!same(pose({ action: 'walk', frame: 0 }), pose({ action: 'walk', frame: 6 })));
  assert.ok(!same(base, pose({ night: true })));
  assert.ok(!same(base, pose({ sub: 0.5 })));
});

test('criaturas: rumbos y giros por el lado corto', () => {
  assert.equal(octant(1, 0), 0);
  assert.equal(octant(0, 1), 2);
  assert.equal(octant(-1, -1), 5);
  assert.equal(turnBy(7, 1), 2);
  assert.equal(turnBy(1, 7), -2);
});

test('criaturas: se plantan junto al edificio, no encima', () => {
  const grid = emptyGrid();
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    grid.tiles[40 + dy][40 + dx].building = { id: 'commercial_store', size: 2, isRoot: !dx && !dy, isChild: !!(dx || dy), rootGx: 40, rootGy: 40 };
  }
  const s = standBy(grid, 40.5, 40.5, 1.5, { x: 41, y: 60 });
  assert.ok(s.x < 40 || s.x > 42 || s.y < 40 || s.y > 42, 'fuera de su huella');
  assert.deepEqual(s.face, { x: 41, y: 41 });
});

test('la gran criatura acecha en el mar, sale andando y vuelve a hundirse', () => {
  const grid = emptyGrid();
  const actors = new CreatureActors();
  const run = (crisis, secs, each = () => {}) => {
    let list = [];
    for (let i = 0; i < secs * 30; i++) { list = actors.update(1 / 30, { grid, threats: { active: [] }, crisis, daySeconds: 10 }); if (list[0]) each(list[0]); }
    return list;
  };
  assert.equal(run(crisisAt({ phase: 'signs', stage: 1 }), 1).length, 0, 'sin avistamiento no se ve');
  assert.equal(run(crisisAt({ phase: 'signs', stage: 3 }), 2)[0].sub, 1, 'sumergida');
  let last = null;
  let jump = 0;
  const [out] = run(crisisAt({ creature: { x: 44.5, y: 50.5 } }), 60, (a) => {
    if (last) jump = Math.max(jump, Math.hypot(a.x - last.x, a.y - last.y));
    last = { x: a.x, y: a.y };
  });
  assert.equal(out.sub, 0, 'ya está en tierra');
  assert.ok(Math.hypot(out.x - 44.5, out.y - 50.5) < 0.2, 'llega a su sitio');
  assert.ok(jump < 0.12, `sin saltos (${jump.toFixed(3)})`);
  assert.equal(run(crisisAt({ phase: 'balance' }), 3).length, 1, 'se retira a la vista');
  assert.equal(run(crisisAt({ phase: 'balance' }), 40).length, 0, 'y desaparece bajo el agua');
});

test('criaturas: en pausa no se mueven y las imágenes se reutilizan', () => {
  const grid = emptyGrid();
  const actors = new CreatureActors();
  const world = { grid, threats: { active: [{ id: 1, type: 'beast', size: 2, x: 30.5, y: 30.5, origin: 'wild', daysFree: 2, health: 100, contaminated: [] }] }, crisis: null, daySeconds: 10 };
  actors.update(0.1, world);
  world.threats.active[0].x = 36.5;
  const [a] = actors.update(0, world);
  const x = a.x;
  actors.update(0, world);
  assert.equal(a.x, x);
  const jobs = creatureJobs(a, false, 4);
  assert.equal(jobs.length, 3);
  assert.equal(jobs[0].key, creatureJobs(a, false, 4)[0].key);
  world.threats.active = [];
  for (let i = 0; i < 90; i++) actors.update(1 / 30, world);
  assert.equal(actors.actors.size, 0, 'se desvanece al resolverse');
});

test('zonas de crisis: lodo por casilla, cerco completo y un tramo de dique por compra', () => {
  const threats = { active: [{ contaminated: ['5,5', '5,6'], quarantine: { gx: 5, gy: 5, radius: 2 } }], sim: { crisis: crisisAt({ prep: { wall: 2 } }) } };
  const list = threatPieces(threats);
  const n = (k) => list.filter((p) => p.kind === k).length;
  assert.equal(n('ooze'), 2);
  assert.deepEqual([n('barrierU'), n('barrierV'), n('corner')], [6, 6, 4]);
  const ring = list.filter((p) => ['barrierU', 'barrierV', 'corner'].includes(p.kind));
  assert.equal(new Set(ring.map((p) => `${p.x},${p.y}`)).size, 16, 'el cerco cierra sin huecos ni piezas cruzadas');
  assert.equal(n('dike'), 6);
  for (const k of ['ooze', 'barrierU', 'barrierV', 'corner', 'dike']) assert.ok(threatPiece(k, 0, 0, 2).canvas.opaqueCount() > 60, k);
});

test('cielo: el velo no da saltos a lo largo del día', () => {
  assert.equal(skyTint(0.4), null);
  assert.ok(skyTint(0.95).alpha > 0.25);
  let prev = 0;
  for (let p = 0.07; p < 1; p += 0.002) { const a = (skyTint(p) || { alpha: 0 }).alpha; assert.ok(Math.abs(a - prev) < 0.02, `salto en ${p.toFixed(3)}`); prev = a; }
  assert.ok(Math.abs(skyTint(0.001).alpha - skyTint(0.999).alpha) < 0.02, 'la medianoche enlaza con el día siguiente');
});

test('colección: las criaturas se descubren al aparecer y se recuerdan', () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) || null, setItem: (k, v) => box.set(k, v) };
  const col = new Collection(storage);
  col.record({ tiles: [] }, null, { active: [{ type: 'beast' }] });
  assert.ok(col.hasCreature('bear') && !col.hasCreature('sea'));
  assert.ok(new Collection(storage).hasCreature('bear'));
});

test('formas: la alfa, la infectada, la quimera y los restos tienen su dibujo y entran en la colección', async () => {
  const { kindOf, remainsKind } = await import('../js/engine/creatures.js');
  const { CREATURE_NAMES } = await import('../js/game/collection.js');
  for (const type of ['sea', 'beast', 'mutant', 'colossus', 'plague']) {
    const kinds = [kindOf({ type, form: 1 }), kindOf({ type, form: 3 }), remainsKind(type)];
    if (type !== 'plague') kinds.push(kindOf({ type: 'hybrid', look: type, form: 1 }));
    assert.equal(new Set(kinds).size, kinds.length);
    for (const k of kinds) assert.ok(CREATURES[k] && CREATURE_NAMES[k], k);
  }
  assert.equal(kindOf({ type: 'hybrid', look: 'chimera' }), 'chimera');
  assert.ok(CREATURES[remainsKind('chimera')]);
  assert.deepEqual(Object.keys(CREATURE_NAMES).sort(), Object.keys(CREATURES).sort());
});

test('luz propia: de noche los ojos suman luz con un tope; de día no', () => {
  const at = (night, kind = 'colossusA') => renderCreature({ kind, heading: 1, action: 'idle', frame: 0, scale: 1, S: 2, night });
  assert.equal(at(false).glow, null);
  const { glow } = at(true);
  assert.equal(glow.data.length, glow.w * glow.h * 4);
  let max = 0;
  for (let i = 0; i < glow.data.length; i += 4) max = Math.max(max, glow.data[i], glow.data[i + 1], glow.data[i + 2]);
  assert.ok(max > 60 && max < 240, `${max}`);
});

test('los restos no se ven hasta que la criatura vencida ha caído', () => {
  const grid = emptyGrid();
  const actors = new CreatureActors();
  const t = { id: 1, type: 'beast', size: 1, x: 40, y: 40, health: 100, form: 1, missions: [] };
  const threats = { active: [t], strikes: [], fled: [] };
  const remains = { list: [] };
  const go = (s) => { let out; for (let i = 0; i < s * 20; i++) out = actors.update(0.05, { grid, threats, crisis: null, remains, daySeconds: 40 }); return out.map((a) => a.id); };
  assert.deepEqual(go(2), ['t1']);
  threats.active = [];
  threats.strikes = [{ id: 1, threat: 1, team: 'armed', right: true, x: 40, y: 40, type: 'beast', size: 1 }];
  remains.list = [{ id: 1, kind: 'beast', size: 1, x: 40, y: 40 }];
  assert.deepEqual(go(3), ['t1'], 'aguanta mientras dura el asalto');
  threats.strikes[0].done = true;
  assert.ok(!go(0.3).includes('r1'));
  assert.deepEqual(go(3), ['r1']);
});
