# Zmatrix Studio

**Alternativa a MasterCenter para la pantalla LCD del enfriador líquido Cooler Master MasterLiquid Core LCD 360 4-inch.**
Diseña lo que muestra la pantalla de 480×480 de tu enfriador: métricas de la PC, FPS de tus juegos, reloj, clima, música,
videos y animaciones. Todo con un editor visual por capas, sin tocar código.

<p align="center">
  <img src="docs/imagenes/lcd-montado.webp" width="320" alt="Zmatrix Studio en el LCD del enfriador: al elegir un diseño en la PC, el LCD cambia al instante">
</p>

<p align="center">
  <img src="docs/imagenes/lcd-panel-cristal-alertas-temp.gif" width="200" alt="Panel de métricas con video de fondo">
  <img src="docs/imagenes/lcd-anim-matrix.gif" width="200" alt="Reloj con lluvia estilo Matrix">
  <img src="docs/imagenes/lcd-analogico-neon.gif" width="200" alt="Reloj analógico neón">
  <img src="docs/imagenes/lcd-clima-vivo.gif" width="200" alt="Clima animado">
</p>

> [!IMPORTANT]
> Proyecto **no oficial**. No está afiliado, patrocinado ni aprobado por Cooler Master.
> «Cooler Master», «MasterLiquid» y «MasterCenter» son marcas de sus dueños.
> Zmatrix solo envía imágenes y los mismos comandos de brillo y rotación que usa MasterCenter:
> **nunca toca el firmware ni la configuración interna del LCD.**

---

## Descargar e instalar

1. Ve a [**Releases**](../../releases/latest) y descarga `Zmatrix-Studio-Setup-<versión>.exe`.
2. Ejecútalo. Windows SmartScreen puede avisar porque el instalador no está firmado: pulsa
   «Más información» → «Ejecutar de todas formas».
3. **Cierra MasterCenter** antes de abrir Zmatrix: el LCD solo acepta un programa a la vez.
4. Abre **Zmatrix Studio**. Pide permiso de administrador porque lo necesita para leer los sensores y los FPS.

El instalador trae todo lo necesario y lo instala solo si falta: .NET Desktop Runtime 10,
[LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) con su driver
[PawnIO](https://pawnio.eu/) (temperaturas, ventiladores, watts) y [PresentMon](https://github.com/GameTechDev/PresentMon) (FPS).
Zmatrix los abre ocultos y los cierra al salir.

Las actualizaciones llegan solas (puedes apagarlas en Ajustes). Tus diseños, medios y ajustes se guardan en
`%APPDATA%\zmatrix-studio` y **no se borran** al actualizar ni al desinstalar.

### Requisitos

- Windows 10 o 11 de 64 bits.
- Cooler Master MasterLiquid Core LCD 360 4-inch (aparece como `ZMatrics-LCD`, USB `38C1:000A`).

---

## Qué puede hacer

### En el LCD
- **Métricas en vivo:** uso, temperatura, potencia y frecuencia de CPU y GPU, RAM, VRAM, ventiladores, bomba, red y más.
- **Detector de FPS:** muestra los FPS del juego que tienes al frente, con PresentMon. Distingue juegos de programas
  normales y tiene una **lista de excepciones** (navegadores, Discord, Spotify, launchers…) que tú puedes editar
  eligiendo de los programas abiertos.
- **Fondos:** color, imagen, GIF o **video** en bucle.
- **Biblioteca de medios:** importa un video, GIF o imagen una sola vez y úsalo en todos los diseños que quieras.
  Al importar eliges el tramo y el encuadre, y Zmatrix guarda una copia optimizada de 480×480 que gasta mucha menos CPU.
  Puedes **conservar el original** para volver a editar el tramo después, ver cuánto ocupa cada medio y en qué diseños
  se usa, y borrarlo para liberar espacio. Si mueves o borras el archivo original, tus diseños siguen funcionando.
- **Reloj y fecha** digitales con cualquier formato, y **relojes analógicos** (clásico, lujo, deportivo, cronógrafo, neón).
- **Clima** del lugar que elijas, con **escena animada** según el tiempo (sol, nubes, lluvia, nieve, tormenta, noche).
- **Música:** visualizador que reacciona al sonido de la PC (barras, circular, anillos, espiral, túnel, synthwave, aurora, fuego, LED, montañas, plasma…),
  canción que suena ahora en marquesina y portada del álbum (Spotify, navegador, etc.).
- **Animaciones y partículas:** estrellas, galaxia, nieve, lluvia, burbujas, brasas, lluvia estilo Matrix, constelaciones…
- **Gráficas** del último minuto y medio, **arcos**, **barras**, **iconos** animados y **paneles** con imagen o video dentro.
- **Brillo y rotación** (0°, 90°, 180°, 270°) del LCD.

### Pantallas web
- Usa un **teléfono, tablet o tele** de tu red como otra pantalla de monitoreo: enciéndelo en Ajustes → «Pantallas web»,
  escanea el código QR y listo. No hay que instalar nada en el otro equipo y funciona hasta en navegadores viejos.
- Es de **solo lectura**: desde ahí no se puede cambiar nada de la PC. Solo entra tu red local y puedes ponerle un PIN.
- Cada dispositivo puede mostrar **lo mismo que el principal o su propio diseño**, con su versión **vertical y horizontal**
  (se acomoda sola y la puedes editar), y tener sus propios carruseles, reglas, alertas y modo noche.
- Zmatrix **recuerda** cada dispositivo y su configuración para cuando vuelva a conectarse.
- El diseño se dibuja en el otro equipo, no en la PC.

### Editor por capas
- **Arrastrar y soltar** con guías magnéticas, flechas para mover de a 1 px, y esquinas y puntos de en medio para
  cambiar el tamaño, también con guías.
- **Capas:** reordenar, ocultar, **bloquear** y **agrupar** elementos; seleccionar varios con un recuadro.
- **Deshacer y rehacer** hasta 500 pasos, **copiar y pegar** elementos y **copiar el estilo** de uno a otro;
  Alt + arrastrar duplica.
- **Condiciones por métrica:** cada elemento puede **mostrarse u ocultarse** según un dato
  (por ejemplo: que aparezca un icono de fuego si la CPU pasa de 80 °C, o el contador de FPS solo cuando hay un juego).
- **Colores según el valor** (semáforo): el número cambia de color cuando sube o baja de los límites que pongas.
- **Fuentes** incluidas (Bebas Neue, Orbitron, Saira, Teko…) y las tuyas; una fuente global para todo el diseño.
- **Vista previa en vivo** igual al LCD, con FPS, peso del cuadro y uso de CPU.
- **Exportar e importar** diseños como un solo archivo `.zmatrix` con sus imágenes y videos dentro, para compartirlos.

### Inicio y automatización
- **Galería de diseños** con miniaturas en vivo, **grupos** y orden por arrastre, y cambio de nombre.
- **Carruseles:** varios diseños que se turnan cada cierto tiempo con **transiciones** (disolver, zoom, deslizar,
  empujar, rotar, voltear, barrido, círculo, persiana…).
- **Cambio automático:** un diseño al jugar, otro cuando suena música y otros por horario.
- **Alertas:** si la CPU o la GPU pasan de la temperatura que elijas, el LCD cambia a un diseño de alerta y vuelve solo.
- **Resumen de partida:** al cerrar un juego muestra cuánto jugaste, sus FPS promedio y mínimos, y las temperaturas máximas de CPU y GPU.
- **Modo noche** con brillo bajo en el horario que elijas, y **apagar el LCD** al bloquear la PC, por inactividad
  o al apagar Windows.

### La app
- **Color global** de la app (botones, selecciones y detalles) con paleta o el color que quieras.
- Vive en la **bandeja de Windows**: el LCD sigue funcionando con el editor cerrado y gastando poca memoria.
- **Inicia con Windows** sin pedir permiso cada vez.
- Quita el LCD del icono «Quitar hardware de forma segura» (reversible).
- **Diagnóstico** de un clic para reportar problemas.
- **Actualizaciones automáticas** desde GitHub, que puedes apagar.

---

## Capturas

**Inicio:** lo que hay en el LCD, cambio automático, carruseles y la galería con grupos.
![Inicio](docs/imagenes/app-inicio.jpg)

**Editor:** capas a la izquierda, lienzo de 480×480 en el centro y propiedades a la derecha.
![Editor](docs/imagenes/app-editor.jpg)

**Propiedades de un elemento:** dato, posición, fuente, color y condiciones.
![Inspector](docs/imagenes/app-inspector.jpg)

**Carrusel activo** con transición.
![Carrusel](docs/imagenes/app-carrusel.jpg)

**Galería** con grupos.
![Galería](docs/imagenes/app-galeria.jpg)

**Ajustes:** sensores, transiciones, alertas, clima, color de la app y actualizaciones.
![Ajustes](docs/imagenes/app-ajustes.jpg)

### Algunos de los más de 70 diseños incluidos

Métricas y gaming
![Diseños de métricas](docs/imagenes/disenos-metricas.jpg)

Relojes y clima
![Diseños de relojes y clima](docs/imagenes/disenos-relojes-clima.jpg)

Gaming y videos
![Diseños gaming y con video](docs/imagenes/disenos-gaming-videos.jpg)

*Las capturas usan sensores simulados.*

---

## Para desarrolladores

```
zmatrix-studio/   app de Electron (editor, Inicio, Ajustes, bandeja, actualizaciones)
zmatrix-engine/   motor en Node: dibuja el cuadro, lo codifica en JPEG y lo envía por USB
dev/              herramientas (FFmpeg propio, descarga de .NET y sensores, pruebas de la app)
```

```bash
cd zmatrix-engine && npm ci && npm test
cd ../zmatrix-studio && npm ci && npm test && npm start
```

- `npm run instalador` (en Windows) crea el instalador. Las versiones se publican con una etiqueta `vX.Y.Z`:
  GitHub Actions compila el FFmpeg y el instalador y deja un release en borrador.
- FFmpeg: `dev/ffmpeg/compilar.sh` compila una versión mínima con licencia LGPL.

## Licencia

Zmatrix Studio se publica con licencia [MIT](LICENSE).
Incluye software de terceros con sus propias licencias: ver [AVISOS-TERCEROS.md](AVISOS-TERCEROS.md).
