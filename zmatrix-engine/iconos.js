'use strict';
/*
 * Iconos vectoriales propios (se dibujan en una caja de 100x100 y se escalan, nitidos a cualquier tamano).
 * color: trazo principal; color2: acento (relleno, nivel). Animaciones (las aplica el motor):
 *   girar      el rotor gira (ventilador, bomba, cargando) o, si el icono no tiene rotor, todo el icono
 *   latir      crece y se encoge (con "musica" late con el volumen)
 *   llenar     el nivel interno sigue al dato (termometro, bateria, senal, gota; los demas se llenan de abajo arriba)
 *   parpadear  se enciende y apaga suave (la llama titila)
 * Con un dato (metrica o sensor) entre min y max, la animacion va mas rapido / mas lleno segun el valor.
 */

const ROTOR = new Set(['ventilador', 'bomba', 'cargando', 'disco-giro']);
const NIVEL = new Set(['termometro', 'bateria', 'senal', 'gota']);

const LISTA = [
  ['ventilador', 'Ventilador'], ['bomba', 'Bomba'], ['cpu', 'Procesador'], ['gpu', 'Tarjeta de video'], ['ram', 'Memoria RAM'],
  ['disco', 'Disco'], ['termometro', 'Termómetro'], ['gota', 'Gota (líquido)'], ['rayo', 'Energía'], ['red', 'Red'],
  ['senal', 'Señal'], ['bateria', 'Batería'], ['reloj', 'Reloj'], ['monitor', 'Monitor'], ['mando', 'Control de juego'],
  ['musica', 'Música'], ['corazon', 'Corazón'], ['llama', 'Llama'], ['cargando', 'Cargando'], ['estrella', 'Estrella'],
];

function trazo(c, ancho) { c.lineWidth = ancho; c.lineCap = 'round'; c.lineJoin = 'round'; }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

const DIBUJOS = {
  ventilador(c, o) {
    trazo(c, o.g);
    rrect(c, 8, 8, 84, 84, 16); c.stroke();
    c.save(); c.translate(50, 50); c.rotate(o.angulo);
    c.fillStyle = o.color;
    for (let k = 0; k < 5; k++) {
      c.rotate((Math.PI * 2) / 5);
      c.beginPath(); c.moveTo(4, -4); c.bezierCurveTo(14, -30, 34, -28, 34, -14); c.bezierCurveTo(30, -4, 16, 0, 4, 2); c.closePath(); c.fill();
    }
    c.restore();
    c.fillStyle = o.color2; c.beginPath(); c.arc(50, 50, 9, 0, Math.PI * 2); c.fill();
  },
  bomba(c, o) {
    trazo(c, o.g);
    c.beginPath(); c.arc(50, 50, 40, 0, Math.PI * 2); c.stroke();
    c.save(); c.translate(50, 50); c.rotate(o.angulo);
    trazo(c, o.g * 0.8);
    for (let k = 0; k < 6; k++) {
      c.rotate(Math.PI / 3);
      c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(18, -18, 22, -31); c.stroke();
    }
    c.restore();
    c.fillStyle = o.color2; c.beginPath(); c.arc(50, 50, 10, 0, Math.PI * 2); c.fill();
  },
  cargando(c, o) {
    trazo(c, o.g * 1.3);
    c.globalAlpha *= 0.25; c.beginPath(); c.arc(50, 50, 36, 0, Math.PI * 2); c.stroke(); c.globalAlpha /= 0.25;
    c.strokeStyle = o.color2; c.beginPath(); c.arc(50, 50, 36, o.angulo, o.angulo + Math.PI * 1.2); c.stroke();
  },
  cpu(c, o) {
    trazo(c, o.g);
    rrect(c, 24, 24, 52, 52, 8); c.stroke();
    c.fillStyle = o.color2; rrect(c, 37, 37, 26, 26, 4); c.fill();
    for (const p of [36, 50, 64]) {
      c.beginPath(); c.moveTo(p, 8); c.lineTo(p, 24); c.moveTo(p, 76); c.lineTo(p, 92); c.moveTo(8, p); c.lineTo(24, p); c.moveTo(76, p); c.lineTo(92, p); c.stroke();
    }
  },
  gpu(c, o) {
    trazo(c, o.g);
    rrect(c, 8, 24, 84, 48, 8); c.stroke();
    c.beginPath(); c.moveTo(16, 72); c.lineTo(16, 84); c.moveTo(30, 72); c.lineTo(30, 80); c.moveTo(44, 72); c.lineTo(44, 80); c.stroke();
    c.save(); c.translate(36, 48); c.rotate(o.angulo);
    c.fillStyle = o.color2;
    for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(0, -8, 4.5, 9, 0.5, 0, Math.PI * 2); c.fill(); }
    c.restore();
    c.beginPath(); c.arc(36, 48, 17, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(66, 38); c.lineTo(82, 38); c.moveTo(66, 48); c.lineTo(82, 48); c.moveTo(66, 58); c.lineTo(82, 58); c.stroke();
  },
  ram(c, o) {
    trazo(c, o.g);
    rrect(c, 6, 28, 88, 38, 5); c.stroke();
    c.fillStyle = o.color2;
    for (const x of [14, 34, 54, 74]) { rrect(c, x, 35, 13, 20, 2); c.fill(); }
    c.beginPath(); for (let x = 12; x <= 88; x += 8) { c.moveTo(x, 66); c.lineTo(x, 76); } c.stroke();
  },
  disco(c, o) {
    trazo(c, o.g);
    rrect(c, 14, 10, 72, 80, 10); c.stroke();
    c.beginPath(); c.arc(50, 44, 22, 0, Math.PI * 2); c.stroke();
    c.save(); c.translate(50, 44); c.rotate(o.angulo); c.fillStyle = o.color2; c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(0, 0); c.lineTo(18, -10); c.stroke(); c.restore();
    c.beginPath(); c.moveTo(28, 78); c.lineTo(46, 78); c.stroke();
    c.fillStyle = o.color2; c.beginPath(); c.arc(72, 78, 4, 0, Math.PI * 2); c.fill();
  },
  termometro(c, o) {
    trazo(c, o.g);
    const n = o.nivel != null ? o.nivel : 0.55;
    c.fillStyle = o.color2;
    const alto = 54 * Math.max(0, Math.min(1, n));
    rrect(c, 44, 70 - alto, 12, alto + 6, 6); c.fill();
    c.beginPath(); c.arc(50, 76, 12, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(40, 66); c.lineTo(40, 16); c.arc(50, 16, 10, Math.PI, 0); c.lineTo(60, 66); c.arc(50, 76, 16, -0.9, Math.PI + 0.9); c.closePath(); c.stroke();
    c.beginPath(); for (const y of [24, 36, 48]) { c.moveTo(66, y); c.lineTo(76, y); } c.stroke();
  },
  gota(c, o) {
    trazo(c, o.g);
    const forma = () => { c.beginPath(); c.moveTo(50, 8); c.bezierCurveTo(50, 8, 82, 44, 82, 62); c.arc(50, 62, 32, 0, Math.PI); c.bezierCurveTo(18, 44, 50, 8, 50, 8); c.closePath(); };
    if (o.nivel != null) {
      c.save(); forma(); c.clip();
      c.fillStyle = o.color2; const y = 94 - 86 * Math.max(0, Math.min(1, o.nivel));
      c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= 100; x += 10) c.lineTo(x, y + Math.sin(x * 0.12 + o.t * 3) * 3); c.lineTo(100, 100); c.lineTo(0, 100); c.fill();
      c.restore();
    } else { c.fillStyle = o.color2; c.beginPath(); c.arc(40, 64, 7, 0, Math.PI * 2); c.fill(); }
    forma(); c.stroke();
  },
  rayo(c, o) {
    trazo(c, o.g);
    c.fillStyle = o.color2;
    c.beginPath(); c.moveTo(58, 6); c.lineTo(22, 56); c.lineTo(46, 56); c.lineTo(40, 94); c.lineTo(78, 40); c.lineTo(54, 40); c.closePath(); c.fill(); c.stroke();
  },
  red(c, o) {
    trazo(c, o.g);
    c.beginPath(); c.moveTo(32, 86); c.lineTo(32, 18); c.moveTo(16, 34); c.lineTo(32, 18); c.lineTo(48, 34); c.stroke();
    c.strokeStyle = o.color2;
    c.beginPath(); c.moveTo(68, 14); c.lineTo(68, 82); c.moveTo(52, 66); c.lineTo(68, 82); c.lineTo(84, 66); c.stroke();
  },
  senal(c, o) {
    trazo(c, o.g);
    const n = o.nivel != null ? o.nivel : 0.75;
    [[12, 70, 18], [34, 52, 36], [56, 34, 54], [78, 14, 74]].forEach(([x, y, h], k) => {
      const on = (k + 1) / 4 <= n + 0.001;
      rrect(c, x, y, 14, 88 - y, 4);
      if (on) { c.fillStyle = o.color2; c.fill(); } else c.stroke();
    });
  },
  bateria(c, o) {
    trazo(c, o.g);
    const n = o.nivel != null ? o.nivel : 0.7;
    rrect(c, 8, 28, 76, 44, 8); c.stroke();
    c.fillStyle = o.color; rrect(c, 86, 40, 8, 20, 3); c.fill();
    c.fillStyle = o.color2; rrect(c, 16, 36, 60 * Math.max(0.02, Math.min(1, n)), 28, 4); c.fill();
  },
  reloj(c, o) {
    trazo(c, o.g);
    c.beginPath(); c.arc(50, 50, 40, 0, Math.PI * 2); c.stroke();
    const f = new Date(), h = (f.getHours() % 12 + f.getMinutes() / 60) / 12, m = f.getMinutes() / 60;
    c.beginPath(); c.moveTo(50, 50); c.lineTo(50 + Math.sin(h * Math.PI * 2) * 20, 50 - Math.cos(h * Math.PI * 2) * 20); c.stroke();
    c.strokeStyle = o.color2;
    c.beginPath(); c.moveTo(50, 50); c.lineTo(50 + Math.sin(m * Math.PI * 2) * 30, 50 - Math.cos(m * Math.PI * 2) * 30); c.stroke();
    c.fillStyle = o.color2; c.beginPath(); c.arc(50, 50, 5, 0, Math.PI * 2); c.fill();
  },
  monitor(c, o) {
    trazo(c, o.g);
    rrect(c, 8, 14, 84, 54, 7); c.stroke();
    c.fillStyle = o.color2; c.globalAlpha *= 0.35; rrect(c, 16, 22, 68, 38, 3); c.fill(); c.globalAlpha /= 0.35;
    c.beginPath(); c.moveTo(50, 68); c.lineTo(50, 82); c.moveTo(32, 86); c.lineTo(68, 86); c.stroke();
  },
  mando(c, o) {
    trazo(c, o.g);
    c.beginPath(); c.moveTo(30, 30); c.lineTo(70, 30); c.bezierCurveTo(90, 30, 96, 72, 84, 76); c.bezierCurveTo(74, 80, 68, 62, 60, 60); c.lineTo(40, 60);
    c.bezierCurveTo(32, 62, 26, 80, 16, 76); c.bezierCurveTo(4, 72, 10, 30, 30, 30); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(30, 38); c.lineTo(30, 52); c.moveTo(23, 45); c.lineTo(37, 45); c.stroke();
    c.fillStyle = o.color2; for (const [x, y] of [[66, 40], [74, 48]]) { c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.fill(); }
  },
  musica(c, o) {
    trazo(c, o.g);
    c.beginPath(); c.moveTo(38, 72); c.lineTo(38, 20); c.lineTo(80, 12); c.lineTo(80, 64); c.stroke();
    c.fillStyle = o.color2;
    c.beginPath(); c.ellipse(28, 74, 12, 9, -0.4, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(70, 66, 12, 9, -0.4, 0, Math.PI * 2); c.fill();
  },
  corazon(c, o) {
    trazo(c, o.g);
    c.fillStyle = o.color2;
    c.beginPath(); c.moveTo(50, 86); c.bezierCurveTo(10, 60, 6, 38, 16, 26); c.bezierCurveTo(28, 12, 46, 18, 50, 32);
    c.bezierCurveTo(54, 18, 72, 12, 84, 26); c.bezierCurveTo(94, 38, 90, 60, 50, 86); c.closePath(); c.fill(); c.stroke();
  },
  llama(c, o) {
    trazo(c, o.g);
    const s = Math.sin(o.t * 9) * 2 + Math.sin(o.t * 13.7) * 1.5;
    c.fillStyle = o.color2;
    c.beginPath(); c.moveTo(50, 8 + s); c.bezierCurveTo(70, 30, 84, 46, 80, 64); c.bezierCurveTo(76, 84, 60, 92, 50, 92);
    c.bezierCurveTo(40, 92, 24, 84, 20, 64); c.bezierCurveTo(18, 48, 30, 40, 34, 26); c.bezierCurveTo(40, 36, 44, 38, 46, 42); c.bezierCurveTo(44, 28, 46, 18, 50, 8 + s); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = o.color; c.globalAlpha *= 0.55;
    c.beginPath(); c.moveTo(50, 50 - s); c.bezierCurveTo(62, 62, 64, 72, 60, 80); c.bezierCurveTo(56, 86, 44, 86, 40, 80); c.bezierCurveTo(36, 72, 40, 62, 50, 50 - s); c.fill();
    c.globalAlpha /= 0.55;
  },
  estrella(c, o) {
    trazo(c, o.g);
    c.fillStyle = o.color2;
    c.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 18 : 42, a = -Math.PI / 2 + (k * Math.PI) / 5; c.lineTo(50 + Math.cos(a) * r, 52 + Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
  },
};

/*
 * Dibuja el icono centrado en (cx, cy), de tam px. estado: { angulo, t, nivel } lo lleva el motor.
 */
function dibujarIcono(c, e, estado) {
  const nombre = DIBUJOS[e.icono] ? e.icono : 'ventilador';
  const tam = e.tam || 64;
  const anim = e.animacion || 'ninguna';
  c.save();
  c.translate(e.x != null ? e.x : 240, e.y != null ? e.y : 240);
  let esc = tam / 100;
  if (anim === 'latir') esc *= 1 + (estado.pulso || 0) * 0.16;
  c.scale(esc, esc);
  if (anim === 'girar' && !ROTOR.has(nombre) && nombre !== 'gpu' && nombre !== 'disco') c.rotate(estado.angulo || 0); // sin rotor: gira todo
  if (anim === 'parpadear') c.globalAlpha *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((estado.t || 0) * Math.PI * 2 * (e.velocidad || 1)));
  c.translate(-50, -50);
  const color = e.color || '#E8EAED', color2 = e.color2 || '#C6FF3D';
  c.strokeStyle = color;
  c.fillStyle = color;
  if (e.brillo && e.brillo.color) { c.shadowColor = e.brillo.color; c.shadowBlur = (e.brillo.radio || 10) / esc; }
  const o = { g: e.grosor || 6, color, color2, angulo: anim === 'girar' ? estado.angulo || 0 : 0, t: estado.t || 0,
    nivel: anim === 'llenar' ? estado.nivel : null };
  // "llenar" en iconos sin nivel propio: la silueta se llena de abajo arriba con el acento
  if (anim === 'llenar' && !NIVEL.has(nombre)) {
    c.save(); c.globalAlpha *= 0.3; DIBUJOS[nombre](c, { ...o, nivel: null }); c.restore();
    c.save(); c.beginPath(); c.rect(-20, 100 - 100 * Math.max(0, Math.min(1, estado.nivel || 0)), 140, 140); c.clip();
    c.strokeStyle = color2; c.fillStyle = color2;
    DIBUJOS[nombre](c, { ...o, color: color2 }); c.restore();
  } else DIBUJOS[nombre](c, o);
  c.restore();
}

module.exports = { dibujarIcono, LISTA_ICONOS: LISTA, ICONOS_ROTOR: ROTOR, ICONOS_NIVEL: NIVEL };
