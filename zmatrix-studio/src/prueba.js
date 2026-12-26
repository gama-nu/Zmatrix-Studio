'use strict';
// Prueba automatica de la app (solo con ZM_PRUEBA): clics y arrastres reales, capturas de cada paso
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Ajustes -> Pantallas web: encenderla, abrir la pagina de verdad en otra ventana y apagarla
const WEB = (cfg) => `http://127.0.0.1:${cfg.puerto || 8480}/`;
async function probarWeb({ js, ok, captura, salida, cfg }) {
  const { BrowserWindow } = require('electron');
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
  ok(!(await js('window.zm.leerWeb()')).activo, 'las pantallas web vienen apagadas');
  await js("document.getElementById('webActiva').click()"); await dormir(900);
  const e = await js('window.zm.leerWeb()');
  ok(e.activo && !e.error, 'la web se enciende desde Ajustes' + (e.error ? ': ' + e.error : ''));
  ok(!e.direcciones.length || (await js("document.getElementById('webDir').textContent")) === e.direcciones[0], 'se ve la dirección (' + e.direcciones[0] + ')');
  const w = new BrowserWindow({ show: true, x: 0, y: 0, width: 320, height: 534, useContentSize: true, webPreferences: { partition: 'prueba-web' } });
  const enWeb = (c) => w.webContents.executeJavaScript(c);
  const hasta = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 200) { try { if (await f()) return true; } catch (_) {} await dormir(200); } return false; };
  await w.loadURL(WEB(cfg));
  await hasta(() => enWeb('__zmweb.version()'));
  ok(await hasta(() => enWeb('__zmweb.pintor.els.length > 0')), 'la página recibe el diseño');
  const disp = () => js('window.zm.leerDispositivos()');
  const otro = async () => (await disp()).lista.find((d) => !d.esLcd);
  ok(await hasta(async () => (await disp()).lista.length === 2 && (await otro()).conectado), 'el historial guarda el dispositivo nuevo');
  let d = await otro();
  const lcd = (await disp()).lista[0].diseno;
  ok(d.sigue && d.diseno === lcd, 'empieza igual que el principal');
  ok(await hasta(() => js("document.querySelectorAll('.disp-tarjeta').length === 2")), 'Ajustes lista los dispositivos');
  await js("document.getElementById('webBloque').scrollIntoView()"); await captura('40-ajustes-web.png');
  await js("document.getElementById('secDispositivos').scrollIntoView({ block: 'center' })"); await dormir(200); await captura('41-ajustes-dispositivos.png');
  // nombre
  await js("(() => { const i = document.querySelectorAll('.disp-nombre')[1]; i.value = 'Tablet de prueba'; i.dispatchEvent(new Event('change')); })()"); await dormir(400);
  ok((await otro()).nombre === 'Tablet de prueba', 'se le puede cambiar el nombre');
  // menu de arriba
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(700);
  ok((await js("document.getElementById('masDisp').textContent")) === '+1', 'el indicador dice +1');
  await js("document.getElementById('hoverDisp').style.display = 'flex'"); await dormir(150); await captura('42-hover-dispositivos.png');
  ok((await js("document.getElementById('hoverDisp').textContent")).includes('Tablet de prueba'), 'al pasar el ratón dice a quién se envía');
  await js("document.getElementById('hoverDisp').style.display = ''; document.getElementById('pildora').click()"); await dormir(200); await captura('43-menu-dispositivos.png');
  await js("window.__cuadros = 0; window.zm.on('cuadro', () => { window.__cuadros++; })");
  await js("document.querySelectorAll('.disp-op')[1].click()"); await dormir(300);
  await js('window.__cuadros = 0');
  ok((await disp()).elegido === d.id && (await js("document.getElementById('estadoTxt').textContent")).startsWith('Tablet de prueba'), 'el menú cambia el dispositivo que se configura');
  ok(await js("document.getElementById('tAhora').textContent === 'En Tablet de prueba ahora' && document.getElementById('btnLcd').hidden && !document.getElementById('autoActivo')"), 'Inicio pasa a ese dispositivo');
  ok(await hasta(() => js('window.__cuadros > 0 && window.__zm.limites.length > 0'), 15000), 'su vista previa se dibuja sin tocar el LCD');
  // diseno propio
  let antes = await enWeb('__zmweb.version()');
  await js("document.querySelector('.tarjeta-diseno[data-nombre=\"grande-reloj\"] .mini-boton').click()");
  ok(await hasta(async () => (await enWeb('__zmweb.version()')) !== antes), 'elegir un diseño lo cambia en la página');
  let l = (await disp()).lista; d = await otro();
  ok(!d.sigue && d.diseno === 'grande-reloj' && l[0].diseno === lcd, 'queda con diseño propio y el LCD no cambia');
  await dormir(1500); await captura('44-inicio-dispositivo.png');
  ok(await hasta(() => enWeb('__zmweb.pintor.datos.cpuTemp > 0')), 'la página recibe los datos de los sensores');
  // editar su copia no cambia el original
  antes = await enWeb('__zmweb.version()');
  await js("document.querySelector('[data-vista=\"editor\"]').click()"); await dormir(700);
  await js("(() => { const i = document.getElementById('brillo'); window.__zm.diseno.elementos[0].x += 25; i.value = 70; i.dispatchEvent(new Event('input')); })()");
  ok(await hasta(async () => (await enWeb('__zmweb.version()')) !== antes), 'lo que se edita se ve en vivo en el dispositivo');
  await captura('45-editor-dispositivo.png');
  await js("document.getElementById('btnGuardar').click()"); await dormir(700);
  d = await otro();
  const { disenosDir } = cfg;
  const leer = (...p) => JSON.parse(fs.readFileSync(path.join(disenosDir, ...p), 'utf8'));
  const o1 = (await disp()).orientacion;
  ok(o1 === 'vertical', 'el editor abre en la orientación del dispositivo');
  ok(d.version && leer('equipos', d.id, o1, 'grande-reloj.json').brillo === 70 && leer('grande-reloj.json').brillo !== 70, 'guardar solo cambia la versión de ese dispositivo');
  ok(d.formas.vertical === 'propia' && d.formas.horizontal === 'auto', 'solo la orientación editada pasa a ser tuya');
  // la forma de la pantalla
  const lienzo = () => js("(() => { const r = document.getElementById('lcd').getBoundingClientRect(), l = window.__zm.diseno.lienzo, i = document.getElementById('previa'); return { r: r.width / r.height, l, i: i.naturalWidth / i.naturalHeight, txt: document.getElementById('tamLienzo').textContent }; })()");
  const calza = async () => { const m = await lienzo(); return m.l && Math.abs(m.r - m.l.ancho / m.l.alto) < 0.01 && Math.abs(m.i - m.l.ancho / m.l.alto) < 0.01 && m.txt === m.l.ancho + ' × ' + m.l.alto; };
  let m = await lienzo();
  ok(await hasta(calza) && m.l.ancho === 480 && m.l.alto === 800, 'el lienzo tiene la forma de la pantalla (' + m.txt + ')');
  ok(await enWeb("(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return c.width >= innerWidth - 1 && c.height >= innerHeight - 1; })()"), 'el diseño llena la pantalla del dispositivo');
  antes = await enWeb('__zmweb.version()');
  await js("document.querySelector('[data-orientacion=\"horizontal\"]').click()");
  ok(await hasta(async () => (await calza()) && (await lienzo()).l.ancho > 480), 'el botón Horizontal enseña la otra versión'); await dormir(1500);
  m = await lienzo(); await captura('45b-editor-horizontal.png');
  ok((await enWeb('__zmweb.version()')) === antes, 'ver la otra orientación no cambia lo que muestra el dispositivo');
  // agregar y guias usan el centro del lienzo
  await js("[...document.querySelectorAll('#paleta button, .paleta button')].find((b) => b.textContent.includes('Texto')).click()"); await dormir(900);
  const nuevo = await js("window.__zm.diseno.elementos[window.__zm.sel]");
  ok(nuevo.x === m.l.ancho / 2, 'lo nuevo aparece al centro del lienzo');
  await js("document.getElementById('btnGuardar').click()"); await dormir(700);
  ok((await otro()).formas.horizontal === 'propia' && leer('equipos', d.id, 'horizontal', 'grande-reloj.json').lienzo.ancho === m.l.ancho, 'se guarda la versión horizontal aparte');
  w.setContentSize(854, 480);
  ok(await hasta(() => enWeb("__zmweb.pintor.diseno.lienzo.ancho > 480")), 'al girar el dispositivo aparece su versión horizontal');
  ok(await enWeb("__zmweb.pintor.diseno.elementos.some((e) => e.texto === 'TEXTO')"), 'y es la que editaste');
  await dormir(1500); fs.writeFileSync(path.join(salida, '45c-pagina-horizontal.png'), (await w.webContents.capturePage()).toPNG());
  await js("document.querySelector('#barraForma [data-forma=\"auto\"]').click()"); await dormir(300); await captura('45d-reajustar.png');
  await js("document.getElementById('modalForm').requestSubmit()"); await dormir(1200);
  ok((await otro()).formas.horizontal === 'auto' && !(await js("window.__zm.diseno.elementos.some((e) => e.texto === 'TEXTO')")), '«Reajustar» la vuelve a generar');
  ok(await hasta(() => enWeb("!__zmweb.pintor.diseno.elementos.some((e) => e.texto === 'TEXTO')")), 'y llega al dispositivo');
  await js("document.querySelector('#barraForma [data-forma=\"entero\"]').click()"); await dormir(1500);
  ok((await otro()).formas.horizontal === 'entero', '«Entero y centrado» se guarda'); await captura('45e-entero.png');
  await js("document.querySelector('#barraForma [data-forma=\"auto\"]').click()"); await dormir(600);
  w.setContentSize(320, 534); await js("document.querySelector('[data-orientacion=\"vertical\"]').click()"); await dormir(1500);
  ok((await js('window.__zm.diseno.brillo')) === 70, 'la vertical conserva lo que editaste');
  // biblioteca del dispositivo
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(900);
  const mia = (n) => `.tarjeta-mia[data-nombre="${n}"]`;
  ok(await js(`document.querySelector('${mia('grande-reloj')} .estado-mio').textContent === 'Editado aquí'`), 'lo que elegiste y editaste está en «De Tablet de prueba»');
  ok(!(await js("document.querySelector('.tarjeta-diseno [title=\"Borrar\"]')")), 'desde otro dispositivo no se borra la biblioteca general');
  await js("document.querySelector('.tarjeta-diseno[data-nombre=\"grande-reloj\"] [title=\"Duplicar\"]').click()");
  const copia = 'grande-reloj copia';
  ok(await hasta(() => js(`!!document.querySelector('${mia(copia)} .estado-mio.solo')`)), 'duplicar crea uno solo de ese dispositivo');
  ok(!(await js(`document.querySelector('.tarjeta-diseno[data-nombre="${copia}"]')`)) && leer('equipos', d.id, 'vertical', copia + '.json').brillo === 70, 'no entra a la biblioteca general y conserva lo editado');
  ok(await js("(() => { const i = document.getElementById('previaInicio'); return i.complete && i.naturalWidth > 0; })()"), 'al volver a Inicio la vista previa no se queda vacía');
  await dormir(1200); await captura('45f-biblioteca.png');
  await js(`document.querySelector('${mia(copia)} [data-hacer="copiar"]').click()`); await dormir(200); await captura('45g-copiar-a.png');
  await js("document.getElementById('modalForm').requestSubmit()"); await dormir(500);
  ok((await disp()).lista[0].disenos.some((x) => x.nombre === copia), '«Copiar a otro dispositivo» lo agrega al LCD');
  await js(`document.querySelector('${mia(copia)} [data-hacer="biblioteca"]').click()`);
  ok(await hasta(() => js(`!!document.querySelector('.tarjeta-diseno[data-nombre="${copia}"]')`)), '«Pasar a la biblioteca» lo pone para todos');
  await js(`document.querySelector('${mia(copia)} [data-hacer="quitar"]').click()`); await dormir(200);
  await js("document.getElementById('modalForm').requestSubmit()"); await dormir(700);
  ok(!(await js(`document.querySelector('${mia(copia)}')`)) && await js(`!!document.querySelector('.tarjeta-diseno[data-nombre="${copia}"]')`), 'quitarlo del dispositivo no lo borra de la biblioteca');
  // enviar a todos y volver a lo suyo
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(500);
  await js("document.getElementById('pildora').click()"); await dormir(150);
  await js("document.querySelector('#menuDisp [data-clave=\"todos\"]').click()"); await dormir(900);
  d = await otro(); ok(d.sigue && d.diseno === lcd && (await js('window.__zm.nombre')) === lcd, '«Enviar a todos» lo pone igual que el principal');
  await js("document.getElementById('dispPropio').click()"); await dormir(900);
  d = await otro(); ok(!d.sigue && d.diseno === 'grande-reloj' && d.version, 'su diseño propio seguía guardado');
  // principal
  await js(`window.zm.accionDispositivo('principal', '${d.id}')`); await dormir(500);
  l = (await disp()).lista; ok((await disp()).principal === d.id && l[0].diseno === lcd && l[1].diseno === 'grande-reloj', 'cambiar el principal no cambia lo que muestra cada uno');
  await js("window.zm.accionDispositivo('principal', 'lcd')"); await dormir(300);
  // dibujar en la PC
  await js(`window.zm.editarDispositivo('${d.id}', { calidad: 'pc' })`);
  ok(await hasta(() => enWeb("!document.getElementById('recibido').hidden"), 15000), '«Dibujar en la PC»: la página muestra los cuadros que llegan');
  await dormir(1500); fs.writeFileSync(path.join(salida, '46-pagina-pc.png'), (await w.webContents.capturePage()).toPNG());
  await js(`window.zm.editarDispositivo('${d.id}', { calidad: 'auto' })`);
  ok(await hasta(() => enWeb("document.getElementById('recibido').hidden")), 'al quitarla vuelve a dibujar el dispositivo');
  // se recuerda al volver
  await w.loadURL('about:blank');
  ok(await hasta(async () => !(await otro()).conectado, 14000), 'al cerrarla queda sin conexión en la lista');
  await w.loadURL(WEB(cfg));
  ok(await hasta(async () => (await otro()).conectado && (await disp()).lista.length === 2) && (await otro()).diseno === 'grande-reloj', 'al volver se reconoce y conserva su diseño');
  await dormir(1500); fs.writeFileSync(path.join(salida, '47-pagina.png'), (await w.webContents.capturePage()).toPNG());
  await js("window.zm.guardarWeb({ pin: '4321' })"); await dormir(2500);
  ok(!(await enWeb("document.getElementById('pin').hidden")), 'al poner PIN la página lo pide');
  await js("window.zm.guardarWeb({ pin: '' })");
  // perdio la cookie: se reconoce por la copia; y si pierde todo, se une a mano
  await w.webContents.session.clearStorageData({ storages: ['cookies'] });
  await w.loadURL(WEB(cfg)); await dormir(2500);
  ok((await disp()).lista.length === 2 && (await otro()).conectado, 'sin cookies se reconoce igual');
  await w.loadURL('about:blank'); await w.webContents.session.clearStorageData();
  await w.loadURL(WEB(cfg));
  ok(await hasta(async () => (await disp()).lista.length === 3), 'sin cookies ni memoria entra como otro');
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
  const dup = (await disp()).lista[2].id;
  await js("document.getElementById('secDispositivos').scrollIntoView({ block: 'center' })"); await dormir(300); await captura('48-unir.png');
  await js(`(() => { const s = document.querySelector('.disp-tarjeta[data-id="${dup}"] [data-hacer="unir"]'); s.value = '${d.id}'; s.dispatchEvent(new Event('change')); })()`); await dormir(300); await captura('49-unir-confirmar.png');
  await js("document.getElementById('modalForm').requestSubmit()"); await dormir(2500);
  l = (await disp()).lista;
  ok(l.length === 2 && l[1].nombre === 'Tablet de prueba' && l[1].conectado && l[1].diseno === 'grande-reloj', '«Es el mismo que» los une y sigue conectado');
  // olvidar y dejar todo como estaba
  w.destroy();
  await js("document.getElementById('pildora').click()"); await dormir(150);
  await js("document.querySelectorAll('.disp-op')[0].click()"); await dormir(900);
  ok((await js('window.__zm.nombre')) === lcd && !(await js("document.getElementById('btnLcd').hidden")), 'al volver al LCD se configura el LCD');
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
  await js("document.querySelector('[data-hacer=\"olvidar\"]').click()"); await dormir(200);
  await js("document.getElementById('modalForm').requestSubmit()"); await dormir(700);
  ok((await disp()).lista.length === 1, 'olvidar lo quita de la lista');
  await js("document.getElementById('webActiva').click()"); await dormir(900);
  ok(await new Promise((r) => require('http').get(WEB(cfg), () => r(false)).on('error', () => r(true))), 'al apagarla deja de responder');
}

// Clima y musica en la pagina, aunque el LCD muestre un diseno que no los usa
async function probarMedios({ js, ok, captura, salida, cfg }) {
  const { BrowserWindow } = require('electron');
  const hasta = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 200) { try { if (await f()) return true; } catch (_) {} await dormir(200); } return false; };
  const disp = () => js('window.zm.leerDispositivos()'), otro = async () => (await disp()).lista.find((d) => !d.esLcd), audio = async () => (await js('window.zm.info()')).audio.estado;
  await js('window.zm.guardarWeb({ activo: true })');
  const w = new BrowserWindow({ show: true, x: 0, y: 0, width: 320, height: 534, useContentSize: true, webPreferences: { partition: 'prueba-medios' } });
  const enWeb = (c) => w.webContents.executeJavaScript(c), errores = [];
  w.webContents.on('console-message', (e) => { if (/Uncaught/.test(e.message)) errores.push(e.message); });
  await w.loadURL(WEB(cfg));
  ok(await hasta(async () => (await otro()).conectado && await enWeb('__zmweb.version()')), 'se conecta otra tablet');
  // se le pone un diseno propio y se vuelve al LCD: asi nada mas que la pagina necesita sus datos
  const poner = async (n) => {
    await js("document.querySelector('.pestanas [data-vista=\"inicio\"]').click()"); await dormir(500);
    await js("document.getElementById('pildora').click()"); await dormir(150); await js("document.querySelectorAll('.disp-op')[1].click()"); await dormir(700);
    await js(`document.querySelector('.tarjeta-diseno[data-nombre="${n}"] .mini-boton').click()`);
    const bien = await hasta(async () => (await otro()).diseno === n); await dormir(300);
    await js("document.getElementById('pildora').click()"); await dormir(150); await js("document.querySelectorAll('.disp-op')[0].click()"); await dormir(700);
    return bien && !(await otro()).falta.length;
  };
  const foto = async (n) => fs.writeFileSync(path.join(salida, n), (await w.webContents.capturePage()).toPNG());
  ok((await audio()) === 'apagado', 'sin música en ningún diseño no se escucha nada');
  ok(await poner('musica-ahora'), 'Ajustes ya no avisa que falten partes en «musica-ahora»');
  ok(await hasta(() => enWeb('(() => { const a = __zmweb.pintor.audioActual(); return !!a && a.bandas.length === 64 && a.bandas.some((v) => v > 0.2); })()')), 'la música de la PC llega a la página, aunque el LCD no la use');
  ok(await hasta(() => enWeb("__zmweb.pintor.suena.titulo.startsWith('Midnight') && __zmweb.pintor.portadaImg.width === 160 && __zmweb.pintor.datos.cancionProgreso > 0")), 'y la canción, su avance y su portada');
  const n1 = await enWeb('__zmweb.pintor.audio.t'); await dormir(300);
  ok((await enWeb('__zmweb.pintor.audio.t')) > n1, 'el audio sigue llegando');
  await foto('60-musica.png');
  ok(await poner('clima-vivo'), 'Ajustes tampoco avisa en «clima-vivo»');
  ok(await hasta(() => enWeb('__zmweb.pintor.datos.climaCodigo === 2 && __zmweb.pintor.datos.climaTemp > 0')), 'el clima llega a la página'); await dormir(800); await foto('61-clima.png');
  // sin ciudad elegida, avisa y lleva a elegirla
  ok((await otro()).sinCiudad === true && !(await disp()).lista[0].sinCiudad, 'sabe qué dispositivo necesita la ciudad del clima');
  await js("document.getElementById('pildora').click()"); await dormir(150); await js("document.querySelectorAll('.disp-op')[1].click()"); await dormir(900);
  ok(await js("!!document.querySelector('#ahoraClima .sin-ciudad')"), 'Inicio avisa que falta la ciudad'); await captura('62-sin-ciudad.png');
  await js("document.querySelector('#ahoraClima button').click()"); await dormir(1200);
  ok(await js("document.activeElement.id === 'ajCiudad'"), 'y el botón lleva a buscarla');
  await js("(() => { const x = document.getElementById('ajCiudad'); x.value = 'Monterrey'; x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); })()"); await dormir(500);
  await js("document.querySelector('.resultados-clima button').click()"); await dormir(900);
  ok(((await js('window.zm.leerAjustes()')).ajustes.clima || {}).lat === 25.67 && !(await otro()).sinCiudad && (await js("document.getElementById('ajCiudadActual').textContent")).includes('Monterrey'), 'elegir la ciudad la guarda sin pulsar «Guardar ajustes»'); await captura('63-ciudad.png');
  // si un elemento falla, lo demas se sigue viendo
  await enWeb("(() => { const p = __zmweb.pintor; p.escena = () => { throw new Error('prueba'); }; })()"); await dormir(1500);
  ok(await enWeb('Object.keys(__zmweb.pintor.rotos).length > 0') && (await otro()).conectado, 'un elemento que falla no detiene la página');
  ok(await hasta(async () => (await audio()) === 'apagado'), 'sin música en pantalla se deja de escuchar');
  await poner('musica-barras'); ok(await hasta(async () => (await audio()) === 'escuchando'), 'y vuelve a escuchar si hace falta');
  ok(!errores.length, 'la página no tuvo errores ' + errores.slice(0, 2).join());
  w.destroy();
  ok(await hasta(async () => (await audio()) === 'apagado', 15000), 'al cerrar la página se deja de escuchar');
  await js("window.zm.accionDispositivo('olvidar', '" + (await otro()).id + "')"); await js('window.zm.guardarWeb({ activo: false })'); await dormir(500);
}

// Cambio automatico de cada dispositivo: reglas, carrusel, alertas, noche y transiciones de la pagina
async function probarCambio({ js, ok, captura, salida, cfg }) {
  const { BrowserWindow } = require('electron');
  const hasta = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 200) { try { if (await f()) return true; } catch (_) {} await dormir(200); } return false; };
  const disp = () => js('window.zm.leerDispositivos()'), otro = async () => (await disp()).lista.find((d) => !d.esLcd);
  await js('window.zm.guardarWeb({ activo: true })');
  const w = new BrowserWindow({ show: true, x: 0, y: 0, width: 320, height: 534, useContentSize: true, webPreferences: { partition: 'prueba-cambio' } });
  const enWeb = (c) => w.webContents.executeJavaScript(c);
  await w.loadURL(WEB(cfg));
  ok(await hasta(async () => (await otro()).conectado && await enWeb('__zmweb.version()')), 'se conecta una tablet');
  let d = await otro(), l;
  const lcd = (await disp()).lista[0].diseno;
  await js(`window.zm.editarDispositivo('${d.id}', { nombre: 'Tablet de prueba' })`);
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(500);
  await js("document.getElementById('pildora').click()"); await dormir(150);
  await js("document.querySelectorAll('.disp-op')[1].click()"); await dormir(900);
  await js("document.querySelector('.tarjeta-diseno[data-nombre=\"grande-reloj\"] .mini-boton').click()");
  ok(await hasta(async () => (await otro()).diseno === 'grande-reloj'), 'con su propio diseño');
  // reglas y carruseles suyos
  ok(await hasta(() => js("!!document.getElementById('autoActivo') && !!document.getElementById('listaCarruseles')")), 'con diseño propio, Inicio enseña sus reglas y carruseles');
  await enWeb("window.__tr = []; setInterval(function () { var t = __zmweb.transicion(); if (t && __tr[__tr.length - 1] !== t) __tr.push(t); if (!t && __tr[__tr.length - 1]) __tr.push(null); }, 30)");
  await js("window.zm.guardarCarruseles([{ id: 'w1', nombre: 'De la tablet', disenos: ['grande-reloj', 'gamer-hud'], segundos: 5, transicion: { tipo: 'circulo', ms: 1500 } }]).then(() => window.zm.activarCarrusel('w1'))");
  ok(await hasta(async () => (await otro()).diseno === 'gamer-hud', 12000) && (await disp()).lista[0].diseno === lcd, 'su carrusel cambia ese dispositivo y el LCD no');
  ok(await hasta(async () => (await enWeb('__tr')).includes('circulo')), 'la página hace la transición del carrusel');
  for (let i = 0; i < 40 && !(await enWeb('__zmweb.transicion()')); i++) await dormir(200);
  await dormir(750); fs.writeFileSync(path.join(salida, '50-transicion.png'), (await w.webContents.capturePage()).toPNG());
  await js("document.querySelector('.pestanas [data-vista=\"inicio\"]').click()"); ok(await hasta(() => js("document.querySelectorAll('#listaCarruseles .carrusel.activo').length === 1")), 'su carrusel sale activo en Inicio'); await dormir(900); await captura('51-inicio-propio.png');
  await js('window.zm.activarCarrusel(null)'); await dormir(500);
  ok(!(await otro()).disenos.some((x) => x.nombre === 'gamer-hud'), 'lo que pone el carrusel no entra a «De Tablet de prueba»');
  await js("document.querySelector('.tarjeta-diseno[data-nombre=\"gamer-hud\"] .mini-boton').click()"); await dormir(1500);
  await js("document.querySelector('.tarjeta-diseno[data-nombre=\"grande-reloj\"] .mini-boton').click()"); await dormir(1500);
  // Ajustes: elegir el dispositivo y «Propio»
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
  ok((await js("document.getElementById('ajCual').value")) === d.id && await js("document.getElementById('ajAlertas').closest('fieldset').disabled"), 'Ajustes abre con ese dispositivo, igual que el principal');
  await js("document.querySelector('[data-propio=\"alertas-si\"]').click(); document.querySelector('[data-propio=\"noche-si\"]').click()"); await dormir(200);
  const pon = (id, v) => js(`(() => { const i = document.getElementById('${id}'); if (i.type === 'checkbox') { if (i.checked !== ${JSON.stringify(v)}) i.click(); } else { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('change')); } })()`);
  for (const [id, v] of [['ajAlertas', true], ['ajAlLim0', 1], ['ajNoche', true], ['ajNocheDe', '00:00'], ['ajNocheA', '23:59'], ['ajNocheBr', 20]]) await pon(id, v);
  await js("document.getElementById('secCambio').scrollIntoView()"); await dormir(900); await captura('52-ajustes-cambio.png');
  await js("document.getElementById('btnGuardarAjustes').click()");
  ok(await hasta(async () => (await otro()).aviso === 'alerta'), 'su alerta se activa');
  ok(await hasta(() => enWeb("__tr.includes('desvanecer')")), 'y llega con su transición');
  l = (await disp()).lista;
  ok(l[1].diseno === 'grande-reloj' && l[0].diseno === lcd && !l[0].aviso && !(await js('window.zm.leerAjustes()')).ajustes.alertas.activo, 'solo en ese dispositivo, y su diseño elegido sigue siendo el mismo');
  ok(await hasta(() => enWeb('__zmweb.luz() === 20')) && Number(await enWeb("document.getElementById('noche').style.opacity")) > 0.4, 'su modo noche oscurece la página');
  await dormir(2500); fs.writeFileSync(path.join(salida, '53-alerta-noche.png'), (await w.webContents.capturePage()).toPNG());
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(900);
  ok((await js("document.getElementById('ahoraMotivo').textContent")).includes('Alerta') && (await js('window.__zm.nombre')) === 'grande-reloj', 'Inicio lo dice y el editor no cambia de diseño');
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
  await js("document.querySelector('[data-propio=\"alertas-no\"]').click(); document.querySelector('[data-propio=\"noche-no\"]').click(); document.getElementById('btnGuardarAjustes').click()");
  ok(await hasta(async () => !(await otro()).aviso && (await enWeb('__zmweb.luz()')) === 100), 'con «Igual que el principal» se quitan las dos');
  // la alerta del principal llega a los que no tienen la suya, aunque tengan su diseno
  const al = (await js('window.zm.leerAjustes()')).ajustes.alertas;
  await js(`window.zm.guardarAjustes({ alertas: ${JSON.stringify({ ...al, activo: true, reglas: [{ metrica: 'cpuTemp', mayorQue: 1, activo: true }] })} })`);
  ok(await hasta(async () => { const x = (await disp()).lista; return x[0].diseno === al.diseno && x[1].aviso === 'alerta' && x[1].diseno === 'grande-reloj'; }), 'la alerta del principal se ve en todos');
  await js(`window.zm.guardarAjustes({ alertas: ${JSON.stringify(al)} })`);
  ok(await hasta(async () => { const x = (await disp()).lista; return x[0].diseno === lcd && !x[1].aviso; }), 'y al terminar vuelve cada uno a lo suyo');
  // cada transicion, en la pagina
  await hasta(() => enWeb('!__zmweb.transicion()')); await dormir(1500);
  await enWeb('__tr.length = 0');
  const pr = await js("window.zm.probarTransicion({ tipo: 'voltear', ms: 600 })");
  ok(pr.otro && await hasta(async () => (await enWeb('__tr')).filter((x) => x === 'voltear').length === 2, 14000), '«▶ Probar» va a otro diseño y regresa en la página');
  ok((await otro()).diseno === 'grande-reloj' && await hasta(() => enWeb("document.getElementById('foto').hidden && document.getElementById('vista').style.transform === 'none'")), 'y todo queda como estaba');
  await js("document.querySelector('[data-vista=\"inicio\"]').click()"); await dormir(700);
  // con la tablet de principal, el LCD conserva su carrusel y lo sigue moviendo solo
  await js("document.getElementById('pildora').click()"); await dormir(150);
  await js("document.querySelectorAll('.disp-op')[0].click()"); await dormir(900);
  await js("window.zm.guardarCarruseles([{ id: 'l1', nombre: 'Del LCD', disenos: ['grande-reloj', 'gamer-hud'], segundos: 4, transicion: { tipo: 'zoom', ms: 400 } }]).then(() => window.zm.activarCarrusel('l1'))");
  await js(`window.zm.elegirDispositivo('${d.id}')`);
  await js(`window.zm.accionDispositivo('principal', '${d.id}')`);
  const vistos = new Set();
  ok(await hasta(async () => { const x = (await disp()).lista; vistos.add(x[0].diseno); return vistos.has('grande-reloj') && vistos.has('gamer-hud') && x[1].diseno === 'grande-reloj'; }, 14000), 'con otro principal, el LCD sigue con su carrusel');
  await js("window.zm.accionDispositivo('principal', 'lcd')");
  await js("window.zm.elegirDispositivo('lcd')");
  ok((await js('window.zm.leerCarruseles()')).activo === 'l1', 'y al volver a ser el principal también');
  await js('window.zm.activarCarrusel(null).then(() => window.zm.guardarCarruseles([]))');
  await js(`window.zm.abrirDiseno('${lcd}', { manual: true })`); await dormir(900);
  w.destroy();
  await js("document.getElementById('pildora').click()"); await dormir(150);
  await js("document.querySelectorAll('.disp-op')[0].click()"); await dormir(900);
  await js(`window.zm.accionDispositivo('olvidar', '${d.id}')`);
  await js('window.zm.guardarWeb({ activo: false })');
  await js("document.querySelector('[data-vista=\"ajustes\"]').click()"); await dormir(900);
}

async function correr(win, cfg) {
  win.webContents.on('console-message', (ev) => { const m = ev.message || ''; if (/error|uncaught/i.test(m) || ev.level === 'error' || ev.level === 3) console.error('[ventana] ' + m); });
  const js = (code) => win.webContents.executeJavaScript(code).catch((e) => { console.error('[js] fallo: ' + code.slice(0, 160)); throw e; });
  const salida = cfg.salida;
  fs.mkdirSync(salida, { recursive: true });
  const resultados = [];
  const ok = (cond, txt) => { resultados.push((cond ? 'OK   ' : 'FALLO') + ' ' + txt); if (!cond) console.error('FALLO: ' + txt); else if (cfg.solo) console.log('· ' + txt); };
  const captura = async (n) => fs.writeFileSync(path.join(salida, n), (await win.webContents.capturePage()).toPNG());
  const mouse = (type, x, y, modifiers = []) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, modifiers });

  // 1) espera a que haya vista previa y medidas
  for (let i = 0; i < 80; i++) {
    if (await js("!!(window.__zm && window.__zm.diseno && document.getElementById('previa').naturalWidth > 0 && window.__zm.limites.length)")) break;
    await dormir(250);
  }
  await dormir(1200);
  let ancho = 0;
  for (let i = 0; i < 20 && ancho !== 480; i++) { ancho = await js("document.getElementById('previa').naturalWidth"); if (ancho !== 480) await dormir(100); }
  ok(ancho === 480, 'la vista previa recibe cuadros del motor (480x480)');
  ok((await js("document.getElementById('estadoTxt').textContent")).includes('enviando'), 'LCD (simulado) conectado y enviando');
  if (cfg.solo) {
    await { web: probarWeb, cambio: probarCambio, medios: probarMedios }[cfg.solo]({ js, ok, captura, salida, cfg });
    console.log(resultados.join('\n'));
    app.exit(resultados.some((r) => r.startsWith('FALLO')) ? 1 : 0);
    return;
  }
  // 0) Inicio: dashboard con el LCD en vivo y la galeria
  ok(!(await js("document.getElementById('vistaInicio').hidden")), 'Zmatrix abre en Inicio');
  const nDis = (await js('window.zm.listarDisenos()')).length;
  ok((await js("document.querySelectorAll('.tarjeta-diseno').length")) === nDis, 'la galería muestra todos los diseños (' + nDis + ')');
  let conMini = 0;
  for (let i = 0; i < 40 && conMini < 3; i++) { await dormir(300); conMini = await js("[...document.querySelectorAll('.tarjeta-diseno img.miniatura')].filter(i => i.getAttribute('src')).length"); }
  ok(conMini >= 3, 'las miniaturas se generan (' + conMini + ')');
  ok((await js("document.querySelector('.tarjeta-diseno.actual')?.dataset.nombre")) === 'panel-cristal-alertas-temp', 'la tarjeta del diseño en el LCD está marcada');
  let srcInicio = '';
  for (let i = 0; i < 20 && !srcInicio; i++) { await dormir(150); srcInicio = await js("document.getElementById('previaInicio').getAttribute('src') || ''"); }
  ok(srcInicio.startsWith('blob:'), 'el Inicio muestra el LCD en vivo');
  await captura('00-inicio.png');
  // 0b) Galeria: grupos y arrastrar mosaicos (eventos de arrastre reales del navegador)
  {
    const arrastrar = (desde, hacia, x, y) => js(`(() => {
      const a = document.querySelector(${JSON.stringify(desde)}), b = document.querySelector(${JSON.stringify(hacia)});
      if (!a || !b) return false;
      const dt = new DataTransfer();
      const r = b.getBoundingClientRect();
      const px = ${x == null ? 'r.left + r.width / 2' : x}, py = ${y == null ? 'r.top + r.height / 2' : y};
      a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      b.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: px, clientY: py }));
      b.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: px, clientY: py }));
      a.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
      return true;
    })()`);
    const nombres = await js('window.zm.listarDisenos()');
    const [d1, d2] = nombres.filter((n) => n !== 'panel-cristal-alertas-temp');
    await js("document.getElementById('btnNuevoGrupo').click()"); await dormir(300);
    await js("document.getElementById('modalInput').value = 'Relojes'; document.getElementById('modalForm').requestSubmit()"); await dormir(600);
    ok((await js("[...document.querySelectorAll('.grupo-nombre')].map(e => e.textContent)")).includes('Relojes'), 'galería: se crea un grupo con nombre');
    const sel = (n) => `.tarjeta-diseno[data-nombre="${n}"]`;
    await arrastrar(sel(d1), '.gal-grupo[data-grupo="g1"] .tarjetas'); await dormir(500);
    await arrastrar(sel(d2), sel(d1), `r.left + 5`); await dormir(500); // a la izquierda de d1: queda antes
    let gal = await js('window.zm.leerGaleria()');
    ok(JSON.stringify(gal.grupos[0].disenos) === JSON.stringify([d2, d1]), 'galería: arrastrar mueve diseños al grupo y en el orden elegido (' + JSON.stringify(gal.grupos[0].disenos) + ')');
    ok((await js(`[...document.querySelectorAll('.gal-grupo[data-grupo="g1"] .tarjeta-diseno')].map(t => t.dataset.nombre).join('|')`)) === d2 + '|' + d1, 'galería: el grupo muestra sus diseños');
    ok((await js("document.querySelectorAll('.tarjeta-diseno').length")) === nDis, 'galería: ningún diseño se pierde ni se repite');
    await js(`document.querySelector('.gal-grupo[data-grupo="g1"] .grupo-plegar').click()`); await dormir(400);
    ok((await js('window.zm.leerGaleria()')).grupos[0].plegado === true && !(await js(`!!document.querySelector('.gal-grupo[data-grupo="g1"] .tarjetas')`)), 'galería: el grupo se pliega y se recuerda');
    await captura('00b-galeria-grupos.png');
    // arrastrar cerca del borde de abajo desplaza la vista sola; al soltar se detiene
    const scroll = await js(`(async () => {
      const t = document.querySelector('.tarjeta-diseno'), dt = new DataTransfer();
      let sc = document.getElementById('tarjetas');
      while (sc && !(['auto', 'scroll'].includes(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
      sc = sc || document.scrollingElement;
      sc.scrollTop = 0;
      const r = sc === document.scrollingElement ? { bottom: innerHeight } : sc.getBoundingClientRect();
      t.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      const antes = sc.scrollTop;
      for (let i = 0; i < 8; i++) { document.body.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 300, clientY: r.bottom - 10 })); await new Promise(f => setTimeout(f, 60)); }
      const durante = sc.scrollTop;
      t.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
      await new Promise(f => setTimeout(f, 200));
      const tras = sc.scrollTop; await new Promise(f => setTimeout(f, 200));
      const res = { antes, durante, quieto: sc.scrollTop === tras };
      sc.scrollTop = 0;
      return res;
    })()`);
    ok(scroll.durante > scroll.antes + 50 && scroll.quieto, 'galería: al arrastrar cerca del borde la vista se desplaza sola y se detiene al soltar (' + JSON.stringify(scroll) + ')');
    await js(`document.querySelector('.gal-grupo[data-grupo="g1"] .grupo-plegar').click()`); await dormir(300);
    await js(`document.querySelector('.gal-grupo[data-grupo="g1"] .grupo-cab .icono.peligro').click()`); await dormir(300);
    await js("document.getElementById('modalForm').requestSubmit()"); await dormir(600);
    gal = await js('window.zm.leerGaleria()');
    ok(gal.grupos.length === 0 && gal.sueltos.includes(d1) && gal.sueltos.includes(d2), 'galería: quitar el grupo no borra diseños (pasan a «Sin grupo»)');
    ok((await js('window.zm.listarDisenos()')).length === nDis, 'galería: el archivo de orden no aparece como diseño');
    // cambiar el nombre de un diseño desde su mosaico (y regresarlo con doble clic en el nombre)
    const posAntes = (await js('window.zm.leerGaleria()')).sueltos.indexOf(d2);
    await js(`document.querySelector('.tarjeta-diseno[data-nombre="${d2}"] .tarjeta-acciones button[title="Cambiar nombre"]').click()`); await dormir(300);
    await js("(() => { const i = document.getElementById('modalInput'); i.value = 'Prueba renombrado'; document.getElementById('modalForm').requestSubmit(); })()"); await dormir(1200);
    let lista = await js('window.zm.listarDisenos()');
    gal = await js('window.zm.leerGaleria()');
    ok(lista.includes('Prueba renombrado') && !lista.includes(d2) && gal.sueltos.indexOf('Prueba renombrado') === posAntes, 'cambiar nombre: el diseño se renombra y queda en su mismo lugar de la galería');
    ok(await js(`!!document.querySelector('.tarjeta-diseno[data-nombre="Prueba renombrado"]')`), 'cambiar nombre: el mosaico muestra el nombre nuevo');
    await captura('00c-renombrar.png');
    await js(`document.querySelector('.tarjeta-diseno[data-nombre="Prueba renombrado"] .tarjeta-nombre').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await dormir(300);
    await js(`(() => { const i = document.getElementById('modalInput'); i.value = ${JSON.stringify(d1)}; document.getElementById('modalForm').requestSubmit(); })()`); await dormir(300);
    ok((await js("document.getElementById('modalError').textContent")).includes('Ya existe'), 'cambiar nombre: no deja usar el nombre de otro diseño');
    await js(`(() => { const i = document.getElementById('modalInput'); i.value = ${JSON.stringify(d2)}; document.getElementById('modalForm').requestSubmit(); })()`); await dormir(1200);
    lista = await js('window.zm.listarDisenos()');
    ok(lista.includes(d2) && !lista.includes('Prueba renombrado'), 'cambiar nombre: doble clic en el nombre también funciona');
    await js("document.getElementById('aviso').hidden = true"); // que el aviso no tape las pruebas del editor
  }
  await js("document.getElementById('tabEditor').click()"); await dormir(1500);
  ok(!(await js("document.getElementById('vistaEditor').hidden")), 'la pestaña Editor abre el editor');
  ok(/\d/.test(await js("document.getElementById('tFps').textContent")), 'el pie muestra los fps');
  await captura('01-editor.png');

  // 2) clic y arrastre sobre la temperatura de la CPU
  const idx = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'valor' && e.metrica === 'cpuTemp')");
  const orig = await js(`({ ...window.__zm.diseno.elementos[${idx}] })`);
  const lim = await js(`window.__zm.limites[${idx}]`);
  const r = await js("(() => { const b = document.getElementById('lcd').getBoundingClientRect(); return { x: b.left, y: b.top }; })()");
  const esc = (await js("document.getElementById('lcd').getBoundingClientRect().width")) / 480;
  const px = r.x + (lim.x + lim.ancho / 2) * esc, py = r.y + (lim.y + lim.alto / 2) * esc;
  mouse('mouseDown', px, py); await dormir(60);
  for (let k = 1; k <= 10; k++) { mouse('mouseMove', px + k * 4, py + k * 3, ['control']); await dormir(25); }
  await dormir(300);
  // a media maniobra: el recorte del elemento va dentro de la caja verde (sin esperar al motor)
  const enVuelo = await js(`(() => { const f = document.querySelector('#fantasmas img'), c = document.getElementById('caja'); if (!f || document.getElementById('fantasmas').hidden) return null; const a = f.getBoundingClientRect(), b = c.getBoundingClientRect(); return { dx: (a.left + a.width / 2) - (b.left + b.width / 2), dy: (a.top + a.height / 2) - (b.top + b.height / 2) }; })()`);
  ok(enVuelo && Math.abs(enVuelo.dx) < 2 && Math.abs(enVuelo.dy) < 2, 'durante el arrastre el elemento va centrado en la caja (' + JSON.stringify(enVuelo) + ')');
  await captura('02a-en-vuelo.png');
  mouse('mouseUp', px + 40, py + 30, ['control']); await dormir(1500);
  ok(await js("document.getElementById('fantasmas').hidden"), 'al soltar, el recorte se quita y queda el elemento real');
  const mov = await js(`window.__zm.diseno.elementos[${idx}]`);
  ok((await js('window.__zm.sel')) === idx, 'clic en la pantalla selecciona el elemento de mas al frente');
  ok(Math.abs(mov.x - orig.x - 40 / esc) < 1.5 && Math.abs(mov.y - orig.y - 30 / esc) < 1.5, `arrastrar mueve el elemento (${orig.x},${orig.y}) -> (${mov.x},${mov.y})`);
  ok(!(await js("document.getElementById('caja').hidden")), 'se dibuja la caja de seleccion');
  await captura('02-arrastre.png');

  // 3) cambiar el color desde el inspector
  await js(`(() => { const i = [...document.querySelectorAll('#inspector input[type=text].mono')][0]; i.value = '#FF7A3D'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await dormir(600);
  ok((await js(`window.__zm.diseno.elementos[${idx}].color`)) === '#FF7A3D', 'el inspector cambia el color');
  await captura('03-inspector.png');

  // 3b) tirador de la esquina inferior derecha: agranda la letra
  const tam0 = await js(`window.__zm.diseno.elementos[${idx}].tam`);
  await dormir(1100); // espera las medidas nuevas
  const l2 = await js(`window.__zm.limites[${idx}]`);
  const qx = r.x + (l2.x + l2.ancho) * esc + 3, qy = r.y + (l2.y + l2.alto) * esc + 3;
  mouse('mouseDown', qx, qy); await dormir(60);
  for (let k = 1; k <= 8; k++) { mouse('mouseMove', qx + k * 5, qy + k * 4); await dormir(25); }
  mouse('mouseUp', qx + 40, qy + 32); await dormir(700);
  const tam1 = await js(`window.__zm.diseno.elementos[${idx}].tam`);
  ok(tam1 > tam0 * 1.2, `el tirador de la esquina agranda la letra (${tam0} -> ${tam1})`);
  await captura('03b-tamano.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400);
  ok((await js(`window.__zm.diseno.elementos[${idx}].tam`)) === tam0, 'Ctrl+Z deshace el cambio de tamaño');

  // 3b2) puntos de en medio: solo el ancho o solo el alto, y se quitan si no caben
  {
    const visibles = () => js("[...document.querySelectorAll('#caja .tir')].filter((t) => getComputedStyle(t).display !== 'none').map((t) => t.className.replace('tir ', '')).join()");
    ok((await visibles()) === 'nw,ne,sw,se', 'un texto no lleva puntos de en medio');
    const sel0 = await js('window.__zm.sel'), n0 = await js('window.__zm.diseno.elementos.length');
    await js("[...document.querySelectorAll('.paleta button')].find((b) => b.textContent.includes('Panel')).click()"); await dormir(1300);
    const yo = () => js('(() => { const e = window.__zm.diseno.elementos[window.__zm.sel]; return { x: e.x, y: e.y, ancho: e.ancho, alto: e.alto }; })()');
    ok((await visibles()) === 'nw,ne,sw,se,n,s,w,e', 'un panel lleva los cuatro puntos de en medio');
    await captura('03b2-puntos.png');
    const tirar = async (cual, dx, dy) => {
      const t = await js(`(() => { const b = document.querySelector('#caja .tir.${cual}').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      mouse('mouseDown', t.x, t.y); await dormir(60);
      for (let k = 1; k <= 6; k++) { mouse('mouseMove', t.x + dx * k / 6, t.y + dy * k / 6); await dormir(25); }
      mouse('mouseUp', t.x + dx, t.y + dy); await dormir(1200);
    };
    const a = await yo(); await tirar('e', 40, 25); const b = await yo();
    ok(b.ancho > a.ancho + 10 && b.alto === a.alto && b.x === a.x && b.y === a.y, `el de la derecha cambia solo el ancho (${a.ancho}×${a.alto} → ${b.ancho}×${b.alto})`);
    await tirar('n', 25, -40); const c = await yo();
    ok(c.alto > b.alto + 10 && c.ancho === b.ancho && c.x === b.x && Math.abs(c.y + c.alto - b.y - b.alto) <= 1, `el de arriba cambia solo el alto y abajo no se mueve (→ ${c.ancho}×${c.alto})`);
    // guias al cambiar el tamano: se deja a 3 px del borde de la pantalla y se pega; con Ctrl no
    const guia = async (cual, dx, dy, mods, foto) => {
      const t = await js(`(() => { const b = document.querySelector('#caja .tir.${cual}').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      mouse('mouseDown', t.x, t.y); await dormir(60);
      for (let k = 1; k <= 6; k++) { mouse('mouseMove', t.x + dx * k / 6, t.y + dy * k / 6, mods); await dormir(25); }
      const v = await js("({ v: !document.getElementById('guiaV').hidden, h: !document.getElementById('guiaH').hidden })");
      if (foto) { await dormir(400); await captura(foto); }
      mouse('mouseUp', t.x + dx, t.y + dy); await dormir(1200);
      return { ...v, fin: await js("document.getElementById('guiaV').hidden && document.getElementById('guiaH').hidden") };
    };
    const falta = (480 - c.x - c.ancho) * esc; // se queda a 3 px
    const g1 = await guia('e', falta - 3, 0, [], '03b5-guia.png'), h1 = await yo();
    ok(g1.v && !g1.h && g1.fin && h1.x + h1.ancho === 480 && h1.alto === c.alto, 'al cambiar el ancho aparece la guía y se pega (' + (h1.x + h1.ancho) + ')');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(1200);
    const g2 = await guia('e', falta - 3, 0, ['control']), h2 = await yo();
    ok(!g2.v && h2.x + h2.ancho < 480, 'con Ctrl no hay guías (' + (h2.x + h2.ancho) + ')');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(1200);
    const g3 = await guia('ne', falta - 3, -(c.y * esc) + 3, []), h3 = await yo();
    ok(g3.v && g3.h && h3.x + h3.ancho === 480 && h3.y === 0, 'una esquina se pega a lo ancho y a lo alto a la vez');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(1200);
    await tirar('s', 0, -(c.alto - 20) * esc); const e = await yo();
    ok(e.alto < 40 && (await visibles()) === 'nw,ne,sw,se,n,s', 'si queda muy bajito se quitan los de los lados (' + e.ancho + '×' + e.alto + ')');
    await captura('03b3-puntos-bajito.png');
    await tirar('se', -(e.ancho - 20) * esc, 0);
    ok((await visibles()) === 'nw,ne,sw,se', 'y muy pequeño, solo las esquinas');
    await captura('03b4-puntos-chico.png');
    for (let k = 0; k < 5; k++) { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(300); }
    ok((await js('window.__zm.diseno.elementos.length')) === n0, 'Ctrl+Z los deshace');
    // un texto crece parejo: tambien se pega
    await js(`window.__zmf.seleccionar(${sel0})`); await dormir(1200);
    const lt = await js(`window.__zm.limites[${sel0}]`);
    const t0 = await js(`JSON.stringify(window.__zm.diseno.elementos[${sel0}])`);
    const g4 = await guia('se', 0, 0, []), metas = [];
    ok(t0 === await js(`JSON.stringify(window.__zm.diseno.elementos[${sel0}])`), 'un clic en una esquina no cambia nada');
    for (let k = 4; k < 60 && !metas.length; k += 4) { const r4 = await guia('se', k, k * lt.alto / lt.ancho, []); if (r4.v || r4.h) metas.push(k); win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(900); }
    ok(g4.fin && metas.length === 1, 'un texto también se pega a las guías al agrandarlo');
    ok(t0 === await js(`JSON.stringify(window.__zm.diseno.elementos[${sel0}])`), 'y Ctrl+Z lo deja como estaba');
  }

  // 3c) fuente y grosor propios del elemento
  const hayOrbitron = await js(`(() => { const s = [...document.querySelectorAll('#inspector select')].find(x => x.options[0] && x.options[0].text.startsWith('Del diseño (')); if (!s || ![...s.options].some(o => o.value === 'Orbitron')) return false; s.value = 'Orbitron'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await dormir(500);
  ok(hayOrbitron && (await js(`window.__zm.diseno.elementos[${idx}].fuente`)) === 'Orbitron', 'el inspector cambia la fuente del elemento (fuentes incluidas listadas)');
  await js(`(() => { const s = [...document.querySelectorAll('#inspector select')].find(x => [...x.options].some(o => o.text === 'Extra negrita')); s.value = '900'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await dormir(500);
  ok((await js(`window.__zm.diseno.elementos[${idx}].peso`)) === 900, 'el grosor de la letra se puede elegir');
  ok((await js("getComputedStyle(document.querySelector('.muestra-fuente')).fontFamily")).includes('Orbitron'), 'la muestra de la fuente usa la fuente elegida');
  await captura('03c-fuente.png');

  // 3d) escalado de Windows al 125 % y ventana chica: la caja debe seguir pegada al elemento
  win.setSize(1200, 760); win.webContents.setZoomFactor(1.25); await dormir(1500);
  const z = 1.25;
  const medida = await js(`(() => { const r = document.getElementById('lcd').getBoundingClientRect(); const c = document.getElementById('caja').getBoundingClientRect(); return { r: { x: r.left, y: r.top, w: r.width }, c: { x: c.left, y: c.top, w: c.width, h: c.height } }; })()`);
  ok(medida.r.w < 576 && medida.r.w >= 240, 'la pantalla se ajusta al espacio disponible (' + Math.round(medida.r.w) + ' px)');
  const e2 = medida.r.w / 480;
  const l3 = await js(`window.__zm.limites[${idx}]`);
  const esperadoX = medida.r.x + l3.x * e2 - 3, esperadoY = medida.r.y + l3.y * e2 - 3;
  ok(Math.abs(medida.c.x - esperadoX) < 2 && Math.abs(medida.c.y - esperadoY) < 2 && Math.abs(medida.c.w - (l3.ancho * e2 + 6)) < 2,
    `la caja coincide con el elemento con zoom 125 % (dif ${(medida.c.x - esperadoX).toFixed(1)}, ${(medida.c.y - esperadoY).toFixed(1)})`);
  const hidx = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'hora' && e.formato === 'h:mm')");
  const l4 = await js(`window.__zm.limites[${hidx}]`);
  const o3 = await js(`({ ...window.__zm.diseno.elementos[${hidx}] })`);
  // sendInputEvent usa px de ventana (px CSS x zoom)
  const sx = (medida.r.x + (l4.x + l4.ancho / 2) * e2) * z, sy = (medida.r.y + (l4.y + l4.alto / 2) * e2) * z;
  mouse('mouseDown', sx, sy); await dormir(60);
  for (let k = 1; k <= 10; k++) { mouse('mouseMove', sx + k * 5, sy + k * 2, ['control']); await dormir(25); }
  mouse('mouseUp', sx + 50, sy + 20, ['control']); await dormir(700);
  ok((await js('window.__zm.sel')) === hidx, 'con zoom, el clic selecciona el elemento bajo el ratón');
  const m3 = await js(`window.__zm.diseno.elementos[${hidx}]`);
  const dxEsp = 50 / z / e2, dyEsp = 20 / z / e2;
  ok(Math.abs(m3.x - o3.x - dxEsp) < 1.5 && Math.abs(m3.y - o3.y - dyEsp) < 1.5, `con zoom el elemento sigue al ratón (movió ${(m3.x - o3.x).toFixed(1)},${(m3.y - o3.y).toFixed(1)}; esperado ${dxEsp.toFixed(1)},${dyEsp.toFixed(1)})`);
  await dormir(1200);
  const c4 = await js(`(() => { const r = document.getElementById('lcd').getBoundingClientRect(); const c = document.getElementById('caja').getBoundingClientRect(); const l = window.__zm.limites[${hidx}]; const e = r.width / 480; return { dx: c.left - (r.left + l.x * e - 3), dy: c.top - (r.top + l.y * e - 3) }; })()`);
  ok(Math.abs(c4.dx) < 2 && Math.abs(c4.dy) < 2, `después de mover, la caja sigue alineada (dif ${c4.dx.toFixed(1)}, ${c4.dy.toFixed(1)})`);
  // la tinta blanca de la hora en la vista previa cae dentro de su caja (no solo coinciden las cuentas)
  let tinta;
  for (let intento = 0; intento < 12; intento++) {
    tinta = await js(`(() => { const img = document.getElementById('previa'); const c = document.createElement('canvas'); c.width = c.height = 480; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 480, 480);
    const l = window.__zm.limites[${hidx}]; const d = x.getImageData(0, 0, 480, 480).data; let x0 = 999, y0 = 999, x1 = -1, y1 = -1;
    for (let y = Math.max(0, Math.floor(l.y) - 6); y < Math.min(480, l.y + l.alto + 6); y++) for (let k = Math.max(0, Math.floor(l.x) - 6); k < Math.min(480, l.x + l.ancho + 6); k++) { const i = (y * 480 + k) * 4; if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) { x0 = Math.min(x0, k); y0 = Math.min(y0, y); x1 = Math.max(x1, k); y1 = Math.max(y1, y); } }
    return { l, tinta: [x0, y0, x1, y1] }; })()`);
    if (tinta.tinta[2] > 0) break;
    await dormir(150);
  }
  const [tx0, ty0, tx1, ty1] = tinta.tinta, L = tinta.l;
  ok(tx1 > 0 && Math.abs(ty0 - L.y) <= 3 && Math.abs(ty1 + 1 - (L.y + L.alto)) <= 3 && Math.abs(tx0 - L.x) <= 4 && Math.abs(tx1 + 1 - (L.x + L.ancho)) <= 4,
    `la caja coincide con lo que se ve en la vista previa (tinta ${tinta.tinta.join(',')} / caja ${L.x},${L.y},${(L.x + L.ancho).toFixed(1)},${(L.y + L.alto).toFixed(1)})`);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400);
  await captura('03d-zoom.png');
  win.webContents.setZoomFactor(1); win.setSize(1440, 900); await dormir(1200);

  // 3e) seleccion multiple: recuadro con Ctrl, mover y escalar en bloque, alinear, Ctrl+clic, capas y Ctrl+A
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await dormir(300);
  const didx = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'hora' && e.formato === 'A')"); // AM/PM
  await dormir(1200);
  const R = await js("(() => { const r = document.getElementById('lcd').getBoundingClientRect(); return { x: r.left, y: r.top, e: r.width / 480 }; })()");
  const LH = await js(`window.__zm.limites[${hidx}]`), LD = await js(`window.__zm.limites[${didx}]`);
  const scr = (x, y) => [R.x + x * R.e, R.y + y * R.e];
  // recuadro (con Ctrl) que toca la hora y la fecha
  const [m0x, m0y] = scr(Math.min(LH.x, LD.x) + 4, Math.min(LH.y, LD.y) + 4);
  const [m1x, m1y] = scr(Math.min(LH.x, LD.x) + 30, Math.max(LH.y + LH.alto, LD.y + LD.alto) - 2);
  mouse('mouseDown', m0x, m0y, ['control']); await dormir(50);
  for (let k = 1; k <= 8; k++) { mouse('mouseMove', m0x + (m1x - m0x) * k / 8, m0y + (m1y - m0y) * k / 8, ['control']); await dormir(25); }
  ok(!(await js("document.getElementById('marco').hidden")), 'Ctrl + arrastrar dibuja el recuadro de selección');
  await captura('13-recuadro.png');
  mouse('mouseUp', m1x, m1y, ['control']); await dormir(500);
  const g1 = await js('({ sel: window.__zm.sel, grupo: window.__zm.grupo })');
  ok(g1.sel === 'grupo' && g1.grupo.includes(hidx) && g1.grupo.includes(didx), 'el recuadro selecciona los elementos que toca (' + JSON.stringify(g1.grupo) + ')');
  ok((await js("document.querySelectorAll('#subcajas .subcaja').length")) === g1.grupo.length, 'cada elemento del grupo lleva su contorno');
  ok((await js("document.querySelector('#inspector .ins-nombre').textContent")).includes('elementos'), 'el inspector muestra el conjunto');
  // mover el conjunto
  const antes = await js(`window.__zm.grupo.map(i => ({ ...window.__zm.diseno.elementos[i] }))`);
  const [gx, gy] = scr(LH.x + LH.ancho / 2, LH.y + LH.alto / 2);
  mouse('mouseDown', gx, gy); await dormir(50);
  for (let k = 1; k <= 8; k++) { mouse('mouseMove', gx + k * 4, gy + k * 3, ['control']); await dormir(25); }
  await dormir(300);
  ok((await js("document.querySelectorAll('#fantasmas img').length")) === g1.grupo.length, 'al arrastrar el grupo, cada elemento viaja con el ratón');
  await captura('14-grupo-moviendo.png');
  mouse('mouseUp', gx + 32, gy + 24, ['control']); await dormir(800);
  const despues = await js(`window.__zm.grupo.map(i => ({ ...window.__zm.diseno.elementos[i] }))`);
  const desp = despues.map((e, k) => [e.x - antes[k].x, e.y - antes[k].y]);
  ok(desp.every(([dx, dy]) => Math.abs(dx - desp[0][0]) < 0.6 && Math.abs(dy - desp[0][1]) < 0.6 && Math.abs(dx - 32 / R.e) < 1.5), 'el grupo se mueve en bloque (' + JSON.stringify(desp) + ')');
  // escalar el conjunto desde la esquina inferior derecha
  await dormir(1200);
  const tams0 = await js(`window.__zm.grupo.map(i => window.__zm.diseno.elementos[i].tam || 0)`);
  const caja = await js("(() => { const b = document.getElementById('caja').getBoundingClientRect(); return { r: b.right, b: b.bottom }; })()");
  mouse('mouseDown', caja.r - 1.5, caja.b - 1.5); await dormir(50);
  for (let k = 1; k <= 8; k++) { mouse('mouseMove', caja.r - 1.5 + k * 12, caja.b - 1.5 + k * 8); await dormir(25); }
  mouse('mouseUp', caja.r + 94, caja.b + 62); await dormir(800);
  const tams1 = await js(`window.__zm.grupo.map(i => window.__zm.diseno.elementos[i].tam || 0)`);
  const ratios = tams1.map((t, k) => (tams0[k] ? t / tams0[k] : null)).filter((x) => x);
  ok(ratios.length >= 2 && ratios.every((r) => r > 1.1 && Math.abs(r - ratios[0]) < 0.12), 'las esquinas agrandan todo el conjunto parejo (' + ratios.map((r) => r.toFixed(2)).join(', ') + ')');
  await captura('15-grupo-escalado.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(200);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(600);
  ok(JSON.stringify(await js(`window.__zm.grupo.map(i => ({ ...window.__zm.diseno.elementos[i] }))`)) === JSON.stringify(antes), 'Ctrl+Z deshace el escalado y el movimiento del grupo');
  // alinear a la izquierda: hora y fecha (centradas) quedan con el mismo borde izquierdo
  await js(`window.__zmf.seleccionarVarios([${hidx}, ${didx}])`); await dormir(1300);
  const ant = await js(`({ lh: window.__zm.limites[${hidx}], ld: window.__zm.limites[${didx}], xh: window.__zm.diseno.elementos[${hidx}].x, xd: window.__zm.diseno.elementos[${didx}].x })`);
  await js("[...document.querySelectorAll('#inspector button')].find(b => b.textContent.includes('Izq.')).click()");
  await dormir(300);
  const nuevoX = await js(`[window.__zm.diseno.elementos[${hidx}].x, window.__zm.diseno.elementos[${didx}].x]`);
  const izq = Math.min(ant.lh.x, ant.ld.x);
  const esperado = [ant.xh + (izq - ant.lh.x), ant.xd + (izq - ant.ld.x)];
  ok(Math.abs(nuevoX[0] - esperado[0]) < 0.6 && Math.abs(nuevoX[1] - esperado[1]) < 0.6, 'Alinear a la izquierda lleva cada uno al borde izquierdo del conjunto (' + nuevoX.join(', ') + ')');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400);
  // Ctrl+clic quita uno del grupo
  await dormir(1000);
  const LH2 = await js(`window.__zm.limites[${hidx}]`);
  const [hx2, hy2] = scr(LH2.x + LH2.ancho / 2, LH2.y + LH2.alto / 2);
  mouse('mouseDown', hx2, hy2, ['control']); await dormir(40); mouse('mouseUp', hx2, hy2, ['control']); await dormir(400);
  ok((await js('window.__zm.sel')) === didx, 'Ctrl+clic quita un elemento de la selección');
  // capas: arrastrar la fecha hasta arriba de la lista (al frente)
  const objFecha = await js(`JSON.stringify(window.__zm.diseno.elementos[${didx}])`);
  const n = await js('window.__zm.diseno.elementos.length');
  await js(`(() => {
    const desde = document.querySelector('#capas li[data-i="${didx}"]'), hasta = document.querySelector('#capas li');
    const dt = new DataTransfer();
    desde.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    const r = hasta.getBoundingClientRect();
    hasta.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 2 }));
    hasta.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 2 }));
    desde.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  })()`);
  await dormir(500);
  ok((await js(`JSON.stringify(window.__zm.diseno.elementos[${n - 1}])`)) === objFecha, 'arrastrar en Capas cambia el orden (la fecha pasó al frente)');
  ok((await js('window.__zm.sel')) === n - 1, 'la selección sigue al elemento movido en Capas');
  await captura('16-capas-reordenadas.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(500);
  ok((await js(`JSON.stringify(window.__zm.diseno.elementos[${didx}])`)) === objFecha, 'Ctrl+Z regresa el orden de las capas');
  // 3f) copiar y pegar estilo: la hora le pasa su look a un texto (sin moverlo ni cambiarle el texto)
  const tidx = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'texto')");
  await js(`window.__zmf.seleccionar(${hidx})`); await dormir(200);
  const fuenteH = await js(`({ ...window.__zm.diseno.elementos[${hidx}] })`);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'C', modifiers: ['control', 'shift'] }); await dormir(300);
  const textoAntes = await js(`({ ...window.__zm.diseno.elementos[${tidx}] })`);
  await js(`window.__zmf.seleccionar(${tidx})`); await dormir(200);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'V', modifiers: ['control', 'shift'] }); await dormir(500);
  const textoDesp = await js(`({ ...window.__zm.diseno.elementos[${tidx}] })`);
  ok(textoDesp.tam === fuenteH.tam && textoDesp.color === fuenteH.color && textoDesp.fuente === fuenteH.fuente && textoDesp.peso === fuenteH.peso,
    `pegar estilo copia tamaño, color y fuente (${textoDesp.tam}/${textoDesp.color}/${textoDesp.fuente})`);
  ok(textoDesp.x === textoAntes.x && textoDesp.y === textoAntes.y && textoDesp.texto === textoAntes.texto, 'pegar estilo no mueve el elemento ni cambia su texto');
  await captura('16b-estilo-pegado.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400);
  ok(JSON.stringify(await js(`window.__zm.diseno.elementos[${tidx}]`)) === JSON.stringify(textoAntes), 'Ctrl+Z deshace el pegado de estilo');
  // "Pegar…": elegir propiedades (solo el color) en un valor
  await js(`window.__zmf.seleccionar(${idx})`); await dormir(200);
  const valAntes = await js(`({ ...window.__zm.diseno.elementos[${idx}] })`);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'V', modifiers: ['control', 'alt'] }); await dormir(400);
  ok(!(await js("document.getElementById('modalEstilo').hidden")), 'Pegar… abre la lista de propiedades compatibles');
  const nCompat = await js("document.querySelectorAll('#modalEstiloLista input[data-k]').length");
  await captura('16c-pegar-elegir.png');
  await js("(() => { for (const c of document.querySelectorAll('#modalEstiloLista input[data-k]')) c.checked = c.dataset.k === 'color'; document.getElementById('modalEstiloSi').click(); })()");
  await dormir(500);
  const valDesp = await js(`({ ...window.__zm.diseno.elementos[${idx}] })`);
  ok(nCompat >= 5 && valDesp.color === fuenteH.color && valDesp.tam === valAntes.tam && valDesp.fuente === valAntes.fuente, `elegir solo «Color» pega solo el color (${nCompat} compatibles)`);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(300);
  // 3g) iconos: agregar, elegir otro en el selector visual
  const nAntesIcono = await js('window.__zm.diseno.elementos.length');
  await js("[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('Icono')).click()"); await dormir(800);
  let nIconos = 0;
  for (let i = 0; i < 20 && nIconos < 20; i++) { await dormir(150); nIconos = await js("document.querySelectorAll('.rejilla-iconos .boton-icono').length"); }
  ok(nIconos >= 20, 'el selector muestra los iconos (' + nIconos + ')');
  const ic0 = await js('window.__zm.diseno.elementos[window.__zm.sel]');
  ok(ic0.tipo === 'icono' && ic0.animacion === 'girar' && ic0.metrica === 'cpuFan', 'el icono nuevo es un ventilador que gira con el ventilador del CPU');
  await js("document.querySelector('.rejilla-iconos .boton-icono[aria-label=\"Bomba\"]').click()"); await dormir(1300);
  ok((await js('window.__zm.diseno.elementos[window.__zm.sel].icono')) === 'bomba', 'elegir otro icono en el selector');
  const lic = await js('window.__zm.limites[window.__zm.sel]');
  ok(lic && Math.abs(lic.ancho - 72) < 1 && Math.abs(lic.x + lic.ancho / 2 - 240) < 1, 'el icono se mide centrado en su posición');
  await captura('16d-icono.png');
  await js("document.activeElement.blur()");
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); await dormir(400);
  ok((await js('window.__zm.diseno.elementos.length')) === nAntesIcono, 'el icono se elimina');

  // Ctrl+A
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await dormir(200);
  await dormir(1200);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: ['control'] }); await dormir(400);
  ok((await js("window.__zm.sel === 'grupo' ? window.__zm.grupo.length : 0")) > 10, 'Ctrl+A selecciona todo (' + (await js('window.__zm.grupo.length')) + ')');
  await captura('17-todo.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await dormir(300);

  // 4) agregar un arco desde la paleta, deshacer y rehacer
  const n0 = await js('window.__zm.diseno.elementos.length');
  await js("[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('Arco')).click()");
  await dormir(700);
  ok((await js('window.__zm.diseno.elementos.length')) === n0 + 1, 'la paleta agrega un arco');
  ok((await js('window.__zm.diseno.elementos[window.__zm.sel].tipo')) === 'arco', 'el arco nuevo queda seleccionado');
  await captura('04-arco-nuevo.png');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(300);
  ok((await js('window.__zm.diseno.elementos.length')) === n0, 'Ctrl+Z deshace el arco');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Y', modifiers: ['control'] }); await dormir(300);
  ok((await js('window.__zm.diseno.elementos.length')) === n0 + 1, 'Ctrl+Y lo rehace');
  // flechas mueven 1 px (primero se selecciona el arco desde la lista de capas: la primera es la del frente)
  await js("document.querySelector('#capas .capa').click()"); await dormir(200);
  ok((await js('window.__zm.diseno.elementos[window.__zm.sel].tipo')) === 'arco', 'clic en la lista de capas selecciona');
  const xa = await js('window.__zm.diseno.elementos[window.__zm.sel].x');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Right' }); await dormir(200);
  ok((await js('window.__zm.diseno.elementos[window.__zm.sel].x')) === xa + 1, 'la flecha derecha mueve 1 px');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); await dormir(300);
  ok((await js('window.__zm.diseno.elementos.length')) === n0, 'Supr elimina el elemento');

  // 4b) panel nuevo: opacidad en porcentaje
  await js("[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('Panel')).click()");
  await dormir(600);
  await js(`(() => { const i = document.querySelector('#inspector .campo.pct input[type=number]'); i.value = '35'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await dormir(400);
  ok((await js('window.__zm.diseno.elementos[window.__zm.sel].opacidad')) === 0.35, 'la opacidad del panel se escribe en % (35 % -> 0.35)');
  ok((await js("document.querySelector('#inspector .campo.pct input[type=range]').value")) === '35', 'el deslizador de opacidad sigue al número');
  await captura('04b-opacidad.png');
  await js("document.getElementById('lcd').focus(); document.activeElement.blur()");
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); await dormir(300);
  ok((await js('window.__zm.diseno.elementos.length')) === n0, 'Supr elimina el panel');

  // 4c) bloquear, grupos con nombre, Alt+arrastrar, guias magneticas y elementos nuevos
  {
    const tecla = (k, mods = []) => win.webContents.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: mods });
    const centro = async (i) => {
      const r = await js("(() => { const b = document.getElementById('lcd').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width }; })()");
      const l = await js(`window.__zm.limites[${i}]`);
      const k = r.w / 480;
      return { x: r.x + (l.x + l.ancho / 2) * k, y: r.y + (l.y + l.alto / 2) * k };
    };
    const iT = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'valor' && e.metrica === 'cpuTemp')");
    const iG = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'valor' && e.metrica === 'gpuTemp')");
    const nA = await js('window.__zm.diseno.elementos.length');
    // bloquear con Ctrl+L: ya no se elige en la pantalla
    await js(`window.__zmf.seleccionar(${iT})`); await dormir(200);
    await js("document.activeElement && document.activeElement.blur()");
    tecla('L', ['control']); await dormir(300);
    ok((await js(`window.__zm.diseno.elementos[${iT}].bloqueado`)) === true, 'Ctrl+L bloquea el elemento');
    ok(await js("!!document.querySelector('#capas .capa.bloqueada .candado.activo')"), 'la capa bloqueada muestra el candado');
    await js("window.__zmf.seleccionar('diseno')"); await dormir(200);
    let c = await centro(iT);
    mouse('mouseDown', c.x, c.y); await dormir(60); mouse('mouseUp', c.x, c.y); await dormir(300);
    ok((await js('window.__zm.sel')) !== iT, 'un elemento bloqueado no se elige con clic en la pantalla');
    await js(`window.__zmf.seleccionar(${iT})`); await dormir(150);
    tecla('L', ['control']); await dormir(300);
    ok(!(await js(`window.__zm.diseno.elementos[${iT}].bloqueado`)), 'Ctrl+L otra vez lo desbloquea');
    // agrupar con nombre (Ctrl+G)
    await js(`window.__zmf.seleccionarVarios([${iT}, ${iG}])`); await dormir(200);
    tecla('G', ['control']); await dormir(400);
    ok(!(await js("document.getElementById('modal').hidden")), 'Ctrl+G pide el nombre del grupo');
    await js("(() => { const i = document.getElementById('modalInput'); i.value = 'Temperaturas'; document.getElementById('modalForm').requestSubmit(); })()"); await dormir(800);
    const miembros = await js("window.__zmf.miembrosGrupo('Temperaturas')");
    ok(miembros.length === 2 && miembros[1] - miembros[0] === 1, 'el grupo tiene sus 2 elementos juntos en las capas');
    ok((await js("document.querySelector('#capas .capa-grupo')?.textContent || ''")).includes('Temperaturas'), 'la lista de capas muestra el grupo con su nombre');
    await captura('04c-grupo.png');
    await js("window.__zmf.seleccionar('diseno')"); await dormir(300);
    for (let k = 0; k < 20 && !(await js(`!!window.__zm.limites[${miembros[0]}]`)); k++) await dormir(150);
    c = await centro(miembros[0]);
    mouse('mouseDown', c.x, c.y); await dormir(60); mouse('mouseUp', c.x, c.y); await dormir(300);
    ok((await js("window.__zm.sel === 'grupo' && window.__zm.grupo.length === 2")), 'clic en un miembro elige el grupo entero');
    win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(c.x), y: Math.round(c.y), button: 'left', clickCount: 2 });
    win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(c.x), y: Math.round(c.y), button: 'left', clickCount: 2 }); await dormir(300);
    ok((await js('window.__zm.sel')) === miembros[0], 'doble clic elige solo ese elemento del grupo');
    tecla('Z', ['control']); await dormir(500);
    ok((await js("window.__zm.diseno.elementos.filter(e => e.grupo).length")) === 0, 'Ctrl+Z deshace el grupo');
    // Alt + arrastrar: copia
    for (let k = 0; k < 20 && !(await js(`!!window.__zm.limites[${iT}]`)); k++) await dormir(150);
    await js(`window.__zmf.seleccionar(${iT})`); await dormir(200);
    const xT = await js(`window.__zm.diseno.elementos[${iT}].x`);
    c = await centro(iT);
    mouse('mouseDown', c.x, c.y, ['alt']); await dormir(60);
    for (let k = 1; k <= 8; k++) { mouse('mouseMove', c.x + k * 5, c.y + k * 4, ['alt', 'control']); await dormir(25); }
    mouse('mouseUp', c.x + 40, c.y + 32, ['alt']); await dormir(700);
    ok((await js('window.__zm.diseno.elementos.length')) === nA + 1, 'Alt + arrastrar crea una copia');
    ok((await js(`window.__zm.diseno.elementos[${iT}].x`)) === xT && (await js(`window.__zm.diseno.elementos[${iT + 1}].x`)) !== xT, 'el original se queda y la copia se mueve');
    await captura('04d-alt-copia.png');
    tecla('Z', ['control']); await dormir(500);
    ok((await js('window.__zm.diseno.elementos.length')) === nA, 'Ctrl+Z quita la copia');
    // guias magneticas
    const g1 = await js("window.__zmf.guiasMagneticas({ l0: { x: 234.5, y: 40, ancho: 6, alto: 6 }, indices: [] }, 0, 0)");
    ok(g1.x != null && Math.abs(g1.dx) <= 6 && [234.5, 237.5, 240.5].some((q) => Math.abs(q + g1.dx - g1.x) < 0.01), 'guía magnética: borde o centro se pega a la línea más cercana (' + JSON.stringify(g1) + ')');
    for (let k = 0; k < 20 && !(await js(`!!window.__zm.limites[${iG}]`)); k++) await dormir(150);
    const lg = await js(`window.__zm.limites[${iG}]`);
    const g2 = await js(`window.__zmf.guiasMagneticas({ l0: { x: ${lg.x + lg.ancho + 2}, y: 3, ancho: 30, alto: 10 }, indices: [] }, 0, 0)`);
    ok(g2.x != null && Math.abs(g2.dx) <= 6, 'guía magnética: se pega al borde de otro elemento (' + JSON.stringify(g2) + ')');
    // elementos nuevos: grafica, cancion y portada
    for (const nombre of ['Gráfica', 'Canción', 'Portada']) {
      await js(`[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('${nombre}')).click()`); await dormir(700);
      let l = null;
      for (let k = 0; k < 20 && !(l && l.ancho > 0); k++) { await dormir(150); l = await js('window.__zm.limites[window.__zm.sel]'); }
      ok(l && l.ancho > 0, `«${nombre}» se agrega y se puede elegir`);
    }
    await dormir(800);
    await captura('04e-nuevos.png');
    for (let k = 0; k < 3; k++) { tecla('Z', ['control']); await dormir(300); }
    ok((await js('window.__zm.diseno.elementos.length')) === nA, 'Ctrl+Z quita los elementos nuevos');
    // lo seleccionado se arrastra aunque otra capa quede encima (antes se elegia la de arriba)
    {
      const original = await js('JSON.stringify(window.__zm.diseno)');
      const abajo = Math.min(iT, iG), arriba = Math.max(iT, iG);
      await js(`(() => { const d = window.__zm.diseno, a = d.elementos[${abajo}], b = d.elementos[${arriba}]; b.x = a.x; b.y = a.y; b.alinear = a.alinear; window.zm.enviarDiseno(d); })()`);
      await dormir(1800);
      const otro = await js(`window.__zm.diseno.elementos.findIndex((e, i) => i !== ${abajo} && i !== ${arriba} && e.activo !== false && !e.bloqueado && window.__zm.limites[i] && window.__zmf.bajoPuntero({ x: window.__zm.limites[i].x + 1, y: window.__zm.limites[i].y + 1 }) === i)`);
      const arrastrar = async (c, dx, dy) => {
        mouse('mouseDown', c.x, c.y); await dormir(60);
        for (let k = 1; k <= 6; k++) { mouse('mouseMove', c.x + dx * k / 6, c.y + dy * k / 6, ['control']); await dormir(25); }
        mouse('mouseUp', c.x + dx, c.y + dy); await dormir(500);
      };
      ok((await js(`window.__zmf.bajoPuntero({ x: window.__zm.limites[${abajo}].x + window.__zm.limites[${abajo}].ancho / 2, y: window.__zm.limites[${abajo}].y + window.__zm.limites[${abajo}].alto / 2 })`)) === arriba, 'prueba: hay otra capa encima del elemento');
      await js(`window.__zmf.seleccionar(${abajo})`); await dormir(200);
      const x0 = await js(`[window.__zm.diseno.elementos[${abajo}].x, window.__zm.diseno.elementos[${arriba}].x]`);
      c = await centro(abajo);
      await arrastrar(c, 30, 0);
      const x1 = await js(`[window.__zm.diseno.elementos[${abajo}].x, window.__zm.diseno.elementos[${arriba}].x]`);
      ok(x1[0] !== x0[0] && x1[1] === x0[1] && (await js('window.__zm.sel')) === abajo, 'arrastrar mueve el elemento seleccionado aunque otra capa esté encima (' + x0 + ' → ' + x1 + ')');
      tecla('Z', ['control']); await dormir(1500);
      c = await centro(abajo);
      mouse('mouseDown', c.x, c.y); await dormir(60); mouse('mouseUp', c.x, c.y); await dormir(300);
      ok((await js('window.__zm.sel')) === arriba, 'un clic sin arrastrar sí elige la capa de arriba');
      if (otro >= 0) {
        await js(`window.__zmf.seleccionarVarios([${abajo}, ${otro}])`); await dormir(300);
        const g0 = await js(`[${abajo}, ${otro}, ${arriba}].map(i => window.__zm.diseno.elementos[i].x)`);
        c = await centro(abajo);
        await arrastrar(c, 24, 0);
        const g1 = await js(`[${abajo}, ${otro}, ${arriba}].map(i => window.__zm.diseno.elementos[i].x)`);
        ok(g1[0] !== g0[0] && g1[1] !== g0[1] && g1[2] === g0[2] && (await js("window.__zm.sel === 'grupo'")), 'arrastrar un conjunto lo mueve entero aunque otra capa esté encima (' + g0 + ' → ' + g1 + ')');
        tecla('Z', ['control']); await dormir(400);
      } else ok(false, 'prueba: no encontré un tercer elemento para el conjunto');
      await js(`window.__zm.diseno = JSON.parse(${JSON.stringify(original)}); window.zm.enviarDiseno(window.__zm.diseno); window.__zmf.seleccionar('diseno');`); await dormir(1500);
    }
  }

  // 5) ocultar una capa con el ojo
  await js("document.querySelector('#capas .capa .ojo').click()"); await dormir(400);
  ok((await js('window.__zm.diseno.elementos.at(-1).activo')) === false, 'el ojo de la capa la oculta');
  await js("document.querySelector('#capas .capa .ojo').click()"); await dormir(300);

  // 6) propiedades del diseño
  await js("document.getElementById('capaDiseno').click()"); await dormir(400);
  ok((await js("document.querySelector('#inspector .ins-tipo').textContent")) === 'Diseño', 'el inspector muestra el diseño y su fondo');
  await captura('05-diseno.png');
  // fuente global del diseño y sincronizar todos los textos
  await js(`(() => { const s = [...document.querySelectorAll('#inspector select')].find(x => x.options[0] && x.options[0].text.startsWith('Predeterminada')); s.value = 'Teko'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await dormir(500);
  ok((await js('window.__zm.diseno.fuente')) === 'Teko', 'la fuente del diseño se puede cambiar');
  await js("[...document.querySelectorAll('#inspector button')].find(b => b.textContent.startsWith('Usar en todos')).click()");
  await dormir(600);
  ok((await js('window.__zm.diseno.elementos.filter(e => e.fuente || e.peso).length')) === 0, '«Usar en todos los textos» sincroniza la fuente');
  await captura('06-fuente-global.png');

  // 7) guardar como (con el cuadro de nombre propio de la app)
  await js("document.getElementById('btnGuardarComo').click()"); await dormir(300);
  await js("(() => { const i = document.getElementById('modalInput'); i.value = 'prueba-automatica'; document.getElementById('modalForm').requestSubmit(); })()");
  await dormir(800);
  const archivo = path.join(cfg.disenosDir, 'prueba-automatica.json');
  ok(fs.existsSync(archivo), 'Guardar como crea el archivo del diseño');
  if (fs.existsSync(archivo)) {
    const g = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    ok(g.elementos[idx].color === '#FF7A3D' && Math.abs(g.elementos[idx].x - mov.x) < 0.01, 'el archivo guardado tiene los cambios');
    fs.unlinkSync(archivo);
  }
  ok(!(await js("!document.getElementById('sucio').hidden")), 'tras guardar no quedan cambios pendientes');
  ok((await js("document.getElementById('selDiseno').value")) === 'prueba-automatica', 'el selector muestra el diseño nuevo');
  // al guardar se crea la copia ligera del video y el motor la usa
  let txtVideo = '';
  for (let i = 0; i < 60 && !txtVideo.includes('ligero'); i++) { await dormir(500); txtVideo = await js("document.getElementById('tVideo').textContent"); }
  ok(txtVideo.includes('ligero'), 'al guardar se optimiza el video y el motor pasa a la copia ligera (' + txtVideo + ')');
  await js("window.zm.listarDisenos()"); // (el archivo ya se borro arriba; la lista se recarga al abrir otro)

  // 7b) menú: diseño nuevo y borrarlo (va a la papelera)
  await js("document.getElementById('btnMenu').click()"); await dormir(200);
  ok(!(await js("document.getElementById('menu').hidden")), 'el botón ⋯ abre el menú de diseños');
  await captura('07-menu.png');
  await js("document.querySelector('#menu [data-accion=nuevo]').click()"); await dormir(400);
  await js("(() => { const i = document.getElementById('modalInput'); i.value = 'prueba-nueva'; document.getElementById('modalForm').requestSubmit(); })()");
  await dormir(1200);
  const archNuevo = path.join(cfg.disenosDir, 'prueba-nueva.json');
  ok(fs.existsSync(archNuevo) && (await js("document.getElementById('selDiseno').value")) === 'prueba-nueva', 'Nuevo diseño crea y abre uno en blanco');
  ok((await js('window.__zm.diseno.elementos.length')) === 2, 'el diseño nuevo trae la hora y la fecha');
  await captura('08-nuevo.png');
  await js("document.getElementById('btnMenu').click()"); await dormir(200);
  await js("document.querySelector('#menu [data-accion=borrar]').click()"); await dormir(400);
  ok((await js("document.getElementById('modalTxt').textContent")).includes('prueba-nueva'), 'borrar pide confirmación');
  await js("document.getElementById('modalSi').click()"); await dormir(1200);
  const pap = path.join(cfg.disenosDir, 'papelera');
  const enPapelera = fs.existsSync(pap) ? fs.readdirSync(pap).filter((f) => f.startsWith('prueba-nueva')) : [];
  ok(!fs.existsSync(archNuevo) && enPapelera.length === 1, 'borrar mueve el diseño a la papelera');
  ok((await js("document.getElementById('selDiseno').value")) !== 'prueba-nueva', 'tras borrar se abre otro diseño');
  for (const f of enPapelera) fs.unlinkSync(path.join(pap, f));
  try { fs.rmdirSync(pap); } catch (_) {}
  ok(fs.readFileSync(path.join(cfg.disenosDir, 'activo.txt'), 'utf8') === (await js("document.getElementById('selDiseno').value")), 'activo.txt sigue al diseño abierto (para Zmatrix LCD.bat)');

  // 7c) fondo de color: 10 fps si nada se mueve, 24 con partículas (antes se quedaba en 2)
  await js("document.getElementById('btnMenu').click()"); await dormir(200);
  await js("document.querySelector('#menu [data-accion=nuevo]').click()"); await dormir(400);
  await js("(() => { const i = document.getElementById('modalInput'); i.value = 'prueba-fps'; document.getElementById('modalForm').requestSubmit(); })()");
  await dormir(3500);
  ok((await js("document.getElementById('tFps').textContent")).includes('/ 10 fps'), 'fondo de color sin animación: 10 fps (' + (await js("document.getElementById('tFps').textContent")) + ')');
  await js("[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('Partículas')).click()");
  await dormir(3500);
  const tf = await js("document.getElementById('tFps').textContent");
  ok(tf.includes('/ 24 fps') && parseFloat(tf) > 20, 'fondo de color con partículas: 24 fps reales (' + tf + ')');
  await captura('09-particulas-color.png');
  await js("document.getElementById('btnMenu').click()"); await dormir(200);
  await js("document.querySelector('#menu [data-accion=borrar]').click()"); await dormir(400);
  await js("document.getElementById('modalSi').click()"); await dormir(1200);
  if (fs.existsSync(pap)) { for (const f of fs.readdirSync(pap).filter((f) => f.startsWith('prueba-fps'))) fs.unlinkSync(path.join(pap, f)); try { fs.rmdirSync(pap); } catch (_) {} }

  // 7d) música: captura de audio (en la prueba, un archivo), visualización y 30 fps
  if (cfg.audioArchivo) {
    await js("document.getElementById('btnMenu').click()"); await dormir(200);
    await js("document.querySelector('#menu [data-accion=nuevo]').click()"); await dormir(400);
    await js("(() => { const i = document.getElementById('modalInput'); i.value = 'prueba-musica'; document.getElementById('modalForm').requestSubmit(); })()");
    await dormir(2500);
    ok(await js("document.getElementById('chipAudio').hidden"), 'sin elemento Música no se captura audio');
    await js("[...document.querySelectorAll('#paleta button')].find(b => b.textContent.includes('Música')).click()");
    let ta = '';
    for (let i = 0; i < 20 && !ta.includes('escuchando'); i++) { await dormir(300); ta = await js("document.getElementById('tAudio').textContent"); }
    ok(ta.includes('escuchando'), 'al agregar Música empieza a escuchar (' + ta + ')');
    await dormir(3000);
    const tf = await js("document.getElementById('tFps').textContent");
    ok(tf.includes('/ 30 fps'), 'con música va a 30 fps (' + tf + ')');
    // las barras se mueven: dos cuadros de la vista previa distintos en la zona de las barras
    const zona = `(() => { const c = document.createElement('canvas'); c.width = c.height = 480; const x = c.getContext('2d'); x.drawImage(document.getElementById('previa'), 0, 0, 480, 480); const d = x.getImageData(40, 300, 400, 140).data; let s = 0, suma = 0; for (let i = 0; i < d.length; i += 4) { s += d[i + 1] > 120 ? 1 : 0; suma += d[i + 1]; } return [s, suma]; })()`; // suma: con las barras casi llenas la cuenta no cambia
    const z1 = await js(zona); await dormir(400); const z2 = await js(zona); await dormir(400); const z3 = await js(zona);
    ok(z1[0] > 500 && (z1[1] !== z2[1] || z2[1] !== z3[1]), `las barras reaccionan a la música (${z1}, ${z2}, ${z3})`);
    await captura('10-musica-barras.png');
    // estilo circular: se ubica por su centro
    await js(`(() => { const s = [...document.querySelectorAll('#inspector select')].find(x => [...x.options].some(o => o.value === 'circular')); s.value = 'circular'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await dormir(1500);
    const ec = await js('window.__zm.diseno.elementos[window.__zm.sel]');
    ok(ec.estilo === 'circular' && Math.abs(ec.x - 240) < 2 && Math.abs(ec.y - 370) < 2, 'al cambiar a circular queda centrado donde estaban las barras (' + ec.x + ',' + ec.y + ')');
    await captura('11-musica-circular.png');
    await js(`(() => { const s = [...document.querySelectorAll('#inspector select')].find(x => [...x.options].some(o => o.value === 'tunel')); s.value = 'tunel'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await dormir(2500);
    await captura('12-musica-tunel.png');
    await js("document.getElementById('lcd').focus(); document.activeElement.blur()");
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); await dormir(1500);
    ok(await js("document.getElementById('chipAudio').hidden"), 'al quitar Música se apaga la captura');
    await js("document.getElementById('btnMenu').click()"); await dormir(200);
    await js("document.querySelector('#menu [data-accion=borrar]').click()"); await dormir(400);
    await js("document.getElementById('modalSi').click()"); await dormir(1200);
    if (fs.existsSync(pap)) { for (const f of fs.readdirSync(pap).filter((f) => f.startsWith('prueba-musica'))) fs.unlinkSync(path.join(pap, f)); try { fs.rmdirSync(pap); } catch (_) {} }
  }

  // 7e) Ajustes: modo de FPS (reinicia el motor y el LCD vuelve)
  await js("document.getElementById('tabAjustes').click()"); await dormir(1200);
  ok(!(await js("document.getElementById('vistaAjustes').hidden")), 'la pestaña Ajustes se abre');
  ok((await js("document.querySelectorAll('#filasSensores .fila-sensor').length")) >= 8, 'Ajustes lista las métricas para elegir sensor');
  // selector de sensores: lista completa con barra, buscador y opción Automático
  await dormir(2500);
  await js("(()=>{const i=document.getElementById('map-pumpFan'); i.scrollIntoView({block:'center'}); i.focus(); i.dispatchEvent(new Event('focus'));})()"); await dormir(300);
  const sel = await js("(()=>{const p=document.querySelector('.selector-sensores'); return p && {n:p.querySelectorAll('.opcion-sensor[data-i]').length, barra:p.scrollHeight>p.clientHeight, alto:p.clientHeight, y:p.getBoundingClientRect().top, vh:innerHeight, b:p.getBoundingClientRect().bottom}})()");
  ok(sel && sel.n > 25, 'el selector muestra todos los sensores (' + (sel && sel.n) + ')');
  ok(sel && sel.barra && sel.y >= 0 && sel.b <= sel.vh, 'el selector cabe en la ventana y tiene barra de desplazamiento');
  await captura('18b-selector-sensores.png');
  await js("(()=>{const i=document.getElementById('map-pumpFan'); i.value='fans fan #6'; i.dispatchEvent(new Event('input'));})()"); await dormir(200);
  ok((await js("document.querySelectorAll('.selector-sensores .opcion-sensor[data-i]').length")) === 2, 'el buscador filtra por palabras (Automático + 1)');
  await js("document.querySelectorAll('.selector-sensores .opcion-sensor[data-i]')[1].click()"); await dormir(200);
  ok((await js("document.getElementById('map-pumpFan').value")) === 'placa simulada > nuvoton nct6798d > fans > fan #6' && !(await js("!!document.querySelector('.selector-sensores')")), 'al elegir un sensor se llena el campo y se cierra');
  await js("(()=>{const i=document.getElementById('map-pumpFan'); i.focus(); i.dispatchEvent(new Event('focus'));})()"); await dormir(200);
  await js("document.querySelector('.selector-sensores .opcion-sensor[data-i=\"0\"]').click()"); await dormir(200);
  ok((await js("document.getElementById('map-pumpFan').value")) === '', '«Automático» vacía la elección');
  ok(await js("!!document.getElementById('ajUsbIcono')"), 'Ajustes tiene el interruptor del icono USB');
  ok(await js("!!document.getElementById('ajLhmDirecto') && document.getElementById('ajLhmDirecto').checked"), 'Ajustes: leer sensores sin abrir LHM viene activado');
  // excepciones: lista de programas abiertos (como Cheat Engine), chips legibles y predeterminadas
  await js("document.getElementById('btnElegir-excluir').click()"); await dormir(300);
  let filasProc = 0;
  for (let i = 0; i < 40 && !filasProc; i++) { await dormir(200); filasProc = await js("document.querySelectorAll('#procLista .fila-proceso').length"); }
  ok(filasProc > 3, 'el selector muestra los programas abiertos (' + filasProc + ')');
  await captura('18c-procesos.png');
  await js("(()=>{const i=document.getElementById('procBuscar'); i.value='MiLauncher'; i.dispatchEvent(new Event('input'));})()"); await dormir(150);
  ok((await js("document.querySelector('#procLista .fila-proceso')?.dataset.exe")) === 'milauncher.exe', 'se puede escribir un nombre que no está abierto (se agrega .exe)');
  await js("document.querySelector('#procLista .fila-proceso').click()"); await dormir(150);
  ok(await js("document.querySelector('#procLista .fila-proceso').disabled"), 'el programa elegido queda marcado como agregado');
  await js("document.getElementById('procListo').click()"); await dormir(300);
  ok(!(await js("!!document.getElementById('modalProcesos')")), 'Listo cierra el selector');
  const chip = await js("(()=>{const c=document.querySelector('#chips-excluir .chip-exe .mono'); return c && { t: c.textContent, color: getComputedStyle(c).color }; })()");
  ok(chip && chip.t === 'milauncher.exe', 'la excepción aparece en la lista');
  const luz = chip ? chip.color.match(/\d+/g).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) : 0;
  ok(luz > 450, 'el texto de la excepción se lee (claro sobre oscuro: ' + (chip && chip.color) + ')');
  ok((await js("[...document.querySelectorAll('#ajPredeterminadas .chip-exe .mono')].map(c => c.textContent)")).includes('msedge.exe'), 'las excepciones incluidas (Edge, Epic, FL Studio…) se ven en la lista');
  await js("[...document.querySelectorAll('#ajPredeterminadas .chip-exe')].find(c => c.textContent.includes('chrome.exe')).querySelector('.chip-quitar').click()"); await dormir(200);
  ok(!(await js("[...document.querySelectorAll('#ajPredeterminadas .chip-exe .mono')].map(c => c.textContent)")).includes('chrome.exe'), 'una incluida se puede quitar');
  await js("document.getElementById('r-modoFps-pantalla').click()");
  await js("document.getElementById('btnGuardarAjustes').click()");
  let reinicio = '';
  for (let i = 0; i < 40 && !reinicio.includes('reinició'); i++) { await dormir(250); reinicio = await js("document.getElementById('aviso').textContent"); }
  ok(reinicio.includes('reinició'), 'guardar un cambio de FPS reinicia el motor (' + reinicio + ')');
  ok((await js('window.zm.leerAjustes()')).ajustes.fps.modo === 'pantalla', 'el modo de FPS queda guardado');
  const fpsAj = (await js('window.zm.leerAjustes()')).ajustes.fps;
  ok(fpsAj.excluir.includes('milauncher.exe') && fpsAj.permitir.includes('chrome.exe'), 'se guardan la excepción nueva y la incluida que se quitó');
  let est = '';
  for (let i = 0; i < 40 && !est.includes('enviando'); i++) { await dormir(250); est = await js("document.getElementById('estadoTxt').textContent"); }
  ok(est.includes('enviando'), 'tras reiniciar, el LCD vuelve a recibir (' + est + ')');
  await captura('18-ajustes.png');
  if (!cfg.sinWeb) { await probarWeb({ js, ok, captura, salida, cfg }); await probarCambio({ js, ok, captura, salida, cfg }); await probarMedios({ js, ok, salida, cfg }); }
  await js("document.getElementById('r-modoFps-ventanas').click()");
  await js("document.querySelector('#chips-excluir .chip-quitar').click()"); await dormir(100);
  await js("[...document.querySelectorAll('#ajPredeterminadas .enlace')].find(b => b.textContent.includes('Restaurar')).click()"); await dormir(100);
  await js("document.getElementById('btnGuardarAjustes').click()"); await dormir(3000);
  const fpsAj2 = (await js('window.zm.leerAjustes()')).ajustes.fps;
  ok(!fpsAj2.excluir.length && !fpsAj2.permitir.length, 'quitar la excepción y restaurar las incluidas');
  // probar una transicion: pasa a otro diseno y regresa (entre el mismo diseno no se notaba)
  const antesProbar = (await js('window.zm.leerAjustes()')).ajustes;
  const rProbar = await js("window.zm.probarTransicion({ tipo: 'disolver', ms: 300 }, [])");
  ok(rProbar && typeof rProbar.otro === 'string', 'Probar transición usa otro diseño (' + JSON.stringify(rProbar) + ')');
  await dormir(2600);
  ok(JSON.stringify((await js('window.zm.leerAjustes()')).ajustes) === JSON.stringify(antesProbar), 'Probar no cambia los ajustes ni el diseño guardado');

  // 7e2) color de la app, diagnóstico, registro y Ayuda
  {
    const acento = () => js("getComputedStyle(document.documentElement).getPropertyValue('--acento').trim().toUpperCase()");
    const sobre = () => js("getComputedStyle(document.documentElement).getPropertyValue('--sobre-acento').trim().toUpperCase()");
    await js("document.querySelector('.muestra[data-color=\"#3DE8FF\"]').click()"); await dormir(200);
    ok((await acento()) === '#3DE8FF', 'el color de la app cambia al instante (cian)');
    ok((await js("getComputedStyle(document.getElementById('btnGuardarAjustes')).backgroundColor")) === 'rgb(61, 232, 255)', 'los botones usan el color elegido');
    await js("document.querySelector('.muestra[data-color=\"#5B8CFF\"]').click()"); await dormir(200);
    ok((await sobre()) === '#FFFFFF', 'con un color oscuro el texto de los botones pasa a blanco');
    await captura('18c-color.png');
    await js("[...document.querySelectorAll('#vistaAjustes button')].find(b => b.textContent === 'Descartar cambios').click()"); await dormir(800);
    ok((await acento()) === '#C6FF3D', '«Descartar cambios» regresa el color guardado');
    await js("document.querySelector('.muestra[data-color=\"#FF5CC8\"]').click()"); await dormir(100);
    await js("document.getElementById('btnGuardarAjustes').click()"); await dormir(1500);
    ok((await js('window.zm.leerAjustes()')).ajustes.colorApp === '#FF5CC8', 'el color se guarda en los ajustes');
    await js("document.getElementById('tabInicio').click()"); await dormir(600);
    ok((await acento()) === '#FF5CC8', 'el color guardado se mantiene en las otras pestañas');
    await js("document.getElementById('tabAjustes').click()"); await dormir(1200);
    await js("[...document.querySelectorAll('#vistaAjustes button')].find(b => b.textContent === 'Restablecer').click()"); await dormir(100);
    await js("document.getElementById('btnGuardarAjustes').click()"); await dormir(1500);
    ok((await acento()) === '#C6FF3D', '«Restablecer» vuelve al color original');
    // diagnostico
    const rd = await js('window.zm.diagnostico()');
    const txt = rd && fs.existsSync(rd) ? fs.readFileSync(rd, 'utf8') : '';
    ok(/===== Versiones =====/.test(txt) && /===== Pantallas/.test(txt) && /===== Registro/.test(txt) && /Zmatrix Studio/.test(txt), 'el diagnóstico se crea con versiones, pantallas y registro');
    ok(/\[motor\]/.test(txt) && /\[lcd\]/.test(txt), 'el registro incluye lo que dice el motor y el estado del LCD');
    if (rd && fs.existsSync(rd)) fs.unlinkSync(rd);
    // Ayuda
    await js("document.getElementById('tabAyuda').click()"); await dormir(600);
    ok((await js("document.querySelectorAll('#vistaAyuda table.atajos').length")) >= 6 && (await js("document.querySelectorAll('#vistaAyuda kbd').length")) > 25, 'la pestaña Ayuda lista los atajos');
    ok((await js("document.getElementById('vistaAyuda').textContent")).includes('Alt + arrastrar') || (await js("document.getElementById('vistaAyuda').textContent")).includes('Alt'), 'la ayuda explica Alt + arrastrar');
    await captura('19-ayuda.png');
    await js("document.getElementById('tabEditor').click()"); await dormir(800);
    await js("document.activeElement && document.activeElement.blur()");
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F1' }); await dormir(400);
    ok(!(await js("document.getElementById('vistaAyuda').hidden")), 'F1 abre la ayuda desde el editor');
    await js("document.getElementById('tabAjustes').click()"); await dormir(1200);
  }

  // 7e3) Pantalla y avisos (Ajustes), carruseles, exportar/importar y colores por valor
  {
    const prog = require('./programador');
    // reglas puras
    ok(prog.evaluarAlerta({ activo: true, margen: 3, reglas: [{ metrica: 'cpuTemp', mayorQue: 90 }] }, { cpuTemp: 91 }, false).activa === true, 'alerta: pasa el límite → se activa');
    ok(prog.evaluarAlerta({ activo: true, margen: 3, reglas: [{ metrica: 'cpuTemp', mayorQue: 90 }] }, { cpuTemp: 88.5 }, true).activa === true, 'alerta: sigue hasta bajar el margen');
    ok(prog.evaluarAlerta({ activo: true, margen: 3, reglas: [{ metrica: 'cpuTemp', mayorQue: 90 }] }, { cpuTemp: 86 }, true).activa === false, 'alerta: termina al bajar el margen');
    const est = { id: null };
    const car = { id: 'x', disenos: ['a', 'b', 'c'], segundos: 10 };
    const p0 = prog.pasoCarrusel(car, est, 0), p1 = prog.pasoCarrusel(car, est, 5000), p2 = prog.pasoCarrusel(car, est, 10000), p3 = prog.pasoCarrusel(car, est, 31000);
    ok(p0 === 'a' && p1 === 'a' && p2 === 'b' && p3 === 'c', 'carrusel: avanza cada N segundos (' + [p0, p1, p2, p3] + ')');
    const fecha = new Date(2026, 0, 1, 23, 30);
    ok(prog.evaluarPantalla({ activo: true, desde: '23:00', hasta: '07:00', brillo: 15 }, {}, { inactivoSeg: 0 }, fecha).brilloMax === 15, 'modo noche: brillo bajo en su horario');
    ok(prog.evaluarPantalla(null, { inactivoMin: 10 }, { inactivoSeg: 700 }).negro === true, 'apagado tras 10 min sin usar la PC');
    ok(prog.evaluarPantalla(null, { inactivoMin: 10 }, { inactivoSeg: 700, jugando: true }).negro === false, 'jugando no se apaga aunque no toques el teclado');
    ok(prog.evaluarPantalla(null, { bloqueo: true }, { bloqueado: true }).negro === true, 'apagado al bloquear la PC');
    // Ajustes: secciones nuevas
    ok(await js("['ajTrans','ajAlertas','ajResumen','ajNoche','ajApBloq','ajApIna','ajCiudad'].every(id => !!document.getElementById(id))"), 'Ajustes: transición, alertas, resumen, modo noche, apagado y clima');
    await js("(() => { const s = document.getElementById('ajTrans'); s.value = 'deslizar'; s.dispatchEvent(new Event('change')); })()");
    await js("(() => { const c = document.getElementById('ajNoche'); c.click(); })()");
    await js("document.getElementById('btnGuardarAjustes').click()"); await dormir(1500);
    const aj = (await js('window.zm.leerAjustes()')).ajustes;
    ok(aj.transicion.tipo === 'deslizar' && aj.noche.activo === true, 'se guardan la transición y el modo noche');
    await dormir(5500);
    ok(/modo noche|pantalla normal/.test(fs.readFileSync(path.join(cfg.userData, 'registro', 'zmatrix.log'), 'utf8')), 'el modo noche se aplica (queda en el registro)');
    await js("document.getElementById('ajNoche').click()");
    await js("document.getElementById('btnGuardarAjustes').click()"); await dormir(1200);
    await captura('18d-ajustes-avisos.png');
    // Inicio: crear y activar un carrusel
    await js("document.getElementById('tabInicio').click()"); await dormir(1500);
    ok((await js("document.querySelectorAll('#autoCuerpo .chip-trans').length")) === 12, 'Cambio automático: botones de transición');
    await js("document.querySelector('#autoCuerpo .chip-trans[data-trans=\"zoom\"]').click()"); await dormir(600);
    ok((await js('window.zm.leerAjustes()')).ajustes.transicion.tipo === 'zoom', 'elegir una transición en Inicio la guarda');
    await captura('03d-transiciones-inicio.png');
    await js("document.getElementById('btnNuevoCarrusel').click()"); await dormir(500);
    ok(await js("!!document.querySelector('.modal-carrusel')"), 'se abre la ventana para crear un carrusel');
    await js("(() => { const b = document.querySelectorAll('.car-disp'); b[0].click(); b[1].click(); })()"); await dormir(200);
    await js("(() => { const s = document.getElementById('carSegundos'); s.value = '3'; const t = document.getElementById('carTransicion'); t.value = 'circulo'; })()");
    await dormir(1500);
    await captura('03b-carrusel-editor.png');
    await js("document.getElementById('carGuardar').click()"); await dormir(800);
    ok((await js("document.querySelectorAll('#listaCarruseles .carrusel').length")) === 1, 'el carrusel aparece en Inicio');
    const nombres = await js("[...document.querySelectorAll('.car-disp')].length === 0 && (window.zm.leerCarruseles())");
    ok(nombres && nombres.carruseles[0].disenos.length === 2 && nombres.carruseles[0].transicion.tipo === 'circulo', 'se guarda con sus diseños y su transición');
    await js("[...document.querySelectorAll('#listaCarruseles button')].find(b => b.textContent.includes('Activar')).click()"); await dormir(600);
    const d0 = await js('window.__zm.nombre');
    await dormir(4200);
    const d1 = await js('window.__zm.nombre');
    ok(d0 !== d1 && nombres.carruseles[0].disenos.includes(d1), 'el carrusel cambia el diseño solo (' + d0 + ' → ' + d1 + ')');
    await captura('03c-carrusel.png');
    await js("[...document.querySelectorAll('#listaCarruseles button')].find(b => b.textContent.includes('Detener')).click()"); await dormir(400);
    ok(!(await js('window.zm.leerCarruseles()')).activo, 'el carrusel se detiene');
    await js('window.zm.guardarCarruseles([])'); await dormir(300);
    // exportar e importar
    const ex = await js("window.zm.exportarPaquete('clima-hoy')");
    ok(ex && fs.existsSync(ex.archivo) && JSON.parse(fs.readFileSync(ex.archivo, 'utf8')).formato === 'zmatrix-diseno', 'un diseño se exporta a un archivo .zmatrix');
    const imp = await js(`window.zm.importarPaquete(${JSON.stringify(ex.archivo)})`);
    ok(imp && imp !== 'clima-hoy' && (await js('window.zm.listarDisenos()')).includes(imp), 'y se importa como diseño nuevo (' + imp + ')');
    if (imp) try { fs.unlinkSync(path.join(cfg.disenosDir, imp + '.json')); } catch (_) {}
    // editor: colores segun el valor
    await js("document.getElementById('tabEditor').click()"); await dormir(800);
    let iV = await js("window.__zm.diseno.elementos.findIndex(e => e.tipo === 'valor')");
    let agregado = false;
    if (iV < 0) { await js("[...document.querySelectorAll('#paleta button')].find(b => /^.?\\s*Valor/.test(b.textContent.trim()) || b.textContent.includes('Valor')).click()"); await dormir(700); iV = await js('window.__zm.sel'); agregado = true; }
    if (iV >= 0) {
      await js(`window.__zmf.seleccionar(${iV})`); await dormir(300);
      await js("[...document.querySelectorAll('#inspector button')].find(b => b.textContent === 'Semáforo de temperatura').click()"); await dormir(400);
      ok((await js(`(window.__zm.diseno.elementos[${iV}].coloresValor || []).length`)) === 2, 'editor: «Semáforo de temperatura» agrega dos colores por valor');
      await captura('04f-colores-valor.png');
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400);
      if (agregado) { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await dormir(400); }
    } else ok(false, 'editor: hay un valor para probar los colores');
    await js("document.getElementById('tabAjustes').click()"); await dormir(1200);
  }

  // 7f) Cambio automático: regla «Con música» → cambia el diseño sola
  if (cfg.audioArchivo) {
    await js("document.getElementById('tabEditor').click()"); await dormir(500);
    await js("(() => { const s = document.getElementById('selDiseno'); s.value = 'reloj-minimal'; s.dispatchEvent(new Event('change')); })()");
    await dormir(600);
    if (!(await js("document.getElementById('modal').hidden"))) { await js("document.getElementById('modalSi').click()"); await dormir(800); }
    ok((await js('window.__zm.nombre')) === 'reloj-minimal', 'se abre el diseño «reloj-minimal» (para la prueba del cambio automático)');
    await js("document.getElementById('tabInicio').click()"); await dormir(1200);
    await js("document.getElementById('autoActivo').click()"); await dormir(300);
    await js("[...document.querySelectorAll('#autoCuerpo button')].find(b => b.textContent.includes('Con música')).click()"); await dormir(400);
    await js(`(() => { const s = document.querySelector('.regla select'); s.value = 'musica-barras'; s.dispatchEvent(new Event('change')); })()`);
    let nom = '';
    for (let i = 0; i < 60 && nom !== 'musica-barras'; i++) { await dormir(250); nom = await js('window.__zm.nombre'); }
    ok(nom === 'musica-barras', 'con música sonando, la regla pone «musica-barras» en el LCD (' + nom + ')');
    await dormir(800);
    ok(await js("!!document.querySelector('.regla.cumple')"), 'el Inicio marca la regla que se está cumpliendo');
    ok((await js("document.getElementById('ahoraMotivo').textContent")).includes('Con música'), 'el Inicio dice por qué está ese diseño');
    await captura('19-inicio-auto.png');
    // en el editor se pausa
    await js("document.getElementById('tabEditor').click()"); await dormir(1500);
    const pausa = await js('window.zm.leerAjustes()');
    ok(pausa.estadoAuto.pausado === true, 'en el Editor el cambio automático se pausa');
    await js("document.getElementById('tabInicio').click()"); await dormir(800);
    await js("document.getElementById('autoActivo').click()"); await dormir(600);
    ok((await js('window.zm.leerAjustes()')).auto.activo === false, 'el cambio automático se puede apagar');
  }

  // 7c) Biblioteca de medios: importar un video (tramo + conservar original), verlo, elegir desde el editor, eliminarlo
  {
    const userData = cfg.userData;
    const fuente = path.join(salida, 'medio-prueba.mp4');
    fs.copyFileSync(path.join(__dirname, '..', '..', 'zmatrix-engine', 'media', 'demo.mp4'), fuente);
    cfg.medioArchivo = fuente; // el dialogo de "Importar medio" devuelve este archivo
    await js("document.getElementById('tabMedios').click()"); await dormir(1200);
    ok(!(await js("document.getElementById('vistaMedios').hidden")), 'la pestaña Medios se abre');
    const n0 = await js("document.querySelectorAll('#vistaMedios .tarjeta.medio').length");
    await js("document.getElementById('btnImportarMedio').click()");
    let abierto = false;
    for (let i = 0; i < 30 && !abierto; i++) { await dormir(200); abierto = await js("!!document.querySelector('.modal-medio #impConservar')"); }
    ok(abierto, 'Importar medio abre la ventana de conversión');
    ok(await js("document.getElementById('impConservar').checked"), '«Conservar original» viene marcado');
    await dormir(800);
    await captura('20-importar-medio.png');
    await js("(() => { const a = document.getElementById('impIni'), b = document.getElementById('impFin'); a.value = '0.5'; a.dispatchEvent(new Event('change')); b.value = '2.5'; b.dispatchEvent(new Event('change')); })()");
    await js("document.querySelector('.modal-medio .modal-botones .principal').click()");
    for (let i = 0; i < 120 && (await js("!!document.querySelector('.modal-medio #impConservar')")); i++) await dormir(250);
    const lista = await js('window.zm.biblioteca.listar()');
    const m = lista.medios.find((x) => x.nombre === 'medio-prueba' && x.convertido);
    ok(!!m && /\.mkv$/.test(m.archivo) && fs.existsSync(path.join(userData, m.archivo)), 'el video se convierte a la biblioteca (' + (m && m.archivo) + ')');
    ok(!!m && !!m.original && fs.existsSync(path.join(userData, m.original)), 'y se guarda su original (' + (m && m.original) + ')');
    ok(!!m && m.tramo && m.tramo.inicio === 0.5 && m.tramo.fin === 2.5, 'con el tramo elegido');
    await js("document.getElementById('tabMedios').click()"); await dormir(1500);
    ok((await js("document.querySelectorAll('#vistaMedios .tarjeta.medio').length")) === n0 + 1, 'la tarjeta nueva aparece en Medios');
    ok((await js("[...document.querySelectorAll('#vistaMedios .etiqueta')].some(e => e.textContent.includes('Optimizado'))")), 'marcado como optimizado 480×480');
    await captura('21-medios.png');
    // desde el editor se elige de la biblioteca (Agregar imagen abre el selector)
    await js("document.getElementById('tabEditor').click()"); await dormir(800);
    await js("[...document.querySelectorAll('#paleta button')].find(b => /imagen/i.test(b.title)).click()"); await dormir(800);
    ok(await js("!!document.querySelector('.modal-medio #btnSelImportar')"), 'Agregar imagen abre el selector de la biblioteca');
    await captura('22-selector-medios.png');
    await js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await dormir(300);
    ok(!(await js("!!document.querySelector('.modal-medio')")), 'Esc cierra el selector');
    // eliminar
    await js("document.getElementById('tabMedios').click()"); await dormir(1200);
    await js(`[...document.querySelector('#vistaMedios .tarjeta.medio[data-id="${m && m.id}"]').querySelectorAll('button')].find(b => b.textContent.startsWith('Eliminar')).click()`); await dormir(400);
    await js("document.getElementById('modalSi').click()"); await dormir(1200);
    ok(!!m && !fs.existsSync(path.join(userData, m.archivo)) && !fs.existsSync(path.join(userData, m.original)), 'Eliminar borra el medio y su original');
    ok((await js("document.querySelectorAll('#vistaMedios .tarjeta.medio').length")) === n0, 'la tarjeta desaparece');
    await js("document.getElementById('tabInicio').click()"); await dormir(600);
  }

  // 8) el LCD se puede liberar y retomar
  await js("document.getElementById('btnLcd').click()"); await dormir(900);
  ok((await js("document.getElementById('estadoTxt').textContent")).includes('liberado'), 'liberar el LCD');
  await js("document.getElementById('btnLcd').click()"); await dormir(1200);
  ok((await js("document.getElementById('estadoTxt').textContent")).includes('enviando'), 'volver a enviar al LCD');

  const errores = await js("document.getElementById('aviso').classList.contains('error') && !document.getElementById('aviso').hidden ? document.getElementById('aviso').textContent : ''");
  ok(!errores, 'sin avisos de error en la app ' + (errores || ''));
  fs.writeFileSync(path.join(salida, 'resultados.txt'), resultados.join('\n') + '\n');
  console.log(resultados.join('\n'));
  app.exit(resultados.some((x) => x.startsWith('FALLO')) ? 1 : 0);
}

module.exports = { correr };
