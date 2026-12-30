/**
 * VENTANA PEQUEÑA CON UNA DECISIÓN
 * Un aviso con hasta tres botones. Mientras está abierta el juego queda en pausa.
 */

export class CityDialog {
  constructor(game) {
    this.game = game;
    this.root = null;
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
  }

  get isOpen() {
    return !!this.root;
  }

  /**
   * @param {{icon:string, title:string, html:string, actions:{label:string, main?:boolean, run?:(root:HTMLElement)=>(boolean|void)}[]}} o
   * `run` puede devolver false para dejar la ventana abierta.
   */
  open({ icon, title, html, actions }) {
    this.close();
    const sim = this.game.simulation;
    this.resumeSpeed = sim.isPaused ? 0 : sim.speed;
    this.game.setSpeed(0);

    const root = document.createElement('div');
    root.className = 'city-dialog';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', title);
    root.innerHTML = `
      <div class="city-dialog-box">
        <h3><span>${icon}</span> ${title}</h3>
        <div class="city-dialog-body">${html}</div>
        <div class="city-dialog-actions">
          ${actions.map((a, i) => `<button class="hub-btn ${a.main ? '' : 'alt'}" data-i="${i}">${a.label}</button>`).join('')}
        </div>
      </div>`;
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((evt) => {
      root.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
    });
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-i]');
      if (!btn) return;
      if (this.game.audio) this.game.audio.playClick();
      const action = actions[Number(btn.dataset.i)];
      if (action.keepOpen) {
        action.run(root);
        return;
      }
      this.close();
      if (action.run) action.run(root);
    });
    document.body.appendChild(root);
    document.addEventListener('keydown', this._onKey);
    this.root = root;
  }

  close() {
    if (!this.root) return;
    document.removeEventListener('keydown', this._onKey);
    this.root.remove();
    this.root = null;
    if (!this.game.ui.isTitleOpen() && !this.game.ui.isFullscreenOpen()) this.game.setSpeed(this.resumeSpeed);
  }
}
