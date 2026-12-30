/**
 * PANEL DE LA GRAN CRISIS: preparativos, respuestas y balance
 * Comparte aspecto con el panel de amenazas. El juego NO se pausa mientras está abierto.
 * Un botón flotante lo vuelve a abrir en cualquier momento de la crisis.
 */

import { CRISIS } from './crisis-config.js';

import { money, days } from './format.js';

export class CrisisPanel {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.seenResult = false;

    this.el = document.createElement('aside');
    this.el.className = 'threat-panel crisis-panel';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', CRISIS.name);
    this.el.hidden = true;

    this.chip = document.createElement('button');
    this.chip.className = 'crisis-chip';
    this.chip.hidden = true;

    document.body.append(this.el, this.chip);
    this.el.addEventListener('click', (e) => this._onClick(e));
    this.chip.addEventListener('click', () => this.open());
  }

  get crisis() {
    return this.game.simulation.crisis;
  }

  isOpen() {
    return !this.el.hidden;
  }

  open() {
    if (this.ui.threatPanel) this.ui.threatPanel.close();
    this.el.hidden = false;
    document.body.classList.add('threat-panel-open', 'crisis-panel-open');
    this.render();
  }

  close() {
    if (this.crisis.phase === 'balance') this.seenResult = true;
    this.el.hidden = true;
    document.body.classList.remove('crisis-panel-open');
    if (!this.ui.threatPanel || !this.ui.threatPanel.isOpen()) document.body.classList.remove('threat-panel-open');
    this.refresh();
  }

  /** Se llama con cada actualización del HUD. */
  refresh() {
    const c = this.crisis;
    if (c.phase !== 'balance') this.seenResult = false;
    const visible = c.phase === 'signs' || c.phase === 'active' || (c.phase === 'balance' && !this.seenResult);
    this.chip.hidden = !visible || this.isOpen();
    if (visible) this.chip.textContent = this._chipText();
    if (c.phase === 'calm' && this.isOpen()) this.close();

    const title = document.getElementById('title-screen');
    if (c.attention && (!title || title.classList.contains('hidden'))) {
      c.attention = false;
      this.open();
    } else if (this.isOpen()) {
      this.render();
    }
  }

  _daysLeft() {
    const next = this.crisis.dayOf(CRISIS.emerge.day) - this.game.simulation.day;
    return Math.max(0, next);
  }

  _chipText() {
    const c = this.crisis;
    if (c.phase === 'signs') return `🌊 Crisis en ${days(this._daysLeft())}`;
    if (c.phase === 'active') return c.response ? `🦑 ${CRISIS.responses[c.response.id].name} en marcha` : '🦑 ¡Elige una respuesta!';
    return '🌅 Ver el balance';
  }

  render() {
    const c = this.crisis;
    const funds = this.game.simulation.economy.stateFunds;
    const body = c.phase === 'signs' ? this._signs(funds) : c.phase === 'active' ? this._active(funds) : this._balance();
    const html = `
      <div class="threat-head">
        <strong>🌊 ${CRISIS.name}</strong>
        <span>Tesoro ${money(funds)}</span>
        <button class="threat-close" data-act="close" aria-label="Cerrar">✕</button>
      </div>
      ${body}`;
    // Solo se repinta si cambió algo, para no perder el desplazamiento ni un toque a medias
    if (html !== this.html) {
      this.html = html;
      this.el.innerHTML = html;
    }
  }

  _intel() {
    const c = this.crisis;
    const size = c.knowsSize ? `Criatura <b>${CRISIS.sizes[c.size]}</b>` : 'Tamaño todavía desconocido';
    const where = c.knowsPoint
      ? '<button class="threat-locate" data-act="locate" aria-label="Ver en el mapa">📍</button>'
      : '';
    const place = c.knowsPoint ? 'Salida marcada en la costa' : 'No se sabe por dónde saldrá';
    return `<section class="threat-card"><header><span class="threat-icon">🦑</span>
      <div><strong>${size}</strong><small>${place}</small></div>${where}</header></section>`;
  }

  _signs(funds) {
    const c = this.crisis;
    const given = CRISIS.stages.slice(0, c.stage).map((s) => `<div class="threat-note">${s.icon} ${s.title}: ${s.text.replace('{size}', CRISIS.sizes[c.size])}</div>`).pop() || '';
    const options = Object.entries(CRISIS.preparations).map(([id, def]) => {
      const have = c.prep[id];
      const full = have >= def.max;
      const cost = c.prepCost(id);
      const count = def.max > 1 ? ` · ${have}/${def.max}` : '';
      return `<button class="threat-btn" data-act="prep" data-id="${id}" ${full || cost > funds ? 'disabled' : ''}>
        <span>${def.icon} ${def.name}${count}<small>${def.detail}</small></span><b>${full ? '✅ Listo' : money(cost)}</b></button>`;
    }).join('');
    return `
      <p class="threat-tip">Queda <b>${days(this._daysLeft())}</b>. Prepararse cuesta dinero, y la respuesta también: guarda algo en el Tesoro.</p>
      ${given}
      ${this._intel()}
      <div class="threat-actions">${options}</div>`;
  }

  _active(funds) {
    const c = this.crisis;
    const next = c.next();
    const left = Math.max(0, next.day - this.game.simulation.day);
    const options = Object.entries(CRISIS.responses).map(([id, def]) => {
      const cost = c.responseCost(id);
      const on = !!c.response && c.response.id === id;
      const daily = def.daily ? ` + ${money(c.responseDaily(id))}/día` : '';
      return `<button class="threat-btn ${on ? 'on' : ''}" data-act="respond" data-id="${id}" ${on || cost > funds ? 'disabled' : ''}>
        <span>${def.icon} ${def.name}${on ? ' · en marcha' : ''}<small>${days(c.responseDays(id))}${daily}. ${def.detail}</small></span><b>${money(cost)}</b></button>`;
    }).join('');
    const status = c.response
      ? `<div class="threat-note">${CRISIS.responses[c.response.id].icon} Queda ${days(left)}. Cambiar de plan obliga a pagar el nuevo.</div>`
      : `<div class="threat-note warn">Si no actúas en ${days(left)}, interviene la región y cobra hasta ${money(CRISIS.region.cost * c._priceMult())}.</div>`;
    const hit = Object.values(c.stats.hit);
    return `
      <p class="threat-tip">La criatura está en tierra y el tiempo sigue corriendo.</p>
      ${this._intel()}
      <div class="threat-stats"><span>💥 ${hit.filter((d) => d > 0 && d < 100).length} dañados</span><span>🏚️ ${hit.filter((d) => d >= 100).length} derrumbes</span></div>
      ${status}
      <div class="threat-actions">${options}</div>`;
  }

  _balance() {
    const r = this.crisis.result;
    if (!r) return '<p class="threat-tip">La crisis ha terminado.</p>';
    const rating = CRISIS.ratings[r.rating];
    let why = 'Sin preparación ni plan a tiempo, la criatura hizo lo que quiso.';
    if (r.shielded) why = `El dique de emergencia protegió ${r.shielded} edificios.`;
    else if (r.byRegion) why = 'No hubo plan a tiempo y la región tuvo que intervenir.';
    else if (r.response) why = `El plan de ${CRISIS.responses[r.response].name.toLowerCase()} detuvo a la criatura.`;
    return `
      <section class="threat-card"><header><span class="threat-icon">${rating.icon}</span>
        <div><strong>${rating.name}</strong><small>${why}</small></div></header></section>
      <div class="threat-stats"><span>🏠 ${r.intact} intactos</span><span>💥 ${r.damaged} dañados</span><span>🏚️ ${r.ruins} derrumbes</span></div>
      <div class="threat-stats"><span>Preparación ${money(r.prepSpent)}</span><span>Respuesta ${money(r.responseSpent)}</span><span>Ingresos perdidos ≈ ${money(r.lostIncome)}</span></div>
      ${r.grant || r.rp ? `<div class="threat-note">🎁 Premio: subvención de ${money(r.grant)} y +${r.rp} puntos de ciencia.</div>` : ''}
      ${r.damaged || r.ruins ? '<p class="threat-tip">Repara los edificios dañados desde el consejero de la ciudad.</p>' : ''}`;
  }

  _onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const audio = this.game.audio;
    if (audio && audio.playClick) audio.playClick();
    if (act === 'close') {
      this.close();
      return;
    }
    const c = this.crisis;
    if (act === 'locate') {
      const at = c.creature || { x: c.point.gx, y: c.point.gy };
      this.game.camera.panToGrid(at.x, at.y);
      return;
    }
    const r = act === 'prep' ? c.prepare(btn.dataset.id) : c.respond(btn.dataset.id);
    if (!r.ok) this.ui.showToast(`⛔ ${r.reason}`);
    else this.ui.showToast(`✅ Pagado: ${money(r.cost)}`);
    this.game.simulation.recalculateCapacities();
    this.ui.updateHUD(this.game.simulation, this.game.research);
  }
}
