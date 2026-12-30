import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AmbientSim, ambientMix, ambientPixels, MAX_AMBIENT, SPECIES } from '../js/engine/ambient-life.js';
import { seasonLook } from '../js/game/calendar.js';

const VIEW = { x0: 0, x1: 300, y0: 0, y1: 160 };
const rng = (seed = 7) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
const run = (phase, night, frames, step = 1, extra = {}) => {
  const sim = new AmbientSim(rng());
  const seen = new Set();
  let most = 0;
  for (let i = 0; i < frames; i += step) {
    const list = sim.update(step, VIEW, { look: seasonLook(phase), night, zoom: 2, ...extra });
    list.forEach((p) => { seen.add(p.kind); assert.ok(Number.isFinite(p.x + p.y) && p.alpha >= 0 && p.alpha <= 1 && ambientPixels(p.kind, p.tint, p.frame)); });
    most = Math.max(most, list.length);
  }
  return { sim, seen, most };
};

test('ambiente: cada estación y hora trae lo suyo, con un tope de partículas', () => {
  assert.ok(run(0.125, false, 3000).seen.has('petal'));
  assert.ok(run(0.375, false, 3000).seen.has('butterfly'));
  assert.ok(run(0.7, false, 3000).seen.has('leaf'));
  const winter = run(0.92, false, 6000);
  assert.ok(winter.seen.has('flake') && !winter.seen.has('butterfly') && winter.seen.has('bird'));
  assert.ok(winter.most > 30 && winter.most <= MAX_AMBIENT);
  const night = run(0.375, true, 3000);
  assert.deepEqual([...night.seen], ['firefly']);
  assert.ok(run(0.375, false, 3000, 1, { glints: [{ x: 50, y: 50 }] }).seen.has('sparkle'));
  assert.ok(Object.keys(ambientMix(seasonLook(0.7), false)).every((k) => SPECIES.includes(k)));
});

test('ambiente: de lejos no hay nada y el movimiento no depende de los fps', () => {
  const { sim } = run(0.7, false, 600);
  assert.ok(sim.list.length > 0);
  assert.equal(sim.update(1, VIEW, { look: seasonLook(0.7), night: false, zoom: 0.6 }).length, 0);
  const travel = (step) => {
    const s = new AmbientSim(() => 0.999);
    s._add('leaf', 10, 10, { life: 1e6, seed: 3 });
    for (let i = 0; i < 300; i += step) s.update(step, { x0: -1e4, x1: 1e4, y0: -1e4, y1: 1e4 }, { look: seasonLook(0.7), night: false, zoom: 2 });
    return [s.list[0].x, s.list[0].y];
  };
  const [a, b] = [travel(1), travel(0.5)];
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1, `${a} / ${b}`);
});
