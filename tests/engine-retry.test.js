import { test } from 'node:test';
import assert from 'node:assert/strict';

const box = new Map();
globalThis.localStorage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const { gpuFailure, markGpuFailed, noteGpuLoss, onlyOldFailures, setCurrentEngine, startEngine } = await import('../js/game/diagnostics.js');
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

test('perder la GPU y recuperarla no es un fallo; perderla tres veces seguidas, sí', () => {
  box.clear();
  setCurrentEngine('webgl2');
  const t0 = Date.now();
  assert.equal(noteGpuLoss('contexto WebGL perdido', t0), false);
  assert.equal(gpuFailure('webgl2'), null);
  assert.equal(noteGpuLoss('contexto WebGL perdido', t0 + 11 * 60e3), false, 'la de hace rato ya no cuenta');
  assert.equal(noteGpuLoss('contexto WebGL perdido', t0 + 12 * 60e3), false);
  assert.equal(noteGpuLoss('contexto WebGL perdido', t0 + 13 * 60e3), true);
  assert.ok(gpuFailure('webgl2', t0 + 14 * 60e3));
  assert.equal(gpuFailure('webgl2', t0 + 26 * 3600e3), null, 'al día siguiente se vuelve a intentar');
});

test('los móviles que se quedaron sin GPU con una versión anterior la recuperan solos', () => {
  box.set(KEY, JSON.stringify({ webgl2: { ok: false, info: 'contexto WebGL perdido a los 22.3 s', at: Date.now() - 1000 } }));
  assert.equal(gpuFailure('webgl2'), null);
  assert.equal(startEngine('webgl2'), 'webgl2');
  assert.equal(onlyOldFailures(), true);
  setCurrentEngine('webgl2');
  markGpuFailed('al iniciar: no arranca');
  assert.equal(onlyOldFailures(), false, 'recién fallado sí cuenta');
  box.clear();
  assert.equal(onlyOldFailures(), false);
});

test('si un motor falla se prueba otro con GPU antes que el compatible', () => {
  box.clear();
  assert.equal(startEngine('canvas'), 'canvas', 'si lo elige el jugador, ese');
  const seen = [];
  for (let n = 0; n < 4; n++) {
    const id = startEngine('webgl2');
    seen.push(id);
    setCurrentEngine(id);
    markGpuFailed('al iniciar: no arranca');
  }
  assert.equal(new Set(seen.slice(0, 3)).size, 3);
  assert.deepEqual([seen[0], seen[3]], ['webgl2', 'canvas']);
  box.clear();
  setCurrentEngine('webgl2');
});

test('si no se pudo descargar el motor, la próxima vez se intenta otra vez', () => {
  for (const why of ['Failed to fetch dynamically imported module: https://x/js/engine/pixi-renderer.js', 'Importing a module script failed.', 'error loading dynamically imported module']) {
    markGpuFailed(`al iniciar: ${why}`);
    assert.equal(gpuFailure('webgl2'), null, why);
  }
  markGpuFailed('al iniciar: WebGL no disponible');
  assert.ok(gpuFailure('webgl2'));
});
