'use strict';
/*
 * Arranque automatico de LibreHardwareMonitor (LHM) para no tener que abrirlo a mano.
 *
 * Si LHM no responde y esta en herramientas\LibreHardwareMonitor\LibreHardwareMonitor.exe:
 *  1. ajusta su archivo de opciones (LibreHardwareMonitor.config) para que arranque minimizado en la
 *     bandeja y con el servidor web activo (runWebServerMenuItem, startMinMenuItem, minTrayMenuItem,
 *     minCloseMenuItem); las demas opciones que tenga se respetan
 *  2. lo inicia oculto y espera a que su servidor web responda
 *
 * LHM necesita permisos de administrador (lee sensores con un controlador del sistema): zmatrix debe
 * correr como administrador, igual que para PresentMon.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OPCIONES = { runWebServerMenuItem: 'true', startMinMenuItem: 'true', minTrayMenuItem: 'true', minCloseMenuItem: 'true' };
// Oculto: sin icono en la bandeja ("Minimize To Tray" apagado) y la ventana se esconde al arrancar.
// Funciona en Windows 10 y 11 y con cualquier version de LHM.
const OPCIONES_OCULTO = { runWebServerMenuItem: 'true', startMinMenuItem: 'true', minTrayMenuItem: 'false', minCloseMenuItem: 'false' };
const SCRIPT_OCULTAR = path.join(__dirname, 'herramientas', 'ocultar-ventana.ps1');

// Esconde la ventana de LHM (y su boton en la barra de tareas); revisa ~20 s por si aparece tarde
function ocultarVentana(pid) {
  if (process.platform !== 'win32' || !pid || !fs.existsSync(SCRIPT_OCULTAR)) return;
  try {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_OCULTAR, '-Proceso', String(pid)], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('exit', () => { if (!/ocultas: [1-9]/.test(out)) console.warn('Aviso: no encontre la ventana de LibreHardwareMonitor para ocultarla (' + out.trim() + ')'); });
    p.on('error', () => {});
  } catch (_) {}
}

// En herramientas\ de la app o en %ProgramData%\Zmatrix\herramientas (la version instalada reemplaza su
// carpeta al actualizar; ahi se conserva)
function buscarLHM(baseDir) {
  const bases = [path.join(baseDir, 'herramientas')];
  if (process.env.ProgramData) bases.push(path.join(process.env.ProgramData, 'Zmatrix', 'herramientas'));
  for (const b of bases) {
    for (const p of [path.join(b, 'LibreHardwareMonitor', 'LibreHardwareMonitor.exe'), path.join(b, 'LibreHardwareMonitor.exe')]) {
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

// Pone las opciones necesarias en el .config de LHM sin borrar las del usuario
function ajustarConfig(rutaConfig, opciones = OPCIONES) {
  let xml = fs.existsSync(rutaConfig) ? fs.readFileSync(rutaConfig, 'utf8')
    : '<?xml version="1.0" encoding="utf-8"?>\n<configuration>\n  <appSettings>\n  </appSettings>\n</configuration>\n';
  if (!/<appSettings\s*\/?>/i.test(xml)) xml = xml.replace(/<configuration>/i, '<configuration>\n  <appSettings>\n  </appSettings>');
  xml = xml.replace(/<appSettings\s*\/>/i, '<appSettings>\n  </appSettings>');
  for (const [k, v] of Object.entries(opciones)) {
    const re = new RegExp(`(<add\\s+key="${k}"\\s+value=")[^"]*(")`, 'i');
    if (re.test(xml)) xml = xml.replace(re, `$1${v}$2`);
    else xml = xml.replace(/<\/appSettings>/i, `    <add key="${k}" value="${v}" />\n  </appSettings>`);
  }
  fs.writeFileSync(rutaConfig, xml);
  return xml;
}

/*
 * Las versiones nuevas de LHM (.NET 8/10) necesitan el ".NET Desktop Runtime" instalado en Windows.
 * Sin el, LibreHardwareMonitor.exe no abre (sin ningun aviso) y antes Zmatrix esperaba 20 s en balde.
 * Devuelve el nombre de lo que falta (p. ej. ".NET Desktop Runtime 10") o null si esta todo.
 * opc.raices: carpetas dotnet donde buscar (pruebas)
 */
function faltaDotnet(exe, opc = {}) {
  const rc = path.join(path.dirname(exe), path.basename(exe, path.extname(exe)) + '.runtimeconfig.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(rc, 'utf8')); } catch (_) { return null; } // .NET Framework: viene con Windows
  const ro = j.runtimeOptions || {};
  const fws = ro.frameworks || (ro.framework ? [ro.framework] : []);
  const raices = opc.raices || [process.env.DOTNET_ROOT, process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'dotnet'), process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'dotnet')].filter(Boolean);
  for (const fw of fws) {
    if (!fw || !fw.name || !fw.version) continue;
    const [may, men] = String(fw.version).split('.').map(Number);
    const hay = raices.some((r) => {
      let vs = [];
      try { vs = fs.readdirSync(path.join(r, 'shared', fw.name)); } catch (_) { return false; }
      return vs.some((v) => { const [a, b] = v.split('.').map(Number); return a === may && b >= (men || 0); });
    });
    // el "Desktop Runtime" trae tambien el runtime base: si la app usa los dos, ese es el que hay que instalar
    const escritorio = fws.some((x) => x && x.name === 'Microsoft.WindowsDesktop.App');
    if (!hay) return (escritorio ? '.NET Desktop Runtime ' : '.NET Runtime ') + may + ' (x64)';
  }
  return null;
}

async function responde(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch (_) { return false; }
}

/*
 * Devuelve { estado, proc, mensaje }:
 *   'ya-corria'      LHM ya respondia (no se toca)
 *   'iniciado'       se inicio y su servidor web ya responde (proc = el proceso)
 *   'no-encontrado'  no esta en herramientas\
 *   'error'          no pudo iniciar (casi siempre: falta ejecutar como administrador)
 * opc.comando: [ejecutable, ...args] para pruebas
 */
async function asegurarLHM({ baseDir, url = 'http://localhost:8085/data.json', comando, esperaMs = 20000, oculto = false } = {}) {
  if (await responde(url)) return { estado: 'ya-corria' };
  const exe = comando ? null : buscarLHM(baseDir);
  if (!comando && !exe) return { estado: 'no-encontrado' };
  const falta = exe && process.platform === 'win32' ? faltaDotnet(exe) : null;
  if (falta) return { estado: 'error', mensaje: 'falta instalar el ' + falta + ' de Microsoft (https://dotnet.microsoft.com/download): sin el LibreHardwareMonitor no abre' };
  try {
    if (exe) ajustarConfig(path.join(path.dirname(exe), 'LibreHardwareMonitor.config'), oculto ? OPCIONES_OCULTO : OPCIONES);
  } catch (e) {
    return { estado: 'error', mensaje: 'no pude ajustar su configuracion: ' + e.message };
  }
  const [ej, ...args] = comando || [exe];
  let proc;
  let fallo = null;
  try {
    proc = spawn(ej, args, { cwd: exe ? path.dirname(exe) : undefined, stdio: 'ignore', windowsHide: true });
    proc.on('error', (e) => { fallo = e; });
  } catch (e) {
    fallo = e;
  }
  const limite = Date.now() + esperaMs;
  while (Date.now() < limite) {
    if (fallo) break;
    if (await responde(url)) {
      if (oculto && exe && proc) ocultarVentana(proc.pid);
      return { estado: 'iniciado', proc };
    }
    if (proc && proc.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 400));
  }
  try { if (proc && proc.exitCode === null) proc.kill(); } catch (_) {}
  const m = fallo ? fallo.message : 'no respondio a tiempo';
  const admin = /740|EACCES|elevat|UNKNOWN/i.test(m) ? ' (ejecuta zmatrix como administrador)' : '';
  return { estado: 'error', mensaje: m + admin };
}

/*
 * Icono de LHM en la bandeja: se manda al area oculta (la flechita ^ junto al reloj).
 * Windows 11 guarda por cada icono si se muestra o no en HKCU\Control Panel\NotifyIconSettings\<id>
 * (valor IsPromoted). Solo se cambia la entrada de LibreHardwareMonitor.exe, del usuario actual.
 * La entrada la crea Windows cuando el icono aparece por primera vez, por eso se reintenta unos segundos.
 * (En Windows 10 esa clave no existe: ahi no hace nada.)
 */
const CLAVE_ICONOS = 'HKCU\\Control Panel\\NotifyIconSettings';

// Lee la salida de "reg query <clave> /s" y devuelve las subclaves de LHM con su IsPromoted
function entradasLHM(salida) {
  const r = [];
  let actual = null;
  for (const linea of String(salida).split(/\r?\n/)) {
    if (/^HKEY_/i.test(linea)) { actual = { clave: linea.trim(), exe: '', promovido: null }; r.push(actual); continue; }
    const m = /^\s+(\S+)\s+REG_\w+\s+(.*)$/.exec(linea);
    if (!m || !actual) continue;
    if (m[1] === 'ExecutablePath') actual.exe = m[2].trim();
    if (m[1] === 'IsPromoted') actual.promovido = parseInt(m[2], 16) === 1;
  }
  return r.filter((x) => /LibreHardwareMonitor\.exe$/i.test(x.exe));
}

function reg(args) {
  const { execFile } = require('child_process');
  return new Promise((ok) => execFile('reg.exe', args, { windowsHide: true }, (err, stdout) => ok(err ? '' : String(stdout))));
}

async function ocultarIconoLHM() {
  if (process.platform !== 'win32') return 0;
  let cambiadas = 0;
  for (const e of entradasLHM(await reg(['query', CLAVE_ICONOS, '/s']))) {
    if (e.promovido === false) continue;
    await reg(['add', e.clave, '/v', 'IsPromoted', '/t', 'REG_DWORD', '/d', '0', '/f']);
    cambiadas++;
  }
  return cambiadas;
}

// En segundo plano: ahora y unos segundos despues (cuando Windows ya registro el icono)
function ocultarIconoLHMLuego() {
  if (process.platform !== 'win32') return;
  for (const ms of [0, 4000, 15000, 45000]) setTimeout(() => { ocultarIconoLHM().catch(() => {}); }, ms).unref();
}

/*
 * Lectura directa (sin abrir la app de LHM, sin icono en la bandeja):
 * herramientas\lhm-directo.ps1 carga LibreHardwareMonitorLib.dll (viene junto a LibreHardwareMonitor.exe)
 * y escribe cada segundo el mismo arbol que el data.json del servidor web de LHM.
 * Si la libreria no carga (p. ej. la version para .NET 8 en Windows PowerShell 5) se prueba con
 * PowerShell 7 (pwsh) si esta instalado; si tampoco, Zmatrix vuelve a abrir la app como antes.
 */
const SCRIPT_DIRECTO = path.join(__dirname, 'herramientas', 'lhm-directo.ps1');

function buscarLibreria(baseDir) {
  const exe = buscarLHM(baseDir);
  const dirs = [exe ? path.dirname(exe) : null, path.join(baseDir, 'herramientas', 'LibreHardwareMonitor'), path.join(baseDir, 'herramientas')].filter(Boolean);
  for (const d of dirs) { const p = path.join(d, 'LibreHardwareMonitorLib.dll'); if (fs.existsSync(p)) return p; }
  return null;
}

class LHMDirecto {
  // comando: [ejecutable, ...args] (por defecto PowerShell con el script); para pruebas se cambia
  constructor({ dll, comando }) {
    this.dll = dll;
    this.comandos = comando ? [comando] : [
      ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_DIRECTO, '-Dll', dll],
      ['pwsh.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_DIRECTO, '-Dll', dll],
    ];
    this.k = 0;            // cual comando se esta usando
    this.errores = [];     // un mensaje por intento (para el registro)
    this.ultimo = null;    // { raiz, t }
    this.error = '';
    this.vivo = false;
    this.listo = false;    // ya dio datos alguna vez
    this.reintentos = 0;
  }

  lanzar() {
    const [ej, ...args] = this.comandos[this.k];
    let proc;
    this.error = '';
    try { proc = spawn(ej, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); } catch (e) { this.error = e.message; this.alSalir(null, -1, true); return; }
    this.proc = proc;
    let resto = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (d) => {
      const lineas = (resto + d).split(/\r?\n/);
      resto = lineas.pop();
      for (const l of lineas) this.recibir(l);
    });
    proc.stderr.on('data', (d) => { this.error = (this.error + d).slice(-1500); });
    let fin = false;
    const salir = (code) => { if (fin) return; fin = true; this.alSalir(proc, code); };
    proc.on('error', (e) => { this.error = /ENOENT/.test(e.message) ? 'no esta instalado' : e.message; salir(-1); }); // p. ej. pwsh no instalado
    proc.on('exit', (code) => salir(code));
  }

  recibir(l) {
    l = l.replace(/^\uFEFF/, '').trim(); // por si PowerShell antepone la marca BOM
    if (!l.startsWith('{')) return;
    let o;
    try { o = JSON.parse(l); } catch (_) { return; }
    if (o.info) { this.info = o.info; return; }
    if (o.error) { this.error = o.error; return; }
    this.ultimo = { raiz: o, t: Date.now() };
    this.listo = true;
    this.reintentos = 0;
  }

  alSalir(proc, code, forzar = false) {
    if (!forzar && proc && proc !== this.proc) return;
    this.proc = null;
    if (!this.vivo) return;
    // nunca dio datos: se prueba el siguiente comando (pwsh); si no hay mas, se rinde
    if (!this.listo) {
      const ej = path.basename(this.comandos[this.k][0]);
      this.errores.push(ej + ': ' + ((this.error || '').trim().split('\n').pop() || 'se cerro con codigo ' + code).slice(0, 220));
      if (this.k + 1 < this.comandos.length) { this.k++; this.lanzar(); return; }
      this.vivo = false;
      this.rendido = true;
      return;
    }
    // ya funcionaba y se cerro: se reinicia con espera creciente
    this.reintentos++;
    console.warn('Aviso: el lector de sensores (sin ventana) se cerro (codigo ' + code + ')' + (this.error ? ': ' + this.error.trim().split('\n').pop() : '') + '. Reintentando.');
    this.timer = setTimeout(() => { if (this.vivo) this.lanzar(); }, Math.min(60000, 3000 * this.reintentos));
  }

  iniciar() { this.vivo = true; this.lanzar(); }

  // Espera los primeros datos. true si llegaron.
  async esperar(ms = 15000) {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (this.listo) return true;
      if (this.rendido) return false;
      await new Promise((r) => setTimeout(r, 150));
    }
    return this.listo;
  }

  // Arbol como el data.json de LHM (error si los datos estan viejos: asi se usa otra fuente)
  raiz() {
    if (!this.ultimo || Date.now() - this.ultimo.t > 6000) throw new Error('sin datos recientes');
    return this.ultimo.raiz;
  }

  cerrar() {
    this.vivo = false;
    clearTimeout(this.timer);
    if (this.proc) { try { this.proc.kill(); } catch (_) {} this.proc = null; }
  }
}

// { estado: 'listo', lector } | { estado: 'no-encontrado' } | { estado: 'error', mensaje }
async function iniciarDirecto(baseDir, { comando, esperaMs = 15000 } = {}) {
  const dll = comando ? 'prueba' : buscarLibreria(baseDir);
  if (!dll) return { estado: 'no-encontrado' };
  if (!comando && process.platform !== 'win32') return { estado: 'no-encontrado' };
  const lector = new LHMDirecto({ dll, comando });
  if (!comando && esNet8(dll)) lector.comandos = lector.comandos.filter((c) => /pwsh/i.test(c[0])); // PowerShell 5 no puede
  lector.iniciar();
  if (await lector.esperar(esperaMs)) return { estado: 'listo', lector };
  lector.cerrar();
  return { estado: 'error', mensaje: lector.errores.length ? lector.errores.join(' | ') : 'no respondio en ' + Math.round(esperaMs / 1000) + ' s' };
}

// La version de LHM para .NET 8 trae LibreHardwareMonitor.runtimeconfig.json; Windows PowerShell 5
// (el de Windows 10/11) no puede cargar su libreria: solo PowerShell 7 (pwsh)
function esNet8(dll) {
  const d = path.dirname(dll);
  return fs.existsSync(path.join(d, 'LibreHardwareMonitor.runtimeconfig.json')) || fs.existsSync(path.join(d, 'LibreHardwareMonitorLib.deps.json'));
}

// Datos de la carpeta de LHM para el diagnostico
function infoLHM(baseDir) {
  const exe = buscarLHM(baseDir);
  if (!exe) return { encontrado: false };
  const d = path.dirname(exe);
  let archivos = [];
  try { archivos = fs.readdirSync(d).filter((f) => /\.(dll|exe|json|config)$/i.test(f)); } catch (_) {}
  let config = '';
  try { config = (fs.readFileSync(path.join(d, 'LibreHardwareMonitor.config'), 'utf8').match(/<add key="(runWebServerMenuItem|startMinMenuItem|minTrayMenuItem|minCloseMenuItem|listenerPort)" value="[^"]*"/g) || []).join(' '); } catch (_) {}
  const dll = path.join(d, 'LibreHardwareMonitorLib.dll');
  return { encontrado: true, carpeta: d, faltaDotnet: faltaDotnet(exe), net8: fs.existsSync(dll) ? esNet8(dll) : null, config, archivos: archivos.slice(0, 60) };
}

module.exports = { faltaDotnet, infoLHM, ocultarVentana, OPCIONES_OCULTO, iniciarDirecto, buscarLibreria, LHMDirecto, responde, asegurarLHM, ajustarConfig, buscarLHM, OPCIONES, entradasLHM, ocultarIconoLHM, ocultarIconoLHMLuego };
