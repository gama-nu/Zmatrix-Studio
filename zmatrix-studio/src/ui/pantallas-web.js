/*
 * Ajustes -> «Pantallas web»: ver Zmatrix en el navegador de un telefono, tablet o tele de la misma red.
 * Se aplica al momento (no espera a «Guardar ajustes»).
 */
import { matrizQR } from './qr.js';

let reloj = null;

function dibujarQR(canvas, texto) {
  const m = matrizQR(texto), lado = 5, margen = 4;
  canvas.width = canvas.height = (m.length + margen * 2) * lado;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#000';
  m.forEach((f, y) => f.forEach((v, x) => { if (v) c.fillRect((x + margen) * lado, (y + margen) * lado, lado, lado); }));
}

export function seccionWeb({ C, seccion, interruptor }) {
  const el = C.el;
  const cuerpo = el('div', { class: 'web-cuerpo', id: 'webBloque' });
  let e = null, forma = ''; // forma: lo que obliga a rehacer la seccion

  const guardar = async (cambio) => {
    try { pintar(await window.zm.guardarWeb(cambio), true); } catch (err) { C.aviso(C.limpiarError(err), true); }
  };
  const chk = interruptor('webActiva', 'Ver Zmatrix en otros dispositivos', 'Teléfonos, tablets o teles de tu misma red, desde su navegador. Solo muestra: desde ahí no se puede cambiar nada', false, (v) => { chk.querySelector('input').disabled = true; guardar({ activo: v }); });

  function pintar(nuevo, forzar) {
    e = nuevo;
    const entrada = chk.querySelector('input');
    entrada.checked = e.activo; entrada.disabled = false;
    const f = JSON.stringify([e.activo, e.error, e.direcciones, e.pin, e.redPublica]);
    if (!forzar && f === forma) return;
    if (!forzar && cuerpo.contains(document.activeElement)) return; // no quitarle el campo a quien escribe
    forma = f;
    cuerpo.textContent = '';
    if (!e.activo) return;
    if (e.error) { cuerpo.append(el('p', { class: 'nota error-txt', id: 'webError' }, e.error + ' Zmatrix lo intenta de nuevo solo.')); return; }
    const url = e.direcciones[0];
    if (!url) cuerpo.append(el('p', { class: 'nota', id: 'webError' }, 'Esta PC no parece estar conectada a una red.'));
    else {
      const qr = el('canvas', { class: 'web-qr', id: 'webQR', role: 'img', 'aria-label': 'Código QR de ' + url });
      dibujarQR(qr, url);
      cuerpo.append(el('div', { class: 'web-acceso' }, qr, el('div', { class: 'sub' },
        el('span', { class: 'tenue' }, 'Escanea el código o escribe en el navegador:'),
        el('span', { class: 'mono web-dir', id: 'webDir' }, url),
        el('div', { class: 'fila-botones' }, el('button', { class: 'control', type: 'button', onclick: async () => { await window.zm.copiarTexto(url); C.aviso('Dirección copiada'); } }, 'Copiar dirección')),
        e.direcciones.length > 1 ? el('span', { class: 'tenue' }, 'Si no abre, prueba con ' + e.direcciones.slice(1).join(' o ')) : null)));
    }
    if (e.redPublica) cuerpo.append(el('p', { class: 'nota', id: 'webPublica' }, 'Windows tiene tu red como «Pública». Si tu dispositivo no abre la dirección y es la red de tu casa, cámbiala a «Privada» en Configuración de Windows → Red e Internet → Propiedades.'));
    const pin = el('input', { class: 'control', id: 'webPin', value: e.pin, placeholder: 'Sin PIN', inputmode: 'numeric', maxlength: 8, autocomplete: 'off', 'aria-label': 'PIN' });
    pin.onchange = () => {
      const v = pin.value.trim();
      if (v && !/^\d{4,8}$/.test(v)) { C.aviso('El PIN lleva de 4 a 8 números', true); pin.value = e.pin; return; }
      guardar({ pin: v });
    };
    cuerpo.append(
      el('label', { class: 'campo ancho', for: 'webPin' }, el('span', {}, 'PIN (opcional)'), pin),
      el('p', { class: 'nota' }, 'Sin PIN, cualquiera en tu red que tenga la dirección puede ver el diseño y sus datos.'));
  }

  const leer = async () => { try { pintar(await window.zm.leerWeb()); } catch (_) {} };
  leer();
  clearInterval(reloj);
  reloj = setInterval(() => { if (C.vista() !== 'ajustes') clearInterval(reloj); else leer(); }, 2000);
  return seccion('Pantallas web', null, chk, cuerpo);
}
