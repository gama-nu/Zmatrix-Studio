'use strict';
const { createCanvas } = require('@napi-rs/canvas');
/*
 * Generadores de animacion procedural (sin video, sin audio, sin GPU): se calculan y dibujan en
 * CPU cada cuadro. Estilos:
 *   constelacion  puntos que flotan y se unen con lineas cuando estan cerca
 *   brasas        particulas que suben, oscilan y se desvanecen
 *   geometria     poligonos de contorno que giran, laten y derivan
 *   ondas         lineas senoidales que fluyen (estilo "Ambience")
 *   estrellas     viaje por el hiperespacio: estrellas que salen del centro y se estiran
 *   matrix        columnas de caracteres que caen (la lluvia de Matrix)
 *   burbujas      burbujas que suben, se mecen y brillan en el borde
 *   nieve         copos que caen con viento suave, en tres capas de profundidad
 *   lluvia        gotas inclinadas que caen y salpican al llegar abajo
 *   luciernagas   puntos de luz que vagan despacio y se encienden y apagan
 *   humo          nubes suaves que suben, crecen y se desvanecen
 *   galaxia       particulas en brazos espirales que giran alrededor del centro
 *   circuito      pistas de circuito impreso por las que corren pulsos de luz
 *   hexagonos     panal de hexagonos que se iluminan en oleadas
 * Todo depende del tiempo transcurrido (no del fps), asi que se ve igual a 4 o a 30 fps.
 */

// Generador aleatorio con semilla: el mismo diseno arranca siempre igual
function aleatorio(semilla) {
  let a = semilla >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LETRAS_MATRIX = '0123456789ABCDEFZMXRTKΣΦΨΩ<>*+=#@$%&';
const LARGOS = [6, 9, 12, 15, 18, 21]; // de las columnas que se copian ya escritas

class Sistema {
  constructor(e, W, H) {
    this.estilo = e.estilo || 'constelacion';
    this.r = aleatorio(e.semilla != null ? e.semilla : 7);
    this.x = e.x || 0;
    this.y = e.y || 0;
    this.w = e.ancho || W;
    this.h = e.alto || H;
    this.vel = e.velocidad != null ? e.velocidad : 1;
    this.colores = Array.isArray(e.colores) && e.colores.length ? e.colores : ['#C6FF3D', '#3DE8FF'];
    this.t = 0;
    const r = this.r;
    const n = e.cantidad;
    const col = () => this.colores[Math.floor(r() * this.colores.length)];
    if (this.estilo === 'constelacion') {
      this.distancia = e.distancia || 90;
      this.p = Array.from({ length: n || 45 }, () => {
        const ang = r() * Math.PI * 2, v = 8 + r() * 22;
        return { x: r() * this.w, y: r() * this.h, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, c: col(), s: 1.2 + r() * 1.8 };
      });
    } else if (this.estilo === 'brasas') {
      this.p = Array.from({ length: n || 70 }, () => this.nuevaBrasa(true));
    } else if (this.estilo === 'geometria') {
      this.p = Array.from({ length: n || 7 }, () => ({
        x: r() * this.w, y: r() * this.h, lados: 3 + Math.floor(r() * 4), radio: 22 + r() * 70,
        giro: (r() - 0.5) * 0.8, ang: r() * Math.PI * 2, vx: (r() - 0.5) * 12, vy: (r() - 0.5) * 12,
        fase: r() * Math.PI * 2, c: col(), a: 0.25 + r() * 0.4,
      }));
    } else if (this.estilo === 'estrellas') {
      this.p = Array.from({ length: n || 140 }, () => this.nuevaEstrella(true));
    } else if (this.estilo === 'matrix') {
      this.tam = e.tamLetra || 14;
      const cols = Math.ceil(this.w / this.tam);
      this.p = Array.from({ length: cols }, (_, i) => this.nuevaColumna(i, true));
    } else if (this.estilo === 'burbujas') {
      this.p = Array.from({ length: n || 26 }, () => this.nuevaBurbuja(true));
    } else if (this.estilo === 'nieve') {
      this.p = Array.from({ length: n || 120 }, () => this.nuevoCopo(true));
    } else if (this.estilo === 'lluvia') {
      this.p = Array.from({ length: n || 90 }, () => this.nuevaGota(true));
      this.salpicaduras = [];
    } else if (this.estilo === 'luciernagas') {
      this.p = Array.from({ length: n || 30 }, () => ({ x: r() * this.w, y: r() * this.h, a: r() * Math.PI * 2, v: 6 + r() * 14, fase: r() * Math.PI * 2, f: 0.3 + r() * 0.6, s: 1.5 + r() * 2, c: col() }));
    } else if (this.estilo === 'humo') {
      this.p = Array.from({ length: n || 14 }, () => this.nuevoHumo(true));
    } else if (this.estilo === 'galaxia') {
      const brazos = e.brazos || 3;
      this.p = Array.from({ length: n || 420 }, () => {
        const d = Math.pow(r(), 0.7), b = Math.floor(r() * brazos);
        return { d, a: (b / brazos) * Math.PI * 2 + d * 5 + (r() - 0.5) * 0.7 * (1 - d * 0.5), s: 0.6 + r() * 1.6 * (1 - d * 0.6), c: col(), br: 0.4 + r() * 0.6 };
      });
    } else if (this.estilo === 'circuito') {
      this.pistas = this.crearPistas(n || 16);
      this.p = Array.from({ length: Math.round((n || 16) * 1.3) }, () => ({ pista: Math.floor(r() * this.pistas.length), pos: r(), v: 0.15 + r() * 0.35 }));
    } else if (this.estilo === 'hexagonos') {
      this.lado = e.tamLetra || 26; // tamano de la celda
      const L = this.lado, dx = L * Math.sqrt(3), dy = L * 1.5;
      this.p = [];
      for (let fy = -1; fy * dy < this.h + L; fy++) for (let fx = -1; fx * dx < this.w + dx; fx++) {
        this.p.push({ x: fx * dx + (fy % 2 ? dx / 2 : 0), y: fy * dy, luz: 0, c: col() });
      }
      this.olas = [];
    } else { // ondas
      this.p = Array.from({ length: n || 5 }, (_, i) => ({
        base: this.h * (0.25 + 0.5 * r()), amp: 12 + r() * 40, k1: 0.008 + r() * 0.02, k2: 0.02 + r() * 0.03,
        v1: 0.4 + r() * 1.1, v2: -(0.3 + r() * 0.9), c: this.colores[i % this.colores.length], a: 0.35 + r() * 0.4,
      }));
    }
  }

  nuevaBrasa(inicial) {
    const r = this.r;
    return {
      x: r() * this.w, y: inicial ? r() * this.h : this.h + 5, vy: -(18 + r() * 45), fase: r() * Math.PI * 2,
      vida: 0, dura: 2.5 + r() * 4, s: 0.8 + r() * 2.6, c: this.colores[Math.floor(r() * this.colores.length)],
    };
  }

  nuevaEstrella(inicial) {
    const r = this.r, a = r() * Math.PI * 2;
    return { a, d: inicial ? r() * Math.max(this.w, this.h) * 0.6 : r() * 8, v: 30 + r() * 60, c: this.colores[Math.floor(r() * this.colores.length)] };
  }
  nuevaColumna(i, inicial) {
    const r = this.r;
    return { x: i * this.tam, y: inicial ? r() * this.h * 1.3 - this.h * 0.3 : -r() * this.h * 0.5, v: 60 + r() * 120, largo: 6 + Math.floor(r() * 18), sem: Math.floor(r() * 1e6) };
  }
  /*
   * Las columnas ya escritas, para copiarlas enteras. La letra del renglon k avanza de 7 en 7, asi que cada renglon es el
   * alfabeto corrido: con dos copias por renglon queda la columna que empieza en cada letra, para cada uno de los LARGOS.
   */
  columnasMatrix(escala) {
    const N = LETRAS_MATRIX.length, px = Math.max(1, Math.min(48, Math.round(this.tam * escala)));
    if (this.hoja && this.hoja.px === px) return this.hoja;
    const an = N * px, al = Math.ceil(px * 1.3);
    const alfabeto = (color) => {
      const l = createCanvas(an, al), c = l.getContext('2d');
      c.font = `bold ${px}px monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillStyle = color;
      for (let i = 0; i < N; i++) c.fillText(LETRAS_MATRIX[i], (i + 0.5) * px, px);
      return l;
    };
    const verde = alfabeto(this.colores[0]), cuerpos = createCanvas(an, LARGOS.reduce((a, b) => a + b, 0) * px), c = cuerpos.getContext('2d'), arriba = {};
    let y = 0;
    for (const n of LARGOS) {
      arriba[n] = y;
      for (let k = n - 1; k > 0; k--) {
        const corre = (k * 7) % N * px, ry = y + (n - 1 - k) * px;
        c.globalAlpha = (1 - k / n) * 0.85;
        c.drawImage(verde, -corre, ry);
        if (corre) c.drawImage(verde, an - corre, ry);
      }
      y += n * px;
    }
    this.hoja = { px, al, puntas: alfabeto('#E8FFE8'), cuerpos, arriba };
    return this.hoja;
  }
  nuevaBurbuja(inicial) {
    const r = this.r, s = 4 + r() * 18;
    return { x: r() * this.w, y: inicial ? r() * this.h : this.h + s, s, v: 14 + r() * 26 + (22 - s), fase: r() * Math.PI * 2, c: this.colores[Math.floor(r() * this.colores.length)] };
  }
  nuevoCopo(inicial) {
    const r = this.r, capa = Math.floor(r() * 3); // 0 lejos ... 2 cerca
    return { x: r() * this.w, y: inicial ? r() * this.h : -4, capa, s: 0.8 + capa * 0.9 + r() * 0.6, v: 14 + capa * 16 + r() * 10, fase: r() * Math.PI * 2 };
  }

  nuevaGota(inicial) {
    const r = this.r;
    return { x: r() * (this.w + 60), y: inicial ? r() * this.h : -20 - r() * 40, v: 260 + r() * 200, l: 8 + r() * 14, c: this.colores[Math.floor(r() * this.colores.length)] };
  }
  nuevoHumo(inicial) {
    const r = this.r;
    return { x: r() * this.w, y: inicial ? r() * this.h : this.h + 40, r: 30 + r() * 50, v: 8 + r() * 14, vida: inicial ? r() * 10 : 0, dura: 8 + r() * 8, deriva: (r() - 0.5) * 10, c: this.colores[Math.floor(r() * this.colores.length)] };
  }
  // pistas de circuito: caminos en rejilla con giros de 45/90 grados que terminan en un pad
  crearPistas(n) {
    const r = this.r, paso = 20, pistas = [];
    for (let k = 0; k < n; k++) {
      let x = Math.round((r() * this.w) / paso) * paso, y = Math.round((r() * this.h) / paso) * paso;
      const pts = [[x, y]];
      let dir = Math.floor(r() * 4);
      const tramos = 3 + Math.floor(r() * 4);
      for (let t = 0; t < tramos; t++) {
        const largo = (2 + Math.floor(r() * 5)) * paso;
        const [ddx, ddy] = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]][t % 2 ? 4 + Math.floor(r() * 4) : dir];
        const f = t % 2 ? 0.5 : 1;
        x += ddx * largo * f; y += ddy * largo * f;
        pts.push([x, y]);
        dir = (dir + (r() < 0.5 ? 1 : 3)) % 4;
      }
      let total = 0;
      const tramosL = [];
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); tramosL.push(l); total += l; }
      pistas.push({ pts, tramosL, total, c: this.colores[k % this.colores.length] });
    }
    return pistas;
  }
  puntoEnPista(p, f) {
    let d = f * p.total;
    for (let i = 0; i < p.tramosL.length; i++) {
      if (d <= p.tramosL[i] || i === p.tramosL.length - 1) {
        const t = p.tramosL[i] ? Math.min(1, d / p.tramosL[i]) : 0, a = p.pts[i], b = p.pts[i + 1];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
      d -= p.tramosL[i];
    }
    return p.pts[0];
  }

  avanzar(dt) {
    dt = Math.min(dt, 0.25) * this.vel; // tras una pausa no da un salto
    this.t += dt;
    if (this.estilo === 'constelacion') {
      for (const p of this.p) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < 0 || p.x > this.w) { p.vx = -p.vx; p.x = Math.min(this.w, Math.max(0, p.x)); }
        if (p.y < 0 || p.y > this.h) { p.vy = -p.vy; p.y = Math.min(this.h, Math.max(0, p.y)); }
      }
    } else if (this.estilo === 'brasas') {
      this.p = this.p.map((p) => {
        p.vida += dt; p.y += p.vy * dt; p.x += Math.sin(this.t * 1.7 + p.fase) * 12 * dt;
        return p.vida > p.dura || p.y < -5 ? this.nuevaBrasa(false) : p;
      });
    } else if (this.estilo === 'estrellas') {
      const lim = Math.hypot(this.w, this.h) / 2 + 20;
      this.p = this.p.map((p) => {
        p.dAnt = p.d;
        p.v *= 1 + dt * 1.6; // aceleran al alejarse del centro
        p.d += p.v * dt;
        return p.d > lim ? this.nuevaEstrella(false) : p;
      });
    } else if (this.estilo === 'matrix') {
      this.p = this.p.map((p) => {
        p.y += p.v * dt;
        return p.y - p.largo * this.tam > this.h ? this.nuevaColumna(p.x / this.tam, false) : p; // en su lugar, aunque falten columnas
      });
    } else if (this.estilo === 'burbujas') {
      this.p = this.p.map((p) => {
        p.y -= p.v * dt; p.x += Math.sin(this.t * 1.4 + p.fase) * 10 * dt;
        return p.y < -p.s * 2 ? this.nuevaBurbuja(false) : p;
      });
    } else if (this.estilo === 'lluvia') {
      this.p = this.p.map((p) => {
        p.y += p.v * dt; p.x -= p.v * 0.18 * dt;
        if (p.y > this.h - 2) { if (this.salpicaduras.length < 60) this.salpicaduras.push({ x: p.x, y: this.h - 3, t: 0, c: p.c }); return this.nuevaGota(false); }
        return p;
      });
      this.salpicaduras = this.salpicaduras.filter((s) => (s.t += dt) < 0.35);
    } else if (this.estilo === 'luciernagas') {
      for (const p of this.p) {
        p.a += (Math.sin(this.t * 0.7 + p.fase) * 1.2) * dt;
        p.x += Math.cos(p.a) * p.v * dt; p.y += Math.sin(p.a) * p.v * dt;
        if (p.x < 0 || p.x > this.w) { p.a = Math.PI - p.a; p.x = Math.max(0, Math.min(this.w, p.x)); }
        if (p.y < 0 || p.y > this.h) { p.a = -p.a; p.y = Math.max(0, Math.min(this.h, p.y)); }
      }
    } else if (this.estilo === 'humo') {
      this.p = this.p.map((p) => {
        p.vida += dt; p.y -= p.v * dt; p.x += (p.deriva + Math.sin(this.t * 0.4 + p.r) * 6) * dt; p.r += dt * 4;
        return p.vida > p.dura ? this.nuevoHumo(false) : p;
      });
    } else if (this.estilo === 'galaxia') {
      for (const p of this.p) p.a += dt * (0.12 + 0.5 * (1 - p.d)); // el centro gira mas rapido
    } else if (this.estilo === 'circuito') {
      for (const p of this.p) { p.pos += p.v * dt * 180 / (this.pistas[p.pista].total || 1); if (p.pos > 1) { p.pos = 0; p.pista = Math.floor(this.r() * this.pistas.length); } }
    } else if (this.estilo === 'hexagonos') {
      if (this.olas.length < 4 && this.r() < dt * 0.9) this.olas.push({ x: this.r() * this.w, y: this.r() * this.h, rad: 0 });
      this.olas = this.olas.filter((o) => (o.rad += dt * 120) < Math.hypot(this.w, this.h));
      for (const p of this.p) {
        let luz = 0;
        for (const o of this.olas) { const d = Math.abs(Math.hypot(p.x - o.x, p.y - o.y) - o.rad); if (d < 30) luz = Math.max(luz, 1 - d / 30); }
        p.luz = Math.max(luz, p.luz - dt * 1.8);
      }
    } else if (this.estilo === 'nieve') {
      const viento = Math.sin(this.t * 0.3) * 14;
      this.p = this.p.map((p) => {
        p.y += p.v * dt; p.x += (viento * (0.5 + p.capa * 0.4) + Math.sin(this.t * 1.1 + p.fase) * 6) * dt;
        if (p.x < -4) p.x += this.w + 8; if (p.x > this.w + 4) p.x -= this.w + 8;
        return p.y > this.h + 4 ? this.nuevoCopo(false) : p;
      });
    } else if (this.estilo === 'geometria') {
      for (const p of this.p) {
        p.ang += p.giro * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -p.radio) p.x = this.w + p.radio; if (p.x > this.w + p.radio) p.x = -p.radio;
        if (p.y < -p.radio) p.y = this.h + p.radio; if (p.y > this.h + p.radio) p.y = -p.radio;
      }
    }
  }

  // copias (solo matrix): copiar las columnas de un dibujo ya hecho en vez de escribir cada letra; su valor son los pixeles
  // por unidad de c. Ayuda a navegadores viejos; en el motor es mas lento que escribir
  dibujar(c, copias = 0) {
    c.save();
    c.beginPath();
    c.rect(this.x, this.y, this.w, this.h);
    c.clip();
    c.translate(this.x, this.y);
    const alfa = c.globalAlpha;
    if (this.estilo === 'constelacion') {
      const d2 = this.distancia * this.distancia;
      c.lineWidth = 1;
      for (let i = 0; i < this.p.length; i++) {
        const a = this.p[i];
        for (let j = i + 1; j < this.p.length; j++) {
          const b = this.p[j], dx = a.x - b.x, dy = a.y - b.y, dd = dx * dx + dy * dy;
          if (dd < d2) {
            c.globalAlpha = alfa * (1 - Math.sqrt(dd) / this.distancia) * 0.55;
            c.strokeStyle = a.c;
            c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
          }
        }
      }
      for (const p of this.p) {
        c.globalAlpha = alfa * 0.9; c.fillStyle = p.c;
        c.beginPath(); c.arc(p.x, p.y, p.s, 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'brasas') {
      for (const p of this.p) {
        const f = p.vida / p.dura;
        c.globalAlpha = alfa * Math.min(1, f * 4) * (1 - f) * 0.9;
        c.fillStyle = p.c;
        c.beginPath(); c.arc(p.x, p.y, p.s, 0, Math.PI * 2); c.fill();
        c.globalAlpha *= 0.25; // halo barato (sin sombras borrosas, que cuestan CPU)
        c.beginPath(); c.arc(p.x, p.y, p.s * 3, 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'geometria') {
      c.lineWidth = 1.6;
      for (const p of this.p) {
        const esc = 1 + Math.sin(this.t * 0.9 + p.fase) * 0.12;
        c.globalAlpha = alfa * p.a; c.strokeStyle = p.c;
        c.beginPath();
        for (let k = 0; k <= p.lados; k++) {
          const an = p.ang + (k / p.lados) * Math.PI * 2;
          const px = p.x + Math.cos(an) * p.radio * esc, py = p.y + Math.sin(an) * p.radio * esc;
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.stroke();
      }
    } else if (this.estilo === 'estrellas') {
      const cx = this.w / 2, cy = this.h / 2, lim = Math.hypot(this.w, this.h) / 2;
      c.lineCap = 'round';
      for (const p of this.p) {
        const d0 = Math.max(0, (p.dAnt != null ? p.dAnt : p.d) - p.v * 0.04);
        const f = Math.min(1, p.d / lim);
        c.globalAlpha = alfa * Math.min(1, f * 2.5);
        c.strokeStyle = p.c;
        c.lineWidth = 0.6 + f * 2.4;
        const ca = Math.cos(p.a), sa = Math.sin(p.a);
        c.beginPath(); c.moveTo(cx + ca * d0, cy + sa * d0); c.lineTo(cx + ca * p.d, cy + sa * p.d); c.stroke();
      }
    } else if (this.estilo === 'matrix') {
      const T = this.tam;
      const hoja = copias ? this.columnasMatrix(copias) : null, chars = LETRAS_MATRIX;
      c.font = `bold ${T}px monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const paso = Math.floor(this.t * 8);
      for (const p of this.p) {
        if (hoja) {
          const { px, al } = hoja, n = LARGOS.filter((x) => x <= p.largo).pop();
          if (p.y - n * T < this.h && p.y > 0) c.drawImage(hoja.cuerpos, (p.sem + Math.floor(paso / 3)) % chars.length * px, hoja.arriba[n], px, n * px, p.x, p.y - n * T, T, n * T);
          if (p.y - T < this.h && p.y > -T) c.drawImage(hoja.puntas, (p.sem + paso) % chars.length * px, 0, px, al, p.x, p.y - T, T, T * al / px);
          continue;
        }
        for (let k = 0; k < p.largo; k++) {
          const y = p.y - k * T;
          if (y < -T || y > this.h + T) continue;
          const ch = (p.sem + k * 7 + (k === 0 ? paso : Math.floor(paso / 3))) % chars.length;
          c.globalAlpha = alfa * (k === 0 ? 1 : (1 - k / p.largo) * 0.85);
          c.fillStyle = k === 0 ? '#E8FFE8' : this.colores[0];
          c.fillText(chars[ch], p.x + T / 2, y);
        }
      }
    } else if (this.estilo === 'burbujas') {
      for (const p of this.p) {
        c.globalAlpha = alfa * 0.18; c.fillStyle = p.c;
        c.beginPath(); c.arc(p.x, p.y, p.s, 0, Math.PI * 2); c.fill();
        c.globalAlpha = alfa * 0.75; c.strokeStyle = p.c; c.lineWidth = 1.2;
        c.stroke();
        c.globalAlpha = alfa * 0.8; c.fillStyle = '#ffffff'; // brillo
        c.beginPath(); c.arc(p.x - p.s * 0.35, p.y - p.s * 0.35, Math.max(0.8, p.s * 0.18), 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'lluvia') {
      c.lineCap = 'round';
      for (const p of this.p) {
        c.globalAlpha = alfa * 0.55; c.strokeStyle = p.c; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.l * 0.18, p.y - p.l); c.stroke();
      }
      for (const s of this.salpicaduras) {
        const f = s.t / 0.35;
        c.globalAlpha = alfa * (1 - f) * 0.7; c.strokeStyle = s.c; c.lineWidth = 1;
        c.beginPath(); c.ellipse(s.x, s.y, 2 + f * 9, 1 + f * 2.5, 0, Math.PI, Math.PI * 2); c.stroke();
      }
    } else if (this.estilo === 'luciernagas') {
      for (const p of this.p) {
        const b = Math.max(0, Math.sin(this.t * p.f * Math.PI * 2 + p.fase));
        if (b < 0.02) continue;
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 6);
        g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = alfa * b * 0.55; c.fillStyle = g;
        c.beginPath(); c.arc(p.x, p.y, p.s * 6, 0, Math.PI * 2); c.fill();
        c.globalAlpha = alfa * b; c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(p.x, p.y, p.s * 0.7, 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'humo') {
      for (const p of this.p) {
        const f = p.vida / p.dura;
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = alfa * Math.min(1, f * 4) * (1 - f) * 0.6; c.fillStyle = g;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'galaxia') {
      const cx = this.w / 2, cy = this.h / 2, R = Math.min(this.w, this.h) * 0.46;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.35);
      g.addColorStop(0, this.colores[0]); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = alfa * 0.35; c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 0.35, 0, Math.PI * 2); c.fill();
      for (const p of this.p) {
        c.globalAlpha = alfa * p.br; c.fillStyle = p.c;
        c.beginPath(); c.arc(cx + Math.cos(p.a) * p.d * R, cy + Math.sin(p.a) * p.d * R * 0.62, p.s, 0, Math.PI * 2); c.fill();
      }
    } else if (this.estilo === 'circuito') {
      c.lineWidth = 1.6; c.lineJoin = 'round'; c.lineCap = 'round';
      for (const pi of this.pistas) {
        c.globalAlpha = alfa * 0.22; c.strokeStyle = pi.c;
        c.beginPath(); pi.pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
        const [ex, ey] = pi.pts[pi.pts.length - 1];
        c.globalAlpha = alfa * 0.45; c.beginPath(); c.arc(ex, ey, 3, 0, Math.PI * 2); c.stroke();
      }
      for (const p of this.p) {
        const pi = this.pistas[p.pista];
        for (let k = 0; k < 6; k++) { // pulso con estela
          const [x, y] = this.puntoEnPista(pi, Math.max(0, p.pos - k * 0.012));
          c.globalAlpha = alfa * (1 - k / 6); c.fillStyle = k ? pi.c : '#ffffff';
          c.beginPath(); c.arc(x, y, k ? 2 : 2.4, 0, Math.PI * 2); c.fill();
        }
      }
    } else if (this.estilo === 'hexagonos') {
      const L = this.lado * 0.94;
      c.lineWidth = 1.2;
      for (const p of this.p) {
        c.beginPath();
        for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; c.lineTo(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L); }
        c.closePath();
        if (p.luz > 0.02) { c.globalAlpha = alfa * p.luz * 0.45; c.fillStyle = p.c; c.fill(); }
        c.globalAlpha = alfa * (0.12 + p.luz * 0.7); c.strokeStyle = p.c; c.stroke();
      }
    } else if (this.estilo === 'nieve') {
      for (const p of this.p) {
        c.globalAlpha = alfa * (0.35 + p.capa * 0.3);
        c.fillStyle = this.colores[p.capa % this.colores.length];
        c.beginPath(); c.arc(p.x, p.y, p.s, 0, Math.PI * 2); c.fill();
      }
    } else {
      c.lineWidth = 2;
      for (const o of this.p) {
        c.globalAlpha = alfa * o.a; c.strokeStyle = o.c;
        c.beginPath();
        for (let x = 0; x <= this.w; x += 6) {
          const y = o.base + Math.sin(x * o.k1 + this.t * o.v1) * o.amp + Math.sin(x * o.k2 + this.t * o.v2) * o.amp * 0.4;
          if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
    }
    c.restore();
  }
}

module.exports = { Sistema, aleatorio };
