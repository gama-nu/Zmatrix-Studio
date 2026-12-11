'use strict';
/*
 * Que diseno va en el LCD y como se ve la pantalla. Orden de prioridad:
 *   1. Alerta        (una metrica pasa su limite: p. ej. CPU > 90 °C)
 *   2. Resumen       (al terminar de jugar, unos segundos con las estadisticas de la partida)
 *   3. Regla automatica (juego, musica, horario)
 *   4. Carrusel activo (rota disenos cada N segundos, con transicion)
 *   5. Diseno normal
 * Ademas: modo noche (brillo maximo en un horario) y apagado (PC inactiva o bloqueada).
 * Funciones puras (sin Electron) para poder probarlas.
 */
const { enHorario } = require('./auto');

const TRANSICIONES = [
  ['ninguna', 'Sin transición'], ['disolver', 'Disolver'], ['desvanecer', 'Desvanecer (a negro)'], ['deslizar', 'Deslizar ←'],
  ['deslizarArriba', 'Deslizar ↑'], ['empujar', 'Empujar'], ['zoom', 'Zoom'], ['rotar', 'Rotar'], ['voltear', 'Voltear'],
  ['barrido', 'Barrido'], ['circulo', 'Círculo'], ['persiana', 'Persiana'],
];

/*
 * alertas: { activo, diseno, margen: 3, reglas: [{ metrica, mayorQue, activo }] }
 * Se activa cuando una regla se cumple; se apaga cuando todas bajan "margen" por debajo de su limite
 * (asi no parpadea si la temperatura ronda el limite).
 */
function evaluarAlerta(cfg, datos, activaAntes) {
  if (!cfg || !cfg.activo || !datos) return { activa: false };
  const margen = Number(cfg.margen) >= 0 ? Number(cfg.margen) : 3;
  const reglas = (cfg.reglas || []).filter((r) => r && r.activo !== false && r.metrica && Number.isFinite(Number(r.mayorQue)));
  for (const r of reglas) {
    const v = datos[r.metrica];
    if (v == null) continue;
    const limite = Number(r.mayorQue) - (activaAntes ? margen : 0);
    if (v > limite) return { activa: true, regla: r, valor: v };
  }
  return { activa: false };
}

/*
 * carrusel: { id, nombre, disenos: [...], segundos, transicion: { tipo, ms } }
 * estado: { id, idx, desde }. Devuelve el diseno que toca y actualiza el estado.
 */
function pasoCarrusel(car, estado, ahora, existe = () => true) {
  const lista = (car && Array.isArray(car.disenos) ? car.disenos : []).filter(existe);
  if (!lista.length) return null;
  if (estado.id !== car.id || estado.idx == null) { estado.id = car.id; estado.idx = 0; estado.desde = ahora; }
  const ms = Math.max(3, Number(car.segundos) || 30) * 1000;
  if (ahora - estado.desde >= ms) { estado.idx = (estado.idx + 1) % lista.length; estado.desde = ahora; }
  if (estado.idx >= lista.length) estado.idx = 0;
  return lista[estado.idx];
}

/*
 * noche:   { activo, desde: 'HH:MM', hasta: 'HH:MM', brillo: 0-100 }
 * apagado: { bloqueo: bool, inactivoMin: 0 = nunca }
 * senal:   { bloqueado, inactivoSeg, jugando, musica }
 * -> { brilloMax: n | null, negro: bool, motivo }
 */
function evaluarPantalla(noche, apagado, senal, fecha = new Date()) {
  const ap = apagado || {};
  const ocupado = senal.jugando || senal.musica; // con mando o musica no hay teclado/raton, pero si estas
  if (ap.bloqueo && senal.bloqueado) return { brilloMax: null, negro: true, motivo: 'PC bloqueada' };
  if (Number(ap.inactivoMin) > 0 && !ocupado && senal.inactivoSeg >= Number(ap.inactivoMin) * 60) return { brilloMax: null, negro: true, motivo: 'PC inactiva' };
  if (noche && noche.activo && enHorario(noche, fecha)) return { brilloMax: Math.max(0, Math.min(100, Number(noche.brillo) || 0)), negro: false, motivo: 'modo noche' };
  return { brilloMax: null, negro: false, motivo: '' };
}

module.exports = { evaluarAlerta, pasoCarrusel, evaluarPantalla, TRANSICIONES };
