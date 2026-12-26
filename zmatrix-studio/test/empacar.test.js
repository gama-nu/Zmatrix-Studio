'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { aMp4, Empacados } = require('../src/web/empacar');
const { motorDir } = require('../src/rutas');
const { ffmpeg } = require(path.join(motorDir(), 'ffmpeg.js'));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-mp4-'));
const video = path.join(motorDir(), 'media', fs.readdirSync(path.join(motorDir(), 'media')).find((f) => f.endsWith('.mkv')));
const cuadros = (f) => {
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-i', f, '-an', '-pix_fmt', 'gray', '-vf', 'scale=48:48', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 1e9 });
  assert.equal(String(r.stderr), '');
  return r.stdout;
};

test('un .mkv de la biblioteca pasa a .mp4 con los mismos cuadros', async () => {
  const mp4 = path.join(dir, 'a.mp4');
  assert.equal(await aMp4(video, mp4), true);
  assert.equal(fs.readFileSync(mp4).toString('latin1', 4, 12), 'ftypisom');
  const antes = cuadros(video);
  assert.ok(antes.length > 0 && antes.equals(cuadros(mp4)));
});

test('las copias se hacen una vez, y lo que no se puede pasar se queda como esta', async () => {
  const e = new Empacados(path.join(dir, 'web')), malo = path.join(dir, 'malo.mkv');
  const [a, b] = await Promise.all([e.de(video), e.de(video)]);
  assert.equal(a, b); assert.match(a, /[0-9a-f]{16}\.mp4$/);
  fs.unlinkSync(a);
  assert.equal(await e.de(video), a); assert.ok(fs.existsSync(a));
  fs.writeFileSync(malo, 'esto no es un video');
  assert.equal(await e.de(malo), malo);
  assert.equal(await e.de('x.mp4'), 'x.mp4');
});
