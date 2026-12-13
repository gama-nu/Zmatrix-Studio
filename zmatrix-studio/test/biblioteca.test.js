'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { alaBiblioteca, migrarDiseno } = require('../src/biblioteca');

function carpetas() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-bib-'));
  const datosDir = path.join(raiz, 'datos'), appDir = path.join(raiz, 'app'), afuera = path.join(raiz, 'Descargas');
  for (const d of [datosDir, path.join(appDir, 'media'), afuera]) fs.mkdirSync(d, { recursive: true });
  return { raiz, datosDir, appDir, afuera, bases: [datosDir, appDir] };
}

test('un medio elegido de afuera se copia a la biblioteca y el diseño guarda la copia relativa', () => {
  const c = carpetas();
  try {
    const orig = path.join(c.afuera, 'Mi vídeo (1).mp4');
    fs.writeFileSync(orig, 'contenido del video');
    const rel = alaBiblioteca(orig, c);
    assert.match(rel, /^media\/Mi video _1_-[0-9a-f]{8}\.mp4$/);
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, rel), 'utf8'), 'contenido del video');
    // el mismo archivo otra vez: se reusa la copia
    assert.strictEqual(alaBiblioteca(orig, c), rel);
    // otro archivo con el mismo nombre: no pisa al primero
    const otro = path.join(c.afuera, 'otra', 'Mi vídeo (1).mp4');
    fs.mkdirSync(path.dirname(otro));
    fs.writeFileSync(otro, 'otro video distinto');
    const rel2 = alaBiblioteca(otro, c);
    assert.notStrictEqual(rel2, rel);
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, rel), 'utf8'), 'contenido del video');
    // borrar el original no rompe nada: la copia sigue ahi
    fs.rmSync(orig);
    assert.ok(fs.existsSync(path.join(c.datosDir, rel)));
    assert.ok(!fs.readdirSync(path.join(c.datosDir, 'media')).some((f) => f.endsWith('.copiando')), 'no quedan copias a medias');
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('lo que ya está en los datos o en la app no se copia: se guarda relativo', () => {
  const c = carpetas();
  try {
    const muestra = path.join(c.appDir, 'media', 'demo.mp4');
    fs.writeFileSync(muestra, 'x');
    assert.strictEqual(alaBiblioteca(muestra, c), 'media/demo.mp4');
    const importado = path.join(c.datosDir, 'medios', 'importados', 'a.png');
    fs.mkdirSync(path.dirname(importado), { recursive: true });
    fs.writeFileSync(importado, 'y');
    assert.strictEqual(alaBiblioteca(importado, c), 'medios/importados/a.png');
    assert.ok(!fs.existsSync(path.join(c.datosDir, 'media')), 'no hizo copias');
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('diseño viejo con rutas externas: copia lo que existe, cambia las rutas y deja anotado lo que falta', () => {
  const c = carpetas();
  try {
    const video = path.join(c.afuera, 'fondo.mp4');
    const img = path.join(c.afuera, 'logo.png');
    fs.writeFileSync(video, 'v');
    fs.writeFileSync(img, 'i');
    fs.writeFileSync(path.join(c.appDir, 'media', 'muestra.png'), 'm');
    const borrado = path.join(c.afuera, 'ya-no-esta.gif');
    const d = { fondo: { tipo: 'video', ruta: video }, elementos: [
      { tipo: 'imagen', ruta: img },
      { tipo: 'imagen', ruta: 'media/muestra.png' },
      { tipo: 'forma', video: borrado },
      { tipo: 'forma', imagen: img },
      { tipo: 'texto', texto: 'hola' }] };
    const r = migrarDiseno(d, c);
    assert.strictEqual(r.cambiado, true);
    assert.match(d.fondo.ruta, /^media\/fondo-[0-9a-f]{8}\.mp4$/);
    assert.match(d.elementos[0].ruta, /^media\/logo-[0-9a-f]{8}\.png$/);
    assert.strictEqual(d.elementos[3].imagen, d.elementos[0].ruta, 'el mismo archivo usado dos veces es una sola copia');
    assert.strictEqual(d.elementos[1].ruta, 'media/muestra.png', 'las rutas relativas que existen no se tocan');
    assert.strictEqual(d.elementos[2].video, borrado, 'lo que falta se queda igual (el motor lo muestra en negro)');
    assert.deepStrictEqual(r.faltan, [borrado]);
    assert.ok(fs.existsSync(path.join(c.datosDir, d.fondo.ruta)));
    // segunda vez: ya no hay nada que cambiar
    const r2 = migrarDiseno(d, c);
    assert.strictEqual(r2.cambiado, false);
    assert.deepStrictEqual(r2.faltan, [borrado]);
    // fondo de color o sin ruta: nada
    assert.strictEqual(migrarDiseno({ fondo: { tipo: 'color', color: '#000' }, elementos: [] }, c).cambiado, false);
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});
