/**
 * PANTALLA FINANZAS: las dos cajas (Estado y Empresa) y el mercado de alrededor.
 * Cada fila es de dónde viene o adónde va el dinero; los botones llevan a lo que lo cambia.
 */

import { FullscreenHub, money, signed, toneOf, days } from './fullscreen-hub.js';
import { Calendar } from './calendar.js';

const TREND = { 1: '▲', 0: '•', '-1': '▼' };
const pct = (m) => {
  const v = Math.round((m - 1) * 100);
  return v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}%` : 'Normal';
};
/** Color de una variación: más es mejor, salvo que sea un coste. */
const trend = (m, cost = false) => (Math.round((m - 1) * 100) === 0 ? '' : (m > 1) !== cost ? 'pos' : 'neg');

export class FinanceHub extends FullscreenHub {
  constructor(game, ui) {
    super(game, ui, {
      title: 'FINANZAS',
      sections: [
        { id: 'state', icon: '🏛️', name: 'Estado' },
        { id: 'corp', icon: '💼', name: 'Empresa' },
        { id: 'market', icon: '⚖️', name: 'Traspasos y mercado' },
      ],
      aliases: { balance: 'market', outlook: 'market', supply: 'corp', ledger: 'state', works: 'state', public_works: 'state', audit: 'state', citizens: 'state' },
    });
  }

  renderSection(s) {
    const fn = { state: this._state, corp: this._corp, market: this._market }[s.id];
    return fn.call(this, s, this.game.simulation, this.game.simulation.economy);
  }

  onAction(action, btn) {
    if (action !== 'transfer') return;
    const res = this.game.simulation.economy.transferFunds(btn.dataset.type);
    this.ui.showToast(res.success ? res.message : `⚠️ ${res.reason}`);
    this.render();
  }

  /** Filas de ingresos o gastos: la barra es su parte del total; las que valen 0 no salen. */
  _flow(entries, sign) {
    const total = entries.reduce((sum, [, , v]) => sum + (v || 0), 0) || 1;
    return entries.filter(([, , v]) => Math.round(v || 0) > 0).sort((a, b) => b[2] - a[2]).map(([icon, title, v, sub, action]) => this.row({
      icon, title, sub, actions: action ? [action] : [], value: `${sign}${money(v)}`, ratio: v / total, tone: sign === '+' ? 'pos' : 'neg',
    }));
  }

  _state(s, sim, eco) {
    const st = eco.stateBreakdown || {};
    const inc = st.income || {};
    const exp = st.expenses || {};
    const net = Math.round(st.netCashflow || 0);
    const left = net < 0 ? Math.max(0, Math.floor(eco.stateFunds / -net)) : Infinity;
    const r = eco.taxRates;
    return this.section(s, {
      value: money(eco.stateFunds), meta: `${signed(net)} al día`, tone: eco.stateFunds < 0 || left <= 10 ? 'neg' : net < 0 ? 'warn' : 'pos',
      ratio: Math.min(1, left / 60),
      tip: eco.stateFunds < 0 ? 'La caja está en números rojos: sube tributos o recorta gastos.'
        : net < 0 ? `A este ritmo hay dinero para ${days(left)}.` : 'Ingresa más de lo que gasta.',
      action: { do: 'quick', panel: 'taxes', label: 'Ajustar tributos' },
    }, [
      this.group('Entra cada día', `+${money(inc.total)}`, 'pos'),
      ...this._flow([
        ['🏠', 'Vecinos', inc.residentialTax, `Tributo del ${Math.round(r.residential * 100)}%`],
        ['🏪', 'Comercios', inc.commercialTax, `Tributo del ${Math.round(r.commercial * 100)}%`],
        ['🏭', 'Fábricas', inc.industrialTax, `Tributo del ${Math.round(r.industrial * 100)}%`],
        ['💡', 'Recibos de luz y agua', inc.utilityTariffs],
        ['🏢', 'Cuota por los edificios', inc.municipalPropertyFee, 'La paga la Empresa'],
        ['🏘️', 'Vivienda social', inc.publicHousingRent],
        ['📈', 'Dividendos de la Empresa', inc.dividendTax],
        ['🌐', 'Venta de luz y agua, y ayudas', (inc.exportsRevenue || 0) + (inc.pioneerSupport || 0) + (inc.utilityDividends || 0)],
      ], '+'),
      this.group('Sale cada día', `−${money(exp.total)}`, 'neg'),
      ...this._flow([
        ['👷', 'Sueldos públicos', exp.publicPayroll, `Base de $${sim.citizens.publicWageBase} al día`, { do: 'quick', panel: 'wages', label: 'Ajustar', alt: 'alt' }],
        ['🏢', 'Edificios públicos', exp.buildingUpkeep],
        ['🛣️', 'Calles', exp.roadUpkeep],
        ['📜', 'Decretos', exp.policyCosts],
        ['🏙️', 'Administrar una ciudad grande', exp.urbanAdmin],
        ['🏦', 'Intereses de la deuda', exp.overdraftInterest],
      ], '−'),
      ...(st.regionalLevy ? [this.row({ icon: '🌍', title: 'Aporte a la región', sub: `Guardar más de ${money(st.reserve)} tiene un coste: invierte en la ciudad`, value: `−${money(st.regionalLevy)}`, tone: 'warn' })] : []),
    ]);
  }

  _corp(s, sim, eco) {
    const cb = eco.corporateBreakdown || {};
    const rev = cb.revenue || {};
    const exp = cb.expenses || {};
    const profit = Math.round(cb.netProfit || 0);
    const broke = cb.solvency === 'crisis';
    const reserve = cb.reserve || 0;
    const market = eco.supplyMarket;
    const makers = { materials: ['supply_quarry', 'Cantera'], components: ['supply_components', 'Taller'], goods: ['industrial_mass', 'Fábrica'] };
    const rows = [
      this.group('Vende cada día', `+${money(rev.total)}`, 'pos'),
      ...this._flow([
        ['🏘️', 'Alquileres', rev.citizenRents], ['🛍️', 'Compras de los vecinos', (rev.residentPurchases || 0) + (rev.priceAdjustment || 0)], ['🧳', 'Visitantes', rev.visitorSales],
        ['🏭', 'Fábricas', rev.massIndustrySales], ['🔬', 'Tecnología', rev.techIndustrySales], ['🌾', 'Alimentos', rev.farmSales], ['🧰', 'Mantenimiento', rev.maintenanceContracts],
      ], '+'),
      this.group('Gasta cada día', `−${money(exp.total)}`, 'neg'),
      ...this._flow([
        ['👷', 'Sueldos', exp.payroll, `Base de $${sim.citizens.privateWageBase} al día`, { do: 'quick', panel: 'wages', label: 'Ajustar', alt: 'alt' }], ['📦', 'Compras y funcionamiento', exp.operatingCosts],
        ['🏛️', 'Tributos', exp.taxesPaid], ['🏦', 'Intereses de la deuda', exp.overdraftInterest],
      ], '−'),
      this.row({
        icon: '🏦', title: 'Reserva', sub: cb.dividends ? `Lo que pasa de aquí se reparte: hoy ${money(cb.dividends)}. Mejor inviértelo` : 'Por encima reparte dividendos a inversores de fuera',
        value: money(reserve), ratio: reserve ? eco.corporateFunds / reserve : 0, tone: cb.dividends ? 'warn' : 'info',
      }),
    ];
    if (market) {
      rows.push(this.group('Lo que compran tus negocios'));
      for (const it of Object.values(market.items)) {
        if (!it.demand) continue;
        const [id, label] = makers[it.id];
        rows.push(this.row({
          icon: it.icon, title: it.name, sub: it.imported > 0 ? `Trae de fuera ${money(it.imported)} al día` : 'Nada de fuera',
          value: `${Math.round(it.localShare * 100)}% de aquí`, ratio: it.localShare, tone: toneOf(it.localShare >= 0.8, it.localShare >= 0.4),
          actions: it.imported > 50 && it.supply < it.demand ? [{ do: 'build', id, label }] : [],
        }));
      }
      const load = market.logisticsUsed / Math.max(1, market.logisticsCapacity);
      rows.push(this.row({
        icon: '🚚', title: 'Reparto', sub: load >= 0.95 ? 'Saturado: no cabe más mercancía local' : 'Hay sitio para más mercancía local', value: load >= 0.95 ? 'Lleno' : `${Math.round(load * 100)}% lleno`, ratio: load,
        tone: toneOf(load < 0.8, load < 0.95), actions: load >= 0.8 ? [{ do: 'build', id: 'commercial_distribution', label: 'Logística' }] : [],
      }));
    }
    return this.section(s, {
      value: money(eco.corporateFunds), meta: `${signed(profit)} al día`, ratio: (cb.margin || 0) / Math.max(1, cb.maxPossibleMargin || 22),
      tone: broke ? 'neg' : profit < 0 ? 'warn' : 'pos',
      tip: broke ? 'En crisis: baja los tributos o haz un rescate.' : `Gana ${cb.margin || 0} de cada 100 que vende. Con la plantilla llena llega a ${cb.maxPossibleMargin || 22}.`,
      action: broke ? { do: 'tab', id: 'market', label: 'Hacer un rescate' } : null,
    }, rows);
  }

  _market(s, sim, eco) {
    const h = Math.round(eco.harmonyIndex || 0);
    const region = sim.region;
    const cal = Calendar.info(sim.day);
    const { season } = cal;
    const { phase } = region;
    const forecast = region.forecast(sim.day);
    const prices = eco.marketPrices || {};
    const trends = eco.priceTrends || {};
    const infl = region.annualInflation;
    const move = (type, icon, title, from) => {
      const q = eco.transferQuote(type);
      return this.row({
        icon, title, sub: q.wait ? `Podrás hacer otro en ${days(q.wait)}` : q.enough ? `Llegan ${money(q.gets)} · comisión ${money(q.fee)}` : `${from} no tiene fondos`,
        value: money(q.amount), actions: [{ do: 'transfer', type, label: 'Traspasar', disabled: q.wait > 0 || !q.enough }],
      });
    };
    return this.section(s, {
      value: `${h}%`, meta: 'Equilibrio entre las dos cajas', ratio: h / 100, tone: toneOf(h >= 60, h >= 35),
      tip: h >= 60 ? 'Estado y Empresa van a la par.' : 'Una caja va mucho mejor que la otra: ajusta tributos y sueldos.',
    }, [
      this.group('Traspasos de emergencia'),
      move('donation', '💼', 'De la Empresa al Estado', 'La Empresa'),
      move('bailout', '🏛️', 'Del Estado a la Empresa', 'El Estado'),
      this.group(`${phase.icon} ${phase.name}`, `quedan ${days(region.daysLeft(sim.day))}`),
      this.row({ icon: '🏭', title: 'Demanda de fábricas', value: pct(phase.industrialDemand), tone: trend(phase.industrialDemand) }),
      this.row({ icon: '🚢', title: 'Precios de venta fuera', value: pct(phase.exportPrices), tone: trend(phase.exportPrices) }),
      this.row({
        icon: '🧳', title: 'Visitantes', value: pct(phase.visitors * season.tourism), tone: trend(phase.visitors * season.tourism),
        sub: forecast && forecast.phase.id !== phase.id ? `Se acerca: ${forecast.phase.name.toLowerCase()}` : '',
      }),
      this.group(`${season.icon} ${season.name}`, `día ${cal.dayOfSeason} de 30`),
      this.row({ icon: '🏗️', title: 'Coste de las obras', value: pct(season.constructionCost), tone: trend(season.constructionCost, true) }),
      this.row({ icon: '💹', title: 'Subida de precios al año', sub: `Los sueldos compran el ${Math.round(region.realWageRatio * 100)}% de lo que compraban`, value: `${infl >= 0 ? '+' : '−'}${Math.abs(infl)}%`, tone: toneOf(infl <= 5, infl <= 12) }),
      this.group('Precios en la región'),
      ...[['🌾', 'Alimentos', 'food'], ['🏭', 'Manufactura', 'massGoods'], ['🔬', 'Tecnología', 'techGoods'], ['⚡', 'Energía', 'energy'], ['💧', 'Agua', 'water']]
        .map(([icon, title, k]) => this.row({ icon, title, value: `$${prices[k]} ${TREND[trends[k]] || ''}`, tone: trends[k] > 0 ? 'pos' : trends[k] < 0 ? 'neg' : '' })),
    ]);
  }
}
