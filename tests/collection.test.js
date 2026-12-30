import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCity } from './helpers/headless-city.js';
import { Collection, collectionIds } from '../js/game/collection.js';

const memory = () => {
  const data = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};

test('la colección guarda lo construido y la mejor nota, aunque se funde otra ciudad', () => {
  const { grid } = createCity();
  const storage = memory();
  const first = new Collection(storage);
  const fresh = first.record(grid, { result: { rating: 'safe' } });
  assert.ok(fresh.length > 0);
  assert.deepEqual(first.record(grid), [], 'no se repiten');

  const later = new Collection(storage);
  later.record(createCity().grid, { result: { rating: 'overwhelmed' } });
  for (const id of fresh) assert.ok(later.has(id));
  assert.equal(later.bestRating, 'safe');
  assert.ok(!collectionIds().includes('road'));
});
