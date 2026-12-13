'use strict';
/*
 * Videos de fondo pre-optimizados.
 *
 * Decodificar un video 1080p/4K y escalarlo a 480x480 en cada cuadro es lo que mas CPU gasta el
 * motor. Al guardar un diseno, la app crea una copia ya recortada a 480x480 (mismos fps, sin audio)
 * en cache/. Despues el motor la usa sola: decodificarla cuesta una fraccion.
 * Codificador: h264_mf (Media Foundation de Windows, sin patentes ni GPL en nuestro ffmpeg) y, si no
 * esta o falla (Windows N sin Media Feature Pack), MJPEG, que siempre esta y es facil de decodificar.
 * En desarrollo con ffmpeg-static se usa libx264.
 *
 * La copia se identifica por el archivo original (ruta, tamano, fecha) y el ajuste/recorte, asi que
 * si cambias el video o el ajuste se vuelve a crear. Borrar la carpeta cache/ es seguro.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { ffmpeg, codificadores } = require('./ffmpeg');

const W = 480, H = 480;

function filtroEscala(ajuste, recorte) {
  const f = [];
  if (recorte) {
    const { x = 0, y = 0, ancho, alto } = recorte;
    f.push(`crop=${ancho}:${alto}:${x}:${y}`);
  }
  if (ajuste === 'estirar') f.push(`scale=${W}:${H}`);
  else if (ajuste === 'contain') f.push(`scale=${W}:${H}:force_original_aspect_ratio=decrease`, `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black`);
  else f.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`);
  return f;
}

/* Ruta de la copia optimizada para este fondo (exista o no) */
function rutaOptimizada(rutaAbs, fondo, baseDir) {
  let st;
  try { st = fs.statSync(rutaAbs); } catch { return null; }
  const t = tramo(fondo);
  const clave = JSON.stringify([path.resolve(rutaAbs), st.size, Math.round(st.mtimeMs), fondo.ajuste || 'cover', fondo.recorte || null, 3, ...(t ? [t.inicio, t.fin] : [])]);
  const hash = crypto.createHash('sha1').update(clave).digest('hex').slice(0, 10);
  const nombre = path.basename(rutaAbs, path.extname(rutaAbs)).replace(/[^\w.-]+/g, '_').slice(0, 40);
  return path.join(baseDir, 'cache', `${nombre}-${hash}.mkv`);
}

// Tramo elegido con "Recortar" (segundos del archivo original): { inicio, fin } o null si es el video entero
function tramo(f) {
  const i = Number(f && f.inicio), n = Number(f && f.fin);
  const inicio = Number.isFinite(i) && i > 0 ? i : 0;
  const fin = Number.isFinite(n) && n > inicio + 0.2 ? n : null;
  return inicio || fin ? { inicio, fin } : null;
}

function existeOptimizada(rutaAbs, fondo, baseDir) {
  const r = rutaOptimizada(rutaAbs, fondo, baseDir);
  return r && fs.existsSync(r) ? r : null;
}

/*
 * Crea la copia. alProgreso(0..1). Devuelve { promesa, cancelar }.
 * Se escribe primero a .tmp y se renombra al terminar: una copia a medias nunca se usa.
 */
// Opciones de cada codificador (la copia es 480x480: bitrate alto y aun asi pesa poco)
const CODIFICADORES = {
  h264_mf: { formato: 'nv12', args: ['-c:v', 'h264_mf', '-b:v', '6M'] },
  libx264: { formato: 'yuv420p', args: ['-c:v', 'libx264', '-preset', 'faster', '-crf', '16', '-tune', 'film'] },
  mjpeg: { formato: 'yuvj420p', args: ['-c:v', 'mjpeg', '-q:v', '3'] },
};
function ordenCodificadores(disponibles = codificadores()) {
  const orden = ['h264_mf', 'libx264', 'mjpeg'].filter((c) => disponibles.has(c));
  return orden.length ? orden : ['mjpeg'];
}

// opc.destino: ruta del archivo final (la biblioteca de medios de la app guarda ahi sus videos ya convertidos);
// sin el, la copia va a cache/ con un nombre que depende del original y del ajuste.
function optimizar(rutaAbs, fondo, baseDir, alProgreso = () => {}, opc = {}) {
  const destino = opc.destino ? (fs.existsSync(rutaAbs) ? opc.destino : null) : rutaOptimizada(rutaAbs, fondo, baseDir);
  if (!destino) return { promesa: Promise.reject(new Error('No existe el archivo: ' + rutaAbs)), cancelar() {} };
  if (fs.existsSync(destino)) { alProgreso(1); return { promesa: Promise.resolve(destino), cancelar() {} }; }
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const tmp = destino + '.tmp.mkv';
  const t = tramo(fondo);
  const corte = t ? ['-ss', String(t.inicio), ...(t.fin ? ['-to', String(t.fin)] : [])] : [];
  let proc = null, cancelado = false;
  const intentar = (cod) => new Promise((ok, mal) => {
    const c = CODIFICADORES[cod];
    const vf = [...filtroEscala(fondo.ajuste, fondo.recorte), 'format=' + c.formato].join(',');
    const args = ['-hide_banner', '-y', ...corte, '-i', rutaAbs, '-an', '-vf', vf, ...c.args, '-progress', 'pipe:1', '-nostats', '-f', 'matroska', tmp];
    proc = spawn(ffmpeg(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let duracion = 0, err = '';
    proc.stderr.on('data', (d) => {
      err += d.toString();
      if (err.length > 20000) err = err.slice(-10000);
      const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(err);
      if (m && !duracion) {
        duracion = +m[1] * 3600 + +m[2] * 60 + +m[3];
        if (t) duracion = Math.max(0.1, (t.fin || duracion) - t.inicio);
      }
    });
    proc.stdout.on('data', (d) => {
      const m = /out_time_us=(\d+)/g; let x, ult = null;
      while ((x = m.exec(d.toString()))) ult = x;
      if (ult && duracion) alProgreso(Math.min(0.99, +ult[1] / 1e6 / duracion));
    });
    proc.on('error', mal);
    proc.on('exit', (code) => {
      if (cancelado || code !== 0) {
        try { fs.unlinkSync(tmp); } catch {}
        return mal(new Error(cancelado ? 'cancelado' : 'ffmpeg (' + cod + '): ' + err.split('\n').filter(Boolean).slice(-3).join(' ')));
      }
      ok(cod);
    });
  });
  const orden = opc.codificadores || ordenCodificadores();
  const promesa = (async () => {
    let ultimoError = null;
    for (const cod of orden) {
      try {
        await intentar(cod);
        fs.renameSync(tmp, destino);
        alProgreso(1);
        return destino;
      } catch (e) {
        if (cancelado) throw e;
        ultimoError = e; // p. ej. h264_mf sin Media Foundation: se prueba el siguiente
      }
    }
    throw ultimoError;
  })();
  return { promesa, cancelar() { cancelado = true; if (proc) proc.kill(); } };
}

module.exports = { rutaOptimizada, existeOptimizada, optimizar, filtroEscala, tramo, ordenCodificadores };
