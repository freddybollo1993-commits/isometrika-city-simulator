import test from 'node:test';
import assert from 'node:assert/strict';
import { ArtStore, Shelves, asLight, premultiplied } from '../js/engine/atlas.js';
import { FigureDesk } from '../js/engine/figure-desk.js';
import { rank, settleRanks, hide, show, enter, takeSpare } from '../js/engine/depth.js';
import { nearMap } from '../js/engine/pixel/life-kit.js';
import { Traffic } from '../js/engine/traffic.js';

/** Azar repetible. */
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('láminas: ninguna imagen pisa a otra, ni al entrar y salir muchas', () => {
  const size = 256;
  const room = new Shelves(size);
  const rnd = dice(7);
  const held = [];
  const map = new Uint16Array(size * size);
  const fill = (s, id) => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) { assert.equal(map[y * size + x], id ? 0 : s.id, 'sitio ocupado dos veces'); map[y * size + x] = id; } };
  for (let n = 1; n < 3000; n++) {
    if (held.length && rnd() < 0.48) {
      const [s] = held.splice(Math.floor(rnd() * held.length), 1);
      fill(s, 0);
      room.give(s);
      continue;
    }
    const spot = room.take(1 + Math.floor(rnd() * 40), 1 + Math.floor(rnd() * 50));
    if (!spot) continue;
    assert.ok(spot.x >= 0 && spot.y >= 0 && spot.x + spot.w <= size && spot.y + spot.h <= size, 'se sale de la lámina');
    spot.id = n;
    fill(spot, n);
    held.push(spot);
  }
  held.forEach((s) => room.give(s));
  assert.equal(room.used, 0);
  const whole = room.take(size, size);
  assert.ok(whole && whole.x === 0 && whole.y === 0, 'vacía, vuelve a caber una imagen del tamaño de la lámina');
  assert.equal(room.take(1, 1), null, 'llena');
  room.give(whole);
  assert.ok(room.take(1, 1), 'y al soltar se puede otra vez');
});

test('láminas: lo que no cabe no entra', () => {
  const room = new Shelves(64);
  assert.equal(room.take(65, 4), null);
  assert.equal(room.take(4, 65), null);
});

test('luz que se suma: color multiplicado y transparencia cero', () => {
  assert.deepEqual([...asLight(new Uint8ClampedArray([200, 100, 50, 255, 200, 100, 50, 0, 255, 255, 255, 51]))], [200, 100, 50, 0, 0, 0, 0, 0, 51, 51, 51, 0]);
});

/** Lo justo de Pixi para el almacén. */
function fakePixi() {
  class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
  class TextureSource { constructor(o) { Object.assign(this, o, { pixelWidth: o.width, updates: 0, unloads: 0 }); } update() { this.updates++; } unload() { this.unloads++; } }
  class Texture { constructor(o) { Object.assign(this, o); } destroy(all) { this.destroyed = true; this.withSource = all; } }
  Texture.EMPTY = new Texture({});
  return { Texture, TextureSource, BufferImageSource: TextureSource, Rectangle };
}
globalThis.document = { createElement: () => ({ getContext: () => null }) };
const renderer = () => ({ gl: {}, texture: { _uploads: { buffer: { upload() {} } } } });
const block = (w, h, at = () => true) => { const d = new Uint8Array(w * h * 4); for (let n = 0; n < w * h; n++) if (at(n % w, Math.floor(n / w))) d.fill(255, n * 4, n * 4 + 4); return d; };

test('almacén: las figuras comparten textura, sin el aire de alrededor, y solo se sube lo que cambia', () => {
  const store = new ArtStore(renderer(), fakePixi());
  const a = store.add(block(20, 20, (x, y) => x > 9 && y > 9), 20, 20);
  const b = store.add(block(8, 8), 8, 8);
  const house = store.add(block(8, 8), 8, 8, 'house');
  const floor = store.add(block(8, 8), 8, 8, 'lot');
  assert.equal(a.source, b.source, 'misma lámina');
  assert.equal(a.source, house.source, 'personas y edificios se dibujan entremezclados: juntos');
  assert.notEqual(a.source, floor.source, 'los suelos, en la suya');
  store.drop(house);
  assert.deepEqual([a.frame.width, a.frame.height, a.trim.x, a.trim.y, a.orig.width], [10, 10, 10, 10, 20]);
  const { page } = a.art;
  assert.equal(page.dirty.size, 2, 'lo soltado no se sube');
  page.dirty.clear();
  store.write(b, block(8, 8));
  assert.deepEqual([...page.dirty], [b.art]);
  store.flush(() => assert.fail('no hay texturas sueltas'));
  assert.equal(a.source.updates, 1);
  store.drop(a);
  store.drop(a); // dos veces no rompe nada
  assert.equal(a.withSource, false, 'la lámina sigue viva');
  assert.equal(page.source.unloads, 0);
  store.drop(b);
  assert.equal(page.source.unloads, 0, 'vacía, queda de reserva');
  const big = [1, 2, 3, 4, 5].map(() => store.add(block(1000, 1000), 1000, 1000, 'house'));
  assert.equal(store.pages.filter((p) => p.group === 'main').length, 2);
  big.forEach((t) => store.drop(t));
  assert.equal(store.pages.reduce((n, p) => n + p.source.unloads, 0), 1, 'con otra vacía de reserva, la segunda devuelve su memoria');
  assert.ok(store.add(block(8, 8), 8, 8).source === page.source, 'y se aprovecha después');
});

test('almacén: una imagen que se repinta no se recorta', () => {
  const store = new ArtStore(renderer(), fakePixi());
  const t = store.add(block(20, 20, (x) => x < 3), 20, 20, 'small', { fixed: true });
  assert.deepEqual([t.frame.width, t.frame.height, t.trim], [20, 20, undefined]);
});

test('vecinos: lo más cercano de cada bloque nunca se queda corto', () => {
  const [pw, ph] = [37, 29];
  const rnd = dice(3);
  const dep = Uint8Array.from({ length: pw * ph }, () => (rnd() < 0.1 ? Math.floor(rnd() * 250) : 0));
  const near = nearMap({ dep, pw, ph });
  const bw = Math.ceil(pw / 8);
  assert.equal(near.length, bw * Math.ceil(ph / 8));
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) assert.ok(near[(y >> 3) * bw + (x >> 3)] >= dep[y * pw + x]);
});

test('tráfico: las entradas de coches se repasan al cambiar algo, no cada segundo', () => {
  const grid = { size: 4, tiles: Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ({ building: null }))), accessStale: true };
  const t = new Traffic();
  t.update(grid, 1.1, 0);
  const first = t._access;
  assert.ok(first);
  assert.equal(grid.accessStale, false);
  t.update(grid, 1.1, 0);
  assert.equal(t._access, first, 'nada ha cambiado');
  grid.accessStale = true;
  t.update(grid, 0.01, 0);
  assert.notEqual(t._access, first, 'han construido algo');
  const second = t._access;
  for (let n = 0; n < 20; n++) t.update(grid, 1.1, 0);
  assert.equal(t._access, second, 'sin obras, no se repasa cada pocos segundos');
  for (let n = 0; n < 11; n++) t.update(grid, 1.1, 0);
  assert.notEqual(t._access, second, 'y de vez en cuando por si acaso');
});

test('almacén: al llegar al tope usa los huecos de otras láminas y avisa', () => {
  const store = new ArtStore(renderer(), fakePixi());
  store.limit = 16; // MB: una lámina de 2048 × 2048
  const a = store.add(block(8, 8), 8, 8);
  const b = store.add(block(8, 8), 8, 8, 'lot');
  assert.equal(b.source, a.source);
  assert.equal(store.tight, true);
  assert.equal(store.pages.length, 1);
  const halo = store.add(block(8, 8), 8, 8, 'soft', { ready: true });
  assert.equal(halo.art.page, null, 'los halos, que se suavizan, nunca comparten lámina con lo demás');
});

test('almacén: en GPU normales, láminas mayores; en las justas, de 2048', () => {
  const gl = { MAX_TEXTURE_SIZE: 1, getParameter: () => 8192 };
  const big = new ArtStore({ ...renderer(), gl }, fakePixi());
  const t = big.add(block(8, 8), 8, 8, 'house');
  assert.deepEqual([t.source.width, t.source.height], [4096, 4096]);
  assert.equal(new ArtStore(renderer(), fakePixi()).add(block(8, 8), 8, 8).source.width, 2048);
});

test('orden: los cambios pequeños esperan y los grandes van al momento', () => {
  let sets = 0;
  const s = { visible: true, _z: 0, get zIndex() { return this._z; }, set zIndex(v) { sets++; this._z = v; } };
  rank(s, 0.2);
  rank(s, 0.4);
  assert.deepEqual([s.zIndex, sets], [0, 0]);
  settleRanks();
  assert.deepEqual([s.zIndex, sets], [0.4, 1]);
  rank(s, 9);
  assert.equal(s.zIndex, 9);
  rank(s, 9.3);
  rank(s, 9); // ha vuelto: nada pendiente
  settleRanks();
  assert.deepEqual([s.zIndex, sets], [9, 2]);
  rank(s, 9.5);
  s.destroyed = true;
  settleRanks();
  assert.equal(sets, 2, 'un sprite borrado no se toca');
});

test('figuras en segundo plano: un encargo por clave, entrega por fotograma y cierre si falla', () => {
  const sent = [];
  const worker = { postMessage: (m) => sent.push(m), terminate() { this.ended = true; } };
  const desk = new FigureDesk(() => worker);
  const got = [];
  desk.ask('a', 'figure', {}, () => got.push('a'));
  desk.ask('a', 'figure', {}, () => got.push('a otra vez'));
  desk.ask('b', 'figure', {}, () => got.push('b'));
  assert.equal(sent.length, 2);
  worker.onmessage({ data: { id: sent[1].id } });
  assert.deepEqual(got, [], 'se coloca al dibujar, no al llegar');
  desk.deliver();
  assert.deepEqual(got, ['b']);
  desk.ask('b', 'figure', {}, () => {});
  assert.equal(sent.length, 3, 'entregado, se puede volver a pedir');
  worker.onmessage({ data: { id: sent[0].id, error: 'x' } });
  assert.equal(desk.open, false, 'con un fallo, las dibuja el hilo principal');
  assert.equal(worker.ended, true);
  assert.equal(new FigureDesk(() => { throw new Error('sin trabajadores'); }).open, false);
});

test('orden: quien aparece espera al repaso, ya en su sitio, y no se reparte un sprite que acaba de irse', () => {
  const s = { visible: false, alpha: 0, zIndex: 0 };
  show(s);
  rank(s, 50);
  assert.deepEqual([s.visible, s.zIndex], [false, 0], 'nada cambia en la lista todavía');
  settleRanks();
  assert.deepEqual([s.visible, s.zIndex], [true, 50]);
  const gone = { visible: false };
  show(gone);
  hide(gone);
  settleRanks();
  assert.equal(gone.visible, false, 'se fue antes de llegar a verse');
  hide(s);
  const free = [gone, s];
  assert.equal(takeSpare(free), gone);
  assert.equal(takeSpare(free), undefined);
  settleRanks();
  assert.equal(takeSpare(free), s);
  const layer = { got: [], addChild(x) { this.got.push(x); } };
  enter(layer, s);
  enter(layer, { destroyed: true });
  assert.equal(layer.got.length, 0);
  settleRanks();
  settleRanks();
  assert.deepEqual(layer.got, [s], 'los nuevos entran juntos, una vez');
});

test('tráfico: se calcula uno de cada dos fotogramas y entre medias se dibuja a mitad de camino', () => {
  const t = new Traffic();
  const car = { kind: 'car', x: 0, y: 0 };
  const parked = { kind: 'car', x: 7, y: 7 };
  t.agents = [car];
  t.parking.cars = [parked];
  const steps = [];
  t.update = (grid, dt) => { steps.push(+dt.toFixed(3)); car.x += 4; };
  const seen = [];
  for (let i = 0; i < 6; i++) { t.frame({}, 0.016); seen.push(car.x); }
  assert.deepEqual(seen, [2, 4, 6, 8, 10, 12], 'avanza lo mismo en cada fotograma');
  assert.deepEqual(steps, [0.016, 0.032, 0.032], 'sin perder tiempo');
  assert.deepEqual([parked.x, parked.y], [7, 7]);
  t.update = () => { car.x = 500; };
  t.frame({}, 0.016);
  assert.equal(car.x, 500, 'un salto de sitio no se suaviza');
  t.update = (grid, dt) => { steps.push(dt); };
  steps.length = 0;
  for (let i = 0; i < 4; i++) t.frame({}, 0.06);
  assert.equal(steps.length, 4, 'muy lento: en todos');
});

test('orden: lo que se esconde deja de verse ya y sale de la lista en el repaso', () => {
  const s = { visible: true, alpha: 1, zIndex: 0 };
  hide(s);
  assert.deepEqual([s.visible, s.alpha], [true, 0]);
  show(s);
  settleRanks();
  assert.equal(s.visible, true, 'volvió antes del repaso');
  hide(s);
  settleRanks();
  assert.equal(s.visible, false);
  show(s);
  settleRanks();
  assert.equal(s.visible, true);
});

test('almacén: una imagen suelta llega a la GPU con el color ya multiplicado', () => {
  const src = new Uint8ClampedArray([200, 100, 50, 128, 9, 8, 7, 255, 90, 90, 90, 0]);
  assert.deepEqual([...premultiplied(src)], [100, 50, 25, 128, 9, 8, 7, 255, 0, 0, 0, 0]);
  assert.equal(src[0], 200, 'la original no se toca');
});
