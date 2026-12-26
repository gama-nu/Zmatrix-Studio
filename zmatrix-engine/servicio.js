'use strict';
/*
 * Servicio del motor: corre en su PROPIO proceso (lo arranca cliente.js con fork) para que la app
 * nunca se trabe mientras se dibuja a 24 fps. Se controla con mensajes.
 *
 * App -> servicio  { cmd, ... }
 *   iniciar      { diseno, baseDir, datosDir, sim, simJuego, previaFps, sinLcd }   arranca motor + LCD (sinLcd: solo dibuja)
 *   diseno       { diseno }        reemplaza el diseno (moverse en el editor no reinicia el video)
 *   lcd          { activo }        enviar o no al LCD (la vista previa sigue igual)
 *   previa       { activa, fps }   mandar o no cuadros de vista previa a la app
 *   audio         { audio }        espectro y onda de la musica (lo manda la app)
 *   ocultarPrevia { indice|[..]|null } vista previa sin esos elementos (arrastre en la app)
 *   recargarFondo {}               vuelve a abrir el fondo (usa la copia optimizada si ya existe)
 *   datos        { datos }         datos externos, p. ej. { audioGraves: 40 } (audio en el futuro)
 *   sensoresApp  { datos }         sensores leidos por otro motor (diseno.sensores.origen = 'app')
 *   pedir        { que }           { clima, medios }: leerlos aunque el diseno no los use (pantallas web)
 *   cuadro       { rgba }          fondo "externo": Buffer RGBA 480x480 (visualizador de la app)
 *   consulta     { id, que }       que = 'limites' | 'sensores' | 'entorno' | 'portada' | 'listaSensores' | 'lcd' | 'fuentes' -> respuesta
 *   detener      {}                cierra todo y termina el proceso
 *
 * Servicio -> app  { ev, ... }
 *   listo, estado { usb, motivo }, cuadro { jpeg }, stats { ... } (1 vez por segundo),
 *   faltan { archivos: [rutas] } (medios del diseno que no existen; [] cuando ya no falta nada),
 *   modo { ahorro }, respuesta { id, datos | error }, error { mensaje }, fin
 */
const path = require('path');
const { Motor } = require('./motor');
const { ConexionLCD } = require('./usb');

let motor = null;
let lcd = null;
let enLcd = true;
const previa = { activa: true, fps: 12, ultimo: 0, ultJpeg: null };
// % de un nucleo que uso este proceso (motor) desde la ultima consulta
let cpuAntes = process.cpuUsage(), tCpuAntes = performance.now();
function cpuProceso() {
  const c = process.cpuUsage(cpuAntes), t = performance.now();
  const pct = (c.user + c.system) / 10 / Math.max(1, t - tCpuAntes);
  cpuAntes = process.cpuUsage(); tCpuAntes = t;
  return Math.round(pct * 10) / 10;
}

const enviar = (m) => { if (process.connected) process.send(m); };

// Salida para el motor: siempre dibuja si hay vista previa abierta; al LCD solo si esta conectado
const salida = {
  get listo() { return previa.activa || (enLcd && lcd.listo); },
  iniciar: async (angulo, brillo) => { if (enLcd) await lcd.iniciar(angulo, brillo); else Object.assign(lcd, { angulo, brillo }); },
  setBrilloAngulo: (angulo, brillo) => lcd.setBrilloAngulo(angulo, brillo),
  enviarFrame: async (jpeg) => { if (enLcd && lcd.listo) await lcd.enviarFrame(jpeg); return true; },
};

async function iniciar(m) {
  let usbLib;
  if (process.env.ZMATRIX_USB_MODULO) { // pruebas: USB simulado
    const Mod = require(process.env.ZMATRIX_USB_MODULO);
    usbLib = global.__usbFalso = new Mod.UsbFalso();
  }
  if (m.sinLcd) enLcd = false; // motor auxiliar: solo dibuja para la app
  lcd = new ConexionLCD({ usbLib });
  lcd.on('estado', (usb, motivo) => enviar({ ev: 'estado', usb, motivo }));
  if (m.previaFps) previa.fps = m.previaFps;
  motor = new Motor(m.diseno || {}, { baseDir: m.baseDir || path.join(__dirname), datosDir: m.datosDir || null, simSensores: !!m.sim, simJuego: !!m.simJuego, formaLibre: !!m.sinLcd });
  motor.alCambiarModo = (ahorro) => enviar({ ev: 'modo', ahorro });
  motor.alFaltarMedio = (archivos) => enviar({ ev: 'faltan', archivos }); // la app avisa (el motor sigue, en negro)
  await motor.iniciar();
  enviar({ ev: 'listo', version: require('./package.json').version });
  let segundo = Date.now();
  motor.ejecutar(salida, {
    segundos: 0,
    recargar: false,
    alFrame: (jpeg, st) => {
      const ahora = Date.now();
      if (previa.activa && ahora - previa.ultimo >= 1000 / previa.fps) {
        previa.ultimo = ahora;
        // mientras la app arrastra un elemento, la vista previa va sin el (la app lo dibuja en su lugar)
        const sin = previa.ocultar != null ? previa.ocultar : null;
        const j = sin != null ? motor.renderPreviaSin(sin) : jpeg;
        // cuadro identico al ultimo enviado (el motor reusa el mismo JPEG): no hace falta mandarlo
        if (j !== previa.ultJpeg || sin != null) enviar({ ev: 'cuadro', jpeg: j, sin }); // sin: indice que falta en este cuadro (o null)
        previa.ultJpeg = sin != null ? null : j;
      }
      if (ahora - segundo >= 1000) {
        segundo = ahora;
        enviar({ ev: 'stats', fps: +(st.fpsReciente || 0).toFixed(1), memoriaMB: Math.round(process.memoryUsage().rss / 1048576), kb: Math.round(st.bytes / st.frames / 1024),
          desviacion: st.nIntervalos ? +Math.sqrt(Math.max(0, st.sumaInt2 / st.nIntervalos - (st.sumaInt / st.nIntervalos) ** 2)).toFixed(2) : null,
          usb: lcd.estado, ahorro: !!motor.enAhorro, repetidosPct: st.frames ? Math.round(100 * (st.reusados || 0) / st.frames) : 0, cpuPct: cpuProceso(), fpsObjetivo: motor.fpsObjetivo(), optimizado: !!motor.usaOptimizado,
          // hay un juego al frente (para el cambio automatico de diseno), aunque el diseno no use el modo juego
          juego: motor.ultimoJuego != null && performance.now() - motor.ultimoJuego < 3000, fpsJuego: Math.round(motor.datos.fps || 0),
          sensores: motor.sens ? motor.sens.nombre : '' });
      }
    },
  }).catch((e) => enviar({ ev: 'error', mensaje: 'El motor se detuvo: ' + e.message }));
}

async function consulta(m) {
  try {
    let datos;
    if (m.que === 'limites') datos = motor.limites();
    else if (m.que === 'sensores') { datos = { ...motor.datos }; delete datos.todos; }
    else if (m.que === 'entorno') { // clima y cancion, para las pantallas web
      const s = motor.medios;
      datos = { clima: motor.clima ? motor.clima.datos : {}, cancion: s ? { ...s.actual, progreso: s.progreso(), portada: s.portada ? s.marca + '-' + s.vPortada : null } : null };
    }
    else if (m.que === 'portada') datos = motor.medios ? motor.medios.portada : null;
    else if (m.que === 'lcd') datos = { estado: lcd.estado, motivo: lcd.motivo, brillo: lcd.brillo, angulo: lcd.angulo, reconexiones: lcd.reconexiones, enviando: enLcd };
    else if (m.que === 'fuentes') {
      // incluidas: las de la carpeta fuentes/ (con su archivo, para mostrarlas en la app); sistema: el resto
      const dir = path.join(motor.baseDir, 'fuentes');
      const archivos = require('fs').existsSync(dir) ? require('fs').readdirSync(dir).filter((f) => /\.(ttf|otf)$/i.test(f)) : [];
      const incluidas = archivos.map((a) => ({ familia: path.basename(a, path.extname(a)), archivo: a })).sort((x, y) => x.familia.localeCompare(y.familia));
      const ya = new Set(incluidas.map((x) => x.familia));
      const sistema = [...new Set(require('@napi-rs/canvas').GlobalFonts.families.map((f) => f.family))].filter((f) => !ya.has(f)).sort((x, y) => x.localeCompare(y));
      datos = { incluidas, sistema };
    }
    else if (m.que === 'sprite') {
      const r = motor.sprite(m.indice);
      datos = r ? { ...r, png: r.png.toString('base64') } : null;
    }
    else if (m.que === 'iconos') { // vistas previas para el selector de la app: { nombre: { titulo, png(base64) } }
      const { LISTA_ICONOS } = require('./iconos');
      const { createCanvas } = require('@napi-rs/canvas');
      const { dibujarIcono } = require('./iconos');
      datos = {};
      for (const [n, titulo] of LISTA_ICONOS) {
        const c = createCanvas(56, 56);
        dibujarIcono(c.getContext('2d'), { icono: n, x: 28, y: 28, tam: 44, color: m.color || '#E8EAED', color2: m.color2 || '#C6FF3D', grosor: 6 }, { angulo: 0.3, t: 0, nivel: 0.6 });
        datos[n] = { titulo, png: c.toBuffer('image/png').toString('base64') };
      }
    }
    else if (m.que === 'miniatura') datos = await miniatura(m.diseno, m.tam || 240);
    else if (m.que === 'forma') datos = await require('./formas').darForma(m.diseno, m.forma, m.modo, { cacheTinta: motor.cacheTinta || (motor.cacheTinta = new Map()), baseDir: motor.baseDir, datosDir: motor.datosDir });
    else if (m.que === 'listaSensores') datos = (motor.datos.todos || []).map((s) => ({ nombre: s.n, valor: s.v }));
    else throw new Error('consulta desconocida: ' + m.que);
    enviar({ ev: 'respuesta', id: m.id, datos });
  } catch (e) {
    enviar({ ev: 'respuesta', id: m.id, error: e.message });
  }
}

/*
 * Miniatura de un diseno (para la galeria de la app): un motor aparte, con sensores simulados y sin LCD,
 * corre un momento (para que el video y las animaciones arranquen) y devuelve un JPEG pequeno en base64.
 * Va en cola: una a la vez, para no quitarle CPU al LCD.
 */
let colaMiniaturas = Promise.resolve();
function miniatura(diseno, tam) {
  const trabajo = colaMiniaturas.then(async () => {
    const { Motor } = require('./motor');
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const m = new Motor(diseno, { baseDir: motor.baseDir, datosDir: motor.datosDir, simSensores: true, formaLibre: true });
    let ult = null;
    try {
      await m.iniciar();
      const salidaFalsa = { listo: true, iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async () => true, cerrar: async () => {} };
      await m.ejecutar(salidaFalsa, { segundos: 0.7, recargar: false, alFrame: (j) => { ult = j; } });
    } finally { try { await m.cerrar(); } catch (_) {} }
    if (!ult) ult = m.renderJPEG();
    const img = await loadImage(ult);
    const k = tam / Math.min(img.width, img.height); // tam: el lado corto
    const c = createCanvas(Math.round(img.width * k), Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toBuffer('image/jpeg', 82).toString('base64');
  });
  colaMiniaturas = trabajo.catch(() => {});
  return trabajo;
}

async function detener() {
  try { if (motor) { motor.parar = true; await motor.cerrar(); } } catch (_) {}
  try { if (lcd) await lcd.cerrar(); } catch (_) {}
  enviar({ ev: 'fin' });
  setTimeout(() => process.exit(0), 50);
}

process.on('message', async (m) => {
  try {
    switch (m && m.cmd) {
      case 'iniciar': await iniciar(m); break;
      case 'diseno': await motor.setDiseno(m.diseno, { transicion: m.transicion }); break;
      case 'pantalla': motor.setPantalla(m.pantalla || {}); break; // modo noche / apagado
      case 'recargarFondo': await motor.prepararFondo(); break; // p. ej. al terminar la copia optimizada del video
      case 'lcd':
        enLcd = !!m.activo;
        if (enLcd && lcd.estado === 'cerrado') await lcd.iniciar(motor.diseno.angulo, motor.diseno.brillo);
        if (!enLcd) await lcd.cerrar(); // libera el LCD: vuelve a su logo y otro programa puede usarlo
        break;
      case 'previa': previa.activa = m.activa !== false; previa.ultJpeg = null; if (m.fps) previa.fps = m.fps; break;
      case 'audio': motor.setAudio(m.audio); break; // bandas y onda de lo que suena en la PC
      case 'ocultarPrevia': { // un indice o una lista (seleccion multiple)
        const l = [].concat(m.indice == null ? [] : m.indice).filter(Number.isInteger);
        previa.ocultar = l.length ? l : null;
        break;
      }
      case 'datos': motor.setDatosExternos(m.datos || {}); break;
      case 'sensoresApp': require('./sensores').deApp.valores = m.datos || {}; break;
      case 'pedir': motor.pedir(m.que); break;
      case 'cuadro': motor.setCuadroExterno(m.rgba ? Buffer.from(m.rgba) : null); break;
      case 'consulta': await consulta(m); break;
      case 'detener': await detener(); break;
      default: enviar({ ev: 'error', mensaje: 'comando desconocido: ' + (m && m.cmd) });
    }
  } catch (e) {
    enviar({ ev: 'error', mensaje: e.message });
  }
});

process.on('disconnect', () => detener()); // si la app se cierra o falla, se libera el LCD
