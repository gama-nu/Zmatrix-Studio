'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const datos = require('../src/datos');

function armar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'zmdatos-'));
  const appDir = path.join(raiz, 'app');
  const appDisenos = path.join(appDir, 'disenos');
  const datosDir = path.join(raiz, 'appdata');
  fs.mkdirSync(path.join(appDisenos, 'papelera'), { recursive: true });
  fs.mkdirSync(path.join(appDir, 'media'), { recursive: true });
  for (const n of ['reloj', 'panel']) fs.writeFileSync(path.join(appDisenos, n + '.json'), JSON.stringify({ n }));
  fs.writeFileSync(path.join(appDisenos, '.galeria.json'), JSON.stringify({ version: 1, grupos: [], sueltos: ['panel', 'reloj'] }));
  fs.writeFileSync(path.join(appDisenos, 'activo.txt'), 'panel');
  fs.writeFileSync(path.join(appDisenos, 'papelera', 'viejo.json'), '{}');
  fs.writeFileSync(path.join(appDir, 'media', 'fondo.mp4'), 'video');
  return { raiz, appDir, appDisenos, datosDir };
}

test('primera vez en la app instalada: copia los predeterminados y la galeria, no los medios', () => {
  const c = armar();
  const r = datos.preparar({ ...c });
  assert.strictEqual(r.primeraVez, true);
  assert.deepStrictEqual(r.copiados.sort(), ['panel', 'reloj']);
  const d = path.join(c.datosDir, 'disenos');
  assert.ok(fs.existsSync(path.join(d, 'reloj.json')));
  assert.ok(fs.existsSync(path.join(d, '.galeria.json')));
  assert.ok(!fs.existsSync(path.join(d, 'activo.txt')));
  assert.ok(!fs.existsSync(path.join(c.datosDir, 'media')));
});

test('primera vez en la copia de desarrollo: se lleva tambien activo, papelera y media', () => {
  const c = armar();
  const r = datos.preparar({ ...c, traerTodo: true });
  assert.strictEqual(r.medios, 1);
  assert.strictEqual(fs.readFileSync(path.join(c.datosDir, 'disenos', 'activo.txt'), 'utf8'), 'panel');
  assert.ok(fs.existsSync(path.join(c.datosDir, 'disenos', 'papelera', 'viejo.json')));
  assert.ok(fs.existsSync(path.join(c.datosDir, 'media', 'fondo.mp4')));
});

test('una actualizacion solo trae los disenos nuevos; no pisa cambios ni revive los borrados', () => {
  const c = armar();
  datos.preparar({ ...c });
  const d = path.join(c.datosDir, 'disenos');
  fs.writeFileSync(path.join(d, 'panel.json'), '{"mio":true}'); // el usuario lo edito
  fs.unlinkSync(path.join(d, 'reloj.json'));                    // y borro este
  fs.writeFileSync(path.join(c.appDisenos, 'nuevo.json'), '{}'); // la version nueva trae otro
  fs.writeFileSync(path.join(c.appDisenos, '.galeria.json'), '{}');
  const r = datos.preparar({ ...c, traerTodo: true });
  assert.strictEqual(r.primeraVez, false);
  assert.deepStrictEqual(r.copiados, ['nuevo']);
  assert.strictEqual(fs.readFileSync(path.join(d, 'panel.json'), 'utf8'), '{"mio":true}');
  assert.ok(!fs.existsSync(path.join(d, 'reloj.json')));
  assert.notStrictEqual(fs.readFileSync(path.join(d, '.galeria.json'), 'utf8'), '{}');
  assert.ok(!fs.existsSync(path.join(c.datosDir, 'media')), 'los medios solo se traen la primera vez');
});

test('un diseno del usuario con el nombre de un predeterminado nuevo no se pisa', () => {
  const c = armar();
  datos.preparar({ ...c });
  const d = path.join(c.datosDir, 'disenos');
  fs.writeFileSync(path.join(d, 'nuevo.json'), '{"mio":true}');
  fs.writeFileSync(path.join(c.appDisenos, 'nuevo.json'), '{}');
  datos.preparar({ ...c });
  assert.strictEqual(fs.readFileSync(path.join(d, 'nuevo.json'), 'utf8'), '{"mio":true}');
});

test('rutas de medios: primero los datos del usuario, luego la app; relativa solo dentro de ellas', () => {
  const c = armar();
  const bases = [c.datosDir, c.appDir];
  assert.strictEqual(datos.resolver('media/fondo.mp4', bases), path.join(c.appDir, 'media', 'fondo.mp4'));
  fs.mkdirSync(path.join(c.datosDir, 'media'), { recursive: true });
  fs.writeFileSync(path.join(c.datosDir, 'media', 'fondo.mp4'), 'mio');
  assert.strictEqual(datos.resolver('media/fondo.mp4', bases), path.join(c.datosDir, 'media', 'fondo.mp4'));
  assert.strictEqual(datos.resolver('media/no.mp4', bases), path.join(c.appDir, 'media', 'no.mp4'));
  assert.strictEqual(datos.relativa(path.join(c.datosDir, 'media', 'x.png'), bases), 'media/x.png');
  assert.strictEqual(datos.relativa(path.join(c.appDir, 'media', 'y.png'), bases), 'media/y.png');
  const fuera = path.join(c.raiz, 'otro', 'z.png');
  assert.strictEqual(datos.relativa(fuera, bases), fuera);
});
