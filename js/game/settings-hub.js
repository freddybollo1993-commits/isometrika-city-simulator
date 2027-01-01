/**
 * AJUSTES (distribución minimalista de Ramen Mania)
 * Barra superior con ◀ y título; a la izquierda los ajustes con interruptores SÍ / NO y a la
 * derecha los botones de acción. Pausa el juego mientras está abierta.
 */

import { Preferences } from './preferences.js';
import { renderHouse } from '../engine/pixel/house-mesh.js';
import { renderShop } from '../engine/pixel/shop-mesh.js';
import { CONFIG, designOf } from './config.js';
import { APP_BUILD } from '../version.js';
import { openReport } from './report.js';
import { recentErrors, gpuFailure, clearGpuFailure, ENGINES, engineName, engineChoice, resolveEngine, engineResults, getCurrentEngine } from './diagnostics.js';

const DETAIL_NAMES = { 1: 'Estándar', 2: 'Alto', 4: 'Ultra', 8: 'Máximo' };
const SOUND_NOTES = {
  ok: '✅ El juego está sonando. Si no lo oyes: sube el volumen multimedia del teléfono, mira si el Bluetooth lo manda a unos auriculares o al coche, y comprueba que la pestaña no esté silenciada.',
  blocked: '⚠️ El navegador no deja salir el sonido. Cierra la pestaña, abre el juego otra vez y toca la pantalla. Si sigue igual, mira en el candado de la dirección que el permiso de sonido esté activado.',
  none: '⚠️ Este navegador no puede tocar el sonido del juego. Prueba con Chrome.',
  muted: 'El sonido está apagado.',
};
const DETAIL_DEFAULT = () => 8; // el mismo que defaultDetail() del motor

/** Mide cuánto tarda dibujar un edificio a cada densidad de detalle en este dispositivo (ms, mediana). */
function benchmarkDetail() {
  const look = { snow: 0, cover: 1, tint: 0, lawn: [127, 192, 130] };
  const house = CONFIG.BUILDINGS.residential_low;
  const shop = CONFIG.BUILDINGS.commercial_store;
  const out = {};
  for (const S of [1, 2, 4, 8]) {
    const times = [];
    for (let i = 0; i < 6; i++) {
      const t0 = performance.now();
      if (i % 2 === 0) {
        renderHouse({ S, w: 2, design: designOf(house, i % 6), lot: i % 4, floors: 2, floorPx: 14, level: 2, rotation: 0, night: false, season: look, seed: i }).comp.toCanvas();
      } else {
        const d = designOf(shop, i % 4);
        renderShop({ S, kind: i % 4, walls: d.walls || [shop.colorTop, shop.colorLeft, shop.colorRight], accent: d.accent, lot: i % 4, level: 2, rotation: 0, night: false, season: look, seed: i }).comp.toCanvas();
      }
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    out[S] = times[Math.floor(times.length / 2)];
  }
  // Recomendación. Los edificios se dibujan en segundo plano: el tiempo solo decide cuánto tarda en afinarse
  // la imagen. Sin trabajadores se dibuja en el fotograma y el margen es mucho menor.
  const apart = typeof Worker !== 'undefined' && Preferences.get('workers') !== false;
  const [max, ultra, high] = apart ? [700, 250, 60] : [0, 40, 20];
  out.best = out[8] <= max ? 8 : out[4] <= ultra ? 4 : out[2] <= high ? 2 : 1;
  return out;
}

export class SettingsHub {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.root = null;
    this.resumeSpeed = null;
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
  }

  /** Pregunta al servidor cuál es la versión publicada (sin usar la caché) y avisa si hay una más nueva. */
  async _checkVersion() {
    try {
      const res = await fetch(new URL('../version.js', import.meta.url).href + '?c=' + Date.now(), { cache: 'no-store' });
      const m = /APP_BUILD\s*=\s*'([^']+)'/.exec(await res.text());
      this.latestBuild = m ? m[1] : null;
    } catch (e) {
      this.latestBuild = null; // sin conexión: solo se muestra la versión cargada
    }
    if (this.root) this.render();
  }

  get isOpen() {
    return !!this.root;
  }

  open() {
    if (this.root) return;
    this.ui.closeModals();
    if (this.ui.financeHud) this.ui.financeHud.close();
    if (this.ui.catalog) this.ui.catalog.close();
    this.ui.closeInspector();
    this.ui.allHubs().forEach((h) => { if (h !== this) h.close(); });

    const sim = this.game.simulation;
    this.resumeSpeed = sim.isPaused ? 0 : sim.speed;
    this._setSpeed(0);

    const root = document.createElement('div');
    root.className = 'settings-screen';
    root.setAttribute('role', 'dialog');
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((evt) => {
      root.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
    });
    root.addEventListener('click', (e) => this._onClick(e));
    document.body.appendChild(root);
    this.root = root;
    this.render();
    this._checkVersion();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.root === root) root.classList.add('open');
    }));
    document.addEventListener('keydown', this._onKey);
  }

  close() {
    if (!this.root) return;
    document.removeEventListener('keydown', this._onKey);
    const root = this.root;
    this.root = null;
    root.classList.remove('open');
    setTimeout(() => root.remove(), 180);
    this._setSpeed(this.resumeSpeed === null ? 1 : this.resumeSpeed);
    this.ui.updateHUD(this.game.simulation, this.game.research);
  }

  _setSpeed(speed) {
    this.game.setSpeed(speed);
  }

  _toggle(label, key, on) {
    return `
      <div class="st-row">
        <div class="st-lab">${label}</div>
        <div class="st-tg">
          <button data-action="${key}" data-v="1" class="${on ? 'on' : ''}">SÍ</button>
          <button data-action="${key}" data-v="0" class="${on ? '' : 'on no'}">NO</button>
        </div>
      </div>`;
  }

  /** Volumen de la música o del ambiente: no, bajo o normal. */
  _volume(label, id) {
    const now = this.game.audio.volumeOf(id);
    const buttons = [[0, 'NO'], [0.5, 'BAJO'], [1, 'NORMAL']]
      .map(([v, name]) => `<button data-action="volume" data-id="${id}" data-v="${v}" class="${now === v ? (v ? 'on' : 'on no') : ''}">${name}</button>`).join('');
    return `
      <div class="st-row">
        <div class="st-lab">${label}</div>
        <div class="st-tg three">${buttons}</div>
      </div>`;
  }

  render() {
    if (!this.root) return;
    const smart = !!Preferences.get('smartDock');
    const xray = Preferences.get('xray') !== false;
    const fpsCap = Preferences.get('fpsCap') !== false;
    const sound = !(this.game.audio && this.game.audio.muted);
    const stored = Preferences.get('detail');
    const detail = [1, 2, 4, 8].includes(stored) ? stored : DETAIL_DEFAULT();
    const bench = this.benchResult;
    let canvasWhy = 'Motivo desconocido.';
    try {
      const err = sessionStorage.getItem('isometrica_gpu_error');
      const failed = gpuFailure(getCurrentEngine());
      if (engineChoice() === 'canvas') canvasWhy = 'Lo elegiste en «Motor gráfico».';
      else if (failed) canvasWhy = `El motor ${engineName(getCurrentEngine())} falló en este dispositivo (${failed.info}), así que el juego arranca con este. Elige otro motor o reinténtalo.`;
      else if (err) canvasWhy = `Error de la GPU: ${err}`;
      else if (new URLSearchParams(window.location.search).has('canvas2d')) canvasWhy = 'La dirección contiene ?canvas2d, que fuerza este modo.';
      else canvasWhy = 'El navegador no ofrece WebGL ahora mismo. Tras un fallo de la GPU, Chrome lo bloquea para la página hasta que se cierra del todo (Ajustes del móvil → Aplicaciones → Chrome → Forzar detención).';
    } catch (e) {
      // sin almacenamiento de sesión
    }
    const benchNote = bench
      ? ` Prueba: Estándar ${bench[1].toFixed(0)} ms · Alto ${bench[2].toFixed(0)} ms · Ultra ${bench[4].toFixed(0)} ms · Máximo ${bench[8].toFixed(0)} ms por edificio → recomendado: ${DETAIL_NAMES[bench.best]}.`
      : '';
    const detailButtons = [1, 2, 4, 8]
      .map((v) => `<button data-action="detail" data-v="${v}" class="${detail === v ? 'on' : ''}">${DETAIL_NAMES[v]}</button>`)
      .join('');
    const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const rendererClass = this.game.renderer ? this.game.renderer.constructor.name : '';
    const gpu = rendererClass !== 'Renderer'; // Renderer = Canvas 2D de respaldo
    const r0 = this.game.renderer;
    const engineLabel = rendererClass === 'PixiRenderer' ? `GPU (${r0.engineLabel ? r0.engineLabel() : 'PixiJS'})` : rendererClass === 'Renderer' ? 'compatible (Canvas)' : 'GPU (iniciando…)';
    const choice = engineChoice();
    const results = engineResults();
    const mark = (id) => {
      const res = results[resolveEngine(id)];
      return id === 'canvas' || !res ? '' : res.ok ? ' ✅' : res.unavailable ? ' —' : ' ❌';
    };
    const engineButtons = ENGINES.map((e) => `<button data-action="engine" data-v="${e.id}" class="${e.id === choice ? 'on' : ''}">${e.short}${mark(e.id)}</button>`).join('');
    const resultLines = ENGINES.filter((e) => e.id !== 'auto' && e.id !== 'canvas').map((e) => {
      const res = results[e.id];
      const txt = !res ? 'sin probar' : res.ok ? `✅ ${res.info}` : res.unavailable ? `— ${res.info}` : `❌ falló (${res.info})`;
      return `${e.label}: ${txt}`;
    }).join(' · ');
    const errs = recentErrors();
    const errorNote = errs.length ? `<p class="st-note">Errores recientes: ${errs.map((t) => t.replace(/</g, '&lt;')).join(' | ')}</p>` : '';
    let diagNote = '';
    if (this.showDiag) {
      const r = this.game.renderer;
      const since = this.game._lastRenderAt ? `último dibujo hace ${((performance.now() - this.game._lastRenderAt) / 1000).toFixed(1)} s` : 'aún no ha dibujado';
      const info = r && r.diagnostics ? r.diagnostics(this.game.camera) : `motor ${rendererClass || 'ninguno'}`;
      diagNote = `<p class="st-note">🩺 ${info.replace(/</g, '&lt;')} · ${since} · pantalla ${window.innerWidth}×${window.innerHeight} · DPR ${window.devicePixelRatio}</p>`;
    }

    this.root.innerHTML = `
      <div class="st-top">
        <button class="st-nav" data-action="close" aria-label="Volver">◀</button>
        <h2>AJUSTES</h2>
        <span class="st-nav-space"></span>
      </div>
      <div class="st-body">
        <div class="st-col">
          ${this._toggle('Modo inteligente', 'smart', smart)}
          ${this._toggle('Ver a través al construir', 'xray', xray)}
          ${this._toggle('Limitar a 60 fps (ahorra batería)', 'fpscap', fpsCap)}
          ${this._toggle('Sonido', 'sound', sound)}
          ${sound ? this._volume('Música', 'music') + this._volume('Ambiente de la ciudad', 'ambient') : ''}
          ${sound ? `<button class="st-btn" data-action="sound-test">${this.soundTesting ? '🔊 Escucha…' : '🔊 Probar sonido'}</button>${this.soundNote ? `<p class="st-note">${this.soundNote}</p>` : ''}` : ''}
          ${this._toggle('Pantalla completa', 'fullscreen', full)}
          <div class="st-row">
            <div class="st-lab">Detalle gráfico</div>
            <div class="st-tg three">${detailButtons}</div>
          </div>
          ${rendererClass === 'Renderer' && detail > 2 ? `<p class="st-note">⚠️ Ahora mismo se ve como mucho en Alto, porque el juego funciona sin la tarjeta gráfica. ${canvasWhy}</p><button class="st-btn" data-action="gpu">⚡ Volver a usar la tarjeta gráfica</button>` : ''}
          <p class="st-note">${detail >= 4 ? `${DETAIL_NAMES[detail]} usa mucha memoria y puede dar tirones en móviles modestos. ` : ''}El detalle real sube al acercar el zoom.${benchNote}</p>
          <button class="st-btn" data-action="detail-test">${this.benchRunning ? '⏱ Midiendo…' : '⏱ Probar rendimiento'}</button>
          <div class="st-row">
            <div class="st-lab">Motor gráfico</div>
            <div class="st-engines">${engineButtons}</div>
          </div>
          <p class="st-note">Al cambiarlo el juego se guarda y se recarga. ${choice === 'auto' ? `Automático usa ${engineName(resolveEngine('auto'))} (el mejor que ya funcionó aquí). ` : ''}Si un motor falla, el juego vuelve solo al compatible y lo anota aquí. Resultados en este dispositivo: ${resultLines.replace(/</g, '&lt;')}</p>
          <p class="st-note">Dificultad: ${this.game.simulation.difficulty.icon} ${this.game.simulation.difficulty.name} · Motor: ${engineLabel} · Autoguardado cada 30 s · Versión ${APP_BUILD}${this.latestBuild && this.latestBuild !== APP_BUILD ? ` · ⚠️ hay una más nueva (${this.latestBuild})` : this.latestBuild ? ' · al día ✅' : ''}</p>
          <p class="st-note">Grabaciones de animales, viento y mar: Joseph Sardin - BigSoundBank.com</p>
          ${this.latestBuild && this.latestBuild !== APP_BUILD ? '<button class="st-btn" data-action="reload">🔄 Actualizar el juego</button>' : ''}
          ${errorNote}
          <button class="st-btn" data-action="diag">🩺 ${this.showDiag ? 'Ocultar diagnóstico' : 'Diagnóstico del motor'}</button>
          ${diagNote}
          ${gpu ? '' : `<p class="st-note">ℹ️ Estás en el motor compatible: dibuja el pixel art (hasta el nivel Alto) sin usar la GPU. ${canvasWhy}</p><button class="st-btn" data-action="gpu">⚡ Reintentar ${engineName(resolveEngine(choice === 'canvas' ? 'auto' : choice))}</button>`}
        </div>
        <div class="st-col st-actions">
          <button class="st-btn" data-action="center">🎯 Centrar vista</button>
          <button class="st-btn" data-action="save">💾 Guardar ahora</button>
          <button class="st-btn" data-action="cloud">☁️ Partida en la nube</button>
          <div class="st-pair">
            <button class="st-btn" data-action="export">📤 Exportar</button>
            <button class="st-btn" data-action="import">📥 Importar</button>
          </div>
          <button class="st-btn" data-action="guide">🧭 Repetir los primeros pasos</button>
          <button class="st-btn" data-action="report">🐞 Informar de un problema</button>
          <button class="st-btn" data-action="title">🏠 Menú principal</button>
          <button class="st-btn st-danger" data-action="reset">⚠️ Nueva ciudad</button>
        </div>
      </div>`;
  }

  /** Cambio de motor gráfico: se guarda la partida y se recarga con el motor nuevo. */
  _selectEngine(choice) {
    Preferences.set('engine', choice);
    clearGpuFailure(resolveEngine(choice)); // elegirlo de nuevo es reintentarlo
    this._reloadWithoutFallback();
  }

  /** Guarda antes de recargar; si no se puede, deja decidir si se pierde lo no guardado. */
  _saveBeforeReload() {
    return this.game.storage.save()
      || window.confirm('No se pudo guardar la partida. Si recargas se perderán los últimos cambios. ¿Recargar igualmente?');
  }

  _reloadWithoutFallback() {
    try { sessionStorage.removeItem('isometrica_gpu_error'); } catch (err) { /* nada */ }
    if (!this._saveBeforeReload()) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('canvas2d');
    window.location.replace(url.toString());
  }

  _onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const game = this.game;
    const ui = this.ui;
    const action = btn.dataset.action;
    const yes = btn.dataset.v === '1';
    if (game.audio) game.audio.playClick();

    if (action === 'close') {
      this.close();
    } else if (action === 'smart') {
      Preferences.set('smartDock', yes);
      ui.updateSmartDock();
    } else if (action === 'fpscap') {
      Preferences.set('fpsCap', yes);
    } else if (action === 'xray') {
      Preferences.set('xray', yes);
    } else if (action === 'diag') {
      this.showDiag = !this.showDiag;
    } else if (action === 'engine') {
      this._selectEngine(btn.dataset.v);
      return;
    } else if (action === 'gpu') {
      const choice = engineChoice() === 'canvas' ? 'auto' : engineChoice();
      Preferences.set('engine', choice);
      clearGpuFailure(resolveEngine(choice));
      this._reloadWithoutFallback();
      return;
    } else if (action === 'reload') {
      if (!this._saveBeforeReload()) return;
      window.location.reload();
      return;
    } else if (action === 'detail') {
      Preferences.set('detail', parseInt(btn.dataset.v, 10));
      game.handleResize(); // el detalle también fija la resolución de dibujo
    } else if (action === 'detail-test') {
      if (this.benchRunning) return;
      this.benchRunning = true;
      this.render();
      setTimeout(() => {
        this.benchResult = benchmarkDetail();
        Preferences.set('detail', this.benchResult.best);
        this.game.handleResize();
        this.benchRunning = false;
        ui.showToast(`⏱ Detalle gráfico recomendado y aplicado: ${DETAIL_NAMES[this.benchResult.best]}`);
        this.render();
      }, 60);
      return;
    } else if (action === 'sound-test') {
      if (this.soundTesting) return;
      this.soundTesting = true;
      const test = game.audio.test(); // dentro del toque: solo así deja sonar el navegador
      this.render();
      test.then((r) => { this.soundNote = SOUND_NOTES[r]; }, () => { this.soundNote = SOUND_NOTES.blocked; })
        .then(() => { this.soundTesting = false; this.render(); });
      return;
    } else if (action === 'sound') {
      if (yes === !!game.audio.muted) game.audio.toggleMute();
    } else if (action === 'volume') {
      game.audio.setVolume(btn.dataset.id, Number(btn.dataset.v));
    } else if (action === 'fullscreen') {
      const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (yes !== full) ui.toggleFullscreen();
      setTimeout(() => this.render(), 350);
      return;
    } else if (action === 'center') {
      game.camera.centerOnGrid();
      ui.showToast('🎯 Vista centrada en la ciudad');
    } else if (action === 'save') {
      // Si falla, el propio guardado avisa
      if (game.storage.save()) ui.showToast('💾 Partida guardada');
    } else if (action === 'cloud') {
      this.close();
      ui.cloudHub.open();
      return;
    } else if (action === 'guide') {
      this.close();
      if (ui.isTitleOpen()) ui.enterGame(() => ui.guide.start());
      else ui.guide.start();
      return;
    } else if (action === 'report') {
      this.close();
      openReport(game, ui);
      return;
    } else if (action === 'export') {
      game.storage.exportToFile();
      ui.showToast('📤 Ciudad exportada');
    } else if (action === 'import') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.addEventListener('change', () => {
        if (!input.files.length) return;
        game.storage.importFromFile(input.files[0], () => {
          this.close();
          const say = () => ui.showToast('✅ Ciudad importada');
          if (ui.isTitleOpen()) say();
          else ui.enterGame(say);
        }, (err) => ui.showToast(`❌ Error: ${err.message}`));
      });
      input.click();
    } else if (action === 'title') {
      game.storage.save();
      this.close();
      ui.showTitleScreen();
      return;
    } else if (action === 'reset') {
      if (window.confirm('¿Borrar la ciudad actual y fundar una nueva?')) {
        this.close();
        game.resetGame();
        const say = () => ui.showToast('🌱 Nueva ciudad fundada');
        if (ui.isTitleOpen()) say();
        else ui.enterGame(say);
      }
      return;
    }
    this.render();
  }
}
