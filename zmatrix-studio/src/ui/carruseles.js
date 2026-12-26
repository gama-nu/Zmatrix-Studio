/*
 * Carruseles (pantalla Inicio): listas de disenos que rotan en el dispositivo elegido cada N segundos, con una
 * transicion entre ellos (deslizar, disolver, rotar...). Solo uno puede estar activo.
 * Prioridad: las alertas, el resumen de partida y las reglas automaticas (juego, musica, horario)
 * se muestran encima; al terminar, el carrusel sigue donde iba.
 */
import { elegido } from './dispositivos.js';
import { probarTransicion } from './ajustes-pantalla.js';
let C = null;
let estado = { activo: null, carruseles: [], transiciones: [] };
let obtenerDisenos = () => [];
let obtenerMiniatura = async () => null;

export function iniciarCarruseles(ctx, { disenos, miniatura }) {
  C = ctx;
  obtenerDisenos = disenos;
  obtenerMiniatura = miniatura;
  window.zm.on('carrusel:estado', (e) => { estado = { ...estado, ...e }; pintarCarruseles(); });
  window.zm.on('auto:estado', (e) => { const b = document.querySelector('.carrusel.activo .carrusel-ahora'); if (b) b.textContent = e && e.carrusel && e.carrusel.diseno ? 'Ahora: ' + e.carrusel.diseno : e && e.aviso ? 'En pausa: ' + (e.aviso === 'alerta' ? 'alerta' : 'resumen de partida') : e && e.regla != null ? 'En pausa: regla automática' : ''; });
}

export async function cargarCarruseles() {
  estado = await window.zm.leerCarruseles();
  pintarCarruseles();
}

const nombreTrans = (t) => (estado.transiciones.find(([k]) => k === t) || [t, t])[1];

export function seccionCarruseles() {
  return C.el('section', { class: 'tarjeta carruseles-sec', 'aria-labelledby': 'tCarruseles' },
    C.el('div', { class: 'tarjeta-cab' }, C.el('h2', { id: 'tCarruseles' }, 'Carruseles'),
      C.el('button', { class: 'control', id: 'btnNuevoCarrusel', onclick: () => editarCarrusel(null) }, '+ Nuevo carrusel')),
    C.el('p', { class: 'nota' }, 'Varios diseños que se turnan en la pantalla con una transición. Las alertas, el resumen de partida y las reglas automáticas se muestran encima; al terminar, el carrusel sigue.'),
    C.el('div', { class: 'carruseles', id: 'listaCarruseles' }));
}

export function pintarCarruseles() {
  const cont = C && C.$('listaCarruseles');
  if (!cont) return;
  cont.textContent = '';
  if (!estado.carruseles.length) { cont.append(C.el('p', { class: 'tenue' }, 'Aún no hay carruseles. Crea uno con «+ Nuevo carrusel».')); return; }
  for (const car of estado.carruseles) {
    const activo = estado.activo === car.id;
    const tira = C.el('div', { class: 'carrusel-tira' });
    car.disenos.slice(0, 6).forEach((n) => {
      const img = C.el('img', { alt: n, title: n });
      obtenerMiniatura(n).then((u) => { if (u) img.src = u; });
      tira.append(img);
    });
    if (car.disenos.length > 6) tira.append(C.el('span', { class: 'mas-tira' }, '+' + (car.disenos.length - 6)));
    cont.append(C.el('article', { class: 'carrusel' + (activo ? ' activo' : ''), 'data-id': car.id },
      C.el('div', { class: 'carrusel-cab' },
        C.el('strong', {}, car.nombre), activo ? C.el('span', { class: 'chip ok' }, 'Activo') : null),
      tira,
      C.el('div', { class: 'tenue carrusel-info' }, `${car.disenos.length} diseños · cada ${car.segundos} s · ${nombreTrans(car.transicion.tipo)}`),
      activo ? C.el('div', { class: 'tenue carrusel-ahora' }) : null,
      C.el('div', { class: 'fila-botones' },
        C.el('button', { class: activo ? 'control' : 'principal', onclick: () => activar(activo ? null : car.id) }, activo ? '■ Detener' : '▶ Activar'),
        C.el('button', { class: 'control', onclick: () => editarCarrusel(car) }, '✎ Editar'),
        C.el('button', { class: 'control peligro', onclick: () => borrar(car) }, '✕'))));
  }
}

async function activar(id) {
  estado = { ...estado, ...(await window.zm.activarCarrusel(id)) };
  pintarCarruseles();
  C.aviso(id ? 'Carrusel activo' : 'Carrusel detenido');
}
async function guardar(lista) {
  estado = { ...estado, ...(await window.zm.guardarCarruseles(lista)) };
  pintarCarruseles();
}
async function borrar(car) {
  if (!(await C.confirmar(`¿Borrar el carrusel «${car.nombre}»? Los diseños no se borran.`, 'Borrar'))) return;
  await guardar(estado.carruseles.filter((c) => c.id !== car.id));
}

// Ventana para crear o editar un carrusel
function editarCarrusel(original) {
  const car = original ? JSON.parse(JSON.stringify(original)) : { id: 'c' + Date.now().toString(36), nombre: 'Carrusel ' + (estado.carruseles.length + 1), disenos: [], segundos: 20, transicion: { tipo: 'deslizar', ms: 700 } };
  const el = C.el;
  const lista = el('ol', { class: 'car-lista', 'aria-label': 'Diseños del carrusel, en orden' });
  const disponibles = el('div', { class: 'car-disponibles', role: 'list', 'aria-label': 'Diseños disponibles: clic para agregar' });
  const mini = (n) => { const i = el('img', { alt: '' }); obtenerMiniatura(n).then((u) => { if (u) i.src = u; }); return i; };
  const pintarLista = () => {
    lista.textContent = '';
    if (!car.disenos.length) lista.append(el('li', { class: 'tenue vacio' }, 'Haz clic en los diseños de la izquierda para agregarlos'));
    car.disenos.forEach((n, i) => {
      const b = (txt, etq, fn, dis) => { const x = el('button', { class: 'icono', type: 'button', title: etq, 'aria-label': etq + ' ' + n, onclick: fn }, txt); if (dis) x.disabled = true; return x; };
      lista.append(el('li', {}, mini(n), el('span', { class: 'car-nombre' }, (i + 1) + '. ' + n),
        b('↑', 'Subir', () => { [car.disenos[i - 1], car.disenos[i]] = [car.disenos[i], car.disenos[i - 1]]; pintarLista(); }, i === 0),
        b('↓', 'Bajar', () => { [car.disenos[i + 1], car.disenos[i]] = [car.disenos[i], car.disenos[i + 1]]; pintarLista(); }, i === car.disenos.length - 1),
        b('✕', 'Quitar', () => { car.disenos.splice(i, 1); pintarLista(); })));
    });
  };
  for (const n of obtenerDisenos()) {
    disponibles.append(el('button', { class: 'car-disp', type: 'button', role: 'listitem', title: 'Agregar ' + n, 'data-nombre': n, onclick: () => { car.disenos.push(n); pintarLista(); } }, mini(n), el('span', {}, n)));
  }
  const nombre = el('input', { class: 'control', id: 'carNombre', value: car.nombre, maxlength: '60' });
  const segundos = el('input', { class: 'control', id: 'carSegundos', type: 'number', min: '3', max: '3600', value: String(car.segundos) });
  const tipo = el('select', { class: 'control', id: 'carTransicion' }, estado.transiciones.map(([k, t]) => el('option', { value: k, selected: k === car.transicion.tipo }, t)));
  const ms = el('input', { class: 'control', id: 'carMs', type: 'number', min: '150', max: '4000', step: '50', value: String(car.transicion.ms) });
  const leer = () => { car.nombre = nombre.value.trim() || 'Carrusel'; car.segundos = Math.max(3, +segundos.value || 20); car.transicion = { tipo: tipo.value, ms: Math.max(150, +ms.value || 700) }; };
  const cerrar = () => { capa.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
  const capa = el('div', { class: 'fondo-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tCarEditor' },
    el('div', { class: 'tarjeta modal-carrusel' },
      el('h2', { id: 'tCarEditor' }, original ? 'Editar carrusel' : 'Nuevo carrusel'),
      el('div', { class: 'car-campos' },
        el('label', { class: 'campo', for: 'carNombre' }, el('span', {}, 'Nombre'), nombre),
        el('label', { class: 'campo', for: 'carSegundos' }, el('span', {}, 'Cada (segundos)'), segundos),
        el('label', { class: 'campo', for: 'carTransicion' }, el('span', {}, 'Transición'), tipo),
        el('label', { class: 'campo', for: 'carMs' }, el('span', {}, 'Duración (ms)'), ms),
        el('button', { class: 'control', type: 'button', onclick: () => { leer(); probarTransicion(C, elegido(), car.transicion, car.disenos); } }, '▶ Probar en ' + elegido().nombre)),
      el('div', { class: 'car-columnas' },
        el('div', {}, el('h3', {}, 'Diseños'), disponibles),
        el('div', {}, el('h3', {}, 'En el carrusel (en este orden)'), lista)),
      el('div', { class: 'fila-botones' }, el('span', { class: 'relleno' }),
        el('button', { class: 'control', type: 'button', onclick: cerrar }, 'Cancelar'),
        el('button', { class: 'principal', type: 'button', id: 'carGuardar', onclick: async () => {
          leer();
          if (car.disenos.length < 2) { C.aviso('Agrega al menos 2 diseños', true); return; }
          const otros = estado.carruseles.filter((c) => c.id !== car.id);
          const i = estado.carruseles.findIndex((c) => c.id === car.id);
          const nueva = i >= 0 ? estado.carruseles.map((c) => (c.id === car.id ? car : c)) : [...otros, car];
          await guardar(nueva);
          cerrar();
          C.aviso(`Carrusel «${car.nombre}» guardado`);
        } }, 'Guardar'))));
  document.body.append(capa);
  document.addEventListener('keydown', tecla, true);
  pintarLista();
  nombre.focus();
}
