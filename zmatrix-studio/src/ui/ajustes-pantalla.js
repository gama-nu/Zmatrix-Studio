/*
 * Ajustes de "Pantalla y avisos": transicion al cambiar de diseno, alertas, resumen de partida,
 * modo noche, apagado de la pantalla y clima. Trabajan sobre el borrador de Ajustes (se guardan con
 * «Guardar ajustes»).
 */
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

/*
 * C: contexto de la app; b: borrador; seccion/interruptor: ayudantes de ajustes.js;
 * disenos: lista de nombres; repintar(): vuelve a pintar Ajustes
 */
export function seccionesPantalla({ C, b, seccion, interruptor, disenos, repintar }) {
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
  const sTrans = seccion('Transición al cambiar de diseño', 'Al cambiar por una regla automática, la bandeja o la galería. Los carruseles tienen la suya (en Inicio).',
    fila(etq('Efecto', 'ajTrans'), sel('ajTrans', TRANS, b.transicion.tipo, (v) => { b.transicion.tipo = v; }, 'Efecto de transición'),
      etq('Duración (ms)', 'ajTransMs'), num('ajTransMs', b.transicion.ms, 150, 4000, 50, (v) => { b.transicion.ms = v; }, 'Duración en milisegundos'),
      el('button', { class: 'control', type: 'button', onclick: () => { window.zm.probarTransicion(b.transicion); C.aviso('Mira el LCD'); } }, '▶ Probar')));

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
  const sAlertas = seccion('Alertas', 'Si un dato pasa su límite, el LCD cambia al diseño de alerta (aunque haya un carrusel o una regla). Vuelve solo cuando baja unos grados.',
    interruptor('ajAlertas', 'Activar alertas', '', b.alertas.activo, (v) => { b.alertas.activo = v; }),
    reglas,
    el('div', { class: 'fila-botones' }, el('button', { class: 'control', type: 'button', onclick: () => { b.alertas.reglas.push({ metrica: 'cpuTemp', mayorQue: 90, activo: true }); pintarReglas(); } }, '+ Agregar límite')),
    fila(etq('Diseño de alerta', 'ajAlDis'), sel('ajAlDis', conDiseno(b.alertas.diseno), b.alertas.diseno, (v) => { b.alertas.diseno = v; }, 'Diseño de alerta'),
      etq('Margen para volver', 'ajAlMar'), num('ajAlMar', b.alertas.margen, 0, 30, 1, (v) => { b.alertas.margen = v; }, 'Margen')));

  // Resumen
  const sResumen = seccion('Al terminar de jugar', 'Muestra unos segundos el resumen de la partida: FPS promedio y mínimo, temperaturas máximas y duración.',
    interruptor('ajResumen', 'Mostrar resumen de la partida', '', b.resumen.activo, (v) => { b.resumen.activo = v; }),
    fila(etq('Diseño', 'ajResDis'), sel('ajResDis', conDiseno(b.resumen.diseno), b.resumen.diseno, (v) => { b.resumen.diseno = v; }, 'Diseño de resumen'),
      etq('Segundos', 'ajResSeg'), num('ajResSeg', b.resumen.segundos, 5, 300, 5, (v) => { b.resumen.segundos = v; }, 'Segundos')));

  // Noche y apagado
  const sNoche = seccion('Modo noche y apagado', 'El brillo baja en el horario elegido. La pantalla se pone en negro (brillo 0) al bloquear la PC o tras un rato sin usarla; mientras juegas o suena música no se apaga.',
    interruptor('ajNoche', 'Modo noche', '', b.noche.activo, (v) => { b.noche.activo = v; }),
    fila(etq('De', 'ajNocheDe'), hora('ajNocheDe', b.noche.desde, (v) => { b.noche.desde = v; }, 'Desde'), etq('a', 'ajNocheA'), hora('ajNocheA', b.noche.hasta, (v) => { b.noche.hasta = v; }, 'Hasta'),
      etq('Brillo (%)', 'ajNocheBr'), num('ajNocheBr', b.noche.brillo, 0, 100, 5, (v) => { b.noche.brillo = v; }, 'Brillo en modo noche')),
    interruptor('ajApBloq', 'Apagar la pantalla al bloquear la PC', 'Windows + L o al suspender la sesión', b.apagado.bloqueo, (v) => { b.apagado.bloqueo = v; }),
    fila(etq('Apagar tras inactividad', 'ajApIna'), sel('ajApIna', [[0, 'Nunca'], [5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora']], b.apagado.inactivoMin, (v) => { b.apagado.inactivoMin = Number(v); }, 'Apagar tras inactividad')));

  // Clima
  const resultados = el('div', { class: 'resultados-clima' });
  const buscar = el('input', { class: 'control', id: 'ajCiudad', placeholder: 'Ciudad (p. ej. Monterrey)', 'aria-label': 'Buscar ciudad' });
  const hacerBusqueda = async () => {
    resultados.textContent = 'Buscando…';
    try {
      const r = await window.zm.buscarCiudad(buscar.value);
      resultados.textContent = '';
      if (!r.length) { resultados.textContent = 'No encontré esa ciudad'; return; }
      for (const c of r) resultados.append(el('button', { class: 'control', type: 'button', onclick: () => { b.clima = c; repintar(); C.aviso('Ciudad elegida: ' + c.nombre + ' (guarda los ajustes)'); } }, c.nombre));
    } catch (e) { resultados.textContent = 'No pude buscar: ' + e.message; }
  };
  buscar.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); hacerBusqueda(); } };
  const sClima = seccion('Clima', 'Para los elementos de clima (Agregar → Clima) y los datos «Clima». Se consulta cada 15 minutos en Open-Meteo (gratis, sin cuenta).',
    el('p', { class: 'mono', id: 'ajCiudadActual' }, b.clima && b.clima.nombre ? '📍 ' + b.clima.nombre : 'Sin ciudad elegida'),
    fila(buscar, el('button', { class: 'control', type: 'button', onclick: hacerBusqueda }, 'Buscar'),
      b.clima ? el('button', { class: 'control', type: 'button', onclick: () => { b.clima = null; repintar(); } }, 'Quitar') : null),
    resultados);

  return [sTrans, sAlertas, sResumen, sNoche, sClima];
}
