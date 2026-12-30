/**
 * QUÉ TAL LE VA A CADA JUGADOR
 * Convierte los contadores de una ciudad (ver activity.js) en un índice de apuro de 0 a 100 y en una
 * conclusión: si el nivel que eligió le resulta fácil, equilibrado o demasiado difícil. Lo usa el panel.
 */

const MIN_DAYS = 20; // antes no hay datos para opinar
const AWAY_DAYS = 7;

export const FEELS = {
  unknown: { id: 'unknown', icon: '⏳', name: 'Aún sin datos' },
  easy: { id: 'easy', icon: '😎', name: 'Va sobrado' },
  balanced: { id: 'balanced', icon: '🙂', name: 'Equilibrado' },
  tough: { id: 'tough', icon: '😓', name: 'Le cuesta' },
  stuck: { id: 'stuck', icon: '🆘', name: 'Se atasca' },
};

// Puntos que suma cada problema si ocurre todos los días de la partida
const WEIGHTS = [
  ['broke', 30, 'el Estado en números rojos'],
  ['unhappy', 20, 'los vecinos descontentos'],
  ['shrunk', 15, 'pérdida de población'],
  ['corpRed', 10, 'la empresa en números rojos'],
  ['overdue', 10, 'exigencias sin atender'],
  ['jobless', 5, 'mucho paro'],
  ['lack', 5, 'falta de luz, agua o comida'],
];
const CRISIS_POINTS = { overwhelmed: 8, damaged: 3 };

/** Índice de apuro de una ciudad y sus causas, de mayor a menor peso. */
export function cityStruggle(city) {
  const s = city.stats || {};
  const days = s.days || 0;
  if (days < MIN_DAYS) return { score: null, feel: FEELS.unknown, reasons: [] };
  const parts = WEIGHTS.map(([key, weight, text]) => {
    const share = Math.min(1, (s[key] || 0) / days);
    return { points: share * weight, text: `${text} (${Math.round(share * 100)} % de los días)` };
  });
  parts.push({ points: CRISIS_POINTS[s.crisis] || 0, text: s.crisis === 'damaged' ? 'la crisis dañó la ciudad' : 'la crisis lo desbordó' });
  parts.push({ points: Math.min(8, (s.region || 0) * 4), text: `la región tuvo que rescatarlo (${s.region})` });
  if (days >= 30 && (s.peak || 0) < 20) parts.push({ points: 20, text: `la ciudad no despega (máximo ${s.peak} habitantes)` });
  if (s.peak >= 10 && city.population < s.peak * 0.5) parts.push({ points: 15, text: 'ha perdido a más de la mitad de sus vecinos' });

  // Un buen promedio no debe tapar que la ciudad se está hundiendo ahora
  if (city.stateFunds < -2500) parts.push({ points: 15, text: 'el Estado está en quiebra ahora mismo' });

  const score = Math.min(100, Math.round(parts.reduce((sum, p) => sum + p.points, 0)));
  const grown = (s.peak || 0) >= 30; // sin hacer crecer la ciudad no se puede ir sobrado
  const feel = score < 15 && grown ? FEELS.easy : score < 35 ? FEELS.balanced : score < 60 ? FEELS.tough : FEELS.stuck;
  const reasons = parts.filter((p) => p.points >= 2).sort((a, b) => b.points - a.points).slice(0, 3).map((p) => p.text);
  return { score, feel, reasons };
}

const LEVELS = ['easy', 'normal', 'hard'];

/** Nivel que mejor le encaja: uno más si va sobrado, uno menos si se atasca. */
export function suggestedLevel(difficulty, feel) {
  const i = Math.max(0, LEVELS.indexOf(difficulty));
  if (feel.id === 'easy') return LEVELS[Math.min(2, i + 1)];
  if (feel.id === 'stuck') return LEVELS[Math.max(0, i - 1)];
  return LEVELS[i];
}

/** Conclusión de un jugador a partir de su ciudad más reciente con datos suficientes. */
export function playerProfile(player, now = Date.now()) {
  const cities = player.cities || [];
  const city = cities.find((c) => (c.stats.days || 0) >= MIN_DAYS) || cities[0] || null;
  if (!city) return { city: null, score: null, feel: FEELS.unknown, reasons: [], suggested: null, seconds: 0, away: false };
  const result = cityStruggle(city);
  return {
    city,
    ...result,
    suggested: result.score === null ? null : suggestedLevel(city.difficulty, result.feel),
    seconds: cities.reduce((sum, c) => sum + (c.stats.seconds || 0), 0),
    away: now - player.lastSeen > AWAY_DAYS * 86400000,
  };
}
