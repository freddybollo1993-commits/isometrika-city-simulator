/**
 * DATOS DE LA PRIMERA GRAN CRISIS ("La sombra del mar")
 * Fechas, avisos, preparativos, respuestas y premios como datos, para ajustar sin tocar la lógica
 * (crisis.js). Las distancias van en casillas del mapa y el dinero, a precios del día 1.
 */

export const CRISIS = {
  id: 'sea_shadow',
  name: 'La sombra del mar',
  // Avisos previos, en orden. `day` es el día de una ciudad recién fundada.
  stages: [
    { id: 'sign', day: 30, icon: '🎣', title: 'Primer indicio', text: 'Los pescadores hablan de algo grande mar adentro.' },
    { id: 'sighting', day: 60, icon: '🔭', title: 'Avistamiento', text: 'Han visto una sombra enorme acercarse a un tramo de la costa.' },
    { id: 'tremors', day: 90, icon: '🌊', title: 'Temblores', text: 'El suelo tiembla: por el oleaje, parece una criatura {size}.' },
    { id: 'alert', day: 110, icon: '🚨', title: 'Alerta final', text: 'Suenan las sirenas. Quedan diez días: ya puedes desplegar un equipo.' },
  ],
  emerge: { day: 120, icon: '🦑', title: 'La criatura sale', text: '¡Una criatura {size} sale del mar!' },
  // Si la región solo la echa al mar, vuelve: cada vez antes, más dura y con menos aviso
  comeback: {
    gaps: [40, 25, 20], // días hasta el regreso, según las veces que haya escapado
    stages: [
      { id: 'trail', before: 15, icon: '🌊', title: 'Vuelve la sombra', text: 'Los barcos la han visto otra vez, y viene más furiosa: parece {size}.' },
      { id: 'alert', before: 8, icon: '🚨', title: 'Alerta final', text: 'Suenan las sirenas. Quedan ocho días: ya puedes desplegar un equipo.' },
    ],
    emerge: { icon: '🦑', title: 'La criatura vuelve', text: '¡La criatura {size} vuelve a salir del mar!' },
  },
  rage: 0.25, // daño de más por cada huida...
  maxRage: 0.75, // ...con este tope
  forms: ['', 'joven', 'adulta', 'alfa'],
  evolve: { days: 10, ruins: 4 }, // sin equipo que la frene tantos días y con tantos derrumbes, sube una forma
  alphaQuarantine: 1.5, // la alfa aguanta más en cuarentena
  samples: 6, // muestras que deja por tamaño
  activeDays: 16, // sin respuesta del alcalde, a los tantos días interviene la región
  sizes: ['', 'pequeña', 'mediana', 'enorme'],

  preparations: {
    wall: { icon: '🧱', name: 'Dique de emergencia', cost: 1500, max: 3, reduction: 0.2, radius: 14, detail: 'Cada tramo reduce un 20 % el daño cerca de la salida.' },
    station: { icon: '📡', name: 'Estación de vigilancia', cost: 1200, max: 1, detail: 'Muestra ya el punto exacto y el tamaño.' },
    training: { icon: '🎯', name: 'Entrenar equipos', cost: 1800, max: 1, discount: 0.25, detail: 'Las respuestas cuestan un 25 % menos, tardan menos y los equipos llegan en la mitad de tiempo.' },
  },

  // `damage`: parte del daño normal que la criatura sigue haciendo mientras actúan
  responses: {
    quarantine: { icon: '🚧', name: 'Cuarentena', cost: 1350, daily: 210, days: 12, trainedDays: 10, damage: 0.35, speed: 0, remains: 1, detail: 'Los edificios de la zona cierran hasta que cae agotada. Deja los restos enteros.' },
    assault: { icon: '🛡️', name: 'Asalto', cost: 5100, daily: 0, days: 3, trainedDays: 2, damage: 1.6, speed: 0, remains: 0.5, detail: 'Rápido, pero el combate daña lo que hay cerca y destroza la mitad de los restos.' },
    cleanup: { icon: '🧹', name: 'Contención y limpieza', cost: 2800, daily: 0, days: 7, trainedDays: 5, damage: 0.6, speed: 0.5, remains: 1, detail: 'La criatura sigue haciendo daño, reducido, mientras trabajan. Deja los restos enteros.' },
  },

  creature: {
    approachSpeed: 6, // casillas al día hasta llegar al primer edificio
    speed: 2, // casillas al día una vez en la ciudad
    reach: [0, 3, 4, 5], // alcance del daño por tamaño
    damage: [0, 9, 13, 17], // daño diario por edificio según tamaño
    focus: 2.4, // el edificio que tiene delante recibe tantas veces el daño normal, hasta que cae
    quarantineMargin: 3, // la cuarentena cierra hasta este margen más allá del alcance
  },

  region: { cost: 18000 },

  // Calificación según los edificios derrumbados y dañados, y su premio
  damagedFrom: 25, // % de daño a partir del cual un edificio cuenta como dañado en el balance

  ratings: {
    safe: { icon: '🏆', name: 'Ciudad a salvo', maxRuins: 1, maxDamaged: 2, rp: 60, grant: 4000 },
    damaged: { icon: '🛠️', name: 'Con daños', maxRuins: 4, maxDamaged: Infinity, rp: 25, grant: 1500 },
    overwhelmed: { icon: '🌊', name: 'Superados', rp: 0, grant: 0 },
  },
};
