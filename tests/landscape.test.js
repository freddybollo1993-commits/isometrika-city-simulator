import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../js/game/grid.js';
import { WILD_KINDS, sways } from '../js/engine/pixel/landscape.js';
import { renderWildTree } from '../js/engine/pixel/nature-mesh.js';
import { grassPatch, grassTones, wildness } from '../js/engine/pixel/ground-hd.js';

const SUMMER = { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
const decos = (grid) => grid.tiles.flat().map((t) => t.deco);

test('paisaje: cada especie en su terreno, con bosques y claros', () => {
  const grid = new Grid();
  const all = grid.tiles.flat();
  const used = new Set(decos(grid).filter(Boolean));
  for (const kind of used) assert.ok(WILD_KINDS.includes(kind), kind);
  assert.ok(used.size >= 14, `variedad: ${used.size}`);
  for (const t of all) {
    if (['palm', 'boat', 'parasol', 'driftwood'].includes(t.deco)) assert.equal(t.terrain, 'sand');
    if (['searock', 'buoy'].includes(t.deco)) assert.equal(t.terrain, 'water');
    if (['oak', 'pine', 'pond', 'flowers'].includes(t.deco)) assert.equal(t.terrain, 'grass');
  }
  const count = decos(grid).filter(Boolean).length;
  assert.ok(count > 400 && count < 1100, `ni pelado ni atascado: ${count}`);
  const land = all.filter((t) => t.terrain === 'grass');
  const share = (list) => list.filter((t) => t.deco).length / list.length;
  const w = (t) => wildness(t.gx + 0.5, t.gy + 0.5);
  assert.ok(share(land.filter((t) => w(t) > 0.6)) > share(land.filter((t) => w(t) < 0.5)) * 3, 'los árboles se agrupan');
});

test('paisaje: es el mismo al recargar y cambia con la ciudad', () => {
  const a = new Grid();
  a.newWorldSeed();
  const b = new Grid();
  b.deserialize(JSON.parse(JSON.stringify(a.serialize())));
  assert.deepEqual(decos(b), decos(a));
  const c = new Grid();
  c.newWorldSeed();
  assert.notDeepEqual(decos(c), decos(a));
});

test('paisaje: todas las especies se dibujan a cualquier densidad sin cortarse', () => {
  for (let kind = 6; kind < WILD_KINDS.length; kind++) {
    for (const S of [1, 2, 4]) {
      const out = renderWildTree({ S, kind, season: SUMMER, seed: 101 });
      const painted = [out.body, out.ground].some((l) => l.data.some((v, i) => i % 4 === 3 && v > 0));
      assert.ok(painted, `${WILD_KINDS[kind]} a densidad ${S}`);
      assert.ok(out.body.topRow() >= 1, `${WILD_KINDS[kind]} no se corta por arriba`);
    }
  }
  assert.ok(sways(WILD_KINDS.indexOf('palm')) && !sways(WILD_KINDS.indexOf('boat')));
});

test('césped: las parcelas no llevan calvas de tierra; el campo abierto sí', () => {
  const lawn = [127, 192, 130, 255];
  const some = (wild) => {
    const tones = grassTones(lawn, wild);
    for (let u = 0; u < 60; u += 0.4) for (let v = 0; v < 60; v += 0.4) if (grassPatch(tones, u, v).bare) return true;
    return false;
  };
  assert.ok(some(true));
  assert.ok(!some(false));
});
