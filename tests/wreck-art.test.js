import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixelJob, renderPixelJob, PIXEL_ART_IDS } from '../js/engine/pixel/pixel-buildings.js';
import { damageTier, renderWarning, renderBeacon } from '../js/engine/pixel/effects-art.js';
import { WreckLife, creak, sink, FALL, JOLT } from '../js/engine/wreck-life.js';
import { CONFIG } from '../js/game/config.js';
import { seasonLook } from '../js/game/calendar.js';

const SUMMER = { ...seasonLook(0.3), snow: 0 };
const draw = (id, damage, S = 2, over = {}) => {
  const def = CONFIG.BUILDINGS[id];
  const n = def.size || 1;
  return renderPixelJob(pixelJob({ id, gx: 3, gy: 4, size: n, w: n, h: n, level: 1, variant: 0, rotation: 0, damage, health: 100 - damage, ruined: damage >= 100, ...over }, def, over.hour || 0.4, SUMMER, S));
};
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

/** Píxeles pintados en la franja alta del edificio sano (las 14 filas lógicas desde su punto más alto). */
const crown = (pc, from) => { let n = 0; for (let i = from * pc.pw * 4 + 3; i < (from + 28) * pc.pw * 4; i += 4) if (pc.data[i]) n++; return n; };
const topRow = (pc) => { let i = 3; while (!pc.data[i]) i += 4; return Math.floor(i / 4 / pc.pw); };

test('daños: el grado sube con el daño y la ruina es un grado aparte', () => {
  assert.deepEqual([0, 10, 20, 45, 70, 100].map((d) => damageTier({ health: 100 - d })), [0, 0, 1, 2, 3, 4]);
});

test('daños: cada edificio cambia en cada grado y la ruina es mucho más baja', () => {
  for (const id of ['residential_low', 'residential_high', 'commercial_store', 'commercial_tower', 'service_hospital', 'service_university', 'utility_water_tower']) {
    const all = [0, 20, 45, 70, 100].map((d) => draw(id, d));
    const steps = all.map((o) => o.comp);
    const top = topRow(all[0].body);
    for (let i = 1; i < 5; i++) assert.ok(!same(steps[i - 1], steps[i]), `${id}, grado ${i}`);
    assert.ok(crown(all[4].body, top) < crown(all[0].body, top) * 0.65, `${id}: en ruinas ya no llega a su altura (${crown(all[4].body, top)} de ${crown(all[0].body, top)})`);
    assert.ok(same(draw(id, 70).comp, steps[3]), `${id}: siempre se rompe igual`);
  }
});

test('daños: todas las construcciones se dibujan rotas, de cerca y de lejos, y sueltan polvo', () => {
  for (const id of Object.keys(CONFIG.BUILDINGS).filter((k) => k !== 'road' && !CONFIG.BUILDINGS[k].zone && PIXEL_ART_IDS.has(k))) {
    const far = draw(id, 100, 1);
    assert.equal(far.S, 1, id);
    assert.equal(far.body.pw, draw(id, 0, 1).body.pw, `${id}: mismo tamaño de imagen`);
    assert.ok(far.comp.opaqueCount() > 50, id);
  }
  assert.ok(draw('residential_low', 70).emitters.some((e) => e.dust === 3), 'polvo al estar inestable');
  assert.ok(!draw('residential_low', 45).emitters.some((e) => e.dust), 'sin polvo mientras aguanta');
});

test('daños: en marcha, tiembla antes de caer, se hunde una sola vez y no repite', () => {
  const log = { spawn: 0, fell: 0, end: 0, down: [] };
  const life = new WreckLife({ spawn: () => { log.spawn++; }, fell: () => { log.fell++; }, ghost: () => ({ move: (d) => log.down.push(d), end: () => { log.end++; } }) }, () => 0.3);
  const obj = { sprite: { x: 100, y: 50 }, footX: 100, footY: 60 };
  assert.equal(life.see('b1', obj, 3, null, 2, true), null, 'al cargar la partida no pasa nada');
  let moved = false;
  for (let i = 0; i < 800; i++) { life.update(1); if (obj.sprite.x !== 100) moved = true; }
  assert.ok(moved && log.spawn > 0, 'cruje y suelta cascotes');
  assert.equal(life.see('b1', obj, 4, {}, 2, true), 'fall');
  assert.equal(life.see('b1', obj, 4, {}, 2, true), null);
  assert.equal(life.unstable.size, 0);
  for (let i = 0; i < FALL + 2; i++) life.update(1);
  assert.deepEqual([log.fell, log.end, life.falls.length], [1, 1, 0]);
  assert.ok(log.down.every((d, i) => !i || d >= log.down[i - 1]), 'solo baja');
  // el golpe que no lo tumba: sacudida y vuelta a su sitio
  const hit = { sprite: { x: 10, y: 5 }, footX: 10, footY: 9, tier: 1 };
  assert.equal(life.see('b2', hit, 2, null, 1, true), 'hit');
  for (let i = 0; i <= JOLT; i++) life.jolt([hit], 1);
  assert.equal(hit.sprite.x, 10);
  // fuera de la pantalla o ya reparado: sin espectáculo
  assert.equal(life.see('b3', { sprite: { x: 0, y: 0 }, tier: 3 }, 4, {}, 1, false), null);
  assert.equal(life.see('b2', hit, 0, null, 1, true), null);
  assert.deepEqual([sink(0), sink(FALL)], [{ down: 0, alpha: 1 }, { down: 1, alpha: 0 }]);
  assert.equal(creak(JOLT + 1, 0), 0);
});

test('daños: solo el que está a punto de caer lleva señal de peligro y balizas', () => {
  const sign = (d) => draw('service_hospital', d).emitters.find((e) => e.sign);
  assert.ok(!sign(45) && !sign(100));
  const e = sign(70);
  assert.equal(e.lamps.length, 3);
  assert.ok(e.sign[1] < e.y, 'la señal flota por encima de lo que queda en pie');
  assert.ok(renderWarning(2).opaqueCount() > 200);
  assert.ok(renderBeacon(true, 2).opaqueCount() > renderBeacon(false, 2).opaqueCount(), 'encendida tiene halo');
});

test('daños: el leve se nota de lejos en los edificios bajos, sin llegar al serio, y siguen en uso', () => {
  const changed = ({ comp: a, body }, { comp: b }) => { // manchas de 3×3 del edificio (no del jardín) que cambian a la vista
    let [n, m] = [0, 0];
    for (let y = 1; y < a.ph - 1; y += 3) for (let x = 1; x < a.pw - 1; x += 3) {
      const s = new Float64Array(8);
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (let q = 0; q < 4; q++) { const k = ((y + j) * a.pw + x + i) * 4 + q; s[q] += a.data[k] / 9; s[q + 4] += b.data[k] / 9; }
      if (s[3] < 60 || !body.data[(y * a.pw + x) * 4 + 3]) continue;
      m++;
      if (Math.hypot(s[0] - s[4], s[1] - s[5], s[2] - s[6]) > 34) n++;
    }
    return n / m;
  };
  for (const id of ['residential_low', 'commercial_store', 'service_police', 'service_school', 'commercial_market']) {
    const [ok, mild, serious] = [0, 20, 45].map((d) => draw(id, d, 1));
    assert.ok(changed(ok, mild) > 0.24, `${id}: ${changed(ok, mild).toFixed(2)}`);
    assert.ok(changed(ok, serious) > changed(ok, mild) * 1.2, `${id}: el serio se nota más`);
  }
  assert.ok(!same(draw('utility_battery', 0).comp, draw('utility_battery', 20).comp), 'también las baterías');
  const smoke = (d) => draw('residential_low', d).emitters.length;
  assert.equal(smoke(20), smoke(0), 'con daño leve la chimenea sigue echando humo');
});
