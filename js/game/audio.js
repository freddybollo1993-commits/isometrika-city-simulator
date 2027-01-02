/**
 * SONIDO DEL JUEGO
 * Une la partida con el sonido (js/audio/): qué se está mirando, qué hora es, qué estación y si hay peligro. El taller
 * (forge/) fabrica las tomas, o las trae grabadas (sounds/); el director elige cuáles y la música toca sus viñetas. El
 * navegador no deja sonar nada hasta el primer toque, y con el juego en segundo plano el motor se duerme.
 */

import { Preferences } from './preferences.js';
import { seasonLook, lookPhase } from './calendar.js';
import { createMixer } from '../audio/mixer.js';
import { Studio } from '../audio/studio.js';
import { Director } from '../audio/director.js';
import { Music } from '../audio/music.js';
import { listen, nowhere, bearing, partOfDay } from '../audio/scene.js';
import { TOUCH } from '../audio/forge/play.js';

const EVERY = 0.2; // segundos entre dos repasos de lo que hay que tocar
const AHEAD = 0.7; // con cuánto adelanto se programa la música: aguanta los tirones del juego
const HUSHED = 0.3; // con una pantalla encima, la ciudad se oye de fondo

/** Volumen de cada toque y aviso. */
const TOUCH_VOL = { click: 0.3, open: 0.3, close: 0.3, error: 0.5, build: 0.7, demolish: 0.75, collapse: 0.9, upgrade: 0.5, coin: 0.38, chime: 0.45, mission: 0.6, siren: 0.5, roar: 0.85, salvo: 0.5, earthquake: 0.95, flood: 0.8, heat: 0.4, ufo: 0.34, beam: 0.5, missile: 0.6, blast: 0.85, splash: 0.75 };
/** Los que apartan la música y el ambiente, y cuántos segundos. */
const ALERTS = { siren: 3, earthquake: 3, collapse: 2, flood: 3, heat: 2, roar: 2, blast: 2, splash: 2 };
/** Segundos que deben pasar para repetir cada uno: diez avisos a la vez suenan como uno. */
const COOLDOWN = { click: 0.04, error: 0.25, coin: 0.12, siren: 4, roar: 5, salvo: 2.6, earthquake: 4, collapse: 1.5, ufo: 3, beam: 2, missile: 1, blast: 1 };

const volume = (key) => { const v = Preferences.get(key); return Number.isFinite(v) ? v : 1; };

/** Si el motor se cierra a medio despertar, la promesa falla: no pasa nada, ya hay otro. */
const quiet = () => null;

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = Preferences.get('sound') === false;
    this.last = {};
    this._next = 0;
    this.rebuilt = 0;
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const wake = () => { this.touched = performance.now(); this._revive(); this.ensureContext(); };
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      this._beat = null;
      if (document.visibilityState === 'hidden') this.ctx.suspend().catch(quiet);
      else if (!this.muted) this.ctx.resume().catch(quiet);
    });
  }

  /**
   * Hay móviles que dejan el motor colgado al cambiar de altavoz o de auriculares: dice que suena, pero su reloj no
   * avanza. Si entre dos toques el reloj no se ha movido, se tira y se hace otro.
   */
  _revive() {
    if (!this.ctx || this.muted) return;
    const [wall, time] = [performance.now(), this.ctx.currentTime];
    if (!this._beat) { this._beat = { wall, time }; return; }
    if (wall - this._beat.wall < 1500) return;
    const stuck = time - this._beat.time < 0.05;
    this._beat = { wall, time };
    if (!stuck || this.rebuilt >= 5) return;
    this.rebuilt++;
    this._beat = null;
    this.studio.close();
    this.touches.close();
    this.ctx.close().catch(quiet);
    Object.assign(this, { ctx: null, mixer: null, last: {}, _next: 0, hushed: undefined });
  }

  /**
   * Prueba para Ajustes: toca unas campanas y mide si salen. Devuelve 'muted', 'none' (este navegador no puede),
   * 'blocked' (no lo deja sonar) o 'ok' (suena: si no se oye, es el volumen del teléfono o por dónde sale).
   */
  async test() {
    if (this.muted) return 'muted';
    this.ensureContext();
    if (!this.ctx) return 'none';
    const meter = this.ctx.createAnalyser();
    meter.fftSize = 2048;
    this.mixer.out.connect(meter);
    const x = new Float32Array(meter.fftSize);
    let peak = 0;
    let rung = false;
    for (let i = 0; i < 30; i++) {
      const buffer = !rung && this.ctx.state === 'running' && this.touches.ready('mission');
      if (buffer) { this.mixer.play('alert', buffer, this.ctx.currentTime + 0.02, { vol: 0.9, room: 0.2 }); rung = true; }
      await new Promise((r) => setTimeout(r, 60));
      meter.getFloatTimeDomainData(x);
      for (const v of x) peak = Math.max(peak, Math.abs(v));
    }
    this.mixer.out.disconnect(meter);
    return rung && peak > 0.02 ? 'ok' : 'blocked';
  }

  /** Enciende el motor (solo funciona dentro de un toque) o lo despierta si el sistema lo durmió. */
  ensureContext() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioContext = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioContext || this.failed) return;
      try {
        this.ctx = new AudioContext({ latencyHint: 'balanced' });
        this.mixer = createMixer(this.ctx);
        this.studio = new Studio(this.ctx);
        this.director = new Director(this.studio, this.mixer);
        this.music = new Music(this.studio, this.mixer);
        this.touches = new Studio(this.ctx); // los botones, aparte: siempre a mano
        for (const name of Object.keys(TOUCH)) this.touches.ready(name);
        this.applyVolumes();
      } catch (e) {
        this.failed = true;
        this.ctx = null;
        console.warn('Sin sonido en este navegador:', e);
        return;
      }
    }
    if (this.ctx.state !== 'running' && document.visibilityState !== 'hidden') this.ctx.resume().catch(quiet);
  }

  toggleMute() {
    this.muted = !this.muted;
    this._beat = null;
    Preferences.set('sound', !this.muted);
    if (!this.muted) this.ensureContext();
    else if (this.ctx) this.ctx.suspend().catch(quiet);
    return this.muted;
  }

  /** Volumen de 'music' o 'ambient': 0, 0.5 o 1. */
  setVolume(id, v) {
    Preferences.set(`${id}Volume`, v);
    this.applyVolumes();
  }

  volumeOf(id) { return volume(`${id}Volume`); }

  applyVolumes() {
    if (!this.mixer) return;
    this.mixer.level('music', this.volumeOf('music') * (this.hushed ? 0.7 : 1));
    this.mixer.level('ambient', this.volumeOf('ambient') * (this.hushed ? HUSHED : 1));
  }

  /** Toca un botón o un aviso por su nombre (audio/forge/play.js). */
  play(name) {
    if (this.muted || !this.ctx) return;
    // dormido y sin un toque reciente que lo despierte: se pierde, en vez de guardarse para sonar todo junto
    if (this.ctx.state !== 'running' && performance.now() - this.touched > 1000) return;
    const t = this.ctx.currentTime + 0.005;
    if (t - (this.last[name] ?? -9) < (COOLDOWN[name] ?? 0.06)) return;
    const buffer = this.touches.ready(name);
    if (!buffer) return;
    this.last[name] = t;
    const alert = ALERTS[name];
    if (alert) this.mixer.duck(t, alert);
    this.mixer.play(alert ? 'alert' : 'fx', buffer, t, { vol: TOUCH_VOL[name], rate: 0.95 + Math.random() * 0.1, room: alert ? 0.4 : 0.08 });
    if (Math.random() < 0.3) this.touches.get(name, () => {}); // de vez en cuando se estrena toma
  }

  /** El sonido de un aviso en pantalla, según el icono con el que empieza. */
  playToast(text) {
    if (/^(⚠️|⛔|🔒|❌|💸)/.test(text)) this.play('error');
    else if (/^(✅|💵|🎁)/.test(text)) this.play('coin');
    else if (/^🎯 Misión/.test(text)) this.play('mission');
  }

  /** Una vez por fotograma: cada cuarto de segundo mira la ciudad y programa lo que toca. */
  update(game, hour) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now < this._next) return;
    this._next = now + EVERY;

    const { simulation: sim, ui } = game;
    const title = ui.isTitleOpen();
    const hushed = !title && ui.isFullscreenOpen();
    if (hushed !== this.hushed) {
      this.hushed = hushed;
      this.applyVolumes();
    }
    if (this.studio.queue.length) this.studio.tick();
    else this.touches.tick();
    const season = title ? 'spring' : sim.season.id;
    const danger = !title && this.dangerOf(sim);
    const part = title ? 'morning' : partOfDay(hour);
    if (this.volumeOf('ambient') > 0) {
      const scene = title ? nowhere({ sea: 0.7, seaX: 0.3, green: 0.4, woods: 0.3 }) : listen({
        grid: game.grid, camera: game.camera, width: window.innerWidth, height: window.innerHeight,
        agents: game.traffic.agents, people: this._people(game), hour, look: seasonLook(lookPhase(sim.day, hour)), season, sky: sim.weather.now, twister: sim.disasters.tornado(),
      });
      this.director.step(now, scene, { day: title ? 1 : sim.day, hour });
    } else if (this.director.mood) { this.director.stop(); this.director.mood = this.director.day = null; }
    if (this.volumeOf('music') > 0) this.music.step(now, AHEAD, { mood: title ? 'title' : danger ? 'tense' : 'game', season, part });
    else if (this.music.mood) this.music.reset();
  }

  /** Los vecinos que se están dibujando y lo que hace cada uno (solo de cerca). */
  _people(game) {
    const life = game.renderer && game.renderer.cityLife;
    if (!life || !life.shown) return [];
    return life.slots.slice(0, life.shown).filter((q) => q.life).map((q) => ({ act: q.act, x: q.s.x, y: q.s.y, kind: q.life.kind }));
  }

  /** ¿Hay algo que ponga la música en tensión? Una criatura pequeña no basta; una nave encima, sí. */
  dangerOf(sim) {
    return !!((sim.crisis && sim.crisis.isActive) || (sim.disasters && sim.disasters.activeDisaster) || (sim.aliens && sim.aliens.shipAt())
      || (sim.threats && sim.threats.active.some((t) => t.health > 0 && t.size >= 2)));
  }

  playClick() { this.play('click'); }
  playOpen() { this.play('open'); }
  playClose() { this.play('close'); }
  playBuild() { this.play('build'); }
  playDemolish() { this.play('demolish'); }
  playUpgrade() { this.play('upgrade'); }
  playChime() { this.play('chime'); }
  playSiren() { this.play('siren'); }
  playRoar() { this.play('roar'); }
  playSalvo() { this.play('salvo'); }
  playEarthquake() { this.play('earthquake'); }
  playFlood() { this.play('flood'); }
  playHeat() { this.play('heat'); }

  /** El trueno de un rayo en la casilla (x, y): cuanto más lejos cae, más tarda y más sordo llega. */
  playThunder(x, y) {
    const game = typeof window !== 'undefined' && window.gameInstance;
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !game || this.volumeOf('ambient') <= 0) return;
    const { x: side, off } = bearing({ camera: game.camera, width: window.innerWidth, height: window.innerHeight }, x, y);
    const far = Math.min(0.85, off * 0.6 * (1.3 - 0.5 * Math.min(1, game.camera.zoom / 2)));
    const t = this.ctx.currentTime + 0.05 + far * 2.2;
    const close = far < 0.4;
    this.studio.get(close ? 'thunderclap' : 'thunder', (buffer) => {
      if (!buffer) return;
      const now = this.ctx.currentTime;
      if (now > t + 2) return;
      if (close) this.mixer.duck(Math.max(t, now), 1.2);
      this.mixer.play(close ? 'alert' : 'ambient', buffer, Math.max(t, now + 0.02), { x: side * 0.7, far, vol: close ? 0.75 : 0.8, rate: 0.92 + Math.random() * 0.16, room: 0.5 });
    });
  }
}
