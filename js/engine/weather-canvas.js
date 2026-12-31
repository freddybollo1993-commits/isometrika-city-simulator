/** Pinta en Canvas 2D (motor de respaldo) lo que decide weather-view.js. */

import { WeatherView, weatherArt, zoneShape, eyeRing, BOW_TOP, SMOOTH } from './weather-view.js';

const css = (n) => `#${n.toString(16).padStart(6, '0')}`;

export class WeatherCanvas {
  constructor() {
    this.view = new WeatherView();
    this.art = new Map();
    this.last = 0;
  }

  _art(key) {
    let a = this.art.get(key);
    if (!a) {
      const r = weatherArt(key);
      a = { canvas: r.toCanvas(), ox: r.ox, oy: r.oy, S: r.S, w: r.w, h: r.h };
      this.art.set(key, a);
    }
    return a;
  }

  /** Prepara el fotograma y añade a `drawables` lo que va ordenado con los edificios. */
  update(w, drawables) {
    const now = performance.now();
    const dt = w.still ? 0 : Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    this.frame = w;
    const o = this.view.update(dt, w);
    for (const q of o.sprites) {
      const a = this._art(q.key);
      if (q.warm || (q.layer !== 'object' && q.layer !== 'ground')) continue;
      const k = q.scale / a.S;
      drawables.push({ depth: q.layer === 'ground' ? q.z + 0.01 : q.z + 0.012, image: { canvas: a.canvas, x: q.x - a.ox * k, y: q.y - a.oy * k, W: a.w * k, H: a.h * k, alpha: q.alpha } });
    }
    return o;
  }

  _sprites(ctx, layer) {
    for (const q of this.view.out.sprites) {
      if (q.layer !== layer) continue;
      const a = this._art(q.key);
      const k = q.scale / a.S;
      ctx.globalAlpha = q.alpha;
      if (q.flip) {
        ctx.save();
        ctx.translate(q.x, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(a.canvas, -a.ox * k, q.y - a.oy * k, a.w * k, a.h * k);
        ctx.restore();
      } else ctx.drawImage(a.canvas, q.x - a.ox * k, q.y - a.oy * k, a.w * k, a.h * k);
    }
    ctx.globalAlpha = 1;
  }

  _tiled(ctx, key, { x, y, sx, sy, alpha, area, op = 'source-over' }) {
    const a = this._art(key);
    if (!a.pattern) a.pattern = ctx.createPattern(a.canvas, 'repeat');
    a.pattern.setTransform(new DOMMatrix([sx, 0, 0, sy, x, y]));
    ctx.save();
    ctx.imageSmoothingEnabled = SMOOTH.has(key.split('|')[0]);
    ctx.globalCompositeOperation = op;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = a.pattern;
    ctx.fillRect(...area);
    ctx.restore();
  }

  /** Sobre la ciudad, en coordenadas de mundo. */
  world(ctx) {
    const o = this.view.out;
    if (o.zone) {
      const shape = zoneShape(o.zone, o.zoneType);
      const pulse = 0.62 + 0.3 * Math.sin(this.view.time * 2.4);
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = css(shape.color);
      ctx.beginPath();
      for (const p of shape.fill) { ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); }
      ctx.globalAlpha = 0.34 * pulse;
      ctx.fill();
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of shape.edges) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      ctx.globalAlpha = 0.95 * pulse;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    this._sprites(ctx, 'air');
  }

  /** Tintes del cielo, antes de la noche. */
  sky(ctx, w, h) {
    const o = this.view.out;
    if (o.clouds) {
      const { camera } = this.frame;
      const z = camera.zoom;
      this._tiled(ctx, 'cloudShade', { x: camera.x + o.clouds.x * z, y: camera.y + o.clouds.y * z, sx: o.clouds.scale * z, sy: o.clouds.scale * 0.6 * z, alpha: o.clouds.alpha, area: [0, 0, w, h], op: 'multiply' });
    }
    if (o.tint > 0.01) this._fill(ctx, w, h, o.tintColor, o.tint, 'multiply');
  }

  _fill(ctx, w, h, color, alpha, op = 'source-over') {
    ctx.save();
    ctx.globalCompositeOperation = op;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = css(color);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /** Por encima de todo: arcoíris, lluvia, nieve, nubes del ojo y destellos. */
  top(ctx, w, h) {
    const o = this.view.out;
    const { camera } = this.frame;
    ctx.save();
    ctx.translate(camera.x + (camera.shakeOffsetX || 0), camera.y + (camera.shakeOffsetY || 0));
    ctx.scale(camera.zoom, camera.zoom);
    ctx.imageSmoothingEnabled = false;
    this._sprites(ctx, 'light');
    ctx.restore();
    if (o.edge > 0.02) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = o.edge;
      ctx.drawImage(this._art(o.edgeKey).canvas, 0, 0, w, h);
      ctx.restore();
    }
    if (o.rainbow > 0.02) {
      const a = this._art('rainbow');
      const k = Math.max(1, Math.ceil(w / a.w));
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = o.rainbow;
      ctx.drawImage(a.canvas, Math.round((w - a.w * k) / 2), Math.round(h * BOW_TOP), a.w * k, a.h * k);
      ctx.restore();
    }
    for (const q of o.sheets) this._tiled(ctx, q.key, { x: Math.round(q.x), y: Math.round(q.y), sx: q.flip ? -q.scale : q.scale, sy: q.scale, alpha: q.alpha, area: [0, 0, w, h] });
    if (o.wall > 0.02) for (const q of eyeRing(o.wall, w, h, this.view.time)) { const a = this._art(q.key); ctx.drawImage(a.canvas, q.x - a.ox * q.scale, q.y - a.oy * q.scale, a.w * q.scale, a.h * q.scale); }
    if (o.veil > 0.01) this._fill(ctx, w, h, o.veilColor, o.veil);
    if (o.flash > 0.01) this._fill(ctx, w, h, 0xe6f0ff, o.flash);
  }
}
