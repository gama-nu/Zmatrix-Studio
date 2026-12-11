'use strict';
/*
 * Protocolo del LCD MasterLiquid 360 (38C1:000A), reconstruido de capturas USB.
 * Se valida byte a byte contra frames y comandos reales de MasterCenter (npm test).
 */

const PKT = 512;
const HDR = 7;
const PAYLOAD = PKT - HDR; // 505

function sum16(buf, from = 0, to = buf.length) {
  let s = 0;
  for (let i = from; i < to; i++) s += buf[i];
  return s & 0xffff;
}

// Comando de 46 bytes: AA 2E <cmd> <p1> <p2> 00... <checksum u16 LE> (suma de los primeros 44 bytes)
function buildCommand(cmd, p1 = 0, p2 = 0) {
  const b = Buffer.alloc(46);
  b[0] = 0xaa;
  b[1] = 0x2e;
  b[2] = cmd;
  b[3] = p1;
  b[4] = p2;
  b.writeUInt16LE(sum16(b, 0, 44), 44);
  return b;
}

// angulo: 0, 90, 180 o 270 (como el boton "Angulo" de MasterCenter) / brillo 0..100
const cmdBrilloAngulo = (angulo, brillo) => buildCommand(0x04, (Math.round(angulo / 90) & 3), brillo);
const cmdInicio05 = () => buildCommand(0x05, 0x01, 0x00); // MasterCenter lo manda siempre al iniciar

// Lista de paquetes de 512 bytes para un frame JPEG: Start + Trans... + Finish
function buildFramePackets(jpeg) {
  const len = jpeg.length;
  const n = Math.ceil(len / PAYLOAD);
  const packets = [];

  const start = Buffer.alloc(PKT);
  start.write('Start', 0, 'ascii');
  start[5] = 0x01;
  start.writeUInt32LE(len, 6);
  start.writeUInt16LE(sum16(jpeg), 10);
  start.writeUInt32LE(n, 12);
  packets.push(start);

  // Si el tamano es multiplo exacto de 505, el original manda un Trans extra (ceros)
  const totalTrans = len % PAYLOAD === 0 ? n + 1 : n;
  for (let i = 1; i <= totalTrans; i++) {
    const p = Buffer.alloc(PKT);
    p.write('trans', 0, 'ascii');
    p.writeUInt16LE(i, 5);
    const off = (i - 1) * PAYLOAD;
    if (off < len) jpeg.copy(p, HDR, off, Math.min(off + PAYLOAD, len));
    packets.push(p);
  }

  const fin = Buffer.alloc(PKT);
  fin.write('DCLdfinish', 0, 'ascii');
  packets.push(fin);
  return packets;
}

// Inverso de buildFramePackets (para pruebas): reconstruye el JPEG y valida longitud y checksum
function decodeFramePackets(packets) {
  const s = packets[0];
  if (s.toString('ascii', 0, 5) !== 'Start') throw new Error('falta Start');
  const len = s.readUInt32LE(6);
  const ck = s.readUInt16LE(10);
  const parts = [];
  for (let i = 1; i < packets.length - 1; i++) {
    const p = packets[i];
    if (p.toString('ascii', 0, 5) !== 'trans') throw new Error('falta trans #' + i);
    if (p.readUInt16LE(5) !== i) throw new Error('secuencia incorrecta en #' + i);
    parts.push(p.subarray(HDR));
  }
  if (packets[packets.length - 1].toString('ascii', 0, 10) !== 'DCLdfinish') throw new Error('falta DCLdfinish');
  const jpeg = Buffer.concat(parts).subarray(0, len);
  if (jpeg.length !== len) throw new Error('longitud incorrecta');
  if (sum16(jpeg) !== ck) throw new Error('checksum incorrecto');
  return jpeg;
}

module.exports = { PKT, PAYLOAD, sum16, buildCommand, cmdBrilloAngulo, cmdInicio05, buildFramePackets, decodeFramePackets };
