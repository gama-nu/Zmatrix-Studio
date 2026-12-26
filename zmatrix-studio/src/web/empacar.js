'use strict';
/*
 * Los videos convertidos por Zmatrix se guardan en .mkv, que muchos navegadores no abren (Safari, los viejos de Microsoft).
 * Aqui el mismo video H.264 se pasa a un .mp4 tal cual, sin volver a codificarlo: tarda lo que tarda en copiarse.
 *
 *   aMp4(origen, destino)          -> true, o false si no es un .mkv con H.264
 *   class Empacados(carpeta)       -> copias listas: de(ruta) da la del .mp4 (la hace la primera vez), o la misma ruta
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* ---------- lectura del .mkv: un arbol de piezas [identificador][tamano][contenido] ---------- */
const ID = { segmento: 0x18538067, info: 0x1549a966, escala: 0x2ad7b1, pistas: 0x1654ae6b, pista: 0xae, numero: 0xd7, codec: 0x86, privado: 0x63a2, video: 0xe0, ancho: 0xb0, alto: 0xba,
  grupo: 0x1f43b675, tiempo: 0xe7, bloqueSimple: 0xa3, bloqueConDatos: 0xa0, bloque: 0xa1, referencia: 0xfb };
const CONTIENEN = new Set([ID.segmento, ID.info, ID.pistas, ID.pista, ID.video, ID.grupo, ID.bloqueConDatos]);
function numero(b, i, conMarca) { // entero de largo variable: los ceros del primer byte dicen cuantos bytes ocupa
  let n = 1, m = 0x80;
  while (n <= 8 && !(b[i] & m)) { n++; m >>= 1; }
  if (n > 8 || i + n > b.length) throw new Error('mkv dañado');
  let v = conMarca ? b[i] : b[i] & (m - 1), llenos = (b[i] & (m - 1)) === m - 1;
  for (let k = 1; k < n; k++) { v = v * 256 + b[i + k]; llenos = llenos && b[i + k] === 0xff; }
  return { v: llenos && !conMarca ? Infinity : v, n };
}
const entero = (b, i, f) => { let v = 0; for (; i < f; i++) v = v * 256 + b[i]; return v; };

function leerMkv(b) {
  const r = { escala: 1e6, pista: null, cuadros: [] }; // cuadros: { t, clave, i, f }
  let grupo = 0, pista = null, pendiente = null;
  const bloque = (i, f, clave) => {
    const p = numero(b, i);
    if (!r.pista || p.v !== r.pista.numero) return null;
    if (b[i + p.n + 2] & 0x06) throw new Error('mkv con varios cuadros por bloque');
    const c = { t: grupo + b.readInt16BE(i + p.n), clave, i: i + p.n + 3, f };
    r.cuadros.push(c);
    return c;
  };
  const recorrer = (i, fin) => {
    while (i < fin) {
      const id = numero(b, i, true), tam = numero(b, i + id.n), a = i + id.n + tam.n, f = Math.min(fin, a + tam.v);
      if (id.v === ID.pista) pista = {};
      if (id.v === ID.bloqueConDatos) pendiente = null;
      if (CONTIENEN.has(id.v)) recorrer(a, f);
      if (id.v === ID.pista && !r.pista && pista.codec === 'V_MPEG4/ISO/AVC' && pista.privado) r.pista = pista;
      else if (id.v === ID.escala) r.escala = entero(b, a, f);
      else if (id.v === ID.numero) pista.numero = entero(b, a, f);
      else if (id.v === ID.codec) pista.codec = b.toString('latin1', a, f).replace(/\0+$/, '');
      else if (id.v === ID.privado) pista.privado = b.subarray(a, f);
      else if (id.v === ID.ancho) pista.ancho = entero(b, a, f);
      else if (id.v === ID.alto) pista.alto = entero(b, a, f);
      else if (id.v === ID.tiempo) grupo = entero(b, a, f);
      else if (id.v === ID.bloqueSimple) bloque(a, f, !!(b[a + numero(b, a).n + 2] & 0x80));
      else if (id.v === ID.bloque) pendiente = bloque(a, f, true);
      else if (id.v === ID.referencia && pendiente) pendiente.clave = false;
      if (id.v === ID.pistas && !r.pista) return; // no es H.264: no hace falta seguir
      i = f;
    }
  };
  recorrer(0, b.length);
  return r;
}

/* ---------- escritura del .mp4: cajas [tamano][nombre][contenido] ---------- */
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32BE(x | 0, i * 4)); return b; };
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x, i * 2)); return b; };
const caja = (nombre, ...partes) => { const c = Buffer.concat(partes); return Buffer.concat([u32(c.length + 8), Buffer.from(nombre, 'latin1'), c]); };
const MATRIZ = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
function seguidos(l) { // [5,5,5,7] -> [3,5, 1,7]
  const r = [];
  for (const v of l) if (r.length && r[r.length - 1] === v) r[r.length - 2]++; else r.push(1, v);
  return r;
}

function cabecera({ pista, escala, cuadros }) {
  const porSeg = Math.round(1e9 / escala), t0 = Math.min(...cuadros.map((c) => c.t));
  // los cuadros vienen en el orden en que se decodifican; si no es el orden en que se ven, "corre" lleva la diferencia
  const orden = cuadros.map((c) => c.t - t0).sort((a, b) => a - b), n = cuadros.length;
  const dura = orden.map((t, i) => (i < n - 1 ? orden[i + 1] - t : 0));
  dura[n - 1] = n > 1 ? Math.max(1, Math.round(orden[n - 1] / (n - 1))) : porSeg;
  const total = orden[n - 1] + dura[n - 1], corre = cuadros.map((c, i) => c.t - t0 - orden[i]), claves = [], { ancho, alto } = pista;
  cuadros.forEach((c, i) => { if (c.clave) claves.push(i + 1); });
  const st = seguidos(dura), sc = seguidos(corre);
  const avc1 = caja('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(ancho, alto), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), caja('avcC', pista.privado));
  const tabla = (donde) => caja('stbl', caja('stsd', u32(0, 1), avc1), caja('stts', u32(0, st.length / 2, ...st)),
    ...(corre.some(Boolean) ? [caja('ctts', u32(0x1000000, sc.length / 2, ...sc))] : []), caja('stss', u32(0, claves.length, ...claves)),
    caja('stsc', u32(0, 1, 1, n, 1)), caja('stsz', u32(0, 0, n, ...cuadros.map((c) => c.f - c.i))), caja('stco', u32(0, 1, donde)));
  const moov = (donde) => caja('moov', caja('mvhd', u32(0, 0, 0, porSeg, total, 0x10000), u16(0x100, 0), u32(0, 0), MATRIZ, u32(0, 0, 0, 0, 0, 0, 2)),
    caja('trak', caja('tkhd', u32(3, 0, 0, 1, 0, total, 0, 0, 0, 0), MATRIZ, u32(ancho * 65536, alto * 65536)),
      caja('mdia', caja('mdhd', u32(0, 0, 0, porSeg, total), u16(0x55c4, 0)), caja('hdlr', u32(0, 0), Buffer.from('vide'), u32(0, 0, 0), Buffer.from('Video\0')),
        caja('minf', caja('vmhd', u32(1, 0, 0)), caja('dinf', caja('dref', u32(0, 1), caja('url ', u32(1)))), tabla(donde)))));
  const ftyp = caja('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41'));
  const datos = cuadros.reduce((s, c) => s + c.f - c.i, 0);
  return Buffer.concat([ftyp, moov(ftyp.length + moov(0).length + 8), u32(datos + 8), Buffer.from('mdat')]);
}

async function aMp4(origen, destino) {
  if ((await fs.promises.stat(origen)).size > 1.5e9) return false;
  const b = await fs.promises.readFile(origen), r = leerMkv(b);
  if (!r.pista || !r.cuadros.length) return false;
  const tmp = destino + '.tmp', f = await fs.promises.open(tmp, 'w');
  try {
    await f.write(cabecera(r));
    // de a pocos MB: miles de escrituras chicas serian lentas
    for (let i = 0; i < r.cuadros.length;) {
      const l = [];
      for (let t = 0; i < r.cuadros.length && t < 4e6; i++) { const c = r.cuadros[i]; l.push(b.subarray(c.i, c.f)); t += c.f - c.i; }
      await f.write(Buffer.concat(l));
    }
  } finally { await f.close(); }
  await fs.promises.rename(tmp, destino);
  return true;
}

const MAXIMO = 12; // copias que se guardan
class Empacados {
  constructor(carpeta, registrar = () => {}) { this.carpeta = carpeta; this.registrar = registrar; this.hechos = new Map(); }
  de(ruta) {
    if (!/\.mkv$/i.test(ruta)) return Promise.resolve(ruta);
    const st = fs.statSync(ruta), k = crypto.createHash('sha1').update(ruta + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 16);
    if (!this.hechos.has(k)) this.hechos.set(k, this.hacer(ruta, path.join(this.carpeta, k + '.mp4')).then((bien) => bien || ruta, (e) => {
      this.registrar('AVISO', 'web: no pude pasar un video a .mp4 (' + e.message + ')');
      return ruta;
    }));
    return this.hechos.get(k).then((r) => {
      if (r === ruta || fs.existsSync(r)) return r;
      this.hechos.delete(k); // borraron la copia
      return this.de(ruta);
    });
  }
  async hacer(ruta, destino) {
    if (!fs.existsSync(destino)) {
      fs.mkdirSync(this.carpeta, { recursive: true });
      if (!await aMp4(ruta, destino)) return null;
      this.limpiar(destino);
    }
    return destino;
  }
  limpiar(menos) {
    const l = fs.readdirSync(this.carpeta).filter((f) => /^[0-9a-f]{16}\.mp4(\.tmp)?$/.test(f)).map((f) => path.join(this.carpeta, f)).filter((f) => f !== menos);
    l.map((f) => ({ f, t: fs.statSync(f).mtimeMs })).sort((a, b) => b.t - a.t).slice(MAXIMO - 1).forEach(({ f }) => { try { fs.unlinkSync(f); } catch (_) { /* se esta viendo */ } });
  }
}

module.exports = { aMp4, Empacados };
