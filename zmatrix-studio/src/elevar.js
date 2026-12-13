'use strict';
/*
 * Zmatrix necesita correr como administrador (sensores, FPS de juegos, icono USB).
 * En la version instalada el .exe arranca sin permisos (asi el acceso directo no pide permiso cada vez) y aqui:
 *  1. Si ya es administrador, sigue.
 *  2. Si existe la tarea "Zmatrix" (Iniciar con Windows, con privilegios altos guardados), la usa: Windows no pregunta.
 *  3. Si no, se vuelve a abrir pidiendo permiso de administrador (una ventana de Windows).
 * Si el usuario dice que no, sigue sin permisos (los sensores y los FPS se ven limitados, Ajustes lo avisa).
 * Es lo mismo que hacian Zmatrix.vbs y Zmatrix Studio.vbs en la copia de desarrollo.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const correr = (exe, args) => new Promise((ok) => execFile(exe, args, { windowsHide: true }, (err, so, se) => ok({ err, salida: String(so || '') + String(se || '') })));

const esAdmin = async () => !(await correr('net', ['session'])).err;

// Marca que pide abrir el editor a la copia que arranca la tarea (la tarea siempre arranca en la bandeja)
const MARCA_EDITOR = () => path.join(os.tmpdir(), 'zmatrix-abrir-editor.txt');

// Argumento de PowerShell entre comillas simples
const ps = (t) => "'" + String(t).replace(/'/g, "''") + "'";

/**
 * Devuelve true si esta copia debe seguir; false si ya se abrio otra con permisos (esta debe salir).
 * opc.tarea: nombre de la tarea programada. opc.args: argumentos para la copia nueva.
 */
async function asegurarAdmin({ tarea = 'Zmatrix', args = [], registrar = () => {} } = {}) {
  if (process.platform !== 'win32') return true;
  if (await esAdmin()) return true;
  const conEditor = !args.includes('--bandeja');
  if (!(await correr('schtasks.exe', ['/Query', '/TN', tarea])).err) {
    if (conEditor) { try { fs.writeFileSync(MARCA_EDITOR(), 'editor'); } catch (_) {} }
    const r = await correr('schtasks.exe', ['/Run', '/TN', tarea]);
    if (!r.err) { registrar('INFO', 'app', 'sin permisos de administrador: arranco con la tarea ' + tarea); return false; }
  }
  const lista = args.concat('--elevado').map(ps).join(',');
  const r = await correr('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command',
    `Start-Process -FilePath ${ps(process.execPath)} -ArgumentList ${lista} -Verb RunAs`]);
  if (!r.err) { registrar('INFO', 'app', 'sin permisos de administrador: me abro de nuevo como administrador'); return false; }
  registrar('AVISO', 'app', 'sigo sin permisos de administrador (no se acepto el permiso): ' + r.salida.trim().split('\n')[0]);
  return true;
}

module.exports = { asegurarAdmin, esAdmin, MARCA_EDITOR };
