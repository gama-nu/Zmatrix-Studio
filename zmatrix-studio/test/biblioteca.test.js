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

/* ---------------- biblioteca de medios (pestaña Medios) ---------------- */
const { sincronizar, listar, importar, eliminar, limpiarCache, leerIndice } = require('../src/biblioteca');

// convertir falso: escribe "convertido:<origen>|<tramo>|<ajuste>" en el destino (sin ffmpeg)
const convertirFalso = (de, a, { tramo, ajuste }, prog) => {
  let cancelado = false;
  const promesa = new Promise((ok, mal) => setImmediate(() => {
    if (cancelado) return mal(new Error('cancelado'));
    prog(0.5);
    fs.writeFileSync(a, 'convertido:' + fs.readFileSync(de, 'utf8') + '|' + JSON.stringify(tramo) + '|' + ajuste);
    prog(1); ok(a);
  }));
  return { promesa, cancelar() { cancelado = true; } };
};
function conDisenos(c) {
  const disenosDir = path.join(c.datosDir, 'disenos');
  fs.mkdirSync(path.join(disenosDir, 'papelera'), { recursive: true });
  const guardar = (n, d, pap = false) => fs.writeFileSync(path.join(disenosDir, pap ? 'papelera' : '', n + '.json'), JSON.stringify(d));
  const leer = (n, pap = false) => JSON.parse(fs.readFileSync(path.join(disenosDir, pap ? 'papelera' : '', n + '.json'), 'utf8'));
  return { disenosDir, guardar, leer };
}

test('lo que ya estaba en media\\ entra a la biblioteca como original completo, con sus usos', () => {
  const c = carpetas();
  try {
    const { disenosDir, guardar } = conDisenos(c);
    fs.mkdirSync(path.join(c.datosDir, 'media'), { recursive: true });
    fs.writeFileSync(path.join(c.datosDir, 'media', 'fondo.mp4'), 'v');
    fs.writeFileSync(path.join(c.datosDir, 'media', 'logo.png'), 'i');
    fs.writeFileSync(path.join(c.datosDir, 'media', 'medio.mp4.copiando'), 'a medias');
    guardar('A', { fondo: { tipo: 'video', ruta: 'media/fondo.mp4' }, elementos: [{ tipo: 'imagen', ruta: 'media/logo.png' }] });
    guardar('B', { fondo: { tipo: 'video', ruta: 'media/fondo.mp4' }, elementos: [] });
    guardar('C viejo', { fondo: { tipo: 'imagen', ruta: 'media/logo.png' }, elementos: [] }, true);
    const r = listar(c.datosDir, disenosDir);
    assert.strictEqual(r.medios.length, 2, 'los .copiando no cuentan');
    const v = r.medios.find((m) => m.archivo === 'media/fondo.mp4');
    assert.strictEqual(v.tipo, 'video');
    assert.strictEqual(v.convertido, false);
    assert.deepStrictEqual(v.usos.map((u) => u.nombre).sort(), ['A', 'B']);
    const i = r.medios.find((m) => m.archivo === 'media/logo.png');
    assert.deepStrictEqual(i.usos, [{ nombre: 'A', papelera: false }, { nombre: 'C viejo', papelera: true }]);
    // otra vez: mismos ids (no se duplican)
    const ids = r.medios.map((m) => m.id).sort();
    assert.deepStrictEqual(listar(c.datosDir, disenosDir).medios.map((m) => m.id).sort(), ids);
    // un archivo borrado a mano sale del indice
    fs.rmSync(path.join(c.datosDir, 'media', 'logo.png'));
    assert.strictEqual(sincronizar(c.datosDir).medios.length, 1);
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('importar un video: se convierte, conserva el original si se pide y el mismo tramo no se duplica', async () => {
  const c = carpetas();
  try {
    const { disenosDir } = conDisenos(c);
    const orig = path.join(c.afuera, 'Paisaje 4K.mp4');
    fs.writeFileSync(orig, 'PAISAJE');
    const progreso = [];
    const r = await importar(c.datosDir, disenosDir, { origen: orig, tramo: { inicio: 2, fin: 8 }, ajuste: 'contain', conservar: true }, convertirFalso, (p) => progreso.push(p)).promesa;
    const e = r.entrada;
    assert.match(e.archivo, /^media\/Paisaje 4K-[0-9a-f]{8}\.mkv$/);
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, e.archivo), 'utf8'), 'convertido:PAISAJE|{"inicio":2,"fin":8}|contain');
    assert.match(e.original, /^media\/originales\/Paisaje 4K-[0-9a-f]{8}\.mp4$/);
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, e.original), 'utf8'), 'PAISAJE');
    assert.ok(e.convertido && progreso.includes(1));
    // el original de afuera se puede borrar: la biblioteca tiene su copia
    fs.rmSync(orig);
    assert.strictEqual(listar(c.datosDir, disenosDir).medios.length, 1, 'el original guardado no aparece como otro medio');
    // importar otra vez lo mismo (mismo tramo y encuadre): se reusa
    fs.writeFileSync(orig, 'PAISAJE');
    const r2 = await importar(c.datosDir, disenosDir, { origen: orig, tramo: { inicio: 2, fin: 8 }, ajuste: 'contain', conservar: true }, convertirFalso).promesa;
    assert.strictEqual(r2.reusado, true);
    assert.strictEqual(r2.entrada.id, e.id);
    // sin conservar: solo queda el convertido
    const otro = path.join(c.afuera, 'corto.mov');
    fs.writeFileSync(otro, 'CORTO');
    const r3 = await importar(c.datosDir, disenosDir, { origen: otro, nombre: 'Mi corto', conservar: false }, convertirFalso).promesa;
    assert.strictEqual(r3.entrada.original, null);
    assert.strictEqual(r3.entrada.nombre, 'Mi corto');
    assert.match(r3.entrada.archivo, /^media\/Mi corto-[0-9a-f]{8}\.mkv$/);
    assert.strictEqual(fs.readdirSync(path.join(c.datosDir, 'media', 'originales')).length, 1);
    // una imagen se guarda tal cual
    const img = path.join(c.afuera, 'logo.png');
    fs.writeFileSync(img, 'PNG');
    const r4 = await importar(c.datosDir, disenosDir, { origen: img }, convertirFalso).promesa;
    assert.match(r4.entrada.archivo, /^media\/logo-[0-9a-f]{8}\.png$/);
    assert.strictEqual(r4.entrada.tipo, 'imagen');
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, r4.entrada.archivo), 'utf8'), 'PNG');
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('editar un medio desde su original: archivo nuevo, todos los disenos cambian solos y el viejo se borra', async () => {
  const c = carpetas();
  try {
    const { disenosDir, guardar, leer } = conDisenos(c);
    const orig = path.join(c.afuera, 'video.mp4');
    fs.writeFileSync(orig, 'ORIG');
    const { entrada: e } = await importar(c.datosDir, disenosDir, { origen: orig, tramo: { inicio: 1, fin: 5 }, conservar: true }, convertirFalso).promesa;
    fs.rmSync(orig); // ya no hace falta el de afuera
    guardar('Uno', { fondo: { tipo: 'video', ruta: e.archivo, inicio: 0.5, fin: 2 }, elementos: [] });
    guardar('Dos', { fondo: { tipo: 'color' }, elementos: [{ tipo: 'forma', video: e.archivo }] });
    guardar('Tres', { fondo: { tipo: 'video', ruta: e.archivo }, elementos: [] }, true);
    guardar('Otro', { fondo: { tipo: 'video', ruta: 'media/otro.mp4' }, elementos: [] });
    // cambiar el tramo: se convierte de nuevo desde el original guardado
    const r = await importar(c.datosDir, disenosDir, { origen: path.join(c.datosDir, e.original), id: e.id, tramo: { inicio: 10, fin: 20 }, ajuste: 'estirar', conservar: true }, convertirFalso).promesa;
    assert.strictEqual(r.entrada.id, e.id);
    assert.notStrictEqual(r.entrada.archivo, e.archivo);
    assert.strictEqual(r.entrada.original, e.original, 'el original sigue siendo el mismo');
    assert.strictEqual(fs.readFileSync(path.join(c.datosDir, r.entrada.archivo), 'utf8'), 'convertido:ORIG|{"inicio":10,"fin":20}|estirar');
    assert.ok(!fs.existsSync(path.join(c.datosDir, e.archivo)), 'el convertido viejo se borra');
    assert.deepStrictEqual(r.cambiados.sort(), ['Dos', 'Tres (papelera)', 'Uno']);
    assert.deepStrictEqual(r.reemplazo, { de: e.archivo, a: r.entrada.archivo });
    const uno = leer('Uno');
    assert.strictEqual(uno.fondo.ruta, r.entrada.archivo);
    assert.strictEqual(uno.fondo.inicio, undefined, 'el tramo del diseno ya no aplica');
    assert.strictEqual(leer('Dos').elementos[0].video, r.entrada.archivo);
    assert.strictEqual(leer('Tres', true).fondo.ruta, r.entrada.archivo);
    assert.strictEqual(leer('Otro').fondo.ruta, 'media/otro.mp4');
    assert.strictEqual(leerIndice(c.datosDir).medios.length, 1);
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('convertir un original completo que ya estaba: con o sin conservarlo', async () => {
  const c = carpetas();
  try {
    const { disenosDir, guardar, leer } = conDisenos(c);
    fs.mkdirSync(path.join(c.datosDir, 'media'), { recursive: true });
    fs.writeFileSync(path.join(c.datosDir, 'media', 'grande.mp4'), 'GRANDE');
    fs.writeFileSync(path.join(c.datosDir, 'media', 'otro.gif'), 'GIF');
    guardar('D', { fondo: { tipo: 'gif', ruta: 'media/otro.gif' }, elementos: [{ tipo: 'forma', video: 'media/grande.mp4' }] });
    const ind = sincronizar(c.datosDir);
    const grande = ind.medios.find((m) => m.archivo === 'media/grande.mp4');
    const gif = ind.medios.find((m) => m.archivo === 'media/otro.gif');
    // conservar: el original se queda donde estaba
    const r = await importar(c.datosDir, disenosDir, { origen: path.join(c.datosDir, 'media', 'grande.mp4'), id: grande.id, conservar: true }, convertirFalso).promesa;
    assert.strictEqual(r.entrada.original, 'media/grande.mp4');
    assert.ok(fs.existsSync(path.join(c.datosDir, 'media', 'grande.mp4')));
    assert.strictEqual(leer('D').elementos[0].video, r.entrada.archivo);
    // sin conservar: el GIF original se borra y el fondo pasa a video
    const r2 = await importar(c.datosDir, disenosDir, { origen: path.join(c.datosDir, 'media', 'otro.gif'), id: gif.id, conservar: false }, convertirFalso).promesa;
    assert.strictEqual(r2.entrada.original, null);
    assert.ok(!fs.existsSync(path.join(c.datosDir, 'media', 'otro.gif')));
    assert.deepStrictEqual(leer('D').fondo, { tipo: 'video', ruta: r2.entrada.archivo });
    assert.strictEqual(sincronizar(c.datosDir).medios.length, 2, 'el original conservado no es otro medio');
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('eliminar: un medio entero o solo su original; nunca archivos de afuera ni la cache de Electron', async () => {
  const c = carpetas();
  try {
    const { disenosDir } = conDisenos(c);
    const orig = path.join(c.afuera, 'clip.mp4');
    fs.writeFileSync(orig, 'CLIP');
    const { entrada: e } = await importar(c.datosDir, disenosDir, { origen: orig, conservar: true }, convertirFalso).promesa;
    // copias de cache\ de este medio y la cache del navegador de Electron (misma carpeta en Windows)
    const cache = path.join(c.datosDir, 'cache');
    fs.mkdirSync(path.join(cache, 'Cache_Data'), { recursive: true });
    fs.writeFileSync(path.join(cache, 'Cache_Data', 'data_0'), 'electron');
    const pre = path.basename(e.archivo, '.mkv').replace(/[^\w.-]+/g, '_').slice(0, 40);
    fs.writeFileSync(path.join(cache, pre + '-0123456789.mkv'), 'copia');
    const r1 = eliminar(c.datosDir, e.id, { soloOriginal: true });
    assert.deepStrictEqual(r1.borrados, [e.original]);
    assert.ok(fs.existsSync(path.join(c.datosDir, e.archivo)));
    assert.strictEqual(leerIndice(c.datosDir).medios[0].original, null);
    const r2 = eliminar(c.datosDir, e.id);
    assert.deepStrictEqual(r2.borrados, [e.archivo]);
    assert.strictEqual(r2.cache, 1);
    assert.strictEqual(leerIndice(c.datosDir).medios.length, 0);
    assert.ok(fs.existsSync(orig), 'el archivo de afuera no se toca');
    assert.ok(fs.existsSync(path.join(cache, 'Cache_Data', 'data_0')), 'la cache de Electron no se toca');
    assert.throws(() => eliminar(c.datosDir, e.id), /ya no está/);
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('limpiar cache: borra solo las copias .mkv que ningun diseno necesita', () => {
  const c = carpetas();
  try {
    const cache = path.join(c.datosDir, 'cache');
    fs.mkdirSync(path.join(cache, 'Cache_Data'), { recursive: true });
    fs.writeFileSync(path.join(cache, 'Cache_Data', 'index'), 'electron');
    fs.writeFileSync(path.join(cache, 'No_Vary_Search'), 'electron');
    const usada = path.join(cache, 'fondo-aaaaaaaaaa.mkv');
    const vieja = path.join(cache, 'fondo-bbbbbbbbbb.mkv');
    const enCurso = path.join(cache, 'fondo-cccccccccc.mkv.tmp.mkv');
    for (const f of [usada, vieja, enCurso]) fs.writeFileSync(f, '12345');
    const r = limpiarCache(c.datosDir, new Set([usada]));
    assert.deepStrictEqual(r, { borrados: 1, bytes: 5 });
    assert.ok(fs.existsSync(usada) && !fs.existsSync(vieja) && fs.existsSync(enCurso));
    assert.ok(fs.existsSync(path.join(cache, 'Cache_Data', 'index')) && fs.existsSync(path.join(cache, 'No_Vary_Search')));
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});

test('los medios de muestra de la app que usan los disenos se ven en Medios (solo lectura)', () => {
  const c = carpetas();
  try {
    const { disenosDir, guardar } = conDisenos(c);
    fs.writeFileSync(path.join(c.appDir, 'media', 'fondo-480-1a2b3c4d.mkv'), 'mkv');
    fs.writeFileSync(path.join(c.appDir, 'media', 'sin-uso.mp4'), 'x');
    fs.writeFileSync(path.join(c.appDir, 'media', 'mio.mp4'), 'app');
    fs.mkdirSync(path.join(c.datosDir, 'media'), { recursive: true });
    fs.writeFileSync(path.join(c.datosDir, 'media', 'mio.mp4'), 'copia del usuario');
    guardar('A', { fondo: { tipo: 'video', ruta: 'media/fondo-480-1a2b3c4d.mkv' }, elementos: [] });
    guardar('B', { fondo: { tipo: 'video', ruta: 'media/mio.mp4' }, elementos: [] });
    const r = listar(c.datosDir, disenosDir, { appDir: c.appDir });
    const app = r.medios.filter((m) => m.app);
    assert.deepStrictEqual(app.map((m) => [m.archivo, m.nombre, m.convertido]), [['media/fondo-480-1a2b3c4d.mkv', 'fondo', true]]);
    assert.deepStrictEqual(app[0].usos, [{ nombre: 'A', papelera: false }]);
    assert.strictEqual(r.medios.filter((m) => m.archivo === 'media/mio.mp4').length, 1, 'la copia del usuario manda');
    assert.ok(!leerIndice(c.datosDir).medios.some((m) => m.app), 'no entran al indice');
  } finally { fs.rmSync(c.raiz, { recursive: true, force: true }); }
});
