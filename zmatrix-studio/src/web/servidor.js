'use strict';
/*
 * Pantallas web: muestra en cualquier navegador de la red local (telefonos, tablets, teles...).
 *  - El navegador dibuja (pagina/dibujo.js); la PC solo manda el diseno cuando cambia y los datos una vez por segundo.
 *  - Es de solo lectura: ninguna direccion cambia nada en Zmatrix (el unico POST es para escribir el PIN).
 *  - Solo salen los datos que usa el diseno que se ve y los medios y fuentes de ese diseno.
 *
 *   GET /            la pagina            GET /estado   { v, n, hora, datos, calidad, b: brillo }   (la pagina pregunta cada segundo)
 *   GET /diseno      el que se ve y su transicion   GET /medio/x, /fuente/x, /poster.jpg, /panel/x.jpg
 *   POST /pin        { pin } -> cookie (solo si hay PIN)
 *
 *   GET /audio?n=    lo que suena en la PC despues de la muestra n (espera a que haya; solo si el diseno lleva musica)
 *   GET /portada     la portada de la cancion
 *
 *   GET /cuadro.jpg  el siguiente cuadro ya dibujado (solo con «Dibujar en la PC»)
 *
 * Cada navegador lleva una marca al azar (cookie zmid, con otra copia en su localStorage) para reconocerlo aunque cambie de IP; con ella la app sabe
 * que diseno le toca (dispositivos.js).
 *
 * Se usa http normal y no WebSocket a proposito: funciona en navegadores muy viejos (probado en Edge 14).
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dgram = require('dgram');
const crypto = require('crypto');

const PAGINA = path.join(__dirname, 'pagina');
const ARCHIVOS = { '/': 'index.html', '/estilos.css': 'estilos.css', '/app.js': 'app.js', '/dibujo.js': 'dibujo.js', '/piezas.js': 'piezas.js' };
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.bmp': 'image/bmp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
};
const ACTIVO_MS = 10000;  // un equipo cuenta como conectado si pregunto hace menos de esto
const SIN_MARCA_MS = 30000; // un navegador que no guarda cookies entra al historial solo si se queda
const MAX_EQUIPOS = 60;
const MUESTRAS = 300;     // segundos de historia que se guardan para las graficas

// Lo que la pagina ya sabe dibujar; lo demas se avisa en Ajustes (ver faltantes)
const TIPOS_WEB = new Set(['texto', 'hora', 'valor', 'metrica', 'arco', 'barra', 'grafica', 'linea', 'forma', 'icono', 'imagen', 'analogico', 'particulas',
  'musica', 'cancion', 'portada', 'clima', 'escena']);
const SIN_CLIMA_REAL = (e) => e.condicion && e.condicion !== 'auto' && e.dia && e.dia !== 'auto'; // clima animado con todo elegido a mano

const huella = (x) => crypto.createHash('sha1').update(x).digest('hex').slice(0, 12);
const claveDato = (x) => (x.sensor ? 's:' + x.sensor : x.metrica);

// Datos que necesita un diseno: metricas, sensores por nombre y las que llevan grafica
function datosDe(diseno) {
  const claves = new Set(), graficas = new Set();
  for (const e of diseno.elementos || []) {
    if (e.activo === false) continue;
    for (const x of [e, e.visibleSi, e.ocultarSi]) if (x && claveDato(x)) claves.add(claveDato(x));
    if (e.tipo === 'clima' || (e.tipo === 'escena' && !SIN_CLIMA_REAL(e))) { claves.add('climaCodigo'); claves.add('climaDia'); }
    if (e.tipo === 'grafica') { const k = claveDato(e) || 'cpuUsage'; claves.add(k); graficas.add(k); }
  }
  return { claves, graficas };
}
const usaClima = (diseno) => [...datosDe(diseno).claves].some((k) => k.startsWith('clima'));
// Lo que la PC solo lee si alguien lo muestra, y que partes de ello usa la pagina
function extrasDe({ elementos }, claves) {
  const hay = (t) => elementos.some((e) => e.tipo === t), cancion = hay('cancion'), portada = hay('portada');
  return {
    cancion, portada, clima: [...claves].some((k) => k.startsWith('clima')), medios: cancion || portada || claves.has('cancionProgreso'),
    audio: hay('musica') || claves.has('musica'), onda: elementos.some((e) => e.tipo === 'musica' && (e.estilo === 'onda' || e.estilo === 'tunel')),
  };
}
const enHex = (valores, f) => Buffer.from(Array.from(valores || [], (v) => Math.max(0, Math.min(255, Math.round(f(v)))))).toString('hex');
const tipoImagen = (b) => (b[0] === 0x89 ? 'image/png' : b[0] === 0xff ? 'image/jpeg' : b[0] === 0x47 ? 'image/gif' : b[0] === 0x42 ? 'image/bmp' : b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null);

// Partes del diseno que la pagina todavia no dibuja, con nombre para el usuario
function faltantes(diseno, fuentesDir) {
  const f = new Set();
  for (const e of (diseno && diseno.elementos) || []) {
    if (e.activo === false) continue;
    if (!TIPOS_WEB.has(e.tipo)) f.add(e.tipo);
    if (e.tipo === 'forma' && /\.gif$/i.test(e.video || '')) f.add('GIF dentro de un panel (se ve quieto)');
  }
  if (diseno && fuentesDir) for (const n of letrasDe(diseno)) if (!fuentesDe(fuentesDir).has(n)) f.add(`la letra «${n}» (se ve con otra)`);
  return [...f];
}

// Fuentes de la carpeta: por nombre de archivo y por nombre de familia, como las encuentra el motor
// ("Audiowide-Regular" y "Audiowide"). peso: el que trae el archivo; el navegador no debe variarlo, para que se
// vea igual que en el LCD (el motor siempre usa el de fabrica en las fuentes variables).
let cacheFuentes = null;
function fuentesDe(dir) {
  if (cacheFuentes && cacheFuentes.dir === dir) return cacheFuentes.mapa;
  const mapa = new Map();
  for (const archivo of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!/\.(ttf|otf)$/i.test(archivo)) continue;
    let peso = 400;
    try {
      const b = fs.readFileSync(path.join(dir, archivo));
      for (let i = 0; i < b.readUInt16BE(4); i++) if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === 'OS/2') peso = b.readUInt16BE(b.readUInt32BE(20 + i * 16) + 4);
    } catch (_) {}
    const base = archivo.replace(/\.\w+$/, ''), f = { archivo, peso };
    mapa.set(base, f);
    const familia = base.replace(/-.*$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    if (!mapa.has(familia)) mapa.set(familia, f);
  }
  cacheFuentes = { dir, mapa };
  return mapa;
}
const letrasDe = (d) => [...new Set([d.fuente, ...(d.elementos || []).filter((e) => e.activo !== false).flatMap((e) => [e.fuente, e.fuenteSufijo, e.fuenteEtiqueta])])].filter(Boolean);

// Direccion con la que esta PC sale a la red (conectar un socket UDP no envia nada)
function ipPrincipal() {
  return new Promise((ok) => {
    const s = dgram.createSocket('udp4');
    const fin = (ip) => { try { s.close(); } catch (_) {} ok(ip); };
    s.on('error', () => fin(null));
    try { s.connect(53, '192.0.2.1', () => fin(s.address().address)); } catch (_) { fin(null); }
  });
}
// Redes que solo existen dentro de esta PC (maquinas virtuales, WSL, Docker): un telefono no llega por ahi
const RED_VIRTUAL = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker|^(veth|br-|virbr)/i;
function ordenarIps(redes, principal) {
  const reales = [], virtuales = [];
  for (const [nombre, l] of Object.entries(redes)) for (const r of l || []) {
    if (r.family === 'IPv4' && !r.internal && !r.address.startsWith('169.254.')) (RED_VIRTUAL.test(nombre) ? virtuales : reales).push(r.address);
  }
  return (reales.length ? reales : virtuales).sort((a, b) => (b === principal) - (a === principal));
}
async function direcciones(puerto) {
  return ordenarIps(os.networkInterfaces(), await ipPrincipal()).map((ip) => `http://${ip}:${puerto}`);
}

function nombreEquipo(ua) {
  const u = String(ua || '');
  const modelo = /Lumia [\w ]+/.exec(u) || /\((?:Linux; )?Android [\d.]+; ([^;)]+)/.exec(u);
  // Chrome manda «K» en lugar del modelo, por privacidad
  if (modelo && modelo[1] !== 'K') return (modelo[1] || modelo[0]).replace(/ Build.*/, '').slice(0, 40);
  for (const [re, n] of [[/iPad/, 'iPad'], [/iPhone/, 'iPhone'], [/Android/, 'Android'], [/Windows/, 'PC con Windows'], [/Macintosh/, 'Mac'], [/SmartTV|Tizen|Web0S|WebOS/i, 'Tele'], [/Linux/, 'Linux']]) if (re.test(u)) return n;
  return 'Dispositivo';
}

// Expires ademas de Max-Age: hay navegadores viejos que ignoran Max-Age y borran la cookie al cerrarse
const unAnio = () => 'Path=/; Max-Age=31536000; Expires=' + new Date(Date.now() + 31536000000).toUTCString();
const ipDe = (req) => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');

class ServidorWeb {
  /*
   * opc: { diseno: (id, { w, h }) => diseno que le toca a ese equipo con la forma de su pantalla (null: todavia se esta preparando), registrarEquipo(id, { modelo, pantalla, huella }) -> { calidad },
   *        quienEs(id) -> id del historial (o el mismo), conoce(id), reconocer(id, conocido): id es otra marca de ese dispositivo,
   *        huella: async (ip) => huella de su MAC o null, buscarHuella(huella, modelo) -> id,
   *        brillo(id) -> 0 a 100, cambio(id) -> { nombre, tr: { tipo, ms } }: que diseno es y con que transicion llega,
   *        sensores: async () => datos del motor, listaSensores: async () => [{nombre, valor}],
   *        entorno: async () => { clima, cancion }, portada: async () => imagen (Buffer), necesita({ clima, medios, audio }): lo que hay que leer ahora para los que miran,
   *        poster: async (diseno) => JPEG (Buffer) del fondo, rutaMedio(ruta) -> absoluta, paraWeb: async (absoluta) => la que abre un navegador, fuentesDir, pin: () => '', secreto: () => '',
   *        registrar(nivel, texto) }
   */
  constructor(opc) {
    this.opc = { quienEs: (id) => id, conoce: () => true, huella: async () => null, buscarHuella: () => null, reconocer() {}, brillo: () => 100, cambio: () => ({}), necesita() {}, entorno: async () => ({}), portada: async () => null, ...opc };
    this.http = null;
    this.error = null;
    this.dudas = new Map();     // marcas nuevas que quiza son de un conocido -> desde cuando
    this.equipos = new Map();   // id -> { ip, pantalla, ligero, fps, calidad, desde, visto }
    this.huboEquipos = false;   // ya entro alguno desde otro dispositivo
    this.cuadros = new Map();   // id -> { n, jpeg, mandado, espera }   («Dibujar en la PC»)
    this.datos = {};
    this.n = 0;              // numero de muestra: la pagina sabe si se salto alguna
    this.historia = new Map();
    this.pide = '';             // lo ultimo que se le dijo a necesita()
    this.cancion = null;        // { titulo, artista, album, app, estado, sonando, portada: direccion }
    this.portada = null;        // { marca, imagen, tipo, url }
    this.sonido = { n: 0, d: null }; // ultima muestra de audio; hex: sus bandas y su onda ya escritas
    this.oyentes = [];          // pedidos que esperan la siguiente
    this.preparados = new Map(); // id -> { origen, p: { v, diseno, medios, claves, graficas... } }
    this.posters = new Map();    // fondo -> promesa del JPEG
    this.intentos = new Map();
    this.pagina = huella(Object.values(ARCHIVOS).map((a) => fs.readFileSync(path.join(PAGINA, a), 'utf8')).join());
  }

  iniciar(puerto) {
    return new Promise((ok) => {
      this.puerto = puerto;
      const s = http.createServer((req, res) => {
        this.atender(req, res).catch((e) => { this.opc.registrar('AVISO', 'web: ' + e.message); if (!res.headersSent) res.writeHead(500); res.end(); });
      });
      s.on('error', (e) => {
        this.error = e.code === 'EADDRINUSE' ? `El puerto ${puerto} está ocupado por otro programa.` : 'No pude abrir la web: ' + e.message;
        this.opc.registrar('AVISO', 'web: ' + this.error);
        this.http = null;
        ok(false);
      });
      s.listen(puerto, '0.0.0.0', () => {
        this.http = s; this.error = null;
        this.reloj = setInterval(() => this.muestrear(), 1000);
        this.opc.registrar('INFO', 'web encendida en el puerto ' + puerto);
        ok(true);
      });
    });
  }

  detener() {
    clearInterval(this.reloj);
    this.equipos.clear();
    this.cuadros.clear();
    this.pedir({});
    const s = this.http;
    this.http = null;
    if (!s) return Promise.resolve();
    this.opc.registrar('INFO', 'web apagada');
    return new Promise((ok) => { s.close(() => ok()); if (s.closeAllConnections) s.closeAllConnections(); });
  }

  conectados() {
    const ahora = Date.now();
    for (const [k, e] of this.equipos) if (ahora - e.visto > ACTIVO_MS) { this.equipos.delete(k); this.cuadros.delete(k); this.preparados.delete(k); }
    return [...this.equipos].map(([id, { nombre, ip, pantalla, ligero, fps }]) => ({ id, nombre, ip, pantalla, ligero, fps }));
  }
  conectado(id) { const e = this.equipos.get(id); return !!e && Date.now() - e.visto <= ACTIVO_MS; }

  // Diseno que le toca a un equipo, ya preparado para el navegador. Se rehace solo si cambio; los que ven el mismo lo comparten.
  preparar(id) {
    const e = this.equipos.get(id), antes = this.preparados.get(id);
    const d = this.opc.diseno(id, (e && e.medida) || { w: 480, h: 480 });
    if (!d) return null;
    if (antes && antes.origen === d) return antes.p;
    const texto = JSON.stringify(d);
    const igual = [...this.preparados.values()].find((x) => x.p.textoOrigen === texto);
    const p = igual ? igual.p : { origen: d, ...this.convertir(texto) };
    if (this.preparados.size > MAX_EQUIPOS * 2) this.preparados.clear();
    this.preparados.set(id, { origen: d, p });
    return p;
  }
  convertir(texto) {
    const c = JSON.parse(texto);
    delete c.sensores; // nombres de sensores y programas de esta PC: la pagina no los necesita
    const medios = new Map();
    const publicar = (ruta) => {
      if (!ruta) return null;
      const abs = this.opc.rutaMedio(ruta);
      const ext = path.extname(String(abs || '')).toLowerCase();
      if (!abs || !/^(image|video)\//.test(TIPOS[ext] || '') || !fs.existsSync(abs)) return null;
      const id = huella(abs + fs.statSync(abs).mtimeMs) + (ext === '.mkv' ? '.mp4' : ext); // ver empacar.js
      medios.set(id, abs);
      return '/medio/' + id;
    };
    const paneles = new Map(); // imagen fija de cada video de un panel, con la forma de este
    c.elementos = (c.elementos || []).filter((e) => e.activo !== false && TIPOS_WEB.has(e.tipo));
    for (const e of c.elementos) {
      if (e.tipo === 'imagen') e.ruta = publicar(e.ruta);
      if (e.video) {
        const url = publicar(e.video), k = url && huella(JSON.stringify([url, e.ancho, e.alto, e.ajusteMedio, e.inicioVideo]));
        // con la forma del panel ya puesta: se ve mientras el video no arranca, o si el navegador no puede con el
        if (url) paneles.set(k, { fondo: { tipo: 'video', ruta: e.video, ajuste: e.ajusteMedio || 'cover', inicio: Number(e.inicioVideo) || 0 }, lienzo: { ancho: Math.round(e.ancho || 100), alto: Math.round(e.alto || 100) } });
        e.imagen = url ? '/panel/' + k + '.jpg' : null;
        if (url && !/\.gif$/.test(url)) e.video = url; else delete e.video;
      } else if (e.imagen) e.imagen = publicar(e.imagen);
    }
    const f = c.fondo = c.fondo || { tipo: 'color', color: '#000000' };
    const conArchivo = /^(video|gif|imagen)$/.test(f.tipo) && !!f.ruta;
    f.medio = conArchivo ? publicar(f.ruta) : null;
    delete f.ruta;
    const fuentes = {};
    for (const n of [...letrasDe(c), ...(c.elementos.some((e) => e.tipo === 'analogico') ? ['Saira-Bold'] : [])]) {
      const f = fuentesDe(this.opc.fuentesDir).get(n);
      if (f) fuentes[n] = { url: '/fuente/' + encodeURIComponent(f.archivo), peso: f.peso };
    }
    const v = huella(texto + [...medios.keys()].join());
    // el fondo en una imagen fija con la forma del diseno: se ve mientras el video no arranca, o si el navegador no lo puede abrir
    f.poster = f.medio && f.tipo !== 'imagen' ? '/poster.jpg?v=' + huella(JSON.stringify([JSON.parse(texto).fondo, c.lienzo, f.medio])) : null;
    const { claves, graficas } = datosDe({ elementos: c.elementos });
    return { v, textoOrigen: texto, diseno: c, fuentes, medios, paneles, claves, graficas, usa: extrasDe(c, claves) };
  }

  // Una lectura por segundo y solo si alguien esta mirando
  async muestrear() {
    if (this.leyendo || !this.http) return;
    const claves = new Set(), graficas = new Set(), usa = {};
    for (const { id } of this.conectados()) {
      const a = this.preparar(id);
      if (!a) continue;
      for (const k of a.claves) claves.add(k);
      for (const k of a.graficas) graficas.add(k);
      for (const k in a.usa) usa[k] = usa[k] || a.usa[k];
    }
    this.pedir(usa);
    if (!claves.size && !usa.medios) return;
    this.leyendo = true;
    try {
      const todos = { ...(await this.opc.sensores()) };
      const porNombre = [...claves].some((k) => k.startsWith('s:')) ? await this.opc.listaSensores() || [] : [];
      const entorno = usa.clima || usa.medios ? await this.opc.entorno() || {} : {}, cancion = entorno.cancion || null;
      Object.assign(todos, entorno.clima, { cancionProgreso: cancion ? cancion.progreso : null, musica: this.nivelMusica() });
      this.cancion = cancion && { ...cancion, portada: usa.portada ? await this.leerPortada(cancion.portada) : null };
      const datos = {};
      for (const k of claves) {
        let v;
        if (k.startsWith('s:')) {
          const t = k.slice(2).toLowerCase().trim(); // mismo orden de busqueda que el motor (sensores.js)
          const h = porNombre.find((s) => s.nombre === t) || porNombre.find((s) => s.nombre.endsWith(t)) || porNombre.find((s) => s.nombre.includes(t));
          v = h ? h.valor : null;
        } else v = todos[k];
        datos[k] = typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
      }
      this.datos = datos;
      this.n++;
      for (const k of [...this.historia.keys()]) if (!graficas.has(k)) this.historia.delete(k);
      for (const k of graficas) {
        const h = this.historia.get(k) || [];
        h.push(datos[k]);
        if (h.length > MUESTRAS) h.shift();
        this.historia.set(k, h);
      }
    } catch (_) { /* el motor se esta reiniciando: en la siguiente */ } finally { this.leyendo = false; }
  }

  pedir({ clima, medios, audio }) {
    const que = { clima: !!clima, medios: !!medios, audio: !!audio }, t = JSON.stringify(que);
    if (t === this.pide || (!this.pide && !clima && !medios && !audio)) return;
    this.pide = t;
    this.opc.necesita(que);
  }
  // La imagen se pide una vez por cancion. Devuelve su direccion en la pagina, o null
  async leerPortada(marca) {
    if (!marca) { this.portada = null; return null; }
    if (!this.portada || this.portada.marca !== marca) {
      const b = await this.opc.portada(), imagen = b && b.length ? Buffer.from(b) : null, tipo = imagen && tipoImagen(imagen);
      this.portada = { marca, imagen, tipo, url: tipo ? '/portada?v=' + huella(imagen) : null };
    }
    return this.portada.url;
  }

  /* --- musica: la PC manda unas 30 muestras por segundo; cada equipo pide la siguiente cuando ya puso la anterior --- */
  ponerAudio(d) {
    this.sonido = { n: this.sonido.n + 1, d, t: Date.now() };
    for (const f of this.oyentes.splice(0)) f();
  }
  nivelMusica() {
    const { d, t } = this.sonido;
    return !d || d.silencio || Date.now() - t > 1500 ? 0 : Math.round(Math.max(1, (d.nivel || 0) * 100));
  }
  async audio(res, usa, n) {
    if (!usa.audio) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end(); return; }
    if (n === this.sonido.n) await new Promise((ok) => { const t = setTimeout(ok, 1000); this.oyentes.push(() => { clearTimeout(t); ok(); }); });
    const s = this.sonido;
    if (!s.d || n === s.n) { this.json(res, { n: s.n }); return; }
    if (!s.hex) s.hex = { b: enHex(s.d.bandas, (v) => v * 255), o: enHex(s.d.onda, (v) => 128 + v * 127) };
    this.json(res, { n: s.n, s: s.d.silencio ? 1 : 0, v: Math.round((s.d.nivel || 0) * 1000) / 1000, b: s.hex.b, o: usa.onda ? s.hex.o : undefined });
  }

  /* --- quien pregunta --- */
  identificar(req) {
    const m = /(?:^|;\s*)zmid=([0-9a-f]{16})(?:;|$)/.exec(req.headers.cookie || '');
    if (m) return { id: this.opc.quienEs(m[1]), cookie: m[1], marca: true };
    return { id: this.opc.quienEs(crypto.createHash('sha256').update(ipDe(req) + '|' + req.headers['user-agent']).digest('hex').slice(0, 16)), marca: false };
  }
  marcar(res, id) { res.setHeader('Set-Cookie', `zmid=${id}; ${unAnio()}; HttpOnly; SameSite=Lax`); }
  /*
   * Un navegador que no esta en el historial puede ser uno conocido que perdio su cookie: se reconoce por la copia que
   * guarda la pagina o, si tampoco esta, por su MAC y modelo. Devuelve su id, o null si hay que esperar: el conocido
   * sigue contando como conectado, y hasta que pase su tiempo no se sabe si es el mismo que volvio a abrir la pagina.
   */
  async reconocer(id, { copia, modelo, huella }) {
    if (this.opc.conoce(id)) return id;
    let suyo = /^[0-9a-f]{16}$/.test(copia || '') ? this.opc.quienEs(copia) : null;
    if (!suyo || !this.opc.conoce(suyo)) {
      suyo = huella ? this.opc.buscarHuella(huella, modelo) : null;
      if (suyo && this.conectado(suyo)) {
        if (this.dudas.size > 200) this.dudas.clear();
        const desde = this.dudas.get(id) || Date.now();
        this.dudas.set(id, desde);
        if (Date.now() - desde < ACTIVO_MS + 3000) return null;
        suyo = null; // siguen los dos: son distintos
      }
    }
    this.dudas.delete(id);
    if (!suyo) return id;
    this.opc.reconocer(id, suyo);
    this.opc.registrar('INFO', 'web: volvió un dispositivo que había perdido su marca (' + modelo + ')');
    return suyo;
  }
  ponerCuadro(id, jpeg) {
    const c = this.cuadros.get(id) || { n: 0, mandado: 0, espera: null };
    c.n++; c.jpeg = jpeg;
    this.cuadros.set(id, c);
    if (c.espera) c.espera();
  }
  // Espera a que haya un cuadro nuevo (hasta 1 s): asi el equipo marca el ritmo y nunca se le juntan
  async cuadro(req, res, id) {
    const c = this.cuadros.get(id) || { n: 0, mandado: 0, espera: null };
    this.cuadros.set(id, c);
    if (c.n === c.mandado) await new Promise((ok) => {
      const fin = () => { clearTimeout(t); c.espera = null; ok(); }, t = setTimeout(fin, 1000);
      if (c.espera) c.espera();
      c.espera = fin;
    });
    if (!c.jpeg) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end(); return; }
    c.mandado = c.n;
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': c.jpeg.length, 'Cache-Control': 'no-store' });
    res.end(c.jpeg);
  }

  /* --- PIN --- */
  ficha() { return crypto.createHmac('sha256', this.opc.secreto()).update('pin:' + this.opc.pin()).digest('hex'); }
  permitido(req) {
    if (!this.opc.pin()) return true;
    const m = /(?:^|;\s*)zm=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '');
    return !!m && crypto.timingSafeEqual(Buffer.from(m[1]), Buffer.from(this.ficha()));
  }
  async revisarPin(req, res) {
    const ip = req.socket.remoteAddress, ahora = Date.now();
    const i = this.intentos.get(ip) || { n: 0, hasta: 0 };
    if (ahora < i.hasta) return this.json(res, { espera: Math.ceil((i.hasta - ahora) / 1000) }, 429);
    let cuerpo = '';
    for await (const t of req) { cuerpo += t; if (cuerpo.length > 200) { res.writeHead(413); res.end(); return undefined; } }
    let pin = '';
    try { pin = String(JSON.parse(cuerpo).pin || ''); } catch (_) {}
    if (pin === this.opc.pin()) {
      this.intentos.delete(ip);
      res.setHeader('Set-Cookie', `zm=${this.ficha()}; ${unAnio()}; HttpOnly; SameSite=Strict`);
      return this.json(res, { ok: true });
    }
    i.n++;
    if (i.n >= 5) { i.n = 0; i.hasta = ahora + 60000; } // cinco fallos: un minuto de espera
    this.intentos.set(ip, i);
    return this.json(res, { ok: false }, 401);
  }

  json(res, obj, codigo = 200) {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  }

  async atender(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // Solo por direccion IP o el nombre de esta PC: asi una pagina de internet no puede hacerse pasar por esta
    const anfitrion = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
    const mio = os.hostname().toLowerCase();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(anfitrion) && !['localhost', mio, mio + '.local'].includes(anfitrion)) { res.writeHead(403); res.end(); return; }
    const u = new URL(req.url, 'http://zmatrix');
    const ruta = u.pathname;
    if (req.method === 'POST' && ruta === '/pin') { await this.revisarPin(req, res); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    const quien = this.identificar(req);
    // SameSite=Lax: con Strict, abrir la pagina desde un enlace o un QR pareceria un equipo nuevo
    if (ruta === '/') this.marcar(res, quien.marca ? quien.id : crypto.randomBytes(8).toString('hex'));
    if (ruta === '/') { // lleva su version, tambien en la direccion de lo que carga: nunca se mezcla con archivos guardados de otra
      const html = Buffer.from(fs.readFileSync(path.join(PAGINA, ARCHIVOS['/']), 'utf8').replace(/%PAGINA%/g, this.pagina));
      res.writeHead(200, { 'Content-Type': TIPOS['.html'], 'Content-Length': html.length, 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(ARCHIVOS, ruta)) { this.archivo(req, res, path.join(PAGINA, ARCHIVOS[ruta]), 'no-cache'); return; }
    if (!this.permitido(req)) { this.json(res, { pin: true }, 401); return; }
    if (ruta === '/estado') { await this.estado(req, res, u.searchParams, quien); return; }
    if (ruta === '/cuadro.jpg') { await this.cuadro(req, res, quien.id); return; }
    const a = this.preparar(quien.id);
    if (!a) { res.writeHead(503); res.end(); return; }
    if (ruta === '/audio') { await this.audio(res, a.usa, Number(u.searchParams.get('n')) || 0); return; }
    if (ruta === '/portada') {
      const p = a.usa.portada && this.portada;
      if (!p || !p.url) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': p.tipo, 'Content-Length': p.imagen.length, 'Cache-Control': 'max-age=3600' });
      res.end(p.imagen);
      return;
    }
    if (ruta === '/diseno') {
      const { nombre, tr } = this.opc.cambio(quien.id);
      this.json(res, { v: a.v, n: this.n, k: huella(String(nombre)), tr: tr && { tipo: tr.tipo, ms: Math.max(150, Math.min(4000, Number(tr.ms) || 700)) }, diseno: a.diseno, fuentes: a.fuentes, historia: Object.fromEntries([...a.graficas].map((k) => [k, this.historia.get(k) || []])) });
      return;
    }
    const panel = a.paneles.get((/^\/panel\/(\w+)\.jpg$/.exec(ruta) || [])[1]);
    if (ruta === '/poster.jpg' || panel) {
      const de = panel || a.origen, k = JSON.stringify([de.fondo, de.lienzo]);
      if (!this.posters.has(k)) {
        if (this.posters.size >= 24) this.posters.delete(this.posters.keys().next().value);
        const p = Promise.resolve(this.opc.poster(de));
        p.catch(() => this.posters.delete(k));
        this.posters.set(k, p);
      }
      const jpeg = await this.posters.get(k);
      if (!jpeg) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': jpeg.length, 'Cache-Control': 'max-age=3600' });
      res.end(jpeg);
      return;
    }
    if (ruta.startsWith('/medio/')) {
      const abs = a.medios.get(ruta.slice(7));
      if (abs) { this.archivo(req, res, this.opc.paraWeb ? await this.opc.paraWeb(abs) : abs, 'max-age=86400'); return; }
    }
    if (ruta.startsWith('/fuente/') && Object.values(a.fuentes).some((f) => f.url === ruta)) {
      this.archivo(req, res, path.join(this.opc.fuentesDir, decodeURIComponent(ruta.slice(8))), 'max-age=86400');
      return;
    }
    res.writeHead(404); res.end();
  }

  async estado(req, res, q, { id: pregunta, cookie, marca }) {
    const ip = ipDe(req), modelo = nombreEquipo(req.headers['user-agent']), huella = await this.opc.huella(ip), ahora0 = Date.now();
    // Las paginas de antes no mandan su version y toman por suya la primera que reciben: con una distinta cada vez, se recargan
    const p = q.get('p') === null ? 'vieja-' + (this.viejas = (this.viejas || 0) + 1) : this.pagina;
    const id = await this.reconocer(pregunta, { copia: q.get('i'), modelo, huella });
    if (!id) { this.json(res, { p, v: null, espera: 1, n: this.n, hora: ahora0 - new Date().getTimezoneOffset() * 60000, calidad: 'auto', datos: {} }); return; }
    if (cookie && cookie !== id) this.marcar(res, id);
    const num = (k, max) => Math.max(0, Math.min(max, parseInt(q.get(k), 10) || 0));
    let e = this.equipos.get(id);
    const nuevo = !e;
    if (nuevo) {
      if (this.equipos.size >= MAX_EQUIPOS) this.conectados(); // saca a los que ya se fueron
      if (this.equipos.size >= MAX_EQUIPOS) { res.writeHead(503); res.end(); return; }
      this.equipos.set(id, e = { nombre: modelo, ip, pantalla: '', desde: ahora0 });
      if (!req.socket.remoteAddress.endsWith('127.0.0.1')) this.huboEquipos = true;
      this.opc.registrar('INFO', `web: se conectó ${modelo} (${ip})`);
    }
    Object.assign(e, { ip, ligero: q.get('q') === '1', fps: num('f', 240) || null, visto: ahora0 });
    if (q.get('e') && (e.fallos = (e.fallos || 0) + 1) <= 20) this.opc.registrar('AVISO', `web: ${modelo} avisa: ` + q.get('e').slice(0, 160).replace(/[^\x20-\x7e\u00a1-\u024f]/g, ' '));
    const w = num('w', 20000), h = num('h', 20000);
    if (w && h) {
      // girar cuenta enseguida; un cambio chico (la barra del navegador que aparece) solo si se queda
      const m = e.medida, igual = m && m.w === w && m.h === h;
      if (!m || (w > h) !== (m.w > m.h) || (!igual && e.casi === w + 'x' + h)) e.medida = { w, h };
      e.casi = w + 'x' + h;
      e.pantalla = `${e.medida.w}×${e.medida.h}`;
    }
    const d = marca || ahora0 - e.desde > SIN_MARCA_MS ? this.opc.registrarEquipo(id, { modelo, pantalla: e.pantalla, huella }) : null;
    if (nuevo) this.muestrear();
    const a = this.preparar(id), datos = {};
    if (a) for (const k of a.claves) if (k in this.datos) datos[k] = this.datos[k];
    const ahora = new Date(), s = a && this.cancion, u = a && a.usa;
    const c = s && (u.cancion || u.portada) ? { ...(u.cancion ? { titulo: s.titulo, artista: s.artista, album: s.album, app: s.app, estado: s.estado, sonando: s.sonando } : {}), portada: (u.portada && s.portada) || undefined } : undefined;
    // hora local de la PC (ms): los equipos viejos suelen tener mal el reloj
    this.json(res, { p, id: d ? id : undefined, v: a ? a.v : null, espera: a ? undefined : 1, n: this.n, hora: ahora.getTime() - ahora.getTimezoneOffset() * 60000, calidad: (d && d.calidad) || 'auto', b: this.opc.brillo(id), datos, c });
  }

  archivo(req, res, abs, cache) {
    fs.stat(abs, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end(); return; }
      const cab = { 'Content-Type': TIPOS[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache, 'Accept-Ranges': 'bytes' };
      let ini = 0, fin = st.size - 1, codigo = 200;
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // los videos se piden por partes
      if (m && (m[1] || m[2])) {
        if (m[1]) { ini = Number(m[1]); if (m[2]) fin = Math.min(fin, Number(m[2])); } else ini = Math.max(0, st.size - Number(m[2]));
        if (ini > fin) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); res.end(); return; }
        codigo = 206;
        cab['Content-Range'] = `bytes ${ini}-${fin}/${st.size}`;
      }
      cab['Content-Length'] = fin - ini + 1;
      res.writeHead(codigo, cab);
      if (req.method === 'HEAD' || !st.size) { res.end(); return; }
      const flujo = fs.createReadStream(abs, { start: ini, end: fin });
      flujo.on('error', () => res.destroy());
      res.on('close', () => flujo.destroy());
      flujo.pipe(res);
    });
  }
}

module.exports = { ServidorWeb, direcciones, ordenarIps, faltantes, datosDe, usaClima, nombreEquipo };
