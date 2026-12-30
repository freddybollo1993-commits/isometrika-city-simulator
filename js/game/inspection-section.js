/**
 * INSPECTOR: qué edificios y calles necesitan mantenimiento, de peor a mejor, y cómo fueron las visitas.
 * Es una sección de la pantalla de Gestión (`hub`).
 */

import { CONFIG } from './config.js';
import { money, days, toneOf } from './fullscreen-hub.js';
import { CONDITION_LABELS, VERDICTS } from './maintenance.js';

const MAX_ROWS = 30;

const dueText = (c) => (c.dueIn < 0 ? `venció hace ${days(-c.dueIn)}` : c.dueIn === 0 ? 'vence hoy' : `toca en ${days(c.dueIn)}`);

export class InspectionSection {
  constructor(hub, icons) {
    this.hub = hub;
    this.icons = icons;
  }

  get m() {
    return this.hub.game.simulation.maintenance;
  }

  /** Atiende un botón de la sección; devuelve false si no es suyo. */
  onAction(action, btn) {
    const { game, ui } = this.hub;
    const gx = Number(btn.dataset.gx);
    const gy = Number(btn.dataset.gy);
    if (action === 'preventive' || action === 'corrective') {
      const res = action === 'preventive' ? this.m.preventive(gx, gy) : this.m.corrective(gx, gy);
      if (res.ok) {
        if (game.audio) game.audio.playBuild();
        const what = action === 'preventive' ? '🧰 Preventivo' : '🔧 Correctivo';
        ui.showToast(`${what}: ${res.name} (−${money(res.cost)})${res.reopened ? ' · reabierto' : ''}`);
      } else {
        ui.showToast(`⚠️ ${res.reason}`);
      }
    } else if (action === 'roads') {
      const res = this.m.maintainRoads(btn.dataset.kind);
      ui.showToast(res.count
        ? `🛣️ ${res.count} tramos atendidos (−${money(res.cost)})${res.short ? ' · faltaron fondos para el resto' : ''}`
        : '⚠️ Sin fondos para las calles');
    } else if (action === 'locate') {
      // Cierra la pantalla y lleva la cámara al edificio con su ficha abierta
      this.hub.close();
      const tile = game.grid.getTile(gx, gy);
      game.camera.panToGrid(gx, gy, game.camera.zoom);
      if (tile && tile.building) ui.showInspector(gx, gy, tile.building);
      return true;
    } else return false;
    ui.updateInspectionBadge();
    return true;
  }

  /** Edificios (ordenados de peor a mejor estado) y cuentas de las calles. */
  _survey() {
    const list = [];
    const roads = { count: 0, due: 0, worn: 0, prevCost: 0, corrCost: 0 };
    const { grid } = this.hub.game;
    for (let gy = 0; gy < grid.size; gy++) {
      for (let gx = 0; gx < grid.size; gx++) {
        const b = grid.tiles[gy][gx].building;
        if (!b || !b.isRoot || !CONFIG.BUILDINGS[b.id]) continue;
        const c = this.m.condition(b);
        if (b.id === 'road') {
          const costs = this.m.costs(b);
          roads.count++;
          if (c.canPreventive) { roads.due++; roads.prevCost += costs.preventive; }
          if (c.canCorrective) { roads.worn++; roads.corrCost += costs.corrective; }
        } else list.push({ b, def: CONFIG.BUILDINGS[b.id], gx, gy, c });
      }
    }
    list.sort((a, b) => b.c.score - a.c.score || a.c.dueIn - b.c.dueIn);
    return { list, roads };
  }

  _building({ b, def, gx, gy, c }) {
    const label = CONDITION_LABELS[c.level];
    const costs = this.m.costs(b, def);
    const payer = this.hub.game.simulation.getFundingType(def) === 'public' ? 'el Estado' : 'la Empresa';
    const at = { gx, gy };
    const actions = [];
    if (c.level !== 'condemned') {
      if (!b.closed && c.canPreventive) actions.push({ ...at, do: 'preventive', label: `🧰 ${money(costs.preventive)}`, title: 'Mantenimiento preventivo' });
      if (c.canCorrective) actions.push({ ...at, do: 'corrective', label: `🔧 ${money(costs.corrective)}`, title: 'Reparar el desgaste' });
    }
    actions.push({ ...at, do: 'locate', label: '📍', alt: 'alt icon', title: 'Ver en el mapa' });
    const when = b.closed ? (b.closed.kind === 'permanent' ? 'solo se puede demoler' : 'reabre con una reparación') : dueText(c);
    return this.hub.row({
      icon: this.icons[b.id] || '🏢', title: def.name, sub: `${label.name} · ${when} · paga ${payer}`,
      value: `${c.wear}%`, ratio: c.wear / 100, tone: toneOf(c.wear < 25 && label.tone !== 'neg', c.wear < 50 && label.tone !== 'neg'), actions,
    });
  }

  render(s) {
    const { hub } = this;
    const sim = hub.game.simulation;
    const every = sim.difficulty.inspectionEvery;
    const left = Math.max(0, (this.m.nextInspectionDay || sim.day + every) - sim.day);
    const { list, roads } = this._survey();
    const needs = list.filter((x) => x.c.level !== 'ok');
    const st = this.m.stats;
    const urgent = needs.some((x) => ['worn', 'damaged', 'critical', 'closed'].includes(x.c.level));
    const roadRow = (kind, icon, title, n, cost) => hub.row({
      icon, title, sub: n ? `${n} de ${roads.count} tramos` : 'Todos al día', value: n ? money(cost) : '✓', ratio: roads.count ? n / roads.count : 0, tone: n ? 'warn' : 'pos',
      actions: n ? [{ do: 'roads', kind, label: 'Arreglar' }] : [],
    });
    return hub.section(s, {
      value: left === 0 ? 'Hoy' : days(left), meta: `para la visita del inspector · cada ${every}`, ratio: 1 - left / every,
      tone: needs.length ? (urgent || left <= 3 ? 'neg' : 'warn') : 'pos',
      tip: needs.length ? `${needs.length === 1 ? 'Un edificio necesita' : `${needs.length} edificios necesitan`} mantenimiento. Con un 40% de desgaste hay multa; con un 60%, cierre.` : 'Todos los edificios están al día.',
    }, [
      hub.group('Edificios que atender', `${needs.length} de ${list.length}`, needs.length ? 'warn' : 'pos'),
      ...(needs.length ? needs.slice(0, MAX_ROWS).map((x) => this._building(x)) : [hub.row({ icon: '✅', title: 'Nada pendiente', sub: list[0] ? `Lo próximo: ${list[0].def.name}, ${dueText(list[0].c)}` : '' })]),
      ...(needs.length > MAX_ROWS ? [hub.row({ icon: '➕', title: `${needs.length - MAX_ROWS} más`, sub: 'Se muestran los que más lo necesitan' })] : []),
      hub.group('Calles', `${roads.count} tramos`),
      roadRow('preventive', '🧰', 'Mantenimiento de las calles', roads.due, roads.prevCost),
      roadRow('corrective', '🕳️', 'Baches', roads.worn, roads.corrCost),
      hub.group('Visitas anteriores', st.cleanStreak ? `${st.cleanStreak} seguidas sin multas` : '', 'pos'),
      ...(this.m.history.length ? this.m.history.slice(0, 5).map((h) => {
        const fined = h.results.filter((r) => r.fine);
        return hub.row({
          icon: h.totalFine ? '⚠️' : '✅', title: `Día ${h.day}`, tone: h.totalFine ? 'neg' : 'pos', value: h.totalFine ? `−${money(h.totalFine)}` : 'En regla',
          sub: fined.length ? fined.slice(0, 3).map((r) => `${VERDICTS[r.verdict].icon} ${r.name}`).join(' · ') : `${h.results.length} edificios revisados`,
        });
      }) : [hub.row({ icon: '📭', title: 'Aún no ha venido', sub: 'La primera visita llegará pronto' })]),
    ]);
  }
}
