'use strict';
/*
 * Donde esta el motor (zmatrix-engine).
 *  - Instalado: resources\zmatrix-engine (electron-builder lo copia ahi con extraResources, fuera del asar,
 *    porque el motor corre en su propio proceso, lanza ffmpeg y scripts de PowerShell).
 *  - Desarrollo: la carpeta zmatrix-engine del repositorio, junto a zmatrix-studio. Nunca una copia dentro de
 *    node_modules: esa copia se quedaba vieja y los arreglos del motor no llegaban a la app.
 *  - ZM_MOTOR_DIR permite apuntar a otra carpeta (pruebas).
 */
const path = require('path');

function motorDir(app) {
  if (process.env.ZM_MOTOR_DIR) return path.resolve(process.env.ZM_MOTOR_DIR);
  if (app && app.isPackaged) return path.join(process.resourcesPath, 'zmatrix-engine');
  return path.resolve(__dirname, '..', '..', 'zmatrix-engine');
}

module.exports = { motorDir };
