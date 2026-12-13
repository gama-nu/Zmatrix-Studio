'use strict';
/*
 * FPS de cualquier juego (ventana, sin bordes o pantalla completa) con Intel PresentMon.
 *
 * - PresentMon (consola, licencia MIT) escribe por stdout una fila CSV por cada cuadro de cada
 *   aplicacion: columnas "Application", "ProcessID", "MsBetweenPresents"...
 * - Un ayudante de PowerShell dice cada 0.5 s que proceso tiene la ventana en primer plano.
 * - FPS = cuadros del proceso en primer plano durante el ultimo segundo. Si ese proceso no esta
 *   dibujando (escritorio, una app quieta) o esta en la lista de excluidos, no hay FPS (null).
 *
 * PresentMon usa ETW de Windows: necesita ejecutarse como administrador
 * (o un usuario del grupo "Usuarios del registro de rendimiento" / "Performance Log Users").
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Programas que dibujan cuadros pero no son juegos (el usuario puede quitar cualquiera en Ajustes)
const EXCLUIDOS = [
  // navegadores y vistas web
  'chrome.exe', 'msedge.exe', 'msedgewebview2.exe', 'firefox.exe', 'opera.exe', 'opera_gx.exe', 'brave.exe', 'vivaldi.exe',
  // tiendas y launchers de juegos
  'epicgameslauncher.exe', 'epicwebhelper.exe', 'steam.exe', 'steamwebhelper.exe', 'battle.net.exe', 'eadesktop.exe', 'origin.exe',
  'galaxyclient.exe', 'upc.exe', 'ubisoftconnect.exe', 'riotclientux.exe', 'riotclientservices.exe', 'xboxpcapp.exe',
  // musica, video y estudio
  'spotify.exe', 'fl64.exe', 'fl.exe', 'vlc.exe', 'mpc-hc64.exe', 'mpc-be64.exe', 'potplayermini64.exe', 'wmplayer.exe',
  'microsoft.media.player.exe', 'video.ui.exe', 'obs64.exe',
  // chat
  'discord.exe', 'whatsapp.exe', 'telegram.exe', 'ms-teams.exe', 'teams.exe', 'slack.exe', 'zoom.exe',
  // Windows, utilidades y el propio Zmatrix
  'dwm.exe', 'explorer.exe', 'searchhost.exe', 'startmenuexperiencehost.exe', 'shellexperiencehost.exe', 'textinputhost.exe',
  'applicationframehost.exe', 'code.exe', 'mastercenter.exe', 'librehardwaremonitor.exe', 'radeonsoftware.exe', 'amdrsserv.exe',
  'nvidia app.exe', 'nvidia overlay.exe', 'powershell.exe', 'windowsterminal.exe', 'cmd.exe', 'conhost.exe', 'openconsole.exe',
  'zmatrix studio.exe', 'electron.exe',
];

// "C:\\Juegos\\Algo.EXE", "\"algo.exe\"" o "algo" -> "algo.exe"
function normalizarExe(x) {
  let n = String(x == null ? '' : x).trim().replace(/^"+|"+$/g, '').split(/[\\/]/).pop().trim().toLowerCase();
  if (n && !n.endsWith('.exe')) n += '.exe';
  return n;
}

const FRENTE_PS = [
  'Add-Type @"',
  'using System; using System.Runtime.InteropServices;',
  'public class ZmFrente {',
  '  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();',
  '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);',
  '  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);',
  '  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);',
  '  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);',
  '  public struct RECT { public int L, T, R, B; }',
  '  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }',
  '}',
  '"@',
  // por linea: "pid,1" si la ventana del frente cubre todo su monitor (pantalla completa o sin bordes), si no "pid,0"
  'while ($true) { $p = 0; $h = [ZmFrente]::GetForegroundWindow(); [void][ZmFrente]::GetWindowThreadProcessId($h, [ref]$p);',
  '  $r = New-Object ZmFrente+RECT; [void][ZmFrente]::GetWindowRect($h, [ref]$r);',
  '  $mi = New-Object ZmFrente+MONITORINFO; $mi.cbSize = [Runtime.InteropServices.Marshal]::SizeOf($mi);',
  '  [void][ZmFrente]::GetMonitorInfo([ZmFrente]::MonitorFromWindow($h, 2), [ref]$mi); $m = $mi.rcMonitor;',
  '  $c = [int]($r.L -le $m.L -and $r.T -le $m.T -and $r.R -ge $m.R -and $r.B -ge $m.B -and $m.R -gt $m.L);',
  '  [Console]::Out.WriteLine("$p,$c"); [Console]::Out.Flush(); Start-Sleep -Milliseconds 500 }',
].join('\n');

// Busca PresentMon*.exe en la carpeta "herramientas" del proyecto
function buscarPresentMon(baseDir) {
  const dir = path.join(baseDir, 'herramientas');
  if (!fs.existsSync(dir)) return null;
  const exe = fs.readdirSync(dir).filter((f) => /^presentmon.*\.exe$/i.test(f)).sort().pop();
  return exe ? path.join(dir, exe) : null;
}

// Lee lineas completas de un stream
function porLineas(stream, alLinea) {
  let resto = '';
  stream.setEncoding('utf8');
  stream.on('data', (txt) => {
    const partes = (resto + txt).split(/\r?\n/);
    resto = partes.pop();
    for (const l of partes) if (l) alLinea(l);
  });
}

class FpsPresentMon {
  /*
   * opc.comandoPM / opc.comandoFrente: [ejecutable, ...args] (se pueden reemplazar en pruebas)
   * opc.excluir: nombres de .exe extra a ignorar (excepciones del usuario)
   * opc.permitir: excepciones predeterminadas que el usuario quito (si cuentan como juego)
   */
  constructor(opc = {}) {
    const permitir = new Set((opc.permitir || []).map(normalizarExe));
    this.excluidos = new Set([...EXCLUIDOS.filter((x) => !permitir.has(x)), ...(opc.excluir || []).map(normalizarExe)].filter(Boolean));
    // modo: "ventanas" (cualquier app 3D al frente), "pantalla" (solo pantalla completa o sin bordes),
    //       "lista" (solo los .exe de opc.solo)
    this.modo = ['pantalla', 'lista'].includes(opc.modo) ? opc.modo : 'ventanas';
    this.solo = new Set((opc.solo || []).map(normalizarExe).filter(Boolean));
    this.frenteCompleta = true;
    this.comandoPM = opc.comandoPM || [opc.exe, '--output_stdout', '--no_console_stats', '--stop_existing_session',
      '--session_name', 'ZmatrixFPS', '--no_track_input', '--no_track_gpu', '--no_track_display', '--exclude', 'dwm.exe'];
    this.comandoFrente = opc.comandoFrente || ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', FRENTE_PS];
    this.porPid = new Map(); // pid -> { app, cuadros: [ms...], ultimo: t }
    this.frente = null;
    this.cols = null;
    this.error = '';
    this.vivo = false;
    this.filas = 0; // cuadros recibidos: si ya llegaron, PresentMon funciona y su respuesta manda
  }

  iniciar() {
    const [exe, ...args] = this.comandoPM;
    this.pm = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    this.vivo = true;
    porLineas(this.pm.stdout, (l) => this.fila(l));
    this.pm.stderr.on('data', (d) => { this.error = (this.error + d.toString()).slice(-2000); });
    this.pm.on('exit', (c) => { this.vivo = false; if (c && !this.error) this.error = 'PresentMon termino con codigo ' + c; });
    this.pm.on('error', (e) => { this.vivo = false; this.error = e.message; });

    const [exeF, ...argsF] = this.comandoFrente;
    this.ps = spawn(exeF, argsF, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    porLineas(this.ps.stdout, (l) => {
      const [p, c] = l.split(',');
      const pid = parseInt(p, 10);
      if (pid > 0) { this.frente = pid; this.frenteCompleta = c === undefined ? true : c.trim() === '1'; }
    });
    this.ps.on('error', () => {});
  }

  fila(l) {
    const c = l.split(',');
    if (!this.cols) { // la primera fila es la cabecera: se ubican las columnas por nombre
      if (!c.includes('ProcessID')) return;
      this.cols = { app: c.indexOf('Application'), pid: c.indexOf('ProcessID'), ms: c.indexOf('MsBetweenPresents') };
      if (this.cols.ms < 0) this.cols.ms = c.indexOf('MsBetweenDisplayChange');
      return;
    }
    const pid = parseInt(c[this.cols.pid], 10);
    const ms = parseFloat(c[this.cols.ms]); // puede ser "NA"
    if (!(pid > 0) || !(ms > 0) || ms > 1000) return;
    let st = this.porPid.get(pid);
    if (!st) { st = { app: c[this.cols.app] || '', cuadros: [], ultimo: 0 }; this.porPid.set(pid, st); }
    this.filas++;
    st.cuadros.push(ms);
    if (st.cuadros.length > 1000) st.cuadros.splice(0, st.cuadros.length - 1000);
    st.ultimo = Date.now();
  }

  // Cuadros por segundo de un proceso (en el ultimo segundo), sin aplicar reglas
  fpsCrudo(pid, ahora = Date.now()) {
    const st = this.porPid.get(pid);
    if (!st || ahora - st.ultimo > 1500) return null;
    let suma = 0, n = 0;
    for (let i = st.cuadros.length - 1; i >= 0 && suma < 1000; i--) { suma += st.cuadros[i]; n++; }
    return n >= 2 && suma > 0 ? (n * 1000) / suma : null;
  }

  // ¿Este programa cuenta como juego segun el modo y las excepciones?
  cuenta(app) {
    const a = String(app || '').toLowerCase();
    return this.modo === 'lista' ? this.solo.has(a) : !this.excluidos.has(a);
  }

  // FPS del proceso indicado: cuadros dentro del ultimo segundo de tiempo de juego
  fpsDe(pid, ahora = Date.now()) {
    const st = this.porPid.get(pid);
    if (!st || !this.cuenta(st.app)) return null;
    if (this.modo === 'pantalla' && pid === this.frente && !this.frenteCompleta) return null;
    return this.fpsCrudo(pid, ahora);
  }

  async leer() {
    if (!this.vivo) throw new Error(this.error || 'PresentMon no esta corriendo');
    const ahora = Date.now();
    for (const [pid, st] of this.porPid) if (ahora - st.ultimo > 10000) this.porPid.delete(pid);
    let fps = this.frente ? this.fpsDe(this.frente, ahora) : null;
    const st = this.frente && this.porPid.get(this.frente);
    // Si PresentMon ya esta midiendo, su "no hay juego" es definitivo (0): asi el FPS del driver
    // (que cuenta navegadores, videos y launchers) no se cuela y se respetan las excepciones.
    if (fps == null && this.frente && this.filas > 0) fps = 0;
    const fpsProcesos = [];
    for (const [pid, p] of this.porPid) {
      const f = this.fpsCrudo(pid, ahora);
      if (f != null) fpsProcesos.push({ app: p.app, pid, fps: Math.round(f), frente: pid === this.frente, cuenta: this.cuenta(p.app) });
    }
    return { fps, fpsApp: fps > 0 && st ? st.app : null, fpsProcesos };
  }

  cerrar() {
    for (const p of [this.pm, this.ps]) if (p && p.exitCode === null) { try { p.kill(); } catch (_) {} }
    this.vivo = false;
  }
}

module.exports = { FpsPresentMon, buscarPresentMon, EXCLUIDOS, normalizarExe };
