/*
 * Codigo QR de un texto corto (una direccion web): devuelve una matriz de true/false.
 * Solo lo necesario: modo byte, correccion L, versiones 1 a 5 (hasta 106 caracteres).
 */
const VERSIONES = [null, [19, 7], [34, 10], [55, 15], [80, 20], [108, 26]]; // [bytes de datos, bytes de correccion]

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11d : x << 1; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

// Reed-Solomon: resto de dividir los datos entre el polinomio generador de grado n
function correccion(datos, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const g = new Array(gen.length + 1).fill(0);
    gen.forEach((v, j) => { g[j] ^= v; g[j + 1] ^= mul(v, EXP[i]); });
    gen = g;
  }
  const r = [...datos, ...new Array(n).fill(0)];
  for (let i = 0; i < datos.length; i++) { const f = r[i]; if (f) gen.forEach((g, j) => { r[i + j] ^= mul(g, f); }); }
  return r.slice(datos.length);
}

export function matrizQR(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const v = VERSIONES.findIndex((x) => x && bytes.length <= x[0] - 2);
  if (v < 0) throw new Error('texto demasiado largo para el QR');
  const [nDatos, nCorr] = VERSIONES[v];
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const datos = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let k = 0; datos.length < nDatos; k++) datos.push(k % 2 ? 0x11 : 0xec);
  const flujo = [...datos, ...correccion(datos, nCorr)].map((b) => b.toString(2).padStart(8, '0')).join('');

  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => new Array(n).fill(null)); // null = libre para datos
  const poner = (f, c, val) => { if (f >= 0 && c >= 0 && f < n && c < n) m[f][c] = val; };
  const ojo = (f0, c0) => { for (let f = -1; f <= 7; f++) for (let c = -1; c <= 7; c++) { const d = Math.max(Math.abs(f - 3), Math.abs(c - 3)); poner(f0 + f, c0 + c, d !== 2 && d !== 4); } };
  ojo(0, 0); ojo(0, n - 7); ojo(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { m[6][i] = i % 2 === 0; m[i][6] = i % 2 === 0; }
  if (v > 1) for (let f = -2; f <= 2; f++) for (let c = -2; c <= 2; c++) m[n - 7 + f][n - 7 + c] = Math.max(Math.abs(f), Math.abs(c)) !== 1;
  // formato: correccion L (01) y mascara 0
  let resto = 0b01000 << 10;
  for (let i = 14; i >= 10; i--) if (resto & (1 << i)) resto ^= 0x537 << (i - 10);
  const formato = ((0b01000 << 10) | resto) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const b = !!((formato >> i) & 1);
    m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
    m[8][i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i] = b;
  }
  m[n - 8][8] = true;
  let k = 0;
  for (let c = n - 1, sube = true; c > 0; c -= 2, sube = !sube) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) {
      const f = sube ? n - 1 - i : i;
      for (const cc of [c, c - 1]) if (m[f][cc] === null) m[f][cc] = (flujo[k++] === '1') !== ((f + cc) % 2 === 0);
    }
  }
  return m;
}
