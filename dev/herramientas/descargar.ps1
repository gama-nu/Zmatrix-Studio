# Descarga LibreHardwareMonitor (.NET 10) y PresentMon de sus releases oficiales en GitHub, con la huella
# SHA-256 fija, y los deja en zmatrix-engine\herramientas\ para que vayan dentro del instalador.
# Lo corren "npm run instalador" y el workflow de GitHub. No se guardan en git (.gitignore).
# Licencias: LibreHardwareMonitor MPL-2.0 y PresentMon MIT (textos en zmatrix-engine\herramientas\licencias).
# PawnIO (driver que usa LibreHardwareMonitor 0.9.6) NO se descarga aqui: lo instala el setup en la PC del
# usuario desde su release oficial (herramientas\instalar-pawnio.ps1).
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$ProgressPreference = 'SilentlyContinue'
$herr = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\zmatrix-engine\herramientas'))

$LHM_URL = 'https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases/download/v0.9.6/LibreHardwareMonitor.NET.10.zip'
$LHM_SHA = '29739c4959b01b348fddad87664066634bcfd4f46e9bf41e4e916c318bcfdb99'
$PM_URL  = 'https://github.com/GameTechDev/PresentMon/releases/download/v2.6.1/PresentMon-2.6.1-x64.exe'
$PM_SHA  = '809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a'

function Bajar($url, $sha, $destino) {
  $tmp = "$destino.descargando"
  Invoke-WebRequest $url -OutFile $tmp -UseBasicParsing
  $h = (Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower()
  if ($h -ne $sha) { Remove-Item $tmp -Force; throw "Huella distinta en $url ($h)" }
  Move-Item $tmp $destino -Force
}

# PresentMon (un solo .exe de consola)
$pm = Join-Path $herr (Split-Path $PM_URL -Leaf)
if ((Test-Path $pm) -and ((Get-FileHash $pm -Algorithm SHA256).Hash.ToLower() -eq $PM_SHA)) { "Ya esta: $pm" }
else { Bajar $PM_URL $PM_SHA $pm; "Descargado: $pm" }

# LibreHardwareMonitor: se compara archivo por archivo con el .zip oficial (sin tocar su .config, que es de esta PC)
$lhm = Join-Path $herr 'LibreHardwareMonitor'
$zip = Join-Path $env:TEMP 'zm-LibreHardwareMonitor.NET.10.zip'
if (-not ((Test-Path $zip) -and ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -eq $LHM_SHA))) { Bajar $LHM_URL $LHM_SHA $zip }
$tmpDir = Join-Path $env:TEMP 'zm-lhm-oficial'
if (Test-Path $tmpDir) { Remove-Item $tmpDir -Recurse -Force }
Expand-Archive $zip $tmpDir
# robocopy copia el arbol tal cual (no depende de como se escriba la ruta de TEMP: en GitHub Actions viene
# en formato corto RUNNER~1 y calcular rutas relativas a mano dejaba los archivos en una subcarpeta)
robocopy $tmpDir $lhm /E /NJH /NJS /NP /NFL /NDL | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy fallo copiando LibreHardwareMonitor (codigo $LASTEXITCODE)" }
Remove-Item $tmpDir -Recurse -Force
foreach ($f in 'LibreHardwareMonitor.exe', 'LibreHardwareMonitorLib.dll', 'LibreHardwareMonitor.runtimeconfig.json') {
  if (-not (Test-Path (Join-Path $lhm $f))) { throw "Falta $f en $lhm" }
}
"LibreHardwareMonitor 0.9.6 listo en $lhm"
exit 0
