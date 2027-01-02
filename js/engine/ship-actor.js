/**
 * LA NAVE EN PANTALLA (solo visual, no se guarda)
 * La simulación dice dónde está en cada momento (aliens.shipAt); aquí se le da altura, balanceo y fotograma, y se
 * entrega como un actor más de creatures.js, con su altura de vuelo en `lift`.
 */

import { SHIPS } from './pixel/ship-art.js';

const SKY = 230; // píxeles por encima de su altura de trabajo cuando aún está en lo alto
const BLINK = 5; // fotogramas de luces por segundo

/** Altura de vuelo, en píxeles de mundo, de lo que devuelve `shipAt`. */
export const altitude = (s) => (s.falling ? SHIPS[s.ship].alt * (1 - s.falling ** 2) : SHIPS[s.ship].alt + s.lift * SKY);

export class ShipActor {
  constructor() { this.clock = 0; }

  /** @returns {object|null} actor: { id, ship, kind, soon, x, y, lift, frame, beam, alpha } */
  update(dt, aliens, now) {
    const s = aliens && aliens.shipAt(now);
    if (!s) return null;
    this.clock += dt;
    const { clock } = this;
    const shake = s.falling ? 0.09 * Math.sin(clock * 31) : 0;
    const sway = s.hold >= 0 && !s.falling ? 0.05 * Math.sin(clock * 0.9) : 0;
    return {
      id: 'ufo', ship: true, kind: s.falling ? `${s.ship}F` : s.ship, x: s.x + sway + shake, y: s.y - sway + shake,
      lift: altitude(s) + (s.falling ? 0 : Math.sin(clock * 1.7) * 1.5),
      frame: Math.floor(clock * BLINK) % SHIPS[s.falling ? `${s.ship}F` : s.ship].frames,
      beam: s.night === 2 && s.beam > 0.3, // en la noche de explorar solo lleva un foco
      alpha: Math.max(0, Math.min(1, (1 - s.lift) * 4, s.leaving ? (1 - s.p) * 60 : 1)),
      soon: s.falling ? `${s.ship}R` : aliens.visit.team ? `${s.ship}F` : null, // lo que hará falta después, para tenerlo dibujado
      heading: 0, scale: 1, sub: 0, action: 'idle', sky: 8,
    };
  }
}
