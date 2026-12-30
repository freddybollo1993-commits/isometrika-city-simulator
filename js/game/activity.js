/**
 * REGISTRO DE ACTIVIDAD DE LA PARTIDA
 * Cuenta cómo le va al jugador (días en números rojos, vecinos descontentos, crisis…) y anota los
 * momentos destacados. Los contadores viajan dentro de la partida guardada; lo que hay que enviar a la
 * nube espera en una cola que solo se llena si el jugador ha aceptado guardarla allí. Sin código de pantalla.
 */

import { MISSIONS } from './missions.js';

const QUEUE_KEY = 'isometrika_activity_v1';
const PHOTO_EVERY = 5; // días entre fotos de la ciudad
const LIMIT = { cities: 5, days: 200, events: 200 }; // lo mismo que admite el servidor por envío
const RATING_NAMES = { safe: 'ciudad a salvo', damaged: 'ciudad dañada', overwhelmed: 'ciudad desbordada' };

const newId = () => (globalThis.crypto && crypto.randomUUID
  ? crypto.randomUUID()
  : `c${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

const money = (n) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('es')}`;

const emptyStats = () => ({
  days: 0, seconds: 0, peak: 0, broke: 0, corpRed: 0, unhappy: 0, lack: 0, jobless: 0, overdue: 0, shrunk: 0,
  missions: 0, fines: 0, threats: 0, region: 0, crisis: '',
});

/** Lo que se compara de un día a otro para detectar los momentos destacados. */
const look = (sim) => ({
  broke: sim.economy.isStateBankruptcy,
  overdue: sim.demands.overdueCount,
  missions: sim.missions.completed.length,
  fines: sim.maintenance.stats.finesTotal,
  threat: sim.threats.history[0] ? `${sim.threats.history[0].day}:${sim.threats.history[0].name}` : '',
  crisis: (sim.crisis.result && sim.crisis.result.rating) || '',
});

export class ActivityLog {
  constructor(store = typeof localStorage === 'undefined' ? null : localStorage) {
    this.store = store;
    this.recording = false; // lo activa la nube cuando el jugador acepta
    this.queue = { cities: [], days: [], events: [] };
    try {
      const saved = JSON.parse((store && store.getItem(QUEUE_KEY)) || 'null');
      for (const k of Object.keys(this.queue)) if (saved && Array.isArray(saved[k])) this.queue[k] = saved[k];
    } catch (e) {
      // cola ilegible: se empieza de nuevo
    }
    this.newCity();
  }

  newCity() {
    this.cityId = newId();
    this.startedAt = Date.now();
    this.stats = emptyStats();
    this.seen = null;
  }

  /** Cierra un día de juego. seconds = tiempo real que ha durado (las pausas no cuentan). */
  day(sim, seconds = 0) {
    const s = this.stats;
    const eco = sim.economy;
    s.days++;
    s.seconds += Math.round(seconds);
    s.peak = Math.max(s.peak, sim.population);
    if (eco.stateFunds < 0) s.broke++;
    if (eco.corporateFunds < 0) s.corpRed++;
    if (sim.happiness < 45) s.unhappy++;
    if (sim.powerRatio < 0.95 || sim.waterRatio < 0.95 || sim.foodCapacity < sim.population * 0.9) s.lack++;
    if (sim.unemploymentRate > 20) s.jobless++;
    if (sim.demands.overdueCount) s.overdue++;
    if (sim.population < s.peak * 0.8) s.shrunk++;

    const now = look(sim);
    const old = this.seen || now; // una partida anterior al registro no genera avisos atrasados
    if (now.broke !== old.broke) this._event(sim, now.broke ? 'quiebra' : 'recuperacion', `Estado: ${money(eco.stateFunds)}`);
    if (now.overdue > old.overdue) this._event(sim, 'exigencia', sim.demands.status.filter((d) => d.overdue).map((d) => d.name).join(', '));
    if (now.missions > old.missions) this._event(sim, 'mision', sim.missions.completed.slice(old.missions).map((id) => (MISSIONS.find((m) => m.id === id) || { title: id }).title).join(', '));
    if (now.fines > old.fines) this._event(sim, 'multa', money(now.fines - old.fines));
    if (now.threat && now.threat !== old.threat) {
      const t = sim.threats.history[0];
      s.threats++;
      if (t.how === 'region') s.region++;
      this._event(sim, t.how === 'region' ? 'rescate' : 'criatura', `${t.name}, ${t.days} días`);
    }
    if (now.crisis && now.crisis !== old.crisis) this._event(sim, 'crisis', RATING_NAMES[now.crisis] || now.crisis);
    s.missions = now.missions;
    s.fines = Math.round(now.fines);
    s.crisis = now.crisis;
    this.seen = now;

    if (this.recording && (s.days === 1 || sim.day % PHOTO_EVERY === 0)) {
      this._push('days', {
        cityId: this.cityId, day: sim.day, population: sim.population, happiness: Math.round(sim.happiness),
        stateFunds: Math.round(eco.stateFunds), corpFunds: Math.round(eco.corporateFunds), unemployment: Math.round(sim.unemploymentRate || 0),
      });
    }
  }

  _event(sim, type, detail) {
    if (this.recording) this._push('events', { cityId: this.cityId, at: Date.now(), day: sim.day, type, detail });
  }

  /** Informe escrito por el jugador (Ajustes → Informar de un problema). */
  report(sim, text) {
    this._event(sim, 'informe', String(text).slice(0, 700));
    this.save();
  }

  _push(kind, item) {
    this.queue[kind].push(item);
    if (this.queue[kind].length > LIMIT[kind]) this.queue[kind].shift(); // sin conexión mucho tiempo: se conserva lo último
  }

  /** Resumen de la ciudad actual para la nube. */
  summary(sim) {
    return {
      id: this.cityId, difficulty: sim.difficultyId, startedAt: this.startedAt, day: sim.day, population: sim.population,
      happiness: Math.round(sim.happiness), stateFunds: Math.round(sim.economy.stateFunds), corpFunds: Math.round(sim.economy.corporateFunds),
      stats: { ...this.stats },
    };
  }

  /** Antes de fundar otra ciudad: su último resumen queda en la cola para que no se pierda. */
  closeCity(sim) {
    if (this.recording && this.stats.days) this._push('cities', this.summary(sim));
    this.save();
  }

  /** Lo pendiente de enviar, con el resumen al día de la ciudad actual. */
  pending(sim) {
    const old = this.queue.cities.slice(-(LIMIT.cities - 1));
    return { cities: [...old, this.summary(sim)], days: [...this.queue.days], events: [...this.queue.events] };
  }

  /** Quita de la cola lo que el servidor ya ha guardado (lo anotado mientras tanto se queda). */
  sent(batch) {
    for (const k of Object.keys(this.queue)) this.queue[k] = this.queue[k].filter((x) => !batch[k].includes(x));
    this.save();
  }

  clearQueue() {
    this.queue = { cities: [], days: [], events: [] };
    this.save();
  }

  save() {
    try {
      if (this.store) this.store.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch (e) {
      // sin espacio: la cola sigue en memoria
    }
  }

  serialize() {
    return { cityId: this.cityId, startedAt: this.startedAt, stats: this.stats, seen: this.seen };
  }

  deserialize(data) {
    this.newCity();
    if (!data || typeof data.cityId !== 'string') return; // partida anterior al registro
    this.cityId = data.cityId;
    this.startedAt = data.startedAt || this.startedAt;
    this.stats = { ...emptyStats(), ...data.stats };
    this.seen = data.seen || null;
  }
}
