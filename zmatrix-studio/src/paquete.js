'use strict';
/*
 * Disenos compartibles: un solo archivo .zmatrix (JSON) con el diseno y sus imagenes/videos dentro.
 *   { formato: 'zmatrix-diseno', version: 1, nombre, diseno, medios: { m1: { nombre, datos(base64) } } }
 * En el diseno, cada ruta a un medio se cambia por "zmatrix-medio:m1". Al importar, los medios se
 * guardan en la carpeta de datos (%APPDATA%\zmatrix-studio\medios\importados) y las rutas se ajustan.
 * Las fuentes no viajan (las de Windows no se pueden redistribuir; las incluidas ya estan en la app).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_BYTES = 300 * 1024 * 1024;
const PREFIJO = 'zmatrix-medio:';

// Lugares de un diseno donde hay rutas a archivos
function rutasDe(d) {
  const out = [];
  if (d.fondo && d.fondo.ruta && d.fondo.tipo !== 'color') out.push([d.fondo, 'ruta']);
  for (const e of d.elementos || []) {
    if (e.tipo === 'imagen' && e.ruta) out.push([e, 'ruta']);
    if (e.tipo === 'forma' && e.imagen) out.push([e, 'imagen']);
    if (e.tipo === 'forma' && e.video) out.push([e, 'video']);
  }
  return out;
}

function exportar(diseno, nombre, baseDir, destino) {
  const d = JSON.parse(JSON.stringify(diseno));
  delete d.sensores; // el mapeo de sensores es de cada PC
  const medios = {};
  const porRuta = new Map();
  let total = 0, faltan = [];
  for (const [obj, k] of rutasDe(d)) {
    // baseDir: una carpeta o varias (datos del usuario primero, luego la app)
    const bases = [].concat(baseDir);
    const abs = path.isAbsolute(obj[k]) ? obj[k] : (bases.map((b) => path.join(b, obj[k])).find((p) => fs.existsSync(p)) || path.join(bases[0], obj[k]));
    if (!fs.existsSync(abs)) { faltan.push(obj[k]); continue; }
    let clave = porRuta.get(abs);
    if (!clave) {
      const datos = fs.readFileSync(abs);
      total += datos.length;
      if (total > MAX_BYTES) throw new Error('El diseño pesa más de 300 MB con sus medios; usa un video más corto');
      clave = 'm' + (porRuta.size + 1);
      porRuta.set(abs, clave);
      medios[clave] = { nombre: path.basename(abs), datos: datos.toString('base64') };
    }
    obj[k] = PREFIJO + clave;
  }
  const paquete = { formato: 'zmatrix-diseno', version: 1, nombre, creado: new Date().toISOString(), diseno: d, medios };
  fs.writeFileSync(destino, JSON.stringify(paquete));
  return { medios: Object.keys(medios).length, bytes: fs.statSync(destino).size, faltan };
}

const nombreSeguro = (n) => String(n || 'medio').replace(/[^\w.\- ]+/g, '_').slice(-80) || 'medio';

function importar(origen, baseDir) {
  const j = JSON.parse(fs.readFileSync(origen, 'utf8'));
  // tambien acepta un diseno suelto (.json de la carpeta disenos)
  const esPaquete = j && j.formato === 'zmatrix-diseno';
  const diseno = esPaquete ? j.diseno : j;
  if (!diseno || !Array.isArray(diseno.elementos) || !diseno.fondo) throw new Error('El archivo no es un diseño de Zmatrix');
  const dir = path.join(baseDir, 'medios', 'importados');
  const rutaFinal = {};
  if (esPaquete) {
    fs.mkdirSync(dir, { recursive: true });
    for (const [clave, m] of Object.entries(j.medios || {})) {
      const datos = Buffer.from(m.datos || '', 'base64');
      const huella = crypto.createHash('sha1').update(datos).digest('hex').slice(0, 8);
      const base = nombreSeguro(m.nombre);
      const ext = path.extname(base), raiz = path.basename(base, ext);
      // mismo archivo ya importado antes: se reusa; si no, nombre con huella para no pisar otro
      const nombre = raiz + '-' + huella + ext;
      const abs = path.join(dir, nombre);
      if (!fs.existsSync(abs)) fs.writeFileSync(abs, datos);
      rutaFinal[clave] = ['medios', 'importados', nombre].join('/');
    }
  }
  for (const [obj, k] of rutasDe(diseno)) {
    if (String(obj[k]).startsWith(PREFIJO)) obj[k] = rutaFinal[obj[k].slice(PREFIJO.length)] || '';
  }
  const nombre = (esPaquete && j.nombre) || path.basename(origen).replace(/\.(zmatrix|json)$/i, '');
  return { diseno, nombre };
}

module.exports = { exportar, importar, rutasDe };
