// Zmatrix Studio — editor (ventana). Habla con el motor solo a través de window.zm (preload.js).
import { iniciarDispositivos, pintarPildora, pintarForma } from './dispositivos.js';
import { ESQUEMA, ESQUEMA_DISENO, NUEVOS, PALETA, TIPOS, METRICAS, F, nombreCapa, etiquetaMetrica } from './esquema.js';
import { iniciarInicio, mostrarInicio, alAbrir, pintarMios } from './inicio.js';
import { iniciarAjustes, mostrarAjustes, alCambiarDispositivos } from './ajustes.js';
import { iniciarAyuda, mostrarAyuda } from './ayuda.js';
import { iniciarMedios, mostrarMedios, elegirDeBiblioteca, alProgreso as progresoMedio } from './medios.js';
import { aplicarColor } from './tema.js';

const $ = (id) => document.getElementById(id);
// Medidas del lienzo: 480x480 en el LCD; en los navegadores, la forma de su pantalla (el lado corto mide 480)
const lienzo = () => (E.diseno && E.diseno.lienzo) || { ancho: 480, alto: 480 };
// Escala real de la vista previa (px de pantalla por px del lienzo). Se mide, no se supone: depende del
// tamano de la ventana y del escalado de Windows.
let ESCALA = 576 / 480;
function ajustarLcd() {
  const esc = document.querySelector('.escenario');
  if (!esc) return;
  const aire = 2 * 14 + 2 + 24, L = lienzo(); // bisel + borde + aire
  // en pasos de 10 % (5 % si no es cuadrado): escala limpia
  const paso = L.ancho === L.alto ? 0.1 : 0.05;
  const k = Math.max(0.3, Math.min(1.5, Math.floor(Math.min((esc.clientWidth - aire) / L.ancho, (esc.clientHeight - aire) / L.alto) / paso + 1e-6) * paso));
  const lcd = document.getElementById('lcd');
  lcd.style.width = L.ancho * k + 'px'; lcd.style.height = L.alto * k + 'px';
  document.getElementById('tamLienzo').textContent = `${L.ancho} × ${L.alto}`;
  medirEscala();
}
function medirEscala() {
  const w = document.getElementById('lcd').getBoundingClientRect().width;
  if (w > 0) ESCALA = w / lienzo().ancho;
  if (typeof pintarCaja === 'function' && E.diseno) pintarCaja();
}
const clonar = (o) => JSON.parse(JSON.stringify(o));

const E = {
  nombre: '', diseno: null, sel: 'diseno', // 'diseno' o el indice del elemento
  historial: [], futuro: [], sucio: false, limites: [], arrastre: null, grupo: [], vista: 'inicio', usb: null, fuentes: { incluidas: [], sistema: [] }, lcd: true, colapsados: new Set(),
};
window.__zm = E; // para pruebas automaticas
setTimeout(() => { window.__zmf = { bajoPuntero, esquinaBajo, seleccionarVarios, seleccionar, reordenarCapa, guiasMagneticas, miembrosGrupo }; });

/* ---------- utilidades de propiedades con ruta "a.b" ---------- */
function leer(obj, ruta) { return ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function escribir(obj, ruta, valor) {
  const ks = ruta.split('.');
  let o = obj;
  for (const k of ks.slice(0, -1)) { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
  if (valor === undefined) delete o[ks.at(-1)]; else o[ks.at(-1)] = valor;
}

/* ---------- cambios, historial y envio al motor ---------- */
let envioPendiente = false;
function enviar() {
  if (envioPendiente) return;
  envioPendiente = true;
  requestAnimationFrame(() => { envioPendiente = false; window.zm.enviarDiseno(E.diseno); pedirLimites(); });
}
function guardarHistorial() {
  E.historial.push(clonar(E.diseno));
  if (E.historial.length > 500) E.historial.shift(); // ~500 pasos atras
  E.futuro = [];
}
function marcarSucio(v = true) { if (E.sucio !== v && window.zm.avisarSucio) window.zm.avisarSucio(v); E.sucio = v; $('sucio').hidden = !v; $('btnDeshacer').disabled = !E.historial.length; $('btnRehacer').disabled = !E.futuro.length; }
// fn modifica E.diseno. render: 'todo' (estructura cambio) | 'capas' | 'nada' (escribiendo en el inspector)
function cambiar(fn, { historial = true, render = 'todo' } = {}) {
  if (historial) guardarHistorial();
  fn(E.diseno);
  marcarSucio();
  enviar();
  if (render === 'todo') { pintarCapas(); pintarInspector(); } else if (render === 'capas') pintarCapas();
  pintarCaja();
}
function deshacer() {
  if (!E.historial.length) return;
  E.futuro.push(clonar(E.diseno));
  E.diseno = E.historial.pop();
  corregirSel(); marcarSucio(); enviar(); pintarTodo();
}
function rehacer() {
  if (!E.futuro.length) return;
  E.historial.push(clonar(E.diseno));
  E.diseno = E.futuro.pop();
  corregirSel(); marcarSucio(); enviar(); pintarTodo();
}
function corregirSel() {
  if (E.sel === 'grupo') {
    E.grupo = E.grupo.filter((i) => E.diseno.elementos[i]);
    if (E.grupo.length < 2) { E.sel = E.grupo.length ? E.grupo[0] : 'diseno'; E.grupo = []; }
  } else if (E.sel !== 'diseno' && !E.diseno.elementos[E.sel]) E.sel = 'diseno';
}

/* ---------- capas ---------- */
const svgOjo = (on) => on
  ? '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>'
  : '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 14L14 2" stroke="currentColor" stroke-width="1.4"/></svg>';

const svgCandado = (cerrado) => cerrado
  ? '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
  : '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 7V5a3 3 0 0 1 5.8-1" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
const miembrosGrupo = (nombre) => E.diseno.elementos.map((e, i) => (e.grupo === nombre ? i : -1)).filter((i) => i >= 0);
function filaGrupo(nombre, sel) {
  const miembros = miembrosGrupo(nombre);
  const todos = miembros.length && miembros.every((i) => sel.has(i));
  const li = el('li', { class: 'capa capa-grupo' + (todos ? ' sel' : ''), title: 'Clic: elegir el grupo · Doble clic: cambiar el nombre', 'data-grupo': nombre });
  const abierto = !E.colapsados.has(nombre);
  const flecha = el('button', { class: 'ojo', 'aria-label': (abierto ? 'Plegar ' : 'Desplegar ') + nombre, 'aria-expanded': String(abierto) }, abierto ? '▾' : '▸');
  flecha.onclick = (ev) => { ev.stopPropagation(); if (abierto) E.colapsados.add(nombre); else E.colapsados.delete(nombre); pintarCapas(); };
  const desagr = el('button', { class: 'ojo', title: 'Desagrupar', 'aria-label': 'Desagrupar ' + nombre }, '⊟');
  desagr.onclick = (ev) => { ev.stopPropagation(); desagrupar(miembros); };
  li.append(flecha, el('span', { class: 'capa-nombre' }, '▣ ' + nombre), el('span', { class: 'capa-tipo' }, miembros.length + ''), desagr);
  li.onclick = (ev) => { if (ev.ctrlKey || ev.shiftKey || ev.metaKey) seleccionarVarios([...new Set([...seleccion(), ...miembros])]); else seleccionarVarios(miembros); };
  li.ondblclick = () => renombrarGrupo(nombre);
  return li;
}

function pintarCapas() {
  const ul = $('capas');
  ul.textContent = '';
  const els = E.diseno.elementos;
  const sel = new Set(seleccion());
  $('numCapas').textContent = els.length;
  $('capaDiseno').classList.toggle('sel', E.sel === 'diseno');
  // de arriba (frente) hacia abajo (fondo), como en los editores de diseño
  let grupoPrevio = null;
  for (let i = els.length - 1; i >= 0; i--) {
    const e = els[i];
    if (e.grupo !== grupoPrevio) { grupoPrevio = e.grupo; if (e.grupo) ul.append(filaGrupo(e.grupo, sel)); }
    if (e.grupo && E.colapsados.has(e.grupo)) continue;
    const li = document.createElement('li');
    li.className = 'capa' + (sel.has(i) ? ' sel' : '') + (e.activo === false ? ' apagada' : '') + (e.grupo ? ' en-grupo' : '') + (e.bloqueado ? ' bloqueada' : '');
    li.dataset.i = i;
    li.draggable = true;
    li.title = 'Arrastra para cambiar el orden · Ctrl o Shift + clic: seleccionar varios';
    const ojo = document.createElement('button');
    ojo.className = 'ojo';
    ojo.draggable = false;
    ojo.setAttribute('aria-label', (e.activo === false ? 'Mostrar ' : 'Ocultar ') + nombreCapa(e));
    ojo.innerHTML = svgOjo(e.activo !== false);
    ojo.onclick = (ev) => { ev.stopPropagation(); cambiar((d) => { d.elementos[i].activo = d.elementos[i].activo === false ? undefined : false; if (d.elementos[i].activo === undefined) delete d.elementos[i].activo; }, { render: 'capas' }); };
    const nombre = document.createElement('span');
    nombre.className = 'capa-nombre';
    nombre.textContent = nombreCapa(e);
    const tipo = document.createElement('span');
    tipo.className = 'capa-tipo';
    tipo.textContent = e.tipo;
    const candado = document.createElement('button');
    candado.className = 'ojo candado' + (e.bloqueado ? ' activo' : '');
    candado.draggable = false;
    candado.title = e.bloqueado ? 'Desbloquear (se podrá mover en la pantalla)' : 'Bloquear (no se mueve ni se elige en la pantalla)';
    candado.setAttribute('aria-label', (e.bloqueado ? 'Desbloquear ' : 'Bloquear ') + nombreCapa(e));
    candado.setAttribute('aria-pressed', String(!!e.bloqueado));
    candado.innerHTML = svgCandado(!!e.bloqueado);
    candado.onclick = (ev) => { ev.stopPropagation(); cambiar((d) => { if (d.elementos[i].bloqueado) delete d.elementos[i].bloqueado; else d.elementos[i].bloqueado = true; }, { render: 'capas' }); pintarCaja(); };
    li.append(ojo, nombre, tipo, candado);
    li.onclick = (ev) => seleccionar(i, { sumar: ev.ctrlKey || ev.metaKey || ev.shiftKey });
    // reordenar arrastrando: se suelta encima (al frente) o debajo (al fondo) de otra capa
    li.addEventListener('dragstart', (ev) => { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/x-zm-capa', String(i)); li.classList.add('arrastrando'); });
    li.addEventListener('dragend', () => { li.classList.remove('arrastrando'); limpiarMarcasCapas(); });
    li.addEventListener('dragover', (ev) => {
      if (![...ev.dataTransfer.types].includes('text/x-zm-capa')) return;
      ev.preventDefault();
      const r = li.getBoundingClientRect();
      const arriba = ev.clientY < r.top + r.height / 2;
      limpiarMarcasCapas();
      li.classList.add(arriba ? 'soltar-arriba' : 'soltar-abajo');
    });
    li.addEventListener('dragleave', () => li.classList.remove('soltar-arriba', 'soltar-abajo'));
    li.addEventListener('drop', (ev) => {
      ev.preventDefault();
      const desde = parseInt(ev.dataTransfer.getData('text/x-zm-capa'), 10);
      const r = li.getBoundingClientRect();
      const arriba = ev.clientY < r.top + r.height / 2;
      limpiarMarcasCapas();
      if (!Number.isInteger(desde)) return;
      // en la lista "arriba" = mas al frente = indice mayor
      reordenarCapa(desde, arriba ? i + 1 : i);
    });
    ul.append(li);
  }
}
function limpiarMarcasCapas() { for (const x of document.querySelectorAll('.capa.soltar-arriba, .capa.soltar-abajo')) x.classList.remove('soltar-arriba', 'soltar-abajo'); }
// Mueve el elemento "desde" a la posicion "antes de" (indice del arreglo, 0 = fondo). La seleccion lo sigue.
function reordenarCapa(desde, antesDe) {
  const els = E.diseno.elementos;
  if (desde < 0 || desde >= els.length) return;
  let destino = antesDe > desde ? antesDe - 1 : antesDe;
  destino = Math.max(0, Math.min(els.length - 1, destino));
  if (destino === desde) return;
  conSeleccionEstable(() => cambiar((d) => { const [x] = d.elementos.splice(desde, 1); d.elementos.splice(destino, 0, x); }, { render: 'nada' }));
}
// Tras reordenar o borrar, la seleccion sigue a los mismos elementos (por identidad, no por indice)
function conSeleccionEstable(fn) {
  const objs = seleccion().map((i) => E.diseno.elementos[i]);
  fn();
  const nuevos = objs.map((o) => E.diseno.elementos.indexOf(o)).filter((i) => i >= 0);
  E.limites = []; // los indices cambiaron: hasta que lleguen las medidas nuevas
  if (nuevos.length > 1) seleccionarVarios(nuevos); else seleccionar(nuevos.length ? nuevos[0] : 'diseno');
  pedirLimites();
}

/* ---------- seleccion (uno, varios o el diseno) ---------- */
// E.sel: 'diseno' | indice | 'grupo' (entonces E.grupo tiene los indices)
const seleccion = () => (E.sel === 'grupo' ? E.grupo.slice() : typeof E.sel === 'number' ? [E.sel] : []);
function seleccionar(i, opc = {}) {
  if (opc.sumar && i !== 'diseno') {
    const s = new Set(seleccion());
    if (s.has(i)) s.delete(i); else s.add(i);
    seleccionarVarios([...s]);
    return;
  }
  E.sel = i;
  E.grupo = [];
  pintarCapas();
  pintarInspector();
  pintarCaja();
}
function seleccionarVarios(lista) {
  lista = [...new Set(lista)].filter((i) => E.diseno.elementos[i]).sort((a, b) => a - b);
  if (!lista.length) { seleccionar('diseno'); return; }
  if (lista.length === 1) { seleccionar(lista[0]); return; }
  E.sel = 'grupo';
  E.grupo = lista;
  pintarCapas();
  pintarInspector();
  pintarCaja();
}

/* ---------- inspector ---------- */
function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v; else if (k.startsWith('on')) n[k] = v; else if (k === 'html') n.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat(Infinity)) if (h != null) n.append(h);
  return n;
}

let idCampo = 0;
const nuevoId = () => 'c' + (++idCampo);

// Edicion desde el inspector: el historial se guarda una vez por campo (no por tecla)
let campoConHistorial = null;
function editar(objetivo, ruta, valor, opc = {}) {
  const yaGuardado = campoConHistorial === opc.campo && opc.campo;
  cambiar((d) => escribir(objetivo === 'diseno' ? d : d.elementos[E.sel], ruta, valor), { historial: !yaGuardado, render: opc.render || 'capas' });
  if (opc.campo) campoConHistorial = opc.campo;
}

function campoNum(obj, objetivo, f) {
  const id = nuevoId();
  const v = leer(obj, f.k);
  // en el esquema, 480 es «todo el lienzo»
  const L = lienzo(), def = f.def === 480 ? L[f.k] : f.def === 240 ? L[f.k === 'y' ? 'alto' : 'ancho'] / 2 : f.def;
  const inp = el('input', { id, type: 'number', step: f.paso || 1, min: f.min, max: f.max === 480 ? Math.max(L.ancho, L.alto) : f.max, value: v ?? def ?? '' });
  inp.oninput = () => { if (inp.value === '' || isNaN(+inp.value)) return; editar(objetivo, f.k, +inp.value, { campo: id }); };
  inp.onchange = () => { campoConHistorial = null; };
  return el('label', { class: 'campo' + (f.ancho ? ' ancho' : ''), for: id }, el('span', {}, f.etq), inp);
}
function campoTexto(obj, objetivo, f) {
  const id = nuevoId();
  const inp = el('input', { id, type: 'text', value: leer(obj, f.k) ?? '' });
  inp.oninput = () => editar(objetivo, f.k, inp.value, { campo: id });
  inp.onchange = () => { campoConHistorial = null; };
  return el('label', { class: 'campo' + (f.ancho ? ' ancho' : ''), for: id }, el('span', {}, f.etq), inp);
}
function campoSelect(obj, objetivo, f, opciones) {
  const id = nuevoId();
  let v = leer(obj, f.k) ?? f.def;
  const ops = opciones || f.opciones;
  const sel = el('select', { id });
  const lista = [...ops];
  if (f.libre && v != null && !lista.some((o) => String(o[0]) === String(v))) lista.push([v, String(v)]);
  for (const [val, txt] of lista) sel.append(el('option', { value: val, selected: String(val) === String(v) }, txt));
  sel.onchange = () => {
    let nv = sel.value;
    if (f.num || (f.numSiPuede && nv !== '' && !isNaN(+nv))) nv = +nv;
    if (nv === '' && !f.num) nv = undefined; // "del diseno" / "por defecto": se quita la propiedad
    if (f.alCambiar && objetivo !== 'diseno') {
      // el cambio arrastra otros (p. ej. musica circular usa el centro, las demas la esquina)
      cambiar((d) => { const e = d.elementos[E.sel]; const viejo = leer(e, f.k); escribir(e, f.k, nv); f.alCambiar(e, viejo, E.limites[E.sel], lienzo()); }, { render: 'todo' });
    } else editar(objetivo, f.k, nv, { render: 'todo' });
    campoConHistorial = null;
  };
  return el('label', { class: 'campo' + (f.ancho ? ' ancho' : ''), for: id }, el('span', {}, f.etq || ''), sel);
}
const esHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
function selectorColor(valor, alCambiar, etq) {
  const id = nuevoId();
  const pick = el('input', { type: 'color', 'aria-label': etq, value: esHex(valor) ? valor : '#ffffff' });
  const txt = el('input', { id, type: 'text', value: valor ?? '', class: 'mono' });
  pick.oninput = () => { txt.value = pick.value; alCambiar(pick.value, id); };
  txt.oninput = () => { if (txt.value.trim()) { if (esHex(txt.value)) pick.value = txt.value; alCambiar(txt.value.trim(), id); } };
  txt.onchange = pick.onchange = () => { campoConHistorial = null; };
  return [pick, txt, id];
}
function campoColor(obj, objetivo, f) {
  const v = leer(obj, f.k);
  const fila = [];
  if (Array.isArray(v)) {
    v.forEach((c, j) => {
      const [p, t, id] = selectorColor(c, (nv, cid) => { const arr = [...leer(objetivo === 'diseno' ? E.diseno : E.diseno.elementos[E.sel], f.k)]; arr[j] = nv; editar(objetivo, f.k, arr, { campo: cid }); }, f.etq + ' ' + (j + 1));
      fila.push(el('label', { class: 'campo ancho', for: id }, el('span', {}, j === 0 ? f.etq + ' ↘' : '↗'), p, t));
    });
  } else if (v == null && f.opcional) {
    fila.push(el('div', { class: 'campo ancho' }, el('span', {}, f.etq), el('span', { class: 'tenue', style: 'flex:1' }, 'ninguno'),
      el('button', { class: 'control', style: 'height:26px', onclick: () => editar(objetivo, f.k, f.k === 'colorFondo' ? 'rgba(255,255,255,0.12)' : '#ffffff', { render: 'todo' }) }, 'Agregar')));
    return fila;
  } else {
    const [p, t, id] = selectorColor(v, (nv, cid) => editar(objetivo, f.k, nv, { campo: cid }), f.etq);
    fila.push(el('label', { class: 'campo ancho', for: id }, el('span', {}, f.etq), p, t));
  }
  const acciones = [];
  if (f.degradado) {
    acciones.push(Array.isArray(v)
      ? el('button', { class: 'control', onclick: () => editar(objetivo, f.k, v[0], { render: 'todo' }) }, 'Color plano')
      : el('button', { class: 'control', onclick: () => editar(objetivo, f.k, [esHex(v) ? v : '#C6FF3D', '#3DE8FF'], { render: 'todo' }) }, 'Degradado'));
  }
  if (f.opcional && v != null) acciones.push(el('button', { class: 'control', onclick: () => editar(objetivo, f.k, undefined, { render: 'todo' }) }, 'Quitar'));
  if (acciones.length) fila.push(el('div', { class: 'fila-botones campo-ancho', style: 'grid-column:1/-1' }, acciones));
  return fila;
}
function campoBool(obj, objetivo, f) {
  const id = nuevoId();
  const v = leer(obj, f.k);
  const activo = f.siActivo ? v != null && v !== false : v ?? f.def ?? false;
  const inp = el('input', { id, type: 'checkbox', checked: !!activo });
  inp.onchange = () => editar(objetivo, f.k, f.siActivo ? (inp.checked ? clonar(f.siActivo) : undefined) : inp.checked, { render: 'todo' });
  return el('label', { class: 'interruptor campo-ancho', style: 'grid-column:1/-1', for: id }, el('span', {}, f.etq), inp);
}
// Fuente: incluidas (carpeta fuentes del motor) y las instaladas en Windows, con muestra en vivo
function campoFuente(obj, objetivo, f) {
  const id = nuevoId();
  const v = leer(obj, f.k) || '';
  const sel = el('select', { id });
  const delDiseno = E.diseno.fuente || 'del sistema';
  sel.append(el('option', { value: '', selected: !v }, f.global ? 'Predeterminada del sistema' : `Del diseño (${delDiseno})`));
  const grupo = (titulo, nombres) => {
    if (!nombres.length) return;
    const g = el('optgroup', { label: titulo });
    for (const n of nombres) g.append(el('option', { value: n, selected: n === v }, n));
    sel.append(g);
  };
  const inc = E.fuentes.incluidas.map((x) => x.familia);
  grupo('Incluidas con Zmatrix', inc);
  grupo('Instaladas en Windows', E.fuentes.sistema);
  if (v && !inc.includes(v) && !E.fuentes.sistema.includes(v)) sel.append(el('option', { value: v, selected: true }, v + ' (no encontrada)'));
  const efectiva = v || (f.global ? '' : E.diseno.fuente || '');
  const pesoEf = leer(obj, 'peso') || (f.global ? '' : E.diseno.peso) || 'normal';
  const muestra = el('div', { class: 'muestra-fuente', style: `font-family: ${efectiva ? `"${efectiva}", ` : ''}sans-serif; font-weight: ${pesoEf}` }, '12:45  67°C  RPM');
  sel.onchange = () => { editar(objetivo, f.k, sel.value || undefined, { render: 'todo' }); campoConHistorial = null; };
  return [el('label', { class: 'campo ancho', for: id }, el('span', {}, f.global ? 'Fuente' : 'Fuente'), sel), muestra];
}
// Aplica la fuente y el grosor del diseno a todos los textos (quita las fuentes propias)
function campoSincronizar() {
  const conPropia = E.diseno.elementos.filter((x) => x.fuente || x.peso || x.fuenteSufijo || x.fuenteEtiqueta).length;
  const btn = el('button', { class: 'control', style: 'grid-column:1/-1', disabled: !conPropia, onclick: () => {
    cambiar((d) => { for (const x of d.elementos) { delete x.fuente; delete x.peso; delete x.fuenteSufijo; delete x.fuenteEtiqueta; } });
    aviso('Todos los textos usan ahora la fuente del diseño');
  } }, conPropia ? `Usar en todos los textos (${conPropia} con fuente propia)` : 'Todos los textos usan esta fuente');
  return [btn, el('p', { class: 'nota', style: 'grid-column:1/-1' }, 'Cada texto puede tener su propia fuente en su inspector; «Del diseño» la sincroniza con esta.')];
}
// Que significa "Auto" con el fondo actual (lo mismo que decide el motor)
function notaFps(d) {
  const t = d.fondo.tipo, video = t === 'video' || t === 'gif';
  const part = d.elementos.some((x) => (x.tipo === 'particulas' || x.tipo === 'escena' || (x.tipo === 'analogico' && x.barrido && x.segundero !== false)) && x.activo !== false);
  const musica = d.elementos.some((x) => x.tipo === 'musica' && x.activo !== false);
  let txt;
  if (d.fps !== 'auto' && d.fps != null) txt = `Se envían ${d.fps} cuadros por segundo con cualquier fondo.`;
  else if (video) txt = 'Auto: los cuadros por segundo del propio video (lo más fluido).';
  else if (musica) txt = 'Auto: 30 cuadros por segundo, para que la música se vea fluida.';
  else if (part) txt = 'Auto: 24 cuadros por segundo, para que las animaciones se vean fluidas.';
  else txt = 'Auto: 10 cuadros por segundo (no hay nada que se mueva solo; la hora y las métricas se ven suaves). Con partículas sube a 24.';
  return el('p', { class: 'nota', style: 'grid-column:1/-1' }, txt);
}
// Porcentaje (se guarda 0..1): deslizador + numero
function campoPct(obj, objetivo, f) {
  const id = nuevoId();
  const v = leer(obj, f.k) ?? f.def ?? 1;
  const pct = Math.round(v * 100);
  const rango = el('input', { type: 'range', min: 0, max: 100, step: 1, value: pct, 'aria-label': f.etq });
  const num = el('input', { id, type: 'number', min: 0, max: 100, step: 1, value: pct });
  const poner = (n, desde) => {
    n = Math.max(0, Math.min(100, Math.round(n)));
    if (desde !== rango) rango.value = n;
    if (desde !== num) num.value = n;
    editar(objetivo, f.k, n / 100, { campo: id });
  };
  rango.oninput = () => poner(+rango.value, rango);
  num.oninput = () => { if (num.value !== '' && !isNaN(+num.value)) poner(+num.value, num); };
  rango.onchange = num.onchange = () => { campoConHistorial = null; };
  return el('label', { class: 'campo ancho pct', for: id }, el('span', {}, f.etq), rango, num, el('span', { class: 'unidad' }, '%'));
}
// opcional: con un tercer boton "Sin dato" (iconos: la animacion va a velocidad fija)
function campoDato(e, opcional = false) {
  const modoSensor = e.sensor != null;
  const sinDato = opcional && !e.metrica && e.sensor == null;
  const seg = el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Origen del dato', style: 'grid-column:1/-1' },
    opcional ? el('button', { 'aria-pressed': String(sinDato), onclick: () => cambiar((d) => { const x = d.elementos[E.sel]; delete x.sensor; delete x.metrica; }) }, 'Sin dato') : null,
    el('button', { 'aria-pressed': String(!modoSensor && !sinDato), onclick: () => cambiar((d) => { const x = d.elementos[E.sel]; delete x.sensor; x.metrica = x.metrica || 'cpuUsage'; }) }, 'Métrica'),
    el('button', { 'aria-pressed': String(modoSensor), onclick: () => { cargarSensores(); cambiar((d) => { const x = d.elementos[E.sel]; delete x.metrica; x.sensor = x.sensor || ''; }); } }, 'Sensor'));
  if (sinDato) return [seg];
  if (!modoSensor) {
    const id = nuevoId();
    const sel = el('select', { id });
    for (const [k, t, u] of METRICAS) sel.append(el('option', { value: k, selected: k === e.metrica }, `${t} (${u})`));
    sel.onchange = () => cambiar((d) => {
      const x = d.elementos[E.sel];
      const anterior = (METRICAS.find((m) => m[0] === x.metrica) || [])[2];
      x.metrica = sel.value;
      const u = (METRICAS.find((m) => m[0] === sel.value) || [])[2];
      if (x.tipo === 'valor' && (x.sufijo == null || x.sufijo === anterior)) x.sufijo = u; // la unidad sigue a la metrica
    });
    return [seg, el('label', { class: 'campo ancho', for: id }, el('span', {}, 'Dato'), sel)];
  }
  const id = nuevoId();
  const inp = el('input', { id, type: 'text', list: 'listaSensores', value: e.sensor, placeholder: 'Busca: Fan #2, GPU Core, Used Space…' });
  inp.oninput = () => editar('el', 'sensor', inp.value, { campo: id });
  inp.onchange = () => { campoConHistorial = null; };
  return [seg, el('label', { class: 'campo ancho', for: id }, el('span', {}, 'Sensor'), inp),
    el('p', { class: 'nota', style: 'grid-column:1/-1' }, 'Cualquiera de los sensores de LibreHardwareMonitor. Escribe parte del nombre.')];
}
// Selector visual de iconos (las vistas previas las dibuja el motor una vez)
let iconosCache = null;
function campoIcono(e) {
  const grid = el('div', { class: 'rejilla-iconos', role: 'radiogroup', 'aria-label': 'Icono' });
  const pintar = (lista) => {
    grid.textContent = '';
    for (const [n, info] of Object.entries(lista)) {
      grid.append(el('button', { class: 'boton-icono', role: 'radio', 'aria-checked': String((e.icono || 'ventilador') === n), title: info.titulo, 'aria-label': info.titulo,
        onclick: () => editar('el', 'icono', n, { render: 'todo' }) }, el('img', { src: 'data:image/png;base64,' + info.png, alt: '' })));
    }
  };
  if (iconosCache) pintar(iconosCache);
  else window.zm.iconos().then((l) => { iconosCache = l; pintar(l); }).catch(() => grid.append(el('p', { class: 'nota' }, 'No pude cargar los iconos')));
  return grid;
}
function campoRango(e, objetivo) {
  return [campoNum(e, objetivo, { k: 'min', etq: 'Mín', def: 0 }), campoNum(e, objetivo, { k: 'max', etq: 'Máx', def: 100 })];
}
const TIPOS_ESQ = [['recta', 'Recta'], ['redonda', 'Redonda'], ['corte', 'Corte']];
function campoEsquinas(e) {
  const iguales = !Array.isArray(e.esquinas);
  const lista = iguales ? [e.esquinas || { tipo: 'recta' }] : e.esquinas;
  const nombres = iguales ? ['Todas'] : ['Sup. izq.', 'Sup. der.', 'Inf. der.', 'Inf. izq.'];
  const filas = lista.map((q, j) => {
    const set = (cambio) => cambiar((d) => {
      const x = d.elementos[E.sel];
      if (iguales) x.esquinas = { ...(x.esquinas || { tipo: 'recta' }), ...cambio };
      else x.esquinas[j] = { ...x.esquinas[j], ...cambio };
    }, { render: 'todo' });
    const segs = el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Esquina ' + nombres[j] },
      TIPOS_ESQ.map(([t, txt]) => el('button', { 'aria-pressed': String((q.tipo || 'recta') === t), onclick: () => set({ tipo: t, tam: q.tam || 14 }) }, txt)));
    const id = nuevoId();
    const tam = el('input', { id, type: 'number', min: 0, max: 120, value: q.tam ?? 0, disabled: (q.tipo || 'recta') === 'recta' });
    tam.oninput = () => { if (tam.value !== '') cambiar((d) => { const x = d.elementos[E.sel]; if (iguales) x.esquinas = { ...x.esquinas, tam: +tam.value }; else x.esquinas[j] = { ...x.esquinas[j], tam: +tam.value }; }, { render: 'nada' }); };
    return el('div', { style: 'grid-column:1/-1; display:flex; flex-direction:column; gap:6px' },
      el('span', { class: 'tenue', style: 'font-size:11px' }, nombres[j]), segs,
      el('label', { class: 'campo', for: id }, el('span', {}, 'Tamaño'), tam));
  });
  const id = nuevoId();
  const chk = el('input', { id, type: 'checkbox', checked: iguales });
  chk.onchange = () => cambiar((d) => {
    const x = d.elementos[E.sel];
    const base = Array.isArray(x.esquinas) ? x.esquinas[0] : x.esquinas || { tipo: 'recta' };
    x.esquinas = chk.checked ? { ...base } : [0, 1, 2, 3].map(() => ({ ...base }));
  });
  return [el('label', { class: 'interruptor', style: 'grid-column:1/-1', for: id }, el('span', {}, 'Igual en las 4'), chk), ...filas];
}
function campoColores(e) {
  const cols = e.colores || [];
  const filas = cols.map((c, j) => {
    const [p, t, id] = selectorColor(c, (nv, cid) => { const arr = [...E.diseno.elementos[E.sel].colores]; arr[j] = nv; editar('el', 'colores', arr, { campo: cid }); }, 'Color ' + (j + 1));
    return el('label', { class: 'campo ancho', for: id }, el('span', {}, String(j + 1)), p, t,
      cols.length > 1 ? el('button', { class: 'ojo', 'aria-label': 'Quitar color ' + (j + 1), onclick: (ev) => { ev.preventDefault(); cambiar((d) => d.elementos[E.sel].colores.splice(j, 1)); } }, '×') : null);
  });
  filas.push(el('button', { class: 'control', style: 'grid-column:1/-1', onclick: () => cambiar((d) => { const x = d.elementos[E.sel]; x.colores = [...(x.colores || []), '#ffffff']; }) }, '+ Color'));
  return filas;
}
function campoMedio(obj, objetivo, f) {
  const tipoMedio = typeof f.tipoMedio === 'function' ? f.tipoMedio(E.diseno) : f.tipoMedio;
  const ruta = leer(obj, f.k) || '';
  const btn = el('button', { class: 'control', onclick: async () => {
    const r = await elegirDeBiblioteca(tipoMedio);
    if (!r) return;
    editar(objetivo, f.k, r, { render: 'todo' });
    if (objetivo === 'diseno' && tipoMedio === 'video') { // un GIF tambien va como "video" (ffmpeg los lee igual)
      // otro medio: el tramo del anterior ya no aplica (los de la biblioteca ya vienen recortados)
      cambiar((d) => { d.fondo.tipo = /\.gif$/i.test(r) ? 'gif' : 'video'; delete d.fondo.inicio; delete d.fondo.fin; }, { historial: false });
    }
  } }, 'Elegir de la biblioteca…');
  return [el('div', { class: 'campo ancho' }, el('span', {}, 'Archivo'), el('span', { class: 'mono', style: 'flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap', title: ruta }, ruta.split(/[\\/]/).pop() || 'ninguno')), el('div', { style: 'grid-column:1/-1' }, btn)];
}
// Colores segun el valor: [{ desde, color }]. Gana el umbral mas alto que el dato alcanza.
function campoUmbrales(e) {
  const lista = Array.isArray(e.coloresValor) ? e.coloresValor : [];
  const unidad = ((METRICAS.find(([k]) => k === e.metrica) || [])[2]) || '';
  const guardar = (fn) => cambiar((d) => { const x = d.elementos[E.sel]; x.coloresValor = Array.isArray(x.coloresValor) ? x.coloresValor : []; fn(x.coloresValor); if (!x.coloresValor.length) delete x.coloresValor; });
  const filas = lista.map((u, i) => {
    const n = el('input', { type: 'number', class: 'control', value: String(u.desde), 'aria-label': 'Desde', step: 'any' });
    n.onchange = () => guardar((c) => { c[i].desde = Number(n.value) || 0; c.sort((a, b) => a.desde - b.desde); });
    const col = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(u.color) ? u.color : '#ff0000', 'aria-label': 'Color' });
    col.onchange = () => guardar((c) => { c[i].color = col.value; });
    return el('div', { class: 'umbral' }, el('span', { class: 'tenue' }, 'desde'), n, el('span', { class: 'tenue' }, unidad), col,
      el('button', { class: 'icono', type: 'button', title: 'Quitar', 'aria-label': 'Quitar umbral', onclick: () => guardar((c) => c.splice(i, 1)) }, '✕'));
  });
  const sugerido = () => {
    const ult = lista[lista.length - 1];
    if (ult) return { desde: Math.round(Number(ult.desde) * 1.15 + 1), color: '#FF2A3D' };
    return /temp/i.test(e.metrica || '') ? { desde: 70, color: '#FFC23D' } : { desde: 80, color: '#FF2A3D' };
  };
  return [el('div', { class: 'umbrales' },
    ...filas,
    el('div', { class: 'fila-botones' },
      el('button', { class: 'control', type: 'button', onclick: () => guardar((c) => c.push(sugerido())) }, '+ Color'),
      lista.length ? null : el('button', { class: 'control', type: 'button', title: 'Amarillo desde 70 y rojo desde 85', onclick: () => guardar((c) => c.push({ desde: 70, color: '#FFC23D' }, { desde: 85, color: '#FF2A3D' })) }, 'Semáforo de temperatura')),
    el('p', { class: 'nota', style: 'margin:0' }, lista.length ? 'Por debajo del primero se usa el color normal.' : 'El color cambia según el valor (p. ej. amarillo desde 70 °C, rojo desde 85 °C).'))];
}

// Imagen o video dentro de un panel: se recorta a su silueta
function campoMedioForma(e) {
  const ruta = e.video || e.imagen || '';
  const poner = async (tipo) => {
    const r = await elegirDeBiblioteca(tipo);
    if (!r) return;
    const video = tipo === 'video';
    cambiar((d) => { const x = d.elementos[E.sel]; delete x.imagen; delete x.video; x[video ? 'video' : 'imagen'] = r; if (x.relleno && (x.opacidad == null || x.opacidad > 0.5)) x.opacidad = 0.25; });
  };
  const quitar = () => cambiar((d) => { const x = d.elementos[E.sel]; delete x.imagen; delete x.video; delete x.ajusteMedio; delete x.opacidadMedio; });
  return [
    el('div', { class: 'campo ancho' }, el('span', {}, e.video ? 'Video' : 'Imagen'), el('span', { class: 'mono', style: 'flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap', title: ruta }, ruta.split(/[\\/]/).pop() || 'ninguno')),
    el('div', { class: 'fila-botones', style: 'grid-column:1/-1' },
      el('button', { class: 'control', onclick: () => poner('imagen') }, 'Imagen…'),
      el('button', { class: 'control', onclick: () => poner('video') }, 'Video / GIF…'),
      ruta ? el('button', { class: 'control', onclick: quitar }, 'Quitar') : null),
    ruta ? el('p', { class: 'nota', style: 'grid-column:1/-1' }, 'El relleno del panel queda encima como un tinte: baja su opacidad para ver más el medio.') : null,
  ];
}

// Fondo de video: elegir el tramo que se repite
const mmss = (t) => { if (t == null || !Number.isFinite(t)) return '—'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0'); };
function campoRecortar(d) {
  const f = d.fondo;
  const hay = Number(f.inicio) > 0 || Number(f.fin) > 0;
  return [el('div', { class: 'fila-botones', style: 'grid-column:1/-1' },
    el('button', { class: 'control', id: 'btnRecortar', onclick: abrirRecorte }, '✂ Recortar…'),
    el('span', { class: 'nota', style: 'margin:0' }, hay ? `Tramo: ${mmss(Number(f.inicio) || 0)} → ${f.fin ? mmss(Number(f.fin)) : 'final'}` : 'Se usa el video completo'))];
}
async function abrirRecorte() {
  const f = E.diseno.fondo;
  const url = await window.zm.urlMedio(f.ruta);
  if (!url) { aviso('No encuentro el archivo del video', true); return; }
  let ini = Number(f.inicio) || 0, fin = Number(f.fin) || 0;
  const cerrar = () => { capa.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
  const video = el('video', { src: url, controls: true, muted: true, preload: 'auto', class: 'video-recorte' });
  const barra = el('div', { class: 'linea-recorte' }, el('div', { class: 'tramo' }), el('div', { class: 'cabezal' }));
  const tIni = el('input', { type: 'number', step: '0.1', min: '0', class: 'control', id: 'recIni', 'aria-label': 'Inicio en segundos' });
  const tFin = el('input', { type: 'number', step: '0.1', min: '0', class: 'control', id: 'recFin', 'aria-label': 'Fin en segundos' });
  const info = el('p', { class: 'nota' }, 'Cargando el video…');
  const pintar = () => {
    const dur = video.duration || 0;
    const fe = fin > 0 ? fin : dur;
    tIni.value = ini.toFixed(1); tFin.value = fe ? fe.toFixed(1) : '';
    if (dur) {
      barra.firstChild.style.left = (ini / dur) * 100 + '%';
      barra.firstChild.style.width = Math.max(0, ((fe - ini) / dur) * 100) + '%';
      info.textContent = `Duración del video: ${mmss(dur)} · Se repetirá de ${mmss(ini)} a ${mmss(fe)} (${(fe - ini).toFixed(1)} s)`;
    }
  };
  const cab = () => { const dur = video.duration || 0; if (dur) barra.lastChild.style.left = (video.currentTime / dur) * 100 + '%'; };
  video.addEventListener('loadedmetadata', () => { if (fin > video.duration) fin = 0; video.currentTime = ini; pintar(); });
  video.addEventListener('error', () => { info.textContent = 'La vista previa no puede abrir este formato; igual puedes escribir los segundos.'; });
  video.addEventListener('timeupdate', () => { cab(); const fe = fin > 0 ? fin : video.duration; if (repasando && video.currentTime >= fe) video.currentTime = ini; });
  let repasando = false;
  tIni.onchange = () => { ini = Math.max(0, +tIni.value || 0); if (fin && ini >= fin - 0.2) ini = Math.max(0, fin - 0.2); video.currentTime = ini; pintar(); };
  tFin.onchange = () => { const v = +tFin.value || 0; fin = video.duration && v >= video.duration - 0.05 ? 0 : Math.max(ini + 0.2, v); pintar(); };
  barra.onclick = (ev) => { const r = barra.getBoundingClientRect(); if (video.duration) video.currentTime = ((ev.clientX - r.left) / r.width) * video.duration; };
  const b = (txt, fn, cls = 'control') => el('button', { class: cls, type: 'button', onclick: fn }, txt);
  const capa = el('div', { class: 'fondo-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Recortar video' },
    el('div', { class: 'tarjeta modal-recorte' },
      el('h2', {}, 'Recortar video de fondo'),
      el('p', { class: 'nota' }, 'Elige el tramo que se repetirá en el LCD. Al guardar el diseño se crea una copia ligera ya recortada.'),
      video, barra, info,
      el('div', { class: 'fila-recorte' },
        el('label', { class: 'campo', for: 'recIni' }, el('span', {}, 'Inicio (s)'), tIni), b('⇤ Inicio aquí', () => { ini = video.currentTime; if (fin && ini >= fin - 0.2) fin = 0; pintar(); }),
        el('label', { class: 'campo', for: 'recFin' }, el('span', {}, 'Fin (s)'), tFin), b('Fin aquí ⇥', () => { fin = video.currentTime > ini + 0.2 ? video.currentTime : 0; pintar(); })),
      el('div', { class: 'fila-botones' },
        b('▶ Ver el tramo', () => { repasando = true; video.currentTime = ini; video.play(); }),
        el('span', { class: 'relleno' }),
        b('Usar todo el video', () => { ini = 0; fin = 0; pintar(); }),
        b('Cancelar', cerrar),
        b('Aceptar', () => {
          cambiar((d) => { if (ini > 0.05) d.fondo.inicio = +ini.toFixed(2); else delete d.fondo.inicio; if (fin > 0) d.fondo.fin = +fin.toFixed(2); else delete d.fondo.fin; });
          cerrar();
          aviso('Recorte listo. Guarda el diseño para crear la copia ligera recortada.');
        }, 'principal'))));
  document.body.append(capa);
  document.addEventListener('keydown', tecla, true);
  pintar();
  tIni.focus();
}

function campoSegmentos(obj, objetivo, f) {
  const v = leer(obj, f.k);
  const norm = v === 'gif' ? 'video' : v;
  return el('div', { class: 'segmentos', role: 'group', style: 'grid-column:1/-1' },
    f.opciones.map(([val, txt]) => el('button', { 'aria-pressed': String(norm === val), onclick: () => editar(objetivo, f.k, val, { render: 'todo' }) }, txt)));
}
function campoVisibilidad(e) {
  const modo = e.visibleSi ? 'visibleSi' : e.ocultarSi ? 'ocultarSi' : 'siempre';
  const cond = e[modo] || {};
  const seg = el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Visibilidad', style: 'grid-column:1/-1' },
    [['siempre', 'Siempre'], ['visibleSi', 'Mostrar si…'], ['ocultarSi', 'Ocultar si…']].map(([m, txt]) => el('button', { 'aria-pressed': String(modo === m), onclick: () => cambiar((d) => {
      const x = d.elementos[E.sel];
      const c = x.visibleSi || x.ocultarSi || { metrica: 'fps', mayorQue: 0 };
      delete x.visibleSi; delete x.ocultarSi;
      if (m !== 'siempre') { x[m] = c; if (x.retardo == null) x.retardo = 3; }
    }) }, txt)));
  if (modo === 'siempre') return [seg];
  const id = nuevoId();
  const sel = el('select', { id });
  for (const [k, t] of METRICAS) sel.append(el('option', { value: k, selected: k === cond.metrica }, t));
  sel.onchange = () => cambiar((d) => { d.elementos[E.sel][modo].metrica = sel.value; });
  const op = cond.menorQue != null ? 'menorQue' : 'mayorQue';
  const id2 = nuevoId();
  const selOp = el('select', { id: id2 }, el('option', { value: 'mayorQue', selected: op === 'mayorQue' }, 'mayor que'), el('option', { value: 'menorQue', selected: op === 'menorQue' }, 'menor que'));
  selOp.onchange = () => cambiar((d) => { const c = d.elementos[E.sel][modo]; const val = c[op]; delete c.mayorQue; delete c.menorQue; c[selOp.value] = val ?? 0; });
  const id3 = nuevoId();
  const val = el('input', { id: id3, type: 'number', value: cond[op] ?? 0 });
  val.oninput = () => { if (val.value !== '') cambiar((d) => { d.elementos[E.sel][modo][op] = +val.value; }, { render: 'nada' }); };
  return [seg, el('label', { class: 'campo ancho', for: id }, el('span', {}, 'Si'), sel), el('label', { class: 'campo', for: id2 }, selOp),
    el('label', { class: 'campo', for: id3 }, el('span', {}, 'Valor'), val), campoNum(e, 'el', { k: 'retardo', etq: 'Retardo (s)', paso: 0.5, min: 0, max: 30, def: 2 }),
    el('p', { class: 'nota', style: 'grid-column:1/-1' }, 'Ejemplo: la hora con «Ocultar si FPS mayor que 0» deja su lugar a los FPS mientras juegas.')];
}

function construirCampo(obj, objetivo, f) {
  if (f.si && !(typeof f.si === 'function' ? f.si(obj) : leer(obj, f.si))) return null;
  switch (f.c) {
    case 'num': return campoNum(obj, objetivo, f);
    case 'texto': return campoTexto(obj, objetivo, f);
    case 'select': return campoSelect(obj, objetivo, f);
    case 'segmentos': return campoSegmentos(obj, objetivo, f);
    case 'color': return campoColor(obj, objetivo, f);
    case 'bool': return campoBool(obj, objetivo, f);
    case 'nota': return el('p', { class: 'nota', style: 'grid-column:1/-1' }, f.txt);
    case 'fuente': return campoFuente(obj, objetivo, f);
    case 'pct': return campoPct(obj, objetivo, f);
    case 'sincronizar': return campoSincronizar();
    case 'notaFps': return notaFps(obj);
    case 'dato': return campoDato(obj);
    case 'datoOpcional': return campoDato(obj, true);
    case 'icono': return campoIcono(obj);
    case 'rango': return campoRango(obj, objetivo);
    case 'esquinas': return campoEsquinas(obj);
    case 'colores': return campoColores(obj);
    case 'medio': return campoMedio(obj, objetivo, f);
    case 'medioForma': return campoMedioForma(obj);
    case 'umbrales': return campoUmbrales(obj);
    case 'recortar': return campoRecortar(obj);
    default: return null;
  }
}

const SOLO_LCD = new Set(['Pantalla', 'Fluidez', 'Modo juego']);
function pintarInspector() {
  const cont = $('inspector');
  cont.textContent = '';
  campoConHistorial = null;
  if (E.sel === 'diseno') {
    const d = E.diseno;
    cont.append(el('div', {}, el('div', { class: 'ins-tipo' }, 'Diseño'), el('h2', { class: 'ins-nombre' }, E.nombre)));
    for (const [titulo, campos] of ESQUEMA_DISENO) {
      if (d.lienzo && SOLO_LCD.has(titulo)) continue; // el navegador no los usa
      cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, titulo.toUpperCase()),
        el('div', { class: 'rejilla' }, campos.map((f) => construirCampo(d, 'diseno', f)))));
    }
    return;
  }
  if (E.sel === 'grupo') { pintarInspectorGrupo(cont); return; }
  const e = E.diseno.elementos[E.sel];
  cont.append(el('div', {}, el('div', { class: 'ins-tipo' }, TIPOS[e.tipo] || e.tipo), el('h2', { class: 'ins-nombre' }, nombreCapa(e))));
  const idV = nuevoId();
  const chk = el('input', { id: idV, type: 'checkbox', checked: e.activo !== false });
  chk.onchange = () => cambiar((d) => { if (chk.checked) delete d.elementos[E.sel].activo; else d.elementos[E.sel].activo = false; });
  cont.append(el('label', { class: 'interruptor', for: idV }, el('span', {}, 'Visible'), chk));
  const idB = nuevoId();
  const chkB = el('input', { id: idB, type: 'checkbox', checked: !!e.bloqueado });
  chkB.onchange = () => { cambiar((d) => { if (chkB.checked) d.elementos[E.sel].bloqueado = true; else delete d.elementos[E.sel].bloqueado; }, { render: 'capas' }); pintarCaja(); };
  cont.append(el('label', { class: 'interruptor', for: idB, title: 'Bloqueado: no se mueve ni se elige en la pantalla (sí desde la lista de capas)' }, el('span', {}, 'Bloqueado'), chkB));
  if (e.grupo) cont.append(el('p', { class: 'nota' }, `En el grupo «${e.grupo}». `, el('button', { class: 'enlace', onclick: () => seleccionarVarios(miembrosGrupo(e.grupo)) }, 'Elegir el grupo'), ' · ', el('button', { class: 'enlace', onclick: () => desagrupar([E.sel]) }, 'Sacar del grupo')));
  for (const [titulo, campos] of ESQUEMA[e.tipo] || []) {
    const hechos = campos.map((f) => construirCampo(e, 'el', f)).filter((x) => x != null);
    if (!hechos.length) continue; // seccion sin campos que aplicar ahora
    cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, titulo.toUpperCase()),
      el('div', { class: 'rejilla' }, hechos)));
  }
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'VISIBILIDAD'), el('div', { class: 'rejilla' }, campoVisibilidad(e))));
  seccionEstilo(cont);
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'CAPA'), el('div', { class: 'fila-botones' },
    el('button', { class: 'control', onclick: () => moverCapa(1), title: 'Traer al frente un nivel' }, '↑ Subir'),
    el('button', { class: 'control', onclick: () => moverCapa(-1), title: 'Enviar atrás un nivel' }, '↓ Bajar'),
    el('button', { class: 'control', onclick: duplicar }, 'Duplicar'),
    el('button', { class: 'control peligro', onclick: borrar }, 'Eliminar'))));
}

// Varios elementos: alinear, distribuir, centrar, duplicar, borrar
function pintarInspectorGrupo(cont) {
  const idx = E.grupo;
  cont.append(el('div', {}, el('div', { class: 'ins-tipo' }, 'Selección'), el('h2', { class: 'ins-nombre' }, `${idx.length} elementos`)));
  const lista = el('ul', { class: 'lista-grupo' }, idx.slice().reverse().map((i) => el('li', {}, nombreCapa(E.diseno.elementos[i]))));
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'ELEMENTOS'), lista,
    el('p', { class: 'nota' }, 'Arrástralos juntos o usa las esquinas para agrandar o achicar todo el conjunto. Ctrl o Shift + clic suma o quita uno.')));
  const b = (txt, titulo, fn, extra = {}) => el('button', { class: 'control', title: titulo, onclick: fn, ...extra }, txt);
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'ALINEAR'), el('div', { class: 'rejilla-alinear' },
    b('⇤ Izq.', 'Alinear a la izquierda del conjunto', () => alinear('izq')),
    b('↔ Centro', 'Centrar en horizontal (respecto al conjunto)', () => alinear('centroX')),
    b('Der. ⇥', 'Alinear a la derecha del conjunto', () => alinear('der')),
    b('⤒ Arriba', 'Alinear arriba', () => alinear('arriba')),
    b('↕ Medio', 'Centrar en vertical (respecto al conjunto)', () => alinear('centroY')),
    b('Abajo ⤓', 'Alinear abajo', () => alinear('abajo')))));
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'DISTRIBUIR Y CENTRAR'), el('div', { class: 'rejilla-alinear' },
    b('Repartir ↔', 'Mismo espacio entre ellos, en horizontal (3 o más)', () => distribuir('x'), { disabled: idx.length < 3 }),
    b('Repartir ↕', 'Mismo espacio entre ellos, en vertical (3 o más)', () => distribuir('y'), { disabled: idx.length < 3 }),
    b('◎ En pantalla', 'Centrar el conjunto en la pantalla', centrarGrupo))));
  seccionEstilo(cont, true);
  const nombresGrupo = [...new Set(idx.map((i) => E.diseno.elementos[i].grupo).filter(Boolean))];
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'GRUPO'), el('div', { class: 'fila-botones' },
    nombresGrupo.length === 1 && idx.every((i) => E.diseno.elementos[i].grupo === nombresGrupo[0])
      ? el('button', { class: 'control', onclick: () => renombrarGrupo(nombresGrupo[0]), title: 'Cambiar el nombre del grupo' }, '✎ ' + nombresGrupo[0])
      : el('button', { class: 'control', id: 'btnAgrupar', onclick: agrupar, title: 'Ctrl+G' }, '▣ Agrupar…'),
    nombresGrupo.length ? el('button', { class: 'control', onclick: () => desagrupar(), title: 'Ctrl+Shift+G' }, 'Desagrupar') : null)));
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'CAPAS'), el('div', { class: 'fila-botones' },
    el('button', { class: 'control', onclick: duplicar }, 'Duplicar'),
    el('button', { class: 'control', onclick: () => moverCapa(1), title: 'Traer al frente un nivel' }, '↑ Subir'),
    el('button', { class: 'control', onclick: () => moverCapa(-1), title: 'Enviar atrás un nivel' }, '↓ Bajar'),
    el('button', { class: 'control peligro', onclick: borrar }, 'Eliminar'))));
}
const unionCajas = (ls) => {
  ls = ls.filter(Boolean);
  if (!ls.length) return null;
  const x0 = Math.min(...ls.map((l) => l.x)), y0 = Math.min(...ls.map((l) => l.y));
  const x1 = Math.max(...ls.map((l) => l.x + l.ancho)), y1 = Math.max(...ls.map((l) => l.y + l.alto));
  return { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
};
// mueve cada elemento seleccionado segun una funcion (caja del elemento, caja del conjunto) -> [dx, dy]
function moverSeleccion(calcular) {
  const idx = seleccion();
  const ls = idx.map((i) => E.limites[i]);
  if (ls.some((l) => !l)) { aviso('Espera un momento: midiendo los elementos…'); pedirLimites(); return; }
  const g = unionCajas(ls);
  const deltas = idx.map((i, k) => calcular(ls[k], g, k));
  cambiar((d) => idx.forEach((i, k) => { const [dx, dy] = deltas[k]; if (dx || dy) desplazar(d.elementos[i], dx, dy); }), { render: 'nada' });
  idx.forEach((i, k) => { E.limites[i] = { ...E.limites[i], x: ls[k].x + deltas[k][0], y: ls[k].y + deltas[k][1] }; });
  pintarCaja();
  pedirLimites();
}
function alinear(como) {
  moverSeleccion((l, g) => ({
    izq: [g.x - l.x, 0], der: [g.x + g.ancho - (l.x + l.ancho), 0], centroX: [g.x + g.ancho / 2 - (l.x + l.ancho / 2), 0],
    arriba: [0, g.y - l.y], abajo: [0, g.y + g.alto - (l.y + l.alto)], centroY: [0, g.y + g.alto / 2 - (l.y + l.alto / 2)],
  })[como]);
}
function distribuir(eje) {
  const idx = seleccion();
  const ls = idx.map((i) => E.limites[i]);
  if (ls.some((l) => !l)) return;
  const pos = eje === 'x' ? 'x' : 'y', tam = eje === 'x' ? 'ancho' : 'alto';
  const orden = idx.map((_, k) => k).sort((a, b) => ls[a][pos] - ls[b][pos]);
  const g = unionCajas(ls);
  const libre = g[tam] - ls.reduce((s, l) => s + l[tam], 0);
  const hueco = libre / (idx.length - 1);
  const destino = new Array(idx.length);
  let cursor = g[pos];
  for (const k of orden) { destino[k] = cursor; cursor += ls[k][tam] + hueco; }
  moverSeleccion((l, _g, k) => (eje === 'x' ? [destino[k] - l.x, 0] : [0, destino[k] - l.y]));
}
function centrarGrupo() { const L = lienzo(); moverSeleccion((l, g) => [L.ancho / 2 - (g.x + g.ancho / 2), L.alto / 2 - (g.y + g.alto / 2)]); }

/* ---------- copiar y pegar estilo ----------
 * Copiar guarda TODAS las propiedades del elemento (las que no tiene, tambien: asi el destino queda igual).
 * Pegar aplica solo las compatibles con cada destino (las que su tipo tiene en el inspector).
 * Por omision se pega el estilo; posicion, contenido (texto, dato, formato, icono…) y visibilidad son opcionales.
 */
const GRUPOS_ESTILO = {
  posicion: ['x', 'y', 'x1', 'y1', 'x2', 'y2'],
  contenido: ['texto', 'formato', 'sufijo', 'ruta', 'metrica', 'sensor', 'min', 'max', 'semilla', 'icono', 'estilo'],
  visibilidad: ['visibleSi', 'ocultarSi', 'retardo', 'transicion'],
};
const TITULOS_GRUPO = { estilo: 'Estilo', posicion: 'Posición', contenido: 'Contenido', visibilidad: 'Visibilidad' };
const grupoDe = (k) => Object.keys(GRUPOS_ESTILO).find((g) => GRUPOS_ESTILO[g].includes(k)) || 'estilo';
// clave -> etiqueta, segun lo que el inspector muestra para ese tipo
function clavesDe(tipo) {
  const m = new Map();
  const poner = (k, etq) => { if (k && !m.has(k)) m.set(k, etq || k); };
  for (const [, campos] of ESQUEMA[tipo] || []) {
    for (const f of campos) {
      if (f.c === 'dato' || f.c === 'datoOpcional') { poner('metrica', 'Métrica'); poner('sensor', 'Sensor'); }
      else if (f.c === 'rango') { poner('min', 'Mínimo'); poner('max', 'Máximo'); }
      else if (f.c === 'esquinas') poner('esquinas', 'Esquinas');
      else if (f.c === 'icono') poner('icono', 'Icono');
      else if (f.k) poner(f.k.split('.')[0], f.k === 'brillo' && f.c === 'bool' ? 'Halo luminoso' : f.c === 'fuente' ? 'Fuente' : (f.etq || f.k.charAt(0).toUpperCase() + f.k.slice(1)));
    }
  }
  for (const k of GRUPOS_ESTILO.visibilidad) poner(k, { visibleSi: 'Mostrar si', ocultarSi: 'Ocultar si', retardo: 'Retardo', transicion: 'Transición' }[k]);
  return m;
}
function copiarEstilo() {
  if (typeof E.sel !== 'number') { aviso('Selecciona un solo elemento para copiar su estilo'); return; }
  const src = E.diseno.elementos[E.sel];
  const valores = {};
  for (const k of clavesDe(src.tipo).keys()) valores[k] = src[k] === undefined ? undefined : clonar(src[k]);
  E.estilo = { tipo: src.tipo, nombre: nombreCapa(src), valores };
  aviso('Estilo copiado de «' + nombreCapa(src) + '». Selecciona otros elementos y pulsa «Pegar estilo» (Ctrl+Shift+V).');
  pintarInspector();
}
// Propiedades que se pueden pegar en los seleccionados: [{ k, etq, grupo }]
function compatiblesConSeleccion() {
  if (!E.estilo) return [];
  const destinos = seleccion().map((i) => E.diseno.elementos[i]);
  const res = new Map();
  for (const d of destinos) {
    const claves = clavesDe(d.tipo);
    for (const k of Object.keys(E.estilo.valores)) if (claves.has(k) && !res.has(k)) res.set(k, { k, etq: claves.get(k), grupo: grupoDe(k) });
  }
  return [...res.values()];
}
function pegarEstilo(claves = null) {
  if (!E.estilo) { aviso('Primero copia el estilo de un elemento (Ctrl+Shift+C)'); return; }
  const idx = seleccion();
  if (!idx.length) return;
  const elegidas = claves || compatiblesConSeleccion().filter((x) => x.grupo === 'estilo').map((x) => x.k);
  let n = 0;
  cambiar((d) => {
    for (const i of idx) {
      const e = d.elementos[i];
      const compat = clavesDe(e.tipo);
      for (const k of elegidas) {
        if (!compat.has(k) || !(k in E.estilo.valores)) continue;
        const v = E.estilo.valores[k];
        if (v === undefined) delete e[k]; else e[k] = clonar(v);
        n++;
      }
      // con dato propio, metrica y sensor no conviven
      if (elegidas.includes('sensor') && E.estilo.valores.sensor != null) delete e.metrica;
    }
  });
  pedirLimites();
  aviso(n ? `Estilo pegado en ${idx.length === 1 ? '1 elemento' : idx.length + ' elementos'} (${elegidas.length} propiedades)` : 'Nada compatible que pegar en lo seleccionado');
}
// Elegir que propiedades pegar
function pegarEstiloElegir() {
  const lista = compatiblesConSeleccion();
  if (!lista.length) { aviso('Nada compatible que pegar en lo seleccionado'); return; }
  const m = $('modalEstilo');
  const cuerpo = $('modalEstiloLista');
  cuerpo.textContent = '';
  for (const g of Object.keys(TITULOS_GRUPO)) {
    const deGrupo = lista.filter((x) => x.grupo === g);
    if (!deGrupo.length) continue;
    const chkGrupo = el('input', { type: 'checkbox', checked: g === 'estilo', 'aria-label': 'Todo ' + TITULOS_GRUPO[g] });
    const caja = el('fieldset', { class: 'grupo-estilo' }, el('legend', {}, el('label', {}, chkGrupo, ' ' + TITULOS_GRUPO[g])));
    const hijos = deGrupo.map((x) => el('input', { type: 'checkbox', 'data-k': x.k, checked: g === 'estilo' }));
    chkGrupo.onchange = () => { for (const h of hijos) h.checked = chkGrupo.checked; };
    deGrupo.forEach((x, j) => caja.append(el('label', { class: 'opcion-estilo' }, hijos[j], ' ' + x.etq)));
    cuerpo.append(caja);
  }
  $('modalEstiloTxt').textContent = `De «${E.estilo.nombre}» a ${seleccion().length === 1 ? '«' + nombreCapa(E.diseno.elementos[seleccion()[0]]) + '»' : seleccion().length + ' elementos'}`;
  m.hidden = false;
  $('modalEstiloSi').onclick = () => {
    const claves = [...cuerpo.querySelectorAll('input[data-k]')].filter((x) => x.checked).map((x) => x.dataset.k);
    m.hidden = true;
    pegarEstilo(claves);
  };
  $('modalEstiloNo').onclick = () => { m.hidden = true; };
  $('modalEstiloSi').focus();
}
function seccionEstilo(cont, grupo = false) {
  const hay = !!E.estilo;
  cont.append(el('section', { class: 'seccion' }, el('span', { class: 'etq' }, 'ESTILO'),
    el('div', { class: 'fila-botones' },
      grupo ? null : el('button', { class: 'control', onclick: copiarEstilo, title: 'Copiar estilo (Ctrl+Shift+C)' }, 'Copiar estilo'),
      el('button', { class: 'control', onclick: () => pegarEstilo(), disabled: !hay, title: 'Pegar el estilo copiado (Ctrl+Shift+V)' }, grupo ? `Pegar estilo en los ${E.grupo.length}` : 'Pegar estilo'),
      el('button', { class: 'control', onclick: pegarEstiloElegir, disabled: !hay, title: 'Elegir qué propiedades pegar (Ctrl+Alt+V)' }, 'Pegar…')),
    hay ? el('p', { class: 'nota' }, 'Copiado de «' + E.estilo.nombre + '»') : null));
}

/* ---------- acciones sobre elementos ---------- */
function agregar(tipo, extra) {
  const nuevo = NUEVOS[tipo](extra), L = lienzo();
  // vienen para 480x480: al centro del lienzo, o a todo lo ancho y alto
  if (tipo === 'escena') Object.assign(nuevo, { ancho: L.ancho, alto: L.alto });
  else if (nuevo.x1 != null || nuevo.x != null) desplazar(nuevo, (L.ancho - 480) / 2, (L.alto - 480) / 2);
  // los textos nuevos siguen la fuente del diseno; si el diseno no tiene, usan la de Zmatrix
  if (['hora', 'valor', 'texto'].includes(tipo) && !E.diseno.fuente) nuevo.fuente = F;
  cambiar((d) => {
    if (tipo === 'particulas' || tipo === 'escena') d.elementos.unshift(nuevo); // fondos animados: al fondo
    else d.elementos.push(nuevo);
  }, { render: 'nada' });
  seleccionar(tipo === 'particulas' || tipo === 'escena' ? 0 : E.diseno.elementos.length - 1);
}
function borrar() {
  const idx = seleccion();
  if (!idx.length) return;
  E.sel = 'diseno'; E.grupo = [];
  cambiar((d) => { for (const i of idx.sort((a, b) => b - a)) d.elementos.splice(i, 1); });
}
// Duplica lo seleccionado (cada copia justo encima de su original) y deja seleccionadas las copias
function duplicar() {
  const idx = seleccion();
  if (!idx.length) return;
  const copias = [];
  conSeleccionEstable(() => {
    cambiar((d) => {
      for (const i of idx.slice().sort((a, b) => b - a)) {
        const c = clonar(d.elementos[i]);
        delete c.id;
        desplazar(c, 12, 12);
        d.elementos.splice(i + 1, 0, c);
        copias.push(c);
      }
    }, { render: 'nada' });
  });
  const nuevos = copias.map((c) => E.diseno.elementos.indexOf(c));
  if (nuevos.length > 1) seleccionarVarios(nuevos); else seleccionar(nuevos[0]);
}
/*
 * Grupos con nombre: los elementos llevan "grupo": "Nombre". Al agrupar quedan juntos en el orden
 * de capas (debajo del que estaba mas al frente). Clic en la pantalla elige el grupo entero;
 * doble clic, solo ese elemento.
 */
async function agrupar() {
  const idx = seleccion().sort((a, b) => a - b);
  if (idx.length < 2) { aviso('Elige 2 o más elementos para agrupar'); return; }
  const usados = new Set(E.diseno.elementos.map((e) => e.grupo).filter(Boolean));
  let n = 1; while (usados.has('Grupo ' + n)) n++;
  const nombre = await preguntar('Nombre del grupo', 'Grupo ' + n, (v) => (!v ? 'Escribe un nombre' : v.length > 40 ? 'Máximo 40 letras' : null));
  if (!nombre) return;
  const objs = idx.map((i) => E.diseno.elementos[i]);
  conSeleccionEstable(() => cambiar((d) => {
    const mios = idx.map((i) => d.elementos[i]);
    const tope = idx[idx.length - 1];
    const resto = d.elementos.filter((e, i) => !idx.includes(i) || i === tope);
    const pos = resto.indexOf(d.elementos[tope]);
    resto.splice(pos, 1, ...mios); // juntos, en su orden, donde estaba el de mas al frente
    for (const e of mios) e.grupo = nombre;
    d.elementos = resto;
  }, { render: 'nada' }));
  seleccionarVarios(objs.map((o) => E.diseno.elementos.indexOf(o)).filter((i) => i >= 0));
  E.colapsados.delete(nombre);
  pintarCapas();
  aviso(`Grupo «${nombre}» creado`);
}
function desagrupar(indices) {
  const idx = (indices || seleccion()).filter((i) => E.diseno.elementos[i] && E.diseno.elementos[i].grupo);
  if (!idx.length) { aviso('Lo seleccionado no está en un grupo'); return; }
  cambiar((d) => { for (const i of idx) delete d.elementos[i].grupo; }, { render: 'capas' });
  pintarInspector();
}
async function renombrarGrupo(viejo) {
  const nombre = await preguntar('Nuevo nombre del grupo', viejo, (v) => (!v ? 'Escribe un nombre' : v.length > 40 ? 'Máximo 40 letras' : null));
  if (!nombre || nombre === viejo) return;
  cambiar((d) => { for (const e of d.elementos) if (e.grupo === viejo) e.grupo = nombre; }, { render: 'capas' });
  if (E.colapsados.delete(viejo)) E.colapsados.add(nombre);
  pintarInspector();
}

// Sube o baja un nivel lo seleccionado (en bloque)
function moverCapa(dir) {
  const idx = seleccion().sort((a, b) => (dir > 0 ? b - a : a - b));
  if (!idx.length) return;
  const n = E.diseno.elementos.length;
  if (idx.some((i) => i + dir < 0 || i + dir >= n)) return;
  conSeleccionEstable(() => cambiar((d) => { for (const i of idx) { const [x] = d.elementos.splice(i, 1); d.elementos.splice(i + dir, 0, x); } }, { render: 'nada' }));
}
function desplazar(e, dx, dy) {
  const r = (n) => Math.round(n * 2) / 2;
  if (e.tipo === 'linea') { e.x1 = r(e.x1 + dx); e.x2 = r(e.x2 + dx); e.y1 = r(e.y1 + dy); e.y2 = r(e.y2 + dy); }
  else { e.x = r((e.x || 0) + dx); e.y = r((e.y || 0) + dy); }
}

/* ---------- vista previa, seleccion y arrastre ---------- */
/*
 * Un cuadro a la vez: si llegan mas rapido de lo que se decodifican, se queda solo el ultimo.
 * Cada URL temporal se libera siempre (antes, los cuadros que llegaban durante una decodificacion
 * nunca se liberaban y la memoria crecia sin parar).
 */
let urlPrevia = null, decodificando = false, cuadroPendiente = null;
function mostrarCuadro(jpeg, sin) {
  cuadroPendiente = { jpeg, sin: sin === undefined ? null : sin };
  if (!decodificando) siguienteCuadro();
}
function siguienteCuadro() {
  if (!cuadroPendiente) return;
  document.body.classList.remove('esperando-previa');
  const { jpeg, sin } = cuadroPendiente;
  cuadroPendiente = null;
  decodificando = true;
  const url = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }));
  const img = $('previa');
  const enInicio = E.vista === 'inicio' && $('previaInicio');
  if (enInicio) $('previaInicio').src = url; // la misma imagen en el Inicio (se libera junto con la otra)
  const fin = (ok) => {
    decodificando = false;
    if (ok) { if (urlPrevia) URL.revokeObjectURL(urlPrevia); urlPrevia = url; cuadroRecibido(sin); }
    else URL.revokeObjectURL(url);
    siguienteCuadro();
  };
  img.onload = () => fin(true);
  img.onerror = () => fin(false);
  img.src = url;
}

let limitesEnCurso = false;
async function pedirLimites() {
  if (limitesEnCurso) return;
  limitesEnCurso = true;
  try { E.limites = await window.zm.limites(); } catch (_) {}
  limitesEnCurso = false;
  pintarCaja();
}

/* Caja verde: un elemento o el conjunto seleccionado. Con varios, cada uno lleva un contorno tenue. */
function cajaBase() {
  const idx = seleccion();
  if (!idx.length || idx.some((i) => !E.diseno.elementos[i])) return null;
  return unionCajas(idx.map((i) => E.limites[i]));
}
function cajaVisible() {
  const a = E.arrastre;
  if (a && a.caja) return a.caja;
  // durante el arrastre: medidas del inicio + desplazamiento (las del motor llegan con retraso)
  if (a && a.indices && a.movido && !a.esquina) return { x: a.l0.x + a.dx, y: a.l0.y + a.dy, ancho: a.l0.ancho, alto: a.l0.alto };
  return cajaBase();
}
// caja de un miembro durante el arrastre (movido o escalado), para su contorno
function cajaMiembro(k, i) {
  const a = E.arrastre;
  const l = a && a.indices ? a.ls0[k] : E.limites[i];
  if (!l) return null;
  if (a && a.indices && a.movido) {
    if (a.esquina && a.escala) { const { F, sx, sy } = a.escala; return { x: F.x + (l.x - F.x) * sx, y: F.y + (l.y - F.y) * sy, ancho: l.ancho * sx, alto: l.alto * sy }; }
    if (!a.esquina) return { x: l.x + a.dx, y: l.y + a.dy, ancho: l.ancho, alto: l.alto };
  }
  return l;
}
function ponerCaja(div, b, m) {
  div.style.left = (b.x * ESCALA - m) + 'px';
  div.style.top = (b.y * ESCALA - m) + 'px';
  div.style.width = (b.ancho * ESCALA + 2 * m) + 'px';
  div.style.height = (b.alto * ESCALA + 2 * m) + 'px';
}
function pintarCaja() {
  const caja = $('caja'), subs = $('subcajas');
  const b = cajaVisible();
  subs.textContent = '';
  if (!b) { caja.hidden = true; return; }
  caja.hidden = false;
  ponerCaja(caja, b, 3); // margen para que la caja no tape el contenido
  caja.classList.toggle('abajo', b.y * ESCALA < 30);
  caja.classList.toggle('grupo', E.sel === 'grupo');
  const lados = E.arrastre && E.arrastre.lados ? E.arrastre.lados : ladosVisibles(b); // mientras se arrastra no aparecen ni se quitan
  caja.classList.toggle('lados-x', lados.x);
  caja.classList.toggle('lados-y', lados.y);
  $('cajaTxt').textContent = E.sel === 'grupo' ? `${E.grupo.length} elementos` : nombreCapa(E.diseno.elementos[E.sel]);
  if (E.sel === 'grupo') {
    const idx = E.arrastre && E.arrastre.indices ? E.arrastre.indices : E.grupo;
    idx.forEach((i, k) => {
      const c = cajaMiembro(k, i);
      if (!c) return;
      const d = document.createElement('div');
      d.className = 'subcaja';
      ponerCaja(d, c, 1);
      subs.append(d);
    });
  }
}

function puntoLcd(ev) {
  const r = $('lcd').getBoundingClientRect();
  if (r.width > 0) ESCALA = r.width / lienzo().ancho;
  return { x: (ev.clientX - r.left) / ESCALA, y: (ev.clientY - r.top) / ESCALA };
}
// Se puede elegir con el raton (los fondos animados a pantalla completa y lo oculto, solo desde las capas)
function seleccionable(i, permitirOculto = false) {
  const l = E.limites[i], e = E.diseno.elementos[i], { ancho: W, alto: H } = lienzo();
  if (!l || !e || e.activo === false) return false;
  if (e.bloqueado) return false; // bloqueado: solo desde la lista de capas
  if (l.visible === false && !permitirOculto) return false; // oculto ahora por su condicion
  if ((e.tipo === 'particulas' || e.tipo === 'escena') && !(e.ancho && e.ancho < W)) return false;
  if (e.tipo === 'musica' && ['tunel', 'synthwave', 'plasma'].includes(e.estilo) && !((e.ancho || W) < W)) return false;
  if (e.tipo === 'musica' && !['circular', 'anillos', 'espiral'].includes(e.estilo) && (e.ancho || 0) >= W && (e.alto || 0) >= H * 0.83) return false;
  if (e.tipo === 'musica' && (e.estilo === 'anillos' || e.estilo === 'espiral') && (e.radio || 220) >= 180) return false;
  return true;
}
function bajoPuntero(p) {
  // primero lo que contiene el punto exacto; el margen de 4 px solo ayuda con elementos muy delgados
  for (const m of [0, 4]) {
    for (let i = E.limites.length - 1; i >= 0; i--) {
      if (!seleccionable(i, i === E.sel)) continue;
      const l = E.limites[i];
      if (p.x >= l.x - m && p.x <= l.x + l.ancho + m && p.y >= l.y - m && p.y <= l.y + l.alto + m) return i;
    }
  }
  return null;
}
const dentro = (p, b) => b && p.x >= b.x && p.x <= b.x + b.ancho && p.y >= b.y && p.y <= b.y + b.alto;
const tocan = (a, b) => a.x < b.x + b.ancho && a.x + a.ancho > b.x && a.y < b.y + b.alto && a.y + a.alto > b.y;

/*
 * --- tiradores: cambiar tamano desde una esquina o desde la mitad de un lado; lo de enfrente queda fijo ---
 * Los de en medio cambian solo el ancho o solo el alto.
 */
const ESQUINAS = { nw: [0, 0], ne: [1, 0], sw: [0, 1], se: [1, 1] };
const LADOS = { n: [0.5, 0], s: [0.5, 1], w: [0, 0.5], e: [1, 0.5] };
const CURSOR = { nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw', n: 'ns', s: 'ns', w: 'ew', e: 'ew' };
const SITIO_LADO = 56; // px en pantalla que debe medir un lado para que el punto de en medio no se encime con los de las esquinas
// Que puntos de en medio se muestran: x = izquierda y derecha (ancho), y = arriba y abajo (alto)
function ladosVisibles(b) {
  const e = E.sel === 'grupo' ? null : E.diseno.elementos[E.sel], cabe = { x: b.alto * ESCALA >= SITIO_LADO, y: b.ancho * ESCALA >= SITIO_LADO };
  if (!e || e.bloqueado) return { x: false, y: false };
  if (e.tipo === 'cancion') return { x: cabe.x && !!e.ancho, y: false }; // su ancho es hasta donde llega el texto antes de desplazarse
  if (PROPORCIONAL.has(e.tipo) || musicaRedonda(e)) return { x: false, y: false };
  if (e.tipo === 'linea') return { x: cabe.x && e.x1 !== e.x2, y: cabe.y && e.y1 !== e.y2 };
  return cabe;
}
function esquinaBajo(p) {
  const l = cajaBase();
  if (!l) return null;
  const tol = 9 / ESCALA, m = 3 / ESCALA;
  for (const [k, [ex, ey]] of Object.entries(ESQUINAS)) {
    const cx = ex ? l.x + l.ancho + m : l.x - m, cy = ey ? l.y + l.alto + m : l.y - m;
    if (Math.abs(p.x - cx) <= tol && Math.abs(p.y - cy) <= tol) return k;
  }
  const lados = ladosVisibles(l);
  for (const [k, [ex, ey]] of Object.entries(LADOS)) {
    if (!(ey === 0.5 ? lados.x : lados.y)) continue;
    const cx = l.x + l.ancho * ex + (ex - 0.5) * 2 * m, cy = l.y + l.alto * ey + (ey - 0.5) * 2 * m;
    if (Math.abs(p.x - cx) <= tol && Math.abs(p.y - cy) <= tol) return k;
  }
  return null;
}
const musicaRedonda = (e) => e.tipo === 'musica' && ['circular', 'anillos', 'espiral'].includes(e.estilo);
const TIPO_TEXTO = new Set(['texto', 'hora', 'valor', 'metrica']);
const PROPORCIONAL = new Set([...TIPO_TEXTO, 'arco', 'icono', 'portada', 'cancion', 'clima', 'analogico']); // se agrandan parejo (sin deformar)
const red = (n, paso = 0.5) => Math.round(n / paso) * paso;
// Aplica la escala (sx, sy) con centro en el punto fijo F a una copia del elemento original.
// l0: medidas del elemento al empezar (para los que no guardan ancho/alto)
// fino: pegado a una guia, el tamano lleva decimales para llegar justo a la linea
function escalarElemento(o, F, sx, sy, l0, fino = false) {
  const e = clonar(o), entero = (n) => (fino ? Number(n.toFixed(1)) : Math.round(n));
  // lo que no cambia de escala se queda exactamente donde estaba
  const hx = (x) => (sx === 1 ? x : red(F.x + (x - F.x) * sx)), hy = (y) => (sy === 1 ? y : red(F.y + (y - F.y) * sy));
  if (e.tipo === 'linea') { e.x1 = hx(e.x1); e.x2 = hx(e.x2); e.y1 = hy(e.y1); e.y2 = hy(e.y2); return e; }
  e.x = hx(e.x || 0); e.y = hy(e.y || 0);
  if (e.tipo === 'cancion' && sy === 1) { e.ancho = Math.max(10, Math.round(o.ancho * sx)); return e; }
  const s = Math.sqrt(sx * sy);
  if (TIPO_TEXTO.has(e.tipo)) {
    const def = e.tipo === 'metrica' ? 80 : e.tipo === 'valor' ? 48 : 40;
    e.tam = Math.max(6, entero((o.tam || def) * s));
    for (const k of ['tamSufijo', 'tamEtiqueta', 'separacion', 'anchoMax']) if (o[k] != null) e[k] = Math.max(0, entero(o[k] * s));
  } else if (e.tipo === 'icono' || e.tipo === 'portada' || e.tipo === 'clima' || e.tipo === 'analogico') {
    e.tam = Math.max(8, entero((o.tam || (e.tipo === 'icono' ? 64 : e.tipo === 'analogico' ? 300 : 120)) * s));
  } else if (e.tipo === 'cancion') {
    e.tam = Math.max(6, entero((o.tam || 32) * s));
    if (o.ancho) e.ancho = Math.max(10, Math.round(o.ancho * s));
  } else if (e.tipo === 'arco') {
    e.radio = Math.max(4, entero((o.radio || 60) * s));
    e.grosor = Math.max(1, red((o.grosor || 10) * s));
  } else if (musicaRedonda(e)) {
    if (o.radio != null || e.estilo !== 'circular') e.radio = Math.max(8, Math.round((o.radio || (e.estilo === 'anillos' ? 220 : 200)) * s));
    if (e.estilo === 'circular') { e.radio = Math.max(8, Math.round((o.radio || 70) * s)); e.largo = Math.max(4, Math.round((o.largo || 80) * s)); }
  } else {
    const l = l0 || { ancho: 100, alto: 100 };
    if (sx !== 1) e.ancho = Math.max(4, Math.round((o.ancho || l.ancho) * sx));
    if (sy !== 1) e.alto = Math.max(2, Math.round((o.alto || l.alto) * sy));
  }
  return e;
}
function moverTirador(ev, a) {
  const p = puntoLcd(ev), l = a.l0;
  p.x -= a.p0.x; p.y -= a.p0.y;
  if (!a.movido && Math.hypot(p.x, p.y) < 2) return; // un clic sin arrastrar no cambia nada
  const lado = LADOS[a.esquina], [ex, ey] = lado || ESQUINAS[a.esquina];
  const F = { x: l.x + l.ancho * (1 - ex), y: l.y + l.alto * (1 - ey) };   // lo de enfrente
  const C = { x: l.x + l.ancho * ex, y: l.y + l.alto * ey };               // lo que se arrastra
  const vx = C.x - F.x, vy = C.y - F.y;
  p.x += C.x; p.y += C.y; // el borde sigue al puntero sin brincar, aunque el punto se agarre de lado
  let sx, sy, g = { x: null, y: null };
  const guias = ev.ctrlKey || ev.metaKey ? null : lineasGuia(a); // Ctrl: sin guias
  const uno = a.indices.length === 1;
  const tipo = uno ? E.diseno.elementos[a.indices[0]].tipo : null;
  // un grupo siempre escala proporcional (si no, los textos se deformarian respecto al resto)
  const parejo = !(lado && (tipo === 'cancion' || !ev.shiftKey)) && (!uno || PROPORCIONAL.has(tipo) || ev.shiftKey);
  if (!parejo && guias) { // el borde que se arrastra se pega a la linea mas cercana
    g = { x: vx ? guiaCercana(guias.vx.filter((v) => (v - F.x) / vx > 0.02), [p.x]) : null, y: vy ? guiaCercana(guias.vy.filter((v) => (v - F.y) / vy > 0.02), [p.y]) : null };
    if (g.x) p.x = g.x.v;
    if (g.y) p.y = g.y.v;
  }
  if (lado && !parejo) {
    sx = vx ? Math.max(0.02, (p.x - F.x) / vx) : 1;
    sy = vy ? Math.max(0.02, (p.y - F.y) / vy) : 1;
  } else if (parejo) {
    let s = ((p.x - F.x) * vx + (p.y - F.y) * vy) / (vx * vx + vy * vy || 1); // proyeccion sobre la diagonal
    s = Math.max(0.05, s);
    if (guias) { // como crece parejo, se pega solo al borde que este mas cerca de una linea
      const bx = vx ? guiaCercana(guias.vx.filter((v) => (v - F.x) / vx > 0.05), [F.x + vx * s]) : null, by = vy ? guiaCercana(guias.vy.filter((v) => (v - F.y) / vy > 0.05), [F.y + vy * s]) : null;
      if (bx && (!by || Math.abs(bx.d) <= Math.abs(by.d))) { g.x = bx; s = (bx.v - F.x) / vx; } else if (by) { g.y = by; s = (by.v - F.y) / vy; }
    }
    sx = sy = s;
  } else {
    sx = Math.max(0.02, vx ? (p.x - F.x) / vx : 1);
    sy = Math.max(0.02, vy ? (p.y - F.y) / vy : 1);
  }
  a.indices.forEach((i, k) => { E.diseno.elementos[i] = escalarElemento(a.originales[k], F, sx, sy, a.ls0[k], !!(g.x || g.y)); });
  pintarGuias(g.x && g.x.v, g.y && g.y.v);
  if (!a.movido) iniciarFantasma(a);
  a.movido = true;
  a.escala = { F, sx, sy };
  const nx = F.x + (l.x - F.x) * sx, ny = F.y + (l.y - F.y) * sy;
  a.caja = { x: Math.min(nx, nx + l.ancho * sx), y: Math.min(ny, ny + l.alto * sy), ancho: l.ancho * sx, alto: l.alto * sy };
  window.zm.enviarDiseno(E.diseno);
  pintarCaja();
  pintarFantasma();
}

// Arrastre: mover lo seleccionado, escalarlo desde una esquina, o dibujar un recuadro para seleccionar
function nuevoArrastre(indices, extra) {
  return { indices, i: indices[0], l0: cajaBase(), ls0: indices.map((i) => ({ ...E.limites[i] })), originales: indices.map((i) => clonar(E.diseno.elementos[i])),
    antes: clonar(E.diseno), dx: 0, dy: 0, movido: false, ...extra };
}
function iniciarArrastre(ev, fuera = false) {
  if (ev.button !== 0) return;
  ev.preventDefault(); // sin seleccionar texto al arrastrar
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // las flechas mueven lo seleccionado
  const p = puntoLcd(ev);
  const sumar = ev.ctrlKey || ev.metaKey || ev.shiftKey;
  const sel = seleccion();
  const listo = sel.length && sel.every((i) => E.limites[i]);
  const esq = !sumar && listo && !sel.some((k) => E.diseno.elementos[k].bloqueado) ? esquinaBajo(p) : null;
  if (esq) { E.arrastre = nuevoArrastre(sel, { p0: p, esquina: esq, lados: ladosVisibles(cajaBase()) }); return; }
  const i = fuera ? null : bajoPuntero(p);
  // Ctrl/Shift: recuadro aunque empiece sobre un elemento; si no se arrastra, suma o quita ese elemento
  if (sumar) { E.arrastre = { marco: true, p0: p, p1: p, sumar, previa: sel, clicEn: i }; return; }
  // Lo que ya esta seleccionado (con el raton o en Capas) manda: se arrastra eso aunque otra capa
  // quede encima, y dentro de un conjunto tambien desde un hueco entre elementos. Un clic sin
  // arrastrar elige la capa de arriba, para poder cambiar a otra.
  const movibles = listo ? sel.filter((k) => !E.diseno.elementos[k].bloqueado) : [];
  if (movibles.length && dentro(p, crecer(cajaBase(), E.sel === 'grupo' ? 0 : 4))) {
    if (ev.altKey) { arrastrarCopia(movibles, p); return; }
    E.arrastre = nuevoArrastre(movibles, { p0: p, clicArriba: i != null && !sel.includes(i) ? i : null });
    return;
  }
  if (i == null) { // espacio vacio: recuadro de seleccion
    E.arrastre = { marco: true, p0: p, p1: p, sumar, previa: sumar ? sel : [] };
    return;
  }
  // elemento de un grupo con nombre: se toma el grupo entero (salvo que ya este elegido solo el)
  let mover = elegirConClic(i);
  if (!mover) return;
  if (ev.altKey) { arrastrarCopia(mover, p); return; }
  E.arrastre = nuevoArrastre(mover, { p0: p });
}

const crecer = (b, m) => b && { x: b.x - m, y: b.y - m, ancho: b.ancho + 2 * m, alto: b.alto + 2 * m };
// Clic sobre el elemento i: si es de un grupo con nombre se elige el grupo entero (salvo que ya este
// elegido solo el). Devuelve los indices que quedan para mover (o null).
function elegirConClic(i) {
  const eI = E.diseno.elementos[i];
  if (!eI) return null;
  if (eI.grupo && E.sel !== i) {
    const miembros = miembrosGrupo(eI.grupo).filter((k) => E.limites[k] && !E.diseno.elementos[k].bloqueado);
    if (miembros.length > 1) { seleccionarVarios(miembros); return miembros; }
  }
  if (!seleccion().includes(i) || E.sel === 'grupo') seleccionar(i);
  return E.limites[i] ? [i] : null;
}

// Alt + arrastrar: se arrastra una copia y el original se queda en su lugar
function arrastrarCopia(indices, p) {
  const antes = clonar(E.diseno);
  const objs = [];
  for (const i of indices.slice().sort((a, b) => b - a)) {
    const c = clonar(E.diseno.elementos[i]);
    delete c.id;
    E.diseno.elementos.splice(i + 1, 0, c);
    E.limites.splice(i + 1, 0, E.limites[i] ? { ...E.limites[i] } : null);
    objs.push(c);
  }
  E.limites.forEach((l, k) => { if (l) l.indice = k; });
  const nuevos = objs.map((o) => E.diseno.elementos.indexOf(o)).sort((a, b) => a - b);
  if (nuevos.length > 1) seleccionarVarios(nuevos); else seleccionar(nuevos[0]);
  pintarCapas();
  E.arrastre = nuevoArrastre(nuevos, { p0: p, antes, copia: true });
}
function pintarMarco(a) {
  const m = $('marco');
  const x = Math.min(a.p0.x, a.p1.x), y = Math.min(a.p0.y, a.p1.y);
  m.hidden = false;
  ponerCaja(m, { x, y, ancho: Math.abs(a.p1.x - a.p0.x), alto: Math.abs(a.p1.y - a.p0.y) }, 0);
}
function moverArrastre(ev) {
  const a = E.arrastre;
  if (!a) {
    const p = puntoLcd(ev);
    const esq = seleccion().length ? esquinaBajo(p) : null;
    const i = esq ? null : bajoPuntero(p);
    const enGrupo = E.sel === 'grupo' && dentro(p, cajaBase());
    $('lcd').style.cursor = esq ? CURSOR[esq] + '-resize' : i != null || enGrupo ? 'move' : 'crosshair';
    return;
  }
  if (a.marco) { a.p1 = puntoLcd(ev); pintarMarco(a); return; }
  if (a.esquina) { moverTirador(ev, a); return; }
  const p = puntoLcd(ev);
  let dx = p.x - a.p0.x, dy = p.y - a.p0.y;
  if (!a.movido && Math.hypot(dx, dy) < 2) return;
  if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } // Shift: solo horizontal o vertical
  // guias magneticas: bordes y centros se pegan a los de la pantalla y de los otros elementos
  // (Ctrl mientras arrastras: sin guias)
  const g = ev.ctrlKey || ev.metaKey ? { dx: 0, dy: 0, x: null, y: null } : guiasMagneticas(a, dx, dy);
  if (!(ev.shiftKey && dy === 0 && g.y != null && g.dy)) dx += g.dx;
  if (!(ev.shiftKey && dx === 0 && g.x != null && g.dx)) dy += g.dy;
  pintarGuias(g.x, g.y);
  if (!a.movido) iniciarFantasma(a);
  a.movido = true; a.dx = dx; a.dy = dy;
  a.indices.forEach((i, k) => { const e = clonar(a.originales[k]); desplazar(e, dx, dy); E.diseno.elementos[i] = e; });
  window.zm.enviarDiseno(E.diseno); // el LCD lo sigue en vivo
  pintarCaja();
  pintarFantasma();
}

/*
 * Fantasmas: mientras arrastras, los elementos los dibuja la ventana (recortes que hace el motor) y se
 * mueven pegados al raton. La vista previa llega sin ellos, asi no se ven dobles ni hay retraso.
 */
async function iniciarFantasma(a) {
  window.zm.ocultarPrevia(a.indices.length === 1 ? a.indices[0] : a.indices);
  try {
    const sprites = await Promise.all(a.indices.map((i) => window.zm.sprite(i).catch(() => null)));
    if (E.arrastre !== a) return;
    a.sprites = sprites;
    const cont = $('fantasmas');
    cont.textContent = '';
    for (const s of sprites) {
      const img = document.createElement('img');
      img.className = 'fantasma';
      img.alt = '';
      if (s) img.src = 'data:image/png;base64,' + s.png; else img.hidden = true;
      cont.append(img);
    }
    cont.hidden = false;
    pintarFantasma();
  } catch (_) { /* sin fantasmas: igual funciona, con la vista previa normal */ }
}
function pintarFantasma() {
  const a = E.arrastre || fantasmaFinal;
  if (!a || !a.sprites) return;
  const imgs = $('fantasmas').children;
  a.sprites.forEach((s, k) => {
    const f = imgs[k];
    if (!s || !f) return;
    let x = s.x, y = s.y, w = s.ancho, h = s.alto;
    if (a.esquina && a.escala) {
      const { F, sx, sy } = a.escala;
      const x1 = F.x + (s.x - F.x) * sx, y1 = F.y + (s.y - F.y) * sy;
      const x2 = F.x + (s.x + s.ancho - F.x) * sx, y2 = F.y + (s.y + s.alto - F.y) * sy;
      x = Math.min(x1, x2); y = Math.min(y1, y2); w = Math.abs(x2 - x1); h = Math.abs(y2 - y1);
    } else if (!a.esquina) { x += a.dx || 0; y += a.dy || 0; }
    f.style.left = x * ESCALA + 'px'; f.style.top = y * ESCALA + 'px';
    f.style.width = w * ESCALA + 'px'; f.style.height = h * ESCALA + 'px';
  });
}
// Al soltar: la vista previa vuelve a incluirlos; los fantasmas se quitan con el primer cuadro completo
// (el motor marca en cada cuadro si le faltan elementos), asi nunca parpadea
let fantasmaFinal = null;
function soltarFantasma(a) {
  window.zm.ocultarPrevia(null);
  if (!a.sprites) { $('fantasmas').hidden = true; return; }
  fantasmaFinal = a;
}
function cuadroRecibido(sin) {
  if (fantasmaFinal && sin == null && !E.arrastre) { fantasmaFinal = null; $('fantasmas').hidden = true; $('fantasmas').textContent = ''; }
}
function pintarGuias(x, y) {
  const L = lienzo(), sitio = (v, tope) => Math.min(v * ESCALA, tope * ESCALA - 1) + 'px'; // en la orilla, que no quede fuera
  $('guiaV').hidden = x == null; if (x != null) $('guiaV').style.left = sitio(x, L.ancho);
  $('guiaH').hidden = y == null; if (y != null) $('guiaH').style.top = sitio(y, L.alto);
}
// Lineas a las que se pega lo que se mueve o cambia de tamano: bordes y centro de la pantalla y de los demas elementos
function lineasGuia(a) {
  const propias = new Set(a.indices);
  const L = lienzo(), vx = [0, L.ancho / 2, L.ancho], vy = [0, L.alto / 2, L.alto];
  E.limites.forEach((o, k) => {
    if (!o || propias.has(k) || !seleccionable(k) && !(E.diseno.elementos[k] && E.diseno.elementos[k].bloqueado && o.visible !== false)) return;
    vx.push(o.x, o.x + o.ancho / 2, o.x + o.ancho);
    vy.push(o.y, o.y + o.alto / 2, o.y + o.alto);
  });
  return { vx, vy };
}
// La linea mas cercana a alguna de esas posiciones, si esta a menos de 6 px en pantalla (sin importar el zoom)
function guiaCercana(lineas, posiciones) {
  let r = null;
  for (const v of lineas) for (const q of posiciones) {
    const d = v - q;
    if (Math.abs(d) <= 6 / ESCALA && (!r || Math.abs(d) < Math.abs(r.d))) r = { d, v };
  }
  return r;
}
// Al mover: devuelve el ajuste de cada eje y donde dibujar la guia
function guiasMagneticas(a, dx, dy) {
  const l = a.l0, { vx, vy } = lineasGuia(a);
  const x0 = l.x + dx, y0 = l.y + dy;
  const bx = guiaCercana(vx, [x0, x0 + l.ancho / 2, x0 + l.ancho]);
  const by = guiaCercana(vy, [y0, y0 + l.alto / 2, y0 + l.alto]);
  return { dx: bx ? bx.d : 0, dy: by ? by.d : 0, x: bx ? bx.v : null, y: by ? by.v : null };
}

function bloquearSeleccion() {
  const idx = seleccion();
  if (!idx.length) return;
  const todos = idx.every((i) => E.diseno.elementos[i].bloqueado);
  cambiar((d) => { for (const i of idx) { if (todos) delete d.elementos[i].bloqueado; else d.elementos[i].bloqueado = true; } }, { render: 'capas' });
  aviso(todos ? 'Desbloqueado' : 'Bloqueado: ya no se mueve en la pantalla (Ctrl+L para desbloquear)');
  pintarInspector();
}

function terminarArrastre() {
  const a = E.arrastre;
  if (!a) return;
  E.arrastre = null;
  $('guiaV').hidden = $('guiaH').hidden = true;
  if (a.marco) {
    $('marco').hidden = true;
    const r = { x: Math.min(a.p0.x, a.p1.x), y: Math.min(a.p0.y, a.p1.y), ancho: Math.abs(a.p1.x - a.p0.x), alto: Math.abs(a.p1.y - a.p0.y) };
    if (r.ancho < 3 && r.alto < 3) { // fue un clic, no un recuadro
      if (a.sumar && a.clicEn != null) seleccionar(a.clicEn, { sumar: true });
      else if (!a.sumar) seleccionar('diseno');
      return;
    }
    const tocados = E.diseno.elementos.map((_, i) => i).filter((i) => seleccionable(i) && tocan(r, E.limites[i]));
    seleccionarVarios([...a.previa, ...tocados]);
    return;
  }
  if (!a.movido) {
    if (a.copia) { E.diseno = a.antes; E.limites = []; seleccionar('diseno'); pintarTodo(); pedirLimites(); window.zm.enviarDiseno(E.diseno); }
    else if (a.clicArriba != null) elegirConClic(a.clicArriba); // fue un clic: elige la capa de arriba
    return;
  }
  window.zm.enviarDiseno(E.diseno);
  soltarFantasma(a);
  if (a.copia) { pintarCapas(); pedirLimites(); }
  E.historial.push(a.antes);
  E.futuro = [];
  marcarSucio();
  // las cajas quedan donde se soltaron mientras llegan las medidas nuevas
  a.indices.forEach((i, k) => {
    const l0 = a.ls0[k];
    if (a.esquina && a.escala) { const { F, sx, sy } = a.escala; E.limites[i] = { ...l0, x: F.x + (l0.x - F.x) * sx, y: F.y + (l0.y - F.y) * sy, ancho: l0.ancho * sx, alto: l0.alto * sy }; }
    else E.limites[i] = { ...l0, x: l0.x + a.dx, y: l0.y + a.dy };
  });
  pintarInspector();
  pintarCaja();
  pedirLimites();
}

/* ---------- barra superior, pie y teclado ---------- */
function pintarBotonLcd() {
  $('btnLcd').setAttribute('aria-pressed', String(E.lcd));
  $('btnLcdTxt').textContent = E.lcd ? 'En vivo en el LCD' : 'LCD liberado';
}
async function cargarLista(seleccionado) {
  const lista = await window.zm.listarDisenos();
  const sel = $('selDiseno');
  sel.textContent = '';
  for (const n of lista) sel.append(el('option', { value: n, selected: n === seleccionado }, n));
}
// opc.manual: lo eligio la persona (con el cambio automatico activo, pasa a ser el diseno "normal")
async function abrir(nombre, opc = {}) {
  const r = await window.zm.abrirDiseno(nombre, opc);
  E.nombre = r.nombre;
  E.diseno = r.diseno;
  E.diseno.elementos = E.diseno.elementos || [];
  E.diseno.fondo = E.diseno.fondo || { tipo: 'color', color: '#000000' };
  delete E.diseno.fpsEstatico; // ya no se usa (el motor decide con "fps": "auto")
  if (E.diseno.fps == null) E.diseno.fps = 'auto';
  E.historial = []; E.futuro = []; E.sel = 'diseno'; E.limites = [];
  marcarSucio(false);
  ajustarLcd();
  pintarTodo();
  pintarForma();
  setTimeout(pedirLimites, 300);
  alAbrir();
}
async function guardar() {
  await window.zm.guardarDiseno(E.nombre, E.diseno);
  marcarSucio(false);
  pintarForma();
  aviso('Guardado: ' + E.nombre);
}
const confirmar = (texto, si = 'Aceptar', peligro = false) => preguntar(texto, '', null, { confirmar: true, si, peligro });
// Antes de cambiar de diseno: si hay cambios, preguntar
async function descartarCambios() {
  if (!E.sucio) return true;
  return !!(await confirmar(`Hay cambios sin guardar en «${E.nombre}». ¿Descartarlos?`, 'Descartar', true));
}
const validarNombre = async (n) => {
  if (!/^[\w\- ]{1,60}$/.test(n)) return 'Usa letras, números, espacios, - y _ (sin acentos).';
  if (await window.zm.existeDiseno(n)) return 'Ya existe un diseño con ese nombre.';
  return null;
};
const DISENO_NUEVO = () => ({
  calidad: 100, fps: 'auto', brillo: 100, angulo: 0, fuente: F,
  fondo: { tipo: 'color', color: '#000000' },
  modoJuego: { ahorro: true, fps: 4 },
  elementos: [
    { tipo: 'hora', formato: 'h:mm', x: 240, y: 262, tam: 96, color: '#ffffff' },
    { tipo: 'hora', formato: 'ddd DD MMM', idioma: 'es', x: 240, y: 312, tam: 26, color: '#8B919C' },
  ],
});
async function nuevoDiseno() {
  if (!(await descartarCambios())) return;
  const nombre = await preguntar('Nombre del diseño nuevo', await window.zm.nombreLibre('nuevo'), validarNombre);
  if (!nombre) return;
  await window.zm.guardarDiseno(nombre, DISENO_NUEVO());
  await cargarLista(nombre);
  await abrir(nombre, { manual: true });
  aviso('Diseño nuevo: ' + nombre + '. Empieza por «Diseño y fondo» o agrega elementos.');
}
async function cargarDesdeArchivo() {
  if (!(await descartarCambios())) return;
  try {
    const nombre = await window.zm.importarDiseno();
    if (!nombre) return;
    await cargarLista(nombre);
    await abrir(nombre, { manual: true });
    aviso('Cargado como «' + nombre + '»');
  } catch (e) { aviso(limpiarError(e), true); }
}
async function exportar() {
  try {
    const ruta = await window.zm.exportarDiseno(E.nombre, E.diseno);
    if (ruta) aviso('Exportado: ' + ruta + '. Si usa videos o imágenes, cópialos junto con el archivo.');
  } catch (e) { aviso(limpiarError(e), true); }
}
// Cambiar el nombre de un diseno (desde Inicio o el menu del editor). Devuelve el nombre nuevo o null.
async function renombrarDiseno(viejo = E.nombre) {
  const validar = async (n) => {
    if (!/^[\w\- ]{1,60}$/.test(n)) return 'Usa letras, números, espacios, - y _ (sin acentos).';
    if (n.toLowerCase() !== viejo.toLowerCase() && (await window.zm.existeDiseno(n))) return 'Ya existe un diseño con ese nombre.';
    return null;
  };
  const nombre = await preguntar(`Nuevo nombre para «${viejo}»`, viejo, validar, { si: 'Cambiar nombre' });
  if (!nombre || nombre === viejo) return null;
  try {
    const nuevo = await window.zm.renombrarDiseno(viejo, nombre);
    if (E.nombre === viejo) { E.nombre = nuevo; pintarInspector(); }
    await cargarLista(E.nombre);
    aviso(`«${viejo}» ahora se llama «${nuevo}»`);
    return nuevo;
  } catch (e) { aviso(limpiarError(e), true); return null; }
}
async function borrarDiseno() {
  const ok = await confirmar(`¿Borrar el diseño «${E.nombre}»? Se mueve a disenos\\papelera, de donde puedes recuperarlo.`, 'Borrar', true);
  if (!ok) return;
  try {
    await window.zm.borrarDiseno(E.nombre);
    const { ultimoDiseno } = await window.zm.info();
    aviso('Borrado: ' + E.nombre);
    marcarSucio(false);
    await cargarLista(ultimoDiseno);
    await abrir(ultimoDiseno);
  } catch (e) { aviso(limpiarError(e), true); }
}
const limpiarError = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
function menuDisenos() {
  const menu = $('menu'), btn = $('btnMenu');
  const cerrar = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.onclick = (ev) => { ev.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('button').focus(); };
  document.addEventListener('click', (ev) => { if (!menu.hidden && !menu.contains(ev.target)) cerrar(); });
  menu.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { cerrar(); btn.focus(); ev.stopPropagation(); } });
  const acciones = { nuevo: nuevoDiseno, cargar: cargarDesdeArchivo, guardarComo, renombrar: () => renombrarDiseno(), exportar, carpeta: () => window.zm.abrirCarpeta(), borrar: borrarDiseno };
  for (const b of menu.querySelectorAll('button')) b.onclick = () => { cerrar(); acciones[b.dataset.accion](); };
}

async function guardarComo() {
  const nombre = await preguntar('Guardar como', await window.zm.nombreLibre(E.nombre + ' copia'), validarNombre);
  if (!nombre) return;
  await window.zm.guardarDiseno(nombre, E.diseno);
  E.nombre = nombre;
  marcarSucio(false);
  await cargarLista(nombre);
  pintarInspector();
  aviso('Guardado como: ' + nombre);
}

function preguntar(texto, valor, validar, opc = {}) {
  return new Promise((res) => {
    const m = $('modal'), inp = $('modalInput');
    $('modalForm').classList.toggle('confirmar', !!opc.confirmar);
    $('modalSi').textContent = opc.si || 'Aceptar';
    $('modalSi').classList.toggle('peligro', !!opc.peligro);
    $('modalTxt').textContent = texto;
    $('modalError').textContent = '';
    inp.value = valor || '';
    // opc.opciones: [[valor, texto]] en lugar de escribir
    const sel = $('modalLista');
    inp.hidden = !!opc.opciones; sel.hidden = !opc.opciones;
    sel.textContent = '';
    for (const [v, t] of opc.opciones || []) sel.append(el('option', { value: v }, t));
    m.hidden = false;
    if (opc.opciones) sel.focus(); else if (opc.confirmar) $('modalSi').focus(); else { inp.focus(); inp.select(); }
    const fin = (v) => { m.hidden = true; $('modalForm').onsubmit = null; $('modalNo').onclick = null; res(v); };
    $('modalNo').onclick = () => fin(null);
    $('modalForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const v = opc.opciones ? sel.value : opc.confirmar ? true : inp.value.trim();
      const err = validar ? await validar(v) : null;
      if (err) { $('modalError').textContent = err; return; }
      fin(v);
    };
  });
}

let timerAviso;
function aviso(txt, error = false) {
  const a = $('aviso');
  a.textContent = txt;
  a.className = 'aviso' + (error ? ' error' : '');
  a.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => { a.hidden = true; }, error ? 6000 : 2200);
}

function pintarPie() {
  const d = E.diseno;
  for (const id of ['brilloEtq', 'brillo', 'tBrillo', 'btnRotar']) $(id).hidden = !!d.lienzo; // solo el LCD los usa
  $('brillo').value = d.brillo ?? 100;
  $('tBrillo').textContent = (d.brillo ?? 100) + '%';
  $('tRot').textContent = (d.angulo || 0) + '°';
}
function pintarTodo() { pintarCapas(); pintarInspector(); pintarPie(); pintarCaja(); }

const TXT_USB = {
  conectando: ['conectando…', 'ambar'], conectado: ['enviando', ''],
  esperando: ['', 'ambar'], reconectando: ['reconectando: ', 'ambar'], cerrado: ['liberado, muestra su logo', 'gris'],
};
function pintarEstado({ usb, motivo }) {
  E.usb = { usb, motivo };
  pintarPildora();
}
function pintarStats(s) {
  E.ultStats = s;
  $('tFps').textContent = `${s.fps} / ${Math.round(s.fpsObjetivo)} fps`;
  $('cFps').className = 'punto ' + (s.fps >= s.fpsObjetivo * 0.9 ? '' : 'ambar');
  $('tKb').textContent = `${s.kb} KB`;
  $('tReg').textContent = s.desviacion == null ? '±— ms' : `±${s.desviacion} ms`;
  $('cReg').className = 'punto ' + (s.desviacion == null ? 'gris' : s.desviacion < 2.5 ? '' : s.desviacion < 6 ? 'ambar' : 'rojo');
  $('tModo').textContent = s.ahorro ? 'Modo juego' : 'Normal';
  $('cModo').className = 'punto ' + (s.ahorro ? 'ambar' : 'gris');
  $('tMem').textContent = `${s.memoriaMB} MB`;
  if (s.cpuPct != null) $('tCpu').textContent = `CPU ${s.cpuPct}%` + (s.repetidosPct ? ` · ${s.repetidosPct}% reusados` : '');
  if (!optimizando) pintarVideo(s.optimizado);
}
// Captura de musica: solo existe si el diseno tiene un elemento Musica
function pintarAudio(a) {
  const chip = $('chipAudio');
  if (!a || a.estado === 'apagado') { chip.hidden = true; return; }
  chip.hidden = false;
  const txt = { iniciando: 'Música: iniciando…', escuchando: 'Música: escuchando', error: 'Música: sin audio' }[a.estado] || 'Música';
  $('tAudio').textContent = txt;
  $('cAudio').className = 'punto ' + (a.estado === 'escuchando' ? '' : a.estado === 'error' ? 'rojo' : 'ambar');
  chip.title = a.estado === 'error' ? 'No pude capturar el audio de Windows: ' + (a.mensaje || '') : 'Captura lo que suena en la PC';
}
// Estado de la copia optimizada del video de fondo (se crea al guardar)
let optimizando = false;
function pintarVideo(optimizado) {
  const t = E.diseno && E.diseno.fondo && E.diseno.fondo.tipo;
  const conVideo = (t === 'video' || t === 'gif') && !E.diseno.lienzo; // la copia ligera es cuadrada: solo del LCD
  $('chipVideo').hidden = !conVideo;
  if (!conVideo) return;
  $('tVideo').textContent = optimizado ? 'Video ligero' : 'Video original';
  $('cVideo').className = 'punto ' + (optimizado ? '' : 'gris');
  $('chipVideo').title = optimizado ? 'Se usa la copia de 480×480: menos CPU' : 'Guarda el diseño para crear la copia ligera del video (menos CPU)';
}
function pintarOptimizar(o) {
  optimizando = o.estado === 'trabajando';
  $('chipVideo').hidden = false;
  if (o.estado === 'trabajando') { $('tVideo').textContent = `Optimizando ${Math.round((o.progreso || 0) * 100)}%`; $('cVideo').className = 'punto ambar'; }
  else if (o.estado === 'listo') { aviso('Video optimizado: ' + o.archivo + '. Ahora usa menos CPU.'); pintarVideo(true); }
  else if (o.estado === 'error') aviso('No pude optimizar ' + o.archivo + ': ' + o.mensaje, true);
}

let sensoresCargados = false;
async function cargarSensores() {
  if (sensoresCargados) return;
  try {
    const lista = await window.zm.listaSensores();
    const dl = $('listaSensores');
    for (const s of lista) dl.append(el('option', { value: s.nombre }, String(Math.round(s.valor * 10) / 10)));
    sensoresCargados = lista.length > 0;
  } catch (_) {}
}

// Texto y color del estado del LCD (para el Inicio)
function textoEstado() {
  const u = E.usb || {};
  const [txt, color] = TXT_USB[u.usb] || ['iniciando…', 'gris'];
  return { txt: txt + (!txt || txt.endsWith(': ') ? u.motivo || '' : ''), clase: color === '' ? 'ok' : color };
}

/* ---------- vistas: Inicio, Editor y Ajustes ---------- */
function mostrarVista(v) {
  // al salir de Ajustes sin guardar, el color de prueba vuelve al guardado
  if (E.vista === 'ajustes' && v !== 'ajustes') window.zm.leerAjustes().then((d) => aplicarColor(d && d.ajustes && d.ajustes.colorApp)).catch(() => {});
  E.vista = v;
  for (const [id, n] of [['vistaInicio', 'inicio'], ['vistaEditor', 'editor'], ['vistaMedios', 'medios'], ['vistaAjustes', 'ajustes'], ['vistaAyuda', 'ayuda']]) $(id).hidden = n !== v;
  for (const t of document.querySelectorAll('.pestanas [role=tab]')) t.setAttribute('aria-selected', String(t.dataset.vista === v));
  document.body.dataset.vista = v;
  window.zm.vista(v); // el cambio automatico se pausa mientras editas
  if (v === 'editor') { ajustarLcd(); pintarTodo(); pedirLimites(); }
  else if (v === 'inicio') mostrarInicio();
  else if (v === 'ajustes') mostrarAjustes();
  else if (v === 'ayuda') mostrarAyuda();
  else if (v === 'medios') mostrarMedios();
}

function teclado(ev) {
  if (E.vista !== 'editor') { if (!$('modal').hidden && ev.key === 'Escape') $('modalNo').click(); return; }
  if (!$('modal').hidden && ev.key === 'Escape') { $('modalNo').click(); return; }
  if (!$('modalEstilo').hidden && ev.key === 'Escape') { $('modalEstilo').hidden = true; return; }
  const enCampo = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) || !$('modal').hidden || !$('menu').hidden || !$('modalEstilo').hidden;
  const ctrl = ev.ctrlKey || ev.metaKey;
  if (ctrl && ev.key.toLowerCase() === 's') { ev.preventDefault(); guardar(); return; }
  if (enCampo) return;
  if (ctrl && ev.key.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) rehacer(); else deshacer(); return; }
  if (ctrl && ev.key.toLowerCase() === 'y') { ev.preventDefault(); rehacer(); return; }
  if (ctrl && ev.shiftKey && ev.key.toLowerCase() === 'c') { ev.preventDefault(); copiarEstilo(); return; }
  if (ctrl && ev.shiftKey && ev.key.toLowerCase() === 'v') { ev.preventDefault(); pegarEstilo(); return; }
  if (ctrl && ev.altKey && ev.key.toLowerCase() === 'v') { ev.preventDefault(); pegarEstiloElegir(); return; }
  if (ctrl && ev.key.toLowerCase() === 'd') { ev.preventDefault(); duplicar(); return; }
  if (ctrl && ev.key.toLowerCase() === 'g') { ev.preventDefault(); if (ev.shiftKey) desagrupar(); else agrupar(); return; }
  if (ctrl && ev.key.toLowerCase() === 'l') { ev.preventDefault(); bloquearSeleccion(); return; }
  if (ev.key === '?' || ev.key === 'F1') { ev.preventDefault(); mostrarVista('ayuda'); return; }
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); borrar(); return; }
  if (ev.key === 'Escape') { seleccionar('diseno'); return; }
  if (ctrl && ev.key.toLowerCase() === 'a') { // todo lo que se puede elegir con el raton
    ev.preventDefault();
    seleccionarVarios(E.diseno.elementos.map((_, i) => i).filter((i) => seleccionable(i)));
    return;
  }
  const flechas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const idx = seleccion();
  const movibles = idx.filter((i) => !E.diseno.elementos[i].bloqueado);
  if (flechas[ev.key] && movibles.length) {
    const idx = movibles;
    ev.preventDefault();
    const [dx, dy] = flechas[ev.key].map((n) => n * (ev.shiftKey ? 10 : 1));
    for (const i of idx) if (E.limites[i]) { E.limites[i].x += dx; E.limites[i].y += dy; }
    cambiar((d) => { for (const i of idx) desplazar(d.elementos[i], dx, dy); }, { render: 'nada', historial: !ev.repeat });
    pintarInspector();
  }
}

// Otro dispositivo elegido, o cambio como sigue al principal
function alCambiarDispositivo() { if (E.vista === 'inicio') mostrarInicio(); }

/* ---------- inicio ---------- */
async function iniciar() {
  const zm = window.zm;
  const ctx = { E, el, $, aviso, abrir, cargarLista, descartarCambios, confirmar, preguntar, renombrarDiseno, nuevoDiseno, mostrarVista, marcarSucio, limpiarError, textoEstado, METRICAS, vista: () => E.vista, alCambiarDispositivo, alCambiarMisDisenos: pintarMios, alCambiarLista: alCambiarDispositivos };
  zm.leerAjustes().then((d) => aplicarColor(d && d.ajustes && d.ajustes.colorApp)).catch(() => {});
  zm.on('cuadro', mostrarCuadro);
  zm.on('estado', pintarEstado);
  zm.on('stats', pintarStats);
  zm.on('error', (msg) => aviso(msg, true));
  // medios del diseno que no existen (borrados o movidos): el LCD sigue, en negro donde iban
  const avisarFaltan = (l) => { if (l && l.length) aviso('No encuentro ' + l.map((x) => String(x).split(/[\\/]/).pop()).join(', ') + ': se ve en negro. Vuelve a elegir el archivo.', true); };
  zm.on('faltan', avisarFaltan);
  const info = await zm.info();
  avisarFaltan(info.faltan);
  pintarAudio(info.audio);
  E.lcd = info.lcd;
  iniciarDispositivos(ctx, info.dispositivos);
  if (info.estado) pintarEstado(info.estado); // el motor pudo conectar antes de que abriera la ventana
  pintarBotonLcd();
  E.fuentes = await zm.fuentes().catch(() => null) || { incluidas: [], sistema: [] };
  if (Array.isArray(E.fuentes)) E.fuentes = { incluidas: [], sistema: E.fuentes }; // motor anterior
  // las fuentes incluidas tambien se cargan en la ventana para las muestras
  const css = E.fuentes.incluidas.map((x) => `@font-face { font-family: "${x.familia}"; src: url("../../node_modules/zmatrix-engine/fuentes/${encodeURIComponent(x.archivo)}"); }`).join('\n');
  document.head.append(el('style', {}, css));
  await cargarLista(info.ultimoDiseno);
  await abrir(info.ultimoDiseno);

  const paleta = $('paleta');
  for (const [tipo, g, txt] of PALETA) {
    paleta.append(el('button', { title: 'Agregar ' + txt.toLowerCase(), onclick: async () => {
      if (tipo === 'imagen') { const r = await elegirDeBiblioteca('imagen'); if (r) agregar('imagen', r); return; }
      agregar(tipo);
    } }, el('span', { class: 'g' }, g), txt));
  }
  $('capaDiseno').onclick = () => seleccionar('diseno');
  $('selDiseno').onchange = async (ev) => {
    const destino = ev.target.value;
    ev.target.value = E.nombre;
    if (!(await descartarCambios())) return;
    ev.target.value = destino;
    await abrir(ev.target.value, { manual: true });
  };
  $('btnGuardar').onclick = guardar;
  menuDisenos();
  zm.on('optimizar', pintarOptimizar);
  zm.on('audio', pintarAudio);
  // desde el icono de la bandeja
  // desde la bandeja o una regla del cambio automatico
  zm.on('bandeja:abrir', async (nombre) => {
    if (nombre === E.nombre || !(await descartarCambios())) return;
    await cargarLista(nombre);
    await abrir(nombre);
  });
  zm.on('motor:reiniciado', () => { pedirLimites(); });
  iniciarInicio(ctx);
  iniciarAjustes(ctx);
  iniciarAyuda(ctx);
  iniciarMedios(ctx);
  zm.on('biblioteca:progreso', progresoMedio);
  // un medio se convirtio de nuevo: el diseno abierto (y su historial) pasa a la ruta nueva
  zm.on('biblioteca:reemplazo', (rep) => {
    const cambiar1 = (d) => {
      if (!d || !d.fondo) return false;
      let c = false;
      if (d.fondo.ruta === rep.de) { d.fondo.ruta = rep.a; delete d.fondo.inicio; delete d.fondo.fin; if (d.fondo.tipo === 'gif') d.fondo.tipo = 'video'; c = true; }
      for (const e of d.elementos || []) for (const k of ['ruta', 'imagen', 'video']) if (e[k] === rep.de) { e[k] = rep.a; c = true; }
      return c;
    };
    for (const d of [...E.historial, ...E.futuro]) cambiar1(d);
    if (cambiar1(E.diseno)) { enviar(); if (E.vista === 'editor') pintarInspector(); }
  });
  for (const t of document.querySelectorAll('.pestanas [role=tab]')) t.onclick = () => mostrarVista(t.dataset.vista);
  mostrarVista('inicio');
  zm.on('bandeja:lcd', (activo) => { E.lcd = activo; pintarBotonLcd(); });
  $('btnGuardarComo').onclick = guardarComo;
  $('btnDeshacer').onclick = deshacer;
  $('btnRehacer').onclick = rehacer;
  $('btnLcd').onclick = async () => { E.lcd = await zm.lcd(!E.lcd); pintarBotonLcd(); };
  let brilloCampo = null;
  $('brillo').oninput = () => {
    const v = +$('brillo').value;
    cambiar((d) => { d.brillo = v; }, { render: 'nada', historial: brilloCampo !== 'brillo' });
    brilloCampo = 'brillo';
    $('tBrillo').textContent = v + '%';
    if (E.sel === 'diseno') pintarInspector();
  };
  $('brillo').onchange = () => { brilloCampo = null; };
  $('btnRotar').onclick = () => { cambiar((d) => { d.angulo = ((d.angulo || 0) + 90) % 360; }, { render: E.sel === 'diseno' ? 'todo' : 'nada' }); pintarPie(); };

  const lcd = $('lcd');
  ajustarLcd();
  window.addEventListener('resize', ajustarLcd);
  new ResizeObserver(medirEscala).observe(lcd);
  lcd.addEventListener('mousedown', (ev) => iniciarArrastre(ev));
  // doble clic sobre un elemento de un grupo: elige solo ese elemento
  lcd.addEventListener('dblclick', (ev) => {
    const i = bajoPuntero(puntoLcd(ev));
    if (i != null && E.diseno.elementos[i].grupo) seleccionar(i);
  });
  // desde el margen gris alrededor de la pantalla tambien se puede dibujar el recuadro
  document.querySelector('.escenario').addEventListener('mousedown', (ev) => { if (!lcd.contains(ev.target)) iniciarArrastre(ev, true); });
  window.addEventListener('mousemove', moverArrastre);
  window.addEventListener('mouseup', terminarArrastre);
  window.addEventListener('keydown', teclado);
  setInterval(pedirLimites, 1000); // los textos cambian de ancho (la hora, los valores)
}

iniciar().catch((e) => aviso('Error al iniciar: ' + e.message, true));
