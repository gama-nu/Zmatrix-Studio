/*
 * Biblioteca de medios: pestaña «Medios» y el selector que abre el editor al elegir una imagen o un video.
 *   - Cada medio se guarda una sola vez y lo pueden usar varios diseños.
 *   - «Importar medio»: los videos y GIF se convierten a 480x480 con el tramo y el encuadre elegidos (pesan
 *     poco y el LCD gasta menos CPU). «Conservar original» guarda el archivo de origen para volver a editar.
 *   - «Editar»: con original, se vuelve a convertir desde él (cualquier tramo y encuadre); sin original, solo
 *     se puede recortar dentro de lo ya convertido. Los diseños que lo usan pasan solos al medio nuevo.
 *   - «Eliminar» avisa qué diseños lo usan (se verán en negro). También se puede borrar solo el original.
 * Las imágenes se guardan tal cual (no se convierten).
 */
let C = null;
let estado = { medios: [], cache: 0 };
const miniaturas = new Map(); // id + archivo -> data:

export function iniciarMedios(ctx) { C = ctx; }

const MB = (b) => (!b ? '0 MB' : b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const mmss = (t) => { if (t == null || !Number.isFinite(t)) return '—'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0'); };
const AJUSTES = [['cover', 'Llenar (recorta)'], ['contain', 'Completo (franjas)'], ['estirar', 'Estirar']];
const ajusteCss = { cover: 'cover', contain: 'contain', estirar: 'fill' };
const esVideo = (m) => m.tipo === 'video' || m.tipo === 'gif';

async function cargar() {
  estado = await window.zm.biblioteca.listar();
  return estado;
}

function miniatura(m, clase = 'medio-mini') {
  const caja = C.el('div', { class: clase }, C.el('span', { class: 'tenue' }, esVideo(m) ? '▶' : '🖼'));
  const clave = m.id + '|' + m.archivo;
  const poner = (src) => { if (!src) return; caja.textContent = ''; caja.append(C.el('img', { src, alt: '', draggable: 'false' })); };
  if (miniaturas.has(clave)) poner(miniaturas.get(clave));
  else window.zm.biblioteca.miniatura(m.id).then((src) => { if (src) { miniaturas.set(clave, src); poner(src); } }).catch(() => {});
  return caja;
}

function etiquetas(m) {
  const out = [];
  if (esVideo(m)) {
    if (m.convertido) out.push(['ok', 'Optimizado 480×480']);
    else out.push(['ambar', 'Sin convertir']);
    if (m.convertido) out.push(m.original ? ['', 'Con original'] : ['', 'Sin original']);
  } else out.push(['', 'Imagen']);
  if (m.app) out.push(['', 'Incluido con Zmatrix']);
  return out.map(([c, t]) => C.el('span', { class: 'etiqueta ' + c }, t));
}
function textoUsos(m) {
  if (!m.usos.length) return 'Sin usar';
  return 'En: ' + m.usos.map((u) => u.nombre + (u.papelera ? ' (papelera)' : '')).join(', ');
}
function detalle(m) {
  const partes = [];
  if (esVideo(m) && m.duracion) partes.push(mmss(m.duracion));
  if (m.ancho && m.alto) partes.push(m.ancho + '×' + m.alto);
  partes.push(MB(m.bytes) + (m.bytesOriginal ? ' + original ' + MB(m.bytesOriginal) : ''));
  return partes.join(' · ');
}

/* ---------------- pestaña Medios ---------------- */
export async function mostrarMedios() {
  const cont = C.$('vistaMedios');
  if (!cont.firstChild) cont.append(C.el('p', { class: 'nota' }, 'Cargando la biblioteca…'));
  try { await cargar(); } catch (e) { C.aviso('No pude leer la biblioteca: ' + C.limpiarError(e), true); return; }
  pintarVista();
}

function pintarVista() {
  const cont = C.$('vistaMedios');
  cont.textContent = '';
  const ms = estado.medios.slice().sort((a, b) => String(b.actualizado || b.creado || '').localeCompare(String(a.actualizado || a.creado || '')));
  const total = ms.reduce((s, m) => s + m.bytes + m.bytesOriginal, 0);
  const originales = ms.reduce((s, m) => s + m.bytesOriginal + (esVideo(m) && !m.convertido && !m.app ? m.bytes : 0), 0);
  const sinUso = ms.filter((m) => !m.usos.length);
  cont.append(
    C.el('div', { class: 'ajustes-cab' },
      C.el('h1', {}, 'Medios'),
      C.el('span', { class: 'tenue' }, `${ms.length} ${ms.length === 1 ? 'medio' : 'medios'} · ${MB(total)}`),
      C.el('span', { class: 'relleno' }),
      C.el('button', { class: 'control', onclick: () => window.zm.biblioteca.mostrar() }, 'Abrir carpeta'),
      C.el('button', { class: 'principal', id: 'btnImportarMedio', onclick: async () => { const r = await importarNuevo('todo'); if (r) mostrarMedios(); } }, '+ Importar medio…')),
    C.el('div', { class: 'medios-resumen' },
      C.el('span', { class: 'nota' }, `Originales guardados: ${MB(originales)}`),
      C.el('span', { class: 'nota' }, `Sin usar en ningún diseño: ${sinUso.length} (${MB(sinUso.reduce((s, m) => s + m.bytes + m.bytesOriginal, 0))})`),
      C.el('span', { class: 'nota' }, `Copias temporales (caché): ${MB(estado.cache || 0)}`),
      estado.cache ? C.el('button', { class: 'control chico', title: 'Borra las copias de video que ya ningún diseño usa (se vuelven a crear si hacen falta)', onclick: async () => {
        const r = await window.zm.biblioteca.limpiarCache();
        C.aviso(r.borrados ? `Listo: ${r.borrados} copias borradas (${MB(r.bytes)})` : 'Todas las copias se están usando');
        mostrarMedios();
      } }, 'Borrar copias sin uso') : null),
    ms.length ? C.el('div', { class: 'medios-rejilla' }, ms.map(tarjeta))
      : C.el('p', { class: 'nota' }, 'Todavía no hay medios. Usa «Importar medio…» para agregar un video, GIF o imagen.'));
}

function tarjeta(m) {
  const b = (txt, fn, cls = 'control chico', titulo = '') => C.el('button', { class: cls, type: 'button', title: titulo, onclick: fn }, txt);
  const acciones = [];
  if (esVideo(m) && !m.app) {
    if (!m.convertido) acciones.push(b('Convertir…', () => editarMedio(m), 'control chico', 'Crea la versión 480×480 (eliges tramo y encuadre). Puedes conservar este original o borrarlo.'));
    else acciones.push(b('Editar…', () => editarMedio(m), 'control chico', m.original ? 'Cambiar tramo o encuadre desde el original' : 'Sin original: solo se puede recortar dentro de lo ya convertido'));
    if (m.convertido && m.original) acciones.push(b('Borrar original', () => borrarOriginal(m), 'control chico', 'Libera ' + MB(m.bytesOriginal) + '. Después solo podrás recortar dentro de lo convertido.'));
  }
  acciones.push(b('Ver en carpeta', () => window.zm.biblioteca.mostrar(m.archivo)));
  if (!m.app) acciones.push(b('Eliminar…', () => eliminarMedio(m), 'control chico peligro'));
  return C.el('div', { class: 'tarjeta medio' + (m.usos.length ? '' : ' sin-uso'), 'data-id': m.id },
    miniatura(m),
    C.el('div', { class: 'medio-info' },
      C.el('strong', { class: 'medio-nombre', title: m.archivo }, m.nombre || m.archivo),
      C.el('div', { class: 'medio-etiquetas' }, etiquetas(m)),
      C.el('span', { class: 'nota' }, detalle(m)),
      C.el('span', { class: 'nota medio-usos', title: textoUsos(m) }, textoUsos(m)),
      C.el('div', { class: 'fila-botones' }, acciones)));
}

async function eliminarMedio(m) {
  const activos = m.usos.filter((u) => !u.papelera);
  let txt = `¿Eliminar «${m.nombre}»? Se libera ${MB(m.bytes + m.bytesOriginal)}. No se puede deshacer.`;
  if (activos.length) txt = `«${m.nombre}» se usa en: ${activos.map((u) => u.nombre).join(', ')}. Esos diseños lo mostrarán en negro. ` + txt;
  if (!(await C.confirmar(txt, 'Eliminar', true))) return;
  try {
    const r = await window.zm.biblioteca.eliminar(m.id, false);
    C.aviso(r.pendientes.length ? `Eliminado. ${MB(r.bytes)} se liberan cuando el LCD deje de usarlo.` : `Eliminado: ${MB(r.bytes)} libres`);
  } catch (e) { C.aviso('No pude eliminarlo: ' + C.limpiarError(e), true); }
  mostrarMedios();
}
async function borrarOriginal(m) {
  if (!(await C.confirmar(`¿Borrar el original de «${m.nombre}» (${MB(m.bytesOriginal)})? Los diseños siguen igual, pero después ya no podrás cambiar el tramo ni el encuadre desde el original.`, 'Borrar original', true))) return;
  try {
    const r = await window.zm.biblioteca.eliminar(m.id, true);
    C.aviso(`Original borrado: ${MB(r.bytes)} libres`);
  } catch (e) { C.aviso('No pude borrarlo: ' + C.limpiarError(e), true); }
  mostrarMedios();
}

/* ---------------- importar / convertir / editar ---------------- */
// Elegir un archivo de la PC e importarlo. tipo: 'imagen' | 'video' | 'todo'. Devuelve la entrada o null.
export async function importarNuevo(tipo = 'todo') {
  let info;
  try { info = await window.zm.biblioteca.elegirArchivo(tipo); } catch (e) { C.aviso(C.limpiarError(e), true); return null; }
  if (!info) return null;
  if (info.tipo === 'imagen') {
    try {
      const r = await window.zm.biblioteca.importar({ ficha: info.ficha, nombre: info.nombre });
      C.aviso('Imagen agregada a la biblioteca');
      return r.entrada;
    } catch (e) { C.aviso('No pude agregarla: ' + C.limpiarError(e), true); return null; }
  }
  const r = await dialogoConvertir({ titulo: 'Importar medio', url: info.url, nombre: info.nombre, duracion: info.duracion, ancho: info.ancho, alto: info.alto, bytes: info.bytes, conservar: true, ajuste: 'cover', tramo: null, ficha: info.ficha });
  return r ? r.entrada : null;
}

async function editarMedio(m) {
  const conOriginal = !m.convertido || !!m.original;
  const rel = m.convertido ? (m.original || m.archivo) : m.archivo;
  const url = await window.zm.urlMedio(rel);
  if (!url) { C.aviso('No encuentro el archivo', true); return; }
  const r = await dialogoConvertir({
    titulo: m.convertido ? 'Editar medio' : 'Convertir medio', url, nombre: m.nombre, id: m.id,
    // con original se parte del tramo y encuadre que tiene; sin original, del archivo convertido entero
    tramo: m.convertido && m.original ? m.tramo : null, ajuste: m.ajuste || 'cover',
    conservar: conOriginal, sinOriginal: !conOriginal, convertido: m.convertido,
    duracion: m.convertido && !m.original ? m.duracion : null,
  });
  if (r) mostrarMedios();
}

/*
 * Ventana de conversión: vista previa (con el encuadre en un cuadrado como el LCD), tramo, encuadre y
 * «Conservar original». Devuelve el resultado de biblioteca.importar o null.
 */
function dialogoConvertir(o) {
  return new Promise((resolver) => {
    let ini = Number(o.tramo && o.tramo.inicio) || 0, fin = Number(o.tramo && o.tramo.fin) || 0;
    let ajuste = o.sinOriginal ? 'cover' : o.ajuste || 'cover';
    let trabajando = false;
    const el = C.el;
    const video = el('video', { src: o.url, muted: true, preload: 'auto', loop: false, class: 'medio-previa' });
    video.style.objectFit = ajusteCss[ajuste];
    const barra = el('div', { class: 'linea-recorte' }, el('div', { class: 'tramo' }), el('div', { class: 'cabezal' }));
    const tIni = el('input', { type: 'number', step: '0.1', min: '0', class: 'control', id: 'impIni', 'aria-label': 'Inicio en segundos' });
    const tFin = el('input', { type: 'number', step: '0.1', min: '0', class: 'control', id: 'impFin', 'aria-label': 'Fin en segundos' });
    const nombre = el('input', { class: 'control', id: 'impNombre', value: o.nombre || '', maxlength: '80' });
    const conservar = el('input', { type: 'checkbox', id: 'impConservar', checked: !!o.conservar, disabled: !!o.sinOriginal });
    const info = el('p', { class: 'nota' }, 'Cargando el video…');
    const peso = el('p', { class: 'nota' });
    const barraProg = el('div', { class: 'progreso', hidden: true }, el('div', { class: 'progreso-lleno' }));
    const txtProg = el('span', { class: 'nota' });
    const dur = () => video.duration || o.duracion || 0;
    const pintar = () => {
      const d = dur();
      const fe = fin > 0 ? fin : d;
      tIni.value = ini.toFixed(1); tFin.value = fe ? fe.toFixed(1) : '';
      if (d) {
        barra.firstChild.style.left = (ini / d) * 100 + '%';
        barra.firstChild.style.width = Math.max(0, ((fe - ini) / d) * 100) + '%';
        info.textContent = `Duración: ${mmss(d)} · Se usará de ${mmss(ini)} a ${mmss(fe)} (${(fe - ini).toFixed(1)} s) en 480×480`;
      }
      const seg = Math.max(0.1, (fe || 0) - ini);
      // el convertido pesa ~3-6 Mb/s (h264 a 480x480, segun el movimiento)
      peso.textContent = d ? `Peso aproximado: ${MB(seg * 3.5e6 / 8)}` + (conservar.checked && !o.sinOriginal && o.bytes ? ` + original ${MB(o.bytes)}` : '') : '';
    };
    const cab = () => { const d = dur(); if (d) barra.lastChild.style.left = (video.currentTime / d) * 100 + '%'; };
    let repasando = false;
    video.addEventListener('loadedmetadata', () => { if (fin > video.duration) fin = 0; video.currentTime = ini; pintar(); });
    video.addEventListener('error', () => { info.textContent = 'La vista previa no puede abrir este formato; igual puedes escribir los segundos.'; pintar(); });
    video.addEventListener('timeupdate', () => { cab(); const fe = fin > 0 ? fin : dur(); if (repasando && fe && video.currentTime >= fe) video.currentTime = ini; });
    tIni.onchange = () => { ini = Math.max(0, +tIni.value || 0); if (fin && ini >= fin - 0.2) ini = Math.max(0, fin - 0.2); video.currentTime = ini; pintar(); };
    tFin.onchange = () => { const v = +tFin.value || 0; fin = dur() && v >= dur() - 0.05 ? 0 : Math.max(ini + 0.2, v); pintar(); };
    conservar.onchange = pintar;
    barra.onclick = (ev) => { const r = barra.getBoundingClientRect(); if (dur()) video.currentTime = ((ev.clientX - r.left) / r.width) * dur(); };
    const b = (txt, fn, cls = 'control') => el('button', { class: cls, type: 'button', onclick: fn }, txt);
    const segAjuste = el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Encuadre' },
      AJUSTES.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(ajuste === v), disabled: !!o.sinOriginal, onclick: (ev) => {
        ajuste = v; video.style.objectFit = ajusteCss[v];
        for (const x of segAjuste.children) x.setAttribute('aria-pressed', String(x === ev.currentTarget));
      } }, t)));
    const btnSi = b(o.id ? (o.convertido ? 'Guardar cambios' : 'Convertir') : 'Importar', aceptar, 'principal');
    const btnNo = b('Cancelar', cancelar);
    const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cancelar(); } };
    const cerrar = (v) => { video.pause(); video.removeAttribute('src'); video.load(); capa.remove(); document.removeEventListener('keydown', tecla, true); resolver(v); };
    function cancelar() {
      if (trabajando) { window.zm.biblioteca.cancelar(); return; }
      cerrar(null);
    }
    async function aceptar() {
      if (trabajando) return;
      trabajando = true;
      btnSi.disabled = true; btnNo.textContent = 'Detener';
      for (const x of capa.querySelectorAll('input, .segmentos button')) x.disabled = true;
      video.pause();
      barraProg.hidden = false; txtProg.textContent = 'Convirtiendo… 0 %';
      const tramo = ini > 0.05 || fin > 0 ? { inicio: +ini.toFixed(2), fin: fin > 0 ? +fin.toFixed(2) : null } : null;
      try {
        const r = await window.zm.biblioteca.importar({ ficha: o.ficha, id: o.id, nombre: nombre.value.trim() || o.nombre, tramo, ajuste, conservar: conservar.checked && !o.sinOriginal });
        if (r.reusado) C.aviso('Ese video con ese tramo ya estaba en la biblioteca: se usa el mismo');
        else C.aviso(r.cambiados && r.cambiados.length ? `Listo. Actualizado en: ${r.cambiados.join(', ')}` : 'Listo: medio optimizado');
        cerrar(r);
      } catch (e) {
        trabajando = false;
        const msg = C.limpiarError(e);
        btnSi.disabled = false; btnNo.textContent = 'Cancelar';
        for (const x of capa.querySelectorAll('input, .segmentos button')) x.disabled = (x === conservar || x.closest('.segmentos')) ? !!o.sinOriginal : false;
        barraProg.hidden = true;
        txtProg.textContent = msg === 'cancelado' ? 'Conversión detenida' : 'No pude convertirlo: ' + msg;
      }
    }
    progresoActual = (p) => { if (!trabajando) return; barraProg.firstChild.style.width = Math.round(p * 100) + '%'; txtProg.textContent = `Convirtiendo… ${Math.round(p * 100)} %`; };
    const capa = el('div', { class: 'fondo-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.titulo },
      el('div', { class: 'tarjeta modal-medio' },
        el('h2', {}, o.titulo),
        el('p', { class: 'nota' }, o.sinOriginal
          ? 'Este medio no tiene original: solo puedes recortar dentro de lo ya convertido.'
          : 'Elige el tramo y el encuadre. Se guarda una versión 480×480 lista para el LCD (pesa poco y usa menos CPU).'),
        el('div', { class: 'medio-cuerpo' },
          el('div', { class: 'medio-lcd' }, video),
          el('div', { class: 'medio-campos' },
            el('label', { class: 'campo', for: 'impNombre' }, el('span', {}, 'Nombre'), nombre),
            el('span', { class: 'nota' }, 'Encuadre en la pantalla'), segAjuste,
            el('label', { class: 'interruptor', for: 'impConservar', title: 'Guarda también el archivo de origen para poder cambiar el tramo o el encuadre después' },
              el('span', {}, 'Conservar original para editar después'), conservar),
            peso)),
        barra, info,
        el('div', { class: 'fila-recorte' },
          el('label', { class: 'campo', for: 'impIni' }, el('span', {}, 'Inicio (s)'), tIni), b('⇤ Inicio aquí', () => { ini = video.currentTime; if (fin && ini >= fin - 0.2) fin = 0; pintar(); }),
          el('label', { class: 'campo', for: 'impFin' }, el('span', {}, 'Fin (s)'), tFin), b('Fin aquí ⇥', () => { fin = video.currentTime > ini + 0.2 ? video.currentTime : 0; pintar(); }),
          b('▶ Ver el tramo', () => { repasando = true; video.currentTime = ini; video.play(); }),
          b('❚❚', () => video.pause()),
          b('Todo el video', () => { ini = 0; fin = 0; pintar(); })),
        barraProg, txtProg,
        el('div', { class: 'modal-botones' }, btnNo, btnSi)));
    document.body.append(capa);
    document.addEventListener('keydown', tecla, true);
    pintar();
    nombre.focus();
  });
}
let progresoActual = null;
export function alProgreso(o) { if (progresoActual) progresoActual(o.progreso || 0); }

/* ---------------- selector (desde el editor) ---------------- */
// tipo: 'imagen' | 'video'. Devuelve la ruta relativa del medio elegido o null.
export async function elegirDeBiblioteca(tipo) {
  try { await cargar(); } catch (_) {}
  return new Promise((resolver) => {
    const el = C.el;
    const sirve = (m) => (tipo === 'imagen' ? m.tipo === 'imagen' : esVideo(m));
    const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(null); } };
    const cerrar = (v) => { capa.remove(); document.removeEventListener('keydown', tecla, true); resolver(v); };
    const rejilla = el('div', { class: 'medios-rejilla selector' });
    const pintar = () => {
      rejilla.textContent = '';
      const lista = estado.medios.filter(sirve).sort((a, b) => String(b.actualizado || b.creado || '').localeCompare(String(a.actualizado || a.creado || '')));
      if (!lista.length) rejilla.append(el('p', { class: 'nota' }, tipo === 'imagen' ? 'No hay imágenes todavía: impórtala.' : 'No hay videos todavía: impórtalo.'));
      for (const m of lista) {
        rejilla.append(el('button', { class: 'tarjeta medio elegible', type: 'button', title: m.archivo, onclick: () => cerrar(m.archivo) },
          miniatura(m),
          el('div', { class: 'medio-info' },
            el('strong', { class: 'medio-nombre' }, m.nombre || m.archivo),
            el('div', { class: 'medio-etiquetas' }, etiquetas(m)),
            el('span', { class: 'nota' }, detalle(m)))));
      }
    };
    const capa = el('div', { class: 'fondo-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Elegir de la biblioteca' },
      el('div', { class: 'tarjeta modal-medio' },
        el('div', { class: 'tarjeta-cab' },
          el('h2', {}, tipo === 'imagen' ? 'Elegir imagen' : 'Elegir video o GIF'),
          el('button', { class: 'principal', type: 'button', id: 'btnSelImportar', onclick: async () => {
            const e = await importarNuevo(tipo);
            if (e) cerrar(e.archivo);
          } }, '+ Importar nuevo…')),
        el('p', { class: 'nota' }, 'Lo que ya está en la biblioteca se reusa sin duplicarse. Administra o borra medios en la pestaña «Medios».'),
        rejilla,
        el('div', { class: 'modal-botones' }, el('button', { class: 'control', type: 'button', onclick: () => cerrar(null) }, 'Cancelar'))));
    document.body.append(capa);
    document.addEventListener('keydown', tecla, true);
    pintar();
  });
}
