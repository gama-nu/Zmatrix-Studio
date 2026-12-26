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

/* =====================================================================================================
 * Biblioteca de medios (pestaña «Medios»): un indice de lo que hay en media\ y medios\importados\.
 *
 *   media\.biblioteca.json   { version, medios: [entrada], pendientes: [rutas que no se pudieron borrar] }
 *   entrada = { id, nombre, tipo: 'video'|'gif'|'imagen', archivo, original, convertido, huella, tramo, ajuste,
 *               duracion, creado, actualizado }
 *     archivo:    lo que usan los disenos ('media/x-1a2b3c4d.mkv'). Un video convertido ya es 480x480 y solo el tramo.
 *     original:   el archivo de origen guardado para volver a editar ('media/originales/x-<huella>.mp4') o null.
 *     convertido: false = el archivo ES el original completo (lo que habia antes de la biblioteca): se puede
 *                 «Convertir» despues.
 * Un medio se usa en varios disenos sin duplicarse: todos guardan la misma ruta. Convertir o editar crea un
 * archivo nuevo, cambia la ruta en todos los disenos (tambien en la papelera) y borra el viejo. Si Windows no
 * deja borrar un archivo (el LCD lo esta reproduciendo) queda en «pendientes» y se reintenta despues.
 * Nada de esto toca cache\ salvo limpiarCache(), que solo borra .mkv propios (alli tambien guarda Electron
 * su cache del navegador: Cache_Data, etc.; esa nunca se toca).
 * ===================================================================================================== */
const INDICE = '.biblioteca.json';
const ORIGINALES = 'originales';
const CARPETAS_MEDIOS = [CARPETA, 'medios/importados'];
const EXT = { imagen: ['.png', '.jpg', '.jpeg', '.webp', '.bmp'], video: ['.mp4', '.mkv', '.webm', '.mov', '.avi', '.m4v', '.wmv'], gif: ['.gif'] };

function tipoDe(nombre) {
  const e = path.extname(String(nombre)).toLowerCase();
  for (const [t, l] of Object.entries(EXT)) if (l.includes(e)) return t;
  return null;
}
const rutaIndice = (datosDir) => path.join(datosDir, CARPETA, INDICE);
const aAbs = (datosDir, rel) => path.join(datosDir, ...String(rel).split('/'));
const aRel = (datosDir, abs) => path.relative(datosDir, abs).split(path.sep).join('/');
const nuevoId = () => crypto.randomBytes(4).toString('hex');

function leerIndice(datosDir) {
  try {
    const j = JSON.parse(fs.readFileSync(rutaIndice(datosDir), 'utf8'));
    return { version: 1, medios: Array.isArray(j.medios) ? j.medios : [], pendientes: Array.isArray(j.pendientes) ? j.pendientes : [] };
  } catch (_) { return { version: 1, medios: [], pendientes: [] }; }
}
function guardarIndice(datosDir, ind) {
  const p = rutaIndice(datosDir);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p + '.tmp', JSON.stringify(ind, null, 2));
  fs.renameSync(p + '.tmp', p);
}

// Solo se borra lo que esta dentro de las carpetas de medios de los datos (nunca la app ni archivos de afuera)
function esBorrable(datosDir, rel) {
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel) || rel.includes('..')) return false;
  return CARPETAS_MEDIOS.some((c) => rel.startsWith(c + '/'));
}
function borrar(datosDir, rel, ind) {
  if (!esBorrable(datosDir, rel)) return false;
  const abs = aAbs(datosDir, rel);
  try { if (fs.existsSync(abs)) fs.unlinkSync(abs); return true; } catch (_) {
    if (!ind.pendientes.includes(rel)) ind.pendientes.push(rel); // en uso: se reintenta despues
    return false;
  }
}

/*
 * Pone el indice al dia: reintenta los borrados pendientes, agrega como «original completo» todo archivo de
 * media\ o medios\importados\ que aun no este (asi entra lo que ya tenias) y quita lo que ya no existe.
 */
function sincronizar(datosDir) {
  const ind = leerIndice(datosDir);
  const antes = JSON.stringify(ind);
  ind.pendientes = ind.pendientes.filter((rel) => {
    const abs = aAbs(datosDir, rel);
    if (ind.medios.some((m) => m.archivo === rel || m.original === rel)) return false; // se volvio a usar
    try { if (fs.existsSync(abs)) fs.unlinkSync(abs); return false; } catch (_) { return true; }
  });
  ind.medios = ind.medios.filter((m) => fs.existsSync(aAbs(datosDir, m.archivo)));
  for (const m of ind.medios) if (m.original && !fs.existsSync(aAbs(datosDir, m.original))) m.original = null;
  const conocidos = new Set(ind.medios.flatMap((m) => [m.archivo, m.original]).filter(Boolean)); // un original guardado no es otro medio
  for (const carpeta of CARPETAS_MEDIOS) {
    const dir = aAbs(datosDir, carpeta);
    let lista = [];
    try { lista = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of lista) {
      if (!e.isFile() || e.name.startsWith('.') || /\.(copiando|tmp)$|\.tmp\.mkv$/i.test(e.name)) continue;
      const tipo = tipoDe(e.name);
      const rel = carpeta + '/' + e.name;
      if (!tipo || conocidos.has(rel) || ind.pendientes.includes(rel)) continue;
      const st = fs.statSync(path.join(dir, e.name));
      ind.medios.push({ id: nuevoId(), nombre: path.basename(e.name, path.extname(e.name)).replace(/-[0-9a-f]{8}$/, ''), tipo, archivo: rel, original: null,
        convertido: false, tramo: null, ajuste: null, creado: new Date(st.mtimeMs).toISOString() });
      conocidos.add(rel);
    }
  }
  if (JSON.stringify(ind) !== antes) guardarIndice(datosDir, ind);
  return ind;
}

// Disenos (y papelera) que usan cada ruta: Map ruta -> [{ nombre, papelera }]
function leerDisenos(disenosDir) {
  const out = [];
  // disenos/equipos/<id>: versiones de un diseno para un dispositivo (dispositivos.js)
  let equipos = [];
  try { equipos = fs.readdirSync(path.join(disenosDir, 'equipos')).flatMap((d) => ['', 'vertical', 'horizontal'].map((o) => [path.join(disenosDir, 'equipos', d, o), false])); } catch (_) {}
  for (const [dir, papelera] of [[disenosDir, false], ...equipos, [path.join(disenosDir, 'papelera'), true]]) {
    let lista = [];
    try { lista = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('.')); } catch (_) { continue; }
    for (const f of lista) {
      const archivo = path.join(dir, f);
      try { out.push({ nombre: f.slice(0, -5), papelera, archivo, diseno: JSON.parse(fs.readFileSync(archivo, 'utf8').replace(/^\uFEFF/, '')) }); } catch (_) {}
    }
  }
  return out;
}
function normalizar(datosDir, r) {
  if (typeof r !== 'string' || !r) return null;
  if (path.isAbsolute(r)) { const rel = dentroDe(path.resolve(r), [datosDir]); return rel || r; }
  return r.split('\\').join('/');
}
function usos(datosDir, disenosDir) {
  const mapa = new Map();
  for (const d of leerDisenos(disenosDir)) {
    for (const [obj, k] of rutasDe(d.diseno)) {
      const r = normalizar(datosDir, obj[k]);
      if (!r) continue;
      if (!mapa.has(r)) mapa.set(r, []);
      if (!mapa.get(r).some((u) => u.nombre === d.nombre && u.papelera === d.papelera)) mapa.get(r).push({ nombre: d.nombre, papelera: d.papelera });
    }
  }
  return mapa;
}

const tamano = (abs) => { try { return fs.statSync(abs).size; } catch (_) { return 0; } };

// Lista para la pestaña Medios: cada entrada con pesos y en que disenos se usa.
// appDir (zmatrix-engine): sus medios de muestra (los que usan los disenos predeterminados) se muestran
// tambien, de solo lectura (app: true): no estan en el indice y no se pueden borrar ni convertir alli.
function listar(datosDir, disenosDir, { appDir = null } = {}) {
  const ind = sincronizar(datosDir);
  const u = usos(datosDir, disenosDir);
  const medios = ind.medios.map((m) => {
    const bytes = tamano(aAbs(datosDir, m.archivo));
    const bytesOriginal = m.original ? tamano(aAbs(datosDir, m.original)) : 0;
    return { ...m, bytes, bytesOriginal, usos: u.get(m.archivo) || [] };
  });
  if (appDir) {
    const ya = new Set(ind.medios.flatMap((m) => [m.archivo, m.original]).filter(Boolean));
    let lista = [];
    try { lista = fs.readdirSync(path.join(appDir, CARPETA), { withFileTypes: true }); } catch (_) {}
    for (const e of lista) {
      const rel = CARPETA + '/' + e.name;
      const tipo = e.isFile() && !e.name.startsWith('.') ? tipoDe(e.name) : null;
      // en los datos manda la copia del usuario (misma ruta); lo que ningun diseno usa no se muestra
      if (!tipo || ya.has(rel) || fs.existsSync(aAbs(datosDir, rel)) || !u.has(rel)) continue;
      medios.push({ id: 'app:' + e.name, app: true, nombre: path.basename(e.name, path.extname(e.name)).replace(/-(480-)?[0-9a-f]{8}$/, ''), tipo,
        archivo: rel, original: null, convertido: /\.mkv$/i.test(e.name), bytes: tamano(path.join(appDir, CARPETA, e.name)), bytesOriginal: 0, usos: u.get(rel) });
    }
  }
  return { medios, pendientes: ind.pendientes.length };
}

/*
 * Cambia una ruta por otra en todos los disenos guardados (y en la papelera). quitarTramo: el fondo que usaba la
 * ruta vieja pierde su inicio/fin (el medio nuevo ya viene recortado). Devuelve los nombres cambiados.
 */
function reemplazarEnDisenos(datosDir, disenosDir, de, a, { quitarTramo = false } = {}) {
  const cambiados = [];
  for (const d of leerDisenos(disenosDir)) {
    let cambio = false;
    for (const [obj, k] of rutasDe(d.diseno)) {
      if (normalizar(datosDir, obj[k]) !== de) continue;
      obj[k] = a;
      if (quitarTramo && obj === d.diseno.fondo) { delete obj.inicio; delete obj.fin; }
      if (obj === d.diseno.fondo && obj.tipo === 'gif' && !/\.gif$/i.test(a)) obj.tipo = 'video';
      cambio = true;
    }
    if (cambio) {
      fs.writeFileSync(d.archivo, JSON.stringify(d.diseno, null, 2) + '\n');
      cambiados.push(d.papelera ? d.nombre + ' (papelera)' : d.nombre);
    }
  }
  return cambiados;
}

function slug(nombre) {
  return nombreSeguro(nombre).replace(/\.[^.]*$/, '').slice(0, 50).trim() || 'medio';
}

/*
 * Importa o vuelve a convertir un medio.
 *   opc: { origen (absoluta), nombre, tramo: {inicio, fin}|null, ajuste, conservar, id (editar uno existente) }
 *   convertir(origenAbs, destinoAbs, { tramo, ajuste }, alProgreso) -> { promesa, cancelar }  (ffmpeg, lo da la app)
 * Imagenes: se copian tal cual (no se convierten). Videos y GIF: se convierten a 480x480 con el tramo y el
 * ajuste; con «conservar» el origen se guarda en media\originales para volver a editar.
 * Devuelve { promesa -> { entrada, reusado, cambiados, reemplazo: {de, a}|null }, cancelar }.
 */
function importar(datosDir, disenosDir, opc, convertir, alProgreso = () => {}) {
  let tarea = null, cancelado = false;
  const promesa = (async () => {
    const origen = path.resolve(opc.origen);
    if (!fs.existsSync(origen)) throw new Error('No encuentro el archivo: ' + origen);
    const tipo = tipoDe(origen);
    if (!tipo) throw new Error('Ese tipo de archivo no se puede usar');
    let ind = sincronizar(datosDir);
    const previa = opc.id ? ind.medios.find((m) => m.id === opc.id) : null;
    if (opc.id && !previa) throw new Error('Ese medio ya no está en la biblioteca');
    const nombre = String(opc.nombre || (previa && previa.nombre) || path.basename(origen, path.extname(origen))).trim().slice(0, 80) || 'medio';
    const ahora = new Date().toISOString();

    if (tipo === 'imagen') {
      const rel = alaBiblioteca(origen, { datosDir });
      ind = sincronizar(datosDir);
      let e = ind.medios.find((m) => m.archivo === rel);
      if (!e) { e = { id: nuevoId(), tipo, archivo: rel, original: null, convertido: false, creado: ahora }; ind.medios.push(e); }
      e.nombre = nombre;
      guardarIndice(datosDir, ind);
      return { entrada: e, reusado: false, cambiados: [], reemplazo: null };
    }

    const tramo = opc.tramo && (Number(opc.tramo.inicio) > 0 || Number(opc.tramo.fin) > 0)
      ? { inicio: Math.max(0, Number(opc.tramo.inicio) || 0), fin: Number(opc.tramo.fin) > 0 ? Number(opc.tramo.fin) : null } : null;
    const ajuste = ['cover', 'contain', 'estirar'].includes(opc.ajuste) ? opc.ajuste : 'cover';
    const h = huella(origen);
    const igual = (m) => m.convertido && m.huella === h && JSON.stringify(m.tramo || null) === JSON.stringify(tramo) && (m.ajuste || 'cover') === ajuste;
    // el mismo video con el mismo tramo y encuadre ya esta convertido: se reusa (no se duplica)
    if (!previa) {
      const ya = ind.medios.find((m) => igual(m) && fs.existsSync(aAbs(datosDir, m.archivo)));
      if (ya) return { entrada: ya, reusado: true, cambiados: [], reemplazo: null };
    }
    const relOrigen = dentroDe(origen, [datosDir]);
    const destinoRel = CARPETA + '/' + slug(nombre) + '-' + nuevoId() + '.mkv';
    fs.mkdirSync(aAbs(datosDir, CARPETA), { recursive: true });
    tarea = convertir(origen, aAbs(datosDir, destinoRel), { tramo, ajuste }, alProgreso);
    if (cancelado) tarea.cancelar();
    await tarea.promesa;

    // el original: se queda donde ya estaba (dentro de los datos) o se copia a media\originales
    let original = null;
    if (opc.conservar) {
      if (relOrigen && CARPETAS_MEDIOS.some((c) => relOrigen.startsWith(c + '/'))) original = relOrigen;
      else {
        const ext = path.extname(origen).toLowerCase();
        original = CARPETA + '/' + ORIGINALES + '/' + slug(path.basename(origen)) + '-' + h + ext;
        const abs = aAbs(datosDir, original);
        if (!fs.existsSync(abs)) {
          fs.mkdirSync(path.dirname(abs), { recursive: true });
          fs.copyFileSync(origen, abs + '.copiando');
          fs.renameSync(abs + '.copiando', abs);
        }
      }
    }
    ind = leerIndice(datosDir);
    let e = previa ? ind.medios.find((m) => m.id === previa.id) : null;
    // «Convertir» un original completo que ya estaba en la biblioteca: esa entrada pasa a ser la convertida
    if (!e && relOrigen) e = ind.medios.find((m) => m.archivo === relOrigen && !m.convertido) || null;
    const viejo = e ? { archivo: e.archivo, original: e.original } : null;
    if (!e) { e = { id: nuevoId(), creado: ahora }; ind.medios.push(e); }
    Object.assign(e, { nombre, tipo: 'video', archivo: destinoRel, original, convertido: true, huella: h, tramo, ajuste, actualizado: ahora });
    delete e.duracion;
    let cambiados = [], reemplazo = null;
    if (viejo && viejo.archivo !== destinoRel) {
      cambiados = reemplazarEnDisenos(datosDir, disenosDir, viejo.archivo, destinoRel, { quitarTramo: true });
      reemplazo = { de: viejo.archivo, a: destinoRel };
      // el archivo viejo sobra, salvo que sea el original que se conserva o lo use otro medio
      const sigue = (rel) => rel === original || ind.medios.some((m) => m !== e && (m.archivo === rel || m.original === rel));
      if (!sigue(viejo.archivo)) borrar(datosDir, viejo.archivo, ind);
      if (viejo.original && viejo.original !== original && !sigue(viejo.original)) borrar(datosDir, viejo.original, ind);
    }
    guardarIndice(datosDir, ind);
    return { entrada: e, reusado: false, cambiados, reemplazo };
  })();
  return { promesa, cancelar() { cancelado = true; if (tarea) tarea.cancelar(); } };
}

/*
 * Elimina un medio (soloOriginal: borra solo el original guardado y deja el convertido).
 * Los disenos que lo usaban se quedan con la ruta: el motor lo dibuja en negro y la app avisa.
 * Devuelve { borrados: [rutas], pendientes: [rutas en uso que se borraran despues], bytes }.
 */
function eliminar(datosDir, id, { soloOriginal = false } = {}) {
  const ind = sincronizar(datosDir);
  const e = ind.medios.find((m) => m.id === id);
  if (!e) throw new Error('Ese medio ya no está en la biblioteca');
  const rutas = soloOriginal ? [e.original].filter(Boolean) : [e.archivo, e.original].filter(Boolean);
  if (soloOriginal) e.original = null; else ind.medios = ind.medios.filter((m) => m !== e);
  const res = { borrados: [], pendientes: [], bytes: 0 };
  for (const rel of rutas) {
    if (ind.medios.some((m) => m.archivo === rel || m.original === rel)) continue; // otro medio lo comparte
    const b = tamano(aAbs(datosDir, rel));
    if (borrar(datosDir, rel, ind)) { res.borrados.push(rel); res.bytes += b; } else if (ind.pendientes.includes(rel)) { res.pendientes.push(rel); res.bytes += b; }
  }
  if (!soloOriginal) res.cache = limpiarCacheDe(datosDir, e.archivo);
  guardarIndice(datosDir, ind);
  return res;
}

// Copias de cache\ hechas a partir de un archivo (mismo prefijo que usa optimizar.js del motor)
function prefijoCache(rel) {
  return path.basename(rel, path.extname(rel)).replace(/[^\w.-]+/g, '_').slice(0, 40) + '-';
}
function mkvDeCache(datosDir) {
  const dir = path.join(datosDir, 'cache');
  try { return fs.readdirSync(dir).filter((f) => /^.+-[0-9a-f]{10}\.mkv$/.test(f)).map((f) => path.join(dir, f)); } catch (_) { return []; }
}
function limpiarCacheDe(datosDir, rel) {
  const pre = prefijoCache(rel);
  let n = 0;
  for (const abs of mkvDeCache(datosDir)) {
    const f = path.basename(abs);
    if (f.startsWith(pre) && /^[0-9a-f]{10}\.mkv$/.test(f.slice(pre.length))) { try { fs.unlinkSync(abs); n++; } catch (_) {} }
  }
  return n;
}
/*
 * Borra de cache\ las copias .mkv que ya no necesita ningun diseno guardado. necesarias: Set de rutas absolutas
 * (la app las calcula con rutaOptimizada del motor). Solo toca *.mkv con la forma de nombre de optimizar.js.
 */
function limpiarCache(datosDir, necesarias) {
  const res = { borrados: 0, bytes: 0 };
  const nec = new Set([...necesarias].map((p) => path.resolve(p).toLowerCase()));
  for (const abs of mkvDeCache(datosDir)) {
    if (nec.has(path.resolve(abs).toLowerCase())) continue;
    const b = tamano(abs);
    try { fs.unlinkSync(abs); res.borrados++; res.bytes += b; } catch (_) {}
  }
  return res;
}
const pesoCache = (datosDir) => mkvDeCache(datosDir).reduce((s, a) => s + tamano(a), 0);

module.exports = {
  alaBiblioteca, migrarDiseno, huella, CARPETA,
  tipoDe, leerIndice, guardarIndice, sincronizar, usos, listar, importar, eliminar, reemplazarEnDisenos, limpiarCache, pesoCache, leerDisenos, aAbs,
};
