import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, designOf } from '../js/game/config.js';
import { renderHouse } from '../js/engine/pixel/house-mesh.js';
import { seasonLook } from '../js/game/calendar.js';

const SUMMER = { ...seasonLook(0.2), snow: 0 };
const WINTER = { ...seasonLook(0.9), snow: 1 };

function house(id, over = {}) {
  const def = CONFIG.BUILDINGS[id];
  return renderHouse({
    w: def.size, design: designOf(def, over.variant || 0), lot: over.lot || 0, floors: def.floors[0],
    floorPx: def.floorPx, level: over.level || 1, rotation: 0, night: false, wear: 0, closed: false,
    suspended: false, season: SUMMER, seed: 7, ...over,
  });
}
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

test('las casas se dibujan sin recortes y de forma determinista', () => {
  for (const id of ['residential_tiny', 'residential_low']) {
    const a = house(id);
    assert.ok(a.body.opaqueCount() > 100 && a.ground.opaqueCount() > 100);
    assert.ok(same(a.comp, house(id).comp), 'misma entrada, mismo resultado');
  }
});

test('diseños, lotes, noche, nieve y nivel cambian el dibujo', () => {
  const id = 'residential_low';
  const base = house(id);
  assert.ok(!same(base.body, house(id, { variant: 1 }).body), 'otro diseño');
  assert.ok(!same(base.ground, house(id, { lot: 2 }).ground), 'otro lote');
  assert.ok(!same(base.body, house(id, { night: true }).body), 'noche');
  assert.ok(!same(base.body, house(id, { season: WINTER }).body), 'nieve');
  assert.ok(!same(base.body, house(id, { closed: true }).body), 'cerrada');
  const height = (h) => h.oy - h.body.topRow(); // cada nivel tiene su lienzo: se mide desde el suelo
  assert.ok(height(house(id, { level: 3, floors: 4 })) > height(base), 'el nivel sube la altura');
});

test('cada nivel suma detalles: a igual número de pisos el dibujo es distinto y más rico', () => {
  for (const id of ['residential_tiny', 'residential_low']) {
    for (let variant = 0; variant < 6; variant++) {
      const at = (level) => house(id, { variant, level, floors: CONFIG.BUILDINGS[id].floors[0] }).comp;
      assert.ok(!same(at(1), at(2)), id + ' ' + variant + ': el nivel 2 se distingue del 1');
      assert.ok(!same(at(2), at(3)), id + ' ' + variant + ': el nivel 3 se distingue del 2');
      assert.ok(house(id, { variant, level: 3, floors: CONFIG.BUILDINGS[id].floors[0] }).body.opaqueCount() > house(id, { variant, level: 1, floors: CONFIG.BUILDINGS[id].floors[0] }).body.opaqueCount(), id + ' ' + variant + ': el nivel 3 es más elaborado');
    }
  }
});

test('las casas mantienen la silueta en las tres densidades y ganan detalle fino', () => {
  for (const id of ['residential_tiny', 'residential_low']) {
    const a = house(id, { level: 2, S: 1 });
    const b = house(id, { level: 2, S: 2 });
    const c = house(id, { level: 2, S: 4 });
    assert.equal(b.comp.pw, a.comp.pw * 2);
    assert.equal(c.comp.ph, a.comp.ph * 4);
    // la altura lógica del edificio no cambia con la densidad
    // (al reducir, un remate de menos de un píxel puede perderse)
    assert.ok(Math.abs(b.body.topRow() - a.body.topRow()) <= 1);
    assert.ok(Math.abs(c.body.topRow() - a.body.topRow()) <= 1);
    // y el dibujo no se limita a escalar píxeles: hay más variación de color
    let [rich, all] = [0, 0]; // de cada bloque de 4×4, cuántos llevan dibujo dentro
    const { data, pw, ph } = c.body;
    for (let y = 0; y < ph; y += 4) for (let x = 0; x < pw; x += 4) {
      const tones = new Set();
      for (let q = 0; q < 16; q++) { const i = ((y + (q >> 2)) * pw + x + (q & 3)) * 4; if (data[i + 3]) tones.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]); }
      if (tones.size) { all++; if (tones.size > 2) rich++; }
    }
    assert.ok(rich > all * 0.6, `más detalle a mayor densidad: ${rich} de ${all}`);
  }
});
