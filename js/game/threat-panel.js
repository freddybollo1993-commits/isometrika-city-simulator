/**
 * PANEL DE AMENAZAS (plan de acción del alcalde)
 * Se abre al tocar la alerta. El juego NO se pausa: la criatura sigue avanzando mientras decides.
 * Panel lateral compacto para que el mapa siga visible en el móvil horizontal.
 */

import { RESPONSE_TEAMS, THREAT_RULES } from './threats.js';

const money = (v) => `$${Math.round(v).toLocaleString()}`;

export class ThreatPanel {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.el = document.createElement('aside');
    this.el.className = 'threat-panel';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Plan de acción contra criaturas');
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this._onClick(e));
  }

  get threats() {
    return this.game.simulation.threats;
  }

  isOpen() {
    return !this.el.hidden;
  }

  open(focusId = null) {
    if (this.ui.crisisPanel) this.ui.crisisPanel.close();
    this.el.hidden = false;
    document.body.classList.add('threat-panel-open');
    const first = focusId ? this.threats.find(focusId) : this.threats.active[0];
    if (first) this._focus(first);
    this.render();
  }

  close() {
    this.el.hidden = true;
    document.body.classList.remove('threat-panel-open');
  }

  _focus(t) {
    this.game.camera.panToGrid(t.x, t.y);
  }

  /** Se llama con cada actualización del HUD (una vez al día) mientras está abierto. */
  refresh() {
    if (!this.isOpen()) return;
    if (!this.threats.active.length) {
      this.close();
      return;
    }
    this.render();
  }

  render() {
    const sys = this.threats;
    const funds = this.game.simulation.economy.stateFunds;
    const cards = sys.active.map((raw) => {
      const t = sys.describe(raw);
      const free = t.health > 0;
      const teams = Object.values(RESPONSE_TEAMS).map((team) => {
        const cost = sys.teamCost(raw, team.id);
        const tried = raw.teamsTried.includes(team.id);
        return `<button class="threat-btn" data-act="team" data-team="${team.id}" data-id="${t.id}" ${!free || cost > funds ? 'disabled' : ''}>
          <span>${team.icon} ${team.name}${tried ? ' · usado' : ''}</span><b>${money(cost)}</b></button>`;
      }).join('');
      const quarantine = raw.quarantine
        ? `<div class="threat-note">🚧 En cuarentena · ${money(sys.quarantineDailyCost(raw))}/día · ${t.buildingsClosed} edificios cerrados</div>`
        : `<button class="threat-btn" data-act="quarantine" data-id="${t.id}" ${sys.quarantineCost(raw) > funds ? 'disabled' : ''}>
            <span>🚧 Cuarentena <small>frena su avance; cierra la zona · ${money(sys.quarantineDailyCost(raw))}/día</small></span><b>${money(sys.quarantineCost(raw))}</b></button>`;
      const cleanup = raw.contaminated.length
        ? `<button class="threat-btn" data-act="cleanup" data-id="${t.id}" ${sys.cleanupCost(raw) > funds ? 'disabled' : ''}>
            <span>🧹 Limpieza <small>${raw.contaminated.length} casillas contaminadas${free ? '; el foco vivo vuelve a contaminar' : ''}</small></span><b>${money(sys.cleanupCost(raw))}</b></button>`
        : '';
      return `<section class="threat-card">
        <header>
          <span class="threat-icon">${t.icon}</span>
          <div>
            <strong>${t.name}</strong>
            <small>${t.sizeName} · naturaleza <b>${t.nature}</b> · ${t.originText}</small>
          </div>
          <button class="threat-locate" data-act="locate" data-id="${t.id}" aria-label="Ver en el mapa">📍</button>
        </header>
        <div class="threat-stats">
          <span>${free ? `❤️ ${t.health}%` : '✅ Neutralizada'}</span>
          <span>⏱️ ${t.daysFree} d libre</span>
          ${free ? `<span>💥 ${t.dailyDamage}/día</span>` : ''}
          <span>🏚️ ${t.ruins} derrumbes</span>
        </div>
        ${free ? `<div class="threat-note warn">Si sigue libre ${t.daysToRegion} días más, interviene la región: ${money(t.regionCost)}.</div>` : ''}
        <div class="threat-actions">${quarantine}${cleanup}${free ? teams : ''}</div>
      </section>`;
    }).join('');

    this.el.innerHTML = `
      <div class="threat-head">
        <strong>🚨 Plan de acción</strong>
        <span>Tesoro ${money(funds)}</span>
        <button class="threat-close" data-act="close" aria-label="Cerrar">✕</button>
      </div>
      <p class="threat-tip">El tiempo sigue corriendo. Elige el equipo según la naturaleza de la criatura: el equivocado solo la debilita un ${THREAT_RULES.WRONG_TEAM_DAMAGE} %.</p>
      ${cards || '<p class="threat-tip">No hay amenazas activas.</p>'}`;
  }

  _onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'close') {
      this.close();
      return;
    }
    const id = Number(btn.dataset.id);
    const t = this.threats.find(id);
    if (!t) {
      this.render();
      return;
    }
    const audio = this.game.audio;
    if (audio && audio.playClick) audio.playClick();
    if (act === 'locate') {
      this._focus(t);
      return;
    }
    let r;
    if (act === 'quarantine') r = this.threats.quarantine(id);
    else if (act === 'cleanup') r = this.threats.cleanup(id);
    else if (act === 'team') r = this.threats.sendTeam(id, btn.dataset.team);
    if (!r) return;
    if (!r.ok) this.ui.showToast(`⛔ ${r.reason}`);
    else if (r.event) this.ui.showToast(r.event.text);
    else if (act === 'team') this.ui.showToast(r.right ? `🎯 Criatura neutralizada (${money(r.cost)})` : `⚠️ Equipo poco eficaz: solo la debilita (${money(r.cost)})`);
    else if (act === 'quarantine') this.ui.showToast(`🚧 Zona en cuarentena (${money(r.cost)})`);
    else if (act === 'cleanup') this.ui.showToast(`🧹 Zona descontaminada (${money(r.cost)})`);
    // El efecto en servicios y empleo se ve en el HUD enseguida
    this.game.simulation.recalculateCapacities();
    this.ui.updateHUD(this.game.simulation, this.game.research);
    if (this.threats.active.length) this.render();
    else this.close();
  }
}
