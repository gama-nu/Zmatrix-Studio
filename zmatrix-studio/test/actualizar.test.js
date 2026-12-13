'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { crearActualizador } = require('../src/actualizar');
const { motorDir } = require('../src/rutas');
const path = require('path');

function falso() {
  const u = new EventEmitter();
  u.instalado = null;
  u.checkForUpdates = async () => { u.emit('checking-for-update'); if (u.hay) { u.emit('update-available', { version: '9.9.9' }); u.emit('download-progress', { percent: 50.4 }); u.emit('update-downloaded', { version: '9.9.9' }); } else u.emit('update-not-available', {}); };
  u.quitAndInstall = (silencioso, abrir) => { u.instalado = { silencioso, abrir }; };
  return u;
}
const app = (empaquetada = true) => ({ getVersion: () => '0.10.5', isPackaged: empaquetada });

test('en la copia de desarrollo no busca actualizaciones', async () => {
  const a = crearActualizador({ app: app(false) });
  assert.equal(a.estado().fase, 'desarrollo');
  assert.equal((await a.buscar(true)).fase, 'desarrollo');
});

test('sin version nueva queda al dia y no instala', async () => {
  const u = falso();
  const a = crearActualizador({ app: app(), updater: u });
  assert.equal((await a.buscar(true)).fase, 'al-dia');
  assert.equal(u.autoInstallOnAppQuit, false);
  assert.equal(await a.instalar(), false);
});

test('descarga sola, avisa y al instalar cierra Zmatrix primero', async () => {
  const u = falso(); u.hay = true;
  const fases = [];
  let cerrado = false;
  const a = crearActualizador({ app: app(), updater: u, alCambiar: (e) => fases.push(e.fase), antesDeInstalar: async () => { cerrado = true; } });
  const e = await a.buscar(false);
  assert.equal(e.fase, 'lista');
  assert.equal(e.version, '9.9.9');
  assert.ok(fases.includes('descargando'));
  assert.equal(await a.instalar(), true);
  assert.equal(cerrado, true);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(u.instalado, { silencioso: true, abrir: true });
});

test('un error (sin internet) no borra una actualizacion ya descargada', async () => {
  const u = falso(); u.hay = true;
  const a = crearActualizador({ app: app(), updater: u });
  await a.buscar();
  u.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED\nmas'));
  assert.equal(a.estado().fase, 'lista');
  const u2 = falso();
  const b = crearActualizador({ app: app(), updater: u2 });
  await b.buscar();
  u2.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED\nmas'));
  assert.equal(b.estado().fase, 'error');
  assert.equal(b.estado().error, 'net::ERR_INTERNET_DISCONNECTED');
});

test('el motor se carga de la carpeta del repo en desarrollo y de resources instalado', () => {
  assert.equal(motorDir({ isPackaged: false }), path.resolve(__dirname, '..', '..', 'zmatrix-engine'));
  const antes = process.resourcesPath;
  process.resourcesPath = path.join('C:', 'Zmatrix', 'resources');
  try { assert.equal(motorDir({ isPackaged: true }), path.join(process.resourcesPath, 'zmatrix-engine')); } finally { process.resourcesPath = antes; }
});

test('con las automaticas apagadas no busca solo, pero el boton si', async () => {
  const u = falso(); u.hay = true;
  let auto = false;
  const a = crearActualizador({ app: app(), updater: u, automaticas: () => auto });
  assert.equal((await a.buscar(false)).fase, 'inactivo');
  assert.equal(a.estado().automaticas, false);
  assert.equal((await a.buscar(true)).fase, 'lista');
});
