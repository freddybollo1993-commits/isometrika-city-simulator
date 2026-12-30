/**
 * TRABAJADOR DE HORNEADO
 * Dibuja edificios, árboles y el terreno en pixel art fuera del hilo principal. Recibe { id, kind, params } y devuelve
 * las tres capas (volumen, suelo y composición) como búferes RGBA transferibles; el motor GPU los
 * pasa a lienzos y de ahí a texturas (sin ImageBitmap, que algunos móviles toleran mal). Si algo
 * falla, responde con { id, error } y el motor vuelve a hornear en el hilo principal.
 */

import { renderPixelJob } from './pixel-buildings.js';
import { paintTerrain } from './terrain-art.js';
import { renderVehicle } from './vehicle-art.js';
import { renderCreature } from './creature-model.js';

const layer = (pc) => ({ w: pc.pw, h: pc.ph, buf: pc.data.buffer });

self.onmessage = (e) => {
  const { id, kind, params } = e.data;
  try {
    if (kind === 'terrain') {
      // suelo de todo el mapa (terrain-baker.js)
      const t = paintTerrain(params.d, params.look, params.seed || 0);
      self.postMessage({ id, terrain: { w: t.w, h: t.h, originX: t.originX, buf: t.data.buffer } }, [t.data.buffer]);
      return;
    }
    if (kind === 'vehicle') {
      const v = renderVehicle(params);
      const agent = layer(new v.canvas.constructor(v.W, v.H, v.ox, v.oy, v.S)); // copia: el original se queda en la caché
      new Uint8ClampedArray(agent.buf).set(v.canvas.data);
      self.postMessage({ id, agent, ox: v.ox, oy: v.oy, S: v.S }, [agent.buf]);
      return;
    }
    if (kind === 'creature') {
      const c = renderCreature(params);
      const agent = layer(c.canvas);
      self.postMessage({ id, agent, ox: c.ox, oy: c.oy, S: c.S }, [agent.buf]);
      return;
    }
    const out = renderPixelJob({ kind, params }); // el mismo camino que el hilo principal: luz, daños y vecinos
    const body = layer(out.body);
    const ground = layer(out.ground);
    const comp = layer(out.comp);
    const { life } = out; // vecinos vivos del edificio (life-kit.js)
    const moved = [body.buf, ground.buf, comp.buf];
    if (life) moved.push(life.nav.buffer);
    if (life && life.dep) moved.push(life.dep.buffer);
    self.postMessage({ id, body, ground, comp, ox: out.ox, oy: out.oy, S: out.S, emitters: out.emitters, glints: out.glints, life }, moved);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message ? err.message : err) });
  }
};
