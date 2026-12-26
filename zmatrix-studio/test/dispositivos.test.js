'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Dispositivos } = require('../src/dispositivos');

const A = 'aaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbb';
function nuevo(config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zm-disp-'));
  for (const n of ['uno', 'dos', 'tres']) fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify({ de: n }));
  const c = { ultimoDiseno: 'uno', ...config };
  let guardados = 0;
  const d = new Dispositivos(c, dir, () => { guardados++; });
  d.normalizar();
  const ve = (id) => JSON.parse(fs.readFileSync(d.archivoDe(id), 'utf8')).de;
  const guardar = (id, nombre, de) => { const f = d.destinoDe(id, nombre); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ de })); d.editada(id, nombre); };
  return { c, d, dir, ve, guardar, guardados: () => guardados };
}

test('la lista siempre tiene el LCD y se limpia lo que no sirve', () => {
  const { c } = nuevo({ dispositivos: [{ id: '../x' }, { id: A, calidad: 'rara', modo: 'propio' }, { id: A }, null], principal: B });
  assert.deepEqual(c.dispositivos.map((d) => d.id), ['lcd', A]);
  assert.equal(c.principal, 'lcd');
  assert.equal(c.dispositivos[1].calidad, 'auto');
  assert.equal(c.dispositivos[1].modo, 'principal', 'propio sin diseño no vale');
});

test('un equipo nuevo sigue al principal, se recuerda y no se repiten los nombres', () => {
  const { c, d, ve, guardados } = nuevo();
  d.registrar(A, { modelo: 'Android', pantalla: '100×200' });
  d.registrar(B, { modelo: 'Android', pantalla: '100×200' });
  assert.deepEqual(d.lista.map((x) => x.nombre), ['MasterLiquid 360', 'Android', 'Android 2']);
  assert.equal(ve(A), 'uno');
  c.ultimoDiseno = 'dos';
  assert.equal(ve(A), 'dos');
  const antes = guardados();
  d.registrar(A, { modelo: 'Android', pantalla: '100×200' });
  assert.equal(guardados(), antes, 'no escribe el disco en cada consulta');
  assert.equal(d.registrar('no-vale', { modelo: 'x' }), null);
  for (let i = 0; i < 80; i++) d.registrar(i.toString(16).padStart(16, '0'), { modelo: 'x' });
  assert.equal(d.lista.length, 60, 'la lista no crece sin fin');
  assert.ok(d.de('lcd'));
});

test('diseño propio: editarlo en un dispositivo no cambia los demás', () => {
  const { d, ve, guardar } = nuevo();
  d.registrar(A, { modelo: 'x' });
  d.usar(A, 'dos');
  assert.equal(ve(A), 'dos'); assert.equal(ve('lcd'), 'uno');
  guardar('lcd', 'dos', 'dos editado en el LCD');
  assert.equal(ve(A), 'dos editado en el LCD', 'mientras no se edite ahí, sigue los cambios del original');
  guardar(A, 'dos', 'dos del telefono');
  assert.equal(JSON.parse(fs.readFileSync(d.rutaBase('dos'))).de, 'dos editado en el LCD');
  d.seguir(A);
  assert.equal(ve(A), 'uno');
  d.usarPropio(A);
  assert.equal(ve(A), 'dos del telefono', 'vuelve a su diseño con lo que editó');
  d.quitarVersion(A);
  assert.equal(ve(A), 'dos editado en el LCD');
});

test('«Enviar a todos»: siguen al principal aunque tengan una copia vieja sin editar', () => {
  const { d, ve, guardar } = nuevo();
  d.registrar(A, { modelo: 'x' }); d.registrar(B, { modelo: 'y' });
  d.usarPropio(A);
  d.usar(B, 'tres');
  guardar(B, 'uno', 'uno adaptado a B');
  guardar('lcd', 'uno', 'uno nuevo');
  d.enviarATodos();
  assert.equal(ve(A), 'uno nuevo');
  assert.equal(ve(B), 'uno adaptado a B', 'lo que se adaptó a esa pantalla se respeta');
});

test('cambiar el principal no cambia lo que se ve en él ni en el anterior', () => {
  const { c, d, ve, dir } = nuevo();
  d.registrar(A, { modelo: 'x' }); d.registrar(B, { modelo: 'y' });
  d.ponerPrincipal(A); // seguía al LCD: los tres quedan igual
  assert.equal(c.principal, A); assert.ok(d.sigue('lcd'));
  d.ponerPrincipal('lcd');
  d.usar(A, 'dos');
  d.ponerPrincipal(A);
  assert.equal(c.ultimoDiseno, 'dos');
  assert.equal(ve(A), 'dos'); assert.equal(ve('lcd'), 'uno'); assert.equal(ve(B), 'dos', 'los que siguen al principal ven el nuevo');
  assert.equal(d.destinoDe(A, 'dos'), path.join(dir, 'dos.json'), 'el principal edita el de la galería');
  assert.equal(d.olvidar(A), false, 'el principal no se olvida');
  assert.equal(d.olvidar('lcd'), false);
});

test('renombrar, borrar y olvidar también arreglan las versiones', () => {
  const { d, ve, guardar, dir } = nuevo();
  d.registrar(A, { modelo: 'x' });
  d.usar(A, 'dos'); guardar(A, 'dos', 'mio');
  fs.renameSync(d.rutaBase('dos'), d.rutaBase('cuatro')); d.renombrarDiseno('dos', 'cuatro');
  assert.equal(d.nombreDe(A), 'cuatro'); assert.equal(ve(A), 'mio');
  fs.unlinkSync(d.rutaBase('cuatro')); d.borrarDiseno('cuatro');
  assert.equal(ve(A), 'uno');
  assert.equal(fs.readdirSync(path.join(dir, 'papelera')).length, 1, 'la versión queda en la papelera');
  d.usar(A, 'tres');
  assert.ok(d.olvidar(A)); assert.equal(d.de(A), null);
  assert.ok(!d.tieneVersion(A, 'tres'));
});

test('cada orientación: generada, entera o hecha a mano, y vuelve a generarse', () => {
  const { d, dir } = nuevo();
  d.registrar(A, { modelo: 'x', pantalla: '480×800' });
  assert.equal(d.orientacion(A), 'vertical');
  assert.deepEqual(d.medida(A, 'horizontal'), { w: 800, h: 480 }, 'sin haberla visto, la otra girada');
  d.registrar(A, { modelo: 'x', pantalla: '780×440' });
  assert.equal(d.orientacion(A), 'horizontal');
  assert.deepEqual(d.medida(A, 'horizontal'), { w: 780, h: 440 });
  assert.deepEqual(d.medida(A, 'vertical'), { w: 480, h: 800 }, 'recuerda las dos');

  assert.equal(d.estadoForma(A, 'vertical', 'uno'), 'auto'); assert.equal(d.archivoForma(A, 'vertical', 'uno'), null);
  d.ponerForma(A, 'vertical', 'uno', 'entero');
  assert.equal(d.estadoForma(A, 'vertical', 'uno'), 'entero'); assert.equal(d.estadoForma(A, 'horizontal', 'uno'), 'auto');
  const poner = (id, o, n) => { const f = d.rutaVersion(id, d.clave(o, n)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '{}'); d.formaEditada(id, o, n); return f; };
  const f = poner(A, 'vertical', 'uno');
  assert.equal(d.estadoForma(A, 'vertical', 'uno'), 'propia'); assert.equal(d.archivoForma(A, 'vertical', 'uno'), f);
  d.renombrarDiseno('uno', 'mil');
  assert.equal(d.estadoForma(A, 'vertical', 'mil'), 'propia');
  d.ponerForma(A, 'vertical', 'mil', 'auto');
  assert.equal(d.estadoForma(A, 'vertical', 'mil'), 'auto');
  assert.equal(fs.readdirSync(path.join(dir, 'papelera')).length, 1, 'lo que se había editado queda en la papelera');

  // los que siguen a un principal que no es el LCD ven lo que él editó, si no tienen algo suyo
  d.registrar(B, { modelo: 'y', pantalla: '1080×2400' });
  d.ponerPrincipal(A);
  const deA = poner(A, 'vertical', 'uno');
  assert.equal(d.archivoForma(B, 'vertical', 'uno'), deA); assert.equal(d.archivoForma(B, 'horizontal', 'uno'), null);
  d.ponerForma(B, 'vertical', 'uno', 'entero');
  assert.equal(d.archivoForma(B, 'vertical', 'uno'), null);
  assert.equal(d.estadoForma('lcd', 'vertical', 'uno'), 'auto', 'el LCD no tiene orientaciones');
  poner(B, 'horizontal', 'dos'); d.olvidar(B);
  assert.equal(d.versiones(B).length, 0);
});

test('unir duplicados: queda uno, con lo suyo y lo que solo tenía el otro', () => {
  const { c, d, dir } = nuevo();
  const f = (id, n, de) => { fs.mkdirSync(path.dirname(d.rutaVersion(id, n)), { recursive: true }); fs.writeFileSync(d.rutaVersion(id, n), JSON.stringify({ de })); };
  d.registrar(A, { modelo: 'Lumia 435', pantalla: '480×800', huella: 'h1' }); d.editar(A, { nombre: 'Mi Lumia' });
  d.registrar(B, { modelo: 'Lumia 435', pantalla: '800×480', huella: 'h2' });
  f(A, 'vertical/uno', 'de A'); f(B, 'vertical/uno', 'de B'); f(B, 'vertical/dos', 'de B');
  d.usar(A, 'uno'); d.ponerPrincipal(B);
  assert.throws(() => d.unir(A, 'lcd')); assert.throws(() => d.unir(A, A));
  d.unir(B, A);
  assert.deepEqual(d.lista.map((x) => x.nombre), ['MasterLiquid 360', 'Mi Lumia']);
  assert.equal(c.principal, A);
  assert.equal(d.quienEs(B), A);
  assert.deepEqual(d.de(A).huellas, ['h2', 'h1']);
  assert.deepEqual(d.de(A).pantallas, { vertical: '480×800', horizontal: '800×480' });
  assert.equal(JSON.parse(fs.readFileSync(d.rutaVersion(A, 'vertical/uno'))).de, 'de A');
  assert.equal(JSON.parse(fs.readFileSync(d.rutaVersion(A, 'vertical/dos'))).de, 'de B');
  assert.equal(fs.readdirSync(path.join(dir, 'papelera')).length, 1);
});

test('la huella solo sirve si es de uno solo y del mismo modelo', () => {
  const { d } = nuevo();
  d.registrar(A, { modelo: 'Android', huella: 'h1' });
  assert.equal(d.buscarHuella('h1', 'Android'), A);
  assert.equal(d.buscarHuella('h1', 'iPhone'), null);
  d.registrar(B, { modelo: 'Android', huella: 'h1' });
  assert.equal(d.buscarHuella('h1', 'Android'), null);
});

test('biblioteca: lo elegido se queda en el dispositivo; lo creado en él es solo suyo', () => {
  const { c, d, dir } = nuevo();
  const f = (id, n, de) => { fs.mkdirSync(path.dirname(d.rutaVersion(id, n)), { recursive: true }); fs.writeFileSync(d.rutaVersion(id, n), JSON.stringify({ de })); };
  const crear = (id, n) => { fs.writeFileSync(d.rutaBase(n), '{"de":"' + n + '"}'); d.creado(id, n); };
  d.registrar(A, { modelo: 'Android' }); d.registrar(B, { modelo: 'iPad' });
  assert.deepEqual(d.misDisenos('lcd'), [{ nombre: 'uno', estado: 'original' }]);
  assert.deepEqual(d.misDisenos(A), []);
  d.usar(A, 'dos'); f(A, 'vertical/dos', 'A');
  assert.deepEqual(d.misDisenos(A), [{ nombre: 'dos', estado: 'editado' }]);
  // creado en A: los demas no lo ven
  crear(A, 'mio'); crear('lcd', 'del lcd');
  assert.ok(d.ve(A, 'mio') && !d.ve(B, 'mio') && !d.ve('lcd', 'mio') && d.ve(B, 'del lcd'));
  // copiar: se lleva la version adaptada y no cambia lo que muestra el otro
  d.copiarA(A, 'dos', B); d.copiarA(A, 'mio', B);
  assert.equal(d.nombreDe(B), 'uno');
  assert.deepEqual(d.misDisenos(B), [{ nombre: 'dos', estado: 'editado' }, { nombre: 'mio', estado: 'solo' }]);
  // quitar: al ultimo dueño le avisa que ya no es de nadie
  assert.throws(() => d.quitarDe(A, 'dos'), /se está viendo/);
  assert.equal(d.quitarDe(A, 'mio'), false);
  assert.equal(d.quitarDe(B, 'mio'), true);
  // a la biblioteca, cambiar nombre y borrar
  crear(A, 'otro'); fs.renameSync(d.rutaBase('otro'), d.rutaBase('nuevo')); d.renombrarDiseno('otro', 'nuevo');
  assert.ok(!d.ve(B, 'nuevo') && d.misDisenos(A).some((x) => x.nombre === 'nuevo'));
  d.aBiblioteca('nuevo'); assert.ok(d.ve(B, 'nuevo'));
  d.borrarDiseno('dos'); assert.ok(!d.misDisenos(A).some((x) => x.nombre === 'dos'));
  // olvidar: lo que solo era suyo va a la papelera
  crear(A, 'solo de a'); d.olvidar(A);
  assert.ok(!fs.existsSync(d.rutaBase('solo de a')) && !c.soloDe['solo de a']);
  assert.ok(fs.readdirSync(path.join(dir, 'papelera')).some((x) => x.startsWith('solo de a')));
});

test('biblioteca: una configuración de antes empieza con lo que ya se había elegido o adaptado', () => {
  const x = nuevo({ dispositivos: [{ id: A, modo: 'propio', diseno: 'dos', copias: [] }], soloDe: { uno: [B], nada: [A], tres: [A] } });
  assert.deepEqual(x.d.misDisenos(A).map((y) => y.nombre), ['dos']);
  assert.deepEqual(x.c.soloDe, { tres: [A] });
});

const AJ = () => ({ transicion: { tipo: 'disolver', ms: 700 }, alertas: { activo: true, diseno: 'dos' }, resumen: { activo: false }, noche: { activo: false }, apagado: { bloqueo: false } });
const conReglas = (diseno) => ({ activo: true, predeterminado: diseno, reglas: [{ tipo: 'juego', diseno, activo: true }] });

test('las reglas y carruseles son del principal, salvo con diseño propio', () => {
  const { c, d } = nuevo({ auto: conReglas('uno'), carruseles: [{ id: 'c1' }], carruselActivo: 'c1', ajustes: AJ() });
  d.registrar(A, { modelo: 'x' });
  assert.equal(d.cambioDe(A), c, 'si sigue al principal, los suyos');
  d.usar(A, 'dos');
  assert.deepEqual(d.cambioDe(A), { auto: { activo: false, predeterminado: null, reglas: [] }, carruseles: [], carruselActivo: null });
  d.cambioDe(A).auto = conReglas('tres');
  assert.equal(c.auto.predeterminado, 'uno', 'no toca los del principal');
  d.mostrar(A, 'tres');
  assert.equal(d.nombreDe(A), 'tres');
  assert.deepEqual(d.de(A).disenos, ['dos'], 'lo que pone una regla no entra a su lista');
  d.seguir(A); assert.equal(d.cambioDe(A), c);
  d.usarPropio(A); assert.equal(d.cambioDe(A).auto.predeterminado, 'tres', 'se conservan');
});

test('cada ajuste puede ser suyo o igual que el del principal', () => {
  const { c, d } = nuevo({ ajustes: AJ() });
  d.registrar(A, { modelo: 'x' });
  assert.equal(d.ajusteDe(A, 'noche'), c.ajustes.noche);
  d.ponerAjuste(A, 'noche', { activo: true, brillo: 5 });
  assert.equal(d.ajusteDe(A, 'noche').brillo, 5); assert.equal(d.fuenteDe(A, 'noche'), A); assert.equal(d.fuenteDe(A, 'alertas'), 'lcd');
  assert.equal(c.ajustes.noche.activo, false);
  d.ponerAjuste(A, 'fps', { x: 1 }); assert.deepEqual(Object.keys(d.de(A).ajustes), ['noche'], 'solo los que pueden ser de cada uno');
  d.ponerAjuste(A, 'noche', null);
  assert.equal(d.ajusteDe(A, 'noche'), c.ajustes.noche);
});

test('al cambiar de principal, las reglas y los ajustes de cada uno no cambian', () => {
  const { c, d } = nuevo({ auto: conReglas('uno'), carruseles: [{ id: 'c1' }], carruselActivo: 'c1', ajustes: AJ() });
  d.registrar(A, { modelo: 'x' }); d.registrar(B, { modelo: 'y' });
  d.usar(A, 'dos'); d.cambioDe(A).auto = conReglas('dos'); d.ponerAjuste(A, 'noche', { activo: true, brillo: 5 });
  d.ponerPrincipal(A);
  assert.equal(c.auto.predeterminado, 'dos'); assert.equal(c.carruselActivo, null); assert.equal(c.ajustes.noche.brillo, 5);
  assert.equal(d.cambioDe('lcd').auto.predeterminado, 'uno'); assert.equal(d.cambioDe('lcd').carruselActivo, 'c1');
  assert.equal(d.ajusteDe('lcd', 'noche').activo, false);
  assert.deepEqual([d.de(A).cambio, d.de(A).ajustes], [undefined, {}]);
  d.ponerPrincipal('lcd');
  assert.equal(c.auto.predeterminado, 'uno'); assert.equal(c.carruselActivo, 'c1'); assert.equal(c.ajustes.noche.activo, false);
  assert.equal(d.cambioDe(A).auto.predeterminado, 'dos'); assert.equal(d.ajusteDe(A, 'noche').brillo, 5);
  // uno que sigue al principal: las reglas siguen siendo las mismas para todos
  d.ponerPrincipal(B);
  assert.equal(c.auto.predeterminado, 'uno'); assert.equal(d.cambioDe('lcd'), c);
});

test('unir conserva las reglas del que queda; renombrar un diseño también las cambia', () => {
  const { renombrarReferencias } = require('../src/galeria');
  const { c, d } = nuevo({ ajustes: AJ() });
  d.registrar(A, { modelo: 'x' }); d.registrar(B, { modelo: 'x' });
  for (const id of [A, B]) { d.usar(id, 'dos'); d.cambioDe(id).auto = conReglas(id === A ? 'uno' : 'dos'); }
  d.ponerAjuste(A, 'alertas', { activo: true, diseno: 'dos' });
  d.unir(A, B);
  assert.equal(d.cambioDe(B).auto.predeterminado, 'dos');
  assert.equal(d.ajusteDe(B, 'alertas').diseno, 'dos', 'lo que el otro no tenía, se hereda');
  d.cambioDe(B).carruseles = [{ id: 'c', disenos: ['dos', 'tres'] }];
  renombrarReferencias(c, 'dos', 'cuatro');
  assert.equal(d.cambioDe(B).auto.reglas[0].diseno, 'cuatro'); assert.deepEqual(d.cambioDe(B).carruseles[0].disenos, ['cuatro', 'tres']);
  assert.equal(d.ajusteDe(B, 'alertas').diseno, 'cuatro');
});

test('un config.json con reglas o ajustes raros no rompe nada', () => {
  const { d } = nuevo({ ajustes: AJ(), dispositivos: [{ id: A, modo: 'propio', diseno: 'dos', cambio: { auto: { reglas: 'x' }, carruseles: 7 }, ajustes: { noche: 3, fps: {}, alertas: { activo: false } } }] });
  assert.deepEqual(d.cambioDe(A), { auto: { activo: false, predeterminado: null, reglas: [] }, carruseles: [], carruselActivo: null });
  assert.deepEqual(d.de(A).ajustes, { alertas: { activo: false } });
});
