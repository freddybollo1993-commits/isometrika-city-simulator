/**
 * MAPA DE BARRIOS EN PANTALLA
 * Colorea el suelo de cada barrio según su estado, pone su nombre encima y, al tocar uno, dice por qué está
 * así y qué construir. El juego sigue a la vista y en marcha; se cierra al colocar algo o abrir una pantalla.
 */

import { STATES, COMBOS } from './districts.js';
import { groundOf } from '../engine/district-marks.js';
import { IsoMath } from '../engine/iso.js';
import { CONFIG } from './config.js';
import { jobsAdvice } from './jobs.js';

const FAR = 0.5; // escala con la que cabe un barrio en un móvil
const SHORT = {
  service_police: 'Comisaría', service_school: 'Escuela', deco_park: 'Parque', commercial_store: 'Tienda',
  service_hospital: 'Hospital', service_fire: 'Bomberos', transit_bus_terminal: 'Autobuses',
};
export const arrow = (d) => (d.trend > 0 ? ' ▲' : d.trend < 0 ? ' ▼' : '');

/** Botón que arregla un motivo: { label, build } o { label, upkeep }; null si no hay nada que construir. */
export function remedyOf(reason, sim) {
  if (!reason || reason.value >= 0) return null;
  if (reason.upkeep) return { label: 'Reparar', upkeep: true };
  const build = reason.jobs ? (jobsAdvice(sim).def || {}).id : reason.build;
  return build ? { label: SHORT[build] || CONFIG.BUILDINGS[build].name, build } : null;
}

export class DistrictMap {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.isOpen = false;
    this.selected = null;
    this.labels = new Map(); // id → etiqueta sobre el mapa
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(id = null) {
    this.ui.closeModals();
    this.ui.closeInspector();
    this.ui.closeStatsDropdown();
    this.ui.hideCarousel();
    this.ui.clearFocusMode();
    this.isOpen = true;
    this.selected = id;
    if (!this.root) {
      this.root = document.createElement('section');
      this.root.className = 'district-panel';
      this.root.setAttribute('aria-label', 'Mapa de barrios');
      ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((evt) => this.root.addEventListener(evt, (e) => e.stopPropagation(), { passive: true }));
      this.root.addEventListener('click', (e) => this._onClick(e));
      this.names = document.createElement('div');
      this.names.className = 'district-names';
      document.body.append(this.names, this.root);
    }
    document.body.classList.add('district-map-open');
    this._frame(id);
    this.render();
  }

  /** De lejos se ven los barrios enteros: si la cámara está cerca, se aleja sin perder el sitio. */
  _frame(id) {
    const { camera, grid } = this.game;
    if (!id && camera.zoom <= FAR) return;
    let at;
    if (id) {
      const { x0, y0, x1, y1 } = groundOf(id, grid);
      at = { gx: (x0 + x1) / 2, gy: (y0 + y1) / 2 };
    } else {
      const p = camera.screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
      at = IsoMath.isoToGrid(p.x, p.y);
    }
    camera.panToGrid(at.gx, at.gy, Math.min(camera.zoom, FAR));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.selected = null;
    document.body.classList.remove('district-map-open');
  }

  /** Un toque en el mapa elige el barrio de esa casilla (o lo suelta). */
  pick(gx, gy) {
    const d = this.game.simulation.districts.at(gx, gy);
    this.selected = d && d.id !== this.selected ? d.id : null;
    this.render();
  }

  /** Lleva la cámara a un barrio y deja un edificio listo para colocar. */
  fix(id, build) {
    const { x0, y0, x1, y1 } = groundOf(id, this.game.grid);
    const at = this._free(build, this._middle(id) || { gx: Math.round((x0 + x1) / 2), gy: Math.round((y0 + y1) / 2) });
    this.close();
    const half = Math.floor((CONFIG.BUILDINGS[build].size || 1) / 2); // se coloca centrado en la casilla señalada
    this.game.hoverTile = { gx: at.gx + half, gy: at.gy + half };
    this.game.camera.panToGrid(at.gx + half, at.gy + half, 1);
    this.ui.pickTool(build);
  }

  /** El hueco más cercano a una casilla donde cabe el edificio (o la misma casilla si no hay). */
  _free(build, { gx, gy }) {
    const { grid } = this.game;
    for (let r = 0; r <= 16; r++) {
      for (let y = gy - r; y <= gy + r; y++) {
        for (let x = gx - r; x <= gx + r; x++) {
          if (Math.max(Math.abs(x - gx), Math.abs(y - gy)) !== r) continue;
          const at = grid.snapPosition(build, x, y);
          if (grid.canBuild(at.gx, at.gy, build).allowed) return at;
        }
      }
    }
    return { gx, gy };
  }

  /** Centro de las casas de un barrio: con lo que se ponga ahí llega a casi todas. */
  _middle(id) {
    const homes = [...this.game.simulation.citizens.residentialBuildings.values()].filter((h) => this.game.simulation.districts.at(h.x, h.y)?.id === id);
    if (!homes.length) return null;
    const avg = (k) => Math.round(homes.reduce((s, h) => s + h[k], 0) / homes.length);
    return { gx: avg('x'), gy: avg('y') };
  }

  /** Con cada día nuevo cambian las notas. */
  refresh() {
    if (!this.isOpen || this.day === this.game.simulation.day) return;
    this.render();
  }

  /** Repinta el panel y los nombres. */
  render() {
    if (!this.isOpen) return;
    const { districts } = this.game.simulation;
    this.day = this.game.simulation.day;
    const list = districts.list;
    const d = districts.map.get(this.selected);
    if (!d) this.selected = null;
    this.root.innerHTML = `${d ? this._detail(d) : this._legend(list)}<button class="dp-close" data-action="close" aria-label="Cerrar el mapa de barrios">✕</button>`;
    for (const [id, el] of this.labels) if (!districts.map.has(id)) { el.remove(); this.labels.delete(id); }
    for (const q of list) {
      let el = this.labels.get(q.id);
      if (!el) {
        el = document.createElement('span');
        this.names.append(el);
        this.labels.set(q.id, el);
      }
      const s = STATES[q.state];
      el.style.setProperty('--c', s.color);
      el.classList.toggle('on', q.id === this.selected);
      el.textContent = `${s.icon} ${q.name} ${Math.round(q.score)}${arrow(q)}`;
    }
    this.place();
  }

  _legend(list) {
    if (!list.length) return '<p class="dp-empty">Todavía no hay barrios: aparecen al día siguiente de construir casas.</p>';
    const count = (k) => list.filter((d) => d.state === k).length;
    return `<div class="dp-legend">${Object.entries(STATES).map(([k, s]) => `<span class="${count(k) ? '' : 'none'}" style="--c:${s.color}"><i></i>${s.name}<b>${count(k) || ''}</b></span>`).join('')}</div>
      <p class="dp-hint">Toca un barrio para ver por qué está así.</p>`;
  }

  _detail(d) {
    const s = STATES[d.state];
    const sim = this.game.simulation;
    const bad = d.reasons.filter((r) => r.value < 0).slice(0, 3);
    const good = d.reasons.filter((r) => r.value > 0).slice(-3).reverse();
    const shown = new Set(); // dos motivos pueden pedir el mismo edificio: un solo botón
    const row = (r) => {
      let fix = remedyOf(r, sim);
      if (fix && shown.has(fix.label)) fix = null;
      if (fix) shown.add(fix.label);
      return `<li class="${r.value < 0 ? 'neg' : 'pos'}"><span>${r.icon} ${r.label}</span><b>${r.value > 0 ? '+' : '−'}${Math.abs(r.value)}</b>${fix ? `<button data-action="${fix.upkeep ? 'upkeep' : 'fix'}" data-id="${fix.build || ''}">${fix.label}</button>` : ''}</li>`;
    };
    return `<div class="dp-head" style="--c:${s.color}">
        <b>${s.icon} ${d.name}</b><em>${s.name} · ${Math.round(d.score)}${arrow(d)}</em>
        <small>${d.residents} vecinos · ${d.homes} ${d.homes === 1 ? 'casa' : 'casas'} · ${d.shops} ${d.shops === 1 ? 'tienda' : 'tiendas'}${d.thefts ? ` · ${d.thefts} ${d.thefts === 1 ? 'robo' : 'robos'}` : ''}</small>
        <small>${s.text}${d.combos.length ? ` ${d.combos.map((c) => `${COMBOS[c].icon} ${COMBOS[c].name}`).join(' · ')}` : ''}</small>
      </div>
      <ul class="dp-why">${(bad.length ? bad : good).map(row).join('')}</ul>`;
  }

  _onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (this.game.audio) this.game.audio.playClick();
    const { action, id } = btn.dataset;
    if (action === 'close') this.close();
    else if (action === 'fix') this.fix(this.selected, id);
    else if (action === 'upkeep') this.ui.managementHub.open('inspector');
  }

  /** Coloca los nombres sobre sus barrios: se llama en cada fotograma. */
  place() {
    if (!this.isOpen) return;
    const { camera, grid } = this.game;
    for (const [id, el] of this.labels) {
      const { x0, y0, x1, y1 } = groundOf(id, grid);
      const p = IsoMath.gridToIso((x0 + x1) / 2, (y0 + y1) / 2);
      const at = `translate(${Math.round(p.x * camera.zoom + camera.x)}px, ${Math.round(p.y * camera.zoom + camera.y)}px) translate(-50%, -50%)`;
      if (el.style.transform !== at) el.style.transform = at;
    }
  }
}
