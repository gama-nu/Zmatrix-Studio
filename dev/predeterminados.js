'use strict';
/*
 * Pasa los disenos de Zmatrix (%APPDATA%\zmatrix-studio\disenos) a los predeterminados de la app
 * (zmatrix-engine/disenos), que son los que vera quien instale Zmatrix. Tambien copia el orden de Inicio
 * (.galeria.json) y los medios de media/ que usen esos disenos y que la app aun no tenga.
 *
 *   node dev/predeterminados.js                 muestra que copiaria (no cambia nada)
 *   node dev/predeterminados.js --copiar        copia
 *
 * Medios y biblioteca: un medio ya convertido (480x480, .mkv) se publica tal cual. Un video de fondo grande
 * sin convertir (p. ej. un original 4K) NO se publica: se crea su version 480x480 con el tramo y el ajuste del
 * diseno (zmatrix-engine/media/<nombre>-480-<huella>.mkv) y el diseno publicado apunta a ella. Los originales
 * guardados de la biblioteca (media/originales) nunca se publican.
 *
 * Los disenos personales los deja fuera el .gitignore: aunque se copien, git no los publica.
 * Nunca borra nada del repositorio.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const RAIZ = path.resolve(__dirname, '..');
const APP = path.join(RAIZ, 'zmatrix-engine');
const DATOS = process.env.ZM_DATOS || path.join(process.env.APPDATA || '', 'zmatrix-studio');
const copiar = process.argv.includes('--copiar');
const origen = path.join(DATOS, 'disenos');
if (!fs.existsSync(origen)) { console.error('No encuentro ' + origen); process.exit(1); }

const GRANDE = 15 * 1024 * 1024; // un video de fondo mas pesado que esto, o de mas de 480 px, se convierte
let indice = [];
try { indice = JSON.parse(fs.readFileSync(path.join(DATOS, 'media', '.biblioteca.json'), 'utf8')).medios || []; } catch (_) {}

// Los que solo son de un telefono o tablet (config.soloDe) no se publican
let solos = {};
try { solos = JSON.parse(fs.readFileSync(path.join(DATOS, 'config.json'), 'utf8')).soloDe || {}; } catch (_) {}
const publico = (n) => !Object.prototype.hasOwnProperty.call(solos, n);

const cambios = [];
const iguales = (a, b) => fs.existsSync(b) && Buffer.compare(fs.readFileSync(a), fs.readFileSync(b)) === 0;
const anotar = (de, a) => {
  if (iguales(de, a)) return;
  cambios.push(path.relative(RAIZ, a) + (fs.existsSync(a) ? '  (cambia)' : '  (nuevo)'));
  if (copiar) { fs.mkdirSync(path.dirname(a), { recursive: true }); fs.copyFileSync(de, a); }
};
const escribir = (texto, a) => {
  if (fs.existsSync(a) && fs.readFileSync(a, 'utf8') === texto) return;
  cambios.push(path.relative(RAIZ, a) + (fs.existsSync(a) ? '  (cambia)' : '  (nuevo)'));
  if (copiar) { fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, texto); }
};

// ¿hay que convertir este fondo antes de publicarlo?
function hayQueConvertir(rel, abs) {
  if (!/\.(mp4|mov|webm|avi|m4v|wmv|mkv|gif)$/i.test(rel)) return false;
  const e = indice.find((m) => m.archivo === rel);
  if (e && e.convertido) return false;
  if (e && (e.ancho > 480 || e.alto > 480)) return true;
  return fs.statSync(abs).size > GRANDE;
}

async function main() {
  const conversiones = [];
  for (const f of fs.readdirSync(origen)) {
    if (!f.endsWith('.json') || (f.startsWith('.') && f !== '.galeria.json')) continue;
    const de = path.join(origen, f), a = path.join(APP, 'disenos', f);
    if (!publico(f.slice(0, -5))) continue;
    if (f.startsWith('.')) {
      const o = JSON.parse(fs.readFileSync(de, 'utf8').replace(/^\uFEFF/, ''));
      if (![...o.sueltos, ...o.grupos.flatMap((g) => g.disenos)].every(publico)) escribir(JSON.stringify({ ...o, grupos: o.grupos.map((g) => ({ ...g, disenos: g.disenos.filter(publico) })), sueltos: o.sueltos.filter(publico) }, null, 2) + '\n', a);
      else anotar(de, a);
      continue;
    }
    let d; try { d = JSON.parse(fs.readFileSync(de, 'utf8').replace(/^﻿/, '')); } catch (_) { anotar(de, a); continue; }
    let cambiado = false;
    const rutas = [[d.fondo, 'ruta'], ...(d.elementos || []).flatMap((e) => [[e, 'ruta'], [e, 'imagen'], [e, 'video']])];
    for (const [obj, k] of rutas) {
      const r = obj && obj[k];
      if (typeof r !== 'string' || !r || path.isAbsolute(r) || /^[a-z]:/i.test(r) || r.startsWith('media/originales/')) continue;
      const abs = path.join(DATOS, r);
      if (!fs.existsSync(abs)) continue;
      if (obj === d.fondo && (d.fondo.tipo === 'video' || d.fondo.tipo === 'gif') && hayQueConvertir(r, abs)) {
        const t = { inicio: Number(d.fondo.inicio) || 0, fin: Number(d.fondo.fin) || 0 };
        const clave = crypto.createHash('sha1').update(JSON.stringify([r, t, d.fondo.ajuste || 'cover', d.fondo.recorte || null])).digest('hex').slice(0, 8);
        const nuevo = 'media/' + path.basename(r, path.extname(r)).replace(/-[0-9a-f]{8}$/, '').replace(/[^\w.-]+/g, '_').slice(0, 40) + '-480-' + clave + '.mkv';
        if (!fs.existsSync(path.join(APP, nuevo)) && !conversiones.some((c) => c.a === nuevo)) {
          conversiones.push({ de: abs, a: nuevo, fondo: { ...d.fondo } });
          cambios.push('zmatrix-engine/' + nuevo + '  (nuevo, 480x480 de ' + r + ')');
        }
        obj[k] = nuevo;
        delete d.fondo.inicio; delete d.fondo.fin; delete d.fondo.recorte;
        cambiado = true;
        continue;
      }
      if (!fs.existsSync(path.join(APP, r))) anotar(abs, path.join(APP, r));
    }
    if (cambiado) escribir(JSON.stringify(d, null, 2) + '\n', a); else anotar(de, a);
  }
  if (copiar && conversiones.length) {
    const { optimizar } = require(path.join(APP, 'optimizar'));
    for (const c of conversiones) {
      process.stdout.write('Convirtiendo ' + path.basename(c.de) + ' -> ' + c.a + ' … ');
      await optimizar(c.de, c.fondo, APP, () => {}, { destino: path.join(APP, c.a) }).promesa;
      console.log((fs.statSync(path.join(APP, c.a)).size / 1048576).toFixed(1) + ' MB');
    }
  }
  console.log(cambios.length ? cambios.join('\n') : 'Nada que copiar: los predeterminados ya son iguales.');
  if (cambios.length && !copiar) console.log('\nPara copiar: node dev/predeterminados.js --copiar');
}
main().catch((e) => { console.error(e); process.exit(1); });
