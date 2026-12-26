'use strict';
/*
 * Crea zmatrix-studio/src/web/pagina/piezas.js: los dibujos del motor que solo usan canvas (iconos, relojes
 * analogicos, animaciones, musica y clima) pasados a JavaScript antiguo (ES5) para que tambien los use la pagina de las pantallas web.
 * Asi el LCD y la web dibujan con el mismo codigo.
 *
 * Correrlo despues de cambiar uno de esos archivos (test/web.test.js avisa si se olvido). Necesita TypeScript 5:
 *   npm install --no-save typescript@5.9 --prefix zmatrix-studio && node dev/web/generar.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RAIZ = path.join(__dirname, '..', '..');

const MODULOS = ['iconos', 'reloj-analogico', 'particulas', 'musica', 'icono-clima', 'escena-clima'];
const leer = (m) => fs.readFileSync(path.join(RAIZ, 'zmatrix-engine', m + '.js'), 'utf8').replace(/\r\n/g, '\n');
const huellaOrigen = () => crypto.createHash('sha1').update(MODULOS.map(leer).join('\n')).digest('hex');

function generar() {
  const ts = require(require.resolve('typescript', { paths: [path.join(RAIZ, 'zmatrix-studio'), RAIZ, process.cwd()] }));
  let out = `/* Generado por dev/web/generar.js a partir de zmatrix-engine (${MODULOS.join(', ')}). No editar a mano.\n * origen: ${huellaOrigen()} */\nvar PIEZAS = {};
// lo unico que esos modulos piden: un lienzo aparte, o algo de otro de ellos
PIEZAS.pedir = function (m) {
  return m.charAt(0) === '.' ? PIEZAS : { createCanvas: function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; } };
};
`;
  for (const m of MODULOS) {
    const js = ts.transpileModule(leer(m), { compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.None, downlevelIteration: true, removeComments: true, allowJs: true, ignoreDeprecations: '5.0' } }).outputText;
    out += `(function (require) {\nvar module = { exports: {} };\n${js}\nfor (var k in module.exports) PIEZAS[k] = module.exports[k];\n})(PIEZAS.pedir);\n`;
  }
  const destino = path.join(RAIZ, 'zmatrix-studio', 'src', 'web', 'pagina', 'piezas.js');
  fs.writeFileSync(destino, out);
  console.log('Listo: ' + destino + ' (' + Math.round(out.length / 1024) + ' KB)');
}

if (require.main === module) generar();
module.exports = { huellaOrigen };
