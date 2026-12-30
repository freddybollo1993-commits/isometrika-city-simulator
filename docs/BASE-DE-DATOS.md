# Partidas en la nube y registro de actividad

- **Base de datos:** Cloudflare D1 `isometrica-partidas`, vinculada al proyecto de Pages como `DB`. Tablas en `server/schema.sql`.
- **API:** `server/api.js`, publicada por `functions/api/[[path]].js`. `_routes.json` hace que solo `/api/*` gaste cuota.
- **Juego:** `js/game/activity.js` (contadores y momentos), `js/game/cloud.js` (sincronización), `js/game/cloud-hub.js` (pantalla).
- **Panel:** `/panel.html`, con el índice de `js/game/player-profile.js`. Solo entra quien tiene `admin = 1`.
- **En local:** `npm run dev` abre el juego con una base de datos en `.dev.sqlite`, que no es la de la web.

## Dar acceso al panel

1. En el juego, activa «Partida en la nube» y mira tu número de jugador.
2. En Cloudflare → D1 → `isometrica-partidas` → Consola: `UPDATE players SET admin = 1 WHERE id = NÚMERO;`

## Cambiar las tablas

`schema.sql` solo crea lo que falta. Una columna nueva se añade a mano en la consola (`ALTER TABLE …`) **antes** de publicar el código que la usa.
