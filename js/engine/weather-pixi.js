/** Pinta con Pixi lo que decide weather-view.js: láminas de lluvia y nieve, charcos, rayos, tornado y tintes. */

import { Container, Sprite, Texture, Graphics, TilingSprite } from '../vendor/pixi.min.mjs';
import { WeatherView, weatherArt, zoneShape, eyeRing, BOW_TOP, SMOOTH } from './weather-view.js';

const NEW_ART = 1; // imágenes que se estrenan por fotograma

export class WeatherLayers {
  /** @param {{world, objectLayer, lotLayer, particleLayer, fxLayer, nightSky, lightWorld, screenFx, stage}} r motor */
  constructor(r, stage) {
    this.view = new WeatherView();
    this.objectLayer = r.objectLayer;
    this.store = r.store; // láminas de imágenes (atlas.js)
    this.tex = new Map();
    this.ground = new Container();
    this.air = new Container();
    this.air.sortableChildren = true;
    this.light = new Container();
    this.zone = new Graphics();
    this.screen = new Container();
    this.sky = new Graphics();
    this.sky.blendMode = 'multiply';
    const above = (parent, child, sibling, after = 1) => parent.addChildAt(child, parent.getChildIndex(sibling) + after);
    above(r.world, this.ground, r.lotLayer);
    above(r.world, this.zone, r.fxLayer);
    above(r.world, this.air, r.particleLayer);
    above(stage, this.sky, r.nightSky, 0);
    above(stage, this.screen, r.lightWorld);
    r.lightWorld.addChild(this.light);
    this.pools = { ground: [], object: [], air: [], light: [] };
    this.sheets = new Map();
    this.zoneId = 0;
  }

  _texture(key) {
    let t = this.tex.get(key);
    if (!t) {
      const r = weatherArt(key);
      const name = key.split('|')[0];
      const [smooth, repeat] = [SMOOTH.has(name), /Sheet|cloudShade/.test(name)];
      // charcos, paraguas, nieve…: en la lámina de los edificios, entre los que se dibujan
      const texture = smooth || repeat || !this.store.on ? this.store.tile(r.data, r.w, r.h, { smooth, repeat }) : this.store.add(r.data, r.w, r.h);
      t = { texture, ox: r.ox, oy: r.oy, S: r.S, w: r.w, h: r.h };
      this.tex.set(key, t);
    }
    return t;
  }

  /** Lo que estrena el tiempo de cada día, preparado durante la carga. */
  prepare() {
    for (let v = 0; v < 4; v++) for (let wave = 0; wave < 3; wave++) this._texture(`puddle|${v}|${wave}`);
    for (let f = 0; f < 3; f++) this._texture(`splash|${f}`);
    return ['cloudShade', 'rainSheet|far', 'rainSheet|near', 'rainSheet|storm', 'snowSheet|far', 'snowSheet|near', 'leafSheet', 'vignette|0', 'fogBank|0', 'fogBank|1', 'fogBank|2'].map((k) => this._texture(k).texture);
  }

  _tiled(key, parent) {
    let s = this.sheets.get(key);
    if (!s) {
      s = new TilingSprite({ texture: this._texture(key).texture, width: 16, height: 16 });
      this.sheets.set(key, s);
      parent.addChild(s);
    }
    s.used = true;
    s.visible = true;
    return s;
  }

  /** @returns lo que ha decidido la vista (para el viento de los árboles y el destello) */
  update(dt, w, screenFx) {
    const o = this.view.update(dt, w);
    const { camera, width, height } = w;
    const z = camera.zoom;
    for (const s of this.sheets.values()) s.used = false;
    for (const q of o.sheets) {
      const s = this._tiled(q.key, this.screen);
      s.width = width;
      s.height = height;
      s.tileScale.set(q.flip ? -q.scale : q.scale, q.scale);
      s.tilePosition.set(Math.round(q.x), Math.round(q.y));
      s.alpha = q.alpha;
    }
    if (o.clouds) {
      const s = this._tiled('cloudShade', this.air);
      const x = -(camera.x + (camera.shakeOffsetX || 0)) / z;
      const y = -(camera.y + (camera.shakeOffsetY || 0)) / z;
      s.blendMode = 'multiply';
      s.zIndex = -1;
      s.position.set(x, y);
      s.width = width / z;
      s.height = height / z;
      s.tileScale.set(o.clouds.scale, o.clouds.scale * 0.6);
      s.tilePosition.set(o.clouds.x - x, o.clouds.y - y);
      s.alpha = o.clouds.alpha;
    }
    this._edge(o, width, height);
    this._wall(o, width, height);
    this._rainbow(o, width, height);
    for (const s of this.sheets.values()) if (!s.used) s.visible = false;

    const n = { ground: 0, object: 0, air: 0, light: 0 };
    let fresh = 0;
    for (const q of o.sprites) {
      if (!this.tex.has(q.key) && fresh++ >= NEW_ART) continue; // le toca en el siguiente fotograma
      const t = this._texture(q.key);
      if (q.warm) continue;
      const pool = this.pools[q.layer];
      let s = pool[n[q.layer]++];
      if (!s) {
        s = new Sprite(Texture.EMPTY);
        pool.push(s);
        (q.layer === 'object' ? this.objectLayer : this[q.layer]).addChild(s);
      }
      if (s.texture !== t.texture) s.texture = t.texture;
      const k = q.scale / t.S;
      s.scale.set(q.flip ? -k : k, k);
      s.position.set(Math.round((q.x - (q.flip ? -t.ox : t.ox) * k) * 4) / 4, Math.round((q.y - t.oy * k) * 4) / 4);
      s.alpha = q.alpha;
      s.zIndex = q.layer === 'object' ? q.z * 4 + 0.05 : q.z;
      s.visible = true;
    }
    for (const [name, pool] of Object.entries(this.pools)) for (let i = n[name]; i < pool.length; i++) pool[i].visible = false;

    const tint = o.tint > 0.01 ? `${width},${height},${o.tintColor},${o.tint.toFixed(2)}` : '';
    if (tint !== this.skyKey) { // solo al cambiar: borrar y repintar rehace la lista de dibujo
      this.skyKey = tint;
      this.sky.clear();
      if (tint) this.sky.rect(0, 0, width, height).fill({ color: o.tintColor, alpha: o.tint });
    }
    screenFx.touched = o.veil > 0.01 || o.flash > 0.01;
    if (o.veil > 0.01) screenFx.rect(0, 0, width, height).fill({ color: o.veilColor, alpha: o.veil });
    if (o.flash > 0.01) screenFx.rect(0, 0, width, height).fill({ color: 0xe6f0ff, alpha: o.flash });

    if (o.zoneId !== this.zoneId) {
      this.zoneId = o.zoneId;
      this.zone.clear();
      if (o.zone) {
        const shape = zoneShape(o.zone, o.zoneType);
        for (const pts of shape.fill) this.zone.poly(pts).fill({ color: shape.color, alpha: 0.34 });
        for (const [x0, y0, x1, y1] of shape.edges) this.zone.moveTo(x0, y0).lineTo(x1, y1);
        this.zone.stroke({ color: shape.color, alpha: 0.95, width: 1.4 });
      }
    }
    this.zone.visible = !!o.zone;
    if (o.zone) this.zone.alpha = 0.62 + 0.3 * Math.sin(this.view.time * 2.4);
    return o;
  }

  /** Bordes de la pantalla: oscuros con tormenta, blancos con ventisca. */
  _edge(o, width, height) {
    const show = o.edge > 0.02;
    if (!show && !this.frame) return;
    if (!this.frame) this.screen.addChildAt(this.frame = new Sprite(Texture.EMPTY), 0);
    this.frame.visible = show;
    if (!show) return;
    this.frame.texture = this._texture(o.edgeKey).texture;
    this.frame.setSize(width, height);
    this.frame.alpha = o.edge;
  }

  /** Pared de nubes del ojo del huracán: un anillo alrededor de la pantalla. */
  _wall(o, width, height) {
    const show = o.wall > 0.02;
    if (this.ring) this.ring.visible = show;
    if (!show) return;
    if (!this.ring) this.screen.addChild(this.ring = new Container());
    const list = eyeRing(o.wall, width, height, this.view.time);
    list.forEach((q, i) => {
      const s = this.ring.children[i] || this.ring.addChild(new Sprite(Texture.EMPTY));
      const t = this._texture(q.key);
      s.texture = t.texture;
      s.scale.set(q.scale);
      s.position.set(q.x - t.ox * q.scale, q.y - t.oy * q.scale);
      s.visible = true;
    });
    for (let i = list.length; i < this.ring.children.length; i++) this.ring.children[i].visible = false;
  }

  _rainbow(o, width, height) {
    const show = o.rainbow > 0.02;
    if (!show && !this.bow) return;
    if (!this.bow) {
      this.bow = new Sprite(this._texture('rainbow').texture);
      this.screen.addChildAt(this.bow, 0);
    }
    this.bow.visible = show;
    if (!show) return;
    const k = Math.max(1, Math.ceil(width / this.bow.texture.width));
    this.bow.scale.set(k);
    this.bow.position.set(Math.round(width * 0.5 - (this.bow.texture.width * k) / 2), Math.round(height * BOW_TOP));
    this.bow.alpha = o.rainbow;
  }
}
