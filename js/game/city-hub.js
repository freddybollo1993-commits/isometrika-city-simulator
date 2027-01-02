/**
 * PANTALLA CIUDAD: qué necesitan los vecinos y por qué están como están.
 * Cada fila dice cuánto falta y lleva a arreglarlo. El dinero está en Finanzas; las normas, la ciencia
 * y los riesgos, en Gestión.
 */

import { FullscreenHub, toneOf, days } from './fullscreen-hub.js';
import { CONFIG } from './config.js';
import { WEATHERS } from './weather.js';
import { effectList } from './weather-panel.js';
import { STATES, COMBOS } from './districts.js';
import { remedyOf, arrow } from './district-map.js';

const MIGRATION_TEXT = {
  growing: 'Llegan nuevos vecinos.',
  trickle: 'Llegan pocos vecinos: sube la felicidad por encima del 50 %.',
  blocked: 'No llega nadie: hace falta más felicidad o menos paro.',
  exodus: 'Los vecinos se marchan: la felicidad está por debajo del 20 %.',
  demands: 'Se marchan por exigencias vencidas: atiéndelas cuanto antes.',
  full: 'Viviendas llenas: construye más casas para seguir creciendo.',
  stable: 'Población estable.',
};

const PROBLEM_TEXT = {
  missing: 'No hay ninguno en la ciudad',
  coverage: 'Muchos vecinos lo tienen lejos',
  overloaded: 'Está saturado: amplíalo o haz otro',
};

/** Qué construir o ajustar para mejorar cada factor de la felicidad o de la seguridad. */
const FIXES = {
  'Paro elevado': { do: 'build', id: 'commercial_store', label: 'Tienda' },
  Paro: { do: 'build', id: 'commercial_store', label: 'Tienda' },
  'Falta de alimentos': { do: 'build', id: 'farm_organic', label: 'Granja' },
  Apagones: { do: 'build', id: 'utility_power_solar', label: 'Parque solar' },
  'Cortes de agua': { do: 'build', id: 'utility_water_tower', label: 'Torre de agua' },
  'Hidrantes sin presión': { do: 'build', id: 'utility_water_tower', label: 'Torre de agua' },
  Polución: { do: 'build', id: 'deco_park', label: 'Parque' },
  'Impuesto ciudadano': { do: 'quick', panel: 'taxes', label: 'Tributos' },
  'Hogares endeudados': { do: 'quick', panel: 'wages', label: 'Sueldos' },
  'Exigencias sin atender': { do: 'tab', id: 'demands', label: 'Ver' },
  'Edificios dañados': { do: 'upkeep', label: 'Reparar' },
  'Edificios deteriorados': { do: 'upkeep', label: 'Reparar' },
  'Calles en mal estado': { do: 'upkeep', label: 'Reparar' },
  Barrios: { do: 'tab', id: 'districts', label: 'Ver' },
  'Barrios sin control': { do: 'tab', id: 'districts', label: 'Ver' },
};

const pts = (v) => `${v > 0 ? '+' : '−'}${Math.abs(v)}`;

export class CityHub extends FullscreenHub {
  constructor(game, ui) {
    super(game, ui, {
      title: 'CIUDAD',
      sections: [
        { id: 'demands', icon: '📢', name: 'Prioridades', badge: () => (this.game.simulation.demands.status || []).filter((d) => d.problem).length },
        { id: 'districts', icon: '🏘️', name: 'Barrios', badge: () => this.game.simulation.districts.list.filter((d) => STATES[d.state].tone !== 'pos').length },
        { id: 'wellbeing', icon: '😊', name: 'Bienestar' },
        { id: 'people', icon: '👥', name: 'Gente y empleo' },
        { id: 'services', icon: '⚡', name: 'Luz, agua y comida' },
      ],
      aliases: { summary: 'demands', happiness: 'wellbeing', safety: 'wellbeing', environment: 'wellbeing', population: 'people', jobs: 'people' },
    });
  }

  renderSection(s) {
    const fn = { demands: this._demands, districts: this._districts, wellbeing: this._wellbeing, people: this._people, services: this._services }[s.id];
    return fn.call(this, s, this.game.simulation);
  }

  onAction(action, btn) {
    if (action === 'upkeep') this.ui.managementHub.open('inspector');
    if (action === 'see' || action === 'fix') {
      const { area, id } = btn.dataset;
      this.close();
      if (action === 'see') this.ui.districtMap.open(area);
      else this.ui.districtMap.fix(area, id);
    }
  }

  _demands(s, sim) {
    const list = sim.demands.status || [];
    const problems = list.filter((d) => d.problem).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    const fine = list.filter((d) => d.required && !d.problem);
    const later = list.filter((d) => !d.required && !d.problem);
    const buildOf = (d) => {
      const def = CONFIG.BUILDINGS[d.buildings[0]];
      return { do: 'build', id: d.buildings[0], label: 'Construir', title: def ? `Construir ${def.name}` : '' };
    };
    const services = this._serviceRatios(sim);
    const unemp = Math.round(sim.unemploymentRate || 0);
    const indicators = [
      { icon: '😊', title: 'Felicidad', value: `${Math.round(sim.happiness)}%`, ratio: sim.happiness / 100, tone: toneOf(sim.happiness >= 60, sim.happiness > 50), id: 'wellbeing' },
      { icon: '💼', title: 'Paro', value: `${unemp}%`, ratio: unemp / 50, tone: toneOf(unemp <= 8, unemp <= 25), id: 'people' },
      { icon: '🛡️', title: 'Seguridad', value: `${sim.security}%`, ratio: sim.security / 100, tone: toneOf(sim.security >= 60, sim.security >= 40), id: 'wellbeing' },
      { icon: '⚡', title: 'Luz, agua y comida', value: `${Math.round(services.worst * 100)}%`, ratio: services.worst, tone: toneOf(services.worst >= 0.99, services.worst >= 0.9), id: 'services' },
      { icon: '🌫️', title: 'Polución', value: `${sim.pollution} ppm`, ratio: sim.pollution / 80, tone: toneOf(sim.pollution <= 20, sim.pollution <= 45), id: 'wellbeing' },
    ];
    const urgent = problems[0];
    const watch = indicators.filter((i) => i.tone !== 'pos');
    const key = {
      value: problems.length || '✓',
      meta: problems.length ? (problems.length === 1 ? 'exigencia sin atender' : 'exigencias sin atender') : `Día ${sim.day} · ${sim.population} habitantes`,
      tone: problems.some((d) => d.overdue) ? 'neg' : problems.length || watch.length ? 'warn' : 'pos',
      tip: urgent
        ? urgent.overdue ? `${urgent.name} venció: los vecinos se marchan hasta que lo atiendas.` : `Empieza por ${urgent.name.toLowerCase()}: quedan ${days(urgent.daysLeft)}.`
        : watch.length ? `Todo atendido. Vigila: ${watch.map((i) => i.title.toLowerCase()).join(', ')}.` : 'Todo en orden. Buen momento para crecer.',
    };
    // Si falla un edificio concreto, sus números; si no, los de toda la ciudad
    const load = (d) => (d.problem === 'overloaded' && d.overloaded[0] ? [d.overloaded[0].served, d.overloaded[0].cap] : [sim.population, d.capacity]);
    const demandRow = (d) => this.row({
      icon: d.icon, title: d.name,
      sub: d.problem ? `${PROBLEM_TEXT[d.problem]} · ${d.overdue ? `venció hace ${days(-d.daysLeft)}` : `quedan ${days(d.daysLeft)}`}` : `Llega a ${Math.round(Math.min(1, d.coverage) * 100)}% de los vecinos`,
      ratio: load(d)[1] ? load(d)[0] / load(d)[1] : 1, value: `${load(d)[0]}/${load(d)[1]}`,
      tone: d.overdue ? 'neg' : d.problem ? 'warn' : 'pos', actions: d.problem ? [buildOf(d)] : [],
    });
    return this.section(s, key, [
      ...(problems.length ? [this.group('Piden ya'), ...problems.map(demandRow)] : []),
      this.group('Cómo va la ciudad'),
      ...indicators.map((i) => this.row({ ...i, actions: [{ do: 'tab', id: i.id, label: 'Por qué', alt: 'alt' }] })),
      ...(fine.length ? [this.group('Atendidas', fine.length, 'pos'), ...fine.map(demandRow)] : []),
      ...(later.length ? [this.group('Lo pedirán más adelante'), ...later.map((d) => this.row({ icon: d.icon, title: d.name, value: `${d.threshold} hab`, sub: `Tienes ${d.providers}` }))] : []),
    ]);
  }

  /** Filas de los factores que suman o restan, de peor a mejor, con su arreglo. */
  _factors(factors) {
    if (!factors.length) return [this.row({ icon: '⏳', title: 'Se calcula al terminar el día' })];
    const max = Math.max(10, ...factors.map((f) => Math.abs(f.value)));
    return [...factors].sort((a, b) => a.value - b.value).map((f) => this.row({
      icon: f.icon, title: f.label, value: pts(f.value), ratio: Math.abs(f.value) / max, tone: f.value < 0 ? 'neg' : 'pos',
      actions: f.value < 0 && FIXES[f.label] ? [FIXES[f.label]] : [],
    }));
  }

  _districts(s, sim) {
    const list = sim.districts.list;
    const bad = list.filter((d) => STATES[d.state].tone !== 'pos');
    const worst = list[0];
    const folk = list.reduce((n, d) => n + d.residents, 0) || 1;
    const avg = Math.round(list.reduce((n, d) => n + d.score * d.residents, 0) / folk);
    const row = (d) => {
      const why = d.reasons.find((r) => r.value < 0);
      const fix = remedyOf(why, sim);
      return this.row({
        icon: STATES[d.state].icon, title: `${d.name} · ${STATES[d.state].name.toLowerCase()}`,
        sub: `${d.residents} vecinos${d.combos.length ? ` · ${d.combos.map((c) => COMBOS[c].name.toLowerCase()).join(', ')}` : ''}${why ? ` · ${why.label}` : ''}`,
        ratio: d.score / 100, value: `${Math.round(d.score)}${arrow(d)}`, tone: STATES[d.state].tone,
        actions: [
          ...(fix && STATES[d.state].tone !== 'pos' ? [fix.upkeep ? { do: 'upkeep', label: fix.label } : { do: 'fix', id: fix.build, area: d.id, label: fix.label }] : []),
          { do: 'see', area: d.id, label: 'Mapa', alt: 'alt', title: `Ver ${d.name} en el mapa` },
        ],
      });
    };
    return this.section(s, {
      value: bad.length || (list.length ? '✓' : '—'),
      meta: bad.length ? (bad.length === 1 ? 'barrio en apuros' : 'barrios en apuros') : list.length ? `Nota media: ${avg} de 100` : 'Aún no hay barrios',
      tone: bad.some((d) => STATES[d.state].tone === 'neg') ? 'neg' : bad.length ? 'warn' : 'pos',
      tip: bad.length ? `Empieza por ${worst.name}. ${STATES[worst.state].text}` : 'Las casas quieren escuela, policía, parque, tiendas y empleo cerca.',
    }, [
      ...(list.length ? [this.group('Del peor al mejor'), ...list.map(row)] : []),
      this.group('Lo que se junta en un barrio'),
      ...Object.entries(COMBOS).map(([id, c]) => this.row({
        icon: c.icon, title: `${c.name}: ${c.needs.charAt(0).toLowerCase()}${c.needs.slice(1)}`, sub: c.text,
        value: list.filter((d) => d.combos.includes(id)).length || '', tone: c.good ? 'pos' : 'neg',
      })),
    ]);
  }

  _wellbeing(s, sim) {
    const happy = sim.happinessBreakdown || { base: 47, factors: [] };
    const safe = sim.securityBreakdown || { base: 50, factors: [] };
    const src = sim.pollutionSources || {};
    const worst = [...happy.factors].sort((a, b) => a.value - b.value)[0];
    const h = Math.round(sim.happiness);
    const air = [
      ['🏭', 'Fábricas masivas', src.massGross], ['⛏️', 'Canteras y talleres', src.suppliers], ['👥', 'Población', src.population],
      ['🔬', 'Tecnología limpia', -(src.techOffset || 0)], ['🌳', 'Parques y plazas', src.parks],
    ].filter(([, , v]) => v);
    return this.section(s, {
      value: `${h}%`, meta: 'Felicidad', ratio: h / 100, tone: toneOf(h >= 60, h > 50),
      tip: worst && worst.value < 0 ? `Lo que más resta: ${worst.label.toLowerCase()} (${pts(worst.value)}).` : h > 50 ? 'Nada resta: atrae nuevos vecinos.' : 'Hacen falta más servicios, parques y empleo.',
    }, [
      this.group('Felicidad', `${h}%`, toneOf(h >= 60, h > 50)),
      ...this._factors(happy.factors),
      this.group('Seguridad', `${sim.security}%`, toneOf(sim.security >= 60, sim.security >= 40)),
      ...this._factors(safe.factors),
      this.group('Polución del aire', `${sim.pollution} ppm`, toneOf(sim.pollution <= 20, sim.pollution <= 45)),
      ...air.map(([icon, title, v]) => this.row({ icon, title, value: `${pts(v)} ppm`, ratio: Math.abs(v) / 60, tone: v > 0 ? 'neg' : 'pos' })),
    ]);
  }

  _people(s, sim) {
    const m = sim.citizens.metrics || {};
    const edu = m.educationDistribution || {};
    const status = sim.migration?.status || 'stable';
    const change = sim.migration?.change || 0;
    const free = Math.max(0, sim.housingCapacity - sim.population);
    const used = sim.housingCapacity ? sim.population / sim.housingCapacity : 0;
    const unemp = Math.round(sim.unemploymentRate || 0);
    const openPublic = Math.max(0, (m.publicNeededCount || 0) - (m.publicWorkersCount || 0));
    const openPrivate = Math.max(0, (m.privateNeededCount || 0) - (m.privateWorkersCount || 0));
    const total = Math.max(1, (edu.superior || 0) + (edu.basic || 0) + (edu.noStudies || 0));
    const poor = m.inFinancialStressCount || 0;
    const bad = ['blocked', 'exodus', 'demands'].includes(status);
    return this.section(s, {
      value: sim.population, meta: `habitantes · ${change >= 0 ? '+' : '−'}${Math.abs(change)} hoy`, ratio: used,
      tone: bad ? 'neg' : status === 'growing' || status === 'stable' ? 'pos' : 'warn', tip: MIGRATION_TEXT[status],
    }, [
      this.group('Vivienda'),
      this.row({
        icon: '🏠', title: 'Plazas ocupadas', sub: free ? `${free} libres` : 'Todas llenas', value: `${sim.population}/${sim.housingCapacity}`,
        ratio: used, tone: toneOf(used < 0.9, used < 1), actions: [{ do: 'build', id: 'residential_low', label: 'Casa' }],
      }),
      this.row({
        icon: '💰', title: 'Hogares en apuros', sub: `Ahorro medio $${m.avgSavings || 0} · les queda ${(m.avgRemaining || 0) >= 0 ? '+' : '−'}$${Math.abs(m.avgRemaining || 0)} al día`,
        value: poor, tone: toneOf(poor === 0, poor <= 3), actions: poor ? [{ do: 'quick', panel: 'wages', label: 'Sueldos' }] : [],
      }),
      this.group('Empleo', `${unemp}% de paro`, toneOf(unemp <= 8, unemp <= 25)),
      this.row({
        icon: '🔎', title: 'Buscan trabajo', sub: openPublic + openPrivate ? `Hay ${openPublic + openPrivate} vacantes: mira los estudios y las distancias` : 'No hay vacantes: abre comercios o fábricas',
        value: m.unemployedCount || 0, ratio: unemp / 50, tone: toneOf(unemp <= 8, unemp <= 25), actions: unemp > 8 ? [{ do: 'build', id: 'commercial_store', label: 'Tienda' }] : [],
      }),
      this.row({
        icon: '🏛️', title: 'Puestos públicos', sub: openPublic ? `Faltan ${openPublic}: sin personal, los servicios fallan` : 'Plantilla completa',
        value: `${m.publicWorkersCount || 0}/${m.publicNeededCount || 0}`, ratio: m.publicStaffingRatio ?? 1, tone: toneOf(openPublic === 0, (m.publicStaffingRatio ?? 1) >= 0.7),
        actions: openPublic ? [{ do: 'quick', panel: 'wages', label: 'Sueldos' }] : [],
      }),
      this.row({
        icon: '💼', title: 'Puestos privados', sub: openPrivate ? `${openPrivate} vacantes` : 'Plantilla completa', value: `${m.privateWorkersCount || 0}/${m.privateNeededCount || 0}`,
        ratio: m.privateStaffingRatio ?? 1, tone: toneOf((m.privateStaffingRatio ?? 1) >= 0.8, (m.privateStaffingRatio ?? 1) >= 0.5),
      }),
      this.group('Estudios'),
      this.row({ icon: '🎓', title: 'Superior', value: edu.superior || 0, ratio: (edu.superior || 0) / total, tone: 'info', actions: [{ do: 'build', id: 'service_university', label: 'Universidad', alt: 'alt' }] }),
      this.row({ icon: '🛠️', title: 'Técnica', value: edu.basic || 0, ratio: (edu.basic || 0) / total, tone: 'info', actions: [{ do: 'build', id: 'service_school', label: 'Academia', alt: 'alt' }] }),
      this.row({ icon: '📕', title: 'Sin estudios', value: edu.noStudies || 0, ratio: (edu.noStudies || 0) / total, tone: 'info' }),
    ]);
  }

  _serviceRatios(sim) {
    const food = sim.population > 0 ? Math.min(1, (sim.foodCapacity || 0) / sim.population) : 1;
    const power = sim.powerRatio ?? 1;
    const water = sim.waterRatio ?? 1;
    return { food, power, water, worst: Math.min(food, power, water) };
  }

  _services(s, sim) {
    const lines = [
      ['⚡', 'Electricidad', sim.powerDemand, sim.powerSupply, 'MW', 'utility_power_solar', 'Parque solar'],
      ['💧', 'Agua potable', sim.waterDemand, sim.waterSupply, 'kL', 'utility_water_tower', 'Torre de agua'],
      ['🌾', 'Alimentos', sim.population, sim.foodCapacity || 0, 'raciones', 'farm_organic', 'Granja'],
    ].map(([icon, title, need, have, unit, id, label]) => ({ icon, title, need, have, unit, id, label, use: have > 0 ? need / have : need > 0 ? 2 : 0 }));
    const worst = [...lines].sort((a, b) => b.use - a.use)[0];
    const season = sim.season;
    const today = WEATHERS[sim.weather.now];
    const fx = effectList(sim.weather.effects());
    const pct = (v) => (Math.round((v - 1) * 100) ? `${v > 1 ? '+' : '−'}${Math.abs(Math.round((v - 1) * 100))}%` : 'Normal');
    const tone = (l) => toneOf(l.use <= 0.85, l.use <= 1);
    return this.section(s, {
      value: `${Math.round(worst.use * 100)}%`, meta: `Lo más justo: ${worst.title.toLowerCase()}`, ratio: worst.use, tone: tone(worst),
      tip: worst.use > 1 ? 'No llega a todos: baja la felicidad y paran edificios.' : worst.use > 0.85 ? 'Queda poca reserva: amplía antes de crecer.' : 'Hay reserva de sobra para crecer.',
    }, [
      this.group('En uso de lo que se produce'),
      ...lines.map((l) => this.row({
        icon: l.icon, title: l.title, sub: `Usa ${l.need} de ${l.have} ${l.unit}`, value: `${Math.round(l.use * 100)}%`, ratio: l.use, tone: tone(l),
        actions: [{ do: 'build', id: l.id, label: l.label, alt: l.use > 0.85 ? '' : 'alt' }],
      })),
      ...(season ? [
        this.group(`${season.icon} ${season.name}`),
        this.row({ icon: '⚡', title: 'Consumo de luz', value: pct(season.powerDemand), tone: season.powerDemand > 1 ? 'neg' : 'pos' }),
        this.row({ icon: '🌾', title: 'Cosechas', value: pct(season.farmYield), tone: season.farmYield < 1 ? 'neg' : 'pos' }),
      ] : []),
      this.group(`${today.icon} Hoy: ${today.name.toLowerCase()}`),
      ...(fx.length ? fx.map((q) => this.row({ icon: q.icon, title: q.title, value: q.value, tone: q.good ? 'pos' : 'neg' })) : [this.row({ icon: '👌', title: 'El tiempo no cambia nada hoy', tone: 'pos' })]),
      ...(sim.batteryMax ? [this.row({ icon: '🔋', title: 'Baterías de la red', sub: `${Math.round(sim.battery)} de ${sim.batteryMax} MW guardados`, value: `${Math.round((sim.battery / sim.batteryMax) * 100)}%`, ratio: sim.battery / sim.batteryMax, tone: sim.battery > 0 ? 'pos' : 'warn' })] : []),
    ]);
  }
}
