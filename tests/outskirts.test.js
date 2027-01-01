import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../js/game/grid.js';
import { terrainData, paintMap } from '../js/engine/pixel/terrain-art.js';
import { OUTER, OUTER_TREES, MIST, outsideTile } from '../js/engine/pixel/outskirts.js';
import { paintGrassChunk } from '../js/engine/pixel/ground-hd.js';
import { Camera } from '../js/engine/camera.js';
import { LoadTracker, wakeUp } from '../js/game/loading.js';
import { darkness, isDark } from '../js/game/hours.js';
import { CONFIG } from '../js/game/config.js';
import { seasonLook } from '../js/game/calendar.js';

const LOOK = { ...seasonLook(0.3), snow: 0 };
const grid = new Grid();
const d = terrainData(grid);
const N = grid.size;

test('alrededores: la costa sigue por los dos lados con la misma línea y nada de fuera está comprado', () => {
  const { wide } = d;
  const at = (gx, gy) => wide.types[(gy + OUTER) * wide.size + gx + OUTER];
  for (const gx of [-OUTER, -1, N, N + OUTER - 1]) {
    const row = grid.shoreRow(gx);
    assert.equal(at(gx, row), 2, 'agua en la orilla');
    assert.equal(at(gx, row - 1), 1, 'arena detrás');
    assert.equal(at(gx, row - 4), 0, 'y césped');
    assert.equal(wide.locked[(row + OUTER) * wide.size + gx + OUTER], 1);
  }
  for (const [gx, gy] of [[0, 0], [40, 40], [N - 1, N - 1]]) assert.equal(at(gx, gy), d.types[gy * N + gx], 'dentro, el mapa');
});

test('alrededores: cada pieza cae en su sitio, encaja con el mapa y acaba en la niebla', () => {
  const img = paintMap(d, LOOK);
  assert.equal(img.around.length, 3);
  const color = (part, x, y) => {
    const o = (Math.floor((y - part.y) / part.scale) * part.w + Math.floor((x - part.x) / part.scale)) * 4;
    return [...part.data.slice(o, o + 4)];
  };
  const world = (u, v) => [(u - v) * 16, (u + v) * 8];
  const ring = img.around[0];
  assert.equal(color(ring, ...world(N / 2, N / 2))[3], 0, 'debajo del mapa no se pinta');
  assert.equal(color(ring, ...world(-3.5, 20.5))[3], 255);
  assert.equal(color(img, ...world(1.5, 20.5))[3], 255);
  assert.deepEqual(color(ring, ...world(-OUTER + 0.5, 20.5)).slice(0, 3), MIST, 'el borde exterior es niebla pura');
  const sea = grid.shoreRow(N) + 3.5;
  const [r, , b] = color(img.around[2], ...world(N + 2.5, sea));
  assert.ok(b > r + 20, 'mar al otro lado del límite');
});

test('alrededores: hay árboles cerca, ninguno lejos ni dentro, y siempre los mismos', () => {
  let near = 0;
  for (let gy = -20; gy < N + 20; gy++) {
    for (let gx = -20; gx < N + 20; gx++) {
      const t = outsideTile(grid, gx, gy);
      if (!t) continue;
      const far = Math.max(-gx, -gy, gx - N + 1, gy - N + 1);
      assert.ok(far > 0 && far <= OUTER_TREES);
      assert.ok(t.locked && !t.building);
      assert.deepEqual(t, outsideTile(grid, gx, gy));
      near++;
    }
  }
  assert.ok(near > 200, `${near} árboles y rocas`);
});

test('césped de cerca: el mismo trozo del mapa sale igual con y sin los alrededores', () => {
  const a = paintGrassChunk(d, LOOK, 20, 20, 2);
  const b = paintGrassChunk(d.wide, LOOK, 20, 20, 2);
  assert.ok(Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0);
  assert.ok(paintGrassChunk(d.wide, LOOK, -8, 20, 2), 'y también se pinta fuera');
});

test('cámara: el centro de la pantalla no sale del mapa y dentro no se toca', () => {
  const canvas = { addEventListener() {}, clientWidth: 400, clientHeight: 800 };
  const before = globalThis.window;
  globalThis.window = { addEventListener() {} };
  try {
    const c = new Camera(canvas);
    const size = CONFIG.CANVAS.GRID_SIZE;
    const center = () => { const a = (200 - c.x) / c.zoom / 16; const b = (400 - c.y) / c.zoom / 8; return [(a + b) / 2, (b - a) / 2]; };
    for (const zoom of [0.4, 1, 3]) {
      for (const [x, y] of [[1e5, 0], [-1e5, 0], [0, 1e5], [0, -1e5], [9000, -9000]]) {
        Object.assign(c, { zoom, x, y });
        c.keepOnMap();
        for (const k of center()) assert.ok(k >= -0.01 && k <= size + 0.01, `zoom ${zoom}: ${k}`);
      }
    }
    Object.assign(c, { zoom: 2, x: 200, y: 400 - size * 8 * 2 });
    const { x, y } = c;
    c.keepOnMap();
    assert.ok(Math.abs(c.x - x) < 1e-6 && Math.abs(c.y - y) < 1e-6);
  } finally {
    globalThis.window = before;
  }
});

test('carga: espera a que todo esté dibujado y la barra no retrocede', () => {
  const t = new LoadTracker(0);
  let now = 0;
  const step = (p) => t.advance(p, now += 16);
  assert.equal(step({ done: 1, ready: true }), 'wait', 'los primeros fotogramas no cuentan: el motor aún no sabe qué falta');
  t.done = 0;
  for (let i = 0; i < 40; i++) assert.equal(step({ done: 0.5, ready: false }), 'wait');
  step({ done: 0.3, ready: false });
  assert.equal(t.done, 0.5);
  assert.equal(step({ done: 1, ready: true }), 'enter');
});

test('carga: si tarda se puede saltar, si se atasca se entra, y con la pestaña oculta no corre el reloj', () => {
  const run = (secs, progress, t = new LoadTracker(0)) => { let say; for (let now = 16; now < secs * 1000; now += 16) { say = t.advance(progress(now), now); if (say === 'enter') return [say, now]; } return [say]; };
  assert.equal(run(13, (n) => ({ done: n / 60000, ready: false }))[0], 'skip');
  const [say, at] = run(60, () => ({ done: 0.4, ready: false }));
  assert.equal(say, 'enter');
  assert.ok(at > 14000 && at < 17000);
  const t = new LoadTracker(0);
  t.advance({ done: 0.4, ready: false }, 16);
  assert.equal(t.advance({ done: 0.4, ready: false }, 600000), 'wait', 'diez minutos en otra aplicación');
});

test('carga: se entra con el sol fuera en cualquier estación, sin mover una partida ya empezada', () => {
  for (const day of [1, 20, 45, 70, 95, 120]) {
    const p = wakeUp(0, day);
    assert.ok(p > 0 && p < 0.2 && !isDark(p) && darkness(p) <= 0, `día ${day}: ${p}`);
  }
  assert.equal(wakeUp(0.6, 9), 0.6);
});
