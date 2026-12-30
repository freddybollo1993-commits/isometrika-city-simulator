# Plan: el gran puerto

Primer megaproyecto: una obra larga en la costa que cambia la economía de la ciudad. Nada de esto está programado todavía. Las cifras marcadas con 📏 se probaron en simulación; el resto es una propuesta de partida.

## 1. Qué problema resuelve

Simulé cuatro ciudades durante 360 días, con un jugador automático que mantiene los edificios y atiende a los vecinos:

- **Entre los días 120 y 200 sobra dinero**: de 25.000 a 50.000 entre el Estado y la Empresa, casi siempre en la Empresa. 📏
- **Desde el día 210, si la ciudad sigue creciendo, importa más de lo que exporta** (de 500 a 1.000 al día) y la Empresa se queda cerca de cero. 📏
- **Si la ciudad deja de crecer pasa lo contrario**: la Empresa acumula más de 100.000 sin nada en que usarlos. 📏

El puerto da un destino a ese dinero y abarata el comercio cuando empieza a doler.

## 2. Qué vive el jugador

Un día dura 10 s a velocidad 1x.

| Momento | Qué pasa |
|---|---|
| 120 habitantes | "La región busca dónde construir un puerto". Se abre el panel del proyecto |
| Elegir lugar | Se marca un tramo de costa de 12 casillas de largo: 4 de tierra y 6 de mar. Tiene que llegar una carretera. Cabe en el terreno inicial |
| Obra | Cuatro fases. En cada una se paga, se espera y se ve crecer |
| Inauguración | Entra el primer barco y sale el balance |
| Después | Barcos cada pocos días y un contrato nuevo cada 30 días |

**El dilema del calendario:** la criatura sale el día 120, más o menos cuando se abre el proyecto. Empezar antes de resolver la crisis adelanta el puerto, pero deja la obra expuesta.

## 3. Las cuatro fases

Precios del día 1; suben con la inflación, como todas las obras.

| Fase | Coste 📏 | Días 📏 | Qué se ve |
|---|---|---|---|
| 1. Estudio | 2.000 | 6 | Boyas, estacas y una barca de sondeo |
| 2. Muelle | 10.000 | 16 | Draga, pilotes y el muelle avanzando sobre el agua |
| 3. Grúas y almacenes | 12.000 | 14 | Grúas que se levantan, naves y contenedores |
| 4. Puesta en marcha | 4.000 | 6 | Faro, luces, oficinas y banderines |
| **Total** | **28.000** | **42** (7 min a 1x) | |

Entre fases se puede parar sin castigo: lo construido se conserva. Con cantera y taller de componentes propios, las fases 2 y 3 cuestan un 10 % menos.

## 4. Primera decisión: quién paga

Se elige al empezar y **se puede cambiar entre fases**, para que la obra nunca quede bloqueada.

| Opción | Cómo se paga | Quién cobra las tasas del puerto | Riesgo |
|---|---|---|---|
| **Empresa** | Todo el holding | 90 % Empresa, 10 % Estado | El Estado apenas gana y deja vacía a la Empresa justo antes de crecer |
| **Mixta** | Mitad y mitad | Mitad y mitad | Si uno de los dos se queda corto, la obra espera |
| **Pública** | El Estado paga el 40 % de cada fase y el resto en 90 cuotas diarias, con un 12 % de interés | 100 % Estado | Unos 210 al día en cuotas aunque vengan malos tiempos |

Lo que terminó cada opción en las simulaciones, 4 ciudades sin crisis y 4 con ella: 📏

| Opción | Puertos terminados |
|---|---|
| Empresa | 8 de 8 |
| Mixta | 7 de 8 |
| Pública con préstamo | 7 de 8 |
| Pública pagando al contado | 2 de 8 (descartada) |

## 5. Segunda decisión: quién construye

| Constructora | Coste | Tiempo | Efecto |
|---|---|---|---|
| **Local** | 28.000 | 42 días | El 35 % se queda en la ciudad como sueldos. Necesita 12 trabajadores: si faltan, va más lenta |
| **De fuera** | 35.000 | 27 días | Todo el dinero sale de la ciudad. No depende del paro |

## 6. Qué puede salir mal

| Riesgo | Efecto | Cómo se evita |
|---|---|---|
| Criatura marina | Daña la obra si está a su alcance | Esperar, elegir otro tramo o levantar diques (ya existen: cada uno detiene un 20 %) |
| Marejada | Daña la obra y retrasa la fase | Rompeolas opcional de 2.500: la mitad de daño |
| Falta de dinero | La obra se para | Cambiar quién paga o esperar |
| Recesión regional | Menos barcos y menos tasas | Tener ahorros antes de endeudarse |

Una obra con más del 60 % de daño se detiene hasta repararla. Nunca se pierde entera.

## 7. Qué se gana

| Efecto al abrir | Hoy | Con puerto 📏 |
|---|---|---|
| Recargo por importar | 10 % | 3 % |
| Descuento al exportar materias y componentes | 15 % | 5 % |
| Ventas a la región antes de que bajen los precios | 1.200 al día | 1.600 al día |
| Tasas de los barcos | — | 3 % de lo que se comercia: de 200 a 300 al día |
| Conservación | — | 110 al día |
| Empleo | — | 14 puestos |

En total, entre 450 y 800 al día: **se paga solo en unos 40 a 60 días**. Es una estimación. En las simulaciones el resultado final varía mucho de una ciudad a otra, porque también cambia lo que se construye después.

Además: 60 puntos de investigación, el puerto y sus barcos en la Colección, y la puerta abierta al comercio entre ciudades.

## 8. Contratos: para que siga dando juego

Un bono fijo se olvida. Por eso cada 30 días llega una oferta y se elige **una** de tres:

| Contrato | Qué pide | Qué da |
|---|---|---|
| 📦 Pedido industrial | Exportar 600 al día durante 20 días | 3.000 si se cumple; multa de 1.500 si no |
| 🪨 Materiales a granel | Pagar 1.200 | Obras un 15 % más baratas durante 20 días |
| 🛳️ Escala de crucero | Felicidad de 70 o más | Un 25 % más de visitantes durante 15 días |

Estas cifras no están simuladas: se ajustan en la entrega 4.

## 9. Reglas para que sea justo

- Antes de cada pago se ve el coste, los días y quién paga.
- La dificultad cambia los costes con los multiplicadores que ya existen.
- Todo pasa por el libro contable y queda guardado, también a media obra.
- El puerto no es obligatorio: ninguna misión lo exige.

## 10. Cómo se construye

| Archivo | Contenido |
|---|---|
| `js/game/port-config.js` (nuevo) | Fases, costes, opciones y contratos como datos |
| `js/game/port.js` (nuevo) | Lógica: lugar, fases, pagos, daños, efectos y contratos. Sin código de pantalla |
| `js/game/port-panel.js` (nuevo) | Panel para móvil horizontal, como el de la crisis |
| `js/engine/pixel/port-art.js` (nuevo) | Muelle, grúas, almacenes y faro en sus cuatro fases |
| `js/engine/ships.js` (nuevo) | Barcos que entran, atracan y salen |
| `grid.js`, `economy.js`, `crisis.js`, `disasters.js`, `storage.js` | Conexiones pequeñas. Hoy no se puede construir sobre el mar: el puerto será la excepción |

Entregas, cada una probada antes de la siguiente:

1. **Elegir lugar, fases y pagos**, con guardado y dibujo provisional.
2. **Dibujo definitivo** del puerto y los barcos, con zoom, noche e invierno.
3. **Riesgos y efectos** en la economía, repitiendo las simulaciones.
4. **Contratos, balance final y Colección.**

El puerto y los barcos los dibujo yo en código, como las criaturas. No hace falta que prepares arte.

## 11. Fuera de esta versión

Segundo muelle, puerto pesquero, comercio real entre ciudades, y otros megaproyectos (metro, aeropuerto, estadio).

## 12. Cómo sabremos si funciona

Tras jugarlo una vez: ¿dudaste al elegir quién paga?, ¿miraste crecer la obra?, ¿se notó en el dinero al abrir?, ¿esperaste el siguiente contrato?

**Límites de las simulaciones:** el jugador automático no es una persona, y no probé la constructora de fuera, el rompeolas, el daño a la obra ni los contratos.
