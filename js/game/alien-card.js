/**
 * FICHA DE LOS VISITANTES en el plan de acción: qué va a pasar, con qué puntería se cuenta y las tres respuestas
 * (toque de queda, interceptar ya o esperar a campo abierto). Las reglas están en aliens.js.
 */

import { ALIENS, RADAR_NAME } from './aliens.js';
import { money } from './format.js';

const OUTLOOK = {
  coming: (s) => `Llega en ${s.wait}. La primera noche explora; la segunda se lleva vecinos.`,
  explore: () => 'Está explorando. Mañana por la noche volverá a por vecinos.',
  between: (s) => `Ya eligió sitio: vuelve en ${s.wait}.`,
  abduct: () => 'Está llevándose vecinos.',
  falling: () => '¡Alcanzada! Está cayendo.',
};

/** Texto corto del aviso de la barra superior. */
export function alienNews(s) {
  if (s.team && !s.team.spent) return s.team.ready ? 'equipo en posición' : `equipo en ${s.team.left}`;
  return { coming: `llega en ${s.wait}`, explore: 'explorando la ciudad', between: `vuelve en ${s.wait}`, abduct: 'se lleva vecinos', falling: 'está cayendo' }[s.phase];
}

const button = (act, icon, name, detail, price, off, extra = '') => `<button class="threat-btn ${extra}" data-act="${act}" ${off}>
  <span>${icon} ${name}<small>${detail}</small></span>${price ? `<b>${price}</b>` : ''}</button>`;

/** @param {AlienSystem} sys @param {(cost:number) => {note:string, off:string}} pay */
export function alienCard(sys, pay) {
  const s = sys.status();
  const { visit } = sys;
  const odds = sys.odds();
  const cost = sys.cost();
  const why = sys.blocked();
  const quote = pay(cost);
  const few = Math.floor(s.take / 2);
  const some = (n) => `${n} ${n === 1 ? 'vecino' : 'vecinos'}`;
  const notes = [];
  const team = s.team && !s.team.spent ? s.team : null;
  if (team) notes.push(['', team.ready ? `🚀 El equipo está en posición${team.wait ? ' y espera a que pase por campo abierto' : ''}.` : `🚀 El equipo llega en ${team.left}${team.wait ? ' y esperará a campo abierto' : ''}.`]);
  if (s.over === 'homes') notes.push(['warn', '🏘️ Ahora está sobre edificios: si cae aquí, los dañará.']);
  if (s.over === 'open') notes.push(['', '🌳 Ahora está sobre campo abierto: buen momento para derribarla.']);
  if (sys.bold) notes.push(['warn', '😈 Nadie les ha plantado cara: vienen más a menudo y se llevan a más gente.']);
  const list = [{ label: 'Base', value: odds.base, on: true }, ...odds.parts]
    .map((q) => `<span class="${q.on ? '' : 'off'}">${q.on ? '✔' : '✖'} ${q.label === 'Radar' ? RADAR_NAME : q.label} +${q.value} %</span>`).join('');

  const actions = [];
  if (visit.night < 2) {
    actions.push(button('curfew', visit.curfew ? '✅' : '🌙', visit.curfew ? 'Toque de queda decretado' : 'Toque de queda',
      visit.curfew ? 'Toca para retirarlo' : `Gratis: se llevarán a ${few === s.take - few ? some(few) : `${few} o ${some(s.take - few)}`} en vez de ${s.take}; esa noche las tiendas venden un ${Math.round((1 - ALIENS.CURFEW_SHOPS) * 100)} % menos`, '', '', visit.curfew ? 'gain' : ''));
  }
  if (team) {
    actions.push(button('hold', team.wait ? '🎯' : '🌳', team.wait ? 'Disparar en cuanto pueda' : 'Esperar a campo abierto', team.wait ? 'Aunque esté sobre edificios' : 'Aguanta hasta que pase por un parque, un campo o el mar; puede que no pase', '', ''));
  } else if (!visit.down) {
    const trip = sys.travel();
    const off = why ? 'disabled' : quote.off;
    const from = why || (visit.team ? 'Otro intento: el equipo ya está en su sitio' : `Desde ${trip.place} · llega en ${sys.tripText()}`);
    actions.push(button('intercept', '🚀', `Interceptar · ${odds.total} %`, `${from}. Dispara en cuanto pueda${quote.note}`, money(cost), off));
    if (!why) actions.push(button('intercept-open', '🌳', 'Interceptar en campo abierto', 'Espera a que no haya edificios debajo; si no dispara, se devuelve el dinero', money(cost), off));
  }
  return `<section class="threat-card">
    <header><span class="threat-icon">🛸</span>
      <div><strong>${s.name}</strong><small>${OUTLOOK[s.phase](s)}</small></div>
      ${s.ship ? '<button class="threat-locate" data-act="ship" aria-label="Ver en el mapa">📍</button>' : ''}</header>
    ${s.phase === 'falling' ? '' : `<div class="threat-stats"><span>👽 Se llevaría a ${some(s.take)}</span><span>🎯 Derribo ${odds.total} %</span></div>
    <div class="threat-odds">${list}</div>`}
    ${notes.map(([c, t]) => `<div class="threat-note ${c}">${t}</div>`).join('')}
    <div class="threat-actions">${actions.join('')}</div>
  </section>`;
}
