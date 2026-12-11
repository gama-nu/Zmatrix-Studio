/*
 * Ajustes globales de Zmatrix (valen para todos los disenos):
 *   - FPS de juegos: que cuenta como juego (ventanas 3D, solo pantalla completa, o una lista)
 *   - Sensores: que sensor de LibreHardwareMonitor es cada metrica (o automatico)
 *   - LibreHardwareMonitor: abrirlo con Zmatrix y esconder su icono
 *   - Inicio con Windows, fluidez de la vista previa, versiones
 * Los cambios de FPS, sensores o LHM reinician el motor (el LCD parpadea un instante).
 */
import { aplicarColor, PRESETS, COLOR_PREDETERMINADO, esColor } from './tema.js';
import { seccionesPantalla, completarBorrador } from './ajustes-pantalla.js';
let listaDisenos = [];
let C = null;
let datos = null;      // { ajustes, auto, inicioWindows, esWindows, versiones }
let borrador = null;   // copia que se edita hasta "Guardar"
let sensoresLHM = [];
let timerValores = null;

// Metricas que salen de sensores (las de FPS, red y musica no se eligen aqui)
const METRICAS_SENSOR = ['cpuTemp', 'cpuUsage', 'cpuPower', 'cpuFreq', 'cpuFan', 'pumpFan', 'gpuTemp', 'gpuUsage', 'gpuPower', 'gpuFan', 'ramUsage', 'vramUsage'];

export function iniciarAjustes(ctx) { C = ctx; }

export async function mostrarAjustes() {
  datos = await window.zm.leerAjustes();
  borrador = JSON.parse(JSON.stringify(datos.ajustes));
  borrador.fps = { modo: 'ventanas', solo: [], excluir: [], ...(borrador.fps || {}) };
  borrador.mapa = borrador.mapa || {};
  borrador.lhm = { iniciar: true, ocultarIcono: true, ...(borrador.lhm || {}) };
  borrador.usb = { ocultarIcono: true, ...(borrador.usb || {}) };
  completarBorrador(borrador);
  try { listaDisenos = await window.zm.listarDisenos(); } catch (_) { listaDisenos = []; }
  aplicarColor(datos.ajustes.colorApp);
  pintar();
  window.zm.listaSensores().then((l) => { sensoresLHM = l || []; pintarListaSensores(); }).catch(() => {});
  clearInterval(timerValores);
  timerValores = setInterval(() => { if (C.vista() === 'ajustes') pintarValores(); else clearInterval(timerValores); }, 2000);
  pintarValores();
}

const metricas = () => C.METRICAS.filter(([k]) => METRICAS_SENSOR.includes(k));

function seccion(titulo, nota, ...hijos) {
  return C.el('section', { class: 'tarjeta ajuste' }, C.el('h2', {}, titulo), nota ? C.el('p', { class: 'nota' }, nota) : null, ...hijos);
}
function opcionRadio(nombre, valor, actual, titulo, desc, alElegir) {
  const id = 'r-' + nombre + '-' + valor;
  const r = C.el('input', { type: 'radio', name: nombre, id, value: valor, checked: actual === valor });
  r.onchange = () => { if (r.checked) alElegir(valor); };
  return C.el('label', { class: 'opcion', for: id }, r, C.el('span', {}, C.el('strong', {}, titulo), C.el('span', { class: 'tenue' }, desc)));
}
function interruptor(id, titulo, desc, valor, alCambiar) {
  const chk = C.el('input', { id, type: 'checkbox', checked: valor });
  chk.onchange = () => alCambiar(chk.checked);
  return C.el('label', { class: 'interruptor fila', for: id }, C.el('span', {}, C.el('strong', {}, titulo), desc ? C.el('span', { class: 'tenue' }, desc) : null), chk);
}
const lineas = (txt) => txt.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

function pintar() {
  cerrarSelector();
  const cont = C.$('vistaAjustes');
  cont.textContent = '';
  const fps = borrador.fps;
  const listaJuegos = C.el('textarea', { id: 'ajSolo', class: 'control', rows: 3, placeholder: 'eldenring.exe\ncs2.exe', spellcheck: 'false' }, (fps.solo || []).join('\n'));
  listaJuegos.oninput = () => { fps.solo = lineas(listaJuegos.value); };
  const excluir = C.el('textarea', { id: 'ajExcluir', class: 'control', rows: 2, placeholder: 'programa.exe', spellcheck: 'false' }, (fps.excluir || []).join('\n'));
  excluir.oninput = () => { fps.excluir = lineas(excluir.value); };
  const cajaLista = C.el('div', { class: 'sub', id: 'cajaLista', hidden: fps.modo !== 'lista' }, C.el('label', { for: 'ajSolo' }, 'Mis juegos (el nombre del .exe, uno por línea)'), listaJuegos);
  const elegirModo = (v) => { fps.modo = v; C.$('cajaLista').hidden = v !== 'lista'; };

  const filasSensores = C.el('div', { class: 'sensores', id: 'filasSensores' }, metricas().map(([k, etq, unidad]) => {
    const inp = C.el('input', { class: 'control', id: 'map-' + k, value: borrador.mapa[k] || '', placeholder: 'Automático', spellcheck: 'false', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-label': 'Sensor para ' + etq });
    const fijar = (v) => { inp.value = v; if (v.trim()) borrador.mapa[k] = v.trim(); else delete borrador.mapa[k]; };
    inp.oninput = () => { fijar(inp.value); abrirSelector(inp, fijar); };
    inp.onfocus = () => abrirSelector(inp, fijar);
    inp.onblur = () => setTimeout(() => { if (selector && selector.inp === inp && !selector.panel.matches(':hover')) cerrarSelector(); }, 120);
    inp.onkeydown = (ev) => teclaSelector(ev, inp, fijar);
    return C.el('div', { class: 'fila-sensor' }, C.el('label', { for: 'map-' + k }, etq), C.el('span', { class: 'valor mono', 'data-k': k, 'data-u': unidad || '' }, '—'), inp);
  }));

  cont.append(
    C.el('div', { class: 'ajustes-cab' }, C.el('h1', {}, 'Ajustes'), C.el('span', { class: 'relleno' }),
      C.el('button', { class: 'control', onclick: () => mostrarAjustes() }, 'Descartar cambios'),
      C.el('button', { class: 'principal', id: 'btnGuardarAjustes', onclick: guardar }, 'Guardar ajustes')),
    C.el('div', { class: 'ajustes-rejilla' },
      seccion('FPS de juegos', 'Qué cuenta como juego para mostrar los FPS, el modo juego y la regla «Al jugar».',
        C.el('div', { class: 'opciones', role: 'radiogroup', 'aria-label': 'Detección de juegos' },
          opcionRadio('modoFps', 'ventanas', fps.modo, 'Cualquier juego o app 3D al frente', 'En ventana, sin bordes o pantalla completa (recomendado)', elegirModo),
          opcionRadio('modoFps', 'pantalla', fps.modo, 'Solo pantalla completa', 'También ventana sin bordes que cubre el monitor', elegirModo),
          opcionRadio('modoFps', 'lista', fps.modo, 'Solo los juegos de mi lista', 'Ignora todo lo demás', elegirModo)),
        cajaLista,
        C.el('div', { class: 'sub' }, C.el('label', { for: 'ajExcluir' }, 'Nunca contar estos programas (además de navegadores, Discord, OBS…)'), excluir),
        C.el('p', { class: 'nota', id: 'ajFpsAhora' }, '')),
      seccion('Sensores', 'Elige qué sensor de LibreHardwareMonitor es cada dato. Vacío = automático. Haz clic en el campo para ver todos con su valor actual, o escribe para buscar.',
        filasSensores, C.el('p', { class: 'nota', id: 'ajFuenteSensores' }, '')),
      seccion('Bandeja de Windows', null,
        interruptor('ajLhmDirecto', 'Leer sensores sin abrir LibreHardwareMonitor', 'Sin ventana y sin icono en la bandeja (usa su librería). Si no funciona en tu PC, Zmatrix abre la app como antes', borrador.lhm.modo !== 'app', (v) => { if (v) delete borrador.lhm.modo; else borrador.lhm.modo = 'app'; }),
        interruptor('ajLhmIniciar', 'Leer sensores al iniciar Zmatrix', 'Con la librería de LHM o abriendo la app (si no está abierta y está en herramientas\\)', borrador.lhm.iniciar !== false, (v) => { borrador.lhm.iniciar = v; }),
        interruptor('ajLhmIcono', 'Abrir LibreHardwareMonitor oculto', 'Cuando se usa la app: sin icono en la bandeja y sin ventana (Windows 10 y 11). Si ya estaba abierto, ciérralo para que Zmatrix lo abra así', borrador.lhm.ocultarIcono !== false, (v) => { borrador.lhm.ocultarIcono = v; }),
        interruptor('ajUsbIcono', 'Quitar el LCD del icono de USB', '«Quitar hardware de forma segura» ya no sale por la pantalla; con memorias USB sí', borrador.usb.ocultarIcono !== false, (v) => { borrador.usb.ocultarIcono = v; })),
      seccion('Inicio y ventana', null,
        interruptor('ajInicioWin', 'Iniciar con Windows', datos.esWindows ? 'En la bandeja, como administrador, sin preguntar' : 'Solo en Windows', !!datos.inicioWindows, async (v) => {
          const r = await window.zm.inicioWindows(v);
          C.$('ajInicioWin').checked = !!r;
          C.aviso(r ? 'Zmatrix arrancará con Windows' : 'Zmatrix ya no arrancará con Windows');
        }),
        C.el('label', { class: 'campo ancho', for: 'ajPrevia' }, C.el('span', {}, 'Vista previa en esta ventana'),
          selectPrevia()),
        C.el('p', { class: 'nota' }, 'Solo cambia lo fluida que se ve la vista previa aquí (menos = menos CPU). El LCD siempre va a sus fps.')),
      ...seccionesPantalla({ C, b: borrador, seccion, interruptor, disenos: listaDisenos, repintar: () => { const y = C.$('vistaAjustes').scrollTop; pintar(); C.$('vistaAjustes').scrollTop = y; } }),
      seccionColor(),
      seccion('Acerca de', null,
        C.el('p', { class: 'mono' }, `Zmatrix Studio ${datos.versiones.app} · motor ${datos.versiones.motor}`),
        C.el('div', { class: 'fila-botones' }, C.el('button', { class: 'control', onclick: () => window.zm.abrirCarpeta() }, 'Abrir carpeta de diseños')),
        C.el('p', { class: 'nota' }, '¿Algo no funciona? «Crear diagnóstico» guarda un archivo .txt en tu Escritorio con lo necesario para encontrar el problema (versiones, pantallas, audio, LCD, tareas de inicio y el registro). Mándalo tal cual.'),
        C.el('div', { class: 'fila-botones' },
          C.el('button', { class: 'principal', id: 'btnDiagnostico', onclick: crearDiagnostico }, 'Crear diagnóstico'),
          C.el('button', { class: 'control', onclick: () => window.zm.abrirRegistro() }, 'Ver registro')))));
  C.$('ajInicioWin').disabled = !datos.esWindows;
  pintarListaSensores();
}
async function crearDiagnostico() {
  const b = C.$('btnDiagnostico');
  b.disabled = true; b.textContent = 'Creando…';
  try {
    const ruta = await window.zm.diagnostico();
    const nombre = String(ruta).split(/[\\/]/).pop();
    C.aviso(`Listo: «${nombre}» quedó en tu Escritorio`);
    C.$('btnDiagnostico').dataset.ruta = ruta;
  } catch (e) { C.aviso('No pude crear el diagnóstico: ' + e.message, true); }
  b.disabled = false; b.textContent = 'Crear diagnóstico';
}

// Color de la app: se ve al instante; se guarda con «Guardar ajustes» (Descartar lo regresa)
function seccionColor() {
  const actual = esColor(borrador.colorApp) ? borrador.colorApp.toUpperCase() : COLOR_PREDETERMINADO;
  const elegir = (hex) => {
    borrador.colorApp = hex.toUpperCase();
    aplicarColor(borrador.colorApp);
    for (const m of document.querySelectorAll('.muestra')) m.setAttribute('aria-checked', String(m.dataset.color === borrador.colorApp));
    C.$('ajColor').value = borrador.colorApp.toLowerCase();
    C.$('ajColorHex').textContent = borrador.colorApp;
  };
  const muestras = C.el('div', { class: 'muestras', role: 'radiogroup', 'aria-label': 'Colores sugeridos' }, PRESETS.map(([hex, nombre]) => {
    const b = C.el('button', { class: 'muestra', role: 'radio', title: nombre, 'aria-label': nombre, 'aria-checked': String(hex === actual), 'data-color': hex, style: `background:${hex}` });
    b.onclick = () => elegir(hex);
    return b;
  }));
  const inp = C.el('input', { type: 'color', id: 'ajColor', value: actual.toLowerCase(), 'aria-label': 'Color a tu gusto' });
  inp.oninput = () => elegir(inp.value);
  return seccion('Color de la app', 'El color de botones, contornos, selecciones y detalles. Se ve al instante; se guarda con «Guardar ajustes».',
    muestras,
    C.el('div', { class: 'fila-color' }, inp, C.el('span', { class: 'mono', id: 'ajColorHex' }, actual), C.el('span', { class: 'relleno' }),
      C.el('button', { class: 'control', onclick: () => elegir(COLOR_PREDETERMINADO) }, 'Restablecer')));
}

function selectPrevia() {
  const s = C.el('select', { id: 'ajPrevia', class: 'control' }, [[15, '15 fps (fluida)'], [10, '10 fps'], [5, '5 fps (mínimo de CPU)']].map(([v, t]) => C.el('option', { value: v, selected: (borrador.previaFps || 15) === v }, t)));
  s.onchange = () => { borrador.previaFps = +s.value; };
  return s;
}
// Selector de sensores propio (la lista nativa del navegador no tiene barra ni buscador decente)
let selector = null;
function pintarListaSensores() { if (selector) filtrarSelector(); }
function alDesplazar(ev) { if (selector && !selector.panel.contains(ev.target)) colocarSelector(); }
function cerrarSelector() {
  if (!selector) return;
  selector.inp.setAttribute('aria-expanded', 'false');
  selector.panel.remove();
  window.removeEventListener('resize', colocarSelector);
  document.removeEventListener('scroll', alDesplazar, true);
  selector = null;
}
function abrirSelector(inp, fijar) {
  if (!selector || selector.inp !== inp) {
    cerrarSelector();
    const panel = C.el('div', { class: 'selector-sensores', role: 'listbox' });
    panel.onmousedown = (ev) => ev.preventDefault(); // que el input no pierda el foco
    document.body.append(panel);
    selector = { inp, fijar, panel, activo: -1, items: [] };
    inp.setAttribute('aria-expanded', 'true');
    window.addEventListener('resize', colocarSelector);
    document.addEventListener('scroll', alDesplazar, true);
  }
  filtrarSelector();
}
function filtrarSelector() {
  const { inp, panel } = selector;
  const palabras = inp.value.toLowerCase().split(/\s+/).filter(Boolean);
  const exacto = sensoresLHM.some((s) => s.nombre === inp.value.toLowerCase().trim());
  const lista = exacto ? sensoresLHM : sensoresLHM.filter((s) => palabras.every((p) => s.nombre.includes(p)));
  panel.textContent = '';
  selector.items = [{ nombre: '', etiqueta: 'Automático (detectar solo)' }, ...lista.map((s) => ({ nombre: s.nombre, valor: s.valor }))];
  selector.items.forEach((it, i) => {
    const partes = it.nombre.split(' > ');
    const fila = C.el('div', { class: 'opcion-sensor' + (it.nombre === inp.value.toLowerCase().trim() ? ' elegido' : ''), role: 'option', 'data-i': i },
      it.etiqueta ? C.el('span', { class: 'nombre auto' }, it.etiqueta)
        : C.el('span', { class: 'nombre' }, C.el('span', { class: 'ruta' }, partes.slice(0, -1).join(' › ') + ' › '), partes[partes.length - 1]),
      C.el('span', { class: 'val mono' }, it.valor != null ? String(Math.round(it.valor * 100) / 100) : ''));
    fila.onclick = () => { selector.fijar(it.nombre); cerrarSelector(); inp.blur(); };
    panel.append(fila);
  });
  if (!sensoresLHM.length) panel.append(C.el('div', { class: 'opcion-sensor vacio' }, 'Sin sensores: ¿está abierto LibreHardwareMonitor?'));
  else if (!lista.length) panel.append(C.el('div', { class: 'opcion-sensor vacio' }, 'Ningún sensor coincide'));
  colocarSelector();
  if (!selector) return;
  selector.activo = -1;
  panel.querySelector('.elegido')?.scrollIntoView({ block: 'nearest' });
}
// Arriba o abajo del campo, donde haya mas espacio; con barra de desplazamiento
function colocarSelector() {
  const { inp, panel } = selector;
  const r = inp.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) { cerrarSelector(); return; }
  const abajo = innerHeight - r.bottom - 12, arriba = r.top - 12;
  const haciaAbajo = abajo >= arriba || abajo >= 220;
  const alto = Math.max(80, Math.min(340, haciaAbajo ? abajo : arriba));
  const ancho = Math.min(560, innerWidth - 24);
  Object.assign(panel.style, { left: Math.max(12, Math.min(r.left, innerWidth - ancho - 12)) + 'px', width: ancho + 'px', maxHeight: alto + 'px' });
  if (haciaAbajo) { panel.style.top = r.bottom + 4 + 'px'; panel.style.bottom = ''; }
  else { panel.style.bottom = innerHeight - r.top + 4 + 'px'; panel.style.top = ''; }
}
function teclaSelector(ev, inp, fijar) {
  if (!selector) { if (ev.key === 'ArrowDown') abrirSelector(inp, fijar); return; }
  const filas = [...selector.panel.querySelectorAll('.opcion-sensor[data-i]')];
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    selector.activo = Math.max(0, Math.min(filas.length - 1, selector.activo + (ev.key === 'ArrowDown' ? 1 : -1)));
    filas.forEach((f, i) => f.classList.toggle('activo', i === selector.activo));
    filas[selector.activo]?.scrollIntoView({ block: 'nearest' });
  } else if (ev.key === 'Enter' && selector.activo >= 0) { ev.preventDefault(); filas[selector.activo].click(); }
  else if (ev.key === 'Escape') { ev.preventDefault(); cerrarSelector(); }
}
async function pintarValores() {
  const fuenteSens = C.$('ajFuenteSensores');
  if (fuenteSens && C.E.ultStats && C.E.ultStats.sensores) fuenteSens.textContent = 'Leyendo de: ' + C.E.ultStats.sensores;
  let d;
  try { d = await window.zm.sensores(); } catch (_) { return; }
  for (const span of document.querySelectorAll('#filasSensores .valor')) {
    const v = d[span.dataset.k];
    span.textContent = v == null ? '—' : `${Math.round(v * 10) / 10}${span.dataset.u ? ' ' + span.dataset.u : ''}`;
  }
  const f = C.$('ajFpsAhora');
  if (f) f.textContent = d.fps > 0 ? `Ahora: ${Math.round(d.fps)} FPS${d.fpsApp ? ' en ' + d.fpsApp : ''}` : 'Ahora: ningún juego detectado';
}
async function guardar() {
  const b = C.$('btnGuardarAjustes');
  b.disabled = true;
  b.textContent = 'Aplicando…';
  try {
    const r = await window.zm.guardarAjustes(borrador);
    C.aviso(r.reiniciado ? 'Ajustes guardados. El motor se reinició para aplicarlos.' : 'Ajustes guardados');
    datos = await window.zm.leerAjustes();
  } catch (e) { C.aviso(C.limpiarError(e), true); }
  b.disabled = false;
  b.textContent = 'Guardar ajustes';
}
