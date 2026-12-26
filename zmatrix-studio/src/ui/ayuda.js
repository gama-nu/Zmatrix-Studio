/*
 * Pestaña "Ayuda": atajos de teclado y acciones con el ratón del editor, y como funciona cada parte.
 * Se abre tambien con ? o F1 desde el editor.
 */
let C = null;
export function iniciarAyuda(ctx) { C = ctx; }

// [teclas, que hace]. Las teclas se separan con "+"; "clic", "arrastrar", etc. son acciones del ratón.
const SECCIONES = [
  ['Elegir elementos', [
    ['Clic', 'Elige el elemento que está debajo del ratón'],
    ['Ctrl + clic', 'Suma o quita un elemento a la selección (también Shift + clic)'],
    ['Arrastrar en un espacio vacío', 'Dibuja un recuadro: elige todo lo que toque'],
    ['Ctrl + arrastrar', 'Recuadro que suma a lo que ya estaba elegido'],
    ['Ctrl + A', 'Elige todo lo que se puede mover en la pantalla'],
    ['Esc', 'Suelta la selección (vuelve a las opciones del diseño)'],
    ['Clic en un elemento de un grupo', 'Elige el grupo entero'],
    ['Doble clic en un elemento de un grupo', 'Elige solo ese elemento'],
  ]],
  ['Mover y copiar', [
    ['Arrastrar', 'Mueve lo elegido (uno o varios a la vez)'],
    ['Shift mientras arrastras', 'Solo en horizontal o solo en vertical'],
    ['Alt + arrastrar', 'Arrastra una copia; el original se queda en su lugar'],
    ['Ctrl mientras arrastras', 'Sin guías magnéticas, al mover o cambiar el tamaño'],
    ['← ↑ → ↓', 'Mueve 1 píxel'],
    ['Shift + flechas', 'Mueve 10 píxeles'],
    ['Ctrl + D', 'Duplica lo elegido (la copia aparece un poco desplazada)'],
  ]],
  ['Tamaño', [
    ['Arrastrar una esquina', 'Agranda o achica'],
    ['Arrastrar el punto de en medio', 'Cambia solo el ancho o solo el alto (paneles, barras, gráficas, imágenes…)'],
    ['Shift + esquina', 'Mantiene la proporción'],
    ['Esquina con varios elegidos', 'Escala todo el conjunto parejo'],
  ]],
  ['Editar', [
    ['Ctrl + Z', 'Deshacer (hasta 500 pasos)'],
    ['Ctrl + Y', 'Rehacer (también Ctrl + Shift + Z)'],
    ['Supr', 'Borra lo elegido (también Retroceso)'],
    ['Ctrl + S', 'Guarda el diseño'],
    ['Ctrl + Shift + C', 'Copia el estilo del elemento (color, grosor, tamaño, fuente, brillo…)'],
    ['Ctrl + Shift + V', 'Pega ese estilo en lo elegido (solo lo que cada tipo entiende)'],
    ['Ctrl + Alt + V', 'Pegar eligiendo qué: estilo, posición, contenido o visibilidad'],
  ]],
  ['Capas y grupos', [
    ['Ctrl + G', 'Agrupa lo elegido con un nombre (quedan juntos en la lista de capas)'],
    ['Ctrl + Shift + G', 'Desagrupa'],
    ['Ctrl + L', 'Bloquea o desbloquea lo elegido: no se mueve ni se elige en la pantalla'],
    ['Arrastrar en la lista de capas', 'Cambia el orden (más arriba = más al frente)'],
    ['Ojo / candado en cada capa', 'Mostrar u ocultar · bloquear o desbloquear'],
    ['Clic / doble clic en un grupo', 'Elige el grupo · le cambia el nombre'],
  ]],
  ['Otros', [
    ['? o F1', 'Abre esta ayuda'],
    ['Esc', 'Cierra ventanas y menús'],
  ]],
];

const GUIAS = [
  ['Guías magnéticas', 'Al arrastrar, los bordes y centros se pegan a los de la pantalla y a los de los otros elementos, y aparece una línea de color. Mantén Ctrl para moverte libre.'],
  ['Grupos con nombre', 'Elige 2 o más elementos y pulsa Ctrl + G (o «Agrupar…» en el panel derecho). En la lista de capas el grupo se puede plegar, renombrar con doble clic o desagrupar con ⊟.'],
  ['Bloquear', 'Un elemento bloqueado (por ejemplo, un fondo o un panel) no se mueve por accidente: no se elige en la pantalla, pero sí desde la lista de capas para cambiar sus opciones.'],
  ['Inspector con varios elegidos', 'Alinear (izquierda, centro, derecha, arriba, medio, abajo), repartir con el mismo espacio, centrar en pantalla, agrupar y pegar estilo a todos.'],
  ['Medios', 'Tus videos, GIF e imágenes viven en la pestaña «Medios» y se reusan en cualquier diseño sin duplicarse. Al importar un video eliges el tramo y el encuadre y se guarda en 480×480 (pesa poco y gasta menos CPU). Con «Conservar original» puedes cambiar el tramo después; sin él, solo recortar dentro de lo convertido. Ahí mismo borras lo que ya no usas para liberar espacio.'],
  ['Cambio automático', 'En Inicio puedes hacer que el LCD cambie solo de diseño al jugar, al sonar música o a ciertas horas. Se pausa mientras editas.'],
  ['Si algo falla', 'En Ajustes → Acerca de, «Crear diagnóstico» guarda un archivo .txt en tu Escritorio con lo necesario para encontrar el problema. Mándalo tal cual.'],
];

function tecla(txt) {
  // "Ctrl + Shift + C" -> <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd>; las acciones del raton van como texto
  const partes = txt.split(' + ');
  const out = [];
  partes.forEach((p, k) => {
    if (k) out.push(C.el('span', { class: 'mas' }, '+'));
    out.push(/^(clic|arrastrar|doble|ojo|esquina|shift mientras|ctrl mientras|arrastrar)/i.test(p) || p.length > 14 ? C.el('span', { class: 'accion' }, p) : C.el('kbd', {}, p));
  });
  return out;
}

export function mostrarAyuda() {
  const cont = C.$('vistaAyuda');
  if (cont.dataset.listo) return;
  cont.dataset.listo = '1';
  cont.append(
    C.el('div', { class: 'ajustes-cab' }, C.el('h1', {}, 'Ayuda'), C.el('span', { class: 'tenue' }, 'Atajos del editor y cómo funciona cada parte')),
    C.el('div', { class: 'ayuda-rejilla' },
      ...SECCIONES.map(([titulo, filas]) => C.el('section', { class: 'tarjeta ajuste' }, C.el('h2', {}, titulo),
        C.el('table', { class: 'atajos' }, C.el('tbody', {}, filas.map(([t, d]) => C.el('tr', {}, C.el('th', { scope: 'row' }, tecla(t)), C.el('td', {}, d))))))),
      C.el('section', { class: 'tarjeta ajuste ayuda-guias' }, C.el('h2', {}, 'Cómo funciona'),
        ...GUIAS.map(([t, d]) => C.el('div', { class: 'guia-item' }, C.el('strong', {}, t), C.el('p', {}, d))))));
}

export const ATAJOS = SECCIONES; // para las pruebas
