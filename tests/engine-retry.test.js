import { test } from 'node:test';
import assert from 'node:assert/strict';

const box = new Map();
globalThis.localStorage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const { gpuFailure, markGpuFailed, setCurrentEngine } = await import('../js/game/diagnostics.js');
const KEY = 'isometrica_engines';

test('un error del programa no veta el motor gráfico en la versión siguiente', () => {
  setCurrentEngine('webgl2');
  markGpuFailed('dibujo: Cannot read properties of undefined');
  assert.ok(gpuFailure('webgl2'), 'en la misma versión se queda el de respaldo');
  const map = JSON.parse(box.get(KEY));
  map.webgl2.build = 'otra';
  box.set(KEY, JSON.stringify(map));
  assert.equal(gpuFailure('webgl2'), null, 'con otra versión se reintenta');
  delete map.webgl2.build;
  box.set(KEY, JSON.stringify(map));
  assert.equal(gpuFailure('webgl2'), null, 'también los anotados antes de guardar la versión');
});

test('un fallo de la GPU se sigue recordando entre versiones', () => {
  markGpuFailed('contexto perdido');
  const map = JSON.parse(box.get(KEY));
  map.webgl2.build = 'otra';
  box.set(KEY, JSON.stringify(map));
  assert.ok(gpuFailure('webgl2'));
});

test('si no se pudo descargar el motor, la próxima vez se intenta otra vez', () => {
  for (const why of ['Failed to fetch dynamically imported module: https://x/js/engine/pixi-renderer.js', 'Importing a module script failed.', 'error loading dynamically imported module']) {
    markGpuFailed(`al iniciar: ${why}`);
    assert.equal(gpuFailure('webgl2'), null, why);
  }
  markGpuFailed('al iniciar: WebGL no disponible');
  assert.ok(gpuFailure('webgl2'));
});
