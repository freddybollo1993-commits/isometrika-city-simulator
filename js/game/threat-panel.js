/**
 * PANEL DE AMENAZAS (plan de acción del alcalde)
 * Se abre al tocar la alerta. El juego NO se pausa: la criatura sigue avanzando mientras decides.
 * Panel lateral compacto para que el mapa siga visible en el móvil horizontal.
 */

import { RESPONSE_TEAMS, THREAT_RULES, teamsFor } from './threats.js';
import { REMAINS } from './remains.js';
import { span } from './dispatch.js';
import { alienCard } from './alien-card.js';

import { money, days } from './format.js';

/** Nota bajo un botón que el Tesoro no puede pagar solo, y si aun así se puede pulsar. */
function payNote(economy, cost) {
  const { advance, ok } = economy.emergencyQuote(cost);
  if (advance <= 0) return { note: '', off: '' };
  return ok
    ? { note: `<small><em>La región adelanta ${money(advance)}.</em></small>`, off: '' }
    : { note: `<small><em>Faltan ${money(advance)}.</em></small>`, off: 'aria-disabled="true"' };
}

export class ThreatPanel {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.el = document.createElement('aside');
    this.el.className = 'threat-panel';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Plan de acción');
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this._onClick(e));
  }

  get threats() {
    return this.game.simulation.threats;
  }

  /** ¿Queda algo que decidir? Criaturas, restos o una nave a la vista. */
  get busy() {
    const { threats, remains, aliens } = this.game.simulation;
    return threats.active.length > 0 || remains.list.length > 0 || !!aliens.status();
  }

  isOpen() {
    return !this.el.hidden;
  }

  open(focusId = null) {
    if (this.ui.crisisPanel) {
      this.ui.crisisPanel.close();
      if (this.ui.crisisPanel.isOpen()) return; // tenía un aviso pendiente: va primero
    }
    if (this.ui.weatherPanel) this.ui.weatherPanel.close();
    this.el.hidden = false;
    document.body.classList.add('threat-panel-open');
    const first = focusId ? this.threats.find(focusId) : this.threats.active[0];
    const rest = this.game.simulation.remains.list[0];
    const target = first || this.game.simulation.aliens.shipAt() || rest;
    if (target) this._focus(target);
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
    if (!this.busy) {
      this.close();
      return;
    }
    this.render();
  }

  /** Restos de criaturas vencidas: qué hacer con ellos. */
  _remains() {
    const sys = this.game.simulation.remains;
    return sys.list.map((r) => {
      const o = sys.offers(r);
      const btn = (how, icon, name, detail, gain) => `<button class="threat-btn gain" data-act="remains" data-how="${how}" data-id="${r.id}">
        <span>${icon} ${name}<small>${detail}</small></span><b>${gain}</b></button>`;
      return `<section class="threat-card">
        <header><span class="threat-icon">${r.title ? r.icon : '🦴'}</span>
          <div><strong>${sys.titleOf(r)}</strong><small>${r.units} ${r.units === 1 ? 'muestra' : 'muestras'} · se estropean en ${days(sys.daysLeft(r))}</small></div>
          <button class="threat-locate" data-act="look" data-id="${r.id}" aria-label="Ver en el mapa">📍</button></header>
        <div class="threat-actions">
          ${btn('study', '🔬', 'Estudiarlos', 'Puntos para la investigación', `+${o.study} ciencia`)}
          ${btn('sell', '💰', 'Venderlos', 'Dinero para el Tesoro', `+${money(o.sell)}`)}
          ${btn('show', '🏛️', 'Exponerlos', `Los vecinos, más contentos ${REMAINS.SHOW} días`, `+${o.show} felicidad`)}
        </div></section>`;
    }).join('');
  }

  render() {
    const sys = this.threats;
    const { economy } = this.game.simulation;
    const funds = economy.stateFunds;
    const cards = sys.active.map((raw) => {
      const t = sys.describe(raw);
      const free = t.health > 0;
      const teams = Object.values(RESPONSE_TEAMS).map((team) => {
        const cost = sys.teamCost(raw, team.id);
        const tried = raw.teamsTried.includes(team.id);
        const going = raw.missions.find((m) => m.team === team.id);
        const { note, off } = payNote(economy, cost);
        const trip = sys.travel(raw, team.id);
        const way = going ? `De camino: llega en ${span(going.eta - this.game.simulation.now)}` : `Desde ${trip.place} · llega en ${span(trip.days)}`;
        return `<button class="threat-btn" data-act="team" data-team="${team.id}" data-id="${t.id}" ${!free || going ? 'disabled' : off}>
          <span>${team.icon} ${team.name}${tried ? ' · usado' : ''}<small>${way}</small>${note}</span><b>${money(cost)}</b></button>`;
      }).join('');
      const fence = payNote(economy, sys.quarantineCost(raw));
      const wash = payNote(economy, sys.cleanupCost(raw));
      const quarantine = raw.quarantine
        ? `<div class="threat-note">🚧 En cuarentena · ${money(sys.quarantineDailyCost(raw))}/día · ${t.buildingsClosed} edificios cerrados</div>`
        : `<button class="threat-btn" data-act="quarantine" data-id="${t.id}" ${fence.off}>
            <span>🚧 Cuarentena <small>Inmediata: frena su avance e impide que huya; cierra la zona · ${money(sys.quarantineDailyCost(raw))}/día</small>${fence.note}</span><b>${money(sys.quarantineCost(raw))}</b></button>`;
      const cleanup = raw.contaminated.length
        ? `<button class="threat-btn" data-act="cleanup" data-id="${t.id}" ${wash.off}>
            <span>🧹 Limpieza <small>${raw.contaminated.length} casillas contaminadas${free ? '; el foco vivo vuelve a contaminar' : ''}</small>${wash.note}</span><b>${money(sys.cleanupCost(raw))}</b></button>`
        : '';
      return `<section class="threat-card">
        <header>
          <span class="threat-icon">${t.icon}</span>
          <div>
            <strong>${t.name}</strong>
            <small>${t.formName}${t.sizeName} · naturaleza <b>${t.nature}</b> · ${t.originText}</small>
          </div>
          <button class="threat-locate" data-act="locate" data-id="${t.id}" aria-label="Ver en el mapa">📍</button>
        </header>
        <div class="threat-stats">
          <span>${free ? `❤️ ${t.health}%` : '✅ Neutralizada'}</span>
          <span>⏱️ ${t.daysFree} d libre</span>
          ${free ? `<span>💥 ${t.dailyDamage}/día</span>` : ''}
          <span>🏚️ ${t.ruins} derrumbes</span>
          ${t.rage ? `<span>😡 +${t.rage} % de daño</span>` : ''}
        </div>
        ${t.eta ? `<div class="threat-note">🚨 Hay un equipo de camino: llega en ${t.eta}.</div>` : ''}
        ${free && t.fleeChance ? `<div class="threat-note warn">🏃 Cada día hay más riesgo de que huya y vuelva más fuerte (hoy, ${t.fleeChance} %).</div>` : ''}
        ${raw.teams ? `<div class="threat-note">☣️ Es un cruce: hacen falta el ${raw.teams.map((id) => RESPONSE_TEAMS[id].name.toLowerCase()).join(' y el ')}.</div>` : ''}
        ${free ? `<div class="threat-note warn">Si sigue libre ${days(t.daysToRegion)} más, interviene la región y cobra hasta ${money(t.regionCost)}.</div>` : ''}
        ${free && !raw.teams && raw.teamsTried.some((id) => !teamsFor(raw).includes(id)) ? `<div class="threat-note">⚠️ ${RESPONSE_TEAMS[raw.teamsTried.at(-1)].name}: solo la ha debilitado. Es de naturaleza ${t.nature}: para acabar con ella hace falta el ${RESPONSE_TEAMS[teamsFor(raw)[0]].name.toLowerCase()}.</div>` : ''}
        <div class="threat-actions">${quarantine}${cleanup}${free ? teams : ''}</div>
      </section>`;
    }).join('');

    const { aliens } = this.game.simulation;
    const visit = aliens.status() ? alienCard(aliens, (cost) => payNote(economy, cost)) : '';
    const html = `
      <div class="threat-head">
        <strong>${sys.active.length ? '🚨 Plan de acción' : visit ? '🛸 Plan de acción' : '🦴 Restos'}</strong>
        <span>Tesoro ${money(funds)}</span>
        <button class="threat-close" data-act="close" aria-label="Cerrar">✕</button>
      </div>
      ${cards ? `<p class="threat-tip">El tiempo sigue corriendo. Elige el equipo según la naturaleza de la criatura: el equivocado solo la debilita un ${THREAT_RULES.WRONG_TEAM_DAMAGE} %.</p>` : ''}
      ${cards}${visit}${this._remains()}`;
    if (html === this.html) return; // la ficha de la nave se repasa a menudo: no se toca si no ha cambiado
    this.html = html;
    this.el.innerHTML = html;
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
    if (['curfew', 'hold', 'intercept', 'intercept-open', 'ship'].includes(act)) {
      this._onAliens(act);
      return;
    }
    if (act === 'look' || act === 'remains') {
      this._onRemains(act, id, btn.dataset.how);
      return;
    }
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
    else if (act === 'team') this.ui.showToast(`${RESPONSE_TEAMS[btn.dataset.team].icon} Equipo en camino desde ${r.trip.place} (${money(r.cost)}): llega en ${span(r.trip.days)}.`);
    else if (act === 'quarantine') this.ui.showToast(`🚧 Zona en cuarentena (${money(r.cost)})`);
    else if (act === 'cleanup') this.ui.showToast(`🧹 Zona descontaminada (${money(r.cost)})`);
    // El efecto en servicios y empleo se ve en el HUD enseguida
    this.game.simulation.recalculateCapacities();
    this.ui.updateHUD(this.game.simulation, this.game.research);
    if (this.busy) this.render();
    else this.close();
  }

  _onAliens(act) {
    const { aliens } = this.game.simulation;
    const { audio } = this.game;
    if (audio && audio.playClick) audio.playClick();
    if (act === 'ship') {
      const at = aliens.shipAt();
      if (at) this._focus(at);
      return;
    }
    const { visit } = aliens;
    let r;
    if (act === 'curfew') r = aliens.curfew(!(visit && visit.curfew));
    else if (act === 'hold') r = aliens.hold(!(visit && visit.team && visit.team.wait));
    else r = aliens.intercept(act === 'intercept-open');
    if (!r.ok) this.ui.showToast(`⛔ ${r.reason}`);
    else if (act === 'curfew') this.ui.showToast(r.on ? '🌙 Toque de queda para la noche en que vuelva la nave.' : '🌙 Toque de queda retirado.');
    else if (r.trip) this.ui.showToast(`🚀 Equipo antiaéreo en camino desde ${r.trip.place} (${money(r.cost)}): llega en ${span(r.trip.days)}.`);
    this.ui.updateHUD(this.game.simulation, this.game.research);
    this.refresh();
  }

  _onRemains(act, id, how) {
    const sys = this.game.simulation.remains;
    const rest = sys.find(id);
    const { audio } = this.game;
    if (audio && audio.playClick) audio.playClick();
    if (act === 'look') {
      if (rest) this._focus(rest);
      return;
    }
    const r = sys.use(id, how);
    if (!r.ok) this.ui.showToast(`⛔ ${r.reason}`);
    else this.ui.showToast({ study: `🔬 Restos estudiados: +${r.gain} puntos de ciencia`, sell: `💰 Restos vendidos: +${money(r.gain)}`, show: `🏛️ Exposición abierta: +${r.gain} de felicidad durante ${REMAINS.SHOW} días` }[how]);
    this.ui.updateHUD(this.game.simulation, this.game.research);
    this.refresh();
  }
}
