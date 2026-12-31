/**
 * PANEL DEL TIEMPO
 * El tiempo de hoy y lo que cambia, el pronóstico de los próximos días y, si viene un fenómeno fuerte, la única
 * decisión del alcalde. Como el de las amenazas, no pausa el juego y deja ver el mapa con la zona marcada.
 */

import { WEATHERS } from './weather.js';
import { PHENOMENA } from './phenomena.js';
import { CONFIG } from './config.js';
import { money, days } from './format.js';

const EFFECTS = [
  ['solar', '☀️', 'Paneles solares', 1], ['farm', '🌾', 'Cosechas', 1], ['water', '💧', 'Agua recogida', 1], ['power', '⚡', 'Consumo de luz', -1], ['thirst', '🚰', 'Consumo de agua', -1],
  ['street', '🍔', 'Ventas en la calle', 1], ['shops', '🛍️', 'Tiendas', 1], ['tourism', '🧳', 'Turismo', 1],
];

/** Lo que cambia el tiempo: [{ icon, title, value, good }]. */
export function effectList(fx) {
  return EFFECTS.map(([key, icon, title, sign]) => ({ icon, title, pct: Math.round((fx[key] - 1) * 100), sign }))
    .filter((q) => q.pct)
    .map(({ icon, title, pct, sign }) => ({ icon, title, value: `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`, good: pct * sign > 0 }));
}

export class WeatherPanel {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.el = document.createElement('aside');
    this.el.className = 'threat-panel weather-panel';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'El tiempo');
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this._onClick(e));
  }

  isOpen() {
    return !this.el.hidden;
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  open() {
    this.ui.threatPanel.close();
    this.ui.crisisPanel.close();
    this.el.hidden = false;
    document.body.classList.add('threat-panel-open');
    this.render();
    const e = this.game.simulation.disasters.current;
    if (e && e.zone.length) this._look();
  }

  close() {
    if (this.el.hidden) return;
    this.el.hidden = true;
    document.body.classList.remove('threat-panel-open');
  }

  refresh() {
    if (this.isOpen()) this.render();
  }

  /** Lleva la cámara al centro de lo amenazado que quede más cerca de la ciudad. */
  _look() {
    const { zone } = this.game.simulation.disasters.current || {};
    if (!zone || !zone.length) return;
    const [mx, my] = [0, 1].map((k) => zone.reduce((s, p) => s + p[k], 0) / zone.length);
    const near = zone.reduce((a, b) => (Math.hypot(a[0] - mx, a[1] - my) <= Math.hypot(b[0] - mx, b[1] - my) ? a : b));
    this.game.camera.panToGrid(near[0], near[1]);
  }

  _phenomenon(sim) {
    const sys = sim.disasters;
    const e = sys.current;
    if (!e) return '';
    const info = PHENOMENA[e.type];
    const left = sys.warning ? sys.warning.countdown : 0;
    const when = left > 0 ? `Llega en ${days(left)}` : `En curso · ${e.remainingTicks > 1 ? `quedan ${days(e.remainingTicks)}` : 'último día'}`;
    const chosen = e.choice && info.options.find((o) => o.id === e.choice);
    let decision = '';
    if (chosen) decision = `<div class="threat-note">${chosen.icon} ${chosen.name}: ${chosen.detail.charAt(0).toLowerCase()}${chosen.detail.slice(1)}</div>`;
    else if (left > 0) {
      decision = `<p class="threat-tip">Puedes tomar una sola medida:</p><div class="threat-actions">${info.options.map((o) => {
        const cost = sys.optionCost(o);
        const { advance, ok } = sim.economy.emergencyQuote(cost);
        const note = advance > 0 ? `<em>${ok ? `La región adelanta ${money(advance)}.` : `Faltan ${money(advance)}.`}</em>` : '';
        return `<button class="threat-btn" data-act="choose" data-id="${o.id}" ${advance > 0 && !ok ? 'aria-disabled="true"' : ''}>
          <span>${o.icon} ${o.name}<small>${o.detail}</small>${note}</span><b>${cost ? money(cost) : 'Gratis'}</b></button>`;
      }).join('')}</div>`;
    }
    const def = CONFIG.BUILDINGS[info.build];
    return `<section class="threat-card">
      <header><span class="threat-icon">${e.icon}</span><div><strong>${e.name}</strong><small>${when}</small></div>
        ${e.zone.length ? '<button class="threat-locate" data-act="look" aria-label="Ver la zona en el mapa">📍</button>' : ''}</header>
      <p class="threat-tip">${info.text}</p>
      <div class="weather-facts"><span>📍 ${info.where}</span><span>🛡️ ${info.defense}</span></div>
      ${decision}
      ${left > 0 && def ? `<div class="threat-actions"><button class="threat-btn gain" data-act="build" data-id="${info.build}"><span>🏗️ Construir ${def.name}<small>La zona marcada se encoge si protege</small></span><b>›</b></button></div>` : ''}
      ${left <= 0 && (e.hits || sys.flameCount) ? `<div class="threat-note warn">${e.hits} ${e.hits === 1 ? 'edificio dañado' : 'edificios dañados'}${sys.flameCount ? ` · ${sys.flameCount} fuegos activos` : ''}</div>` : ''}
    </section>`;
  }

  /** Lo que perdió cada sector en el último fenómeno y lo que falta por arreglar. */
  _report(sim) {
    const { repairs } = sim;
    const r = repairs.report;
    if (!r || !r.over || (r.done && sim.day - r.done > 10)) return '';
    const p = repairs.pending();
    const line = (icon, title, k) => {
      const v = Math.round(k === 'lost' ? r.lost[0] : r[k][0]);
      const c = Math.round(k === 'lost' ? r.lost[1] : r[k][1]);
      if (v <= 0 && c <= 0) return '';
      const cell = (n) => (n > 0 ? (k === 'paid' ? `<b class="pos">+${money(n)}</b>` : `<b>${money(n)}</b>`) : '<b>—</b>');
      return `<span>${icon} ${title}</span>${cell(v)}${cell(c)}`;
    };
    const n = (q, one, many) => (q ? [`${q} ${q === 1 ? one : many}`] : []);
    const marks = [...n(r.hits, 'edificio dañado', 'edificios dañados'), ...n(r.ruins, 'en ruinas', 'en ruinas'), ...n(r.shut, 'negocio cerrado', 'negocios cerrados'), ...n(r.roads, 'calle rota', 'calles rotas'),
      ...n(r.gone, 'vecino se fue', 'vecinos se fueron'), ...n(r.trees, 'árbol perdido', 'árboles perdidos')];
    const open = p.public.count + p.roads.count;
    const { stateFunds } = sim.economy;
    const btn = (act, title, note, cost) => `<button class="threat-btn" data-act="${act}" ${stateFunds < cost ? 'aria-disabled="true"' : ''}><span>${title}<small>${note}</small></span><b>${money(cost)}</b></button>`;
    const acts = [
      ...(open ? [btn('urgent', '🏛️ Obras urgentes', `Lo público queda arreglado hoy, por la mitad más de precio`, repairs.urgentCost())] : []),
      ...(p.private.count && !repairs.aid ? [btn('help', '🤝 Ayudar a las empresas', 'El Estado paga la mitad y las obras van el doble de rápido', repairs.helpCost())] : []),
    ];
    const todo = [...n(open, 'obra pública', 'obras públicas'), ...n(p.private.count, 'obra privada', 'obras privadas')];
    return `<section class="threat-card">
      <header><span class="threat-icon">📋</span><div><strong>Informe: ${r.name.toLowerCase()}</strong><small>${r.done ? `Recuperados en ${days(r.done - r.day)}` : sim.day - r.day <= 12 ? 'Pérdidas hasta hoy' : 'Pérdidas totales'}</small></div></header>
      <div class="loss-table"><i></i><i>🏛️ Estado</i><i>💼 Empresas</i>
        ${line('📉', 'Sin ganar', 'lost')}${line('🧰', 'Preparativos', 'prep')}${line('🛠️', 'Reparar', 'repair')}${line('🧾', 'Seguro', 'paid')}
        <span><strong>Total</strong></span><b class="neg">${money(repairs.loss(0))}</b><b class="neg">${money(repairs.loss(1))}</b></div>
      ${marks.length ? `<p class="threat-tip">${marks.join(' · ')}</p>` : ''}
      ${todo.length ? `<div class="threat-note warn">Falta: ${todo.join(' y ')}</div>` : ''}
      ${acts.length && !sim.disasters.activeDisaster ? `<div class="threat-actions">${acts.join('')}</div>` : ''}
    </section>`;
  }

  render() {
    const sim = this.game.simulation;
    const { weather } = sim;
    const today = WEATHERS[weather.now];
    const fx = effectList(weather.effects());
    this.el.innerHTML = `
      <div class="threat-head"><strong>El tiempo</strong><span></span><button class="threat-close" data-act="close" aria-label="Cerrar">✕</button></div>
      ${this._phenomenon(sim)}
      ${sim.disasters.current ? '' : this._report(sim)}
      <section class="threat-card">
        <header><span class="threat-icon">${today.icon}</span><div><strong>Hoy: ${today.name.toLowerCase()}</strong><small>${fx.length ? 'Cambia esto en la ciudad' : 'No cambia nada en la ciudad'}</small></div></header>
        ${fx.length ? `<ul class="weather-fx">${fx.map((q) => `<li class="${q.good ? 'good' : 'bad'}">${q.icon} ${q.title}<b>${q.value}</b></li>`).join('')}</ul>` : ''}
        ${weather.rainbow() ? '<div class="threat-note">🌈 Arcoíris: +3 de felicidad</div>' : ''}
        <ol class="weather-days">${weather.forecast().map((d) => `<li><small>Día ${d.day}</small><span>${d.icon}</span><b>${d.name}</b></li>`).join('')}</ol>
      </section>`;
  }

  _onClick(ev) {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const { act, id } = btn.dataset;
    const { audio } = this.game;
    if (audio && audio.playClick) audio.playClick();
    if (act === 'close') this.close();
    else if (act === 'look') this._look();
    else if (act === 'build') {
      this.close();
      this.ui.activateFocusTool(id);
    } else if (act === 'urgent' || act === 'help') {
      const sim = this.game.simulation;
      const r = sim.repairs[act]();
      this.ui.showToast(!r.success ? `⛔ ${r.reason}` : act === 'urgent' ? `🛠️ ${r.count} obras terminadas (${money(r.cost)})` : `🤝 Las empresas reciben ${money(r.cost)}`);
      this.ui.updateHUD(sim, this.game.research);
      this.render();
    } else if (act === 'choose') {
      const sim = this.game.simulation;
      const r = sim.disasters.choose(id);
      this.ui.showToast(r.ok ? `${r.option.icon} ${r.option.name}: preparado${r.cost ? ` (${money(r.cost)})` : ''}` : `⛔ ${r.reason}`);
      this.ui.updateHUD(sim, this.game.research);
      this.render();
    }
  }
}
