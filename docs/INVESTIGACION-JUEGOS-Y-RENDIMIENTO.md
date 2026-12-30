# Juegos de ciudad y gestión: qué aprender de ellos, y cómo ganar densidad en móvil

> Investigación del 27 de diciembre de 2026. Objetivo: no repetir errores que otros ya cometieron y corrigieron, no copiar ningún juego.
> **Cómo leerlo:** lo marcado con [n] sale de las fuentes del final (muchas son reseñas y foros, no datos oficiales). Lo marcado con (criterio) es mi conocimiento general o mi opinión, sin verificar en esta búsqueda.

## 1. Lo más importante, en corto

1. **Antes que gráficos, hay dos riesgos técnicos:** el cálculo de cada día congela la pantalla en una ciudad densa, y el guardado ocupa 2 MB de un espacio limitado y, si falla, no avisa.
2. **Para más densidad:** juntar imágenes en atlas, dibujar solo lo visible y simular hogares o grupos en vez de recalcular todo habitante por habitante.
3. **El error de diseño que más se repite:** el final de partida vacío (nada que resolver y dinero de sobra).
4. **El segundo:** fallos en cadena que el jugador no vio venir ni puede frenar.
5. **Las catástrofes y criaturas gustan** si avisan, tienen respuesta posible y se pueden regular.

## 2. Juego por juego

| Juego | Cómo se estructura | Qué falló o critican | Qué hicieron bien o corrigieron | Lección para ISOMETRICA |
|---|---|---|---|---|
| **SimCity (2013)** | Cada habitante, agua y energía son agentes [1] | Agentes con conducta absurda, mapas diminutos, conexión obligatoria [1][2] | Quitaron la conexión obligatoria en una actualización [2] | No simular individuos si no se nota; no limitar el juego por una decisión técnica |
| **Cities: Skylines II** | Gran ciudad, economía con muchos agentes | Salió con bajo rendimiento; economía con subsidios que quitaban consecuencias [3][4] | Parche de niveles de detalle; "Economía 2.0" quitó subsidios y rehízo alquileres [3][4] | Medir el rendimiento antes de publicar; no rescatar al jugador sin que lo sepa |
| **Anno 1800** | Clases de población que desbloquean edificios y cadenas; cada clase es mano de obra [5] | Mucha complejidad para quien empieza (criterio) | Periódico con sucesos que dan ventajas o castigos [6] | La población como llave de progreso; los sucesos contados como noticias |
| **Frostpunk** | Leyes con coste moral; descontento y esperanza [7] | Rejugar escenarios fijos cansa (criterio) | Cada ley es un intercambio claro y algunas se revisan después [7] | Decisiones con precio visible, no botones "buenos" |
| **Against the Storm** | Partidas cortas (3 a 5 h) con progreso permanente; dificultad en escalones que suman castigos [8][9] | El final se repite y los escalones altos cansan [9] | Reinicia antes de que la ciudad se vuelva rutina [8] | Escenarios cortos y modificadores opcionales |
| **RimWorld** (colonia) | "Narradores" que marcan el ritmo de las amenazas, separados de la dificultad [10] | Riesgo de ahogarse en complejidad, según su autor [10] | Narradores tranquilo, clásico y aleatorio, con descansos entre ataques [10] | Elegir el *ritmo* de catástrofes aparte del nivel |
| **Banished** | Supervivencia: comida, leña, herramientas | Una escasez corta desata una espiral de muerte [11] | Todo tiene consecuencia; muy claro | Avisar con días de margen y dejar una salida de emergencia |
| **Timberborn** | Estaciones de sequía y, desde la actualización 5, agua contaminada [12] | El agua contaminada complicó el nivel fácil [12] | Reajustaron la dificultad y dejan activar o quitar cada peligro [12] | Interruptores por tipo de peligro en un modo personalizado |
| **Manor Lords** (acceso anticipado) | Aldea medieval con familias y combate | Poco que hacer al final, sin objetivo [13] | Muy buen aspecto y arranque (criterio) | Objetivos de largo plazo antes que más decoración |
| **Caesar III / Pharaoh** | Servicios entregados por "caminantes" | Obligaban a diseñar calles raras [14] | Los juegos con radio de servicio son más legibles, pero necesitan capas de información [14] | Mantener el radio, y mostrarlo al construir |
| **SimCity BuildIt** (móvil) | Gratis con temporizadores y moneda de pago | Sensación de pagar para avanzar [15] | Controles táctiles pensados para sesiones cortas [16] | Nada de esperas que se saltan pagando |
| **TheoTown** (móvil, pixel art) | Zonas, servicios y presupuesto al estilo clásico [15] | Esperas de obra y anuncios, según algunas reseñas [15] | Simulación completa y gratis | Es la referencia más cercana: hay público para pixel art con gestión real |
| **Pocket City 2** (móvil) | Pago único, sin temporizadores, misiones dentro de la ciudad [17] | Mapas pequeños y final flojo [17] | Se puede recorrer la ciudad | Buenas misiones; el final sigue siendo el reto |
| **Mini Metro / Dorfromantik / Islanders** | Muy pocas reglas [18] | Poca profundidad para algunos | Se entienden sin manual; retos diarios y modos extremos [18] | Un reto diario da motivo para volver |

## 3. Por tema

### Módulos y progresión
- Los que mejor enseñan **desbloquean de a poco** (población, investigación). ISOMETRICA ya tiene investigación y requisitos de población; falta presentar cada sistema **cuando se usa por primera vez**, como el tutorial por tareas de Cities: Skylines [19].
- El catálogo de sistemas propio ya es grande (libro contable, estaciones, inflación, suministros, inspector, exigencias, misiones, amenazas). El riesgo ahora no es que falten, sino que no se entiendan (criterio). No encontré ningún tutorial en el código.

### Dificultad
- Hoy: Fácil, Normal, Difícil, fijos al fundar.
- Añadir **Personalizado**: capital, mantenimiento, ritmo de catástrofes, criaturas sí/no, inspector [10][12].
- Separar **cuánto pegan** las crisis de **cada cuánto llegan** [10].
- En difícil, sumar reglas nuevas y no solo números más duros (criterio).

### Economía y gestión
- El dinero se acumula sobre todo **cuando la ciudad deja de crecer**; subir precios de obra casi no afecta a una ciudad ya construida. Esto viene de un análisis de un proyecto aficionado, no de un juego comercial [20].
- Sumideros útiles (criterio): mantenimiento que crece con la antigüedad, mejoras y megaproyectos (Fase 2 de la hoja de ruta), eventos de ciudad, interés de la deuda ligado al nivel de deuda.
- Cada ingreso y gasto debe poder **explicarse**: el libro contable es una ventaja que pocos juegos muestran. Aprovecharlo con un "¿por qué bajó mi saldo?" de un toque (criterio).

### Mecánicas y eventos especiales
- Sucesos como noticias con decisión y riesgo [6].
- Alternar tensión y calma, sin dos golpes seguidos [10].
- Catástrofes: aviso previo, opción de apagarlas y, para quien quiera, lanzarlas a voluntad [21].

### Modo rescate (criaturas)
- Ciclo recomendado (criterio): **señales → alerta → elegir respuesta → seguimiento → recuperación**.
- Cada respuesta (limpieza, cuarentena, asalto) con coste, demora y riesgo distintos.
- Tope de daño por incidente y periodo de gracia después, para evitar la espiral [11].
- El centro de investigación debe mostrar su nivel de riesgo y permitir invertir en seguridad: así el jugador siente que fue su decisión (criterio).

### Primeras partidas y móvil
- Enseñar por pasos, al usar cada cosa, con lista de objetivos discreta [19].
- Un tutorial que dicta cómo será la ciudad molesta; que se pueda saltar [17].
- Colocar con vista previa y confirmar (criterio; la búsqueda no cubrió este punto).

### Apartado gráfico (criterio, salvo lo indicado)
- TheoTown muestra que el pixel art isométrico funciona en móvil [15].
- Lo que da sensación de ciudad densa: **siluetas distintas por nivel**, manzanas continuas (medianeras), variedad de color por barrio, luces nocturnas y poco movimiento bien puesto.
- Las capas de información (contaminación, cobertura, energía) importan tanto como el arte [14].
- Con la cámara lejos, simplificar: sin peatones, sin humo, edificios de baja resolución.

## 4. Rendimiento: lo que medí

Ciudad de prueba artificial en el mapa máximo (88×88): **2.951 edificios** (830 piezas de calle, muchas casas de 1×1) y **3.770 habitantes**. PC de 8 núcleos, ventana 1024×768, detalle Estándar. **No es un teléfono**: en móvil será más lento y falta medir cuánto.

| Medida | Resultado |
|---|---|
| Dibujar un fotograma (mediana / 95 %) | ~12 ms / ~20 ms |
| Órdenes de dibujo por fotograma | ~304, **iguales con cualquier zoom** |
| Sincronizar mapa (cada 4 fotogramas) | ~6 ms |
| **Cálculo de un día** | **~93 ms** (hasta 135 ms) |
| Guardar partida | ~37 ms, **2,06 MB** |
| Memoria de vídeo (edificios + terreno) | ~21 MB + ~15 MB |

**Actualización del 28 de diciembre:** ya se corrigieron el aviso de guardado fallido, el guardado compacto y el cálculo del día (puntos 1 y 2 de la sección 5; no hizo falta IndexedDB por ahora). En una ciudad densa de prueba sin navegador, el día bajó de 44 a 17 ms de mediana con resultados idénticos, y el guardado de ~1.850 a ~1.040 KB. Las cifras de la tabla son las de antes.

**Qué significa:**
- **El día es el cuello de botella.** 93 ms son unos 6 fotogramas perdidos cada día en PC. Lo más caro: empleo, procesado diario de vecinos, buscar el local de comida más cercano y el transporte, que recorren listas enteras.
- **Las órdenes de dibujo son altas** porque hay ~330 imágenes sueltas y la GPU junta como mucho 16 por orden. En el modo "WebGL 2 seguro" junta 4, así que será bastante peor.
- **No se descarta lo que está fuera de pantalla:** acercar la cámara no abarata nada.
- **El guardado** usa `localStorage`, con un límite habitual de unos 5 MB. Si se llena, el código solo escribe el error en la consola: el jugador creería que guardó.

## 5. Cómo lograr más densidad sin perder rendimiento

En orden de prioridad:

| # | Cambio | Para qué | Riesgo |
|---|---|---|---|
| 1 | Avisar en pantalla si el guardado falla; pasar a IndexedDB y guardar más compacto | No perder partidas | Bajo (hay que migrar las guardadas) |
| 2 | Índice espacial o mapa de distancias para "lo más cercano" | Abaratar el día | Bajo |
| 3 | Repartir el cálculo del día en varios fotogramas, o moverlo a un *web worker* | Quitar el tirón | Medio |
| 4 | Simular **hogares o grupos** con las mismas cifras; individuos solo al inspeccionar | Permitir 10 veces más población [1] | Alto (toca la economía y sus pruebas) |
| 5 | **Atlas**: empaquetar los edificios en pocas imágenes grandes (≤2048 px) [22][23] | De ~300 órdenes a unas decenas (estimación) | Medio |
| 6 | Ocultar lo que no se ve, **por bloques** de 8×8 casillas [23][24] | Menos trabajo con zoom cercano | Bajo |
| 7 | Con zoom lejano: hornear cada bloque como una sola imagen y rehacerlo solo si cambia [24] | Ciudad entera visible y fluida | Medio (orden de profundidad con coches) |
| 8 | Humo y partículas en `ParticleContainer` [23] | Más efectos casi gratis | Bajo |
| 9 | Tope de 30 fps opcional y menos resolución en gama baja | Batería y calor (criterio) | Bajo |

Notas:
- El descarte ayuda cuando el límite es la GPU y puede perjudicar si es el procesador [23]; por eso, por bloques y no objeto por objeto.
- En iPhone no hay una cifra oficial de memoria; las que circulan van de 250 a 500 MB, y Safari puede cerrar la página sin avisar [25]. Hoy estamos lejos, pero el detalle Alto multiplica por cuatro los píxeles de cada edificio.
- **Densidad visual sin coste de simulación:** edificios altos, que ocupan las mismas casillas y suman población con una sola imagen.

## 6. Orden de trabajo que propongo

1. Guardado seguro (punto 1 de la tabla).
2. Día sin tirones (2 y 3).
3. Tutorial por pasos y capas de cobertura.
4. Atlas y descarte por bloques (5 y 6); medir en un teléfono real.
5. Objetivos de final de partida: megaproyectos y sumideros de dinero.
6. Modo rescate completo con su arte, y dificultad personalizada.
7. Hogares agregados (4), solo si se quiere pasar de unas 10.000 personas.

## Fuentes

1. [Why SimCity died](https://medium.com/age-of-awareness/why-simcity-died-and-how-an-indie-developer-saved-the-city-building-genre-2163ae2f07a1)
2. [PC Gamer: SimCity, diez años después](https://www.pcgamer.com/simcity-launched-a-decade-ago-and-it-was-so-disastrous-it-killed-the-series/)
3. [PC Gamer: primer parche de rendimiento de Cities: Skylines II](https://www.pcgamer.com/cities-skylines-2s-first-performance-patch-is-live-on-steam/)
4. [Paradox: diario de desarrollo de la economía](https://www.paradoxinteractive.com/games/cities-skylines-ii/news/dev-diary-economy-part-one)
5. [Anno Union: niveles de residentes](https://www.anno-union.com/en/devblog-residential-tiers/)
6. [PC Gamer: consejos de Anno 1800](https://www.pcgamer.com/uk/anno-1800-tips-guide/)
7. [PC Gamer: el libro de leyes de Frostpunk](https://www.pcgamer.com/frostpunk-developers-on-hope-misery-and-the-ultimately-terrifying-book-of-laws)
8. [Game Developer: diseño de Against the Storm](https://www.gamedeveloper.com/road-to-igf-2023/how-against-the-storm-managed-to-mix-city-building-and-roguelite-play)
9. [Metacritic: Against the Storm](https://www.metacritic.com/game/against-the-storm)
10. [RimWorld Wiki: narradores](https://rimworldwiki.com/wiki/AI_Storytellers)
11. [Play the Past: Banished](https://www.playthepast.org/?p=5805)
12. [Wiki de Timberborn: historial de actualizaciones](https://timberborn.wiki.gg/wiki/Functional_Update_History)
13. [Foro de Steam de Manor Lords](https://steamcommunity.com/app/1363080/discussions/0/4358998116398944407/?l=english)
14. [Game Wisdom: caminantes frente a radios](https://game-wisdom.com/guest/of-walkers-and-men-city-building-by-design)
15. [MiniReview: TheoTown](https://minireview.io/simulation/theotown) y [análisis de SimCity BuildIt](https://ameetvadhia.wordpress.com/2016/05/30/simcitybuildit-deconstruction/)
16. [EA: llevar SimCity al móvil](https://www.ea.com/news/taking-simcity-to-mobile)
17. [ResetEra: Pocket City 2](https://www.resetera.com/threads/pocket-city-2-cool-looking-city-builder-where-you-can-explore-and-do-quests-inside-your-city-as-you-build-summer-2023-mobile-no-mtx.700462/)
18. [GamesRadar: Dorfromantik](https://gamesradar.com/have-you-tried-a-city-builder-without-the-chaos-of-well-cities-in-dorfromantik)
19. [Colossal Order: tutorial](https://colossalorder.fi/?p=1924)
20. [Análisis de sumideros en un proyecto aficionado](https://github.com/tedwards947/city-builder/pull/518)
21. [Push Square: catástrofes en Cities: Skylines](https://www.pushsquare.com/news/2018/05/dlc_review_natural_disasters_isnt_quite_a_disaster_for_cities_skylines)
22. [Factorio FFF #227: atlas de imágenes](https://factorio.com/blog/post/fff-227)
23. [PixiJS: consejos de rendimiento](https://pixijs.com/8.x/guides/concepts/performance-tips) y [ParticleContainer](https://pixijs.com/blog/particlecontainer-v8)
24. [Ejemplo de mapa isométrico por bloques](https://github.com/H4ZM47/pz-rs/pull/36)
25. [Límites de memoria WebGL en móvil](https://blog.solaya.ai/blog/webgl-memory-limits-mobile)
