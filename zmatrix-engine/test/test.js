'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createCanvas } = require('@napi-rs/canvas');
const P = require('../protocolo');
const { Motor, formatearFecha } = require('../motor');

const RAIZ = path.resolve(__dirname, '..');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures.json'), 'utf8'));

// Lee el marcador SOF del JPEG: tamano y si es baseline (C0) o progresivo (C2)
function infoJpeg(b) {
  assert.strictEqual(b[0], 0xff); assert.strictEqual(b[1], 0xd8);
  assert.strictEqual(b[b.length - 2], 0xff); assert.strictEqual(b[b.length - 1], 0xd9);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc2) return { baseline: m === 0xc0, alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('sin SOF');
}

// LCD falso: decodifica cada paquete como lo haria el dispositivo y valida longitud, secuencia y checksum
function lcdFalso() {
  const o = { frames: [], cmds: [], iniciado: null, cerrado: false };
  o.iniciar = async (a, b) => { o.iniciado = [a, b]; };
  o.setBrilloAngulo = async (a, b) => { o.cmds.push([a, b]); };
  o.enviarFrame = async (jpeg) => { o.frames.push(P.decodeFramePackets(P.buildFramePackets(jpeg))); };
  o.cerrar = async () => { o.cerrado = true; };
  return o;
}

test('protocolo: paquetes idénticos byte a byte a los de MasterCenter (capturas reales)', () => {
  assert.ok(fx.frames.length >= 10);
  let multiplos = 0;
  for (const f of fx.frames) {
    const jpeg = Buffer.from(f.jpeg_b64, 'base64');
    if (jpeg.length % 505 === 0) multiplos++;
    const h = crypto.createHash('sha256').update(Buffer.concat(P.buildFramePackets(jpeg))).digest('hex');
    assert.strictEqual(h, f.sha256_paquetes, 'frame de ' + jpeg.length + ' bytes distinto al capturado');
  }
  assert.ok(multiplos >= 2, 'debe incluir el caso de multiplo exacto de 505 (Trans extra)');
});

test('protocolo: comandos idénticos a los capturados', () => {
  assert.ok(fx.comandos.length >= 6);
  for (const h of fx.comandos) {
    const b = Buffer.from(h, 'hex');
    assert.ok(P.buildCommand(b[2], b[3], b[4]).equals(b), 'comando ' + h.slice(0, 12));
  }
  // brillo/angulo: 0x04, angulo/90, brillo
  assert.deepStrictEqual([...P.cmdBrilloAngulo(90, 50).subarray(0, 5)], [0xaa, 0x2e, 0x04, 1, 50]);
  assert.deepStrictEqual([...P.cmdInicio05().subarray(0, 5)], [0xaa, 0x2e, 0x05, 1, 0]);
});

test('formato de fecha y hora por tokens', () => {
  const d = new Date(2026, 10, 18, 22, 48, 5);
  assert.strictEqual(formatearFecha('MMM DD', d), 'Nov 18');
  assert.strictEqual(formatearFecha('hh:mm A', d), '10:48 PM');
  assert.strictEqual(formatearFecha('HH:mm:ss', d), '22:48:05');
  assert.strictEqual(formatearFecha('hh', new Date(2026, 0, 1, 0, 0)), '12');
});

test('motor: video de fondo + elementos -> frames JPEG 480x480 baseline que el LCD falso acepta', async () => {
  const m = new Motor(path.join(__dirname, 'datos-prueba.json'), { simSensores: true, baseDir: RAIZ });
  await m.iniciar();
  const lcd = lcdFalso();
  const st = await m.ejecutar(lcd, { segundos: 2, recargar: false });
  await m.cerrar();
  assert.deepStrictEqual(lcd.iniciado, [0, 100]);
  assert.strictEqual(m.fpsObjetivo(), 24, 'auto debe tomar los 24 fps del video demo');
  assert.ok(st.frames >= 44 && st.frames <= 50, 'a 24 fps en 2 s se esperan ~48 frames, hubo ' + st.frames);
  for (const j of lcd.frames) {
    const i = infoJpeg(j);
    assert.deepStrictEqual([i.ancho, i.alto, i.baseline], [480, 480, true]);
  }
  const kb = st.bytes / st.frames / 1024;
  assert.ok(kb > 5 && kb < 400, 'tamano medio de JPEG fuera de lo razonable: ' + kb.toFixed(1) + ' KB');
  // el fondo se mueve: los frames no pueden ser todos iguales
  assert.ok(new Set(lcd.frames.map((j) => crypto.createHash('md5').update(j).digest('hex'))).size > 10);
});

test('motor: "activo": false quita el elemento (queda igual que sin el elemento)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  fs.mkdirSync(path.join(dir, 'media'));
  const c = createCanvas(300, 200); // imagen de fondo que NO es 480x480, para probar el ajuste
  const x = c.getContext('2d');
  x.fillStyle = '#204080'; x.fillRect(0, 0, 300, 200);
  x.fillStyle = '#ffcc00'; x.fillRect(100, 50, 100, 100);
  fs.writeFileSync(path.join(dir, 'media', 'fondo.png'), c.toBuffer('image/png'));
  const base = { sensores: { origen: 'sim' }, fondo: { tipo: 'imagen', ruta: 'media/fondo.png', ajuste: 'cover' } };
  const el = { tipo: 'texto', texto: 'HOLA', x: 240, y: 240, tam: 90 };
  const render = async (elementos) => {
    const f = path.join(dir, 'disenos', 'd.json');
    fs.writeFileSync(f, JSON.stringify({ ...base, elementos }));
    const m = new Motor(f, { simSensores: true });
    await m.iniciar();
    const j = m.renderJPEG();
    await m.cerrar();
    return j;
  };
  const sin = await render([]);
  const apagado = await render([{ ...el, activo: false }]);
  const con = await render([{ ...el, activo: true }]);
  assert.ok(sin.equals(apagado), 'un elemento con activo:false no debe dibujarse');
  assert.ok(!sin.equals(con), 'el elemento activo si debe cambiar la imagen');
  assert.strictEqual(infoJpeg(con).ancho, 480);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('motor: recarga el diseno al guardar el archivo y conserva el anterior si el nuevo esta roto', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  const f = path.join(dir, 'disenos', 'd.json');
  fs.writeFileSync(f, JSON.stringify({ fondo: { tipo: 'color', color: '#112233' }, brillo: 40, elementos: [] }));
  const m = new Motor(f, { simSensores: true });
  await m.iniciar();
  assert.strictEqual(m.diseno.brillo, 40);
  fs.writeFileSync(f, JSON.stringify({ fondo: { tipo: 'color', color: '#112233' }, brillo: 75, elementos: [] }));
  fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
  assert.strictEqual(await m.recargarSiCambio(), true);
  assert.strictEqual(m.diseno.brillo, 75);
  fs.writeFileSync(f, '{ esto no es json');
  fs.utimesSync(f, new Date(), new Date(Date.now() + 9000));
  assert.strictEqual(await m.recargarSiCambio(), false);
  assert.strictEqual(m.diseno.brillo, 75);
  await m.cerrar();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('sensores: lee LibreHardwareMonitor (formato data.json) y respeta el mapa manual', async () => {
  const http = require('http');
  const { crearSensores, listarLHM } = require('../sensores');
  const n = (Text, ImageURL, Children = [], Value = '') => ({ Text, ImageURL, Children, Value });
  const hoja = (Text, Value) => n(Text, 'images/transparent.png', [], Value);
  const arbol = n('Sensor', '', [n('MI-PC', 'images_icon/computer.png', [
    n('ASUS ROG STRIX B550-F GAMING', 'images_icon/mainboard.png', [n('Nuvoton NCT6798D', 'images_icon/chip.png', [
      n('Fans', 'images_icon/fan.png', [hoja('Chassis Fan #1', '0 RPM'), hoja('CPU Fan', '801 RPM'), hoja('Pump Fan', '1200 RPM')]),
    ])]),
    n('AMD Ryzen 9 5900XT', 'images_icon/cpu.png', [
      n('Clocks', 'images_icon/clock.png', [hoja('Core #1', '4200,0 MHz'), hoja('Core #2', '4550.0 MHz')]),
      n('Temperatures', 'images_icon/temperature.png', [hoja('Core (Tctl/Tdie)', '65,5 °C')]),
      n('Load', 'images_icon/load.png', [hoja('CPU Total', '2.0 %')]),
      n('Powers', 'images_icon/power.png', [hoja('Package', '74.1 W')]),
    ]),
    n('AMD Radeon RX 9070', 'images_icon/ati.png', [
      n('Temperatures', 'images_icon/temperature.png', [hoja('GPU Core', '55.0 °C'), hoja('GPU Hot Spot', '70.0 °C')]),
      n('Load', 'images_icon/load.png', [hoja('GPU Core', '7.0 %')]),
      n('Powers', 'images_icon/power.png', [hoja('GPU Package', '31.0 W')]),
      n('Fans', 'images_icon/fan.png', [hoja('GPU Fan', '1890 RPM')]),
      n('Data', 'images_icon/data.png', [hoja('GPU Memory Used', '4096 MB'), hoja('GPU Memory Total', '16384 MB')]),
    ]),
  ])]);
  const srv = http.createServer((_, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(arbol)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/data.json`;
  try {
    const s = await crearSensores({ origen: 'auto', lhmUrl: url });
    assert.match(s.nombre, /LibreHardwareMonitor/);
    const d = await s.prov.leer();
    assert.strictEqual(d.cpuTemp, 65.5);
    assert.strictEqual(d.gpuTemp, 55);
    assert.strictEqual(d.cpuUsage, 2);
    assert.strictEqual(d.gpuUsage, 7);
    assert.strictEqual(d.cpuPower, 74.1);
    assert.strictEqual(d.gpuPower, 31);
    assert.strictEqual(d.cpuFan, 801);
    assert.strictEqual(d.gpuFan, 1890);
    assert.strictEqual(d.vramUsage, 25);
    assert.strictEqual(d.cpuFreq, 4.55);
    // mapa manual: elegir la bomba como "cpuFan" y el hot spot como temperatura de GPU
    const s2 = await crearSensores({ origen: 'lhm', lhmUrl: url, mapa: { cpuFan: 'Pump Fan', gpuTemp: 'GPU Hot Spot' } });
    const d2 = await s2.prov.leer();
    assert.strictEqual(d2.cpuFan, 1200);
    assert.strictEqual(d2.gpuTemp, 70);
    const lista = await listarLHM(url);
    assert.ok(lista.includes('AMD Radeon RX 9070 > Fans > GPU Fan = 1890'), lista.join('\n'));
  } finally {
    srv.close();
  }
});

test('sensores: con los 407 sensores reales del equipo (Ryzen 9 5900XT + RX 9070 XT + B550-F)', async () => {
  const http = require('http');
  const { crearSensores } = require('../sensores');
  // Reconstruye el arbol de LHM desde la lista "Hardware > [Chip >] Grupo > Sensor = valor"
  const UNIDAD = { voltages: 'V', temperatures: '°C', fans: 'RPM', controls: '%', load: '%', powers: 'W', clocks: 'MHz', currents: 'A', throughput: 'KB/s', levels: '%', factors: '', timings: 'ns' };
  const icono = (hw) => /radeon|geforce|nvidia/i.test(hw) ? 'images_icon/ati.png' : /ryzen|intel core/i.test(hw) ? 'images_icon/cpu.png'
    : /rog|b550|asus/i.test(hw) ? 'images_icon/mainboard.png' : /nuvoton|ite/i.test(hw) ? 'images_icon/chip.png' : /memory|kingston - /i.test(hw) ? 'images_icon/ram.png'
    : /ethernet|conexi|vswitch|bluetooth/i.test(hw) ? 'images_icon/nic.png' : 'images_icon/hdd.png';
  const raiz = { Text: 'Sensor', ImageURL: '', Value: '', Children: [{ Text: 'MI-PC', ImageURL: 'images_icon/computer.png', Value: '', Children: [] }] };
  const lineas = fs.readFileSync(path.join(__dirname, 'lhm-ejemplo.txt'), 'utf8').split('\n').filter(Boolean);
  for (const l of lineas) {
    const [ruta, valor] = l.split(' = ');
    const partes = ruta.split(' > ');
    let nodo = raiz.Children[0];
    partes.forEach((p, i) => {
      const esHoja = i === partes.length - 1;
      let h = esHoja ? null : nodo.Children.find((c) => c.Text === p);
      if (!h) {
        const grupo = partes[partes.length - 2].toLowerCase();
        let u = UNIDAD[grupo] || '';
        if (grupo === 'data') u = /memory (used|free|total)$/i.test(p) && /radeon/i.test(partes[0]) ? 'MB' : 'GB';
        h = { Text: p, ImageURL: i === 0 ? icono(p) : i === 1 && partes.length === 4 ? icono(p) : 'images_icon/x.png', Value: esHoja ? `${valor} ${u}`.trim() : '', Children: [] };
        nodo.Children.push(h);
      }
      nodo = h;
    });
  }
  const srv = http.createServer((_, res) => res.end(JSON.stringify(raiz)));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/data.json`;
  try {
    const d = await (await crearSensores({ origen: 'lhm', lhmUrl: url })).prov.leer();
    assert.strictEqual(d.cpuTemp, 70.1, 'Tctl/Tdie');
    assert.strictEqual(d.cpuUsage, 3.9);
    assert.strictEqual(d.cpuPower, 76.5);
    assert.strictEqual(d.cpuFreq, 4.2);
    assert.strictEqual(d.gpuTemp, 53);
    assert.strictEqual(d.gpuUsage, 6);
    assert.strictEqual(d.gpuPower, 47);
    assert.strictEqual(d.gpuFan, 0, 'ventiladores de la 9070 XT detenidos en reposo');
    assert.strictEqual(Math.round(d.vramUsage * 10) / 10, 9.4, '1534 / 16304 MB, no la carga del controlador (0)');
    assert.strictEqual(d.ramUsage, 43.7);
    assert.strictEqual(d.fps, 0, 'Fullscreen FPS (0 fuera de juegos)');
    assert.strictEqual(d.cpuFan, 874, 'primer ventilador con giro: Fan #2');
    assert.ok(Math.abs(d.netDown - 0.2 / 1024) < 1e-9, 'Ethernet 2, en MB/s');
    // mapa: elegir el otro ventilador y un disco por nombre
    const d2 = await (await crearSensores({ origen: 'lhm', lhmUrl: url, mapa: { cpuFan: 'Fan #6', gpuTemp: 'Hot Spot' } })).prov.leer();
    assert.strictEqual(d2.cpuFan, 1654);
    assert.strictEqual(d2.gpuTemp, 55);
    assert.ok(d2.todos.some((x) => x.n === 'kingston sa2000m81000g > load > used space' && x.v === 89));
  } finally {
    srv.close();
  }
});

test('motor: un widget puede leer cualquier sensor por nombre ("sensor")', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  const f = path.join(dir, 'disenos', 'd.json');
  fs.writeFileSync(f, JSON.stringify({ fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'barra', sensor: 'SA2000M81000G > Load > Used Space', x: 0, y: 0 }] }));
  const m = new Motor(f, { simSensores: true });
  await m.iniciar();
  clearInterval(m.timerSens);
  m.datos.todos = [{ n: 'kingston sa2000m81000g > load > used space', v: 89 }, { n: 'adata su800ns38 > load > used space', v: 33.2 }];
  assert.strictEqual(m.dato(m.diseno.elementos[0]), 89);
  assert.strictEqual(m.dato({ sensor: 'ADATA' }), 33.2);
  assert.strictEqual(m.dato({ sensor: 'no existe' }), null);
  await m.cerrar();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('motor: visibleSi/ocultarSi intercambian hora y FPS sin encimarse nunca, con retardo', async () => {
  const cond = { metrica: 'fps', mayorQue: 0 };
  const fpsEl = { tipo: 'valor', metrica: 'fps', x: 240, y: 240, visibleSi: cond, retardo: 3, transicion: 0.4 };
  const horaEl = { tipo: 'hora', formato: 'h:mm', x: 240, y: 240, ocultarSi: cond, retardo: 3, transicion: 0.4 };
  const m = new Motor({ fondo: { tipo: 'color', color: '#000' }, elementos: [fpsEl, horaEl] }, { simSensores: true, baseDir: RAIZ });
  await m.iniciar();
  clearInterval(m.timerSens);
  const [eF, eH] = m.diseno.elementos;
  let t = 10000;
  const linea = [];
  const avanzar = (seg, fps) => {
    for (let k = 0; k < seg * 20; k++) {
      m.datos.fps = fps;
      t += 50; m.tFrame = t;
      linea.push({ t, f: m.opacidadCondicional(eF, 0), h: m.opacidadCondicional(eH, 1) });
    }
  };
  avanzar(1, 0);
  assert.deepStrictEqual([linea.at(-1).f, linea.at(-1).h], [0, 1], 'sin juego: hora visible');
  const tJuego = t;
  avanzar(4, 144);
  assert.deepStrictEqual([linea.at(-1).f, linea.at(-1).h], [1, 0], 'con juego: FPS visible');
  const horaFuera = linea.find((x) => x.t > tJuego && x.h === 0).t - tJuego;
  const fpsDentro = linea.find((x) => x.t > tJuego && x.f === 1).t - tJuego;
  assert.ok(horaFuera <= 450, 'la hora se va enseguida (' + horaFuera + ' ms), ya no espera el retardo');
  assert.ok(fpsDentro >= horaFuera && fpsDentro <= 900, 'el FPS entra cuando la hora ya salio (' + fpsDentro + ' ms)');
  const tSale = t;
  avanzar(2, 0);
  assert.strictEqual(linea.at(-1).f, 1, 'el juego se cierra: el FPS se queda el retardo (evita parpadeos)');
  avanzar(3, 0);
  assert.deepStrictEqual([linea.at(-1).f, linea.at(-1).h], [0, 1], 'pasado el retardo, vuelve la hora');
  const horaVuelve = linea.find((x) => x.t > tSale && x.h > 0).t - tSale;
  assert.ok(horaVuelve >= 3000, 'la hora vuelve hasta que el FPS se fue (' + horaVuelve + ' ms)');
  const encimados = linea.filter((x) => x.f > 0 && x.h > 0);
  assert.strictEqual(encimados.length, 0, 'nunca visibles a la vez: ' + JSON.stringify(encimados.slice(0, 3)));
  // un parpadeo de 0 FPS dentro del juego no hace volver la hora
  avanzar(1, 144); avanzar(0.5, 0); avanzar(1, 144);
  assert.ok(linea.slice(-30).every((x) => x.h === 0), 'sin parpadeos');
  assert.strictEqual(formatearFecha('h:mm A', new Date(2026, 0, 1, 18, 5)), '6:05 PM');
  assert.strictEqual(formatearFecha('H:mm', new Date(2026, 0, 1, 8, 5)), '8:05');
  await m.cerrar();
});

test('fps: PresentMon mide el juego en primer plano e ignora navegadores y el escritorio', async () => {
  const { FpsPresentMon } = require('../fps');
  const archivoFrente = path.join(os.tmpdir(), 'zm-frente-' + process.pid);
  const frente = (pid) => fs.writeFileSync(archivoFrente, String(pid));
  frente(4242);
  const pm = new FpsPresentMon({
    comandoPM: [process.execPath, path.join(__dirname, 'falsos', 'presentmon-falso.js')],
    comandoFrente: [process.execPath, path.join(__dirname, 'falsos', 'frente-falso.js'), archivoFrente],
  });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    pm.iniciar();
    await espera(1600);
    let d = await pm.leer();
    assert.ok(d.fps > 125 && d.fps < 160, 'juego a 144 FPS, medido ' + d.fps);
    assert.strictEqual(d.fpsApp, 'Juego.exe');
    frente(777); // el usuario cambia a Chrome (60 FPS): no es un juego
    await espera(400);
    d = await pm.leer();
    assert.strictEqual(d.fps, 0, 'chrome esta excluido (0 = no hay juego, el driver no lo reemplaza)');
    assert.strictEqual(d.fpsApp, null);
    const chrome = d.fpsProcesos.find((x) => x.pid === 777);
    assert.ok(chrome && chrome.frente && !chrome.cuenta && chrome.fps > 50, 'la lista de procesos dice que chrome dibuja pero no cuenta: ' + JSON.stringify(d.fpsProcesos));
    assert.ok(d.fpsProcesos.find((x) => x.pid === 4242 && x.cuenta), 'el juego si cuenta');
    frente(1); // escritorio u otra app que no dibuja
    await espera(400);
    assert.strictEqual((await pm.leer()).fps, 0);
    frente(4242);
    await espera(400);
    assert.ok((await pm.leer()).fps > 125, 'vuelve al juego');
  } finally {
    pm.cerrar();
    fs.rmSync(archivoFrente, { force: true });
  }
  await espera(200);
  assert.match((await pm.leer()).fpsEstado, /^error/, 'cerrado: deja de medir y lo dice');
});

test('fps: sin PresentMon (sin administrador) se respetan las excepciones con el programa del frente', async () => {
  const { FpsPresentMon } = require('../fps');
  const { Combinado } = require('../sensores');
  const pm = new FpsPresentMon({});
  pm.vivo = false; pm.error = 'Access denied'; pm.frente = 777; pm.frenteExe = 'msedge.exe';
  const driver = { leer: async () => ({ fps: 60, gpuTemp: 50 }) }; // AMD cuenta el video de YouTube
  let d = await new Combinado([pm, driver]).leer();
  assert.strictEqual(d.fps, 0, 'navegador al frente: no hay juego aunque el driver diga 60');
  assert.match(d.fpsEstado, /^error: Access denied/);
  pm.frenteExe = 'eldenring.exe';
  d = await new Combinado([pm, driver]).leer();
  assert.strictEqual(d.fps, 60, 'un juego al frente: el driver sirve de respaldo');
  pm.frenteExe = '';
  assert.strictEqual((await pm.leer()).fps, null, 'sin saber que hay al frente: se deja al driver');
  pm.vivo = true; pm.filas = 0; pm.frenteExe = 'chrome.exe';
  assert.strictEqual((await pm.leer()).fps, 0, 'PresentMon vivo pero sin cuadros: igual respeta la excepcion');
});

test('fps: si PresentMon se cierra solo, se vuelve a abrir', async () => {
  const { FpsPresentMon } = require('../fps');
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const pm = new FpsPresentMon({ comandoPM: [process.execPath, '-e', 'process.exit(1)'], comandoFrente: [process.execPath, '-e', ''], reintentoMs: 50 });
  try {
    pm.iniciar();
    await espera(1500);
    assert.ok(pm.reintentos >= 3, 'reintentos: ' + pm.reintentos);
    await espera(1000);
    assert.strictEqual(pm.reintentos, 5, 'con un limite');
  } finally { pm.cerrar(); }
});

test('fps: excepciones del usuario (con o sin .exe, con ruta) y predeterminadas que se quitan', () => {
  const { FpsPresentMon, normalizarExe, EXCLUIDOS } = require('../fps');
  assert.strictEqual(normalizarExe('C:\\Program Files\\Image-Line\\FL64.EXE'), 'fl64.exe');
  assert.strictEqual(normalizarExe(' "MsEdge" '), 'msedge.exe');
  for (const x of ['msedge.exe', 'epicgameslauncher.exe', 'fl64.exe', 'chrome.exe']) assert.ok(EXCLUIDOS.includes(x), x + ' viene excluido');
  const pm = new FpsPresentMon({ excluir: ['MiLauncher', 'D:\\x\\Otro.EXE'], permitir: ['Chrome.exe'] });
  assert.ok(!pm.cuenta('MiLauncher.exe') && !pm.cuenta('otro.exe'), 'excepciones del usuario normalizadas');
  assert.ok(pm.cuenta('chrome.exe'), 'el usuario quito chrome de las predeterminadas');
  assert.ok(!pm.cuenta('MSEDGE.EXE') && pm.cuenta('eldenring.exe'));
  const lista = new FpsPresentMon({ modo: 'lista', solo: ['EldenRing'] });
  assert.ok(lista.cuenta('eldenring.exe') && !lista.cuenta('cs2.exe'));
});

test('fps: con PresentMon funcionando, el FPS del driver no se cuela (navegador excluido)', async () => {
  const { FpsPresentMon } = require('../fps');
  const pm = new FpsPresentMon({});
  pm.vivo = true; pm.frente = 777; pm.filas = 10;
  pm.porPid.set(777, { app: 'msedge.exe', cuadros: Array(60).fill(1000 / 60), ultimo: Date.now() });
  const driver = { leer: async () => ({ fps: 60, gpuTemp: 50 }) }; // AMD cuenta el video del navegador
  const { Combinado } = require('../sensores');
  const d = await new Combinado([pm, driver]).leer();
  assert.strictEqual(d.fps, 0, 'manda PresentMon');
  assert.strictEqual(d.gpuTemp, 50);
  const p = await pm.leer();
  assert.strictEqual(p.fps, 0);
  pm.filas = 0; // aun no llega ningun cuadro, pero el del frente es una excepcion: tampoco hay juego
  assert.strictEqual((await pm.leer()).fps, 0);
  pm.porPid.clear(); // aun no llega nada y no se sabe que hay al frente: se deja al driver
  assert.strictEqual((await pm.leer()).fps, null);
});

test('fps: si PresentMon falla (sin permisos), se usa el FPS del driver como respaldo', async () => {
  const { crearSensores } = require('../sensores');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'herramientas'));
  // un "PresentMon" que muere al instante como lo haria sin permisos de administrador
  fs.writeFileSync(path.join(dir, 'herramientas', 'PresentMon-9.9.9-x64.exe'), '');
  const s = await crearSensores({ origen: 'sim' }, false, dir);
  try {
    assert.ok(s.pm, 'detecta el .exe en herramientas');
    assert.match(s.nombre, /PresentMon/);
    await new Promise((r) => setTimeout(r, 500));
    assert.strictEqual(s.pm.vivo, false);
    const d = await s.prov.leer();
    assert.strictEqual(typeof d.fps, 'number', 'el respaldo sigue dando FPS');
  } finally {
    s.prov.cerrar();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sensores: mapa del diseno panel-gris con los datos reales (ventiladores = Fan #2, bomba = Fan #6)', async () => {
  const { buscarPorNombre } = require('../sensores');
  const todos = fs.readFileSync(path.join(__dirname, 'lhm-ejemplo.txt'), 'utf8').split('\n').filter(Boolean)
    .map((l) => { const [n, v] = l.split(' = '); return { n: n.toLowerCase(), v: parseFloat(v) }; });
  const mapa = JSON.parse(fs.readFileSync(path.join(RAIZ, 'disenos', 'panel-gris.json'), 'utf8')).sensores.mapa;
  assert.strictEqual(buscarPorNombre(todos, mapa.cpuFan).v, 874);
  assert.strictEqual(buscarPorNombre(todos, mapa.pumpFan).v, 1654);
  // "Controls > Fan #2" (% de control) no debe confundirse con las RPM
  assert.strictEqual(buscarPorNombre(todos, 'Fans > Fan #2').n, 'asus rog strix b550-f gaming > nuvoton nct6798d > fans > fan #2');
});

test('motor: forma con esquina distinta por esquina, cristal (desenfoque) y linea', async () => {
  const { createCanvas: cc, loadImage: li } = require('@napi-rs/canvas');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  fs.mkdirSync(path.join(dir, 'media'));
  const fondo = cc(480, 480), fx = fondo.getContext('2d');
  fx.fillStyle = '#ff0000'; fx.fillRect(0, 0, 240, 480); fx.fillStyle = '#0000ff'; fx.fillRect(240, 0, 240, 480);
  fs.writeFileSync(path.join(dir, 'media', 'f.png'), fondo.toBuffer('image/png'));
  const f = path.join(dir, 'disenos', 'd.json');
  fs.writeFileSync(f, JSON.stringify({ calidad: 100, fondo: { tipo: 'imagen', ruta: 'media/f.png', ajuste: 'estirar' }, elementos: [
    // sup-izq corte, sup-der redonda, inf-der corte, inf-izq recta
    { tipo: 'forma', x: 20, y: 20, ancho: 160, alto: 160, esquinas: [{ tipo: 'corte', tam: 40 }, { tipo: 'redonda', tam: 40 }, { tipo: 'corte', tam: 40 }, { tipo: 'recta' }], relleno: '#00ff00' },
    { tipo: 'forma', x: 190, y: 300, ancho: 100, alto: 100, desenfoque: 20 }, // cristal sobre la frontera rojo/azul
    { tipo: 'linea', x1: 300, y1: 20, x2: 460, y2: 20, color: '#ffffff', ancho: 6 },
  ] }));
  const m = new Motor(f, { simSensores: true });
  await m.iniciar();
  const img = await li(m.renderJPEG());
  await m.cerrar();
  const c = cc(480, 480).getContext('2d');
  c.drawImage(img, 0, 0);
  const px = (x, y) => [...c.getImageData(x, y, 1, 1).data].slice(0, 3);
  const verde = (p) => p[1] > 200 && p[0] < 60;
  assert.ok(verde(px(100, 100)), 'centro relleno');
  assert.ok(!verde(px(24, 24)), 'esquina sup-izq cortada');
  assert.ok(!verde(px(176, 24)), 'esquina sup-der redondeada');
  assert.ok(!verde(px(176, 176)), 'esquina inf-der cortada');
  assert.ok(verde(px(23, 177)), 'esquina inf-izq recta');
  const borde = px(240, 350);
  assert.ok(borde[0] > 60 && borde[2] > 60, 'el cristal mezcla rojo y azul en la frontera: ' + borde);
  const fuera = px(240, 250);
  assert.ok(Math.abs(fuera[0] - fuera[2]) > 100, 'fuera del panel no se desenfoca: ' + fuera);
  assert.ok(px(380, 20)[1] > 200, 'linea blanca');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('particulas: los 4 estilos animan con el tiempo y son reproducibles con la misma semilla', () => {
  const { Sistema } = require('../particulas');
  const { createCanvas: cc } = require('@napi-rs/canvas');
  for (const estilo of ['constelacion', 'brasas', 'geometria', 'ondas']) {
    const huella = (seg) => {
      const s = new Sistema({ estilo, semilla: 42 }, 480, 480);
      const c = cc(480, 480), x = c.getContext('2d');
      for (let i = 0; i < seg * 24; i++) s.avanzar(1 / 24);
      x.fillStyle = '#000'; x.fillRect(0, 0, 480, 480); s.dibujar(x);
      return require('crypto').createHash('md5').update(c.toBuffer('image/png')).digest('hex');
    };
    assert.strictEqual(huella(1), huella(1), estilo + ': misma semilla, mismo resultado');
    assert.notStrictEqual(huella(1), huella(2), estilo + ': cambia con el tiempo');
  }
});

test('modo juego: con un juego baja a 4 fps, congela video y animaciones; "ahorro": false lo desactiva', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  const f = path.join(dir, 'disenos', 'd.json');
  const falsa = (lista) => ({ iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async (j) => { lista.push(j); }, cerrar: async () => {} });
  const correr = async (diseno, juego) => {
    fs.writeFileSync(f, JSON.stringify(diseno));
    const m = new Motor(f, { simSensores: true, simJuego: juego });
    await m.iniciar();
    m.datos.fps = juego ? 144 : 0;
    const jpegs = [];
    const st = await m.ejecutar(falsa(jpegs), { segundos: 2, recargar: false });
    await m.cerrar();
    const distintos = new Set(jpegs.slice(1).map((j) => require('crypto').createHash('md5').update(j).digest('hex'))).size;
    return { fps: st.frames / st.segundos, distintos };
  };
  const base = { calidad: 80, fps: 24, fpsEstatico: 24, fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'particulas', estilo: 'constelacion' }] };
  const normal = await correr(base, false);
  assert.ok(normal.fps > 20, 'sin juego: 24 fps, midio ' + normal.fps.toFixed(1));
  assert.ok(normal.distintos > 30, 'sin juego: la animacion avanza');
  const juego = await correr(base, true);
  assert.ok(juego.fps < 6, 'con juego: ~4 fps, midio ' + juego.fps.toFixed(1));
  assert.ok(juego.distintos <= 1, 'con juego: animacion congelada (' + juego.distintos + ' cuadros distintos)');
  const sinAhorro = await correr({ ...base, modoJuego: { ahorro: false } }, true);
  assert.ok(sinAhorro.fps > 20 && sinAhorro.distintos > 30, 'con "ahorro": false sigue a 24 fps animando');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('usb: espera si MasterCenter lo ocupa, sobrevive a la suspension y reconecta repitiendo el arranque', async () => {
  const { UsbFalso } = require('./falsos/usb-falso');
  const { ConexionLCD } = require('../usb');
  const u = new UsbFalso();
  u.ocupado = true; // MasterCenter abierto al iniciar
  const lcd = new ConexionLCD({ usbLib: u, reintentoMs: 150, timeoutMs: 200 });
  const estados = [];
  lcd.on('estado', (e, m) => estados.push(e + (m ? ':' + m : '')));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  const f = path.join(dir, 'disenos', 'd.json');
  fs.writeFileSync(f, JSON.stringify({ calidad: 50, fps: 24, fpsEstatico: 24, fondo: { tipo: 'color', color: '#123' }, elementos: [{ tipo: 'particulas', estilo: 'ondas' }] }));
  const m = new Motor(f, { simSensores: true });
  await m.iniciar();
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const corrida = m.ejecutar(lcd, { segundos: 3.2, recargar: false });
  await espera(400);
  assert.strictEqual(u.frames(), 0, 'ocupado: no envia nada');
  assert.ok(estados.some((e) => e.startsWith('esperando:ocupado')), estados.join(' | '));
  u.ocupado = false; // se cierra MasterCenter
  await espera(500);
  assert.ok(lcd.listo, 'conecta solo');
  const antes = u.frames();
  assert.ok(antes > 3, 'envia frames');
  u.colgado = true; u.presente = false; // la PC se suspende
  await espera(700);
  assert.strictEqual(lcd.estado, 'reconectando');
  const durante = u.frames();
  u.colgado = false; u.presente = true; // la PC despierta
  await espera(900);
  assert.ok(lcd.listo, 'reconecta solo: ' + estados.join(' | '));
  const st = await corrida; // el motor nunca se detuvo
  assert.ok(u.frames() > durante + 5, 'vuelve a enviar frames');
  assert.strictEqual(u.comandos(0x05), 2, 'repite el arranque (05 01) al reconectar');
  assert.strictEqual(u.comandos(0x04), 2, 'y el brillo/angulo');
  assert.ok(st.segundos > 3, 'la corrida termino normalmente');
  await lcd.cerrar();
  await m.cerrar();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('usb: cerrar mientras se envia un cuadro no se reporta como falla ni deja el cuadro a medias', async () => {
  const { UsbFalso } = require('./falsos/usb-falso');
  const { ConexionLCD } = require('../usb');
  const u = new UsbFalso();
  const lcd = new ConexionLCD({ usbLib: u, reintentoMs: 150, timeoutMs: 200 });
  const estados = [];
  lcd.on('estado', (e, m) => estados.push(e + (m ? ':' + m : '')));
  await lcd.iniciar(0, 100);
  assert.ok(lcd.listo);
  const jpeg = Buffer.alloc(60000, 7);
  for (let k = 0; k < 5; k++) {
    const envio = lcd.enviarFrame(jpeg);
    const cierre = lcd.cerrar(); // como al guardar ajustes: el motor se reinicia en pleno envio
    assert.strictEqual(await envio, true, 'el cuadro en curso termina');
    await cierre;
    assert.ok(!estados.some((e) => e.startsWith('reconectando')), estados.join(' | '));
    assert.strictEqual(lcd.estado, 'cerrado');
    await lcd.iniciar(0, 100);
  }
  assert.strictEqual(await (async () => { await lcd.cerrar(); return lcd.enviarFrame(jpeg); })(), false, 'cerrado no envia');
});

test('motor 1.0: diseno en memoria, cambios sin reiniciar el video, version y medidas de elementos', async () => {
  const { normalizarDiseno, VERSION_DISENO } = require('../motor');
  assert.strictEqual(normalizarDiseno({}).version, VERSION_DISENO, 'un diseno sin version es de la version 1');
  assert.strictEqual(normalizarDiseno({ angulo: 45, brillo: 300 }).angulo, 0);
  assert.strictEqual(normalizarDiseno({ brillo: 300 }).brillo, 100);
  const diseno = {
    fps: 'auto', fondo: { tipo: 'video', ruta: 'media/demo.mp4' },
    elementos: [
      { id: 'b', tipo: 'barra', metrica: 'ramUsage', x: 20, y: 400, ancho: 200, alto: 10 },
      { tipo: 'arco', metrica: 'cpuUsage', x: 100, y: 100, radio: 60, grosor: 12 },
      { tipo: 'texto', texto: 'HOLA', x: 240, y: 240, tam: 40, fuente: 'Saira-Bold' },
      { tipo: 'valor', metrica: 'cpuTemp', sufijo: '°C', x: 300, y: 300, tam: 30, alinear: 'right', fuente: 'Saira-Bold' },
    ],
  };
  const m = new Motor(diseno, { simSensores: true, baseDir: RAIZ });
  await m.iniciar();
  diseno.elementos[0].x = 999; // la app sigue editando su objeto: el motor tiene su propia copia
  assert.strictEqual(m.diseno.elementos[0].x, 20);
  const lector = m.lector;
  assert.ok(lector, 'fondo de video cargado');
  await m.setDiseno({ ...diseno, elementos: [{ ...diseno.elementos[0], x: 30 }, ...diseno.elementos.slice(1)] });
  assert.strictEqual(m.lector, lector, 'mover un elemento NO reinicia el video');
  assert.strictEqual(m.diseno.elementos[0].x, 30);
  await m.setDiseno({ ...diseno, fondo: { tipo: 'color', color: '#222' } });
  assert.strictEqual(m.lector, null, 'cambiar el fondo si lo reemplaza');
  m.renderJPEG();
  const l = m.limites();
  assert.deepStrictEqual(l[0], { indice: 0, id: 'b', tipo: 'barra', activo: true, visible: true, x: 999, y: 400, ancho: 200, alto: 10 });
  assert.deepStrictEqual([l[1].x, l[1].y, l[1].ancho, l[1].alto], [34, 34, 132, 132], 'arco: centro ± (radio + grosor/2)');
  assert.ok(l[2].ancho > 60 && Math.abs(l[2].x + l[2].ancho / 2 - 240) < 0.2, 'texto centrado en x=240');
  assert.ok(l[2].y < 240 && l[2].y > 200 && l[2].alto > 20, 'texto: sube desde la linea base');
  assert.ok(Math.abs(l[3].x + l[3].ancho - 300) < 0.2, 'valor alineado a la derecha termina en x=300');
  // datos externos (p. ej. audio en el futuro) se usan como cualquier metrica
  m.setDatosExternos({ audioGraves: 73 });
  assert.strictEqual(m.dato({ metrica: 'audioGraves' }), 73);
  // fondo externo: la app manda pixeles RGBA
  await m.setDiseno({ fondo: { tipo: 'externo' }, fps: 24, elementos: [] });
  const rgba = Buffer.alloc(480 * 480 * 4);
  for (let p = 0; p < rgba.length; p += 4) { rgba[p] = 250; rgba[p + 3] = 255; }
  m.setCuadroExterno(rgba);
  const { loadImage: li, createCanvas: cc } = require('@napi-rs/canvas');
  const c = cc(1, 1).getContext('2d');
  c.drawImage(await li(m.renderJPEG()), 240, 240, 1, 1, 0, 0, 1, 1);
  assert.ok(c.getImageData(0, 0, 1, 1).data[0] > 230, 'se ve el cuadro externo (rojo)');
  assert.throws(() => m.setCuadroExterno(Buffer.alloc(10)), /480x480/);
  await m.cerrar();
});

test('servicio: el motor corre en otro proceso y la app lo controla por mensajes', async () => {
  const { ClienteMotor } = require('../cliente');
  const cli = new ClienteMotor({ env: { ZMATRIX_USB_MODULO: path.join(__dirname, 'falsos', 'usb-falso.js') } });
  const estados = [];
  const cuadros = [];
  const stats = [];
  cli.on('estado', (e) => estados.push(e));
  cli.on('cuadro', (j) => cuadros.push(j));
  cli.on('stats', (s) => stats.push(s));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    const diseno = { fps: 24, fpsEstatico: 24, brillo: 100, fondo: { tipo: 'color', color: '#101418' },
      elementos: [{ tipo: 'particulas', estilo: 'constelacion' }, { id: 'reloj', tipo: 'hora', formato: 'h:mm', x: 240, y: 260, tam: 80, fuente: 'Saira-Bold' }] };
    const info = await cli.iniciar(diseno, { baseDir: RAIZ, sim: true, previaFps: 10 });
    assert.ok(info.version);
    await espera(1500);
    assert.ok(estados.includes('conectado'), 'conecta con el LCD (simulado): ' + estados.join(','));
    assert.ok(cuadros.length >= 8 && cuadros.length <= 20, 'vista previa a ~10 fps: ' + cuadros.length);
    assert.strictEqual(cuadros[0][0], 0xff, 'los cuadros son JPEG');
    assert.ok(stats.length >= 1 && stats[stats.length - 1].fps > 18, 'stats: ' + JSON.stringify(stats[stats.length - 1]));
    cli.diseno({ ...diseno, brillo: 40, angulo: 90 });
    await espera(300);
    const l = await cli.estadoLcd();
    assert.deepStrictEqual([l.estado, l.brillo, l.angulo], ['conectado', 40, 90], 'brillo y angulo llegan al LCD');
    const cajas = await cli.limites();
    assert.strictEqual(cajas.find((c) => c.id === 'reloj').tipo, 'hora');
    cli.lcd(false); // liberar el LCD (vuelve a su logo); la vista previa sigue
    await espera(400);
    assert.strictEqual((await cli.estadoLcd()).estado, 'cerrado');
    const n = cuadros.length;
    await espera(500);
    assert.ok(cuadros.length > n, 'la vista previa sigue sin LCD');
  } finally {
    await cli.detener();
  }
  assert.strictEqual(cli.proc.exitCode, 0, 'el servicio termina limpio');
});

test('fps reciente: tras una pausa sin LCD (suspension) el contador muestra los fps reales, no el promedio', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  fs.mkdirSync(path.join(dir, 'disenos'));
  const f = path.join(dir, 'disenos', 'd.json');
  fs.writeFileSync(f, JSON.stringify({ calidad: 40, fps: 24, fpsEstatico: 24, fondo: { tipo: 'color', color: '#000' }, elementos: [] }));
  const m = new Motor(f, { simSensores: true });
  await m.iniciar();
  const t0 = Date.now();
  const salida = { get listo() { return Date.now() - t0 > 1500; }, iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async () => true };
  const st = await m.ejecutar(salida, { segundos: 3, recargar: false });
  await m.cerrar();
  assert.ok(st.frames / st.segundos < 16, 'el promedio incluye la pausa: ' + (st.frames / st.segundos).toFixed(1));
  assert.ok(st.fpsReciente > 21, 'el reciente muestra los 24 fps reales: ' + st.fpsReciente.toFixed(1));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LibreHardwareMonitor: ajusta su .config sin borrar opciones y se inicia solo si no esta abierto', async () => {
  const { ajustarConfig, asegurarLHM } = require('../lhm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-'));
  const cfg = path.join(dir, 'LibreHardwareMonitor.config');
  fs.writeFileSync(cfg, '<?xml version="1.0" encoding="utf-8"?>\n<configuration>\n  <appSettings>\n    <add key="mainForm.Width" value="440" />\n    <add key="runWebServerMenuItem" value="false" />\n  </appSettings>\n</configuration>\n');
  const xml = ajustarConfig(cfg);
  assert.match(xml, /key="mainForm\.Width" value="440"/, 'respeta las opciones del usuario');
  assert.match(xml, /key="runWebServerMenuItem" value="true"/, 'activa el servidor web');
  for (const k of ['startMinMenuItem', 'minTrayMenuItem', 'minCloseMenuItem']) assert.match(xml, new RegExp(`key="${k}" value="true"`));
  assert.strictEqual((xml.match(/runWebServerMenuItem/g) || []).length, 1, 'sin claves repetidas');
  const nuevo = path.join(dir, 'nuevo.config');
  assert.match(ajustarConfig(nuevo), /<appSettings>[\s\S]*startMinMenuItem[\s\S]*<\/appSettings>/, 'crea el archivo si no existe');

  assert.strictEqual((await asegurarLHM({ baseDir: dir, url: 'http://127.0.0.1:1/data.json' })).estado, 'no-encontrado');
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const url = `http://127.0.0.1:${puerto}/data.json`;
  const r = await asegurarLHM({ url, comando: [process.execPath, path.join(__dirname, 'falsos', 'lhm-falso.js'), String(puerto)], esperaMs: 8000 });
  try {
    assert.strictEqual(r.estado, 'iniciado');
    assert.strictEqual((await asegurarLHM({ url })).estado, 'ya-corria', 'si ya corre, no abre otro');
    const { crearSensores } = require('../sensores');
    const s = await crearSensores({ origen: 'auto', lhmUrl: url }, false, dir);
    assert.strictEqual((await s.prov.leer()).cpuTemp, 61);
    s.prov.cerrar();
  } finally {
    r.proc.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('LHM: si no responde al arrancar se reintenta solo, sin reiniciar Zmatrix (PawnIO recien instalado)', async () => {
  const { crearSensores } = require('../sensores');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-reint-'));
  const marca = path.join(dir, 'ya-fallo');
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const url = `http://127.0.0.1:${puerto}/data.json`;
  // la primera vez "LHM" se cierra sin responder; la segunda arranca bien
  const guion = `const fs=require('fs');if(!fs.existsSync(${JSON.stringify(marca)})){fs.writeFileSync(${JSON.stringify(marca)},'1');process.exit(1)}process.argv[2]=${JSON.stringify(String(puerto))};require(${JSON.stringify(path.join(__dirname, 'falsos', 'lhm-falso.js'))})`;
  const w = console.warn; console.warn = () => {};
  let s;
  try {
    s = await crearSensores({ origen: 'auto', lhmUrl: url, lhm: { modo: 'app', comando: [process.execPath, '-e', guion], reintentoMs: 500 }, fps: { origen: 'driver' } }, false, dir);
  } finally { console.warn = w; }
  try {
    assert.match(s.nombre, /se reintenta/);
    assert.strictEqual((await s.prov.leer()).cpuTemp ?? null, null, 'al principio sin temperaturas');
    let t = null;
    for (let i = 0; i < 40 && t == null; i++) { await new Promise((r) => setTimeout(r, 250)); t = (await s.prov.leer()).cpuTemp; }
    assert.strictEqual(t, 61, 'cuando LHM responde, sus temperaturas entran solas');
  } finally {
    s.prov.cerrar();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('musica: los 4 estilos dibujan, reaccionan al audio, miden su caja y la metrica cae a 0 sin audio', async () => {
  const { Motor } = require('../motor');
  const audio = () => ({ bandas: Array.from({ length: 64 }, (_, k) => (k < 8 ? 0.9 : 0.3)), onda: Array.from({ length: 256 }, (_, k) => Math.sin(k / 8)), nivel: 0.7, silencio: false });
  const brillo = (m) => { const d = m.ctx.getImageData(0, 0, 480, 480).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s; };
  for (const estilo of ['barras', 'onda', 'circular', 'tunel']) {
    const el = { tipo: 'musica', estilo, x: estilo === 'circular' ? 240 : 40, y: estilo === 'circular' ? 240 : 150, ancho: 400, alto: 160 };
    const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000000' }, elementos: [el] }, { simSensores: true });
    await m.iniciar();
    try {
      assert.strictEqual(m.fpsObjetivo(), 30, 'con musica: 30 fps');
      m.dibujarFrame(); await new Promise((r) => setTimeout(r, 40)); m.dibujarFrame();
      const quieto = brillo(m);
      for (let k = 0; k < 8; k++) { m.setAudio(audio()); await new Promise((r) => setTimeout(r, 35)); m.dibujarFrame(); }
      assert.ok(brillo(m) > quieto * 1.5, `${estilo}: con audio se enciende mas que en silencio`);
      assert.ok(m.nivelMusica() > 0, 'metrica musica > 0 con audio');
      const l = m.limites()[0];
      if (estilo === 'circular') assert.deepStrictEqual([l.x, l.y, l.ancho, l.alto], [240 - 150, 240 - 150, 300, 300]);
      else assert.deepStrictEqual([l.x, l.y], [estilo === 'tunel' ? 40 : 40, 150]);
      m.setAudio({ ...audio(), silencio: true });
      assert.strictEqual(m.nivelMusica(), 0, 'silencio: 0');
      m.audio.recibido -= 2000;
      assert.strictEqual(m.audioActual(), null, 'si deja de llegar audio, cuenta como silencio');
      assert.ok(m.sprite(0).png.length > 100, 'recorte para arrastrar');
    } finally { await m.cerrar(); }
  }
});

test('LibreHardwareMonitor: encuentra su icono de la bandeja en el registro de Windows 11', () => {
  const { entradasLHM } = require('../lhm');
  const salida = [
    'HKEY_CURRENT_USER\\Control Panel\\NotifyIconSettings\\1234567890123',
    '    ExecutablePath    REG_SZ    {6D809377-6AF0-444B-8957-A3773F02200E}\\Steam\\steam.exe',
    '    IsPromoted    REG_DWORD    0x1',
    '',
    'HKEY_CURRENT_USER\\Control Panel\\NotifyIconSettings\\9876543210987',
    '    ExecutablePath    REG_SZ    F:\\zmatriz_studio\\zmatrix-engine\\herramientas\\LibreHardwareMonitor\\LibreHardwareMonitor.exe',
    '    InitialTooltip    REG_SZ    LibreHardwareMonitor',
    '    IsPromoted    REG_DWORD    0x1',
    '',
    'HKEY_CURRENT_USER\\Control Panel\\NotifyIconSettings\\5555',
    '    ExecutablePath    REG_SZ    C:\\otra\\LibreHardwareMonitor.exe',
  ].join('\r\n');
  const r = entradasLHM(salida);
  assert.strictEqual(r.length, 2, 'solo las de LibreHardwareMonitor.exe');
  assert.strictEqual(r[0].clave, 'HKEY_CURRENT_USER\\Control Panel\\NotifyIconSettings\\9876543210987');
  assert.strictEqual(r[0].promovido, true);
  assert.strictEqual(r[1].promovido, null, 'sin IsPromoted: tambien se oculta');
});

test('FPS: modo pantalla completa y modo lista', async () => {
  const { FpsPresentMon } = require('../fps');
  const archivoFrente = path.join(os.tmpdir(), 'zm-frente2-' + process.pid);
  const frente = (txt) => fs.writeFileSync(archivoFrente, txt);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const crear = (opc) => new FpsPresentMon({
    comandoPM: [process.execPath, path.join(__dirname, 'falsos', 'presentmon-falso.js')],
    comandoFrente: [process.execPath, path.join(__dirname, 'falsos', 'frente-falso.js'), archivoFrente], ...opc,
  });
  // solo pantalla completa: en ventana no cuenta
  frente('4242,0');
  let pm = crear({ modo: 'pantalla' });
  try {
    pm.iniciar(); await espera(1600);
    assert.strictEqual((await pm.leer()).fps, 0, 'el juego en ventana no cuenta');
    frente('4242,1'); await espera(400);
    assert.ok((await pm.leer()).fps > 125, 'a pantalla completa si');
  } finally { pm.cerrar(); }
  // lista: solo los juegos elegidos (aunque Chrome no este excluido aqui, no esta en la lista)
  frente('4242,0');
  pm = crear({ modo: 'lista', solo: ['otro.exe'] });
  try {
    pm.iniciar(); await espera(1600);
    assert.strictEqual((await pm.leer()).fps, 0, 'Juego.exe no esta en la lista');
  } finally { pm.cerrar(); }
  pm = crear({ modo: 'lista', solo: ['JUEGO.EXE'] });
  try {
    pm.iniciar(); await espera(1600);
    assert.ok((await pm.leer()).fps > 125, 'en la lista (sin importar mayusculas) y en ventana: cuenta');
  } finally { pm.cerrar(); fs.rmSync(archivoFrente, { force: true }); }
});

test('iconos: dibujan, se miden centrados y el ventilador gira mas rapido con mas RPM', async () => {
  const { LISTA_ICONOS } = require('../iconos');
  const m = new Motor({ fps: 24, fondo: { tipo: 'color', color: '#000000' }, elementos: LISTA_ICONOS.map(([n], k) => ({ tipo: 'icono', icono: n, x: 40 + (k % 5) * 90, y: 60 + Math.floor(k / 5) * 100, tam: 60 })) }, { simSensores: true });
  await m.iniciar();
  try {
    m.dibujarFrame();
    const l = m.limites();
    assert.strictEqual(l.length, LISTA_ICONOS.length);
    assert.deepStrictEqual([l[0].x, l[0].y, l[0].ancho, l[0].alto], [10, 30, 60, 60]);
    // cada icono pinta algo dentro de su caja
    for (const c of l) {
      const d = m.ctx.getImageData(c.x, c.y, c.ancho, c.alto).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) n++;
      assert.ok(n > 40, 'el icono ' + c.indice + ' se dibuja');
    }
  } finally { await m.cerrar(); }
  // giro proporcional al dato
  const giro = async (rpm) => {
    const mm = new Motor({ fps: 24, fondo: { tipo: 'color', color: '#000000' }, elementos: [{ tipo: 'icono', icono: 'ventilador', animacion: 'girar', metrica: 'cpuFan', min: 0, max: 2000, velocidad: 1 }] }, { simSensores: true });
    await mm.iniciar();
    try {
      mm.datos.cpuFan = rpm; mm.dato = () => rpm;
      mm.dtAnim = 0.1; mm.dibujarElemento(mm.diseno.elementos[0], 0);
      return mm.estIconos.values().next().value.angulo;
    } finally { await mm.cerrar(); }
  };
  const lento = await giro(500), rapido = await giro(1500);
  assert.ok(rapido > lento * 2.5 && lento > 0, `gira mas rapido con mas RPM (${lento.toFixed(3)} vs ${rapido.toFixed(3)})`);
});

test('visualizaciones y particulas nuevas: dibujan sin errores y rapido', async () => {
  const audio = () => ({ bandas: Array.from({ length: 64 }, (_, k) => (k < 8 ? 0.9 : 0.4)), onda: Array.from({ length: 256 }, (_, k) => Math.sin(k / 8)), nivel: 0.7, silencio: false });
  const casos = [...['montanas', 'synthwave', 'puntos', 'plasma', 'aurora', 'led', 'fuego', 'anillos', 'espiral'].map((estilo) => ({ tipo: 'musica', estilo })),
    ...['lluvia', 'luciernagas', 'humo', 'galaxia', 'circuito', 'hexagonos', 'estrellas', 'matrix', 'burbujas', 'nieve'].map((estilo) => ({ tipo: 'particulas', estilo }))];
  for (const el of casos) {
    const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000000' }, elementos: [el] }, { simSensores: true });
    await m.iniciar();
    try {
      for (let k = 0; k < 12; k++) { m.setAudio(audio()); m.dtAnim = 0.033; m.dibujarElemento(m.diseno.elementos[0], 0); }
      const t = performance.now();
      for (let k = 0; k < 10; k++) m.dibujarFrame();
      const ms = (performance.now() - t) / 10;
      assert.ok(ms < 150, `${el.tipo} ${el.estilo}: ${ms.toFixed(1)} ms por cuadro`);
      const d = m.ctx.getImageData(0, 0, 480, 480).data;
      let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++;
      assert.ok(n > 30, `${el.tipo} ${el.estilo}: dibuja algo`);
    } finally { await m.cerrar(); }
  }
});

test('sensores LHM: bomba y ventilador de CPU en placas sin nombres ("Fan #N")', async () => {
  const http = require('http');
  const { crearSensores } = require('../sensores');
  const fan = (n, v) => ({ Text: 'Fan #' + n, Value: v + ' RPM', Children: [] });
  const arbol = { Text: 'Sensor', Children: [{ Text: 'PC', Children: [{ Text: 'ASUS ROG STRIX B550-F GAMING', ImageURL: 'images_icon/mainboard.png', Children: [{ Text: 'Nuvoton NCT6798D', ImageURL: 'images_icon/chip.png', Children: [
    { Text: 'Fans', Children: [fan(1, 0), fan(2, 828), fan(3, 0), fan(4, 0), fan(5, 0), fan(6, 2650), fan(7, 0)] }] }] }] }] };
  const srv = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(arbol)); });
  await new Promise((ok) => srv.listen(0, ok));
  try {
    const s = await crearSensores({ origen: 'lhm', lhmUrl: `http://127.0.0.1:${srv.address().port}/data.json`, lhm: { iniciar: false } });
    const d = await s.prov.leer();
    assert.strictEqual(d.cpuFan, 828);
    assert.strictEqual(d.pumpFan, 2650);
    // a mano gana lo elegido en Ajustes
    const s2 = await crearSensores({ origen: 'lhm', lhmUrl: `http://127.0.0.1:${srv.address().port}/data.json`, lhm: { iniciar: false }, mapa: { pumpFan: 'asus rog strix b550-f gaming > nuvoton nct6798d > fans > fan #4' } });
    assert.strictEqual((await s2.prov.leer()).pumpFan, 0);
    s.prov.cerrar(); s2.prov.cerrar(); if (s.pm) s.pm.cerrar?.(); if (s2.pm) s2.pm.cerrar?.();
  } finally { srv.close(); }
});

test('icono USB: la tarea corre como SYSTEM, al encender Windows, y solo toca 38C1:000A', () => {
  const { xmlTarea } = require('../iconousb');
  const x = xmlTarea();
  assert.match(x, /<UserId>S-1-5-18<\/UserId>/);
  assert.match(x, /<BootTrigger>/);
  assert.ok(!/LogonTrigger|TimeTrigger|CalendarTrigger/.test(x), 'no corre periodicamente');
  assert.match(x, /iconousb\.ps1/);
  const ps = fs.readFileSync(path.join(RAIZ, 'herramientas', 'iconousb.ps1'), 'utf8');
  assert.match(ps, /VID_38C1&PID_000A\*/);
  assert.ok(!/[^\x00-\x7F]/.test(ps), 'el script es ASCII (PowerShell 5 lo lee bien sin BOM)');
  assert.ok(!/Remove-Item -LiteralPath \$k|Remove-ItemProperty/.test(ps), 'no borra claves del registro');
});

test('ahorro de CPU: la capa fija se ve identica y los cuadros repetidos reusan el JPEG', async () => {
  for (const nombre of ['reloj-oro', 'gamer-velocimetro', 'panel-lista']) {
    const m = new Motor(path.join(RAIZ, 'disenos', nombre + '.json'), { simSensores: true });
    await m.iniciar();
    try {
      for (let k = 0; k < 5; k++) m.renderJPEG();
      assert.ok(m.cuantosFijos() > 0, nombre + ': tiene capa fija');
      const a = Buffer.from(m.canvas.data());
      m.diseno.cacheFija = false; m.calcFija = null;
      m.dibujarFrame({ redibujo: true });
      assert.ok(a.equals(m.canvas.data()), nombre + ': con y sin capa fija se ve igual');
    } finally { await m.cerrar(); }
  }
  const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#101010' }, elementos: [{ tipo: 'texto', texto: 'HOLA', x: 240, y: 250, tam: 60 }, { tipo: 'forma', x: 40, y: 40, ancho: 100, alto: 60, relleno: '#335', desenfoque: 8 }] }, { simSensores: true });
  await m.iniciar();
  try {
    const j1 = m.renderJPEG(), j2 = m.renderJPEG();
    assert.strictEqual(j1, j2, 'un cuadro igual al anterior no se vuelve a comprimir');
    assert.strictEqual(m.reusados, 1);
    await m.setDiseno({ fps: 'auto', fondo: { tipo: 'color', color: '#101010' }, elementos: [{ tipo: 'texto', texto: 'ADIOS', x: 240, y: 250, tam: 60 }] });
    assert.notStrictEqual(m.renderJPEG(), j1, 'al cambiar el diseno se comprime de nuevo');
  } finally { await m.cerrar(); }
});

test('grafica, cancion y portada: se dibujan; el avance de la cancion es una metrica', async () => {
  const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000000' }, elementos: [
    { tipo: 'grafica', metrica: 'cpuUsage', x: 20, y: 20, ancho: 440, alto: 120, estilo: 'area', color: '#C6FF3D', colorFondo: 'rgba(255,255,255,0.05)', rejilla: true },
    { tipo: 'grafica', metrica: 'cpuTemp', x: 20, y: 150, ancho: 440, alto: 60, estilo: 'barras', color: ['#ff0000', '#ffff00'] },
    { tipo: 'portada', x: 100, y: 320, tam: 120 },
    { tipo: 'cancion', formato: '{titulo} - {artista}', x: 300, y: 300, tam: 28, ancho: 150, alinear: 'center' },
    { tipo: 'barra', metrica: 'cancionProgreso', x: 180, y: 330, ancho: 240, alto: 6, color: '#ffffff', suave: 0 },
  ] }, { simSensores: true });
  await m.iniciar();
  try {
    assert.ok(m.medios, 'el lector de la cancion arranca porque el diseno la usa');
    m.registrarHistorial();
    assert.ok(m.historial.get('cpuUsage').length > 60, 'la grafica tiene historial');
    await new Promise((r) => setTimeout(r, 200)); // la portada se decodifica aparte
    m.dibujarFrame();
    await new Promise((r) => setTimeout(r, 100));
    m.dibujarFrame();
    const brillo = (x, y, w, h) => { const d = m.ctx.getImageData(x, y, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) n++; return n; };
    assert.ok(brillo(20, 20, 440, 120) > 500, 'la grafica de area se ve');
    assert.ok(brillo(40, 260, 120, 120) > 3000, 'la portada se ve');
    assert.ok(m.hayMarquesina, 'el titulo largo se desplaza dentro de su ancho');
    assert.strictEqual(m.fpsObjetivo(), 24, 'con marquesina sube a 24 fps');
    const p = m.dato({ metrica: 'cancionProgreso' });
    assert.ok(p > 0 && p < 100, 'avance de la cancion: ' + p);
    const l = m.limites();
    assert.deepStrictEqual([l[0].x, l[0].y, l[0].ancho, l[0].alto], [20, 20, 440, 120]);
    assert.deepStrictEqual([l[3].x, l[3].ancho], [225, 150]);
    await m.setDiseno({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'texto', texto: 'x', x: 10, y: 10 }] });
    assert.ok(!m.medios, 'sin elementos de cancion el lector se apaga');
  } finally { await m.cerrar(); }
  const { formatearCancion } = require('../medios');
  assert.strictEqual(formatearCancion('{titulo} - {artista}', { titulo: 'Uno', artista: '' }), 'Uno');
  assert.strictEqual(formatearCancion('{app}', { app: 'Spotify.exe' }), 'Spotify');
});

test('imagen dentro de una forma: se recorta a la silueta del panel', async () => {
  const { createCanvas } = require('@napi-rs/canvas');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-forma-'));
  const c = createCanvas(64, 64), k = c.getContext('2d');
  k.fillStyle = '#ff0000'; k.fillRect(0, 0, 64, 64);
  fs.writeFileSync(path.join(dir, 'rojo.png'), c.toBuffer('image/png'));
  const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000000' }, elementos: [
    { tipo: 'forma', x: 100, y: 100, ancho: 200, alto: 100, imagen: 'rojo.png', esquinas: { tipo: 'redonda', tam: 40 } }] }, { simSensores: true, baseDir: dir });
  await m.iniciar();
  try {
    m.dibujarFrame();
    const px = (x, y) => [...m.ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
    assert.deepStrictEqual(px(200, 150), [255, 0, 0], 'la imagen llena el panel');
    assert.deepStrictEqual(px(102, 102), [0, 0, 0], 'la esquina redonda recorta la imagen');
    assert.deepStrictEqual(px(50, 50), [0, 0, 0], 'fuera del panel no hay imagen');
  } finally { await m.cerrar(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('recortar video: la copia optimizada sale con la duracion del tramo', async () => {
  const { spawnSync } = require('child_process');
  const ffmpeg = require('ffmpeg-static');
  const { optimizar, tramo, rutaOptimizada } = require('../optimizar');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-recorte-'));
  const src = path.join(dir, 'prueba.mp4');
  spawnSync(ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10:duration=4', '-pix_fmt', 'yuv420p', src]);
  try {
    assert.deepStrictEqual(tramo({ inicio: 1, fin: 2.5 }), { inicio: 1, fin: 2.5 });
    assert.strictEqual(tramo({}), null);
    const f = { tipo: 'video', ruta: 'prueba.mp4', inicio: 1, fin: 2.5 };
    assert.notStrictEqual(rutaOptimizada(src, f, dir), rutaOptimizada(src, { tipo: 'video', ruta: 'prueba.mp4' }, dir), 'otro tramo = otra copia');
    const destino = await optimizar(src, f, dir).promesa;
    const r = spawnSync(ffmpeg, ['-i', destino], { encoding: 'utf8' });
    const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr);
    const dur = +m[1] * 3600 + +m[2] * 60 + +m[3];
    assert.ok(Math.abs(dur - 1.5) < 0.25, 'dura lo del tramo (' + dur + ' s)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sensores sin abrir la app de LHM: lee el arbol del lector directo y si falla vuelve a la app', async () => {
  const { crearSensores } = require('../sensores');
  const falso = path.join(__dirname, 'falsos', 'lhm-directo-falso.js');
  const s = await crearSensores({ origen: 'lhm', lhmUrl: 'http://127.0.0.1:9/data.json', lhm: { comandoDirecto: [process.execPath, falso], esperaDirecto: 5000 }, fps: { origen: 'driver' } }, false, RAIZ);
  try {
    assert.match(s.nombre, /sin abrir la app/);
    await new Promise((r) => setTimeout(r, 300));
    const d = await s.prov.leer();
    assert.ok(d.cpuTemp >= 60 && d.cpuTemp <= 62, 'temperatura del CPU: ' + d.cpuTemp);
    assert.strictEqual(d.cpuUsage, 23.5);
    assert.strictEqual(d.gpuTemp, 51);
    assert.ok(d.todos.some((x) => x.n === 'amd ryzen 7 5800x > temperatures > core (tctl/tdie)'));
  } finally { s.prov.cerrar(); }
  const avisos = [];
  const w = console.warn; console.warn = (m) => avisos.push(String(m));
  try {
    const s2 = await crearSensores({ origen: 'lhm', lhmUrl: 'http://127.0.0.1:9/data.json', lhm: { comandoDirecto: [process.execPath, falso, 'falla'], esperaDirecto: 3000, comando: [process.execPath, '-e', 'process.exit(1)'] }, fps: { origen: 'driver' } }, false, RAIZ);
    s2.prov.cerrar();
    assert.ok(!/sin abrir la app/.test(s2.nombre), 'si el lector falla no se usa');
    assert.ok(avisos.some((a) => /no pude cargar la libreria/.test(a)), 'avisa por que no pudo');
    // da datos pero sin temperatura del CPU: no se acepta y se abre la app
    avisos.length = 0;
    const s3 = await crearSensores({ origen: 'lhm', lhmUrl: 'http://127.0.0.1:9/data.json', lhm: { comandoDirecto: [process.execPath, falso, 'sintemp'], esperaDirecto: 3000, validarMs: 1500, comando: [process.execPath, '-e', 'process.exit(1)'] }, fps: { origen: 'driver' } }, false, RAIZ);
    s3.prov.cerrar();
    assert.ok(!/sin abrir la app/.test(s3.nombre), 'sin temperatura del CPU no se usa el lector directo');
    assert.ok(avisos.some((a) => /no dio la temperatura del CPU/.test(a) && /admin: false/.test(a) && /RTX 3070/.test(a)), 'el registro dice que falto y que hardware vio: ' + avisos.join(' / '));
  } finally { console.warn = w; }
});

test('LHM oculto y errores claros del lector sin ventana', async () => {
  const L = require('../lhm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-lhm-'));
  try {
    const cfg = path.join(dir, 'LibreHardwareMonitor.config');
    fs.writeFileSync(cfg, '<?xml version="1.0"?>\n<configuration>\n  <appSettings>\n    <add key="minTrayMenuItem" value="true" />\n    <add key="mainForm.Width" value="470" />\n  </appSettings>\n</configuration>\n');
    L.ajustarConfig(cfg, L.OPCIONES_OCULTO);
    const x = fs.readFileSync(cfg, 'utf8');
    assert.match(x, /key="minTrayMenuItem" value="false"/, 'sin icono en la bandeja');
    assert.match(x, /key="startMinMenuItem" value="true"/);
    assert.match(x, /key="runWebServerMenuItem" value="true"/);
    assert.match(x, /mainForm.Width" value="470"/, 'respeta las demas opciones');
    // programa que no existe (como pwsh sin instalar): falla al momento, sin esperar
    const t0 = Date.now();
    const r = await L.iniciarDirecto(dir, { comando: ['programa-que-no-existe-zm.exe'], esperaMs: 8000 });
    assert.strictEqual(r.estado, 'error');
    assert.ok(Date.now() - t0 < 3000, 'no espera el tiempo completo');
    assert.match(r.mensaje, /programa-que-no-existe-zm\.exe: no esta instalado/);
    // la libreria no carga: el mensaje dice cual fue el error de ese intento
    const r2 = await L.iniciarDirecto(dir, { comando: [process.execPath, path.join(__dirname, 'falsos', 'lhm-directo-falso.js'), 'falla'], esperaMs: 5000 });
    assert.match(r2.mensaje, /no pude cargar la libreria: prueba/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('transiciones: cada tipo compone el cuadro viejo y el nuevo, y termina sola', async () => {
  const A = { fps: 'auto', fondo: { tipo: 'color', color: '#ff0000' }, elementos: [] };
  const B = { fps: 'auto', fondo: { tipo: 'color', color: '#0000ff' }, elementos: [] };
  const m = new Motor(A, { simSensores: true });
  await m.iniciar();
  try {
    const px = (x, y) => [...m.ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
    for (const tipo of ['disolver', 'desvanecer', 'deslizar', 'deslizarArriba', 'empujar', 'zoom', 'rotar', 'voltear', 'barrido', 'circulo', 'persiana']) {
      m.trans = null; await m.setDiseno(A); m.dibujarFrame();
      await m.setDiseno(B, { transicion: { tipo, ms: 1000 } });
      assert.ok(m.trans, tipo + ': empieza');
      assert.strictEqual(m.fpsObjetivo(), 30, tipo + ': a 30 fps mientras dura');
      m.trans.t0 = performance.now() - 500; m.dibujarFrame();
      const todo = m.ctx.getImageData(0, 0, 480, 480).data;
      let rojo = 0, azul = 0;
      for (let i = 0; i < todo.length; i += 64) { if (todo[i] > 60) rojo++; if (todo[i + 2] > 60) azul++; }
      if (!['desvanecer', 'rotar', 'voltear'].includes(tipo)) assert.ok(rojo > 50 && azul > 50, tipo + ': a la mitad se ven los dos (' + rojo + '/' + azul + ')');
      m.trans.t0 = performance.now() - 5000; m.dibujarFrame();
      assert.strictEqual(m.trans, null, tipo + ': termina');
      assert.deepStrictEqual(px(240, 240), [0, 0, 255], tipo + ': al final queda el nuevo');
    }
    await m.setDiseno(A, { transicion: { tipo: 'ninguna' } });
    assert.ok(!m.trans, 'sin transicion: cambio directo');
  } finally { await m.cerrar(); }
});

test('colores segun el valor, pantalla (noche/apagado), partida y clima', async () => {
  const m = new Motor({ fps: 'auto', brillo: 80, fondo: { tipo: 'color', color: '#000000' }, elementos: [
    { tipo: 'barra', metrica: 'cpuTemp', x: 0, y: 0, ancho: 480, alto: 40, min: 0, max: 100, color: '#00ff00', suave: 0, coloresValor: [{ desde: 70, color: '#ffff00' }, { desde: 85, color: '#ff0000' }] },
    { tipo: 'clima', x: 240, y: 300, tam: 120 },
  ] }, { simSensores: true });
  await m.iniciar();
  try {
    const color = (t) => { m.datos.cpuTemp = t; m.dibujarFrame(); return [...m.ctx.getImageData(10, 20, 1, 1).data.slice(0, 3)]; };
    assert.deepStrictEqual(color(50), [0, 255, 0], 'debajo de los umbrales: color normal');
    assert.deepStrictEqual(color(75), [255, 255, 0], 'desde 70: amarillo');
    assert.deepStrictEqual(color(90), [255, 0, 0], 'desde 85: rojo');
    // pantalla
    assert.strictEqual(m.brilloEfectivo(), 80);
    m.setPantalla({ brilloMax: 20 }); assert.strictEqual(m.brilloEfectivo(), 20, 'modo noche limita el brillo');
    m.setPantalla({ negro: true }); assert.strictEqual(m.brilloEfectivo(), 0, 'apagada: brillo 0');
    const j = m.renderJPEG();
    assert.ok(j.length < 6000, 'apagada: cuadro negro');
    m.setPantalla({}); assert.strictEqual(m.brilloEfectivo(), 80);
    // clima (simulado) y su icono
    assert.ok(m.clima, 'el clima arranca porque el diseno lo usa');
    assert.strictEqual(m.dato({ metrica: 'climaTemp' }), 24.5);
    m.dibujarFrame();
    const d = m.ctx.getImageData(180, 240, 120, 120).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200) n++;
    assert.ok(n > 1000, 'el icono del clima se dibuja');
  } finally { await m.cerrar(); }
  // partida: empieza con 3 lecturas con FPS y se queda con promedio, minimo y maximos
  const p = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [] }, { simSensores: false });
  p.datos = {};
  for (const [fps, cpu] of [[0, 50], [120, 60], [140, 70], [100, 82], [160, 65], [0, 50]]) { p.datos.fps = fps; p.datos.cpuTemp = cpu; p.datos.gpuTemp = cpu - 5; p.registrarSesion(); }
  assert.strictEqual(Math.round(p.datos.sesionFps), 130, 'FPS promedio (desde que empezo la partida)');
  assert.strictEqual(p.datos.sesionFpsMin, 100);
  assert.strictEqual(p.datos.sesionCpuMax, 82);
  assert.strictEqual(p.datos.sesionGpuMax, 77);
});

test('clima: consulta Open-Meteo y avisa sin romperse si no hay internet', async () => {
  const { Clima, describirClima } = require('../clima');
  const f = global.fetch;
  try {
    global.fetch = async (url) => { assert.match(String(url), /latitude=25\.67&longitude=-100\.31/); return { ok: true, json: async () => ({ current: { temperature_2m: 31.2, apparent_temperature: 33, relative_humidity_2m: 40, wind_speed_10m: 12, weather_code: 61, is_day: 1 }, daily: { temperature_2m_max: [35], temperature_2m_min: [22], precipitation_probability_max: [70] } }) }; };
    const c = new Clima({ lat: 25.67, lon: -100.31 });
    await c.consultar();
    assert.deepStrictEqual([c.datos.climaTemp, c.datos.climaMax, c.datos.climaLluvia, c.datos.climaCodigo], [31.2, 35, 70, 61]);
    assert.strictEqual(describirClima(61).texto, 'Lluvia');
    const avisos = []; const w = console.warn; console.warn = (x) => avisos.push(x);
    global.fetch = async () => { throw new Error('sin internet'); };
    await c.consultar();
    console.warn = w;
    assert.strictEqual(c.datos.climaTemp, 31.2, 'se queda el ultimo dato');
    assert.ok(avisos.some((a) => /sin internet/.test(a)));
    c.detener();
  } finally { global.fetch = f; }
});

test('clima animado: cada condicion se dibuja y se mueve, sigue al clima real y es ligera', async () => {
  const { EscenaClima, condicionEscena, CONDICIONES } = require('../escena-clima');
  const cv = createCanvas(480, 480), c = cv.getContext('2d');
  const hash = () => crypto.createHash('md5').update(c.getImageData(0, 0, 480, 480).data).digest('hex');
  for (const noche of [false, true]) {
    for (const cond of CONDICIONES) {
      const esc = new EscenaClima({}, 480, 480);
      esc.dibujar(c, 0, 0, cond, noche);
      const a = hash();
      for (let k = 0; k < 12; k++) esc.avanzar(1 / 24);
      esc.dibujar(c, 0, 0, cond, noche);
      assert.notStrictEqual(hash(), a, `${cond}${noche ? ' de noche' : ''}: se anima`);
    }
  }
  // sigue el codigo WMO del clima real; una condicion elegida a mano manda
  assert.deepStrictEqual(condicionEscena({}, { climaCodigo: 63, climaDia: 1 }), { cond: 'lluvia', noche: false });
  assert.deepStrictEqual(condicionEscena({}, { climaCodigo: 45, climaDia: 0 }), { cond: 'niebla', noche: true });
  assert.deepStrictEqual(condicionEscena({}, { climaCodigo: 95, climaDia: 1 }), { cond: 'tormenta', noche: false });
  assert.deepStrictEqual(condicionEscena({ condicion: 'nieve', dia: 'noche' }, { climaCodigo: 0, climaDia: 1 }), { cond: 'nieve', noche: true });
  assert.strictEqual(condicionEscena({}, null, new Date(2026, 0, 1, 23, 0)).noche, true, 'sin ciudad: de noche segun la hora');
  // la lluvia de dia es azul-gris, la noche despejada es oscura
  const brillo = (cond, noche) => { const e = new EscenaClima({}, 480, 480); e.dibujar(c, 0, 0, cond, noche); const d = c.getImageData(0, 400, 480, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; };
  assert.ok(brillo('sol', false) > brillo('tormenta', false) && brillo('tormenta', false) > brillo('sol', true), 'despejado > tormenta > noche');
  // costo por cuadro (en la PC del usuario a 24 fps hay 41 ms por cuadro)
  for (const cond of ['tormenta', 'nieve']) {
    const e = new EscenaClima({}, 480, 480); e.dibujar(c, 0, 0, cond, false);
    const t0 = performance.now(); for (let k = 0; k < 48; k++) { e.avanzar(1 / 24); e.dibujar(c, 0, 0, cond, false); }
    const ms = (performance.now() - t0) / 48;
    assert.ok(ms < 15, `${cond}: ${ms.toFixed(1)} ms por cuadro`);
  }
  // en el motor: anima a 24 fps y enciende el clima (simulado: parcialmente nublado)
  const m = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'escena' }] }, { simSensores: true });
  await m.iniciar();
  try {
    assert.ok(m.clima, 'con «El tiempo real» el motor consulta el clima');
    assert.strictEqual(m.fpsObjetivo(), 24, 'se mueve sola: 24 fps');
    m.dibujarFrame();
    const p = m.ctx.getImageData(20, 300, 1, 1).data;
    assert.ok(p[2] > p[0] + 40, 'cielo de dia azul (' + [...p.slice(0, 3)] + ')');
  } finally { await m.cerrar(); }
  const fija = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'escena', condicion: 'lluvia', dia: 'noche' }] }, { simSensores: true });
  await fija.iniciar();
  try { assert.ok(!fija.clima, 'con condicion y dia fijos no hace falta consultar el clima'); } finally { await fija.cerrar(); }
});

test('reloj analogico: manecillas en su angulo, 6 estilos y fps segun el segundero', async () => {
  const { dibujarAnalogico, angulos } = require('../reloj-analogico');
  const a = angulos(new Date(2026, 0, 1, 3, 0, 0), false);
  const grados = (r) => Math.round(((r * 180) / Math.PI + 450) % 360); // 0 = las 12, en sentido del reloj
  assert.strictEqual(grados(a.h), 90, '3:00 -> horario a las 3');
  assert.strictEqual(grados(a.m), 0, '3:00 -> minutero a las 12');
  const b = angulos(new Date(2026, 0, 1, 9, 30, 15, 500), true);
  assert.strictEqual(grados(b.h), 285, '9:30 -> horario entre el 9 y el 10');
  assert.strictEqual(grados(b.s), 93, 'segundero continuo: 15.5 s');
  assert.strictEqual(grados(angulos(new Date(2026, 0, 1, 9, 30, 15, 500), false).s), 90, 'segundero por saltos: 15 s');
  const cv = createCanvas(480, 480), c = cv.getContext('2d');
  for (const estilo of ['clasico', 'deportivo', 'minimal', 'neon', 'cronografo', 'lujo']) {
    c.fillStyle = '#000'; c.fillRect(0, 0, 480, 480);
    dibujarAnalogico(c, { estilo, tam: 400, x: 240, y: 240, color: '#FFFFFF', color2: '#FF0000', fecha: true }, new Date(2026, 0, 1, 3, 0, 0), 'Saira-Bold');
    // a las 3:00 el minutero apunta arriba: hay pixeles claros sobre el centro
    const d = c.getImageData(236, 110, 8, 80).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) n++;
    assert.ok(n > 40, estilo + ': el minutero se dibuja hacia las 12 (' + n + ')');
  }
  const conTic = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'analogico', x: 200, y: 220, tam: 300 }] }, { simSensores: true });
  await conTic.iniciar();
  try {
    assert.strictEqual(conTic.fpsObjetivo(), 10, 'segundero por saltos: alcanza con 10 fps');
    const l = conTic.limites()[0];
    assert.deepStrictEqual([l.x, l.y, l.ancho, l.alto].map(Math.round), [50, 70, 300, 300], 'su caja es el circulo del reloj');
  } finally { await conTic.cerrar(); }
  const suave = new Motor({ fps: 'auto', fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'analogico', barrido: true }] }, { simSensores: true });
  await suave.iniciar();
  try { assert.strictEqual(suave.fpsObjetivo(), 24, 'segundero continuo: 24 fps'); } finally { await suave.cerrar(); }
});

test('disenos incluidos: todos cargan y se dibujan sin errores', async () => {
  for (const f of fs.readdirSync(path.join(RAIZ, 'disenos')).filter((x) => x.endsWith('.json') && !x.startsWith('.'))) {
    // los disenos propios que apuntan a archivos de otra PC (C:\..., E:\...) no son de los incluidos
    if (/"ruta":\s*"[A-Za-z]:\\\\/.test(fs.readFileSync(path.join(RAIZ, 'disenos', f), 'utf8'))) continue;
    const m = new Motor(path.join(RAIZ, 'disenos', f), { simSensores: true });
    try {
      await m.iniciar();
      m.dtAnim = 1 / 24;
      const j = m.renderJPEG();
      assert.ok(j.length > 2000, f + ': cuadro JPEG');
    } finally { await m.cerrar(); }
  }
});

test('datosDir: los medios del usuario se buscan primero en sus datos y la cache va ahi', () => {
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'zmdatos-'));
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'zmapp-'));
  fs.mkdirSync(path.join(app, 'media')); fs.mkdirSync(path.join(datos, 'media'));
  fs.writeFileSync(path.join(app, 'media', 'muestra.png'), 'x');
  fs.writeFileSync(path.join(datos, 'media', 'mio.png'), 'x');
  const m = new Motor({ fondo: { tipo: 'color', color: '#000' }, elementos: [] }, { simSensores: true, baseDir: app, datosDir: datos });
  assert.strictEqual(m.ruta('media/mio.png'), path.join(datos, 'media', 'mio.png'));
  assert.strictEqual(m.ruta('media/muestra.png'), path.join(app, 'media', 'muestra.png'));
  assert.strictEqual(m.ruta('media/no-existe.png'), path.join(app, 'media', 'no-existe.png'));
  const { rutaOptimizada } = require('../optimizar');
  assert.ok(rutaOptimizada(path.join(datos, 'media', 'mio.png'), {}, m.datosDir).startsWith(path.join(datos, 'cache')));
  const sin = new Motor({ fondo: { tipo: 'color', color: '#000' }, elementos: [] }, { simSensores: true, baseDir: app });
  assert.strictEqual(sin.ruta('media/muestra.png'), path.join(app, 'media', 'muestra.png'));
});

test('cache de video: si h264_mf no esta o falla, la copia sale en MJPEG y el motor la puede leer', async () => {
  const { spawnSync } = require('child_process');
  const ffmpegDev = require('ffmpeg-static');
  const { optimizar, ordenCodificadores } = require('../optimizar');
  assert.deepStrictEqual(ordenCodificadores(new Set(['mjpeg', 'h264_mf', 'libx264'])), ['h264_mf', 'libx264', 'mjpeg']);
  assert.deepStrictEqual(ordenCodificadores(new Set(['mjpeg'])), ['mjpeg']);
  assert.deepStrictEqual(ordenCodificadores(new Set()), ['mjpeg']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-mjpeg-'));
  const src = path.join(dir, 'fuente.mp4');
  spawnSync(ffmpegDev, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=10:duration=2', '-pix_fmt', 'yuv420p', src]);
  try {
    // en Linux h264_mf no existe: falla y se usa el siguiente
    const destino = await optimizar(src, { tipo: 'video', ruta: src }, dir, () => {}, { codificadores: ['h264_mf', 'mjpeg'] }).promesa;
    assert.ok(destino.endsWith('.mkv') && fs.existsSync(destino));
    const r = spawnSync(ffmpegDev, ['-hide_banner', '-i', destino], { encoding: 'utf8' });
    assert.match(r.stderr, /Video: mjpeg/);
    assert.match(r.stderr, /480x480/);
    assert.ok(!fs.readdirSync(dir).some((f) => f.includes('.tmp.')), 'no quedan copias a medias');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('conversion con destino propio (biblioteca de medios): tramo y 480x480 en el archivo pedido', async () => {
  const { spawnSync } = require('child_process');
  const ffmpegDev = require('ffmpeg-static');
  const { optimizar } = require('../optimizar');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-destino-'));
  const src = path.join(dir, 'fuente.mp4');
  spawnSync(ffmpegDev, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=10:duration=4', '-pix_fmt', 'yuv420p', src]);
  try {
    const destino = path.join(dir, 'media', 'mio-1234.mkv');
    fs.mkdirSync(path.dirname(destino));
    const r = await optimizar(src, { ajuste: 'contain', inicio: 1, fin: 3 }, dir, () => {}, { destino, codificadores: ['mjpeg'] }).promesa;
    assert.strictEqual(r, destino);
    const info = spawnSync(ffmpegDev, ['-hide_banner', '-i', destino], { encoding: 'utf8' }).stderr;
    assert.match(info, /480x480/);
    assert.match(info, /Duration: 00:00:0(1\.9|2\.0)/);
    assert.ok(!fs.existsSync(path.join(dir, 'cache')), 'no usa cache/');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('arranque: el motor no espera a LibreHardwareMonitor (antes la app se rendia: "el servicio no respondio")', async () => {
  // LHM "abre" pero nunca responde (como sin .NET instalado): antes iniciar() tardaba ~35 s
  const m = new Motor({ fondo: { tipo: 'color', color: '#000' }, elementos: [], sensores: { origen: 'lhm', lhmUrl: 'http://127.0.0.1:1/data.json',
    lhm: { modo: 'app', comando: [process.execPath, '-e', 'setTimeout(() => {}, 2500)'] }, fps: { origen: 'driver' } } }, { baseDir: RAIZ, esperaSensoresMs: 300 });
  const t0 = Date.now();
  await m.iniciar();
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, 'iniciar() debe volver sin esperar a los sensores, tardo ' + ms + ' ms');
  assert.match(m.sens.nombre, /iniciando/);
  m.renderJPEG(); // ya dibuja (las metricas salen "--")
  await m.promesaSensores;
  assert.doesNotMatch(m.sens.nombre, /iniciando/, 'cuando terminan, se usan los sensores reales');
  await m.cerrar();
});

test('LHM: detecta que falta el .NET Desktop Runtime en vez de esperar 20 s en balde', () => {
  const { faltaDotnet } = require('../lhm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-net-'));
  try {
    const exe = path.join(dir, 'LHM', 'LibreHardwareMonitor.exe');
    fs.mkdirSync(path.dirname(exe), { recursive: true });
    fs.writeFileSync(exe, '');
    assert.strictEqual(faltaDotnet(exe, { raices: [path.join(dir, 'dotnet')] }), null, 'sin runtimeconfig (.NET Framework) no falta nada');
    fs.writeFileSync(path.join(dir, 'LHM', 'LibreHardwareMonitor.runtimeconfig.json'), JSON.stringify({ runtimeOptions: { tfm: 'net10.0', frameworks: [
      { name: 'Microsoft.NETCore.App', version: '10.0.0' }, { name: 'Microsoft.WindowsDesktop.App', version: '10.0.0' }] } }));
    const raices = [path.join(dir, 'dotnet')];
    assert.match(faltaDotnet(exe, { raices }), /\.NET Desktop Runtime 10/, 'nada instalado: se pide el Desktop Runtime (trae los dos)');
    fs.mkdirSync(path.join(dir, 'dotnet', 'shared', 'Microsoft.NETCore.App', '10.0.1'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'dotnet', 'shared', 'Microsoft.WindowsDesktop.App', '9.0.5'), { recursive: true });
    assert.match(faltaDotnet(exe, { raices }), /Desktop Runtime 10/, 'el 9 no sirve para una app de .NET 10');
    fs.mkdirSync(path.join(dir, 'dotnet', 'shared', 'Microsoft.WindowsDesktop.App', '10.0.2'), { recursive: true });
    assert.strictEqual(faltaDotnet(exe, { raices }), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('medios faltantes: el motor no se cae, dibuja negro y avisa a la app', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-falta-'));
  try {
    const avisos = [];
    const d = { fondo: { tipo: 'video', ruta: 'C:/Users/nadie/Downloads/borrado.mp4' }, elementos: [
      { tipo: 'imagen', ruta: 'media/no-existe.png', x: 240, y: 240 },
      { tipo: 'forma', forma: 'rect', x: 10, y: 10, ancho: 100, alto: 100, video: 'media/tampoco.mp4' },
      { tipo: 'texto', texto: 'HOLA', x: 240, y: 240, tam: 40 }] };
    const m = new Motor(d, { simSensores: true, baseDir: RAIZ, datosDir: dir });
    m.alFaltarMedio = (l) => avisos.push(l);
    await m.iniciar(); // antes: "No existe el archivo de fondo" y el servicio no arrancaba
    assert.deepStrictEqual(m.faltantes, ['C:/Users/nadie/Downloads/borrado.mp4', 'media/no-existe.png', 'media/tampoco.mp4']);
    assert.strictEqual(avisos.length, 1);
    const lcd = lcdFalso();
    await m.ejecutar(lcd, { segundos: 0.4, recargar: false });
    assert.ok(lcd.frames.length > 0, 'sigue mandando cuadros al LCD');
    // imagen de fondo que falta: igual
    await m.setDiseno({ fondo: { tipo: 'imagen', ruta: 'media/borrada.png' }, elementos: [] });
    assert.deepStrictEqual(m.faltantes, ['media/borrada.png']);
    // ya no falta nada: la app recibe la lista vacia (quita el aviso)
    await m.setDiseno({ fondo: { tipo: 'color', color: '#102030' }, elementos: [] });
    assert.deepStrictEqual(m.faltantes, []);
    assert.deepStrictEqual(avisos[avisos.length - 1], []);
    await m.cerrar();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
