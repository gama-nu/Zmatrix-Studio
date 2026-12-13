'use strict';
/**
 * Quita SOLO la pantalla LCD (USB 38C1:000A) del icono "Quitar hardware de forma segura" de la bandeja.
 * Las memorias USB y demas dispositivos siguen mostrando el icono como siempre.
 *
 * Como: marca ese dispositivo como "se puede desconectar sin avisar" en el registro de Windows
 * (bit SurpriseRemovalOK de su valor Capabilities). No se envia nada al LCD ni se toca MasterCenter.
 * Esas claves solo las puede escribir el sistema, asi que lo hace herramientas\iconousb.ps1 desde la
 * tarea programada "Zmatrix USB" (cuenta SYSTEM). Corre cuando Zmatrix la llama y al encender Windows: asi la marca
 * ya esta quitada cuando aparece la bandeja y no se queda el icono de USB vacio.
 * Windows reescribe el valor cada vez que reconoce el dispositivo; por eso se aplica en cada conexion.
 * "Restaurar" deja los valores originales (y al reconectar o reiniciar Windows tambien vuelven solos).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const TAREA = 'Zmatrix USB';
const SCRIPT = path.join(__dirname, 'herramientas', 'iconousb.ps1');
const BANDEJA = path.join(__dirname, 'herramientas', 'refrescar-bandeja.ps1');
// Estado (modo, valores originales, log) en %ProgramData%\Zmatrix: fuera de la carpeta de la app, que una
// actualizacion reemplaza, y legible por la tarea (SYSTEM) y por Zmatrix (administrador)
const ESTADO_DIR = path.join(process.env.ProgramData || path.join(__dirname, 'herramientas'), 'Zmatrix');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function xmlTarea() {
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Zmatrix: quita la pantalla LCD del icono "Quitar hardware de forma segura". Corre cuando Zmatrix la llama y al encender Windows.</Description></RegistrationInfo>
  <Triggers>
    <BootTrigger><Enabled>true</Enabled></BootTrigger>
    <EventTrigger><Enabled>true</Enabled><Subscription>&lt;QueryList&gt;&lt;Query Id="0" Path="System"&gt;&lt;Select Path="System"&gt;*[System[Provider[@Name='Microsoft-Windows-Kernel-General'] and EventID=12]]&lt;/Select&gt;&lt;/Query&gt;&lt;/QueryList&gt;</Subscription></EventTrigger>
  </Triggers>
  <Principals><Principal id="Author"><UserId>S-1-5-18</UserId><RunLevel>HighestAvailable</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>true</Hidden>
    <ExecutionTimeLimit>PT2M</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>powershell.exe</Command>
      <Arguments>-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "${esc(SCRIPT)}"</Arguments>
    </Exec>
  </Actions>
</Task>`;
}

const schtasks = (args) => new Promise((ok) => execFile('schtasks.exe', args, { windowsHide: true }, (err, so, se) => ok({ err, salida: String(so || '') + String(se || '') })));

let tareaLista = false;
async function asegurarTarea() {
  if (tareaLista) return true;
  const tmp = path.join(os.tmpdir(), 'zmatrix-usb-tarea.xml');
  fs.writeFileSync(tmp, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xmlTarea(), 'utf16le')]));
  const r = await schtasks(['/Create', '/TN', TAREA, '/XML', tmp, '/F']);
  try { fs.unlinkSync(tmp); } catch (_) {}
  tareaLista = !r.err;
  return tareaLista;
}

async function correr(modo) {
  if (process.platform !== 'win32' || !fs.existsSync(SCRIPT)) return { ok: false, motivo: 'no-windows' };
  fs.mkdirSync(ESTADO_DIR, { recursive: true });
  fs.writeFileSync(path.join(ESTADO_DIR, 'iconousb-modo.txt'), modo);
  if (!(await asegurarTarea())) return { ok: false, motivo: 'sin-permisos' }; // hace falta Zmatrix como administrador
  const r = await schtasks(['/Run', '/TN', TAREA]);
  return { ok: !r.err, motivo: r.err ? r.salida.trim() : '' };
}

function refrescarBandeja() {
  if (process.platform !== 'win32' || !fs.existsSync(BANDEJA)) return;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', BANDEJA], { windowsHide: true, timeout: 15000 }, () => {});
}

let ultimo = 0;
let refrescado = false;
// Se llama cada vez que el LCD se conecta. Varias llamadas seguidas cuentan como una.
// La primera vez de cada arranque tambien avisa a Windows para que la bandeja quite el icono vacio.
function ocultarIconoUSB() {
  if (Date.now() - ultimo < 5000) return Promise.resolve({ ok: true, motivo: 'reciente' });
  ultimo = Date.now();
  const modo = refrescado ? 'ocultar' : 'ocultar-refrescar';
  refrescado = true;
  return correr(modo).catch((e) => ({ ok: false, motivo: e.message }));
}
function restaurarIconoUSB() { ultimo = 0; return correr('restaurar').catch((e) => ({ ok: false, motivo: e.message })); }

module.exports = { ocultarIconoUSB, restaurarIconoUSB, refrescarBandeja, xmlTarea, TAREA, ESTADO_DIR };
