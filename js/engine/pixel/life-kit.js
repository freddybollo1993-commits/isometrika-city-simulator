/**
 * DATOS PARA LA VIDA DE UN EDIFICIO
 * Con la escena en modo vivo (`stage.on`), las personas no se pintan en la imagen: se apuntan aquí con
 * su ropa y su sitio, y city-life.js las mueve en el juego. Al terminar el dibujo, `collectLife` saca lo
 * que hace falta para ello:
 *   - fijos: sentados, tras un mostrador o en alto, con la máscara de lo que tienen delante;
 *   - libres: los que pueden pasear por la parcela;
 *   - `nav`: por dónde se puede caminar (0 no, 1 al sol, 2 en sombra), a octavos de casilla;
 *   - `dep`: a qué profundidad está cada píxel del edificio, para que tape a quien pasa por detrás;
 *   - puertas y pistas deportivas.
 * Un dibujo puede decidir por su cuenta por dónde se camina con `stage.walk(u, v)`.
 */

import { stage } from './pixel-canvas.js';
import { FIG } from './people-art.js';

export { stage };
export const NAV = 8; // celdas por casilla

/** Lo más cercano de cada bloque de 8×8 píxeles de `dep`: descarta deprisa a quien nada tapa (city-life.js). */
export function nearMap({ dep, pw, ph }) {
  const bw = Math.ceil(pw / 8);
  const near = new Uint8Array(bw * Math.ceil(ph / 8));
  for (let y = 0, n = 0; y < ph; y++) for (let x = 0; x < pw; x++, n++) {
    const b = (y >> 3) * bw + (x >> 3);
    if (dep[n] > near[b]) near[b] = dep[n];
  }
  return near;
}

/** Prepara la escena para un dibujo con vecinos vivos (o la apaga). Devuelve cómo restaurarla. */
export function openStage(on, mute = false) {
  const saved = { ...stage };
  Object.assign(stage, { on: !!on, mute, tick: 1, key: 0, actors: [], doors: [], courts: [], walk: null });
  return () => Object.assign(stage, saved);
}

/** Apunta a una persona en el punto lógico (x, y) del lienzo, tal como la habría pintado el diorama. */
export function castActor(body, x, y, o) {
  if (stage.mute) return;
  stage.actors.push({ x: x - body.ox, y: y - body.oy, tick: ++stage.tick, key: stage.key, o });
}

/** Lo ya pintado desde que se apuntó a la persona le queda delante: un bit por píxel de su figura. */
function frontMask(body, a) {
  const { W, H, FOOT } = FIG;
  const { S } = body;
  const x0 = Math.round((a.x + body.ox) * S) - (W >> 1);
  const y0 = Math.round((a.y + body.oy) * S) - FOOT;
  const bits = new Uint8Array(Math.ceil((W * H) / 8));
  let any = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = x0 + i;
    const py = y0 + j;
    if (px < 0 || py < 0 || px >= body.pw || py >= body.ph) continue;
    const n = py * body.pw + px;
    if (body.data[n * 4 + 3] && (body.tick[n] >= a.tick || (body.cover && body.cover[n] > a.key + 0.04))) {
      const k = j * W + i;
      bits[k >> 3] |= 1 << (k & 7);
      any++;
    }
  }
  return any ? bits : null;
}

export function collectLife(out, kind, { w, h, front = 'u' }) {
  const { body, ground, S } = out;
  const [ox, oy] = [out.ox, out.oy];
  const [nu, nv] = [w * NAV, h * NAV];
  const nav = new Uint8Array(nu * nv);
  const solid = (px, py) => px >= 0 && py >= 0 && px < body.pw && py < body.ph && body.data[(py * body.pw + px) * 4 + 3] > 0;
  const e = Math.max(1, Math.round(S * 0.8));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = (i + 0.5) / NAV;
    const v = (j + 0.5) / NAV;
    if (stage.walk) { nav[j * nu + i] = stage.walk(u, v) ? 1 : 0; continue; }
    const px = Math.floor((ox + (u - v) * 16) * S);
    const py = Math.floor((oy + (u + v) * 8) * S);
    if (px < 0 || py < 0 || px >= ground.pw || py >= ground.ph) continue;
    const g = (py * ground.pw + px) * 4;
    if (!ground.data[g + 3]) continue;
    if (solid(px, py) || solid(px - e, py) || solid(px + e, py) || solid(px, py - e) || solid(px, py + (e >> 1))) continue;
    // ni agua ni parterres
    const [r, gr, b] = [ground.data[g], ground.data[g + 1], ground.data[g + 2]];
    if (b > r + 55 && b > gr - 10) continue;
    let vivid = 0;
    for (const [a, c] of [[0, 0], [-3, 0], [3, 0], [0, -2], [0, 2], [-5, 1], [5, -1], [2, 3], [-2, -3]]) {
      const q = g + (c * ground.pw + a) * 4;
      const [R, G, B] = [ground.data[q], ground.data[q + 1], ground.data[q + 2]];
      if (Math.max(R, B) > G && Math.max(R, G, B) - Math.min(R, G, B) > 120) vivid++;
    }
    if (vivid > 2) continue;
    nav[j * nu + i] = out.shade && out.shade[py * ground.pw + px] ? 2 : 1;
  }
  for (const [u0, u1, v0, v1] of stage.courts) {
    for (let j = Math.ceil(v0 * NAV); j < v1 * NAV - 0.5; j++) for (let i = Math.ceil(u0 * NAV); i < u1 * NAV - 0.5; i++) if (i < nu && j < nv) nav[j * nu + i] = nav[j * nu + i] || 1;
  }

  const free = (u, v) => {
    const i = Math.floor(u * NAV);
    const j = Math.floor(v * NAV);
    return i >= 0 && j >= 0 && i < nu && j < nv && nav[j * nu + i] > 0;
  };
  const actors = stage.actors.map((a) => {
    const [X, Y] = [a.x / 16, a.y / 8];
    const u = (X + Y) / 2;
    const v = (Y - X) / 2;
    const o = a.o;
    const fixed = !!o.sit || !!o.apron || o.shade === false || o.step === false || !free(u, v);
    return { x: a.x, y: a.y, u, v, fixed, o: { ...o }, mask: fixed && body.tick ? frontMask(body, a) : null };
  });

  let dep = null;
  if (body.dep) {
    dep = new Uint8Array(body.dep.length);
    const k = 250 / (w + h);
    for (let n = 0; n < dep.length; n++) if (body.dep[n] > 0 && body.data[n * 4 + 3]) dep[n] = Math.min(255, Math.max(1, Math.round(body.dep[n] * k)));
  }

  // puertas: las que apunta cada edificio; si no, el hueco transitable pegado al volumen más centrado
  const step = 1 / NAV;
  const near = (u, v) => {
    let best = null;
    let bd = 0.45;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (!nav[j * nu + i]) continue;
      const d = Math.hypot((i + 0.5) * step - u, (j + 0.5) * step - v);
      if (d < bd) { bd = d; best = [(i + 0.5) * step, (j + 0.5) * step]; }
    }
    return best;
  };
  const doors = stage.doors.map(([u, v]) => near(u, v)).filter(Boolean);
  if (!doors.length) {
    const [nf, nl] = front === 'u' ? [nu, nv] : [nv, nu];
    const at = (f, l) => (front === 'u' ? nav[l * nu + f] : nav[f * nu + l]);
    let score = 1e9;
    let pick = null;
    for (let l = 1; l < nl - 1; l++) for (let f = 4; f < nf - 1; f++) {
      if (!at(f, l) || at(f - 1, l) || at(f - 2, l) || at(f - 3, l) || at(f - 4, l)) continue;
      const [u, v] = front === 'u' ? [(f + 0.5) * step, (l + 0.5) * step] : [(l + 0.5) * step, (f + 0.5) * step];
      // detrás tiene que haber una pared más alta que una persona
      const px = Math.floor((ox + (u - v) * 16) * S);
      const py = Math.floor((oy + (u + v) * 8 - 9) * S);
      if (!solid(px, py)) continue;
      const s = Math.abs(l - nl / 2) + Math.abs(f - nf * 0.7) * 0.3;
      if (s < score) { score = s; pick = [u, v]; }
      break;
    }
    if (pick) doors.push(pick);
  }
  return { kind, w, h, front, S, ox, oy, pw: body.pw, ph: body.ph, nav, dep, depK: 250 / (w + h), actors, doors, courts: stage.courts.slice() };
}
