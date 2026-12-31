/**
 * PANEL DE LA GRAN CRISIS: preparativos, respuestas y balance
 * Comparte aspecto con el panel de amenazas. El juego NO se pausa mientras está abierto.
 * Un botón flotante lo vuelve a abrir en cualquier momento de la crisis.
 */

import { CRISIS } from './crisis-config.js';
import { EMERGENCY_LOAN } from './economy.js';
import { span } from './dispatch.js';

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
    if (this.ui.weatherPanel) this.ui.weatherPanel.close();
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
    return Math.max(0, this.crisis.emergeDay - this.game.simulation.day);
  }

  _chipText() {
    const c = this.crisis;
    if (c.phase === 'signs') return `🌊 ${c.escapes ? 'Vuelve' : 'Crisis'} en ${days(this._daysLeft())}${c.response ? ` · ${CRISIS.responses[c.response.id].icon} ${c.deployed ? 'listo' : 'de camino'}` : ''}`;
    if (c.phase === 'active' && c.eta) return `${CRISIS.responses[c.response.id].icon} ${CRISIS.responses[c.response.id].name}: llega en ${span(c.eta)}`;
    if (c.phase === 'active') return c.response ? `${CRISIS.responses[c.response.id].icon} ${CRISIS.responses[c.response.id].name}: criatura al ${c.strength} %` : '🦑 ¡Elige una respuesta!';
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
    const size = c.knowsSize ? `Criatura <b>${c.sizeText}</b>${c.rage ? ` · 😡 +${Math.round(c.rage * 100)} % de daño` : ''}` : 'Tamaño todavía desconocido';
    const where = c.knowsPoint
      ? '<button class="threat-locate" data-act="locate" aria-label="Ver en el mapa">📍</button>'
      : '';
    const place = c.knowsPoint ? 'Salida marcada en la costa' : 'No se sabe por dónde saldrá';
    return `<section class="threat-card"><header><span class="threat-icon">🦑</span>
      <div><strong>${size}</strong><small>${place}</small></div>${where}</header></section>`;
  }

  _signs(funds) {
    const c = this.crisis;
    const given = c.stages.slice(0, c.stage).filter(Boolean).map((s) => `<div class="threat-note">${s.icon} ${s.title}: ${s.text.replace('{size}', c.sizeText)}</div>`).pop() || '';
    const options = Object.entries(CRISIS.preparations).map(([id, def]) => {
      const have = c.prep[id];
      const full = have >= def.max;
      const cost = c.prepCost(id);
      const count = def.max > 1 ? ` · ${have}/${def.max}` : '';
      const short = !full && cost > funds;
      return `<button class="threat-btn" data-act="prep" data-id="${id}" ${full ? 'disabled' : short ? 'aria-disabled="true"' : ''}>
        <span>${def.icon} ${def.name}${count}<small>${def.detail}${short ? ` <em>Faltan ${money(cost - funds)}.</em>` : ''}</small></span><b>${full ? '✅ Listo' : money(cost)}</b></button>`;
    }).join('');
    return `
      <p class="threat-tip">Queda <b>${days(this._daysLeft())}</b>. Prepararse cuesta dinero, y la respuesta también: guarda algo en el Tesoro.</p>
      ${given}
      ${this._intel()}
      <div class="threat-actions">${options}</div>
      ${c.canRespond ? `<p class="threat-tip"><b>Desplegar ya un equipo.</b> Esperará a la criatura en la costa y no perderás tiempo en el viaje.</p>
      <div class="threat-actions">${this._responses()}</div>` : ''}`;
  }

  /** Botones de las tres respuestas, con su precio, su procedencia y lo que tardan en llegar. */
  _responses() {
    const c = this.crisis;
    return Object.entries(CRISIS.responses).map(([id, def]) => {
      const cost = c.responseCost(id);
      const on = !!c.response && c.response.id === id;
      const daily = def.daily ? ` + ${money(c.responseDaily(id))}/día` : '';
      const { advance, ok } = this.game.simulation.economy.emergencyQuote(cost);
      const trip = c.travel(id);
      const credit = on || advance <= 0 ? '' : ok
        ? ` <em>El Tesoro no llega: la región adelanta ${money(advance)} y lo devuelves en ${EMERGENCY_LOAN.DAYS} días, con un ${EMERGENCY_LOAN.FEE * 100} % más.</em>`
        : ` <em>Faltan ${money(advance)} y la región ya no adelanta más.</em>`;
      return `<button class="threat-btn ${on ? 'on' : ''}" data-act="respond" data-id="${id}" ${on ? 'disabled' : ok ? '' : 'aria-disabled="true"'}>
        <span>${def.icon} ${def.name}${on ? (c.eta ? ' · de camino' : ' · en marcha') : ''}<small>${on ? (c.eta ? `Llega en ${span(c.eta)}` : 'Ya está en su sitio') : `Desde ${trip.place} · llega en ${span(trip.days)}`}. Dura ${days(c.responseDays(id))}${daily}. ${def.detail}${credit}</small></span><b>${money(cost)}</b></button>`;
    }).join('');
  }

  _active() {
    const c = this.crisis;
    const next = c.next();
    const left = Math.max(0, next.day - this.game.simulation.day);
    const status = c.eta
      ? `<div class="threat-note warn">${CRISIS.responses[c.response.id].icon} El equipo llega en ${span(c.eta)}. Hasta entonces, nadie la frena.</div>`
      : c.response
      ? `<div class="threat-note">${CRISIS.responses[c.response.id].icon} Queda ${days(left)}. Cambiar de plan obliga a pagar el nuevo.</div>`
      : `<div class="threat-note warn">Si no actúas en ${days(left)}, la región la echa al mar, cobra hasta ${money(CRISIS.region.cost * c._priceMult())} y la criatura volverá más fuerte.</div>`;
    const hit = Object.values(c.stats.hit);
    return `
      <p class="threat-tip">La criatura está en tierra y el tiempo sigue corriendo.</p>
      ${this._intel()}
      <div class="threat-stats"><span>💥 ${hit.filter((d) => d > 0 && d < 100).length} dañados</span><span>🏚️ ${hit.filter((d) => d >= 100).length} derrumbes</span></div>
      <div class="threat-force" style="--k:${c.strength}%"><span>Fuerza de la criatura</span><b>${c.strength} %</b></div>
      ${status}
      <div class="threat-actions">${this._responses()}</div>`;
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
      ${r.samples ? `<div class="threat-note">🦴 Ha dejado ${r.samples} muestras. Toca la alerta «Restos» para decidir qué hacer con ellas.</div>` : ''}
      ${r.returnDay ? `<div class="threat-note warn">🌊 No ha sido vencida: volverá hacia el día ${r.returnDay}, más fuerte.</div>` : ''}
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
    else if (act === 'respond') {
      const { icon, name } = CRISIS.responses[c.response.id];
      this.ui.showToast(`${icon} ${name} en camino desde ${r.trip.place} (${money(r.cost)}${r.advance ? `, de ellos ${money(r.advance)} adelantados por la región` : ''}): llega en ${span(r.trip.days)}.`);
      // Se cierra el panel y se va hasta la criatura, para ver llegar al equipo
      this.close();
      const at = c.creature || { x: c.point.gx, y: c.point.gy };
      this.game.camera.panToGrid(at.x, at.y);
    } else this.ui.showToast(`✅ Pagado: ${money(r.cost)}`);
    this.game.simulation.recalculateCapacities();
    this.ui.updateHUD(this.game.simulation, this.game.research);
  }
}
