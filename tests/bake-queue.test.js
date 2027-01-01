import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BakeQueue, RANK } from '../js/engine/bake-queue.js';

const job = (n) => () => ({ n });
/** Pasa `secs` segundos a `dt` ms por fotograma. */
const run = (q, t, secs, dt, still) => {
  const end = t + secs * 1000;
  while (t < end) {
    t += dt;
    q.want('x', RANK.AWAY, job(0), t); // siempre queda algo por dibujar
    q.watch(dt, t, still);
  }
  return t;
};

test('sale antes lo que no tiene imagen, luego lo que se ve y al final lo de fuera', () => {
  const q = new BakeQueue(4);
  q.want('fuera', RANK.AWAY + 5, job(1), 0);
  q.want('fino', RANK.FINE + 5, job(2), 0);
  q.want('falta', RANK.NOW + 900, job(3), 0);
  q.want('cerca', RANK.SEEN + 5, job(4), 0);
  assert.deepEqual([1, 2, 3, 4].map(() => q.next(10)[0]), ['falta', 'cerca', 'fino', 'fuera']);
  assert.equal(q.next(10), null);
});

test('un pedido que nadie renueva, o que ya no vale, no se dibuja', () => {
  const q = new BakeQueue(2);
  q.want('viejo', RANK.SEEN, job(1), 0);
  q.want('cambiado', RANK.SEEN, () => null, 5000);
  q.want('bueno', RANK.SEEN + 1, job(2), 5000);
  assert.equal(q.next(5001)[0], 'bueno');
  assert.equal(q.size, 0);
});

test('con la cámara en marcha suma trabajadores solo si no se pierden fotogramas', () => {
  const good = new BakeQueue(4);
  run(good, 0, 15, 16.7, false);
  assert.ok(good.lanes > 1);
  const slow = new BakeQueue(4);
  let t = run(slow, 0, 5, 33.4, false);
  assert.equal(slow.lanes, 1);
  assert.ok(slow.rest > 0);
  t = run(slow, t, 60, 16.7, false); // y se recupera cuando deja de ir justo
  assert.equal(slow.rest, 0);
});

test('con la cámara quieta entran más, y lo aprendido en cada caso no se mezcla', () => {
  const q = new BakeQueue(4);
  let t = run(q, 0, 1, 16.7, true);
  assert.ok(q.lanes >= 3);
  t = run(q, t, 1, 16.7, false);
  assert.equal(q.lanes, 1);
  t = run(q, t, 8, 33.4, true);
  assert.equal(q.lanes, 2); // quieta nunca baja de dos: es cuando se miran los detalles
  assert.equal(q.rest, 0);
});

test('nunca pide más trabajadores de los que hay', () => {
  const q = new BakeQueue(1);
  run(q, 0, 30, 16.7, true);
  assert.equal(q.lanes, 1);
});
