'use strict';
// Formas para otras pantallas (formas.js): ajuste automatico, entero y centrado, y extender
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { formaDe, darForma, ajustar, enteroCentrado, extender, medirCajas } = require('../formas');
const { Motor } = require('../motor');

const RAIZ = path.join(__dirname, '..');
const V = { ancho: 480, alto: 1000 }, H = { ancho: 1000, alto: 480 };
const centro = (c) => [c.x + c.ancho / 2, c.y + c.alto / 2];

test('medidas del lienzo: lado corto 480 y proporciones de la pantalla', () => {
  assert.deepEqual(formaDe(480, 800), { ancho: 480, alto: 800 });
  assert.deepEqual(formaDe(2400, 1080), { ancho: 1064, alto: 480 });
  assert.deepEqual(formaDe(500, 500), { ancho: 480, alto: 480 });
  assert.equal(formaDe(100, 5000).alto, 1440, 'con tope');
});

test('dos tarjetas lado a lado se apilan en vertical, sin separar cada nombre de su numero', async () => {
  const tarjeta = (x, m) => [{ tipo: 'forma', x: x - 100, y: 140, ancho: 200, alto: 200 }, { tipo: 'texto', texto: m, x, y: 180, tam: 24 }, { tipo: 'valor', metrica: m, x, y: 280, tam: 70, sufijo: '%' }];
  const d = { fondo: { tipo: 'color', color: '#000' }, elementos: [...tarjeta(120, 'cpuUsage'), ...tarjeta(360, 'gpuUsage')] };
  const v = await darForma(d, V, 'auto', { baseDir: RAIZ }), c = await medirCajas(v, { baseDir: RAIZ });
  assert.ok(c[3].y > c[0].y + c[0].alto, 'una debajo de la otra');
  assert.ok(Math.abs(centro(c[0])[0] - 240) < 1);
  assert.ok(c[0].ancho > 250 && Math.abs(c[0].ancho - c[0].alto) < 1, 'mas grandes y sin deformar');
  for (const [marco, dentro] of [[0, 2], [3, 5]]) assert.ok(c[dentro].y > c[marco].y && c[dentro].y + c[dentro].alto < c[marco].y + c[marco].alto);
  const h = await darForma(d, H, 'auto', { baseDir: RAIZ }), k = await medirCajas(h, { baseDir: RAIZ });
  assert.ok(Math.abs(k[0].y - k[3].y) < 1 && k[3].x > k[0].x + k[0].ancho, 'en horizontal siguen lado a lado');
});

test('una sola pieza se centra, y lo que llenaba la pantalla la sigue llenando', async () => {
  const d = { elementos: [{ tipo: 'particulas', estilo: 'nieve' }, { tipo: 'forma', x: 6, y: 6, ancho: 468, alto: 468 }, { tipo: 'analogico', x: 240, y: 240, tam: 400 }] };
  const v = await darForma(d, V, 'auto', { baseDir: RAIZ });
  assert.equal(v.elementos[0].ancho, undefined);
  assert.deepEqual([v.elementos[1].x, v.elementos[1].y, v.elementos[1].ancho, v.elementos[1].alto], [6, 6, 468, 988], 'el marco conserva su distancia al borde');
  assert.deepEqual([v.elementos[2].x, v.elementos[2].y], [240, 500]);
});

test('entero y centrado: nada cambia de lugar respecto a lo demas', () => {
  const d = { fondo: { tipo: 'imagen', ruta: 'x.png' }, elementos: [{ tipo: 'texto', x: 100, y: 50, tam: 30 }, { tipo: 'icono' }, { tipo: 'particulas' }] };
  const v = enteroCentrado(d, V);
  assert.deepEqual(v.fondo.zona, { x: 0, y: 260, ancho: 480, alto: 480 });
  assert.deepEqual([v.elementos[0].x, v.elementos[0].y, v.elementos[0].tam], [100, 310, 30]);
  assert.deepEqual([v.elementos[1].x, v.elementos[1].y], [240, 500]);
  assert.deepEqual([v.elementos[2].y, v.elementos[2].ancho, v.elementos[2].alto], [260, 480, 480]);
  assert.equal(d.elementos[0].y, 50, 'no toca el original');
});

test('extender: mismas proporciones, el mismo objeto; otras, centrado y lo de borde a borde sigue llegando', () => {
  const d = { lienzo: { ...V }, elementos: [{ tipo: 'forma', x: 0, y: 0, ancho: 480, alto: 1000 }, { tipo: 'texto', x: 240, y: 500, tam: 40 }] };
  assert.equal(extender(d, V), d);
  const x = extender(d, { ancho: 480, alto: 900 });
  assert.deepEqual([x.elementos[0].x, x.elementos[0].y, x.elementos[0].ancho, x.elementos[0].alto], [0, 0, 480, 900]);
  assert.deepEqual([x.elementos[1].x, x.elementos[1].y], [240, 450]);
});

test('los disenos incluidos caben enteros en vertical y en horizontal', async () => {
  const dir = path.join(RAIZ, 'disenos'), cab = new Motor({ elementos: [] }, { baseDir: RAIZ, simSensores: true });
  await cab.iniciar(); await cab.cerrar(); // registra las fuentes
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && n[0] !== '.')) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f)));
    const antes = await medirCajas(d, { baseDir: RAIZ });
    for (const forma of [V, H, { ancho: 480, alto: 640 }]) {
      const x = ajustar(d, antes, forma);
      assert.ok(x.elementos.length >= d.elementos.length, f);
      const c = await medirCajas(x, { baseDir: RAIZ });
      const cabia = antes.filter((q) => q.activo && q.x >= -1 && q.y >= -1 && q.x + q.ancho <= 481 && q.y + q.alto <= 481).length === antes.filter((q) => q.activo).length;
      if (cabia) for (const q of c) if (q.activo) assert.ok(q.x >= -2 && q.y >= -2 && q.x + q.ancho <= forma.ancho + 2 && q.y + q.alto <= forma.alto + 2, `${f} ${forma.ancho}x${forma.alto}: ${JSON.stringify(q)}`);
    }
  }
});

test('el motor dibuja con la forma del diseno solo si se le permite (el LCD siempre es cuadrado)', async () => {
  const d = { lienzo: { ...V }, fondo: { tipo: 'color', color: '#ff0000' }, elementos: [] };
  const lcd = new Motor(d, { baseDir: RAIZ, simSensores: true }), libre = new Motor(d, { baseDir: RAIZ, simSensores: true, formaLibre: true });
  assert.deepEqual([lcd.canvas.width, lcd.canvas.height], [480, 480]);
  assert.deepEqual([libre.canvas.width, libre.canvas.height], [480, 1000]);
  await libre.setDiseno({ ...d, lienzo: H });
  assert.deepEqual([libre.canvas.width, libre.canvas.height], [1000, 480]);
  libre.dibujarFrame();
  assert.deepEqual([...libre.ctx.getImageData(990, 470, 1, 1).data], [255, 0, 0, 255]);
  await lcd.cerrar(); await libre.cerrar();
});
