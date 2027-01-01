import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCarModel, parkedModel, MODELS } from '../js/engine/pixel/car-model.js';
import { pixelJob, renderPixelJob } from '../js/engine/pixel/pixel-buildings.js';
import { CONFIG } from '../js/game/config.js';
import { seasonLook } from '../js/game/calendar.js';

const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

test('coches modelados: todos los modelos en los cuatro sentidos, dentro del lienzo y distintos entre sí', () => {
  const shapes = new Set();
  for (const type of Object.keys(MODELS)) {
    for (let dir = 0; dir < 4; dir++) {
      const { canvas } = renderCarModel({ type, dir, color: '#3b82f6', S: 2 });
      assert.ok(canvas.opaqueCount() > (type === 'moto' || type === 'bike' ? 80 : 200), `${type} ${dir}`);
      for (let x = 0; x < canvas.pw; x++) assert.ok(!canvas.isOpaquePhys(x, 0) && !canvas.isOpaquePhys(x, canvas.ph - 1), `${type} ${dir} cortado`);
      for (let y = 0; y < canvas.ph; y++) assert.ok(!canvas.isOpaquePhys(0, y) && !canvas.isOpaquePhys(canvas.pw - 1, y), `${type} ${dir} cortado`);
      if (dir === 0) shapes.add(Buffer.from(canvas.data).toString('base64'));
    }
  }
  assert.equal(shapes.size, Object.keys(MODELS).length);
  assert.equal(parkedModel(1.2, 0.4, '#ef4444'), parkedModel(1.2, 0.4, '#ef4444'));
});

test('paso de luz: solo en Ultra, determinista, sin mover la silueta y con destellos de ventana', () => {
  const job = (S, day = 0.4) => pixelJob({ id: 'service_hospital', gx: 4, gy: 6, level: 1, variant: 0 }, CONFIG.BUILDINGS.service_hospital, day, { ...seasonLook(0.3), snow: 0 }, S);
  const a = renderPixelJob(job(4));
  assert.ok(same(a.body, renderPixelJob(job(4)).body));
  assert.ok(Math.abs(a.body.topRow() - renderPixelJob(job(1)).body.topRow()) <= 1); // al reducir, un remate fino puede perderse
  assert.ok(a.glints.length > 0 && a.glints.length <= 12);
  assert.equal(a.body.geo, null, 'el apunte de caras se libera');
  assert.equal(renderPixelJob(job(1)).glints, undefined);
  assert.equal(renderPixelJob(job(4, 0.95)).glints.length, 0, 'de noche no hay sol');
});
