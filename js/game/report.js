/**
 * INFORMAR DE UN PROBLEMA
 * El jugador escribe qué ha pasado y el juego añade los datos que hacen falta para repetirlo. Con la nube
 * activada llega al panel; sin ella, se comparte o se copia para enviarlo por donde quiera.
 */

import { APP_BUILD } from '../version.js';
import { recentErrors, getCurrentEngine } from './diagnostics.js';
import { money } from './format.js';

export const REPORT_MAX = 300; // letras que puede escribir el jugador

/** Situación de la partida y del dispositivo, sin datos personales. */
export function reportContext(game) {
  const sim = game.simulation;
  const eco = sim.economy;
  const errors = recentErrors();
  const [w, h, dpr] = [window.innerWidth, window.innerHeight, Math.round((window.devicePixelRatio || 1) * 10) / 10];
  return `v${APP_BUILD} · ${getCurrentEngine()} · ${w}×${h}@${dpr} · día ${sim.day}, ${sim.population} hab, felicidad ${sim.happiness} %, `
    + `Estado ${money(eco.stateFunds)}, Empresa ${money(eco.corporateFunds)}, ${sim.difficulty.name}`
    + (errors.length ? ` · errores: ${errors.slice(-2).join(' | ')}` : '');
}

/** Comparte el texto o lo copia. Devuelve cómo salió: 'shared' | 'copied' | null. */
async function handOver(text) {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'ISOMETRICA: informe', text });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return null; // el jugador cerró el menú de compartir
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch (e) {
    return null;
  }
}

export function openReport(game, ui) {
  const online = game.cloud.enabled;
  ui.dialog.open({
    icon: '🐞',
    title: 'Informar de un problema',
    html: `
      <textarea class="city-dialog-text" maxlength="${REPORT_MAX}" rows="4" aria-label="Qué ha pasado" placeholder="¿Qué estabas haciendo y qué ha pasado?"></textarea>
      <p>Se añaden el día, el dinero, la versión y los últimos errores. ${online ? 'Llega al creador del juego por la nube.' : 'Al no usar la nube, podrás compartirlo o copiarlo.'}</p>`,
    actions: [
      { label: 'Cancelar' },
      {
        label: online ? 'Enviar' : 'Compartir',
        main: true,
        keepOpen: true,
        run: async (root) => {
          const box = root.querySelector('textarea');
          const words = box.value.trim();
          if (!words) {
            box.focus();
            ui.showToast('✍️ Escribe primero qué ha pasado.');
            return;
          }
          const context = reportContext(game);
          if (online) {
            game.activity.report(game.simulation, `${words} [${context}]`);
            ui.dialog.close();
            await (game.cloud.busy || Promise.resolve());
            await game.cloud.sync();
            ui.showToast(game.cloud.error ? '📮 Informe guardado: se enviará cuando vuelva la conexión.' : '📮 ¡Gracias! Informe enviado.');
            return;
          }
          const how = await handOver(`${words}\n\n${context}`);
          if (!how) {
            ui.showToast('No se pudo compartir. Selecciona el texto y cópialo a mano.');
            return;
          }
          ui.dialog.close();
          ui.showToast(how === 'copied' ? '📋 Informe copiado: pégalo donde quieras enviarlo.' : '📮 ¡Gracias!');
        },
      },
    ],
  });
}
