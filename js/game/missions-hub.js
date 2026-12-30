/**
 * MISIONES: hitos en curso y logros, con el mismo esquema de pantalla completa.
 */

import { FullscreenHub, money } from './fullscreen-hub.js';
import { MISSIONS } from './missions.js';

const rewardText = (r) => [
  r.state ? `🏛️ ${money(r.state)}` : '',
  r.corp ? `💼 ${money(r.corp)}` : '',
  r.rp ? `🔬 ${r.rp} de ciencia` : '',
].filter(Boolean).join(' · ');

export class MissionsHub extends FullscreenHub {
  constructor(game, ui) {
    super(game, ui, {
      title: 'MISIONES',
      sections: [
        { id: 'current', icon: '🎯', name: 'En curso' },
        { id: 'done', icon: '🏆', name: 'Logros' },
      ],
    });
    const btn = document.getElementById('btn-open-missions');
    if (btn) {
      btn.addEventListener('click', () => {
        if (this.game.audio) this.game.audio.playClick();
        this.open('current');
      });
    }
  }

  get ms() {
    return this.game.simulation.missions;
  }

  renderSection(s) {
    return s.id === 'current' ? this._current(s) : this._done(s);
  }

  onAction(action, btn) {
    if (action !== 'claim') return;
    const res = this.ms.claim(btn.dataset.id);
    if (res.ok) {
      if (this.game.audio) this.game.audio.playChime();
      this.ui.showToast(`🎁 ${res.mission.title}: ${rewardText(res.reward)}`);
      this.ui.updateHUD(this.game.simulation, this.game.research);
    }
    this.render();
  }

  _current(s) {
    const done = this.ms.completed.length;
    const claimable = this.ms.claimable();
    const active = this.ms.active();
    return this.section(s, {
      value: `${done}/${MISSIONS.length}`, meta: 'misiones cumplidas', ratio: done / MISSIONS.length, tone: 'pos',
      tip: claimable.length ? `Tienes ${claimable.length === 1 ? 'un premio' : `${claimable.length} premios`} por recoger.` : active.length ? `A continuación: ${active[0].desc.toLowerCase()}.` : 'Las has cumplido todas.',
    }, [
      ...(claimable.length ? [this.group('Premios por recoger'), ...claimable.map((m) => this.row({
        icon: m.icon, title: m.title, sub: rewardText(this.ms.rewardOf(m)), value: '✓', tone: 'pos', state: 'on', actions: [{ do: 'claim', id: m.id, label: 'Recoger' }],
      }))] : []),
      ...(active.length ? [this.group('En curso'), ...active.map((m) => {
        const p = this.ms.progress(m);
        return this.row({ icon: m.icon, title: m.desc, sub: `Premio: ${rewardText(this.ms.rewardOf(m))}`, value: `${p}/${m.goal}`, ratio: p / m.goal, tone: 'info' });
      })] : []),
    ]);
  }

  _done(s) {
    const claimed = MISSIONS.filter((m) => this.ms.claimed.includes(m.id));
    const left = MISSIONS.length - this.ms.completed.length;
    return this.section(s, {
      value: `${claimed.length}`, meta: 'logros conseguidos', ratio: claimed.length / MISSIONS.length, tone: 'pos',
      tip: left ? `${left === 1 ? 'Queda una misión' : `Quedan ${left} misiones`} por cumplir.` : 'Has conseguido todos los logros.',
    }, claimed.length
      ? claimed.map((m) => this.row({ icon: m.icon, title: m.title, sub: m.desc, value: '✓', tone: 'pos', state: 'on' }))
      : [this.row({ icon: '📭', title: 'Aún no hay logros', sub: 'Recoge tu primer premio en «En curso»' })]);
  }
}
