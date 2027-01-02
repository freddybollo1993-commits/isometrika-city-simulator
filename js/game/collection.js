/**
 * COLECCIÓN: lo que el alcalde ha desbloqueado y la mejor nota en la gran crisis.
 * Se guarda aparte de la partida, así que se conserva al fundar otra ciudad. Sin código de pantalla.
 */

import { CONFIG } from './config.js';
import { PIXEL_ART_IDS } from '../engine/pixel/pixel-buildings.js';
import { kindOf, remainsKind } from '../engine/creatures.js';

const STORAGE_KEY = 'isometrika_collection_v1';
const RATING_ORDER = ['overwhelmed', 'damaged', 'safe'];

/** Edificios que se exhiben (las carreteras y las zonas trazadas a mano no tienen una pieza propia). */
export const collectionIds = () => [...PIXEL_ART_IDS].filter((id) => id !== 'road' && id !== 'recreation_zone' && CONFIG.BUILDINGS[id]);

/** Criaturas de la galería: id de su dibujo → nombre. Se descubren al aparecer en la ciudad. */
export const CREATURE_NAMES = {
  sea: 'Criatura marina', bear: 'Fauna salvaje', mutant: 'Mutante', colossus: 'Coloso fuera de control', plague: 'Plaga de laboratorio',
  seaA: 'Criatura marina alfa', bearA: 'Fauna salvaje alfa', mutantA: 'Mutante alfa', colossusA: 'Coloso alfa', plagueA: 'Plaga alfa',
  chimera: 'Quimera', seaX: 'Criatura marina infectada', bearX: 'Fauna infectada', mutantX: 'Mutante infectado', colossusX: 'Coloso infectado',
  seaR: 'Restos marinos', bearR: 'Restos de fauna', mutantR: 'Restos de mutante', colossusR: 'Restos de coloso', plagueR: 'Restos de plaga', chimeraR: 'Restos de quimera',
};

/** Naves de la galería: se descubren al verlas llegar y al derribarlas. */
export const SHIP_NAMES = { saucer: 'Platillo', scrap: 'Chatarrero', saucerR: 'Platillo derribado', scrapR: 'Chatarrero derribado' };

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
  record(grid, crisis = null, threats = null, remains = null, aliens = null) {
    const known = this.creatures.size;
    for (const t of (threats && threats.active) || []) this.creatures.add(kindOf(t));
    if (crisis && crisis.creature) this.creatures.add(crisis.form === 3 ? 'seaA' : 'sea');
    for (const r of (remains && remains.list) || []) this.creatures.add(remainsKind(r.kind));
    if (aliens && aliens.visit && aliens.visit.night) this.creatures.add(aliens.visit.ship);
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
