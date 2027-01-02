/**
 * PANTALLA DE LA COLECCIÓN (desde el menú de inicio)
 * Cada edificio, vehículo, peatón y criatura en la máxima densidad de dibujo, con todas las vistas que tiene
 * su arte (la mayoría de los edificios, dos; los vehículos, cuatro; las criaturas, ocho).
 * Los edificios aparecen al construirlos por primera vez en cualquier ciudad, y las criaturas al verlas.
 */

import { CONFIG, DESIGNS } from './config.js';
import { CRISIS } from './crisis-config.js';
import { collectionIds, CREATURE_NAMES, SHIP_NAMES } from './collection.js';
import { renderCreature, ACTIONS, CREATURES } from '../engine/pixel/creature-model.js';
import { renderShip, SHIPS } from '../engine/pixel/ship-art.js';
import { pixelJob, renderPixelJob, seasonState } from '../engine/pixel/pixel-buildings.js';
import { VEHICLES, WALKERS, WALK_FRAMES, renderVehicle } from '../engine/pixel/vehicle-art.js';
import { renderPortrait } from '../engine/pixel/walker-portrait.js';
import { withPortrait } from '../engine/portraits.js';

const VEHICLE_NAMES = { compact: 'Utilitario', sedan: 'Berlina', hatch: 'Compacto', suv: 'Todoterreno', taxi: 'Taxi', van: 'Furgoneta', pickup: 'Ranchera', truck: 'Camión de reparto', bus: 'Autobús', garbage: 'Camión de basura', moto: 'Moto', bike: 'Bicicleta' };
const WALKER_NAMES = { man: 'Vecino', woman: 'Vecina', child: 'Niño', elder: 'Persona mayor', dog: 'Paseador de perro' };
const ACTION_NAMES = { idle: 'Quieta', walk: 'Caminando', roar: 'Rugiendo', slam: 'Golpeando' };
const THUMB = 96;
const THUMB_S = { vehicle: 4, creature: 2 }; // densidad de las miniaturas (los edificios llegan de portraits.js)
const DAY = 0.35;
const NIGHT = 0.85;

export class CollectionHub {
  constructor(game, collection) {
    this.game = game;
    this.collection = collection;
    this.thumbs = new Map();
    this.poses = new Map(); // fotogramas de criaturas ya dibujados
    this.item = null;
    this.timer = null;

    this.el = document.createElement('div');
    this.el.className = 'collection-hub';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this._onClick(e));
  }

  open() {
    this.collection.record(this.game.grid, this.game.simulation.crisis, this.game.simulation.threats, this.game.simulation.remains, this.game.simulation.aliens);
    this.item = null;
    this.el.hidden = false;
    this._grid();
  }

  close() {
    this._stop();
    this.el.hidden = true;
  }

  _stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  _items() {
    const buildings = collectionIds().map((id) => ({ type: 'building', id, name: CONFIG.BUILDINGS[id].name, locked: !this.collection.has(id) }));
    const vehicles = Object.keys(VEHICLES).map((id) => ({ type: 'vehicle', id, name: VEHICLE_NAMES[id] || id }));
    const walkers = Object.keys(WALKERS).map((id) => ({ type: 'walker', id, name: WALKER_NAMES[id] || id }));
    const creatures = Object.entries({ ...CREATURE_NAMES, ...SHIP_NAMES }).map(([id, name]) => ({ type: 'creature', id, name, locked: !this.collection.hasCreature(id) }));
    return { Edificios: buildings, Criaturas: creatures, Vehículos: vehicles, Vecinos: walkers };
  }

  // ---------------------------------------------------------------------------
  // Dibujo
  // ---------------------------------------------------------------------------

  /** Lienzo (a píxeles de arte reales) de una pieza. */
  _render(item, view, S) {
    if (item.type === 'building') {
      const def = CONFIG.BUILDINGS[item.id];
      const look = seasonState(45, 0.5).look; // verano
      const b = { id: item.id, gx: 0, gy: 0, size: def.size, level: view.level, variant: view.variant, rotation: view.rotation, lot: view.lot, shut: false };
      const out = renderPixelJob(pixelJob(b, def, view.night ? NIGHT : DAY, look, S));
      const ground = out.ground.toCanvas();
      const canvas = document.createElement('canvas');
      canvas.width = ground.width;
      canvas.height = ground.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(ground, 0, 0);
      ctx.drawImage(out.body.toCanvas(), 0, 0);
      return canvas;
    }
    const ship = SHIPS[item.id];
    if (item.type === 'creature' && ship) { // una nave: gira sus luces, no anda
      const density = view.action === 'idle' ? S : Math.min(S, 2);
      const key = [item.id, view.frame % ship.frames, view.night, density].join('|');
      if (!this.poses.has(key)) {
        if (this.poses.size > 60) this.poses.clear();
        this.poses.set(key, renderShip({ kind: item.id, frame: view.frame % ship.frames, night: view.night, S: density }).canvas.toCanvas());
      }
      return this.poses.get(key);
    }
    if (item.type === 'creature') {
      const density = view.action === 'idle' ? S : Math.min(S, 2); // en movimiento, menos densidad: van muchos fotogramas
      const key = [item.id, view.rotation, view.action, view.frame, view.night, density].join('|');
      if (!this.poses.has(key)) {
        if (this.poses.size > 60) this.poses.clear();
        this.poses.set(key, renderCreature({ kind: item.id, heading: (view.rotation + 1) % 8, action: view.action, frame: view.frame, night: view.night, S: density }).canvas.toCanvas());
      }
      return this.poses.get(key);
    }
    const out = item.type === 'vehicle'
      ? renderVehicle({ type: item.id, dir: view.rotation, night: view.night, S })
      : renderPortrait({ type: item.id, dir: view.rotation, frame: view.frame, seed: view.variant });
    return out.canvas.toCanvas();
  }

  /** Copia el lienzo ampliado un número entero de veces (para que el píxel quede nítido). */
  _draw(target, source, maxZoom = 8) {
    const box = trimBox(source);
    const zoom = Math.min(maxZoom, target.width / box.w, target.height / box.h);
    const k = zoom >= 1 ? Math.floor(zoom) : zoom;
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = k < 1;
    ctx.drawImage(source, box.x, box.y, box.w, box.h,
      Math.round((target.width - box.w * k) / 2), Math.round((target.height - box.h * k) / 2), box.w * k, box.h * k);
  }

  // ---------------------------------------------------------------------------
  // Pantallas
  // ---------------------------------------------------------------------------

  _grid() {
    this._stop();
    const groups = this._items();
    const buildings = groups.Edificios;
    const unlocked = buildings.filter((i) => !i.locked).length;
    const best = this.collection.bestRating && CRISIS.ratings[this.collection.bestRating];
    this.el.innerHTML = `
      <div class="col-top">
        <button class="col-btn" data-act="close">◀ Volver</button>
        <h2>Colección</h2>
        <span>${unlocked}/${buildings.length} edificios${best ? ` · ${best.icon} ${best.name}` : ''}</span>
      </div>
      <div class="col-body">
        ${Object.entries(groups).map(([title, items]) => `<h3>${title}</h3><div class="col-grid">${items.map((i) => `
          <button class="col-card ${i.locked ? 'locked' : ''}" data-act="item" data-type="${i.type}" data-id="${i.id}">
            <canvas width="${thumbPx()}" height="${thumbPx()}"></canvas>
            <span>${i.locked ? `🔒 ${i.name}` : i.name}</span>
          </button>`).join('')}</div>`).join('')}
      </div>`;
    this._thumbnails();
  }

  /** Las miniaturas se pintan de una en una para no congelar el móvil. */
  _thumbnails() {
    const cards = [...this.el.querySelectorAll('.col-card')];
    const next = () => {
      const card = cards.shift();
      if (!card || !card.isConnected || this.el.hidden) return;
      const { type, id } = card.dataset;
      const canvas = card.querySelector('canvas');
      if (type === 'building') {
        withPortrait(id, {}, (p) => { if (card.isConnected) paintFit(canvas, p); }); // el mismo retrato del catálogo
        setTimeout(next, 0);
        return;
      }
      const key = `${type}:${id}`;
      if (!this.thumbs.has(key)) this.thumbs.set(key, this._render({ type, id }, this._view(type), THUMB_S[type] || 1));
      this._draw(canvas, this.thumbs.get(key), 3);
      setTimeout(next, 0);
    };
    next();
  }

  /** Giros que de verdad se ven distintos (el arte de muchos edificios repite dos a dos). */
  _rotations(item, view) {
    if (SHIPS[item.id]) return [0]; // las naves vuelan siempre de la misma cara
    if (item.type === 'creature') return [0, 1, 2, 3, 4, 5, 6, 7];
    const seen = new Map();
    for (let r = 0; r < 4; r++) {
      const image = this._render(item, { ...view, rotation: r }, 1).toDataURL();
      if (!seen.has(image)) seen.set(image, r);
    }
    return [...seen.values()];
  }

  _turn() {
    const { view, rotations } = this;
    view.rotation = rotations[(rotations.indexOf(view.rotation) + 1) % rotations.length];
  }

  _turnLabel() {
    return `↻ Girar (vista ${this.rotations.indexOf(this.view.rotation) + 1}/${this.rotations.length})`;
  }

  _view(type) {
    return { rotation: type === 'creature' ? 1 : 0, level: 1, variant: 0, lot: 0, frame: 0, night: false, spin: false, action: 'idle', type };
  }

  _detail() {
    const { item, view } = this;
    const def = item.type === 'building' ? CONFIG.BUILDINGS[item.id] : null;
    const levels = def && def.levels ? Object.keys(def.levels).length : 1;
    const designs = def && DESIGNS[item.id] ? DESIGNS[item.id] : null;
    const chips = [
      this.rotations.length > 1 ? `<button class="col-btn" data-act="turn">${this._turnLabel()}</button>` : '',
      this.rotations.length > 1 ? `<button class="col-btn" data-act="spin">${view.spin ? '⏸ Parar' : '▶ Girar solo'}</button>` : '',
      item.type === 'walker' ? '' : `<button class="col-btn" data-act="night">${view.night ? '☀️ Día' : '🌙 Noche'}</button>`,
      item.type === 'creature' && CREATURES[item.id] && !CREATURES[item.id].still ? `<button class="col-btn" data-act="action">🐾 ${ACTION_NAMES[view.action]}</button>` : '',
      levels > 1 ? `<button class="col-btn" data-act="level">⬆️ Nivel ${view.level}/${levels}</button>` : '',
      designs && designs.length > 1 ? `<button class="col-btn" data-act="variant">🎨 ${designs[view.variant].name}</button>` : '',
      def ? `<button class="col-btn" data-act="lot">🌳 Entorno ${view.lot + 1}/4</button>` : '',
    ].join('');
    this.el.innerHTML = `
      <div class="col-top">
        <button class="col-btn" data-act="back">◀ Colección</button>
        <h2>${item.name}</h2>
        <span></span>
      </div>
      <div class="col-stage"><canvas></canvas></div>
      <div class="col-actions">${chips}</div>
      ${def && def.description ? `<p class="col-note">${def.description}</p>` : ''}`;
    this._paint();
  }

  /** La densidad máxima que cabe entera en el lienzo; girando solo, una menos, que son muchos dibujos seguidos. */
  _density(canvas) {
    if (this.view.spin) return 4;
    if (this.item.type === 'creature') return 4;
    if (this.item.type !== 'building') return 8;
    const size = CONFIG.BUILDINGS[this.item.id].size || 1;
    return size * 256 <= canvas.width && (size * 16 + 50) * 8 <= canvas.height ? 8 : 4;
  }

  _paint() {
    const canvas = this.el.querySelector('.col-stage canvas');
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round((canvas.clientWidth || 640) * dpr);
    canvas.height = Math.round((canvas.clientHeight || 320) * dpr);
    this._draw(canvas, this._render(this.item, this.view, this._density(canvas)));
  }

  _onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const audio = this.game.audio;
    if (audio && audio.playClick) audio.playClick();

    if (act === 'close') return this.close();
    if (act === 'back') return this._grid();
    if (act === 'item') {
      const item = Object.values(this._items()).flat().find((i) => i.type === btn.dataset.type && i.id === btn.dataset.id);
      if (item.locked) return this.game.ui.showToast(item.type === 'creature' ? `🔒 ${item.name}: aún no ha aparecido en tu ciudad` : `🔒 Construye ${item.name} en tu ciudad para verlo aquí`);
      this.item = item;
      this.view = this._view(item.type);
      this.rotations = this._rotations(item, this.view);
      return this._detail();
    }

    const view = this.view;
    const def = CONFIG.BUILDINGS[this.item.id];
    if (act === 'turn') this._turn();
    else if (act === 'night') view.night = !view.night;
    else if (act === 'level') view.level = (view.level % Object.keys(def.levels).length) + 1;
    else if (act === 'variant') view.variant = (view.variant + 1) % DESIGNS[this.item.id].length;
    else if (act === 'lot') view.lot = (view.lot + 1) % 4;
    else if (act === 'action') {
      const list = Object.keys(ACTION_NAMES);
      view.action = list[(list.indexOf(view.action) + 1) % list.length];
      view.frame = 0;
      view.spin = false;
      this._stop();
      if (view.action !== 'idle') {
        this.timer = setInterval(() => {
          view.frame = (view.frame + 1) % ACTIONS[view.action];
          this._paint();
        }, 130);
      }
    } else if (act === 'spin') {
      if (view.action !== 'idle') {
        view.action = 'idle';
        view.frame = 0;
      }
      view.spin = !view.spin;
      this._stop();
      if (view.spin) {
        this.timer = setInterval(() => {
          this._turn();
          if (this.item.type === 'walker') view.frame = (view.frame + 1) % WALK_FRAMES;
          this._paint();
          const turn = this.el.querySelector('[data-act="turn"]');
          if (turn) turn.textContent = this._turnLabel();
        }, 700);
      }
    }
    return this._detail();
  }
}

const thumbPx = () => Math.round(THUMB * Math.min(3, window.devicePixelRatio || 1));

/** Retrato encajado en la miniatura, suavizado al reducir. */
function paintFit(canvas, p) {
  const k = Math.min(canvas.width / p.w, canvas.height / p.h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = k < 1;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(p.canvas, p.x, p.y, p.w, p.h, (canvas.width - p.w * k) / 2, (canvas.height - p.h * k) / 2, p.w * k, p.h * k);
}

/** Recorta el margen transparente para que la pieza llene el visor. */
function trimBox(canvas) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
