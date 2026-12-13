# Instala PawnIO (driver firmado que LibreHardwareMonitor 0.9.6 usa para leer temperaturas y ventiladores) si falta.
# Lo llama el instalador de Zmatrix (build/instalador.nsh) como administrador. Se baja del release oficial
# (github.com/namazso/PawnIO.Setup, 2.1.0: la misma que trae LibreHardwareMonitor 0.9.6), se comprueba su huella
# SHA-256 y su firma (namazso) y se corre "PawnIO_setup.exe -install -silent".
# Salida: 0 = ya estaba o quedo instalado; otro = no se pudo (Zmatrix se instala igual y solo avisa).
# PawnIO es del sistema: desinstalar Zmatrix no lo quita (se quita en "Aplicaciones" de Windows).
$ErrorActionPreference = 'Stop'
$URL = 'https://github.com/namazso/PawnIO.Setup/releases/download/2.1.0/PawnIO_setup.exe'
$SHA = 'a3a46226c5e2824f4cdd42be0eecbabfc672c86f7889710f5ab1e6ad385b47a0'
function Esta { [bool](Get-Service -Name PawnIO -ErrorAction SilentlyContinue) -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO') }
try {
  if (Esta) { 'PawnIO ya esta instalado'; exit 0 }
  [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
  $ProgressPreference = 'SilentlyContinue'
  $exe = Join-Path $env:TEMP ('PawnIO_setup_' + [guid]::NewGuid().ToString('N') + '.exe')
  Invoke-WebRequest $URL -OutFile $exe -UseBasicParsing -TimeoutSec 120
  if ((Get-FileHash $exe -Algorithm SHA256).Hash.ToLower() -ne $SHA) { throw 'la descarga no coincide con la huella esperada' }
  $f = Get-AuthenticodeSignature $exe
  if ($f.Status -ne 'Valid' -or $f.SignerCertificate.Subject -notmatch 'CN=namazso\.eu') { throw "firma no valida ($($f.Status))" }
  $p = Start-Process $exe -ArgumentList '-install', '-silent' -Wait -PassThru
  Remove-Item $exe -Force -ErrorAction SilentlyContinue
  if (Esta) { 'PawnIO instalado'; exit 0 }
  "PawnIO no quedo instalado (codigo $($p.ExitCode))"; exit 2
} catch { "No pude instalar PawnIO: $($_.Exception.Message)"; exit 1 }
