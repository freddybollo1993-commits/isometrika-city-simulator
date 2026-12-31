/**
 * PANTALLA GESTIÓN: mantenimiento e inspector, decretos, ciencia, y riesgos y mapa.
 */

import { PHENOMENA } from './phenomena.js';
import { CONFIG } from './config.js';
import { FullscreenHub, money, days } from './fullscreen-hub.js';
import { InspectionSection } from './inspection-section.js';

/** Lo que puede traer cada estación. */
const SEASON_RISK = { spring: ['storm', 'flood', 'tornado'], summer: ['heatwave', 'tornado'], autumn: ['hurricane', 'flood'], winter: ['blizzard', 'earthquake'] };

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
      const res = sim.repairs.urgent();
      toast(res.success ? `🛠️ ${res.count} obras terminadas por ${money(res.cost)}` : `⚠️ ${res.reason}`);
    } else if (action === 'help') {
      const res = sim.repairs.help();
      toast(res.success ? `🤝 Las empresas reciben ${money(res.cost)}` : `⚠️ ${res.reason}`);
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
      icon: p.icon || '📜', title: p.name, sub: (p.effects || []).map(([t, dir]) => `${dir === 'up' ? '▲' : '▼'} ${t}`).join(' · '),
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

  _risk(s) {
    const { simulation: sim, disasters, grid } = this.game;
    const { repairs } = sim;
    const damage = repairs.pending();
    const owed = damage.public.count + damage.roads.count;
    const fund = sim.policies.emergencyReliefFund.active;
    const wait = repairs.insuredSince === null ? 10 : Math.max(0, 10 - (sim.day - repairs.insuredSince));
    const season = sim.season;
    const now = disasters.activeDisaster;
    const warn = disasters.warning;
    const next3 = sim.weather.forecast();
    const past = disasters.history.slice(0, 4);
    const likely = SEASON_RISK[season.id].map((type) => ({ type, ...PHENOMENA[type] }));
    const side = grid.unlockedSize;
    const next = grid.nextExpansion();
    const cost = sim.expansionCost();
    const eco = sim.economy;
    return this.section(s, {
      value: now ? now.icon : warn ? days(warn.countdown) : next3.map((d) => d.icon).join(' '), meta: now ? `${now.name}, en curso` : warn ? `para: ${warn.disaster.name}` : 'los próximos tres días', ratio: now || warn ? 1 : 0,
      tone: now || warn ? 'neg' : 'pos',
      tip: owed + damage.private.count ? 'Repara lo dañado antes de que llegue otro.' : `Aviso con ${grid.hasActiveSeismicRadar() ? '6 días, gracias al radar' : '3 días; con un radar serían 6'}.`,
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
        icon: '🏛️', title: 'Edificios públicos y calles', value: owed, tone: owed ? 'neg' : 'pos',
        sub: !owed ? 'Sin daños' : fund ? `Lo arregla el Estado poco a poco: ${money(damage.public.cost + damage.roads.cost)}` : 'Nadie lo arregla: falta el Fondo de Contingencia',
        actions: owed ? [{ do: 'repair', label: `Urgente ${money(repairs.urgentCost())}`, disabled: eco.stateFunds < repairs.urgentCost() }] : [],
      }),
      this.row({
        icon: '💼', title: 'Edificios de empresas', value: damage.private.count, tone: damage.private.count ? 'neg' : 'pos',
        sub: !damage.private.count ? 'Sin daños' : repairs.aid ? `Con tu ayuda van el doble de rápido: ${money(damage.private.cost)}` : `Los arreglan las empresas: ${money(damage.private.cost)}`,
        actions: damage.private.count && !repairs.aid ? [{ do: 'help', label: `Ayudar ${money(repairs.helpCost())}`, disabled: eco.stateFunds < repairs.helpCost() }] : [],
      }),
      this.row({
        icon: '🧾', title: 'Seguro contra catástrofes', tone: repairs.insured ? 'pos' : 'info', value: repairs.insuranceOn ? (repairs.insured ? 'Cubre' : `En ${days(wait)}`) : '—',
        sub: `Paga la mitad de los daños. ${money(CONFIG.POLICIES.disasterInsurance.costPerTick)} al día el Estado y otro tanto las empresas`,
        actions: [{ do: 'policy', id: 'disasterInsurance', label: repairs.insuranceOn ? 'Retirar' : 'Contratar', alt: repairs.insuranceOn ? 'alt' : '' }],
      }),
      this.group(`Qué puede pasar en ${season.name.toLowerCase()}`),
      ...likely.map((p) => this.row({ icon: p.icon, title: p.name, sub: `Te protegen: ${p.defense.charAt(0).toLowerCase()}${p.defense.slice(1)}`, actions: [{ do: 'build', id: p.build, label: 'Construir', alt: 'alt' }] })),
      ...(past.length ? [this.group('Últimos fenómenos'), ...past.map((h) => this.row({ icon: h.icon || '⚠️', title: h.name, sub: h.hits ? `${h.hits} dañados${h.ruins ? ` · ${h.ruins} derrumbes` : ''}${h.saved ? ` · ${h.saved} salvados por tus defensas` : ''}` : 'Sin daños', value: `Día ${h.day}` }))] : []),
    ]);
  }
}
