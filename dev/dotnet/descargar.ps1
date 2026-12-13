# Descarga el instalador oficial del .NET Desktop Runtime 10 (x64) de Microsoft para meterlo en el setup
# de Zmatrix (build/instalador.nsh lo instala si falta). LibreHardwareMonitor lo necesita.
# Lo corren "npm run instalador" y el workflow de GitHub. No se guarda en git (.gitignore).
# Licencia: .NET es MIT y Microsoft permite redistribuir sus instaladores del runtime.
$ErrorActionPreference = 'Stop'
$destino = Join-Path $PSScriptRoot '..\..\zmatrix-studio\build\redist\windowsdesktop-runtime-win-x64.exe'
$destino = [IO.Path]::GetFullPath($destino)
if ((Test-Path $destino) -and -not ($args -contains '-Forzar')) {
  $f = Get-AuthenticodeSignature $destino
  if ($f.Status -eq 'Valid' -and $f.SignerCertificate.Subject -match 'O=Microsoft Corporation') { "Ya esta: $destino"; exit 0 }
}
New-Item -ItemType Directory -Force (Split-Path $destino) | Out-Null
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$ProgressPreference = 'SilentlyContinue'
$tmp = "$destino.descargando"
Invoke-WebRequest 'https://aka.ms/dotnet/10.0/windowsdesktop-runtime-win-x64.exe' -OutFile $tmp -UseBasicParsing
# Solo se acepta si viene firmado por Microsoft
$f = Get-AuthenticodeSignature $tmp
if ($f.Status -ne 'Valid' -or $f.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
  Remove-Item $tmp -Force
  throw "El instalador de .NET descargado no tiene una firma valida de Microsoft ($($f.Status))"
}
Move-Item $tmp $destino -Force
"Descargado: $destino ($([math]::Round((Get-Item $destino).Length / 1MB, 1)) MB)"
