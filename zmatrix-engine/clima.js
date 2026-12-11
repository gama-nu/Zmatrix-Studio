'use strict';
/**
 * Clima actual de una ciudad (Open-Meteo: gratis y sin registro). Se consulta cada 15 minutos y solo
 * mientras el diseno usa algo del clima. La ciudad (lat/lon) se elige en Ajustes de la app.
 * Metricas: climaTemp, climaSensacion, climaHumedad, climaViento, climaMax, climaMin, climaLluvia (%),
 * climaCodigo (codigo WMO) y climaDia (1 de dia, 0 de noche).
 */
const { createCanvas } = require('@napi-rs/canvas');

const CADA_MS = 15 * 60 * 1000;

// Codigo WMO -> { texto, icono } (icono: sol, parcial, nube, niebla, llovizna, lluvia, nieve, tormenta)
function describirClima(codigo, dia = 1) {
  const c = Number(codigo);
  const t = (texto, icono) => ({ texto, icono });
  if (c === 0) return t(dia ? 'Despejado' : 'Noche despejada', 'sol');
  if (c === 1 || c === 2) return t('Parcialmente nublado', 'parcial');
  if (c === 3) return t('Nublado', 'nube');
  if (c === 45 || c === 48) return t('Niebla', 'niebla');
  if (c >= 51 && c <= 57) return t('Llovizna', 'llovizna');
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return t(c >= 65 || c === 82 ? 'Lluvia fuerte' : 'Lluvia', 'lluvia');
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return t('Nieve', 'nieve');
  if (c >= 95) return t('Tormenta', 'tormenta');
  return t('—', 'nube');
}

class Clima {
  constructor({ lat, lon, sim = false } = {}) {
    this.lat = lat; this.lon = lon; this.sim = sim;
    this.datos = {};
    this.error = '';
    this.timer = null;
  }

  iniciar() {
    if (this.sim) { this.datos = { climaTemp: 24.5, climaSensacion: 26, climaHumedad: 48, climaViento: 11, climaMax: 29, climaMin: 15, climaLluvia: 20, climaCodigo: 2, climaDia: 1 }; return; }
    if (this.lat == null || this.lon == null) { this.error = 'sin ciudad elegida'; return; }
    this.consultar();
    this.timer = setInterval(() => this.consultar(), CADA_MS);
  }

  async consultar() {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + this.lat + '&longitude=' + this.lon
      + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day'
      + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const a = j.current || {}, d = j.daily || {};
      const primero = (x) => (Array.isArray(x) ? x[0] : null);
      this.datos = {
        climaTemp: a.temperature_2m, climaSensacion: a.apparent_temperature, climaHumedad: a.relative_humidity_2m,
        climaViento: a.wind_speed_10m, climaCodigo: a.weather_code, climaDia: a.is_day,
        climaMax: primero(d.temperature_2m_max), climaMin: primero(d.temperature_2m_min), climaLluvia: primero(d.precipitation_probability_max),
      };
      if (this.error) console.log('Clima: de nuevo en linea');
      this.error = '';
    } catch (e) {
      if (e.message !== this.error) console.warn('Aviso: no pude consultar el clima (' + e.message + '); se reintenta en 15 min');
      this.error = e.message;
    }
  }

  detener() { clearInterval(this.timer); this.timer = null; }
}

/* Icono del clima dibujado (sin imagenes): centrado en x,y, de tamano t */
function dibujarIconoClima(c, tipo, x, y, t, { color = '#FFFFFF', acento = '#FFC23D', dia = 1, grosor = 1 } = {}) {
  const u = t / 100;
  c.save();
  c.translate(x - t / 2, y - t / 2);
  c.scale(u, u);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const sol = (cx, cy, r, rayos = true) => {
    if (!dia) { // luna
      c.save();
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
      c.fillStyle = acento;
      c.beginPath(); c.rect(cx - r * 2, cy - r * 2, r * 4, r * 4);
      c.arc(cx + r * 0.45, cy - r * 0.35, r * 0.85, 0, Math.PI * 2, true); // hueco: media luna
      c.fill();
      c.restore();
      return;
    }
    c.fillStyle = acento; c.strokeStyle = acento; c.lineWidth = 5 * grosor;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    if (rayos) for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35); c.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75); c.stroke();
    }
  };
  const nube = (dy = 0, col = color) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(34, 58 + dy, 16, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(50, 42 + dy, 22, Math.PI, Math.PI * 1.85);
    c.arc(70, 52 + dy, 15, Math.PI * 1.3, Math.PI * 0.5);
    c.closePath();
    c.fill();
  };
  const gotas = (n, col, largo) => {
    c.strokeStyle = col; c.lineWidth = 5 * grosor;
    for (let k = 0; k < n; k++) { const gx = 34 + k * (36 / Math.max(1, n - 1)); c.beginPath(); c.moveTo(gx, 80); c.lineTo(gx - 4, 80 + largo); c.stroke(); }
  };
  switch (tipo) {
    case 'sol': sol(50, 50, 20); break;
    case 'parcial': sol(64, 36, 15); nube(8); break;
    case 'nube': nube(4); break;
    case 'niebla': nube(-6); c.strokeStyle = color; c.lineWidth = 5 * grosor; for (const yy of [72, 84]) { c.beginPath(); c.moveTo(22, yy); c.lineTo(78, yy); c.stroke(); } break;
    case 'llovizna': nube(-4); gotas(3, '#7CC8FF', 8); break;
    case 'lluvia': nube(-4); gotas(4, '#4DA6FF', 14); break;
    case 'nieve': nube(-4); c.fillStyle = '#FFFFFF'; for (const [sx, sy] of [[34, 84], [50, 90], [66, 84]]) { c.beginPath(); c.arc(sx, sy, 4.5, 0, Math.PI * 2); c.fill(); } break;
    case 'tormenta': nube(-6, '#B8BEC8'); c.fillStyle = acento; c.beginPath(); c.moveTo(54, 62); c.lineTo(40, 84); c.lineTo(50, 84); c.lineTo(44, 100); c.lineTo(64, 76); c.lineTo(54, 76); c.lineTo(60, 62); c.closePath(); c.fill(); break;
    default: nube();
  }
  c.restore();
}

module.exports = { Clima, describirClima, dibujarIconoClima, createCanvas };
