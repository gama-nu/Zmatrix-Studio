'use strict';
/*
 * Sensores. Cada proveedor devuelve un objeto { clave: numero | null }.
 * Claves: cpuTemp, gpuTemp, cpuUsage, gpuUsage, cpuPower, gpuPower, cpuFreq (GHz), ramUsage,
 *         vramUsage, cpuFan, gpuFan (RPM), fps, netDown, netUp (MB/s)
 * Con LHM ademas "todos": cualquier sensor por nombre (widgets con "sensor": "...").
 *
 * Proveedores:
 *  - os   : uso de CPU y RAM reales, sin instalar nada. NO da temperaturas.
 *  - lhm  : LibreHardwareMonitor con su "Remote Web Server" activado (temperaturas, GPU, etc.).
 *  - sim  : valores simulados, para probar el diseno sin depender de nada.
 */
const os = require('os');
const fs = require('fs');
const path = require('path');

class SensoresOS {
  constructor() { this.prev = this._snap(); }
  _snap() {
    let idle = 0, total = 0;
    for (const c of os.cpus()) {
      for (const k in c.times) total += c.times[k];
      idle += c.times.idle;
    }
    return { idle, total };
  }
  async leer() {
    const s = this._snap();
    const dT = s.total - this.prev.total;
    const dI = s.idle - this.prev.idle;
    this.prev = s;
    return {
      cpuUsage: dT > 0 ? (1 - dI / dT) * 100 : 0,
      ramUsage: (1 - os.freemem() / os.totalmem()) * 100,
    };
  }
}

class SensoresSim {
  constructor() {
    this.v = { cpuTemp: 62, gpuTemp: 55, cpuUsage: 38, gpuUsage: 74, cpuPower: 65, gpuPower: 185, cpuFreq: 4.2, ramUsage: 56, vramUsage: 48, cpuFan: 874, gpuFan: 1890, pumpFan: 1450, fps: 0, netDown: 2.4, netUp: 0.3 };
  }
  async leer() {
    const paso = (x, min, max, d) => Math.min(max, Math.max(min, x + (Math.random() - 0.5) * d));
    const v = this.v;
    v.cpuTemp = paso(v.cpuTemp, 35, 90, 4);
    v.gpuTemp = paso(v.gpuTemp, 35, 85, 4);
    v.cpuUsage = paso(v.cpuUsage, 0, 100, 25);
    v.gpuUsage = paso(v.gpuUsage, 0, 100, 25);
    v.cpuPower = paso(v.cpuPower, 15, 140, 12);
    v.gpuPower = paso(v.gpuPower, 20, 300, 25);
    v.cpuFreq = paso(v.cpuFreq, 3.4, 4.8, 0.3);
    v.ramUsage = paso(v.ramUsage, 20, 80, 3);
    v.vramUsage = paso(v.vramUsage, 10, 90, 4);
    v.cpuFan = paso(v.cpuFan, 600, 2200, 120);
    v.gpuFan = paso(v.gpuFan, 0, 3000, 150);
    v.pumpFan = paso(v.pumpFan, 1300, 1700, 60);
    if (v.fps > 0) v.fps = paso(v.fps, 60, 240, 20); // 0 = sin juego (con --juego se simula uno)
    v.netDown = paso(v.netDown, 0, 50, 3);
    v.netUp = paso(v.netUp, 0, 10, 0.5);
    // Lista parecida a la de LHM (para elegir sensores en Ajustes sin hardware real)
    const placa = 'placa simulada > nuvoton nct6798d > ';
    const todos = [
      ...[['package', v.cpuTemp], ['core (tctl/tdie)', v.cpuTemp - 2]].map(([n, x]) => ['cpu simulada > temperatures > ' + n, x]),
      ...[['gpu core', v.gpuTemp], ['gpu hot spot', v.gpuTemp + 11]].map(([n, x]) => ['gpu simulada > temperatures > ' + n, x]),
      ...Array.from({ length: 15 }, (_, k) => [placa + 'voltages > voltage #' + (k + 1), +(0.3 + (k % 5) * 0.4).toFixed(3)]),
      ...Array.from({ length: 6 }, (_, k) => [placa + 'temperatures > temperature #' + (k + 1), 30 + k * 7]),
      ...Array.from({ length: 7 }, (_, k) => [placa + 'fans > fan #' + (k + 1), k === 1 ? Math.round(v.cpuFan) : k === 5 ? Math.round(v.pumpFan) : 0]),
    ];
    return { ...v, todos: todos.map(([n, x]) => ({ n, v: x })) };
  }
}

/* ---- LibreHardwareMonitor (servidor web remoto: http://localhost:8085/data.json) ---- */
// LHM manda texto con unidad ("65,5 °C", "1.2 MB/s"). Las velocidades se normalizan a KB/s,
// porque LHM cambia la unidad (B/s, KB/s, MB/s) segun la magnitud.
const VEL = { 'b/s': 1 / 1024, 'kb/s': 1, 'mb/s': 1024, 'gb/s': 1024 * 1024 };
function numero(txt) {
  if (txt == null) return null;
  const t = String(txt).replace(',', '.');
  const m = t.match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0]);
  const u = t.slice(m.index + m[0].length).trim().toLowerCase();
  return VEL[u] != null ? v * VEL[u] : v;
}

function aplanar(nodo, ancestros, out) {
  const ruta = [...ancestros, { texto: nodo.Text || '', icono: nodo.ImageURL || '' }];
  const hijos = nodo.Children || [];
  if (!hijos.length) {
    const v = numero(nodo.Value);
    if (v !== null) out.push({ ruta, texto: nodo.Text || '', valor: v });
  } else {
    for (const h of hijos) aplanar(h, ruta, out);
  }
}

const iconos = (h) => h.ruta.map((r) => r.icono.toLowerCase()).join(' ');
const grupos = (h) => h.ruta.map((r) => r.texto.toLowerCase());

function buscar(hojas, { grupo, hw, preferir }) {
  const cand = hojas.filter((h) => grupos(h).includes(grupo) && hw.test(iconos(h)));
  if (!cand.length) return null;
  if (preferir) {
    const p = cand.find((c) => preferir.test(c.texto));
    if (p) return p;
  }
  return cand[0];
}

// Texto completo de un sensor (sin la raiz ni el nombre de la PC): "AMD Ryzen 9 5900XT > Temperatures > Core (Tctl/Tdie)"
const nombreCompleto = (h) => h.ruta.map((r) => r.texto).filter(Boolean).slice(2).join(' > ');

async function leerHojasLHM(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(800) });
  const raiz = await r.json();
  const hojas = [];
  aplanar(raiz, [], hojas);
  return hojas;
}

class SensoresLHM {
  // mapa: { clave: "texto que aparece en el nombre completo del sensor" } para elegir a mano
  // directo: lector sin la app de LHM (lhm.js); si no, se pide el data.json a su servidor web
  constructor(url, mapa = {}, directo = null) { this.url = url; this.mapa = mapa; this.directo = directo; }
  async leer() {
    let hojas;
    if (this.directo) { hojas = []; aplanar(this.directo.raiz(), [], hojas); }
    else hojas = await leerHojasLHM(this.url);
    const CPU = /cpu/, GPU = /(nvidia|ati|gpu)/; // iconos de LHM: cpu.png, nvidia.png, ati.png (Radeon)
    const out = {};
    const get = (k, crit) => { const h = buscar(hojas, crit); out[k] = h ? h.valor : null; };
    get('cpuTemp', { grupo: 'temperatures', hw: CPU, preferir: /package|tctl|tdie/i });
    get('gpuTemp', { grupo: 'temperatures', hw: GPU, preferir: /gpu core|core/i });
    get('cpuUsage', { grupo: 'load', hw: CPU, preferir: /cpu total/i });
    get('gpuUsage', { grupo: 'load', hw: GPU, preferir: /gpu core/i });
    get('cpuPower', { grupo: 'powers', hw: CPU, preferir: /package/i });
    get('gpuPower', { grupo: 'powers', hw: GPU, preferir: /package|total|gpu power|core/i });
    get('gpuFan', { grupo: 'fans', hw: GPU, preferir: /fan/i });
    // Ventilador de CPU: en la placa madre se llama distinto en cada modelo
    const fans = hojas.filter((h) => grupos(h).includes('fans') && !GPU.test(iconos(h)));
    // Bomba: por nombre (pump/aio). Si la placa no da nombres ("Fan #1...") se toma el ventilador
    // de la placa que gira mas rapido y por encima de 1800 RPM (las bombas de AIO van fijas y altas).
    // Si adivina mal, se elige a mano en Ajustes.
    let bomba = fans.find((h) => /pump|aio|bomba/i.test(h.texto));
    const fanCpu = fans.find((h) => /cpu/i.test(h.texto) && h !== bomba) || fans.find((h) => h.valor > 0 && h.valor < 1800 && h !== bomba) || fans.find((h) => h.valor > 0 && h !== bomba);
    if (!bomba) bomba = fans.filter((h) => h !== fanCpu && h.valor >= 1800).sort((a, b) => b.valor - a.valor)[0];
    out.cpuFan = fanCpu ? fanCpu.valor : null;
    out.pumpFan = bomba ? bomba.valor : null;
    // VRAM: usada / total. OJO: en Radeon "Load > GPU Memory" es la actividad del controlador de
    // memoria, no el uso; solo se usa como ultimo recurso.
    const vUsed = hojas.find((h) => GPU.test(iconos(h)) && /^gpu memory used/i.test(h.texto));
    const vTot = hojas.find((h) => GPU.test(iconos(h)) && /^gpu memory total/i.test(h.texto));
    const vLoad = hojas.find((h) => grupos(h).includes('load') && GPU.test(iconos(h)) && /^gpu memory$/i.test(h.texto));
    out.vramUsage = vUsed && vTot && vTot.valor > 0 ? (vUsed.valor / vTot.valor) * 100 : vLoad ? vLoad.valor : null;
    // FPS del juego en pantalla completa (lo reporta el driver de AMD)
    const fps = hojas.find((h) => GPU.test(iconos(h)) && /fps/i.test(h.texto));
    out.fps = fps ? fps.valor : null;
    // RAM total del sistema
    const ram = hojas.find((h) => /^total memory > load > memory$/i.test(nombreCompleto(h)));
    if (ram) out.ramUsage = ram.valor;
    // Red: el adaptador fisico con mas trafico (se ignoran los filtros duplicados "-QoS", "-WFP"...)
    const red = (tipo) => {
      const v = hojas.filter((h) => grupos(h).includes('throughput') && new RegExp(tipo + ' speed', 'i').test(h.texto) && !/-(qos|wfp|hyper-v)/i.test(nombreCompleto(h)));
      return v.length ? Math.max(...v.map((h) => h.valor)) / 1024 : null; // MB/s
    };
    out.netDown = red('download');
    out.netUp = red('upload');
    // Frecuencia CPU = el mayor reloj de nucleo, en GHz
    const clocks = hojas.filter((h) => grupos(h).includes('clocks') && CPU.test(iconos(h)) && /core/i.test(h.texto));
    out.cpuFreq = clocks.length ? Math.max(...clocks.map((c) => c.valor)) / 1000 : null;
    // Todos los sensores por nombre, para widgets con "sensor": "parte del nombre"
    out.todos = hojas.map((h) => ({ n: nombreCompleto(h).toLowerCase(), v: h.valor }));
    // Asignaciones manuales del diseno (tienen prioridad)
    for (const [k, texto] of Object.entries(this.mapa)) {
      const h = buscarPorNombre(out.todos, texto);
      if (h) out[k] = h.v;
    }
    return out;
  }
}

// Busca por parte del nombre; el texto exacto del sensor gana a una coincidencia parcial
function buscarPorNombre(todos, texto) {
  if (!todos || texto == null) return null;
  const t = String(texto).toLowerCase().trim();
  return todos.find((x) => x.n === t) || todos.find((x) => x.n.endsWith(t)) || todos.find((x) => x.n.includes(t)) || null;
}

// Lista todos los sensores de LibreHardwareMonitor (para elegir nombres en "mapa")
async function listarLHM(url = 'http://localhost:8085/data.json') {
  const hojas = await leerHojasLHM(url);
  return hojas.map((h) => `${nombreCompleto(h)} = ${h.valor}`);
}

/*
 * LHM no respondio al arrancar (por ejemplo: recien instalado, el driver PawnIO todavia no estaba o LHM
 * esperaba una respuesta en pantalla). En vez de quedarse sin temperaturas hasta reiniciar Zmatrix, se
 * vuelve a intentar abrirlo en segundo plano cada "cadaMs"; cuando responde, sus datos entran solos.
 */
class SensoresLHMReintento {
  constructor({ url, mapa, abrir, cadaMs = 30000 }) {
    this.url = url; this.mapa = mapa; this.abrir = abrir; this.cadaMs = cadaMs;
    this.prov = null; this.proc = null; this.cerrado = false; this.ocupado = false;
    this.timer = setInterval(() => this.intentar(), cadaMs);
    if (this.timer.unref) this.timer.unref();
  }
  async intentar() {
    if (this.prov || this.ocupado || this.cerrado) return;
    this.ocupado = true;
    try {
      const r = await this.abrir();
      if (this.cerrado) { if (r.proc) try { r.proc.kill(); } catch (_) {} return; }
      if (r.estado === 'iniciado' || r.estado === 'ya-corria') {
        this.proc = r.proc || null;
        this.prov = new SensoresLHM(this.url, this.mapa);
        clearInterval(this.timer);
        console.log('LibreHardwareMonitor ya responde (' + (r.estado === 'iniciado' ? 'abierto por Zmatrix' : 'ya estaba abierto') + '): temperaturas activas');
      }
    } catch (_) {
    } finally { this.ocupado = false; }
  }
  async leer() { return this.prov ? this.prov.leer() : {}; }
  cerrar() {
    this.cerrado = true; clearInterval(this.timer);
    if (this.proc) try { this.proc.kill(); } catch (_) {}
  }
}

/* Datos que manda la app (motores auxiliares: asi no abren otra vez LibreHardwareMonitor ni PresentMon) */
const deApp = { valores: {}, leer: async () => deApp.valores };

/* Combina proveedores: el primero que da un valor no nulo gana */
class Combinado {
  constructor(lista) { this.lista = lista; }
  cerrar() { for (const p of this.lista) if (p.cerrar) p.cerrar(); }
  async leer() {
    const res = {};
    for (const p of this.lista) {
      try {
        const o = await p.leer();
        for (const k in o) if (res[k] == null && o[k] != null) res[k] = o[k];
      } catch (_) { /* proveedor no disponible en este ciclo */ }
    }
    return res;
  }
}

// Espera hasta "ms" a que el lector directo de la temperatura del CPU (lo minimo para darlo por bueno)
async function validarDirecto(prov, ms) {
  const fin = Date.now() + ms;
  let ult = {};
  for (;;) {
    try { ult = await prov.leer(); } catch (_) { ult = {}; }
    if (ult.cpuTemp != null) return { ok: true, n: (ult.todos || []).length };
    if (Date.now() >= fin) return { ok: false, n: (ult.todos || []).length, falta: (ult.todos || []).length ? 'la temperatura del CPU' : 'ningun sensor' };
    await new Promise((r) => setTimeout(r, 700));
  }
}

async function crearSensoresBase(cfg, forzarSim) {
  const origen = forzarSim ? 'sim' : cfg.origen || 'auto';
  const url = cfg.lhmUrl || 'http://localhost:8085/data.json';
  const mapa = cfg.mapa || {};
  if (origen === 'sim') return { nombre: 'simulado', lista: [new SensoresSim()] };
  if (origen === 'app') return { nombre: 'de Zmatrix', lista: [deApp] };
  if (origen === 'os') return { nombre: 'os (sin temperaturas)', lista: [new SensoresOS()] };
  // Si LHM no esta abierto y esta en herramientas\, se inicia solo ("lhm": { "iniciar": false } lo evita)
  let lhmProc = null;
  let notaLHM = '';
  const lcfg = cfg.lhm || {};
  // Sin abrir la app de LHM (sin icono): si no hay un LHM ya abierto y esta su libreria en herramientas\
  if ((origen === 'auto' || origen === 'lhm') && lcfg.modo !== 'app' && lcfg.iniciar !== false) {
    const L = require('./lhm');
    if (!(await L.responde(url))) {
      const d = await L.iniciarDirecto(cfg.baseDir || process.cwd(), { comando: lcfg.comandoDirecto, esperaMs: lcfg.esperaDirecto });
      if (d.estado === 'listo') {
        const lector = d.lector;
        const prov = new SensoresLHM(url, mapa, lector);
        // Solo se acepta si da lo importante (la temperatura del CPU necesita el controlador de LHM
        // y permisos de administrador); si no, se abre la app como antes.
        const v = await validarDirecto(prov, lcfg.validarMs != null ? lcfg.validarMs : 10000);
        const info = lector.info || {};
        const hw = (info.hardware || []).join(' | ');
        if (v.ok) {
          console.log('Sensores leidos sin abrir LibreHardwareMonitor (' + v.n + ' sensores; admin: ' + info.admin + '; .NET ' + (info.net || '?') + '; ' + hw + ')');
          return { nombre: 'LibreHardwareMonitor (sin abrir la app) + os', lista: [prov, new SensoresOS(), { leer: async () => ({}), cerrar: () => lector.cerrar() }] };
        }
        lector.cerrar();
        console.warn('Aviso: la lectura sin abrir LibreHardwareMonitor no dio ' + v.falta + ' (' + v.n + ' sensores; admin: ' + info.admin + '; .NET ' + (info.net || '?') + '; hardware: ' + (hw || 'ninguno') + (lector.error ? '; error: ' + lector.error.trim().split('\n').pop().slice(0, 200) : '') + '). Abro la app como antes.');
      } else if (d.estado === 'error') console.warn('Aviso: no pude leer los sensores sin abrir LibreHardwareMonitor (' + d.mensaje + '). Abro la app como antes.');
    }
  }
  let fallaLHM = false;
  const abrirLHM = () => require('./lhm').asegurarLHM({ baseDir: cfg.baseDir || process.cwd(), url, comando: lcfg.comando, oculto: lcfg.ocultarIcono !== false });
  if (lcfg.iniciar !== false && (origen === 'auto' || origen === 'lhm')) {
    // sin icono (opcion "ocultarIcono"): LHM arranca sin icono en la bandeja y con la ventana oculta
    const r = await abrirLHM();
    fallaLHM = r.estado === 'error';
    if (r.estado === 'iniciado') { lhmProc = r.proc; notaLHM = ' (iniciado por zmatrix)'; }
    // su icono va al area oculta de la bandeja ("lhm": { "ocultarIcono": false } lo deja como esta)
    // si ya estaba abierto (abierto a mano o con Windows) solo se puede mandar su icono a la
    // flechita ^ (Windows 11); sin icono solo queda si lo abre Zmatrix
    if (r.estado === 'ya-corria' && (cfg.lhm || {}).ocultarIcono !== false) require('./lhm').ocultarIconoLHMLuego();
    if (r.estado === 'iniciado') console.log('LibreHardwareMonitor abierto por Zmatrix' + ((cfg.lhm || {}).ocultarIcono !== false ? ' (oculto: sin icono ni ventana)' : ''));
    if (r.estado === 'ya-corria') console.log('LibreHardwareMonitor ya estaba abierto: se usa ese');
    else if (r.estado === 'error') console.warn('Aviso: no pude iniciar LibreHardwareMonitor: ' + r.mensaje);
  }
  // si no se pudo abrir, se reintenta en segundo plano (no hace falta reiniciar Zmatrix)
  if (fallaLHM && lcfg.reintentar !== false) {
    const cadaMs = lcfg.reintentoMs || 30000;
    const prov = new SensoresLHMReintento({ url, mapa, abrir: abrirLHM, cadaMs });
    return { nombre: 'os (LibreHardwareMonitor no responde todavia: se reintenta cada ' + Math.round(cadaMs / 1000) + ' s)', lista: [prov, new SensoresOS()] };
  }
  const conLHM = (lista) => { if (lhmProc) lista.push({ leer: async () => ({}), cerrar: () => { try { lhmProc.kill(); } catch (_) {} } }); return lista; };
  if (origen === 'lhm') return { nombre: 'LibreHardwareMonitor' + notaLHM + ' + os', lista: conLHM([new SensoresLHM(url, mapa), new SensoresOS()]) };
  try { // auto: usa LHM si responde
    await new SensoresLHM(url, mapa).leer();
    return { nombre: 'LibreHardwareMonitor' + notaLHM + ' + os', lista: conLHM([new SensoresLHM(url, mapa), new SensoresOS()]) };
  } catch (_) {
    return { nombre: 'os (LibreHardwareMonitor no responde: las temperaturas saldran "--")', lista: [new SensoresOS()] };
  }
}

/*
 * cfg.fps (opcional): { "origen": "auto" | "presentmon" | "driver", "presentmon": "ruta al .exe", "excluir": ["juego.exe"],
 *                       "modo": "ventanas" | "pantalla" | "lista", "solo": ["juego.exe"] (modo lista) }
 *  - auto: si hay un PresentMon*.exe en la carpeta "herramientas", mide cualquier juego con el;
 *          si no, usa el sensor del driver de AMD (solo pantalla completa).
 */
async function crearSensores(cfg = {}, forzarSim = false, baseDir = process.cwd()) {
  const base = await crearSensoresBase({ ...cfg, baseDir }, forzarSim);
  const fcfg = cfg.fps || {};
  let pm = null;
  if (!forzarSim && fcfg.origen !== 'driver') {
    const { FpsPresentMon, buscarPresentMon } = require('./fps');
    const exe = fcfg.presentmon ? path.resolve(baseDir, fcfg.presentmon) : buscarPresentMon(baseDir);
    if (exe && fs.existsSync(exe)) {
      pm = new FpsPresentMon({ exe, excluir: fcfg.excluir, permitir: fcfg.permitir, modo: fcfg.modo, solo: fcfg.solo });
      pm.iniciar();
      base.lista.unshift(pm); // primero: sus FPS tienen prioridad sobre los del driver
    } else if (fcfg.origen === 'presentmon') {
      console.warn('Aviso: no encontre PresentMon (' + (exe || 'herramientas\\PresentMon*.exe') + '). Los FPS saldran solo en pantalla completa.');
    }
  }
  base.nombre += pm ? ' | FPS: PresentMon' : forzarSim ? '' : ' | FPS: driver (solo pantalla completa)';
  return { nombre: base.nombre, prov: new Combinado(base.lista), pm };
}

module.exports = { crearSensores, listarLHM, aplanar, buscarPorNombre, numero, Combinado, deApp };
