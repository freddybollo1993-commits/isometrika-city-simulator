/**
 * TRABAJADOR DE HORNEADO
 * Dibuja edificios, árboles y el terreno en pixel art fuera del hilo principal. Recibe { id, kind, params } y devuelve
 * las tres capas (volumen, suelo y composición) como búferes RGBA transferibles; el motor GPU los
 * pasa a lienzos y de ahí a texturas (sin ImageBitmap, que algunos móviles toleran mal). Si algo
 * falla, responde con { id, error } y el motor vuelve a hornear en el hilo principal.
 */

import { renderPixelJob } from './pixel-buildings.js';
import { paintMap } from './terrain-art.js';
import { renderVehicle } from './vehicle-art.js';
import { renderCreature } from './creature-model.js';
import { paintGrassChunk } from './ground-hd.js';
import { nightGlow } from './night-glow.js';
import { paintIsland } from './title-art.js';

const layer = (pc) => ({ w: pc.pw, h: pc.ph, buf: pc.data.buffer });

self.onmessage = (e) => {
  const { id, kind, params } = e.data;
  try {
    if (kind === 'terrain') {
      // suelo de todo el mapa (terrain-baker.js)
      const t = paintMap(params.d, params.look);
      self.postMessage({ id, terrain: t }, [t, ...t.around].map((i) => i.data.buffer));
      return;
    }
    if (kind === 'grass') {
      const { d, look, cx, cy, S } = params; // trozo de césped de cerca (terrain-hd.js); null si no hay nada que pintar
      const g = paintGrassChunk(d, look, cx, cy, S);
      self.postMessage({ id, grass: g && { w: g.w, h: g.h, data: g.data } }, g ? [g.data.buffer] : []);
      return;
    }
    if (kind === 'island') {
      const t = paintIsland(params); // suelo de la portada (title-scene.js)
      self.postMessage({ id, island: { w: t.w, h: t.h, originX: t.originX, originY: t.originY, buf: t.data.buffer } }, [t.data.buffer]);
      return;
    }
    if (kind === 'vehicle') {
      const v = renderVehicle(params);
      const agent = layer(new v.canvas.constructor(v.W, v.H, v.ox, v.oy, v.S)); // copia: el original se queda en la caché
      new Uint8ClampedArray(agent.buf).set(v.canvas.data);
      const glow = params.night ? nightGlow([v.canvas]) : null; // faros
      self.postMessage({ id, agent, glow, ox: v.ox, oy: v.oy, S: v.S }, glow ? [agent.buf, glow.data.buffer] : [agent.buf]);
      return;
    }
    if (kind === 'creature') {
      const c = renderCreature(params);
      const agent = layer(c.canvas);
      self.postMessage({ id, agent, glow: c.glow, ox: c.ox, oy: c.oy, S: c.S }, c.glow ? [agent.buf, c.glow.data.buffer] : [agent.buf]);
      return;
    }
    const out = renderPixelJob({ kind, params }); // el mismo camino que el hilo principal: luz, daños y vecinos
    const body = layer(out.body);
    const ground = layer(out.ground);
    const comp = layer(out.comp);
    const { life } = out; // vecinos vivos del edificio (life-kit.js)
    const moved = [body.buf, ground.buf, comp.buf];
    const glow = out.glow || null; // halo de las luces (night-glow.js)
    if (glow) moved.push(glow.data.buffer);
    if (life) moved.push(life.nav.buffer);
    if (life && life.dep) moved.push(life.dep.buffer);
    self.postMessage({ id, body, ground, comp, ox: out.ox, oy: out.oy, S: out.S, emitters: out.emitters, glints: out.glints, life, glow }, moved);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message ? err.message : err) });
  }
};
