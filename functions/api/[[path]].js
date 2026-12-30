/** Entrada de la API en Cloudflare Pages: toda ruta /api/… la atiende server/api.js. */
import { handle } from '../../server/api.js';

export const onRequest = ({ request, env }) => handle(request, env);
