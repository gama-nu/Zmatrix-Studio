# Zmatrix Engine (v1.2.0)

Motor que dibuja un lienzo de 480x480 (fondo + los elementos que tú elijas) y lo manda al LCD de la
MasterLiquid 360 como JPEG, igual que MasterCenter pero con diseño 100% tuyo.
No toca el firmware: solo usa lo mismo que MasterCenter para esta pantalla (frames, brillo/ángulo y el `05 01` de arranque).

## Instalar (una vez)

En CMD, dentro de esta carpeta:

    npm install

## Probar sin el LCD (seguro)

    node zmatrix.js previa disenos\datos.json --sim
    node zmatrix.js previa disenos\hora.json --sim
    node zmatrix.js previa disenos\solo-video.json --sim
    node zmatrix.js previa disenos\panel-gris.json --sim

Guarda `salida\previa.jpg` con el último frame. `--sim` usa sensores simulados.

Para comprobarlo todo (protocolo con tus capturas, fluidez, sensores reales, reconexión, servicio): `npm test` (25 pruebas, ~1-2 minutos).

## Enviar al LCD

1. Cierra MasterCenter por completo (también en la bandeja del sistema).
2. `node zmatrix.js info` -> debe decir que abrió el dispositivo.
3. `node zmatrix.js correr disenos\solo-video.json --seg 20` -> primero este, el más simple.
4. Luego `disenos\hora.json` y `disenos\datos.json`. Sin `--seg` corre hasta Ctrl+C.

Al detener, el firmware debería volver solo a su video del logo (es lo esperado, aún no verificado).

## Sin el editor (poca CPU)

Doble clic en **`Zmatrix LCD.bat`** (pide permisos de administrador para los sensores y los FPS). Muestra el
**diseño activo**: el último que abriste o guardaste en Zmatrix Studio (`disenos\activo.txt`). No abre la ventana
del editor, así que gasta solo lo del motor. Cierra esa ventana para soltar el LCD.

Lo mismo a mano: `node zmatrix.js correr activo`.

## Icono de LibreHardwareMonitor

Al arrancar, el motor manda el icono de LHM al área oculta de la bandeja (la flechita ^ junto al reloj). Solo
cambia esa preferencia de Windows 11 para LibreHardwareMonitor.exe (`HKCU\Control Panel\NotifyIconSettings`).
Si lo quieres visible, arrástralo de vuelta a la barra… y para que no lo vuelva a ocultar, en el diseño:
`"sensores": { "lhm": { "ocultarIcono": false } }`.
En Windows 10 no aplica.

## Música (visualizaciones estilo Windows Media Player)

Elemento `"tipo": "musica"`: reacciona a lo que suena en la PC. El audio lo captura Zmatrix Studio (loopback de
Windows, sin drivers) y se lo manda al motor; el motor solo dibuja. Estilos (`"estilo"`):

- `barras`: espectro con picos que caen (`barras`, `separacion`, `espejo`, `redondeo`, `picos`).
- `onda`: osciloscopio (`grosor`).
- `circular`: anillo que gira y centro que late con los graves (`x`/`y` son el centro; `radio`, `largo`, `arcoiris`).
- `tunel`: retroalimentación psicodélica (`velocidad`, `estela`, `arcoiris`).
- `led`: ecualizador de estéreo antiguo (`barras`, `segmentos`, colores verde/amarillo/rojo).
- `fuego`: el espectro como llamas que suben (`barras`, `estela` = altura de la llama).
- `anillos`: cada golpe del bombo lanza un anillo (`x`/`y` centro, `radio`, `grosor`, `arcoiris`).
- `espiral`: brazos de puntos que giran y crecen con su banda (`radio`, `brazos`, `arcoiris`).

Comunes: `colores` (degradado), `brillo` (resplandor), `sensibilidad`, `caida`, `opacidad`. Con música el modo
"auto" envía 30 fps. La métrica `musica` (0 en silencio, si no 1–100) sirve para mostrar u ocultar cosas:
`"visibleSi": { "metrica": "musica", "mayorQue": 0 }`. Ejemplos: `disenos\musica-tunel.json` y
`disenos\musica-barras.json` (las barras aparecen solo cuando suena algo), `musica-led`, `musica-fuego` y
`musica-anillos`.

Partículas nuevas (`"tipo": "particulas"`): `estrellas` (hiperespacio), `matrix` (`tamLetra`), `burbujas` y `nieve`.
Ejemplos: `anim-estrellas`, `anim-matrix`, `anim-burbujas`, `anim-nieve`.

FPS de juegos (`"sensores": { "fps": { ... } }`, Zmatrix Studio lo pone desde Ajustes): `"modo": "ventanas"`
(cualquier app 3D al frente), `"pantalla"` (solo pantalla completa o sin bordes) o `"lista"` con `"solo": ["juego.exe"]`.

### Estilos nuevos (1.3)
- **montanas**: el espectro se apila en filas hacia atrás, como cordilleras (`filas`).
- **synthwave**: sol retro con franjas, horizonte que es el espectro y rejilla en movimiento (pantalla completa).
- **puntos**: matriz de puntos que se encienden por banda (`columnas`, `filas`).
- **plasma** y **aurora**: fondos líquidos que respiran con el volumen (`velocidad`).

Diseños listos: `musica-synthwave`, `musica-montanas`, `musica-aurora`.

## Iconos (1.3)
Elemento `icono` con 20 dibujos (ventilador, bomba, cpu, gpu, ram, disco, termometro, gota, rayo, red, senal, bateria, reloj, monitor, mando, musica, corazon, llama, cargando, estrella).
- Estático: sin `animacion`.
- Animado: `girar`, `latir`, `llenar` o `parpadear`. Con `metrica` (y `min`/`max`) la animación sigue al dato; por ejemplo, el ventilador gira más rápido con más RPM.
- Estilo: `color`, `color2` (acento), `grosor`, `brillo`.

Diseño listo: `iconos-sistema`.

## Icono de USB del LCD (1.4)
Windows muestra el icono «Quitar hardware de forma segura» por la pantalla. Zmatrix lo quita **solo para el LCD** (38C1:000A); con memorias USB y demás dispositivos el icono sale como siempre.
- Cómo: cada vez que el LCD se conecta, `herramientas\iconousb.ps1` marca ese dispositivo como «se puede quitar sin avisar» en el registro de Windows. No se envía nada al LCD ni se toca MasterCenter.
- Lo ejecuta la tarea programada «Zmatrix USB» (cuenta SYSTEM, sin disparadores propios: solo corre cuando Zmatrix la llama). Necesita Zmatrix abierto como administrador (así arranca con Windows).
- Windows reescribe esa marca al reconocer el dispositivo; por eso se aplica en cada conexión. Se desactiva en Ajustes → «Quitar el LCD del icono de USB» (deja los valores originales). Registro de lo hecho: `herramientas\iconousb.log`.

## Diseños nuevos (1.4)
Relojes: `reloj-minimal`, `reloj-anillos`, `reloj-oro`. Gamer: `gamer-hud`, `gamer-carmesi`, `gamer-velocimetro`, `neon-cyber`. Panel: `panel-lista`.

## Sensores sin abrir LibreHardwareMonitor (1.6)
Zmatrix ya no necesita abrir la app de LHM (ni su icono en la bandeja): `herramientas\lhm-directo.ps1` carga `LibreHardwareMonitorLib.dll` (viene junto a `LibreHardwareMonitor.exe` en `herramientas\LibreHardwareMonitor\`) y lee los mismos sensores, con los mismos nombres. Sin ventana ni icono.
- Si ya tienes LHM abierto (con su servidor web), se usa ese como antes.
- (1.6.1) Solo se acepta si en 10 s da la temperatura del CPU; si no, se abre la app como antes. En el registro queda el motivo: qué hardware vio, si corría como administrador y la versión de .NET. Las librerías auxiliares de LHM se cargan desde su carpeta aunque PowerShell pida otra versión.
- Si la librería no carga en tu PC (p. ej. la versión para .NET 8 sin PowerShell 7), Zmatrix abre la app como antes y lo anota en el registro.
- `"lhm": { "modo": "app" }` (Ajustes → «Leer sensores sin abrir LibreHardwareMonitor») vuelve al método de la app.
- Si LHM arranca solo con Windows por su propia opción, desactívala en LHM («Run On Windows Startup»): si no, seguirá apareciendo su icono.

## Novedades 1.7
- **Transiciones** al cambiar de diseño: disolver, desvanecer, deslizar (← y ↑), empujar, zoom, rotar, voltear, barrido, círculo y persiana (`setDiseno(d, { transicion: { tipo, ms } })`). Durante la transición va a 30 fps.
- **Colores según el valor** en valor, arco, barra, gráfica e icono: `"coloresValor": [{ "desde": 70, "color": "#FFC23D" }, { "desde": 85, "color": "#FF2A3D" }]`.
- **Pantalla** (lo manda la app): `brilloMax` (modo noche) y `negro` (PC inactiva o bloqueada). Usa el comando de brillo de siempre, con valores de 0 a 100.
- **Partida**: métricas `sesionFps`, `sesionFpsMin`, `sesionCpuMax`, `sesionGpuMax` y `sesionMinutos` (la partida actual o la última).
- **Clima** (Open-Meteo, gratis y sin cuenta): métricas `climaTemp`, `climaSensacion`, `climaHumedad`, `climaViento`, `climaMax`, `climaMin`, `climaLluvia` y el elemento `clima` (icono del tiempo o su descripción).
- **Portada:** lectura por reflexión (PowerShell no veía los métodos de la imagen de Windows).
- **Icono USB:** también se quita la marca de «extraíble» del LCD (Windows 10 dejaba el icono vacío); se restaura con el valor original.
- Diseños: `alerta-temperatura`, `resumen-partida`, `clima-hoy`; los «grande-» con temperaturas usan semáforo de colores.

## LHM oculto (1.6.2)
Cuando Zmatrix abre la app de LHM (si la lectura sin abrirla no funciona en tu PC), con «Abrir LibreHardwareMonitor oculto» la abre **sin icono en la bandeja** (su opción «Minimize To Tray» apagada) y **esconde su ventana** (`herramientas\ocultar-ventana.ps1`). Funciona en Windows 10 y 11 con cualquier versión de LHM. Si LHM ya estaba abierto (lo abriste tú o arranca con Windows), se usa ese tal cual: ciérralo para que Zmatrix lo abra oculto.
La versión de LHM para .NET 8 no se puede leer con el PowerShell de Windows (solo con PowerShell 7): se detecta al instante y se usa la app oculta.

## Portada e icono USB (1.6.3)
- La portada se lee por dos caminos (flujo de .NET y DataReader de Windows). Cada vez que cambia lo que pasa, el registro lo anota: «Portada de "canción" (app): ok N bytes», «la app no publica portada» o el error exacto.
- Icono de USB: la primera vez de cada arranque, Zmatrix avisa a Windows aunque la marca del LCD ya estuviera puesta, para que la bandeja no deje el icono vacío. `iconousb.log` dice si se avisó y el valor de la marca.

## Portada (1.6)
La portada es la misma que muestra Windows en el cuadro de volumen. Como muchas apps la publican un momento después del título, se vuelve a leer varias veces tras cambiar de canción y luego cada ~6 s; solo se reenvía si cambió.

## Diseños grandes (1.6)
Para leer de lejos: `grande-reloj`, `grande-temperaturas`, `grande-cuadrantes`, `grande-juego` (reloj que cambia a FPS al jugar), `grande-gpu`, `grande-cpu`, `grande-barras`, `grande-ventiladores`, `grande-red`, `grande-cancion`, `grande-ambar`, `grande-claro`.

## Menos CPU (1.5)
El motor gasta menos sin que cambie nada de lo que se ve:
- **Capa fija:** el fondo y lo que nunca cambia (textos, paneles, líneas, imágenes, iconos quietos) se dibuja una vez y se guarda; cada cuadro solo dibuja encima lo que se mueve. Se respeta el orden de capas: un elemento fijo que queda encima de algo que cambia se sigue dibujando en cada cuadro. Con video de fondo no aplica.
- **Cuadros repetidos:** si el cuadro sale idéntico al anterior (la hora no cambió de minuto y las métricas siguen igual), se reenvía el mismo JPEG sin volver a comprimirlo. Comprimir era lo más caro (2 a 8 ms por cuadro).
- **Espera sin gasto:** en diseños quietos ya no se hace la espera activa para ser puntual al milisegundo.
- Medido aquí, un reloj quieto bajó de ~8 % a ~3 % de un núcleo. Las barras y arcos que cambian cada segundo sí se recomprimen (es normal).
- `"ahorroCpu": false` en el diseño lo desactiva (solo para comparar).

## Elementos nuevos (1.5)
- **grafica**: historial de una métrica o sensor (una muestra por segundo, hasta 1 hora). `duracion` (s), `estilo` area | linea | barras, `color`, `grosor`, `colorFondo`, `rejilla`, `suave`, `min`/`max` (sin ellos: los % van de 0 a 100 y lo demás se ajusta solo).
- **cancion**: la canción que suena en Windows (Spotify, YouTube en el navegador, el reproductor de Windows…). `formato` con `{titulo}`, `{artista}`, `{album}`, `{app}`; `ancho` (si no cabe se desplaza), `textoVacio`, `ocultarPausa`. Lo lee `herramientas\medios.ps1` (solo consulta el panel de medios de Windows; no controla nada) y solo corre si el diseño usa estos elementos.
- **portada**: la portada del álbum (`tam`, `redondeo`, `sinPortada`: nota | nada).
- Métrica **cancionProgreso** (0 a 100): para una barra o arco de avance.
- **forma** con `imagen` o `video` dentro, recortados a su silueta (`ajusteMedio` cover | contain | estirar, `opacidadMedio`). El relleno queda encima como tinte.
- Fondo de video con **recorte**: `"inicio"` y `"fin"` en segundos. La copia ligera ya sale recortada.

Diseños: `musica-ahora` (canción actual con portada y avance), `graficas-sistema` (historial de CPU, GPU y temperatura).

## Videos de fondo optimizados

Lo que más CPU gasta es decodificar el video original (1080p, 4K) y escalarlo a 480×480 en cada cuadro. Al
**guardar** un diseño en Zmatrix Studio se crea una copia ya recortada a 480×480 en `cache\` (mismos fps, sin
audio) y el motor la usa sola. En una prueba con un video 1080p, el motor bajó de ~2 núcleos a menos de 1.

Las métricas cambian cada segundo, así que cada cuadro sí se sigue armando y comprimiendo a JPEG: eso es
inevitable (MasterCenter hace lo mismo). Lo que ya no se repite es el trabajo pesado del video.

- A mano: `node zmatrix.js optimizar disenos\mi-diseno.json`.
- Si cambias el video o su ajuste, se crea otra copia. Borrar la carpeta `cache\` es seguro.
- Para no usarla en un diseño: `"fondo": { ..., "optimizar": false }`.

## Fuentes

Todo `.ttf`/`.otf` que pongas en `fuentes\` aparece en la app (además de las instaladas en Windows). Incluidas
(licencia libre OFL, ver `fuentes\FUENTES-OFL.txt`): Saira, Orbitron, Rajdhani, Chakra Petch, Audiowide, Russo One,
Bebas Neue, Oxanium y Teko.

En el diseño, `"fuente"` y `"peso"` (400, 700, 900) en la raíz son los de todos los textos; un elemento con su
propia `"fuente"`/`"peso"` los reemplaza.

## Cómo se edita un diseño

Cada diseño es un `.json` en `disenos\`. **Mientras corre, guarda el archivo y el LCD se actualiza solo** (si el cambio
tiene un error, se queda con el anterior). Para quitar algo: `"activo": false` o bórralo de la lista.

    {
      "calidad": 100,         JPEG 1-100 (MasterCenter usa 50)
      "fps": "auto",          "auto" = los fps del propio video/GIF (recomendado). Un numero (1-60) fuerza una cadencia fija
      "brillo": 100,          0-100
      "angulo": 0,            0, 90, 180 o 270
      "fondo": { "tipo": "video", "ruta": "media/demo.mp4", "ajuste": "cover" },
      "elementos": [ ... ]
    }

**Fondo** (`tipo`): `color` (+ `"color": "#102030"`), `imagen`, `gif` o `video` (cualquier formato que lea ffmpeg, en bucle).
`ajuste`: `cover` (llena y recorta), `contain` (entra completo, con franjas negras) o `estirar`.
Opcional: `"recorte": { "x": 0, "y": 0, "ancho": 720, "alto": 720 }` en píxeles del original.
Las rutas son relativas a esta carpeta.

**Elementos** (`tipo`):

| tipo | campos |
|---|---|
| `hora` | `formato` con tokens `HH hh H h mm ss A MMM DD ddd YYYY` (`h`/`H` sin cero: `"h:mm A"` = 6:05 PM) (ej. `"hh:mm"`, `"MMM DD"`), `x`, `y`, `tam`, `fuente`, `color`, `alinear`, `contorno` |
| `metrica` | `metrica` = `cpuTemp gpuTemp cpuUsage gpuUsage cpuPower cpuFreq ramUsage`, `x`, `y`, `tam`, `etiqueta`, `unidad`, `decimales`, `color`, `colorEtiqueta`, `alinear` |
| `texto` | `texto`, `x`, `y`, `tam`, `fuente`, `color`, `alinear`, `contorno` |
| `imagen` | `ruta` (PNG con transparencia sirve para un logo), `x`, `y` (centro), `ancho`, `alto`, `opacidad` |
| `valor` | número + sufijo como un bloque ("41°C", "1420 RPM"): `metrica`, `sufijo`, `x`, `y`, `tam`, `tamSufijo`, `separacion`, `fuente`, `color`, `colorSufijo`, `alinear`, `anchoMax` (reduce la letra si no cabe), `decimales` |
| `arco` | anillo de progreso: `metrica`, `x`, `y` (centro), `radio`, `grosor`, `inicio` y `fin` (grados, horario desde las 3 en punto; si `fin` < `inicio` gira al revés), `min`, `max`, `color` (o degradado `["#a","#b"]`), `colorFondo`, `extremos` (`butt`/`round`) |
| `forma` | panel o figura: `x`, `y`, `ancho`, `alto`, `esquinas` (una para todas `{ "tipo": "corte", "tam": 16 }` o una por esquina `[sup-izq, sup-der, inf-der, inf-izq]`; tipos `recta`/`redonda`/`corte`), `relleno` (color o degradado), `opacidad` (0-1), `desenfoque` (px: efecto cristal sobre lo que hay detrás), `borde` `{ "color", "ancho", "opacidad" }` |
| `particulas` | animación procedural sin video ni audio: `estilo` (`constelacion`, `brasas`, `geometria`, `ondas`), `cantidad`, `colores` (lista), `velocidad` (1 = normal), `distancia` (constelación), `semilla`, área opcional `x`, `y`, `ancho`, `alto` (por defecto toda la pantalla) |
| `linea` | `x1`, `y1`, `x2`, `y2`, `color`, `ancho`, `opacidad`, `discontinua` (ej. `[4, 4]`) |
| `barra` | barra de progreso: `metrica`, `x`, `y` (esquina sup. izq.), `ancho`, `alto`, `min`, `max`, `color` (o degradado), `colorFondo`, `redondeo` |

`valor`, `arco` y `barra` se animan suavemente al cambiar el dato (`"suave": 0.35` segundos; `0` = sin animación).
Cualquiera acepta `"brillo": { "color": "rgba(255,255,255,0.4)", "radio": 8 }` para un halo.

**Mostrar u ocultar según un dato** (cualquier elemento):

    "visibleSi": { "metrica": "fps", "mayorQue": 0 }     solo aparece si se cumple
    "ocultarSi": { "metrica": "fps", "mayorQue": 0 }     desaparece si se cumple
    "retardo": 3        la condición sigue "cumplida" 3 s después de dejar de cumplirse (evita parpadeos
                        si el dato cae a 0 un instante). Dos elementos que se intercambian deben usar el
                        mismo retardo: así cambian en el mismo instante en ambos sentidos.
    "transicion": 0.4   duración del desvanecido; el que entra espera a que el que sale termine

La condición acepta `metrica` o `sensor`, con `mayorQue` y/o `menorQue`. En `panel-gris.json`, el hueco entre
"CPU FAN" y "GPU FAN" muestra la hora y cambia a los FPS cuando hay un juego activo.
Métricas: `cpuTemp gpuTemp cpuUsage gpuUsage cpuPower gpuPower cpuFreq ramUsage vramUsage cpuFan gpuFan pumpFan fps netDown netUp`
(`pumpFan` se asigna con `mapa`; `fps` ver sección FPS; `netDown`/`netUp` en MB/s).

**Cualquier sensor de LibreHardwareMonitor:** en lugar de `metrica`, usa `"sensor": "parte del nombre"` tal como sale en
`node zmatrix.js sensores --lista`. Ejemplo, uso del disco: `{ "tipo": "barra", "sensor": "SA2000M81000G > Load > Used Space", ... }`.

### Panel de cristal (todo con formas)

`panel-cristal.json` es tu panel gris rehecho solo con `forma` y `linea`: paneles semitransparentes con
esquinas cortadas/redondeadas sobre un **video de fondo desenfocado** detrás de cada panel. Como nada es
una imagen plana, puedes cambiar el fondo (video, GIF, imagen o color), el color, la opacidad y el
desenfoque de cada panel, y sus esquinas.

### Diseño con marco (panel-gris)

`panel-gris.json` usa tu imagen como fondo (`media/panel-gris.png`, con los "--" borrados) y dibuja encima
los datos en vivo. Con fondo de imagen o color y `"fps": "auto"`, el motor envía 24 fps si hay partículas y 10 si nada se mueve solo; un número fijo en `"fps"` siempre se respeta.
Para hacer otro: genera el marco **sin números, arcos llenos ni barras llenas**, ponlo en `media\` y coloca los widgets encima.

`x`,`y` son píxeles del lienzo de 480x480; en texto, `y` es la línea base. `contorno`: `{ "ancho": 1, "color": "#ffffff" }`.

**Fuentes propias:** copia archivos `.ttf`/`.otf` a `fuentes\` y úsalos con `"fuente": "NombreDelArchivo"` (sin extensión).
Incluida: `Saira-Bold` (licencia OFL en `fuentes\Saira-OFL-LICENSE.txt`).
Si no indicas fuente se usa la del sistema. Usa solo fuentes cuya licencia lo permita.

## Animaciones procedurales

`disenos\anim-constelacion.json`, `anim-brasas.json`, `anim-geometria.json` y `anim-ondas.json`: figuras y
partículas generadas al momento (como los visualizadores de Windows Media Player, pero sin audio).
No usan video ni GPU: se calculan en CPU. Con un fondo de imagen o color basta `"fps": "auto"` (sube solo a 24) o un número fijo
para que se muevan fluidas. La hora acepta `"idioma": "es"` (Sáb 05 Dic).

Nuevas en 1.3: **lluvia**, **luciernagas**, **humo**, **galaxia** (`brazos`), **circuito** y **hexagonos** (`tamLetra` = tamaño de celda). Diseños: `anim-galaxia`, `anim-circuito`, `anim-lluvia`, `anim-hexagonos`.

## Modo juego (ahorro)

Activo por defecto: cuando hay un juego en primer plano (FPS detectados), el LCD baja a 4 fps, congela
el video y las animaciones y quita el efecto cristal (los paneles se vuelven más opacos). Las métricas
siguen actualizándose. Vuelve a la normalidad 3 s después de cerrar o salir del juego.

    "modoJuego": { "ahorro": true, "fps": 4, "pausarAnimaciones": true, "sinCristal": true, "retardo": 3 }
    "modoJuego": { "ahorro": false }      sigue renderizando igual aunque haya juego

Para probarlo sin juego: `node zmatrix.js correr disenos\panel-cristal.json --juego`.
Nota: el motor no usa la GPU en ningún modo (dibuja con Skia en CPU, decodifica video por software).

## FPS de juegos

Dos fuentes, el motor elige solo:

1. **PresentMon (recomendado):** mide cualquier juego en ventana, sin bordes o pantalla completa, con cualquier GPU.
   Descarga la versión de **consola** `PresentMon-<versión>-x64.exe` de https://github.com/GameTechDev/PresentMon/releases,
   cópiala a `herramientas\` y **ejecuta zmatrix como administrador**. Mide el juego que esté en primer plano;
   navegadores, Discord, Spotify, etc. se ignoran (lista en `fps.js`; agrega más con `"sensores": { "fps": { "excluir": ["app.exe"] } }`).
2. **Driver de AMD (respaldo):** sin PresentMon, o si PresentMon no tiene permisos. Solo pantalla completa.

Para comprobarlo: `node zmatrix.js sensores --esperar 10`, cambia al juego y espera; imprime los FPS y el nombre del juego.

## Fluidez (fps)

El LCD solo puede mostrar los cuadros que trae el video. Si el video es de 24 fps:

- `"fps": "auto"` envia cada cuadro una sola vez, a 24 por segundo: es lo mas fluido posible.
- Un numero mayor (30, 60...) no agrega movimiento: repite algunos cuadros y otros no, y el video "frena y acelera".
- Un numero menor que no divide exacto (15, 20...) salta cuadros de forma desigual y se ve "pausado".
- Un divisor exacto (12 para un video de 24) se ve parejo, solo que con menos movimiento.

Si fuerzas un numero que no encaja, la consola te avisa. Al terminar, `correr` imprime una linea **Regularidad**:
"desviacion" cerca de 0-2 ms y "envios tarde 0" significan ritmo parejo.

**Calidad:** pesa mucho mas de lo que mejora. Con el video demo: calidad 50 = 21 KB por frame, 90 = 51 KB, 100 = 136 KB.
En pantalla de 4" la diferencia entre 90 y 100 es dificil de ver, pero 100 manda 2.7 veces mas datos por USB.

## Sensores

- Sin nada extra solo hay **uso de CPU y RAM**. Las temperaturas, GPU y potencia salen como `--`.
- Para temperaturas: descarga LibreHardwareMonitor y pon su carpeta en `herramientas\LibreHardwareMonitor\`
  (debe quedar `herramientas\LibreHardwareMonitor\LibreHardwareMonitor.exe`). **El motor lo inicia solo**, oculto
  en la bandeja y con su servidor web activo (ajusta su `LibreHardwareMonitor.config` sin borrar tus otras opciones),
  y lo cierra al terminar. Si ya lo tenías abierto, usa ese. Requiere ejecutar zmatrix como administrador.
  Para no iniciarlo: `"sensores": { "lhm": { "iniciar": false } }`.
- `node zmatrix.js sensores` imprime lo que está leyendo.
- Si un valor sale mal (por ejemplo, el ventilador de CPU toma otro ventilador): `node zmatrix.js sensores --lista`
  muestra todos los sensores; copia parte del nombre en el diseño:
  `"sensores": { "origen": "auto", "mapa": { "cpuFan": "Pump Fan", "gpuTemp": "GPU Hot Spot" } }`

Bomba (1.4): se detecta por nombre (pump/AIO). Si la placa solo dice «Fan #1…#7», se toma el ventilador de la placa más rápido por encima de 1800 RPM. Si adivina mal, elígela en Ajustes → Sensores.

## Reconexión automática

Si el LCD se pierde (suspensión de la PC, cable, MasterCenter abierto), el motor no se detiene:
avisa `[usb] Se perdio el LCD... Reconectando`, deja de dibujar mientras tanto y, al volver, repite
la secuencia de arranque (brillo/ángulo + `05 01`) como MasterCenter. Al iniciar sin LCD, lo espera.

## Para la app (motor 1.0)

El motor corre en **su propio proceso** (`servicio.js`) y la app lo controla con `cliente.js`:

    const { ClienteMotor } = require('./cliente');
    const m = new ClienteMotor();
    m.on('cuadro', (jpeg) => { /* vista previa */ });
    m.on('estado', (usb, motivo) => { /* conectando | conectado | esperando | reconectando | cerrado */ });
    m.on('stats', (s) => { /* fps, kb, desviacion, ahorro (modo juego) */ });
    await m.iniciar(diseno, { baseDir: carpetaDelProyecto });
    m.diseno(disenoEditado);           // cada cambio del editor; mover elementos no reinicia el video
    const cajas = await m.limites();   // rectángulo de cada elemento, para seleccionar y arrastrar
    m.lcd(false);                      // libera el LCD (vuelve a su logo); la vista previa sigue
    await m.detener();

Entradas para funciones futuras (el audio de la PC, por ejemplo):
- `m.datos({ audioGraves: 40 })`: datos propios que cualquier arco, barra o valor usa como `"metrica"`.
- Fondo `{ "tipo": "externo" }` + `m.cuadroExterno(rgba)`: la app dibuja (p. ej. un visualizador) y el motor lo usa de fondo.

Cada diseño lleva `"version": 1`. Los diseños sin versión se leen como versión 1; si el formato cambia,
el motor los convertirá al abrirlos.

## Qué está verificado y qué no

Verificado en pruebas automáticas: el protocolo genera exactamente los mismos bytes que MasterCenter (frames y comandos de tus capturas),
el render de video/GIF/imagen, los elementos activables, la recarga en caliente y que cada frame es un JPEG baseline de 480x480.

Verificado en tu LCD (v0.2): 15, 24 y 30 fps sostenidos, calidad hasta 100, recarga en caliente y regreso al logo al detener.

**Verificado con tus datos:** el lector de LibreHardwareMonitor contra un servidor que reproduce tus 407 sensores. Falta confirmarlo con LHM corriendo de verdad (`node zmatrix.js sensores`).

## Archivos

    zmatrix.js       línea de comandos        motor.js      render, fondos, elementos, bucle
    protocolo.js     paquetes del LCD         usb.js        conexión USB con reconexión automática
    sensores.js      CPU/RAM/LHM/simulado     fps.js        FPS de juegos (PresentMon)
    particulas.js    animaciones procedurales servicio.js   motor en proceso aparte (para la app)
    cliente.js       control del servicio     lhm.js        arranque automático de LibreHardwareMonitor
    optimizar.js     copias 480x480 de videos  Zmatrix LCD.bat  el LCD sin el editor
    musica.js        visualizaciones de musica
    test\           pruebas (capturas reales, USB simulado, LHM simulado...)
