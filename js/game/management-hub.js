/**
 * PANTALLA GESTIÓN: mantenimiento e inspector, decretos, ciencia, y riesgos y mapa.
 */

import { Calendar } from './calendar.js';
import { CONFIG } from './config.js';
import { FullscreenHub, money, toneOf, days } from './fullscreen-hub.js';
import { InspectionSection } from './inspection-section.js';

const DISASTER_INFO = {
  earthquake: { icon: '🌋', name: 'Terremoto' },
  flood: { icon: '🌊', name: 'Marejada' },
  heatwave: { icon: '🔥', name: 'Ola de calor' },
};

export class ManagementHub extends FullscreenHub {
  constructor(game, ui, icons) {
    super(game, ui, {
      title: 'GESTIÓN',
      sections: [
        { id: 'inspector', icon: '🕵️', name: 'Inspector' },
        { id: 'policies', icon: '📜', name: 'Decretos' },
        { id: 'science', icon: '🔬', name: 'Ciencia' },
        { id: 'risk', icon: '🗺️', name: 'Riesgos y mapa' },
      ],
      aliases: { buildings: 'inspector', roads: 'inspector', history: 'inspector', corp: 'policies', land: 'risk' },
    });
    this.inspection = new InspectionSection(this, icons);
    document.querySelectorAll('[data-open-hub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.game.audio) this.game.audio.playClick();
        this.open(btn.dataset.openHub);
      });
    });
  }

  renderSection(s) {
    if (s.id === 'inspector') return this.inspection.render(s);
    if (s.id === 'policies') return this._policies(s);
    if (s.id === 'science') return this._science(s);
    return this._risk(s);
  }

  onAction(action, btn) {
    if (this.inspection.onAction(action, btn)) {
      this.render();
      return;
    }
    const sim = this.game.simulation;
    const { showToast } = this.ui;
    const toast = (t) => showToast.call(this.ui, t);
    const chime = () => { if (this.game.audio) this.game.audio.playChime(); };
    if (action === 'policy') {
      const active = sim.togglePolicy(btn.dataset.id);
      toast(`📜 ${sim.policies[btn.dataset.id].name}: ${active ? 'en vigor' : 'retirado'}`);
    } else if (action === 'research') {
      const res = this.game.research.unlockTech(btn.dataset.id);
      if (res.success) chime();
      toast(res.success ? `🎉 ${res.tech.name} investigada` : `⚠️ ${res.reason}`);
    } else if (action === 'sponsor') {
      const res = sim.sponsorScience();
      if (res.ok) chime();
      toast(res.ok ? `🔬 +${res.points} puntos de ciencia (la Empresa paga ${money(res.cost)})` : `⚠️ ${res.reason}`);
    } else if (action === 'repair') {
      const res = sim.repairAllCity();
      toast(res.success ? `🛡️ ${res.count} edificios reparados por ${money(res.cost)}` : `⚠️ ${res.reason}`);
    } else if (action === 'expand') {
      const res = sim.buyExpansion(btn.dataset.shared === 'true');
      if (res.ok) chime();
      toast(res.ok ? `🗺️ Mapa ampliado a ${res.size}×${res.size} (−${money(res.cost)})` : `⚠️ ${res.reason}`);
    }
    this.render();
  }

  _policies(s) {
    const sim = this.game.simulation;
    // Los textos salen del catálogo: las partidas guardadas pueden traer los antiguos
    const policies = Object.values(sim.policies).map((saved) => ({ ...saved, ...(CONFIG.POLICIES[saved.id] || {}), active: saved.active }));
    const active = policies.filter((p) => p.active);
    const cost = active.reduce((acc, p) => acc + p.costPerTick, 0);
    const net = (sim.economy.stateBreakdown || {}).netCashflow || 0;
    const line = (p) => this.row({
      icon: p.icon || '📜', title: p.name, sub: (p.effects || []).map(([t, dir]) => `${dir === 'up' ? '▲' : '▼'} ${t.replace('%repair%', sim.difficulty.repair)}`).join(' · '),
      value: `${money(p.costPerTick)}/día`, state: p.active ? 'on' : '',
      actions: [{ do: 'policy', id: p.id, label: p.active ? 'Retirar' : 'Aprobar', alt: p.active ? 'alt' : '' }],
    });
    const rest = policies.filter((p) => !p.active);
    return this.section(s, {
      value: `${active.length}`, meta: `${active.length === 1 ? 'decreto' : 'decretos'} en vigor · −${money(cost)} al día`, tone: net < 0 && cost ? 'warn' : 'pos',
      tip: net < 0 && cost ? 'El Estado pierde dinero cada día: retira los que no necesites.' : 'Los paga el Estado cada día. Aprueba solo los que uses.',
    }, [
      ...(active.length ? [this.group('En vigor'), ...active.map(line)] : []),
      ...(rest.length ? [this.group('Disponibles'), ...rest.map(line)] : []),
    ]);
  }

  _science(s) {
    const { research, simulation: sim } = this.game;
    const techs = Object.values(research.techs);
    const done = techs.filter((t) => t.unlocked);
    const pending = techs.filter((t) => !t.unlocked).sort((a, b) => a.costRP - b.costRP);
    const next = pending[0];
    const points = Math.floor(research.points);
    const cost = sim.sponsorCost();
    const line = (t) => this.row({
      icon: t.icon, title: t.name, sub: t.description, state: t.unlocked ? 'on' : '', tone: t.unlocked ? 'pos' : points >= t.costRP ? 'pos' : 'info',
      value: t.unlocked ? '✓' : `${t.costRP} pts`, ratio: t.unlocked ? undefined : points / t.costRP,
      actions: t.unlocked ? [] : [{ do: 'research', id: t.id, label: 'Investigar', disabled: points < t.costRP }],
    });
    return this.section(s, {
      value: `${points}`, meta: `puntos de ciencia · ${done.length} de ${techs.length} hechas`, ratio: next ? points / next.costRP : 1, tone: next && points < next.costRP ? 'info' : 'pos',
      tip: next ? points >= next.costRP ? `Ya puedes investigar ${next.name}.` : `Faltan ${next.costRP - points} puntos para ${next.name}. Los dan las torres de tecnología, la universidad y el instituto.` : 'Todo investigado.',
    }, [
      ...(pending.length ? [
        this.group('Por investigar'), ...pending.map(line),
        // Con puntos de sobra para todo lo que falta, pagar por más sería tirar el dinero
        ...(points >= pending.reduce((sum, t) => sum + t.costRP, 0) ? [] : [this.row({
          icon: '🤝', title: 'Patrocinio de la Empresa', sub: `+${CONFIG.ECONOMY.SPONSOR.POINTS} puntos. Cada vez cuesta más`, value: money(cost),
          actions: [{ do: 'sponsor', label: 'Pagar', disabled: sim.economy.corporateFunds < cost }],
        })]),
      ] : []),
      ...(done.length ? [this.group('Investigadas'), ...done.map(line)] : []),
    ]);
  }

  _damage() {
    const { grid } = this.game;
    let count = 0;
    let cost = 0;
    for (let gy = 0; gy < grid.size; gy++) {
      for (let gx = 0; gx < grid.size; gx++) {
        const t = grid.tiles[gy][gx];
        if (t && t.building && t.building.isRoot && t.damage > 0) {
          count++;
          cost += Math.round(t.damage * 1.5);
        }
      }
    }
    return { count, cost };
  }

  _risk(s) {
    const { simulation: sim, disasters, grid } = this.game;
    const damage = this._damage();
    const pressure = Math.round(disasters.pressure || 0);
    const season = sim.season || Calendar.seasonForDay(sim.day);
    const weights = Object.entries(season.disasterWeights).sort((a, b) => b[1] - a[1]);
    const total = weights.reduce((acc, [, w]) => acc + w, 0) || 1;
    const now = disasters.activeDisaster;
    const warn = disasters.warning;
    const past = disasters.history.slice(-3).reverse();
    const side = grid.unlockedSize;
    const next = grid.nextExpansion();
    const cost = sim.expansionCost();
    const eco = sim.economy;
    return this.section(s, {
      value: now ? 'Ahora' : warn ? days(warn.countdown) : `${pressure}%`, meta: now ? now.name : warn ? `para: ${warn.disaster.name}` : 'riesgo de catástrofe', ratio: now || warn ? 1 : pressure / 100,
      tone: now || warn ? 'neg' : toneOf(pressure < 40, pressure < 75),
      tip: damage.count ? 'Repara lo dañado antes de que llegue otra.' : `En ${season.name.toLowerCase()} lo más probable: ${DISASTER_INFO[weights[0][0]].name.toLowerCase()}.`,
    }, [
      this.group('Terreno', `${side}×${side} casillas`),
      next ? this.row({
        icon: '🗺️', title: `Ampliar a ${next.size}×${next.size}`, sub: `Todo lo paga el Estado, o a medias con la Empresa (${money(cost / 2)} cada uno)`, value: money(cost),
        actions: [
          { do: 'expand', shared: false, label: 'Comprar', disabled: eco.stateFunds < cost },
          { do: 'expand', shared: true, label: 'A medias', alt: 'alt', disabled: eco.stateFunds < cost / 2 || eco.corporateFunds < cost / 2 },
        ],
      }) : this.row({ icon: '🏆', title: 'Mapa al tamaño máximo', tone: 'pos' }),
      this.group('Daños'),
      this.row({
        icon: '🛠️', title: 'Edificios dañados', sub: damage.count ? 'Lo paga el Estado' : 'Ninguno', value: damage.count, tone: damage.count ? 'neg' : 'pos',
        actions: damage.count ? [{ do: 'repair', label: `Reparar ${money(damage.cost)}` }] : [],
      }),
      this.group(`Qué puede pasar en ${season.name.toLowerCase()}`),
      ...weights.map(([type, w]) => this.row({ icon: DISASTER_INFO[type].icon, title: DISASTER_INFO[type].name, value: `${Math.round((w / total) * 100)}%`, ratio: w / total, tone: 'warn' })),
      ...(past.length ? [this.group('Últimas catástrofes'), ...past.map((h) => this.row({ icon: (DISASTER_INFO[h.type] || {}).icon || '⚠️', title: h.name, value: `Día ${h.day}` }))] : []),
    ]);
  }
}
