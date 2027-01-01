/**
 * PANTALLA DE CARGA
 * Entre el menú y la partida: la portada se queda de fondo y el motor dibuja mientras tanto todos los edificios
 * del mapa (pixi-renderer.js, `loadProgress`), sin que corra el tiempo. Se entra con la ciudad completa. Si el
 * dibujo se atasca se entra igualmente, y si tarda se ofrece pasar ya: nunca deja a nadie fuera de su ciudad.
 */

import { darkness, followSun } from './hours.js';

const SETTLE = 25; // fotogramas que hay que esperar como poco: el motor tarda unos pocos en elegir el detalle
const STUCK_MS = 15000; // sin avanzar nada durante tanto tiempo, se entra con lo que haya
const SKIP_MS = 12000; // a partir de aquí se ofrece entrar ya
const TIP_MS = 5000;

export const TIPS = [
  'Acércate pellizcando la pantalla: de cerca, edificios y vecinos ganan detalle.',
  'De noche los locales cierran y se encienden farolas y escaparates.',
  'Un edificio muy dañado puede derrumbarse: repáralo antes.',
  'Las nubes de la barra de arriba avisan del tiempo que viene.',
  'En Ajustes puedes guardar tu ciudad en la nube y seguir en otro teléfono.',
  'En Colección, desde el menú de inicio, puedes girar tus edificios.',
];

/** Hora a la que se entra: una partida empieza el día de madrugada, y se espera a que haya salido el sol. */
export function wakeUp(progress, day) {
  followSun(day);
  let p = progress || 0;
  if (p < 0.2) for (p = Math.max(p, 0.01); p < 0.2 && darkness(p) > 0;) p += 0.01;
  return p;
}

/** Estado de una carga. `advance` recibe el progreso del motor en cada fotograma y dice si ya se entra. */
export class LoadTracker {
  constructor(now) {
    this.start = now;
    this.movedAt = now;
    this.frames = 0;
    this.done = 0; // 0–1; nunca retrocede
    this.last = now;
  }

  /** @returns {'wait'|'skip'|'enter'} `skip`: sigue cargando, pero ya se puede ofrecer entrar */
  advance({ done, ready }, now) {
    // con la pestaña oculta no hay fotogramas: ese rato no cuenta como atasco
    if (now - this.last > 1000) { const gap = now - this.last; this.movedAt += gap; this.start += gap; }
    this.last = now;
    this.frames++;
    if (done > this.done + 0.0005) { this.done = Math.min(1, done); this.movedAt = now; }
    if (ready && this.frames >= SETTLE) { this.done = 1; return 'enter'; }
    if (now - this.movedAt > STUCK_MS) return 'enter';
    return now - this.start > SKIP_MS ? 'skip' : 'wait';
  }
}

export class LoadingScreen {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.open = false;
  }

  /** Enseña la carga y llama a `then` al entrar en la ciudad. */
  start(then) {
    const title = this.ui.elTitleScreen;
    this.then = then;
    if (!title || typeof requestAnimationFrame === 'undefined') { this._enter(); return; }
    if (!this.el) this._build(title);
    this.game.setSpeed(0);
    this.game._lastDayProgress = wakeUp(this.game._lastDayProgress, this.game.simulation.day); // los dibujos de la carga son los de esa hora
    title.classList.remove('hidden');
    title.classList.add('loading');
    title.classList.toggle('bare', !(this.ui.titleScene && this.ui.titleScene.island)); // sin la isla dibujada, todo centrado
    this.ui._titleScene(true);
    if (this.ui.titleScene) this.ui.titleScene.calm = true;
    this.skip.hidden = true;
    this.tip = Math.floor(Math.random() * TIPS.length);
    this.tipAt = 0;
    this.track = new LoadTracker(performance.now());
    if (this.open) return;
    this.open = true;
    const step = () => {
      if (!this.open) return;
      const { renderer } = this.game;
      const say = this.track.advance(renderer && renderer.loadProgress ? renderer.loadProgress() : { done: 0, ready: false }, performance.now());
      this._show(say);
      if (say === 'enter') this._enter();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _build(title) {
    this.el = document.createElement('div');
    this.el.className = 'title-loading';
    this.el.innerHTML = `
      <h2 class="title-app-name">ISOMETRICA</h2>
      <p class="load-what"><span id="load-what">Preparando tu ciudad</span><b>0 %</b></p>
      <div class="load-bar" role="progressbar" aria-labelledby="load-what" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <p class="load-tip"></p>
      <button class="title-diff-back load-skip" hidden>Entrar ya</button>`;
    title.append(this.el);
    this.bar = this.el.querySelector('.load-bar');
    this.skip = this.el.querySelector('.load-skip');
    this.skip.addEventListener('click', () => this._enter());
  }

  _show(say) {
    const pct = Math.floor(this.track.done * 100);
    if (pct !== this.pct) {
      this.pct = pct;
      this.bar.setAttribute('aria-valuenow', pct);
      this.bar.style.setProperty('--done', `${pct}%`);
      this.el.querySelector('.load-what b').textContent = `${pct} %`;
    }
    const now = performance.now();
    if (now >= this.tipAt) {
      this.tipAt = now + TIP_MS;
      this.el.querySelector('.load-tip').textContent = TIPS[this.tip++ % TIPS.length];
    }
    if (say === 'skip' && this.skip.hidden) this.skip.hidden = false;
  }

  _enter() {
    this.open = false;
    const { then } = this;
    this.then = null;
    this.ui.hideTitleScreen();
    if (this.ui.elTitleScreen) setTimeout(() => { if (!this.open) this.ui.elTitleScreen.classList.remove('loading'); }, 400); // cuando acaba de desvanecerse
    if (then) then();
  }
}
