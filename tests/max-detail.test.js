import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/game/config.js';
import { DETAIL_LEVELS, PIXEL_ART_IDS, defaultDetail, detailFor, pixelJob, renderPixelJob, seasonState } from '../js/engine/pixel/pixel-buildings.js';
import { contentBox } from '../js/engine/pixel/fine-kit.js';
import { enlarge } from '../js/engine/pixel/enlarge.js';
import { ambientPixels } from '../js/engine/ambient-life.js';

const look = seasonState(45, 0.5).look;
const draw = (id, S, over = {}) => {
  const def = CONFIG.BUILDINGS[id];
  return renderPixelJob(pixelJob({ id, gx: 30, gy: 30, size: def.size, level: 1, variant: 0, rotation: 0, lot: 0, roadMask: 15, ...over }, def, 0.35, look, S));
};

test('Máximo es el detalle más alto y el de partida, y solo se usa muy de cerca', () => {
  assert.equal(DETAIL_LEVELS.at(-1), 8);
  assert.equal(defaultDetail(), 8);
  assert.equal(detailFor(1, 1, 8), 1);
  assert.equal(detailFor(2, 2, 8), 4);
  assert.equal(detailFor(4, 2, 8), 8);
  assert.equal(detailFor(4, 2, 4), 4);
});

test('a S = 8 el dibujo mide el doble, encaja en el mismo sitio y no es una ampliación', () => {
  for (const id of ['residential_low', 'commercial_store']) {
    const a = draw(id, 4);
    const b = draw(id, 8);
    assert.equal(b.S, 8);
    assert.deepEqual([b.ox, b.oy], [a.ox, a.oy]);
    assert.deepEqual([b.body.pw, b.body.ph], [a.body.pw * 2, a.body.ph * 2]);
    const px = new Uint32Array(b.body.data.buffer);
    let own = 0;
    let seen = 0;
    for (let y = 0; y < b.body.ph; y += 2) {
      for (let x = 0; x < b.body.pw; x += 2) {
        const n = y * b.body.pw + x;
        if (!px[n]) continue;
        seen++;
        if (px[n] !== px[n + 1] || px[n] !== px[n + b.body.pw]) own++;
      }
    }
    assert.ok(own / seen > 0.25, `${id}: solo ${(100 * own / seen).toFixed(0)} % de detalle propio`);
  }
});

test('cada edificio se dibuja a S = 8 y siempre igual', { timeout: 120000 }, () => {
  for (const id of ['road', 'street_lamp', 'residential_tiny'].filter((i) => PIXEL_ART_IDS.has(i))) {
    const [a, b] = [draw(id, 8), draw(id, 8)];
    assert.deepEqual(a.body.data, b.body.data, id);
  }
  const snowy = renderPixelJob(pixelJob({ id: 'commercial_store', gx: 3, gy: 3, size: 2, level: 2, variant: 1, rotation: 1, lot: 1 }, CONFIG.BUILDINGS.commercial_store, 0.85, seasonState(110, 0.5).look, 8));
  assert.equal(snowy.S, 8);
});

test('contentBox encuentra lo pintado', () => {
  const d = new Uint8ClampedArray(10 * 8 * 4);
  assert.deepEqual(contentBox(d, 10, 8), [0, 0, 1, 1]);
  const put = (x, y) => d.set([1, 2, 3, 255], (y * 10 + x) * 4);
  put(3, 2); put(7, 5);
  assert.deepEqual(contentBox(d, 10, 8), [3, 2, 5, 4]);
  put(0, 7); put(9, 0);
  assert.deepEqual(contentBox(d, 10, 8), [0, 0, 10, 8]);
});

test('enlarge dobla el tamaño y respeta lo vacío', () => {
  const src = new Uint8ClampedArray(4 * 4 * 4);
  for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2]]) src.set([200, 80, 60, 255], (y * 4 + x) * 4);
  const big = enlarge(src, 4, 4);
  assert.equal(big.length, 8 * 8 * 4);
  assert.equal(big[3], 0);
  assert.equal(big[(3 * 8 + 3) * 4 + 3], 255);
});

test('de muy cerca las partículas del ambiente tienen más píxeles', () => {
  const [a, b] = [ambientPixels('butterfly', 0, 0), ambientPixels('butterfly', 0, 0, true)];
  assert.ok(b.w * b.h > a.w * a.h * 3);
  const [c, d] = [ambientPixels('leaf', 0, 0), ambientPixels('leaf', 0, 0, true)];
  assert.deepEqual([d.w, d.h], [c.w * 2, c.h * 2]);
  for (let f = 0; f < 4; f++) { const p = ambientPixels('butterfly', 1, f, true); assert.equal(p.data.length, p.w * p.h * 4); assert.equal(p.w, 11); }
});

test('quien tenía Ultra como tope pasa una vez a Máximo; si luego vuelve a Ultra, se respeta', async () => {
  const box = { isometrica_prefs_v1: '{"detail":4,"smartDock":true}' };
  const was = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } } });
  try {
    const a = (await import('../js/game/preferences.js?uno')).Preferences;
    assert.equal(a.get('detail'), undefined);
    assert.equal(a.get('smartDock'), true);
    a.set('detail', 4);
    const b = (await import('../js/game/preferences.js?dos')).Preferences;
    assert.equal(b.get('detail'), 4);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: was });
  }
});

test('mesas, azoteas y sombrillas nevadas a S = 8', { timeout: 60000 }, () => {
  const winter = seasonState(110, 0.5).look;
  for (const [id, lot, level] of [['commercial_store', 1, 1], ['residential_low', 2, 2], ['commercial_gastronomy', 0, 2]]) {
    const def = CONFIG.BUILDINGS[id];
    assert.equal(renderPixelJob(pixelJob({ id, gx: 3, gy: 3, size: def.size, level, variant: 1, rotation: 0, lot }, def, 0.35, winter, 8)).S, 8);
  }
});
