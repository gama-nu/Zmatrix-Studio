'use strict';
/*
 * Visualizaciones de musica (estilo Windows Media Player clasico). Todo en CPU, cada cuadro.
 * El audio lo captura la app (lo que suena en la PC) y llega como:
 *   { bandas: [64 valores 0..1, de graves a agudos], onda: [256 valores -1..1], nivel: 0..1, silencio: bool }
 * Estilos:
 *   barras    espectro en barras, con picos que caen (y espejo opcional)
 *   onda      osciloscopio: la forma de onda con brillo
 *   circular  espectro en anillo que gira; el centro late con los graves
 *   tunel     retroalimentacion psicodelica: la imagen anterior se acerca y gira, y encima se dibuja
 *             la onda en anillo con color que cambia (tipo "Battery"/"Alchemy")
 *   led       ecualizador de estereo antiguo: columnas de segmentos verde/amarillo/rojo
 *   fuego     el espectro como llamas que suben y se deshacen (tipo "Fire Storm")
 *   anillos   cada golpe del bombo lanza un anillo que se expande y se desvanece
 *   espiral   puntos en espiral que giran; cada brazo crece con su banda
 *   montanas  el espectro de los ultimos segundos en lineas apiladas, como cordillera (se ve el ritmo pasar)
 *   synthwave sol retro y cuadricula que avanza con los graves; el horizonte es el espectro
 *   puntos    ecualizador de matriz de puntos (cada columna una banda)
 *   plasma    manchas de luz que flotan, crecen y se mezclan con cada rango de frecuencias
 *   aurora    cortinas de luz que ondean; su brillo y altura siguen a la musica
 * Sin audio se mueven muy suave (no se quedan muertas).
 */
const { createCanvas } = require('@napi-rs/canvas');

const N_BANDAS = 64;
const N_ONDA = 256;

function hsl(h, s, l, a = 1) { return `hsla(${((h % 360) + 360) % 360}, ${s}%, ${l}%, ${a})`; }

// Color de una lista de colores en la posicion t (0..1), interpolado
function hex(c) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(c || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
}
function colorEn(colores, t, alfa = 1) {
  if (!colores.length) colores = ['#ffffff'];
  let rgb;
  if (colores.length === 1) rgb = hex(colores[0]);
  else {
    const p = Math.max(0, Math.min(1, t)) * (colores.length - 1);
    const i = Math.min(colores.length - 2, Math.floor(p)), f = p - i;
    const a = hex(colores[i]), b = hex(colores[i + 1]);
    rgb = [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alfa})`;
}

class Visualizador {
  constructor() {
    this.bandas = new Float32Array(N_BANDAS);  // suavizadas
    this.picos = new Float32Array(N_BANDAS);
    this.velPico = new Float32Array(N_BANDAS);
    this.onda = new Float32Array(N_ONDA);
    this.graves = 0;
    this.t = 0;
    this.giro = 0;
    this.lienzos = null; // tunel y fuego: dos lienzos que se alternan
    this.anillos = [];   // anillos: { r, v, vida, color }
    this.historia = [];  // montanas: espectros recientes
    this.tHist = 0;
    this.avance = 0;     // synthwave: desplazamiento de la cuadricula
    this.ultGolpe = -1;
    this.gravesLento = 0;
  }

  /* Avanza el estado con el audio actual (o silencio). dt en segundos. */
  avanzar(dt, audio, e) {
    this.t += dt;
    this.dtUltimo = dt;
    const sens = e.sensibilidad != null ? Number(e.sensibilidad) : 1;
    const hay = audio && !audio.silencio && audio.bandas;
    const ataque = Math.min(1, dt * 28), caida = Math.min(1, dt * (e.caida != null ? e.caida : 5));
    for (let k = 0; k < N_BANDAS; k++) {
      // sin audio: un "respiro" muy bajo para que no se vea congelado
      const reposo = 0.04 + 0.03 * Math.sin(this.t * 1.3 + k * 0.35);
      const obj = hay ? Math.min(1.2, (audio.bandas[k] || 0) * sens) : reposo;
      const v = this.bandas[k];
      this.bandas[k] = v + (obj - v) * (obj > v ? ataque : caida);
      if (this.bandas[k] >= this.picos[k]) { this.picos[k] = this.bandas[k]; this.velPico[k] = 0; }
      else { this.velPico[k] += 1.8 * dt; this.picos[k] = Math.max(this.bandas[k], this.picos[k] - this.velPico[k] * dt); }
    }
    for (let k = 0; k < N_ONDA; k++) {
      const obj = hay && audio.onda ? (audio.onda[k] || 0) * sens : 0.03 * Math.sin(this.t * 2 + k * 0.08);
      this.onda[k] += (obj - this.onda[k]) * Math.min(1, dt * 30);
    }
    let g = 0;
    for (let k = 0; k < 6; k++) g += this.bandas[k];
    this.graves += (g / 6 - this.graves) * Math.min(1, dt * 12);
    // golpe: los graves saltan claramente sobre su promedio reciente
    this.golpe = hay && this.graves > this.gravesLento * 1.35 + 0.08 && this.t - this.ultGolpe > 0.18;
    if (this.golpe) this.ultGolpe = this.t;
    this.gravesLento += (this.graves - this.gravesLento) * Math.min(1, dt * 2.5);
    this.giro += dt * (e.velocidad != null ? e.velocidad : 1) * (0.25 + this.graves * 0.8);
  }

  // n valores a partir de las 64 bandas (promedio por tramos)
  muestrear(n, fuente) {
    const r = new Float32Array(n), len = fuente.length;
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i * len) / n), b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
      let s = 0;
      for (let k = a; k < b; k++) s += fuente[k];
      r[i] = s / (b - a);
    }
    return r;
  }

  dibujar(c, e, W, H) {
    c.save();
    if (e.opacidad != null) c.globalAlpha *= Math.max(0, Math.min(1, e.opacidad));
    const estilo = e.estilo || 'barras';
    if (estilo === 'onda') this.dibujarOnda(c, e);
    else if (estilo === 'circular') this.dibujarCircular(c, e);
    else if (estilo === 'tunel') this.dibujarTunel(c, e, W, H);
    else if (estilo === 'led') this.dibujarLed(c, e);
    else if (estilo === 'fuego') this.dibujarFuego(c, e);
    else if (estilo === 'anillos') this.dibujarAnillos(c, e);
    else if (estilo === 'espiral') this.dibujarEspiral(c, e);
    else if (estilo === 'montanas') this.dibujarMontanas(c, e);
    else if (estilo === 'synthwave') this.dibujarSynthwave(c, e);
    else if (estilo === 'puntos') this.dibujarPuntos(c, e);
    else if (estilo === 'plasma') this.dibujarPlasma(c, e);
    else if (estilo === 'aurora') this.dibujarAurora(c, e);
    else this.dibujarBarras(c, e);
    c.restore();
  }

  colores(e) {
    return Array.isArray(e.colores) && e.colores.length ? e.colores : typeof e.color === 'string' ? [e.color] : ['#C6FF3D', '#00E5FF'];
  }
  brillo(c, e, color) {
    const b = e.brillo != null ? Number(e.brillo) : 8;
    if (b > 0) { c.shadowColor = color; c.shadowBlur = b; }
  }

  dibujarBarras(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 140;
    const n = Math.max(2, Math.min(128, e.barras || 32));
    const sep = e.separacion != null ? e.separacion : 2;
    const bw = Math.max(1, (w - sep * (n - 1)) / n);
    const v = this.muestrear(n, this.bandas), p = this.muestrear(n, this.picos);
    const cols = this.colores(e);
    const espejo = !!e.espejo;
    const base = espejo ? y + h / 2 : y + h;
    const maxH = espejo ? h / 2 : h;
    // degradado vertical comun (de la base hacia arriba)
    const g = c.createLinearGradient(0, base, 0, base - maxH);
    cols.forEach((col, k) => g.addColorStop(cols.length === 1 ? 0 : k / (cols.length - 1), col));
    if (cols.length === 1) g.addColorStop(1, cols[0]);
    c.fillStyle = g;
    this.brillo(c, e, cols[cols.length - 1]);
    const rr = e.redondeo ? Math.min(bw / 2, 6) : 0;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(1.5, Math.min(1, v[i]) * maxH);
      const bx = x + i * (bw + sep);
      c.beginPath();
      if (espejo) c.roundRect(bx, base - bh, bw, bh * 2, rr);
      else c.roundRect(bx, base - bh, bw, bh, rr);
      c.fill();
    }
    if (e.picos !== false) {
      c.shadowBlur = 0;
      c.fillStyle = e.colorPicos || '#ffffff';
      for (let i = 0; i < n; i++) {
        const ph = Math.min(1, p[i]) * maxH;
        const bx = x + i * (bw + sep);
        c.fillRect(bx, base - ph - 3, bw, 2);
        if (espejo) c.fillRect(bx, base + ph + 1, bw, 2);
      }
    }
  }

  dibujarOnda(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 120;
    const cols = this.colores(e);
    const cy = y + h / 2;
    const g = c.createLinearGradient(x, 0, x + w, 0);
    cols.forEach((col, k) => g.addColorStop(cols.length === 1 ? 0 : k / (cols.length - 1), col));
    if (cols.length === 1) g.addColorStop(1, cols[0]);
    c.strokeStyle = g;
    c.lineWidth = e.grosor || 2.5;
    c.lineJoin = 'round';
    this.brillo(c, e, cols[0]);
    c.beginPath();
    for (let k = 0; k < N_ONDA; k++) {
      const px = x + (k / (N_ONDA - 1)) * w;
      const py = cy - Math.max(-1, Math.min(1, this.onda[k])) * (h / 2);
      if (k) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.stroke();
  }

  dibujarCircular(c, e) {
    const cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
    const r0 = (e.radio || 70) * (1 + this.graves * 0.15);
    const largo = e.largo || 80;
    const n = Math.max(8, Math.min(180, e.barras || 64));
    const v = this.muestrear(n / 2, this.bandas); // la mitad y en espejo: el anillo queda simetrico
    const cols = this.colores(e);
    c.lineCap = 'round';
    c.lineWidth = e.grosor || Math.max(2, (2 * Math.PI * r0) / n * 0.55);
    const arco = !!e.arcoiris;
    for (let i = 0; i < n; i++) {
      const j = i < n / 2 ? i : n - 1 - i;
      const a = this.giro + (i / n) * Math.PI * 2 - Math.PI / 2;
      const l = 2 + Math.min(1, v[j]) * largo;
      const col = arco ? hsl(this.t * 40 + (i / n) * 360, 95, 60) : colorEn(cols, Math.min(1, v[j] * 1.2));
      c.strokeStyle = col;
      if (i % 4 === 0) this.brillo(c, e, col);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      c.lineTo(cx + Math.cos(a) * (r0 + l), cy + Math.sin(a) * (r0 + l));
      c.stroke();
    }
    // centro que late con los graves
    if (e.centro !== false) {
      c.shadowBlur = 0;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, r0 * 0.9);
      g.addColorStop(0, colorEn(cols, 1, Math.min(0.85, 0.2 + this.graves * 0.6)));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, r0 * 0.9, 0, Math.PI * 2); c.fill();
    }
  }

  // Ecualizador LED: segmentos apagados tenues y encendidos con color segun la altura
  dibujarLed(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 160;
    const n = Math.max(4, Math.min(64, e.barras || 16));
    const filas = Math.max(4, Math.min(40, e.segmentos || 14));
    const sep = e.separacion != null ? e.separacion : 4;
    const bw = (w - sep * (n - 1)) / n, sh = (h - 2 * (filas - 1)) / filas;
    const v = this.muestrear(n, this.bandas), pk = this.muestrear(n, this.picos);
    const cols = Array.isArray(e.colores) && e.colores.length >= 2 ? e.colores : ['#3DFF6E', '#FFE23D', '#FF3D3D'];
    for (let i = 0; i < n; i++) {
      const encendidos = Math.round(Math.min(1, v[i]) * filas);
      const pico = Math.min(filas - 1, Math.round(Math.min(1, pk[i]) * filas) - 1);
      for (let f = 0; f < filas; f++) {
        const col = colorEn(cols, f / (filas - 1));
        const on = f < encendidos || f === pico;
        c.fillStyle = on ? col : colorEn(cols, f / (filas - 1), 0.08);
        if (on && (e.brillo == null || e.brillo > 0)) { c.shadowColor = col; c.shadowBlur = e.brillo != null ? e.brillo : 6; } else c.shadowBlur = 0;
        c.fillRect(x + i * (bw + sep), y + h - (f + 1) * sh - f * 2, bw, sh);
      }
    }
    c.shadowBlur = 0;
  }

  // Fuego: barras calientes en la base; la imagen anterior sube un poco y se apaga
  dibujarFuego(c, e) {
    const x = e.x || 0, y = e.y || 0, w = Math.round(e.ancho || 400), h = Math.round(e.alto || 200);
    if (!this.lienzos || this.lienzos[0].width !== w || this.lienzos[0].height !== h) this.lienzos = [createCanvas(w, h), createCanvas(w, h)];
    const [ant, nue] = this.lienzos;
    const k = nue.getContext('2d');
    k.globalCompositeOperation = 'source-over';
    k.globalAlpha = 1;
    k.clearRect(0, 0, w, h);
    k.globalAlpha = e.estela != null ? e.estela : 0.88;
    const sube = 3 + this.graves * 4;
    k.drawImage(ant, -1.5, -sube, w + 3, h); // sube y se ensancha un poco: parece llama
    // desvanecido extra: sin esto los restos casi transparentes se quedan como neblina
    k.globalAlpha = 1;
    k.globalCompositeOperation = 'destination-out';
    k.fillStyle = 'rgba(0,0,0,0.10)';
    k.fillRect(0, 0, w, h);
    const d = k.getImageData(0, 0, w, h), px = d.data;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 14) px[i] = 0;
    k.putImageData(d, 0, 0);
    // lo que sube se enrojece y se oscurece, como una llama real
    k.globalCompositeOperation = 'source-atop';
    k.fillStyle = 'rgba(200, 20, 0, 0.16)';
    k.fillRect(0, 0, w, h);
    k.globalCompositeOperation = 'source-over';
    k.globalCompositeOperation = 'lighter';
    const n = Math.max(8, Math.min(96, e.barras || 48));
    const v = this.muestrear(n, this.bandas);
    const cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#FF2A00', '#FF8A00', '#FFE066'];
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const a = Math.min(1, v[i]);
      if (a < 0.05) continue;
      const bh = a * h * 0.35;
      const g = k.createLinearGradient(0, h, 0, h - bh);
      g.addColorStop(0, colorEn(cols, Math.min(1, a + 0.3), 0.9));
      g.addColorStop(1, colorEn(cols, 0, 0));
      k.fillStyle = g;
      k.fillRect(i * bw, h - bh, bw + 0.5, bh);
    }
    k.globalCompositeOperation = 'source-over';
    this.lienzos = [nue, ant];
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.drawImage(nue, x, y);
    c.restore();
  }

  // Anillos: uno nuevo en cada golpe; el anillo central late con los graves
  dibujarAnillos(c, e) {
    const cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
    const rmax = e.radio || 220;
    const cols = this.colores(e);
    const dt = this.dtUltimo || 0.033;
    if (this.golpe) this.anillos.push({ r: 12 + this.graves * 20, v: 120 + this.graves * 260, vida: 1, col: e.arcoiris ? hsl(this.t * 60, 100, 60) : colorEn(cols, Math.random()) });
    this.anillos = this.anillos.filter((a) => {
      a.r += a.v * dt; a.v *= 1 - dt * 0.8; a.vida -= dt * 0.9;
      return a.vida > 0 && a.r < rmax;
    });
    c.lineWidth = e.grosor || 3;
    for (const a of this.anillos) {
      c.globalAlpha = Math.max(0, a.vida) * (1 - a.r / rmax);
      c.strokeStyle = a.col;
      this.brillo(c, e, a.col);
      c.beginPath(); c.arc(cx, cy, a.r, 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = 1;
    const r0 = 10 + this.graves * 40;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r0 * 1.6);
    g.addColorStop(0, colorEn(cols, 0, 0.9)); g.addColorStop(1, colorEn(cols, 0, 0));
    c.shadowBlur = 0; c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, r0 * 1.6, 0, Math.PI * 2); c.fill();
  }

  // Espiral: brazos de puntos; cada punto es una banda y se aleja segun su volumen
  dibujarEspiral(c, e) {
    const cx = e.x != null ? e.x : 240, cy = e.y != null ? e.y : 240;
    const rmax = e.radio || 200;
    const brazos = Math.max(1, Math.min(8, e.brazos || 3));
    const cols = this.colores(e);
    const n = 64;
    c.shadowBlur = 0;
    for (let b = 0; b < brazos; b++) {
      for (let k = 0; k < n; k++) {
        const f = k / n, v = Math.min(1, this.bandas[k]);
        const ang = this.giro * 1.5 + f * Math.PI * 4 + (b / brazos) * Math.PI * 2;
        const r = 8 + f * rmax * (0.55 + v * 0.45);
        const s = 1 + v * 4.5;
        c.globalAlpha = 0.35 + v * 0.65;
        c.fillStyle = e.arcoiris !== false ? hsl(this.t * 30 + f * 300 + b * 40, 95, 60) : colorEn(cols, f);
        c.beginPath(); c.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, s, 0, Math.PI * 2); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  // Montanas: cada fila es un espectro de hace un momento; las de adelante tapan a las de atras
  dibujarMontanas(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 300;
    const filas = Math.max(6, Math.min(48, e.filas || 22));
    const dt = this.dtUltimo || 0.033;
    this.tHist += dt;
    if (this.tHist > 0.07 || !this.historia.length) { this.tHist = 0; this.historia.unshift(Float32Array.from(this.muestrear(48, this.bandas))); }
    if (this.historia.length > filas) this.historia.length = filas;
    const cols = this.colores(e);
    const sep = h / (filas + 3);
    c.lineWidth = e.grosor || 1.6;
    c.lineJoin = 'round';
    for (let f = this.historia.length - 1; f >= 0; f--) {
      const fila = this.historia[f];
      const base = y + h - f * sep - sep;
      const amp = sep * 5 * (1 - f / (filas * 1.6));
      c.beginPath();
      c.moveTo(x, base);
      for (let k = 0; k < fila.length; k++) {
        const px = x + (k / (fila.length - 1)) * w;
        const centro = 1 - Math.abs(k / (fila.length - 1) - 0.5) * 1.2; // mas alto en el centro
        c.lineTo(px, base - Math.min(1, fila[k]) * amp * centro);
      }
      c.lineTo(x + w, base);
      c.fillStyle = e.relleno || '#000000';
      c.fill();
      c.strokeStyle = colorEn(cols, 1 - f / filas, 0.35 + 0.65 * (1 - f / filas));
      c.stroke();
    }
  }

  // Synthwave: sol a rayas en el horizonte, cordillera del espectro y piso de cuadricula que avanza
  dibujarSynthwave(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 480;
    const cols = Array.isArray(e.colores) && e.colores.length >= 2 ? e.colores : ['#FF3D9A', '#FFD23D', '#7A5CFF'];
    const hor = y + h * 0.55;
    const dt = this.dtUltimo || 0.033;
    this.avance = (this.avance + dt * (0.6 + this.graves * 2.4) * (e.velocidad != null ? e.velocidad : 1)) % 1;
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    // sol
    const rs = w * (0.2 + this.graves * 0.03), cx = x + w / 2, cy = hor - rs * 0.25;
    const g = c.createLinearGradient(0, cy - rs, 0, cy + rs);
    g.addColorStop(0, cols[1]); g.addColorStop(1, cols[0]);
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, rs, 0, Math.PI * 2); c.fill();
    c.fillStyle = e.fondo || '#05010d';
    for (let k = 0; k < 6; k++) { const yy = cy - rs * (0.2 - k * 0.15), alto = 1.5 + k * 1.8; c.fillRect(cx - rs, yy, rs * 2, alto); } // rayas del sol
    // cordillera del espectro
    const v = this.muestrear(40, this.bandas);
    c.beginPath(); c.moveTo(x, hor);
    for (let k = 0; k < 40; k++) { const t = k / 39, m = Math.abs(t - 0.5) * 2; c.lineTo(x + t * w, hor - (0.25 + m) * Math.min(1, v[k]) * h * 0.22); }
    c.lineTo(x + w, hor); c.closePath();
    c.fillStyle = e.fondo || '#05010d'; c.fill();
    c.strokeStyle = cols[2]; c.lineWidth = 1.5; c.stroke();
    // piso
    c.fillStyle = e.fondo || '#05010d'; c.fillRect(x, hor, w, y + h - hor);
    c.strokeStyle = cols[0];
    const prof = y + h - hor;
    // dos pasadas (ancha y tenue, luego fina) en vez de sombra borrosa: mismo brillo, mucha menos CPU
    for (const [ancho, alfa] of [[4, 0.18], [1.3, 1]]) {
      c.lineWidth = ancho;
      c.beginPath();
      for (let k = 0; k < 14; k++) { // horizontales: se acercan (perspectiva)
        const z = (k + this.avance) / 14;
        const yy = hor + prof * z * z;
        c.moveTo(x, yy); c.lineTo(x + w, yy);
      }
      for (let k = -10; k <= 10; k++) { c.moveTo(cx + k * w * 0.04, hor); c.lineTo(cx + k * w * 0.32, y + h); } // hacia el punto de fuga
      c.globalAlpha = alfa * 0.85;
      c.stroke();
    }
    // niebla en el horizonte (las lineas lejanas se pierden)
    const niebla = c.createLinearGradient(0, hor, 0, hor + prof * 0.35);
    niebla.addColorStop(0, e.fondo || '#05010d'); niebla.addColorStop(1, 'rgba(5,1,13,0)');
    c.globalAlpha = 1; c.fillStyle = niebla; c.fillRect(x, hor, w, prof * 0.35);
    c.restore();
  }

  // Puntos: columnas de puntos que se encienden con su banda
  dibujarPuntos(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 400, h = e.alto || 200;
    const n = Math.max(4, Math.min(64, e.barras || 24));
    const filas = Math.max(4, Math.min(40, e.segmentos || 12));
    const v = this.muestrear(n, this.bandas);
    const cols = this.colores(e);
    const dx = w / n, dy = h / filas, r = Math.min(dx, dy) * 0.36;
    for (let i = 0; i < n; i++) {
      const enc = Math.min(1, v[i]) * filas;
      for (let f = 0; f < filas; f++) {
        const on = f < enc;
        const parcial = on ? Math.min(1, enc - f) : 0;
        c.fillStyle = colorEn(cols, f / (filas - 1), on ? 0.35 + 0.65 * parcial : 0.07);
        c.beginPath(); c.arc(x + dx * (i + 0.5), y + h - dy * (f + 0.5), r * (on ? 1 : 0.8), 0, Math.PI * 2); c.fill();
      }
    }
  }

  // Plasma: 6 manchas de luz, cada una sigue a un rango de frecuencias
  dibujarPlasma(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 480;
    const cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#7A5CFF', '#FF3D9A', '#3DE8FF', '#C6FF3D'];
    const vel = e.velocidad != null ? e.velocidad : 1;
    const grupos = this.muestrear(6, this.bandas);
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      const t = this.t * 0.35 * vel + k * 1.7;
      const px = x + w * (0.5 + 0.33 * Math.sin(t * (1 + k * 0.13)) * Math.cos(t * 0.6 + k));
      const py = y + h * (0.5 + 0.33 * Math.cos(t * (0.8 + k * 0.11)));
      const r = Math.min(w, h) * (0.16 + Math.min(1, grupos[k]) * 0.26);
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, colorEn([cols[k % cols.length]], 0, 0.55 + Math.min(1, grupos[k]) * 0.4));
      g.addColorStop(1, colorEn([cols[k % cols.length]], 0, 0));
      c.fillStyle = g;
      c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // Aurora: cortinas verticales que ondean; altura y brillo segun la musica
  dibujarAurora(c, e) {
    const x = e.x || 0, y = e.y || 0, w = e.ancho || 480, h = e.alto || 320;
    const cols = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#3DFFB0', '#3DE8FF', '#B05CFF'];
    const vel = e.velocidad != null ? e.velocidad : 1;
    const v = this.muestrear(3, this.bandas);
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalCompositeOperation = 'lighter';
    for (let cint = 0; cint < 3; cint++) {
      const nivel = Math.min(1, v[cint]);
      const col = cols[cint % cols.length];
      const paso = 4;
      for (let px = 0; px <= w; px += paso) {
        const t = this.t * 0.6 * vel;
        const onda = Math.sin(px * 0.012 + t + cint * 2) * 0.5 + Math.sin(px * 0.031 - t * 1.3 + cint) * 0.3;
        const top = y + h * (0.18 + cint * 0.1) + onda * h * 0.12;
        const largo = h * (0.25 + nivel * 0.45) * (0.7 + 0.3 * Math.sin(px * 0.05 + t * 2 + cint));
        const g = c.createLinearGradient(0, top, 0, top + largo);
        g.addColorStop(0, colorEn([col], 0, 0));
        g.addColorStop(0.25, colorEn([col], 0, 0.16 + nivel * 0.32));
        g.addColorStop(1, colorEn([col], 0, 0));
        c.fillStyle = g;
        c.fillRect(x + px, top, paso + 0.5, largo);
      }
    }
    c.restore();
  }

  dibujarTunel(c, e, W, H) {
    const x = e.x || 0, y = e.y || 0, w = Math.round(e.ancho || W), h = Math.round(e.alto || H);
    if (!this.lienzos || this.lienzos[0].width !== w || this.lienzos[0].height !== h) {
      this.lienzos = [createCanvas(w, h), createCanvas(w, h)];
    }
    const [ant, nue] = this.lienzos;
    const k = nue.getContext('2d');
    const vel = e.velocidad != null ? e.velocidad : 1;
    // 1) la imagen anterior, un poco mas cerca, girada y desvanecida: el "tunel"
    k.globalCompositeOperation = 'source-over';
    k.globalAlpha = 1;
    // sobre un lienzo transparente (pantallas web) el negro taparia el fondo
    if (e.transparente) k.clearRect(0, 0, w, h);
    else { k.fillStyle = 'rgba(0,0,0,1)'; k.fillRect(0, 0, w, h); }
    k.save();
    k.translate(w / 2, h / 2);
    k.rotate((0.012 + this.graves * 0.03) * vel * Math.sin(this.t * 0.21 + 1));
    const z = 1 + (0.025 + this.graves * 0.05) * vel;
    k.scale(z, z);
    k.globalAlpha = e.estela != null ? e.estela : 0.84;
    k.drawImage(ant, -w / 2, -h / 2);
    k.restore();
    // 2) la onda en anillo, con color que cambia
    const hue = this.t * 45 * vel;
    const cols = this.colores(e);
    const arco = e.arcoiris !== false;
    const r0 = Math.min(w, h) * (0.16 + this.graves * 0.1);
    k.globalAlpha = 0.85;
    k.globalCompositeOperation = 'lighter';
    k.lineWidth = e.grosor || 2;
    for (let capa = 0; capa < 2; capa++) {
      k.strokeStyle = arco ? hsl(hue + capa * 140, 100, 55) : colorEn(cols, capa);
      k.beginPath();
      for (let i = 0; i <= N_ONDA; i++) {
        const s = this.onda[i % N_ONDA];
        const a = (i / N_ONDA) * Math.PI * 2 + this.giro * (capa ? -1 : 1);
        const r = r0 * (1 + capa * 0.35) + s * r0 * 0.9;
        const px = w / 2 + Math.cos(a) * r, py = h / 2 + Math.sin(a) * r;
        if (i) k.lineTo(px, py); else k.moveTo(px, py);
      }
      k.closePath();
      k.stroke();
    }
    // chispas en las bandas mas fuertes
    for (let b = 0; b < N_BANDAS; b += 4) {
      const v = this.bandas[b];
      if (v < 0.35) continue;
      const a = (b / N_BANDAS) * Math.PI * 2 + this.t;
      const r = r0 * 1.6 + v * r0;
      k.fillStyle = arco ? hsl(hue + b * 5, 100, 70) : colorEn(cols, b / N_BANDAS);
      k.beginPath(); k.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1.5 + v * 3, 0, Math.PI * 2); k.fill();
    }
    k.globalCompositeOperation = 'source-over';
    this.lienzos = [nue, ant];
    // 3) al cuadro final ("lighter": lo negro no tapa el fondo)
    c.save();
    c.globalCompositeOperation = e.mezcla || 'lighter';
    c.drawImage(nue, x, y);
    c.restore();
  }
}

module.exports = { Visualizador, N_BANDAS, N_ONDA };
