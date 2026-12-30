import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunOf, followSun, isDark, darkness, isShut, clockText } from '../js/game/hours.js';
import { skyTint } from '../js/engine/pixel/pixel-buildings.js';

const SPRING = 15.5; const SUMMER = 45.5; const AUTUMN = 75.5; const WINTER = 105.5; // mitad de cada estación
const secondsOfLight = (day) => sunOf(Math.round(day)).light * 40;

test('la luz sigue a la estación: 20 y 20 en primavera y otoño, 24 y 16 en verano, 16 y 24 en invierno', () => {
  for (const [day, secs] of [[SPRING, 20], [SUMMER, 24], [AUTUMN, 20], [WINTER, 16]]) {
    assert.ok(Math.abs(secondsOfLight(day) - secs) < 0.2, `día ${day}: ${secondsOfLight(day).toFixed(1)} s`);
  }
  let mean = 0;
  for (let d = 1; d <= 120; d++) mean += secondsOfLight(d) / 120;
  assert.ok(Math.abs(mean - 20) < 0.05, 'en el año, tanta luz como noche');
  for (let d = 1; d <= 120; d++) assert.ok(Math.abs(secondsOfLight(d + 1) - secondsOfLight(d)) < 0.25, 'de un día a otro apenas cambia');
});

test('se hace de noche una sola vez al día y el cielo no da saltos en ninguna estación', () => {
  for (const day of [16, 46, 76, 106]) {
    followSun(day);
    let flips = 0;
    let dark = 0;
    for (let p = 0.001; p <= 1; p += 0.001) {
      if (isDark(p) !== isDark(p === 0.001 ? 0.9999 : p - 0.001)) flips++;
      if (isDark(p)) dark++;
      const a = skyTint(p);
      assert.ok(Math.abs(darkness(p) - darkness(Math.max(0.0005, p - 0.001))) < 0.03, `salto el día ${day} en ${p.toFixed(3)}`);
      assert.ok(!a || (a.alpha >= 0 && a.alpha <= 0.73));
    }
    assert.ok(flips <= 2, `día ${day}: ${flips} cambios`);
    assert.ok(Math.abs(dark / 1000 - (1 - sunOf(day).light)) < 0.04, `día ${day}: ${dark}`);
    assert.ok(Math.abs(darkness(0.0001) - darkness(0.9999)) < 0.02, 'la medianoche del reloj enlaza');
  }
  followSun(0);
});

test('las tiendas cierran por reloj, no por el sol: en invierno siguen abiertas ya de noche', () => {
  followSun(106);
  assert.ok(isDark(0.47) && !isShut('commercial_store', 0.47), `${clockText(0.47)}: de noche y abierta`);
  followSun(46);
  assert.ok(!isDark(0.52) && isShut('commercial_store', 0.52), `${clockText(0.52)}: con sol y ya cerrada`);
  followSun(0);
  assert.ok(!isShut('service_hospital', 0.9));
});
