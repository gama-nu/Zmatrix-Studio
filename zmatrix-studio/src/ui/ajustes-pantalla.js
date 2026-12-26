/*
 * Ajustes de "Pantalla y avisos": transicion al cambiar de diseno, alertas, resumen de partida,
 * modo noche, apagado de la pantalla y clima. Trabajan sobre el borrador de Ajustes (se guardan con
 * «Guardar ajustes»). Salvo el clima, cada dispositivo puede tener los suyos o los del principal.
 */
import { elegido, principal, lista, elegir } from './dispositivos.js';
const TRANS = [['ninguna', 'Sin transición'], ['disolver', 'Disolver'], ['desvanecer', 'Desvanecer (a negro)'], ['deslizar', 'Deslizar ←'],
  ['deslizarArriba', 'Deslizar ↑'], ['empujar', 'Empujar'], ['zoom', 'Zoom'], ['rotar', 'Rotar'], ['voltear', 'Voltear'],
  ['barrido', 'Barrido'], ['circulo', 'Círculo'], ['persiana', 'Persiana']];
const METRICAS_ALERTA = [['cpuTemp', 'Temperatura CPU (°C)'], ['gpuTemp', 'Temperatura GPU (°C)'], ['cpuUsage', 'Uso de CPU (%)'], ['gpuUsage', 'Uso de GPU (%)'],
  ['ramUsage', 'Uso de RAM (%)'], ['vramUsage', 'Uso de VRAM (%)'], ['cpuPower', 'Potencia CPU (W)'], ['gpuPower', 'Potencia GPU (W)'], ['pumpFan', 'Bomba (RPM)']];

export const DEFECTOS = {
  transicion: { tipo: 'disolver', ms: 700 },
  alertas: { activo: false, diseno: 'alerta-temperatura', margen: 3, reglas: [{ metrica: 'cpuTemp', mayorQue: 90, activo: true }, { metrica: 'gpuTemp', mayorQue: 85, activo: true }] },
  resumen: { activo: false, diseno: 'resumen-partida', segundos: 20 },
  noche: { activo: false, desde: '23:00', hasta: '07:00', brillo: 20 },
  apagado: { bloqueo: false, inactivoMin: 0 },
};

export function completarBorrador(b) {
  for (const [k, v] of Object.entries(DEFECTOS)) b[k] = { ...JSON.parse(JSON.stringify(v)), ...(b[k] || {}) };
  if (!Array.isArray(b.alertas.reglas)) b.alertas.reglas = [];
}

/* ---------- «Cambio automático y avisos»: se elige el dispositivo y cada tarjeta puede ser suya o igual que la del principal ---------- */
let enCual = null; // id del dispositivo que se configura
export function empezarCambio() { enCual = null; }
export function pintarCambio(ctx) {
  const { C, borrador } = ctx, el = C.el, cont = C.$('secCambio');
  if (!cont || (cont.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return; // no quitarle el campo a quien escribe
  const todos = lista(), p = principal(), d = todos.find((x) => x.id === enCual) || elegido();
  const suyos = d.id === p.id ? null : borrador.propios[d.id] || (borrador.propios[d.id] = {});
  enCual = d.id;
  const otra = () => pintarCambio(ctx);
  const sel = el('select', { class: 'control', id: 'ajCual' }, todos.map((x) => el('option', { value: x.id, selected: x.id === d.id }, x.nombre + (x.id === p.id ? ' (principal)' : ''))));
  sel.onchange = async () => {
    enCual = sel.value;
    try { ctx.disenos = await window.zm.listarDisenos(enCual); } catch (_) {}
    otra();
    C.$('ajCual').focus();
  };
  // claves: los ajustes que van juntos en esa tarjeta
  const seccion = (claves) => (titulo, nota, ...hijos) => {
    if (!suyos) return ctx.seccion(titulo, nota, ...hijos);
    const propio = claves.some((k) => suyos[k]);
    const poner = (si) => { for (const k of claves) if (si) suyos[k] = JSON.parse(JSON.stringify(borrador[k])); else delete suyos[k]; otra(); };
    const boton = (si, txt) => el('button', { type: 'button', 'aria-pressed': String(propio === si), 'data-propio': claves[0] + (si ? '-si' : '-no'), onclick: () => { if (propio !== si) { poner(si); C.$('secCambio').querySelector(`[data-propio="${claves[0]}-${si ? 'si' : 'no'}"]`).focus(); } } }, txt);
    return ctx.seccion(titulo, nota, el('div', { class: 'segmentos', role: 'group', 'aria-label': titulo + ' en ' + d.nombre }, boton(false, 'Igual que el principal'), boton(true, 'Propio')),
      el('fieldset', { class: 'grupo-ajuste', disabled: !propio }, ...hijos));
  };
  cont.textContent = '';
  cont.append(
    el('div', { class: 'cambio-cab' }, el('h2', {}, 'Cambio automático y avisos'),
      todos.length > 1 ? el('label', { class: 'campo', for: 'ajCual' }, el('span', {}, 'Dispositivo'), sel) : null),
    todos.length > 1 ? el('p', { class: 'nota' }, suyos ? `Lo que esté en «Igual que el principal» usa los ajustes de ${p.nombre}, aunque ${d.nombre} tenga su propio diseño.` : `Los demás dispositivos usan estos ajustes, salvo los que tengan los suyos.`) : null,
    el('div', { class: 'cambio-rejilla' }, ...seccionesPantalla({ ...ctx, d, b: { ...borrador, ...(suyos || {}) }, seccion }), reglasDe(C, d, p)));
}
// Las reglas y los carruseles se configuran en Inicio, con ese dispositivo elegido
function reglasDe(C, d, p) {
  const el = C.el;
  return el('section', { class: 'tarjeta ajuste' }, el('h2', {}, 'Reglas y carruseles'),
    el('p', { class: 'nota' }, d.id === p.id ? 'Al jugar, con música, por horario o varios diseños que se turnan. Se configuran en Inicio.'
      : d.sigue ? `${d.nombre} muestra lo mismo que ${p.nombre}, así que usa sus reglas y carruseles. Para que tenga los suyos, ponlo en «Diseño propio» en Inicio.` : `${d.nombre} tiene su propio diseño, con sus propias reglas y carruseles. Se configuran en Inicio.`),
    el('div', { class: 'fila-botones' }, el('button', { class: 'control', type: 'button', id: 'ajIrReglas', onclick: async () => { if (await elegir(d.id)) C.mostrarVista('inicio'); } }, `Abrir Inicio de ${d.nombre}`)));
}

/*
 * C: contexto de la app; d: dispositivo; b: sus ajustes en el borrador; seccion(claves) e interruptor: para armar cada tarjeta;
 * disenos: lista de nombres
 */
function seccionesPantalla({ C, d, b, seccion, interruptor, disenos }) {
  const el = C.el;
  const sel = (id, opciones, valor, alCambiar, etq) => {
    const s = el('select', { class: 'control', id, 'aria-label': etq }, opciones.map(([v, t]) => el('option', { value: String(v), selected: String(v) === String(valor) }, t)));
    s.onchange = () => alCambiar(s.value);
    return s;
  };
  const num = (id, valor, min, max, paso, alCambiar, etq) => {
    const i = el('input', { class: 'control', id, type: 'number', min: String(min), max: String(max), step: String(paso), value: String(valor), 'aria-label': etq, style: 'width:90px' });
    i.onchange = () => { const v = Math.max(min, Math.min(max, Number(i.value) || 0)); i.value = String(v); alCambiar(v); };
    return i;
  };
  const hora = (id, valor, alCambiar, etq) => { const i = el('input', { class: 'control', id, type: 'time', value: valor, 'aria-label': etq }); i.onchange = () => alCambiar(i.value); return i; };
  const fila = (...h) => el('div', { class: 'fila-ajuste' }, ...h);
  const etq = (t, para) => el('label', { for: para, class: 'tenue' }, t);
  const listaDisenos = disenos.map((n) => [n, n]);
  const conDiseno = (valor) => (disenos.includes(valor) ? listaDisenos : [[valor, valor + ' (no existe)'], ...listaDisenos]);

  // Transicion
  const sTrans = seccion(['transicion'])('Transición al cambiar de diseño', 'Al cambiar por una regla automática, la bandeja o la galería. Los carruseles tienen la suya (en Inicio).',
    fila(etq('Efecto', 'ajTrans'), sel('ajTrans', TRANS, b.transicion.tipo, (v) => { b.transicion.tipo = v; }, 'Efecto de transición'),
      etq('Duración (ms)', 'ajTransMs'), num('ajTransMs', b.transicion.ms, 150, 4000, 50, (v) => { b.transicion.ms = v; }, 'Duración en milisegundos'),
      el('button', { class: 'control', type: 'button', onclick: () => probarTransicion(C, d, b.transicion) }, '▶ Probar')));

  // Alertas
  const reglas = el('div', { class: 'reglas-alerta' });
  const pintarReglas = () => {
    reglas.textContent = '';
    b.alertas.reglas.forEach((r, i) => {
      const chk = el('input', { type: 'checkbox', id: 'ajAlAct' + i, checked: r.activo !== false, 'aria-label': 'Regla activa' });
      chk.onchange = () => { r.activo = chk.checked; };
      reglas.append(fila(chk, sel('ajAlMet' + i, METRICAS_ALERTA, r.metrica, (v) => { r.metrica = v; }, 'Dato'), el('span', {}, 'mayor que'),
        num('ajAlLim' + i, r.mayorQue, 0, 10000, 1, (v) => { r.mayorQue = v; }, 'Límite'),
        el('button', { class: 'icono', type: 'button', title: 'Quitar', 'aria-label': 'Quitar regla', onclick: () => { b.alertas.reglas.splice(i, 1); pintarReglas(); } }, '✕')));
    });
  };
  pintarReglas();
  const sAlertas = seccion(['alertas'])('Alertas', 'Si un dato pasa su límite, la pantalla cambia al diseño de alerta (aunque haya un carrusel o una regla). Vuelve solo cuando baja unos grados.',
    interruptor('ajAlertas', 'Activar alertas', '', b.alertas.activo, (v) => { b.alertas.activo = v; }),
    reglas,
    el('div', { class: 'fila-botones' }, el('button', { class: 'control', type: 'button', onclick: () => { b.alertas.reglas.push({ metrica: 'cpuTemp', mayorQue: 90, activo: true }); pintarReglas(); } }, '+ Agregar límite')),
    fila(etq('Diseño de alerta', 'ajAlDis'), sel('ajAlDis', conDiseno(b.alertas.diseno), b.alertas.diseno, (v) => { b.alertas.diseno = v; }, 'Diseño de alerta'),
      etq('Margen para volver', 'ajAlMar'), num('ajAlMar', b.alertas.margen, 0, 30, 1, (v) => { b.alertas.margen = v; }, 'Margen')));

  // Resumen
  const sResumen = seccion(['resumen'])('Al terminar de jugar', 'Muestra unos segundos el resumen de la partida: FPS promedio y mínimo, temperaturas máximas y duración.',
    interruptor('ajResumen', 'Mostrar resumen de la partida', '', b.resumen.activo, (v) => { b.resumen.activo = v; }),
    fila(etq('Diseño', 'ajResDis'), sel('ajResDis', conDiseno(b.resumen.diseno), b.resumen.diseno, (v) => { b.resumen.diseno = v; }, 'Diseño de resumen'),
      etq('Segundos', 'ajResSeg'), num('ajResSeg', b.resumen.segundos, 5, 300, 5, (v) => { b.resumen.segundos = v; }, 'Segundos')));

  // Noche y apagado
  const sNoche = seccion(['noche', 'apagado'])('Modo noche y apagado', 'El brillo baja en el horario elegido. La pantalla se pone en negro (brillo 0) al bloquear la PC o tras un rato sin usarla; mientras juegas o suena música no se apaga.' + (d.esLcd ? '' : ' En un teléfono, tablet o tele la imagen se oscurece, pero su propia luz no se apaga (salvo en pantallas OLED).'),
    interruptor('ajNoche', 'Modo noche', '', b.noche.activo, (v) => { b.noche.activo = v; }),
    fila(etq('De', 'ajNocheDe'), hora('ajNocheDe', b.noche.desde, (v) => { b.noche.desde = v; }, 'Desde'), etq('a', 'ajNocheA'), hora('ajNocheA', b.noche.hasta, (v) => { b.noche.hasta = v; }, 'Hasta'),
      etq('Brillo (%)', 'ajNocheBr'), num('ajNocheBr', b.noche.brillo, 0, 100, 5, (v) => { b.noche.brillo = v; }, 'Brillo en modo noche')),
    interruptor('ajApBloq', 'Apagar la pantalla al bloquear la PC', 'Windows + L o al suspender la sesión', b.apagado.bloqueo, (v) => { b.apagado.bloqueo = v; }),
    fila(etq('Apagar tras inactividad', 'ajApIna'), sel('ajApIna', [[0, 'Nunca'], [5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora']], b.apagado.inactivoMin, (v) => { b.apagado.inactivoMin = Number(v); }, 'Apagar tras inactividad')));

  return [sTrans, sAlertas, sResumen, sNoche];
}
export async function probarTransicion(C, d, tr, disenos) {
  const r = await window.zm.probarTransicion(tr, disenos, d.id);
  C.aviso(r && r.conectado === false ? `${d.nombre} no está conectado: abre la página ahí para ver la transición` : `Mira ${d.nombre}`);
}

// Clima: el mismo para todos
export function seccionClima({ C, b, seccion, repintar }) {
  const el = C.el, fila = (...h) => el('div', { class: 'fila-ajuste' }, ...h);
  const resultados = el('div', { class: 'resultados-clima' });
  const buscar = el('input', { class: 'control', id: 'ajCiudad', placeholder: 'Ciudad (p. ej. Monterrey)', 'aria-label': 'Buscar ciudad' });
  // se guarda al elegirla, sin esperar a «Guardar ajustes»
  const poner = async (c) => {
    try { await window.zm.guardarAjustes({ clima: c }); } catch (e) { C.aviso('No pude guardar la ciudad: ' + C.limpiarError(e), true); return; }
    b.clima = c; repintar();
    C.aviso(c ? 'El clima ya es el de ' + c.nombre : 'Sin ciudad: los diseños no mostrarán el clima');
  };
  const hacerBusqueda = async () => {
    resultados.textContent = 'Buscando…';
    try {
      const r = await window.zm.buscarCiudad(buscar.value);
      resultados.textContent = '';
      if (!r.length) { resultados.textContent = 'No encontré esa ciudad'; return; }
      for (const c of r) resultados.append(el('button', { class: 'control', type: 'button', onclick: () => poner(c) }, c.nombre));
    } catch (e) { resultados.textContent = 'No pude buscar: ' + e.message; }
  };
  buscar.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); hacerBusqueda(); } };
  return seccion('Clima', 'Para los elementos de clima (Agregar → Clima) y los datos «Clima». Se consulta cada 15 minutos en Open-Meteo (gratis, sin cuenta).',
    el('p', { class: 'mono', id: 'ajCiudadActual' }, b.clima && b.clima.nombre ? '📍 ' + b.clima.nombre : 'Sin ciudad elegida: búscala aquí para que los diseños muestren el clima'),
    fila(buscar, el('button', { class: 'control', type: 'button', onclick: hacerBusqueda }, 'Buscar'),
      b.clima ? el('button', { class: 'control', type: 'button', onclick: () => poner(null) }, 'Quitar') : null),
    resultados);
}
