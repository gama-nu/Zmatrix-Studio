'use strict';
/*
 * Conexion USB con el LCD, resistente a desconexiones.
 *
 * Solo hace lo mismo que MasterCenter para esta pantalla: abrir el dispositivo, comando de
 * brillo/angulo, comando 05 01 y frames JPEG. NO existe aqui ninguna funcion de reinicio,
 * descarga de archivos ni cambio de firmware.
 *
 * Si el LCD se pierde (suspension de la PC, cable, otro programa lo tiene abierto), la conexion
 * no lanza errores hacia el motor: pasa a "reconectando", reintenta sola y, al volver, repite la
 * secuencia de arranque (brillo/angulo + 05 01) igual que MasterCenter.
 *
 * Estados (evento 'estado'): 'conectando' | 'conectado' | 'esperando' (no esta o esta ocupado)
 *                            | 'reconectando' (se perdio) | 'cerrado'
 */
const EventEmitter = require('events');
const P = require('./protocolo');

const VID = 0x38c1;
const PID = 0x000a;
const EP_IMG = 0x02;
const EP_CMD = 0x04;

function motivoLegible(err) {
  const m = String((err && err.message) || err);
  if (/ACCESS|BUSY/.test(m)) return 'ocupado por otro programa (cierra MasterCenter)';
  if (/NOT_FOUND|NO_DEVICE|no se encontro/i.test(m)) return 'no conectado';
  if (/TIMED_OUT|TIMEOUT/.test(m)) return 'dejo de responder (suspension o cable)';
  return m;
}

class ConexionLCD extends EventEmitter {
  /*
   * opc.usbLib: modulo "usb" (se puede reemplazar en pruebas)
   * opc.reintentoMs: espera entre intentos de reconexion
   * opc.timeoutMs: limite por transferencia. Un frame tarda 3-25 ms; 3 s detecta rapido una
   *   conexion muerta (antes eran 30 s y al despertar de la suspension el motor se detenia).
   */
  constructor(opc = {}) {
    super();
    this.usbLib = opc.usbLib || null;
    this.reintentoMs = opc.reintentoMs || 1500;
    this.timeoutMs = opc.timeoutMs || 3000;
    this.estado = 'cerrado';
    this.motivo = '';
    this.angulo = 0;
    this.brillo = 100;
    this.vivo = false;
    this.reconexiones = 0;
    this.dev = null;
    this.timer = null;
  }

  get listo() { return this.estado === 'conectado'; }

  ponerEstado(estado, motivo = '') {
    if (estado === this.estado && motivo === this.motivo) return;
    this.estado = estado;
    this.motivo = motivo;
    this.emit('estado', estado, motivo);
  }

  lib() {
    if (!this.usbLib) {
      try { this.usbLib = require('usb'); } catch (e) { throw new Error('Falta el paquete "usb". Ejecuta: npm install'); }
    }
    return this.usbLib;
  }

  // Arranca y no regresa error aunque el LCD no este: queda esperandolo
  async iniciar(angulo = 0, brillo = 100) {
    this.angulo = angulo;
    this.brillo = brillo;
    this.vivo = true;
    await this.conectar();
  }

  async conectar() {
    if (!this.vivo) return false;
    clearTimeout(this.timer);
    this.ponerEstado(this.reconexiones ? 'reconectando' : 'conectando', this.motivo);
    try {
      const dev = this.lib().findByIds(VID, PID);
      if (!dev) throw new Error('LIBUSB_ERROR_NO_DEVICE: no se encontro 38C1:000A');
      dev.open();
      const iface = dev.interface(0);
      try {
        iface.claim();
      } catch (e) {
        try { dev.close(); } catch (_) {}
        throw e;
      }
      this.dev = dev;
      this.iface = iface;
      this.epImg = iface.endpoint(EP_IMG);
      this.epCmd = iface.endpoint(EP_CMD);
      this.epImg.timeout = this.timeoutMs;
      this.epCmd.timeout = this.timeoutMs;
      // misma secuencia de arranque que MasterCenter
      await this.tx(this.epCmd, P.cmdBrilloAngulo(this.angulo, this.brillo));
      await this.tx(this.epCmd, P.cmdInicio05());
      this.ponerEstado('conectado');
      return true;
    } catch (e) {
      await this.soltar();
      this.ponerEstado(this.reconexiones ? 'reconectando' : 'esperando', motivoLegible(e));
      this.programarReintento();
      return false;
    }
  }

  programarReintento() {
    if (!this.vivo) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.conectar(), this.reintentoMs);
  }

  tx(ep, buf) {
    if (!ep) return Promise.reject(Object.assign(new Error('LCD cerrado'), { cerrado: true }));
    return new Promise((res, rej) => ep.transfer(buf, (err) => (err ? rej(err) : res())));
  }

  // Cualquier fallo de transferencia: se suelta el dispositivo y se reintenta en segundo plano
  async fallo(err) {
    if (this.estado !== 'conectado' || !this.vivo || (err && err.cerrado)) return; // al cerrar no es una falla
    this.reconexiones++;
    this.ponerEstado('reconectando', motivoLegible(err));
    this.emit('perdido', err);
    await this.soltar();
    this.programarReintento();
  }

  // Libera la interfaz sin colgarse si el dispositivo ya no existe
  soltar() {
    const { dev, iface } = this;
    this.dev = this.iface = this.epImg = this.epCmd = null;
    if (!dev) return Promise.resolve();
    return new Promise((res) => {
      let hecho = false;
      const fin = () => { if (hecho) return; hecho = true; try { dev.close(); } catch (_) {} res(); };
      setTimeout(fin, 1000);
      try { iface.release(true, fin); } catch (_) { fin(); }
    });
  }

  // Devuelve true si el frame llego; false si no hay conexion (el motor sigue sin detenerse)
  async enviarFrame(jpeg) {
    if (!this.listo || !this.vivo) return false;
    const envio = (async () => {
      try {
        for (const p of P.buildFramePackets(jpeg)) await this.tx(this.epImg, p);
        return true;
      } catch (e) {
        await this.fallo(e);
        return false;
      }
    })();
    this.enviando = envio;
    try { return await envio; } finally { if (this.enviando === envio) this.enviando = null; }
  }

  async setBrilloAngulo(angulo, brillo) {
    this.angulo = angulo;
    this.brillo = brillo;
    if (!this.listo) return false; // se aplicara al reconectar
    try {
      await this.tx(this.epCmd, P.cmdBrilloAngulo(angulo, brillo));
      return true;
    } catch (e) {
      await this.fallo(e);
      return false;
    }
  }

  async cerrar() {
    this.vivo = false;
    clearTimeout(this.timer);
    // deja terminar el cuadro que se esta enviando (asi no queda a medias ni se reporta como falla)
    if (this.enviando) await Promise.race([this.enviando.catch(() => {}), new Promise((r) => setTimeout(r, 1000))]);
    await this.soltar();
    this.ponerEstado('cerrado');
  }
}

// Compatibilidad con la version anterior: abrir() devuelve una conexion lista para iniciar()
function abrir(opc) { return new ConexionLCD(opc); }

module.exports = { ConexionLCD, abrir, motivoLegible, VID, PID };
