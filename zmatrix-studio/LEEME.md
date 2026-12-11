# Zmatrix Studio (v0.5)

Editor visual para la pantalla LCD de la MasterLiquid 360. Usa el motor `zmatrix-engine`.

## Instalar (una vez)

Las dos carpetas deben quedar juntas:

    F:\zmatriz_studio\zmatrix-engine     (el motor, ya lo tienes)
    F:\zmatriz_studio\zmatrix-studio     (esta app)

En CMD, dentro de `zmatrix-studio`:

    npm install

Descarga Electron (~100 MB, solo la primera vez) y enlaza el motor desde la carpeta de al lado:
cada parche del motor le llega a la app sin copiar nada.

## Abrir

Cierra MasterCenter. Abre **CMD como administrador** (para que arranquen LibreHardwareMonitor y PresentMon) y:

    cd /d F:\zmatriz_studio\zmatrix-studio
    npm start

Al cerrar la ventana se libera el LCD y vuelve a su logo.

## Uso diario: el LCD desde la bandeja

Doble clic en **`Zmatrix.vbs`** (en esta carpeta). Pide permisos de administrador y deja el LCD funcionando con un
icono en la bandeja de Windows (junto al reloj), **sin abrir el editor**:

- **Clic** en el icono: abre el editor.
- **Clic derecho**: cambiar el diseño del LCD, liberar el LCD (vuelve a su logo) o salir.
- Cerrar el editor **no** apaga el LCD: la ventana se destruye y libera su memoria; el LCD sigue. Si había cambios
  sin guardar, pregunta antes, y el LCD vuelve a la versión guardada.
- `Zmatrix Studio.vbs` hace lo mismo pero abre el editor de entrada. Si Zmatrix ya está en la bandeja, solo
  muestra el editor (nunca se abren dos).

- **Iniciar con Windows** (clic derecho en el icono): crea la tarea programada «Zmatrix», que arranca Zmatrix en
  la bandeja al iniciar sesión, ya como administrador y sin preguntar (10 s después de entrar, para dar tiempo al
  USB). Para activarlo, Zmatrix debe estar abierto con `Zmatrix.vbs`. Se ve y se borra también en el Programador
  de tareas de Windows.
- **Reiniciar Zmatrix**: después de instalar un parche, cierra y vuelve a abrir todo (motor incluido) para cargar
  los archivos nuevos. Si el editor estaba abierto, vuelve a abrirse.

- **Crear accesos directos**: pone «Zmatrix» en el Escritorio y «Zmatrix» y «Zmatrix Studio» en el menú Inicio,
  con el icono de la Z.
- Con «Iniciar con Windows» activado, `Zmatrix.vbs` y `Zmatrix Studio.vbs` arrancan a través de esa tarea y
  Windows ya no pide permiso cada vez.

Ninguna parte deja una consola abierta: el motor, ffmpeg y los sensores corren ocultos.
`zmatrix-engine\Zmatrix LCD.bat` sigue funcionando (solo el motor, con su consola, sin icono).

## Inicio, Editor y Ajustes

Arriba hay tres pestañas:

- **Inicio** (el dashboard): lo que muestra el LCD ahora, en vivo; si hay juego o música; la galería de diseños
  con miniaturas (clic = ponerlo en el LCD; al pasar el ratón: editar, duplicar, borrar) y el **cambio automático**:
  - Reglas **Al jugar**, **Con música** y **Por horario** (p. ej. de 22:00 a 07:00), cada una con su diseño.
    Arriba tiene más prioridad. Si ninguna se cumple, va el **diseño normal**.
  - Funciona también con el editor cerrado (solo la bandeja) y se pausa mientras estás en el Editor.
  - Elegir un diseño a mano (galería o bandeja) lo vuelve el normal.
- **Editor**: lo de siempre, más selección múltiple (ver abajo).
- **Ajustes** (valen para todos los diseños): qué cuenta como juego para los FPS (cualquier app 3D, solo
  pantalla completa, o solo una lista de .exe), qué sensor de LibreHardwareMonitor es cada dato, LHM, iniciar con
  Windows y la fluidez de la vista previa. Guardar cambios de FPS o sensores reinicia el motor (el LCD parpadea).

## Selección múltiple y capas

- **Recuadro**: arrastra desde un espacio vacío o desde el margen gris alrededor de la pantalla. Con **Ctrl o
  Shift** el recuadro empieza aunque estés sobre un elemento. Se seleccionan los que toca.
- **Ctrl o Shift + clic** suma o quita un elemento (en la pantalla o en la lista de Capas). **Ctrl+A**: todo.
- El grupo se **mueve** arrastrándolo y se **agranda o achica parejo** desde sus esquinas. Flechas, Supr y
  Ctrl+D funcionan con todo el grupo. El inspector ofrece **alinear**, **repartir** y **centrar en pantalla**.
- **Capas**: arrastra una capa arriba o abajo de otra para cambiar el orden (arriba = al frente).
- Los fondos animados a pantalla completa (partículas, túnel, anillos grandes) se eligen desde Capas para que
  no tapen los clics.

## Copiar y pegar estilo (0.6)
- **Ctrl+Shift+C** copia el estilo del elemento seleccionado (color, grosor, tamaño, fuente, brillo…).
- **Ctrl+Shift+V** lo pega en lo que tengas seleccionado (uno o varios); solo se aplican los parámetros que ese tipo de elemento entiende.
- **Ctrl+Alt+V** abre una ventana para elegir qué pegar: estilo, posición, contenido o visibilidad.
- También están los botones en la sección «Estilo» del panel derecho.

## Iconos (0.6)
En «Agregar» → **Icono** (✺). Elige el dibujo en la rejilla. Sin dato queda estático; con dato (por ejemplo RPM del ventilador) la animación sigue al sensor: girar, latir, llenar o parpadear.

## Novedades 0.10
- **Carruseles** (Inicio): elige varios diseños, cada cuántos segundos cambian y con qué transición; «Probar en el LCD». Solo uno activo; elegir un diseño a mano lo detiene.
- **Prioridades del LCD:** alerta → resumen de partida → reglas automáticas → carrusel → diseño normal. Al terminar una alerta o el resumen vuelve lo que había.
- **Ajustes → Pantalla y avisos:** transición al cambiar de diseño, alertas (límites por dato, diseño de alerta y margen), resumen al terminar de jugar, modo noche (horario y brillo), apagar la pantalla al bloquear la PC o tras N minutos sin usarla (no se apaga si juegas o suena música) y la ciudad del clima.
- **Editor:** «Color según el valor» en valores, arcos, barras, gráficas e iconos (botón «Semáforo de temperatura»); nuevo elemento **Clima**; datos de la partida y del clima.
- **Galería:** ⇪ exporta un diseño a un archivo `.zmatrix` con sus imágenes y videos; «⇩ Importar…» lo abre en otra PC.

## Novedades 0.9
- Ajustes → Bandeja de Windows → **«Leer sensores sin abrir LibreHardwareMonitor»** (activado): sin ventana ni icono de LHM. Debajo de los sensores se ve de dónde se están leyendo.
- 12 diseños nuevos con textos grandes (empiezan con «grande-»).

## Novedades 0.8
- **Ayuda:** pestaña nueva con todos los atajos de teclado y ratón del editor (también con ? o F1).
- **Color de la app:** Ajustes → «Color de la app». Elige uno sugerido o cualquiera; el texto de los botones se vuelve claro u oscuro solo.
- **Diagnóstico:** Ajustes → Acerca de → «Crear diagnóstico». Guarda un .txt en el Escritorio con versiones, pantallas (escala DPI), permisos, LCD, audio, tareas de inicio, icono de LHM y el registro. El registro completo está en `%APPDATA%\zmatrix-studio\registro\zmatrix.log` («Ver registro»).
- **Editor:**
  - Guías magnéticas: bordes y centros se pegan a la pantalla y a los otros elementos (Ctrl mientras arrastras: libre).
  - **Alt + arrastrar** deja el original y arrastra una copia.
  - **Bloquear** (Ctrl+L o el candado de la capa): no se mueve ni se elige en la pantalla.
  - **Grupos con nombre** (Ctrl+G, Ctrl+Shift+G para desagrupar): quedan juntos en las capas, se pliegan y se renombran con doble clic. Clic en la pantalla elige el grupo; doble clic, solo ese elemento.
  - Deshacer hasta 500 pasos.
- **Agregar:** Gráfica (historial), Canción (la que suena en Windows) y Portada del álbum.
- **Panel:** «Imagen o video dentro» (se recorta a la forma del panel).
- **Fondo de video:** «✂ Recortar…» para elegir el tramo que se repite.
- En el pie del editor se ve el CPU del motor y cuántos cuadros se reusaron.

## Ajustes (0.7)
- **Sensores:** al hacer clic en un campo se abre la lista completa con barra de desplazamiento y el valor actual de cada sensor (así reconoces cuál es la bomba). Escribe palabras para filtrar, por ejemplo «fans fan #6». «Automático» quita la elección. Lo que elijas aquí vale para todos los diseños.
- **Bandeja de Windows → Quitar el LCD del icono de USB:** el icono «Quitar hardware de forma segura» deja de salir por la pantalla; con memorias USB sale igual.

## Música

Agrega **Música** (♫) en «Agregar». Reacciona a lo que suena en la PC: Spotify, YouTube, juegos… sin
configurar nada en Windows. Estilos: barras, ecualizador LED, osciloscopio, circular, anillos con el bombo,
espiral, fuego y túnel psicodélico; cada uno con sus
colores, sensibilidad y forma en el inspector. El pie muestra «Música: escuchando».

- Solo se captura audio mientras el diseño del LCD tiene un elemento Música.
- Con «Mostrar si → Nivel de música > 0» cualquier elemento aparece solo cuando suena algo.
- Ejemplos listos: **musica-tunel**, **musica-barras**, **musica-led**, **musica-fuego** y **musica-anillos**.
- Partículas nuevas: estrellas (hiperespacio), Matrix, burbujas y nieve (diseños **anim-…**).

## Usar

- **Capas** (izquierda): el de más arriba se dibuja al frente. El ojo oculta o muestra. «Diseño y fondo»
  abre el fondo (color, imagen, video o GIF), brillo, rotación, fluidez y modo juego.
- **Pantalla** (centro): clic para seleccionar, arrastra para mover (el elemento va pegado al ratón: lo dibuja
  la ventana mientras lo arrastras, y el LCD lo sigue en vivo). El centro del elemento se pega al
  centro de la pantalla (mantén Alt para no pegar; Shift para mover solo en horizontal o vertical).
  Las **esquinas** de la selección cambian el tamaño: en textos, hora y valores agrandan la letra; en paneles,
  barras e imágenes el ancho y alto (Shift: proporcional); en arcos el radio.
- **Fuentes**: en «Diseño y fondo» → Textos eliges la fuente y grosor de todo el diseño; «Usar en todos los
  textos» quita las fuentes propias. Cada texto puede tener la suya («Del diseño» la vuelve a sincronizar).
- **⋯** junto al nombre: nuevo diseño, cargar desde archivo, guardar como, exportar, abrir la carpeta y borrar
  (va a `disenos\papelera`, se puede recuperar).
- **Inspector** (derecha): todas las propiedades del elemento. En «Dato» eliges una métrica o
  **cualquier sensor** de LibreHardwareMonitor (escribe parte del nombre). Arcos y barras tienen Mín/Máx.
- **Agregar** (abajo a la izquierda): hora, valor, arco, barra, texto, panel, línea, partículas, imagen.
- **En vivo en el LCD**: lo que editas se ve en la pantalla al instante. Púlsalo para liberar el LCD.
- Pie: fps reales, peso de cada cuadro, regularidad, modo juego, memoria, brillo y rotación.

Atajos: Ctrl+Z / Ctrl+Y deshacer y rehacer · Ctrl+S guardar · Ctrl+D duplicar · Supr eliminar ·
flechas mueven 1 px (Shift: 10) · Esc deselecciona.

Al **guardar** un diseño con video se crea una copia ligera del video (480×480) y el motor la usa: el pie dice
«Optimizando…» y luego «Video ligero». Para dejar el LCD funcionando **sin el editor** (mucha menos CPU), cierra
la app y abre `zmatrix-engine\Zmatrix LCD.bat`: muestra el último diseño que abriste o guardaste.

La vista previa se pausa con la ventana minimizada y baja a 5 fps cuando la ventana no está al frente (es solo
la vista previa: el LCD sigue a sus fps normales).

Los diseños se guardan en `zmatrix-engine\disenos\`. Las imágenes y videos que elijas dentro de la
carpeta del motor se guardan con ruta relativa (sigue funcionando si mueves todo).

## Pendiente (siguientes versiones)

Instalador (sin npm ni CMD) y actualizaciones automáticas,
recortador de video, relleno de imagen/video en paneles, audio de la PC.
