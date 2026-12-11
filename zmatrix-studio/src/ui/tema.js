/*
 * Color de la app (identidad visual): botones, contornos, selecciones y detalles usan --acento.
 * El texto encima del color se vuelve oscuro o claro segun lo luminoso que sea el color elegido.
 */
export const COLOR_PREDETERMINADO = '#C6FF3D';
export const PRESETS = [
  ['#C6FF3D', 'Lima'], ['#3DFFB0', 'Menta'], ['#3DE8FF', 'Cian'], ['#5B8CFF', 'Azul'],
  ['#A87BFF', 'Violeta'], ['#FF5CC8', 'Rosa'], ['#FF4D5E', 'Rojo'], ['#FF8A3D', 'Naranja'],
  ['#FFC23D', 'Ámbar'], ['#E8EAED', 'Blanco'],
];

export const esColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

// Luminancia relativa (WCAG) de un color #rrggbb
export function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function aplicarColor(c) {
  const hex = esColor(c) ? c : COLOR_PREDETERMINADO;
  const raiz = document.documentElement.style;
  raiz.setProperty('--acento', hex);
  raiz.setProperty('--sobre-acento', luminancia(hex) > 0.35 ? '#0B0C0F' : '#FFFFFF');
  return hex;
}
