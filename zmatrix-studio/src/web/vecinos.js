'use strict';
/*
 * Direccion MAC de un equipo de la red, por la tabla de vecinos del sistema. Solo sirve como segunda pista para reconocer
 * a un navegador que perdio su marca (ver dispositivos.js): los telefonos nuevos usan una MAC inventada por red, y si dos
 * direcciones IP comparten MAC (un repetidor) no se sabe de quien es, asi que no se usa.
 */
const fs = require('fs');
const { execFile } = require('child_process');

function interpretar(texto) {
  const deIp = new Map(), veces = new Map();
  for (const l of String(texto).split(/\r?\n/)) {
    const m = /^\s*(\d{1,3}(?:\.\d{1,3}){3})\s.*?\b([0-9a-f]{2}(?:[-:][0-9a-f]{2}){5})\b/i.exec(l);
    if (!m) continue;
    const mac = m[2].toLowerCase().replace(/-/g, ':');
    if (mac === '00:00:00:00:00:00' || parseInt(mac.slice(0, 2), 16) & 1 || deIp.has(m[1])) continue; // sin resolver o de grupo
    deIp.set(m[1], mac);
    veces.set(mac, (veces.get(mac) || 0) + 1);
  }
  for (const [ip, mac] of deIp) if (veces.get(mac) > 1) deIp.delete(ip);
  return deIp;
}
const leerTabla = () => new Promise((res) => {
  if (process.platform === 'win32') execFile('arp', ['-a'], { windowsHide: true, timeout: 3000 }, (err, sal) => res(err ? '' : sal));
  else fs.readFile('/proc/net/arp', 'utf8', (err, t) => res(err ? '' : t));
});

class Vecinos {
  constructor(leer = leerTabla) { Object.assign(this, { leer, tabla: new Map(), cuando: -Infinity, leyendo: null }); }
  // MAC de esa IP o null. Un equipo que se acaba de conectar ya esta en la tabla
  async mac(ip) {
    const edad = Date.now() - this.cuando;
    if (edad > (this.tabla.has(ip) ? 60000 : 5000)) {
      this.leyendo = this.leyendo || this.leer().then((t) => { this.tabla = interpretar(t); this.cuando = Date.now(); this.leyendo = null; });
      await this.leyendo;
    }
    return this.tabla.get(ip) || null;
  }
}

module.exports = { Vecinos, interpretar };
