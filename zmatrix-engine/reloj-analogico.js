'use strict';
/*
 * Reloj analogico de manecillas (caratulas tipo smartwatch).
 * Elemento: { tipo: 'analogico', x, y (centro), tam (diametro), estilo, color, color2 (acento),
 *             colorFondo (caratula; vacio = transparente), segundero: true, barrido: false,
 *             numeros: 'auto' | 'ninguno' | 'cuatro' | 'todos', fecha: false, fuente }
 * Estilos:
 *   clasico     indices de barra, minutero de 60 marcas, manecillas afiladas y segundero rojo
 *   deportivo   numeros grandes, bisel con anillo de segundos que se llena con el acento
 *   minimal     cuatro puntos y manecillas finas y largas
 *   neon        anillo y manecillas que brillan
 *   cronografo  dos subesferas (segundos y dia de la semana) y escala exterior
 *   lujo        numeros romanos, doble aro y manecillas de hoja
 * barrido: true mueve el segundero continuo (necesita mas cuadros por segundo); false salta cada segundo.
 */

const ROMANOS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const DIAS = { es: ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'], en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] };

function angulos(fecha, barrido) {
  const ms = fecha.getMilliseconds();
  const s = fecha.getSeconds() + (barrido ? ms / 1000 : 0);
  const m = fecha.getMinutes() + fecha.getSeconds() / 60;
  const h = (fecha.getHours() % 12) + m / 60;
  const a = (v, total) => (v / total) * Math.PI * 2 - Math.PI / 2;
  return { h: a(h, 12), m: a(m, 60), s: a(s, 60), seg: s };
}

// Manecilla: hoja afilada (ancho en la base, punta fina) o barra redondeada
function manecilla(c, ang, largo, ancho, color, forma = 'hoja', cola = 0) {
  c.save();
  c.rotate(ang);
  c.fillStyle = color;
  c.strokeStyle = color;
  if (forma === 'barra') {
    c.lineCap = 'round'; c.lineWidth = ancho;
    c.beginPath(); c.moveTo(-cola, 0); c.lineTo(largo, 0); c.stroke();
  } else if (forma === 'linea') {
    c.lineCap = 'round'; c.lineWidth = ancho;
    c.beginPath(); c.moveTo(-cola, 0); c.lineTo(largo, 0); c.stroke();
  } else {
    c.beginPath();
    c.moveTo(-cola, -ancho * 0.35);
    c.lineTo(largo * 0.18, -ancho / 2);
    c.lineTo(largo, 0);
    c.lineTo(largo * 0.18, ancho / 2);
    c.lineTo(-cola, ancho * 0.35);
    c.closePath(); c.fill();
  }
  c.restore();
}

function marcas(c, R, n, largo, grosor, color, saltar) {
  c.strokeStyle = color; c.lineWidth = grosor; c.lineCap = 'butt';
  c.beginPath();
  for (let k = 0; k < n; k++) {
    if (saltar && saltar(k)) continue;
    const a = (k / n) * Math.PI * 2;
    const x = Math.cos(a), y = Math.sin(a);
    c.moveTo(x * R, y * R); c.lineTo(x * (R - largo), y * (R - largo));
  }
  c.stroke();
}

function numeros(c, R, lista, tam, color, fuente) {
  c.fillStyle = color;
  c.font = `${Math.round(tam)}px "${fuente}"`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [k, txt] of lista) {
    const a = (k / 12) * Math.PI * 2 - Math.PI / 2;
    c.fillText(txt, Math.cos(a) * R, Math.sin(a) * R + tam * 0.04);
  }
}

// Dibuja el reloj. c: contexto; e: elemento; fecha: Date; fuenteDef: fuente del diseno
function dibujarAnalogico(c, e, fecha = new Date(), fuenteDef = 'Saira-Bold') {
  const D = e.tam || 300, R = D / 2;
  const cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
  const col = e.color || '#FFFFFF', acento = e.color2 || '#FF3D3D';
  const estilo = e.estilo || 'clasico';
  const fuente = e.fuente || fuenteDef;
  const segundero = e.segundero !== false;
  const { h, m, s, seg } = angulos(fecha, !!e.barrido);
  const nums = e.numeros && e.numeros !== 'auto' ? e.numeros : { clasico: 'cuatro', deportivo: 'todos', minimal: 'ninguno', neon: 'cuatro', cronografo: 'todos', lujo: 'todos' }[estilo] || 'cuatro';
  const lista = nums === 'todos' ? Array.from({ length: 12 }, (_, k) => [k, String(k || 12)]) : nums === 'cuatro' ? [[0, '12'], [3, '3'], [6, '6'], [9, '9']] : [];
  c.save();
  c.translate(cx, cy);
  if (e.colorFondo) {
    c.fillStyle = e.colorFondo;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
  }
  const dia = DIAS[e.idioma === 'en' ? 'en' : 'es'][fecha.getDay()];

  if (estilo === 'clasico') {
    c.strokeStyle = col; c.globalAlpha = 0.9; c.lineWidth = Math.max(1.5, D * 0.012);
    c.beginPath(); c.arc(0, 0, R - D * 0.01, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
    marcas(c, R * 0.93, 60, D * 0.025, Math.max(1, D * 0.004), alfa(col, 0.60), (k) => k % 5 === 0);
    marcas(c, R * 0.93, 12, D * 0.075, D * 0.018, col, lista.length ? (k) => lista.some(([n]) => (n + 9) % 12 === k) : null);
    numeros(c, R * 0.74, lista, D * 0.13, col, fuente);
    if (e.fecha) fecha_(c, 0, R * 0.4, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente);
    manecilla(c, h, R * 0.52, D * 0.05, col, 'hoja', R * 0.08);
    manecilla(c, m, R * 0.8, D * 0.035, col, 'hoja', R * 0.08);
    if (segundero) manecilla(c, s, R * 0.86, Math.max(1.2, D * 0.008), acento, 'linea', R * 0.2);
    tapa(c, D * 0.03, segundero ? acento : col, '#000');
  } else if (estilo === 'deportivo') {
    // bisel con anillo de segundos
    const anillo = D * 0.06;
    c.strokeStyle = alfa(col, 0.13); c.lineWidth = anillo;
    c.beginPath(); c.arc(0, 0, R - anillo / 2, 0, Math.PI * 2); c.stroke();
    if (segundero) {
      c.strokeStyle = acento; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0, R - anillo / 2, -Math.PI / 2, -Math.PI / 2 + (seg / 60) * Math.PI * 2); c.stroke();
    }
    marcas(c, R - anillo - D * 0.02, 60, D * 0.02, Math.max(1, D * 0.005), alfa(col, 0.40));
    numeros(c, R - anillo - D * 0.12, lista, D * 0.11, col, fuente);
    if (e.fecha) fecha_(c, 0, R * 0.3, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente);
    manecilla(c, h, R * 0.48, D * 0.045, col, 'barra');
    manecilla(c, m, R * 0.7, D * 0.032, col, 'barra');
    // punta luminosa en el minutero
    c.save(); c.rotate(m); c.strokeStyle = acento; c.lineWidth = D * 0.032; c.lineCap = 'round';
    c.beginPath(); c.moveTo(R * 0.5, 0); c.lineTo(R * 0.7, 0); c.stroke(); c.restore();
    if (segundero) manecilla(c, s, R * 0.74, Math.max(1.2, D * 0.007), acento, 'linea', R * 0.12);
    tapa(c, D * 0.035, acento, '#000');
  } else if (estilo === 'minimal') {
    c.fillStyle = col;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, big = k % 3 === 0;
      c.globalAlpha = big ? 1 : 0.45;
      c.beginPath(); c.arc(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, big ? D * 0.018 : D * 0.008, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    numeros(c, R * 0.72, lista, D * 0.1, col, fuente);
    if (e.fecha) fecha_(c, 0, R * 0.45, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente, true);
    manecilla(c, h, R * 0.5, D * 0.022, col, 'barra');
    manecilla(c, m, R * 0.82, D * 0.014, col, 'barra');
    if (segundero) manecilla(c, s, R * 0.88, Math.max(1, D * 0.005), acento, 'linea', R * 0.14);
    tapa(c, D * 0.02, segundero ? acento : col, null);
  } else if (estilo === 'neon') {
    const brillo = (fn, ancho, color) => { // trazo ancho y tenue debajo + trazo fino encima = brillo
      c.globalAlpha = 0.18; fn(ancho * 4, color); c.globalAlpha = 0.35; fn(ancho * 2, color); c.globalAlpha = 1; fn(ancho, color);
    };
    brillo((w, colr) => { c.strokeStyle = colr; c.lineWidth = w; c.beginPath(); c.arc(0, 0, R * 0.94, 0, Math.PI * 2); c.stroke(); }, Math.max(1.5, D * 0.008), acento);
    marcas(c, R * 0.86, 12, D * 0.05, D * 0.012, col, lista.length ? (k) => lista.some(([n]) => (n + 9) % 12 === k) : null);
    numeros(c, R * 0.7, lista, D * 0.11, col, fuente);
    if (e.fecha) fecha_(c, 0, R * 0.42, dia + ' ' + fecha.getDate(), D * 0.06, col, acento, fuente, true);
    const mano = (ang, largo, ancho, colr) => brillo((w, k) => manecilla(c, ang, largo, w, k, 'barra'), ancho, colr);
    mano(h, R * 0.5, D * 0.02, col);
    mano(m, R * 0.76, D * 0.014, col);
    if (segundero) mano(s, R * 0.84, Math.max(1, D * 0.006), acento);
    tapa(c, D * 0.022, acento, null);
  } else if (estilo === 'cronografo') {
    // escala exterior
    c.strokeStyle = alfa(col, 0.33); c.lineWidth = Math.max(1, D * 0.004);
    c.beginPath(); c.arc(0, 0, R * 0.97, 0, Math.PI * 2); c.stroke();
    marcas(c, R * 0.97, 120, D * 0.018, Math.max(0.8, D * 0.003), alfa(col, 0.53));
    marcas(c, R * 0.97, 12, D * 0.06, D * 0.014, col);
    numeros(c, R * 0.77, lista, D * 0.085, col, fuente);
    // subesferas: segundos (izquierda) y dia de la semana (derecha)
    const sub = R * 0.26, sx = R * 0.4;
    for (const dx of [-sx, sx]) {
      c.fillStyle = 'rgba(0,0,0,0.33)'; c.beginPath(); c.arc(dx, 0, sub, 0, Math.PI * 2); c.fill();
      c.strokeStyle = alfa(col, 0.53); c.lineWidth = Math.max(1, D * 0.004); c.beginPath(); c.arc(dx, 0, sub, 0, Math.PI * 2); c.stroke();
      c.save(); c.translate(dx, 0); marcas(c, sub, 12, D * 0.014, Math.max(0.8, D * 0.003), alfa(col, 0.67)); c.restore();
    }
    c.save(); c.translate(-sx, 0); manecilla(c, s, sub * 0.85, Math.max(1, D * 0.008), acento, 'linea', sub * 0.15); tapa(c, D * 0.012, acento, null); c.restore();
    c.save(); c.translate(sx, 0);
    c.fillStyle = col; c.font = `${Math.round(D * 0.06)}px "${fuente}"`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(dia, 0, sub * 0.45);
    c.fillText(String(fecha.getDate()), 0, -sub * 0.35);
    c.restore();
    manecilla(c, h, R * 0.5, D * 0.045, col, 'hoja', R * 0.06);
    manecilla(c, m, R * 0.82, D * 0.032, col, 'hoja', R * 0.06);
    if (segundero && e.barrido) manecilla(c, s, R * 0.9, Math.max(1, D * 0.006), acento, 'linea', R * 0.18);
    tapa(c, D * 0.03, acento, '#000');
  } else { // lujo
    c.strokeStyle = acento; c.lineWidth = Math.max(1.5, D * 0.012);
    c.beginPath(); c.arc(0, 0, R * 0.97, 0, Math.PI * 2); c.stroke();
    c.lineWidth = Math.max(1, D * 0.004);
    c.beginPath(); c.arc(0, 0, R * 0.9, 0, Math.PI * 2); c.stroke();
    marcas(c, R * 0.9, 60, D * 0.02, Math.max(0.8, D * 0.003), alfa(acento, 0.67));
    const romanos = nums === 'ninguno' ? [] : (nums === 'cuatro' ? [0, 3, 6, 9] : Array.from({ length: 12 }, (_, k) => k)).map((k) => [k, ROMANOS[k]]);
    numeros(c, R * 0.74, romanos, D * 0.085, col, fuente);
    if (e.fecha) fecha_(c, 0, R * 0.42, dia + ' ' + fecha.getDate(), D * 0.055, col, acento, fuente);
    manecilla(c, h, R * 0.5, D * 0.06, acento, 'hoja', R * 0.1);
    manecilla(c, m, R * 0.78, D * 0.042, acento, 'hoja', R * 0.1);
    if (segundero) manecilla(c, s, R * 0.84, Math.max(1, D * 0.006), col, 'linea', R * 0.18);
    tapa(c, D * 0.032, acento, '#000');
  }
  c.restore();
}

// Un color con transparencia: '#RRGGBB' o '#RGB' -> rgba(); otros formatos se dejan igual
function alfa(col, a) {
  let m = /^#([0-9a-f]{6})$/i.exec(col);
  if (!m) { const k = /^#([0-9a-f]{3})$/i.exec(col); if (k) m = [0, k[1].split('').map((x) => x + x).join('')]; }
  if (!m) return col;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function tapa(c, r, color, centro) {
  c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
  if (centro) { c.fillStyle = centro; c.beginPath(); c.arc(0, 0, r * 0.35, 0, Math.PI * 2); c.fill(); }
}

// ventanita de la fecha
function fecha_(c, x, y, txt, tam, color, acento, fuente, sinCaja = false) {
  c.save();
  c.font = `${Math.round(tam)}px "${fuente}"`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(txt).width + tam * 0.8, hh = tam * 1.35;
  if (!sinCaja) {
    c.strokeStyle = acento; c.lineWidth = Math.max(1, tam * 0.06);
    c.beginPath(); c.rect(x - w / 2, y - hh / 2, w, hh); c.stroke();
  }
  c.fillStyle = color;
  c.fillText(txt, x, y + tam * 0.05);
  c.restore();
}

module.exports = { dibujarAnalogico, angulos };
