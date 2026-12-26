/*
 * Dibuja un diseno de Zmatrix en un canvas del navegador. Es la version web de motor.js: mismas medidas y
 * mismo resultado, pero en JavaScript antiguo (ES5) y pensada para equipos lentos.
 *
 * Para que alcance en un equipo lento se repinta lo menos posible:
 *  - Los elementos se reparten en capas alternadas, cada una un canvas encima del otro: "quietas" (texto, valores,
 *    paneles, graficas...) y "vivas" (arcos, barras, animaciones). Asi no se copian capas en cada cuadro.
 *  - Dentro de una capa, los elementos que se tocan forman un grupo; solo se borra y repinta el grupo que cambio.
 * El reparto respeta quien tapa a quien (ver repartir).
 */
(function () {
  'use strict';
  var PI2 = Math.PI * 2;
  var MESES = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
  };
  var DIAS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] };
  // etiqueta, unidad y decimales de cada metrica (METRICAS de motor.js)
  var METRICAS = {
    cpuTemp: ['CPU TEMP', '°C', 0], gpuTemp: ['GPU TEMP', '°C', 0], cpuUsage: ['CPU USAGE', '%', 0], gpuUsage: ['GPU USAGE', '%', 0],
    cpuPower: ['CPU POWER', 'W', 0], cpuFreq: ['CPU FREQ', 'GHz', 1], ramUsage: ['RAM', '%', 0], gpuPower: ['GPU POWER', 'W', 0],
    vramUsage: ['VRAM', '%', 0], cpuFan: ['CPU FAN', 'RPM', 0], gpuFan: ['GPU FAN', 'RPM', 0], pumpFan: ['PUMP', 'RPM', 0], fps: ['FPS', 'FPS', 0],
    netDown: ['DOWN', 'MB/s', 1], netUp: ['UP', 'MB/s', 1], cancionProgreso: ['CANCION', '%', 0],
    sesionFps: ['FPS PROM.', '', 0], sesionFpsMin: ['FPS MIN.', '', 0], sesionCpuMax: ['CPU MAX', '°C', 0], sesionGpuMax: ['GPU MAX', '°C', 0], sesionMinutos: ['MINUTOS', 'min', 0],
    climaTemp: ['CLIMA', '°C', 0], climaSensacion: ['SENSACION', '°C', 0], climaHumedad: ['HUMEDAD', '%', 0], climaViento: ['VIENTO', 'km/h', 0],
    climaMax: ['MAX', '°C', 0], climaMin: ['MIN', '°C', 0], climaLluvia: ['LLUVIA', '%', 0]
  };

  // Lo que a los navegadores viejos les falta en el canvas
  var CP = window.CanvasRenderingContext2D.prototype;
  if (!CP.roundRect) CP.roundRect = function (x, y, w, h, r) {
    r = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y); this.arcTo(x + w, y, x + w, y + r, r);
    this.lineTo(x + w, y + h - r); this.arcTo(x + w, y + h, x + w - r, y + h, r);
    this.lineTo(x + r, y + h); this.arcTo(x, y + h, x, y + h - r, r);
    this.lineTo(x, y + r); this.arcTo(x, y, x + r, y, r);
    this.closePath();
  };
  if (!CP.ellipse) CP.ellipse = function (x, y, rx, ry, giro, a, b, anti) {
    this.save(); this.translate(x, y); this.rotate(giro); this.scale(rx, ry); this.arc(0, 0, 1, a, b, anti); this.restore();
  };
  if (!CP.setLineDash) CP.setLineDash = function () {};
  // ...y en JavaScript (lo usa piezas.js)
  if (!Math.imul) Math.imul = function (a, b) { return ((a & 0xffff) * b + ((((a >>> 16) * b) & 0xffff) << 16)) | 0; };
  if (!Array.from) Array.from = function (o, f) { var r = [], i; for (i = 0; i < o.length; i++) r.push(f ? f(o[i], i) : o[i]); return r; };
  if (!Float32Array.from) Float32Array.from = function (o) { return new Float32Array(o); };
  if (!Array.prototype.includes) Object.defineProperty(Array.prototype, 'includes', { value: function (x) { return this.indexOf(x) >= 0; } });

  function rad(g) { return g * Math.PI / 180; }
  function limitar(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function def(v, d) { return v != null ? v : d; }
  function copiar(o, extra) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in extra) r[k] = extra[k]; return r; }
  function clave(e) { return e.sensor ? 's:' + e.sensor : e.metrica; }

  function formatearFecha(fmt, d, idioma) {
    var h12 = d.getHours() % 12 || 12, meses = MESES[idioma] || MESES.en, dias = DIAS[idioma] || DIAS.en;
    var mapa = { YYYY: d.getFullYear(), MMM: meses[d.getMonth()], ddd: dias[d.getDay()], HH: p2(d.getHours()), hh: p2(h12), mm: p2(d.getMinutes()),
      ss: p2(d.getSeconds()), DD: p2(d.getDate()), A: d.getHours() < 12 ? 'AM' : 'PM', H: d.getHours(), h: h12 };
    return fmt.replace(/YYYY|MMM|ddd|HH|hh|mm|ss|DD|A|H|h/g, function (t) { return mapa[t]; });
  }

  function conAlfa(color, a) {
    var m = /^#([0-9a-f]{6})$/i.exec(color || '');
    if (!m) return color;
    var n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // Contorno de un panel con un tipo de esquina por esquina: recta, redonda o corte
  function trazarForma(c, x, y, w, h, esquinas) {
    var lista = Array.isArray(esquinas) ? esquinas : [esquinas, esquinas, esquinas, esquinas], q = [];
    for (var i = 0; i < 4; i++) {
      var o = lista[i], t = (o && o.tipo) || 'recta';
      q.push({ r: t === 'redonda', s: t === 'recta' ? 0 : Math.max(0, Math.min(Number((o && o.tam) || 0), w / 2, h / 2)) });
    }
    var a = q[0], b = q[1], d = q[2], e = q[3];
    c.beginPath();
    c.moveTo(x + a.s, y);
    c.lineTo(x + w - b.s, y);
    if (b.r) c.arcTo(x + w, y, x + w, y + b.s, b.s); else c.lineTo(x + w, y + b.s);
    c.lineTo(x + w, y + h - d.s);
    if (d.r) c.arcTo(x + w, y + h, x + w - d.s, y + h, d.s); else c.lineTo(x + w - d.s, y + h);
    c.lineTo(x + e.s, y + h);
    if (e.r) c.arcTo(x, y + h, x, y + h - e.s, e.s); else c.lineTo(x, y + h - e.s);
    c.lineTo(x, y + a.s);
    if (a.r) c.arcTo(x, y, x + a.s, y, a.s); else c.lineTo(x + a.s, y);
    c.closePath();
  }

  // Relleno: color plano o degradado [c1, c2, ...] de (x0,y0) a (x1,y1)
  function pintura(c, color, x0, y0, x1, y1) {
    if (!Array.isArray(color)) return color || '#ffffff';
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < color.length; i++) g.addColorStop(color.length === 1 ? 0 : i / (color.length - 1), color[i]);
    return g;
  }

  // Texto de "cancion": "{titulo} - {artista}" con lo que suena (medios.js del motor)
  function formatearCancion(formato, a) {
    return String(formato || '{titulo}').replace(/\{(titulo|artista|album|app)\}/g, function (_, k) {
      var v = a[k] || '';
      return k === 'app' ? v.replace(/\.exe$/i, '').split(/[!_.]/).filter(Boolean).pop() || v : v;
    }).replace(/^\s*[-·|•]\s*|\s*[-·|•]\s*$/g, '').trim();
  }

  function esVivo(e) {
    return (e.tipo === 'forma' && !!e.video) || e.tipo === 'musica' || e.tipo === 'escena' || e.tipo === 'arco' || e.tipo === 'barra' || e.tipo === 'particulas' || (e.tipo === 'icono' && !!e.animacion && e.animacion !== 'ninguna') || (e.tipo === 'analogico' && !!e.barrido);
  }

  /*
   * caja: elemento donde se ponen los canvas de las capas (el fondo va detras, en la pagina; son transparentes)
   * reloj(): Date con la hora de la PC
   */
  function Pintor(caja, reloj) {
    this.contenedor = caja;
    this.regla = document.createElement('canvas').getContext('2d'); // para medir textos
    this.capas = null;
    this.reloj = reloj;
    this.ligero = false; // sin halos en lo que se mueve y con menos particulas
    this.sinHalos = false; // ni en lo quieto
    this.imagenes = {};
    this.videos = {}; // los de los paneles: direccion -> <video> (los pone app.js)
    this.suena = null; // lo que suena en la PC: { titulo, artista..., portada: direccion }
    this.portadaImg = null;
    this.audio = null;   // { bandas, onda, nivel, silencio, t }
    this.cambiar({ elementos: [], fondo: {} }, {});
  }
  var P = Pintor.prototype;

  P.cambiar = function (diseno, historia) {
    var l = diseno.lienzo || { ancho: 480, alto: 480 };
    this.diseno = diseno;
    this.W = l.ancho; this.H = l.alto;
    this.els = diseno.elementos;
    this.rotos = {}; // los que fallaron al dibujar (hasta cuando se saltan)
    this.historia = historia || {};
    this.datos = {};
    this.suaves = {};
    this.iconos = {};
    this.sistemas = {};
    this.vis = {};
    this.alfas = [];
    this.muestra = 0;
    this.t = 0;
    this.oye = this.els.some(function (e) { return e.tipo === 'musica' || [e, e.visibleSi, e.ocultarSi].some(function (x) { return x && x.metrica === 'musica'; }); });
    this.rehacer();
  };

  // escala: pixeles reales por cada unidad del diseno
  P.medida = function (escala) {
    if (this.escala === escala) return;
    this.escala = escala;
    this.rehacer();
  };

  // Vuelve a medir y repintar todo (p. ej. al terminar de cargar las letras)
  P.rehacer = function () { this.porRepartir = true; };

  // saltadas: muestras que la pagina no alcanzo a pedir (la grafica repite el valor para no perder el paso)
  P.ponerDatos = function (d, saltadas) {
    var antes = this.climaTexto();
    this.datos = d;
    if (this.climaTexto() !== antes) this.rehacer(); // el texto mide otra cosa
    for (var k in this.historia) {
      for (var i = 0; i < saltadas; i++) this.historia[k].push(def(d[k], null));
      if (this.historia[k].length > 300) this.historia[k].splice(0, this.historia[k].length - 300);
    }
    this.muestra++;
  };

  P.ponerCancion = function (c) {
    var yo = this, antes = this.suena, url = (c && c.portada) || '';
    this.suena = c || null;
    function textos(s) { return yo.els.map(function (e) { return e.tipo === 'cancion' ? yo.textoCancion(e, s) : ''; }).join('\n'); }
    if (textos(antes) !== textos(this.suena)) { this.t = 0; this.rehacer(); } // el texto mide otra cosa
    if (url === (this.portadaUrl || '')) return;
    this.portadaUrl = url;
    if (!url) { this.portadaImg = null; return; }
    var img = new Image();
    img.onload = function () { if (yo.portadaUrl === url) yo.portadaImg = img; }; // mientras baja, se ve la anterior
    img.onerror = function () { if (yo.portadaUrl === url) { yo.portadaImg = null; yo.portadaUrl = ''; } };
    img.src = url;
  };
  // a: { b: bandas, o: onda (dos cifras hexadecimales por valor), v: nivel, s: silencio }
  P.ponerAudio = function (a) {
    function leer(t, f) { var r = [], i; for (i = 0; i < (t || '').length; i += 2) r.push(f(parseInt(t.substr(i, 2), 16))); return r; }
    this.audio = { bandas: leer(a.b, function (v) { return v / 255; }), onda: leer(a.o, function (v) { return (v - 128) / 127; }), nivel: a.v || 0, silencio: !!a.s, t: new Date().getTime() };
  };
  // Si deja de llegar se toma como silencio
  P.audioActual = function () { return this.audio && new Date().getTime() - this.audio.t < 1500 ? this.audio : null; };
  P.nivelMusica = function () { var a = this.audioActual(); return !a || a.silencio ? 0 : Math.round(Math.max(1, a.nivel * 100)); };

  /* ---------- capas ---------- */

  // Caja aproximada (con margen) de un elemento; null = todo el lienzo
  P.caja = function (e) {
    var c = this.regla, halo = 4 + (e.tipo === 'musica' ? def(e.brillo, 8) * 1.5 + (e.grosor || 0) : e.brillo ? (e.brillo.radio || 10) * 1.5 : 0), w, h, t, k;
    function r(x, y, an, al) { return { x: x - halo, y: y - halo, w: an + 2 * halo, h: al + 2 * halo }; }
    switch (e.tipo) {
      case 'texto': case 'hora': case 'valor':
        t = e.tam || 40;
        if (e.tipo === 'valor') { k = this.medirValor(c, e, '0000'); w = k.total; } else {
          c.font = this.fuente(e, t);
          w = c.measureText(e.tipo === 'texto' ? String(e.texto || '') : formatearFecha(e.formato || 'hh:mm', new Date(2026, 8, 28, 20, 48, 48), e.idioma)).width;
        }
        w += 6;
        return r(e.alinear === 'left' ? e.x : e.alinear === 'right' ? e.x - w : e.x - w / 2, e.y - t * 0.85, w, t * 1.1);
      case 'arco': t = (e.radio || 60) + (e.grosor || 10) / 2; k = r(e.x - t, e.y - t, t * 2, t * 2); k.hueco = { x: e.x, y: e.y, r: (e.radio || 60) - (e.grosor || 10) / 2 - halo }; return k;
      case 'barra': return r(e.x, e.y, e.ancho || 200, e.alto || 10);
      case 'grafica': return r(e.x || 0, e.y || 0, e.ancho || 300, e.alto || 100);
      case 'forma': return r(e.x, e.y, e.ancho || 100, e.alto || 100);
      case 'linea': return r(Math.min(e.x1, e.x2), Math.min(e.y1, e.y2), Math.abs(e.x2 - e.x1), Math.abs(e.y2 - e.y1));
      case 'icono': t = (e.tam || 64) * 1.5; return r(def(e.x, 240) - t / 2, def(e.y, 240) - t / 2, t, t);
      case 'analogico': t = e.tam || 300; return r(def(e.x, 240) - t / 2, def(e.y, 240) - t / 2, t, t);
      case 'particulas': return r(e.x || 0, e.y || 0, e.ancho || this.W, e.alto || this.H);
      case 'escena': return r(e.x || 0, e.y || 0, e.ancho || this.W, e.alto || this.H);
      case 'portada': t = e.tam || 120; return r(def(e.x, 240) - t / 2, def(e.y, 240) - t / 2, t, t);
      case 'clima':
        t = e.tam || 120;
        if (e.mostrar !== 'texto') return r(def(e.x, 240) - t / 2, def(e.y, 240) - t / 2, t, t);
        return this.cajaTexto(r, e, this.climaTexto(), e.tam || 40);
      case 'cancion':
        t = e.tam || 32; k = this.textoCancion(e);
        if (!e.ancho) return this.cajaTexto(r, e, k, t);
        w = this.cajaCancion(e);
        return r(w.x0, e.y - t * 1.2, w.w, t * 1.6);
      case 'musica':
        k = { circular: (e.radio || 70) * 1.2 + (e.largo || 80) + 4, anillos: Math.max(e.radio || 220, 95), espiral: (e.radio || 200) + 16 }[e.estilo];
        if (k) return r(def(e.x, 240) - k, def(e.y, 240) - k, 2 * k, 2 * k);
        k = { onda: [400, 120], led: [400, 160], fuego: [400, 200], montanas: [480, 300], synthwave: [480, 480], puntos: [400, 200], plasma: [480, 480], aurora: [480, 320], tunel: [this.W, this.H] }[e.estilo] || [400, 140];
        return r(e.x || 0, e.y || 0, e.ancho || k[0], e.alto || k[1]);
      default: return null;
    }
  };
  P.cajaTexto = function (r, e, txt, tam) {
    this.regla.font = this.fuente(e, tam);
    var w = this.regla.measureText(txt).width + 6, al = e.alinear || 'center';
    return r(al === 'left' ? e.x : al === 'right' ? e.x - w : e.x - w / 2, e.y - tam, w, tam * 1.35);
  };

  function cruzan(a, b) {
    if (!a || !b) return true;
    if (!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)) return false;
    return !(dentro(a, b.hueco) || dentro(b, a.hueco)); // lo que cabe en el hueco de un arco no lo toca
  }
  function dentro(caja, hueco) {
    if (!hueco) return false;
    var dx = Math.max(Math.abs(caja.x - hueco.x), Math.abs(caja.x + caja.w - hueco.x)), dy = Math.max(Math.abs(caja.y - hueco.y), Math.abs(caja.y + caja.h - hueco.y));
    return dx * dx + dy * dy < hueco.r * hueco.r;
  }

  function tocan(a, b) { return !a || !b || (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h); }

  // Cada elemento va en la capa mas baja de su clase que no lo ponga debajo de algo que debe tapar
  P.repartir = function () {
    this.vivos = this.els.map(function (e) { return esVivo(e) || this.marquesina(e); }, this);
    var cajas = [], donde = [], capas = [], i, j, n, clase, k;
    for (i = 0; i < this.els.length; i++) {
      clase = this.vivos[i] ? 1 : 0;
      cajas.push(this.caja(this.els[i]));
      n = 0;
      for (j = 0; j < i; j++) if (cruzan(cajas[i], cajas[j])) n = Math.max(n, capas[donde[j]].clase === clase ? donde[j] : donde[j] + 1);
      while (n < capas.length && capas[n].clase !== clase) n++;
      if (n === capas.length) capas.push({ clase: clase, indices: [], grupos: [] });
      donde.push(n);
      capas[n].indices.push(i);
    }
    this.contenedor.textContent = '';
    for (n = 0; n < capas.length; n++) {
      k = document.createElement('canvas');
      k.width = Math.round(this.W * this.escala); k.height = Math.round(this.H * this.escala);
      capas[n].c = k.getContext('2d');
      capas[n].grupos = agrupar(capas[n].indices, cajas);
      this.contenedor.appendChild(k);
    }
    this.capas = capas;
    this.firmas = [];
    this.porRepartir = false;
  };
  // Grupos de elementos cuyas cajas se tocan (repintar uno obliga a repintar a los demas del grupo)
  function agrupar(indices, cajas) {
    var grupos = [], i, j, g, otros;
    for (i = 0; i < indices.length; i++) {
      g = { indices: [indices[i]], cajas: [cajas[indices[i]]] };
      otros = [];
      for (j = 0; j < grupos.length; j++) {
        if (g.cajas.some(function (a) { return grupos[j].cajas.some(function (b) { return tocan(a, b); }); })) {
          g.indices = grupos[j].indices.concat(g.indices); g.cajas = grupos[j].cajas.concat(g.cajas);
        } else otros.push(grupos[j]);
      }
      g.indices.sort(function (a, b) { return a - b; });
      otros.push(g);
      grupos = otros;
    }
    return grupos;
  }

  // Lo que decide como se ve un elemento: si es igual a la vez anterior no hace falta repintarlo.
  // null = siempre cambia (animaciones).
  P.firma = function (e, i) {
    var a = this.alfas[i], f = '' + a;
    if (!(a > 0.001)) return f;
    if (e.coloresValor) f += '|' + (this.conUmbral(e).color);
    switch (e.tipo) {
      case 'arco': case 'barra': return f + '|' + this.fraccion(e).toFixed(4);
      case 'hora': return f + '|' + formatearFecha(e.formato || 'hh:mm', this.fecha, e.idioma);
      case 'valor': case 'metrica': return f + '|' + this.valorTexto(e);
      case 'grafica': return f + '|' + this.muestra;
      case 'analogico': return e.barrido ? null : f + '|' + Math.floor(this.fecha.getTime() / (e.segundero === false ? 60000 : 1000));
      case 'cancion': return this.vivos[i] ? null : f + '|' + this.textoCancion(e);
      case 'portada': return f + '|' + (this.portadaImg ? this.portadaImg.src : '');
      case 'clima': return f + '|' + this.datos.climaCodigo + '|' + this.datos.climaDia;
      case 'icono': return this.vivos[i] ? null : f + '|' + this.dato(e);
      case 'forma': return e.video && this.videos[e.video] ? f + '|' + this.videos[e.video].currentTime : f;
      case 'particulas': case 'musica': case 'escena': return null;
      default: return f;
    }
  };

  /*
   * Avanza dt segundos y repinta lo que cambio. Devuelve true si algo de las capas vivas se movio.
   */
  P.cuadro = function (dt) {
    var i, j, k, n, real, v, mueve = false, s = this.escala;
    if (this.porRepartir) this.repartir();
    this.dt = dt; this.t += dt;
    if (this.oye) this.datos.musica = this.nivelMusica();
    for (k in this.datos) {
      real = this.datos[k];
      v = this.suaves[k];
      if (v === real) continue;
      if (real == null) { this.suaves[k] = null; continue; }
      if (v == null) v = real;
      v += (real - v) * (1 - Math.exp(-dt / 0.35));
      this.suaves[k] = Math.abs(v - real) < Math.max(1e-3, Math.abs(real) * 0.002) ? real : v;
    }
    this.fecha = this.reloj();
    for (i = 0; i < this.els.length; i++) this.alfas[i] = this.opacidad(this.els[i], i, dt);

    for (n = 0; n < this.capas.length; n++) {
      var capa = this.capas[n], c = capa.c;
      this.brillos = !this.sinHalos && !(this.ligero && capa.clase);
      for (j = 0; j < capa.grupos.length; j++) {
        var g = capa.grupos[j], cambia = false;
        for (i = 0; i < g.indices.length; i++) {
          k = this.firma(this.els[g.indices[i]], g.indices[i]);
          if (k === null || k !== this.firmas[g.indices[i]]) cambia = true;
          this.firmas[g.indices[i]] = k;
        }
        if (!cambia) continue;
        if (capa.clase) mueve = true;
        c.setTransform(s, 0, 0, s, 0, 0);
        for (i = 0; i < g.cajas.length; i++) { k = g.cajas[i] || { x: 0, y: 0, w: this.W, h: this.H }; c.clearRect(k.x, k.y, k.w, k.h); }
        this.lista(c, g.indices);
      }
    }
    return mueve;
  };

  P.lista = function (c, indices) {
    for (var j = 0; j < indices.length; j++) {
      var i = indices[j], e = this.els[i];
      if (!(this.alfas[i] > 0.001) || !this[e.tipo]) continue;
      if (e.coloresValor) e = this.conUmbral(e);
      if (this.rotos[i] > new Date().getTime()) continue;
      c.save();
      c.globalAlpha = this.alfas[i];
      // si uno falla, los demas se siguen viendo; se vuelve a intentar a los 5 s
      try { this[e.tipo](c, e, i, j > 0); } catch (x) { // j > 0: puede tapar a otro de su grupo
        this.rotos[i] = new Date().getTime() + 5000;
        if (this.alAvisar) this.alAvisar('no pudo dibujar ' + e.tipo + (e.estilo ? '/' + e.estilo : '') + ': ' + x.message);
      }
      c.restore();
    }
  };

  /* ---------- condiciones y colores (igual que motor.js) ---------- */
  P.dato = function (e) { return this.datos[clave(e)]; };
  P.cumple = function (q) {
    var v = this.dato(q);
    return v != null && !(q.mayorQue != null && !(v > q.mayorQue)) && !(q.menorQue != null && !(v < q.menorQue));
  };
  // "retardo": la condicion se da por cumplida hasta esos segundos despues; la entrada espera a que termine la salida
  P.opacidad = function (e, i, dt) {
    if (!e.visibleSi && !e.ocultarSi) return 1;
    var st = this.vis[i], retardo = def(e.retardo, 2), dur = def(e.transicion, 0.4), nuevo = !st;
    if (nuevo) st = this.vis[i] = { v: 1e9, o: 1e9, alfa: 0, espera: 0 };
    st.v += dt; st.o += dt;
    if (e.visibleSi && this.cumple(e.visibleSi)) st.v = 0;
    if (e.ocultarSi && this.cumple(e.ocultarSi)) st.o = 0;
    var visible = (!e.visibleSi || st.v < retardo || st.v === 0) && !(e.ocultarSi && (st.o < retardo || st.o === 0));
    if (nuevo) { st.alfa = visible ? 1 : 0; st.visible = visible; }
    if (visible && !st.visible) st.espera = dur;
    st.visible = visible;
    var paso = dur > 0 ? dt / dur : 1;
    if (!visible) st.alfa = Math.max(0, st.alfa - paso);
    else if (st.espera > 0) st.espera -= dt;
    else st.alfa = Math.min(1, st.alfa + paso);
    return st.alfa;
  };
  P.conUmbral = function (e) {
    var v = this.dato(e), elegido = null, l = e.coloresValor;
    if (!Array.isArray(l) || v == null) return e;
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].color && Number(l[i].desde) <= v && (!elegido || Number(l[i].desde) >= Number(elegido.desde))) elegido = l[i];
    if (!elegido) return e;
    var x = copiar(e, { color: elegido.color });
    if (e.tipo === 'icono') x.color2 = elegido.color;
    if (e.brillo && typeof e.brillo === 'object' && e.umbralBrillo !== false) x.brillo = copiar(e.brillo, { color: elegido.color });
    return x;
  };

  /* ---------- elementos ---------- */
  P.fuente = function (e, tam, familia) {
    var f = familia || e.fuente || this.diseno.fuente, p = e.peso || this.diseno.peso;
    return (p ? p + ' ' : '') + tam + 'px ' + (f ? '"' + String(f).replace(/"/g, '') + '", sans-serif' : 'sans-serif');
  };
  P.conBrillo = function (c, e, dibujar) {
    c.save();
    if (e.brillo && this.brillos) {
      c.shadowColor = e.brillo.color || '#ffffff';
      c.shadowBlur = (e.brillo.radio || 10) * this.escala; // la sombra no sigue la escala del canvas
    }
    dibujar.call(this, c);
    c.restore();
  };
  P.escribir = function (c, e, txt) {
    c.font = this.fuente(e, e.tam || 40);
    c.textAlign = e.alinear || 'center';
    c.textBaseline = 'alphabetic';
    if (e.contorno) { c.lineWidth = e.contorno.ancho || 1; c.strokeStyle = e.contorno.color || '#ffffff'; c.strokeText(txt, e.x, e.y); }
    c.fillStyle = e.color || '#ffffff';
    c.fillText(txt, e.x, e.y);
  };
  P.texto = function (c, e) { this.escribir(c, e, String(e.texto || '')); };
  P.hora = function (c, e) { this.escribir(c, e, formatearFecha(e.formato || 'hh:mm', this.fecha, e.idioma)); };

  P.valorTexto = function (e) {
    var v = this.dato(e);
    return v == null ? '--' : Number(v).toFixed(def(e.decimales, (METRICAS[e.metrica] || [])[2] || 0));
  };
  P.medirValor = function (c, e, num) {
    var suf = def(e.sufijo, (METRICAS[e.metrica] || [])[1] || ''), yo = this;
    function medir(k) {
      var m = { suf: suf, tam: (e.tam || 40) * k, tamSuf: (e.tamSufijo || e.tam || 40) * k, sep: (e.separacion || 0) * k };
      c.font = yo.fuente(e, m.tam); m.wN = c.measureText(num).width;
      c.font = yo.fuente(e, m.tamSuf, e.fuenteSufijo);
      m.total = m.wN + (suf ? m.sep + c.measureText(suf).width : 0);
      return m;
    }
    var m = medir(1);
    return e.anchoMax && m.total > e.anchoMax ? medir(e.anchoMax / m.total) : m;
  };
  P.valor = function (c, e) {
    var num = this.valorTexto(e), m = this.medirValor(c, e, num), al = e.alinear || 'center';
    var x0 = al === 'left' ? e.x : al === 'right' ? e.x - m.total : e.x - m.total / 2;
    this.conBrillo(c, e, function (c) {
      this.escribir(c, copiar(e, { x: x0, tam: m.tam, alinear: 'left' }), num);
      if (m.suf) this.escribir(c, copiar(e, { x: x0 + m.wN + m.sep, tam: m.tamSuf, fuente: e.fuenteSufijo || e.fuente, color: e.colorSufijo || e.color, alinear: 'left' }), m.suf);
    });
  };
  P.metrica = function (c, e) {
    var m = METRICAS[e.metrica] || [], etq = def(e.etiqueta, m[0] || e.metrica), unidad = def(e.unidad, m[1] || ''), al = e.alinear || 'left', tam = e.tam || 80;
    if (etq) this.escribir(c, { x: e.x, y: e.y, tam: e.tamEtiqueta || Math.round(tam * 0.38), fuente: e.fuenteEtiqueta || e.fuente, color: e.colorEtiqueta || '#7a7ae8', alinear: al }, etq);
    var y = e.y + tam * 0.95, val = this.valorTexto(e);
    this.escribir(c, { x: e.x, y: y, tam: tam, fuente: e.fuente, color: e.color, alinear: al, contorno: e.contorno }, val);
    if (!unidad) return;
    c.font = this.fuente({ fuente: e.fuente }, tam);
    var w = c.measureText(val).width, ux = al === 'left' ? e.x + w + 6 : al === 'center' ? e.x + w / 2 + 6 : e.x + 6;
    this.escribir(c, { x: ux, y: y, tam: Math.round(tam * 0.42), fuente: e.fuente, color: e.color, alinear: 'left' }, unidad);
  };

  P.fraccion = function (e) {
    var v = this.suaves[clave(e)], min = def(e.min, 0), max = def(e.max, 100);
    return v == null ? 0 : limitar((v - min) / ((max - min) || 1), 0, 1);
  };
  P.arco = function (c, e) {
    var ini = rad(def(e.inicio, 135)), fin = rad(def(e.fin, 405)), r = e.radio || 60, anti = fin < ini, f = this.fraccion(e);
    c.lineWidth = e.grosor || 10;
    c.lineCap = e.extremos || 'butt';
    if (e.colorFondo) { c.beginPath(); c.strokeStyle = e.colorFondo; c.arc(e.x, e.y, r, ini, fin, anti); c.stroke(); }
    if (f <= 0.001) return;
    this.conBrillo(c, e, function (c) {
      c.beginPath();
      c.strokeStyle = pintura(c, e.color, e.x, e.y - r, e.x, e.y + r);
      c.arc(e.x, e.y, r, ini, ini + (fin - ini) * f, anti);
      c.stroke();
    });
  };
  P.barra = function (c, e) {
    var w = e.ancho || 200, h = e.alto || 10, rr = def(e.redondeo, h / 2), f = this.fraccion(e);
    if (e.colorFondo) { c.fillStyle = e.colorFondo; c.beginPath(); c.roundRect(e.x, e.y, w, h, rr); c.fill(); }
    if (f <= 0.001) return;
    this.conBrillo(c, e, function (c) {
      c.fillStyle = pintura(c, e.color, e.x, 0, e.x + w, 0);
      c.beginPath(); c.roundRect(e.x, e.y, Math.max(w * f, Math.min(h, w)), h, rr); c.fill();
    });
  };
  P.particulas = function (c, e, i) {
    var s = this.sistemas[i];
    if (!s) {
      s = this.sistemas[i] = new PIEZAS.Sistema(e, this.W, this.H);
      if (this.ligero && s.p) s.p = s.p.filter(function (_, k) { return k % 5 < 3; });
    }
    s.vel = def(e.velocidad, 1);
    s.avanzar(this.dt);
    s.dibujar(c, e.estilo === 'matrix' && this.copiarLetras() ? this.escala : 0);
  };
  /*
   * La lluvia de Matrix son cientos de letras por cuadro. Segun el navegador es mas rapido copiarlas ya dibujadas o
   * escribirlas: prueba copiandolas y, si no llega a 25 fps, tambien escribiendolas, y se queda con lo mejor.
   */
  P.copiarLetras = function () {
    var m = this.modoLetras || (this.modoLetras = { copiar: true, fps: [], n: 0, desde: 0, antes: 0 }), t = new Date().getTime();
    if (m.listo) return m.copiar;
    if (!m.n || t - m.antes > 1500) { m.n = 0; m.desde = t; } // recien empieza, o la pagina estuvo oculta
    m.antes = t; m.n++;
    if (t - m.desde < 3000) return m.copiar;
    m.fps.push(Math.round((m.n - 1) * 1000 / (t - m.desde))); m.n = 0;
    if (m.fps.length === 1 && m.fps[0] < 25) { m.copiar = false; return false; }
    m.listo = true;
    m.copiar = m.fps.length === 1 || m.fps[0] >= m.fps[1];
    if (this.alAvisar) this.alAvisar('lluvia de Matrix: ' + m.fps[0] + ' fps copiando letras' + (m.fps.length > 1 ? ', ' + m.fps[1] + ' fps escribiendolas' : ''));
    return m.copiar;
  };
  P.icono = function (c, e, i) {
    var st = this.iconos[i] || (this.iconos[i] = { angulo: 0, t: 0, pulso: 0, nivel: 0 }), con = clave(e), v = con ? this.dato(e) : null;
    var min = def(e.min, 0), max = def(e.max, 100), vel = def(e.velocidad, 1), dt = this.dt;
    var f = !con ? 1 : v == null ? 0 : limitar((v - min) / ((max - min) || 1), 0, 1);
    st.t += dt;
    st.angulo = (st.angulo + dt * PI2 * vel * f) % PI2;
    st.nivel += (f - st.nivel) * Math.min(1, dt * 4);
    if (e.metrica === 'musica') st.pulso += (f - st.pulso) * Math.min(1, dt * (f > st.pulso ? 25 : 6));
    else st.pulso = 0.5 + 0.5 * Math.sin(st.t * PI2 * vel * (0.4 + 0.8 * f));
    var x = e;
    if (e.brillo) x = copiar(e, { brillo: this.brillos ? copiar(e.brillo, { radio: (e.brillo.radio || 10) * this.escala }) : null });
    PIEZAS.dibujarIcono(c, x, st);
  };
  P.analogico = function (c, e) {
    this.conBrillo(c, e, function (c) { PIEZAS.dibujarAnalogico(c, e, this.fecha, this.diseno.fuente || 'Saira-Bold'); });
  };

  P.musica = function (c, e, i) {
    var v = this.sistemas[i] || (this.sistemas[i] = new PIEZAS.Visualizador()), x = { transparente: !e.mezcla || e.mezcla === 'lighter' };
    if (!this.brillos) x.brillo = 0;
    else if (e.brillo != null || e.estilo !== 'led') x.brillo = def(e.brillo, 8) * this.escala;
    v.avanzar(this.dt, this.audioActual(), e);
    v.dibujar(c, copiar(e, x), this.W, this.H);
  };
  P.escena = function (c, e, i) {
    var s = this.sistemas[i] || (this.sistemas[i] = new PIEZAS.EscenaClima(e, this.W, this.H)), k = PIEZAS.condicionEscena(e, this.datos, this.fecha);
    s.avanzar(this.dt, def(e.velocidad, 1));
    c.globalAlpha *= def(e.opacidad, 1);
    s.dibujar(c, e.x || 0, e.y || 0, k.cond, k.noche, e.cielo !== false);
  };
  P.climaTexto = function () { return this.datos.climaCodigo == null ? '' : PIEZAS.describirClima(this.datos.climaCodigo, this.datos.climaDia).texto; };
  P.clima = function (c, e) {
    var d = this.datos, dia = def(d.climaDia, 1);
    if (d.climaCodigo == null) return;
    this.conBrillo(c, e, function (c) {
      if (e.mostrar === 'texto') this.escribir(c, e, this.climaTexto());
      else PIEZAS.dibujarIconoClima(c, PIEZAS.describirClima(d.climaCodigo, dia).icono, def(e.x, 240), def(e.y, 240), e.tam || 120, { color: e.color || '#FFFFFF', acento: e.color2 || '#FFC23D', dia: dia });
    });
  };
  P.portada = function (c, e) {
    var img = this.portadaImg, t = e.tam || 120, x = def(e.x, 240) - t / 2, y = def(e.y, 240) - t / 2, suave = 'rgba(255,255,255,0.45)';
    c.globalAlpha *= def(e.opacidad, 1);
    trazarForma(c, x, y, t, t, { tipo: 'redonda', tam: def(e.redondeo, 12) });
    if (img) {
      this.conBrillo(c, e, function (c) { c.fillStyle = '#000'; c.fill(); });
      c.clip();
      var s = Math.max(t / img.width, t / img.height);
      c.drawImage(img, x + (t - img.width * s) / 2, y + (t - img.height * s) / 2, img.width * s, img.height * s);
    } else if (e.sinPortada !== 'nada') {
      c.fillStyle = e.colorFondo || 'rgba(255,255,255,0.08)';
      c.fill(); c.clip();
      PIEZAS.dibujarIcono(c, { icono: 'musica', x: x + t / 2, y: y + t / 2, tam: t * 0.5, color: e.color || suave, color2: e.color || suave, grosor: 6 }, { angulo: 0, t: 0, pulso: 0, nivel: 1 });
    }
  };

  // Con "ancho", si el texto no cabe se desplaza dentro de esa caja: pausa, recorrido y otra vez
  P.textoCancion = function (e, cancion) {
    var a = cancion === undefined ? this.suena : cancion;
    if (!a || !a.sonando || (e.ocultarPausa && a.estado !== 'Playing')) return def(e.textoVacio, '');
    return formatearCancion(e.formato, a);
  };
  P.cajaCancion = function (e) {
    var w = e.ancho || 0, al = e.alinear || 'center';
    return { x0: al === 'left' ? e.x : al === 'right' ? e.x - w : e.x - w / 2, w: w };
  };
  P.marquesina = function (e) {
    if (e.tipo !== 'cancion' || !e.ancho) return 0;
    this.regla.font = this.fuente(e, e.tam || 32);
    var w = this.regla.measureText(this.textoCancion(e)).width;
    return w > e.ancho ? w : 0;
  };
  P.cancion = function (c, e, i) {
    var txt = this.textoCancion(e), tam = e.tam || 32, x = copiar(e, { tam: tam }), tw = this.vivos[i];
    if (!txt) return;
    if (!tw) { this.conBrillo(c, x, function (c) { this.escribir(c, x, txt); }); return; }
    var q = this.cajaCancion(e), hueco = Math.max(40, tam * 2), vel = def(e.velocidad, 1) * 40, t = this.t % ((tw + hueco) / vel + 2), dx = t < 2 ? 0 : (t - 2) * vel;
    c.beginPath(); c.rect(q.x0, e.y - tam * 1.2, q.w, tam * 1.6); c.clip();
    this.conBrillo(c, x, function (c) {
      this.escribir(c, copiar(x, { x: q.x0 - dx, alinear: 'left' }), txt);
      this.escribir(c, copiar(x, { x: q.x0 - dx + tw + hueco, alinear: 'left' }), txt);
    });
  };

  // Cristal: vuelve borroso lo que este panel tapa en su misma capa (encogerlo y estirarlo funciona en cualquier navegador)
  P.empanar = function (c, e, w, h) {
    var s = this.escala, k = Math.max(2, e.desenfoque), x = Math.max(0, e.x), y = Math.max(0, e.y), an = Math.min(this.W, e.x + w) - x, al = Math.min(this.H, e.y + h) - y;
    if (an < 1 || al < 1) return;
    var chico = this.chico || (this.chico = document.createElement('canvas')), a = Math.max(2, Math.round(an / k)), b = Math.max(2, Math.round(al / k));
    chico.width = a; chico.height = b;
    var q = chico.getContext('2d');
    q.imageSmoothingQuality = 'high';
    // los navegadores viejos fallan si se pide aunque sea una fraccion de pixel fuera del lienzo
    var px = Math.floor(x * s), py = Math.floor(y * s), W = c.canvas.width, H = c.canvas.height;
    if (px >= W || py >= H) return;
    q.drawImage(c.canvas, px, py, Math.min(Math.round(an * s), W - px), Math.min(Math.round(al * s), H - py), 0, 0, a, b);
    c.save();
    c.globalAlpha = 1;
    trazarForma(c, e.x, e.y, w, h, e.esquinas); c.clip();
    c.clearRect(x, y, an, al);
    c.imageSmoothingQuality = 'high';
    c.drawImage(chico, x, y, an, al);
    c.restore();
  };
  P.forma = function (c, e, i, encima) {
    var w = e.ancho || 100, h = e.alto || 100, img = e.imagen && this.imagenes[e.imagen];
    if (e.desenfoque && encima && c.globalAlpha === 1) this.empanar(c, e, w, h);
    var video = e.video && this.videos[e.video], iw, ih;
    if (video && video.readyState >= 2 && video.videoWidth) { img = video; iw = video.videoWidth; ih = video.videoHeight; } else { video = null; iw = img && img.width; ih = img && img.height; }
    if (iw) {
      var dw = w, dh = h, aj = e.ajusteMedio || 'cover';
      if (aj !== 'estirar') { var k = aj === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih); dw = iw * k; dh = ih * k; }
      c.save();
      trazarForma(c, e.x, e.y, w, h, e.esquinas); c.clip();
      c.globalAlpha *= def(e.opacidadMedio, 1);
      c.drawImage(img, e.x + (w - dw) / 2, e.y + (h - dh) / 2, dw, dh);
      c.restore();
    }
    if (e.relleno) {
      c.save();
      // el desenfoque de cristal no se puede hacer aqui (el fondo no esta en el canvas): el panel se
      // vuelve un poco mas opaco, segun cuanto desenfoque pide, para que se lea igual
      c.globalAlpha *= Math.min(1, def(e.opacidad, 1) + (this.diseno.fondo.tipo === 'color' ? 0 : Math.min(0.3, (e.desenfoque || 0) * 0.012)));
      trazarForma(c, e.x, e.y, w, h, e.esquinas);
      c.fillStyle = pintura(c, e.relleno, e.x, e.y, e.x, e.y + h);
      c.fill();
      c.restore();
    }
    if (e.borde) this.conBrillo(c, e, function (c) {
      c.globalAlpha *= def(e.borde.opacidad, 1);
      trazarForma(c, e.x, e.y, w, h, e.esquinas);
      c.lineWidth = e.borde.ancho || 1; c.strokeStyle = e.borde.color || '#ffffff';
      c.stroke();
    });
  };
  P.imagen = function (c, e) {
    var img = e.ruta && this.imagenes[e.ruta];
    if (!img || !img.width) return;
    var w = e.ancho || img.width, h = e.alto || img.height;
    c.globalAlpha *= def(e.opacidad, 1);
    c.drawImage(img, e.x - w / 2, e.y - h / 2, w, h);
  };
  P.linea = function (c, e) {
    this.conBrillo(c, e, function (c) {
      c.globalAlpha *= def(e.opacidad, 1);
      c.beginPath(); c.moveTo(e.x1, e.y1); c.lineTo(e.x2, e.y2);
      c.lineWidth = e.ancho || 1; c.strokeStyle = pintura(c, e.color, e.x1, e.y1, e.x2, e.y2);
      if (e.discontinua) c.setLineDash(e.discontinua);
      c.stroke();
    });
  };

  P.grafica = function (c, e) {
    var x = e.x || 0, y = e.y || 0, w = e.ancho || 300, h = e.alto || 100, n = Math.max(2, Math.round(e.duracion || 60)), i;
    var datos = (this.historia[clave(e) || 'cpuUsage'] || []).slice(-n);
    if (e.colorFondo) {
      c.fillStyle = e.colorFondo;
      trazarForma(c, x, y, w, h, { tipo: 'redonda', tam: def(e.redondeo, 8) }); c.fill();
    }
    var pad = e.colorFondo ? Math.min(8, h * 0.08) : 0, gx = x + pad, gy = y + pad, gw = w - 2 * pad, gh = h - 2 * pad;
    if (e.rejilla) {
      c.strokeStyle = e.colorRejilla || 'rgba(255,255,255,0.08)'; c.lineWidth = 1;
      for (i = 1; i <= 3; i++) { var yy = Math.round(gy + gh * i / 4) + 0.5; c.beginPath(); c.moveTo(gx, yy); c.lineTo(gx + gw, yy); c.stroke(); }
    }
    var validos = datos.filter(function (v) { return v != null; });
    if (!validos.length) return;
    var min = e.min, max = e.max;
    if (min == null || max == null) {
      if ((METRICAS[e.metrica] || [])[1] === '%' && !e.sensor) { min = def(min, 0); max = def(max, 100); }
      else {
        var lo = Math.min.apply(null, validos), hi = Math.max.apply(null, validos), m = (hi - lo) * 0.15 || Math.abs(hi) * 0.1 || 1;
        min = def(min, Math.max(lo >= 0 ? 0 : -Infinity, lo - m)); max = def(max, hi + m);
      }
    }
    function fy(v) { return gy + gh - limitar((v - min) / ((max - min) || 1), 0, 1) * gh; }
    var paso = gw / (n - 1), x0 = gx + gw - (datos.length - 1) * paso, grosor = e.grosor || 2;
    var color = e.color || '#C6FF3D', plano = Array.isArray(color) ? color[color.length - 1] : color, estilo = e.estilo || 'area';
    c.beginPath(); c.rect(gx - 1, gy - grosor, gw + 2, gh + 2 * grosor); c.clip();
    if (estilo === 'barras') {
      var bw = Math.max(1, paso * 0.7);
      c.fillStyle = pintura(c, color, 0, gy + gh, 0, gy);
      for (i = 0; i < datos.length; i++) if (datos[i] != null) { var yb = fy(datos[i]); c.fillRect(x0 + i * paso - bw / 2, yb, bw, gy + gh - yb); }
      return;
    }
    var pts = [];
    for (i = 0; i < datos.length; i++) if (datos[i] != null) pts.push([x0 + i * paso, fy(datos[i])]);
    function trazar(c) {
      c.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) {
        var a = pts[k - 1], b = pts[k], xm = (a[0] + b[0]) / 2;
        if (e.suave === false) c.lineTo(b[0], b[1]); else c.bezierCurveTo(xm, a[1], xm, b[1], b[0], b[1]);
      }
    }
    var ult = pts[pts.length - 1];
    if (estilo === 'area' && pts.length > 1) {
      c.beginPath(); trazar(c);
      c.lineTo(ult[0], gy + gh); c.lineTo(pts[0][0], gy + gh); c.closePath();
      var g = c.createLinearGradient(0, gy, 0, gy + gh);
      g.addColorStop(0, conAlfa(plano, def(e.opacidadArea, 0.35))); g.addColorStop(1, conAlfa(plano, 0));
      c.fillStyle = g; c.fill();
    }
    if (pts.length > 1) this.conBrillo(c, e, function (c) {
      c.beginPath(); trazar(c);
      c.lineWidth = grosor; c.lineJoin = 'round'; c.lineCap = 'round';
      c.strokeStyle = pintura(c, color, gx, 0, gx + gw, 0); c.stroke();
    });
    if (e.punto !== false) { c.fillStyle = plano; c.beginPath(); c.arc(ult[0], ult[1], Math.max(2.5, grosor * 1.4), 0, PI2); c.fill(); }
  };

  window.Pintor = Pintor;
})();
