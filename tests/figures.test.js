import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, figurePixels, poseOf } from '../js/engine/pixel/people-art.js';

const PEOPLE = [
  { seed: 3, shirt: '#2f6fd0', pants: '#1e293b' },
  { seed: 9, shirt: '#dc3b32', pants: '#334155', fem: true, hat: '#b9472f', carry: 'bag', pack: '#d9542c' },
  { seed: 12, shirt: '#16a34a', pants: '#334155', child: true },
  { seed: 7, shirt: '#16a34a', pants: '#334155', old: true, tie: '#dc2626', vest: true, warm: true },
];

test('las posturas que se dan por repetidas se dibujan exactamente igual', () => {
  for (const [act, { n }] of Object.entries(ACTS)) {
    for (let f = 0; f < n; f++) {
      const same = poseOf(act, f);
      assert.ok(same >= 0 && same <= f, `${act} ${f} → ${same}`);
      if (same === f) continue;
      for (const look of PEOPLE) {
        for (const back of [false, true]) {
          assert.deepEqual(figurePixels({ ...look, back }, act, f), figurePixels({ ...look, back }, act, same), `${act} ${f} no es como ${same}`);
        }
      }
    }
  }
});
