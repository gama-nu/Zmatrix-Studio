'use strict';
// Orden y grupos de la galeria de Inicio: nunca se pierde ni se duplica un diseno
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const galeria = require('../src/galeria');

const todos = (o) => [...o.grupos.flatMap((g) => g.disenos), ...o.sueltos];

test('galeria: sin archivo todo queda en "Sin grupo", en el orden de la lista', () => {
  const o = galeria.normalizar(null, ['a', 'b', 'c']);
  assert.deepStrictEqual(o, { version: 1, grupos: [], sueltos: ['a', 'b', 'c'] });
});

test('galeria: quita borrados y repetidos, agrega nuevos al final y respeta el orden guardado', () => {
  const o = galeria.normalizar({
    grupos: [{ id: 'g1', nombre: 'Relojes', disenos: ['reloj', 'borrado', 'hora'] }, { id: 'g1', nombre: '', disenos: ['hora', 'cpu'] }],
    sueltos: ['cpu', 'musica', 'reloj'],
  }, ['cpu', 'hora', 'musica', 'reloj', 'nuevo']);
  assert.deepStrictEqual(o.grupos[0].disenos, ['reloj', 'hora']);
  assert.notStrictEqual(o.grupos[1].id, 'g1', 'ids repetidos se corrigen');
  assert.strictEqual(o.grupos[1].nombre, 'Grupo', 'nombre vacio -> "Grupo"');
  assert.deepStrictEqual(o.grupos[1].disenos, ['cpu']);
  assert.deepStrictEqual(o.sueltos, ['musica', 'nuevo']);
  assert.deepStrictEqual(todos(o).sort(), ['cpu', 'hora', 'musica', 'nuevo', 'reloj']);
});

test('galeria: un archivo danado no rompe nada y guardar escribe completo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-galeria-'));
  const f = path.join(dir, '.galeria.json');
  fs.writeFileSync(f, '{ esto no es json');
  assert.deepStrictEqual(galeria.leer(f, ['x', 'y']).sueltos, ['x', 'y']);
  const g = galeria.guardar(f, { grupos: [{ id: 'g1', nombre: '  Métricas\n ', plegado: 1, disenos: ['y'] }], sueltos: ['x', 'fantasma'] }, ['x', 'y']);
  assert.deepStrictEqual(g.grupos[0], { id: 'g1', nombre: 'Métricas', plegado: true, disenos: ['y'] });
  assert.deepStrictEqual(galeria.leer(f, ['x', 'y']), g);
  assert.ok(!fs.existsSync(f + '.tmp'));
});

test('galeria: duplicar deja la copia junto al original, en su grupo', () => {
  const o = galeria.normalizar({ grupos: [{ id: 'g1', nombre: 'R', disenos: ['a', 'b'] }], sueltos: ['c'] }, ['a', 'b', 'c', 'a copia']);
  const d = galeria.insertarDespues(o, 'a', 'a copia');
  assert.deepStrictEqual(d.grupos[0].disenos, ['a', 'a copia', 'b']);
  assert.deepStrictEqual(d.sueltos, ['c']);
});

test('galeria: cambiar el nombre deja el diseno en su lugar y actualiza reglas, carruseles y alertas', () => {
  const g = require('../src/galeria');
  const o = g.renombrar({ version: 1, grupos: [{ id: 'g1', nombre: 'Relojes', plegado: false, disenos: ['a', 'viejo', 'b'] }], sueltos: ['c'] }, 'viejo', 'nuevo');
  assert.deepStrictEqual(o.grupos[0].disenos, ['a', 'nuevo', 'b']);
  const config = {
    ultimoDiseno: 'viejo',
    auto: { predeterminado: 'viejo', reglas: [{ regla: 'juego', diseno: 'viejo' }, { regla: 'musica', diseno: 'otro' }] },
    carruseles: [{ id: 'c1', disenos: ['x', 'viejo', 'viejo'] }],
    ajustes: { alertas: { diseno: 'viejo' }, resumen: { diseno: 'otro' } },
  };
  assert.strictEqual(g.renombrarReferencias(config, 'viejo', 'nuevo'), 6);
  assert.strictEqual(config.ultimoDiseno, 'nuevo');
  assert.strictEqual(config.auto.predeterminado, 'nuevo');
  assert.deepStrictEqual(config.auto.reglas.map((r) => r.diseno), ['nuevo', 'otro']);
  assert.deepStrictEqual(config.carruseles[0].disenos, ['x', 'nuevo', 'nuevo']);
  assert.strictEqual(config.ajustes.alertas.diseno, 'nuevo');
  assert.strictEqual(config.ajustes.resumen.diseno, 'otro');
});
