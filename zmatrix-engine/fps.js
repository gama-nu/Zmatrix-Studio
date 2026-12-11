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

// Programas que dibujan cuadros pero no son juegos
const EXCLUIDOS = [
  'dwm.exe', 'explorer.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'opera.exe', 'opera_gx.exe', 'brave.exe', 'vivaldi.exe',
  'discord.exe', 'spotify.exe', 'steamwebhelper.exe', 'epicwebhelper.exe', 'searchhost.exe', 'startmenuexperiencehost.exe',
  'shellexperiencehost.exe', 'textinputhost.exe', 'applicationframehost.exe', 'code.exe', 'mastercenter.exe',
  'librehardwaremonitor.exe', 'obs64.exe', 'radeonsoftware.exe', 'amdrsserv.exe', 'powershell.exe', 'windowsterminal.exe', 'cmd.exe', 'conhost.exe', 'openconsole.exe',
];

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
   * opc.excluir: nombres de .exe extra a ignorar
   */
  constructor(opc = {}) {
    this.excluidos = new Set([...EXCLUIDOS, ...(opc.excluir || [])].map((x) => x.toLowerCase()));
    // modo: "ventanas" (cualquier app 3D al frente), "pantalla" (solo pantalla completa o sin bordes),
    //       "lista" (solo los .exe de opc.solo)
    this.modo = ['pantalla', 'lista'].includes(opc.modo) ? opc.modo : 'ventanas';
    this.solo = new Set((opc.solo || []).map((x) => String(x).trim().toLowerCase()).filter(Boolean));
    this.frenteCompleta = true;
    this.comandoPM = opc.comandoPM || [opc.exe, '--output_stdout', '--no_console_stats', '--stop_existing_session',
      '--session_name', 'ZmatrixFPS', '--no_track_input', '--no_track_gpu', '--no_track_display', '--exclude', 'dwm.exe'];
    this.comandoFrente = opc.comandoFrente || ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', FRENTE_PS];
    this.porPid = new Map(); // pid -> { app, cuadros: [ms...], ultimo: t }
    this.frente = null;
    this.cols = null;
    this.error = '';
    this.vivo = false;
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
    st.cuadros.push(ms);
    if (st.cuadros.length > 1000) st.cuadros.splice(0, st.cuadros.length - 1000);
    st.ultimo = Date.now();
  }

  // FPS del proceso indicado: cuadros dentro del ultimo segundo de tiempo de juego
  fpsDe(pid, ahora = Date.now()) {
    const st = this.porPid.get(pid);
    if (!st || ahora - st.ultimo > 1500) return null;
    const app = st.app.toLowerCase();
    if (this.modo === 'lista') { if (!this.solo.has(app)) return null; }
    else if (this.excluidos.has(app)) return null;
    if (this.modo === 'pantalla' && pid === this.frente && !this.frenteCompleta) return null;
    let suma = 0, n = 0;
    for (let i = st.cuadros.length - 1; i >= 0 && suma < 1000; i--) { suma += st.cuadros[i]; n++; }
    return n >= 2 && suma > 0 ? (n * 1000) / suma : null;
  }

  async leer() {
    if (!this.vivo) throw new Error(this.error || 'PresentMon no esta corriendo');
    const ahora = Date.now();
    for (const [pid, st] of this.porPid) if (ahora - st.ultimo > 10000) this.porPid.delete(pid);
    const fps = this.frente ? this.fpsDe(this.frente, ahora) : null;
    const st = this.frente && this.porPid.get(this.frente);
    return { fps, fpsApp: fps != null && st ? st.app : null };
  }

  cerrar() {
    for (const p of [this.pm, this.ps]) if (p && p.exitCode === null) { try { p.kill(); } catch (_) {} }
    this.vivo = false;
  }
}

module.exports = { FpsPresentMon, buscarPresentMon, EXCLUIDOS };
