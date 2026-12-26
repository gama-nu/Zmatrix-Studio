'use strict';
/**
 * Clima actual de una ciudad (Open-Meteo: gratis y sin registro). Se consulta cada 15 minutos y solo
 * mientras el diseno usa algo del clima. La ciudad (lat/lon) se elige en Ajustes de la app.
 * Metricas: climaTemp, climaSensacion, climaHumedad, climaViento, climaMax, climaMin, climaLluvia (%),
 * climaCodigo (codigo WMO) y climaDia (1 de dia, 0 de noche).
 */
const { describirClima, dibujarIconoClima } = require('./icono-clima');

const CADA_MS = 15 * 60 * 1000;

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
    this.timer = setInterval(() => this.consultar(), CADA_MS);
    this.consultar();
  }

  async consultar() {
    clearTimeout(this.otra);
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
      if (e.message !== this.error) console.warn('Aviso: no pude consultar el clima (' + e.message + '); se reintenta en 1 min');
      this.error = e.message;
      if (this.timer) this.otra = setTimeout(() => this.consultar(), 60000); // al encender la PC la red tarda en estar lista
    }
  }

  detener() { clearInterval(this.timer); clearTimeout(this.otra); this.timer = null; }
}

module.exports = { Clima, describirClima, dibujarIconoClima };
