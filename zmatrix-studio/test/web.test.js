'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { ServidorWeb, faltantes, datosDe, usaClima, nombreEquipo, ordenarIps } = require('../src/web/servidor');
const { interpretar } = require('../src/web/vecinos');
const { motorDir } = require('../src/rutas');

const FUENTES = path.join(motorDir(), 'fuentes');
let puerto = 18480;

function pedir(p, ruta, { metodo = 'GET', cab = {}, cuerpo } = {}) {
  return new Promise((ok, mal) => {
    const r = http.request({ host: '127.0.0.1', port: p, path: ruta, method: metodo, headers: cab }, (res) => {
      const t = [];
      res.on('data', (d) => t.push(d));
      res.on('end', () => { const b = Buffer.concat(t); let j = null; try { j = JSON.parse(b); } catch (_) {} ok({ codigo: res.statusCode, cab: res.headers, cuerpo: b, j }); });
    });
    r.on('error', mal);
    r.end(cuerpo);
  });
}
async function abrir(cambios = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-web-'));
  fs.writeFileSync(path.join(dir, 'fondo.mp4'), Buffer.from('0123456789'));
  fs.writeFileSync(path.join(dir, 'secreto.txt'), 'no debe salir');
  const e = {
    pin: '', posters: 0, lecturas: 0, registro: [], equipos: [], calidad: 'auto',
    diseno: {
      fuente: 'Saira-Bold', sensores: { cpuTemp: 'mi placa' }, fondo: { tipo: 'video', ruta: 'fondo.mp4' },
      elementos: [
        { tipo: 'valor', metrica: 'cpuTemp', fuente: 'Audiowide' }, { tipo: 'grafica', metrica: 'gpuUsage' }, { tipo: 'valor', sensor: 'fan 2', visibleSi: { metrica: 'fps', mayorQue: 0 } },
        { tipo: 'valor', metrica: 'ramUsage', activo: false }, { tipo: 'musica' }, { tipo: 'imagen', ruta: 'secreto.txt' }, { tipo: 'texto', fuente: 'Segoe UI', texto: 'x' },
      ],
    },
  };
  e.s = new ServidorWeb({
    diseno: (id) => (e.disenos && e.disenos[id]) || e.diseno, registrarEquipo: (id, info) => { e.equipos.push([id, info]); return { calidad: e.calidad }; }, sensores: async () => { e.lecturas++; return { cpuTemp: 61.23456, gpuUsage: 40, fps: NaN, ramUsage: 50, fpsApp: 'juego.exe' }; },
    listaSensores: async () => [{ nombre: 'placa > fan 2', valor: 900 }], poster: async () => { e.posters++; return Buffer.from('jpeg'); },
    rutaMedio: (r) => path.join(dir, r), fuentesDir: FUENTES, pin: () => e.pin, secreto: () => 'abc', registrar: (n, t) => e.registro.push(t), ...cambios,
  });
  e.p = puerto++;
  assert.equal(await e.s.iniciar(e.p), true);
  return e;
}

test('la web manda el diseño y solo los datos que usa', async () => {
  const e = await abrir();
  try {
    assert.match((await pedir(e.p, '/')).cuerpo.toString(), /<div id="lienzo">/);
    assert.equal(e.lecturas, 0, 'sin nadie mirando no lee nada');
    await pedir(e.p, '/estado?w=480&h=800');
    await new Promise((r) => setTimeout(r, 50));
    const est = (await pedir(e.p, '/estado?w=480&h=800')).j;
    assert.deepEqual(est.datos, { cpuTemp: 61.235, gpuUsage: 40, 's:fan 2': 900, fps: null });
    assert.deepEqual(e.s.conectados().map((q) => q.pantalla), ['480×800']);
    const d = (await pedir(e.p, '/diseno')).j;
    assert.equal(d.v, est.v);
    assert.deepEqual(d.historia, { gpuUsage: [40] });
    assert.equal(d.diseno.sensores, undefined, 'los sensores elegidos en esta PC no salen');
    assert.ok(!JSON.stringify(d).includes('fondo.mp4'), 'las rutas de la PC no salen');
    assert.deepEqual(d.diseno.elementos.map((x) => x.tipo), ['valor', 'grafica', 'valor', 'musica', 'imagen', 'texto']);
    assert.equal(d.diseno.elementos[3].ruta, null, 'solo se publican imágenes y videos');
    assert.deepEqual(d.fuentes.Audiowide, { url: '/fuente/Audiowide-Regular.ttf', peso: 400 }, 'la fuente también se encuentra por su familia');
    assert.equal((await pedir(e.p, d.fuentes['Saira-Bold'].url)).codigo, 200);
    const parte = await pedir(e.p, d.diseno.fondo.medio, { cab: { Range: 'bytes=2-4' } });
    assert.equal(parte.codigo, 206); assert.equal(parte.cuerpo.toString(), '234');
    await Promise.all([pedir(e.p, d.diseno.fondo.poster), pedir(e.p, d.diseno.fondo.poster)]);
    assert.equal(e.posters, 1, 'la imagen del fondo se hace una sola vez');
    e.diseno = JSON.parse(JSON.stringify({ ...e.diseno, brillo: 50 }));
    assert.notEqual((await pedir(e.p, '/estado')).j.v, est.v, 'al cambiar el diseño cambia la versión');
  } finally { await e.s.detener(); }
});

test('la web es de solo lectura y no deja salir de sus carpetas', async () => {
  const e = await abrir();
  try {
    for (const r of ['/../servidor.js', '/..%2fservidor.js', '/medio/..%2fsecreto.txt', '/fuente/..%2f..%2fpackage.json', '/fuente/Teko.ttf', '/__proto__', '/constructor']) assert.equal((await pedir(e.p, r)).codigo, 404, r);
    for (const metodo of ['POST', 'PUT', 'DELETE']) assert.equal((await pedir(e.p, '/diseno', { metodo })).codigo, 405);
    assert.equal((await pedir(e.p, '/estado', { cab: { Host: 'pagina-mala.com' } })).codigo, 403, 'otro nombre de anfitrión no entra');
  } finally { await e.s.detener(); }
});

test('con PIN no sale nada hasta escribirlo, y cinco fallos hacen esperar', async () => {
  const e = await abrir();
  try {
    e.pin = '4321';
    for (const r of ['/estado', '/diseno', '/poster.jpg', '/fuente/Saira-Bold.ttf']) assert.equal((await pedir(e.p, r)).codigo, 401, r);
    const probar = (pin) => pedir(e.p, '/pin', { metodo: 'POST', cuerpo: JSON.stringify({ pin }) });
    const bien = await probar('4321');
    const cookie = bien.cab['set-cookie'][0].split(';')[0];
    assert.equal((await pedir(e.p, '/estado', { cab: { Cookie: cookie } })).codigo, 200);
    e.pin = '9999';
    assert.equal((await pedir(e.p, '/estado', { cab: { Cookie: cookie } })).codigo, 401, 'al cambiar el PIN hay que escribirlo otra vez');
    for (let i = 0; i < 5; i++) assert.equal((await probar('0000')).codigo, 401);
    const espera = await probar('9999');
    assert.equal(espera.codigo, 429); assert.ok(espera.j.espera > 50);
    assert.ok(!e.registro.join().match(/4321|9999/), 'el PIN no queda en el registro');
  } finally { await e.s.detener(); }
});

test('si el puerto está ocupado lo dice y no truena', async () => {
  const e = await abrir();
  const otro = new ServidorWeb({ ...e.s.opc });
  try { assert.equal(await otro.iniciar(e.p), false); assert.match(otro.error, /ocupado/); } finally { await e.s.detener(); }
});

test('una página guardada de otra versión se vuelve a cargar', async () => {
  const e = await abrir();
  try {
    const r = await pedir(e.p, '/'), html = r.cuerpo.toString(), v = e.s.pagina;
    assert.equal(r.cab['cache-control'], 'no-store');
    assert.ok(html.includes("ZM_PAGINA = '" + v + "'") && html.includes('app.js?v=' + v) && !html.includes('%PAGINA%'));
    assert.equal((await pedir(e.p, '/app.js?v=' + v)).codigo, 200);
    assert.equal((await pedir(e.p, '/estado?p=' + v)).j.p, v);
    assert.equal((await pedir(e.p, '/estado?p=otra')).j.p, v);
    // las de antes no mandan su version: se quedan con la primera que reciben y se recargan si la siguiente es distinta
    assert.notEqual((await pedir(e.p, '/estado')).j.p, (await pedir(e.p, '/estado')).j.p);
    await pedir(e.p, '/estado?p=' + v + '&e=' + encodeURIComponent('musica/fuego: no es\nposible'));
    assert.ok(e.registro.some((t) => / avisa: musica\/fuego: no es posible$/.test(t)));
  } finally { await e.s.detener(); }
});

test('el video de un panel llega con su imagen fija, sin la ruta de la PC', async () => {
  const pedidos = [];
  const e = await abrir({ poster: async (d) => { pedidos.push(d); return Buffer.from('jpeg'); } });
  try {
    e.diseno = { fondo: { tipo: 'color', color: '#000' }, elementos: [{ tipo: 'forma', x: 0, y: 0, ancho: 200, alto: 90, ajusteMedio: 'contain', video: 'fondo.mp4' }, { tipo: 'forma', video: 'no-esta.mp4' }] };
    await pedir(e.p, '/estado');
    const d = (await pedir(e.p, '/diseno')).j.diseno.elementos;
    assert.match(d[0].video, /^\/medio\/\w+\.mp4$/); assert.match(d[0].imagen, /^\/panel\/\w+\.jpg$/);
    assert.ok(!d[1].video && !d[1].imagen);
    assert.equal((await pedir(e.p, d[0].video)).codigo, 200);
    const f = await pedir(e.p, d[0].imagen);
    assert.equal(f.cab['content-type'], 'image/jpeg');
    assert.deepEqual(pedidos[0], { fondo: { tipo: 'video', ruta: 'fondo.mp4', ajuste: 'contain', inicio: 0 }, lienzo: { ancho: 200, alto: 90 } });
    assert.equal((await pedir(e.p, '/panel/otro.jpg')).codigo, 404);
  } finally { await e.s.detener(); }
});

test('sabe si un diseño necesita la ciudad del clima', () => {
  assert.ok(usaClima({ elementos: [{ tipo: 'clima' }] }) && usaClima({ elementos: [{ tipo: 'valor', metrica: 'climaTemp' }] }));
  assert.ok(!usaClima({ elementos: [{ tipo: 'clima', activo: false }, { tipo: 'escena', condicion: 'lluvia', dia: 'noche' }] }));
});

test('avisa de lo que la web aún no dibuja', () => {
  assert.deepEqual(faltantes({ elementos: [{ tipo: 'musica' }, { tipo: 'forma', activo: false, video: 'a.mp4' }, { tipo: 'forma', video: 'a.mp4' }, { tipo: 'forma', video: 'b.gif' }, { tipo: 'texto', fuente: 'Arial' }] }, FUENTES), ['GIF dentro de un panel (se ve quieto)', 'la letra «Arial» (se ve con otra)']);
  assert.deepEqual([...datosDe({ elementos: [{ tipo: 'grafica' }] }).graficas], ['cpuUsage']);
  assert.equal(nombreEquipo('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile'), 'Android');
  assert.equal(nombreEquipo('Mozilla/5.0 (Linux; Android 9; SM-T510) Chrome/90'), 'SM-T510');
  assert.equal(nombreEquipo('Mozilla/5.0 (Windows Phone 10.0; Android 6.0.1; Microsoft; Lumia 435) Edge/14.14393'), 'Lumia 435');
});

test('cada equipo recibe su diseño, solo sus datos y su calidad', async () => {
  const e = await abrir();
  try {
    const cookies = [];
    for (let i = 0; i < 2; i++) cookies.push((await pedir(e.p, '/')).cab['set-cookie'][0].split(';')[0]);
    assert.match(cookies[0], /^zmid=[0-9a-f]{16}$/); assert.notEqual(cookies[0], cookies[1]);
    assert.equal((await pedir(e.p, '/', { cab: { Cookie: cookies[0] } })).cab['set-cookie'][0].split(';')[0], cookies[0], 'conserva su marca');
    const id = cookies[1].slice(5), cab = { Cookie: cookies[1] };
    e.disenos = { [id]: { elementos: [{ tipo: 'valor', metrica: 'ramUsage' }, { tipo: 'grafica', metrica: 'cpuTemp' }] } };
    e.calidad = 'ligera';
    await pedir(e.p, '/estado', { cab: { Cookie: cookies[0] } }); await pedir(e.p, '/estado?f=24', { cab });
    e.s.leyendo = false; await e.s.muestrear();
    const uno = (await pedir(e.p, '/estado', { cab: { Cookie: cookies[0] } })).j, dos = (await pedir(e.p, '/estado?f=24', { cab })).j;
    assert.deepEqual(Object.keys(dos.datos).sort(), ['cpuTemp', 'ramUsage']); assert.equal(dos.calidad, 'ligera');
    assert.ok(!('ramUsage' in uno.datos)); assert.notEqual(uno.v, dos.v);
    assert.deepEqual(Object.keys((await pedir(e.p, '/diseno', { cab })).j.historia), ['cpuTemp']);
    assert.ok(e.s.conectado(id)); assert.equal(e.s.conectados().find((q) => q.id === id).fps, 24);
    const antes = e.equipos.length;
    await pedir(e.p, '/estado');
    assert.equal(e.equipos.length, antes, 'sin cookies no entra al historial enseguida');
  } finally { await e.s.detener(); }
});

test('un navegador que perdió la cookie se reconoce por su copia o por su MAC, y si no, entra como nuevo', async () => {
  const VIEJO = 'a'.repeat(16), conocidos = new Set([VIEJO]), alias = {};
  let huella = null;
  const e = await abrir({ quienEs: (id) => alias[id] || id, conoce: (id) => conocidos.has(id), reconocer: (m, id) => { alias[m] = id; }, huella: async () => huella, buscarHuella: (h, m) => (h === 'h1' && m === 'Lumia 435' ? VIEJO : null) });
  const cab = (c, ua = 'Lumia 435') => ({ 'User-Agent': ua, Cookie: 'zmid=' + c.repeat(16) });
  try {
    const portada = await pedir(e.p, '/', { cab: { 'User-Agent': 'Lumia 435' } });
    assert.match(portada.cab['set-cookie'][0], /Max-Age=\d+; Expires=\w{3}, .*GMT/);
    let r = await pedir(e.p, '/estado?w=480&h=800&i=' + VIEJO, { cab: cab('b') });
    assert.equal(r.j.id, VIEJO);
    assert.match(r.cab['set-cookie'][0], new RegExp('zmid=' + VIEJO));
    assert.equal(e.equipos.at(-1)[0], VIEJO);
    // sin copia, pero con la misma MAC: mientras el conocido parezca conectado, espera
    huella = 'h1';
    r = await pedir(e.p, '/estado?w=480&h=800', { cab: cab('c') });
    assert.equal(r.j.espera, 1);
    assert.ok(!alias['c'.repeat(16)]);
    e.s.equipos.get(VIEJO).visto -= 20000;
    r = await pedir(e.p, '/estado?w=480&h=800', { cab: cab('c') });
    assert.equal(r.j.id, VIEJO);
    // otro modelo con la misma MAC, o el conocido sigue conectado: es otro
    r = await pedir(e.p, '/estado?w=480&h=800', { cab: cab('d', 'iPhone') });
    assert.equal(r.j.id, 'd'.repeat(16));
    e.s.dudas.set('e'.repeat(16), Date.now() - 60000);
    r = await pedir(e.p, '/estado?w=480&h=800', { cab: cab('e') });
    assert.equal(r.j.id, 'e'.repeat(16));
  } finally { await e.s.detener(); }
});

test('la tabla de vecinos se entiende en Windows y Linux, y una MAC repetida no cuenta', () => {
  const win = '\r\nInterfaz: 192.168.1.5 --- 0xc\r\n  Dirección de Internet          Dirección física      Tipo\r\n  192.168.1.1           a0-b1-c2-d3-e4-f5     dinámico\r\n  192.168.1.20          02-11-22-33-44-55     dinámico\r\n  192.168.1.30          02-aa-22-33-44-55     dinámico\r\n  192.168.1.31          02-aa-22-33-44-55     dinámico\r\n  192.168.1.255         ff-ff-ff-ff-ff-ff     estático\r\n  224.0.0.22            01-00-5e-00-00-16     estático\r\n';
  assert.deepEqual([...interpretar(win)], [['192.168.1.1', 'a0:b1:c2:d3:e4:f5'], ['192.168.1.20', '02:11:22:33:44:55']]);
  assert.deepEqual([...interpretar('IP address HW type Flags HW address Mask Device\n10.0.0.2 0x1 0x2 02:42:ac:11:00:02 * eth0\n10.0.0.3 0x1 0x0 00:00:00:00:00:00 * eth0\n')], [['10.0.0.2', '02:42:ac:11:00:02']]);
});

test('clima y canción: se piden solo mientras alguien los muestra, y cada diseño recibe lo suyo', async () => {
  const PNG = Buffer.from('89504e470d0a1a0a00', 'hex'), pedidos = [];
  let portadas = 0;
  const e = await abrir({
    necesita: (q) => pedidos.push(q), portada: async () => { portadas++; return PNG; },
    entorno: async () => ({ clima: { climaTemp: 24.5, climaCodigo: 61, climaDia: 0 }, cancion: { titulo: 'Uno', artista: 'Dos', album: '', app: 'x.exe', estado: 'Playing', sonando: true, progreso: 30, portada: 'm-1' } }),
  });
  try {
    e.diseno = { elementos: [{ tipo: 'escena', condicion: 'lluvia', dia: 'noche' }, { tipo: 'valor', metrica: 'cpuTemp' }] };
    const estado = async () => { await pedir(e.p, '/estado'); await new Promise((r) => setTimeout(r, 30)); await e.s.muestrear(); return (await pedir(e.p, '/estado')).j; };
    let r = await estado();
    assert.deepEqual(r.datos, { cpuTemp: 61.235 }); assert.equal(r.c, undefined); assert.deepEqual(pedidos, []);
    e.diseno = { elementos: [{ tipo: 'escena' }, { tipo: 'valor', metrica: 'climaTemp' }] };
    r = await estado();
    assert.deepEqual(r.datos, { climaCodigo: 61, climaDia: 0, climaTemp: 24.5 }); assert.equal(r.c, undefined);
    assert.equal((await pedir(e.p, '/portada')).codigo, 404, 'sin portada en el diseño no sale');
    e.diseno = { elementos: [{ tipo: 'cancion' }, { tipo: 'portada' }, { tipo: 'barra', metrica: 'cancionProgreso' }] };
    r = await estado(); await estado();
    assert.equal(r.c.titulo, 'Uno'); assert.equal(r.datos.cancionProgreso, 30); assert.equal(portadas, 1, 'la imagen se pide una vez');
    const img = await pedir(e.p, r.c.portada);
    assert.equal(img.cab['content-type'], 'image/png'); assert.ok(img.cuerpo.equals(PNG));
    assert.deepEqual(pedidos, [{ clima: true, medios: false, audio: false }, { clima: false, medios: true, audio: false }]);
  } finally { await e.s.detener(); }
  assert.deepEqual(pedidos.at(-1), { clima: false, medios: false, audio: false }, 'al apagar se deja de leer');
});

test('música: cada muestra llega una vez, el pedido espera a la siguiente y solo si el diseño la usa', async () => {
  const e = await abrir(), muestra = (x) => ({ bandas: [0, x, 1], onda: [-1, 0, 1], nivel: x, silencio: false });
  try {
    e.diseno = { elementos: [{ tipo: 'musica', estilo: 'barras' }] };
    e.s.ponerAudio(muestra(0.5));
    let r = (await pedir(e.p, '/audio?n=0')).j;
    assert.deepEqual(r, { n: 1, s: 0, v: 0.5, b: '0080ff' }, 'la onda solo va si el estilo la dibuja');
    const espera = pedir(e.p, '/audio?n=1');
    setTimeout(() => e.s.ponerAudio(muestra(1)), 100);
    r = (await espera).j;
    assert.equal(r.n, 2); assert.equal(r.b, '00ffff');
    e.diseno = { elementos: [{ tipo: 'musica', estilo: 'onda' }, { tipo: 'valor', metrica: 'musica' }] };
    assert.equal((await pedir(e.p, '/audio?n=1')).j.o, '0180ff');
    await pedir(e.p, '/estado'); await new Promise((ok) => setTimeout(ok, 30));
    assert.equal((await pedir(e.p, '/estado')).j.datos.musica, 100);
    e.diseno = { elementos: [{ tipo: 'texto', texto: 'x' }] };
    assert.equal((await pedir(e.p, '/audio?n=1')).codigo, 404);
    e.pin = '4321';
    assert.equal((await pedir(e.p, '/audio?n=1')).codigo, 401);
  } finally { await e.s.detener(); }
});

test('«Dibujar en la PC»: cada cuadro se entrega una vez y el pedido espera al siguiente', async () => {
  const e = await abrir();
  try {
    const id = 'c'.repeat(16), cab = { Cookie: 'zmid=' + id };
    e.s.ponerCuadro(id, Buffer.from('uno'));
    assert.equal((await pedir(e.p, '/cuadro.jpg', { cab })).cuerpo.toString(), 'uno');
    const espera = pedir(e.p, '/cuadro.jpg', { cab });
    setTimeout(() => e.s.ponerCuadro(id, Buffer.from('dos')), 150);
    assert.equal((await espera).cuerpo.toString(), 'dos');
    assert.equal((await pedir(e.p, '/cuadro.jpg', { cab: { Cookie: 'zmid=' + 'd'.repeat(16) } })).codigo, 404, 'otro equipo no lo ve');
    e.pin = '4321';
    assert.equal((await pedir(e.p, '/cuadro.jpg', { cab })).codigo, 401);
  } finally { await e.s.detener(); }
});

test('la dirección no usa redes virtuales si hay una real', () => {
  const r = (address) => [{ family: 'IPv4', internal: false, address }];
  const redes = { 'vEthernet (WSL)': r('172.19.224.1'), 'Wi-Fi': r('192.168.1.5'), Ethernet: r('192.168.1.9') };
  assert.deepEqual(ordenarIps(redes, '192.168.1.9'), ['192.168.1.9', '192.168.1.5']);
  assert.deepEqual(ordenarIps({ 'vEthernet (WSL)': r('172.19.224.1') }, null), ['172.19.224.1']);
});

test('las piezas que dibuja la web son las mismas del motor', () => {
  // si falla: node dev/web/generar.js (cambio uno de los modulos de su lista)
  const { huellaOrigen } = require('../../dev/web/generar');
  assert.ok(fs.readFileSync(path.join(__dirname, '../src/web/pagina/piezas.js'), 'utf8').includes('origen: ' + huellaOrigen()));
});

test('la página no usa JavaScript que un navegador viejo no entienda', () => {
  for (const f of ['app.js', 'dibujo.js', 'piezas.js']) {
    const t = fs.readFileSync(path.join(__dirname, '../src/web/pagina', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/ .*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
    assert.ok(!/=>|\blet\b|\bconst\b|\bclass\b|\basync\b|\?\?|\?\.|`|\.\.\./.test(t), f);
    assert.ok(!/\bfetch\(|\.replaceAll\(|\.flatMap\(|\.at\(|\bstructuredClone\b/.test(t), f);
  }
});

test('el código QR tiene el tamaño y las marcas correctas', async () => {
  const { matrizQR } = await import(pathToFileURL(path.join(__dirname, '../src/ui/qr.js')).href);
  const m = matrizQR('http://192.168.1.100:8480');
  assert.equal(m.length, 25);
  assert.ok(m.every((f) => f.length === 25 && f.every((v) => typeof v === 'boolean')));
  assert.throws(() => matrizQR('x'.repeat(200)));
});

test('la página sabe el brillo y con qué transición llega cada diseño', async () => {
  let ahora = { nombre: 'uno', tr: { tipo: 'circulo', ms: 99999 } };
  const e = await abrir({ brillo: () => 20, cambio: () => ahora });
  try {
    assert.equal((await pedir(e.p, '/estado?w=480&h=800')).j.b, 20);
    const a = (await pedir(e.p, '/diseno')).j;
    assert.deepEqual(a.tr, { tipo: 'circulo', ms: 4000 });
    assert.equal((await pedir(e.p, '/diseno')).j.k, a.k);
    ahora = { nombre: 'dos' };
    assert.notEqual((await pedir(e.p, '/diseno')).j.k, a.k, 'otro diseño, otra clave');
  } finally { await e.s.detener(); }
});
