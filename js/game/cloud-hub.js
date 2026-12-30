/**
 * PANTALLA «PARTIDA EN LA NUBE»
 * Pide permiso la primera vez, enseña el estado y el código para jugar en otro dispositivo, y deja elegir
 * cuando la nube y el dispositivo tienen partidas distintas. La lógica está en cloud.js.
 */

import { difficultyOf } from './difficulty.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ms) => (ms ? new Date(ms).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

const PRIVACY = 'Se guardan tu ciudad y cómo va la partida (nivel elegido, días jugados, dinero, felicidad y momentos destacados) para ajustar la dificultad del juego. Sin correo ni datos personales, y puedes borrarlo todo cuando quieras.';

export class CloudHub {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.cloud = game.cloud;
    this.root = null;
    this.view = 'main'; // main | link
    this.message = '';
    this.working = false;
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
    this.cloud.onChange = () => { this.render(); this.refreshButton(); };
  }

  get isOpen() {
    return !!this.root;
  }

  /** Al arrancar: revisa la nube y, si nunca se ha preguntado, pide permiso sobre el menú de inicio. */
  async start() {
    this.refreshButton();
    const { cloud } = this;
    if (cloud.enabled) {
      await cloud.check();
      if (cloud.conflict && this.ui.isTitleOpen()) this.open();
    } else if (cloud.state.choice === null && (await cloud.available()) && this.ui.isTitleOpen() && !this.ui.isFullscreenOpen()) {
      this.open();
    }
  }

  /** Botón del menú de inicio. */
  refreshButton() {
    const label = document.getElementById('title-cloud-label');
    if (!label) return;
    const { cloud } = this;
    label.textContent = cloud.conflict ? 'Nube: elige partida' : cloud.enabled ? `Nube · Jugador ${cloud.state.number}` : 'Nube';
  }

  open() {
    if (this.root) return;
    this.ui.closeModals();
    this.ui.closeInspector();
    this.ui.allHubs().forEach((h) => { if (h !== this) h.close(); });
    const sim = this.game.simulation;
    this.resumeSpeed = sim.isPaused ? 0 : sim.speed;
    this.game.setSpeed(0);
    this.view = 'main';
    this.message = '';

    const root = document.createElement('div');
    root.className = 'cloud-screen';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Partida en la nube');
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((evt) => {
      root.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
    });
    root.addEventListener('click', (e) => this._onClick(e));
    root.addEventListener('submit', (e) => { e.preventDefault(); this._onSubmit(e.target); });
    document.body.appendChild(root);
    this.root = root;
    document.addEventListener('keydown', this._onKey);
    this.render();
  }

  close() {
    if (!this.root) return;
    document.removeEventListener('keydown', this._onKey);
    this.root.remove();
    this.root = null;
    this.game.setSpeed(this.ui.isTitleOpen() ? 0 : this.resumeSpeed);
  }

  // -------------------------------------------------------------------------

  _ask() {
    return `
      <h2>☁️ ¿Guardar tu partida en la nube?</h2>
      <p>No la perderás si borras el navegador y podrás seguirla en otro dispositivo.</p>
      <p class="cloud-small">${PRIVACY}</p>
      <button class="st-btn cloud-main" data-do="enable">Sí, guardar en la nube</button>
      <button class="st-btn cloud-quiet" data-do="decline">No, solo en este dispositivo</button>
      <button class="cloud-link" data-do="link">Ya tengo un código de otro dispositivo</button>`;
  }

  _choose() {
    const c = this.cloud.conflict;
    const sim = this.game.simulation;
    const card = (title, icon, d, action) => `
      <div class="cloud-option">
        <strong>${icon} ${title}</strong>
        <span>Día ${d.day} · ${d.population} hab.</span>
        <span>${difficultyOf(d.difficulty).icon} ${difficultyOf(d.difficulty).name}</span>
        <span class="cloud-small">${d.savedAt ? `Guardada: ${when(d.savedAt)}` : ''}</span>
        <button class="st-btn" data-do="${action}">Seguir con esta</button>
      </div>`;
    const saved = this.game.storage.lastSavedAt;
    return `
      <h2>☁️ Hay dos partidas distintas</h2>
      <p>La de la nube se guardó desde otro dispositivo. La que no elijas se sustituye.</p>
      <div class="cloud-options">
        ${card('En la nube', '☁️', c, 'use-cloud')}
        ${card('En este dispositivo', '📱', { day: sim.day, population: sim.population, difficulty: sim.difficultyId, savedAt: saved && saved.getTime() }, 'use-local')}
      </div>`;
  }

  _link() {
    return `
      <h2>🔑 Seguir en este dispositivo</h2>
      <p>Escribe el código que aparece en «Partida en la nube» del otro dispositivo.</p>
      <form data-form="link">
        <input class="cloud-input" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX" aria-label="Código">
        <button class="st-btn cloud-main">Continuar</button>
      </form>
      <button class="cloud-link" data-do="back">◀ Volver</button>`;
  }

  _status() {
    const { state, error, busy } = this.cloud;
    const status = busy ? '⏳ Guardando…' : error ? `⚠️ ${esc(error)} Tu partida sigue a salvo en este dispositivo.` : state.syncedAt ? `✅ Guardada en la nube: ${when(state.syncedAt)}` : 'Todavía sin guardar en la nube';
    return `
      <h2>☁️ Partida en la nube</h2>
      <p><strong>Jugador ${state.number}</strong><br>${status}</p>
      <form data-form="name" class="cloud-row">
        <input class="cloud-input" name="name" maxlength="20" value="${esc(state.name)}" placeholder="Tu alias (opcional)" aria-label="Alias">
        <button class="st-btn">Guardar alias</button>
      </form>
      <div class="cloud-code">
        <span class="cloud-small">Código para seguir en otro dispositivo. Quien lo tenga puede abrir tu partida.</span>
        ${this.showCode ? `<code>${esc(state.code)}</code>` : ''}
        <button class="st-btn cloud-quiet" data-do="code">${this.showCode ? '🙈 Ocultar código' : '🔑 Ver mi código'}</button>
      </div>
      <button class="st-btn" data-do="sync">☁️ Guardar en la nube ahora</button>
      ${state.admin ? '<a class="st-btn cloud-panel" href="/panel.html" target="_blank" rel="noopener">📊 Panel de jugadores</a>' : ''}
      <div class="st-pair">
        <button class="st-btn cloud-quiet" data-do="decline">Dejar de usar la nube</button>
        <button class="st-btn st-danger" data-do="erase">Borrar mis datos</button>
      </div>
      <p class="cloud-small">${PRIVACY}</p>`;
  }

  render() {
    if (!this.root) return;
    const { cloud } = this;
    // Mientras se escribe el alias o el código no se redibuja encima
    const active = document.activeElement;
    if (!this.working && active && active.tagName === 'INPUT' && this.root.contains(active) && !this._force) return;
    const body = this.view === 'link' ? this._link() : cloud.conflict ? this._choose() : cloud.enabled ? this._status() : this._ask();
    this.root.innerHTML = `
      <div class="cloud-card ${this.working ? 'working' : ''}">
        <button class="cloud-close" data-do="close" aria-label="Cerrar">✕</button>
        ${body}
        ${this.message ? `<p class="cloud-message" role="status">${esc(this.message)}</p>` : ''}
      </div>`;
  }

  _redraw() {
    this._force = true;
    this.render();
    this._force = false;
  }

  /** Ejecuta una acción de red mostrando que trabaja y, si falla, el motivo. */
  async _run(action) {
    if (this.working) return false;
    this.working = true;
    this.message = '';
    this._redraw();
    let ok = true;
    try {
      await action();
    } catch (e) {
      ok = false;
      this.message = e.message;
    }
    this.working = false;
    this._redraw();
    this.refreshButton();
    return ok;
  }

  async _onClick(e) {
    const btn = e.target.closest('[data-do]');
    if (!btn) return;
    const { cloud, ui } = this;
    const action = btn.dataset.do;
    if (this.game.audio) this.game.audio.playClick();
    if (action === 'close') {
      this.close();
    } else if (action === 'enable') {
      if (await this._run(() => cloud.enable()) && !cloud.conflict && !cloud.error) {
        this.close();
        ui.showToast('☁️ Tu partida se guardará en la nube');
      }
    } else if (action === 'decline') {
      cloud.decline();
      this.close();
      ui.showToast('Tu partida se guarda solo en este dispositivo');
    } else if (action === 'link' || action === 'back') {
      this.view = action === 'link' ? 'link' : 'main';
      this.message = '';
      this._redraw();
      const input = this.root.querySelector('input[name="code"]');
      if (input) input.focus();
    } else if (action === 'code') {
      this.showCode = !this.showCode;
      this._redraw();
    } else if (action === 'sync') {
      await this._run(() => cloud.sync());
    } else if (action === 'use-cloud' || action === 'use-local') {
      const which = action === 'use-cloud' ? 'cloud' : 'local';
      if (await this._run(() => cloud.resolve(which)) && !cloud.conflict && !cloud.error) {
        this.close();
        ui.showToast(which === 'cloud' ? '☁️ Partida de la nube cargada' : '☁️ La nube ya tiene esta partida');
      }
    } else if (action === 'erase') {
      if (!window.confirm('¿Borrar de la nube tu partida y todo tu registro? No se puede deshacer. La partida de este dispositivo se queda.')) return;
      if (await this._run(() => cloud.erase())) {
        this.close();
        ui.showToast('🗑️ Tus datos se han borrado de la nube');
      }
    }
  }

  async _onSubmit(form) {
    const { cloud } = this;
    if (form.dataset.form === 'link') {
      const code = form.elements.code.value;
      const ok = await this._run(() => cloud.link(code));
      if (!ok) return;
      this.view = 'main';
      this._redraw();
      if (!cloud.conflict) await this._run(() => cloud.sync());
    } else {
      const name = form.elements.name.value;
      if (await this._run(() => cloud.rename(name)) && !cloud.error) this.message = 'Alias guardado.';
      this._redraw();
    }
  }
}
