/**
 * TRABAJADOR DE HORNEADO
 * Dibuja edificios, árboles y el terreno en pixel art fuera del hilo principal. Recibe { id, kind, params } y devuelve
 * las tres capas (volumen, suelo y composición) como búferes RGBA transferibles; el motor GPU los
 * pasa a lienzos y de ahí a texturas (sin ImageBitmap, que algunos móviles toleran mal). Si algo
 * falla, responde con { id, error } y el motor vuelve a hornear en el hilo principal.
 */

import { renderPixelJob } from './pixel-buildings.js';
import { paintMap } from './terrain-art.js';
import { renderVehicle, renderWalker } from './vehicle-art.js';
import { FIG, figurePixels } from './people-art.js';
import { enlarge } from './enlarge.js';
import { litPixels } from '../street-light.js';
import { renderCreature } from './creature-model.js';
import { paintGrassChunk } from './ground-hd.js';
import { nightGlow } from './night-glow.js';
import { contentBox } from './fine-kit.js';
import { asLight } from '../atlas.js';
import { nearMap } from './life-kit.js';
import { paintIsland } from './title-art.js';
import { BakeStore, pack } from './bake-store.js';
import { ART_BUILD } from '../../version.js';

const layer = (pc) => ({ w: pc.pw, h: pc.ph, buf: pc.data.buffer });
/**
 * La misma capa sin sus bordes vacíos (a S = 8 más de la mitad de la memoria de vídeo sería aire) y con el color ya
 * multiplicado por su transparencia: el motor la sube a la GPU tal cual, sin pasar por un lienzo.
 */
const tight = (pc) => {
  const [x0, y0, w, h] = contentBox(pc.data, pc.pw, pc.ph);
  const src = new Uint32Array(pc.data.buffer);
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) out.set(src.subarray((y0 + y) * pc.pw + x0, (y0 + y) * pc.pw + x0 + w), y * w);
  for (let i = 0; i < out.length; i++) {
    const a = out[i] >>> 24;
    if (a === 255 || a === 0) { if (!a) out[i] = 0; continue; }
    const c = out[i];
    const mul = (sh) => Math.round((((c >>> sh) & 255) * a) / 255) << sh;
    out[i] = ((a << 24) | mul(16) | mul(8) | mul(0)) >>> 0;
  }
  return { w, h, buf: out.buffer, trim: [x0, y0, pc.pw, pc.ph] };
};

/** Figuras (figure-desk.js): su imagen y, de noche, sus cuatro copias iluminadas, ya recortadas. */
const SIDES = ['l', 'r', 'f', 'b'];
const fitted = (data, w, h) => tight({ data, pw: w, ph: h });
const lights = (data, w, h) => Object.fromEntries(SIDES.map((side) => [side, fitted(litPixels(data, w, h, side), w, h)]));

const sendFigure = (msg) => self.postMessage(msg, [msg.px, msg.big, msg.fit, ...Object.values(msg.lights || {})].filter(Boolean).map((o) => o.buf || o.buffer));

/** Para el motor GPU, el halo llega ya como luz que se suma (atlas.js). */
const light = (glow, gpu) => { if (glow && gpu) { glow.data = asLight(glow.data); glow.ready = true; } return glow; };

/** Dibuja un encargo. `send(mensaje, búferes)` entrega el resultado. */
function bake({ id, kind, params, trim }, send) {
  try {
    if (kind === 'terrain') {
      // suelo de todo el mapa (terrain-baker.js)
      const t = paintMap(params.d, params.look);
      send({ id, terrain: t }, [t, ...t.around].map((i) => i.data.buffer));
      return;
    }
    if (kind === 'figure') {
      const { look, back, act, f, big, night } = params;
      const px = figurePixels({ ...look, back }, act, f);
      const { W, H } = FIG;
      const large = big ? enlarge(px, W, H) : null;
      const [shown, w, h] = big ? [large, W * 2, H * 2] : [px, W, H];
      sendFigure({ id, px, big: large, fit: fitted(shown, w, h), lights: night ? lights(shown, w, h) : null });
      return;
    }
    if (kind === 'walker') {
      const v = renderWalker(params);
      const { data, pw, ph } = v.canvas;
      sendFigure({ id, px: data.slice(), w: pw, h: ph, ox: v.ox, oy: v.oy, S: v.S, fit: fitted(data, pw, ph), lights: params.night ? lights(data, pw, ph) : null });
      return;
    }
    if (kind === 'lit') {
      sendFigure({ id, fit: fitted(litPixels(params.data, params.w, params.h, params.side), params.w, params.h) });
      return;
    }
    if (kind === 'grass') {
      const { d, look, cx, cy, S } = params; // trozo de césped de cerca (terrain-hd.js); null si no hay nada que pintar
      const g = paintGrassChunk(d, look, cx, cy, S);
      send({ id, grass: g && { w: g.w, h: g.h, data: g.data } }, g ? [g.data.buffer] : []);
      return;
    }
    if (kind === 'island') {
      const t = paintIsland(params); // suelo de la portada (title-scene.js)
      send({ id, island: { w: t.w, h: t.h, originX: t.originX, originY: t.originY, buf: t.data.buffer } }, [t.data.buffer]);
      return;
    }
    if (kind === 'vehicle') {
      const v = renderVehicle(params);
      const agent = layer(new v.canvas.constructor(v.W, v.H, v.ox, v.oy, v.S)); // copia: el original se queda en la caché
      new Uint8ClampedArray(agent.buf).set(v.canvas.data);
      const glow = light(params.night ? nightGlow([v.canvas]) : null, trim); // faros
      send({ id, agent, glow, ox: v.ox, oy: v.oy, S: v.S }, glow ? [agent.buf, glow.data.buffer] : [agent.buf]);
      return;
    }
    if (kind === 'creature') {
      const c = renderCreature(params);
      const agent = layer(c.canvas);
      light(c.glow, trim);
      send({ id, agent, glow: c.glow, ox: c.ox, oy: c.oy, S: c.S }, c.glow ? [agent.buf, c.glow.data.buffer] : [agent.buf]);
      return;
    }
    const out = renderPixelJob({ kind, params }); // el mismo camino que el hilo principal: luz, daños y vecinos
    if (params.asGhost) { // vista previa de lo que se va a construir: una sola imagen con suelo y volumen
      const ghost = tight(out.comp);
      send({ id, ghost, ox: out.ox, oy: out.oy, S: out.S }, [ghost.buf]);
      return;
    }
    const crop = (out.S >= 8 || trim) && kind !== 'wildtree' ? tight : layer; // los árboles se mecen sobre su lienzo entero
    const body = crop(out.body);
    const ground = crop(out.ground);
    const comp = (out.S < 8 && !trim) || params.comp ? layer(out.comp) : null; // el motor GPU la compone si hace falta
    const { life } = out; // vecinos vivos del edificio (life-kit.js)
    const moved = [body.buf, ground.buf];
    if (comp) moved.push(comp.buf);
    const glow = light(out.glow || null, trim); // halo de las luces (night-glow.js)
    if (glow) moved.push(glow.data.buffer);
    if (life) moved.push(life.nav.buffer);
    if (life && life.dep) {
      life.near = nearMap(life);
      moved.push(life.dep.buffer, life.near.buffer);
    }
    send({ id, body, ground, comp, ox: out.ox, oy: out.oy, S: out.S, emitters: out.emitters, glints: out.glints, life, glow }, moved);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message ? err.message : err) });
  }
}

// ---------------------------------------------------------------------------
// Turnos: primero se entrega lo que ya está guardado de otra vez (bake-store.js) y luego se dibuja lo que falta
// ---------------------------------------------------------------------------

/** Lo que se guarda: lo de la ciudad. Las personas salen en un instante, y las criaturas y las vistas previas apenas se repiten. */
const KEPT = (kind, params) => !['figure', 'walker', 'lit', 'creature'].includes(kind) && !params.asGhost;
// en el ordenador del programador los dibujos cambian sin cambiar de versión: allí solo se guardan al probarlo
const LOCAL = ART_BUILD === 'sin-sellar' || (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname) && !ART_BUILD.startsWith('prueba'));
const store = LOCAL ? null : new BakeStore(ART_BUILD);

const todo = [];
let looking = 0;
let turn = false;
const next = new MessageChannel(); // cede el paso entre dibujo y dibujo, para que entren los encargos nuevos
next.port1.onmessage = () => {
  turn = false;
  if (looking || !todo.length) return;
  const { job, key } = todo.shift();
  bake(job, (msg, moved) => {
    const copy = key && !store.off ? pack({ ...msg, id: 0 }) : null; // antes de entregar los búferes
    self.postMessage(msg, moved);
    if (copy) store.put(key, copy);
  });
  go();
};
function go() {
  if (turn || looking || !todo.length) return;
  turn = true;
  next.port2.postMessage(0);
}

self.onmessage = async (e) => {
  const job = e.data;
  let key = null;
  if (store && !store.off && KEPT(job.kind, job.params)) {
    looking++;
    try {
      key = store.key(job.kind, job.params, job.trim);
      const hit = await store.get(key);
      if (hit) { self.postMessage({ ...hit.msg, id: job.id }, hit.moved); return; }
    } catch { key = null; } finally { looking--; go(); }
  }
  todo.push({ job, key });
  go();
};
