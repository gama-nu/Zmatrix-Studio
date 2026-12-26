'use strict';
/**
 * Cancion que suena en Windows (titulo, artista, album, avance y portada) para los elementos
 * "cancion", "portada" y la metrica "cancionProgreso". Lo lee herramientas\medios.ps1, que solo
 * consulta el panel de medios de Windows (no controla la reproduccion).
 * Solo corre mientras el diseno usa alguno de esos elementos. Con sensores simulados inventa una.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const SCRIPT = path.join(__dirname, 'herramientas', 'medios.ps1');

class Medios {
  constructor({ sim = false } = {}) {
    this.sim = sim;
    this.info = { estado: 'ninguna', titulo: '', artista: '', album: '', app: '' };
    this.tInfo = 0;
    this.portada = null;     // Buffer de la imagen (jpg/png) o null
    this.vPortada = 0;       // sube cada vez que cambia la portada
    this.marca = Date.now().toString(36); // con vPortada, distingue las portadas aunque el lector se vuelva a crear
    this.proc = null;
    this.vivo = false;
    this.error = '';
    this.reintentos = 0;
  }

  iniciar() {
    if (this.vivo) return;
    this.vivo = true;
    if (this.sim) { this.simular(); return; }
    if (process.platform !== 'win32' || !fs.existsSync(SCRIPT)) return;
    this.lanzar();
  }

  lanzar() {
    if (!this.vivo) return;
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let resto = '';
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (d) => {
      const lineas = (resto + d).split(/\r?\n/);
      resto = lineas.pop();
      for (const l of lineas) this.recibir(l);
    });
    this.proc.stderr.on('data', (d) => { this.error = (this.error + d).slice(-2000); });
    this.proc.on('error', (e) => { this.error = e.message; });
    this.proc.on('exit', (code) => {
      this.proc = null;
      if (!this.vivo) return;
      // se cerro solo: se reintenta con espera creciente (10 s, 20 s... hasta 2 min)
      this.reintentos++;
      if (this.reintentos === 1 || this.reintentos % 10 === 0) console.warn('Aviso: el lector de la cancion actual se cerro (codigo ' + code + ')' + (this.error ? ': ' + this.error.trim().split('\n').pop() : ''));
      this.timer = setTimeout(() => this.lanzar(), Math.min(120000, 10000 * this.reintentos));
    });
  }

  recibir(l) {
    l = l.replace(/^\uFEFF/, '').trim();
    if (!l.startsWith('{')) return;
    let o;
    try { o = JSON.parse(l); } catch (_) { return; }
    if (o.error && o.error !== this.ultError) { this.ultError = o.error; console.warn('Aviso: cancion actual: ' + o.error); }
    if (o.error && !o.titulo) { this.error = o.error; return; }
    this.reintentos = 0;
    // la portada solo viaja cuando cambia (el script compara su huella); "" = ya no hay portada
    if (o.portada != null) {
      this.portada = o.portada ? Buffer.from(o.portada, 'base64') : null;
      this.vPortada++;
    }
    delete o.portada;
    // al registro: que paso con la portada, solo cuando cambia (no en cada lectura)
    if (o.infoPortada && o.infoPortada !== this.ultInfoPortada) {
      this.ultInfoPortada = o.infoPortada;
      const txt = 'Portada de «' + (o.titulo || '?') + '» (' + (o.app || '?') + '): ' + o.infoPortada;
      if (/^ok /.test(o.infoPortada)) console.log(txt); else console.warn('Aviso: ' + txt);
    }
    delete o.infoPortada;
    this.info = { estado: 'ninguna', titulo: '', artista: '', album: '', app: '', ...o };
    this.tInfo = Date.now();
  }

  // Cancion inventada (pruebas y vista previa sin Windows)
  simular() {
    const { createCanvas } = require('@napi-rs/canvas');
    const c = createCanvas(160, 160), k = c.getContext('2d');
    const g = k.createLinearGradient(0, 0, 160, 160);
    g.addColorStop(0, '#FF3D7F'); g.addColorStop(1, '#3D5BFF');
    k.fillStyle = g; k.fillRect(0, 0, 160, 160);
    k.fillStyle = 'rgba(255,255,255,0.85)'; k.beginPath(); k.arc(80, 80, 34, 0, Math.PI * 2); k.fill();
    k.fillStyle = '#1a1a2e'; k.beginPath(); k.arc(80, 80, 9, 0, Math.PI * 2); k.fill();
    this.portada = c.toBuffer('image/png');
    this.vPortada++;
    const t0 = Date.now();
    this.info = { estado: 'Playing', titulo: 'Midnight Drive (Extended Mix)', artista: 'Neon Avenue', album: 'Night City', app: 'Spotify.exe', pos: 64, dur: 215, act: 0 };
    this.tInfo = t0;
  }

  // Lo que se muestra ahora (texto vacio si no suena nada)
  get actual() {
    const i = this.info;
    return { ...i, sonando: !!i.titulo && i.estado !== 'ninguna' && i.estado !== 'Closed' };
  }

  // Avance 0..100 (se calcula entre lecturas para que la barra avance suave)
  progreso() {
    const i = this.info;
    if (!i.dur || !(i.dur > 0)) return null;
    let pos = i.pos || 0;
    if (i.estado === 'Playing') pos += (i.act || 0) + (Date.now() - this.tInfo) / 1000;
    if (this.sim) pos = ((Date.now() - this.tInfo) / 1000 + (i.pos || 0)) % i.dur;
    return Math.max(0, Math.min(100, (pos / i.dur) * 100));
  }

  detener() {
    this.vivo = false;
    clearTimeout(this.timer);
    if (this.proc) { try { this.proc.kill(); } catch (_) {} this.proc = null; }
  }
}

// "{titulo} - {artista}" -> texto con los datos de la cancion
function formatearCancion(formato, a) {
  return String(formato || '{titulo}').replace(/\{(titulo|artista|album|app)\}/g, (_, k) => {
    let v = a[k] || '';
    if (k === 'app') v = v.replace(/\.exe$/i, '').split(/[!_.]/).filter(Boolean).pop() || v;
    return v;
  }).replace(/^\s*[-·|•]\s*|\s*[-·|•]\s*$/g, '').trim();
}

module.exports = { Medios, formatearCancion };
