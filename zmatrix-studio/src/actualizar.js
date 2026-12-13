'use strict';
/*
 * Actualizaciones automaticas (solo en la version instalada).
 * Busca versiones nuevas en GitHub Releases (electron-updater lee latest.yml del release publicado),
 * las descarga sola en segundo plano y avisa. Se instala cuando el usuario lo pide (bandeja o Ajustes):
 * primero se cierra el motor (el LCD vuelve a su logo y se libera el USB), luego corre el instalador
 * en silencio y Zmatrix se vuelve a abrir solo. Los datos del usuario (%APPDATA%\zmatrix-studio) no se tocan.
 */
const PRIMERA_MS = 60 * 1000;          // primera busqueda: un minuto despues de arrancar
const CADA_MS = 6 * 60 * 60 * 1000;    // luego cada 6 horas

/*
 * estado: { fase, version, progreso, error, actual }
 *  fase: 'inactivo' | 'buscando' | 'al-dia' | 'descargando' | 'lista' | 'error' | 'desarrollo'
 */
// automaticas(): false si el usuario apago las actualizaciones automaticas en Ajustes. Entonces no se busca
// ni se descarga nada solo; el boton «Buscar actualizaciones» sigue funcionando.
function crearActualizador({ app, registrar = () => {}, alCambiar = () => {}, antesDeInstalar = async () => {}, updater = null, habilitado = null, automaticas = () => true } = {}) {
  const estado = { fase: 'inactivo', version: null, progreso: 0, error: null, actual: app.getVersion() };
  const activo = habilitado != null ? habilitado : app.isPackaged;
  if (!activo) estado.fase = 'desarrollo';
  let au = null;
  let timer = null;
  let manual = false;

  const ver = () => ({ ...estado, automaticas: !!automaticas() });
  const cambiar = (c) => { Object.assign(estado, c); try { alCambiar(ver()); } catch (_) {} };

  function cargar() {
    if (au || !activo) return au;
    au = updater || require('electron-updater').autoUpdater;
    au.autoDownload = true;
    au.autoInstallOnAppQuit = false; // se instala solo cuando el usuario lo pide (Zmatrix vive en la bandeja)
    au.allowPrerelease = false;
    au.logger = {
      info: (m) => registrar('INFO', 'actualizar', String(m)),
      warn: (m) => registrar('AVISO', 'actualizar', String(m)),
      error: (m) => registrar('ERROR', 'actualizar', String(m)),
      debug: () => {},
    };
    au.on('checking-for-update', () => cambiar({ fase: estado.fase === 'lista' ? 'lista' : 'buscando', error: null }));
    au.on('update-not-available', () => { if (estado.fase !== 'lista') cambiar({ fase: 'al-dia' }); manual = false; });
    au.on('update-available', (info) => cambiar({ fase: 'descargando', version: info && info.version, progreso: 0 }));
    au.on('download-progress', (p) => cambiar({ fase: 'descargando', progreso: Math.round((p && p.percent) || 0) }));
    au.on('update-downloaded', (info) => { manual = false; cambiar({ fase: 'lista', version: info && info.version, progreso: 100 }); });
    au.on('error', (e) => {
      const msg = (e && e.message ? e.message : String(e)).split('\n')[0];
      // sin internet o sin release publicado no es grave: se reintenta en la siguiente vuelta
      if (estado.fase !== 'lista') cambiar({ fase: 'error', error: msg });
      manual = false;
    });
    return au;
  }

  async function buscar(porUsuario = false) {
    if (!activo) return ver();
    if (!porUsuario && !automaticas()) return ver();
    manual = manual || porUsuario;
    try { await cargar().checkForUpdates(); } catch (e) { if (estado.fase !== 'lista') cambiar({ fase: 'error', error: e.message.split('\n')[0] }); }
    return ver();
  }

  function iniciar() {
    if (!activo || timer) return;
    setTimeout(() => buscar(false), PRIMERA_MS).unref?.();
    timer = setInterval(() => buscar(false), CADA_MS);
    timer.unref?.();
  }

  async function instalar() {
    if (estado.fase !== 'lista' || !au) return false;
    registrar('INFO', 'actualizar', `instalando ${estado.version} (antes ${estado.actual})`);
    await antesDeInstalar();
    // silencioso y abrir Zmatrix al terminar
    setImmediate(() => au.quitAndInstall(true, true));
    return true;
  }

  function detener() { if (timer) clearInterval(timer); timer = null; }

  return { estado: ver, buscar, iniciar, instalar, detener, fueManual: () => manual };
}

module.exports = { crearActualizador, PRIMERA_MS, CADA_MS };
