'use strict';
/*
 * Captura de lo que suena en la PC (loopback de Windows, sin drivers ni "Mezcla estereo") y analisis:
 *   bandas: 64 valores 0..1 en escala logaritmica (30 Hz - 16 kHz), con ganancia automatica
 *   onda:   256 muestras -1..1 alineadas a un cruce por cero (osciloscopio estable)
 *   nivel:  0..1 relativo a lo que ha sonado ultimamente; silencio: true si casi no hay sonido
 * La ganancia automatica hace que se vea vivo aunque el volumen de Windows este bajo.
 * ?archivo=ruta: en vez del sistema analiza un archivo (pruebas).
 */
const N_BANDAS = 64, N_ONDA = 256;
const FMIN = 30, FMAX = 16000;
const RANGO_DB = 48; // las bandas muestran 48 dB por debajo del pico reciente

async function abrirFuente(ctx) {
  const archivo = new URLSearchParams(location.search).get('archivo');
  if (archivo) {
    const a = new Audio(archivo);
    a.loop = true;
    await a.play();
    return ctx.createMediaElementSource(a); // no se conecta a la salida: no suena
  }
  // el proceso principal responde con la pantalla y el audio "loopback" del sistema
  const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  s.getVideoTracks().forEach((t) => t.stop()); // solo interesa el audio
  const pistas = s.getAudioTracks();
  if (!pistas.length) throw new Error('Windows no entregó audio del sistema');
  pistas[0].addEventListener('ended', () => window.zmAudio.estado({ estado: 'error', mensaje: 'la captura de audio se detuvo' }));
  return ctx.createMediaStreamSource(new MediaStream(pistas));
}

async function iniciar() {
  const ctx = new AudioContext();
  const fuente = await abrirFuente(ctx);
  const an = ctx.createAnalyser();
  an.fftSize = 4096;
  an.smoothingTimeConstant = 0.45;
  fuente.connect(an);
  if (ctx.state === 'suspended') await ctx.resume();

  const sr = ctx.sampleRate, nBins = an.frequencyBinCount;
  const espectro = new Float32Array(nBins), tiempo = new Float32Array(an.fftSize);
  // bordes de las bandas (logaritmicos) en indices de la FFT
  const bordes = [];
  for (let k = 0; k <= N_BANDAS; k++) bordes.push((FMIN * Math.pow(FMAX / FMIN, k / N_BANDAS)) * an.fftSize / sr);

  let refDb = -40, refOnda = 0.05, refRms = 0.02, silencioDesde = 0, ultimoEnvio = 0;
  window.zmAudio.estado({ estado: 'escuchando' });

  setInterval(() => {
    an.getFloatFrequencyData(espectro);
    an.getFloatTimeDomainData(tiempo);
    // nivel bruto
    let suma = 0, pico = 0;
    for (let i = 0; i < tiempo.length; i++) { suma += tiempo[i] * tiempo[i]; pico = Math.max(pico, Math.abs(tiempo[i])); }
    const rms = Math.sqrt(suma / tiempo.length);
    const ahora = performance.now();
    const silencio = rms < 0.0012;
    if (silencio && !silencioDesde) silencioDesde = ahora;
    if (!silencio) silencioDesde = 0;
    // en silencio basta un aviso cada medio segundo
    if (silencio && ahora - ultimoEnvio < 500) return;
    ultimoEnvio = ahora;

    // bandas en dB (promedio de potencia), con un poco mas de peso a los agudos (tienen menos energia)
    const db = new Float32Array(N_BANDAS);
    let maxDb = -200;
    for (let k = 0; k < N_BANDAS; k++) {
      const a = bordes[k], b = bordes[k + 1];
      let p = 0, n = 0;
      for (let i = Math.floor(a); i <= Math.ceil(b) && i < nBins; i++) { if (i + 1 > a && i < b + 1) { p += Math.pow(10, espectro[i] / 10); n++; } }
      if (!n) { const i = Math.min(nBins - 1, Math.round((a + b) / 2)); p = Math.pow(10, espectro[i] / 10); n = 1; }
      db[k] = 10 * Math.log10(p / n + 1e-20) + (k / N_BANDAS) * 14;
      maxDb = Math.max(maxDb, db[k]);
    }
    // ganancia automatica: el pico reciente sube rapido y baja lento (~4 dB/s)
    refDb = Math.max(maxDb, refDb - 0.13);
    const bandas = new Array(N_BANDAS);
    for (let k = 0; k < N_BANDAS; k++) bandas[k] = silencio ? 0 : Math.max(0, Math.min(1, (db[k] - (refDb - RANGO_DB)) / RANGO_DB)) ** 1.6;

    // onda: desde un cruce por cero hacia arriba, 256 muestras cada 4
    let ini = 0;
    for (let i = 1; i < 1024; i++) if (tiempo[i - 1] < 0 && tiempo[i] >= 0) { ini = i; break; }
    refOnda = Math.max(pico, refOnda * 0.995, 0.01);
    const onda = new Array(N_ONDA);
    for (let k = 0; k < N_ONDA; k++) onda[k] = silencio ? 0 : Math.max(-1, Math.min(1, (tiempo[ini + k * 4] || 0) / refOnda * 0.9));

    refRms = Math.max(rms, refRms * 0.997, 0.002);
    window.zmAudio.datos({ bandas, onda, nivel: silencio ? 0 : Math.min(1, rms / refRms), silencio });
  }, 33);
}

iniciar().catch((e) => window.zmAudio.estado({ estado: 'error', mensaje: String(e && e.message || e) }));
