// Qué se puede editar de cada elemento y cómo. Agregar un widget nuevo = describirlo aquí.

export const METRICAS = [
  ['cpuUsage', 'Uso de CPU', '%'], ['cpuTemp', 'Temperatura CPU', '°C'], ['cpuPower', 'Potencia CPU', 'W'], ['cpuFreq', 'Frecuencia CPU', 'GHz'],
  ['gpuUsage', 'Uso de GPU', '%'], ['gpuTemp', 'Temperatura GPU', '°C'], ['gpuPower', 'Potencia GPU', 'W'],
  ['ramUsage', 'Uso de RAM', '%'], ['vramUsage', 'Uso de VRAM', '%'],
  ['cpuFan', 'Ventilador CPU', 'RPM'], ['pumpFan', 'Bomba', 'RPM'], ['gpuFan', 'Ventilador GPU', 'RPM'],
  ['fps', 'FPS del juego', 'FPS'], ['netDown', 'Descarga', 'MB/s'], ['netUp', 'Subida', 'MB/s'],
  ['musica', 'Nivel de música', '%'], ['cancionProgreso', 'Avance de la canción', '%'],
  ['sesionFps', 'Partida: FPS promedio', ''], ['sesionFpsMin', 'Partida: FPS mínimo', ''], ['sesionCpuMax', 'Partida: CPU máx.', '°C'],
  ['sesionGpuMax', 'Partida: GPU máx.', '°C'], ['sesionMinutos', 'Partida: minutos', 'min'],
  ['climaTemp', 'Clima: temperatura', '°C'], ['climaSensacion', 'Clima: sensación', '°C'], ['climaHumedad', 'Clima: humedad', '%'],
  ['climaViento', 'Clima: viento', 'km/h'], ['climaMax', 'Clima: máxima de hoy', '°C'], ['climaMin', 'Clima: mínima de hoy', '°C'], ['climaLluvia', 'Clima: prob. de lluvia', '%'],
];
export const etiquetaMetrica = (k) => (METRICAS.find((m) => m[0] === k) || [k, k])[1];

export const TIPOS = {
  hora: 'Hora', valor: 'Valor', arco: 'Arco', barra: 'Barra', texto: 'Texto', forma: 'Panel', linea: 'Línea',
  particulas: 'Partículas', musica: 'Música', icono: 'Icono', imagen: 'Imagen', grafica: 'Gráfica', cancion: 'Canción', portada: 'Portada', clima: 'Clima',
  escena: 'Clima animado', analogico: 'Reloj analógico',
  metrica: 'Métrica (antigua)',
};

export const F = 'Saira-Bold'; // fuente de los elementos nuevos cuando el diseño no tiene una propia
// Elementos nuevos: aparecen al centro con valores que ya se ven bien
export const NUEVOS = {
  // un ventilador que gira mas rapido cuanto mas rapido va el ventilador del CPU
  icono: () => ({ tipo: 'icono', icono: 'ventilador', x: 240, y: 240, tam: 72, color: '#E8EAED', color2: '#C6FF3D', grosor: 6, animacion: 'girar', metrica: 'cpuFan', min: 0, max: 2000, velocidad: 2 }),
  hora: () => ({ tipo: 'hora', formato: 'h:mm', x: 240, y: 266, tam: 72, color: '#ffffff' }),
  valor: () => ({ tipo: 'valor', metrica: 'cpuTemp', sufijo: '°C', x: 240, y: 260, tam: 48, color: '#ffffff' }),
  arco: () => ({ tipo: 'arco', metrica: 'cpuUsage', x: 240, y: 240, radio: 80, grosor: 12, inicio: 135, fin: 405, colorFondo: 'rgba(255,255,255,0.12)', color: '#C6FF3D', extremos: 'round' }),
  barra: () => ({ tipo: 'barra', metrica: 'ramUsage', x: 90, y: 236, ancho: 300, alto: 8, colorFondo: 'rgba(255,255,255,0.12)', color: '#C6FF3D' }),
  texto: () => ({ tipo: 'texto', texto: 'TEXTO', x: 240, y: 250, tam: 32, color: '#ffffff' }),
  forma: () => ({ tipo: 'forma', x: 140, y: 170, ancho: 200, alto: 140, esquinas: { tipo: 'corte', tam: 14 }, relleno: '#0c0e12', opacidad: 0.6, desenfoque: 12, borde: { color: '#ffffff', ancho: 1.2, opacidad: 0.22 } }),
  linea: () => ({ tipo: 'linea', x1: 140, y1: 240, x2: 340, y2: 240, color: '#ffffff', ancho: 2, opacidad: 0.5 }),
  musica: () => ({ tipo: 'musica', estilo: 'barras', x: 40, y: 300, ancho: 400, alto: 140, barras: 32, separacion: 3, colores: ['#C6FF3D', '#3DE8FF'], redondeo: true, picos: true, sensibilidad: 1 }),
  particulas: () => ({ tipo: 'particulas', estilo: 'constelacion', cantidad: 45, colores: ['#C6FF3D', '#3DE8FF'], velocidad: 1 }),
  imagen: (ruta) => ({ tipo: 'imagen', ruta, x: 240, y: 240, ancho: 160, alto: 160 }),
  // historial del uso de CPU del ultimo minuto
  grafica: () => ({ tipo: 'grafica', metrica: 'cpuUsage', x: 60, y: 180, ancho: 360, alto: 120, duracion: 60, estilo: 'area', color: '#C6FF3D', grosor: 2.5, colorFondo: 'rgba(255,255,255,0.04)', rejilla: true, redondeo: 10 }),
  // titulo de la cancion que suena; si no cabe en "ancho", se desplaza
  cancion: () => ({ tipo: 'cancion', formato: '{titulo}', x: 240, y: 250, tam: 30, color: '#ffffff', ancho: 360, textoVacio: '' }),
  portada: () => ({ tipo: 'portada', x: 240, y: 200, tam: 140, redondeo: 14 }),
  // icono del clima actual (la ciudad se elige en Ajustes)
  clima: () => ({ tipo: 'clima', x: 240, y: 200, tam: 140, color: '#ffffff', color2: '#FFC23D' }),
  // fondo animado con el tiempo que hace (lluvia, sol, neblina, nubes...): va al fondo, a pantalla completa
  escena: () => ({ tipo: 'escena', condicion: 'auto', dia: 'auto', velocidad: 1, x: 0, y: 0, ancho: 480, alto: 480 }),
  // reloj de manecillas tipo smartwatch
  analogico: () => ({ tipo: 'analogico', estilo: 'clasico', x: 240, y: 240, tam: 360, color: '#ffffff', color2: '#C6FF3D', segundero: true }),
};

export const PALETA = [
  ['hora', '12:00', 'Hora'], ['valor', '42', 'Valor'], ['arco', '◔', 'Arco'], ['barra', '▬', 'Barra'], ['texto', 'Aa', 'Texto'],
  ['forma', '▢', 'Panel'], ['linea', '—', 'Línea'], ['particulas', '✦', 'Partículas'], ['musica', '♫', 'Música'], ['icono', '✺', 'Icono'], ['imagen', '▣', 'Imagen'],
  ['grafica', '📈', 'Gráfica'], ['cancion', '♪', 'Canción'], ['portada', '◫', 'Portada'], ['clima', '☀', 'Clima'],
  ['escena', '🌦', 'Clima animado'], ['analogico', '🕘', 'Reloj analógico'],
];

export function nombreCapa(e) {
  if (e.nombre) return e.nombre;
  const dato = e.sensor ? e.sensor.split('>').pop().trim() : e.metrica ? etiquetaMetrica(e.metrica) : '';
  switch (e.tipo) {
    case 'hora': return 'Hora · ' + (e.formato || 'h:mm');
    case 'texto': return '«' + (e.texto || '') + '»';
    case 'valor': case 'arco': case 'barra': return (TIPOS[e.tipo]) + ' · ' + dato;
    case 'forma': return 'Panel ' + Math.round(e.ancho || 0) + '×' + Math.round(e.alto || 0) + (e.video ? ' · video' : e.imagen ? ' · imagen' : '');
    case 'particulas': return 'Partículas · ' + (e.estilo || 'constelacion');
    case 'musica': return 'Música · ' + ({ barras: 'barras', onda: 'osciloscopio', circular: 'circular', tunel: 'túnel', led: 'LED', fuego: 'fuego', anillos: 'anillos', espiral: 'espiral', montanas: 'montañas', synthwave: 'synthwave', puntos: 'puntos', plasma: 'plasma', aurora: 'aurora' }[e.estilo || 'barras'] || e.estilo);
    case 'imagen': return 'Imagen · ' + String(e.ruta || '').split(/[\\/]/).pop();
    case 'icono': return 'Icono · ' + (e.icono || 'ventilador') + (e.animacion && e.animacion !== 'ninguna' ? ' (' + e.animacion + ')' : '');
    case 'grafica': return 'Gráfica · ' + (dato || 'CPU');
    case 'cancion': return 'Canción · ' + String(e.formato || '{titulo}').replace(/\{titulo\}/g, 'título').replace(/\{artista\}/g, 'artista').replace(/\{album\}/g, 'álbum').replace(/\{app\}/g, 'app');
    case 'portada': return 'Portada del álbum';
    case 'clima': return e.mostrar === 'texto' ? 'Clima · descripción' : 'Clima · icono';
    case 'escena': return 'Clima animado · ' + (!e.condicion || e.condicion === 'auto' ? 'el tiempo real' : (CONDICIONES_ESCENA.find((c) => c[0] === e.condicion) || [0, e.condicion])[1]);
    case 'analogico': return 'Reloj analógico · ' + ((ESTILOS_ANALOGICO.find((c) => c[0] === (e.estilo || 'clasico')) || [0, e.estilo])[1]);
    default: return TIPOS[e.tipo] || e.tipo;
  }
}

const CONDICIONES_ESCENA = [['auto', 'El tiempo real (Ajustes → Clima)'], ['sol', 'Despejado'], ['parcial', 'Parcialmente nublado'], ['nube', 'Nublado'],
  ['niebla', 'Neblina'], ['llovizna', 'Llovizna'], ['lluvia', 'Lluvia'], ['nieve', 'Nieve'], ['tormenta', 'Tormenta']];
const ESTILOS_ANALOGICO = [['clasico', 'Clásico'], ['deportivo', 'Deportivo'], ['minimal', 'Minimalista'], ['neon', 'Neón'], ['cronografo', 'Cronógrafo'], ['lujo', 'Lujo (romanos)']];

// Campos: num, texto, color, select, fuente, bool, dato, esquinas, visibilidad, rango
const pos = [{ c: 'num', k: 'x', etq: 'X', paso: 0.5 }, { c: 'num', k: 'y', etq: 'Y', paso: 0.5 }];
const alinear = { c: 'select', k: 'alinear', etq: 'Alinear', ancho: true, opciones: [['center', 'Centro'], ['left', 'Izquierda'], ['right', 'Derecha']], def: 'center' };
const halo = [{ c: 'bool', k: 'brillo', etq: 'Halo luminoso', siActivo: { color: 'rgba(255,255,255,0.45)', radio: 10 } },
  { c: 'color', k: 'brillo.color', etq: 'Color del halo', si: 'brillo' }, { c: 'num', k: 'brillo.radio', etq: 'Radio del halo', si: 'brillo', min: 0, max: 40 }];
const peso = { c: 'select', k: 'peso', etq: 'Grosor', ancho: true, numSiPuede: true, opciones: [['', 'Del diseño'], [400, 'Normal'], [700, 'Negrita'], [900, 'Extra negrita']] };
const suave = { c: 'num', k: 'suave', etq: 'Transición (s)', paso: 0.05, min: 0, max: 3, def: 0.35, ancho: true };

// Al cambiar de estilo: circular se ubica por su centro, los demas por su esquina; cada uno con un tamano util
const CENTRADOS = new Set(['circular', 'anillos', 'espiral']); // se ubican por su centro
function cambioEstiloMusica(e, viejo, l, L = { ancho: 480, alto: 480 }) {
  const caja = l || { x: e.x || 0, y: e.y || 0, ancho: e.ancho || 400, alto: e.alto || 140 };
  const cx = caja.x + caja.ancho / 2, cy = caja.y + caja.alto / 2;
  if (CENTRADOS.has(e.estilo)) {
    if (!CENTRADOS.has(viejo)) { e.x = Math.round(cx); e.y = Math.round(cy); }
    if (e.estilo === 'circular') { e.radio = Math.min(e.radio || 70, 150); e.largo = e.largo || 80; e.barras = Math.max(e.barras || 0, 64); }
    else e.radio = e.estilo === 'anillos' ? 220 : 200;
    if (viejo === 'tunel') { e.x = L.ancho / 2; e.y = L.alto / 2; }
  } else if (['tunel', 'synthwave', 'plasma'].includes(e.estilo)) { e.x = 0; e.y = 0; e.ancho = L.ancho; e.alto = L.alto; }
  else if (e.estilo === 'aurora' || e.estilo === 'montanas') { e.x = 0; e.ancho = L.ancho; e.alto = Math.round(L.alto * (e.estilo === 'aurora' ? 0.71 : 0.667)); e.y = e.estilo === 'aurora' ? 0 : L.alto - e.alto; }
  else {
    const venia = CENTRADOS.has(viejo) || ['tunel', 'synthwave', 'plasma', 'aurora', 'montanas'].includes(viejo);
    if (venia || !e.ancho) { e.ancho = e.estilo === 'fuego' ? L.ancho : e.estilo === 'puntos' ? 420 : 400; e.alto = e.estilo === 'fuego' ? 280 : e.estilo === 'led' || e.estilo === 'puntos' ? 220 : 140; }
    if (venia) { e.x = Math.round(Math.max(0, Math.min(L.ancho - e.ancho, cx - e.ancho / 2))); e.y = Math.round(Math.max(0, Math.min(L.alto - e.alto, cy - e.alto / 2))); }
    if (e.estilo === 'barras' && e.barras > 128) e.barras = 32;
    if (e.estilo === 'led' && (e.barras || 0) > 64) e.barras = 16;
  }
}

export const ESQUEMA = {
  hora: [
    ['Formato', [{ c: 'select', k: 'formato', etq: 'Formato', ancho: true, libre: true, opciones: [['h:mm', '6:20'], ['hh:mm', '06:20'], ['HH:mm', '18:20 (24 h)'], ['h:mm A', '6:20 PM'], ['h:mm:ss', '6:20:15'], ['A', 'PM'], ['ddd DD MMM', 'Sáb 05 Dic'], ['MMM DD', 'Dic 05'], ['DD/MM/YYYY', '05/12/2026']] },
      { c: 'select', k: 'idioma', etq: 'Idioma', opciones: [['es', 'Español'], ['en', 'Inglés']], def: 'en' }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 6, max: 300 }, alinear]],
    ['Estilo', [{ c: 'fuente', k: 'fuente' }, peso, { c: 'color', k: 'color', etq: 'Color' }, ...halo]],
  ],
  texto: [
    ['Texto', [{ c: 'texto', k: 'texto', etq: 'Texto', ancho: true }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 6, max: 300 }, alinear]],
    ['Estilo', [{ c: 'fuente', k: 'fuente' }, peso, { c: 'color', k: 'color', etq: 'Color' }, ...halo]],
  ],
  valor: [
    ['Dato', [{ c: 'dato' }, { c: 'texto', k: 'sufijo', etq: 'Unidad' }, { c: 'num', k: 'decimales', etq: 'Decimales', min: 0, max: 3 }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 6, max: 300 }, { c: 'num', k: 'tamSufijo', etq: 'Unidad', min: 0, max: 300 },
      { c: 'num', k: 'separacion', etq: 'Espacio', min: 0, max: 60 }, { c: 'num', k: 'anchoMax', etq: 'Máx.', min: 0, max: 480 }, alinear]],
    ['Estilo', [{ c: 'fuente', k: 'fuente' }, peso, { c: 'color', k: 'color', etq: 'Color' }, { c: 'color', k: 'colorSufijo', etq: 'Color unidad' }, ...halo]],
    ['Animación', [suave]],
    ['Color según el valor', [{ c: 'umbrales', k: 'coloresValor' }]],
  ],
  arco: [
    ['Dato', [{ c: 'dato' }, { c: 'rango' }]],
    ['Geometría', [...pos, { c: 'num', k: 'radio', etq: 'Radio', min: 2, max: 240 }, { c: 'num', k: 'grosor', etq: 'Grosor', paso: 0.5, min: 1, max: 120 },
      { c: 'num', k: 'inicio', etq: 'Inicio °', min: -720, max: 720 }, { c: 'num', k: 'fin', etq: 'Fin °', min: -720, max: 720 },
      { c: 'select', k: 'extremos', etq: 'Extremos', opciones: [['butt', 'Rectos'], ['round', 'Redondos']], def: 'butt' }]],
    ['Estilo', [{ c: 'color', k: 'color', etq: 'Relleno', degradado: true }, { c: 'color', k: 'colorFondo', etq: 'Pista', opcional: true }, ...halo]],
    ['Animación', [suave]],
    ['Color según el valor', [{ c: 'umbrales', k: 'coloresValor' }]],
  ],
  barra: [
    ['Dato', [{ c: 'dato' }, { c: 'rango' }]],
    ['Geometría', [...pos, { c: 'num', k: 'ancho', etq: 'Ancho', min: 1, max: 480 }, { c: 'num', k: 'alto', etq: 'Alto', paso: 0.5, min: 1, max: 480 }, { c: 'num', k: 'redondeo', etq: 'Redondeo', min: 0, max: 240 }]],
    ['Estilo', [{ c: 'color', k: 'color', etq: 'Relleno', degradado: true }, { c: 'color', k: 'colorFondo', etq: 'Pista', opcional: true }, ...halo]],
    ['Animación', [suave]],
    ['Color según el valor', [{ c: 'umbrales', k: 'coloresValor' }]],
  ],
  forma: [
    ['Geometría', [...pos, { c: 'num', k: 'ancho', etq: 'Ancho', min: 1, max: 480 }, { c: 'num', k: 'alto', etq: 'Alto', min: 1, max: 480 }]],
    ['Esquinas', [{ c: 'esquinas' }]],
    ['Relleno', [{ c: 'color', k: 'relleno', etq: 'Color', degradado: true, opcional: true }, { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 },
      { c: 'num', k: 'desenfoque', etq: 'Cristal (px)', min: 0, max: 40, def: 0 }]],
    ['Imagen o video dentro', [{ c: 'medioForma' },
      { c: 'select', k: 'ajusteMedio', etq: 'Ajuste', ancho: true, opciones: [['cover', 'Llenar (recorta)'], ['contain', 'Completo'], ['estirar', 'Estirar']], def: 'cover', si: (e) => !!(e.imagen || e.video) },
      { c: 'pct', k: 'opacidadMedio', etq: 'Opacidad', def: 1, si: (e) => !!(e.imagen || e.video) }]],
    ['Borde', [{ c: 'bool', k: 'borde', etq: 'Borde', siActivo: { color: '#ffffff', ancho: 1, opacidad: 0.25 } }, { c: 'color', k: 'borde.color', etq: 'Color', si: 'borde' },
      { c: 'num', k: 'borde.ancho', etq: 'Grosor', paso: 0.5, min: 0, max: 20, si: 'borde' }, { c: 'pct', k: 'borde.opacidad', etq: 'Opacidad', def: 1, si: 'borde' }]],
  ],
  linea: [
    ['Puntos', [{ c: 'num', k: 'x1', etq: 'X1', paso: 0.5 }, { c: 'num', k: 'y1', etq: 'Y1', paso: 0.5 }, { c: 'num', k: 'x2', etq: 'X2', paso: 0.5 }, { c: 'num', k: 'y2', etq: 'Y2', paso: 0.5 }]],
    ['Estilo', [{ c: 'color', k: 'color', etq: 'Color', degradado: true }, { c: 'num', k: 'ancho', etq: 'Grosor', paso: 0.5, min: 0.5, max: 40 },
      { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 }]],
  ],
  musica: [
    ['Visualización', [{ c: 'select', k: 'estilo', etq: 'Estilo', ancho: true, alCambiar: cambioEstiloMusica,
      opciones: [['barras', 'Barras (espectro)'], ['led', 'Ecualizador LED'], ['onda', 'Osciloscopio'], ['circular', 'Circular'], ['anillos', 'Anillos con el bombo'], ['espiral', 'Espiral'], ['fuego', 'Fuego'], ['montanas', 'Montañas (historial)'], ['synthwave', 'Synthwave retro'], ['puntos', 'Matriz de puntos'], ['plasma', 'Plasma'], ['aurora', 'Aurora'], ['tunel', 'Túnel psicodélico']] },
      { c: 'num', k: 'sensibilidad', etq: 'Sensibilidad', paso: 0.1, min: 0.1, max: 4, def: 1 },
      { c: 'num', k: 'caida', etq: 'Caída', paso: 0.5, min: 0.5, max: 20, def: 5 },
      { c: 'nota', txt: 'Reacciona a lo que suena en la PC (Spotify, YouTube, juegos…). Sin sonido se mueve muy suave.' }]],
    ['Forma', [
      { c: 'num', k: 'barras', etq: 'Barras', min: 2, max: 128, def: 32, si: (e) => !e.estilo || e.estilo === 'barras' },
      { c: 'num', k: 'barras', etq: 'Columnas', min: 4, max: 64, def: 16, si: (e) => e.estilo === 'led' },
      { c: 'num', k: 'segmentos', etq: 'Segmentos', min: 4, max: 40, def: 14, si: (e) => e.estilo === 'led' },
      { c: 'num', k: 'barras', etq: 'Columnas', min: 4, max: 64, def: 24, si: (e) => e.estilo === 'puntos' },
      { c: 'num', k: 'segmentos', etq: 'Filas', min: 4, max: 40, def: 12, si: (e) => e.estilo === 'puntos' },
      { c: 'num', k: 'filas', etq: 'Líneas', min: 6, max: 48, def: 22, si: (e) => e.estilo === 'montanas' },
      { c: 'num', k: 'barras', etq: 'Llamas', min: 8, max: 96, def: 48, si: (e) => e.estilo === 'fuego' },
      { c: 'num', k: 'brazos', etq: 'Brazos', min: 1, max: 8, def: 3, si: (e) => e.estilo === 'espiral' },
      { c: 'num', k: 'barras', etq: 'Rayos', min: 8, max: 180, def: 64, si: (e) => e.estilo === 'circular' },
      { c: 'num', k: 'separacion', etq: 'Espacio', min: 0, max: 20, def: 2, si: (e) => !e.estilo || e.estilo === 'barras' || e.estilo === 'led' },
      { c: 'bool', k: 'espejo', etq: 'Espejo (crece arriba y abajo)', si: (e) => !e.estilo || e.estilo === 'barras' },
      { c: 'bool', k: 'redondeo', etq: 'Puntas redondas', si: (e) => !e.estilo || e.estilo === 'barras' },
      { c: 'bool', k: 'picos', etq: 'Picos que caen', def: true, si: (e) => !e.estilo || e.estilo === 'barras' },
      { c: 'num', k: 'radio', etq: 'Radio', min: 10, max: 230, def: 70, si: (e) => e.estilo === 'circular' },
      { c: 'num', k: 'radio', etq: 'Radio', min: 20, max: 340, def: 220, si: (e) => e.estilo === 'anillos' || e.estilo === 'espiral' },
      { c: 'num', k: 'largo', etq: 'Largo', min: 5, max: 230, def: 80, si: (e) => e.estilo === 'circular' },
      { c: 'bool', k: 'centro', etq: 'Centro que late', def: true, si: (e) => e.estilo === 'circular' },
      { c: 'num', k: 'grosor', etq: 'Grosor', paso: 0.5, min: 0.5, max: 20, si: (e) => ['onda', 'circular', 'tunel', 'anillos', 'montanas'].includes(e.estilo) },
      { c: 'num', k: 'velocidad', etq: 'Velocidad', paso: 0.1, min: 0, max: 4, def: 1, si: (e) => ['circular', 'tunel', 'synthwave', 'plasma', 'aurora'].includes(e.estilo) },
      { c: 'num', k: 'estela', etq: 'Estela', paso: 0.02, min: 0.5, max: 0.97, def: 0.84, si: (e) => e.estilo === 'tunel' },
      { c: 'num', k: 'estela', etq: 'Altura llama', paso: 0.02, min: 0.5, max: 0.97, def: 0.88, si: (e) => e.estilo === 'fuego' }]],
    ['Color', [
      { c: 'bool', k: 'arcoiris', etq: 'Arcoíris que cambia', def: false, si: (e) => e.estilo === 'circular' || e.estilo === 'anillos' },
      { c: 'bool', k: 'arcoiris', etq: 'Arcoíris que cambia', def: true, si: (e) => e.estilo === 'espiral' },
      { c: 'bool', k: 'arcoiris', etq: 'Arcoíris que cambia', def: true, si: (e) => e.estilo === 'tunel' },
      { c: 'colores', k: 'colores' },
      { c: 'num', k: 'brillo', etq: 'Brillo', min: 0, max: 40, def: 8, si: (e) => !['tunel', 'fuego', 'espiral', 'montanas', 'synthwave', 'puntos', 'plasma', 'aurora'].includes(e.estilo) },
      { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 }]],
    ['Posición', [
      { c: 'num', k: 'x', etq: 'Centro X', def: 240, si: (e) => CENTRADOS.has(e.estilo) }, { c: 'num', k: 'y', etq: 'Centro Y', def: 240, si: (e) => CENTRADOS.has(e.estilo) },
      { c: 'num', k: 'x', etq: 'X', def: 0, si: (e) => !CENTRADOS.has(e.estilo) }, { c: 'num', k: 'y', etq: 'Y', def: 0, si: (e) => !CENTRADOS.has(e.estilo) },
      { c: 'num', k: 'ancho', etq: 'Ancho', min: 10, max: 480, si: (e) => !CENTRADOS.has(e.estilo) }, { c: 'num', k: 'alto', etq: 'Alto', min: 10, max: 480, si: (e) => !CENTRADOS.has(e.estilo) }]],
  ],
  particulas: [
    ['Animación', [{ c: 'select', k: 'estilo', etq: 'Estilo', ancho: true, opciones: [['constelacion', 'Constelación'], ['brasas', 'Brasas'], ['geometria', 'Geometría'], ['ondas', 'Ondas'], ['estrellas', 'Estrellas (hiperespacio)'], ['matrix', 'Matrix'], ['burbujas', 'Burbujas'], ['nieve', 'Nieve'], ['lluvia', 'Lluvia'], ['luciernagas', 'Luciérnagas'], ['humo', 'Humo'], ['galaxia', 'Galaxia'], ['circuito', 'Circuito'], ['hexagonos', 'Hexágonos']] },
      { c: 'num', k: 'cantidad', etq: 'Cantidad', min: 1, max: 300 }, { c: 'num', k: 'velocidad', etq: 'Velocidad', paso: 0.1, min: 0, max: 5, def: 1 },
      { c: 'num', k: 'distancia', etq: 'Distancia', min: 10, max: 300, si: (e) => e.estilo === 'constelacion' || !e.estilo },
      { c: 'num', k: 'tamLetra', etq: 'Tam. letra', min: 6, max: 40, def: 14, si: (e) => e.estilo === 'matrix' },
      { c: 'num', k: 'tamLetra', etq: 'Tam. celda', min: 8, max: 80, def: 26, si: (e) => e.estilo === 'hexagonos' },
      { c: 'num', k: 'brazos', etq: 'Brazos', min: 1, max: 8, def: 3, si: (e) => e.estilo === 'galaxia' }, { c: 'num', k: 'semilla', etq: 'Semilla', min: 0, max: 99999 }]],
    ['Colores', [{ c: 'colores', k: 'colores' }]],
    ['Área', [{ c: 'num', k: 'x', etq: 'X', def: 0 }, { c: 'num', k: 'y', etq: 'Y', def: 0 }, { c: 'num', k: 'ancho', etq: 'Ancho', def: 480 }, { c: 'num', k: 'alto', etq: 'Alto', def: 480 }]],
  ],
  icono: [
    ['Icono', [{ c: 'icono', k: 'icono' }]],
    ['Animación', [{ c: 'select', k: 'animacion', etq: 'Animación', ancho: true, opciones: [['ninguna', 'Quieto'], ['girar', 'Girar'], ['latir', 'Latir'], ['llenar', 'Llenar con el dato'], ['parpadear', 'Parpadear']] },
      { c: 'num', k: 'velocidad', etq: 'Velocidad', paso: 0.1, min: 0, max: 10, def: 1, si: (e) => ['girar', 'latir', 'parpadear'].includes(e.animacion) },
      { c: 'nota', txt: 'Con un dato, gira más rápido, late más o se llena más cuanto más alto esté entre Mín y Máx (p. ej. un ventilador entre 0 y 2000 RPM). Con «Nivel de música» late con la música.', si: (e) => e.animacion && e.animacion !== 'ninguna' && e.animacion !== 'parpadear' }]],
    ['Dato', [{ c: 'datoOpcional', si: (e) => e.animacion && e.animacion !== 'ninguna' && e.animacion !== 'parpadear' }, { c: 'rango', si: (e) => (e.metrica || e.sensor) && e.animacion && e.animacion !== 'ninguna' && e.animacion !== 'parpadear' }]],
    ['Estilo', [{ c: 'num', k: 'x', etq: 'Centro X' }, { c: 'num', k: 'y', etq: 'Centro Y' }, { c: 'num', k: 'tam', etq: 'Tamaño', min: 8, max: 480, def: 64 },
      { c: 'num', k: 'grosor', etq: 'Grosor', paso: 0.5, min: 1, max: 20, def: 6 }, { c: 'color', k: 'color', etq: 'Color' }, { c: 'color', k: 'color2', etq: 'Acento' }, ...halo]],
    ['Color según el valor', [{ c: 'umbrales', k: 'coloresValor', si: (e) => !!(e.metrica || e.sensor) }]],
  ],
  imagen: [
    ['Archivo', [{ c: 'medio', k: 'ruta', tipoMedio: 'imagen' }]],
    ['Geometría', [...pos, { c: 'num', k: 'ancho', etq: 'Ancho', min: 1, max: 960 }, { c: 'num', k: 'alto', etq: 'Alto', min: 1, max: 960 },
      { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 }]],
  ],
  grafica: [
    ['Dato', [{ c: 'dato' }, { c: 'num', k: 'duracion', etq: 'Segundos', min: 5, max: 3600, def: 60 }, { c: 'rango' }]],
    ['Geometría', [...pos, { c: 'num', k: 'ancho', etq: 'Ancho', min: 20, max: 480 }, { c: 'num', k: 'alto', etq: 'Alto', min: 10, max: 480 }]],
    ['Estilo', [{ c: 'select', k: 'estilo', etq: 'Estilo', ancho: true, opciones: [['area', 'Área'], ['linea', 'Línea'], ['barras', 'Barras']], def: 'area' },
      { c: 'color', k: 'color', etq: 'Color', degradado: true }, { c: 'num', k: 'grosor', etq: 'Grosor', paso: 0.5, min: 0.5, max: 12, def: 2 },
      { c: 'bool', k: 'suave', etq: 'Curvas suaves', def: true }, { c: 'bool', k: 'punto', etq: 'Punto final', def: true }, ...halo]],
    ['Panel', [{ c: 'color', k: 'colorFondo', etq: 'Fondo', opcional: true }, { c: 'bool', k: 'rejilla', etq: 'Rejilla', def: false },
      { c: 'num', k: 'redondeo', etq: 'Esquinas', min: 0, max: 60, def: 8 }]],
    ['Color según el valor', [{ c: 'umbrales', k: 'coloresValor' }]],
  ],
  cancion: [
    ['Texto', [{ c: 'select', k: 'formato', etq: 'Mostrar', ancho: true, libre: true, opciones: [['{titulo}', 'Título'], ['{artista}', 'Artista'], ['{album}', 'Álbum'],
      ['{titulo} - {artista}', 'Título - Artista'], ['{artista} · {album}', 'Artista · Álbum'], ['{app}', 'App que suena']], def: '{titulo}' },
      { c: 'texto', k: 'textoVacio', etq: 'Sin música', ancho: true }, { c: 'bool', k: 'ocultarPausa', etq: 'Ocultar en pausa', def: false }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 6, max: 200 }, { c: 'num', k: 'ancho', etq: 'Ancho máx.', min: 0, max: 480 }, alinear,
      { c: 'num', k: 'velocidad', etq: 'Desplazar', paso: 0.25, min: 0.25, max: 4, def: 1, si: (e) => !!e.ancho }]],
    ['Estilo', [{ c: 'fuente', k: 'fuente' }, peso, { c: 'color', k: 'color', etq: 'Color' }, ...halo]],
  ],
  clima: [
    ['Clima', [{ c: 'select', k: 'mostrar', etq: 'Mostrar', ancho: true, opciones: [['icono', 'Icono del tiempo'], ['texto', 'Descripción (Nublado, Lluvia…)']], def: 'icono' },
      { c: 'nota', txt: 'La ciudad se elige en Ajustes → Clima. Para la temperatura usa un «Valor» con el dato «Clima: temperatura».' }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 12, max: 480 }, { c: 'select', k: 'alinear', etq: 'Alinear', opciones: [['left', 'Izq.'], ['center', 'Centro'], ['right', 'Der.']], def: 'center', si: (e) => e.mostrar === 'texto' }]],
    ['Estilo', [{ c: 'color', k: 'color', etq: 'Color' }, { c: 'color', k: 'color2', etq: 'Sol / rayo', si: (e) => e.mostrar !== 'texto' },
      { c: 'fuente', k: 'fuente', si: (e) => e.mostrar === 'texto' }, ...halo]],
  ],
  escena: [
    ['Clima', [{ c: 'select', k: 'condicion', etq: 'Mostrar', ancho: true, opciones: CONDICIONES_ESCENA, def: 'auto' },
      { c: 'select', k: 'dia', etq: 'Día / noche', ancho: true, opciones: [['auto', 'Según la hora'], ['dia', 'Siempre de día'], ['noche', 'Siempre de noche']], def: 'auto' },
      { c: 'num', k: 'velocidad', etq: 'Velocidad', paso: 0.1, min: 0, max: 4, def: 1 }, { c: 'bool', k: 'cielo', etq: 'Pintar el cielo', def: true },
      { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 },
      { c: 'nota', txt: 'Con «El tiempo real» cambia solo: lluvia si llueve, sol si está despejado, neblina, nubes, nieve o tormenta. La ciudad se elige en Ajustes → Clima. Elige una condición fija para verla mientras diseñas.' }]],
    ['Área', [{ c: 'num', k: 'x', etq: 'X', def: 0 }, { c: 'num', k: 'y', etq: 'Y', def: 0 }, { c: 'num', k: 'ancho', etq: 'Ancho', min: 20, max: 480, def: 480 }, { c: 'num', k: 'alto', etq: 'Alto', min: 20, max: 480, def: 480 }]],
  ],
  analogico: [
    ['Reloj', [{ c: 'select', k: 'estilo', etq: 'Estilo', ancho: true, opciones: ESTILOS_ANALOGICO, def: 'clasico' },
      { c: 'select', k: 'numeros', etq: 'Números', ancho: true, opciones: [['auto', 'Según el estilo'], ['ninguno', 'Ninguno'], ['cuatro', '12, 3, 6 y 9'], ['todos', 'Todos']], def: 'auto' },
      { c: 'bool', k: 'segundero', etq: 'Segundero', def: true }, { c: 'bool', k: 'barrido', etq: 'Segundero continuo', def: false, si: (e) => e.segundero !== false },
      { c: 'bool', k: 'fecha', etq: 'Fecha', def: false }, { c: 'select', k: 'idioma', etq: 'Idioma', opciones: [['es', 'Español'], ['en', 'Inglés']], def: 'es', si: (e) => !!e.fecha || e.estilo === 'cronografo' },
      { c: 'nota', txt: 'El segundero continuo se mueve suave como un smartwatch, pero envía más cuadros por segundo (usa un poco más de CPU).', si: (e) => !!e.barrido }]],
    ['Posición', [{ c: 'num', k: 'x', etq: 'Centro X', def: 240 }, { c: 'num', k: 'y', etq: 'Centro Y', def: 240 }, { c: 'num', k: 'tam', etq: 'Tamaño', min: 40, max: 480, def: 300 }]],
    ['Estilo', [{ c: 'color', k: 'color', etq: 'Color' }, { c: 'color', k: 'color2', etq: 'Acento' }, { c: 'color', k: 'colorFondo', etq: 'Carátula', opcional: true },
      { c: 'fuente', k: 'fuente' }, ...halo]],
  ],
  portada: [
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 16, max: 480 }, { c: 'num', k: 'redondeo', etq: 'Esquinas', min: 0, max: 240, def: 12 },
      { c: 'pct', k: 'opacidad', etq: 'Opacidad', def: 1 }]],
    ['Sin portada', [{ c: 'select', k: 'sinPortada', etq: 'Mostrar', ancho: true, opciones: [['nota', 'Una nota musical'], ['nada', 'Nada']], def: 'nota' }]],
    ['Estilo', [...halo]],
  ],
  metrica: [
    ['Dato', [{ c: 'dato' }]],
    ['Posición', [...pos, { c: 'num', k: 'tam', etq: 'Tamaño', min: 6, max: 300 }]],
    ['Estilo', [{ c: 'fuente', k: 'fuente' }, { c: 'color', k: 'color', etq: 'Color' }]],
  ],
};

// Propiedades del diseño (cuando no hay un elemento seleccionado)
export const ESQUEMA_DISENO = [
  ['Fondo', [{ c: 'segmentos', k: 'fondo.tipo', opciones: [['color', 'Color'], ['imagen', 'Imagen'], ['video', 'Video / GIF']] },
    { c: 'color', k: 'fondo.color', etq: 'Color', si: (d) => d.fondo.tipo === 'color' },
    { c: 'medio', k: 'fondo.ruta', tipoMedio: (d) => (d.fondo.tipo === 'imagen' ? 'imagen' : 'video'), si: (d) => d.fondo.tipo === 'imagen' || d.fondo.tipo === 'video' || d.fondo.tipo === 'gif' },
    { c: 'select', k: 'fondo.ajuste', etq: 'Ajuste', ancho: true, opciones: [['cover', 'Llenar (recorta)'], ['contain', 'Completo (franjas)'], ['estirar', 'Estirar']], def: 'cover', si: (d) => d.fondo.tipo !== 'color' },
    { c: 'recortar', si: (d) => (d.fondo.tipo === 'video' || d.fondo.tipo === 'gif') && !!d.fondo.ruta }]],
  ['Textos', [{ c: 'fuente', k: 'fuente', global: true }, { c: 'select', k: 'peso', etq: 'Grosor', ancho: true, numSiPuede: true, opciones: [['', 'Normal'], [700, 'Negrita'], [900, 'Extra negrita']] },
    { c: 'sincronizar' }]],
  ['Pantalla', [{ c: 'num', k: 'brillo', etq: 'Brillo (%)', min: 0, max: 100, paso: 5, ancho: true }, { c: 'select', k: 'angulo', etq: 'Rotación', num: true, ancho: true, opciones: [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']] }]],
  ['Fluidez', [{ c: 'select', k: 'fps', etq: 'Cuadros/s', ancho: true, def: 'auto', numSiPuede: true,
      opciones: [['auto', 'Auto (recomendado)'], [30, '30'], [24, '24'], [15, '15'], [12, '12'], [10, '10'], [5, '5'], [2, '2 (ahorro máximo)']] },
    { c: 'notaFps' }, { c: 'num', k: 'calidad', etq: 'Calidad JPEG', min: 30, max: 100, paso: 5, ancho: true }]],
  ['Modo juego', [{ c: 'bool', k: 'modoJuego.ahorro', etq: 'Ahorro al jugar', def: true }, { c: 'num', k: 'modoJuego.fps', etq: 'Fps mientras juegas', min: 1, max: 30, def: 4, ancho: true, si: (d) => !d.modoJuego || d.modoJuego.ahorro !== false }]],
];
