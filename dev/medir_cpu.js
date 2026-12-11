// Mide CPU (% de un nucleo) del motor + ffmpeg durante N segundos, enviando a un LCD falso
const fs = require('fs');
const { Motor } = require('../zmatrix-engine/motor');
const ticks = (pid) => { try { const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) * 10; } catch (_) { return 0; } }; // ms (100 Hz)
(async () => {
  const [ruta, juego] = [process.argv[2], process.argv[3] === 'juego'];
  const m = new Motor(ruta, { simSensores: true, simJuego: juego });
  await m.iniciar();
  if (juego) m.datos.fps = 144;
  const falsa = { iniciar: async () => {}, setBrilloAngulo: async () => {}, enviarFrame: async () => {}, cerrar: async () => {} };
  await m.ejecutar(falsa, { segundos: 1.5, recargar: false }); // calentamiento
  const pidFF = m.lector && m.lector.proc ? m.lector.proc.pid : null;
  const c0 = process.cpuUsage(), f0 = pidFF ? ticks(pidFF) : 0, t0 = Date.now();
  const st = await m.ejecutar(falsa, { segundos: 6, recargar: false });
  const seg = (Date.now() - t0) / 1000, c = process.cpuUsage(c0), ff = pidFF ? ticks(pidFF) - f0 : 0;
  const motor = (c.user + c.system) / 1000 / seg / 10, ffm = ff / seg / 10;
  console.log(`${ruta.split('/').pop().padEnd(24)} ${juego ? 'JUEGO ' : 'normal'}  ${(st.frames / st.segundos).toFixed(1).padStart(5)} fps   motor ${motor.toFixed(1).padStart(5)} %   ffmpeg ${ffm.toFixed(1).padStart(5)} %   total ${(motor + ffm).toFixed(1).padStart(5)} % de 1 nucleo`);
  await m.cerrar();
  process.exit(0);
})();
