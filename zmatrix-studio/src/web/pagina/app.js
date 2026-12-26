/*
 * Pagina de las pantallas web: pide los datos a la PC una vez por segundo, acomoda el diseno a la pantalla
 * (la PC ya lo manda con la forma de esta, vertical u horizontal; ver formas.js del motor) y lo dibuja (dibujo.js). Si el equipo no alcanza, baja sola la calidad (o la que se le ponga en Ajustes de
 * Zmatrix). Al cambiar de diseno anima el paso de uno a otro. Con «Dibujar en la PC» solo muestra los cuadros que llegan ya hechos. ES5: funciona en navegadores viejos.
 */
(function () {
  'use strict';
  function id(x) { return document.getElementById(x); }
  var ahora = window.performance && performance.now ? function () { return performance.now(); } : function () { return new Date().getTime(); };
  var CUADRO_MS = [33, 33, 100]; // por nivel: normal y ligero a 30 fps, minimo a 10
  var MAX_PIXELES = 2300000; // del dibujo, en calidad normal (en una tele 4K no hace falta mas)

  var lienzo = id('lienzo'), recibido = id('recibido'), fondo = id('fondo'), alrededor = id('alrededor'), escena = id('escena'), vista = id('vista'), foto = id('foto'), noche = id('noche');
  var desfase = null, mejorViaje = 1e9;
  var pintor = new Pintor(lienzo, function () {
    var local = new Date().getTime() + (desfase || 0); // hora de la PC como si fuera UTC
    return new Date(local + new Date(local).getTimezoneOffset() * 60000);
  });
  var PAGINA = window.ZM_PAGINA || ''; // la version de esta pagina (la pone servidor.js en index.html)
  var version = null, clave = null, muestra = -1, diseno = null, medio = null, ultimoOk = 0, cargando = false, pidiendoPin = false;
  var calidad = 'auto', nivel = leerNivel(), fps = 0, tandaDesde = 0, tandaCuadros = 0, malas = 0, ultimo = 0;
  var esperaSubir = 180000, subirEn = 0; // cuando volver a probar con mas calidad

  // Se recuerda como mucho el nivel 1: el minimo (10 fps) es solo para salir del paso
  function leerNivel() { try { return Math.min(1, Number(localStorage.getItem('zm-nivel')) || 0); } catch (e) { return 0; } }
  function recordarNivel(n) { try { localStorage.setItem('zm-nivel', Math.min(1, n)); } catch (e) { /* modo privado */ } }
  function ponerNivel(n) {
    if (n === nivel && pintor.puesto) return;
    nivel = n; pintor.puesto = true;
    pintor.ligero = n > 0; pintor.sinHalos = n > 1; pintor.sistemas = {};
    pintor.rehacer();
    acomodar();
  }
  function bajarNivel() {
    recordarNivel(nivel + 1);
    ponerNivel(nivel + 1);
    subirEn = ahora() + esperaSubir;
    esperaSubir *= 3; // si vuelve a no poder, se tarda mas en probar otra vez
  }
  // Tal vez solo estaba ocupado un rato: cada tanto prueba con un nivel mejor
  function probarSubir(t) {
    if (calidad !== 'auto' || !nivel || t < subirEn) return;
    recordarNivel(nivel - 1);
    ponerNivel(nivel - 1);
    malas = 0; subirEn = t + esperaSubir;
  }
  function ponerCalidad(q) {
    if (q === calidad) return;
    var antes = calidad;
    calidad = q; malas = 0; tandaDesde = 0; fps = 0;
    if (q !== 'pc') ponerNivel(q === 'normal' ? 0 : q === 'ligera' ? 1 : leerNivel());
    subirEn = ahora() + esperaSubir;
    if (q === 'pc' || antes === 'pc') {
      recibido.hidden = true; // aparece con el primer cuadro
      lienzo.style.display = 'block';
      if (diseno) { ponerFondo(diseno.fondo); ponerVideos(diseno); empezarVideos(); }
      if (q === 'pc') recibir();
    }
  }

  /* ---------- «Dibujar en la PC»: pedir un cuadro, ponerlo y pedir el siguiente ---------- */
  var recibiendo = false, cuentaRecibidos = 0;
  function recibir() {
    if (recibiendo) return;
    recibiendo = true;
    var img = new Image();
    img.onload = function () {
      recibiendo = false;
      if (calidad !== 'pc') return;
      if (recibido.width !== img.naturalWidth || recibido.height !== img.naturalHeight) { recibido.width = img.naturalWidth; recibido.height = img.naturalHeight; }
      recibido.getContext('2d').drawImage(img, 0, 0);
      recibido.hidden = false; lienzo.style.display = 'none';
      cuentaRecibidos++;
      recibir();
    };
    img.onerror = function () { recibiendo = false; if (calidad === 'pc') setTimeout(recibir, 1000); };
    img.src = '/cuadro.jpg?t=' + new Date().getTime() + '-' + cuentaRecibidos;
  }

  /* ---------- acomodo: el diseno entero, centrado y sin deformarse ---------- */
  function acomodar() {
    var w = window.innerWidth, h = window.innerHeight, W = pintor.W, H = pintor.H, s = Math.min(w / W, h / H), lleno = Math.max(w / W, h / H);
    if (lleno / s < 1.025) s = lleno; // casi la misma forma: unos pixeles de sobra, y sin rendijas a los lados
    escena.style.width = Math.ceil(W * s) + 'px';
    escena.style.height = Math.ceil(H * s) + 'px';
    escena.style.left = Math.floor((w - W * s) / 2) + 'px';
    escena.style.top = Math.floor((h - H * s) / 2) + 'px';
    var escala = Math.min(s * (window.devicePixelRatio || 1), nivel ? 1 : Math.sqrt(MAX_PIXELES / (W * H)));
    pintor.medida(Math.max(0.33, escala));
    // el fondo cubre todo, salvo en «Entero y centrado»
    var z = (diseno && diseno.fondo.zona) || { x: 0, y: 0, ancho: W, alto: H };
    fondo.style.left = z.x / W * 100 + '%'; fondo.style.top = z.y / H * 100 + '%';
    fondo.style.width = z.ancho / W * 100 + '%'; fondo.style.height = z.alto / H * 100 + '%';
    proporcion = z.ancho / z.alto;
    ajustarMedio();
    pintarAlrededor();
  }
  var proporcion = 1; // de la zona que cubre el fondo
  // Mismo encuadre que el motor (cover, contain o estirar) sin usar object-fit, que los navegadores viejos no tienen
  function ajustarMedio() {
    if (!medio || !diseno) return;
    var w = medio.videoWidth || medio.naturalWidth, h = medio.videoHeight || medio.naturalHeight, aj = diseno.fondo.ajuste || 'cover';
    if (!w || !h) return;
    w /= proporcion; // como si la zona fuera de 1 x 1
    var s = aj === 'contain' ? Math.min(1 / w, 1 / h) : Math.max(1 / w, 1 / h), an = aj === 'estirar' ? 1 : w * s, al = aj === 'estirar' ? 1 : h * s;
    // el navegador no debe imponer las proporciones del video: el tamano ya las respeta
    medio.style.width = an * 100 + '%'; medio.style.height = al * 100 + '%';
    medio.style.left = (1 - an) * 50 + '%'; medio.style.top = (1 - al) * 50 + '%';
  }
  // Lo que sobra a los lados: el mismo fondo muy borroso (24x24 estirado: no cuesta nada)
  var muestraFondo = null, avisoToque = 0;
  function pintarAlrededor() {
    var c = alrededor.getContext('2d'), i = muestraFondo;
    c.clearRect(0, 0, 24, 24);
    if (!i || !i.naturalWidth) return;
    var W = window.innerWidth, H = window.innerHeight, k = Math.max(W / i.naturalWidth, H / i.naturalHeight), w = i.naturalWidth * k * 24 / W, h = i.naturalHeight * k * 24 / H;
    try { c.drawImage(i, (24 - w) / 2, (24 - h) / 2, w, h); } catch (e) { /* imagen que no se pudo abrir */ }
  }

  /* ---------- fondo ---------- */
  var fondoPuesto = null;
  function imagenFija(f) { return !f.medio ? null : f.tipo === 'imagen' ? f.medio : f.poster; }
  function ponerFondo(f) {
    fondoPuesto = f;
    if (medio && medio.pause) soltarVideo(medio);
    medio = null; muestraFondo = null;
    fondo.textContent = '';
    vista.style.backgroundColor = f.color || '#000000';
    pintarAlrededor();
    if (!f.medio) return;
    var img = new Image();
    img.onload = function () {
      if (fondoPuesto !== f) return;
      muestraFondo = img;
      if (!medio) medio = f.tipo === 'imagen' ? img : null;
      if (f.tipo === 'imagen') ajustarMedio();
      pintarAlrededor();
    };
    img.style.width = img.style.height = '100%'; img.style.left = img.style.top = '0'; // el poster ya viene encuadrado
    img.src = imagenFija(f);
    fondo.appendChild(img);
    if (f.tipo === 'gif') {
      var g = new Image();
      g.onload = function () { if (fondoPuesto === f) { medio = g; ajustarMedio(); } };
      g.src = f.medio;
      fondo.appendChild(g);
    } else if (f.tipo === 'video' && calidad !== 'pc') {
      var v = pedirVideo();
      v.autoplay = true;
      v.style.opacity = 0; // hasta que haya imagen se ve el poster
      v.onloadedmetadata = ajustarMedio;
      v.onplaying = function () { if (medio === v) { ajustarMedio(); v.style.opacity = 1; if (!parados().length) id('toque').hidden = true; } };
      v.onerror = function () { if (medio === v) { medio = null; soltarVideo(v); contar('no pudo abrir el video de fondo (' + f.medio.replace(/^.*\./, '') + ')'); } }; // formato que no abre: queda el poster
      medio = v;
      v.src = f.medio;
      fondo.appendChild(v);
    }
  }
  // Los videos de los paneles: van escondidos y dibujo.js copia cada cuadro con la forma del panel
  function ponerVideos(d) {
    var quedan = {}, caja = id('videos');
    if (calidad !== 'pc') d.elementos.forEach(function (e) { if (e.tipo === 'forma' && e.video) quedan[e.video] = quedan[e.video] || e; });
    Object.keys(pintor.videos).forEach(function (u) { if (!quedan[u]) quitarVideo(u); });
    Object.keys(quedan).forEach(function (u) {
      if (pintor.videos[u]) return; // el mismo video sigue por donde iba
      var v = pedirVideo(), desde = Number(quedan[u].inicioVideo) || 0;
      v.autoplay = false; v.preload = 'auto';
      if (desde) v.onloadedmetadata = function () { try { v.currentTime = desde; } catch (e) { /* empieza desde el principio */ } };
      v.onplaying = function () { if (!parados().length) id('toque').hidden = true; };
      v.onerror = function () { // formato que no abre: queda la imagen fija
        if (pintor.videos[u] !== v) return;
        contar('no pudo abrir el video de un panel (' + u.replace(/^.*\./, '') + ')');
        quitarVideo(u);
        diseno.elementos.forEach(function (e) { if (e.video === u) e.video = null; });
        pintor.porRepartir = true;
      };
      pintor.videos[u] = v;
      v.src = u;
      caja.appendChild(v);
    });
  }
  function quitarVideo(u) {
    var v = pintor.videos[u];
    delete pintor.videos[u];
    soltarVideo(v);
  }
  function videos() {
    var l = Object.keys(pintor.videos).map(function (u) { return pintor.videos[u]; });
    if (medio && medio.play) l.push(medio);
    return l;
  }
  function parados() { return videos().filter(function (v) { return v.paused; }); }
  function reproducir() {
    if (luz === 0) return;
    parados().forEach(function (v) {
      var r = v.play();
      if (r && r['catch']) r['catch'](function () { /* pide un toque: ver alTocar */ });
    });
  }
  // Un <video> que ya arranco con un toque puede seguir sin otro en esos navegadores: se usa de nuevo en vez de crear uno
  var libres = [];
  function pedirVideo() {
    var v = libres.pop() || document.createElement('video');
    v.muted = true; v.loop = true; v.style.cssText = '';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    return v;
  }
  function soltarVideo(v) {
    v.onloadedmetadata = v.onplaying = v.onerror = null;
    v.pause(); v.removeAttribute('src'); v.load();
    if (v.parentNode) v.parentNode.removeChild(v);
    if (libres.length < 4) libres.push(v);
  }
  // Algunos navegadores viejos solo arrancan los videos con un toque; el boton cubre toda la pantalla para que llegue
  // aunque haya elementos encima del video
  function empezarVideos() {
    clearTimeout(avisoToque); id('toque').hidden = true;
    reproducir();
    if (videos().length) avisoToque = setTimeout(function () {
      if (!parados().length || pidiendoPin || luz === 0) return;
      id('toque').hidden = false;
      id('toque').className = '';
      avisoToque = setTimeout(function () { id('toque').className = 'callado'; }, 20000); // el toque sigue sirviendo
    }, 4000);
  }

  /* ---------- letras: el canvas no espera a que carguen, asi que se repinta cuando llegan ---------- */
  var letrasListas = true, tandaLetras = 0;
  function ponerFuentes(fuentes) {
    var viejas = document.querySelectorAll('.letra'), css = '', i, n;
    for (i = 0; i < viejas.length; i++) viejas[i].parentNode.removeChild(viejas[i]);
    for (n in fuentes) {
      css += '@font-face{font-family:"' + n + '";src:url("' + fuentes[n].url + '");font-weight:' + fuentes[n].peso + '}';
      var d = document.createElement('div');
      d.className = 'letra'; d.style.fontFamily = '"' + n + '"'; d.textContent = '0Ag';
      document.body.appendChild(d);
    }
    var st = id('letras') || document.createElement('style');
    st.id = 'letras'; st.textContent = css;
    document.head.appendChild(st);
    var faltan = 0, tanda = ++tandaLetras;
    function listo() { pintor.rehacer(); }
    function llego() { faltan--; listo(); if (!faltan && tanda === tandaLetras) letrasListas = true; }
    letrasListas = false;
    if (document.fonts && document.fonts.load) for (n in fuentes) { faltan++; document.fonts.load('700 20px "' + n + '"').then(llego, llego); }
    if (!faltan) letrasListas = true;
    setTimeout(listo, 600); setTimeout(listo, 2500);
  }

  function cargarImagenes(d) {
    var pedidas = {};
    d.elementos.forEach(function (e) { if (e.imagen) pedidas[e.imagen] = 1; if (e.tipo === 'imagen' && e.ruta) pedidas[e.ruta] = 1; });
    pintor.imagenes = {};
    Object.keys(pedidas).forEach(function (u) {
      var i = new Image();
      i.onload = function () { pintor.rehacer(); };
      i.src = u;
      pintor.imagenes[u] = i;
    });
  }

  /* ---------- conexion con la PC ---------- */
  function pedir(metodo, url, cuerpo, fin) {
    var x = new XMLHttpRequest(), hecho = false;
    function acabar(codigo, datos) { if (!hecho) { hecho = true; fin(codigo, datos); } }
    x.open(metodo, url, true);
    x.timeout = 5000;
    x.onload = function () { var d = null; try { d = JSON.parse(x.responseText); } catch (e) { d = null; } acabar(x.status, d); };
    x.onerror = x.ontimeout = x.onabort = function () { acabar(0, null); };
    x.send(cuerpo ? JSON.stringify(cuerpo) : null);
  }

  var proximo = 0;
  // Copia de su marca, por si el navegador pierde la cookie
  function leerMarca() { try { return localStorage.getItem('zm-id') || ''; } catch (e) { return ''; } }
  function guardarMarca(m) { try { if (m && m !== leerMarca()) localStorage.setItem('zm-id', m); } catch (e) { /* modo privado */ } }
  // Una pestana que el telefono recupera trae la pagina que tenia guardada: su version se compara con la de Zmatrix.
  // Como mucho una recarga cada 30 s, por si algo entre los dos insiste en dar la vieja
  function puedeRecargar() {
    try {
      var antes = Number(sessionStorage.getItem('zm-recarga')) || 0, ya = new Date().getTime();
      if (Math.abs(ya - antes) < 30000) return false;
      sessionStorage.setItem('zm-recarga', ya);
    } catch (e) { return ahora() > 30000; }
    return true;
  }
  // Lo que falle al dibujar, y como van las animaciones pesadas, llega al registro de Zmatrix (una vez cada mensaje)
  var problema = '', contados = {}, cuantos = 0;
  function contar(texto) {
    texto = String(texto).slice(0, 160);
    if (contados[texto] || cuantos >= 10) return;
    contados[texto] = 1; cuantos++;
    problema = texto;
  }
  pintor.alAvisar = contar;
  window.onerror = function (m, archivo, linea) { contar(m + ' (' + String(archivo || '').split('?')[0].split('/').pop() + ':' + linea + ')'); };
  function latido() {
    clearTimeout(proximo); proximo = setTimeout(latido, 15000); // por si algo falla antes de programar la siguiente
    var mandado = problema;
    var t = ahora(), dpr = window.devicePixelRatio || 1;
    var url = '/estado?w=' + Math.round(window.innerWidth * dpr) + '&h=' + Math.round(window.innerHeight * dpr) + '&q=' + (nivel ? 1 : 0) + '&f=' + Math.round(fps) + '&i=' + leerMarca() + '&p=' + PAGINA + (mandado ? '&e=' + encodeURIComponent(mandado) : '') + '&t=' + new Date().getTime();
    pedir('GET', url, null, function (codigo, r) {
      if (codigo === 401) { clearTimeout(proximo); proximo = 0; pedirPin(); return; }
      if (codigo === 200 && r) {
        var viaje = ahora() - t;
        ultimoOk = ahora();
        if (r.p !== PAGINA && puedeRecargar()) { location.reload(true); return; } // Zmatrix se actualizo
        if (mandado) problema = '';
        guardarMarca(r.id);
        ponerCalidad(r.calidad || 'auto');
        ponerLuz(r.b == null ? 100 : r.b);
        // el viaje mas corto da la hora mas exacta; un cambio grande (horario de verano) se toma siempre
        var d = r.hora + viaje / 2 - new Date().getTime();
        if (viaje < mejorViaje || desfase == null || Math.abs(d - desfase) > 2000) { desfase = d; mejorViaje = viaje; }
        mejorViaje += 1; // con el tiempo se vuelve a tomar
        if (r.v && r.v !== version && !cargando) traerDiseno();
        if (r.v === version && r.n !== muestra) { pintor.ponerDatos(r.datos, muestra < 0 || r.n < muestra ? 1 : Math.min(60, r.n - muestra)); pintor.ponerCancion(r.c); muestra = r.n; }
        oir();
      }
      avisar();
      clearTimeout(proximo);
      // la siguiente pregunta sale un segundo despues de la anterior, sin contar lo que tardo la respuesta
      proximo = setTimeout(latido, codigo === 200 ? (r && r.espera ? 250 : Math.max(200, 1000 - (ahora() - t))) : 2000);
    });
  }
  // Musica: pide la siguiente muestra de lo que suena en la PC, la pone y pide otra. Si algo falla, latido lo vuelve a intentar.
  var oyendo = false, nAudio = 0;
  function oir() {
    if (oyendo || !pintor.oye || !diseno || calidad === 'pc' || luz === 0 || document.hidden || pidiendoPin) return;
    oyendo = true;
    pedir('GET', '/audio?n=' + nAudio + '&t=' + new Date().getTime(), null, function (codigo, r) {
      oyendo = false;
      if (codigo !== 200 || !r) return;
      nAudio = r.n;
      if (r.b) pintor.ponerAudio(r);
      if (nivel > 1) setTimeout(oir, 80); else oir();
    });
  }
  function traerDiseno() {
    cargando = true;
    pedir('GET', '/diseno', null, function (codigo, r) {
      if (codigo !== 200 || !r) { cargando = false; return; }
      var anima = clave && r.k !== clave && r.tr && r.tr.tipo !== 'ninguna' && calidad !== 'pc' && luz && !document.hidden;
      if (!anima) { ponerDiseno(r); return; }
      // el fondo nuevo se baja antes, mientras se sigue viendo el diseno de ahora
      var fija = imagenFija(r.diseno.fondo), puesto = false;
      function poner() { if (!puesto) { puesto = true; empezarTransicion(r.tr); ponerDiseno(r); } }
      if (!fija) { poner(); return; }
      var img = new Image();
      img.onload = img.onerror = poner;
      img.src = fija;
      setTimeout(poner, 2500);
    });
  }
  function ponerDiseno(r) {
    cargando = false; clave = r.k;
    var fondoAntes = diseno && JSON.stringify(diseno.fondo);
    version = r.v; muestra = r.n; diseno = r.diseno;
    pintor.cambiar(diseno, r.historia);
    acomodar();
    cargarImagenes(diseno);
    ponerFuentes(r.fuentes);
    if (JSON.stringify(diseno.fondo) !== fondoAntes) ponerFondo(diseno.fondo); // si es el mismo, el video sigue
    ponerVideos(diseno); empezarVideos();
    malas = 0; tandaDesde = 0; fps = 0;
  }
  function avisar() {
    var a = id('aviso'), sin = ahora() - ultimoOk > 6000;
    if (pidiendoPin) sin = false;
    if (sin && a.hidden) {
      a.textContent = '';
      var s = document.createElement('span');
      s.textContent = 'Sin conexión con la PC. Se reconecta solo cuando Zmatrix esté abierto.';
      a.appendChild(s);
    }
    a.hidden = !sin;
    escena.style.opacity = sin ? 0.35 : 1; // que no parezcan datos de ahora
  }

  /* ---------- modo noche y apagado: la pagina no puede bajar el brillo del equipo, asi que se pone un velo negro ---------- */
  var luz = 100;
  function ponerLuz(b) {
    if (b === luz) return;
    luz = b;
    noche.hidden = false;
    noche.offsetWidth; // para que el cambio se anime desde donde estaba
    // el LCD baja su lampara; aqui se oscurece el color, que no es proporcional a la luz
    noche.style.opacity = 1 - Math.pow(b / 100, 1 / 2.2);
    if (b === 100) setTimeout(function () { if (luz === 100) noche.hidden = true; }, 1200);
    if (b === 0) { id('toque').hidden = true; setTimeout(function () { if (luz === 0) videos().forEach(function (v) { v.pause(); }); }, 1200); } else reproducir();
  }

  /* ---------- transiciones: una foto de lo que se veia, encima del diseno nuevo (las mismas que el motor en el LCD) ---------- */
  var trans = null;
  function empezarTransicion(tr) {
    terminarTransicion();
    var W = window.innerWidth, H = window.innerHeight, k = nivel ? 1 : Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELES / (W * H)));
    foto.width = Math.round(W * k); foto.height = Math.round(H * k);
    var c = foto.getContext('2d'), i, l;
    function caja(e) { return e.getBoundingClientRect(); }
    function poner(e, r) { try { c.drawImage(e, r.left, r.top, r.width, r.height); } catch (x) { /* todavia no tenia imagen */ } }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = vista.style.backgroundColor || '#000000';
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.45; poner(alrededor, { left: 0, top: 0, width: W, height: H }); c.globalAlpha = 1;
    c.save();
    var z = caja(fondo), e = caja(escena);
    c.beginPath(); c.rect(e.left, e.top, e.width, e.height); c.clip();
    c.beginPath(); c.rect(z.left, z.top, z.width, z.height); c.clip();
    for (i = 0, l = fondo.children; i < l.length; i++) if (l[i].style.opacity !== '0') poner(l[i], caja(l[i]));
    c.restore();
    for (i = 0, l = lienzo.children; i < l.length; i++) poner(l[i], e);
    foto.hidden = false;
    // en un equipo lento, siempre el efecto mas ligero
    trans = { tipo: nivel || foto.style.transform === undefined ? 'disolver' : tr.tipo, ms: tr.ms, W: W, H: H, k: k, c: c, pedida: ahora(), desde: 0, dibujada: false };
    moverTransicion(0);
  }
  function terminarTransicion() {
    if (!trans) return;
    trans = null;
    foto.hidden = true; foto.width = foto.height = 1; // suelta la memoria
    ver(vista, 1); ver(foto, 1);
    vista.style.zIndex = '';
    tandaDesde = 0;
  }
  function ver(que, alfa, mover) { que.style.opacity = alfa; que.style.transform = mover || 'none'; }
  function pasoTransicion(t) {
    if (!trans.desde) {
      if (!trans.dibujada || (!letrasListas && t - trans.pedida < 800)) return;
      trans.desde = t;
    }
    var x = (t - trans.desde) / trans.ms;
    if (x >= 1) { terminarTransicion(); return; }
    moverTransicion(x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  }
  function moverTransicion(e) {
    var W = trans.W, H = trans.H, c = trans.c, n;
    switch (trans.tipo) {
      case 'desvanecer': ver(foto, Math.max(0, 1 - e * 2)); ver(vista, Math.max(0, e * 2 - 1)); break;
      case 'deslizar': ver(foto, 1, 'translateX(' + -e * W + 'px)'); ver(vista, 1, 'translateX(' + (W - e * W) + 'px)'); break;
      case 'deslizarArriba': ver(foto, 1, 'translateY(' + -e * H + 'px)'); ver(vista, 1, 'translateY(' + (H - e * H) + 'px)'); break;
      case 'empujar': vista.style.zIndex = 1; ver(foto, 1 - e * 0.6); ver(vista, 1, 'translateX(' + (W - e * W) + 'px)'); break;
      case 'zoom': ver(foto, 1 - e, 'scale(' + (1 + 0.35 * e) + ')'); ver(vista, e, 'scale(' + (0.85 + 0.15 * e) + ')'); break;
      case 'rotar':
        if (e < 0.5) { ver(foto, 1 - e * 2, 'rotate(' + e * Math.PI + 'rad) scale(' + (1 - e * 1.6) + ')'); ver(vista, 0); } else { ver(foto, 0); ver(vista, e * 2 - 1, 'rotate(' + (e - 1) * Math.PI + 'rad) scale(' + (0.2 + (e - 0.5) * 1.6) + ')'); }
        break;
      case 'voltear':
        if (e < 0.5) { ver(foto, 1, 'scaleX(' + Math.max(0.001, 1 - e * 2) + ')'); ver(vista, 0); } else { ver(foto, 0); ver(vista, 1, 'scaleX(' + Math.max(0.001, e * 2 - 1) + ')'); }
        break;
      // estos van borrando la foto
      case 'barrido': c.clearRect(0, 0, e * W, H); break;
      case 'circulo': c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(W / 2, H / 2, e * (Math.sqrt(W * W + H * H) / 2 + 1), 0, Math.PI * 2); c.fill(); break;
      case 'persiana': for (n = 0; n < 8; n++) c.clearRect(0, n * H / 8, W, e * H / 8); break;
      default: ver(foto, 1 - e);
    }
  }

  function pedirPin() {
    terminarTransicion();
    pidiendoPin = true;
    escena.style.visibility = 'hidden';
    id('aviso').hidden = true;
    id('pin').hidden = false;
    id('pinTexto').focus();
  }
  id('pin').onsubmit = function (ev) {
    ev.preventDefault();
    var campo = id('pinTexto'), error = id('pinError');
    error.textContent = '';
    pedir('POST', '/pin', { pin: campo.value }, function (codigo, r) {
      if (codigo === 200) {
        pidiendoPin = false; ultimoOk = ahora();
        id('pin').hidden = true; escena.style.visibility = 'visible';
        campo.blur();
        latido();
        return;
      }
      campo.value = '';
      error.textContent = codigo === 429 ? 'Demasiados intentos. Espera ' + r.espera + ' segundos.' : codigo === 401 ? 'Ese PIN no es. Revísalo en Ajustes de Zmatrix.' : 'Sin conexión con la PC.';
    });
  };

  /* ---------- pantalla completa (solo al tocar) ---------- */
  var esconder = 0, raiz = document.documentElement;
  var entrar = raiz.requestFullscreen || raiz.webkitRequestFullscreen || raiz.msRequestFullscreen;
  function completa() { return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement; }
  function alTocar(ev) {
    reproducir(); // los navegadores viejos solo arrancan el video con un toque
    if (pidiendoPin || !entrar || completa() || ev.target === id('completa')) return;
    id('completa').hidden = false;
    clearTimeout(esconder);
    esconder = setTimeout(function () { id('completa').hidden = true; }, 4000);
  }
  document.addEventListener('click', alTocar);
  id('completa').onclick = function () {
    id('completa').hidden = true;
    var r = entrar.call(raiz);
    if (r && r['catch']) r['catch'](function () {});
  };

  /* ---------- cuadros ---------- */
  function cuadro() {
    requestAnimationFrame(cuadro);
    var t = ahora(), dt = t - ultimo;
    if (calidad === 'pc') {
      if (t - tandaDesde > 3000) { fps = tandaDesde ? cuentaRecibidos * 1000 / (t - tandaDesde) : 0; tandaDesde = t; cuentaRecibidos = 0; }
      return;
    }
    if (trans) {
      pasoTransicion(t);
      if (trans && trans.desde && nivel) return; // un equipo lento no dibuja y anima a la vez
    }
    if (dt < CUADRO_MS[nivel] - 5 || !diseno || luz === 0) return;
    ultimo = t;
    if (trans) trans.dibujada = true;
    if (dt > 1000) { tandaDesde = 0; dt = 1000; } // la pagina estaba oculta: no cuenta como lentitud
    pintor.cuadro(dt / 1000);
    if (!tandaDesde) { tandaDesde = t; tandaCuadros = 0; return; }
    tandaCuadros++;
    if (t - tandaDesde < 3000) return;
    // tres tandas seguidas por debajo de lo aceptable: baja un nivel (y se recuerda para la proxima)
    fps = tandaCuadros * 1000 / (t - tandaDesde);
    tandaDesde = 0;
    malas = fps < [20, 8, 0][nivel] ? malas + 1 : 0;
    if (malas >= 3 && calidad !== 'normal') { malas = 0; bajarNivel(); } else probarSubir(t);
  }

  // Al girar pide enseguida la otra version, sin esperar al siguiente segundo
  var acostada = window.innerWidth > window.innerHeight;
  function alCambiarTamano() {
    terminarTransicion();
    acomodar();
    if (acostada === window.innerWidth > window.innerHeight) return;
    acostada = !acostada;
    if (proximo) latido();
  }
  window.onresize = alCambiarTamano;
  window.onorientationchange = function () { setTimeout(alCambiarTamano, 300); };
  ponerNivel(nivel);
  latido();
  requestAnimationFrame(cuadro);
  window.__zmweb = { pintor: pintor, nivel: function () { return nivel; }, version: function () { return version; }, transicion: function () { return trans && trans.tipo; }, luz: function () { return luz; } }; // para las pruebas
})();
