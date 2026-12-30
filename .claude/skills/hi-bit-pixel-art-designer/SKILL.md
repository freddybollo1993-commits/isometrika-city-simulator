---
name: hi-bit-pixel-art-designer
description: Planifica y disena sprites, retratos y hojas de multiples angulos en pixel art de alta calidad (estilo Hi-Bit / 32 bits) con parametros exactos de resolucion de lienzo, escalado entero, sombreado, dithering y antialiasing manual. Usalo cuando el usuario pida disenar, planificar, especificar o generar prompts para sprites o ilustraciones en pixel art de alta definicion para videojuegos web o movil.
---

# hi-bit-pixel-art-designer

Planifica, especifica y estructura assets en pixel art estilo Hi-Bit (32 bits) priorizando la resolucion nativa del lienzo, la consistencia en multiples angulos y las tecnicas de acabado profesional para juegos web.

## When to Use

- Cuando el usuario pida disenar o planificar un personaje, jefe (boss), criatura u objeto en pixel art de alta calidad.
- Cuando necesite definir la resolucion de lienzo, paleta de color o tecnica de sombreado para un sprite o retrato.
- Cuando solicite hojas de referencia o imagenes separadas en 4 angulos (frente, derecha, izquierda, atras).
- Cuando quiera optimizar assets pixel art para su renderizado nitido en navegador (HTML5 Canvas, PixiJS, CSS).

## Steps

1. **Definir la resolucion nativa del lienzo**
   - Para retratos, iconos grandes o ilustraciones completas: usar entre `256x256 px` y `512x512 px` (`320x320 px` o `384x384 px` como punto optimo para texturas finas como agua, espuma o escamas).
   - Para jefes (bosses) o criaturas gigantes dentro de un juego: usar entre `128x128 px` y `256x256 px`, enmarcados en una resolucion base de juego de `320x180 px`, `480x270 px` o `640x360 px`.

2. **Planificar las vistas y consistencia (Turnaround)**
   - Establecer las 4 vistas estandar: frente, derecha, izquierda y atras (o agregar vista superior si el juego lo requiere).
   - Mantener las mismas proporciones, paleta de color y ubicacion de detalles anatomicos en cada angulo.
   - Si el usuario pide vistas individuales, entregar cada angulo en una imagen separada conservando exactamente el mismo encuadre y escala.

3. **Aplicar tecnicas de acabado Hi-Bit**
   - **Rampas de color (4 a 6 tonos por material):** evitar colores planos; usar transiciones de luz y sombra con desplazamiento de tono (hue shifting) hacia colores frios en sombras y calidos en luces.
   - **Dithering controlado:** emplear tramas puntuales solo para mezclar transiciones amplias o texturas (agua, piedra, humo), evitando ruido visual excesivo.
   - **Antialiasing manual (AA):** colocar pixeles intermedios en las curvas exteriores e interiores para suavizar el efecto de escalera sin difuminar el contorno.

4. **Configurar el escalado y exportacion para web**
   - Escalar siempre mediante numeros enteros (`x2`, `x3`, `x4`) usando interpolacion **Nearest Neighbor** para conservar pixeles duros y nitidos.
   - En CSS/HTML5, indicar el uso de `image-rendering: pixelated;`.

## Gotchas

- No confundir la densidad de pantalla (PPI) con la calidad del pixel art; la definicion real depende del tamano del lienzo nativo y del control manual de cada pixel.
- Evitar el escalado decimal (por ejemplo `x1.5`) o el filtro bilineal, ya que deforman el tamano de los pixeles y vuelven borroso el sprite.
- No mezclar densidades de pixel distintas dentro de una misma escena (mixels), porque rompen la coherencia visual.
