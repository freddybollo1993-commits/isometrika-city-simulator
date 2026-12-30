# 📐 ISOMETRICA — Simulador de ciudad en pixel art

Construye y gobierna una ciudad costera llevando dos cajas a la vez: la del **Estado** (el Alcalde) y la de la **Empresa**. Se juega en el navegador, en el teléfono o en el ordenador, y se puede instalar como aplicación.

**Jugar:** https://isometrika-city-simulator.pages.dev

JavaScript con módulos ES, sin dependencias de npm ni compilación. Dibuja con PixiJS v8 (GPU) y tiene un modo compatible con Canvas 2D para los dispositivos sin gráficos acelerados. Todo el arte y el sonido se generan por código.

---

## Fase 1: qué se puede probar

| Sistema | Qué hace |
| :--- | :--- |
| **Primeros pasos** | Guía de 6 pasos en la primera ciudad. Se puede saltar, y repetir desde Ajustes. |
| **Construcción** | Catálogo por pestañas, calles, construcción por áreas y zonas recreativas de diseño libre. |
| **Economía** | Libro contable de doble entrada: todo dinero sale de una caja y entra en otra. Tributos, salarios, inflación y estaciones. |
| **Vecinos** | Empleo, estudios, ahorro, felicidad y exigencias con plazo. |
| **Día y noche** | Un día dura 40 segundos: 20 de luz y 20 de noche. Cada negocio tiene su horario, y de noche los cerrados echan la persiana. |
| **Mantenimiento** | Los edificios se desgastan. El inspector multa y clausura; un correctivo reabre. |
| **Misiones y colección** | Premios por objetivos y galería de edificios y vehículos en 360°. |
| **Amenazas** | Terremotos, inundaciones, olas de calor y criaturas, con plan de acción. |
| **La gran crisis** | «La sombra del mar»: señales desde el día 30 y llegada el 120. |
| **Rescate** | Una ciudad en quiebra recibe una oferta de la región. Una ciudad vacía se puede repoblar. |
| **Nube (opcional)** | Guarda la partida y sigue en otro dispositivo con un código. Sin correo ni contraseña. |

Hay tres dificultades: Fácil, Normal y Difícil.

### Informar de un problema

**Ajustes → 🐞 Informar de un problema.** Se añaden solos la versión, el dispositivo, el día y los últimos errores. Con la nube activada llega al panel del creador; sin ella, se comparte o se copia.

---

## Controles

| Tecla o gesto | Acción |
| :--- | :--- |
| Arrastrar | Mover el mapa |
| Pellizcar / rueda del ratón | Acercar y alejar |
| Tocar un edificio | Abrir su ficha |
| `1` a `6` | Calle, casa, torre, tienda, fábrica y centro tecnológico |
| `R` | Girar lo que se está colocando (si no hay nada, calle) |
| `Enter` / `Esc` | Confirmar / cancelar |
| `X` o `Supr` | Demoler |
| `Espacio` | Pausa |
| `S` | Estadísticas de la ciudad |
| `F` | Pantalla completa |

---

## Desarrollo

Hace falta Node.js 22.13 o posterior.

```bash
npm run dev     # servidor local
npm test        # todas las pruebas
npm run stamp   # sella la versión y la lista de archivos sin conexión, antes de publicar
```

Se despliega en **Cloudflare Pages**: cada `push` a `master` publica la web. Las funciones de `functions/` usan una base de datos D1 (ver [docs/BASE-DE-DATOS.md](docs/BASE-DE-DATOS.md)).

Para probar momentos avanzados, en la consola del navegador:

```js
gameInstance.skipToDay(119) // avanza hasta ese día
gameInstance.skipToDay()    // hasta la víspera del próximo momento de la crisis
```

### Estructura

```
index.html, css/        Interfaz
panel.html              Panel de actividad de los jugadores (solo el administrador)
js/main.js              Bucle principal, entrada y ciclo de vida
js/engine/              Cámara, proyección y dibujo (PixiJS y Canvas 2D)
js/engine/pixel/        Arte procedural; se prepara en un hilo aparte
js/game/                Simulación, economía, crisis, pantallas y guardado
server/, functions/     API de la nube
scripts/                Servidor local, base de datos local y sellado de versión
tests/                  Pruebas (incluyen partidas completas sin pantalla)
docs/                   Guía de estilo, planes e investigación
```

---

## Licencia

Proyecto libre bajo licencia MIT.

Grabaciones de animales, viento y mar: Joseph Sardin - [BigSoundBank.com](https://bigsoundbank.com) (CC0). El detalle de
cada una está en `sounds/CREDITOS.md`.
