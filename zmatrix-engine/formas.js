'use strict';
/*
 * Formas: pasa un diseno cuadrado (480x480, el LCD) a la forma de otra pantalla, vertical u horizontal.
 * El resultado es un diseno normal con "lienzo": { ancho, alto }; el lado corto siempre mide 480, asi los tamanos
 * de letra y los grosores significan lo mismo que en el LCD.
 *
 *   ajustar(diseno, cajas, forma)  reacomoda: lo que se toca o va agrupado se mueve junto y sin deformarse. En vertical
 *                                  apila los bloques, en horizontal los pone lado a lado; una sola pieza se centra y se agranda.
 *   enteroCentrado(diseno, forma)  el diseno tal cual, al centro.
 *   extender(diseno, forma)        un diseno ya hecho para otra pantalla de proporciones parecidas: centrado, y lo que
 *                                  llegaba a los bordes sigue llegando.
 *
 * cajas: lo que ocupa cada elemento (Motor.limites). Ver medirCajas.
 */
const LADO = 480;
const MUESTRA = { cpuTemp: 68, gpuTemp: 68, cpuUsage: 88, gpuUsage: 88, cpuPower: 188, gpuPower: 288, cpuFreq: 4.8, cpuFan: 1880, gpuFan: 1880, pumpFan: 2880, fps: 144, netDown: 88.8, netUp: 88.8, sesionFps: 144, sesionFpsMin: 88, climaTemp: 28 };

// Medidas de lienzo para una pantalla de w x h pixeles. Se redondea para que mover la barra del navegador no cambie nada.
function formaDe(w, h) {
  const r = Math.max(w, h) / Math.max(1, Math.min(w, h));
  const largo = Math.round(Math.min(3, r) * LADO / 8) * 8;
  return w >= h ? { ancho: largo, alto: LADO } : { ancho: LADO, alto: largo };
}

const clonar = (o) => JSON.parse(JSON.stringify(o));
const red = (n) => Math.round(n * 10) / 10;

// Tamano que usa el motor cuando el elemento no lo dice (solo los que hay que escribir al cambiar de escala)
const POR_DEFECTO = {
  texto: { tam: 40 }, hora: { tam: 40 }, valor: { tam: 48 }, metrica: { tam: 80 }, cancion: { tam: 32 }, icono: { tam: 64 },
  portada: { tam: 120 }, clima: { tam: 120 }, analogico: { tam: 300 }, arco: { radio: 60, grosor: 10 }, barra: { ancho: 200, alto: 10 },
  forma: { ancho: 100, alto: 100 }, grafica: { ancho: 300, alto: 100, grosor: 2 }, linea: { ancho: 1 },
};
const CENTRADOS = new Set(['icono', 'portada', 'clima', 'analogico', 'texto', 'hora', 'valor', 'cancion', 'metrica', 'arco', 'imagen']);
const POR_CENTRO_MUSICA = new Set(['circular', 'anillos', 'espiral']);
const MEDIDAS = ['tam', 'tamSufijo', 'tamEtiqueta', 'separacion', 'anchoMax', 'ancho', 'alto', 'radio', 'largo', 'redondeo', 'desenfoque'];

// Copia del elemento a escala s y movido: un punto p del original queda en p * s + (dx, dy)
function transformar(o, s, dx, dy) {
  const e = clonar(o);
  if (e.tipo === 'linea') {
    for (const k of ['x1', 'x2']) e[k] = red((e[k] || 0) * s + dx);
    for (const k of ['y1', 'y2']) e[k] = red((e[k] || 0) * s + dy);
    if (s !== 1) e.ancho = red((e.ancho || 1) * s);
    return e;
  }
  const centro = (CENTRADOS.has(e.tipo) && !['texto', 'hora', 'valor', 'cancion', 'metrica', 'arco', 'imagen'].includes(e.tipo)) || (e.tipo === 'musica' && POR_CENTRO_MUSICA.has(e.estilo));
  const def = centro ? LADO / 2 : 0;
  e.x = red((e.x != null ? e.x : def) * s + dx);
  e.y = red((e.y != null ? e.y : def) * s + dy);
  if (Math.abs(s - 1) < 0.001) return e;
  let base = POR_DEFECTO[e.tipo] || {};
  if (e.tipo === 'musica') base = e.estilo === 'circular' ? { radio: 70, largo: 80 } : e.estilo === 'anillos' ? { radio: 220 } : e.estilo === 'espiral' ? { radio: 200 } : { ancho: 400, alto: 140 };
  for (const k in base) if (e[k] == null) e[k] = base[k];
  for (const k of MEDIDAS) if (typeof e[k] === 'number') e[k] = red(e[k] * s);
  if (e.grosor != null && e.tipo !== 'icono') e.grosor = red(e.grosor * s);
  if (e.brillo && typeof e.brillo === 'object' && e.brillo.radio) e.brillo.radio = red(e.brillo.radio * s);
  if (e.borde && e.borde.ancho) e.borde.ancho = red(e.borde.ancho * s);
  for (const q of [].concat(e.esquinas || [])) if (q && q.tam) q.tam = red(q.tam * s);
  return e;
}

/* ---------- que papel tiene cada elemento ---------- */
const LLENAN = new Set(['particulas', 'escena']);
const seMideSolo = (e) => !redonda(e) && (LLENAN.has(e.tipo) || (e.tipo === 'musica' && !POR_CENTRO_MUSICA.has(e.estilo)) || e.tipo === 'forma' || e.tipo === 'barra' || e.tipo === 'grafica');
const esDato = (e) => !['texto', 'linea', 'forma', 'imagen'].includes(e.tipo);
const dentro = (p, c) => p.x >= c.x && p.x <= c.x + c.ancho && p.y >= c.y && p.y <= c.y + c.alto;
const medio = (c) => ({ x: c.x + c.ancho / 2, y: c.y + c.alto / 2 });

// Estira un elemento de fondo a la forma nueva: cada borde conserva su distancia al borde de la pantalla
function estirar(e, c, viejo, nuevo) {
  const x = clonar(e);
  if (e.tipo === 'portada') {
    const s = Math.max(nuevo.ancho / viejo.ancho, nuevo.alto / viejo.alto), m = medio(c);
    return Object.assign(transformar(x, s, 0, 0), { x: red(nuevo.ancho / 2 + (m.x - viejo.ancho / 2) * s), y: red(nuevo.alto / 2 + (m.y - viejo.alto / 2) * s) });
  }
  if (e.tipo === 'imagen') {
    const s = Math.max(nuevo.ancho / viejo.ancho, nuevo.alto / viejo.alto);
    return Object.assign(transformar({ ...x, ancho: c.ancho, alto: c.alto }, s, 0, 0), { x: nuevo.ancho / 2 + (e.x - viejo.ancho / 2) * s, y: nuevo.alto / 2 + (e.y - viejo.alto / 2) * s });
  }
  if (LLENAN.has(e.tipo) && !e.ancho && !e.alto && !e.x && !e.y) {
    // misma densidad de particulas que en el cuadrado
    if (e.cantidad) x.cantidad = Math.round(Math.min(e.cantidad * 1.6, e.cantidad * nuevo.ancho * nuevo.alto / (viejo.ancho * viejo.alto)));
    return x;
  }
  x.x = c.x; x.y = c.y;
  x.ancho = red(c.ancho + nuevo.ancho - viejo.ancho);
  x.alto = red(c.alto + nuevo.alto - viejo.alto);
  return x;
}
// Franja pegada a un borde (un visualizador abajo, una linea arriba): se alarga con la pantalla y sigue en su borde
function franja(e, c, viejo, nuevo) {
  const x = clonar(e);
  Object.assign(x, { x: c.x, y: c.y, ancho: c.ancho, alto: c.alto });
  if (c.ancho > c.alto) {
    x.ancho = red(c.ancho + nuevo.ancho - viejo.ancho);
    if (c.alto > 60) x.alto = red(c.alto * Math.min(1.5, nuevo.alto / viejo.alto));
    if (c.y > 10 && c.y + c.alto < viejo.alto - 10) x.y = red(c.y * nuevo.alto / viejo.alto);
    else if (c.y + c.alto / 2 > viejo.alto / 2) x.y = red(nuevo.alto - (viejo.alto - c.y - c.alto) - x.alto);
  } else {
    x.alto = red(c.alto + nuevo.alto - viejo.alto);
    if (c.x + c.ancho / 2 > viejo.ancho / 2) x.x = red(nuevo.ancho - (viejo.ancho - c.x - c.ancho) - x.ancho);
  }
  return x;
}

const redonda = (e) => { const q = [].concat(e.esquinas || [])[0]; return !!q && q.tipo === 'redonda' && Math.abs((e.ancho || 100) - (e.alto || 100)) < 4 && q.tam >= (e.ancho || 100) * 0.4; }; // un circulo
function papeles(els, cajas, lado) {
  const { ancho: W, alto: H } = lado;
  // adornos en las cuatro esquinas (lineas cortas): se quedan cada uno en la suya
  const rincon = els.map((e, i) => {
    const c = cajas[i];
    if (!c || e.activo === false || !(e.tipo === 'linea' || e.tipo === 'forma') || Math.max(c.ancho, c.alto) > W * 0.2) return null;
    const m = medio(c), x = m.x < W * 0.15 ? 'i' : m.x > W * 0.85 ? 'd' : '', y = m.y < H * 0.15 ? 'a' : m.y > H * 0.85 ? 'b' : '';
    return x && y ? x + y : null;
  });
  const enEsquina = new Set(rincon.filter(Boolean)).size === 4 ? rincon : [];
  return els.map((e, i) => {
    const c = cajas[i];
    if (!c || e.activo === false) return 'nada';
    const contiene = els.some((o, k) => k !== i && cajas[k] && o.activo !== false && esDato(o) && !LLENAN.has(o.tipo) && dentro(medio(cajas[k]), c));
    if ((seMideSolo(e) || e.tipo === 'imagen' || e.tipo === 'portada') && !['barra', 'grafica'].includes(e.tipo) && c.ancho >= W * 0.95 && c.alto >= H * 0.8) return 'lleno';
    if (e.tipo === 'forma' && !redonda(e) && c.ancho >= W * 0.72 && c.alto >= H * 0.72 && contiene) return 'marco';
    if (e.tipo === 'musica' && !POR_CENTRO_MUSICA.has(e.estilo) && c.ancho >= W * (e.estilo === 'aurora' ? 0.85 : 0.95)) return 'franja';
    if (enEsquina[i]) return 'esquina';
    if (seMideSolo(e) && !contiene) {
      if (c.ancho >= W * 0.95 && c.alto < H * 0.8 && (c.y <= 10 || c.y + c.alto >= H - 10)) return 'franja';
      if (c.alto >= H * 0.95 && c.ancho < W * 0.8 && (c.x <= 10 || c.x + c.ancho >= W - 10)) return 'franja';
    }
    const delgada = (e.tipo === 'linea' || (e.tipo === 'forma' && !e.imagen && !e.video)) && Math.min(c.ancho, c.alto) <= 6 && Math.max(c.ancho, c.alto) >= LADO * 0.3;
    return delgada ? 'division' : 'pieza';
  });
}

/* ---------- bloques: arbol de cortes ---------- */
const union = (l) => {
  const x = Math.min(...l.map((c) => c.x)), y = Math.min(...l.map((c) => c.y));
  return { x, y, ancho: Math.max(...l.map((c) => c.x + c.ancho)) - x, alto: Math.max(...l.map((c) => c.y + c.alto)) - y };
};
// Piezas que se tocan o son del mismo grupo: van siempre juntas
function racimos(idx, els, cajas) {
  const padre = new Map(idx.map((i) => [i, i]));
  const raiz = (i) => { while (padre.get(i) !== i) i = padre.get(i); return i; };
  const tocan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
  for (const i of idx) for (const k of idx) {
    if (k <= i) continue;
    if ((els[i].grupo && els[i].grupo === els[k].grupo) || tocan(cajas[i], cajas[k])) padre.set(raiz(i), raiz(k));
  }
  // un icono va con lo que tiene escrito a su derecha
  for (const i of idx) {
    if (els[i].tipo !== 'icono') continue;
    const c = cajas[i], fin = c.x + c.ancho;
    const l = idx.filter((k) => ['texto', 'valor', 'hora', 'cancion'].includes(els[k].tipo) && cajas[k].x >= fin - 4 && cajas[k].x - fin <= 45 && tocan({ ...cajas[k], x: c.x }, c));
    const cerca = Math.min(...l.map((k) => cajas[k].x));
    for (const k of l) if (cajas[k].x <= cerca + 8) padre.set(raiz(k), raiz(i));
  }
  const m = new Map();
  for (const i of idx) { const r = raiz(i); if (!m.has(r)) m.set(r, []); m.get(r).push(i); }
  return [...m.values()].map((l) => ({ idx: l, caja: union(l.map((i) => cajas[i])) }));
}
// Huecos que atraviesan de lado a lado: [{ a, b }]
function huecos(items, pos, tam) {
  const l = items.map((t) => [t.caja[pos], t.caja[pos] + t.caja[tam]]).sort((p, q) => p[0] - q[0]);
  const out = [];
  let fin = l[0][1];
  for (const [a, b] of l) { if (a - fin >= 1) out.push({ a: fin, b: a }); fin = Math.max(fin, b); }
  return out;
}
/*
 * Nodo: { caja, idx } (hoja) o { dir: 'filas' | 'columnas', hijos, caja, huecos, divisiones }
 * Se corta por donde el hueco es mas ancho: asi una etiqueta se queda con su dato y no con la etiqueta de al lado.
 */
function arbol(items, divs, cajas, els, primero) {
  const caja = union(items.map((t) => t.caja));
  const hoja = () => ({ caja, idx: items.flatMap((t) => t.idx) });
  if (items.length === 1) return hoja();
  const gy = huecos(items, 'y', 'alto'), gx = huecos(items, 'x', 'ancho');
  const mayor = (g) => Math.max(0, ...g.map((h) => h.b - h.a));
  const filasAntes = primero ? primero === 'filas' : mayor(gy) >= mayor(gx);
  for (const enFilas of [filasAntes, !filasAntes]) {
    const [g, pos, tam] = enFilas ? [gy, 'y', 'alto'] : [gx, 'x', 'ancho'];
    if (!g.length) continue;
    const otro = enFilas ? ['x', 'ancho'] : ['y', 'alto'];
    let cortes = g.filter((h) => h.b - h.a >= mayor(g) * 0.45);
    const partir = () => { const p = Array.from({ length: cortes.length + 1 }, () => []); for (const t of items) p[cortes.filter((h) => t.caja[pos] >= h.b - 0.5).length].push(t); return p; };
    let partes = partir();
    // una parte que no se entiende sola se pega a la vecina mas cercana (el nombre o el icono, a lo que sigue; el dato, a lo anterior)
    for (;;) {
      const k = partes.findIndex((p) => !completa(p.flatMap((t) => t.idx), els));
      if (k < 0 || partes.length === 1) break;
      const l = partes[k].flatMap((t) => t.idx), antes = k ? cortes[k - 1].b - cortes[k - 1].a : Infinity, luego = k < cortes.length ? cortes[k].b - cortes[k].a : Infinity;
      const quita = l.some((i) => DATOS.has(els[i].tipo)) ? (luego * 2.2 < antes ? k : k - 1) : (antes * 2.2 < luego ? k - 1 : k);
      cortes = cortes.filter((_, j) => j !== quita);
      partes = partir();
    }
    if (partes.length === 1) continue;
    const divisiones = cortes.map((h) => divs.filter((d) => {
      const c = cajas[d.i], m = c[pos] + c[tam] / 2;
      const junto = Math.min(c[otro[0]] + c[otro[1]], caja[otro[0]] + caja[otro[1]]) - Math.max(c[otro[0]], caja[otro[0]]);
      if (c[tam] > c[otro[1]] || m < h.a || m > h.b || junto < caja[otro[1]] * 0.25) return false;
      d.usada = true;
      return true;
    }));
    return { caja, dir: enFilas ? 'filas' : 'columnas', huecos: cortes.map((h) => h.b - h.a), divisiones, hijos: partes.map((p) => arbol(p, divs, cajas, els)) };
  }
  return hoja();
}
// ¿Se entiende por si sola? Un numero sin su nombre, o un nombre sin su numero, no
const DATOS = new Set(['valor', 'barra', 'arco', 'grafica']);
const completa = (l, els) => {
  const hay = (f) => l.some((i) => f(els[i]));
  if (hay((e) => e.tipo === 'metrica' || !['texto', 'icono', 'linea', 'forma', 'imagen', ...DATOS].includes(e.tipo))) return true;
  return hay((e) => DATOS.has(e.tipo)) && hay((e) => e.tipo === 'texto' || e.tipo === 'icono');
};
const hojas = (n) => (n.hijos ? n.hijos.flatMap(hojas) : [n]);
const indices = (n) => hojas(n).flatMap((h) => h.idx);

/* ---------- acomodos posibles ----------
 * Un acomodo es { w, h, poner(x, y) -> [{ idx, x, y }] , divs(x, y), cambios }, a escala 1.
 */
const SEPARA = 30; // entre bloques que cambiaron de lugar
function combinar(listas) {
  let r = [[]];
  for (const l of listas) { r = r.flatMap((p) => l.map((v) => [...p, v])); if (r.length > 40) r = r.slice(0, 40); }
  return r;
}
// Pone acomodos uno tras otro (en vertical u horizontal), centrados
function enSerie(partes, vertical, sep, divs, cambios) {
  const huecosDe = (k) => (Array.isArray(sep) ? sep[k] : sep);
  const largo = partes.reduce((s, p, k) => s + (vertical ? p.h : p.w) + (k ? huecosDe(k - 1) : 0), 0);
  const grueso = Math.max(...partes.map((p) => (vertical ? p.w : p.h)));
  return { w: vertical ? grueso : largo, h: vertical ? largo : grueso, partes, vertical, sep: partes.slice(1).map((_, k) => huecosDe(k)), divs: divs || [], cambios };
}
function acomodos(n, els, haciaVertical) {
  if (!n.hijos) return [{ w: n.caja.ancho, h: n.caja.alto, nodo: n, cambios: 0 }];
  const quieto = { w: n.caja.ancho, h: n.caja.alto, nodo: n, cambios: 0 }; // tal como estaba
  const out = [quieto];
  const suyos = combinar(n.hijos.map((h) => acomodos(h, els, haciaVertical)));
  const filas = n.dir === 'filas';
  for (const c of suyos) {
    const cambios = c.reduce((s, x) => s + x.cambios, 0);
    if (cambios) out.push(enSerie(c, filas, n.huecos, n.divisiones, cambios));
    if (filas === haciaVertical) continue;
    // el corte va contra la forma nueva: voltearlo, entero o por partes
    for (let m = 1; m <= Math.min(3, c.length - 1); m++) {
      const grupos = repartir(n, m, els);
      if (!grupos || (filas && grupos.some((g) => union(g.map((k) => n.hijos[k].caja)).alto < 40))) continue; // un renglon suelto no hace una columna
      if (!filas && !separables(grupos.map((g) => g.flatMap((k) => indices(n.hijos[k]))), els, grupos.map((g) => union(g.map((k) => n.hijos[k].caja))))) continue;
      const partes = grupos.map((g) => (g.length === 1 ? c[g[0]] : enSerie(g.map((k) => c[k]), filas, g.slice(1).map((k) => n.huecos[k - 1]), g.slice(1).map((k) => n.divisiones[k - 1]), 0)));
      if (haciaVertical && partes.length > 1 && grupos.flat().every((k) => indices(n.hijos[k]).some((i) => els[i].alinear === 'left'))) { // listas: que empiecen en la misma linea
        const w = Math.max(...partes.map((p) => p.w));
        partes.forEach((p, j) => { if (p.nodo) partes[j] = { ...p, w, nodo: { ...p.nodo, caja: { ...p.nodo.caja, ancho: w } } }; });
      }
      out.push(enSerie(partes, haciaVertical, SEPARA, grupos.slice(1).map((g) => n.divisiones[g[0] - 1]), cambios + 1));
    }
  }
  return out;
}
// Los hijos, seguidos, en grupos: m = 1 -> uno por uno; m = 2 -> de dos en dos; m = 3 -> en dos partes parejas
function repartir(n, m, els) {
  const c = n.hijos.length, todos = n.hijos.map((_, k) => k);
  if (m === 1) return c <= (n.dir === 'filas' ? 4 : 3) ? todos.map((k) => [k]) : null;
  if (m === 2) {
    if (c % 2 || c < 4) return null;
    const pares = Array.from({ length: c / 2 }, (_, k) => [2 * k, 2 * k + 1]);
    return new Set(pares.map((p) => tipos(p.flatMap((k) => indices(n.hijos[k])), els))).size === 1 ? pares : null;
  }
  if (c < 3) return null;
  // se parte donde ya habia una separacion: una linea o el hueco mas ancho
  const tam = n.dir === 'filas' ? 'alto' : 'ancho', largo = (l) => l.reduce((s, k) => s + n.hijos[k].caja[tam], 0), g = Math.max(...n.huecos);
  let mejor = null;
  for (let k = 1; k < c; k++) {
    const d = Math.abs(largo(todos.slice(0, k)) - largo(todos.slice(k))) / largo(todos) - 0.4 * n.huecos[k - 1] / g - (n.divisiones[k - 1].length ? 1 : 0);
    if (!mejor || d < mejor.d) mejor = { d, k };
  }
  return [todos.slice(0, mejor.k), todos.slice(mejor.k)];
}
const tipos = (l, els) => l.map((i) => els[i].tipo).sort().join();
// Columnas que se pueden apilar: tarjetas parecidas, o partes grandes que se entienden solas
function separables(partes, els, cajas) {
  if (partes.every((p) => tipos(p, els) === tipos(partes[0], els))) return true;
  return cajas.every((c) => c.ancho * c.alto >= LADO * LADO * 0.12);
}

/* ---------- ajuste automatico ---------- */
function ajustar(diseno, cajas, forma) {
  const d = clonar(diseno), els = d.elementos || [];
  const viejo = diseno.lienzo || { ancho: LADO, alto: LADO }, nuevo = { ancho: forma.ancho, alto: forma.alto };
  d.lienzo = nuevo;
  const papel = papeles(els, cajas, viejo);
  const salida = els.map((e) => [e]);
  const de = (que) => papel.map((p, i) => (p === que ? i : -1)).filter((i) => i >= 0);
  for (const i of [...de('lleno'), ...de('marco')]) salida[i] = [estirar(els[i], cajas[i], viejo, nuevo)];
  for (const i of de('franja')) salida[i] = [franja(els[i], cajas[i], viejo, nuevo)];
  for (const i of de('esquina')) { const m = medio(cajas[i]); salida[i] = [transformar(els[i], 1, m.x > viejo.ancho / 2 ? nuevo.ancho - viejo.ancho : 0, m.y > viejo.alto / 2 ? nuevo.alto - viejo.alto : 0)]; }
  let piezas = de('pieza');
  const divs = de('division').map((i) => ({ i, usada: false }));
  const listo = () => { d.elementos = salida.flat(); return d; };
  if (!piezas.length) { for (const { i } of divs) salida[i] = [transformar(els[i], 1, (nuevo.ancho - viejo.ancho) / 2, (nuevo.alto - viejo.alto) / 2)]; return listo(); }

  // pantalla partida en paneles de lado a lado: cada panel llena su parte
  const paneles = partida(piezas, els, cajas, viejo);
  if (paneles) { repartirPaneles(paneles, { els, cajas, viejo, nuevo, salida, piezas, divs }); return listo(); }

  // las lineas que cruzan contenido son parte de el; las que caen en un hueco lo dividen
  let items = racimos(piezas, els, cajas);
  const prueba = divs.map((v) => ({ ...v }));
  arbol(items, prueba, cajas, els);
  const sueltas = prueba.filter((v) => !v.usada).map((v) => v.i);
  if (sueltas.length) items = racimos([...piezas, ...sueltas], els, cajas);
  const divisorias = divs.filter((v) => !sueltas.includes(v.i));

  // zona util: la pantalla menos el margen que ya tenia el diseno, o el interior de su marco
  const marcos = de('marco').map((i) => cajas[i]);
  const todo = union(items.map((t) => t.caja));
  const orilla = Math.max(0, Math.min(20, todo.x, viejo.ancho - todo.x - todo.ancho));
  const margen = Math.max(orilla, marcos.length ? Math.max(...marcos.map((c) => Math.max(c.x, c.y))) + 14 : 0);
  let arriba = margen, abajo = margen; // las franjas (musica) que no tocaban el contenido siguen sin tocarlo
  for (const i of de('franja')) {
    const c = cajas[i], f = salida[i][0];
    if (c.ancho < c.alto) continue;
    if (c.y >= todo.y + todo.alto - 8) abajo = Math.max(abajo, Math.min(nuevo.alto * 0.45, nuevo.alto - f.y + 10));
    else if (c.y + c.alto <= todo.y + 8) arriba = Math.max(arriba, Math.min(nuevo.alto * 0.45, f.y + f.alto + 10));
  }
  const util = { x: margen, y: arriba, ancho: nuevo.ancho - 2 * margen, alto: nuevo.alto - arriba - abajo };
  // lo que sobra se reparte como estaba: un reloj arriba sigue arriba
  const parte = (a, b) => { a = Math.max(0, a); b = Math.max(0, b); return a + b > 4 ? a / (a + b) : 0.5; };
  const peso = { x: parte(todo.x, viejo.ancho - todo.x - todo.ancho), y: arriba !== margen || abajo !== margen ? 0.5 : parte(todo.y, viejo.alto - todo.y - todo.alto) };
  if (Math.abs(peso.x - 0.5) < 0.2 || todo.ancho > viejo.ancho * 0.6) peso.x = 0.5;
  if (Math.abs(peso.y - 0.5) < 0.2 || todo.alto > viejo.alto * 0.6) peso.y = 0.5;
  // con un dibujo detras que tiene centro (tunel, sol, galaxia) el contenido no crece encima de el
  const quieto = de('lleno').some((i) => els[i].tipo === 'musica' || els[i].estilo === 'galaxia');
  const vertical = nuevo.alto > nuevo.ancho, alargada = Math.max(nuevo.alto, nuevo.ancho) / Math.min(nuevo.alto, nuevo.ancho) > 1.2;

  let mejor = null;
  for (const primero of [undefined, 'filas', 'columnas']) {
    const n = arbol(items, divisorias, cajas, els, primero);
    for (const a of alargada ? acomodos(n, els, vertical) : [{ w: n.caja.ancho, h: n.caja.alto, nodo: n, cambios: 0 }]) {
      let s = Math.min(util.ancho / a.w, util.alto / a.h);
      if (s > 1) s = Math.max(1, Math.min((util.ancho - 2 * (24 - orilla)) / a.w, (util.alto - 2 * (24 - orilla)) / a.h, quieto ? 1.15 : 2)); // si crece, con aire alrededor
      const nota = s * (1 - 0.08 * a.cambios) * (primero ? 0.99 : 1);
      if (!mejor || nota > mejor.nota + 0.01) mejor = { nota, s, a };
    }
  }
  colocar(mejor.a, mejor.s, { util, peso, quieto, vertical, els, salida, cajas, nuevo });
  return listo();
}

const recortar = (e, lado) => {
  if (e.tipo !== 'linea') return e;
  for (const k of ['x1', 'x2']) e[k] = Math.max(8, Math.min(lado.ancho - 8, e[k]));
  for (const k of ['y1', 'y2']) e[k] = Math.max(8, Math.min(lado.alto - 8, e[k]));
  return e;
};
// Escribe el acomodo elegido. El primer nivel aprovecha lo que sobra: agranda cada bloque hasta donde cabe y abre los huecos.
function colocar(a, s, x) {
  const { util, peso, quieto, vertical, els, salida, cajas, nuevo } = x;
  const puestas = new Set();
  const division = (l, desde, ancho, medioY, esVertical) => {
    for (const { i } of l) {
      const e = clonar(els[i]), largo = Math.max(cajas[i].ancho, cajas[i].alto), grosor = Math.min(cajas[i].ancho, cajas[i].alto) || 1;
      const l2 = Math.min(ancho, largo * s), a0 = desde + (ancho - l2) / 2;
      if (e.tipo === 'linea') Object.assign(e, esVertical ? { x1: red(medioY), x2: red(medioY), y1: red(a0), y2: red(a0 + l2) } : { x1: red(a0), x2: red(a0 + l2), y1: red(medioY), y2: red(medioY) });
      else Object.assign(e, esVertical ? { x: red(medioY - grosor / 2), y: red(a0), ancho: grosor, alto: red(l2) } : { x: red(a0), y: red(medioY - grosor / 2), ancho: red(l2), alto: grosor });
      if (puestas.has(i)) salida[i].push(e); else { salida[i] = [e]; puestas.add(i); }
    }
  };
  const poner = (p, x0, y0, k) => {
    if (p.nodo) {
      const n = p.nodo, dx = x0 - n.caja.x * k, dy = y0 - n.caja.y * k;
      for (const i of indices(n)) salida[i] = [transformar(els[i], k, dx, dy)];
      const lineas = (m) => { if (!m.hijos) return; m.divisiones.flat().forEach((v) => { if (!puestas.has(v.i)) { salida[v.i] = [recortar(transformar(els[v.i], k, dx, dy), nuevo)]; puestas.add(v.i); } }); m.hijos.forEach(lineas); };
      lineas(n);
      return;
    }
    let q = p.vertical ? y0 : x0;
    p.partes.forEach((h, j) => {
      if (p.vertical) poner(h, x0 + (p.w - h.w) * k / 2, q, k); else poner(h, q, y0 + (p.h - h.h) * k / 2, k);
      q += (p.vertical ? h.h : h.w) * k;
      if (j < p.partes.length - 1) {
        const g = p.sep[j] * k;
        if (p.divs[j]) division(p.divs[j], p.vertical ? x0 : y0, (p.vertical ? p.w : p.h) * k, q + g / 2, !p.vertical);
        q += g;
      }
    });
  };
  // un bloque que se queda como estaba tambien se puede abrir, si sus partes van en la direccion de la pantalla
  if (a.nodo && a.nodo.hijos && (a.nodo.dir === 'filas') === vertical) {
    const n = a.nodo, alineado = !centrado(n, vertical);
    a = enSerie(n.hijos.map((h) => ({ w: alineado && vertical ? n.caja.ancho : h.caja.ancho, h: alineado && !vertical ? n.caja.alto : h.caja.alto, nodo: h, corrido: alineado ? n.caja : null, cambios: 0 })), vertical, n.huecos, n.divisiones, 0);
    if (alineado) a.partes.forEach((p) => { p.nodo = { ...p.nodo, caja: vertical ? { ...p.nodo.caja, x: n.caja.x, ancho: n.caja.ancho } : { ...p.nodo.caja, y: n.caja.y, alto: n.caja.alto } }; });
  }
  if (a.nodo || a.vertical !== vertical) { poner(a, util.x + (util.ancho - a.w * s) * peso.x, util.y + (util.alto - a.h * s) * peso.y, s); return; }
  const orillaUtil = vertical ? util.x : util.y;
  const largoUtil = vertical ? util.alto : util.ancho, gruesoUtil = vertical ? util.ancho : util.alto;
  const largo = (p) => (vertical ? p.h : p.w), grueso = (p) => (vertical ? p.w : p.h);
  // los bloques del mismo tipo crecen igual
  const claseDe = a.partes.map((p) => (p.nodo ? tipos(indices(p.nodo), els) : 'x' + Math.round(grueso(p))));
  const tope = a.partes.map((p, j) => Math.min(...a.partes.map((q, m) => (claseDe[m] === claseDe[j] ? gruesoUtil / grueso(q) : Infinity)), s * 1.6, 2.2));
  const total = (t) => a.partes.reduce((r, p, j) => r + largo(p) * Math.min(t, tope[j]), 0) + a.sep.reduce((r, g) => r + g * s, 0);
  let t = s;
  while (!quieto && t < s * 1.6 && total(t + 0.02) <= largoUtil * 0.9) t += 0.02;
  const ks = tope.map((m) => Math.max(s, Math.min(t, m)));
  const sobra = Math.max(0, largoUtil - a.partes.reduce((r, p, j) => r + largo(p) * ks[j], 0) - a.sep.reduce((r, g) => r + g * s, 0));
  // los huecos que ya eran anchos se abren mas; los chicos (la fecha bajo la hora) se quedan juntos
  const ancho = Math.max(1, ...a.sep), abre = a.sep.map((g) => (g < Math.max(34, ancho * 0.6) ? 0 : Math.min(sobra / (a.partes.length + 1), 28 + g * 0.8)));
  let q = (vertical ? util.y : util.x) + (sobra - abre.reduce((r, g) => r + g, 0)) * (vertical ? peso.y : peso.x);
  a.partes.forEach((p, j) => {
    const k = ks[j], c = orillaUtil + (gruesoUtil - grueso(p) * k) * (vertical ? peso.x : peso.y);
    if (vertical) poner(p, c, q, k); else poner(p, q, c, k);
    q += largo(p) * k;
    if (j < a.partes.length - 1) {
      const g = a.sep[j] * s + abre[j];
      if (a.divs[j]) division(a.divs[j], orillaUtil, gruesoUtil, q + g / 2, !vertical);
      q += g;
    }
  });
}
// ¿Los hijos comparten eje? Si no (una lista alineada a la izquierda), se mueven sin perder la alineacion
function centrado(n, vertical) {
  const eje = (c) => (vertical ? c.x + c.ancho / 2 : c.y + c.alto / 2);
  return n.hijos.every((h) => Math.abs(eje(h.caja) - eje(n.caja)) < 14);
}

/* ---------- pantalla partida en paneles ---------- */
// Formas de borde a borde, una tras otra, que entre todas llenan la pantalla: [{ i, dentro: [indices] }]
function partida(piezas, els, cajas, lado) {
  for (const [pos, tam, grueso] of [['y', 'alto', 'ancho'], ['x', 'ancho', 'alto']]) {
    const l = piezas.filter((i) => els[i].tipo === 'forma' && cajas[i][grueso] >= lado[grueso] * 0.95 && cajas[i][tam] >= lado[tam] * 0.2).sort((a, b) => cajas[a][pos] - cajas[b][pos]);
    if (l.length < 2 || l.reduce((s, i) => s + cajas[i][tam], 0) < lado[tam] * 0.9 || l.some((i, k) => k && cajas[i][pos] < cajas[l[k - 1]][pos] + cajas[l[k - 1]][tam] - 2)) continue;
    const r = l.map((i) => ({ i, tam: cajas[i][tam], dentro: piezas.filter((k) => !l.includes(k) && dentro(medio(cajas[k]), cajas[i])) }));
    if (r.reduce((s, p) => s + p.dentro.length, 0) === piezas.length - l.length) return r;
  }
  return null;
}
function repartirPaneles(paneles, { els, cajas, nuevo, salida, divs }) {
  const vertical = nuevo.alto >= nuevo.ancho, total = paneles.reduce((s, p) => s + p.tam, 0);
  const celdas = [];
  let q = 0;
  for (const p of paneles) {
    const l = (vertical ? nuevo.alto : nuevo.ancho) * p.tam / total;
    celdas.push(vertical ? { x: 0, y: red(q), ancho: nuevo.ancho, alto: red(l) } : { x: red(q), y: 0, ancho: red(l), alto: nuevo.alto });
    q += l;
  }
  const s = Math.min(1.8, ...paneles.map((p, k) => { const c = p.dentro.length ? union(p.dentro.map((i) => cajas[i])) : { ancho: 1, alto: 1 }; return Math.min((celdas[k].ancho - 40) / c.ancho, (celdas[k].alto - 40) / c.alto); }));
  paneles.forEach((p, k) => {
    const c = celdas[k];
    salida[p.i] = [{ ...clonar(els[p.i]), ...c }];
    if (!p.dentro.length) return;
    const d = medio(union(p.dentro.map((i) => cajas[i])));
    for (const i of p.dentro) salida[i] = [transformar(els[i], s, c.x + c.ancho / 2 - d.x * s, c.y + c.alto / 2 - d.y * s)];
  });
  // las lineas entre paneles
  divs.forEach(({ i }, k) => {
    const c = celdas[Math.min(k + 1, celdas.length - 1)], e = clonar(els[i]);
    if (e.tipo !== 'linea') { salida[i] = [{ ...e, ...(vertical ? { x: 0, y: c.y, ancho: nuevo.ancho, alto: Math.min(e.ancho, e.alto) } : { x: c.x, y: 0, ancho: Math.min(e.ancho, e.alto), alto: nuevo.alto }) }]; return; }
    salida[i] = [Object.assign(e, vertical ? { x1: 0, x2: nuevo.ancho, y1: c.y, y2: c.y } : { x1: c.x, x2: c.x, y1: 0, y2: nuevo.alto })];
  });
}

/* ---------- otras dos formas de pasar un diseno ---------- */
function enteroCentrado(diseno, forma) {
  const d = clonar(diseno), viejo = diseno.lienzo || { ancho: LADO, alto: LADO };
  const s = Math.min(forma.ancho / viejo.ancho, forma.alto / viejo.alto);
  const dx = (forma.ancho - viejo.ancho * s) / 2, dy = (forma.alto - viejo.alto * s) / 2;
  d.lienzo = { ancho: forma.ancho, alto: forma.alto };
  d.fondo = { ...(d.fondo || {}), zona: { x: Math.round(dx), y: Math.round(dy), ancho: Math.round(viejo.ancho * s), alto: Math.round(viejo.alto * s) } };
  d.elementos = (d.elementos || []).map((e) => {
    const x = seMideSolo(e) || LLENAN.has(e.tipo) ? { ...e, ...(LLENAN.has(e.tipo) || (e.tipo === 'musica' && !e.ancho) ? { ancho: e.ancho || viejo.ancho, alto: e.alto || viejo.alto } : {}) } : e;
    return transformar(x, s, dx, dy);
  });
  return d;
}
function extender(diseno, forma) {
  const viejo = diseno.lienzo || { ancho: LADO, alto: LADO };
  if (viejo.ancho === forma.ancho && viejo.alto === forma.alto) return diseno;
  const d = clonar(diseno), nuevo = { ancho: forma.ancho, alto: forma.alto };
  const s = Math.min(nuevo.ancho / viejo.ancho, nuevo.alto / viejo.alto);
  const dx = (nuevo.ancho - viejo.ancho * s) / 2, dy = (nuevo.alto - viejo.alto * s) / 2;
  d.lienzo = nuevo;
  if (d.fondo && d.fondo.zona) { const z = d.fondo.zona; d.fondo.zona = { x: Math.round(z.x * s + dx), y: Math.round(z.y * s + dy), ancho: Math.round(z.ancho * s), alto: Math.round(z.alto * s) }; }
  d.elementos = (d.elementos || []).map((e) => {
    const llena = LLENAN.has(e.tipo) || (e.tipo === 'musica' && !POR_CENTRO_MUSICA.has(e.estilo));
    if (!llena && e.tipo !== 'forma') return transformar(e, s, dx, dy);
    const c = { x: e.x || 0, y: e.y || 0, ancho: e.ancho || (llena ? viejo.ancho : 100), alto: e.alto || (llena ? viejo.alto : 100) };
    if (LLENAN.has(e.tipo) && !e.ancho && !e.alto && !e.x && !e.y) return clonar(e);
    if (c.x > 1 && c.y > 1 && c.x + c.ancho < viejo.ancho - 1 && c.y + c.alto < viejo.alto - 1) return transformar(e, s, dx, dy);
    const x = transformar({ ...e, ...c }, s, dx, dy);
    if (c.ancho >= viejo.ancho * 0.95) { x.x = red(c.x * s); x.ancho = red(nuevo.ancho - (viejo.ancho - c.ancho) * s); }
    if (c.alto >= viejo.alto * 0.95) { x.y = red(c.y * s); x.alto = red(nuevo.alto - (viejo.alto - c.alto) * s); }
    return x;
  });
  return d;
}

// Lo que ocupa cada elemento, con valores de muestra (siempre los mismos: el resultado no depende de lo que marque la PC)
async function medirCajas(diseno, opc) {
  const { Motor } = require('./motor');
  const m = new Motor(diseno, { ...opc, formaLibre: true, simSensores: true });
  if (opc.cacheTinta) m.cacheTinta = opc.cacheTinta;
  m.fechaMuestra = new Date(2026, 8, 23, 20, 58, 38);
  m.dato = (e) => (MUESTRA[e.metrica] != null ? MUESTRA[e.metrica] : 88);
  for (const e of m.diseno.elementos) if (e.tipo === 'imagen' && e.ruta && !(e.ancho && e.alto)) await m.cargarImagenElemento(e.ruta).catch(() => {});
  return m.limites();
}

// opc: { baseDir, datosDir }; modo: 'auto' | 'entero'
async function darForma(diseno, forma, modo, opc = {}) {
  // un panel dibujado en la imagen de fondo, con cada dato en su hueco: separarlos lo descompone
  if (diseno.fondo && diseno.fondo.tipo === 'imagen' && diseno.fondo.ajuste === 'estirar') modo = 'entero';
  if (modo === 'entero') return enteroCentrado(diseno, forma);
  return ajustar(diseno, await medirCajas(diseno, opc), forma);
}

module.exports = { formaDe, darForma, ajustar, enteroCentrado, extender, transformar, medirCajas };
