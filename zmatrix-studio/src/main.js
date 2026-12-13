'use strict';
/*
 * Zmatrix Studio — proceso principal de Electron.
 * Arranca el motor (zmatrix-engine) en su propio proceso y un icono en la bandeja de Windows.
 * El editor es una ventana que se crea al pedirla y se destruye al cerrarla (libera su memoria);
 * el LCD sigue funcionando desde la bandeja. "--bandeja" arranca sin abrir el editor.
 * La ventana nunca toca archivos ni USB directamente: todo pasa por la API de preload.js.
 */
const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, shell } = require('electron');
const { execFile } = require('child_process');
const { CapturaAudio, usaMusica } = require('./audio');
const auto = require('./auto');
const os = require('os');
const path = require('path');
const fs = require('fs');
const registro = require('./registro');
const { motorDir } = require('./rutas');
// Motor: instalado va en resources\zmatrix-engine; en desarrollo es la carpeta zmatrix-engine del repo
// (nunca una copia en node_modules, que se quedaba vieja y los arreglos del motor no llegaban).
const MOTOR_DIR = motorDir(app);
const motorMod = (m) => require(path.join(MOTOR_DIR, m));
const { ClienteMotor } = motorMod('cliente');
let optimizarMod = null;
try { optimizarMod = motorMod('optimizar'); } catch (_) {} // motor 1.0.4 o posterior
const galeria = require('./galeria');
const procesos = require('./procesos');
const datos = require('./datos');
const biblioteca = require('./biblioteca');
const PRUEBA = process.env.ZM_PRUEBA ? JSON.parse(process.env.ZM_PRUEBA) : null; // solo pruebas automaticas
if (PRUEBA) process.on('uncaughtException', (e) => { console.error('EXCEPCION', e.message); });

// Datos del usuario en %APPDATA%\zmatrix-studio (fijo: no cambia aunque el instalador le ponga otro nombre a la app).
// Ahi van config, registro, disenos, medios y cache; una actualizacion de la app no los toca (ver datos.js).
app.setPath('userData', PRUEBA && PRUEBA.userData ? PRUEBA.userData : path.join(app.getPath('appData'), 'zmatrix-studio'));
const DATOS_DIR = app.getPath('userData');
const DISENOS_DIR = path.join(DATOS_DIR, 'disenos');
const DISENOS_APP = path.join(MOTOR_DIR, 'disenos'); // predeterminados que trae la app
const BASES = [DATOS_DIR, MOTOR_DIR]; // donde se buscan las rutas relativas (media/...): primero los datos
const rutaMedio = (r) => datos.resolver(r, BASES);
// Orden y grupos de la galeria de Inicio. Empieza con punto: ningun diseno puede llamarse asi
const GALERIA = path.join(DISENOS_DIR, '.galeria.json');
registro.iniciarRegistro(path.join(DATOS_DIR, 'registro'));
try {
  // En la copia de desarrollo (sin instalar) los datos estaban en zmatrix-engine: la primera vez se traen todos
  const r = datos.preparar({ appDisenos: DISENOS_APP, appDir: MOTOR_DIR, datosDir: DATOS_DIR, traerTodo: !app.isPackaged && !PRUEBA, conGaleria: !PRUEBA }); // las pruebas parten sin grupos
  if (r.primeraVez || r.copiados.length) registro.registrar('INFO', 'app', `datos en ${DATOS_DIR}: ${r.primeraVez ? 'primera vez, ' : ''}${r.copiados.length} disenos predeterminados copiados${r.medios ? ', ' + r.medios + ' medios' : ''}`);
} catch (e) { registro.registrar('ERROR', 'app', 'no pude preparar la carpeta de datos: ' + e.message); }

let win = null;
let motor = null;
let bandeja = null;
let sucio = false; // el editor tiene cambios sin guardar
let cerrando = false; // saliendo o reiniciando
let ultimoEstado = null;
let ultimasStats = null;
let ultimosFaltan = []; // medios del diseno en el LCD que no existen (aviso en el editor)
let actualizador = null;
const config = {
  ultimoDiseno: 'panel-cristal-alertas-temp', lcd: true,
  // ajustes globales (pantalla Ajustes): se aplican a todo diseno que llega al motor
  ajustes: { fps: { modo: 'ventanas', solo: [], excluir: [], permitir: [] }, mapa: {}, lhm: { iniciar: true, ocultarIcono: true }, usb: { ocultarIcono: true }, previaFps: 15,
    // transicion al cambiar de diseno (reglas, bandeja, galeria); el carrusel tiene la suya
    transicion: { tipo: 'disolver', ms: 700 },
    alertas: { activo: false, diseno: 'alerta-temperatura', margen: 3, reglas: [{ metrica: 'cpuTemp', mayorQue: 90, activo: true }, { metrica: 'gpuTemp', mayorQue: 85, activo: true }] },
    resumen: { activo: false, diseno: 'resumen-partida', segundos: 20 },
    noche: { activo: false, desde: '23:00', hasta: '07:00', brillo: 20 },
    apagado: { bloqueo: false, inactivoMin: 0 },
    clima: null, // { nombre, lat, lon }
  },
  carruseles: [],      // { id, nombre, disenos: [], segundos, transicion: { tipo, ms } }
  carruselActivo: null,
  // cambio automatico de diseno (pantalla Inicio)
  auto: { activo: false, predeterminado: null, reglas: [] },
};
const rutaConfig = () => path.join(DATOS_DIR, 'config.json');
const DEF_AJUSTES = JSON.parse(JSON.stringify(config.ajustes));
const prog = require('./programador');

// Primera vez (sin config.json): se parte de la configuracion que trae la app (src/config-inicial.json:
// carrusel, alertas, transicion, apagado, color...). No lleva sensores de una placa ni ubicacion del clima.
function leerConfigArchivo() {
  try { return JSON.parse(fs.readFileSync(rutaConfig(), 'utf8')); } catch (_) {}
  if (PRUEBA) return null; // las pruebas automaticas parten de los valores de fabrica
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'config-inicial.json'), 'utf8')); } catch (_) { return null; }
}
function leerConfig() {
  try {
    const c = leerConfigArchivo();
    if (!c) return;
    Object.assign(config, c, {
      ajustes: { ...config.ajustes, ...(c.ajustes || {}), fps: { ...config.ajustes.fps, ...((c.ajustes || {}).fps || {}) }, lhm: { ...config.ajustes.lhm, ...((c.ajustes || {}).lhm || {}) } },
      auto: { ...config.auto, ...(c.auto || {}) },
    });
    for (const k of ['transicion', 'alertas', 'resumen', 'noche', 'apagado']) config.ajustes[k] = { ...DEF_AJUSTES[k], ...(config.ajustes[k] || {}) };
    if (!Array.isArray(config.carruseles)) config.carruseles = [];
  } catch (_) {}
}

// Diseno + ajustes globales: los ajustes del usuario mandan sobre lo que traiga el archivo
// Quita solo el LCD del icono "Quitar hardware de forma segura" (ver zmatrix-engine/iconousb.js)
function iconoUSB(accion) {
  if (process.platform !== 'win32') return;
  try { require(path.join(MOTOR_DIR, 'iconousb.js'))[accion]().then((r) => { if (r && !r.ok && r.motivo !== 'no-windows') console.warn('icono USB:', r.motivo); }); } catch (e) { console.warn('icono USB:', e.message); }
}
function conAjustes(d) {
  if (!d) return d;
  const a = config.ajustes;
  const sens = { ...(d.sensores || {}) };
  const mapa = Object.fromEntries(Object.entries(a.mapa || {}).filter(([, v]) => v));
  if (Object.keys(mapa).length) sens.mapa = { ...(sens.mapa || {}), ...mapa };
  sens.fps = { ...(sens.fps || {}), modo: a.fps.modo, solo: a.fps.solo || [], permitir: a.fps.permitir || [], excluir: [...new Set([...((sens.fps || {}).excluir || []), ...(a.fps.excluir || [])])] };
  sens.lhm = { ...(sens.lhm || {}), iniciar: a.lhm.iniciar !== false, ocultarIcono: a.lhm.ocultarIcono !== false, ...(a.lhm.modo ? { modo: a.lhm.modo } : {}) };
  if (a.clima && a.clima.lat != null) sens.clima = { lat: a.clima.lat, lon: a.clima.lon, nombre: a.clima.nombre };
  return { ...d, sensores: sens };
}
function guardarConfig() {
  try { fs.mkdirSync(path.dirname(rutaConfig()), { recursive: true }); fs.writeFileSync(rutaConfig(), JSON.stringify(config, null, 2)); } catch (_) {}
}

const nombreValido = (n) => typeof n === 'string' && /^[\w\- ]{1,60}$/.test(n);
const rutaDiseno = (n) => path.join(DISENOS_DIR, n + '.json');

// Disenos viejos con medios fuera de Zmatrix (C:\Users\...\Downloads\x.mp4): si el archivo existe se copia
// a la biblioteca (datos\media) y el diseno se guarda con la ruta nueva. Lo que falta se queda igual:
// el motor lo dibuja en negro y la app avisa (ver evento "faltan").
function migrarMedios(nombre, diseno, guardar) {
  try {
    const r = biblioteca.migrarDiseno(diseno, { datosDir: DATOS_DIR, bases: BASES });
    if (r.cambiado) {
      for (const c of r.copiados) registro.registrar('INFO', 'app', `medio copiado a la biblioteca (${nombre}): ${c.de} -> ${c.a}`);
      if (guardar) { try { fs.writeFileSync(rutaDiseno(nombre), JSON.stringify(diseno, null, 2) + '\n'); } catch (e) { registro.registrar('AVISO', 'app', 'no pude guardar ' + nombre + ' con sus medios nuevos: ' + e.message); } }
    }
  } catch (e) { registro.registrar('AVISO', 'app', 'no pude revisar los medios de ' + nombre + ': ' + e.message); }
  return diseno;
}

function leerDiseno(nombre) {
  return migrarMedios(nombre, JSON.parse(fs.readFileSync(rutaDiseno(nombre), 'utf8').replace(/^﻿/, '')), true);
}

function listarDisenos() {
  return fs.readdirSync(DISENOS_DIR).filter((f) => f.endsWith('.json') && !f.startsWith('.')).map((f) => f.slice(0, -5)).sort();
}

// El diseno activo es el que muestra "Zmatrix LCD.bat" (el LCD sin el editor)
function marcarActivo(nombre) {
  try { fs.writeFileSync(path.join(DISENOS_DIR, 'activo.txt'), nombre); } catch (_) {}
}

/* --- copia optimizada del video de fondo (480x480): se crea al guardar --- */
let trabajo = null; // { clave, cancelar }
function optimizarFondo(diseno) {
  if (!optimizarMod) return;
  const f = diseno && diseno.fondo;
  if (!f || (f.tipo !== 'video' && f.tipo !== 'gif') || !f.ruta || f.optimizar === false) return;
  // un medio ya convertido por la biblioteca (480x480 y su tramo) se usa tal cual, sin otra copia en cache\
  if (!(Number(f.inicio) > 0) && !(Number(f.fin) > 0) && !f.recorte) {
    try { if (biblioteca.leerIndice(DATOS_DIR).medios.some((m) => m.convertido && m.archivo === f.ruta)) return; } catch (_) {}
  }
  const origen = rutaMedio(f.ruta);
  const destino = optimizarMod.rutaOptimizada(origen, f, DATOS_DIR);
  if (!destino || fs.existsSync(destino)) return;
  if (trabajo && trabajo.clave === destino) return; // ya se esta creando
  if (trabajo) trabajo.cancelar();
  const archivo = path.basename(origen);
  const t = optimizarMod.optimizar(origen, f, DATOS_DIR, (p) => enviarVentana('optimizar', { estado: 'trabajando', progreso: p, archivo }));
  trabajo = { clave: destino, cancelar: t.cancelar };
  enviarVentana('optimizar', { estado: 'trabajando', progreso: 0, archivo });
  t.promesa.then(() => {
    trabajo = null;
    if (motor) motor.recargarFondo(); // el motor pasa a la copia ligera
    enviarVentana('optimizar', { estado: 'listo', archivo });
    setTimeout(limpiarCacheSinUso, 3000); // la copia de un tramo anterior ya no hace falta
  }).catch((e) => {
    if (trabajo && trabajo.clave === destino) trabajo = null;
    if (e.message !== 'cancelado') enviarVentana('optimizar', { estado: 'error', archivo, mensaje: e.message });
  });
}

function nombreLibre(base) {
  base = (base || 'diseno').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50) || 'diseno';
  let n = base, k = 2;
  while (fs.existsSync(rutaDiseno(n))) n = `${base} ${k++}`;
  return n;
}

const enviarVentana = (canal, ...args) => { if (win && !win.isDestroyed()) win.webContents.send(canal, ...args); };

/* ---------- musica: captura del audio solo si el diseno del LCD la usa ---------- */
let captura = null;
let disenoEnMotor = null;
function revisarAudio(diseno) {
  if (diseno) disenoEnMotor = diseno;
  if (!captura || cerrando) return;
  // tambien hace falta escuchar si una regla automatica depende de la musica
  if (usaMusica(disenoEnMotor) || auto.usaReglaMusica(config.auto)) captura.iniciar(); else captura.detener();
}

/* ---------- cambio automatico de diseno ---------- */
const senales = { ultimoJuego: null, ultimaMusica: null };
let vistaActual = 'inicio';  // vista del editor abierta (las reglas se pausan mientras editas)
let estadoAuto = { regla: null, diseno: null, pausado: false };
function aplicarAuto() {
  if (cerrando || !motor) return;
  const editando = !!(win && !win.isDestroyed() && vistaActual === 'editor');
  const r = auto.evaluar(config.auto, senales, Date.now(), (n) => nombreValido(n) && fs.existsSync(rutaDiseno(n)));
  const pausado = !!(config.auto.activo && (editando || sucio));
  const nuevo = { regla: r ? r.regla : null, diseno: r ? r.diseno : null, pausado, activo: !!config.auto.activo, juego: senales.ultimoJuego != null && Date.now() - senales.ultimoJuego < auto.SOSTENER_MS.juego, musica: senales.ultimaMusica != null && Date.now() - senales.ultimaMusica < auto.SOSTENER_MS.musica };
  // fin de una partida: resumen unos segundos
  const res = config.ajustes.resumen;
  if (jugandoAntes && !nuevo.juego && res.activo && nombreValido(res.diseno) && fs.existsSync(rutaDiseno(res.diseno))) resumenHasta = Date.now() + Math.max(5, Number(res.segundos) || 20) * 1000;
  jugandoAntes = nuevo.juego;
  // carrusel activo
  const car = config.carruseles.find((c) => c.id === config.carruselActivo);
  const existe = (n) => nombreValido(n) && fs.existsSync(rutaDiseno(n));
  let objetivo = null, tr = config.ajustes.transicion, motivo = '';
  const al = config.ajustes.alertas;
  if (alerta.activa && existe(al.diseno)) { objetivo = al.diseno; tr = { tipo: 'desvanecer', ms: 400 }; motivo = 'alerta'; }
  else if (Date.now() < resumenHasta) { objetivo = res.diseno; motivo = 'resumen'; }
  else if (r && r.regla != null) { objetivo = r.diseno; motivo = 'regla'; }
  else if (car && !(editando || sucio)) {
    const n = prog.pasoCarrusel(car, carruselEstado, Date.now(), existe);
    if (n) { objetivo = n; tr = car.transicion || tr; motivo = 'carrusel'; }
  } else if (r) { objetivo = r.diseno; motivo = 'normal'; }
  // al terminar una alerta o el resumen sin nada mas que mostrar, vuelve el diseno de antes
  if (motivo === 'alerta' || motivo === 'resumen') { if (!disenoAntesAviso) disenoAntesAviso = config.ultimoDiseno; }
  else if (disenoAntesAviso) { if (!objetivo) objetivo = disenoAntesAviso; disenoAntesAviso = null; }
  nuevo.carrusel = car ? { id: car.id, nombre: car.nombre, diseno: motivo === 'carrusel' ? objetivo : null } : null;
  nuevo.aviso = motivo === 'alerta' ? 'alerta' : motivo === 'resumen' ? 'resumen' : null;
  if (JSON.stringify(nuevo) !== JSON.stringify(estadoAuto)) { estadoAuto = nuevo; enviarVentana('auto:estado', estadoAuto); }
  if (!objetivo || objetivo === config.ultimoDiseno) return;
  if ((editando || sucio) && motivo !== 'alerta') return; // editando: solo una alerta interrumpe
  cambiarDiseno(objetivo, tr);
}
let jugandoAntes = false, resumenHasta = 0, disenoAntesAviso = null;
const carruselEstado = { id: null, idx: null, desde: 0 };
let alerta = { activa: false };
function estadoCarrusel() { return { activo: config.carruselActivo, carruseles: config.carruseles }; }

/* Alertas: cada 2 s se leen los datos del motor */
let ultimosDatos = null;
async function revisarAlertas() {
  if (cerrando || !motor || !config.ajustes.alertas.activo) { if (alerta.activa) alerta = { activa: false }; return; }
  try { ultimosDatos = await motor.sensores(); } catch (_) { return; }
  const a = prog.evaluarAlerta(config.ajustes.alertas, ultimosDatos, alerta.activa);
  if (a.activa !== alerta.activa) registro.registrar(a.activa ? 'AVISO' : 'INFO', 'app', a.activa ? `alerta: ${a.regla.metrica} = ${Math.round(a.valor)} (limite ${a.regla.mayorQue})` : 'alerta terminada');
  alerta = a;
}

/* Modo noche y apagado: cada 5 s (y al bloquear/desbloquear la PC) */
let pcBloqueada = false, pantallaAntes = '';
// Al apagar, reiniciar o cerrar sesion en Windows: brillo 0 y negro, igual que al bloquear, y asi se queda.
// Windows solo avisa a ventanas; en la bandeja no hay ninguna, asi que se crea una invisible (sin pagina).
let windowsApagando = false;
function apagarLcdPorWindows(espera) {
  if (!windowsApagando && motor) {
    windowsApagando = true;
    registro.registrar('INFO', 'lcd', 'pantalla apagada (Windows se apaga o cierra sesion)');
    try { motor.pantalla({ brilloMax: 0, negro: true }); } catch (_) {}
  }
  if (espera) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, espera); } catch (_) {} } // da tiempo a que llegue al LCD
}
let vigia = null;
function crearVigiaApagado() {
  if (process.platform !== 'win32' || vigia || PRUEBA) return;
  vigia = new BrowserWindow({ show: false, width: 1, height: 1, skipTaskbar: true, focusable: false, webPreferences: { backgroundThrottling: true } });
  vigia.on('query-session-end', () => apagarLcdPorWindows(0));
  vigia.on('session-end', () => apagarLcdPorWindows(1500));
}

function revisarPantalla() {
  if (cerrando || !motor || windowsApagando) return;
  const { powerMonitor } = require('electron');
  let inactivo = 0;
  try { inactivo = powerMonitor.getSystemIdleTime(); } catch (_) {}
  const p = prog.evaluarPantalla(config.ajustes.noche, config.ajustes.apagado, { bloqueado: pcBloqueada, inactivoSeg: inactivo, jugando: !!(estadoAuto && estadoAuto.juego), musica: !!(estadoAuto && estadoAuto.musica) });
  const clave = JSON.stringify(p);
  if (clave === pantallaAntes) return;
  pantallaAntes = clave;
  registro.registrar('INFO', 'lcd', p.negro ? 'pantalla apagada (' + p.motivo + ')' : p.brilloMax != null ? 'modo noche: brillo ' + p.brilloMax + ' %' : 'pantalla normal');
  motor.pantalla({ brilloMax: p.brilloMax, negro: p.negro });
  enviarVentana('pantalla:estado', p);
}
// Pone un diseno en el LCD (si el editor esta abierto, lo abre el, para que todo quede en sincronia)
function versionMotor() { try { return motorMod('package.json').version; } catch (_) { return '?'; } }

let transicionPendiente = null;
let pruebaTransicion = 0;
function cambiarDiseno(nombre, transicion) {
  registro.registrar('INFO', 'app', 'diseno en el LCD: ' + nombre);
  transicionPendiente = { tr: transicion || config.ajustes.transicion, hasta: Date.now() + 4000 };
  if (win && !win.isDestroyed()) { enviarVentana('bandeja:abrir', nombre); return; }
  try {
    motor.diseno(leerDiseno(nombre));
    config.ultimoDiseno = nombre;
    guardarConfig();
    marcarActivo(nombre);
  } catch (e) { console.error('No pude abrir', nombre, e.message); }
  pintarBandeja();
}

/*
 * Diagnostico: un solo .txt en el Escritorio con lo necesario para encontrar un fallo sin adivinar:
 * versiones, Windows, pantallas (escala DPI), permisos, ajustes, estado del LCD, del audio, de las
 * tareas programadas y del icono de LibreHardwareMonitor, y el final del registro.
 * No incluye datos personales mas alla del nombre de la PC y rutas de carpetas.
 */
async function crearDiagnostico() {
  const { screen } = require('electron');
  const correr = (cmd, args, max = 6000) => new Promise((ok) => {
    if (!esWindows) return ok('(solo en Windows)');
    execFile(cmd, args, { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, so, se) => {
      const t = (String(so || '') + String(se || '')).trim();
      ok((t || (err ? 'error: ' + err.message : '(vacio)')).slice(0, max));
    });
  });
  const admin = esWindows ? await new Promise((ok) => execFile('net', ['session'], { windowsHide: true }, (err) => ok(!err))) : null;
  const leer = (p, max = 8000) => { try { const t = fs.readFileSync(p, 'utf8'); return t.length > max ? '...' + t.slice(-max) : t; } catch (_) { return '(no existe)'; } };
  const sec = (titulo, cuerpo) => `\n===== ${titulo} =====\n${typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo, null, 2)}\n`;
  const pantallas = screen.getAllDisplays().map((d) => ({ id: d.id, tamano: d.size, escala: d.scaleFactor, area: d.workArea, principal: d.id === screen.getPrimaryDisplay().id }));
  const [tarea, tareaUsb, lhm, dispositivo] = await Promise.all([
    correr('schtasks.exe', ['/Query', '/TN', TAREA, '/V', '/FO', 'LIST']),
    correr('schtasks.exe', ['/Query', '/TN', 'Zmatrix USB', '/V', '/FO', 'LIST']),
    correr('reg.exe', ['query', 'HKCU\\Control Panel\\NotifyIconSettings', '/s', '/f', 'LibreHardwareMonitor']),
    correr('pnputil.exe', ['/enum-devices', '/connected'], 4 * 1024 * 1024).then((t) => t.split(/\r?\n\s*\r?\n/).filter((b) => /VID_38C1/i.test(b)).join('\n\n') || '(no aparece conectado)'),
  ]);
  let txt = `Zmatrix Studio - diagnostico\nCreado: ${new Date().toString()}\n`;
  txt += sec('Versiones', { app: app.getVersion(), motor: versionMotor(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node });
  txt += sec('Equipo', { windows: os.release(), version: os.version ? os.version() : '', arquitectura: os.arch(), cpu: (os.cpus()[0] || {}).model, nucleos: os.cpus().length, ramGB: +(os.totalmem() / 2 ** 30).toFixed(1), ramLibreGB: +(os.freemem() / 2 ** 30).toFixed(1), encendidoHoras: +(os.uptime() / 3600).toFixed(1), administrador: admin, modo: process.argv.includes('--bandeja') ? 'bandeja' : 'ventana', carpetaApp: app.getAppPath(), carpetaMotor: MOTOR_DIR, carpetaDatos: DATOS_DIR });
  txt += sec('Pantallas (escala = DPI de Windows: 1 = 100 %, 1.25 = 125 %)', { pantallas, zoomEditor: win && !win.isDestroyed() ? win.webContents.getZoomFactor() : null, ventana: win && !win.isDestroyed() ? win.getBounds() : 'cerrada' });
  txt += sec('LCD', { estado: ultimoEstado, enviarAlLcd: config.lcd, diseno: config.ultimoDiseno, auto: estadoAuto, ultimasEstadisticas: ultimasStats });
  txt += sec('Audio (musica)', captura ? { ...captura.estado, activa: captura.activa } : 'sin iniciar');
  txt += sec('Ajustes', { ajustes: config.ajustes, auto: config.auto, inicioWindows });
  txt += sec('Tarea "Zmatrix" (iniciar con Windows)', tarea);
  txt += sec('Tarea "Zmatrix USB" (icono de USB del LCD)', tareaUsb);
  txt += sec('Dispositivo USB del LCD', dispositivo);
  let estadoUsb = path.join(MOTOR_DIR, 'herramientas');
  try { estadoUsb = motorMod('iconousb').ESTADO_DIR || estadoUsb; } catch (_) {}
  txt += sec('iconousb.log', leer(path.join(estadoUsb, 'iconousb.log')));
  let infoLhm = null;
  try { infoLhm = motorMod('lhm').infoLHM(MOTOR_DIR); } catch (e) { infoLhm = { error: e.message }; }
  txt += sec('LibreHardwareMonitor (carpeta, version .NET 8 = net8, opciones)', infoLhm);
  txt += sec('Icono de LibreHardwareMonitor en Windows 11 (IsPromoted 0 = escondido; en Windows 10 no existe)', lhm);
  txt += sec('Registro (lo mas reciente al final)', registro.colaRegistro(300 * 1024));
  const p = (n) => String(n).padStart(2, '0');
  const d = new Date();
  let dir = app.getPath('desktop');
  if (PRUEBA || !fs.existsSync(dir)) dir = app.getPath('temp');
  const archivo = path.join(dir, `Zmatrix-diagnostico-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`);
  fs.writeFileSync(archivo, '\ufeff' + txt.replace(/\r?\n/g, '\r\n'));
  registro.registrar('INFO', 'app', 'diagnostico creado: ' + archivo);
  return archivo;
}

// Avisos y errores de una ventana (editor, captura de audio) al archivo de registro
function registrarConsola(wc, origen) {
  wc.on('console-message', (ev) => {
    const lv = ev.level, msg = ev.message;
    const esError = lv === 3 || lv === 'error', esAviso = lv === 2 || lv === 'warning';
    if (esError || esAviso) registro.registrar(esError ? 'ERROR' : 'AVISO', origen, msg + (ev.sourceId ? ` (${path.basename(String(ev.sourceId))}:${ev.lineNumber || ''})` : ''));
  });
  wc.on('render-process-gone', (_e, d) => registro.registrar('ERROR', origen, 'la ventana se cerro sola: ' + (d && d.reason)));
}

async function arrancarMotor(diseno) {
  const env = { ELECTRON_RUN_AS_NODE: '1' };
  if (PRUEBA && PRUEBA.usbFalso) env.ZMATRIX_USB_MODULO = PRUEBA.usbFalso;
  motor = new ClienteMotor({ execPath: process.execPath, env,
    registro: (l) => { try { process.stdout.write('[motor] ' + l + '\n'); } catch (_) {} registro.registrar(/error|aviso|warn|fall|no pude/i.test(l) ? 'AVISO' : 'INFO', 'motor', l); } });
  if (!captura) captura = new CapturaAudio({
    archivoPrueba: PRUEBA && PRUEBA.audioArchivo,
    alVentana: (wc) => registrarConsola(wc, 'audio'),
    alDatos: (d) => { if (d && !d.silencio) senales.ultimaMusica = Date.now(); if (motor) motor.audio(d); },
    alEstado: (e) => { if (e && e.estado !== (captura && captura.ultEstadoReg)) { registro.registrar(e.estado === 'error' ? 'ERROR' : 'INFO', 'audio', e.estado + (e.mensaje ? ': ' + e.mensaje : '')); if (captura) captura.ultEstadoReg = e.estado; } enviarVentana('audio', e); },
  });
  // todo diseno que llega al motor pasa por aqui: asi se enciende o apaga la captura de audio
  const disenoOriginal = motor.diseno.bind(motor);
  // La transicion solo se usa cuando el cambio lo pidio cambiarDiseno (regla, carrusel, alerta, bandeja,
  // galeria): las ediciones del editor mandan el diseno a cada rato y no deben animarse.
  motor.diseno = (d) => {
    revisarAudio(d);
    const tr = transicionPendiente && Date.now() < transicionPendiente.hasta ? transicionPendiente.tr : null;
    transicionPendiente = null;
    disenoOriginal(conAjustes(d), tr && tr.tipo !== 'ninguna' ? tr : undefined);
  };
  motor.on('cuadro', (jpeg, sin) => enviarVentana('cuadro', jpeg, sin));
  motor.on('estado', (usb, motivo) => { if (!ultimoEstado || ultimoEstado.usb !== usb) registro.registrar('INFO', 'lcd', usb + (motivo ? ' (' + motivo + ')' : '')); ultimoEstado = { usb, motivo }; enviarVentana('estado', ultimoEstado); });
  motor.on('stats', (s) => { ultimasStats = s; if (s.juego) senales.ultimoJuego = Date.now(); enviarVentana('stats', s); });
  motor.on('estado', () => pintarBandeja());
  motor.on('estado', (usb) => { if (usb === 'conectado' && ((config.ajustes.usb || {}).ocultarIcono !== false)) iconoUSB('ocultarIconoUSB'); });
  motor.on('modo', (m) => enviarVentana('modo', m));
  // medios del diseno que no existen: el motor sigue (en negro) y aqui se avisa
  motor.on('faltan', (m) => {
    const l = (m && m.archivos) || [];
    ultimosFaltan = l;
    if (l.length) registro.registrar('AVISO', 'motor', 'faltan archivos del diseno: ' + l.join(', '));
    enviarVentana('faltan', l);
    if (l.length && (!win || win.isDestroyed())) aviso('Faltan archivos del diseño', 'No encontré ' + l.map((x) => String(x).split(/[\\/]/).pop()).join(', ') + '. Se ve en negro: elige el archivo otra vez en el editor.');
  });
  motor.on('error', (msg) => { registro.registrar('ERROR', 'motor', msg); enviarVentana('error', msg); });
  motor.on('salida', (code) => { if (windowsApagando || code === 1073807364) { registro.registrar('INFO', 'motor', 'cerrado por Windows (apagado o cierre de sesion)'); return; } if (!reiniciandoMotor && !cerrando) { registro.registrar('ERROR', 'motor', 'se detuvo con codigo ' + code); enviarVentana('error', 'El motor se detuvo (codigo ' + code + ')'); } });
  const info = await motor.iniciar(conAjustes(diseno), { baseDir: MOTOR_DIR, datosDir: DATOS_DIR, previaFps: config.ajustes.previaFps || 15, sim: !!(PRUEBA && PRUEBA.sim) });
  registro.registrar('INFO', 'motor', 'listo · ' + (info && typeof info === 'object' ? JSON.stringify(info).slice(0, 400) : ''));
  pantallaAntes = ''; // el motor nuevo no sabe del modo noche/apagado: se le vuelve a decir
  setTimeout(revisarPantalla, 500);
  if (!config.lcd) motor.lcd(false);
  if (!win || win.isDestroyed()) motor.previa(false); // sin editor no hace falta vista previa
  revisarAudio(diseno);
}
// Los cambios de sensores o FPS se aplican volviendo a arrancar el motor (el LCD parpadea un instante)
let reiniciandoMotor = false;
async function reiniciarMotor() {
  const d = disenoEnMotor || leerDiseno(config.ultimoDiseno);
  reiniciandoMotor = true;
  if (captura) captura.detener();
  try { await motor.detener(); } catch (_) {}
  try { await arrancarMotor(d); } finally { reiniciandoMotor = false; }
  enviarVentana('motor:reiniciado');
}

function registrarApi() {
  ipcMain.handle('disenos:listar', () => listarDisenos());
  ipcMain.handle('disenos:abrir', (_e, nombre, opc = {}) => {
    if (!nombreValido(nombre)) throw new Error('Nombre de diseño no válido');
    const diseno = leerDiseno(nombre);
    // elegido a mano con el cambio automatico activo: pasa a ser el diseno "normal"
    if (opc.manual && config.auto.activo) config.auto.predeterminado = nombre;
    // elegido a mano: el carrusel se detiene (si no, lo cambiaria enseguida)
    if (opc.manual && config.carruselActivo) { config.carruselActivo = null; enviarVentana('carrusel:estado', estadoCarrusel()); }
    if (opc.manual && nombre !== config.ultimoDiseno) transicionPendiente = { tr: config.ajustes.transicion, hasta: Date.now() + 4000 };
    config.ultimoDiseno = nombre;
    guardarConfig();
    marcarActivo(nombre);
    motor.diseno(diseno);
    pintarBandeja();
    return { nombre, diseno };
  });
  ipcMain.handle('disenos:guardar', (_e, nombre, diseno) => {
    if (!nombreValido(nombre)) throw new Error('Usa solo letras, números, espacios, - y _ (máximo 60)');
    migrarMedios(nombre, diseno, false); // por si trae una ruta de afuera (p. ej. un diseno viejo pegado)
    fs.writeFileSync(rutaDiseno(nombre), JSON.stringify(diseno, null, 2) + '\n');
    config.ultimoDiseno = nombre;
    guardarConfig();
    marcarActivo(nombre);
    optimizarFondo(diseno);
    pintarBandeja();
    return true;
  });
  ipcMain.handle('disenos:nombreLibre', (_e, base) => nombreLibre(base));
  // copia el archivo tal cual (sin tocar el LCD ni el diseno activo); devuelve el nombre nuevo
  ipcMain.handle('disenos:copiar', (_e, origen) => {
    if (!nombreValido(origen) || !fs.existsSync(rutaDiseno(origen))) throw new Error('No existe ese diseño');
    const nuevo = nombreLibre(origen + ' copia');
    fs.copyFileSync(rutaDiseno(origen), rutaDiseno(nuevo));
    try { galeria.guardar(GALERIA, galeria.insertarDespues(galeria.leer(GALERIA, listarDisenos()), origen, nuevo), listarDisenos()); } catch (e) { console.warn('galeria:', e.message); }
    return nuevo;
  });
  // Cambiar el nombre: el archivo, su lugar en la galeria y todo lo que lo usa (reglas, carruseles, alertas...)
  ipcMain.handle('disenos:renombrar', (_e, viejo, nuevo) => {
    nuevo = String(nuevo || '').trim();
    if (!nombreValido(viejo) || !fs.existsSync(rutaDiseno(viejo))) throw new Error('No existe ese diseño');
    if (!nombreValido(nuevo)) throw new Error('Usa letras, números, espacios, - y _ (sin acentos).');
    if (nuevo === viejo) return viejo;
    const soloMayusculas = nuevo.toLowerCase() === viejo.toLowerCase(); // en Windows es el mismo archivo
    if (!soloMayusculas && fs.existsSync(rutaDiseno(nuevo))) throw new Error('Ya existe un diseño con ese nombre.');
    if (soloMayusculas) { const tmp = rutaDiseno(viejo) + '.renombrando'; fs.renameSync(rutaDiseno(viejo), tmp); fs.renameSync(tmp, rutaDiseno(nuevo)); }
    else fs.renameSync(rutaDiseno(viejo), rutaDiseno(nuevo));
    try { galeria.guardar(GALERIA, galeria.renombrar(galeria.leer(GALERIA, [...listarDisenos().filter((n) => n !== nuevo), viejo]), viejo, nuevo), listarDisenos()); } catch (e) { console.warn('galeria:', e.message); }
    const eraActivo = config.ultimoDiseno === viejo;
    galeria.renombrarReferencias(config, viejo, nuevo);
    guardarConfig();
    if (eraActivo) marcarActivo(nuevo);
    registro.registrar('INFO', 'app', `diseno renombrado: ${viejo} -> ${nuevo}`);
    enviarVentana('auto:config', config.auto);
    enviarVentana('carrusel:estado', estadoCarrusel());
    pintarBandeja();
    return nuevo;
  });
  ipcMain.on('app:sucio', (_e, v) => { sucio = !!v; });
  // Borrar no destruye: lo mueve a disenos/papelera (se puede recuperar a mano)
  ipcMain.handle('disenos:borrar', (_e, nombre) => {
    if (!nombreValido(nombre) || !fs.existsSync(rutaDiseno(nombre))) throw new Error('No existe ese diseño');
    if (listarDisenos().length <= 1) throw new Error('Es el único diseño: crea otro antes de borrarlo');
    const pap = path.join(DISENOS_DIR, 'papelera');
    fs.mkdirSync(pap, { recursive: true });
    const sello = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    fs.renameSync(rutaDiseno(nombre), path.join(pap, `${nombre} ${sello}.json`));
    return listarDisenos();
  });
  // Cargar un .json de cualquier carpeta: se copia a disenos/ con un nombre libre
  ipcMain.handle('disenos:importar', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Cargar diseño', properties: ['openFile'], filters: [{ name: 'Diseño Zmatrix', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    let d;
    try { d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error('El archivo no es un JSON válido: ' + e.message); }
    if (!d || typeof d !== 'object' || !Array.isArray(d.elementos)) throw new Error('Ese archivo no parece un diseño de Zmatrix (le falta "elementos")');
    // rutas de medios relativas al archivo original: si existen ahi y no en el motor, se vuelven absolutas
    const dirOrigen = path.dirname(r.filePaths[0]);
    const arreglar = (rel) => {
      if (!rel || path.isAbsolute(rel) || BASES.some((b) => fs.existsSync(path.join(b, rel)))) return rel;
      for (const base of [dirOrigen, path.dirname(dirOrigen)]) { const p = path.join(base, rel); if (fs.existsSync(p)) return p; }
      return rel;
    };
    if (d.fondo && d.fondo.ruta) d.fondo.ruta = arreglar(d.fondo.ruta);
    for (const e of d.elementos) if (e && e.ruta) e.ruta = arreglar(e.ruta);
    const nombre = nombreLibre(path.basename(r.filePaths[0], '.json'));
    fs.writeFileSync(rutaDiseno(nombre), JSON.stringify(d, null, 2) + '\n');
    return nombre;
  });
  ipcMain.handle('disenos:exportar', async (_e, nombre, diseno) => {
    const r = await dialog.showSaveDialog(win, { title: 'Exportar diseño', defaultPath: (nombre || 'diseno') + '.json', filters: [{ name: 'Diseño Zmatrix', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(diseno, null, 2) + '\n');
    return r.filePath;
  });
  // Galeria de Inicio: orden y grupos (los nombres que ya no existen se quitan solos)
  ipcMain.handle('galeria:leer', () => galeria.leer(GALERIA, listarDisenos()));
  ipcMain.handle('galeria:guardar', (_e, orden) => galeria.guardar(GALERIA, orden, listarDisenos()));
  ipcMain.handle('disenos:carpeta', () => shell.openPath(DISENOS_DIR));
  ipcMain.handle('motor:optimizar', (_e, diseno) => { optimizarFondo(diseno); return !!optimizarMod; });
  ipcMain.handle('motor:iconos', () => motor.iconos());
  ipcMain.handle('motor:sprite', (_e, indice) => (motor && motor.sprite ? motor.sprite(indice) : null));
  ipcMain.on('motor:ocultarPrevia', (_e, indice) => { if (motor && motor.ocultarPrevia) motor.ocultarPrevia(indice); });
  ipcMain.handle('disenos:existe', (_e, nombre) => nombreValido(nombre) && fs.existsSync(rutaDiseno(nombre)));
  ipcMain.on('motor:diseno', (_e, diseno) => motor && motor.diseno(diseno));
  ipcMain.handle('motor:limites', () => motor.limites());
  ipcMain.handle('motor:fuentes', () => motor.fuentes());
  ipcMain.handle('motor:listaSensores', () => motor.listaSensores());
  ipcMain.handle('motor:sensores', () => motor.sensores());
  ipcMain.handle('motor:lcd', (_e, activo) => { config.lcd = !!activo; guardarConfig(); motor.lcd(!!activo); pintarBandeja(); return config.lcd; });
  /* --- Inicio (galeria y cambio automatico) y Ajustes --- */
  ipcMain.on('app:vista', (_e, v) => { vistaActual = v; aplicarAuto(); });
  ipcMain.handle('disenos:miniatura', async (_e, nombre) => {
    if (!nombreValido(nombre) || !fs.existsSync(rutaDiseno(nombre))) return null;
    const dir = path.join(DATOS_DIR, 'miniaturas');
    const mt = Math.round(fs.statSync(rutaDiseno(nombre)).mtimeMs);
    const archivo = path.join(dir, `${nombre}-${mt}.jpg`);
    if (fs.existsSync(archivo)) return 'data:image/jpeg;base64,' + fs.readFileSync(archivo).toString('base64');
    const b64 = await motor.miniatura(conAjustes(leerDiseno(nombre)), 240);
    try {
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (f.startsWith(nombre + '-') && /^\d+\.jpg$/.test(f.slice(nombre.length + 1))) fs.unlinkSync(path.join(dir, f)); // versiones viejas
      fs.writeFileSync(archivo, Buffer.from(b64, 'base64'));
    } catch (_) {}
    return 'data:image/jpeg;base64,' + b64;
  });
  // Programas abiertos (y los que dibujan en 3D ahora) para elegir excepciones o juegos
  ipcMain.handle('procesos:listar', async () => {
    let dibujando = [];
    try { dibujando = ((motor && await motor.sensores()) || {}).fpsProcesos || []; } catch (_) {}
    const lista = procesos.juntar(PRUEBA && PRUEBA.procesos ? PRUEBA.procesos : await procesos.listar(esWindows), dibujando);
    // icono del .exe (como en el Administrador de tareas); sin ruta se queda sin icono
    await Promise.all(lista.slice(0, 120).map(async (p) => {
      if (!p.ruta) return;
      try { p.icono = (await app.getFileIcon(p.ruta, { size: 'small' })).toDataURL(); } catch (_) {}
    }));
    return lista;
  });
  ipcMain.handle('ajustes:leer', async () => {
    let vMotor = '?';
    try { vMotor = motorMod('package.json').version; } catch (_) {}
    let fpsPredeterminadas = [];
    try { fpsPredeterminadas = require(path.join(MOTOR_DIR, 'fps.js')).EXCLUIDOS; } catch (_) {}
    return { ajustes: config.ajustes, auto: config.auto, inicioWindows, esWindows, versiones: { app: app.getVersion(), motor: vMotor }, estadoAuto, fpsPredeterminadas };
  });
  ipcMain.handle('ajustes:guardar', async (_e, nuevos) => {
    const antes = JSON.stringify([config.ajustes.fps, config.ajustes.mapa, config.ajustes.lhm]);
    const antesUsb = (config.ajustes.usb || {}).ocultarIcono !== false;
    const climaAntes = config.ajustes.clima || null;
    config.ajustes = { ...config.ajustes, ...nuevos };
    guardarConfig();
    registro.registrar('INFO', 'app', 'ajustes guardados: ' + JSON.stringify(nuevos).slice(0, 600));
    if (motor && win && !win.isDestroyed()) motor.previa(true, config.ajustes.previaFps || 15);
    const usbAntes = antesUsb, usbAhora = (config.ajustes.usb || {}).ocultarIcono !== false;
    if (usbAntes !== usbAhora) iconoUSB(usbAhora ? 'ocultarIconoUSB' : 'restaurarIconoUSB');
    if (actualizador) enviarVentana('actualizacion:estado', actualizador.estado()); // el texto de Ajustes cambia si se apagaron
    const reiniciar = JSON.stringify([config.ajustes.fps, config.ajustes.mapa, config.ajustes.lhm]) !== antes;
    if (reiniciar) await reiniciarMotor();
    else if (JSON.stringify(nuevos.clima || null) !== JSON.stringify(climaAntes) && disenoEnMotor) motor.diseno(disenoEnMotor); // la ciudad nueva llega al motor
    pantallaAntes = ''; revisarPantalla();
    return { reiniciado: reiniciar };
  });
  ipcMain.handle('auto:guardar', (_e, a) => {
    config.auto = { activo: !!a.activo, predeterminado: a.predeterminado || config.ultimoDiseno, reglas: Array.isArray(a.reglas) ? a.reglas : [] };
    guardarConfig();
    revisarAudio();
    aplicarAuto();
    pintarBandeja();
    return config.auto;
  });
  /* --- carruseles --- */
  ipcMain.handle('carruseles:leer', () => ({ ...estadoCarrusel(), transiciones: prog.TRANSICIONES }));
  ipcMain.handle('carruseles:guardar', (_e, lista) => {
    config.carruseles = (Array.isArray(lista) ? lista : []).filter((c) => c && c.id).map((c) => ({
      id: String(c.id).slice(0, 40), nombre: String(c.nombre || 'Carrusel').slice(0, 60),
      disenos: (c.disenos || []).filter(nombreValido).slice(0, 50), segundos: Math.max(3, Math.min(3600, Number(c.segundos) || 30)),
      transicion: { tipo: prog.TRANSICIONES.some(([t]) => t === (c.transicion || {}).tipo) ? c.transicion.tipo : 'disolver', ms: Math.max(150, Math.min(4000, Number((c.transicion || {}).ms) || 700)) },
    }));
    if (!config.carruseles.some((c) => c.id === config.carruselActivo)) config.carruselActivo = null;
    guardarConfig();
    return estadoCarrusel();
  });
  ipcMain.handle('carruseles:activar', (_e, id) => {
    config.carruselActivo = config.carruseles.some((c) => c.id === id) ? id : null;
    carruselEstado.id = null; // empieza desde el primero
    guardarConfig();
    registro.registrar('INFO', 'app', config.carruselActivo ? 'carrusel activo: ' + config.carruseles.find((c) => c.id === id).nombre : 'carrusel detenido');
    aplicarAuto();
    pintarBandeja();
    return estadoCarrusel();
  });
  // Probar una transicion en el LCD. Entre un diseno y el mismo casi no se nota (disolver, zoom,
  // barrido... mezclan dos imagenes iguales), asi que pasa a OTRO diseno (el siguiente del carrusel
  // o cualquiera) y regresa al actual con el mismo efecto.
  ipcMain.handle('transicion:probar', (_e, tr, candidatos) => {
    if (!motor || !disenoEnMotor) return false;
    const actual = disenoEnMotor;
    const id = ++pruebaTransicion;
    const existe = (n) => nombreValido(n) && fs.existsSync(rutaDiseno(n));
    let lista = Array.isArray(candidatos) ? candidatos.filter((n) => typeof n === 'string') : [];
    // primero el que sigue al actual en el carrusel
    const i = lista.indexOf(config.ultimoDiseno);
    if (i >= 0) lista = [...lista.slice(i + 1), ...lista.slice(0, i)];
    let otro = null, d = null;
    for (const n of [...lista, ...listarDisenos()]) {
      if (n === config.ultimoDiseno || !existe(n)) continue;
      try { d = leerDiseno(n); otro = n; break; } catch (_) {}
    }
    transicionPendiente = { tr, hasta: Date.now() + 4000 };
    if (!otro) { motor.diseno(actual); return { otro: null }; }
    motor.diseno(d);
    const ms = Math.max(150, Math.min(4000, Number((tr || {}).ms) || 700));
    setTimeout(() => {
      // si mientras tanto otra cosa cambio el diseno (editor, regla, carrusel), no se toca
      if (id !== pruebaTransicion || cerrando || !motor || disenoEnMotor !== d) return;
      transicionPendiente = { tr, hasta: Date.now() + 4000 };
      motor.diseno(actual);
    }, ms + 1800);
    return { otro };
  });
  /* --- clima: buscar la ciudad (Open-Meteo, gratis y sin registro) --- */
  ipcMain.handle('clima:buscar', async (_e, texto) => {
    const q = String(texto || '').trim().slice(0, 80);
    if (q.length < 2) return [];
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=es&format=json&name=' + encodeURIComponent(q), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('El servicio del clima no respondió (' + r.status + ')');
    const j = await r.json();
    return (j.results || []).map((x) => ({ nombre: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
  });
  /* --- exportar / importar disenos (un solo archivo .zmatrix con sus imagenes y videos) --- */
  ipcMain.handle('paquete:exportar', async (_e, nombre) => {
    if (!nombreValido(nombre)) throw new Error('Nombre de diseño no válido');
    const paquete = require('./paquete');
    const { dialog } = require('electron');
    let destino = PRUEBA && (PRUEBA.exportarA || PRUEBA.salida) ? path.join(PRUEBA.exportarA || PRUEBA.salida, nombre + '.zmatrix') : null;
    if (!destino) {
      const r = await dialog.showSaveDialog(win, { title: 'Exportar diseño', defaultPath: path.join(app.getPath('documents'), nombre + '.zmatrix'), filters: [{ name: 'Diseño de Zmatrix', extensions: ['zmatrix'] }] });
      if (r.canceled || !r.filePath) return null;
      destino = r.filePath;
    }
    const info = paquete.exportar(leerDiseno(nombre), nombre, BASES, destino);
    registro.registrar('INFO', 'app', 'diseno exportado: ' + destino + ' (' + info.medios + ' archivos)');
    return { ...info, archivo: destino };
  });
  ipcMain.handle('paquete:importar', async (_e, rutaPrueba) => {
    const paquete = require('./paquete');
    const { dialog } = require('electron');
    let origen = PRUEBA && rutaPrueba ? rutaPrueba : null;
    if (!origen) {
      const r = await dialog.showOpenDialog(win, { title: 'Importar diseño', properties: ['openFile'], filters: [{ name: 'Diseño de Zmatrix', extensions: ['zmatrix', 'json'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      origen = r.filePaths[0];
    }
    const { diseno, nombre } = paquete.importar(origen, DATOS_DIR);
    const n = nombreLibre(nombre);
    fs.writeFileSync(rutaDiseno(n), JSON.stringify(diseno, null, 2));
    registro.registrar('INFO', 'app', 'diseno importado: ' + n);
    return n;
  });
  ipcMain.handle('app:diagnostico', async () => {
    const archivo = await crearDiagnostico();
    if (!PRUEBA) shell.showItemInFolder(archivo);
    return archivo;
  });
  ipcMain.handle('actualizacion:estado', () => (actualizador ? actualizador.estado() : { fase: app.isPackaged ? 'inactivo' : 'desarrollo', actual: app.getVersion() }));
  ipcMain.handle('actualizacion:buscar', () => (actualizador ? actualizador.buscar(true) : null));
  ipcMain.handle('actualizacion:instalar', () => instalarActualizacion());
  ipcMain.handle('app:abrirRegistro', () => { const r = registro.rutaRegistro(); if (r) shell.showItemInFolder(r); return r; });
  ipcMain.handle('ajustes:inicioWindows', async (_e, activo) => { await ponerInicioWindows(!!activo); return inicioWindows; });
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), motorDir: MOTOR_DIR, datosDir: DATOS_DIR, lcd: config.lcd, ultimoDiseno: config.ultimoDiseno, estado: ultimoEstado, audio: captura ? captura.estado : null, faltan: ultimosFaltan }));
  // URL file:// de un medio del diseno (para verlo en la app, p. ej. al recortar un video)
  ipcMain.handle('media:url', (_e, ruta) => {
    if (typeof ruta !== 'string' || !ruta) return null;
    const abs = rutaMedio(ruta);
    return fs.existsSync(abs) ? require('url').pathToFileURL(abs).href : null;
  });
  ipcMain.handle('media:elegir', async (_e, tipo) => {
    const filtros = {
      imagen: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
      video: [{ name: 'Videos y GIF', extensions: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'gif'] }],
    }[tipo] || [];
    const r = await dialog.showOpenDialog(win, { title: 'Elegir archivo', properties: ['openFile'], filters: filtros });
    if (r.canceled || !r.filePaths[0]) return null;
    // Se copia a la biblioteca de Zmatrix (datos\media) y el diseño guarda esa copia, relativa: así no se
    // rompe si borras o mueves el original. Lo que ya está en los datos o en la app no se copia.
    try {
      const rel = biblioteca.alaBiblioteca(r.filePaths[0], { datosDir: DATOS_DIR, bases: BASES });
      registro.registrar('INFO', 'app', 'medio agregado: ' + r.filePaths[0] + ' -> ' + rel);
      return rel;
    } catch (e) {
      registro.registrar('ERROR', 'app', 'no pude copiar ' + r.filePaths[0] + ' a la biblioteca: ' + e.message);
      throw new Error('No pude copiar el archivo a la carpeta de Zmatrix: ' + e.message);
    }
  });
  registrarBiblioteca();
}

/* ---------- Biblioteca de medios (pestaña Medios), ver src/biblioteca.js ---------- */
const ffmpegRuta = () => { try { return motorMod('ffmpeg').ffmpeg(); } catch (_) { return 'ffmpeg'; } };
// Duracion y tamano de un video (lo que imprime ffmpeg -i; nuestro ffmpeg no trae ffprobe)
function sondear(abs) {
  return new Promise((ok) => execFile(ffmpegRuta(), ['-hide_banner', '-i', abs], { windowsHide: true, timeout: 15000 }, (_err, _o, stderr) => {
    const t = String(stderr || '');
    const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t);
    const v = /Stream.*Video:.*?(\d{2,5})x(\d{2,5})/.exec(t);
    ok({ duracion: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : null, ancho: v ? +v[1] : null, alto: v ? +v[2] : null });
  }));
}
// Un cuadro del video (o la imagen) en 200x200 como JPEG (data:). Se guarda en miniaturas\medios
const MINI = 200;
function cuadroVideo(abs, seg) {
  return new Promise((ok) => {
    const { spawn } = require('child_process');
    const p = spawn(ffmpegRuta(), ['-hide_banner', '-v', 'error', ...(seg > 0 ? ['-ss', String(seg)] : []), '-i', abs, '-frames:v', '1', '-an',
      '-vf', `scale=${MINI}:${MINI}:force_original_aspect_ratio=increase,crop=${MINI}:${MINI},format=bgra`, '-f', 'rawvideo', 'pipe:1'], { windowsHide: true });
    const partes = [];
    p.stdout.on('data', (b) => partes.push(b));
    p.on('error', () => ok(null));
    p.on('close', () => { const b = Buffer.concat(partes); ok(b.length >= MINI * MINI * 4 ? b.subarray(0, MINI * MINI * 4) : null); });
  });
}
async function miniaturaMedio(e) {
  const { nativeImage } = require('electron');
  const abs = e.app ? rutaMedio(e.archivo) : biblioteca.aAbs(DATOS_DIR, e.archivo);
  let mt = 0;
  try { mt = Math.round(fs.statSync(abs).mtimeMs); } catch (_) { return null; }
  const dir = path.join(DATOS_DIR, 'miniaturas', 'medios');
  const base = String(e.id).replace(/[^\w.-]+/g, '_');
  const archivo = path.join(dir, `${base}-${mt}.jpg`);
  if (fs.existsSync(archivo)) return 'data:image/jpeg;base64,' + fs.readFileSync(archivo).toString('base64');
  let img = null;
  if (e.tipo === 'imagen') {
    img = nativeImage.createFromPath(abs);
    if (!img.isEmpty()) img = img.resize(img.getSize().width >= img.getSize().height ? { height: MINI } : { width: MINI });
  } else {
    const seg = e.duracion > 2 ? Math.min(1, e.duracion / 3) : 0;
    const bgra = (await cuadroVideo(abs, seg)) || (seg ? await cuadroVideo(abs, 0) : null);
    if (bgra) img = nativeImage.createFromBitmap(bgra, { width: MINI, height: MINI });
  }
  if (!img || img.isEmpty()) return null;
  const jpg = img.toJPEG(82);
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) if (f.startsWith(base + '-')) fs.unlinkSync(path.join(dir, f)); // versiones viejas
    fs.writeFileSync(archivo, jpg);
  } catch (_) {}
  return 'data:image/jpeg;base64,' + jpg.toString('base64');
}

// Copias de cache\ que necesitan los disenos guardados (y el que esta en el LCD): el resto se puede borrar
function cacheNecesaria() {
  const set = new Set();
  if (!optimizarMod) return set;
  const fondos = biblioteca.leerDisenos(DISENOS_DIR).filter((d) => !d.papelera).map((d) => d.diseno.fondo);
  if (disenoEnMotor) fondos.push(disenoEnMotor.fondo);
  for (const f of fondos) {
    if (!f || (f.tipo !== 'video' && f.tipo !== 'gif') || !f.ruta) continue;
    const abs = rutaMedio(f.ruta);
    const r = abs && optimizarMod.rutaOptimizada(abs, f, DATOS_DIR);
    if (r) set.add(r);
  }
  if (trabajo) set.add(trabajo.clave);
  return set;
}
function limpiarCacheSinUso() {
  try {
    const r = biblioteca.limpiarCache(DATOS_DIR, cacheNecesaria());
    if (r.borrados) registro.registrar('INFO', 'app', `cache: ${r.borrados} copias de video sin uso borradas (${(r.bytes / 1048576).toFixed(1)} MB)`);
    return r;
  } catch (e) { registro.registrar('AVISO', 'app', 'no pude limpiar la cache: ' + e.message); return { borrados: 0, bytes: 0 }; }
}

// Una ruta de medio cambio (convertir / editar): el LCD y el editor pasan a la nueva
function aplicarReemplazo(rep) {
  if (!rep) return;
  if (disenoEnMotor && motor) {
    const d = JSON.parse(JSON.stringify(disenoEnMotor));
    let cambio = false;
    for (const [obj, k] of require('./paquete').rutasDe(d)) {
      if (obj[k] === rep.de) { obj[k] = rep.a; if (obj === d.fondo) { delete obj.inicio; delete obj.fin; if (obj.tipo === 'gif') obj.tipo = 'video'; } cambio = true; }
    }
    if (cambio) { disenoEnMotor = d; motor.diseno(conAjustes(d)); }
  }
  enviarVentana('biblioteca:reemplazo', rep);
  // el archivo viejo puede seguir abierto un momento (el LCD lo estaba reproduciendo): se reintenta el borrado
  setTimeout(() => { try { biblioteca.sincronizar(DATOS_DIR); } catch (_) {} }, 4000);
}

let trabajoBib = null;
const mediosApp = new Map();     // medios de muestra de la app (solo lectura) de la ultima lista
const duracionesApp = new Map();
const elegidos = new Map(); // ficha -> ruta del archivo elegido en el dialogo (la ventana nunca manda rutas)
function registrarBiblioteca() {
  ipcMain.handle('biblioteca:listar', async () => {
    const r = biblioteca.listar(DATOS_DIR, DISENOS_DIR, { appDir: MOTOR_DIR });
    for (const m of r.medios) if (m.app) { mediosApp.set(m.id, m); if (m.tipo !== 'imagen' && duracionesApp.has(m.id)) Object.assign(m, duracionesApp.get(m.id)); }
    for (const m of r.medios.filter((x) => x.app && x.tipo !== 'imagen' && x.duracion == null)) {
      const s = await sondear(rutaMedio(m.archivo));
      duracionesApp.set(m.id, s); Object.assign(m, s);
    }
    // la duracion se averigua una vez y se guarda en el indice
    const faltan = r.medios.filter((m) => !m.app && m.tipo !== 'imagen' && m.duracion == null);
    if (faltan.length) {
      const ind = biblioteca.leerIndice(DATOS_DIR);
      for (const m of faltan) {
        const s = await sondear(biblioteca.aAbs(DATOS_DIR, m.archivo));
        m.duracion = s.duracion; m.ancho = s.ancho; m.alto = s.alto;
        const e = ind.medios.find((x) => x.id === m.id);
        if (e) Object.assign(e, { duracion: s.duracion, ancho: s.ancho, alto: s.alto });
      }
      try { biblioteca.guardarIndice(DATOS_DIR, ind); } catch (_) {}
    }
    return { ...r, cache: biblioteca.pesoCache(DATOS_DIR), trabajando: !!trabajoBib };
  });
  ipcMain.handle('biblioteca:miniatura', async (_e, id) => {
    const e = mediosApp.get(id) || biblioteca.leerIndice(DATOS_DIR).medios.find((m) => m.id === id);
    return e ? miniaturaMedio(e).catch(() => null) : null;
  });
  // Elegir un archivo de la PC para importarlo: todavia no se copia nada (eso pasa al aceptar)
  ipcMain.handle('biblioteca:elegirArchivo', async (_e, tipo, rutaPrueba) => {
    let abs = PRUEBA ? rutaPrueba || PRUEBA.medioArchivo || null : null; // prueba automatica: sin dialogo
    if (!abs) {
      const filtros = {
        imagen: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
        video: [{ name: 'Videos y GIF', extensions: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'wmv', 'gif'] }],
      }[tipo] || [{ name: 'Imágenes, videos y GIF', extensions: ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'wmv', 'gif'] }];
      const r = await dialog.showOpenDialog(win, { title: 'Importar medio', properties: ['openFile'], filters: filtros });
      if (r.canceled || !r.filePaths[0]) return null;
      abs = r.filePaths[0];
    }
    const t = biblioteca.tipoDe(abs);
    if (!t) throw new Error('Ese tipo de archivo no se puede usar');
    const ficha = require('crypto').randomBytes(8).toString('hex');
    elegidos.set(ficha, abs);
    const s = t === 'imagen' ? {} : await sondear(abs);
    return { ficha, tipo: t, nombre: path.basename(abs, path.extname(abs)), archivo: path.basename(abs), bytes: fs.statSync(abs).size, url: require('url').pathToFileURL(abs).href, ...s };
  });
  // Importar (ficha) o volver a convertir / editar uno de la biblioteca (id)
  ipcMain.handle('biblioteca:importar', async (_e, o = {}) => {
    if (trabajoBib) throw new Error('Ya se está convirtiendo otro medio');
    let origen = o.ficha ? elegidos.get(o.ficha) : null;
    if (!origen && o.id) {
      const e = biblioteca.sincronizar(DATOS_DIR).medios.find((m) => m.id === o.id);
      if (!e) throw new Error('Ese medio ya no está en la biblioteca');
      origen = biblioteca.aAbs(DATOS_DIR, (o.desdeOriginal !== false && e.original) || e.archivo);
    }
    if (!origen) throw new Error('Vuelve a elegir el archivo');
    if (!optimizarMod) throw new Error('El motor no puede convertir videos');
    const convertir = (de, a, { tramo, ajuste }, prog) => optimizarMod.optimizar(de, { ajuste, ...(tramo ? { inicio: tramo.inicio, fin: tramo.fin } : {}) }, DATOS_DIR, prog, { destino: a });
    const t = biblioteca.importar(DATOS_DIR, DISENOS_DIR, { origen, nombre: o.nombre, tramo: o.tramo, ajuste: o.ajuste, conservar: !!o.conservar, id: o.id },
      convertir, (p) => enviarVentana('biblioteca:progreso', { progreso: p }));
    trabajoBib = t;
    try {
      const r = await t.promesa;
      if (o.ficha) elegidos.delete(o.ficha);
      registro.registrar('INFO', 'app', `medio ${o.id ? 'convertido de nuevo' : 'importado'}: ${origen} -> ${r.entrada.archivo}${r.reusado ? ' (ya estaba)' : ''}${r.entrada.original ? ' · original: ' + r.entrada.original : ' · sin original'}${r.cambiados.length ? ' · disenos: ' + r.cambiados.join(', ') : ''}`);
      aplicarReemplazo(r.reemplazo);
      return r;
    } catch (e) {
      if (e.message !== 'cancelado') registro.registrar('ERROR', 'app', 'no pude convertir ' + origen + ': ' + e.message);
      throw e;
    } finally { trabajoBib = null; }
  });
  ipcMain.handle('biblioteca:cancelar', () => { if (trabajoBib) trabajoBib.cancelar(); return true; });
  ipcMain.handle('biblioteca:eliminar', (_e, id, soloOriginal) => {
    const r = biblioteca.eliminar(DATOS_DIR, id, { soloOriginal: !!soloOriginal });
    registro.registrar('INFO', 'app', `medio ${soloOriginal ? '(solo original) ' : ''}eliminado: ${[...r.borrados, ...r.pendientes].join(', ')} (${(r.bytes / 1048576).toFixed(1)} MB)${r.pendientes.length ? ' · en uso, se borra despues' : ''}`);
    if (r.pendientes.length) setTimeout(() => { try { biblioteca.sincronizar(DATOS_DIR); } catch (_) {} }, 5000);
    return r;
  });
  ipcMain.handle('biblioteca:limpiarCache', () => limpiarCacheSinUso());
  ipcMain.handle('biblioteca:mostrar', (_e, rel) => {
    const abs = typeof rel === 'string' && rel ? (rutaMedio(rel) || biblioteca.aAbs(DATOS_DIR, rel)) : path.join(DATOS_DIR, biblioteca.CARPETA);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) shell.showItemInFolder(abs); else shell.openPath(path.join(DATOS_DIR, biblioteca.CARPETA));
    return true;
  });
}

/* ---------- iniciar con Windows ----------
 * Una tarea programada "Zmatrix" al iniciar sesion, con privilegios altos: asi arranca como
 * administrador (sensores y FPS) sin preguntar cada vez. Sin limite de tiempo y tambien con bateria.
 * Crearla o borrarla necesita que Zmatrix corra como administrador (Zmatrix.vbs ya lo hace).
 */
const TAREA = 'Zmatrix';
const esWindows = process.platform === 'win32';
const schtasks = (args) => new Promise((ok) => execFile('schtasks.exe', args, { windowsHide: true }, (err, stdout, stderr) => ok({ err, salida: String(stdout || '') + String(stderr || '') })));
let inicioWindows = false;
async function leerInicioWindows() {
  if (!esWindows) return false;
  const r = await schtasks(['/Query', '/TN', TAREA]);
  inicioWindows = !r.err;
  return inicioWindows;
}
const xmlEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function xmlTarea() {
  const usuario = `${process.env.USERDOMAIN || os.hostname()}\\${os.userInfo().username}`;
  // instalada: el .exe de Zmatrix Studio; desarrollo: electron.exe + la carpeta de la app
  const dir = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
  const argumentos = app.isPackaged ? '--bandeja' : `"${xmlEsc(dir)}" --bandeja`;
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Zmatrix: pantalla LCD de la MasterLiquid al iniciar sesion (icono en la bandeja)</Description></RegistrationInfo>
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${xmlEsc(usuario)}</UserId><Delay>PT10S</Delay></LogonTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>${xmlEsc(usuario)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>HighestAvailable</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <AllowHardTerminate>true</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <IdleSettings><StopOnIdleEnd>false</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>
    <Priority>5</Priority>
  </Settings>
  <Actions Context="Author"><Exec>
    <Command>"${xmlEsc(process.execPath)}"</Command>
    <Arguments>${argumentos}</Arguments>
    <WorkingDirectory>${xmlEsc(dir)}</WorkingDirectory>
  </Exec></Actions>
</Task>
`;
}
async function ponerInicioWindows(activo, silencioso = false) {
  if (!esWindows) { if (!silencioso) dialog.showErrorBox('Zmatrix', 'Iniciar con Windows solo funciona en Windows.'); return; }
  let r;
  if (activo) {
    const tmp = path.join(app.getPath('temp'), 'zmatrix-tarea.xml');
    fs.writeFileSync(tmp, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xmlTarea(), 'utf16le')])); // UTF-16 con BOM
    r = await schtasks(['/Create', '/TN', TAREA, '/XML', tmp, '/F']);
    try { fs.unlinkSync(tmp); } catch (_) {}
  } else {
    r = await schtasks(['/Delete', '/TN', TAREA, '/F']);
  }
  await leerInicioWindows();
  if (r.err && !silencioso) {
    const permiso = /acceso|access|denied|denegado/i.test(r.salida);
    dialog.showErrorBox('Zmatrix', (activo ? 'No pude activar el inicio con Windows.' : 'No pude quitar el inicio con Windows.') +
      (permiso ? '\n\nZmatrix debe estar abierto como administrador: ciérralo (Salir) y vuelve a abrirlo' + (app.isPackaged ? ' (pedirá permiso).' : ' con Zmatrix.vbs.') : '\n\n' + r.salida.trim()));
  }
  pintarBandeja();
}

/* ---------- accesos directos (Escritorio y menu Inicio) con el icono de Zmatrix ---------- */
const ICO = app.isPackaged ? path.join(process.resourcesPath, 'zmatrix.ico') : path.join(app.getAppPath(), 'zmatrix.ico');
function crearAccesos() {
  if (!esWindows) return;
  const dir = app.getAppPath();
  const destinos = [
    [path.join(app.getPath('desktop'), 'Zmatrix.lnk'), 'Zmatrix.vbs', 'Zmatrix: el LCD de la MasterLiquid desde la bandeja'],
    [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Zmatrix.lnk'), 'Zmatrix.vbs', 'Zmatrix: el LCD de la MasterLiquid desde la bandeja'],
    [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Zmatrix Studio.lnk'), 'Zmatrix Studio.vbs', 'Zmatrix Studio: editor de diseños del LCD'],
  ];
  const fallas = [];
  for (const [lnk, vbs, desc] of destinos) {
    const ok = shell.writeShortcutLink(lnk, 'create', { target: path.join(dir, vbs), cwd: dir, description: desc, icon: ICO, iconIndex: 0 });
    if (!ok) fallas.push(lnk);
  }
  if (fallas.length) dialog.showErrorBox('Zmatrix', 'No pude crear:\n' + fallas.join('\n'));
  else dialog.showMessageBox({ type: 'info', title: 'Zmatrix', message: 'Listo: «Zmatrix» en el Escritorio, y «Zmatrix» y «Zmatrix Studio» en el menú Inicio.' });
}

/* ---------- actualizaciones automaticas (ver actualizar.js) ---------- */
function iniciarActualizador() {
  if (actualizador || PRUEBA) return;
  actualizador = require('./actualizar').crearActualizador({
    app,
    registrar: registro.registrar,
    automaticas: () => (config.ajustes.actualizaciones || {}).automaticas !== false,
    alCambiar: (e) => {
      enviarVentana('actualizacion:estado', e);
      pintarBandeja();
      if (e.fase === 'lista') avisarActualizacion(e.version);
      if (e.fase === 'al-dia' && actualizador && actualizador.fueManual()) aviso('Zmatrix está al día', `Tienes la versión ${e.actual}, la más reciente.`);
    },
    antesDeInstalar: async () => {
      // si el editor estaba abierto, que vuelva a abrirse despues de actualizar
      if (win && !win.isDestroyed()) { try { fs.writeFileSync(path.join(app.getPath('temp'), 'zmatrix-abrir-editor.txt'), 'editor'); } catch (_) {} }
      await cerrarTodo();
    },
  });
  actualizador.iniciar();
}
let avisada = null;
function aviso(titulo, cuerpo) {
  try { const { Notification } = require('electron'); if (Notification.isSupported()) { const n = new Notification({ title: titulo, body: cuerpo, icon: ICO }); n.on('click', abrirEditor); n.show(); } } catch (_) {}
}
function avisarActualizacion(version) {
  if (avisada === version) return;
  avisada = version;
  aviso('Actualización de Zmatrix lista', `La versión ${version} ya se descargó. Instálala desde el icono de la bandeja o en Ajustes.`);
}
async function instalarActualizacion() {
  if (!actualizador) return false;
  if (win && !win.isDestroyed() && sucio) {
    const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Actualizar sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'Zmatrix', message: `«${nombreVisible()}» tiene cambios sin guardar.` });
    if (r === 1) return false;
  }
  return actualizador.instalar();
}
function menuActualizacion() {
  if (!actualizador) return [];
  const e = actualizador.estado();
  if (e.fase === 'lista') return [{ label: `Instalar actualización ${e.version} y reiniciar`, click: instalarActualizacion }];
  if (e.fase === 'descargando') return [{ label: `Descargando actualización ${e.version || ''} (${e.progreso} %)`, enabled: false }];
  return [{ label: e.fase === 'buscando' ? 'Buscando actualizaciones…' : 'Buscar actualizaciones', enabled: e.fase !== 'buscando', click: () => actualizador.buscar(true) }];
}

/* ---------- reiniciar (tras instalar un parche) ---------- */
async function reiniciar() {
  if (win && !win.isDestroyed() && sucio) {
    const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Reiniciar sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'Zmatrix', message: `«${nombreVisible()}» tiene cambios sin guardar.` });
    if (r === 1) return;
  }
  const conEditor = !!(win && !win.isDestroyed());
  const args = process.argv.slice(1).filter((a) => a !== '--bandeja' && a !== '--reinicio');
  args.push('--reinicio');
  if (!conEditor) args.push('--bandeja');
  app.relaunch({ args }); // la copia nueva arranca cuando esta termina (con los mismos permisos)
  await salir();
}

function leerMarcaEditor() {
  const marca = path.join(app.getPath('temp'), 'zmatrix-abrir-editor.txt');
  try { if (fs.existsSync(marca)) { fs.unlinkSync(marca); return true; } } catch (_) {}
  return false;
}

/* ---------- icono de la bandeja ---------- */
function icono() {
  if (esWindows) { const ico = nativeImage.createFromPath(ICO); if (!ico.isEmpty()) return ico; }
  const img = nativeImage.createFromPath(path.join(__dirname, 'icono.png'));
  return img.isEmpty() ? img : img.resize({ width: 16, height: 16 });
}
function nombreVisible() { return config.ultimoDiseno || '—'; }
function pintarBandeja() {
  if (!bandeja || cerrando || bandeja.isDestroyed()) return;
  const disenos = listarDisenos();
  const estado = !config.lcd ? 'LCD libre' : ultimoEstado && ultimoEstado.usb === 'conectado' ? 'enviando' : 'buscando el LCD';
  bandeja.setToolTip(`Zmatrix · ${nombreVisible()} · ${estado}`);
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Zmatrix', click: abrirEditor },
    { type: 'separator' },
    { label: 'Diseño en el LCD', submenu: disenos.map((n) => ({ label: n, type: 'radio', checked: n === config.ultimoDiseno, click: () => usarDiseno(n) })) },
    { label: 'Mostrar en el LCD', type: 'checkbox', checked: !!config.lcd, click: (it) => ponerLcd(it.checked) },
    { label: 'Cambio automático de diseño', type: 'checkbox', checked: !!config.auto.activo, enabled: (config.auto.reglas || []).length > 0,
      click: (it) => { config.auto.activo = it.checked; if (!config.auto.predeterminado) config.auto.predeterminado = config.ultimoDiseno; guardarConfig(); revisarAudio(); aplicarAuto(); enviarVentana('auto:config', config.auto); pintarBandeja(); } },
    { type: 'separator' },
    { label: 'Iniciar con Windows', type: 'checkbox', checked: inicioWindows, enabled: esWindows, click: (it) => ponerInicioWindows(it.checked) },
    // la version instalada ya trae sus accesos (los crea el instalador)
    ...(app.isPackaged ? [] : [{ label: 'Crear accesos directos (Escritorio e Inicio)', enabled: esWindows, click: crearAccesos }]),
    ...menuActualizacion(),
    { label: app.isPackaged ? 'Reiniciar Zmatrix' : 'Reiniciar Zmatrix (tras instalar un parche)', click: reiniciar },
    { label: 'Salir (el LCD vuelve a su logo)', click: salir },
  ]));
}
// Cambiar el diseno desde la bandeja: si el editor esta abierto, que lo abra el (pregunta si hay cambios)
function usarDiseno(nombre) {
  if (config.auto.activo) { config.auto.predeterminado = nombre; guardarConfig(); } // elegido a mano: es el "normal"
  if (win && !win.isDestroyed()) { enviarVentana('bandeja:abrir', nombre); win.show(); win.focus(); return; }
  try {
    motor.diseno(leerDiseno(nombre));
    config.ultimoDiseno = nombre;
    guardarConfig();
    marcarActivo(nombre);
  } catch (e) { dialog.showErrorBox('Zmatrix', 'No pude abrir «' + nombre + '»: ' + e.message); }
  pintarBandeja();
}
function ponerLcd(activo) {
  config.lcd = !!activo;
  guardarConfig();
  if (motor) motor.lcd(config.lcd);
  enviarVentana('bandeja:lcd', config.lcd);
  pintarBandeja();
}

/* ---------- ventana del editor ---------- */
async function abrirEditor() {
  if (PRUEBA && !PRUEBA.guion) console.log('PRUEBA editor abierto');
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 680,
    backgroundColor: '#0B0C0F', title: 'Zmatrix Studio', show: true, icon: path.join(__dirname, 'icono.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const w = win;
  registrarConsola(w.webContents, 'editor');
  // La vista previa cuesta CPU (cuadros JPEG a la ventana): se pausa minimizada y baja sin foco
  const previa = () => {
    if (!motor || w.isDestroyed()) return;
    if (w.isMinimized() || !w.isVisible()) motor.previa(false);
    else motor.previa(true, w.isFocused() ? (config.ajustes.previaFps || 15) : 5);
  };
  for (const ev of ['minimize', 'restore', 'hide', 'show', 'focus', 'blur']) w.on(ev, previa);
  w.on('close', (ev) => {
    if (!sucio || PRUEBA) return;
    const r = dialog.showMessageBoxSync(w, { type: 'question', buttons: ['Cerrar sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'Zmatrix Studio', message: `«${nombreVisible()}» tiene cambios sin guardar.`, detail: 'Si cierras, el LCD vuelve a mostrar la versión guardada.' });
    if (r === 1) ev.preventDefault();
  });
  w.on('closed', () => {
    if (win === w) win = null;
    if (!motor || cerrando) return; // al salir o reiniciar no hay nada que restaurar
    motor.previa(false);
    motor.ocultarPrevia && motor.ocultarPrevia(null);
    // el LCD vuelve al diseno guardado (sin las ediciones que no se guardaron)
    if (sucio) { try { motor.diseno(leerDiseno(config.ultimoDiseno)); } catch (_) {} }
    sucio = false;
    pintarBandeja();
  });
  motor.previa(true, config.ajustes.previaFps || 15);
  await w.loadFile(path.join(__dirname, 'ui', 'index.html'));
  // version visible en la barra de la ventana (para saber que parches estan instalados)
  let vMotor = '?';
  try { vMotor = motorMod('package.json').version; } catch (_) {}
  w.setTitle(`Zmatrix Studio ${app.getVersion()} · motor ${vMotor}`);
  w.on('page-title-updated', (ev) => ev.preventDefault());
  if (PRUEBA && PRUEBA.guion) require('./prueba').correr(w, PRUEBA).catch((e) => { console.error('PRUEBA FALLO:', e); app.exit(1); });
}

async function iniciar() {
  leerConfig();
  registro.registrar('INFO', 'app', `Zmatrix Studio ${app.getVersion()} · motor ${versionMotor()} · Electron ${process.versions.electron} · Windows ${os.release()} · ${process.argv.includes('--bandeja') ? 'en bandeja' : 'con ventana'}${process.argv.includes('--reinicio') ? ' (reinicio)' : ''}`);
  if (!listarDisenos().includes(config.ultimoDiseno)) config.ultimoDiseno = listarDisenos()[0];
  const inicial = PRUEBA && PRUEBA.diseno ? PRUEBA.diseno : config.ultimoDiseno;
  registrarApi();
  // Biblioteca de medios al dia (lo que ya habia en media\ entra como «original completo") y fuera de cache\
  // las copias de video que ya ningun diseno usa. Despues de arrancar, sin estorbar al LCD.
  setTimeout(() => { try { biblioteca.sincronizar(DATOS_DIR); } catch (_) {} limpiarCacheSinUso(); }, PRUEBA ? 500 : 30000);
  Menu.setApplicationMenu(null);
  await arrancarMotor(leerDiseno(inicial));
  crearVigiaApagado();
  config.ultimoDiseno = inicial;
  marcarActivo(inicial);
  setInterval(aplicarAuto, 1000); // reglas del cambio automatico, carrusel, alertas y resumen
  setInterval(revisarAlertas, 2000);
  setInterval(revisarPantalla, 5000);
  try {
    const { powerMonitor } = require('electron');
    powerMonitor.on('lock-screen', () => { pcBloqueada = true; revisarPantalla(); });
    powerMonitor.on('unlock-screen', () => { pcBloqueada = false; revisarPantalla(); });
  } catch (_) {}
  await leerInicioWindows();
  bandeja = new Tray(icono());
  bandeja.on('click', abrirEditor);
  bandeja.on('double-click', abrirEditor);
  pintarBandeja();
  // la tarea programada arranca siempre en la bandeja; "Zmatrix Studio.vbs" deja esta marca para abrir el editor
  const pidioEditor = leerMarcaEditor();
  // tras una actualizacion el instalador abre Zmatrix con --updated: vuelve como estaba (marca si el editor estaba abierto)
  const sinVentana = process.argv.includes('--bandeja') || process.argv.includes('--updated');
  if (!sinVentana || pidioEditor) await abrirEditor();
  iniciarActualizador();
  // tareas creadas por versiones anteriores: se actualizan (p. ej. para permitir abrir el editor desde los .vbs)
  if (inicioWindows) ponerInicioWindows(true, true);
  if (PRUEBA && PRUEBA.reiniciar && !process.argv.includes('--reinicio')) setTimeout(reiniciar, 4000); // prueba del reinicio
}

// Una sola copia: abrir Zmatrix otra vez solo muestra el editor.
// Al reiniciar, la copia nueva puede llegar antes de que la vieja termine: espera hasta 15 s el turno.
async function tomarTurno() {
  if (app.requestSingleInstanceLock()) return true;
  if (!process.argv.includes('--reinicio') && !process.argv.includes('--elevado')) return false;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (app.requestSingleInstanceLock()) return true;
  }
  return false;
}
tomarTurno().then(async (ok) => {
  if (!ok) { app.quit(); return; }
  // Instalada: el .exe arranca sin permisos; se reabre como administrador (o con la tarea "Zmatrix")
  if (app.isPackaged && !PRUEBA && !process.argv.includes('--elevado')) {
    const args = process.argv.slice(1).filter((a) => a !== '--elevado');
    const seguir = await require('./elevar').asegurarAdmin({ tarea: TAREA, args, registrar: registro.registrar });
    if (!seguir) { app.releaseSingleInstanceLock(); app.exit(0); return; }
  }
  app.on('second-instance', () => { leerMarcaEditor(); if (motor) abrirEditor(); });
  app.whenReady().then(iniciar).catch((e) => {
    dialog.showErrorBox('Zmatrix Studio', 'No pude iniciar: ' + e.message);
    app.exit(1);
  });
});

// Cerrar el editor NO cierra Zmatrix: el LCD sigue desde la bandeja (en las pruebas si se cierra)
app.on('window-all-closed', () => { if (PRUEBA) salir(); });

async function salir() {
  if (cerrando) return;
  await cerrarTodo();
  app.exit(0);
}
// Cierra el motor (libera el LCD y el USB), las ventanas y el icono. Lo usan Salir y la actualizacion.
async function cerrarTodo() {
  cerrando = true;
  if (actualizador) actualizador.detener();
  if (trabajo) trabajo.cancelar();
  if (captura) captura.detener();
  try { if (motor) await motor.detener(); } catch (_) {} // libera el LCD: vuelve a su logo
  // primero se cierra la ventana (sus eventos ya no tocan la bandeja) y al final se quita el icono
  if (win && !win.isDestroyed()) win.destroy();
  if (bandeja && !bandeja.isDestroyed()) bandeja.destroy();
  bandeja = null;
  for (const w of BrowserWindow.getAllWindows()) { try { w.destroy(); } catch (_) {} } // ventanas ocultas (audio, vigia)
}

