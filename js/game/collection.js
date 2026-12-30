/**
 * COLECCIÓN: lo que el alcalde ha desbloqueado y la mejor nota en la gran crisis.
 * Se guarda aparte de la partida, así que se conserva al fundar otra ciudad. Sin código de pantalla.
 */

import { CONFIG } from './config.js';
import { PIXEL_ART_IDS } from '../engine/pixel/pixel-buildings.js';

const STORAGE_KEY = 'isometrika_collection_v1';
const RATING_ORDER = ['overwhelmed', 'damaged', 'safe'];

/** Edificios que se exhiben (las carreteras y las zonas trazadas a mano no tienen una pieza propia). */
export const collectionIds = () => [...PIXEL_ART_IDS].filter((id) => id !== 'road' && id !== 'recreation_zone' && CONFIG.BUILDINGS[id]);

/** Criaturas de la galería: id de su dibujo → nombre. Se descubren al aparecer en la ciudad. */
export const CREATURE_NAMES = { sea: 'Criatura marina', bear: 'Fauna salvaje', mutant: 'Mutante', colossus: 'Coloso fuera de control', plague: 'Plaga de laboratorio' };

export class Collection {
  constructor(storage = typeof localStorage === 'undefined' ? null : localStorage) {
    this.storage = storage;
    this.buildings = new Set();
    this.creatures = new Set();
    this.bestRating = null;
    try {
      const data = JSON.parse((storage && storage.getItem(STORAGE_KEY)) || 'null');
      if (data) {
        this.buildings = new Set(data.buildings);
        this.creatures = new Set(data.creatures || []);
        this.bestRating = data.bestRating || null;
      }
    } catch (e) {
      // una colección ilegible se vuelve a llenar con la ciudad actual
    }
  }

  has(id) {
    return this.buildings.has(id);
  }

  hasCreature(id) {
    return this.creatures.has(id);
  }

  /** Apunta lo que hay terminado en la ciudad y las criaturas a la vista. Devuelve los edificios nuevos. */
  record(grid, crisis = null, threats = null) {
    const known = this.creatures.size;
    for (const t of (threats && threats.active) || []) this.creatures.add(t.type === 'beast' ? 'bear' : t.type);
    if (crisis && crisis.creature) this.creatures.add('sea');
    const fresh = [];
    for (const row of grid.tiles) {
      for (const tile of row) {
        const b = tile.building;
        if (!b || !b.isRoot || b.construction || this.buildings.has(b.id)) continue;
        this.buildings.add(b.id);
        fresh.push(b.id);
      }
    }
    const rating = crisis && crisis.result && crisis.result.rating;
    const better = rating && RATING_ORDER.indexOf(rating) > RATING_ORDER.indexOf(this.bestRating);
    if (better) this.bestRating = rating;
    if (fresh.length || better || this.creatures.size > known) this._save();
    return fresh;
  }

  _save() {
    try {
      if (this.storage) this.storage.setItem(STORAGE_KEY, JSON.stringify({ buildings: [...this.buildings], creatures: [...this.creatures], bestRating: this.bestRating }));
    } catch (e) {
      // sin espacio: se vuelve a intentar con el siguiente desbloqueo
    }
  }
}
