'use strict';
/*
 * Zmatrix - motor de envio al LCD MasterLiquid 360
 *
 *   node zmatrix.js info                          comprueba que se abre el dispositivo (no envia nada)
 *   node zmatrix.js sensores                      imprime los valores de sensores que lee el motor
 *   node zmatrix.js sensores --lista              lista TODOS los sensores de LibreHardwareMonitor
 *   node zmatrix.js sensores --esperar 10         espera 10 s (para cambiar a un juego) y mide sus FPS
 *   node zmatrix.js previa disenos\datos.json     renderiza sin LCD y guarda salida\previa.jpg
 *   node zmatrix.js correr disenos\datos.json     envia el diseno al LCD (Ctrl+C para detener)
 *   node zmatrix.js correr activo                 envia el diseno que elegiste en Zmatrix Studio (activo.txt)
 *   node zmatrix.js optimizar disenos\datos.json  crea la copia 480x480 del video de fondo (menos CPU)
 *
 * Opciones: --seg N (duracion, 0 = sin limite)   --sim (sensores simulados)   --juego (finge un juego abierto)
 */
const fs = require('fs');
const path = require('path');
const { Motor } = require('./motor');
const { crearSensores, listarLHM } = require('./sensores');

const args = process.argv.slice(2);
const modo = args[0];
const flag = (n) => args.includes('--' + n);
const valor = (n, def) => { const i = args.indexOf('--' + n); return i > -1 ? Number(args[i + 1]) : def; };
// Datos del usuario (disenos, medios, cache): los guarda Zmatrix Studio en %APPDATA%\zmatrix-studio
const DATOS = process.env.APPDATA ? path.join(process.env.APPDATA, 'zmatrix-studio') : null;
const datosDir = DATOS && fs.existsSync(path.join(DATOS, 'disenos')) ? DATOS : null;
const posicionales = args.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1].startsWith('--') && /^\d/.test(a)));

// Resume que tan parejo fue el ritmo de envio (lo que el ojo percibe como fluidez)
function reporteRegularidad(st, motor) {
  if (!st.nIntervalos) return 'Regularidad: sin datos suficientes.';
  const ideal = 1000 / motor.fpsObjetivo();
  return `Regularidad: intervalo medio ${st.intervaloMedio.toFixed(1)} ms (ideal ${ideal.toFixed(1)}), ` +
    `desviacion ${st.desviacion.toFixed(2)} ms, maximo ${st.maxInt.toFixed(1)} ms, ` +
    `envios tarde ${st.tarde}, cuadros atrasados ${st.repetidos}`;
}

// Traduce los errores de libusb mas comunes a algo accionable
function explicarError(e) {
  const m = String((e && e.message) || e);
  if (/LIBUSB_ERROR_ACCESS|LIBUSB_ERROR_BUSY/.test(m)) return 'El LCD esta ocupado por otro programa (' + m + '). Cierra MasterCenter por completo, tambien en la bandeja del sistema, y reintenta.';
  if (/LIBUSB_ERROR_NOT_FOUND|LIBUSB_ERROR_NO_DEVICE/.test(m)) return 'El LCD no esta disponible (' + m + '). Revisa el cable USB del bloque.';
  if (/LIBUSB_ERROR_TIMEOUT/.test(m)) return 'El LCD dejo de responder (' + m + '). Desconecta y reconecta su USB.';
  return m;
}

function uso() {
  console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^'use strict';\n\/\*\n?/, ''));
}

async function main() {
  if (modo === 'info') {
    const lcd = require('./usb').abrir({ reintentoMs: 100000 });
    await lcd.iniciar();
    console.log(lcd.listo ? 'Dispositivo 38C1:000A abierto e interfaz 0 reclamada correctamente.' : 'No disponible: ' + lcd.motivo);
    await lcd.cerrar();
    return;
  }

  if (modo === 'sensores' && flag('lista')) {
    // todos los sensores de LibreHardwareMonitor, para usarlos en "mapa" del diseno
    try {
      const lista = await listarLHM();
      console.log(lista.join('\n'));
      console.log(`\n${lista.length} sensores. Para usar uno: "sensores": { "mapa": { "cpuFan": "texto del nombre" } }`);
    } catch (e) {
      console.error('LibreHardwareMonitor no responde en http://localhost:8085 (' + e.message + '). Abrelo como administrador y activa Options > Remote Web Server > Run.');
    }
    return;
  }

  if (modo === 'sensores') {
    const s = await crearSensores({ origen: 'auto' }, flag('sim'), __dirname);
    console.log('Origen:', s.nombre);
    await s.prov.leer(); // el primer ciclo calibra el uso de CPU
    const esperar = valor('esperar', 2);
    if (esperar > 2) console.log(`Esperando ${esperar} s: cambia al juego (Alt+Tab) y dejalo en primer plano...`);
    await new Promise((r) => setTimeout(r, esperar * 1000));
    const d = await s.prov.leer();
    delete d.todos; // los ~400 sensores sueltos se ven con --lista
    console.log(d);
    if (s.pm) {
      if (!s.pm.vivo) console.log('PresentMon NO esta corriendo: ' + (s.pm.error.trim() || 'sin detalle') + '\n-> Abre CMD como administrador.');
      else console.log('PresentMon OK. ' + (d.fpsApp ? `Midiendo: ${d.fpsApp}` : 'No hay juego en primer plano. Prueba: node zmatrix.js sensores --esperar 10  y cambia al juego.'));
    }
    s.prov.cerrar();
    return;
  }

  if (modo === 'optimizar') {
    const ruta = posicionales[0];
    if (!ruta || !fs.existsSync(ruta)) { console.error('Indica un diseno: node zmatrix.js optimizar disenos\\datos.json'); process.exit(1); }
    const d = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    const f = d.fondo || {};
    if (f.tipo !== 'video' && f.tipo !== 'gif') { console.log('Este diseno no tiene video de fondo: no hay nada que optimizar.'); return; }
    const base = datosDir || __dirname;
    const enDatos = datosDir && !path.isAbsolute(f.ruta) && fs.existsSync(path.join(datosDir, f.ruta));
    const origen = path.isAbsolute(f.ruta) ? f.ruta : path.join(enDatos ? datosDir : __dirname, f.ruta);
    const { optimizar } = require('./optimizar');
    const t0 = Date.now();
    const dest = await optimizar(origen, f, base, (p) => process.stdout.write(`\rOptimizando ${path.basename(origen)}: ${Math.round(p * 100)}%   `)).promesa;
    console.log(`\nListo en ${((Date.now() - t0) / 1000).toFixed(0)} s: ${path.relative(base, dest)}`);
    return;
  }

  if (modo === 'previa' || modo === 'correr') {
    let ruta = posicionales[0];
    if (ruta === 'activo') {
      const dir = path.join(datosDir || __dirname, 'disenos');
      const f = path.join(dir, 'activo.txt');
      const nombre = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '';
      ruta = nombre ? path.join(dir, nombre + '.json') : '';
      if (!ruta) { console.error('Todavia no eliges un diseno en Zmatrix Studio (activo.txt no existe).'); process.exit(1); }
    }
    if (!ruta || !fs.existsSync(ruta)) {
      console.error('Indica un diseno existente, por ejemplo: node zmatrix.js ' + modo + ' disenos\\datos.json');
      process.exit(1);
    }
    const motor = new Motor(ruta, { baseDir: __dirname, datosDir, simSensores: flag('sim'), simJuego: flag('juego') });
    motor.alCambiarModo = (ahorro) => console.log(ahorro
      ? `\n[modo juego] juego detectado: ahorro a ${motor.modoJuego.fps} fps${motor.modoJuego.pausarAnimaciones !== false ? ', animaciones en pausa' : ''}`
      : '\n[modo normal] sin juego: animacion completa');
    await motor.iniciar();
    console.log(`Diseno: ${path.basename(ruta)} | fondo: ${motor.diseno.fondo.tipo} | sensores: ${motor.sens.nombre}`);
    const fuente = motor.fpsFuente ? ` (archivo: ${+motor.fpsFuente.toFixed(3)} fps)` : '';
    console.log(`Envio: ${+motor.fpsObjetivo().toFixed(3)} fps${motor.diseno.fps === 'auto' ? ' [auto]' : ''}${fuente} | calidad JPEG ${motor.diseno.calidad}`);
    const aviso = motor.avisoCadencia();
    if (aviso) console.warn('Aviso: ' + aviso);

    if (modo === 'previa') {
      fs.mkdirSync('salida', { recursive: true });
      const falsa = { iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async () => {}, cerrar: async () => {} };
      const seg = valor('seg', 3);
      let ultimo = null;
      const st = await motor.ejecutar(falsa, { segundos: seg, recargar: false, alFrame: (j) => { ultimo = j; } });
      await motor.cerrar();
      fs.writeFileSync(path.join('salida', 'previa.jpg'), ultimo);
      console.log(`Previa: ${st.frames} frames en ${st.segundos.toFixed(1)} s (${(st.frames / st.segundos).toFixed(1)} fps), JPEG medio ${Math.round(st.bytes / st.frames / 1024)} KB, render ${(st.msRender / st.frames).toFixed(1)} ms/frame`);
      console.log(reporteRegularidad(st, motor));
      console.log('Guardado: salida\\previa.jpg');
      return;
    }

    const usb = require('./usb').abrir();
    usb.on('estado', (estado, motivo) => {
      const txt = { conectando: 'Conectando con el LCD...', conectado: 'LCD conectado.', esperando: 'Esperando el LCD: ' + motivo + ' (reintento automatico)',
        reconectando: 'Se perdio el LCD: ' + motivo + '. Reconectando...', cerrado: '' }[estado];
      if (txt) console.log('\n[usb] ' + txt);
    });
    const salir = async () => { motor.parar = true; };
    process.on('SIGINT', salir);
    process.on('SIGTERM', salir);
    console.log('Enviando al LCD. Ctrl+C para detener. Al terminar, el firmware deberia volver a su video del logo.');
    let ultimoRegistro = 0;
    try {
      const seg = valor('seg', 0);
      const st = await motor.ejecutar(usb, { segundos: seg, alFrame: (j, s) => {
        // cada 2 s sin importar los fps (a 4 fps del modo juego, contar cuadros tardaba 37 s)
        const ahora = Date.now();
        if (ahora - ultimoRegistro < 2000) return;
        ultimoRegistro = ahora;
        const modoTxt = motor.enAhorro ? 'juego' : 'normal';
        process.stdout.write(`\r${s.frames} frames | ${s.fpsReciente.toFixed(1)} fps | modo ${modoTxt} | ` +
          `FPS juego ${motor.datos.fps > 0 ? Math.round(motor.datos.fps) : '--'} | memoria ${Math.round(process.memoryUsage().rss / 1048576)} MB      `);
      } });
      console.log(`\nListo: ${st.frames} frames en ${st.segundos.toFixed(1)} s (promedio ${(st.frames / st.segundos).toFixed(1)} fps, incluye pausas sin LCD), JPEG medio ${Math.round(st.bytes / st.frames / 1024)} KB, envio ${(st.msEnvio / st.frames).toFixed(1)} ms/frame`);
      console.log(reporteRegularidad(st, motor));
    } catch (e) {
      console.error('\nError: ' + explicarError(e));
    } finally {
      await motor.cerrar();
      await usb.cerrar();
    }
    return;
  }

  uso();
}

main().then(() => process.exit(0)).catch((e) => { console.error(explicarError(e)); process.exit(1); });
