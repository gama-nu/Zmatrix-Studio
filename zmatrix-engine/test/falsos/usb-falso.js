// Imita el modulo "usb" con un LCD que se puede ocupar, desconectar y volver a conectar
class UsbFalso {
  constructor() { this.presente = true; this.ocupado = false; this.colgado = false; this.envios = []; }
  findByIds(vid, pid) {
    if (!this.presente || vid !== 0x38c1 || pid !== 0x000a) return null;
    const u = this;
    return {
      open() {},
      close() {},
      interface() {
        return {
          claim() { if (u.ocupado) throw new Error('LIBUSB_ERROR_ACCESS'); },
          release(_c, cb) { setImmediate(cb); },
          endpoint(n) {
            return {
              timeout: 0,
              transfer(buf, cb) {
                // dispositivo perdido: la transferencia expira (como al despertar de la suspension)
                if (u.colgado || !u.presente) return setTimeout(() => cb(new Error('LIBUSB_TRANSFER_TIMED_OUT')), 20);
                u.envios.push({ ep: n, buf });
                setImmediate(cb);
              },
            };
          },
        };
      },
    };
  }
  comandos(cmd) { return this.envios.filter((e) => e.ep === 0x04 && e.buf[2] === cmd).length; }
  frames() { return this.envios.filter((e) => e.ep === 0x02 && e.buf.toString('ascii', 0, 5) === 'Start').length; }
}
module.exports = { UsbFalso };
