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
const { Empacados } = require('./web/empacar');
const { ServidorWeb, direcciones, faltantes, usaClima } = require('./web/servidor');
const { Vecinos } = require('./web/vecinos');
const { Dispositivos, LCD, AJUSTES, ORIENTACIONES, orientacionDe } = require('./dispositivos');
const { formaDe, enteroCentrado, extender } = motorMod('formas');
const firewall = require('./web/firewall');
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
  // pantallas web (Ajustes); secreto: firma la cookie de quien ya escribio el PIN
  web: { activo: false, puerto: 8480, pin: '', secreto: '' },
  dispositivos: [], principal: 'lcd', // ver dispositivos.js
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
      web: { ...config.web, ...(c.web || {}) },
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
// archivo: donde guardarlo si algo cambio (null: no se guarda)
function migrarMedios(nombre, diseno, archivo) {
  try {
    const r = biblioteca.migrarDiseno(diseno, { datosDir: DATOS_DIR, bases: BASES });
    if (r.cambiado) {
      for (const c of r.copiados) registro.registrar('INFO', 'app', `medio copiado a la biblioteca (${nombre}): ${c.de} -> ${c.a}`);
      if (archivo) { try { fs.writeFileSync(archivo, JSON.stringify(diseno, null, 2) + '\n'); } catch (e) { registro.registrar('AVISO', 'app', 'no pude guardar ' + nombre + ' con sus medios nuevos: ' + e.message); } }
    }
  } catch (e) { registro.registrar('AVISO', 'app', 'no pude revisar los medios de ' + nombre + ': ' + e.message); }
  return diseno;
}

function leerArchivoDiseno(archivo, nombre) {
  return migrarMedios(nombre, JSON.parse(fs.readFileSync(archivo, 'utf8').replace(/^\uFEFF/, '')), archivo);
}
const leerDiseno = (nombre) => leerArchivoDiseno(rutaDiseno(nombre), nombre);

function listarDisenos() {
  return fs.readdirSync(DISENOS_DIR).filter((f) => f.endsWith('.json') && !f.startsWith('.')).map((f) => f.slice(0, -5)).sort();
}

// Los que se pueden elegir en un dispositivo: la biblioteca general y los que solo son suyos
const disenosDe = (id) => listarDisenos().filter((n) => dispositivos.ve(id, n));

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
    for (const m of [motor, ...[...talleres.values()].map((t) => t.motor)]) if (m) m.recargarFondo(); // pasan a la copia ligera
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

/* ---------- musica: captura del audio solo si algun diseno que se ve la usa ---------- */
let captura = null;
let disenoEnMotor = null;
let webPide = {}; // lo que usan los disenos que se ven en otros dispositivos: { clima, medios, audio }
function pedirParaWeb(que) { webPide = que; revisarAudio(); if (motor) motor.pedir({ clima: que.clima, medios: que.medios }); }
function revisarAudio(diseno) {
  if (diseno) disenoEnMotor = diseno;
  if (!captura || cerrando) return;
  // tambien hace falta escuchar si una regla automatica depende de la musica
  if (webPide.audio || usaMusica(disenoEnMotor) || [...talleres.values()].some((t) => usaMusica(t.diseno)) || dispositivos.lista.some((d) => !dispositivos.sigue(d.id) && auto.usaReglaMusica(dispositivos.cambioDe(d.id).auto))) captura.iniciar(); else captura.detener();
}

/* ---------- dispositivos: el LCD y los navegadores conectados (dispositivos.js) ---------- */
const dispositivos = new Dispositivos(config, DISENOS_DIR, () => guardarConfig());
let elegido = LCD;  // dispositivo que se configura en la ventana (menu de arriba)
let orientacion = null; // la que se edita, si el elegido es un navegador: 'vertical' | 'horizontal'
let vivo = null;    // lo que esta abierto en la ventana, guardado o no: { id, nombre, diseno, orientacion, base }
const ventanaAbierta = () => !!(win && !win.isDestroyed());

// Diseno (cuadrado, como en el LCD) que le toca a un dispositivo. Devuelve el mismo objeto mientras no cambie el archivo.
// aviso: nombre de otro que se ve encima un momento (ver enPantalla); lo que esta abierto en la ventana no cuenta
const leidos = new Map(); // archivo -> { fecha, diseno }
function disenoDe(id, aviso) {
  if (aviso) return leerConMemoria(dispositivos.archivoDe(id, aviso), aviso);
  const abierto = vivo && !vivo.orientacion ? vivo : null;
  if (abierto && abierto.id === id) return abierto.diseno;
  const nombre = dispositivos.nombreDe(id);
  if (abierto && dispositivos.esPrincipal(abierto.id) && abierto.nombre === nombre && dispositivos.sigue(id) && !dispositivos.usaVersion(id, nombre)) return abierto.diseno;
  return leerConMemoria(dispositivos.archivoDe(id, nombre), nombre);
}
function leerConMemoria(archivo, nombre) {
  const l = leidos.get(archivo);
  if (l && l.fecha === fs.statSync(archivo).mtimeMs) return l.diseno;
  const diseno = leerArchivoDiseno(archivo, nombre);
  leidos.set(archivo, { fecha: fs.statSync(archivo).mtimeMs, diseno });
  return diseno;
}
/*
 * El mismo diseno con la forma de la pantalla de un navegador (w x h pixeles): la orientacion editada a mano si la hay; si
 * no, la genera el motor (formas.js). Generarla tarda un momento: mientras, null (o la anterior) y al estar lista avisa.
 */
const formas = new Map(); // id|orientacion|aviso -> { base, clave, diseno, pide }
const claveForma = (id, o, aviso) => id + '|' + o + '|' + (aviso || '');
function disenoPara(id, { w, h }, aviso) {
  const o = orientacionDe(w, h), forma = formaDe(w, h), nombre = aviso || dispositivos.nombreDe(id);
  if (!aviso && vivo && vivo.id === id && vivo.orientacion === o) return conForma(vivo.diseno, forma);
  const archivo = dispositivos.archivoForma(id, o, nombre);
  if (archivo) return conForma(leerConMemoria(archivo, nombre), forma);
  const base = disenoDe(id, aviso), modo = dispositivos.estadoForma(id, o, nombre), clave = `${forma.ancho}x${forma.alto}|${modo}`, k = claveForma(id, o, aviso);
  let f = formas.get(k);
  if (!f) formas.set(k, f = {});
  if (f.base === base && f.clave === clave) return f.diseno;
  f.pide = { base, clave, forma, modo };
  if (!f.haciendo) { f.haciendo = true; setTimeout(() => generarForma(f), f.diseno ? 250 : 0); } // al arrastrar en el editor cambia muchas veces por segundo
  return f.diseno || null;
}
async function generarForma(f) {
  const { base, clave, forma, modo } = f.pide;
  let diseno;
  try { diseno = await motor.forma(base, forma, modo); } catch (e) { registro.registrar('AVISO', 'app', 'ajuste a la pantalla: ' + e.message); diseno = enteroCentrado(base, forma); }
  Object.assign(f, { base, clave, diseno, haciendo: false });
  actualizarPantallas();
}
// Un diseno hecho para esa orientacion, con las medidas exactas de ahora. El mismo objeto mientras nada cambie.
const extendidos = new WeakMap();
function conForma(diseno, forma) {
  const e = extendidos.get(diseno);
  if (e && e.lienzo.ancho === forma.ancho && e.lienzo.alto === forma.alto) return e;
  const x = extender(diseno, forma);
  extendidos.set(diseno, x);
  return x;
}
// Espera a que este generada
async function disenoListo(id, medida) {
  for (let i = 0; i < 200; i++) {
    const d = disenoPara(id, medida), f = formas.get(claveForma(id, orientacionDe(medida.w, medida.h)));
    if (d && !(f && f.haciendo)) return d;
    await new Promise((r) => setTimeout(r, 25));
  }
  return conForma(enteroCentrado(disenoDe(id), formaDe(medida.w, medida.h)), formaDe(medida.w, medida.h));
}
const esNavegador = (id) => id !== LCD;

// La ventana deja de mostrar ese diseno: cada pantalla vuelve al archivo guardado. Si es igual a lo que
// ya se ve se conserva el mismo objeto, para no volver a cargarlo.
function soltarVivo() {
  if (!vivo) return;
  const { id, nombre, diseno, orientacion: o } = vivo;
  vivo = null;
  if (o) return;
  try {
    const archivo = dispositivos.archivoDe(id, nombre);
    if (JSON.stringify(leerArchivoDiseno(archivo, nombre)) === JSON.stringify(diseno)) leidos.set(archivo, { fecha: fs.statSync(archivo).mtimeMs, diseno });
  } catch (_) {}
}

// Despues de cualquier cambio: cada pantalla recibe el diseno que le toca (la web lo pide sola)
function actualizarPantallas(tr) {
  if (!motor || cerrando) return;
  try {
    const d = disenoDe(LCD, enPantalla(LCD).aviso);
    if (d !== disenoEnMotor) {
      if (tr) transicionPendiente = { tr, hasta: Date.now() + 4000 };
      motor.diseno(d);
    }
    marcarActivo(dispositivos.nombreDe(LCD));
  } catch (e) { registro.registrar('ERROR', 'app', 'no pude abrir el diseno del LCD: ' + e.message); }
  revisarTalleres();
  avisarDispositivos();
}

/*
 * Motores auxiliares ("talleres"): dibujan sin LCD el diseno de otro dispositivo. Solo existen mientras hacen falta:
 * la vista previa del dispositivo elegido, o un dispositivo conectado con "Dibujar en la PC". Uno por orientacion.
 */
const talleres = new Map(); // id|orientacion -> { motor, diseno, nombre }
const tallerFallo = new Map(); // id -> hasta cuando no se reintenta
const motorElegido = () => (elegido === LCD ? motor : (talleres.get(tallerElegido()) || {}).motor);
const tallerElegido = () => elegido + '|' + orientacion;
const dibujaLaPC = (id) => !!(web && (dispositivos.de(id) || {}).calidad === 'pc' && web.conectado(id));
function disenoTaller(d) {
  const c = conAjustes(d);
  return { ...c, sensores: { origen: 'app', fps: { origen: 'driver' }, ...(c.sensores.clima ? { clima: c.sensores.clima } : {}) } };
}
function revisarTalleres() {
  if (!motor || cerrando) return;
  const hacenFalta = new Map(); // clave -> { id, medida }
  if (ventanaAbierta() && esNavegador(elegido)) hacenFalta.set(tallerElegido(), { id: elegido, medida: dispositivos.medida(elegido, orientacion) });
  for (const { id } of dispositivos.lista) if (esNavegador(id) && dibujaLaPC(id)) hacenFalta.set(id + '|' + dispositivos.orientacion(id), { id, medida: dispositivos.medida(id, dispositivos.orientacion(id)) });
  for (const [id, t] of talleres) if (!hacenFalta.has(id)) { talleres.delete(id); t.motor.detener().catch(() => {}); }
  for (const [clave, { id, medida }] of hacenFalta) {
    let d;
    // lo que esta abierto en el editor se dibuja con su lienzo tal cual: los clics caen donde se ven
    const mirando = clave === tallerElegido(), manda = dibujaLaPC(id) && clave === id + '|' + dispositivos.orientacion(id);
    const aviso = manda || !mirando ? enPantalla(id).aviso : null, nombre = aviso || dispositivos.nombreDe(id);
    try { d = !aviso && mirando && vivo && vivo.id === id && vivo.orientacion === orientacion ? vivo.diseno : disenoPara(id, medida, aviso); } catch (_) { continue; }
    if (!d) continue; // se esta generando
    const t = talleres.get(clave);
    if (!t) { if (!(tallerFallo.get(clave) > Date.now())) abrirTaller(clave, d, nombre); }
    else if (t.diseno !== d) {
      const tr = t.diseno && t.nombre !== nombre ? transicionDe(id) : null;
      t.diseno = d; t.nombre = nombre;
      if (t.listo) t.motor.diseno(disenoTaller(d), tr && tr.tipo !== 'ninguna' ? tr : undefined);
    }
  }
  revisarPrevias();
  revisarAudio();
}
function abrirTaller(clave, d, nombre) {
  const [id, o] = clave.split('|'), mirando = () => clave === tallerElegido();
  const m = new ClienteMotor({ execPath: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' }, registro: (l) => registro.registrar('INFO', 'taller', l) });
  const t = { motor: m, diseno: d, nombre, listo: false };
  talleres.set(clave, t);
  const suyo = (f) => (...a) => { if (talleres.get(clave) === t && mirando()) f(...a); };
  m.on('cuadro', (jpeg, sin) => {
    if (mirando()) enviarVentana('cuadro', jpeg, sin);
    if (sin == null && web && o === dispositivos.orientacion(id)) web.ponerCuadro(id, jpeg);
  });
  // el juego y los sensores los conoce el motor principal
  m.on('stats', suyo((s) => { const p = ultimasStats || {}; enviarVentana('stats', { ...s, juego: p.juego, fpsJuego: p.fpsJuego, sensores: p.sensores }); }));
  m.on('modo', suyo((x) => enviarVentana('modo', x)));
  m.on('faltan', suyo((x) => enviarVentana('faltan', (x && x.archivos) || [])));
  m.on('error', (msg) => registro.registrar('ERROR', 'taller', msg));
  m.on('salida', () => { if (talleres.get(clave) === t) { talleres.delete(clave); tallerFallo.set(clave, Date.now() + 15000); } });
  m.iniciar(disenoTaller(d), { baseDir: MOTOR_DIR, datosDir: DATOS_DIR, previaFps: config.ajustes.previaFps || 15, sinLcd: true }).then(() => {
    if (talleres.get(clave) !== t) return;
    t.listo = true;
    alimentarTalleres();
    if (t.diseno !== d) m.diseno(disenoTaller(t.diseno)); // cambio mientras arrancaba
    revisarPrevias();
    if (mirando()) enviarVentana('motor:reiniciado');
  }).catch((e) => {
    if (talleres.get(clave) !== t) return;
    registro.registrar('ERROR', 'taller', e.message);
    talleres.delete(clave); tallerFallo.set(clave, Date.now() + 15000);
    m.detener().catch(() => {});
  });
}
async function alimentarTalleres() {
  if (!talleres.size || !motor) return;
  try {
    const [datos, lista] = await Promise.all([motor.sensores(), motor.listaSensores()]);
    for (const t of talleres.values()) if (t.listo) t.motor.sensoresApp({ ...datos, todos: lista.map((s) => ({ n: s.nombre, v: s.valor })) });
  } catch (_) { /* el motor se esta reiniciando */ }
}
// Cuadros de vista previa: solo del dispositivo elegido. Cuestan CPU: se pausan con la ventana minimizada y bajan sin foco
function revisarPrevias() {
  if (!motor) return;
  const visible = ventanaAbierta() && !win.isMinimized() && win.isVisible();
  const fps = visible && win.isFocused() ? config.ajustes.previaFps || 15 : 5;
  const poner = (m, activa, n) => { const k = activa + '|' + n; if (m.previaPuesta !== k) { m.previaPuesta = k; m.previa(activa, n); } };
  poner(motor, visible && elegido === LCD, fps);
  for (const [clave, t] of talleres) {
    if (!t.listo) continue;
    const [id, o] = clave.split('|'), manda = dibujaLaPC(id) && o === dispositivos.orientacion(id);
    poner(t.motor, manda || (visible && clave === tallerElegido()), manda ? 24 : fps);
  }
}

function elegirDispositivo(id) {
  if (!dispositivos.de(id)) return;
  const m = motorElegido();
  if (m) m.ocultarPrevia(null);
  soltarVivo();
  elegido = id; sucio = false;
  orientacion = esNavegador(id) ? dispositivos.orientacion(id) : null;
  tallerFallo.clear();
  actualizarPantallas();
  autoAntes = ''; aplicarAuto(); // el estado que ensena la ventana es el de este
}
// Archivo de donde sale la miniatura de un diseno en ese dispositivo: la orientacion editada a mano, si la hay
function archivoMiniatura(id, nombre) {
  const o = id === elegido && orientacion ? orientacion : dispositivos.orientacion(id);
  if (esNavegador(id)) for (const x of [o, ...ORIENTACIONES]) if (dispositivos.tieneForma(id, x, nombre)) return dispositivos.rutaVersion(id, dispositivos.clave(x, nombre));
  return dispositivos.usaVersion(id, nombre) ? dispositivos.rutaVersion(id, nombre) : rutaDiseno(nombre);
}
function revMiniatura(id, nombre) { const a = archivoMiniatura(id, nombre); return a === rutaDiseno(nombre) ? '' : path.relative(DISENOS_DIR, a) + Math.round(fs.statSync(a).mtimeMs); }
function estadoDispositivos() {
  const conectados = new Map((web ? web.conectados() : []).map((e) => [e.id, e]));
  return {
    elegido, orientacion, principal: config.principal, webActiva: config.web.activo, nombre: dispositivos.nombreDe(elegido),
    lista: dispositivos.lista.map((d) => {
      const e = conectados.get(d.id), nombre = dispositivos.nombreDe(d.id);
      let falta = [], sinCiudad = false; // usa el clima y no se ha elegido la ciudad
      try { sinCiudad = !config.ajustes.clima && usaClima(disenoDe(d.id)); } catch (_) {}
      try { if (d.id !== LCD && d.calidad !== 'pc') falta = faltantes(disenoDe(d.id), path.join(MOTOR_DIR, 'fuentes')); } catch (_) {}
      return { id: d.id, nombre: d.nombre, esLcd: d.id === LCD, modelo: d.modelo, pantalla: d.pantalla, visto: d.visto || null, calidad: d.calidad, aviso: enPantalla(d.id).motivo || null,
        sinCiudad, conectado: d.id === LCD ? !!(config.lcd && ultimoEstado && ultimoEstado.usb === 'conectado') : !!e, ligero: !!(e && e.ligero), fps: (e && e.fps) || null,
        disenos: dispositivos.misDisenos(d.id).map((x) => ({ ...x, rev: revMiniatura(d.id, x.nombre) })), sigue: dispositivos.sigue(d.id), diseno: nombre, version: (!dispositivos.esPrincipal(d.id) && dispositivos.usaVersion(d.id, nombre) && !d.copias.includes(nombre)) || ORIENTACIONES.some((o) => dispositivos.tieneForma(d.id, o, nombre)), falta,
        formas: d.id === LCD ? null : Object.fromEntries(ORIENTACIONES.map((o) => [o, dispositivos.estadoForma(d.id, o, nombre)])),
        medidas: d.id === LCD ? null : Object.fromEntries(ORIENTACIONES.map((o) => [o, Object.values(dispositivos.medida(d.id, o)).join(' × ')])) };
    }),
  };
}
let dispositivosAntes = '';
function avisarDispositivos() {
  if (!ventanaAbierta()) return;
  const e = estadoDispositivos(), t = JSON.stringify(e);
  if (t === dispositivosAntes) return;
  dispositivosAntes = t;
  enviarVentana('dispositivos', e);
}

/* ---------- pantallas web: la pagina que abren los otros dispositivos (web/servidor.js) ---------- */
let web = null;
let webReintento = null;
let webRedPublica = false;
const vecinos = new Vecinos();
const videosWeb = new Empacados(path.join(app.getPath('userData'), 'videos-web'), (n, t) => registro.registrar(n, 'app', t));
async function encenderWeb() {
  clearTimeout(webReintento);
  if (web) { const w = web; web = null; await w.detener(); }
  if (!config.web.activo || cerrando) return;
  if (!config.web.secreto) { config.web.secreto = require('crypto').randomBytes(32).toString('hex'); guardarConfig(); }
  const w = web = new ServidorWeb({
    // mientras se genera el de un aviso, sigue el de siempre
    diseno: (id, medida) => { const { aviso } = enPantalla(id); return (aviso && disenoPara(id, medida, aviso)) || disenoPara(id, medida); },
    brillo: brilloDe,
    cambio: (id) => ({ nombre: enPantalla(id).aviso || dispositivos.nombreDe(id), tr: transicionDe(id) }),
    // el historial recuerda cada navegador que se conecta (con su nombre, diseno y calidad)
    registrarEquipo: (id, info) => dispositivos.registrar(id, info),
    quienEs: (id) => dispositivos.quienEs(id),
    conoce: (id) => !!dispositivos.de(id),
    reconocer: (marca, id) => dispositivos.reconocer(marca, id),
    huella: async (ip) => { const mac = await vecinos.mac(ip); return mac && require('crypto').createHmac('sha256', config.web.secreto).update(mac).digest('hex').slice(0, 16); },
    buscarHuella: (h, modelo) => dispositivos.buscarHuella(h, modelo),
    sensores: () => motor.sensores(),
    listaSensores: () => motor.listaSensores(),
    necesita: pedirParaWeb,
    entorno: () => motor.entorno(),
    portada: () => motor.portada(),
    // solo el fondo (la parte del lienzo que cubre), en un JPEG con el mismo encuadre que el motor
    poster: async (d) => Buffer.from(await motor.miniatura({ fondo: { ...d.fondo, zona: undefined }, lienzo: d.fondo.zona || d.lienzo, elementos: [] }, 480), 'base64'),
    rutaMedio,
    paraWeb: (abs) => videosWeb.de(abs),
    fuentesDir: path.join(MOTOR_DIR, 'fuentes'),
    pin: () => config.web.pin,
    secreto: () => config.web.secreto,
    registrar: (nivel, t) => registro.registrar(nivel, 'app', t),
  });
  // el permiso va antes de abrir el puerto: si no, Windows pregunta con una ventana suya
  if (!PRUEBA && !await firewall.abrir(config.web.puerto)) registro.registrar('AVISO', 'app', 'web: no pude crear el permiso del firewall (¿Zmatrix sin administrador?)');
  if (web !== w) return;
  const bien = await w.iniciar(config.web.puerto);
  if (web !== w) { await w.detener(); return; } // se apago o reinicio mientras abria
  if (!bien) { webReintento = setTimeout(encenderWeb, 15000); return; }
  if (!PRUEBA) firewall.redPublica().then((v) => { webRedPublica = v; }); // tarda un poco: Ajustes lo muestra cuando llega
}
async function estadoWeb() {
  const { activo, puerto, pin } = config.web;
  // si alguien ya se conecto, la red no estorba aunque Windows la tenga como publica
  return { activo, pin, error: activo && web ? web.error : null, direcciones: activo ? await direcciones(puerto) : [],
    redPublica: activo && webRedPublica && !(web && web.huboEquipos) };
}

/* ---------- cambio automatico de diseno ---------- */
const senales = { ultimoJuego: null, ultimaMusica: null };
const suena = (k, t) => t != null && Date.now() - t < auto.SOSTENER_MS[k];
const hayJuego = () => suena('juego', senales.ultimoJuego), hayMusica = () => suena('musica', senales.ultimaMusica);
const existeDiseno = (n) => nombreValido(n) && fs.existsSync(rutaDiseno(n));
let vistaActual = 'inicio';  // vista del editor abierta (las reglas se pausan mientras editas)
let jugandoAntes = false;
/*
 * El principal y los que tienen diseno propio llevan cada uno sus reglas y su carrusel; los demas muestran lo del principal.
 * Una alerta o el resumen de una partida en el principal cambian su diseno y despues vuelve el de antes. En los demas se ven
 * encima un momento (avisos), sin tocar el que tienen elegido.
 */
const marcha = new Map(); // id -> como va su cambio automatico
function marchaDe(id) {
  if (!marcha.has(id)) marcha.set(id, { carrusel: { id: null, idx: null, desde: 0 }, alerta: { activa: false }, resumenHasta: 0, antes: null, tr: null, estado: { regla: null, diseno: null, pausado: false } });
  return marcha.get(id);
}
let avisos = new Map(); // id -> { aviso: nombre del diseno, motivo, tr }
const pruebas = new Map(); // id -> { aviso, tr, vuelve }   («▶ Probar» una transicion en un navegador)
function enPantalla(id) {
  const p = pruebas.get(id);
  return (p && !p.vuelve && p) || avisos.get(id) || {};
}
// Transicion con la que llega lo que muestra ahora
function transicionDe(id) {
  const p = pruebas.get(id) || enPantalla(id), m = marcha.get(dispositivos.duenoDe(id));
  if (p.tr) return p.tr;
  const suya = dispositivos.sigue(id) && dispositivos.fuenteDe(id, 'transicion') === id;
  return !p.aviso && !suya && m && m.tr && m.tr.nombre === dispositivos.nombreDe(id) ? m.tr.tr : dispositivos.ajusteDe(id, 'transicion');
}
// La alerta o el resumen que le toca ahora, suyo o del principal
function avisoDe(id) {
  const al = dispositivos.ajusteDe(id, 'alertas'), res = dispositivos.ajusteDe(id, 'resumen');
  if (marchaDe(dispositivos.fuenteDe(id, 'alertas')).alerta.activa && existeDiseno(al.diseno)) return { aviso: al.diseno, motivo: 'alerta', tr: { tipo: 'desvanecer', ms: 400 } };
  if (Date.now() < marchaDe(dispositivos.fuenteDe(id, 'resumen')).resumenHasta && existeDiseno(res.diseno)) return { aviso: res.diseno, motivo: 'resumen' };
  return null;
}
function revisarAvisos() {
  const p = config.principal, n = new Map();
  for (const { id } of dispositivos.lista) {
    if (id === p) continue;
    // si sigue al principal y no tiene ajustes suyos, ya los ve porque muestra lo mismo
    const sigue = dispositivos.sigue(id), propios = dispositivos.fuenteDe(id, 'alertas') === id || dispositivos.fuenteDe(id, 'resumen') === id;
    if (sigue && !propios) continue;
    const antes = marchaDe(p).antes;
    const a = avisoDe(id) || (sigue && antes ? { aviso: antes } : null);
    if (a) n.set(id, a);
  }
  const igual = JSON.stringify([...n]) === JSON.stringify([...avisos]);
  avisos = n;
  if (!igual) actualizarPantallas((avisos.get(LCD) || {}).tr || dispositivos.ajusteDe(LCD, 'transicion'));
}
function aplicarAuto() {
  if (cerrando || !motor) return;
  // fin de una partida: resumen unos segundos
  const jugando = hayJuego();
  if (jugandoAntes && !jugando) {
    for (const { id } of dispositivos.lista) {
      const res = dispositivos.ajusteDe(id, 'resumen');
      if (dispositivos.fuenteDe(id, 'resumen') === id && res.activo && existeDiseno(res.diseno)) marchaDe(id).resumenHasta = Date.now() + Math.max(5, Number(res.segundos) || 20) * 1000;
    }
  }
  jugandoAntes = jugando;
  aplicarAutoDe(config.principal);
  revisarAvisos();
  for (const { id } of dispositivos.lista) if (id !== config.principal && !dispositivos.sigue(id)) aplicarAutoDe(id);
  const e = estadoAutoElegido(), t = JSON.stringify(e);
  if (t !== autoAntes) { autoAntes = t; enviarVentana('auto:estado', e); }
}
let autoAntes = '';
// Como va el cambio automatico que le toca al dispositivo elegido en la ventana
const estadoAutoElegido = () => ({ ...marchaDe(dispositivos.duenoDe(elegido)).estado, aviso: dispositivos.esPrincipal(elegido) || (dispositivos.sigue(elegido) && !avisos.has(elegido)) ? marchaDe(config.principal).estado.aviso : enPantalla(elegido).motivo || null });
function aplicarAutoDe(id) {
  const principal = dispositivos.esPrincipal(id), m = marchaDe(id), c = dispositivos.cambioDe(id);
  const suyo = dispositivos.duenoDe(elegido) === id; // lo que se edita en otro dispositivo no estorba
  const editando = suyo && ventanaAbierta() && vistaActual === 'editor', ocupado = editando || (suyo && sucio);
  const r = auto.evaluar(c.auto, senales, Date.now(), existeDiseno);
  const car = c.carruseles.find((x) => x.id === c.carruselActivo);
  const aviso = principal ? avisoDe(id) : null;
  let objetivo = null, tr = dispositivos.ajusteDe(id, 'transicion'), motivo = '';
  if (aviso) { objetivo = aviso.aviso; tr = aviso.tr || tr; motivo = aviso.motivo; }
  else if (avisos.has(id)) motivo = 'aviso'; // se ve otra cosa encima: al terminar sigue
  else if (r && r.regla != null) { objetivo = r.diseno; motivo = 'regla'; }
  else if (car && !ocupado) {
    const n = prog.pasoCarrusel(car, m.carrusel, Date.now(), existeDiseno);
    if (n) { objetivo = n; tr = car.transicion || tr; motivo = 'carrusel'; }
  } else if (r) { objetivo = r.diseno; motivo = 'normal'; }
  // al terminar una alerta o el resumen sin nada mas que mostrar, vuelve el diseno de antes
  if (aviso) { if (!m.antes) m.antes = config.ultimoDiseno; }
  else if (m.antes) { if (!objetivo) objetivo = m.antes; m.antes = null; }
  m.estado = { regla: r ? r.regla : null, diseno: r ? r.diseno : null, pausado: !!(c.auto.activo && ocupado), activo: !!c.auto.activo, juego: hayJuego(), musica: hayMusica(),
    carrusel: car ? { id: car.id, nombre: car.nombre, diseno: motivo === 'carrusel' ? objetivo : null } : null, aviso: aviso ? aviso.motivo : null };
  if (!objetivo || objetivo === dispositivos.nombreDe(id)) return;
  if (ocupado && motivo !== 'alerta') return; // editando: solo una alerta interrumpe
  cambiarDiseno(objetivo, tr, id);
}
// Antes de cambiar quien es el principal: lo que se estaba viendo por un aviso no se queda como su diseno
function olvidarMarcha() {
  const { antes } = marchaDe(config.principal);
  if (antes) config.ultimoDiseno = antes;
  marcha.clear(); avisos = new Map();
}
function estadoCarrusel() { const c = dispositivos.cambioDe(elegido); return { activo: c.carruselActivo, carruseles: c.carruseles }; }

/* Alertas: cada 2 s se leen los datos del motor (una vez para todos) */
async function revisarAlertas() {
  if (cerrando || !motor) return;
  const suyas = dispositivos.lista.filter((d) => dispositivos.fuenteDe(d.id, 'alertas') === d.id);
  let datos = null;
  if (suyas.some((d) => dispositivos.ajusteDe(d.id, 'alertas').activo)) { try { datos = await motor.sensores(); } catch (_) { return; } }
  for (const { id, nombre } of suyas) {
    if (!dispositivos.de(id) || dispositivos.fuenteDe(id, 'alertas') !== id) continue; // cambio mientras se leian
    const m = marchaDe(id), a = prog.evaluarAlerta(dispositivos.ajusteDe(id, 'alertas'), datos, m.alerta.activa);
    if (a.activa !== m.alerta.activa) registro.registrar(a.activa ? 'AVISO' : 'INFO', 'app', (a.activa ? `alerta: ${a.regla.metrica} = ${Math.round(a.valor)} (limite ${a.regla.mayorQue})` : 'alerta terminada') + (dispositivos.esPrincipal(id) ? '' : ' en ' + nombre));
    m.alerta = a;
  }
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

function senalPantalla() {
  let inactivoSeg = 0;
  try { inactivoSeg = require('electron').powerMonitor.getSystemIdleTime(); } catch (_) {}
  return { bloqueado: pcBloqueada, inactivoSeg, jugando: hayJuego(), musica: hayMusica() };
}
const pantallaDe = (id) => prog.evaluarPantalla(dispositivos.ajusteDe(id, 'noche'), dispositivos.ajusteDe(id, 'apagado'), senalPantalla());
// Brillo de un navegador, de 0 (negro) a 100: la pagina se oscurece sola
function brilloDe(id) {
  if (!dispositivos.de(id)) return 100;
  const p = pantallaDe(id);
  return p.negro || windowsApagando ? 0 : p.brilloMax != null ? p.brilloMax : 100;
}
function revisarPantalla() {
  if (cerrando || !motor || windowsApagando) return;
  const p = pantallaDe(LCD), clave = JSON.stringify(p);
  if (clave === pantallaAntes) return;
  pantallaAntes = clave;
  registro.registrar('INFO', 'lcd', p.negro ? 'pantalla apagada (' + p.motivo + ')' : p.brilloMax != null ? 'modo noche: brillo ' + p.brilloMax + ' %' : 'pantalla normal');
  motor.pantalla({ brilloMax: p.brilloMax, negro: p.negro });
  enviarVentana('pantalla:estado', p);
}
function versionMotor() { try { return motorMod('package.json').version; } catch (_) { return '?'; } }

let transicionPendiente = null;
let pruebaTransicion = 0;
// Cambia el diseno de un dispositivo (si es el que se ve en la ventana, lo abre ella, para que todo quede en sincronia)
function cambiarDiseno(nombre, transicion, id = config.principal) {
  registro.registrar('INFO', 'app', `diseno de ${dispositivos.de(id).nombre}: ${nombre}`);
  const tr = transicion || dispositivos.ajusteDe(id, 'transicion');
  marchaDe(id).tr = { nombre, tr };
  if (ventanaAbierta() && elegido === id) { transicionPendiente = { tr, hasta: Date.now() + 4000 }; enviarVentana('bandeja:abrir', nombre); return; }
  if (!dispositivos.esPrincipal(id)) { dispositivos.mostrar(id, nombre); actualizarPantallas(tr); return; }
  config.ultimoDiseno = nombre;
  guardarConfig();
  if (dispositivos.sigue(elegido)) vivo = null;
  actualizarPantallas(tr);
  if (ventanaAbierta() && dispositivos.sigue(elegido)) enviarVentana('bandeja:abrir', nombre);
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
  txt += sec('LCD', { estado: ultimoEstado, enviarAlLcd: config.lcd, diseno: config.ultimoDiseno, auto: marchaDe(dispositivos.duenoDe(LCD)).estado, ultimasEstadisticas: ultimasStats });
  txt += sec('Audio (musica)', captura ? { ...captura.estado, activa: captura.activa } : 'sin iniciar');
  txt += sec('Ajustes', { ajustes: config.ajustes, auto: config.auto, inicioWindows });
  txt += sec('Pantallas web', { activo: config.web.activo, puerto: config.web.puerto, principal: config.principal, dispositivos: dispositivos.lista.map(({ nombre, modelo, pantalla, modo, calidad, cambio, ajustes }) => ({ nombre, modelo, pantalla, modo, calidad, cambio, ajustes })), conPin: !!config.web.pin, error: web ? web.error : null, redPublica: webRedPublica, equipos: web ? web.conectados() : [] });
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
    alDatos: (d) => { if (d && !d.silencio) senales.ultimaMusica = Date.now(); if (motor) motor.audio(d); if (web) web.ponerAudio(d); for (const t of talleres.values()) if (t.listo) t.motor.audio(d); },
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
  motor.on('cuadro', (jpeg, sin) => { if (elegido === LCD) enviarVentana('cuadro', jpeg, sin); });
  motor.on('estado', (usb, motivo) => { if (!ultimoEstado || ultimoEstado.usb !== usb) registro.registrar('INFO', 'lcd', usb + (motivo ? ' (' + motivo + ')' : '')); ultimoEstado = { usb, motivo }; enviarVentana('estado', ultimoEstado); });
  motor.on('stats', (s) => { ultimasStats = s; if (s.juego) senales.ultimoJuego = Date.now(); if (elegido === LCD) enviarVentana('stats', s); });
  motor.on('estado', () => { pintarBandeja(); avisarDispositivos(); });
  motor.on('estado', (usb) => { if (usb === 'conectado' && ((config.ajustes.usb || {}).ocultarIcono !== false)) iconoUSB('ocultarIconoUSB'); });
  motor.on('modo', (m) => { if (elegido === LCD) enviarVentana('modo', m); });
  // medios del diseno que no existen: el motor sigue (en negro) y aqui se avisa
  motor.on('faltan', (m) => {
    const l = (m && m.archivos) || [];
    ultimosFaltan = l;
    if (l.length) registro.registrar('AVISO', 'motor', 'faltan archivos del diseno: ' + l.join(', '));
    if (elegido === LCD) enviarVentana('faltan', l);
    if (l.length && (!win || win.isDestroyed())) aviso('Faltan archivos del diseño', 'No encontré ' + l.map((x) => String(x).split(/[\\/]/).pop()).join(', ') + '. Se ve en negro: elige el archivo otra vez en el editor.');
  });
  motor.on('error', (msg) => { registro.registrar('ERROR', 'motor', msg); enviarVentana('error', msg); });
  motor.on('salida', (code) => { if (windowsApagando || code === 1073807364) { registro.registrar('INFO', 'motor', 'cerrado por Windows (apagado o cierre de sesion)'); return; } if (!reiniciandoMotor && !cerrando) { registro.registrar('ERROR', 'motor', 'se detuvo con codigo ' + code); enviarVentana('error', 'El motor se detuvo (codigo ' + code + ')'); } });
  const info = await motor.iniciar(conAjustes(diseno), { baseDir: MOTOR_DIR, datosDir: DATOS_DIR, previaFps: config.ajustes.previaFps || 15, sim: !!(PRUEBA && PRUEBA.sim) });
  registro.registrar('INFO', 'motor', 'listo · ' + (info && typeof info === 'object' ? JSON.stringify(info).slice(0, 400) : ''));
  pantallaAntes = ''; // el motor nuevo no sabe del modo noche/apagado: se le vuelve a decir
  setTimeout(revisarPantalla, 500);
  if (!config.lcd) motor.lcd(false);
  revisarPrevias(); // sin editor no hace falta vista previa
  motor.pedir({ clima: webPide.clima, medios: webPide.medios });
  revisarAudio(diseno);
}
// Los cambios de sensores o FPS se aplican volviendo a arrancar el motor (el LCD parpadea un instante)
let reiniciandoMotor = false;
async function reiniciarMotor() {
  const d = disenoEnMotor || disenoDe(LCD);
  reiniciandoMotor = true;
  if (captura) captura.detener();
  try { await motor.detener(); } catch (_) {}
  try { await arrancarMotor(d); } finally { reiniciandoMotor = false; }
  enviarVentana('motor:reiniciado');
}

// Un diseno hecho con la forma de otra pantalla, para el LCD y la galeria
async function cuadrado(d) {
  const x = await motor.forma(d, { ancho: 480, alto: 480 }, 'auto').catch(() => enteroCentrado(d, { ancho: 480, alto: 480 }));
  delete x.lienzo;
  if (x.fondo) delete x.fondo.zona;
  return x;
}

function registrarApi() {
  ipcMain.handle('disenos:listar', (_e, id) => disenosDe(dispositivos.de(id) ? id : elegido));
  // Abre un diseno para el dispositivo elegido en la ventana
  ipcMain.handle('disenos:abrir', async (_e, nombre, opc = {}) => {
    if (!nombreValido(nombre)) throw new Error('Nombre de diseño no válido');
    const cambia = nombre !== dispositivos.nombreDe(elegido);
    const principal = dispositivos.esPrincipal(elegido);
    if (principal) {
      if (!fs.existsSync(dispositivos.archivoDe(elegido, nombre))) throw new Error('No existe ese diseño');
      config.ultimoDiseno = nombre;
    } else if (cambia) { if (opc.manual) dispositivos.usar(elegido, nombre); else dispositivos.mostrar(elegido, nombre); }
    if (opc.manual && (principal || cambia)) {
      const c = dispositivos.cambioDe(elegido);
      // elegido a mano con el cambio automatico activo: pasa a ser el diseno "normal"
      if (c.auto.activo) c.auto.predeterminado = nombre;
      // y el carrusel se detiene (si no, lo cambiaria enseguida)
      if (c.carruselActivo) { c.carruselActivo = null; enviarVentana('carrusel:estado', estadoCarrusel()); }
      dispositivos.agregar(elegido, nombre);
    }
    if (principal || cambia) guardarConfig();
    let diseno;
    if (esNavegador(elegido)) { // con la forma de su pantalla
      const id = elegido, o = orientacion;
      vivo = null;
      diseno = await disenoListo(id, dispositivos.medida(id, o));
      if (id !== elegido || o !== orientacion) return { nombre, diseno }; // ya se eligio otro: lo abre esa llamada
      vivo = { id, nombre, diseno, orientacion: o };
    } else {
      diseno = leerArchivoDiseno(dispositivos.archivoDe(elegido, nombre), nombre);
      vivo = { id: elegido, nombre, diseno };
    }
    actualizarPantallas(cambia && opc.manual ? dispositivos.ajusteDe(elegido, 'transicion') : null);
    pintarBandeja();
    return { nombre, diseno };
  });
  ipcMain.handle('disenos:guardar', async (_e, nombre, diseno) => {
    if (!nombreValido(nombre)) throw new Error('Usa solo letras, números, espacios, - y _ (máximo 60)');
    migrarMedios(nombre, diseno, null); // por si trae una ruta de afuera (p. ej. un diseno viejo pegado)
    const texto = JSON.stringify(diseno, null, 2) + '\n';
    // con forma: se guarda la orientacion que se esta editando, y el cuadrado no se toca
    const o = diseno.lienzo && esNavegador(elegido) ? orientacionDe(diseno.lienzo.ancho, diseno.lienzo.alto) : null;
    const destino = o ? dispositivos.rutaVersion(elegido, dispositivos.clave(o, nombre)) : fs.existsSync(rutaDiseno(nombre)) ? dispositivos.destinoDe(elegido, nombre) : rutaDiseno(nombre);
    if (!fs.existsSync(rutaDiseno(nombre))) { // nuevo: siempre entra a la galeria, cuadrado
      const base = o && vivo && vivo.nombre !== nombre ? disenoDe(elegido) : o ? await cuadrado(diseno) : null; // «Guardar como»: parte del mismo original
      fs.writeFileSync(rutaDiseno(nombre), base ? JSON.stringify(base, null, 2) + '\n' : texto);
      dispositivos.creado(elegido, nombre);
    }
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, texto);
    if (o) dispositivos.formaEditada(elegido, o, nombre); else dispositivos.editada(elegido, nombre);
    dispositivos.agregar(elegido, nombre);
    if (dispositivos.esPrincipal(elegido)) config.ultimoDiseno = nombre;
    else if (nombre !== dispositivos.nombreDe(elegido)) dispositivos.usar(elegido, nombre);
    guardarConfig();
    vivo = { id: elegido, nombre, diseno, orientacion: o };
    actualizarPantallas();
    if (!o) optimizarFondo(diseno);
    pintarBandeja();
    return true;
  });
  ipcMain.handle('disenos:nombreLibre', (_e, base) => nombreLibre(base));
  // copia el archivo tal cual (sin tocar el LCD ni el diseno activo); devuelve el nombre nuevo
  ipcMain.handle('disenos:copiar', (_e, origen) => {
    if (!nombreValido(origen) || !fs.existsSync(rutaDiseno(origen))) throw new Error('No existe ese diseño');
    const nuevo = nombreLibre(origen + ' copia');
    fs.copyFileSync(rutaDiseno(origen), rutaDiseno(nuevo));
    if (!dispositivos.esPrincipal(elegido)) {
      dispositivos.creado(elegido, nuevo);
      dispositivos.duplicar(elegido, origen, nuevo);
      avisarDispositivos();
      return nuevo;
    }
    try { galeria.guardar(GALERIA, galeria.insertarDespues(galeria.leer(GALERIA, listarDisenos()), origen, nuevo), listarDisenos()); } catch (e) { console.warn('galeria:', e.message); }
    return nuevo;
  });
  // Desde un dispositivo que no es el principal no se tocan los de la biblioteca general
  const soloSuyo = (nombre) => { if (!dispositivos.esPrincipal(elegido) && dispositivos.enBiblioteca(nombre)) throw new Error(`«${nombre}» es de la biblioteca general. Para cambiarle el nombre o borrarlo, elige «${dispositivos.de(config.principal).nombre}» en el menú de arriba.`); };
  // Cambiar el nombre: el archivo, su lugar en la galeria y todo lo que lo usa (reglas, carruseles, alertas...)
  ipcMain.handle('disenos:renombrar', (_e, viejo, nuevo) => {
    nuevo = String(nuevo || '').trim();
    if (!nombreValido(viejo) || !fs.existsSync(rutaDiseno(viejo))) throw new Error('No existe ese diseño');
    if (!nombreValido(nuevo)) throw new Error('Usa letras, números, espacios, - y _ (sin acentos).');
    if (nuevo === viejo) return viejo;
    soloSuyo(viejo);
    const soloMayusculas = nuevo.toLowerCase() === viejo.toLowerCase(); // en Windows es el mismo archivo
    if (!soloMayusculas && fs.existsSync(rutaDiseno(nuevo))) throw new Error('Ya existe un diseño con ese nombre.');
    if (soloMayusculas) { const tmp = rutaDiseno(viejo) + '.renombrando'; fs.renameSync(rutaDiseno(viejo), tmp); fs.renameSync(tmp, rutaDiseno(nuevo)); }
    else fs.renameSync(rutaDiseno(viejo), rutaDiseno(nuevo));
    try { galeria.guardar(GALERIA, galeria.renombrar(galeria.leer(GALERIA, [...listarDisenos().filter((n) => n !== nuevo), viejo]), viejo, nuevo), listarDisenos()); } catch (e) { console.warn('galeria:', e.message); }
    galeria.renombrarReferencias(config, viejo, nuevo);
    dispositivos.renombrarDiseno(viejo, nuevo);
    if (vivo && vivo.nombre === viejo) vivo.nombre = nuevo;
    formas.clear();
    guardarConfig();
    actualizarPantallas();
    registro.registrar('INFO', 'app', `diseno renombrado: ${viejo} -> ${nuevo}`);
    enviarVentana('auto:config', dispositivos.cambioDe(elegido).auto);
    enviarVentana('carrusel:estado', estadoCarrusel());
    pintarBandeja();
    return nuevo;
  });
  ipcMain.on('app:sucio', (_e, v) => { sucio = !!v; });
  // Borrar no destruye: lo mueve a disenos/papelera (se puede recuperar a mano)
  const borrarDiseno = (nombre) => {
    if (!nombreValido(nombre) || !fs.existsSync(rutaDiseno(nombre))) throw new Error('No existe ese diseño');
    if (listarDisenos().filter((n) => dispositivos.ve(config.principal, n)).length <= 1 && dispositivos.ve(config.principal, nombre)) throw new Error('Es el único diseño: crea otro antes de borrarlo');
    dispositivos.aPapelera(rutaDiseno(nombre), nombre);
    if (vivo && vivo.nombre === nombre) vivo = null;
    dispositivos.borrarDiseno(nombre);
    if (config.ultimoDiseno === nombre) config.ultimoDiseno = disenosDe(config.principal)[0];
    guardarConfig();
    actualizarPantallas();
    return disenosDe(elegido);
  };
  ipcMain.handle('disenos:borrar', (_e, nombre) => { if (nombreValido(nombre)) soloSuyo(nombre); return borrarDiseno(nombre); });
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
    if (d.lienzo) d = await cuadrado(d);
    const nombre = nombreLibre(path.basename(r.filePaths[0], '.json'));
    fs.writeFileSync(rutaDiseno(nombre), JSON.stringify(d, null, 2) + '\n');
    dispositivos.creado(elegido, nombre);
    return nombre;
  });
  ipcMain.handle('disenos:exportar', async (_e, nombre, diseno) => {
    const r = await dialog.showSaveDialog(win, { title: 'Exportar diseño', defaultPath: (nombre || 'diseno') + '.json', filters: [{ name: 'Diseño Zmatrix', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(diseno, null, 2) + '\n');
    return r.filePath;
  });
  // Galeria de Inicio: orden y grupos (los nombres que ya no existen se quitan solos)
  ipcMain.handle('galeria:leer', () => {
    const o = galeria.leer(GALERIA, listarDisenos()), general = (n) => dispositivos.enBiblioteca(n);
    return { ...o, grupos: o.grupos.map((g) => ({ ...g, disenos: g.disenos.filter(general) })), sueltos: o.sueltos.filter(general) };
  });
  ipcMain.handle('galeria:guardar', (_e, orden) => galeria.guardar(GALERIA, orden, listarDisenos()));
  ipcMain.handle('disenos:carpeta', () => shell.openPath(DISENOS_DIR));
  ipcMain.handle('motor:optimizar', (_e, diseno) => { optimizarFondo(diseno); return !!optimizarMod; });
  ipcMain.handle('motor:iconos', () => motor.iconos());
  ipcMain.handle('motor:sprite', (_e, indice) => { const m = motorElegido(); return m ? m.sprite(indice).catch(() => null) : null; });
  ipcMain.on('motor:ocultarPrevia', (_e, indice) => { const m = motorElegido(); if (m) m.ocultarPrevia(indice); });
  ipcMain.handle('disenos:existe', (_e, nombre) => nombreValido(nombre) && fs.existsSync(rutaDiseno(nombre)));
  // cada cambio del editor, aunque no este guardado: se ve en vivo en el dispositivo elegido
  ipcMain.on('motor:diseno', (_e, diseno) => {
    if (esNavegador(elegido) !== !!diseno.lienzo || (diseno.lienzo && orientacionDe(diseno.lienzo.ancho, diseno.lienzo.alto) !== orientacion)) return; // llego tarde: ya se cambio de dispositivo o de orientacion
    vivo = { id: elegido, nombre: vivo && vivo.id === elegido ? vivo.nombre : dispositivos.nombreDe(elegido), diseno, orientacion };
    actualizarPantallas();
  });
  ipcMain.handle('motor:limites', () => { const m = motorElegido(); return m ? m.limites().catch(() => []) : []; });
  ipcMain.handle('motor:fuentes', () => motor.fuentes());
  ipcMain.handle('motor:listaSensores', () => motor.listaSensores());
  ipcMain.handle('motor:sensores', () => motor.sensores());
  ipcMain.handle('motor:lcd', (_e, activo) => { config.lcd = !!activo; guardarConfig(); motor.lcd(!!activo); pintarBandeja(); return config.lcd; });
  /* --- Inicio (galeria y cambio automatico) y Ajustes --- */
  ipcMain.on('app:vista', (_e, v) => { vistaActual = v; aplicarAuto(); });
  // id: como se ve en ese dispositivo; sin id, el de la biblioteca
  ipcMain.handle('disenos:miniatura', async (_e, nombre, id) => {
    if (!nombreValido(nombre) || !fs.existsSync(rutaDiseno(nombre))) return null;
    const origen = id && dispositivos.de(id) ? archivoMiniatura(id, nombre) : rutaDiseno(nombre);
    // las versiones de un dispositivo se guardan aparte: «~» no puede ir en el nombre de un diseno
    const clave = origen === rutaDiseno(nombre) ? nombre : path.relative(path.join(DISENOS_DIR, 'equipos'), origen).slice(0, -5).replace(/[\\/]/g, '~');
    const dir = path.join(DATOS_DIR, 'miniaturas');
    const archivo = path.join(dir, `${clave}-${Math.round(fs.statSync(origen).mtimeMs)}.jpg`);
    if (fs.existsSync(archivo)) return 'data:image/jpeg;base64,' + fs.readFileSync(archivo).toString('base64');
    const b64 = await motor.miniatura(conAjustes(leerArchivoDiseno(origen, nombre)), 240);
    try {
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (f.startsWith(clave + '-') && /^\d+\.jpg$/.test(f.slice(clave.length + 1))) fs.unlinkSync(path.join(dir, f)); // versiones viejas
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
    return { ajustes: config.ajustes, auto: dispositivos.cambioDe(elegido).auto, transicion: dispositivos.ajusteDe(elegido, 'transicion'), inicioWindows, esWindows, versiones: { app: app.getVersion(), motor: vMotor }, estadoAuto: estadoAutoElegido(), fpsPredeterminadas,
      propios: Object.fromEntries(dispositivos.lista.filter((d) => !dispositivos.esPrincipal(d.id)).map((d) => [d.id, d.ajustes])) };
  });
  ipcMain.handle('ajustes:guardar', async (_e, { propios, ...nuevos }) => {
    // los de cada dispositivo que no son iguales que los del principal
    for (const [id, a] of Object.entries(propios || {})) if (!dispositivos.esPrincipal(id)) for (const k of AJUSTES) dispositivos.ponerAjuste(id, k, a[k]);
    const antes = JSON.stringify([config.ajustes.fps, config.ajustes.mapa, config.ajustes.lhm]);
    const antesUsb = (config.ajustes.usb || {}).ocultarIcono !== false;
    const climaAntes = config.ajustes.clima || null;
    config.ajustes = { ...config.ajustes, ...nuevos };
    guardarConfig();
    registro.registrar('INFO', 'app', 'ajustes guardados: ' + JSON.stringify(nuevos).slice(0, 600));
    revisarPrevias();
    const usbAntes = antesUsb, usbAhora = (config.ajustes.usb || {}).ocultarIcono !== false;
    if (usbAntes !== usbAhora) iconoUSB(usbAhora ? 'ocultarIconoUSB' : 'restaurarIconoUSB');
    if (actualizador) enviarVentana('actualizacion:estado', actualizador.estado()); // el texto de Ajustes cambia si se apagaron
    const reiniciar = JSON.stringify([config.ajustes.fps, config.ajustes.mapa, config.ajustes.lhm]) !== antes;
    if (reiniciar) await reiniciarMotor();
    else if (JSON.stringify(nuevos.clima || null) !== JSON.stringify(climaAntes) && disenoEnMotor) motor.diseno(disenoEnMotor); // la ciudad nueva llega al motor
    for (const t of talleres.values()) t.diseno = null; // reciben otra vez su diseno, con los ajustes nuevos
    revisarTalleres();
    pantallaAntes = ''; revisarPantalla();
    avisarDispositivos();
    return { reiniciado: reiniciar };
  });
  ipcMain.handle('auto:guardar', (_e, a) => {
    const c = dispositivos.cambioDe(elegido);
    c.auto = { activo: !!a.activo, predeterminado: a.predeterminado || dispositivos.nombreDe(elegido), reglas: Array.isArray(a.reglas) ? a.reglas : [] };
    guardarConfig();
    revisarAudio();
    aplicarAuto();
    pintarBandeja();
    return c.auto;
  });
  /* --- pantallas web --- */
  ipcMain.handle('web:leer', () => estadoWeb());
  ipcMain.handle('web:guardar', async (_e, n = {}) => {
    const antes = config.web.activo;
    if (typeof n.activo === 'boolean') config.web.activo = n.activo;
    if (typeof n.pin === 'string' && /^(\d{4,8})?$/.test(n.pin)) config.web.pin = n.pin;
    guardarConfig();
    if (config.web.activo !== antes) {
      await encenderWeb();
      if (!config.web.activo && !PRUEBA) firewall.cerrar();
    }
    return estadoWeb();
  });
  ipcMain.handle('app:copiarTexto', (_e, t) => { require('electron').clipboard.writeText(String(t).slice(0, 500)); });
  /* --- dispositivos: todos responden con el estado nuevo --- */
  ipcMain.handle('dispositivos:leer', () => estadoDispositivos());
  const conDispositivo = (f, libre) => (_e, id, ...a) => {
    if (!libre && id != null && !dispositivos.de(id)) throw new Error('Ese dispositivo ya no está en la lista');
    f(id, ...a);
    actualizarPantallas();
    pintarBandeja();
    return estadoDispositivos();
  };
  ipcMain.handle('dispositivos:elegir', conDispositivo((id) => elegirDispositivo(id)));
  ipcMain.handle('dispositivos:editar', conDispositivo((id, c) => dispositivos.editar(id, c || {})));
  // estos cambian que diseno se ve: la ventana vuelve a abrir el que toque
  const cambiaDiseno = (f, libre) => conDispositivo((id) => { soltarVivo(); f(id); }, libre);
  ipcMain.handle('dispositivos:ajuste', conDispositivo((id, k, v) => { dispositivos.ponerAjuste(id, k, v); revisarPantalla(); }));
  ipcMain.handle('dispositivos:principal', cambiaDiseno((id) => { olvidarMarcha(); dispositivos.ponerPrincipal(id); revisarPantalla(); }));
  ipcMain.handle('dispositivos:seguir', cambiaDiseno((id) => dispositivos.seguir(id)));
  ipcMain.handle('dispositivos:propio', cambiaDiseno((id) => dispositivos.usarPropio(id, marchaDe(config.principal).antes)));
  ipcMain.handle('dispositivos:original', cambiaDiseno((id) => dispositivos.quitarVersion(id)));
  // vertical u horizontal: cual se ve y se edita en la ventana
  ipcMain.handle('dispositivos:orientacion', cambiaDiseno((o) => { if (esNavegador(elegido) && ORIENTACIONES.includes(o)) { const m = motorElegido(); if (m) m.ocultarPrevia(null); orientacion = o; sucio = false; } }, true));
  // 'auto' (volver a generarla) | 'entero' (sin reacomodar), en la orientacion que se edita
  ipcMain.handle('dispositivos:forma', cambiaDiseno((modo) => { if (esNavegador(elegido)) dispositivos.ponerForma(elegido, orientacion, dispositivos.nombreDe(elegido), modo); }, true));
  ipcMain.handle('dispositivos:todos', cambiaDiseno(() => dispositivos.enviarATodos()));
  /* biblioteca de cada dispositivo: siempre sobre el elegido */
  ipcMain.handle('dispositivos:aBiblioteca', conDispositivo((nombre) => dispositivos.aBiblioteca(nombre), true));
  ipcMain.handle('dispositivos:copiarDiseno', conDispositivo((nombre, a) => { dispositivos.copiarA(elegido, nombre, a); formas.clear(); }, true));
  ipcMain.handle('dispositivos:quitarDiseno', conDispositivo((nombre) => { if (dispositivos.quitarDe(elegido, nombre)) borrarDiseno(nombre); }, true));
  // id y conservar son el mismo aparato: queda conservar
  ipcMain.handle('dispositivos:unir', conDispositivo((id, conservar) => {
    soltarVivo();
    if (dispositivos.esPrincipal(id)) olvidarMarcha();
    dispositivos.unir(id, String(conservar));
    if (elegido === id) { elegido = conservar; orientacion = dispositivos.orientacion(conservar); }
  }));
  ipcMain.handle('dispositivos:olvidar', cambiaDiseno((id) => {
    if (!dispositivos.olvidar(id)) throw new Error('El principal no se puede olvidar: elige otro primero');
    if (elegido === id) { elegido = config.principal; orientacion = esNavegador(elegido) ? dispositivos.orientacion(elegido) : null; }
  }));
  /* --- carruseles --- */
  ipcMain.handle('carruseles:leer', () => ({ ...estadoCarrusel(), transiciones: prog.TRANSICIONES }));
  ipcMain.handle('carruseles:guardar', (_e, lista) => {
    const c = dispositivos.cambioDe(elegido);
    c.carruseles = (Array.isArray(lista) ? lista : []).filter((x) => x && x.id).map((x) => ({
      id: String(x.id).slice(0, 40), nombre: String(x.nombre || 'Carrusel').slice(0, 60),
      disenos: (x.disenos || []).filter(nombreValido).slice(0, 50), segundos: Math.max(3, Math.min(3600, Number(x.segundos) || 30)),
      transicion: { tipo: prog.TRANSICIONES.some(([t]) => t === (x.transicion || {}).tipo) ? x.transicion.tipo : 'disolver', ms: Math.max(150, Math.min(4000, Number((x.transicion || {}).ms) || 700)) },
    }));
    if (!c.carruseles.some((x) => x.id === c.carruselActivo)) c.carruselActivo = null;
    guardarConfig();
    return estadoCarrusel();
  });
  ipcMain.handle('carruseles:activar', (_e, id) => {
    const c = dispositivos.cambioDe(elegido);
    c.carruselActivo = c.carruseles.some((x) => x.id === id) ? id : null;
    marchaDe(dispositivos.duenoDe(elegido)).carrusel.id = null; // empieza desde el primero
    guardarConfig();
    registro.registrar('INFO', 'app', c.carruselActivo ? 'carrusel activo: ' + c.carruseles.find((x) => x.id === id).nombre : 'carrusel detenido');
    aplicarAuto();
    pintarBandeja();
    return estadoCarrusel();
  });
  // Probar una transicion en un dispositivo. Entre un diseno y el mismo casi no se nota (disolver, zoom,
  // barrido... mezclan dos imagenes iguales), asi que pasa a OTRO diseno (el siguiente del carrusel
  // o cualquiera) y regresa al actual con el mismo efecto.
  ipcMain.handle('transicion:probar', (_e, tr, candidatos, id = elegido) => {
    if (!motor || !disenoEnMotor || !dispositivos.de(id)) return false;
    const nav = esNavegador(id);
    if (nav && !(web && web.conectado(id))) return { conectado: false };
    const nombre = enPantalla(id).aviso || dispositivos.nombreDe(id), n = ++pruebaTransicion;
    let lista = Array.isArray(candidatos) ? candidatos.filter((x) => typeof x === 'string') : [];
    // primero el que sigue al actual en el carrusel
    const i = lista.indexOf(nombre);
    if (i >= 0) lista = [...lista.slice(i + 1), ...lista.slice(0, i)];
    let otro = null, d = null;
    for (const x of [...lista, ...disenosDe(id)]) {
      if (x === nombre || !existeDiseno(x)) continue;
      try { d = leerDiseno(x); otro = x; break; } catch (_) {}
    }
    const ms = Math.max(150, Math.min(4000, Number((tr || {}).ms) || 700));
    if (nav) { // la pagina pregunta cada segundo y ademas espera el fondo: se le da mas tiempo
      if (!otro) return { otro: null };
      const p = { aviso: otro, tr: { tipo: String((tr || {}).tipo), ms } };
      pruebas.set(id, p);
      revisarTalleres();
      const si = (f) => () => { if (pruebas.get(id) === p) f(); };
      setTimeout(si(() => { p.vuelve = true; formas.delete(claveForma(id, 'vertical', otro)); formas.delete(claveForma(id, 'horizontal', otro)); revisarTalleres(); }), ms + 4000);
      setTimeout(si(() => pruebas.delete(id)), ms + 8000);
      return { otro };
    }
    const actual = disenoEnMotor;
    transicionPendiente = { tr, hasta: Date.now() + 4000 };
    if (!otro) { motor.diseno(actual); return { otro: null }; }
    motor.diseno(d);
    setTimeout(() => {
      // si mientras tanto otra cosa cambio el diseno (editor, regla, carrusel), no se toca
      if (n !== pruebaTransicion || cerrando || !motor || disenoEnMotor !== d) return;
      transicionPendiente = { tr, hasta: Date.now() + 4000 };
      motor.diseno(actual);
    }, ms + 1800);
    return { otro };
  });
  /* --- clima: buscar la ciudad (Open-Meteo, gratis y sin registro) --- */
  ipcMain.handle('clima:buscar', async (_e, texto) => {
    const q = String(texto || '').trim().slice(0, 80);
    if (q.length < 2) return [];
    if (PRUEBA && PRUEBA.sim) return [{ nombre: 'Monterrey, Nuevo León, México', lat: 25.67, lon: -100.31 }];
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
    dispositivos.creado(elegido, n);
    avisarDispositivos();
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
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), motorDir: MOTOR_DIR, datosDir: DATOS_DIR, lcd: config.lcd, ultimoDiseno: dispositivos.nombreDe(elegido), dispositivos: estadoDispositivos(), estado: ultimoEstado, audio: captura ? captura.estado : null, faltan: ultimosFaltan }));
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
  if (vivo) fondos.push(vivo.diseno.fondo);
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
  if (vivo) { // los archivos ya se guardaron con la ruta nueva; falta lo que esta abierto
    const d = JSON.parse(JSON.stringify(vivo.diseno));
    let cambio = false;
    for (const [obj, k] of require('./paquete').rutasDe(d)) {
      if (obj[k] === rep.de) { obj[k] = rep.a; if (obj === d.fondo) { delete obj.inicio; delete obj.fin; if (obj.tipo === 'gif') obj.tipo = 'video'; } cambio = true; }
    }
    if (cambio) vivo.diseno = d;
  }
  actualizarPantallas();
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
      title: 'Zmatrix', message: `«${dispositivos.nombreDe(elegido)}» tiene cambios sin guardar.` });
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
      title: 'Zmatrix', message: `«${dispositivos.nombreDe(elegido)}» tiene cambios sin guardar.` });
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
  const disenos = disenosDe(config.principal);
  const estado = !config.lcd ? 'LCD libre' : ultimoEstado && ultimoEstado.usb === 'conectado' ? 'enviando' : 'buscando el LCD';
  bandeja.setToolTip(`Zmatrix · ${nombreVisible()} · ${estado}`);
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Zmatrix', click: abrirEditor },
    { type: 'separator' },
    { label: 'Diseño', submenu: disenos.map((n) => ({ label: n, type: 'radio', checked: n === config.ultimoDiseno, click: () => usarDiseno(n) })) },
    { label: 'Mostrar en el LCD', type: 'checkbox', checked: !!config.lcd, click: (it) => ponerLcd(it.checked) },
    { label: 'Cambio automático de diseño', type: 'checkbox', checked: !!config.auto.activo, enabled: (config.auto.reglas || []).length > 0,
      click: (it) => { config.auto.activo = it.checked; if (!config.auto.predeterminado) config.auto.predeterminado = config.ultimoDiseno; guardarConfig(); revisarAudio(); aplicarAuto(); enviarVentana('auto:config', dispositivos.cambioDe(elegido).auto); pintarBandeja(); } },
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
  cambiarDiseno(nombre);
  if (ventanaAbierta()) { win.show(); win.focus(); }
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
  for (const ev of ['minimize', 'restore', 'hide', 'show', 'focus', 'blur']) w.on(ev, () => { if (win === w) revisarPrevias(); });
  w.on('close', (ev) => {
    if (!sucio || PRUEBA) return;
    const r = dialog.showMessageBoxSync(w, { type: 'question', buttons: ['Cerrar sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'Zmatrix Studio', message: `«${dispositivos.nombreDe(elegido)}» tiene cambios sin guardar.`, detail: 'Si cierras, la pantalla vuelve a mostrar la versión guardada.' });
    if (r === 1) ev.preventDefault();
  });
  w.on('closed', () => {
    if (win === w) win = null;
    if (!motor || cerrando) return; // al salir o reiniciar no hay nada que restaurar
    motor.ocultarPrevia(null);
    // cada pantalla vuelve al diseno guardado (sin las ediciones que no se guardaron)
    soltarVivo();
    sucio = false; dispositivosAntes = '';
    actualizarPantallas();
    pintarBandeja();
  });
  elegido = config.principal;
  orientacion = esNavegador(elegido) ? dispositivos.orientacion(elegido) : null;
  revisarTalleres();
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
  if (PRUEBA && PRUEBA.puerto) config.web.puerto = PRUEBA.puerto;
  registro.registrar('INFO', 'app', `Zmatrix Studio ${app.getVersion()} · motor ${versionMotor()} · Electron ${process.versions.electron} · Windows ${os.release()} · ${process.argv.includes('--bandeja') ? 'en bandeja' : 'con ventana'}${process.argv.includes('--reinicio') ? ' (reinicio)' : ''}`);
  if (!listarDisenos().includes(config.ultimoDiseno)) config.ultimoDiseno = listarDisenos().find((n) => !(config.soloDe || {})[n]);
  if (PRUEBA && PRUEBA.diseno) config.ultimoDiseno = PRUEBA.diseno;
  delete config.web.diseno; // de una prueba anterior: ahora cada dispositivo tiene el suyo
  dispositivos.normalizar();
  registrarApi();
  // Biblioteca de medios al dia (lo que ya habia en media\ entra como «original completo") y fuera de cache\
  // las copias de video que ya ningun diseno usa. Despues de arrancar, sin estorbar al LCD.
  setTimeout(() => { try { biblioteca.sincronizar(DATOS_DIR); } catch (_) {} limpiarCacheSinUso(); }, PRUEBA ? 500 : 30000);
  Menu.setApplicationMenu(null);
  await arrancarMotor(disenoDe(LCD));
  encenderWeb().catch((e) => registro.registrar('ERROR', 'app', 'web: ' + e.message));
  crearVigiaApagado();
  marcarActivo(dispositivos.nombreDe(LCD));
  setInterval(aplicarAuto, 1000); // reglas del cambio automatico, carrusel, alertas y resumen
  setInterval(revisarAlertas, 2000);
  setInterval(alimentarTalleres, 1000);
  setInterval(() => { revisarTalleres(); avisarDispositivos(); }, 2000); // equipos que se conectan o se van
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
  clearTimeout(webReintento);
  if (web) await web.detener();
  await Promise.all([motor, ...[...talleres.values()].map((t) => t.motor)].filter(Boolean).map((m) => m.detener().catch(() => {}))); // libera el LCD: vuelve a su logo
  // primero se cierra la ventana (sus eventos ya no tocan la bandeja) y al final se quita el icono
  if (win && !win.isDestroyed()) win.destroy();
  if (bandeja && !bandeja.isDestroyed()) bandeja.destroy();
  bandeja = null;
  for (const w of BrowserWindow.getAllWindows()) { try { w.destroy(); } catch (_) {} } // ventanas ocultas (audio, vigia)
}

