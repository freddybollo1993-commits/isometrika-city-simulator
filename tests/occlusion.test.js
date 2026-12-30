import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeFades, hidesGround, placementTarget, placementFades } from '../js/engine/occlusion.js';
import { Grid } from '../js/game/grid.js';

const tower = (key, gx, gy, size = 4, height = 60) => ({ key, gx, gy, w: size, h: size, height });
const ghost = (gx, gy, over = {}) => ({ active: true, buildingId: 'residential_low', gx, gy, rotation: 0, ...over });

test('sin colocar nada, ningún edificio se transparenta aunque tape a otro', () => {
  const grid = new Grid(40);
  grid.canBuild = () => ({ allowed: true });
  assert.ok(grid.placeBuilding(10, 10, 'residential_low'));
  assert.ok(grid.placeBuilding(12, 12, 'commercial_tower'));
  assert.equal(placementFades(grid, null).size, 0);
  assert.equal(placementFades(grid, { active: false, buildingId: null, gx: 10, gy: 10 }).size, 0);
  assert.deepEqual([...placementFades(grid, ghost(10, 10))], ['b12,12'], 'al colocar detrás, sí');
  assert.equal(placementFades(grid, ghost(10, 10, { settled: true })).size, 0, 'obra fijada: vuelve a ser opaco');
  assert.equal(placementFades(grid, ghost(16, 16)).size, 0, 'delante de la torre no hace falta');
});

test('solo se transparentan los edificios que tapan de verdad la zona', () => {
  const zone = { gx: 10, gy: 10, w: 2, h: 2 };
  const list = [tower('delante', 12, 12), tower('detras', 4, 4), tower('lado', 12, 6), tower('lejos', 30, 30), tower('baja', 12, 12, 2, 10)];
  assert.deepEqual([...computeFades(list, zone)], ['delante']);
  assert.equal(computeFades(list, null).size, 0);
  // Basta con que tape una esquina de un área grande
  assert.ok(computeFades([tower('t', 21, 21)], { gx: 10, gy: 10, w: 10, h: 10 }).has('t'));
});

test('cuánto suelo esconde un edificio depende de su altura', () => {
  const low = tower('t', 10, 10, 2, 32); // dos casillas de sombra visual
  assert.ok(hidesGround(low, 8.5, 8.5));
  assert.ok(!hidesGround(low, 7.5, 7.5));
  assert.ok(hidesGround({ ...low, height: 64 }, 7.5, 7.5));
  assert.ok(!hidesGround(low, 12.5, 12.5), 'nunca tapa lo que tiene delante');
});

test('la zona de la obra: fantasma, área marcada y obra ya fijada', () => {
  assert.deepEqual(placementTarget(ghost(5, 6)), { gx: 5, gy: 6, w: 2, h: 2 });
  assert.equal(placementTarget(ghost(5, 6, { settled: true })), null);
  const area = { gx0: 9, gy0: 4, gx1: 6, gy1: 8 };
  assert.deepEqual(placementTarget(ghost(5, 6, { area, settled: true })), { gx: 6, gy: 4, w: 4, h: 5 }, 'un área nueva vuelve a contar');
});
