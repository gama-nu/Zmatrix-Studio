'use strict';
/*
 * Datos del usuario fuera de la carpeta de la app, para que instalar una version nueva no borre nada.
 *
 *   %APPDATA%\zmatrix-studio\
 *     config.json, registro\, miniaturas\   (ya estaban aqui)
 *     disenos\        los disenos del usuario, .galeria.json (orden de Inicio), activo.txt, papelera\
 *     media\          videos e imagenes que el usuario agrego a la carpeta media
 *     medios\importados\   medios que llegan dentro de un .zmatrix
 *     cache\          copias optimizadas de los videos (se pueden borrar: se vuelven a crear)
 *
 * Los disenos predeterminados viven en la app (zmatrix-engine/disenos). La primera vez se copian todos;
 * despues, solo los que una actualizacion trae nuevos. La lista de los ya copiados esta en
 * disenos/.predeterminados.json, asi un predeterminado que el usuario borro no vuelve a aparecer.
 *
 * Una ruta relativa de un diseno (media/fondo.mp4) se busca primero en los datos y luego en la app:
 * los medios de muestra se quedan en la app y los del usuario en sus datos.
 */
const fs = require('fs');
const path = require('path');

const LISTA = '.predeterminados.json';
const esDiseno = (f) => f.endsWith('.json') && !f.startsWith('.');

function leerLista(dir) {
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, LISTA), 'utf8')); return Array.isArray(j.copiados) ? j.copiados : []; } catch (_) { return []; }
}

function copiarCarpeta(origen, destino, { pisar = false } = {}) {
  let n = 0;
  if (!fs.existsSync(origen)) return n;
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
    const a = path.join(origen, e.name), b = path.join(destino, e.name);
    if (e.isDirectory()) n += copiarCarpeta(a, b, { pisar });
    else if (e.isFile() && (pisar || !fs.existsSync(b))) { fs.copyFileSync(a, b); n++; }
  }
  return n;
}

/*
 * Deja lista la carpeta de datos. Devuelve { primeraVez, copiados: [...], medios }.
 *   appDisenos: zmatrix-engine/disenos (predeterminados)
 *   appDir:     zmatrix-engine (de ahi sale media/ cuando hay que traer los medios viejos)
 *   datosDir:   %APPDATA%\zmatrix-studio
 *   traerTodo:  true en la copia de desarrollo (F:\zmatriz_studio): la primera vez se lleva tambien
 *               la galeria, el diseno activo, la papelera y la carpeta media, porque ahi estaban los
 *               datos del usuario antes de este cambio. En la app instalada solo se copian los disenos.
 */
function preparar({ appDisenos, appDir, datosDir, traerTodo = false, conGaleria = true }) {
  const dir = path.join(datosDir, 'disenos');
  const teniaDisenos = fs.existsSync(dir) && fs.readdirSync(dir).some(esDiseno);
  fs.mkdirSync(dir, { recursive: true });
  const primeraVez = !teniaDisenos && !fs.existsSync(path.join(dir, LISTA));
  const ya = new Set(leerLista(dir));
  const copiados = [];
  let medios = 0;
  const deApp = fs.existsSync(appDisenos) ? fs.readdirSync(appDisenos).filter(esDiseno) : [];
  for (const f of deApp) {
    const n = f.slice(0, -5);
    if (ya.has(n)) continue;
    ya.add(n);
    const destino = path.join(dir, f);
    if (fs.existsSync(destino)) continue; // el usuario ya tiene uno con ese nombre: no se pisa
    fs.copyFileSync(path.join(appDisenos, f), destino);
    copiados.push(n);
  }
  if (primeraVez) {
    // el orden de Inicio que trae la app (o el que el usuario ya tenia, en la copia de desarrollo)
    for (const f of [...(conGaleria ? ['.galeria.json'] : []), ...(traerTodo ? ['activo.txt'] : [])]) {
      const a = path.join(appDisenos, f);
      if (fs.existsSync(a) && !fs.existsSync(path.join(dir, f))) fs.copyFileSync(a, path.join(dir, f));
    }
    if (traerTodo) {
      copiarCarpeta(path.join(appDisenos, 'papelera'), path.join(dir, 'papelera'));
      medios += copiarCarpeta(path.join(appDir, 'media'), path.join(datosDir, 'media'));
      medios += copiarCarpeta(path.join(appDir, 'medios'), path.join(datosDir, 'medios'));
    }
  }
  if (primeraVez || copiados.length) {
    fs.writeFileSync(path.join(dir, LISTA), JSON.stringify({ copiados: [...ya].sort() }, null, 2) + '\n');
  }
  return { primeraVez, copiados, medios };
}

/* Ruta absoluta de un medio: primero en los datos del usuario, luego en la app */
function resolver(ruta, bases) {
  if (typeof ruta !== 'string' || !ruta) return null;
  if (path.isAbsolute(ruta)) return ruta;
  for (const b of bases) { const p = path.join(b, ruta); if (fs.existsSync(p)) return p; }
  return path.join(bases[bases.length - 1], ruta);
}

/* Ruta para guardar en el diseno: relativa si el archivo esta dentro de una de las bases */
function relativa(abs, bases) {
  for (const b of bases) {
    const rel = path.relative(b, abs);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  }
  return abs;
}

module.exports = { preparar, resolver, relativa, LISTA };
