'use strict';
const test = require('node:test');
const assert = require('node:assert');
const p = require('../src/procesos');

test('procesos: lee la salida de PowerShell y junta por .exe con lo que dibuja en 3D', () => {
  const ps = '120\tmsedge\tC:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe\tYouTube - Microsoft Edge\r\n' +
    '121\tmsedge\tC:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe\t\r\n' +
    '300\tFL64\t\tFL Studio 2024\r\nbasura\r\n';
  const v = p.leerSalidaPS(ps);
  assert.deepStrictEqual(v.map((x) => x.exe), ['msedge.exe', 'msedge.exe', 'fl64.exe']);
  const l = p.juntar(v, [{ app: 'msedge.exe', pid: 999, fps: 59.6, frente: true }, { app: 'Juego.exe', pid: 50, fps: 144 }]);
  assert.strictEqual(l.length, 3, 'uno por programa');
  const edge = l.find((x) => x.exe === 'msedge.exe');
  assert.strictEqual(edge.titulo, 'YouTube - Microsoft Edge');
  assert.deepStrictEqual(edge.pids, [120, 121, 999]);
  assert.strictEqual(edge.fps, 60);
  assert.ok(edge.frente);
  assert.ok(l[0].fps > 0 && l[1].fps > 0 && l[2].exe === 'fl64.exe', 'primero los que dibujan en 3D');
  assert.strictEqual(l.find((x) => x.exe === 'juego.exe').titulo, '', 'sin ventana tambien sale');
  assert.deepStrictEqual(p.leerSalidaPs('  1 systemd\n 42 node\n').map((x) => x.exe), ['systemd.exe', 'node.exe']);
});
