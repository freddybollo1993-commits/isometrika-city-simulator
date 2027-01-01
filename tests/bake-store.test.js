import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BakeStore, doomed, fingerprint, pack, unpack } from '../js/engine/pixel/bake-store.js';
import { pixelJob, pixelKey, plainTwin, renderPixelJob, seasonState } from '../js/engine/pixel/pixel-buildings.js';
import { CONFIG } from '../js/game/config.js';

const { look } = seasonState(45, 0.35);
const house = (gx, more = {}) => pixelJob({ id: 'residential_low', gx, gy: 7, size: 1, level: 2, variant: 1, rotation: 0, ...more }, CONFIG.BUILDINGS.residential_low, 0.35, look, 2);

test('la huella de un encargo cambia con cualquier cosa que cambie el dibujo, y solo con eso', () => {
  const base = fingerprint(house(3).params);
  assert.equal(fingerprint(structuredClone(house(3).params)), base, 'mismo encargo, misma huella');
  const { S, ...rest } = house(3).params;
  assert.equal(fingerprint({ ...rest, S }), base, 'da igual el orden de las claves');
  for (const other of [house(4), house(3, { level: 3 }), house(3, { burnt: true }), house(3, { wear: 0.5 })]) assert.notEqual(fingerprint(other.params), base);
  const all = new Set();
  for (let gx = 0; gx < 60; gx++) for (let level = 1; level < 4; level++) for (let variant = 0; variant < 4; variant++) all.add(fingerprint(house(gx, { level, variant }).params));
  assert.equal(all.size, 720, 'ninguna se repite');
  assert.notEqual(fingerprint({ d: Uint8Array.of(1, 2, 3) }), fingerprint({ d: Uint8Array.of(1, 3, 2) }), 'el mapa también cuenta');
  assert.notEqual(fingerprint([1, [2]]), fingerprint([[1], 2]));
  assert.notEqual(fingerprint({ a: 0.1 }), fingerprint({ a: 0.2 }));
});

test('un dibujo guardado vuelve idéntico', () => {
  const { params, kind } = house(5);
  const out = renderPixelJob({ kind, params });
  const shared = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const msg = { id: 7, body: { w: out.body.pw, buf: out.body.data.buffer.slice(0) }, emitters: out.emitters, life: null, glow: undefined, list: [shared, shared.subarray(2, 5)], f: Float32Array.of(0.5, 2) };
  const { shape, bytes } = pack(msg);
  const back = unpack(structuredClone(shape), bytes.buffer.slice(0));
  assert.deepEqual(back.msg, msg);
  assert.equal(new Set(back.moved).size, back.moved.length, 'cada búfer se transfiere una sola vez');
  assert.equal(back.msg.list[0].buffer, back.msg.list[1].buffer);
});

test('se borran los dibujos de otras versiones y, si no caben, los menos usados', () => {
  const items = [['v1/a', 5, 9], ['v2/a', 40, 1], ['v2/b', 40, 3], ['v2/c', 40, 2]].map(([key, size, at]) => ({ key, size, at }));
  assert.deepEqual(doomed(items, 'v2', 200), ['v1/a']);
  assert.deepEqual(doomed(items, 'v2', 100), ['v1/a', 'v2/a']);
  assert.deepEqual(doomed(items, 'v2', 60), ['v1/a', 'v2/a', 'v2/c']);
});

test('sin sitio donde guardar, se dibuja como siempre', async () => {
  const store = new BakeStore('v1'); // en Node no hay IndexedDB
  assert.equal(store.off, true);
  assert.equal(await store.get('v1/x'), null);
  await store.put('v1/x', { shape: {}, bytes: new Uint8Array(1) });
});

test('fuera de la vista, los edificios iguales y las calles comparten dibujo', () => {
  const key = (b) => pixelKey(plainTwin(b, CONFIG.BUILDINGS[b.id], b.gx, b.gy), 'x', 1);
  const road = (gx, more) => ({ id: 'road', gx, gy: 5, roadMask: 10, ...more });
  assert.equal(new Set(Array.from({ length: 20 }, (_, i) => key(road(i, { cuts: i % 2 ? '3' : '', wear: i * 5 })))).size, 1);
  assert.notEqual(key(road(1, { roadMask: 15 })), key(road(1)), 'un cruce sigue siendo un cruce');
  assert.notEqual(key(road(1, { bridgeMask: 2 })), key(road(1)), 'y un puente, un puente');
  const hurt = { id: 'commercial_shop', gx: 4, gy: 4, level: 1, size: 1, damage: 80 };
  assert.equal(plainTwin(hurt, CONFIG.BUILDINGS.commercial_shop, 4, 4), hurt, 'los daños se ven también de lejos');
  const shop = plainTwin({ ...hurt, damage: 0 }, CONFIG.BUILDINGS.commercial_shop, 4, 4);
  assert.equal(shop.variant, plainTwin({ ...hurt, damage: 0, wear: 60 }, CONFIG.BUILDINGS.commercial_shop, 4, 4).variant, 'y el diseño no cambia');
});
