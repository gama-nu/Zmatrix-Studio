'use strict';
/*
 * Prueba de fluidez: un video de 24 fps donde cada cuadro tiene su numero codificado como color.
 * Se decodifica cada JPEG enviado al "LCD" y se mide cuantos cuadros avanzo el video entre envios.
 * Fluido = siempre avanza exactamente 1. Irregular = mezcla de 0 y 1 (repite) o de 1 y 2 (salta).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
const { Motor } = require('../motor');

let dir;
test.before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-cad-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  fs.mkdirSync(path.join(dir, 'media'));
  // cuadro n -> gris (n*8 mod 256), recorre 32 valores antes de repetirse
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi',
    '-i', 'color=c=black:s=96x96:r=24:d=6', '-vf', "format=rgb24,geq=r='mod(N*8,256)':g='mod(N*8,256)':b='mod(N*8,256)'",
    '-c:v', 'ffv1', '-pix_fmt', 'bgr0', path.join(dir, 'media', 'n.mkv')]); // RGB sin perdida: lectura exacta
  assert.strictEqual(r.status, 0, String(r.stderr));
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

async function pasos(fps, segundos = 2.5) {
  const f = path.join(dir, 'disenos', `d${fps}.json`);
  fs.writeFileSync(f, JSON.stringify({ calidad: 100, fps, fondo: { tipo: 'video', ruta: 'media/n.mkv', ajuste: 'estirar' }, elementos: [] }));
  const m = new Motor(f, { simSensores: true, baseDir: dir });
  await m.iniciar();
  const jpegs = [];
  const falsa = { iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async (j) => { jpegs.push(j); }, cerrar: async () => {} };
  const st = await m.ejecutar(falsa, { segundos, recargar: false });
  const fpsReal = m.fpsObjetivo();
  const aviso = m.avisoCadencia();
  await m.cerrar();
  const c = createCanvas(1, 1).getContext('2d');
  const nums = [];
  for (const j of jpegs.slice(3)) { // los primeros pueden llegar antes que ffmpeg
    c.drawImage(await loadImage(j), 240, 240, 1, 1, 0, 0, 1, 1);
    nums.push(Math.round(c.getImageData(0, 0, 1, 1).data[0] / 8) % 32);
  }
  const p = [];
  for (let i = 1; i < nums.length; i++) p.push((nums[i] - nums[i - 1] + 32) % 32);
  return { p, st, fpsReal, aviso };
}

const cuenta = (p) => p.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {});

test('fps "auto" con video de 24 fps: cada envio avanza exactamente 1 cuadro (fluido)', async () => {
  const { p, st, fpsReal, aviso } = await pasos('auto');
  assert.strictEqual(fpsReal, 24);
  assert.strictEqual(aviso, null);
  assert.deepStrictEqual(cuenta(p), { 1: p.length }, 'pasos: ' + JSON.stringify(cuenta(p)));
  // en una PC real se midio 0.68 ms; aqui se tolera mas porque la maquina de pruebas es lenta
  assert.ok(st.desviacion < 5, 'el ritmo de envio debe ser parejo, desviacion ' + st.desviacion.toFixed(2) + ' ms');
});

test('fps 30 con video de 24: repite cuadros (el "desacelera y acelera" que se nota)', async () => {
  const { p, aviso } = await pasos(30);
  const c = cuenta(p);
  assert.ok(c[0] > 0 && c[1] > 0, 'debe mezclar repetidos y avances: ' + JSON.stringify(c));
  assert.match(aviso, /irregular/);
});

test('fps 15 con video de 24: salta cuadros (se ve "pausado")', async () => {
  const { p, aviso } = await pasos(15);
  const c = cuenta(p);
  assert.ok(c[1] > 0 && c[2] > 0, 'debe mezclar avances de 1 y de 2: ' + JSON.stringify(c));
  assert.match(aviso, /irregular/);
});

test('fps 12 con video de 24: divisor exacto, avanza siempre 2 (parejo) y sin aviso', async () => {
  const { p, aviso } = await pasos(12, 3);
  assert.deepStrictEqual(cuenta(p), { 2: p.length });
  assert.strictEqual(aviso, null);
});
