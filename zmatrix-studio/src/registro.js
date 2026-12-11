'use strict';
/**
 * Registro de Zmatrix: todo lo que la app y el motor escriben en consola (avisos y errores sobre todo)
 * queda tambien en %APPDATA%\zmatrix-studio\registro\zmatrix.log, con fecha y origen.
 * Al pasar de 2 MB se guarda como zmatrix.1.log y empieza otro (nunca crece sin limite).
 * El boton "Crear diagnostico" de Ajustes junta esto con informacion del equipo en un solo .txt.
 */
const fs = require('fs');
const path = require('path');
const util = require('util');

const MAX = 2 * 1024 * 1024;
let ruta = null;
let original = null;

const fecha = () => {
  const d = new Date();
  const p = (n, k = 2) => String(n).padStart(k, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

function rotar() {
  try {
    if (fs.statSync(ruta).size > MAX) fs.renameSync(ruta, ruta.replace(/\.log$/, '.1.log'));
  } catch (_) {}
}

let escritas = 0;
function registrar(nivel, origen, ...args) {
  if (!ruta) return;
  const texto = args.map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.stack || a.message : util.inspect(a, { depth: 3, breakLength: 160 }))).join(' ');
  try {
    if (++escritas % 200 === 0) rotar();
    fs.appendFileSync(ruta, `${fecha()} ${nivel.padEnd(5)} [${origen}] ${texto.replace(/\r?\n/g, '\n    ')}\n`);
  } catch (_) {}
}

// Copia en el archivo todo lo que pase por console.* del proceso principal
function iniciarRegistro(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  ruta = path.join(dir, 'zmatrix.log');
  rotar();
  if (!original) {
    original = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    for (const [k, nivel] of [['log', 'INFO'], ['info', 'INFO'], ['warn', 'AVISO'], ['error', 'ERROR']]) {
      console[k] = (...a) => { try { original[k](...a); } catch (_) {} registrar(nivel, 'app', ...a); };
    }
  }
  process.on('uncaughtException', (e) => registrar('ERROR', 'app', 'Excepcion no atrapada:', e));
  process.on('unhandledRejection', (e) => registrar('ERROR', 'app', 'Promesa rechazada:', e));
  return ruta;
}

// Ultimos "bytes" del registro (incluye el archivo anterior si el actual es corto)
function colaRegistro(bytes = 300 * 1024) {
  if (!ruta) return '';
  const leer = (p, n) => {
    try {
      const st = fs.statSync(p);
      const fd = fs.openSync(p, 'r');
      const len = Math.min(n, st.size);
      const b = Buffer.alloc(len);
      fs.readSync(fd, b, 0, len, st.size - len);
      fs.closeSync(fd);
      return b.toString('utf8');
    } catch (_) { return ''; }
  };
  let txt = leer(ruta, bytes);
  if (txt.length < bytes / 2) txt = leer(ruta.replace(/\.log$/, '.1.log'), bytes - txt.length) + txt;
  return txt;
}

module.exports = { iniciarRegistro, registrar, colaRegistro, rutaRegistro: () => ruta };
