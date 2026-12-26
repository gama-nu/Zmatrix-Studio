/*
 * Inicio: el "dashboard" de Zmatrix.
 *   - Lo que muestra ahora el dispositivo elegido en el menu de arriba (en vivo), su estado y lo que se detecta (juego, musica)
 *   - Cambio automatico de diseno: reglas al jugar, con musica y por horario, y el diseno "normal"
 *   - Galeria de disenos con miniaturas: usar en el LCD, editar, duplicar, borrar, nuevo
 */
import { elegido, principal, esPrincipal, estadoDe, seguir, propio, original, segmentosOrientacion, otrosDispositivos, conEstado, pintarSinCiudad } from './dispositivos.js';
import { probarTransicion } from './ajustes-pantalla.js';
import { iniciarCarruseles, cargarCarruseles, seccionCarruseles, pintarCarruseles } from './carruseles.js';
let C = null;          // contexto que da app.js (estado, utilidades y acciones del editor)
let auto = null;       // { activo, predeterminado, reglas }
let estadoAuto = null;
let disenos = [];
let orden = { grupos: [], sueltos: [] }; // grupos y orden de la galeria (galeria.js)
const miniaturas = new Map(); // nombre -> data URL (en memoria mientras la ventana esta abierta)
let guardarAutoTimer = null;
let transicion = { tipo: 'disolver', ms: 700 };
// Transiciones al cambiar de diseno (las mismas que en Ajustes), en botones
const TRANS_RAPIDAS = [['ninguna', 'Ninguna'], ['disolver', 'Disolver'], ['desvanecer', 'Desvanecer'], ['deslizar', 'Deslizar'], ['deslizarArriba', 'Subir'],
  ['empujar', 'Empujar'], ['zoom', 'Zoom'], ['rotar', 'Rotar'], ['voltear', 'Voltear'], ['barrido', 'Barrido'], ['circulo', 'Círculo'], ['persiana', 'Persiana']];
const VELOCIDADES = [[400, 'Rápida'], [700, 'Normal'], [1200, 'Lenta']];

function filaTransicion() {
  const guardar = async () => { try { await window.zm.ajusteDispositivo(elegido().id, 'transicion', transicion); } catch (e) { C.aviso('No pude guardar la transición: ' + e.message, true); } };
  const chips = C.el('div', { class: 'chips-trans', role: 'radiogroup', 'aria-label': 'Transición al cambiar de diseño' },
    TRANS_RAPIDAS.map(([k, t]) => {
      const b = C.el('button', { class: 'chip-trans' + (transicion.tipo === k ? ' sel' : ''), role: 'radio', 'aria-checked': String(transicion.tipo === k), type: 'button', 'data-trans': k }, t);
      b.onclick = () => {
        transicion = { ...transicion, tipo: k };
        for (const x of chips.children) { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', String(x === b)); }
        guardar();
        if (k !== 'ninguna') probarTransicion(C, elegido(), transicion);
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
      C.el('button', { class: 'control', type: 'button', title: 'Ver la transición en ' + elegido().nombre, onclick: () => probarTransicion(C, elegido(), transicion) }, '▶ Probar')),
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

// Miniatura de un diseno (memoria; si no, la pide: el motor la guarda en disco).
// La usan la galeria y los carruseles: al llegar se pone en TODAS las tarjetas de ese diseno,
// pida quien la pida (antes, si la pedia un carrusel primero, la tarjeta de la galeria se quedaba vacia).
const pidiendo = new Map(); // nombre -> promesa en curso (una sola peticion por diseno)
function miniatura(n) {
  if (miniaturas.has(n)) return Promise.resolve(miniaturas.get(n));
  if (pidiendo.has(n)) return pidiendo.get(n);
  const p = window.zm.miniatura(n)
    .then((u) => { if (u) { miniaturas.set(n, u); ponerMiniatura(n, u); } return u || null; })
    .catch(() => null)
    .finally(() => pidiendo.delete(n));
  pidiendo.set(n, p);
  return p;
}
function ponerMiniatura(n, url) {
  for (const img of document.querySelectorAll(`.tarjeta-diseno[data-nombre="${CSS.escape(n)}"] img.miniatura`)) {
    if (img.getAttribute('src') !== url) img.src = url;
  }
}

// Al entrar a la vista: datos frescos y miniaturas
export async function mostrarInicio() {
  const r = await window.zm.leerAjustes();
  auto = r.auto;
  estadoAuto = r.estadoAuto;
  transicion = { tipo: 'disolver', ms: 700, ...(r.transicion || {}) };
  disenos = await window.zm.listarDisenos();
  await cargarOrden();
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

// Como se relaciona el dispositivo elegido con el principal
function controlesDispositivo(d) {
  const boton = (id, activo, txt, f) => C.el('button', { type: 'button', id, 'aria-pressed': String(activo), onclick: () => { if (!activo) f(d.id); } }, txt);
  return C.el('div', { class: 'sub' },
    C.el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Diseño de ' + d.nombre },
      boton('dispSigue', d.sigue, 'Igual que el principal', seguir), boton('dispPropio', !d.sigue, 'Diseño propio', propio)),
    d.version ? C.el('div', { class: 'fila-botones' }, C.el('span', { class: 'tenue' }, 'Adaptado para este dispositivo'), C.el('button', { class: 'control', type: 'button', id: 'dispOriginal', onclick: () => original(d.id) }, 'Usar el original')) : null);
}

function pintar() {
  const cont = C.$('vistaInicio'), d = elegido(), manda = esPrincipal(), suyas = !d.sigue; // con diseno propio, sus reglas y carruseles tambien lo son
  cont.textContent = '';
  cont.append(...[
    C.el('div', { class: 'inicio-rejilla' },
      C.el('section', { class: 'tarjeta ahora', 'aria-labelledby': 'tAhora' },
        C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tAhora' }, `En ${d.nombre} ahora`), C.el('span', { id: 'ahoraEstado', class: 'chip' })),
        C.el('div', { class: 'ahora-cuerpo' },
          C.el('div', { class: 'mini-lcd' }, C.el('img', { id: 'previaInicio', alt: 'Vista en vivo de ' + d.nombre })),
          C.el('div', { class: 'ahora-info' },
            C.el('div', { class: 'ahora-nombre', id: 'ahoraNombre' }),
            C.el('div', { class: 'ahora-motivo tenue', id: 'ahoraMotivo' }),
            C.el('div', { class: 'chips', id: 'ahoraChips' }),
            C.el('div', { id: 'ahoraClima' }),
            segmentosOrientacion(),
            manda ? null : controlesDispositivo(d),
            C.el('div', { class: 'fila-botones' },
              C.el('button', { class: 'principal', onclick: () => C.mostrarVista('editor') }, 'Editar este diseño'),
              d.esLcd ? C.el('button', { class: 'control', id: 'btnLcdInicio', onclick: () => C.$('btnLcd').click() }, 'Liberar el LCD') : null)))),
      !suyas ? C.el('section', { class: 'tarjeta auto' }, C.el('div', { class: 'tarjeta-cab' }, C.el('h2', {}, 'Cambio automático y carruseles')),
        C.el('p', { class: 'nota' }, `${d.nombre} usa los de ${principal().nombre}, porque muestra lo mismo.`),
        C.el('p', { class: 'nota' }, `Para darle los suyos, elige «Diseño propio». Para cambiar los de todos, elige ${principal().nombre} en el menú de arriba.`))
      : C.el('section', { class: 'tarjeta auto', 'aria-labelledby': 'tAuto' },
        C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tAuto' }, 'Cambio automático'), interruptor('autoActivo', 'Activar cambio automático', !!(auto && auto.activo), (v) => { auto.activo = v; if (!auto.predeterminado) auto.predeterminado = C.E.nombre; guardarAuto(true); })),
        C.el('div', { id: 'autoCuerpo' }))),
    suyas ? seccionCarruseles() : null,
    C.el('section', { class: 'galeria', 'aria-labelledby': 'tMios' },
      C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tMios' }, `De ${d.nombre}`), C.el('span', { class: 'tenue mono', id: 'numMios' }), C.el('span', { class: 'relleno' }),
        manda ? null : C.el('button', { class: 'control', onclick: async () => { await C.nuevoDiseno(); C.mostrarVista('editor'); } }, '＋ Nuevo diseño')),
      C.el('div', { class: 'tarjetas', id: 'mios' })),
    C.el('section', { class: 'galeria', 'aria-labelledby': 'tGaleria' },
      C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tGaleria', title: 'Los predeterminados de Zmatrix y los que se crean desde el principal' }, 'Biblioteca general'), C.el('span', { class: 'tenue mono', id: 'numDisenos' }), C.el('span', { class: 'relleno' }),
        C.el('button', { class: 'control', id: 'btnNuevoGrupo', onclick: nuevoGrupo, title: 'Crear un grupo para separar tus diseños (relojes, métricas, música…)' }, '＋ Nuevo grupo'),
        C.el('button', { class: 'control', id: 'btnImportar', onclick: importar, title: 'Abrir un diseño exportado (.zmatrix) con sus imágenes y videos' }, '⇩ Importar…')),
      C.el('div', { class: 'grupos', id: 'tarjetas' }))].filter(Boolean));
  // el ultimo cuadro, mientras llega otro (un diseño quieto tarda en mandarlo)
  const ultimo = C.$('previa').src;
  if (ultimo && !document.body.classList.contains('esperando-previa')) C.$('previaInicio').src = ultimo;
  pintarAhora();
  pintarSinCiudad();
  pintarAuto();
  pintarMios();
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
  const l = (C.E.diseno && C.E.diseno.lienzo) || { ancho: 1, alto: 1 }, k = 240 / Math.max(l.ancho, l.alto), marco = C.$('previaInicio').parentElement; // con la forma de la pantalla
  marco.style.width = l.ancho * k + 'px'; marco.style.height = l.alto * k + 'px';
  pintarEstadoAuto();
}
function pintarChips(s) {
  const chips = C.$('ahoraChips');
  if (!chips) return;
  if (s && s.fps != null) pintarChips.ult = s;
  const st = pintarChips.ult || {};
  const est = C.$('ahoraEstado');
  const estado = estadoDe(elegido());
  if (est) { est.textContent = estado.txt; est.className = 'chip ' + (estado.clase || 'ok'); }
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
    const d = elegido();
    if (ea.aviso === 'alerta') m.textContent = '⚠ Alerta en pantalla: un dato pasó su límite';
    else if (ea.aviso === 'resumen') m.textContent = 'Resumen de la partida en pantalla';
    else if (ea.carrusel && ea.carrusel.diseno && !(ea.regla != null && auto && auto.activo)) m.textContent = 'Carrusel «' + ea.carrusel.nombre + '»';
    else if (!auto || !auto.activo) m.textContent = !d.sigue ? 'Elegido a mano' : 'Igual que ' + principal().nombre;
    else if (ea.pausado) m.textContent = 'Cambio automático en pausa mientras editas';
    else if (ea.regla != null && auto.reglas[ea.regla]) m.textContent = 'Por la regla «' + describirRegla(auto.reglas[ea.regla]) + '»';
    else m.textContent = 'Diseño normal (ninguna regla se cumple)';
  }
  const linea = C.$('autoAhora');
  if (linea) linea.textContent = !auto || !auto.activo ? 'Apagado: se muestra el diseño que elijas.'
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
  const pref = { juego: ['gamer-hud', 'panel-cristal-alertas-temp'], musica: ['musica-tunel', 'musica-barras', 'musica-led'], horario: ['grande-reloj', 'anim-nieve'] }[tipo] || [];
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
// Orden y grupos: se piden al proceso principal, que quita los que ya no existen y agrega los nuevos
async function cargarOrden() {
  try { orden = await window.zm.leerGaleria(); } catch (_) { orden = { grupos: [], sueltos: disenos.slice() }; }
}
async function recargarGaleria() {
  disenos = await window.zm.listarDisenos();
  await cargarOrden();
  pintarGaleria();
  cargarMiniaturas();
}
async function guardarOrden() {
  // la copia local manda: los botones de la galeria apuntan a estos mismos objetos
  try { await window.zm.guardarGaleria(orden); } catch (e) { C.aviso('No pude guardar el orden de la galería: ' + C.limpiarError(e), true); }
}

function tarjetaDiseno(n) {
  const img = C.el('img', { class: 'miniatura', alt: '', loading: 'lazy', draggable: 'false' }), manda = esPrincipal(); // los demas no cambian la biblioteca
  if (miniaturas.has(n)) img.src = miniaturas.get(n);
  const t = C.el('article', { class: 'tarjeta-diseno', 'data-nombre': n, draggable: 'true', title: 'Arrastra para moverlo o pasarlo a otro grupo' },
    C.el('div', { class: 'mini-marco' },
      C.el('button', { class: 'mini-boton', title: 'Usar en ' + elegido().nombre, 'aria-label': 'Usar ' + n + ' en ' + elegido().nombre, onclick: () => usar(n) }, img),
      C.el('span', { class: 'marcas' }),
      // acciones sobre la miniatura (aparecen al pasar el raton o con el teclado)
      C.el('div', { class: 'tarjeta-acciones' },
        C.el('button', { class: 'icono', title: 'Editar', 'aria-label': 'Editar ' + n, onclick: () => editar(n) }, '✎'),
        !manda ? null : C.el('button', { class: 'icono', title: 'Cambiar nombre', 'aria-label': 'Cambiar nombre de ' + n, onclick: () => renombrar(n) }, 'Aa'),
        C.el('button', { class: 'icono', title: 'Duplicar', 'aria-label': 'Duplicar ' + n, onclick: () => duplicar(n) }, '⧉'),
        C.el('button', { class: 'icono', title: 'Exportar (para compartir, con sus imágenes y videos)', 'aria-label': 'Exportar ' + n, onclick: () => exportar(n) }, '⇪'),
        !manda ? null : C.el('button', { class: 'icono peligro', title: 'Borrar', 'aria-label': 'Borrar ' + n, onclick: () => borrar(n) }, '✕'))),
    C.el('div', { class: 'tarjeta-pie' }, C.el('span', { class: 'tarjeta-nombre', title: n + (manda ? ' (doble clic para cambiar el nombre)' : ''), ondblclick: () => { if (manda) renombrar(n); } }, n)));
  t.ondragstart = (ev) => {
    arrastre = { tipo: 'diseno', nombre: n };
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/plain', n);
    requestAnimationFrame(() => t.classList.add('arrastrando'));
  };
  t.ondragend = finArrastre;
  return t;
}

/* ---------- «De este dispositivo»: los que se han elegido o hecho para el ---------- */
const ESTADO_MIO = { original: ['Original', 'Igual que en la biblioteca: sigue sus cambios'], editado: ['Editado aquí', 'Tu versión para este dispositivo; el original no cambia'], solo: ['Solo aquí', 'No está en la biblioteca general'] };
export function pintarMios() {
  const cont = C && C.$('mios');
  if (!cont) return;
  const l = elegido().disenos || [];
  C.$('numMios').textContent = l.length;
  cont.textContent = '';
  for (const x of l) cont.append(tarjetaMia(x));
  if (!l.length) cont.append(C.el('p', { class: 'nota' }, 'Elige un diseño de la biblioteca y se guarda aquí. Puedes cambiarlo sin tocar el original.'));
  pintarGaleriaMarcas();
}
function tarjetaMia({ nombre: n, estado, rev }) {
  const d = elegido(), img = C.el('img', { class: 'miniatura', alt: '', draggable: 'false' }), k = rev ? d.id + '|' + rev : n;
  const poner = (u) => { if (u) { miniaturas.set(k, u); img.src = u; } };
  if (miniaturas.has(k)) img.src = miniaturas.get(k); else (rev ? window.zm.miniatura(n, d.id) : miniatura(n)).then(poner).catch(() => {});
  const accion = (hacer, icono, titulo, f, clase = '') => C.el('button', { class: 'icono ' + clase, type: 'button', 'data-hacer': hacer, title: titulo, 'aria-label': titulo + ': ' + n, onclick: f }, icono);
  return C.el('article', { class: 'tarjeta-mia', 'data-nombre': n },
    C.el('div', { class: 'mini-marco' },
      C.el('button', { class: 'mini-boton', type: 'button', title: 'Usar en ' + d.nombre, 'aria-label': 'Usar ' + n + ' en ' + d.nombre, onclick: () => usar(n) }, img),
      C.el('span', { class: 'marcas' }),
      C.el('div', { class: 'tarjeta-acciones' },
        accion('editar', '✎', 'Editar', () => editar(n)),
        estado === 'solo' ? accion('nombre', 'Aa', 'Cambiar nombre', () => renombrar(n)) : null,
        otrosDispositivos().length ? accion('copiar', '⇥', 'Copiar a otro dispositivo', () => copiarA(n)) : null,
        estado === 'solo' ? accion('biblioteca', '⇧', 'Pasar a la biblioteca general', () => aBiblioteca(n)) : null,
        accion('quitar', '✕', 'Quitar de ' + d.nombre, () => quitarDe(n, estado), 'peligro'))),
    C.el('div', { class: 'tarjeta-pie' }, C.el('span', { class: 'tarjeta-nombre', title: n }, n), C.el('span', { class: 'estado-mio ' + estado, title: ESTADO_MIO[estado][1] }, ESTADO_MIO[estado][0])));
}
async function copiarA(n) {
  const l = otrosDispositivos();
  const id = await C.preguntar(`Copiar «${n}» a:`, '', null, { si: 'Copiar', opciones: l.map((d) => [d.id, d.nombre]) });
  if (!id) return;
  const x = l.find((d) => d.id === id), suyo = (x.disenos || []).find((y) => y.nombre === n);
  if (suyo && suyo.estado === 'editado' && !(await C.confirmar(`«${x.nombre}» ya tiene su propia versión de «${n}». ¿Cambiarla por la de este dispositivo? La suya se mueve a disenos\\papelera.`, 'Cambiar', true))) return;
  if (await conEstado(() => window.zm.copiarDisenoA(n, id))) C.aviso(`«${n}» ya está en «${x.nombre}». Lo que está mostrando no cambia.`);
}
async function aBiblioteca(n) {
  if (!(await conEstado(() => window.zm.disenoABiblioteca(n)))) return;
  await recargarGaleria();
  C.aviso(`«${n}» ya está en la biblioteca general`);
}
async function quitarDe(n, estado) {
  if (n === C.E.nombre) { C.aviso('Es el que se está viendo: elige otro diseño antes de quitarlo.', true); return; }
  const d = elegido();
  if (estado !== 'original' && !(await C.confirmar(estado === 'solo' ? `¿Quitar «${n}» de «${d.nombre}»? Si ningún otro dispositivo lo tiene, se mueve a disenos\\papelera.` : `¿Quitar «${n}» de «${d.nombre}»? Tu versión se mueve a disenos\\papelera; el original sigue en la biblioteca.`, 'Quitar', true))) return;
  if (await conEstado(() => window.zm.quitarDisenoDe(n))) disenos = await window.zm.listarDisenos();
}

// Una seccion de la galeria: un grupo o "Sin grupo" (g = null)
function seccionGrupo(g, lista) {
  const cont = C.el('div', { class: 'tarjetas', 'data-grupo': g ? g.id : '' });
  for (const n of lista) cont.append(tarjetaDiseno(n));
  if (!g && esPrincipal()) cont.append(C.el('button', { class: 'tarjeta-nueva', onclick: async () => { await C.nuevoDiseno(); C.mostrarVista('editor'); } }, C.el('span', { class: 'mas' }, '+'), 'Nuevo diseño'));
  else if (!lista.length) cont.append(C.el('div', { class: 'grupo-vacio tenue' }, 'Arrastra diseños aquí'));
  cont.ondragover = (ev) => {
    if (!arrastre || arrastre.tipo !== 'diseno') return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'move';
    marcarDestino(cont, ev.clientX, ev.clientY);
  };
  cont.ondrop = (ev) => {
    if (!arrastre || arrastre.tipo !== 'diseno') return;
    ev.preventDefault();
    const { antesDe } = destino(cont, ev.clientX, ev.clientY);
    moverDiseno(arrastre.nombre, g ? g.id : null, antesDe);
    finArrastre();
  };
  if (!g) {
    return C.el('div', { class: 'gal-grupo sin-grupo' + (orden.grupos.length ? '' : ' solo'), 'data-grupo': '' },
      orden.grupos.length ? C.el('div', { class: 'grupo-cab' }, C.el('span', { class: 'grupo-nombre tenue' }, 'Sin grupo'), C.el('span', { class: 'tenue mono' }, String(lista.length))) : null,
      cont);
  }
  const btnPlegar = C.el('button', { class: 'icono grupo-plegar', type: 'button', title: g.plegado ? 'Mostrar' : 'Ocultar', 'aria-expanded': String(!g.plegado), 'aria-label': (g.plegado ? 'Mostrar ' : 'Ocultar ') + g.nombre }, g.plegado ? '▸' : '▾');
  btnPlegar.onclick = () => { g.plegado = !g.plegado; guardarOrden(); pintarGaleria(); };
  const nombre = C.el('button', { class: 'grupo-nombre', type: 'button', title: 'Cambiar el nombre del grupo' }, g.nombre);
  nombre.onclick = () => renombrarGrupo(g);
  const cab = C.el('div', { class: 'grupo-cab', draggable: 'true', title: 'Arrastra para cambiar el orden de los grupos' },
    C.el('span', { class: 'grupo-asa', 'aria-hidden': 'true' }, '⠿'), btnPlegar, nombre,
    C.el('span', { class: 'tenue mono' }, String(lista.length)), C.el('span', { class: 'relleno' }),
    C.el('button', { class: 'icono peligro', type: 'button', title: 'Quitar el grupo (sus diseños pasan a «Sin grupo»; no se borra ningún diseño)', 'aria-label': 'Quitar el grupo ' + g.nombre, onclick: () => quitarGrupo(g) }, '✕'));
  const sec = C.el('div', { class: 'gal-grupo' + (g.plegado ? ' plegado' : ''), 'data-grupo': g.id }, cab, g.plegado ? null : cont);
  cab.ondragstart = (ev) => {
    if (ev.target !== cab) return;
    arrastre = { tipo: 'grupo', id: g.id };
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/plain', g.nombre);
    requestAnimationFrame(() => sec.classList.add('arrastrando'));
  };
  cab.ondragend = finArrastre;
  // soltar un diseno sobre la cabecera (sirve con el grupo plegado): va al final del grupo
  sec.ondragover = (ev) => {
    if (!arrastre) return;
    if (arrastre.tipo === 'grupo' && arrastre.id !== g.id) {
      ev.preventDefault();
      const r = sec.getBoundingClientRect();
      limpiarMarcas();
      sec.classList.add(ev.clientY < r.top + r.height / 2 ? 'soltar-antes' : 'soltar-despues');
    } else if (arrastre.tipo === 'diseno' && (g.plegado || cab.contains(ev.target))) {
      ev.preventDefault();
      limpiarMarcas();
      sec.classList.add('soltar-dentro');
    }
  };
  sec.ondrop = (ev) => {
    if (!arrastre) return;
    if (arrastre.tipo === 'grupo' && arrastre.id !== g.id) {
      ev.preventDefault();
      const r = sec.getBoundingClientRect();
      moverGrupo(arrastre.id, g.id, ev.clientY >= r.top + r.height / 2);
      finArrastre();
    } else if (arrastre.tipo === 'diseno' && (g.plegado || cab.contains(ev.target))) {
      ev.preventDefault();
      moverDiseno(arrastre.nombre, g.id, null);
      finArrastre();
    }
  };
  return sec;
}

let arrastre = null; // { tipo: 'diseno', nombre } | { tipo: 'grupo', id }

/* Desplazamiento automatico al arrastrar cerca del borde de arriba o de abajo de la vista
 * (mas rapido cuanto mas cerca del borde). dragover llega varias veces por segundo aunque el raton
 * no se mueva, asi que solo guarda la velocidad; un bucle de cuadros hace el desplazamiento. */
const BORDE_SCROLL = 90;    // px desde el borde donde empieza
const VEL_MAX_SCROLL = 22;  // px por cuadro
let velScroll = 0, bucleScroll = 0;
function contenedorScroll(n) {
  for (let e = n; e && e !== document.body; e = e.parentElement) {
    const o = getComputedStyle(e).overflowY;
    if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e;
  }
  return document.scrollingElement;
}
function autoScroll(ev) {
  if (!arrastre) return;
  const sc = contenedorScroll(C.$('tarjetas'));
  if (!sc) return;
  const r = sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect();
  const arriba = ev.clientY - r.top, abajo = r.bottom - ev.clientY;
  velScroll = arriba < BORDE_SCROLL ? -VEL_MAX_SCROLL * (1 - Math.max(0, arriba) / BORDE_SCROLL)
    : abajo < BORDE_SCROLL ? VEL_MAX_SCROLL * (1 - Math.max(0, abajo) / BORDE_SCROLL) : 0;
  if (velScroll && !bucleScroll) {
    const paso = () => {
      if (!arrastre || !velScroll) { bucleScroll = 0; return; }
      sc.scrollTop += velScroll;
      bucleScroll = requestAnimationFrame(paso);
    };
    bucleScroll = requestAnimationFrame(paso);
  }
}
function pararAutoScroll() {
  velScroll = 0;
  if (bucleScroll) cancelAnimationFrame(bucleScroll);
  bucleScroll = 0;
}
document.addEventListener('dragover', autoScroll);
function finArrastre() {
  arrastre = null;
  pararAutoScroll();
  limpiarMarcas();
  for (const x of document.querySelectorAll('.galeria .arrastrando')) x.classList.remove('arrastrando');
}
function limpiarMarcas() {
  for (const x of document.querySelectorAll('.galeria .soltar-antes, .galeria .soltar-despues, .galeria .soltar-dentro')) x.classList.remove('soltar-antes', 'soltar-despues', 'soltar-dentro');
}
// Tarjeta mas cercana al raton dentro de una rejilla: se inserta antes o despues de ella
function destino(cont, x, y) {
  let mejor = null, dist = Infinity;
  for (const t of cont.querySelectorAll('.tarjeta-diseno')) {
    if (arrastre && t.dataset.nombre === arrastre.nombre) continue;
    const r = t.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < dist) { dist = d; mejor = { t, despues: x > r.left + r.width / 2 } }
  }
  if (!mejor) return { antesDe: null, t: null };
  if (!mejor.despues) return { antesDe: mejor.t.dataset.nombre, t: mejor.t, lado: 'antes' };
  let sig = mejor.t.nextElementSibling;
  while (sig && (!sig.classList.contains('tarjeta-diseno') || (arrastre && sig.dataset.nombre === arrastre.nombre))) sig = sig.nextElementSibling;
  return { antesDe: sig && sig.classList.contains('tarjeta-diseno') ? sig.dataset.nombre : null, t: mejor.t, lado: 'despues' };
}
function marcarDestino(cont, x, y) {
  limpiarMarcas();
  const d = destino(cont, x, y);
  if (d.t) d.t.classList.add(d.lado === 'antes' ? 'soltar-antes' : 'soltar-despues');
  else cont.closest('.gal-grupo').classList.add('soltar-dentro');
}

function listaDe(idGrupo) {
  if (!idGrupo) return orden.sueltos;
  const g = orden.grupos.find((x) => x.id === idGrupo);
  return g ? g.disenos : orden.sueltos;
}
function moverDiseno(nombre, idGrupo, antesDe) {
  for (const l of [orden.sueltos, ...orden.grupos.map((g) => g.disenos)]) { const i = l.indexOf(nombre); if (i >= 0) l.splice(i, 1); }
  const lista = listaDe(idGrupo);
  const i = antesDe ? lista.indexOf(antesDe) : -1;
  if (i >= 0) lista.splice(i, 0, nombre); else lista.push(nombre);
  guardarOrden();
  pintarGaleria();
}
function moverGrupo(id, junto, despues) {
  const i = orden.grupos.findIndex((g) => g.id === id);
  if (i < 0) return;
  const [g] = orden.grupos.splice(i, 1);
  let j = orden.grupos.findIndex((x) => x.id === junto);
  if (j < 0) j = orden.grupos.length; else if (despues) j++;
  orden.grupos.splice(j, 0, g);
  guardarOrden();
  pintarGaleria();
}
async function nuevoGrupo() {
  const nombre = await C.preguntar('Nombre del grupo nuevo (por ejemplo: Relojes, Métricas, Música)', 'Grupo nuevo', (v) => (v.trim() ? '' : 'Escribe un nombre'));
  if (!nombre) return;
  let k = orden.grupos.length + 1;
  while (orden.grupos.some((g) => g.id === 'g' + k)) k++;
  orden.grupos.push({ id: 'g' + k, nombre: nombre.slice(0, 40), plegado: false, disenos: [] });
  await guardarOrden();
  pintarGaleria();
  C.aviso('Grupo «' + nombre + '» creado: arrastra diseños a él');
}
async function renombrarGrupo(g) {
  const nombre = await C.preguntar('Nombre del grupo', g.nombre, (v) => (v.trim() ? '' : 'Escribe un nombre'));
  if (!nombre || nombre === g.nombre) return;
  g.nombre = nombre.slice(0, 40);
  await guardarOrden();
  pintarGaleria();
}
async function quitarGrupo(g) {
  const ok = !g.disenos.length || await C.confirmar(`¿Quitar el grupo «${g.nombre}»? Sus ${g.disenos.length} diseños pasan a «Sin grupo»; no se borra ninguno.`, 'Quitar grupo', true);
  if (!ok) return;
  orden.grupos = orden.grupos.filter((x) => x !== g);
  orden.sueltos.push(...g.disenos);
  await guardarOrden();
  pintarGaleria();
}

function pintarGaleria() {
  const cont = C.$('tarjetas');
  if (!cont) return;
  cont.textContent = '';
  C.$('numDisenos').textContent = orden.sueltos.length + orden.grupos.reduce((t, g) => t + g.disenos.length, 0);
  for (const g of orden.grupos) cont.append(seccionGrupo(g, g.disenos));
  cont.append(seccionGrupo(null, orden.sueltos));
  pintarGaleriaMarcas();
}
function pintarGaleriaMarcas() {
  for (const t of document.querySelectorAll('.tarjeta-diseno, .tarjeta-mia')) {
    const n = t.dataset.nombre;
    const marcas = t.querySelector('.marcas');
    marcas.textContent = '';
    t.classList.toggle('actual', n === C.E.nombre);
    if (n === C.E.nombre) marcas.append(C.el('span', { class: 'marca-lcd' }, 'En ' + elegido().nombre));
    if (auto && auto.activo && esPrincipal()) {
      if (n === auto.predeterminado) marcas.append(C.el('span', { class: 'marca' }, 'Normal'));
      for (const r of auto.reglas) if (r.activo !== false && r.diseno === n) marcas.append(C.el('span', { class: 'marca' }, (TIPOS_REGLA[r.tipo] || {}).icono || '•'));
    }
  }
}
// Una a la vez (el motor las hace en cola) y se guardan en disco: la segunda vez son instantaneas
async function cargarMiniaturas() {
  for (const n of disenos) {
    if (C.vista() !== 'inicio') return;
    // ya en memoria (p. ej. la pidio un carrusel): igual se pone en la tarjeta si le falta
    if (miniaturas.has(n)) { ponerMiniatura(n, miniaturas.get(n)); continue; }
    await miniatura(n); // sin miniatura: la tarjeta se queda con el fondo de carga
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
    await recargarGaleria();
    C.aviso(`Importado como «${n}»`);
  } catch (e) { C.aviso('No pude importar: ' + e.message, true); }
}

async function usar(n) {
  if (n === C.E.nombre) return;
  if (!(await C.descartarCambios())) return;
  const d = elegido(), seguia = d.sigue;
  await C.cargarLista(n);
  await C.abrir(n, { manual: true });
  if (seguia) C.aviso(`${d.nombre} ahora tiene su propio diseño`);
  if (auto && auto.activo && !seguia) auto.predeterminado = n;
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
async function renombrar(n) {
  const nuevo = await C.renombrarDiseno(n);
  if (!nuevo) return;
  if (miniaturas.has(n)) { miniaturas.set(nuevo, miniaturas.get(n)); miniaturas.delete(n); }
  await mostrarInicio();
}
async function duplicar(n) {
  const nuevo = await window.zm.copiarDiseno(n);
  miniaturas.delete(nuevo);
  await recargarGaleria();
  C.aviso('Duplicado como «' + nuevo + '»' + (esPrincipal() ? '' : ', solo en ' + elegido().nombre));
}
async function borrar(n) {
  const ok = await C.confirmar(`¿Borrar el diseño «${n}»? Se mueve a disenos\\papelera, de donde puedes recuperarlo.`, 'Borrar', true);
  if (!ok) return;
  try {
    const lista = await window.zm.borrarDiseno(n);
    miniaturas.delete(n);
    disenos = lista;
    await cargarOrden();
    if (n === C.E.nombre) { C.marcarSucio(false); const { ultimoDiseno } = await window.zm.info(); await C.cargarLista(ultimoDiseno); await C.abrir(ultimoDiseno); }
    if (auto) {
      auto.reglas = auto.reglas.filter((r) => r.diseno !== n);
      if (auto.predeterminado === n) auto.predeterminado = principal().diseno === n ? lista[0] : principal().diseno;
      await window.zm.guardarAuto(auto);
    }
    pintar();
    C.aviso('Borrado: ' + n);
  } catch (e) { C.aviso(C.limpiarError(e), true); }
}
