'use strict';
/*
 * Lista de programas abiertos para elegir excepciones o juegos (como la lista de procesos de Cheat Engine).
 * - Windows: PowerShell Get-Process (los que tienen ventana) con su titulo y ruta del .exe.
 * - Otros sistemas (pruebas): ps.
 * Se junta con lo que PresentMon ve dibujando ahora (fpsProcesos del motor), aunque no tenga ventana.
 */
const { execFile } = require('child_process');

const PS = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ' +
  'ForEach-Object { "$($_.Id)`t$($_.ProcessName)`t$($_.Path)`t$($_.MainWindowTitle)" }';

const exeDe = (nombre, ruta) => {
  const base = String(ruta || '').split(/[\\/]/).pop() || String(nombre || '');
  return (/\.exe$/i.test(base) ? base : base + '.exe').toLowerCase();
};

// Texto de PowerShell (pid \t nombre \t ruta \t titulo) -> [{ pid, exe, ruta, titulo }]
function leerSalidaPS(txt) {
  return String(txt || '').split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c.length >= 2 && parseInt(c[0], 10) > 0)
    .map(([pid, nombre, ruta, ...t]) => ({ pid: parseInt(pid, 10), exe: exeDe(nombre, ruta), ruta: ruta || '', titulo: t.join('\t').trim() }));
}

// ps -eo pid=,comm= -> [{ pid, exe }]
function leerSalidaPs(txt) {
  return String(txt || '').split('\n').map((l) => l.trim().match(/^(\d+)\s+(.+)$/)).filter(Boolean)
    .map((m) => ({ pid: parseInt(m[1], 10), exe: exeDe(m[2].trim(), ''), ruta: '', titulo: '' }));
}

/*
 * Junta por nombre de .exe: un renglon por programa, con su titulo de ventana mas util y,
 * si PresentMon lo ve dibujando, sus FPS. Primero los que dibujan en 3D, luego por nombre.
 */
function juntar(conVentana, dibujando = []) {
  const por = new Map();
  for (const p of conVentana) {
    const r = por.get(p.exe) || { exe: p.exe, ruta: '', titulo: '', pids: [], fps: 0, frente: false };
    r.pids.push(p.pid);
    if (!r.ruta && p.ruta) r.ruta = p.ruta;
    if (p.titulo && p.titulo.length > r.titulo.length) r.titulo = p.titulo;
    por.set(p.exe, r);
  }
  for (const d of dibujando || []) {
    const exe = exeDe(d.app, '');
    const r = por.get(exe) || { exe, ruta: '', titulo: '', pids: [], fps: 0, frente: false };
    if (!r.pids.includes(d.pid)) r.pids.push(d.pid);
    r.fps = Math.max(r.fps, Math.round(d.fps || 0));
    r.frente = r.frente || !!d.frente;
    por.set(exe, r);
  }
  return [...por.values()].sort((a, b) => (b.fps > 0) - (a.fps > 0) || a.exe.localeCompare(b.exe));
}

function ejecutar(cmd, args) {
  return new Promise((ok) => execFile(cmd, args, { windowsHide: true, timeout: 10000, maxBuffer: 8 * 1024 * 1024 }, (err, so) => ok(err && !so ? '' : String(so || ''))));
}

async function listar(esWindows) {
  if (esWindows) return leerSalidaPS(await ejecutar('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS]));
  return leerSalidaPs(await ejecutar('ps', ['-eo', 'pid=,comm=']));
}

module.exports = { listar, juntar, leerSalidaPS, leerSalidaPs, exeDe };
