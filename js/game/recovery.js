/**
 * RESCATE DE UNA CIUDAD HUNDIDA
 * Una ciudad en quiebra siempre tiene salida: tras unos días seguidos sin poder pagar, la región ofrece
 * cubrir la deuda del Estado (y la de la Empresa). A cambio se queda una parte de los ingresos durante un
 * tiempo, y no vuelve a ofrecerlo hasta pasado un plazo. También detecta la ciudad que se ha quedado sin
 * nadie. Todo pasa por el libro contable. Sin código de pantalla.
 */

export const RECOVERY = {
  AFTER_DAYS: 5, // días seguidos en quiebra antes de la oferta
  COOLDOWN: 60, // días entre un rescate y el siguiente
  STATE_LEAVES: 3000, // con lo que queda el Estado, a precios del día 1
  CORP_LEAVES: 1500, // con lo que queda la Empresa si también debía
  SHARE: 0.1, // parte de los ingresos del Estado que se devuelve cada día
  REPAY_DAYS: 45,
  EMPTY_DAYS: 5, // días sin vecinos para darla por abandonada
};

export class RecoverySystem {
  constructor(sim) {
    this.sim = sim;
    this.reset();
  }

  reset() {
    this.brokeDays = 0;
    this.emptyDays = 0;
    this.settled = false; // ya ha tenido vecinos
    this.last = null; // día del último rescate
    this.until = 0; // día hasta el que se devuelve
    this.count = 0;
    this.attention = null; // 'broke' | 'empty': la interfaz debe avisar
  }

  /** ¿Puede pedirse ahora el rescate? */
  get available() {
    return this.brokeDays >= RECOVERY.AFTER_DAYS && this.sim.economy.stateFunds < 0
      && (this.last === null || this.sim.day - this.last >= RECOVERY.COOLDOWN);
  }

  /** Días que faltan para poder pedir otro. */
  get wait() {
    return this.last === null ? 0 : Math.max(0, RECOVERY.COOLDOWN - (this.sim.day - this.last));
  }

  get abandoned() {
    return this.emptyDays >= RECOVERY.EMPTY_DAYS;
  }

  /** Cierra un día. Devuelve los avisos para la interfaz. */
  update(day) {
    const eco = this.sim.economy;
    const events = [];
    if (day <= this.until && this.sim.lastIncome > 0) {
      eco.ledger.transfer('state', 'external', this.sim.lastIncome * RECOVERY.SHARE, 'Devolución del rescate regional', { requireFunds: true });
      if (day === this.until) events.push({ type: 'recovery', text: '🤝 Rescate devuelto: la región ya no se queda parte de tus ingresos.' });
    }

    const couldAsk = this.available;
    this.brokeDays = eco.isStateBankruptcy && eco.stateFunds < 0 ? this.brokeDays + 1 : 0;
    if (this.available && !couldAsk) this.attention = 'broke';

    if (this.sim.population > 0) this.settled = true;
    this.emptyDays = this.settled && this.sim.population === 0 ? this.emptyDays + 1 : 0;
    if (this.emptyDays === RECOVERY.EMPTY_DAYS) this.attention = 'empty';
    return events;
  }

  /** Lo que la región pondría hoy. */
  offer() {
    const price = (this.sim.region && this.sim.region.priceIndex) || 1;
    const { stateFunds, corporateFunds } = this.sim.economy;
    return {
      state: Math.round(RECOVERY.STATE_LEAVES * price - Math.min(0, stateFunds)),
      corp: corporateFunds < 0 ? Math.round(RECOVERY.CORP_LEAVES * price - corporateFunds) : 0,
    };
  }

  accept() {
    if (!this.available) return { ok: false, reason: 'Ahora no hay ningún rescate disponible' };
    const { state, corp } = this.offer();
    const { ledger } = this.sim.economy;
    ledger.transfer('external', 'state', state, 'Rescate regional');
    if (corp) ledger.transfer('external', 'corporate', corp, 'Rescate regional');
    // Los vecinos dan un plazo nuevo para cada exigencia pendiente
    this.sim.demands.restartDeadlines(this.sim.day);
    this.last = this.sim.day;
    this.until = this.sim.day + RECOVERY.REPAY_DAYS;
    this.count++;
    this.brokeDays = 0;
    this.sim.economy.isStateBankruptcy = false;
    this.sim.economy.consecutivePublicDeficitDays = 0;
    return { ok: true, state, corp };
  }

  serialize() {
    const { brokeDays, emptyDays, settled, last, until, count } = this;
    return { brokeDays, emptyDays, settled, last, until, count };
  }

  deserialize(data) {
    this.reset();
    if (data) Object.assign(this, { ...data, attention: null });
    // Al volver a una ciudad hundida se le recuerda su salida
    if (this.available) this.attention = 'broke';
    else if (this.abandoned) this.attention = 'empty';
  }
}
