'use strict';
/*
 * Donde esta ffmpeg y que puede codificar.
 *
 * Zmatrix usa su propio ffmpeg con licencia LGPL (dev/ffmpeg/compilar.sh): ffmpeg/ffmpeg.exe junto al motor.
 * En orden se busca:
 *   1. la variable ZM_FFMPEG (pruebas)
 *   2. zmatrix-engine/ffmpeg/ffmpeg(.exe)  <- el que va en el instalador
 *   3. ffmpeg-static (solo desarrollo: es GPL y no se publica)
 *   4. "ffmpeg" del sistema
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let ruta = null;
function ffmpeg() {
  if (ruta) return ruta;
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const propio = path.join(__dirname, 'ffmpeg', exe);
  if (process.env.ZM_FFMPEG && fs.existsSync(process.env.ZM_FFMPEG)) ruta = process.env.ZM_FFMPEG;
  else if (fs.existsSync(propio)) ruta = propio;
  else {
    try { ruta = require('ffmpeg-static'); } catch (_) {}
    if (!ruta || !fs.existsSync(ruta)) ruta = 'ffmpeg';
  }
  return ruta;
}

// Codificadores de video que tiene este ffmpeg (h264_mf, libx264, mjpeg...); se pregunta una vez
let lista = null;
function codificadores() {
  if (lista) return lista;
  lista = new Set();
  try {
    const r = spawnSync(ffmpeg(), ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    for (const l of String(r.stdout || '').split('\n')) { const m = /^\s*V\S*\s+(\S+)/.exec(l); if (m) lista.add(m[1]); }
  } catch (_) {}
  return lista;
}

module.exports = { ffmpeg, codificadores };
