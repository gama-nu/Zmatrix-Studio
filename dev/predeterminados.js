'use strict';
/*
 * Pasa los disenos que tienes en Zmatrix (%APPDATA%\zmatrix-studio\disenos) a los predeterminados de la app
 * (zmatrix-engine/disenos), que son los que vera quien instale Zmatrix. Tambien copia el orden de Inicio
 * (.galeria.json) y los medios de media/ que usen esos disenos y que la app aun no tenga.
 *
 *   node dev/predeterminados.js                 muestra que copiaria (no cambia nada)
 *   node dev/predeterminados.js --copiar        copia
 *
 * Los disenos personales los deja fuera el .gitignore: aunque se copien, git no los publica.
 * Nunca borra nada del repositorio: si quitaste un diseno en la app, quitalo a mano del repo.
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const APP = path.join(RAIZ, 'zmatrix-engine');
const DATOS = process.env.ZM_DATOS || path.join(process.env.APPDATA || '', 'zmatrix-studio');
const copiar = process.argv.includes('--copiar');
const origen = path.join(DATOS, 'disenos');
if (!fs.existsSync(origen)) { console.error('No encuentro ' + origen); process.exit(1); }

const cambios = [];
const anotar = (de, a) => {
  if (fs.existsSync(a) && Buffer.compare(fs.readFileSync(de), fs.readFileSync(a)) === 0) return;
  cambios.push(path.relative(RAIZ, a) + (fs.existsSync(a) ? '  (cambia)' : '  (nuevo)'));
  if (copiar) { fs.mkdirSync(path.dirname(a), { recursive: true }); fs.copyFileSync(de, a); }
};
for (const f of fs.readdirSync(origen)) {
  if (!f.endsWith('.json') || (f.startsWith('.') && f !== '.galeria.json')) continue;
  anotar(path.join(origen, f), path.join(APP, 'disenos', f));
  if (f.startsWith('.')) continue;
  let d; try { d = JSON.parse(fs.readFileSync(path.join(origen, f), 'utf8')); } catch (_) { continue; }
  const rutas = [d.fondo && d.fondo.ruta, ...(d.elementos || []).flatMap((e) => [e.ruta, e.imagen, e.video])];
  for (const r of rutas) {
    if (typeof r !== 'string' || !r || path.isAbsolute(r) || /^[a-z]:/i.test(r)) continue;
    const de = path.join(DATOS, r);
    if (fs.existsSync(de) && !fs.existsSync(path.join(APP, r))) anotar(de, path.join(APP, r));
  }
}
console.log(cambios.length ? cambios.join('\n') : 'Nada que copiar: los predeterminados ya son iguales.');
if (cambios.length && !copiar) console.log('\nPara copiar: node dev/predeterminados.js --copiar');
