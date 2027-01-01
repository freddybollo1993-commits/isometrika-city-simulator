import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/game/config.js';
import { hasPortrait, portraitJob, portraitTag, trim } from '../js/engine/portraits.js';
import { SHOWCASE, ROADS } from '../js/engine/title-scene.js';
import { ISLAND, paintIsland } from '../js/engine/pixel/title-art.js';
import { isNight, pixelJob, renderPixelJob, seasonState, skyTint } from '../js/engine/pixel/pixel-buildings.js';
import { nightGlow } from '../js/engine/pixel/night-glow.js';

const { look } = seasonState(45, 0.5);
const job = (id, day, S = 2, level = 1) => pixelJob({ id, gx: 5, gy: 7, size: CONFIG.BUILDINGS[id].size, level, variant: 0, rotation: 0, roadMask: 10 }, CONFIG.BUILDINGS[id], day, look, S);

test('retratos: todos los edificios del catálogo se dibujan y caben en su recorte', () => {
  for (const id of Object.keys(CONFIG.BUILDINGS)) {
    assert.ok(hasPortrait(id), id);
    const art = portraitJob(id);
    art.params.S = 1; // el mismo encargo, más rápido
    const { comp } = renderPixelJob(art);
    const box = trim(comp.data, comp.pw, comp.ph);
    assert.ok(box.w > 20 && box.h > 12 && box.x >= 0 && box.y >= 0 && box.x + box.w <= comp.pw && box.y + box.h <= comp.ph, id);
  }
  assert.equal(portraitTag('no_existe', '🏠'), '🏠');
});

test('noche: el halo sale de las luces, nunca de día ni con el edificio sin servicio', () => {
  assert.ok(isNight(0.9) && isNight(0.01) && !isNight(0.4) && !isNight(0));
  for (const id of ['residential_low', 'commercial_store', 'road', 'service_school']) {
    const { glow } = renderPixelJob(job(id, 0.9));
    assert.ok(glow, id);
    let lit = 0;
    for (let i = 3; i < glow.data.length; i += 4) if (glow.data[i]) lit++;
    assert.ok(lit > (['commercial_store', 'service_school'].includes(id) ? 60 : 200), `${id}: ${lit}`); // tienda y escuela ya cerraron: quedan el piloto y las farolas
    for (let x = 0; x < glow.w; x++) assert.equal(glow.data[x * 4 + 3], 0, `${id}: halo cortado por arriba`);
    assert.ok(!renderPixelJob(job(id, 0.4)).glow, `${id} de día`);
  }
  assert.equal(nightGlow([{ data: new Uint8ClampedArray(64), pw: 4, ph: 4, S: 1 }]), null);
  assert.equal(skyTint(0.95).night, 1);
});

test('portada: la ciudad de muestra no se pisa ni se sale de la isla', () => {
  const used = new Set();
  const lots = [...ROADS.map(([u, v]) => ['road', u, v, 2]), ...SHOWCASE.map(([id, u, v]) => [id, u, v, CONFIG.BUILDINGS[id].size])];
  for (const [id, u, v, size] of lots) {
    for (let j = v; j < v + size; j++) for (let i = u; i < u + size; i++) {
      assert.ok(i >= 0 && j >= 0 && i < ISLAND && j < ISLAND, `${id} fuera`);
      assert.ok(!used.has(`${i},${j}`), `${id} encima de otro en ${i},${j}`);
      used.add(`${i},${j}`);
    }
  }
  const isle = paintIsland({ S: 1, look });
  const at = (u, v) => isle.data[(Math.round(isle.originY + (u + v) * 8) * isle.w + Math.round(isle.originX + (u - v) * 16)) * 4 + 3];
  for (const [u, v] of [[0.1, 0.1], [11.9, 0.1], [0.1, 11.9], [11.9, 11.9], [6, 6]]) assert.equal(at(u, v), 255, `${u},${v}`);
  assert.equal(isle.data[3], 0, 'la esquina es mar abierto');
});

test('azoteas y patios: ningún edificio reformado se corta por arriba', () => {
  for (const id of ['commercial_gastronomy', 'service_police', 'supply_components', 'commercial_super', 'commercial_tower', 'commercial_distribution']) {
    for (const level of [1, 2, 3]) for (const variant of [0, 1, 2]) {
      const art = job(id, 0.4, 1, level);
      art.params.kind = variant;
      const { body } = renderPixelJob(art);
      assert.ok(body.topRow() >= 1, `${id} nivel ${level} diseño ${variant}`);
    }
  }
});
