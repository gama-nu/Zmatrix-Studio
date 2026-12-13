'use strict';
/*
 * Biblioteca de medios de Zmatrix: todo video, imagen o GIF que se usa en un diseno vive en una carpeta
 * propia (%APPDATA%\zmatrix-studio\media) y el diseno guarda solo la ruta relativa ("media/x-1a2b3c4d.mp4").
 * Asi un diseno no se rompe si el usuario borra o mueve el archivo original (Descargas, Escritorio...)
 * ni al formatear y restaurar la carpeta de datos.
 *
 *   alaBiblioteca(abs, { datosDir, bases })  copia el archivo (si hace falta) y devuelve la ruta relativa
 *   migrarDiseno(diseno, { datosDir, bases }) disenos viejos con rutas externas: copia lo que existe y
 *                                            cambia las rutas; devuelve { cambiado, copiados, faltan }
 *
 * Un archivo que ya esta dentro de los datos o de la app (bases) no se copia: se guarda relativo.
 * El nombre de la copia lleva una huella del contenido: el mismo archivo agregado dos veces se reusa
 * y dos archivos distintos con el mismo nombre no se pisan.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { rutasDe } = require('./paquete');

const CARPETA = 'media';

function huella(abs) {
  const h = crypto.createHash('sha1');
  const fd = fs.openSync(abs, 'r');
  try {
    const buf = Buffer.allocUnsafe(1 << 20);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return h.digest('hex').slice(0, 8);
}

const nombreSeguro = (n) => String(n || 'medio').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\- ]+/g, '_').trim().slice(-80) || 'medio';

// Ruta relativa (con /) si abs esta dentro de una de las bases; si no, null
function dentroDe(abs, bases) {
  for (const b of bases) {
    const rel = path.relative(b, abs);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  }
  return null;
}

function alaBiblioteca(abs, { datosDir, bases = [datosDir] }) {
  abs = path.resolve(abs);
  const ya = dentroDe(abs, bases);
  if (ya) return ya;
  if (!fs.statSync(abs).isFile()) throw new Error('No es un archivo: ' + abs);
  const base = nombreSeguro(path.basename(abs));
  const ext = path.extname(base), raiz = path.basename(base, ext).slice(0, 60);
  const nombre = raiz + '-' + huella(abs) + ext.toLowerCase();
  const dir = path.join(datosDir, CARPETA);
  fs.mkdirSync(dir, { recursive: true });
  const destino = path.join(dir, nombre);
  if (!fs.existsSync(destino)) {
    // copia a un temporal y luego renombra: un corte a medias no deja un archivo roto con el nombre bueno
    const tmp = destino + '.copiando';
    fs.copyFileSync(abs, tmp);
    fs.renameSync(tmp, destino);
  }
  return CARPETA + '/' + nombre;
}

// Ruta del diseno -> absoluta (relativas: primero en los datos, luego en la app)
function resolver(r, bases) {
  if (path.isAbsolute(r)) return r;
  for (const b of bases) { const p = path.join(b, r); if (fs.existsSync(p)) return p; }
  return null;
}

/*
 * Cambia en el diseno (en el mismo objeto) las rutas externas por copias en la biblioteca.
 * faltan: rutas que no existen ni afuera ni en la biblioteca (el motor las muestra en negro y la app avisa).
 */
function migrarDiseno(diseno, { datosDir, bases = [datosDir] }) {
  const res = { cambiado: false, copiados: [], faltan: [] };
  if (!diseno || typeof diseno !== 'object') return res;
  for (const [obj, k] of rutasDe(diseno)) {
    const r = obj[k];
    if (typeof r !== 'string' || !r || r.startsWith('zmatrix-medio:')) continue;
    const abs = resolver(r, bases);
    if (!abs || !fs.existsSync(abs)) { if (!res.faltan.includes(r)) res.faltan.push(r); continue; }
    if (!path.isAbsolute(r)) continue; // relativa y existe: ya esta en la biblioteca o en la app
    try {
      const nueva = alaBiblioteca(abs, { datosDir, bases });
      if (nueva !== r) { obj[k] = nueva; res.cambiado = true; res.copiados.push({ de: r, a: nueva }); }
    } catch (e) {
      if (!res.faltan.includes(r)) res.faltan.push(r);
    }
  }
  return res;
}

module.exports = { alaBiblioteca, migrarDiseno, huella, CARPETA };
