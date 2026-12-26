'use strict';
/*
 * Escena del clima: un fondo animado que muestra el tiempo que hace (como las apps de clima de
 * los telefonos): cielo de dia o de noche, sol con rayos, luna y estrellas, nubes que avanzan,
 * llovizna, lluvia, tormenta con relampagos, nieve y neblina.
 *
 * Condiciones (las mismas que el icono del clima, ver describirClima en clima.js):
 *   sol, parcial, nube, niebla, llovizna, lluvia, nieve, tormenta
 * Elemento: { tipo: 'escena', x, y, ancho, alto, condicion: 'auto' | <condicion>, dia: 'auto' | 'dia' | 'noche',
 *             velocidad, cielo: true }   (cielo: false = solo nubes/lluvia sobre el fondo del diseno)
 * Todo depende del tiempo transcurrido (no del fps) y nada se crea por cuadro: las nubes y la neblina
 * se dibujan una vez en lienzos pequenos y luego solo se pegan.
 */
const { createCanvas } = require('@napi-rs/canvas');
const { describirClima } = require('./icono-clima');

const CONDICIONES = ['sol', 'parcial', 'nube', 'niebla', 'llovizna', 'lluvia', 'nieve', 'tormenta'];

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

// Colores del cielo (arriba, abajo) por condicion, de dia y de noche
const CIELO = {
  dia: {
    sol: ['#1569C7', '#79C2F2'], parcial: ['#2A75C4', '#9CCBEB'], nube: ['#5F7891', '#A9B9C8'], niebla: ['#8D99A5', '#C8CFD5'],
    llovizna: ['#4F6275', '#8C9BA9'], lluvia: ['#364657', '#6E7E8E'], nieve: ['#8AA2BA', '#DCE5EE'], tormenta: ['#1B2230', '#465163'],
  },
  noche: {
    sol: ['#03081A', '#152552'], parcial: ['#050C1E', '#1C2A4D'], nube: ['#0C121D', '#283243'], niebla: ['#1A2029', '#3A424C'],
    llovizna: ['#0B111B', '#252F3D'], lluvia: ['#080D16', '#1E2733'], nieve: ['#121B2B', '#3A4A60'], tormenta: ['#05070C', '#1B212B'],
  },
};

// Cuanto de cada cosa lleva cada condicion
const RECETA = {
  sol:      { nubes: 0, oscuras: 0, astro: 1, gotas: 0, copos: 0, niebla: 0, rayos: false },
  parcial:  { nubes: 4, oscuras: 0, astro: 1, gotas: 0, copos: 0, niebla: 0, rayos: false },
  nube:     { nubes: 8, oscuras: 0.25, astro: 0.15, gotas: 0, copos: 0, niebla: 0, rayos: false },
  niebla:   { nubes: 3, oscuras: 0, astro: 0.25, gotas: 0, copos: 0, niebla: 1, rayos: false },
  llovizna: { nubes: 8, oscuras: 0.45, astro: 0, gotas: 70, copos: 0, niebla: 0.25, rayos: false, fina: true },
  lluvia:   { nubes: 9, oscuras: 0.7, astro: 0, gotas: 150, copos: 0, niebla: 0.2, rayos: false },
  nieve:    { nubes: 7, oscuras: 0.15, astro: 0, gotas: 0, copos: 110, niebla: 0.2, rayos: false },
  tormenta: { nubes: 10, oscuras: 1, astro: 0, gotas: 190, copos: 0, niebla: 0.15, rayos: true },
};

// Una nube: varias bolas suaves con luz arriba y sombra abajo, dibujada una vez
function spriteNube(r, w, oscura, noche) {
  const h = Math.round(w * 0.72);
  const cv = createCanvas(w, h);
  const c = cv.getContext('2d');
  const base = noche ? (oscura ? [58, 64, 76] : [92, 102, 120]) : (oscura ? [110, 118, 130] : [255, 255, 255]);
  const sombra = noche ? (oscura ? [30, 34, 42] : [52, 60, 76]) : (oscura ? [70, 78, 90] : [196, 208, 222]);
  const n = 6 + Math.floor(r() * 4);
  const bolas = [];
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const rad = w * (0.13 + r() * 0.11) * (1 - Math.abs(t - 0.5) * 0.7);
    bolas.push({ x: w * (0.14 + t * 0.72) + (r() - 0.5) * w * 0.06, y: h * 0.6 - rad * (0.2 + r() * 0.4), rad });
  }
  const rgba = (col, a) => `rgba(${col[0]},${col[1]},${col[2]},${a})`;
  for (const b of bolas) { // sombra (abajo)
    const g = c.createRadialGradient(b.x, b.y + b.rad * 0.25, 0, b.x, b.y + b.rad * 0.25, b.rad * 1.08);
    g.addColorStop(0, rgba(sombra, 0.95)); g.addColorStop(0.75, rgba(sombra, 0.85)); g.addColorStop(1, rgba(sombra, 0));
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y + b.rad * 0.25, b.rad * 1.08, 0, Math.PI * 2); c.fill();
  }
  for (const b of bolas) { // cuerpo con luz arriba
    const g = c.createRadialGradient(b.x - b.rad * 0.2, b.y - b.rad * 0.35, b.rad * 0.1, b.x, b.y, b.rad);
    g.addColorStop(0, rgba(base, 1)); g.addColorStop(0.7, rgba(base, 0.92)); g.addColorStop(1, rgba(base, 0));
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, b.rad, 0, Math.PI * 2); c.fill();
  }
  return cv;
}

// Una franja de neblina: un ovalo muy suave y ancho
function spriteNiebla(w, h, noche) {
  const cv = createCanvas(w, h);
  const c = cv.getContext('2d');
  const col = noche ? '150,160,175' : '235,240,245';
  c.save();
  c.scale(1, h / w);
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, `rgba(${col},0.75)`); g.addColorStop(0.55, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, w);
  c.restore();
  return cv;
}

class EscenaClima {
  constructor(e, W, H) {
    this.semilla = e.semilla != null ? e.semilla : 11;
    this.w = e.ancho || W;
    this.h = e.alto || H;
    this.t = 0;
    this.clave = '';
  }

  // Prepara nubes, gotas, copos, estrellas y neblina para una condicion (solo cuando cambia)
  preparar(cond, noche) {
    const clave = cond + (noche ? 'n' : 'd') + this.w + 'x' + this.h;
    if (clave === this.clave) return;
    this.clave = clave;
    const r = aleatorio(this.semilla);
    const R = RECETA[cond] || RECETA.parcial;
    const { w, h } = this;
    this.receta = R;
    this.nubes = [];
    for (let k = 0; k < R.nubes; k++) {
      const capa = k / Math.max(1, R.nubes - 1);                      // 0 = al fondo, 1 = al frente
      const oscura = r() < R.oscuras;
      const ancho = Math.round(w * (0.38 + r() * 0.3) * (0.75 + capa * 0.5));
      this.nubes.push({
        img: spriteNube(r, ancho, oscura, noche), x: r() * (w + ancho) - ancho,
        y: h * (R.nubes > 6 ? -0.08 + r() * 0.42 : 0.04 + r() * 0.34) * (1 - capa * 0.2),
        vel: (5 + capa * 14) * (0.8 + r() * 0.4), alfa: 0.55 + capa * 0.45,
      });
    }
    this.gotas = Array.from({ length: R.gotas }, () => ({ x: r() * w * 1.3 - w * 0.15, y: r() * h, v: 0.75 + r() * 0.5, l: 0.6 + r() * 0.6 }));
    this.salpicas = [];
    this.copos = Array.from({ length: R.copos }, () => ({ x: r() * w, y: r() * h, z: 0.4 + r() * 0.9, fase: r() * Math.PI * 2 }));
    this.estrellas = noche ? Array.from({ length: 70 }, () => ({ x: r() * w, y: r() * h * 0.65, s: 0.4 + r() * 1.3, fase: r() * Math.PI * 2 })) : [];
    this.niebla = R.niebla ? Array.from({ length: 4 }, (_, k) => ({ img: spriteNiebla(Math.round(w * 1.4), Math.round(h * 0.32), noche), x: r() * w - w * 0.7, y: h * (0.3 + k * 0.17), vel: (k % 2 ? -1 : 1) * (6 + r() * 8) })) : [];
    this.relampago = { espera: 2 + r() * 4, brillo: 0, rayo: null };
    this.r = r;
    this.cielo = null;
  }

  avanzar(dt, vel = 1) {
    if (!this.receta) return;
    dt = Math.min(0.25, Math.max(0, dt)) * vel;
    this.t += dt;
    const { w, h, r } = this;
    for (const n of this.nubes) {
      n.x += n.vel * dt;
      if (n.x > w + 10) n.x = -n.img.width - 10 - r() * 40;
    }
    const fina = this.receta.fina;
    for (const g of this.gotas) {
      g.y += (fina ? 520 : 880) * g.v * dt;
      g.x += (fina ? 40 : 110) * g.v * dt;
      if (g.y > h) {
        if (!fina && this.salpicas.length < 60 && r() < 0.5) this.salpicas.push({ x: g.x, y: h - 2 - r() * 10, t: 0 });
        g.y -= h + 30; g.x = r() * w * 1.3 - w * 0.15;
      }
    }
    for (const s of this.salpicas) s.t += dt;
    this.salpicas = this.salpicas.filter((s) => s.t < 0.25);
    for (const c of this.copos) {
      c.y += 32 * c.z * dt;
      c.x += Math.sin(this.t * 0.9 + c.fase) * 14 * c.z * dt;
      if (c.y > h + 4) { c.y = -4; c.x = r() * w; }
      if (c.x < -4) c.x += w + 8; else if (c.x > w + 4) c.x -= w + 8;
    }
    for (const f of this.niebla) {
      f.x += f.vel * dt;
      const iw = f.img.width;
      if (f.vel > 0 && f.x > w) f.x = -iw; else if (f.vel < 0 && f.x < -iw) f.x = w;
    }
    if (this.receta.rayos) {
      const rel = this.relampago;
      rel.brillo = Math.max(0, rel.brillo - dt * 2.6);
      rel.espera -= dt;
      if (rel.espera <= 0) {
        rel.brillo = 0.55 + r() * 0.35;
        rel.espera = 3 + r() * 6;
        rel.rayo = r() < 0.7 ? this.nuevoRayo() : null;
      }
      if (rel.brillo <= 0.05) rel.rayo = null;
    }
  }

  nuevoRayo() {
    const { w, h, r } = this;
    const pts = [[w * (0.2 + r() * 0.6), h * 0.12]];
    while (pts[pts.length - 1][1] < h * (0.55 + r() * 0.3)) {
      const [x, y] = pts[pts.length - 1];
      pts.push([x + (r() - 0.5) * 46, y + 18 + r() * 26]);
    }
    return pts;
  }

  // c: contexto; x, y: esquina; cond y noche: el clima a mostrar
  dibujar(c, x, y, cond, noche, conCielo = true) {
    this.preparar(cond, noche);
    const { w, h, receta: R } = this;
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.translate(x, y);
    if (conCielo) {
      if (!this.cielo) {
        const [a, b] = CIELO[noche ? 'noche' : 'dia'][cond] || CIELO.dia.parcial;
        this.cielo = c.createLinearGradient(0, 0, 0, h);
        this.cielo.addColorStop(0, a); this.cielo.addColorStop(1, b);
      }
      c.fillStyle = this.cielo;
      c.fillRect(0, 0, w, h);
    }
    // estrellas (de noche, se apagan con las nubes)
    if (this.estrellas.length && R.astro > 0.1) {
      c.fillStyle = '#FFFFFF';
      for (const s of this.estrellas) {
        c.globalAlpha = R.astro * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * 1.7 + s.fase)));
        c.fillRect(s.x, s.y, s.s, s.s);
      }
      c.globalAlpha = 1;
    }
    if (R.astro > 0) this.dibujarAstro(c, noche, R.astro);
    // nubes de atras hacia adelante
    for (const n of this.nubes) {
      c.globalAlpha = n.alfa;
      c.drawImage(n.img, n.x, n.y);
    }
    c.globalAlpha = 1;
    // relampago: destello del cielo y el rayo
    const rel = this.relampago;
    if (R.rayos && rel.brillo > 0) {
      c.fillStyle = `rgba(220,230,255,${rel.brillo * 0.45})`;
      c.fillRect(0, 0, w, h);
      if (rel.rayo) {
        c.strokeStyle = `rgba(255,255,255,${Math.min(1, rel.brillo * 1.6)})`;
        c.lineWidth = 2.4; c.lineJoin = 'round';
        c.beginPath();
        rel.rayo.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py)));
        c.stroke();
        c.strokeStyle = `rgba(170,190,255,${rel.brillo * 0.5})`; c.lineWidth = 7; c.stroke();
      }
    }
    // lluvia: todas las gotas en un solo trazo
    if (this.gotas.length) {
      const fina = R.fina;
      c.strokeStyle = noche ? 'rgba(170,190,215,0.55)' : 'rgba(225,235,250,0.6)';
      c.lineWidth = fina ? 1 : 1.4;
      c.lineCap = 'round';
      c.beginPath();
      const largo = fina ? 9 : 22;
      for (const g of this.gotas) {
        const l = largo * g.l;
        c.moveTo(g.x, g.y);
        c.lineTo(g.x - l * (fina ? 0.08 : 0.12), g.y - l);
      }
      c.stroke();
      if (this.salpicas.length) {
        c.beginPath();
        for (const s of this.salpicas) {
          const k = s.t / 0.25, rr = 2 + k * 6;
          c.moveTo(s.x + rr, s.y); c.ellipse(s.x, s.y, rr, rr * 0.35, 0, 0, Math.PI * 2);
        }
        c.lineWidth = 0.8;
        c.stroke();
      }
    }
    // nieve
    if (this.copos.length) {
      // tres capas de profundidad, cada una en un solo trazo (mucho mas rapido que copo por copo)
      c.fillStyle = '#FFFFFF';
      for (const [z0, z1] of [[0, 0.75], [0.75, 1.05], [1.05, 9]]) {
        c.globalAlpha = 0.45 + (z0 + 0.2) * 0.45;
        c.beginPath();
        for (const p of this.copos) {
          if (p.z < z0 || p.z >= z1) continue;
          const rr = 0.8 + p.z * 2;
          c.moveTo(p.x + rr, p.y); c.arc(p.x, p.y, rr, 0, Math.PI * 2);
        }
        c.fill();
      }
      c.globalAlpha = 1;
    }
    // neblina al frente
    if (this.niebla.length) {
      for (const f of this.niebla) {
        c.globalAlpha = R.niebla * 0.85;
        c.drawImage(f.img, f.x, f.y - f.img.height / 2);
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  dibujarAstro(c, noche, fuerza) {
    const { w, h } = this;
    const ax = w * 0.74, ay = h * 0.2, rad = Math.min(w, h) * 0.085;
    c.save();
    c.globalAlpha = fuerza;
    if (!noche) {
      // resplandor y rayos que giran despacio
      const g = c.createRadialGradient(ax, ay, rad * 0.5, ax, ay, rad * 5);
      g.addColorStop(0, 'rgba(255,236,170,0.75)'); g.addColorStop(0.3, 'rgba(255,214,120,0.22)'); g.addColorStop(1, 'rgba(255,214,120,0)');
      c.fillStyle = g; c.fillRect(ax - rad * 5, ay - rad * 5, rad * 10, rad * 10);
      c.save();
      c.translate(ax, ay); c.rotate(this.t * 0.08);
      c.fillStyle = 'rgba(255,240,190,0.16)';
      for (let k = 0; k < 12; k++) {
        c.rotate(Math.PI / 6);
        c.beginPath(); c.moveTo(rad * 1.2, -rad * 0.16); c.lineTo(rad * (3.2 + (k % 2) * 1.2), 0); c.lineTo(rad * 1.2, rad * 0.16); c.fill();
      }
      c.restore();
      const d = c.createRadialGradient(ax - rad * 0.3, ay - rad * 0.3, rad * 0.1, ax, ay, rad);
      d.addColorStop(0, '#FFFBE8'); d.addColorStop(0.6, '#FFE27A'); d.addColorStop(1, '#FFC23D');
      c.fillStyle = d; c.beginPath(); c.arc(ax, ay, rad, 0, Math.PI * 2); c.fill();
    } else {
      const g = c.createRadialGradient(ax, ay, rad * 0.6, ax, ay, rad * 3.5);
      g.addColorStop(0, 'rgba(200,215,255,0.35)'); g.addColorStop(1, 'rgba(200,215,255,0)');
      c.fillStyle = g; c.fillRect(ax - rad * 4, ay - rad * 4, rad * 8, rad * 8);
      c.fillStyle = '#E9EEF8'; c.beginPath(); c.arc(ax, ay, rad * 0.85, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(160,170,190,0.35)'; // crateres
      for (const [dx, dy, s] of [[-0.3, -0.2, 0.18], [0.25, 0.15, 0.13], [-0.05, 0.38, 0.1]]) { c.beginPath(); c.arc(ax + dx * rad, ay + dy * rad, s * rad, 0, Math.PI * 2); c.fill(); }
    }
    c.restore();
  }
}

// condicion y dia/noche a mostrar: lo que pide el elemento o lo que dice el clima real
function condicionEscena(e, datos, ahora = new Date()) {
  let cond = e.condicion && e.condicion !== 'auto' && CONDICIONES.includes(e.condicion) ? e.condicion : null;
  if (!cond) cond = datos && datos.climaCodigo != null ? describirClima(datos.climaCodigo, datos.climaDia).icono : 'parcial';
  let noche;
  if (e.dia === 'dia') noche = false;
  else if (e.dia === 'noche') noche = true;
  else if (datos && datos.climaDia != null) noche = !Number(datos.climaDia);
  else { const hh = ahora.getHours(); noche = hh < 7 || hh >= 19; }
  return { cond, noche };
}

module.exports = { EscenaClima, condicionEscena, CONDICIONES };
