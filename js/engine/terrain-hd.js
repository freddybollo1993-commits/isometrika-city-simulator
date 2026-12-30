/**
 * CÉSPED DEL MAPA EN ALTA DENSIDAD (motor PixiJS)
 * El terreno base cubre todo el mapa a densidad 1. Al acercarse, encima se pintan trozos de 4×4
 * casillas a la densidad del zoom, solo los que están a la vista y pocos por fotograma.
 */

import { Sprite, Texture } from '../vendor/pixi.min.mjs';
import { paintGrassChunk, CHUNK } from './pixel/ground-hd.js';

const MAX_CHUNKS = 64;
const PER_SYNC = 2; // trozos nuevos por sincronización (~unos milisegundos cada uno)

export class TerrainHD {
  constructor() {
    this.chunks = new Map(); // clave → { sprite } (sprite null: trozo sin césped)
    this.layer = null;
    this.d = null;
    this.look = null;
  }

  /** Cambió el terreno (estación, expansión o partida): se descarta lo pintado. */
  reset(layer, d, look) {
    for (const c of this.chunks.values()) this._drop(c);
    this.chunks.clear();
    this.layer = layer;
    this.d = d;
    this.look = look;
  }

  _drop(c) {
    if (c.sprite) c.sprite.destroy({ texture: true, textureSource: true });
  }

  /** @param {{x0:number,x1:number,y0:number,y1:number}} view zona del mundo a la vista */
  update(view, S) {
    if (!this.d || !view) return;
    for (const c of this.chunks.values()) if (c.sprite) c.sprite.visible = false;
    if (S < 2) return;
    const n = this.d.size;
    const wanted = [];
    for (let cy = 0; cy < n; cy += CHUNK) {
      for (let cx = 0; cx < n; cx += CHUNK) {
        const x = (cx - cy) * 16;
        const y = (cx + cy) * 8;
        const half = CHUNK * 16;
        // la vista trae margen para edificios altos; el césped es plano y no lo necesita
        if (x + half < view.x0 + 96 || x - half > view.x1 - 96 || y + CHUNK * 16 < view.y0 + 48 || y > view.y1 - 160) continue;
        wanted.push({ cx, cy, x, y, key: `${cx},${cy},${S}` });
      }
    }
    let baked = 0;
    for (const w of wanted) {
      let c = this.chunks.get(w.key);
      if (!c) {
        if (baked >= PER_SYNC) continue;
        baked++;
        c = { sprite: this._bake(w, S) };
      } else {
        this.chunks.delete(w.key); // al final de la lista: recién usado
      }
      this.chunks.set(w.key, c);
      if (c.sprite) c.sprite.visible = true;
    }
    for (const [key, c] of this.chunks) {
      if (this.chunks.size <= MAX_CHUNKS) break;
      if (c.sprite && c.sprite.visible) continue;
      this._drop(c);
      this.chunks.delete(key);
    }
  }

  _bake(w, S) {
    const img = paintGrassChunk(this.d, this.look, w.cx, w.cy, S);
    if (!img) return null;
    const canvas = document.createElement('canvas');
    canvas.width = img.w;
    canvas.height = img.h;
    canvas.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
    const texture = Texture.from(canvas);
    texture.source.scaleMode = 'nearest';
    const sprite = new Sprite(texture);
    sprite.scale.set(1 / S);
    sprite.position.set(w.x - CHUNK * 16, w.y);
    this.layer.addChild(sprite);
    return sprite;
  }
}
