'use strict';
/*
 * Motor de Zmatrix: dibuja un lienzo 480x480 (fondo + elementos) y lo codifica a JPEG.
 * El fondo puede ser color, imagen, GIF o video (decodificado con ffmpeg en segundo plano).
 * Cada elemento tiene "activo": true/false (los que tienen false no se dibujan).
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { performance } = require('perf_hooks');
const { createCanvas, loadImage, GlobalFonts, ImageData } = require('@napi-rs/canvas');
const { ffmpeg } = require('./ffmpeg');
const { Medios, formatearCancion } = require('./medios');
const { Clima, describirClima, dibujarIconoClima } = require('./clima');
const { crearSensores, buscarPorNombre } = require('./sensores');
const { Sistema } = require('./particulas');
const { EscenaClima, condicionEscena } = require('./escena-clima');
const { dibujarAnalogico } = require('./reloj-analogico');
const { Visualizador } = require('./musica');
const { dibujarIcono } = require('./iconos');
const { existeOptimizada } = require('./optimizar');

const W = 480;
const H = 480;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FPS_MAX = 60;

// Espera precisa hasta un instante (performance.now). En Windows los temporizadores pueden
// despertar con varios ms de error; se duerme hasta ~3 ms antes y el resto se espera fino.
// Espera hasta el instante t. Los ultimos "fino" ms se esperan activamente (mas puntual, pero
// gasta CPU): solo vale la pena con video o animaciones; un reloj quieto no necesita esa precision.
async function esperarHasta(t, fino = 3) {
  for (;;) {
    const r = t - performance.now();
    if (r <= 0) return;
    if (r > fino + 1) await sleep(r - fino);
    else if (fino <= 0) return;
    else await new Promise((res) => setImmediate(res));
  }
}

// Lee los fps reales de un video o GIF con ffmpeg (null si no se puede saber)
function fpsDeArchivo(ruta) {
  const r = spawnSync(ffmpeg(), ['-hide_banner', '-i', ruta], { encoding: 'utf8', timeout: 10000, windowsHide: true });
  const linea = (r.stderr || '').split('\n').find((l) => /Stream.*Video:/.test(l)) || '';
  const m = linea.match(/([\d.]+) fps/) || linea.match(/([\d.]+) tbr/);
  const v = m ? parseFloat(m[1]) : NaN;
  return v > 0 && v <= 240 ? v : null;
}

/* ---------- Fuentes: todo .ttf/.otf de la carpeta "fuentes" se registra con su nombre de archivo ---------- */
function registrarFuentes(baseDir) {
  const dir = path.join(baseDir, 'fuentes');
  if (!fs.existsSync(dir)) return [];
  const ok = [];
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    const familia = path.basename(f, path.extname(f));
    if (GlobalFonts.registerFromPath(path.join(dir, f), familia)) ok.push(familia);
  }
  return ok;
}

/* ---------- Lector de video/GIF: ffmpeg -> pipe de pixeles RGBA 480x480 ---------- */
class LectorVideo {
  // ancho/alto: tamano de salida (480x480 el fondo; el de la forma si el video va dentro de un panel)
  // inicio: segundo donde empieza (sin copia optimizada; la copia ya viene recortada)
  constructor({ ruta, fps, ajuste = 'cover', recorte = null, ancho = W, alto = H, inicio = 0 }) {
    this.ruta = ruta;
    this.fps = fps;
    this.ajuste = ajuste;
    this.recorte = recorte;
    this.w = Math.max(2, Math.round(ancho));
    this.h = Math.max(2, Math.round(alto));
    this.inicio = inicio;
    this.bytesCuadro = this.w * this.h * 4;
    this.trozos = [];
    this.bytes = 0;
    this.error = '';
    this.vivo = false;
  }

  filtro() {
    const f = [];
    if (this.recorte) {
      const { x = 0, y = 0, ancho, alto } = this.recorte;
      f.push(`crop=${ancho}:${alto}:${x}:${y}`);
    }
    // fps null = cadencia original del archivo, sin quitar ni repetir cuadros
    if (this.fps) f.push(`fps=${this.fps}`);
    const w = this.w, h = this.h;
    if (this.ajuste === 'estirar') f.push(`scale=${w}:${h}`);
    else if (this.ajuste === 'contain') f.push(`scale=${w}:${h}:force_original_aspect_ratio=decrease`, `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:black@0`);
    else f.push(`scale=${w}:${h}:force_original_aspect_ratio=increase`, `crop=${w}:${h}`);
    f.push('format=rgba');
    return f.join(',');
  }

  iniciar() {
    // -stream_loop -1: repite sin fin (bucle). Admite mp4, mkv, webm, gif, etc.
    const args = ['-hide_banner', '-loglevel', 'error', '-stream_loop', '-1', ...(this.inicio > 0 ? ['-ss', String(this.inicio)] : []), '-i', this.ruta, '-an', '-vf', this.filtro(), '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'];
    this.proc = spawn(ffmpeg(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); // sin ventana de consola
    this.vivo = true;
    this.proc.stdout.on('data', (d) => {
      this.trozos.push(d);
      this.bytes += d.length;
      if (this.bytes > this.bytesCuadro * 4) this.proc.stdout.pause(); // contrapresion
    });
    this.proc.stderr.on('data', (d) => { this.error += d.toString(); });
    this.proc.on('exit', () => { this.vivo = false; });
    this.proc.on('error', (e) => { this.error += e.message; this.vivo = false; });
  }

  // Devuelve el siguiente frame (Buffer RGBA) o null si todavia no hay uno completo
  siguiente() {
    const B = this.bytesCuadro;
    if (this.bytes < B) return null;
    const out = Buffer.allocUnsafe(B);
    let off = 0;
    while (off < B) {
      const t = this.trozos[0];
      const n = Math.min(t.length, B - off);
      t.copy(out, off, 0, n);
      off += n;
      if (n === t.length) this.trozos.shift();
      else this.trozos[0] = t.subarray(n);
    }
    this.bytes -= B;
    if (this.bytes < B * 2 && this.proc.stdout.isPaused()) this.proc.stdout.resume();
    return out;
  }

  detener() {
    if (!this.proc) return;
    if (this.vivo) this.proc.kill();
    // Una tuberia pausada con datos pendientes mantendria vivo el proceso de Node: se destruye
    this.proc.stdout.destroy();
    this.proc.stderr.destroy();
    this.trozos = [];
    this.bytes = 0;
    this.vivo = false;
  }
}

/* ---------- Formato de fecha/hora por tokens: HH hh H h mm ss A MMM DD ddd YYYY ---------- */
const NOMBRES = {
  en: { meses: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dias: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
  es: { meses: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], dias: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] },
};
const p2 = (n) => String(n).padStart(2, '0');

function formatearFecha(fmt, d, idioma = 'en') {
  const { meses: MESES, dias: DIAS } = NOMBRES[idioma] || NOMBRES.en;
  const h12 = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12;
  const mapa = {
    YYYY: d.getFullYear(), MMM: MESES[d.getMonth()], ddd: DIAS[d.getDay()],
    HH: p2(d.getHours()), hh: p2(h12), mm: p2(d.getMinutes()), ss: p2(d.getSeconds()),
    DD: p2(d.getDate()), A: d.getHours() < 12 ? 'AM' : 'PM',
    H: d.getHours(), h: h12, // sin cero a la izquierda
  };
  return fmt.replace(/YYYY|MMM|ddd|HH|hh|mm|ss|DD|A|H|h/g, (t) => mapa[t]);
}

/* ---------- Metricas disponibles ---------- */
const METRICAS = {
  cpuTemp: { etiqueta: 'CPU TEMP', unidad: '°C', dec: 0 },
  gpuTemp: { etiqueta: 'GPU TEMP', unidad: '°C', dec: 0 },
  cpuUsage: { etiqueta: 'CPU USAGE', unidad: '%', dec: 0 },
  gpuUsage: { etiqueta: 'GPU USAGE', unidad: '%', dec: 0 },
  cpuPower: { etiqueta: 'CPU POWER', unidad: 'W', dec: 0 },
  cpuFreq: { etiqueta: 'CPU FREQ', unidad: 'GHz', dec: 1 },
  ramUsage: { etiqueta: 'RAM', unidad: '%', dec: 0 },
  gpuPower: { etiqueta: 'GPU POWER', unidad: 'W', dec: 0 },
  vramUsage: { etiqueta: 'VRAM', unidad: '%', dec: 0 },
  cpuFan: { etiqueta: 'CPU FAN', unidad: 'RPM', dec: 0 },
  gpuFan: { etiqueta: 'GPU FAN', unidad: 'RPM', dec: 0 },
  pumpFan: { etiqueta: 'PUMP', unidad: 'RPM', dec: 0 },
  fps: { etiqueta: 'FPS', unidad: 'FPS', dec: 0 },
  netDown: { etiqueta: 'DOWN', unidad: 'MB/s', dec: 1 },
  netUp: { etiqueta: 'UP', unidad: 'MB/s', dec: 1 },
  cancionProgreso: { etiqueta: 'CANCION', unidad: '%', dec: 0 },
  // ultima partida (o la actual): se llenan mientras hay FPS de un juego
  sesionFps: { etiqueta: 'FPS PROM.', unidad: '', dec: 0 },
  sesionFpsMin: { etiqueta: 'FPS MIN.', unidad: '', dec: 0 },
  sesionCpuMax: { etiqueta: 'CPU MAX', unidad: '°C', dec: 0 },
  sesionGpuMax: { etiqueta: 'GPU MAX', unidad: '°C', dec: 0 },
  sesionMinutos: { etiqueta: 'MINUTOS', unidad: 'min', dec: 0 },
  // clima (Open-Meteo, ciudad elegida en Ajustes)
  climaTemp: { etiqueta: 'CLIMA', unidad: '°C', dec: 0 },
  climaSensacion: { etiqueta: 'SENSACION', unidad: '°C', dec: 0 },
  climaHumedad: { etiqueta: 'HUMEDAD', unidad: '%', dec: 0 },
  climaViento: { etiqueta: 'VIENTO', unidad: 'km/h', dec: 0 },
  climaMax: { etiqueta: 'MAX', unidad: '°C', dec: 0 },
  climaMin: { etiqueta: 'MIN', unidad: '°C', dec: 0 },
  climaLluvia: { etiqueta: 'LLUVIA', unidad: '%', dec: 0 },
};

const rad = (g) => (g * Math.PI) / 180;

// "#rrggbb" + alfa -> rgba(); otros formatos se devuelven igual
function conAlfa(color, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(color || '');
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// Contorno de una forma con un tipo de esquina distinto por esquina.
// esquinas: { "tipo": "recta"|"redonda"|"corte", "tam": 12 }  o  [sup-izq, sup-der, inf-der, inf-izq]
function trazarForma(c, x, y, w, h, esquinas) {
  const lista = Array.isArray(esquinas) ? esquinas : [esquinas, esquinas, esquinas, esquinas];
  const esq = lista.map((e) => {
    const t = (e && e.tipo) || 'recta';
    const tam = t === 'recta' ? 0 : Math.max(0, Math.min(Number((e && e.tam) || 0), w / 2, h / 2));
    return { t, tam };
  });
  const [a, b, d, e] = esq; // sup-izq, sup-der, inf-der, inf-izq
  c.beginPath();
  c.moveTo(x + a.tam, y);
  c.lineTo(x + w - b.tam, y);
  if (b.t === 'redonda') c.arcTo(x + w, y, x + w, y + b.tam, b.tam); else c.lineTo(x + w, y + b.tam);
  c.lineTo(x + w, y + h - d.tam);
  if (d.t === 'redonda') c.arcTo(x + w, y + h, x + w - d.tam, y + h, d.tam); else c.lineTo(x + w - d.tam, y + h);
  c.lineTo(x + e.tam, y + h);
  if (e.t === 'redonda') c.arcTo(x, y + h, x, y + h - e.tam, e.tam); else c.lineTo(x, y + h - e.tam);
  c.lineTo(x, y + a.tam);
  if (a.t === 'redonda') c.arcTo(x, y, x + a.tam, y, a.tam); else c.lineTo(x + a.tam, y);
  c.closePath();
}
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- Diseno: valores por defecto y version ---------- */
const VERSION_DISENO = 1;

// Convierte un diseno de cualquier version conocida al formato actual. Cuando cambie el formato,
// aqui se agrega el paso "de la version N a la N+1" y los disenos viejos siguen abriendo.
function migrarDiseno(d) {
  const v = Number(d.version) || 1; // los disenos sin version son de la version 1
  if (v > VERSION_DISENO) console.warn(`Aviso: el diseno es de una version mas nueva (${v}) que este motor (${VERSION_DISENO}).`);
  return { ...d, version: VERSION_DISENO };
}

function normalizarDiseno(d) {
  const x = {
    calidad: 50, fps: 'auto', brillo: 100, angulo: 0, sensores: {}, fondo: { tipo: 'color', color: '#000000' }, elementos: [],
    ...migrarDiseno(d || {}),
  };
  x.calidad = Math.min(100, Math.max(1, Number(x.calidad) || 50));
  // "fps": "auto" (recomendado) = los fps del propio video/GIF. Un numero fuerza una cadencia fija.
  const fps = x.fps;
  x.fps = fps === 'auto' || fps == null ? 'auto' : Math.min(FPS_MAX, Math.max(1, Number(fps) || 24));
  if (typeof fps === 'number' && fps > FPS_MAX) console.warn(`Aviso: "fps": ${fps} se limita a ${FPS_MAX}.`);
  x.brillo = Math.min(100, Math.max(0, Number(x.brillo)));
  if (!Number.isFinite(x.brillo)) x.brillo = 100;
  // forma de la pantalla (disenos para otros dispositivos). Sin "lienzo": 480x480, el LCD
  const l = x.lienzo;
  if (l) x.lienzo = { ancho: Math.round(Math.min(1920, Math.max(160, Number(l.ancho) || W))), alto: Math.round(Math.min(1920, Math.max(160, Number(l.alto) || H))) };
  x.angulo = [0, 90, 180, 270].includes(Number(x.angulo)) ? Number(x.angulo) : 0;
  if (!Array.isArray(x.elementos)) x.elementos = [];
  return x;
}

class Motor {
  /*
   * fuente: ruta a un .json (la consola) o el objeto del diseno en memoria (la app).
   * opc.baseDir: carpeta desde la que se resuelven media/, fuentes/ y herramientas/.
   * opc.datosDir: carpeta de datos del usuario (%APPDATA%\zmatrix-studio). Una ruta relativa
   *   (media/x.mp4) se busca primero ahi y luego en baseDir; las copias optimizadas van a datosDir/cache.
   */
  constructor(fuente, opc = {}) {
    if (typeof fuente === 'string') {
      this.rutaDiseno = path.resolve(fuente);
      this.baseDir = opc.baseDir ? path.resolve(opc.baseDir) : path.dirname(path.dirname(this.rutaDiseno));
    } else {
      this.rutaDiseno = null;
      this.disenoMem = fuente || {};
      this.baseDir = path.resolve(opc.baseDir || process.cwd());
    }
    this.datosDir = opc.datosDir ? path.resolve(opc.datosDir) : null;
    this.simSensores = !!opc.simSensores;
    this.simJuego = !!opc.simJuego; // pruebas: finge un juego abierto a 144 FPS
    this.esperaSensoresMs = opc.esperaSensoresMs; // cuanto espera iniciar() a los sensores reales (3 s)
    this.faltantes = [];       // medios del diseno que no existen (se dibujan en negro; la app avisa)
    this.alFaltarMedio = null; // (lista de rutas) => ... cuando cambia la lista de faltantes
    this.lector = null;
    this.ultimoFrame = null;   // ImageData del video
    this.fondoImg = null;      // canvas con la imagen de fondo ya ajustada
    this.imagenes = new Map(); // cache de imagenes de elementos
    this.datos = {};
    this.pedido = {};          // ver pedir()
    this.externos = {};        // datos que manda la app (p. ej. niveles de audio)
    this.cuadroExterno = null; // fondo "externo": la app manda los pixeles (p. ej. un visualizador)
    this.suavizados = new Map(); // valores animados por metrica
    this.estadosVis = new Map(); // desvanecido de elementos condicionales (por id o indice)
    this.sistemas = new Map();   // generadores de particulas (por id o indice)
    this.visualizadores = new Map(); // visualizaciones de musica (por id o indice)
    this.estIconos = new Map();      // estado de animacion de los iconos (giro, pulso, nivel)
    this.audio = null;               // ultimo audio recibido de la app { bandas, onda, nivel, silencio, t }
    this.formaLibre = !!opc.formaLibre; // respeta "lienzo"; el motor del LCD no: siempre es de 480x480
    this.W = W; this.H = H;
    this.cargarDiseno();
    this.ponerTamano();
  }

  // El lienzo toma la forma que pide el diseno. Devuelve true si cambio.
  ponerTamano() {
    const l = (this.formaLibre && this.diseno.lienzo) || { ancho: W, alto: H };
    if (this.canvas && l.ancho === this.W && l.alto === this.H) return false;
    this.W = l.ancho; this.H = l.alto;
    this.canvas = createCanvas(this.W, this.H);
    this.ctx = this.canvas.getContext('2d');
    this.lienzoViejo = this.lienzoNuevo = this.trans = this.jpegNegro = this.ultPx = null;
    this.sistemas.clear();
    this.visualizadores.clear();
    return true;
  }

  /* --- diseno --- */
  leerDiseno() {
    if (!this.rutaDiseno) return JSON.parse(JSON.stringify(this.disenoMem)); // copia: la app no lo comparte
    const txt = fs.readFileSync(this.rutaDiseno, 'utf8').replace(/^\uFEFF/, '');
    try { return JSON.parse(txt); } catch (e) { throw new Error(`El diseno ${this.rutaDiseno} no es JSON valido: ${e.message}`); }
  }

  cargarDiseno() {
    this.diseno = normalizarDiseno(this.leerDiseno());
    this.mtime = this.rutaDiseno ? fs.statSync(this.rutaDiseno).mtimeMs : 0;
  }

  // Aplica un diseno nuevo. Solo reinicia el fondo si el fondo o los fps cambiaron: mover un
  // elemento en el editor no reinicia el video. Si algo falla, se queda el diseno anterior.
  async aplicarDiseno(nuevo) {
    const previo = this.diseno;
    const clave = (d) => JSON.stringify([d.fondo, d.fps, this.formaLibre ? d.lienzo : 0]);
    try {
      this.diseno = nuevo;
      this.ponerTamano();
      if (!previo || clave(previo) !== clave(nuevo)) await this.prepararFondo();
      await this.cargarImagenesDiseno(nuevo);
      this.revisarMedios();
      this.invalidarCache();
      this.revisarFaltantes();
      return true;
    } catch (e) {
      this.diseno = previo;
      this.ponerTamano();
      throw e;
    }
  }

  // Para la app: reemplaza el diseno en memoria
  // opc.transicion: { tipo, ms } para pasar del diseno actual al nuevo con un efecto
  async setDiseno(obj, opc = {}) {
    const tr = opc.transicion;
    let viejo = null;
    if (tr && tr.tipo && tr.tipo !== 'ninguna' && this.canvas && this.tFrame) {
      viejo = this.lienzoViejo || (this.lienzoViejo = createCanvas(this.W, this.H));
      const k = viejo.getContext('2d');
      k.clearRect(0, 0, this.W, this.H);
      k.drawImage(this.canvas, 0, 0);
    }
    this.disenoMem = obj;
    await this.aplicarDiseno(normalizarDiseno(JSON.parse(JSON.stringify(obj))));
    if (viejo && viejo.width === this.W && viejo.height === this.H) this.trans = { tipo: tr.tipo, ms: Math.max(150, Math.min(4000, Number(tr.ms) || 700)), t0: performance.now(), viejo };
  }

  /*
   * Transicion entre disenos: el cuadro del diseno anterior (congelado) se combina con el nuevo.
   * Tipos: disolver, desvanecer (pasa por negro), deslizar, deslizarArriba, empujar, zoom, rotar,
   * voltear, barrido, circulo, persiana.
   */
  componerTransicion() {
    const tr = this.trans;
    if (!tr) return;
    const t = Math.min(1, (performance.now() - tr.t0) / tr.ms);
    if (t >= 1) { this.trans = null; return; }
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // suave al inicio y al final
    const nuevo = this.lienzoNuevo || (this.lienzoNuevo = createCanvas(this.W, this.H));
    const kn = nuevo.getContext('2d');
    kn.clearRect(0, 0, this.W, this.H);
    kn.drawImage(this.canvas, 0, 0);
    const c = this.ctx, v = tr.viejo;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.W, this.H);
    const centrado = (img, esc, ang, alfa, ex = esc) => { c.save(); c.globalAlpha = alfa; c.translate(this.W / 2, this.H / 2); c.rotate(ang); c.scale(ex, esc); c.drawImage(img, -this.W / 2, -this.H / 2); c.restore(); };
    switch (tr.tipo) {
      case 'desvanecer': if (e < 0.5) centrado(v, 1, 0, 1 - e * 2); else centrado(nuevo, 1, 0, e * 2 - 1); break;
      case 'deslizar': c.drawImage(v, -e * this.W, 0); c.drawImage(nuevo, this.W - e * this.W, 0); break;
      case 'deslizarArriba': c.drawImage(v, 0, -e * this.H); c.drawImage(nuevo, 0, this.H - e * this.H); break;
      case 'empujar': c.drawImage(v, 0, 0); c.fillStyle = 'rgba(0,0,0,' + e * 0.6 + ')'; c.fillRect(0, 0, this.W, this.H); c.drawImage(nuevo, this.W - e * this.W, 0); break;
      case 'zoom': centrado(nuevo, 0.85 + 0.15 * e, 0, e); centrado(v, 1 + 0.35 * e, 0, 1 - e); break;
      case 'rotar': if (e < 0.5) centrado(v, 1 - e * 1.6, e * Math.PI, 1 - e * 2); else centrado(nuevo, 0.2 + (e - 0.5) * 1.6, -(1 - e) * Math.PI, e * 2 - 1); break;
      case 'voltear': if (e < 0.5) centrado(v, 1, 0, 1, Math.max(0.001, 1 - e * 2)); else centrado(nuevo, 1, 0, 1, Math.max(0.001, e * 2 - 1)); break;
      case 'barrido': c.drawImage(v, 0, 0); c.save(); c.beginPath(); c.rect(0, 0, e * this.W, this.H); c.clip(); c.drawImage(nuevo, 0, 0); c.restore(); break;
      case 'circulo': c.drawImage(v, 0, 0); c.save(); c.beginPath(); c.arc(this.W / 2, this.H / 2, e * (Math.hypot(this.W, this.H) / 2 + 1), 0, Math.PI * 2); c.clip(); c.drawImage(nuevo, 0, 0); c.restore(); break;
      case 'persiana': { c.drawImage(v, 0, 0); c.save(); c.beginPath(); const n = 8, h = this.H / n; for (let k = 0; k < n; k++) c.rect(0, k * h, this.W, h * e); c.clip(); c.drawImage(nuevo, 0, 0); c.restore(); break; }
      default: c.drawImage(nuevo, 0, 0); c.globalAlpha = 1 - e; c.drawImage(v, 0, 0); // disolver
    }
    c.restore();
  }

  // Para la app: datos propios (p. ej. { audioGraves: 40 }) que cualquier widget puede usar como "metrica"
  setDatosExternos(obj) { Object.assign(this.externos, obj); }

  // Para la app: fondo "externo" (Buffer RGBA de 480x480), p. ej. un visualizador dibujado en la app
  setCuadroExterno(rgba) {
    if (!rgba) { this.cuadroExterno = null; return; }
    if (rgba.length !== this.W * this.H * 4) throw new Error('El cuadro externo debe ser RGBA de 480x480 (' + this.W * this.H * 4 + ' bytes)');
    this.cuadroExterno = new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, this.W * this.H * 4), this.W, this.H);
  }

  ruta(p) {
    if (typeof p !== 'string' || !p) return path.join(this.baseDir, '__sin_archivo__');
    if (path.isAbsolute(p)) return p;
    if (this.datosDir) { const d = path.resolve(this.datosDir, p); if (fs.existsSync(d)) return d; }
    return path.resolve(this.baseDir, p);
  }

  get animado() {
    const t = this.diseno.fondo.tipo;
    return t === 'video' || t === 'gif' || t === 'externo';
  }

  // Modo juego: con un juego en primer plano el LCD baja su consumo (por defecto) para no
  // quitarle CPU al juego. "modoJuego": { "ahorro": false } lo desactiva.
  get modoJuego() {
    return { ahorro: true, fps: 4, pausarAnimaciones: true, sinCristal: true, retardo: 3, ...(this.diseno.modoJuego || {}) };
  }

  actualizarModoJuego() {
    const mj = this.modoJuego;
    const ahora = performance.now();
    if (this.datos.fps > 0) this.ultimoJuego = ahora;
    const antes = this.enAhorro;
    this.enAhorro = mj.ahorro !== false && this.ultimoJuego != null && ahora - this.ultimoJuego < mj.retardo * 1000;
    if (antes !== undefined && antes !== this.enAhorro && this.alCambiarModo) this.alCambiarModo(this.enAhorro);
    return this.enAhorro;
  }

  get animPausadas() { return !!this.enAhorro && this.modoJuego.pausarAnimaciones !== false; }

  // Elementos que se mueven solos (sin video detras): necesitan fps altos para verse fluidos
  get conMovimiento() {
    return this.diseno.elementos.some((e) => (e.tipo === 'particulas' || e.tipo === 'musica' || e.tipo === 'escena' || (e.tipo === 'analogico' && e.barrido && e.segundero !== false)
      || (e.tipo === 'forma' && e.video)) && e.activo !== false);
  }

  get tieneAnimaciones() { return this.diseno.elementos.some((e) => e.tipo === 'icono' && e.animacion && e.activo !== false); }

  get conMusica() { return this.diseno.elementos.some((e) => e.tipo === 'musica' && e.activo !== false); }

  /* Audio que manda la app (lo que suena en la PC). Si deja de llegar, se toma como silencio. */
  setAudio(a) { this.audio = a ? { ...a, recibido: performance.now() } : null; }
  audioActual() {
    const a = this.audio;
    return a && performance.now() - a.recibido < 700 ? a : null;
  }
  // metrica "musica": 0 en silencio, si no el nivel 0..100 (sirve para "Mostrar si musica > 0")
  nivelMusica() {
    const a = this.audioActual();
    return !a || a.silencio ? 0 : Math.round(Math.max(1, (a.nivel || 0) * 100));
  }

  /*
   * fps de envio:
   *   video/GIF: "auto" = los del archivo; un numero = ese numero
   *   imagen/color: un numero = ese numero (se respeta siempre); "auto" = 24 con particulas, 10 si nada
   *   se mueve solo (la hora y las metricas igual se actualizan y sus transiciones se ven suaves)
   * ("fpsEstatico" de disenos viejos ya no se usa: era lo que dejaba las particulas a 2 fps)
   */
  fpsObjetivo() {
    if (this.enAhorro) return Math.max(1, Number(this.modoJuego.fps) || 4);
    const f = this.diseno.fps;
    if (this.animado) return f === 'auto' ? Math.min(FPS_MAX, this.fpsFuente || 24) : f;
    if (f !== 'auto') return f;
    if (this.trans) return 30; // la transicion se ve fluida
    if (this.conMusica) return 30; // la musica se ve mejor un poco mas rapida
    return this.conMovimiento || this.hayMarquesina ? 24 : 10;
  }

  // Si se fuerza un fps que no encaja con el del archivo, el movimiento sale irregular
  avisoCadencia() {
    const fuente = this.fpsFuente, envio = this.fpsObjetivo();
    if (!this.animado || !fuente || this.diseno.fps === 'auto') return null;
    const r = envio / fuente;
    const encaja = Math.abs(r - Math.round(r)) < 0.01 || Math.abs(1 / r - Math.round(1 / r)) < 0.01;
    return encaja ? null : `el archivo es de ${+fuente.toFixed(3)} fps y envias a ${envio}: unos cuadros se repiten o se saltan y el movimiento se ve irregular. Usa "fps": "auto".`;
  }

  /*
   * Ahorro de CPU (sin cambiar lo que se ve):
   *  1) Capa fija: el fondo (color o imagen) y los elementos de abajo que nunca cambian (textos,
   *     formas, lineas, imagenes, iconos sin animacion) se dibujan una vez y se guardan. Cada cuadro
   *     solo pega esa capa y dibuja encima lo que se mueve. Con un elemento que cambia, todo lo que
   *     va encima de el ya no entra (el orden de capas se respeta siempre).
   *  2) Cuadro repetido: si los pixeles salen identicos al cuadro anterior (la hora no cambio de
   *     minuto, las metricas siguen igual), se reenvia el mismo JPEG sin volver a comprimirlo.
   */
  invalidarCache() { this.cacheFija = null; this.versionCache = (this.versionCache || 0) + 1; this.ultJpeg = null; }

  esFijo(e) {
    if (e.activo === false) return true; // no se dibuja: no rompe la capa
    if (e.visibleSi || e.ocultarSi) return false;
    switch (e.tipo) {
      case 'texto': case 'linea': return true;
      case 'forma': return !e.video && !(e.imagen && !this.imagenes.has(e.imagen));
      case 'imagen': return this.imagenes.has(e.ruta);
      case 'icono': return !e.animacion;
      default: return false;
    }
  }

  /*
   * Capa fija: indices de los elementos que se guardan dibujados junto con el fondo.
   * Un elemento fijo entra si no se encima con nada de lo que va DEBAJO de el y se dibuja en cada
   * cuadro; asi, pegar la capa y dibujar el resto encima se ve identico al orden original.
   * Las cajas de lo que cambia llevan margen (un numero puede crecer: "9" -> "100").
   * Se recalcula cada segundo (por si un valor crecio) y al cambiar el diseno.
   */
  capaFija() {
    const ahora = performance.now();
    const prev = this.calcFija;
    if (prev && prev.version === this.versionCache && ahora - prev.t < 1000) return prev;
    const t = this.diseno.fondo.tipo;
    const res = { version: this.versionCache, t: ahora, set: new Set(), clave: '' };
    if (!(t === 'video' || t === 'gif' || t === 'externo' || this.diseno.cacheFija === false || this.diseno.ahorroCpu === false)) {
      const els = this.diseno.elementos;
      const lim = this.limites();
      const pantalla = { x: -1e4, y: -1e4, ancho: 2e4, alto: 2e4 };
      const porCuadro = []; // cajas de lo que se dibuja en cada cuadro
      const cruza = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
      els.forEach((e, i) => {
        if (e.activo === false) return;
        const l = lim[i];
        let halo = e.brillo && typeof e.brillo === 'object' ? (e.brillo.radio || 10) * 1.5 : 0;
        if (e.desenfoque) halo = Math.max(halo, e.desenfoque * 3); // el cristal lee pixeles de alrededor
        const caja = l ? { x: l.x - 6 - halo, y: l.y - 6 - halo, ancho: l.ancho + 12 + 2 * halo, alto: l.alto + 12 + 2 * halo } : pantalla;
        if (this.esFijo(e) && l && !porCuadro.some((d) => cruza(d, caja))) { res.set.add(i); return; }
        if (/^(valor|hora|metrica)$/.test(e.tipo)) { const m = Math.max(30, caja.alto * 1.5); caja.x -= m; caja.ancho += 2 * m; }
        porCuadro.push(caja);
      });
    }
    res.clave = this.versionCache + '|' + [...res.set].join(',') + '|' + !!this.enAhorro;
    this.calcFija = res;
    return res;
  }

  // compatibilidad (pruebas): cuantos elementos van en la capa fija
  cuantosFijos() { return this.capaFija().set.size; }

  /* --- fondo --- */
  // Parte del lienzo que cubre el fondo: todo, salvo que el diseno pida otra cosa ("Entero y centrado", ver formas.js)
  zonaFondo() {
    const z = this.formaLibre && this.diseno.fondo.zona;
    if (!z) return { x: 0, y: 0, ancho: this.W, alto: this.H };
    return { x: Math.round(z.x) || 0, y: Math.round(z.y) || 0, ancho: Math.max(2, Math.round(z.ancho) || this.W), alto: Math.max(2, Math.round(z.alto) || this.H) };
  }
  async prepararFondo() {
    if (this.lector) { this.lector.detener(); this.lector = null; }
    this.ultimoFrame = null;
    this.fondoImg = null;
    this.fpsFuente = null;
    this.usaOptimizado = false;
    const f = this.diseno.fondo;
    this.invalidarCache();
    // tipo de fondo elegido pero aun sin archivo (en el editor): fondo negro, sin error
    if ((f.tipo === 'video' || f.tipo === 'gif' || f.tipo === 'imagen') && !f.ruta) return;
    if (f.tipo === 'video' || f.tipo === 'gif') {
      const ruta = this.ruta(f.ruta);
      if (!fs.existsSync(ruta)) return; // archivo borrado o movido: fondo negro; revisarFaltantes() avisa a la app
      this.fpsFuente = fpsDeArchivo(ruta);
      const auto = this.diseno.fps === 'auto';
      if (auto && !this.fpsFuente) console.warn('Aviso: no pude leer los fps del archivo; uso 24.');
      // Si se conocen los fps del archivo, ffmpeg entrega TODOS los cuadros y el motor elige cual
      // mostrar por numero de cuadro (exacto). El filtro fps de ffmpeg usa marcas de tiempo y con
      // archivos de tiempos redondeados elige cuadros de forma irregular aun con divisores exactos.
      // Copia ya recortada a 480x480 (la crea la app al guardar): se decodifica con mucha menos CPU
      const opt = f.optimizar === false || this.W !== W || this.H !== H || f.zona ? null : existeOptimizada(ruta, f, this.datosDir || this.baseDir);
      this.usaOptimizado = !!opt;
      const z = this.zonaFondo();
      this.lector = opt
        ? new LectorVideo({ ruta: opt, fps: this.fpsFuente ? null : this.fpsObjetivo(), ajuste: 'estirar', recorte: null })
        : new LectorVideo({ ruta, fps: this.fpsFuente ? null : this.fpsObjetivo(), ajuste: f.ajuste, recorte: f.recorte, inicio: Number(f.inicio) > 0 ? Number(f.inicio) : 0, ancho: z.ancho, alto: z.alto });
      this.lector.iniciar();
      this.idxFuente = -1; // ultimo cuadro del archivo ya leido
      this.kEnvio = 0;     // envios hechos con este fondo
    } else if (f.tipo === 'imagen') {
      const ruta = this.ruta(f.ruta);
      if (!fs.existsSync(ruta)) return; // archivo borrado o movido: fondo negro; revisarFaltantes() avisa a la app
      let img;
      try { img = await loadImage(ruta); } catch (e) { console.warn('Aviso: no pude abrir la imagen de fondo ' + ruta + ': ' + e.message); return; }
      const { ancho: W, alto: H } = this.zonaFondo();
      const c = createCanvas(W, H);
      const x = c.getContext('2d');
      x.fillStyle = '#000';
      x.fillRect(0, 0, W, H);
      const ajuste = f.ajuste || 'cover';
      let s;
      if (ajuste === 'estirar') { x.drawImage(img, 0, 0, W, H); }
      else {
        s = ajuste === 'contain' ? Math.min(W / img.width, H / img.height) : Math.max(W / img.width, H / img.height);
        const w = img.width * s, h = img.height * s;
        x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      }
      this.fondoImg = c;
    }
  }

  async cargarImagenElemento(ruta) {
    if (!this.imagenes.has(ruta)) this.imagenes.set(ruta, await loadImage(this.ruta(ruta)));
    return this.imagenes.get(ruta);
  }

  async iniciar() {
    const fuentes = registrarFuentes(this.baseDir);
    this.fuentes = fuentes;
    // Los sensores reales pueden tardar (abrir LibreHardwareMonitor espera hasta ~35 s, o nunca responde si
    // le falta .NET): el motor NO los espera mas de unos segundos. Mientras, las metricas salen "--" y el
    // LCD ya muestra el diseno; cuando llegan, se usan. (Antes la app se rendia con "el servicio no respondio".)
    const promesaSens = crearSensores(this.diseno.sensores, this.simSensores, this.baseDir).then((s) => {
      if (this.parar) { try { if (s.prov.cerrar) s.prov.cerrar(); } catch (_) {} return; }
      this.sens = s;
      if (this.sensoresEnFondo) console.log('Sensores listos: ' + s.nombre);
    }).catch((e) => { console.warn('Aviso: no pude iniciar los sensores: ' + e.message); });
    const esperaSens = this.simSensores ? 60000 : (this.esperaSensoresMs != null ? this.esperaSensoresMs : 3000);
    let tEspera;
    await Promise.race([promesaSens, new Promise((r) => { tEspera = setTimeout(r, esperaSens); })]);
    clearTimeout(tEspera);
    if (!this.sens) {
      this.sensoresEnFondo = true;
      this.sens = { nombre: 'iniciando sensores...', prov: { leer: async () => ({}) }, pm: null };
      console.log('Los sensores siguen iniciando; el LCD arranca sin esperarlos');
    }
    this.promesaSensores = promesaSens;
    const leer = async () => {
      // fps/fpsApp se borran si ya nadie los da: si no, el ultimo FPS se quedaba pegado (modo juego sin juego)
      try { Object.assign(this.datos, { fps: null, fpsApp: null }, await this.sens.prov.leer()); } catch (_) {}
      try { this.registrarHistorial(); } catch (_) {}
      try { this.registrarSesion(); } catch (_) {}
      if (this.simJuego) this.datos.fps = 144;
      const pm = this.sens.pm;
      if (pm && !pm.vivo && !this.avisoPM) {
        this.avisoPM = true;
        console.warn('\nAviso: PresentMon se detuvo (' + (pm.error.trim().split('\n').pop() || 'sin detalle') + '). ' +
          'Suele ser por falta de permisos: abre CMD como administrador. Mientras, los FPS vienen del driver (solo pantalla completa).');
      }
    };
    await leer();
    this.timerSens = setInterval(leer, 1000);
    await this.prepararFondo();
    await this.cargarImagenesDiseno(this.diseno);
    this.revisarMedios();
    this.revisarFaltantes();
  }

  // El lector de la cancion solo corre si el diseno muestra algo de ella
  usaMedios(d = this.diseno) {
    return d.elementos.some((e) => e.activo !== false && (e.tipo === 'cancion' || e.tipo === 'portada' || e.metrica === 'cancionProgreso'
      || (e.visibleSi && e.visibleSi.metrica === 'cancionProgreso') || (e.ocultarSi && e.ocultarSi.metrica === 'cancionProgreso')));
  }
  // Lo que necesitan las pantallas web aunque el diseno del LCD no lo muestre: { clima, medios }
  pedir(que) { this.pedido = que || {}; this.revisarMedios(); }
  usaClima(d = this.diseno) {
    const esClima = (x) => !!x && String(x.metrica || '').startsWith('clima');
    return d.elementos.some((e) => e.activo !== false && (e.tipo === 'clima' || (e.tipo === 'escena' && (!e.condicion || e.condicion === 'auto' || !e.dia || e.dia === 'auto'))
      || esClima(e) || esClima(e.visibleSi) || esClima(e.ocultarSi)));
  }
  revisarClima() {
    const c = (this.diseno.sensores || {}).clima || {};
    const clave = this.usaClima() || this.pedido.clima ? (this.simSensores ? 'sim' : c.lat + ',' + c.lon) : '';
    if (clave === this.claveClima) return;
    this.claveClima = clave;
    if (this.clima) { this.clima.detener(); this.clima = null; }
    if (clave) { this.clima = new Clima({ lat: c.lat, lon: c.lon, sim: this.simSensores }); this.clima.iniciar(); }
  }
  revisarMedios() {
    this.revisarClima();
    const hace = this.usaMedios() || !!this.pedido.medios;
    if (hace && !this.medios) { this.medios = new Medios({ sim: this.simSensores }); this.medios.iniciar(); }
    else if (!hace && this.medios) { this.medios.detener(); this.medios = null; this.portadaImg = null; this.vPortadaImg = -1; }
  }
  // Imagen de la portada (se decodifica una vez por cancion)
  portadaActual() {
    const m = this.medios;
    if (!m || !m.portada) return null;
    if (this.vPortadaImg !== m.vPortada && !this.cargandoPortada) {
      this.cargandoPortada = true;
      const v = m.vPortada;
      loadImage(m.portada).then((img) => { this.portadaImg = img; this.vPortadaImg = v; this.invalidarCacheSuave(); })
        .catch((e) => { this.portadaImg = null; this.vPortadaImg = v; console.warn('Aviso: no pude abrir la imagen de la portada (' + (m.portada ? m.portada.length : 0) + ' bytes): ' + e.message); })
        .finally(() => { this.cargandoPortada = false; });
    }
    return this.vPortadaImg === m.vPortada || this.portadaImg ? this.portadaImg : null;
  }
  invalidarCacheSuave() { this.ultJpeg = null; }

  /*
   * Estadisticas de la partida: empieza tras 3 lecturas seguidas con FPS de un juego y termina tras
   * 8 sin FPS. Los valores se quedan (los de la ultima partida) hasta que empieza otra.
   */
  registrarSesion() {
    const fps = Number(this.datos.fps) || 0;
    const s = this.sesion || (this.sesion = { activa: false, con: 0, sin: 0 });
    if (fps > 0) { s.con++; s.sin = 0; } else { s.sin++; s.con = 0; }
    if (!s.activa && s.con >= 3) Object.assign(s, { activa: true, t0: Date.now(), n: 0, suma: 0, min: Infinity, cpu: -Infinity, gpu: -Infinity });
    if (s.activa && s.sin >= 8) s.activa = false;
    if (s.activa && fps > 0) {
      s.n++; s.suma += fps; s.min = Math.min(s.min, fps);
      if (this.datos.cpuTemp != null) s.cpu = Math.max(s.cpu, this.datos.cpuTemp);
      if (this.datos.gpuTemp != null) s.gpu = Math.max(s.gpu, this.datos.gpuTemp);
      s.fin = Date.now();
    }
    if (!s.n && this.simSensores) { Object.assign(this.datos, { sesionFps: 142, sesionFpsMin: 97, sesionCpuMax: 78, sesionGpuMax: 71, sesionMinutos: 47 }); return; }
    if (s.n) Object.assign(this.datos, {
      sesionFps: s.suma / s.n, sesionFpsMin: s.min, sesionCpuMax: Number.isFinite(s.cpu) ? s.cpu : null,
      sesionGpuMax: Number.isFinite(s.gpu) ? s.gpu : null, sesionMinutos: (s.fin - s.t0) / 60000,
    });
  }

  /* Historial de datos para las graficas (una muestra por segundo, hasta 1 hora) */
  registrarHistorial() {
    if (!this.historial) this.historial = new Map();
    const ahora = Date.now();
    const vistos = new Set();
    for (const e of this.diseno.elementos) {
      if (e.tipo !== 'grafica' || e.activo === false) continue;
      const k = e.sensor ? 's:' + e.sensor : e.metrica || 'cpuUsage';
      if (vistos.has(k)) continue;
      vistos.add(k);
      let h = this.historial.get(k);
      if (!h) {
        h = [];
        this.historial.set(k, h);
        // simulado (vista previa, miniaturas): se rellena para que la grafica no salga vacia
        if (this.simSensores) { const v0 = this.dato(e); let v = v0 == null ? 50 : v0; const t = []; for (let n = 0; n < 120; n++) { t.push(v); v = Math.max(0, v + (Math.random() - 0.5) * (Math.abs(v) * 0.08 + 2)); } h.push(...t.reverse()); }
      }
      const v = this.dato(e);
      h.push(v == null || Number.isNaN(v) ? null : Number(v));
      if (h.length > 3600) h.splice(0, h.length - 3600);
    }
    this.tHistorial = ahora;
    this.vHistorial = (this.vHistorial || 0) + 1;
  }

  // Medios del diseno que no existen (borrados, movidos, o de otra PC): se ven en negro y la app avisa
  listaFaltantes(d = this.diseno) {
    const r = [];
    const ver = (p) => { if (typeof p === 'string' && p && !r.includes(p) && !fs.existsSync(this.ruta(p))) r.push(p); };
    const f = d.fondo || {};
    if (f.tipo === 'video' || f.tipo === 'gif' || f.tipo === 'imagen') ver(f.ruta);
    for (const e of d.elementos || []) {
      if (e.activo === false) continue;
      if (e.tipo === 'imagen') ver(e.ruta);
      if (e.tipo === 'forma') { if (e.video) ver(e.video); else ver(e.imagen); }
    }
    return r;
  }
  revisarFaltantes() {
    const l = this.listaFaltantes();
    const clave = l.join('|');
    if (clave === this.claveFaltantes) return;
    this.claveFaltantes = clave;
    this.faltantes = l;
    if (l.length) console.warn('Aviso: faltan archivos del diseno (se ven en negro): ' + l.join(', '));
    if (this.alFaltarMedio) { try { this.alFaltarMedio(l); } catch (_) {} }
  }

  async cargarImagenesDiseno(d) {
    for (const e of d.elementos) {
      if (e.activo === false) continue;
      try {
        if (e.tipo === 'imagen' && e.ruta) await this.cargarImagenElemento(e.ruta);
        if (e.tipo === 'forma' && e.imagen && !e.video) await this.cargarImagenElemento(e.imagen);
      } catch (err) { console.warn('Aviso: no pude abrir la imagen', e.ruta || e.imagen, '-', err.message); }
    }
  }

  async recargarSiCambio() {
    if (!this.rutaDiseno) return false;
    let m;
    try { m = fs.statSync(this.rutaDiseno).mtimeMs; } catch (_) { return false; }
    if (m === this.mtime) return false;
    this.mtime = m;
    try {
      await this.aplicarDiseno(normalizarDiseno(this.leerDiseno()));
      return true;
    } catch (e) {
      console.error('Diseno no recargado:', e.message);
      return false;
    }
  }

  /* --- dibujo --- */
  /* CSS de fuente: la del elemento, o la del diseno (sincronizada), o la del sistema */
  fuenteCss(tam, fuente, peso) {
    const f = fuente || this.diseno.fuente;
    const p = peso || this.diseno.peso;
    return `${p ? p + ' ' : ''}${tam}px ${f ? `"${String(f).replace(/"/g, '')}"` : 'sans-serif'}`;
  }

  texto(e, txt) {
    const c = this.ctx;
    c.font = this.fuenteCss(e.tam || 40, e.fuente, e.peso);
    c.textAlign = e.alinear || 'center';
    c.textBaseline = 'alphabetic';
    if (e.contorno) {
      c.lineWidth = e.contorno.ancho || 1;
      c.strokeStyle = e.contorno.color || '#ffffff';
      c.strokeText(txt, e.x, e.y);
    }
    c.fillStyle = e.color || '#ffffff';
    c.fillText(txt, e.x, e.y);
  }

  // Valor que se muestra: se acerca suavemente al real (los sensores cambian cada 1 s; sin esto
  // los arcos y barras darian saltos). "suave": segundos de la transicion, 0 = sin animacion.
  // Dato crudo: una metrica conocida ("metrica") o cualquier sensor de LHM por nombre ("sensor")
  dato(e) {
    if (e.sensor) {
      const h = buscarPorNombre(this.datos.todos, e.sensor);
      return h ? h.v : null;
    }
    if (e.metrica === 'musica') return this.nivelMusica();
    if (e.metrica === 'cancionProgreso') return this.medios ? this.medios.progreso() : null;
    if (e.metrica && e.metrica.startsWith('clima')) { const v = this.clima ? this.clima.datos[e.metrica] : null; return v == null ? null : Number(v); }
    return e.metrica in this.externos ? this.externos[e.metrica] : this.datos[e.metrica];
  }

  valorSuave(e) {
    const real = this.dato(e);
    if (real == null || Number.isNaN(real)) return null;
    const tau = e.suave != null ? Number(e.suave) : 0.35;
    const clave = (e.sensor ? 's:' + e.sensor : e.metrica) + '|' + tau;
    const ahora = this.tFrame || performance.now();
    const prev = this.suavizados.get(clave);
    let v = real;
    if (prev && tau > 0) {
      const dt = (ahora - prev.t) / 1000;
      v = prev.v + (real - prev.v) * (1 - Math.exp(-dt / tau));
      // se asienta cuando la diferencia ya no se ve (asi los cuadros se repiten y no se recomprimen)
      if (Math.abs(v - real) < Math.max(1e-3, Math.abs(real) * 0.002)) v = real;
    }
    // varios widgets de la misma metrica en un mismo frame comparten el valor
    if (!prev || prev.t !== ahora) this.suavizados.set(clave, { v, t: ahora });
    return v;
  }

  valorMetrica(e) {
    const m = METRICAS[e.metrica] || {};
    const v = this.valorSuave(e);
    if (v == null) return '--';
    const dec = e.decimales != null ? e.decimales : m.dec || 0;
    return Number(v).toFixed(dec);
  }

  fraccion(e) {
    const v = this.valorSuave(e);
    if (v == null) return 0;
    const min = e.min != null ? e.min : 0;
    const max = e.max != null ? e.max : 100;
    return limitar((v - min) / (max - min || 1), 0, 1);
  }

  // Relleno: color plano o degradado [c1, c2, ...] a lo largo de (x0,y0)-(x1,y1)
  pintura(color, x0, y0, x1, y1) {
    if (!Array.isArray(color)) return color || '#ffffff';
    const g = this.ctx.createLinearGradient(x0, y0, x1, y1);
    color.forEach((c, i) => g.addColorStop(color.length === 1 ? 0 : i / (color.length - 1), c));
    return g;
  }

  // Halo: { "color": "#fff", "radio": 12 }. dibujar(c) recibe el contexto donde pintar.
  conBrillo(e, dibujar) {
    const c = this.ctx;
    c.save();
    if (e.brillo) {
      c.shadowColor = e.brillo.color || '#ffffff';
      c.shadowBlur = e.brillo.radio || 10;
    }
    dibujar(c);
    c.restore();
  }

  // "visibleSi" / "ocultarSi": { "metrica": "fps" (o "sensor": "..."), "mayorQue": 0, "menorQue": 100 }
  // Aparece al cumplirse la condicion y se va "retardo" segundos despues de dejar de cumplirse
  // (evita parpadeos si el dato cae a 0 un instante). "transicion": duracion del desvanecido en s.
  cumple(cond) {
    const v = this.dato(cond);
    if (v == null || Number.isNaN(v)) return false;
    if (cond.mayorQue != null && !(v > cond.mayorQue)) return false;
    if (cond.menorQue != null && !(v < cond.menorQue)) return false;
    return true;
  }

  // Clave estable de un elemento entre ediciones: su "id" si tiene, si no su posicion en la lista
  claveElemento(e, i) { return e.id != null ? 'id:' + e.id : i != null ? 'i:' + i + ':' + e.tipo : e; }

  /*
   * "retardo" protege a la CONDICION (no al elemento): una condicion se considera cumplida hasta
   * "retardo" s despues de la ultima vez que se cumplio. Asi un par que se intercambia (hora con
   * "ocultarSi fps > 0" y FPS con "visibleSi fps > 0") cambia en el mismo instante en ambos sentidos.
   * La entrada espera a que termine la salida ("transicion"), para que nunca se encimen.
   */
  opacidadCondicional(e, i) {
    if (!e.visibleSi && !e.ocultarSi) return 1;
    const ahora = this.tFrame || performance.now();
    const k = this.claveElemento(e, i);
    let st = this.estadosVis.get(k);
    const retardo = (e.retardo != null ? e.retardo : 2) * 1000;
    const dur = (e.transicion != null ? e.transicion : 0.4) * 1000;
    const nuevo = !st;
    if (!st) { st = { ultV: -Infinity, ultO: -Infinity, t: ahora, alfa: 0, desde: -Infinity }; this.estadosVis.set(k, st); }
    if (e.visibleSi && this.cumple(e.visibleSi)) st.ultV = ahora;
    if (e.ocultarSi && this.cumple(e.ocultarSi)) st.ultO = ahora;
    const condV = !e.visibleSi || ahora - st.ultV < retardo;
    const condO = !!e.ocultarSi && ahora - st.ultO < retardo;
    const visible = condV && !condO;
    if (nuevo) { st.alfa = visible ? 1 : 0; st.visible = visible; }
    if (visible && !st.visible) st.desde = ahora + dur; // entra cuando el otro ya salio
    st.visible = visible;
    const paso = dur > 0 ? (ahora - st.t) / dur : 1;
    if (!visible) st.alfa = limitar(st.alfa - paso, 0, 1);
    else if (ahora >= st.desde) st.alfa = limitar(st.alfa + paso, 0, 1);
    st.t = ahora;
    return st.alfa;
  }


  // Medida del widget "valor": la usan el dibujo y limites(), asi nunca se desalinean
  medirValor(e) {
    const c = this.ctx;
    const num = this.valorMetrica(e);
    const suf = e.sufijo != null ? e.sufijo : (METRICAS[e.metrica] || {}).unidad || '';
    const fuente = e.fuente || null;
    const medir = (escala) => {
      const tam = (e.tam || 40) * escala;
      const tamSuf = (e.tamSufijo || e.tam || 40) * escala;
      const sep = (e.separacion != null ? e.separacion : 0) * escala;
      c.font = this.fuenteCss(tam, fuente, e.peso);
      const wN = c.measureText(num).width;
      c.font = this.fuenteCss(tamSuf, e.fuenteSufijo || fuente, e.peso);
      const wS = suf ? c.measureText(suf).width : 0;
      return { tam, tamSuf, sep, wN, total: wN + (suf ? sep + wS : 0) };
    };
    // anchoMax: si el texto no cabe (ej. "100%"), se reduce la letra en vez de encimarse
    let med = medir(1);
    if (e.anchoMax && med.total > e.anchoMax) med = medir(e.anchoMax / med.total);
    return { num, suf, fuente, ...med };
  }

  /*
   * Rectangulo que ocupa cada elemento en el lienzo de 480x480, para que el editor pueda
   * seleccionarlo, arrastrarlo y redimensionarlo: [{ indice, id, tipo, x, y, ancho, alto, activo }]
   */
  /*
   * Alto real de un texto sobre y bajo la linea base, medido en pixeles: se dibuja en un lienzo pequeno y
   * se busca la tinta. No usa measureText().actualBoundingBox*, que en algunos sistemas (Windows) da
   * valores que no coinciden con lo que se dibuja.
   */
  tinta(font, txt, tam) {
    if (!txt) return { sube: tam * 0.72, baja: 0 };
    const clave = font + '|' + txt;
    if (!this.cacheTinta) this.cacheTinta = new Map();
    const ya = this.cacheTinta.get(clave);
    if (ya) return ya;
    const c = this.ctx;
    c.font = font;
    const ancho = Math.max(1, Math.ceil(c.measureText(txt).width + tam));
    const alto = Math.max(8, Math.ceil(tam * 2.4));
    const base = Math.round(tam * 1.6);
    if (!this.lienzoTinta || this.lienzoTinta.width < ancho || this.lienzoTinta.height < alto) {
      this.lienzoTinta = createCanvas(Math.max(ancho, this.lienzoTinta ? this.lienzoTinta.width : 0), Math.max(alto, this.lienzoTinta ? this.lienzoTinta.height : 0));
    }
    const k = this.lienzoTinta.getContext('2d');
    k.clearRect(0, 0, ancho, alto);
    k.font = font;
    k.textAlign = 'left';
    k.textBaseline = 'alphabetic';
    k.fillStyle = '#ffffff';
    k.fillText(txt, Math.round(tam / 2), base);
    const px = k.getImageData(0, 0, ancho, alto).data;
    let arriba = -1, abajo = -1;
    for (let y = 0; y < alto && arriba < 0; y++) for (let x = 0; x < ancho; x++) if (px[(y * ancho + x) * 4 + 3] > 20) { arriba = y; break; }
    for (let y = alto - 1; y >= 0 && abajo < 0; y--) for (let x = 0; x < ancho; x++) if (px[(y * ancho + x) * 4 + 3] > 20) { abajo = y; break; }
    const r = arriba < 0 ? { sube: tam * 0.72, baja: 0 } : { sube: base - arriba, baja: Math.max(0, abajo + 1 - base) };
    if (this.cacheTinta.size > 400) this.cacheTinta.clear();
    this.cacheTinta.set(clave, r);
    return r;
  }

  limites() {
    const c = this.ctx;
    const caja = (x, y, ancho, alto) => ({ x, y, ancho, alto });
    // extra: segundo texto en la misma linea base (la unidad de un "valor": otro tamano)
    const deTexto = (e, txt, tam, fuente, ancho, extra) => {
      const font = this.fuenteCss(tam, fuente, e.peso);
      c.font = font;
      const w = ancho != null ? ancho : c.measureText(txt).width;
      let { sube, baja } = this.tinta(font, txt, tam);
      if (extra && extra.txt) {
        const t2 = this.tinta(this.fuenteCss(extra.tam, extra.fuente, e.peso), extra.txt, extra.tam);
        sube = Math.max(sube, t2.sube); baja = Math.max(baja, t2.baja);
      }
      const al = e.alinear || 'center';
      const x0 = al === 'left' ? e.x : al === 'right' ? e.x - w : e.x - w / 2;
      return caja(x0, e.y - sube, w, sube + baja);
    };
    return this.diseno.elementos.map((e, i) => {
      let r;
      switch (e.tipo) {
        case 'texto': r = deTexto(e, String(e.texto || ''), e.tam || 40, e.fuente); break;
        case 'hora': r = deTexto(e, formatearFecha(e.formato || 'hh:mm', this.fechaMuestra || new Date(), e.idioma), e.tam || 40, e.fuente); break;
        case 'valor': { const v = this.medirValor(e); r = deTexto(e, v.num, v.tam, v.fuente, v.total, { txt: v.suf, tam: v.tamSuf, fuente: e.fuenteSufijo || v.fuente }); break; }
        case 'metrica': { const t = e.tam || 80; r = caja(e.x, e.y - t * 0.38, t * 2.2, t * 1.35); break; }
        case 'arco': { const rr = (e.radio || 60) + (e.grosor || 10) / 2; r = caja(e.x - rr, e.y - rr, rr * 2, rr * 2); break; }
        case 'barra': r = caja(e.x, e.y, e.ancho || 200, e.alto || 10); break;
        case 'grafica': r = caja(e.x || 0, e.y || 0, e.ancho || 300, e.alto || 100); break;
        case 'clima': {
          if (e.mostrar === 'texto') { const d = this.clima ? this.clima.datos : {}; r = deTexto(e, describirClima(d.climaCodigo, d.climaDia).texto, e.tam || 32, e.fuente); break; }
          const t = e.tam || 120; r = caja((e.x != null ? e.x : 240) - t / 2, (e.y != null ? e.y : 240) - t / 2, t, t); break;
        }
        case 'portada': { const t = e.tam || 120; r = caja((e.x != null ? e.x : 240) - t / 2, (e.y != null ? e.y : 240) - t / 2, t, t); break; }
        case 'cancion': {
          const txt = this.textoCancion(e) || e.textoVacio || 'Canción';
          r = deTexto(e, txt, e.tam || 32, e.fuente);
          if (e.ancho) { const { x0, w } = this.cajaCancion(e); r = { ...r, x: x0, ancho: w }; }
          break;
        }
        case 'forma': r = caja(e.x, e.y, e.ancho || 100, e.alto || 100); break;
        case 'linea': {
          const g = (e.ancho || 1) / 2;
          r = caja(Math.min(e.x1, e.x2) - g, Math.min(e.y1, e.y2) - g, Math.abs(e.x2 - e.x1) + 2 * g, Math.abs(e.y2 - e.y1) + 2 * g);
          break;
        }
        case 'imagen': {
          const img = this.imagenes.get(e.ruta);
          const w = e.ancho || (img ? img.width : 0), h = e.alto || (img ? img.height : 0);
          r = caja(e.x - w / 2, e.y - h / 2, w, h);
          break;
        }
        case 'particulas': case 'escena': r = caja(e.x || 0, e.y || 0, e.ancho || this.W, e.alto || this.H); break;
        case 'analogico': { const t = e.tam || 300; r = caja((e.x != null ? e.x : 240) - t / 2, (e.y != null ? e.y : 240) - t / 2, t, t); break; }
        case 'icono': { const t = (e.tam || 64) * (e.animacion === 'latir' ? 1.16 : 1); r = caja((e.x != null ? e.x : 240) - t / 2, (e.y != null ? e.y : 240) - t / 2, t, t); break; }
        case 'musica': {
          if (e.estilo === 'circular') { const R = (e.radio || 70) + (e.largo || 80); r = caja((e.x != null ? e.x : 240) - R, (e.y != null ? e.y : 240) - R, 2 * R, 2 * R); }
          else if (e.estilo === 'anillos' || e.estilo === 'espiral') { const R = (e.radio || (e.estilo === 'anillos' ? 220 : 200)) + 6; r = caja((e.x != null ? e.x : 240) - R, (e.y != null ? e.y : 240) - R, 2 * R, 2 * R); }
          else { const llena = ['tunel', 'synthwave', 'plasma'].includes(e.estilo); r = caja(e.x || 0, e.y || 0, e.ancho || (llena || e.estilo === 'aurora' || e.estilo === 'montanas' ? this.W : 400), e.alto || (llena ? this.H : 140)); }
          break;
        }
        default: r = caja(e.x || 0, e.y || 0, 0, 0);
      }
      const red = (n) => Math.round(n * 10) / 10;
      // visible: false si ahora esta oculto por su condicion (p. ej. los FPS cuando no hay juego)
      const st = (e.visibleSi || e.ocultarSi) ? this.estadosVis.get(this.claveElemento(e, i)) : null;
      return { indice: i, id: e.id != null ? e.id : null, tipo: e.tipo, activo: e.activo !== false, visible: !st || st.alfa > 0.05,
        x: red(r.x), y: red(r.y), ancho: red(r.ancho), alto: red(r.alto) };
    });
  }

  /*
   * Colores segun el valor: "coloresValor": [{ "desde": 70, "color": "#FFC23D" }, { "desde": 85, "color": "#FF2A3D" }]
   * Gana el umbral mas alto que el dato alcanza; por debajo de todos, el color normal del elemento.
   */
  conUmbral(e) {
    if (!Array.isArray(e.coloresValor) || !e.coloresValor.length) return e;
    const v = this.dato(e);
    if (v == null || Number.isNaN(v)) return e;
    let elegido = null;
    for (const u of e.coloresValor) if (u && u.color && Number(u.desde) <= v && (!elegido || Number(u.desde) >= Number(elegido.desde))) elegido = u;
    if (!elegido) return e;
    const x = { ...e, color: elegido.color };
    if (e.tipo === 'icono') x.color2 = elegido.color;
    if (e.brillo && typeof e.brillo === 'object' && e.umbralBrillo !== false) x.brillo = { ...e.brillo, color: elegido.color };
    return x;
  }

  dibujarElemento(e, i) {
    const c = this.ctx;
    if (e.activo === false) return;
    if (e.coloresValor) e = this.conUmbral(e);
    switch (e.tipo) {
      case 'hora':
        this.texto(e, formatearFecha(e.formato || 'hh:mm', new Date(), e.idioma));
        break;
      case 'texto':
        this.texto(e, String(e.texto || ''));
        break;
      case 'metrica': {
        const m = METRICAS[e.metrica] || {};
        const etiqueta = e.etiqueta != null ? e.etiqueta : m.etiqueta || e.metrica;
        const unidad = e.unidad != null ? e.unidad : m.unidad || '';
        const al = e.alinear || 'left';
        if (etiqueta) this.texto({ x: e.x, y: e.y, tam: e.tamEtiqueta || Math.round((e.tam || 80) * 0.38), fuente: e.fuenteEtiqueta || e.fuente, color: e.colorEtiqueta || '#7a7ae8', alinear: al }, etiqueta);
        const yv = e.y + (e.tam || 80) * 0.95;
        const val = this.valorMetrica(e);
        this.texto({ x: e.x, y: yv, tam: e.tam || 80, fuente: e.fuente, color: e.color, alinear: al, contorno: e.contorno }, val);
        if (unidad) {
          c.font = this.fuenteCss(e.tam || 80, e.fuente);
          const ancho = c.measureText(val).width;
          const ux = al === 'left' ? e.x + ancho + 6 : al === 'center' ? e.x + ancho / 2 + 6 : e.x + 6;
          this.texto({ x: ux, y: yv, tam: Math.round((e.tam || 80) * 0.42), fuente: e.fuente, color: e.color, alinear: 'left' }, unidad);
        }
        break;
      }
      case 'valor': {
        // numero + sufijo como un solo bloque: "41°C", "1420 RPM", "38%"
        const { num, suf, fuente, tam, tamSuf, sep, wN, total } = this.medirValor(e);
        const al = e.alinear || 'center';
        const x0 = al === 'left' ? e.x : al === 'right' ? e.x - total : e.x - total / 2;
        this.conBrillo(e, () => {
          this.texto({ ...e, x: x0, tam, alinear: 'left' }, num);
          if (suf) this.texto({ ...e, x: x0 + wN + sep, tam: tamSuf, fuente: e.fuenteSufijo || fuente, color: e.colorSufijo || e.color, alinear: 'left' }, suf);
        });
        break;
      }
      case 'arco': {
        // inicio/fin en grados, sentido horario desde las 3 en punto. Si fin < inicio avanza en sentido antihorario.
        const ini = rad(e.inicio != null ? e.inicio : 135);
        const fin = rad(e.fin != null ? e.fin : 405);
        const r = e.radio || 60;
        const antihorario = fin < ini;
        c.lineWidth = e.grosor || 10;
        c.lineCap = e.extremos || 'butt';
        if (e.colorFondo) {
          c.beginPath();
          c.strokeStyle = e.colorFondo;
          c.arc(e.x, e.y, r, ini, fin, antihorario);
          c.stroke();
        }
        const f = this.fraccion(e);
        if (f > 0.001) {
          this.conBrillo(e, (c) => {
            c.beginPath();
            c.strokeStyle = this.pintura(e.color, e.x, e.y - r, e.x, e.y + r);
            c.lineWidth = e.grosor || 10;
            c.lineCap = e.extremos || 'butt';
            c.arc(e.x, e.y, r, ini, ini + (fin - ini) * f, antihorario);
            c.stroke();
          });
        }
        break;
      }
      case 'barra': {
        const w = e.ancho || 200, h = e.alto || 10;
        const rr = e.redondeo != null ? e.redondeo : h / 2;
        if (e.colorFondo) {
          c.fillStyle = e.colorFondo;
          c.beginPath(); c.roundRect(e.x, e.y, w, h, rr); c.fill();
        }
        const f = this.fraccion(e);
        if (f > 0.001) {
          this.conBrillo(e, (c) => {
            c.fillStyle = this.pintura(e.color, e.x, 0, e.x + w, 0);
            c.beginPath(); c.roundRect(e.x, e.y, Math.max(w * f, Math.min(h, w)), h, rr); c.fill();
          });
        }
        break;
      }
      case 'particulas': {
        // se recrea solo si cambia lo que define a las particulas; moverlo no reinicia la animacion
        const k = this.claveElemento(e, i) + '|' + JSON.stringify([e.estilo, e.cantidad, e.semilla, e.colores]);
        let sis = this.sistemas.get(k);
        if (!sis) { sis = new Sistema(e, this.W, this.H); this.sistemas.set(k, sis); }
        Object.assign(sis, { x: e.x || 0, y: e.y || 0, w: e.ancho || this.W, h: e.alto || this.H, vel: e.velocidad != null ? e.velocidad : 1 });
        if (e.distancia) sis.distancia = e.distancia;
        sis.avanzar(this.dtAnim || 0);
        sis.dibujar(c);
        break;
      }
      case 'icono': {
        const k = this.claveElemento(e, i);
        let st = this.estIconos.get(k);
        if (!st) { st = { angulo: 0, t: 0, pulso: 0, nivel: 0 }; this.estIconos.set(k, st); }
        const dt = this.dtAnim || 0;
        // con dato: de 0 (en "min") a 1 (en "max"); sin dato: 1
        const v = e.metrica || e.sensor ? this.dato(e) : null;
        const min = e.min != null ? e.min : 0, max = e.max != null ? e.max : 100;
        const f = v == null || !(e.metrica || e.sensor) ? (e.metrica || e.sensor ? 0 : 1) : Math.max(0, Math.min(1, (v - min) / ((max - min) || 1)));
        const vel = e.velocidad != null ? e.velocidad : 1;
        st.t += dt;
        st.angulo = (st.angulo + dt * Math.PI * 2 * vel * f) % (Math.PI * 2);
        st.nivel += (f - st.nivel) * Math.min(1, dt * 4);
        if (e.metrica === 'musica') st.pulso += (f - st.pulso) * Math.min(1, dt * (f > st.pulso ? 25 : 6));
        else st.pulso = 0.5 + 0.5 * Math.sin(st.t * Math.PI * 2 * vel * (0.4 + 0.8 * f));
        if (!dt && st.nivel === 0) st.nivel = f; // primer cuadro o pausa: sin esperar la transicion
        dibujarIcono(c, e, st);
        break;
      }
      case 'musica': {
        let vis = this.visualizadores.get(this.claveElemento(e, i));
        if (!vis) { vis = new Visualizador(); this.visualizadores.set(this.claveElemento(e, i), vis); }
        if (this.dtAnim) vis.avanzar(this.dtAnim, this.audioActual(), e);
        vis.dibujar(c, e, this.W, this.H);
        break;
      }
      case 'forma': {
        // panel: relleno con opacidad, desenfoque de lo que hay detras (efecto cristal) y borde
        const w = e.ancho || 100, h = e.alto || 100;
        const sinCristal = this.enAhorro && this.modoJuego.sinCristal !== false;
        if (e.desenfoque && !sinCristal) {
          c.save();
          trazarForma(c, e.x, e.y, w, h, e.esquinas);
          c.clip();
          c.filter = `blur(${e.desenfoque}px)`;
          c.drawImage(this.canvas, 0, 0);
          c.restore();
        }
        if (e.imagen || e.video) this.dibujarMedioForma(c, e, i, w, h);
        if (e.relleno) {
          c.save();
          const op = e.opacidad != null ? e.opacidad : 1;
          // sin cristal, el panel se vuelve mas opaco para que las metricas se sigan leyendo
          c.globalAlpha *= e.desenfoque && sinCristal ? Math.min(1, op + 0.3) : op;
          trazarForma(c, e.x, e.y, w, h, e.esquinas);
          c.fillStyle = this.pintura(e.relleno, e.x, e.y, e.x, e.y + h);
          c.fill();
          c.restore();
        }
        if (e.borde) {
          this.conBrillo(e, (c) => {
            c.globalAlpha *= e.borde.opacidad != null ? e.borde.opacidad : 1;
            trazarForma(c, e.x, e.y, w, h, e.esquinas);
            c.lineWidth = e.borde.ancho || 1;
            c.strokeStyle = e.borde.color || '#ffffff';
            c.stroke();
          });
        }
        break;
      }
      case 'cancion': this.dibujarCancion(c, e); break;
      case 'portada': {
        const img = this.portadaActual();
        const t = e.tam || 120;
        const x0 = (e.x != null ? e.x : 240) - t / 2, y0 = (e.y != null ? e.y : 240) - t / 2;
        c.save();
        c.globalAlpha *= e.opacidad != null ? e.opacidad : 1;
        trazarForma(c, x0, y0, t, t, { tipo: 'redonda', tam: e.redondeo != null ? e.redondeo : 12 });
        if (img) {
          this.conBrillo(e, (k) => { k.fillStyle = '#000'; k.fill(); });
          c.clip();
          const s = Math.max(t / img.width, t / img.height);
          c.drawImage(img, x0 + (t - img.width * s) / 2, y0 + (t - img.height * s) / 2, img.width * s, img.height * s);
        } else if (e.sinPortada !== 'nada') {
          c.fillStyle = e.colorFondo || 'rgba(255,255,255,0.08)';
          c.fill();
          c.clip();
          dibujarIcono(c, { icono: 'musica', x: x0 + t / 2, y: y0 + t / 2, tam: t * 0.5, color: e.color || 'rgba(255,255,255,0.45)', color2: e.color || 'rgba(255,255,255,0.45)', grosor: 6 }, { angulo: 0, t: 0, pulso: 0, nivel: 1 });
        }
        c.restore();
        break;
      }
      case 'grafica': this.dibujarGrafica(c, e); break;
      case 'escena': {
        // fondo animado del clima; se recrea solo si cambia su tamano o su semilla (moverlo no lo reinicia)
        const k = this.claveElemento(e, i) + '|escena|' + JSON.stringify([e.ancho, e.alto, e.semilla]);
        let esc = this.sistemas.get(k);
        if (!esc) { esc = new EscenaClima(e, this.W, this.H); this.sistemas.set(k, esc); }
        const { cond, noche } = condicionEscena(e, this.clima ? this.clima.datos : null);
        if (!this.animPausadas) esc.avanzar(this.dtAnim || 0, e.velocidad != null ? e.velocidad : 1);
        c.save();
        if (e.opacidad != null) c.globalAlpha *= e.opacidad;
        esc.dibujar(c, e.x || 0, e.y || 0, cond, noche, e.cielo !== false);
        c.restore();
        break;
      }
      case 'analogico':
        this.conBrillo(e, (k) => dibujarAnalogico(k, e, new Date(), this.diseno.fuente || 'Saira-Bold'));
        break;
      case 'clima': {
        const d = this.clima ? this.clima.datos : {};
        const info = describirClima(d.climaCodigo, d.climaDia == null ? 1 : d.climaDia);
        if (e.mostrar === 'texto') { if (d.climaCodigo != null) this.conBrillo(e, () => this.texto(e, info.texto)); break; }
        if (d.climaCodigo == null && !this.simSensores) break;
        this.conBrillo(e, (k) => dibujarIconoClima(k, info.icono, e.x != null ? e.x : 240, e.y != null ? e.y : 240, e.tam || 120, { color: e.color || '#FFFFFF', acento: e.color2 || '#FFC23D', dia: d.climaDia == null ? 1 : d.climaDia }));
        break;
      }
      case 'linea': {
        this.conBrillo(e, (c) => {
          c.globalAlpha *= e.opacidad != null ? e.opacidad : 1;
          c.beginPath();
          c.moveTo(e.x1, e.y1);
          c.lineTo(e.x2, e.y2);
          c.lineWidth = e.ancho || 1;
          c.strokeStyle = this.pintura(e.color, e.x1, e.y1, e.x2, e.y2);
          if (e.discontinua) c.setLineDash(e.discontinua);
          c.stroke();
        });
        break;
      }
      case 'imagen': {
        const img = this.imagenes.get(e.ruta);
        if (!img) return;
        const w = e.ancho || img.width, h = e.alto || img.height;
        c.globalAlpha *= e.opacidad != null ? e.opacidad : 1;
        c.drawImage(img, e.x - w / 2, e.y - h / 2, w, h);
        break;
      }
      default:
        break;
    }
  }

  // Texto de la cancion actual. Con "ancho", si no cabe se desplaza (marquesina) dentro de esa caja.
  textoCancion(e) {
    const a = this.medios ? this.medios.actual : null;
    if (!a || !a.sonando || (e.ocultarPausa && a.estado !== 'Playing')) return e.textoVacio != null ? e.textoVacio : '';
    return formatearCancion(e.formato || '{titulo}', a);
  }
  cajaCancion(e) {
    const w = e.ancho || 0;
    const al = e.alinear || 'center';
    return { x0: al === 'left' ? e.x : al === 'right' ? e.x - w : e.x - w / 2, w };
  }
  dibujarCancion(c, e) {
    const txt = this.textoCancion(e);
    if (!txt) return;
    if (!e.ancho) { this.conBrillo(e, () => this.texto(e, txt)); return; }
    c.font = this.fuenteCss(e.tam || 32, e.fuente, e.peso);
    const tw = c.measureText(txt).width;
    const { x0, w } = this.cajaCancion(e);
    if (tw <= w) { this.conBrillo(e, () => this.texto(e, txt)); return; }
    // marquesina: pausa al inicio, desplazamiento, y vuelve a empezar
    const hueco = Math.max(40, (e.tam || 32) * 2);
    const vel = (e.velocidad != null ? e.velocidad : 1) * 40; // px por segundo
    const ciclo = (tw + hueco) / vel + 2;
    const t = (performance.now() / 1000) % ciclo;
    const dx = t < 2 ? 0 : (t - 2) * vel;
    this.hayMarquesina = true;
    const tam = e.tam || 32;
    c.save();
    c.beginPath();
    c.rect(x0, e.y - tam * 1.2, w, tam * 1.6);
    c.clip();
    this.conBrillo(e, () => {
      this.texto({ ...e, x: x0 - dx, alinear: 'left' }, txt);
      this.texto({ ...e, x: x0 - dx + tw + hueco, alinear: 'left' }, txt);
    });
    c.restore();
  }

  /*
   * Grafica de historial: una muestra por segundo de la metrica o sensor, los ultimos "duracion" s.
   * estilo: area | linea | barras. Sin min/max: los % van de 0 a 100 y lo demas se ajusta solo.
   */
  dibujarGrafica(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 300, h = e.alto || 100;
    const k = e.sensor ? 's:' + e.sensor : e.metrica || 'cpuUsage';
    const hist = (this.historial && this.historial.get(k)) || [];
    const n = Math.max(2, Math.round(e.duracion || 60));
    const datos = hist.slice(-n);
    if (e.colorFondo) {
      c.save();
      c.fillStyle = e.colorFondo;
      trazarForma(c, x, y, w, h, { tipo: 'redonda', tam: e.redondeo != null ? e.redondeo : 8 });
      c.fill();
      c.restore();
    }
    const pad = e.colorFondo ? Math.min(8, h * 0.08) : 0;
    const gx = x + pad, gy = y + pad, gw = w - 2 * pad, gh = h - 2 * pad;
    if (e.rejilla) {
      c.save();
      c.strokeStyle = e.colorRejilla || 'rgba(255,255,255,0.08)';
      c.lineWidth = 1;
      for (let q = 1; q <= 3; q++) { const yy = Math.round(gy + (gh * q) / 4) + 0.5; c.beginPath(); c.moveTo(gx, yy); c.lineTo(gx + gw, yy); c.stroke(); }
      c.restore();
    }
    const validos = datos.filter((v) => v != null);
    if (!validos.length) return;
    const unidad = (METRICAS[e.metrica] || {}).unidad;
    let min = e.min, max = e.max;
    if (min == null || max == null) {
      if (unidad === '%' && !e.sensor) { if (min == null) min = 0; if (max == null) max = 100; }
      else {
        const lo = Math.min(...validos), hi = Math.max(...validos);
        const m = (hi - lo) * 0.15 || Math.abs(hi) * 0.1 || 1;
        if (min == null) min = Math.max(lo >= 0 ? 0 : -Infinity, lo - m);
        if (max == null) max = hi + m;
      }
    }
    const fy = (v) => gy + gh - Math.max(0, Math.min(1, (v - min) / ((max - min) || 1))) * gh;
    const paso = gw / (n - 1);
    const x0 = gx + gw - (datos.length - 1) * paso; // lo mas nuevo, a la derecha
    const color = e.color || '#C6FF3D';
    const colorPlano = Array.isArray(color) ? color[color.length - 1] : color;
    const estilo = e.estilo || 'area';
    c.save();
    c.beginPath(); c.rect(gx - 1, gy - (e.grosor || 2), gw + 2, gh + 2 * (e.grosor || 2)); c.clip();
    if (estilo === 'barras') {
      const bw = Math.max(1, paso * 0.7);
      c.fillStyle = this.pintura(color, 0, gy + gh, 0, gy);
      datos.forEach((v, i) => { if (v == null) return; const yy = fy(v); c.fillRect(x0 + i * paso - bw / 2, yy, bw, gy + gh - yy); });
      c.restore();
      return;
    }
    // trazo (con curvas suaves entre muestras)
    const pts = [];
    datos.forEach((v, i) => { if (v != null) pts.push([x0 + i * paso, fy(v)]); });
    const trazar = () => {
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [xa, ya] = pts[i - 1], [xb, yb] = pts[i];
        if (e.suave === false) c.lineTo(xb, yb);
        else { const xm = (xa + xb) / 2; c.bezierCurveTo(xm, ya, xm, yb, xb, yb); }
      }
    };
    if (estilo === 'area' && pts.length > 1) {
      c.beginPath();
      trazar();
      c.lineTo(pts[pts.length - 1][0], gy + gh);
      c.lineTo(pts[0][0], gy + gh);
      c.closePath();
      const g = c.createLinearGradient(0, gy, 0, gy + gh);
      g.addColorStop(0, conAlfa(colorPlano, e.opacidadArea != null ? e.opacidadArea : 0.35));
      g.addColorStop(1, conAlfa(colorPlano, 0));
      c.fillStyle = g;
      c.fill();
    }
    if (pts.length > 1) {
      this.conBrillo(e, (k) => {
        k.beginPath();
        trazar();
        k.lineWidth = e.grosor || 2;
        k.lineJoin = 'round'; k.lineCap = 'round';
        k.strokeStyle = this.pintura(color, gx, 0, gx + gw, 0);
        k.stroke();
      });
    }
    if (e.punto !== false && pts.length) { // punto en el ultimo valor
      const [px, py] = pts[pts.length - 1];
      c.fillStyle = colorPlano;
      c.beginPath(); c.arc(px, py, Math.max(2.5, (e.grosor || 2) * 1.4), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /*
   * Imagen o video dentro de una forma: se recorta a la silueta del panel (esquinas incluidas).
   * "ajusteMedio": cover (llena, recorta lo que sobra) | contain (entero, con margen) | estirar.
   * El relleno de la forma, si tiene, queda encima como un tinte (con su opacidad).
   */
  dibujarMedioForma(c, e, i, w, h) {
    let fuente = null;
    let iw, ih;
    if (e.video) {
      const v = this.videoForma(e, i, w, h);
      if (!v) return;
      if (!this.redibujando && !this.animPausadas) {
        const b = v.lector.siguiente();
        if (b) v.k.putImageData(new ImageData(new Uint8ClampedArray(b.buffer, b.byteOffset, b.length), v.lector.w, v.lector.h), 0, 0);
        if (b) v.listo = true;
      }
      if (!v.listo) return;
      fuente = v.lienzo; iw = v.lector.w; ih = v.lector.h;
      c.save();
      trazarForma(c, e.x, e.y, w, h, e.esquinas);
      c.clip();
      c.globalAlpha *= e.opacidadMedio != null ? e.opacidadMedio : 1;
      c.drawImage(fuente, e.x, e.y, w, h); // el video ya viene ajustado a la forma
      c.restore();
      return;
    }
    fuente = this.imagenes.get(e.imagen);
    if (!fuente) return;
    iw = fuente.width; ih = fuente.height;
    const aj = e.ajusteMedio || 'cover';
    let dw = w, dh = h;
    if (aj !== 'estirar') {
      const k = aj === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      dw = iw * k; dh = ih * k;
    }
    c.save();
    trazarForma(c, e.x, e.y, w, h, e.esquinas);
    c.clip();
    c.globalAlpha *= e.opacidadMedio != null ? e.opacidadMedio : 1;
    c.drawImage(fuente, e.x + (w - dw) / 2, e.y + (h - dh) / 2, dw, dh);
    c.restore();
  }

  // Un lector de video por forma (se reinicia si cambia el archivo, el tamano o el ajuste)
  videoForma(e, i, w, h) {
    const ruta = this.ruta(e.video);
    const clave = this.claveElemento(e, i) + '|' + [ruta, Math.round(w), Math.round(h), e.ajusteMedio || 'cover', e.inicioVideo || 0].join('|');
    if (!this.videosForma) this.videosForma = new Map();
    let v = this.videosForma.get(clave);
    if (v) { v.usado = true; return v; }
    if (!fs.existsSync(ruta)) return null;
    const lector = new LectorVideo({ ruta, fps: Math.min(30, this.fpsObjetivo()), ajuste: e.ajusteMedio || 'cover', ancho: w, alto: h, inicio: Number(e.inicioVideo) || 0 });
    lector.iniciar();
    const lienzo = createCanvas(lector.w, lector.h);
    v = { lector, lienzo, k: lienzo.getContext('2d'), listo: false, usado: true };
    this.videosForma.set(clave, v);
    return v;
  }

  // Cierra los videos de formas que ya no estan en el diseno
  limpiarVideosForma(todos = false) {
    if (!this.videosForma) return;
    for (const [k, v] of this.videosForma) {
      if (todos || !v.usado) { v.lector.detener(); this.videosForma.delete(k); }
      else v.usado = false;
    }
  }

  /*
   * opc.redibujo: vuelve a dibujar el cuadro actual sin avanzar nada (ni el video ni las animaciones)
   * opc.ocultar: indice o lista de indices que no se dibujan (vista previa mientras se arrastra en la app)
   */
  dibujarFrame(opc = {}) {
    const c = this.ctx;
    const redibujo = !!opc.redibujo;
    const ahora = performance.now();
    const dtAntes = this.dtAnim;
    if (redibujo) this.dtAnim = 0;
    else {
      this.dtAnim = this.tFrame && !this.animPausadas ? (ahora - this.tFrame) / 1000 : 0;
      this.tFrame = ahora;
    }
    const ocultar = opc.ocultar == null ? null : new Set([].concat(opc.ocultar));
    this.redibujando = redibujo;
    try { this.dibujarCapas(c, redibujo, ocultar); } finally { this.redibujando = false; if (redibujo) this.dtAnim = dtAntes; }
    if (this.trans) this.componerTransicion();
    // cada ~2 s se cierran los videos de formas que dejaron de dibujarse
    if (!redibujo && this.videosForma && this.videosForma.size && ahora - (this.tLimpiezaVideos || 0) > 2000) { this.tLimpiezaVideos = ahora; this.limpiarVideosForma(); }
  }

  dibujarCapas(c, redibujo, ocultar) {
    if (!redibujo) this.hayMarquesina = false;
    // Capa fija guardada: se pega y se dibuja encima solo lo que cambia
    const fija = c === this.ctx ? this.capaFija() : null;
    if (fija && fija.set.size && !(ocultar && [...ocultar].some((i) => fija.set.has(i)))) {
      if (this.cacheFija && this.cacheFija.clave === fija.clave) {
        c.globalAlpha = 1;
        c.drawImage(this.cacheFija.lienzo, 0, 0);
      } else {
        this.dibujarBase(c, redibujo, null, fija.set, true);
        const lienzo = (this.cacheFija && this.cacheFija.lienzo) || createCanvas(this.W, this.H);
        const k = lienzo.getContext('2d');
        k.clearRect(0, 0, this.W, this.H);
        k.drawImage(this.canvas, 0, 0);
        this.cacheFija = { clave: fija.clave, lienzo };
      }
      this.dibujarLista(c, fija.set, false);
    } else {
      this.dibujarBase(c, redibujo, ocultar, null, false);
    }
  }

  // solo=true: dibuja solo los indices de "indices"; solo=false: todos menos esos
  dibujarLista(c, indices, solo) {
    const els = this.diseno.elementos;
    for (let i = 0; i < els.length; i++) {
      const e = els[i];
      if (indices && indices.has(i) !== solo) continue;
      const alfa = this.opacidadCondicional(e, i);
      if (alfa <= 0.001) continue;
      c.save();
      c.globalAlpha = alfa;
      this.dibujarElemento(e, i);
      c.restore();
    }
  }

  // Fondo + elementos (ver dibujarLista). Sin "indices" y solo=false: todos menos "ocultar".
  dibujarBase(c, redibujo, ocultar, indices, solo) {
    const f = this.diseno.fondo, z = this.zonaFondo();
    c.globalAlpha = 1;
    c.fillStyle = f.color || '#000000';
    c.fillRect(0, 0, this.W, this.H);
    if (f.tipo === 'externo') {
      if (this.cuadroExterno) c.putImageData(this.cuadroExterno, 0, 0);
    } else if (this.lector && redibujo) {
      if (this.ultimoFrame) c.putImageData(this.ultimoFrame, z.x, z.y);
    } else if (this.lector) {
      let buf = null;
      if (this.animPausadas && this.ultimoFrame) {
        // modo juego: el video se congela; ffmpeg se detiene solo al llenarse su buffer
      } else if (this.fpsFuente) {
        // cuadro que corresponde a este envio: floor(k * fuente / envio)
        const objetivo = Math.floor(this.kEnvio * this.fpsFuente / this.fpsObjetivo() + 1e-6);
        this.kEnvio++;
        while (this.idxFuente < objetivo) {
          const b = this.lector.siguiente();
          if (!b) break; // ffmpeg aun no lo entrega
          buf = b;
          this.idxFuente++;
        }
        if (this.idxFuente < objetivo && this.ultimoFrame) this.repetidos++;
      } else {
        buf = this.lector.siguiente();
        if (!buf && this.ultimoFrame) this.repetidos++;
      }
      if (buf) this.ultimoFrame = new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, z.ancho * z.alto * 4), z.ancho, z.alto);
      if (this.ultimoFrame) c.putImageData(this.ultimoFrame, z.x, z.y);
    } else if (this.fondoImg) {
      c.drawImage(this.fondoImg, z.x, z.y);
    }
    if (solo) this.dibujarLista(c, indices, true);
    else this.dibujarLista(c, ocultar, false);
  }

  // Vista previa sin un elemento (el que se arrastra): reusa el cuadro actual, no avanza nada.
  // Despues el siguiente cuadro normal lo vuelve a dibujar todo.
  renderPreviaSin(indice) {
    this.dibujarFrame({ redibujo: true, ocultar: indice });
    return this.canvas.toBuffer('image/jpeg', Math.min(this.diseno.calidad, 90));
  }

  /*
   * Recorte de un solo elemento, con fondo transparente, para moverlo en la app sin esperar al motor.
   * { png, x, y, ancho, alto } en coordenadas del LCD.
   */
  sprite(indice) {
    const e = this.diseno.elementos[indice];
    const l = this.limites()[indice];
    if (!e || !l || e.activo === false) return null;
    const halo = e.brillo && typeof e.brillo === 'object' ? e.brillo.radio || 10 : Number(e.brillo) || 0;
    const pad = Math.ceil(Math.max(12, halo * 1.5, e.grosor || 0) + 4);
    const x0 = Math.floor(l.x - pad), y0 = Math.floor(l.y - pad);
    const w = Math.max(1, Math.ceil(l.ancho + 2 * pad)), h = Math.max(1, Math.ceil(l.alto + 2 * pad));
    const lienzo = createCanvas(w, h);
    const k = lienzo.getContext('2d');
    k.translate(-x0, -y0);
    const ctx = this.ctx, dt = this.dtAnim;
    this.ctx = k; this.dtAnim = 0; this.redibujando = true;
    try { this.dibujarElemento(e, indice); } finally { this.ctx = ctx; this.dtAnim = dt; this.redibujando = false; }
    return { png: lienzo.toBuffer('image/png'), x: x0, y: y0, ancho: w, alto: h };
  }

  // Dibuja y devuelve el JPEG listo para enviar (baseline)
  /*
   * Pantalla (lo manda la app): { brilloMax: 0-100 o null (modo noche), negro: true (PC inactiva o
   * bloqueada) }. Usa el mismo comando de brillo de siempre, con valores de su rango normal.
   */
  setPantalla(p = {}) {
    this.pantalla = { brilloMax: p.brilloMax == null ? null : Math.max(0, Math.min(100, Number(p.brilloMax))), negro: !!p.negro };
    this.ultJpeg = null;
  }
  brilloEfectivo() {
    const p = this.pantalla || {};
    if (p.negro) return 0;
    const b = this.diseno.brillo != null ? this.diseno.brillo : 100;
    return p.brilloMax == null ? b : Math.min(b, p.brilloMax);
  }

  renderJPEG() {
    if (this.pantalla && this.pantalla.negro) {
      if (!this.jpegNegro) { const k = createCanvas(this.W, this.H); const g = k.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, this.W, this.H); this.jpegNegro = k.toBuffer('image/jpeg', 80); }
      return this.jpegNegro;
    }
    this.dibujarFrame();
    const px = this.canvas.data();
    const calidad = this.diseno.calidad;
    if (this.diseno.ahorroCpu !== false && this.ultJpeg && this.ultPx && this.ultCalidad === calidad && px.equals(this.ultPx)) {
      this.reusados = (this.reusados || 0) + 1;
      return this.ultJpeg;
    }
    const jpeg = this.canvas.toBuffer('image/jpeg', calidad);
    if (!this.ultPx || this.ultPx.length !== px.length) this.ultPx = Buffer.allocUnsafe(px.length);
    this.ultPx.set(px);
    this.ultJpeg = jpeg;
    this.ultCalidad = calidad;
    return jpeg;
  }

  /* --- bucle de envio --- */
  // salida: { iniciar(angulo,brillo), enviarFrame(jpeg), setBrilloAngulo(), cerrar() }
  async ejecutar(salida, { segundos = 0, alFrame = null, recargar = true } = {}) {
    await salida.iniciar(this.diseno.angulo, this.diseno.brillo);
    let { brillo, angulo } = this.diseno;
    this.parar = false;
    const fin = segundos > 0 ? performance.now() + segundos * 1000 : Infinity;
    const stats = {
      frames: 0, bytes: 0, msRender: 0, msEnvio: 0, inicio: Date.now(),
      // regularidad: intervalo entre envios consecutivos
      nIntervalos: 0, sumaInt: 0, sumaInt2: 0, maxInt: 0, tarde: 0, repetidos: 0,
    };
    this.repetidos = 0;
    this.reusados = 0;
    let proximo = performance.now();
    let ultimoEnvio = null;
    const recientes = [];
    let periodoPrevio = null;
    let ultimoCheck = 0;

    while (!this.parar && performance.now() < fin) {
      if (recargar && performance.now() - ultimoCheck > 500) {
        ultimoCheck = performance.now();
        if (await this.recargarSiCambio()) ultimoEnvio = null; // el cambio de diseno no cuenta como tiron
      }
      const brilloReal = this.brilloEfectivo();
      if (brilloReal !== brillo || this.diseno.angulo !== angulo) {
        brillo = brilloReal; angulo = this.diseno.angulo;
        await salida.setBrilloAngulo(angulo, brillo);
      }
      // LCD desconectado (suspension, cable, otro programa): no se dibuja nada hasta que vuelva
      if (salida.listo === false) {
        await sleep(200);
        ultimoEnvio = null;
        recientes.length = 0;
        proximo = performance.now();
        continue;
      }
      this.actualizarModoJuego();
      const periodo = this.pantalla && this.pantalla.negro ? 500 : 1000 / this.fpsObjetivo(); // apagado: 2 cuadros/s bastan
      if (periodo !== periodoPrevio) { periodoPrevio = periodo; ultimoEnvio = null; proximo = performance.now(); }

      // 1) se dibuja ANTES de que toque enviar, 2) se espera al instante exacto, 3) se envia.
      // Asi el tiempo de render no altera el ritmo con el que llegan los frames al LCD.
      const t0 = performance.now();
      const jpeg = this.renderJPEG();
      stats.msRender += performance.now() - t0;
      await esperarHasta(proximo, this.animado ? 3 : this.conMovimiento || this.tieneAnimaciones ? 1 : 0);

      const t1 = performance.now();
      const ok = await salida.enviarFrame(jpeg);
      if (ok === false) { stats.perdidos = (stats.perdidos || 0) + 1; continue; }
      stats.msEnvio += performance.now() - t1;
      stats.frames++;
      stats.bytes += jpeg.length;
      if (ultimoEnvio !== null) {
        const d = t1 - ultimoEnvio;
        stats.nIntervalos++; stats.sumaInt += d; stats.sumaInt2 += d * d;
        if (d > stats.maxInt) stats.maxInt = d;
        if (d > periodo * 1.5) stats.tarde++;
      }
      ultimoEnvio = t1;
      // fps de los ultimos ~2 s (el promedio total engana tras una pausa o suspension)
      recientes.push(t1);
      if (recientes.length > 49) recientes.shift();
      stats.fpsReciente = recientes.length > 1 ? ((recientes.length - 1) * 1000) / (t1 - recientes[0]) : 0;
      stats.repetidos = this.repetidos;
      stats.reusados = this.reusados || 0;
      if (alFrame) alFrame(jpeg, stats);

      proximo += periodo;
      if (performance.now() - proximo > periodo) proximo = performance.now(); // muy atrasado: no acumular
    }
    stats.segundos = (Date.now() - stats.inicio) / 1000;
    if (stats.nIntervalos) {
      stats.intervaloMedio = stats.sumaInt / stats.nIntervalos;
      stats.desviacion = Math.sqrt(Math.max(0, stats.sumaInt2 / stats.nIntervalos - stats.intervaloMedio ** 2));
    }
    return stats;
  }

  async cerrar() {
    this.parar = true;
    if (this.timerSens) clearInterval(this.timerSens);
    if (this.sens && this.sens.prov.cerrar) this.sens.prov.cerrar();
    if (this.lector) this.lector.detener();
    this.limpiarVideosForma(true);
    if (this.medios) { this.medios.detener(); this.medios = null; }
    if (this.clima) { this.clima.detener(); this.clima = null; }
  }
}

module.exports = { Motor, formatearFecha, normalizarDiseno, VERSION_DISENO, METRICAS, W, H };
