'use strict';
/*
 * Captura del audio de la PC para las visualizaciones de musica.
 * Usa una ventana oculta (WebAudio) que solo existe mientras el diseno del LCD tiene un elemento
 * "musica" (o un dato que depende de ella): sin musica en el diseno no se captura nada ni se gasta memoria.
 * El audio se toma con el "loopback" de Windows (lo mismo que suena en las bocinas/audifonos).
 */
const path = require('path');
const { BrowserWindow, session, desktopCapturer, ipcMain } = require('electron');

const PARTICION = 'zmatrix-audio';

class CapturaAudio {
  constructor({ alDatos, alEstado, archivoPrueba, alVentana } = {}) {
    this.alDatos = alDatos || (() => {});
    this.alEstado = alEstado || (() => {});
    this.archivoPrueba = archivoPrueba || null;
    this.alVentana = alVentana || null; // (webContents) para registrar sus errores
    this.win = null;
    this.estado = { estado: 'apagado' };
    this.preparado = false;
  }

  preparar() {
    if (this.preparado) return;
    this.preparado = true;
    // la ventana de captura pide "pantalla + audio": se responde sin preguntar con el audio del sistema
    session.fromPartition(PARTICION).setDisplayMediaRequestHandler((_req, responder) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then((fuentes) => responder({ video: fuentes[0], audio: 'loopback' }))
        .catch(() => responder({}));
    });
    ipcMain.on('audio:datos', (ev, d) => { if (this.win && ev.sender === this.win.webContents) this.alDatos(d); });
    ipcMain.on('audio:estado', (ev, e) => {
      if (!this.win || ev.sender !== this.win.webContents) return;
      this.estado = e;
      this.alEstado(e);
    });
  }

  get activa() { return !!(this.win && !this.win.isDestroyed()); }

  iniciar() {
    if (this.activa) return;
    this.preparar();
    this.win = new BrowserWindow({
      show: false, width: 120, height: 80, skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, 'audio', 'preload-audio.js'),
        partition: PARTICION, contextIsolation: true, nodeIntegration: false, sandbox: true,
        backgroundThrottling: false, // oculta debe seguir a 30 Hz
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    const w = this.win;
    if (this.alVentana) this.alVentana(w.webContents);
    w.on('closed', () => { if (this.win === w) this.win = null; });
    w.webContents.on('render-process-gone', () => { this.estado = { estado: 'error', mensaje: 'la captura se cerró' }; this.alEstado(this.estado); });
    const query = this.archivoPrueba ? { archivo: 'file://' + this.archivoPrueba } : undefined;
    w.loadFile(path.join(__dirname, 'audio', 'captura.html'), { query });
    this.estado = { estado: 'iniciando' };
    this.alEstado(this.estado);
  }

  detener() {
    if (this.activa) this.win.destroy();
    this.win = null;
    if (this.estado.estado !== 'apagado') { this.estado = { estado: 'apagado' }; this.alEstado(this.estado); }
  }
}

const usaMusica = (d) => !!(d && Array.isArray(d.elementos) && d.elementos.some((e) => e && e.activo !== false && (e.tipo === 'musica' || [e, e.visibleSi, e.ocultarSi].some((x) => x && x.metrica === 'musica'))));

module.exports = { CapturaAudio, usaMusica };
