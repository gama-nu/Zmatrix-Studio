'use strict';
/*
 * Cliente para la app: arranca el servicio del motor en un proceso aparte y lo controla.
 *
 *   const { ClienteMotor } = require('./cliente');
 *   const m = new ClienteMotor();
 *   m.on('cuadro', (jpeg, sin) => ...)       vista previa (sin: elemento que no trae, o null)
 *   m.on('estado', (usb, motivo) => ...)     LCD: conectando/conectado/esperando/reconectando
 *   m.on('stats', (s) => ...)                fps, KB, regularidad, modo juego
 *   await m.iniciar(diseno, { baseDir })
 *   m.diseno(nuevoDiseno)                    cada cambio del editor
 *   const cajas = await m.limites()          para seleccionar/arrastrar elementos
 *   await m.detener()
 */
const path = require('path');
const { fork } = require('child_process');
const EventEmitter = require('events');

class ClienteMotor extends EventEmitter {
  // opc.execPath: desde Electron, process.execPath con env ELECTRON_RUN_AS_NODE=1 (lo corre como Node)
  // opc.env: variables extra para el proceso (p. ej. pruebas)
  // opc.registro(linea): recibe cada linea que el motor escribe en consola (para el archivo de registro)
  constructor(opc = {}) {
    super();
    this.opc = opc;
    this.pendientes = new Map();
    this.n = 0;
  }

  iniciar(diseno, opc = {}) {
    this.proc = fork(path.join(__dirname, 'servicio.js'), [], {
      serialization: 'advanced', // permite mandar Buffers (los JPEG) sin convertirlos a texto
      execPath: this.opc.execPath,
      execArgv: this.opc.execArgv || [], // desde Electron no debe heredar sus argumentos
      env: { ...process.env, ...(this.opc.env || {}) },
      stdio: this.opc.registro ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'inherit', 'inherit', 'ipc'],
      windowsHide: true, // sin ventana de consola en Windows
    });
    if (this.opc.registro) {
      for (const flujo of [this.proc.stdout, this.proc.stderr]) {
        let resto = '';
        flujo.setEncoding('utf8');
        flujo.on('data', (d) => {
          const lineas = (resto + d).split(/\r?\n/);
          resto = lineas.pop();
          for (const l of lineas) if (l.trim()) this.opc.registro(l);
        });
      }
    }
    this.proc.on('message', (m) => this.recibir(m));
    this.proc.on('exit', (code) => {
      for (const [, p] of this.pendientes) p.rej(new Error('el servicio del motor termino'));
      this.pendientes.clear();
      this.emit('salida', code);
    });
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('el servicio no respondio')), 20000);
      this.once('listo', (info) => { clearTimeout(t); res(info); });
      this.once('error', (msg) => { clearTimeout(t); rej(new Error(msg)); });
      this.mandar({ cmd: 'iniciar', diseno, ...opc });
    });
  }

  recibir(m) {
    switch (m.ev) {
      case 'cuadro': this.emit('cuadro', Buffer.from(m.jpeg), m.sin != null ? m.sin : null); break;
      case 'estado': this.emit('estado', m.usb, m.motivo); break;
      case 'respuesta': {
        const p = this.pendientes.get(m.id);
        if (!p) return;
        this.pendientes.delete(m.id);
        if (m.error) p.rej(new Error(m.error)); else p.res(m.datos);
        break;
      }
      case 'error': this.emit('error', m.mensaje); break;
      default: this.emit(m.ev, m);
    }
  }

  mandar(m) { if (this.proc && this.proc.connected) this.proc.send(m); }

  consultar(que, extra = {}) {
    const id = ++this.n;
    return new Promise((res, rej) => {
      this.pendientes.set(id, { res, rej });
      this.mandar({ ...extra, cmd: 'consulta', id, que });
    });
  }

  // transicion (opcional): { tipo: 'disolver' | 'deslizar' | ..., ms }
  diseno(d, transicion) { this.mandar({ cmd: 'diseno', diseno: d, transicion: transicion || undefined }); }
  // { brilloMax: 0-100 | null, negro: bool }
  pantalla(p) { this.mandar({ cmd: 'pantalla', pantalla: p }); }
  lcd(activo) { this.mandar({ cmd: 'lcd', activo }); }
  previa(activa, fps) { this.mandar({ cmd: 'previa', activa, fps }); }
  recargarFondo() { this.mandar({ cmd: 'recargarFondo' }); }
  audio(datos) { this.mandar({ cmd: 'audio', audio: datos }); } // { bandas[64], onda[256], nivel, silencio }
  datos(d) { this.mandar({ cmd: 'datos', datos: d }); }
  sensoresApp(d) { this.mandar({ cmd: 'sensoresApp', datos: d }); } // con diseno.sensores.origen = 'app'
  pedir(que) { this.mandar({ cmd: 'pedir', que }); } // { clima, medios }: leerlos aunque el diseno no los use
  entorno() { return this.consultar('entorno'); } // { clima: {...}, cancion: { titulo, ..., progreso, portada: marca } | null }
  portada() { return this.consultar('portada'); } // la imagen (Buffer) de la portada
  cuadroExterno(rgba) { this.mandar({ cmd: 'cuadro', rgba }); }
  limites() { return this.consultar('limites'); }
  // recorte PNG (base64) de un elemento con fondo transparente: { png, x, y, ancho, alto }
  sprite(indice) { return this.consultar('sprite', { indice }); }
  // JPEG (base64) de tam x tam de cualquier diseno, sin tocar el LCD (galeria)
  iconos() { return this.consultar('iconos'); } // vistas previas de los iconos para el selector
  miniatura(diseno, tam = 240) { return this.consultar('miniatura', { diseno, tam }); }
  // el diseno con otra forma: ver formas.js. modo: 'auto' | 'entero'
  forma(diseno, forma, modo) { return this.consultar('forma', { diseno, forma, modo }); }
  ocultarPrevia(indices) { this.mandar({ cmd: 'ocultarPrevia', indice: indices == null ? null : indices }); } // uno o una lista
  sensores() { return this.consultar('sensores'); }
  listaSensores() { return this.consultar('listaSensores'); }
  estadoLcd() { return this.consultar('lcd'); }
  fuentes() { return this.consultar('fuentes'); }

  detener() {
    return new Promise((res) => {
      if (!this.proc || this.proc.exitCode !== null) return res();
      this.proc.once('exit', () => res());
      this.mandar({ cmd: 'detener' });
      setTimeout(() => { try { this.proc.kill(); } catch (_) {} }, 3000);
    });
  }
}

module.exports = { ClienteMotor };
