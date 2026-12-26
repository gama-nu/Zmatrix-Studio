'use strict';
/*
 * Dispositivos donde se ve Zmatrix: el LCD y los navegadores que se han conectado (telefonos, tablets, teles).
 *  - Uno es el principal: su diseno es config.ultimoDiseno; config.auto, config.carruseles y config.ajustes son suyos.
 *  - Los demas siguen al principal o tienen un diseno propio (modo 'propio'), con sus propias reglas y carruseles.
 *  - Transicion, alertas, resumen, noche y apagado: los del principal, salvo los que tengan los suyos.
 *  - Cada navegador ve el diseno con la forma de su pantalla, vertical u horizontal. Se genera solo del diseno cuadrado
 *    (formas.js del motor), asi que sigue sus cambios, hasta que se edita: entonces esa orientacion se guarda aparte en
 *    disenos/equipos/<id>/<vertical|horizontal>/<nombre>.json y ya no se genera.
 *  - Un diseno cuadrado puede tener una version para un dispositivo: disenos/equipos/<id>/<nombre>.json (la del LCD
 *    cuando no es el principal, o las que se hicieron antes de que cada pantalla tuviera su forma).
 *
 * config.dispositivos = [{ id, nombre, modelo, pantalla, visto, modo, diseno, calidad, copias, pantallas, enteros, otros, huellas, disenos, cambio, ajustes }]   (el LCD tiene id 'lcd')
 * copias: versiones que solo son una copia (nadie las ha editado). Si el dispositivo sigue al principal no cuentan,
 * para que vea el diseno del principal tal como esta ahora.
 * pantallas: { vertical: 'ancho×alto', horizontal } como la midio el navegador en cada orientacion
 * enteros: ['vertical/nombre'] orientaciones en «Entero y centrado» (sin reacomodar)
 * disenos: los de «De este dispositivo» en Inicio: los que se han elegido o hecho para el. No son copias: siguen al
 *   original hasta que se editan
 * cambio: { auto, carruseles, carruselActivo }, como en config; solo cuenta con diseno propio
 * ajustes: { transicion, alertas, resumen, noche, apagado }: solo los que son suyos; los que faltan, como el principal
 * config.soloDe = { nombre: [ids] }: disenos que solo existen para esos dispositivos; no salen en la biblioteca general
 * otros: marcas que tambien son de este dispositivo (se unio con otro, o perdio la suya y se le reconocio)
 * huellas: de sus direcciones MAC (nunca la MAC), para reconocerlo si pierde la marca; ver web/vecinos.js
 * calidad: 'auto' | 'ligera' | 'normal' | 'pc' (la PC dibuja y manda imagenes; gasta mas CPU)
 */
const fs = require('fs');
const path = require('path');

const LCD = 'lcd';
const CALIDADES = ['auto', 'ligera', 'normal', 'pc'];
const MAXIMO = 60, OTROS = 8, HUELLAS = 4;
const CARPETA = 'equipos';
const AJUSTES = ['transicion', 'alertas', 'resumen', 'noche', 'apagado'];
const ORIENTACIONES = ['vertical', 'horizontal'];
const orientacionDe = (w, h) => (w > h ? 'horizontal' : 'vertical');
const medidas = (t) => { const m = /^(\d+)×(\d+)$/.exec(t || ''); return m && +m[1] && +m[2] ? { w: +m[1], h: +m[2] } : null; };
const cambioVacio = () => ({ auto: { activo: false, predeterminado: null, reglas: [] }, carruseles: [], carruselActivo: null });
const esObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const idValido = (id) => id === LCD || /^[0-9a-f]{16}$/.test(id);

class Dispositivos {
  // config: el objeto vivo de la app; disenosDir: carpeta de disenos; guardar(): escribe config.json
  constructor(config, disenosDir, guardar) {
    Object.assign(this, { config, disenosDir, guardar });
  }

  // Deja la lista en orden (config.json puede venir de una version anterior o editado a mano)
  normalizar() {
    const c = this.config, vistos = new Set();
    c.dispositivos = (Array.isArray(c.dispositivos) ? c.dispositivos : []).filter((d) => d && idValido(d.id) && !vistos.has(d.id) && vistos.add(d.id));
    if (!vistos.has(LCD)) c.dispositivos.unshift({ id: LCD, nombre: 'MasterLiquid 360', modo: 'principal', diseno: null });
    for (const d of c.dispositivos) {
      d.nombre = String(d.nombre || 'Dispositivo').slice(0, 40);
      if (!Array.isArray(d.copias)) d.copias = [];
      if (d.id !== LCD) {
        for (const k of ['enteros', 'otros', 'huellas']) if (!Array.isArray(d[k])) d[k] = [];
        if (!d.pantallas || typeof d.pantallas !== 'object') { const m = medidas(d.pantalla); d.pantallas = m ? { [orientacionDe(m.w, m.h)]: d.pantalla } : {}; }
      }
      if (d.modo !== 'propio' || !d.diseno) d.modo = 'principal';
      if (!Array.isArray(d.disenos)) d.disenos = [d.id === (c.principal || LCD) ? c.ultimoDiseno : d.modo === 'propio' ? d.diseno : null, ...this.versiones(d.id).filter((n) => !d.copias.includes(n)).map((n) => n.split('/').pop())];
      d.disenos = [...new Set(d.disenos)].filter((n) => typeof n === 'string' && n);
      if (d.id !== LCD && !CALIDADES.includes(d.calidad)) d.calidad = 'auto';
      if (d.cambio) {
        const { auto, carruseles, carruselActivo } = d.cambio, v = cambioVacio();
        d.cambio = { auto: { ...v.auto, ...(esObjeto(auto) ? auto : {}) }, carruseles: Array.isArray(carruseles) ? carruseles : [], carruselActivo: carruselActivo || null };
        if (!Array.isArray(d.cambio.auto.reglas)) d.cambio.auto.reglas = [];
      }
      d.ajustes = Object.fromEntries(AJUSTES.filter((k) => d.ajustes && esObjeto(d.ajustes[k])).map((k) => [k, d.ajustes[k]]));
    }
    if (!this.de(c.principal)) c.principal = LCD;
    if (!c.soloDe || typeof c.soloDe !== 'object' || Array.isArray(c.soloDe)) c.soloDe = {};
    for (const [n, ids] of Object.entries(c.soloDe)) {
      const l = (Array.isArray(ids) ? ids : []).filter((id) => this.de(id));
      if (l.length && fs.existsSync(this.rutaBase(n))) c.soloDe[n] = l; else delete c.soloDe[n];
    }
  }

  get lista() { return this.config.dispositivos; }
  de(id) { return this.config.dispositivos.find((d) => d.id === id) || null; }
  // Dispositivo al que pertenece esa marca (o la misma marca, si no es de ninguno)
  quienEs(id) { if (this.de(id)) return id; const d = this.lista.find((x) => (x.otros || []).includes(id)); return d ? d.id : id; }
  reconocer(marca, id) {
    const d = this.de(id);
    if (!d || id === LCD || !idValido(marca) || this.de(marca)) return;
    d.otros = [marca, ...d.otros.filter((x) => x !== marca)].slice(0, OTROS);
    this.guardar();
  }
  buscarHuella(huella, modelo) { const l = this.lista.filter((d) => (d.huellas || []).includes(huella) && d.modelo === modelo); return l.length === 1 ? l[0].id : null; }
  // «Es el mismo que…»: queda uno, con su nombre y su configuracion; hereda los disenos del otro que no tenga
  unir(id, conservar) {
    const a = this.de(id), b = this.de(conservar);
    if (!a || !b || a === b || id === LCD || conservar === LCD) throw new Error('Esos dispositivos no se pueden unir');
    if (this.esPrincipal(id)) this.ponerPrincipal(conservar);
    for (const n of this.versiones(id)) {
      const destino = this.rutaVersion(conservar, n);
      if (this.tieneVersion(conservar, n)) { this.aPapelera(this.rutaVersion(id, n), n.split('/').reverse().join(' ') + ' ' + id.slice(0, 4)); continue; }
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.renameSync(this.rutaVersion(id, n), destino);
      if (a.copias.includes(n)) b.copias.push(n);
    }
    for (const n of Object.keys(this.config.soloDe)) this.config.soloDe[n] = [...new Set(this.config.soloDe[n].map((x) => (x === id ? conservar : x)))];
    for (const n of a.disenos) this.agregar(conservar, n);
    b.otros = [...new Set([id, ...a.otros, ...b.otros])].slice(0, OTROS);
    b.huellas = [...new Set([...a.huellas, ...b.huellas])].slice(0, HUELLAS);
    b.pantallas = { ...b.pantallas, ...a.pantallas };
    if (!this.esPrincipal(conservar)) {
      if (!b.cambio && a.cambio) b.cambio = a.cambio;
      if (!Object.keys(b.ajustes).length) b.ajustes = a.ajustes;
    }
    if ((a.visto || 0) > (b.visto || 0)) { b.visto = a.visto; b.pantalla = a.pantalla; b.modelo = a.modelo; }
    this.config.dispositivos = this.lista.filter((d) => d !== a);
    this.guardar();
  }
  /* --- cambio automatico --- */
  // De quien son las reglas y los carruseles que cambian lo que muestra
  duenoDe(id) { return this.sigue(id) ? this.config.principal : id; }
  // { auto, carruseles, carruselActivo } de ese dispositivo (el objeto vivo). Los del principal estan en config
  cambioDe(id) {
    if (this.duenoDe(id) === this.config.principal) return this.config;
    const d = this.de(id);
    return d.cambio || (d.cambio = cambioVacio());
  }
  // De quien sale un ajuste suyo: el mismo, si lo tiene propio, o el principal
  fuenteDe(id, k) { return !this.esPrincipal(id) && ((this.de(id) || {}).ajustes || {})[k] ? id : this.config.principal; }
  ajusteDe(id, k) { const f = this.fuenteDe(id, k); return this.esPrincipal(f) ? this.config.ajustes[k] : this.de(f).ajustes[k]; }
  // valor null: vuelve a ser igual que el del principal
  ponerAjuste(id, k, valor) {
    const d = this.de(id);
    if (!d || !AJUSTES.includes(k)) return;
    if (this.esPrincipal(id)) { if (esObjeto(valor)) this.config.ajustes[k] = valor; } else if (esObjeto(valor)) d.ajustes[k] = valor; else delete d.ajustes[k];
    this.guardar();
  }
  // Lo que ponen una regla o un carrusel: no entra a «De este dispositivo» ni se escribe en el disco cada vez
  mostrar(id, nombre) { const d = this.de(id); if (d && !this.esPrincipal(id)) { d.modo = 'propio'; d.diseno = nombre; } }

  esPrincipal(id) { return id === this.config.principal; }
  sigue(id) { const d = this.de(id); return !this.esPrincipal(id) && (!d || d.modo !== 'propio'); }

  rutaBase(nombre) { return path.join(this.disenosDir, nombre + '.json'); }
  rutaVersion(id, nombre) { return path.join(this.disenosDir, CARPETA, id, nombre + '.json'); }
  tieneVersion(id, nombre) { return idValido(id) && fs.existsSync(this.rutaVersion(id, nombre)); }

  // ¿Se ve su version? Una copia sin editar solo cuenta en el LCD con diseno propio: las formas de los navegadores siguen al original
  usaVersion(id, nombre) {
    return this.tieneVersion(id, nombre) && !((id !== LCD || this.sigue(id)) && this.de(id).copias.includes(nombre));
  }

  // Nombre del diseno que muestra. Si el suyo ya no existe, el del principal.
  nombreDe(id) {
    const d = this.de(id);
    if (this.esPrincipal(id) || this.sigue(id)) return this.config.ultimoDiseno;
    return this.tieneVersion(id, d.diseno) || fs.existsSync(this.rutaBase(d.diseno)) ? d.diseno : this.config.ultimoDiseno;
  }
  // Archivo de donde sale: su version; si sigue al principal, la del principal; si no, el de la galeria
  archivoDe(id, nombre = this.nombreDe(id)) {
    if (this.usaVersion(id, nombre)) return this.rutaVersion(id, nombre);
    if (this.sigue(id) && this.tieneVersion(this.config.principal, nombre)) return this.rutaVersion(this.config.principal, nombre);
    return this.rutaBase(nombre);
  }
  // Donde se guarda lo que se edita desde ese dispositivo: el principal edita el de la galeria; los demas, su version
  destinoDe(id, nombre) {
    return this.esPrincipal(id) && !this.tieneVersion(id, nombre) ? this.rutaBase(nombre) : this.rutaVersion(id, nombre);
  }

  /* --- la forma de cada pantalla --- */
  clave(o, nombre) { return o + '/' + nombre; }
  tieneForma(id, o, nombre) { return id !== LCD && ORIENTACIONES.includes(o) && this.tieneVersion(id, this.clave(o, nombre)); }
  // 'propia' (editada a mano) | 'entero' | 'auto'
  estadoForma(id, o, nombre) {
    if (this.tieneForma(id, o, nombre)) return 'propia';
    return (this.de(id).enteros || []).includes(this.clave(o, nombre)) ? 'entero' : 'auto';
  }
  // Archivo de una orientacion hecha a mano: la suya o, si sigue al principal, la del principal. null = se genera
  archivoForma(id, o, nombre) {
    if (this.tieneForma(id, o, nombre)) return this.rutaVersion(id, this.clave(o, nombre));
    const p = this.config.principal;
    return this.estadoForma(id, o, nombre) === 'auto' && this.sigue(id) && !this.usaVersion(id, nombre) && this.tieneForma(p, o, nombre) ? this.rutaVersion(p, this.clave(o, nombre)) : null;
  }
  // La orientacion vuelve a generarse; la que se habia editado va a la papelera
  ponerForma(id, o, nombre, modo) {
    const d = this.de(id), c = this.clave(o, nombre);
    if (!d || id === LCD || !ORIENTACIONES.includes(o)) return;
    if (this.tieneForma(id, o, nombre)) this.aPapelera(this.rutaVersion(id, c), `${nombre} ${o} ${id.slice(0, 4)}`);
    d.enteros = d.enteros.filter((x) => x !== c);
    if (modo === 'entero') d.enteros.push(c);
    this.guardar();
  }
  // Se guardo a mano: ya no se genera
  formaEditada(id, o, nombre) { const d = this.de(id); d.enteros = d.enteros.filter((x) => x !== this.clave(o, nombre)); }
  // Pixeles de su pantalla en esa orientacion. Si nunca se ha visto asi, la otra girada
  medida(id, o) {
    const d = this.de(id) || {}, p = d.pantallas || {};
    const otra = medidas(p[o === 'vertical' ? 'horizontal' : 'vertical']);
    return medidas(p[o]) || (otra ? { w: otra.h, h: otra.w } : o === 'vertical' ? { w: 480, h: 800 } : { w: 800, h: 480 });
  }
  orientacion(id) { const m = medidas((this.de(id) || {}).pantalla); return m ? orientacionDe(m.w, m.h) : 'vertical'; }

  // Un navegador se conecto o cambio de tamano
  registrar(id, { modelo, pantalla, huella }) {
    if (!idValido(id) || id === LCD) return null;
    let d = this.de(id);
    const ahora = Date.now();
    if (!d) {
      if (this.lista.length >= MAXIMO) { // sale el que lleva mas tiempo sin verse
        const viejo = this.lista.filter((x) => x.id !== LCD && !this.esPrincipal(x.id)).sort((a, b) => (a.visto || 0) - (b.visto || 0))[0];
        this.olvidar(viejo.id);
      }
      let nombre = modelo, k = 2;
      while (this.lista.some((x) => x.nombre === nombre)) nombre = `${modelo} ${k++}`;
      d = { id, nombre, modelo, pantalla, visto: ahora, modo: 'principal', diseno: null, calidad: 'auto', copias: [], pantallas: {}, enteros: [], disenos: [], ajustes: {}, otros: [], huellas: huella ? [huella] : [] };
      const m = medidas(pantalla);
      if (m) d.pantallas[orientacionDe(m.w, m.h)] = pantalla;
      this.lista.push(d);
      this.guardar();
      return d;
    }
    const nueva = huella && d.huellas[0] !== huella;
    if (nueva) d.huellas = [huella, ...d.huellas.filter((h) => h !== huella)].slice(0, HUELLAS);
    const guardar = nueva || (pantalla && d.pantalla !== pantalla) || ahora - (d.visto || 0) > 600000; // no escribir el disco cada segundo
    const m = medidas(pantalla);
    if (m) { d.pantalla = pantalla; d.pantallas[orientacionDe(m.w, m.h)] = pantalla; }
    if (guardar) { d.visto = ahora; this.guardar(); }
    return d;
  }

  /* --- biblioteca: la general y la de cada dispositivo --- */
  enBiblioteca(nombre) { return !this.config.soloDe[nombre]; }
  ve(id, nombre) { return this.enBiblioteca(nombre) || this.config.soloDe[nombre].includes(id); }
  agregar(id, nombre) {
    const d = this.de(id), solo = this.config.soloDe[nombre];
    if (!d || !nombre) return;
    if (!d.disenos.includes(nombre)) d.disenos.push(nombre);
    if (solo && !solo.includes(id)) solo.push(id);
  }
  // Un diseno nuevo: el del principal entra a la biblioteca general; el de otro dispositivo es solo suyo
  creado(id, nombre) {
    if (!this.esPrincipal(id)) this.config.soloDe[nombre] = [id];
    this.agregar(id, nombre);
    this.guardar();
  }
  // La copia de un diseno se lleva lo que este dispositivo le habia adaptado
  duplicar(id, origen, nuevo) {
    if (id === LCD) { if (this.usaVersion(id, origen)) fs.copyFileSync(this.rutaVersion(id, origen), this.rutaBase(nuevo)); return; }
    const d = this.de(id);
    for (const p of ['', ...ORIENTACIONES.map((o) => o + '/')]) if (this.tieneVersion(id, p + origen) && !(!p && d.copias.includes(origen))) fs.copyFileSync(this.rutaVersion(id, p + origen), this.rutaVersion(id, p + nuevo));
    d.enteros.push(...d.enteros.filter((x) => x.split('/')[1] === origen).map((x) => x.split('/')[0] + '/' + nuevo));
    this.guardar();
  }
  aBiblioteca(nombre) { delete this.config.soloDe[nombre]; this.guardar(); }
  // Lo lleva a otro dispositivo como lo tiene este. Si el otro tenia su version, va a la papelera
  copiarA(id, nombre, a) {
    if (!this.de(id) || !this.de(a) || id === a) throw new Error('Elige otro dispositivo');
    if (a !== LCD) {
      const suyas = this.versiones(id).filter((n) => n.split('/').pop() === nombre && !(n === nombre && this.de(id).copias.includes(n)));
      this.quitarVersion(a, nombre);
      for (const n of suyas) { fs.mkdirSync(path.dirname(this.rutaVersion(a, n)), { recursive: true }); fs.copyFileSync(this.rutaVersion(id, n), this.rutaVersion(a, n)); }
      this.de(a).enteros = this.de(a).enteros.filter((x) => x.split('/')[1] !== nombre).concat((this.de(id).enteros || []).filter((x) => x.split('/')[1] === nombre));
    }
    this.agregar(a, nombre);
    this.guardar();
  }
  // Fuera de su lista, con lo que se le habia adaptado. true: ya no es de nadie
  quitarDe(id, nombre) {
    const d = this.de(id), solo = this.config.soloDe[nombre];
    if (this.nombreDe(id) === nombre) throw new Error('Es el que se está viendo: elige otro diseño antes de quitarlo');
    if (!this.esPrincipal(id)) this.quitarVersion(id, nombre);
    d.disenos = d.disenos.filter((n) => n !== nombre);
    if (d.diseno === nombre) d.diseno = null;
    if (solo) this.config.soloDe[nombre] = solo.filter((x) => x !== id);
    this.guardar();
    return !!solo && !this.config.soloDe[nombre].length;
  }
  // Para Inicio: [{ nombre, estado: 'original' | 'editado' | 'solo' }]
  misDisenos(id) {
    const d = this.de(id), v = new Set(this.versiones(id).filter((n) => !d.copias.includes(n)).map((n) => n.split('/').pop()));
    return d.disenos.filter((n) => this.ve(id, n) && fs.existsSync(this.rutaBase(n))).map((nombre) => ({ nombre, estado: !this.enBiblioteca(nombre) ? 'solo' : v.has(nombre) ? 'editado' : 'original' }));
  }

  // Diseno propio. En el LCD se parte de una copia (o de la version que ya tenia), asi queda independiente
  usar(id, nombre) {
    const d = this.de(id);
    if (!d || this.esPrincipal(id)) return;
    this.copiarVersion(id, nombre);
    d.modo = 'propio'; d.diseno = nombre;
    this.agregar(id, nombre);
    this.guardar();
  }
  // Vuelve a su diseno propio de antes; si nunca tuvo, parte del que se esta viendo (visto: el que habia antes de una alerta)
  usarPropio(id, visto) {
    const d = this.de(id);
    if (!d || this.esPrincipal(id)) return;
    const existe = d.diseno && (this.tieneVersion(id, d.diseno) || fs.existsSync(this.rutaBase(d.diseno)));
    this.usar(id, existe ? d.diseno : visto || this.nombreDe(id));
  }
  seguir(id) { const d = this.de(id); if (d) { d.modo = 'principal'; this.guardar(); } }
  enviarATodos() { for (const d of this.lista) d.modo = 'principal'; this.guardar(); }

  // Las pantallas del principal viejo y del nuevo no cambian; los que siguen al principal pasan a ver el del nuevo
  ponerPrincipal(id) {
    const nuevo = this.de(id), viejo = this.de(this.config.principal);
    if (!nuevo || nuevo === viejo) return;
    const suyo = this.nombreDe(id), propio = !this.sigue(id), anterior = this.config.ultimoDiseno;
    if (propio) { viejo.modo = 'propio'; viejo.diseno = anterior; this.agregar(viejo.id, anterior); this.copiarVersion(viejo.id, anterior); }
    // las reglas, los carruseles y los ajustes propios se van con cada uno
    if (propio) {
      const { auto, carruseles, carruselActivo } = this.config;
      Object.assign(this.config, nuevo.cambio || cambioVacio());
      viejo.cambio = { auto, carruseles, carruselActivo };
    }
    delete nuevo.cambio;
    for (const [k, v] of Object.entries(nuevo.ajustes)) { viejo.ajustes[k] = this.config.ajustes[k]; this.config.ajustes[k] = v; }
    nuevo.ajustes = {};
    this.config.principal = id;
    this.config.ultimoDiseno = suyo;
    this.agregar(id, suyo);
    nuevo.modo = 'principal';
    if (!propio) viejo.modo = 'principal';
    // si su version es igual a la de la galeria sobra: el principal edita la de la galeria
    if (nuevo.copias.includes(suyo) && this.tieneVersion(id, suyo) && fs.existsSync(this.rutaBase(suyo))
      && fs.readFileSync(this.rutaBase(suyo)).equals(fs.readFileSync(this.rutaVersion(id, suyo)))) { fs.unlinkSync(this.rutaVersion(id, suyo)); this.editada(id, suyo); }
    this.guardar();
  }
  copiarVersion(id, nombre) {
    if (id !== LCD || this.usaVersion(id, nombre)) return;
    const d = this.de(id), origen = this.archivoDe(id, nombre), destino = this.rutaVersion(id, nombre);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(origen, destino);
    if (!d.copias.includes(nombre)) d.copias.push(nombre);
  }
  // Se guardo desde ese dispositivo: ya no es solo una copia
  editada(id, nombre) { const d = this.de(id); if (d) d.copias = d.copias.filter((n) => n !== nombre); }

  // La version de este dispositivo se quita (va a la papelera): vuelve a verse el original
  quitarVersion(id, nombre = this.nombreDe(id)) {
    const d = this.de(id);
    for (const o of ORIENTACIONES) if (this.tieneForma(id, o, nombre)) this.ponerForma(id, o, nombre, 'auto');
    if (!this.tieneVersion(id, nombre)) return;
    this.aPapelera(this.rutaVersion(id, nombre), nombre + ' ' + id.slice(0, 4));
    this.editada(id, nombre);
    if (d && d.modo === 'propio' && d.diseno === nombre && !fs.existsSync(this.rutaBase(nombre))) d.modo = 'principal';
    this.guardar();
  }
  aPapelera(archivo, nombre) {
    const pap = path.join(this.disenosDir, 'papelera');
    fs.mkdirSync(pap, { recursive: true });
    fs.renameSync(archivo, path.join(pap, `${nombre} ${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.json`));
  }

  editar(id, { nombre, calidad }) {
    const d = this.de(id);
    if (!d) return;
    if (typeof nombre === 'string' && nombre.trim()) d.nombre = nombre.trim().slice(0, 40);
    if (id !== LCD && CALIDADES.includes(calidad)) d.calidad = calidad;
    this.guardar();
  }
  olvidar(id) {
    if (id === LCD || this.esPrincipal(id) || !this.de(id)) return false;
    for (const n of this.versiones(id)) this.aPapelera(this.rutaVersion(id, n), n.split('/').reverse().join(' ') + ' ' + id.slice(0, 4));
    for (const [n, ids] of Object.entries(this.config.soloDe)) {
      this.config.soloDe[n] = ids.filter((x) => x !== id);
      if (!this.config.soloDe[n].length) { delete this.config.soloDe[n]; if (fs.existsSync(this.rutaBase(n))) this.aPapelera(this.rutaBase(n), n); }
    }
    this.config.dispositivos = this.lista.filter((d) => d.id !== id);
    this.guardar();
    return true;
  }

  versiones(id) {
    const de = (sub) => { try { return fs.readdirSync(path.join(this.disenosDir, CARPETA, id, sub)).filter((f) => f.endsWith('.json')).map((f) => (sub ? sub + '/' : '') + f.slice(0, -5)); } catch (_) { return []; } };
    return ['', ...ORIENTACIONES].flatMap(de);
  }
  // Un diseno de la galeria cambio de nombre o se borro: tambien sus versiones
  renombrarDiseno(viejo, nuevo) {
    for (const d of this.lista) {
      for (const p of ['', ...ORIENTACIONES.map((o) => o + '/')]) if (this.tieneVersion(d.id, p + viejo)) fs.renameSync(this.rutaVersion(d.id, p + viejo), this.rutaVersion(d.id, p + nuevo));
      if (d.enteros) d.enteros = d.enteros.map((n) => (n.split('/')[1] === viejo ? n.split('/')[0] + '/' + nuevo : n));
      d.copias = d.copias.map((n) => (n === viejo ? nuevo : n));
      if (d.diseno === viejo) d.diseno = nuevo;
      d.disenos = d.disenos.map((n) => (n === viejo ? nuevo : n));
    }
    if (this.config.soloDe[viejo]) { this.config.soloDe[nuevo] = this.config.soloDe[viejo]; delete this.config.soloDe[viejo]; }
  }
  borrarDiseno(nombre) {
    for (const d of this.lista) {
      if (d.id !== LCD) for (const o of ORIENTACIONES) this.ponerForma(d.id, o, nombre, 'auto');
      if (this.tieneVersion(d.id, nombre)) this.aPapelera(this.rutaVersion(d.id, nombre), nombre + ' ' + d.id.slice(0, 4));
      this.editada(d.id, nombre);
      if (d.diseno === nombre) { d.diseno = null; d.modo = 'principal'; }
      d.disenos = d.disenos.filter((n) => n !== nombre);
    }
    delete this.config.soloDe[nombre];
    this.guardar();
  }
}

module.exports = { Dispositivos, LCD, CALIDADES, AJUSTES, ORIENTACIONES, idValido, medidas, orientacionDe };
