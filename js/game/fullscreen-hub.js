/**
 * PANTALLA COMPLETA CON SECCIONES (base compartida)
 * Barra superior con ◀ y título, una sección cada vez y pestañas inferiores. Cada sección tiene una
 * columna fija con el dato que importa (cifra, barra y qué hacer) y una lista vertical de filas iguales:
 * icono · nombre · barra · cifra · botón. Mientras está abierta, la simulación queda en pausa.
 *
 * Las subclases definen `sections` ({ id, icon, name }) y `renderSection(s)`, y responden a sus botones
 * en `onAction(action, btn)`. `aliases` traduce nombres antiguos de sección a los actuales.
 */

import { money, days } from './format.js';

export { money, days };
export const signed = (v) => `${v >= 0 ? '+' : '−'}${money(Math.abs(v || 0))}`;

/** Color de un indicador: verde si está bien, ámbar si hay que vigilarlo, rojo si urge. */
export const toneOf = (good, warn) => (good ? 'pos' : warn ? 'warn' : 'neg');

export class FullscreenHub {
  constructor(game, ui, { title, sections, aliases = {} }) {
    this.game = game;
    this.ui = ui;
    this.title = title;
    this.sections = sections;
    this.aliases = aliases;
    this.current = sections[0].id;
    this.root = null;
    this.resumeSpeed = null;
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
  }

  get isOpen() {
    return !!this.root;
  }

  open(sectionId = null) {
    if (this.root) {
      if (sectionId) this.goTo(sectionId);
      return;
    }
    if (this.game.audio) this.game.audio.playOpen();
    this.ui.closeModals();
    if (this.ui.closeStatsDropdown) this.ui.closeStatsDropdown();
    if (this.ui.financeHud) this.ui.financeHud.close();
    this.ui.allHubs().forEach((hub) => { if (hub !== this) hub.close(); });
    if (this.ui.catalog) this.ui.catalog.close();
    if (this.ui.buildingCard) this.ui.closeInspector();

    // Pausa mientras el jugador lee; al salir se recupera la velocidad que tenía
    const sim = this.game.simulation;
    this.resumeSpeed = sim.isPaused ? 0 : sim.speed;
    this._setSpeed(0);

    const root = document.createElement('div');
    root.className = 'fs-hub';
    root.setAttribute('role', 'dialog');
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((evt) => {
      root.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
    });
    root.addEventListener('click', (e) => this._onClick(e));
    document.body.appendChild(root);
    this.root = root;
    this.goTo(sectionId || this.sections[0].id);
    // La animación de entrada empieza cuando el contenido ya está pintado
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.root === root) root.classList.add('open');
    }));
    document.addEventListener('keydown', this._onKey);
  }

  close() {
    if (!this.root) return;
    if (this.game.audio) this.game.audio.playClose();
    document.removeEventListener('keydown', this._onKey);
    const root = this.root;
    this.root = null;
    root.classList.remove('open');
    setTimeout(() => root.remove(), 200);
    this._setSpeed(this.resumeSpeed === null ? 1 : this.resumeSpeed);
    this.ui.updateHUD(this.game.simulation, this.game.research);
  }

  _setSpeed(speed) {
    this.game.setSpeed(speed);
  }

  /** Cambia de sección (se ve desde arriba). */
  goTo(id) {
    const real = this.aliases[id] || id;
    this.current = this.sections.some((s) => s.id === real) ? real : this.sections[0].id;
    this.render(false);
  }

  /** Repinta la sección visible; por defecto conserva por dónde iba la lista. */
  render(keepScroll = true) {
    if (!this.root) return;
    const list = this.root.querySelector('.hub-list');
    const scroll = keepScroll && list ? list.scrollTop : 0;
    const s = this.sections.find((x) => x.id === this.current);
    this.root.innerHTML = `
      <div class="hub-top">
        <button class="hub-nav" data-action="close" aria-label="Volver al mapa">◀</button>
        <h2>${this.title}</h2>
        <span class="hub-paused">⏸ En pausa</span>
      </div>
      ${this.renderSection(s)}
      ${this.sections.length > 1 ? `<nav class="hub-tabs">
        ${this.sections.map((x) => `<button class="hub-tab ${x === s ? 'on' : ''}" data-action="tab" data-id="${x.id}"><span>${x.icon}</span>${x.name}${x.badge && x.badge() ? `<i class="hub-tab-badge">${x.badge()}</i>` : ''}</button>`).join('')}
      </nav>` : ''}`;
    this.root.querySelector('.hub-list').scrollTop = scroll;
  }

  _onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (this.game.audio) this.game.audio.playClick();
    const action = btn.dataset.action;
    if (action === 'close') this.close();
    else if (action === 'tab') this.goTo(btn.dataset.id);
    else if (action === 'build') {
      // Cierra la pantalla y deja el edificio listo para colocar
      this.close();
      this.ui.activateFocusTool(btn.dataset.id);
    } else if (action === 'quick') {
      // Ajustes rápidos: cierra la pantalla y abre el desplegable correspondiente
      this.close();
      const anchor = document.querySelector(`[data-quick-panel="${btn.dataset.panel}"]`);
      if (anchor && this.ui.financeHud) setTimeout(() => this.ui.financeHud.open(btn.dataset.panel, anchor), 220);
    } else this.onAction(action, btn);
  }

  onAction() {}

  renderSection() {
    return '';
  }

  // ---------- piezas de presentación ----------

  /**
   * Sección: columna fija + lista.
   * @param {{value, meta, tip, tone, ratio, more, action}} key dato principal, qué hacer y su barra (0–1)
   * @param {string[]} rows filas (`row`) y títulos (`group`)
   */
  section(s, key, rows) {
    return `
      <section class="hub-sec" data-id="${s.id}">
        <div class="hub-key ${key.tone || ''}">
          <span class="hub-key-name">${s.icon} ${s.name}</span>
          <strong>${key.value}</strong>
          <small>${key.meta}</small>
          ${key.ratio === undefined ? '' : this.meter(key.ratio, key.tone)}
          <p>${key.tip}</p>
          ${key.action ? this.button(key.action) : ''}
        </div>
        <div class="hub-list">${rows.join('')}</div>
      </section>`;
  }

  /** Título de un grupo de filas, con su total a la derecha. */
  group(title, total = '', tone = '') {
    return `<h4 class="hub-group"><span>${title}</span>${total === '' ? '' : `<b class="${tone}">${total}</b>`}</h4>`;
  }

  /**
   * Fila de la lista. `ratio` (0–1) pinta la barra; `tone` da el color de la cifra y de la barra;
   * `actions` son sus botones ({ label, do, ...datos, alt, disabled }).
   */
  row({ icon, title, sub = '', ratio, value = '', tone = '', actions = [], state = '' }) {
    return `
      <article class="hub-item ${tone} ${state} ${actions.length ? '' : 'plain'}">
        <span class="ic">${icon}</span>
        <div class="hub-item-main">
          <b>${title}</b>${sub ? `<small>${sub}</small>` : ''}
          ${ratio === undefined ? '' : this.meter(ratio, tone)}
        </div>
        ${value === '' ? '' : `<strong class="hub-value ${tone}">${value}</strong>`}
        ${actions.length ? `<div class="hub-actions">${actions.map((a) => this.button(a)).join('')}</div>` : ''}
      </article>`;
  }

  button({ label, do: action, alt = '', disabled = false, title = '', ...data }) {
    const attrs = Object.entries(data).map(([k, v]) => ` data-${k}="${v}"`).join('');
    return `<button class="hub-btn ${alt}" data-action="${action}"${attrs}${title ? ` aria-label="${title}" title="${title}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  }

  meter(ratio, tone = '') {
    const r = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    return `<div class="hub-meter ${tone}"><i style="transform: scaleX(${r})"></i></div>`;
  }
}
