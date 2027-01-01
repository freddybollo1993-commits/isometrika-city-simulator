import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Los motores de dibujo no se cargan en las demás pruebas (necesitan un navegador): un error de escritura en ellos
// dejaba el juego en el motor de respaldo sin que ninguna prueba lo notara.
test('todos los archivos del juego se leen sin errores de escritura', () => {
  const root = new URL('../js/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((f) => /\.js$/.test(f) && !/vendor/.test(f));
  assert.ok(files.length > 50);
  const bad = files.filter((f) => /pixi|renderer|main|app/.test(f)).map((f) => {
    const out = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8'), encoding: 'utf8' });
    return out.status ? `${f}: ${out.stderr.split('\n').find((l) => /Error/.test(l))}` : null;
  }).filter(Boolean);
  assert.deepEqual(bad, []);
});
