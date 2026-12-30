# Plan: la primera gran crisis ("La sombra del mar")

Prototipo de una sola crisis completa, para comprobar si prepararse y decidir bajo presión divierte.
Todas las cifras son de partida y se ajustan al probar. Nada de esto está programado todavía.

## 1. Qué vive el jugador

La criatura sale del mar: el mapa ya tiene costa al sur.

Un día dura 10 s a velocidad 1x.

| Día | Momento | Qué pasa |
|---|---|---|
| 30 | Primer indicio | "Los pescadores hablan de algo grande mar adentro". Se abre el panel de la crisis |
| 60 | Avistamiento | Se ve por dónde podría salir (tramo de costa marcado en el mapa) |
| 90 | Temblores | Se estima el tamaño |
| 110 | Alerta final | Sirena. Últimos diez días para preparar |
| 120 | La criatura sale | Tres respuestas posibles. El tiempo sigue corriendo |
| Al terminar | Balance | Qué se salvó, qué se perdió y cuánto costó cada cosa |

De aviso a crisis hay 90 días: 15 minutos a 1x.

## 2. Preparación (antes del día 120)

Todo lo paga el Estado y queda en el libro contable. No se puede costear todo cómodamente pronto en la partida: hay que elegir.

| Preparativo | Coste | Efecto |
|---|---|---|
| Muro marino (3 tramos) | 1.500 por tramo | Cada tramo reduce un 20 % el daño en la zona de salida |
| Estación de vigilancia | 1.200 | Muestra enseguida el punto exacto y el tamaño, sin esperar a los avisos |
| Entrenar equipos | 1.800 | Las respuestas cuestan un 25 % menos y tardan menos |

Referencia: el Tesoro empieza con 15.000; todo junto son 7.500.

## 3. Respuestas (desde el día 120)

| Respuesta | Coste | Duración | Precio oculto en el juego, visible antes de elegir |
|---|---|---|---|
| Cuarentena | 1.350 + 210 por día | 12 días, hasta que la criatura se retira | Los edificios de dentro cierran y dejan de producir |
| Asalto | 5.100 | 3 días | El combate daña los edificios cercanos |
| Contención y limpieza | 2.800 | 7 días | La criatura sigue haciendo daño, reducido, mientras trabajan |

- Se puede cambiar de respuesta pagando la nueva.
- Si no se hace nada, a los 16 días interviene la región y cobra mucho (18.000).
- No hay fin de partida: los edificios derrumbados se reparan.

## 4. Balance final

- Edificios intactos, dañados y derrumbados.
- Dinero en preparación, en respuesta y en ingresos perdidos.
- Calificación: **Ciudad a salvo**, **Con daños** o **Superados**.
- Premio por hacerlo bien: puntos de investigación y una subvención regional.
- Una frase que explique el resultado ("El muro evitó daños en 6 edificios").

## 5. Reglas para que sea justo

- Mientras dura la crisis no aparecen otras amenazas ni desastres.
- La dificultad cambia costes y daño (con los multiplicadores que ya existen).
- El punto de salida y el tamaño se sortean una vez y se guardan: cargar la partida no los cambia.

## 6. Cómo se construye

Se apoya en lo que ya hay: `threats.js` (daño, cuarentena, cierre de edificios), el libro contable, el calendario y el guardado.

| Archivo | Contenido |
|---|---|
| `js/game/crisis-config.js` (nuevo) | Fechas, avisos, preparativos y respuestas como datos, para ajustar sin tocar la lógica |
| `js/game/crisis.js` (nuevo) | Fases: en calma → indicios → activa → balance. Sin código de pantalla |
| `js/game/crisis-panel.js` (nuevo) | Panel de preparación, respuestas y balance, pensado para móvil horizontal |
| `simulation.js`, `storage.js`, `ui.js`, marcadores de amenazas | Conexiones pequeñas |

Entregas, cada una probada antes de pasar a la siguiente:

1. **Calendario de la crisis y guardado**, con pruebas automáticas.
2. **Avisos y preparativos** en el panel.
3. **Criatura y las tres respuestas.**
4. **Balance final y ajuste de cifras**, simulando las respuestas con y sin preparación.

Cada entrega incluye un atajo de pruebas para saltar al día que haga falta. Nada se publica sin que lo pidas.

## 7. Arte que harías tú (mientras tanto, figuras provisionales)

- Criatura marina: saliendo del agua, en tierra y retirándose.
- Muro marino (un tramo; hoy se usa el dibujo provisional del antiguo dique).
- Estación de vigilancia.
- Tres iconos de respuesta: cuarentena, asalto, limpieza.

## 8. Fuera de este prototipo

Crisis anuales repetidas y variadas, el instituto como apuesta de riesgo, megaproyectos completos, elecciones y multiciudad.

## 9. Cómo sabremos si funciona

Tras jugarla una vez: ¿miraste los avisos?, ¿dudaste al elegir en qué gastar?, ¿las tres respuestas parecían opciones reales?, ¿entendiste por qué te fue bien o mal?, ¿quieres otra?
