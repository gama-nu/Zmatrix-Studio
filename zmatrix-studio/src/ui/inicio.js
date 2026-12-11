/*
 * Inicio: el "dashboard" de Zmatrix.
 *   - Lo que muestra el LCD ahora (en vivo), su estado y lo que se detecta (juego, musica)
 *   - Cambio automatico de diseno: reglas al jugar, con musica y por horario, y el diseno "normal"
 *   - Galeria de disenos con miniaturas: usar en el LCD, editar, duplicar, borrar, nuevo
 */
import { iniciarCarruseles, cargarCarruseles, seccionCarruseles, pintarCarruseles } from './carruseles.js';
let C = null;          // contexto que da app.js (estado, utilidades y acciones del editor)
let auto = null;       // { activo, predeterminado, reglas }
let estadoAuto = null;
let disenos = [];
const miniaturas = new Map(); // nombre -> data URL (en memoria mientras la ventana esta abierta)
let guardarAutoTimer = null;
let transicion = { tipo: 'disolver', ms: 700 };
// Transiciones al cambiar de diseno (las mismas que en Ajustes), en botones
const TRANS_RAPIDAS = [['ninguna', 'Ninguna'], ['disolver', 'Disolver'], ['desvanecer', 'Desvanecer'], ['deslizar', 'Deslizar'], ['deslizarArriba', 'Subir'],
  ['empujar', 'Empujar'], ['zoom', 'Zoom'], ['rotar', 'Rotar'], ['voltear', 'Voltear'], ['barrido', 'Barrido'], ['circulo', 'Círculo'], ['persiana', 'Persiana']];
const VELOCIDADES = [[400, 'Rápida'], [700, 'Normal'], [1200, 'Lenta']];

function filaTransicion() {
  const guardar = async () => { try { await window.zm.guardarAjustes({ transicion }); } catch (e) { C.aviso('No pude guardar la transición: ' + e.message, true); } };
  const chips = C.el('div', { class: 'chips-trans', role: 'radiogroup', 'aria-label': 'Transición al cambiar de diseño' },
    TRANS_RAPIDAS.map(([k, t]) => {
      const b = C.el('button', { class: 'chip-trans' + (transicion.tipo === k ? ' sel' : ''), role: 'radio', 'aria-checked': String(transicion.tipo === k), type: 'button', 'data-trans': k }, t);
      b.onclick = () => {
        transicion = { ...transicion, tipo: k };
        for (const x of chips.children) { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', String(x === b)); }
        guardar();
        if (k !== 'ninguna') window.zm.probarTransicion(transicion);
      };
      return b;
    }));
  const vel = C.el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Velocidad de la transición' },
    VELOCIDADES.map(([ms, t]) => {
      const b = C.el('button', { class: 'seg' + (Math.abs(transicion.ms - ms) < 150 ? ' sel' : ''), role: 'radio', type: 'button', 'aria-checked': String(Math.abs(transicion.ms - ms) < 150) }, t);
      b.onclick = () => { transicion = { ...transicion, ms }; for (const x of vel.children) { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', String(x === b)); } guardar(); };
      return b;
    }));
  return C.el('div', { class: 'fila-transicion' },
    C.el('div', { class: 'fila-normal' }, C.el('span', {}, 'Transición'), vel,
      C.el('button', { class: 'control', type: 'button', title: 'Ver la transición en el LCD', onclick: () => window.zm.probarTransicion(transicion) }, '▶ Probar')),
    chips);
}

const TIPOS_REGLA = {
  juego: { icono: '🎮', titulo: 'Al jugar', nota: 'mientras haya un juego al frente' },
  musica: { icono: '♫', titulo: 'Con música', nota: 'mientras suene algo en la PC' },
  horario: { icono: '◷', titulo: 'Por horario', nota: '' },
};

export function iniciarInicio(ctx) {
  C = ctx;
  const zm = window.zm;
  zm.on('auto:estado', (e) => { estadoAuto = e; pintarEstadoAuto(); pintarGaleriaMarcas(); });
  zm.on('auto:config', (a) => { auto = a; pintarAuto(); pintarGaleriaMarcas(); });
  zm.on('stats', pintarChips);
  zm.on('estado', pintarChips);
  iniciarCarruseles(ctx, { disenos: () => disenos, miniatura });
}

// Miniatura de un diseno (memoria; si no, la pide: el motor la guarda en disco)
async function miniatura(n) {
  if (miniaturas.has(n)) return miniaturas.get(n);
  try { const u = await window.zm.miniatura(n); if (u) miniaturas.set(n, u); return u; } catch (_) { return null; }
}

// Al entrar a la vista: datos frescos y miniaturas
export async function mostrarInicio() {
  const r = await window.zm.leerAjustes();
  auto = r.auto;
  estadoAuto = r.estadoAuto;
  transicion = { tipo: 'disolver', ms: 700, ...((r.ajustes || {}).transicion || {}) };
  disenos = await window.zm.listarDisenos();
  pintar();
  cargarCarruseles();
  cargarMiniaturas();
}
// El diseno del LCD cambio (desde el editor, la bandeja o una regla)
export function alAbrir() {
  if (!C || C.vista() !== 'inicio') return;
  pintarAhora();
  pintarGaleriaMarcas();
}

function pintar() {
  const cont = C.$('vistaInicio');
  cont.textContent = '';
  cont.append(
    C.el('div', { class: 'inicio-rejilla' },
      C.el('section', { class: 'tarjeta ahora', 'aria-labelledby': 'tAhora' },
        C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tAhora' }, 'En el LCD ahora'), C.el('span', { id: 'ahoraEstado', class: 'chip' })),
        C.el('div', { class: 'ahora-cuerpo' },
          C.el('div', { class: 'mini-lcd' }, C.el('img', { id: 'previaInicio', alt: 'Vista en vivo del LCD' })),
          C.el('div', { class: 'ahora-info' },
            C.el('div', { class: 'ahora-nombre', id: 'ahoraNombre' }),
            C.el('div', { class: 'ahora-motivo tenue', id: 'ahoraMotivo' }),
            C.el('div', { class: 'chips', id: 'ahoraChips' }),
            C.el('div', { class: 'fila-botones' },
              C.el('button', { class: 'principal', onclick: () => C.mostrarVista('editor') }, 'Editar este diseño'),
              C.el('button', { class: 'control', id: 'btnLcdInicio', onclick: () => C.$('btnLcd').click() }, 'Liberar el LCD'))))),
      C.el('section', { class: 'tarjeta auto', 'aria-labelledby': 'tAuto' },
        C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tAuto' }, 'Cambio automático'), interruptor('autoActivo', 'Activar cambio automático', !!(auto && auto.activo), (v) => { auto.activo = v; if (!auto.predeterminado) auto.predeterminado = C.E.nombre; guardarAuto(true); })),
        C.el('div', { id: 'autoCuerpo' }))),
    seccionCarruseles(),
    C.el('section', { class: 'galeria', 'aria-labelledby': 'tGaleria' },
      C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tGaleria' }, 'Diseños'), C.el('span', { class: 'tenue mono', id: 'numDisenos' }), C.el('span', { class: 'relleno' }),
        C.el('button', { class: 'control', id: 'btnImportar', onclick: importar, title: 'Abrir un diseño exportado (.zmatrix) con sus imágenes y videos' }, '⇩ Importar…')),
      C.el('div', { class: 'tarjetas', id: 'tarjetas' })));
  pintarAhora();
  pintarAuto();
  pintarGaleria();
  pintarChips();
}

function interruptor(id, etiqueta, valor, alCambiar) {
  const chk = C.el('input', { id, type: 'checkbox', checked: valor, 'aria-label': etiqueta });
  chk.onchange = () => alCambiar(chk.checked);
  return C.el('label', { class: 'interruptor solo', for: id, title: etiqueta }, chk);
}

/* ---------- lo que esta en el LCD ---------- */
function pintarAhora() {
  if (!C.$('ahoraNombre')) return;
  C.$('ahoraNombre').textContent = C.E.nombre || '—';
  pintarEstadoAuto();
}
function pintarChips(s) {
  const chips = C.$('ahoraChips');
  if (!chips) return;
  if (s && s.fps != null) pintarChips.ult = s;
  const st = pintarChips.ult || {};
  const est = C.$('ahoraEstado');
  const txtUsb = C.textoEstado();
  if (est) { est.textContent = txtUsb.txt; est.className = 'chip ' + txtUsb.clase; }
  chips.textContent = '';
  const chip = (txt, clase = '') => C.el('span', { class: 'chip ' + clase }, txt);
  if (st.fps != null) chips.append(chip(`${st.fps} / ${st.fpsObjetivo} fps`));
  chips.append(chip(st.juego ? `Juego: ${st.fpsJuego || ''} FPS` : 'Sin juego', st.juego ? 'ok' : ''));
  if (estadoAuto && estadoAuto.musica) chips.append(chip('Música sonando', 'ok'));
  if (st.sensores) chips.append(chip(st.sensores.split('|')[0].trim(), 'tenue'));
  const b = C.$('btnLcdInicio');
  if (b) b.textContent = C.E.lcd ? 'Liberar el LCD' : 'Volver a usar el LCD';
}

/* ---------- cambio automatico ---------- */
function pintarEstadoAuto() {
  const m = C.$('ahoraMotivo');
  const ea = estadoAuto || {};
  if (m) {
    if (ea.aviso === 'alerta') m.textContent = '⚠ Alerta: una temperatura pasó su límite';
    else if (ea.aviso === 'resumen') m.textContent = 'Resumen de la partida';
    else if (ea.carrusel && ea.carrusel.diseno && !(ea.regla != null && auto && auto.activo)) m.textContent = 'Carrusel «' + ea.carrusel.nombre + '»';
    else if (!auto || !auto.activo) m.textContent = 'Elegido a mano';
    else if (ea.pausado) m.textContent = 'Cambio automático en pausa mientras editas';
    else if (ea.regla != null && auto.reglas[ea.regla]) m.textContent = 'Por la regla «' + describirRegla(auto.reglas[ea.regla]) + '»';
    else m.textContent = 'Diseño normal (ninguna regla se cumple)';
  }
  const linea = C.$('autoAhora');
  if (linea) linea.textContent = !auto || !auto.activo ? 'Apagado: el LCD muestra el diseño que elijas.'
    : ea.pausado ? 'En pausa mientras estás en el Editor (o hay cambios sin guardar).'
    : ea.regla != null && auto.reglas[ea.regla] ? `Ahora: ${describirRegla(auto.reglas[ea.regla])} → ${auto.reglas[ea.regla].diseno}` : `Ahora: diseño normal → ${auto.predeterminado || C.E.nombre}`;
  for (const fila of document.querySelectorAll('.regla')) fila.classList.toggle('cumple', auto && auto.activo && !ea.pausado && +fila.dataset.i === ea.regla);
}
function describirRegla(r) {
  if (r.tipo === 'horario') return `De ${r.desde || '--:--'} a ${r.hasta || '--:--'}`;
  return (TIPOS_REGLA[r.tipo] || {}).titulo || r.tipo;
}
function selectorDiseno(valor, alCambiar, etq) {
  const s = C.el('select', { class: 'control', 'aria-label': etq });
  for (const n of disenos) s.append(C.el('option', { value: n, selected: n === valor }, n));
  if (valor && !disenos.includes(valor)) s.append(C.el('option', { value: valor, selected: true }, valor + ' (no existe)'));
  s.onchange = () => alCambiar(s.value);
  return s;
}
function pintarAuto() {
  const cont = C.$('autoCuerpo');
  if (!cont || !auto) return;
  const chk = C.$('autoActivo');
  if (chk) chk.checked = !!auto.activo;
  cont.textContent = '';
  cont.classList.toggle('apagado', !auto.activo);
  cont.append(C.el('p', { class: 'nota', id: 'autoAhora' }));
  cont.append(C.el('div', { class: 'fila-normal' }, C.el('span', {}, 'Diseño normal'),
    selectorDiseno(auto.predeterminado || C.E.nombre, (v) => { auto.predeterminado = v; guardarAuto(); }, 'Diseño normal')));
  cont.append(filaTransicion());
  const lista = C.el('ol', { class: 'reglas' });
  auto.reglas.forEach((r, i) => {
    const t = TIPOS_REGLA[r.tipo] || { icono: '?', titulo: r.tipo };
    const cond = r.tipo === 'horario'
      ? C.el('span', { class: 'horario' }, 'De ', hora(r, 'desde', '22:00'), ' a ', hora(r, 'hasta', '07:00'))
      : C.el('span', { class: 'tenue' }, t.nota);
    const fila = C.el('li', { class: 'regla' + (r.activo === false ? ' apagada' : ''), 'data-i': i },
      C.el('span', { class: 'regla-icono', 'aria-hidden': 'true' }, t.icono),
      C.el('div', { class: 'regla-cond' }, C.el('strong', {}, t.titulo), cond),
      C.el('span', { class: 'flecha', 'aria-hidden': 'true' }, '→'),
      selectorDiseno(r.diseno, (v) => { r.diseno = v; guardarAuto(); }, 'Diseño para ' + t.titulo),
      interruptor('regla' + i, 'Regla activa: ' + t.titulo, r.activo !== false, (v) => { r.activo = v; guardarAuto(true); }),
      C.el('div', { class: 'regla-orden' },
        C.el('button', { class: 'icono', 'aria-label': 'Más prioridad', title: 'Más prioridad', disabled: i === 0, onclick: () => { mover(i, -1); } }, '↑'),
        C.el('button', { class: 'icono', 'aria-label': 'Menos prioridad', title: 'Menos prioridad', disabled: i === auto.reglas.length - 1, onclick: () => { mover(i, 1); } }, '↓'),
        C.el('button', { class: 'icono peligro', 'aria-label': 'Quitar regla', title: 'Quitar regla', onclick: () => { auto.reglas.splice(i, 1); guardarAuto(true); } }, '✕')));
    lista.append(fila);
  });
  if (!auto.reglas.length) lista.append(C.el('li', { class: 'regla vacia tenue' }, 'Sin reglas: agrega una abajo.'));
  cont.append(lista);
  const nueva = (tipo) => () => {
    const r = { tipo, diseno: sugerido(tipo), activo: true };
    if (tipo === 'horario') { r.desde = '22:00'; r.hasta = '07:00'; }
    auto.reglas.push(r);
    if (!auto.predeterminado) auto.predeterminado = C.E.nombre;
    guardarAuto(true);
  };
  cont.append(C.el('div', { class: 'fila-botones' },
    C.el('button', { class: 'control', onclick: nueva('juego') }, '+ Al jugar'),
    C.el('button', { class: 'control', onclick: nueva('musica') }, '+ Con música'),
    C.el('button', { class: 'control', onclick: nueva('horario') }, '+ Por horario')));
  cont.append(C.el('p', { class: 'nota' }, 'Arriba tiene más prioridad. Elegir un diseño a mano lo vuelve el normal. Funciona también con el editor cerrado (solo la bandeja).'));
  pintarEstadoAuto();
}
function sugerido(tipo) {
  const pref = { juego: ['panel-cristal', 'datos'], musica: ['musica-tunel', 'musica-barras', 'musica-led'], horario: ['hora', 'anim-nieve'] }[tipo] || [];
  return pref.find((n) => disenos.includes(n)) || C.E.nombre;
}
function hora(r, k, def) {
  const i = C.el('input', { type: 'time', class: 'control', value: r[k] || def, 'aria-label': k === 'desde' ? 'Desde' : 'Hasta' });
  i.onchange = () => { r[k] = i.value; guardarAuto(); };
  return i;
}
function mover(i, d) {
  const [x] = auto.reglas.splice(i, 1);
  auto.reglas.splice(i + d, 0, x);
  guardarAuto(true);
}
async function guardarAuto(repintar = false) {
  clearTimeout(guardarAutoTimer);
  if (repintar) pintarAuto();
  guardarAutoTimer = setTimeout(async () => {
    // se conserva este mismo objeto: los controles en pantalla lo estan editando
    const r = await window.zm.guardarAuto(auto);
    auto.predeterminado = r.predeterminado;
    pintarGaleriaMarcas();
  }, repintar ? 0 : 250);
}

/* ---------- galeria ---------- */
function pintarGaleria() {
  const cont = C.$('tarjetas');
  if (!cont) return;
  cont.textContent = '';
  C.$('numDisenos').textContent = disenos.length;
  for (const n of disenos) {
    const img = C.el('img', { class: 'miniatura', alt: '', loading: 'lazy' });
    if (miniaturas.has(n)) img.src = miniaturas.get(n);
    const tarjeta = C.el('article', { class: 'tarjeta-diseno', 'data-nombre': n },
      C.el('div', { class: 'mini-marco' },
        C.el('button', { class: 'mini-boton', title: 'Usar en el LCD', 'aria-label': 'Usar ' + n + ' en el LCD', onclick: () => usar(n) }, img),
        C.el('span', { class: 'marcas' }),
        // acciones sobre la miniatura (aparecen al pasar el raton o con el teclado)
        C.el('div', { class: 'tarjeta-acciones' },
          C.el('button', { class: 'icono', title: 'Editar', 'aria-label': 'Editar ' + n, onclick: () => editar(n) }, '✎'),
          C.el('button', { class: 'icono', title: 'Duplicar', 'aria-label': 'Duplicar ' + n, onclick: () => duplicar(n) }, '⧉'),
          C.el('button', { class: 'icono', title: 'Exportar (para compartir, con sus imágenes y videos)', 'aria-label': 'Exportar ' + n, onclick: () => exportar(n) }, '⇪'),
          C.el('button', { class: 'icono peligro', title: 'Borrar', 'aria-label': 'Borrar ' + n, onclick: () => borrar(n) }, '✕'))),
      C.el('div', { class: 'tarjeta-pie' }, C.el('span', { class: 'tarjeta-nombre', title: n }, n)));
    cont.append(tarjeta);
  }
  cont.append(C.el('button', { class: 'tarjeta-nueva', onclick: async () => { await C.nuevoDiseno(); C.mostrarVista('editor'); } }, C.el('span', { class: 'mas' }, '+'), 'Nuevo diseño'));
  pintarGaleriaMarcas();
}
function pintarGaleriaMarcas() {
  for (const t of document.querySelectorAll('.tarjeta-diseno')) {
    const n = t.dataset.nombre;
    const marcas = t.querySelector('.marcas');
    marcas.textContent = '';
    t.classList.toggle('actual', n === C.E.nombre);
    if (n === C.E.nombre) marcas.append(C.el('span', { class: 'marca-lcd' }, 'En el LCD'));
    if (auto && auto.activo) {
      if (n === auto.predeterminado) marcas.append(C.el('span', { class: 'marca' }, 'Normal'));
      for (const r of auto.reglas) if (r.activo !== false && r.diseno === n) marcas.append(C.el('span', { class: 'marca' }, (TIPOS_REGLA[r.tipo] || {}).icono || '•'));
    }
  }
}
// Una a la vez (el motor las hace en cola) y se guardan en disco: la segunda vez son instantaneas
async function cargarMiniaturas() {
  for (const n of disenos) {
    if (C.vista() !== 'inicio') return;
    if (miniaturas.has(n)) continue;
    try {
      const url = await window.zm.miniatura(n);
      if (!url) continue;
      miniaturas.set(n, url);
      const img = document.querySelector(`.tarjeta-diseno[data-nombre="${CSS.escape(n)}"] img.miniatura`);
      if (img) img.src = url;
    } catch (_) { /* sin miniatura */ }
  }
}

async function exportar(n) {
  try {
    const r = await window.zm.exportarPaquete(n);
    if (!r) return;
    const mb = (r.bytes / 1048576).toFixed(r.bytes > 1048576 ? 1 : 2);
    C.aviso(`Exportado «${n}» (${r.medios} archivo${r.medios === 1 ? '' : 's'}, ${mb} MB)` + (r.faltan.length ? ` · faltan: ${r.faltan.join(', ')}` : ''));
  } catch (e) { C.aviso('No pude exportar: ' + e.message, true); }
}
async function importar() {
  try {
    const n = await window.zm.importarPaquete();
    if (!n) return;
    disenos = await window.zm.listarDisenos();
    pintarGaleria();
    cargarMiniaturas();
    C.aviso(`Importado como «${n}»`);
  } catch (e) { C.aviso('No pude importar: ' + e.message, true); }
}

async function usar(n) {
  if (n === C.E.nombre) return;
  if (!(await C.descartarCambios())) return;
  await C.cargarLista(n);
  await C.abrir(n, { manual: true });
  if (auto && auto.activo) auto.predeterminado = n;
  pintarAhora();
  pintarAuto();
  pintarGaleriaMarcas();
}
async function editar(n) {
  if (n !== C.E.nombre) {
    if (!(await C.descartarCambios())) return;
    await C.cargarLista(n);
    await C.abrir(n, { manual: true });
  }
  C.mostrarVista('editor');
}
async function duplicar(n) {
  const nuevo = await window.zm.copiarDiseno(n);
  disenos = await window.zm.listarDisenos();
  miniaturas.delete(nuevo);
  pintarGaleria();
  cargarMiniaturas();
  C.aviso('Duplicado como «' + nuevo + '»');
}
async function borrar(n) {
  const ok = await C.confirmar(`¿Borrar el diseño «${n}»? Se mueve a disenos\\papelera, de donde puedes recuperarlo.`, 'Borrar', true);
  if (!ok) return;
  try {
    const lista = await window.zm.borrarDiseno(n);
    miniaturas.delete(n);
    disenos = lista;
    if (n === C.E.nombre) { C.marcarSucio(false); await C.cargarLista(lista[0]); await C.abrir(lista[0], { manual: true }); }
    if (auto) {
      auto.reglas = auto.reglas.filter((r) => r.diseno !== n);
      if (auto.predeterminado === n) auto.predeterminado = C.E.nombre;
      await window.zm.guardarAuto(auto);
    }
    pintar();
    C.aviso('Borrado: ' + n);
  } catch (e) { C.aviso(C.limpiarError(e), true); }
}
