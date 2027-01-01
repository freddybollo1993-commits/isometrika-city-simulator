/**
 * AMBIENTE VIVO: partículas pequeñas que acompañan a la hora y a la estación.
 *   primavera, pétalos · verano, mariposas y polen · otoño, hojas · invierno, copos
 *   de noche (sin nieve), luciérnagas · de día, bandadas de pájaros y destellos en las ventanas
 *
 * Solo existen dentro de la vista y con el zoom cercano, con un tope fijo. El movimiento va por tiempo
 * (`step`: fotogramas de 60 Hz transcurridos), así que es igual en una pantalla de 60 que en una de 120.
 * `AmbientSim` decide qué hay y dónde (sin DOM, se prueba en Node); `AmbientLife` lo dibuja con Pixi.
 */

import { hex, shade } from './pixel/pixel-canvas.js';
import { enlarge } from './pixel/enlarge.js';
import { hide, show } from './depth.js';

export const MAX_AMBIENT = 70;
const MIN_ZOOM = 1.2;

// Dibujos: cada letra es un píxel de la paleta de su especie ('.' vacío). Se ven a cuarto de píxel lógico.
const ART = {
  leaf: { frames: [['..a.', '.aab', 'aab.', '.b..'], ['....', 'aaab', '.abb', '....'], ['.a..', '.aa.', '.bab', '..b.']], tints: ['#d9822b', '#c9502e', '#e0b23a', '#a8432f'] },
  petal: { frames: [['.a.', 'aab', '.b.'], ['...', 'aab', '...'], ['a..', 'ab.', '.b.']], tints: ['#f9b4d0', '#f48fb8', '#fde0ec'] },
  flake: { frames: [['.a.', 'aaa', '.a.'], ['a.a', '.a.', 'a.a']], tints: ['#ffffff', '#e3f0fb'] },
  speck: { frames: [['a']], tints: ['#dcefff'] },
  pollen: { frames: [['a.', '.b'], ['.a', 'b.']], tints: ['#fff4b8', '#fdf9df'] },
  butterfly: { frames: [['aa..aa', 'aabbaa', '.akka.', 'aabbaa'], ['.a..a.', '.abba.', '..kk..', '.abba.'], ['..aa..', '..bb..', '..kk..', '..bb..'], ['.a..a.', '.abba.', '..kk..', '.abba.']], tints: ['#f59e0b', '#60a5fa', '#f472b6', '#fde047', '#ffffff'] },
  firefly: { frames: [['..b..', '.aaa.', 'bacab', '.aaa.', '..b..'], ['.....', '..a..', '.aca.', '..a..', '.....']], tints: ['#d9ff6a'] },
  bird: { frames: [['aa.....aa', '.aaa.aaa.', '...aka...', '....k....'], ['.........', 'aaaakaaaa', '...aka...', '....k....'], ['...aka...', '.aaakaaa.', 'aa..k..aa', '.........'], ['.........', 'aaaakaaaa', '...aka...', '....k....']], tints: ['#f4f6fa', '#4b5568'] },
  sparkle: { frames: [['.......', '...c...', '..cac..', '...c...', '.......'], ['...c...', '...a...', 'ccaaacc', '...a...', '...c...'], ['.......', '...c...', '..cac..', '...c...', '.......']], tints: ['#ffffff'] },
};
export const SPECIES = Object.keys(ART);

// De muy cerca (S ≥ 8) la mariposa tiene su propio dibujo, con el doble de píxeles: alas con ocelos, cuerpo y antenas.
const HALF = ['...a...a...', '..aaa.aaa..', '..acakaca..', '..aabkbaa..', '...abkba...', '...bbkbb...', '...acbca...', '....a.a....', '...........'];
const FINE = {
  butterfly: [
    ['.aa.....aa.', 'aaaak.kaaaa', 'acaaakaaaca', 'aaaabkbaaaa', '.baabkbaab.', '..bbbkbbb..', '..acbkbca..', '..aab.baa..', '...a...a...'],
    HALF,
    ['....k.k....', '....aaa....', '....aka....', '....bkb....', '....bkb....', '.....k.....', '....bbb....', '....a.a....', '...........'],
    HALF,
  ],
};

/** Qué puede aparecer con esta estación y hora, con el número al que se tiende. */
export function ambientMix(look, night) {
  const cold = look.snow > 0.3;
  if (cold) return { flake: 34, speck: 20 };
  const autumn = look.tint > 0.45 && look.cover > 0.05;
  if (night) return { firefly: autumn ? 5 : 14, ...(autumn ? { leaf: 7 } : {}) };
  if (autumn) return { leaf: 22, pollen: 4 };
  const spring = look.phase >= 0.05 && look.phase < 0.27;
  return spring ? { petal: 16, butterfly: 6, pollen: 6 } : { butterfly: 7, pollen: 12, petal: 3 };
}

export class AmbientSim {
  constructor(random = Math.random) {
    this.random = random;
    this.list = [];
    this.time = 0;
    this.nextFlock = 240;
  }

  _spot(view) {
    const r = this.random;
    return [view.x0 + r() * (view.x1 - view.x0), view.y0 + r() * (view.y1 - view.y0)];
  }

  _add(kind, x, y, over = {}) {
    if (this.list.length >= MAX_AMBIENT) return;
    const r = this.random;
    const p = { kind, x, y, vx: 0, vy: 0, age: 0, life: 260 + r() * 260, seed: r() * 100, tint: Math.floor(r() * ART[kind].tints.length), alpha: 0, frame: 0, ...over };
    this.list.push(p);
  }

  /**
   * Avanza `step` fotogramas de 60 Hz.
   * @param {{x0,x1,y0,y1}} view vista en coordenadas de mundo
   * @param {{look:object, night:boolean, zoom:number, glints?:{x,y}[], meadow?:(x,y)=>boolean}} ctx  meadow: ¿hierba sin construir en ese punto?
   */
  update(step, view, ctx) {
    if (!view || ctx.zoom < MIN_ZOOM) { this.list.length = 0; return this.list; }
    const r = this.random;
    this.time += step;
    const wind = 0.22 + Math.sin(this.time / 190) * 0.16 + Math.sin(this.time / 67) * 0.07;
    // reposición suave: cada especie tiende a su número
    const goal = ambientMix(ctx.look, ctx.night);
    const count = {};
    for (const p of this.list) count[p.kind] = (count[p.kind] || 0) + 1;
    for (const [kind, n] of Object.entries(goal)) {
      if ((count[kind] || 0) >= n || r() >= 0.12 * step) continue;
      const at = this._spot(view);
      if (kind === 'firefly' && ctx.meadow && !ctx.meadow(...at)) continue; // las luciérnagas, solo sobre la hierba
      this._add(kind, ...at);
    }
    const cold = ctx.look.snow > 0.3;
    if (!ctx.night) {
      this.nextFlock -= step;
      if (this.nextFlock <= 0) {
        this.nextFlock = 700 + r() * 900;
        this._flock(view, cold);
      }
      if (ctx.glints && ctx.glints.length && (count.sparkle || 0) < 5 && r() < 0.05 * step) {
        const g = ctx.glints[Math.floor(r() * ctx.glints.length)];
        if (g.x > view.x0 && g.x < view.x1 && g.y > view.y0 && g.y < view.y1) this._add('sparkle', g.x, g.y, { life: 34 });
      }
    }
    const margin = 40;
    let keep = 0;
    for (const p of this.list) {
      p.age += step;
      const t = p.age / 60;
      this._move(p, t, wind, step);
      const edge = Math.min(1, p.age / 30, (p.life - p.age) / 30);
      p.alpha = p.kind === 'sparkle' || p.kind === 'bird' ? 1 : Math.max(0, edge);
      if (p.kind === 'firefly') p.alpha *= 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.1 + p.seed));
      if (p.kind === 'pollen' || p.kind === 'speck') p.alpha *= 0.75;
      const gone = p.age >= p.life || p.x < view.x0 - margin || p.x > view.x1 + margin || p.y < view.y0 - margin || p.y > view.y1 + margin;
      if (!gone) this.list[keep++] = p;
    }
    this.list.length = keep;
    return this.list;
  }

  _flock(view, cold) {
    const r = this.random;
    const right = r() < 0.5;
    const n = 3 + Math.floor(r() * 4);
    const y = view.y0 + (0.1 + r() * 0.6) * (view.y1 - view.y0);
    const life = (view.x1 - view.x0 + 80) / 0.9;
    for (let i = 0; i < n; i++) {
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1); // formación en uve
      this._add('bird', (right ? view.x0 - 5 : view.x1 + 5) - (right ? 1 : -1) * Math.abs(row) * 7, y + row * 4, { vx: right ? 0.95 : -0.95, vy: -0.06, life, tint: cold ? 1 : 0 });
    }
  }

  _move(p, t, wind, step) {
    const s = p.seed;
    if (p.kind === 'leaf' || p.kind === 'petal') {
      const slow = p.kind === 'petal' ? 0.75 : 1;
      p.x += (wind + Math.sin(t * 2.2 + s) * 0.3) * step * slow;
      p.y += (0.2 + Math.cos(t * 4.4 + 2 * s) * 0.12) * step * slow;
      p.frame = Math.floor(t * 3.2 + s) % 3;
    } else if (p.kind === 'flake' || p.kind === 'speck') {
      const near = p.kind === 'flake' ? 1 : 0.7;
      p.x += (wind * 0.8 + Math.sin(t * 1.4 + s) * 0.14) * step * near;
      p.y += 0.34 * step * near;
      p.frame = p.kind === 'flake' ? Math.floor(t * 1.2 + s) % 2 : 0;
    } else if (p.kind === 'butterfly') {
      p.x += (Math.sin(t * 0.9 + s) * 0.34 + Math.sin(t * 2.7 + s * 3) * 0.16) * step;
      p.y += (Math.cos(t * 1.1 + s * 2) * 0.2 + Math.sin(t * 5.3 + s) * 0.14) * step;
      p.frame = Math.floor(t * 9 + s) % 4;
    } else if (p.kind === 'pollen') {
      p.x += (wind * 0.4 + Math.sin(t + s) * 0.08) * step;
      p.y += (Math.cos(t * 0.8 + s) * 0.08 - 0.03) * step;
      p.frame = Math.floor(t * 1.5 + s) % 2;
    } else if (p.kind === 'firefly') {
      p.x += Math.sin(t * 0.7 + s) * 0.2 * step;
      p.y += Math.cos(t * 0.9 + s * 2) * 0.13 * step;
      p.frame = Math.sin(t * 2.1 + s) > 0.4 ? 0 : 1;
    } else if (p.kind === 'bird') {
      p.x += p.vx * step;
      p.y += (p.vy + Math.sin(t * 1.3 + s) * 0.05) * step;
      // aletea y planea
      p.frame = (t + s) % 3.2 < 1.9 ? Math.floor(t * 8 + s) % 4 : 1;
    } else p.frame = Math.min(2, Math.floor((p.age / p.life) * 3));
  }
}

/** Píxeles RGBA de un fotograma: 'a' el tono, 'b' su sombra, 'c' un halo suave y 'k' oscuro. */
export function ambientPixels(kind, tint, frame, big = false) {
  const fine = big ? FINE[kind] : null;
  const rows = fine ? fine[frame] : ART[kind].frames[frame];
  const base = hex(ART[kind].tints[tint]);
  const col = { a: base, b: kind === 'firefly' ? [...base.slice(0, 3), 110] : shade(base, 0.78), c: kind === 'firefly' ? [255, 255, 230, 255] : [...base.slice(0, 3), 150], k: [38, 42, 58, 255] };
  if (fine) col.c = [255, 255, 255, 255];
  const w = rows[0].length;
  const data = new Uint8ClampedArray(w * rows.length * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (col[ch]) data.set(col[ch], (y * w + x) * 4); }));
  if (big && !fine) return { w: w * 2, h: rows.length * 2, data: enlarge(data, w, rows.length) };
  return { w, h: rows.length, data };
}

/** Dibujo con Pixi: `Sprite` y `Texture` llegan del motor para no cargar Pixi en las pruebas. */
export class AmbientLife {
  constructor(layer, { Sprite, Texture, store }) {
    this.layer = layer;
    this.Sprite = Sprite;
    this.Texture = Texture;
    this.store = store;
    this.sim = new AmbientSim();
    this.sprites = [];
    this.textures = new Map();
    this.big = false; // de muy cerca, dibujos con el doble de píxeles
  }

  _texture(p) {
    const key = p.kind + p.tint + '/' + p.frame + (this.big ? 'x2' : '');
    let t = this.textures.get(key);
    if (!t) {
      const { w, h, data } = ambientPixels(p.kind, p.tint, p.frame, this.big);
      t = this.store.add(data, w, h);
      this.textures.set(key, t);
    }
    return t;
  }

  update(step, view, ctx) {
    const list = this.sim.update(step, view, ctx);
    while (this.sprites.length < list.length) {
      const s = new this.Sprite(this.Texture.EMPTY);
      s.anchor.set(0.5);
      this.layer.addChild(s);
      this.sprites.push(s);
    }
    for (let i = 0; i < this.sprites.length; i++) {
      const s = this.sprites[i];
      const p = list[i];
      if (!p) { hide(s); continue; }
      show(s);
      const t = this._texture(p);
      if (s.texture !== t) s.texture = t;
      const k = (p.kind === 'pollen' || p.kind === 'speck' ? 0.25 : 0.5) / (this.big ? 2 : 1); // múltiplos exactos: píxeles nítidos
      s.scale.set(k);
      s.alpha = p.alpha;
      s.position.set(Math.round(p.x * 8) / 8, Math.round(p.y * 8) / 8);
    }
  }
}
