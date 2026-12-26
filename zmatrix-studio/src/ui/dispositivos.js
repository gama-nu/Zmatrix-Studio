/*
 * Dispositivos: el LCD y los navegadores que se han conectado (telefonos, tablets, teles).
 *   - Menu de arriba: elegir cual se configura en Inicio y Editor, y «Enviar a todos»
 *   - Lista en Ajustes: nombre, principal, calidad y olvidar
 * El estado lo manda el proceso principal (evento 'dispositivos'); ver dispositivos.js de src.
 */
let C = null;
let e = { elegido: 'lcd', principal: 'lcd', lista: [], webActiva: false };

export const elegido = () => e.lista.find((d) => d.id === e.elegido) || { id: 'lcd', nombre: 'LCD', esLcd: true, sigue: false };
export const principal = () => e.lista.find((d) => d.id === e.principal) || elegido();
export const lista = () => e.lista;
export const otrosDispositivos = () => e.lista.filter((d) => d.id !== e.elegido);
// Una accion sobre los disenos del elegido que no cambia lo que se ve; deja el estado al dia
export async function conEstado(f) { try { recibir(await f()); return true; } catch (err) { C.aviso(C.limpiarError(err), true); return false; } }
export const esPrincipal = () => e.elegido === e.principal;

export function iniciarDispositivos(ctx, estado) {
  C = ctx;
  e = estado;
  const boton = C.$('pildora'), menu = C.$('menuDisp');
  const cerrar = () => { menu.hidden = true; boton.setAttribute('aria-expanded', 'false'); };
  boton.onclick = (ev) => {
    ev.stopPropagation();
    if (!menu.hidden) { cerrar(); return; }
    pintarMenu(cerrar);
    menu.hidden = false; boton.setAttribute('aria-expanded', 'true');
    (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
  };
  document.addEventListener('click', (ev) => { if (!menu.hidden && !menu.contains(ev.target)) cerrar(); });
  menu.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { cerrar(); boton.focus(); ev.stopPropagation(); return; }
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    ev.preventDefault();
    const l = [...menu.querySelectorAll('button')], i = l.indexOf(document.activeElement);
    l[(i + (ev.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
  });
  window.zm.on('dispositivos', recibir);
  pintarPildora();
}

function recibir(nuevo) {
  // el nombre del diseno no cuenta: de eso avisa abrir(). Rehacer Inicio pierde lo que se este editando en las reglas
  const forma = () => { const d = elegido(); return JSON.stringify([d.id, d.nombre, d.sigue, d.version, e.orientacion, d.formas, principal().id, principal().nombre]); };
  const mios = () => JSON.stringify([e.elegido, elegido().disenos]);
  const nombres = () => JSON.stringify(e.lista.map((d) => [d.id, d.nombre, d.sigue]));
  const antes = forma(), miosAntes = mios(), nombresAntes = nombres(), principalAntes = e.principal;
  e = nuevo;
  pintarPildora();
  pintarLista();
  if (!C.$('menuDisp').hidden) pintarMenu();
  pintarForma();
  pintarSinCiudad();
  if (forma() !== antes) C.alCambiarDispositivo(); else if (mios() !== miosAntes) C.alCambiarMisDisenos();
  if (e.principal !== principalAntes || nombres() !== nombresAntes) C.alCambiarLista(e.principal !== principalAntes);
}

/* ---------- textos ---------- */
function hace(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}
// Estado de un dispositivo: { txt, clase } (clase: color del punto; '' = verde)
export function estadoDe(d) {
  if (d.esLcd) { const t = C.textoEstado(); return { txt: t.txt, clase: t.clase === 'ok' ? '' : t.clase }; }
  if (d.conectado) return { txt: 'conectado', clase: '' };
  if (!e.webActiva) return { txt: 'pantallas web apagadas', clase: 'gris' };
  return { txt: 'sin conexión' + (d.visto ? ` · visto ${hace(d.visto)}` : ''), clase: 'gris' };
}
const queMuestra = (d) => (d.id === e.principal ? `Principal · ${d.diseno}` : d.sigue ? 'Igual que el principal' + (d.version ? ' (adaptado)' : '') : `Diseño propio · ${d.diseno}`);
const punto = (d) => C.el('span', { class: 'punto ' + estadoDe(d).clase });
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- menu de arriba ---------- */
export function pintarPildora() {
  if (!C) return;
  const d = elegido(), est = estadoDe(d), otros = e.lista.filter((x) => x.conectado && x.id !== d.id).length;
  C.$('estadoTxt').textContent = `${d.nombre} · ${est.txt}`;
  C.$('punto').className = 'punto ' + est.clase;
  C.$('masDisp').textContent = otros ? '+' + otros : '';
  C.$('masDisp').hidden = !otros;
  // al pasar el raton: a quien se esta enviando
  const l = e.lista.filter((x) => x.conectado);
  const lista = C.$('hoverDisp');
  lista.textContent = '';
  lista.append(C.el('span', { class: 'tenue' }, l.length ? 'Enviando a:' : 'Ningún dispositivo conectado'), ...l.map((x) => C.el('span', { class: 'hover-fila' }, punto(x), C.el('span', {}, x.nombre), C.el('span', { class: 'tenue' }, x.diseno))));
  C.$('btnLcd').hidden = !d.esLcd;
}

function pintarMenu(cerrar = () => { C.$('menuDisp').hidden = true; }) {
  const menu = C.$('menuDisp'), conFoco = menu.contains(document.activeElement) ? document.activeElement.dataset.clave : null;
  const fila = (d) => C.el('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(d.id === e.elegido), 'data-clave': d.id, class: 'disp-op', onclick: () => { cerrar(); elegir(d.id); } },
    punto(d), C.el('span', { class: 'disp-txt' }, C.el('strong', {}, d.nombre), C.el('span', { class: 'tenue' }, queMuestra(d)), C.el('span', { class: 'tenue' }, mayuscula(estadoDe(d).txt))));
  const accion = (clave, titulo, desc, f) => C.el('button', { type: 'button', role: 'menuitem', 'data-clave': clave, onclick: () => { cerrar(); f(); } }, C.el('span', { class: 'disp-txt' }, C.el('strong', {}, titulo), desc ? C.el('span', { class: 'tenue' }, desc) : null));
  menu.textContent = '';
  menu.append(C.el('span', { class: 'menu-titulo tenue' }, 'Inicio y Editor configuran:'), ...e.lista.map(fila), C.el('hr'));
  if (e.lista.length > 1) menu.append(accion('todos', 'Enviar a todos', `Todos muestran lo mismo que ${principal().nombre}`, enviarATodos));
  menu.append(accion('admin', e.lista.length > 1 ? 'Administrar dispositivos' : 'Agregar un dispositivo', e.lista.length > 1 ? 'Nombre, principal y calidad' : 'Un teléfono, tablet o tele de tu red', administrar));
  if (conFoco) { const b = [...menu.querySelectorAll('button')].find((x) => x.dataset.clave === conFoco); if (b) b.focus(); }
}
function administrar() {
  C.mostrarVista('ajustes');
  setTimeout(() => { const s = C.$(e.webActiva ? 'secDispositivos' : 'webActiva'); if (s) s.scrollIntoView({ block: 'center' }); }, 400);
}

/* ---------- acciones ---------- */
// Lo que cambia que diseno se ve: pregunta por los cambios sin guardar, lo hace y vuelve a abrir el que toque
async function hacer(f) {
  if (!(await C.descartarCambios())) return false;
  C.marcarSucio(false);
  try {
    recibir(await f());
    await C.cargarLista(e.nombre);
    await C.abrir(e.nombre);
    return true;
  } catch (err) { C.aviso(C.limpiarError(err), true); return false; }
}
export async function elegir(id) {
  if (id === e.elegido) return true;
  document.body.classList.add('esperando-previa'); // la vista previa que queda es del otro dispositivo
  const bien = await hacer(() => window.zm.elegirDispositivo(id));
  if (!bien) document.body.classList.remove('esperando-previa');
  return bien;
}
export const seguir = (id) => hacer(() => window.zm.accionDispositivo('seguir', id));
export const propio = (id) => hacer(() => window.zm.accionDispositivo('propio', id));
export async function original(id) {
  if (!(await C.confirmar('¿Usar el diseño original en este dispositivo? Lo que adaptaste aquí, en vertical y en horizontal, se mueve a disenos\\papelera.', 'Usar el original', true))) return;
  await hacer(() => window.zm.accionDispositivo('original', id));
}
async function enviarATodos() {
  if (await hacer(() => window.zm.accionDispositivo('todos'))) C.aviso(`Todos muestran lo mismo que ${principal().nombre}. Los diseños propios quedan guardados.`);
}

/* ---------- la forma de la pantalla: vertical u horizontal ---------- */
const NOMBRE_O = { vertical: 'Vertical', horizontal: 'Horizontal' };
// Cambia lo que se ve y se edita; lo que muestra el dispositivo depende de como lo tengan puesto
export function segmentosOrientacion() {
  const d = elegido();
  if (d.esLcd) return null;
  return C.el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Orientación que se ve y se edita' }, ...['vertical', 'horizontal'].map((o) => C.el('button', {
    type: 'button', 'data-orientacion': o, 'aria-pressed': String(o === e.orientacion), title: `${NOMBRE_O[o]}: ${(d.medidas || {})[o]} píxeles`, onclick: () => ponerOrientacion(o) }, NOMBRE_O[o])));
}
async function ponerOrientacion(o) {
  if (o === e.orientacion) return;
  document.body.classList.add('esperando-previa');
  if (!(await hacer(() => window.zm.ponerOrientacion(o)))) document.body.classList.remove('esperando-previa');
}
async function ponerForma(modo) {
  if (elegido().formas[e.orientacion] === 'propia'
    && !(await C.confirmar(`Lo que acomodaste a mano en ${e.orientacion} se cambia por ${modo === 'auto' ? 'un ajuste nuevo del diseño original' : 'el diseño original, entero y centrado'}. Tu versión se mueve a disenos\\papelera.`, modo === 'auto' ? 'Reajustar' : 'Entero y centrado', true))) return;
  if (await hacer(() => window.zm.ponerForma(modo))) C.aviso(modo === 'auto' ? 'Reajustado a la pantalla. Seguirá los cambios del diseño original.' : 'Entero y centrado, sin mover nada.');
}
const ESTADO_FORMA = {
  auto: ['Ajuste automático', 'Se genera del diseño original y sigue sus cambios. Si mueves algo y guardas, esta orientación pasa a ser tuya.'],
  entero: ['Entero y centrado', 'El diseño original tal cual, sin reacomodar. Sigue sus cambios.'],
  propia: ['Editado por ti', 'Esta orientación ya no cambia sola aunque cambies el diseño original.'],
};
// Barra encima del lienzo, solo con los navegadores
export function pintarForma() {
  const b = C && C.$('barraForma');
  if (!b) return;
  const d = elegido(), modo = d.formas && d.formas[e.orientacion];
  b.hidden = !modo;
  const firma = JSON.stringify([d.id, e.orientacion, modo, d.medidas]);
  if (!modo || b.dataset.firma === firma) return;
  b.dataset.firma = firma;
  b.textContent = '';
  const boton = (m, txt, title) => C.el('button', { type: 'button', class: 'control', 'data-forma': m, title, onclick: () => ponerForma(m) }, txt);
  b.append(segmentosOrientacion(), C.el('span', { class: 'chip estado-forma' + (modo === 'propia' ? ' ok' : ''), title: ESTADO_FORMA[modo][1] }, ESTADO_FORMA[modo][0]));
  if (modo !== 'auto') b.append(boton('auto', 'Reajustar', 'Volver a acomodar solo el diseño original en esta pantalla'));
  if (modo !== 'entero') b.append(boton('entero', 'Entero y centrado', 'Mostrar el diseño original tal cual, al centro'));
}

/* ---------- lista en Ajustes ---------- */
export function seccionDispositivos(seccion) {
  const s = seccion('Dispositivos', 'El principal manda: los que están en «Igual que el principal» muestran lo mismo, con sus reglas y carruseles.', C.el('div', { class: 'disp-lista', id: 'listaDisp' }));
  s.id = 'secDispositivos';
  setTimeout(() => pintarLista(true));
  return s;
}
const CALIDADES = [['auto', 'Automática (recomendada)'], ['ligera', 'Ligera: sin brillos al animar'], ['normal', 'Completa siempre'], ['pc', 'Dibujar en la PC (usa más CPU)']];
let pintada = '';
function pintarLista(forzar) {
  const cont = C.$('listaDisp');
  if (!cont || (!forzar && cont.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName))) return; // no quitarle el campo a quien escribe
  const forma = JSON.stringify([e.lista, e.principal, e.webActiva, e.lista.map((d) => estadoDe(d).txt)]);
  if (!forzar && forma === pintada) return;
  pintada = forma;
  cont.textContent = '';
  for (const d of e.lista) cont.append(tarjeta(d));
  if (e.lista.length < 2) cont.append(C.el('p', { class: 'nota' }, 'Los teléfonos, tablets y teles aparecen aquí la primera vez que abren la dirección de «Pantallas web», y se quedan guardados.'));
}
// Un aparato que entro dos veces: se juntan en el que se elija
function menuUnir(d, otros) {
  const sel = C.el('select', { class: 'control', 'data-hacer': 'unir', 'aria-label': `${d.nombre} es el mismo que otro dispositivo` },
    C.el('option', { value: '' }, 'Elegir…'), otros.map((x) => C.el('option', { value: x.id }, x.nombre)));
  sel.onchange = async () => {
    const x = otros.find((o) => o.id === sel.value);
    sel.blur();
    if (!x) return;
    if (await C.confirmar(`«${d.nombre}» y «${x.nombre}» quedan como un solo dispositivo, con el nombre, la calidad y los diseños de «${x.nombre}». Los diseños que solo tenía «${d.nombre}» se le agregan. No se puede deshacer.`, 'Unir')
      && await hacer(() => window.zm.unirDispositivos(d.id, x.id))) C.aviso(`Listo: ahora es «${x.nombre}».`);
    else sel.value = '';
  };
  return C.el('label', { class: 'campo', title: 'Si el mismo aparato aparece dos veces, aquí los unes' }, C.el('span', {}, 'Es el mismo que'), sel);
}
function tarjeta(d) {
  const el = C.el, esP = d.id === e.principal;
  const editar = async (cambio) => { try { recibir(await window.zm.editarDispositivo(d.id, cambio)); } catch (err) { C.aviso(C.limpiarError(err), true); } };
  const nombre = el('input', { class: 'control disp-nombre', value: d.nombre, maxlength: 40, 'aria-label': 'Nombre de ' + d.nombre, title: 'Escribe para cambiar el nombre' });
  nombre.onchange = () => { if (nombre.value.trim()) editar({ nombre: nombre.value }); else nombre.value = d.nombre; };
  nombre.onkeydown = (ev) => { if (ev.key === 'Enter') nombre.blur(); };
  const detalle = [d.modelo && d.modelo !== d.nombre ? d.modelo : null, d.pantalla || (d.esLcd ? '480×480' : null), d.conectado && d.fps ? `${d.fps} fps` : null, d.conectado && d.ligero ? 'modo ligero' : null].filter(Boolean).join(' · ');
  const t = el('div', { class: 'disp-tarjeta', 'data-id': d.id },
    el('div', { class: 'disp-cab' }, punto(d), nombre,
      esP ? el('span', { class: 'chip ok' }, 'Principal') : el('button', { class: 'control', type: 'button', 'data-hacer': 'principal', onclick: () => hacer(() => window.zm.accionDispositivo('principal', d.id)) }, 'Hacer principal'),
      esP || d.esLcd ? null : el('button', { class: 'icono peligro', type: 'button', 'data-hacer': 'olvidar', title: 'Olvidar este dispositivo', 'aria-label': 'Olvidar ' + d.nombre, onclick: async () => {
        if (await C.confirmar(`¿Olvidar «${d.nombre}»? Se borra su nombre y su calidad, y sus diseños propios pasan a disenos\\papelera. Si se vuelve a conectar, entra como nuevo.`, 'Olvidar', true)) hacer(() => window.zm.accionDispositivo('olvidar', d.id));
      } }, '✕')),
    el('span', { class: 'tenue' }, mayuscula(estadoDe(d).txt) + (detalle ? ' · ' + detalle : '')),
    esP ? null : el('span', { class: 'tenue' }, queMuestra(d)));
  if (!d.esLcd) {
    const sel = el('select', { class: 'control', 'aria-label': 'Calidad en ' + d.nombre }, CALIDADES.map(([v, txt]) => el('option', { value: v, selected: v === d.calidad }, txt)));
    sel.onchange = async () => {
      const v = sel.value;
      sel.blur();
      if (v === 'pc' && !(await C.confirmar(`Con esta opción la PC dibuja el diseño y manda las imágenes a «${d.nombre}». Consumirá más CPU mientras esté conectado. Úsala solo si ese dispositivo no puede con la animación.`, 'Dibujar en la PC'))) { sel.value = d.calidad; return; }
      editar({ calidad: v });
    };
    t.append(el('label', { class: 'campo' }, el('span', {}, 'Calidad'), sel));
    const otros = e.lista.filter((x) => !x.esLcd && x.id !== d.id).sort((a, b) => (b.modelo === d.modelo) - (a.modelo === d.modelo));
    if (otros.length) t.append(menuUnir(d, otros));
    if (d.falta.length) t.append(el('p', { class: 'nota' }, 'Partes de su diseño que aún no se ven en la web: ' + d.falta.join(', ') + '.'));
  }
  const clima = notaClima(d);
  if (clima) t.append(clima);
  return t;
}
// Su diseno usa el clima, pero nadie ha elegido la ciudad
function notaClima(d) {
  if (!d.sinCiudad) return null;
  return C.el('div', { class: 'sin-ciudad' }, C.el('p', { class: 'nota' }, 'Este diseño muestra el clima y falta elegir tu ciudad.'), C.el('button', { class: 'control', type: 'button', onclick: irACiudad }, 'Elegir ciudad'));
}
async function irACiudad() {
  if (C.vista() !== 'ajustes') C.mostrarVista('ajustes');
  for (let i = 0; i < 40 && !C.$('ajCiudad'); i++) await new Promise((r) => setTimeout(r, 50));
  const x = C.$('ajCiudad');
  if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); }
}
// El aviso de Inicio, para el dispositivo elegido
export function pintarSinCiudad() {
  const caja = C.$('ahoraClima');
  if (caja) caja.replaceChildren(...[notaClima(elegido())].filter(Boolean));
}
