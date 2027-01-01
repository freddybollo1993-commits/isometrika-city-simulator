/**
 * CÉSPED DEL MAPA EN ALTA DENSIDAD (motor PixiJS)
 * El terreno base cubre todo el mapa a densidad 1. Al acercarse, encima se pintan trozos de 4×4
 * casillas a la densidad del zoom, solo los que están a la vista y pocos por fotograma. Los pinta un
 * trabajador (`ask`); si no hay, el hilo principal.
 */

import { Sprite, Texture } from '../vendor/pixi.min.mjs';
import { OUTER_HD } from './pixel/outskirts.js';
import { paintGrassChunk, CHUNK } from './pixel/ground-hd.js';

const MAX_CHUNKS = { 2: 64, 4: 64, 8: 20 }; // a S = 8 cada uno ocupa 2 MB
const PER_SYNC = 2; // trozos nuevos por sincronización (~unos milisegundos cada uno)

export class TerrainHD {
  /** @param {(key: string, params: object) => boolean} ask encarga un trozo; la respuesta llega a `take` */
  constructor(ask = () => false) {
    this.ask = ask;
    this.gen = 0; // distingue lo encargado antes de un cambio de terreno
    this.wanted = new Map(); // clave → trozo encargado
    this.missing = 0; // trozos a la vista sin pintar todavía
    this.chunks = new Map(); // clave → { sprite } (sprite null: trozo sin césped)
    this.layer = null;
    this.d = null;
    this.look = null;
  }

  /** Cambió el terreno (estación, expansión o partida): se descarta lo pintado. */
  reset(layer, d, look) {
    for (const c of this.chunks.values()) this._drop(c);
    this.chunks.clear();
    this.wanted.clear();
    this.gen++;
    this.layer = layer;
    this.d = d.wide || d;
    this.look = look;
  }

  _drop(c) {
    if (c.sprite) c.sprite.destroy({ texture: true, textureSource: true });
  }

  /** @param {{x0:number,x1:number,y0:number,y1:number}} view zona del mundo a la vista */
  update(view, S) {
    if (!this.d || !view) return;
    this.missing = 0;
    this.turn = (this.turn || 0) + 1;
    // se enciende y apaga solo lo que cambia: cada cambio rehace la lista de dibujo
    const settle = () => { for (const c of this.chunks.values()) if (c.sprite && c.sprite.visible !== (c.turn === this.turn)) c.sprite.visible = c.turn === this.turn; };
    if (S < 2) { settle(); return; }
    const out = this.d.pad ? OUTER_HD : 0;
    const n = this.d.size - 2 * (this.d.pad || 0) + out;
    const wanted = [];
    for (let cy = -out; cy < n; cy += CHUNK) {
      for (let cx = -out; cx < n; cx += CHUNK) {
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
        this.missing++;
        const job = `${this.gen},${w.key}`;
        this.wanted.set(job, { w, S });
        if (this.ask(job, { d: this.d, look: this.look, cx: w.cx, cy: w.cy, S })) continue;
        this.wanted.delete(job);
        if (baked >= PER_SYNC) continue;
        baked++;
        this.missing--;
        c = { sprite: this._show(w, S, paintGrassChunk(this.d, this.look, w.cx, w.cy, S)) };
      } else {
        this.chunks.delete(w.key); // al final de la lista: recién usado
      }
      c.turn = this.turn;
      this.chunks.set(w.key, c);
    }
    settle();
    for (const [key, c] of this.chunks) {
      if (this.chunks.size <= MAX_CHUNKS[S]) break;
      if (c.turn === this.turn) continue; // a la vista, aunque no tenga césped (se volvería a pedir sin parar)
      this._drop(c);
      this.chunks.delete(key);
    }
  }

  /** Llega un trozo encargado: se enseña en el próximo `update`. */
  take(job, img) {
    const ask = this.wanted.get(job);
    if (!ask) return; // el terreno cambió entretanto
    this.wanted.delete(job);
    const sprite = this._show(ask.w, ask.S, img);
    if (sprite) sprite.visible = false;
    this.chunks.set(ask.w.key, { sprite });
  }

  _show(w, S, img) {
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
