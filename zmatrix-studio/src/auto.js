'use strict';
/*
 * Cambio automatico de diseno: reglas en orden de prioridad (la primera que se cumple gana).
 *   { tipo: 'juego',   diseno, activo }            hay un juego al frente (FPS detectados)
 *   { tipo: 'musica',  diseno, activo }            suena algo en la PC
 *   { tipo: 'horario', desde: 'HH:MM', hasta: 'HH:MM', diseno, activo }   (puede cruzar la medianoche)
 * Si ninguna se cumple, el diseno "normal" (predeterminado).
 * Juego y musica se sostienen unos segundos despues de terminar (pausas de carga, silencios entre
 * canciones) para que el LCD no este cambiando a cada rato.
 */
const SOSTENER_MS = { juego: 10000, musica: 8000 };

const aMinutos = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1] % 24) * 60 + (+m[2] % 60) : null; };

function enHorario(regla, fecha) {
  const a = aMinutos(regla.desde), b = aMinutos(regla.hasta);
  if (a == null || b == null || a === b) return false;
  const m = fecha.getHours() * 60 + fecha.getMinutes();
  return a < b ? m >= a && m < b : m >= a || m < b; // b < a: cruza la medianoche
}

/*
 * auto: { activo, predeterminado, reglas: [...] }
 * senales: { ultimoJuego: ms|null, ultimaMusica: ms|null }   (momento en que se detecto por ultima vez)
 * Devuelve { diseno, regla } (regla = indice o null si es el normal), o null si no hay nada que hacer.
 */
function evaluar(auto, senales, ahora = Date.now(), existe = () => true) {
  if (!auto || !auto.activo) return null;
  const reglas = Array.isArray(auto.reglas) ? auto.reglas : [];
  for (let i = 0; i < reglas.length; i++) {
    const r = reglas[i];
    if (!r || r.activo === false || !r.diseno || !existe(r.diseno)) continue;
    let cumple = false;
    if (r.tipo === 'juego') cumple = senales.ultimoJuego != null && ahora - senales.ultimoJuego < SOSTENER_MS.juego;
    else if (r.tipo === 'musica') cumple = senales.ultimaMusica != null && ahora - senales.ultimaMusica < SOSTENER_MS.musica;
    else if (r.tipo === 'horario') cumple = enHorario(r, new Date(ahora));
    if (cumple) return { diseno: r.diseno, regla: i };
  }
  return auto.predeterminado && existe(auto.predeterminado) ? { diseno: auto.predeterminado, regla: null } : null;
}

const usaReglaMusica = (auto) => !!(auto && auto.activo && (auto.reglas || []).some((r) => r && r.tipo === 'musica' && r.activo !== false));

module.exports = { evaluar, enHorario, usaReglaMusica, SOSTENER_MS };
