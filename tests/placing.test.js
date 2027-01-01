import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PixiRenderer } from '../js/engine/pixi-renderer.js';
import { BakeQueue } from '../js/engine/bake-queue.js';
import { zonePoints, inFrontOf, FADE } from '../js/engine/occlusion.js';
import { CONFIG } from '../js/game/config.js';

const proto = PixiRenderer.prototype;

/** Un dibujo de w × h píxeles lógicos con la parte opaca que se diga. */
const sprite = (x, y, w, h, solid) => {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (solid(i, j)) data[(j * w + i) * 4 + 3] = 255;
  return { alpha: 1, position: { x, y }, scale: { x: 1, y: 1 }, texture: { art: { data, w, h }, trim: null } };
};

test('los puntos de la obra caen dentro de su huella y los de atrás no estorban', () => {
  const pts = zonePoints({ gx: 10, gy: 10, w: 2, h: 2 });
  assert.equal(pts.length, 16);
  for (const [x, y] of pts) assert.ok(Math.abs(x) < 32 && y > 160 && y < 192);
  assert.ok(inFrontOf({ gx: 10, gy: 10 }, 12, 12, 2, 2));
  assert.ok(!inFrontOf({ gx: 10, gy: 10 }, 8, 10, 2, 2), 'queda detrás');
});

test('se vuelve translúcido lo que de verdad tapa la obra, según su dibujo', () => {
  const r = Object.create(proto);
  const all = sprite(-32, 150, 64, 60, () => true);
  const air = sprite(-32, 150, 64, 60, () => false);
  const edge = sprite(-32, 150, 64, 60, (i) => i < 3);
  const pts = zonePoints({ gx: 10, gy: 10, w: 2, h: 2 });
  assert.ok(r._covers({ sprite: all }, pts));
  assert.ok(!r._covers({ sprite: air }, pts));
  assert.ok(!r._covers({ sprite: edge }, pts), 'un borde no estorba');
});

test('al mover la obra, los que dejan de taparla recuperan su opacidad', () => {
  const r = Object.assign(Object.create(proto), { frameScale: 1, objects: new Map() });
  const tree = { gx: 12, gy: 12, box: { x: -32, y: 150, w: 64, h: 60 }, sprite: sprite(-32, 150, 64, 60, () => true) };
  r.objects.set('t12,12', tree);
  const grid = { tiles: [] };
  const ghost = { active: true, buildingId: 'residential_low', gx: 10, gy: 10 };
  const run = (n) => { for (let i = 0; i < n; i++) r._applyFades(); };
  r._updateFadeTargets(grid, ghost);
  run(60);
  assert.equal(tree.sprite.alpha, FADE.ALPHA);
  assert.ok(r.fading);
  r._updateFadeTargets(grid, { ...ghost, gx: 30, gy: 2 });
  run(60);
  assert.equal(tree.sprite.alpha, 1);
  run(1);
  assert.ok(!r.fading, 'sin nada que atenuar no cuesta nada');
});

/** Lo justo del motor para pedir vistas previas. */
function desk() {
  const r = Object.assign(Object.create(proto), {
    detailS: 8, frame: 1, _tickAt: 1000, workers: [1], pending: new Set(), jobs: new Map(), queue: new BakeQueue(2), loading: false, cacheBytes: 0,
    textureCache: new Map(), badSigs: new Set(), ghostLast: new Map(), ghostFor: new Map(), qLook: null,
    store: { fitted: (c) => c }, _entryBytes: () => 1,
    _signature(b) { return `${b.id}|${b.gx},${b.gy}|s${this.detailS}`; },
    _pixelJob(b) { return { kind: 'house', params: { S: this.detailS, at: b.gx } }; },
    _ghostEntry() { throw new Error('dibujada en el hilo del juego'); },
  });
  return r;
}

test('la vista previa la dibujan los trabajadores: primero una rápida, y arrastrando no se pide otra', () => {
  const r = desk();
  const def = CONFIG.BUILDINGS.residential_low;
  const at = (gx) => r._ghostArt({ id: def.id, gx, gy: 5, size: 2 }, def, true);
  assert.equal(at(5), null, 'la primera aún no está');
  const [sig, job] = r.queue.next(performance.now());
  assert.ok(job.params.asGhost && job.params.S === 2);
  r._keepBaked(sig, { ghost: { w: 1 }, S: 2, ox: 0, oy: 0 });
  assert.equal(at(7).S, 2, 'en otra casilla se conserva la que hay');
  assert.equal(r.queue.size, 0, 'y no se encarga nada mientras se arrastra');
  r._tickAt += 200;
  assert.equal(at(7).S, 2);
  const [fine, next] = r.queue.next(performance.now());
  assert.equal(next.params.S, 4, 'al parar, la definitiva');
  assert.equal(r.detailS, 8, 'sin tocar el detalle de la ciudad');
  r._keepBaked(fine, { ghost: { w: 1 }, S: 4, ox: 0, oy: 0 });
  assert.equal(at(7).S, 4);
});

test('recién fijada, la silueta sigue hasta que la obra tiene dibujo', () => {
  const r = Object.assign(Object.create(proto), { objects: new Map() });
  const grid = { getTile: () => ({ building: { id: 'residential_low' } }) };
  const g = { active: true, settled: true, buildingId: 'residential_low', gx: 3, gy: 4 };
  assert.ok(r._landing(grid, g));
  r.objects.set('b3,4', { entry: {} });
  assert.ok(!r._landing(grid, g));
  assert.ok(!r._landing(grid, { ...g, settled: false }));
});
