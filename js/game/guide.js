/**
 * PRIMEROS PASOS
 * La primera ciudad de cada jugador empieza con una guía corta: usa la barra del consejero, resalta el
 * botón que toca y avanza sola al hacer cada cosa. Se puede saltar, y repetir desde Ajustes.
 */

import { Preferences } from './preferences.js';
import { jobsAdvice, privateJobs } from './jobs.js';
import { CATALOG_TABS, tabOf } from './build-catalog.js';

const HOMES = ['residential_low', 'residential_high', 'residential_social'];
const homes = (game) => HOMES.reduce((n, id) => n + game.grid.countBuildings(id), 0);

const allJobs = (game) => { const j = privateJobs(game.grid); return j.open + j.building; };
const GUIDE_JOBS = 6; // empleos nuevos que pide la guía: con uno o dos la ciudad se vuelve a parar

/** Con el edificio en la mano: si donde está no cabe, hay que moverlo antes de confirmar. */
function placing(g) {
  const { buildingId, gx, gy } = g.ghostState;
  const fits = !buildingId || g.grid.canBuild(gx, gy, buildingId).allowed;
  return fits
    ? { text: 'Aquí cabe. Si está junto a la calle, confirma.', target: '#btn-ghost-confirm' }
    : { text: 'Ahí no cabe: muévelo con el dedo o con las flechas a un hueco libre junto a la calle.', target: '.manipulator-nudge-pad' };
}

/** Cada paso: qué decir ahora (puede cambiar según lo que haga el jugador), qué resaltar y cuándo está hecho. */
export const GUIDE_STEPS = [
  {
    id: 'move',
    start: (g) => ({ x: g.camera.x, y: g.camera.y, zoom: g.camera.zoom }),
    now: () => ({ text: 'Arrastra para mover el mapa. Pellizca o usa la rueda para acercarte.' }),
    done: (g, s) => Math.hypot(g.camera.x - s.x, g.camera.y - s.y) > 40 || g.camera.zoom !== s.zoom,
  },
  {
    id: 'home',
    start: (g) => homes(g),
    now: (g) => {
      if (g.ghostState.active) return placing(g);
      if (g.ui.catalog.isOpen) {
        return g.ui.catalog.tab === 'housing'
          ? { text: 'Elige la casa. 💼 la paga la Empresa y 🏛️ la paga el Estado.', target: '.bc-card[data-id="residential_low"]' }
          : { text: 'Abre la pestaña «Vivienda».', target: '.bc-tab[data-id="housing"]' };
      }
      return { text: 'Hacen falta casas para que lleguen vecinos: toca «Construir».', target: '#btn-toggle-carousel' };
    },
    done: (g, before) => homes(g) > before,
  },
  {
    id: 'jobs',
    start: (g) => allJobs(g),
    now: (g) => {
      if (g.ghostState.active) return placing(g);
      const { def, jobs } = jobsAdvice(g.simulation);
      if (!def || jobs < GUIDE_JOBS) return { text: 'Los vecinos necesitarán trabajo. Toca ⏩ y espera a que lleguen los primeros.', target: '[data-speed="2"]' };
      const name = `«${def.name}»`;
      if (g.ui.catalog.isOpen) {
        const tab = CATALOG_TABS.find((t) => t.id === tabOf(def));
        return g.ui.catalog.tab === tab.id
          ? { text: `Elige ${name}: da ${jobs} empleos.`, target: `.bc-card[data-id="${def.id}"]` }
          : { text: `Abre la pestaña «${tab.name}».`, target: `.bc-tab[data-id="${tab.id}"]` };
      }
      return { text: `Sin trabajo no viene nadie más. Construye ${name} (${jobs} empleos).`, target: '#btn-toggle-carousel' };
    },
    done: (g, before) => allJobs(g) >= before + GUIDE_JOBS,
  },
  {
    id: 'time',
    start: (g) => g.simulation.day,
    now: () => ({ text: 'Las obras y los vecinos avanzan con los días. Toca ⏩ si quieres ir más rápido.', target: '[data-speed="2"]' }),
    done: (g, day) => g.simulation.speed >= 2 || g.simulation.day >= day + 2,
  },
  {
    id: 'city',
    now: () => ({ text: 'Toca «Ciudad» para ver qué falta y qué piden tus vecinos.', target: '#btn-stats-dropdown' }),
    done: (g) => g.ui.cityHub.isOpen,
  },
  {
    id: 'missions',
    now: () => ({ text: 'Las misiones dan dinero al cumplirlas. Ábrelas con 🎯.', target: '#btn-open-missions' }),
    done: (g) => g.ui.missionsHub.isOpen,
  },
  {
    id: 'money',
    start: () => Date.now(),
    now: () => ({ text: 'Vigila las cajas del 🏛️ Estado y la 💼 Empresa: sin dinero, todo se frena.', target: '#btn-stats-dropdown' }),
    done: (g, since) => Date.now() - since > 12000,
  },
];

export class Guide {
  constructor(game) {
    this.game = game;
    this.index = -1;
    this.timer = null;
  }

  get active() {
    return this.index >= 0;
  }

  /** Solo la primera vez en este dispositivo. */
  startIfNew() {
    if (!Preferences.get('guideDone')) this.start();
  }

  start() {
    this._go(0);
    if (!this.timer) this.timer = setInterval(() => this.check(), 300);
  }

  stop() {
    this.index = -1;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this._highlight(null);
    Preferences.set('guideDone', true);
  }

  _go(i) {
    this.index = i;
    const step = GUIDE_STEPS[i];
    this.memo = step.start ? step.start(this.game) : null;
  }

  /** ¿El jugador ya hizo lo que pedía el paso? */
  check() {
    if (!this.active) return;
    const { ui } = this.game;
    if (ui.isTitleOpen()) return;
    if (GUIDE_STEPS[this.index].done(this.game, this.memo)) {
      if (this.index + 1 >= GUIDE_STEPS.length) {
        this.stop();
        ui.showToast('🎓 ¡Listo, Alcalde! A partir de ahora esta barra te avisa de lo más urgente.');
        return;
      }
      this._go(this.index + 1);
    }
    this._highlight(this.step().target);
  }

  step() {
    return GUIDE_STEPS[this.index].now(this.game);
  }

  _highlight(selector) {
    const el = selector ? document.querySelector(selector) : null;
    document.querySelectorAll('.guide-target').forEach((n) => { if (n !== el) n.classList.remove('guide-target'); });
    if (el) el.classList.add('guide-target');
  }

  /** Lo que enseña la barra del consejero mientras dura la guía. */
  diagnostic() {
    return {
      icon: '🧭', level: 'info', label: `Primeros pasos ${this.index + 1}/${GUIDE_STEPS.length}`, text: this.step().text, action: 'guide',
    };
  }
}
