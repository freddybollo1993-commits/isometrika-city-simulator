/**
 * LÁMINAS DE IMÁGENES
 * La GPU dibuja de una vez todo lo que comparte textura. Con una textura por vecino, coche, árbol y edificio, una
 * ciudad llena pedía cientos de dibujos sueltos por fotograma y el móvil no daba abasto. Aquí las imágenes pequeñas
 * se colocan juntas en unas pocas láminas grandes y solo se sube a la GPU el trozo que cambia.
 *
 * `Shelves` (el reparto del sitio) no toca Pixi. `ArtStore` crea, repinta y suelta las texturas; si el motor no es
 * WebGL, cada imagen va en su propia textura, como siempre.
 */

import { contentBox } from './pixel/fine-kit.js';

const SIZE = 2048; // lado de una lámina: ningún móvil rechaza subir esto
// Los lotes de dibujo admiten pocas texturas (4 en el motor seguro): en GPU normales, láminas mayores y menos numerosas
const ROOMY = { main: [4096, 4096], lot: [4096, 2048], soft: [2048, 2048] };
const familyOf = (group) => (group.startsWith('lot') ? 'lot' : group === 'soft' ? 'soft' : 'main');
const mbOf = (page) => (page.w * page.h) / 262144;
const GUTTER = 1; // píxel vacío alrededor de cada imagen
const MAX_SIDE = 1000; // lo mayor va en su propia textura (el doble en láminas grandes)

/** Reparto de una lámina en estantes: cada uno guarda imágenes de altura parecida. */
export class Shelves {
  constructor(size = SIZE, height = size) {
    this.size = size;
    this.height = height;
    this.rows = [{ y: 0, h: height, spans: null }]; // spans null: estante vacío, se puede partir
    this.used = 0;
  }

  /** Sitio para w×h: { x, y, w, h, row } o null si no cabe. */
  take(w, h) {
    const need = Math.min(this.height, Math.ceil(h / 8) * 8);
    if (w > this.size || need < h) return null;
    if (this.full && w >= this.full[0] && h >= this.full[1]) return null; // ya no cupo algo menor
    let best = null;
    const look = (limit) => {
      for (const row of this.rows) {
        if (!row.spans || row.h < h || row.h > limit || row.room < w || (best && best.row.h <= row.h)) continue;
        const span = row.spans.find((s) => !s.used && s.w >= w);
        if (span) best = { row, span };
      }
    };
    look(need * 1.3 + 4);
    if (!best) {
      let empty = null;
      for (const row of this.rows) if (!row.spans && row.h >= need && (!empty || row.h < empty.h)) empty = row;
      if (empty) {
        if (empty.h > need) this.rows.splice(this.rows.indexOf(empty) + 1, 0, { y: empty.y + need, h: empty.h - need, spans: null });
        empty.h = need;
        empty.spans = [{ x: 0, w: this.size, used: false }];
        empty.room = this.size;
        best = { row: empty, span: empty.spans[0] };
      } else look(Infinity); // ya no queda estante libre: en uno más alto
    }
    if (!best) { this.full = [w, h]; return null; }
    const { row, span } = best;
    if (span.w > w) row.spans.splice(row.spans.indexOf(span) + 1, 0, { x: span.x + w, w: span.w - w, used: false });
    span.w = w;
    span.used = true;
    row.room = widest(row);
    this.used++;
    return { x: span.x, y: row.y, w, h, row };
  }

  give({ x, row }) {
    const i = row.spans.findIndex((s) => s.used && s.x === x);
    if (i < 0) return;
    this.used--;
    this.full = null;
    row.spans[i].used = false;
    const join = (list, k, same) => { if (k >= 0 && k + 1 < list.length && same(list[k]) && same(list[k + 1])) { list[k][list === this.rows ? 'h' : 'w'] += list[k + 1][list === this.rows ? 'h' : 'w']; list.splice(k + 1, 1); } };
    join(row.spans, i, (s) => !s.used);
    join(row.spans, i - 1, (s) => !s.used);
    row.room = widest(row);
    if (row.spans.length > 1 || row.spans[0].used) return;
    row.spans = null;
    const r = this.rows.indexOf(row);
    join(this.rows, r, (q) => !q.spans);
    join(this.rows, r - 1, (q) => !q.spans);
  }
}

/** Cambia el filtro de una textura ya usada: sin `update`, Pixi sigue con el anterior. */
export function filterMode(source, mode) {
  if (source.scaleMode === mode) return;
  source.scaleMode = mode;
  if (source.style) source.style.update();
}

/** Mayor hueco libre de un estante. */
const widest = (row) => row.spans.reduce((m, s) => (s.used ? m : Math.max(m, s.w)), 0);

/**
 * Imagen que SUMA luz aunque se dibuje en modo normal: color ya multiplicado y transparencia cero. Así los halos van en
 * el mismo dibujo que las siluetas que los tapan, sin cambiar de modo de mezcla a cada uno.
 */
export function asLight(data) {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = (data[i + c] * data[i + 3]) / 255;
  return out;
}

/**
 * Deja en blanco una lámina recién creada con un borrado de la GPU. Sin esto, el navegador la rellena de ceros desde la
 * memoria (16 MB) al subirle el primer trozo, y varias seguidas paraban el juego más de medio segundo.
 */
function wipe(gl, texture) {
  if (gl.clearBufferfv) { // WebGL 2: sin preguntar nada a la GPU, que obligaría a esperarla (hasta medio segundo en una tablet)
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const cutting = gl.isEnabled(gl.SCISSOR_TEST);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (cutting) gl.disable(gl.SCISSOR_TEST);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    if (cutting) gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    gl.deleteFramebuffer(target);
    return;
  }
  const before = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const color = gl.getParameter(gl.COLOR_CLEAR_VALUE);
  const mask = gl.getParameter(gl.COLOR_WRITEMASK);
  const cut = gl.isEnabled(gl.SCISSOR_TEST);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (cut) gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.clearColor(0, 0, 0, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, before);
  gl.deleteFramebuffer(fb);
  gl.clearColor(...color);
  gl.colorMask(...mask);
  if (cut) gl.enable(gl.SCISSOR_TEST);
}

/** Sube una lámina: entera la primera vez (o si la GPU la perdió) y después solo lo que ha cambiado. */
function uploadPage(source, gpu, gl) {
  const { page } = source;
  const whole = gpu.width !== source.pixelWidth;
  if (whole) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gpu.internalFormat, page.w, page.h, 0, gpu.format, gpu.type, null);
    wipe(gl, gpu.texture);
  }
  gpu.width = page.w;
  gpu.height = page.h;
  let mode = null;
  for (const a of whole ? page.items : page.dirty) {
    if (mode !== !a.ready) { mode = !a.ready; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, mode); }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, a.spot.x, a.spot.y, a.spot.w, a.spot.h, gpu.format, gpu.type, a.pad ? padded(a) : a.data);
  }
  page.dirty.clear();
}

/** La imagen con su margen vacío: así no se cuela por el borde lo que hubo antes en ese sitio. */
function padded({ data, w, h, spot }) {
  const out = new Uint32Array(spot.w * spot.h);
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h);
  for (let y = 0; y < h; y++) out.set(src.subarray(y * w, (y + 1) * w), (y + GUTTER) * spot.w + GUTTER);
  return new Uint8Array(out.buffer);
}

/** Copia de una imagen RGBA con el color multiplicado por su transparencia, como lo espera la GPU. */
export function premultiplied(data) {
  const px = new Uint8Array(data);
  for (let i = 3; i < px.length; i += 4) {
    const a = px[i];
    if (a === 255) continue;
    for (let c = i - 3; c < i; c++) px[c] = (px[c] * a) / 255;
  }
  return px;
}

export class ArtStore {
  /**
   * @param {object} renderer renderizador de Pixi
   * @param {{Texture, TextureSource, BufferImageSource, Rectangle}} pixi
   */
  constructor(renderer, { Texture, TextureSource, BufferImageSource, Rectangle }) {
    Object.assign(this, { Texture, TextureSource, BufferImageSource, Rectangle });
    this.renderer = renderer;
    this.pages = [];
    this.limit = 288; // MB como mucho entre todas
    this.tight = false; // se ha llegado al tope: conviene soltar imágenes que no se ven
    const up = renderer && renderer.gl && renderer.texture && renderer.texture._uploads;
    this.on = !!up;
    this.roomy = !!up && !!renderer.gl.getParameter && renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE) >= 8192;
    if (!up) return;
    up.artPage = { id: 'artPage', upload: uploadPage };
    // Las texturas sueltas de datos ya traen el color multiplicado: que no herede el ajuste de la subida anterior
    const { upload } = up.buffer;
    up.buffer = { ...up.buffer, upload: (s, t, gl, v) => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, s.alphaMode === 'premultiply-alpha-on-upload'); upload(s, t, gl, v); } };
  }

  /**
   * Prepara durante la carga las láminas que la partida va a pedir enseguida (una de halos y una vacía para edificios):
   * crearlas en mitad del juego lo para entre una y cinco décimas. Una por llamada; false cuando ya no queda ninguna.
   */
  reserve() {
    if (!this.on || !this.roomy) return false;
    const group = ['soft', 'main'].find((g) => !this.pages.some((p) => p.group === g && !p.items.size));
    if (!group) return false;
    const [w, h] = ROOMY[group];
    if (this.pages.reduce((mb, p) => mb + mbOf(p), 0) + mbOf({ w, h }) > this.limit) return false;
    const { source } = this._page(group);
    if (this.renderer.texture.initSource) this.renderer.texture.initSource(source);
    return true;
  }

  _page(group) {
    const [w, h] = this.roomy ? ROOMY[group] : [SIZE, SIZE];
    const source = new this.TextureSource({ width: w, height: h, scaleMode: 'nearest', alphaMode: 'premultiply-alpha-on-upload', autoGarbageCollect: false });
    const page = { group, source, w, h, room: new Shelves(w, h), items: new Set(), dirty: new Set() };
    source.uploadMethodId = 'artPage';
    source.page = page;
    this.pages.push(page);
    return page;
  }

  /**
   * Textura con esta imagen RGBA.
   * @param {string} group 'small' y 'lit' (figuras, se recortan), 'house', 'lot' (suelos) o 'soft' (halos). Lo que se dibuja
   *   entremezclado (todo menos suelos y halos) comparte láminas
   * @param {{ready?:boolean, trim?:number[]}} opt ready: el color ya viene multiplicado por su transparencia;
   *   trim: [x, y, ancho, alto] de la imagen entera, si llega sin sus bordes vacíos;
   *   fixed: se repintará con `write`: no se recorta
   */
  add(data, w, h, group = 'small', { ready = false, trim = null, fixed = false } = {}) {
    let bytes = data instanceof Uint8Array ? data : new Uint8Array(data.buffer || data, data.byteOffset || 0, w * h * 4);
    if (this.on && !fixed && !trim && (group === 'small' || group === 'lit')) { // figuras y coches: sin el aire de alrededor caben muchas más
      const [x0, y0, cw, ch] = contentBox(bytes, w, h);
      if (cw * ch < w * h * 0.85) {
        const src = new Uint32Array(bytes.buffer, bytes.byteOffset, w * h);
        const out = new Uint32Array(cw * ch);
        for (let y = 0; y < ch; y++) out.set(src.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + cw), y * cw);
        bytes = new Uint8Array(out.buffer);
        trim = [x0, y0, w, h];
        [w, h] = [cw, ch];
      }
    }
    const art = { data: bytes, w, h, ready, pad: group === 'soft', spot: null, page: null };
    const side = this.roomy ? MAX_SIDE * 2 : MAX_SIDE;
    if (this.on && w <= side && h <= side) this._place(art, familyOf(group));
    const { Rectangle, Texture } = this;
    const [x, y] = art.spot ? [art.spot.x + (art.pad ? GUTTER : 0), art.spot.y + (art.pad ? GUTTER : 0)] : [0, 0];
    const source = art.page ? art.page.source : this._alone(art);
    const t = new Texture({ source, frame: new Rectangle(x, y, w, h), ...(trim ? { orig: new Rectangle(0, 0, trim[2], trim[3]), trim: new Rectangle(trim[0], trim[1], w, h) } : {}) });
    t.art = art;
    return t;
  }

  /** La textura de una capa que un trabajador manda recortada y lista ({ w, h, buf, trim }). */
  fitted(c, group) { return this.add(new Uint8Array(c.buf), c.w, c.h, group, { ready: true, trim: c.trim }); }

  _place(art, group) {
    const g = art.pad ? GUTTER * 2 : 0;
    for (const page of this.pages) {
      if (page.group !== group) continue;
      art.spot = page.room.take(art.w + g, art.h + g);
      if (art.spot) { art.page = page; break; }
    }
    if (!art.spot) {
      const [w, h] = this.roomy ? ROOMY[group] : [SIZE, SIZE];
      if (this.pages.reduce((mb, p) => mb + mbOf(p), 0) + mbOf({ w, h }) > this.limit) { // memoria justa: un hueco en otra familia
        this.tight = true;
        // (los halos no se mezclan con lo demás: al ampliar se suavizan, y el resto se ve a píxel limpio)
        art.page = this.pages.find((p) => (p.group === 'soft') === (group === 'soft') && (art.spot = p.room.take(art.w + g, art.h + g))) || null;
        if (!art.page) return; // o textura propia
      } else {
        art.page = this._page(group);
        art.spot = art.page.room.take(art.w + g, art.h + g);
      }
    }
    art.page.items.add(art);
    art.page.dirty.add(art);
  }

  _alone(art) {
    if (this.on && art.ready) return new this.BufferImageSource({ resource: art.data, width: art.w, height: art.h, format: 'rgba8unorm', alphaMode: 'premultiplied-alpha', scaleMode: 'nearest' });
    const c = document.createElement('canvas');
    c.width = art.w;
    c.height = art.h;
    art.ctx = c.getContext('2d');
    this._paint(art);
    const source = this.Texture.from(c).source;
    source.scaleMode = 'nearest';
    return source;
  }

  /**
   * Imagen que no cabe en una lámina porque se repite en mosaico o se amplía suavizada. Sube directa, sin lienzo: la primera
   * vez que un lienzo pasa a la GPU, el navegador prepara ese camino y el juego se queda parado medio segundo.
   */
  tile(data, w, h, { smooth = false, repeat = false, ready = false } = {}) {
    const px = ready ? new Uint8Array(data.buffer, data.byteOffset, w * h * 4) : premultiplied(data);
    const source = new this.BufferImageSource({ resource: px, width: w, height: h, format: 'rgba8unorm', alphaMode: 'premultiplied-alpha', scaleMode: smooth ? 'linear' : 'nearest', addressMode: repeat ? 'repeat' : 'clamp-to-edge' });
    return new this.Texture({ source });
  }

  _paint(art) {
    const px = new Uint8ClampedArray(art.data);
    if (art.ready) for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a && a < 255) for (let c = 0; c < 3; c++) px[i + c] = (px[i + c] * 255) / a; }
    art.ctx.putImageData(new ImageData(px, art.w, art.h), 0, 0);
  }

  /** Cambia la imagen de una textura por otra del mismo tamaño. */
  write(texture, data) {
    const { art } = texture;
    art.data = data instanceof Uint8Array ? data : new Uint8Array(data.buffer, data.byteOffset, data.length);
    if (art.page) art.page.dirty.add(art);
    else {
      if (art.ctx) this._paint(art);
      else texture.source.resource = art.data;
      texture.source.update();
    }
  }

  /** Suelta una textura y deja libre su sitio. */
  drop(texture) {
    if (!texture || texture === this.Texture.EMPTY || texture.destroyed) return;
    const { art } = texture;
    if (!art || !art.page) {
      texture.destroy(true);
      this.loose = true; // los grupos de dibujo que la recordaban se rehacen (onLoose): usar una textura borrada da error
      return;
    }
    const { page } = art;
    page.room.give(art.spot);
    page.items.delete(art);
    page.dirty.delete(art);
    texture.destroy(false);
    // vacía: devuelve su memoria a la GPU, salvo que sea la única de reserva
    if (!page.items.size && this.pages.some((p) => p !== page && !p.items.size && p.group === page.group)) page.source.unload();
  }

  /** Bytes de vídeo que ocupa una textura. */
  static bytes(t) {
    if (t.art) return t.art.w * t.art.h * 4;
    return ((t.source && t.source.pixelWidth) || t.width || 0) * ((t.source && t.source.pixelHeight) || t.height || 0) * 4;
  }

  /** Antes de dibujar: sube lo que ha cambiado desde el fotograma anterior. */
  flush(onLoose) {
    if (this.loose) { this.loose = false; onLoose(); }
    for (const p of this.pages) if (p.dirty.size) p.source.update();
  }
}
