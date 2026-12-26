'use strict';
/*
 * Permiso del firewall de Windows para las pantallas web. La regla deja entrar solo a este programa, solo por su
 * puerto, solo desde la red local y solo en redes que Windows tiene como privadas. Se crea al encender la web y se
 * quita al apagarla (y al desinstalar, ver build/instalador.nsh).
 */
const { execFile } = require('child_process');
const NOMBRE = 'Zmatrix Studio (pantallas web)';

const correr = (exe, args) => new Promise((ok) => execFile(exe, args, { windowsHide: true, timeout: 15000 }, (err, sal) => ok({ bien: !err, texto: String(sal || '') })));

async function cerrar() {
  if (process.platform !== 'win32') return;
  await correr('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', 'name=' + NOMBRE]);
}
async function abrir(puerto) {
  if (process.platform !== 'win32') return true;
  await cerrar();
  const r = await correr('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', 'name=' + NOMBRE, 'dir=in', 'action=allow', 'protocol=TCP',
    'localport=' + puerto, 'program=' + process.execPath, 'remoteip=localsubnet', 'profile=private,domain']);
  return r.bien;
}
// true si Windows tiene alguna red conectada como publica (ahi la regla no vale)
async function redPublica() {
  if (process.platform !== 'win32') return false;
  const r = await correr('powershell.exe', ['-NoProfile', '-Command', "(Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -ne 'Disconnected' }).NetworkCategory -join ','"]);
  return /Public/i.test(r.texto);
}

module.exports = { abrir, cerrar, redPublica, NOMBRE };
