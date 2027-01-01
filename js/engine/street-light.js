/**
 * LUZ DE LA CALLE SOBRE QUIEN PASA (de noche y de cerca)
 * Las farolas y los escaparates apuntan dónde alumbran (nightGlow, `lights`) y los faros de los coches se mueven
 * con ellos. Cada peatón o vehículo pregunta por la luz de su sitio: recibe un toque de claridad por el lado del
 * que viene, del color de esa luz, y proyecta su sombra hacia el contrario.
 *
 * La claridad es una copia de la figura que se SUMA encima de la oscuridad, recortada en escalones por el lado
 * iluminado; se calcula una vez por imagen y lado. `lightAt`, `litPixels` y `shadowPixels` no tocan Pixi.
 */

import { hide, show, enter } from './depth.js';
const CELL = 3; // casillas por celda del índice: ninguna luz llega más lejos
const SIDES = 8; // direcciones de sombra
const LEVELS = [0, 0.4, 0.66, 0.92]; // claridad en tres escalones
const BEAM = { reach: 2.6, power: 0.95, color: [255, 238, 190] };
const POOL = 260; // sprites de luz como mucho
const NEW_CUT = 2; // y de las recortadas (algo les tapa), que no se pueden guardar
const NEW_LIT = 4; // imágenes iluminadas que se calculan por fotograma: las demás esperan al siguiente

const NONE = [];
const cellKey = (i, j) => (i + 512) * 4096 + j + 512; // número en vez de texto: se consulta miles de veces por segundo
const gridOf = (x, y) => [(x / 16 + y / 8) / 2, (y / 8 - x / 16) / 2];

/** Índice de luces fijas por celdas del mapa. Cada luz: { x, y, power, reach, color } en píxeles de mundo. */
export class LightMap {
  constructor() { this.cells = new Map(); this.count = 0; }

  clear() { this.cells.clear(); this.count = 0; }

  add(l) {
    [l.u, l.v] = gridOf(l.x, l.y);
    const k = cellKey(Math.floor(l.u / CELL), Math.floor(l.v / CELL));
    if (!this.cells.has(k)) this.cells.set(k, []);
    this.cells.get(k).push(l);
    this.count++;
  }

  /** Lo que alumbra en (x, y): intensidad 0–1, dirección en pantalla hacia la luz y su color. */
  at(x, y, beams = [], self = null) {
    const [u, v] = gridOf(x, y);
    const sum = [0, 0, 0, 0, 0, 0, 0]; // total, x, y, r, g, b, la más fuerte
    const cu = Math.floor(u / CELL);
    const cv = Math.floor(v / CELL);
    for (let j = cv - 1; j <= cv + 1; j++) for (let i = cu - 1; i <= cu + 1; i++) {
      for (const l of this.cells.get(cellKey(i, j)) || NONE) {
        const d = Math.hypot(l.u - u, l.v - v);
        if (d < l.reach) mixIn(sum, l, l.power * (1 - d / l.reach) ** 1.4, l.x - x, (l.y - y) * 2);
      }
    }
    for (const b of beams) {
      if (b.who === self) continue;
      const du = u - b.u;
      const dv = v - b.v;
      const ahead = du * b.du + dv * b.dv;
      const aside = Math.abs(du * b.dv - dv * b.du);
      if (ahead <= 0.05 || ahead > BEAM.reach || aside > 0.22 + ahead * 0.32) continue; // fuera del cono
      mixIn(sum, BEAM, BEAM.power * (1 - ahead / BEAM.reach) * (1 - aside / (0.3 + ahead * 0.36)), b.x - x, (b.y - y) * 2);
    }
    if (sum[0] < 0.09) return null;
    const n = Math.hypot(sum[1], sum[2]);
    return { level: Math.min(1, sum[0]), dx: sum[1] / (n || 1), dy: sum[2] / (n || 1), focus: n / sum[0], color: [sum[3] / sum[0], sum[4] / sum[0], sum[5] / sum[0]] };
  }
}

function mixIn(sum, l, k, dx, dy) {
  if (k <= 0) return;
  const d = Math.hypot(dx, dy) || 1;
  sum[0] += k;
  sum[1] += (dx / d) * k;
  sum[2] += (dy / d) * k;
  for (let c = 0; c < 3; c++) sum[3 + c] += l.color[c] * k;
}

/** Faros de los coches: un cono por delante de cada uno. */
export function beamsOf(agents) {
  const out = [];
  for (const a of agents) {
    if (a.kind !== 'car' || a.state === 'parked' || a.inside) continue; // aparcados, con los faros apagados
    const [du, dv] = [[1, 0], [0, 1], [-1, 0], [0, -1]][a.dir];
    const u = a.px + du * 0.45;
    const v = a.py + dv * 0.45;
    out.push({ who: a, u, v, du, dv, x: (u - v) * 16, y: (u + v) * 8 });
  }
  return out;
}

/** Lado iluminado de la figura: 'l', 'r', 'f' (de frente: la luz está más cerca de la cámara) o 'b' (a contraluz). */
export function sideOf(light) {
  if (light.focus < 0.3) return 'f'; // rodeado de luces: sin lado claro
  if (Math.abs(light.dx) >= Math.abs(light.dy) * 0.62) return light.dx < 0 ? 'l' : 'r';
  return light.dy > 0 ? 'f' : 'b';
}

/**
 * Copia iluminada de una figura (RGBA de w×h): solo queda lo que mira a la luz, en escalones duros.
 * @returns {Uint8ClampedArray} para sumar sobre la noche
 */
export function litPixels(px, w, h, side) {
  const out = new Uint8ClampedArray(px.length);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] === 255;
  const reach = Math.max(6, Math.round(Math.min(w, h) * 0.24));
  const put = (x, y, k) => {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, px[i + c] * 0.86 + 34);
    out[i + 3] = Math.max(out[i + 3], k * 255);
  };
  const step = (d) => (d < 2 ? 1 : d < reach * 0.42 ? 0.72 : d < reach * 0.72 ? 0.42 : d < reach ? 0.2 : 0.07);
  if (side === 'l' || side === 'r') {
    for (let y = 0; y < h; y++) {
      let d = -1;
      for (let i = 0; i < w; i++) {
        const x = side === 'l' ? i : w - 1 - i;
        if (!solid(x, y)) continue;
        d = d < 0 ? 0 : d + 1;
        put(x, y, step(d));
      }
    }
    return out;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y)) continue;
    if (side === 'f') put(x, y, solid(x + 1, y) && solid(x - 1, y) && solid(x, y - 1) ? 0.62 : 0.3);
    else {
      let d = 0; // contraluz: solo el canto de arriba y los lados
      while (d < 3 && solid(x, y - d - 1) && solid(x - d - 1, y) && solid(x + d + 1, y)) d++;
      put(x, y, d === 0 ? 1 : d === 1 ? 0.6 : 0.06);
    }
  }
  return out;
}

const SHADOW = { W: 80, H: 48 };
/** Sombra alargada en el suelo hacia la dirección `k` (0–7), en píxeles de arte (4 por píxel lógico). */
export function shadowPixels(k) {
  const { W, H } = SHADOW;
  const data = new Uint8ClampedArray(W * H * 4);
  const a = (k / SIDES) * Math.PI * 2;
  const [ex, ey] = [Math.cos(a) * 34, Math.sin(a) * 17];
  const len = ex * ex + ey * ey;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5 - W / 2;
    const py = y + 0.5 - H / 2;
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / len));
    const r = 5.2 - t * 1.4;
    const d = Math.hypot(px - ex * t, (py - ey * t) * 1.7);
    if (d > r) continue;
    const fade = t < 0.45 ? 1 : t < 0.75 ? 0.7 : 0.38;
    data.set([12, 14, 38, 150 * fade], (y * W + x) * 4);
  }
  return data;
}

export class StreetLight {
  /** @param {{shade:Container, lit:Container}} layers sombras debajo, claridad encima; las dos sobre la oscuridad */
  constructor(layers, { Sprite, Texture, store }) {
    this.layers = layers;
    this.store = store; // láminas de imágenes (atlas.js)
    this.Sprite = Sprite;
    this.Texture = Texture;
    this.map = new LightMap();
    this.beams = [];
    this.shadeTex = [];
    this.on = false;
    this.tick = 0;
  }

  /** Empieza el fotograma. `objects`: edificios del motor, cada uno con las luces de su dibujo. */
  begin(on, objects, agents, view) {
    this.on = on;
    this.n = 0;
    this.made = 0;
    if (!on) return;
    this.beams = beamsOf(agents);
    if (this.tick++ % 20 === 0) {
      this.map.clear();
      this.solids = [];
      for (const [, { entry, sprite }] of objects) {
        if (!entry || !sprite || sprite.renderable === false) continue;
        const bx = sprite.x - entry.offX;
        const by = sprite.y - entry.offY;
        const { life } = entry;
        if (life && life.dep && bx + life.w * 16 > view.x0 && bx - life.h * 16 < view.x1) this.solids.push({ life, bx, by, sprite });
        for (const [x, y, power, reach, r, g, b] of entry.lights || []) this.map.add({ x: bx + x, y: by + y, power, reach, color: [r, g, b] });
      }
    }
  }

  /** ¿Tapa un edificio de delante el punto (x, y)? `z` es el orden de dibujo de quien pregunta. */
  covered(x, y, z) {
    for (const { life, bx, by, sprite } of this.solids) {
      if (sprite.zIndex <= z) continue;
      const px = Math.floor((x - bx + life.ox) * life.S);
      const py = Math.floor((y - by + life.oy) * life.S);
      if (px >= 0 && py >= 0 && px < life.pw && py < life.ph && life.dep[py * life.pw + px]) return true;
    }
    return false;
  }

  /**
   * Ilumina una figura ya colocada.
   * @param {Sprite} s     sprite de la figura
   * @param {object} art   dueño de la imagen: guarda sus copias iluminadas en `art.lit`
   * @param {Function} px  () → { data, w, h } de la imagen de `art`
   * @param {{x,y,z,size?:number, self?:object}} at  pies en el mundo, orden de dibujo y tamaño de la sombra
   * @param {{lit?:Sprite, shade?:Sprite}} own  sprites propios de quien pregunta: la luz se queda puesta entre un
   *   cálculo y el siguiente, sin repetirlo en cada fotograma
   */
  cast(s, art, px, { x, y, z, size = 1, self = null }, own) {
    // (no se apaga para volver a encender: cada cambio de visibilidad rehace la lista de dibujo)
    if (!this.on || this.n >= POOL || s.alpha <= 0.05) { StreetLight.off(own); return; }
    const light = this.map.at(x, y, this.beams, self);
    if (!light || this.covered(x, y - 3, z)) { StreetLight.off(own); return; }
    const level = light.level > 0.6 ? 3 : light.level > 0.3 ? 2 : 1;
    let side = sideOf(light);
    if (s.scale.x < 0 && (side === 'l' || side === 'r')) side = side === 'l' ? 'r' : 'l'; // figura espejada
    const texture = art.loose ? this._loose(art, side) : this._kept(art, side, px);
    if (!texture) { StreetLight.off(own); return; }
    this.n++;
    const o = this._take(own, 'lit', this.layers.lit, 'add');
    o.texture = texture;
    o.anchor.copyFrom(s.anchor);
    o.scale.copyFrom(s.scale);
    o.position.copyFrom(s.position);
    o.alpha = LEVELS[level] * s.alpha;
    o.tint = (Math.round(light.color[0]) << 16) | (Math.round(light.color[1]) << 8) | Math.round(light.color[2]);
    if (light.focus < 0.3 || light.dy > 0.85) { if (own.shade) hide(own.shade); return; } // la sombra quedaría detrás de la propia figura
    const k = ((Math.round((Math.atan2(-light.dy, -light.dx) / (Math.PI * 2)) * SIDES) % SIDES) + SIDES) % SIDES;
    if (!this.shadeTex[k]) this.shadeTex[k] = this.store.add(shadowPixels(k), SHADOW.W, SHADOW.H);
    const d = this._take(own, 'shade', this.layers.shade, 'normal');
    d.texture = this.shadeTex[k];
    d.anchor.set(0.5);
    d.scale.set(0.25 * size);
    d.position.set(x, y);
    d.alpha = [0, 0.35, 0.55, 0.75][level] * s.alpha;
  }

  /** Copia iluminada de una imagen compartida: se guarda con ella. */
  _kept(art, side, px) {
    if (!art.lit) art.lit = {};
    if (!art.lit[side]) {
      if (art.lights) return (art.lit[side] = this.store.fitted(art.lights[side], 'lit')); // llegó ya calculada (figure-desk.js)
      if (this.desk && this.desk.open) {
        const p = px();
        if (!art.number) art.number = this.arts = (this.arts || 0) + 1;
        this.desk.ask(`luz|${art.number}|${side}`, 'lit', { data: p.data, w: p.w, h: p.h, side }, (m) => {
          if (!art.gone && !(art.lit || (art.lit = {}))[side]) art.lit[side] = this.store.fitted(m.fit, 'lit');
        });
        return Object.values(art.lit)[0] || null;
      }
      if (this.made++ >= NEW_LIT) return Object.values(art.lit)[0] || null;
      const p = px();
      art.lit[side] = this.store.add(litPixels(p.data, p.w, p.h, side), p.w, p.h, 'lit');
    }
    return art.lit[side];
  }

  /** La de una figura recortada (algo le tapa) cambia a cada paso: se repinta siempre en el mismo lienzo. */
  _loose(art, side) {
    const { px, w, h } = art.loose;
    if (art.tex && art.tex.width !== w) { // otro tamaño: la anterior puede seguir puesta este fotograma, se suelta a la siguiente
      if (art.old) this.store.drop(art.old);
      art.old = art.tex;
      art.tex = null;
    }
    if (!art.tex || ((art.done !== px || art.side !== side) && this.made++ < NEW_CUT)) {
      const lit = litPixels(px, w, h, side);
      if (art.tex) this.store.write(art.tex, lit);
      else art.tex = this.store.add(lit, w, h, 'lit', { fixed: true });
      Object.assign(art, { done: px, side });
    }
    return art.tex;
  }

  _take(own, name, layer, blend) {
    if (!own[name]) {
      own[name] = new this.Sprite(this.Texture.EMPTY);
      own[name].blendMode = blend;
      enter(layer, own[name]);
    }
    show(own[name]);
    return own[name];
  }

  /** Quien llevaba esta luz sigue iluminado igual, pero se ha movido. */
  static follow(own, s, x, y) {
    if (own.lit) own.lit.position.copyFrom(s.position);
    if (own.shade) own.shade.position.set(x, y);
  }

  /** Apaga la luz y la sombra de alguien (se fue, o ya no le alumbra nada). */
  static off(own) {
    if (own.lit) hide(own.lit);
    if (own.shade) hide(own.shade);
  }

  /** Suelta las copias iluminadas de una imagen que se descarta. */
  static free(art, store) {
    art.gone = true;
    if (!art.lit) return;
    for (const t of Object.values(art.lit)) store.drop(t);
    art.lit = null;
  }
}
