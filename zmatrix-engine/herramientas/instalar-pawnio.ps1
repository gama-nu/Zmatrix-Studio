# Instala PawnIO (driver firmado que LibreHardwareMonitor 0.9.6 usa para leer temperaturas y ventiladores) si
# falta o si es mas viejo que el que pide LibreHardwareMonitor. Lo llama el instalador de Zmatrix
# (build/instalador.nsh) como administrador, antes de abrir Zmatrix.
# Se revisa igual que LibreHardwareMonitor: la clave Uninstall\PawnIO y su DisplayVersion (si falta, LHM
# pregunta en pantalla si instalarlo; un servicio "PawnIO" que quedo de una desinstalacion no cuenta).
# Usa el PawnIO_setup.exe 2.1.0 oficial que va junto a este script (su instalador dice "This installer can be
# redistributed unmodified"); si no esta, lo baja de github.com/namazso/PawnIO.Setup. En los dos casos se
# comprueban su huella SHA-256 y su firma (namazso) y se corre "PawnIO_setup.exe -install -silent".
# Salida: 0 = ya estaba o quedo instalado; otro = no se pudo (Zmatrix se instala igual y solo avisa).
# PawnIO es del sistema: desinstalar Zmatrix no lo quita.
$ErrorActionPreference = 'Stop'
$VERSION = [version]'2.1.0.0'
$URL = 'https://github.com/namazso/PawnIO.Setup/releases/download/2.1.0/PawnIO_setup.exe'
$SHA = 'a3a46226c5e2824f4cdd42be0eecbabfc672c86f7889710f5ab1e6ad385b47a0'
$CLAVE = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO'
function Instalada {
  $v = (Get-ItemProperty $CLAVE -ErrorAction SilentlyContinue).DisplayVersion
  if (-not $v) { return $null }
  try { return [version]$v } catch { return [version]'0.0' }
}
function Valido($exe) {
  if ((Get-FileHash $exe -Algorithm SHA256).Hash.ToLower() -ne $SHA) { return $false }
  $f = Get-AuthenticodeSignature $exe
  return ($f.Status -eq 'Valid' -and $f.SignerCertificate.Subject -match 'CN=namazso\.eu')
}
try {
  $v = Instalada
  if ($v -and $v -ge $VERSION) { "PawnIO $v ya esta instalado"; exit 0 }
  $exe = Join-Path $PSScriptRoot 'PawnIO_setup.exe'
  $temporal = $null
  if (-not ((Test-Path $exe) -and (Valido $exe))) {
    [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
    $ProgressPreference = 'SilentlyContinue'
    $temporal = Join-Path $env:TEMP ('PawnIO_setup_' + [guid]::NewGuid().ToString('N') + '.exe')
    Invoke-WebRequest $URL -OutFile $temporal -UseBasicParsing -TimeoutSec 120
    if (-not (Valido $temporal)) { throw 'la descarga no coincide con la huella o la firma esperadas' }
    $exe = $temporal
  }
  if ($v) {
    # version vieja: el instalador de PawnIO pide quitarla antes
    "Actualizando PawnIO $v"
    Start-Process $exe -ArgumentList '-uninstall', '-silent' -Wait | Out-Null
  }
  $p = Start-Process $exe -ArgumentList '-install', '-silent' -Wait -PassThru
  if ($temporal) { Remove-Item $temporal -Force -ErrorAction SilentlyContinue }
  $v = Instalada
  if ($v -and $v -ge $VERSION) { "PawnIO $v instalado"; exit 0 }
  "PawnIO no quedo instalado (codigo $($p.ExitCode))"; exit 2
} catch { "No pude instalar PawnIO: $($_.Exception.Message)"; exit 1 }
